import type { ContentIndex, SongPack, StylePack } from './types';

const ROOT = `${import.meta.env.BASE_URL}content`;

async function json<T>(path: string): Promise<T> {
  const res = await fetch(`${ROOT}/${path}`);
  if (!res.ok) throw new Error(`${res.status} loading ${path}`);
  return res.json();
}

export const loadIndex = () => json<ContentIndex>('index.json');
export const loadSong = (id: string) => json<SongPack>(`songs/${id}/song.json`);
export const loadStyle = (id: string) => json<StylePack>(`styles/${id}/style.json`);

export const songUrl = (id: string, file: string) => `${ROOT}/songs/${id}/${file}`;
export const styleUrl = (id: string, file: string) => `${ROOT}/styles/${id}/${file}`;

export async function loadSongMidi(song: SongPack): Promise<ArrayBuffer> {
  const res = await fetch(songUrl(song.id, song.midi));
  if (!res.ok) throw new Error(`${res.status} loading ${song.id} midi`);
  return res.arrayBuffer();
}
