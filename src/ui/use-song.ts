import { useEffect, useState } from 'react';
import { loadSong, loadSongMidi } from '../content/load';
import type { SongPack } from '../content/types';
import { buildArrangement, type Arrangement } from '../midi/arrangement';
import { parseSmf } from '../midi/smf';

export interface LoadedSong {
  pack: SongPack;
  arr: Arrangement;
}

const cache = new Map<string, Promise<LoadedSong>>();

function load(id: string): Promise<LoadedSong> {
  if (!cache.has(id)) {
    const p = loadSong(id).then(async (pack) => ({ pack, arr: buildArrangement(pack, parseSmf(await loadSongMidi(pack))) }));
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return cache.get(id)!;
}

export function useSong(id: string): { song?: LoadedSong; error?: string } {
  const [state, setState] = useState<{ id: string; song?: LoadedSong; error?: string }>({ id });
  useEffect(() => {
    let live = true;
    load(id).then(
      (song) => live && setState({ id, song }),
      (e) => live && setState({ id, error: String(e) }),
    );
    return () => {
      live = false;
    };
  }, [id]);
  return state.id === id ? state : {};
}
