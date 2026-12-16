import { describe, expect, it } from 'vitest';
import { detectPitch, findSound, guideCorrection, hzToMidi, midiToHz, yin } from './dsp';

const SR = 48000;

function tone(hz: number, seconds: number, amp = 0.5) {
  const out = new Float32Array(Math.round(SR * seconds));
  // a few harmonics so it's not a trivially clean sine
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    out[i] = amp * (Math.sin(2 * Math.PI * hz * t) + 0.5 * Math.sin(4 * Math.PI * hz * t) + 0.25 * Math.sin(6 * Math.PI * hz * t)) / 1.75;
  }
  return out;
}

function withSilence(before: number, sound: Float32Array, after: number) {
  const out = new Float32Array(Math.round(SR * before) + sound.length + Math.round(SR * after));
  out.set(sound, Math.round(SR * before));
  return out;
}

describe('midi <-> hz', () => {
  it('round trips', () => {
    expect(midiToHz(69)).toBe(440);
    expect(hzToMidi(midiToHz(60))).toBeCloseTo(60);
  });
});

describe('findSound', () => {
  it('finds the sound inside silence', () => {
    const s = findSound(withSilence(0.4, tone(220, 0.5), 0.6), SR)!;
    expect(s.start / SR).toBeGreaterThan(0.38);
    expect(s.start / SR).toBeLessThan(0.41);
    expect(s.end / SR).toBeGreaterThan(0.9);
    expect(s.end / SR).toBeLessThan(0.97);
  });

  it('ignores low noise', () => {
    const noise = new Float32Array(SR).map(() => (Math.random() - 0.5) * 0.002);
    expect(findSound(noise, SR)).toBeUndefined();
  });
});

describe('pitch', () => {
  it.each([110, 196, 261.63, 440, 660])('yin finds %f hz', (hz) => {
    expect(yin(tone(hz, 0.05), SR)).toBeCloseTo(hz, 0);
  });

  it('detectPitch gives a midi note', () => {
    expect(detectPitch(tone(midiToHz(57), 0.6), SR)).toBeCloseTo(57, 1);
  });

  it('is undefined for noise', () => {
    const noise = new Float32Array(SR / 2).map(() => Math.random() - 0.5);
    expect(detectPitch(noise, SR)).toBeUndefined();
  });

  it('folds corrections into an octave', () => {
    expect(guideCorrection(58.5, 60)).toBeCloseTo(1.5);
    expect(guideCorrection(48.2, 60)).toBeCloseTo(-0.2);
    expect(guideCorrection(66, 60)).toBe(-6);
  });
});
