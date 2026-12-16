// format's explained at the top of songs/huge-ham/song.mjs
// two drumbox tracks that use the same keys for different sounds (42 is the clap in #1,
// the hats in #2), so drum keys here say which track: [from, to, track]

const all = [0, 1, 2, 3, 4, 5];
const stem = (n) => `Samples/Imported/Funky Worm Section 1 Channel ${n} C Dorian 97bpm.wav`;

export default {
  title: 'Funky Worm',
  artist: 'By jahnavi',
  genre: 'Funk',
  als: 'Funky Worm.als',
  preview: { stems: [stem('1 Drumbox'), stem('2 Drumbox'), stem('3 Poly-8'), stem('4 RetroBass')] },
  master: [
    { type: 'reverb', params: { preset: 'room' } },
    { type: 'compressor', params: { attack: 1, gainmakeup: 0, release: 300, threshold: -2 } },
  ],
  parts: [
    { name: '"Boom"', description: 'Say a deep, short "BOOM!"', track: 'Drumbox MIDI', keys: [[36, 48], [40, 48, 2], [45, 43, 2], [51, 43, 1]], gainDb: -6 },
    { name: '"Ka"', description: 'Say, "KA!" Keep it snappy.', track: 'Drumbox MIDI', keys: [[42, 48, 1], [37, 48, 2], [44, 50, 2], [48, 53, 2]], gainDb: -7 },
    { name: '"Ts"', description: 'Whisper a quick "TS".', track: 'Drumbox MIDI', keys: [[42, 48, 2], [41, 50, 1], [38, 53, 1]], gainDb: -10, pan: 80 },
    { name: '"Tok"', description: 'Click your tongue, "TOK!"', track: 'Drumbox MIDI', keys: [[39, 48, 1], [43, 52, 1], [43, 45, 2]], gainDb: -9, pan: 48 },
    { name: '"Dum"', description: 'Sing a low "DUM" to the Guide Note.', track: 'RetroBass MIDI', guideNote: 60, rootNote: 48, voices: 1, gainDb: -7 },
    { name: '"Ahh"', description: 'Sing "AHH" to the Guide Note.', track: 'Poly-8 MIDI', guideNote: 60, rootNote: 60, voices: 4, gainDb: -10, layerDb: -5, pan: 64 },
  ],
  sections: [
    { bars: 2, play: [5], scene: 'scn.1.f0.s' },
    { bars: 2, play: [5, 0], scene: 'scn.2.f0.s' },
    { bars: 2, play: [5, 0, 1, 2], scene: 'scn.4.f0.s' },
    { bars: 2, play: [5, 0, 1, 2, 4], scene: 'scn.5.f0.s' },
    { bars: 4, play: all, scene: 'scn.6.f0.s' },
    { bars: 2, play: [4, 3], scene: 'scn.2.f0.c' },
    { bars: 2, play: [0, 1, 2, 3], scene: 'scn.1.f0.s', follow: true },
    { bars: 2, play: all, scene: 'scn.6.f1.s' },
    { bars: 2, play: all, show: [5, 4, 0, 1], scene: 'scn.4.f1.c' },
    { bars: 1, play: [0, 4, 5], show: [5], scene: 'scn.1.f0.finale', hit: true },
  ],
};
