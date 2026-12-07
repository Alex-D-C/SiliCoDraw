// The Data workspace's two-way ANOVA and ANCOVA (item 87, round 7; 2026-12-06). A step file for the checks' Playwright runner (shot.js), at the
// tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up: ref-lm.json holds them (written into
// data/ here) and what statsmodels computes on them (make-ref-lm.py). Real clicks.
// What each step proves:
// - two factors (genotype × treatment, unequal numbers per combination): the calm view offers two-way ANOVA first, never run by itself; Show the
//   result gives one plain sentence; the three F tests (type III) = statsmodels; the means per combination; the log names both factors and the type;
//   in All options the second factor and the type of sums of squares are settings (no correction), and type II = statsmodels
// - a baseline measured on every subject: ANCOVA offered first; the group and the covariate F tests, the adjusted means with their 95 % intervals
//   and the common slope = statsmodels; equal slopes said
// - two groups whose slopes differ: the equal-slopes test = statsmodels, and the result says the adjusted means should not be read alone
// - a plain table of two groups: nothing of this offered (Welch's t test first, as before)
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-lm.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { twoway: 'made-up-twoway.csv', ancova: 'made-up-ancova.csv', slopes: 'made-up-slopes.csv', plain: 'made-up-plain.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const res = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st), a = C.results && C.results.all; return { test: st.test, rows: a ? a.rows.map(r => ({ F: r.stat, p: r.p, df: r.df })) : null, lm: a && a.lm, warn: a ? a.warn : [] }; });
  const fits = async () => (await q('[data-calm="test"]').textContent().catch(() => '')) || '';
  const lastLog = async kind => { const L = (await ev(() => window.__sdtWorkspace.A().log)); return L.filter(e => !kind || e.kind === kind).pop(); };
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- two factors ----------
    await open(SETS.twoway);
    ok('two factors: the calm view offers two-way ANOVA first; nothing is run by itself', /^The test that fits: Two-way ANOVA: tests two factors at once/.test(await fits()) && !(await ev(() => window.__sdtWorkspace.A().log.some(e => e.kind === 'test'))), await fits());
    await q('[data-do="calm-run"]').click(); await settle(700);
    const p2 = (await q('[data-calm="plain"]').textContent().catch(() => '')) || '';
    ok('…one plain sentence: each factor and the interaction', /^Two-way ANOVA: genotype matters \(p [<=] [^)]+\); treatment matters \(p [<=] [^)]+\); the effect of genotype depends on treatment \(interaction, p = [^)]+\)\./.test(p2), p2);
    { const r = await res(), W3 = R.twoway.III;
      ok('…the second factor is treatment, type III sums of squares', r.test.by === 'treatment' && r.test.ss !== 'II', r.test);
      ok('…the three F tests (type III) = statsmodels', r.rows && r.rows.length === 3 && r.rows.every((x, i) => near(x.F, W3[i].F, 1e-9) && near(x.p, W3[i].p, 1e-8) && x.df[0] === W3[i].df && x.df[1] === R.twoway.resid.df), { got: r.rows, want: W3 });
      ok('…the means per combination = statsmodels’ data', r.lm && r.lm.cells.length === 6 && r.lm.cells.every((c, i) => c.a === R.twoway.cells[i].a && c.b === R.twoway.cells[i].b && c.n === R.twoway.cells[i].n && near(c.mean, R.twoway.cells[i].mean, 1e-12)), r.lm && r.lm.cells); }
    await q('[data-other="result"] summary').click(); await settle(300);
    ok('…shown: the F tests per term and the means per combination', (await q('[data-lm="cells"] tbody tr').count()) === 6 && (await q('[data-effects] tbody tr').count()) === 3, null);
    await q('[data-lm="cells"]').scrollIntoViewIfNeeded(); await shot('lm-twoway');
    { const e = await lastLog('test');
      ok('…the log names both factors and the type', !!e && /^Two-way ANOVA of genotype and treatment with their interaction, type III sums of squares; exclusions in force/.test(e.body), e && e.body); }
    await view('all'); await open(SETS.twoway);
    ok('All options: the second factor and the sums of squares are settings; no correction', (await q('select[aria-label="Second factor"]').count()) === 1 && (await q('select[aria-label="Sums of squares"]').count()) === 1 && (await q('select[aria-label="Correction"]').count()) === 0, null);
    await q('select[aria-label="Sums of squares"]').selectOption('II'); await settle(400); await q('[data-do="show"]').click(); await settle(700);
    { const r = await res(), W2 = R.twoway.II;
      ok('…type II = statsmodels', r.test.ss === 'II' && r.rows.every((x, i) => near(x.F, W2[i].F, 1e-9) && near(x.p, W2[i].p, 1e-8)), { got: r.rows, want: W2 }); }
    await view(null);

    // ---------- a covariate ----------
    await open(SETS.ancova);
    ok('a baseline on every subject: ANCOVA offered first', /^The test that fits: ANCOVA: compares the means of the groups adjusted for a covariate/.test(await fits()), await fits());
    await q('[data-do="calm-run"]').click(); await settle(700);
    const pa = (await q('[data-calm="plain"]').textContent().catch(() => '')) || '';
    ok('…one plain sentence with the adjusted means', /^Adjusted for baseline, the groups differ \(ANCOVA, p [<=] [^)]+\)\. Adjusted means: control [-\d.]+, treated [-\d.]+\.$/.test(pa), pa);
    { const r = await res(), w = R.ancova;
      ok('…the group and the covariate F tests = statsmodels', r.test.by === 'baseline' && near(r.rows[0].F, w.group.F, 1e-9) && near(r.rows[0].p, w.group.p, 1e-8) && near(r.rows[1].F, w.cov.F, 1e-9) && near(r.rows[1].p, w.cov.p, 1e-8) && r.rows[0].df[1] === w.resid.df, { got: r.rows, want: w });
      ok('…the adjusted means, their 95% intervals and the common slope = statsmodels', r.lm && near(r.lm.slope, w.slope, 1e-10) && near(r.lm.xMean, w.xMean, 1e-12) && r.lm.adj.every((a, i) => near(a.adj, w.adj[i].adj, 1e-10) && near(a.ci[0], w.adj[i].ci[0], 1e-9) && near(a.ci[1], w.adj[i].ci[1], 1e-9)), { got: r.lm && r.lm.adj, want: w.adj });
      ok('…equal slopes tested = statsmodels; no warning here', r.lm && near(r.lm.slopes.F, w.slopes.F, 1e-8) && near(r.lm.slopes.p, w.slopes.p, 1e-8) && !r.warn.some(x => /slopes/.test(x)), r.lm && r.lm.slopes); }
    await q('[data-other="result"] summary').click(); await settle(300);
    ok('…shown: the adjusted means and the slope', (await q('[data-lm="adjusted"] tbody tr').count()) === 2 && /^Common slope: /.test((await q('[data-lm="slope"]').textContent()) || ''), null);
    await q('[data-lm="adjusted"]').scrollIntoViewIfNeeded(); await shot('lm-ancova');

    // ---------- slopes that differ ----------
    await open(SETS.slopes);
    await q('[data-do="calm-run"]').click(); await settle(700);
    { const r = await res(), w = R.slopes, pl = (await q('[data-calm="plain"]').textContent().catch(() => '')) || '';
      ok('slopes that differ: the equal-slopes test = statsmodels, and both the result and the sentence say so', r.lm && near(r.lm.slopes.F, w.slopes.F, 1e-8) && near(r.lm.slopes.p, w.slopes.p, 1e-8) && r.warn.some(x => /^The slopes of outcome on baseline differ between the groups/.test(x)) && /But the slopes differ between the groups/.test(pl), { slopes: r.lm && r.lm.slopes, warn: r.warn, pl }); }

    // ---------- a plain table ----------
    await open(SETS.plain);
    ok('a plain table of two groups: nothing of this offered', /^The test that fits: Welch/.test(await fits()), await fits());
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 17, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
