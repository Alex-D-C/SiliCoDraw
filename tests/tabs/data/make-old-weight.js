// Makes the fixture fixture-old-weight/ (beside this file): a figure, the analysis and the record of a placement as the Data workspace wrote them
// BEFORE a bare weight-named column stopped being applied by itself (round datalab11d, 2026-12-11: "wt" beside an id column, with yes/no answers,
// is offered now; the program of before weighted the shares by it without a question). It must run on a copy of the program from before that
// change; the files it made are kept, so it is not run again.
// A step file for the checks' runner (shot.js), on a fresh figures folder, NOTAB=1 W=1366 H=768. All data is made up. It places, in the figure
// old-weight.json, the stacked bars of old-wt-made-up.csv (id, region, answer, wt: the shares weighted by wt, as that program read them; that
// reading offers no test, so the analysis holds no logged result, only its placement). Then copy,
// all into fixture-old-weight/ (flat), from the run's figures folder: old-weight.json, data/* and assets/tabs__index.json, assets/tabs__links.json
// (the record of placements, copied there by this step at its end).
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, out = { steps: [] }, note = (s, x) => out.steps.push(x === undefined ? s : [s, x]);
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  let sd = 70011; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const R = ['North', 'South', 'East'], rows = ['id,region,answer,wt'];
  for (let i = 0; i < 120; i++) rows.push([i + 1, R[i % 3], rnd() < 0.45 + 0.1 * (i % 3) ? 'yes' : 'no', (0.4 + 1.2 * rnd()).toFixed(3)].join(','));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'data', 'old-wt-made-up.csv'), rows.join('\n') + '\n');
  fs.writeFileSync(path.join(DATA, 'old-weight.json'), JSON.stringify({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'old-title', type: 'text', x: 800, y: 60, text: 'Made-up weighted shares placed by the old workspace', size: 36 }] }));
  await page.goto(`http://localhost:${t.PORT}/?file=old-weight.json&tabdev=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.fig && window.SiliCoDrawTabs && FILE === 'old-weight.json', null, { timeout: 30000 }); await wait(800);
  await ev(() => { try { localStorage.setItem('fig.tab.workspace.view', 'calm'); } catch (e) { /* none */ } });
  await ev(() => SiliCoDrawTabs.show('workspace')); await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 20000 });
  await ev(() => window.__sdtWorkspace.list()); await wait(600);
  await q('[data-n="old-wt-made-up.csv"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="old-wt-made-up.csv"]'); await wait(1000);
  note('weight line', await ev(() => { const e = document.querySelector('.sdt[data-tab="workspace"] [data-wt-say]'); return e ? e.textContent : ''; }));
  await q('button[data-do="plot"]').first().click(); await page.waitForFunction(() => (window.__sdtWorkspace.A().placed || []).length === 1); await wait(800);
  note('placed', await ev(() => window.__sdtWorkspace.A().placed.length));
  await ev(() => fig.home(false)); await wait(2500);
  const F = JSON.parse(fs.readFileSync(path.join(DATA, 'old-weight.json'), 'utf8'));
  note('figure on disk', F.objects.filter(o => o.type === 'dplot').map(o => [o.dataSet, o.kind, o.nLabel, String(o.table || '').split('\n').slice(0, 3).join(' / '), !!o.link]));
  { const L = require('../kept.js')(DATA).links(), to = path.join(DATA, 'assets', 'tabs__links.json'); if (L !== to && fs.existsSync(L)) fs.copyFileSync(L, to); note('record of placements', fs.existsSync(to)); }
  return out;
};
