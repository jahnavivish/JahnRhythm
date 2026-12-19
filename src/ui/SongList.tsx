import { useCallback, useEffect, useRef, useState } from 'react';
import { songUrl } from '../content/load';
import type { ContentIndex } from '../content/types';
import type { Takes } from './App';
import { tint } from './tints';

interface Props {
  songs: ContentIndex['songs'];
  takes: Record<string, Takes>;
  onPick: (songId: string) => void;
}

// how far apart the sleeves sit, in sleeve widths
const NEXT = 0.72;
const REST = 0.3;

export function SongList({ songs, takes, onPick }: Props) {
  const n = songs.length;
  // open in the middle of the stack so there's something on both sides
  const [active, setActive] = useState(() => Math.floor((n - 1) / 2));
  const [previewing, setPreviewing] = useState<string>();
  const audio = useRef<HTMLAudioElement>(null);
  const main = useRef<HTMLElement>(null);
  const sleeves = useRef<(HTMLLIElement | null)[]>([]);

  // pos is where the stack is drawn, it eases toward target
  const pos = useRef(active);
  const target = useRef(active);
  const raf = useRef(0);
  const drag = useRef<{ x: number; from: number; moved: boolean }>(undefined);
  const swallowClick = useRef(false);

  const place = useCallback(() => {
    sleeves.current.forEach((el, i) => {
      if (!el) return;
      const d = i - pos.current;
      const a = Math.abs(d);
      const s = Math.sign(d);
      const near = Math.min(a, 1);
      const x = s * (near * NEXT + Math.max(0, a - 1) * REST);
      el.style.transform = `translateX(${x * 100}%) translateZ(${-a * 150}px) rotateY(${-s * near * 40}deg)`;
      el.style.zIndex = String(100 - Math.round(a * 10));
      el.style.opacity = String(Math.max(0, Math.min(1, 3.3 - a)));
      el.style.filter = `brightness(${1 - Math.min(a, 2) * 0.22})`;
      el.style.setProperty('--out', String(Math.max(0, 1 - a * 1.6)));
    });
  }, []);

  const run = useCallback(() => {
    if (raf.current) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = () => {
      if (!drag.current) {
        const gap = target.current - pos.current;
        pos.current = still || Math.abs(gap) < 0.001 ? target.current : pos.current + gap * 0.14;
      }
      place();
      raf.current = drag.current || pos.current !== target.current ? requestAnimationFrame(frame) : 0;
    };
    raf.current = requestAnimationFrame(frame);
  }, [place]);

  const go = useCallback(
    (i: number) => {
      target.current = Math.max(0, Math.min(n - 1, i));
      setActive(target.current);
      // flipping while listening plays the next one
      setPreviewing((p) => p && songs[target.current]?.id);
      run();
    },
    [n, run, songs],
  );

  useEffect(() => {
    place();
    return () => cancelAnimationFrame(raf.current);
  }, [place]);

  // scroll and arrow keys flip
  useEffect(() => {
    const el = main.current;
    if (!el) return;
    let acc = 0;
    let lockedUntil = 0;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (performance.now() < lockedUntil) return;
      acc += delta;
      if (Math.abs(acc) < 40) return;
      go(target.current + Math.sign(acc));
      acc = 0;
      lockedUntil = performance.now() + 320;
    };
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowRight') go(target.current + 1);
      else if (e.key === 'ArrowLeft') go(target.current - 1);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    addEventListener('keydown', key);
    return () => {
      el.removeEventListener('wheel', wheel);
      removeEventListener('keydown', key);
    };
  }, [go]);

  // drag flips too
  const width = () => sleeves.current[0]?.offsetWidth ?? 300;
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, from: pos.current, moved: false };
  };
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      run();
    }
    if (d.moved) pos.current = Math.max(-0.4, Math.min(n - 0.6, d.from - dx / (width() * NEXT)));
  };
  const up = () => {
    const d = drag.current;
    drag.current = undefined;
    if (!d?.moved) return;
    swallowClick.current = true;
    const flung = pos.current - d.from;
    go(
      Math.abs(flung) > 0.15 && Math.round(pos.current) === Math.round(d.from)
        ? Math.round(d.from) + Math.sign(flung)
        : Math.round(pos.current),
    );
  };

  const song = songs[active];

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    if (previewing) {
      el.src = songUrl(previewing, 'preview.mp3');
      // switching songs aborts the last play(), that's fine
      void el.play().catch((e: Error) => e.name !== 'AbortError' && setPreviewing(undefined));
    } else el.pause();
  }, [previewing]);

  if (!song) return null;
  const recorded = takes[song.id]?.filter(Boolean).length ?? 0;

  return (
    <main className="songs" ref={main} style={tint(active)}>
      <header>
        <h1>jahnrhythm</h1>
        <p>pick a song. you'll record a sound for each part, then it becomes a music video.</p>
      </header>
      <ul
        className="crate"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={(e) => {
          if (!swallowClick.current) return;
          swallowClick.current = false;
          e.stopPropagation();
        }}
      >
        {songs.map((s, i) => (
          <li
            key={s.id}
            ref={(el) => {
              sleeves.current[i] = el;
            }}
            className={previewing === s.id ? 'spinning' : undefined}
            style={tint(i)}
          >
            <div className="vinyl" aria-hidden>
              <div className="disc">
                <span>{s.title.toLowerCase()}</span>
              </div>
            </div>
            <button
              className="song"
              aria-label={s.title}
              aria-current={i === active}
              onFocus={() => i !== target.current && go(i)}
              onClick={() => (i === active ? onPick(s.id) : go(i))}
            >
              <span className="meta">{s.genre.toLowerCase()}</span>
              <span className="title">{s.title.toLowerCase()}</span>
            </button>
          </li>
        ))}
      </ul>
      <nav className="deck">
        <button className="link" aria-label="previous song" disabled={active === 0} onClick={() => go(active - 1)}>
          ←
        </button>
        <div>
          <button onClick={() => setPreviewing(previewing ? undefined : song.id)}>
            {previewing ? 'stop' : 'listen'}
          </button>
          <button className="primary" onClick={() => onPick(song.id)}>
            record
          </button>
          {recorded > 0 && <span className="meta">{recorded} recorded</span>}
        </div>
        <button className="link" aria-label="next song" disabled={active === n - 1} onClick={() => go(active + 1)}>
          →
        </button>
      </nav>
      <audio ref={audio} onEnded={() => setPreviewing(undefined)} />
    </main>
  );
}
