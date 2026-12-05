// The "My things" pane beside a poster (item 60): a click-through check for the checks' runner (shot.js), on a fresh, empty figures folder:
//   rm -rf <scratch>/things; NOTAB=1 W=1366 H=768 PORT=8942 node shot.js things tests/tabs/posters/check-things.js
// It writes its own made-up files (a data set with an analysis, a table, an experiment, an icon of My icons, a plain second figure) and proves, as a
// person would use it (README.md beside it lists each step): the icons' sidebar is pinned on a plain figure and tucked on a poster, where the pane
// shows; each kind lists its thing; the search narrows; a click, Enter and a drag place things, each the same linked element its own tab makes (a
// link token recorded for this poster); a drop into a section of a poster in smart layout joins it in one undo step; the placed plot and table follow
// their changed sources; the pane's state and the icons' pin are kept for the window over a reload and never written to the browser's settings; with
// the Tables tab absent its kind is not offered; one scroll, 1366 x 768 light and dark, 390 x 800. The result: {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('things-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8'), EX = p => fs.existsSync(path.join(DATA, p));
  const ready = (f, pg) => (pg || page).waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async (f, pg) => { pg = pg || page; await pg.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1`, { waitUntil: 'load' }); await ready(f, pg); await pg.waitForTimeout(700); };
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  const tab = k => page.locator(`.sdt[data-tab="${k}"]`);
  const size = async (w, h, dark) => { await page.setViewportSize({ width: w, height: h }); await page.waitForFunction(p => document.documentElement.classList.contains('phone') === p, w < 700, { timeout: 5000 }).catch(() => {}); await ev(d => fig.prefs({ theme: d ? 'dark' : 'light' }), !!dark); await wait(500); };
  const pane = () => ev(() => { const a = document.querySelector('#things'), r = a && a.getBoundingClientRect(); return { el: !!a, shown: !!a && getComputedStyle(a).display !== 'none' && r.width > 100, cls: document.documentElement.classList.contains('pst-things'), tab: !!document.querySelector('#expT') && !document.querySelector('#expT').hidden, left: fig.panels().left, expL: !document.querySelector('#expL').hidden, ls: localStorage.getItem('fig.panels'), mem: sessionStorage.getItem('fig.pstPanes') }; });
  const kinds = () => page.$$eval('#things .pth-k', ds => ds.map(d => ({ k: d.dataset.kind, hidden: d.hidden, count: (d.querySelector('[data-pth="count"]') || {}).textContent, items: [...d.querySelectorAll('.pth-it')].map(i => ({ id: i.dataset.thing, name: i.querySelector('.pth-nm').textContent, pv: !!i.querySelector('.pth-pv').shadowRoot })), empty: (d.querySelector('[data-pth="empty"]') || {}).textContent || '' })));
  const settled = () => until(() => { const d = [...document.querySelectorAll('#things .pth-k')]; return d.length && d.every(x => !/Reading…/.test(x.textContent)); }, null, 30000);
  const objs = () => ev(() => fig.get().objects);
  const linkOk = (id, tabKey, src) => ev(([id, k, s]) => SiliCoDrawTabs.links.state(fig.get().objects.find(o => o.id === id), k, s), [id, tabKey, src]);
  const toClient = (X, Y) => ev(([X, Y]) => { const m = svg.getScreenCTM(); return { x: m.a * X + m.c * Y + m.e, y: m.b * X + m.d * Y + m.f }; }, [X, Y]);
  const sectionOf = role => ev(r => { const p = posterOf(scene), x = (p.sections || []).find(s => s.role === r), o = x && fig.get().objects.find(q => q.id === x.el); return x && o ? { id: x.id, el: x.el, x: o.x, y: o.y, items: (x.items || []).map(i => i.el) } : null; }, role);
  const itemsOf = id => ev(i => { const x = (posterOf(scene).sections || []).find(s => s.id === i); return x ? (x.items || []).map(i => i.el) : null; }, id);
  // a drag from the pane onto the poster at figure point (X, Y): the drag events a browser sends (dragstart on the entry, which fills the DataTransfer,
  // then dragenter, dragover and drop on the canvas at that point), dispatched in the page (the runner's own mouse drag waits on the editor's
  // pointer handling of the canvas)
  async function dropOn(sel, X, Y) {
    const c = await toClient(X, Y);
    return ev(([sel, x, y]) => {
      const it = document.querySelector(sel), st = document.querySelector('#stage'), dt = new DataTransfer(), o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: x, clientY: y };
      const r = it.getBoundingClientRect(); it.dispatchEvent(new DragEvent('dragstart', Object.assign({}, o, { clientX: r.left + 10, clientY: r.top + 10 })));
      const tgt = document.elementFromPoint(x, y) || st; tgt.dispatchEvent(new DragEvent('dragenter', o)); const over = new DragEvent('dragover', o); tgt.dispatchEvent(over);
      const dropped = over.defaultPrevented && tgt.dispatchEvent(new DragEvent('drop', o)) === false; it.dispatchEvent(new DragEvent('dragend', o));
      return { over: over.defaultPrevented, dropped, types: [...dt.types], onStage: st.contains(tgt) };
    }, [sel, c.x, c.y]);
  }
  page.setDefaultTimeout(15000);
  const POSTER = 'things-poster.json', PLAIN = 'things-plain.json';
  const TBL = v => ({ format: 1, id: 'f'.repeat(32), title: 'Made-up counts of things', cols: [{ align: 'l' }, { align: 'r' }], head: 1, rows: [{ kind: 'body', cells: [{ t: 'Group' }, { t: 'Worms' }] }, { kind: 'body', cells: [{ t: 'Control' }, { t: String(v) }] }] });
  const CSV = x => 'group,value\ncontrol,18.2\ncontrol,19.5\ncontrol,17.9\ncontrol,20.1\ncontrol,18.8\ndrug-x,22.4\ndrug-x,23.1\ndrug-x,21.7\ndrug-x,24\ndrug-x,' + x + '\n';

  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('things-error-end').catch(() => {}); }
  S.push({ name: 'no uncaught error in the page', pass: !perr.length, got: perr.slice(0, 4) });
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    await size(1366, 768);
    // ---------- made-up things: a plain second figure, a data set with its analysis, a table, an experiment, an icon of My icons ----------
    fs.writeFileSync(path.join(DATA, PLAIN), JSON.stringify({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 't1', type: 'text', x: 200, y: 200, text: 'A made-up plain figure', size: 30 }] }));
    fs.writeFileSync(path.join(DATA, 'data/things-made-up.csv'), CSV('23.6'));
    await go(PLAIN);
    await ev(() => sessionStorage.setItem('fig.tab.workspace.want', 'things-made-up.csv')); await openTab('workspace');
    await page.waitForSelector('.dw[data-set="things-made-up.csv"]'); await wait(1200);
    await ev(async t => { await SiliCoDrawTabs.store.write('tables/things-t.json', t); }, TBL(51));
    await openTab('schedule'); await wait(800);
    await ev(() => new Promise(res => { const off = SiliCoDrawTabs.bus.on('schedule:made', m => { off(); res(m); }); SiliCoDrawTabs.bus.emit('schedule:make', { name: 'Made-up lifespan run', start: '2026-12-07', plan: '', steps: [{ name: 'Set up made-up plates', days: 0, handsOn: 30, after: -1 }, { name: 'Count made-up worms', days: 5, handsOn: 60, after: 0 }] }); setTimeout(() => res(null), 8000); }));
    await ev(() => SiliCoDrawTabs.editor.icons.saveAsIcon('Made-up thing icon', '<circle cx="0" cy="0" r="40" fill="#6f86c8"/><rect x="-20" y="-20" width="40" height="40" fill="#e3955a"/>', {}));
    await ev(() => fig.home(false)); await wait(400);

    // ---------- 1. a plain figure: as before ----------
    await step('a plain figure: the icons\' sidebar (Add and Layers) is pinned as before and there is no My things pane', async () => {
      await go(PLAIN); const P = await pane();
      return { pass: !P.el && !P.cls && P.left === true && !P.expL, got: P };
    });
    // ---------- 2. a poster: icons tucked, My things shown ----------
    await step('New poster (A0, the template, smart layout) opens with the icons\' sidebar tucked into its tab (not pinned) and the My things pane beside the canvas', async () => {
      await openTab('posters'); await page.click('.sdt[data-tab="posters"] [data-wall-empty] [data-wall-newb="0"]').catch(() => page.click('.sdt[data-tab="posters"] [data-act="new-poster"]'));
      await page.waitForSelector('[data-pw="size"]'); await page.fill('[data-pw="title"]', 'A made-up poster of things'); await page.fill('[data-pw="name"]', 'things-poster');
      await Promise.all([page.waitForURL(u => String(u).includes('file=' + POSTER), { timeout: 30000 }), page.click('[data-pw="create"]')]);
      await ready(POSTER); await until(() => document.documentElement.classList.contains('pst-things'), null, 15000); await settled(); await wait(800);
      const P = await pane(); await t.shot('things-pane-1366');
      return { pass: P.shown && P.cls && P.left === false && P.expL && !P.tab && EX(POSTER), got: P };
    });
    await step('the tuck is this window\'s only: the browser\'s sidebar setting (fig.panels) is not written, so other figures and windows keep theirs', async () => {
      const P = await pane(); const ls = P.ls ? JSON.parse(P.ls) : {};
      return { pass: !ls.l, got: P.ls };
    });
    // ---------- 3. every kind lists its thing ----------
    let K = [];
    await step('every kind lists its made-up thing (Plots, Tables, Schedule pictures, My icons; a picture where one is cheap) and the reference list says how to get one; (item 83) Figures lists the plain figure (with its picture, never the poster itself) and the pane says a placed figure follows its file', async () => {
      K = await kinds(); const by = k => K.find(x => x.k === k) || { items: [] };
      const foot = await ev(() => (document.querySelector('#things [data-pth="figures"]') || {}).textContent || '');
      return { pass: by('plots').items.some(i => i.id === 'things-made-up.csv' && i.pv) && by('tables').items.some(i => i.id === 'tables/things-t.json' && i.name === 'Made-up counts of things' && i.pv) &&
        by('schedule').items.some(i => i.name === 'Made-up lifespan run') && by('icons').items.some(i => i.name === 'Made-up thing icon' && i.pv) && !by('refs').items.length && /Cite with the Cite button/.test(by('refs').empty) && by('figures').items.some(i => i.id === PLAIN && i.pv) && !by('figures').items.some(i => i.id === POSTER) && /follows it/.test(foot) && !/cannot be placed here yet/.test(foot), got: K };
    });
    // ---------- 4. the search ----------
    await step('the search narrows every kind at once ("counts" leaves the table only; a word nothing has says so)', async () => {
      await page.fill('#things .pth-q', 'counts'); await wait(250); const A = await kinds();
      const one = A.filter(k => !k.hidden).map(k => k.k + ':' + k.items.length);
      await page.fill('#things .pth-q', 'zzqq'); await wait(250); const none = await ev(() => document.querySelector('#things [data-pth="none"]').textContent); const B = await kinds();
      await page.fill('#things .pth-q', ''); await wait(250); const C = await kinds();
      return { pass: one.join() === 'tables:1' && /Nothing here matches “zzqq”/.test(none) && B.every(k => k.hidden) && C.every(k => !k.hidden), got: { one, none } };
    });
    // ---------- 5. click: the plot, at a free place, the same linked plot the workspace makes ----------
    let plotId = '';
    await step('a click on the plot places the Data workspace\'s plot (dataSet, dataPlot, a link token recorded for this poster: it follows)', async () => {
      const before = (await objs()).map(o => o.id);
      await page.click('#things .pth-it[data-kind="plots"]'); await until(b => fig.get().objects.some(o => o.type === 'dplot' && !b.includes(o.id)), before, 15000); await wait(800);
      const o = (await objs()).find(x => x.type === 'dplot' && !before.includes(x.id)); plotId = o && o.id;
      return { pass: !!o && o.dataSet === 'things-made-up.csv' && !!o.dataPlot && (await linkOk(plotId, 'workspace', 'data/things-made-up.csv')) === 'ok', got: o && { dataSet: o.dataSet, dataPlot: o.dataPlot } };
    });
    // ---------- 6. keyboard: Enter on the table ----------
    let tblId = '';
    await step('the entries are reached with the keyboard: Enter on the table places the Tables tab\'s drawing (source and a recorded link token)', async () => {
      const before = (await objs()).map(o => o.id);
      await page.focus('#things .pth-it[data-kind="tables"]'); await page.keyboard.press('Enter');
      await until(b => fig.get().objects.some(o => o.type === 'custom' && o.source === 'tables/things-t.json' && !b.includes(o.id)), before, 15000); await wait(600);
      const o = (await objs()).find(x => x.type === 'custom' && x.source === 'tables/things-t.json' && !before.includes(x.id)); tblId = o && o.id;
      const role = await ev(() => document.querySelector('#things .pth-it').getAttribute('role'));
      return { pass: !!o && (await linkOk(tblId, 'tables', 'tables/things-t.json')) === 'ok' && role === 'button', got: o && o.source };
    });
    // ---------- 7. drag: the schedule picture into Results; one Ctrl+Z ----------
    let ganttId = '';
    await step('a drag of the schedule picture onto the Results section places the linked Gantt chart and, the layout being smart, it joins Results in the same undo step', async () => {
      const R = await sectionOf('results'), before = (await objs()).map(o => o.id), hist0 = await ev(() => hist.length);
      await dropOn('#things .pth-it[data-kind="schedule"]', R.x, R.y);
      await until(b => fig.get().objects.some(o => o.type === 'gantt' && !b.includes(o.id)), before, 15000); await wait(900);
      const o = (await objs()).find(x => x.type === 'gantt' && !before.includes(x.id)); ganttId = o && o.id;
      const its = await itemsOf(R.id), hist1 = await ev(() => hist.length);
      return { pass: !!o && /\.schedule\.json$/.test(o.schedule) && (await linkOk(ganttId, 'schedule', o.schedule)) === 'ok' && its.includes(ganttId) && hist1 === hist0 + 1, got: { its, hist0, hist1, sched: o && o.schedule } };
    });
    await step('one Ctrl+Z takes the dropped chart out again, and its line in the section with it', async () => {
      const R = await sectionOf('results');
      await ev(() => { fig.select([]); document.querySelector('#stage').focus(); }); await page.keyboard.press('Control+z'); await wait(800);
      const gone = !(await objs()).some(o => o.id === ganttId), its = await itemsOf(R.id);
      return { pass: gone && !its.includes(ganttId), got: { gone, its } };
    });
    await step('a drag of the table onto the Methods section places another linked copy there; it joins Methods, no wider than the column and on a row of its own (over nothing else of the section)', async () => {
      const M = await sectionOf('methods'), before = (await objs()).map(o => o.id);
      await dropOn('#things .pth-it[data-kind="tables"]', M.x, M.y);
      await until(b => fig.get().objects.some(o => o.type === 'custom' && o.source === 'tables/things-t.json' && !b.includes(o.id)), before, 15000); await wait(900);
      const o = (await objs()).find(x => x.type === 'custom' && x.source === 'tables/things-t.json' && !before.includes(x.id)), its = await itemsOf(M.id);
      const fitW = o && await ev(([id, box, its]) => { const b = bbox(id), q = fig.get().objects.find(x => x.id === box), over = its.filter(i => i !== id).map(bbox).filter(Boolean).filter(c => c.y < b.y + b.h - 1 && c.y + c.h > b.y + 1).length; return { w: Math.round(b.w), col: Math.round(q.w * (q.s || 1)), over }; }, [o.id, M.el, its]);
      return { pass: !!o && its.includes(o.id) && (await linkOk(o.id, 'tables', 'tables/things-t.json')) === 'ok' && fitW.w <= fitW.col && fitW.over === 0, got: { its, id: o && o.id, fitW } };
    });
    // ---------- 8. the reference list and My icons: the editor's own ----------
    await step('after a citation, Reference list offers the poster\'s list, and a click places it (a reference list kept from the citations)', async () => {
      await ev(() => { const ids = fig.addRef({ authors: ['Madeup, Ann'], year: 2024, title: 'A made-up paper about things', container: 'Made-up Journal' }); fig.cite(ids); });
      await page.hover('#things'); await until(() => document.querySelectorAll('#things .pth-it[data-kind="refs"]').length === 1, null, 8000);
      const before = (await objs()).map(o => o.id);
      await page.click('#things .pth-it[data-kind="refs"]'); await until(b => fig.get().objects.some(o => o.refList === true && !b.includes(o.id)), before, 8000); await wait(400);
      const o = (await objs()).find(x => x.refList === true && !before.includes(x.id));
      return { pass: !!o && /made-up paper about things/i.test(o.text || ''), got: { text: o && o.text, refs: await ev(() => fig.refs().length), items: await page.$$eval('#things .pth-it[data-kind="refs"]', x => x.length) } };
    });
    await step('a click on the icon of My icons places it (the Add panel\'s own way: the icon\'s key, its colors, its credit kept in the figure)', async () => {
      const before = (await objs()).map(o => o.id);
      await page.click('#things .pth-it[data-kind="icons"]'); await until(b => fig.get().objects.some(o => o.type === 'icon' && !b.includes(o.id)), before, 8000); await wait(600);
      const o = (await objs()).find(x => x.type === 'icon' && !before.includes(x.id)), icons = await ev(() => Object.keys(fig.get().icons || {}));
      return { pass: !!o && icons.includes(o.kind), got: { kind: o && o.kind, icons } };
    });
    // ---------- 9. live: the sources change, the poster follows ----------
    await step('the placed plot is the live thing: the data set changes (a value) and, the poster opened again, the plot shows the new value; the table follows its file too', async () => {
      await ev(() => fig.home(false)); await wait(1500);
      await ev(async c => { await SiliCoDrawTabs.editor.data.dsWrite('things-made-up.csv', c); }, CSV('99.5'));
      await ev(async t => { await SiliCoDrawTabs.store.write('tables/things-t.json', t); }, TBL(77)); await wait(800);
      await go(POSTER); await settled();
      const ok = await until(id => { const o = fig.get().objects.find(x => x.id === id); return o && /99\.5/.test(o.table); }, plotId, 20000);
      const tb = await until(id => { const o = fig.get().objects.find(x => x.id === id); return o && /77/.test(o.svg); }, tblId, 15000);
      return { pass: ok && tb, got: { plot: ok, table: tb, svg: await ev(id => { const o = fig.get().objects.find(x => x.id === id); return o && o.svg.replace(/<path[^>]*>/g, '').slice(0, 900); }, tblId), file: RT('tables/things-t.json').slice(0, 300) } };
    });
    // ---------- 10. the window keeps its choice over a reload ----------
    await step('hiding My things (its ×) and pinning the icons: after a reload this window shows the same, with My things\' tab at the edge, and the browser\'s sidebar setting is unchanged', async () => {
      const ls0 = await ev(() => localStorage.getItem('fig.panels'));
      await page.click('#thingsX'); await wait(300); await page.click('#expL'); await wait(300); await page.click('#pinL'); await wait(300);
      const A = await pane(); await page.reload({ waitUntil: 'load' }); await ready(POSTER); await wait(1500); const B = await pane();
      const ls1 = await ev(() => localStorage.getItem('fig.panels'));
      return { pass: !A.shown && A.tab && A.left === true && !B.shown && B.tab && B.left === true && ls0 === ls1, got: { A, B, ls0, ls1 } };
    });
    await step('My things\' tab brings the pane back (the focus in its search), and the icons\' pin tucks them again; both kept after another reload', async () => {
      await page.click('#expT'); await wait(400); const focus = await ev(() => document.activeElement && document.activeElement.classList.contains('pth-q'));
      await page.click('#pinL'); await wait(300); await ev(() => document.querySelector('#stage').focus());
      await page.reload({ waitUntil: 'load' }); await ready(POSTER); await until(() => document.documentElement.classList.contains('pst-things'), null, 10000); await wait(800); const B = await pane();
      return { pass: focus && B.shown && !B.tab && B.left === false, got: { focus, B } };
    });
    await step('the plain figure in the same window keeps the icons pinned', async () => {
      await go(PLAIN); const P = await pane(); await go(POSTER); await settled();
      return { pass: P.left === true && !P.cls, got: P };
    });
    // ---------- 11. look and fit ----------
    await step('one scroll: at 1366 x 768 the page does not scroll, the pane\'s list scrolls on its own, nothing in it is wider than the pane; dark too', async () => {
      const m = () => ev(() => { const a = document.querySelector('#things'), b = a.querySelector('.pth-body'), wide = [...a.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > a.getBoundingClientRect().right + 1).length;
        return { page: document.scrollingElement.scrollHeight <= innerHeight + 1 && document.scrollingElement.scrollWidth <= innerWidth + 1, body: getComputedStyle(b).overflowY, wide, nested: [...a.querySelectorAll('.pth *')].filter(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).length }; });
      const L = await m(); await t.shot('things-pane-1366-light'); await size(1366, 768, true); const D = await m(); await t.shot('things-pane-1366-dark');
      const ink = await ev(() => { const n = document.querySelector('#things .pth-nm'); return [getComputedStyle(n).color, getComputedStyle(document.querySelector('#things')).backgroundColor]; });
      await size(1366, 768, false);
      return { pass: L.page && L.body === 'auto' && !L.wide && !L.nested && D.page && !D.wide && ink[0] !== ink[1], got: { L, D, ink } };
    });
    await step('a phone (390 x 800) has no pane (its sheets as always), and the editor works there', async () => {
      await size(390, 800); const P = await ev(() => ({ shown: !!document.querySelector('#things') && getComputedStyle(document.querySelector('#things')).display !== 'none', phone: document.documentElement.classList.contains('phone') }));
      await t.shot('things-390'); await size(1366, 768);
      return { pass: !P.shown && P.phone, got: P };
    });
    // ---------- 12. a copy without the Tables tab ----------
    await step('a copy without the Tables tab (its loader told so, as a public cut is): the pane offers no Tables kind and places the others', async () => {
      const b = ctx.browser(), c2 = await b.newContext({ viewport: { width: 1366, height: 768 } }), p2 = await c2.newPage(); const err2 = [];
      p2.on('pageerror', e => err2.push(String(e.message).slice(0, 300)));
      await p2.addInitScript(() => { window.TAB_PUBLISHED = ['workspace', 'plan', 'schedule', 'notebook', 'labtools', 'references', 'documents', 'iconstudio', 'posters', 'presentations']; });
      await go(POSTER, p2); await p2.waitForFunction(() => { const d = [...document.querySelectorAll('#things .pth-k')]; return d.length && d.every(x => !/Reading…/.test(x.textContent)); }, null, { timeout: 30000 });
      const R = await p2.evaluate(() => ({ has: SiliCoDrawTabs.has('tables'), kinds: [...document.querySelectorAll('#things .pth-k')].map(d => d.dataset.kind), text: document.querySelector('#things').innerText }));
      await c2.close();
      return { pass: !R.has && !R.kinds.includes('tables') && R.kinds.includes('plots') && !/Tables/.test(R.text) && !err2.length, got: { R, err2 } };
    });
  }
};
