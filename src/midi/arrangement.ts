import type { Chain, SongPack } from '../content/types';
import { tickClock, type Smf } from './smf';

// one SAMPLE track per chain. a name ending in " <n>" ("SAMPLE 1 1") is a layer of the track
// before it. EVENTS has the scene markers and [end], and its notes are 24 + 12 * part + slot

export interface Note {
  time: number;
  duration: number;
  key: number;
  velocity: number;
}

export interface CcPoint {
  time: number;
  value: number;
}

export interface Track {
  name: string;
  chain: Chain;
  notes: Note[];
  ccs: Map<number, CcPoint[]>;
}

export interface Part {
  // tracks[0] is the main one and drives the video, the rest are layers
  tracks: Track[];
}

export interface SceneCue {
  time: number;
  scene: string;
}

export interface SlotCue {
  time: number;
  part: number;
  slot: number;
}

export interface Arrangement {
  parts: Part[];
  scenes: SceneCue[];
  slotCues: SlotCue[];
  duration: number;
}

export const SLOTS = 6;
const EVENT_BASE_KEY = 24;

const isLayer = (name: string) => /\s\d+$/.test(name.replace(/^SAMPLE\s*/, ''));

export function buildArrangement(song: SongPack, smf: Smf): Arrangement {
  const seconds = tickClock(smf);
  const parts: Part[] = [];
  let lastNoteEnd = 0;

  const sampleTracks = smf.tracks.filter((t) => t.name.startsWith('SAMPLE'));
  sampleTracks.forEach((mt, i) => {
    const notes = mt.notes.map((n) => {
      const time = seconds(n.tick);
      const duration = seconds(n.tick + n.durationTicks) - time;
      lastNoteEnd = Math.max(lastNoteEnd, time + duration);
      return { time, duration, key: n.key, velocity: n.velocity };
    });
    const ccs = new Map<number, CcPoint[]>();
    for (const c of mt.ccs) {
      if (!ccs.has(c.controller)) ccs.set(c.controller, []);
      ccs.get(c.controller)!.push({ time: seconds(c.tick), value: c.value });
    }
    const track = { name: mt.name, chain: song.chains[i] ?? { gainDb: 0, fx: [] }, notes, ccs };

    if (isLayer(mt.name) && parts.length > 0) parts[parts.length - 1].tracks.push(track);
    else parts.push({ tracks: [track] });
  });

  if (parts.length !== song.parts.length) {
    console.warn(`${song.id}: midi has ${parts.length} parts, song lists ${song.parts.length}`);
  }

  const scenes: SceneCue[] = [];
  let end: number | undefined;
  for (const t of smf.tracks) {
    for (const { tick, text } of t.texts) {
      const scene = text.match(/\[scene\s+(scn\.\d+\.f\d+\.\w+)/);
      if (scene) scenes.push({ time: seconds(tick), scene: scene[1] });
      else if (text.startsWith('[end]')) end = seconds(tick);
    }
  }
  scenes.sort((a, b) => a.time - b.time);

  const slotCues: SlotCue[] = [];
  const events = smf.tracks.find((t) => t.name === 'EVENTS');
  for (const n of events?.notes ?? []) {
    const k = n.key - EVENT_BASE_KEY;
    const part = Math.floor(k / 12);
    const slot = k % 12;
    if (k < 0 || part >= parts.length || slot >= SLOTS) continue;
    slotCues.push({ time: seconds(n.tick), part, slot });
  }
  slotCues.sort((a, b) => a.time - b.time);

  return { parts: parts.slice(0, song.parts.length), scenes, slotCues, duration: end ?? lastNoteEnd };
}

// index of the last item with time <= t, -1 if none
export function lastAtOrBefore<T extends { time: number }>(items: T[], t: number): number {
  let lo = 0;
  let hi = items.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (items[mid].time <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

export function sceneAt(arr: Arrangement, t: number): string | undefined {
  return arr.scenes[Math.max(0, lastAtOrBefore(arr.scenes, t))]?.scene;
}

// which part sits in each slot at time t. slots start out as part n -> slot n
export function slotsAt(arr: Arrangement, t: number): number[] {
  const slots = Array.from({ length: SLOTS }, (_, i) => i);
  for (const cue of arr.slotCues) {
    if (cue.time > t) break;
    slots[cue.slot] = cue.part;
  }
  return slots;
}
