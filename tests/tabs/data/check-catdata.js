// The Data workspace on tables of counts (round catdata, 2026-12-09). A step file for the checks' Playwright runner (shot.js), at the tester's
// screen size (W=1366 H=768), on a fresh figures folder: it writes its own made-up data sets (from ref-catdata.json) into data/ first.
// Real clicks and keys. Every number shown is compared with ref-catdata.json (SciPy / statsmodels / NumPy, made by make-ref-catdata.py), as the
// workspace prints it (4 significant digits; residuals with 2 decimals and a true minus sign). What each step proves:
// - adjusted (standardized) residuals of every cell as statsmodels' Table.standardized_resids, the cells beyond ±2 flagged and named in words,
//   logged with the result and named in the methods text
// - the mosaic plot: offered beside the stacked bars, its legend text, placed as the editor's kind "mosaic" whose widths and heights are the
//   reference's, following a later exclusion
// - ordered categories: age bands that first appear out of order are put in order; a scale's words in the scale's order; the Cochran–Armitage
//   test (one side ordered, two outcomes) and the linear-by-linear test (both ordered) as statsmodels' test_ordinal_association, said in words,
//   turned off and on again by the Trend choice (a setup step, Undo)
// - a ready cross table (one column of names, columns of counts) read as counts with no question, the names as the groups
// - Cochran's rule of thumb: not met in a 2 × 2 table (Fisher's exact test is the one to report) and in a 3 × 3 table (no exact test offered,
//   said why); phi for 2 × 2 with its sign said; the odds ratio and relative risk as statsmodels' Table2x2
// - Replay of the log: the counts results computed again, the same
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-catdata.json'), 'utf8')), S = REF.sets;
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  for (const k of Object.keys(S)) fs.writeFileSync(path.join(DATA, 'data', S[k].file), S[k].csv);
  const N = v => Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : String(+v.toPrecision(4));
  const P = p => p < 1e-4 ? 'p < 0.0001' : 'p = ' + (p >= 0.9995 ? '1.0' : p.toPrecision(2));
  const CI = c => ' (95% CI ' + N(c[0]) + ' to ' + N(c[1]) + ')', RS = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const resRow = async stat => (await q('[data-counts-res] tr[data-stat="' + stat + '"] td').allTextContents());
  const show = async () => { await q('button[data-do="counts-show"]').click(); await page.waitForSelector('.dw [data-counts-res]'); await settle(300); };
  const entries = async k => (await A()).log.filter(e => e.kind === k);
  const txt = async s => ((await q(s).count()) ? (await q(s).first().textContent()) : null);
  const headRow = async () => (await q('[data-xt] thead th').allTextContents());
  const groupsShown = async () => (await q('[data-xt] tbody tr[data-g]').evaluateAll(t => t.map(r => r.dataset.g)));
  const residCells = async () => (await q('[data-xt-resid] tbody tr').evaluateAll(t => t.map(r => [...r.querySelectorAll('td[data-r]')].map(td => ({ r: +td.dataset.r, t: td.textContent, low: td.classList.contains('dw-low') })))));
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  try {
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (these steps are on All options)
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.xtResid === 'function', null, { timeout: 15000 });

    // ---------- 1. region × mode of transport, one row per respondent: nominal, residuals, the mosaic ----------
    const E1 = S.transport; await open(E1.file);
    ok('one row per respondent with two categories: read as counts (region × mode)', (await txt('[data-counts-read]')) === 'Read as counts: region × mode, each row counted once (one row per animal or sample).', await txt('[data-counts-read]'));
    ok('nominal categories keep the order they first appear in; Trend reads “nothing ordered”', JSON.stringify(await groupsShown()) === JSON.stringify(E1.rows) && (await headRow()).slice(1, -1).join() === E1.cols.join() && /nothing ordered/.test(await q('select[aria-label="Trend test"] option[value=""]').textContent()), [await groupsShown(), await headRow()]);
    await show();
    const c1 = await resRow('chi-square'), v1 = await resRow('cramér’s');
    ok('chi-square without Yates and Cramér’s V as SciPy', c1[1] === 'χ²(' + E1.chi2.df + ') = ' + N(E1.chi2.stat) + ', ' + P(E1.chi2.p) && v1[1] === N(E1.cramerV), { c1, v1 });
    ok('a nominal 4 × 3 table: no Fisher, phi or trend row', (await q('[data-counts-res] tr[data-stat="fisher’s"]').count()) === 0 && (await q('[data-counts-res] tr[data-stat="phi"]').count()) === 0 && (await q('[data-counts-res] tr[data-stat="trend"]').count()) === 0);
    { const R = await residCells(), want = E1.resid.map((row, i) => row.map((v, j) => ({ v, t: RS(v) + (E1.flag[i][j] > 0 ? ' ▲' : E1.flag[i][j] < 0 ? ' ▼' : ''), low: !!E1.flag[i][j] })));
      const good = R.length === want.length && R.every((row, i) => row.length === want[i].length && row.every((c, j) => Math.abs(c.r - want[i][j].v) <= 1e-9 * Math.max(1, Math.abs(c.r)) && c.t === want[i][j].t && c.low === want[i][j].low));
      ok('every cell’s adjusted residual as statsmodels’ Table.standardized_resids, those beyond ±2 marked ▲ (more) or ▼ (fewer)', good, { R, want }); }
    { const F = []; E1.flag.forEach((row, i) => row.forEach((f, j) => { if (f) F.push(E1.rows[i] + ' × ' + E1.cols[j] + ' ' + (f > 0 ? 'more' : 'fewer') + ' than expected (' + RS(E1.resid[i][j]) + ')'); }));
      const t = await txt('[data-xt-flags]'); ok('the flagged cells said in words', t === 'Beyond ±2: ' + F.join('; ') + '.', { t, F }); }
    ok('no expected count under 5: no warning and no rule of thumb said', (await q('[data-warn="expected"]').count()) === 0 && (await q('[data-xt-rule]').count()) === 0);
    const nflag = E1.flag.flat().filter(Boolean).length;
    ok('the methods text names the residuals and how many cells are flagged', (await txt('[data-methods="counts"]')).includes('Adjusted (standardized) residuals beyond ±2 are flagged (' + nflag + ' of 12 cells).'), await txt('[data-methods="counts"]'));
    { const L = await entries('counts'); ok('logged once, with the flagged cells', L.length === 1 && L[0].body.includes('; ' + nflag + ' cells beyond ±2 (adjusted residuals)'), L.map(e => e.body)); }
    await q('select[aria-label="Plot of the counts"]').selectOption('mosaic'); await settle(500);
    { const cap = await txt('[data-caption="mosaic"]');
      ok('the mosaic offered beside the stacked bars, with its legend text', (await q('[data-relplot="mosaic"] .dw-prev svg, [data-relplot="mosaic"] .dw-prev img, [data-relplot="mosaic"] .dw-prev canvas').count()) >= 1 && cap === 'Mosaic plot: each column is a group of region, its width the group’s share of all ' + E1.n + ' counted; within it, each tile’s height is the percent of each mode in that group; tiles colored by mode.', cap); }
    await shot('cat-transport');
    await q('button[data-do="plot-mosaic"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1);
    const o1 = await placedObj(0);
    { const D = await ev(id => { const o = fig.get().objects.find(x => x.id === id), d = dpData(o); return { w: d.groups.map(g => g.w), names: d.groups.map(g => g.name), cats: d.cats, h: d.groups.map(g => d.cats.map(k => (g.cnt.get(k) || 0) / g.total)), tiles: (drawDplot(o).match(/data-mz=/g) || []).length }; }, o1.id);
      const near = (a, b) => Math.abs(a - b) <= 1e-12;
      ok('placed as the editor’s kind “mosaic”: groups region, outcomes mode, a tile per cell', o1.kind === 'mosaic' && o1.colX === 'region' && o1.colGroup === 'mode' && D.tiles === 12 && JSON.stringify(D.names) === JSON.stringify(E1.rows) && !!o1.link, { kind: o1.kind, D });
      ok('its column widths (each group’s share of all) and tile heights (each mode’s share within the group) as the reference', D.w.every((w, i) => near(w, E1.mosaic.widths[i])) && D.h.every((row, i) => row.every((h, j) => near(h, E1.mosaic.heights[i][E1.cols.indexOf(D.cats[j])]))), { D, ref: E1.mosaic }); }
    { const L = (await A()).log.filter(e => e.kind === 'used').slice(-1)[0]; ok('the placement logged as a mosaic plot of counts', !!L && /a mosaic plot of counts by region/.test(L.body), L && L.body); }
    { const r1 = E1.csv.split('\n')[1].split(','), cell = E1.table[E1.rows.indexOf(r1[1])][E1.cols.indexOf(r1[2])];
      await q('tr[data-row="1"] button[data-do="exclude"]').click(); await page.keyboard.type('made-up: answered twice'); await page.keyboard.press('Enter');
      const re = new RegExp('\\n' + r1[1] + '\\t' + r1[2] + '\\t' + (cell - 1) + '(\\n|$)');
      await page.waitForFunction(([id, src]) => { const o = fig.get().objects.find(x => x.id === id); return o && new RegExp(src).test(o.table); }, [o1.id, re.source], { timeout: 8000 }).catch(() => {});
      const o1b = await placedObj(0); ok('the placed mosaic follows a later exclusion (' + r1[1] + ' × ' + r1[2] + ': ' + cell + ' → ' + (cell - 1) + ')', re.test(o1b.table.replace(/\r/g, '')), o1b.table); }

    // ---------- 2. age bands × smoker: the bands put in order, the Cochran–Armitage test ----------
    const E2 = S.smoking; await open(E2.file);
    ok('age bands that first appear as ' + E2.appear.join(', ') + ' are listed in their order', JSON.stringify(await groupsShown()) === JSON.stringify(E2.rows), await groupsShown());
    ok('Trend reads age_band as ordered', /as read \(age_band ordered\)/.test(await q('select[aria-label="Trend test"] option[value=""]').textContent()), await q('select[aria-label="Trend test"] option[value=""]').textContent());
    await show();
    const t2 = await resRow('trend');
    ok('the Cochran–Armitage test for trend as statsmodels’ test_ordinal_association (M² = z²)', t2[0] === 'Trend test (Cochran–Armitage)' && t2[1] === 'χ²(1) = ' + N(E2.trend.m2) + ', ' + P(E2.trend.p), t2);
    { const t = await txt('[data-xt-trend]'), up = (E2.event === 1 ? E2.trend.r : -E2.trend.r) > 0, ev2 = E2.cols[E2.event];
      ok('said in words: the share of “' + ev2 + '” ' + (up ? 'rises' : 'falls') + ' across the bands', t === 'Across age_band (' + E2.rows.join(', ') + '), the share of “' + ev2 + '” ' + (up ? 'rises' : 'falls') + ': the Cochran–Armitage test for trend, χ²(1) = ' + N(E2.trend.m2) + ', ' + P(E2.trend.p) + ' (equally spaced scores in this order).', t); }
    ok('the chi-square test as SciPy on the same table', (await resRow('chi-square'))[1] === 'χ²(' + E2.chi2.df + ') = ' + N(E2.chi2.stat) + ', ' + P(E2.chi2.p));
    await q('select[aria-label="Trend test"]').selectOption('off'); await settle(500);
    ok('Trend: none is a change of setup (the result waits for Show results)', (await q('[data-counts-res]').count()) === 0 && (await q('[data-pan="counts"] .dw-stale').count()) === 1);
    await show();
    ok('with Trend none no trend test is shown', (await q('[data-counts-res] tr[data-stat="trend"]').count()) === 0 && (await q('[data-xt-trend]').count()) === 0);
    await q('button[data-do="undo"]').click(); await settle(600);
    ok('Undo brings the trend back', (await q('select[aria-label="Trend test"]').inputValue()) === '' && (await resRow('trend'))[1] === t2[1]);
    { const L = await entries('counts'); ok('the trend logged with the result', L.some(e => e.body.includes('; trend (Cochran–Armitage): χ²(1) = ' + N(E2.trend.m2)) && e.result.kept.trend && Math.abs(e.result.kept.trend.p - E2.trend.p) < 1e-12), L.map(e => e.body)); }
    await shot('cat-smoking');

    // ---------- 3. a ready cross table, both sides ordered: the linear-by-linear test ----------
    const E3 = S.pain; await open(E3.file);
    ok('a ready cross table read as counts with no question: pain_level with a column per outcome', (await txt('[data-counts-read]')) === 'Read as counts: pain_level with the number in each of ' + E3.wcols.join(', ') + ' on every row.' && !((((await A()).state.roles) || {}).asked || []).length, await txt('[data-counts-read]'));
    { const st = (await A()).state; ok('its names are the groups, and no value of each row is compared (no Two measurements panel)', st.group === 'pain_level' && st.value === 'pain_level' && (await q('[data-pan="xy"]').count()) === 0 && (await q('.dw-jump [data-jump="counts"]').count()) === 1, { group: st.group, value: st.value }); }
    ok('rows and columns kept as written (both already in order)', JSON.stringify(await groupsShown()) === JSON.stringify(E3.rows) && (await headRow()).slice(1, -1).join() === E3.cols.join(), [await groupsShown(), await headRow()]);
    await show();
    const t3 = await resRow('trend');
    ok('both ordered: the linear-by-linear association test as statsmodels', t3[0] === 'Trend test (linear-by-linear)' && t3[1] === 'χ²(1) = ' + N(E3.trend.m2) + ', ' + P(E3.trend.p) && (await resRow('chi-square'))[1] === 'χ²(' + E3.chi2.df + ') = ' + N(E3.chi2.stat) + ', ' + P(E3.chi2.p), t3);
    { const t = await txt('[data-xt-trend]'), to = E3.cols[E3.trend.r > 0 ? E3.cols.length - 1 : 0];
      ok('said in words: along the pain levels the outcome shifts toward “' + to + '”', t === 'Along pain_level (none, mild, moderate, severe), the outcome shifts toward “' + to + '” (in the order ' + E3.cols.join(', ') + '): the linear-by-linear association test, χ²(1) = ' + N(E3.trend.m2) + ', ' + P(E3.trend.p) + ' (equally spaced scores in this order).', t); }

    // ---------- 4. answers on a scale by age group, through Share of each answer ----------
    const E4 = S.likert; await open(E4.file);
    await q('button[data-do="outcome-share"]').click(); await settle(600);
    ok('Share of each answer: counts of age_group × satisfaction, the answers in the scale’s order (the file has them as ' + E4.appearCols.join(', ') + ')', (await headRow()).slice(1, -1).join() === E4.cols.join() && JSON.stringify(await groupsShown()) === JSON.stringify(E4.rows), await headRow());
    await show();
    ok('both ordered: the linear-by-linear test as statsmodels', (await resRow('trend'))[1] === 'χ²(1) = ' + N(E4.trend.m2) + ', ' + P(E4.trend.p) && (await txt('[data-xt-trend]')).startsWith('Along age_group (18-34, 35-54, 55+), satisfaction shifts toward “' + E4.cols[E4.trend.r > 0 ? 4 : 0] + '”'), [await resRow('trend'), await txt('[data-xt-trend]')]);
    await shot('cat-likert');

    // ---------- 5. small counts, 2 × 2: Cochran's rule not met, Fisher reported; phi ----------
    const E5 = S.sparse2; await open(E5.file); await show();
    ok('Fisher’s exact test as SciPy and phi (signed) as NumPy’s correlation of the indicators', (await resRow('fisher’s'))[1] === P(E5.fisher) && (await resRow('phi'))[1] === N(E5.phi), [await resRow('fisher’s'), await resRow('phi')]);
    ok('the rule of thumb not met, said: Fisher’s exact test is the one to report', (await txt('[data-xt-rule="not-met"]')) === 'Cochran’s rule of thumb (no expected count under 1, no more than 20% under 5) is not met. Fisher’s exact test is the one to report for this 2 × 2 table.' && (await q('[data-warn="expected"]').count()) === 1, await txt('[data-xt-rule]'));
    ok('phi explained with its sign, and the methods say Fisher is reported', (await txt('[data-xt-phi]')) === 'Phi (φ): −1 to 1, above 0 when “' + E5.cols[E5.event] + '” is more common in drug than in control; its size equals Cramér’s V.' && (await txt('[data-methods="counts"]')).includes('With ' + E5.low + ' of 4 expected counts under 5 (Cochran’s rule not met), Fisher’s exact test is reported.'), [await txt('[data-xt-phi]'), await txt('[data-methods="counts"]')]);

    // ---------- 6. small counts, 3 × 3: no exact test offered ----------
    const E6 = S.sparse3; await open(E6.file); await show();
    ok('3 × 3 with ' + E6.low + ' of 9 expected counts under 5: the rule not met and no exact test offered, said why', (await txt('[data-xt-rule="not-met"]')) === 'Cochran’s rule of thumb (no expected count under 1, no more than 20% under 5) is not met. An exact test for a table larger than 2 × 2 (Fisher–Freeman–Halton) is not offered: it could not be checked against SciPy, which has Fisher’s test only for 2 × 2.' && (await q('[data-counts-res] tr[data-stat="fisher’s"]').count()) === 0 && (await resRow('chi-square'))[1] === 'χ²(' + E6.chi2.df + ') = ' + N(E6.chi2.stat) + ', ' + P(E6.chi2.p), await txt('[data-xt-rule]'));

    // ---------- 7. a ready 2 × 2 table: odds ratio and relative risk as statsmodels' Table2x2 ----------
    const E7 = S.cohort; await open(E7.file);
    ok('a ready 2 × 2 table read as counts, the unexposed group first (the reference)', (await txt('[data-counts-read]')) === 'Read as counts: exposure with the number in each of disease, no_disease on every row.' && JSON.stringify(await groupsShown()) === JSON.stringify(E7.rows), [await txt('[data-counts-read]'), await groupsShown()]);
    await show();
    ok('the odds ratio (Woolf) and the relative risk (Katz) with their intervals as statsmodels’ Table2x2; phi', (await resRow('odds'))[1] === N(E7.oddsRatio.v) + CI(E7.oddsRatio.ci) && (await resRow('relative'))[1] === N(E7.relativeRisk.v) + CI(E7.relativeRisk.ci) && (await resRow('phi'))[1] === N(E7.phi), [await resRow('odds'), await resRow('relative'), await resRow('phi')]);
    { const r = Math.abs(E7.resid[0][0]), t = await txt('[data-xt-flags]');
      ok('2 × 2: the four residuals have one size, said once with the cells that are more common', t === 'In a 2 × 2 table the four adjusted residuals have the same size (' + RS(r) + '): unexposed with “no_disease” and exposed with “disease” are more common than independence expects.', t); }
    await shot('cat-cohort');

    // ---------- Replay ----------
    await open(E2.file);
    await q('button[data-do="replay"]').click(); await page.waitForSelector('.dw [data-replay]'); await settle(300);
    { const rp = await q('[data-replay] tbody tr').evaluateAll(t => t.map(r => r.dataset.status)); ok('Replay the log: the counts results (with the trend) computed again, the same', rp.length >= 2 && rp.every(s => s === 'same'), rp); }
  } catch (e) { ok('the steps ran to the end', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass).map(s => s.name);
  return { pass: !failed.length, passed: steps.length - failed.length, of: steps.length, failed, steps };
};
