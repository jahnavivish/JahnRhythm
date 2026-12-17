import type { CSSProperties } from 'react';

// two tones per song, the same pairs as my portfolio's sections plus the orchid + dots looks
const TINTS = [
  ['#ffc83d', '#3a0430'],
  ['#7fb6ff', '#06145e'],
  ['#f2c9d4', '#0f2a24'],
  ['#f4bfe6', '#1c0526'],
  ['#eeeeee', '#262626'],
  ['#f4a7c3', '#2a0714'],
];

export const tint = (i: number) => {
  const [c, bg] = TINTS[Math.max(0, i) % TINTS.length];
  return { '--c': c, '--bg': bg } as CSSProperties;
};
