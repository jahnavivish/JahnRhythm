import { describe, expect, it } from 'vitest';
import { parseSmf, tickClock } from '../src/midi/smf';
import { writeSmf } from './smf-write.mjs';

const read = (buf) => parseSmf(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

describe('writeSmf', () => {
  it('round trips through the parser', () => {
    const smf = read(
      writeSmf(480, [
        { name: 'song', tempo: 90 },
        {
          name: 'SAMPLE 1',
          notes: [
            { tick: 0, duration: 240, key: 48, velocity: 100 },
            { tick: 240, duration: 240, key: 48, velocity: 80 },
            { tick: 960, duration: 100000, key: 60, velocity: 127 },
          ],
          ccs: [{ tick: 0, cc: 10, value: 80 }],
        },
        { name: 'EVENTS', texts: [{ tick: 0, text: '[scene scn.1.f0.s]' }, { tick: 1920, text: '[end]' }] },
      ]),
    );

    expect(smf.division).toBe(480);
    expect(smf.tracks.map((t) => t.name)).toEqual(['song', 'SAMPLE 1', 'EVENTS']);
    // back to back notes on the same key stay separate
    expect(smf.tracks[1].notes.map((n) => [n.tick, n.durationTicks, n.key, n.velocity])).toEqual([
      [0, 240, 48, 100],
      [240, 240, 48, 80],
      [960, 100000, 60, 127],
    ]);
    expect(smf.tracks[1].ccs).toEqual([{ tick: 0, controller: 10, value: 80 }]);
    expect(smf.tracks[2].texts.map((t) => t.text)).toEqual(['[scene scn.1.f0.s]', '[end]']);
    expect(tickClock(smf)(480)).toBeCloseTo(60 / 90);
  });
});
