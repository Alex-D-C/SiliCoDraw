// The Data workspace's omics tables (round "omics", 2026-12-09). A step file for the checks' Playwright runner (shot.js), at the tester's screen size
// (W=1366 H=768), on a fresh figures folder and a fresh browser. Every table is made up: ref-omics.json holds the small ones (written into data/ here)
// and what NumPy / SciPy / statsmodels compute on them (make-ref-omics.py); the two 20,000-row tables are made here by a JavaScript copy of that
// script's integer generator, and their SHA-256 is checked against the reference before any number is compared. Real clicks where a person clicks.
// What each step proves:
// - differential expression results in DESeq2's shape (R's write.csv: an unnamed first column of Ensembl ids) are read as such at once: the header is
//   not taken for a title, the reading names the ids, the label column, the p, the adjusted p and the mean; no questions open; the volcano plot is
//   suggested first, the MA plot and the p-value histogram next
// - the volcano: Show results counts up / down = the reference (given padj); the placed plot is the editor's scatter with fixed class colors, the
//   line across at the least significant gene that passes, the 10 labels = the reference's ranking (genes with p = 0 first), each p = 0 drawn on a
//   dashed line 5% above the largest finite −log₁₀ p (= the reference) and said in the panel and the caption; the labels overlap no other label,
//   no drawn point and stay inside the plot area (measured on the drawn SVG with the browser's own text boxes); stricter cutoffs typed in the panel
//   (|log₂ FC| 1.5, p 0.01) = the reference and the placed plot follows; Benjamini–Hochberg from the raw p = scipy / statsmodels
// - the MA plot: x = log₁₀ baseMean (limma's AveExpr as given), the volcano's classes and labels, = the reference; placed and followed
// - the p-value histogram: 20 bins of 0.05 = numpy.histogram; Storey's π₀ = the reference; placed as the editor's new kind "hist" with the line at
//   n / 20; its shape flags stay quiet on a sound table
// - limma's, Seurat's, edgeR's and a proteomics tool's tables: each read as differential expression results with the right columns (p_val_adj as the
//   adjusted p, logCPM and AveExpr as log₂ means, probe ids, WormBase ids, UniProt accessions); none is taken for an expression matrix any more
// - a raw count matrix (Ensembl ids × 8 samples): read as an expression matrix of raw counts, drawn as log₂(count + 1); the 50 most variable rows =
//   the reference's; rows and columns clustered = SciPy's linkage and leaves_list (average, Euclidean on row z-scores; then complete linkage on the
//   correlation distance), both dendrograms drawn; a matrix of gene symbols under a column named X is read by its values
// - speed with 20,000 rows: the DESeq2-shaped table opens and settles within 8 s and every number = the reference; the volcano, MA plot and
//   histogram are placed within the budgets; a redraw of the 20,000-point volcano (with its labels) stays under 400 ms; selecting, nudging and
//   Undo in the figure each under 250 ms; the 20,000 × 12 count matrix opens within 8 s and its clustered heat map of the 50 most variable rows =
//   the reference
// - Replay of the volcano's log entry: the same; the data files never change; at phone width (320 and 390 px) nothing is wider than the screen
// Returns {pass, passed, of, failed, steps, numbers}.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], N = {}, ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-omics.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel, abs) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(abs || 1e-12, rel * Math.abs(b)));
  // ---- the JavaScript copy of make-ref-omics.py's generator (whole numbers only; the same bytes) ----
  const gen = seed => { let x = seed >>> 0; return { int: n => { x = (Math.imul(1664525, x) + 1013904223) >>> 0; return (x >>> 8) % n; } }; };
  const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', sym = i => { const k = (i * 7919) % 17576; return LET[Math.floor(k / 676)] + LET[Math.floor(k / 26) % 26] + LET[k % 26] + String(Math.floor(i / 17576) + 1); };
  const pad = (v, n) => String(v).padStart(n, '0'), dec = (v, d) => (v < 0 ? '-' : '') + String(Math.floor(Math.abs(v) / 10 ** d)) + (d ? '.' + pad(Math.abs(v) % 10 ** d, d) : '');
  const e3 = x => x.toExponential(3).replace(/e([+-])(\d)$/, 'e$10$2');
  const bh = ps => { const idx = []; ps.forEach((p, i) => { if (p !== null) idx.push(i); }); idx.sort((a, b) => ps[a] - ps[b] || a - b); const m = idx.length, out = new Map(); let run = 1; for (let r = m; r >= 1; r--) { const i = idx[r - 1], v = ps[i] * m / r; if (v < run) run = v; out.set(i, run); } return out; };
  function deTable(n, seed, blankHead, zeroP) {
    const g = gen(seed), rows = [], ps = [];
    for (let i = 0; i < n; i++) {
      const gid = 'ENSG' + pad(100000 + i * 7 + g.int(7), 11), r = g.int(1000);
      const kind = r < 60 ? 'up' : r < 120 ? 'down' : r >= 995 ? 'zero' : r >= 990 ? 'out' : 'null';
      if (kind === 'zero') { rows.push([gid, sym(i), '0', 'NA', 'NA', 'NA', null]); ps.push(null); continue; }
      const k = kind === 'null' || kind === 'out' ? g.int(5) : 1 + g.int(4), bm = (100 + g.int(900)) * 10 ** k;
      let lfc; if (kind === 'up') lfc = 800 + g.int(5200); else if (kind === 'down') lfc = -(800 + g.int(5200)); else { lfc = g.int(1601) - 800; if (g.int(10) === 0) lfc = g.int(4001) - 2000; }
      const se = 50 + g.int(950); let p, pt;
      if (kind === 'out') { p = null; pt = 'NA'; }
      else if (kind === 'up' || kind === 'down') { if (g.int(zeroP) === 0) { p = 0; pt = '0'; } else { const a = 1000 + g.int(9000), e = 2 + g.int(28); pt = String(Math.floor(a / 1000)) + '.' + pad(a % 1000, 3) + 'e-' + pad(e, 2); p = parseFloat(pt); } }
      else { const qq = 1 + g.int(10000); pt = qq === 10000 ? '1' : '0.' + pad(qq, 4); p = parseFloat(pt); }
      const filt = kind === 'null' && k === 0 && g.int(3) === 0;
      rows.push([gid, sym(i), dec(bm, 2), dec(lfc, 3), dec(se, 3), pt, filt ? 'filtered' : null]); ps.push(p === null || filt ? null : p);
    }
    const adj = bh(ps), out = [[blankHead ? '' : 'gene_id', 'gene_name', 'baseMean', 'log2FoldChange', 'lfcSE', 'pvalue', 'padj'].join(',')];
    rows.forEach((r, i) => { r[6] = adj.has(i) ? e3(adj.get(i)) : 'NA'; out.push(r.join(',')); });
    return out.join('\n') + '\n';
  }
  function countTable(n, ns, seed) {
    const g = gen(seed), half = Math.floor(ns / 2), out = [['gene_id'].concat(Array.from({ length: half }, (_, j) => 'ctrl_' + (j + 1)), Array.from({ length: ns - half }, (_, j) => 'trt_' + (j + 1))).join(',')];
    for (let i = 0; i < n; i++) {
      const gid = 'ENSG' + pad(200000 + i * 5 + g.int(5), 11), mu = [1, 10, 100, 1000][g.int(4)] * (1 + g.int(9)), r = g.int(100), f = r < 4 ? 4 : r < 8 ? -4 : 1, vals = [];
      for (let j = 0; j < ns; j++) { const m = j < half || f === 1 ? mu : f === 4 ? mu * 4 : Math.floor(mu / 4), sd = 1 + Math.floor(m / 5); vals.push(String(Math.max(0, m + g.int(2 * sd + 1) - sd))); }
      out.push([gid].concat(vals).join(','));
    }
    return out.join('\n') + '\n';
  }
  const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { deseq: 'made-up-deseq.csv', limma: 'made-up-limma.csv', seurat: 'made-up-seurat.csv', edger: 'made-up-edger.csv', prot: 'made-up-proteins.csv', counts: 'made-up-counts.csv', symbols: 'made-up-symbols.csv', big: 'made-up-deseq-20k.csv', bigcounts: 'made-up-counts-20k.csv' };
  const BIG = deTable(20000, 87002, false, 150), BIGC = countTable(20000, 12, 87004);
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), k === 'big' ? BIG : k === 'bigcounts' ? BIGC : R[k].csv);
  const fileBytes = {}; for (const k of Object.keys(SETS)) fileBytes[k] = fs.readFileSync(path.join(DATA, 'data', SETS[k]), 'utf8');
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => { const P = window.__perf = { long: [], ev: [] };
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) P.long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* none */ }
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) P.ev.push([e.name, e.startTime, e.duration]); }).observe({ type: 'event', buffered: true, durationThreshold: 16 }); } catch (e) { /* none */ } });
  const mark = () => ev(() => performance.now());
  const settled = (qt = 600, max = 30000) => ev(async ([qt, max]) => { const t0 = performance.now(); for (;;) { await new Promise(r => setTimeout(r, 100)); const L = window.__perf ? window.__perf.long : [], last = L.length ? L[L.length - 1] : null, end = last ? last[0] + last[1] : 0; if (performance.now() - Math.max(end, t0) > qt || performance.now() - t0 > max) return Math.round(Math.max(end, t0)); } }, [qt, max]);
  const evSince = (t0, names) => ev(([t0, names]) => { const L = (window.__perf ? window.__perf.ev : []).filter(x => x[1] >= t0 && names.includes(x[0])); return Math.round(Math.max(0, ...L.map(x => x[2]))); }, [t0, names]);
  const timed = (src, a) => ev(async ([src, a]) => { const f = new Function('a', 'return (' + src + ')(a)'); const t0 = performance.now(); await f(a); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return Math.round(performance.now() - t0); }, [src, a]);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 30000 }); await settle(500); };
  const placedN = () => ev(() => (window.__sdtWorkspace.A().placed || []).length);
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  const put = async kind => { const n0 = await placedN(); await q('button[data-do="plot-' + kind + '"]').click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 30000 }).catch(() => {}); await settle(400); return n0; };
  const follow = (i, fn) => page.waitForFunction(([i, src]) => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); return !!o && new Function('o', 'return (' + src + ')(o)')(o); }, [i, fn.toString()], { timeout: 10000 }).then(() => true).catch(() => false);
  const tsv = t => { const L = String(t || '').trim().split('\n').map(l => l.split('\t')); return { h: L[0], r: L.slice(1) }; };
  const clsCount = o => { const T = tsv(o.table), j = T.h.indexOf('class'), c = {}; for (const r of T.r) c[r[j]] = (c[r[j]] || 0) + 1; return c; };
  const labelsOf = o => { const T = tsv(o.table), j = T.h.indexOf('label'); return j < 0 ? [] : T.r.map(r => r[j]).filter(Boolean); };
  const heatOrder = o => ev(o => { const D = hxData(o); return D.empty ? null : { rows: D.rows.lab.map(String), cols: D.cols.lab.map(String), hr: D.cl && D.cl.rows ? D.cl.rows.Z.map(z => z[2]) : [], hc: D.cl && D.cl.cols ? D.cl.cols.Z.map(z => z[2]) : [] }; }, o);
  const svgOf = o => ev(o => drawDplot(o), o);
  const view = v => ev(v => { try { localStorage.setItem('fig.tab.workspace.view', v); } catch (e) { /* none */ } }, v);
  // the labels of a placed scatter measured on the drawn SVG: the browser's own text boxes against each other, against every drawn point (the circles of
  // dpCircles) and against the plot area
  const labelCheck = o => ev(o => {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), g = document.createElementNS(NS, 'g'); s.setAttribute('width', '4000'); s.setAttribute('height', '4000'); s.style.cssText = 'position:absolute;left:-9000px;top:0';
    g.setAttribute('transform', 'translate(2000,2000)'); g.innerHTML = drawDplot(o); s.appendChild(g); document.body.appendChild(s);
    const L = [...g.querySelectorAll('[data-dp-labels] text')].map(t => { const b = t.getBBox(); return { t: t.textContent, l: b.x + .3, r: b.x + b.width - .3, tp: b.y + .3, b: b.y + b.height - .3 }; });
    const P = []; for (const p of g.querySelectorAll('path')) { if (p.closest('[data-dp-labels]')) continue; const d = p.getAttribute('d') || '', re = /M(-?[\d.]+),(-?[\d.]+)a([\d.]+),/g; let m; while ((m = re.exec(d))) P.push([+m[1] + +m[3], +m[2], +m[3]]); }
    const W = +o.w, H = +o.h, x0 = -W / 2, y0 = -H / 2; let ll = 0, lp = 0, out = 0; const hitAt = [];
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.l < x0 - 1 || a.r > x0 + W + 1 || a.tp < y0 - 1 || a.b > y0 + H + 1) out++;
      for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (!(a.r <= b.l || a.l >= b.r || a.b <= b.tp || a.tp >= b.b)) ll++; }
      for (const [px, py, r] of P) { if (px > x0 + W + 2) continue; const cx = Math.max(a.l, Math.min(px, a.r)), cy = Math.max(a.tp, Math.min(py, a.b)); if ((px - cx) ** 2 + (py - cy) ** 2 < (r * .9) ** 2) { lp++; if (hitAt.length < 6) hitAt.push([a.t, Math.round(px - a.l), Math.round(py - a.tp), Math.round(a.r - a.l), Math.round(a.b - a.tp), r]); } } }
    s.remove(); return { labels: L.length, points: P.length, labelOverLabel: ll, labelOverPoint: lp, outside: out, names: L.map(x => x.t), hitAt };
  }, o);
  const narrow = async (what) => { for (const w of [320, 390]) { await page.setViewportSize({ width: w, height: 844 }); await settle(600);
    const X = await ev(() => { const sec = document.querySelector('.sdt[data-tab="workspace"]'), m = document.getElementById('hmMain'), se = document.scrollingElement, mr = m.getBoundingClientRect(), pr = parseFloat(getComputedStyle(m).paddingRight) || 0, wide = [];
      for (const e of sec.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (!r.width || r.right <= mr.right - pr + 9) continue; let inBox = false; for (let p = e.parentElement; p && p !== sec; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowX !== 'visible' && o.overflowX !== 'clip' || o.position === 'fixed') { inBox = true; break; } } if (!inBox && getComputedStyle(e).position !== 'fixed') wide.push(e.tagName + '.' + e.className + ' ' + Math.round(r.right)); }
      return { sw: [se.scrollWidth - se.clientWidth, m.scrollWidth - m.clientWidth, sec.scrollWidth - sec.clientWidth], wide: wide.slice(0, 6) }; });
    ok(what + ' at ' + w + ' px: nothing wider than the screen (document, Home’s main area, the tab)', X.sw.every(x => x <= 1) && !X.wide.length, X); }
    await page.setViewportSize({ width: 1366, height: 768 }); await settle(500); };
  const readText = () => q('[data-calm="reading"]').first().textContent().catch(() => '');
  try {
    ok('the 20,000-row tables made here by the JavaScript copy of the generator are byte for byte the reference’s (SHA-256)', sha(BIG) === R.big.sha256 && sha(BIGC) === R.bigcounts.sha256, { big: sha(BIG), ref: R.big.sha256, bigc: sha(BIGC), refc: R.bigcounts.sha256 });
    await view('calm');
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.deOf === 'function', null, { timeout: 15000 });

    // ---------- DESeq2's shape: the reading ----------
    const D = R.deseq;
    await open(SETS.deseq);
    { const t = await readText(), sug = await q('[data-pan="plot"]').textContent().catch(() => ''), tidy = await q('[data-tidy="first"]').count(), guide = await q('[data-guide-auto]').count();
      ok('DESeq2’s results as R writes them (an unnamed first column): read as differential expression results at once, not as a table under a title line: 400 genes, Ensembl gene ids in column 1, labels from gene_name, log2FoldChange, pvalue, padj, baseMean; no questions open',
        /^Differential expression results: 400 genes \(Ensembl gene ids in column 1, labels from gene_name\); log2FoldChange \(log₂ fold change\), pvalue \(p\), padj \(adjusted p\), baseMean \(mean expression\): a volcano plot, an MA plot and a p-value histogram\.$/.test(t) && tidy === 0 && guide === 0, { t, tidy, guide });
      ok('…the volcano plot suggested first, then the MA plot and the p-value histogram', /Suggested: volcano plot/.test(sug) && sug.indexOf('MA plot') > sug.indexOf('volcano plot') && sug.indexOf('p-value histogram') > sug.indexOf('MA plot'), sug.slice(0, 300)); }
    await q('[data-pan="vol"]').scrollIntoViewIfNeeded().catch(() => {});
    ok('the volcano panel shows its cutoffs, editable (|log₂ FC| 1, p 0.05, the given padj decides), the line across and the 6 genes with p = 0 said', (await q('input[data-vol="fcT"]').inputValue()) === '1' && (await q('input[data-vol="pT"]').inputValue()) === '0.05' && /padj \(adjusted, as given\)/.test(await q('select[aria-label="Which p decides"] option:checked').textContent()) && /^6 features have p = 0 in the file/.test(await q('[data-vol="zero"]').textContent().catch(() => '')), null);
    await q('[data-do="vol-show"]').click(); await settle(700);
    { const t = await q('[data-vol="counts"]').textContent().catch(() => ''), L = (await ev(() => window.__sdtWorkspace.A().log)).filter(e => e.kind === 'volcano');
      ok('Show results: ' + D.up + ' up and ' + D.down + ' down of ' + D.n + ' (the reference, given padj); logged once', t.startsWith(D.up + ' up and ' + D.down + ' down of ' + D.n + ' features') && L.length === 1, { t, n: L.length }); }
    await shot('omics-volcano');
    const iV = await put('volcano');
    { const o = await placedObj(iV), c = o && clsCount(o), labs = o ? labelsOf(o) : [], T = o ? tsv(o.table) : { r: [] }, zs = T.r.filter(r => near(+r[1], D.yzero, 1e-12)).length, RL = String(o && o.refLines || '').split('\n');
      ok('…placed: the editor’s scatter, the classes up / down / not significant = the reference, colored vermilion, blue and gray', !!o && o.kind === 'scatter' && c.up === D.up && c.down === D.down && c['not significant'] === D.ns && /up: #d55e00/.test(o.colors) && /down: #0072b2/.test(o.colors), { c, colors: o && o.colors });
      ok('…the 10 labels = the reference’s ranking (by padj; the genes with p = 0 first)', JSON.stringify(labs) === JSON.stringify(D.top), { labs, ref: D.top });
      ok('…the 6 genes with p = 0 drawn at ' + D.yzero.toFixed(4) + ' (5% above the largest finite −log₁₀ p, = the reference) on a dashed line labeled “p = 0”; the line across at the least significant gene that passes', zs === D.zero && RL.some(l => l.startsWith('y = ') && near(+l.slice(4, l.indexOf(':')), D.yzero, 1e-12) && /: p = 0$/.test(l)) && RL.some(l => l.startsWith('y = ') && near(+l.slice(4, l.indexOf(':')), D.line, 1e-12) && /adj\. p = 0\.05$/.test(l)), { zs, RL });
      const LC = o && await labelCheck(o); N.deseqLabels = LC;
      ok('…its labels overlap no other label and no drawn point, and stay inside the plot area (measured on the drawn SVG: ' + (LC && LC.labels) + ' labels, ' + (LC && LC.points) + ' points)', !!LC && LC.labels === 10 && !LC.labelOverLabel && !LC.labelOverPoint && !LC.outside, LC);
      const LS = o && await labelCheck(Object.assign({}, o, { w: 110, h: 85 })); N.deseqLabelsSmall = LS;
      ok('…and drawn small (110 × 85): still no label over another label, none outside the plot area' + (LS ? ', ' + LS.labelOverPoint + ' label–point contacts' : ''), !!LS && !LS.labelOverLabel && !LS.outside, LS);
      const cap = await q('[data-caption="volcano"]').textContent().catch(() => '');
      ok('…its caption counts every gene drawn (n = ' + D.n + '), the labels and the p = 0 line', cap.includes('(n = ' + D.n + ')') && /labeled: the 10 most significant/.test(cap) && /6 features with p = 0 .* drawn on the dashed line at the top/.test(cap), cap); }
    // stricter cutoffs
    { const f = q('input[data-vol="fcT"]'); await f.fill('1.5'); await f.press('Tab'); await settle(500); const g = q('input[data-vol="pT"]'); await g.fill('0.01'); await g.press('Tab'); await settle(700); }
    await q('[data-do="vol-show"]').click(); await settle(700);
    { const S = D.strict, t = await q('[data-vol="counts"]').textContent().catch(() => ''), fl = await follow(iV, o => o.refLines.indexOf('x = 1.5') >= 0);
      const o = await placedObj(iV), c = clsCount(o);
      ok('cutoffs typed in the panel (|log₂ FC| 1.5, p 0.01): ' + S.up + ' up, ' + S.down + ' down = the reference; the placed plot follows (classes, the lines at ±1.5)', t.startsWith(S.up + ' up and ' + S.down + ' down of ' + S.n) && fl && c.up === S.up && c.down === S.down, { t, c, fl }); }
    await q('select[aria-label="Which p decides"]').selectOption('bh'); await settle(700);
    { const B = D.bh, a = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, v = X.volOf(T, st), S = X.volStats(T, v, null); return { use: v.use, a: S.rows.map(r => r.a), rows: S.rows.map(r => r.row) }; });
      ok('Benjamini–Hochberg from pvalue: the rows read and every adjusted p = scipy.stats.false_discovery_control = statsmodels (1e-12)', !!a && a.use === 'bh' && JSON.stringify(a.rows) === JSON.stringify(B.rows) && a.a.every((v, i) => near(v, B.adj[i], 1e-12, 1e-300)), { n: a && a.a.length, ref: B.adj.length }); }
    // back to the given padj and the default cutoffs (Undo three times)
    for (let k = 0; k < 3; k++) { await q('button[data-do="undo"]').click().catch(() => {}); await settle(500); }
    ok('Undo takes the three changes back: the given padj, |log₂ FC| 1, p 0.05', await ev(() => { const v = window.__sdtWorkspace.A().state.vol || {}; return !v.use && !v.fcT && !v.pT; }), await ev(() => window.__sdtWorkspace.A().state.vol));
    // the MA plot
    await q('[data-vol-view="ma"]').click(); await settle(700);
    const iM = await put('ma');
    { const o = await placedObj(iM), c = o && clsCount(o), T = o ? tsv(o.table) : { r: [] }, xs = T.r.map(r => +r[0]), labs = o ? labelsOf(o) : [], cap = await q('[data-caption="ma"]').textContent().catch(() => '');
      ok('the MA plot placed: log₁₀ baseMean against the log₂ fold change, ' + D.ma.n + ' genes, up ' + D.ma.up + ' / down ' + D.ma.down + ', x from ' + D.ma.xmin.toFixed(4) + ' to ' + D.ma.xmax.toFixed(4) + ' = the reference; the same 10 labels; dashed lines at 0 and ±1', !!o && o.kind === 'scatter' && T.r.length === D.ma.n && c.up === D.ma.up && c.down === D.ma.down && near(Math.min(...xs), D.ma.xmin, 1e-12) && near(Math.max(...xs), D.ma.xmax, 1e-12) && labs.slice().sort().join() === D.top.slice().sort().join() && o.refLines === 'y = 0\ny = 1\ny = -1' && o.xlabel === 'log₁₀ baseMean (mean expression)', { n: T.r.length, c, x: [Math.min(...xs), Math.max(...xs)], labs, refLines: o && o.refLines });
      ok('…its caption says what x is and counts the genes', /^MA plot: each dot one feature \(n = 376\); log₁₀ of baseMean \(the mean expression\) against the log₂ fold change/.test(cap), cap);
      const LC = o && await labelCheck(o); N.maLabels = LC;
      ok('…its labels overlap no label and no point, inside the plot area', !!LC && LC.labels === 10 && !LC.labelOverLabel && !LC.labelOverPoint && !LC.outside, LC); }
    // the p-value histogram
    await q('[data-vol-view="phist"]').click(); await settle(700);
    { const t = await q('[data-ph="pi0"]').textContent().catch(() => ''), fl = await q('[data-warn^="ph-"]').count(), pi = 'π₀ ≈ ' + (+D.hist.pi0.toPrecision(4));
      ok('the p-value histogram view: Storey’s π₀ = the reference (' + D.hist.pi0.toFixed(4) + '); no shape flag on this sound table', t.includes(pi) && fl === 0, { t, fl, pi }); }
    const iP = await put('phist');
    { const o = await placedObj(iP), T = o ? tsv(o.table) : { r: [] }, cnt = T.r.map(r => +r[2]), s = o ? await svgOf(o) : '';
      ok('…placed as the editor’s new kind “hist”: 20 bins of 0.05 = numpy.histogram (the last holds p = 1), the dashed line at n / 20 = ' + (D.hist.n / 20), !!o && o.kind === 'hist' && o.colLo === 'p from' && o.colHi === 'p to' && JSON.stringify(cnt) === JSON.stringify(D.hist.counts) && o.refLines === 'y = ' + (D.hist.n / 20) + ': if none differed' && /data-hist="20"/.test(s) && /data-dp-refs="1"/.test(s), { cnt, ref: D.hist.counts, refLines: o && o.refLines }); }
    await q('[data-vol-view="volcano"]').click(); await settle(500);
    // Replay of the log (the volcano's two entries)
    { await view('all'); await open(SETS.deseq); await q('[data-do="replay"]').click(); await settle(900);
      const rows = await q('[data-replay] tbody tr').evaluateAll(t => t.map(r => [r.dataset.status, r.children[1].textContent]));
      ok('Replay of the log: every logged volcano result comes out the same', rows.length >= 2 && rows.every(r => r[0] === 'same'), rows); await view('calm'); }

    // ---------- other tools' tables ----------
    for (const [k, re] of [['limma', /^Differential expression results: 120 probes \(probe ids in ID\); logFC \(log₂ fold change\), P\.Value \(p\), adj\.P\.Val \(adjusted p\), AveExpr \(mean expression, log₂\)/],
      ['seurat', /^Differential expression results: 40 genes \(gene symbols in gene\); avg_log2FC \(log₂ fold change\), p_val \(p\), p_val_adj \(adjusted p\): a volcano plot and a p-value histogram\.$/],
      ['edger', /^Differential expression results: 30 genes \(WormBase gene ids in genes\); logFC \(log₂ fold change\), PValue \(p\), FDR \(adjusted p\), logCPM \(mean expression, log₂\)/],
      ['prot', /^Differential expression results: 30 proteins \(UniProt accessions in Protein, labels from Gene\); Log2 fold change \(log₂ fold change\), p-value \(p\), q-value \(adjusted p\)/]]) {
      await open(SETS[k]);
      const t = await readText(), mat = await ev(() => !!(window.__sdtWorkspace.A().state.mat || {}).on), guide = await q('[data-guide-auto]').count();
      ok(k + '’s table: read as differential expression results with the right columns; not an expression matrix; no questions open', re.test(t) && !mat && guide === 0, { t, mat, guide });
    }
    { await open(SETS.limma); await q('[data-do="vol-show"]').click(); await settle(600); const t = await q('[data-vol="counts"]').textContent().catch(() => ''), L = R.limma;
      await q('[data-vol-view="ma"]').click(); await settle(600); const iL = await put('ma'), o = await placedObj(iL), xs = o ? tsv(o.table).r.map(r => +r[0]) : [];
      ok('limma: ' + L.up + ' up and ' + L.down + ' down (adj.P.Val as given) = the reference; the MA plot’s x = AveExpr as given (a log₂ already: ' + L.ma.xmin + ' to ' + L.ma.xmax + ')', t.startsWith(L.up + ' up and ' + L.down + ' down of ' + L.n) && !!o && near(Math.min(...xs), L.ma.xmin, 1e-12) && near(Math.max(...xs), L.ma.xmax, 1e-12) && o.xlabel === 'AveExpr (log₂ mean expression)', { t, x: [Math.min(...xs), Math.max(...xs)], xl: o && o.xlabel }); }

    // ---------- a raw count matrix: the clustered heat map ----------
    const CN = R.counts;
    await open(SETS.counts);
    { const t = await readText(), m = await ev(() => window.__sdtWorkspace.A().state.mat || {});
      ok('a raw count matrix: an expression matrix of Ensembl gene ids, raw counts drawn as log₂(count + 1), the 50 most variable rows, z-scored, clustered', /^An expression matrix: 300 gene_id rows × 8 samples \([^)]*\); Ensembl gene ids in column 1; raw counts \(whole numbers\): drawn as log₂\(count \+ 1\); drawn as a heat map of the 50 most variable rows, each row z-scored, clustered\.$/.test(t) && m.log === 'on' && m.top === '50', { t, m }); }
    const iH = await put('heat');
    { const o = await placedObj(iH), O = o && await heatOrder(o), s = o ? await svgOf(o) : '', E = CN.avg_euclid, kept = CN.kept, rowsRef = E.rows.order.map(i => kept[i]), colsRef = E.cols.order.map(i => CN.samples[i]);
      const T = o ? tsv(o.table) : { r: [] }, keptGot = T.r.map(r => r[0]), v0 = T.r.length ? +T.r[0][1] : NaN, raw0 = +CN.csv.split('\n').find(l => l.startsWith(kept[0] + ',')).split(',')[1];
      ok('…placed: the 50 most variable rows (variance of log₂(count + 1), n − 1) = the reference’s, its cells log₂(count + 1)', JSON.stringify(keptGot) === JSON.stringify(kept) && near(v0, Math.log2(1 + raw0), 1e-11), { keptGot: keptGot.slice(0, 5), kept: kept.slice(0, 5), v0, raw0 });
      ok('…rows and columns in SciPy’s leaves_list order (average linkage, Euclidean distance on the row z-scores), every merge height = linkage’s (1e-9), both dendrograms drawn (50 and 8 leaves), the color bar says z-score of log₂(count + 1)', !!O && O.rows.join() === rowsRef.join() && O.cols.join() === colsRef.join() && O.hr.length === E.rows.heights.length && O.hr.every((h, i) => near(h, E.rows.heights[i], 1e-9)) && O.hc.every((h, i) => near(h, E.cols.heights[i], 1e-9)) && /data-heat-dendro="rows" data-leaves="50"/.test(s) && /data-heat-dendro="cols" data-leaves="8"/.test(s) && o.zlabel === 'z-score of log₂(count + 1)', { rows: O && O.rows.slice(0, 6), ref: rowsRef.slice(0, 6), cols: O && O.cols, colsRef, zl: o && o.zlabel }); }
    await q('select[aria-label="Linkage"]').selectOption('complete'); await settle(600); await q('select[aria-label="Distance"]').selectOption('corr'); await settle(800);
    { const E = CN.complete_corr, rowsRef = E.rows.order.map(i => CN.kept[i]), colsRef = E.cols.order.map(i => CN.samples[i]), okF = await follow(iH, (o => o.clLink === 'complete' && o.clDist === 'corr')), o = await placedObj(iH), O = o && await heatOrder(o);
      ok('complete linkage on the correlation distance (1 − r): the placed heat map follows; its order and merge heights = SciPy’s', okF && !!O && O.rows.join() === rowsRef.join() && O.cols.join() === colsRef.join() && O.hr.every((h, i) => near(h, E.rows.heights[i], 1e-9)), { okF, rows: O && O.rows.slice(0, 6), ref: rowsRef.slice(0, 6) }); }
    await shot('omics-heat');
    await open(SETS.symbols);
    { const t = await readText(), iS = await put('heat'), o = await placedObj(iS), O = o && await heatOrder(o), E = R.symbols.avg_euclid, names = R.symbols.csv.trim().split('\n').slice(1).map(l => l.split(',')[0]);
      ok('a matrix whose first column is named X but holds gene symbols: read by its values as an expression matrix (gene symbols, not raw counts), all 50… of 60 rows kept by variance; with 60 rows clustered it = SciPy when all are drawn', /^An expression matrix: 60 X rows × 10 samples \([^)]*\); gene symbols in column 1; drawn as/.test(t) && !/raw counts/.test(t) && !!O, { t });
      await q('select[aria-label="Rows drawn"]').selectOption('').catch(async () => { await q('select[aria-label="Rows drawn"]').selectOption({ index: 0 }).catch(() => {}); }); await settle(800);
      const o2 = await placedObj(iS), O2 = o2 && await heatOrder(o2);
      ok('…every row drawn: rows and columns = SciPy’s leaves_list (average, Euclidean on z-scores)', !!O2 && O2.rows.join() === E.rows.order.map(i => names[i]).join() && O2.cols.join() === E.cols.order.map(i => 'S' + (i + 1)).join(), { rows: O2 && O2.rows.slice(0, 6), ref: E.rows.order.slice(0, 6).map(i => names[i]) }); }

    // ---------- speed: 20,000 rows ----------
    const B = R.big;
    { const t0 = await mark(); await ev(n => window.__sdtWorkspace.open(n), SETS.big); await page.waitForSelector('.dw[data-set="' + SETS.big + '"]', { timeout: 60000 }); const t1 = await mark(); const end = await settled(800);
      N.bigOpen = Math.round(t1 - t0); N.bigOpenSettled = Math.round(end - t0); const t = await readText();
      ok('the 20,000-gene table opens within 8 s, settled (' + N.bigOpenSettled + ' ms), read as differential expression results', end - t0 < 8000 && /^Differential expression results: 20,000 genes \(Ensembl gene ids in gene_id, labels from gene_name\)/.test(t), { open: N.bigOpen, settled: N.bigOpenSettled, t }); }
    { let t0 = await mark(); await q('[data-do="vol-show"]').click(); await page.waitForSelector('.sdt[data-tab="workspace"] [data-vol="counts"]', { timeout: 30000 }); await settled(500); N.bigShow = Math.round((await mark()) - t0);
      const t = await q('[data-vol="counts"]').textContent().catch(() => '');
      ok('…Show results within 3 s (' + N.bigShow + ' ms): ' + B.up + ' up and ' + B.down + ' down of ' + B.n + ' = the reference', N.bigShow < 3000 && t.startsWith(B.up.toLocaleString('en-US') + ' up and ' + B.down.toLocaleString('en-US') + ' down of ' + B.n.toLocaleString('en-US')), { t, ms: N.bigShow }); }
    let bigV;
    { const t0 = await mark(); bigV = await put('volcano'); await settled(500); N.bigPutVolcano = Math.round((await mark()) - t0);
      const o = await placedObj(bigV), c = o && clsCount(o), labs = o ? labelsOf(o) : [], RL = String(o && o.refLines || '').split('\n');
      ok('…the 20,000-point volcano placed within 6 s (' + N.bigPutVolcano + ' ms): classes, the 10 labels, the line across and the p = 0 line (' + B.zero + ' genes) = the reference', N.bigPutVolcano < 6000 && !!o && c.up === B.up && c.down === B.down && JSON.stringify(labs) === JSON.stringify(B.top) && RL.some(l => near(+l.slice(4, l.indexOf(':')), B.line, 1e-12) && /adj/.test(l)) && RL.some(l => near(+l.slice(4, l.indexOf(':')), B.yzero, 1e-12) && /p = 0$/.test(l)), { ms: N.bigPutVolcano, c, labs, ref: B.top, RL });
      const T1 = await ev(o => { const t0 = performance.now(); drawDplot(o); const t1 = performance.now(); drawDplot(o); const t2 = performance.now(); const o2 = Object.assign({}, o, { w: o.w + 1 }); drawDplot(o2); const t3 = performance.now(); return [Math.round(t1 - t0), Math.round(t2 - t1), Math.round(t3 - t2)]; }, o);
      N.bigDraw = T1; const LC = await labelCheck(o); N.bigLabels = LC;
      ok('…drawing it (20,000 points and the labels) takes under 400 ms: first ' + T1[0] + ' ms, again ' + T1[1] + ' ms, resized ' + T1[2] + ' ms', Math.max(...T1) < 400, T1);
      ok('…its 10 labels overlap no other label and stay inside the plot area among 20,000 points (' + LC.labelOverPoint + ' label–point contacts)', LC.labels === 10 && !LC.labelOverLabel && !LC.outside, LC); }
    { await q('[data-vol-view="ma"]').click(); await settled(500); let t0 = await mark(); const iBM = await put('ma'); await settled(500); N.bigPutMA = Math.round((await mark()) - t0);
      await q('[data-vol-view="phist"]').click(); await settled(500); const tp = await q('[data-ph="pi0"]').textContent().catch(() => ''); t0 = await mark(); const iBP = await put('phist'); await settled(500); N.bigPutHist = Math.round((await mark()) - t0);
      const om = await placedObj(iBM), op = await placedObj(iBP), cm = om && clsCount(om), cnt = op ? tsv(op.table).r.map(r => +r[2]) : [];
      ok('…the MA plot (' + N.bigPutMA + ' ms) and the p-value histogram (' + N.bigPutHist + ' ms) placed within 6 s each; their numbers = the reference (MA up / down, the 20 bins, π₀)', N.bigPutMA < 6000 && N.bigPutHist < 6000 && !!om && cm.up === B.ma.up && cm.down === B.ma.down && tsv(om.table).r.length === B.ma.n && JSON.stringify(cnt) === JSON.stringify(B.hist.counts) && tp.includes('π₀ ≈ ' + (+B.hist.pi0.toPrecision(4))), { cm, n: om && tsv(om.table).r.length, cnt, tp }); }
    { await ev(() => fig.home(false)); await settled(800);
      const id = await ev(() => { const L = fig.get().objects.filter(o => o.type === 'dplot' && o.kind === 'scatter'); let best = null, n = 0; for (const o of L) { const k = String(o.table || '').length; if (k > n) { n = k; best = o.id; } } return best; });
      const a = await timed('() => { fig.select([' + JSON.stringify(id) + ']); }'); await page.locator('#stage').focus().catch(() => {}); const Dn = [], xAt = () => ev(i => { const o = fig.get().objects.find(x => x.id === i); return o ? o.x : NaN; }, id), x0 = await xAt();
      for (let i = 0; i < 3; i++) { const t0 = await mark(); await page.keyboard.press('ArrowRight'); await settle(200); Dn.push(await evSince(t0, ['keydown'])); }
      const x1 = await xAt(), c = await timed('() => { undo(); }');
      N.bigSelect = a; N.bigMoved = x1 - x0; N.bigNudge = Dn; N.bigUndo = c;
      ok('in the figure, the 20,000-point volcano: select ' + a + ' ms, nudges ' + Dn.join(' / ') + ' ms (input to paint; 0 = under the browser’s 16 ms event-timing floor), Undo ' + c + ' ms: each under 250 ms, and the nudges moved it', !!id && Math.max(a, c, ...Dn) < 250 && x1 > x0, { id, a, Dn, c, moved: x1 - x0 }); }
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {}); await settle(800);
    { const t0 = await mark(); await ev(n => window.__sdtWorkspace.open(n), SETS.bigcounts); await page.waitForSelector('.dw[data-set="' + SETS.bigcounts + '"]', { timeout: 60000 }); const end = await settled(800); N.bigCountsOpen = Math.round(end - t0);
      const t1 = await mark(), iB = await put('heat'); await settled(500); N.bigPutHeat = Math.round((await mark()) - t1);
      const o = await placedObj(iB), O = o && await heatOrder(o), K = R.bigcounts.kept, E = R.bigcounts.avg_euclid, keptGot = o ? tsv(o.table).r.map(r => r[0]) : [];
      ok('the 20,000 × 12 count matrix opens within 8 s (' + N.bigCountsOpen + ' ms); its heat map placed within 6 s (' + N.bigPutHeat + ' ms): the 50 most variable rows and SciPy’s clustered order', N.bigCountsOpen < 8000 && N.bigPutHeat < 6000 && JSON.stringify(keptGot) === JSON.stringify(K) && !!O && O.rows.join() === E.rows.order.map(i => K[i]).join() && O.cols.join() === E.cols.order.map(i => 'ctrl_1,ctrl_2,ctrl_3,ctrl_4,ctrl_5,ctrl_6,trt_1,trt_2,trt_3,trt_4,trt_5,trt_6'.split(',')[i]).join(), { open: N.bigCountsOpen, put: N.bigPutHeat, kept: keptGot.slice(0, 4), ref: K.slice(0, 4), rows: O && O.rows.slice(0, 4) }); }

    // ---------- the files, the screen ----------
    { const same = Object.keys(SETS).every(k => fs.readFileSync(path.join(DATA, 'data', SETS[k]), 'utf8') === fileBytes[k]); ok('the data files never change', same, null); }
    await open(SETS.deseq); await narrow('the omics panels');
  } catch (e) { steps.push({ name: 'the check ran to its end', pass: false, got: String(e && e.stack || e).slice(0, 900) }); }
  const passed = steps.filter(s => s.pass).length;
  return { pass: passed === steps.length, passed, of: steps.length, failed: steps.filter(s => !s.pass), steps: steps.map(s => (s.pass ? 'ok   ' : 'FAIL ') + s.name), numbers: N };
};
