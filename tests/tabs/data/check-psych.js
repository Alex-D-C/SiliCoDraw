// Psychology and education designs in the Data workspace (round psych, 2026-12-09). A step file for the checks' Playwright runner (shot.js), at
// W=1366 H=768, on a fresh figures folder. The tables are made up: ref-psych.json holds them (written into data/ here) and what SciPy, statsmodels
// and NumPy compute on them (make-ref-psych.py). Real clicks where a person would click.
// What each step proves:
// - one column per condition (low_load, medium_load, high_load) with a participant column: read as the same participants in 3 conditions; the guided
//   view offers the repeated-measures ANOVA; its result: F, the Greenhouse–Geisser and Huynh–Feldt p, Mauchly's test, partial and generalized η²,
//   the paired t tests with Holm and d_z with its exact interval = statsmodels AnovaRM / SciPy; the paired plot placed with the means joined
//   (round wrap: the guided questions do not open by themselves on it, nor on rater columns, and the reading names participants, not subjects;
//   round fudata: the placed plot's n row and its caption say participants too)
// - participant, group, time, score (long): time within, group between (a mixed design, said in the reading); the mixed ANOVA first; its three
//   terms = the model comparison of make-ref-psych.py; the placed plot is the interaction plot (subjects colored by group, a mean line per group,
//   a key), its group means = the cell means of the reference
// - student, method, pre, mid, post (wide, unequal groups): the mixed ANOVA with type III terms = the reference; the methods say so
// - three rater columns: the ICC panel (ICC(2,1) first, ICC(3,1) beside it, all six forms) = the reference; the long layout gives the same
// - a scale with two subscales and a reversed item: the item analysis (alpha, alpha if deleted, corrected item–total r, split-half with
//   Spearman–Brown) = the reference
// - pre / post in two groups: the outcome note names the ANCOVA among the tests; the ANCOVA with pre as the covariate = statsmodels; the change
//   added as a computed column and compared by Welch's t test = SciPy
// - two independent groups: Welch's t test with Hedges' g and its exact interval = the reference
// - (round fudata) a figure placed by the program of before (fixture-old-psych, made by make-old-psych.js on that program): it opens unchanged,
//   its n row still "subjects", until the plot is changed in the workspace; then it takes "participants"
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot, PORT }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-psych.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  const F4 = v => String(+(+v).toPrecision(4));   // the workspace's fmt for numbers of ordinary size
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = {}, put0 = (k, csv) => { SETS[k] = 'made-up-ps-' + k + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), csv); };
  for (const k of ['rmwide', 'rmlong', 'mixedlong', 'mixedwide', 'scale', 'prepost', 'twogroups']) put0(k, R[k].csv);
  put0('ratings', R.ratings.csv); put0('ratingslong', R.ratings.csvLong);
  page.setDefaultTimeout(10000);
  const view = v => ev(v => { try { localStorage.setItem('fig.tab.workspace.view', v); } catch (e) { /* none */ } }, v);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(600); };
  const txt = async s => (await q(s).count()) ? ((await q(s).first().textContent()) || '') : '';
  const test = async v => { await q('select[aria-label="Test"]').selectOption(v); await settle(300); await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]', { timeout: 8000 }); await settle(500); };
  const calmRun = async () => { await q('button[data-do="calm-run"]').click(); await page.waitForSelector('.dw [data-res]', { timeout: 8000 }).catch(() => {}); await settle(600); };
  const now = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st), r = C.results && C.results.all; return { test: st.test, r: r && { overall: r.overall, rows: r.rows, rm: r.rm && { p: r.rm.p, gg: r.rm.gg, hf: r.rm.hf, pHF: r.rm.pHF, eta2p: r.rm.eta2p, eta2g: r.rm.eta2g, mauchly: r.rm.mauchly }, mx: r.mx && { gg: r.mx.gg, hf: r.mx.hf, balanced: r.mx.balanced, between: r.mx.between, within: r.mx.within, inter: r.mx.inter }, methods: r.methods, warn: r.warn } }; });
  const placedN = () => ev(() => (window.__sdtWorkspace.A().placed || []).length);
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  const place = async () => { const n0 = await placedN(); await q('button[data-do="plot"]').first().click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 8000 }).catch(() => {}); await settle(500); return placedObj(n0); };
  const mixedOk = (got, E, rel) => !!got && !!got.r && got.r.rows.length === 3 && near(got.r.rows[0].stat, E.between.F, rel) && near(got.r.rows[0].p, E.between.p, rel) && near(got.r.rows[1].stat, E.within.F, rel) && near(got.r.rows[1].p, E.within.pGG, rel) && near(got.r.rows[2].stat, E.inter.F, rel) && near(got.r.rows[2].p, E.inter.pGG, rel) &&
    near(got.r.rows[2].es.v, E.inter.eta2p, rel) && near(got.r.rows[2].eta2g, E.inter.eta2g, rel) && near(got.r.mx.gg, E.gg, rel) && near(got.r.mx.hf, E.hf, rel) && near(got.r.mx.inter.pHF, E.inter.pHF, rel);
  try {
    await view('calm');
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && window.__sdtWorkspace.PS && typeof window.__sdtWorkspace.raterOf === 'function', null, { timeout: 15000 });

    // ---------- one column per condition: the repeated-measures ANOVA ----------
    const E1 = R.rmwide.rm;
    await open(SETS.rmwide);
    { const rs = await txt('[data-pan="calm-read"]'), res = await txt('[data-pan="calm-result"]');
      ok('one column per condition with a participant column: the same participants in 3 conditions; the guided view offers the repeated-measures ANOVA', rs.includes('18 participants, each measured under 3 conditions (low_load, medium_load, high_load)') && res.includes('The test that fits: Repeated-measures ANOVA + paired t tests for the pairs') && res.includes('Greenhouse–Geisser'), { rs: rs.slice(0, 300), res: res.slice(0, 300) }); }
    {   // (round wrap) the guided questions do not open by themselves on this reading (it is SiliCoDraw's own and strict), and the words name the id column's units
      const auto = await q('[data-guide-auto]').count();
      ok('…the guided questions stay closed (the reading is not unsure), and the panel says participants, not subjects (round wrap)', auto === 0 && !/\bsubjects\b/.test(await txt('[data-pan="calm-read"]')), { auto }); }
    await calmRun();
    { const g = await now(), r = g.r, A = await q('table[data-rm="anova"] tbody tr').evaluateAll(t => t.map(x => [...x.children].map(c => c.textContent)));
      ok('…its result: F, the Greenhouse–Geisser p (the one used), the uncorrected and Huynh–Feldt p, ε = statsmodels AnovaRM and the eigenvalue route (1e-9)', g.test.test === 'rmanova' && r && r.overall.corrected === 'gg' && near(r.overall.stat, E1.F, 1e-9) && near(r.overall.p, E1.pGG, 1e-9) && near(r.rm.p, E1.p, 1e-9) && near(r.rm.gg, E1.gg, 1e-9) && near(r.rm.hf, E1.hf, 1e-9) && near(r.rm.pHF, E1.pHF, 1e-9), { g: g.test, o: r && r.overall });
      ok('…the table shows the three rows (none, Greenhouse–Geisser, Huynh–Feldt) with ε and F', A.length === 3 && A[0][0] === 'none (sphericity assumed)' && A[1][0] === 'Greenhouse–Geisser' && A[1][1] === F4(E1.gg) && A[2][1] === F4(E1.hf) && A[0][2] === 'F(2, 34) = ' + F4(E1.F), A);
      const sp = await txt('[data-rm="sphericity"]'), et = await txt('[data-rm="eta"]');
      ok('…Mauchly’s test (W, χ², p) said, and that sphericity does not hold here; partial and generalized η²', near(r.rm.mauchly.W, E1.mauchly.W, 1e-9) && near(r.rm.mauchly.p, E1.mauchly.p, 1e-8) && sp.includes('W = ' + F4(E1.mauchly.W) + ', χ²(2) = ' + F4(E1.mauchly.chi2)) && sp.includes('It does not hold: read the corrected p values') && near(r.rm.eta2p, E1.eta2p, 1e-9) && near(r.rm.eta2g, E1.eta2g, 1e-9) && et === 'Effect size of the conditions: partial η² = ' + F4(E1.eta2p) + ', generalized η² = ' + F4(E1.eta2g) + '.', { sp, et });
      const pr = E1.pairs.every(e => { const m = r.rows.find(x => x.a === e.a && x.b === e.b); return m && near(m.stat, e.t, 1e-9) && near(m.p, e.p, 1e-9) && near(m.padj, e.padj, 1e-9) && near(m.es.v, e.dz, 1e-9) && near(m.es.ci[0], e.dzCi[0], 1e-7) && near(m.es.ci[1], e.dzCi[1], 1e-7) && near(m.dav, e.dav, 1e-9); });
      const ci = await txt('[data-es-ci]');
      ok('…the paired t tests with Holm, d_z with its exact 95% interval and d_av = SciPy (noncentral t)', pr && ci.startsWith('95% confidence intervals of the effect sizes (exact, from the noncentral t distribution): low_load vs medium_load: Cohen’s d_z ' + F4(E1.pairs[0].dz) + ' (' + F4(E1.pairs[0].dzCi[0]) + ' to ' + F4(E1.pairs[0].dzCi[1]) + ')'), { ci: ci.slice(0, 300), rows: r.rows.map(x => [x.a, x.b, x.p, x.es]) });
      ok('…the methods name the Greenhouse–Geisser correction, Mauchly’s test and d_z', /one-way repeated-measures ANOVA with the Greenhouse–Geisser correction of the degrees of freedom \(ε = /.test(r.methods) && /Mauchly’s test W = /.test(r.methods) && /Cohen’s d_z/.test(r.methods), r.methods); }
    await q('[data-pan="calm-result"]').scrollIntoViewIfNeeded(); await shot('psych-rm');
    { const o = await place(), S = o ? await ev(o => { const L = dpLayout(o), s = drawDplot(o); return { pg: L.pg, mean: (s.match(/<path d="M[-\d.]+,[-\d.]+L[-\d.]+,[-\d.]+L[-\d.]+,[-\d.]+" fill="none" stroke="[^"]+" stroke-width="[\d.]+" stroke-linejoin="round"\/>/g) || []).length }; }, o) : null;
      ok('…the paired plot placed: a line per participant and the condition means joined (meanLine)', !!o && o.kind === 'paired' && o.meanLine === true && !o.colGroup && S && S.pg === null && S.mean === 1, { kind: o && o.kind, meanLine: o && o.meanLine, S }); }

    { const o = await placedObj(0), cap = await txt('[data-caption]');
      ok('…its n row and its caption take the id column’s word as the panel does: participants, not subjects (fudata)', !!o && o.nLabel === 'participants' && /each participant\b/.test(cap) && /n = 18 participants\b/.test(cap) && !/subject/.test(cap), { nl: o && o.nLabel, cap }); }

    // ---------- long, with a between group: the mixed ANOVA and the interaction plot ----------
    const E2 = R.mixedlong.mixed;
    await open(SETS.mixedlong);
    { const rs = await txt('[data-pan="calm-read"]'), res = await txt('[data-pan="calm-result"]');
      ok('participant, group, time, score: time within, group between, said in the reading; the mixed ANOVA offered first', rs.includes('20 participants, each measured under 3 conditions (pre, post, follow-up); 60 rows; group divides them (control 10, training 10): a mixed design, group between the participants and time within') && res.includes('The test that fits: Mixed ANOVA (between × within)'), { rs: rs.slice(0, 300), res: res.slice(0, 200) }); }
    await calmRun();
    { const g = await now(), M = await q('table[data-rm="mixed"] tbody tr').evaluateAll(t => t.map(x => [...x.children].map(c => c.textContent)));
      ok('…the three terms (between, within with Greenhouse–Geisser, interaction), partial and generalized η², ε = the model comparison of make-ref-psych.py (1e-9)', g.test.test === 'mixed' && g.test.by === 'group' && mixedOk(g, E2, 1e-9), g.r && g.r.rows.map(x => [x.group, x.stat, x.p]));
      ok('…the table: a row per term with F (df), p, the corrected p of the within terms and both η²', M.length === 3 && M[0][0] === 'group' && M[1][0] === 'time' && M[2][0] === 'group × time' && M[0][1] === 'F(1, 18) = ' + F4(E2.between.F) && M[2][5] === F4(E2.inter.eta2p) && M[2][6] === F4(E2.inter.eta2g), M); }
    { const o = await place(), S = o ? await ev(o => { const L = dpLayout(o), s = drawDplot(o); return { names: L.pg && L.pg.names, M: L.pg && L.pg.M.map(r => r.map(x => x.c)), key: ['control', 'training'].map(n => s.includes('>' + n + '</text>')), ins: L.ins.r }; }, o) : null;
      const cellsOk = S && S.M && S.M.every((r, j) => r.every((c, i) => near(c, E2.cells[j][i], 1e-9)));
      ok('…the placed plot is the interaction plot: group as its group column, a mean line per group whose points are the cell means of the reference, and a key at the right', !!o && o.kind === 'paired' && o.colGroup === 'group' && o.meanLine === true && S.names.join() === 'control,training' && cellsOk && S.key.every(Boolean) && S.ins > 0, { o: o && [o.kind, o.colGroup, o.meanLine], S, want: E2.cells });
      const cap = await txt('[data-pan="plot"] [data-caption]');
      ok('…its caption says the lines are colored by group and the thick lines are each group’s mean', /Thin lines join the values of each participant, colored by group; thick lines: each group’s mean/.test(cap) || /colored by group; thick lines: each group’s mean/.test(await txt('[data-pan="plot"]')), cap); }
    await q('[data-pan="plot"]').scrollIntoViewIfNeeded(); await shot('psych-mixed-plot');

    // ---------- wide, unequal groups: type III ----------
    const E3 = R.mixedwide.mixed;
    await open(SETS.mixedwide);
    { const rs = await txt('[data-pan="calm-read"]');
      ok('student, method, pre, mid, post: one column per time with method between (12 and 9 students)', /each measured under 3 conditions \(pre, mid, post\)/.test(rs) && /method divides them \(lecture 12, flipped 9\): a mixed design/.test(rs), rs.slice(0, 300)); }
    await calmRun();
    { const g = await now();
      ok('…the mixed ANOVA on unequal groups (type III) = the reference; the methods say type III', g.test.test === 'mixed' && mixedOk(g, E3, 1e-9) && g.r.mx.balanced === false && /type III sums of squares/.test(g.r.methods), g.r && { rows: g.r.rows.map(x => [x.stat, x.p]), m: g.r.methods.slice(0, 300) }); }
    await q('[data-pan="calm-result"]').scrollIntoViewIfNeeded(); await shot('psych-mixed-wide');

    // ---------- unit, condition, value (long), 4 conditions ----------
    await open(SETS.rmlong); await calmRun();
    { const g = await now(), E = R.rmlong.rm; ok('subject, sound, recall (long, 4 conditions): the repeated-measures ANOVA = the reference', g.test.test === 'rmanova' && near(g.r.overall.stat, E.F, 1e-9) && near(g.r.overall.p, E.pGG, 1e-9) && near(g.r.rm.gg, E.gg, 1e-9) && g.r.rows.length === 6, g.r && g.r.overall); }

    // ---------- raters: the ICC ----------
    const E4 = R.ratings.icc;
    for (const [k, word] of [['ratings', 'wide'], ['ratingslong', 'long']]) {
      await open(SETS[k]);
      const p = q('[data-pan="icc"] [data-icc="plain"]'), v = +(await p.getAttribute('data-icc2').catch(() => 'NaN')), t = await txt('[data-pan="icc"] [data-icc="plain"]'), rows = await q('[data-pan="icc"] [data-icc-form]').evaluateAll(t => t.map(r => [r.getAttribute('data-icc-form')].concat([...r.children].map(c => c.textContent))));
      ok('three raters (' + word + '): the ICC panel, ICC(2,1) first with its interval, ICC(3,1) beside it = the reference', near(v, E4.icc2.v, 1e-9) && t.includes('ICC(2,1) = ' + F4(E4.icc2.v) + ' (95% CI ' + F4(E4.icc2.ci[0]) + ' to ' + F4(E4.icc2.ci[1]) + '), good absolute agreement of single ratings; ICC(3,1) = ' + F4(E4.icc3.v)) && t.includes('the 15 videos'), t);
      ok('…all six Shrout–Fleiss forms in the table, each = the reference', rows.length === 6 && rows.every(r => r[3] === F4(E4[r[0]].v) && r[4] === F4(E4[r[0]].ci[0]) + ' to ' + F4(E4[r[0]].ci[1])), rows);
      if (k === 'ratings') ok('…the guided questions stay closed on rater columns (round wrap)', (await q('[data-guide-auto]').count()) === 0, await q('[data-guide-auto]').count());
      if (k === 'ratings') { await q('[data-pan="icc"] [data-icc="all"] summary').click(); await settle(300); await q('[data-pan="icc"]').scrollIntoViewIfNeeded(); await shot('psych-icc'); }
    }

    // ---------- a scale: the item analysis ----------
    await open(SETS.scale);
    { const sets = await q('[data-pan="scale"] [data-scale]').evaluateAll(t => t.map(p => [p.getAttribute('data-scale'), +p.getAttribute('data-alpha'), p.textContent]));
      const items = await q('[data-pan="scale"] [data-items="dep"] tbody tr').evaluateAll(t => t.map(r => [...r.children].map(c => c.textContent)));
      const E = R.scale;
      ok('a scale with subscales anx and dep: alpha, split-half and Spearman–Brown of each = the reference', sets.length === 2 && sets[0][0] === 'anx' && near(sets[0][1], E.anx.alpha, 1e-9) && near(sets[1][1], E.dep.alpha, 1e-9) && sets[0][2].includes('split-half (odd items against even items) r = ' + F4(E.anx.split.r) + ', Spearman–Brown ' + F4(E.anx.split.sb)) && sets[0][2].includes('Alpha would rise without anx1'), sets);
      ok('…the item table of dep: dep2_r flipped; corrected item–total r and alpha if deleted of each item = the reference', items.length === 4 && items[1][0] === 'dep2_r (flipped)' && items.every((r, j) => r[3] === F4(E.dep.itemRest[j]) && r[4] === F4(E.dep.ifDeleted[j])), items); }
    await q('[data-pan="scale"]').scrollIntoViewIfNeeded(); await shot('psych-scale');

    // ---------- pre / post in two groups (All options) ----------
    await view('all');
    const E5 = R.prepost;
    await open(SETS.prepost);
    { const n = await txt('[data-pan="groups"] [data-outcome-note="ancova"]');
      ok('pre / post in two groups: the outcome note names the ANCOVA among the tests and the change as the other way', n === 'Adjusting for the baseline is the ANCOVA among the tests (post by group, pre as the covariate); the change is the other way. With randomized groups the ANCOVA is usually the more precise of the two; the change is easier to read.', n); }
    await test('ancova');
    { const g = await now(), r = g.r;
      ok('…the ANCOVA (pre the covariate, chosen by itself): F, p and df of the group term = statsmodels (1e-9)', g.test.by === 'pre' && r.rows[0].group === 'group, adjusted for pre' && near(r.rows[0].stat, E5.ancova.F, 1e-9) && near(r.rows[0].p, E5.ancova.p, 1e-9) && String(r.rows[0].df) === String(E5.ancova.df), { by: g.test.by, row: r && r.rows[0] }); }
    await q('button[data-do="outcome-change"]').click(); await settle(900);
    { const st = await ev(() => window.__sdtWorkspace.A().state); await test('welch'); const g = await now(), r = g.r;
      ok('…the change added as a computed column (post − pre) and compared by Welch’s t test = SciPy', st.value === 'change' && (st.cols || []).some(c => c.name === 'change' && c.formula.replace(/\s+/g, '') === 'post-pre') && near(r.rows[0].stat, E5.change.t, 1e-9) && near(r.rows[0].p, E5.change.p, 1e-9), { value: st.value, cols: st.cols, row: r && r.rows[0] }); }

    // ---------- two groups: Hedges' g with its interval ----------
    await open(SETS.twogroups); await test('welch');
    { const g = await now(), m = g.r.rows[0], ci = await txt('[data-es-ci]'), E = R.twogroups;
      ok('two independent groups: Welch’s t test with Hedges’ g and its exact 95% interval = the reference; said under the effect sizes', m.es.name === 'Hedges’ g' && near(m.es.v, E.g, 1e-9) && near(m.es.ci[0], E.gCi[0], 1e-7) && near(m.es.ci[1], E.gCi[1], 1e-7) && ci.includes('Hedges’ g ' + F4(E.g) + ' (' + F4(E.gCi[0]) + ' to ' + F4(E.gCi[1]) + ')') && ci.includes('for Hedges’ g, the limits of d times its small-sample factor'), { es: m.es, ci }); }

    // ---------- (fudata) a figure placed by the program of before keeps its word until its plot is changed ----------
    { const FX = path.join(__dirname, 'fixture-old-psych'), OLD = 'old-psych.json', IX = path.join(DATA, 'assets', 'tabs__index.json');
      for (const f of fs.readdirSync(FX)) {
        if (f === OLD) fs.copyFileSync(path.join(FX, f), path.join(DATA, f));
        else if (f === 'tabs__links.json') { const L = require('../kept.js')(DATA).links(); let H = { v: 1, links: [] }; try { H = JSON.parse(fs.readFileSync(L, 'utf8')); } catch (e) { /* none yet */ } H.links = (H.links || []).concat(JSON.parse(fs.readFileSync(path.join(FX, f), 'utf8')).links); fs.mkdirSync(path.dirname(L), { recursive: true }); fs.writeFileSync(L, JSON.stringify(H)); }   // the record of placements, where the server keeps it (beside this check's own)
        else if (f === 'tabs__index.json') { let I = { v: 1, files: {}, trash: [] }; try { I = JSON.parse(fs.readFileSync(IX, 'utf8')); } catch (e) { /* none yet */ } Object.assign(I.files, JSON.parse(fs.readFileSync(path.join(FX, f), 'utf8')).files); fs.mkdirSync(path.dirname(IX), { recursive: true }); fs.writeFileSync(IX, JSON.stringify(I, null, 1)); }
        else fs.copyFileSync(path.join(FX, f), path.join(DATA, 'data', f));
      }
      const fig0 = JSON.parse(fs.readFileSync(path.join(FX, OLD), 'utf8')).objects.filter(o => o.type === 'dplot').map(o => JSON.stringify(o));
      const an0 = fs.readFileSync(path.join(FX, 'old-ps-rmwide-made-up.analysis.json'), 'utf8');
      const goOld = async () => {   // the figure, then the workspace on its data set (the workspace may open it by itself)
        await page.goto('http://localhost:' + PORT + '/?file=' + OLD + '&tabdev=1', { waitUntil: 'load' });
        await page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f, OLD, { timeout: 30000 }); await settle(900);
        await view('calm'); await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });
        { const N = 'old-ps-rmwide-made-up.csv'; await settle(800);
          if (!(await q('.dw[data-set="' + N + '"]').count())) { await ev(() => window.__sdtWorkspace.list()); await page.waitForSelector('.sdt[data-tab="workspace"] [data-n="' + N + '"] button[data-do="open"]', { timeout: 20000 }); await open(N); }
          await settle(1200); }
      };
      await goOld();
      const now0 = await ev(() => fig.get().objects.filter(o => o.type === 'dplot').map(o => JSON.stringify(o))), DEFS = await ev(() => DEF.dplot);
      // the same as before: each field the old figure holds unchanged, a field it lacks (added since, e.g. hrText) at the editor's default as for any figure of before
      const same = (a, b) => { try { const A = JSON.parse(a), B = JSON.parse(b); return Object.keys(A).every(k => JSON.stringify(A[k]) === JSON.stringify(B[k])) && Object.keys(B).every(k => k in A || JSON.stringify(B[k]) === JSON.stringify(DEFS[k])); } catch (e) { return false; } };
      await ev(() => fig.home(false)); await settle(1500);
      const disk = JSON.parse(fs.readFileSync(path.join(DATA, OLD), 'utf8')).objects.filter(o => o.type === 'dplot').map(o => JSON.stringify(o));
      const an1 = fs.readFileSync(path.join(DATA, 'data', 'old-ps-rmwide-made-up.analysis.json'), 'utf8'), pl1 = (JSON.parse(an1).placed || [])[0] || {}, pl0 = JSON.parse(an0).placed[0];
      // its record of the placement: as it was (the workspace's own bookkeeping "gone" aside), not marked as taking the new word
      const recSame = Object.keys(pl0).every(k => JSON.stringify(pl0[k]) === JSON.stringify(pl1[k])) && Object.keys(pl1).every(k => k in pl0 || k === 'gone') && !('uw' in pl1);
      ok('a figure placed by the program of before (n = “18 subjects”): opening it and its data set in the workspace changes nothing in it, on screen or on disk, nor in its record of the placement: its n row still says subjects (fudata)', fig0.length === 1 && now0.length === 1 && same(fig0[0], now0[0]) && same(fig0[0], disk[0]) && JSON.parse(now0[0]).nLabel === 'subjects' && recSame, { same: [same(fig0[0], now0[0]), same(fig0[0], disk[0]), recSame], nl: now0[0] && JSON.parse(now0[0]).nLabel, dObj: (() => { try { const a = JSON.parse(fig0[0]), b = JSON.parse(now0[0]); return Object.keys(Object.assign({}, a, b)).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => [k, String(a[k]).slice(0, 60), String(b[k]).slice(0, 60)]); } catch (e) { return String(e); } })(), dAn: (() => { try { const a = JSON.parse(an0), b = JSON.parse(an1); return Object.keys(Object.assign({}, a, b)).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => [k, JSON.stringify(a[k]).slice(0, 300), JSON.stringify(b[k]).slice(0, 300)]); } catch (e) { return String(e); } })() });
      await goOld();   // (fig.home left the figure) open it again, then change the plot in All options…
      await q('button[data-do="view-all"]').first().click(); await settle(900);   // the Plot panel with its labels: All options…
      await q('[data-other="labels"] > summary').first().click(); await settle(300);
      await q('[data-lab="ylabel"]').first().fill('reaction time (ms, made up)'); await q('[data-lab="ylabel"]').first().dispatchEvent('change'); await settle(1200);
      const o1 = await ev(() => fig.get().objects.find(o => o.type === 'dplot' && o.dataSet === 'old-ps-rmwide-made-up.csv') || null), lab = 'its y axis label';
      ok('…once the user changes that plot in the workspace (' + lab + '), it takes the change and the id column’s word: n = participants (fudata)', !!o1 && o1.ylabel === 'reaction time (ms, made up)' && o1.nLabel === 'participants', { y: o1 && o1.ylabel, nl: o1 && o1.nLabel }); }
  } catch (e) { ok('the check ran to its end', false, e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')); }
  const passed = steps.filter(s => s.pass).length;
  return { pass: passed === steps.length, passed, of: steps.length, failed: steps.filter(s => !s.pass).map(s => s.name), steps };
};
