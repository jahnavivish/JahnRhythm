import type { SongPart } from './content/types';

// one recorded sample for a song part: trimmed mono audio plus the camera frames
// that go with it, timed from the start of the sound
export interface Take {
  audio: AudioBuffer;
  frames: ImageBitmap[];
  frameTimes: number[];
  // semitones applied on top of every note, from correcting the take to the guide note
  correction: number;
  // what was actually sung, fractional midi. pitched parts only
  sung?: number;
}

// unpitched parts don't list a root, their midi is written around 48
const DEFAULT_ROOT = 48;

export function noteRate(part: SongPart, take: Take, key: number): number {
  return 2 ** ((key - (part.rootNote ?? DEFAULT_ROOT) + take.correction) / 12);
}

export function frameAt(take: Take, sampleTime: number): number {
  const times = take.frameTimes;
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid] <= sampleTime) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function disposeTake(take: Take) {
  for (const f of take.frames) f.close();
}
