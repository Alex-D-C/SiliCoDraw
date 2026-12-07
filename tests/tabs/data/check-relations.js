// The Data workspace's counts and two measurements (2026-12-01). A step file for the checks' Playwright runner (shot.js), at the tester's
// screen size (W=1366 H=768), on a fresh figures folder: it writes its own made-up data sets into data/ first. All data is made up.
// Real clicks and keys. Every number shown is compared with ref-relations.json (SciPy 1.18.1 / NumPy, made by make-ref-relations.py), as the
// workspace prints it (4 significant digits). What each step proves:
// - counts are read from the table's structure: two columns of categories (one row per worm), a 0/1 column per worm, a count column, and a
//   column per outcome (alive, dead); the Counts panel shows the table of counts with each share, nothing is computed or logged before
//   Show results, and a result is logged once
// - the chi-square test (no Yates correction) with Cramér's V; for 2 × 2 Fisher's exact test, the shares, the risk difference, the relative
//   risk and the odds ratio with their 95% intervals; the expected counts with the plain warning when one is under 5
// - units, not rows: worms counted on plates are flagged (a unit that repeats over rows; counts added up over plates)
// - a hand exclusion after a counts result is flagged in the log (counts are results); with exclusions both columns are shown
// - the stacked bar plot is placed as the editor's kind "stack" and follows a later exclusion in the figure
// - two measurements: one point per animal (the mean of its rows) by default; every row only on request, flagged and logged with the
//   acknowledgment; Pearson's r with its interval, Spearman's ρ, the slope with SE and interval, the intercept, R²; one group only
// - the scatter plot placed with the line and its band, drawn over the animals' means
// - a time course over the units' means (two rows per mouse and week): the placed table holds one row per mouse and week
// - Replay the log computes the counts and correlation results again: the same
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-relations.json'), 'utf8')), S = REF.sets;
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { rows: 'made-up-xt-rows.csv', dead: 'made-up-xt-dead.csv', wide: 'made-up-xt-wide.csv', long: 'made-up-xt-long.csv', xyu: 'made-up-xy-units.csv', xyp: 'made-up-xy-plain.csv', tc: 'made-up-tc-dup.csv' };
  const SRC = { rows: 'fixture-counts-rows-made-up.csv', dead: 'fixture-counts-dead-made-up.csv', wide: 'fixture-counts-wide-made-up.csv', long: 'fixture-counts-long-made-up.csv', xyu: 'fixture-xy-units-made-up.csv', xyp: 'fixture-xy-plain-made-up.csv', tc: 'fixture-timecourse-dup-made-up.csv' };
  for (const k of Object.keys(SETS)) fs.copyFileSync(path.join(__dirname, SRC[k]), path.join(DATA, 'data', SETS[k]));
  const N = v => Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : String(+v.toPrecision(4));
  const P = p => p < 1e-4 ? 'p < 0.0001' : 'p = ' + (p >= 0.9995 ? '1.0' : p.toPrecision(2));
  const PCT = v => (Math.round(v * 1000) / 10).toFixed(1) + '%', CI = c => ' (95% CI ' + N(c[0]) + ' to ' + N(c[1]) + ')';
  page.setDefaultTimeout(10000);
  try { await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin }); } catch (e) { /* none */ }
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const resRow = async (sel, stat) => (await q(sel + ' tr[data-stat="' + stat + '"] td').allTextContents());
  const entries = async k => (await A()).log.filter(e => e.kind === k);
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  try {
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.fisher2 === 'function', null, { timeout: 15000 });

    // ---------- one row per worm, 3 × 3 ----------
    await open(SETS.rows);
    const E1 = S['fixture-counts-rows-made-up.csv'];
    const rd1 = await q('[data-counts-read]').textContent();
    ok('two columns of categories, one row per worm: read as counts (strain × phenotype, each row counted once)', rd1 === 'Read as counts: strain × phenotype, each row counted once (one row per animal or sample).', rd1);
    ok('the jump bar names the Counts panel, and no Two measurements panel is shown', (await q('.dw-jump [data-jump="counts"]').count()) === 1 && (await q('[data-pan="xy"]').count()) === 0);
    const tb1 = await q('[data-xt] tbody tr[data-g="daf-2"] td').allTextContents(), t1 = E1.table[1], s1 = t1.reduce((a, b) => a + b, 0);
    ok('the table of counts: each count with its share of the group (daf-2: ' + t1.join(', ') + ' of ' + s1 + ')', tb1.join('|') === ['daf-2'].concat(t1.map(v => v + ' (' + PCT(v / s1) + ')'), [String(s1)]).join('|'), tb1);
    ok('before Show results nothing is computed or logged', (await q('[data-counts-res]').count()) === 0 && (await entries('counts')).length === 0 && /Press Show results for the chi-square test/.test(await q('[data-pan="counts"] .dw-stale').textContent()));
    await q('button[data-do="counts-show"]').click(); await page.waitForSelector('.dw [data-counts-res]'); await settle(300);
    const c1 = await resRow('[data-counts-res]', 'chi-square'), v1 = await resRow('[data-counts-res]', 'cramér’s');
    ok('chi-square test of independence as scipy.stats.chi2_contingency(correction=False): χ²(4), p; Cramér’s V as association()', c1[1] === 'χ²(' + E1.chi2.df + ') = ' + N(E1.chi2.stat) + ', ' + P(E1.chi2.p) && v1[1] === N(E1.cramerV), { c1, v1, want: E1.chi2 });
    ok('a 3 × 3 table gets no Fisher row, and its expected counts (none under 5) stay folded with no warning', (await q('[data-counts-res] tr[data-stat="fisher’s"]').count()) === 0 && !(await q('[data-expected]').evaluate(d => d.open)) && (await q('[data-warn="expected"]').count()) === 0);
    const ex1 = await q('[data-expected] tbody tr').first().locator('td').allTextContents();
    ok('the expected counts as SciPy’s expected_freq (first row)', ex1.slice(1).join('|') === E1.chi2.expected[0].map(N).join('|'), ex1);
    await q('button[data-do="counts-show"]').click(); await settle(400);
    const L1 = await entries('counts');
    ok('the result is logged once, the first time it is shown, with its numbers', L1.length === 1 && Math.abs(L1[0].result.kept.chi2.p - E1.chi2.p) < 1e-12 && /chi-square test of independence \(no Yates correction\)/.test(L1[0].body), L1);
    await shot('xt-rows');

    // ---------- long counts, 2 × 2 with an expected count under 5 ----------
    await open(SETS.long);
    const E4 = S['fixture-counts-long-made-up.csv'];
    ok('two categories and a count column: “genotype × phenotype, with the number of each in count.”', (await q('[data-counts-read]').textContent()) === 'Read as counts: genotype × phenotype, with the number of each in count.', await q('[data-counts-read]').textContent());
    ok('the event is “defect” (read from the outcome names) and can be changed', (await q('select[aria-label="Event"]').inputValue()) === 'defect');
    await q('button[data-do="counts-show"]').click(); await page.waitForSelector('.dw [data-counts-res]'); await settle(300);
    const f4 = await resRow('[data-counts-res]', 'fisher’s'), o4 = await resRow('[data-counts-res]', 'odds'), r4 = await resRow('[data-counts-res]', 'relative'), d4 = await resRow('[data-counts-res]', 'risk'), sh4 = await resRow('[data-counts-res]', 'share');
    ok('Fisher’s exact test, two-sided, as scipy.stats.fisher_exact', f4[1] === P(E4.fisher.p), { f4, want: E4.fisher.p });
    ok('the odds ratio of mutant over wild type (said in the caption) with Woolf’s 95% interval as odds_ratio(kind="sample")', o4[0] === 'Odds ratio' && (await q('[data-counts-res] caption').textContent()) === 'Results (mutant compared with wild type, the event “defect”)' && o4[1] === N(E4.oddsRatio.v) + CI(E4.oddsRatio.ci), { o4, want: E4.oddsRatio });
    ok('the relative risk with Katz’s 95% interval as relative_risk()', r4[1] === N(E4.relativeRisk.v) + CI(E4.relativeRisk.ci), { r4, want: E4.relativeRisk });
    ok('the shares and the risk difference (percentage points, no interval)', sh4[1] === PCT(E4.risk[0]) + ' → ' + PCT(E4.risk[1]) && d4[1] === '+' + N(E4.riskDiff * 100) + ' percentage points', { sh4, d4 });
    const w4 = await q('[data-warn="expected"]').textContent();
    ok('an expected count under 5: the expected counts open, the low one marked, and the plain warning', (await q('[data-expected]').evaluate(d => d.open)) && (await q('[data-expected] td.dw-low').count()) === 1 && w4 === '1 of the 4 expected counts is under 5: the chi-square p value may be off. Fisher’s exact test does not need large counts.', w4);
    await q('select[aria-label="Event"]').selectOption('normal'); await settle(400);
    ok('another event is a change of setup: the result waits for Show results again', (await q('[data-counts-res]').count()) === 0 && (await q('[data-pan="counts"] .dw-stale').count()) === 1);
    await q('button[data-do="undo"]').click(); await settle(500);
    ok('Undo brings the event and its shown result back', (await q('select[aria-label="Event"]').inputValue()) === 'defect' && (await q('[data-counts-res]').count()) === 1);
    await shot('xt-long');

    // ---------- dead (0/1) per worm on plates ----------
    await open(SETS.dead);
    const E2 = S['fixture-counts-dead-made-up.csv'];
    ok('a 0/1 column per worm: counts of condition × dead; the event is 1', (await q('[data-counts-read]').textContent()) === 'Read as counts: condition × dead, each row counted once (one row per animal or sample).' && (await q('select[aria-label="Event"]').inputValue()) === '1', await q('[data-counts-read]').textContent());
    const fl2 = await q('[data-warn="counts-units"]').textContent().catch(() => '');
    ok('units, not rows: the worms sit on 6 plates (the unit), said plainly', /^Each row is counted as one, but the rows sit in 6 plates \(plate\): animals of the same plate are not independent/.test(fl2), fl2);
    ok('the Tests panel says what a test on the 0/1 value compares', /^dead holds 0 and 1: Counts, above, compares the share of each in the groups\. A test here compares the mean of the 0s and 1s per plate \(its share\)\.$/.test(await q('[data-why="bin-value"]').textContent()), await q('[data-why="bin-value"]').textContent());
    await q('button[data-do="counts-show"]').click(); await page.waitForSelector('.dw [data-counts-res]'); await settle(300);
    ok('2 × 2 from 0/1: Fisher’s p and the relative risk as SciPy', (await resRow('[data-counts-res]', 'fisher’s'))[1] === P(E2.fisher.p) && (await resRow('[data-counts-res]', 'relative'))[1] === N(E2.relativeRisk.v) + CI(E2.relativeRisk.ci));
    await q('tr[data-row="1"] button[data-do="exclude"]').click(); await page.keyboard.type('made-up: lost'); await page.keyboard.press('Enter'); await settle(600);
    const xh = (await A()).log.filter(e => e.kind === 'exclude-hand').slice(-1)[0];
    ok('a hand exclusion made after a counts result is flagged in the log (a counts result is a result)', xh && xh.flagged === true && /made after 1 test result had been shown \(flagged\)/.test(xh.body), xh);
    await q('button[data-do="counts-show"]').click(); await page.waitForSelector('.dw [data-counts-res]'); await settle(300);
    const hd = await q('[data-counts-res] thead th').allTextContents(), c2 = await resRow('[data-counts-res]', 'chi-square');
    ok('with an exclusion: two columns, and “All data” is SciPy’s chi-square on every worm', hd.join('|') === '|Exclusions in force|All data' && c2[2] === 'χ²(1) = ' + N(E2.chi2.stat) + ', ' + P(E2.chi2.p) && c2[1] !== c2[2], c2);
    await shot('xt-dead');

    // ---------- a column per outcome, plates pooled; the stacked bar plot ----------
    await open(SETS.wide);
    const E3 = S['fixture-counts-wide-made-up.csv'];
    ok('a column per outcome: “condition with the number in each of alive, dead on every row.”', (await q('[data-counts-read]').textContent()) === 'Read as counts: condition with the number in each of alive, dead on every row.', await q('[data-counts-read]').textContent());
    ok('the counts of 6 plates added up within each group: said plainly', /^The counts of 6 plates are added up within each group\./.test(await q('[data-warn="counts-pooled"]').textContent()), await q('[data-warn="counts-pooled"]').textContent());
    await q('button[data-do="counts-show"]').click(); await page.waitForSelector('.dw [data-counts-res]'); await settle(300);
    ok('chi-square, Fisher, odds ratio of “dead” as SciPy', (await resRow('[data-counts-res]', 'chi-square'))[1] === 'χ²(1) = ' + N(E3.chi2.stat) + ', ' + P(E3.chi2.p) && (await resRow('[data-counts-res]', 'fisher’s'))[1] === P(E3.fisher.p) && (await resRow('[data-counts-res]', 'odds'))[1] === N(E3.oddsRatio.v) + CI(E3.oddsRatio.ci));
    const cap3 = await q('[data-caption="stack"]').textContent();
    ok('the plot’s legend text: what the bars are and n per group', cap3 === 'Stacked bars: the percent of each outcome in each group of condition; n = 60 counted per group, under each bar.', cap3);
    await q('button[data-do="plot-stack"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1);
    const o3 = await placedObj(0), sv3 = await ev(id => { const o = fig.get().objects.find(x => x.id === id); return { svg: drawDplot(o), ins: plotInsets(o) }; }, o3.id);
    ok('placed as the editor’s kind “stack”: groups, outcome (dead first, at the bottom), counts', o3.kind === 'stack' && o3.colX === 'condition' && o3.colGroup === 'outcome' && o3.table.trim().split('\n').join('|') === 'condition\toutcome\tn|control\tdead\t9|control\talive\t51|drug\tdead\t27|drug\talive\t33' && o3.link, o3);
    ok('drawn: 4 stacked rectangles, n = 60 under each bar, a key of the outcomes', (sv3.svg.match(/<rect x=/g) || []).length >= 4 + 2 && (sv3.svg.match(/>n = 60</g) || []).length === 2 && />dead</.test(sv3.svg) && />alive</.test(sv3.svg) && sv3.ins.r > 10, sv3.ins);
    await q('tr[data-row="4"] button[data-do="exclude"]').click(); await page.keyboard.type('made-up: contaminated plate'); await page.keyboard.press('Enter');
    await page.waitForFunction(id => { const o = fig.get().objects.find(x => x.id === id); return o && /drug\tdead\t18/.test(o.table); }, o3.id, { timeout: 8000 }).catch(() => {});
    const o3b = await placedObj(0);
    ok('the placed plot follows a later exclusion (plate d1 left out: drug dead 18, alive 22)', /drug\tdead\t18\ndrug\talive\t22/.test(o3b.table.replace(/\r/g, '')), o3b.table);
    await shot('xt-wide');

    // ---------- two measurements, units that repeat ----------
    await open(SETS.xyu);
    const E5 = S['fixture-xy-units-made-up.csv'];
    const rd5 = await q('[data-xy-read]').textContent();
    ok('two columns of numbers and a unit that repeats: one point per animal (the mean of its rows)', rd5 === 'Two measurements read: speed_um_s (y) against body_length_um (x); 20 animals, one point each (the mean of its 60 rows in all).', rd5);
    ok('no Counts panel; the jump bar names Two measurements', (await q('[data-pan="counts"]').count()) === 0 && (await q('.dw-jump [data-jump="xy"]').count()) === 1);
    await q('button[data-do="xy-show"]').click(); await page.waitForSelector('.dw [data-xy-res]'); await settle(300);
    const U = E5.units, r5 = await resRow('[data-xy-res]', 'pearson'), s5 = await resRow('[data-xy-res]', 'spearman'), sl5 = await resRow('[data-xy-res]', 'slope'), ic5 = await resRow('[data-xy-res]', 'intercept'), q5 = await resRow('[data-xy-res]', 'r²'), n5 = await resRow('[data-xy-res]', 'n');
    ok('n = 20 animals; Pearson’s r with its interval and p as scipy.stats.pearsonr', n5[1] === '20 animals' && r5[1] === N(U.pearson.r) + CI(U.pearson.ci) + ', ' + P(U.pearson.p), { n5, r5, want: U.pearson });
    ok('Spearman’s ρ and p as scipy.stats.spearmanr', s5[1] === N(U.spearman.rho) + ', ' + P(U.spearman.p), { s5, want: U.spearman });
    ok('the slope ± SE with its 95% interval, the intercept ± SE and R² as scipy.stats.linregress', sl5[1] === N(U.linreg.slope) + ' ± ' + N(U.linreg.seSlope) + ' SE' + CI(U.linreg.slopeCi) && ic5[1] === N(U.linreg.intercept) + ' ± ' + N(U.linreg.seIntercept) + ' SE' && q5[1] === N(U.linreg.r2), { sl5, ic5, q5, want: U.linreg });
    const L5 = await entries('corr');
    ok('logged once, per animal, not flagged', L5.length === 1 && L5[0].result.kept.perUnit === true && !L5[0].flagged && /n = 20 animals \(the mean of each one’s rows\)/.test(L5[0].body), L5);
    await q('button[data-do="plot-scatter"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1);
    const o5 = await placedObj(0), cap5 = await q('[data-caption="scatter"]').textContent();
    ok('the scatter placed with its line and band, one dot per animal (20 rows of means), its y axis “speed (µm/s)”', o5.kind === 'scatter' && o5.fit === true && o5.band === true && o5.table.trim().split('\n').length === 21 && o5.colX === 'body_length_um' && o5.xlabel === 'body length (µm)' && o5.ylabel === 'speed (µm/s)', o5);
    ok('its legend text says what a dot, the line and the band are, and n', cap5 === 'Dots: each animal (the mean of its rows); line: the least-squares fit; shaded: its 95% confidence band (of the line, not of single values); n = 20 animals.', cap5);
    await q('select[aria-label="Points of the two measurements"]').selectOption('rows'); await settle(400);
    ok('every row as a point: flagged as pseudo-replication', /^Every row is a point, but the 60 rows belong to 20 animals: rows of the same animal are not independent \(pseudo-replication\)/.test(await q('[data-warn="xy-rows"]').textContent()));
    await q('button[data-do="xy-show"]').click(); await page.waitForSelector('.dw [data-xy-res]'); await settle(300);
    const Rr = E5.rows, r5b = await resRow('[data-xy-res]', 'pearson'), L5b = await entries('corr');
    ok('on every row: Pearson’s r as SciPy on the 60 rows, and the log entry flagged with the acknowledgment', r5b[1] === N(Rr.pearson.r) + CI(Rr.pearson.ci) + ', ' + P(Rr.pearson.p) && L5b.length === 2 && L5b[1].flagged === true && L5b[1].ack === 'rows as independent', { r5b, last: L5b[1] });
    await page.waitForFunction(() => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[0].element); return o && o.table.trim().split('\n').length === 61; }, null, { timeout: 8000 }).catch(() => {});
    ok('the placed scatter follows the choice (60 rows now)', (await placedObj(0)).table.trim().split('\n').length === 61);
    await q('button[data-do="replay"]').click(); await page.waitForSelector('.dw [data-replay]'); await settle(300);
    const rp = await q('[data-replay] tbody tr').evaluateAll(t => t.map(r => r.dataset.status));
    ok('Replay the log: both correlation results computed again, the same', rp.length === 2 && rp.every(s => s === 'same'), rp);
    await shot('xy-units');

    // ---------- two measurements beside groups: one group only ----------
    await open(SETS.xyp);
    const E6 = S['fixture-xy-plain-made-up.csv'];
    await q('select[aria-label="Rows of"]').selectOption('N2'); await settle(400);
    await q('button[data-do="xy-show"]').click(); await page.waitForSelector('.dw [data-xy-res]'); await settle(300);
    ok('strain N2 only: n = 16 rows and Pearson’s r as SciPy on those rows', (await resRow('[data-xy-res]', 'n'))[1] === '16 rows' && (await resRow('[data-xy-res]', 'pearson'))[1] === N(E6.N2.pearson.r) + CI(E6.N2.pearson.ci) + ', ' + P(E6.N2.pearson.p), await resRow('[data-xy-res]', 'pearson'));
    ok('the groups comparison stays where it was (strain, pumping_per_min)', (await q('[data-pan="groups"] .dw-chip[data-group]').count()) === 2);

    // ---------- the time course over the mice's means ----------
    await open(SETS.tc);
    const kinds = await q('select[aria-label="Plot kind"] option').evaluateAll(o => o.map(x => x.value));
    if (kinds.includes('line')) await q('select[aria-label="Plot kind"]').selectOption('line'); await settle(400);
    await q('button[data-do="plot"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1);
    const o7 = await placedObj(0), E7 = S['fixture-timecourse-dup-made-up.csv'];
    const tb7 = o7.table.trim().split('\n').slice(1).map(l => l.split('\t'));
    const m7 = ['control', 'diet'].every(g => E7[g].every(e => { const v = tb7.filter(r => r[2] === g && +r[0] === e.week).map(r => +r[1]), m = v.reduce((a, b) => a + b, 0) / v.length; return v.length === e.n && Math.abs(m - e.mean) < 1e-9; }));
    ok('a time course with two rows per mouse and week: one row per mouse and week (32), whose means per week are NumPy’s over the mice', o7.kind === 'line' && tb7.length === 32 && m7, { n: tb7.length, head: o7.table.split('\n').slice(0, 3) });
    ok('the legend text says the means are over the mice', /Thick lines: the mean of each group at each week, over the mice \(each one’s rows there averaged first\)/.test(await q('[data-caption]').first().textContent()), await q('[data-caption]').first().textContent());
    await q('tr[data-row="1"] button[data-do="exclude"]').click(); await page.keyboard.type('made-up: scale error'); await page.keyboard.press('Enter'); await settle(700);
    const cap7 = await q('[data-caption]').first().textContent();
    ok('a time course says in its legend text how many excluded rows were left out (no hollow points on lines)', /; 1 excluded row is left out of the lines, the means and the band\.$/.test(cap7), cap7);
    await shot('tc-dup');
  } catch (e) { ok('the steps ran to the end', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass).map(s => s.name);
  return { pass: !failed.length, passed: steps.length - failed.length, of: steps.length, failed, steps };
};
