// writes a midi file, the other half of src/midi/smf.ts
// a track is { name, notes, ccs, texts, tempo }, all optional but name

function varLen(n) {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
}

const ascii = (s) => [...Buffer.from(s, 'latin1')];
const meta = (type, data) => [0xff, type, ...varLen(data.length), ...data];

function track({ name, notes = [], ccs = [], texts = [], tempo }) {
  // [tick, order, bytes]. at the same tick: meta, cc, note off, note on
  const events = [[0, 0, meta(0x03, ascii(name))]];
  if (tempo) {
    const us = Math.round(60e6 / tempo);
    events.push([0, 0, meta(0x51, [us >> 16, (us >> 8) & 0xff, us & 0xff])]);
  }
  for (const t of texts) events.push([t.tick, 0, meta(0x01, ascii(t.text))]);
  for (const c of ccs) events.push([c.tick, 1, [0xb0, c.cc, c.value]]);
  for (const n of notes) {
    events.push([n.tick + n.duration, 2, [0x80, n.key, 0]]);
    events.push([n.tick, 3, [0x90, n.key, n.velocity]]);
  }
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const body = [];
  let last = 0;
  for (const [tick, , bytes] of events) {
    body.push(...varLen(tick - last), ...bytes);
    last = tick;
  }
  body.push(0, ...meta(0x2f, []));
  return Buffer.concat([Buffer.from('MTrk'), u32(body.length), Buffer.from(body)]);
}

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

export function writeSmf(division, tracks) {
  const head = Buffer.alloc(14);
  head.write('MThd');
  head.writeUInt32BE(6, 4);
  head.writeUInt16BE(1, 8);
  head.writeUInt16BE(tracks.length, 10);
  head.writeUInt16BE(division, 12);
  return Buffer.concat([head, ...tracks.map(track)]);
}
