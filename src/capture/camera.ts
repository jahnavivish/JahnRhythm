import { detectPitch, findSound, guideCorrection } from '../audio/dsp';
import type { Take } from '../take';
import workletUrl from './capture.worklet.js?url&no-inline';

export const FRAME_SIZE = 256;
const MAX_SAMPLE_SECONDS = 2;
// mic levels are all over the place, every take gets the same peak so the song's mix holds up
const TAKE_PEAK = 0.5;
// frames keep going this long after the sound ends, so a short sound doesn't cut the video
// off mid move. gifs get longer, their moves are slower
const CAMERA_TAIL = 0.5;
const GIF_TAIL = 1;

export interface RawCapture {
  pcm: Float32Array;
  sampleRate: number;
  // context time of pcm[0]
  startTime: number;
  frames: ImageBitmap[];
  frameTimes: number[];
  // seconds of video kept after the sound
  tail: number;
}

const loaded = new WeakSet<BaseAudioContext>();

// front camera + mic, open for the whole recording session
export class Camera {
  private constructor(
    readonly video: HTMLVideoElement,
    private stream: MediaStream,
    private ctx: AudioContext,
    private node: AudioWorkletNode,
    private inputLatency: number,
  ) {}

  static async open(ctx: AudioContext): Promise<Camera> {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    if (!loaded.has(ctx)) {
      await ctx.audioWorklet.addModule(workletUrl);
      loaded.add(ctx);
    }

    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();

    const node = new AudioWorkletNode(ctx, 'capture', { channelCount: 1, channelCountMode: 'explicit' });
    const sink = ctx.createGain();
    sink.gain.value = 0;
    ctx.createMediaStreamSource(stream).connect(node).connect(sink).connect(ctx.destination);

    const settings = stream.getAudioTracks()[0]?.getSettings() as MediaTrackSettings & { latency?: number };
    return new Camera(video, stream, ctx, node, settings.latency ?? 0);
  }

  // both clocks end up as "when it actually happened" in context seconds. audio blocks are
  // stamped when rendered, so pull them back by the input latency. video frames come with
  // a performance.now() capture time, map that through the output timestamp
  private videoTime(perfMs: number): number {
    const ts = this.ctx.getOutputTimestamp();
    return (ts.contextTime ?? 0) + (perfMs - (ts.performanceTime ?? 0)) / 1000 + (this.ctx.outputLatency || 0);
  }

  // picture is the camera unless a gif's video is passed in. sound is always the mic
  async record(seconds: number, startAt = this.ctx.currentTime + 0.05, picture?: HTMLVideoElement): Promise<RawCapture> {
    const { ctx, node } = this;
    const video = picture ?? this.video;
    const mirror = !picture;
    const tail = picture ? GIF_TAIL : CAMERA_TAIL;
    const sr = ctx.sampleRate;
    const t0 = startAt;
    const t1 = t0 + seconds;

    const blocks: { frame: number; samples: Float32Array }[] = [];
    node.port.onmessage = (e) => blocks.push(e.data);
    node.port.postMessage(true);

    const frames: ImageBitmap[] = [];
    const frameTimes: number[] = [];
    const canvas = new OffscreenCanvas(FRAME_SIZE, FRAME_SIZE);
    const g = canvas.getContext('2d')!;
    let grabbing = true;

    const grab = (now: number, meta?: VideoFrameCallbackMetadata) => {
      if (!grabbing) return;
      const t = this.videoTime(meta?.captureTime ?? now);
      if (t >= t0 - 0.1 && t <= t1 + tail) {
        // center square. the camera's mirrored like the preview, gifs aren't (text would flip)
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const s = Math.min(vw, vh);
        if (mirror) g.setTransform(-1, 0, 0, 1, FRAME_SIZE, 0);
        g.drawImage(video, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, FRAME_SIZE, FRAME_SIZE);
        frames.push(canvas.transferToImageBitmap());
        frameTimes.push(t);
      }
      next();
    };
    const next = () =>
      'requestVideoFrameCallback' in video ? video.requestVideoFrameCallback(grab) : requestAnimationFrame((now) => grab(now));
    next();

    while (ctx.currentTime < t1 + Math.max(tail, this.inputLatency + 0.1)) await new Promise((r) => setTimeout(r, 30));
    grabbing = false;
    node.port.postMessage(false);
    node.port.onmessage = null;

    const pcm = new Float32Array(Math.round(seconds * sr));
    const first = Math.round((t0 + this.inputLatency) * sr);
    for (const b of blocks) {
      const offset = b.frame - first;
      for (let i = 0; i < b.samples.length; i++) {
        const j = offset + i;
        if (j >= 0 && j < pcm.length) pcm[j] = b.samples[i];
      }
    }
    return { pcm, sampleRate: sr, startTime: t0, frames, frameTimes, tail };
  }

  close() {
    for (const t of this.stream.getTracks()) t.stop();
    this.node.disconnect();
    this.video.srcObject = null;
  }
}

// trims a raw capture down to the sound, and corrects it onto the guide note if the
// part is pitched. undefined if nothing was heard
export function buildTake(ctx: BaseAudioContext, raw: RawCapture, guideNote?: number): Take | undefined {
  const sr = raw.sampleRate;
  const sound = findSound(raw.pcm, sr);
  if (!sound) {
    for (const f of raw.frames) f.close();
    return undefined;
  }

  const length = Math.min(sound.end - sound.start, MAX_SAMPLE_SECONDS * sr);
  const pcm = raw.pcm.slice(sound.start, sound.start + length);
  const fadeIn = Math.min(64, length);
  const fadeOut = Math.min(Math.round(sr * 0.01), length);
  for (let i = 0; i < fadeIn; i++) pcm[i] *= i / fadeIn;
  for (let i = 0; i < fadeOut; i++) pcm[length - 1 - i] *= i / fadeOut;
  const peak = pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (peak > 0) for (let i = 0; i < length; i++) pcm[i] *= TAKE_PEAK / peak;

  const sung = guideNote !== undefined ? detectPitch(pcm, sr) : undefined;
  const correction = sung !== undefined && guideNote !== undefined ? guideCorrection(sung, guideNote) : 0;

  const audio = ctx.createBuffer(1, length, sr);
  audio.copyToChannel(pcm, 0);

  // frames that cover the sound plus the tail, timed from its start
  const soundStart = raw.startTime + sound.start / sr;
  const soundEnd = soundStart + length / sr;
  const frames: ImageBitmap[] = [];
  const frameTimes: number[] = [];
  let nearest = 0;
  raw.frames.forEach((f, i) => {
    const t = raw.frameTimes[i];
    if (Math.abs(t - soundStart) < Math.abs(raw.frameTimes[nearest] - soundStart)) nearest = i;
    if (t >= soundStart - 1 / 30 && t <= soundEnd + raw.tail) {
      frames.push(f);
      frameTimes.push(Math.max(0, t - soundStart));
    }
  });
  if (frames.length === 0 && raw.frames.length > 0) {
    frames.push(raw.frames[nearest]);
    frameTimes.push(0);
  }
  for (const f of raw.frames) if (!frames.includes(f)) f.close();

  return { audio, frames, frameTimes, correction, sung };
}
