// format's explained at the top of songs/huge-ham/song.mjs
// four minimon tracks in this set, all called "MiniMon MIDI". #n picks one:
//   #1 calm 8th arp (mid)   #2 busy low riff   #3 steady bassline   #4 fast high lead
// dum plays the low ones and bip the high ones, swapped per section with clips,
// so there's never more than one low + one high minimon going

const all = [0, 1, 2, 3, 4, 5];
const stem = (n) => `Samples/Imported/Raw Attraction Section 1 Channel ${n} C Minor 120bpm.wav`;

export default {
  title: 'Raw Attraction',
  artist: 'By jahnavi',
  genre: 'Electronic',
  als: 'Raw Attraction.als',
  // horizon, poly-8, drumbox, minimon #1 and #3. the other two would crowd it
  preview: { stems: [stem('1 Horizon'), stem('2 Poly-8'), stem('3 Drumbox'), stem('4 MiniMon'), stem('6 MiniMon')] },
  master: [
    { type: 'reverb', params: { preset: 'room' } },
    { type: 'compressor', params: { attack: 1, gainmakeup: 0, release: 300, threshold: -2 } },
  ],
  parts: [
    { name: '"Boom"', description: 'Say a deep, short "BOOM!"', track: 'Drumbox MIDI', keys: [[36, 48]], gainDb: -6 },
    { name: '"Ka"', description: 'Say, "KA!" Keep it snappy.', track: 'Drumbox MIDI', keys: [[37, 48]], gainDb: -7 },
    { name: '"Dum"', description: 'Sing a low "DUM" to the Guide Note.', track: 'MiniMon MIDI#3', guideNote: 60, rootNote: 48, voices: 1, gainDb: -8 },
    { name: '"Ahh"', description: 'Sing "AHH" to the Guide Note.', track: 'Poly-8 MIDI', guideNote: 60, rootNote: 60, voices: 4, gainDb: -10, layerDb: -5, pan: 64 },
    { name: '"Ooh"', description: 'Sing a long "OOH" to the Guide Note.', track: 'Horizon MIDI', guideNote: 60, rootNote: 48, voices: 1, gainDb: -9 },
    {
      name: '"Bip"',
      description: 'Sing a quick "BIP" to the Guide Note.',
      track: 'MiniMon MIDI#1',
      guideNote: 60,
      rootNote: 60,
      voices: 1,
      gainDb: -10,
      pan: 52,
      fx: [{ type: 'echo', params: { delay: 375, decayratio: 0.3, drymix: 1, wetmix: 0.25 } }],
    },
  ],
  sections: [
    { bars: 2, play: [4], scene: 'scn.1.f0.s' },
    { bars: 2, play: [4, 5], scene: 'scn.2.f0.s' },
    { bars: 2, play: [4, 5, 0], scene: 'scn.3.f0.s' },
    { bars: 2, play: [4, 5, 0, 1, 2], show: [2, 0, 1, 5], scene: 'scn.4.f0.s' },
    // horizon + poly-8 start over here
    { bars: 4, play: all, scene: 'scn.6.f0.s' },
    { bars: 2, play: [3, 4], scene: 'scn.2.f0.c' },
    { bars: 2, play: [0, 1, 2], scene: 'scn.1.f0.s', follow: true, clips: { 2: 'MiniMon MIDI#2' } },
    { bars: 4, play: all, scene: 'scn.6.f1.s', clips: { 5: 'MiniMon MIDI#4' } },
    { bars: 2, play: all, show: [5, 4, 3, 0, 1], scene: 'scn.5.f1.c', clips: { 2: 'MiniMon MIDI#2' } },
    { bars: 1, play: [0, 2, 3, 4], show: [3], scene: 'scn.1.f0.finale', hit: true },
  ],
};
