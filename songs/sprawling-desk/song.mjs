// format's explained at the top of songs/huge-ham/song.mjs
// no bass track in this one, the minimon arp sits under everything instead.
// kit's laid out different from the other sets: 40 is the kick, 46 the backbeat

const all = [0, 1, 2, 3, 4, 5];
const stem = (n) => `Samples/Imported/Sprawling Desk Section 1 Channel ${n} C Major 70bpm.wav`;

export default {
  title: 'Sprawling Desk',
  artist: 'By jahnavi',
  genre: 'Lo-fi',
  als: 'Sprawling Desk.als',
  preview: { stems: [stem('1 Drumbox'), stem('2 Poly-8'), stem('3 Horizon'), stem('4 MiniMon')] },
  master: [
    { type: 'reverb', params: { preset: 'room' } },
    { type: 'compressor', params: { attack: 1, gainmakeup: 0, release: 300, threshold: -2 } },
  ],
  parts: [
    { name: 'Bass Drum', description: 'Make a low drum sound, like "BOM!"', track: 'Drumbox MIDI', keys: [[40, 48]], gainDb: -6 },
    { name: 'Click', description: 'Click your tongue!', track: 'Drumbox MIDI', keys: [[46, 48], [41, 43], [45, 52]], gainDb: -7, pan: 48 },
    { name: 'Hi-hat', description: 'Make a quick cymbal sound, like "TSK!"', track: 'Drumbox MIDI', keys: [[38, 48], [43, 45], [48, 55]], gainDb: -10, pan: 80 },
    {
      name: '"Bop"',
      description: 'Sing a short "BOP" to the Guide Note.',
      track: 'MiniMon MIDI',
      guideNote: 55,
      rootNote: 55,
      voices: 1,
      gainDb: -9,
      fx: [{ type: 'echo', params: { delay: 643, decayratio: 0.3, drymix: 1, wetmix: 0.2 } }],
    },
    { name: '"Hey"', description: 'Sing "HEY" to the Guide Note.', track: 'Horizon MIDI', guideNote: 60, rootNote: 60, voices: 3, gainDb: -10, layerDb: -5, pan: 72 },
    { name: '"Ooh"', description: 'Sing a long "OOH" to the Guide Note.', track: 'Poly-8 MIDI', guideNote: 60, rootNote: 60, voices: 4, gainDb: -11, layerDb: -5, pan: 56 },
  ],
  sections: [
    { bars: 2, play: [5], scene: 'scn.1.f0.s' },
    { bars: 2, play: [5, 3], scene: 'scn.2.f0.s' },
    { bars: 2, play: [5, 3, 0, 2], scene: 'scn.4.f0.s' },
    { bars: 4, play: all, scene: 'scn.6.f0.s' },
    { bars: 2, play: [4, 1], scene: 'scn.2.f0.c' },
    { bars: 2, play: [0, 1, 2, 3], scene: 'scn.1.f0.s', follow: true },
    { bars: 2, play: all, scene: 'scn.6.f1.s' },
    { bars: 1, play: [0, 3, 5], show: [5], scene: 'scn.1.f0.finale', hit: true },
  ],
};
