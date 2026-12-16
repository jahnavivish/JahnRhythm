// shapes written by tools/import-content.mjs

export type CcParam = { cc: number; min: number; max: number };
export type FxParam = number | string | CcParam;

export interface Fx {
  type: string;
  params: Record<string, FxParam>;
}

export interface Chain {
  label?: string;
  gainDb: number;
  fx: Fx[];
}

export interface SongPart {
  name: string;
  description: string;
  pitched: boolean;
  guideNote?: number;
  rootNote?: number;
}

export interface SongPack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  parts: SongPart[];
  master: Fx[];
  // one per SAMPLE track in the midi, same order
  chains: Chain[];
  midi: string;
  preview?: string;
}

export interface Target {
  slot: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  mask?: string;
  frame?: { image?: string; width: number; height: number; dx: number; dy: number };
}

export interface Scene {
  background?: string;
  targets: Target[];
}

export interface StylePack {
  id: string;
  name: string;
  order: number;
  description: string;
  menu?: string;
  absentImage?: string;
  missingImage?: string;
  noise?: string;
  // color behind everything, for my styles. harmonix's have background images instead
  backdrop?: string;
  // keyed by the scene name in the song midi, like "scn.3.f1.c"
  scenes: Record<string, Scene>;
  postprocs: Fx[][];
  animations: Fx[][];
}

export interface ContentIndex {
  songs: { id: string; title: string; artist: string; genre: string; mine?: boolean }[];
  styles: { id: string; name: string; order: number; description: string; menu?: string }[];
}
