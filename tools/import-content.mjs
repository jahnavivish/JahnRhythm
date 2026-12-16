// usage: node tools/import-content.mjs <path to VidRhythm.app> [out dir]
//
// reads the original .vidsong/.vidstyle bundles and writes them out as json +
// copied media under public/content. midi is copied as-is, the app parses it
// at runtime. see src/content/types.ts for the output shape.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { parsePlist } from './plist.mjs';

const [appDir, outArg] = process.argv.slice(2);
if (!appDir) {
  console.error('usage: node tools/import-content.mjs <path to VidRhythm.app> [out dir]');
  process.exit(1);
}
const outDir = resolve(outArg ?? 'public/content');

const readPlist = (path) => parsePlist(readFileSync(path, 'utf8'));
const writeJson = (path, data) => writeFileSync(path, JSON.stringify(data, null, 1));

// params are numbers, a preset name, or "ccNN min max" (value follows that cc on the track)
function param(v) {
  if (typeof v !== 'string') return v;
  const cc = v.match(/^cc(\d+)\s+(\S+)\s+(\S+)$/);
  if (cc) return { cc: Number(cc[1]), min: Number(cc[2]), max: Number(cc[3]) };
  return v.trim() !== '' && !isNaN(Number(v)) ? Number(v) : v;
}

function fx(dict) {
  const { type, ...rest } = dict;
  const params = {};
  for (const [k, v] of Object.entries(rest)) params[k] = param(v);
  return { type, params };
}

// a chain is a loose list of fx dicts, a label string and a gain in db, any order
function chain(entry) {
  const out = { gainDb: 0, fx: [] };
  for (const item of Array.isArray(entry) ? entry : [entry]) {
    if (typeof item === 'number') out.gainDb = item;
    else if (typeof item === 'string') out.label = item;
    else out.fx.push(fx(item));
  }
  return out;
}

const optNum = (v) => (v === undefined ? undefined : Number(v));

function importSong(dir, dest) {
  const id = basename(dir, '.vidsong');
  const files = readdirSync(dir);
  const pick = (test) => files.find(test);
  const infoFile = pick((f) => f.endsWith('.plist') && !f.includes('_filters'));
  const filtersFile = pick((f) => f.endsWith('_filters.plist'));
  const midiFile = pick((f) => extname(f) === '.mid');
  const mp3File = pick((f) => extname(f) === '.mp3');
  if (!infoFile || !midiFile) {
    console.warn(`skipping ${id}: no plist or midi`);
    return undefined;
  }

  const info = readPlist(join(dir, infoFile));
  const filters = filtersFile ? readPlist(join(dir, filtersFile)) : {};
  const master = chain(filters.Master ?? []);

  mkdirSync(dest, { recursive: true });
  copyFileSync(join(dir, midiFile), join(dest, 'song.mid'));
  if (mp3File) copyFileSync(join(dir, mp3File), join(dest, 'preview.mp3'));

  const song = {
    id,
    title: info.Name,
    artist: info.Artist ?? '',
    genre: info.Genre ?? '',
    parts: info.Samples.map((s) => ({
      name: s.Name,
      description: s.Description ?? '',
      pitched: s.Pitched === true,
      guideNote: optNum(s['Guide Note']),
      rootNote: optNum(s['Root Note']),
    })),
    master: master.fx,
    chains: (filters.Samples ?? []).map(chain),
    midi: 'song.mid',
    preview: mp3File ? 'preview.mp3' : undefined,
  };
  writeJson(join(dest, 'song.json'), song);
  return { id, title: song.title, artist: song.artist, genre: song.genre };
}

function importStyle(dir, dest) {
  const id = basename(dir, '.vidstyle').toLowerCase();
  const files = new Set(readdirSync(dir));
  const info = readPlist(join(dir, 'Info.plist'));
  const image = (name) => {
    if (!name) return undefined;
    if (files.has(name)) return name;
    console.warn(`${id}: missing image ${name}`);
    return undefined;
  };

  // Info names are like "05 Squaresville", the number is menu order
  const [, order = '99', name = info.Name] = String(info.Name).match(/^(\d+)\s+(.*)$/) ?? [];

  const scenes = {};
  for (const f of files) {
    if (!f.startsWith('scn.') || !f.endsWith('.plist')) continue;
    const root = readPlist(join(dir, f)).root;
    scenes[f.slice(0, -'.plist'.length)] = {
      background: image(root.background?.image),
      targets: (root.targets ?? []).map((t) => ({
        slot: t.sample - 1,
        x: t.transformation.x,
        y: t.transformation.y,
        width: t.dimensions.width,
        height: t.dimensions.height,
        rotation: t.transformation['rotation degrees'] ?? 0,
        mask: image(t.mask),
        frame: t.frame && {
          image: image(t.frame.image),
          width: t.frame.width,
          height: t.frame.height,
          dx: t.frame['x offset'] ?? 0,
          dy: t.frame['y offset'] ?? 0,
        },
      })),
    };
  }

  const perPart = (file) => (files.has(file) ? readPlist(join(dir, file)).Samples.map((c) => c.map(fx)) : []);

  mkdirSync(dest, { recursive: true });
  for (const f of files) if (/\.(png|jpe?g)$/i.test(f)) copyFileSync(join(dir, f), join(dest, f));

  const style = {
    id,
    name,
    order: Number(order),
    description: info.Description ?? '',
    menu: image('menu.png'),
    absentImage: image(info['Absent Image']),
    missingImage: image(info['Missing Image']),
    // the tv styles ship a static texture, horizontal_displace reads it as noise
    noise: files.has('sample.png') ? 'sample.png' : undefined,
    scenes,
    postprocs: perPart('postprocs.plist'),
    animations: perPart('animations.plist'),
  };
  writeJson(join(dest, 'style.json'), style);
  return { id, name, order: style.order, description: style.description, menu: style.menu };
}

const listDirs = (dir, ext) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .map((f) => join(dir, f));

rmSync(outDir, { recursive: true, force: true });

const songs = listDirs(join(appDir, 'Songs'), '.vidsong')
  .map((d) => importSong(d, join(outDir, 'songs', basename(d, '.vidsong'))))
  .filter(Boolean)
  .sort((a, b) => a.title.localeCompare(b.title));

const styles = listDirs(join(appDir, 'Styles'), '.vidstyle')
  .map((d) => importStyle(d, join(outDir, 'styles', basename(d, '.vidstyle').toLowerCase())))
  .sort((a, b) => a.order - b.order);

if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
writeJson(join(outDir, 'index.json'), { songs, styles });
console.log(`imported ${songs.length} songs, ${styles.length} styles -> ${outDir}`);
