// The Data workspace on tables from more fields (item 87, round 9; 2026-12-07): ecology, epidemiology and clinical trials, field trials, education
// and psychology, physical sciences, sports. A step file for the checks' Playwright runner (shot.js), at the tester's screen size (W=1366 H=768), on a
// fresh figures folder and a fresh browser. The tables are made up: ref-fields.json holds them (written into data/ here) and what SciPy and
// statsmodels compute on them (make-ref-fields.py). Real clicks where a person would click.
// What each step proves:
// - species counted at sites (binomial names): read as a community table, no test on the counts (said why), stacked shares first; per site the
//   species found, the individuals, Shannon's H' and Pielou's J' = SciPy (entropy); saved as a new data set of one row per site, then compared by habitat
// - presence (1) / absence (0): the species found per plot, no Shannon
// - cases over person-years: read as rates (a computed rate column, the plot shows rates); each group's rate and exact interval = SciPy (chi2.ppf);
//   the rate ratio, its Wald interval on the log scale and the exact conditional p = statsmodels; shown once, logged once
// - patients by arm (age, sex, BMI, smoking, pressure): a table of characteristics, mean (SD) and n (%) = pandas, no p values (said why)
// - cases and controls: the odds ratio = arithmetic, no risk or relative risk (said why); a cohort: the non-smokers first, the risk ratio
//   smokers / non-smokers = arithmetic; a 2 x 2 table written with a count column: chi-square = SciPy
// - a randomized block design: the two-way ANOVA without interaction (variety + block) offered first; F and p = statsmodels
// - a split plot: read as one (main plots, subplots, blocks), its ANOVA said not offered; the paired t on the block means = SciPy
// - quadrats within sites: the site is the unit, the quadrat only names a place; Welch on the site means = SciPy
// - pre- and post-test with the class on each row: paired, p = SciPy
// - a questionnaire with subscales and reverse-scored items: both said, alpha of each subscale = NumPy; the scores added as computed columns = NumPy
// - stress against strain: two measurements (x and y), not a signal; numbered runs of one quantity: the one-sample summary, no group;
//   an instrument log with a timestamp: a series per sensor
// - athletes over training sessions: the sessions compared within athletes, Friedman first; Q and p = SciPy
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-fields.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = {};
  for (const k of ['abundance', 'presence', 'incidence', 'baseline', 'casectl', 'cohort', 'freq', 'rcbd', 'split', 'quadrats', 'prepost', 'quest', 'stress', 'runs', 'log', 'sessions']) {
    SETS[k] = 'made-up-' + k + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv); }
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const txt = async s => (await q(s).first().textContent().catch(() => '')) || '';
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), O = X.testOffer(st, C), P = X.plotSuggest(st, C), a = C.results && C.results.all;
    let xt = null; try { const x = X.xtOf(T, st); if (x) { const K = X.xtStats(T, x, null); xt = { R: K.X.R, K: K.X.K, t: K.X.t, chi2: K.chi && K.chi.stat, p: K.chi && K.chi.p, df: K.chi && K.chi.df, ev: K.X.K[K.ev], two: K.two ? { risk: K.two.risk, rr: K.two.rr, or: K.two.or } : null }; } } catch (e) { xt = { error: e.message }; }
    return { st: { shape: st.shape, group: st.group, value: st.value, subject: st.subject, labels: st.labels, test: st.test, time: st.roles && st.roles.time, cols: st.cols || [] }, offer: { main: O.main, kind: O.kind, hint: O.hint || '', missing: O.missing || '', split: O.split || null },
      plots: P.best.map(b => b.k), rows: a ? a.rows.map(r => ({ group: r.group, stat: r.stat, p: r.p, df: r.df })) : null, overall: a && a.overall ? { stat: a.overall.stat, p: a.overall.p } : null, warn: a ? a.warn : [],
      n: C.order.length, order: C.order, rowsN: C.rowsN, kind: C.S && C.S.kind, describe: C.describeAll.map(d => ({ mean: d.mean, sd: d.sd, n: d.n })), reading: X.readingText(st, C), head: T.head.slice(), xt }; });
  const run = async () => { await q('[data-do="calm-run"]').click(); await settle(800); };
  const logs = kind => ev(k => window.__sdtWorkspace.A().log.filter(e => e.kind === k).length, kind);
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- ecology: species counted at sites ----------
    await open(SETS.abundance);
    { const I = await info();
      ok('species counted at sites: read as a community table (12 sites × 8 species), habitat groups them; the stacked shares first; no test on the counts', I.offer.kind === 'community' && !I.offer.main.length && /^A community table: 12 sites \(site\) × 8 species/.test(I.reading) && I.st.group === 'habitat' && I.plots[0] === 'stack' && /not independent draws/.test(I.offer.missing), I);
      ok('…the calm view shows “Species per site” with one row per site and says why there is no chi-square', (await q('[data-community="table"] tbody tr').count()) === 12 && /no test on the counts themselves/i.test(await txt('[data-community="no-test"]')), await txt('[data-community="read"]')); }
    { const D = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T; return X.diversityOf(T, X.communityOf(T)); });
      ok('…per site the species found, the individuals, Shannon H′ and evenness J′ = SciPy (entropy, natural log)', D.length === 12 && R.abundance.div.every((w, i) => D[i].site === w.site && D[i].group === w.group && D[i].S === w.S && D[i].N === w.N && near(D[i].H, w.H, 1e-12) && (w.J === null ? !isFinite(D[i].J) : near(D[i].J, w.J, 1e-12))), { got: D, want: R.abundance.div }); }
    await q('[data-community="table"]').scrollIntoViewIfNeeded(); await shot('fields-community');
    await q('[data-do="diversity-save"]').click(); await settle(1200);
    { const I = await info(), nm = await ev(() => window.__sdtWorkspace.W().name);
      ok('…saved as a new data set (one row per site), opened, and read as habitat compared on the diversity', nm === 'made-up-abundance-diversity.csv' && I.head.join() === 'site,habitat,richness,individuals,shannon_h,evenness_j,simpson' && I.st.group === 'habitat' && ['richness', 'individuals', 'shannon_h', 'evenness_j', 'simpson'].includes(I.st.value) && I.offer.main.length > 0, { nm, I }); }
    await open(SETS.presence);
    { const D = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, cm = X.communityOf(T); return { pa: cm && cm.pa, D: cm ? X.diversityOf(T, cm) : [] }; }), h = (await q('[data-community="table"] thead').textContent().catch(() => '')) || '';
      ok('presence / absence of plants in plots: the species found per plot (counted), no Shannon on 0 / 1', D.pa === true && D.D.map(d => d.S).join() === R.presence.S.join() && !/Shannon/.test(h) && /species found/.test(h), { D, h }); }

    // ---------- epidemiology: rates over person-time ----------
    await open(SETS.incidence);
    { const I = await info();
      ok('cases and person-years: read as rates (a computed rate column, cases / person_years × a power of ten), group the group; no test on the rows', I.offer.kind === 'rates' && I.st.group === 'group' && I.st.cols.some(c => c.name === I.st.value && /^cases \/ person_years \* 1000$/.test(c.formula)) && /read as rates/.test(I.reading), I); }
    { const K = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, st = X.A().state; return X.ratesStats(T, st, X.ratesOf(T), null); }), W = R.incidence.groups;
      ok('…each group’s rate and exact 95% interval = SciPy (chi2.ppf), the rows of a group added up', K && K.L.length === 2 && K.L.every(b => W[b.g] && b.x === W[b.g].cases && near(b.t, W[b.g].time, 1e-12) && near(b.rate, W[b.g].rate, 1e-12) && near(b.ci[0], W[b.g].ci[0], 1e-9) && near(b.ci[1], W[b.g].ci[1], 1e-9)), { got: K && K.L, want: W });
      ok('…the rate ratio vaccinated / unvaccinated (the unvaccinated are the reference), its Wald interval on the log scale and the exact conditional p = statsmodels', K && K.two && K.two.ref === 'unvaccinated' && K.two.other === 'vaccinated' && near(K.two.rr, R.incidence.rr, 1e-12) && near(K.two.ci[0], R.incidence.ci[0], 1e-9) && near(K.two.ci[1], R.incidence.ci[1], 1e-9) && near(K.two.p, R.incidence.p, 1e-7), { got: K && K.two, want: R.incidence }); }
    ok('…the rate ratio waits for a click (nothing logged yet)', (await q('[data-do="rates-show"]').count()) === 1 && (await logs('rates')) === 0, null);
    await q('[data-do="rates-show"]').click(); await settle(700);
    { const pl = await txt('[data-rates="plain"]');
      ok('…shown in a plain sentence, written into the log once', /^The rates differ: the rate of vaccinated is [\d.]+ times that of unvaccinated \(95% CI [\d.]+ to [\d.]+\); exact test p = [\d.]+\.$/.test(pl) && (await logs('rates')) === 1, pl); }
    await q('[data-rates="table"]').scrollIntoViewIfNeeded(); await shot('fields-rates');

    // ---------- a trial's baseline table ----------
    await open(SETS.baseline);
    { const B = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, st = X.A().state, bl = X.baselineOf(T, st); return bl ? X.baselineRows(T, bl, null) : null; }), W = R.baseline;
      const numOk = B && Object.keys(W.num).every(v => { const r = B.rows.find(x => x.name === v); return r && r.cells.every((c, j) => near(c.mean, W.num[v][j][0], 1e-12) && near(c.sd, W.num[v][j][1], 1e-10)); });
      const catOk = B && Object.keys(W.cat).every(v => { const r = B.rows.find(x => x.name === v); return r && Object.keys(W.cat[v]).every(lv => { const l = r.levels.find(x => x.level === lv); return l && l.cells.every((c, j) => c.n === W.cat[v][lv][j][0] && near(c.share, W.cat[v][lv][j][1], 1e-12)); }); });
      ok('patients by arm: a table of characteristics by arm (drug, placebo, all); mean and SD of age, BMI, pressure; n and % of sex and smoking = pandas', B && B.levels.join() === W.levels.join() && B.n.join() === W.n.join() && numOk && catOk, { B, W });
      ok('…shown in the calm view with a Copy button; no p values, and said why (CONSORT)', (await q('[data-baseline="table"]').count()) === 1 && (await q('[data-do="baseline-copy"]').count()) === 1 && /No p values here/.test(await txt('[data-baseline="how"]')) && !/\bp [=<]/.test(await txt('[data-baseline="table"]')), await txt('[data-baseline="read"]')); }
    await q('[data-baseline="table"]').scrollIntoViewIfNeeded(); await shot('fields-baseline');

    // ---------- 2 × 2 tables: case-control, cohort, a table with a count column ----------
    await open(SETS.casectl);
    { const I = await info(), x = I.xt;
      ok('cases and controls: status × exposure, the controls first, the event exposed; the odds ratio = arithmetic', x && x.R.join() === 'control,case' && x.ev === 'exposed' && x.two && x.two.or && near(x.two.or.v, R.casectl.or, 1e-12), x); }
    await view('all'); await open(SETS.casectl); await q('[data-do="counts-show"]').click(); await settle(600);
    { const t = (await q('[data-counts-res="1"]').textContent().catch(() => '')) || '';
      ok('…the results show the odds ratio and Fisher’s test, no risk difference or relative risk (cases and controls were chosen)', /Odds ratio/.test(t) && /Fisher/.test(t) && !/Relative risk|Risk difference/.test(t), t); }
    await open(SETS.cohort); await q('[data-do="counts-show"]').click(); await settle(600);
    { const I = await info(), x = I.xt, t = (await q('[data-counts-res="1"]').textContent().catch(() => '')) || '';
      ok('a cohort (smoker × COPD): the non-smokers first, the risks and the risk ratio smokers / non-smokers = arithmetic, chi-square = SciPy; the relative risk shown', x && x.R.join() === 'no,yes' && x.ev === 'yes' && x.two && near(x.two.risk[0], R.cohort.risk[0], 1e-12) && near(x.two.risk[1], R.cohort.risk[1], 1e-12) && near(x.two.rr.v, R.cohort.rr, 1e-12) && near(x.chi2, R.cohort.chi2, 1e-9) && /Relative risk/.test(t), { x, t }); }
    await view(null);
    await open(SETS.freq);
    { const I = await info(), x = I.xt;
      ok('a 2 × 2 table written as four rows with a count column n: read as counts (exposure × disease), the counts taken from n; chi-square = SciPy', I.offer.kind === 'counts' && x && x.t.flat().reduce((a, b) => a + b, 0) === 500 && near(x.chi2, R.freq.chi2, 1e-9) && near(x.p, R.freq.p, 1e-9) && x.df === R.freq.df, I); }

    // ---------- field trials ----------
    await open(SETS.rcbd);
    { const I = await info();
      ok('four varieties in five blocks: block is the unit (a block), variety the group; the two-way ANOVA with blocks offered first, said so', I.st.subject === 'block' && I.st.group === 'variety' && I.offer.main[0] === 'blocks' && /block is a block: the groups are compared within blocks/.test(I.reading) && /^The test that fits: Two-way ANOVA with blocks/.test(await txt('[data-calm="test"]')), { I, fits: await txt('[data-calm="test"]') }); }
    await run();
    { const I = await info(), r0 = I.rows && I.rows[0], r1 = I.rows && I.rows[1];
      ok('…variety’s F, its degrees of freedom and p (and the blocks’) = statsmodels (y ~ variety + block, type II)', r0 && r0.group === 'variety' && near(r0.stat, R.rcbd.F, 1e-9) && near(r0.p, R.rcbd.p, 1e-7) && r0.df.join() === R.rcbd.df.join() && r1 && near(r1.stat, R.rcbd.Fblock, 1e-9) && near(r1.p, R.rcbd.pblock, 1e-7), { got: I.rows, want: R.rcbd });
      ok('…one plain sentence', /blocks/i.test(await txt('[data-calm="plain"]')), await txt('[data-calm="plain"]')); }
    await shot('fields-blocks');
    await open(SETS.split);
    { const I = await info();
      ok('a split plot: read as one (irrigation on the main plots of each block, variety on the subplots), its ANOVA said not offered', I.offer.split && I.offer.split.main === 'irrigation' && I.offer.split.sub === 'variety' && /a split plot: irrigation on the main plots of each block, variety on the subplots within them/.test(I.reading) && /not offered/.test(I.offer.hint), I); }
    await run();
    { const I = await info(); ok('…the paired t test of irrigation on the block means = SciPy', I.st.test && I.st.test.test === 'paired' && I.rows && near(Math.abs(I.rows[0].stat), Math.abs(R.split.t), 1e-9) && near(I.rows[0].p, R.split.p, 1e-9), { got: I.rows, test: I.st.test, want: R.split }); }

    // ---------- ecology: quadrats nested in sites ----------
    await open(SETS.quadrats);
    { const I = await info();
      ok('five quadrats in each of eight sites: the site is the unit, grazing the group, the quadrat only names a place (said so)', I.st.subject === 'site' && I.st.group === 'grazing' && I.kind === 'replicates' && /quadrat only names a place within each site: not a group/.test(I.reading), I); }
    await run();
    { const I = await info(); ok('…Welch’s t on the site means = SciPy', I.rows && near(Math.abs(I.rows[0].stat), Math.abs(R.quadrats.t), 1e-9) && near(I.rows[0].p, R.quadrats.p, 1e-9), { got: I.rows, want: R.quadrats }); }

    // ---------- education and psychology ----------
    await open(SETS.prepost);
    { const I = await info();
      ok('pre- and post-test with the class on each row: the two tests are the conditions (pre_test, post_test), each student in both, paired first; the class is no group', I.kind === 'crossed' && I.st.shape === 'paired' && I.order.join() === 'pre_test,post_test' && I.rowsN.join() === '40,40' && I.offer.main[0] === 'paired', I); }
    await run();
    { const I = await info(); ok('…its p = SciPy (ttest_rel)', I.rows && near(Math.abs(I.rows[0].stat), Math.abs(R.prepost.t), 1e-9) && near(I.rows[0].p, R.prepost.p, 1e-9), { got: I.rows, want: R.prepost }); }
    await view('all'); await open(SETS.quest);
    { const I = await info(), n = await txt('[data-outcome-note="subscales"]'), rv = await txt('[data-outcome-note="reversed"]');
      const a = [...n.matchAll(/(anx|dep) \([^;]*; Cronbach’s alpha ([\d.]+)\)/g)].map(m => [m[1], +m[2]]);
      const SS = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T; return X.scaleSubs(T, X.ordinalItems(T)); });
      ok('a questionnaire: two subscales by their names (anx, dep) and two reverse-scored items (anx3_r, dep2_r), said in the reading and the outcome', /the items form 2 subscales \(anx: 4 items, α = [\d.]+; dep: 4 items, α = [\d.]+\); anx3_r, dep2_r are reverse-scored/.test(I.reading) && a.length === 2 && /anx3_r, dep2_r are named as reverse-scored: 6 − the answer/.test(rv), { rd: I.reading, n, rv });
      ok('…Cronbach’s alpha of each subscale, the reversed items flipped = NumPy', SS && SS.subs.length === 2 && SS.subs.every(s => near(s.a.alpha, R.quest.alpha[s.name], 1e-12)), SS && SS.subs.map(s => [s.name, s.a]));
      await q('[data-do="outcome-subscales"]').click(); await settle(900); }
    { const sc = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), col = n => C.T.cols.find(c => c.name === n); return { value: st.value, cols: st.cols, anx: col('anx_score') && col('anx_score').num, dep: col('dep_score') && col('dep_score').num }; });
      ok('…“Add the score of each subscale”: anx_score and dep_score as computed columns (the file unchanged), each person’s mean = NumPy; anx_score compared, with no question about it', sc.value === 'anx_score' && (await q('[data-outcome-ask]').count()) === 0 && sc.cols.length === 2 && sc.anx && sc.anx.every((v, i) => near(v, R.quest.score.anx[i], 1e-12)) && sc.dep && sc.dep.every((v, i) => near(v, R.quest.score.dep[i], 1e-12)), sc); }
    await shot('fields-questionnaire');
    await view(null);

    // ---------- physical sciences ----------
    await open(SETS.stress);
    { const I = await info(); ok('stress against strain: two measurements, strain as x and stress as y (not a signal, no groups)', I.st.shape !== 'trace' && I.st.group === '' && I.st.value === 'stress_mpa' && !I.n, I); }
    await open(SETS.runs);
    { const I = await info();
      ok('one quantity measured in numbered runs: one column of values (run is a row number, not a group), the one-sample test offered; mean and SD = NumPy', I.order.join() === 'g_m_s2' && I.rowsN.join() === '15' && I.offer.main[0] === 'onesample' && I.describe.length === 1 && near(I.describe[0].mean, R.runs.mean, 1e-12) && near(I.describe[0].sd, R.runs.sd, 1e-10), I); }
    await open(SETS.log);
    { const I = await info();
      ok('an instrument log (a timestamp every 10 s, three sensors): a line per sensor over the time, no test', I.st.shape === 'series' && I.st.time === 'timestamp' && I.order.join() === R.log.cols.join() && I.rowsN.every(n => n === R.log.n) && I.plots[0] === 'line' && !I.offer.main.length, I); }

    // ---------- sports ----------
    await open(SETS.sessions);
    { const I = await info();
      // (round psych) the times are near normal: the repeated-measures ANOVA comes first, Friedman's test beside it (it was first before)
      ok('athletes timed in eight sessions: the sessions are compared within athletes (each athlete in every one), the repeated-measures ANOVA first, Friedman beside it', I.st.subject === 'athlete' && I.st.group === 'session' && I.kind === 'crossed' && I.offer.main[0] === 'rmanova' && I.offer.main[1] === 'friedman', I); }
    await run();
    { const I = await info(), F = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, Object.assign({}, st, { test: { test: 'friedman', compare: 'all', correct: 'holm' } })); return C.results.all.overall; });
      ok('…the guided result is the repeated-measures ANOVA (Greenhouse–Geisser); Friedman’s Q and p = SciPy', I.st.test.test === 'rmanova' && I.overall && F && near(F.stat, R.sessions.Q, 1e-9) && near(F.p, R.sessions.p, 1e-7), { got: I.overall, friedman: F, want: R.sessions }); }
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 33, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
