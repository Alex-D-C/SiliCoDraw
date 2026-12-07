// The Data workspace reads a data set's structure (item 43, phase 1; 2026-11-30). A step file for the checks' Playwright runner (shot.js), on a
// fresh figures folder: it writes its own made-up data sets into data/ first. All data is made up.
// - the reading's rules on made-up tables, each also in an adversarial form: the example's shape (120 participants x 12 weeks, 2 groups, a date
//   column beside week, an age per participant); an "id" that is a row number; a subject column that never repeats; a numeric group code 1/2
//   named group; a 0/1 code without a group name; dates in ISO form, written as text in an order that cannot be told, and one that can;
//   balanced and unbalanced weeks, participants with one week only; a participant in two groups by accident; values with few distinct
//   values (the prototype read them as a time); a plate that holds every group (a batch); mice measured before and after (crossed);
//   5,000 and 100,000 rows timed.
// - the four summaries per participant and the tests on them against NumPy / SciPy (ref-reading.json, made by make-ref-reading.py).
// - the example end to end with real clicks: the sentence, n = 60 participants per group, the time course suggested first, the
//   summary question (none chosen), no paired tests, a test on each participant's mean with SciPy's p, the rows-as-independent test under
//   Other tests with its logged acknowledgment, and placed plots whose n row says participants.
// Returns {pass, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-reading.json'), 'utf8'));
  const WEEKLY = fs.readFileSync(path.join(__dirname, 'fixture-weekly-made-up.csv'), 'utf8'), MISSING = fs.readFileSync(path.join(__dirname, 'fixture-weekly-missing-made-up.csv'), 'utf8');
  const SET = 'made-up-weekly.csv';
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'data', SET), WEEKLY);
  const fmtP = p => p < 1e-4 ? '< 0.0001' : p >= 0.9995 ? '1.0' : p.toPrecision(2);
  const near = (x, y, rel) => x === y || (isFinite(x) && isFinite(y) && Math.abs(x - y) <= Math.max(1e-12, rel * Math.abs(y)));
  page.setDefaultTimeout(10000);
  // a table read in the page with the workspace's own reading: roles, structure, sentence
  const READ = csv => ev(csv => { const S = window.__sdtWorkspace, P = dtParse(csv), T = dtTable(P.rows, P.dec), st = { group: '', value: '', subject: '', rule: null, hand: [], test: { test: '', compare: 'all', correct: 'holm' } };
    const g = dtGuess(T); if (g.shape === 'long') { st.group = g.x; st.value = g.y; }
    S.applyReading(st, T, 'reading'); const C = S.compute(T, st), R = st.roles;
    return { unit: st.subject, group: st.group, value: st.value, time: R.time, cov: R.covariates, rowno: R.rowno, cal: R.calendar, batch: R.batches, td: R.textdates, onePer: R.onePer, asked: R.asked.map(a => a.role + ':' + a.col),
      kind: C.S && C.S.kind, units: C.S && C.S.units, lo: C.S && C.S.lo, hi: C.S && C.S.hi, missing: C.S && C.S.missing, mixed: C.S && C.S.mixed || 0, text: S.readingText(st, C) }; }, csv);
  const csvOf = (head, rows) => [head.join(',')].concat(rows.map(r => r.join(','))).join('\n') + '\n';
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  try {
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.readRoles === 'function', null, { timeout: 15000 });
    // ---------- the rules ----------
    let r = await READ(WEEKLY);
    ok('the example\'s shape: unit participant_id, group, time week, date kept as a calendar date, age a property of each participant, value outcome_score; repeated, balanced, 12 per unit',
      r.unit === 'participant_id' && r.group === 'group' && r.time === 'week' && r.cal.join() === 'date' && r.cov.join() === 'age' && r.value === 'outcome_score' && r.kind === 'repeated' && r.units === 120 && r.lo === 12 && r.hi === 12 && !r.asked.length, r);
    ok('…in one sentence: "12 weekly measurements (week 1–12) of 120 participants in 2 groups (control 60, treated 60); 1,440 rows; …"',
      r.text === '12 weekly measurements (week 1–12) of 120 participants in 2 groups (control 60, treated 60); 1,440 rows; age is a property of each participant; date is kept as a calendar date.', r.text);
    r = await READ(fs.readFileSync(path.join(__dirname, 'fixture-rownumber-made-up.csv'), 'utf8'));
    ok('an "id" that is a row number (every value once): a row number, never the unit; one row per unit', r.rowno.join() === 'id' && !r.unit && r.kind === 'onerow' && /^40 rows in 2 groups; each row counts as one independent unit; id is a row number\.$/.test(r.text), r);
    r = await READ(fs.readFileSync(path.join(__dirname, 'fixture-onerow-made-up.csv'), 'utf8'));
    ok('a subject column that never repeats: one row per subject, no unit; a plate that holds both groups is a batch, not the unit', !r.unit && r.onePer === 'subject' && r.batch.join() === 'plate' && /one row per subject/.test(r.text) && /each plate holds several groups: read as a batch/.test(r.text), r);
    { const rows = []; for (let s = 1; s <= 20; s++) for (let v = 0; v < 4; v++) rows.push([s, s <= 10 ? 1 : 2, v, (10 + rnd() * 3).toFixed(2)]);
      r = await READ(csvOf(['subject', 'group', 'visit', 'y'], rows));
      ok('a numeric group code 1/2 named group is the group; subject numbers that repeat are the unit; visit is the time', r.group === 'group' && r.unit === 'subject' && r.time === 'visit' && r.value === 'y' && r.kind === 'repeated' && !r.asked.length && /^4 measurements \(visit 0–3\) of 20 subjects in 2 groups \(1 10, 2 10\); 80 rows\.$/.test(r.text), r); }
    { const rows = []; for (let i = 0; i < 30; i++) for (const d of [1, 3, 5, 7]) rows.push(['W' + String(i).padStart(2, '0'), i < 15 ? 1 : 0, d, (rnd() * 2).toFixed(3)]);
      r = await READ(csvOf(['worm', 'trt', 'day', 'speed'], rows));
      ok('a 0/1 code without a group name, the same within each worm: the group, asked', r.unit === 'worm' && r.group === 'trt' && r.time === 'day' && r.value === 'speed' && r.asked.join() === 'group:trt' && /^4 daily measurements \(day 1–7\) of 30 worms in 2 groups/.test(r.text), r); }
    { const rows = []; for (let i = 0; i < 12; i++) for (let w = 0; w < 6; w++) { const d = new Date(Date.UTC(2026, 0, 5 + 7 * w + i)); rows.push(['P' + i, i < 6 ? 'a' : 'b', d.toISOString().slice(0, 10), (5 + rnd()).toFixed(2)]); }
      r = await READ(csvOf(['participant', 'arm', 'date', 'score'], rows));
      ok('dates written YYYY-MM-DD and no week column: the date is the time, said as dates', r.unit === 'participant' && r.group === 'arm' && r.time === 'date' && r.kind === 'repeated' && /^6 measurements \(date 2026-01-05–2026-02-20\) of 12 participants/.test(r.text), r);
      const amb = rows.map(x => [x[0], x[1], x[2].slice(8, 10) + '/' + x[2].slice(5, 7) + '/' + x[2].slice(0, 4), x[3]]).map(x => { if (+x[2].slice(0, 2) > 12) x[2] = '0' + (+x[2].slice(0, 2) % 9 + 1) + x[2].slice(2); return x; });
      r = await READ(csvOf(['participant', 'arm', 'date', 'score'], amb));
      ok('dates written 03/04/2026 (day or month first cannot be told): not a time, not a unit, not a group; said', r.td.length === 1 && r.td[0].col === 'date' && r.td[0].ambiguous && !r.time && r.unit === 'participant' && r.group === 'arm' && r.value === 'score' && /date holds dates written as text, and whether the day or the month comes first cannot be told: not used as the time/.test(r.text), r);
      const dmy = rows.map(x => [x[0], x[1], x[2].slice(8, 10) + '/' + x[2].slice(5, 7) + '/' + x[2].slice(0, 4), x[3]]);
      r = await READ(csvOf(['participant', 'arm', 'date', 'score'], dmy));
      ok('dates written 25/01/2026 (the order can be told): kept as a calendar date, not ambiguous', r.td.length === 1 && !r.td[0].ambiguous && !r.time, r); }
    r = await READ(MISSING);
    ok('missing weeks (unbalanced), 6 participants with week 1 only: "1 to 12 weekly measurements … 1,109 rows (331 missing)"', r.kind === 'repeated' && r.lo === 1 && r.hi === 12 && r.missing === 331 && /^1 to 12 weekly measurements \(week 1–12\) of 120 participants in 2 groups \(control 60, treated 60\); 1,109 rows \(331 missing\)/.test(r.text), r);
    { const L = WEEKLY.split('\n'); for (let i = 1; i <= 6; i++) L[i] = L[i].replace(',control,', ',treated,');   // P001's first 6 weeks put in the other group by accident
      r = await READ(L.join('\n'));
      ok('a participant in two groups by accident: said ("appear in more than one group: check the group column"), read as repeated measures within groups', r.kind === 'repeated' && r.mixed === 1 && /1 participants appear in more than one group: check the group column/.test(r.text), r); }
    { const rows = []; for (let i = 0; i < 20; i++) for (const t of [0, 1, 2]) rows.push(['S' + String(i).padStart(2, '0'), i < 10 ? 'wt' : 'ko', Math.round(10 + rnd() * 14), t]);
      r = await READ(csvOf(['code', 'geno', 'y', 'tp'], rows));
      ok('values with few distinct values before the time column (the prototype read them as a time): y is the value, tp the time (asked), code the unit (asked)', r.unit === 'code' && r.group === 'geno' && r.value === 'y' && r.time === 'tp' && r.asked.includes('unit:code') && r.asked.includes('time:tp'), r); }
    r = await READ(fs.readFileSync(path.join(__dirname, 'fixture-made-up.csv'), 'utf8'));
    ok('a plate that holds every group (a crossed plate): a batch, never the unit; no repeats claimed', !r.unit && r.batch.join() === 'plate' && r.kind === 'onerow' && r.value === 'value' && r.group === 'group', r);
    { const rows = []; for (let i = 0; i < 12; i++) for (const c of ['before', 'after']) rows.push(['m' + i, c, (3 + rnd()).toFixed(2)]);
      r = await READ(csvOf(['mouse', 'condition', 'weight'], rows));
      ok('mice measured before and after: crossed, "12 mice, each measured before and after; 24 rows."', r.unit === 'mouse' && r.kind === 'crossed' && r.text === '12 mice, each measured before and after; 24 rows.', r); }
    // timed: the reading is one pass over the columns plus per-unit maps
    const timed = await ev(() => { const S = window.__sdtWorkspace, out = {};
      for (const n of [5000, 100000]) { const L = ['participant_id,group,week,score']; for (let i = 0; i < n; i++) L.push('P' + Math.floor(i / 10) + ',' + (Math.floor(i / 10) % 2 ? 'a' : 'b') + ',' + (i % 10 + 1) + ',' + (i % 97) / 7); const P = dtParse(L.join('\n')), T = dtTable(P.rows, P.dec);
        const t0 = performance.now(); const R = S.readRoles(T); const st = { group: R.group, value: R.value, subject: R.unit, roles: { time: R.time } }; const St = S.structOf(T, st); out[n] = { ms: Math.round(performance.now() - t0), unit: R.unit, time: R.time, kind: St.kind, units: St.units }; }
      return out; });
    ok('5,000 rows read in ' + timed[5000].ms + ' ms and 100,000 rows in ' + timed[100000].ms + ' ms (the design\'s target: under 50 ms at 5,000; checked here: under 500 ms)', timed[5000].ms < 500 && timed[5000].unit === 'participant_id' && timed[100000].units === 10000 && timed[100000].kind === 'repeated', timed);
    // ---------- the summaries and the tests on them: NumPy / SciPy ----------
    for (const [name, csv] of [['fixture-weekly-made-up.csv', WEEKLY], ['fixture-weekly-missing-made-up.csv', MISSING]]) {
      const E = REF.sets[name];
      const got = await ev(csv => { const S = window.__sdtWorkspace, P = dtParse(csv), T = dtTable(P.rows, P.dec), out = { sums: {}, tests: {}, desc: {} };
        const base = { group: 'group', value: 'outcome_score', subject: 'participant_id', rule: null, hand: [], roles: { time: 'week', summary: null } };
        for (const k of ['mean', 'slope', 'last', 'change']) {
          const st = Object.assign({}, base, { roles: { time: 'week', summary: k } }), C = S.compute(T, st), U = S.unitSummaries(T, st, C.rows, k);
          out.sums[k] = Object.fromEntries(U.rows.map(x => [x.subj, x.value])); out.desc[k] = C.describeAll.map(d => ({ n: d.n, mean: d.mean, sd: d.sd, median: d.median }));
          out.tests[k] = {}; for (const t of ['welch', 'student', 'mannwhitney']) { const R = S.compute(T, Object.assign({}, st, { test: { test: t, compare: 'all', correct: 'holm' } })).results.all; out.tests[k][t] = { p: R.rows[0].p, n: R.rows[0].n }; }
        }
        const Rr = S.compute(T, Object.assign({}, base, { test: { test: 'welch', compare: 'all', correct: 'holm', rows: true } })).results.all; out.tests.rows = { welch: { p: Rr.rows[0].p, n: Rr.rows[0].n } };
        return out; }, csv);
      const bad = []; let n = 0;
      for (const k of ['mean', 'slope', 'last', 'change']) {
        const e = E.summaries[k], g = got.sums[k];
        if (Object.keys(g).length !== Object.keys(e).length) bad.push([k, 'units', Object.keys(g).length, Object.keys(e).length]);
        for (const p of Object.keys(e)) { n++; if (!near(g[p], e[p], 1e-9)) bad.push([k, p, g[p], e[p]]); }
        for (const t of ['welch', 'student', 'mannwhitney']) { n++; if (!near(got.tests[k][t].p, E.tests[k][t], 1e-9) || got.tests[k][t].n.join() !== E.tests[k].n.join()) bad.push([k, t, got.tests[k][t], E.tests[k][t]]); }
        E.desc[k].forEach((d, i) => { for (const f of ['n', 'mean', 'sd', 'median']) { n++; if (!near(got.desc[k][i][f], d[f], 1e-9)) bad.push([k, 'desc', i, f, got.desc[k][i][f], d[f]]); } });
      }
      n++; if (!near(got.tests.rows.welch.p, E.tests.rows.welch, 1e-9)) bad.push(['rows', got.tests.rows.welch, E.tests.rows.welch]);
      ok(name.replace('fixture-', '').replace('-made-up.csv', '') + ': the four summaries per participant, the tests on them and their descriptives = NumPy / SciPy (' + n + ' numbers)', !bad.length, bad.slice(0, 6));
    }
    // ---------- the example end to end ----------
    await ev(() => window.__sdtWorkspace.list());   // (the list as it is now: the made-up set was written after the tab opened)
    await page.waitForSelector('.sdt[data-tab="workspace"] [data-n="' + SET + '"]', { timeout: 10000 });
    await q('[data-n="' + SET + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + SET + '"]'); await page.waitForTimeout(500);
    const sent = await q('[data-reading="groups"] .dw-read-s').textContent();
    ok('the sentence heads the Groups panel (and the Tests and Plot panels)', /^12 weekly measurements \(week 1–12\) of 120 participants in 2 groups/.test(sent) && (await q('[data-reading="tests"]').count()) === 1 && (await q('[data-reading="plot"]').count()) === 1, sent);
    const chips = await q('.dw-groups .dw-chip').allTextContents();
    ok('the group chips count participants, rows as extra: "n = 60 participants · 720 rows"', chips.length === 2 && chips.every(c => /n = 60 participants · 720 rows/.test(c)), chips);
    ok('the roles are changeable: Unit = participant_id, Time = week', (await q('select[aria-label="Subject column"]').inputValue()) === 'participant_id' && (await q('select[aria-label="Time column"]').inputValue()) === 'week');
    const sug = await q('[data-sug="best"] li').allTextContents(), others = await q('[data-other="kinds"] li').allTextContents();
    ok('Plot: the time course is suggested first, with why; box and bar under Other kinds with why', /^Suggested: time course/.test(sug[0]) && /line behind the group means/.test(sug[0]) && others.some(t => /^box.*pools 12 times/.test(t)) && others.some(t => /^bar.*pools 12 times/.test(t)), { sug, others });
    const tOpts = await q('select[aria-label="Test"] option').allTextContents();
    ok('Tests: the summary question, none chosen; no paired test offered (each participant is in one group); tests named per participant; Show results waits for the summary',
      (await q('[data-summary="none"]').count()) === 1 && (await q('[data-summary] input[type=radio]:checked').count()) === 0 && !tOpts.some(t => /paired|Wilcoxon/.test(t)) && tOpts.includes('Welch’s t test on each participant’s summary') && (await q('button[data-do="show"]').isDisabled()), tOpts);
    await q('[data-summary] input[value="mean"]').check(); await page.waitForTimeout(500);
    let L = (await A()).log;
    const se = L.find(e => e.kind === 'summary');
    ok('choosing the summary is logged like a rule: "summary per participant: mean over time; chosen before any test result was shown"', se && /summary per participant: mean over time; chosen before any test result was shown/.test(se.body) && se.summary === 'mean', se);
    await q('select[aria-label="Test"]').selectOption('welch'); await page.waitForTimeout(300);
    ok('the test is named on the summary: "Welch’s t test on each participant’s mean"', (await q('select[aria-label="Test"] option:checked').textContent()) === 'Welch’s t test on each participant’s mean');
    await q('button[data-do="show"]').click(); await page.waitForSelector('.sdt[data-tab="workspace"] .dw [data-res]');
    const cells = await q('.dw [data-res] tbody tr td').allTextContents(), cap = await q('.dw [data-res] caption').textContent(), meth = await q('[data-pan="tests"] .dw-res > p').allTextContents();
    ok('the result: n = 60 / 60 and the p value of SciPy\'s Welch test on the 60 + 60 participant means (' + fmtP(REF.sets['fixture-weekly-made-up.csv'].tests.mean.welch) + ')',
      cells[1] === '60 / 60' && cells[2] === fmtP(REF.sets['fixture-weekly-made-up.csv'].tests.mean.welch) && /on each participant’s mean/.test(cap), { cells, cap });
    ok('the methods sentence says what was tested: the summary per participant, Welch, n = 60 participants per group', meth.some(t => /^Summary measure per participant: the mean of its values over week\. These summaries were compared with Welch’s t test \(two-sided\)\. n = 60 participants per group/.test(t)), meth);
    L = (await A()).log;
    const re = L.find(e => e.kind === 'roles'), te = L.filter(e => e.kind === 'test').slice(-1)[0];
    ok('the roles step is logged with the first result (the sentence, by the reading), then the test with the summary in its setup', re && /reading of the table \(read from the table\): 12 weekly measurements/.test(re.body) && re.roles.unit === 'participant_id' && re.roles.time === 'week' && te && te.setup.summary === 'mean' && te.setup.time === 'week' && L.indexOf(re) < L.indexOf(te), { re: re && re.body, te: te && te.setup });
    await shot('reading-1-result');
    // Other tests: rows as independent, labeled, one click, logged with the acknowledgment, said in the methods sentence
    const lab = await q('[data-other="tests"] summary').textContent();
    ok('Other tests are labeled "treats the 1,440 rows as independent: the reading says 120 participants"', /treats the 1,440 rows as independent: the reading says 120 participants/.test(lab), lab);
    await q('[data-other="tests"] summary').click(); await q('select[aria-label="Test on rows"]').selectOption('welch'); await q('button[data-do="rows-anyway"]').click();
    await page.waitForFunction(() => window.__sdtWorkspace.A().log.some(e => e.kind === 'ack'), null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(500);
    L = (await A()).log;
    const ack = L.find(e => e.kind === 'ack'), cells2 = await q('.dw [data-res] tbody tr td').allTextContents(), meth2 = (await q('[data-pan="tests"] .dw-res > p').allTextContents()).join(' ');
    ok('Run it anyway: logged with ack "rows as independent"; the result counts 720 / 720 rows with SciPy\'s p on the rows; the methods sentence says rows were treated as independent',
      ack && ack.ack === 'rows as independent' && /treats the 1,440 rows as independent; the reading says 120 participants/.test(ack.body) && cells2[1] === '720 / 720' && cells2[2] === fmtP(REF.sets['fixture-weekly-made-up.csv'].tests.rows.welch) && /Rows were treated as independent, although each participant contributed 12 rows\./.test(meth2), { ack, cells2, meth2 });
    await q('select[aria-label="Test"]').selectOption('welch'); await q('button[data-do="show"]').click(); await page.waitForTimeout(600);
    // placed plots: the time course and a dot plot of the chosen summary; their n row says participants
    await q('button[data-do="kind-line"]').click(); await page.waitForTimeout(300);
    await q('button[data-do="plot"]').click(); await page.waitForFunction(() => (window.__sdtWorkspace.A().placed || []).length === 1, null, { timeout: 8000 });
    const plot = id => ev(id => { const o = fig.get().objects.find(x => x.id === id), g = document.querySelector('#content [data-id="' + id + '"]'); return o ? { kind: o.kind, nLabel: o.nLabel, subj: o.colSubject, x: o.colX, rows: o.table.trim().split('\n').length - 1, test: o.test, drawn: g ? g.textContent : '', check: fig.check([id]).map(r => r.msg) } : null; }, id);
    const p1 = await plot((await A()).placed[0].element);
    ok('the time course placed: the line kind with each participant\'s line (subject participant_id), 1,440 rows, its n row says participants per week', p1 && p1.kind === 'line' && p1.subj === 'participant_id' && p1.x === 'week' && p1.rows === 1440 && p1.nLabel === 'participants' && /n \(participants\)/.test(p1.drawn) && !p1.check.some(m => /counts rows/.test(m)), p1);
    await q('button[data-do="kind-dot"]').click(); await page.waitForTimeout(300);
    await q('button[data-do="plot"]').click(); await page.waitForFunction(() => (window.__sdtWorkspace.A().placed || []).length === 2, null, { timeout: 8000 });
    const p2 = await plot((await A()).placed[1].element);
    ok('a dot plot of each participant\'s mean placed: 120 rows (one per participant), "n = 60" under each group and "participants", the test\'s bracket with SciPy\'s p', p2 && p2.kind === 'dot' && p2.rows === 120 && p2.nLabel === 'participants' && /n = 60/.test(p2.drawn) && /participants/.test(p2.drawn) && p2.test === 'welch' && p2.drawn.includes('p = ' + fmtP(REF.sets['fixture-weekly-made-up.csv'].tests.mean.welch)), p2);
    await shot('reading-2-placed');
    // units with one week only (the table with weeks missing): left out of a slope, and said under the result
    fs.writeFileSync(path.join(DATA, 'data', 'made-up-missing.csv'), MISSING);
    await ev(() => window.__sdtWorkspace.list()); await q('[data-n="made-up-missing.csv"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="made-up-missing.csv"]'); await page.waitForTimeout(500);
    await q('[data-summary] input[value="slope"]').check(); await page.waitForTimeout(400); await q('select[aria-label="Test"]').selectOption('welch'); await q('button[data-do="show"]').click(); await page.waitForSelector('.sdt[data-tab="workspace"] .dw [data-res]');
    const few = await q('[data-few]').allTextContents(), c4 = await q('.dw [data-res] tbody tr td').allTextContents(), E4 = REF.sets['fixture-weekly-missing-made-up.csv'].tests.slope;
    ok('weeks missing, slope: the 6 participants with one week are left out and said; n = 57 / 57 and SciPy\'s p on the slopes', few.some(t => /^6 participants with only one week have no slope over time and are left out of this test\.$/.test(t)) && c4[1] === E4.n.join(' / ') && c4[2] === fmtP(E4.welch), { few, c4, want: [E4.n, fmtP(E4.welch)] });
    // ---------- crossed: the same mice before and after: the paired kind first, paired tests only ----------
    fs.writeFileSync(path.join(DATA, 'data', 'made-up-paired.csv'), fs.readFileSync(path.join(__dirname, 'fixture-paired-made-up.csv')));
    fs.writeFileSync(path.join(DATA, 'data', 'made-up-codes.csv'), csvOf(['code', 'geno', 'signal'], [...Array(60)].map((_, i) => ['S' + String(i % 20).padStart(2, '0'), i % 20 < 10 ? 'wt' : 'ko', (rnd() * 5).toFixed(2)])));
    await ev(() => window.__sdtWorkspace.list()); await page.waitForSelector('.sdt[data-tab="workspace"] [data-n="made-up-paired.csv"]');
    await q('[data-n="made-up-paired.csv"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="made-up-paired.csv"]'); await page.waitForTimeout(500);
    const sug2 = await q('[data-sug="best"] li').allTextContents(), opt2 = await q('select[aria-label="Test"] option').allTextContents();
    ok('crossed (12 mice before and after): the paired kind suggested first; only the paired tests offered', /^12 mice, each measured before and after/.test(await q('[data-reading="groups"] .dw-read-s').textContent()) && /^Suggested: paired/.test(sug2[0]) && opt2.slice(1).join('|') === 'paired t test|Wilcoxon signed-rank test', { sug2, opt2 });
    await q('select[aria-label="Test"]').selectOption('paired'); await q('button[data-do="show"]').click(); await page.waitForSelector('.sdt[data-tab="workspace"] .dw [data-res]');
    const c3 = await q('.dw [data-res] tbody tr td').allTextContents();
    ok('the paired t test on the 12 pairs = SciPy (ttest_rel)', c3[1] === '12 / 12' && c3[2] === fmtP(REF.paired.paired), { c3, want: fmtP(REF.paired.paired) });
    await q('button[data-do="plot"]').click(); await page.waitForFunction(() => (window.__sdtWorkspace.A().placed || []).length === 1, null, { timeout: 8000 });
    const p5 = await plot((await A()).placed[0].element);
    ok('the paired plot placed: kind paired, subject mouse, n row "mice", the paired test\'s bracket', p5 && p5.kind === 'paired' && p5.subj === 'mouse' && p5.nLabel === 'mice' && /n = 12/.test(p5.drawn) && /mice/.test(p5.drawn) && p5.test === 'paired' && p5.drawn.includes('p = ' + fmtP(REF.paired.paired)), p5);
    await shot('reading-3-paired');
    // ---------- a unit read from the values only: asked, and "No, each row is independent" is one click ----------
    await ev(() => window.__sdtWorkspace.list()); await q('[data-n="made-up-codes.csv"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="made-up-codes.csv"]'); await page.waitForTimeout(500);
    const ask = await q('[data-ask="unit"]').textContent().catch(() => '');
    ok('codes without a unit name are used as the unit and asked: "code looks like an id that repeats: is each code one unit?"', /code looks like an id that repeats: is each code one unit\?/.test(ask) && (await q('select[aria-label="Subject column"]').inputValue()) === 'code', ask);
    await q('[data-ask="unit"] button[data-do="ask-no"]').click(); await page.waitForTimeout(500);
    ok('…No, each row is independent: Unit none, the sentence says each row counts as one unit', (await q('select[aria-label="Subject column"]').inputValue()) === '' && /each row counts as one independent unit/.test(await q('[data-reading="groups"] .dw-read-s').textContent()) && !(await q('[data-ask="unit"]').count()));
  } catch (e) { ok('the check ran to the end', false, String(e && e.message || e).slice(0, 600)); }
  return { pass: steps.every(s => s.pass), failed: steps.filter(s => !s.pass), steps: steps.length };
};
