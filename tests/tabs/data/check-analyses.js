// The Data workspace's one-sample tests and dose-response curve (item 87, round 4; 2026-12-05). A step file for the checks' Playwright runner (shot.js),
// at the tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up: ref-analyses.json holds them (as
// CSV text, written into data/ here) and what SciPy computes on them (make-ref-analyses.py). Real clicks.
// What each step proves:
// - one column of numbers opens in the calm view with the one-sample t test named; nothing runs until the value to compare with is set; a column named
//   as a fold change offers 1, says why, and fills nothing by itself; the result in plain words; t, df, p, the CI and Cohen's d = SciPy; the log says
//   the value
// - the one-sample Wilcoxon test under All options: its exact p = SciPy
// - three groups against 1: the one-sample test is offered after the comparisons; each group's p and Holm's adjusted p = SciPy
// - a dose series (named as a dose, 8 doses over 3.5 decades, 3 controls at 0): offered as a dose-response (never applied by itself), not claimed as a
//   calibration; the fitted curve's EC50 with its 95 % CI, the Hill slope, bottom, top and R² = curve_fit; the controls at 0 said; the log entry; the
//   editor's plot kind "dose" draws the curve, the dashed EC50 and every point
// - a falling response reached through the questions: an IC50, a negative Hill slope = curve_fit
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-analyses.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  const num = v => ev(x => dpNum(x), v), pf = v => ev(x => dpFmtP(x), v);
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { fold: 'made-up-fold.csv', folds3: 'made-up-folds3.csv', dose: 'made-up-dose.csv', inhib: 'made-up-inhib.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const pans = () => q('.dw-pan[data-pan]').evaluateAll(L => L.map(p => p.dataset.pan));
  const res = () => ev(() => { const X = window.__sdtWorkspace, C = X.compute(X.W().set.T, X.A().state); return C.results && C.results.all ? C.results.all.rows.map(r => ({ group: r.group, stat: r.stat, df: r.df, p: r.p, padj: r.padj, ci: r.ci, diff: r.diff, es: r.es && r.es.v })) : null; });
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const fitOf = (csv, x, y) => ev(([csv, x, y]) => { const o = Object.assign({}, DEF.dplot, { type: 'dplot', id: 'chk-dose', kind: 'dose', table: csv.trim().split('\n').map(l => l.split(',').join('\t')).join('\n'), colX: x, colY: y }), D = dpData(o), svg = drawDplot(o);
    const F = D.fit; return { F: { ec50: F.ec50, logEC50: F.logEC50, hill: F.hill, bottom: F.bottom, top: F.top, r2: F.r2, ss: F.ss, ci: F.ci && F.ci.ec50 }, zero: D.zero, curve: /data-dose-curve="1"/.test(svg), ec: (svg.match(/data-dose-ec50="(\w+)"/) || [])[1], pts: +(svg.match(/data-dose-points="(\d+)"/) || [])[1] }; }, [csv, x, y]);
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- one column against a value, in the calm view ----------
    await open(SETS.fold);
    const F = R.fold.t;
    ok('one column opens in the calm view with the one-sample t test named and why', (await pans()).join() === 'calm-data,calm-read,plot,calm-result' && /^The test that fits: One-sample t test: tests whether the mean differs from a stated value; assumes roughly normal values\. Here on 8 values\.$/.test(await q('[data-calm="test"]').textContent()), await pans());
    ok('…nothing runs before the value to compare with is set: Show the result is disabled, the box is empty', await q('[data-do="calm-run"]').isDisabled() && (await q('input[data-do="mu"]').inputValue()) === '');
    ok('…fold_change offers 1, says why, and fills nothing by itself', (await q('[data-do="mu-hint"]').textContent()) === 'Use 1' && /fold_change looks like a ratio or fold change: 1 means no change\./.test(await q('[data-mu]').textContent()));
    await q('[data-do="mu-hint"]').click(); await settle(500);
    ok('…Use 1 sets it (a setup step) and enables Show the result', (await q('input[data-do="mu"]').inputValue()) === '1' && !(await q('[data-do="calm-run"]').isDisabled()) && (await A()).state.test.mu === 1);
    await q('[data-do="calm-run"]').click(); await settle(700);
    const pl = await q('[data-calm="plain"]').textContent().catch(() => '');
    ok('the result in plain words: no clear difference from 1, the test and p, the mean and n', pl === 'No clear difference between the mean and 1 (one-sample t test, ' + await pf(F.p) + '). Mean: ' + await num(F.mean) + ' (n = 8).', pl);
    { const r = (await res())[0];
      ok('t, df, p, the 95% CI of the mean − 1 and Cohen’s d = scipy.stats.ttest_1samp', r && near(r.stat, F.t, 1e-10) && r.df === F.df && near(r.p, F.p, 1e-9) && near(r.ci[0], F.diffCi[0], 1e-10) && near(r.ci[1], F.diffCi[1], 1e-10) && near(r.es, F.d, 1e-10), [r, F]); }
    { const L = (await A()).log.filter(e => e.kind === 'test');
      ok('one test entry in the log, naming the value', L.length === 1 && /^One-sample t test, against the value 1; exclusions in force/.test(L[0].body), L.map(e => e.body)); }
    await q('[data-pan="calm-result"] details[data-other="result"] summary').click(); await settle(300);
    const et = await q('[data-pan="calm-result"] table[data-effects]').innerText().catch(() => '');
    ok('…under the fold: the statistic, mean − 1 with its CI, and Cohen’s d', et.includes('mean − 1 (95% CI)') && et.includes('t(7) = ' + await num(F.t)) && et.includes(await num(F.diffCi[0]) + ' to ' + await num(F.diffCi[1])) && et.includes(await num(F.d)), et);
    await shot('analyses-fold');

    // ---------- the Wilcoxon test under All options ----------
    await q('.dw-bar [data-do="view"]').click(); await settle(500);
    await q('select[aria-label="Test"]').selectOption('onewilcoxon'); await settle(400);
    ok('All options: the one-sample Wilcoxon test keeps the value', (await q('[data-pan="tests"] input[data-do="mu"]').inputValue()) === '1' && (await q('[data-why-test="onewilcoxon"]').count()) === 1);
    await q('[data-pan="tests"] [data-do="show"]').click(); await settle(700);
    { const r = (await res())[0]; ok('…its exact p = scipy.stats.wilcoxon', r && near(r.p, R.fold.wilcoxon.p, 1e-9), [r, R.fold.wilcoxon]); }

    // ---------- three groups against 1 ----------
    await open(SETS.folds3);
    const opts = await q('select[aria-label="Test"] option').evaluateAll(L => L.map(o => o.value));
    ok('three groups: the one-sample tests are offered after the comparisons', opts.indexOf('onesample') > opts.indexOf('welchanova') && opts.indexOf('welchanova') > 0 && opts.includes('onewilcoxon'), opts);
    await q('select[aria-label="Test"]').selectOption('onesample'); await settle(400);
    ok('…no Comparisons choice for it; the value box is empty and the column name offers 1', (await q('select[aria-label="Comparisons"]').count()) === 0 && (await q('[data-pan="tests"] input[data-do="mu"]').inputValue()) === '' && (await q('[data-pan="tests"] [data-do="mu-hint"]').count()) === 1);
    await q('[data-pan="tests"] input[data-do="mu"]').fill('1'); await q('[data-pan="tests"] input[data-do="mu"]').press('Tab'); await settle(400);
    await q('[data-pan="tests"] [data-do="show"]').click(); await settle(700);
    { const rs = await res(), E = R.folds3.res, G = R.folds3.groups;
      ok('…each group against 1: t, p and Holm’s adjusted p = SciPy', rs && rs.length === 3 && G.every((g, i) => rs[i].group === g + ' against 1' && near(rs[i].stat, E[g].t, 1e-10) && near(rs[i].p, E[g].p, 1e-9) && near(rs[i].padj, E[g].padj, 1e-9)), [rs, E]); }
    await view('calm'); await q('.dw-bar [data-do="view"]').count();

    // ---------- a dose series ----------
    await open(SETS.dose);
    const P0 = await pans(), ask = await q('[data-ask]').evaluateAll(L => L.map(e => e.dataset.ask + ': ' + e.textContent));
    ok('a dose series opens as two measurements, with the dose-response offered (not applied) and the calibration not claimed', P0.join() === 'calm-data,calm-read,plot,xy' && ask.some(a => /^dose: This looks like a dose–response: dose_uM holds 8 doses from 0\.01 to 30\./.test(a)) && ask.some(a => /^cal-quiet: /.test(a)) && !(await A()).state.dr, [P0, ask]);
    await q('[data-do="dose-on"]').click(); await settle(600);
    ok('Fit a dose–response curve: the Dose–response panel takes the result’s place; the reading says what is plotted', (await pans()).join() === 'calm-data,calm-read,plot,dose' && /^Dose–response curve: response \(response\) against dose_uM \(dose, on a log axis\); 27 rows, every row a point \(replicates included\), 8 doses above 0\.$/.test(await q('[data-dose-read]').textContent()), await pans());
    await q('[data-do="dose-show"]').click(); await settle(800);
    const D = R.dose.fit, tab = await q('table[data-dose-res]').innerText().catch(() => '');
    ok('Show results: EC50 with its 95% CI, the Hill slope, bottom, top and R² as curve_fit gives them (4 digits)', tab.includes('EC50 (95% CI)\t' + await num(D.ec50) + ' (' + await num(D.ec50ci[0]) + ' to ' + await num(D.ec50ci[1]) + ')') && tab.includes('Hill slope (95% CI)\t' + await num(D.hill) + ' (' + await num(D.hillci[0]) + ' to ' + await num(D.hillci[1]) + ')') &&
      tab.includes('Bottom (95% CI)\t' + await num(D.bottom)) && tab.includes('Top (95% CI)\t' + await num(D.top)) && tab.includes('R²\t' + await num(D.r2)) && tab.includes('n\t24 rows'), tab);
    ok('…the 3 controls at dose 0 are said (left out of the curve, and how to use them)', /^3 rows at dose 0 \(controls\) cannot be placed on a log axis: left out of the curve\. To use them as the bottom or the top, normalize the responses to them first/.test(await q('[data-warn="dose-zero"]').textContent().catch(() => '')));
    { const L = (await A()).log.filter(e => e.kind === 'dose');
      ok('…one dose entry in the log with the EC50 and its interval', L.length === 1 && L[0].body.includes('EC50 = ' + await num(D.ec50) + ' (95% CI ' + await num(D.ec50ci[0]) + ' to ' + await num(D.ec50ci[1]) + ')') && L[0].body.includes('(3 rows at dose 0 left out)'), L.map(e => e.body)); }
    { const G = await fitOf(R.dose.csv, 'dose_uM', 'response');
      ok('the editor’s plot kind dose: the same fit (curve_fit to 1e-6), the curve, the dashed EC50 and the 24 points; the controls not drawn', near(G.F.ec50, D.ec50, 1e-6) && near(G.F.hill, D.hill, 1e-6) && near(G.F.bottom, D.bottom, 1e-6) && near(G.F.top, D.top, 1e-6) && near(G.F.ss, D.ss, 1e-9) && near(G.F.ci[0], D.ec50ci[0], 1e-5) && G.curve && G.ec === 'EC50' && G.pts === 24 && G.zero === 3, [G, D]); }
    ok('…the plot panel offers it for the figure', (await q('[data-pan="dose"] [data-do="plot-dose"]').count()) === 1);
    await q('[data-pan="dose"]').scrollIntoViewIfNeeded(); await shot('analyses-dose');
    ok('the reading in force is a dose-response', (await ev(() => { const X = window.__sdtWorkspace; return X.gdKindOf(X.W().set.T, X.A().state); })) === 'dose');

    // ---------- a falling response, through the questions ----------
    await open(SETS.inhib);
    await q('[data-pan="calm-read"] [data-do="guide"]').click(); await settle(400);
    for (let i = 0; i < 5; i++) {
      if (await q('[data-pan="guide"] [data-do="guide-take"]').count()) break;
      const o = await q('[data-pan="guide"] [data-guide-opt]').evaluateAll(L => L.map(b => b.dataset.guideOpt)), pick = ['relate', 'dose'].find(v => o.includes(v));
      if (!pick) break; await q('[data-pan="guide"] [data-guide-opt="' + pick + '"]').click(); await settle(400);
    }
    ok('the questions lead to a dose–response curve', (await q('[data-guide-done]').getAttribute('data-guide-done').catch(() => '')) === 'dose', await q('[data-pan="guide"]').innerText().catch(() => ''));
    await q('[data-pan="guide"] [data-do="guide-take"]').click(); await settle(600);
    await q('[data-do="dose-show"]').click(); await settle(800);
    const I = R.inhib.fit, t2 = await q('table[data-dose-res]').innerText().catch(() => '');
    ok('…a falling response: an IC50 and a negative Hill slope, as curve_fit gives them', t2.includes('IC50 (95% CI)\t' + await num(I.ec50) + ' (' + await num(I.ec50ci[0]) + ' to ' + await num(I.ec50ci[1]) + ')') && t2.includes('Hill slope (95% CI)\t' + await num(I.hill)) && I.hill < 0, t2);
    await view(null);
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 20, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
