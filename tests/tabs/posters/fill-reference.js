// A brute-force reference for the smart layout's balanced column fill (pstBreaks in figure-editor.html).
// It tries every way to cut the sections, kept in their order, into the columns (each column used and not empty while there are sections enough;
// a section marked "start a column here" starts one, the later marks are let go when there are more of them than columns allow) and keeps the one
// whose tallest column is lowest; among those with the same height, the one whose breaks come earliest (the first break, then the second ...).
// Heights are compared in hundredths of a pixel, as pstBreaks compares them.
//   node fill-reference.js <figure-editor.html> [cases]   compares the editor's pstBreaks with this reference on made-up cases (exit 0 = all equal)
// check-smart.js requires it and runs the same comparison in the browser's page.
'use strict';
function brute(h, k, gap, brk) {
  const n = h.length; if (!n) return [];
  const m = Math.max(1, Math.min(k, n)), H = h.map(x => Math.max(0, Math.round(x * 100))), G = Math.round(gap * 100);
  const F = []; for (let i = 1; i < n && F.length < m - 1; i++) if (brk && brk[i]) F.push(i);
  let best = null, bestCut = null;
  // every set of m - 1 cut positions out of 1 .. n - 1, in increasing order (so the first found of a height has the earliest cuts)
  const cuts = [];
  const tryCuts = (from, left) => {
    if (!left) {
      if (!F.every(f => cuts.includes(f))) return;
      const b = [0, ...cuts, n]; let worst = 0;
      for (let c = 0; c + 1 < b.length; c++) { let s = 0; for (let t = b[c]; t < b[c + 1]; t++) s += H[t]; s += (b[c + 1] - b[c] - 1) * G; worst = Math.max(worst, s); }
      if (best === null || worst < best) { best = worst; bestCut = cuts.slice(); }
      return;
    }
    for (let p = from; p <= n - left; p++) { cuts.push(p); tryCuts(p + 1, left - 1); cuts.pop(); }
  };
  tryCuts(1, m - 1);
  const col = new Array(n).fill(0), b = [0, ...bestCut, n];
  for (let c = 0; c + 1 < b.length; c++) for (let t = b[c]; t < b[c + 1]; t++) col[t] = c;
  return col;
}
// made-up cases from a fixed seed: 1 to 9 sections, 1 to 5 columns, heights 20 to 900 px (some repeated, to make ties), gaps 0 to 60, a few column marks
function cases(count, seed) {
  let s = seed >>> 0 || 1; const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const out = [];
  for (let i = 0; i < count; i++) {
    const n = 1 + Math.floor(r() * 9), k = 1 + Math.floor(r() * 5), gap = Math.floor(r() * 4) * 20, pool = [100, 200, 300, 150];
    const h = [...Array(n)].map(() => r() < .35 ? pool[Math.floor(r() * pool.length)] : Math.round((20 + r() * 880) * 100) / 100);
    const brk = [...Array(n)].map(() => r() < .12);
    out.push({ h, k, gap, brk });
  }
  return out;
}
module.exports = { brute, cases };
if (require.main === module) {
  const fs = require('fs'), vm = require('vm');
  const src = fs.readFileSync(process.argv[2], 'utf8'), a = src.indexOf('function pstBreaks('), b = src.indexOf('\n  return col}', a);
  if (a < 0 || b < 0) { console.log('pstBreaks not found'); process.exit(2); }
  const ctx = {}; vm.runInNewContext(src.slice(a, b + 14) + '\nthis.pstBreaks = pstBreaks;', ctx);
  const C = cases(+process.argv[3] || 2000, 56), bad = [];
  for (const c of C) { const x = ctx.pstBreaks(c.h, c.k, c.gap, c.brk), y = brute(c.h, c.k, c.gap, c.brk); if (JSON.stringify(x) !== JSON.stringify(y)) bad.push({ c, editor: x, reference: y }); }
  console.log(JSON.stringify({ cases: C.length, differ: bad.length, first: bad.slice(0, 3) }));
  process.exit(bad.length ? 1 : 0);
}
