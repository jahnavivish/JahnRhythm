// songs/<id>/song.mjs + the ableton set -> public/content/songs/<id>, in the
// same shape tools/import-content.mjs writes for harmonix's songs, then adds
// them to index.json. run it after the import (the import wipes content/)
//
// usage: node tools/build-songs.mjs [id ...]
// the song.mjs format is explained at the top of songs/huge-ham/song.mjs

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readAls } from './als.mjs';
import { writeSmf } from './smf-write.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'songs');
const outDir = join(root, 'public/content');

const DIVISION = 480;
const EVENT_BASE_KEY = 24;
const EPS = 1e-6;

const ticks = (beats) => Math.round(beats * DIVISION);
const slotCount = (scene) => Number(scene.split('.')[1]);
const label = (name) => name.replace(/"/g, '');

// "MiniMon MIDI" = every track with that name, "MiniMon MIDI#2" = only the 2nd one.
// a list mixes them. tracks remember which one of their name they are (nth)
function pick(set, refs) {
  return [refs].flat().flatMap((ref) => {
    const [name, n] = ref.split('#');
    const same = set.tracks.filter((t) => t.name === name).map((t, i) => ({ ...t, nth: i + 1 }));
    return n ? same.filter((t) => t.nth === Number(n)) : same;
  });
}

// [start, end) beat ranges where a part is playing, and what it plays there (a section's
// clips can swap it). back to back sections playing the same thing are merged
function runs(sections, part, track) {
  const out = [];
  for (const s of sections) {
    if (!s.play.includes(part)) continue;
    const ref = s.clips?.[part] ?? track;
    const last = out.at(-1);
    if (last && Math.abs(last.end - s.start) < EPS && !s.hit && String(last.ref) === String(ref)) last.end = s.end;
    else out.push({ start: s.start, end: s.end, hit: s.hit, ref });
  }
  return out;
}

// every note of the part's loops that starts inside a run. loops keep the
// set's phase (beat 0 of the song = beat 0 of every clip), same as groovebox
function place(tracks, run) {
  const out = [];
  for (const t of tracks) {
    for (let at = Math.floor(run.start / t.loop) * t.loop; at < run.end; at += t.loop) {
      for (const n of t.notes) {
        const time = at + n.time;
        if (time < run.start - EPS || time >= run.end - EPS) continue;
        if (run.hit && time > run.start + EPS) continue;
        out.push({ ...n, nth: t.nth, time, duration: Math.min(n.duration, run.end - time) });
      }
    }
  }
  return out.sort((a, b) => a.time - b.time || b.key - a.key);
}

// drums: keys are [from, to] or [from, to, nth] for one track only. one hit per onset,
// first listed key wins
function drums(notes, keys) {
  const byTime = new Map();
  for (const n of notes) {
    const rank = keys.findIndex(([k, , nth]) => k === n.key && (nth === undefined || nth === n.nth));
    if (rank < 0) continue;
    const t = Math.round(n.time / EPS);
    const prev = byTime.get(t);
    if (!prev || rank < prev.rank) byTime.set(t, { rank, note: { ...n, key: keys[rank][1] } });
  }
  return [[...byTime.values()].map((v) => v.note)];
}

// pitched: chords split top down, top note on the main track, the rest on
// layers. that's how harmonix does chords ("Mel 2", "Mel 2 1", "Mel 2 2")
function voices(notes, max) {
  const out = Array.from({ length: max }, () => []);
  let i = 0;
  while (i < notes.length) {
    let j = i;
    while (j < notes.length && Math.abs(notes[j].time - notes[i].time) < EPS) j++;
    notes.slice(i, j).slice(0, max).forEach((n, v) => out[v].push(n));
    i = j;
  }
  while (out.length > 1 && !out.at(-1).length) out.pop();
  return out;
}

// cue part -> slot for the scene, and with follow, keep swapping in whoever just hit
function cues(section, mains) {
  const n = slotCount(section.scene);
  const show = section.show ?? section.play;
  const out = Array.from({ length: n }, (_, slot) => ({ time: section.start, part: show[slot % show.length], slot }));
  if (!section.follow) return out;

  let rot = 0;
  let last = section.start;
  const shown = out.map((c) => c.part);
  const hits = section.play
    .flatMap((part) => mains[part].filter((x) => x.time > section.start + EPS && x.time < section.end - EPS).map((x) => ({ part, time: x.time })))
    .sort((a, b) => a.time - b.time || section.play.indexOf(a.part) - section.play.indexOf(b.part));
  for (const h of hits) {
    if (h.time - last < 0.5 - EPS || shown.includes(h.part)) continue;
    const slot = rot++ % n;
    shown[slot] = h.part;
    out.push({ time: h.time, part: h.part, slot });
    last = h.time;
  }
  return out;
}

function previewMp3(dir, preview, dest) {
  const stems = preview.stems.map((s) => join(dir, s));
  const seconds = preview.seconds ?? 10;
  const args = ['-y', '-v', 'error'];
  for (const s of stems) args.push('-stream_loop', '-1', '-i', s);
  args.push(
    '-filter_complex',
    `amix=inputs=${stems.length}:normalize=0,volume=${preview.volume ?? 0.8},alimiter=limit=0.9,afade=t=out:st=${seconds - 1}:d=1`,
    '-t', String(seconds), '-ac', '2', '-b:a', '128k', dest,
  );
  execFileSync('ffmpeg', args);
}

async function build(id) {
  const dir = join(srcDir, id);
  const spec = (await import(pathToFileURL(join(dir, 'song.mjs')))).default;
  const set = readAls(join(dir, spec.als));
  const bpm = spec.bpm ?? set.bpm;
  const beatsPerBar = spec.beatsPerBar ?? 4;

  let beat = 0;
  const sections = spec.sections.map((s) => {
    const start = beat;
    beat += s.bars * beatsPerBar;
    return { ...s, start, end: beat };
  });
  const end = beat;

  const samples = [];
  const chains = [];
  const mains = [];
  spec.parts.forEach((p, i) => {
    const notes = runs(sections, i, p.track).flatMap((run) => {
      const tracks = pick(set, run.ref);
      if (!tracks.length) throw new Error(`${id}: no track ${run.ref} in ${spec.als}`);
      return place(tracks, run);
    });
    const lanes = p.keys ? drums(notes, p.keys) : voices(notes, p.voices ?? 3);
    mains.push(lanes[0]);

    lanes.forEach((lane, v) => {
      const pan = p.pan === undefined ? undefined : Math.max(0, Math.min(127, p.pan + (v % 2 ? -1 : 1) * Math.ceil(v / 2) * 14));
      samples.push({
        name: v ? `SAMPLE ${i + 1} ${v}` : `SAMPLE ${i + 1}`,
        notes: lane.map((n) => ({ tick: ticks(n.time), duration: Math.max(1, ticks(n.duration)), key: n.key, velocity: n.velocity })),
        ccs: pan === undefined ? [] : [{ tick: 0, cc: 10, value: pan }],
      });
      chains.push({
        gainDb: p.gainDb + (v ? (p.layerDb ?? -4) : 0),
        fx: p.fx ?? [],
        label: v ? `${label(p.name)} ${v}` : label(p.name),
      });
    });
  });

  const events = { name: 'EVENTS', notes: [], texts: [] };
  for (const s of sections) {
    events.texts.push({ tick: ticks(s.start), text: `[scene ${s.scene}]` });
    for (const c of cues(s, mains)) {
      events.notes.push({ tick: ticks(c.time), duration: DIVISION / 4, key: EVENT_BASE_KEY + 12 * c.part + c.slot, velocity: 100 });
    }
  }
  events.texts.push({ tick: ticks(end), text: '[end]' });

  const dest = join(outDir, 'songs', id);
  mkdirSync(dest, { recursive: true });
  writeFileSync(join(dest, 'song.mid'), writeSmf(DIVISION, [{ name: id, tempo: bpm }, ...samples, events]));
  if (spec.preview) previewMp3(dir, spec.preview, join(dest, 'preview.mp3'));

  const song = {
    id,
    title: spec.title,
    artist: spec.artist,
    genre: spec.genre,
    parts: spec.parts.map((p) => ({
      name: p.name,
      description: p.description,
      pitched: !p.keys,
      guideNote: p.keys ? undefined : p.guideNote,
      rootNote: p.keys ? undefined : p.rootNote,
    })),
    master: spec.master,
    chains,
    midi: 'song.mid',
    preview: spec.preview ? 'preview.mp3' : undefined,
  };
  writeFileSync(join(dest, 'song.json'), JSON.stringify(song, null, 1));
  console.log(`${id}: ${bpm}bpm, ${end} beats (${((end * 60) / bpm).toFixed(1)}s), ${samples.length} sample tracks`);
  return { id, title: song.title, artist: song.artist, genre: song.genre, mine: true };
}

// no import (like on the deploy) = an index with just my stuff
const indexFile = join(outDir, 'index.json');
if (!existsSync(indexFile)) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(indexFile, JSON.stringify({ songs: [], styles: [] }));
}

const ids = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(srcDir).filter((d) => existsSync(join(srcDir, d, 'song.mjs')));
const built = [];
for (const id of ids) built.push(await build(id));

const index = JSON.parse(readFileSync(indexFile, 'utf8'));
index.songs = [...index.songs.filter((s) => !ids.includes(s.id)), ...built].sort((a, b) => a.title.localeCompare(b.title));
writeFileSync(indexFile, JSON.stringify(index, null, 1));
