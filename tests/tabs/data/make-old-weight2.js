// Makes the fixture fixture-old-weight2/ (beside this file): a figure with SEVERAL plots placed by the Data workspace of before round datalab11d
// (as fixture-old-weight, whose header says why), the shape a reviewer used (round 11e): one figure, three data sets, four placed plots.
// It must run on a copy of the program from before that change; the files it made are kept, so it is not run again.
// A step file for the checks' runner (shot.js), on a fresh figures folder, NOTAB=1 W=1366 H=768. All data is made up. In the figure
// old-weight2.json it places: the stacked bars of old2-poll.csv (id, region, answer, wt) TWICE, the stacked bars of old2-panel.csv
// (id, group, answer, wt, larger weights) once, and the dots of old2-plain.csv (id, group, score; no weight) once. Then copy, all into
// fixture-old-weight2/ (flat), from the run's figures folder: old-weight2.json, data/* and assets/tabs__index.json, assets/tabs__links.json
// (the record of placements, copied there by this step at its end).
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, out = { steps: [] }, note = (s, x) => out.steps.push(x === undefined ? s : [s, x]);
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  let sd = 70023; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const R = ['North', 'South', 'East'], G = ['A', 'B'];
  const poll = ['id,region,answer,wt'], panel = ['id,group,answer,wt'], plain = ['id,group,score'];
  for (let i = 0; i < 120; i++) poll.push([i + 1, R[i % 3], rnd() < 0.4 + 0.12 * (i % 3) ? 'yes' : 'no', (0.4 + 1.2 * rnd()).toFixed(3)].join(','));
  for (let i = 0; i < 90; i++) panel.push([i + 1, G[i % 2], rnd() < 0.35 + 0.25 * (i % 2) ? 'yes' : 'no', (0.5 + 2.5 * rnd()).toFixed(2)].join(','));
  for (let i = 0; i < 40; i++) plain.push([i + 1, G[i % 2], (10 + 4 * (i % 2) + 6 * rnd()).toFixed(2)].join(','));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'data', 'old2-poll.csv'), poll.join('\n') + '\n');
  fs.writeFileSync(path.join(DATA, 'data', 'old2-panel.csv'), panel.join('\n') + '\n');
  fs.writeFileSync(path.join(DATA, 'data', 'old2-plain.csv'), plain.join('\n') + '\n');
  fs.writeFileSync(path.join(DATA, 'old-weight2.json'), JSON.stringify({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'old2-title', type: 'text', x: 800, y: 60, text: 'Made-up plots placed by the old workspace', size: 36 }] }));
  await page.goto(`http://localhost:${t.PORT}/?file=old-weight2.json&tabdev=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.fig && window.SiliCoDrawTabs && FILE === 'old-weight2.json', null, { timeout: 30000 }); await wait(800);
  await ev(() => { try { localStorage.setItem('fig.tab.workspace.view', 'calm'); } catch (e) { /* none */ } });
  await ev(() => SiliCoDrawTabs.show('workspace')); await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 20000 });
  const open = async n => { await ev(() => window.__sdtWorkspace.list()); await wait(800); await q('[data-n="' + n + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + n + '"]'); await wait(1200); };
  const place = async k => { await q('button[data-do="plot"]').first().click(); await page.waitForFunction(k => (window.__sdtWorkspace.A().placed || []).length === k, k); await wait(800); };
  const line = () => ev(() => { const e = document.querySelector('.sdt[data-tab="workspace"] [data-wt-say]'); return e ? e.textContent : ''; });
  await open('old2-poll.csv'); note('poll: weight line', await line()); await place(1); await place(2);
  await open('old2-panel.csv'); note('panel: weight line', await line()); await place(1);
  await open('old2-plain.csv'); note('plain: weight line', await line()); await place(1);
  await ev(() => fig.home(false)); await wait(2500);
  const F = JSON.parse(fs.readFileSync(path.join(DATA, 'old-weight2.json'), 'utf8'));
  note('figure on disk', F.objects.filter(o => o.type === 'dplot').map(o => [o.dataSet, o.kind, o.nLabel, String(o.table || '').split('\n').slice(0, 3).join(' / '), !!o.link]));
  { const L = require('../kept.js')(DATA).links(), to = path.join(DATA, 'assets', 'tabs__links.json'); if (L !== to && fs.existsSync(L)) fs.copyFileSync(L, to); note('record of placements', fs.existsSync(to) ? JSON.parse(fs.readFileSync(to, 'utf8')).links.length : 0); }
  return out;
};
