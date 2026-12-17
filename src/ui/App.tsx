import { useEffect, useState } from 'react';
import { loadIndex } from '../content/load';
import type { ContentIndex } from '../content/types';
import { disposeTake, type Take } from '../take';
import { SongList } from './SongList';
import { Studio } from './Studio';
import { Theater } from './Theater';
import { tint } from './tints';

type Screen = { kind: 'songs' } | { kind: 'studio'; songId: string } | { kind: 'theater'; songId: string };

export type Takes = (Take | undefined)[];

export function App() {
  const [index, setIndex] = useState<ContentIndex>();
  const [error, setError] = useState<string>();
  const [screen, setScreen] = useState<Screen>({ kind: 'songs' });
  const [takes, setTakes] = useState<Record<string, Takes>>({});
  const [styleId, setStyleId] = useState<string>();
  const [lookId, setLookId] = useState('orchid');

  useEffect(() => {
    loadIndex().then(setIndex, (e) => setError(String(e)));
  }, []);

  if (error) {
    return (
      <main className="empty">
        <h1>no content</h1>
        <p>
          run <code>npm run import -- path/to/VidRhythm.app</code> first.
        </p>
        <p className="dim">{error}</p>
      </main>
    );
  }
  if (!index) return null;

  // only my songs for now. harmonix's are still in content/, swap the line to bring them back
  const songs = index.songs.filter((s) => s.mine);
  // const songs = index.songs;

  const setTake = (songId: string, part: number, take: Take | undefined) => {
    const old = takes[songId]?.[part];
    if (old && old !== take) disposeTake(old);
    setTakes((all) => {
      const list = [...(all[songId] ?? [])];
      list[part] = take;
      return { ...all, [songId]: list };
    });
  };

  switch (screen.kind) {
    case 'songs':
      return (
        <SongList
          songs={songs}
          takes={takes}
          onPick={(songId) => setScreen({ kind: 'studio', songId })}
        />
      );
    case 'studio':
      return (
        <Studio
          tint={tint(songs.findIndex((s) => s.id === screen.songId))}
          songId={screen.songId}
          takes={takes[screen.songId] ?? []}
          onTake={(part, take) => setTake(screen.songId, part, take)}
          onBack={() => setScreen({ kind: 'songs' })}
          onWatch={() => setScreen({ kind: 'theater', songId: screen.songId })}
        />
      );
    case 'theater':
      return (
        <Theater
          tint={tint(songs.findIndex((s) => s.id === screen.songId))}
          songId={screen.songId}
          takes={takes[screen.songId] ?? []}
          styles={index.styles}
          styleId={styleId ?? index.styles[0]?.id}
          onStyle={setStyleId}
          lookId={lookId}
          onLook={setLookId}
          onBack={() => setScreen({ kind: 'studio', songId: screen.songId })}
        />
      );
  }
}
