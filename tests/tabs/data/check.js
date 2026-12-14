// The Data workspace tab's check (item 27, first version). A step file for shot.js:
//   sh <this folder>/seed.sh ; node shot.js workspace tests/tabs/data/check.js
// It drives the tab in Chromium through its main flows and compares every number with ref.json (made by make-ref.py with SciPy).
// Returns {pass, failed, steps}; screenshots go to the run's workspace/ folder.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
module.exports = async (page, ctx, { OUT, shot }) => {
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref.json'), 'utf8'));
  const DATA = process.env.DATA, SET = 'made-up-demo.csv';
  const steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const logLen = () => ev(() => window.__sdtWorkspace.A().log.length);
  const kinds = () => ev(() => window.__sdtWorkspace.A().log.map(e => e.kind));
  const close = (a, b, rel, abs) => (a === b) || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(abs || 0, (rel || 1e-10) * Math.abs(b)));

  page.setDefaultTimeout(10000);
  try {
  await ev(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
  // 1. open the data set from the list
  await q('[data-n="' + SET + '"] button[data-do="open"]').click();
  await page.waitForSelector('.dw[data-set="' + SET + '"]');
  ok('opened from the list', true);
  ok('experimental label shown', await page.locator('.sdt[data-tab="workspace"] .sdt-exp').isVisible());
  const rowsShown = await q('.dw-t tbody tr').count();
  ok('table shows all 27 rows', rowsShown === 27, rowsShown);
  ok('a real data set has no field in its table', (await q('.dw-tw input, .dw-tw textarea, .dw-tw [contenteditable]').count()) === 0);
  const A0 = await ev(() => window.__sdtWorkspace.A());
  ok('import entry first', A0.log[0] && A0.log[0].kind === 'import', A0.log[0]);
  ok('SHA-256 of the stored file = hashlib', A0.versions[0].stored.sha256 === REF.sha256File, [A0.versions[0].stored.sha256, REF.sha256File]);
  ok('SHA-256 of the values text = hashlib', A0.versions[0].values.sha256 === REF.sha256Values, [A0.versions[0].values.sha256, REF.sha256Values]);
  const canon = await ev(() => window.__sdtWorkspace.canonText(window.__sdtWorkspace.W().set.T));
  ok('canonical values text = the reference script', canon === REF.canon, canon.slice(0, 200));
  await shot('ws-1-opened');

  // 2. every reference number, through the tab's own compute (STATS.describe, the rules, the editor's dpStats)
  const bad = await ev(REF => {
    const W = window.__sdtWorkspace.W(), T = W.set.T, out = [], near = (a, b, rel, abs) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(abs || 0, rel * Math.abs(b)));
    let checked = 0;
    for (const c of REF.cases) {
      const hand = c.hand.map(row => ({ row }));
      for (const r of c.results) {
        const st = { group: 'group', value: 'value', subject: '', rule: c.rule, hand, test: { test: r.test, compare: 'all', correct: r.correct } };
        const C = window.__sdtWorkspace.compute(T, st);
        if ([...C.excluded].sort((a, b) => a - b).join() !== c.excluded.join()) out.push([c.id, 'excluded', [...C.excluded], c.excluded]);
        if (C.order.join() !== REF.order.join()) out.push([c.id, 'order', C.order]);
        for (const [mine, theirs, lab] of [[C.describeAll, c.describeAll, 'all'], [C.describeKept, c.describeKept, 'kept']])
          theirs.forEach((d, i) => { for (const k of ['n', 'mean', 'sd', 'sem', 'median', 'q1', 'q3', 'min', 'max']) { checked++; if (!near(mine[i][k], d[k], 1e-12, 1e-12)) out.push([c.id, lab, i, k, mine[i][k], d[k]]); }
            for (const j of [0, 1]) { checked++; if (!near(mine[i].ci[j], d.ci[j], 1e-10, 1e-12)) out.push([c.id, lab, i, 'ci', mine[i].ci[j], d.ci[j]]); } });
        for (const side of ['all', 'kept']) {
          const R = C.results[side], E = r[side], tukey = r.test === 'anova';
          if (E.overall) { checked += 2; if (!R.overall || !near(R.overall.stat, E.overall.stat, 1e-10) || !near(R.overall.p, E.overall.p, 1e-9, 1e-14)) out.push([c.id, r.test, side, 'overall', R.overall, E.overall]); }
          if (r.test === 'kruskal') continue;
          for (const e of E.pairs) {
            const m = R.rows.find(x => x.a === e.a && x.b === e.b); checked += 2;
            if (!m) { out.push([c.id, r.test, side, 'no pair', e.a, e.b]); continue; }
            if (!near(m.p, e.p, tukey ? 0 : 1e-9, tukey ? 1e-7 : 1e-14)) out.push([c.id, r.test, side, 'p', e.a, e.b, m.p, e.p]);
            if (!near(m.padj, e.padj, tukey ? 0 : 1e-9, tukey ? 1e-7 : 1e-14)) out.push([c.id, r.test, side, 'padj', e.a, e.b, m.padj, e.padj]);
            if (e.stat != null) { checked++; if (!near(m.stat, e.stat, 1e-10)) out.push([c.id, r.test, side, 'stat', m.stat, e.stat]); }
          }
        }
      }
    }
    return { out, checked };
  }, REF);
  ok('all reference numbers equal (' + bad.checked + ' compared)', bad.out.length === 0, bad.out.slice(0, 8));

  // 3. a test, shown: setup + result entries; shown again: nothing more
  await q('select[aria-label="Test"]').selectOption('welch');
  await q('button[data-do="show"]').click();
  await page.waitForSelector('.dw [data-res]');
  let K = await kinds();
  ok('Show results writes groups then test', K.join() === 'import,groups,test', K);
  const want = REF.cases[0].results[0].all.pairs.map(p => p.padj);
  const shown = await q('.dw [data-res] tbody tr td:nth-child(3)').allTextContents();
  const fmt = p => p < 1e-4 ? '< 0.0001' : (p >= .9995 ? '1.0' : p.toPrecision(2));
  ok('p values on screen = SciPy (rounded as shown)', shown.join('|') === want.map(fmt).join('|'), [shown, want.map(fmt)]);
  ok('statistics label beside the result', (await q('.dw-res .sdt-stats').count()) === 1);
  await q('button[data-do="show"]').click();
  ok('the same result shown again adds nothing', (await logLen()) === 3, await kinds());

  // 4. a fumble: change the group column, undo, show: no entry
  await q('select[aria-label="Group column"]').selectOption('plate');
  await q('button[data-do="undo"]').click();
  await q('button[data-do="show"]').click();
  ok('an undone pending change leaves no entry', (await logLen()) === 3, await kinds());

  // 5. the rule: logged at once with the count, flagged after results; then with/without results
  await q('select[aria-label="Kind of rule"]').selectOption('tukey');
  await q('button[data-do="rule-apply"]').click();
  await page.waitForFunction(() => window.__sdtWorkspace.A().log.some(e => e.kind === 'rule'));
  const ruleE = await ev(() => window.__sdtWorkspace.A().log.find(e => e.kind === 'rule'));
  ok('rule logged at once, after 1 result, flagged', ruleE.shownBefore === 1 && ruleE.flagged && /after 1 test result/.test(ruleE.body), ruleE);
  ok('row 9 struck through by the rule', await page.waitForSelector('.dw tr[data-row="9"].dw-x', { timeout: 5000 }).then(() => true, () => false));
  ok('results greyed until Show results', await page.waitForSelector('.dw .dw-stale', { timeout: 5000 }).then(() => true, () => false));
  await q('button[data-do="show"]').click();
  await page.waitForSelector('.dw [data-res]');
  const kept = await q('.dw [data-res] tbody tr td:nth-child(5)').allTextContents(), wantK = REF.cases[1].results[0].kept.pairs.map(p => fmt(p.padj));
  ok('with-exclusions p values = SciPy (Tukey 1.5)', kept.join('|') === wantK.join('|'), [kept, wantK]);
  const nK = await q('.dw [data-res] tbody tr td:nth-child(4)').allTextContents();
  ok('n with exclusions shown (control lost 1)', nK[0] === '8 / 9', nK);
  await shot('ws-2-rule-results');

  // 6. hand exclusion, flagged; then undone (an undo entry)
  await q('tr[data-row="13"] button[data-do="exclude"]').click();
  await q('.dw-form input').fill('made-up reason: a plate was dropped');
  await shot('ws-3-hand-form');
  await q('button[data-do="exclude-ok"]').click();
  await page.waitForFunction(() => window.__sdtWorkspace.A().log.some(e => e.kind === 'exclude-hand'));
  const he = await ev(() => window.__sdtWorkspace.A().log.find(e => e.kind === 'exclude-hand'));
  ok('hand exclusion logged, flagged, with its reason', he.flagged && he.row === 13 && /dropped/.test(he.body), he);
  ok('row 13 marked by hand', await page.waitForFunction(() => { const t = document.querySelector('.dw tr[data-row="13"] td.dw-why'); return t && t.textContent === 'by hand'; }, null, { timeout: 5000 }).then(() => true, () => false));
  await q('button[data-do="undo"]').click();
  await page.waitForFunction(() => window.__sdtWorkspace.A().log.slice(-1)[0].kind === 'undo');
  ok('undoing a hand exclusion writes undo', (await kinds()).slice(-1)[0] === 'undo', await kinds());
  ok('row 13 back in', await page.waitForFunction(() => document.querySelector('.dw tr[data-row="13"]') && !document.querySelector('.dw tr[data-row="13"].dw-x'), null, { timeout: 5000 }).then(() => true, () => false));
  await q('button[data-do="undo"]').click();   // the rule
  await page.waitForFunction(() => window.__sdtWorkspace.A().log.filter(e => e.kind === 'undo').length === 2);
  ok('undoing the rule writes undo; rule gone', (await ev(() => window.__sdtWorkspace.A().state.rule)) === null);

  // 7. the export: plain text, label first, tried and not kept
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), q('button[data-do="export"]').click()]);
  let txt = '';
  if (dl) { const p = await dl.path(); txt = fs.readFileSync(p, 'utf8'); }
  ok('a .txt download', dl && /\.txt$/.test(dl.suggestedFilename()), dl && dl.suggestedFilename());
  ok('export starts with the statistics label', txt.startsWith('Experimental statistics: not peer-reviewed yet.'), txt.slice(0, 80));
  const SN = await ev(() => SiliCoDrawTabs.editor.stats.STATS_NOTE);
  ok('the statistics label is printed once', txt.split(SN).length === 2, txt.slice(0, 400));
  const tk = txt.split('TRIED AND NOT KEPT')[1] || '';
  ok('the Tukey result is under Tried and not kept', /Tukey/.test(tk) && /not kept: rule changed/.test(tk), tk.slice(0, 400));
  ok('the kept Welch result is in the main list', /MAIN LIST[\s\S]*Welch[\s\S]*TRIED AND NOT KEPT/.test(txt));
  ok('no folder path or user name in the export', !/\/tmp\/|\/home\/|alex/i.test(txt));
  fs.writeFileSync(path.join(OUT, 'exported-log.txt'), txt);

  // 8. the chain, checked here with node's own SHA-256 on the file the tab wrote
  const KP = require('../kept.js')(DATA);   // where the store keeps a file (step 5: its own path, beside the data set; before: assets/tabs__...)
  const anFile = KP('data/made-up-demo.analysis.json');
  const AF = JSON.parse(fs.readFileSync(anFile, 'utf8'));
  const cj = v => v === null || typeof v !== 'object' ? JSON.stringify(v) : Array.isArray(v) ? '[' + v.map(cj).join(',') + ']' : '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + cj(v[k])).join(',') + '}';
  let prev = null, chain = true;
  for (const e of AF.log) { const c = Object.assign({}, e); delete c.hash; if (c.prev !== prev || crypto.createHash('sha256').update(cj(c)).digest('hex') !== e.hash) chain = false; prev = e.hash; }
  ok('the analysis file on disk: chain verified by node crypto (' + AF.log.length + ' entries)', chain && AF.head === prev, AF.log.map(e => e.kind));
  ok('the data set file on disk is unchanged', crypto.createHash('sha256').update(fs.readFileSync(path.join(DATA, 'data', SET))).digest('hex') === REF.sha256File);

  // 9. a plot into the open figure through window.fig
  const before = await logLen();
  await q('button[data-do="plot"]').click();
  await page.waitForFunction(n => window.__sdtWorkspace.A().log.length > n, before);
  const pl = await ev(() => fig.get().objects.filter(o => o.type === 'dplot'));
  ok('a dplot in the figure, linked by name, 26 rows', pl.length === 1 && pl[0].dataSet === 'made-up-demo.csv' && pl[0].table.trim().split('\n').length === 27 && pl[0].test === 'welch', pl[0] && { set: pl[0].dataSet, n: pl[0].table.split('\n').length });
  ok('its statistics = the workspace’s (fig.stats)', await ev(() => { const id = fig.get().objects.find(o => o.type === 'dplot').id, S = fig.stats(id); return S && S.comparisons && S.comparisons.length === 3; }));
  ok('used entry', (await kinds()).slice(-1)[0] === 'used', await kinds());

  // 10. a test copy: amber, editable, its own file; the data set and the real log unchanged
  const n0 = await logLen();
  await q('button[data-do="testcopy"]').click();
  await page.waitForSelector('.dw[data-copy]');
  ok('test copy opens amber', (await q('.dw-band.sdt-play .sdt-playtag').count()) === 1);
  await q('tr[data-row="1"] input').first().fill('control');
  const cell = q('tr[data-row="1"] td.dw-cell:nth-child(3) input');
  await cell.fill('99'); await cell.press('Tab');
  await page.waitForFunction(() => /1 value edited/.test(document.querySelector('.dw-band').textContent));
  await shot('ws-4-test-copy');
  const tcFile = KP('data/made-up-demo.test-1.json');
  const tc = JSON.parse(fs.readFileSync(tcFile, 'utf8'));
  ok('test copy file in the Tables tab’s form: parent rows (header first) + edits {row 1, col 1}', tc.test === true && tc.parent.name === SET && Array.isArray(tc.parent.values) && tc.parent.values.length === 28 && tc.parent.v === REF.sha256File
    && tc.edits.length === 1 && tc.edits[0].row === 1 && tc.edits[0].col === 1 && tc.edits[0].new === '99' && tc.edits[0].old === '18.2' && Array.isArray(tc.rowsAdded), { edits: tc.edits, n: tc.parent.values && tc.parent.values.length });
  ok('data set unchanged after editing the copy', crypto.createHash('sha256').update(fs.readFileSync(path.join(DATA, 'data', SET))).digest('hex') === REF.sha256File);

  // 10b. the same file in the real Tables tab: Open in Tables, then Open on it in Tables' list: the whole table with the edit
  const t = s => page.locator('.sdt[data-tab="tables"] ' + s);
  await q('button[data-do="tables"]').click();
  // (assembly 2026-11-27: Tables now takes the handoff and opens the sheet at once; no click in its list)
  ok('Open in Tables opens the copy as a sheet in Tables', await page.waitForSelector('.sdt[data-tab="tables"] table.tb-grid', { timeout: 15000 }).then(() => true, () => false));
  await page.waitForTimeout(500);
  const tg = await ev(() => { const g = document.querySelector('.sdt[data-tab="tables"] table.tb-grid'); return g ? { rows: g.querySelectorAll('tbody tr').length, edited: [...g.querySelectorAll('td.edited')].map(x => x.textContent), text: g.textContent.slice(0, 300), band: (document.querySelector('.sdt[data-tab="tables"] .tb-band') || {}).textContent } : null; });
  ok('Tables shows the copy whole (27 data rows) with the edit 99 marked', tg && tg.rows >= 27 && tg.edited.includes('99') && /1 value edited/.test(tg.band || ''), tg);
  await shot('ws-4b-copy-in-tables');
  // the other way: a sheet made in Tables (its own "New sheet from this data set"), with an edit in Tables' form, opened in the workspace
  await t('button[data-act="back"]').first().click().catch(() => {});
  await t('select[aria-label="Data set for a new sheet or a summary table"]').selectOption(SET);
  await t('button[data-act="new-test"]').click();
  await page.waitForSelector('.sdt[data-tab="tables"] table.tb-grid', { timeout: 10000 }).catch(() => {});
  await t('button[data-act="back"]').first().click().catch(() => {});
  await page.waitForTimeout(500);
  const tc2File = KP('data/made-up-demo.test-2.json');
  let tc2 = null; try { tc2 = JSON.parse(fs.readFileSync(tc2File, 'utf8')); } catch (e) { /* none */ }
  ok('Tables made test copy 2 of the same data set', tc2 && tc2.parent && tc2.parent.name === SET, tc2 && Object.keys(tc2));
  if (tc2) { tc2.edits = [{ row: 2, col: 1, old: tc2.parent.values[2][1], new: '999' }]; fs.writeFileSync(tc2File, JSON.stringify(tc2)); }
  await ev(() => SiliCoDrawTabs.open('workspace'));
  await page.waitForSelector('.dw[data-copy]');
  await q('button[data-do="back"]').click(); await page.waitForSelector('.dw[data-set]');
  await q('button[data-do="list"]').click();
  await q('[data-n="' + SET + '"] button[data-do="copy-2"]').click();
  await page.waitForSelector('.dw[data-copy="' + SET + '#2"]');
  const v2 = await q('tr[data-row="2"] td.dw-cell:nth-child(3) input').inputValue(), band2 = await q('.dw-band').textContent();
  ok('a Tables-made copy opens here whole, with its edit (row 2 = 999), same parent', v2 === '999' && /1 value edited/.test(band2) && !/changed since/.test(band2) && (await q('.dw-t tbody tr').count()) === 27, [v2, band2]);
  await shot('ws-4c-tables-copy-here');
  await q('button[data-do="back"]').click();
  await page.waitForSelector('.dw[data-set]');
  ok('making and editing a copy left the real log as it was', (await logLen()) === n0, await kinds());

  // 11. close Home and come back: mounted again on the same data set, the log intact
  await ev(() => fig.home(false)); await page.waitForTimeout(300);
  await ev(() => SiliCoDrawTabs.open('workspace'));
  await page.waitForSelector('.dw[data-set="' + SET + '"]');
  ok('reopened on the same data set with its log', (await logLen()) === n0 && (await ev(() => window.__sdtWorkspace.chainCheck(window.__sdtWorkspace.A()))) === 0);
  await shot('ws-5-reopened');

  // 12. what home-data-open.patch does in Home → Data (not in tonight's editor: simulated here): another section, then "Open in workspace"
  await q('button[data-do="list"]').click();
  await page.waitForSelector('.dw [data-n="' + SET + '"]');
  await ev(() => homeShow('templates')); await page.waitForTimeout(200);   // (another section: since item 68 Home → Data IS the workspace when it is here)
  await ev(n => { sessionStorage.setItem('fig.tab.workspace.want', n); SiliCoDrawTabs.open('workspace'); }, SET);
  ok('Home → Data "Open in workspace" (simulated patch) opens the data set', await page.waitForSelector('.dw[data-set="' + SET + '"]', { timeout: 5000 }).then(() => true, () => false));

  // 13. outside changes: a log entry edited in the file shows as a break; values changed outside are said and logged, never silent
  const AF2 = JSON.parse(fs.readFileSync(anFile, 'utf8'));
  AF2.log[1].body = AF2.log[1].body + ' (edited by hand)';
  fs.writeFileSync(anFile, JSON.stringify(AF2));
  const csvPath = path.join(DATA, 'data', SET);
  fs.writeFileSync(csvPath, fs.readFileSync(csvPath, 'utf8').replace('control,18.2,', 'control,18.3,'));
  await q('button[data-do="list"]').click();
  await q('[data-n="' + SET + '"] button[data-do="open"]').click();
  await page.waitForSelector('.dw[data-set="' + SET + '"]');
  const warn = await q('.dw-warn').allTextContents(), flags = await q('.dw-flag').allTextContents();
  ok('a hand-edited log entry shows as a break at entry 2', warn.some(t => /changed outside SiliCoDraw at entry 2/.test(t)), warn);
  ok('values changed outside are said', flags.some(t => /values of made-up-demo.csv changed/.test(t)), flags);
  const K13 = await kinds();
  ok('and logged as changed-outside (a version 2)', K13.includes('changed-outside') && (await ev(() => window.__sdtWorkspace.A().versions.length)) === 2, K13);
  // the plot placed in step 9 follows the analysis live: its values and result are now those of the changed file, and the new result is logged as shown in the figure
  const lp = await ev(() => { const o = fig.get().objects.find(x => x.type === 'dplot'); return { has183: /\t18\.3\b|18\.3\t/.test(o.table) || o.table.split('\n').some(l => l.split('\t').includes('18.3')), test: o.test }; });
  const lastE = await ev(() => window.__sdtWorkspace.A().log.slice(-1)[0]);
  ok('the placed plot followed the changed values (18.3), and its new result is logged as shown in the figure', lp.has183 && lastE.kind === 'test' && /first shown in figure/.test(lastE.body), [lp, lastE && lastE.body]);
  await shot('ws-6-outside');

  // 14. focus stays on a select after a choice (every choice redraws)
  await q('select[aria-label="Test"]').focus();
  await q('select[aria-label="Test"]').selectOption('student');
  await page.waitForTimeout(200);
  ok('focus stays on the Test select after a choice', (await ev(() => document.activeElement && document.activeElement.getAttribute('aria-label'))) === 'Test', await ev(() => document.activeElement && document.activeElement.tagName));

  // 15. two windows on the same data set: a step in one is taken in by the other; nothing is lost
  const W2 = await ctx.newPage();
  // (item 41) while Home shows its address names no figure, so the second window opens the figure's own address (with ?tabdev, as this page has it)
  await W2.goto(new URL('/?file=' + encodeURIComponent(await ev(() => FILE)) + '&tabdev=1', page.url()).href, { waitUntil: 'load' });
  await W2.waitForFunction(() => window.SiliCoDrawTabs && window.fig, null, { timeout: 30000 });
  await W2.evaluate(() => SiliCoDrawTabs.open('workspace'));
  await W2.waitForSelector('.dw[data-set="' + SET + '"]', { timeout: 20000 });
  const q2 = s => W2.locator('.sdt[data-tab="workspace"] ' + s);
  // (round wrap) window 2's opening may log its first result, which window 1 then takes in and redraws: a click in window 1 during that
  // redraw lands on a row that is being replaced. Before each window's click: the file and both windows hold the same log, two looks in a row.
  const logQuiet = async () => { let last = '', same = 0; for (let i = 0; i < 60 && same < 2; i++) { await page.waitForTimeout(250);
    let f = -1; try { f = JSON.parse(fs.readFileSync(anFile, 'utf8')).log.length; } catch (e) { /* being written */ }
    const now = [f, await logLen(), await W2.evaluate(() => window.__sdtWorkspace.A().log.length)], key = now.join();
    same = key === last && now.every(x => x === now[0]) ? same + 1 : 0; last = key; } return same >= 2; };
  await logQuiet();
  await q('tr[data-row="5"] button[data-do="exclude"]').click(); await q('.dw-form input').fill('made-up: window 1'); await q('button[data-do="exclude-ok"]').click();
  ok('window 2 takes in window 1’s exclusion of row 5', await W2.waitForFunction(() => (window.__sdtWorkspace.A().state.hand || []).some(h => h.row === 5), null, { timeout: 8000 }).then(() => true, () => false));
  await logQuiet();
  await q2('tr[data-row="7"] button[data-do="exclude"]').click(); await q2('.dw-form input').fill('made-up: window 2'); await q2('button[data-do="exclude-ok"]').click();
  await page.waitForFunction(() => (window.__sdtWorkspace.A().state.hand || []).some(h => h.row === 7), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  const AF3 = JSON.parse(fs.readFileSync(anFile, 'utf8'));
  ok('the file keeps both windows’ exclusions (rows 5 and 7) and both entries', AF3.state.hand.map(h => h.row).sort().join() === '5,7' && AF3.log.filter(e => e.kind === 'exclude-hand' && (e.row === 5 || e.row === 7)).length === 2, AF3.state.hand.map(h => h.row));
  ok('window 1 shows both', (await ev(() => window.__sdtWorkspace.A().state.hand.map(h => h.row).sort().join())) === '5,7');
  await W2.close();
  // a write from another window that this one did not hear about: not overwritten, said
  const AF4 = JSON.parse(fs.readFileSync(anFile, 'utf8')); AF4.rev = (AF4.rev | 0) + 5; const injected = JSON.stringify(AF4); fs.writeFileSync(anFile, injected);
  await q('select[aria-label="Kind of rule"]').selectOption('mad'); await q('button[data-do="rule-apply"]').click();
  ok('a write from elsewhere is not overwritten; the conflict is said', await page.waitForSelector('.dw [data-warn="conflict"]', { timeout: 8000 }).then(() => true, () => false) && fs.readFileSync(anFile, 'utf8') === injected);
  await shot('ws-7-conflict');
  await q('button[data-do="conflict-ok"]').click();

  // 16. rows shift in the file outside: the hand exclusion of row 7 is not moved silently; "Move it" logs it
  const r7 = await ev(() => window.__sdtWorkspace.W().set.T.cols.map(c => c.raw[6]));
  const lines = fs.readFileSync(csvPath, 'utf8').split('\n'); lines.splice(1, 0, 'control,17.7,P9,no'); fs.writeFileSync(csvPath, lines.join('\n'));
  await q('button[data-do="list"]').click(); await q('[data-n="' + SET + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + SET + '"]');
  const mv = await q('[data-warn="moved"]').allTextContents();
  ok('a hand exclusion that now points at other values is said (rows 5 and 7)', mv.length === 2 && mv.some(x => x.includes('Row 7 was excluded by hand when it held ' + r7.join(', '))), mv);
  await shot('ws-8-moved');
  await q('[data-warn="moved"][data-row-was="7"] button[data-do="hand-move"]').click();
  await page.waitForFunction(() => window.__sdtWorkspace.A().log.slice(-1)[0].kind === 'hand-moved');
  ok('moved to row 8 (the same values), logged', (await ev(() => window.__sdtWorkspace.A().state.hand.map(h => h.row).sort().join())) === '5,8', await ev(() => window.__sdtWorkspace.A().state.hand));

  // 17. the analysis file damaged on disk: said, left as it is, nothing written until the user chooses
  for (let i = 0; i < 50; i++) { try { if (JSON.parse(fs.readFileSync(anFile, 'utf8')).log.slice(-1)[0].kind === 'hand-moved') break; } catch (e) { /* being written */ } await page.waitForTimeout(100); }   // the tab's save has landed
  const good = fs.readFileSync(anFile, 'utf8'), half = good.slice(0, Math.floor(good.length / 2)); fs.writeFileSync(anFile, half);
  await q('button[data-do="list"]').click(); await q('[data-n="' + SET + '"] button[data-do="open"]').click();
  ok('a damaged analysis file is said', await page.waitForSelector('.dw [data-warn="damaged"]', { timeout: 8000 }).then(() => true, () => false));
  await q('select[aria-label="Kind of rule"]').selectOption('tukey'); await q('button[data-do="rule-apply"]').click(); await page.waitForTimeout(600);
  ok('and is not overwritten by a step', fs.readFileSync(anFile, 'utf8') === half);
  await shot('ws-9-damaged');
  await q('button[data-do="damaged-aside"]').click();
  await page.waitForFunction(() => !document.querySelector('.dw [data-warn="damaged"]'), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  let fresh = null; try { fresh = JSON.parse(fs.readFileSync(anFile, 'utf8')); } catch (e) { /* none */ }
  const trashIx = JSON.parse(fs.readFileSync(path.join(DATA, 'assets', 'tabs__index.json'), 'utf8')).trash || [];
  ok('on the user’s choice: the damaged file goes to the trash (its bytes kept), a new log is kept', fresh && fresh.log[0].kind === 'import' && trashIx.some(x => x.path === 'data/made-up-demo.analysis.json'), trashIx.map(x => x.path));

  // 18. names the store's paths refuse: "_" and over 80 characters (Home → Data allows both)
  const odd = ['under_score_demo.csv', 'made-up-' + 'long'.repeat(21) + '.csv'];
  for (const n of odd) fs.copyFileSync(path.join(__dirname, 'fixture-made-up.csv'), path.join(DATA, 'data', n));
  fs.writeFileSync(path.join(DATA, 'data', 'zz-empty.csv'), 'group,value\n');
  for (const n of odd) {
    await q('button[data-do="list"]').click(); await q('[data-n="' + n + '"] button[data-do="open"]').click();
    const opened = await page.waitForSelector('.dw[data-set="' + n + '"]', { timeout: 8000 }).then(() => true, () => false);
    ok('opens ' + n.slice(0, 30) + '… (' + n.length + ' characters), fingerprint = hashlib', opened && (await ev(() => window.__sdtWorkspace.A().versions[0].stored.sha256)) === REF.sha256File, await q('.dw-flag').allTextContents());
    if (opened) { await q('button[data-do="testcopy"]').click(); ok('and makes a test copy of it', await page.waitForSelector('.dw[data-copy]', { timeout: 8000 }).then(() => true, () => false)); await q('button[data-do="back"]').click(); await page.waitForSelector('.dw[data-set="' + n + '"]'); }
  }
  // 19. a header-only table: said plainly, no empty results
  await q('button[data-do="list"]').click(); await q('[data-n="zz-empty.csv"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="zz-empty.csv"]');
  const ef = await q('.dw-flag').allTextContents();
  ok('a header-only table says it has no rows (not "wide"), no tests offered', ef.some(x => /no rows/.test(x)) && !ef.some(x => /wide/.test(x)) && (await q('[data-why="no-tests"]').count()) === 1 && (await q('[data-res]').count()) === 0, ef);

  // 20. undo survives a reload
  await q('button[data-do="list"]').click(); await q('[data-n="' + SET + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + SET + '"]');
  await q('select[aria-label="Group column"]').selectOption('plate'); await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.SiliCoDrawTabs && window.fig, null, { timeout: 30000 });
  await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.dw[data-set="' + SET + '"]', { timeout: 20000 });
  ok('after a reload Undo is there', !(await q('button[data-do="undo"]').isDisabled()));
  await q('button[data-do="undo"]').click(); await page.waitForTimeout(300);
  ok('and puts the group column back', (await ev(() => window.__sdtWorkspace.A().state.group)) === 'group');
  } catch (e) { ok('the check ran to the end', false, String(e && e.message || e).slice(0, 600)); }
  return { pass: steps.every(s => s.pass), failed: steps.filter(s => !s.pass), steps: steps.length };
};
