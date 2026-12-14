// The Data workspace on tables from more fields, part 3 (item 87, round 12; 2026-12-08): enzyme kinetics, measurements with uncertainties, qPCR,
// an expression matrix, a growth curve in the long form. A step file for the checks' Playwright runner (shot.js), at W=1366 H=768, on a fresh figures
// folder. The tables are made up: ref-fields3.json holds them (written into data/ here) and what SciPy, statsmodels, NumPy and pandas compute on them
// (make-ref-fields3.py). Real clicks where a person would click.
// What each step proves:
// - substrate and rate (triplicates): read as enzyme kinetics, the kinetics curve as the first plot, no test between concentrations; Vmax, Km, their
//   standard errors and 95% intervals = scipy curve_fit; Show results logs them; the plot goes into the figure as the editor's kind "dose" with model
//   "mm"; Lineweaver-Burk on request (model "lb", the same fit); Replay of the log the same
//   (round 10, left14: the plot's default name is Michaelis–Menten)
// - two conditions: a curve each, each fitted on its own = curve_fit per condition; the placed plot has a curve per condition
// - x, dx, y, dy: two measurements with error bars (not four groups, no regression on the uncertainty); the weighted line (effective variance), its
//   standard errors, chi2 and p = the reference (scipy.odr cross-check); the scatter carries colXErr and colYErr; chi2/nu below the uncertainties said
// - T, R, u_R: u_R found by its name; the weighted line = statsmodels WLS (fixed scale)
// - "x +/- dx" in one cell: not read as categories; the tidy copy splits values and uncertainties; the copy is read with error bars
// - qPCR (one Undetermined well): read as qPCR, GAPDH the reference, control the control; dCt, ddCt mean and SD, fold change and Welch's t = pandas
//   / SciPy; the Undetermined well said; the fold changes saved as a new data set (one row per sample), read as groups compared on log2 fold change
// - 120 genes x 6 samples: read as an expression matrix, a heat map of the 50 most variable rows (= pandas var), z-scored and clustered
// - OD600 over time per strain and replicate: the value is OD600, not the replicate number
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-fields3.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = {}, bytes = {};
  for (const k of ['kin', 'kin2', 'phys', 'res', 'pm', 'qpcr', 'expr', 'growth']) { SETS[k] = 'made-up-' + k + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv); bytes[k] = R[k].csv; }
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const txt = async s => (await q(s).first().textContent().catch(() => '')) || '';
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), O = X.testOffer(st, C), P = X.plotSuggest(st, C);
    return { st: { group: st.group, value: st.value, subject: st.subject, dr: st.dr || null, mat: st.mat || null }, offer: { main: O.main, kind: O.kind }, plots: P.best.map(b => b.k), reading: X.readingText(st, C), head: T.head.slice(), name: X.W().name }; });
  const placedN = () => ev(() => (window.__sdtWorkspace.A().placed || []).length);
  const put = async kind => { const n0 = await placedN(); await q('[data-relplot="' + kind + '"] button[data-do="plot-' + kind + '"]').first().click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 8000 }).catch(() => {}); await settle(500); };
  const lastPlaced = () => ev(() => { const A = window.__sdtWorkspace.A(), p = (A.placed || []).slice(-1)[0], o = p && fig.get().objects.find(x => x.id === p.element); return o ? { kind: o.kind, model: o.model, colX: o.colX, colY: o.colY, colGroup: o.colGroup, colXErr: o.colXErr, colYErr: o.colYErr, table: o.table } : null; });
  const lastLog = async kind => (await ev(() => window.__sdtWorkspace.A().log)).filter(e => !kind || e.kind === kind).pop();
  const mm = (F, W, tol) => F && F.converged && !F.why && near(F.vmax, W.vmax, tol) && near(F.km, W.km, tol) && near(F.se.vmax, W.seV, 1e-5) && near(F.se.km, W.seK, 1e-5) && near(F.ci.vmax[0], W.ciV[0], 1e-6) && near(F.ci.km[1], W.ciK[1], 1e-6) && F.n === W.n;
  try {
    await ev(() => { try { localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } });
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- enzyme kinetics ----------
    await open(SETS.kin);
    { const I = await info();
      ok('substrate_uM and rate_umol_min (triplicates): read as enzyme kinetics, the kinetics curve first, no test between the concentrations', I.st.dr && I.st.dr.on && I.st.dr.model === 'mm' && I.plots[0] === 'dose' && I.offer.kind === 'kinetics' && !I.offer.main.length && /^Enzyme kinetics: rate_umol_min .* 8 concentrations of substrate_uM/.test(I.reading) && /Michaelis–Menten/.test(await txt('[data-calm="reading"]')), I); }
    { const F = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, st = X.A().state, d = X.doseOf(T, st); return X.kinFit(X.kinGroups(T, st, d, null)).map(b => b.F); });
      ok('…Vmax, Km, their standard errors and 95% intervals (t, n − 2) = scipy curve_fit', F.length === 1 && mm(F[0], R.kin.fit, 1e-8), { got: F[0], want: R.kin.fit }); }
    await q('[data-do="kin-show"]').click(); await settle(800);
    { const t = await txt('[data-kin-res]'), e = await lastLog('dose');
      ok('…Show results: the table of Vmax and Km with their intervals; logged as enzyme kinetics', new RegExp(R.kin.fit.vmax.toPrecision(4).replace('.', '\\.')).test(t) && new RegExp(R.kin.fit.km.toPrecision(4).replace('.', '\\.')).test(t) && !!e && /^enzyme kinetics: rate_umol_min against substrate_uM; Michaelis–Menten fit/.test(e.body) && e.dr && e.dr.model === 'mm', { t, e: e && e.body }); }
    await q('[data-pan="dose"]').scrollIntoViewIfNeeded(); await shot('fields3-kin');
    await put('dose');
    { const o = await lastPlaced(); ok('…put into the figure as the editor’s kind “dose” with model “mm” (linear axes, from S = 0)', o && o.kind === 'dose' && o.model === 'mm' && o.colX === 'substrate_uM' && o.colY === 'rate_umol_min' && o.table.split('\n').length === 25, o);
      const E = await ev(() => { const o = fig.get().objects.find(x => x.type === 'dplot' && x.model === 'mm'); const svg = document.querySelector('#stage') ? document.querySelector('#stage').innerHTML : ''; return { curve: /data-mm-curve/.test(svg), km: /data-mm-km/.test(svg), id: o && o.id }; });
      ok('…the editor draws the Michaelis–Menten curve and the dashed Km', E.curve && E.km, E); }
    { const nm = await ev(() => { const o = fig.get().objects.find(x => x.type === 'dplot' && x.model === 'mm'); return o ? o.name : ''; }), pn = await txt('[data-pan="plot"]');   // (round 10, left14)
      ok('…the plot’s default name says Michaelis–Menten, not Dose–response (the placed plot and the Plot panel)', /“Michaelis–Menten( \d+)?”$/.test(nm) && !/Dose–response/.test(pn), { nm, pn: pn.slice(0, 200) }); }
    await q('[data-pan="dose"] select[aria-label="Drawn as"]').selectOption('lb'); await settle(900);
    { const o = await ev(() => fig.get().objects.filter(x => x.type === 'dplot' && x.kind === 'dose').map(x => x.model)), c = await txt('[data-caption="dose"]');
      ok('…Lineweaver–Burk on request: the placed plot follows (model “lb”), drawn from the same fit (said)', o.join() === 'lb' && /^Lineweaver–Burk plot/.test(c) && /not on the reciprocals/.test(c) && /not a line fitted to the reciprocals/.test(await txt('[data-kin="lb"]')), { o, c }); }
    await ev(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });
    await open(SETS.kin); await q('[data-do="replay"]').click(); await settle(900);
    { const rows = await q('[data-replay] tbody tr').evaluateAll(t => t.map(r => [r.dataset.status, r.children[1].textContent]));
      ok('…Replay of the log: Vmax and Km come out the same', rows.length >= 1 && rows.every(r => r[0] === 'same'), rows); }
    await ev(() => { try { localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } });
    await open(SETS.kin2);
    { const I = await info(), F = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, st = X.A().state, d = X.doseOf(T, st); return X.kinFit(X.kinGroups(T, st, d, null)).map(b => ({ g: b.g, F: b.F })); });
      ok('two conditions (none, inhibitor): a curve each, each fitted on its own = curve_fit per condition', I.st.group === 'condition' && F.length === 2 && F.map(x => x.g).join() === R.kin2.order.join() && F.every(x => mm(x.F, R.kin2.fits[x.g], 1e-8)), { F, want: R.kin2.fits }); }
    await q('[data-do="kin-show"]').click(); await settle(800);
    { const rows = await q('[data-kin-res] tbody tr').evaluateAll(t => t.map(r => r.dataset.g));
      ok('…the results table has a row per condition', rows.join() === 'none,inhibitor', rows); }
    await put('dose');
    { const o = await lastPlaced(); ok('…the placed plot carries the condition (a curve per condition)', o && o.model === 'mm' && o.colGroup === 'condition' && /\tnone$/m.test(o.table), o); }

    // ---------- measurements with uncertainties ----------
    await open(SETS.phys);
    { const I = await info(), X = await ev(() => { const W0 = window.__sdtWorkspace, T = W0.W().set.T, st = W0.A().state; return { err: W0.errOf(T), xy: W0.xyOf ? null : null, reg: W0.regOf ? W0.regOf(T, st) : null }; });
      ok('length ± length_err, period² ± period_sq_err: two measurements with error bars, not four groups and no regression on the uncertainty', I.st.group === '' && I.st.value === 'period_sq_s2' && I.plots[0] === 'scatter' && X.err.length_m === 'length_err' && X.err.period_sq_s2 === 'period_sq_err' && !X.reg && /^Two measurements with their uncertainties: period_sq_s2 ± period_sq_err against length_m ± length_err/.test(I.reading), { I, X }); }
    await q('[data-do="xy-show"]').click(); await settle(800);
    { const L = await lastLog('corr'), w = L && L.result && L.result.kept && L.result.kept.wlin, P = R.phys;
      ok('…the weighted line (effective variance with the x uncertainty): slope, intercept, their standard errors, χ², p = the reference (scipy.odr agrees)', w && w.sx && near(w.slope, P.slope, 1e-8) && near(w.intercept, P.intercept, 1e-6) && near(w.seSlope, P.seSlope, 1e-6) && near(w.seIntercept, P.seIntercept, 1e-6) && near(w.chi2, P.chi2, 1e-8) && w.df === P.df && near(w.p, P.p, 1e-7), { w, P });
      ok('…the results say χ²/ν and that the points scatter less than their uncertainties suggest; logged', /χ²\/ν/.test(await txt('[data-xy-res]')) && /scatter less than their uncertainties/.test(await txt('[data-xy="weighted"]')) && /weighted by the uncertainties in period_sq_err and length_err/.test(L.body), { b: L && L.body }); }
    await q('[data-pan="xy"]').scrollIntoViewIfNeeded(); await shot('fields3-phys');
    await put('scatter');
    { const o = await lastPlaced(), E = await ev(() => /data-errbars/.test(document.querySelector('#stage') ? document.querySelector('#stage').innerHTML : ''));
      ok('…the scatter in the figure carries colXErr and colYErr and draws the error bars', o && o.kind === 'scatter' && o.colYErr === 'period_sq_err' && o.colXErr === 'length_err' && /period_sq_err/.test(o.table.split('\n')[0]) && E, { o, E }); }
    await open(SETS.res);
    await q('[data-do="xy-show"]').click(); await settle(800);
    { const L = await lastLog('corr'), w = L && L.result && L.result.kept && L.result.kept.wlin, P = R.res;
      ok('T_K, R_ohm, u_R: u_R read as R’s uncertainty by its name; the weighted line = statsmodels WLS (scale fixed), χ² and p = SciPy', w && !w.sx && near(w.slope, P.slope, 1e-9) && near(w.intercept, P.intercept, 1e-8) && near(w.seSlope, P.seSlope, 1e-8) && near(w.seIntercept, P.seIntercept, 1e-8) && near(w.chi2, P.chi2, 1e-8) && near(w.p, P.p, 1e-8), { w, P }); }
    await open(SETS.pm);
    { const t = await txt('[data-calm="reading"]'); ok('“2.10 ± 0.12” in one cell: not read as categories; the calm view offers the tidy copy first', /value with its uncertainty in one cell/.test(t) && (await q('[data-pan="plot"]').count()) === 0, t); }
    await q('[data-do="tidy"]').click(); await settle(1500);
    { const I = await info(), V = await ev(() => { const T = window.__sdtWorkspace.W().set.T; return { I: T.cols[2].num, dI: T.cols[3].num }; });
      ok('…the tidy copy splits values and uncertainties (= the numbers written), and is read with error bars', I.head.join() === R.pm.head.join() && V.I.every((v, i) => v === R.pm.I[i]) && V.dI.every((v, i) => v === R.pm.dI[i]) && I.plots[0] === 'scatter' && /current \(mA\) ± current \(mA\) uncertainty against voltage \(V\) ± voltage \(V\) uncertainty/.test(I.reading), { I, V }); }

    // ---------- qPCR ----------
    await open(SETS.qpcr);
    { const I = await info(), Q = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, st = X.A().state, qq = X.qpcrOf(T, st), C = X.qpcrCalc(T, qq, null); return { q: { ref: qq.ref, ctrl: qq.ctrl, genes: qq.genes }, C: { und: C.und, genes: C.genes.map(g => ({ gene: g.gene, ctrlMean: g.ctrlMean, rows: g.rows.map(r => [r.s, r.d]), groups: g.groups.map(b => ({ group: b.group, n: b.n, mean: b.mean, sd: b.sd, fold: b.fold, t: b.t })) })) } }; });
      ok('Ct per sample, gene and replicate: read as qPCR, GAPDH the reference gene, control the control group, no test on the raw Ct', I.offer.kind === 'qpcr' && !I.offer.main.length && Q.q.ref === 'GAPDH' && Q.q.ctrl === 'control' && /^qPCR: Ct of 3 genes/.test(I.reading) && I.st.subject === 'sample', { I, q: Q.q });
      const G = R.qpcr.genes, okG = Q.C.genes.length === 2 && Q.C.genes.every(g => { const W0 = G[g.gene]; return W0 && near(g.ctrlMean, W0.ctrlMean, 1e-12) && g.rows.every(([s, d]) => near(d, W0.dct[s], 1e-12)) && g.groups.every(b => { const w = W0.groups[b.group]; return b.n === w.n && Math.abs(b.mean - w.mean) < 1e-12 && near(b.sd, w.sd, 1e-12) && near(b.fold, w.fold, 1e-12) && (!w.t || (b.t && near(b.t.t, w.t, 1e-9) && near(b.t.p, w.p, 1e-7))); }); });
      ok('…ΔCt per sample, the control’s mean ΔCt, ΔΔCt mean and SD, the fold change 2^−ΔΔCt and Welch’s t on ΔCt = pandas / SciPy', okG, { got: Q.C.genes, want: G });
      ok('…the Undetermined well is said, never read as a number', Q.C.und === R.qpcr.und && /^1 well has no Ct/.test(await txt('[data-warn="qpcr-und"]')), { und: Q.C.und }); }
    await q('[data-pan="qpcr"]').scrollIntoViewIfNeeded(); await shot('fields3-qpcr');
    await q('[data-do="qpcr-save"]').click(); await settle(1500);
    { const I = await info(); ok('…the fold changes saved as a new data set (one row per sample), read as the groups compared on log2 fold change', I.name === 'made-up-qpcr-ddct.csv' && I.head.join() === 'sample,group,IL6_log2_fold,TNF_log2_fold,IL6_dCt,TNF_dCt' && I.st.group === 'group' && I.st.value === 'IL6_log2_fold', I); }

    // ---------- expression matrix ----------
    await open(SETS.expr);
    { const I = await info(), M = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, st = X.A().state, m = X.matOf(T, st), o = X.plotProps(st, X.compute(T, st), 'heat'); return { m: m && { top: m.top, zrow: m.zrow, clust: m.clust, named: m.named }, rows: o.table.trim().split('\n').slice(1).map(r => r.split('\t')[0]), kind: o.kind }; });
      ok('120 genes × 6 samples: read as an expression matrix, a heat map first, each row z-scored, rows and columns clustered', I.plots[0] === 'heat' && M.m && M.m.named && M.m.zrow && M.m.clust === 'both' && /^An expression matrix: 120 gene rows × 6 samples/.test(I.reading), { I, M });
      ok('…only the 50 most variable rows drawn (= pandas var, n − 1), in the table’s order', M.m.top === 50 && M.kind === 'heat' && M.rows.join() === R.expr.top.join(), { got: M.rows.slice(0, 8), want: R.expr.top.slice(0, 8) }); }
    await q('[data-pan="mat"]').scrollIntoViewIfNeeded(); await shot('fields3-expr');

    // ---------- growth curves, long ----------
    await open(SETS.growth);
    { const I = await info(); ok('OD600 over time per strain and replicate: the value is OD600, never the replicate number', I.st.value === 'OD600' && I.st.group === 'strain' && I.plots[0] === 'line', I); }
    ok('the data files never change', Object.keys(SETS).every(k => fs.readFileSync(path.join(DATA, 'data', SETS[k]), 'utf8') === bytes[k]), null);
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 24, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
