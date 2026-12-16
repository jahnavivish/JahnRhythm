// my layout, no harmonix art: tiles pinned up a little crooked on pink paper, and the looks
// do the drawing. writes public/content/styles/scrapbook/style.json and adds it to index.json
//
// scene names are what the song midi asks for, "scn.<tiles>.f<variant>.<s|c>". s = each
// part once, c = a wall of copies. the stage is 1024x768, origin bottom left, x/y = tile center
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public/content');
const id = 'scrapbook';
const W = 1024;
const H = 768;
const GAP = 28;

// neighbours lean different ways
const TILT = [-3, 2, -1.5, 3, -2, 1, 2.5, -1];
const r1 = (n) => Math.round(n * 10) / 10;
const tile = (slot, x, y, size, i) => ({
  slot,
  x: r1(x),
  y: r1(y),
  width: r1(size),
  height: r1(size),
  rotation: TILT[i % TILT.length],
});

// n tiles, one per part, in up to two centered rows
function row(n) {
  const rows = n <= 3 ? 1 : 2;
  const perRow = Math.ceil(n / rows);
  const size = Math.min((W - GAP * (perRow + 1)) / perRow, (H - GAP * (rows + 1)) / rows) * 0.92;
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / perRow);
    const inRow = r < rows - 1 ? perRow : n - perRow * (rows - 1);
    const c = i % perRow;
    const x = W / 2 + (c - (inRow - 1) / 2) * (size + GAP);
    const y = H / 2 + ((rows - 1) / 2 - r) * (size + GAP);
    out.push(tile(i, x, y, size, i));
  }
  return out;
}

// part 0 big on the left, the rest stacked down the right
function feature(n) {
  if (n === 1) return [tile(0, W / 2, H / 2, 620, 1)];
  const big = H - GAP * 2;
  const rest = n - 1;
  const cols = rest > 3 ? 2 : 1;
  const perCol = Math.ceil(rest / cols);
  const small = Math.min((H - GAP * (perCol + 1)) / perCol, (W - big - GAP * (cols + 2)) / cols);
  const out = [tile(0, GAP + big / 2, H / 2, big * 0.94, 0)];
  for (let i = 0; i < rest; i++) {
    const c = Math.floor(i / perCol);
    const r = i % perCol;
    const x = GAP * 2 + big + small / 2 + c * (small + GAP);
    const y = H - GAP - small / 2 - r * (small + GAP);
    out.push(tile(i + 1, x, y, small * 0.92, i + 1));
  }
  return out;
}

// a wall of copies, parts shifting along each row so they don't line up in columns
function wall(n, cols, rows) {
  const size = Math.min(W / cols, H / rows);
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const x = W / 2 + (c - (cols - 1) / 2) * size;
      const y = H / 2 + ((rows - 1) / 2 - r) * size;
      out.push(tile((c + r) % n, x, y, size * 0.86, i));
    }
  }
  return out;
}

const scenes = {};
for (let n = 1; n <= 6; n++) {
  scenes[`scn.${n}.f0.s`] = { targets: row(n) };
  scenes[`scn.${n}.f1.s`] = { targets: feature(n) };
  scenes[`scn.${n}.f0.c`] = { targets: wall(n, 4, 3) };
  scenes[`scn.${n}.f1.c`] = { targets: wall(n, 6, 4) };
}
scenes['scn.1.f0.finale'] = { targets: [tile(0, W / 2, H / 2, 680, 2)] };

const style = {
  id,
  name: 'Scrapbook',
  order: 0,
  description: 'tiles pinned up a little crooked',
  backdrop: '#f3dce9',
  scenes,
  postprocs: [],
  // every tile pops a little on a hit
  animations: Array.from({ length: 6 }, () => [{ type: 'scale', params: { 'min scale': 1, 'max scale': 1.06 } }]),
};

const dest = join(outDir, 'styles', id);
mkdirSync(dest, { recursive: true });
writeFileSync(join(dest, 'style.json'), JSON.stringify(style, null, 1));

const indexFile = join(outDir, 'index.json');
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : { songs: [], styles: [] };
const entry = { id, name: style.name, order: style.order, description: style.description };
index.styles = [entry, ...index.styles.filter((s) => s.id !== id)];
writeFileSync(indexFile, JSON.stringify(index, null, 1));
console.log(`${id}: ${Object.keys(scenes).length} scenes`);
