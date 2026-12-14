// The Data workspace on tables from more fields, part 4 (round datalab10, 2026-12-10; decision 16, round 4: OFFER, not takeover): polls and
// elections, linguistics, business and finance, demography, geography, astronomy, quality control and computer science. A step file for the checks'
// Playwright runner (shot.js), at W=1366 H=768, on a fresh figures folder. The tables are made up: ref-fields4.json holds them (written into data/
// here) and what SciPy, statsmodels, pandas and NumPy compute on them (make-ref-fields4.py). Each step opens the data set as a person would (the
// list's Open button) and reads the page's state.
// Decision 16: every reading this round added is OFFERED in "What SiliCoDraw read" (a question with one button, [data-ask="dl"] [data-dl=kind]);
// the first reading is the one the program gave before. Pressing the button is a logged setup step (Undo, Redo, the log, reopening keep it), and
// "Read it as before" takes it back. What each step proves:
// - a poll (respondent, region, age group, age, weight, answer): the first reading as before (no weight); the weight offered; pressed: a survey
//   weight, the answers counted by region, the weighted shares = pandas, said; Undo and Redo, reopening, and Read it as before
// - votes per district and party: as before, the election count offered; pressed: a count table (district the rows), shares = pandas, a whole
//   count said; the log records the accepted reading
// - run times of methods on data sets: time_s offered as a measured duration; pressed: time_s the value, the data set the unit; Friedman and the
//   repeated-measures ANOVA = SciPy, statsmodels and NumPy
// - training curves: epoch offered as the time; pressed: a line per run over the epochs, no test; said
// - a confusion matrix written as counts (a note, no change of reading): accuracy, recall and precision per class = NumPy; said
// - stations with latitude and longitude: coordinates offered; pressed: never the value, elevation the x (Pearson = SciPy); a map said not built
// - a latitudinal gradient: pressed, richness against latitude first, said why; Pearson and the slope = SciPy
// - a light curve in magnitudes (a note): two measurements with error bars; smaller is brighter said
// - production batches: no takeover; the QC chart offered (one button, no second QC button); pressed, the chart is on; Read it as before
// - a cohort retention table and daily prices: offered; pressed, a line per cohort over the months since the start / the volume out of the lines
// - word frequencies, population by age and sex, deaths and population, reaction times per item, an A/B test and sales: as before, no offer
// - the second and third reviews' ordinary tables: each keeps its reading, gets no wrong note and no offer that is not plausible (also lab guards)
// - at most two offers at once, the rest under More readings… (a toggle that says whether it is open, and closes again); the offers at a phone's
//   width (390 px) without a sideways scroll
// - (round 6) a unit and a test chosen by hand come back with Read it as before; stacked readings survive opening the data set again; a plot placed
//   under an accepted reading keeps what it showed when it is taken back (flagged in the figure's check and the placed list), and follows again
// - (round 9) a 20,000-row election table: the reading first, the offers after it, and the offer still works; in All options the box says the
//   count notes (margins left out, the full count)
// - (round 7) that plot's own panel in the figure says it no longer fits; a party that is the sum of the others is kept and asked about, and Leave it
//   out excludes its rows by hand (logged; Undo)
// - (round 5) two readings stacked: both listed, each way back named for its reading, no coordinates note on the count table; taking back the first
//   leaves the second, taking back both gives the first reading again
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-fields4.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const KEYS = ['poll', 'election', 'benchmark', 'training', 'confusion', 'stations', 'lightcurve', 'batches', 'retention', 'prices', 'words', 'agesex', 'deaths', 'rtitems', 'abtest', 'sales', 'gradient'], SETS = {};
  for (const k of KEYS) { SETS[k] = 'made-up-' + k + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv); }
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const calm = async () => (await q('[data-calm="reading"]').first().textContent().catch(() => '')) || '';
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), O = X.testOffer(st, C), P = X.plotSuggest(st, C);
    let xt = null; try { const x = X.xtOf(T, st); if (x) { const K = X.xtStats(T, x, null); xt = { row: x.row, col: x.col, count: x.count, trials: x.trials, R: K.X.R, K: K.X.K, t: K.X.t, chi2: K.chi && K.chi.stat, p: K.chi && K.chi.p, df: K.chi && K.chi.df }; } } catch (e) { xt = { error: String(e) }; }
    let xy = null; try { const a = X.xyOf(T, st); if (a) { const S = X.xyStats(X.xyPoints(T, st, a, C.excluded)); xy = { x: a.x, y: a.y, ey: a.ey, r: S && S.pearson && S.pearson.r, p: S && S.pearson && S.pearson.p, slope: S && S.lin && S.lin.slope, gradient: !!a.gradient }; } } catch (e) { xy = { error: String(e) }; }
    return { st: { shape: st.shape, group: st.group, value: st.value, subject: st.subject, wcols: st.wcols, cch: st.cch, time: st.roles && st.roles.time, weight: st.roles && st.roles.weight, coords: st.roles && st.roles.coords, series: st.series ? { form: st.series.form, id: st.series.id, cols: st.series.cols, rel: st.series.rel, apart: st.series.apart } : null, cols: st.cols || [] },
      offer: { main: O.main, kind: O.kind }, plots: P.best.map(b => b.k), order: C.order, rowsN: C.rowsN, kind: C.S && C.S.kind, nRows: C.rows.length, notes: X.fieldNotes(T, st).map(n => n.k), reading: X.readingText(st, C), xt, xy,
      reg: !!X.regOf(T, st), wt: (X.weightOf(T) || {}).col || '', rr: X.readRoles(T), conf: X.confCountOf(T), head: T.head.slice(), comp: C.T.cols.filter(c => c.computed).map(c => ({ name: c.name, num: c.num })) }; });
  const testP = (test) => ev(t => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, Object.assign({}, st, { test: { test: t, compare: 'all', correct: 'holm' } })); const a = C.results && C.results.all; const o = a && (a.overall || (a.rows && a.rows[0])); return o ? { stat: o.stat != null ? o.stat : (o.t != null ? o.t : o.F), p: o.p, F: o.F } : null; }, test);
  // (decision 16) the offers on screen, a press, the last undo step's label
  const shown = () => ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ask="dl"] [data-dl]')].map(e => e.getAttribute('data-dl') + (e.getAttribute('data-dl-on') === '1' ? ':on' : '')));
  const press = async (k, on = true) => { await q('[data-do="' + (on ? 'dl-on-' : 'dl-off-') + k + '"]').first().click(); await settle(700); };
  const last = () => ev(() => { const W = window.__sdtWorkspace.W(); const u = W.undo[W.undo.length - 1]; return u ? u.label : ''; });
  const dlOf = () => ev(() => Object.keys(window.__sdtWorkspace.A().state.dl || {}).sort().join(','));
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- a poll with a survey weight (offered) ----------
    await open(SETS.poll);
    { const I = await info(), S = await shown();
      ok('a poll: the first reading is the one before (no survey weight); "weight" is offered as a survey weight, one button', !I.wt && !I.notes.includes('weight') && S.join() === 'wt' && await q('[data-do="dl-on-wt"]').count() === 1, { I, S }); }
    await press('wt');
    { const I = await info(), c = await calm(), L = await last(), S = await shown(), W = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, x = X.xtOf(T, st), K = X.xtStats(T, x, null), M = X.xtWeighted(T, x, null, X.weightOf(T).col, K.X); return { R: K.X.R, K: K.X.K, M, row: x.row, col: x.col, chi2: K.chi && K.chi.stat, p: K.chi && K.chi.p }; });
      ok('…pressed: a logged setup step; weight is a survey weight (never the value), the answers counted by region; Read it as before is there', I.wt === 'weight' && I.st.value === 'vote_intention' && I.st.group === 'region' && W.row === 'region' && W.col === 'vote_intention' && /^reading: weight used as a survey weight/.test(L) && S.join() === 'wt:on' && await q('[data-do="dl-off-wt"]').count() === 1, { I: I.st, L, S, W: { row: W.row, col: W.col } });
      const shOk = W.R.every((r, i) => { const tot = W.M[i].reduce((a, b) => a + b, 0); return W.K.every((k, j) => near(W.M[i][j] / tot, R.poll.weighted_share[r][k], 1e-9)); });
      ok('…the weighted share of each answer in each region = pandas (sum of the weights / the region\'s total weight); unweighted chi-square = SciPy; the calm view says why', shOk && near(W.chi2, R.poll.chi2_unweighted.stat, 1e-9) && near(W.p, R.poll.chi2_unweighted.p, 1e-7) && /weight is read as a survey weight because it sits beside a respondent column/.test(c), { W, c }); }
    { await q('[data-do="undo"]').first().click(); await settle(700); const U = await info(), du = await dlOf();
      await q('[data-do="redo"]').first().click(); await settle(700); const D = await info(), dd = await dlOf();
      await open(SETS.election); await open(SETS.poll); const O = await info(), dO = await dlOf();
      ok('…Undo takes it back (no weight, the first reading: datalab12, item 4, the answers counted by region unweighted while the weight question is pending), Redo puts it again, and reopening the data set keeps it', !U.wt && U.st.value === 'vote_intention' && U.st.group === 'region' && du === '' && D.wt === 'weight' && dd === 'wt' && O.wt === 'weight' && O.st.value === 'vote_intention' && dO === 'wt', { U: U.st, D: D.st, O: O.st, du, dd, dO }); }
    await press('wt', false);
    { const I = await info(), L = await last(), S = await shown();
      ok('…Read it as before: the first reading again (datalab12, item 4: unweighted), logged as taken back; the offer is back', !I.wt && I.st.value === 'vote_intention' && I.st.group === 'region' && (await dlOf()) === '' && /taken back \(read as before\)$/.test(L) && S.join() === 'wt', { I: I.st, L, S }); }

    // ---------- election results (offered) ----------
    await open(SETS.election);
    { const I = await info(), S = await shown();
      ok('votes per district and party: the first reading as before (district measured under each party); the election count offered', I.st.value === 'votes' && I.st.subject === 'district' && S.join() === 'elect', { st: I.st, S }); }
    await press('elect');
    { const I = await info(), c = await calm(), sh = I.xt && I.xt.R.every((r, i) => { const tot = I.xt.t[i].reduce((a, b) => a + b, 0); return I.xt.K.every((k, j) => near(I.xt.t[i][j] / tot, R.election.share[r][k], 1e-12)); });
      ok('…pressed: a count table (district the rows, party the outcome, votes the counts), no unit, no test on the votes as measurements',
        I.st.group === 'district' && I.st.value === 'party' && !I.st.subject && I.xt && I.xt.count === 'votes' && !I.offer.main.some(t => ['rmanova', 'friedman', 'paired', 'anova'].includes(t)) && I.plots[0] === 'stack', I);
      ok('…each party\'s share of each district\'s votes = pandas; the calm view says a whole count makes a chi-square p say little', sh && near(I.xt.chi2, R.election.chi2.stat, 1e-9) && /counted in full/.test(c) && I.notes.includes('bigcounts'), { xt: I.xt, c });
      await q('[data-pan="plot"]').first().scrollIntoViewIfNeeded().catch(() => {}); await settle(300); await shot('fields4-election'); }

    // ---------- a benchmark (time_s offered as a measured duration) ----------
    await open(SETS.benchmark);
    { const I = await info(), S = await shown();
      ok('run times of methods on data sets: the first reading as before (time_s read as a time); time_s offered as a measured duration', I.st.time === 'time_s' && S.join() === 'dur', { st: I.st, S }); }
    await press('dur');
    { const I = await info(), F = await testP('friedman'), A = await testP('rmanova');
      ok('…pressed: the data set is the unit, methods compared within data sets; time_s is the value (not a time axis), run is no value',
        I.st.subject === 'dataset' && I.st.group === 'method' && I.st.value === 'time_s' && !I.st.time && I.kind === 'crossed' && ['rmanova', 'friedman'].includes(I.offer.main[0]), I.st);
      await q('[data-do="calm-run"]').first().click().catch(() => {}); await settle(900);
      const Lg = await ev(() => (window.__sdtWorkspace.A().log || []).map(e => e.body || '').filter(t => /readings accepted/.test(t)));
      ok('…the accepted reading is part of the setup: shown with the first result, the log says so', Lg.some(t => /readings accepted: a measured duration/.test(t)), Lg);
      ok('…Friedman on the data-set means = SciPy; the repeated-measures ANOVA\'s F = statsmodels AnovaRM, its Greenhouse–Geisser p = NumPy and SciPy', F && A && near(F.stat, R.benchmark.friedman.stat, 1e-9) && near(F.p, R.benchmark.friedman.p, 1e-7) && near(A.F != null ? A.F : A.stat, R.benchmark.rmanova.F, 1e-7) && near(A.p, R.benchmark.rmanova.p_gg, 1e-6), { F, A, ref: R.benchmark }); }

    // ---------- training curves (epoch offered as the time) ----------
    await open(SETS.training);
    { const I0 = await info(), S = await shown(); await press('epoch'); const I = await info(), c = await calm();
      ok('training curves: as before at first, epoch offered as the time; pressed: a line per run over the epochs, no test across the epochs; said', !I0.st.time && S.join() === 'epoch' && I.st.group === 'run' && I.st.time === 'epoch' && I.kind === 'timerows' && !I.offer.main.length && I.plots[0] === 'line' && /one run, followed over epoch/.test(c), { I0: I0.st, S, I: I.st, c }); }

    // ---------- a confusion matrix ----------
    await open(SETS.confusion);
    { const I = await info(), c = await calm(), K = I.conf;
      ok('a confusion matrix written as counts: accuracy, recall and precision per class = NumPy', K && K.n === R.confusion.n && near(K.acc, R.confusion.acc, 1e-12) && K.recall.every((v, i) => near(v, R.confusion.recall[i], 1e-12)) && K.precision.every((v, i) => near(v, R.confusion.precision[i], 1e-12)), K);
      ok('…the calm view names it a confusion matrix with the accuracy (83.8%) and says the chi-square does not measure the classifier', /A confusion matrix/.test(c) && /83\.8% on the diagonal/.test(c) && /does not measure how good the classifier is/.test(c), c); }

    // ---------- stations with coordinates (offered) ----------
    await open(SETS.stations);
    { const I = await info(), S = await shown();
      ok('stations: the first reading as before (latitude the value); the coordinates offered', I.st.value === 'latitude' && S.join() === 'coords', { st: I.st, S });
      await q('[data-ask="dl"]').first().scrollIntoViewIfNeeded().catch(() => {}); await settle(300); await shot('fields4-offer'); }
    await press('coords');
    { const I = await info(), c = await calm();
      ok('…pressed: latitude and longitude are coordinates (never the value, still predictors in the regression); elevation and rainfall the scatter', (I.rr.coords || []).join() === 'latitude,longitude' && I.notes.includes('coords') && !['latitude', 'longitude'].includes(I.st.value) && I.reg && I.xy && [I.xy.x, I.xy.y].sort().join() === 'elevation_m,rainfall_mm' && !I.xy.gradient, I);
      ok('…Pearson\'s r and p of rainfall against elevation = SciPy; the calm view says a map is not built and that the value can be plotted or modeled against latitude or longitude', near(I.xy.r, R.stations.pearson.r, 1e-9) && near(I.xy.p, R.stations.pearson.p, 1e-6) && /cannot draw a map yet; you can plot or model the value against latitude or longitude/.test(c) && !/a gradient/.test(c), { xy: I.xy, c }); }

    // ---------- a latitudinal gradient (coordinates offered) ----------
    await open(SETS.gradient);
    await press('coords');
    { const I = await info(), c = await calm();
      ok('a latitudinal gradient, pressed: species richness the value; the first scatter is richness against latitude, said why', (I.rr.coords || []).join() === 'latitude,longitude' && I.st.value === 'species_richness' && I.xy && I.xy.x === 'latitude' && I.xy.y === 'species_richness' && I.xy.gradient && /The two measurements shown are species_richness against latitude \(a gradient\), since species_richness is the only other column of numbers/.test(c), { I, c });
      ok('…Pearson\'s r and p, and the least-squares slope of richness on latitude = SciPy', near(I.xy.r, R.gradient.pearson.r, 1e-9) && near(I.xy.p, R.gradient.pearson.p, 1e-6) && near(I.xy.slope, R.gradient.lin.slope, 1e-9), I.xy); }

    // ---------- a light curve ----------
    await open(SETS.lightcurve);
    { const I = await info(), c = await calm();
      ok('a light curve: magnitude against the date with error bars; the reading says smaller magnitudes are brighter and the axis cannot be reversed yet', I.xy && I.xy.y === 'mag_v' && I.xy.ey === 'mag_v_err' && I.plots[0] === 'scatter' && /smaller numbers are brighter/.test(c) && I.notes.includes('magnitude'), { I, c });
      await q('[data-pan="plot"]').first().scrollIntoViewIfNeeded().catch(() => {}); await settle(300); await shot('fields4-lightcurve'); }

    // ---------- production batches (the QC chart offered) ----------
    await open(SETS.batches);
    { const I = await info(), c = await calm(), S = await shown(), qn = await q('[data-do="cch-on"]').count();
      ok('production batches: no takeover (the QC chart is not on); the QC chart offered in the reading, comparing batches named as the other reading, with no second QC button', !(I.st.cch && I.st.cch.on) && S.join() === 'cch' && qn === 0 && /the order of production/.test(await q('[data-dl-say="cch"]').first().textContent()), { st: I.st, S, qn }); }
    await press('cch');
    { const I = await info(), S = await shown(), L = await last();
      await press('cch', false); const J = await info();
      ok('…pressed: the QC chart is on (a logged step); Read it as before switches it off', I.st.cch && I.st.cch.on && S.join() === 'cch:on' && /^QC chart: on/.test(L) && !(J.st.cch && J.st.cch.on), { I: I.st.cch, S, L, J: J.st.cch }); }

    // ---------- a cohort retention table (offered) ----------
    await open(SETS.retention);
    { const I0 = await info(), S = await shown(); await press('rel'); const I = await info(), c = await calm();
      ok('a cohort retention table: as before at first (one row per cohort, columns as series), periods since each start offered; pressed: a line per cohort over the months since the start (21 points, blanks left out), users out of the lines; said', !(I0.st.series && I0.st.series.rel) && S.join() === 'rel' && I.st.shape === 'series' && I.st.series && I.st.series.rel === 'month' && I.st.series.id === 'cohort' && (I.st.series.apart || []).join() === 'users' && I.nRows === R.retention.points && I.plots[0] === 'line' && /counted from each row/.test(c), { I0: I0.st.series, S, st: I.st, n: I.nRows, c }); }

    // ---------- daily prices (offered) ----------
    await open(SETS.prices);
    { const I0 = await info(), S = await shown(); await press('ohlc'); const I = await info(), c = await calm();
      ok('daily prices: as before at first (volume one of the lines), volume out of the price lines offered; pressed: open, high, low and close as lines, the volume out (said)', (I0.st.series.cols || []).includes('volume') && S.join() === 'ohlc' && I.st.shape === 'series' && I.st.series && I.st.series.cols.join() === 'open,high,low,close' && (I.st.series.apart || []).join() === 'volume' && I.plots[0] === 'line' && /volume is on another scale/.test(c), { I0: I0.st.series, S, st: I.st, c }); }

    // ---------- word frequencies ----------
    await open(SETS.words);
    { const I = await info(), c = await calm();
      ok('word frequencies: a bar per word, no test; the rank is said to be the order of the counts', I.plots[0] === 'bar' && !I.offer.main.length && /rank is the order of frequency/.test(c), { I, c }); }

    // ---------- population by age and sex ----------
    await open(SETS.agesex);
    { const I = await info();
      ok('population by age band and sex: a count table (age bands by sex), never a paired test of male against female; chi-square = SciPy; no whole-count note from the sex columns alone (review 2)', I.xt && I.xt.row === 'age_group' && !I.offer.main.some(t => ['paired', 'wilcoxon', 'welch'].includes(t)) && near(I.xt.chi2, R.agesex.chi2.stat, 1e-9) && I.xt.df === R.agesex.chi2.df && !I.notes.includes('bigcounts'), I); }

    // ---------- deaths and population ----------
    await open(SETS.deaths);
    { const I = await info(), c = await calm(), rc = I.comp.find(x => /per 100,000$/.test(x.name));
      ok('deaths and population by age: the rate per 100,000 of each row = pandas; age-standardized rates said not built', rc && rc.num.length === R.deaths.rate.length && rc.num.every((v, i) => near(v, R.deaths.rate[i], 1e-12)) && /age-standardized rates/.test(c), { rc, c }); }

    // ---------- reaction times per item ----------
    await open(SETS.rtitems);
    { const I = await info(), T = await testP('paired');
      ok('reaction times per item and participant: the participant is the unit, prime the condition, item never the group; paired t on participant means = SciPy', I.st.subject === 'participant' && I.st.group === 'prime' && I.st.value === 'rt_ms' && I.kind === 'crossed' && T && near(T.stat, R.rtitems.paired.stat, 1e-9) && near(T.p, R.rtitems.paired.p, 1e-6), { st: I.st, T }); }

    // ---------- an A/B test and sales ----------
    await open(SETS.abtest);
    { const I = await info();
      const rate = I.xt && I.xt.R ? I.xt.R.map((r, i) => [r, I.xt.t[i][0] / (I.xt.t[i][0] + I.xt.t[i][1])]) : [];
      ok('an A/B test: conversions out of visitors per variant (successes out of trials), no t test on the counts; the pooled conversion rate of each variant = pandas', I.offer.kind === 'trials' && I.st.group === 'variant' && !I.offer.main.some(t => ['welch', 'student', 'mannwhitney', 'paired'].includes(t)) && rate.length === 2 && rate.every(([r, v]) => near(v, R.abtest.rate[r], 1e-12)), { I, rate }); }
    await open(SETS.sales);
    { const I = await info();
      ok('sales per month and product: a line per product over the months, no test', I.st.group === 'product' && I.st.time === 'month' && I.plots[0] === 'line' && !I.offer.main.length, I); }
    // ---------- tables that must keep their old reading (the review's cases) ----------
    { const M = await ev(() => { const X = window.__sdtWorkspace, rd = csv => { const P = dtParse(csv); return dtTable(P.rows, P.dec); }, out = {};
        const irr = 'id,time,value\n' + ['a', 'b', 'c'].flatMap((u, k) => [0.13, 0.52, 1.07, 2.31].map((t, j) => u + ',' + (t + k * 0.011).toFixed(3) + ',' + (5 + j + k))).join('\n');
        out.irregular = X.readRoles(rd(irr)).time;
        const tasks = 'group,task,score\n' + Array.from({ length: 24 }, (_, i) => (i % 2 ? 'patient' : 'control') + ',' + (i % 4 < 2 ? 'stroop' : 'flanker') + ',' + (50 + (i * 7) % 13)).join('\n');
        out.task = X.readRoles(rd(tasks)).unit;
        const weeks = 'mouse,' + Array.from({ length: 16 }, (_, j) => 'week_' + (j + 1)).join(',') + '\n' + Array.from({ length: 6 }, (_, i) => 'm' + (i + 1) + ',' + Array.from({ length: 16 }, (_, j) => 20 + j * 0.3 + i).join(',')).join('\n');
        out.weeks = (X.seriesOf(rd(weeks)) || {}).rel || '';
        const quake = 'time,magnitude,depth_km\n' + Array.from({ length: 12 }, (_, i) => i + ',' + (2 + (i * 3) % 5 * 0.4).toFixed(1) + ',' + (5 + i)).join('\n');
        out.quake = X.magOf(rd(quake));
        const dist = 'site,A,B,C\nA,0,4,7\nB,4,0,3\nC,7,3,0';
        out.dist = X.confCountOf(rd(dist));
        const sample = 'group,outcome,n\nA,yes,60000\nA,no,40000\nB,yes,30000\nB,no,20000', T = rd(sample), st = X.firstState(T);
        out.sample = X.fieldNotes(T, st).map(n => n.k);
        return out; });
      ok('tables that keep their old reading: irregular decimal times with a value stay the time; a between-subjects task is no unit; week_1 … week_16 of mice is no cohort table; an earthquake magnitude is no star; a distance matrix is no confusion matrix; 150,000 sampled counts get no whole-count note',
        M.irregular === 'time' && !M.task && !M.weeks && !M.quake && !M.dist && !M.sample.includes('bigcounts'), M); }
    // ---------- the second review's cases: ordinary tables that share a name with a new reading (each also a lab guard, family 25) ----------
    { const M = await ev(() => { const X = window.__sdtWorkspace, rd = csv => { const P = dtParse(csv); return dtTable(P.rows, P.dec); }, out = {};
        const look = csv => { const T = rd(csv), st = X.firstState(T); let xy = null; try { xy = X.xyOf(T, st); } catch (e) { xy = null; }
          return { value: st.value, group: st.group, shape: st.shape, wcols: st.wcols || [], cch: !!(st.cch && st.cch.on), cchBy: st.cch && st.cch.on ? Object.keys(st.cch).length : 0, notes: X.fieldNotes(T, st), wt: (X.weightOf(T) || {}).col || '', xy: xy ? [xy.x, xy.y] : null, offers: X.dlOffers(T).map(o => o.k) }; };
        const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('\n');
        out.birth = look('respondent,smoker,weight\n' + rows(30, i => 'R' + (i + 1) + ',' + (i % 3 ? 'non-smoker' : 'smoker') + ',' + (2.5 + ((i * 37) % 17) / 10).toFixed(3)));
        out.fruit = look('respondent,region,diet,weight\n' + rows(30, i => 'R' + (i + 1) + ',' + ['North', 'South', 'East'][i % 3] + ',' + ['mixed', 'vegetarian'][i % 2] + ',' + (0.4 + ((i * 29) % 31) / 10).toFixed(2)));
        out.exper = look('batch,sample,control,treated\n' + rows(24, i => (Math.floor(i / 3) + 1) + ',' + (i % 3 + 1) + ',' + (10 + ((i * 7) % 11) / 10).toFixed(2) + ',' + (12 + ((i * 5) % 13) / 10).toFixed(2)));
        out.yield = look('batch,sample,day,yield\n' + rows(40, i => (Math.floor(i / 4) + 1) + ',' + (i % 4 + 1) + ',' + (Math.floor(i / 4) * 2 + 1 + (i % 4 > 1 ? 1 : 0)) + ',' + (80 + ((i * 13) % 17) / 4).toFixed(2)));
        out.growth = look('treatment,lat,long\n' + rows(24, i => ['control', 'low N', 'high N'][i % 3] + ',' + (2 + ((i * 7) % 90) / 10).toFixed(1) + ',' + (2 + ((i * 11) % 90) / 10).toFixed(1)));
        out.site = look('site,lat,lon\n' + rows(20, i => 'Site ' + (i + 1) + ',' + (40 + ((i * 37) % 200) / 10 + 0.0013 * i).toFixed(4) + ',' + (-5 + ((i * 53) % 250) / 10 + 0.0021 * i).toFixed(4)));
        out.shift = look('species,year,decimal_latitude,decimal_longitude\n' + rows(30, i => ['Species A', 'Species B'][i % 2] + ',' + (1990 + Math.floor(i / 2)) + ',' + (50 + 0.1 * Math.floor(i / 2) + ((i * 7) % 5) / 10 + 0.0011 * i).toFixed(4) + ',' + (10 + ((i * 3) % 7) / 10 + 0.0007 * i).toFixed(4)));
        out.reads = look('gene,male,female\n' + rows(12, i => 'gene' + (i + 1) + ',' + (20000 + i * 5000) + ',' + (25000 + i * 4000)));
        out.quake = look('event,mag_local,depth_km\n' + rows(20, i => 'E' + (i + 1) + ',' + (1.5 + (i * 0.2)).toFixed(1) + ',' + (2 + i * 1.3).toFixed(1)));
        out.votes = look('subject,condition,votes\n' + rows(36, i => 's' + (Math.floor(i / 3) + 1) + ',' + ['A', 'B', 'C'][i % 3] + ',' + (3 + (i * 7) % 9)));
        out.cooc = X.confCountOf(rd('label,oak,beech,pine\noak,12,5,2\nbeech,5,9,1\npine,2,1,7'));
        out.obs = X.confCountOf(rd('observed,cat,dog\ncat,30,4\ndog,6,25'));
        out.truel = X.confCountOf(rd('true label,cat,dog\ncat,30,4\ndog,6,25'));
        out.lens = X.magOf(rd('lens,mag_x,focal_mm\n' + rows(10, i => 'L' + i + ',' + (2 + i) + ',' + (20 + i * 5))));
        out.bandv = X.magOf(rd('mjd,mag_v\n' + rows(10, i => (60000 + i) + ',' + (12 + i / 10).toFixed(2))));
        return out; });
      const K = o => o.notes.map(n => n.k), T = (o, k) => (o.notes.find(n => n.k === k) || {}).text || '';
      ok('review 2, weights: birth weight beside a respondent column stays the value, never a survey weight, and none is offered; kg of fruit never applied (round 11h: beside a respondent column with diet by region it gets the neutral weight question only; datalab12, item 4: while that question is pending, diet is counted by region first)',
        M.birth.value === 'weight' && !M.birth.wt && !K(M.birth).includes('weight') && !M.birth.offers.length && M.fruit.value === 'diet' && M.fruit.group === 'region' && !M.fruit.wt && M.fruit.offers.join() === 'wt', { birth: M.birth, fruit: M.fruit });   // (review 3) a mean of 3.3 kg is never applied; (round 11h, the coordinator's decision) the press would give diet by region weighted, so it is asked about
      ok('review 2, batches: control and treated in 8 batches × 3 is no QC chart and none is offered; batch, sample, day, yield: the QC chart offered, not switched on',
        !M.exper.cch && !M.exper.offers.includes('cch') && !M.yield.cch && M.yield.offers.includes('cch'), { exper: M.exper, yield: M.yield });
      ok('review 2, coordinates: lat and long beside a treatment are no coordinates; site, lat, lon alone gets no coordinate note; species, year and coordinates keep latitude as the value (species the group), the year never the outcome',
        !K(M.growth).includes('coords') && !K(M.site).includes('coords') && ![M.growth, M.site, M.shift].some(o => o.offers.includes('coords')) && M.shift.value === 'decimal_latitude' && M.shift.group === 'species' && !K(M.shift).includes('coords') && !(M.shift.xy && M.shift.xy[1] === 'year'), { growth: M.growth, site: M.site, shift: M.shift });
      ok('review 2, counts, magnitudes, matrices: votes cast in a task (subject × condition) keep the repeated reading; reads per gene in male and female get no whole-count note; mag_local and mag_x are no star; mag_v beside mjd is; a symmetric matrix and a bare "observed" are no confusion matrix; "true label" is',
        M.votes.value === 'votes' && M.votes.group === 'condition' && !K(M.reads).includes('bigcounts') && !K(M.quake).includes('magnitude') && !M.lens && !!M.bandv && !M.cooc && !M.obs && !!M.truel, M); }
    // ---------- the third review's cases (each also a lab guard, dev/data-lab/guards.json) ----------
    { const M = await ev(() => { const X = window.__sdtWorkspace, rd = csv => { const P = dtParse(csv); return dtTable(P.rows, P.dec); }, rows = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('\n');
        const look = csv => { const T = rd(csv), st = X.firstState(T); return { value: st.value, group: st.group, subject: st.subject, notes: X.fieldNotes(T, st).map(n => n.k + ': ' + n.text), offers: X.dlOffers(T).map(o => o.k) }; };
        return {
          guests: look('guest,party,votes\n' + rows(36, i => 'g' + (Math.floor(i / 3) + 1) + ',' + ['pirate', 'princess', 'space'][i % 3] + ',' + (1 + (i * 5) % 9))),
          jd: look('participant,jd,magnitude\n' + rows(30, i => 'p' + (i + 1) + ',' + (1 + (i * 3) % 7) + ',' + (2 + (i * 7 % 30) * 0.12).toFixed(1))),
          code: look('participant_code,lat,long,accuracy\n' + rows(24, i => 'P' + (i + 1) + ',' + (20 + 7 * (i % 6)) + ',' + (100 + 11 * (i % 6) + i) + ',' + (0.6 + 0.15 * (i % 2) + i * 0.003).toFixed(3))),
          games: look('runner,rank,games,time_s\n' + rows(10, i => 'R' + (i + 1) + ',' + (i + 1) + ',3,' + (600 + 7.5 * i + (i % 3) * 0.4).toFixed(1))),   // (round 5) not evenly spaced: an evenly spaced column is the row order, no rank note
          stomata: look('date,open,close,high,low,volume\n' + rows(20, i => '2024-05-' + String(i + 1).padStart(2, '0') + ',' + (6 + (i % 4) * 0.5).toFixed(1) + ',' + (2 + (i % 3) * 0.3).toFixed(1) + ',' + (20 + i) + ',' + (10 + i % 4) + ',' + (250 + 12 * i))),
          cells: look('age,deaths,population\nday 1,120,500000\nday 3,300,480000\nday 5,800,450000\nday 7,2100,400000\nday 9,5000,350000'),
          body: look('respondent,region,weight\n' + rows(20, i => 'R' + (i + 1) + ',' + 'NS'[i % 2] + ',' + (60 + (i * 7) % 30).toFixed(1))) }; });
      const K = o => o.notes.map(n => n.split(':')[0]);
      ok('review 3: guests voting for party themes keep the repeated reading (no count table, none offered); a jd score makes no magnitude a star; a participant code beside lat/long latencies makes no coordinates (none offered)',
        M.guests.value === 'votes' && M.guests.subject === 'guest' && !M.guests.offers.length && !K(M.jd).includes('magnitude') && !K(M.code).includes('coords') && !M.code.offers.length && M.code.value === 'lat', M);
      ok('review 3: rank follows time_s going up (never the constant games); stomata and air temperature are no prices; dead cells by culture age get no age-band note; a body weight in kg is no possible survey weight',
        M.games.notes.some(n => /rank is the order of time_s \(1 = the smallest\)/.test(n)) && !K(M.stomata).includes('ohlc') && !M.stomata.offers.length && !K(M.cells).includes('agerates') && !K(M.body).includes('weight') && !M.body.offers.length, M); }
    // ---------- (decision 16) at most two offers at once; the offers at a phone's width ----------
    { const csv = 'district,party,votes,latitude,longitude,site\n' + Array.from({ length: 18 }, (_, i) => 'D' + (Math.floor(i / 3) + 1) + ',P' + 'ABC'[i % 3] + ',' + (12000 + i * 1371) + ',' + (45.1234 + 0.0137 * Math.floor(i / 3)).toFixed(4) + ',' + (7.4321 + 0.0111 * Math.floor(i / 3)).toFixed(4) + ',X' + Math.floor(i / 3)).join('\n');
      fs.writeFileSync(path.join(DATA, 'data', 'made-up-crowded.csv'), csv + '\n');
      await open('made-up-crowded.csv'); const S2 = await shown();
      await ev(() => { window.__sdtWorkspace.W().dlCap = 1; });   // (a DEV setting: room for one offer, so More readings… shows with two)
      await press('elect'); await press('elect', false); const S1 = await shown(), more = await q('[data-do="dl-more"]').count();
      if (more) { await q('[data-do="dl-more"]').first().click(); await settle(500); } const S3 = await shown();
      ok('a table with two offers (an election count, coordinates) shows both, in the order of priority; with room for one, the other waits under More readings…, which shows it', S2.join() === 'elect,coords' && S1.join() === 'elect' && more === 1 && S3.join() === 'elect,coords', { S2, S1, more, S3 });
      // (round 5) More readings… is a toggle that says whether it is open, and closes again
      { const ex1 = await q('[data-do="dl-more"]').first().getAttribute('aria-expanded'); await q('[data-do="dl-more"]').first().click(); await settle(500); const S4 = await shown(), ex0 = await q('[data-do="dl-more"]').first().getAttribute('aria-expanded');
        ok('…More readings… says it is open (aria-expanded), and pressed again it closes (Fewer readings)', ex1 === 'true' && ex0 === 'false' && S4.join() === 'elect', { ex1, ex0, S4 }); }
      await ev(() => { window.__sdtWorkspace.W().dlCap = 0; window.__sdtWorkspace.W().dlMore = false; }); await open('made-up-crowded.csv');   // (drawn again with room for two)
      // (round 5) two readings stacked: both stay listed with their own way back (named for a screen reader); no coordinates note on the count table;
      // taking back the first leaves the second; taking back both gives the first reading again
      { const I0 = await info(); await press('coords'); await press('elect'); const S5 = await shown(), I5 = await info(), lab = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ask="dl"] [data-do^="dl-off-"]')].map(b => b.getAttribute('aria-label')));
        await press('coords', false); const S6 = await shown(), I6 = await info(); await press('elect', false); const I7 = await info(), d7 = await dlOf();
        ok('…two readings stacked (coordinates, then the election count): both listed, each "Read it as before" named for its reading; no coordinates note on the count table; taking back coordinates leaves the election count; taking back both gives the first reading again',
          S5.join() === 'elect:on,coords:on' && lab.join('|') === 'Read it as before: an election count|Read it as before: coordinates' && !I5.notes.includes('coords') && I5.st.value === 'party' && S6.join() === 'elect:on' && I6.st.value === 'party' && d7 === '' && JSON.stringify([I7.st.group, I7.st.value, I7.st.subject]) === JSON.stringify([I0.st.group, I0.st.value, I0.st.subject]),
          { S5, lab, n5: I5.notes, v5: I5.st.value, S6, v6: I6.st.value, d7, I0: I0.st, I7: I7.st }); }
      // (round 6) a role and a test chosen by hand, then a reading accepted and taken back: both come back (the test too)
      { await view('all'); await open('made-up-crowded.csv');   // (the test and the roles are under All options…)
        const tests = await q('select[aria-label="Test"]').first().evaluate(e => [...e.options].map(o => o.value).filter(Boolean)).catch(() => []);
        const pick = tests[1] || tests[0] || ''; if (pick) { await q('select[aria-label="Test"]').first().selectOption(pick); await settle(600); }
        const subs = await q('select[aria-label="Subject column"]').first().evaluate(e => [...e.options].map(o => o.value)).catch(() => []), I0 = await info();
        const sub = subs.find(v => v && v !== I0.st.subject && v !== 'site') || ''; if (sub) { await q('select[aria-label="Subject column"]').first().selectOption(sub); await settle(700); }
        const H = await ev(() => { const s = window.__sdtWorkspace.A().state; return { subject: s.subject, by: s.roles && s.roles.by, test: s.test && s.test.test }; });
        await press('coords'); await press('coords', false);
        const B = await ev(() => { const s = window.__sdtWorkspace.A().state; return { subject: s.subject, by: s.roles && s.roles.by, test: s.test && s.test.test }; });
        ok('(round 6) a unit and a test chosen by hand, coordinates accepted and taken back: the unit set by hand and the chosen test both come back', !!pick && !!sub && H.subject === sub && H.test === pick && JSON.stringify(B) === JSON.stringify(H), { pick, sub, H, B, tests, subs });
        await view(null); await open('made-up-crowded.csv'); }
      // (round 6) two readings stacked, the data set opened again (the snapshots kept with it), then each taken back
      { const I0 = await info(); await press('coords'); await press('elect'); await open(SETS.poll); await open('made-up-crowded.csv'); const S8 = await shown();
        await press('coords', false); const S9 = await shown(), I9 = await info(); await press('elect', false); const I10 = await info(), d10 = await dlOf();
        ok('(round 6) stacked, opened again: both still listed; taking back coordinates leaves the election count, taking back both gives the reading before both',
          S8.join() === 'elect:on,coords:on' && S9.join() === 'elect:on' && I9.st.value === 'party' && d10 === '' && JSON.stringify([I10.st.group, I10.st.value, I10.st.subject]) === JSON.stringify([I0.st.group, I0.st.value, I0.st.subject]), { S8, S9, v9: I9.st.value, d10, I0: I0.st, I10: I10.st }); }
      // (round 6) a plot placed while the election count was accepted: Read it as before leaves it as it was, flagged in the figure's check and in the
      // placed list (named by its own kind); the take-back is in the log at once; accepting again makes it follow again
      { const csv = 'ward,party,votes\n' + Array.from({ length: 18 }, (_, i) => ['North', 'South', 'East', 'West', 'Harbor', 'Hill'][Math.floor(i / 3)] + ',' + ['Red', 'Blue', 'Green'][i % 3] + ',' + (1200 + i * 376)).join('\n');
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-placed.csv'), csv + '\n'); await open('made-up-placed.csv');
        await press('elect'); const n0 = await ev(() => (window.__sdtWorkspace.A().placed || []).length);
        await q('[data-pan="plot"] button[data-do="plot"]').first().click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 10000 }); await settle(900);
        const pid = await ev(() => window.__sdtWorkspace.A().placed.slice(-1)[0].element);
        const fo = () => ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? { kind: o.kind, colGroup: o.colGroup, check: fig.check([id]).filter(r => /does not fit the reading/.test(r.msg)).map(r => r.level + ': ' + r.msg) } : null; }, pid);
        const pan = () => ev(id => { fig.select([id]); const p = document.querySelector('p.dpws'), r = p ? { flag: p.getAttribute('data-flag') || '', text: p.textContent } : null; fig.select([]); return r; }, pid);
        const P0 = await fo(), lg0 = await ev(() => (window.__sdtWorkspace.A().log || []).length), pan0 = await pan(); await press('elect', false); await settle(1200);
        const P1 = await fo(), li = await q('.dw-placed li[data-el="' + pid + '"]').first().evaluate(e => ({ flag: e.getAttribute('data-flag'), text: e.textContent })).catch(() => null), head = await q('.dw-placed-h').last().textContent().catch(() => '');
        const lg = await ev(() => (window.__sdtWorkspace.A().log || []).map(e => e.body || '')), lastLog = lg.slice(lg0).find(t => /readings taken back/.test(t)) || lg.slice(lg0).join(' | ');
        const pan1 = await pan(), sty = await q('.dw-placed li[data-el="' + pid + '"]').first().evaluate(e => { const a = getComputedStyle(e), b = e.parentNode.querySelector('li:not([data-flag="misfit"])'), c = b ? getComputedStyle(b) : null; return { bg: a.backgroundColor, border: a.borderTopWidth, other: c ? c.backgroundColor : '' }; }).catch(() => null);
        await press('elect'); await settle(1200); const P2 = await fo(), li2 = await q('.dw-placed li[data-el="' + pid + '"]').first().evaluate(e => ({ flag: e.getAttribute('data-flag'), text: e.textContent })).catch(() => null), pan2 = await pan();
        ok('(round 6) a stacked-bar plot placed under the election count: taken back, it keeps what it showed (still stacked bars), the figure\'s check and the placed list say it does not fit the reading now (named Counts); the log says taken back at once; accepted again, it follows again',
          P0 && P0.kind === 'stack' && !P0.check.length && P1 && P1.kind === 'stack' && P1.colGroup === P0.colGroup && P1.check.length === 1 && /^warn: /.test(P1.check[0]) && li && li.flag === 'misfit' && /does not fit the reading now/.test(li.text) && /Counts/.test(head)
          && /readings taken back: an election count/.test(lastLog) && P2 && !P2.check.length && li2 && li2.flag === '' && /follows the data set/.test(li2.text), { P0, P1, li, head, lastLog, P2, li2 });
        // (round 7) in the figure: the plot's panel says it no longer fits (instead of "Follows the Data workspace") while it is flagged, and follows again
        ok('(round 7) …in the figure, the plot\'s own panel says it does not fit the reading now (in place of "Follows the Data workspace"), and follows again once accepted; the placed list\'s row is drawn as a flag',
          pan0 && !pan0.flag && /^Follows the Data workspace/.test(pan0.text) && pan1 && pan1.flag === 'stop' && /does not fit the reading of the Data workspace now/.test(pan1.text) && !/^Follows/.test(pan1.text) && pan2 && !pan2.flag && /^Follows the Data workspace/.test(pan2.text)
          && sty && sty.border !== '0px' && sty.bg !== 'rgba(0, 0, 0, 0)' && sty.bg !== sty.other, { pan0, pan1, pan2, sty }); }
      // (round 7) a party that is the sum of the others (no margin name): kept and asked about once the election count is accepted; Leave it out
      // excludes its rows by hand (logged with the reason; Undo puts them back), and the count is the other parties'
      { const csv = 'District,Party,Votes\nNorth,Red,500\nNorth,Blue,500\nNorth,Gold,1000\nSouth,Red,300\nSouth,Blue,200\nSouth,Gold,500\nEast,Red,120\nEast,Blue,80\nEast,Gold,200\nWest,Red,90\nWest,Blue,60\nWest,Gold,150';
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-goldsum.csv'), csv + '\n'); await open('made-up-goldsum.csv'); await press('elect');
        const xn = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(T, x, C.excluded); return { n: K ? K.X.n : null, hand: (st.hand || []).map(h => h.row).sort((a, b) => a - b).join(','), ask: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-margask]')].map(e => e.textContent) }; });
        const M0 = await xn(), lg0 = await ev(() => (window.__sdtWorkspace.A().log || []).length);
        await q('[data-margask]').first().scrollIntoViewIfNeeded().catch(() => {}); await settle(300); await shot('fields4-margask');
        await q('[data-margask="K:Gold"] button[data-do="marg-out"], [data-margask="R:Gold"] button[data-do="marg-out"]').first().click(); await settle(1200);
        const M1 = await xn(), lg = await ev(n => (window.__sdtWorkspace.A().log || []).slice(n).map(e => e.body || ''), lg0);
        await q('[data-do="undo"]').first().click(); await settle(900); const M2 = await xn();
        ok('(round 7) a party that is the sum of the others (Gold = Red + Blue): counted (3,700) and asked "Is it a total?"; Leave it out excludes its 4 rows by hand ((round 14) in one log line, reason given), the count is 1,850; Undo counts it again',
          M0.n === 3700 && M0.ask.length === 1 && /Gold is the sum of the others for each District\. Is it a total\?/.test(M0.ask[0]) && /Leave it out/.test(M0.ask[0]) && M1.n === 1850 && M1.hand === '3,6,9,12' && !M1.ask.length
          && lg.length === 1 && /^4 rows \(Gold: rows 3, 6, 9, 12\) excluded by hand; reason: left out as a total of the others: Gold/.test(lg[0]) && M2.n === 3700 && M2.hand === '' && M2.ask.length === 1, { M0, M1, lg, M2 }); }
      // (round 9) a 20,000-row election table: the reading is drawn first, the offers come in after it (a later paint), and the offer still works
      { const D = ['Ash', 'Birch', 'Cedar', 'Dale', 'Elm', 'Fir', 'Glen', 'Holt'], P = ['Red', 'Blue', 'Green', 'Gold'], L = ['District,Party,Votes'], sums = {}; let real = 0;
        for (let i = 0; L.length - 1 < 19996; i++) { const v = 100 + (i * 37) % 900, p = P[Math.floor(i / 8) % 4]; L.push(D[i % 8] + ',' + p + ',' + v); sums[p] = (sums[p] || 0) + v; real += v; }
        for (const p of P) L.push('Total,' + p + ',' + sums[p]);
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-big-election.csv'), L.join('\n') + '\n');
        await ev(() => window.__sdtWorkspace.list()); await settle(500);
        await ev(() => { const t0 = performance.now(); window.__dlOrder = {}; const o = new MutationObserver(() => { const R = window.__dlOrder, now = performance.now() - t0;
          if (R.reading == null && document.querySelector('.sdt[data-tab="workspace"] .dw[data-set="made-up-big-election.csv"] [data-calm="reading"]')) R.reading = now;
          if (R.wait == null && document.querySelector('.sdt[data-tab="workspace"] .dw[data-set="made-up-big-election.csv"] [data-ask="dl-wait"]')) R.wait = now;
          if (R.box == null && document.querySelector('.sdt[data-tab="workspace"] .dw[data-set="made-up-big-election.csv"] [data-ask="dl"] [data-dl="elect"]')) { R.box = now; o.disconnect(); } }); o.observe(document.body, { childList: true, subtree: true }); });
        await q('[data-n="made-up-big-election.csv"] button[data-do="open"]').click(); await page.waitForSelector('.sdt[data-tab="workspace"] [data-ask="dl"] [data-dl="elect"]', { timeout: 30000 }).catch(() => {}); await settle(500);
        const ord = await ev(() => window.__dlOrder); await press('elect'); await settle(1500);
        const B = await info();
        ok('(round 9) a 20,000-row election table: the reading is drawn before the offers (they come in after it), and pressing the offer counts the real rows (' + real + '), the Total row left out',
          ord && ord.reading != null && ord.wait != null && ord.box != null && ord.reading <= ord.wait && ord.wait < ord.box && B.xt && B.xt.row === 'District' && B.xt.col === 'Party' && B.xt.t.flat().reduce((a, b) => a + b, 0) === real && !B.xt.R.includes('Total') && B.notes.includes('margins'), { ord, xt: B.xt && { row: B.xt.row, col: B.xt.col, R: B.xt.R, n: B.xt.t.flat().reduce((a, b) => a + b, 0) }, real, notes: B.notes });
        // (round 9) in All options, where no reading sentence is shown, the offers' box says the count notes too (the margins left out, the full count)
        await view('all'); await open('made-up-big-election.csv'); await page.waitForSelector('.sdt[data-tab="workspace"] [data-dl-notes]', { timeout: 30000 }).catch(() => {});
        const an = await q('[data-dl-notes]').first().evaluate(e => ({ k: e.getAttribute('data-dl-notes'), text: e.textContent })).catch(() => null); await view(null); await open('made-up-big-election.csv');
        ok('(round 9) …in All options the offers\' box says the margins left out and the full count (' + real.toLocaleString('en-US') + ' counted)', an && /rows \(Total\) are left out/.test(an.text) && an.text.includes(real.toLocaleString('en-US') + ' counted'), an);
        // (round 10) a press on the big table: the box changes in place (never gone for a frame); it and the element below it move at most once,
        // in one step with the new reading above it (the reading sentence and the box's own text change with the press), never away and back
        await page.waitForSelector('.sdt[data-tab="workspace"] [data-ask="dl"] [data-dl="elect"]', { timeout: 30000 }).catch(() => {}); await settle(300);
        const pos = () => ev(() => { const b = document.querySelector('.sdt[data-tab="workspace"] [data-ask="dl"]'), r = b && b.getBoundingClientRect(), nx = b && b.nextElementSibling, s = nx && nx.getBoundingClientRect(); return { box: !!b, top: r ? Math.round(r.top + scrollY) : null, h: r ? Math.round(r.height) : null, next: s ? Math.round(s.top + scrollY) : null }; });   // (page positions, so a scroll does not count; rounded to whole pixels: 1 px of rounding allowed)
        await q('[data-do="dl-off-elect"]').first().scrollIntoViewIfNeeded().catch(() => {}); await settle(300);   // (the click itself must not scroll)
        const P0 = await pos();
        await ev(() => { const S = window.__dlSamples = []; const t0 = performance.now(); const tick = () => { const b = document.querySelector('.sdt[data-tab="workspace"] [data-ask="dl"]'), r = b && b.getBoundingClientRect(); S.push({ t: Math.round(performance.now() - t0), box: !!b && !b.hidden, top: r ? Math.round(r.top + scrollY) : null }); if (performance.now() - t0 < 1500) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
        await q('[data-do="dl-off-elect"]').first().click(); await settle(1800);
        const P1 = await pos(), smp = await ev(() => window.__dlSamples), gone = smp.filter(s => !s.box).length, steps = smp.filter((s, i) => i && s.top !== smp[i - 1].top).length;
        ok('(round 10) a press on the 20,000-row table changes the box in place: it is there in every frame (' + smp.length + ' looked at), it moves in one step at most, and the element below it stays right under it',
          P0.box && P1.box && gone === 0 && steps <= 1 && smp[smp.length - 1].top === P1.top && Math.abs((P1.next - (P1.top + P1.h)) - (P0.next - (P0.top + P0.h))) <= 1 && smp.length > 5, { P0, P1, gone, steps, n: smp.length, first: smp.slice(0, 6) });
        // (round 10) another data set asked for before the late box arrives: the table left never comes back, and nothing is accepted on it
        await ev(() => window.__sdtWorkspace.list()); await settle(500);
        await ev(() => { const R = window.__dlBack = { asked: null, back: 0, box: 0 }; const o = new MutationObserver(() => { if (R.asked == null) return; if (document.querySelector('.sdt[data-tab="workspace"] .dw[data-set="made-up-big-election.csv"]')) R.back++; if (document.querySelector('.sdt[data-tab="workspace"] .dw[data-set="made-up-big-election.csv"] [data-ask="dl"]')) R.box++; });
          o.observe(document.body, { childList: true, subtree: true }); window.__dlBackObs = o;
          const w = new MutationObserver(() => { if (R.asked == null && document.querySelector('.sdt[data-tab="workspace"] .dw[data-set="made-up-big-election.csv"] [data-ask="dl-wait"]')) { R.asked = performance.now(); w.disconnect(); window.__sdtWorkspace.open('made-up-goldsum.csv'); } }); w.observe(document.body, { childList: true, subtree: true }); });
        await q('[data-n="made-up-big-election.csv"] button[data-do="open"]').click(); await settle(2500);
        const BK = await ev(() => { window.__dlBackObs.disconnect(); return Object.assign({ now: (document.querySelector('.sdt[data-tab="workspace"] .dw[data-set]') || { getAttribute: () => '' }).getAttribute('data-set') }, window.__dlBack); });
        await open('made-up-big-election.csv'); await page.waitForSelector('.sdt[data-tab="workspace"] [data-ask="dl"] [data-dl="elect"]', { timeout: 30000 }).catch(() => {}); await settle(300);
        const on1 = await ev(() => { const r = document.querySelector('.sdt[data-tab="workspace"] [data-ask="dl"] [data-dl="elect"]'); return { row: r ? r.getAttribute('data-dl-on') : null, dl: JSON.stringify(window.__sdtWorkspace.A().state.dl || null) }; });
        ok('(round 10) another data set opened before the late box arrives: the table left never comes back (no redraw, no box), and it has nothing accepted when opened again',
          BK.asked != null && BK.back === 0 && BK.box === 0 && BK.now === 'made-up-goldsum.csv' && on1.row === '0' && !/elect/.test(on1.dl), { BK, on1 }); }
      // (round 10) counts added up over a third column, with each level's count; one level within 2% of the others together is asked about, and
      // [Leave Other out] sets the exclusion rule Sex == Other (logged): the count is then the real one; one Undo brings Other back
      { const D = ['North', 'South', 'East', 'West'], P = ['Red', 'Blue', 'Green'], L = ['District,Party,Sex,Votes'], lv = { Male: 0, Female: 0, Other: 0 };
        D.forEach((d, i) => P.forEach((p, j) => { const c = i * 3 + j, m = c < 5 ? 90000 + 1001 * c : 300 + 7 * c, f = c < 5 ? 91000 + 917 * c : 310 + 5 * c, o = c < 5 ? m + f : 40 + c; L.push(d + ',' + p + ',Male,' + m, d + ',' + p + ',Female,' + f, d + ',' + p + ',Other,' + o); lv.Male += m; lv.Female += f; lv.Other += o; }));
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-other-sum.csv'), L.join('\n') + '\n'); await open('made-up-other-sum.csv'); await press('elect');
        const sn = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(C.T, x, C.excluded), N = X.fieldNotes(T, st, C).find(n => n.k === 'summed');
          return { n: K ? K.X.n : null, rule: st.rule ? JSON.stringify(st.rule) : '', summed: N ? N.text : '', ask: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-sumask]')].map(e => e.getAttribute('data-sumask') + ' | ' + e.textContent) }; });
        const S0 = await sn(), f = v => v.toLocaleString('en-US'), lg0 = await ev(() => (window.__sdtWorkspace.A().log || []).length);
        await q('[data-sumask]').first().scrollIntoViewIfNeeded().catch(() => {}); await settle(300); await shot('fields4-sumask');
        await q('[data-sumask] button[data-do="sum-out"]').first().click(); await settle(1200);
        const S1 = await sn(), lg = await ev(n => (window.__sdtWorkspace.A().log || []).slice(n).map(e => e.body || ''), lg0);
        await q('[data-do="undo"]').first().click(); await settle(900); const S2 = await sn();
        ok('(round 10) counts added up over Sex say each level\'s count (= plain sums); Other (' + f(lv.Other) + ') is asked about as Male + Female together; Leave Other out sets the rule Sex == Other (logged), the count is then ' + f(lv.Male + lv.Female) + '; one Undo counts Other again',
          S0.n === lv.Male + lv.Female + lv.Other && S0.summed === 'The counts are added up over Sex: Male ' + f(lv.Male) + ', Female ' + f(lv.Female) + ', Other ' + f(lv.Other) && S0.ask.length === 1 && /^Sex:Other \| Other \(/.test(S0.ask[0]) && S0.ask[0].includes('equals Male + Female together')
          && S1.n === lv.Male + lv.Female && /"col":"Sex"/.test(S1.rule) && /"value":"Other"/.test(S1.rule) && !S1.ask.length && lg.some(t => /rule: .*Sex/.test(t)) && S2.n === S0.n && S2.rule === '' && S2.ask.length === 1, { S0, S1, S2, lg, lv });
        // (round 11) Read it as before after Leave Other out: the rule it set goes too, in the same one step; the message says so; one Undo brings both back
        await q('[data-sumask] button[data-do="sum-out"]').first().click(); await settle(1200);
        const rows = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st); x = X.xtOf(T, st), K = x && X.xtStats(C.T, x, C.excluded); return { n: K ? K.X.n : null, rule: st.rule ? JSON.stringify(st.rule) : '', dl: JSON.stringify(st.dl || null), undo: (X.W().undo || []).length, label: ((X.W().undo || []).slice(-1)[0] || {}).label || '' }; });
        const B0 = await rows(); await q('[data-do="dl-off-elect"]').first().click(); await settle(300);
        const msg = await ev(() => document.body.innerText.includes('the rows left out from its question are counted again')); await settle(900);
        const B1 = await rows(); await q('[data-do="undo"]').first().click(); await settle(900); const B2 = await rows();
        ok('(round 11) Read it as before after Leave Other out: the rule Sex == Other goes too (Other is counted again), in one step that says so; one Undo brings back the election count and the rule',
          /"value":"Other"/.test(B0.rule) && B0.n === lv.Male + lv.Female && B1.rule === '' && !/elect/.test(B1.dl) && B1.undo === B0.undo + 1 && /rows left out from its question are counted again/.test(B1.label) && msg
          && /"value":"Other"/.test(B2.rule) && /elect/.test(B2.dl) && B2.n === B0.n, { B0, B1, B2, msg });
        // (round 12) the take-back writes what it removed into the log
        const LB = await ev(() => (window.__sdtWorkspace.A().log || []).map(e => e.kind + ': ' + (e.body || '')).filter(t => /taken back with the/.test(t)));
        ok('(round 12) Read it as before writes the rule it took back into the log: "rule taken back with the election count reading: exclude rows where Sex == Other"',
          LB.some(t => /^rule-change: rule taken back with the election count reading: exclude rows where Sex == Other/.test(t)), LB); }
      // (round 12) total rows whose Sex is empty, 1% over the others: the question names "(empty)", and Leave (empty) out excludes exactly the rows it
      // counted (by hand: a rule cannot name an empty cell): the count falls by its count, the question goes, one Undo brings both back; Read it as
      // before then counts them again and writes "1 hand exclusion … taken back" (N of them) into the log
      { const D = ['North', 'South', 'East', 'West'], P = ['Red', 'Blue', 'Green'], L = ['District,Party,Sex,Votes'], lv = { Male: 0, Female: 0, E: 0 };
        D.forEach((d, i) => P.forEach((p, j) => { const m = 2000 + 131 * i + 71 * j, f = 2100 + 97 * i + 53 * j, e = Math.round((m + f) * 1.01); L.push(d + ',' + p + ',Male,' + m, d + ',' + p + ',Female,' + f, d + ',' + p + ',,' + e); lv.Male += m; lv.Female += f; lv.E += e; }));
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-empty-sex.csv'), L.join('\n') + '\n'); await open('made-up-empty-sex.csv'); await press('elect');
        const en = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(C.T, x, C.excluded);
          return { n: K ? K.X.n : null, rule: st.rule ? JSON.stringify(st.rule) : '', hand: (st.hand || []).filter(h => h.by === 'dl').length, dl: JSON.stringify(st.dl || null), ask: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-sumask]')].map(e => e.getAttribute('data-sumask') + ' | ' + e.textContent) }; });
        const E0 = await en(); await q('[data-sumask] button[data-do="sum-out"]').first().click(); await settle(1200); const E1 = await en();
        await q('[data-do="undo"]').first().click(); await settle(900); const E2 = await en(); const f = v => v.toLocaleString('en-US');
        ok('(round 12) total rows with an empty Sex, 1% over: asked about "(empty) (' + f(lv.E) + ')"; Leave (empty) out excludes its 12 rows by hand (no rule): the count falls from ' + f(lv.Male + lv.Female + lv.E) + ' to ' + f(lv.Male + lv.Female) + ' and the question goes; one Undo brings both back',
          E0.n === lv.Male + lv.Female + lv.E && E0.ask.length === 1 && /^Sex:\(empty\) \| \(empty\) \(/.test(E0.ask[0]) && E0.ask[0].includes('(' + f(lv.E) + ')') && E0.ask[0].includes('Leave (empty) out')
          && E1.n === lv.Male + lv.Female && E1.rule === '' && E1.hand === 12 && !E1.ask.length && E2.n === E0.n && E2.hand === 0 && E2.ask.length === 1, { E0, E1, E2, lv });
        await q('[data-sumask] button[data-do="sum-out"]').first().click(); await settle(1200); await q('[data-do="dl-off-elect"]').first().click(); await settle(1500); const E3 = await en();
        const LE = await ev(() => (window.__sdtWorkspace.A().log || []).map(e => e.kind + ': ' + (e.body || '')).filter(t => /taken back with the/.test(t)));
        ok('(round 12) …then Read it as before: the 12 rows are counted again (none left by hand), and the log says "12 hand exclusions taken back with the election count reading"',
          E3.hand === 0 && !/elect/.test(E3.dl) && LE.some(t => /^removed: 12 hand exclusions taken back with the election count reading \(rows /.test(t)), { E3, LE }); }
      // (round 13) under All options (where the log panel is): the take-back's log lines are in the panel at once (its entry count is the log's, with
      // no other draw); the take-back step is logged, so Undo writes an "undone:" line and Redo a "redone:" line, each in the panel at once
      { const lp = () => ev(() => { const r = document.querySelector('.sdt[data-tab="workspace"]'), p = r && [...r.querySelectorAll('p')].find(e => /^\d[\d,]* entries, chained by SHA-256/.test(e.textContent)), A = window.__sdtWorkspace.A();
          return { shown: p ? +p.textContent.split(' ')[0].replace(/,/g, '') : null, log: (A.log || []).length, bodies: (A.log || []).map(e => e.body || ''), items: r ? r.querySelectorAll('ol.dw-log li[data-kind]').length : 0 }; });
        await view('all'); await open('made-up-empty-sex.csv'); await press('elect'); await q('[data-sumask] button[data-do="sum-out"]').first().click(); await settle(1200);
        const H0 = await lp(); await press('elect', false); await settle(1500); const G0 = await lp();
        await q('[data-do="undo"]').first().click(); await settle(1500); const G1 = await lp();
        await q('[data-do="redo"]').first().click(); await settle(1500); const G2 = await lp(); await view(null);
        const nw = G0.bodies.slice(H0.log), cut = x => Object.assign({}, x, { bodies: x.bodies.slice(-3) });
        ok('(round 13) under All options, Read it as before: the log panel at once counts the line it wrote ("12 hand exclusions taken back …"; ' + G0.log + ' entries); Undo of it writes an "undone:" line and Redo a "redone:" line, each counted in the panel at once',
          H0.shown === H0.log && G0.shown === G0.log && G0.items > 0 && nw.some(t => /^12 hand exclusions taken back with the election count reading/.test(t))
          && G1.log === G0.log + 1 && G1.shown === G1.log && /^undone: reading: .*taken back/.test(G1.bodies[G1.log - 1]) && G2.log === G1.log + 1 && G2.shown === G2.log && /^redone: reading: .*taken back/.test(G2.bodies[G2.log - 1]), { H0: cut(H0), G0: cut(G0), G1: cut(G1), G2: cut(G2), nw }); }
      // (round 14) a national row beside Urban and Rural and six regions in one column (a yearbook's layout): Country is asked about first (half of
      // the others: they hold the same people twice); after Leave it out, Urban and Rural together (a second split); after that the count is the
      // regions' sum: two presses, two Undo steps, two log lines; the keyboard focus goes to the offers box after each press
      { const RG = ['Northfield', 'Eastmoor', 'Southvale', 'Westbrook', 'Highland', 'Lakeside'], L = ['Region,Sex,Population']; let regs = 0, all = 0;
        ['Male', 'Female'].forEach((sx, k) => { const v = RG.map((r, i) => 40000 + 7919 * i + 3301 * k), t = v.reduce((a, b) => a + b, 0), u = Math.floor(t * 0.61);
          L.push('Country,' + sx + ',' + t, 'Urban,' + sx + ',' + u, 'Rural,' + sx + ',' + (t - u)); RG.forEach((r, i) => L.push(r + ',' + sx + ',' + v[i])); regs += t; all += 3 * t; });
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-yearbook.csv'), L.join('\n') + '\n'); await open('made-up-yearbook.csv'); await press('census');
        const yn = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(C.T, x, C.excluded), a = document.activeElement;
          return { n: K ? K.X.n : null, undo: (X.W().undo || []).length, log: (X.A().log || []).length, focus: a ? (a.getAttribute('data-ask') || a.getAttribute('data-do') || a.tagName) : '', ask: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-margask]')].map(e => e.getAttribute('data-margask') + ' | ' + e.textContent) }; });
        const Y0 = await yn(); await q('[data-margask] button[data-do="marg-out"]').first().click(); await settle(1200); const Y1 = await yn();
        await shot('fields4-second-split'); await q('[data-margask] button[data-do="marg-out"]').first().click(); await settle(1200); const Y2 = await yn();
        const lg = await ev(n => (window.__sdtWorkspace.A().log || []).slice(n).map(e => e.kind + ': ' + (e.body || '')), Y0.log);
        await q('[data-do="undo"]').first().click(); await settle(900); await q('[data-do="undo"]').first().click(); await settle(900); const Y3 = await yn(); const f = v => v.toLocaleString('en-US');
        ok('(round 14) Country + Urban + Rural + 6 regions (counted ' + f(all) + '): asked "Country is half of the sum of the others for each Sex, as if the others held the same people twice"; Leave it out, then asked "Urban and Rural together are the sum of the others … a second split"; Leave them out: the count is the regions\' ' + f(regs) + '; two Undo steps, two log lines, the focus on the offers box; two Undo give ' + f(all) + ' back',
          Y0.n === all && Y0.ask.length === 1 && /^R:Country \| Country is half of the sum of the others for each Sex, as if the others held the same people twice\. Is it a total\?/.test(Y0.ask[0])
          && Y1.n === 2 * regs && Y1.ask.length === 1 && /^R:Urban \+ Rural \| Urban and Rural together are the sum of the others for each Sex, as if they were a second split of the same people\. Leave them out\?/.test(Y1.ask[0]) && Y1.focus === 'dl'
          && Y2.n === regs && !Y2.ask.length && Y2.undo === Y0.undo + 2 && lg.length === 2 && lg.every(t => /^exclude-hand: \d+ rows \(/.test(t)) && /second split of the others: Urban, Rural/.test(lg[1]) && Y2.focus === 'dl' && Y3.n === all && Y3.ask.length === 1, { Y0, Y1, Y2, Y3, lg, regs, all }); }
      // (round 17) the same yearbook with a Total beside Male and Female (left out by itself): Country is asked, then Urban and Rural (Country's
      // Total row is among the rows left out by themselves, so after its Male and Female rows Country is no level of the questions any more);
      // the count ends at the regions' Male + Female sum; two Undo steps
      { const RG = ['Northfield', 'Eastmoor', 'Southvale', 'Westbrook', 'Highland', 'Lakeside'], L = ['Region,Sex,Population']; let regs = 0, all = 0; const tt = {};
        ['Male', 'Female'].forEach((sx, k) => { const v = RG.map((r, i) => 40000 + 7919 * i + 3301 * k), t = v.reduce((a, b) => a + b, 0), u = Math.floor(t * 0.61);
          const lv = [['Country', t], ['Urban', u], ['Rural', t - u]].concat(RG.map((r, i) => [r, v[i]]));
          lv.forEach(([g, x]) => { L.push(g + ',' + sx + ',' + x); tt[g] = (tt[g] || 0) + x; }); regs += t; all += 3 * t; });
        Object.keys(tt).forEach(g => L.push(g + ',Total,' + tt[g]));
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-yearbook-total.csv'), L.join('\n') + '\n'); await open('made-up-yearbook-total.csv'); await press('census');
        const yn = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(C.T, x, C.excluded);
          return { n: K ? K.X.n : null, left: K ? K.X.margL : [], undo: (X.W().undo || []).length, ask: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-margask]')].map(e => e.getAttribute('data-margask') + ' | ' + e.textContent) }; });
        const Y0 = await yn(); await q('[data-margask] button[data-do="marg-out"]').first().click(); await settle(1200); const Y1 = await yn();
        await q('[data-margask] button[data-do="marg-out"]').first().click(); await settle(1200); const Y2 = await yn();
        await q('[data-do="undo"]').first().click(); await settle(900); await q('[data-do="undo"]').first().click(); await settle(900); const Y3 = await yn(); const f = v => v.toLocaleString('en-US');
        ok('(round 17) Country + Urban + Rural + 6 regions by Male, Female and Total (Total left out by itself; counted ' + f(all) + '): asked about Country, then Urban and Rural; after the two presses the count is the regions\' Male + Female ' + f(regs) + ' and nothing more is asked; two Undo steps give ' + f(all) + ' back',
          Y0.n === all && [].concat(Y0.left).join() === 'Total' && Y0.ask.length === 1 && /^R:Country \| Country is half of the sum/.test(Y0.ask[0])
          && Y1.n === 2 * regs && Y1.ask.length === 1 && /^R:Urban \+ Rural \| Urban and Rural together are the sum of the others/.test(Y1.ask[0])
          && Y2.n === regs && !Y2.ask.length && Y2.undo === Y0.undo + 2 && Y3.n === all && Y3.ask.length === 1, { Y0, Y1, Y2, Y3, regs, all }); }
      // (round 18) a yearbook sorted A-Z (Country in the middle, Rural and Urban apart): Country is asked (it equals Rural + Urban together and the
      // sum of the other regions), then Rural and Urban as the second split; the count ends at the regions' sum; two Undo steps
      { const RG = ['Alder', 'Birch', 'Cedar', 'Dunmore', 'Elmshire', 'Fenwick', 'Glenmoor', 'Harrow'], lv = {}; let regs = 0, all = 0;
        ['Male', 'Female'].forEach((sx, k) => { let t = 0, u = 0; RG.forEach((r, i) => { const v = 1000 + (i * 7919 + k * 3301 + i * k * 577) % 8000; (lv[r] = lv[r] || [])[k] = v; t += v; u += Math.floor(v * (0.35 + 0.04 * i)); });
          (lv.Country = lv.Country || [])[k] = t; (lv.Urban = lv.Urban || [])[k] = u; (lv.Rural = lv.Rural || [])[k] = t - u; regs += t; all += 3 * t; });
        const L = ['Region,Sex,Population']; Object.keys(lv).sort().forEach(g => ['Male', 'Female'].forEach((sx, k) => L.push(g + ',' + sx + ',' + lv[g][k])));
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-yearbook-az.csv'), L.join('\n') + '\n'); await open('made-up-yearbook-az.csv'); await press('census');
        const yn = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(C.T, x, C.excluded);
          return { n: K ? K.X.n : null, undo: (X.W().undo || []).length, ask: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-margask]')].map(e => e.getAttribute('data-margask') + ' | ' + e.textContent) }; });
        const Y0 = await yn(); await q('[data-margask] button[data-do="marg-out"]').first().click(); await settle(1200); const Y1 = await yn();
        await q('[data-margask] button[data-do="marg-out"]').first().click(); await settle(1200); const Y2 = await yn();
        await q('[data-do="undo"]').first().click(); await settle(900); await q('[data-do="undo"]').first().click(); await settle(900); const Y3 = await yn(); const f = v => v.toLocaleString('en-US');
        ok('(round 18) a yearbook sorted A-Z, 8 regions (counted ' + f(all) + '): asked "Country equals Rural + Urban together and the sum of the other 8 …"; then Rural and Urban as a second split; the count ends at the regions\' ' + f(regs) + '; two Undo steps give ' + f(all) + ' back',
          Y0.n === all && Y0.ask.length === 1 && /^R:Country \| Country equals Rural \+ Urban together and the sum of the other 8 for each Sex/.test(Y0.ask[0])
          && Y1.n === 2 * regs && Y1.ask.length === 1 && /^R:Rural \+ Urban \| Rural and Urban together are the sum of the others/.test(Y1.ask[0])
          && Y2.n === regs && !Y2.ask.length && Y2.undo === Y0.undo + 2 && Y3.n === all && Y3.ask.length === 1, { Y0, Y1, Y2, Y3, regs, all }); }
      // (round 18) Region x Sex x Age group with Country, Urban, Rural and 10 regions (13 Region levels: Region is added up over): the summed-over
      // question asks about Country (it equals Urban + Rural together); after Leave Country out, Urban + Rural are asked (they equal the other
      // 10 Region together); after Leave them out the count is the regions' sum; one log line per press; two Undo steps
      { const RG = ['Alder', 'Birch', 'Cedar', 'Dunmore', 'Elmshire', 'Fenwick', 'Glenmoor', 'Harrow', 'Ivydale', 'Juniper'], AG = ['0-14', '15-64', '65+'], L = ['Region,Sex,Age group,Population']; let regs = 0;
        const cv = {}; RG.forEach((r, i) => ['Male', 'Female'].forEach((sx, k) => AG.forEach((a, j) => { cv[r + '|' + sx + '|' + a] = 1000 + (i * 7919 + k * 3301 + j * 1777 + i * j * 577) % 8000; })));
        const agg = (f) => { const o = {}; ['Male', 'Female'].forEach(sx => AG.forEach(a => { o[sx + '|' + a] = RG.reduce((t, r, i) => t + f(cv[r + '|' + sx + '|' + a], i), 0); })); return o; };
        const lv = { Country: agg(v => v), Urban: agg((v, i) => Math.round(v * (0.3 + 0.05 * i))) }; lv.Rural = {}; for (const k in lv.Country) lv.Rural[k] = lv.Country[k] - lv.Urban[k];
        RG.forEach(r => { lv[r] = {}; ['Male', 'Female'].forEach(sx => AG.forEach(a => { lv[r][sx + '|' + a] = cv[r + '|' + sx + '|' + a]; regs += cv[r + '|' + sx + '|' + a]; })); });
        ['Country', 'Urban', 'Rural'].concat(RG).forEach(g => ['Male', 'Female'].forEach(sx => AG.forEach(a => L.push(g + ',' + sx + ',' + a + ',' + lv[g][sx + '|' + a]))));
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-yearbook-age.csv'), L.join('\n') + '\n'); await open('made-up-yearbook-age.csv'); await press('census');
        const an = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(C.T, x, C.excluded);
          return { n: K ? K.X.n : null, undo: (X.W().undo || []).length, log: (X.A().log || []).length, ask: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-sumask]')].map(e => e.getAttribute('data-sumask') + ' | ' + e.textContent) }; });
        const A0 = await an(); await q('[data-sumask] button[data-do="sum-out"]').first().click(); await settle(1200); const A1 = await an();
        await q('[data-sumask] button[data-do="sum-out"]').first().click(); await settle(1200); const A2 = await an();
        await q('[data-do="undo"]').first().click(); await settle(900); await q('[data-do="undo"]').first().click(); await settle(900); const A3 = await an(); const f = v => v.toLocaleString('en-US');
        ok('(round 18) Region x Sex x Age group, Country + Urban + Rural + 10 regions (counted ' + f(3 * regs) + '): the summed-over question asks about Country, then about Urban + Rural; after the two presses the count is the regions\' ' + f(regs) + '; two log lines; two Undo steps give it back',
          A0.n === 3 * regs && A0.ask.length === 1 && /^Region:Country \| Country \(/.test(A0.ask[0]) && A1.n === 2 * regs && A1.ask.length === 1 && /^Region:Urban \+ Rural \| Urban \+ Rural \(.*\) equal the other 10 Region together, as they did Country, just left out/.test(A1.ask[0])
          && A2.n === regs && !A2.ask.length && A2.log === A0.log + 2 && A2.undo === A0.undo + 2 && A3.n === 3 * regs && A3.ask.length === 1, { A0, A1, A2, A3, regs }); }
      // (round 19) Region x Sex x Age group from the review's examples, pressed to the end through the page: (first) Country first, Urban and Rural
      // after it, 29 regions (round 18 asked "Urban is close to …" after Country); (middle) Country in the middle of 26 regions, Urban and Rural at
      // the end (round 18 asked nothing). Each: the summed-over question asks Country, then Urban + Rural; the count ends at the regions' sum with
      // nothing more asked; one log line per press; Undo puts back each press
      { const r19 = [];
        const SX = ["Male", "Male", "Male", "Female", "Female", "Female"], AGx = ["0-14", "15-64", "65+", "0-14", "15-64", "65+"];
        const TB = {first: { truth: 355296, lv: ["Country", "Urban", "Rural", "Alder", "Birch", "Cedar", "Dunmore", "Elmshire", "Fenwick", "Glenmoor", "Harrow", "Ivydale", "Juniper", "Kestrel", "Larkfield", "Marsh", "Northby", "Oakham", "Pinecrest", "Quarry", "Ridgeway", "Stonefield", "Thornbury", "Underhill", "Valemont", "Westcliff", "Yarrow", "Zephyr", "Ashby", "Brookside", "Coldwater", "Deepdale"], v: [[67203,52518,61413,53178,60435,60561],[41349,34542,37605,32865,37521,38325],[25854,17976,23808,20313,22914,22236],[1719,1815,2139,1269,1836,2214],[744,3540,1809,678,561,1356],[3681,1440,1398,705,2364,3831],[3228,321,3327,2712,2871,2478],[3198,1956,1671,1239,2826,2838],[2796,3372,2853,3198,1716,3720],[2187,237,2856,3096,2148,2025],[2655,1263,3843,1278,2961,2952],[408,1461,1089,1158,2922,285],[3498,360,1413,1290,984,489],[2892,1365,1134,2802,360,1887],[3882,3141,3840,2256,2850,3312],[780,801,2550,2721,3099,1944],[1641,759,1440,633,2382,816],[2127,3879,3573,2607,3870,2667],[2319,3177,1812,1077,2001,3657],[2052,2124,3999,516,3315,297],[360,2268,2154,3402,567,369],[3039,3534,333,2706,1950,3372],[3027,549,3024,444,498,2073],[1692,2112,3000,1218,2388,1092],[3648,1026,1191,2385,1257,852],[3363,3171,1098,1185,3810,3855],[2028,2316,1503,3627,2730,3156],[1803,3849,195,2553,483,1251],[2136,354,1812,552,2853,1419],[2703,1320,3036,1953,3006,3552],[888,903,531,1983,1140,2574],[2703,105,2787,1932,693,222]] }, middle: { truth: 291845, lv: ["Alder", "Birch", "Cedar", "Dunmore", "Elmshire", "Fenwick", "Glenmoor", "Harrow", "Ivydale", "Juniper", "Kestrel", "Larkfield", "Marsh", "Country", "Northby", "Oakham", "Pinecrest", "Quarry", "Ridgeway", "Stonefield", "Thornbury", "Underhill", "Valemont", "Westcliff", "Yarrow", "Zephyr", "Urban", "Rural"], v: [[2855,1595,3080,985,895,640],[130,2300,3870,3475,2125,3515],[2160,3095,1085,3935,640,3515],[3715,3965,1615,1905,1800,485],[470,445,3755,2245,2330,1005],[400,3360,1160,345,1825,1590],[1550,615,3600,2360,1900,3975],[2320,2220,1110,2065,3785,1275],[1685,595,1025,2565,180,460],[725,930,1785,3155,2445,2460],[1575,3055,3695,1385,2870,430],[2140,2760,490,3690,3655,620],[1595,2875,2325,3155,3870,1830],[41010,57120,54310,49515,48115,41775],[1350,2890,2845,290,2900,575],[3050,1775,3800,2990,575,470],[165,3780,1080,2635,1240,1360],[3045,2480,3900,2255,3250,2235],[1220,3610,490,2230,1820,2720],[840,2715,1190,1270,485,3560],[485,2325,1850,880,350,330],[3660,1730,3630,1440,1450,2475],[1540,2255,3195,2860,2545,3825],[740,445,605,950,3415,705],[355,3365,3015,185,1545,145],[3235,1940,120,270,215,1575],[20420,28345,26435,26230,24345,21045],[20590,28775,27875,23290,23770,20735]] } };
        for (const key of ['first', 'middle']) { const B = TB[key], L = ['Region,Sex,Age group,Population']; B.lv.forEach((g, i) => SX.forEach((sx, j) => L.push(g + ',' + sx + ',' + AGx[j] + ',' + B.v[i][j])));
          fs.writeFileSync(path.join(DATA, 'data', 'made-up-yearbook-age-' + key + '.csv'), L.join('\n') + '\n'); await open('made-up-yearbook-age-' + key + '.csv'); await press('census');
          const an = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(C.T, x, C.excluded);
            return { n: K ? K.X.n : null, undo: (X.W().undo || []).length, log: (X.A().log || []).length, ask: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-sumask]')].map(e => e.getAttribute('data-sumask')) }; });
          const A0 = await an(), seq = []; let A = A0; for (let i = 0; i < 4 && A.ask.length; i++) { seq.push(A.ask[0]); await q('[data-sumask] button[data-do="sum-out"]').first().click(); await settle(1200); A = await an(); }
          for (let i = 0; i < seq.length; i++) { await q('[data-do="undo"]').first().click(); await settle(900); }
          const A3 = await an(); r19.push({ key, truth: B.truth, n0: A0.n, seq, n: A.n, ask: A.ask, logs: A.log - A0.log, undos: A.undo - A0.undo, back: A3.n }); }
        ok('(round 19) Region x Sex x Age group, the review\'s two layouts (Country first with Urban and Rural after it; Country in the middle with Urban and Rural at the end): each asks Country, then Urban + Rural, and ends at the regions\' sum (' + r19.map(r => r.truth.toLocaleString('en-US')).join(' and ') + ') with nothing more asked; one log line per press; Undo gives the first count back',
          r19.length === 2 && r19.every(r => JSON.stringify(r.seq) === JSON.stringify(['Region:Country', 'Region:Urban + Rural']) && r.n === r.truth && !r.ask.length && r.logs === 2 && r.undos === 2 && r.back === r.n0), r19); }
      // (round 15) a results declaration: the parties, Total valid votes (= the parties: left out by itself, the margins note names it), Rejected
      // votes and Total votes polled (= valid + rejected): one question naming Rejected votes and Total votes polled, one press, the parties'
      // votes, one Undo; no question says "not the sum of the others"
      { const D = ['North', 'South', 'East', 'West'], P = ['Alpha', 'Beta', 'Gamma'], L = ['District,Party,Votes']; let par = 0, all = 0;
        D.forEach((d, i) => { const v = P.map((p, j) => 3100 + 211 * i + 97 * j), t = v[0] + v[1] + v[2], r = 37 + 9 * i;
          P.forEach((p, j) => L.push(d + ',' + p + ',' + v[j])); L.push(d + ',Total valid votes,' + t, d + ',Rejected votes,' + r, d + ',Total votes polled,' + (t + r)); par += t; all += t + r + t + r; });
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-declaration.csv'), L.join('\n') + '\n'); await open('made-up-declaration.csv'); await press('elect');
        const dn = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(C.T, x, C.excluded);
          return { n: K ? K.X.n : null, left: K ? K.X.margL : [], undo: (X.W().undo || []).length, log: (X.A().log || []).length, ask: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-margask]')].map(e => e.getAttribute('data-margask') + ' | ' + e.textContent) }; });
        const D0 = await dn(); await q('[data-margask] button[data-do="marg-out"]').first().click(); await settle(1200); const D1 = await dn();
        const lg = await ev(n => (window.__sdtWorkspace.A().log || []).slice(n).map(e => e.kind + ': ' + (e.body || '')), D0.log);
        await q('[data-do="undo"]').first().click(); await settle(900); const D2 = await dn(); const f = v => v.toLocaleString('en-US');
        ok('(round 15) a results declaration (parties, Total valid votes, Rejected votes, Total votes polled): Total valid votes left out by itself; one question naming Rejected votes and Total votes polled (counted ' + f(all) + '); one press gives the parties\' ' + f(par) + ' (one Undo step, one log line); one Undo brings the question back',
          D0.n === all && D0.left.join() === 'Total valid votes' && D0.ask.length === 1 && /^R:Rejected votes \+ Total votes polled \| Rejected votes and Total votes polled are named like an election’s bookkeeping or totals, not parties, but they are counted as votes\. Leave them out\?/.test(D0.ask[0]) && !D0.ask.some(t => /not the sum/.test(t))
          && D1.n === par && !D1.ask.length && D1.undo === D0.undo + 1 && lg.length === 1 && /^exclude-hand: 8 rows \(Rejected votes, Total votes polled: rows /.test(lg[0]) && D2.n === all && D2.ask.length === 1, { D0, D1, D2, lg, par, all }); }
      // (round 13) an election's bookkeeping levels (Valid votes, Invalid votes, Electorate) among the parties: asked about in one question; Leave them out
      // excludes their rows in one logged step (one log line), the count is the parties' votes; one Undo counts them again
      { const D = ['North', 'South', 'East', 'West'], P = ['Red', 'Blue', 'Green'], L = ['District,Party,Votes']; let par = 0, all = 0;
        D.forEach((d, i) => { const v = P.map((p, j) => 1200 + 211 * i + 97 * j), b = [v[0] + v[1] + v[2], 30 + 7 * i, Math.round((v[0] + v[1] + v[2]) * 1.6)];
          P.forEach((p, j) => L.push(d + ',' + p + ',' + v[j])); ['Valid votes', 'Invalid votes', 'Electorate'].forEach((k, j) => L.push(d + ',' + k + ',' + b[j])); par += v[0] + v[1] + v[2]; all += v[0] + v[1] + v[2] + b[0] + b[1] + b[2]; });
        fs.writeFileSync(path.join(DATA, 'data', 'made-up-bookkeeping.csv'), L.join('\n') + '\n'); await open('made-up-bookkeeping.csv'); await press('elect');
        const bn = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(C.T, x, C.excluded);
          return { n: K ? K.X.n : null, hand: (st.hand || []).filter(h => h.by === 'dl').length, undo: (X.W().undo || []).length, ask: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-margask]')].map(e => e.getAttribute('data-margask') + ' | ' + e.textContent) }; });
        const K0 = await bn(), lg0 = await ev(() => (window.__sdtWorkspace.A().log || []).length);
        await q('[data-margask]').first().scrollIntoViewIfNeeded().catch(() => {}); await settle(300); await shot('fields4-bookkeeping');
        await q('[data-margask] button[data-do="marg-out"]').first().click(); await settle(1200);
        const K1 = await bn(), lg = await ev(n => (window.__sdtWorkspace.A().log || []).slice(n).map(e => e.kind + ': ' + (e.body || '')), lg0);
        await q('[data-do="undo"]').first().click(); await settle(900); const K2 = await bn(); const f = v => v.toLocaleString('en-US');
        ok('(round 13) Valid votes, Invalid votes and Electorate among the parties: counted (' + f(all) + ') and asked about in one question; Leave them out excludes their 12 rows in one step with one log line, the count is the parties\' ' + f(par) + '; one Undo counts them again',
          K0.n === all && K0.ask.length === 1 && /^[RK]:Valid votes \+ Invalid votes \+ Electorate \| Valid votes, Invalid votes and Electorate are named like an election’s bookkeeping, not parties/.test(K0.ask[0]) && /Leave them out/.test(K0.ask[0])
          && K1.n === par && K1.hand === 12 && K1.undo === K0.undo + 1 && !K1.ask.length && lg.length === 1 && /^exclude-hand: 12 rows \(Valid votes, Invalid votes, Electorate: rows .*reason: left out as election bookkeeping/.test(lg[0])
          && K2.n === all && K2.hand === 0 && K2.ask.length === 1, { K0, K1, lg, K2, all, par }); }
      // (round 11) an analysis file that is whole JSON but whose last version has no fingerprints: opened with the damaged-file notice, never a stuck "Reading …"
      { fs.writeFileSync(path.join(DATA, 'data', 'made-up-dmg.csv'), 'group,value\nA,1\nA,2\nB,3\nB,4\n');
        const sl = await ev(() => window.__sdtWorkspace.slug('made-up-dmg.csv'));
        fs.writeFileSync(path.join(DATA, 'data', sl + '.analysis.json'), JSON.stringify({ format: 1, id: 'x', name: 'made-up-dmg.csv', log: [], versions: [{}], state: { group: 'group', value: 'value' }, undo: [], redo: [] }));
        await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="made-up-dmg.csv"] button[data-do="open"]').click(); await settle(2500);
        const DM = await ev(() => { const w = document.querySelector('.sdt[data-tab="workspace"] [data-warn="damaged"]'), r = document.querySelector('.sdt[data-tab="workspace"]'); return { set: !!document.querySelector('.sdt[data-tab="workspace"] .dw[data-set="made-up-dmg.csv"]'), warn: w ? w.textContent.slice(0, 200) : '', stuck: /Reading made-up-dmg\.csv/.test(r ? r.innerText : ''), list: /made-up-dmg\.csv could not be opened/.test(r ? r.innerText : '') }; });
        ok('(round 11) an analysis file of whole JSON whose last version has no fingerprints: the data set opens with the damaged-file notice (not a whole analysis file), never a stuck "Reading …"', (DM.set && /not a whole analysis file/.test(DM.warn) || DM.list) && !DM.stuck, DM); }
      await open('made-up-crowded.csv');
      await page.setViewportSize({ width: 390, height: 844 }); await settle(700);
      const Ph = await ev(() => { const b = document.querySelector('.sdt[data-tab="workspace"] [data-ask="dl"]'), r = b && b.getBoundingClientRect(); return { box: !!b, right: r ? r.right : 0, vw: window.innerWidth, sw: document.documentElement.scrollWidth, btns: b ? [...b.querySelectorAll('button')].map(x => { const q = x.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.right), Math.round(q.height)]; }) : [] }; });
      await q('[data-ask="dl"]').first().scrollIntoViewIfNeeded().catch(() => {}); await settle(300); await shot('fields4-offer-phone');
      await page.setViewportSize({ width: 1366, height: 768 }); await settle(500);
      ok('…at a phone\'s width (390 px): the offers fit, their buttons inside the screen, no sideways scroll', Ph.box && Ph.right <= Ph.vw + 0.5 && Ph.sw <= Ph.vw + 1 && Ph.btns.every(b => b[0] >= 0 && b[1] <= Ph.vw + 0.5 && b[2] >= 32), Ph); }
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 61, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
