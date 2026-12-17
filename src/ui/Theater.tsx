import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { audioContext } from '../audio/context';
import { Playback } from '../audio/playback';
import { loadStyle, styleUrl } from '../content/load';
import type { ContentIndex, StylePack } from '../content/types';
import { LOOKS } from '../video/looks';
import { Renderer } from '../video/renderer';
import { stageAt } from '../video/stage';
import type { Takes } from './App';
import { useSong } from './use-song';

interface Props {
  songId: string;
  tint: CSSProperties;
  takes: Takes;
  styles: ContentIndex['styles'];
  styleId?: string;
  onStyle: (id: string) => void;
  lookId: string;
  onLook: (id: string) => void;
  onBack: () => void;
}

const EXPORT_TYPES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

export function Theater({ songId, tint, takes, styles, styleId, onStyle, lookId, onLook, onBack }: Props) {
  const { song, error } = useSong(songId);
  const [style, setStyle] = useState<StylePack>();
  const [playing, setPlaying] = useState<'play' | 'export'>();
  const [exported, setExported] = useState<{ url: string; name: string }>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<Renderer>(undefined);
  const playback = useRef<Playback>(undefined);
  const recorder = useRef<MediaRecorder>(undefined);
  const [glError] = useState(() =>
    document.createElement('canvas').getContext('webgl2') ? undefined : 'this needs webgl2, which this browser does not have',
  );

  useEffect(() => {
    if (!styleId) return;
    let live = true;
    loadStyle(styleId).then((s) => live && setStyle(s));
    return () => {
      live = false;
    };
  }, [styleId]);

  useEffect(() => {
    if (glError) return;
    renderer.current = new Renderer(canvas.current!);
    return () => {
      playback.current?.stop();
      if (recorder.current?.state === 'recording') recorder.current.stop();
      renderer.current?.dispose();
      renderer.current = undefined;
    };
  }, [glError]);

  useEffect(() => {
    if (style) void renderer.current?.setStyle(style);
  }, [style]);

  useEffect(() => {
    renderer.current?.setTakes(takes);
  }, [takes]);

  useEffect(() => {
    renderer.current?.setLook(LOOKS.find((l) => l.id === lookId) ?? LOOKS[0]);
  }, [lookId]);

  useEffect(() => {
    if (!song || !style) return;
    let raf = 0;
    const loop = () => {
      const t = playback.current ? Math.max(0, playback.current.time) : 0;
      renderer.current?.draw(stageAt(song.pack, song.arr, style, takes, t));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [song, style, takes]);

  useEffect(() => () => exported && URL.revokeObjectURL(exported.url), [exported]);

  if (error) return <main className="empty">{error}</main>;

  function stop() {
    playback.current?.stop();
    playback.current = undefined;
    if (recorder.current?.state === 'recording') recorder.current.stop();
    setPlaying(undefined);
  }

  function play(exporting: boolean) {
    if (!song) return;
    stop();
    const ctx = audioContext();
    const outputs: AudioNode[] = [ctx.destination];

    if (exporting) {
      const mimeType = EXPORT_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      const dest = ctx.createMediaStreamDestination();
      outputs.push(dest);
      const stream = new MediaStream([
        ...canvas.current!.captureStream(30).getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);
      const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: rec.mimeType });
        const ext = rec.mimeType.includes('mp4') ? 'mp4' : 'webm';
        setExported({ url: URL.createObjectURL(blob), name: `${song.pack.id}.${ext}` });
      };
      rec.start(1000);
      recorder.current = rec;
    }

    const pb = new Playback(ctx, song.pack, song.arr, takes, outputs);
    pb.onEnd = stop;
    playback.current = pb;
    setPlaying(exporting ? 'export' : 'play');
  }

  return (
    <main className="theater" style={tint}>
      <header>
        <button className="link" onClick={onBack} disabled={playing === 'export'}>
          ← record
        </button>
        <h1>{song?.pack.title}</h1>
        <div className="actions">
          {playing ? (
            <button onClick={stop}>{playing === 'export' ? 'cancel' : '■ stop'}</button>
          ) : (
            <>
              <button className="primary" onClick={() => play(false)} disabled={!song}>
                ▶ play
              </button>
              <button onClick={() => play(true)} disabled={!song}>
                save video
              </button>
            </>
          )}
          {exported && !playing && (
            <a className="button" href={exported.url} download={exported.name}>
              download {exported.name}
            </a>
          )}
        </div>
      </header>

      <div className="screen">
        <canvas ref={canvas} />
        {glError && <p className="warn">{glError}</p>}
        {playing === 'export' && <div className="recording-dot">● recording</div>}
      </div>

      <ul className="looks">
        {LOOKS.map((l) => (
          <li key={l.id}>
            <button className={l.id === lookId ? 'on' : ''} onClick={() => onLook(l.id)} disabled={playing === 'export'}>
              <span className="swatch" style={{ background: `linear-gradient(90deg, ${l.shadow} 50%, ${l.light} 50%)` }} />
              {l.name}
            </button>
          </li>
        ))}
      </ul>

      {styles.length > 1 && (
        <ul className="styles">
          {styles.map((s) => (
            <li key={s.id}>
              <button
                className={s.id === styleId ? 'on' : ''}
                onClick={() => onStyle(s.id)}
                disabled={playing === 'export'}
                title={s.description}
              >
                {s.menu ? <img src={styleUrl(s.id, s.menu)} alt={s.name} /> : s.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
