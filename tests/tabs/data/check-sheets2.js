// The recording sheets in Data, phase 3 (item 80, 2026-12-07). A step file for the checks' Playwright runner (shot.js), at the tester's screen
// size (W=1366 H=768), on a fresh figures folder and a fresh browser. All data is made up. Real clicks.
// What each step proves:
// - the page lists ten sheets (a dose–response and a standard curve added) and says what is still not there
// - the dose–response sheet: sample_id, dose_<unit>, the response, note; the doses filled in (each dose once per replicate), the response blank,
//   the marker lines with the units; too few doses (or a span under 10-fold) are said; a filled copy, added through Data's own add, reads as two
//   measurements with no question and is offered the dose–response curve, which then fits (EC50 shown)
// - the standard-curve sheet: sample_id, conc_<unit>, the signal, note; standards STD… with their concentration, unknowns U… with it blank; filled
//   with the made-up values of fixture-stdcurve-made-up.csv it reads with no question, is offered the calibration line, and shows the line, LOD
//   and LOQ and each unknown's concentration read off the line as NumPy gives them (ref-sheets.json), with the ones outside the standards or
//   below the LOD or LOQ said
// - a lifespan scoring count table (fixture-scoring-counts-made-up.csv) is read as survival: the counts expanded to one row per animal,
//   the parts of censored not counted again, said plainly in the reading; no question; survival curves suggested; median survival with its
//   interval and the log-rank test as SciPy and statsmodels give them; the file itself unchanged
// - the .xlsx download: a well-formed workbook (zip, parts, content types, relationships, XML, cells: check-sheet-xlsx.py, Python's standard
//   library), its cells the CSV's (the marker lines on top, the formula guard), and a filled copy added through Data reads back as the same table
//   as its CSV, with the same marker lines in the log and no question; IDs with leading zeros (007) in a text column stay text cells (bug round 11)
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, OUT = process.env.OUT, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const txt = async s => (await q(s).count()) ? (await q(s).first().textContent()) : '';
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-sheets.json'), 'utf8'));
  const N = v => Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : String(+v.toPrecision(4));   // the workspace's number format (4 digits)
  const P = p => p < 1e-4 ? 'p < 0.0001' : 'p = ' + (p >= 0.9995 ? '1.0' : p.toPrecision(2));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const COUNTS = 'made-up-scoring-counts.csv';
  fs.copyFileSync(path.join(__dirname, 'fixture-scoring-counts-made-up.csv'), path.join(DATA, 'data', COUNTS));
  page.setDefaultTimeout(10000);
  const toSheets = async () => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('.dw-bar button[data-do="sheets"]').click(); await page.waitForSelector('.sdt[data-tab="workspace"] [data-pan="sheet-out"]'); await settle(300); };
  const pick = async k => { await q('[data-sheet="' + k + '"]').click(); await settle(300); };
  const setF = async (f, v) => { const L = q('[data-f="' + f + '"]'); if ((await L.evaluate(e => e.tagName)) === 'SELECT') await L.selectOption(v); else { await L.fill(String(v)); await L.press('Tab'); } await settle(250); };
  const download = async (act, name) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), q('[data-do="' + act + '"]').click()]); const p = path.join(OUT, 'sheets3-' + (name || d.suggestedFilename())); await d.saveAs(p); return { name: d.suggestedFilename(), path: p }; };
  const rowsOf = file => { const L = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean); let i = 0; while (i < L.length && /^# /.test(L[i])) i++; const R = L.slice(i).map(l => l.split(',')); R.marks = L.slice(0, i); return R; };
  const csv = R => (R.marks || []).map(m => m + '\n').join('') + R.map(r => r.join(',')).join('\n') + '\n';
  const addFile = async (name, buffer, mimeType) => {
    await ev(() => window.__sdtWorkspace.list()); await settle(500);
    await q('.dw-bar input[type=file][accept^=".csv,.tsv,.txt,.xlsx"]').setInputFiles({ name, mimeType: mimeType || 'text/csv', buffer });
    await page.waitForSelector('.sdt[data-tab="workspace"] [data-n="' + name.replace(/\.xlsx$/, '.csv') + '"]', { timeout: 10000 }); await settle(300);
  };
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(600); };
  const asked = async () => (await q('[data-guide-auto]').count()) + (await q('[data-pan="guide"]').count());
  const reading = () => txt('[data-pan="groups"] .dw-read-s');
  const xlsxCheck = file => JSON.parse(execFileSync('python3', ['-I', path.join(__dirname, 'check-sheet-xlsx.py'), file], { encoding: 'utf8' }));
  const tableOf = () => ev(() => { const T = window.__sdtWorkspace.W().set.T; return { head: T.head, cols: T.cols.map(c => c.raw.map(v => v == null ? '' : String(v))) }; });
  try {
    await ev(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (these steps read the panels of All options; check-sheets.js covers the calm view)
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- the page ----------
    await toSheets();
    const kinds = await q('.dw-kind').evaluateAll(L => L.map(b => b.dataset.sheet));
    ok('the sheets page: ten sheets (phase 3 adds a dose–response and a standard curve), and what is still not there', kinds.join() === 'groups,paired,time,survival,counts,xy,plate,reps,dose,calib' && (await txt('[data-note="sheets-not-yet"]')) === 'Not here yet: a sheet for a questionnaire (its items are named per study).', { kinds, nyet: await txt('[data-note="sheets-not-yet"]') });

    // ---------- the dose–response sheet ----------
    await pick('dose');
    ok('dose–response: the CSV columns shown are sample_id, dose_uM, viability_pct, note, and the made-up check says it reads with no question and is offered the dose–response curve', (await txt('[data-sheet-cols]')) === 'sample_id, dose_uM, viability_pct, note' && (await q('[data-sheet-check="ok"][data-sheet-offer="dose"]').count()) === 1 && /offers the dose–response curve \(dose_uM against viability_pct/.test(await txt('[data-sheet-check="ok"]')), [await txt('[data-sheet-cols]'), await txt('[data-sheet-check]')]);
    await shot('sheets-dose');
    let D = await download('sheet-csv'), R = rowsOf(D.path);
    ok('…the CSV: header exactly “sample_id,dose_uM,viability_pct,note”; 18 rows (6 doses × 3 replicates), the doses filled in (0 … 100), every response blank; the marker lines give the units', R[0].join(',') === 'sample_id,dose_uM,viability_pct,note' && R.length === 19 && R[1].join(',') === 'S01,0,,' && R[4].join(',') === 'S04,0.01,,' && R[18].join(',') === 'S18,100,,' && R.slice(1).every(r => r[2] === '') && R.marks[0] === '# SiliCoDraw recording sheet: dose (version 1)' && R.marks.includes('# Units: dose (µM) / viability (%)') && D.name === 'sheet-dose-viability-pct.csv', { head: R[0], n: R.length, r1: R[1], marks: R.marks });
    await setF('doses', '0, 1, 2, 5');
    ok('…with too few doses (three above 0, 5-fold) the page says the curve would not be offered by itself; the sheet is still made', /5 or more doses above 0 span 10-fold or more/.test(await txt('[data-sheet-note]')) && (await q('[data-sheet-check="no-offer"]').count()) === 1 && !(await q('[data-do="sheet-csv"]').isDisabled()), [await txt('[data-sheet-note]'), await txt('[data-sheet-check]')]);
    await setF('doses', '0, 0.01, 0.1, x');
    ok('…a dose that is no number is refused with the reason, nothing to download', /^Give each dose as a number of 0 or more/.test(await txt('[data-sheet-err]')) && (await q('[data-do="sheet-csv"]').isDisabled()), await txt('[data-sheet-err]'));
    await setF('doses', '0, 0.01, 0.1, 1, 10, 100');
    { let s = 5; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const F = R.map((r, i) => i === 0 ? r : [r[0], r[1], (6 + 92 / (1 + Math.pow(+r[1] / 0.8, 1.1)) + 5 * rnd()).toFixed(1), i === 4 ? 'edge well' : '']); F.marks = R.marks;
      await addFile('made-up-sheet-dose.csv', Buffer.from(csv(F), 'utf8')); }
    await open('made-up-sheet-dose.csv');
    ok('dose–response, filled and added: two measurements read (dose_uM x, viability_pct y) with no question, and the dose–response curve offered (“This looks like a dose–response”)', (await asked()) === 0 && (await q('[data-xy-read]').count()) === 1 && /viability_pct \(y\) against dose_uM \(x\)/.test(await txt('[data-xy-read]')) && (await q('[data-ask="dose"]').count()) === 1 && /This looks like a dose–response: dose_uM holds 5 doses from 0\.01 to 100/.test(await txt('[data-ask="dose"]')), { read: await txt('[data-xy-read]'), ask: await txt('[data-ask^="dose"]') });
    await q('[data-do="dose-on"]').click(); await settle(500);
    await q('[data-do="dose-show"]').click(); await settle(700);
    { const t = await q('[data-pan="dose"]').innerText().catch(() => '');
      ok('…the curve fits: EC50 shown, and dose 0 left out of the log axis and said', /EC50|IC50/.test(t) && /\b3 rows? at dose 0|dose 0/.test(t), t.slice(0, 900)); }
    await shot('sheets-dose-read');

    // ---------- the standard-curve sheet ----------
    await toSheets(); await pick('calib'); await setF('nunk', 6);
    ok('standard curve: the CSV columns shown are sample_id, conc_ng_ml, peak_area, note; checked with made-up values: read with no question, offered the calibration line, the 6 unknowns read off the line', (await txt('[data-sheet-cols]')) === 'sample_id, conc_ng_ml, peak_area, note' && (await q('[data-sheet-check="ok"][data-sheet-offer="cal"]').count()) === 1 && /calibration line with LOD and LOQ \(peak_area against conc_ng_ml\), and reads the 6 unknowns off the line\./.test(await txt('[data-sheet-check="ok"]')), [await txt('[data-sheet-cols]'), await txt('[data-sheet-check]')]);
    await shot('sheets-calib');
    D = await download('sheet-csv'); R = rowsOf(D.path);
    const SC = rowsOf(path.join(__dirname, 'fixture-stdcurve-made-up.csv'));
    ok('…the CSV: header exactly “sample_id,conc_ng_ml,peak_area,note”; 12 standards (STD01–STD12, 6 concentrations × 2) with their concentration, 6 unknowns (U01–U06) with it blank, every signal blank; the same ids and concentrations as the made-up filled fixture', R[0].join(',') === 'sample_id,conc_ng_ml,peak_area,note' && R.length === 19 && R[1].join(',') === 'STD01,0,,' && R[12].join(',') === 'STD12,10,,' && R[13].join(',') === 'U01,,,' && R[18].join(',') === 'U06,,,' && R.slice(1).every((r, i) => r[0] === SC[i + 1][0] && r[1] === SC[i + 1][1]) && R.marks.includes('# Units: conc (ng/mL)') && D.name === 'sheet-calib-peak-area.csv', { head: R[0], n: R.length, rows: R.slice(1, 3), marks: R.marks });
    { const F = R.map((r, i) => i === 0 ? r : [r[0], r[1], SC[i][2], SC[i][3]]); F.marks = R.marks; await addFile('made-up-sheet-calib.csv', Buffer.from(csv(F), 'utf8')); }
    await open('made-up-sheet-calib.csv');
    ok('standard curve, filled with the fixture’s values and added: two measurements read with no question, the calibration offered (“This looks like a calibration”)', (await asked()) === 0 && (await q('[data-ask="cal"]').count()) === 1 && /This looks like a calibration: conc_ng_ml a concentration, peak_area a signal/.test(await txt('[data-ask="cal"]')), await txt('[data-ask^="cal"]'));
    await q('[data-do="cal-on"]').click(); await settle(500);
    ok('…the calibration panel says 12 rows are the line and the 6 rows with a signal and no concentration are unknowns, read off the line', /12 rows, every row a point \(replicates included\), 6 concentrations, 2 blanks at 0; 6 rows with a signal and no concentration: unknowns, read off the line with the results\./.test(await txt('[data-cal-read]')), await txt('[data-cal-read]'));
    await q('[data-do="cal-show"]').click(); await page.waitForSelector('.sdt[data-tab="workspace"] [data-cal-res]', { timeout: 8000 }).catch(() => {}); await settle(500);
    { const E = REF.stdcurve, stat = async k => { const t = await q('[data-cal-res] tr[data-stat="' + k + '"] td').allTextContents(); return t[1] || ''; };
      const sl = await stat('slope'), ic = await stat('intercept'), lod = await stat('lod'), loq = await stat('loq');
      ok('…the line, LOD and LOQ as NumPy gives them (slope ' + N(E.slope) + ', intercept ' + N(E.intercept) + ', LOD ' + N(E.lod) + ', LOQ ' + N(E.loq) + ')', sl.startsWith(N(E.slope) + ' ±') && ic.startsWith(N(E.intercept) + ' ±') && lod === N(E.lod) && loq === N(E.loq), { sl, ic, lod, loq });
      const U = await q('[data-cal-unk] tbody tr').evaluateAll(L => L.map(tr => [...tr.children].map(td => td.textContent).concat(tr.getAttribute('data-unk'))));
      const want = E.unknowns.map(u => [u.id, N(u.signal), N(u.conc), { outside: 'outside the standards: extrapolated', lod: 'below the LOD', loq: 'below the LOQ: not quantified reliably', '': '' }[u.flag], u.flag || 'in']);
      ok('…each of the 6 unknowns read off the line as NumPy gives it ((signal − intercept) / slope), with U05 said to be outside the standards, U01 below the LOQ and U06 below the LOD', JSON.stringify(U) === JSON.stringify(want), { U, want });
      ok('…the methods say how the unknowns were read', /Unknowns \(6 rows with a signal and no concentration\) read off the line: concentration = \(signal − intercept\) \/ slope\./.test(await txt('[data-methods="cal"]')), await txt('[data-methods="cal"]')); }
    await q('[data-cal="unknowns"]').scrollIntoViewIfNeeded().catch(() => {});
    await shot('sheets-calib-read');

    // ---------- a scoring count table, read as survival ----------
    const sha0 = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(DATA, 'data', COUNTS))).digest('hex');
    await open(COUNTS);
    { const K = REF.counts, rs = await reading(), st = (await A()).state;
      const want = '150 survival times (day) in 2 groups (control 75, treated 75), with dead as the event: ' + K.deaths + ' died, ' + (K.animals - K.deaths) + ' censored (still alive or lost at their last time); the animals of 6 plates are pooled within each group; the file counts the animals found dead and censored on each plate and day (' + K.rows + ' rows): read as one row per animal, 150 animals (' + K.deaths + ' dead, ' + (K.animals - K.deaths) + ' censored on their day), as the editor’s Kaplan–Meier plot reads it; censored_bagged, censored_lost, censored_end are parts of censored, not counted again; date not used.';
      ok('the scoring count table is read as survival, said plainly: the counts expanded to 150 animals (the parts of censored not counted again, the date not used), the plates pooled, with no question', rs === want && (await asked()) === 0 && st.shape === 'kmcount' && st.group === 'condition' && st.value === 'day', { rs, want, shape: st.shape, group: st.group, value: st.value });
      ok('…survival curves suggested first; the log-rank test is the one offered', (await q('[data-sug="best"] li').first().getAttribute('data-kind')) === 'km' && (await q('select[aria-label="Test"] option').evaluateAll(o => o.map(x => x.value).filter(Boolean))).join() === 'logrank');
      const ds = await q('[data-pan="desc"] [data-km]').first().locator('tbody tr').evaluateAll(L => L.map(tr => [...tr.children].map(td => td.textContent).join('|')));
      const wd = K.km.map((k, i) => [K.groups[i], k.n, k.deaths, k.censored, N(k.median), N(k.lo) + ' to ' + N(k.hi)].join('|'));
      ok('…Descriptives: per condition n, deaths, censored, the Kaplan–Meier median and its 95% interval as scipy.stats.ecdf gives them (statsmodels agrees)', JSON.stringify(ds) === JSON.stringify(wd), { ds, wd });
      await q('select[aria-label="Test"]').selectOption('logrank'); await settle(300); await q('button[data-do="show"]').click(); await page.waitForSelector('.sdt[data-tab="workspace"] .dw [data-res]', { timeout: 8000 }); await settle(400);
      const lr = await q('[data-res] tbody tr td').allTextContents(), stat = await q('[data-effects] tr[data-cmp="control vs treated"] td').allTextContents();
      ok('…the log-rank test: χ²(1) = ' + N(K.logrank.chi2) + ', ' + P(K.logrank.p) + ', as scipy.stats.logrank and statsmodels’ survdiff give them', lr[2] === P(K.logrank.p).replace(/^p (= )?/, '') && stat[1] === 'χ²(1) = ' + N(K.logrank.chi2), { lr, stat });
      ok('…the methods say the animals of 6 plates were pooled', /The individuals of 6 plates were pooled within each group/.test(await q('.dw-res').first().textContent()));
      const sha1 = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(DATA, 'data', COUNTS))).digest('hex');
      ok('…the file itself is unchanged (the expansion is a reading, not an edit)', sha0 === sha1, { sha0, sha1 });
      await q('[data-pan="groups"]').scrollIntoViewIfNeeded().catch(() => {});
      await shot('sheets-counts-read'); }

    // ---------- the .xlsx download ----------
    await toSheets(); await pick('groups'); await setF('groups', 'control, =1+2, high dose'); await setF('per', 4);
    const Dx = await download('sheet-xlsx'), Dc = await download('sheet-csv', 'groups-for-xlsx.csv'), Xc = xlsxCheck(Dx.path), Rc = rowsOf(Dc.path);
    ok('the .xlsx download is a well-formed workbook: zip and CRCs, the six parts, content types, relationships, XML without DOCTYPE, rows and cells in order (Python’s zipfile and xml)', Xc.ok && Xc.sheet === 'Recording sheet' && Dx.name === 'sheet-groups-body-length-um.xlsx' && /\.xlsx$/.test(Dx.name), Xc.problems);
    { const top = Xc.rows.slice(0, Rc.marks.length).map(r => r[0]), body = Xc.rows.slice(Rc.marks.length).map(r => { const o = r.slice(); while (o.length < Rc[0].length) o.push(''); return o; });
      // (bug round 10) the CSV keeps its formula mark ('=1+2); the reader takes it off, so the workbook holds the text as typed, as an inline string (never a formula: xlsxCheck says so)
      const unmark = v => /^'+[=+\-@]/.test(v) ? v.slice(1) : v;
      ok('…its cells are the CSV’s as the reader reads them: the marker lines in column A on top, then the header and the 12 rows (=1+2 as text, never a formula; the CSV keeps its mark \'=1+2)', JSON.stringify(top) === JSON.stringify(Rc.marks) && JSON.stringify(body) === JSON.stringify(Rc.map(r => r.map(unmark))) && body.some(r => r[1] === '=1+2') && Rc.some(r => r[1] === "'=1+2"), { top: top.slice(0, 3), body: body.slice(0, 3), csv: Rc.slice(0, 3) }); }
    await setF('groups', 'control, low dose, high dose'); await setF('per', 6);
    // a filled copy (the sheet's own made-up values) as .xlsx and as CSV, both added through Data's own add: the same table, the same marker lines, no question
    const both = await ev(async () => { const V = window.__sdtWorkspace.sheetState(), P0 = V.plan(), P1 = Object.assign({}, P0, { rows: V.filled(P0, 11) }), u = new Uint8Array(await (await V.xlsxOf(P1)).arrayBuffer()); let b = ''; for (let i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return { x: btoa(b), c: V.csvOf(P1) }; });
    fs.writeFileSync(path.join(OUT, 'sheets3-filled.xlsx'), Buffer.from(both.x, 'base64'));
    ok('…a filled copy’s workbook is well formed too', xlsxCheck(path.join(OUT, 'sheets3-filled.xlsx')).ok);
    // (bug round 11) leading zeros: IDs such as 007 in a text column are text cells (Excel showed a number cell 007 as 7); the number column keeps number cells
    { const z = await ev(() => { const V = window.__sdtWorkspace.sheetState(), P0 = V.plan(), R = V.filled(P0, 11).map((r, i) => { const o = r.slice(); o[0] = i === 1 ? 'A2' : String(i + 7).padStart(3, '0'); return o; }), P2 = Object.assign({}, P0, { rows: R }), X = V.xlsxParts(P2).find(p => p.name === 'xl/worksheets/sheet1.xml').data; return { ids: R.map(r => r[0]), x: X, nums: (X.match(/<c r="C\d+"><v>[^<]*<\/v><\/c>/g) || []).length, n: R.length, csv: V.csvOf(P2) }; });
      ok('…leading zeros: IDs typed as 007 in a text column are written as text cells (007, never a number cell 7); the measurement column keeps number cells', z.ids[0] === '007' && z.x.includes('t="inlineStr"><is><t xml:space="preserve">007</t>') && !/<v>0\d/.test(z.x) && !/<c r="A\d+"><v>/.test(z.x) && z.nums >= z.n - 2 && /\r\n007,/.test(z.csv), { ids: z.ids.slice(0, 4), nums: z.nums, n: z.n }); }
    await addFile('made-up-sheet-x.xlsx', Buffer.from(both.x, 'base64'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    await addFile('made-up-sheet-c.csv', Buffer.from(both.c, 'utf8'));
    await open('made-up-sheet-x.csv'); const Tx = await tableOf(), rx = await reading(), ax = await asked(), Lx = ((await A()).log || []).filter(e => e.kind === 'sheet');
    await open('made-up-sheet-c.csv'); const Tc = await tableOf(), rc = await reading(), Lc = ((await A()).log || []).filter(e => e.kind === 'sheet');
    fs.writeFileSync(path.join(OUT, 'sheets3-tables.json'), JSON.stringify({ Tx, Tc }));
    ok('the filled workbook, added through Data, reads back as the same table as its CSV (every column and cell), with the same reading, the same marker lines in the log and no question', JSON.stringify(Tx) === JSON.stringify(Tc) && Tx.head.join() === 'animal_id,group,body_length_um,note' && Tx.cols[0].length === 18 && rx === rc && /^18 rows in 3 groups, one row per animal\.$/.test(rx) && ax === 0 && Lx.length === 1 && Lc.length === 1 && JSON.stringify(Lx[0].marks) === JSON.stringify(Lc[0].marks) && Lx[0].marks[0] === 'SiliCoDraw recording sheet: groups (version 1)', { head: Tx.head, n: Tx.cols[0] && Tx.cols[0].length, rx, rc, ax, lx: Lx.length, lc: Lc.length });
    await toSheets(); await pick('calib');
    const Dk = await download('sheet-xlsx'), Xk = xlsxCheck(Dk.path);
    ok('the standard curve’s workbook: well formed; concentrations are number cells, an unknown’s concentration is left empty', Xk.ok && Xk.rows.some(r => r[0] === 'STD03' && r[1] === '0.5') && Xk.rows.some(r => r[0] === 'U01' && (r[1] || '') === ''), { p: Xk.problems, rows: Xk.rows.slice(-3) });
    fs.copyFileSync(Dk.path, path.join(OUT, 'sheet-calib.xlsx'));
    // the printed pages of the two new sheets (the shared area of A4 and US Letter)
    await setF('paper', 'a4');
    const Pc = await download('sheet-pdf'); fs.copyFileSync(Pc.path, path.join(OUT, 'sheet-calib-a4.pdf'));
    await pick('dose'); const Pd = await download('sheet-pdf'); fs.copyFileSync(Pd.path, path.join(OUT, 'sheet-dose-a4.pdf'));
    const pinfo = f => { const b = fs.readFileSync(f, 'latin1'); return { head: b.slice(0, 5), pages: (b.match(/\/Type\/Page\//g) || []).length }; };
    ok('the printable PDFs of the dose–response sheet (18 rows: 1 page) and the standard curve (20 rows: 1 page)', pinfo(Pd.path).head === '%PDF-' && pinfo(Pd.path).pages === 1 && pinfo(Pc.path).pages === 1, [pinfo(Pd.path), pinfo(Pc.path)]);
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 22, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
