// Plot quality at journal widths (round plot, 2026-12-09). A step file for the checks' runner (shot.js), in the editor only (no tab opened):
//   rm -rf <scratch>/plotq; NOTAB=1 W=1366 H=900 ... box.sh plotq node tools/shot.js plotq .../release/tests/tabs/data/check-plotq.js
// All tables are made up. Every data plot kind is drawn as a NEW plot gets it (dpTextNew: 6 pt ticks, 7 pt titles) on a figure printed 85 mm wide (one column)
// and 180 mm wide (two columns), at six sizes: a new plot (its area about 34 mm wide) on each page, a plot filling the column (82 mm in all), a third, a half and the
// whole width of the two-column page (58, 88, 176 mm in all). Measured on the drawn figure, never by eye:
// - steps 1-6 (one per size): no two text labels overlap (their boxes, turned ones as turned quads, share more than 0.15 of the smaller size), no text reaches
//   outside the plot's own outline (plotInsets), the smallest text prints at 5 pt or more, and every kind drew (none fell back to its "no data" box)
// - step 7: every numeric axis has 2 to 8 tick labels at an even step of 1, 2, 2.5 or 5 × 10^k
// - step 8: the value axis ends on ticks (12 groups ranging over 2 to 14 were marked at 5 and 10 only)
// - step 9: names are kept: 12 group names all shown (turned 90°, at the tick size or more), 20 every other one; a heat map's 10 genes and 8 samples all named
//   at every size; every Likert statement in at most the lines its row holds
// - step 10: the series colors as drawn (fills, and lines after dpLn on a white page) stay apart for the common color-vision types: simulated with Machado,
//   Oliveira & Fernandes 2009 (protanopia, deuteranopia, tritanopia, severity 1) and compared by CIEDE2000; the numbers are in the result. Asserted: the first
//   two by 40 or more, all eight fills and the first six lines by 10 or more (the 7th line, a darkened yellow, is reported: it nears the orange for deuteranopia)
// - step 11: the Likert scale's neighbors stay apart under the same simulation, and the heat map's color maps keep their order of lightness under it
// Returns {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');

// ---- color vision: Machado et al. 2009 matrices (severity 1.0) on linear RGB, CIELAB (D65), CIEDE2000 ----
const MX = { protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]] };
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const rgb = h => { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const sim = (h, t) => { const l = rgb(h).map(lin); if (t === 'normal') return l; const m = MX[t]; return m.map(r => Math.min(1, Math.max(0, r[0] * l[0] + r[1] * l[1] + r[2] * l[2]))); };
const lab = l => { const X = (0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.95047, Y = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2], Z = (0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.08883, f = t => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116; return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
function de2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2, G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7))), a1p = (1 + G) * a1, a2p = (1 + G) * a2, C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const hh = (x, y) => { if (x === 0 && y === 0) return 0; const t = Math.atan2(y, x) / rad; return t < 0 ? t + 360 : t; }, h1 = hh(a1p, b1), h2 = hh(a2p, b2), dL = L2 - L1, dC = C2p - C1p;
  let dh = 0; if (C1p * C2p !== 0) { dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin(dh / 2 * rad), Lb = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2; let hb = h1 + h2; if (C1p * C2p !== 0) { if (Math.abs(h1 - h2) <= 180) hb /= 2; else hb = h1 + h2 < 360 ? (hb + 360) / 2 : (hb - 360) / 2; }
  const T = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad) + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.2 * Math.cos((4 * hb - 63) * rad), dth = 30 * Math.exp(-(((hb - 275) / 25) ** 2)), RC = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const SL = 1 + 0.015 * (Lb - 50) ** 2 / Math.sqrt(20 + (Lb - 50) ** 2), SC = 1 + 0.045 * Cbp, SH = 1 + 0.015 * Cbp * T, RT = -Math.sin(2 * dth * rad) * RC;
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
const dE = (x, y, t) => de2000(lab(sim(x, t)), lab(sim(y, t)));
const TYPES = ['normal', 'protan', 'deutan', 'tritan'];
const minPair = (cols, t) => { let m = Infinity, at = ''; for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) { const d = dE(cols[i], cols[j], t); if (d < m) { m = d; at = (i + 1) + '-' + (j + 1); } } return { m: +m.toFixed(1), at }; };
// self-check of the color math against published values: CIEDE2000 test pairs 1 and 17 of Sharma, Wu & Dalal 2005 (2.0425, 31.9030); the simulations keep gray gray
const SELF = [[de2000([50, 2.6772, -79.7751], [50, 0, -82.7485]), 2.0425], [de2000([50, 2.5, 0], [56, -27, -3]), 31.9030]];

module.exports = async (page, ctx, t) => {
  const S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); } };
  const keys = await page.evaluate(() => {
    const many = n => n.map((g, i) => [1, 2, 3, 4].map(k => g + '\t' + (3 + i * .7 + k * .4 + (k % 2 ? .3 : -.2)).toFixed(2)).join('\n')).join('\n');
    const G5 = ['Vehicle', 'Drug A 10 µM', 'Drug A 50 µM', 'Drug B 10 µM', 'Drug B 50 µM'], G8 = ['Wild type', 'daf-2', 'daf-16', 'daf-2; daf-16', 'eat-2', 'glp-1', 'isp-1', 'clk-1'];
    const G12 = G8.concat(['nuo-6', 'sma-2', 'rsks-1', 'aak-2']), L6 = ['N2', 'daf-2', 'daf-16', 'eat-2', 'glp-1', 'isp-1'];
    const xyLong = 'time\tsignal\tstrain\n' + ['Wild type', 'daf-2(e1370)', 'daf-16(mu86)'].flatMap((g, j) => [0, 2000, 4000, 6000, 8000, 10000, 12000].map((x, k) => x + '\t' + (10 + j * 3 + k * (1.5 + j * .2)).toFixed(2) + '\t' + g)).join('\n');
    const six = 'day\tv\tline\n' + L6.flatMap((g, j) => [0, 3, 6, 9, 12, 15].map((x, k) => x + '\t' + (100 - k * (6 + j * 1.5)).toFixed(1) + '\t' + g)).join('\n');
    const heatT = 'gene\t' + ['ctrl 1', 'ctrl 2', 'ctrl 3', 'drug 1', 'drug 2', 'drug 3', 'washout 1', 'washout 2'].join('\t') + '\n' + ['sod-3', 'hsp-16.2', 'gst-4', 'mtl-1', 'lipl-4', 'fat-7', 'acs-2', 'cpt-2', 'ins-7', 'daf-28'].map((g, i) => g + '\t' + Array.from({ length: 8 }, (_, k) => (Math.sin(i * 1.3 + k) * 2).toFixed(2)).join('\t')).join('\n');
    const lkT = 'statement\tanswer\tn\n' + ['The protocol was easy to follow', 'The training prepared me well', 'I would use this method again', 'Results were clear'].flatMap((s, i) => ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'].map((a, k) => s + '\t' + a + '\t' + (5 + ((i * 7 + k * 11) % 23)))).join('\n');
    const two = (a, b, f) => 'group\tvalue\n' + [['Control', a], ['Treated', b]].flatMap(([g, v]) => [0, 1, 2, 3].map(k => g + '\t' + f(v, k))).join('\n');
    window.__PQ = {
      dot2: { kind: 'dot', table: DP_EXAMPLE, colX: 'group', colY: 'value' },
      dot5: { kind: 'dot', table: 'group\tvalue\n' + many(G5), colX: 'group', colY: 'value' },
      bar5: { kind: 'bar', table: 'group\tvalue\n' + many(G5), colX: 'group', colY: 'value', test: 'anova', compare: 'control' },
      box8: { kind: 'box', table: 'group\tvalue\n' + many(G8), colX: 'group', colY: 'value' },
      bar8: { kind: 'bar', table: 'group\tvalue\n' + many(G8), colX: 'group', colY: 'value' },
      dot12: { kind: 'dot', table: 'group\tvalue\n' + many(G12), colX: 'group', colY: 'value' },
      bar20: { kind: 'bar', table: 'group\tvalue\n' + many(Array.from({ length: 20 }, (_, i) => 'Day ' + (i + 1))), colX: 'group', colY: 'value' },
      dotBig: { kind: 'dot', table: two(1250000, 2380000, (v, k) => v + k * 210000), colX: 'group', colY: 'value' },
      dotTiny: { kind: 'dot', table: two(2.1e-6, 4.4e-6, (v, k) => (v + k * 3e-7).toExponential(3)), colX: 'group', colY: 'value' },
      dotNeg: { kind: 'dot', table: two(-1.2, .9, (v, k) => (v + k * .35).toFixed(2)), colX: 'group', colY: 'value' },
      paired: { kind: 'paired', table: 'cond\tv\tsubj\nbefore\t1\ta\nafter\t2\ta\nbefore\t1.5\tb\nafter\t2.5\tb\nbefore\t1.2\tc\nafter\t2.2\tc', colX: 'cond', colY: 'v', colSubject: 'subj', test: 'paired' },
      scatter: { kind: 'scatter', table: DP_EXAMPLE_XY, colX: 'x', colY: 'y', colGroup: 'group' },
      scatterL: { kind: 'scatter', table: xyLong, colX: 'time', colY: 'signal', colGroup: 'strain' },
      lineL: { kind: 'line', table: xyLong, colX: 'time', colY: 'signal', colGroup: 'strain' },
      line6: { kind: 'line', table: six, colX: 'day', colY: 'v', colGroup: 'line' },
      line6e: { kind: 'line', endLabels: 'end', table: six, colX: 'day', colY: 'v', colGroup: 'line' },
      km: { kind: 'km', table: DP_EXAMPLE_KM, colX: 'day', colY: 'died', colGroup: 'group', kmTable: 'rows', test: 'logrank' },
      stack: { kind: 'stack', table: DP_EXAMPLE_STACK, colX: 'group', colY: 'n', colGroup: 'outcome' },
      stack5: { kind: 'stack', table: 'group\tscore\tn\n' + ['Control', 'Low dose', 'High dose'].flatMap((g, i) => ['none', 'mild', 'moderate', 'severe', 'lethal'].map((a, k) => g + '\t' + a + '\t' + (3 + (i * 5 + k * 7) % 11))).join('\n'), colX: 'group', colY: 'n', colGroup: 'score' },
      trace: { kind: 'trace', table: 'x\ty\n' + Array.from({ length: 80 }, (_, i) => (i * .25).toFixed(2) + '\t' + (Math.exp(-((i - 30) ** 2) / 10) * 1200 + Math.exp(-((i - 55) ** 2) / 6) * 800 + 20).toFixed(2)).join('\n'), colX: 'x', colY: 'y' },
      stick: { kind: 'stick', table: 'mz\ty\n100\t5\n120\t50\n150\t100\n200\t20\n233\t40\n301\t12', colX: 'mz', colY: 'y' },
      heat: { kind: 'heat', table: heatT, colX: 'gene' },
      calib: { kind: 'calib', table: 'c\ts\n0\t0.1\n1\t1.1\n2\t2.0\n3\t3.2\n4\t3.9\n5\t5.1', colX: 'c', colY: 's' },
      dose: { kind: 'dose', table: DR_EXAMPLE, colX: 'dose', colY: 'response' },
      likert: { kind: 'likert', table: lkT, colX: 'statement', colY: 'n', colGroup: 'answer', order: 'Strongly disagree\nDisagree\nNeutral\nAgree\nStrongly agree' },
      forest: { kind: 'forest', table: FP_EXAMPLE, colX: 'study', colY: 'estimate', colLo: 'lower', colHi: 'upper', yscale: 'log10' },
    };
    return Object.keys(window.__PQ);
  });
  const SIZES = [['85 mm, a new plot', 85, 0], ['85 mm, the column', 85, 82], ['180 mm, a new plot', 180, 0], ['180 mm, a third', 180, 58], ['180 mm, a half', 180, 88], ['180 mm, the width', 180, 176]];
  const SHOTS = fs.existsSync(path.join(t.OUT, 'plotq-shots'));   // (a file of that name in the output folder: a picture of every case, pq-<size>-<case>.png)
  const R = {};
  for (const [sk, mm, tot] of SIZES) {
    R[sk] = [];
    for (const ck of keys) {
      const r = await page.evaluate(async ([mm, tot, ck]) => {
        const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const P = window.__PQ[ck], Cn = document.querySelector('#content');
        fig.set({ version: 4, w: 1600, h: 1200, bg: '#ffffff', exportSize: '', exportMm: mm, objects: [] }); await frame();
        const tx = dpTextNew(scene, 1), pxmm = 1600 / mm; let w = Math.round(160 * tx.f), h = Math.round(120 * tx.f);
        const id = fig.add('dplot', Object.assign({ x: 800, y: 560, w, h, labelSize: tx.labelSize, tickSize: tx.tickSize, xlabel: 'x title', ylabel: 'y title (unit)' }, P));
        if (tot) { h = Math.round(Math.min(tot, 90) * pxmm * .5); for (let i = 0; i < 3; i++) { const o = scene.objects.find(x => x.id === id), I = plotInsets(o); w = Math.max(50, Math.round(tot * pxmm - I.l - I.r)); o.w = w; o.h = h; } }
        render(); await frame(); await frame();
        const o = scene.objects.find(x => x.id === id), g = Cn.querySelector('g[data-id="' + id + '"]'), ins = plotInsets(o), k = printK(), L = dpLayout(o), M0 = Cn.getCTM().inverse(), T = [];
        for (const e of g.querySelectorAll('text')) {
          if (e.closest('.hit')) continue; const s = e.textContent.trim(); if (!s) continue; let b; try { b = e.getBBox(); } catch (x) { continue; } if (!(b.width > 0)) continue;
          const m = M0.multiply(e.getCTM()), P4 = [[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
          const fsz = parseFloat(getComputedStyle(e).fontSize) * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
          T.push({ s, P: P4, pt: fsz * k, fs: fsz, rot: Math.abs(m.b) > 1e-3 });
        }
        const proj = (P, ax) => { const v = P.map(p => p[0] * ax[0] + p[1] * ax[1]); return [Math.min(...v), Math.max(...v)]; };
        const axes = P => [0, 1].map(i => { const dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; });
        const depth = (A, B) => { let d = Infinity; for (const ax of axes(A).concat(axes(B))) { const a = proj(A, ax), b = proj(B, ax), o2 = Math.min(a[1], b[1]) - Math.max(a[0], b[0]); if (o2 <= 0) return 0; d = Math.min(d, o2); } return d; };
        const ov = [];
        for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const d = depth(T[i].P, T[j].P); if (d > .15 * Math.min(T[i].fs, T[j].fs)) ov.push(T[i].s + ' / ' + T[j].s); }
        const fx0 = o.x - w / 2 - ins.l, fx1 = o.x + w / 2 + ins.r, fy0 = o.y - h / 2 - ins.t, fy1 = o.y + h / 2 + ins.b, cut = [];
        for (const q of T) { const xs = q.P.map(p => p[0]), ys = q.P.map(p => p[1]), by = Math.max(fx0 - Math.min(...xs), Math.max(...xs) - fx1, fy0 - Math.min(...ys), Math.max(...ys) - fy1); if (by > .2 * q.fs) cut.push(q.s); }
        // numeric tick labels: y = right-aligned left of the area, x = in the band just under it
        const isNum = s => /^[−-]?[\d,]*\.?\d+(e[−-]?\d+)?%?$/.test(s), cx = q => (Math.min(...q.P.map(p => p[0])) + Math.max(...q.P.map(p => p[0]))) / 2, cy = q => (Math.min(...q.P.map(p => p[1])) + Math.max(...q.P.map(p => p[1]))) / 2, right = q => Math.max(...q.P.map(p => p[0]));
        const num = T.filter(q => isNum(q.s) && !q.rot);
        const yt = num.filter(q => right(q) <= o.x - w / 2 + 1 && cy(q) <= o.y + h / 2 + q.fs * .6).sort((a, b) => cy(b) - cy(a)).map(q => q.s);
        const xt = num.filter(q => cy(q) > o.y + h / 2 + q.fs * .6 && cy(q) < o.y + h / 2 + 2 * q.fs && cx(q) >= o.x - w / 2 - 1).sort((a, b) => cx(a) - cx(b)).map(q => q.s);
        const drawnT = new Set(T.map(q => q.s)), shown = (L.names || []).filter((_, i) => L.rot !== 90 || !(i % (L.rk || 1))), namesShown = shown.filter(ln => ln.every(x => drawnT.has(x))).length;   // a wrapped name: each of its lines drawn
        return { case: ck, id, kind: o.kind, namesShown, namesAll: (L.names || []).length, cat: !!L.cat, empty: dpData(o).empty || '', log: o.yscale === 'log10' || o.kind === 'dose' || o.kind === 'forest', mmArea: +(w / pxmm).toFixed(1), mmTot: +((w + ins.l + ins.r) / pxmm).toFixed(1), minPt: +Math.min(...T.map(q => q.pt)).toFixed(2), ov, cut, yt, xt, names: T.map(q => q.s),
          L: { lo: L.lo, hi: L.hi, rot: L.rot || false, rk: L.rk || 1, nzPt: L.nz ? +(L.nz * k).toFixed(2) : null, tsPt: +(L.ts * k).toFixed(2), yt: L.yt ? L.yt.length : null, xt: L.xt ? L.xt.length : null, xturn: L.xturn || false,
            labs: L.labs || null, fit: L.rowH ? Math.max(1, Math.floor(L.rowH / (L.ls * 1.15) + .05)) : null } };
      }, [mm, tot, ck]);
      R[sk].push(r);
      if (SHOTS) { await page.evaluate(id => { fig.select([id]); fitSel(30); fig.select([]); }, r.id); await page.waitForTimeout(200); const b = await page.evaluate(id => { const r = document.querySelector('#content g[data-id="' + id + '"]').getBoundingClientRect(); return { x: r.x - 6, y: r.y - 6, width: r.width + 12, height: r.height + 12 }; }, r.id); await page.screenshot({ path: path.join(t.OUT, 'pq-' + sk.replace(/[^a-z0-9]+/gi, '-') + '-' + ck + '.png'), clip: b }).catch(() => {}); }
    }
  }
  fs.writeFileSync(path.join(t.OUT, 'plotq.json'), JSON.stringify(R, null, 1));

  for (const [sk] of SIZES) await step(sk + ': every kind drew; no text overlaps, none outside the outline, none under 5 pt', () => {
    const bad = R[sk].filter(r => r.empty || r.ov.length || r.cut.length || !(r.minPt >= 5 - .01)).map(r => ({ c: r.case, empty: r.empty, ov: r.ov.slice(0, 4), cut: r.cut.slice(0, 4), minPt: r.minPt }));
    return { pass: !bad.length && R[sk].length === keys.length, got: { cases: R[sk].length, bad, mm: R[sk].map(r => r.case + ' ' + r.mmArea + '/' + r.mmTot + ' mm ' + r.minPt + ' pt') } };
  });
  await step('every numeric axis: 2 to 8 tick labels at an even step of 1, 2, 2.5 or 5 × 10^k', () => {
    const v = s => parseFloat(s.replace(/,/g, '').replace('−', '-').replace('%', '')), bad = [];
    const even = (a, log) => { if (a.length < 2 || a.length > 8) return false; const x = a.map(v); if (log) return x.every((q, i) => !i || q > x[i - 1]); const d = x.slice(1).map((q, i) => q - x[i]); if (!d.every(q => Math.abs(q - d[0]) <= Math.abs(d[0]) * 1e-6)) return false; const e = Math.abs(d[0]) / Math.pow(10, Math.floor(Math.log10(Math.abs(d[0])) + 1e-9)); return [1, 2, 2.5, 5].some(m => Math.abs(e - m) < 1e-6); };
    let axes = 0; for (const [sk] of SIZES) for (const r of R[sk]) { if (r.kind === 'heat' || r.kind === 'likert') continue; for (const [nm, a] of [['y', r.yt], ['x', r.xt]]) { if (!a.length || nm === 'x' && r.cat) continue; axes++; if (!even(a, r.log && nm === 'x')) bad.push(sk + ' ' + r.case + ' ' + nm + ': ' + a.join(' ')); } }
    return { pass: !bad.length && axes > 100, got: { axes, bad: bad.slice(0, 12) } };
  });
  await step('the value axis ends on ticks: 12 groups over 2 to 14 marked 2, 4, … 14 (were 5 and 10 only)', () => {
    const got = SIZES.map(([sk]) => { const r = R[sk].find(x => x.case === 'dot12'); return { sk, lo: r.L.lo, hi: r.L.hi, yt: r.yt.join(' ') }; });
    return { pass: got.every(g => g.yt.split(' ')[0] === String(g.lo) && g.yt.split(' ').slice(-1)[0] === String(g.hi)), got };
  });
  await step('names kept: 12 groups all named (turned 90°, tick size or more), 20 every other one, the heat map\'s 10 genes and 8 samples, Likert statements in their rows', () => {
    const got = [], bad = [];
    for (const [sk] of SIZES) {
      const a = R[sk].find(x => x.case === 'dot12'), b = R[sk].find(x => x.case === 'bar20'), h = R[sk].find(x => x.case === 'heat'), l = R[sk].find(x => x.case === 'likert');
      const n12 = a.namesShown, n20 = b.namesShown;
      const genes = ['sod-3', 'hsp-16.2', 'gst-4', 'mtl-1', 'lipl-4', 'fat-7', 'acs-2', 'cpt-2', 'ins-7', 'daf-28'].filter(n => h.names.includes(n)).length, samples = ['ctrl 1', 'ctrl 2', 'ctrl 3', 'drug 1', 'drug 2', 'drug 3', 'washout 1', 'washout 2'].filter(n => h.names.includes(n)).length;
      const lines = l.L.labs ? Math.max(...l.L.labs.map(x => x.length)) : 0;
      got.push({ sk, n12, rot12: a.L.rot, nzPt: a.L.nzPt, n20, rk20: b.L.rk, genes, samples, turned: h.L.xturn, likertLines: lines, likertFit: l.L.fit });
      if (n12 !== 12 || a.namesAll !== 12 || b.namesAll !== 20 || (a.L.rot === 90 && !(a.L.nzPt >= a.L.tsPt - .01)) || n20 < 10 || genes !== 10 || samples !== 8 || lines > l.L.fit) bad.push(sk);
    }
    return { pass: !bad.length, got: { bad, got } };
  });
  const pal = await page.evaluate(() => {
    fig.set({ version: 4, w: 1600, h: 1200, bg: '#ffffff', exportSize: '', exportMm: 85, objects: [] });
    const o = Object.assign({}, DEF.dplot, { type: 'dplot', kind: 'line' }), G = Array.from({ length: 8 }, (_, i) => ({ name: 'g' + i })), fill = dpCols(o, G), line = fill.map(c => dpLn(o, c));
    const id = fig.add('dplot', Object.assign({ x: 800, y: 560 }, window.__PQ.line6)), drawn = [...document.querySelectorAll('#content g[data-id="' + id + '"] [stroke]')].map(e => e.getAttribute('stroke')).filter(c => /^#/.test(c));
    const maps = {}; for (const m of ['viridis', 'cividis', 'grayr']) maps[m] = Array.from({ length: 256 }, (_, k) => hxColor(m, k));
    return { fill, line, drawn: [...new Set(drawn)], lk: lkCols({ colors: '' }, ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree']), maps };
  });
  await step('series colors stay apart for protanopia, deuteranopia and tritanopia (Machado 2009, CIEDE2000): the first two by 40 or more, all eight fills and the first six lines by 10 or more', () => {
    const selfOk = SELF.every(([a, b]) => Math.abs(a - b) < 1e-3) && TYPES.slice(1).every(t2 => { const g = sim('#808080', t2), n = sim('#808080', 'normal'); return g.every((x, i) => Math.abs(x - n[i]) < .01); });
    const got = { self: SELF.map(([a]) => +a.toFixed(4)), palette: pal.fill, lines: pal.line, drawnLines: pal.drawn }; let pass = selfOk && pal.line.slice(0, 6).every(c => pal.drawn.includes(c));
    for (const [nm, cols] of [['fills', pal.fill], ['lines', pal.line]]) for (const tp of TYPES) { const m2 = minPair(cols.slice(0, 2), tp), m4 = minPair(cols.slice(0, 4), tp), m8 = minPair(cols, tp); got[nm + ' ' + tp] = { first2: m2.m, first4: m4.m, all8: m8.m + ' (' + m8.at + ')' }; const m6 = minPair(cols.slice(0, 6), tp); got[nm + ' ' + tp].first6 = m6.m; if (m2.m < 40 || (nm === 'fills' ? m8.m : m6.m) < 10) pass = false; }
    // (known, left as it is: the 7th line, the palette's yellow darkened by dpLn to be seen on white, comes near the orange for deuteranopia; reported, not asserted)
    return { pass, got };
  });
  await step('the Likert scale\'s neighbors stay apart (6 or more) and the heat map\'s color maps keep their order of lightness under each simulation', () => {
    const got = {}; let pass = pal.lk.length === 5;
    for (const tp of TYPES) { const d = pal.lk.slice(1).map((c, i) => +dE(pal.lk[i], c, tp).toFixed(1)); got['likert ' + tp] = d; if (Math.min(...d) < 6) pass = false; }
    for (const [m, cs] of Object.entries(pal.maps)) for (const tp of TYPES) { const L = cs.map(c => lab(sim(c, tp))[0]), up = L.every((x, i) => !i || x >= L[i - 1] - .5), down = L.every((x, i) => !i || x <= L[i - 1] + .5); got[m + ' ' + tp] = { L0: +L[0].toFixed(1), L255: +L[255].toFixed(1), ordered: up || down }; if (!(up || down)) pass = false; }
    return { pass, got };
  });
  const passed = S.filter(s => s.pass).length;
  return { pass: passed === S.length && !perr.length, passed, of: S.length, pageErrors: perr, steps: S };
};
