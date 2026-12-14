// The Data workspace on official statistics: hierarchies with subtotals, index series and percent changes, count tables with a Total row and a
// Total column outside elections (round datalab13, 2026-12-12; decision 16: OFFER, not takeover). A step file for the checks' Playwright runner
// (shot.js), at W=1366 H=768, on a fresh figures folder. The tables are made up: ref-fields7.json holds them (written into data/ here) and what
// NumPy and SciPy compute on them (make-ref-fields7.py). Each step opens the data set as a person would (the list's Open button) and presses the
// offer's own button in "What SiliCoDraw read".
// What each step proves:
// - a budget with codes (1, 1.1, 1.1.1): the first reading is the one before (a line per row, the totals among them); "the parts of one level"
//   offered with one button; pressed, a logged step; the lines are the parts of Revenue only (values = the file), the area of the parts offered
//   first; the sentence says how the levels were read and the residual (Taxes 2.4 more than its parts in 2022, 0.4% of it, = NumPy); a placed plot
//   holds the same table; the data set still says the file's own 7 rows; Read it as before gives the first reading; pressed again, reopening
//   keeps it
// - one year of spending with a total first: pressed, a bar per part and no bar of the total (values = the file), the shares of the parts in the
//   sentence = NumPy (0.1%), the placed bars the same
// - years as rows with a Total column: pressed, a line per part, the total set apart (not drawn), said; the stacked area of the parts first and
//   the placed plot the same
// - two price indexes (2015 = 100): pressed, read as indexes with their base, the axis says Index (2015 = 100), no stacked area offered; Show → an
//   index with base 2020: every value = NumPy (to the digits the table holds), the placed plot holds the same table; taken back
// - a level and its percent change (% q/q): pressed, the change is said to be the percent change of the level; no log axis, Show offers the values
//   only, the two in panels of their own
// - a census table (region by age band, Total row and column): pressed, the stacked bars of the inner cells only (= NumPy), the chi-square on the
//   inner cells as SciPy (as printed), the sentence says what is set apart; placed the same; taken back
// - the same in long form (sex by age, All ages and Both sexes): pressed, the counts of the inner cells and the chi-square as SciPy
// - honest look-alikes (a lab's total protein beside its parts, a plate with a Sum row, an unemployment rate in %): none of this round's offers
// - (13b, the fix round) subtotals after their parts (indentation, the total last): the parts of the total only, the sentence says the
//   indentation (no "(no marks)"); a census table whose Total row is named Ensemble: Ensemble set apart, the inner cells only; a budget list
//   (a code per row, a sector, an amount): none of this round's offers; month-on-month changes: "from the month before"; changes in percentage
//   points only: the button names them
// - (13c, the second fix round) a long table with leading dots, totals last and an item blank in its first year: the parts of Gesamt drawn
//   without their dots, the blank year said as not checked; totals before their parts in one block and after them in another: none; a survey's
//   percentages with a Base row: none; % yoy in a short monthly series: "from the same month a year before"; a CPI weight in %: none;
//   a long count table with a Total 1 off its cells: the margin said plainly as off, never "the sums of the others"
// - (13d) codes with Total in the middle: Total the root; "% change on previous year" monthly and "% change" with no step; survey
//   percentages with a respondents row: none; halves (the gap with no cause) and mixed units (within rounding of the year's own unit)
// - (13e) a count table with a subtotal of rows not next to each other (Total off): none; margins rounded to tens over exact counts: offered,
//   the gap said with no cause; a coded row equal to the two rows above it: said in the ask and the reading, never stacked; a blank part:
//   the area never stacks, even picked by hand; a long count table 1 off: none (it was said plainly before 13e)
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-fields7.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = {};
  for (const k of Object.keys(R)) { SETS[k] = 'made-up-' + k.replace(/_/g, '-') + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv); }
  const LOOK = { protein: 'sample,total protein (mg),albumin (mg),globulin (mg)\n' + Array.from({ length: 12 }, (_, i) => { const a = 30 + (i * 7) % 11, g = 20 + (i * 5) % 9; return 'S' + (i + 1) + ',' + (a + g + 1.5) + ',' + a + ',' + g; }).join('\n'),
    plate: 'row,1,2,3,4,5,6\n' + ['A', 'B', 'C', 'D'].map((r, i) => r + ',' + [1, 2, 3, 4, 5, 6].map(j => 100 + ((i + 1) * j * 37) % 90).join(',')).join('\n') + '\nSum,' + [1, 2, 3, 4, 5, 6].map(j => [0, 1, 2, 3].reduce((s, i) => s + 100 + ((i + 1) * j * 37) % 90, 0)).join(','),
    trailing: 'Item,2020,2021\n    Hospitals,50,52\n    Primary care,30,31\n  Health,80,83\n    Primary schools,40,41\n    Universities,20,22\n  Education,60,63\nTotal expenditure,140,146',
    ensemble: 'Region,0-19,20-39,40-59,Total\nNorth,40,50,60,150\nSouth,45,55,65,165\nEast,30,35,40,105\nEnsemble,115,140,165,420',
    budget: 'Code,Sector,Amount\nA11,Health,120\nA12,Health,80\nB21,Education,95\nB22,Education,60\nC31,Transport,70\nC32,Transport,45',
    mom: 'month,Prices (% m/m)\n' + Array.from({ length: 8 }, (_, i) => '2023-0' + (i + 1) + '-01,' + (0.2 + 0.1 * (i % 4)).toFixed(1)).join('\n'),
    pp: 'year,Unemployment rate change (pp),Employment rate change (percentage points)\n' + Array.from({ length: 10 }, (_, i) => (2010 + i) + ',' + (((i % 3) - 1) * 0.3).toFixed(1) + ',' + (((i % 4) - 1.5) * 0.2).toFixed(1)).join('\n'),
    dotslong: 'Year,Category,Amount\n' + [['2015', [40, '', 100, 300, 200, 500, 600]], ['2016', [50, 70, 120, 310, 220, 530, 650]], ['2017', [55, 80, 135, 320, 230, 550, 685]]].map(([y, v]) => ['. . Maintenance', '. . Training', '. Service revenue', '. . Hardware', '. . Spare parts', '. Product sales', 'Gesamt'].map((n, i) => y + ',' + n + ',' + v[i]).join('\n')).join('\n'),
    mixed: 'Item,2020,2021\nTotal,300,320\n  Health,100,110\n    Hospitals,60,65\n    Clinics,40,45\n    Schools,120,125\n    Universities,80,85\n  Education,200,210',
    pctbase: 'Q5. Overall satisfaction,Total,Men,Women,18-34\nVery satisfied,2,21,23,19\nSatisfied,24,9,17,20\nNeutral,30,13,24,13\nDissatisfied,14,17,11,7\nVery dissatisfied,7,12,3,10\nDon\'t know,23,28,22,31\nBase,1296,1496,935,1802',
    yoym: 'month,"Retail sales, % yoy"\n' + Array.from({ length: 18 }, (_, k) => (2023 + Math.floor(k / 12)) + '-' + String(k % 12 + 1).padStart(2, '0') + '-01,' + (1.5 + 0.2 * (k % 5)).toFixed(1)).join('\n'),
    c1mid: 'Code,Item,2020,2021\nA,Health,100,110\nA1,Hospitals,60,65\nA2,Clinics,40,45\nC,Total,150,165\nB,Education,50,55',
    c2prev: 'month,"Sales, % change on previous year"\n' + Array.from({ length: 18 }, (_, i) => (2023 + Math.floor(i / 12)) + '-' + String(i % 12 + 1).padStart(2, '0') + '-01,' + (1 + 0.1 * (i % 7)).toFixed(1)).join('\n'),
    c2none: 'month,"Sales, % change"\n' + Array.from({ length: 18 }, (_, i) => (2023 + Math.floor(i / 12)) + '-' + String(i % 12 + 1).padStart(2, '0') + '-01,' + (1 + 0.1 * (i % 7)).toFixed(1)).join('\n'),
    c3resp: 'Age group,Sex,Count\n' + [['0-19', 22, 25], ['20-39', 41, 38], ['40-59', 20, 22], ['60+', 17, 15], ['Total', 100, 100], ['Number of respondents', 480, 520]].map(([a, m, f]) => a + ',Men,' + m + '\n' + a + ',Women,' + f).join('\n'),
    c5half: 'Item,2020,2021,2022\nTotal,30.0,32.5,34.0\n  Health,12.5,13.0,14.5\n  Education,10.0,12.0,11.5\n  Defence,7.0,8.0,8.5\n  Arts,1.0,0.5,0.5',
    c5mix: 'Item,2020,2021\nTotal,300.0,321\n  Health,120.4,130\n  Education,100.3,110\n  Defence,79.3,80',
    k2isl: 'Region,Male,Female,Total\nNorth,412,388,800\nSouth,351,349,700\nIsle A,61,59,120\nEast,298,302,600\nIsle B,41,39,80\nWest,270,280,550\nIsle C,30,30,60\nCentral,505,495,1000\nIsle D,45,45,90\nIslands,177,173,350\nTotal,2202,2167,4369',
    k2tens: 'District,0-17,18-64,65+,Total\nRiverside,1203,4511,987,6700\nHillcrest,868,3302,1129,5300\nLakeside,1544,5017,1410,7970\nOld Town,712,2896,1302,4910\nTotal,4330,15730,4830,24880',
    k1run: 'Code,Item,2022,2023\nA,Health,100,110\nA1,Hospitals,60,65\nA2,Clinics,40,45\nB,Education,50,52\nC,Public spending,150,162\nD,Defense,30,31',
    s5blank: 'Item,2020,2021,2022\nTotal,300,320,340\n  Health,120,,140\n  Education,180,190,200',
    off1: 'Site,Sex,Count\n' + [['Site A', 412, 388, 0], ['Site B', 530, 517, 0], ['Site C', 298, 305, 1], ['Site D', 644, 601, 0], ['Site E', 377, 359, 0]].map(([s, m, f, e]) => s + ',Male,' + m + '\n' + s + ',Female,' + f + '\n' + s + ',Total,' + (m + f + e)).join('\n'),
    weight: 'Year,CPI weight of food (%)\n' + Array.from({ length: 8 }, (_, k) => (2015 + k) + ',' + (15.2 - 0.3 * k).toFixed(1)).join('\n'),
    rate: 'year,Unemployment rate (%),Employment rate (%)\n' + Array.from({ length: 12 }, (_, i) => (2012 + i) + ',' + (6 + (i * 3) % 4 * 0.4).toFixed(1) + ',' + (70 + (i * 5) % 6 * 0.3).toFixed(1)).join('\n') };
  for (const k of Object.keys(LOOK)) { SETS[k] = 'made-up-look-' + k + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), LOOK[k]); }
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), P = X.plotSuggest(st, C), by = {};
    for (const r of C.rows || []) (by[r.group] = by[r.group] || []).push(r.value);
    return { st: { shape: st.shape || '', group: st.group, value: st.value, subject: st.subject || '' }, cols: st.series ? (st.series.cols || []).slice() : null, apart: st.series ? (st.series.apart || []).slice() : null,
      show: st.series ? st.series.show || 'level' : '', plots: P.best.map(b => b.k), other: (P.other || []).map(b => b.k), by, n: T.n }; });
  const props = kind => ev(kind => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st); return Object.assign({}, DEF.dplot, X.plotProps(st, C, kind)); }, kind);
  const shown = () => ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ask="dl"] [data-dl]')].map(e => e.getAttribute('data-dl') + (e.getAttribute('data-dl-on') === '1' ? ':on' : '')));
  const press = async (k, on = true) => { await q('[data-do="' + (on ? 'dl-on-' : 'dl-off-') + k + '"]').first().click(); await settle(700); };
  const last = () => ev(() => { const W = window.__sdtWorkspace.W(); const u = W.undo[W.undo.length - 1]; return u ? u.label : ''; });
  const dlOf = () => ev(() => Object.keys(window.__sdtWorkspace.A().state.dl || {}).sort().join(','));
  const tsv = o => String(o.table || '').split('\n').map(l => l.split('\t'));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const text = sel => ev(sel => { const e = document.querySelector('.sdt[data-tab="workspace"] ' + sel); return e ? e.textContent : ''; }, sel);
  const read = () => text('.dw-read-s');
  const N4 = v => Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : String(+v.toPrecision(4));
  const P2 = p => p < 1e-4 ? 'p < 0.0001' : 'p = ' + (p >= 0.9995 ? '1.0' : p.toPrecision(2));
  const showRes = async () => { await q('button[data-do="counts-show"]').first().click(); await page.waitForSelector('.dw [data-counts-res]', { timeout: 10000 }).catch(() => {}); await settle(300); };
  const resRow = async stat => (await q('[data-counts-res] tr[data-stat="' + stat + '"] td').allTextContents());
  // a number as printed agrees with NumPy's to the digits it shows (half a unit of its last digit)
  const shows = (s, v) => { const t = String(s || '').replace(/,/g, '').trim(), d = (t.split('.')[1] || '').length; return /^-?\d+(\.\d+)?$/.test(t) && Math.abs(+t - v) <= 0.5 * Math.pow(10, -d) + 1e-9; };
  const place = async () => { const n0 = await ev(() => (window.__sdtWorkspace.A().placed || []).length);
    await q('[data-pan="plot"] button[data-do="plot"]').first().click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 10000 }).catch(() => {}); await settle(900);
    const id = await ev(() => ((window.__sdtWorkspace.A().placed || []).slice(-1)[0] || {}).element || null);
    return ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? { kind: o.kind, table: o.table, ylabel: o.ylabel || '', yscale: o.yscale || '' } : null; }, id); };
  // the series in a plot's table: {series: [values in order]} (the table's columns found by name: the series, its value)
  const lines = (o, gname, vname) => { const t = tsv(o), h = t[0], g = h.indexOf(gname), v = h.indexOf(vname), out = {}; if (g < 0 || v < 0) return null; for (const r of t.slice(1)) (out[r[g]] = out[r[g]] || []).push(+r[v]); return out; };
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- a budget with codes ----------
    { const Q = R.hier_codes; await open(SETS.hier_codes); const I0 = await info(), S0 = await shown();
      ok('a budget with codes (1, 1.1, 1.1.1): the first reading is the one before (a line per item, the totals among them); "the parts of one level" offered, one button', I0.st.shape === 'series' && Object.keys(I0.by).length === 7 && S0.join() === 'hier' && await q('[data-do="dl-on-hier"]').count() === 1, { I0, S0 });
      await press('hier'); const I = await info(), L = await last(), S = await shown(), rd = await read(), q2 = Q.fit.Taxes;
      const vOk = same(Object.keys(I.by).sort(), Object.keys(Q.values).sort()) && Object.keys(Q.values).every(n => same(I.by[n], Object.values(Q.values[n])));
      ok('…pressed: a logged step; the lines are the parts of Revenue (Taxes, Fees, Grants) with the values of the file, the totals and the deeper rows not drawn; the stacked area of the parts first', /^reading: /.test(L) && S.join() === 'hier:on' && vOk && I.plots[0] === 'area', { I, L, S });
      ok('…the sentence says how the levels were read (from the codes in Code), what is set apart, and that Taxes is ' + (Math.round(q2.diff * 10) / 10) + ' more than the sum of its parts in ' + q2.at + ' (' + (q2.share * 100).toFixed(1) + '% of it, = NumPy)',
        /read from the codes in Code \(3 levels\): drawn are the parts of Revenue \(Taxes, Fees and Grants\); set apart, not drawn beside their own parts: Revenue, Income tax, Sales tax and Property tax/.test(rd) && rd.includes('Taxes is ' + (Math.round(q2.diff * 10) / 10) + ' more than the sum of its parts in ' + q2.at + ' (' + (q2.share * 100).toFixed(1) + '% of it)'), rd);
      const o = await props('area'), P = await place(), lo = lines(o, 'Item', 'value') || lines(o, 'series', 'value');
      ok('…the stacked area’s table holds the three parts (values = the file) and a placed plot holds the same table', P && P.table === o.table && lo && same(Object.keys(lo).sort(), Object.keys(Q.values).sort()) && Object.keys(Q.values).every(n => same(lo[n], Object.values(Q.values[n]))), { P: P && P.kind, head: tsv(o)[0], lo });
      const chip = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] .dw-chip')].map(e => e.textContent).find(t => /SHA-256/.test(t)) || ''), yd = await ev(() => { const e = document.querySelector('.sdt[data-tab="workspace"] .dw-calm p.muted'); return e ? e.textContent : ''; });
      ok('…the data set still says the file’s own 7 rows (the chip, Your data), and that 3 are kept by the reading', / · 7 rows · /.test(chip) && (/^7 rows × 7 columns \(3 kept by a reading accepted below\)/.test(yd)), { chip, yd });
      await press('hier', false); const B = await info(), db = await dlOf();
      ok('…Read it as before gives the first reading again (the seven lines), nothing accepted', same(B.st, I0.st) && same(B.by, I0.by) && db === '' && B.n === I0.n, { B: B.st, db, n: B.n });
      await press('hier'); await open(SETS.protein); await open(SETS.hier_codes); const O = await info(), dO = await dlOf();
      ok('…pressed again, reopening the data set keeps the reading and its numbers', dO === 'hier' && same(O.by, I.by), { O: O.by, dO });
      await shot('fields7-hier'); }

    // ---------- one year of spending, a total first ----------
    { const Q = R.hier_shares; await open(SETS.hier_shares); const S0 = await shown(), I0 = await info();
      ok('one year of spending with a total first: the first reading is the one before (a bar per row, the total among them); offered', S0.join() === 'hier' && Object.keys(I0.by).includes(Q.root), { S0, I0 });
      await press('hier'); const I = await info(), rd = await read(), o = await props('bar'), rows = tsv(o).slice(1), P = await place();
      const sOk = Q.level.every(p => rd.includes(p + ' ' + (Q.shares[p] * 100).toFixed(1) + '%')) && rd.includes('Shares of ' + Q.root + ' (' + Q.total + ')');
      const bOk = rows.length === Q.level.length && rows.every(([a, v]) => Q.values[a] !== undefined && +v === Q.values[a]);
      ok('…pressed: a bar per part, none for the total (values = the file); the shares of the parts in the sentence = NumPy (0.1%); a placed plot holds the same table', !I.by[Q.root] && sOk && bOk && P && P.table === o.table, { rd, rows, P: P && P.kind });
      await press('hier', false); const B = await info(); ok('…taken back: the total is a bar again', same(B.by, I0.by), B.by); }

    // ---------- years as rows with a Total column ----------
    { const Q = R.hier_cols; await open(SETS.hier_cols); const I0 = await info(), S0 = await shown();
      ok('years as rows with a Total column: the first reading is the one before (Total one more line); offered', I0.cols.includes(Q.root) && S0.join() === 'hier', { I0, S0 });
      await press('hier'); const I = await info(), rd = await read(), o = await props('area'), lo = lines(o, 'series', 'value'), P = await place();
      ok('…pressed: a line per part (values = the file), Total set apart and not drawn, said; the stacked area of the parts first, a placed plot holds the same table', I.plots[0] === 'area' && same(I.cols, Q.level) && same(I.apart, [Q.root]) && !I.by[Q.root] && Q.level.every(n => same(I.by[n], Object.values(Q.values[n]))) && /Total is a total of Households, Government and Investment/.test(rd) && P && P.table === o.table && lo && !lo[Q.root], { I, head: tsv(o).slice(0, 2), lo: !!lo, P: P && P.kind, same: P && P.table === o.table, rd: rd.slice(0, 300) });
      await press('hier', false); const B = await info(); ok('…taken back: Total is a line again', same(B.cols, I0.cols), B.cols); }

    // ---------- two price indexes ----------
    { const Q = R.idx_rebase; await open(SETS.idx_rebase); const I0 = await info(), S0 = await shown();
      ok('two price indexes (2015 = 100): the first reading is the one before (two lines, the stacked area among the plots); "read as indexes" offered', I0.st.shape === 'series' && S0.join() === 'idx' && I0.plots.concat(I0.other).includes('area'), { I0, S0 });
      await press('idx'); const I = await info(), rd = await read(), o = await props('line'), P = await place();
      ok('…pressed: read as indexes with base 2015 (each is 100 there), said; the axis says Index (2015 = 100); no stacked area offered; a placed plot says the same', /read as indexes, base 2015 = 100 \(each is 100 there\)/.test(rd) && o.ylabel === 'Index (2015 = 100)' && !I.plots.concat(I.other).includes('area') && P && P.ylabel === 'Index (2015 = 100)' && P.table === o.table, { rd: rd.slice(-400), yl: o.ylabel, I, P });
      await q('select[aria-label="Series show"]').selectOption('index'); await settle(500); await q('select[aria-label="Index base"]').selectOption(Q.rebase); await settle(700);
      const J = await info(), o2 = await props('line'), lo = lines(o2, 'series', 'value'), P2b = await place();
      const vOk = Q.cols.every(n => { const w = Object.values(Q.rebased[n]); return J.by[n] && J.by[n].length === w.length && J.by[n].every((v, i) => near(v, w[i], 1e-12)) && lo && lo[n] && lo[n].every((v, i) => shows(String(v), w[i])); });
      ok('…Show → an index with base ' + Q.rebase + ': every value = NumPy (1e-12; the plot’s table to its digits), a placed plot holds the same table', J.show === 'index' && vOk && P2b && P2b.table === o2.table, { J: J.by, head: tsv(o2).slice(0, 3) });
      await q('select[aria-label="Series show"]').selectOption('level'); await settle(500);
      await press('idx', false); const B = await info(); ok('…taken back: the first reading again, the stacked area among the plots', same(B.st, I0.st) && B.plots.concat(B.other).includes('area'), B); }

    // ---------- a level and its percent change ----------
    { const Q = R.idx_pctof; await open(SETS.idx_pctof); const S0 = await shown();
      ok('a level and its percent change on the quarter before: "read as percent changes" offered', S0.join() === 'idx', S0);
      await press('idx'); const rd = await read(), I = await info(), logDis = await q('[data-sr="log"]').isDisabled().catch(() => true), opts = await q('select[aria-label="Series show"] option').allTextContents(), o = await props('line');
      ok('…pressed: the change is said to be the percent change of the level (within rounding); no log axis; Show offers the values only; the two in panels of their own', rd.includes(Q.pct + ' is the percent change of ' + Q.of + ', within rounding') && logDis && same(opts, ['the values']) && o.facets === 'free' && o.yscale !== 'log10', { rd: rd.slice(-500), logDis, opts, facets: o.facets });
      const G = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-sr="growth"] tr')].map(tr => tr.textContent));
      ok('…no growth rate of the percent change itself in the growth table', !G.some(t => t.includes(Q.pct)), G);
      await press('idx', false); }

    // ---------- a census table, wide ----------
    { const Q = R.cmarg_wide; await open(SETS.cmarg_wide); const I0 = await info(), S0 = await shown();
      ok('a census table (region by age band, a Total row and column): the first reading is the one before; "set the totals apart" offered, one button', I0.st.value !== 'Region' && S0.join() === 'cmarg' && await q('[data-do="dl-on-cmarg"]').count() === 1, { I0, S0 });
      await press('cmarg'); const I = await info(), rd = await read(), o = await props('stack'), rows = tsv(o).slice(1); await showRes(); const c = await resRow('chi-square'), P = await place();
      const cOk = rows.length === 25 && rows.every(([g, k, v]) => Q.rows.includes(g) && Q.cols.includes(k) && +v === Q.counts[Q.rows.indexOf(g)][Q.cols.indexOf(k)]);
      ok('…pressed: the stacked bars of the inner cells only (= NumPy; no Total), a placed plot holds the same table', cOk && P && P.table === o.table && !rows.some(r => r.includes('Total')), { rows: rows.slice(0, 4), n: rows.length, P: P && P.kind });
      ok('…the chi-square on the inner cells as SciPy (as printed), the sentence says Total (row) and Total (column) are set apart', c[1] === 'χ²(' + Q.df + ') = ' + N4(Q.chi2) + ', ' + P2(Q.p) && /Total \(row\) and Total \(column\) are set apart/.test(rd), { c, want: 'χ²(' + Q.df + ') = ' + N4(Q.chi2) + ', ' + P2(Q.p), rd: rd.slice(-300) });
      await press('cmarg', false); const B = await info(); ok('…taken back: the first reading again', same(B.st, I0.st) && B.n === I0.n, { B, I0 }); }

    // ---------- the same in long form ----------
    { const Q = R.cmarg_long; await open(SETS.cmarg_long); const S0 = await shown();
      ok('sex by age group in long form, All ages and Both sexes: offered', S0.join() === 'cmarg', S0);
      await press('cmarg'); const o = await props('stack'), rows = tsv(o).slice(1); await showRes(); const c = await resRow('chi-square'), P = await place();
      const cOk = rows.length === 6 && rows.every(([g, k, v]) => Q.rows.includes(g) && Q.cols.includes(k) && +v === Q.counts[Q.rows.indexOf(g)][Q.cols.indexOf(k)]);
      ok('…pressed: the inner counts (= NumPy), the chi-square as SciPy, the same table placed', cOk && c[1] === 'χ²(' + Q.df + ') = ' + N4(Q.chi2) + ', ' + P2(Q.p) && P && P.table === o.table, { rows, c });
      await press('cmarg', false); }

    // ---------- honest look-alikes ----------
    for (const k of ['protein', 'plate', 'rate']) { await open(SETS[k]); const S = await shown(); ok('a look-alike (' + k + '): none of this round’s offers', !S.some(x => /^(hier|idx|cmarg)/.test(x)), S); }

    // ---------- (13b) the fix round ----------
    { await open(SETS.trailing); const S0 = await shown(); ok('subtotals after their parts (indentation, the total last): "the parts of one level" offered', S0.join() === 'hier', S0);
      await press('hier'); const I = await info(), rd = await read();
      ok('…pressed: the lines are Health and Education with the values of the file (no total, no finer item); the sentence says the indentation, not "(no marks)"', same(Object.keys(I.by).sort(), ['Education', 'Health']) && same(I.by.Health, [80, 83]) && same(I.by.Education, [60, 63]) && /read from the indentation \(3 levels\): drawn are the parts of Total expenditure \(Health and Education\)/.test(rd) && !/no marks/.test(rd), { by: I.by, rd: rd.slice(0, 300) });
      await press('hier', false); }
    { await open(SETS.ensemble); const S0 = await shown(); ok('a census table whose Total row is named Ensemble: "set the totals apart" offered', S0.join() === 'cmarg', S0);
      await press('cmarg'); const rd = await read(), rows = tsv(await props('stack')).slice(1);
      ok('…pressed: the stacked bars of the 9 inner cells only (no Ensemble, no Total), the sentence says Ensemble (row) and Total (column) are set apart', rows.length === 9 && !rows.some(r => r.includes('Ensemble') || r.includes('Total')) && /Ensemble \(row\) and Total \(column\) are set apart/.test(rd), { rows, rd: rd.slice(-300) });
      await press('cmarg', false); }
    { await open(SETS.budget); const S = await shown(); ok('a budget list (a code per row, a sector, an amount): none of this round’s offers', !S.some(x => /^(hier|idx|cmarg)/.test(x)), S); }
    { await open(SETS.mom); const S0 = await shown(); ok('month-on-month changes in a short monthly series: "read as percent changes" offered', S0.join() === 'idx', S0);
      await press('idx'); const rd = await read(); ok('…pressed: said as percent change from the month before, never from the year before', /percent change from the month before/.test(rd) && !/year before/.test(rd), rd.slice(-300)); await press('idx', false); }
    { await open(SETS.pp); const S0 = await shown(), btn = (await q('[data-do="dl-on-idx"]').first().textContent().catch(() => '')).trim();
      ok('changes in percentage points only: offered, and the button names them (Read as changes in percentage points)', S0.join() === 'idx' && btn === 'Read as changes in percentage points', { S0, btn }); }
    // ---------- (13c) the second fix round ----------
    { await open(SETS.dotslong); const S0 = await shown(); ok('a long table with leading dots, totals last, an item blank in its first year: "the parts of one level" offered', S0.join() === 'hier', S0);
      await press('hier'); const I = await info(), rd = await read();
      ok('…pressed: the lines are Service revenue and Product sales without their dots (values = the file); the blank year is said as not checked', same(Object.keys(I.by).sort(), ['Product sales', 'Service revenue']) && same(I.by['Service revenue'], [100, 120, 135]) && /drawn are the parts of Gesamt \(Service revenue and Product sales\)/.test(rd) && /in the 2 periods that could be checked/.test(rd) && !/\. \./.test(rd), { by: I.by, rd: rd.slice(0, 400) });
      await press('hier', false); }
    for (const k of ['mixed', 'pctbase', 'weight']) { await open(SETS[k]); const S = await shown(); ok('(13c) ' + { mixed: 'totals before their parts in one block and after them in another', pctbase: 'a survey’s percentages with a Base row', weight: 'a CPI weight in %' }[k] + ': none of this round’s offers', !S.some(x => /^(hier|idx|cmarg)/.test(x)), S); }
    { await open(SETS.yoym); const S0 = await shown(); ok('% yoy in a short monthly series: offered', S0.join() === 'idx', S0);
      await press('idx'); const rd = await read(); ok('…pressed: said as percent change from the same month a year before, never from the month before', /from the same month a year before/.test(rd) && !/from the month before/.test(rd), rd.slice(-300)); await press('idx', false); }
    { await open(SETS.off1); const S0 = await shown(); ok('(13c, 13e) a long count table whose Total is 1 off its cells in one site: no reading of margins (13e: a named margin off from its cells means the table is not understood)', !S0.some(x => /^cmarg/.test(x)), S0); }
    // ---------- (13d) the third fix round ----------
    { await open(SETS.c1mid); const S0 = await shown(); ok('(13d) codes with the Total row in the middle: "the parts of one level" offered', S0.join() === 'hier', S0);
      await press('hier'); const I = await info(), rd = await read();
      ok('…pressed: Total is the root wherever it stands; drawn are Health and Education (values = the file), never Total beside its parts', same(Object.keys(I.by).sort(), ['Education', 'Health']) && same(I.by.Health, [100, 110]) && /drawn are the parts of Total \(Health and Education\)/.test(rd), { by: I.by, rd: rd.slice(0, 300) }); await press('hier', false); }
    { await open(SETS.c2prev); await press('idx'); const rd = await read(); ok('(13d) "% change on previous year" in a monthly series: from the same month a year before, never from the month before', /from the same month a year before/.test(rd) && !/from the month before/.test(rd), rd.slice(-300)); await press('idx', false); }
    { await open(SETS.c2none); await press('idx'); const rd = await read(); ok('(13d) "% change" with no step in its name: no step is said (the column does not say from which period)', /percent change \(the column does not say from which period\)/.test(rd) && !/ before\b/.test(rd), rd.slice(-300)); await press('idx', false); }
    { await open(SETS.c3resp); const S = await shown(); ok('(13d) survey percentages with a "Number of respondents" row: none of this round’s offers', !S.some(x => /^(hier|idx|cmarg)/.test(x)), S); }
    { await open(SETS.c5half); await press('hier'); const rd = await read(); ok('(13d) values rounded to halves: the gap is said (1 less in 2021) with no cause, neither "within rounding" nor "more than rounding explains"', /Total is 1 less than the sum of its parts in 2021/.test(rd) && !/rounding/.test(rd), rd.slice(-300)); await press('hier', false); }
    { await open(SETS.c5mix); await press('hier'); const rd = await read(); ok('(13d) one year with a decimal, the next in whole numbers: the 1 in 2021 is within rounding of that year’s own unit', /Total is 1 more than the sum of its parts in 2021 \([^)]*\), within rounding/.test(rd), rd.slice(-300)); await press('hier', false); }
    // ---------- (13e) the last small round ----------
    { await open(SETS.k2isl); const S = await shown(); ok('(13e) a subtotal of four rows not next to each other among the counts, the Total off by up to 24: no reading of margins', !S.some(x => /^cmarg/.test(x)), S); }
    { await open(SETS.k2tens); const S0 = await shown(); ok('(13e) exact counts with the margins rounded to tens: "set the totals apart" offered', S0.join() === 'cmarg', S0);
      await press('cmarg'); const all = await text('.dw'); ok('…pressed: the gap is said (off by up to 10) with no cause, never "within rounding" or "named as a total but is off"', /sums of the other cells \(checked; off by up to 10\)/.test(all) && !/within rounding|named as a total but is off/.test(all), all.slice(0, 600)); await press('cmarg', false); }
    { await open(SETS.k1run); const S0 = await shown(), ask = await text('[data-ask="dl"]'); ok('(13e) codes, Public spending equal to Health + Education right above it: offered, and the ask already says so', S0.join() === 'hier' && /Public spending equals Health \+ Education \(it may be their total\), so nothing is stacked and no shares are given/.test(ask), { S0, ask: ask.slice(0, 600) });
      await press('hier'); const I = await info(), rd = await read(), P = await props('area');
      ok('…pressed: said in the reading; drawn as lines, never a stacked area (not suggested, and picked by hand it draws nothing)', /Public spending equals Health \+ Education \(it may be their total\)/.test(rd) && !I.plots.includes('area') && !P.table, { plots: I.plots, other: I.other, table: P.table, rd: rd.slice(-300) }); await press('hier', false); }
    { await open(SETS.s5blank); await press('hier'); const I = await info(), P = await props('area');
      ok('(13e) a drawn part blank in 2021, pressed: the area is not suggested, and picked from the other kinds it draws nothing (never a stack)', !I.plots.includes('area') && !P.table, { plots: I.plots, other: I.other, table: P.table }); await press('hier', false); }
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 58, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
