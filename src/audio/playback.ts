import type { SongPack } from '../content/types';
import type { Arrangement, CcPoint, Note } from '../midi/arrangement';
import { noteRate, type Take } from '../take';
import { buildChain, dbToGain, type FxEnv } from './fx';

const LOOKAHEAD = 0.25;
const TICK_MS = 30;
const ATTACK = 0.002;
const RELEASE = 0.015;
// let reverb/echo ring out before calling it done
const TAIL = 2;

interface Scheduled {
  note: Note;
  part: number;
  input: AudioNode;
}

// midi volume (cc7) is a squared curve per the gm spec
const volume = (v: number) => (v / 127) ** 2;
const pan = (v: number) => Math.max(-1, Math.min(1, (v - 64) / 63));

function automate(param: AudioParam, points: CcPoint[] | undefined, start: number, map: (v: number) => number) {
  for (const p of points ?? []) param.setValueAtTime(map(p.value), start + p.time);
}

// plays a song from the user's takes. one per run, throw it away after stop()
export class Playback {
  readonly startTime: number;
  onEnd?: () => void;

  private queue: Scheduled[] = [];
  private next = 0;
  private timer = 0;
  private nodes: AudioNode[] = [];
  private env: FxEnv;
  private stopped = false;

  constructor(
    private ctx: AudioContext,
    private song: SongPack,
    private arr: Arrangement,
    private takes: (Take | undefined)[],
    outputs: AudioNode[],
  ) {
    this.startTime = ctx.currentTime + 0.15;
    this.env = { ctx, start: this.startTime, sources: [] };

    const master = buildChain(song.master, this.env);
    // not in the original chains. six full-level takes plus layers can sum past 0db
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    master.output.connect(limiter);
    for (const out of outputs) limiter.connect(out);
    this.nodes.push(master.output, limiter);

    arr.parts.forEach((part, p) => {
      if (!takes[p]) return;
      for (const track of part.tracks) {
        const env = { ...this.env, ccs: track.ccs };
        const chain = buildChain(track.chain.fx, env);
        const level = ctx.createGain();
        level.gain.value = dbToGain(track.chain.gainDb);
        const vol = ctx.createGain();
        automate(vol.gain, track.ccs.get(7), this.startTime, volume);
        const panner = ctx.createStereoPanner();
        automate(panner.pan, track.ccs.get(10), this.startTime, pan);
        chain.output.connect(level).connect(vol).connect(panner).connect(master.input);
        this.nodes.push(chain.input, panner);

        for (const note of track.notes) this.queue.push({ note, part: p, input: chain.input });
      }
    });
    this.queue.sort((a, b) => a.note.time - b.note.time);

    this.tick();
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
  }

  // song time you're hearing right now, not what's being scheduled
  get time(): number {
    const ts = this.ctx.getOutputTimestamp?.();
    if (ts?.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0) {
      return ts.contextTime + (performance.now() - ts.performanceTime) / 1000 - this.startTime;
    }
    return this.ctx.currentTime - (this.ctx.outputLatency || 0) - this.startTime;
  }

  get duration() {
    return this.arr.duration;
  }

  private tick() {
    const horizon = this.ctx.currentTime + LOOKAHEAD - this.startTime;
    while (this.next < this.queue.length && this.queue[this.next].note.time < horizon) {
      this.play(this.queue[this.next++]);
    }
    if (this.time > this.arr.duration + TAIL) {
      this.stop();
      this.onEnd?.();
    }
  }

  private play({ note, part, input }: Scheduled) {
    const take = this.takes[part]!;
    const start = this.startTime + note.time;
    const end = start + note.duration;
    if (end < this.ctx.currentTime) return;

    const src = this.ctx.createBufferSource();
    src.buffer = take.audio;
    src.playbackRate.value = noteRate(this.song.parts[part], take, note.key);

    const env = this.ctx.createGain();
    const level = note.velocity / 127;
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(level, start + ATTACK);
    env.gain.setValueAtTime(level, end);
    env.gain.linearRampToValueAtTime(0, end + RELEASE);

    src.connect(env).connect(input);
    src.onended = () => env.disconnect();
    src.start(start);
    src.stop(end + RELEASE);
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.timer);
    for (const s of this.env.sources) s.stop();
    for (const n of this.nodes) n.disconnect();
  }
}
