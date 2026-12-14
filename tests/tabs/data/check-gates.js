// The Data workspace on a flow cytometry summary (round 10, left14; 2026-12-08): one row per sample and gate with the percent of cells in the gate.
// A step file for the checks' Playwright runner (shot.js), at W=1366 H=768, on a fresh figures folder. The tables are made up
// (fixture-flow-made-up.csv, and a small one written here). Real clicks where a person would click.
// What each step proves:
// - sample, condition, gate, percent_positive: read as flow cytometry: one row per sample and one column per gate (a pivot in memory; the file is
//   unchanged), never the gates averaged per sample (what it read before: 6 samples of 3 rows each); the groups compared on the first gate
// - the suggested plot is a bar (of each group, for the gate compared); the panel's table gives mean ± SD per group and gate = plain arithmetic
// - a click on another gate compares that one; the bar put into the figure has that gate as its y column and 6 rows
// - a sample with a gate on two rows: their mean is used and the panel says so
// - the placed plot starts with ticks of 6 pt and axis titles of 7 pt at the print size (a page with no print size read as 174 mm wide)
// - "Read the file as it is" goes back to the plain reading
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const csv = fs.readFileSync(path.join(__dirname, 'fixture-flow-made-up.csv'), 'utf8');
  const dupCsv = 'tube,gate,percent_positive\nT1,CD4+,40\nT1,CD8+,20\nT2,CD4+,41\nT2,CD4+,43\nT2,CD8+,22\nT3,CD4+,39\nT3,CD8+,21\n';
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'data', 'made-up-flow.csv'), csv); fs.writeFileSync(path.join(DATA, 'data', 'made-up-flow-dup.csv'), dupCsv);
  // the reference: plain arithmetic on the fixture (mean, SD with n − 1)
  const rows = csv.trim().split('\n').slice(1).map(l => l.split(',')), ref = {};
  for (const [s, c, g, v] of rows) { (ref[g] = ref[g] || {}); (ref[g][c] = ref[g][c] || []).push(+v); }
  const ms = a => { const m = a.reduce((x, y) => x + y, 0) / a.length, sd = Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / (a.length - 1)); return m.toFixed(1) + ' ± ' + sd.toFixed(1) + ' (n ' + a.length + ')'; };
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), P = X.plotSuggest(st, C);
    return { st: { shape: st.shape, group: st.group, value: st.value, subject: st.subject }, plots: P.best.map(b => b.k), reading: X.readingText(st, C), head: C.T.head.slice(), n: C.T.n, fileN: T.n, cd8: (C.T.cols.find(c => c.name === 'CD8+') || { num: [] }).num.slice() }; });
  try {
    await ev(() => { try { localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } });
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });
    await open('made-up-flow.csv');
    { const I = await info();
      ok('sample, condition, gate, percent_positive: read as flow cytometry, one row per sample and one column per gate (not the gates averaged per sample)', I.st.shape === 'gates' && I.n === 6 && I.fileN === 18 && I.head.join() === 'sample,condition,CD4+,CD8+,CD19+' && I.cd8.join() === '21.5,23,20.1,28.9,30.4,27.6', I);
      ok('…the groups compared on the first gate; the reading says the gates are never averaged', I.st.group === 'condition' && I.st.value === 'CD4+' && !I.st.subject && /never averaged/.test(I.reading), I);
      ok('…the suggested plot: bars (each group, for the gate compared)', I.plots[0] === 'bar', I.plots); }
    { const t = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-gates="table"] tbody tr')].map(r => [...r.children].map(td => td.textContent)));
      const want = ['CD4+', 'CD8+', 'CD19+'].map(g => [g, ms(ref[g].control), ms(ref[g].treated)]);
      ok('…the panel’s table: mean ± SD of each group in each gate = plain arithmetic', JSON.stringify(t) === JSON.stringify(want), { got: t, want }); }
    await q('[data-pan="gates"]').scrollIntoViewIfNeeded().catch(() => {}); await shot('gates-panel');
    await q('button[data-gate="CD8+"]').click(); await settle(700);
    { const I = await info(); ok('…a click on the gate CD8+ compares that gate', I.st.value === 'CD8+' && I.st.shape === 'gates', I.st); }
    { const n0 = await ev(() => (window.__sdtWorkspace.A().placed || []).length);
      await q('button[data-do="plot"]').first().click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 8000 }).catch(() => {}); await settle(600);
      const o = await ev(() => { const A = window.__sdtWorkspace.A(), p = (A.placed || []).slice(-1)[0], o = p && fig.get().objects.find(x => x.id === p.element); return o ? { kind: o.kind, colX: o.colX, colY: o.colY, lines: String(o.table).split('\n').length, ts: o.tickSize, ls: o.labelSize, w: o.w } : null; });
      ok('…put into the figure: a bar plot of condition on CD8+, one row per sample', o && o.kind === 'bar' && o.colX === 'condition' && o.colY === 'CD8+' && o.lines === 7, o);
      ok('…its text is readable at print size: on this 1600 px page with no print size (read as 174 mm) ticks 19.5 px (6 pt), axis titles 22.7 px (7 pt) (round 10, left14)', o && o.ts === 19.5 && o.ls === 22.7, o); }
    await q('button[data-do="gates-off"]').click(); await settle(700);
    { const I = await info(); ok('“Read the file as it is”: the plain reading again (the file’s 18 rows)', !I.st.shape && I.n === 18 && I.st.value === 'percent_positive', I); }
    await open('made-up-flow-dup.csv');
    { const I = await info(), f = await ev(() => { const e = document.querySelector('.sdt[data-tab="workspace"] [data-warn="gates-dup"]'); return e ? e.textContent : ''; });
      const cd4 = await ev(() => { const X = window.__sdtWorkspace, C = X.compute(X.W().set.T, X.A().state); return (C.T.cols.find(c => c.name === 'CD4+') || { num: [] }).num.slice(); });
      ok('tube, gate, percent (no group, T2 with CD4+ on two rows): one row per tube, the two rows’ mean, and the panel says so', I.st.shape === 'gates' && I.n === 3 && cd4.join() === '40,42,39' && /1 sample has a gate on two or more rows/.test(f), { I, cd4, f }); }
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const passed = steps.filter(s => s.pass).length;
  return { pass: passed === steps.length, passed, of: steps.length, failed: steps.filter(s => !s.pass), steps };
};
