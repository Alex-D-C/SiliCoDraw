// The Data workspace's tidy copy of a file with extras around the table (item 87, round 6; 2026-12-06). A step file for the checks' Playwright
// runner (shot.js), at the tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The files are made up:
// ref-tidy.json holds them (written into data/ here), the tidy copy each should give, and SciPy's Welch t test on it (make-ref-tidy.py). Real clicks.
// What each step proves:
// - an export with title lines, a row of units and summary rows: the calm view says what it found, in one line, and offers a tidy copy (never made
//   by itself); the copy is a new data set, byte for byte as expected, opened; the file does not change; the log of the file says so; on the copy
//   the reading is two groups of weight_g and Welch's t test = SciPy
// - a German Excel export (semicolons, decimal commas, points between thousands): the copy has plain numbers; Welch = SciPy
// - percent signs and values below a limit ("<5"): the copy's numbers without %, the two left empty and named; Welch = SciPy
// - a group named only on the first row of its block, with comment lines: filled down; Welch = SciPy
// - a header lower in the file (round 7): the calm view reads nothing yet and says so; a header on the first line: read as usual beside the offer
// - (security round sec21) labels that start like a formula: marked with ' in the copy (CSV injection), read back exactly as they were
// - a clean table: no offer; All options shows the offer in the Table panel too
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-tidy.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { export: 'made-up-export.csv', euro: 'made-up-euro.csv', limits: 'made-up-limits.csv', blocks: 'made-up-blocks.csv', plain: 'made-up-plain.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const welch = () => ev(() => { const X = window.__sdtWorkspace, st = JSON.parse(JSON.stringify(X.A().state)); st.test = { test: 'welch', compare: 'all', correct: 'holm' }; const C = X.compute(X.W().set.T, st), r = C.results && C.results.all && C.results.all.rows[0]; return { group: st.group, value: st.value, k: C.order.length, t: r && r.stat, p: r && r.p }; });
  const tidyName = k => SETS[k].replace(/\.csv$/, '') + '-tidy.csv';
  const copy = async (k, name) => {
    await q('[data-do="tidy"]').click(); await page.waitForSelector('.dw[data-set="' + tidyName(k) + '"]', { timeout: 10000 }).catch(() => {}); await settle(700);
    const f = path.join(DATA, 'data', tidyName(k)), txt = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
    ok(name + ': the tidy copy is a new data set, byte for byte as expected, opened; the file unchanged', txt === R[k].tidy && (await q('.dw[data-set="' + tidyName(k) + '"]').count()) === 1 && fs.readFileSync(path.join(DATA, 'data', SETS[k]), 'utf8') === R[k].csv, { txt: txt && txt.slice(0, 200), want: R[k].tidy.slice(0, 200) });
    const w = await welch();
    ok(name + ': on the copy, two groups and Welch’s t test = SciPy', w.k === 2 && near(w.p, R[k].welch.p, 1e-9) && near(Math.abs(w.t), Math.abs(R[k].welch.t), 1e-9), w);
  };
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- an export: title lines, units row, summary rows ----------
    await open(SETS.export);
    const wt = await q('[data-pan="calm-read"] [data-tidy="what"]').textContent().catch(() => '');
    ok('an export: the calm view says what it found around the table, in one line', wt === 'This file holds more than the table: 2 lines above the table left out (a title: “Experiment 7: body weight / Exported 2026-11-03”); a row of units under the header left out (weight_g: g); 3 summary rows below the table left out (Mean, SD, n).', wt);
    ok('…its header is lower in the file: the calm view reads nothing yet (one sentence; no plot, no test, no questions)', (await q('[data-pan="calm-read"] [data-tidy="first"]').count()) === 1 && (await q('[data-pan="calm-result"]').count()) === 0 && (await q('.dw-calm [data-pan="plot"]').count()) === 0 && (await q('[data-guide-auto]').count()) === 0);
    ok('…and offers a tidy copy; nothing is made by itself', (await q('[data-pan="calm-read"] [data-do="tidy"]').count()) === 1 && !fs.existsSync(path.join(DATA, 'data', tidyName('export'))));
    await q('[data-tidy="offer"]').scrollIntoViewIfNeeded(); await shot('tidy-export');
    await copy('export', 'export');
    ok('…the copy itself has nothing more to tidy', (await q('[data-tidy="offer"]').count()) === 0);
    await open(SETS.export);
    { const e = (await A()).log.filter(x => x.kind === 'export').pop();
      ok('…the file’s own log lists the changes and names the copy', !!e && /^a tidy copy \(2 lines above the table left out .*; 3 summary rows below the table left out \(Mean, SD, n\)\) written as a new data set: data\/made-up-export-tidy\.csv \(16 rows\); this data set is unchanged$/.test(e.body), e && e.body); }

    // ---------- a German Excel export ----------
    await open(SETS.euro);
    ok('a German Excel export: decimal commas and points between thousands said', /Gewicht_mg: 18 values read as plain numbers \(decimal commas, points between thousands\)/.test(await q('[data-tidy="what"]').textContent()));
    await copy('euro', 'euro');

    // ---------- percent signs, values below a limit ----------
    await open(SETS.limits);
    ok('a header on the first line: the calm view reads the file as usual, the offer beside the reading', (await q('[data-tidy="first"]').count()) === 0 && (await q('[data-pan="calm-read"] [data-calm="reading"]').count()) === 1 && (await q('[data-pan="calm-result"]').count()) === 1);
    ok('percent signs and values below a limit: both said, the “<5” named, never read as 5', /viability: 18 values read as plain numbers \(the unit % taken off\); viability: 2 cells that are not numbers left empty, never read as a number \(“<5”\)/.test(await q('[data-tidy="what"]').textContent()));
    await copy('limits', 'limits');

    // ---------- labels on the first row of each block, comment lines ----------
    await open(SETS.blocks);
    ok('a group named once per block, with comment lines: both said', /2 comment lines \(starting with #\) left out; strain: named only on the first row of each block; filled down \(12 cells\)/.test(await q('[data-tidy="what"]').textContent()));
    await copy('blocks', 'blocks');

    // ---------- (security round sec21) labels a spreadsheet would run as formulas ----------
    { const F = 'made-up-formula.csv', G1 = '=HYPERLINK("http://example.invalid/x","open")', G2 = '-1+1 strain';
      const rows = []; for (let i = 1; i <= 12; i++) rows.push(['m' + i, i <= 6 ? G1 : G2, (18 + (i * 7 % 9) * 0.9).toFixed(1)]);
      const cell = v => /[",]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      fs.writeFileSync(path.join(DATA, 'data', F), 'Made-up export with odd labels\nExported 2026-11-03\n\nmouse,group,weight_g\n' + rows.map(r => r.map(cell).join(',')).join('\n') + '\n');
      await open(F); await q('[data-do="tidy"]').click(); const T = 'made-up-formula-tidy.csv';
      await page.waitForSelector('.dw[data-set="' + T + '"]', { timeout: 10000 }).catch(() => {}); await settle(700);
      const f = path.join(DATA, 'data', T), txt = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
      const cells = txt.split('\n').filter(Boolean).slice(1).map(l => l.startsWith('m') ? l.slice(l.indexOf(',') + 1) : l);
      ok('labels a spreadsheet would run as formulas (=HYPERLINK(…), -1+1 …) are marked with \' in the tidy copy, as every data set is kept (they were written as live formulas)', txt.includes('"\'=HYPERLINK(""http://example.invalid/x"",""open"")"') && txt.includes(",'-1+1 strain,") && !cells.some(c => /^"?[=@]|^"?-1\+/.test(c)), txt.slice(0, 300));
      const back = await ev(() => { const X = window.__sdtWorkspace.W(); return X && X.set ? [...new Set(X.set.rows.slice(1).map(r => r[1]))] : null; });
      ok('…and the copy reads back with the labels exactly as they were (the mark comes off on reading)', JSON.stringify(back) === JSON.stringify([G1, G2]), back); }

    // ---------- a clean table; All options ----------
    await open(SETS.plain);
    ok('a clean table: no offer', (await q('[data-tidy]').count()) === 0);
    await view('all'); await open(SETS.export);
    ok('All options: the offer heads the Table panel', (await q('[data-pan="table"] [data-tidy="offer"]').count()) === 1);
    await view(null);
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 21, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
