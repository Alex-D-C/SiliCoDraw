// The Data workspace's statistics and plots, polished (2026-11-30). A step file for the checks' Playwright runner (shot.js), at the tester's
// screen size (W=1366 H=768), on a fresh figures folder: it writes its own made-up data sets into data/ first. All data is made up.
// Real clicks and keys. Every number shown is compared with ref-effects.json (SciPy 1.18.1 / NumPy, made by make-ref-effects.py), as the
// workspace prints it (4 significant digits). What each step proves:
// - a value named like a time (lifespan_days) is read as the value, not as a time: the dots are suggested first, not a time course
// - beside the p value: the statistic with its df, the difference with its 95% CI and Hedges' g (Welch); rank-biserial r (Mann–Whitney);
//   Cohen's d_z and the matched rank-biserial (paired); η² and Tukey's simultaneous intervals (one-way ANOVA); and they go into the log
// - the assumption checks shown plainly (Shapiro–Wilk per group, Brown–Forsythe), never acted on: the test stays the one chosen
// - Friedman's test is offered first for units measured under 3 or more conditions, with Kendall's W and Wilcoxon pairs adjusted by Holm
// - survival rows (worm_id, condition, plate, day, dead) are read as survival: the plate is the cluster, not the unit; survival curves are
//   suggested; the log-rank test, median survival with its interval; the methods say the plates were pooled; Descriptives give medians;
//   a test on the times stays reachable under Other tests with its logged acknowledgment; the placed plot is the editor's Kaplan–Meier kind
// - the Event role can be set to none (each row a plain value again) and back
// - the Plot panel: error bars SD / SEM / 95% CI, the legend text says which (and is copied as shown), axis labels from column names with
//   units (body_length_um -> body length (µm)), a time course with its band and n per week, lines per unit or means only (kept when it follows)
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-effects.json'), 'utf8')), S = REF.sets;
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { two: 'made-up-fx-two.csv', four: 'made-up-fx-four.csv', paired: 'made-up-fx-paired.csv', fr: 'made-up-fx-friedman.csv', surv: 'made-up-fx-survival.csv', weekly: 'made-up-fx-weekly.csv' };
  const SRC = { two: 'fixture-effects-two-made-up.csv', four: 'fixture-effects-four-made-up.csv', paired: 'fixture-effects-paired-made-up.csv', fr: 'fixture-effects-friedman-made-up.csv', surv: 'fixture-effects-survival-made-up.csv', weekly: 'fixture-weekly-made-up.csv' };
  for (const k of Object.keys(SETS)) fs.copyFileSync(path.join(__dirname, SRC[k]), path.join(DATA, 'data', SETS[k]));
  // the workspace's own number format (the editor's dpNum: 4 significant digits) and p format
  const N = v => Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : String(+v.toPrecision(4));
  const P = p => p < 1e-4 ? 'p < 0.0001' : 'p = ' + (p >= 0.9995 ? '1.0' : p.toPrecision(2));
  page.setDefaultTimeout(10000);
  try { await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin }); } catch (e) { /* the copy step then reads the fallback */ }
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const test = async (v, sum) => { if (sum) { await q('input[name="dw-sum"][value="' + sum + '"]').check(); await settle(400); } await q('select[aria-label="Test"]').selectOption(v); await settle(300); await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]', { timeout: 8000 }); await settle(400); };
  const effRow = cmp => q('[data-effects] tr[data-cmp="' + cmp + '"] td').allTextContents();
  const testOpts = () => q('select[aria-label="Test"] option').evaluateAll(o => o.map(x => x.value).filter(Boolean));
  const lastTest = async () => (await A()).log.filter(e => e.kind === 'test').slice(-1)[0];
  try {
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.shapiroWilk === 'function', null, { timeout: 15000 });

    // ---------- two groups: the reading, Welch with its sizes, the checks, Mann–Whitney ----------
    await open(SETS.two);
    const read2 = await q('[data-pan="groups"] .dw-read-s').textContent();
    ok('lifespan_days is the value, not a time: "17 rows in 2 groups; each row counts as one independent unit."', read2 === '17 rows in 2 groups; each row counts as one independent unit.', read2);
    ok('…so the dots are suggested first (no time course offered)', (await q('[data-sug="best"] li').first().getAttribute('data-kind')) === 'dot' && !(await q('select[aria-label="Plot kind"] option[value="line"]').count()));
    await test('welch');
    const why = await q('[data-why-test]').textContent();
    ok('one plain line says what the chosen test compares, what it assumes and on how many units', why === 'Welch’s t test: compares the means of two independent groups; does not assume equal spreads. Here on 8 to 9 values per group.', why);
    const E2 = S['fixture-effects-two-made-up.csv'].tests.welch, w = await effRow('N2 vs daf-2');
    ok('Welch: t(df), the difference, its 95% CI and Hedges’ g as SciPy / NumPy give them (4 digits)', w.join('|') === ['N2 vs daf-2', 't(' + N(E2.df) + ') = ' + N(E2.stat), N(E2.diff) + ' (' + N(E2.ci[0]) + ' to ' + N(E2.ci[1]) + ')', N(E2.g)].join('|'), { w, want: [E2.df, E2.stat, E2.diff, E2.ci, E2.g] });
    const sh2 = S['fixture-effects-two-made-up.csv'].shapiro, nrm = await q('[data-check="normal"]').textContent(), spr = await q('[data-check="spread"]').textContent();
    ok('the normality check per group: Shapiro–Wilk W and p as scipy.stats.shapiro', nrm.includes('N2 W = ' + N(sh2[0].W) + ', ' + P(sh2[0].p)) && nrm.includes('daf-2 W = ' + N(sh2[1].W) + ', ' + P(sh2[1].p)), nrm);
    ok('the spread check: Brown–Forsythe as scipy.stats.levene(center="median")', spr.includes(P(S['fixture-effects-two-made-up.csv'].bf.p)) && /F\(1, 15\)/.test(spr), spr);
    const chk = await q('[data-checks]').textContent();
    ok('the checks say what they suggest and that they change nothing (the test stays Welch’s)', /This test does not assume equal spreads/.test(chk) && /never acted on: the test stays the one you chose/.test(chk) && (await q('select[aria-label="Test"]').inputValue()) === 'welch', chk);
    const lt = await lastTest();
    ok('the log keeps the difference, its interval, Hedges’ g and the checks with the p value', lt && lt.result.kept.rows[0].es && lt.result.kept.rows[0].es.name === 'Hedges’ g' && Math.abs(lt.result.kept.rows[0].es.v - E2.g) < 1e-9 && Math.abs(lt.result.kept.rows[0].ci[0] - E2.ci[0]) < 1e-9 && lt.result.kept.checks.normal.length === 2, lt && lt.result.kept);
    await test('mannwhitney');
    const mw = await effRow('N2 vs daf-2'), Em = S['fixture-effects-two-made-up.csv'].tests.mannwhitney;
    ok('Mann–Whitney: U and the rank-biserial r = 2U/(n1 n2) − 1 from SciPy’s U', mw[1] === 'U = ' + N(Em.U) && mw[mw.length - 1] === N(Em.r) && (await q('[data-effects] th').last().textContent()) === 'rank-biserial r', mw);
    // the plot: error bars, the legend text, the axis label from the column name
    await q('select[aria-label="Error bars"]').selectOption('sem'); await settle(400);
    const cap = await q('[data-caption]').textContent();
    ok('the legend text says what the error bars are (± SEM after choosing SEM) and n per group', /error bars: ± SEM \(standard error of the mean\)/.test(cap) && /n = 8–9 values per group/.test(cap), cap);
    await q('button[data-do="copy-caption"]').click(); await settle(400);
    const clip = await ev(() => navigator.clipboard.readText().catch(() => null));
    ok('Copy puts exactly that legend text on the clipboard', clip === cap, { clip, cap });
    await q('button[data-do="plot"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1);
    const pl = await ev(() => { const id = window.__sdtWorkspace.A().placed[0].element, o = fig.get().objects.find(x => x.id === id); return { err: o.err, ylabel: o.ylabel, xlabel: o.xlabel }; });
    ok('the placed plot keeps the chosen error bars (SEM) and its axis reads “lifespan (days)”', pl.err === 'sem' && pl.ylabel === 'lifespan (days)' && pl.xlabel === 'strain', pl);
    // excluded values drawn hollow in the placed plot, left out of its statistics and its n
    await q('tr[data-row="2"] button[data-do="exclude"]').click(); await page.keyboard.type('made-up: wrong plate'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[0].element); return o && !!o.exTable; }, null, { timeout: 8000 }).catch(() => {});
    const hol = await ev(() => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[0].element); if (!o) return null; const a = drawDplot(o), b = drawDplot(Object.assign({}, o, { exTable: '' })), R = dpStats(Object.assign({}, o, { test: 'welch' }));
      return { ex: o.exTable, lines: o.table.trim().split('\n').length, hollow: a.split('fill="none"').length - b.split('fill="none"').length, n: R && R.rows[0] && R.rows[0].n }; });
    ok('an excluded value stays in the placed plot, drawn hollow (one open circle more), and leaves its statistics (n = 8 / 8)', hol && hol.ex && hol.ex.trim().split('\n').length === 2 && hol.lines === 17 && hol.hollow === 1 && hol.n && hol.n.join() === '8,8', hol);
    ok('the legend text says so', /open circles: 1 excluded value, not in the statistics/.test(await q('[data-caption]').textContent()), await q('[data-caption]').textContent());
    await shot('fx-two');

    // ---------- four groups: ANOVA with η², Tukey's simultaneous intervals, the checks ----------
    await open(SETS.four);
    await test('anova');
    const E4 = S['fixture-effects-four-made-up.csv'], ov = await q('[data-overall]').textContent();
    ok('one-way ANOVA: F(3, 23), p and η² (from SciPy’s F)', ov.includes('F(3, 23) = ' + N(E4.anova.F) + ', ' + P(E4.anova.p) + ', η² = ' + N(E4.anova.eta2)), ov);
    const tk = E4.tukey.find(x => x.a === 1 && x.b === 2), tr = await effRow('drug-a vs drug-b');
    ok('Tukey: the difference and the simultaneous 95% CI of scipy.stats.tukey_hsd', tr[2] === N(tk.diff) + ' (' + N(tk.ci[0]) + ' to ' + N(tk.ci[1]) + ')' && (await q('[data-effects] th').allTextContents()).includes('difference A − B (95% CI, simultaneous)'), { tr, tk });
    ok('with several comparisons, why Holm is the default correction, in one line', /Holm’s method by default, because it holds the chance of even one false positive among all the comparisons at 5%/.test(await q('[data-pan="tests"]').textContent()));
    const sp4 = await q('[data-check="spread"]').textContent();
    ok('Brown–Forsythe over 4 groups, and what it means for one-way ANOVA', sp4.includes('F(3, 23) = ' + N(E4.bf.stat)) && /One-way ANOVA assumes equal spreads; Welch’s ANOVA does not/.test(await q('[data-checks]').textContent()), sp4);
    await q('select[aria-label="Plot kind"]').selectOption('dot'); await settle(300);
    ok('the axis label comes from the column name: body_length_um → “body length (µm)”', await ev(() => window.__sdtWorkspace.axisLabel('body_length_um')) === 'body length (µm)' && await ev(() => window.__sdtWorkspace.axisLabel('conc_uM')) === 'conc (µM)' && await ev(() => window.__sdtWorkspace.axisLabel('outcome_score')) === 'outcome score');
    await shot('fx-four');

    // ---------- mice before and after: paired t with d_z, Wilcoxon with the matched rank-biserial ----------
    await open(SETS.paired);
    ok('crossed units: the paired tests only', (await testOpts()).join() === 'paired,wilcoxon', await testOpts());
    await test('paired');
    const Ep = S['fixture-effects-paired-made-up.csv'], pr = await effRow('before vs after');
    ok('paired t: t(11), the mean difference with its 95% CI (scipy ttest_rel) and Cohen’s d_z', pr.join('|') === ['before vs after', 't(11) = ' + N(Ep.paired.stat), N(Ep.paired.diff) + ' (' + N(Ep.paired.ci[0]) + ' to ' + N(Ep.paired.ci[1]) + ')', N(Ep.paired.dz)].join('|'), { pr, Ep });
    ok('the normality check is of the differences', (await q('[data-check="normal"]').textContent()).includes('differences (before − after) W = ' + N(Ep.shapiroDiff.W)) && !(await q('[data-check="spread"]').count()));
    await test('wilcoxon');
    const wr = await effRow('before vs after');
    ok('Wilcoxon signed-rank: the matched-pairs rank-biserial r, and p as scipy.stats.wilcoxon (exact)', wr[wr.length - 1] === N(Ep.wilcoxon.r) && (await q('[data-res] tbody tr td').nth(2).textContent()) === P(Ep.wilcoxon.p).replace(/^p (= )?/, ''), wr);

    // ---------- 10 mice under 4 conditions: Friedman ----------
    await open(SETS.fr);
    const fo = await testOpts();
    // (round psych) the repeated-measures ANOVA is listed beside Friedman's test (second here: the reading finds these weights skewed, so ranks come first)
    ok('3 or more conditions on the same units: Friedman’s test first, the repeated-measures ANOVA beside it, then the paired tests for the pairs; no “not in SiliCoDraw yet” line', fo.join() === 'friedman,rmanova,paired,wilcoxon' && !(await q('[data-why="missing-test"]').count()), fo);
    await test('friedman');
    ok('Friedman’s line names the units measured in every condition', (await q('[data-why-test]').textContent()) === 'Friedman’s test + Wilcoxon for the pairs: compares 3 or more conditions measured on the same units, by ranks within each unit, then the Wilcoxon signed-rank test for the pairs. Here on 10 mice (those measured in every condition).', await q('[data-why-test]').textContent());
    const Ef = S['fixture-effects-friedman-made-up.csv'], fov = await q('[data-overall]').textContent();
    ok('Friedman: χ²(3), p and Kendall’s W as scipy.stats.friedmanchisquare', fov.includes('χ²(3) = ' + N(Ef.friedman.stat) + ', ' + P(Ef.friedman.p) + ', Kendall’s W = ' + N(Ef.friedman.W)), fov);
    const prs = await q('[data-res] tbody tr').evaluateAll(rs => rs.map(r => [...r.children].map(td => td.textContent)));
    const want = Ef.pairs.map(e => [Ef.groups[e.a] + ' vs ' + Ef.groups[e.b], '10 / 10', P(e.holm).replace(/^p (= )?/, '')]);
    ok('each pair with the Wilcoxon signed-rank test, Holm-adjusted p as SciPy’s p with Holm written out', prs.length === 6 && want.every((x, i) => prs[i][0] === x[0] && prs[i][1] === x[1] && prs[i][2] === x[2]), { prs, want });
    ok('the methods name what was done on how many units', /Values of the 10 mice measured under all 4 conditions were compared with Friedman’s test/.test(await q('.dw-res').textContent()));
    await shot('fx-friedman');

    // ---------- survival rows ----------
    await open(SETS.surv);
    const rs = await q('[data-pan="groups"] .dw-read-s').textContent();
    ok('read as survival: "72 survival times (day) in 2 groups (N2 36, drug 36), with dead as the event: 55 died, 17 censored …; the animals of 6 plates are pooled within each group."', rs === '72 survival times (day) in 2 groups (N2 36, drug 36), with dead as the event: 55 died, 17 censored (still alive or lost at their last time); the animals of 6 plates are pooled within each group.', rs);
    ok('the plate is not the unit (Unit: none), the event column is set', (await q('select[aria-label="Subject column"]').inputValue()) === '' && (await q('select[aria-label="Event column"]').inputValue()) === 'dead');
    ok('survival curves are suggested first; dot, box and bar under Other kinds with why', (await q('[data-sug="best"] li').first().getAttribute('data-kind')) === 'km' && /censored animals would be read as deaths/.test(await q('[data-other="kinds"]').textContent()));
    const ds = await q('[data-pan="desc"] [data-km] tbody tr').first().locator('td').allTextContents(), Es = S['fixture-effects-survival-made-up.csv'];
    ok('Descriptives give the Kaplan–Meier median and its 95% interval (scipy.stats.ecdf), never a mean of the times', ds.join('|') === ['N2', Es.km[0].n, Es.km[0].deaths, Es.km[0].censored, N(Es.km[0].median), N(Es.km[0].lo) + ' to ' + N(Es.km[0].hi)].join('|') && !/\bSD\b/.test(await q('[data-pan="desc"] thead').first().textContent()), ds);
    ok('Tests: the log-rank test is the one offered; tests on the times are under Other tests, labeled', (await testOpts()).join() === 'logrank' && /censored animals are read as deaths/.test(await q('[data-other="tests"] summary').textContent()));
    await test('logrank');
    const lr = await q('[data-res] tbody tr td').allTextContents(), stat = await effRow('N2 vs drug');
    ok('log-rank: χ²(1) and p as scipy.stats.logrank', lr[2] === P(Es.logrank.p).replace(/^p (= )?/, '') && stat[1] === 'χ²(1) = ' + N(Es.logrank.chi2), { lr, stat });
    const res = await q('.dw-res').textContent();
    ok('the methods say that the animals of 6 plates were pooled, and what that assumes', /The individuals of 6 plates were pooled within each group: the log-rank test counts each of them as independent, which assumes that the plates do not differ beyond chance/.test(res), res.slice(-900));
    ok('median survival per group beside the test', (await q('[data-pan="tests"] [data-km] tbody tr').count()) === 2);
    await q('button[data-do="plot"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1);
    const kp = await ev(() => { const id = window.__sdtWorkspace.A().placed[0].element, o = fig.get().objects.find(x => x.id === id); return { id, kind: o.kind, test: o.test, colX: o.colX, colY: o.colY, head: o.table.split('\n')[0], ylabel: o.ylabel }; });
    ok('the placed plot is the editor’s Kaplan–Meier kind with the log-rank test and the plate carried along', kp.kind === 'km' && kp.test === 'logrank' && kp.colX === 'day' && kp.head === 'day\tevent\tcondition\tplate', kp);
    const fc = await ev(id => fig.check([id]).filter(r => r.level === 'warn').map(r => r.msg), kp.id);
    ok('the plot in the figure raises no warning in the figure’s check', Array.isArray(fc) && !fc.length, fc);
    // (round wrap) the placement's log entries redraw the panel a moment later, and a redraw closes "Other tests" (a details box): on a busy machine
    // the click on its summary landed before that redraw, and the select inside was then hidden. Wait until the log is still (two looks in a row),
    // then open it; should a late redraw close it again, open it again (3 tries). What is chosen and checked below is unchanged.
    { let last = -1, same = 0; for (let i = 0; i < 40 && same < 2; i++) { await settle(250); const n = (await A()).log.length; same = n === last ? same + 1 : 0; last = n; } }
    for (let i = 0; i < 3; i++) { if (!(await q('[data-other="tests"]').evaluate(d => d.open))) await q('[data-other="tests"] summary').click(); await settle(150); if (await q('[data-other="tests"] select').isVisible()) break; }
    await q('[data-other="tests"] select').selectOption('welch'); await q('button[data-do="rows-anyway"]').click(); await page.waitForSelector('.dw [data-res]'); await settle(400);
    const ack = (await A()).log.filter(e => e.kind === 'ack').slice(-1)[0];
    ok('a test on the times: one click, logged with the acknowledgment “censoring ignored”, and said in the result', ack && ack.ack === 'censoring ignored' && /compares the survival times as plain numbers; 17 censored animals are read as deaths/.test(ack.body) && /censoring was ignored, so 17 censored animals were read as deaths/.test(await q('.dw-res').textContent()), ack);
    await shot('fx-survival');
    await q('select[aria-label="Event column"]').selectOption(''); await settle(500);
    const plain = await q('[data-pan="groups"] .dw-read-s').textContent();
    ok('Event “none”: the times are plain values again (no survival reading), and back', /^72 rows in 2 groups/.test(plain) && (await q('[data-sug="best"] li').first().getAttribute('data-kind')) !== 'km', plain);
    await q('select[aria-label="Event column"]').selectOption('dead'); await settle(500);
    ok('…Event “dead” again reads survival', /^72 survival times/.test(await q('[data-pan="groups"] .dw-read-s').textContent()));

    // ---------- the time course: band, n per week, lines per unit or means only ----------
    await open(SETS.weekly);
    ok('the time course is suggested first, its band a 95% CI by default, said in the legend text with n per week', (await q('select[aria-label="Plot kind"]').inputValue()) === 'line' && (await q('select[aria-label="Band"]').inputValue()) === 'ci95' && /band: 95% confidence interval of the mean \(t distribution\); faint lines: each participant; n = the number of participants at each week, under the axis/.test(await q('[data-caption]').textContent()), await q('[data-caption]').textContent());
    await q('select[aria-label="Lines"]').selectOption('means'); await settle(400);
    const capM = await q('[data-caption]').textContent();
    ok('Lines “means only”: no faint lines, said', !/faint lines/.test(capM), capM);
    await q('select[aria-label="Band"]').selectOption('sd'); await settle(300);
    await q('button[data-do="plot"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1);
    const lid = await ev(() => window.__sdtWorkspace.A().placed[0].element), lp = () => ev(id => { const o = fig.get().objects.find(x => x.id === id); return { kind: o.kind, colSubject: o.colSubject, err: o.err, rows: o.table.split('\n').length }; }, lid);
    const l1 = await lp();
    ok('the placed time course: means only, SD band', l1.kind === 'line' && l1.colSubject === '' && l1.err === 'sd', l1);
    await q('tr[data-row="3"] button[data-do="exclude"]').click(); await page.keyboard.type('made-up: lid open'); await page.keyboard.press('Enter');
    await page.waitForFunction(id => { const o = fig.get().objects.find(x => x.id === id); return o && o.table.split('\n').length === 1440; }, lid, { timeout: 8000 }).catch(() => {});
    const l2 = await lp();
    ok('it follows an exclusion (1,439 rows) and stays means only with its SD band', l2.rows === 1440 && l2.colSubject === '' && l2.err === 'sd', l2);
    await shot('fx-weekly');

    // ---------- wording ----------
    const rule = await q('[data-pan="rule"]').textContent();
    ok('the exclusion rules’ notes speak plainly (no “design’s note”, no internal names)', !/design’s|STATS/.test(rule), rule);
  } catch (e) { ok('the check ran to the end', false, String(e && e.stack || e).slice(0, 900)); await shot('fx-error').catch(() => {}); }
  return { pass: steps.every(s => s.pass), passed: steps.filter(s => s.pass).length, of: steps.length, failed: steps.filter(s => !s.pass), steps };
};
