// builds small midi files for tests

type Ev = { tick: number; bytes: number[] };

const varLen = (v: number) => {
  const out = [v & 0x7f];
  while ((v >>= 7)) out.unshift((v & 0x7f) | 0x80);
  return out;
};

export const meta = (tick: number, type: number, data: number[] | string): Ev => {
  const d = typeof data === 'string' ? [...data].map((c) => c.charCodeAt(0)) : data;
  return { tick, bytes: [0xff, type, ...varLen(d.length), ...d] };
};
export const name = (n: string) => meta(0, 0x03, n);
export const text = (tick: number, t: string) => meta(tick, 0x01, t);
export const tempo = (tick: number, bpm: number) => {
  const us = Math.round(60e6 / bpm);
  return meta(tick, 0x51, [(us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff]);
};
export const note = (tick: number, len: number, key: number, vel = 100): Ev[] => [
  { tick, bytes: [0x90, key, vel] },
  { tick: tick + len, bytes: [0x80, key, 0] },
];
export const cc = (tick: number, controller: number, value: number): Ev => ({ tick, bytes: [0xb0, controller, value] });

export function midiFile(tracks: Ev[][], division = 480): ArrayBuffer {
  const out: number[] = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, division >> 8, division & 0xff];
  for (const evs of tracks) {
    const sorted = [...evs].sort((a, b) => a.tick - b.tick);
    const body: number[] = [];
    let last = 0;
    for (const e of sorted) {
      body.push(...varLen(e.tick - last), ...e.bytes);
      last = e.tick;
    }
    body.push(0, 0xff, 0x2f, 0);
    const n = body.length;
    out.push(0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff, ...body);
  }
  return new Uint8Array(out).buffer;
}
