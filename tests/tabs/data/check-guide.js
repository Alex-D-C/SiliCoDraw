// The Data workspace's guided questions (item 87, round 2; 2026-12-05). A step file for the checks' Playwright runner (shot.js), at the tester's
// screen size (W=1366 H=768), on a fresh figures folder: it writes its own made-up data sets into data/ first. All data is made up. Real clicks.
// What each step proves:
// - "Not sure? Answer a few questions…" in Groups opens the questions above the panels, the keyboard on the first answer; the first answer of
//   every question is SiliCoDraw's own reading (marked so); the count of readings still possible goes down with each answer
// - answering with SiliCoDraw's reading each time ends on "This is the reading already in force"; Keep changes no role
// - Back returns to the question before; Close changes nothing and writes nothing
// - a table of named rows and columns (genes × samples) is not drawn as a heat map by itself (D24); answering "a grid" draws it, Undo takes it back
// - group names that differ only in letter case are asked about; "No: keep them apart" keeps three groups
// - a weeks table read as groups (one column per group) is set right by the answers: unit and time as said, the test and plot named before use
// - nothing is written to the data file; the questions write no log entry of their own
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  // made-up tables, written here (seeded, so the same every run)
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, r1 = (a, b) => (a + (b - a) * rnd()).toFixed(1);
  const weeks = ['participant,group,week,score'];
  for (let p = 1; p <= 12; p++) for (let w = 0; w < 4; w++) weeks.push('P' + String(p).padStart(2, '0') + ',' + (p <= 6 ? 'control' : 'treated') + ',' + w + ',' + r1(40 + w * (p > 6 ? 4 : 1), 50 + w * (p > 6 ? 4 : 1)));
  const genes = ['gene,ctrl_1,ctrl_2,ctrl_3,drug_1,drug_2,drug_3'];
  for (let g = 1; g <= 12; g++) genes.push('GENE' + g + ',' + [0, 1, 2, 3, 4, 5].map(i => r1(2 + (i > 2 && g < 5 ? 3 : 0), 4 + (i > 2 && g < 5 ? 3 : 0))).join(','));
  const spell = ['group,weight_g'];
  for (let i = 0; i < 10; i++) spell.push((i === 3 ? 'Control' : 'control') + ',' + r1(20, 25));
  for (let i = 0; i < 10; i++) spell.push('treated,' + r1(23, 28));
  const SETS = { weeks: 'made-up-guide-weeks.csv', genes: 'made-up-guide-genes.csv', spell: 'made-up-guide-spelling.csv' };
  fs.writeFileSync(path.join(DATA, 'data', SETS.weeks), weeks.join('\n') + '\n');
  fs.writeFileSync(path.join(DATA, 'data', SETS.genes), genes.join('\n') + '\n');
  fs.writeFileSync(path.join(DATA, 'data', SETS.spell), spell.join('\n') + '\n');
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const G = s => q('[data-pan="guide"] ' + s);
  const question = async () => (await G('[data-guide-q]').count()) ? await G('[data-guide-q]').getAttribute('data-guide-q') : '';
  const left = async () => { const t = await G('.dw-guide-n').textContent().catch(() => ''); const m = /· ([\d,]+) readings/.exec(t); return m ? +m[1].replace(/,/g, '') : 1; };
  const answer = async v => { await G('[data-guide-opt="' + v + '"]').click(); await settle(300); };
  const mine = async () => G('[data-guide-opt][data-mine]').getAttribute('data-guide-opt');
  const roles = async () => { const a = await A(), s = a.state, r = s.roles || {}; return { shape: s.shape || 'long', group: s.group, value: s.value, unit: s.subject || '', time: r.time || '', join: s.joinCase === true, mat: !!(s.mat && s.mat.on) }; };
  try {
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- the weeks table: SiliCoDraw's reading kept by answering with it each time ----------
    const bytesW = fs.readFileSync(path.join(DATA, 'data', SETS.weeks));
    await open(SETS.weeks);
    const r0 = await roles(), log0 = (await A()).log.length;
    ok('the first reading of a weeks table: participant the unit, week the time (before any question)', r0.unit === 'participant' && r0.time === 'week' && r0.group === 'group' && r0.value === 'score', r0);
    ok('no questions are open by themselves', (await q('[data-pan="guide"]').count()) === 0);
    const door = q('[data-pan="groups"] button[data-do="guide"]');
    ok('Groups has “Not sure? Answer a few questions…”', (await door.count()) === 1 && (await door.textContent()) === 'Not sure? Answer a few questions…', await door.count());
    await door.click(); await settle(400);
    ok('the questions open above the panels, the keyboard on the first answer', (await q('[data-pan="guide"]').count()) === 1 && await ev(() => { const a = document.activeElement; return !!a && a.hasAttribute('data-guide-opt'); }),
      await ev(() => document.activeElement && document.activeElement.outerHTML.slice(0, 120)));
    const n1 = await left(), fams = await G('[data-guide-opt]').evaluateAll(L => L.map(b => b.dataset.guideOpt));
    ok('question 1 is “What is in this table?”, SiliCoDraw’s reading first and marked (the same subjects measured more than once)', (await question()) === 'fam' && fams[0] === 'repeat' && (await mine()) === 'repeat' &&
      (await G('[data-guide-opt="repeat"] .dw-chip').textContent()) === 'SiliCoDraw’s reading' && (await G('.dw-guide-q').first().textContent()) === 'What is in this table?', { fams, q: await question() });
    ok('…and it says how many readings are still possible (more than one)', n1 > 1, n1);
    await shot('guide-question-1');
    await answer('repeat');
    const n2 = await left(), q2 = await question();
    ok('an answer rules readings out: question 2 (the time), fewer readings left', q2 === 'time' && n2 < n1 && (await mine()) === 'week', { q2, n1, n2 });
    // Back
    await G('[data-do="guide-back"]').click(); await settle(300);
    ok('Back returns to question 1', (await question()) === 'fam' && (await left()) === n1, await question());
    await answer('repeat'); await answer('week');
    ok('the last answer leaves one reading: it says so, with the test and the plot, before anything changes', (await G('[data-guide-done]').count()) === 1 && /^The test it offers first: .+\. The plot it suggests: .+\.$/.test(await G('[data-guide-done] ~ p:not(.dw-read-s):not(.muted)').first().textContent()),
      await G('p').allTextContents());
    ok('…“This is the reading already in force”, and the button says Keep', (await G('[data-guide-same]').count()) === 1 && (await G('[data-do="guide-take"]').textContent()) === 'Keep this reading', await G('[data-do="guide-take"]').textContent());
    await shot('guide-done-weeks');
    await G('[data-do="guide-take"]').click(); await settle(500);
    const r1b = await roles();
    ok('Keep changes no role and closes the questions', JSON.stringify(r1b) === JSON.stringify(r0) && (await q('[data-pan="guide"]').count()) === 0, { r0, r1b });
    // Close changes nothing
    await door.click(); await settle(300); await answer('once');
    await G('[data-do="guide-close"]').click(); await settle(300);
    ok('Close the questions: nothing changes', JSON.stringify(await roles()) === JSON.stringify(r0) && (await q('[data-pan="guide"]').count()) === 0, await roles());
    ok('the questions wrote no log entry and the data file is byte for byte the same', (await A()).log.length === log0 && Buffer.compare(bytesW, fs.readFileSync(path.join(DATA, 'data', SETS.weeks))) === 0, (await A()).log.slice(log0).map(e => e.kind));

    // ---------- the same table set right by the answers after a wrong reading ----------
    await q('[data-pan="groups"] select[aria-label="Layout"]').selectOption('wide'); await settle(500);
    ok('(read by hand as one column per group, the wrong reading)', (await roles()).shape === 'wide', await roles());
    await door.click(); await settle(300);
    ok('…the questions start from that reading: “Groups to compare” first', (await mine()) === 'once', await mine());
    await answer('repeat');
    let guard = 0; while ((await question()) && guard++ < 8) { const k = await question(), want = { kind: 'groups', value: 'score', group: 'group', unit: 'participant', time: 'week' }[k]; await answer(want !== undefined ? want : await mine()); }
    await G('[data-do="guide-take"]').click(); await settle(600);
    const r2 = await roles();
    ok('…Use this reading: a group column and a value column again, participant the unit, week the time', r2.shape === 'long' && r2.unit === 'participant' && r2.time === 'week' && r2.group === 'group' && r2.value === 'score', r2);
    await q('.dw-bar [data-do="undo"]').click(); await settle(500);
    ok('…Undo puts the reading before back', (await roles()).shape === 'wide', await roles());

    // ---------- genes × samples: drawn as a heat map only when the answer says so ----------
    const bytesG = fs.readFileSync(path.join(DATA, 'data', SETS.genes));
    await open(SETS.genes);
    ok('a table of named rows and named columns is not drawn as a heat map by itself (D24)', (await q('[data-pan="mat"]').count()) === 0 && !(await roles()).mat, await roles());
    await q('[data-pan="groups"] button[data-do="guide"]').click(); await settle(300);
    const gf = await G('[data-guide-opt]').evaluateAll(L => L.map(b => b.dataset.guideOpt));
    ok('…the questions offer “A grid of numbers with a named row and column for each cell”', gf.includes('grid') && /^A grid of numbers with a named row and column for each cell/.test(await G('[data-guide-opt="grid"] b').textContent()), gf);
    await answer('grid');
    ok('…one reading left: a heat map of a grid', (await G('[data-guide-done]').getAttribute('data-guide-done')) === 'mat' && (await G('[data-guide-done]').textContent()) === 'A heat map of a grid.', await G('p').allTextContents());
    await G('[data-do="guide-take"]').click(); await settle(600);
    ok('…Use this reading draws the heat map (the Matrix panel)', (await q('[data-pan="mat"]').count()) === 1 && (await roles()).mat, await roles());
    await shot('guide-matrix');
    await q('.dw-bar [data-do="undo"]').click(); await settle(500);
    ok('…Undo takes it back; the file is unchanged', (await q('[data-pan="mat"]').count()) === 0 && Buffer.compare(bytesG, fs.readFileSync(path.join(DATA, 'data', SETS.genes))) === 0);

    // ---------- names that differ only in letter case ----------
    await open(SETS.spell);
    ok('“control” and “Control” are read as one group at first (2 groups)', (await q('[data-pan="groups"] .dw-groups [data-group]').count()) === 2, await q('[data-pan="groups"] .dw-groups [data-group]').allTextContents());
    await q('[data-pan="groups"] button[data-do="guide"]').click(); await settle(300);
    guard = 0; while ((await question()) && (await question()) !== 'join' && guard++ < 8) await answer(await mine());
    ok('the questions ask whether they are the same group, “Yes” first', (await question()) === 'join' && (await mine()) === 'yes' && /“control” and “Control”/.test(await G('[data-guide-opt="yes"]').textContent()), await G('[data-guide-opt]').allTextContents());
    await answer('no'); await G('[data-do="guide-take"]').click(); await settle(600);
    ok('…“No: keep them apart” keeps three groups', (await q('[data-pan="groups"] .dw-groups [data-group]').count()) === 3 && !(await roles()).join, await q('[data-pan="groups"] .dw-groups [data-group]').allTextContents());
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 20, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
