// The Data workspace's new table shapes (item 87, round 5; 2026-12-05). A step file for the checks' Playwright runner (shot.js), at the tester's
// screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up: ref-shapes.json holds them (as CSV text, written
// into data/ here) and what NumPy / SciPy compute on them (make-ref-shapes.py). Real clicks.
// What each step proves:
// - several outcomes per mouse: after a test on one, "Test every outcome (3)" is offered (in All options and in the calm view, never run by itself);
//   it shows each outcome's p and Holm's p over the 3 outcomes = SciPy; each outcome's test is its own log entry, naming the outcome and the others
// - growth curves (one OD column per well over time_h): read as a trace; "Growth per curve" is offered, never computed by itself; per well the
//   growth rate, doubling time, lag, maximum, its time and the area under the curve = NumPy; the well that does not grow is said; "Save as a data
//   set" writes a new data set (one row per curve) and this one does not change; the log says so
// - a 96-well plate: said as a plate; the layout by plate column (control in 1-6, drug in 7-12) and "Make a list of wells" write a new data set,
//   byte for byte as expected, and open it; there Welch's t test of the groups = SciPy
// - patients nested in sites with the group per site: the site is the unit, and Welch's t test on the 8 site means = SciPy
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-shapes.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  const pf = v => ev(x => dpFmtP(x).replace(/^p = /, '').replace(/^p /, ''), v);
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { outcomes: 'made-up-outcomes.csv', growth: 'made-up-growth.csv', plate: 'made-up-plate.csv', nested: 'made-up-nested.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const res = () => ev(() => { const X = window.__sdtWorkspace, C = X.compute(X.W().set.T, X.A().state); return { st: X.A().state, S: C.S && { kind: C.S.kind, unit: C.S.unit, units: C.S.units }, rows: C.results && C.results.all ? C.results.all.rows.map(r => ({ stat: r.stat, df: r.df, p: r.p })) : null }; });
  try {
    await view('all');
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- several outcomes ----------
    const O = R.outcomes;
    await open(SETS.outcomes);
    ok('several outcomes: read as two diets, the first outcome tested', (await A()).state.group === 'diet' && (await A()).state.value === 'weight_g', (await A()).state);
    await q('select[aria-label="Test"]').selectOption('welch'); await settle(300);
    ok('…nothing about every outcome before a result is shown', (await q('[data-do="every"]').count()) === 0);
    await q('button[data-do="show"]').click(); await settle(700);
    ok('…after the result: “Test every outcome (3)” is offered, naming them; not run by itself', (await q('[data-do="every"]').textContent()) === 'Test every outcome (3)' && /This table has 3 outcomes \(weight_g, glucose_mmol, insulin_ng_ml\)/.test(await q('[data-ask="every"]').textContent()) && (await q('table[data-every]').count()) === 0);
    const nT0 = (await A()).log.filter(e => e.kind === 'test').length;
    await q('[data-do="every"]').click(); await settle(900);
    const cells = await q('table[data-every="table"] tbody tr').evaluateAll(L => L.map(r => [...r.cells].map(c => c.textContent)));
    let good = cells.length === 3;
    for (const [i, o] of O.outcomes.entries()) { const c = cells[i] || [], r = O.res[o]; good = good && c[0] === o && c[3] === await pf(r.p) && c[4] === await pf(r.pHolm); }
    ok('…each outcome’s p (Welch) and Holm’s p over the 3 outcomes = SciPy', good, { cells, want: O.outcomes.map(o => [O.res[o].p, O.res[o].pHolm]) });
    { const L = (await A()).log.filter(e => e.kind === 'test');
      const ps = L.slice(nT0).map(e => ({ v: e.setup && e.setup.value, p: e.result.all.rows[0].p }));
      ok('…each outcome’s test is its own log entry (two new), naming the outcome and the others, its p = SciPy', L.length === nT0 + 2 && ps.every(x => near(x.p, O.res[x.v].p, 1e-9)) && /outcome glucose_mmol, one of 3 outcomes tested together \(weight_g, glucose_mmol, insulin_ng_ml\), corrected over them by Holm/.test(L[nT0].body), L.map(e => e.body)); }
    ok('…the sentence: which outcomes differ after the correction', (await q('[data-every="plain"]').textContent()) === '1 of 3 outcomes differ between the groups after the correction: weight_g (Welch’s t test on each, Holm’s correction over the 3 outcomes).', await q('[data-every="plain"]').textContent());
    await q('[data-every="block"]').scrollIntoViewIfNeeded(); await shot('shapes-outcomes');
    await view(null); await open(SETS.outcomes);
    await q('[data-do="calm-run"]').click(); await settle(700);
    ok('…the calm view offers it under the result, once the result is shown', (await q('[data-pan="calm-result"] [data-every="block"], [data-pan="calm-result"] [data-ask="every"]').count()) === 1, { pans: await q('.dw-pan[data-pan]').evaluateAll(L => L.map(p => p.dataset.pan)), res: (await q('[data-pan="calm-result"]').textContent().catch(() => '')).slice(0, 400) });
    await view('all');

    // ---------- growth curves ----------
    await open(SETS.growth);
    ok('growth curves: read as a trace over time_h with 6 wells; growth offered, not computed', (await q('[data-pan="trace"]').count()) === 1 && (await q('[data-do="growth-on"]').count()) === 1 && (await q('table[data-growth]').count()) === 0);
    await q('[data-do="growth-on"]').click(); await settle(700);
    { const got = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, st = X.A().state, tr = X.traceOf(T, st); return X.traceSeries(T, tr, null).map(s => X.growthOf(s)); });
      const W = R.growth.wells; let bad = [];
      for (const g of got) { const w = W[g.name]; if (!w) { bad.push(g.name + ' unknown'); continue; }
        for (const k of ['mu', 'doubling', 'lag', 'max', 'tmax', 'auc', 'from', 'to']) if (!(w[k] == null ? g[k] == null : near(g[k], w[k], 1e-9))) bad.push(g.name + ' ' + k + ': ' + g[k] + ' vs ' + w[k]); }
      ok('…per well: growth rate, doubling time, lag, the steepest window, maximum, its time and the area = NumPy', got.length === 6 && !bad.length, bad.slice(0, 6)); }
    ok('…the table: one row per well, with units from the name (h)', (await q('table[data-growth="table"] tbody tr').count()) === 6 && /Growth rate \(per h\)/.test(await q('table[data-growth="table"] thead').textContent()));
    ok('…the well that does not grow is said', (await q('[data-warn="growth"]').allTextContents()).some(t => /^W06 grew less than 2-fold/.test(t)));
    ok('…the choice is kept in the analysis (a setup step)', ((await A()).state.trace || {}).growth === true);
    await q('[data-growth="block"]').scrollIntoViewIfNeeded(); await shot('shapes-growth');
    await q('[data-do="growth-save"]').click(); await settle(900);
    { const f = path.join(DATA, 'data', 'made-up-growth-growth.csv'), txt = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '', L = txt.trim().split('\n');
      ok('Save as a data set: a new data set, one row per curve; this one unchanged; the log says so', L.length === 7 && L[0] === 'curve,growth_rate,doubling_time,lag,max,time_of_max,auc' && near(+L[1].split(',')[1], R.growth.wells.W01.mu, 1e-12) &&
        fs.readFileSync(path.join(DATA, 'data', SETS.growth), 'utf8') === R.growth.csv && (await A()).log.some(e => e.kind === 'export' && /growth per curve \(6 curves\) written as a new data set: data\/made-up-growth-growth\.csv/.test(e.body)), L.slice(0, 2)); }

    // ---------- a 96-well plate ----------
    await open(SETS.plate);
    ok('a 96-well plate: said as one', (await q('[data-plate-read="96"]').textContent()) === 'A 96-well plate: rows A–H × columns 1–12.' && (await q('[data-plate-g]').count()) === 12);
    for (let j = 0; j < 12; j++) { await q('[data-plate-g="' + j + '"]').fill(j < 6 ? 'control' : 'drug'); await q('[data-plate-g="' + j + '"]').press('Tab'); await settle(250); }
    ok('…the layout typed per plate column, kept in the analysis', ((await A()).state.mat || {}).layout && (await A()).state.mat.layout.g.join() === 'control,control,control,control,control,control,drug,drug,drug,drug,drug,drug', (await A()).state.mat);
    await q('[data-plate="layout"]').scrollIntoViewIfNeeded(); await shot('shapes-plate');
    await q('[data-do="plate-list"]').click(); await page.waitForSelector('.dw[data-set="made-up-plate-wells.csv"]', { timeout: 10000 }).catch(() => {}); await settle(700);
    { const f = path.join(DATA, 'data', 'made-up-plate-wells.csv');
      ok('Make a list of wells: a new data set, byte for byte as expected, opened', fs.existsSync(f) && fs.readFileSync(f, 'utf8') === R.plate.wells && (await q('.dw[data-set="made-up-plate-wells.csv"]').count()) === 1 && fs.readFileSync(path.join(DATA, 'data', SETS.plate), 'utf8') === R.plate.csv); }
    { const st = (await A()).state;
      ok('…read as groups (group) of value', st.group === 'group' && st.value === 'value', { g: st.group, v: st.value }); }
    await q('select[aria-label="Test"]').selectOption('welch'); await settle(300); await q('button[data-do="show"]').click(); await settle(700);
    { const r = (await res()).rows; ok('…Welch’s t test of the 48 + 48 wells = SciPy', r && near(r[0].p, R.plate.welch.p, 1e-6) && near(Math.abs(r[0].stat), Math.abs(R.plate.welch.t), 1e-9), r); }

    // ---------- patients nested in sites ----------
    await open(SETS.nested);
    { const x = await res();
      ok('patients nested in sites: the site is the unit (8 sites), the group per site', x.st.group === 'group' && x.st.subject === 'site' && x.S && x.S.units === 8, x); }
    await q('select[aria-label="Test"]').selectOption('welch'); await settle(300); await q('button[data-do="show"]').click(); await settle(700);
    { const r = (await res()).rows; ok('…Welch’s t test on the 8 site means = SciPy', r && near(r[0].p, R.nested.welch.p, 1e-9) && near(Math.abs(r[0].stat), Math.abs(R.nested.welch.t), 1e-9), r); }
    await view(null);
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 20, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
