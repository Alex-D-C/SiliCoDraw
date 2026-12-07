// The Data workspace's "Things to check" (item 70, 2026-12-01). A step file for the checks' Playwright runner (shot.js), at the tester's screen
// size (W=1366 H=768), on a fresh figures folder: it writes its own made-up data sets into data/ first. All data is made up. Real clicks.
// What each step proves:
// - a table with one planted slip of each kind (fixture-slips-made-up.csv, its rows named in ref-outcome.json) shows the count in the header
//   strip, and the panel lists each slip with the rows it is on; the chip takes the keyboard to the panel; the jump bar names it
// - Show the rows shows those rows of the file, the column marked; Exclude… asks for a reason (filled in, changeable); Cancel writes nothing;
//   Exclude writes one hand exclusion per row into the log with the reason, the stored file stays byte for byte the same, Undo takes the
//   exclusion back (the log keeps both: entries are never removed)
// - a category spelled two ways is suggested, never merged: the groups stay apart
// - a clean table says one quiet line; a table with missing follow-ups lists the empty cells and the dropout per group, says when it differs
//   between the groups, and the test result and the plot say how missing values were treated
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-outcome.json'), 'utf8'));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { slips: 'made-up-slips.csv', clean: 'made-up-clean.csv', cluster: 'made-up-cluster.csv' };
  const SRC = { slips: 'fixture-slips-made-up.csv', clean: 'fixture-clean-made-up.csv', cluster: 'fixture-cluster-made-up.csv' };
  for (const k of Object.keys(SETS)) fs.copyFileSync(path.join(__dirname, SRC[k]), path.join(DATA, 'data', SETS[k]));
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const item = (k, col) => q('[data-pan="quality"] li[data-qc="' + k + '"]' + (col ? '[data-col="' + col + '"]' : ''));
  const entries = async k => (await A()).log.filter(e => e.kind === k);
  try {
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- data files dropped on the list of data sets (Home's own drop, item 70): taken in, listed, and the drop frame goes ----------
    await ev(() => window.__sdtWorkspace.list()); await settle(500);
    const dropped = await ev(() => { const L = document.querySelector('.sdt[data-tab="workspace"] .dw'), H = document.querySelector('#home'), mk = t => { const dt = new DataTransfer(); dt.items.add(new File(['group,value\nA,1\nA,2\nB,3\nB,4\n'], 'made-up-dropped.csv', { type: 'text/csv' })); return new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }); };
      L.dispatchEvent(mk('dragover')); const over = H.classList.contains('dropping') && H.dataset.drop === 'data'; L.dispatchEvent(mk('drop')); return { over, after: H.classList.contains('dropping') }; });
    await page.waitForSelector('.sdt[data-tab="workspace"] .dw-item[data-n="made-up-dropped.csv"]', { timeout: 8000 }).catch(() => {});
    ok('a CSV dropped on the list of data sets: “Drop to add data files” while over it, the frame gone after the drop, and the list shows the new data set', dropped.over && !dropped.after && (await q('.dw-item[data-n="made-up-dropped.csv"]').count()) === 1, dropped);

    // ---------- one slip of each kind ----------
    const bytes0 = fs.readFileSync(path.join(DATA, 'data', SETS.slips));
    await open(SETS.slips);
    const chip = q('.dw-bar [data-do="quality-jump"]');
    ok('the header strip says how many things to check: “14 things to check”', (await chip.count()) === 1 && (await chip.textContent()) === '14 things to check' && (await chip.getAttribute('data-n')) === '14', (await chip.count()) && await chip.textContent());
    ok('the jump bar names the panel “Things to check”, after Table', (await q('.dw-jump [data-jump]').allTextContents()).slice(0, 3).join('|') === 'Table|Things to check|Groups', await q('.dw-jump [data-jump]').allTextContents());
    await chip.click(); await settle(700);
    ok('the chip takes the keyboard to the panel', await ev(() => { const a = document.activeElement; return !!a && a.tagName === 'H3' && a.textContent === 'Things to check'; }), await ev(() => document.activeElement && document.activeElement.outerHTML.slice(0, 80)));
    const P = REF.slips.planted, kinds = await q('[data-pan="quality"] li[data-qc]').evaluateAll(L => L.map(li => li.dataset.qc + ':' + li.dataset.col));
    const want = ['empty:weight_g', 'standin:weight_g', 'text:length_mm', 'tenfold:dose_mg', 'sentinel:weight_g', 'range:viability_pct', 'negative:cells', 'negative:time_h', 'event:dead', 'scale:score_1to5', 'spelling:group', 'dupid:sample_id', 'duprow:', 'derived:live_fraction'];
    ok('every planted slip is listed once, on its column (' + want.length + ' lines)', kinds.slice().sort().join() === want.slice().sort().join(), kinds);
    const t = async (k, col) => (await item(k, col).locator('.dw-qc-t').textContent());
    ok('…each names its rows: the -999 in row ' + P.sentinel[0].row + ' “looks like a code for missing”; ' + P.tenfold[0].value + ' in row ' + P.tenfold[0].row + ' about 10 times the rest; the 6 on a scale declared 1–5; the event that is 2; the derived fraction of row ' + P.derived[0].row,
      /^weight_g: -999 in row 36 sits far outside the rest of the column \(.*\): it looks like a code for missing\. It is read as a number now\.$/.test(await t('sentinel')) && /^dose_mg: 31 in row 12 is about 10 times the column’s other values/.test(await t('tenfold')) && (await t('scale')) === 'score_1to5: 6 (row 33) outside the scale 1–5 its name declares' && (await t('event')) === 'dead: 2 (row 30) where every other value is 0 or 1 (an event: happened or not)' && /^live_fraction is not live \/ total in row 38, as it is on every other row/.test(await t('derived')),
      [await t('sentinel'), await t('tenfold'), await t('scale'), await t('event'), await t('derived')]);
    ok('…a column of numbers read as text because of “12,4”, “8.1a” and “?”, each with what it looks like', (await t('text')) === 'length_mm is read as text, not as numbers, because of 3 cells: row 14 “12,4” (a comma for the decimal point?), row 15 “8.1a” (a stray character?), row 16 “?” (a code for missing?). To use it as numbers, correct the file and import it again (Import a corrected file…).', await t('text'));
    // show the rows
    await item('sentinel').locator('button[data-do="qc-show"]').click(); await settle(300);
    const shownRows = await item('sentinel').locator('[data-qc-rows] tbody tr').evaluateAll(L => L.map(r => r.dataset.row));
    const marked = await item('sentinel').locator('[data-qc-rows] tbody td.dw-qc-c').allTextContents();
    ok('Show the rows: row 36 of the file, its weight_g marked (-999)', shownRows.join() === '36' && marked.join() === '-999', { shownRows, marked });
    await item('sentinel').locator('button[data-do="qc-show"]').click(); await settle(300);
    ok('…and Hide the rows folds them again', (await item('sentinel').locator('[data-qc-rows]').count()) === 0);
    // Exclude…: Cancel writes nothing; Exclude writes the hand exclusion with the reason; the file is unchanged; Undo takes it back
    const log0 = (await A()).log.length;
    await item('tenfold').locator('button[data-do="qc-exclude"]').click(); await settle(300);
    const reason = await item('tenfold').locator('[data-qc-form] input').inputValue();
    ok('Exclude… asks first, with a reason filled in that can be changed', /^looks like a slip: dose_mg: 31 in row 12/.test(reason), reason);
    await item('tenfold').locator('button[data-do="qc-exclude-cancel"]').click(); await settle(300);
    ok('…Cancel writes nothing (no exclusion, no log entry)', (await A()).log.length === log0 && !((await A()).state.hand || []).length && (await item('tenfold').locator('[data-qc-form]').count()) === 0);
    await item('tenfold').locator('button[data-do="qc-exclude"]').click(); await settle(300);
    await item('tenfold').locator('[data-qc-form] input').fill('dose typed with the decimal point slipped (made-up)');
    await item('tenfold').locator('button[data-do="qc-exclude-ok"]').click(); await settle(700);
    const H = (await A()).state.hand || [], EH = await entries('exclude-hand');
    ok('…Exclude: row 12 excluded by hand, logged with the reason', H.length === 1 && H[0].row === 12 && EH.length === 1 && EH[0].row === 12 && /reason: dose typed with the decimal point slipped \(made-up\)/.test(EH[0].body), { H, EH });
    ok('…the line says so and offers no second exclusion; the table marks row 12 excluded', /excluded by hand/.test(await item('tenfold').textContent()) && (await item('tenfold').locator('button[data-do="qc-exclude"]').count()) === 0 && (await q('[data-pan="table"] tr.dw-x[data-row="12"]').count()) === 1, await item('tenfold').textContent());
    ok('…the stored file is byte for byte as it was (the program never changes a value)', Buffer.compare(fs.readFileSync(path.join(DATA, 'data', SETS.slips)), bytes0) === 0);
    await q('.dw-bar button[data-do="undo"]').click(); await settle(700);
    ok('…Undo takes the exclusion back; the log keeps the entry (entries are never removed)', !((await A()).state.hand || []).length && (await entries('exclude-hand')).length === 1);
    // a category spelled two ways: suggested, never merged
    const groups = await ev(() => { const W = window.__sdtWorkspace, S = W.A().state; return W.compute(W.W().set.T, S).order; });
    // (item 87, round 1, the owner's request: names that differ only in letter case or spaces are one group; a one-letter typo is suggested, never merged)
    ok('a category spelled three ways: Control is read as control (letter case only), contol is suggested and kept apart, and the line says both', /“control” \(18\), “Control” \(1\), “contol” \(1\) look like one category spelled in several ways\. Names that differ only in letter case or spaces are read as one group in this analysis .*; the others are kept apart/.test(await t('spelling')) && ['control', 'contol', 'treated'].every(g => groups.includes(g)) && !groups.includes('Control'), { t: await t('spelling'), groups });
    await shot('quality-slips');

    // ---------- nothing to check ----------
    await open(SETS.clean);
    ok('a table with nothing to check: one quiet line, and the header strip says “Nothing to check”', (await q('[data-pan="quality"] [data-quality="clean"]').textContent()) === 'Nothing to check found: 24 rows, no empty cells.' && (await q('.dw-bar [data-do="quality-jump"]').textContent()) === 'Nothing to check' && (await q('[data-pan="quality"] li').count()) === 0);

    // ---------- missing follow-ups ----------
    await open(SETS.cluster);
    const dq = await t('dropout');
    ok('missing follow-ups: the empty cells, and the dropout per arm, said to differ (5 of 60 against 1 of 60)', (await item('empty', 'score_followup').count()) === 1 && dq === '6 rows have score_baseline but no score_followup: 5 of 60 in control, 1 of 60 in intervention. The share is not the same in each group: dropout that differs between groups can bias the comparison.', dq);
    ok('…no Exclude… for missing values (they are left out of each analysis already)', (await item('dropout').locator('button[data-do="qc-exclude"]').count()) === 0 && (await item('empty').locator('button[data-do="qc-exclude"]').count()) === 0);
    await q('[data-pan="tests"] select[aria-label="Test"]').selectOption('welch'); await settle(300);
    await q('[data-pan="tests"] button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]'); await settle(400);
    const mt = await q('[data-pan="tests"] [data-missing="test"]').textContent().catch(() => '');
    ok('the test result says how missing values were treated', mt === 'Missing values: 6 rows with no score_followup are left out of this test (never read as 0); each clinic’s mean uses the rows it has. n counts what is left.', mt);
    const mp = await q('[data-pan="plot"] [data-missing="plot"]').textContent().catch(() => '');
    ok('…and so does the plot', mp === 'Missing values: 6 rows with no score_followup are left out of this plot (never read as 0); each clinic’s mean uses the rows it has. n counts what is left.', mp);
    await shot('quality-cluster');
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 21, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
