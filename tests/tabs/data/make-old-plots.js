// Makes the fixture fixture-old-plots/ (beside this file): analysis files, a figure and a record of placements as the Data workspace wrote them
// BEFORE a data set could hold several named plots (when each placement carried its own plot id and the Plot panel had one kind at a time).
// It must run on a copy of the program from before that change (it clicks the old Plot panel); the files it made are kept, so it is not run again.
// A step file for the checks' runner (shot.js), on a fresh figures folder, NOTAB=1 W=1366 H=768. All data is made up. It places, in the figure
// old-plots.json: a dot plot of old-dots-made-up.csv (its only plot), the counts plot of old-counts-made-up.csv, and a dot plot and the scatter
// plot of old-xy-made-up.csv. Then copy, all into fixture-old-plots/ (flat), from the run's figures folder: old-plots.json, data/* and assets/tabs__index.json, assets/tabs__links.json.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, out = { steps: [] }, note = (s, x) => out.steps.push(x === undefined ? s : [s, x]);
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const DOTS = 'group,value\ncontrol,18.2\ncontrol,19.5\ncontrol,17.9\ncontrol,20.1\ncontrol,18.8\ndrug-a,22.4\ndrug-a,23.1\ndrug-a,21.7\ndrug-a,24.0\ndrug-a,23.6\ndrug-b,15.2\ndrug-b,16.8\ndrug-b,14.9\ndrug-b,16.1\ndrug-b,15.5\n';
  fs.writeFileSync(path.join(DATA, 'data', 'old-dots-made-up.csv'), DOTS);
  fs.copyFileSync(path.join(__dirname, 'fixture-counts-rows-made-up.csv'), path.join(DATA, 'data', 'old-counts-made-up.csv'));
  fs.copyFileSync(path.join(__dirname, 'fixture-xy-plain-made-up.csv'), path.join(DATA, 'data', 'old-xy-made-up.csv'));
  fs.writeFileSync(path.join(DATA, 'old-plots.json'), JSON.stringify({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'old-title', type: 'text', x: 800, y: 60, text: 'Made-up plots placed by the old workspace', size: 36 }] }));
  await page.goto(`http://localhost:${t.PORT}/?file=old-plots.json&tabdev=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.fig && window.SiliCoDrawTabs && FILE === 'old-plots.json', null, { timeout: 30000 }); await wait(800);
  await ev(() => SiliCoDrawTabs.show('workspace')); await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 20000 });
  const open = async n => { await ev(() => window.__sdtWorkspace.list()); await wait(600); await q('[data-n="' + n + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + n + '"]'); await wait(800); };
  const placed = () => ev(() => (window.__sdtWorkspace.A().placed || []).length);
  await open('old-dots-made-up.csv');
  await q('select[aria-label="Plot kind"]').selectOption('dot'); await wait(300);
  await q('button[data-do="plot"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1); await wait(800);
  note('dots placed', await placed());
  await open('old-counts-made-up.csv');
  await q('button[data-do="plot-stack"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1); await wait(800);
  note('counts placed', await placed());
  await open('old-xy-made-up.csv');
  await q('select[aria-label="Plot kind"]').selectOption('dot'); await wait(300);
  await q('button[data-do="plot"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 1); await wait(800);
  await q('button[data-do="plot-scatter"]').click(); await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 2); await wait(800);
  note('xy placed', await placed());
  await ev(() => fig.home(false)); await wait(2500);
  const F = JSON.parse(fs.readFileSync(path.join(DATA, 'old-plots.json'), 'utf8'));
  note('figure on disk', F.objects.filter(o => o.type === 'dplot').map(o => [o.dataSet, o.kind, o.dataPlot, !!o.link]));
  return out;
};
