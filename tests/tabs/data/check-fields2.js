// The Data workspace on tables from more fields, part 2 (item 87, round 11; 2026-12-08): result tables (forest plots), rates per 100,000 with a
// population, ISO weeks, reaction times, a skewed number in a Table 1, Simpson's index, a daily series in two units. A step file for the checks'
// Playwright runner (shot.js), at the tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up:
// ref-fields2.json holds them (written into data/ here) and what SciPy, statsmodels and pandas compute on them (make-ref-fields2.py). Real clicks
// where a person would click.
// What each step proves:
// - a subgroup table (subgroup, level, n, hr, lower, upper): read as estimates with intervals (a forest plot first, no test), a ratio on a log axis;
//   the rows under their headings, the overall row a diamond; no pooled number worked out from subgroups (said why)
// - six studies' odds ratios: the common-effect and DerSimonian-Laird pooled OR, their intervals and p, Q, its p, I^2, tau^2 and the weights =
//   statsmodels (combine_effects); the plot's table carries the random-effects row; mean differences: the same on a linear axis
// - cases and population per region and year: rates per 100,000 person-years; each region's rate and exact interval = SciPy (chi2.ppf);
//   the line per region shows each row's rate per 100,000 (= cases / population × 100,000)
// - ISO weeks of one year (2023-W01 ...): week numbers 1 to 26, rates per 100,000 person-weeks = SciPy
// - reaction times (participants × conditions × trials, correct 1 / 0): read as reaction times; per participant and condition the median and mean of
//   the correct trials, their count and the share correct = pandas; saved as a new data set, read as paired, the paired t on the medians = SciPy
// - patients by arm with a skewed CRP: CRP as median [Q1-Q3] (pandas, linear quantiles), age as mean (SD)
// - bees counted on plots: Simpson's 1 - sum p^2 = NumPy beside Shannon's H' = SciPy
// - a daily series of PM2.5 (ug/m3) and temperature (C): its own panel per column (different units), axis labels with units
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-fields2.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = {};
  for (const k of ['subgroups', 'meta', 'md', 'rates', 'weeks', 'rt', 'table1', 'community', 'air']) { SETS[k] = 'made-up-' + k + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv); }
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const txt = async s => (await q(s).first().textContent().catch(() => '')) || '';
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), O = X.testOffer(st, C), P = X.plotSuggest(st, C), a = C.results && C.results.all;
    return { st: { shape: st.shape, group: st.group, value: st.value, subject: st.subject, test: st.test, time: st.roles && st.roles.time, cols: st.cols || [], series: st.series || null }, offer: { main: O.main, kind: O.kind, missing: O.missing || '' },
      plots: P.best.map(b => b.k), overall: a && a.overall ? { stat: a.overall.stat, p: a.overall.p, df: a.overall.df } : null, rows: a ? a.rows.map(r => ({ stat: r.stat, p: r.p, df: r.df })) : null,
      n: C.order.length, order: C.order, kind: C.S && C.S.kind, reading: X.readingText(st, C), head: T.head.slice() }; });
  const run = async () => { await q('[data-do="calm-run"]').click(); await settle(800); };
  const fo = () => ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, f = X.forestOf(T); if (!f) return null; const st = X.A().state, C = X.compute(T, st), M = X.metaOf(T, f), P = X.forestProps(st, C);
    return { fo: f, rows: X.forestRows(T, f).map(r => ({ head: !!r.head, pool: !!r.pool, label: r.label })), M: M && { fixed: M.fixed, random: M.random, Q: M.Q, df: M.df, p: M.p, I2: M.I2, tau2: M.tau2, wRandom: M.wRandom }, P: { kind: P.kind, table: P.table, yscale: P.yscale, xlabel: P.xlabel, colN: P.colN } }; });
  try {
    await ev(() => { try { localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } });
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- results tables: forest plots ----------
    await open(SETS.subgroups);
    { const I = await info(), F = await fo();
      ok('a subgroup table (hr, lower, upper): read as estimates with intervals, a forest plot first, no test offered on them', I.st.shape === 'forest' && I.offer.kind === 'forest' && !I.offer.main.length && I.plots[0] === 'forest' && /^A table of results/.test(I.reading), I);
      ok('…a hazard ratio on a log axis; the rows under their headings (Age, Sex, Diabetes), the overall row as given', F && F.fo.ratio && F.fo.est === 'hr' && F.fo.level === 95 && F.fo.head === 'subgroup' && F.P.yscale === 'log10' && /^Hazard ratio \(95% CI, log scale\)$/.test(F.P.xlabel) &&
        F.rows.map(r => r.label).join() === R.subgroups.rows.join() && F.rows.filter(r => r.head).map(r => r.label).join() === R.subgroups.heads.join() && F.rows.filter(r => r.pool).map(r => r.label).join() === R.subgroups.pool.join(), F);
      ok('…no pooled number from subgroups (they share patients), said in the panel', F && !F.M && /test of interaction/.test(await txt('[data-forest="given"]')), await txt('[data-forest="given"]')); }
    await q('[data-forest="read"]').scrollIntoViewIfNeeded(); await shot('fields2-subgroups');
    await open(SETS.meta);
    { const F = await fo(), W = R.meta, tol = (a, b) => near(a.est, b.est, 1e-9) && near(a.lo, b.lo, 1e-9) && near(a.hi, b.hi, 1e-9) && near(a.p, b.p, 1e-6);
      ok('six studies’ odds ratios: the common-effect pooled OR, its interval and p = statsmodels (combine_effects)', F && F.M && F.fo.ratio && tol(F.M.fixed, W.fixed), { got: F && F.M && F.M.fixed, want: W.fixed });
      ok('…the DerSimonian–Laird random-effects OR, its interval and p = statsmodels', F && F.M && tol(F.M.random, W.random), { got: F && F.M && F.M.random, want: W.random });
      ok('…Cochran’s Q, df, its p, I² and τ² = statsmodels / SciPy; the random-effects weights in percent', F && F.M && near(F.M.Q, W.Q, 1e-9) && F.M.df === W.df && near(F.M.p, W.pQ, 1e-7) && near(F.M.I2, W.I2, 1e-9) && near(F.M.tau2, W.tau2, 1e-7) && F.M.wRandom.every((w, i) => near(w, W.wRandom[i], 1e-7)), { got: F && F.M, want: W });
      ok('…the plot’s table: one row per study, the weight, and the random-effects row last', F && F.P.colN === 'weight (%)' && F.P.table.trim().split('\n').length === 8 && /^Random effects \(DerSimonian–Laird\)\t0\.762\t0\.642\t0\.903\t100\.0$/.test(F.P.table.trim().split('\n').pop()), F && F.P);
      const pr = await q('[data-forest="meta"] tr[data-meta="random"]').textContent().catch(() => '');
      ok('…the panel shows both models and the heterogeneity', /0\.76/.test(pr) && /I² = 25\.0%/.test(await txt('[data-forest="het"]')), { pr, het: await txt('[data-forest="het"]') }); }
    await q('[data-forest="meta"]').scrollIntoViewIfNeeded(); await shot('fields2-meta');
    await open(SETS.md);
    { const F = await fo(), W = R.md;
      ok('mean differences (estimate, ci_low, ci_high): not a ratio (a linear axis); pooled MD and heterogeneity = statsmodels', F && !F.fo.ratio && F.P.yscale === 'linear' && F.M && near(F.M.random.est, W.random.est, 1e-9) && near(F.M.random.lo, W.random.lo, 1e-9) && near(F.M.fixed.est, W.fixed.est, 1e-9) && near(F.M.Q, W.Q, 1e-9) && near(F.M.tau2, W.tau2, 1e-7), { F, W }); }

    // ---------- epidemiology: rates with a population ----------
    await open(SETS.rates);
    { const I = await info();
      ok('cases and population per region and year: a line per region, the population is the denominator (never a value)', I.st.shape === 'series' && I.st.time === 'year' && I.order.join() === 'North,South,East,West' && I.plots[0] === 'line' && I.st.value === 'cases per 100,000', I); }
    { const K = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, st = X.A().state, rt = X.ratesOf(T); return { rt, K: X.ratesStats(T, Object.assign({}, st, { group: 'region' }), rt, null) }; }), W = R.rates.groups;
      ok('…each region’s rate per 100,000 person-years and exact 95% interval = SciPy (chi2.ppf), the years added up', K.rt && K.rt.pop && K.K && K.K.mult === 1e5 && K.K.L.length === 4 && K.K.L.every(b => W[b.g] && b.x === W[b.g].cases && b.t === W[b.g].pt && near(b.rate * 1e5, W[b.g].rate, 1e-12) && near(b.ci[0] * 1e5, W[b.g].ci[0], 1e-9) && near(b.ci[1] * 1e5, W[b.g].ci[1], 1e-9)), K); }
    { const S = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st), by = {}; for (const r of C.rows || []) (by[r.group] = by[r.group] || []).push(r.value); return { by, pr: X.plotProps(st, C, 'line') }; }), W = R.rates.groups;
      ok('…the lines show each row’s rate per 100,000 (cases / population × 100,000); the axis says so', Object.keys(W).every(g => S.by[g] && S.by[g].length === W[g].rows.length && S.by[g].every((v, i) => near(v, W[g].rows[i], 1e-9))) && /per 100,000/.test(S.pr.ylabel), { by: S.by, ylabel: S.pr.ylabel }); }
    { const t = await txt('[data-rates="table"]'); ok('…the rates table says per 100,000 person-years, the population written in full', /per 100,000 person-years/.test(t + await txt('[data-rates="read"]')) && /1,250,000|12,6\d\d,\d\d\d/.test(t), t); }
    await q('[data-rates="table"]').scrollIntoViewIfNeeded(); await shot('fields2-rates');
    await open(SETS.weeks);
    { const I = await info(), K = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, st = X.A().state, rt = X.ratesOf(T), C = X.compute(T, st); return { rt, K: X.ratesStats(T, Object.assign({}, st, { group: 'region' }), rt, null), xs: [...new Set((C.rows || []).map(r => r.x != null ? r.x : r.time))].filter(v => v != null) }; }), W = R.weeks.groups;
      ok('ISO weeks of 2023: a series over the week, rates per 100,000 person-weeks = SciPy', I.st.shape === 'series' && I.st.time === 'week' && K.rt && K.rt.pop && K.rt.period === 'week' && K.K.L.every(b => W[b.g] && near(b.rate * 1e5, W[b.g].rate, 1e-12) && near(b.ci[1] * 1e5, W[b.g].ci[1], 1e-9)) && /per 100,000 person-weeks/.test(await txt('[data-rates="read"]') + await txt('[data-rates="table"]')), { I, K });
      ok('…the weeks drawn as week numbers 1 to 26 (the series says so)', /ISO weeks of 2023, drawn as week numbers/.test((await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-sr-why]')].map(e => e.textContent).join(' '))) || ''), await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-sr-why]')].map(e => e.textContent).join(' '))); }

    // ---------- psychology: reaction times ----------
    await open(SETS.rt);
    { const r = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, st = X.A().state, r = X.rtOf(T, st); return r && { r, L: X.rtTable(T, r) }; }), W = R.rt.cells;
      ok('reaction times (18 participants × 2 conditions × 40 trials, correct 1 / 0): read as reaction times, the participant the unit, correct = 1', r && r.r.subject === 'subject' && r.r.cond === 'condition' && r.r.acc === 'correct' && !r.r.err && r.r.subjects === 18 && r.r.trials === 40 && r.r.crossed && r.r.unit === 'ms', r && r.r);
      ok('…per participant and condition the median and mean of the correct trials, their count and the share correct = pandas', r && r.L.length === W.length && W.every(w => { const x = r.L.find(y => y.subject === w.subject && y.cond === w.condition); return x && near(x.med, w.med, 1e-12) && near(x.mean, w.mean, 1e-12) && x.n === w.n && near(x.acc, w.acc, 1e-12); }), r && r.L.slice(0, 4));
      ok('…the panel: per condition the mean of the medians, and the errors counted', new RegExp(R.rt.bycond.congruent.med.toFixed(1)).test(await txt('[data-rt="table"]')) && new RegExp('^' + R.rt.errors + ' of 1,440 trials').test(await txt('[data-rt="errors"]')), { t: await txt('[data-rt="table"]'), e: await txt('[data-rt="errors"]') }); }
    await q('[data-rt="table"]').scrollIntoViewIfNeeded(); await shot('fields2-rt');
    await q('[data-do="rt-save"]').click(); await settle(1200);
    { const I = await info(), nm = await ev(() => window.__sdtWorkspace.W().name);
      ok('…saved as a new data set (one row per participant and condition), opened, read as the conditions compared within participants', nm === 'made-up-rt-per-subject.csv' && I.head.join() === 'subject,condition,median_rt_ms,mean_rt_ms,trials,accuracy' && I.st.subject === 'subject' && I.st.group === 'condition' && I.st.value === 'median_rt_ms' && I.kind === 'crossed', { nm, I }); }
    await run();
    { const I = await info(), W = R.rt.paired, x = I.rows && I.rows.length === 1 ? I.rows[0] : null;
      ok('…the paired t on the medians = SciPy (ttest_rel)', I.st.test && I.st.test.test === 'paired' && x && near(Math.abs(x.stat), Math.abs(W.t), 1e-9) && near(x.p, W.p, 1e-7) && x.df === W.df, { rows: I.rows, test: I.st.test, want: W }); }

    // ---------- a trial's Table 1 with a skewed number ----------
    await open(SETS.table1);
    { const B = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, bl = X.baselineOf(T, X.A().state); return bl && X.baselineRows(T, bl, null); }), W = R.table1;
      const crp = B && B.rows.find(r => r.name === 'crp_mg_l'), age = B && B.rows.find(r => r.name === 'age');
      ok('patients by arm: CRP (skewed) as median [Q1–Q3] = pandas (linear quantiles), per arm and overall', B && B.levels.join() === W.levels.join() && crp && crp.skew && crp.cells.every((c, j) => near(c.med, W.crp[j][0], 1e-12) && near(c.q1, W.crp[j][1], 1e-12) && near(c.q3, W.crp[j][2], 1e-12)), crp);
      ok('…age stays mean (SD) = pandas', age && !age.skew && age.cells.every((c, j) => near(c.mean, W.age[j][0], 1e-12) && near(c.sd, W.age[j][1], 1e-12)), age);
      const t = await txt('[data-baseline="table"]'); ok('…the table writes “crp_mg_l, median [Q1–Q3]” and “age, mean (SD)”', /crp_mg_l, median \[Q1–Q3\]/.test(t) && /age, mean \(SD\)/.test(t) && /bmi, mean \(SD\)/.test(t), t); }
    await q('[data-baseline="table"]').scrollIntoViewIfNeeded(); await shot('fields2-table1');

    // ---------- ecology: Simpson's index ----------
    await open(SETS.community);
    { const D = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T; return X.diversityOf(T, X.communityOf(T)); }), W = R.community.div, h = (await q('[data-community="table"] thead').textContent().catch(() => '')) || '';
      ok('bees counted on six plots: Simpson’s 1 − Σp² = NumPy beside Shannon’s H′ = SciPy; the table shows both', D.length === 6 && W.every((w, i) => D[i].site === w.site && near(D[i].H, w.H, 1e-12) && near(D[i].Si, w.Si, 1e-12)) && /Simpson/.test(h) && /Shannon/.test(h), { D, h }); }

    // ---------- environment: a daily series in two units ----------
    await open(SETS.air);
    { const I = await info(), S = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st), P = X.plotProps(st, C, 'line'); return { facets: P.facets, labs: ['pm25_ug_m3', 'temp_c'].map(X.axisLabel) }; });
      ok('a daily series of PM2.5 (µg/m³) and temperature (°C): a line per column over the date, each its own panel and axis (different units)', I.st.shape === 'series' && I.st.time === 'date' && I.order.join() === 'pm25_ug_m3,temp_c' && I.plots[0] === 'line' && S.facets === 'free' && S.labs.join() === R.air.labels.join(), { I, S }); }
    await shot('fields2-air');
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 22, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
