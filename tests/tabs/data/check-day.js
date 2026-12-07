// The Data workspace's day-build check (2026-11-27). A step file for shot.js, run on a fresh figures folder (seed.sh):
//   rm -rf workspace/data && sh tests/tabs/data/seed.sh && node shot.js workspace tests/tabs/data/check-day.js
// Jobs done with the mouse and keyboard, end to end: a corrected file imported with its cell diff (and put back), computed columns
// (every number against ref-day.json, made with NumPy / SciPy by make-ref-day.py), a table read as one column per group, a plot that
// follows the analysis in the open figure (with the quiet mark, Undo holds it, Follow again), replay of the log, the .zip export and
// the replay of that export from the list. Returns {pass, failed, steps}; screenshots go to the run's folder.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
module.exports = async (page, ctx, { OUT, shot }) => {
  await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } }).catch(() => {});   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref.json'), 'utf8'));
  const RD = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-day.json'), 'utf8'));
  const DATA = process.env.DATA, SET = 'made-up-demo.csv', WIDE = 'made-up-wide.csv';
  const steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const kinds = () => ev(() => window.__sdtWorkspace.A().log.map(e => e.kind));
  const sha = b => crypto.createHash('sha256').update(b).digest('hex');
  const fileSha = () => sha(fs.readFileSync(path.join(DATA, 'data', SET)));
  const near = (a, b, rel, abs) => a === b || (a == null && b == null) || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(abs || 0, rel * Math.abs(b)));
  const fmt = p => p < 1e-4 ? '< 0.0001' : (p >= .9995 ? '1.0' : p.toPrecision(2));
  const open = async n => { if (await q('button[data-do="list"]').count()) await q('button[data-do="list"]').click(); await q('[data-n="' + n + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + n + '"]'); };
  page.setDefaultTimeout(10000);
  try {
    // ---- job 1: a typo found; the corrected file comes in as version 2, compared cell by cell first ----
    await open(SET);
    await q('select[aria-label="Test"]').selectOption('welch');
    await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]');
    await q('tr[data-row="24"] button[data-do="exclude"]').click(); await q('.dw-form input').fill('made-up: dropped plate'); await q('button[data-do="exclude-ok"]').click();
    await page.waitForFunction(() => window.__sdtWorkspace.A().log.some(e => e.kind === 'exclude-hand'));
    const kept1 = require('../kept.js')(DATA)('data/made-up-demo.import-1.kept');   // (step 5: at its own path, beside the data set; before: assets/tabs__...)
    ok('version 1 is kept as a file of its own on first opening, byte for byte (hashlib of the file = ref)', fs.existsSync(kept1) && sha(fs.readFileSync(kept1)) === REF.sha256File, fs.existsSync(kept1));
    ok('the kept copy is not a data set of its own (Home → Data lists only the real ones)', !(await page.evaluate(async () => ((await dsList()) || []).map(d => d.name))).some(f => /import/.test(f)), await page.evaluate(async () => ((await dsList()) || []).map(d => d.name)));   // (step 5: the kept copy lies in data/ now; what Home → Data lists is the editor's dsList)
    const n0 = (await A()).log.length;
    await q('input[aria-label="A corrected file"]').setInputFiles(path.join(__dirname, 'fixture-corrected-made-up.csv'));
    await page.waitForSelector('.dw [data-form="import"]');
    const sum = await q('[data-diff="summary"]').textContent();
    ok('the diff is shown before anything is written: 1 value changed in “value” (control 1), 1 row added, 1 row removed', /1 value changed in “value” \(control 1\)/.test(sum) && /1 row added/.test(sum) && /1 row removed/.test(sum), sum);
    await q('button[data-do="diff-cells"]').click();
    const cellsTxt = await q('[data-diff="cells"] tbody').textContent();
    ok('the changed cell is listed: row 2, value, 19.5 → 19.6', /2value(control)?19\.519\.6/.test(cellsTxt.replace(/\s+/g, '')), cellsTxt);
    await shot('day-1-diff');
    await q('button[data-do="import-cancel"]').click();
    ok('Cancel writes nothing (file and log unchanged)', fileSha() === REF.sha256File && (await A()).log.length === n0);
    await q('input[aria-label="A corrected file"]').setInputFiles(path.join(__dirname, 'fixture-corrected-made-up.csv'));
    await page.waitForSelector('.dw [data-form="import"]');
    await q('input[aria-label="Reason for the new version"]').fill('made-up: typo on plate 2 fixed');
    await q('button[data-do="import-ok"]').click();
    await page.waitForFunction(() => window.__sdtWorkspace.A().versions.length === 2 && window.__sdtWorkspace.A().log.slice(-1)[0].kind === 'reimport', null, { timeout: 8000 });
    const A2 = await A(), re = A2.log.slice(-1)[0];
    ok('version 2: a reimport entry with the reason, the counts and the cell list', re.kind === 'reimport' && /typo on plate 2/.test(re.body) && re.diff.nCells === 1 && re.diff.cells[0].old === '19.5' && re.diff.cells[0].new === '19.6' && re.diff.added.length === 1 && re.diff.removed.join() === '20', re);
    ok('the hand exclusion of row 24 moved with its row to 23 (row 20 was removed above it), said in the entry', A2.state.hand.length === 1 && A2.state.hand[0].row === 23 && /row 24 → 23/.test(re.body), A2.state.hand);
    ok('the data set file is the corrected one now; its fingerprint is in version 2', A2.versions[1].stored.sha256 === fileSha() && A2.versions[1].original && A2.versions[1].original.sha256 === sha(fs.readFileSync(path.join(__dirname, 'fixture-corrected-made-up.csv'))));
    ok('the table shows 27 rows of the new version', (await q('.dw-t tbody tr').count()) === 27);
    ok('results are greyed until shown again; showing them writes a new test entry (the values changed)', await page.waitForSelector('.dw .dw-stale', { timeout: 4000 }).then(() => true, () => false));
    await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]');
    ok('a new test entry after the new version', (await kinds()).slice(-1)[0] === 'test');
    await shot('day-2-v2');
    // put v1 back: a diff again, then a new version (restored), the file byte for byte as it was
    await q('button[data-do="putback-1"]').click();
    await page.waitForSelector('.dw [data-form="import"]');
    const sum2 = await q('[data-diff="summary"]').textContent();
    ok('putting v1 back shows the reverse diff first', /1 value changed/.test(sum2) && /1 row added/.test(sum2) && /1 row removed/.test(sum2), sum2);
    await q('button[data-do="import-ok"]').click();
    await page.waitForFunction(() => window.__sdtWorkspace.A().versions.length === 3 && window.__sdtWorkspace.A().log.slice(-1)[0].kind === 'restored', null, { timeout: 8000 }).catch(() => {});
    const A3 = await A();
    ok('version 3 is v1 put back: the file is byte for byte v1 again, logged as restored', fileSha() === REF.sha256File && A3.versions[2].made === 'restored' && A3.log.slice(-1)[0].kind === 'restored', [fileSha(), A3.versions[2].made]);
    ok('and the hand exclusion went back to row 24', A3.state.hand[0] && A3.state.hand[0].row === 24, A3.state.hand);

    // ---- job 2: computed columns, every number against NumPy ----
    const bad = await ev(RD => {
      const S = window.__sdtWorkspace, T = S.W().set.T, out = [];
      for (const f of RD.formulas) {
        let r; try { r = S.fColumn(S.fParse(f.formula, T.head), T, 'group'); } catch (e) { out.push([f.formula, 'threw', e.message]); continue; }
        f.values.forEach((v, i) => { const m = r.values[i]; if (v == null ? isFinite(m) : !(isFinite(m) && Math.abs(m - v) <= Math.max(1e-12, 1e-12 * Math.abs(v)))) out.push([f.formula, i + 1, m, v]); });
      }
      return out;
    }, RD);
    ok('every computed value equals NumPy (' + RD.formulas.length + ' formulas × 27 rows, missing where NumPy has none)', bad.length === 0, bad.slice(0, 6));
    const refused = await ev(() => { const S = window.__sdtWorkspace, H = S.W().set.T.head, t = f => { try { S.fParse(f, H); return 'parsed'; } catch (e) { return e.message; } };
      return { log: t('log(value)'), nope: t('[nope] + 1'), agg: t('mean(mean(value))'), eq: t('value = 3'), paren: t('(value + 1'), fn: t('avrage(value)'), long: t('1+'.repeat(1100) + '1') }; });
    ok('formulas refused in plain words: log is ambiguous, an unknown column, nested aggregates, = for ==, a missing ), a misspelled function, over 2,000 characters',
      /ln \(natural log\) or log10/.test(refused.log) && /no column “nope”/.test(refused.nope) && /aggregate cannot hold/.test(refused.agg) && /write ==/.test(refused.eq) && /has no \)/.test(refused.paren) && /not a function/.test(refused.fn) && /at most 2000/.test(refused.long), refused);
    // through the panel: a fumble undone leaves nothing; then log10 of value as the values, Welch shown: equal to SciPy
    const nb = (await A()).log.length;
    await q('input[aria-label="Name of the new column"]').fill('junk');
    await q('input[aria-label="Formula"]').fill('value * 2');
    await q('button[data-do="col-add"]').click();
    await page.waitForSelector('.dw [data-col="junk"]');
    await q('button[data-do="undo"]').click();
    await page.waitForFunction(() => !document.querySelector('.dw [data-col="junk"]'));
    await q('input[aria-label="Formula"]').fill('ln(value - 20)');
    await q('input[aria-label="Name of the new column"]').fill('lnx');
    await q('input[aria-label="Formula"]').press('Enter');
    await page.waitForSelector('.dw [data-col="lnx"]');
    const flag = await q('[data-pan="columns"] .dw-flag').allTextContents();
    ok('cells that cannot be computed are missing with their reason counted (ln of a value ≤ 0)', flag.some(t => /rows?: ln of a value ≤ 0/.test(t)), flag);
    await q('[data-col="lnx"] button[data-do="col-remove"]').click();
    await q('input[aria-label="Name of the new column"]').fill('lv');
    await q('input[aria-label="Formula"]').fill('log10(value)');
    await q('button[data-do="col-add"]').click();
    await page.waitForSelector('.dw [data-col="lv"]');
    ok('the computed column shows in the table with ƒ', (await q('.dw-t thead th.dw-fx').allTextContents()).some(t => t === 'ƒ lv'));
    await q('select[aria-label="Value column"]').selectOption('lv');
    ok('adding, removing and undoing columns before any result writes no entry', (await A()).log.length === nb, await kinds());
    await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]');
    const K = await kinds();
    ok('Show results writes the column, then the groups, then the test', K.slice(-3).join() === 'column,groups,test', K.slice(-4));
    const shown = await q('.dw [data-res] tbody tr td:nth-child(3)').allTextContents();
    ok('Welch on log10(value), all data: p values on screen = SciPy', shown.join('|') === RD.welchOnLog10.map(p => fmt(p.padj)).join('|'), [shown, RD.welchOnLog10.map(p => fmt(p.padj))]);
    const last = (await A()).log.slice(-1)[0];
    ok('and the logged numbers = SciPy to 1e-9', last.result.all.rows.every((r, i) => near(r.p, RD.welchOnLog10[i].p, 1e-9, 1e-14) && near(r.padj, RD.welchOnLog10[i].padj, 1e-9, 1e-14)), last.result.all.rows);
    await shot('day-3-columns');
    await q('select[aria-label="Value column"]').selectOption('value');
    await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]');

    // ---- job 3: the plot placed in the figure follows the analysis; Undo holds it; Follow again ----
    await page.waitForSelector('.dw-prev', { timeout: 5000 });
    ok('the Plot panel draws a preview with the editor’s own data plot', await ev(() => { const p = document.querySelector('.sdt[data-tab="workspace"] .dw-prev'); return !!(p && p.shadowRoot && p.shadowRoot.querySelector('svg circle, svg path')); }));
    await q('button[data-do="plot"]').click();
    await page.waitForFunction(() => window.__sdtWorkspace.A().log.slice(-1)[0].kind === 'used');
    const pid = await ev(() => window.__sdtWorkspace.A().placed.slice(-1)[0].element);
    const rowsIn = () => ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? o.table.trim().split('\n').length - 1 : -1; }, pid);
    const r0 = await rowsIn();
    // (ground work 2026-11-27) the plot carries its link fields (dataSet, dataPlot) and the editor keeps its own Update off it because of dataPlot
    // (before: dataSet was left empty for that, and Home → Data's "used in" did not list the figure)
    const lk = await ev(id => { const o = fig.get().objects.find(x => x.id === id); DS_HASH.set(o.dataSet, 'changed-made-up'); const r = { set: o.dataSet, plot: o.dataPlot, changed: dsChanged(o) }; DS_HASH.delete(o.dataSet); return r; }, pid);
    ok('placed with the 25 rows kept (26 valid, 1 excluded by hand); kept off the editor’s own Update (it would bring excluded rows back), followed from here', r0 === 25 && lk.set === 'made-up-demo.csv' && /^p\d+$/.test(lk.plot) && lk.changed === false && (await ev(() => window.__sdtWorkspace.A().placed.length)) === 1, { r0, lk });
    await q('select[aria-label="Kind of rule"]').selectOption('tukey'); await q('button[data-do="rule-apply"]').click();
    await page.waitForFunction(id => { const o = fig.get().objects.find(x => x.id === id); return o && o.table.trim().split('\n').length - 1 === 24; }, pid, { timeout: 8000 }).catch(() => {});
    ok('a rule chosen in the workspace changes the plot in the open figure at once (row 9 out: 24 rows)', (await rowsIn()) === 24, await rowsIn());
    const toastOk = await page.waitForFunction(() => /1 plot in .* updated from made-up-demo\.csv \(exclusion rule chosen\)/.test((document.querySelector('#toast') || {}).textContent || ''), null, { timeout: 5000 }).then(() => true, () => false);
    ok('with a quiet mark naming what changed', toastOk, await page.locator('#toast').textContent().catch(() => ''));
    await shot('day-4-follow');
    await page.locator('#toast button, .toast button').filter({ hasText: 'Undo' }).first().click();
    await page.waitForFunction(() => window.__sdtWorkspace.A().placed.slice(-1)[0].held);
    ok('Undo on the mark puts the plot back (25 rows) and holds it there, with no log entry', (await rowsIn()) === 25 && (await kinds()).slice(-1)[0] !== 'undo');
    await page.waitForSelector('.dw [data-do="follow"]');
    await q('button[data-do="follow"]').click();
    await page.waitForFunction(id => { const o = fig.get().objects.find(x => x.id === id); return o && o.table.trim().split('\n').length - 1 === 24; }, pid, { timeout: 8000 }).catch(() => {});
    ok('Follow the data set again brings it to the current analysis (24 rows)', (await rowsIn()) === 24);

    // ---- job 4: replay of the log, the .zip export, and the replay of that export from the list ----
    await q('button[data-do="replay"]').click();
    await page.waitForSelector('.dw [data-replay]');
    const rp = await q('[data-replay] tbody tr').evaluateAll(trs => trs.map(t => t.getAttribute('data-status')));
    ok('Replay the log: every logged result computed again, from its own version (kept copies included), comes out the same', rp.length >= 5 && rp.every(s => s === 'same'), rp);
    await shot('day-5-replay');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), q('button[data-do="export-zip"]').click()]);
    let files = {};
    if (dl) {
      const buf = fs.readFileSync(await dl.path());
      let o = 0; while (o + 30 <= buf.length && buf.readUInt32LE(o) === 0x04034b50) { const m = buf.readUInt16LE(o + 8), cs = buf.readUInt32LE(o + 18), nl = buf.readUInt16LE(o + 26), xl = buf.readUInt16LE(o + 28), nm = buf.slice(o + 30, o + 30 + nl).toString('utf8'), d = buf.slice(o + 30 + nl + xl, o + 30 + nl + xl + cs); files[nm] = m === 8 ? zlib.inflateRawSync(d) : d; o += 30 + nl + xl + cs; }
    }
    const names = Object.keys(files);
    ok('the .zip holds the data set, the analysis table, the readable log and the JSON log', dl && /\.zip$/.test(dl.suggestedFilename()) && names.length === 4 && names.some(n => n.endsWith('/' + SET)) && names.some(n => /-analysis-table\.csv$/.test(n)) && names.some(n => /-log\.txt$/.test(n)) && names.some(n => /-log\.json$/.test(n)), names);
    const csvB = files[names.find(n => n.endsWith('/' + SET))], J = JSON.parse(files[names.find(n => /-log\.json$/.test(n))].toString('utf8')), at = files[names.find(n => /-analysis-table\.csv$/.test(n))].toString('utf8');
    ok('its data set is byte for byte the file (hashlib = ref)', csvB && sha(csvB) === REF.sha256File);
    ok('the JSON log starts with the statistics label and keeps the whole chain', J.label === (await ev(() => SiliCoDrawTabs.editor.stats.STATS_NOTE)) && J.log.length === (await A()).log.length && J.head === (await A()).head);
    ok('the analysis table names each excluded row and why (row 9 rule, row 24 by hand)', /excluded,why/.test(at.split('\n')[0]) && at.split(/\r?\n/)[9].endsWith('yes,rule') && at.split(/\r?\n/)[24].endsWith('yes,by hand'), at.split('\n').slice(0, 2));
    ok('no folder path or user name in any exported file', !names.some(n => /\/tmp\/|\/home\/|alex/i.test(files[n].toString('utf8'))));
    const exdir = path.join(OUT, 'export-day'); fs.mkdirSync(exdir, { recursive: true });
    const jp = path.join(exdir, 'log.json'), cp = path.join(exdir, SET); fs.writeFileSync(jp, files[names.find(n => /-log\.json$/.test(n))]); fs.writeFileSync(cp, csvB);
    await q('button[data-do="list"]').click();
    await q('input[aria-label="An exported log and its CSV"]').setInputFiles([jp, cp]);
    await page.waitForSelector('.dw [data-replay]', { timeout: 8000 });
    const rp2 = await q('[data-replay]').textContent(), st2 = await q('[data-replay] tbody tr').evaluateAll(trs => trs.map(t => t.getAttribute('data-status')));
    ok('Replay an exported analysis (the JSON and the CSV picked together): the results on that CSV’s values come out the same, the chain is intact', /The chain is intact/.test(rp2) && /byte for byte v/.test(rp2) && st2.filter(s => s === 'same').length >= 2 && !st2.includes('differs'), [rp2.slice(0, 300), st2]);
    await shot('day-6-replay-files');
    J.log[1].body += ' (edited)'; fs.writeFileSync(jp, JSON.stringify(J));
    await q('button[data-do="replay-close"]').click().catch(() => {});
    await q('input[aria-label="An exported log and its CSV"]').setInputFiles([jp, cp]);
    await page.waitForSelector('.dw [data-replay]', { timeout: 8000 });
    ok('an exported log edited by hand shows its break', /chain breaks at entry 2/.test(await q('[data-replay]').textContent()));

    // ---- job 5: a table of one column per group (as plate readers write it) ----
    await open(WIDE);
    const S5 = await ev(() => window.__sdtWorkspace.A().state);
    ok('a wide table is read as one column per group at once', S5.shape === 'wide' && S5.wcols.join() === RD.wide.groups.join(), S5);
    const dW = await ev(() => { const S = window.__sdtWorkspace, W = S.W(), C = S.compute(W.set.T, W.A.state); return { order: C.order, d: C.describeAll }; });
    const dBad = []; RD.wide.describe.forEach((d, i) => { for (const k of ['n', 'mean', 'sd', 'median', 'q1', 'q3']) if (!near(dW.d[i][k], d[k], 1e-12, 1e-12)) dBad.push([i, k, dW.d[i][k], d[k]]); });
    ok('its descriptives per column = NumPy (a blank cell left out, not 0)', dW.order.join() === RD.wide.groups.join() && !dBad.length, dBad);
    await q('select[aria-label="Test"]').selectOption('kruskal');
    await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]');
    const lw = (await A()).log.slice(-1)[0];
    ok('Kruskal–Wallis on the columns = SciPy; the layout is logged with the first result', lw.kind === 'test' && near(lw.result.all.overall.p, RD.wide.kruskal.p, 1e-9, 1e-14) && near(lw.result.all.overall.stat, RD.wide.kruskal.stat, 1e-10) && (await kinds()).includes('groups') && /one column per group/.test((await A()).log.find(e => e.kind === 'groups').body), lw.result && lw.result.all.overall);
    await q('select[aria-label="Test"]').selectOption('welch');
    await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]');
    const lw2 = (await A()).log.slice(-1)[0];
    ok('Welch between columns = SciPy (Holm)', lw2.result.all.rows.every((r, i) => near(r.p, RD.wide.welch[i].p, 1e-9, 1e-14) && near(r.padj, RD.wide.welch[i].padj, 1e-9, 1e-14)), lw2.result.all.rows);
    await q('tr[data-row="3"] button[data-do="exclude"]').click(); await q('.dw-form input').fill('made-up: bubble in the well'); await q('button[data-do="exclude-ok"]').click();
    await page.waitForFunction(() => window.__sdtWorkspace.A().state.hand.length === 1);
    await page.waitForFunction(() => { const t = document.querySelector('.sdt[data-tab="workspace"] tr[data-row="3"] td.dw-why'); return t && t.textContent === 'by hand'; }, null, { timeout: 5000 }).catch(() => {});
    const w3 = [await q('tr[data-row="3"] td.dw-why').textContent(), await q('.dw-t thead').textContent()];
    ok('one value of a wide table can be excluded by hand (its row in the file is kept with it)', w3[0] === 'by hand' && w3[1].includes('row in file'), w3);
    await shot('day-7-wide');
    await q('select[aria-label="Layout"]').selectOption('long');
    await page.waitForSelector('.modal button, #modal button, dialog button', { timeout: 4000 }).catch(() => {});
    ok('changing the layout with hand exclusions asks first', await ev(() => !!document.querySelector('.modal, #modal, dialog[open]')));
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(300);
    ok('and cancelling keeps the layout and the exclusion', (await ev(() => window.__sdtWorkspace.A().state.shape)) === 'wide' && (await ev(() => window.__sdtWorkspace.A().state.hand.length)) === 1);

    // ---- job 6: a test inside a test copy: amber, in the copy's own test log, never in the real log ----
    await open(SET);
    const nReal = (await A()).log.length;
    await q('button[data-do="testcopy"]').click(); await page.waitForSelector('.dw[data-copy]');
    const cell = q('tr[data-row="2"] td.dw-cell:nth-child(3) input'); await cell.fill('29.5'); await cell.press('Tab');
    await page.waitForFunction(() => /1 value edited/.test(document.querySelector('.dw-band').textContent));
    await q('select[aria-label="Copy test"]').selectOption('welch');
    await q('button[data-do="copy-show"]').click();
    await page.waitForSelector('[data-pan="copy-tests"] [data-res]');
    const tcF = JSON.parse(fs.readFileSync(require('../kept.js')(DATA)('data/made-up-demo.test-1.json'), 'utf8'));
    ok('a test runs inside the test copy, marked amber, with the statistics label, written into the copy’s own test log', (await q('[data-pan="copy-tests"].sdt-play .sdt-playtag').count()) >= 1 && (await q('[data-pan="copy-tests"] .sdt-stats').count()) >= 1 && tcF.testLog.slice(-1)[0].kind === 'test' && /Welch/.test(tcF.testLog.slice(-1)[0].body), tcF.testLog && tcF.testLog.slice(-1));
    await shot('day-8-copy-test');
    await q('button[data-do="back"]').click(); await page.waitForSelector('.dw[data-set]');
    ok('and the real log did not change', (await A()).log.length === nReal);

    // ---- the panels: a jump bar; the large table shows more rows on request ----
    await q('button[data-jump="log"]').click(); await page.waitForTimeout(500);
    ok('the jump bar takes the keyboard to a panel (Log)', await ev(() => document.activeElement && document.activeElement.closest('[data-pan="log"]') !== null));
  } catch (e) { ok('the check ran to the end', false, String(e && e.message || e).slice(0, 600)); }
  return { pass: steps.every(s => s.pass), failed: steps.filter(s => !s.pass), steps: steps.length };
};
