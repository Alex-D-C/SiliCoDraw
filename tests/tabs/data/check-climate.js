// Climate and seasonal time series in the Data workspace, round climate (2026-12-09). A step file for the checks' Playwright runner (shot.js),
// at the tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The series are made up: ref-climate.json holds them
// (written into data/ here) and what NumPy, SciPy, pandas and statsmodels compute on them (make-ref-climate.py). Real clicks where a person would click.
// What each step proves:
// - a station's monthly temperature (2001-03 dates, 4 months missing): read as a series without a question; the Climate panel says monthly, how
//   many months and which are missing; the climatology over the full record, then over 1991–2020 (chosen in the menu, a setup step that Undo
//   takes back) = NumPy; Show → anomalies: every month's anomaly against 1991–2020 = NumPy, the axis named as an anomaly; the seasonal means
//   (December counted to the next winter, a missing December leaves its winter out) = pandas; the 12-month running mean over the series = pandas
//   rolling, drawn in color over the series in gray
// - Show the trend: logged once; least squares per decade with its interval, Mann–Kendall (written from its definition), Sen's slope and its
//   interval (SciPy theilslopes), the lag-1 autocorrelation of the residuals = the reference; said in plain words, with the caveat
// - the anomaly bars and the climatology put into the figure: the editor's bar kind (one bar per complete year, vermillion above, blue below;
//   the years without a bar said) and line kind (mean ± 1 SD per calendar month) = the reference; both follow a change of the base period;
//   Replay computes the logged trend again and finds it the same
// - two stations of daily values written 15/01/2016: read as a line per station, the format said; the gaps said; the month that fails the 3/5
//   rule said; each station's climatology from its monthly means = NumPy; its anomalies and its 30-day running mean = pandas
// - yearly values (1900–2023): anomalies against 1961–1990, the last 60 bars, the 10-year running mean, the trend with the interval widened for
//   the autocorrelation (Santer et al. 2000) = the reference
// - the day of first flowering (whole days, so ties; a year missing): Mann–Kendall with the tie correction and Sen's slope, in days per decade
// - a year and a month name in two columns, and a row per year with a column per month: a copy with one date column offered, made with one
//   click, byte for byte as the reference; the rain copy read as monthly totals: seasons and years = pandas
// - monthly sales written Jan 2019: totals per year; dates written twelve ways: each read as its date (01/02/2019 … told from its regular steps); a tie both ways (02/03/2020 … 06/03/2020) left to the reading, which says it cannot be told
// - a short daily series written day/month/year: the placed line reads its dates; no page errors; the data files never change
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-climate.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, (rel || 1e-9) * Math.abs(b)));
  const errs = []; page.on('pageerror', e => errs.push(String(e.message).slice(0, 300)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { monthly: 'made-up-monthly.csv', daily: 'made-up-daily.csv', annual: 'made-up-annual.csv', pheno: 'made-up-pheno.csv', rain: 'made-up-rain.csv', mwide: 'made-up-mwide.csv', sales: 'made-up-sales.csv' };
  const bytes = {};
  for (const k of Object.keys(SETS)) { fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv); bytes[SETS[k]] = R[k].csv; }
  for (const k of Object.keys(R.formats)) { const n = 'made-up-date-' + k + '.csv'; fs.writeFileSync(path.join(DATA, 'data', n), R.formats[k].csv); bytes[n] = R.formats[k].csv; }
  fs.writeFileSync(path.join(DATA, 'data', 'made-up-date-tie.csv'), R.tie.csv); bytes['made-up-date-tie.csv'] = R.tie.csv;
  const short = 'date,temp_c\n' + R.daily.csv.split('\n').filter(l => /^Hilltop,\d\d\/\d\d\/2016,/.test(l)).map(l => l.slice(8)).join('\n') + '\n';
  fs.writeFileSync(path.join(DATA, 'data', 'made-up-short.csv'), short); bytes['made-up-short.csv'] = short;
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(700); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const cp = s => q('[data-pan="climate"] ' + s);
  const text = async s => ((await q(s).first().textContent().catch(() => '')) || '');
  const pick = async (label, v) => { await cp('select[aria-label="' + label + '"]').selectOption(v); await settle(900); };
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st);
    return { name: X.W().name, st: JSON.parse(JSON.stringify({ shape: st.shape, series: st.series || null })), order: C.order, head: C.T.head, rows: Array.from({ length: C.T.n }, (_, i) => C.T.cols.map(c => c.raw[i])), notes: C.T.srNotes || [], log: X.A().log.map(e => e.kind) }; });
  const props = kind => ev(kind => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st); return Object.assign({}, DEF.dplot, X.plotProps(st, C, kind || 'line')); }, kind);
  // the analysis table of a series as {series|time: value}: the times as decimal years mapped back to labels through the reference's own labels
  const byLine = (I, line) => { const out = []; const g = I.head.indexOf('series') >= 0 ? I.head.indexOf('series') : 0, v = I.head.indexOf('value') >= 0 ? I.head.indexOf('value') : 2; for (const r of I.rows) if (r[g] === line) out.push(+r[v]); return out; };
  const climRows = () => ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-pan="climate"] [data-cl="clim"] tbody tr')].map(r => ({ m: +r.dataset.m, mean: +r.dataset.mean, sd: +r.dataset.sd, n: +r.dataset.n })));
  const climOk = (rows, E) => rows.length === 12 && rows.every(r => near(r.mean, E[r.m].mean) && near(r.sd, E[r.m].sd) && r.n === E[r.m].n);
  const placedN = () => ev(() => (window.__sdtWorkspace.A().placed || []).length);
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  const put = async kind => { const n0 = await placedN(); await cp('button[data-do="plot-' + kind + '"]').click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 8000 }).catch(() => {}); await settle(500); return n0; };
  const tsv = t => String(t || '').split('\n').map(l => l.split('\t'));
  const fileOf = n => { const f = path.join(DATA, 'data', n); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
  const trendRow = g => ev(g => { const r = document.querySelector('.sdt[data-tab="workspace"] [data-pan="climate"] [data-cl="trend"] tr[data-g="' + g + '"]'); return r ? { slope: +r.dataset.slope, p: +r.dataset.p, mkp: +r.dataset.mkp, sen: +r.dataset.sen, r1: +r.dataset.r1, text: r.textContent } : null; }, g);
  const trendNow = g => ev(g => { const X = window.__sdtWorkspace; return X.clTrendAll(X.W().set.T, X.A().state.series).find(r => r.name === g) || null; }, g);
  const trendOk = (t, E) => !!t && !t.why && t.n === E.n && ['slope', 'se', 'lo', 'hi', 'intercept'].every(k => near(t.ols[k], E.ols[k])) && near(t.ols.p, E.ols.p, 1e-7) && near(t.r1, E.r1) && near(t.neff, E.neff) &&
    ['S', 'var', 'Z', 'tau'].every(k => near(t.mk[k], E.mk[k])) && near(t.mk.p, E.mk.p, 1e-7) && ['slope', 'lo', 'hi'].every(k => near(t.sen[k], E.sen[k])) && (E.adj ? !!t.adj && ['se', 'lo', 'hi'].every(k => near(t.adj[k], E.adj[k])) && near(t.adj.p, E.adj.p, 1e-7) : !(t.adj && t.neff < t.n));
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- a station's monthly temperature ----------
    const M = R.monthly;
    await open(SETS.monthly);
    { const I = await info(), t = await text('[data-pan="climate"] [data-cl="read"]');
      ok('monthly temperature (2001-03 dates): read as a series over time without a question; the Climate panel says monthly, 500 months, and the 4 missing ones', I.st.shape === 'series' && I.st.series.form === 'time' && !(await q('.dw-guide').count()) && /^Monthly values of temperature \(°C\)\. 500 months from 1981-01 to 2022-12, 4 missing: 1998-03; 2005-07 to 2005-08; 2012-12\.$/.test(t), [I.st, t]); }
    ok('…the climatology of each calendar month over the full record (mean, SD, years) = NumPy', climOk(await climRows(), M.climFull), await climRows());
    { const n0 = (await info()).log.length; await pick('Base period', '1991-2020'); const I = await info(), t = await text('[data-pan="climate"] [data-cl="base"]');
      ok('…base period 1991–2020 chosen: a setup step; the climatology over 1991–2020 = NumPy; the base said', I.st.series.clBase === '1991-2020' && climOk(await climRows(), M.clim9120) && /^Base period 1991–2020\. An anomaly is a value minus the mean of its calendar month over those years/.test(t), [I.st.series, t]); }
    { await q('[data-do="undo"]').first().click(); await settle(900); const I = await info();
      ok('…Undo takes the base period back to the full record', !I.st.series.clBase && climOk(await climRows(), M.climFull), I.st.series);
      await q('[data-do="redo"]').first().click().catch(() => {}); await settle(900); if ((await info()).st.series.clBase !== '1991-2020') await pick('Base period', '1991-2020'); }
    { await q('select[aria-label="Series show"]').selectOption('anom'); await settle(1000); const I = await info(), o = await props('line'), got = byLine(I, 'temperature_c'), want = Object.values(M.anom9120);
      const lab = Object.keys(M.anom9120).sort(), wantS = lab.map(k => M.anom9120[k]);
      ok('Show → anomalies: every month’s anomaly against 1991–2020 = NumPy (in time order), the y axis “temperature anomaly (°C)”, the note says how', got.length === want.length && got.every((v, i) => near(v, wantS[i])) && o.ylabel === 'temperature anomaly (°C)' && I.notes.some(n => /^anomalies against 1991–2020: each value minus the mean of its calendar month over those years$/.test(n)), { n: got.length, of: want.length, first: [got[0], wantS[0]], y: o.ylabel, notes: I.notes }); }
    { await cp('[data-cl="seasons-box"] summary').click(); await settle(300);
      const S = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-pan="climate"] [data-cl="seasons"] tbody tr')].map(r => ({ y: r.dataset.y, d: r.dataset })));
      const E = M.seasons, good = Object.entries(E).every(([y, d]) => { const r = S.find(x => x.y === y); return r && ['DJF', 'MAM', 'JJA', 'SON'].every(s => d[s] === undefined ? r.d[s.toLowerCase()] === 'undefined' : near(+r.d[s.toLowerCase()], d[s])); });
      const r13 = S.find(x => x.y === '2013'), note = await text('[data-pan="climate"] [data-cl="seasons-box"] + p');
      ok('…the seasonal means = pandas resample(QS-DEC); DJF 2013 has no value (December 2012 is missing); December counted to the next winter, said', good && r13 && r13.d.djf === 'undefined' && /DJF is December to February, counted to the year of its January: DJF 1982 is December 1981 with January and February 1982/.test(note), { good, r13: r13 && r13.d.djf, note }); }
    { const A = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-pan="climate"] [data-cl="seasons"] tbody tr')].filter(r => r.dataset.yr !== 'undefined').map(r => [r.dataset.y, +r.dataset.yr]));
      ok('…the annual means of complete years = NumPy (1998, 2005 and 2012 are not complete)', A.length === Object.keys(M.annual).length && A.every(([y, v]) => near(v, M.annual[y])), A.length); }
    { await q('select[aria-label="Series show"]').selectOption('level'); await settle(900); await pick('Running mean', '12'); const I = await info(), o = await props('line'), rm = byLine(I, '12-month running mean'), want = Object.keys(M.run12).sort().map(k => M.run12[k]);
      ok('the 12-month running mean drawn over the series = pandas rolling(12, center=True) on the full grid of months (none where a window has a gap); the series in gray, the mean in color; how it is centered, said', rm.length === want.length && rm.every((v, i) => near(v, want[i])) && /^temperature_c: #9ca3af\n12-month running mean: #0072b2$/.test(o.colors) && I.notes.some(n => /12-month running mean is centered \(from 6 steps before to 5 after\)/.test(n)), { n: rm.length, of: want.length, colors: o.colors }); }
    await shot('climate-monthly');
    // the trend
    { const n0 = (await info()).log.filter(k => k === 'cltrend').length; await cp('[data-do="cl-trend"]').click(); await settle(1200);
      const I = await info(), r = await trendRow('temperature_c'), t = await trendNow('temperature_c'), say = await text('[data-pan="climate"] [data-cl="trend-say"]'), ac = await text('[data-pan="climate"] [data-cl="autocorr"]');
      ok('Show the trend: logged once; least squares per decade with its interval, Mann–Kendall (from its definition), Sen’s slope and its interval, the lag-1 autocorrelation of the residuals = the reference', n0 === 0 && I.log.filter(k => k === 'cltrend').length === 1 && trendOk(t, M.trend) && r && near(r.slope, M.trend.ols.slope) && near(r.sen, M.trend.sen.slope), { t, r });
      ok('…said in plain words (rose by about 0.3118 °C per decade, Mann–Kendall agrees); no widening needed (the residuals are not positively autocorrelated), and no pre-whitening, said', /^From 1981 to 2022, the annual mean of temperature \(complete years\) rose by about 0\.3118 °C per decade \(95% CI 0\.2168 to 0\.4067; p < 0\.0001\)\. The Mann–Kendall test, which does not assume a straight line or normal values, agrees/.test(say) && /none to allow for\)\. No pre-whitening is applied\./.test(ac), [say, ac]);
      await settle(300); await ev(() => window.__sdtWorkspace.list()); await settle(300); await open(SETS.monthly); const I2 = await info();
      ok('…shown again after the list and back: not logged a second time', I2.log.filter(k => k === 'cltrend').length === 1 && !!(await trendRow('temperature_c')), I2.log); }
    // the plots into the figure
    { const i = await put('clanom'), o = await placedObj(i), T = o ? tsv(o.table) : [], want = M.annualAnom9120, cap = await text('[data-pan="climate"] [data-caption="clanom"]');
      const cols = o ? new Map(String(o.colors).split('\n').map(l => l.split(': '))) : new Map();
      ok('the anomaly bars put into the figure: the editor’s bar kind, one bar per complete year = NumPy (each year’s mean of its 12 monthly anomalies against 1991–2020), vermillion above and blue below; the missing years said', !!o && o.kind === 'bar' && o.err === 'none' && T.length - 1 === Object.keys(want).length && T.slice(1).every(r => near(+r[1], want[r[0]]) && cols.get(r[0]) === (+r[1] >= 0 ? '#d55e00' : '#0072b2')) && /no bar for 1998, 2005, 2012 \(not complete\)/.test(cap), { kind: o && o.kind, n: T.length - 1, cap }); }
    { const i = await put('climo'), o = await placedObj(i), T = o ? tsv(o.table) : [], by = {};
      for (const r of T.slice(1)) (by[r[0]] = by[r[0]] || []).push(+r[1]);
      const good = Object.keys(M.clim9120).every(m => { const v = by[m] || [], mean = v.reduce((a, b) => a + b, 0) / v.length; return v.length === M.clim9120[m].n && near(mean, M.clim9120[m].mean); });
      ok('the climatology put into the figure: the editor’s line kind with a band of ± 1 SD, every monthly value of 1991–2020 by calendar month (each month’s count and mean = NumPy)', !!o && o.kind === 'line' && o.err === 'sd' && o.colX === 'month' && good, { kind: o && o.kind, err: o && o.err, n: T.length - 1 }); }
    { await pick('Base period', ''); await settle(1200); const A = await ev(() => window.__sdtWorkspace.A().placed.map(p => fig.get().objects.find(x => x.id === p.element)).filter(Boolean).map(o => ({ kind: o.kind, table: o.table })));
      const bar = A.find(o => o.kind === 'bar'), T = bar ? tsv(bar.table) : [], cl = A.find(o => o.kind === 'line' && /^month\t/.test(o.table)), n = cl ? tsv(cl.table).length - 1 : 0;
      ok('…both follow the base period set back to the full record: the bars = the anomalies against 1981–2022 (NumPy), the climatology over every year', !!bar && T.slice(1).every(r => near(+r[1], M.annualAnomFull[r[0]])) && n === Object.values(M.climFull).reduce((a, c) => a + c.n, 0), { n, bar: !!bar }); }
    { await view('all'); await open(SETS.monthly); await q('[data-do="replay"]').click(); await settle(1000);
      const rows = await q('[data-replay] tbody tr').evaluateAll(t => t.map(r => [r.dataset.status, r.children[1].textContent, r.textContent.slice(0, 160)]));
      ok('Replay computes the logged trend again from the kept values: the same', rows.some(r => /trend/.test(r[1])) && rows.every(r => r[0] === 'same'), rows); await view(null); }

    // ---------- two stations of daily values ----------
    const D = R.daily;
    await open(SETS.daily);
    { const I = await info(), t = await text('[data-pan="climate"] [data-cl="read"]'), f = await text('[data-pan="climate"] [data-cl="fmt"]');
      ok('two stations of daily values written 15/01/2016: a line per station; the format said with the first date written out', I.st.shape === 'series' && I.st.series.form === 'panel' && I.st.series.id === 'station' && I.order.join() === 'Hilltop,Valley' && /^date is read as day\/month\/year: 01\/01\/2016 is 1 January 2016\.$/.test(f) && /in 2 series \(station: Hilltop, Valley; one line each\)/.test(t), [I.st.series, I.order, f, t]); }
    { const t = await text('[data-pan="climate"] [data-cl="read"]');
      ok('…the gaps said per station (missing days, gaps, the longest)', /Hilltop: 2,185 days from 2016-01-01 to 2021-12-31, 7 missing in 4 gaps \(the longest 4 days\): 2017-03-10 to 2017-03-13; 2019-07-01; 2019-07-15; 2019-07-20/.test(t) && /Valley: 2,186 days from 2016-01-01 to 2021-12-31, 6 missing in 5 gaps \(the longest 2 days\)/.test(t), t); }
    { const f = await text('[data-pan="climate"] [data-cl="failed"]');
      ok('…the month that fails the 3/5 rule at Hilltop said (2017-03: 4 days missing, 4 in a row); its climatology from the monthly means = NumPy', /^1 month at Hilltop left out of the monthly values: 2017-03 \(4 days missing, 4 in a row\)\. A month counts when no more than 5 days are missing and no more than 3 in a row \(the 3\/5 rule\)\.$/.test(f) && climOk(await climRows(), D.st.Hilltop.clim), [f, await climRows()]); }
    { await pick('Climate series', 'Valley'); const f = await text('[data-pan="climate"] [data-cl="failed"]');
      ok('…Valley chosen: its failed month (2018-11, 6 days missing) said, its climatology = NumPy', /^1 month at Valley left out of the monthly values: 2018-11 \(6 days missing, 2 in a row\)/.test(f) && climOk(await climRows(), D.st.Valley.clim), f); }
    { await q('select[aria-label="Series show"]').selectOption('anom'); await settle(1200); const I = await info(), good = D.stations.every(s => { const v = I.rows.filter(r => r[0] === s).map(r => +r[2]), w = Object.keys(D.st[s].anom).sort().map(k => D.st[s].anom[k]); return v.length === w.length && v.every((x, i) => near(x, w[i])); });
      ok('…Show → anomalies: each day minus its calendar month’s mean at its own station = NumPy (4,371 days)', good && I.rows.length === D.st.Hilltop.n + D.st.Valley.n, I.rows.length); }
    { await q('select[aria-label="Series show"]').selectOption('level'); await settle(900); await pick('Running mean', '30'); const I = await info();
      const good = D.stations.every(s => { const v = I.rows.filter(r => r[0] === s + ' (30-day running mean)').map(r => +r[2]), w = Object.keys(D.st[s].run30).sort().map(k => D.st[s].run30[k]); return v.length === w.length && v.every((x, i) => near(x, w[i])); });
      ok('…the 30-day running mean of each station = pandas rolling(30, center=True) on the full grid of days', good, I.order); }
    { await cp('[data-do="cl-trend"]').click(); await settle(1000); const t = await text('[data-pan="climate"] [data-cl="trend"]');
      ok('…6 complete years at most: no trend computed, the reason said in the table', /Hilltop.*A trend needs 8 or more years with a value \(here 5\)\..*Valley.*A trend needs 8 or more years with a value \(here 5\)\./.test(t), t); }
    await shot('climate-daily');

    // ---------- yearly values ----------
    const Y = R.annual;
    await open(SETS.annual);
    { await pick('Base period', '1961-1990'); const t = await text('[data-pan="climate"] [data-cl="base"]'); await q('select[aria-label="Series show"]').selectOption('anom'); await settle(900); const I = await info(), v = byLine(I, 'temperature_c'), w = Object.keys(Y.anom6190).sort().map(k => Y.anom6190[k]);
      ok('yearly values 1900–2023: base 1961–1990 (its mean said = NumPy), every year’s anomaly = NumPy', new RegExp('^Base period 1961–1990\\. Its mean is ' + (+Y.base6190.toPrecision(4)) + ' °C \\(30 years\\)').test(t) && v.length === w.length && v.every((x, i) => near(x, w[i])), [t, v.length]); }
    { const cap = await text('[data-pan="climate"] [data-caption="clanom"]'), o = await props('clanom'), T = tsv(o.table);
      ok('…the anomaly bars: the last 60 years (the editor draws at most 60), said', T.length - 1 === 60 && T[1][0] === '1964' && T.slice(1).every(r => near(+r[1], Y.anom6190[r[0]])) && /the last 60 of 124 bars \(the editor draws at most 60\): from 1964/.test(cap), [T.length, cap]); }
    { await q('select[aria-label="Series show"]').selectOption('level'); await settle(800); await pick('Running mean', '10'); const I = await info(), v = byLine(I, '10-year running mean'), w = Object.keys(Y.run10).sort().map(k => Y.run10[k]);
      ok('…the 10-year running mean = pandas (centered: 5 years before to 4 after)', v.length === w.length && v.every((x, i) => near(x, w[i])) && I.notes.some(n => /from 5 steps before to 4 after/.test(n)), v.length); }
    { await cp('[data-do="cl-trend"]').click(); await settle(1000); const t = await trendNow('temperature_c'), ac = await text('[data-pan="climate"] [data-cl="autocorr"]'), cls = await cp('[data-cl="autocorr"]').getAttribute('class');
      ok('…the trend = the reference; the residuals are autocorrelated (lag-1 r = 0.1514): the interval widened with n_eff (Santer et al. 2000) = the reference, flagged', trendOk(t, Y.trend) && cls === 'dw-flag' && new RegExp('with ' + (+Y.trend.neff.toPrecision(4)) + ' effectively independent years \\(Santer et al\\. 2000\\) the interval is ' + (+(10 * Y.trend.adj.lo).toPrecision(4)) + ' to ' + (+(10 * Y.trend.adj.hi).toPrecision(4)) + ' °C per decade').test(ac), [ac, t && t.adj]); }

    // ---------- the day of first flowering ----------
    await open(SETS.pheno);
    { await cp('[data-do="cl-trend"]').click(); await settle(1000); const t = await trendNow('first_flowering_doy'), r = await trendRow('first_flowering_doy');
      ok('the day of first flowering (whole days: ' + R.pheno.ties + ' values shared; 2003 missing): Mann–Kendall with the tie correction, Sen’s slope and its interval, in days per decade = the reference', trendOk(t, R.pheno.trend) && !!r && /−1\.914 days \(/.test(r.text) && /1985–2022 \(37\)/.test(r.text), [r && r.text, t && t.mk]); }

    // ---------- year and month in two columns; a row per year ----------
    await open(SETS.rain);
    { const t = await text('[data-pan="climate"] [data-cl="offer"]');
      ok('rainfall with the year and the month name in two columns: a copy with one date column offered (never made by itself)', /^This table holds year and month in two columns\. A series of months reads best with one date column: the copy has 360 rows with the date as 2001-03 first\. This file does not change\.$/.test(t) && fileOf('made-up-rain-dates.csv') === null, t); }
    { await cp('[data-do="cl-copy"]').click(); await page.waitForSelector('.dw[data-set="made-up-rain-dates.csv"]', { timeout: 10000 }).catch(() => {}); await settle(1000); const I = await info();
      ok('…one click: the copy written byte for byte as the reference and opened, read as a monthly series', fileOf('made-up-rain-dates.csv') === R.rain.copy && I.name === 'made-up-rain-dates.csv' && I.st.shape === 'series' && I.st.series.form === 'time', [I.name, I.st]); }
    { const agg = await cp('select[aria-label="Seasons and years as"]').inputValue(); await cp('[data-cl="seasons-box"] summary').click(); await settle(300);
      const S = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-pan="climate"] [data-cl="seasons"] tbody tr')].map(r => ({ y: r.dataset.y, d: r.dataset })));
      const good = Object.entries(R.rain.seasons).every(([y, d]) => { const r = S.find(x => x.y === y); return r && Object.keys(d).every(s => near(+r.d[s.toLowerCase()], d[s])); }) && Object.entries(R.rain.annual).every(([y, v]) => { const r = S.find(x => x.y === y); return r && near(+r.d.yr, v); });
      ok('…rainfall: seasons and years as totals by default; the seasonal and annual totals = pandas', agg === 'sum' && good, agg); }
    await open(SETS.mwide);
    { const t = await text('[data-pan="climate"] [data-cl="offer"]'); await cp('[data-do="cl-copy"]').click(); await page.waitForSelector('.dw[data-set="made-up-mwide-monthly.csv"]', { timeout: 10000 }).catch(() => {}); await settle(900);
      ok('a row per year with a column per month (Jan … Dec, Annual; *** missing): the copy with one row per month, byte for byte; the 2 missing cells and the Annual column said', /the copy has 478 rows, one per month \(date, value\); 2 empty or not numeric cells are left out; Annual \(not a month\) is left out/.test(t) && fileOf('made-up-mwide-monthly.csv') === R.mwide.copy, t); }

    // ---------- monthly sales written Jan 2019 ----------
    await open(SETS.sales);
    { const agg = await cp('select[aria-label="Seasons and years as"]').inputValue(), A = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-pan="climate"] [data-cl="seasons"] tbody tr')].filter(r => r.dataset.yr !== 'undefined').map(r => [r.dataset.y, +r.dataset.yr]));
      ok('monthly sales written Jan 2019: totals per year by default = NumPy', agg === 'sum' && A.length === 8 && A.every(([y, v]) => near(v, R.sales.annual[y])), [agg, A]); }

    // ---------- dates written twelve ways ----------
    { const bad = [];
      for (const k of Object.keys(R.formats)) { await open('made-up-date-' + k + '.csv'); const I = await info(), c = await ev(() => { const T = window.__sdtWorkspace.W().set.T, c = T.cols[0]; return { kind: c.kind, iso: (c.clIso || c.raw).map(s => String(s).slice(0, 10)), fmt: c.clFmt || '' }; });
        const f = await text('[data-pan="climate"] [data-cl="fmt"]');
        if (c.kind !== 'date' || JSON.stringify(c.iso) !== JSON.stringify(R.formats[k].iso) || I.st.shape !== 'series' || (c.fmt && !f.includes(c.fmt))) bad.push([k, c, I.st.shape, f]); }
      ok('dates written 12 ways (15/01/2020, 01/15/2020, 2020/01/15, 15.01.2020, 15-Jan-2020, Jan 15, 2020, 15 January 2020, 1/2/2020, 2020-01-15T06:00:00Z, 20200115, 01/02/2019 for months, 01/2020): each cell’s date = Python’s; each read as a series; the way said (01/02/2019 … told from its regular steps: a calendar month each as day/month)', !bad.length, bad.slice(0, 3)); }
    { await open('made-up-date-tie.csv'); const k = await ev(() => window.__sdtWorkspace.W().set.T.cols[0].kind), all = await q('.dw').first().innerText();
      ok('…02/03/2020 … 06/03/2020 (forward and regular both ways: daily as day/month, monthly as month/day): not read as dates; the reading says the day or month cannot be told and does not use it as the time; no Climate panel', k === 'text' && /day or the month comes first cannot be told/.test(all) && !(await q('[data-pan="climate"]').count()), [k, all.slice(0, 400)]); }

    // ---------- a short daily series written day/month/year ----------
    await open('made-up-short.csv');
    { const I = await info(), o = await props('line'), T = tsv(o.table);
      ok('a year of daily values written 01/01/2016: the analysis table holds ISO dates, the plot draws days since 2016-01-01 (0 … 365)', I.rows[0][0] === '2016-01-01' && /^days since 2016-01-01$/.test(o.colX) && +T[1][0] === 0 && +T[T.length - 1][0] === 365, [I.rows[0], o.colX, T[1], T[T.length - 1]]); }
    ok('no page errors', !errs.length, errs);
    ok('the data files never change', Object.entries(bytes).every(([n, b]) => fileOf(n) === b), Object.keys(bytes).filter(n => fileOf(n) !== bytes[n]));
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 30, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
