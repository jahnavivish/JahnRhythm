// reads the midi clips out of an ableton set (.als). gzipped or plain xml,
// groovebox exports are plain. first clip per track only, that's all groovebox makes

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const attr = (xml, tag) => xml.match(new RegExp(`<${tag} Value="([^"]*)"`))?.[1];

function clip(body) {
  const xml = body.match(/<MidiClip [\s\S]*?<\/MidiClip>/)?.[0];
  if (!xml) return undefined;
  const start = Number(attr(xml, 'LoopStart') ?? 0);
  const end = Number(attr(xml, 'LoopEnd'));
  const notes = [];
  for (const [, kt] of xml.matchAll(/<KeyTrack>([\s\S]*?)<\/KeyTrack>/g)) {
    const key = Number(attr(kt, 'MidiKey'));
    for (const [, a] of kt.matchAll(/<MidiNoteEvent ([^>]*)\/>/g)) {
      const get = (k) => a.match(new RegExp(`${k}="([^"]*)"`))?.[1];
      if (get('IsEnabled') === 'false') continue;
      const time = Number(get('Time'));
      if (time < start || time >= end) continue;
      notes.push({ time: time - start, duration: Number(get('Duration')), key, velocity: Math.round(Number(get('Velocity'))) });
    }
  }
  notes.sort((a, b) => a.time - b.time || b.key - a.key);
  return { loop: end - start, notes };
}

export function readAls(path) {
  const raw = readFileSync(path);
  const xml = (raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw).toString('utf8');

  const tempo = xml.match(/<Tempo>[\s\S]*?(?:<Manual|<FloatEvent [^>]*?) Value="([\d.]+)"/)?.[1];
  const tracks = [];
  for (const [, body] of xml.matchAll(/<MidiTrack Id="\d+">([\s\S]*?)<\/MidiTrack>/g)) {
    const c = clip(body);
    if (c) tracks.push({ name: attr(body, 'EffectiveName'), ...c });
  }
  // groovebox writes 97.000007629 for 97
  return { bpm: Math.round(Number(tempo) * 1000) / 1000, tracks };
}
