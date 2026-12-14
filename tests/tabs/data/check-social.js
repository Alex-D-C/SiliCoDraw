// The Data workspace on social-science and economics tables (item 87, round 8; 2026-12-07). A step file for the checks' Playwright runner
// (shot.js), at the tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up: ref-social.json
// holds them (written into data/ here) and what SciPy and statsmodels compute on them (make-ref-social.py). Real clicks where a person would click.
// What each step proves:
// - answers written as words (Strongly disagree … Strongly agree): read as ranks 1-5, said so; the Mann–Whitney U test first; p = SciPy
// - Yes / No by region, one row per respondent: read as counts, stacked shares first; the chi-square = SciPy
// - a table of counts (education × answer, counts in the cells): read as counts; the chi-square = SciPy
// - the same respondents asked in two waves (2022, 2023): the waves are the conditions, each respondent in both; Wilcoxon first (a 1-7 scale);
//   p = SciPy (normal approximation with continuity correction)
// - skewed incomes in four regions: Kruskal–Wallis first, a box plot first, said why; H and p = SciPy
// - hourly wages with education, experience, a 0/1 column and a sector: multiple regression offered first; the logarithm of the wage by default
//   (strongly skewed), said so; every coefficient, SE, p, 95% interval, R², adjusted R², F = statsmodels; the wage as it is (a setting) =
//   statsmodels too; the plain sentence and the log
// - a monthly series and World Bank style years as columns ('..' missing): a line per series or per country over the time, no test; the
//   placed plot is a line plot with every point
// - a multiple-choice question (answers separated by ;): the share of respondents who chose each = counted; a bar each, no test
// - one number per category (budget shares): a bar each, no test
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-social.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { agree: 'made-up-agree.csv', yesno: 'made-up-yesno.csv', counts: 'made-up-counts.csv', waves: 'made-up-waves.csv', income: 'made-up-income.csv', wages: 'made-up-wages.csv',
    monthly: 'made-up-monthly.csv', years: 'made-up-years.csv', multi: 'made-up-multi.csv', shares: 'made-up-shares.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const fits = async () => (await q('[data-calm="test"]').textContent().catch(() => '')) || '';
  const plain = async () => (await q('[data-calm="plain"]').textContent().catch(() => '')) || '';
  const reading = async () => (await q('.dw-read-s').first().textContent().catch(() => '')) || '';
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), O = X.testOffer(st, C), P = X.plotSuggest(st, C), a = C.results && C.results.all;
    let xt = null; try { const x = X.xtOf(T, st); if (x) { const t = X.xtCount(T, x), cs = X.chiSquare(t.t); xt = { R: t.R, K: t.K, chi2: cs && cs.stat, p: cs && cs.p, df: cs && cs.df }; } } catch (e) { xt = { error: e.message }; }
    return { st: { shape: st.shape, group: st.group, value: st.value, subject: st.subject, test: st.test, time: st.roles && st.roles.time }, offer: { main: O.main, kind: O.kind, hint: O.hint || '', missing: O.missing || '' }, plots: P.best.map(b => b.k),
      rows: a ? a.rows.map(r => ({ group: r.group, stat: r.stat, p: r.p })) : null, overall: a && a.overall ? { stat: a.overall.stat, p: a.overall.p } : null, lm: a && a.lm ? JSON.parse(JSON.stringify(a.lm)) : null, warn: a ? a.warn : [],
      n: C.order.length, order: C.order, rowsN: C.rowsN, describe: C.describeAll.map(d => d.mean), xt }; });
  const lastLog = async kind => { const L = (await ev(() => window.__sdtWorkspace.A().log)); return L.filter(e => !kind || e.kind === kind).pop(); };
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- answers written as words ----------
    await open(SETS.agree);
    { const I = await info(), rd = await reading();
      ok('answers as words: q1_trust is the value, condition the group; the reading says the words are read as ranks 1 to 5', I.st.value === 'q1_trust' && I.st.group === 'condition' && /q1_trust holds answers from “Strongly disagree” to “Strongly agree”, read in that order as 1 to 5/.test(rd), { st: I.st, rd });
      ok('…the Mann–Whitney U test is offered first (answers on a scale compare by ranks), never run by itself', I.offer.main[0] === 'mannwhitney' && /^The test that fits: Mann/.test(await fits()) && !(await ev(() => window.__sdtWorkspace.A().log.some(e => e.kind === 'test'))), { main: I.offer.main, fits: await fits() }); }
    await q('[data-do="calm-run"]').click(); await settle(700);
    { const I = await info(); ok('…its p = SciPy (mannwhitneyu on the ranks)', I.rows && near(I.rows[0].p, R.agree.p, 1e-9), { got: I.rows, want: R.agree.p }); }
    await shot('social-agree');

    // ---------- yes / no ----------
    await open(SETS.yesno);
    { const I = await info();
      ok('Yes / No by region: read as counts (region × voted), the stacked shares first, no test on numbers', I.xt && I.xt.R.length === 4 && I.xt.K.join() === 'Yes,No' && I.st.value === 'voted' && I.plots[0] === 'stack' && I.offer.kind === 'counts', I);
      ok('…the chi-square = SciPy', I.xt && near(I.xt.chi2, R.yesno.chi2, 1e-9) && near(I.xt.p, R.yesno.p, 1e-9) && I.xt.df === R.yesno.df, { got: I.xt, want: R.yesno }); }

    // ---------- a table of counts ----------
    await open(SETS.counts);
    { const I = await info();
      ok('a table of counts (education × answer): read as counts, the answers as the columns, the stacked shares first', I.xt && I.xt.R.length === 4 && I.xt.K.length === 5 && I.plots[0] === 'stack' && I.offer.kind === 'counts', I);
      ok('…the chi-square = SciPy', I.xt && near(I.xt.chi2, R.counts.chi2, 1e-9) && near(I.xt.p, R.counts.p, 1e-9) && I.xt.df === R.counts.df, { got: I.xt, want: R.counts }); }

    // ---------- two waves ----------
    await open(SETS.waves);
    { const I = await info();
      ok('two waves of the same respondents: wave is the condition, respondent the unit; Wilcoxon first; the paired plot first', I.st.group === 'wave' && I.st.subject === 'respondent' && I.offer.main[0] === 'wilcoxon' && I.plots[0] === 'paired', I); }
    await q('[data-do="calm-run"]').click(); await settle(700);
    { const I = await info(); ok('…its p = SciPy (wilcoxon, normal approximation with continuity correction)', I.rows && near(I.rows[0].p, R.waves.p, 1e-9), { got: I.rows, want: R.waves }); }

    // ---------- skewed incomes ----------
    await open(SETS.income);
    { const I = await info();
      ok('skewed incomes in four regions: Kruskal–Wallis first and a box plot first, with why (skewed, as incomes are)', I.offer.main[0] === 'kruskal' && I.plots[0] === 'box' && /strongly skewed \(a long tail of large values, as incomes and prices are\)/.test(I.offer.hint), I.offer); }
    await q('[data-do="calm-run"]').click(); await settle(700);
    { const I = await info(); ok('…H and p = SciPy (kruskal)', I.overall && near(I.overall.stat, R.income.H, 1e-9) && near(I.overall.p, R.income.p, 1e-9), { got: I.overall, want: R.income }); }

    // ---------- wages: multiple regression ----------
    const coefsOk = (lm, W) => lm && lm.coefs && lm.coefs.length === W.coef.length && W.coef.every(w => { const c = lm.coefs.find(x => x.term === w.term); return c && near(c.b, w.b, 1e-9) && near(c.se, w.se, 1e-8) && near(c.p, w.p, 1e-7) && near(c.ci[0], w.ci[0], 1e-8) && near(c.ci[1], w.ci[1], 1e-8); })
      && near(lm.r2, W.r2, 1e-10) && near(lm.adjR2, W.adjR2, 1e-10) && near(lm.F, W.F, 1e-9) && near(lm.pF, W.pF, 1e-7) && lm.n === W.n;
    await open(SETS.wages);
    { const I = await info();
      ok('wages and what may explain them: multiple regression offered first, with the columns it uses and why the logarithm', I.offer.main[0] === 'regress' && /^The test that fits: Multiple regression/.test(await fits()) && /education_years, experience_years, female, sector/.test(I.offer.hint) && /strongly skewed, so its logarithm is used/.test(I.offer.hint), { offer: I.offer, fits: await fits() }); }
    await q('[data-do="calm-run"]').click(); await settle(800);
    { const I = await info(), pl = await plain();
      ok('…on the logarithm of the wage: every coefficient, SE, p, 95% interval, R², adjusted R², F = statsmodels', I.lm && I.lm.log === true && coefsOk(I.lm, R.wages.log), { got: I.lm && { log: I.lm.log, coefs: I.lm.coefs, r2: I.lm.r2 }, want: R.wages.log });
      ok('…one plain sentence: what goes with the wage, as percent changes, and how much they explain', /^Multiple regression of hourly_wage_usd \(on a log scale\): hourly_wage_usd goes up with education_years \(\+[\d.]+% per unit of education_years, p [<=]/.test(pl) && /Together they explain [\d.]+% of its variation \(R² [\d.]+\)\.$/.test(pl), pl); }
    await q('[data-other="result"] summary').click(); await settle(300);
    ok('…shown: the coefficients (6 rows, the sector against its first level) and the fit', (await q('[data-lm="coefs"] tbody tr').count()) === 6 && /^R² = [\d.]+ \(adjusted [\d.]+\)/.test((await q('[data-lm="fit"]').textContent()) || '') && /\(vs services\)/.test((await q('[data-lm="coefs"]').textContent()) || ''), null);
    await q('[data-lm="coefs"]').scrollIntoViewIfNeeded(); await shot('social-regression');
    { const e = await lastLog('test'); ok('…the log names the outcome and every column', !!e && /^Multiple regression of the logarithm of hourly_wage_usd on education_years, experience_years, female, sector, ordinary least squares/.test(e.body), e && e.body); }
    await view('all'); await open(SETS.wages);
    ok('All options: the outcome is a setting (the logarithm chosen); no correction, no comparisons', (await q('select[aria-label="Outcome"]').count()) === 1 && (await q('select[aria-label="Correction"]').count()) === 0 && (await q('select[aria-label="Outcome"]').inputValue()) === 'log', null);
    await q('select[aria-label="Outcome"]').selectOption('raw'); await settle(400); await q('[data-do="show"]').click(); await settle(800);
    { const I = await info(); ok('…the wage as it is = statsmodels too', I.lm && I.lm.log === false && coefsOk(I.lm, R.wages.raw), { got: I.lm && I.lm.coefs, want: R.wages.raw }); }
    await view(null);

    // ---------- series over time ----------
    await open(SETS.monthly);
    { const I = await info();
      ok('a monthly series: one line per column over the months, no test', I.st.shape === 'series' && I.st.time === 'month' && I.order.join() === R.monthly.cols.join() && I.rowsN.every(n => n === R.monthly.n) && I.plots[0] === 'line' && I.offer.kind === 'series' && !I.offer.main.length, I); }
    await open(SETS.years);
    { const I = await info();
      ok('years as columns (World Bank style, .. missing): a line per country over the years, the indicator as the value, no test', I.st.shape === 'series' && I.st.time === 'year' && I.st.value === R.years.label && I.order.join() === R.years.countries.join() && I.rowsN.reduce((a, b) => a + b, 0) === R.years.points && I.plots[0] === 'line' && I.offer.kind === 'series', I); }
    { const P = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st), o = X.plotProps(st, C, 'line'); return { kind: o.kind, colX: o.colX, colGroup: o.colGroup, rows: o.table.trim().split('\n').length - 1 }; });
      ok('…its plot is a line plot over the years, a line per country, every point', P.kind === 'line' && P.colX === 'year' && P.colGroup === 'Country Name' && P.rows === R.years.points, P); }
    await shot('social-years');

    // ---------- multiple choice, and one number per category ----------
    await open(SETS.multi);
    { const I = await info(), want = R.multi.pct, got = {}; I.order.forEach((a, i) => { got[a] = I.describe[i]; });
      ok('a multiple-choice question: the share of respondents who chose each answer = counted, a bar each, no test (said why)', I.st.shape === 'multi' && Object.keys(want).every(k => near(got[k], want[k], 1e-12)) && I.plots[0] === 'bar' && !I.offer.main.length && /add up to more than 100%/.test(I.offer.missing), { got, want, I }); }
    await open(SETS.shares);
    { const I = await info(); ok('one number per category: a bar each, no test (said why)', I.plots[0] === 'bar' && I.offer.kind === 'summary' && !I.offer.main.length && /one value: a bar each/.test(I.offer.missing), I); }
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 23, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
