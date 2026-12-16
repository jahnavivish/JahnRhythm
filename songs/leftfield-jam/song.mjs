// format's explained at the top of songs/huge-ham/song.mjs

const all = [0, 1, 2, 3, 4, 5];

export default {
  title: 'Leftfield Jam',
  artist: 'By jahnavi',
  genre: 'Electronic',
  als: 'Leftfield Jam.als',
  preview: { stems: ['stems/Leftfield Jam Section 1 Channel 1 Poly-8 C Minor 90bpm.wav', 'stems/Leftfield Jam Section 1 Channel 2 Drumbox C Minor 90bpm.wav', 'stems/Leftfield Jam Section 1 Channel 3 RetroBass C Minor 90bpm.wav', 'stems/Leftfield Jam Section 1 Channel 4 MiniMon C Minor 90bpm.wav'] },
  master: [
    { type: 'reverb', params: { preset: 'room' } },
    { type: 'compressor', params: { attack: 1, gainmakeup: 0, release: 300, threshold: -2 } },
  ],
  parts: [
    { name: '"Boom"', description: 'Say a deep, short "BOOM!"', track: 'Drumbox MIDI', keys: [[36, 48], [50, 55]], gainDb: -6 },
    { name: '"Ka"', description: 'Say, "KA!" Keep it snappy.', track: 'Drumbox MIDI', keys: [[37, 48], [43, 52]], gainDb: -7 },
    { name: '"Ts"', description: 'Whisper a quick "TS".', track: 'Drumbox MIDI', keys: [[38, 48], [42, 55], [44, 52], [45, 50]], gainDb: -9, pan: 78 },
    { name: '"Dum"', description: 'Sing a low "DUM" to the Guide Note.', track: 'RetroBass MIDI', guideNote: 60, rootNote: 48, voices: 1, gainDb: -7 },
    // 5 and 6 note chords in the set, top 4 is plenty for one voice
    { name: '"Ahh"', description: 'Sing "AHH" to the Guide Note.', track: 'Poly-8 MIDI', guideNote: 60, rootNote: 60, voices: 4, gainDb: -9, layerDb: -5, pan: 64 },
    {
      name: '"Bip"',
      description: 'Sing a quick "BIP" to the Guide Note.',
      track: 'MiniMon MIDI',
      guideNote: 60,
      rootNote: 48,
      gainDb: -10,
      pan: 50,
      fx: [{ type: 'echo', params: { delay: 333, decayratio: 0.3, drymix: 1, wetmix: 0.25 } }],
    },
  ],
  sections: [
    { bars: 2, play: [4], scene: 'scn.1.f0.s' },
    { bars: 2, play: [4, 5], scene: 'scn.2.f0.s' },
    { bars: 2, play: [4, 5, 0, 2], scene: 'scn.4.f1.s' },
    { bars: 2, play: [4, 5, 0, 2, 1, 3], scene: 'scn.6.f0.s' },
    { bars: 4, play: all, scene: 'scn.6.f1.c' },
    { bars: 2, play: [4, 3], scene: 'scn.2.f0.c' },
    { bars: 2, play: [0, 1, 2, 5], scene: 'scn.1.f0.s', follow: true },
    { bars: 2, play: all, show: [5, 4, 3, 0, 1], scene: 'scn.5.f1.s' },
    { bars: 2, play: all, scene: 'scn.6.f1.s' },
    { bars: 1, play: [0, 3, 4], show: [4], scene: 'scn.1.f0.finale', hit: true },
  ],
};
