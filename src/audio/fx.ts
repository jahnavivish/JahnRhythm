import type { Fx, FxParam } from '../content/types';
import type { CcPoint } from '../midi/arrangement';

// web audio versions of the filter types in the _filters.plist chains.
// param names + units are harmonix's: ms for times, octaves for eq bandwidth,
// db for gains. "ccNN min max" params follow that cc on the track

export interface FxEnv {
  ctx: BaseAudioContext;
  ccs?: Map<number, CcPoint[]>;
  // song time 0 in context time, for cc automation
  start: number;
  // lfos started along the way, stopped when playback is torn down
  sources: AudioScheduledSourceNode[];
}

interface Stage {
  input: AudioNode;
  output: AudioNode;
}

const ms = (v: number) => (v < 1 ? v : v / 1000); // one song writes 0.202 meaning seconds
export const dbToGain = (db: number) => 10 ** (db / 20);

function value(p: FxParam | undefined, fallback: number): number {
  if (typeof p === 'number') return p;
  if (p && typeof p === 'object') return p.min;
  return fallback;
}

function bind(param: AudioParam, p: FxParam | undefined, fallback: number, env: FxEnv, map = (v: number) => v) {
  param.value = map(value(p, fallback));
  if (!p || typeof p !== 'object') return;
  for (const point of env.ccs?.get(p.cc) ?? []) {
    param.setValueAtTime(map(p.min + (point.value / 127) * (p.max - p.min)), env.start + point.time);
  }
}

function gain(ctx: BaseAudioContext, v = 1) {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
}

function lfo(ctx: BaseAudioContext, rate: FxParam | undefined, env: FxEnv, fallbackHz: number) {
  const osc = ctx.createOscillator();
  bind(osc.frequency, rate, fallbackHz, env);
  osc.start();
  env.sources.push(osc);
  return osc;
}

// dry + wet in parallel
function mix(ctx: BaseAudioContext, wetPath: (input: AudioNode) => AudioNode, dry: GainNode, wet: GainNode): Stage {
  const input = gain(ctx);
  const output = gain(ctx);
  input.connect(dry).connect(output);
  wetPath(input).connect(wet).connect(output);
  return { input, output };
}

function echo(f: Fx, env: FxEnv): Stage {
  const { ctx } = env;
  const delay = ctx.createDelay(2);
  const feedback = gain(ctx);
  const dry = gain(ctx);
  const wet = gain(ctx);
  bind(delay.delayTime, f.params.delay, 200, env, ms);
  bind(feedback.gain, f.params.decayratio, 0.3, env, (v) => Math.min(v, 0.95));
  bind(dry.gain, f.params.drymix, 1, env);
  bind(wet.gain, f.params.wetmix, 0.5, env);
  delay.connect(feedback).connect(delay);
  return mix(ctx, (input) => input.connect(delay), dry, wet);
}

function flange(f: Fx, env: FxEnv): Stage {
  const { ctx } = env;
  const delay = ctx.createDelay(0.05);
  delay.delayTime.value = 0.004;
  const depth = gain(ctx);
  bind(depth.gain, f.params.depth, 0.5, env, (v) => v * 0.003);
  lfo(ctx, f.params.rate, env, 0.5).connect(depth).connect(delay.delayTime);
  const feedback = gain(ctx, 0.4);
  delay.connect(feedback).connect(delay);
  const wet = gain(ctx);
  bind(wet.gain, f.params.wetmix, 0.7, env);
  return mix(ctx, (input) => input.connect(delay), gain(ctx, 0.7), wet);
}

function chorus(f: Fx, env: FxEnv): Stage {
  const { ctx } = env;
  const input = gain(ctx);
  const output = gain(ctx);
  const dry = gain(ctx);
  bind(dry.gain, f.params.drymix, 1, env);
  input.connect(dry).connect(output);

  const base = ms(value(f.params.delay, 20));
  // three voices, rates spread a bit so they don't move together
  ['wetmix1', 'wetmix2', 'wetmix3'].forEach((key, i) => {
    const delay = ctx.createDelay(0.2);
    delay.delayTime.value = base;
    const depth = gain(ctx, base * value(f.params.depth, 0.05));
    const osc = lfo(ctx, f.params.rate, env, 0.5);
    osc.detune.value = (i - 1) * 300;
    osc.connect(depth).connect(delay.delayTime);
    const fb = gain(ctx);
    bind(fb.gain, f.params.feedback, 0, env);
    delay.connect(fb).connect(delay);
    const wet = gain(ctx);
    bind(wet.gain, f.params[key], 0.33, env);
    input.connect(delay).connect(wet).connect(output);
  });
  return { input, output };
}

function distortion(f: Fx, env: FxEnv): Stage {
  const shaper = env.ctx.createWaveShaper();
  const k = 1 + value(f.params.level, 0.5) * 60;
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  shaper.curve = curve;
  shaper.oversample = '2x';
  return { input: shaper, output: shaper };
}

function biquad(f: Fx, env: FxEnv, type: BiquadFilterType): Stage {
  const filter = env.ctx.createBiquadFilter();
  filter.type = type;
  if (type === 'peaking') {
    bind(filter.frequency, f.params.center, 1000, env);
    bind(filter.gain, f.params.gain, 0, env);
    // bandwidth in octaves -> q
    const n = 2 ** value(f.params.bandwidth, 1);
    filter.Q.value = Math.sqrt(n) / (n - 1);
  } else {
    bind(filter.frequency, f.params.cutoff, type === 'lowpass' ? 5000 : 100, env);
    bind(filter.Q, f.params.resonance, 1, env, (v) => v * Math.SQRT1_2);
  }
  return { input: filter, output: filter };
}

function compressor(f: Fx, env: FxEnv): Stage {
  const comp = env.ctx.createDynamicsCompressor();
  comp.threshold.value = value(f.params.threshold, -3);
  comp.attack.value = value(f.params.attack, 1) / 1000;
  comp.release.value = value(f.params.release, 300) / 1000;
  comp.ratio.value = 8;
  comp.knee.value = 3;
  const makeup = gain(env.ctx, dbToGain(value(f.params.gainmakeup, 0)));
  comp.connect(makeup);
  return { input: comp, output: makeup };
}

const REVERBS: Record<string, { seconds: number; wet: number }> = {
  room: { seconds: 1.1, wet: 0.18 },
  hall: { seconds: 2.6, wet: 0.24 },
};

function impulse(ctx: BaseAudioContext, seconds: number) {
  const length = Math.round(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    // exponential decay to -60db over `seconds`
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 10 ** ((-3 * i) / length);
  }
  return buf;
}

function reverb(f: Fx, env: FxEnv): Stage {
  const preset = REVERBS[String(f.params.preset)] ?? REVERBS.room;
  const conv = env.ctx.createConvolver();
  conv.buffer = impulse(env.ctx, preset.seconds);
  return mix(env.ctx, (input) => input.connect(conv), gain(env.ctx), gain(env.ctx, preset.wet));
}

function stage(f: Fx, env: FxEnv): Stage {
  switch (f.type) {
    case 'echo':
      return echo(f, env);
    case 'flange':
      return flange(f, env);
    case 'chorus':
      return chorus(f, env);
    case 'distortion':
      return distortion(f, env);
    case 'eq':
      return biquad(f, env, 'peaking');
    case 'lowpass':
    case 'highpass':
      return biquad(f, env, f.type);
    case 'compressor':
      return compressor(f, env);
    case 'reverb':
      return reverb(f, env);
    default: {
      console.warn(`unknown fx ${f.type}`);
      const g = gain(env.ctx);
      return { input: g, output: g };
    }
  }
}

export function buildChain(fx: Fx[], env: FxEnv): Stage {
  const input = gain(env.ctx);
  let tail: AudioNode = input;
  for (const f of fx) {
    const s = stage(f, env);
    tail.connect(s.input);
    tail = s.output;
  }
  return { input, output: tail };
}

