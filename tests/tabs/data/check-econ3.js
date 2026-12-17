// Panel data in the Data workspace, round econ3 (2026-12-09). A step file for the checks' Playwright runner (shot.js), at the tester's screen
// size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up: ref-econ3.json holds them (written into data/
// here) and what statsmodels / NumPy compute on them (make-ref-econ3.py). Real clicks where a person would click.
// What each step proves:
// - countries x years, unbalanced: read as a long panel and said (12 countries x 14 years, 9 pairs without a row); fixed effects offered (never
//   run by itself), no difference-in-differences (landlocked is no treatment); on: a setup step (Undo), the predictors that change within a
//   country ticked, landlocked shown as absorbed; nothing shown or logged before Show results; the coefficients, clustered SEs (CR1), t, p,
//   intervals (t on G - 1) and the within R² = statsmodels; the plain sentence, the methods (CR1, K with the dummies), the few-clusters flag and
//   the caveat; logged once (kind panelfe) and computed again by the replay; year effects too: the oil price absorbed and said, the two-way
//   estimate = statsmodels; one predictor = statsmodels; Undo brings the predictors back
// - numeric firm ids and quarters, balanced: read as a panel (not one column per group); one-way and two-way = statsmodels
// - treated states without a before/after column: difference-in-differences offered, fixed effects not (no predictor changes within a state);
//   on: the start asked, never guessed (no estimate, no shading); the start chosen: the estimate, its clustered interval, the four means, the
//   means before the start, their gap and its slope = statsmodels / pandas / NumPy, no pass or fail word; the plot becomes the group means with
//   the time after the start shaded (the caption says so), placed in the figure and drawn by the editor; another start: the placed plot
//   follows and the new estimate = statsmodels; logged (kind did) and replayed; the plot of each state back on request
// - a before/after column, a policy in force, a start column: each read and said, the estimate = statsmodels without a question
// - starts at different times: said, no 2 x 2 estimate
// - the settings are kept: the data set opened again shows the same estimate without a new log entry
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-econ3.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, (rel || 1e-9) * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const KEYS = ['fe', 'firm', 'did', 'didpost', 'didforce', 'didevent', 'stagger'], SET = k => 'made-up-' + k + '.csv';
  for (const k of KEYS) fs.writeFileSync(path.join(DATA, 'data', SET(k)), R[k].csv);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const text = async s => ((await q(s).first().textContent().catch(() => '')) || '');
  const has = async s => (await q(s).count()) > 0;
  const log = () => ev(() => window.__sdtWorkspace.A().log.map(e => ({ kind: e.kind, body: e.body, fe: e.fe || null, did: e.did || null })));
  const replay = () => ev(() => { const X = window.__sdtWorkspace; return X.replayEntries(X.A().log, () => X.W().set.T, () => 'missing').filter(r => /fixed effects|difference-in-differences/.test(r.name)).map(r => [r.name, r.status, r.text]); });
  // the line plot's props as the workspace makes them for a plot (pid: its id; default the plot shown). (fudata) a difference-in-differences redraws only its own plot
  const props = pid => ev(pid => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st), L = st.plots || [], id = pid || (L.find(d => d.id === X.W().plotSel) || L[0] || {}).id; return Object.assign({}, DEF.dplot, X.plotProps(st, C, 'line', id)); }, pid || null);
  const shownPlot = () => ev(() => { const X = window.__sdtWorkspace, L = X.A().state.plots || []; return (L.find(d => d.id === X.W().plotSel) || L[0] || {}).id || ''; });
  const coefs = () => ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ec="fe-coefs"] tr[data-term]')].map(tr => [tr.dataset.term].concat(JSON.parse(tr.dataset.v))));
  const fit = async () => JSON.parse((await q('[data-ec="fe-fit"]').getAttribute('data-v').catch(() => 'null')) || 'null');
  const feSame = (got, E) => got.length === E.coefs.length && E.coefs.every((c, j) => got[j][0] === c.term && near(got[j][1], c.b) && near(got[j][2], c.se) && near(got[j][3], c.t) && near(got[j][4], c.p, 1e-8) && near(got[j][5], c.ci[0]) && near(got[j][6], c.ci[1]));
  const fitSame = (f, E) => !!f && near(f[0], E.r2w) && f[1] === E.n && f[2] === E.units && f[3] === E.periods && f[4] === E.K && f[5] === E.df;
  const didVals = async () => ({ est: JSON.parse((await q('[data-ec="did-est"]').getAttribute('data-v').catch(() => 'null')) || 'null'), cells: await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ec="did-cells"] tr[data-v]')].map(tr => JSON.parse(tr.dataset.v))),
    pre: await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ec="did-pre"] tr[data-v]')].map(tr => JSON.parse(tr.dataset.v))), slope: JSON.parse((await q('[data-ec="did-trend"]').getAttribute('data-v').catch(() => 'null')) || 'null') });
  const didSame = (V, E) => !!V.est && near(V.est[0], E.did) && near(V.est[1], E.se) && near(V.est[2], E.t) && near(V.est[3], E.p, 1e-8) && near(V.est[4], E.ci[0]) && near(V.est[5], E.ci[1]) && V.est[6] === E.n && V.est[7] === E.units && V.est[8] === E.treatedUnits &&
    V.cells.length === 2 && near(V.cells[0][0], E.cells.treated_before.mean, 1e-12) && V.cells[0][1] === E.cells.treated_before.n && near(V.cells[0][2], E.cells.treated_after.mean, 1e-12) && V.cells[0][3] === E.cells.treated_after.n &&
    near(V.cells[1][0], E.cells.control_before.mean, 1e-12) && V.cells[1][1] === E.cells.control_before.n && near(V.cells[1][2], E.cells.control_after.mean, 1e-12) && V.cells[1][3] === E.cells.control_after.n &&
    V.pre.length === E.pre.length && E.pre.every((m, j) => V.pre[j][0] === m.t && near(V.pre[j][1], m.treated, 1e-12) && near(V.pre[j][2], m.control, 1e-12) && near(V.pre[j][3], m.gap, 1e-12)) && (E.gapSlope == null ? V.slope == null : near(V.slope, E.gapSlope));
  const full = async n => { for (const [k, sl] of [['panel', '[data-pan="econ"]'], ['plot', '[data-pan="plot"]']]) await q(sl).first().screenshot({ path: path.join(process.env.OUT, n + '-' + k + '.png') }).catch(() => {}); };   // (the panels themselves: the page scrolls inside Home)
  try {
    await ev(() => { try { localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } });
    // ---------- countries x years: fixed effects ----------
    await open(SET('fe'));
    { const rd = await text('[data-ec="read"]');
      ok('countries × years, unbalanced: read as panel data and said (12 countries × 14 years, 9 of the 168 pairs without a row)', /Panel data: 12 countries \(country\) × 14 years \(year, 2008 to 2021\)/.test(rd) && /unbalanced \(9 of the 168 country–year pairs have no row\)/.test(rd), rd);
      ok('fixed effects offered in the calm view, never run by itself; no difference-in-differences (landlocked names no treatment)', await has('[data-do="ec-fe-on"]') && !(await has('[data-do="ec-did-on"]')) && !(await has('[data-ec="fe"]')), await text('[data-pan="econ"]')); }
    await q('[data-do="ec-fe-on"]').click(); await settle(600);
    { const xs = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ec-x]')].map(i => [i.dataset.ecX, i.checked, i.disabled])), undoT = await q('[data-do="undo"]').getAttribute('title'), L = await log();
      ok('…on: a setup step (Undo names it); the predictors that change within a country ticked, landlocked shown as absorbed (disabled)', /fixed effects on/.test(undoT || '') && JSON.stringify(xs) === JSON.stringify([['investment_pct_gdp', true, false], ['trade_pct_gdp', true, false], ['oil_price_usd', true, false], ['landlocked', false, true]]), { undoT, xs });
      ok('…nothing estimated or logged before Show results', !(await has('[data-ec="fe-coefs"]')) && !L.some(e => e.kind === 'panelfe') && await has('[data-do="ec-fe-show"]'), L.map(e => e.kind)); }
    await q('[data-do="ec-fe-show"]').click(); await settle(800);
    { const C = await coefs(), F = await fit(), E = R.fe.one;
      ok('…coefficients, clustered SEs (CR1), t, p and 95% intervals on G − 1 = 11 df = statsmodels (dummies, cov_type=cluster, use_t)', feSame(C, E), C);
      ok('…within R², n = 159, 12 countries, 14 years, K = 15 (dummies counted), 11 df = statsmodels / NumPy', fitSame(F, E), F);
      const plain = await text('[data-ec="fe-plain"]'), me = await text('[data-ec="fe-methods"]'), cav = await text('[data-ec="fe-caveat"]'), few = await text('[data-ec="few"]');
      ok('…in plain words (within each country, one unit more of investment goes with … more growth), unbalanced said; the methods name CR1, G, K and the df; few clusters flagged; the caveat (time-invariant only, association)', /^Within each country, one unit more of investment_pct_gdp goes with 0\.163\d* more gdp_growth_pct/.test(plain) && /unbalanced: 12 to 14 per country/.test(plain) && /CR1/.test(me) && /G = 12 clusters, K = 15 coefficients/.test(me) && /G − 1 = 11 degrees of freedom/.test(me) && /Only 12 countries/.test(few) && /does not change over time/.test(cav) && /not by itself a cause/.test(cav), { plain, me, few, cav }); }
    { const L = (await log()).filter(e => e.kind === 'panelfe'), P = await replay();
      ok('…logged once (kind panelfe: outcome, predictors, the estimates) and computed again by the replay', L.length === 1 && /panel fixed effects: gdp_growth_pct on investment_pct_gdp, trade_pct_gdp, oil_price_usd within countries/.test(L[0].body) && JSON.stringify(L[0].fe) === JSON.stringify({ y: 'gdp_growth_pct', x: ['investment_pct_gdp', 'trade_pct_gdp', 'oil_price_usd'], tfe: false }) && P.length === 1 && P[0][1] === 'same', { L, P }); }
    await full('econ3-fe-one');
    await q('[data-ec="tfe"]').check(); await settle(700);
    { const dr = await text('[data-ec="dropped"]'); ok('year fixed effects too: the oil price (the same for every country in a year) absorbed and said; the result waits for Show results', /oil_price_usd is the same for every country at each year: the year effects absorb it/.test(dr) && !(await has('[data-ec="fe-coefs"]')), dr); }
    await q('[data-do="ec-fe-show"]').click(); await settle(800);
    { const C = await coefs(), F = await fit(); ok('…the two-way estimate (country and year dummies), its clustered SEs and within R² = statsmodels (K = 27)', feSame(C, R.fe.two) && fitSame(F, R.fe.two), { C, F }); }
    await q('[data-ec="tfe"]').uncheck(); await settle(500); await q('[data-ec-x="trade_pct_gdp"]').uncheck(); await settle(500); await q('[data-ec-x="oil_price_usd"]').uncheck(); await settle(500);
    await q('[data-do="ec-fe-show"]').click(); await settle(800);
    { const C = await coefs(), F = await fit(); ok('one predictor (investment alone) = statsmodels; the plain sentence has no “other predictors held”', feSame(C, R.fe.oneTwoX) && fitSame(F, R.fe.oneTwoX) && !/held the same/.test(await text('[data-ec="fe-plain"]')), { C, F }); }
    await q('[data-do="undo"]').click(); await settle(700);
    { const xs = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ec-x]')].filter(i => i.checked).map(i => i.dataset.ecX));
      ok('Undo brings the predictor back (investment and the oil price), the result of that setting shown again as logged', JSON.stringify(xs) === JSON.stringify(['investment_pct_gdp', 'oil_price_usd']), xs); }
    // ---------- numeric firm ids, quarters ----------
    await open(SET('firm'));
    { const rd = await text('[data-ec="read"]'), sh = await ev(() => window.__sdtWorkspace.A().state.shape);
      ok('numeric firm ids and quarters: read as a balanced panel (20 firms × 12 quarters), not one column per group', sh === 'series' && /Panel data: 20 firms \(firm_id\) × 12 quarters \(quarter, 2019Q1 to 2021Q4\)/.test(rd) && /balanced \(every firm at every quarter\)/.test(rd), { sh, rd }); }
    await q('[data-do="ec-fe-on"]').click(); await settle(600); await q('[data-do="ec-fe-show"]').click(); await settle(800);
    { const C = await coefs(), F = await fit(); ok('…firm fixed effects = statsmodels', feSame(C, R.firm.one) && fitSame(F, R.firm.one), { C, F }); }
    await q('[data-ec="tfe"]').check(); await settle(600); await q('[data-do="ec-fe-show"]').click(); await settle(800);
    { const C = await coefs(), F = await fit(); ok('…firm and quarter fixed effects = statsmodels (balanced: no plain-sentence range)', feSame(C, R.firm.two) && fitSame(F, R.firm.two) && /\(balanced\)/.test(await text('[data-ec="fe-plain"]')), { C, F }); }
    // ---------- treated states, the start chosen ----------
    await open(SET('did'));
    { const rd = await text('[data-ec="read"]');
      ok('treated states without a before/after column: read and said (7 of 18 treated, the start asked for); difference-in-differences offered, fixed effects not (nothing changes within a state but the outcome)', /treated, the same in every row of a state, marks 7 states as treated \(11 control\)\. No column says when the treatment started/.test(rd) && await has('[data-do="ec-did-on"]') && !(await has('[data-do="ec-fe-on"]')), rd); }
    const line0 = await props();
    await q('[data-do="ec-did-on"]').click(); await settle(600);
    { const fl = await text('[data-warn="ec-did"]'), o = await props();
      ok('…on: the start is asked, never guessed: no estimate, no Show results, the plot still a line per state, unshaded', /To estimate: choose when the treatment started/.test(fl) && !(await has('[data-do="ec-did-show"]')) && o.colGroup === line0.colGroup && o.colGroup === 'state' && !o.xbands, { fl, g: o.colGroup, xb: o.xbands }); }
    await q('select[aria-label="Treatment starts in"]').selectOption('2016'); await settle(700);
    { const o = await props(), cap = await text('[data-caption="1"]');
      ok('the start chosen (2016): the plot becomes the mean of the treated and the control states, the time after the start shaded (2015.5 to 2020.5), its caption says so', o.colGroup === 'group' && o.order === 'treated\ncontrol' && o.xbands === '2015.5 to 2020.5: after the start (2016)' && o.colSubject === '' && o.err === 'ci95' && /^Lines: the mean employment_rate of the 7 treated and the 11 control states at each year; band: 95% confidence interval of the mean \(t distribution\); dots: each row; shaded: from 2016 on/.test(cap), { g: o.colGroup, xb: o.xbands, cap }); }
    ok('…nothing logged before Show results', !(await log()).some(e => e.kind === 'did'), null);
    await q('[data-do="ec-did-show"]').click(); await settle(800);
    { const V = await didVals(); ok('…the estimate, clustered SE, t, p and 95% interval (t on 17 df), the four means with their n, the means before the start, their gap and its slope = statsmodels / pandas / NumPy', didSame(V, R.did.res), V); }
    { const pl = await text('[data-ec="did-plain"]'), tr = await text('[data-ec="did-trend"]'), cav = await text('[data-ec="did-caveat"]'), me = await text('[data-ec="did-methods"]'), all = await text('[data-ec="did"]');
      ok('…in plain words, the look before the start plainly (from … to …, per year), the parallel-trends caveat named as an assumption; no pass or fail word', /^Comparing the years before 2016 with those from 2016 on, employment_rate in the treated states changed by 2\.52\d* more than in the control states/.test(pl) && /^Before 2016 the gap went from/.test(tr) && /per year on a straight line through the gaps/.test(tr) && /parallel trends\)\. That is an assumption: the data cannot prove it/.test(cav) && /CR1/.test(me) && !/\b(pass|passed|fail|failed|violated|satisfied)\b/i.test(all), { pl, tr, cav }); }
    await full('econ3-did');
    await q('[data-do="plot"]').first().click(); await settle(1200);
    { const P = await ev(() => (fig.get().objects || []).filter(o => o.type === 'dplot' && o.kind === 'line' && o.dataSet === 'made-up-did.csv').map(o => ({ xb: o.xbands, g: o.colGroup, svg: drawDplot(o) })));
      ok('…put in the figure: the group means with the time after the start shaded and labeled, drawn by the editor', P.length === 1 && P[0].g === 'group' && P[0].xb === '2015.5 to 2020.5: after the start (2016)' && /data-dp-bands="1"/.test(P[0].svg) && />after the start \(2016\)</.test(P[0].svg), P.map(p => [p.g, p.xb])); }
    await q('select[aria-label="Treatment starts in"]').selectOption('2014'); await settle(1200);
    { const P = await ev(() => (fig.get().objects || []).filter(o => o.type === 'dplot' && o.kind === 'line' && o.dataSet === 'made-up-did.csv').map(o => o.xbands));
      ok('another start (2014): the placed plot follows (2013.5 to 2020.5)', P.length === 1 && P[0] === '2013.5 to 2020.5: after the start (2014)', P); }
    await q('[data-do="ec-did-show"]').click(); await settle(800);
    { const V = await didVals(), L = (await log()).filter(e => e.kind === 'did'), RP = await replay();
      ok('…its estimate = statsmodels; both results logged (kind did, the start chosen) and computed again by the replay', didSame(V, R.did.res2014) && L.length === 2 && L[1].did.how === 'chosen' && L[1].did.start === 2014 && /difference-in-differences: employment_rate, the treated states named in treated, the start chosen by you, start 2014/.test(L[1].body) && RP.length === 2 && RP.every(r => r[1] === 'same'), { V, L, RP }); }
    // (fudata) only the plot it was switched on for shows the group means: a second line plot keeps a line per state, and says where the means are
    const pid0 = await shownPlot(), lab0 = await ev(() => { const i = document.querySelector('.sdt[data-tab="workspace"] [data-ec="didplot"]'); return i ? i.parentElement.textContent : ''; });
    if (await q('button[data-do="plot-more"]').count()) await q('button[data-do="plot-more"]').click();   // (round plotstyle) the guided view keeps Duplicate under More
    await q('button[data-do="plot-dup"]').click(); await settle(900);
    { const pid1 = await shownPlot(), o1 = await props(), o0 = await props(pid0), note = await text('[data-ec="did-elsewhere"]'), cap = await text('[data-caption="1"]');
      ok('a second line plot (Duplicate) while the difference-in-differences is on: it keeps a line per state, unshaded, its caption a plain time course; the first still shows the group means; the second says where they are (fudata)', pid1 && pid1 !== pid0 && o1.colGroup === 'state' && !/after the start/.test(o1.xbands || '') && o0.colGroup === 'group' && /after the start \(2014\)/.test(o0.xbands) && /^The difference-in-differences draws the group means in the plot “Time course”; this plot keeps a line per state\.$/.test(note) && !/^Lines: the mean/.test(cap) && / Plot the group means in “Time course”/.test(lab0), { pid0, pid1, g1: o1.colGroup, g0: o0.colGroup, note, cap: cap.slice(0, 120), lab0 }); }
    await q('[data-do="plot"]').first().click(); await settle(1200);
    { const P = await ev(() => (fig.get().objects || []).filter(o => o.type === 'dplot' && o.kind === 'line' && o.dataSet === 'made-up-did.csv').map(o => [o.colGroup, o.xbands || '']));
      ok('…put in the figure too: the figure holds the group means (the first plot) and a line per state (the second), each as its own plot', P.length === 2 && P.some(p => p[0] === 'group' && /after the start \(2014\)/.test(p[1])) && P.some(p => p[0] === 'state' && !/after the start/.test(p[1])), P); }
    await q('[data-plot="' + pid0 + '"]').click(); await settle(700);
    await q('[data-ec="didplot"]').uncheck(); await settle(800);
    { const o = await props(); ok('“Plot the group means” off: the plot is a line per state again', o.colGroup === 'state' && !/after the start/.test(o.xbands || ''), [o.colGroup, o.xbands]); }
    // ---------- a before/after column ----------
    await open(SET('didpost'));
    { const rd = await text('[data-ec="read"]'); ok('a before/after column: read and said (post is 0 before 2018 and 1 from then on)', /treated, the same in every row of a county, marks 6 counties as treated \(9 control\); post is 0 before 2018 and 1 from then on\./.test(rd), rd); }
    await q('[data-do="ec-did-on"]').click(); await settle(600); await q('[data-do="ec-did-show"]').click(); await settle(800);
    { const V = await didVals(); ok('…the estimate without a question = statsmodels (a negative effect said as “less”)', didSame(V, R.didpost.res) && / changed by 1\.37\d* less than/.test(await text('[data-ec="did-plain"]')), V); }
    // ---------- a policy in force ----------
    await open(SET('didforce'));
    { const rd = await text('[data-ec="read"]'); ok('a policy in force (0, then 1 from 2015 in 6 regions): read as treated and control, before and from 2015', /policy turns from 0 to 1 in 2015 in 6 regions \(treated\) and stays 0 in the other 8 \(control\)/.test(rd), rd); }
    await q('[data-do="ec-did-on"]').click(); await settle(600); await q('[data-do="ec-did-show"]').click(); await settle(800);
    { const V = await didVals(); ok('…the estimate = statsmodels', didSame(V, R.didforce.res), V); }
    // ---------- a start column ----------
    await open(SET('didevent'));
    { const rd = await text('[data-ec="read"]'), o = await ev(() => window.__sdtWorkspace.A().state.series.val);
      ok('a start column (reform_year, blank where never reformed): read and said; the line plot shows the test score, never the start year', /reform_year holds each school’s start, blank where never treated: 7 schools treated, all from 2017, and 9 control\./.test(rd) && o === 'test_score', { rd, o }); }
    await q('[data-do="ec-did-on"]').click(); await settle(600); await q('[data-do="ec-did-show"]').click(); await settle(800);
    { const V = await didVals(); ok('…the estimate = statsmodels', didSame(V, R.didevent.res), V); }
    // ---------- staggered starts ----------
    await open(SET('stagger'));
    await q('[data-do="ec-did-on"]').click(); await settle(600);
    { const fl = await text('[data-warn="ec-did"]'); ok('starts at different times (2014 for 3 districts, 2017 for 3): said, no 2 × 2 estimate, no Show results', /No 2 × 2 estimate: the treated districts start at different times \(2014: 3, 2017: 3\)/.test(fl) && !(await has('[data-do="ec-did-show"]')), fl); }
    // ---------- the settings are kept ----------
    await open(SET('didpost'));
    { const V = await didVals(), L = (await log()).filter(e => e.kind === 'did'); ok('the data set opened again: the difference-in-differences and its result are back, with no new log entry', didSame(V, R.didpost.res) && L.length === 1, { L: L.length }); }
    await full('econ3-didpost');
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 28, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
