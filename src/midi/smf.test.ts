import { describe, expect, it } from 'vitest';
import { parseSmf, tickClock } from './smf';
import { cc, midiFile, name, note, tempo, text } from './test-midi';

describe('parseSmf', () => {
  it('pairs notes and keeps ccs, names and text', () => {
    const smf = parseSmf(
      midiFile([
        [name('song'), tempo(0, 120)],
        [name('SAMPLE 1'), ...note(0, 240, 60, 90), ...note(480, 480, 62), cc(10, 10, 64), text(960, '[end]')],
      ]),
    );
    expect(smf.division).toBe(480);
    const t = smf.tracks[1];
    expect(t.name).toBe('SAMPLE 1');
    expect(t.notes).toEqual([
      { tick: 0, durationTicks: 240, key: 60, velocity: 90 },
      { tick: 480, durationTicks: 480, key: 62, velocity: 100 },
    ]);
    expect(t.ccs).toEqual([{ tick: 10, controller: 10, value: 64 }]);
    expect(t.texts).toEqual([{ tick: 960, text: '[end]' }]);
  });

  it('closes overlapping same-key notes first in first out', () => {
    const smf = parseSmf(midiFile([[...note(0, 480, 60), ...note(240, 480, 60)]]));
    expect(smf.tracks[0].notes.map((n) => [n.tick, n.durationTicks])).toEqual([
      [0, 480],
      [240, 480],
    ]);
  });

  it('handles running status, including after a meta event', () => {
    // note on, then two more note-ons (vel 0 = off) without status bytes, a meta in between
    const bytes = [
      0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96,
      0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 17,
      0, 0x90, 60, 100,
      48, 0xff, 0x01, 1, 0x41,
      0, 60, 0,
      0, 0xff, 0x2f, 0,
    ];
    const smf = parseSmf(new Uint8Array(bytes).buffer);
    expect(smf.tracks[0].notes).toEqual([{ tick: 0, durationTicks: 48, key: 60, velocity: 100 }]);
  });
});

describe('tickClock', () => {
  it('follows tempo changes', () => {
    const smf = parseSmf(midiFile([[tempo(0, 120), tempo(960, 60)]]));
    const s = tickClock(smf);
    expect(s(480)).toBeCloseTo(0.5);
    expect(s(960)).toBeCloseTo(1);
    expect(s(1440)).toBeCloseTo(2);
  });

  it('defaults to 120bpm with no tempo', () => {
    expect(tickClock(parseSmf(midiFile([[]])))(960)).toBeCloseTo(1);
  });
});
