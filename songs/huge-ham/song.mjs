// parts = who you record, sections = the arrangement, top to bottom
// play: who's heard. show: who's on screen (defaults to play). follow: tiles jump to
// whoever just hit. hit: only the first beat, for the ending
// track: 'Name' = every track with that name, 'Name#2' = just the 2nd. clips: { part: track }
// swaps what a part plays for one section. drum keys can be [from, to, n] for track n only

const all = [0, 1, 2, 3, 4, 5];

export default {
  title: 'Huge Ham',
  artist: 'By jahnavi',
  genre: 'Electro',
  als: 'Huge Ham.als',
  preview: { stems: ['stems/Huge Ham Section 1 Channel 1 Drumbox A Major 100bpm.wav', 'stems/Huge Ham Section 1 Channel 2 RetroBass A Major 100bpm.wav', 'stems/Huge Ham Section 1 Channel 3 Poly-8 A Major 100bpm.wav', 'stems/Huge Ham Section 1 Channel 4 Horizon A Major 100bpm.wav'] },
  master: [
    { type: 'reverb', params: { preset: 'room' } },
    { type: 'compressor', params: { attack: 1, gainmakeup: 0, release: 300, threshold: -2 } },
  ],
  parts: [
    { name: 'Bass Drum', description: 'Make a low drum sound, like "BOM!"', track: 'Drumbox MIDI', keys: [[36, 48], [40, 43]], gainDb: -6 },
    { name: 'Clap', description: 'Clap your hands!', track: 'Drumbox MIDI', keys: [[37, 48], [41, 50], [45, 45]], gainDb: -7 },
    { name: 'Hi-hat', description: 'Make a quick cymbal sound, like "TSK!"', track: 'Drumbox MIDI', keys: [[38, 48], [42, 53]], gainDb: -9, pan: 80 },
    { name: 'Bass', description: 'Sing a low "BWOW" to the Guide Note.', track: 'RetroBass MIDI', guideNote: 57, rootNote: 57, voices: 1, gainDb: -7 },
    { name: '"Bah"', description: 'Sing a short "BAH" to the Guide Note.', track: 'Poly-8 MIDI', guideNote: 57, rootNote: 69, gainDb: -8, pan: 64 },
    {
      name: 'Hum',
      description: 'Hum the Guide Note.',
      track: 'Horizon MIDI',
      guideNote: 57,
      rootNote: 81,
      voices: 2,
      gainDb: -9,
      pan: 56,
      fx: [{ type: 'echo', params: { delay: 450, decayratio: 0.35, drymix: 1, wetmix: 0.3 } }],
    },
  ],
  sections: [
    { bars: 2, play: [4], scene: 'scn.1.f0.s' },
    { bars: 2, play: [4, 0], scene: 'scn.2.f0.s' },
    { bars: 2, play: [4, 0, 2], scene: 'scn.3.f0.s' },
    { bars: 2, play: [4, 0, 2, 1, 3], show: [3, 0, 1, 4], scene: 'scn.4.f0.s' },
    // horizon's 8 bar loop starts over right here
    { bars: 4, play: all, scene: 'scn.6.f0.s' },
    { bars: 2, play: [3, 5], scene: 'scn.2.f0.c' },
    { bars: 2, play: [0, 1, 2, 3], scene: 'scn.1.f0.s', follow: true },
    { bars: 2, play: all, scene: 'scn.6.f1.s' },
    { bars: 2, play: all, show: [5, 4, 3, 0, 1], scene: 'scn.5.f1.c' },
    { bars: 1, play: [0, 3, 4, 5], show: [4], scene: 'scn.1.f0.finale', hit: true },
  ],
};
