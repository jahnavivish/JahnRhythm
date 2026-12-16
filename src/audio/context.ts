import { midiToHz } from './dsp';

let ctx: AudioContext | undefined;

export function audioContext(): AudioContext {
  ctx ??= new AudioContext({ latencyHint: 'interactive' });
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// the reference pitch you sing along to on pitched parts
export function playGuideNote(midi: number, seconds = 1.2, at = audioContext().currentTime) {
  const c = audioContext();
  const osc = c.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = midiToHz(midi);
  const env = c.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(0.3, at + 0.02);
  env.gain.setValueAtTime(0.3, at + seconds - 0.1);
  env.gain.linearRampToValueAtTime(0, at + seconds);
  osc.connect(env).connect(c.destination);
  osc.start(at);
  osc.stop(at + seconds);
}

export function click(at: number, accent = false) {
  const c = audioContext();
  const osc = c.createOscillator();
  osc.frequency.value = accent ? 1760 : 1320;
  const env = c.createGain();
  env.gain.setValueAtTime(0.25, at);
  env.gain.exponentialRampToValueAtTime(0.001, at + 0.06);
  osc.connect(env).connect(c.destination);
  osc.start(at);
  osc.stop(at + 0.07);
}
