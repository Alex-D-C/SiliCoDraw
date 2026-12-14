// The four plot kinds of round plots2 (2026-12-09): slope chart, dumbbell plot, stacked area, ridgeline; and the dashes of a line plot's 7th line on.
// A step file for the checks' runner (shot.js), on a fresh figures folder, without the tab opened first:
//   rm -rf <scratch>/workspace; NOTAB=1 W=1366 H=900 ... box.sh workspace node tools/shot.js workspace .../release/tests/tabs/data/check-plots2.js
// Every table is made up (make-ref-plots2.py writes them and SciPy's numbers into ref-plots2.json). What each step proves:
// - the ridgeline's densities = SciPy's gaussian_kde: each group's bandwidth by Scott's and by Silverman's rule and the density on 96 points from 3 h below
//   its smallest value to 3 h above its largest (relative 1e-9), and its median = numpy.median; the rule is stated in the side panel with each h
// - drawn as a new plot gets them (dpTextNew: 6 pt ticks, 7 pt titles) on figures printed 85 and 180 mm wide, at six sizes (as check-plotq): every case
//   drew, no two text labels overlap (their boxes share more than 0.15 of the smaller size), no text reaches outside the plot's outline (plotInsets),
//   no text under 5 pt; every numeric axis has 2 to 8 tick labels at an even step (1, 2, 2.5 or 5 × 10^k)
// - the slope chart: every item named at both ends with its value, the labels in the order of their points (no leader crosses another), each label at
//   most a few rows from its point; colors by direction with a key that counts them
// - the dumbbell plot: rows sorted by the difference (the largest rise at the top), by either value or as in the table; every row named at a height that
//   holds its names
// - the stacked area: the top edge is each year's total, in percent mode every year reaches 100%; the key lists the top band first
// - the ridgeline: every group named at every size; a group of one value draws no curve and is said
// - a line plot with 9 lines: lines 1 to 6 solid, 7 to 9 dashed, each its own pattern, the key shows the dashes; with 6 lines nothing is dashed
// - exported: the SVG export of a figure holding the four kinds has each of them, its labels as text
// - the Data workspace offers each kind when the table fits: two values per named item (long and wide layouts) → slope chart and dumbbell (the slope chart
//   first when the two are years), numbered items → under Other kinds; a series over time by category → stacked area after the time course; 4 groups or more of 10
//   values or more → ridgeline (5 made-up strains), 3 groups of 6 values → under Other kinds
// - placed live: the slope chart and the ridgeline put into a figure from the Plot panel (dataPlot, a link token recorded), an excluded row followed by the
//   placed plot, the stacked area placed through My things' path (the tab's provides.place, as a poster's pane does), drawn through the editor's
//   sceneSvg (the path Documents and Posters draw a figure with); each caption says what is drawn (the ridgeline's bandwidth rule)
// Returns {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [], R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-plots2.json'), 'utf8'));
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('plots2-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async f => { await page.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1`, { waitUntil: 'load' }); await ready(f); await wait(900); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const SETS = { ridge: 'p2-lifespans-made-up.csv', ridgeSmall: 'p2-weights-made-up.csv', slopeLong: 'p2-life-made-up.csv', dbWide: 'p2-salaries-made-up.csv', pairsNum: 'p2-worms-made-up.csv', area: 'p2-sales-made-up.csv' };
  const FIG = 'plots2-fig.json', MEAS = 'plots2-measure.json';
  page.setDefaultTimeout(15000);
  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('plots2-error-end').catch(() => {}); }
  S.push({ name: 'no uncaught error in the page', pass: !perr.length, got: perr.slice(0, 4) });
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
    for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
    for (const f of [FIG, MEAS]) fs.writeFileSync(path.join(DATA, f), JSON.stringify({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'made-up-title', type: 'text', x: 800, y: 40, text: 'Made-up figure', size: 28 }] }));
    await page.setViewportSize({ width: 1366, height: 900 });
    await go(MEAS);

    // ---------- 1. the ridgeline's densities against SciPy ----------
    const kd = await ev(G => {
      const tb = 'strain\tlifespan\n' + G.csv.trim().split('\n').slice(1).map(l => l.replace(',', '\t')).join('\n'), out = {};
      for (const rule of ['scott', 'silverman']) { const D = rgData({ kind: 'ridge', table: tb, colX: 'strain', colY: 'lifespan', colSubject: '', bwRule: rule === 'scott' ? '' : 'silverman', order: '' }); out[rule] = D.groups.map(g => ({ name: g.name, n: g.n, h: g.h, a: g.gx[0], z: g.gx[g.gx.length - 1], gx: g.gx.length, dens: g.gy, med: g.med })); }
      const o = { type: 'dplot', kind: 'ridge', table: tb, colX: 'strain', colY: 'lifespan', bwRule: '' }; out.methods = rgMethods(o, rgData(o)); return out;
    }, R.ridge);
    await step('ridgeline: each group\'s bandwidth (Scott\'s and Silverman\'s rule) and its density at 96 points = SciPy\'s gaussian_kde; the median = numpy.median', () => {
      const rel = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(b), 1e-12) + 1e-15, bad = []; let n = 0;
      for (const rule of ['scott', 'silverman']) R.ridge.groups.forEach((G, i) => { const g = kd[rule][i], r = G[rule]; if (!g || g.name !== G.name || g.n !== G.n) { bad.push(rule + ' ' + G.name + ' missing'); return; }
        for (const [k, a, b] of [['h', g.h, r.h], ['from', g.a, r.a], ['to', g.z, r.z], ['median', g.med, G.median]]) { n++; if (!rel(a, b)) bad.push(rule + ' ' + G.name + ' ' + k + ' ' + a + ' / ' + b); }
        if (g.gx !== 96) bad.push(rule + ' ' + G.name + ' grid ' + g.gx); r.dens.forEach((v, k) => { n++; if (!rel(g.dens[k], v)) bad.push(rule + ' ' + G.name + ' density ' + k + ': ' + g.dens[k] + ' / ' + v); }); });
      return { pass: !bad.length && n > 900, got: { compared: n, bad: bad.slice(0, 8), h: kd.scott.map(g => g.name + ' ' + g.h.toFixed(4)) } };
    });
    await step('the side panel\'s methods state the bandwidth rule and each group\'s h and n', () => ({ pass: /Scott’s rule, h = s × n\^\(−1\/5\)/.test(kd.methods) && R.ridge.groups.every(G => kd.methods.includes(G.name + ' h = ') && kd.methods.includes('(n = ' + G.n + ')')), got: kd.methods }));

    // ---------- 2. readable at journal widths ----------
    const keys = await ev(R => {
      const tsv = c => c.trim().replace(/,/g, '\t');
      const slope8 = 'region\tyear\tlife\n' + tsv(R.slopeLong.csv).split('\n').slice(1, 17).join('\n');
      const ridge12 = 'g\tv\n' + Array.from({ length: 12 }, (_, j) => Array.from({ length: 30 }, (_, k) => 'strain ' + (j + 1) + '\t' + (20 + j + Math.sin(k * 1.7 + j) * 4 + Math.cos(k * .9) * 2).toFixed(2)).join('\n')).join('\n');
      const db12 = 'job\tsex\tsalary\n' + Array.from({ length: 12 }, (_, i) => ['women', 'men'].map((s, k) => 'Occupation ' + String.fromCharCode(65 + i) + '\t' + s + '\t' + (30 + (i * 13) % 20 + k * (2 + (i * 7) % 9))).join('\n')).join('\n');
      const line = n => 'x\ty\tg\n' + Array.from({ length: n }, (_, j) => [0, 2, 4, 6, 8].map(x => x + '\t' + (10 + x * (j + 1) * .5 + j).toFixed(1) + '\tline ' + (j + 1)).join('\n')).join('\n');
      window.__P2 = {
        slope: { kind: 'slope', table: tsv(R.slopeLong.csv), colX: 'year', colY: 'life', colSubject: 'region', ylabel: 'Life expectancy (years)' },
        slope8: { kind: 'slope', table: slope8, colX: 'year', colY: 'life', colSubject: 'region', ylabel: 'Life expectancy (years)', xlabel: 'Year' },
        dumbbell: { kind: 'dumbbell', table: 'job\tsex\tsalary\n' + R.dbWide.items.flatMap(q => [q.name + '\twomen\t' + q.a, q.name + '\tmen\t' + q.b]).join('\n'), colX: 'sex', colY: 'salary', colSubject: 'job', order: 'women\nmen', xlabel: 'Salary (thousands)', ylabel: 'Job' },
        dumbbell12: { kind: 'dumbbell', table: db12, colX: 'sex', colY: 'salary', colSubject: 'job', order: 'women\nmen', xlabel: 'Salary', rows: 12 },
        area: { kind: 'area', table: tsv(R.area.csv), colX: 'year', colY: 'sales', colGroup: 'region', xlabel: 'Year', ylabel: 'Sales (units)' },
        areaPct: { kind: 'area', areaMode: 'pct', table: tsv(R.area.csv), colX: 'year', colY: 'sales', colGroup: 'region', xlabel: 'Year', ylabel: 'Share of sales' },
        ridge: { kind: 'ridge', table: tsv(R.ridge.csv), colX: 'strain', colY: 'lifespan', xlabel: 'Lifespan (days)', ylabel: 'Strain' },
        ridge12: { kind: 'ridge', table: ridge12, colX: 'g', colY: 'v', xlabel: 'Value', rows: 12 },
        line9: { kind: 'line', table: line(9), colX: 'x', colY: 'y', colGroup: 'g', xlabel: 'x title', ylabel: 'y title' },
      };
      return Object.keys(window.__P2);
    }, R);
    const SIZES = [['85 mm, a new plot', 85, 0], ['85 mm, the column', 85, 82], ['180 mm, a new plot', 180, 0], ['180 mm, a third', 180, 58], ['180 mm, a half', 180, 88], ['180 mm, the width', 180, 176]];
    const SHOTS = fs.existsSync(path.join(t.OUT, 'plots2-shots')), M = {};
    for (const [sk, mm, tot] of SIZES) {
      M[sk] = [];
      for (const ck of keys) {
        const r = await ev(async ([mm, tot, ck]) => {
          const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const P = Object.assign({}, window.__P2[ck]), rows = P.rows; delete P.rows; const Cn = document.querySelector('#content');
          fig.set({ version: 4, w: 1600, h: 1200, bg: '#ffffff', exportSize: '', exportMm: mm, objects: [] }); await frame();
          const tx = dpTextNew(scene, 1), pxmm = 1600 / mm; let w = Math.round(160 * tx.f), h = Math.round(120 * tx.f);
          if (rows) h = Math.max(h, Math.round(rows * 1.45 * tx.tickSize));   // (a plot of 12 rows as tall as the Data workspace makes it)
          const id = fig.add('dplot', Object.assign({ x: 800, y: 560, w, h, labelSize: tx.labelSize, tickSize: tx.tickSize }, P));
          if (tot) { h = Math.max(h, Math.round(Math.min(tot, 90) * pxmm * .5)); for (let i = 0; i < 3; i++) { const o = scene.objects.find(x => x.id === id), I = plotInsets(o); w = Math.max(50, Math.round(tot * pxmm - I.l - I.r)); o.w = w; o.h = h; } }
          render(); await frame(); await frame();
          const o = scene.objects.find(x => x.id === id), g = Cn.querySelector('g[data-id="' + id + '"]'), ins = plotInsets(o), k = printK(), L = dpLayout(o), M0 = Cn.getCTM().inverse(), T = [];
          for (const e of g.querySelectorAll('text')) {
            if (e.closest('.hit')) continue; const s = e.textContent.trim(); if (!s) continue; let b; try { b = e.getBBox(); } catch (x) { continue; } if (!(b.width > 0)) continue;
            const m = M0.multiply(e.getCTM()), P4 = [[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
            const fsz = parseFloat(getComputedStyle(e).fontSize) * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
            T.push({ s, P: P4, pt: fsz * k, fs: fsz, rot: Math.abs(m.b) > 1e-3, anchor: e.getAttribute('text-anchor'), x: +e.getAttribute('x'), y: +e.getAttribute('y') });
          }
          const proj = (P, ax) => { const v = P.map(p => p[0] * ax[0] + p[1] * ax[1]); return [Math.min(...v), Math.max(...v)]; };
          const axes = P => [0, 1].map(i => { const dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; });
          const depth = (A, B) => { let d = Infinity; for (const ax of axes(A).concat(axes(B))) { const a = proj(A, ax), b = proj(B, ax), o2 = Math.min(a[1], b[1]) - Math.max(a[0], b[0]); if (o2 <= 0) return 0; d = Math.min(d, o2); } return d; };
          const ov = []; for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const d = depth(T[i].P, T[j].P); if (d > .15 * Math.min(T[i].fs, T[j].fs)) ov.push(T[i].s + ' / ' + T[j].s); }
          const fx0 = o.x - w / 2 - ins.l, fx1 = o.x + w / 2 + ins.r, fy0 = o.y - h / 2 - ins.t, fy1 = o.y + h / 2 + ins.b, cut = [];
          for (const q of T) { const xs = q.P.map(p => p[0]), ys = q.P.map(p => p[1]), by = Math.max(fx0 - Math.min(...xs), Math.max(...xs) - fx1, fy0 - Math.min(...ys), Math.max(...ys) - fy1); if (by > .2 * q.fs) cut.push(q.s); }
          const isNum = s => /^[−-]?[\d,]*\.?\d+(e[−-]?\d+)?%?$/.test(s), cy = q => (Math.min(...q.P.map(p => p[1])) + Math.max(...q.P.map(p => p[1]))) / 2, cx = q => (Math.min(...q.P.map(p => p[0])) + Math.max(...q.P.map(p => p[0]))) / 2, right = q => Math.max(...q.P.map(p => p[0]));
          const num = T.filter(q => isNum(q.s) && !q.rot), yt = num.filter(q => right(q) <= o.x - w / 2 + 1 && cy(q) <= o.y + h / 2 + q.fs * .6).sort((a, b) => cy(b) - cy(a)).map(q => q.s), xt = num.filter(q => cy(q) > o.y + h / 2 + q.fs * .6 && cy(q) < o.y + h / 2 + 2 * q.fs && cx(q) >= o.x - w / 2 - 1).sort((a, b) => cx(a) - cx(b)).map(q => q.s);
          const D = dpData(o), names = T.map(q => q.s), extra = {};
          if (o.kind === 'slope') { const lt = T.filter(q => q.anchor === 'end' && /\d$/.test(q.s)), rt2 = T.filter(q => q.anchor === 'start' && /^[−\d]/.test(q.s)), rowOf = q => cy(q);
            extra.left = D.items.every(it => lt.some(q => q.s === it.name + '  ' + dpMinus(dpNum(it.a)))); extra.right = D.items.every(it => rt2.some(q => q.s === dpMinus(dpNum(it.b)) + '  ' + it.name));
            const ord = (arr, key) => { const byLab = arr.slice().sort((a, b) => rowOf(a) - rowOf(b)).map(q => q.s), byPt = D.items.slice().sort((a, b) => key(b) - key(a)).map(key2 => key2), ok = byLab.length === D.items.length; return { ok, byLab }; };
            const Lx = L.left.slice().sort((a, b) => a.y - b.y), Rx = L.right.slice().sort((a, b) => a.y - b.y); extra.order = Lx.every((q, i) => !i || q.y0 >= Lx[i - 1].y0 - 1e-9) && Rx.every((q, i) => !i || q.y0 >= Rx[i - 1].y0 - 1e-9);
            extra.far = +(Math.max(...L.left.concat(L.right).map(q => Math.abs(q.y - q.y0))) / (L.ts * 1.15)).toFixed(2); extra.cnt = L.cnt; }
          if (o.kind === 'dumbbell') { extra.names = dbItems(o, D).filter((_, i) => !(i % L.rk)).length; extra.rows = D.items.length; extra.rk = L.rk; extra.nzPt = +(L.nz * k).toFixed(2); }
          if (o.kind === 'ridge') { extra.names = D.groups.filter(g => names.includes(g.name)).length; extra.rows = D.groups.length; }
          if (o.kind === 'line') { const sv = drawDplot(o); extra.dash = (sv.match(/stroke-dasharray="[^"]*"/g) || []).map(s => s.slice(18, -1)); }
          return { case: ck, id, kind: o.kind, empty: D.empty || '', minPt: +Math.min(...T.map(q => q.pt)).toFixed(2), ov, cut, yt, xt, extra, mmArea: +(w / pxmm).toFixed(1), mmTot: +((w + ins.l + ins.r) / pxmm).toFixed(1) };
        }, [mm, tot, ck]);
        M[sk].push(r);
        if (SHOTS) { await ev(id => { fig.select([id]); fitSel(30); fig.select([]); }, r.id); await wait(200); const b = await ev(id => { const r = document.querySelector('#content g[data-id="' + id + '"]').getBoundingClientRect(); return { x: r.x - 6, y: r.y - 6, width: r.width + 12, height: r.height + 12 }; }, r.id); await page.screenshot({ path: path.join(t.OUT, 'p2-' + sk.replace(/[^a-z0-9]+/gi, '-') + '-' + ck + '.png'), clip: b }).catch(() => {}); }
      }
    }
    fs.writeFileSync(path.join(t.OUT, 'plots2.json'), JSON.stringify(M, null, 1));
    for (const [sk] of SIZES) await step(sk + ': every case drew; no text overlaps, none outside the outline, none under 5 pt', () => {
      const bad = M[sk].filter(r => r.empty || r.ov.length || r.cut.length || !(r.minPt >= 5 - .01)).map(r => ({ c: r.case, empty: r.empty, ov: r.ov.slice(0, 4), cut: r.cut.slice(0, 4), minPt: r.minPt }));
      return { pass: !bad.length && M[sk].length === keys.length, got: { bad, mm: M[sk].map(r => r.case + ' ' + r.mmArea + '/' + r.mmTot + ' mm ' + r.minPt + ' pt') } };
    });
    await step('every numeric axis: 2 to 8 tick labels at an even step of 1, 2, 2.5 or 5 × 10^k (the slope chart has none: its values are in its labels, only its two years stand under it)', () => {
      const v = s => parseFloat(s.replace(/,/g, '').replace('−', '-').replace('%', '')), bad = []; let axes = 0;
      const even = a => { if (a.length < 2 || a.length > 8) return false; const x = a.map(v), d = x.slice(1).map((q, i) => q - x[i]); if (!d.every(q => Math.abs(q - d[0]) <= Math.abs(d[0]) * 1e-6)) return false; const e = Math.abs(d[0]) / Math.pow(10, Math.floor(Math.log10(Math.abs(d[0])) + 1e-9)); return [1, 2, 2.5, 5].some(m => Math.abs(e - m) < 1e-6); };
      for (const [sk] of SIZES) for (const r of M[sk]) { if (r.kind === 'slope') { if (r.yt.length || r.xt.some(x => !['1990', '2020'].includes(x))) bad.push(sk + ' ' + r.case + ': a slope chart drew an axis ' + r.yt.concat(r.xt).join(' ')); continue; } for (const [nm, a] of [['y', r.yt], ['x', r.xt]]) { if (!a.length) continue; axes++; if (!even(a)) bad.push(sk + ' ' + r.case + ' ' + nm + ': ' + a.join(' ')); } }
      return { pass: !bad.length && axes >= 6 * 7, got: { axes, bad: bad.slice(0, 10) } };
    });
    await step('slope chart: every item named at both ends with its value, the labels in the order of their points (no leader crosses another), each within a few rows of its point; the key counts the directions', () => {
      const got = [], bad = [];
      for (const [sk] of SIZES) for (const r of M[sk].filter(x => x.kind === 'slope')) { const e = r.extra; got.push(sk + ' ' + r.case + ' far ' + e.far + ' rows'); if (!e.left || !e.right || !e.order || !(e.far <= 4)) bad.push({ sk, c: r.case, e }); }
      const cnt = M[SIZES[0][0]].find(x => x.case === 'slope').extra.cnt, want = [0, 0, 0]; R.slopeLong.items.forEach(q => want[q.b > q.a ? 0 : q.b < q.a ? 1 : 2]++);
      return { pass: !bad.length && cnt.join() === want.join(), got: { bad: bad.slice(0, 4), got: got.slice(0, 6), cnt, want } };
    });
    await step('dumbbell and ridgeline: every row named at every size (12 rows in a plot as tall as the Data workspace makes it), the names at the tick size or more', () => {
      const bad = [], got = [];
      for (const [sk] of SIZES) for (const r of M[sk].filter(x => x.kind === 'dumbbell' || x.kind === 'ridge')) { got.push(sk + ' ' + r.case + ' ' + r.extra.names + '/' + r.extra.rows); if (r.extra.names !== r.extra.rows) bad.push(sk + ' ' + r.case + ' ' + r.extra.names + '/' + r.extra.rows); }
      return { pass: !bad.length, got: { bad, got: got.slice(0, 8) } };
    });
    await step('a line plot of 9 lines: lines 7 to 9 dashed, each its own pattern, and the key shows the same dashes; 6 lines: none dashed', async () => {
      const d9 = M[SIZES[0][0]].find(x => x.case === 'line9').extra.dash, d6 = await ev(() => { const P = Object.assign({}, window.__P2.line9); P.table = P.table.split('\n').filter(l => !/line [789]$/.test(l)).join('\n'); fig.set({ version: 4, w: 1600, h: 1200, bg: '#ffffff', objects: [] }); const id = fig.add('dplot', Object.assign({ x: 800, y: 600, w: 400, h: 300 }, P)); return (drawDplot(scene.objects.find(x => x.id === id)).match(/stroke-dasharray/g) || []).length; });
      const u = [...new Set(d9)];
      return { pass: d9.length === 6 && u.length === 3 && d6 === 0, got: { d9, d6 } };
    });
    const geo = await ev(R => {
      const tsv = c => c.trim().replace(/,/g, '\t'); fig.set({ version: 4, w: 1600, h: 1200, bg: '#ffffff', objects: [] });
      const out = {}, P = { kind: 'dumbbell', table: window.__P2.dumbbell.table, colX: 'sex', colY: 'salary', colSubject: 'job', order: 'women\nmen' };
      for (const sb of ['', 'a', 'b', 'table']) out['db_' + (sb || 'diff')] = dbItems(Object.assign({}, P, { sortBy: sb }), pwData(P)).map(q => q.name);
      const ar = { kind: 'area', table: tsv(R.area.csv), colX: 'year', colY: 'sales', colGroup: 'region', w: 400, h: 300 }, A = arLayout(ar), Ap = arLayout(Object.assign({}, ar, { areaMode: 'pct' }));
      out.tot = A.tot; out.hi = A.hi; out.pctTop = A.D.xs.map((_, k) => A.G.reduce((s, g) => s + g.vals[k] / A.tot[k] * 100, 0)); out.pctHi = Ap.hi;
      const id = fig.add('dplot', Object.assign({ x: 800, y: 600 }, ar)), sv = drawDplot(scene.objects.find(x => x.id === id)); out.key = [...sv.matchAll(/<rect x="[^"]*" y="[^"]*" width="[^"]*" height="[^"]*" fill="[^"]*"\/><text[^>]*>([^<]*)</g)].map(m => m[1]);
      const tops = [...sv.matchAll(/<path data-area="([^"]*)" d="M([^"]*?)L/g)].map(m => m[1]); out.bands = tops;
      const one = rgData({ kind: 'ridge', table: 'g\tv\nA\t1\nA\t2\nA\t3.5\nB\t4', colX: 'g', colY: 'v' }); out.one = { groups: one.groups.map(g => [g.name, g.gx.length]), notes: one.notes };
      return out;
    }, R);
    await step('dumbbell rows sorted by the difference (largest rise at the top); by either value; or as in the table', () => {
      const it = R.dbWide.items, by = f => it.slice().sort((p, q) => f(q) - f(p)).map(q => q.name);
      const want = { db_diff: by(q => q.b - q.a), db_a: by(q => q.a), db_b: by(q => q.b), db_table: it.map(q => q.name) };
      return { pass: Object.keys(want).every(k => geo[k].join('|') === want[k].join('|')), got: { geo: [geo.db_diff, geo.db_a], want: [want.db_diff, want.db_a] } };
    });
    await step('stacked area: the stack\'s top is each year\'s total (the reference), the axis reaches it; in percent every year reaches 100; the key lists the top band first', () => {
      const ok = geo.tot.length === R.area.totals.length && geo.tot.every((v, i) => Math.abs(v - R.area.totals[i]) < 1e-9) && geo.hi >= Math.max(...R.area.totals) && geo.pctTop.every(v => Math.abs(v - 100) < 1e-9) && geo.pctHi === 100;
      return { pass: ok && geo.key.join('|') === R.area.cats.slice().reverse().join('|') && geo.bands.join('|') === R.area.cats.join('|'), got: { tot: geo.tot, key: geo.key, bands: geo.bands } };
    });
    await step('ridgeline: a group of one value draws no curve and the plot\'s notes say so', () => ({ pass: geo.one.groups.join() === 'A,96,B,0' && geo.one.notes.some(n => /no density for B/.test(n)), got: geo.one }));
    await step('exported: the SVG export of a figure holding the four kinds has each of them, their labels as text', async () => {
      const r = await ev(async P => { fig.set({ version: 4, w: 1600, h: 1200, bg: '#ffffff', exportSize: '', exportMm: 180, objects: [] }); let x = 250; for (const k of ['slope', 'dumbbell', 'area', 'ridge']) { fig.add('dplot', Object.assign({ x, y: 600, w: 260, h: 260 }, P[k])); x += 380; } await new Promise(r => setTimeout(r, 200)); const s = await svgString(); return { len: s.length, has: ['data-slope=', 'data-dumbbell=', 'data-area=', 'data-ridge='].map(a => s.includes(a)), text: ['Aldmark  ', 'Archivist', 'North', 'daf-16(mu86)'].map(a => s.includes(a)) }; }, await ev(() => window.__P2));
      return { pass: r.has.every(Boolean) && r.text.every(Boolean), got: r };
    });

    // ---------- 3. the Data workspace: offered when the table fits, placed live ----------
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });
    await go(FIG);
    await ev(() => SiliCoDrawTabs.show('workspace')); await until(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.open === 'function', null, 20000); await wait(600);
    const sug = {};
    for (const k of Object.keys(SETS)) { await ev(n => window.__sdtWorkspace.open(n), SETS[k]); await page.waitForSelector('.dw[data-set="' + SETS[k] + '"]', { timeout: 15000 }); await wait(700);
      sug[k] = await ev(() => { const X = window.__sdtWorkspace, W = X.W(), st = W.A.state, C = X.compute(W.set.T, st), SG = X.plotSuggest(st, C); return { best: SG.best.map(b => b.k), other: SG.other.map(b => b.k), why: SG.best.concat(SG.other).filter(b => ['slope', 'dumbbell', 'area', 'ridge'].includes(b.k)).map(b => b.k + ': ' + b.why) }; }); }
    await step('offered when the table fits: two values per named item (long: years → slope chart first; wide: women/men → dumbbell first); numbered items: both under Other kinds', () => {
      const s = sug.slopeLong, d = sug.dbWide, n = sug.pairsNum, i = (a, k) => a.indexOf(k);
      const ok = i(s.best, 'slope') >= 0 && i(s.best, 'dumbbell') > i(s.best, 'slope') && i(d.best, 'dumbbell') === 0 && i(d.best, 'slope') === 1 && !n.best.includes('slope') && n.other.includes('slope') && n.other.includes('dumbbell');
      return { pass: ok, got: { slopeLong: s, dbWide: d, pairsNum: n } };
    });
    await step('offered when the table fits: a series by category → stacked area right after the time course; 5 groups of 10+ values → ridgeline; 3 groups of 6 → ridgeline under Other kinds', () => {
      const a = sug.area, r = sug.ridge, m = sug.ridgeSmall;
      const ok = a.best.indexOf('area') === a.best.indexOf('line') + 1 && a.best.indexOf('line') >= 0 && r.best.includes('ridge') && !m.best.includes('ridge') && m.other.includes('ridge');
      return { pass: ok, got: { area: a, ridge: r, ridgeSmall: m } };
    });
    // the slope chart from the Plot panel
    const placedN = () => ev(() => (window.__sdtWorkspace.A().placed || []).length), objOf = i => ev(i => { const p = window.__sdtWorkspace.A().placed[i]; return p ? JSON.parse(JSON.stringify(fig.get().objects.find(x => x.id === p.element) || null)) : null; }, i);
    const linkOk = o => ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? SiliCoDrawTabs.links.state(o, 'workspace', 'data/' + o.dataSet) : 'gone'; }, o.id);
    await ev(n => window.__sdtWorkspace.open(n), SETS.slopeLong); await page.waitForSelector('.dw[data-set="' + SETS.slopeLong + '"]'); await wait(800);
    let slopeObj = null;
    await step('Data workspace: the slope chart chosen in the Plot panel and put in: the editor\'s kind slope, an item\'s two values as given, dataPlot and a link token recorded; its caption names both ends', async () => {
      await q('button[data-do="kind-slope"]').first().click(); await wait(700); const cap = await q('[data-caption="1"]').textContent();
      const n0 = await placedN(); await q('button[data-do="plot"]').click(); await until(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0); await wait(700);
      slopeObj = await objOf(n0); const T = slopeObj ? slopeObj.table.trim().split('\n').map(l => l.split('\t')) : [], it = R.slopeLong.items[0], rows = T.filter(r => r[0] === it.name);
      const st = await linkOk(slopeObj);
      return { pass: !!slopeObj && slopeObj.kind === 'slope' && slopeObj.colSubject === 'region' && slopeObj.colX === 'year' && rows.length === 2 && +rows[0][2] === it.a && +rows[1][2] === it.b && !!slopeObj.dataPlot && !!slopeObj.link && /Slope chart: .* at 1990 \(left\) and 2020 \(right\)/.test(cap) && /n = 12 regions/.test(cap) && st === 'ok', got: { kind: slopeObj && slopeObj.kind, rows, cap, link: st } };
    });
    await step('placed live: a region excluded in the workspace (Exclude…, a reason) leaves the placed slope chart too', async () => {
      const row = 1; await q('tr[data-row="' + row + '"] button[data-do="exclude"]').click(); await q('input[aria-label="Reason for the exclusion"]').waitFor();
      await q('input[aria-label="Reason for the exclusion"]').fill('made-up reason'); await q('input[aria-label="Reason for the exclusion"]').press('Enter');
      const gone = R.slopeLong.items[0].name, ok = await until(([id, nm]) => { const o = fig.get().objects.find(x => x.id === id); return !!o && !o.table.split('\n').some(l => l.startsWith(nm + '\t')); }, [slopeObj.id, gone], 12000);
      const o = await ev(id => fig.get().objects.find(x => x.id === id), slopeObj.id);
      const it = o ? await ev(o => pwData(o).items.map(q => q.name), o) : [];
      return { pass: ok && it.length === 11 && !it.includes(gone), got: { ok, items: it } };
    });
    // the ridgeline from the Plot panel, and its caption
    await ev(n => window.__sdtWorkspace.open(n), SETS.ridge); await page.waitForSelector('.dw[data-set="' + SETS.ridge + '"]'); await wait(800);
    await step('Data workspace: the ridgeline put in: the editor\'s kind ridge, the values along x, its caption states the bandwidth rule; no test on it', async () => {
      await q('button[data-do="kind-ridge"]').first().click(); await wait(700); const cap = await q('[data-caption="1"]').textContent();
      const n0 = await placedN(); await q('button[data-do="plot"]').click(); await until(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0); await wait(700);
      const o = await objOf(n0), D = o ? await ev(o => { const D = rgData(o); return D.groups.map(g => [g.name, g.n]); }, o) : null;
      return { pass: !!o && o.kind === 'ridge' && o.xlabel === 'lifespan' && o.ylabel === 'strain' && !o.test && D.length === 5 && /Scott’s rule, h = s × n\^\(−1\/5\)/.test(cap) && /n = 12–80 values per group/.test(cap), got: { o: o && [o.kind, o.xlabel, o.ylabel, o.test], D, cap } };
    });
    // the stacked area through My things' path (a poster's pane): the tab's provides.place
    await ev(n => window.__sdtWorkspace.open(n), SETS.area); await page.waitForSelector('.dw[data-set="' + SETS.area + '"]'); await wait(800);
    await step('placed through My things\' path (the tab\'s provides.place, as a poster\'s pane places it): a stacked area plot of the series, following the workspace', async () => {
      await q('button[data-do="kind-area"]').first().click(); await wait(700); const cap = await q('[data-caption="1"]').textContent();
      const n0 = await placedN();
      const r = await ev(async n => { const w = await SiliCoDrawTabs.use('workspace'); const L = await w.things(); const th = L.find(x => (x.group || x.id) === n && /area/i.test((x.what || '') + ' ' + (x.name || ''))) || L.find(x => (x.group || x.id) === n); if (!th) return { why: 'no thing', ids: L.map(x => x.id) }; const p = await w.place(th.id, {}); return { id: th.id, p }; }, SETS.area);
      await until(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0); await wait(500);
      const o = await objOf(n0);
      return { pass: !!o && o.kind === 'area' && o.colGroup === 'region' && !!o.dataPlot && !!o.link && /Stacked area: sales of each region over year, stacked from 0/.test(cap), got: { r, kind: o && o.kind, cap } };
    });
    await step('drawn through the editor\'s sceneSvg (the path Documents and Posters draw a figure with): the slope chart, the ridgeline and the stacked area are all in it', async () => {
      const r = await ev(() => { const s = SiliCoDrawTabs.editor.figures.sceneSvg(fig.get(), 640, 360); return ['data-slope=', 'data-ridge=', 'data-area='].map(a => s.includes(a)); });
      return { pass: r.every(Boolean), got: r };
    });
  }
};
