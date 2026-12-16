// looks go on top of whatever style is picked: dither lab's effects, running live on
// every tile. palettes and numbers are from dither lab's presets

export type Mode = 'none' | 'dither' | 'halftone' | 'lines';

export interface Look {
  id: string;
  name: string;
  // one per part, repeating. a single mode = every part gets it
  modes: Mode[];
  shadow: string;
  light: string;
  // cell size in stage pixels
  cell: number;
  // dither levels, 2 = pure two tone
  levels: number;
  contrast: number;
  grain: number;
  // how much bigger the cells get on a hit, 0.5 = 50%
  kick: number;
}

const plain = { shadow: '#000000', light: '#ffffff', cell: 1, levels: 2, contrast: 1, grain: 0, kick: 0 };

export const LOOKS: Look[] = [
  { id: 'original', name: 'original', modes: ['none'], ...plain },
  { id: 'orchid', name: 'orchid dither', modes: ['dither'], shadow: '#1c0526', light: '#f4bfe6', cell: 3, levels: 3, contrast: 1.3, grain: 0.06, kick: 1 },
  { id: 'dots', name: 'dot field', modes: ['halftone'], shadow: '#120a0d', light: '#f4a7c3', cell: 9, levels: 2, contrast: 1.5, grain: 0.05, kick: 0.6 },
  { id: 'lines', name: 'line screen', modes: ['lines'], shadow: '#0c0422', light: '#f3dcff', cell: 7, levels: 2, contrast: 1.5, grain: 0.1, kick: 0.5 },
  { id: 'y2k', name: 'y2k pixels', modes: ['dither'], shadow: '#06145e', light: '#7fb6ff', cell: 6, levels: 3, contrast: 1.4, grain: 0.05, kick: 0.5 },
  { id: 'quad', name: 'quad', modes: ['dither', 'halftone', 'lines', 'halftone', 'dither', 'lines'], shadow: '#1c0526', light: '#f4bfe6', cell: 5, levels: 3, contrast: 1.4, grain: 0.06, kick: 0.6 },
];

export const MODE_INDEX: Record<Mode, number> = { none: 0, dither: 1, halftone: 2, lines: 3 };

export const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 0xff) / 255, (n & 0xff) / 255];
};
