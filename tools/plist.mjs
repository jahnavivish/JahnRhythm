// xml plist reader. covers what the vidsong/vidstyle bundles use, nothing more
// (no <data>, no <date>)

const ENTITIES = { quot: '"', apos: "'", amp: '&', lt: '<', gt: '>' };

function decode(text) {
  return text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e] ?? m;
  });
}

function tokenize(xml) {
  const body = xml.slice(xml.indexOf('<plist'));
  const tokens = [];
  const re = /<(\/?)([a-zA-Z]+)[^>]*?(\/?)>|([^<]+)/g;
  for (const m of body.matchAll(re)) {
    if (m[4] !== undefined) tokens.push({ text: m[4] });
    else tokens.push({ tag: m[2], close: m[1] === '/', empty: m[3] === '/' });
  }
  return tokens;
}

export function parsePlist(xml) {
  const tokens = tokenize(xml);
  let i = 0;

  function nextTag() {
    while (i < tokens.length && tokens[i].text !== undefined) {
      if (tokens[i].text.trim()) throw new Error(`stray text: ${tokens[i].text.trim().slice(0, 40)}`);
      i++;
    }
    return tokens[i++];
  }

  function textUntilClose(tag) {
    let s = '';
    while (tokens[i] && tokens[i].text !== undefined) s += tokens[i++].text;
    const end = tokens[i++];
    if (!end || end.tag !== tag || !end.close) throw new Error(`expected </${tag}>`);
    return decode(s);
  }

  function value(open = nextTag()) {
    if (!open || open.close) throw new Error('expected a value');
    switch (open.tag) {
      case 'dict': {
        const out = {};
        if (open.empty) return out;
        for (;;) {
          const t = nextTag();
          if (t.tag === 'dict' && t.close) return out;
          if (t.tag !== 'key') throw new Error(`expected <key>, got <${t.tag}>`);
          const key = t.empty ? '' : textUntilClose('key');
          out[key] = value();
        }
      }
      case 'array': {
        const out = [];
        if (open.empty) return out;
        for (;;) {
          const t = nextTag();
          if (t.tag === 'array' && t.close) return out;
          out.push(value(t));
        }
      }
      case 'string':
        return open.empty ? '' : textUntilClose('string');
      case 'integer':
      case 'real':
        return Number(textUntilClose(open.tag));
      case 'true':
      case 'false':
        if (!open.empty) textUntilClose(open.tag);
        return open.tag === 'true';
      default:
        throw new Error(`unsupported plist type <${open.tag}>`);
    }
  }

  const root = nextTag();
  if (root.tag !== 'plist') throw new Error('not a plist');
  return value();
}
