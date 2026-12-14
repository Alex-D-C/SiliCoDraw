// The Data workspace on surveys and economics, round 10 (item 87, round 10; 2026-12-08). A step file for the checks' Playwright runner (shot.js),
// at the tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up: ref-social2.json holds them
// (written into data/ here) and what pandas, NumPy and SciPy compute on them (make-ref-social2.py). Real clicks where a person would click.
// What each step proves:
// - five statements on one agreement scale with an arm and a survey weight (a column named weight): the weight is said (Kish's n = NumPy) and never
//   the value; diverging bars (the editor's kind likert) are the first plot, a panel per arm, the weighted counts = NumPy, the statements in the order
//   of the weighted share that agrees, the bars and the percent in each part drawn; the test that fits stays Mann–Whitney (p = SciPy, unweighted);
//   All options: the percent table = NumPy; Unweighted: the counts = NumPy and n under the bars; no panels: one bar per statement; Put in the figure
// - region × employment with a weight (wt): the counts and chi-square = SciPy (unweighted, said); the percent of each row, column and the total,
//   weighted and unweighted = pandas.crosstab
// - incomes by region with pweight: the weighted mean, the plain mean and Kish's effective n per region = NumPy, shown in the Survey weight panel
// - a long panel (country, year, value; 10 countries): a line per country, small multiples (more than 8 lines); an index with 2005 = 100 and the
//   percent change on the year before = pandas; a log axis; one plot again; an indicator column: the second indicator's values
// - quarters with thousands separators and percent signs: the tidy copy = the made-up values; read as a quarterly series on decimal years, each column
//   its own panel and y axis (their sizes differ), the change on a year earlier = pandas
// - fiscal years with currency signs and negatives in parentheses: the tidy copy = the made-up values, parentheses said
// - a Stata-style export with a row of value labels and -9 / -99 codes: the tidy copy = the generator's truth (labels in place of codes, codes empty)
// - a monthly series over five years: the plot's x axis in decimal years = Python's calendar, labeled Year
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-social2.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { likert: 'made-up-likert.csv', wcross: 'made-up-wcross.csv', wincome: 'made-up-wincome.csv', panel: 'made-up-panel.csv', panelind: 'made-up-panelind.csv', quarters: 'made-up-quarters.csv', fiscal: 'made-up-fiscal.csv', coded: 'made-up-coded.csv', monthly: 'made-up-monthly.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const props = kind => ev(kind => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st), o = Object.assign({}, DEF.dplot, X.plotProps(st, C, kind || 'line')); return o; }, kind);
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), O = X.testOffer(st, C), P = X.plotSuggest(st, C), a = C.results && C.results.all;
    return { st: JSON.parse(JSON.stringify({ shape: st.shape, group: st.group, value: st.value, subject: st.subject, series: st.series || null, time: st.roles && st.roles.time, weight: st.roles && st.roles.weight })), offer: { main: O.main, kind: O.kind }, plots: P.best.map(b => b.k), order: C.order,
      rows: a ? a.rows.map(r => ({ p: r.p })) : null, ana: C.T.head, anaRows: C.T.cols[0] ? Array.from({ length: C.T.n }, (_, i) => C.T.cols.map(c => c.raw[i])) : [] }; });
  // the analysis table of a series as {series|time: value}
  const seriesVals = I => { const h = I.ana, out = {}; for (const r of I.anaRows) { const g = h.indexOf(I.st.group), t = h.indexOf(I.st.time), v = h.indexOf(I.st.value); out[r[g] + '|' + r[t]] = +r[v]; } return out; };
  const draw = o => ev(o => drawDplot(Object.assign({ id: 'chk', type: 'dplot', x: 0, y: 0, s: 1, r: 0 }, o)), o);
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- statements on one scale, with a survey weight ----------
    const L = R.likert, lab = n => n.replace(/_/g, ' ');
    await open(SETS.likert);
    { const I = await info(), say = (await q('[data-wt-say]').first().textContent().catch(() => '')) || '', K = await ev(() => window.__sdtWorkspace.weightOf(window.__sdtWorkspace.W().set.T));
      ok('a column named weight beside answers on a scale: read as a survey weight, said with Kish’s effective n (= NumPy), never the value or the group', /^weight is read as a survey weight: the shares are weighted/.test(say) && K && near(K.kish, L.kish, 1e-12) && I.st.value !== 'weight' && I.st.group === 'arm', { say, K, st: I.st });
      ok('…diverging bars of every statement are the first plot; the test that fits stays Mann–Whitney (one statement, unweighted)', I.plots[0] === 'likert' && I.offer.main[0] === 'mannwhitney' && I.st.value === L.statements[0], { plots: I.plots, offer: I.offer, st: I.st }); }
    { const o = await props('likert'), rows = o.table.split('\n').slice(1).map(l => l.split('\t')), got = {}; rows.forEach(r => { (got[r[3] + '|' + r[0]] = got[r[3] + '|' + r[0]] || [])[L.levels.indexOf(r[1])] = +r[2]; });
      const good = L.arms.every(a => L.statements.every(s => (got[a + '|' + lab(s)] || []).every((v, j) => near(v, L.w[a + '|' + s][j], 1e-9)) && (got[a + '|' + lab(s)] || []).length === 5));
      ok('…its table: the weighted count of each answer per arm and statement = NumPy, a panel per arm, the answers in the scale’s order', o.kind === 'likert' && o.colFacet === 'arm' && o.order === L.levels.join('\n') && good && rows.length === 50 && o.xlabel === 'Percent of answers (weighted)', { o: { kind: o.kind, colFacet: o.colFacet, order: o.order, n: rows.length, xlabel: o.xlabel }, got: Object.entries(got).slice(0, 2) });
      const svg = await draw(o), labels = [...svg.matchAll(/text-anchor="end">([^<]+)</g)].map(m => m[1]), D = await ev(o => { const D = lkData(o); return { items: D.items, pct: D.panels.map(p => ({ name: p.name, rows: p.rows.map(r => ({ name: r.name, pct: r.pct })) })) }; }, o);
      const pctOk = D.pct.every(p => p.rows.every(r => { const s = L.statements.find(x => lab(x) === r.name); return r.pct.every((v, j) => near(v, L.pctW[p.name + '|' + s][j], 1e-9)); }));
      ok('…drawn: 5 statements × 2 panels, sorted by the weighted share that agrees (= NumPy’s order), each part’s percent = NumPy, the line at 0 and the key', /data-lk-bars="5x2"/.test(svg) && /data-lk-zero/.test(svg) && D.items.join() === L.orderW.map(lab).join() && labels[0] === lab(L.orderW[0]) && pctOk && (svg.match(/data-lk="/g) || []).length >= 40, { items: D.items, labels: labels.slice(0, 6), pctOk }); }
    await shot('social2-likert');
    await q('[data-do="calm-run"]').click(); await settle(700);
    { const I = await info(); ok('…Mann–Whitney on the first statement: p = SciPy (the rows unweighted, as said)', I.rows && near(I.rows[0].p, L.mw.p, 1e-9), { got: I.rows, want: L.mw }); }
    await view('all'); await open(SETS.likert);
    { const cells = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-lk="table"] tbody tr')].map(tr => ({ k: tr.getAttribute('data-lk-row'), c: [...tr.children].map(td => td.textContent) })));
      const want = L.arms.flatMap(a => L.statements.map(s => ({ k: a + ' / ' + s, p: L.pctW[a + '|' + s] })));
      ok('All options: the Likert panel’s table: the weighted percent of each answer per arm and statement = NumPy (one decimal)', cells.length === 10 && want.every(w => { const c = cells.find(x => x.k === w.k); return c && w.p.every((v, j) => c.c[3 + j] === (Math.round(v * 10) / 10).toFixed(1) + '%'); }), cells.slice(0, 2)); }
    await q('[data-pan="likert"] [data-do="wt-off"]').click(); await settle(600);
    { const o = await props('likert'), rows = o.table.split('\n').slice(1).map(l => l.split('\t')), good = rows.every(r => { const s = L.statements.find(x => lab(x) === r[0]); return +r[2] === L.n[r[3] + '|' + s][L.levels.indexOf(r[1])]; });
      ok('…Unweighted: every row counted once (= NumPy), n under the bars, the axis says so; the plain reading says the weight is not used', good && o.showN !== false && o.xlabel === 'Percent of answers' && /\(a survey weight\) is not used/.test((await q('[data-wt-say]').first().textContent()) || ''), { o: { showN: o.showN, xlabel: o.xlabel }, bad: rows.filter(r => !L.statements.some(x => lab(x) === r[0])).slice(0, 2) }); }
    await q('select[aria-label="Likert panels"]').selectOption(''); await settle(600);
    { const o = await props('likert'), svg = await draw(o); ok('…no panels: one bar per statement, over both arms', o.colFacet === '' && /data-lk-bars="5x1"/.test(svg), { colFacet: o.colFacet }); }
    await q('[data-pan="likert"] [data-do="plot-likert"]').click(); await settle(900);
    { const P = await ev(() => (fig.get().objects || []).filter(o => o.type === 'dplot' && o.kind === 'likert').map(o => ({ dataPlot: o.dataPlot, h: o.h, w: o.w, facet: o.colFacet })));
      ok('…Put in the figure: a Likert plot placed, following this analysis (dataPlot), taller than wide enough for its rows', P.length === 1 && /^p\d+$/.test(P[0].dataPlot || '') && P[0].h > 0, P); }
    await view(null);

    // ---------- a crosstab with a weight ----------
    const X = R.wcross;
    await open(SETS.wcross);
    { const c = await ev(() => { const S = window.__sdtWorkspace, st = S.A().state, T = S.W().set.T, x = S.xtOf(T, st); if (!x) return { st: JSON.parse(JSON.stringify(st)), R: [], K: [] }; const t = S.xtCount(T, x), cs = S.chiSquare(t.t); return { R: t.R, K: t.K, t: t.t, chi2: cs.stat, p: cs.p, df: cs.df }; });
      ok('region × employment with a weight (wt): the counts and the chi-square = SciPy (on the counts, unweighted)', c.R.join() === X.rows.join() && c.K.join() === X.cols.join() && JSON.stringify(c.t) === JSON.stringify(X.counts) && near(c.chi2, X.chi2, 1e-9) && near(c.p, X.p, 1e-9) && c.df === X.df, c); }
    await view('all'); await open(SETS.wcross);
    const xtCells = () => ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-xt="1"] tbody tr[data-g]')].map(tr => [...tr.children].slice(1, -1).map(td => (/\(([\d.]+)%\)/.exec(td.textContent) || [])[1])));
    const pctIs = (got, want) => got.length === want.length && want.every((r, i) => r.every((v, j) => got[i][j] === (Math.round(v * 10) / 10).toFixed(1)));
    { const g = await xtCells(), cap = (await q('[data-xt="1"] caption').textContent()) || '';
      ok('…the percent of each row, weighted by wt = pandas.crosstab (the counts as counted; said)', pctIs(g, X.pctW_row) && /weighted by wt/.test(cap) && (await q('[data-xt-wt="wt"]').count()) === 1, { g, cap }); }
    await q('select[aria-label="Percent of"]').selectOption('col'); await settle(500);
    { const g = await xtCells(); ok('…of each column, weighted = pandas.crosstab', pctIs(g, X.pctW_col), g); }
    await q('select[aria-label="Percent of"]').selectOption('all'); await settle(500);
    { const g = await xtCells(); ok('…of the total, weighted = pandas.crosstab', pctIs(g, X.pctW_all), g); }
    await q('[data-pan="weight"] [data-do="wt-off"]').click(); await settle(600);
    await q('select[aria-label="Percent of"]').selectOption('row'); await settle(500);
    { const g = await xtCells(); ok('…Unweighted: the percent of each row of the counts = pandas.crosstab', pctIs(g, X.pctN_row), g); }

    // ---------- weighted means ----------
    await open(SETS.wincome);
    { const I = await info(), M = await ev(() => { const S = window.__sdtWorkspace, st = S.A().state, T = S.W().set.T; return S.wtMeans(T, st, S.compute(T, st)); }), rows = await q('[data-wt="means"] tbody tr').count();
      const good = M && M.length === 4 && M.every(m => { const w = R.wincome.groups[m.group]; return w && m.n === w.n && near(m.wmean, w.wmean, 1e-12) && near(m.mean, w.mean, 1e-12) && near(m.kish, w.kish, 1e-12); });
      ok('incomes by region with pweight: income the value, region the group; the weighted mean, the mean and Kish’s n per region = NumPy, in the Survey weight panel', I.st.value === 'income' && I.st.group === 'region' && good && rows === 4, { st: I.st, M }); }
    await view(null);

    // ---------- a long panel ----------
    const P = R.panel;
    await open(SETS.panel);
    { const I = await info(), o = await props('line');
      ok('a long panel (country, year, value): a line per country over the years, no test; 10 lines: small multiples on the same axes, said', I.st.shape === 'series' && I.st.series.form === 'panel' && I.st.group === 'country' && I.st.time === 'year' && I.order.join() === P.countries.join() && I.offer.kind === 'series' && !I.offer.main.length && I.plots[0] === 'line' && o.facets === 'same' && !o.endLabels && /10 lines: drawn as small multiples/.test((await q('[data-pan="series"]').textContent()) || ''), { st: I.st, plots: I.plots, facets: o.facets });
      const svg = await draw(o); ok('…the editor draws 10 panels, each its own line over the others in gray', (svg.match(/data-facet="/g) || []).length === 10 && (svg.match(/data-facet-line=/g) || []).length === 10, svg.length); }
    await shot('social2-panel');
    await q('select[aria-label="Series show"]').selectOption('index'); await settle(500); await q('select[aria-label="Index base"]').selectOption('2005'); await settle(600);
    { const I = await info(), v = seriesVals(I), o = await props('line'), good = P.countries.every(c => Object.entries(P.index2005[c]).every(([y, w]) => near(v[c + '|' + y], w, 1e-9)));
      ok('…an index, 2005 = 100: every value = pandas; the axis says what it is', good && Object.keys(v).length === 209 && o.ylabel === 'GDP per capita (index, 2005 = 100)', { n: Object.keys(v).length, ylabel: o.ylabel, s: Object.entries(v).slice(0, 3) }); }
    await q('select[aria-label="Series show"]').selectOption('pct'); await settle(600);
    { const I = await info(), v = seriesVals(I), want = P.countries.flatMap(c => Object.entries(P.pct[c]).map(([y, w]) => [c + '|' + y, w]));
      ok('…the percent change on the year before = pandas (the year after a gap has none)', want.every(([k, w]) => near(v[k], w, 1e-9)) && Object.keys(v).length === want.length && !('Dovania|2011' in v), { n: Object.keys(v).length, want: want.length }); }
    await q('select[aria-label="Series show"]').selectOption('level'); await settle(500); await q('[data-sr="log"]').check(); await settle(600);
    { const o = await props('line'); ok('…the values again, on a log axis', o.yscale === 'log10' && o.ylabel === 'GDP per capita', { yscale: o.yscale, ylabel: o.ylabel }); }
    await q('select[aria-label="Series panels"]').selectOption(''); await settle(600);
    { const o = await props('line'); ok('…one plot again (the key at the right: more than 8 lines to name at their ends)', o.facets === '' && !o.endLabels && o.legend !== false, { facets: o.facets, endLabels: o.endLabels }); }
    await open(SETS.panelind);
    await q('select[aria-label="Indicator"]').selectOption(R.panelind.inds[1]); await settle(600);
    { const I = await info(), v = seriesVals(I), o = await props('line'), want = Object.entries(R.panelind.second);
      ok('an indicator column: the second indicator’s values, a line per country named at its end, the axis named after it', want.every(([k, w]) => near(v[k], w, 1e-12)) && Object.keys(v).length === want.length && I.st.value === R.panelind.inds[1] && o.endLabels === 'end' && !o.facets, { n: Object.keys(v).length, value: I.st.value, end: o.endLabels });
      const svg = await draw(o); ok('…the editor names the 4 lines at their ends, no key', /data-dp-endlabels="4"/.test(svg), null); }

    // ---------- quarters, fiscal years, a codebook: the tidy copy ----------
    const copyRows = () => ev(() => { const T = window.__sdtWorkspace.W().set.T; return { name: window.__sdtWorkspace.W().name, head: T.head, rows: Array.from({ length: T.n }, (_, i) => T.cols.map(c => c.raw[i])) }; });
    await open(SETS.quarters);
    await q('[data-do="tidy"]').first().click(); await settle(1500);
    { const Cq = await copyRows(), I = await info(), good = Cq.rows.length === 24 && R.quarters.tidy.every((r, i) => Cq.rows[i][0] === r[0] && +Cq.rows[i][1] === r[1] && +Cq.rows[i][2] === r[2]);
      const dec = I.anaRows.every(r => { const k = Object.keys(R.quarters.dec).find(kk => near(R.quarters.dec[kk], +r[0], 1e-12)); return !!k; }), o = await props('line');
      ok('quarters with thousands separators and percent signs: the tidy copy holds the plain numbers; read as a quarterly series on decimal years (2015Q2 = 2015.25), each column its own panel and y axis', /-tidy\.csv$/.test(Cq.name) && good && I.st.shape === 'series' && I.st.series.per === 'quarter' && dec && o.facets === 'free' && o.xlabel === 'Year', { name: Cq.name, good, series: I.st.series, facets: o.facets, xlabel: o.xlabel }); }
    await q('select[aria-label="Series show"]').selectOption('yoy'); await settle(600);
    { const I = await info(), h = I.ana, got = {}; for (const r of I.anaRows) if (r[h.indexOf('series')] === 'gdp_musd') got[+r[0]] = +r[1];
      const want = Object.entries(R.quarters.yoy); ok('…the percent change on a year earlier (four quarters before) = pandas', want.every(([k, w]) => near(got[R.quarters.dec[k]], w, 1e-9)) && Object.keys(got).length === want.length, { n: Object.keys(got).length, want: want.length }); }
    await open(SETS.fiscal);
    { const t = (await q('[data-tidy="what"]').first().textContent().catch(() => '')) || ''; ok('fiscal years with currency signs and parentheses: the tidy copy offered, the currency taken off and the parentheses said', /revenue: .*read as plain numbers \(the unit \$ taken off/.test(t) && /balance: .*in parentheses read as negative/.test(t), t); }
    await q('[data-do="tidy"]').first().click(); await settle(1500);
    { const Cq = await copyRows(), I = await info(), good = Cq.rows.length === 12 && R.fiscal.tidy.every((r, i) => Cq.rows[i][0] === r[0] && (r[1] === null ? ['', '..'].includes(Cq.rows[i][1]) : +Cq.rows[i][1] === r[1]) && +Cq.rows[i][2] === r[2]);
      ok('…the copy = the made-up values (negatives from the parentheses, .. kept as a missing value), read as a series over fiscal years', good && I.st.shape === 'series' && I.st.series.per === 'fiscal', { rows: Cq.rows.slice(0, 3), series: I.st.series }); }
    await open(SETS.coded);
    { const t = (await q('[data-tidy="what"]').first().textContent().catch(() => '')) || '';
      ok('a Stata-style export: the row of value labels and the codes for missing answers said', /a row of value labels under the header left out/.test(t) && new RegExp('educ: ' + R.coded.nMissEduc + ' cells hold -9, not in the row of value labels').test(t) && /satisfied: codes kept as numbers/.test(t), t); }
    await q('[data-do="tidy"]').first().click(); await settle(1500);
    { const Cq = await copyRows(), I = await info(), good = Cq.rows.length === R.coded.tidy.length && R.coded.tidy.every((r, i) => r.every((v, j) => String(Cq.rows[i][j]) === v));
      ok('…the copy = the generator’s truth: sex and educ as their names, -9 and -99 empty, NA and - as they were; sex read as the group', good && I.st.group === 'sex', { first: Cq.rows.slice(0, 3), want: R.coded.tidy.slice(0, 3), group: I.st.group }); }

    // ---------- a monthly series over five years ----------
    await open(SETS.monthly);
    { const I = await info(), o = await props('line'), xs = I.anaRows.map(r => +r[0]), want = Object.values(R.monthly.dec);
      ok('a monthly series over five years: the x axis in decimal years (the first day of each month) = Python’s calendar, labeled Year', I.st.shape === 'series' && xs.length === want.length && xs.every((x, i) => near(x, want[i], 1e-12)) && o.xlabel === 'Year', { first: xs.slice(0, 3), want: want.slice(0, 3), xlabel: o.xlabel }); }
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 30, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
