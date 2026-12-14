// Survival analysis and ROC curves in the Data workspace (round survroc, 2026-12-09). A step file for the checks' Playwright runner (shot.js), at
// W=1366 H=768, on a fresh figures folder. The tables are made up: ref-survroc.json holds them (written into data/ here) and what SciPy, statsmodels
// and NumPy compute on them (make-ref-survroc.py). Real clicks where a person would click.
// What each step proves:
// - status written as words ("died" / "censored") beside time_months: read as survival (1 = died), said in the reading; the Kaplan–Meier medians and
//   intervals = scipy.stats.ecdf; the log-rank test = scipy.stats.logrank; the hazard ratio of treated against control with its Wald 95% interval and
//   p = statsmodels PHReg (Efron's ties), shown under the test and in the methods (Cox, Efron); logged with the result; Replay: the same
// - the placed Kaplan–Meier plot: the editor's km kind; its fig.stats gives the same hazard ratio; the editor's panel shows it; the number-at-risk
//   table under the plot sits under the x axis's ticks (each count at a tick's x)
// - (fudata) "HR (95% CI)" on the plot itself: off by default (nothing drawn); the Plot panel's Hazard ratio switch turns it on, the placed plot follows
//   (hrText) and draws "treated vs control: HR … (95% CI …–…)" = PHReg above the curves, inside the plot's box; the caption names it; off again: gone.
//   Three groups: one line per group against placebo = PHReg
// - enrollment_date and last_contact_date with died yes / no, three groups: the time is a computed column days(last_contact_date, enrollment_date)
//   (= Python's date subtraction), said in the reading; the log-rank test on 2 df = statsmodels survdiff; two hazard ratios against placebo = PHReg
// - censored yes / no: yes is censored, so the event is "no"; the deaths counted = the reference
// - a group without deaths: no hazard ratio, said
// - diagnosis with marker_a and marker_b: the classifier offered; Compare with marker_b: each AUC with DeLong's interval and Youden's threshold, the
//   difference with its interval and DeLong's paired test (= NumPy, every pair); logged; the placed ROC plot has both curves and the chance line;
//   the caption names the test
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-survroc.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  const N = v => Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : String(+v.toPrecision(4));   // the editor's dpNum
  const P = p => p < 1e-4 ? 'p < 0.0001' : 'p = ' + (p >= 0.9995 ? '1.0' : p.toPrecision(2));   // the editor's dpFmtP (the SVG's numbers are written to 0.1 px: positions are compared to 0.06)
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = {};
  for (const k of ['text', 'dates', 'censyes', 'nodeath', 'roc']) { SETS[k] = 'made-up-sr-' + k + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv); }
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const txt = async s => (await q(s).first().textContent().catch(() => '')) || '';
  const test = async v => { await q('select[aria-label="Test"]').selectOption(v); await settle(300); await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]', { timeout: 8000 }); await settle(500); };
  const lastLog = async kind => (await ev(() => window.__sdtWorkspace.A().log)).filter(e => !kind || e.kind === kind).pop();
  const placedN = () => ev(() => (window.__sdtWorkspace.A().placed || []).length);
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  const put = async sel => { const n0 = await placedN(); await q(sel).first().click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 8000 }).catch(() => {}); await settle(500); return n0; };
  const hrRows = () => q('[data-pan="tests"] [data-hr] tbody tr').evaluateAll(t => t.map(r => [...r.children].map(c => c.textContent)));
  const hrWant = E => E.cox.rows.map(h => [h.name, N(h.hr), N(h.lo) + ' to ' + N(h.hi), P(h.p)]);
  try {
    await ev(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.rocDelong2 === 'function', null, { timeout: 15000 });

    // ---------- status as words ----------
    const E1 = R.text;
    await open(SETS.text);
    { const rs = await txt('[data-pan="groups"] .dw-read-s'), d = E1.km.reduce((t, k) => t + k.deaths, 0), c = E1.km.reduce((t, k) => t + k.censored, 0);
      ok('status “died” / “censored” beside time_months: read as survival, the words said (1 = died, 0 = censored)', rs.startsWith('44 survival times (time_months) in 2 groups (control 22, treated 22), with status as the event: ' + d + ' died, ' + c + ' censored') && rs.includes('status holds “died” and “censored”: read as 1 = died (the event) and 0 = censored') && (await q('select[aria-label="Event column"]').inputValue()) === 'status', rs); }
    ok('…survival curves are suggested first', (await q('[data-sug="best"] li').first().getAttribute('data-kind')) === 'km');
    { const ds = await q('[data-pan="desc"] [data-km] tbody tr').evaluateAll(t => t.map(r => [...r.children].map(c => c.textContent).join('|')));
      ok('…Descriptives: n, deaths, censored, median survival and its 95% interval per group = scipy.stats.ecdf (log-log)', ds.slice(0, 2).join('/') === E1.km.map((k, i) => [E1.order[i], k.n, k.deaths, k.censored, N(k.median), N(k.lo) + ' to ' + N(k.hi)].join('|')).join('/'), ds); }
    await test('logrank');
    { const lr = await q('[data-res] tbody tr td').allTextContents();
      ok('…the log-rank test: p = scipy.stats.logrank', lr[2] === P(E1.logrank.p).replace(/^p (= )?/, ''), lr); }
    { const H = await hrRows();
      ok('…the hazard ratio of treated against control, its 95% interval and Wald p = statsmodels PHReg (Efron’s ties)', JSON.stringify(H.slice(0, 1)) === JSON.stringify(hrWant(E1)), { H, want: hrWant(E1) });
      const res = await txt('.dw-res');
      ok('…the methods name the Cox model, Efron’s method and the proportional-hazards assumption', /Hazard ratios against control: a Cox proportional hazards model with one indicator per other group \(Efron’s method for tied times\), with Wald 95% confidence intervals; a hazard ratio assumes that the hazards stay in the same proportion over time/.test(res), res.slice(-700)); }
    { const e = await lastLog('test'), h = e && e.result && e.result.kept && e.result.kept.hr;
      ok('…logged with the result: the hazard ratio and the likelihood-ratio test', !!h && h.ref === 'control' && near(h.rows[0].hr, E1.cox.rows[0].hr, 1e-9) && near(h.lr.stat, E1.cox.lr.stat, 1e-9), h); }
    await q('[data-pan="tests"]').scrollIntoViewIfNeeded(); await shot('survroc-text');
    await q('button[data-do="plot"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1);
    { const o = await placedObj(0), S = await ev(id => fig.stats(id), o.id);
      ok('the placed plot: the editor’s Kaplan–Meier kind; fig.stats gives the same hazard ratio and interval (Cox, Efron)', o.kind === 'km' && S.hazardRatios && S.hazardRatios.against === 'control' && S.hazardRatios.ties === 'Efron' && near(S.hazardRatios.groups[0].hr, E1.cox.rows[0].hr, 1e-9) && near(S.hazardRatios.groups[0].ci[1], E1.cox.rows[0].hi, 1e-9) && near(S.hazardRatios.lrTest.p, E1.cox.lr.p, 1e-8), { kind: o.kind, hr: S.hazardRatios });
      const A = await ev(id => { const o = fig.get().objects.find(x => x.id === id), L = dpLayout(o), svg = drawDplot(o), yB = L.H / 2;
        const ticks = [...svg.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="\1" y2="[-\d.]+"/g)].filter(m => Math.abs(+m[2] - yB) < 0.06).map(m => +m[1]);
        const texts = [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"[^>]*text-anchor="middle">(\d+)<\/text>/g)].map(m => ({ x: +m[1], y: +m[2], t: m[3] }));
        const rows = L.risk ? L.risk.rows.map(r => texts.filter(t => Math.abs(t.y - (yB + r.y)) < 0.06)) : [];
        return { ticks, rows: rows.map(r => r.map(t => t.x)), n: rows.map(r => r.map(t => +t.t)), ts: L.xr.ts, cnt: L.risk ? L.risk.rows.map(r => r.n) : null }; }, o.id);
      ok('…the number-at-risk table: a row per group, each count under an x-axis tick (the same x)', A.rows.length === 2 && A.rows.every(r => r.length === A.ticks.length && r.every((x, k) => Math.abs(x - A.ticks[k]) < 0.06)) && JSON.stringify(A.n) === JSON.stringify(A.cnt), A);
      await ev(id => fig.select([id]), o.id); await settle(500);
      const pan = await ev(() => { const t = document.querySelector('table.dphr'); return t ? [t.getAttribute('data-hr'), t.querySelector('caption').textContent, [...t.querySelectorAll('tbody td')].map(c => c.textContent)] : null; });
      ok('…the editor’s panel shows the hazard ratio table', !!pan && pan[0] === '1' && pan[1] === 'Hazard ratio against control (Cox, 95% CI)' && pan[2].join('|') === ['treated', N(E1.cox.rows[0].hr), N(E1.cox.rows[0].lo) + '–' + N(E1.cox.rows[0].hi), P(E1.cox.rows[0].p)].join('|'), pan);
      await ev(() => fig.select([]));
      // (fudata) HR (95% CI) on the plot: off by default, a switch in the Plot panel, the placed plot follows
      const hrOf = id => ev(id => { const o = fig.get().objects.find(x => x.id === id), L = dpLayout(o), svg = drawDplot(o), g = /<g data-dp-hr="(\d+)">([\s\S]*?)<\/g>/.exec(svg);
        const T = g ? [...g[2].matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"[^>]*>([^<]*)<\/text>/g)].map(m => ({ x: +m[1], y: +m[2], t: m[3].replace(/&amp;/g, '&') })) : []; return { on: o.hrText, n: g ? +g[1] : 0, T, top: -L.H / 2, insT: L.ins.t, W: L.W }; }, id);
      const want1 = 'treated vs control: HR ' + N(E1.cox.rows[0].hr) + ' (95% CI ' + N(E1.cox.rows[0].lo) + '–' + N(E1.cox.rows[0].hi) + ')';
      const h0 = await hrOf(o.id);
      ok('…“HR (95% CI)” on the plot is off by default: nothing drawn (fudata)', h0.on === false && h0.n === 0, h0);
      await q('select[aria-label="Hazard ratio on this plot"]').selectOption('on'); await settle(1200);
      const h1 = await hrOf(o.id), cap1 = await txt('[data-caption="1"]');
      ok('…switched on in the Plot panel: the placed plot follows and draws “' + want1 + '” (= statsmodels PHReg) above the curves, right-aligned, inside the plot’s box; the caption names it', h1.on === true && h1.n === 1 && h1.T.length === 1 && h1.T[0].t === want1 && h1.T[0].y < h1.top && h1.T[0].y > h1.top - h1.insT && Math.abs(h1.T[0].x - h1.W / 2) < 0.06 && /HR: the hazard ratio of each group against control \(a Cox model with Efron’s ties\) with its 95% confidence interval/.test(cap1), { h1, want1, cap1: cap1.slice(-200) });
      await q('select[aria-label="Hazard ratio on this plot"]').selectOption('off'); await settle(1200);
      const h2 = await hrOf(o.id); ok('…switched off: gone from the placed plot', h2.on === false && h2.n === 0, h2); }
    await ev(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });
    await open(SETS.text); await q('[data-do="replay"]').click(); await settle(900);
    { const rows = await q('[data-replay] tbody tr').evaluateAll(t => t.map(r => [r.dataset.status, r.children[1].textContent, r.textContent]));
      ok('…Replay of the log: the p values and the hazard ratio come out the same', rows.length >= 1 && rows.every(r => r[0] === 'same') && rows.some(r => /numbers equal/.test(r[2])), rows); }

    // ---------- two dates and died yes / no, three groups ----------
    const E2 = R.dates;
    await open(SETS.dates);
    { const rs = await txt('[data-pan="groups"] .dw-read-s'), I = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, CT = X.anaTable(T, st).T, c = CT.cols.find(x => x.name === st.value); return { value: st.value, event: st.roles && st.roles.event, cols: st.cols, num: c ? c.num : null }; });
      ok('enrollment_date and last_contact_date with died yes / no: the time is days, a computed column days(last_contact_date, enrollment_date) = Python’s date subtraction; said in the reading', I.value === 'days' && I.event === 'died' && I.cols && I.cols[0].formula === 'days(last_contact_date, enrollment_date)' && JSON.stringify(I.num) === JSON.stringify(E2.days) && rs.includes('died holds “yes” and “no”: read as 1 = yes (the event) and 0 = no') && rs.includes('the time to the event is days, the days from enrollment_date to last_contact_date (a computed column: days(last_contact_date, enrollment_date))'), { I, rs }); }
    await test('logrank');
    { const cap = await txt('[data-res] caption'), res = await txt('.dw-res'), want = 'χ²(2) = ' + N(E2.overall.chi2);
      const ov = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st); return C.results.kept.overall; });
      ok('…three groups: the log-rank test over all of them on 2 df = statsmodels survdiff', ov && ov.df === 2 && near(ov.stat, E2.overall.chi2, 1e-9) && near(ov.p, E2.overall.p, 1e-9), { ov, cap: cap.slice(0, 200), want, res: res.slice(0, 100) }); }
    { const H = await hrRows(); ok('…two hazard ratios against placebo with their intervals and p = statsmodels PHReg', JSON.stringify(H.slice(0, 2)) === JSON.stringify(hrWant(E2)) && /likelihood-ratio test of all groups: χ²\(2\) = /.test(await txt('[data-pan="tests"] [data-hr] p')), { H, want: hrWant(E2) }); }
    { const L = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st), o = Object.assign({ type: 'dplot', x: 0, y: 0 }, DEF.dplot, X.plotProps(st, C, 'km', '', { hr: true }, true)), g = /<g data-dp-hr="(\d+)">([\s\S]*?)<\/g>/.exec(drawDplot(o)); return g ? [...g[2].matchAll(/>([^<]*)<\/text>/g)].map(m => m[1]) : []; });
      const want = E2.cox.rows.map(h => h.name + ' vs placebo: HR ' + N(h.hr) + ' (95% CI ' + N(h.lo) + '–' + N(h.hi) + ')');
      ok('…with the hazard ratio on: one line per group against placebo above the curves = PHReg (fudata)', JSON.stringify(L) === JSON.stringify(want), { L, want }); }
    await q('[data-pan="tests"]').scrollIntoViewIfNeeded(); await shot('survroc-dates');

    // ---------- censored yes / no ----------
    const E3 = R.censyes;
    await open(SETS.censyes);
    { const rs = await txt('[data-pan="groups"] .dw-read-s'), d = E3.km.reduce((t, k) => t + k.deaths, 0);
      ok('censored yes / no: yes is censored, so “no” is the event; the deaths counted = the reference', rs.includes('with censored as the event: ' + d + ' died') && rs.includes('censored holds “no” and “yes”: read as 1 = no (the event) and 0 = yes'), rs); }
    await test('logrank');
    { const H = await hrRows(); ok('…the hazard ratio = PHReg', JSON.stringify(H.slice(0, 1)) === JSON.stringify(hrWant(E3)), { H, want: hrWant(E3) }); }

    // ---------- a group without deaths ----------
    await open(SETS.nodeath); await test('logrank');
    ok('a group without deaths: no hazard ratio, and why', /^Hazard ratio \(.*\): not computed, no deaths in drug, so a hazard ratio would be 0 or infinite\.$/.test(await txt('[data-pan="tests"] [data-hr="none"]')), await txt('[data-pan="tests"] [data-hr="none"]'));

    // ---------- two ROC curves ----------
    const E4 = R.roc;
    await open(SETS.roc);
    await q('[data-do="roc-on"]').click(); await settle(700);
    ok('diagnosis with marker_a and marker_b: the classifier, Compare with offered', (await q('select[aria-label="Second score column"] option').evaluateAll(o => o.map(x => x.value))).join() === ',marker_b' && (await q('select[aria-label="Score column"]').inputValue()) === 'marker_a', null);
    await q('select[aria-label="Second score column"]').selectOption('marker_b'); await settle(700);
    await q('[data-do="roc-show"]').click(); await settle(900);
    { const a2 = await txt('[data-roc="auc2"]'), cm = await txt('[data-roc="cmp"]'), ci = await txt('[data-roc="ci"]'), K = E4.cmp, B = E4.b;
      ok('…each AUC with DeLong’s interval and Youden’s threshold = NumPy (every pair)', ci.startsWith('95% confidence interval of the AUC: ' + N(E4.a.delong.lo) + ' to ' + N(E4.a.delong.hi)) && a2.startsWith('marker_b: AUC = ' + N(B.auc) + ' (95% CI ' + N(B.delong.lo) + ' to ' + N(B.delong.hi) + ', DeLong)') && a2.includes('Largest Youden’s J = ' + N(B.youden.J) + ' at ' + N(B.youden.t)), { ci, a2 });
      ok('…the two compared on the ' + K.n + ' rows with both: the difference, its 95% interval and DeLong’s paired test = NumPy', cm.startsWith('Compared on the ' + K.n + ' rows that have both scores (' + K.n1 + ' case, ' + K.n0 + ' control): AUC marker_a ' + N(K.auc1) + ', marker_b ' + N(K.auc2) + '; difference ' + N(K.diff) + ' (95% CI ' + N(K.lo) + ' to ' + N(K.hi) + '), DeLong’s test for two correlated AUCs z = ' + N(K.z) + ', ' + P(K.p) + '.') && /can differ from the one here/.test(cm), cm);
      const X = await ev(() => { const W = window.__sdtWorkspace, T = W.W().set.T, ro = W.rocOf(T, W.A().state); return W.rocStats(T, ro, null).cmp; });
      ok('…the numbers behind it = NumPy to 1e-9', ['auc1', 'auc2', 'diff', 'se', 'z', 'p', 'lo', 'hi', 'r'].every(k => near(X[k], K[k], 1e-9)), { X, K }); }
    { const e = await lastLog('roc'); ok('…logged with the comparison', !!e && e.body.includes('; compared with marker_b (AUC ' + N(E4.cmp.auc2) + ' on the ' + E4.cmp.n + ' rows with both): difference ' + N(E4.cmp.diff)) && e.result.kept.cmp && near(e.result.kept.cmp.p, E4.cmp.p, 1e-9), e && e.body); }
    await q('[data-relplot="roc"]').scrollIntoViewIfNeeded(); await shot('survroc-roc');
    { const i = await put('button[data-do="plot-roc"]'), o = await placedObj(i), G = o ? await ev(o => dpData(o).groups.map(g => g.name), o) : [], cap = await txt('[data-caption="roc"]');
      ok('the ROC plot placed: both curves (named with their AUC) and the chance line; the caption names DeLong’s test for two correlated AUCs', !!o && o.kind === 'trace' && G.length === 3 && G[0] === 'marker_a (AUC ' + N(E4.a.auc) + ')' && G[1] === 'marker_b (AUC ' + N(E4.b.auc) + ')' && G[2] === 'chance' && cap.includes('DeLong’s test for two correlated AUCs ' + P(E4.cmp.p)), { G, cap }); }
  } catch (e) { ok('the check ran to its end', false, e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')); }
  const passed = steps.filter(s => s.pass).length;
  return { pass: passed === steps.length, passed, of: steps.length, failed: steps.filter(s => !s.pass).map(s => s.name), steps };
};
