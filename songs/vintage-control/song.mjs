// format's explained at the top of songs/huge-ham/song.mjs
// two drumbox tracks in this set, both play at once so they get merged

const all = [0, 1, 2, 3, 4, 5];

export default {
  title: 'Vintage Control',
  artist: 'By jahnavi',
  genre: 'Beats',
  als: 'Vintage Control.als',
  master: [
    { type: 'reverb', params: { preset: 'room' } },
    { type: 'compressor', params: { attack: 1, gainmakeup: 0, release: 300, threshold: -2 } },
  ],
  parts: [
    { name: 'Bass Drum', description: 'Make a low drum sound, like "BOM!"', track: 'Drumbox MIDI', keys: [[36, 48]], gainDb: -6 },
    { name: 'Knock', description: 'Knock on a table.', track: 'Drumbox MIDI', keys: [[37, 48], [41, 43]], gainDb: -7 },
    { name: 'Hi-hat', description: 'Make a quick cymbal sound, like "TSK!"', track: 'Drumbox MIDI', keys: [[38, 48]], gainDb: -9, pan: 80 },
    { name: 'Cymbal', description: 'Make a cymbal sound, like "PSHH!"', track: 'Drumbox MIDI', keys: [[49, 48], [48, 55], [45, 52]], gainDb: -10, pan: 48 },
    { name: 'Bass', description: 'Sing a low "DUM" to the Guide Note.', track: 'RetroBass MIDI', guideNote: 60, rootNote: 48, voices: 1, gainDb: -7 },
    { name: 'Melody', description: 'Sing "DOO" to the Guide Note.', track: 'Poly-8 MIDI', guideNote: 60, rootNote: 60, gainDb: -8, pan: 64 },
  ],
  sections: [
    { bars: 2, play: [5], scene: 'scn.1.f0.s' },
    { bars: 2, play: [5, 0], scene: 'scn.2.f0.s' },
    { bars: 2, play: [5, 0, 2, 1], scene: 'scn.4.f0.s' },
    { bars: 2, play: [5, 0, 2, 1, 4], scene: 'scn.5.f0.s' },
    { bars: 4, play: all, scene: 'scn.6.f0.s' },
    { bars: 2, play: [4, 3], scene: 'scn.2.f0.c' },
    { bars: 2, play: [0, 1, 2, 3], scene: 'scn.1.f0.s', follow: true },
    { bars: 2, play: all, scene: 'scn.6.f1.s' },
    { bars: 2, play: all, show: [5, 4, 0, 1], scene: 'scn.4.f1.c' },
    { bars: 1, play: [0, 4, 5], show: [5], scene: 'scn.1.f0.finale', hit: true },
  ],
};
