import { useEffect, useRef, useState } from 'react';
import { songUrl } from '../content/load';
import type { ContentIndex } from '../content/types';
import type { Takes } from './App';

interface Props {
  songs: ContentIndex['songs'];
  takes: Record<string, Takes>;
  onPick: (songId: string) => void;
}

export function SongList({ songs, takes, onPick }: Props) {
  const [previewing, setPreviewing] = useState<string>();
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    if (previewing) {
      el.src = songUrl(previewing, 'preview.mp3');
      void el.play().catch(() => setPreviewing(undefined));
    } else el.pause();
  }, [previewing]);

  return (
    <main className="songs">
      <header>
        <h1>JahnRhythm</h1>
        <p className="dim">pick a song. you'll record a sound for each part, then it becomes a music video.</p>
      </header>
      <ul>
        {songs.map((s) => {
          const recorded = takes[s.id]?.filter(Boolean).length ?? 0;
          return (
            <li key={s.id}>
              <button className="song" onClick={() => onPick(s.id)}>
                <span className="title">{s.title}</span>
                <span className="dim">{s.artist.replace(/^By /, '')}</span>
                <span className="meta">
                  {s.genre}
                  {recorded > 0 && <span className="badge">{recorded} recorded</span>}
                </span>
              </button>
              <button
                className={`preview ${previewing === s.id ? 'on' : ''}`}
                aria-label={`preview ${s.title}`}
                onClick={() => setPreviewing(previewing === s.id ? undefined : s.id)}
              >
                {previewing === s.id ? '■' : '▶'}
              </button>
            </li>
          );
        })}
      </ul>
      <audio ref={audio} onEnded={() => setPreviewing(undefined)} />
    </main>
  );
}
