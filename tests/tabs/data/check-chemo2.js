// The Data workspace's analytical chemistry, part 3 (item 78; 2026-12-07). A step file for the checks' Playwright runner (shot.js), at the tester's
// screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up: ref-chemo2.json holds them (written into data/
// here) and what NumPy / SciPy compute on them (make-ref-chemo2.py). Real clicks where a person would click.
// What each step proves:
// - a matrix of compounds × named samples: Draw as a heat map, then Cluster rows and columns: the editor's heat map placed in the open figure orders
//   its rows and columns as SciPy's leaves_list and draws both dendrograms; Linkage complete and correlation distance, then Euclidean with each row
//   z-scored: the placed plot follows each choice and its order = SciPy; Ward is offered only with Euclidean distances; the merges are listed; the
//   row with a missing cell is said to be left out; the caption says how it was clustered; Undo takes the z-scores back
// - a test's score against the diagnosis: the AUC's 95% interval by DeLong = the reference (every pair); logged; in the caption; a table whose
//   classes separate perfectly says its interval of SE 0 means nothing
// - a volcano table: cutoff lines drawn (at ±1 and, for Benjamini–Hochberg, across at the least significant feature that passes = the reference),
//   the 10 most significant labeled (= the reference's ranking); 5 labels, no lines, and unadjusted p (the line at −log₁₀ 0.05): the placed plot follows
// - PCA: "label the points" puts the samples' names on the placed score plot (10 labels); unticked, they go
// - PLS-DA: offered under More analyses for two classes and many variables, not for a matrix without classes; the reading names the samples, the
//   classes, the scaling and the components; the warning that a separation in the scores is not evidence is always there; a setup step (Undo,
//   Redo); Show results: cross-validated accuracy and the permutation test = NumPy and the seeded shuffles; logged once; 1 component = the
//   reference; the placed score plot (the editor's scatter, = NumPy's scores) and VIP bars (= NumPy); on pure noise: the fitted R²Y is high, the
//   cross-validated accuracy is near chance and the permutation test says the separation may be noise
// - a QC series: Westgard's rules are off until ticked; then each rule's runs = the definitions in Python, the rejecting rules named, logged
// - Replay of every log: the same; the data files never change; at phone width (320 and 390 px) nothing is wider than the screen
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-chemo2.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel, abs) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(abs || 1e-12, rel * Math.abs(b)));
  const f4 = v => { v = +v; return !isFinite(v) ? '' : Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(3) : String(+v.toPrecision(4)); };   // (the page's number format, dpNum)
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { hclust: 'made-up-compounds.csv', roc: 'made-up-risk.csv', rocPerfect: 'made-up-perfect.csv', volcano: 'made-up-volcano2.csv', pcalab: 'made-up-oil-names.csv', pls: 'made-up-oils.csv', noise: 'made-up-noise.csv', qc: 'made-up-qc2.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  page.setDefaultTimeout(10000);
  const view = v => ev(v => { try { localStorage.setItem('fig.tab.workspace.view', v); } catch (e) { /* none */ } }, v);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const placedN = () => ev(() => (window.__sdtWorkspace.A().placed || []).length);
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  const put = async kind => { const n0 = await placedN(); await q('button[data-do="plot-' + kind + '"]').click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 8000 }).catch(() => {}); await settle(400); return n0; };
  const follow = (i, key, val) => page.waitForFunction(([i, key, val]) => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); return !!o && String(o[key] == null ? '' : o[key]) === val; }, [i, key, val], { timeout: 8000 }).catch(() => {});
  const svgOf = o => ev(o => drawDplot(o), o);
  const heatOrder = o => ev(o => { const D = hxData(o); return D.empty ? null : { rows: D.rows.lab.map(String), cols: D.cols.lab.map(String), gap: D.gap }; }, o);
  const tsv = t => { const L = String(t || '').trim().split('\n').map(l => l.split('\t')); return { h: L[0], r: L.slice(1) }; };
  const lastLog = async kind => (await ev(() => window.__sdtWorkspace.A().log)).filter(e => !kind || e.kind === kind).pop();
  const fileBytes = {}; for (const k of Object.keys(SETS)) fileBytes[k] = fs.readFileSync(path.join(DATA, 'data', SETS[k]), 'utf8');
  const narrow = async (what) => { for (const w of [320, 390]) { await page.setViewportSize({ width: w, height: 844 }); await settle(600);
    const X = await ev(() => { const sec = document.querySelector('.sdt[data-tab="workspace"]'), m = document.getElementById('hmMain'), se = document.scrollingElement, mr = m.getBoundingClientRect(), pr = parseFloat(getComputedStyle(m).paddingRight) || 0, wide = [];
      for (const e of sec.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (!r.width || r.right <= mr.right - pr + 9) continue; let inBox = false; for (let p = e.parentElement; p && p !== sec; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowX !== 'visible' && o.overflowX !== 'clip' || o.position === 'fixed') { inBox = true; break; } } if (!inBox && getComputedStyle(e).position !== 'fixed') wide.push(e.tagName + '.' + e.className + ' ' + Math.round(r.right)); }
      return { sw: [se.scrollWidth - se.clientWidth, m.scrollWidth - m.clientWidth, sec.scrollWidth - sec.clientWidth], wide: wide.slice(0, 6) }; });
    ok(what + ' at ' + w + ' px: nothing wider than the screen (document, Home’s main area, the tab)', X.sw.every(x => x <= 1) && !X.wide.length, X); }
    await page.setViewportSize({ width: 1366, height: 768 }); await settle(500); };
  try {
    await view('all');
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.plsFit === 'function', null, { timeout: 15000 });

    // ---------- the clustered heat map ----------
    const HC = R.hclust.cases;
    await open(SETS.hclust);
    ok('a matrix of compounds × named samples: no PLS-DA offered (no classes); Draw as a heat map is', (await q('[data-do="pls-on"]').count()) === 0 && (await q('[data-do="mat-on"]').count()) === 1, null);
    await q('[data-do="mat-on"]').click(); await settle(700);
    await q('select[aria-label="Cluster"]').selectOption('both'); await settle(800);
    ok('Cluster rows and columns: linkage and distance offered (Ward with Euclidean distances), the note that clustering makes a tree even of random numbers, the merges of the rows (16) and the columns (9) listed, the row with a missing cell said to be left out',
      (await q('select[aria-label="Linkage"] option[value="ward"]').count()) === 1 && /even of random numbers/.test(await q('[data-mat="clust-note"]').textContent().catch(() => '')) && (await q('[data-mat="merges-rows"] tbody tr').count()) === 16 && (await q('[data-mat="merges-columns"] tbody tr').count()) === 9 && /1 row with a missing cell left out/.test(await q('[data-pan="mat"]').textContent()), null);
    await q('[data-relplot="heat"]').scrollIntoViewIfNeeded(); await shot('chemo2-heat');
    const iH = await put('heat');
    { const o = await placedObj(iH), O = o && await heatOrder(o), s = o ? await svgOf(o) : '', E = HC['avg-euclid'];
      ok('the heat map placed: the editor’s heat kind, rows and columns clustered (average linkage, Euclidean); its rows and columns in SciPy’s leaves_list order; both dendrograms drawn (17 and 10 leaves)', !!o && o.kind === 'heat' && o.clust === 'both' && o.clLink === 'average' && o.clDist === 'euclid' && !!O && O.rows.join() === E.rows.names.join() && O.cols.join() === E.cols.names.join() && O.gap === 1 && /data-heat-dendro="rows" data-leaves="17"/.test(s) && /data-heat-dendro="cols" data-leaves="10"/.test(s), { o: o && [o.kind, o.clust, o.clLink, o.clDist], O }); }
    { const cap = await q('[data-caption="heat"]').textContent().catch(() => '');
      ok('…its caption says how: average linkage on Euclidean distances, as SciPy’s linkage, and that the order of the leaves is one of many', /Rows and columns ordered by hierarchical clustering: average linkage \(UPGMA/.test(cap) && /Euclidean distances, as SciPy’s linkage/.test(cap) && /one of many equally valid ones/.test(cap), cap); }
    await q('select[aria-label="Linkage"]').selectOption('complete'); await settle(500);
    await q('select[aria-label="Distance"]').selectOption('corr'); await settle(700);
    await follow(iH, 'clDist', 'corr');
    { const o = await placedObj(iH), O = await heatOrder(o), E = HC['complete-corr'];
      ok('complete linkage on correlation distances: Ward is no longer offered; the placed plot follows, its order = SciPy', (await q('select[aria-label="Linkage"] option[value="ward"]').count()) === 0 && o.clLink === 'complete' && o.clDist === 'corr' && O.rows.join() === E.rows.names.join() && O.cols.join() === E.cols.names.join(), { o: [o.clLink, o.clDist], O }); }
    await q('select[aria-label="Distance"]').selectOption('euclid'); await settle(600);
    await q('input[data-mat="zrow"]').check(); await settle(800);
    await follow(iH, 'zrow', 'true');
    { const o = await placedObj(iH), O = await heatOrder(o), E = HC['complete-euclid-z'], D = await ev(o => { const D = hxData(o); return [D.dlo, D.dhi]; }, o);
      ok('…Euclidean, each row z-scored: the placed plot follows (its color scale the z-scores, labeled so), its order = SciPy on the z-scores', o.zrow === true && o.zlabel === 'z-score' && O.rows.join() === E.rows.names.join() && O.cols.join() === E.cols.names.join() && near(D[0], E.zmin, 1e-12) && near(D[1], E.zmax, 1e-12), { O, D }); }
    await q('button[data-do="undo"]').click(); await settle(600);
    await follow(iH, 'zrow', 'false');
    { const o = await placedObj(iH), O = await heatOrder(o); ok('…Undo: rows no longer z-scored, the placed plot back to complete, Euclidean on the values', o.zrow === false && o.clLink === 'complete' && o.clDist === 'euclid', { o: [o.zrow, o.clLink, o.clDist], O }); }
    await narrow('the matrix panel, clustered');

    // ---------- the AUC's interval ----------
    await open(SETS.roc);
    await q('[data-do="roc-on"]').click(); await settle(600); await q('[data-do="roc-show"]').click(); await settle(800);
    { const X = await ev(() => { const W = window.__sdtWorkspace, T = W.W().set.T, ro = W.rocOf(T, W.A().state); return W.rocStats(T, ro, null).roc.ci; }), E = R.roc.delong, t = await q('[data-roc="ci"]').textContent().catch(() => '');
      ok('a score against the diagnosis: the AUC’s 95% interval = DeLong by the reference’s direct formula (AUC, SE, ends), said as “' + f4(E.lo) + ' to ' + f4(E.hi) + '”', !!X && ['auc', 'se', 'lo', 'hi'].every(k => near(X[k], E[k], 1e-10, 1e-15)) && t.startsWith('95% confidence interval of the AUC: ' + f4(E.lo) + ' to ' + f4(E.hi) + ' (DeLong’s method; SE ' + f4(E.se) + ')'), { X, t }); }
    { const e = await lastLog('roc'), cap = await q('[data-caption="roc"]').textContent().catch(() => '');
      ok('…logged with the interval, and the caption says it', !!e && e.body.includes('; AUC 95% CI ' + f4(R.roc.delong.lo) + ' to ' + f4(R.roc.delong.hi) + ' (DeLong)') && cap.includes('95% CI ' + f4(R.roc.delong.lo) + ' to ' + f4(R.roc.delong.hi) + ', DeLong'), [e && e.body, cap]); }
    await open(SETS.rocPerfect);
    await q('[data-do="roc-on"]').click(); await settle(600); await q('[data-do="roc-show"]').click(); await settle(700);
    ok('classes that separate perfectly: AUC 1, the interval “1 to 1” flagged as saying nothing (SE 0)', /^95% confidence interval of the AUC: 1 to 1 .*DeLong’s variance is 0/.test(await q('[data-roc="ci"]').textContent().catch(() => '')) && (await q('[data-roc="ci"].dw-flag').count()) === 1, null);

    // ---------- the volcano's lines and labels ----------
    await open(SETS.volcano);
    await q('[data-do="vol-on"]').click(); await settle(600); await q('[data-do="vol-show"]').click(); await settle(700);
    ok('a volcano table: the panel says where the lines go (±1; across at the least significant feature that passes, p = ' + f4(R.volcano.pmaxBH) + ')', (await q('[data-vol="line"]').textContent().catch(() => '')) === 'Cutoff lines: dashed lines down at log₂ FC = ±1; the dashed line across at the least significant feature that passes the adjusted cutoff (p = ' + f4(R.volcano.pmaxBH) + ').', await q('[data-vol="line"]').textContent().catch(() => ''));
    const iV = await put('volcano');
    { const o = await placedObj(iV), T = tsv(o && o.table), s = o ? await svgOf(o) : '', L = String(o && o.refLines || '').split('\n'), labs = T.r.map(r => r[3]).filter(Boolean);
      ok('placed: the editor’s scatter with three dashed lines (x = ±1, y = −log₁₀ of that p = the reference) and the 10 most significant features labeled (= the reference’s ranking)', !!o && o.kind === 'scatter' && L.length === 3 && L[0] === 'x = -1' && L[1] === 'x = 1' && /^y = [-\d.e]+: adj\. p = 0\.05$/.test(L[2]) && near(+L[2].slice(4, L[2].indexOf(':')), R.volcano.lineBH, 1e-12) && o.colLabel === 'label' && labs.length === 10 && R.volcano.top10.every(n => labs.includes(n)) && /data-dp-refs="3"/.test(s) && /data-dp-labels="10"/.test(s), { L, labs, k: o && o.kind }); }
    await q('[data-relplot="volcano"]').scrollIntoViewIfNeeded(); await shot('chemo2-volcano');
    { const f = q('input[data-vol="labN"]'); await f.fill('5'); await f.press('Tab'); await settle(700); }
    await page.waitForFunction(i => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); return o && (o.table.match(/\tfeat_\d+(\n|$)/g) || []).length === 5; }, iV, { timeout: 8000 }).catch(() => {});
    { const o = await placedObj(iV), labs = tsv(o.table).r.map(r => r[3]).filter(Boolean); ok('…Label the top 5: the placed plot follows (the first 5 of the ranking)', labs.length === 5 && R.volcano.top10.slice(0, 5).every(n => labs.includes(n)), labs); }
    await q('input[data-vol="lines"]').uncheck(); await settle(700); await follow(iV, 'refLines', '');
    ok('…cutoff lines unticked: the placed plot has none', (await placedObj(iV)).refLines === '' && !/data-dp-refs/.test(await svgOf(await placedObj(iV))), null);
    await q('input[data-vol="lines"]').check(); await settle(600);
    await q('select[aria-label="Which p decides"]').selectOption('raw'); await settle(700);
    await page.waitForFunction(i => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); return o && /: p = 0\.05$/.test(o.refLines || ''); }, iV, { timeout: 8000 }).catch(() => {});
    { const o = await placedObj(iV), L = String(o.refLines).split('\n'); ok('…unadjusted p: the line across at −log₁₀ 0.05 (= the reference), labeled “p = 0.05”', L.length === 3 && near(+L[2].slice(4, L[2].indexOf(':')), R.volcano.lineRaw, 1e-12) && / p = 0\.05$/.test(L[2]), L); }

    // ---------- labels on the PCA scores ----------
    await open(SETS.pcalab);
    await q('[data-do="pca-on"]').click(); await settle(700);
    await q('input[data-pca="labels"]').check(); await settle(600);
    const iP = await put('pcascore');
    { const o = await placedObj(iP), T = tsv(o && o.table), s = o ? await svgOf(o) : '';
      ok('PCA, label the points: the placed score plot names each of its 10 samples', !!o && o.colLabel === 'sample' && T.h[3] === 'sample' && T.r.map(r => r[3]).join() === R.pcalab.names.join() && /data-dp-labels="10"/.test(s), { h: T.h, c: o && o.colLabel }); }
    await q('input[data-pca="labels"]').uncheck(); await settle(600); await follow(iP, 'colLabel', '');
    ok('…unticked: the labels go from the placed plot', (await placedObj(iP)).colLabel === '' && !/data-dp-labels/.test(await svgOf(await placedObj(iP))), null);

    // ---------- PLS-DA ----------
    const plsNow = () => ev(() => { const W = window.__sdtWorkspace, st = W.A().state, T = W.W().set.T, pl = W.plsOf(T, st); if (!pl) return null; const r = W.plsRun(T, pl, null); return r.why ? { why: r.why } : { k: r.k, folds: r.folds, T: r.F.T, vip: r.F.vip, r2y: r.F.r2y, cv: r.CV, P: W.plsPermOf(r, pl), names: r.D.names, left: r.D.left }; });
    await open(SETS.pls);
    ok('oils of two kinds and 12 measured variables: More analyses offers “PLS-DA (two classes)…”; no panel before it is asked for', (await q('[data-ask="chem"] [data-do="pls-on"]').textContent().catch(() => '')) === 'PLS-DA (two classes)…' && (await q('[data-pan="pls"]').count()) === 0, null);
    await q('[data-do="pls-on"]').click(); await settle(800);
    { const rd = (await q('[data-pls-read]').textContent().catch(() => '')) || '', w = (await q('[data-warn="pls-overfit"]').textContent().catch(() => '')) || '';
      ok('…asked for: one sentence names the samples, the classes, the scaling and the components; the warning that a separation in the scores is not evidence by itself; the sample with a missing value named; a jump bar entry',
        rd === 'PLS-DA: 39 samples (the rows, named in sample) × 12 variables; the classes in authenticity: adulterated (19) against authentic (20); each variable centered and scaled to unit variance (autoscaling: divided by its SD, n − 1); 2 components.' && w.startsWith('A separation of the two classes in the PLS-DA scores is not evidence by itself') && /oil_06/.test(await q('[data-warn="pls-left"]').textContent().catch(() => '')) && (await q('.dw-jump [data-jump="pls"]').count()) === 1, { rd, w }); }
    await q('button[data-do="undo"]').click(); await settle(500);
    { const off = (await q('[data-pan="pls"]').count()) === 0; await q('button[data-do="redo"]').click(); await settle(700); ok('…a setup step: Undo takes the panel away, Redo brings it back', off && (await q('[data-pan="pls"]').count()) === 1, null); }
    await q('[data-do="pls-show"]').click(); await settle(1200);
    { const X = await plsNow(), E = R.pls, cv = await q('[data-pls="cv"]').textContent().catch(() => ''), pm = await q('[data-pls="perm"]').textContent().catch(() => '');
      const same = !!X && !X.why && X.k === 2 && X.folds === 5 && E.T.every((r, i) => r.every((v, j) => near(X.T[i][j], v, 1e-8, 1e-10))) && E.vip.every((v, j) => near(X.vip[j], v, 1e-8, 1e-12)) && E.cv.pred.every((v, i) => near(X.cv.pred[i], v, 1e-8, 1e-10)) && ['acc', 'bal', 'q2'].every(k => near(X.cv[k], E.cv[k], 1e-9)) && X.P.ge === E.perm.ge && near(X.P.p, E.perm.p, 1e-12) && X.names.join() === E.samples.join();
      ok('Show results: scores, VIP, cross-validated predictions and accuracy, Q², the permutation test = NumPy and the seeded shuffles; the panel says the accuracy (' + f4(100 * E.cv.acc) + '%) and p = ' + f4(E.perm.p), same && cv.startsWith('Cross-validated accuracy ' + f4(100 * E.cv.acc) + '% (balanced ' + f4(100 * E.cv.bal) + '%; 5-fold, stratified)') && pm === 'Permutation test: ' + E.perm.ge + ' of 200 shuffles of the classes reached a cross-validated accuracy of ' + f4(100 * E.cv.acc) + '% or more: p = ' + f4(E.perm.p) + '.', { cv, pm, X: X && { k: X.k, acc: X.cv && X.cv.acc, ge: X.P && X.P.ge } }); }
    { const e = await lastLog('plsda'); ok('…logged once: the classes, the cross-validated accuracy, Q² and the permutation test', !!e && e.body.startsWith('PLS-DA: authenticity (adulterated against authentic), 39 samples × 12 variables, 2 components, centered, scaled to unit variance (autoscaling); cross-validated (5-fold, stratified, interleaved): accuracy ' + f4(100 * R.pls.cv.acc) + '%') && e.body.includes('; permutation test (200 shuffles) p = ' + f4(R.pls.perm.p)) && (await ev(() => window.__sdtWorkspace.A().log.filter(x => x.kind === 'plsda').length)) === 1, e && e.body); }
    await q('[data-relplot="plsscore"]').scrollIntoViewIfNeeded(); await shot('chemo2-pls');
    const iS = await put('plsscore'), iVip = await put('plsvip');
    { const o = await placedObj(iS), T = tsv(o && o.table), oV = await placedObj(iVip), TV = tsv(oV && oV.table), E = R.pls, cap = await q('[data-caption="plsscore"]').textContent().catch(() => '');
      ok('placed: the score plot is the editor’s scatter (39 points = NumPy’s t1, t2, colored by authenticity), the VIP plot its bars (12 = NumPy’s VIP); the caption says the scores separate even when the classes do not differ',
        !!o && o.kind === 'scatter' && o.fit === false && o.colGroup === 'authenticity' && T.r.length === 39 && T.r.every((r, i) => near(+r[0], E.T[i][0], 1e-8, 1e-10) && near(+r[1], E.T[i][1], 1e-8, 1e-10)) && !!oV && oV.kind === 'bar' && TV.r.length === 12 && TV.r.every((r, j) => r[0] === E.vars[j] && near(+r[1], E.vip[j], 1e-8, 1e-12)) && /the classes separate here even when they do not differ/.test(cap), { kind: o && o.kind, n: T.r.length, cap }); }
    await q('select[aria-label="Components"]').selectOption('1'); await settle(1000);
    { const X = await plsNow(), E = R.pls.k1; await follow(iS, 'kind', 'dot'); const o = await placedObj(iS);
      ok('1 component: = the reference (scores, cross-validated accuracy, permutation p); the placed score plot becomes the editor’s dot plot of t1 by class', X.k === 1 && E.T.every((r, i) => near(X.T[i][0], r[0], 1e-8, 1e-10)) && near(X.cv.acc, E.cv.acc, 1e-9) && near(X.P.p, E.perm.p, 1e-12) && o.kind === 'dot' && o.colY === 't1', { k: X.k, kind: o.kind }); }
    await q('select[aria-label="Components"]').selectOption('2'); await settle(900);
    await narrow('the PLS-DA panel');
    await open(SETS.noise);
    await q('[data-do="pls-on"]').click(); await settle(700); await q('[data-do="pls-show"]').click(); await settle(1500);
    { const X = await plsNow(), E = R.noise, pm = await q('[data-pls="perm"]').textContent().catch(() => '');
      ok('pure noise (24 samples × 150 random variables): the fitted R²Y is ' + f4(E.r2y) + ' (the scores separate), the cross-validated accuracy ' + f4(100 * E.cv.acc) + '% and the permutation p = ' + f4(E.perm.p) + ' (= the reference); the panel says the separation may be noise',
        !!X && near(X.r2y, E.r2y, 1e-9) && near(X.cv.acc, E.cv.acc, 1e-9) && X.P.ge === E.perm.ge && /may be noise/.test(pm) && (await q('[data-pls="perm"].dw-flag').count()) === 1, { pm, X: X && [X.r2y, X.cv && X.cv.acc] }); }

    // ---------- Westgard's rules ----------
    await open(SETS.qc);
    await q('[data-do="cch-on"]').click(); await settle(600); await q('[data-do="cch-show"]').click(); await settle(700);
    ok('a QC series: Westgard’s rules are off until asked for (no table of rules)', !(await q('input[data-cch="wg"]').isChecked()) && (await q('[data-cch-wg]').count()) === 0, null);
    await q('input[data-cch="wg"]').check(); await settle(700); await q('[data-do="cch-show"]').click(); await settle(800);
    { const X = await ev(() => { const W = window.__sdtWorkspace, T = W.W().set.T, c = W.cchOf(T, W.A().state); return W.cchFull(W.cchSeries(T, c, null).v, c).wg; }), E = R.qc.westgard, rows = await q('[data-cch-wg] tbody tr').evaluateAll(t => t.map(r => [r.dataset.wg, r.children[2].textContent]));
      const names = { r12s: '1-2s', r13s: '1-3s', r22s: '2-2s', rR4s: 'R-4s', r41s: '4-1s', r10x: '10x' };
      ok('…ticked: each rule’s runs = their definitions in Python (1-2s ' + E.r12s.length + ', 1-3s ' + E.r13s.length + ', 2-2s ' + E.r22s.length + ', R-4s ' + E.rR4s.length + ', 4-1s ' + E.r41s.length + ', 10x ' + E.r10x.length + '), in the table; the rejecting rules named',
        !!X && Object.keys(E).every(k => X[k].map(i => i + 1).join() === E[k].join()) && rows.length === 6 && rows.every(([nm, t]) => { const k = Object.keys(names).find(k => names[k] === nm); return t === E[k].length + ': ' + E[k].slice(0, 8).join(', ') + (E[k].length > 8 ? ', …' : ''); }) && (await q('[data-warn="cch-wg"]').textContent()) === 'Rejected by 1-3s, 2-2s, R-4s, 4-1s, 10x: look at those runs before reporting their results.', { X, rows }); }
    { const e = await lastLog('qc'); ok('…logged with the rules (and the chart without them logged before)', !!e && e.body.includes('; Westgard: 1-3s ' + R.qc.westgard.r13s.length + ', 2-2s ' + R.qc.westgard.r22s.length + ', R-4s ' + R.qc.westgard.rR4s.length + ', 4-1s ' + R.qc.westgard.r41s.length + ', 10x ' + R.qc.westgard.r10x.length) && (await ev(() => window.__sdtWorkspace.A().log.filter(x => x.kind === 'qc').length)) === 2, e && e.body); }
    await shot('chemo2-qc');

    // ---------- replay, and the files ----------
    for (const k of ['roc', 'pls', 'noise', 'qc', 'volcano']) {
      await open(SETS[k]); await q('[data-do="replay"]').click(); await settle(k === 'pls' || k === 'noise' ? 2500 : 900);
      const rows = await q('[data-replay] tbody tr').evaluateAll(t => t.map(r => [r.dataset.status, r.children[1].textContent]));
      ok('Replay of the ' + k + ' log: every logged result comes out the same', rows.length >= 1 && rows.every(r => r[0] === 'same'), rows);
    }
    ok('the data files never change', Object.keys(SETS).every(k => fs.readFileSync(path.join(DATA, 'data', SETS[k]), 'utf8') === fileBytes[k]), null);
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 30, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
