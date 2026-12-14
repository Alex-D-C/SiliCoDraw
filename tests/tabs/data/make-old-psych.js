// Makes the fixture fixture-old-psych/ (beside this file): a figure, the analysis and the record of a placement as the Data workspace wrote them
// BEFORE the n row and caption of a placed plot took the id column's word (round fudata, 2026-12-10: "participants", where the program of before
// said "subjects"). It must run on a copy of the program from before that change; the files it made are kept, so it is not run again.
// A step file for the checks' runner (shot.js), on a fresh figures folder, NOTAB=1 W=1366 H=768. All data is made up (the rmwide table of
// ref-psych.json). It places, in the figure old-psych.json, the paired plot of old-ps-rmwide-made-up.csv (one column per condition, a participant
// column). Then copy, all into fixture-old-psych/ (flat), from the run's figures folder: old-psych.json, data/* and assets/tabs__index.json,
// assets/tabs__links.json (the record of placements, which the server keeps in its settings folder: copied there by this step at its end).
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, out = { steps: [] }, note = (s, x) => out.steps.push(x === undefined ? s : [s, x]);
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-psych.json'), 'utf8'));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'data', 'old-ps-rmwide-made-up.csv'), R.rmwide.csv);
  fs.writeFileSync(path.join(DATA, 'old-psych.json'), JSON.stringify({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'old-title', type: 'text', x: 800, y: 60, text: 'A made-up paired plot placed by the old workspace', size: 36 }] }));
  await page.goto(`http://localhost:${t.PORT}/?file=old-psych.json&tabdev=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.fig && window.SiliCoDrawTabs && FILE === 'old-psych.json', null, { timeout: 30000 }); await wait(800);
  await ev(() => { try { localStorage.setItem('fig.tab.workspace.view', 'calm'); } catch (e) { /* none */ } });
  await ev(() => SiliCoDrawTabs.show('workspace')); await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 20000 });
  await ev(() => window.__sdtWorkspace.list()); await wait(600);
  await q('[data-n="old-ps-rmwide-made-up.csv"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="old-ps-rmwide-made-up.csv"]'); await wait(800);
  await q('button[data-do="calm-run"]').click(); await page.waitForSelector('.dw [data-res]', { timeout: 8000 }).catch(() => {}); await wait(600);
  await q('button[data-do="plot"]').first().click(); await page.waitForFunction(() => (window.__sdtWorkspace.A().placed || []).length === 1); await wait(800);
  note('placed', await ev(() => window.__sdtWorkspace.A().placed.length));
  note('caption', await ev(() => { const p = document.querySelector('.sdt[data-tab="workspace"] [data-caption]'); return p ? p.textContent : ''; }));
  await ev(() => fig.home(false)); await wait(2500);
  const F = JSON.parse(fs.readFileSync(path.join(DATA, 'old-psych.json'), 'utf8'));
  note('figure on disk', F.objects.filter(o => o.type === 'dplot').map(o => [o.dataSet, o.kind, o.dataPlot, o.nLabel, !!o.link]));
  { const L = require('../kept.js')(DATA).links(), to = path.join(DATA, 'assets', 'tabs__links.json'); if (L !== to && fs.existsSync(L)) fs.copyFileSync(L, to); note('record of placements', fs.existsSync(to)); }
  return out;
};
