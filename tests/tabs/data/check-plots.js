// Several plots from one data set, each its own live thing (2026-12-01). A step file for the checks' runner (shot.js), at the tester's screen size,
// on a fresh figures folder (it writes its own made-up files first):  rm -rf <scratch>/workspace; NOTAB=1 W=1366 H=768 ... shot.js workspace check-plots.js
// All data is made up. Real clicks and keys. What each step proves:
// - one data set holds a list of named plots: New plot adds one of the next kind that fits; three plots of different kinds (Dots, Box, Two
//   measurements), each logged when made; the plot shown is chosen by its button (also with the keyboard)
// - two plots placed in one figure and two in one poster (through My things: a foldable row per data set with its count, each plot an entry with
//   its own picture; the search finds a plot by its name and by its data set's name); each placement carries its own plot's id and a recorded token
// - a plot's kind changed: only its placements change (in the open figure at once, in the poster when it opens); an exclusion: every placement follows
// - rename (logged, the list and the placed list say the new name); delete asks when the plot is placed and names where (Cancel keeps it); a deleted
//   plot's placement keeps what it showed, says so in the figure's check and never follows another plot; Undo brings the plot back, Redo deletes it
// - a figure from someone else naming a plot id it has no record for gets nothing
// - analyses made by the program of before (fixture-old-plots: one plot definition, its placements with ids of their own; a counts plot; a dot plot
//   and a scatter): each opens as a list (the first as a list of one), opening rewrites no file, no question is asked, and their placements follow
// - Add the plots that fit adds each fitting kind that is not there yet, never a second of one that is
// - 1366 x 768 light and dark: the plots' buttons wrap inside the panel (nothing wider than it)
// Returns {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } }).catch(() => {});   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('plots-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8'), RJ = p => JSON.parse(RT(p));
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async f => { await page.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1`, { waitUntil: 'load' }); await ready(f); await wait(900); };
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const W = () => ev(() => { const w = window.__sdtWorkspace; return w && w.A() ? { plots: w.plots(), sel: w.plotSel(), placed: w.A().placed || [], log: w.A().log.map(e => ({ kind: e.kind, body: e.body })) } : null; });
  const openSet = async n => { await ev(n => sessionStorage.setItem('fig.tab.workspace.want', n), n); await openTab('workspace'); await ev(n => window.__sdtWorkspace.open(n), n); await page.waitForSelector('.dw[data-set="' + n + '"]', { timeout: 15000 }); await wait(900); };
  const tabs = () => q('.dw-ptabs button').evaluateAll(b => b.map(x => ({ id: x.dataset.plot, name: x.textContent, on: x.getAttribute('aria-pressed') === 'true' })));
  const pick = async id => { await q('.dw-ptabs button[data-plot="' + id + '"]').click(); await wait(400); };
  const obj = id => ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? JSON.parse(JSON.stringify(o)) : null; }, id);
  const rows = o => o ? o.table.trim().split('\n').length - 1 : -1;
  const linkOk = id => ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? SiliCoDrawTabs.links.state(o, 'workspace', 'data/' + o.dataSet) : 'gone'; }, id);
  const exclude = async (row, why) => {   // Exclude… on the row, a reason typed, Enter; then wait until it is in the analysis and the placements had time to follow
    const n0 = await ev(() => (window.__sdtWorkspace.A().state.hand || []).length);
    await q('tr[data-row="' + row + '"] button[data-do="exclude"]').click(); await q('input[aria-label="Reason for the exclusion"]').waitFor();
    await q('input[aria-label="Reason for the exclusion"]').fill(why); await q('input[aria-label="Reason for the exclusion"]').press('Enter');
    await until(n => (window.__sdtWorkspace.A().state.hand || []).length > n, n0, 8000); await wait(1500);
  };
  const kindsPane = () => page.$$eval('#things .pth-k[data-kind="plots"] .pth-g', gs => gs.map(g => ({ group: g.dataset.group, open: g.open, hidden: g.hidden, count: (g.querySelector('summary .pth-n') || {}).textContent, items: [...g.querySelectorAll('.pth-it')].map(i => ({ id: i.dataset.thing, name: i.querySelector('.pth-nm').textContent, sub: i.querySelector('.pth-sub').textContent, pv: !!i.querySelector('.pth-pv').shadowRoot })) })));
  page.setDefaultTimeout(15000);
  const SET = 'plots-made-up.csv', FIG = 'plots-fig.json', POSTER = 'plots-poster.json', FOREIGN = 'plots-foreign.json', OLD = 'old-plots.json';
  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('plots-error-end').catch(() => {}); }
  S.push({ name: 'no uncaught error in the page', pass: !perr.length, got: perr.slice(0, 4) });
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    // ---------- made-up files: a data set (strain and two measurements), a plain figure, and the files the program of before wrote ----------
    fs.mkdirSync(path.join(DATA, 'data'), { recursive: true }); fs.mkdirSync(path.join(DATA, 'assets'), { recursive: true });
    fs.copyFileSync(path.join(__dirname, 'fixture-xy-plain-made-up.csv'), path.join(DATA, 'data', SET));
    const blank = n => fs.writeFileSync(path.join(DATA, n), JSON.stringify({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'made-up-title', type: 'text', x: 800, y: 60, text: 'Made-up figure', size: 36 }] }));
    blank(FIG);
    const FX = path.join(__dirname, 'fixture-old-plots');
    for (const f of fs.readdirSync(FX)) {
      if (f === OLD) fs.copyFileSync(path.join(FX, f), path.join(DATA, f));
      else if (f === 'tabs__links.json') { const L = require('../kept.js')(DATA).links(); fs.mkdirSync(path.dirname(L), { recursive: true }); fs.copyFileSync(path.join(FX, f), L); }   // (item 42) the record of placements where the server keeps it
      else if (f === 'tabs__index.json') fs.copyFileSync(path.join(FX, f), path.join(DATA, 'assets', f));
      else fs.copyFileSync(path.join(FX, f), path.join(DATA, 'data', f));
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await go(FIG);
    await openSet(SET);

    // ---------- 1. one data set, three plots of different kinds ----------
    await step('a data set opens with one plot, named by its kind (“Dots”), shown and pressed', async () => {
      const T = await tabs(), w = await W();
      return { pass: T.length === 1 && T[0].name === 'Dots' && T[0].on && w.plots.length === 1 && w.plots[0].id === 'p1', got: { T, plots: w.plots } };
    });
    await step('New plot twice adds a box plot and a bar plot (the next kinds that fit), each logged with its name; the new one is shown', async () => {
      await q('button[data-do="plot-new"]').click(); await wait(700); await q('button[data-do="plot-new"]').click(); await wait(700);
      const T = await tabs(), w = await W(), L = w.log.filter(e => e.kind === 'plot-new');
      return { pass: T.map(x => x.name).join('|') === 'Dots|Box|Bars' && T[2].on && L.length === 2 && /^plot “Box” added \(box plot/.test(L[0].body) && /^plot “Bars” added/.test(L[1].body), got: { T, L } };
    });
    await step('the third plot becomes the two measurements (its kind chosen in the Plot panel): three plots of three kinds, their own ids', async () => {
      await q('select[aria-label="Plot kind"]').selectOption('scatter'); await wait(800);
      const T = await tabs(), w = await W();
      return { pass: T.map(x => x.name).join('|') === 'Dots|Box|Two measurements' && w.plots.map(d => d.kind + ':' + d.id).join() === 'dot:p1,box:p2,scatter:p3' && (await q('[data-caption="1"]').textContent()).startsWith('Dots: each row'), got: { T, plots: w.plots.map(d => [d.id, d.kind]) } };
    });
    await step('the plots\' buttons are reached with the keyboard: Tab to “Dots”, Enter shows it', async () => {
      await q('.dw-ptabs button[data-plot="p1"]').focus(); await page.keyboard.press('Enter'); await wait(500);
      return { pass: (await W()).sel === 'p1' && (await tabs())[0].on && (await q('select[aria-label="Plot kind"]').inputValue()) === 'dot' };
    });
    // ---------- 2. two of them in one figure ----------
    let eDots = '', eBox = '';
    await step('Dots and Box put into one figure: two plots, each with its own plot id (dataPlot p1, p2) and a token recorded for this figure', async () => {
      await q('button[data-do="plot"]').click(); await until(() => (window.__sdtWorkspace.A().placed || []).length === 1); await wait(600);
      await pick('p2'); await q('button[data-do="plot"]').click(); await until(() => (window.__sdtWorkspace.A().placed || []).length === 2); await wait(800);
      const w = await W(); eDots = w.placed[0].element; eBox = w.placed[1].element;
      const a = await obj(eDots), b = await obj(eBox);
      return { pass: a.kind === 'dot' && a.dataPlot === 'p1' && b.kind === 'box' && b.dataPlot === 'p2' && (await linkOk(eDots)) === 'ok' && (await linkOk(eBox)) === 'ok' && w.placed[0].def === 'p1' && w.placed[1].def === 'p2', got: { a: a && [a.kind, a.dataPlot, a.name], b: b && [b.kind, b.dataPlot, b.name], placed: w.placed } };
    });
    await step('the placed list names each plot: a heading per plot (“Dots” is placed in:, “Box” is placed in:), each line what it is', async () => {
      const h = await q('.dw-placed-h').allTextContents(), li = await q('.dw-placed li').allTextContents(), used = (await W()).log.filter(e => e.kind === 'used');
      return { pass: h.join('|') === '“Dots” is placed in:|“Box” is placed in:' && li.length === 2 && /^dot plot of body_length_um by strain in “plots-fig”/.test(li[0]) && /^box plot/.test(li[1]) && /\(plot “Box”\) put into figure plots-fig/.test(used[1].body), got: { h, li, used } };
    });
    await ev(() => fig.home(false)); await wait(1500);

    // ---------- 3. My things in a poster: grouped by data set ----------
    await step('a new poster: My things lists Plots grouped by data set, a foldable row each with its count; this data set\'s three plots each an entry with its picture', async () => {
      await openTab('posters'); await page.click('.sdt[data-tab="posters"] [data-wall-empty] [data-wall-newb="0"]').catch(() => page.click('.sdt[data-tab="posters"] [data-act="new-poster"]'));
      await page.waitForSelector('[data-pw="size"]'); await page.fill('[data-pw="title"]', 'A made-up poster of plots'); await page.fill('[data-pw="name"]', 'plots-poster');
      await Promise.all([page.waitForURL(u => String(u).includes('file=' + POSTER), { timeout: 30000 }), page.click('[data-pw="create"]')]);
      await ready(POSTER); await until(() => document.documentElement.classList.contains('pst-things'), null, 15000);
      await until(() => { const d = [...document.querySelectorAll('#things .pth-k')]; return d.length && d.every(x => !/Reading…/.test(x.textContent)); }, null, 30000); await wait(800);
      const G = await kindsPane(), g = G.find(x => x.group === SET), by = n => G.find(x => x.group === n) || { items: [] };
      await t.shot('plots-things-1366');
      return { pass: !!g && g.open && g.count === '(3)' && g.items.map(i => i.name).join('|') === 'Dots|Box|Two measurements' && g.items.every(i => i.pv) && g.items[0].id === SET && g.items[1].id === SET + '#p2' && g.items[2].id === SET + '#p3' &&
        by('old-dots-made-up.csv').items.length === 1 && by('old-counts-made-up.csv').items.some(i => i.name === 'Counts') && by('old-xy-made-up.csv').items.map(i => i.name).join('|') === 'Dots|Two measurements', got: G };
    });
    await step('the search finds a plot by its own name (“box”: only Box) and by its data set\'s name (“old-xy”: both its plots)', async () => {
      await page.fill('#things .pth-q', 'box'); await wait(300); const A = (await kindsPane()).filter(g => g.items.length);
      await page.fill('#things .pth-q', 'old-xy'); await wait(300); const B = (await kindsPane()).filter(g => g.items.length);
      await page.fill('#things .pth-q', ''); await wait(300);
      return { pass: A.length === 1 && A[0].group === SET && A[0].items.map(i => i.name).join() === 'Box' && A[0].count === '(1 of 3)' && B.length === 1 && B[0].items.length === 2, got: { A, B } };
    });
    await step('a data set\'s row folds (its summary, with the keyboard) and opens again', async () => {
      await page.focus('#things .pth-g[data-group="' + SET + '"] > summary'); await page.keyboard.press('Enter'); await wait(250);
      const shut = await ev(s => !document.querySelector('#things .pth-g[data-group="' + s + '"]').open, SET);
      await page.keyboard.press('Enter'); await wait(250);
      return { pass: shut && await ev(s => document.querySelector('#things .pth-g[data-group="' + s + '"]').open, SET) };
    });
    let pBox = '', pXY = '';
    await step('a click on Box and one on Two measurements place those two plots in the poster (dataPlot p2 and p3, kinds box and scatter, tokens recorded)', async () => {
      const before = (await ev(() => fig.get().objects.map(o => o.id)));
      await page.click('#things .pth-it[data-thing="' + SET + '#p2"]'); await until(b => fig.get().objects.some(o => o.type === 'dplot' && !b.includes(o.id)), before, 15000); await wait(900);
      const mid = (await ev(() => fig.get().objects.map(o => o.id)));
      await page.click('#things .pth-it[data-thing="' + SET + '#p3"]'); await until(b => fig.get().objects.some(o => o.type === 'dplot' && !b.includes(o.id)), mid, 15000); await wait(900);
      const O = await ev(() => fig.get().objects.filter(o => o.type === 'dplot').map(o => ({ id: o.id, kind: o.kind, plot: o.dataPlot, set: o.dataSet })));
      pBox = (O.find(o => o.plot === 'p2') || {}).id; pXY = (O.find(o => o.plot === 'p3') || {}).id;
      return { pass: O.length === 2 && !!pBox && !!pXY && O.find(o => o.id === pBox).kind === 'box' && O.find(o => o.id === pXY).kind === 'scatter' && (await linkOk(pBox)) === 'ok' && (await linkOk(pXY)) === 'ok', got: O };
    });
    await ev(() => fig.home(false)); await wait(1500);
    const posterBox0 = RJ(POSTER).objects.find(o => o.id === pBox), posterXY0 = RJ(POSTER).objects.find(o => o.id === pXY);

    // ---------- 4. one plot's kind changes: only its placements ----------
    await go(FIG); await openSet(SET);
    await step('Box\'s kind changed to bars: in the open figure only the Box placement changes (now kind bar); the Dots placement stays as it was', async () => {
      const d0 = await obj(eDots);
      await pick('p2'); await q('select[aria-label="Plot kind"]').selectOption('bar'); await until(id => { const o = fig.get().objects.find(x => x.id === id); return o && o.kind === 'bar'; }, eBox, 8000); await wait(800);
      const d1 = await obj(eDots), b1 = await obj(eBox), disk = RJ(POSTER).objects.find(o => o.id === pBox);
      return { pass: b1.kind === 'bar' && b1.dataPlot === 'p2' && JSON.stringify(d0) === JSON.stringify(d1) && disk.kind === 'box', got: { box: b1.kind, dotsSame: JSON.stringify(d0) === JSON.stringify(d1), posterOnDisk: disk.kind } };
    });
    await ev(() => fig.home(false)); await wait(1500);
    await go(POSTER);
    await step('the poster opened: its Box placement takes the new kind (bar); its Two measurements placement is unchanged', async () => {
      const ok = await until(id => { const o = fig.get().objects.find(x => x.id === id); return o && o.kind === 'bar'; }, pBox, 15000); await wait(800);
      const b = await obj(pBox), x = await obj(pXY);
      return { pass: ok && b.kind === 'bar' && x.kind === 'scatter' && x.table === posterXY0.table && posterBox0.kind === 'box', got: { b: b && b.kind, x: x && x.kind } };
    });
    await ev(() => fig.home(false)); await wait(1500);

    // ---------- 5. an exclusion: every placement follows ----------
    await go(FIG); await openSet(SET);
    await step('a row excluded in the data set: both placements in the figure follow (one value fewer in each)', async () => {
      const a0 = rows(await obj(eDots)), b0 = rows(await obj(eBox));
      await exclude(2, 'made-up: worm lost');
      const a1 = rows(await obj(eDots)), b1 = rows(await obj(eBox));
      return { pass: a1 === a0 - 1 && b1 === b0 - 1, got: { a0, a1, b0, b1 } };
    });
    // ---------- 6. rename, delete ----------
    await step('Rename… the plot made as “Box” (named by its kind, now “Bars”) to “Bars by strain”: the button, the placed list\'s heading and the log say the new name; the placement is unchanged', async () => {
      const T0 = await tabs();
      await pick('p2'); const b0 = await obj(eBox);
      await q('button[data-do="plot-rename"]').click(); await page.waitForSelector('#akIn'); await page.fill('#akIn', 'Bars by strain'); await page.click('#akOk'); await wait(900);
      const T = await tabs(), h = await q('.dw-placed-h').allTextContents(), L = (await W()).log.filter(e => e.kind === 'plot-rename');
      return { pass: T0.map(x => x.name).join('|') === 'Dots|Bars|Two measurements' && T.map(x => x.name).join('|') === 'Dots|Bars by strain|Two measurements' && h.includes('“Bars by strain” is placed in:') && L.length === 1 && L[0].body === 'plot “Bars” renamed “Bars by strain”' && JSON.stringify(await obj(eBox)) === JSON.stringify(b0), got: { T0, T, h, L } };
    });
    await step('Delete asks, because it is placed, and names where (plots-fig, plots-poster); Cancel keeps it', async () => {
      await q('button[data-do="plot-delete"]').click(); await page.waitForSelector('#modal #akNo'); const txt = await ev(() => document.querySelector('#modal').textContent);
      await page.click('#akNo'); await wait(500);
      return { pass: /“Bars by strain” is placed in “plots-fig”, “plots-poster”/.test(txt) && /no longer follows the data set/.test(txt) && (await tabs()).length === 3, got: txt };
    });
    await step('Delete, confirmed: the plot leaves the list (logged with where it was placed); its placement keeps what it shows, is said to be deleted here and in the figure\'s check', async () => {
      const b0 = await obj(eBox);
      await q('button[data-do="plot-delete"]').click(); await page.waitForSelector('#modal #akOk'); await page.click('#akOk'); await wait(1200);
      const T = await tabs(), L = (await W()).log.filter(e => e.kind === 'plot-delete'), lost = await q('.dw-placed li[data-lost="1"]').allTextContents(), chk = await ev(id => fig.check([id]).map(r => r.msg), eBox);
      return { pass: T.map(x => x.id).join() === 'p1,p3' && L.length === 1 && /^plot “Bars by strain” deleted; it was placed in plots-fig, plots-poster/.test(L[0].body) && lost.length === 2 && lost.every(x => /^bar plot of body_length_um by strain in “plots-(fig|poster)”: its plot was deleted here: it keeps what it last showed/.test(x)) && JSON.stringify(await obj(eBox)) === JSON.stringify(b0) && chk.some(m => /its plot was deleted in the Data workspace/.test(m)), got: { T, L, lost, chk } };
    });
    await step('Undo brings the plot back (its placement follows again); Redo deletes it again', async () => {
      await q('button[data-do="undo"]').click(); await wait(1000); const T1 = await tabs(), lost1 = await q('.dw-placed li[data-lost="1"]').count();
      await q('button[data-do="redo"]').click(); await wait(1000); const T2 = await tabs();
      return { pass: T1.map(x => x.name).join('|') === 'Dots|Bars by strain|Two measurements' && lost1 === 0 && T2.map(x => x.id).join() === 'p1,p3', got: { T1, lost1, T2 } };
    });
    await step('another exclusion: the Dots placement follows; the deleted plot\'s placement stays exactly as it was (never turned into another plot)', async () => {
      const a0 = rows(await obj(eDots)), b0 = await obj(eBox);
      await exclude(3, 'made-up: plate dried');
      const a1 = rows(await obj(eDots)), b1 = await obj(eBox);
      return { pass: a1 === a0 - 1 && JSON.stringify(b1) === JSON.stringify(b0) && b1.kind === 'bar', got: { a0, a1, box: b1 && b1.kind } };
    });
    await step('a new plot after the delete gets a new id (p4), never the deleted one\'s', async () => {
      await q('button[data-do="plot-new"]').click(); await wait(800);
      const w = await W(); return { pass: w.plots.map(d => d.id).join() === 'p1,p3,p4', got: w.plots.map(d => [d.id, d.kind]) };
    });
    await ev(() => fig.home(false)); await wait(1500);

    // ---------- 7. trust: a figure from someone else naming a plot id ----------
    fs.writeFileSync(path.join(DATA, FOREIGN), JSON.stringify({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'made-up-foreign', type: 'dplot', x: 500, y: 400, w: 300, h: 200, kind: 'scatter', table: 'body_length_um\tpumping_per_min\n1\t2\n2\t3\n3\t1', colX: 'body_length_um', colY: 'pumping_per_min', dataSet: SET, dataPlot: 'p3', dataRev: '0123456789abcdef', link: 'MadeUpToken12345' }] }));
    await go(FOREIGN);
    await step('a figure from someone else naming this data set\'s plot p3 (a token no record has): asked about, and an exclusion here does not reach it', async () => {
      await wait(1200); const ask = await ev(() => (document.querySelector('.sdt-ask') || {}).textContent || '');
      const o0 = await obj('made-up-foreign');
      await openSet(SET); await exclude(4, 'made-up: dropped'); const w = await W(); await ev(() => fig.home(false)); await wait(1000);
      const o1 = await obj('made-up-foreign');
      return { pass: /data set “plots-made-up\.csv”/.test(ask) && JSON.stringify(o0) === JSON.stringify(o1) && !w.placed.some(p => p.figure === FOREIGN), got: { ask, same: JSON.stringify(o0) === JSON.stringify(o1) } };
    });

    // ---------- 8. analyses of before ----------
    const AN = n => 'data/' + n + '.analysis.json', bytes = n => RT(AN(n));
    const b0 = { dots: bytes('old-dots-made-up'), counts: bytes('old-counts-made-up'), xy: bytes('old-xy-made-up') };
    const oldFig0 = RJ(OLD).objects.filter(o => o.type === 'dplot').map(o => JSON.stringify(o));
    await go(OLD);
    await step('the figure placed by the program of before opens with no question and nothing changed in it (no repair, nothing placed again)', async () => {
      await wait(1500); const ask = await ev(() => !!document.querySelector('.sdt-ask')), now = await ev(() => fig.get().objects.filter(o => o.type === 'dplot').map(o => JSON.stringify(o))), D = await ev(() => DEF.dplot);
      // (fudata) each field the file holds unchanged; a field it lacks may only be one the editor fills in on reading any figure at its default (healNums: hrText, added since)
      const same = (a, b) => { const A = JSON.parse(a), B = JSON.parse(b); return Object.keys(A).every(k => JSON.stringify(A[k]) === JSON.stringify(B[k])) && Object.keys(B).every(k => k in A || JSON.stringify(B[k]) === JSON.stringify(D[k])); };
      return { pass: !ask && now.length === 4 && now.every((o, i) => same(oldFig0[i], o)), got: { ask, n: now.length, added: now.map((o, i) => Object.keys(JSON.parse(o)).filter(k => !(k in JSON.parse(oldFig0[i])))) } };
    });
    await openSet('old-dots-made-up.csv');
    await step('an analysis with the single old plot definition opens as a list of one (“Dots”), and opening it rewrites no file', async () => {
      await wait(800); const T = await tabs();
      return { pass: T.length === 1 && T[0].name === 'Dots' && bytes('old-dots-made-up') === b0.dots && bytes('old-xy-made-up') === b0.xy && bytes('old-counts-made-up') === b0.counts, got: { T, same: [bytes('old-dots-made-up') === b0.dots, bytes('old-xy-made-up') === b0.xy, bytes('old-counts-made-up') === b0.counts] } };
    });
    const oldEl = n => ev(n => fig.get().objects.filter(o => o.type === 'dplot' && o.dataSet === n).map(o => o.id), n);
    await step('its placement made by the program of before still follows: a row excluded, the plot in the figure has one value fewer', async () => {
      const [id] = await oldEl('old-dots-made-up.csv'), r0 = rows(await obj(id));
      await exclude(2, 'made-up: typo'); const r1 = rows(await obj(id)), w = await W();
      return { pass: r1 === r0 - 1 && (await obj(id)).dataPlot === 'p1' && w.plots.length === 1, got: { r0, r1, plots: w.plots.map(d => [d.id, d.kind, d.old]) } };
    });
    await openSet('old-counts-made-up.csv');
    await step('an old analysis with the counts plot: the list holds Counts as an entry of its own, and its old placement follows an exclusion', async () => {
      const T = await tabs(), [id] = await oldEl('old-counts-made-up.csv'), t0 = (await obj(id)).table;
      await exclude(2, 'made-up: miscounted'); const t1 = (await obj(id)).table;
      return { pass: T.some(x => x.name === 'Counts') && t1 !== t0 && (await obj(id)).kind === 'stack', got: { T, t0: t0.slice(0, 80), t1: t1.slice(0, 80) } };
    });
    await openSet('old-xy-made-up.csv');
    await step('an old analysis with a dot plot and the scatter: the list is Dots and Two measurements, and both old placements follow an exclusion', async () => {
      const T = await tabs(), ids = await oldEl('old-xy-made-up.csv'), O0 = await Promise.all(ids.map(obj));
      await exclude(2, 'made-up: worm lost'); const O1 = await Promise.all(ids.map(obj));
      return { pass: T.map(x => x.name).join('|') === 'Dots|Two measurements' && O0.length === 2 && O1.every((o, i) => rows(o) === rows(O0[i]) - 1), got: { T, r0: O0.map(rows), r1: O1.map(rows) } };
    });
    await step('Add the plots that fit adds the kinds that fit and are missing (Box, Bars), never a second Dots or Two measurements; then it has nothing left to add', async () => {
      await q('button[data-do="plots-fit"]').click(); await wait(1000);
      const T = await tabs(), dis = await q('button[data-do="plots-fit"]').isDisabled(), L = (await W()).log.filter(e => e.kind === 'plot-new');
      return { pass: T.map(x => x.name).join('|') === 'Dots|Two measurements|Box|Bars' && dis && L.length === 2 && L.every(e => /by Add the plots that fit/.test(e.body)), got: { T, dis, L } };
    });
    // ---------- 9. look ----------
    await step('1366 x 768, light and dark: the plots\' buttons and their row wrap inside the Plot panel (nothing wider than it), the text readable on its background', async () => {
      const m = () => ev(() => { const p = document.querySelector('.sdt[data-tab="workspace"] [data-pan="plot"]'), r = p.getBoundingClientRect(), wide = [...p.querySelectorAll('.dw-plots *')].filter(e => e.getBoundingClientRect().right > r.right + 1).length, b = p.querySelector('.dw-ptabs button[aria-pressed="true"]');
        return { wide, ink: getComputedStyle(b).color, bg: getComputedStyle(b).backgroundColor, page: document.scrollingElement.scrollWidth <= innerWidth + 1 }; });
      await q('[data-pan="plot"]').scrollIntoViewIfNeeded(); const L = await m(); await t.shot('plots-panel-1366-light');
      await ev(() => fig.prefs({ theme: 'dark' })); await wait(500); const D = await m(); await t.shot('plots-panel-1366-dark'); await ev(() => fig.prefs({ theme: 'light' })); await wait(300);
      return { pass: !L.wide && !D.wide && L.page && D.page && L.ink !== L.bg && D.ink !== D.bg, got: { L, D } };
    });
  }
};
