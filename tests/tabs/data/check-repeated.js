// The Data workspace's notice about repeated rows (item 43, phase 0; 2026-11-29). A step file for the checks' Playwright runner (shot.js), on a fresh
// figures folder: it writes its own three made-up data sets into data/ first. All data is made up.
// - fixture-repeated-made-up.csv: 30 participants (participant_id P01..P30) in 2 groups, each measured in 6 weeks (180 rows). Since the reading
//   (item 43, phase 1) the workspace reads participant_id as the unit at once; viewing writes nothing (the file and its head stay the same when it
//   is opened twice). When the user says each row is independent (Unit: none), the notice shows above Tests and Plot (nothing that warned before
//   goes silent), says 6 on average, blocks nothing (a test still runs), is logged once with the first entry the user makes (also after opening the
//   set again), and plots placed from it say "rows" on their n row. With participant_id set as the unit again the notice goes, and the placed plots
//   are NOT changed by it: each is flagged in the Plot panel and in the figure's check until the user chooses "Show the participants instead"
//   (the plot then counts participants: n row "participants") or "Keep, and say so" (n row "rows (not independent)"), each logged.
// - two sets where it must NOT show: fixture-rownumber-made-up.csv (a column "id" that is a row number: every value once) and
//   fixture-onerow-made-up.csv (one row per subject, with a plate column that holds both groups: a batch, never claimed).
// - the rule on made-up tables: it fires when at least half of the ids have 2 or more rows (120 ids x 12 rows), not for 119 single ids and one id
//   with 1,000 rows; ids are compared after trimming ('1' and '1.0' stay two ids) and empty ids are left out.
// Returns {pass, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const SETS = { rep: 'made-up-repeated.csv', rowno: 'made-up-rownumber.csv', one: 'made-up-onerow.csv' };
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'fixture-repeated-made-up.csv'), path.join(DATA, 'data', SETS.rep));
  fs.copyFileSync(path.join(__dirname, 'fixture-rownumber-made-up.csv'), path.join(DATA, 'data', SETS.rowno));
  fs.copyFileSync(path.join(__dirname, 'fixture-onerow-made-up.csv'), path.join(DATA, 'data', SETS.one));
  const toList = async () => { if (await q('button[data-do="list"]').count()) await q('button[data-do="list"]').click(); else await ev(() => window.__sdtWorkspace.list()); await page.waitForSelector('.sdt[data-tab="workspace"] [data-n="' + SETS.rep + '"]', { timeout: 10000 }); };
  const open = async n => { await toList(); await q('[data-n="' + n + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + n + '"]'); await page.waitForTimeout(400); };
  const notice = () => ev(() => { const n = document.querySelector('.sdt[data-tab="workspace"] .dw [data-warn="repeated"]'); if (!n) return null;
    const next = n.nextElementSibling; return { text: n.textContent, before: next ? next.getAttribute('data-pan') || next.className : '' }; });
  const logged = async () => (await A()).log.filter(e => e.kind === 'notice-repeated');
  page.setDefaultTimeout(10000);
  try {
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    // ---- the repeated-measures set ----
    await open(SETS.rep);
    // viewing writes nothing: the reading is shown, but the analysis file (its bytes and its head) stays as the first opening wrote it
    const kept = require('../kept.js')(DATA), ap = await ev(() => window.__sdtWorkspace.W().ap);
    const bytes = async () => { let a = '', b = null; for (let i = 0; i < 20 && a !== b; i++) { a = b; await page.waitForTimeout(250); try { b = fs.readFileSync(kept(ap), 'utf8'); } catch (e) { b = ''; } } return b; };
    const reading = () => ev(() => { const n = document.querySelector('.sdt[data-tab="workspace"] [data-reading="groups"] .dw-read-s'); return n ? n.textContent : ''; });
    const b0 = await bytes(), h0 = (await A()).head, shown0 = await reading();
    await open(SETS.one); await open(SETS.rep);
    const b1 = await bytes(), h1 = (await A()).head;
    ok('opening the set twice leaves its analysis file and its head unchanged (the reading shown, not yet logged)', /^6 weekly measurements \(week 1–6\) of 30 participants in 2 groups/.test(shown0) && !(await notice()) && b0 && b1 === b0 && h1 === h0 && !(await logged()).length && !(await A()).log.some(e => e.kind === 'roles') && JSON.parse(b1).head === h0, { shown0, same: b1 === b0, h0, h1, logged: (await logged()).length });
    // the user says each row is independent: the notice of before shows (nothing that warned before goes silent)
    await q('select[aria-label="Subject column"]').selectOption(''); await page.waitForTimeout(400);
    await q('select[aria-label="Value column"]').selectOption('outcome'); await page.waitForTimeout(400);
    const n1 = await notice();
    ok('repeated rows: the notice shows, with the column, 6 rows on average (from 6 to 6), the 30 ids in 180 rows, and what to do', !!n1 && /On average each participant_id has 6 rows \(from 6 to 6; 30 participant_id values in 180 rows\)/.test(n1.text) && /not independent/.test(n1.text) && /Summarize per participant_id/.test(n1.text), n1);
    ok('…right above the Tests panel (and Plot after it)', !!n1 && /tests/i.test(n1.before), n1 && n1.before);
    await shot('repeated-1-notice');
    await q('select[aria-label="Test"]').selectOption('welch');
    await q('button[data-do="show"]').click();
    const res = await page.waitForSelector('.sdt[data-tab="workspace"] .dw [data-res]', { timeout: 8000 }).then(() => true, () => false);
    ok('a warning, never a block: the test still runs and its result shows', res);
    let L = await logged();
    ok('logged once in the analysis log, with the column and the counts', L.length === 1 && L[0].col === 'participant_id' && L[0].units === 30 && L[0].rows === 180 && /not independent/.test(L[0].body), L);
    // a plot placed from it: n counts rows, and says so (two of them: for the two choices below). (Phase 1: with no unit and a time column the
    // time course is suggested first; these are dot plots, as before)
    await q('button[data-do="kind-dot"]').click(); await page.waitForTimeout(300);
    await q('button[data-do="plot"]').click();
    await page.waitForFunction(() => (window.__sdtWorkspace.A().placed || []).length > 0, null, { timeout: 8000 });
    const pid = await ev(() => window.__sdtWorkspace.A().placed.slice(-1)[0].element);
    await q('button[data-do="plot"]').click();
    await page.waitForFunction(() => (window.__sdtWorkspace.A().placed || []).length > 1, null, { timeout: 8000 });
    const pid2 = await ev(() => window.__sdtWorkspace.A().placed.slice(-1)[0].element);
    const plot = (id = pid) => ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? { nLabel: o.nLabel, rows: o.table.trim().split('\n').length - 1, subj: o.colSubject, check: fig.check([id]).filter(r => /counts rows/.test(r.msg)).map(r => r.level + ': ' + r.msg) } : null; }, id);
    const p1 = await plot();
    ok('the placed plot\'s n row says "rows" (its table holds the 180 rows)', p1 && p1.nLabel === 'rows' && p1.rows === 180, p1);
    const drawn = await ev(id => { const g = document.querySelector('#content [data-id="' + id + '"]'); return g ? g.textContent : ''; }, pid);
    ok('…and the figure draws it under the plot', /rows/.test(drawn), drawn.slice(0, 200));
    // opened again: not logged a second time
    await open(SETS.one); await open(SETS.rep);
    L = await logged();
    ok('opened again: the notice shows again and is not logged a second time', !!(await notice()) && L.length === 1, L.length);
    // participant_id as the unit again: the notice goes; the placed plots are flagged, never changed until the user chooses (design 43, 3.4)
    await q('select[aria-label="Subject column"]').selectOption('participant_id'); await page.waitForTimeout(1200);
    const n2 = await notice(), p2 = await plot(), p2b = await plot(pid2);
    const flags = await q('.dw-placed li[data-flag="rows"]').allTextContents();
    ok('with participant_id as the unit the notice goes, and the placed plots are not changed: still "rows", no subject (pin changed in phase 1: before, the plot followed)', !n2 && p2 && p2.nLabel === 'rows' && p2.subj === '' && p2.rows === 180 && p2b.nLabel === 'rows', { n2, p2, p2b });
    ok('…each is flagged in the Plot panel ("It counts rows as n (90 per group); this data set has 15 participants per group") with the two choices', flags.length === 2 && flags.every(t => /It counts rows as n \(90 per group\); this data set has 15 participants per group/.test(t)) && (await q('button[data-do="placed-units"]').count()) === 2 && (await q('button[data-do="placed-keep"]').count()) === 2, flags);
    ok('…and in the figure\'s check (a warn row naming the two choices)', p2.check.length === 1 && /^warn: data plot: it counts rows as n \(90 per group\); this data set has 15 participants per group \(the Data workspace reads participant_id as the unit\)\. In the Data workspace \(Plot panel\): Show the participants instead, or Keep, and say so$/.test(p2.check[0]), p2.check);
    await shot('repeated-2-subject');
    await q('.dw-placed li[data-el="' + pid + '"] button[data-do="placed-units"]').click(); await page.waitForTimeout(1200);
    const p3 = await plot(), e3 = (await A()).log.filter(e => e.kind === 'plot');
    ok('Show the participants instead: the plot now counts participants (subject participant_id, n row "participants"), its check row gone, logged', p3 && p3.subj === 'participant_id' && p3.nLabel === 'participants' && !p3.check.length && e3.length === 1 && /now shows the participants \(n counts them\) instead of counting rows; your choice/.test(e3[0].body), { p3, e3 });
    await q('.dw-placed li[data-el="' + pid2 + '"] button[data-do="placed-keep"]').click(); await page.waitForTimeout(1200);
    const p4 = await plot(pid2), e4 = (await A()).log.filter(e => e.kind === 'plot');
    const drawn4 = await ev(id => { const g = document.querySelector('#content [data-id="' + id + '"]'); return g ? g.textContent : ''; }, pid2);
    ok('Keep, and say so: the plot keeps its rows and its n row says "rows (not independent)", its check row gone, logged', p4 && p4.subj === '' && p4.nLabel === 'rows (not independent)' && drawn4.replace(/\s+/g, '').includes('rows(notindependent)') && !p4.check.length && e4.length === 2 && /keeps counting rows; its n row says “rows \(not independent\)”; your choice/.test(e4[1].body) && !(await q('.dw-placed li[data-flag="rows"]').count()), { p4, e4: e4.map(e => e.body) });
    // an analysis from before the reading (phase 0: no roles, no unit, its placements without a mode): opened, the reading applies in memory
    // (opening writes nothing), and a plot placed then, which counts rows with its test's bracket, is flagged and left exactly as it is
    await open(SETS.one);
    { const AF = JSON.parse(fs.readFileSync(kept(ap), 'utf8')); delete AF.state.roles; AF.state.subject = ''; for (const x of AF.placed || []) { delete x.mode; delete x.keep; delete x.nl; } fs.writeFileSync(kept(ap), JSON.stringify(AF)); }
    await ev(id => fig.update(id, { nLabel: 'rows' }), pid2); await page.waitForTimeout(800);
    const before5 = await ev(id => { const o = fig.get().objects.find(x => x.id === id); return JSON.stringify([o.table, o.nLabel, o.test, o.colSubject]); }, pid2), b5 = await bytes();
    await open(SETS.rep); await page.waitForTimeout(1200);
    const after5 = await ev(id => { const o = fig.get().objects.find(x => x.id === id); return JSON.stringify([o.table, o.nLabel, o.test, o.colSubject]); }, pid2), p5 = await plot(pid2), b6 = await bytes();
    ok('an analysis from before the reading: read in memory (unit participant_id), the file not written by opening; its old plot of rows (with its bracket) left exactly as it was, flagged in the Plot panel and in the figure\'s check',
      (await q('select[aria-label="Subject column"]').inputValue()) === 'participant_id' && b6 === b5 && after5 === before5 && JSON.parse(after5)[2] === 'welch' && (await q('.dw-placed li[data-el="' + pid2 + '"][data-flag="rows"]').count()) === 1 && p5.check.length === 1, { before5: before5.slice(-60), after5: after5.slice(-60), same: b6 === b5, check: p5.check });
    // ---- the two sets where it must not fire ----
    await open(SETS.rowno);
    ok('a column "id" that is a row number (every value once): no notice, nothing logged', !(await notice()) && !(await logged()).length, await notice());
    await open(SETS.one);
    ok('one row per subject, and a plate that holds both groups (a batch): no notice, nothing logged', !(await notice()) && !(await logged()).length, await notice());
    // the rule itself on the three tables (the same function the panels use)
    const rule = await ev(() => { const S = window.__sdtWorkspace; if (typeof S.repeatedUnit !== 'function') return 'no repeatedUnit'; const W = S.W(); return JSON.stringify(S.repeatedUnit(W.set.T, Object.assign({}, W.A.state, { subject: '' }))); });
    ok('the rule on the one-row set (with no Subject set) claims nothing', rule === 'null', rule);
    // the rule on made-up tables: it fires only when at least half of the ids have 2 or more rows; ids compared after trimming; empty ids left out
    const R = await ev(() => { const S = window.__sdtWorkspace, st = { group: 'group', value: 'value', subject: '' };
      const T = ids => ({ cols: [{ name: 'participant_id', raw: ids }, { name: 'group', raw: ids.map((x, i) => i % 2 ? 'a' : 'b') }, { name: 'value', raw: ids.map((x, i) => String(i)) }] });
      const many = []; for (let p = 1; p <= 120; p++) for (let k = 0; k < 12; k++) many.push('P' + p);
      const skew = []; for (let p = 1; p <= 119; p++) skew.push('S' + p); for (let k = 0; k < 1000; k++) skew.push('S0');
      const trim = ['1', ' 1', '1 ', '2', '2', '3', '3', '', '  ', '', '', '', '', '', ''];   // 3 ids of 2 or 3 rows; the empty ones are not counted
      const dot = ['1', '1.0', '2', '2.0', '3', '3.0'];   // six different labels, each once
      const f = ids => { const r = S.repeatedUnit(T(ids), st); return r ? { units: r.units, rows: r.rows, avg: r.avg, lo: r.lo, hi: r.hi } : null; };
      return { many: f(many), skew: f(skew), trim: f(trim), dot: f(dot) }; });
    ok('120 ids with 12 rows each: the notice fires (12 on average, from 12 to 12)', R.many && R.many.units === 120 && R.many.rows === 1440 && R.many.avg === 12 && R.many.lo === 12 && R.many.hi === 12, R.many);
    ok('119 ids with one row and one id with 1,000 rows: no notice (most ids do not repeat)', R.skew === null, R.skew);
    ok('ids compared after trimming, empty ids left out (3 ids in 7 rows, from 2 to 3)', R.trim && R.trim.units === 3 && R.trim.rows === 7 && R.trim.lo === 2 && R.trim.hi === 3, R.trim);
    ok("'1' and '1.0' are two different ids: six labels each once, no notice", R.dot === null, R.dot);
  } catch (e) { ok('the check ran to the end', false, String(e && e.message || e).slice(0, 600)); }
  return { pass: steps.every(s => s.pass), failed: steps.filter(s => !s.pass), steps: steps.length };
};
