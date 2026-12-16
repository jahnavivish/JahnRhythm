import type { Scene, SongPack, StylePack } from '../content/types';
import { lastAtOrBefore, sceneAt, slotsAt, type Arrangement } from '../midi/arrangement';
import { frameAt, noteRate, type Take } from '../take';

export type Tile =
  | {
      kind: 'video';
      part: number;
      frame: number;
      // 0..1 through the sample, the displace effect fades out over the start of it
      progress: number;
      // 1 on a hit, decays. drives the scale animation
      pulse: number;
    }
  // recorded, but the part hasn't played yet
  | { kind: 'absent' }
  // never recorded
  | { kind: 'missing' };

export interface StageFrame {
  scene?: Scene;
  tiles: Tile[];
}

const PULSE_DECAY = 0.12;

function partTile(song: SongPack, arr: Arrangement, takes: (Take | undefined)[], part: number, t: number): Tile {
  const take = takes[part];
  const track = arr.parts[part]?.tracks[0];
  if (!take || !track) return { kind: 'missing' };
  const i = lastAtOrBefore(track.notes, t);
  if (i < 0) return { kind: 'absent' };

  // video follows the main track's latest hit, at the same rate as the audio. it keeps
  // playing past the note into the take's extra frames, then holds the last one
  const note = track.notes[i];
  const since = t - note.time;
  const sampleTime = since * noteRate(song.parts[part], take, note.key);
  return {
    kind: 'video',
    part,
    frame: frameAt(take, sampleTime),
    progress: Math.min(1, sampleTime / take.audio.duration),
    pulse: Math.exp(-since / PULSE_DECAY),
  };
}

export function stageAt(
  song: SongPack,
  arr: Arrangement,
  style: StylePack,
  takes: (Take | undefined)[],
  t: number,
): StageFrame {
  const name = sceneAt(arr, t);
  const scene = (name && style.scenes[name]) || style.scenes['scn.1.f0.s'];
  const slots = slotsAt(arr, t);
  return { scene, tiles: slots.map((part) => partTile(song, arr, takes, part, t)) };
}
