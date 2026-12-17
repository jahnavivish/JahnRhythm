import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { audioContext, click, playGuideNote } from '../audio/context';
import { buildTake, Camera } from '../capture/camera';
import { addUpload, canSearch, GIFS, gifPage, gifUrl, gifVideo, searchGifs } from '../capture/gifs';
import { frameAt, type Take } from '../take';
import type { Takes } from './App';
import { useSong } from './use-song';

const RECORD_SECONDS = 2;
const BEAT = 0.5;
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = (midi: number) => `${NOTE_NAMES[Math.round(midi) % 12]}${Math.floor(Math.round(midi) / 12) - 1}`;

type Phase = { kind: 'idle' } | { kind: 'guide' } | { kind: 'count'; n: number } | { kind: 'rec' } | { kind: 'busy' };

interface Props {
  songId: string;
  takes: Takes;
  onTake: (part: number, take: Take | undefined) => void;
  onBack: () => void;
  onWatch: () => void;
}

export function Studio({ songId, takes, onTake, onBack, onWatch }: Props) {
  const { song, error } = useSong(songId);
  const [camera, setCamera] = useState<Camera>();
  const [cameraError, setCameraError] = useState<string>();
  const [part, setPart] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [heardNothing, setHeardNothing] = useState(false);
  // per part: a gif id, or nothing for the camera
  const [gifs, setGifs] = useState<Record<number, string>>({});
  // what the picker shows: your uploads, then search results or the picks
  const [uploads, setUploads] = useState<string[]>([]);
  const [results, setResults] = useState<string[]>();
  const [searchNote, setSearchNote] = useState<string>();
  const preview = useRef<HTMLDivElement>(null);
  const gif = gifs[part];

  useEffect(() => {
    let live = true;
    let cam: Camera | undefined;
    Camera.open(audioContext()).then(
      (c) => {
        if (live) setCamera((cam = c));
        else c.close();
      },
      (e) => live && setCameraError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
      cam?.close();
    };
  }, []);

  // the preview shows whatever the part's picture is
  useEffect(() => {
    const host = preview.current;
    const video = gif ? gifVideo(gif) : camera?.video;
    if (!video || !host) return;
    host.prepend(video);
    // taking a video out of the page pauses it, so switching back to the camera froze it
    void video.play().catch(() => {});
    return () => video.remove();
  }, [camera, gif]);

  if (error) return <main className="empty">{error}</main>;
  if (!song) return null;

  const parts = song.pack.parts;
  const current = parts[part];
  const take = takes[part];
  const busy = phase.kind !== 'idle';
  const recordedCount = takes.filter(Boolean).length;

  async function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get('q') ?? '').trim();
    if (!q) return setResults(undefined);
    setSearchNote('searching...');
    try {
      const ids = await searchGifs(q);
      setResults(ids);
      setSearchNote(ids.length ? undefined : 'nothing found');
    } catch (err) {
      setSearchNote(err instanceof Error ? err.message : String(err));
    }
  }

  function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const id = addUpload(file);
    setUploads([id, ...uploads]);
    setGifs({ ...gifs, [part]: id });
  }

  async function record() {
    if (!camera || busy) return;
    const ctx = audioContext();
    await ctx.resume();
    setHeardNothing(false);

    const at = (t: number, fn: () => void) => setTimeout(fn, Math.max(0, (t - ctx.currentTime) * 1000));
    let t = ctx.currentTime + 0.1;
    if (current.pitched && current.guideNote !== undefined) {
      setPhase({ kind: 'guide' });
      playGuideNote(current.guideNote, 1, t);
      t += 1.3;
    }
    for (let i = 0; i < 3; i++) {
      click(t + i * BEAT, i === 0);
      at(t + i * BEAT, () => setPhase({ kind: 'count', n: 3 - i }));
    }
    const start = t + 3 * BEAT;
    at(start, () => setPhase({ kind: 'rec' }));

    const raw = await camera.record(RECORD_SECONDS, start, gif ? gifVideo(gif) : undefined);
    setPhase({ kind: 'busy' });
    const next = buildTake(ctx, raw, current.pitched ? current.guideNote : undefined);
    if (next) onTake(part, next);
    else setHeardNothing(true);
    setPhase({ kind: 'idle' });
  }

  return (
    <main className="studio">
      <header>
        <button className="link" onClick={onBack} disabled={busy}>
          ← songs
        </button>
        <h1>{song.pack.title}</h1>
        <button className="primary" onClick={onWatch} disabled={busy || recordedCount === 0}>
          watch video
        </button>
      </header>

      <section className="stage-col">
        <div className="picture-col">
          <div className={`print ${phase.kind}`}>
            <div className={`camera ${phase.kind} ${gif ? 'gif' : ''}`} ref={preview}>
              {cameraError && <p className="camera-error">camera/mic not available: {cameraError}</p>}
              {phase.kind === 'guide' && <div className="overlay">listen...</div>}
              {phase.kind === 'count' && <div className="overlay big">{phase.n}</div>}
              {phase.kind === 'rec' && <div className="rec-bar" style={{ animationDuration: `${RECORD_SECONDS}s` }} />}
            </div>
          </div>

          {canSearch && (
            <form className="gif-search" onSubmit={search}>
              <input name="q" placeholder="search giphy" disabled={busy} />
              <button disabled={busy}>search</button>
              {results && (
                <button type="button" onClick={() => setResults(undefined)} disabled={busy}>
                  my picks
                </button>
              )}
            </form>
          )}
          {searchNote && <p className="dim">{searchNote}</p>}

          <div className="pictures">
            <button className={gif ? '' : 'on'} onClick={() => setGifs({ ...gifs, [part]: '' })} disabled={busy}>
              camera
            </button>
            <label className={`upload ${busy ? 'off' : ''}`}>
              upload a clip
              <input type="file" accept="video/*" onChange={upload} disabled={busy} hidden />
            </label>
            {[...uploads, ...(results ?? GIFS)].map((id) => (
              <button
                key={id}
                className={gif === id ? 'on' : ''}
                onClick={() => setGifs({ ...gifs, [part]: id })}
                disabled={busy}
              >
                <video src={gifUrl(id)} crossOrigin="anonymous" muted loop autoPlay playsInline />
              </button>
            ))}
            <a className="dim" href={gifPage(gif)} target="_blank" rel="noreferrer">
              gifs powered by giphy
            </a>
          </div>
        </div>

        <div className="prompt">
          <h2>{current.name}</h2>
          <p>{current.description}</p>
          {current.pitched && current.guideNote !== undefined && (
            <button className="guide" onClick={() => playGuideNote(current.guideNote!)} disabled={busy}>
              ♪ guide note {noteName(current.guideNote)}
            </button>
          )}
          <div className="actions">
            <button className="record" onClick={record} disabled={!camera || busy}>
              {take ? 'record again' : 'record'}
            </button>
            {take && part < parts.length - 1 && (
              <button onClick={() => setPart(part + 1)} disabled={busy}>
                next part →
              </button>
            )}
          </div>
          {heardNothing && <p className="warn">didn't hear anything, get closer to the mic and try again</p>}
          {take && <TakePreview take={take} guideNote={current.pitched ? current.guideNote : undefined} />}
        </div>
      </section>

      <ol className="parts">
        {parts.map((p, i) => (
          <li key={i}>
            <button className={i === part ? 'on' : ''} onClick={() => setPart(i)} disabled={busy}>
              {takes[i] ? <Thumb take={takes[i]} /> : <span className="thumb empty">{i + 1}</span>}
              <span>
                {p.name}
                {p.pitched && <span className="dim"> ♪</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </main>
  );
}

function Thumb({ take }: { take: Take }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const frame = take.frames[Math.floor(take.frames.length / 3)];
    const c = canvas.current;
    if (c && frame) c.getContext('2d')!.drawImage(frame, 0, 0, c.width, c.height);
  }, [take]);
  return <canvas className="thumb" ref={canvas} width={64} height={64} />;
}

function TakePreview({ take, guideNote }: { take: Take; guideNote?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stopRef = useRef<() => void>(undefined);

  useEffect(() => {
    const c = canvas.current;
    if (c && take.frames[0]) c.getContext('2d')!.drawImage(take.frames[0], 0, 0, c.width, c.height);
    return () => stopRef.current?.();
  }, [take]);

  function play() {
    stopRef.current?.();
    const ctx = audioContext();
    const g = canvas.current!.getContext('2d')!;
    // plays at the corrected pitch, so it's what the song will use
    const rate = 2 ** (take.correction / 12);
    const src = ctx.createBufferSource();
    src.buffer = take.audio;
    src.playbackRate.value = rate;
    src.connect(ctx.destination);
    const start = ctx.currentTime + 0.05;
    src.start(start);

    // the video runs a bit past the sound, same as in the song
    const end = Math.max(take.audio.duration, take.frameTimes.at(-1) ?? 0);
    let raf = 0;
    const tick = () => {
      const t = (ctx.currentTime - start) * rate;
      const done = t > end;
      g.drawImage(take.frames[done ? 0 : frameAt(take, Math.max(0, t))], 0, 0, g.canvas.width, g.canvas.height);
      if (!done) raf = requestAnimationFrame(tick);
    };
    tick();
    stopRef.current = () => {
      cancelAnimationFrame(raf);
      src.stop();
    };
  }

  return (
    <div className="take">
      <canvas ref={canvas} width={160} height={160} onClick={play} />
      <div>
        <button onClick={play}>▶ play take</button>
        <p className="dim">
          {take.audio.duration.toFixed(2)}s
          {guideNote !== undefined &&
            (take.sung !== undefined
              ? `, sung ${noteName(take.sung)}, tuned ${take.correction >= 0 ? '+' : ''}${take.correction.toFixed(1)} st`
              : ', no pitch found, left as is')}
        </p>
      </div>
    </div>
  );
}
