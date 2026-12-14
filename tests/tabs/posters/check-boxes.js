// Adding, removing, moving and duplicating the boxes of a poster in smart layout (item 63): a click-through check for the checks' runner (shot.js), on a
// fresh, empty figures folder:
//   rm -rf <scratch>/boxes; NOTAB=1 W=1366 H=768 PORT=8943 node shot.js boxes tests/tabs/posters/check-boxes.js
// It writes its own made-up files (a data set with an analysis, an icon of My icons) and proves, with the mouse, the keys and the browser's drag
// events as a person uses them (README.md beside it lists each step): the "+" between boxes and at the end of the columns, its menu of kinds and
// each kind added at a chosen place; "+ Add box…" in the Poster panel; the "x" and Delete (asking only when the box holds something); Ctrl+Z bringing
// a box back exactly (the file's poster field and elements compared); the grip drag and Alt with the arrow keys; Ctrl+D; a thing of My things
// dropped between boxes; a click on a full poster; a removed live plot leaving its data set and the record of placements as they were; no
// affordance in manual layout; an older file's `sum`; the buttons never covering content; 1366 x 768 light and dark. The result: {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('boxes-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8');
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async f => { await page.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1`, { waitUntil: 'load' }); await ready(f); await wait(700); };
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  const size = async (w, h, dark) => { await page.setViewportSize({ width: w, height: h }); await ev(d => fig.prefs({ theme: d ? 'dark' : 'light' }), !!dark); await wait(500); };
  const settled = () => until(() => { const d = [...document.querySelectorAll('#things .pth-k')]; return d.length && d.every(x => !/Reading…/.test(x.textContent)); }, null, 30000);
  // the main sections in their order, each with its box, column and items; the columns as drawn (top to bottom)
  const secs = () => ev(() => { const p = fig.get().poster; return p.sections.filter(x => (!x.zone || x.zone === 'main') && x.el && get(x.el)).map(x => ({ id: x.id, el: x.el, role: x.role, col: x.col, items: (x.items || []).map(i => i.el), auto: x.auto, autoSum: x.autoSum })); });
  const cols = () => ev(() => pstCols(posterOf(scene)).cols.map(C => C.secs.map(s => s.x.id)));
  const order = async () => (await secs()).map(x => x.id);
  const snap = () => ev(() => JSON.stringify({ poster: fig.get().poster, objects: fig.get().objects }));
  const histN = () => ev(() => hist.length);
  const stageFocus = async () => { await ev(() => document.querySelector('#stage').focus()); };
  const undo = async () => { await stageFocus(); await page.keyboard.press('Control+z'); await wait(600); };
  const redo = async () => { await stageFocus(); await page.keyboard.press('Control+y'); await wait(600); };
  const select = async id => { await ev(id => { fig.select([id]); document.querySelector('#stage').focus(); }, id); await wait(400); };
  // the buttons over the page: key, kind, shown (drawn, not see-through), where (screen), the place in the order a "+" adds at
  const aff = () => ev(() => [...document.querySelectorAll('#pstAff button')].map(b => { const r = b.getBoundingClientRect(); return { k: b.dataset.pstAff, cls: b.classList[0], shown: getComputedStyle(b).opacity === '1' && !document.querySelector('#pstAff').hidden, at: b.dataset.pstAt, col: b.dataset.pstCol, sec: b.dataset.pstSec, label: b.getAttribute('aria-label'), x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }));
  // move the mouse near a button (it shows), then click it
  const press = async sel => { const r = await page.locator(sel).boundingBox(); await page.mouse.move(r.x + r.width / 2 + 3, r.y + r.height / 2 + 2, { steps: 3 }); await wait(250); await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await wait(300); };
  const plusAfter = async id => { const C = await cols(), c = C.findIndex(L => L.includes(id)), j = C[c].indexOf(id), o = await order(); return `#pstAff button[data-pst-aff="p:${o.indexOf(id) + 1}:${c}${j === C[c].length - 1 ? 'e' : ''}"]`; };
  const pick = async kind => { await page.waitForSelector('#pstAddMenu.open'); await page.click(`#pstAddMenu [data-pst-kind="${kind}"]`); await wait(900); };
  // what is drawn as content: the text of every box, everything else whole (screen rects), and the buttons that cover any of it
  const covered = () => ev(() => { const R = []; const own = new Set(); const p = posterOf(scene);
    for (const g of document.querySelectorAll('#content > g[data-id]')) { const o = get(g.dataset.id); if (!o || o.type === 'comment') continue;
      if (o.type === 'box') { for (const tx of g.querySelectorAll('text')) { const r = tx.getBoundingClientRect(); if (r.width > 0) R.push([o.id, r]); } continue; }
      const r = g.getBoundingClientRect(); if (r.width > 0 && r.height > 0) R.push([o.id, r]); }
    const bad = []; for (const b of document.querySelectorAll('#pstAff button')) { const q = b.getBoundingClientRect(); for (const [id, r] of R) if (q.left < r.right - .5 && q.right > r.left + .5 && q.top < r.bottom - .5 && q.bottom > r.top + .5) bad.push([b.dataset.pstAff, id]); }
    return { buttons: document.querySelectorAll('#pstAff button').length, bad: bad.slice(0, 8), zoom: +zoom.toFixed(3) }; });
  const roomiest = () => ev(() => {   // measured from the drawing: the last box of each column, how much empty room it has below what it shows (down to the main zone's bottom: fill: last leaves a column with much room ragged)
    // (polish round 3, 2026-12-08) of that column, the last section that is no take-home message, references, contact or acknowledgments (a column of only those is passed over)
    const C = pstCols(posterOf(scene)).cols.filter(C => C.secs.length), M = svg.getScreenCTM(), G = pstGeo(scene), NO = ['take-home', 'refs', 'contact', 'ack']; let best = null, room = -1;
    for (const c of C) { const ok = c.secs.filter(s => !NO.includes(s.x.role)); if (!ok.length) continue; const z = c.secs[c.secs.length - 1], g = document.querySelector(`#content > g[data-id="${z.x.el}"]`); let bot = -Infinity;
      for (const tx of g.querySelectorAll('text')) bot = Math.max(bot, tx.getBoundingClientRect().bottom);
      for (const el of z.x.items || []) { const q = document.querySelector(`#content > g[data-id="${el.el}"]`); if (q) bot = Math.max(bot, q.getBoundingClientRect().bottom); }
      const boxBot = M.d * Math.max(z.B, G.top + G.room) + M.f, r = boxBot - bot; if (r > room + 1) { room = r; best = ok[ok.length - 1].x.id; } }
    return { best, room }; });
  const linkOk = (id, tabKey, src) => ev(([id, k, s]) => SiliCoDrawTabs.links.state(fig.get().objects.find(o => o.id === id), k, s), [id, tabKey, src]);
  const toClient = (X, Y) => ev(([X, Y]) => { const m = svg.getScreenCTM(); return { x: m.a * X + m.c * Y + m.e, y: m.b * X + m.d * Y + m.f }; }, [X, Y]);
  // a drag from My things onto the page at figure point (X, Y): the browser's drag events dispatched in the page (dragstart on the entry, dragenter,
  // dragover and drop on the canvas), as check-things.js does; the drop line's state is read between dragover and drop
  async function dropOn(sel, X, Y) {
    const c = await toClient(X, Y);
    return ev(([sel, x, y]) => {
      const it = document.querySelector(sel), st = document.querySelector('#stage'), dt = new DataTransfer(), o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: x, clientY: y };
      const r = it.getBoundingClientRect(); it.dispatchEvent(new DragEvent('dragstart', Object.assign({}, o, { clientX: r.left + 10, clientY: r.top + 10 })));
      const tgt = document.elementFromPoint(x, y) || st; tgt.dispatchEvent(new DragEvent('dragenter', o)); const over = new DragEvent('dragover', o); tgt.dispatchEvent(over);
      const mk = document.querySelector('#pstAff .pst-mark'), mark = mk && !mk.hidden ? { at: mk.dataset.pstAt, col: mk.dataset.pstCol } : null;
      const dropped = over.defaultPrevented && tgt.dispatchEvent(new DragEvent('drop', o)) === false; it.dispatchEvent(new DragEvent('dragend', o));
      return { over: over.defaultPrevented, dropped, mark, after: !!mk && !mk.hidden };
    }, [sel, c.x, c.y]);
  }
  page.setDefaultTimeout(15000);
  const POSTER = 'boxes-poster.json', DS = 'boxes-made-up.csv';
  const CSV = 'group,value\ncontrol,18.2\ncontrol,19.5\ncontrol,17.9\ncontrol,20.1\ncontrol,18.8\ndrug-x,22.4\ndrug-x,23.1\ndrug-x,21.7\ndrug-x,24\ndrug-x,23.6\n';
  const files = () => { const out = {}; const visit = d => { for (const e of fs.readdirSync(path.join(DATA, d), { withFileTypes: true })) { const r = d + '/' + e.name; if (e.isDirectory()) visit(r); else out[r] = fs.readFileSync(path.join(DATA, r), 'utf8'); } }; visit('data'); const L = require('../kept.js')(DATA).links();   /* (item 42) where the server keeps the record of placements */ out.links = fs.existsSync(L) ? fs.readFileSync(L, 'utf8') : null; return out; };

  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('boxes-error-end').catch(() => {}); }
  S.push({ name: 'no uncaught error in the page', pass: !perr.length, got: perr.slice(0, 4) });
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    await size(1366, 768);
    // ---------- made-up things: a data set with its analysis, an icon of My icons ----------
    fs.writeFileSync(path.join(DATA, 'data', DS), CSV);
    await go('zz-boxes.json');
    await ev(d => sessionStorage.setItem('fig.tab.workspace.want', d), DS); await openTab('workspace');
    await page.waitForSelector(`.dw[data-set="${DS}"]`); await wait(1200);
    await ev(() => SiliCoDrawTabs.editor.icons.saveAsIcon('Made-up box icon', '<circle cx="0" cy="0" r="40" fill="#6f86c8"/><rect x="-20" y="-20" width="40" height="40" fill="#e3955a"/>', {}));
    await ev(() => fig.home(false)); await wait(400);
    // ---------- 1. a new poster in smart layout: the "+" ----------
    let C0 = [], O0 = [];
    await step('New poster (A0, the template, smart layout): a "+" in every gap between two boxes, at the top of the first column and at the end of every column; none shows until the pointer comes near it, then it does', async () => {
      await openTab('posters'); await page.click('.sdt[data-tab="posters"] [data-wall-empty] [data-wall-newb="0"]');
      await page.waitForSelector('[data-pw="size"]'); await page.fill('[data-pw="title"]', 'A made-up poster of boxes'); await page.fill('[data-pw="name"]', 'boxes-poster');
      await Promise.all([page.waitForURL(u => String(u).includes('file=' + POSTER), { timeout: 30000 }), page.click('[data-pw="create"]')]);
      await ready(POSTER); await until(() => document.documentElement.classList.contains('pst-things'), null, 15000); await settled(); await ev(() => { fig.select([]); }); await wait(900);
      C0 = await cols(); O0 = await order(); const A = await aff(), plus = A.filter(a => a.cls === 'pst-plus'), want = C0.filter(L => L.length).reduce((n, L) => n + L.length, 0) + 1;
      const hidden = plus.every(a => !a.shown);
      const one = plus.find(a => a.k === `p:${O0.indexOf(C0[0][1])}:0`); await page.mouse.move(one.x + 4, one.y + 3, { steps: 3 });
      await until(k => { const b = document.querySelector(`#pstAff button[data-pst-aff="${k}"]`); return b && getComputedStyle(b).opacity === '1'; }, one.k, 3000);
      const A2 = await aff(), shown = A2.filter(a => a.shown && a.cls === 'pst-plus').map(a => a.k);
      await t.shot('boxes-plus-hover');
      return { pass: plus.length === want && hidden && shown.length === 1 && shown[0] === one.k && /Add a box between/.test(one.label), got: { cols: C0, n: plus.length, want, shown, label: one.label, A2: A2.map(a => [a.k, a.shown, Math.round(a.x), Math.round(a.y)]), one: [one.x, one.y] } };
    });
    await step('the buttons never cover what the poster shows (the text of a box, a plot, a picture, a free element), with a box selected (its grip and "x"), at the fitted zoom and zoomed out to small boxes', async () => {
      await select((await secs())[1].el); const A = await covered();
      await stageFocus(); await page.keyboard.press('Control+-'); await wait(700); await ev(() => fig.select([(posterOf(scene).sections.find(x => x.role === 'methods') || {}).el])); await wait(400); const B = await covered();
      await t.shot('boxes-small'); await stageFocus(); await page.keyboard.press('Shift+Digit1'); await wait(700);
      return { pass: !A.bad.length && !B.bad.length && A.buttons >= 8 && B.zoom < A.zoom, got: { A, B } };
    });
    // ---------- 2. adding each kind ----------
    let textId = '';
    await step('add a text section with the "+" between the first two boxes of column 1 (mouse): the menu lists the six kinds; the box comes between them in the order and on the page, with a title and a paragraph, in the look of the box above; one undo step', async () => {
      await ev(() => fig.select([])); await wait(300);
      const a = C0[0][0], b = C0[0][1], o0 = await order(), h0 = await histN(), sel = `#pstAff button[data-pst-aff="p:${o0.indexOf(b)}:0"]`;
      await press(sel); await page.waitForSelector('#pstAddMenu.open'); const kinds = await page.$$eval('#pstAddMenu.open [data-pst-kind]', bs => bs.map(b => b.dataset.pstKind + ':' + b.firstChild.textContent));
      await t.shot('boxes-menu'); await pick('text');
      const o1 = await order(), S1 = await secs(), nw = S1.find(x => !o0.includes(x.id)); textId = nw && nw.id;
      const g = await ev(([n, a, b]) => { const q = get(n), A = get(a), B = get(b); return { title: q.title, text: q.text, fill: q.fill === A.fill, between: q.y > A.y && q.y < B.y && Math.abs(q.x - A.x) < 1 }; }, [nw.el, S1.find(x => x.id === a).el, S1.find(x => x.id === b).el]);
      const h1 = await histN();
      return { pass: kinds.length === 6 && kinds.join().includes('figure:Figure, plot or table') && o1.indexOf(nw.id) === o1.indexOf(a) + 1 && o1.indexOf(b) === o1.indexOf(nw.id) + 1 && g.between && g.title === 'New section' && /Your text/.test(g.text) && g.fill && h1 === h0 + 1, got: { kinds, o1, g, h0, h1 } };
    });
    await step('one Ctrl+Z gives back exactly the poster field and the elements of before; Ctrl+Y adds the box again', async () => {
      const after = await snap(); await undo(); const back = await snap(); await redo(); const again = await snap();
      await undo(); const b2 = await snap(); await redo();
      return { pass: back === b2 && again === after && !JSON.parse(back).poster.sections.some(x => x.id === textId), got: { same: back === b2, redo: again === after } };
    });
    let figSec = '', plotId = '';
    await step('add a figure box with the keyboard at the end of column 2 (the "+" focused, Enter, ↓, Enter): My things shows with its search focused, the box says it waits for a figure; a click on the plot in My things puts the linked plot into that box', async () => {
      const C = await cols(), last = C[1][C[1].length - 1], sel = await plusAfter(last), o0 = await order();
      await page.focus(sel); await page.keyboard.press('Enter'); await page.waitForSelector('#pstAddMenu.open');
      const first = await ev(() => document.activeElement && document.activeElement.dataset.pstKind);
      await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await wait(900);
      const nw = (await secs()).find(x => !o0.includes(x.id)); figSec = nw && nw.id;
      const g = await ev(() => ({ pane: document.documentElement.classList.contains('pst-things'), focus: !!document.activeElement && document.activeElement.classList.contains('pth-q'), wait: (document.querySelector('#pstAff .pst-fill') || {}).title || '' }));
      await t.shot('boxes-figure-waits');
      const before = (await ev(() => fig.get().objects.map(o => o.id))), h0 = await histN();
      await page.click('#things .pth-it[data-kind="plots"]'); await until(b => fig.get().objects.some(o => o.type === 'dplot' && !b.includes(o.id)), before, 15000); await wait(1200);
      const o = await ev(b => fig.get().objects.find(o => o.type === 'dplot' && !b.includes(o.id)), before); plotId = o && o.id;
      const its = (await secs()).find(x => x.id === figSec).items, h1 = await histN(), gone = await ev(() => !document.querySelector('#pstAff .pst-fill'));
      const ok = plotId && await linkOk(plotId, 'workspace', 'data/' + o.dataSet);
      return { pass: first === 'text' && !!nw && nw.role === 'results' && (await order()).indexOf(nw.id) === o0.indexOf(last) + 1 && g.pane && g.focus && /Waiting for a figure/.test(g.wait) && its.join() === plotId && ok === 'ok' && h1 === h0 + 1 && gone, got: { first, nw, g, its, plotId, ok, h0, h1 } };
    });
    let refsSec = '';
    await step('References with "+ Add box…" in the Poster panel: a box at the end of the order holding the list of what the poster cites, kept by SiliCoDraw (auto "refs", its autoSum the sum of the list it wrote); one undo step', async () => {
      await ev(() => { const ids = fig.addRef({ authors: ['Madeup, Ann'], year: 2024, title: 'A made-up paper about boxes', container: 'Made-up Journal' }); fig.cite(ids, { x: 200, y: 200 }); }); await wait(600);
      await ev(() => fig.select([])); await page.waitForSelector('#pstAddBox'); const o0 = await order(), h0 = await histN();
      await page.click('#pstAddBox'); await pick('refs');
      const nw = (await secs()).find(x => !o0.includes(x.id)); refsSec = nw && nw.id;
      const g = await ev(id => { const x = posterOf(scene).sections.find(s => s.id === id), L = get(x.items[0]); return { list: L && L.refList === true, text: L && L.text, sum: x.autoSum, want: L ? autoSumOf([L.text]) : '' }; }, refsSec);
      return { pass: !!nw && nw.role === 'refs' && nw.auto === 'refs' && (await order()).indexOf(nw.id) === o0.length && g.list && /made-up paper about boxes/i.test(g.text) && g.sum === g.want && (await histN()) === h0 + 1, got: { nw, g } };
    });
    await step('sponsors at the top of column 1, a QR code between two boxes of column 3 (its item is the editor\'s QR element), an empty box at the end of column 3: each its role, at its place', async () => {
      await ev(() => fig.select([])); await wait(300);
      let o0 = await order(); await press(`#pstAff button[data-pst-aff="p:0:0t"]`); await pick('sponsors');
      const sp = (await secs()).find(x => !o0.includes(x.id)); o0 = await order();
      const C = await cols(), c3 = C[2], selQ = `#pstAff button[data-pst-aff="p:${o0.indexOf(c3[1])}:2"]`; await press(selQ); await pick('qr');
      const qr = (await secs()).find(x => !o0.includes(x.id)); o0 = await order();
      const C2 = await cols(); await press(await plusAfter(C2[2][C2[2].length - 1])); await pick('empty');
      const em = (await secs()).find(x => !o0.includes(x.id)), O = await order();
      const qt = await ev(id => (get(id) || {}).type, qr && qr.items[0]), et = await ev(id => ({ t: get(id).title, x: get(id).text }), em.el);
      return { pass: sp && sp.role === 'funding' && O[0] === sp.id && qr && qr.role === 'qr' && qt === 'qr' && O.indexOf(qr.id) === O.indexOf(c3[1]) - 1 && em && O[O.length - 1] === em.id && !em.items.length && et.t === 'New section' && !et.x, got: { sp, qr, qt, em, et, O } };
    });
    await t.shot('boxes-added');
    // ---------- 3. removing ----------
    await step('remove the empty box: selected, Delete: no question, the box and its section go in one step; one Ctrl+Z gives the file back exactly', async () => {
      const em = (await secs())[(await secs()).length - 1], before = await snap(), h0 = await histN();
      await select(em.el); await page.keyboard.press('Delete'); await wait(700);
      const asked = await ev(() => !document.querySelector('#modal').hidden), gone = !(await order()).includes(em.id) && !(await ev(id => !!get(id), em.el)), h1 = await histN();
      await undo(); const back = await snap();
      return { pass: !asked && gone && h1 === h0 + 1 && back === before, got: { asked, gone, h0, h1, same: back === before } };
    });
    await step('remove a box that holds text (Methods) with its "x": it asks; "Keep it" changes nothing; "Remove" takes the box and its section in one step; one Ctrl+Z gives the file back exactly', async () => {
      const m = (await secs()).find(x => x.role === 'methods'), before = await snap();
      await select(m.el); await press(`#pstAff button[data-pst-aff="x:${m.id}"]`); await page.waitForSelector('#akA');
      const q = await ev(() => document.querySelector('#modal').innerText); await t.shot('boxes-ask');
      await page.click('#akB'); await wait(500); const kept = (await snap()) === before;
      await select(m.el); await press(`#pstAff button[data-pst-aff="x:${m.id}"]`); await page.waitForSelector('#akA'); const h0 = await histN(); await page.click('#akA'); await wait(800);
      const gone = !(await order()).includes(m.id), h1 = await histN(); await undo(); const back = await snap();
      return { pass: /Remove this box\?/.test(q) && /Methods/.test(q) && kept && gone && h1 === h0 + 1 && back === before, got: { q: q.slice(0, 240), kept, gone, h0, h1, same: back === before } };
    });
    await step('remove the box holding the live plot (Delete, then Remove): the plot leaves the poster, while the data set, its analysis and the record of placements stay exactly as they were on disk; Ctrl+Z brings the plot back, still followed (its token recorded for this poster)', async () => {
      await wait(1500); const F0 = files(), x = (await secs()).find(s => s.id === figSec);
      await select(x.el); await page.keyboard.press('Delete'); await page.waitForSelector('#akA'); await page.click('#akA'); await wait(1500);
      const gone = !(await ev(id => !!get(id), plotId)); await wait(1200); const F1 = files();
      const diff = Object.keys(Object.assign({}, F0, F1)).filter(k => F0[k] !== F1[k]);
      await undo(); await wait(800); const st = await ev(id => { const o = fig.get().objects.find(q => q.id === id); return o ? SiliCoDrawTabs.links.state(o, 'workspace', 'data/' + o.dataSet) : 'gone'; }, plotId);
      const its = (await secs()).find(s => s.id === figSec).items;
      return { pass: gone && !diff.length && !!F0.links && /analysis/.test(Object.keys(F0).join()) && st === 'ok' && its.includes(plotId), got: { gone, diff, files: Object.keys(F0), st, its } };
    });
    // ---------- 4. moving ----------
    await step('move a box by dragging its grip (mouse) to the gap between the first two boxes of column 3: the drop line shows there while dragging; the order changes on the drop; one Ctrl+Z gives it back exactly', async () => {
      await ev(() => fig.select([])); const C = await cols(), mv = C[0][C[0].length - 1], s = (await secs()).find(x => x.id === mv), before = await snap(), o0 = await order();
      const box = await ev(id => { const o = get(id), m = svg.getScreenCTM(), h = boxH(o) * (o.s || 1), w = o.w * (o.s || 1); return { x: m.a * o.x + m.e, y: m.d * (o.y - h / 2 + 30) + m.f }; }, s.el);
      await page.mouse.move(box.x, box.y, { steps: 3 }); await wait(400);
      const gsel = `#pstAff button[data-pst-aff="g:${mv}"]`; await page.waitForSelector(gsel); const gr = await page.locator(gsel).boundingBox();
      const tgt = await ev(([a, b]) => { const A = get(posterOf(scene).sections.find(x => x.id === a).el), B = get(posterOf(scene).sections.find(x => x.id === b).el), m = svg.getScreenCTM(); const y = ((A.y + boxH(A) / 2) + (B.y - boxH(B) / 2)) / 2; return { x: m.a * A.x + m.e, y: m.d * y + m.f }; }, [C[2][0], C[2][1]]);
      await page.mouse.move(gr.x + gr.width / 2, gr.y + gr.height / 2); await page.mouse.down(); await page.mouse.move(gr.x + 20, gr.y + 20, { steps: 3 }); await page.mouse.move(tgt.x, tgt.y, { steps: 10 }); await wait(200);
      const mark = await ev(() => { const m = document.querySelector('#pstAff .pst-mark'); return m && !m.hidden ? { at: m.dataset.pstAt, col: m.dataset.pstCol } : null; });
      await t.shot('boxes-drag'); await page.mouse.up(); await wait(900);
      const o1 = await order(), C1 = await cols(); await undo(); const back = await snap();
      return { pass: !!mark && mark.col === '2' && C1[2][1] === mv && o1.indexOf(mv) === o1.indexOf(C[2][0]) + 1 && back === before, got: { mark, o0, o1, C1, same: back === before } };
    });
    await step('move with the keys on a selected box: Alt+↓ swaps it with the next box, Alt+↑ back (each one step); Alt+→ takes it to the column on the right; the canvas keeps the focus', async () => {
      const C = await cols(), id = C[0][1], s = (await secs()).find(x => x.id === id), o0 = await order(), h0 = await histN();
      await select(s.el); await page.keyboard.press('Alt+ArrowDown'); await wait(800); const o1 = await order();
      await page.keyboard.press('Alt+ArrowUp'); await wait(800); const o2 = await order(), h2 = await histN();
      await page.keyboard.press('Alt+ArrowRight'); await wait(900); const C3 = await cols(), foc = await ev(() => document.activeElement && document.activeElement.id);
      await undo(); const C4 = await cols();
      return { pass: o1.indexOf(id) === o0.indexOf(id) + 1 && JSON.stringify(o2) === JSON.stringify(o0) && h2 === h0 + 2 && C3[1].includes(id) && !C3[0].includes(id) && foc === 'stage' && C4[0].includes(id), got: { o0, o1, C3, foc, h0, h2 } };
    });
    // ---------- 5. duplicating ----------
    await step('Ctrl+D on the selected box with the plot: a new section right after it, its text copied, the plot placed again as the same linked plot (its data set and plot, followed: token state ok); one Ctrl+Z takes the copy away exactly', async () => {
      const x = (await secs()).find(s => s.id === figSec), before = await snap(), o0 = await order(), h0 = await histN();
      await select(x.el); await page.keyboard.press('Control+d'); await wait(1200);
      const o1 = await order(), nw = (await secs()).find(s => !o0.includes(s.id)), h1 = await histN();
      const g = nw && await ev(([a, b, p0]) => { const A = get(a), B = get(b), P0 = get(p0), P = b2 => get(b2); return { title: A.title === B.title, text: A.text === B.text }; }, [x.el, nw.el, plotId]);
      const cp = nw && await ev(id => { const o = get(id); return o && { type: o.type, dataSet: o.dataSet, dataPlot: o.dataPlot, link: o.link }; }, nw.items[0]), orig = await ev(id => { const o = get(id); return { dataSet: o.dataSet, dataPlot: o.dataPlot, link: o.link }; }, plotId);
      const st = cp && await linkOk(nw.items[0], 'workspace', 'data/' + cp.dataSet);
      await undo(); const back = await snap();
      return { pass: !!nw && o1.indexOf(nw.id) === o0.indexOf(x.id) + 1 && g.title && g.text && cp.type === 'dplot' && cp.dataSet === orig.dataSet && cp.dataPlot === orig.dataPlot && st === 'ok' && nw.items[0] !== plotId && h1 === h0 + 1 && back === before, got: { nw, g, cp, orig, st, h0, h1, same: back === before } };
    });
    await step('Duplicate in the right-click menu of a box does the same (the box with what it holds, as a new section after it); one Ctrl+Z takes it away exactly', async () => {
      const x = (await secs()).find(s => s.role === 'concl'), before = await snap(), o0 = await order();
      const b = await ev(id => { const o = get(id), m = svg.getScreenCTM(); return { x: m.a * o.x + m.e, y: m.d * o.y + m.f }; }, x.el);
      await select(x.el); await page.mouse.click(b.x, b.y, { button: 'right' }); await page.waitForSelector('#ctxMenu.open');
      await page.locator('#ctxMenu.open button', { hasText: 'Duplicate' }).first().click(); await wait(1000);
      const o1 = await order(), nw = (await secs()).find(s => !o0.includes(s.id)), t2 = nw && await ev(([a, b]) => get(a).text === get(b).text && get(a).title === get(b).title, [x.el, nw.el]);
      await undo(); const back = await snap();
      return { pass: !!nw && o1.indexOf(nw.id) === o1.indexOf(x.id) + 1 && t2 && back === before, got: { nw, o1, t2, same: back === before } };
    });
    await step('typing in a box: Backspace deletes a letter of its text, never the box', async () => {
      const x = (await secs()).find(s => s.role === 'intro'), t0 = await ev(id => get(id).text, x.el);
      await select(x.el); await page.keyboard.press('Enter'); await page.waitForSelector('textarea.inline-edit'); await page.keyboard.press('End'); await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace'); await wait(300);
      const mid = await ev(id => ({ there: !!get(id), text: get(id).text }), x.el); await page.keyboard.press('Escape'); await wait(400);
      const end = await ev(id => ({ there: !!get(id), text: get(id).text, asked: !document.querySelector('#modal').hidden }), x.el);
      return { pass: mid.there && mid.text.length === t0.length - 2 && end.there && !end.asked && (await order()).includes(x.id), got: { n0: t0.length, mid: mid.text.length, end } };
    });
    // ---------- 6. My things: between boxes, and a click on a full poster ----------
    await step('the icon of My things dropped in the gap between the first two boxes of column 2: the drop line shows in that gap while it is over it; a new box there holds the icon; one Ctrl+Z takes both away exactly', async () => {
      const C = await cols(), a = C[1][0], b = C[1][1], before = await snap(), o0 = await order(), h0 = await histN();
      const pt = await ev(([a, b]) => { const A = get(posterOf(scene).sections.find(x => x.id === a).el), B = get(posterOf(scene).sections.find(x => x.id === b).el); return { x: A.x, y: ((A.y + boxH(A) / 2) + (B.y - boxH(B) / 2)) / 2 }; }, [a, b]);
      const ids0 = await ev(() => fig.get().objects.map(o => o.id)); const r = await dropOn('#things .pth-it[data-kind="icons"]', pt.x, pt.y);
      await until(b => fig.get().objects.some(o => o.type === 'icon' && !b.includes(o.id)), ids0, 10000); await wait(1000);
      const o1 = await order(), nw = (await secs()).find(s => !o0.includes(s.id)), ic = await ev(b => (fig.get().objects.find(o => o.type === 'icon' && !b.includes(o.id)) || {}).id, ids0), h1 = await histN();
      await undo(); const back = await snap();
      return { pass: r.dropped && !!r.mark && r.mark.col === '1' && +r.mark.at === o0.indexOf(b) && !r.after && !!nw && o1.indexOf(nw.id) === o1.indexOf(a) + 1 && nw.items.join() === ic && h1 === h0 + 1 && back === before, got: { r, nw, ic, h0, h1, same: back === before } };
    });
    await step('a click in My things on the full poster puts the thing into the section with the most room (measured from the drawing: the column with the most empty room below what it shows, its last box that is no take-home message, references, contact or acknowledgments), in one step', async () => {
      const R = await roomiest(), ids0 = await ev(() => fig.get().objects.map(o => o.id)), h0 = await histN();
      await page.click('#things .pth-it[data-kind="icons"]'); await until(b => fig.get().objects.some(o => o.type === 'icon' && !b.includes(o.id)), ids0, 10000); await wait(1000);
      const ic = await ev(b => (fig.get().objects.find(o => o.type === 'icon' && !b.includes(o.id)) || {}).id, ids0), x = (await secs()).find(s => s.items.includes(ic)), h1 = await histN();
      await undo();
      return { pass: !!R.best && !!x && x.id === R.best && h1 === h0 + 1, got: { R, in: x && x.id, h0, h1 } };
    });
    // ---------- 7. manual layout ----------
    await step('manual layout: no "+", "x", grip or "+ Add box…" (also with a box selected and the pointer over it), and Delete on a box is the editor\'s own; back to smart (Apply) every element and section is still there', async () => {
      await ev(() => fig.select([])); await wait(200); const ids0 = await ev(() => fig.get().objects.map(o => o.id).sort().join()), s0 = (await order()).join();
      await page.click('#pstLayout [data-pst-lay="manual"]'); await wait(700);
      const s = (await secs())[2]; await select(s.el); const b = await ev(id => { const o = get(id), m = svg.getScreenCTM(); return { x: m.a * o.x + m.e, y: m.d * o.y + m.f }; }, s.el); await page.mouse.move(b.x, b.y, { steps: 3 }); await wait(400);
      const g = await ev(() => ({ layer: !!document.querySelector('#pstAff') && !document.querySelector('#pstAff').hidden, add: !!document.querySelector('#pstAddBox') }));
      await page.keyboard.press('Delete'); await wait(500); const del = await ev(id => !get(id), s.el), asked = await ev(() => !document.querySelector('#modal').hidden); await undo();
      await ev(() => fig.select([])); await page.click('#pstLayout [data-pst-lay="smart"]'); await page.waitForSelector('#pstPvGo'); await page.click('#pstPvGo'); await wait(1000);
      const ids1 = await ev(() => fig.get().objects.map(o => o.id).sort().join()), s1 = (await order()).join(), g2 = await ev(() => !!document.querySelector('#pstAff') && !document.querySelector('#pstAff').hidden && document.querySelectorAll('#pstAff .pst-plus').length > 0);
      return { pass: !g.layer && !g.add && del && !asked && ids1 === ids0 && s1 === s0 && g2, got: { g, del, asked, sameIds: ids1 === ids0, s0, s1, g2 } };
    });
    // ---------- 8. an older poster file ----------
    await step('an older poster file whose section carries sum (the name before item 63) opens with it read as autoSum, and is saved with autoSum only', async () => {
      const f = { version: 4, w: 2384, h: 3370, bg: '#ffffff', exportSize: '7.0', objects: [{ id: 'b1', type: 'box', x: 400, y: 900, w: 700, h: 600, title: 'Introduction', text: 'Made-up words.', size: 28, titleSize: 40, pad: 30 }, { id: 'b2', type: 'box', x: 1200, y: 900, w: 700, h: 600, title: 'References', text: '', size: 28, titleSize: 40, pad: 30 }],
        poster: { v: 1, cols: 3, sections: [{ id: 'intro', role: 'intro', el: 'b1', col: 0 }, { id: 'refs', role: 'refs', el: 'b2', col: 1, auto: 'mine', sum: 'k3f9a1' }] } };
      fs.writeFileSync(path.join(DATA, 'boxes-old.json'), JSON.stringify(f)); await go('boxes-old.json');
      const r = await ev(() => { const x = fig.get().poster.sections.find(s => s.id === 'refs'); return { x }; });
      await ev(() => { fig.update('b1', { text: 'Made-up words, edited.' }); }); await wait(1500);
      const disk = JSON.parse(RT('boxes-old.json')).poster.sections.find(s => s.id === 'refs');
      return { pass: r.x.autoSum === 'k3f9a1' && !('sum' in r.x) && r.x.auto === 'mine' && disk.autoSum === 'k3f9a1' && !('sum' in disk), got: { r, disk } };
    });
    // ---------- 9. look ----------
    await step('1366 x 768, light and dark: the buttons are drawn in the theme (an opaque face, a visible edge), the page itself does not scroll', async () => {
      await go(POSTER); await settled(); await ev(() => fig.select([])); await wait(500);
      const m = async () => { const one = (await aff()).find(a => a.cls === 'pst-plus'); await page.mouse.move(one.x + 3, one.y + 2, { steps: 2 }); await wait(300);
        return ev(k => { const b = document.querySelector(`#pstAff button[data-pst-aff="${k}"]`), cs = getComputedStyle(b); return { bg: cs.backgroundColor, edge: cs.borderTopColor, op: cs.opacity, page: document.scrollingElement.scrollHeight <= innerHeight + 1 && document.scrollingElement.scrollWidth <= innerWidth + 1, stage: getComputedStyle(document.querySelector('#stage')).backgroundColor }; }, one.k); };
      const L = await m(); await t.shot('boxes-1366-light'); await size(1366, 768, true); const D = await m(); await t.shot('boxes-1366-dark'); await size(1366, 768, false);
      const opaque = c => !/rgba\(.*,\s*0\)$/.test(c) && c !== 'transparent';
      return { pass: L.op === '1' && D.op === '1' && opaque(L.bg) && opaque(D.bg) && L.bg !== D.bg && L.edge !== L.bg && D.edge !== D.bg && L.page && D.page, got: { L, D } };
    });
  }
};
