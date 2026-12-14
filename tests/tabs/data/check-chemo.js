// The Data workspace's chemometrics and classifier analyses (item 78, part 2; 2026-12-07). A step file for the checks' Playwright runner (shot.js),
// at the tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up: ref-chemo.json holds them
// (written into data/ here) and what NumPy / SciPy / statsmodels compute on them (make-ref-chemo.py). Real clicks where a person would click.
// What each step proves:
// - food samples as rows (six measured variables, three origins, one sample with a missing value): "More analyses" offers PCA (and no ROC curve
//   or volcano plot); PCA is a setup step (Undo, Redo); its reading names the samples, the variables and the scaling (autoscaling by default for
//   variables of different units); Show results lists the explained variance, logged once; eigenvalues, shares, scores and loadings = NumPy for
//   autoscaling, centering only and Pareto scaling; the sample left out is named
// - the score plot placed in the open figure is the editor's scatter (no fitted line), colored by origin, its 29 points = NumPy's scores with the
//   sign rule, its axes say the percent explained; it follows a change of scaling (the points and the axis labels) and Undo; the loading plot and
//   the explained variance are the editor's bars with the values of NumPy
// - spectra as columns (wavenumber, 12 samples): PCA reads the samples as the columns, centered only; = NumPy; the loading plot is a line over the
//   wavenumber (reversed axis, two components)
// - a test's score against the true class, and a predicted class: "ROC curve and confusion matrix…"; AUC = SciPy (Mann–Whitney U / n₁n₀) and the
//   trapezoid on NumPy's ROC points; Youden's J; both confusion matrices counted as NumPy; the placed ROC curve (the editor's trace: every point,
//   the chance line) and confusion matrix (the editor's heat map); a typed threshold and "positive when low" recounted here; the placed matrix follows
// - three classes, no score: the confusion matrix only, = NumPy
// - a QC series in the guided view: offered there ("This table may also be read as"), the chart in place of the result; mean, SD, limits and the
//   runs beyond = NumPy; a baseline of 10 recounted here; the placed chart is the editor's trace (the values and five limit lines)
// - a volcano table (log2 fold change, p): Benjamini–Hochberg p = statsmodels, 12 up and 6 down; the placed plot is the editor's scatter in three
//   classes; a p cutoff of 0.01 recounted here, and the placed plot follows
// - Replay of the log: every logged result comes out the same; the data files never change
// - at phone width (320 and 390 px) the PCA panel makes nothing wider than the screen
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-chemo.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel, abs) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(abs || 1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { pca: 'made-up-food.csv', pcaspec: 'made-up-spectra.csv', roc: 'made-up-roc.csv', multi: 'made-up-beans.csv', qc: 'made-up-qc.csv', volcano: 'made-up-volcano.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  page.setDefaultTimeout(10000);
  const view = v => ev(v => { try { localStorage.setItem('fig.tab.workspace.view', v); } catch (e) { /* none */ } }, v);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const placedN = () => ev(() => (window.__sdtWorkspace.A().placed || []).length);
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  const put = async kind => { const n0 = await placedN(); await q('button[data-do="plot-' + kind + '"]').click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 8000 }).catch(() => {}); await settle(400); return n0; };
  const follow = (i, key, val, mode) => page.waitForFunction(([i, key, val, mode]) => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); if (!o) return false; const v = String(o[key] == null ? '' : o[key]);
    return mode === 'has' ? v.indexOf(val) >= 0 : mode === 'up' ? (v.match(/\tup(\n|$)/g) || []).length === +val : v === val; }, [i, key, val, mode || ''], { timeout: 8000 }).catch(() => {});   // (no eval: the page's policy refuses it)
  const tsv = t => { const L = String(t || '').trim().split('\n').map(l => l.split('\t')); return { h: L[0], r: L.slice(1) }; };
  const pcaNow = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, pa = X.pcaOf(T, st); if (!pa) return null; const r = X.pcaRun(T, pa, null); return { pa: { samples: pa.samples, scale: pa.scale, color: pa.color, vars: pa.vars }, F: r.F, left: r.D.left, names: r.D.names }; });
  const pcaSame = (F, E, tol) => !!F && !F.why && F.k === E.k && E.eig.every((v, i) => near(F.eig[i], v, 1e-9)) && E.share.every((v, i) => near(F.share[i], v, 1e-9)) && E.sep.every(j => E.scores.every((r, i) => near(F.scores[i][j], r[j], tol, 1e-9)) && E.loadings.every((r, i) => near(F.loadings[i][j], r[j], tol, 1e-9)));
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
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.pcaFit === 'function', null, { timeout: 15000 });

    // ---------- PCA: samples as rows ----------
    await open(SETS.pca);
    ok('food samples as rows: More analyses offers PCA, and no ROC curve or volcano plot; no PCA panel before it is asked for', (await q('[data-ask="chem"] [data-do="pca-on"]').count()) === 1 && (await q('[data-ask="chem"] [data-do="roc-on"]').count()) === 0 && (await q('[data-ask="chem"] [data-do="vol-on"]').count()) === 0 && (await q('[data-pan="pca"]').count()) === 0, null);
    await q('[data-do="pca-on"]').click(); await settle(700);
    { const rd = (await q('[data-pca-read]').textContent().catch(() => '')) || '';
      ok('…asked for: one sentence names the samples, the variables and the scaling (autoscaling: the variables are in different units); a jump bar entry', rd === 'PCA: 29 samples (the rows, named in sample) × 6 variables (columns of numbers); each variable centered and scaled to unit variance (autoscaling: divided by its SD, n − 1).' && (await q('.dw-jump [data-jump="pca"]').count()) === 1, rd); }
    ok('…the sample with a missing value is named as left out; the experimental-statistics line; nothing is shown as a result before Show results', /S14\. PCA here does not fill in missing values\./.test(await q('[data-warn="pca-left"]').textContent().catch(() => '')) && /Experimental statistics: not peer-reviewed yet\. Do not use them for publications\./.test(await q('[data-pan="pca"]').textContent()) && (await q('[data-pca-var="table"]').count()) === 0, null);
    await q('button[data-do="undo"]').click(); await settle(500);
    { const off = (await q('[data-pan="pca"]').count()) === 0; await q('button[data-do="redo"]').click(); await settle(600);
      ok('…a setup step: Undo takes the panel away, Redo brings it back', off && (await q('[data-pan="pca"]').count()) === 1, null); }
    await q('[data-do="pca-show"]').click(); await settle(800);
    { const P = await pcaNow(), rows = await q('[data-pca-var="table"] tbody tr').count(), last = await q('[data-pca-var="table"] tbody tr').last().locator('td').last().textContent().catch(() => '');
      ok('Show results: the explained variance of 6 components (the last cumulative 100%); eigenvalues, shares, scores and loadings (with the sign rule) = NumPy (autoscaled)', rows === 6 && last === '100%' && pcaSame(P && P.F, R.pca.auto, 1e-8) && P.left.join() === 'S14' && P.names.join() === R.pca.samples.join(), { rows, last, P: P && { k: P.F.k, eig: P.F.eig } }); }
    { const e = await lastLog('pca'); ok('…logged once, naming the samples, the variables, the scaling and the variance explained', !!e && /^PCA: 29 samples \(rows\) × 6 variables; each variable centered and scaled to unit variance .*; explained variance PC1 [\d.]+%, PC2 [\d.]+%/.test(e.body) && (await ev(() => window.__sdtWorkspace.A().log.filter(x => x.kind === 'pca').length)) === 1, e && e.body); }
    await q('select[aria-label="Scaling"]').selectOption('center'); await settle(600);
    { const P = await pcaNow(); ok('…centered only = NumPy', P.pa.scale === 'center' && pcaSame(P.F, R.pca.center, 1e-8), P && P.F.eig); }
    await q('select[aria-label="Scaling"]').selectOption('pareto'); await settle(600);
    { const P = await pcaNow(); ok('…Pareto-scaled = NumPy', P.pa.scale === 'pareto' && pcaSame(P.F, R.pca.pareto, 1e-8), P && P.F.eig); }
    await q('select[aria-label="Scaling"]').selectOption('auto'); await settle(600);
    await q('[data-relplot="pcascore"]').scrollIntoViewIfNeeded(); await shot('chemo-pca');
    const iS = await put('pcascore');
    { const o = await placedObj(iS), T = tsv(o && o.table), E = R.pca.auto, D = o ? await ev(o => { const d = dpData(o); return d.groups.map(g => g.vals.length); }, o) : [];
      const pts = T.r.every((r, i) => near(+r[0], E.scores[i][0], 1e-8, 1e-9) && near(+r[1], E.scores[i][1], 1e-8, 1e-9) && r[2] === R.pca.groups[i]);
      ok('the score plot placed: the editor’s scatter without a fitted line, colored by origin; its 29 points = NumPy’s scores; the axes say the percent explained', !!o && o.kind === 'scatter' && o.fit === false && o.colGroup === 'origin' && T.r.length === 29 && pts && D.reduce((a, b) => a + b, 0) === 29 && o.xlabel === 'PC1 (' + (+(100 * E.share[0]).toPrecision(4)) + '%)', { kind: o && o.kind, fit: o && o.fit, x: o && o.xlabel, n: T.r.length, D }); }
    await q('select[aria-label="Scaling"]').selectOption('center'); await settle(500);
    await follow(iS, 'xlabel', 'PC1 (' + (+(100 * R.pca.center.share[0]).toPrecision(4)) + '%)');
    { const o = await placedObj(iS), T = tsv(o.table), E = R.pca.center;
      ok('…it follows a change of scaling: its points = NumPy (centered only) and its axis labels say the new percents', T.r.every((r, i) => near(+r[0], E.scores[i][0], 1e-8, 1e-9) && near(+r[1], E.scores[i][1], 1e-8, 1e-9)) && o.ylabel === 'PC2 (' + (+(100 * E.share[1]).toPrecision(4)) + '%)', { x: o.xlabel, y: o.ylabel }); }
    await q('button[data-do="undo"]').click(); await settle(500);
    await follow(iS, 'xlabel', 'PC1 (' + (+(100 * R.pca.auto.share[0]).toPrecision(4)) + '%)');
    { const o = await placedObj(iS); ok('…and Undo: back to autoscaled', o.xlabel === 'PC1 (' + (+(100 * R.pca.auto.share[0]).toPrecision(4)) + '%)' && near(+tsv(o.table).r[0][0], R.pca.auto.scores[0][0], 1e-8, 1e-9), o.xlabel); }
    const iL = await put('pcaload'), iV = await put('pcavar');
    { const oL = await placedObj(iL), oV = await placedObj(iV), TL = tsv(oL && oL.table), TV = tsv(oV && oV.table), E = R.pca.auto;
      ok('the loading plot and the explained variance placed: the editor’s bars, one per variable (= NumPy’s loadings on PC1) and one per component (= NumPy’s shares in percent)', !!oL && oL.kind === 'bar' && TL.r.length === 6 && TL.r.every((r, j) => r[0] === R.pca.vars[j] && near(+r[1], E.loadings[j][0], 1e-8, 1e-9)) && !!oV && oV.kind === 'bar' && TV.r.length === 6 && TV.r.every((r, i) => near(+r[1], 100 * E.share[i], 1e-9)) && oV.err === 'none' && oV.points === false && oV.showN === false && oL.showN === false, { L: TL.r, V: TV.r }); }
    await narrow('the PCA panel');

    // ---------- PCA: spectra as columns ----------
    await open(SETS.pcaspec);
    await q('[data-do="pca-on"]').click(); await settle(900);
    { const rd = (await q('[data-pca-read]').textContent().catch(() => '')) || '', P = await pcaNow();
      ok('spectra as columns: PCA reads the 12 samples as the columns and the 240 wavenumbers as the variables, centered only', /^PCA: 12 samples \(the columns sample_01, sample_02, sample_03, sample_04, …\) × 240 variables \(the rows, wavenumber_cm-1 from 1800\.0 to 600\.0\); each variable centered \(its mean subtracted\), not scaled\.$/.test(rd) && P.pa.samples === 'cols', rd); }
    await q('[data-do="pca-show"]').click(); await settle(800);
    { const P = await pcaNow(); ok('…= NumPy (11 components: eigenvalues, shares, scores, loadings)', pcaSame(P.F, R.pcaspec.center, 1e-7), P && P.F.eig.slice(0, 3)); }
    { const i = await put('pcaload'), o = await placedObj(i), D = o ? await ev(o => dpData(o).groups.map(g => [g.name, g.x.length]), o) : [];
      ok('…the loading plot placed: the editor’s trace over the wavenumber (reversed axis), PC1 and PC2, 240 points each', !!o && o.kind === 'trace' && o.xrev === true && o.colX === 'wavenumber_cm-1' && JSON.stringify(D) === JSON.stringify([['PC1', 240], ['PC2', 240]]), { kind: o && o.kind, D }); }

    // ---------- ROC and the confusion matrix ----------
    const CL = [...new Set(R.roc.csv.trim().split('\n').slice(1).map(l => l.split(',')[1]))];   // (the classes in the order they first appear in the true column)
    const cellsOf = t => CL.map(c => CL.map(d => c === 'disease' ? (d === 'disease' ? t.tp : t.fn) : (d === 'disease' ? t.fp : t.tn)));
    await open(SETS.roc);
    ok('a score and a true class: More analyses offers “ROC curve and confusion matrix…”', (await q('[data-do="roc-on"]').textContent().catch(() => '')) === 'ROC curve and confusion matrix…', null);
    await q('[data-do="roc-on"]').click(); await settle(700);
    { const rd = (await q('[data-roc-read]').textContent().catch(() => '')) || '';
      ok('…one sentence: the true class (disease the positive), the score (high = disease) and the predicted class', rd === 'Classifier: the true class in true_class (' + CL.join(', ') + '); the score in score (disease when the score is high); the predicted class in predicted_class.' && (await q('select[aria-label="Positive class"]').inputValue()) === 'disease', rd); }
    await q('[data-do="roc-show"]').click(); await settle(800);
    const rocNow = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, ro = X.rocOf(T, st), S = X.rocStats(T, ro, null); return { ro: { thr: ro.thr, dir: ro.dir, pred: ro.pred }, auc: S.roc && S.roc.auc, fpr: S.roc && S.roc.fpr, tpr: S.roc && S.roc.tpr, J: S.roc && S.roc.youden, two: S.two, twoThr: S.twoThr || null, conf: S.conf && S.conf.M, confThr: S.confThr && S.confThr.M }; });
    { const X = await rocNow(), txt = (await q('[data-roc="auc"]').textContent().catch(() => '')) || '', E = R.roc;
      ok('Show results: AUC = SciPy’s Mann–Whitney U / n₁n₀ and the trapezoid on NumPy’s ROC points (every point); Youden’s J and its threshold', near(X.auc, E.aucU, 1e-12) && near(X.auc, E.aucTrapz, 1e-12) && X.fpr.length === E.fpr.length && E.fpr.every((v, i) => near(X.fpr[i], v, 1e-12, 1e-15) && near(X.tpr[i], E.tpr[i], 1e-12, 1e-15)) && near(X.J.J, E.youden.J, 1e-12) && near(X.J.t, E.youden.t, 1e-12) && /^AUC = 0\.855\d* \(34 disease, 46 healthy\)/.test(txt), { auc: X.auc, txt }); }
    { const X = await rocNow(), E = R.roc, same = (t, w) => !!t && Object.keys(w).every(k => near(t[k], w[k], 1e-12));
      const cells = await q('[data-conf] tbody tr[data-true] td').evaluateAll(t => t.map(c => c.textContent));
      ok('…the confusion matrices from the predicted class and at the threshold 0.5 (positive: disease) = NumPy’s counts, sensitivity, specificity, accuracy, precision, NPV, F1', same(X.two, E.pred) && same(X.twoThr, E.at05) && cells.length === 12 && cells.filter((_, k) => k % 3 !== 2).join() === cellsOf(E.pred).concat(cellsOf(E.at05)).flat().join(), { two: X.two, cells }); }
    { const e = await lastLog('roc'); ok('…logged once: the AUC, the accuracy, sensitivity and specificity', !!e && /^classifier: true class true_class \(positive disease\); score score \(disease when high\): AUC = 0\.855\d* \(34 and 46\); predicted predicted_class: accuracy 68\.75%, sensitivity 79\.41%, specificity 60\.87%/.test(e.body), e && e.body); }
    await q('[data-relplot="roc"]').scrollIntoViewIfNeeded(); await shot('chemo-roc');
    const iR = await put('roc'), iC = await put('confm');
    { const o = await placedObj(iR), D = o ? await ev(o => dpData(o).groups.map(g => ({ n: g.name, x: g.x, y: g.vals })), o) : [], E = R.roc;
      ok('the ROC curve placed: the editor’s trace with every ROC point (= NumPy) and the chance line; its legend names the AUC', !!o && o.kind === 'trace' && D.length === 2 && /^ROC \(AUC 0\.855\d*\)$/.test(D[0].n) && D[0].x.length === E.fpr.length && E.fpr.every((v, i) => near(D[0].x[i], v, 1e-12, 1e-15) && near(D[0].y[i], E.tpr[i], 1e-12, 1e-15)) && D[1].n === 'chance', { kind: o && o.kind, D: D.map(g => [g.n, g.x.length]) }); }
    { const o = await placedObj(iC), T = tsv(o && o.table), E = R.roc.pred;
      ok('the confusion matrix placed: the editor’s heat map, rows the true class, columns the predicted, the counts of NumPy', !!o && o.kind === 'heat' && T.h.join() === ['true true_class'].concat(CL).join() && JSON.stringify(T.r) === JSON.stringify(cellsOf(E).map((r, i) => [CL[i]].concat(r.map(String)))), { kind: o && o.kind, T }); }
    await q('select[aria-label="Predicted class column"]').selectOption(''); await settle(500);
    { const f = q('input[data-roc="thr"]'); await f.fill('0.6'); await f.press('Tab'); await settle(700); }
    { const csv = R.roc.csv.trim().split('\n').slice(1).map(l => l.split(',')), c = { tp: 0, fp: 0, tn: 0, fn: 0 };
      for (const r of csv) { const p = +r[2] >= 0.6, d = r[1] === 'disease'; c[p ? (d ? 'tp' : 'fp') : (d ? 'fn' : 'tn')]++; }
      await follow(iC, 'table', '\nhealthy\t' + (CL[0] === 'healthy' ? c.tn + '\t' + c.fp : c.fp + '\t' + c.tn), 'has');
      const X = await rocNow(), o = await placedObj(iC), T = tsv(o.table);
      ok('a typed threshold of 0.6 with no predicted column: the confusion matrix recounted here; the placed matrix follows (and says the rule on its x axis)', X.ro.thr === 0.6 && X.two.tp === c.tp && X.two.fp === c.fp && X.two.tn === c.tn && X.two.fn === c.fn && JSON.stringify(T.r) === JSON.stringify(cellsOf(c).map((r, i) => [CL[i]].concat(r.map(String)))) && o.xlabel === 'Predicted (score ≥ 0.6)', { c, two: X.two, T: T.r, x: o.xlabel }); }
    await q('select[aria-label="Positive when"]').selectOption('low'); await settle(600);
    { const X = await rocNow(); ok('…positive when the score is low: AUC = 1 − the AUC above (ties count one half both ways)', X.ro.dir === 'low' && near(X.auc, 1 - R.roc.aucU, 1e-12), X.auc); }

    // ---------- three classes, no score ----------
    await open(SETS.multi);
    ok('three classes and a predicted class, no score: More analyses offers “Confusion matrix…”', (await q('[data-do="roc-on"]').textContent().catch(() => '')) === 'Confusion matrix…', null);
    await q('[data-do="roc-on"]').click(); await settle(600); await q('[data-do="roc-show"]').click(); await settle(700);
    { const X = await rocNow(), cells = await q('[data-conf] tbody tr[data-true]').evaluateAll(t => t.map(r => [...r.querySelectorAll('td')].slice(0, 3).map(c => +c.textContent)));
      ok('…the 3 × 3 matrix (rows true, columns predicted) = NumPy, shown and in the analysis; no ROC curve', JSON.stringify(X.conf) === JSON.stringify(R.multi.matrix) && JSON.stringify(cells) === JSON.stringify(R.multi.matrix) && X.auc == null && (await q('[data-relplot="roc"]').count()) === 0, { conf: X.conf, cells }); }

    // ---------- a QC chart, in the guided view ----------
    await view('calm'); await open(SETS.qc);
    ok('a QC series in the guided view: offered there (“This table may also be read as”: a QC control chart)', (await q('[data-ask="chem"]').textContent().catch(() => '')).startsWith('This table may also be read as:') && (await q('[data-ask="chem"] [data-do="cch-on"]').count()) === 1, null);
    await q('[data-do="cch-on"]').click(); await settle(700);
    ok('…the chart in place of the result: 40 values, the baseline the first 20', (await q('[data-pan="cch"]').count()) === 1 && (await q('[data-cch-read]').textContent()) === 'QC control chart of caffeine_mg_per_l: 40 values in the order of the table; the baseline (where the limits come from) is the first 20.' && (await q('[data-pan="calm-result"]').count()) === 0, null);
    await q('[data-do="cch-show"]').click(); await settle(700);
    const cchNow = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, c = X.cchOf(T, st); return X.cchStats(X.cchSeries(T, c, null).v, c.base); });
    { const F = await cchNow(), E = R.qc, fl = await q('[data-warn="cch-act"]').textContent().catch(() => '');
      ok('Show results: mean, SD (n − 1), warning and action limits and the runs beyond = NumPy; the run beyond the action limits named', near(F.mean, E.mean, 1e-12) && near(F.sd, E.sd, 1e-12) && [0, 1].every(i => near(F.warn[i], E.warn[i], 1e-12) && near(F.act[i], E.action[i], 1e-12)) && F.beyondWarn.map(i => i + 1).join() === E.beyondWarn.join() && F.beyondAct.map(i => i + 1).join() === E.beyondAction.join() && /run 28 \(row 28, 54\.6\)/.test(fl), { F, fl }); }
    { const b = q('input[data-cch="base"]'); await b.fill('10'); await b.press('Tab'); await settle(700); }
    { const F = await cchNow(), v = R.qc.csv.trim().split('\n').slice(1).map(l => +l.split(',')[2]), b = v.slice(0, 10), m = b.reduce((a, x) => a + x, 0) / 10, s = Math.sqrt(b.reduce((a, x) => a + (x - m) * (x - m), 0) / 9);
      ok('…a baseline of 10: recounted here (mean, SD); the chart says the baseline is short', F.base === 10 && near(F.mean, m, 1e-12) && near(F.sd, s, 1e-12) && (await q('[data-warn="cch-few"]').count()) === 1, { F, m, s }); }
    { const i = await put('cch'), o = await placedObj(i), D = o ? await ev(o => dpData(o).groups.map(g => [g.name, g.x.length]), o) : [];
      ok('…placed: the editor’s trace, the 40 values and the five limit lines (mean, ± 2 SD, ± 3 SD)', !!o && o.kind === 'trace' && JSON.stringify(D) === JSON.stringify([['caffeine_mg_per_l', 40], ['mean', 2], ['mean + 2 SD', 2], ['mean − 2 SD', 2], ['mean + 3 SD', 2], ['mean − 3 SD', 2]]), D); }
    await shot('chemo-qc');
    await view('all');

    // ---------- a volcano plot ----------
    await open(SETS.volcano);
    await q('[data-do="vol-on"]').click(); await settle(700); await q('[data-do="vol-show"]').click(); await settle(700);
    const volNow = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, v = X.volOf(T, st), S = X.volStats(T, v, null); return { use: v.use, pT: v.pT, a: S.rows.map(r => r.a), y: S.rows.map(r => r.y), cls: S.rows.map(r => r.cls), up: S.up, down: S.down }; });
    { const X = await volNow(), E = R.volcano, txt = await q('[data-vol="counts"]').textContent().catch(() => '');
      ok('a volcano table: Benjamini–Hochberg p = statsmodels, −log₁₀ p = NumPy, 12 up and 6 down, said in one sentence', X.use === 'bh' && X.a.every((v, i) => near(v, E.padj[i], 1e-12, 1e-300)) && X.y.every((v, i) => near(v, E.mlog10p[i], 1e-12)) && X.cls.join() === E.cls.join() && txt === E.up + ' up and ' + E.down + ' down of 300 features (|log₂ FC| ≥ 1 and adjusted p < 0.05).', { up: X.up, down: X.down, txt }); }
    const iVo = await put('volcano');
    { const o = await placedObj(iVo), D = o ? await ev(o => dpData(o).groups.map(g => [g.name, g.vals.length]), o) : [];
      ok('…placed: the editor’s scatter without a fitted line, in three classes (up, down, not significant)', !!o && o.kind === 'scatter' && o.fit === false && JSON.stringify(D) === JSON.stringify([['up', R.volcano.up], ['down', R.volcano.down], ['not significant', 300 - R.volcano.up - R.volcano.down]]), D); }
    { const f = q('input[data-vol="pT"]'); await f.fill('0.01'); await f.press('Tab'); await settle(700); }
    { const csv = R.volcano.csv.trim().split('\n').slice(1).map(l => +l.split(',')[1]), up = csv.filter((f, i) => R.volcano.padj[i] < 0.01 && f >= 1).length, down = csv.filter((f, i) => R.volcano.padj[i] < 0.01 && f <= -1).length;
      await follow(iVo, 'table', String(up), 'up');
      const X = await volNow(), o = await placedObj(iVo), D = await ev(o => dpData(o).groups.map(g => [g.name, g.vals.length]), o);
      ok('…a p cutoff of 0.01: up and down recounted here from the reference p; the placed plot follows', X.up === up && X.down === down && D[0][1] === up && D[1][1] === down, { up, down, X: [X.up, X.down], D }); }

    // ---------- replay, and the files ----------
    for (const k of ['pca', 'roc', 'qc', 'volcano']) {
      await open(SETS[k]); await q('[data-do="replay"]').click(); await settle(900);
      const rows = await q('[data-replay] tbody tr').evaluateAll(t => t.map(r => [r.dataset.status, r.children[1].textContent]));
      ok('Replay of the ' + k + ' log: every logged result comes out the same', rows.length >= 1 && rows.every(r => r[0] === 'same'), rows);
    }
    ok('the data files never change', Object.keys(SETS).every(k => fs.readFileSync(path.join(DATA, 'data', SETS[k]), 'utf8') === fileBytes[k]), null);
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 35, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
