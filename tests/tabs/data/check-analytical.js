// The Data workspace's traces (item 78): a signal over an axis. A step file for the checks' Playwright runner (shot.js), at the tester's screen
// size (W=1366 H=768), on a fresh figures folder: it writes its own made-up data sets into data/ first. All data is made up. Real clicks and
// keys. The peaks shown are compared with ref-analytical.json (scipy.signal.find_peaks with prominence, made by make-ref-analytical.py), as
// the workspace prints them (4 significant digits). What each step proves:
// - a chromatogram (one column per sample, a gradient column) is read as a trace, said in one sentence, with the trace plot suggested first and
//   no "two measurements" read from two of its samples
// - peak labels at a prominence the user types: the peaks listed are SciPy's; the step is logged and undone with Undo; the file never changes
// - the trace placed in the open figure is the editor's kind "trace" with the second axis, and it follows a later change of the prominence and
//   of the layout (stacked)
// - an FTIR-like trace is drawn from high to low (wavenumbers) and says so; the user switches it back
// - the long form (x, signal, sample) is read with its samples
// (slice 2, calibration; ref-calibration.json from make-ref-calibration.py: scipy.stats.linregress, NumPy)
// - a made-up calibration (conc_ng_ml, peak_area) is read as two measurements, not as one column per group, and offered as a calibration;
//   nothing is computed until the user says so
// - Use as a calibration curve, then Show results: slope, intercept, R², residual SD, LOD = 3.3 σ / S and LOQ = 10 σ / S = the reference (as
//   printed, 4 significant digits), the rule named, the estimate sentence and the experimental-statistics line; logged once as kind calib
// - σ from the blanks: the limits change to the reference; the placed calibration plot follows (lim blank); Undo goes back; the file never changes
// (slice 3, mass spectra and matrices; ref-spectra.json from make-ref-spectra.py: NumPy, and matplotlib's color rule written out)
// - a made-up peak list (mz, measured, library) is read as a mass spectrum by the name mz, said in one sentence, with no trace, no two
//   measurements and the stick spectrum suggested first; the labeled peaks listed (m/z as written, intensity, relative) = NumPy
// - the number of labels is a setup step, undone and redone; the mirror plot placed in the open figure is the editor's kind "stick" with both
//   spectra, logged; it follows one spectrum / absolute and Undo; the file never changes
// - a made-up GC-IMS-shaped matrix is read as a matrix (40 × 60, 7 missing), not as a trace or one column per group; placed as the editor's
//   kind "heat" (2,393 cells colored, 7 crossed out); it follows the color map, a scale set by hand (the cells outside counted in the legend
//   text), the name of the column axis and the swapped axes, and Undo; the file never changes
// - a processing step (Savitzky–Golay 11, 3) added with clicks: the peaks listed = SciPy after savgol_filter, a setup step; the placed trace holds
//   the smoothed values and its legend text names the step; Undo takes it away in the panel and in the figure; the file never changes
// - at phone width (320 and 390 px) neither the trace, the calibration, the spectrum nor the matrix makes Home's main area or the tab wider than the screen
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-analytical.json'), 'utf8')), RC = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-calibration.json'), 'utf8')), RS = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-spectra.json'), 'utf8')), RP = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-processing.json'), 'utf8'));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { lc: 'made-up-chromatogram.csv', ir: 'made-up-ftir.csv', lo: 'made-up-trace-long.csv' }, SRC = { lc: REF.chromatogram.set, ir: REF.ftir.set, lo: REF.long.set };
  for (const k of Object.keys(SETS)) fs.copyFileSync(path.join(__dirname, SRC[k]), path.join(DATA, 'data', SETS[k]));
  const CAL = 'made-up-calibration.csv'; fs.copyFileSync(path.join(__dirname, RC.madeUp.set), path.join(DATA, 'data', CAL));
  const MS = 'made-up-ms.csv', GC = 'made-up-gcims.csv'; fs.copyFileSync(path.join(__dirname, RS.msWide.set), path.join(DATA, 'data', MS)); fs.copyFileSync(path.join(__dirname, RS.gcims.set), path.join(DATA, 'data', GC));
  const narrow = async (what) => { for (const w of [320, 390]) { await page.setViewportSize({ width: w, height: 844 }); await settle(600);
    const R = await ev(() => { const sec = document.querySelector('.sdt[data-tab="workspace"]'), m = document.getElementById('hmMain'), se = document.scrollingElement, mr = m.getBoundingClientRect(), pr = parseFloat(getComputedStyle(m).paddingRight) || 0, wide = [];
      for (const e of sec.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (!r.width || r.right <= mr.right - pr + 9) continue; let inBox = false; for (let p = e.parentElement; p && p !== sec; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowX !== 'visible' && o.overflowX !== 'clip' || o.position === 'fixed') { inBox = true; break; } } if (!inBox && getComputedStyle(e).position !== 'fixed') wide.push(e.tagName + '.' + String(e.className).slice(0, 30) + ' right ' + Math.round(r.right)); }
      return { sw: [se.scrollWidth - se.clientWidth, m.scrollWidth - m.clientWidth, sec.scrollWidth - sec.clientWidth], wide: wide.slice(0, 6) }; });
    ok(what + ' at ' + w + ' px: nothing wider than the screen (document, Home’s main area, the tab)', R.sw.every(x => x <= 1) && !R.wide.length, R); }
    await page.setViewportSize({ width: 1366, height: 768 }); await settle(500); };
  const N = v => Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : String(+v.toPrecision(4));
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  // (round wrap) a panel that is redrawn a moment later (a placed plot that follows logs a step, which redraws the panel) detaches the element
  // being scrolled to on a busy machine: scroll to the new one (3 more tries); any other error still ends the check
  const see = async s => { for (let i = 0; ; i++) { try { await q(s).scrollIntoViewIfNeeded({ timeout: 5000 }); return; } catch (e) { if (i >= 3 || !/not attached|detached/i.test(String(e))) throw e; await settle(300); } } };
  const prom = async v => { const f = q('input[data-trace="prom"]'); await f.fill(String(v)); await f.press('Tab'); await settle(600); };
  try {
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.traceOf === 'function', null, { timeout: 15000 });

    // ---------- a chromatogram: 3 samples and a gradient ----------
    await open(SETS.lc);
    const rd = await q('[data-trace-read]').textContent().catch(() => '');
    ok('a chromatogram read as a trace, in one sentence', rd === 'A trace: 3 samples (sample_a, sample_b, sample_c) over retention_time_min, with B_pct as a second axis (a gradient).', rd);
    ok('…not asked (the x is told by its name); no Two measurements panel; the plot suggested first is the trace; the jump bar names Trace', (await q('[data-ask="trace"]').count()) === 0 && (await q('[data-pan="xy"]').count()) === 0 && (await q('[data-sug="best"] li').first().getAttribute('data-kind')) === 'trace' && (await q('.dw-jump [data-jump="trace"]').count()) === 1);
    ok('…the panel lists what is not there yet (the SD of y-intercepts, a library match score for spectra, DIN 32645 …)', /LOD and LOQ from the standard deviation of y-intercepts;.*; a library match score for spectra;.*limits by DIN 32645 or by signal-to-noise\.$/.test(await q('[data-trace="not-yet"] p').textContent()));
    await prom(REF.chromatogram.prominence);
    const rows = await q('[data-trace-peaks] tbody tr').evaluateAll(t => t.map(r => [...r.children].map(c => c.textContent)));
    const want = []; for (const [nm, L] of Object.entries(REF.chromatogram.samples)) for (const p of L) want.push([nm, N(p.x), N(p.height), N(p.prom)]);
    ok('peak labels at a prominence of 50: the 18 peaks listed (x, height, prominence) = scipy.signal.find_peaks', JSON.stringify(rows) === JSON.stringify(want), { rows: rows.slice(0, 4), want: want.slice(0, 4) });
    ok('…with the experimental-statistics line and the rule in words', /Experimental statistics: not peer-reviewed yet\. Do not use them for publications\./.test(await q('[data-pan="trace"]').textContent()) && /The same rule as SciPy’s find_peaks with a prominence; no smoothing or baseline is applied first\./.test(await q('[data-pan="trace"]').textContent()));
    const st1 = (await A()).state.trace || {};
    ok('…kept as a setup step of the analysis; the file in data/ is unchanged byte for byte', st1.prom === '50' && fs.readFileSync(path.join(DATA, 'data', SETS.lc)).equals(fs.readFileSync(path.join(__dirname, SRC.lc))), st1);
    await q('button[data-do="undo"]').click(); await settle(500);
    ok('Undo takes the peak labels away again', (await q('[data-trace-peaks]').count()) === 0 && !((await A()).state.trace || {}).prom);
    await q('button[data-do="redo"]').click(); await settle(500);
    ok('Redo brings them back', (await q('[data-trace-peaks] tbody tr').count()) === 18);
    await q('button[data-do="plot-trace"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1);
    const o1 = await placedObj(0);
    ok('placed in the open figure as the editor’s kind trace: 4,503 rows (3 × 1,501), B_pct on the second axis, peaks at 50, x axis “retention time (min)”', !!o1 && o1.kind === 'trace' && o1.table.trim().split('\n').length === 4504 && o1.colGrad === 'B_pct' && o1.y2label === 'B (%)' && o1.peakProm === '50' && o1.xlabel === 'retention time (min)' && o1.layout === 'overlay' && o1.xrev === false, o1 && { kind: o1.kind, grad: o1.colGrad, p: o1.peakProm, x: o1.xlabel });
    const svg1 = await ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? drawDplot(o) : ''; }, o1.id);
    ok('…drawn with 3 lines, the dashed gradient and 18 peak labels', (svg1.match(/data-trace="/g) || []).length === 3 && /data-trace-grad/.test(svg1) && (svg1.match(/data-peak=/g) || []).length === 18, svg1.length);
    const L1 = (await A()).log.filter(e => e.kind === 'used');
    ok('…logged as put into the figure (trace: 3 samples over retention_time_min)', L1.length === 1 && /trace: 3 samples \(sample_a, sample_b, sample_c\) over retention_time_min/.test(L1[0].body), L1.map(e => e.body));
    await q('select[aria-label="Layout of the traces"]').selectOption('stack'); await settle(500);
    await prom(200);
    await page.waitForFunction(() => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[0].element); return o && o.layout === 'stack' && o.peakProm === '200'; }, null, { timeout: 8000 }).catch(() => {});
    const o2 = await placedObj(0), cap = await q('[data-caption="trace"]').textContent();
    ok('the placed trace follows: stacked, peaks at 200', o2.layout === 'stack' && o2.peakProm === '200', { layout: o2.layout, p: o2.peakProm });
    ok('…its legend text says the offset and the peak rule', /^Lines: 3 traces \(sample_a, sample_b, sample_c\) over retention_time_min; stacked: each trace drawn [0-9.]+ higher than the one before \(the y axis reads true for the first only\); labels: the retention_time_min of each local maximum with a prominence of at least 200 \(the rule of SciPy’s find_peaks\); dashed: B_pct on the right axis\.$/.test(cap), cap);
    await see('[data-relplot="trace"]'); await shot('trace-lc');

    // ---------- (slice 3) a processing step on the chromatogram ----------
    await prom(50);
    await q('select[aria-label="Processing step"]').selectOption('sg'); await settle(400);
    await q('input[data-proc="a"]').fill('11'); await q('input[data-proc="b"]').fill('3'); await q('button[data-do="proc-add"]').click(); await settle(800);
    const SGc = RP.cases.find(c => c.name === 'Savitzky-Golay 11, 3'), pr3 = await q('[data-trace-peaks] tbody tr').evaluateAll(t => t.map(r => [...r.children].map(c => c.textContent))).then(R => R.filter(r => r[0] === 'sample_a'));
    ok('Savitzky–Golay (window 11, degree 3) added with clicks: a setup step; the peaks of sample_a listed = scipy.signal.find_peaks after savgol_filter', JSON.stringify(((await A()).state.trace || {}).steps) === JSON.stringify([{ op: 'sg', w: 11, p: 3 }]) && (await q('[data-proc="list"] li').count()) === 1 && JSON.stringify(pr3) === JSON.stringify(SGc.peaks.map(p => ['sample_a', N(p.x), N(p.height), N(p.prom)])), { pr3, want: SGc.peaks.map(p => [N(p.x), N(p.height)]) });
    await page.waitForFunction(() => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[0].element); return o && o.peakProm === '50'; }, null, { timeout: 8000 }).catch(() => {});
    const yOf = o => { const L = o.table.split('\n'), h = L[0].split('\t'), r = L.find(l => l.split('\t')[2] === 'sample_a'); return r ? +r.split('\t')[1] : NaN; };
    const o3 = await placedObj(0), cp3 = await q('[data-caption="trace"]').textContent();
    ok('…the placed trace holds the smoothed values (its first point of sample_a = SciPy) and its legend text names the step', Math.abs(yOf(o3) - SGc.y[0]) <= 1e-9 * Math.max(1, Math.abs(SGc.y[0])) && /; processed: Savitzky–Golay smoothing \(window 11, degree 3\)/.test(cp3), { y: yOf(o3), want: SGc.y[0], cp3 });
    await q('button[data-do="undo"]').click(); await settle(700);
    await page.waitForFunction(() => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[0].element); return o && !/processed/.test(o.name || '') ; }, null, { timeout: 3000 }).catch(() => {});
    await settle(500);
    const o4 = await placedObj(0), y0 = +fs.readFileSync(path.join(__dirname, SRC.lc), 'utf8').split('\n')[1].split(',')[1];
    ok('Undo: no step in the panel or the analysis, and the placed trace has the values of the file again', (await q('[data-proc="list"]').count()) === 0 && !(((await A()).state.trace || {}).steps || []).length && yOf(o4) === y0, { y: yOf(o4), y0 });
    ok('…the file in data/ is unchanged byte for byte', fs.readFileSync(path.join(DATA, 'data', SETS.lc)).equals(fs.readFileSync(path.join(__dirname, SRC.lc))));

    // ---------- FTIR: wavenumbers high to low ----------
    await open(SETS.ir);
    const rd2 = await q('[data-trace-read]').textContent();
    ok('an FTIR-like trace: read, and drawn from high to low as is usual for wavenumbers (said)', rd2 === 'A trace: 2 samples (sample_1, sample_2) over wavenumber_cm-1. The x axis is drawn from high to low, as is usual for wavenumbers; you can switch it.' && (await q('input[data-trace="xrev"]').isChecked()), rd2);
    ok('…the preview’s legend text says so', /the x axis runs from high to low, as is usual for wavenumbers\.$/.test(await q('[data-caption="trace"]').textContent()));
    await q('input[data-trace="xrev"]').uncheck(); await settle(500);
    ok('switched to low to high: kept as a choice, the legend text no longer says high to low', ((await A()).state.trace || {}).xrev === 'off' && !/high to low/.test(await q('[data-caption="trace"]').textContent()));
    await prom(REF.ftir.prominence);
    const r2 = await q('[data-trace-peaks] tbody tr').evaluateAll(t => t.map(r => r.children[1].textContent)), w2 = []; for (const L of Object.values(REF.ftir.samples)) for (const p of L) w2.push(N(p.x));
    ok('its peaks at a prominence of 0.05 = scipy.signal.find_peaks (14)', JSON.stringify(r2) === JSON.stringify(w2), { r2, w2 });

    await see('[data-relplot="trace"]'); await shot('trace-ir');

    // ---------- the long form ----------
    await open(SETS.lo);
    const rd3 = await q('[data-trace-read]').textContent();
    ok('the long form (time_s, intensity, run) read with its 2 samples', rd3 === 'A trace: intensity of 2 samples (run_1, run_2, in run) over time_s.', rd3);
    await see('[data-relplot="trace"]'); await shot('trace-long');
    await open(SETS.lc); await see('[data-pan="trace"]'); await narrow('the trace panel');

    // ---------- (slice 2) a calibration curve with LOD and LOQ ----------
    await open(CAL);
    ok('a made-up calibration read as two measurements (peak_area against conc_ng_ml), not as one column per group, and offered as a calibration; no Calibration panel yet',
      (await q('[data-xy-read]').count()) === 1 && /peak_area \(y\) against conc_ng_ml \(x\)/.test(await q('[data-xy-read]').textContent()) && (await q('[data-ask="cal"]').count()) === 1 && /This looks like a calibration: conc_ng_ml a concentration, peak_area a signal\./.test(await q('[data-ask="cal"]').textContent()) && (await q('[data-pan="cal"]').count()) === 0 && (await A()).state.shape !== 'wide');
    await q('button[data-do="cal-on"]').click(); await settle(600);
    ok('Use as a calibration curve: the Calibration panel (18 rows, 6 concentrations, 3 blanks at 0), asking to press Show results; the jump bar names it; kept as a setup step',
      (await q('[data-pan="cal"]').count()) === 1 && /18 rows, every row a point \(replicates included\), 6 concentrations, 3 blanks at 0\./.test(await q('[data-cal-read]').textContent()) && (await q('[data-pan="cal"] .dw-stale').count()) === 1 && (await q('.dw-jump [data-jump="cal"]').count()) === 1 && ((await A()).state.cal || {}).on === true);
    const nLog0 = (await A()).log.filter(e => e.kind === 'calib').length;
    await q('button[data-do="cal-show"]').click(); await settle(700);
    const cell = async k => (await q('[data-cal-res] tr[data-stat="' + k + '"] td:nth-child(2)').textContent().catch(() => '')).trim(), M = RC.madeUp.resid;
    const got = { slope: await cell('slope'), icpt: await cell('intercept'), r2: await cell('r²'), sres: await cell('residual'), lod: await cell('lod'), loq: await cell('loq') };
    ok('Show results: slope, intercept (± SE), R², residual SD, LOD = 3.3 σ / S and LOQ = 10 σ / S = scipy.stats.linregress / NumPy (as printed)',
      got.slope === N(M.slope) + ' ± ' + N(M.seSlope) + ' SE' && got.icpt === N(M.intercept) + ' ± ' + N(M.seIntercept) + ' SE' && got.r2 === N(M.r2) && got.sres === N(M.sres) && got.lod === N(M.lod) && got.loq === N(M.loq), { got, want: [N(M.slope), N(M.intercept), N(M.r2), N(M.sres), N(M.lod), N(M.loq)] });
    const pc = await q('[data-pan="cal"]').textContent();
    ok('…the rule named as it is (ICH Q2(R2), 3.2.3.3; σ = the residual standard deviation, S = the slope), the limits called estimates to be confirmed near the limits, the experimental-statistics line',
      /LOD = 3\.3 σ \/ S and LOQ = 10 σ \/ S \(ICH Q2\(R2\), 3\.2\.3\.3\), with S = the slope and σ = the residual standard deviation of the line \(n − 2 degrees of freedom\)\./.test(pc) && /Limits from a calibration line are estimates: the guideline asks for them to be confirmed by analyzing samples at or near the limits\./.test(pc) && /Experimental statistics: not peer-reviewed yet\. Do not use them for publications\./.test(pc), pc.slice(0, 300));
    const L2 = (await A()).log.filter(e => e.kind === 'calib');
    ok('…logged once as a calibration result (kind calib) with the limits', L2.length === nLog0 + 1 && /LOD = 3\.3 σ \/ S = 0\.3101, LOQ = 10 σ \/ S = 0\.9397 \(ICH Q2\(R2\) 3\.2\.3\.3; σ = the residual SD of the line\)/.test(L2[L2.length - 1].body), L2.map(e => e.body));
    await q('button[data-do="cal-show"]').click(); await settle(400);
    ok('…shown again: not logged a second time', (await A()).log.filter(e => e.kind === 'calib').length === nLog0 + 1);
    await q('button[data-do="plot-calib"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.some(p => p.kind === 'calib'), null, { timeout: 8000 }).catch(() => {});
    const pi = (await A()).placed.findIndex(p => p.kind === 'calib'), oc = pi >= 0 ? await placedObj(pi) : null;
    ok('placed in the open figure as the editor’s kind calib: 18 points, σ = the residual SD, axes “conc (ng/ml)”-style labels from the names', !!oc && oc.kind === 'calib' && oc.lim === 'resid' && oc.table.trim().split('\n').length === 19 && oc.colX === 'conc_ng_ml' && oc.colY === 'peak_area', oc && { kind: oc.kind, lim: oc.lim, xl: oc.xlabel });
    const svgc = await ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? drawDplot(o) : ''; }, oc && oc.id);
    ok('…drawn with the line, 18 points and the two limits (LOD 0.3101, LOQ 0.9397)', /data-calib-line/.test(svgc) && /data-calib-points="18"/.test(svgc) && /LOD 0\.3101/.test(svgc) && /LOQ 0\.9397/.test(svgc), svgc.length);
    await q('select[aria-label="Standard deviation for the limits"]').selectOption('blank'); await settle(600);
    await page.waitForFunction(i => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); return o && o.lim === 'blank'; }, pi, { timeout: 8000 }).catch(() => {});
    const ob = await placedObj(pi); await q('button[data-do="cal-show"]').click(); await settle(600);
    const B = RC.madeUp.blank;
    ok('σ = the SD of the 3 blanks: LOD and LOQ = the reference; the placed plot follows (lim blank)', ob.lim === 'blank' && (await cell('lod')) === N(B.lod) && (await cell('loq')) === N(B.loq) && /SD of the blanks/.test(await q('[data-cal-res]').textContent()), { lim: ob.lim, lod: await cell('lod'), want: N(B.lod) });
    await q('button[data-do="undo"]').click(); await settle(600);
    await page.waitForFunction(i => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); return o && o.lim === 'resid'; }, pi, { timeout: 8000 }).catch(() => {});
    ok('Undo goes back to the residual SD, and the placed plot with it', ((await A()).state.cal || {}).sig === 'resid' && (await placedObj(pi)).lim === 'resid');
    ok('…the file in data/ is unchanged byte for byte', fs.readFileSync(path.join(DATA, 'data', CAL)).equals(fs.readFileSync(path.join(__dirname, RC.madeUp.set))));
    await see('[data-relplot="calib"]'); await shot('calibration');
    await see('[data-pan="cal"]'); await narrow('the calibration panel');

    // ---------- (slice 3) a mass spectrum: sticks, the mirror plot ----------
    await open(MS);
    const rs = await q('[data-spec-read]').textContent().catch(() => '');
    ok('a made-up peak list read as a mass spectrum by the name mz, in one sentence (42 peaks, the blank cells read as no peak)', rs === 'A mass spectrum: 2 spectra (measured, library) over mz. 42 peaks (6 blank cells read as no peak there).', rs);
    ok('…no Trace or Two measurements panel, not one column per group; the plot suggested first is the stick spectrum; the jump bar names Mass spectrum', (await q('[data-pan="trace"]').count()) === 0 && (await q('[data-pan="xy"]').count()) === 0 && (await A()).state.shape !== 'wide' && (await q('[data-sug="best"] li').first().getAttribute('data-kind')) === 'stick' && (await q('.dw-jump [data-jump="spec"]').count()) === 1);
    const raw = new Map(fs.readFileSync(path.join(__dirname, RS.msWide.set), 'utf8').trim().split('\n').slice(1).map(l => l.split(',')[0]).map(t => [+t, t]));
    const specRows = k => { const w = []; for (const nm of ['measured', 'library']) { const R = RS.msWide.spectra[nm]; for (const i of R.labelIdx[k]) w.push([nm, raw.get(R.mz[i]), N(R.intensity[i]), N(R.relative[i])]); } return w; };
    const sr = await q('[data-spec-peaks] tbody tr').evaluateAll(t => t.map(r => [...r.children].map(c => c.textContent)));
    ok('the labeled peaks: the 5 most intense of each spectrum, m/z as written, intensity and relative intensity = NumPy (as printed)', JSON.stringify(sr) === JSON.stringify(specRows('5')), { sr: sr.slice(0, 3), want: specRows('5').slice(0, 3) });
    const sp0 = await q('[data-pan="spec"]').textContent();
    ok('…with the experimental-statistics line, the rule in words, and no match score said', /Experimental statistics: not peer-reviewed yet\. Do not use them for publications\./.test(sp0) && /each intensity × 100 \/ the largest intensity of its spectrum \(its base peak\)/.test(sp0) && /No match score is computed between the two spectra/.test(sp0), sp0.slice(0, 300));
    { const f = q('input[data-spec="labN"]'); await f.fill('3'); await f.press('Tab'); await settle(600); }
    ok('labels on the 3 most intense: a setup step, the list = NumPy', ((await A()).state.spec || {}).labN === '3' && JSON.stringify(await q('[data-spec-peaks] tbody tr').evaluateAll(t => t.map(r => [...r.children].map(c => c.textContent)))) === JSON.stringify(specRows('3')));
    await q('button[data-do="undo"]').click(); await settle(500);
    ok('Undo: 5 labels again', (await q('[data-spec-peaks] tbody tr').count()) === 10 && !((await A()).state.spec || {}).labN);
    await q('button[data-do="redo"]').click(); await settle(500);
    ok('Redo: 3', (await q('[data-spec-peaks] tbody tr').count()) === 6);
    const np0 = ((await A()).placed || []).length;
    await q('button[data-do="plot-stick"]').click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, np0, { timeout: 8000 }).catch(() => {});
    const si = ((await A()).placed || []).findIndex(p => p.kind === 'stick'), os = si >= 0 ? await placedObj(si) : null;
    ok('placed in the open figure as the editor’s kind stick: a mirror plot of both spectra (42 peaks), 3 labels, relative, x “m/z”', !!os && os.kind === 'stick' && os.mirror === true && os.labN === '3' && os.yrel === 'rel' && os.table.trim().split('\n').length === 43 && os.xlabel === 'm/z' && os.order === 'measured\nlibrary', os && { kind: os.kind, m: os.mirror, l: os.labN });
    const svgs = await ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? drawDplot(o) : ''; }, os && os.id);
    ok('…drawn with both spectra, the zero line and 6 labels; logged as put in (spectrum: measured above, library below)', (svgs.match(/data-stick="/g) || []).length === 2 && /data-stick-zero/.test(svgs) && (svgs.match(/data-stick-label=/g) || []).length === 6 && (await A()).log.some(e => e.kind === 'used' && /spectrum: measured above, library below over mz, relative, 3 labels/.test(e.body)), svgs.length);
    await q('select[aria-label="Draw the spectrum as"]').selectOption('off'); await settle(600);
    await page.waitForFunction(i => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); return o && o.mirror === false; }, si, { timeout: 8000 }).catch(() => {});
    ok('one spectrum: the placed plot follows (no mirror, the measured spectrum only)', (await placedObj(si)).mirror === false && (await placedObj(si)).table.trim().split('\n').length === 25);
    await q('select[aria-label="Intensity scale"]').selectOption('abs'); await settle(600);
    await page.waitForFunction(i => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); return o && o.yrel === 'abs'; }, si, { timeout: 8000 }).catch(() => {});
    ok('…absolute: the placed plot follows, its legend text says so', (await placedObj(si)).yrel === 'abs' && /intensity as in the table/.test(await q('[data-caption="stick"]').textContent()));
    await q('button[data-do="undo"]').click(); await settle(500); await q('button[data-do="undo"]').click(); await settle(600);
    await page.waitForFunction(i => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); return o && o.mirror === true && o.yrel === 'rel'; }, si, { timeout: 8000 }).catch(() => {});
    ok('Undo twice: the mirror plot, relative, in the panel and in the figure', (await placedObj(si)).mirror === true && (await placedObj(si)).yrel === 'rel' && (await q('select[aria-label="Spectrum drawn below"]').count()) === 1);
    ok('…the file in data/ is unchanged byte for byte', fs.readFileSync(path.join(DATA, 'data', MS)).equals(fs.readFileSync(path.join(__dirname, RS.msWide.set))));
    await see('[data-relplot="stick"]'); await shot('spectrum-mirror');
    await see('[data-pan="spec"]'); await narrow('the mass spectrum panel');

    // ---------- (slice 3) a matrix: the heat map ----------
    await open(GC);
    const rm = await q('[data-mat-read]').textContent().catch(() => '');
    ok('a made-up GC-IMS-shaped matrix read as a matrix, in one sentence', rm === 'A matrix: 40 rows (row headers in retention_time_s) × 60 columns (headers from 7 to 9.95); 2,400 cells, 7 missing.', rm);
    ok('…no Trace panel, not one column per group; the heat map suggested first; the jump bar names Matrix', (await q('[data-pan="trace"]').count()) === 0 && (await A()).state.shape !== 'wide' && (await q('[data-sug="best"] li').first().getAttribute('data-kind')) === 'heat' && (await q('.dw-jump [data-jump="mat"]').count()) === 1);
    const np1 = ((await A()).placed || []).length;
    await q('button[data-do="plot-heat"]').click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, np1, { timeout: 8000 }).catch(() => {});
    const hi = ((await A()).placed || []).findIndex(p => p.kind === 'heat'), oh = hi >= 0 ? await placedObj(hi) : null;
    const svgh = await ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? drawDplot(o) : ''; }, oh && oh.id);
    ok('placed as the editor’s kind heat: the 40 × 60 matrix, viridis; 2,393 cells colored, 7 crossed out, the color bar and the missing key; logged', !!oh && oh.kind === 'heat' && oh.cmap === 'viridis' && oh.table.trim().split('\n').length === 41 && /data-heat-cells="2393"/.test(svgh) && /data-heat-missing="7"/.test(svgh) && /data-heat-bar="viridis"/.test(svgh) && /data-heat-misskey="7"/.test(svgh) && (await A()).log.some(e => e.kind === 'used' && /matrix: 40 × 60, viridis/.test(e.body)), oh && { kind: oh.kind, cmap: oh.cmap });
    const follow = (i, f) => page.waitForFunction(([i, f]) => { const A = window.__sdtWorkspace.A(), o = fig.get().objects.find(x => x.id === A.placed[i].element); return o && new Function('o', 'return ' + f)(o); }, [i, f], { timeout: 8000 }).catch(() => {});
    await q('select[aria-label="Color map"]').selectOption('cividis'); await settle(600); await follow(hi, "o.cmap === 'cividis'");
    ok('cividis: the placed heat map follows', (await placedObj(hi)).cmap === 'cividis');
    await q('button[data-do="undo"]').click(); await settle(600); await follow(hi, "o.cmap === 'viridis'");
    ok('Undo: viridis again, in the figure too', (await placedObj(hi)).cmap === 'viridis' && !((await A()).state.mat || {}).cmap);
    for (const [k, v] of [['zmin', '0'], ['zmax', '30'], ['xname', 'drift time (ms)']]) { const f = q('input[data-mat="' + k + '"]'); await f.fill(v); await f.press('Tab'); await settle(600); }
    await follow(hi, "o.zmin === '0' && o.zmax === '30' && o.xlabel === 'drift time (ms)'");
    const lim = RS.gcims.limits, ch = await q('[data-caption="heat"]').textContent();
    ok('a scale from 0 to 30 and the column axis named: the placed plot follows; the legend text counts the ' + (lim.below + lim.above) + ' cells outside the scale (NumPy)', (await placedObj(hi)).zmin === '0' && (await placedObj(hi)).zmax === '30' && (await placedObj(hi)).xlabel === 'drift time (ms)' && new RegExp('from 0 to 30 \\(set by hand\\); ' + (lim.below + lim.above) + ' cells outside the scale drawn in its end colors').test(ch), ch);
    await q('input[data-mat="trans"]').check(); await settle(600); await follow(hi, 'o.htrans === true');
    ok('rows along x: the placed plot follows, the axis labels swap', (await placedObj(hi)).htrans === true && (await placedObj(hi)).xlabel === 'retention time (s)' && (await placedObj(hi)).ylabel === 'drift time (ms)');
    ok('…the file in data/ is unchanged byte for byte', fs.readFileSync(path.join(DATA, 'data', GC)).equals(fs.readFileSync(path.join(__dirname, RS.gcims.set))));
    await see('[data-relplot="heat"]'); await shot('heatmap');
    await see('[data-pan="mat"]'); await narrow('the matrix panel');

    // ---------- (D24, 2026-12-05) a matrix whose column headers are names: a quiet button, never automatic ----------
    const NM = 'made-up-named-matrix.csv', NMT = 'gene,ctrl_1,ctrl_2,treated_1,treated_2\nmadeup_a,1.2,1.4,3.1,2.9\nmadeup_b,0.4,0.5,0.6,\nmadeup_c,2.2,2.0,0.9,1.1\nmadeup_d,1.0,1.1,1.0,0.9\nmadeup_e,3.3,3.0,4.2,4.4\nmadeup_f,0.1,0.2,0.1,0.3\n';
    fs.writeFileSync(path.join(DATA, 'data', NM), NMT);
    await open(NM);
    ok('D24: a table with row headers and named columns of numbers is not read as a matrix by itself; a quiet "Draw as a heat map" is offered', (await q('[data-pan="mat"]').count()) === 0 && (await q('[data-ask="mat-quiet"] button[data-do="mat-on"]').count()) === 1 && !((await A()).state.mat || {}).on);
    await q('button[data-do="mat-on"]').click(); await settle(700);
    const rn = await q('[data-mat-read]').textContent().catch(() => '');
    ok('D24: "Draw as a heat map": the Matrix panel reads it, columns named and in the order of the table; a setup step; no Two measurements panel, no offer any more', rn === 'A matrix: 6 rows (row headers in gene) × 4 columns (named ctrl_1, ctrl_2, treated_1, treated_2, drawn in the order of the table); 24 cells, 1 missing.' && ((await A()).state.mat || {}).on === true && (await q('[data-pan="xy"]').count()) === 0 && (await q('[data-ask="mat-quiet"]').count()) === 0 && /The columns are named, not numbers/.test(await q('[data-pan="mat"]').textContent()) && !/read as numbers/.test(await q('[data-pan="mat"]').textContent()), rn);
    const np2 = ((await A()).placed || []).length;
    await q('button[data-do="plot-heat"]').click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, np2, { timeout: 8000 }).catch(() => {});
    const hn = ((await A()).placed || []).length - 1, onm = await placedObj(hn), svgn = await ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? drawDplot(o) : ''; }, onm && onm.id);
    ok('D24: placed as the editor’s kind heat: 23 cells colored, 1 crossed out, the color bar; the columns evenly spaced (said in the legend text)', !!onm && onm.kind === 'heat' && /data-heat-cells="23"/.test(svgn) && /data-heat-missing="1"/.test(svgn) && /data-heat-bar="viridis"/.test(svgn) && /columns evenly spaced/.test(await q('[data-caption="heat"]').textContent().catch(() => '')), onm && { kind: onm.kind, cells: (/data-heat-cells="(\d+)"/.exec(svgn) || [])[1] });
    await q('button[data-do="mat-off"]').click(); await settle(600);
    ok('D24: "Not a heat map" takes it back to the offer', (await q('[data-pan="mat"]').count()) === 0 && (await q('button[data-do="mat-on"]').count()) === 1);
    await q('button[data-do="undo"]').click(); await settle(600);
    ok('D24: Undo: the heat map again; the file in data/ is unchanged byte for byte', (await q('[data-pan="mat"]').count()) === 1 && fs.readFileSync(path.join(DATA, 'data', NM), 'utf8') === NMT);
    await see('[data-pan="mat"]'); await shot('heatmap-named');
  } catch (e) { ok('the steps ran to the end', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass).map(s => s.name);
  return { pass: !failed.length, passed: steps.length - failed.length, of: steps.length, failed, steps };
};
