// The Data workspace on economic tables, round econ19 (2026-12-09). A step file for the checks' Playwright runner (shot.js), at the tester's
// screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up: ref-econ2.json holds them (written into data/
// here) and what pandas and NumPy compute on them (make-ref-econ2.py). Real clicks where a person would click.
// What each step proves:
// - a statistics office's CSV export (metadata lines above, an empty last column, note lines below, '..' missing): all said, the tidy copy byte for
//   byte; the copy read as a line per country over the years without being asked (the long table = pandas melt), named at the line ends; the
//   growth of each country (CAGR) = NumPy; the values span orders of magnitude: a log axis suggested; Save as a long table (codes kept) = pandas
// - a database export with two indicators (2010 [YR2010] headings, Series Name): read as a line per country of the first indicator, the notes below
//   offered beside; per person (GDP / population) = NumPy, the axis says so, its CAGR = NumPy; the population chosen: its own values, never per person
// - one column per quarter (2019Q1 …, n/a missing): a line per region over decimal years, no questions asked; the change on a year earlier = pandas;
//   the CAGR over 2.75 years = NumPy
// - a time written nine ways (2020-Q1, Q1 2020, 1Q2020, 2020:Q3, 2020M03, 2020-M03, FY2021, 2019/20, 2020H1): each read as its period, the decimal
//   years = Python; a fiscal year is never a row number
// - money: currency signs, parentheses, % and scale words that change ($1.2bn beside $910m), a column of two currencies: each said, the tidy copy byte
//   for byte (the scale converted, units kept in the names, the mixed column left as written)
// - a German export (1.234,5 € and 10,5 %): the tidy copy byte for byte, units in the names
// - nominal GDP, a CPI, population and a 0/1 recession column: the recession shaded, not a line; per person, in real terms (2010 prices: the CPI is
//   100 there), then 2019 prices, then real without per person = NumPy; the CAGR = NumPy; periods typed in (one bad line said); the placed plot
//   carries the shaded periods and the editor draws them, labeled
// - a quarterly table with a recession column: the shaded period in decimal years (the end of its last quarter); (fudata) drawn as a line in one click
//   (an ordinary line of 0 and 1 beside gdp), shaded again in one click, not drawn
// - a long panel with population and CPI: real GDP per person in 2015 prices, each country's own index = NumPy
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-econ2.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { wdi: 'made-up-wdi.csv', databank: 'made-up-databank.csv', qwide: 'made-up-qwide.csv', money: 'made-up-money.csv', euro: 'made-up-euro.csv', macro: 'made-up-macro.csv', rec: 'made-up-rec.csv', panel: 'made-up-econpanel.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  for (const k of Object.keys(R.periods)) fs.writeFileSync(path.join(DATA, 'data', 'made-up-period-' + k + '.csv'), R.periods[k].csv);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const props = kind => ev(kind => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st); return Object.assign({}, DEF.dplot, X.plotProps(st, C, kind || 'line')); }, kind);
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), O = X.testOffer(st, C), P = X.plotSuggest(st, C);
    return { name: X.W().name, st: JSON.parse(JSON.stringify({ shape: st.shape, group: st.group, value: st.value, series: st.series || null, time: st.roles && st.roles.time })), offer: { main: O.main, kind: O.kind }, plots: P.best.map(b => b.k), order: C.order,
      ana: C.T.head, anaRows: Array.from({ length: C.T.n }, (_, i) => C.T.cols.map(c => c.raw[i])), bands: (C.T.srBands || { list: [] }).list.map(b => [b.a, b.b, b.lab]), growth: C.T.srGrowth || null }; });
  // the analysis table of a series as {series|time as written: value}; the time as written is the label the long table keeps
  const seriesVals = I => { const out = {}, g = I.ana.indexOf(I.st.group), t = I.ana.indexOf(I.st.time), v = I.ana.indexOf(I.st.value); for (const r of I.anaRows) out[r[g] + '|' + r[t]] = +r[v]; return out; };
  const timeVals = I => { const out = {}, t = I.ana.indexOf(I.st.series.form === 'time' ? I.st.series.time : I.st.time), v = I.ana.indexOf('value'); for (const r of I.anaRows) out[r[t]] = +r[v]; return out; };
  const text = async s => ((await q(s).first().textContent().catch(() => '')) || '');
  const fileOf = n => { const f = path.join(DATA, 'data', n); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
  const same = (got, want, rel) => Object.keys(want).length === Object.keys(got).length && Object.entries(want).every(([k, w]) => near(got[k], w, rel));
  const firstBad = (got, want, rel) => { const k = Object.keys(want).find(k => !near(got[k], want[k], rel)); return k ? { k, got: got[k], want: want[k], n: Object.keys(got).length, of: Object.keys(want).length } : { n: Object.keys(got).length, of: Object.keys(want).length }; };
  const growthOk = (I, want, key) => Object.entries(want).every(([g, w]) => { const r = (I.growth || []).find(x => x.name === g); return r && near(r.cagr, key ? w[key] : w, 1e-12); });
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- a statistics office's export ----------
    const D = R.wdi;
    await open(SETS.wdi);
    { const t = await text('[data-tidy="what"]');
      ok('a statistics office’s export: the metadata above, the empty last column and the note lines below said; the table not read until the tidy copy', /2 lines above the table left out \(a title: “Data Source World Development Indicators/.test(t) && /1 empty column left out/.test(t) && /2 note lines below the table left out \(“Source: made up/.test(t) && (await q('[data-tidy="first"]').count()) === 1, t); }
    await q('[data-do="tidy"]').first().click(); await settle(1500);
    { const I = await info(), txt = fileOf('made-up-wdi-tidy.csv');
      ok('…the tidy copy byte for byte (the table alone, cells as written, .. kept), opened', txt === D.tidy && I.name === 'made-up-wdi-tidy.csv', { txt: txt && txt.slice(0, 300), want: D.tidy.slice(0, 300) });
      const v = seriesVals(I), o = await props('line');
      ok('…read as a line per country over the years, without being asked: the long table = pandas melt (.. left out), named at the line ends, no test', I.st.shape === 'series' && I.st.series.form === 'years' && I.st.group === 'Country Name' && I.st.value === D.label && I.order.join() === D.countries.join() && same(v, D.values, 1e-12) && o.endLabels === 'end' && I.offer.kind === 'series' && I.plots[0] === 'line', { st: I.st, order: I.order, bad: firstBad(v, D.values, 1e-12), end: o.endLabels });
      ok('…the growth of each country from its first to its last value: CAGR and total change = NumPy (Corvast from 2002)', growthOk(I, D.growth, 'cagr') && Object.entries(D.growth).every(([g, w]) => { const r = I.growth.find(x => x.name === g); return r.from === w.from && r.to === w.to && near(r.total, w.total, 1e-12); }), I.growth);
      const cells = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-sr="growth"] tbody tr')].map(tr => [tr.getAttribute('data-g'), +tr.getAttribute('data-cagr'), tr.lastChild.textContent]));
      ok('…shown in the series panel, the CAGR as a percent (two decimals)', cells.length === 6 && cells.every(([g, c, t]) => near(c, D.growth[g].cagr, 1e-12) && t === (D.growth[g].cagr * 100).toFixed(2) + '%'), cells);
      const sp = await text('[data-pan="series"]'); ok('…the values span two orders of magnitude (about 500 to 70,000): a log axis suggested', /The values span 2 orders of magnitude/.test(sp), sp.slice(0, 400)); }
    await shot('econ2-wdi');
    await q('[data-do="sr-long"]').click(); await settle(1200);
    { const txt = fileOf('made-up-wdi-tidy-long.csv'); ok('Save as a long table: a new data set, one row per country and year with its code (= pandas melt, .. left out); the file unchanged', txt === D.long && fileOf('made-up-wdi-tidy.csv') === D.tidy, { txt: txt && txt.slice(0, 200), want: D.long.slice(0, 200) }); }
    await q('[data-sr="log"]').check(); await settle(600);
    { const o = await props('line'); ok('…a log axis on request', o.yscale === 'log10', o.yscale); }

    // ---------- a database export with two indicators ----------
    const B = R.databank;
    await open(SETS.databank);
    { const I = await info(), t = await text('[data-tidy="what"]');
      ok('a database export (2010 [YR2010] headings, Series Name with two indicators): a line per country of the first indicator; the note lines below offered beside the reading', I.st.shape === 'series' && I.st.series.form === 'years' && I.st.series.ind === 'Series Name' && I.st.series.pick === B.inds[0] && I.order.join() === B.countries.join() && I.st.series.code === 'Country Code' && /2 note lines below the table left out/.test(t) && (await q('[data-tidy="first"]').count()) === 0, { st: I.st, t });
      const opts = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] select[aria-label="Indicator"] option')].map(o => o.value)); ok('…both indicators to choose from', opts.join('|') === B.inds.join('|'), opts); }
    await q('[data-sr="pc"]').check(); await settle(700);
    { const I = await info(), v = seriesVals(I), o = await props('line');
      ok('…per person: GDP ÷ the population of the same country and year = NumPy (a year without either left out), the axis says so', same(v, B.pc, 1e-12) && o.ylabel === 'GDP (current US$) per person' && I.st.value === 'GDP (current US$) per person', { bad: firstBad(v, B.pc, 1e-12), ylabel: o.ylabel });
      ok('…its CAGR = NumPy', growthOk(I, B.pcCagr), I.growth); }
    await q('select[aria-label="Indicator"]').selectOption(B.inds[1]); await settle(700);
    { const I = await info(), v = seriesVals(I); ok('…the population chosen: its own values (never divided by itself)', same(v, B.pop, 0) && I.st.value === B.inds[1], { bad: firstBad(v, B.pop, 0), value: I.st.value }); }

    // ---------- one column per quarter ----------
    const Q = R.qwide;
    await open(SETS.qwide);
    { const I = await info(), t = await text('[data-calm="reading"]'), xs = I.anaRows.map(r => +r[I.ana.indexOf('quarter')]);
      ok('one column per quarter (n/a missing): a line per region over the quarters at decimal years (2019Q2 = 2019.25), read without questions', I.st.shape === 'series' && I.st.series.per === 'quarter' && I.st.time === 'quarter' && I.order.join() === Q.regions.join() && (await q('[data-guide-auto]').count()) === 0 && /the quarters 2019Q1–2021Q4 are columns of the file/.test(t) && xs.every(x => Object.values(Q.dec).some(d => d === x)) && I.anaRows.length === 59, { st: I.st, t, n: I.anaRows.length });
      ok('…its CAGR over 2.75 years = NumPy', growthOk(I, Q.cagr), I.growth); }
    await q('select[aria-label="Series show"]').selectOption('yoy'); await settle(700);
    { const I = await info(), g = I.ana.indexOf(I.st.group), t = I.ana.indexOf('quarter'), v = I.ana.indexOf(I.st.value), lab = Object.fromEntries(Object.entries(Q.dec).map(([k, d]) => [d, k])), got = {};
      for (const r of I.anaRows) got[r[g] + '|' + lab[+r[t]]] = +r[v];
      ok('…the percent change on a year earlier (four quarters before) = pandas; the axis says so', same(got, Q.yoy, 1e-9) && /% change on a year earlier/.test(I.st.value), { bad: firstBad(got, Q.yoy, 1e-9), value: I.st.value }); }

    // ---------- periods written nine ways ----------
    for (const [k, P] of Object.entries(R.periods)) {
      await open('made-up-period-' + k + '.csv');
      const I = await info(), xs = I.anaRows.map(r => +r[0]), t = await text('[data-calm="reading"]');
      ok('periods written as ' + P.labs[0][0] + ', ' + P.labs[1][0] + ' …: read as ' + P.per + 's, the decimal years = Python' + (P.per === 'fiscal' ? '; never a row number' : ''), I.st.shape === 'series' && I.st.series.per === P.per && xs.length === 8 && xs.every((x, i) => x === P.labs[i][1]) && !/row number/.test(t), { series: I.st.series, xs, want: P.labs.map(l => l[1]), t: t.slice(0, 200) });
    }

    // ---------- money ----------
    await open(SETS.money);
    { const t = await text('[data-tidy="what"]');
      ok('money: currency signs, parentheses, %, a scale that changes ($1.2bn, $910m) and a column of two currencies: each said', /revenue: 10 values read as plain numbers \(the unit \$ taken off\)/.test(t) && /profit: 6 values in parentheses read as negative/.test(t) && /capex: 10 values read as plain numbers \(the unit \$ taken off\) \(in billions: m converted\)/.test(t) && /cost: mixes units \(\$, €\): left as written/.test(t) && /columns renamed to keep their units: revenue → revenue \(\$\), margin → margin \(%\), capex → capex \(\$ billions\)/.test(t) && (await q('[data-tidy="first"]').count()) === 0, t); }
    await q('[data-do="tidy"]').first().click(); await settle(1500);
    { const txt = fileOf('made-up-money-tidy.csv'), I = await info();
      ok('…the tidy copy byte for byte: $910m as 0.91 billion, (1,200) as −1200, the units in the names, the mixed column as written', txt === R.money.tidy, { txt, want: R.money.tidy });
      ok('…the copy read as series over the years; the mixed column is no line', I.st.shape === 'series' && I.st.series.cols.includes('revenue ($)') && I.st.series.cols.includes('capex ($ billions)') && !I.st.series.cols.includes('cost'), I.st.series); }
    await open(SETS.euro);
    { const t = await text('[data-tidy="what"]'); await q('[data-do="tidy"]').first().click(); await settle(1500); const txt = fileOf('made-up-euro-tidy.csv');
      ok('a German export (1.234,5 € and 10,5 %): decimal commas and points between thousands said; the tidy copy byte for byte, the units in the names', /umsatz: 8 values read as plain numbers \(the unit € taken off\) \(decimal commas, points between thousands\)/.test(t) && txt === R.euro.tidy, { t, txt, want: R.euro.tidy }); }

    // ---------- per person, real terms, shaded periods ----------
    const M = R.macro;
    await open(SETS.macro);
    { const I = await info(), sp = await text('[data-pan="series"]');
      ok('a yearly table with a CPI, population and a 0/1 recession column: three lines; the recession shaded from each run’s first year to the end of its last (2001; 2008 to 2009), not a line', I.st.series.cols.join() === 'nominal_gdp,cpi,population' && I.st.series.band === 'recession' && JSON.stringify(I.bands.map(b => [b[0], b[1]])) === JSON.stringify(M.bands) && /Shaded: 2001; 2008 to 2009\. recession \(0 or 1\) is not a line/.test(sp), { series: I.st.series, bands: I.bands, sp: sp.slice(0, 600) }); }
    await q('[data-sr="pc"]').check(); await settle(700);
    { const I = await info(), v = timeVals(I); ok('…per person: nominal GDP ÷ population = NumPy; population and the CPI are no lines then', same(v, M.pc, 1e-12) && I.order.join() === 'nominal_gdp', { bad: firstBad(v, M.pc, 1e-12), order: I.order }); }
    await q('[data-sr="real"]').check(); await settle(700);
    { const I = await info(), v = timeVals(I), o = await props('line'), sp = await text('[data-pan="series"]');
      ok('…in real terms too: the base is 2010, where the CPI is 100; × CPI(2010) ÷ CPI(year) = NumPy; the axis and the panel say which base', I.st.series.rbase === '2010' && same(v, M.rp10, 1e-12) && o.ylabel === 'nominal GDP in 2010 prices per person' && /so all are in 2010 prices \(cpi is 100 there, its base\)/.test(sp), { rbase: I.st.series.rbase, bad: firstBad(v, M.rp10, 1e-12), ylabel: o.ylabel });
      ok('…its CAGR over 19 years = NumPy', growthOk(I, { nominal_gdp: M.cagrRp10 }), I.growth); }
    await q('select[aria-label="Real base"]').selectOption('2019'); await settle(700);
    { const I = await info(), v = timeVals(I); ok('…in 2019 prices = NumPy', same(v, M.rp19, 1e-12), firstBad(v, M.rp19, 1e-12)); }
    await q('[data-sr="pc"]').uncheck(); await settle(700);
    { const I = await info(), v = timeVals(I); ok('…real, not per person (2019 prices) = NumPy', same(v, M.real19, 1e-12) && I.order.join() === 'nominal_gdp', firstBad(v, M.real19, 1e-12)); }
    await q('textarea[data-sr="bands"]').fill('2015: Reform\nnot a period'); await q('textarea[data-sr="bands"]').dispatchEvent('change'); await settle(800);
    { const I = await info(), bad = await text('[data-sr-bands="bad"]');
      ok('periods typed in: a year with a label shaded through that year; a line that is no period said, never guessed', I.bands.length === 3 && JSON.stringify(I.bands[2]) === JSON.stringify([2015, 2016, 'Reform']) && /Not read as a period: “not a period”/.test(bad), { bands: I.bands, bad }); }
    await q('[data-do="plot"]').first().click(); await settle(1200);
    { const P = await ev(() => (fig.get().objects || []).filter(o => o.type === 'dplot' && o.kind === 'line' && o.dataSet === 'made-up-macro.csv').map(o => ({ xb: o.xbands, svg: drawDplot(o) })));
      ok('…the placed plot carries the shaded periods (in years) and the editor draws them behind the line, the typed one labeled', P.length === 1 && P[0].xb === '2001 to 2002\n2008 to 2010\n2015 to 2016: Reform' && /data-dp-bands="3"/.test(P[0].svg) && />Reform</.test(P[0].svg), P.map(p => p.xb)); }
    await shot('econ2-macro');

    // ---------- a quarterly recession ----------
    await open(SETS.rec);
    { const I = await info(), o = await props('line'); ok('a quarterly table with a 0/1 recession column: shaded from 2020Q1 to the end of 2020Q3 (2020 to 2020.75)', JSON.stringify(I.bands.map(b => [b[0], b[1]])) === JSON.stringify([R.rec.band]) && o.xbands === '2020 to 2020.75' && I.order.join() === 'gdp', { bands: I.bands, xb: o.xbands }); }
    // (fudata) the 0/1 column: shaded periods, a line or not drawn, each one click
    await q('[data-sr="band-line"]').check(); await settle(700);
    { const I = await info(), o = await props('line'), rec = R.rec.csv.trim().split('\n').slice(1).map(l => +l.split(',')[2]), got = I.anaRows.filter(r => r[I.ana.indexOf('series')] === 'recession').map(r => +r[I.ana.indexOf('value')]), b = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-sr^="band-"]')].map(i => [i.value, i.checked]));
      ok('…“a line, as the other columns” (one click): recession is drawn as an ordinary line beside gdp, its values the column’s 0 and 1; no shading (fudata)', I.order.join() === 'gdp,recession' && o.xbands === '' && JSON.stringify(got) === JSON.stringify(rec) && JSON.stringify(b) === JSON.stringify([['shade', false], ['line', true], ['none', false]]), { order: I.order, xb: o.xbands, got, rec, b, ana: I.ana }); }
    await q('[data-sr="band-shade"]').check(); await settle(700);
    { const I = await info(), o = await props('line'); ok('…“shaded periods where it is 1” (one click): back to shading, not a line', I.order.join() === 'gdp' && o.xbands === '2020 to 2020.75', { order: I.order, xb: o.xbands }); }
    await q('[data-sr="band-none"]').check(); await settle(600);
    { const I = await info(), o = await props('line'); ok('…“not drawn”: no shading and no line', o.xbands === '' && I.order.join() === 'gdp', { xb: o.xbands, order: I.order }); }

    // ---------- a long panel with population and a CPI ----------
    const PN = R.panel;
    await open(SETS.panel);
    await q('[data-sr="pc"]').check(); await settle(600); await q('[data-sr="real"]').check(); await settle(700);
    { const I = await info(), v = seriesVals(I);
      ok('a long panel with population and a CPI: real GDP per person in 2015 prices (each country’s CPI is 100 there; its own index) = NumPy', I.st.series.form === 'panel' && I.st.series.rbase === '2015' && same(v, PN.rpp, 1e-12) && I.order.join() === PN.countries.join(), { series: I.st.series, bad: firstBad(v, PN.rpp, 1e-12) }); }
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 35, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
