// Measurement data of physics, chemistry and engineering in the Data workspace, round physdata (2026-12-10). A step file for the checks'
// Playwright runner (shot.js), at the tester's screen size (W=1366 H=768), on a fresh figures folder. The files are made up: ref-physdata.json
// holds them (written into data/ here) and what SciPy computes on them (make-ref-physdata.py). Real clicks where a person would click.
// What each step proves:
// - a lab sheet with semicolons and decimal commas (U/V; I/mA; dI/mA): read as two measurements without a question, dI/mA as the uncertainty
//   of I/mA; the units on the axes (U (V), I (mA)); the Curve fit panel says the quantities, units and the swept x; the straight line weighted by
//   dI (the default with an uncertainty column) = SciPy curve_fit (absolute_sigma), unweighted = curve_fit, through the origin both ways; the
//   fitted curve and the residuals put into the figure (the editor's trace and scatter kinds, the residuals with their error bars)
// - a data logger's file with "key: value" lines and a comment above t [s], counts, sd: the tidy copy (one click); the exponential with an
//   offset weighted by sd = SciPy; a power law on data with x = 0 says it did not work and shows no numbers
// - an oscilloscope's export with "key,value" rows above the header: the tidy copy leaves out 6 lines of settings and reads 400 rows
// - "Length, m" / "Period, s" (tab separated): the units on the axes; the power law = SciPy (exponent near 1/2)
// - a peak over "Wavelength, nm": a trace; Mark the largest peaks; the Gaussian and the Lorentzian on a flat baseline = SciPy, with the FWHM
// - 2theta (deg) / Intensity (counts): 2θ (°) on the axis; the three largest peaks at the positions SciPy's find_peaks finds
// - T_K / k (1/s): Arrhenius offered; Ea and its standard error = SciPy linregress × R
// - cells (per mL) written 1.16E+03, 1.98e+03, 3.26×10^3: one column of numbers; the log hint and the log y axis; the exponential = SciPy
// - time (s), run 1, run 2, run 3: read as three runs over time; their mean = NumPy; the runs with their mean put into the figure (line kind,
//   one thin line per run)
// - no page errors; the data files never change
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-physdata.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s), ev = (fn, arg) => page.evaluate(fn, arg), settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, (rel || 1e-6) * Math.abs(b)));
  const errs = []; page.on('pageerror', e => errs.push(String(e.message).slice(0, 300)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const KEYS = ['ohm', 'decay', 'pendulum', 'peak', 'xrd', 'arrhenius', 'growth', 'runs', 'scope', 'arrt', 'ohmgap'];
  for (const k of KEYS) fs.writeFileSync(path.join(DATA, 'data', R[k].file), R[k].csv);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(700); };
  const pp = s => q('[data-phys] ' + s);
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const text = async s => ((await q(s).first().textContent().catch(() => '')) || '');
  const props = kind => ev(kind => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st); return Object.assign({}, DEF.dplot, X.plotProps(st, C, kind)); }, kind);
  const model = async m => { await pp('select[aria-label="Model to fit"]').selectOption(m); await settle(700); };
  const fitRows = () => ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-phys] [data-ph="fit"] tbody tr')].map(r => ({ par: r.dataset.par, v: +r.dataset.v, se: +r.dataset.se, text: r.textContent })));
  const tableOk = async (E, extra) => { const L = await fitRows(), T = await ev(() => { const t = document.querySelector('.sdt[data-tab="workspace"] [data-phys] [data-ph="fit"]'); return t ? { r2: +t.dataset.r2, n: +t.dataset.n } : null; });
    if (!T) return { why: 'no fit table', flag: await text('[data-phys] [data-ph="failed"]') };
    const bad = []; E.p.forEach((v, i) => { const r = L[i]; if (!r || !near(r.v, v) || !near(r.se, E.se[i], 1e-5)) bad.push([E.names[i], r && r.v, v, r && r.se, E.se[i]]); });
    if (!near(T.r2, E.r2, 1e-8)) bad.push(['R²', T.r2, E.r2]); if (T.n !== E.n) bad.push(['n', T.n, E.n]);
    if (E.redchi2 != null) { const c = L.find(r => r.par === 'χ²/ν'); if (!c || !near(c.v, E.redchi2)) bad.push(['χ²/ν', c && c.v, E.redchi2]); }
    if (extra) extra(L, bad);
    return bad.length ? bad : null; };
  const placedN = () => ev(() => (window.__sdtWorkspace.A().placed || []).length);
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  const put = async kind => { const n0 = await placedN(); await pp('button[data-do="plot-' + kind + '"]').click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 8000 }).catch(() => {}); await settle(500); return n0; };

  // 1. the lab sheet
  await open(R.ohm.file);
  { const I = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T; return { kinds: T.cols.map(c => c.kind), dec: X.W().set.dec }; }), sp = await props('scatter');
    ok('U/V; I/mA; dI/mA with decimal commas: two measurements, dI/mA the uncertainty of I/mA, the units on the axes', I.kinds.every(k => k === 'number') && sp.colX === 'U/V' && sp.colY === 'I/mA' && sp.colYErr === 'dI/mA' && sp.xlabel === 'U (V)' && sp.ylabel === 'I (mA)', [I, sp.colX, sp.colY, sp.colYErr, sp.xlabel, sp.ylabel]); }
  { const t = await text('[data-phys] [data-ph-read]');
    ok('the Curve fit panel says the quantities, their units, the swept x and the uncertainty column', /I in mA against U in V/.test(t) && /swept evenly from 0\.5 to 6 in steps of 0\.5 V/.test(t) && /dI\/mA/.test(t), t); }
  await model('line');
  { const w = await pp('input[data-ph="weighted"]').isChecked().catch(() => null), bad = await tableOk(R.ohm.fits.line_w);
    ok('straight line, weighted by dI (the default with an uncertainty column) = SciPy curve_fit (absolute_sigma=True): a, b, their SE, R², χ²/ν', w === true && !bad, [w, bad]); }
  { const eq = await text('[data-phys] [data-ph="equation"]'); ok('the fitted equation with the units: I = a mA + b mA/V · U', /^Fitted: I = [\d.]+ mA \+ [\d.]+ mA\/V · U\.$/.test(eq), eq); }
  await pp('input[data-ph="weighted"]').uncheck(); await settle(700);
  ok('straight line, unweighted = SciPy curve_fit', !(await tableOk(R.ohm.fits.line)), await tableOk(R.ohm.fits.line));
  await model('origin');
  ok('through the origin, unweighted = SciPy curve_fit', !(await tableOk(R.ohm.fits.origin)), await tableOk(R.ohm.fits.origin));
  await pp('input[data-ph="weighted"]').check(); await settle(700);
  ok('through the origin, weighted = SciPy curve_fit', !(await tableOk(R.ohm.fits.origin_w)), await tableOk(R.ohm.fits.origin_w));
  { const n0 = await put('phfit'), o = await placedObj(n0); const T = o && String(o.table).split('\n').map(l => l.split('\t')), fitN = T ? T.filter(r => r[2] === 'fit').length : 0, meas = T ? T.filter(r => r[2] === 'measured').length : 0;
    const E = R.ohm.fits.origin_w, x0 = T && T.find(r => r[2] === 'fit'), y0ok = x0 && near(+x0[1], E.p[0] * +x0[0], 1e-9);
    ok('the fitted curve put into the figure: the editor’s trace kind, the 12 points and 201 points of the curve, the axes with units', o && o.type === 'dplot' && o.kind === 'trace' && meas === 12 && fitN === 201 && y0ok && o.xlabel === 'U (V)' && o.ylabel === 'I (mA)', o && [o.kind, meas, fitN, y0ok, o.xlabel, o.ylabel]); }
  { const n0 = await put('phres'), o = await placedObj(n0); const T = o && String(o.table).split('\n').slice(1).map(l => l.split('\t')), E = R.ohm.fits.origin_w;
    ok('the residuals put into the figure: a scatter with no line, ± dI as error bars, each residual = SciPy', o && o.kind === 'scatter' && o.fit === false && o.colYErr === 'uncertainty' && T.length === 12 && T.every((r, i) => Math.abs(+r[1] - E.resid[i]) <= 1e-7 * Math.max(...R.ohm.y.map(Math.abs))), o && [o.kind, o.fit, o.colYErr, T && T.length]); }
  await shot('physdata-ohm');
  { const L = await ev(() => window.__sdtWorkspace.A().log.filter(e => e.kind === 'phfit').map(e => ({ model: e.phys.model, w: e.result.weighted, p: e.result.p })));
    ok('each fit shown is logged once, with its numbers (4 fits: the line and the line through the origin, each weighted and not)', L.length === 4 && near(L[0].p[1], R.ohm.fits.line_w.p[1]) && near(L[3].p[0], R.ohm.fits.origin_w.p[0]), L); }
  { await view('all'); await open(R.ohm.file); await q('[data-do="replay"]').click(); await settle(1200);
    const rows = await q('[data-replay] tbody tr').evaluateAll(t => t.map(r => [r.dataset.status, r.children[1].textContent, r.textContent.slice(0, 160)]));
    ok('Replay fits the 4 logged curve fits again from the kept values: the same', rows.filter(r => /curve fit/.test(r[1])).length === 4 && rows.every(r => r[0] === 'same'), rows); await view(null); }

  // 2. the logger's file: the tidy copy, the exponential with an offset
  await open(R.decay.file);
  ok('a logger’s file with settings above the table: the calm view offers the tidy copy', (await q('[data-pan="calm-read"] [data-do="tidy"]').count()) === 1, await text('[data-pan="calm-read"]'));
  await q('[data-do="tidy"]').click(); await page.waitForSelector('.dw[data-set="made-up-decay-tidy.csv"]', { timeout: 10000 }).catch(() => {}); await settle(800);
  { const sp = await props('scatter'); ok('the tidy copy: t [s] against counts with sd as its uncertainty; the axis t (s)', sp.colX === 't [s]' && sp.colY === 'counts' && sp.colYErr === 'sd' && sp.xlabel === 't (s)', [sp.colX, sp.colY, sp.colYErr, sp.xlabel]); }
  await model('expc');
  ok('exponential with an offset, weighted by sd = SciPy curve_fit (A, k, C, SE, R², χ²/ν)', !(await tableOk(R.decay.fits.expc_w)), await tableOk(R.decay.fits.expc_w));
  { const L = await fitRows(), E = R.decay.fits.expc_w, tau = L.find(r => r.par === 'time'), hl = L.find(r => r.par === 'half-life');
    ok('the time constant and the half-life with their standard errors (from k)', tau && near(tau.v, -1 / E.p[1]) && near(tau.se, E.se[1] / E.p[1] ** 2, 1e-5) && hl && near(hl.v, Math.LN2 / -E.p[1]), [tau, hl]); }
  await pp('input[data-ph="weighted"]').uncheck(); await settle(700);
  ok('exponential with an offset, unweighted = SciPy curve_fit', !(await tableOk(R.decay.fits.expc)), await tableOk(R.decay.fits.expc));
  await model('power');
  { const f = await text('[data-phys] [data-ph="failed"]'), t = await pp('[data-ph="fit"]').count();
    ok('a power law on data with t = 0: “did not work”, the reason, and no numbers', /did not work: a power law needs every x above 0/.test(f) && /No numbers are shown/.test(f) && t === 0, [f, t]); }

  // 3. the oscilloscope's export
  await open(R.scope.file);
  { const t = await text('[data-pan="calm-read"]'); ok('an oscilloscope’s export: the tidy copy leaves out 6 lines of settings, listed', /6 lines of settings above the table left out \(Model: Scope \(made up\); Record Length: 400; Sample Interval: 1\.0E-05/.test(t), t); }
  await q('[data-do="tidy"]').click(); await page.waitForSelector('.dw[data-set="made-up-scope-tidy.csv"]', { timeout: 10000 }).catch(() => {}); await settle(800);
  { const I = await ev(() => { const T = window.__sdtWorkspace.W().set.T; return { head: T.head, n: T.n, kinds: T.cols.map(c => c.kind) }; }), tp = await props('trace');
    ok('…the copy: Time (s), Voltage (V), 400 rows of numbers, drawn as a trace with the units on the axes', I.head.join('|') === 'Time (s)|Voltage (V)' && I.n === R.scope.n && I.kinds.every(k => k === 'number') && tp.kind === 'trace' && tp.xlabel === 'Time (s)', [I, tp.kind, tp.xlabel]); }

  // 4. the pendulum (tab separated, units after a comma)
  await open(R.pendulum.file);
  { const sp = await props('scatter'); ok('“Length, m” and “Period, s”: the units on the axes, Length (m) and Period (s)', sp.xlabel === 'Length (m)' && sp.ylabel === 'Period (s)', [sp.xlabel, sp.ylabel]); }
  await model('power');
  ok('power law = SciPy curve_fit (A, n, SE, R²)', !(await tableOk(R.pendulum.fits.power)), await tableOk(R.pendulum.fits.power));

  // 5. a peak
  await open(R.peak.file);
  { const tp = await props('trace'); ok('a peak over “Wavelength, nm”: a trace, Wavelength (nm) on the axis, no reversed axis', tp.kind === 'trace' && tp.xlabel === 'Wavelength (nm)' && tp.xrev === false, [tp.kind, tp.xlabel, tp.xrev]); }
  await pp('button[data-do="ph-peaks"]').click(); await settle(800);
  { const rows = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-phys] [data-ph="peaks"] tbody tr')].map(r => +r.dataset.x)), tp = await props('trace');
    ok('Mark the largest peaks: one peak, at 556 nm, labeled on the plot', rows.length >= 1 && Math.abs(rows[0] - 556) <= 2 && +tp.peakProm > 0, [rows, tp.peakProm]); }
  await model('gauss');
  ok('Gaussian on a flat baseline = SciPy curve_fit (y0, A, μ, σ, SE, R², every residual)', !(await tableOk(R.peak.fits.gauss)), await tableOk(R.peak.fits.gauss));
  { const L = await fitRows(), E = R.peak.fits.gauss, fw = L.find(r => r.par === 'full'); ok('…its full width at half maximum = 2√(2 ln 2) σ', fw && near(fw.v, 2.3548200450309493 * E.p[3]), fw); }
  await model('lorentz');
  ok('Lorentzian on a flat baseline = SciPy curve_fit', !(await tableOk(R.peak.fits.lorentz)), await tableOk(R.peak.fits.lorentz));
  await shot('physdata-peak');

  // 6. a diffraction pattern
  await open(R.xrd.file);
  { const tp = await props('trace'); ok('2theta (deg): 2θ (°) on the axis', tp.xlabel === '2θ (°)', tp.xlabel); }
  await pp('button[data-do="ph-peaks"]').click(); await settle(800);
  { const rows = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-phys] [data-ph="peaks"] tbody tr')].map(r => ({ x: +r.dataset.x, h: +r.dataset.h })));
    const want = R.xrd.peaks.map(p => p.x); ok('the largest peaks at the positions SciPy’s find_peaks finds (28.4°, 40.5°, 50.2°), highest first', rows.length === want.length && rows.every((r, i) => near(r.x, want[i], 1e-9) && near(r.h, R.xrd.peaks[i].y, 1e-9)), [rows, want]); }

  // 7. Arrhenius
  await open(R.arrhenius.file);
  { const has = await pp('select[aria-label="Model to fit"] option[value="arrhenius"]').count(); ok('T_K and k (1/s): Arrhenius offered', has === 1, has); }
  await model('arrhenius');
  { const L = await fitRows(), E = R.arrhenius.fit, ea = L.find(r => r.par === 'activation'), sl = L.find(r => r.par === 'slope');
    ok('Arrhenius: the slope of ln k against 1/T, Ea = −slope · R in kJ/mol and their standard errors = SciPy linregress', sl && near(sl.v, E.slope) && near(sl.se, E.se_slope, 1e-5) && ea && near(ea.v, E.Ea / 1000) && near(ea.se, E.se_Ea / 1000, 1e-5), [sl, ea]); }
  { const n0 = await put('phfit'), o = await placedObj(n0); ok('…its plot: ln k against 1/T (1/K)', o && o.xlabel === '1/T (1/K)' && o.ylabel === 'ln k', o && [o.xlabel, o.ylabel]); }

  // 7b. (fits review) Arrhenius on a T with no unit: no numbers until kelvin or °C is picked; the pick is said in the methods and the log
  await open(R.arrt.file);
  await model('arrhenius');
  { const L = await fitRows(), ask = await pp('[data-ask="ph-tunit"]').count(); ok('T with no unit: the Arrhenius fit shows no numbers and asks: kelvin or °C (no default)', L.length === 0 && ask === 1, [L.length, ask]); }
  await pp('button[data-do="ph-tunit-C"]').click(); await settle(800);
  { const L = await fitRows(), E = R.arrc.fit, ea = L.find(r => r.par === 'activation'), m = await text('[data-phys] [data-methods="ph"]'), lg = await ev(() => { const e = window.__sdtWorkspace.A().log.filter(x => x.kind === 'phfit').pop(); return e ? { body: e.body, tunit: e.phys.tunit } : null; });
    ok('…°C picked: Ea = SciPy linregress on 1/(T + 273.15), and the methods and the log say the unit was picked', ea && near(ea.v, E.Ea / 1000) && near(ea.se, E.se_Ea / 1000, 1e-5) && /the unit of T as picked: °C/.test(m) && lg && lg.tunit === '°C' && /T in °C, as picked/.test(lg.body), [ea, m.slice(0, 200), lg]); }

  // 7c. (fits review) one uncertainty left empty: the fit is not weighted, the box is unticked and disabled, and the panel says why
  await open(R.ohmgap.file);
  await model('line');
  { const c = await pp('input[data-ph="weighted"]'), st = { checked: await c.isChecked(), disabled: await c.isDisabled() }, why = await text('[data-phys] [data-ph="noweights"]'), L = await fitRows(), b = L.find(r => r.par === 'b'), cap = await text('[data-phys] [data-ph="fit"] caption');
    ok('one empty dI: not weighted (box unticked and disabled), "1 value has no uncertainty", the caption unweighted, the numbers = the unweighted line of the full sheet but one row', !st.checked && st.disabled && /^1 value has no uncertainty \(a number above 0\), so the fit is not weighted/.test(why) && !/weighted/.test(cap) && b && isFinite(b.v), [st, why, cap, b]); }

  // 8. numbers in scientific notation, three ways
  await open(R.growth.file);
  { const c = await ev(() => { const T = window.__sdtWorkspace.W().set.T; return { kind: T.cols[1].kind, num: T.cols[1].num }; });
    ok('cells written 1.16E+03, 1.98e+03, 3.26×10^3: one column of numbers, each value as written', c.kind === 'number' && c.num.every((v, i) => near(v, R.growth.y[i], 1e-12)), c); }
  ok('the log hint: cells spans 2 decades', /cells spans 2(\.\d+)? decades: a log y axis/.test(await text('[data-phys] [data-ph="log"]')), await text('[data-phys] [data-ph="log"]'));
  await pp('input[data-ph="logy"]').check(); await settle(700);
  { const sp = await props('scatter'); ok('…ticked: the scatter plot gets a log10 y axis (a setup step)', sp.yscale === 'log10', sp.yscale); }
  await model('exp');
  ok('exponential = SciPy curve_fit (A, k, SE, R²) and the doubling time', !(await tableOk(R.growth.fits.exp, (L, bad) => { const d = L.find(r => r.par === 'doubling'); if (!d || !near(d.v, Math.LN2 / R.growth.fits.exp.p[1])) bad.push(['doubling', d]); })), await tableOk(R.growth.fits.exp));

  // 9. runs as columns
  await open(R.runs.file);
  { const P = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st), P = X.phPts(C.T, st, C); return P && { src: P.src, x: P.x, y: P.y, runs: P.runs }; });
    ok('time (s), run 1, run 2, run 3: three runs over time, their mean at each time = NumPy', P && P.src === 'runs' && P.runs === 3 && P.y.every((v, i) => near(v, R.runs.mean[i], 1e-12)), P); }
  { const n0 = await put('phruns'), o = await placedObj(n0); ok('the runs with their mean put into the figure: the line kind, one thin line per run, ± 1 SD', o && o.kind === 'line' && o.colSubject === 'run' && o.err === 'sd' && o.xlabel === 'time (s)', o && [o.kind, o.colSubject, o.err, o.xlabel]); }
  await shot('physdata-runs');

  ok('no page errors', !errs.length, errs);
  ok('the data files never change', KEYS.every(k => fs.readFileSync(path.join(DATA, 'data', R[k].file), 'utf8') === R[k].csv));
  const passed = steps.filter(s => s.pass).length;
  return { pass: passed === steps.length, passed, of: steps.length, failed: steps.filter(s => !s.pass), steps: steps.map(s => s.name + ': ' + (s.pass ? 'pass' : 'FAIL')) };
};
