// The audit of the Data tab's statistics at the edges (statsaudit, 2026-12-09). A step file for the checks' Playwright runner (shot.js), at the
// tester's screen size (W=1366 H=768), on a fresh figures folder: it writes its own made-up data sets into data/ first. All data is made up.
// Every expected number comes from ref-statsaudit.json (SciPy 1.18.1 / statsmodels 0.15.0 / exact rational arithmetic, made by
// make-ref-statsaudit.py, whose docstring names each route). What each step proves:
// - the editor's STATS and the workspace's own statistics give the reference numbers at the edges: n = 2, ties, blanks, unequal sizes, numbers
//   near 1e-12 and near 1e12, a constant group, zero cells, a study whose interval has width 0, perfect lines, curves with 1 df left
// - on data where a test is not defined (no spread, all values equal, every difference 0, a column that never varies) the result gives the
//   reason and no p, never a bare NaN or a p of 0 from a division by 0 (R's rule "data are essentially constant" for the t and F tests)
// - a data plot on such data says why in its statistics and its copied results and draws no bracket with a p; the workspace says it in the
//   p cell, the overall line and its warnings (Welch, one-way ANOVA, Friedman's test, two measurements, the pooled estimate)
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-statsaudit.json'), 'utf8'));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { flat: 'made-up-sa-flat.csv', same: 'made-up-sa-same.csv', friedman: 'made-up-sa-friedman.csv', xyflat: 'made-up-sa-xyflat.csv', forest: 'made-up-sa-forest.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), REF.ui[k]);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const test = async v => { await q('select[aria-label="Test"]').selectOption(v); await settle(300); await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]', { timeout: 8000 }); await settle(400); };
  const txt = async s => (await q(s).count()) ? (await q(s).first().textContent()) : '';
  try {
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.metaOf === 'function', null, { timeout: 15000 });

    // ---------- the numbers at the edges, against the reference ----------
    const res = await ev(R => {
      const W = window.__sdtWorkspace, nanify = a => Array.isArray(a) ? a.map(nanify) : a === null ? NaN : a;
      const num = v => v === 'nan' ? NaN : v === 'inf' ? Infinity : v === '-inf' ? -Infinity : v;
      const call = c => {
        const [lib, fn] = c.fn.split('.'), args = nanify(c.args);
        if (lib === 'STATS') {
          const g = STATS[fn](...args);
          if (fn === 'adjust' || fn === 'poissonCi') return { all: g };
          if (fn === 'kmCurve') return { s: g.map(r => r.s), t: g.map(r => r.t), median: STATS.kmMedian(g).median };
          return g;
        }
        if (fn === 'hedgesG') return { value: W.hedgesG(...args) };
        if (fn === 'metaOf') { const T = W.tableOf(dtParse(args[0])), fo = W.forestOf(T), M = fo && W.metaOf(T, fo); return M ? Object.assign({}, M, { fixed: M.fixed, random: M.random, ratio: fo.ratio }) : null; }
        if (fn === 'cronbach') { const T = W.tableOf(dtParse(args[0])); return W.cronbach(T, args[1], null); }
        return W[fn](...args);
      };
      const cmp = (path, w, v, tol, bad) => {
        if (w === null || w === undefined) return;
        if (w === 'absent') { if (v != null) bad.push(path + ': should be absent, got ' + JSON.stringify(v)); return; }
        if (Array.isArray(w)) { if (!Array.isArray(v) || v.length < w.length) { bad.push(path + ': no list'); return; } w.forEach((x, i) => cmp(path + '[' + i + ']', x, v[i], tol, bad)); return; }
        if (typeof w === 'object') { if (v == null) { bad.push(path + ': missing'); return; } for (const k of Object.keys(w)) cmp(path + '.' + k, w[k], v[k], tol, bad); return; }
        if (typeof w === 'string' && !/^(nan|-?inf)$/.test(w)) { if (v !== w) bad.push(path + ': ' + v + ' (want ' + w + ')'); return; }
        const x = num(w);
        const good = Number.isNaN(x) ? !Number.isFinite(v) : !Number.isFinite(x) ? v === x : Math.abs(v - x) <= tol * Math.abs(x) + 1e-300 + (Math.abs(x) < 1e-12 ? 1e-15 : 0);
        if (!good) bad.push(path + ': ' + v + ' (want ' + x + ')');
      };
      const out = { failed: [], groups: {} };
      for (const c of R.cases) {
        let g, bad = []; try { g = call(c); } catch (e) { bad.push('threw ' + e.message); }
        if (!bad.length) cmp('', c.want, g, c.tol, bad);
        const grp = c.fn; out.groups[grp] = out.groups[grp] || [0, 0]; out.groups[grp][1]++; if (!bad.length) out.groups[grp][0]++; else out.failed.push(c.id + ' ' + bad.slice(0, 3).join('; '));
      }
      out.undef = R.undefined.map(c => {
        let g; try { g = STATS[c.fn.split('.')[1]](...nanify(c.args)); } catch (e) { return { id: c.id, ok: false, got: 'threw ' + e.message }; }
        const parts = g.pairs ? g.pairs : [g], good = parts.every(r => !Number.isFinite(r.p) && typeof r.why === 'string' && r.why.includes(c.why));
        return { id: c.id, ok: good, got: good ? '' : JSON.stringify(parts.map(r => ({ p: r.p, why: r.why }))) };
      });
      return out;
    }, REF);
    const nCases = REF.cases.length;
    for (const [grp, [a, b]] of Object.entries(res.groups)) ok(grp + ': ' + b + ' edge cases agree with the reference (' + REF.cases.filter(c => c.fn === grp).map(c => c.src.split(' ')[0]).filter((v, i, s) => s.indexOf(v) === i).join(', ') + ')', a === b, res.failed.filter(f => REF.cases.find(c => f.startsWith(c.id + ' ') && c.fn === grp)));
    ok('every case of the reference was run (' + nCases + ')', Object.values(res.groups).reduce((s, [, b]) => s + b, 0) === nCases);
    const ud = res.undef;
    ok('on data where a test is not defined, every one of ' + ud.length + ' results gives its reason and no p (t tests, paired, one sample, Mann–Whitney, Wilcoxon, ANOVA, Welch’s ANOVA, Tukey, Kruskal–Wallis, Dunn, Pearson, Spearman, the line)', ud.length === REF.undefined.length && ud.every(u => u.ok), ud.filter(u => !u.ok));
    ok('…including differences or x values that differ only in the last bit (SciPy gives p = 0 and an r from noise there)', ud.filter(u => /last digit/.test(u.id)).length === 2 && ud.filter(u => /last digit/.test(u.id)).every(u => u.ok));

    // ---------- a data plot on data without spread ----------
    const dp = await ev(U => {
      const tsv = csv => csv.trim().split('\n').map(l => l.split(',').join('\t')).join('\n'), out = {};
      const mk = (csv, props) => { const id = fig.add('dplot', Object.assign({ kind: 'dot', table: tsv(csv) }, props)); return { id, st: fig.stats(id), svg: drawDplot(get(id)), rows: dpResRows(get(id), dpStats(get(id))) }; };
      for (const t of ['welch', 'student']) { const r = mk(U.flat, { colX: 'strain', colY: 'length_um', test: t }); out[t] = { why: r.st.comparisons[0].why, p: r.st.comparisons[0].p, pText: />[^<]*(p [=<]|\*\*)[^<]*</.test(r.svg), note: (r.rows[r.rows.findIndex(x => x[0] === 'Group A') + 1] || []).slice(-1)[0] }; }
      for (const t of ['anova', 'welchanova', 'kruskal']) { const r = mk(U.same, { colX: 'strain', colY: 'length_um', test: t }); out[t] = { ovp: r.st.overall && r.st.overall.p, warn: r.st.warnings, whys: r.st.comparisons.map(c => c.why), pText: />[^<]*(p [=<]|\*\*)[^<]*</.test(r.svg) }; }
      { const r = mk(U.xyflat, { kind: 'scatter', colX: 'dose_um', colY: 'length_um', test: 'pearson' }); out.pearson = { why: r.st.comparisons[0].why, p: r.st.comparisons[0].p }; }
      return JSON.parse(JSON.stringify(out, (k, v) => typeof v === 'number' && !isFinite(v) ? String(v) : v));
    }, REF.ui);
    ok('a data plot of two groups without spread: Welch’s and Student’s t say “no spread … not defined”, give no p, and the drawing has no p or stars',
      ['welch', 'student'].every(t => /^no spread/.test(dp[t].why) && dp[t].p === 'NaN' && !dp[t].pText), dp);
    ok('…and Copy results carries the reason in its Note column', ['welch', 'student'].every(t => dp[t].note === dp[t].why), [dp.welch.note, dp.student.note]);
    ok('three groups of one same value: ANOVA, Welch’s ANOVA and Kruskal–Wallis say “all values are the same” and give no p, overall or for a pair',
      ['anova', 'welchanova', 'kruskal'].every(t => dp[t].ovp === 'NaN' && dp[t].warn.some(w => /^All values are the same/.test(w)) && !dp[t].pText) && dp.anova.whys.every(w => /all values are the same/.test(w)) && dp.kruskal.whys.every(w => /nothing to rank/.test(w)), dp);
    ok('a scatter whose x never varies: Pearson’s r says “the x values are all the same” and gives no p', /^the x values are all the same/.test(dp.pearson.why) && dp.pearson.p === 'NaN', dp.pearson);

    // ---------- the workspace on the same kinds of data ----------
    await ev(() => SiliCoDrawTabs.open('workspace')); await settle(800);
    await open(SETS.flat); await test('welch');
    const pc = await q('[data-res] tbody tr td:nth-child(3)').first().textContent();
    ok('the workspace, two groups without spread, Welch: the p cell says why (“no spread: the values within each group are all the same, so the t test is not defined”)', /^no spread: the values within each group are all the same/.test(pc), pc);
    const eff = await q('[data-effects] tbody tr td').allTextContents().catch(() => []);
    ok('…and no interval of width 0 is shown beside the difference', !eff.some(t => /\((-?[\d.]+) to \1\)/.test(t)), eff);
    await shot('statsaudit-flat');

    await open(SETS.same); await test('anova');
    const ov = await txt('[data-overall]'), warns = await q('.dw-res p.muted').allTextContents();
    ok('three groups of one same value, one-way ANOVA: the overall line gives no p and the reason is said under it', /p not computed/.test(ov) && warns.some(w => /^All values are the same: nothing to compare/.test(w)), { ov, warns });

    await open(SETS.friedman);
    const opts = await q('select[aria-label="Test"] option').evaluateAll(o => o.map(x => x.value).filter(Boolean));
    if (opts.includes('friedman')) {
      await q('select[aria-label="Test"]').selectOption('friedman'); await settle(300); await q('button[data-do="show"]').click(); await page.waitForSelector('.dw .dw-res', { timeout: 8000 }); await settle(400);
      const fw = await q('.dw-res p').allTextContents();
      ok('units with the same value in every condition, Friedman’s test: the reason is said (“… the same value in all conditions: nothing to rank …”), not “needs 3 or more conditions”', fw.some(w => /the same value in all conditions: nothing to rank/.test(w)) && !fw.some(w => /needs 3 or more conditions/.test(w)), fw);
    } else ok('units measured under 3 conditions: Friedman’s test is offered', false, opts);

    const xy = await ev(() => { const W = window.__sdtWorkspace; return { a: W.xyStats({ x: [10, 10, 10, 10, 10, 10], y: [801, 795, 812, 790, 808, 799] }).why, b: W.xyStats({ x: [1, 2, 3, 4], y: [5, 5, 5, 5] }).why }; });
    ok('two measurements, x never varies: the reasons are given (no correlation, no line)', xy.a.join('|') === 'the x values are all the same: no correlation can be computed|the x values are all the same: no line can be fitted', xy);
    ok('…y never varies: no correlation, and the flat line has no p', xy.b.join('|') === 'the y values are all the same: no correlation can be computed|the y values are all the same: the line is flat, with no scatter to test', xy);

    await open(SETS.forest);
    const left = await txt('[data-forest="left"]'), M = REF.cases.find(c => c.fn === 'ws.metaOf' && /width 0/.test(c.id)).want;
    ok('a study whose interval has width 0: left out of the pooled estimate and said by name (“Study C … The pool uses 3 studies”)', /^1 row is left out of the pooled estimate \(Study C\): its interval has width 0/.test(left) && /The pool uses 3 studies\.$/.test(left) && M.k === 3, left);
    await q('[data-forest="read"]').scrollIntoViewIfNeeded().catch(() => {}); await shot('statsaudit-forest');
  } catch (e) { ok('the steps ran to the end', false, String(e && e.stack || e).slice(0, 600)); }
  const passed = steps.filter(s => s.pass).length;
  return { pass: passed === steps.length && steps.length > 0, passed, of: steps.length, failed: steps.filter(s => !s.pass), steps: steps.map(s => s.name) };
};
