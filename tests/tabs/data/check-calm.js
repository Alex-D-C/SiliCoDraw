// The Data workspace's calm view, the default (item 87, round 3; 2026-12-05). A step file for the checks' Playwright runner (shot.js), at the
// tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh browser (no view chosen yet): it writes its own made-up data sets
// into data/ first. All data is made up. Real clicks.
// What each step proves:
// - a data set opens in the calm view: Your data (the first rows), What SiliCoDraw read (one sentence), Plot, Result; no jump bar and none of
//   the other panels; the header strip has "All options…" and no Import, test copy or log export
// - the result: the test that fits is named with why; "Show the result" shows it in plain words (the test and p, the means, what "differ"
//   means), writes one test entry into the log, and keeps the numbers under a fold
// - "All options…" shows every panel and is remembered in this browser; "Guided view" goes back
// - a table SiliCoDraw is unsure about (named rows and columns) opens the questions by themselves, once; Close keeps the reading
// - a table of counts shows the Counts panel where the result goes; empty cells are said in one line, and "Show them" opens Things to check
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, r1 = (a, b) => (a + (b - a) * rnd()).toFixed(1);
  const mice = ['mouse,group,weight_g']; for (const [g, m] of [['control', 20], ['drug', 24]]) for (let i = 1; i <= 8; i++) mice.push(g + '-' + i + ',' + g + ',' + r1(m - 2, m + 2));
  const genes = ['gene,ctrl_1,ctrl_2,ctrl_3,drug_1,drug_2,drug_3']; for (let g = 1; g <= 10; g++) genes.push('GENE' + g + ',' + [0, 1, 2, 3, 4, 5].map(() => r1(2, 6)).join(','));
  const counts = ['worm,strain,outcome']; for (const [s, d] of [['N2', 6], ['daf-2', 2]]) for (let i = 1; i <= 15; i++) counts.push(s + '-' + i + ',' + s + ',' + (i <= d ? 'dead' : 'alive'));
  const gaps = ['plant,line,height_cm']; for (const [g, m] of [['wild', 30], ['mutant', 26]]) for (let i = 1; i <= 8; i++) gaps.push(g + '-' + i + ',' + g + ',' + (i === 3 ? 'NA' : r1(m - 3, m + 3)));
  const SETS = { mice: 'made-up-calm-mice.csv', genes: 'made-up-calm-genes.csv', counts: 'made-up-calm-counts.csv', gaps: 'made-up-calm-gaps.csv' };
  for (const [k, rows] of [['mice', mice], ['genes', genes], ['counts', counts], ['gaps', gaps]]) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), rows.join('\n') + '\n');
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const pans = () => q('.dw-pan[data-pan]').evaluateAll(L => L.map(p => p.dataset.pan));
  const see = async id => { await q('[data-pan="' + id + '"]').scrollIntoViewIfNeeded().catch(() => {}); await settle(200); };
  try {
    await ev(() => { try { localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } });
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- the calm view of two groups ----------
    await open(SETS.mice);
    const P0 = await pans();
    ok('a data set opens in the calm view: Your data, What SiliCoDraw read, Plot, Result, in that order, and no other panel', P0.join() === 'calm-data,calm-read,plot,calm-result', P0);
    ok('…no jump bar; the header strip has “All options…” and no Import, test copy or log export', (await q('.dw-jump').count()) === 0 && (await q('.dw-bar [data-do="view"]').textContent()) === 'All options…' &&
      (await q('.dw-bar [data-do="reimport"], .dw-bar [data-do="testcopy"], .dw-bar [data-do="export"]').count()) === 0);
    ok('Your data shows the first 6 rows and the size of the table', (await q('[data-calm="table"] tbody tr').count()) === 6 && /^16 rows × 3 columns\./.test(await q('[data-pan="calm-data"] p.muted').first().textContent()));
    const rd = await q('[data-calm="reading"]').textContent();
    ok('What SiliCoDraw read: one sentence, and “Answer a few questions…” (no questions open: the reading is sure)', /^16 rows in 2 groups/.test(rd) && (await q('[data-pan="calm-read"] [data-do="guide"]').count()) === 1 && (await q('[data-pan="guide"]').count()) === 0, rd);
    await shot('calm-mice-top');
    const tt = await q('[data-calm="test"]').textContent();
    ok('Result names the test that fits and why, before anything is run', /^The test that fits: Welch’s t test: compares the means of two independent groups/.test(tt), tt);
    const log0 = (await A()).log.filter(e => e.kind === 'test').length;
    await q('[data-do="calm-run"]').click(); await settle(700);
    const pl = await q('[data-calm="plain"]').textContent().catch(() => '');
    ok('Show the result: in plain words, the test and p, the means, what “differ” means', /^(The two groups differ|No clear difference between the two groups) \(Welch’s t test, p [=<] [\d.]+\)\. Means: control [\d.]+, drug [\d.]+\.$/.test(pl) && /^“Differ” means p below 0\.05\./.test(await q('[data-calm="differ"]').textContent()), pl);
    ok('…one test entry in the log, as in All options', (await A()).log.filter(e => e.kind === 'test').length === log0 + 1, (await A()).log.map(e => e.kind));
    ok('…the numbers under a fold', (await q('[data-pan="calm-result"] details[data-other="result"] table[data-res]').count()) === 1);
    await see('calm-result'); await shot('calm-mice-result');
    ok('Plot is the Plot panel itself, with its preview and Put in the figure', (await q('[data-pan="plot"] .dw-prev').count()) === 1 && (await q('[data-pan="plot"] [data-do="plot"]').count()) === 1);

    // ---------- All options, remembered; Guided view back ----------
    await q('.dw-bar [data-do="view"]').click(); await settle(500);
    const P1 = await pans();
    ok('All options… shows every panel and the jump bar', ['table', 'groups', 'tests', 'plot', 'log', 'versions'].every(k => P1.includes(k)) && (await q('.dw-jump').count()) === 1 && (await q('.dw-bar [data-do="view"]').textContent()) === 'Guided view', P1);
    ok('…remembered in this browser', (await ev(() => localStorage.getItem('fig.tab.workspace.view'))) === 'all');
    await q('.dw-bar [data-do="view"]').click(); await settle(500);
    ok('Guided view goes back to the calm view', (await pans()).join() === 'calm-data,calm-read,plot,calm-result' && (await ev(() => localStorage.getItem('fig.tab.workspace.view'))) === 'calm', await pans());

    // ---------- unsure: the questions open by themselves, once ----------
    await open(SETS.genes);
    ok('a table of named rows and columns: the questions open by themselves, with why', (await q('[data-pan="calm-read"] [data-pan="guide"]').count()) === 1 && (await q('[data-guide-auto]').count()) === 1, await pans());
    await shot('calm-genes-asked');
    await q('[data-pan="guide"] [data-do="guide-close"]').click(); await settle(400);
    ok('…Close keeps the reading, and they do not open again', (await q('[data-pan="guide"]').count()) === 0 && (await q('[data-pan="mat"]').count()) === 0);

    // ---------- counts; empty cells ----------
    await open(SETS.counts);
    const P2 = await pans();
    ok('a table of counts shows the Counts panel where the result goes', P2.includes('counts') && !P2.includes('calm-result'), P2);
    await see('counts'); await shot('calm-counts');
    await open(SETS.gaps);
    const ql = await q('[data-calm="quality"]').textContent().catch(() => '');
    ok('an empty cell is said in one line', ql === '1 thing in the table to look at: empty cells or values that look like a slip.', ql);
    await q('[data-do="calm-quality"]').click(); await settle(700);
    ok('…Show them opens All options at Things to check', (await q('[data-pan="quality"]').count()) === 1 && await q('[data-pan="quality"]').evaluate(e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }));
    await ev(() => { try { localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } });
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 17, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
