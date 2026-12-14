// The recording sheets in Data (item 80, phases 1 and 2, 2026-12-07). A step file for the checks' Playwright runner (shot.js), at the tester's screen
// size (W=1366 H=768), on a fresh figures folder and a fresh browser. All data is made up. Real clicks.
// What each step proves:
// - Data's list offers “Recording sheets…”; the page shows the five sheets of phase 1 (groups, before and after, survival, counts, two
//   measurements), says what is not there yet, and keeps the statistics labeled experimental
// - each sheet downloads a CSV whose header is exactly the layout of design-80 section 4 (with the chosen id word and the measure's unit),
//   one prefilled row per animal (or plate) with every value blank, never 0; a group named like a formula is written with the guard (')
// - each downloaded CSV, filled in here with made-up values (and a note column of repeated free text, one value left blank), is added through
//   Data's own “Add a data file…” and opened: the workspace reads it with the roles of the design, opens no question, and offers the plot and
//   test of design section 3 (Welch / ANOVA, the paired t test, the log-rank test, counts with chi-square, the correlation); the note column
//   is never a unit, a group, a category or a value; the blank cell stays missing (one thing to look at, never 0)
// - counts per plate takes only outcome words the reading knows; another word gives one row per animal, and the page says why
// - the paper follows the browser's language (US Letter for en-US, A4 for de-DE and en-GB) and can be changed; the printable PDF is made by
//   the editor's own export: a PDF of the right page count and size, no figure kept, the open figure untouched
// - “Edit the sheet first…” writes the pages as a new figure file (one slide per page, each object inside the area A4 and Letter share) and
//   opens it in the editor
// Phase 2:
// - the page shows the eight sheets (time course, plate, technical replicates added; phase 3 adds dose–response and standard curve, check-sheets2.js) and says what is still not there
// - every CSV starts with marker lines (# SiliCoDraw recording sheet: <kind> (version 1), the fields, the units, blinded or not); a filled
//   sheet keeps them through Data's add (a date typed into the next cell, as a spreadsheet would save it), the reader skips them, the
//   workspace copies them into the log (one 'sheet' entry) and shows them, and nothing is asked
// - the time course: long in the CSV (a row per animal and day, the days prefilled), wide on paper (a row per animal, a column per day); the
//   filled CSV reads as daily measurements of animals in groups with no question
// - the plate: one row per well named with its plate (P01-A1 … P01-H12), conditions in blocks of columns; read as one row per well with no
//   question; printed as a well map and the long table (or the map alone), a 384-well plate's map inside the shared area; one condition per
//   plate on three plates each reads the plate as the unit (n counts plates)
// - technical replicates: the sample read as the unit that repeats, the replicate number never taken for the time, no question
// - the blinded forms: codes in blind_group (the condition names nowhere on the sheet, its CSV or its printed pages), the key as its own CSV
//   and page with the same id; every sheet with groups has a blinded form whose made-up copy reads with no question; a filled blinded sheet
//   reads by code; unblinding with the key makes a new data set with the conditions (read with no question) and is logged in the blinded
//   one (key fingerprint, mapping, results shown before), which stays as it was; a key with another id or a missing code is warned about
//   but still usable (never locked out); a key that gives one code two conditions is refused with the reason
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, OUT = process.env.OUT, PORT = process.env.PORT, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const txt = async s => (await q(s).count()) ? (await q(s).first().textContent()) : '';
  let seed = 23; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const NOTES = ['', 'looked thin', '', 'cage 2', 'weighed twice', '', 'late by 1 h', 'cage 2', '', 'looked thin', 'checked again', ''];   // repeated free text: before item 80 it was read as a unit or a group
  page.setDefaultTimeout(10000);
  const toSheets = async () => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('.dw-bar button[data-do="sheets"]').click(); await page.waitForSelector('.sdt[data-tab="workspace"] [data-pan="sheet-out"]'); await settle(300); };
  const pick = async k => { await q('[data-sheet="' + k + '"]').click(); await settle(300); };
  const setF = async (f, v) => { const L = q('[data-f="' + f + '"]'); if ((await L.evaluate(e => e.tagName)) === 'SELECT') await L.selectOption(v); else { await L.fill(String(v)); await L.press('Tab'); } await settle(250); };
  const download = async (act, name) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), q('[data-do="' + act + '"]').click()]); const p = path.join(OUT, 'sheets-' + (name || d.suggestedFilename())); await d.saveAs(p); return { name: d.suggestedFilename(), path: p }; };
  // (phase 2) the marker lines before the header are kept apart in R.marks and written back by csv()
  const rowsOf = file => { const L = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean); let i = 0; while (i < L.length && /^# /.test(L[i])) i++; const R = L.slice(i).map(l => l.split(',')); R.marks = L.slice(0, i); return R; };
  // fill a downloaded sheet as a user would: every blank value gets a made-up value, notes some free text; `blank` = [row, column] left empty
  const fill = (R, how, blank) => { const H = R[0], O = R.map((r, i) => i === 0 ? r : r.map((v, j) => { if (v !== '' || (blank && blank[0] === i && blank[1] === H[j])) return v; return how(H[j], r, i); })); O.marks = R.marks; return O; };
  const csv = R => (R.marks || []).map(m => m + '\n').join('') + R.map(r => r.join(',')).join('\n') + '\n';
  const logOf = async kind => ((await A()).log || []).filter(e => e.kind === kind);
  const check = async f => { await q('[data-f="' + f + '"]').check(); await settle(300); };
  const addAndOpen = async (name, text) => {
    await ev(() => window.__sdtWorkspace.list()); await settle(500);
    await q('.dw-bar input[type=file][accept^=".csv,.tsv,.txt,.xlsx"]').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text, 'utf8') });
    await page.waitForSelector('.sdt[data-tab="workspace"] [data-n="' + name + '"]', { timeout: 10000 }); await settle(300);
    await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]'); await settle(600);
  };
  const asked = async () => (await q('[data-guide-auto]').count()) + (await q('[data-pan="guide"]').count());
  const noteFree = st => { const r = st.roles || {}; return st.group !== 'note' && st.value !== 'note' && st.subject !== 'note' && r.unit !== 'note' && r.group !== 'note' && r.value !== 'note' && !(r.covariates || []).includes('note') && !(st.xt && (st.xt.row === 'note' || st.xt.col === 'note')); };
  const pdfInfo = file => { const b = fs.readFileSync(file, 'latin1'); return { head: b.slice(0, 5), pages: (b.match(/\/Type\/Page\//g) || []).length, box: ((/\/MediaBox\[([^\]]*)\]/.exec(b) || [])[1] || '') }; };
  const rootJson = () => fs.readdirSync(DATA).filter(f => /\.json$/.test(f)).sort();
  try {
    await ev(() => { try { localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } });
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- the page ----------
    await ev(() => window.__sdtWorkspace.list()); await settle(500);
    ok('Data’s list offers “Recording sheets…”', (await q('.dw-bar button[data-do="sheets"]').count()) === 1 && (await q('.dw-bar button[data-do="sheets"]').textContent()) === 'Recording sheets…');
    await toSheets();
    const kinds = await q('.dw-kind').evaluateAll(L => L.map(b => b.dataset.sheet));
    ok('the sheets page: the eight sheets of phase 2 (the time course, the plate and technical replicates added) and the two of phase 3 (dose–response, standard curve), what is not there yet, the statistics labeled experimental', kinds.join() === 'groups,paired,time,survival,counts,xy,plate,reps,dose,calib' && /^Not here yet: a sheet for a questionnaire \(its items are named per study\)\.$/.test(await txt('[data-note="sheets-not-yet"]')) && /^Experimental:/.test(await txt('.dpnote')) && /A photo or scan of a page is not read\.$/.test(await txt('[data-note="sheets-what"]')), kinds);
    await shot('sheets-page');
    const lang = await ev(() => navigator.language);

    // ---------- 1. groups: three groups, one value per animal ----------
    await pick('groups'); await setF('groups', 'control, low dose, high dose'); await setF('per', 6);
    ok('groups: the CSV columns shown are animal_id, group, body_length_um, note, and the made-up check says it is read with no question', (await txt('[data-sheet-cols]')) === 'animal_id, group, body_length_um, note' && (await q('[data-sheet-check="ok"]').count()) === 1, [await txt('[data-sheet-cols]'), await txt('[data-sheet-check]')]);
    let D = await download('sheet-csv'), R = rowsOf(D.path);
    ok('groups: the CSV header is exactly “animal_id,group,body_length_um,note”; 18 rows, ids A01–A18 with their group, every value blank', R[0].join(',') === 'animal_id,group,body_length_um,note' && R.length === 19 && R[1].join(',') === 'A01,control,,' && R[18].join(',') === 'A18,high dose,,' && R.slice(1).every(r => r[2] === '' && r[3] === ''), R.slice(0, 3));
    ok('groups: the CSV starts with the marker lines (what the sheet is, the fields to fill in, the units, not blinded, the two rules), none with a separator', R.marks[0] === '# SiliCoDraw recording sheet: groups (version 1)' && R.marks.includes('# Date:') && R.marks.includes('# Experimenter:') && R.marks.includes('# Protocol or notebook:') && R.marks.includes('# Units: body length (µm)') && R.marks.includes('# Blinded: no') && R.marks.includes('# Leave a cell empty when there is no value. Never write 0 for a missing value.') && R.marks.every(m => !/[,;\t"]/.test(m)), R.marks);
    let F = fill(R, (h, r, i) => h === 'note' ? NOTES[i % NOTES.length] : (950 + 60 * ['control', 'low dose', 'high dose'].indexOf(r[1]) + 80 * rnd()).toFixed(1), [5, 'body_length_um']);
    F.marks = F.marks.map(m => m === '# Date:' ? '# Date:,2026-12-07,,' : m === '# Experimenter:' ? '"# Experimenter: A. Tester",,,' : m);   // typed as a spreadsheet saves it: the date in the next cell, quotes and separators added
    await addAndOpen('made-up-sheet-groups.csv', csv(F));
    let st = (await A()).state;
    { const L = await logOf('sheet'), M = L[0] && L[0].marks || [];
      ok('groups, filled with its marker lines: the reader skipped them (the table starts at the header), the log keeps them as one “sheet” entry (the date typed in the next cell read as “Date: 2026-12-07”), the page shows them', L.length === 1 && M[0] === 'SiliCoDraw recording sheet: groups (version 1)' && M.includes('Date: 2026-12-07') && M.includes('Experimenter: A. Tester') && st.group === 'group' && /^Recorded on the sheet \(shown as written, not checked; in the log\): SiliCoDraw recording sheet: groups \(version 1\) · Date: 2026-12-07 · Experimenter: A\. Tester · Blinded: no$/.test(await txt('[data-sheet-marks]')), { L: L.length, M, shown: await txt('[data-sheet-marks]') }); }
    ok('groups, filled and added: read as 3 groups, one row per animal (17 rows with a value: the blank one is left out), with no question', (await txt('[data-calm="reading"]')) === '17 rows in 3 groups, one row per animal.' && (await asked()) === 0 && st.group === 'group' && st.value === 'body_length_um', { reading: await txt('[data-calm="reading"]'), asked: await asked(), g: st.group, v: st.value });
    ok('…the test offered is for 3 or more independent groups (ANOVA family), the dot plot suggested', /^The test that fits: (Welch’s ANOVA|one-way ANOVA|Kruskal–Wallis)/.test(await txt('[data-calm="test"]')) && /Suggested: dots/.test(await q('[data-pan="plot"]').innerText()), await txt('[data-calm="test"]'));
    ok('…the note column (repeated free text) is no unit, group or value; the blank cell stays missing: one thing to look at', noteFree(st) && (await txt('[data-calm="quality"]')) === '1 thing in the table to look at: empty cells or values that look like a slip.', { roles: st.roles && [st.roles.unit, st.roles.group, st.roles.value], q: await txt('[data-calm="quality"]') });
    await shot('sheets-groups-read');

    // the formula guard: a group typed like a formula is written with ' before it
    await toSheets(); await pick('groups'); await setF('groups', 'control, =1+2'); await setF('per', 2);
    D = await download('sheet-csv', 'guard.csv'); R = rowsOf(D.path);
    ok('a group named like a formula (=1+2) is written as \'=1+2 in the CSV (the editor’s guard)', R[3] && R[3][1] === "'=1+2" && R[1][1] === 'control', R);

    // ---------- 2. before and after ----------
    await toSheets(); await pick('paired'); await setF('m1', 'grip strength'); await setF('u1', 'g'); await setF('per', 8);
    D = await download('sheet-csv'); R = rowsOf(D.path);
    ok('before and after: header exactly “animal_id,condition,grip_strength_g,note”; each animal has a row for before and for after', R[0].join(',') === 'animal_id,condition,grip_strength_g,note' && R.length === 17 && R[1].join(',') === 'A01,before,,' && R[2].join(',') === 'A01,after,,', R.slice(0, 3));
    F = fill(R, (h, r, i) => h === 'note' ? NOTES[i % NOTES.length] : (100 + (r[1] === 'after' ? 8 : 0) + 20 * rnd()).toFixed(1));
    await addAndOpen('made-up-sheet-paired.csv', csv(F));
    st = (await A()).state;
    ok('before and after, filled: read as 8 animals measured before and after, with no question; the paired t test first, the paired plot', (await txt('[data-calm="reading"]')) === '8 animals, each measured before and after; 16 rows.' && (await asked()) === 0 && st.subject === 'animal_id' && /^The test that fits: paired t test/.test(await txt('[data-calm="test"]')) && /Suggested: paired/.test(await q('[data-pan="plot"]').innerText()) && noteFree(st), { reading: await txt('[data-calm="reading"]'), test: await txt('[data-calm="test"]') });

    // ---------- 3. survival, one row per animal ----------
    await toSheets(); await pick('survival'); await setF('idw', 'animal_id'); await setF('groups', 'control, treated');
    D = await download('sheet-csv'); R = rowsOf(D.path);
    ok('survival: header exactly “animal_id,condition,plate,day,dead,note” (the id word chosen); 60 animals on 4 plates', R[0].join(',') === 'animal_id,condition,plate,day,dead,note' && R.length === 61 && R[1].join(',') === 'A01,control,P01,,,' && R[60].join(',') === 'A60,treated,P04,,,', R.slice(0, 2));
    F = fill(R, (h, r, i) => h === 'note' ? (i % 9 === 0 ? 'bagged' : NOTES[i % NOTES.length]) : h === 'day' ? String(Math.round((r[1] === 'control' ? 12 : 16) + 8 * rnd())) : h === 'dead' ? (i % 9 === 0 ? '0' : '1') : '');
    await addAndOpen('made-up-sheet-survival.csv', csv(F));
    st = (await A()).state;
    ok('survival, filled: survival times by day with dead as the event, the plates pooled and said, no question; log-rank first, survival curves', /^60 survival times \(day\) in 2 groups \(control 30, treated 30\), with dead as the event: \d+ died, \d+ censored .*; the animals of 4 plates are pooled within each group\.$/.test(await txt('[data-calm="reading"]')) && (await asked()) === 0 && st.roles.event === 'dead' && st.roles.cluster === 'plate' && /^The test that fits: log-rank test/.test(await txt('[data-calm="test"]')) && /Suggested: survival curves/.test(await q('[data-pan="plot"]').innerText()) && noteFree(st), { reading: await txt('[data-calm="reading"]'), test: await txt('[data-calm="test"]') });

    // ---------- 4. counts: per animal, per plate, and a word the reading does not know ----------
    await toSheets(); await pick('counts'); await setF('per', 15);
    D = await download('sheet-csv'); R = rowsOf(D.path);
    ok('counts per animal: header exactly “animal_id,group,outcome,note”; 30 rows, outcome blank', R[0].join(',') === 'animal_id,group,outcome,note' && R.length === 31 && R.slice(1).every(r => r[2] === ''), R.slice(0, 2));
    F = fill(R, (h, r, i) => h === 'note' ? NOTES[i % NOTES.length] : rnd() < (r[1] === 'control' ? 0.2 : 0.6) ? 'dumpy' : 'normal');
    await addAndOpen('made-up-sheet-counts.csv', csv(F));
    st = (await A()).state;
    ok('counts per animal, filled: read as group × outcome, each row once, with no question (before item 80 the note was asked about as a unit); chi-square offered', (await txt('[data-counts-read]')) === 'Read as counts: group × outcome, each row counted once (one row per animal or sample).' && (await asked()) === 0 && (await q('[data-pan="counts"] [data-do="counts-show"]').count()) === 1 && noteFree(st), { read: await txt('[data-counts-read]'), asked: await asked(), unit: st.subject });
    await toSheets(); await pick('counts'); await setF('layout', 'plate'); await setF('outcomes', 'alive, dead'); await setF('per', 4);
    D = await download('sheet-csv'); R = rowsOf(D.path);
    ok('counts per plate: header exactly “condition,plate,alive,dead,note”; 8 plates', R[0].join(',') === 'condition,plate,alive,dead,note' && R.length === 9 && R[1].join(',') === 'control,P01,,,', R.slice(0, 2));
    F = fill(R, (h, r, i) => h === 'note' ? NOTES[i % NOTES.length] : String(h === 'alive' ? 18 + Math.round(8 * rnd()) : (r[0] === 'control' ? 2 : 6) + Math.round(4 * rnd())));
    await addAndOpen('made-up-sheet-counts-plate.csv', csv(F));
    ok('counts per plate, filled: read as condition with the number in each of alive, dead, with no question; chi-square offered', (await txt('[data-counts-read]')) === 'Read as counts: condition with the number in each of alive, dead on every row.' && (await asked()) === 0 && (await q('[data-pan="counts"] [data-do="counts-show"]').count()) === 1, await txt('[data-counts-read]'));
    await toSheets(); await pick('counts'); await setF('layout', 'plate'); await setF('outcomes', 'normal, dumpy');
    ok('counts per plate with an outcome word the reading does not know (dumpy): one row per animal instead, and the page says why', (await txt('[data-sheet-cols]')) === 'animal_id, group, outcome, note' && /“dumpy” is not one, so this sheet has one row per animal instead\.$/.test(await txt('[data-sheet-note]')), [await txt('[data-sheet-cols]'), await txt('[data-sheet-note]')]);

    // ---------- 5. two measurements ----------
    await toSheets(); await pick('xy'); await setF('per', 20);
    D = await download('sheet-csv'); R = rowsOf(D.path);
    ok('two measurements: header exactly “animal_id,body_length_um,weight_mg,note”; 20 rows', R[0].join(',') === 'animal_id,body_length_um,weight_mg,note' && R.length === 21, R.slice(0, 2));
    F = fill(R, (h, r, i) => { if (h === 'note') return NOTES[i % NOTES.length]; if (h === 'body_length_um') { r._x = 900 + 200 * rnd(); return r._x.toFixed(0); } return (r._x / 100 + rnd()).toFixed(2); });
    await addAndOpen('made-up-sheet-xy.csv', csv(F));
    st = (await A()).state;
    const xy = await ev(() => { const w = window.__sdtWorkspace.W(); return window.__sdtWorkspace.xyOf(w.set.T, w.A.state); });
    ok('two measurements, filled: read as two measurements related (x body length, y weight), with no question (before item 80 the note was taken as the group); the correlation offered', (await txt('[data-calm="reading"]')) === 'Two measurements related.' && (await asked()) === 0 && xy && xy.x === 'body_length_um' && xy.y === 'weight_mg' && (await q('[data-pan="xy"]').count()) === 1 && st.group !== 'note', { reading: await txt('[data-calm="reading"]'), xy, g: st.group });

    // ---------- (phase 2) 6. time course: long in the CSV, wide on paper ----------
    const lay = () => ev(() => { const V = window.__sdtWorkspace.sheetState(), P = V.plan(), L = V.layoutOf(P), pg = V.pages(P); return { cols: L.PC.map(c => c.label), rows: L.L.reduce((a, c) => a + (c.rows || []).length, 0), maps: L.L.filter(c => c.map).length, pages: L.L.length, scenes: pg.map(x => ({ w: x.w, h: x.h, objects: x.objects })), text: JSON.stringify(pg) }; });
    const inArea0 = sc => { const ox = (sc.w - 1846) / 2, oy = (sc.h - 2540) / 2, e = 0.6; return sc.objects.every(o => o.type === 'custom' ? o.x - o.w / 2 >= ox - e && o.x + o.w / 2 <= ox + 1846 + e && o.y - o.h / 2 >= oy - e && o.y + o.h / 2 <= oy + 2540 + e : o.x >= ox - e && o.x <= ox + 1846 + e && o.y >= oy - e && o.y <= oy + 2540 + e); };
    await toSheets(); await pick('time'); await setF('m1', 'weight'); await setF('u1', 'mg'); await setF('per', 6);
    D = await download('sheet-csv'); R = rowsOf(D.path);
    ok('time course: CSV header exactly “animal_id,group,day,weight_mg,note”; a row per animal and day (12 animals × days 0, 7, 14, 21), the days prefilled, every value blank; marker lines with Day 0', R[0].join(',') === 'animal_id,group,day,weight_mg,note' && R.length === 49 && R[1].join(',') === 'A01,control,0,,' && R[4].join(',') === 'A01,control,21,,' && R[5].join(',') === 'A02,control,0,,' && R[48].join(',') === 'A12,treated,21,,' && R.slice(1).every(r => r[3] === '' && r[4] === '') && R.marks[0] === '# SiliCoDraw recording sheet: time (version 1)' && R.marks.includes('# Day 0 (started):'), R.slice(0, 3));
    let Ly = await lay();
    ok('…on paper wide: a row per animal and a column per day (Animal, Group, Day 0, Day 7, Day 14, Day 21, Note), 12 rows on 1 page; the page says the two forms differ and why', Ly.cols.join('|') === 'Animal|Group|Day 0|Day 7|Day 14|Day 21|Note' && Ly.rows === 12 && Ly.pages === 1 && Ly.scenes.every(inArea0) && /^On paper: one row per animal, with a column for each day/.test(await txt('[data-sheet-say]')) && (await q('[data-sheet-check="ok"]').count()) === 1, { cols: Ly.cols, rows: Ly.rows, say: await txt('[data-sheet-say]'), chk: await txt('[data-sheet-check]') });
    F = fill(R, (h, r, i) => h === 'note' ? NOTES[i % NOTES.length] : (20 + (r[1] === 'treated' ? 0.35 : 0.1) * +r[2] + 2 * rnd()).toFixed(2), [7, 'weight_mg']);
    await addAndOpen('made-up-sheet-time.csv', csv(F));
    st = (await A()).state;
    ok('time course, filled (one value left blank): read as daily measurements of 12 animals in 2 groups (the blank one said as missing), the animal the unit and day the time, with no question; a test offered', /^(3 to )?4 daily measurements \(day 0–21\) of 12 animals in 2 groups \(control 6, treated 6\); 47 rows \(1 missing\)\.$/.test(await txt('[data-calm="reading"]')) && (await asked()) === 0 && st.subject === 'animal_id' && st.roles && st.roles.time === 'day' && /^The test that fits: /.test(await txt('[data-calm="test"]')) && noteFree(st) && (await logOf('sheet')).length === 1, { reading: await txt('[data-calm="reading"]'), test: await txt('[data-calm="test"]'), asked: await asked(), unit: st.subject, time: st.roles && st.roles.time });

    // ---------- 7. plate: one value per well ----------
    await toSheets(); await pick('plate'); await setF('m1', 'fluorescence'); await setF('u1', 'rfu'); await setF('groups', 'vehicle, drug, toxin');
    D = await download('sheet-csv'); R = rowsOf(D.path);
    ok('plate: CSV header exactly “plate,well,condition,fluorescence_rfu,note”; 96 rows, each well named with its plate (P01-A1 … P01-H12), the conditions in blocks of 4 columns, every value blank', R[0].join(',') === 'plate,well,condition,fluorescence_rfu,note' && R.length === 97 && R[1].join(',') === 'P01,P01-A1,vehicle,,' && R[5].join(',') === 'P01,P01-A5,drug,,' && R[12].join(',') === 'P01,P01-A12,toxin,,' && R[96].join(',') === 'P01,P01-H12,toxin,,' && R.slice(1).every(r => r[3] === '' && r[4] === ''), R.slice(0, 3));
    Ly = await lay();
    ok('…printed: the well map (8 × 12, each well with its condition), then the long table: 5 pages; every page inside the area A4 and US Letter share', Ly.maps === 1 && Ly.pages === 5 && Ly.rows === 96 && Ly.scenes.every(inArea0) && /well map/.test(Ly.text) && (await q('[data-sheet-check="ok"]').count()) === 1, { maps: Ly.maps, pages: Ly.pages });
    await shot('sheets-plate');
    let Pd0 = await download('sheet-pdf'), I0 = pdfInfo(Pd0.path);
    fs.copyFileSync(Pd0.path, path.join(OUT, 'sheet-plate-96.pdf'));
    ok('…the printable PDF has those 5 pages', I0.head === '%PDF-' && I0.pages === 5, I0);
    { const blank = new Set([20, 50, 90]); F = R.map((r, i) => i === 0 ? r : r.map((v, j) => j === 3 ? (blank.has(i) ? '' : (100 + 40 * ['vehicle', 'drug', 'toxin'].indexOf(r[2]) + 20 * rnd()).toFixed(1)) : j === 4 ? NOTES[i % NOTES.length] : v)); F.marks = R.marks; }
    await addAndOpen('made-up-sheet-plate.csv', csv(F));
    st = (await A()).state;
    ok('plate, filled (3 wells left empty): read as one row per well in 3 groups (the 3 empty wells left out), with no question; the test for 3 or more groups', (await txt('[data-calm="reading"]')) === '93 rows in 3 groups, one row per well.' && (await asked()) === 0 && st.group === 'condition' && st.value === 'fluorescence_rfu' && /^The test that fits: (Welch’s ANOVA|one-way ANOVA|Kruskal–Wallis)/.test(await txt('[data-calm="test"]')) && noteFree(st), { reading: await txt('[data-calm="reading"]'), test: await txt('[data-calm="test"]'), asked: await asked() });
    await toSheets(); await pick('plate'); await q('[data-f="long"]').uncheck(); await settle(300);
    Ly = await lay();
    ok('…“Print the long table too” off: the well map alone, 1 page, and the page says the long table is in the CSV', Ly.pages === 1 && Ly.maps === 1 && /^1 page/.test((await txt('[data-sheet-size]')).replace(/^.*printed: /, '')) && /The long table \(the CSV’s rows\) is in the CSV/.test(await q('[data-sheet-say]').allTextContents().then(x => x.join(' '))), { pages: Ly.pages, size: await txt('[data-sheet-size]') });
    await setF('fmt', '384');
    D = await download('sheet-csv', 'plate384.csv'); R = rowsOf(D.path);
    Ly = await lay();
    ok('…a 384-well plate: 384 rows (P01-A1 … P01-P24), the map 16 × 24 on 1 page inside the shared area (the long table off by default for 384)', R.length === 385 && R[1][1] === 'P01-A1' && R[384][1] === 'P01-P24' && Ly.pages === 1 && Ly.maps === 1 && Ly.scenes.every(inArea0) && !(await q('[data-f="long"]').isChecked()), { n: R.length, last: R[384], pages: Ly.pages });
    await setF('fmt', '96'); await setF('arr', 'plate'); await setF('nplates', 3); await setF('groups', 'vehicle, drug, toxin');
    D = await download('sheet-csv', 'plate-per.csv'); R = rowsOf(D.path);
    ok('…one condition per plate, 3 plates each: 9 plates, 864 rows (P01 … P09), each plate one condition', R.length === 865 && R[1].join(',') === 'P01,P01-A1,vehicle,,' && R[864].join(',') === 'P09,P09-H12,toxin,,' && new Set(R.slice(1).filter(r => r[0] === 'P04').map(r => r[2])).size === 1, R.slice(0, 2));
    F = R.map((r, i) => i === 0 ? r : r.map((v, j) => j === 3 ? (100 + 30 * ['vehicle', 'drug', 'toxin'].indexOf(r[2]) + 15 * rnd()).toFixed(1) : v)); F.marks = R.marks;
    await addAndOpen('made-up-sheet-plate-per.csv', csv(F));
    st = (await A()).state;
    ok('…filled: the plate read as the unit (9 plates in 3 groups, n counts plates), with no question', /^9 plates in 3 groups \(vehicle 3, drug 3, toxin 3\), 96 rows each; 864 rows\./.test(await txt('[data-calm="reading"]')) && (await asked()) === 0 && st.subject === 'plate', { reading: await txt('[data-calm="reading"]'), unit: st.subject, asked: await asked() });

    // ---------- 8. technical replicates ----------
    await toSheets(); await pick('reps'); await setF('m1', 'protein'); await setF('u1', 'ug'); await setF('per', 5);
    D = await download('sheet-csv'); R = rowsOf(D.path);
    ok('technical replicates: CSV header exactly “sample_id,group,replicate,protein_ug,note” (sample_id by default); a row per replicate (10 samples × 3), the replicate numbers prefilled', R[0].join(',') === 'sample_id,group,replicate,protein_ug,note' && R.length === 31 && R[1].join(',') === 'S01,control,1,,' && R[3].join(',') === 'S01,control,3,,' && R[30].join(',') === 'S10,treated,3,,' && (await q('[data-sheet-check="ok"]').count()) === 1, R.slice(0, 4));
    { const base = {}; F = fill(R, (h, r, i) => { if (h === 'note') return NOTES[i % NOTES.length]; if (!(r[0] in base)) base[r[0]] = 50 + (r[1] === 'treated' ? 8 : 0) + 6 * rnd(); return (base[r[0]] + rnd()).toFixed(2); }); }
    await addAndOpen('made-up-sheet-reps.csv', csv(F));
    st = (await A()).state;
    ok('technical replicates, filled: the sample read as the unit that repeats (10 samples, 3 rows each), the replicate number not taken for the time, with no question; a test for two groups', /^10 samples in 2 groups \(control 5, treated 5\), 3 rows each; 30 rows\./.test(await txt('[data-calm="reading"]')) && (await asked()) === 0 && st.subject === 'sample_id' && !(st.roles && st.roles.time) && /^The test that fits: (Welch’s t test|Student’s t test|Mann–Whitney)/.test(await txt('[data-calm="test"]')) && noteFree(st), { reading: await txt('[data-calm="reading"]'), test: await txt('[data-calm="test"]'), unit: st.subject, time: st.roles && st.roles.time, asked: await asked() });

    // ---------- blinded forms ----------
    { const got = [];
      for (const k of ['time', 'survival', 'counts', 'plate', 'reps']) { await toSheets(); await pick(k); await check('blind'); got.push({ k, cols: await txt('[data-sheet-cols]'), ok: (await q('[data-sheet-check="ok"]').count()) === 1, key: await q('[data-sheet-key]').getAttribute('data-sheet-key').catch(() => '') }); }
      await toSheets(); await pick('paired'); const noP = await q('[data-f="blind"]').count(); await pick('xy'); const noX = await q('[data-f="blind"]').count();
      ok('every sheet with groups has a blinded form (blind_group in place of the groups, a key id) whose made-up copy reads with no question; before and after and two measurements have none', got.every(g => /blind_group/.test(g.cols) && g.ok && /^K-[A-Z2-9]{4}$/.test(g.key)) && noP === 0 && noX === 0, { got, noP, noX }); }
    await toSheets(); await pick('groups'); await check('blind'); await setF('per', 6);
    const key0 = await q('[data-sheet-key]').getAttribute('data-sheet-key');
    await q('[data-do="sheet-newkey"]').click(); await settle(300);
    const key1 = await q('[data-sheet-key]').getAttribute('data-sheet-key');
    ok('blinded groups: a key id (K-…) shown with the page, and “New codes” draws a new one', /^K-[A-Z2-9]{4}$/.test(key0) && /^K-[A-Z2-9]{4}$/.test(key1) && key0 !== key1, { key0, key1 });
    await shot('sheets-blinded');
    D = await download('sheet-csv'); R = rowsOf(D.path); const sheetText = fs.readFileSync(D.path, 'utf8');
    ok('…the CSV: header “animal_id,blind_group,body_length_um,note”, codes A and B, the marker lines say blinded with the key’s id, and the condition names are nowhere in it', R[0].join(',') === 'animal_id,blind_group,body_length_um,note' && R.length === 13 && R[1].join(',') === 'A01,A,,' && R[12].join(',') === 'A12,B,,' && R.marks.includes('# Key: ' + key1) && R.marks.some(m => /^# Blinded: yes\. /.test(m)) && !/control|treated/.test(sheetText) && D.name === 'sheet-groups-body-length-um-blinded.csv', { head: R[0], marks: R.marks, name: D.name });
    const Kd = await download('sheet-key-csv'), KR = rowsOf(Kd.path), KEY = {}; KR.slice(1).forEach(r => { KEY[r[0]] = r[1]; });
    ok('…the key as its own CSV: “blind_group,condition”, A and B each with one of control and treated, its marker lines with the same id', KR[0].join(',') === 'blind_group,condition' && KR.length === 3 && [KEY.A, KEY.B].sort().join() === 'control,treated' && KR.marks.includes('# Key: ' + key1) && /^# SiliCoDraw recording sheet: blinding key/.test(KR.marks[0]) && Kd.name === 'sheet-groups-body-length-um-blinded-KEY-' + key1 + '.csv', { KR, marks: KR.marks, name: Kd.name });
    Ly = await lay();
    const Kp = await download('sheet-key-pdf'), KI = pdfInfo(Kp.path);
    ok('…the printed sheet shows codes and the key’s id, never the condition names; the key page is a PDF of 1 page', !/control|treated/.test(Ly.text) && Ly.text.includes(key1) && KI.head === '%PDF-' && KI.pages === 1 && /-KEY-K-/.test(Kp.name), { pages: KI.pages, name: Kp.name });
    fs.copyFileSync(Kp.path, path.join(OUT, 'sheet-key-page.pdf'));
    const ctl = Object.keys(KEY).find(k => KEY[k] === 'control');
    F = fill(R, (h, r, i) => h === 'note' ? NOTES[i % NOTES.length] : (950 + (r[1] === ctl ? 0 : 90) + 60 * rnd()).toFixed(1)); F.marks = R.marks;
    await addAndOpen('made-up-sheet-blinded.csv', csv(F));
    st = (await A()).state;
    ok('blinded sheet, filled: read by code (12 rows in 2 groups, blind_group the group) with no question; the page says it is blinded and shows the key’s id from the sheet', (await txt('[data-calm="reading"]')) === '12 rows in 2 groups, one row per animal.' && (await asked()) === 0 && st.group === 'blind_group' && /^Blinded: the groups in “blind_group” are codes/.test(await txt('[data-blind="what"]')) && (await txt('[data-sheet-marks]')).includes('Key: ' + key1) && (await q('[data-do="unblind"]').count()) === 1, { reading: await txt('[data-calm="reading"]'), g: st.group, asked: await asked() });
    const pickKey = async (name, text) => { await q('[data-pan="sheet"] input[type=file]').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text, 'utf8') }); await settle(500); };
    await pickKey('wrong-key.csv', '# SiliCoDraw recording sheet: blinding key (keep apart from the sheet)\n# Key: K-ZZZZ\nblind_group,condition\nA,control\n');
    const warns = await q('[data-unblind="warn"]').allTextContents();
    ok('a key with another id and without code B: both said, and unblinding is still offered (never locked out)', warns.length === 2 && /This key is K-ZZZZ, and the sheet names the key /.test(warns[0]) && /^Not in the key: “B”/.test(warns[1]) && (await q('[data-do="unblind-ok"]').count()) === 1, warns);
    await pickKey('two-keys.csv', 'blind_group,condition\nA,control\nA,treated\nB,treated\n');
    ok('a key that gives code A two conditions: refused with the reason, no unblinding offered until a usable key is picked', /gives two conditions for “A”/.test(await txt('[data-unblind="error"]')) && (await q('[data-do="unblind-ok"]').count()) === 0 && (await q('[data-do="unblind-other"]').count()) === 1, await txt('[data-unblind="error"]'));
    await pickKey(Kd.name, fs.readFileSync(Kd.path, 'utf8'));
    ok('the right key: its id and the mapping shown, nothing to warn about', (await txt('[data-unblind="map"]')) === 'The key ' + Kd.name + ' (' + key1 + '): A = ' + KEY.A + ' · B = ' + KEY.B && (await q('[data-unblind="warn"]').count()) === 0, await txt('[data-unblind="map"]'));
    await shot('sheets-unblind');
    await q('[data-do="unblind-ok"]').click();
    await page.waitForSelector('.sdt[data-tab="workspace"] .dw[data-set="made-up-sheet-unblinded.csv"]', { timeout: 10000 }).catch(() => {}); await settle(700);
    st = (await A()).state;
    { const L = await logOf('sheet'), M = L.length ? L[L.length - 1].marks : [];
      ok('unblinding makes a new data set with the conditions in place of the codes (named without “-blinded”, with “-unblinded”): read as 12 rows in 2 groups (condition) with no question; its log keeps where it came from (the blinded data set, its version, the key’s id and fingerprint)', (await ev(() => window.__sdtWorkspace.W().name)) === 'made-up-sheet-unblinded.csv' && st.group === 'condition' && (await txt('[data-calm="reading"]')) === '12 rows in 2 groups, one row per animal.' && (await asked()) === 0 && M.some(m => new RegExp('^Unblinded: from made-up-sheet-blinded\\.csv v1 with the key ' + key1 + ' \\(key file SHA-256 [0-9a-f]{16}\\) on ').test(m)), { name: await ev(() => window.__sdtWorkspace.W().name), g: st.group, M }); }
    await ev(() => window.__sdtWorkspace.list()); await settle(500);
    await q('[data-n="made-up-sheet-blinded.csv"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="made-up-sheet-blinded.csv"]'); await settle(600);
    { const U = await logOf('unblind'), st2 = (await A()).state;
      ok('…the blinded data set stays as it was (still read by code) and its log records the unblinding: the key file’s SHA-256 and id, the mapping, the results shown before, the new data set', U.length === 1 && /^[0-9a-f]{64}$/.test(U[0].key.sha256) && U[0].key.id === key1 && U[0].made === 'made-up-sheet-unblinded.csv' && U[0].map.A === KEY.A && U[0].map.B === KEY.B && typeof U[0].shownBefore === 'number' && st2.group === 'blind_group' && (await q('[data-do="unblind"]').count()) === 1, U[0] || null); }

    // ---------- the paper and the printed page ----------
    await toSheets(); await pick('survival');
    const paper0 = await q('select[data-f="paper"]').inputValue();
    ok('the paper follows this browser’s language (' + lang + '): ' + (lang.toLowerCase() === 'en-us' ? 'US Letter' : 'A4'), paper0 === (lang.toLowerCase() === 'en-us' ? 'letter' : 'a4'), { lang, paper0 });
    const figBefore = await ev(() => JSON.stringify(fig.get())), jsonBefore = rootJson();
    await setF('paper', 'letter');
    let Pd = await download('sheet-pdf'), I = pdfInfo(Pd.path);
    ok('the printable PDF (US Letter): made by the editor’s own export, 3 pages (60 rows: 22, then 28 a page) of 612 × 792 pt', I.head === '%PDF-' && I.pages === 3 && I.box === '0 0 612 792' && Pd.name === 'sheet-survival-letter.pdf', I);
    await setF('paper', 'a4');
    Pd = await download('sheet-pdf'); I = pdfInfo(Pd.path);
    const bx = I.box.split(/\s+/).map(Number);
    ok('…changed to A4: 3 pages of 595.28 × 841.89 pt (210 × 297 mm); the page says so', I.pages === 3 && bx.length === 4 && Math.abs(bx[2] - 210 / 25.4 * 72) < 0.01 && Math.abs(bx[3] - 297 / 25.4 * 72) < 0.01 && /^Downloaded sheet-survival-a4\.pdf: 3 pages on A4\. No figure was kept\.$/.test(await txt('[data-sheet-msg="pdf"]')), [I, await txt('[data-sheet-msg="pdf"]')]);
    fs.copyFileSync(Pd.path, path.join(OUT, 'sheet-survival-a4.pdf'));
    ok('…no figure was kept and the open figure is as it was', JSON.stringify(rootJson()) === JSON.stringify(jsonBefore) && (await ev(() => JSON.stringify(fig.get()))) === figBefore, { before: jsonBefore, after: rootJson() });
    // the language: a fresh browser in German and in British English gets A4, in US English US Letter
    const langPaper = async loc => {
      const c2 = await ctx.browser().newContext({ locale: loc, viewport: { width: 1366, height: 768 } }), p2 = await c2.newPage();
      try {
        await p2.goto('http://localhost:' + PORT + '/?file=zz-workspace.json&tabdev=1', { waitUntil: 'load' }); await p2.waitForFunction(() => window.SiliCoDrawTabs, null, { timeout: 30000 });
        await p2.evaluate(() => SiliCoDrawTabs.open('workspace')); await p2.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 20000 });
        await p2.evaluate(() => window.__sdtWorkspace.list()); await p2.waitForTimeout(600);
        await p2.locator('.sdt[data-tab="workspace"] .dw-bar button[data-do="sheets"]').click(); await p2.waitForSelector('.sdt[data-tab="workspace"] select[data-f="paper"]');
        return { lang: await p2.evaluate(() => navigator.language), paper: await p2.locator('.sdt[data-tab="workspace"] select[data-f="paper"]').inputValue() };
      } finally { await c2.close(); }
    };
    const de = await langPaper('de-DE'), gb = await langPaper('en-GB'), us = await langPaper('en-US');
    ok('a fresh browser in German (de-DE) and in British English (en-GB) starts on A4, in US English (en-US) on US Letter', de.paper === 'a4' && gb.paper === 'a4' && us.paper === 'letter' && de.lang === 'de-DE' && us.lang === 'en-US', { de, gb, us });

    // ---------- Edit the sheet first ----------
    await shot('sheets-survival');
    await q('[data-do="sheet-edit"]').click();
    await page.waitForFunction(() => typeof FILE === 'string' && /^sheet-survival(-\d+)?\.json$/.test(FILE), null, { timeout: 15000 }).catch(() => {});
    await settle(1200);
    const made = rootJson().filter(f => /^sheet-survival/.test(f)), F0 = made[0] ? JSON.parse(fs.readFileSync(path.join(DATA, made[0]), 'utf8')) : null;
    const inArea = sc => { const ox = (sc.w - 1846) / 2, oy = (sc.h - 2540) / 2, e = 0.6; return (sc.slides || [sc]).every(sl => sl.objects.every(o => o.type === 'custom' ? o.x - o.w / 2 >= ox - e && o.x + o.w / 2 <= ox + 1846 + e && o.y - o.h / 2 >= oy - e && o.y + o.h / 2 <= oy + 2540 + e : o.x >= ox - e && o.x <= ox + 1846 + e && o.y >= oy - e && o.y <= oy + 2540 + e)); };
    ok('“Edit the sheet first…” writes the pages as a new figure file (3 slides on A4, print width 210 mm) and opens it in the editor', made.length === 1 && F0 && Array.isArray(F0.slides) && F0.slides.length === 3 && F0.w === 2100 && F0.h === 2970 && F0.exportMm === 210 && (await ev(() => typeof FILE === 'string' ? FILE : '')) === made[0], { made, slides: F0 && F0.slides && F0.slides.length, file: await ev(() => typeof FILE === 'string' ? FILE : '') });
    ok('…every page’s table, fields and text lie inside the area A4 and US Letter share (184.6 × 254 mm, centered); the header row on every page', !!F0 && inArea(F0) && F0.slides.every(sl => sl.objects.some(o => o.type === 'custom' && /animal_id/.test(o.svg) && /Died \(1\)/.test(o.svg))), F0 && F0.slides.map(sl => sl.objects.length));
    await shot('sheets-edit-first');
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 52, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
