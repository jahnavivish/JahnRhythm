import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SongPack, StylePack } from '../content/types';
import { buildArrangement, sceneAt, slotsAt } from './arrangement';
import { parseSmf } from './smf';
import { cc, midiFile, name, note, tempo, text } from './test-midi';

const song = (parts: number, chains: string[]): SongPack => ({
  id: 't',
  title: 't',
  artist: '',
  genre: '',
  parts: Array.from({ length: parts }, (_, i) => ({ name: `p${i}`, description: '', pitched: false })),
  master: [],
  chains: chains.map((label) => ({ label, gainDb: -6, fx: [] })),
  midi: 'song.mid',
});

describe('buildArrangement', () => {
  const smf = parseSmf(
    midiFile([
      [name('t'), tempo(0, 120)],
      [name('SAMPLE kick'), ...note(0, 240, 48), cc(0, 10, 20)],
      [name('SAMPLE kick 1'), ...note(0, 240, 36)],
      [name('SAMPLE 2'), ...note(480, 240, 50)],
      [name('SAMPLE 3'), ...note(960, 240, 52)],
      [
        name('EVENTS'),
        text(0, '[scene scn.2.f0.s]'),
        text(960, '[scene scn.3.f1.c]]'),
        text(1920, '[end]'),
        ...note(0, 480, 24 + 12 * 2 + 0), // part 2 -> slot 0
        ...note(960, 480, 24 + 12 * 0 + 1), // part 0 -> slot 1
        ...note(960, 480, 24 + 12 * 9 + 0), // no part 9, ignored
      ],
    ]),
  );
  const arr = buildArrangement(song(3, ['kick', 'kick 1', 'snare', 'hat']), smf);

  it('folds " <n>" tracks into the part before them as layers', () => {
    expect(arr.parts.map((p) => p.tracks.map((t) => t.name))).toEqual([
      ['SAMPLE kick', 'SAMPLE kick 1'],
      ['SAMPLE 2'],
      ['SAMPLE 3'],
    ]);
  });

  it('gives each track its chain in order', () => {
    expect(arr.parts[1].tracks[0].chain.label).toBe('snare');
    expect(arr.parts[0].tracks[1].chain.label).toBe('kick 1');
  });

  it('converts to seconds', () => {
    expect(arr.parts[1].tracks[0].notes[0]).toEqual({ time: 0.5, duration: 0.25, key: 50, velocity: 100 });
    expect(arr.parts[0].tracks[0].ccs.get(10)).toEqual([{ time: 0, value: 20 }]);
  });

  it('reads scenes, slot cues and the end marker', () => {
    expect(arr.duration).toBe(2);
    expect(arr.scenes).toEqual([
      { time: 0, scene: 'scn.2.f0.s' },
      { time: 1, scene: 'scn.3.f1.c' },
    ]);
    expect(arr.slotCues).toEqual([
      { time: 0, part: 2, slot: 0 },
      { time: 1, part: 0, slot: 1 },
    ]);
  });

  it('answers scene and slot queries over time', () => {
    expect(sceneAt(arr, 0.99)).toBe('scn.2.f0.s');
    expect(sceneAt(arr, 1)).toBe('scn.3.f1.c');
    expect(slotsAt(arr, 0.5)).toEqual([2, 1, 2, 3, 4, 5]);
    expect(slotsAt(arr, 1.5)).toEqual([2, 0, 2, 3, 4, 5]);
  });
});

// runs against the real imported content when it's there (npm run import)
const CONTENT = 'public/content';
describe.skipIf(!existsSync(CONTENT))('imported content', () => {
  const read = <T>(p: string): T => JSON.parse(readFileSync(`${CONTENT}/${p}`, 'utf8'));
  const styles = readdirSync(`${CONTENT}/styles`).map((id) => read<StylePack>(`styles/${id}/style.json`));

  for (const id of readdirSync(`${CONTENT}/songs`)) {
    it(id, () => {
      const pack = read<SongPack>(`songs/${id}/song.json`);
      const buf = readFileSync(`${CONTENT}/songs/${id}/song.mid`);
      const smf = parseSmf(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
      const arr = buildArrangement(pack, smf);

      expect(arr.parts).toHaveLength(pack.parts.length);
      expect(smf.tracks.filter((t) => t.name.startsWith('SAMPLE'))).toHaveLength(pack.chains.length);
      expect(arr.scenes.length).toBeGreaterThan(0);
      expect(arr.duration).toBeGreaterThan(10);
      for (const s of styles) {
        for (const cue of arr.scenes) expect(s.scenes, `${s.id} ${cue.scene}`).toHaveProperty([cue.scene]);
      }
    });
  }
});
