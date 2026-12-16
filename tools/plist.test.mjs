import { describe, expect, it } from 'vitest';
import { parsePlist } from './plist.mjs';

const wrap = (body) =>
  `<?xml version="1.0" encoding="UTF-8"?>\r\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "x">\r\n<plist version="1.0">\r\n${body}\r\n</plist>`;

describe('parsePlist', () => {
  it('reads nested dicts and arrays', () => {
    const v = parsePlist(
      wrap(`<dict>
        <key>Name</key><string>I Am A Robot</string>
        <key>Samples</key><array>
          <dict><key>Pitched</key><true/><key>Guide Note</key><integer>60</integer></dict>
          <array><real>0.63</real><string>Ro</string><integer>-6</integer></array>
        </array>
      </dict>`),
    );
    expect(v).toEqual({ Name: 'I Am A Robot', Samples: [{ Pitched: true, 'Guide Note': 60 }, [0.63, 'Ro', -6]] });
  });

  it('decodes entities and keeps string whitespace', () => {
    expect(parsePlist(wrap('<string>&quot;I&apos;m A&quot; &amp; </string>'))).toBe(`"I'm A" & `);
  });

  it('handles empty tags', () => {
    expect(parsePlist(wrap('<array><string/><dict/><array/><false/></array>'))).toEqual(['', {}, [], false]);
  });

  it('rejects things it does not know', () => {
    expect(() => parsePlist(wrap('<data>AAAA</data>'))).toThrow(/unsupported/);
  });
});
