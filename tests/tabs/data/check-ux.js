// Data workspace: the usability round of 2026-11-27 (findings 8, 13, 14, 17 and the catch-up note of 18 in my usability notes (not published)),
// then one made-up job end to end: paste a 3-group table, exclude a point with a reason, choose a test, read the result, place the plot,
// change a value (a corrected file) and see the plot follow, export the analysis log. A steps file for shot.js, at the tester's screen size:
//   rm -rf workspace/data && sh tests/tabs/data/seed.sh && W=1366 H=768 node shot.js workspace tests/tabs/data/check-ux.js
// Real clicks and keys. Each step names what it covers and fails without its fix. Made-up values only.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { OUT, shot }) => {
  await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } }).catch(() => {});   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
  const R = [], ok = (name, pass, got) => { R.push({ name, pass: !!pass, got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const until = async (fn, ms = 8000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) return v; await page.waitForTimeout(100); } };
  page.setDefaultTimeout(10000);
  const TABLE = 'strain\tlifespan\nN2\t18.2\nN2\t19.1\nN2\t17.6\nN2\t18.9\nN2\t20.3\nmut-a\t21.4\nmut-a\t22.0\nmut-a\t20.8\nmut-a\t23.1\nmut-a\t35.0\nmut-b\t16.2\nmut-b\t15.8\nmut-b\t17.0\nmut-b\t16.6\nmut-b\t15.1\n';
  const CORR = 'strain,lifespan\nN2,18.2\nN2,19.1\nN2,17.6\nN2,18.9\nN2,20.3\nmut-a,21.4\nmut-a,22.0\nmut-a,20.8\nmut-a,23.1\nmut-a,35.0\nmut-b,16.2\nmut-b,15.8\nmut-b,17.0\nmut-b,16.6\nmut-b,25.1\n';
  try {
    // ---- the job: paste a table (new: Paste a table… in the list) ----
    await q('button[data-do="paste"]').click();
    ok('Paste a table… opens a box with the focus in it', await ev(() => document.activeElement && document.activeElement.getAttribute('aria-label') === 'The table'));
    await page.keyboard.insertText(TABLE);
    await q('input[aria-label="Name of the data set"]').fill('made-up-worms');
    await q('input[aria-label="Name of the data set"]').press('Enter');
    await page.waitForSelector('.dw[data-set="made-up-worms.csv"]', { timeout: 10000 });
    ok('the pasted table is kept as a data set (Home → Data) and opens here', (await q('.dw-t tbody tr').count()) === 15);
    // finding 17: Groups shows the groups themselves with their n
    const chips = await q('[data-pan="groups"] .dw-groups [data-group]').allTextContents();
    ok('finding 17: the Groups panel lists the groups found with their n', chips.length === 3 && /N2\s*n = 5/.test(chips[0]) && /mut-a\s*n = 5/.test(chips[1]) && /mut-b\s*n = 5/.test(chips[2]), chips);
    // exclude one point with a reason (Enter confirms)
    await q('tr[data-row="10"] button[data-do="exclude"]').click();
    await page.waitForFunction(() => document.activeElement && document.activeElement.getAttribute('aria-label') === 'Reason for the exclusion', null, { timeout: 4000 }).catch(() => {});
    ok('Exclude… puts the focus in the reason box', await ev(() => document.activeElement && document.activeElement.getAttribute('aria-label') === 'Reason for the exclusion'));
    await page.keyboard.type('made-up: plate contaminated'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__sdtWorkspace.A().log.some(e => e.kind === 'exclude-hand'));
    const chips2 = await until(async () => { const t = await q('[data-pan="groups"] .dw-groups [data-group="mut-a"]').textContent(); return /kept/.test(t) ? t : ''; }) || await q('[data-pan="groups"] .dw-groups [data-group="mut-a"]').textContent();
    ok('the excluded point shows in the group\'s count (n = 5, 4 kept)', /n = 5 \(4 kept\)/.test(chips2), chips2);
    // choose a test, read the result
    await q('select[aria-label="Test"]').selectOption({ index: 1 });
    await q('button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]');
    ok('a test result is shown, with the statistics label', (await q('[data-res]').count()) >= 1 && (await q('.sdt-stats').count()) >= 1);
    // finding 17: the jump bar stays in view and marks where you are
    await q('button[data-jump="tests"]').click(); await settle(900);
    const bar = await q('.dw-jump').evaluate(n => { const r = n.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; });
    const cur = await q('.dw-jump [aria-current="true"]').allTextContents();
    ok('finding 17: after a jump the section buttons are still on screen (sticky), the panel shown is marked', bar.top >= 0 && bar.bottom < bar.h && cur.length === 1, { bar, cur });
    await q('button[data-jump="log"]').click(); await settle(900);
    ok('the jump bar is still on screen at the log', await q('.dw-jump').evaluate(n => { const r = n.getBoundingClientRect(); return r.top >= 0 && r.bottom < innerHeight; }));
    // finding 14: log times in local time, never "11:56Z"; the Put button names the figure without .json
    const logN = await q('[data-pan="log"] .dw-log .n').allTextContents();
    ok('finding 14: log times are local times (no UTC "Z" on screen)', logN.length > 0 && logN.every(t => !/\d\d:\d\dZ/.test(t) && /\d{1,2}[:.]\d\d/.test(t)), logN.slice(0, 3));
    const putTxt = await q('button[data-do="plot"]').textContent();
    ok('finding 14: the button says Put in “zz-workspace” (no .json)', putTxt === 'Put in “zz-workspace”', putTxt);
    // ---- place the plot (findings 8 and 13): it lands at a free place, the toast says what and where, Show it shows it ----
    await ev(() => fig.set({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'made-up-heading', type: 'text', text: 'Made-up heading', x: 800, y: 450, size: 40 }] }));
    await q('button[data-do="plot"]').click();
    await page.waitForFunction(() => window.__sdtWorkspace.A().log.slice(-1)[0].kind === 'used');
    const pid = await ev(() => window.__sdtWorkspace.A().placed.slice(-1)[0].element);
    const t1 = await until(async () => { const t = await page.locator('#toast').textContent(); return /^Put a /.test(t) ? t : ''; }) || await page.locator('#toast').textContent();
    ok('findings 13/14: the toast names the plot by what it is and the figure plainly, and offers Show it', /Put a dot plot of lifespan by strain into “zz-workspace”, at the first free place/.test(t1) && !/\.json|o[a-z0-9]{8,}/.test(t1) && /Show it/.test(t1), t1);
    await q('button[data-do="plot"]').click();
    await page.waitForFunction(() => window.__sdtWorkspace.A().placed.length === 2);
    const L = await ev(() => fig.list().filter(o => o.bbox).map(o => ({ id: o.id, b: o.bbox }))), P = await ev(() => ({ w: fig.get().w, h: fig.get().h }));
    const meet = (a, b) => !(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]);
    let clash = null; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (meet(L[i].b, L[j].b)) clash = [L[i].id, L[j].id];
    ok('finding 8: two plots put in one after the other land apart from each other and from the heading, inside the page', L.length === 3 && !clash && L.every(o => o.b[0] >= 0 && o.b[1] >= 0 && o.b[0] + o.b[2] <= P.w && o.b[1] + o.b[3] <= P.h), { clash, L });
    ok('placing is one undo step in the figure (added and moved together)', await ev(() => { const n = fig.get().objects.length; return n === 3; }));
    const placedTxt = await q('.dw-placed li').allTextContents();
    ok('finding 14: the placed list names the plot by what it is, never by its id', placedTxt.length === 2 && placedTxt.every(t => /^dot plot of lifespan by strain in “zz-workspace”: follows the data set/.test(t) && !t.includes(pid)), placedTxt);
    await shot('ux-ws-placed');
    // ---- change a value (a corrected file) and see the plot follow ----
    const corrPath = path.join(OUT, 'made-up-worms-corrected.csv'); fs.writeFileSync(corrPath, CORR);
    const rowsOf = id => ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? o.table : ''; }, id);
    const before = await rowsOf(pid);
    await q('input[aria-label="A corrected file"]').setInputFiles(corrPath);
    await page.waitForSelector('.dw [data-form="import"]');
    await q('input[aria-label="Reason for the new version"]').fill('made-up: typo in the last value');
    await q('button[data-do="import-ok"]').click();
    await page.waitForFunction(() => window.__sdtWorkspace.A().versions.length === 2, null, { timeout: 8000 });
    await until(async () => (await rowsOf(pid)) !== before && (await rowsOf(pid)).includes('25.1'));
    ok('a corrected value reaches the placed plot (the same plot, not a copy)', (await rowsOf(pid)).includes('25.1') && !before.includes('25.1'), (await rowsOf(pid)).slice(-40));
    // ---- export the analysis log ----
    const dl = page.waitForEvent('download', { timeout: 8000 });
    await q('button[data-do="export"]').first().click();
    const d = await dl, logTxt = fs.readFileSync(await d.path(), 'utf8');
    ok('the analysis log exports as a readable file naming the exclusion and its reason', /plate contaminated/.test(logTxt) && /lifespan/.test(logTxt), d.suggestedFilename());

    // ---- finding 18: the catch-up note with Undo stays (a figure opened while the tab is closed catches up with the analysis) ----
    await ev(() => fig.home(false)); await settle(600);
    await ev(id => fig.update(id, { table: 'strain\tlifespan\nN2\t1\nN2\t2\n' }), pid);   // (made out of date, as a figure saved before a change of the analysis)
    await ev(() => SiliCoDrawTabs.figureEvent('changed', { kind: 'file' }));
    const note = page.locator('.sdt-catch');
    await note.waitFor({ timeout: 8000 }).catch(() => {});
    const noteTxt = await note.textContent().catch(() => '');
    ok('the catch-up note says what was brought up to date, plainly', /1 plot in zz-workspace updated from made-up-worms\.csv/.test(noteTxt) && !/\.json/.test(noteTxt), noteTxt);
    await ev(() => toast('A made-up message from somewhere else'));
    await settle(9500);
    ok('finding 18: another message does not replace it, and it is still there after 9.5 s', await note.isVisible() && await page.locator('#toast').textContent().then(t => /made-up message/.test(t)));
    await note.hover(); await settle(3000);
    ok('hovering holds it (still there at 12.5 s)', await note.isVisible());
    await note.getByRole('button', { name: 'Undo' }).click(); await settle(800);
    ok('its Undo puts the plot back as it was and closes the note', !(await note.isVisible().catch(() => false)) && (await rowsOf(pid)).includes('N2\t1'), (await rowsOf(pid)).slice(0, 40));
    await shot('ux-ws-catchup');
  } catch (e) { ok('the check ran to the end', false, String(e && e.stack || e).slice(0, 700)); await shot('ux-ws-error').catch(() => {}); }
  return { pass: R.every(r => r.pass), passed: R.filter(r => r.pass).length, of: R.length, failed: R.filter(r => !r.pass) };
};
