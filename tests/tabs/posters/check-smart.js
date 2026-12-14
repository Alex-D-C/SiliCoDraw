// The smart layout of posters (item 56, first slice): a click-through check for the checks' runner (shot.js), on a fresh, empty figures folder:
//   rm -rf <scratch>/smart; NOTAB=1 W=1366 H=768 PORT=8941 node shot.js smart tests/tabs/posters/check-smart.js
// What it does, as a person would (README.md beside it lists each step): New poster (A0, the template) is in smart layout; a long paragraph typed into
// a section grows it and pushes the sections below, the columns stay while typing and are balanced again when the typing ends, text sizes unchanged;
// the Sections list reorders by drag and by keyboard, the list's order is the page's order read from upper left to lower right, one Ctrl+Z restores it;
// a plot placed in a section takes the column's width and keeps its shape; content that cannot fit gives the overflow row in mm and its action works;
// manual -> smart -> manual on the A0 template keeps every element (count and ids) and nothing moves when going back to manual; a crafted poster.smart is
// cleaned and the poster opens; a newer file's unknown poster parts hold the file instead of being dropped, and the parts of this version survive a save;
// the balanced fill equals a brute-force reference; the reflow time on a made-up A0 with 20 sections and 6 data plots; a named version never reflows;
// an existing poster stays manual. Every file and value is made up. The result: {pass, passed, of, steps}; screenshots smart-*.png.
const fs = require('fs'), path = require('path'), REF = require('./fill-reference.js');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('smart-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const W = (p, d) => fs.writeFileSync(path.join(DATA, p), typeof d === 'string' ? d : JSON.stringify(d, null, 1));
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8');
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async f => { await page.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1`, { waitUntil: 'load' }); await ready(f); await wait(600); };
  const P = '.sdt[data-tab="posters"]';
  const pageOnly = async () => { await ev(() => { fig.select([]); }); await page.waitForSelector('#posterSec'); await wait(200); };
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  // the page's state of the smart layout: the main sections in the list's order, where each box is, the page's reading order (columns left to right, each top to bottom)
  const lay = () => ev(() => { const p = fig.get().poster, G = pstGeo(scene), main = p.sections.filter(x => (!x.zone || x.zone === 'main') && x.el && get(x.el));
    const at = main.map(x => { const o = get(x.el); return { id: x.id, el: x.el, col: Math.round((o.x - o.w / 2 - G.mar) / (G.cw + G.gap)), top: o.y - o.h / 2, h: o.h, x: o.x }; });
    const read = at.slice().sort((a, b) => a.col - b.col || a.top - b.top).map(a => a.id);
    return { order: main.map(x => x.id), read, at, cols: main.map(x => x.col), list: [...document.querySelectorAll('#pstSecs .pst-sec')].map(r => r.dataset.pstSec), room: G.room, top: G.top, bottom: G.bottom, k: G.k }; });
  const posOf = () => ev(() => JSON.stringify(fig.get().objects.map(o => [o.id, o.x, o.y, o.x1, o.y1, o.w, o.h, o.boxW])) + JSON.stringify(fig.get().poster));
  const stage = async () => { await page.locator('#stage').focus(); };
  const undo = async () => { await stage(); await page.keyboard.press('Control+z'); await wait(500); };
  page.setDefaultTimeout(12000);
  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('smart-error-end').catch(() => {}); }
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    await page.setViewportSize({ width: 1366, height: 768 });
    await go('zz-smart.json');
    // ---------- 1. New poster is in smart layout ----------
    await step('New poster (A0 portrait, the template, smart layout as offered): the file opens laid out, its sections hold their plots, icons and QR code, the Poster panel says Smart and lists the 8 sections', async () => {
      await openTab('posters'); await page.click(P + ' [data-wall-empty] [data-wall-newb="0"]'); await page.waitForSelector('[data-pw="size"]');
      const lay0 = await ev(() => { const c = document.querySelector('[data-pw="layout"] input:checked'); return c && c.value; });
      await page.fill('[data-pw="title"]', 'A made-up poster in smart layout'); await page.fill('[data-pw="name"]', 'made-up-smart');
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-smart.json'), { timeout: 30000 }), page.click('[data-pw="create"]')]);
      await ready('made-up-smart.json'); await wait(1500); await pageOnly(); await wait(600);
      const g = await ev(() => { const p = fig.get().poster; return { on: p.smart && p.smart.on, n: p.sections.length, items: p.sections.reduce((a, x) => a + (x.items || []).length, 0), pins: p.sections.flatMap(x => (x.items || []).filter(i => i.pin).map(i => get(i.el).type)), pressed: (document.querySelector('#pstLayout [aria-pressed="true"]') || {}).textContent, rows: document.querySelectorAll('#pstSecs .pst-sec').length, head: p.smart.headMm }; });
      const disk = JSON.parse(RT('made-up-smart.json')).poster;
      await t.shot('smart-new-a0');
      return { pass: lay0 === 'smart' && g.on === true && g.n === 8 && g.items >= 9 && g.pins.join() === 'qr' && g.pressed === 'Smart' && g.rows === 8 && g.head > 100 && disk.smart.on && disk.sections.every(x => Array.isArray(x.items)), got: { lay0, g, diskItems: disk.sections.map(x => (x.items || []).length) } };
    });
    await step('the layout is balanced: no column is lower than the balanced breaks allow; a column\'s last box reaches the zone\'s bottom when that stretches it by at most 15 % of the column\'s height, else it is as tall as its content (fill: last); the sections keep their order down the columns', async () => {
      const L = await lay(), R = await ev(() => { const p = fig.get().poster, R = pstSolve({ dry: true }), G = R.G; return { changed: R.changed, over: R.over.length, room: G.room,
        cols: R.cols.map(c => c.length ? { end: c[c.length - 1].top + c[c.length - 1].H, H: c[c.length - 1].H, H0: c[c.length - 1].H0, extra: G.room - c.reduce((a, s) => a + s.H0, 0) - (c.length - 1) * G.gap } : null) }; });
      const fillOk = R.cols.every(c => c === null || (c.extra <= .15 * R.room ? Math.abs(c.end - L.bottom) < 1.5 : c.H === c.H0 && c.end < L.bottom - .15 * R.room + 1));
      return { pass: !R.changed && !R.over && fillOk && JSON.stringify(L.order) === JSON.stringify(L.read), got: { L, R } };
    });
    // ---------- 2. typing a long paragraph ----------
    await step('typing a long paragraph into Introduction: the box grows, the sections below it in its column move down by as much, no section changes column while typing; text sizes unchanged', async () => {
      const L0 = await lay(), el = L0.at.find(a => a.id === 'intro').el;
      const f0 = await ev(id => { const o = get(id), tx = document.querySelector(`#content [data-id="${id}"] text`); return { size: o.size, css: tx ? getComputedStyle(tx).fontSize : '' }; }, el);
      await ev(id => fig.select([id]), el); await wait(200);
      const b = await ev(id => { const r = svg.getBoundingClientRect(), o = get(id); return { x: r.left + o.x * zoom, y: r.top + (o.y - o.h / 4) * zoom }; }, el);
      await page.mouse.dblclick(b.x, b.y); await page.waitForSelector('textarea.inline-edit'); await page.keyboard.press('End');
      const para = ' Made-up words for a long paragraph that a visitor would read from two meters away, written only to see the box grow.';
      for (let i = 0; i < 14; i++) await page.keyboard.insertText(para);
      await page.keyboard.type(' The end.', { delay: 20 }); await wait(300);
      const L1 = await lay(), f1 = await ev(id => { const o = get(id), tx = document.querySelector(`#content [data-id="${id}"] text`); return { size: o.size, css: tx ? getComputedStyle(tx).fontSize : '' }; }, el);
      await t.shot('smart-typing');
      const a0 = L0.at.find(a => a.id === 'intro'), a1 = L1.at.find(a => a.id === 'intro'), grow = a1.h - a0.h;
      const below = L0.at.filter(a => a.col === a0.col && a.top > a0.top).map(a => ({ id: a.id, d: L1.at.find(b => b.id === a.id).top - a.top }));
      return { pass: grow > 300 && below.length > 0 && below.every(x => Math.abs(x.d - grow) < 2) && JSON.stringify(L1.cols) === JSON.stringify(L0.cols) && f0.size === f1.size && f0.css === f1.css && f1.css !== '', got: { grow, below, cols0: L0.cols, cols1: L1.cols, f0, f1 } };
    });
    await step('when the typing ends the columns are balanced again (the tallest column as low as the breaks allow, a section moved on to the next column); the text sizes are still the same', async () => {
      const L1 = await lay(); await page.keyboard.press('Control+Enter'); await wait(900); const L2 = await lay();
      const R = await ev(() => { const h = pstSolve({ dry: true }).cols.flat(); return pstSolve({ dry: true }).changed; });
      const moved = L2.cols.some((c, i) => c !== L1.cols[i]);
      await t.shot('smart-typed');
      return { pass: moved && !R && JSON.stringify(L2.order) === JSON.stringify(L2.read), got: { cols1: L1.cols, cols2: L2.cols, order: L2.order } };
    });
    await undo();   // (the long paragraph goes again)
    // ---------- 3. reordering ----------
    let before = '';
    await step('reorder by drag in the Sections list: References dragged to the top; the poster rearranges at once; the list\'s order is the page\'s order (upper left to lower right)', async () => {
      await pageOnly(); before = await posOf(); const L0 = await lay();
      await t.shot('smart-before-reorder');
      const src = page.locator('#pstSecs .pst-sec[data-pst-sec="refs"]'), dst = page.locator('#pstSecs .pst-sec').first();
      await src.scrollIntoViewIfNeeded(); const a = await src.boundingBox(), b = await dst.boundingBox();
      await page.mouse.move(a.x + 40, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + 40, a.y - 10, { steps: 4 }); await page.mouse.move(b.x + 40, b.y + 3, { steps: 8 }); await page.mouse.up(); await wait(900);
      const L1 = await lay();
      await t.shot('smart-after-reorder');
      return { pass: L1.order[0] === 'refs' && L0.order[0] !== 'refs' && JSON.stringify(L1.order) === JSON.stringify(L1.read) && JSON.stringify(L1.list) === JSON.stringify(L1.order), got: { before: L0.order, after: L1.order, read: L1.read, list: L1.list } };
    });
    await step('one Ctrl+Z restores the order and every position', async () => { await undo(); const now = await posOf(); return { pass: now === before, got: now === before }; });
    await step('reorder by keyboard: Alt+↓ twice on the focused Methods row moves it two places down, focus stays on it; the list\'s order is the page\'s order; one Ctrl+Z undoes the last move only', async () => {
      await pageOnly(); const L0 = await lay(), i0 = L0.order.indexOf('methods');
      await page.focus('#pstSecs .pst-sec[data-pst-sec="methods"]'); await page.keyboard.press('Alt+ArrowDown'); await wait(700);
      const mid = await posOf(); await page.keyboard.press('Alt+ArrowDown'); await wait(700);
      const L1 = await lay(), foc = await ev(() => document.activeElement && document.activeElement.dataset && document.activeElement.dataset.pstSec);
      await undo(); const back = await posOf();
      return { pass: L1.order.indexOf('methods') === i0 + 2 && foc === 'methods' && JSON.stringify(L1.order) === JSON.stringify(L1.read) && JSON.stringify(L1.list) === JSON.stringify(L1.order) && back === mid, got: { from: i0, order: L1.order, read: L1.read, foc, oneStep: back === mid } };
    });
    await undo();
    // ---------- 4. a plot placed in a section ----------
    await step('a plot placed in a section (Results) joins it: it takes the column\'s inner width and keeps its shape (w : h), its text keeps its size', async () => {
      const r = await ev(() => { const p = fig.get().poster, x = p.sections.find(s => s.id === 'results-2'), o = get(x.el);
        const id = fig.add('plot', { x: o.x, y: o.y, kind: 'bar', data: 'A: 2\nB: 3\nC: 5', w: 300, h: 200, labelSize: 26, name: 'made-up placed plot' });
        const q = get(id), x2 = fig.get().poster.sections.find(s => s.id === 'results-2'), pad = (o.pad == null ? 16 : o.pad), b = bbox(id), iw = o.w - 2 * pad;
        return { inSec: (x2.items || []).some(i => i.el === id), ratio: q.w / q.h, bw: b.w, iw, lab: q.labelSize, inside: b.x >= o.x - o.w / 2 && b.x + b.w <= o.x + o.w / 2 + .5 }; });
      return { pass: r.inSec && Math.abs(r.ratio - 1.5) < .01 && Math.abs(r.bw - r.iw) < 3 && r.lab === 26 && r.inside, got: r };
    });
    await undo();
    // ---------- 5. content that cannot fit ----------
    await step('content that cannot fit: words added to Results until its column is too tall; the Poster check has an overflow row with the amount in mm (as the layout measures it), the box runs past the bottom (nothing is cut), the text keeps its size', async () => {
      const g = await ev(() => { const x = fig.get().poster.sections.find(s => s.id === 'results'), o = get(x.el), base = o.text, words = ' Made-up words that make the Results text longer.', size = o.size;
        let n = 0; for (n = 1; n < 120; n++) { o.text = base + words.repeat(n); pstSolve(); if (pstSolve({ dry: true }).over.length) break; } commit(); render();
        const G = pstGeo(scene); return { n, size: o.size === size, bottom: o.y + o.h / 2, zone: G.bottom }; });
      await pageOnly(); await page.click('#pstAgain'); await wait(900);
      const row = await ev(() => { const r = document.querySelector('#pstList .pst-row[data-pst-kind="flow"]'); return r ? r.innerText : ''; }), R = await ev(() => pstSolve({ dry: true }).over.map(o => o.mm));
      const m = /Column (\d) is (\d+) mm too tall/.exec(row);
      await t.shot('smart-overflow');
      return { pass: !!m && R.includes(+m[2]) && /Nothing is cut and no text is made smaller/.test(row) && /Use 4 columns/.test(row) && /80 % wide/.test(row) && g.size && g.bottom > g.zone + 1, got: { row, R, g } };
    });
    await step('its action works: "Make plots and pictures in this column 80 % wide" makes the column\'s plots 80 % of its width in one step, keeping their shape, and the overflow is smaller (or gone); Ctrl+Z gives the widths back', async () => {
      const before = await ev(() => ({ tot: pstSolve({ dry: true }).over.reduce((a, o) => a + o.mm, 0), r: fig.get().objects.filter(o => o.type === 'plot').map(o => +(o.w / o.h).toFixed(3)) }));
      await page.locator('#pstList .pst-row[data-pst-kind="flow"] [data-pst-act]', { hasText: '80 % wide' }).first().click(); await wait(900);
      const g = await ev(() => { const x = fig.get().poster.sections.find(s => s.id === 'results'); return { ws: (x.items || []).filter(i => get(i.el) && get(i.el).type === 'plot').map(i => i.w), tot: pstSolve({ dry: true }).over.reduce((a, o) => a + o.mm, 0), r: fig.get().objects.filter(o => o.type === 'plot').map(o => +(o.w / o.h).toFixed(3)) }; });
      await undo(); const back = await ev(() => fig.get().poster.sections.find(s => s.id === 'results').items.filter(i => get(i.el) && get(i.el).type === 'plot').map(i => i.w));
      return { pass: g.ws.length === 2 && g.ws.every(w => w === .8) && g.tot < before.tot && JSON.stringify(g.r) === JSON.stringify(before.r) && back.every(w => w !== .8), got: { before, g, back } };
    });
    await undo();
    // ---------- 6. manual <-> smart on the A0 template ----------
    await step('the A0 template (New figure) made a poster with Poster tools… is in manual layout; Smart shows the preview (numbered sections, the order, what joins, what stays free) and changes nothing until Apply', async () => {
      await go('zz-template.json');
      await ev(() => { fig.set(tplRead(newTemplate('posterA0p'))); fig.select([]); }); await wait(700);
      await page.locator('#props button', { hasText: 'Poster tools…' }).click(); await wait(600); await pageOnly();
      const man = await ev(() => (document.querySelector('#pstLayout [aria-pressed="true"]') || {}).textContent);
      const p0 = await posOf(); await page.click('#pstLayout [data-pst-lay="smart"]'); await page.waitForSelector('#pstPvGo'); await wait(300);
      const pv = await ev(() => ({ order: [...document.querySelectorAll('#pstPvOrder li')].map(l => l.textContent), nums: document.querySelectorAll('#pstPv > span').length - 1, flow: document.querySelector('#pstPvFlow').textContent, pins: document.querySelector('#pstPvPins').textContent }));
      await t.shot('smart-preview'); const same = (await posOf()) === p0;
      return { pass: man === 'Manual' && pv.order.length === 8 && pv.nums === 8 && /Test tube/.test(pv.flow) && /QR code/.test(pv.pins) && same, got: { man, pv, same } };
    });
    let ids0 = '', n0 = 0, pos0 = '';
    await step('Apply: smart layout on in one step; every element is still there (count and ids)', async () => {
      await page.click('#pstPvNo'); await wait(200); [ids0, n0] = await ev(() => [fig.get().objects.map(o => o.id).sort().join(), fig.get().objects.length]); pos0 = await posOf();
      await page.click('#pstLayout [data-pst-lay="smart"]'); await page.waitForSelector('#pstPvGo'); await page.click('#pstPvGo'); await wait(900);
      const g = await ev(() => ({ ids: fig.get().objects.map(o => o.id).sort().join(), n: fig.get().objects.length, on: fig.get().poster.smart.on }));
      return { pass: g.on === true && g.ids === ids0 && g.n === n0, got: { n0, n: g.n, same: g.ids === ids0 } };
    });
    await step('back to Manual: nothing moves (every position as smart put it), the smart settings stay for the way back; every element is still there', async () => {
      await pageOnly(); const p1 = await ev(() => JSON.stringify(fig.get().objects)); await page.click('#pstLayout [data-pst-lay="manual"]'); await wait(700);
      const g = await ev(() => ({ objs: JSON.stringify(fig.get().objects), smart: fig.get().poster.smart, ids: fig.get().objects.map(o => o.id).sort().join() }));
      return { pass: g.objs === p1 && g.smart.on === false && g.smart.headMm > 0 && g.ids === ids0, got: { same: g.objs === p1, smart: g.smart } };
    });
    await step('two Ctrl+Z put the poster back as it was before smart layout (each switch was one step)', async () => { await undo(); await undo(); const now = await posOf(); return { pass: now === pos0, got: now === pos0 }; });
    // ---------- 7. a crafted poster.smart ----------
    await step('a crafted poster.smart (wrong types, 5,000 sections, sizes that are no numbers, Infinity, unknown keys, markup) is cleaned when the file is read, and the poster still opens with its panel', async () => {
      const secs = [...Array(5000)].map((_, i) => ({ id: 's' + i, role: 'intro', el: 'b1', items: 'x' }));
      secs[1] = { id: 'two', role: 'results', el: 'b2', zone: '<b>', span: 'wide', brk: 'yes', items: [{ el: 'gone' }, { el: 't1', w: 7, pin: 'middle', dx: 'NaN', dy: 1e300 }, { el: 't1' }, { el: 'b1', zz: 1 }], sum: 'NOT-OK', auto: 'x' };
      const txt = JSON.stringify({ version: 4, w: 2384, h: 3370, bg: '#ffffff', exportSize: '7.0', exportMm: 841, objects: [{ id: 'b1', type: 'box', x: 500, y: 900, w: 700, h: 400, title: 'Introduction', text: 'Made-up', size: 28 }, { id: 'b2', type: 'box', x: 1300, y: 900, w: 700, h: 400, title: 'Results', text: 'Made-up', size: 28 }, { id: 't1', type: 'text', x: 1300, y: 1000, text: 'Made-up caption', size: 28 }],
        poster: { v: 1, cols: 3, sections: secs, smart: { on: 'yes', plan: '<script>window.__smk=1</script>', flow: 7, fill: null, logoMm: 'NaN', sideMm: -4, headMm: 'PLACEHOLDER_INF', footMm: {}, zzFuture: '<img src=x onerror=window.__smk=2>' }, refs: { auto: 'no' } } }).replace('"PLACEHOLDER_INF"', '1e999');
      W('zz-crafted-smart.json', txt);
      await go('zz-crafted-smart.json'); await ev(() => { window.__smk = 0; }); await pageOnly(); await wait(600);
      const g = await ev(() => ({ p: fig.get().poster, rows: fig.check().filter(r => /poster|smart|section/i.test(r.msg)).length, panel: !!document.querySelector('#pstLayout'), mark: window.__smk, made: document.querySelectorAll('#props img, #props script').length }));
      const p = g.p || {}, sm = p.smart || {}, two = (p.sections || []).find(x => x.id === 'two') || {};
      return { pass: p.v === 1 && (p.sections || []).length <= 60 && sm.on === false && sm.plan === 'classic' && sm.flow === 'balanced' && sm.fill === 'last' && sm.logoMm === 25 && sm.sideMm === 0 && sm.headMm === 0 && sm.footMm === 0 && !('zzFuture' in sm) && !('refs' in p) &&
        !('zone' in two) && !('span' in two) && !('brk' in two) && !('sum' in two) && !('autoSum' in two) && !('auto' in two) && JSON.stringify(two.items) === JSON.stringify([{ el: 't1' }]) && g.rows >= 1 && g.panel && g.mark === 0 && g.made === 0, got: { n: (p.sections || []).length, smart: sm, two, rows: g.rows } };
    });
    // ---------- 8. what this version does not know, and what it knows ----------
    await step('a file of a newer SiliCoDraw (rev 99) whose poster.smart has a part this version does not know is held: nothing made here is saved over it (the new part is not lost)', async () => {
      const f = { version: 4, rev: 99, w: 2384, h: 3370, bg: '#ffffff', exportSize: '7.0', exportMm: 841, objects: [{ id: 'b1', type: 'box', x: 500, y: 900, w: 700, h: 400, title: 'Introduction', text: 'Made-up', size: 28 }],
        poster: { v: 1, cols: 3, sections: [{ id: 'intro', role: 'intro', el: 'b1', col: 0, items: [] }], smart: { on: false, zzLater: 3 } } };
      W('zz-newer-smart.json', f); const t0 = RT('zz-newer-smart.json');
      const held = await ev(t => readFig(t, 'keep').held, t0);
      await go('zz-newer-smart.json'); await ev(() => fig.update('b1', { text: 'Made-up change' })); await wait(2500);
      return { pass: held === true && RT('zz-newer-smart.json') === t0, got: { held, same: RT('zz-newer-smart.json') === t0 } };
    });
    await step('a file of this version: every part of poster.smart, the sections\' zone, items, span, brk, auto and autoSum (item 63: the name of a slide\'s mark; an older file\'s sum is read by check-boxes.js), and refs survive an edit and a save unchanged', async () => {
      const pst = { v: 1, cols: 3, gapMm: 17.5, marginMm: 21,
        sections: [{ id: 'intro', role: 'intro', el: 'b1', col: 0, zone: 'main', items: [{ el: 't1', w: .6 }, { el: 'q1', pin: 'br', dx: 8, dy: 9.5 }], span: 2, brk: true }, { id: 'refs', role: 'refs', el: 'b2', col: 1, auto: 'mine', autoSum: 'k3f9a1' }, { id: 'logos', role: 'logos', zone: 'head' }], smart: { on: false, plan: 'side', flow: 'strict', fill: 'spread', logoMm: 30, sideMm: 120, headMm: 180, footMm: 25 }, refs: { auto: false } };
      W('zz-keys-smart.json', { version: 4, rev: 2, w: 2384, h: 3370, bg: '#ffffff', exportSize: '7.0', exportMm: 841, objects: [{ id: 'b1', type: 'box', x: 500, y: 900, w: 700, h: 400, title: 'Introduction', text: 'Made-up', size: 28 }, { id: 'b2', type: 'box', x: 1300, y: 900, w: 700, h: 400, title: 'References', text: 'Made-up', size: 26 }, { id: 't1', type: 'text', x: 500, y: 1000, text: 'Made-up caption', size: 28 }, { id: 'q1', type: 'qr', x: 700, y: 1050, size: 120, url: 'https://example.org' }], poster: pst });
      await go('zz-keys-smart.json'); await ev(() => fig.update('t1', { text: 'Made-up caption, changed' })); await ev(() => flushSave()); await wait(1200);
      const disk = JSON.parse(RT('zz-keys-smart.json')).poster;
      return { pass: JSON.stringify(disk) === JSON.stringify(pst), got: disk };
    });
    // ---------- 9. the balanced fill against a brute-force reference ----------
    await step('the balanced fill (pstBreaks) equals a brute-force reference (fill-reference.js, beside this check) on 1,500 made-up cases, ties and column marks included', async () => {
      const C = REF.cases(1500, 56), got = await ev(C => C.map(c => pstBreaks(c.h, c.k, c.gap, c.brk)), C), bad = [];
      C.forEach((c, i) => { const r = REF.brute(c.h, c.k, c.gap, c.brk); if (JSON.stringify(r) !== JSON.stringify(got[i])) bad.push({ c, editor: got[i], reference: r }); });
      const ex = await ev(() => pstBreaks([2, 3, 6, 3, 2, 2], 3, 0, []));   // (a worked example: columns of 5, 6 and 7)
      return { pass: !bad.length && JSON.stringify(ex) === '[0,0,1,2,2,2]', got: { bad: bad.slice(0, 3), ex } };
    });
    // ---------- 10. the reflow time ----------
    await step('reflow time on a made-up A0 with 20 sections and 6 data plots (the numbers are in "got")', async () => {
      const r = await ev(async () => {
        const objs = [], secs = [], tsv = 'group\tvalue\n' + [...Array(40)].map((_, i) => (i % 2 ? 'treated' : 'control') + '\t' + (10 + (i * 7) % 13)).join('\n');
        for (let i = 0; i < 20; i++) { objs.push({ id: 'b' + i, type: 'box', x: 400, y: 800, w: 700, h: 300, rx: 18, fill: '#f6f7fb', stroke: '#dfe4ee', title: 'Made-up section ' + (i + 1), titleSize: 40, size: 28, pad: 30, text: 'Made-up words for section ' + (i + 1) + '. '.repeat(1) + 'More made-up words. '.repeat(3 + (i * 5) % 9) });
          const it = []; if (i % 3 === 0 && objs.filter(o => o.type === 'dplot').length < 6) { const id = 'p' + i; objs.push({ id, type: 'dplot', x: 400, y: 900, w: 500, h: 360, kind: 'dot', table: tsv, colX: 'group', colY: 'value', labelSize: 26 }); it.push({ el: id }); }
          secs.push({ id: 's' + i, role: 'other', el: 'b' + i, items: it }); }
        fig.set({ version: 4, w: 2400, h: 3393, bg: '#ffffff', exportSize: '7.0', exportMm: 841, objects: objs, poster: { v: 1, cols: 3, gapMm: 17.5, marginMm: 21, sections: secs, smart: { on: true, plan: 'classic', flow: 'balanced', fill: 'last', headMm: 120, footMm: 30 } } });
        await new Promise(r => setTimeout(r, 400));
        const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)], T = { solve: [], typing: [], commit: [], render: [] };
        for (let k = 0; k < 9; k++) { let t0 = performance.now(); pstSolve(); T.solve.push(performance.now() - t0);
          get('b4').text += ' x'; t0 = performance.now(); pstSolve({ keep: true }); T.typing.push(performance.now() - t0); t0 = performance.now(); render(); T.render.push(performance.now() - t0);
          get('b7').text += ' y'; t0 = performance.now(); commit(); T.commit.push(performance.now() - t0); }
        const p = fig.get().poster;
        return { plots: fig.get().objects.filter(o => o.type === 'dplot').length, sections: p.sections.length, solveMs: +med(T.solve).toFixed(2), typingSolveMs: +med(T.typing).toFixed(2), renderMs: +med(T.render).toFixed(1), commitMs: +med(T.commit).toFixed(1), over: pstSolve({ dry: true }).over.length };
      });
      return { pass: r.plots === 6 && r.sections === 20 && r.typingSolveMs < 16, got: r };
    });
    await t.shot('smart-20-sections');
    // ---------- 10b. citations on a smart poster (item 55 with item 56) ----------
    // a copy of the poster with two made-up references, one cited in Introduction, and a reference list (cited ones only) placed in the References section
    let citeOk = false;
    await step('citations on a smart poster: a reference list placed in the References section joins it; the poster is laid out', async () => {
      W('zz-smart-cite.json', RT('made-up-smart.json')); await go('zz-smart-cite.json'); await pageOnly();
      const g = await ev(() => {
        const p = fig.get().poster, rs = p.sections.find(x => x.role === 'refs'), it = p.sections.find(x => x.role === 'intro'), rb = get(rs.el);
        const ids = fig.addRef(['Doe J, Roe R. A made-up paper on worms. J Made-up Biol. 2020;1:1-9.', 'Poe A. Another made-up paper, with a rather long title that takes more than one line in a reference list. Made-up Rep. 2021;2:10-19.']);
        fig.cite([ids[0]], { on: it.el });
        const o = { id: uid(), type: 'text', ...JSON.parse(JSON.stringify(DEF.text)), text: '', size: 24, anchor: 'start', refList: true, s: 1, r: 0, x: Math.round(rb.x - rb.w / 2 + 30), y: Math.round(rb.y), boxW: Math.round(rb.w - 60) };
        scene.objects.push(o); render(); commit(); render();
        const q = fig.get().poster.sections.find(x => x.role === 'refs');
        return { ids, list: o.id, joined: (q.items || []).some(i => i.el === o.id), lines: get(o.id).text.split('\n').filter(Boolean).length, settled: !pstSolve({ dry: true }).changed };
      });
      citeOk = g.joined && g.lines === 1 && g.settled;
      return { pass: citeOk, got: g };
    });
    await step('a citation added to a smart poster: the reference list gains its entry, the References section grows and the layout is complete in that same step (one undo step); one Ctrl+Z takes the citation, the entry and the growth back', async () => {
      if (!citeOk) return { pass: false, got: 'the step before failed' };
      const before = await ev(() => { const rs = fig.get().poster.sections.find(x => x.role === 'refs'); return { h: get(rs.el).h, n: (hist.raw || hist).length, pos: JSON.stringify(fig.get().objects.map(o => [o.id, o.x, o.y, o.h])), cites: fig.get().objects.filter(o => Array.isArray(o.cite)).length }; });
      const g = await ev(() => {
        const p = fig.get().poster, rs = p.sections.find(x => x.role === 'refs'), it = p.sections.find(x => x.role === 'intro'), L = fig.get().objects.find(o => o.refList);
        fig.cite([fig.refs()[1].id], { on: it.el });
        return { h: get(rs.el).h, n: (hist.raw || hist).length, lines: get(L.id).text.split('\n').filter(Boolean).length, settled: !pstSolve({ dry: true }).changed, cites: fig.get().objects.filter(o => Array.isArray(o.cite)).length };
      });
      await undo();
      const back = await ev(() => { const L = fig.get().objects.find(o => o.refList); return { pos: JSON.stringify(fig.get().objects.map(o => [o.id, o.x, o.y, o.h])), lines: get(L.id).text.split('\n').filter(Boolean).length, cites: fig.get().objects.filter(o => Array.isArray(o.cite)).length }; });
      return { pass: g.lines >= 2 && g.h > before.h && g.settled && g.n === before.n + 1 && g.cites === before.cites + 1 && back.pos === before.pos && back.lines === 1 && back.cites === before.cites, got: { before: { h: before.h, n: before.n, cites: before.cites }, g, back: { same: back.pos === before.pos, lines: back.lines, cites: back.cites } } };
    });
    await step('a reference the list shows made longer (as when its library entry changes): the list is written again and the References section grows in the same step, so the layout is complete after it', async () => {
      if (!citeOk) return { pass: false, got: 'the step before failed' };
      const g = await ev(() => {
        const rs = fig.get().poster.sections.find(x => x.role === 'refs'), h0 = get(rs.el).h, n0 = (hist.raw || hist).length, r = refsOf()[0];
        r.title = String(r.title || '') + ', with a made-up subtitle long enough to wrap the entry onto more lines of the reference list in its column'; commit(); render();
        return { h0, h: get(rs.el).h, steps: (hist.raw || hist).length - n0, settled: !pstSolve({ dry: true }).changed };
      });
      return { pass: g.h > g.h0 && g.steps === 1 && g.settled, got: g };
    });
    await t.shot('smart-citations');
    // ---------- 11. a named version, an existing poster ----------
    await step('a named version of a smart poster never reflows: opened, its file and its positions stay as they were, and changing a text there lays nothing out', async () => {
      await go('made-up-smart.json'); const f = await ev(() => nvName('Made-up printed version')); await wait(800); const t0 = RT(f);
      await go(f); await wait(1500); const a = await ev(() => JSON.stringify(fig.get().objects.map(o => [o.id, o.x, o.y, o.h])));
      const b = await ev(() => { const x = fig.get().poster.sections[0]; return [pstAuto(), (pstTyping(get(x.el)), JSON.stringify(fig.get().objects.map(o => [o.id, o.x, o.y, o.h])))]; });
      return { pass: RT(f) === t0 && b[0] === false && b[1] === a && /stands still/.test(await page.locator('#posterSec').innerText().catch(() => '')) , got: { same: RT(f) === t0, auto: b[0] } };
    });
    await step('a poster made before (no smart settings) stays in manual layout: it opens unchanged and its panel says Manual', async () => {
      W('zz-old-poster.json', { version: 4, w: 2384, h: 3370, bg: '#ffffff', exportSize: '7.0', exportMm: 841, objects: [{ id: 'b1', type: 'box', x: 500, y: 900, w: 700, h: 400, title: 'Introduction', text: 'Made-up', size: 28, grow: false }], poster: { v: 1, cols: 3, sections: [{ id: 'intro', role: 'intro', el: 'b1', col: 0 }] } });
      const t0 = RT('zz-old-poster.json'); await go('zz-old-poster.json'); await pageOnly(); await wait(1200);
      const g = await ev(() => ({ pressed: (document.querySelector('#pstLayout [aria-pressed="true"]') || {}).textContent, b: [get('b1').x, get('b1').y, get('b1').h] }));
      return { pass: g.pressed === 'Manual' && JSON.stringify(g.b) === '[500,900,400]' && RT('zz-old-poster.json') === t0, got: g };
    });
    // ---------- 11b. a saved poster is a fixed point of the layout; fill: last and a short last section ----------
    // every section box and every item of a section, exactly as the file has them (x, y, x1, y1, w, h, boxW of each element, and the poster field)
    const secPos = () => ev(() => { const p = fig.get().poster, G = pstGroups(), ids = new Set(); for (const x of p.sections || []) { if (x.el) ids.add(x.el); for (const it of x.items || []) for (const o of pstMembers(it.el, G)) ids.add(o.id); }
      return { n: ids.size, at: JSON.stringify(fig.get().objects.filter(o => ids.has(o.id)).map(o => [o.id, o.x, o.y, o.x1, o.y1, o.w, o.h, o.boxW])), poster: JSON.stringify(p) }; });
    await step('a saved smart poster is a fixed point of the layout: reopened, it writes nothing and laying it out again changes nothing; then, at another zoom, a text\'s color changed and one character typed in place and deleted move no section box and no item (every position exactly as the file had it)', async () => {
      const f = 'made-up-smart.json'; await go(f); await wait(600); const t0 = RT(f);
      await go(f); await wait(900); const opened = RT(f) === t0;
      const dry = await ev(() => { const log = []; const R = pstSolve({ dry: true, log }); return { changed: R.changed, log }; });
      const A = await secPos();
      // another zoom (a person zoomed in to edit), then a change that moves nothing: the color of a section's own text
      await ev(() => setZoom(Math.min(1, zoom * 2.3))); await wait(300);
      const intro = await ev(() => fig.get().poster.sections.find(x => x.id === 'intro').el);
      await ev(id => { get(id).color = '#2a4d69'; commit(); render(); }, intro); await wait(700);
      const B = await secPos(), saved = RT(f) !== t0;
      // one character typed in place into the Introduction box and deleted, then the typing ends
      await ev(id => { fig.select([id]); const o = get(id), r = svg.getBoundingClientRect(); const st = document.getElementById('stage'), y = r.top + (o.y - o.h / 4) * zoom; if (y < 80 || y > innerHeight - 80) st.scrollTop += y - innerHeight / 2; }, intro); await wait(300);
      const b = await ev(id => { const r = svg.getBoundingClientRect(), o = get(id); return { x: r.left + o.x * zoom, y: r.top + (o.y - o.h / 4) * zoom }; }, intro);
      await page.mouse.dblclick(b.x, b.y); await page.waitForSelector('textarea.inline-edit'); await page.keyboard.press('End');
      await page.keyboard.type('x', { delay: 30 }); await wait(200); const mid = await secPos(); await page.keyboard.press('Backspace'); await wait(200);
      await page.keyboard.press('Control+Enter'); await wait(900);
      const C = await secPos();
      await go(f); await wait(900); const t1 = RT(f); await go(f); await wait(900);
      const again = await ev(() => pstSolve({ dry: true }).changed), D = await secPos();
      return { pass: opened && !dry.changed && saved && A.n > 10 && B.at === A.at && B.poster === A.poster && C.at === A.at && C.poster === A.poster && RT(f) === t1 && !again && D.at === A.at,
        got: { opened, dry, saved, n: A.n, colorSame: B.at === A.at, typedSame: C.at === A.at, midSame: mid.at === A.at, posterSame: C.poster === A.poster, reopenWrote: RT(f) !== t1, again, afterSame: D.at === A.at } };
    });
    await step('fill: last stretches a column\'s last box to the bottom only by up to 15 % of the column\'s height: a short last section in a column with more room stays as tall as its content (no tall empty band) and that column ends where its content ends; a column within 15 % of the bottom ends at the bottom; the file opened again moves nothing', async () => {
      // a made-up A0: column 1 holds a long section and a short last one (Contact), column 2 one section made nearly as tall as the zone, column 3 two sections
      const objs = [], secs = [], words = n => 'Made-up words of a made-up poster section. '.repeat(n);
      const mk = (id, title, n, brk) => { objs.push({ id, type: 'box', x: 400, y: 800, w: 700, h: 300, rx: 18, fill: '#f6f7fb', stroke: '#dfe4ee', title, titleSize: 40, size: 28, pad: 30, text: words(n) }); secs.push(Object.assign({ id: 's-' + id, role: 'other', el: id, items: [] }, brk ? { brk: true } : {})); };
      mk('b1', 'Introduction', 30); mk('b2', 'Contact', 1); mk('b3', 'Results', 40, true); mk('b4', 'Discussion', 25, true); mk('b5', 'Conclusions', 25);
      W('zz-band.json', { version: 4, w: 2400, h: 3393, bg: '#ffffff', exportSize: '7.0', exportMm: 841, objects: objs, poster: { v: 1, cols: 3, gapMm: 17.5, marginMm: 21, sections: secs, smart: { on: true, plan: 'classic', flow: 'balanced', fill: 'last', headMm: 120, footMm: 30 } } });
      await go('zz-band.json'); await wait(600);
      // Results made as tall as 90 to 100 % of the zone, then laid out (one commit: as a person's edit)
      const g = await ev(() => { const R0 = pstSolve({ dry: true }), room = R0.G.room, o = get('b3'); let n = 40;
        const H0 = () => pstSolve({ dry: true }).cols.flat().find(c => c.el === 'b3').H0;
        while (H0() < .9 * room && n < 2000) { n += 5; o.text = 'Made-up words of a made-up poster section. '.repeat(n); }
        while (H0() > room && n > 5) { n -= 1; o.text = 'Made-up words of a made-up poster section. '.repeat(n); }
        commit(); render(); const R = pstSolve({ dry: true }), G = R.G;
        return { room, bottom: G.top + G.room, changed: R.changed, cols: R.cols.map(c => { const used = c.reduce((a, s) => a + s.H0, 0) + (c.length - 1) * G.gap, last = c[c.length - 1], o = get(last.el);
          return { ids: c.map(s => s.el), extra: G.room - used, H0: last.H0, H: last.H, h: o.h, end: o.y + o.h / 2 }; }) }; });
      const ok = g.cols.every(c => !c.ids.length || (c.extra <= .15 * g.room ? Math.abs(c.end - g.bottom) < 1.5 : c.H === c.H0 && Math.abs(c.h - c.H0) < .01 && c.end < g.bottom - .15 * g.room + 1));
      const c1 = g.cols[0], c2 = g.cols[1];
      const short = c1.ids.join() === 'b1,b2' && c1.extra > .15 * g.room && c1.h === c1.H0, full = c2.ids.join() === 'b3' && c2.extra >= 0 && c2.extra <= .15 * g.room && Math.abs(c2.end - g.bottom) < 1.5;
      await t.shot('smart-band');
      await until(() => JSON.stringify(scene) === lastSaved && /Saved/.test((document.querySelector('#status') || {}).textContent || 'Saved'), null, 8000); await wait(1200);
      const t0 = RT('zz-band.json'), b0 = await secPos(); await go('zz-band.json'); await wait(900);
      const wrote = RT('zz-band.json') !== t0, dry = await ev(() => { const log = []; return { changed: pstSolve({ dry: true, log }).changed, log }; }), same = (await secPos()).at === b0.at, still = !wrote && !dry.changed && same;
      return { pass: ok && short && full && !g.changed && still, got: { g, short, full, wrote, dry, same } };
    });
    // ---------- 12. narrow and dark ----------
    for (const z of [{ w: 1366, h: 768, dark: true }, { w: 390, h: 800 }]) {
      await step('the Poster panel\'s Layout switch and Sections list at ' + z.w + (z.dark ? ' dark' : '') + ': they fit (no sideways scroll), screenshot', async () => {
        await page.setViewportSize({ width: z.w, height: z.h }); await ev(d => fig.prefs({ theme: d ? 'dark' : 'light' }), !!z.dark); await go('made-up-smart.json'); await wait(500);
        if (z.w < 700) { await ev(() => { fig.select([]); try { phSheet('#props', 'full'); } catch (e) { /* none */ } }); await wait(600); } else await pageOnly();
        await page.locator('#pstSecs').scrollIntoViewIfNeeded().catch(() => {}); await wait(300);
        const g = await ev(() => { const l = document.querySelector('#pstSecs'), P = document.querySelector('#props'); return { rows: l ? l.children.length : 0, fit: !!l && l.scrollWidth <= l.clientWidth + 1 && P.scrollWidth <= P.clientWidth + 1 }; });
        await t.shot('smart-panel-' + z.w + (z.dark ? '-dark' : ''));
        return { pass: g.rows === 8 && g.fit, got: g };
      });
    }
    await page.setViewportSize({ width: 1366, height: 768 }); await ev(() => fig.prefs({ theme: 'light' }));
    await step('no uncaught error in the page', async () => ({ pass: !perr.length, got: perr }));
  }
};
