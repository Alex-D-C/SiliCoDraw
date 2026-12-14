// A box's own text and the things placed in it are one flow (item 71), and a box's header is typed in place (item 72): a click-through check for the
// checks' runner (shot.js), on a fresh, empty figures folder:
//   rm -rf <scratch>/flow; NOTAB=1 W=1366 H=768 PORT=8945 node shot.js flow tests/tabs/posters/check-flow.js
// It writes its own made-up files (a data set with an analysis; flow-overlap-poster.json beside this file, made by make-flow-fixture.js with the editor
// of before, copied in) and proves, with the mouse, the keys and the browser's drag events (README.md beside it lists each step): no thing placed in a
// box lies over the box's text or header, for one, two and four things, in the Take-home message box (its text centered), a text section, References
// and Contact; the box is as tall as its flow; typing more text moves the things down and one Ctrl+Z restores it; manual layout, a reload and a file
// saved by the editor of before; the next-door cases (a box with a header only, the box waiting for a figure, a duplicated box, a QR code pinned
// under a plot); the Poster check names a placed plot whose text prints small; the header typed in place. The result: {pass, passed, of, steps}.
// Tolerance: 1 px of the page (the page is 2400 px wide for A0) for "lies over", 2 px for "as tall as its flow".
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('flow-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8');
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async f => { await page.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1`, { waitUntil: 'load' }); await ready(f); await wait(900); };
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  const settled = () => until(() => { const d = [...document.querySelectorAll('#things .pth-k')]; return d.length && d.every(x => !/Reading…/.test(x.textContent)); }, null, 30000);
  const histN = () => ev(() => hist.length);
  const snap = () => ev(() => JSON.stringify({ poster: fig.get().poster, objects: fig.get().objects }));
  const stageFocus = () => ev(() => document.querySelector('#stage').focus());
  const undo = async () => { await stageFocus(); await page.keyboard.press('Control+z'); await wait(700); };
  const secEl = role => ev(r => { const x = posterOf(scene).sections.find(s => s.role === r); return x && x.el; }, role);
  const toClient = (X, Y) => ev(([X, Y]) => { const m = svg.getScreenCTM(); return { x: m.a * X + m.c * Y + m.e, y: m.b * X + m.d * Y + m.f }; }, [X, Y]);
  async function dropOn(sel, X, Y) {
    const c = await toClient(X, Y);
    return ev(([sel, x, y]) => {
      const it = document.querySelector(sel), st = document.querySelector('#stage'), dt = new DataTransfer(), o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: x, clientY: y };
      const r = it.getBoundingClientRect(); it.dispatchEvent(new DragEvent('dragstart', Object.assign({}, o, { clientX: r.left + 10, clientY: r.top + 10 })));
      const tgt = document.elementFromPoint(x, y) || st; tgt.dispatchEvent(new DragEvent('dragenter', o)); const over = new DragEvent('dragover', o); tgt.dispatchEvent(over);
      const dropped = over.defaultPrevented && tgt.dispatchEvent(new DragEvent('drop', o)) === false; it.dispatchEvent(new DragEvent('dragend', o));
      return { over: over.defaultPrevented, dropped };
    }, [sel, c.x, c.y]);
  }
  // a plot of My things dropped into the box of a section (role), low in the box, where its text was drawn when centered
  const dropInto = async role => { const n = await ev(() => scene.objects.length), b = await ev(r => { const x = posterOf(scene).sections.find(s => s.role === r), o = get(x.el), top = o.y - (+o.h || 0) / 2, H = boxH(o); return { x: o.x, y: top + H * .8 }; }, role);
    const d = await dropOn('#things .pth-it[data-kind="plots"]', b.x, b.y); await until(n => scene.objects.length > n, n, 15000); await wait(1300); return d; };
  // every main section holding things: the box, its text and header as DRAWN (page units), each thing's bounds (bbox), what overlaps what, the flow's end;
  // measured with the page drawn at the scale the layout measures at (pstAt1): at the view's zoom the browser lays text out at its size on the screen, a few px off
  const geo = () => ev(() => pstAt1(() => {
    const p = posterOf(scene), M = svg.getScreenCTM().inverse(), R = el => { const r = el.getBoundingClientRect(); if (!(r.width > 0)) return null; const a = new DOMPoint(r.left, r.top).matrixTransform(M), b = new DOMPoint(r.right, r.bottom).matrixTransform(M); return { x: a.x, y: a.y, r: b.x, b: b.y }; };
    const hit = (A, B) => A && B && A.x < B.r - 1 && A.r > B.x + 1 && A.y < B.b - 1 && A.b > B.y + 1, D = (() => { try { return pstSolve({ dry: true }) } catch (e) { return null } })(), H0 = new Map();
    if (D) for (const L of D.cols) for (const s of L) H0.set(s.id, s.H0);
    return p.sections.filter(x => (!x.zone || x.zone === 'main') && get(x.el) && (x.items || []).some(i => get(i.el))).map(x => {
      const o = get(x.el), g = document.querySelector(`#content > g[data-id="${x.el}"]`), T = g && g.querySelector('text.boxtxt') ? R(g.querySelector('text.boxtxt')) : null, Hd = g && g.querySelector('text.boxttl') ? R(g.querySelector('text.boxttl')) : null;
      const top = o.y - (+o.h || 0) / 2, L = boxLay(o), its = (x.items || []).filter(i => get(i.el)).map(i => { const b = bbox(i.el); return { el: i.el, pin: i.pin || '', r: b ? { x: b.x, y: b.y, r: b.x + b.w, b: b.y + b.h } : null }; });
      const flow = its.filter(i => !i.pin && i.r), pins = its.filter(i => i.pin && i.r);
      const over = []; for (const i of its) { if (hit(i.r, T)) over.push(i.el + ' over the text'); if (hit(i.r, Hd)) over.push(i.el + ' over the header'); }
      for (const q of pins) for (const i of flow) if (hit(q.r, i.r)) over.push(q.el + ' (pinned) over ' + i.el);
      const end = Math.max(T ? T.b : top + L.th, ...flow.map(i => i.r.b)), want = end - top + L.pad;
      return { id: x.id, role: x.role, el: x.el, valign: o.valign, top, h: +o.h, H0: H0.get(x.id), want: Math.round(want * 10) / 10, text: T, n: its.length, flow: flow.length, over, firstY: flow.length ? Math.min(...flow.map(i => i.r.y)) : null }; }); }));
  const clean = G => G.every(s => !s.over.length);
  const tall = (G, ids) => ids.every(id => { const s = G.find(x => x.id === id); return !!s && s.H0 != null && Math.abs(s.H0 - s.want) <= 2; });   // (H0: the box's height before the column's last box is stretched to the bottom)
  const brief = G => G.map(s => ({ id: s.id, n: s.n, over: s.over, H0: s.H0, want: s.want, h: s.h, textY: s.text && Math.round(s.text.y), firstY: s.firstY && Math.round(s.firstY) }));
  // zoom in on a box and bring its top into view (for the double-clicks)
  const show = async el => { await ev(el => { setZoom(.5); const o = get(el), m = svg.getScreenCTM(), st = document.querySelector('#stage'), r = st.getBoundingClientRect(); st.scrollLeft += (m.a * (o.x - o.w / 2) + m.e) - r.left - 60; st.scrollTop += (m.d * (o.y - (+o.h || 0) / 2) + m.f) - r.top - 80; }, el); await wait(600); };
  const headPt = async (el, frac) => { const p = await ev(([el, f]) => { const o = get(el), L = boxLay(o), g = document.querySelector(`#content > g[data-id="${el}"] text.boxttl`), b = g.getBBox(); return { X: o.x + b.x + b.width * f, Y: o.y - (+o.h || 0) / 2 + L.th / 2 }; }, [el, frac]); return toClient(p.X, p.Y); };
  const bodyPt = async el => { const p = await ev(el => { const o = get(el), g = document.querySelector(`#content > g[data-id="${el}"] text.boxtxt`), b = g.getBBox(); return { X: o.x + b.x + b.width / 2, Y: o.y + b.y + Math.min(b.height / 2, 20) }; }, el); return toClient(p.X, p.Y); };
  const field = () => ev(() => { const t = document.querySelector('textarea.inline-edit'); return t ? { part: t.dataset.part || '', value: t.value, a: t.selectionStart, b: t.selectionEnd, focus: document.activeElement === t, aff: !!document.querySelector('#pstAff') && !document.querySelector('#pstAff').hidden } : null; });
  const away = async () => { const st = await ev(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return { x: r.right - 30, y: r.bottom - 30 }; }); await page.mouse.click(st.x, st.y); await wait(700); };
  page.setDefaultTimeout(15000);
  const DS = 'flow-made-up.csv', POSTER = 'flow-poster.json';
  const CSV = 'group,value\ncontrol,18.2\ncontrol,19.5\ncontrol,17.9\ncontrol,20.1\ncontrol,18.8\ndrug-x,22.4\ndrug-x,23.1\ndrug-x,21.7\ndrug-x,24\ndrug-x,23.6\n';

  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('flow-error-end').catch(() => {}); }
  S.push({ name: 'no uncaught error in the page', pass: !perr.length, got: perr.slice(0, 4) });
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    await page.setViewportSize({ width: 1366, height: 768 });
    fs.writeFileSync(path.join(DATA, 'data', DS), CSV);
    await go('zz-flow.json');
    await ev(d => sessionStorage.setItem('fig.tab.workspace.want', d), DS); await openTab('workspace');
    await page.waitForSelector(`.dw[data-set="${DS}"]`); await wait(1200);
    await ev(() => fig.home(false)); await wait(400);
    await openTab('posters'); await page.click('.sdt[data-tab="posters"] [data-wall-empty] [data-wall-newb="0"]');
    await page.waitForSelector('[data-pw="size"]'); await page.fill('[data-pw="title"]', 'A made-up poster with things in its boxes'); await page.fill('[data-pw="name"]', 'flow-poster');
    await Promise.all([page.waitForURL(u => String(u).includes('file=' + POSTER), { timeout: 30000 }), page.click('[data-pw="create"]')]);
    await ready(POSTER); await until(() => document.documentElement.classList.contains('pst-things'), null, 15000); await settled(); await ev(() => fig.select([])); await wait(900);
    const take = await secEl('take-home');
    // ---------- 1. things placed in a box: one flow ----------
    await step('one plot dropped into the Take-home message box (its sentence centered): the plot lies below the sentence, not over it, and the box is as tall as its flow (header, text, plot, padding)', async () => {
      const h0 = await histN(), d = await dropInto('take-home'), G = await geo(), s = G.find(x => x.id === 'take-home'), h1 = await histN();
      return { pass: d.dropped && !!s && s.n === 1 && clean(G) && s.firstY >= s.text.b - 1 && tall(G, ['take-home']) && h1 === h0 + 1, got: { d, G: brief(G), h0, h1 } };
    });
    await step('a second plot dropped there, low in the box: the sentence first, then the plots in their order, nothing over the text; the box is as tall as its flow', async () => {
      await dropInto('take-home'); const G = await geo(), s = G.find(x => x.id === 'take-home');
      await t.shot('flow-take-two');
      return { pass: s.n === 2 && clean(G) && tall(G, ['take-home']), got: brief(G) };
    });
    await step('four plots in the box: still nothing over the text, the box as tall as its flow; two Ctrl+Z take the last two out', async () => {
      await dropInto('take-home'); await dropInto('take-home'); const G = await geo(), s = G.find(x => x.id === 'take-home');
      await undo(); await undo(); const n = (await geo()).find(x => x.id === 'take-home').n;
      return { pass: s.n === 4 && clean(G) && tall(G, ['take-home']) && n === 2, got: { G: brief(G), back: n } };
    });
    await step('a plot dropped into a text section (Introduction), into References and into Contact: below each box\'s text; the QR code of Contact stays clear of the plot', async () => {
      await dropInto('intro'); await dropInto('refs'); await dropInto('contact'); const G = await geo();
      const ok = ['intro', 'refs', 'contact'].every(r => G.some(s => s.role === r));
      return { pass: ok && clean(G) && tall(G, ['intro', 'refs']), got: brief(G) };
    });
    await step('a plot placed with a click in My things (into the section with the most room): below that box\'s text', async () => {
      const n = await ev(() => scene.objects.length); await page.click('#things .pth-it[data-kind="plots"]'); await until(n => scene.objects.length > n, n, 15000); await wait(1300);
      const G = await geo(); return { pass: clean(G), got: brief(G) };
    });
    await step('Contact laid out with ragged column bottoms (fill none, so the box is no taller than its flow): the QR code pinned to its bottom corner sits below the plot, not over it', async () => {
      await ev(() => { posterOf(scene).smart.fill = 'none'; commit(); render(); }); await wait(900); const G = await geo(), c = G.find(s => s.role === 'contact');
      await undo(); return { pass: !!c && c.n >= 2 && !c.over.length, got: brief(G).filter(s => s.id === 'contact') };
    });
    // ---------- 2. typing ----------
    await step('more text typed into the Take-home message box in place: while typing, its plots move down with the text, nothing lies over it; a click away ends it as ONE undo step', async () => {
      await show(take); const a = await geo(), y0 = a.find(s => s.id === 'take-home').firstY, before = await snap(), h0 = await histN();
      const p = await bodyPt(take); await page.mouse.dblclick(p.x, p.y); await wait(500); const f = await field();
      await page.keyboard.press('End'); await ev(() => { const t = document.querySelector('textarea.inline-edit'); t.setSelectionRange(t.value.length, t.value.length); });
      await page.keyboard.type(' More words, typed in place, so the sentence runs over several more lines of the box and pushes what is below it further down the column.', { delay: 2 });
      await wait(500); const live = await geo(), s = live.find(x => x.id === 'take-home');
      await away(); const h1 = await histN(), done = await geo();
      return { pass: !!f && f.part !== 'title' && s.firstY > y0 + 20 && clean(live) && clean(done) && h1 === h0 + 1 && before !== await snap(), got: { f, y0, live: s.firstY, h0, h1, over: s.over } };
    });
    await step('one Ctrl+Z gives back the text and every position of before the typing', async () => {
      const after = await snap(); await undo(); const back = JSON.parse(await snap()), o = back.objects.find(q => q.id === take);
      return { pass: !/More words, typed in place/.test(o.text) && after !== JSON.stringify(back) && clean(await geo()), got: { text: o.text } };
    });
    await step('typing in place in a box with the page zoomed in (2×) and scrolled down to it: the text stays open and the typing is one undo step (a box\'s own text is laid out without pstAt1; the next step covers the stage\'s scroll hush)', async () => {
      const pre = await ev(id => { setZoom(2); const o = get(id), m = svg.getScreenCTM(), st = document.querySelector('#stage'), r = st.getBoundingClientRect(); st.scrollLeft += (m.a * (o.x - o.w / 2) + m.e) - r.left - 60; st.scrollTop += (m.d * (o.y - (+o.h || 0) / 2) + m.f) - r.top - 80;
        return { l: st.scrollLeft, t: st.scrollTop, z: zoom }; }, take); await wait(600);
      const h0 = await histN(), p = await bodyPt(take); await page.mouse.dblclick(p.x, p.y); await wait(500); const f = await field();
      await ev(() => { const t = document.querySelector('textarea.inline-edit'); if (t) t.setSelectionRange(t.value.length, t.value.length); });
      await page.keyboard.type(' Zoomed words.', { delay: 30 }); await wait(400);
      const open = await ev(() => !!document.querySelector('textarea.inline-edit')), at = await ev(() => { const st = document.querySelector('#stage'); return [st.scrollLeft, st.scrollTop]; });
      await away(); const h1 = await histN(); if (h1 > h0) await undo(); await ev(() => setZoom(.5)); await wait(400);
      return { pass: !!f && open && h1 === h0 + 1, got: { pre, f, open, at, h0, h1 } };
    });
    await step('typing in place in a text ITEM placed in the lowest section, with the page zoomed in (2×) and scrolled down to it, past the range the stage has while the layout measures the page at 1× (pstAt1): the layout measures the typed item at each key, the stage\'s scroll is clamped and put back, and the text stays open (the stage\'s scroll hush), the typed words land in the item, and the typing is one undo step', async () => {
      await ev(() => setZoom(.5)); await wait(300);
      // a text element dropped low in the main section that lies lowest on the page: the smart layout adopts it as an item of that section
      const add = await ev(() => { const S = posterOf(scene).sections.filter(x => (!x.zone || x.zone === 'main') && get(x.el)), bot = x => { const o = get(x.el); return o.y + boxH(o) / 2; }, x = S.sort((a, b) => bot(b) - bot(a))[0], o = get(x.el);
        const t = addObjAt('text', { text: 'An item of the lowest box.' }, o.x, o.y - boxH(o) / 2 + boxH(o) * .85); return { sec: x.id, id: t.id }; }); await wait(1300);
      const inSec = await ev(a => (posterOf(scene).sections.find(x => x.id === a.sec).items || []).some(i => i.el === a.id), add);
      // count pstAt1's calls and whether the stage's scroll was clamped inside one (the path the hush is for)
      await ev(() => { window.__hush = { calls: 0, clamped: 0 }; const f0 = window.__pstAt1 = pstAt1; window.pstAt1 = fn => { window.__hush.calls++; const sg = document.querySelector('#stage'), l = sg.scrollLeft, tp = sg.scrollTop;
        return f0(M => { if (sg.scrollLeft !== l || sg.scrollTop !== tp) window.__hush.clamped++; return fn(M); }); }; });
      await ev(() => setZoom(2)); await wait(600);
      const pre = await ev(id => { const b = bbox(id), m = svg.getScreenCTM(), st = document.querySelector('#stage'), r = st.getBoundingClientRect(); st.scrollLeft += (m.a * b.x + m.e) - r.left - 120; st.scrollTop += (m.d * (b.y + b.h / 2) + m.f) - r.top - r.height / 2;
        return { l: Math.round(st.scrollLeft), t: Math.round(st.scrollTop), z: zoom }; }, add.id); await wait(700);
      const h0 = await histN(), c = await ev(id => { const b = bbox(id); return { X: b.x + b.w / 2, Y: b.y + b.h / 2 }; }, add.id), q = await toClient(c.X, c.Y);
      const hitAt = await ev(([x, y, id]) => { const e = document.elementFromPoint(x, y), g = e && e.closest && e.closest('#content > g[data-id]'), r = document.querySelector('#stage').getBoundingClientRect(); return { tag: e && e.tagName, id: g && g.dataset.id, want: id, x: Math.round(x), y: Math.round(y), stage: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] }; }, [q.x, q.y, add.id]);
      await page.mouse.dblclick(q.x, q.y); await wait(500); const f = await field();
      await ev(() => { const t = document.querySelector('textarea.inline-edit'); if (t) t.setSelectionRange(t.value.length, t.value.length); window.__hush.calls = 0; window.__hush.clamped = 0; });
      await page.keyboard.type(' Typed at 2x.', { delay: 40 }); await wait(500);
      const open = await ev(() => !!document.querySelector('textarea.inline-edit')), live = await ev(id => get(id).text, add.id), H = await ev(() => ({ ...window.__hush }));
      await ev(() => { window.pstAt1 = window.__pstAt1; delete window.__pstAt1; });
      await away(); const h1 = await histN(), txt = await ev(id => get(id) && get(id).text, add.id);
      // put the poster back as it was: the typing undone, the item taken out
      if (h1 > h0) await undo(); await ev(a => { const p = posterOf(scene); for (const x of p.sections) if (x.items) x.items = x.items.filter(i => i.el !== a.id); scene.objects = scene.objects.filter(o => o.id !== a.id); sel = new Set(); commit(); render(); }, add); await ev(() => setZoom(.5)); await wait(900);
      const gone = await ev(id => !get(id), add.id);
      return { pass: inSec && !!f && f.part === '' && H.calls > 0 && H.clamped > 0 && open && /Typed at 2x\.$/.test(live) && /Typed at 2x\.$/.test(txt || '') && h1 === h0 + 1 && gone && clean(await geo()), got: { add, inSec, pre, hitAt, f, H, open, live, txt, h0, h1, gone } };
    });
    await step('a short text instead (the whole sentence replaced): the plots move up below it, nothing over it', async () => {
      const a = (await geo()).find(s => s.id === 'take-home').firstY;
      await ev(id => { get(id).text = 'Short.'; commit(); render(); }, take); await wait(800); const G = await geo(), s = G.find(x => x.id === 'take-home');
      await undo(); return { pass: clean(G) && s.firstY < a, got: { before: a, now: s.firstY } };
    });
    // ---------- 3. manual, smart, reload ----------
    await step('switched to Manual: nothing moves and nothing lies over a box\'s text; Ctrl+Z back to Smart: the same', async () => {
      const b = await ev(() => JSON.stringify(scene.objects.map(o => [o.id, o.x, o.y]))); await ev(() => pstManual()); await wait(800);
      const a = await ev(() => JSON.stringify(scene.objects.map(o => [o.id, o.x, o.y]))), G = await geo(); await undo(); const G2 = await geo(), on = await ev(() => posterOf(scene).smart.on);
      return { pass: a === b && clean(G) && clean(G2) && on === true, got: { same: a === b, G: brief(G).filter(s => s.over.length), G2: brief(G2).filter(s => s.over.length) } };
    });
    await step('after a reload: nothing lies over a box\'s text, and opening wrote nothing', async () => {
      await wait(2500); const f0 = RT(POSTER); await page.reload({ waitUntil: 'load' }); await ready(POSTER); await wait(2500);
      const G = await geo(), f1 = RT(POSTER); return { pass: clean(G) && G.length >= 4 && f0 === f1, got: { G: brief(G), same: f0 === f1 } };
    });
    // ---------- 4. a file saved by the editor of before ----------
    const FIX = fs.readFileSync(path.join(__dirname, 'flow-overlap-poster.json'), 'utf8');
    await step('a smart poster saved by the editor of before, with its Take-home sentence drawn over a plot (flow-overlap-poster.json): it opens with nothing over the text, no repair row, and opening writes nothing', async () => {
      fs.writeFileSync(path.join(DATA, 'flow-old.json'), FIX); await go('flow-old.json'); await wait(1500);
      const G = await geo(), R = await ev(f => { const r = readFig(f, 'strict'); return { rows: r.report.rows.filter(x => x.field === 'poster').length, check: fig.check().filter(x => /poster/i.test(x.msg)).map(x => x.msg) }; }, FIX);
      const same = RT('flow-old.json') === FIX; await t.shot('flow-old');
      return { pass: clean(G) && G.some(s => s.role === 'take-home' && s.n === 2) && R.rows === 0 && !R.check.length && same, got: { G: brief(G), R, same } };
    });
    await step('the same file in manual layout: every element stays where the file has it, and nothing lies over a box\'s text', async () => {
      const F = JSON.parse(FIX); F.poster.smart.on = false; const txt = JSON.stringify(F); fs.writeFileSync(path.join(DATA, 'flow-manual.json'), txt); await go('flow-manual.json'); await wait(1200);
      const pos = await ev(() => JSON.stringify(scene.objects.map(o => [o.id, o.x, o.y, o.w, o.h]))), want = JSON.stringify(F.objects.map(o => [o.id, o.x, o.y, o.w, o.h])), G = await geo();
      return { pass: pos === want && clean(G) && RT('flow-manual.json') === txt, got: { same: pos === want, G: brief(G) } };
    });
    // ---------- 5. next door ----------
    await go(POSTER); await settled().catch(() => {}); await wait(600);
    await step('a duplicated Take-home message box (Ctrl+D on it): the copy holds the text and the plots, nothing over its text', async () => {
      const n0 = (await geo()).length; await ev(id => { fig.select([id]); document.querySelector('#stage').focus(); }, take); await wait(300); await page.keyboard.press('Control+d'); await wait(1500);
      const G = await geo(); await undo(); return { pass: G.length === n0 + 1 && clean(G), got: brief(G) };
    });
    await step('a box for a figure (a header only), with a sentence typed into it while it waits: the waiting frame starts below the sentence; the plot placed into it lies below the header and the sentence', async () => {
      const id = await ev(() => { const p = posterOf(scene); const x = pstAdd('figure', 1); return x && x.id; });   // (second in the order: on the page, wherever the columns end) await wait(900);
      const el = await ev(id => (pstSecById(posterOf(scene), id) || {}).el, id); await ev(el => { get(el).text = 'A sentence typed into the box while it waits for its figure.'; commit(); render(); }, el); await wait(800);
      const fr0 = await ev(el => { const f = document.querySelector('#pstAff .pst-fill'); return f ? [f.getBoundingClientRect().top, f.style.cssText, PST_AFF.key.slice(-80), lastSaved.length] : null; }, el);
      await ev(() => { PST_AFF.key = ''; pstAffDraw(); }); await wait(200);
      const fr = await ev(el => { const f = document.querySelector('#pstAff .pst-fill'), g = document.querySelector(`#content > g[data-id="${el}"] text.boxtxt`); return f && g ? { frame: f.getBoundingClientRect().top, text: g.getBoundingClientRect().bottom, lines: boxLay(get(el)).lines.length, css: f.style.cssText, o: [get(el).y, get(el).h, get(el).valign, boxH(get(el))], z: svg.getScreenCTM().d, tb: g.getBoundingClientRect().top, sec: (pstCols(posterOf(scene)).cols.flatMap(c => c.secs).find(s => s.o === get(el)) || {}).T } : null; }, el);
      const n = await ev(() => scene.objects.length); await page.click('#things .pth-it[data-kind="plots"]'); await until(n => scene.objects.length > n, n, 15000); await wait(1300);
      const G = await geo(), s = G.find(x => x.el === el); await undo(); await undo(); await undo();
      return { pass: !!fr && fr.frame >= fr.text - 1 && !!s && s.n === 1 && !s.over.length, got: { fr0, fr, s: s && brief([s]) } };
    });
    await step('the Poster check names a placed plot whose text prints under 24 pt, with the box it is in', async () => {
      // (a new plot starts with text readable at print size since round 10, so one placed plot is given small text here, the sizes plots had before: the check must still name it)
      const pid = await ev(id => posterOf(scene).sections.find(x => x.el === id).items[0].el, take), h0 = await histN();
      const R0 = await ev(id => fig.posterCheck().filter(r => r.kind === 'text' && r.id === id).length, pid);
      await ev(id => { const o = get(id); o.tickSize = 10; o.labelSize = 12; commit(); render(); }, pid); await wait(500);
      const R = await ev(() => fig.posterCheck().filter(r => r.kind === 'text' && r.id && get(r.id) && get(r.id).type === 'dplot'));
      if (await histN() > h0) await undo(); const R1 = await ev(id => fig.posterCheck().filter(r => r.kind === 'text' && r.id === id).length, pid);
      return { pass: R0 === 0 && R.some(r => r.id === pid) && R.every(r => /^Plot text prints at [\d.]+ pt, under 24 pt, in “.+”/.test(r.msg) && r.name) && R1 === 0, got: { R0, R: R.slice(0, 3), R1 } };
    });
    // ---------- 6. the header typed in place (item 72) ----------
    await show(take);
    await step('a double-click on the Take-home message header types its title in place: the field holds the title in the header\'s colors, the caret where it was clicked (near its end), the "+", grip and "x" are gone while typing', async () => {
      await ev(() => fig.select([])); await wait(300); const p = await headPt(take, .98); await page.mouse.dblclick(p.x, p.y); await wait(500); const f = await field();
      const pg = await ev(() => { const t = document.querySelector('textarea.inline-edit'); return t ? getComputedStyle(t).backgroundColor : ''; });
      return { pass: !!f && f.part === 'title' && f.value === 'Take-home message' && f.focus && f.a === f.b && f.a >= f.value.length - 2 && !f.aff && /rgb/.test(pg), got: { f, pg } };
    });
    await step('typing changes the title as it goes (the side panel\'s header field follows); Enter ends it as ONE undo step', async () => {
      const h0 = await histN(); await page.keyboard.type(' today', { delay: 5 }); await wait(300);
      const live = await ev(id => ({ t: get(id).title, panel: (document.querySelector('#props input[data-k="title"]') || {}).value }), take);
      await page.keyboard.press('Enter'); await wait(700); const h1 = await histN(), f = await field(), t = await ev(id => get(id).title, take);
      return { pass: live.t === 'Take-home message today' && live.panel === live.t && !f && t === 'Take-home message today' && h1 === h0 + 1, got: { live, t, h0, h1, f } };
    });
    await step('one Ctrl+Z gives the title back', async () => { await undo(); const t = await ev(id => get(id).title, take); return { pass: t === 'Take-home message', got: t }; });
    await step('F2 on the selected box types its title with the whole title selected; Esc leaves it as it was, with no undo step', async () => {
      const z0 = await snap(); await ev(id => { const o = get(id); o.title += ' '; commit(); o.title = o.title.trim(); commit(); render(); }, take); await wait(500); const z1 = await snap();   // (a poster as opened is laid out again, by a few px, at its first change: that step is not the Esc's)
      await ev(id => { fig.select([id]); document.querySelector('#stage').focus(); }, take); await wait(300); const h0 = await histN(), s0 = await snap();
      await page.keyboard.press('F2'); await wait(400); const f = await field(); await page.keyboard.type('Thrown away'); await page.keyboard.press('Escape'); await wait(600);
      const t = await ev(id => get(id).title, take), h1 = await histN(), s1 = await snap(), A = JSON.parse(s0).objects, B = JSON.parse(s1).objects, diff = B.filter((o, i) => JSON.stringify(o) !== JSON.stringify(A[i])).map(o => o.id).slice(0, 6);
      return { pass: !!f && f.part === 'title' && f.a === 0 && f.b === f.value.length && t === 'Take-home message' && h1 === h0 && s0 === s1, got: { f, t, h0, h1, diff, settled: z0 === z1 ? 'nothing laid out again' : JSON.parse(z0).objects.filter((o, i) => JSON.stringify(o) !== JSON.stringify(JSON.parse(z1).objects[i])).slice(0, 2).map(o => [o.id, o.x, o.y, JSON.parse(z1).objects.find(q => q.id === o.id).x, JSON.parse(z1).objects.find(q => q.id === o.id).y]) } };
    });
    await step('a click away ends the title\'s typing and keeps what was typed (one undo step); Enter on the selected box still types its text', async () => {
      // (show: selecting the box in the step before scrolls its middle into view; a box holding four plots is taller than the view, so its header lay above it)
      await show(take); const p = await headPt(take, .02); await page.mouse.dblclick(p.x, p.y); await wait(400); const f = await field(); const h0 = await histN();
      await page.keyboard.press('Home'); await page.keyboard.type('My '); await away(); const t = await ev(id => get(id).title, take), h1 = await histN();
      await undo(); await ev(id => { fig.select([id]); document.querySelector('#stage').focus(); }, take); await wait(300); await page.keyboard.press('Enter'); await wait(400); const g = await field(); await page.keyboard.press('Escape'); await wait(400);
      return { pass: !!f && f.part === 'title' && f.a <= 1 && t === 'My Take-home message' && h1 === h0 + 1 && !!g && g.part === '' && /One sentence|main result/.test(g.value), got: { f, t, h0, h1, g } };
    });
    await step('a double-click on the box\'s text (not the header) types the text in place, as before', async () => {
      const p = await bodyPt(take); await page.mouse.dblclick(p.x, p.y); await wait(400); const f = await field(); await page.keyboard.press('Escape'); await wait(400);
      return { pass: !!f && f.part === '' && /main result/.test(f.value), got: f };
    });
    await step('a double-click on a plot placed in the box does what it did before (no in-place field over the box; the plot is selected)', async () => {
      const pid = await ev(id => posterOf(scene).sections.find(x => x.el === id).items[0].el, take);
      const c = await ev(id => { const b = bbox(id); return { X: b.x + b.w / 2, Y: b.y + b.h / 2 }; }, pid), q = await toClient(c.X, c.Y); await page.mouse.dblclick(q.x, q.y); await wait(600);
      const f = await field(), s = await ev(() => [...sel]); await page.keyboard.press('Escape').catch(() => {}); await wait(300);
      return { pass: !f && s.length === 1 && s[0] === pid, got: { f, s, pid } };
    });
    await step('the poster\'s main title is a text element: a double-click types it in place (as before)', async () => {
      const id = await ev(() => (scene.objects.find(o => o.type === 'text' && o.name === 'title') || {}).id); await stageFocus(); await page.keyboard.press('Shift+Digit1'); await wait(700);
      const c = await ev(id => { const b = bbox(id); return { X: b.x + b.w / 2, Y: b.y + b.h / 2 }; }, id), q = await toClient(c.X, c.Y); await page.mouse.dblclick(q.x, q.y); await wait(500);
      const f = await field(); await page.keyboard.press('Escape'); await wait(400); return { pass: !!f && /made-up poster/i.test(f.value), got: f };
    });
  }
};
