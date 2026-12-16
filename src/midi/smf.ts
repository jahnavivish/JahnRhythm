// standard midi file reader. keeps notes (paired on/off), ccs, text + tempo meta,
// drops everything else

export interface MidiNote {
  tick: number;
  durationTicks: number;
  key: number;
  velocity: number;
}

export interface MidiCc {
  tick: number;
  controller: number;
  value: number;
}

export interface MidiText {
  tick: number;
  text: string;
}

export interface MidiTrack {
  name: string;
  notes: MidiNote[];
  ccs: MidiCc[];
  texts: MidiText[];
}

export interface Smf {
  division: number;
  tracks: MidiTrack[];
  tempos: { tick: number; usPerQuarter: number }[];
}

const latin1 = new TextDecoder('latin1');

export function parseSmf(buffer: ArrayBuffer): Smf {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let pos = 0;

  const fourcc = () => latin1.decode(bytes.subarray(pos, pos + 4));
  const varLen = () => {
    let v = 0;
    for (let i = 0; i < 4; i++) {
      const b = bytes[pos++];
      v = (v << 7) | (b & 0x7f);
      if (!(b & 0x80)) break;
    }
    return v;
  };

  if (fourcc() !== 'MThd') throw new Error('not a midi file');
  const headerLength = view.getUint32(4);
  const division = view.getUint16(12);
  if (division & 0x8000) throw new Error('smpte timing not supported');
  pos = 8 + headerLength;

  const tracks: MidiTrack[] = [];
  const tempos: Smf['tempos'] = [];

  while (pos + 8 <= bytes.length) {
    const id = fourcc();
    const length = view.getUint32(pos + 4);
    pos += 8;
    const end = Math.min(pos + length, bytes.length);
    if (id !== 'MTrk') {
      pos = end;
      continue;
    }

    const track: MidiTrack = { name: '', notes: [], ccs: [], texts: [] };
    // overlapping notes on the same key close first-in first-out
    const open = new Map<number, { tick: number; velocity: number }[]>();
    let tick = 0;
    let running = 0;

    const noteOff = (key: number, channel: number) => {
      const starts = open.get((channel << 7) | key);
      const start = starts?.shift();
      if (start) track.notes.push({ tick: start.tick, durationTicks: tick - start.tick, key, velocity: start.velocity });
    };

    while (pos < end) {
      tick += varLen();
      let status = running;
      if (bytes[pos] & 0x80) {
        status = bytes[pos++];
        // meta/sysex don't take part in running status
        if (status < 0xf0) running = status;
      }

      if (status === 0xff) {
        const type = bytes[pos++];
        const len = varLen();
        const data = bytes.subarray(pos, pos + len);
        pos += len;
        if (type === 0x03) track.name = latin1.decode(data);
        else if (type >= 0x01 && type <= 0x07) track.texts.push({ tick, text: latin1.decode(data) });
        else if (type === 0x51) tempos.push({ tick, usPerQuarter: (data[0] << 16) | (data[1] << 8) | data[2] });
        else if (type === 0x2f) break;
        continue;
      }
      if (status === 0xf0 || status === 0xf7) {
        pos += varLen();
        continue;
      }

      const type = status & 0xf0;
      const channel = status & 0x0f;
      if (type === 0xc0 || type === 0xd0) {
        pos += 1;
        continue;
      }
      const a = bytes[pos++];
      const b = bytes[pos++];
      if (type === 0x90 && b > 0) {
        const k = (channel << 7) | a;
        if (!open.has(k)) open.set(k, []);
        open.get(k)!.push({ tick, velocity: b });
      } else if (type === 0x80 || type === 0x90) {
        noteOff(a, channel);
      } else if (type === 0xb0) {
        track.ccs.push({ tick, controller: a, value: b });
      }
    }

    // anything never released ends with the track
    for (const [k, starts] of open) {
      for (let i = starts.length; i > 0; i--) noteOff(k & 0x7f, k >> 7);
    }
    track.notes.sort((x, y) => x.tick - y.tick || x.key - y.key);
    tracks.push(track);
    pos = end;
  }

  tempos.sort((x, y) => x.tick - y.tick);
  return { division, tracks, tempos };
}

// tick -> seconds through the tempo map
export function tickClock(smf: Smf): (tick: number) => number {
  const segments: { tick: number; seconds: number; secondsPerTick: number }[] = [];
  let seconds = 0;
  let last = { tick: 0, usPerQuarter: 500_000 };
  for (const t of smf.tempos) {
    seconds += ((t.tick - last.tick) * last.usPerQuarter) / 1e6 / smf.division;
    if (segments.length === 0 && t.tick > 0) {
      segments.push({ tick: 0, seconds: 0, secondsPerTick: last.usPerQuarter / 1e6 / smf.division });
    }
    segments.push({ tick: t.tick, seconds, secondsPerTick: t.usPerQuarter / 1e6 / smf.division });
    last = t;
  }
  if (segments.length === 0) segments.push({ tick: 0, seconds: 0, secondsPerTick: last.usPerQuarter / 1e6 / smf.division });

  return (tick) => {
    let lo = 0;
    let hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segments[mid].tick <= tick) lo = mid;
      else hi = mid - 1;
    }
    const s = segments[lo];
    return s.seconds + (tick - s.tick) * s.secondsPerTick;
  };
}
