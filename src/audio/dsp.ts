export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);
export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function rmsEnvelope(samples: Float32Array, windowSize: number): Float32Array {
  const env = new Float32Array(Math.ceil(samples.length / windowSize));
  for (let w = 0; w < env.length; w++) {
    let sum = 0;
    const end = Math.min(samples.length, (w + 1) * windowSize);
    for (let i = w * windowSize; i < end; i++) sum += samples[i] * samples[i];
    env[w] = Math.sqrt(sum / (end - w * windowSize));
  }
  return env;
}

// where the sound starts and stops inside a recording, in samples.
// undefined if it's basically silence
export function findSound(samples: Float32Array, sampleRate: number): { start: number; end: number } | undefined {
  const win = Math.max(1, Math.round(sampleRate * 0.005));
  const env = rmsEnvelope(samples, win);
  const peak = env.reduce((a, b) => Math.max(a, b), 0);
  if (peak < 0.01) return undefined;

  const on = Math.max(0.008, peak * 0.12);
  const off = Math.max(0.004, peak * 0.03);
  let first = env.findIndex((v) => v >= on);
  let last = env.length - 1;
  while (last > first && env[last] < off) last--;

  // a little pre-roll so the attack isn't clipped, a little tail for the decay
  first = Math.max(0, first - 2);
  return {
    start: first * win,
    end: Math.min(samples.length, (last + 1) * win + Math.round(sampleRate * 0.05)),
  };
}

// yin pitch detection on one frame. hz, or undefined if it can't tell
export function yin(frame: Float32Array, sampleRate: number, minHz = 70, maxHz = 1100, threshold = 0.15) {
  const half = Math.floor(frame.length / 2);
  const tauMin = Math.max(2, Math.floor(sampleRate / maxHz));
  const tauMax = Math.min(half - 1, Math.ceil(sampleRate / minHz));
  if (tauMax <= tauMin) return undefined;

  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    let d = 0;
    for (let j = 0; j < half; j++) {
      const diff = frame[j] - frame[j + tau];
      d += diff * diff;
    }
    running += d;
    cmnd[tau] = running > 0 ? (d * tau) / running : 1;
  }

  let tau = tauMin;
  while (tau <= tauMax && cmnd[tau] >= threshold) tau++;
  if (tau > tauMax) return undefined;
  while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) tau++;

  const a = cmnd[tau - 1];
  const b = cmnd[tau];
  const c = tau + 1 <= tauMax ? cmnd[tau + 1] : b;
  const denom = a - 2 * b + c;
  const refined = denom !== 0 ? tau + (a - c) / (2 * denom) : tau;
  return sampleRate / refined;
}

// pitch of a (trimmed) sung sample as a fractional midi note. runs yin across the
// loud part and takes the median so the scoop at the start doesn't win
export function detectPitch(samples: Float32Array, sampleRate: number): number | undefined {
  const size = 2048;
  const hop = 512;
  if (samples.length < size) return undefined;

  const levels: number[] = [];
  for (let i = 0; i + size <= samples.length; i += hop) {
    let sum = 0;
    for (let j = i; j < i + size; j++) sum += samples[j] * samples[j];
    levels.push(Math.sqrt(sum / size));
  }
  const loud = Math.max(...levels) * 0.4;

  const notes: number[] = [];
  levels.forEach((level, w) => {
    if (level < loud) return;
    const hz = yin(samples.subarray(w * hop, w * hop + size), sampleRate);
    if (hz) notes.push(hzToMidi(hz));
  });
  if (notes.length === 0) return undefined;
  notes.sort((x, y) => x - y);
  return notes[Math.floor(notes.length / 2)];
}

// semitones to shift a sung note onto the guide note. folds to the nearest octave so
// singing it an octave down isn't turned into a chipmunk
export function guideCorrection(detected: number, guide: number): number {
  const diff = guide - detected;
  return diff - 12 * Math.round(diff / 12);
}
