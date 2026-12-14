// Posters → the poster template builder (item 108, phase 2): a click-through check for the checks' runner (shot.js), on a fresh, empty figures folder:
//   rm -rf <scratch>/bld; NOTAB=1 W=1366 H=900 PORT=9890 node shot.js bld tests/tabs/posters/check-builder.js
// Part A (the editor's smart layout and Poster check on a figure that is not open): a made-up poster is made with New poster; its file as written (before the
// first open laid it out) is laid out on a detached copy (posterLayout) and gives the same boxes as the editor's own first open; the same poster with made-up
// content, its boxes moved about in a copy, is laid out back to the boxes of the open figure; the open figure, its undo and redo stacks, its saved state and its
// drawing are untouched; the Poster check runs on the copy and the open figure's own check is the same before and after.
// Part B (the builder; BUILDER=0 skips it): see the steps below. Every file and value is made up. The result: {pass, passed, of, steps}; screenshots bld-*.png.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 15000 }).then(() => true, () => false);
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8');
  const P = '.sdt[data-tab="posters"]';
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  const home = async () => { if (!(await ev(() => HOME.on))) { await ev(() => homeShow(true)); await wait(600); } };
  page.setDefaultTimeout(12000);
  try { await partA(); await partA7(); if (process.env.BUILDER !== '0' && module.exports.partB) await module.exports.partB(page, t, { step, ev, wait, until, RT, P, ready, openTab, home, DATA, S }); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('bld-error-end').catch(() => {}); }
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0 && !perr.length, passed, of: S.length, steps: S, perr };

  // A7 (coordinator's review): a detached copy Y that differs from the open figure X in everything that could leak gives exactly what Y gives when it is
  // opened for real and laid out the ordinary way (boxes, drawn markup, the check's findings), whatever X is (a poster, an ordinary figure, a deck), and
  // X is unchanged byte for byte; a detached run that throws loses nothing of X's unsaved work
  async function partA7() {
    const W = (n, o) => fs.writeFileSync(path.join(DATA, n), JSON.stringify(o));
    let Y0 = null;
    await step('A7a. A made-up poster Y unlike X (A0 landscape, 4 columns, other gap and margin, a shorter title band, a foot band, Georgia text, a Courier header font, other sizes, a cream page, purple strips, its own palette and series colors, one section fewer, a picture logo) is written as a file, its sections not read yet', async () => {
      await page.goto(`http://localhost:${t.PORT}/?file=zz-${t.key}.json&tabdev=1`, { waitUntil: 'load' }); await ready('zz-' + t.key + '.json'); await wait(400);
      await home(); await openTab('posters'); await page.waitForSelector(P + ' [data-wall-of="posters"]'); await wait(400);
      await page.click(P + ' .hmgrid [data-wall-new="0"]'); await page.waitForSelector('[data-pw="size"]');
      const fam = await ev(() => [...document.querySelectorAll('#pstSize option')].find(o => /^A0/.test(o.textContent)).value);
      await page.selectOption('#pstSize', fam); await wait(150); await page.check('input[name="pstOr"][value="landscape"]'); await page.selectOption('#pstCols', '4'); await wait(150);
      await page.fill('[data-pw="title"]', 'Made-up patients in groups A and B'); await page.fill('[data-pw="name"]', 'zz-y-made');
      await Promise.all([page.waitForURL(u => String(u).includes('file=zz-y-made.json'), { timeout: 30000 }), page.click('[data-pw="create"]')]); await ready('zz-y-made.json'); await wait(1500);
      const png = await ev(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 60; const g = c.getContext('2d'); g.fillStyle = '#c0392b'; g.fillRect(0, 0, 60, 60); return c.toDataURL('image/png'); });
      const y = JSON.parse(RT('zz-y-made.json')), p = y.poster, g = id => y.objects.find(o => o.id === id);
      const drop = p.sections.find(x => x.role === 'refs') || p.sections[p.sections.length - 1]; y.objects = y.objects.filter(o => o.id !== drop.el); p.sections = p.sections.filter(x => x !== drop);
      for (const x of p.sections) { delete x.items; delete x.col; const o = g(x.el); Object.assign(o, { font: 'Georgia, serif', size: 32, titleSize: 44, titleFill: '#7a2b5c', fill: '#eef6ff', titleColor: '#fff7d6', stroke: '#335577' }); }
      p.gapMm = 11; p.marginMm = 31; p.smart = { on: true, plan: 'classic', flow: 'balanced', fill: 'last', headFont: 'Courier New, Courier, monospace' };
      const band = y.objects.find(o => o.name === 'title band'), top = Math.min(...p.sections.map(x => g(x.el).y - g(x.el).h / 2)); band.h = top - 90; band.y = band.h / 2;
      const tt = y.objects.find(o => o.name === 'title'); tt.font = 'Verdana, sans-serif'; tt.size = 70;
      y.objects.splice(1, 0, { id: 'zzlogo', type: 'image', x: 120, y: band.h / 2, s: 1, r: 0, w: 140, h: 140, src: png, name: 'logo 1' });
      y.objects.push({ id: 'zzfoot', type: 'box', x: y.w / 2, y: y.h - 25, s: 1, r: 0, w: y.w, h: 50, rx: 0, fill: '#7a2b5c', stroke: 'none', sw: 0, text: '', title: '', grow: false, name: 'foot band' });
      y.bg = '#fffbe6'; y.palette = ['#112233', '#445566', '#778899']; y.seriesPal = ['#aa3311', '#3311aa'];
      W('zz-y.json', y); W('zz-y-open.json', y); Y0 = y;
      return { pass: y.w > y.h && p.cols === 4 && p.sections.every(x => !('items' in x)), got: { w: y.w, h: y.h, cols: p.cols, n: p.sections.length } };
    });
    // in the page: Y laid out and checked on a detached copy -> {boxes, markup per element, rows}
    const detached = (file) => ev(async (file) => { const Y = await (await fetch(file || 'zz-y.json', { cache: 'no-store' })).json();
      await new Promise(r => { let L0 = null; try { L0 = posterLayout(Y, { check: true, again: r }); } catch (e) { r(); } setTimeout(r, 4000); });   // the logo's pixel size is known once it has loaded (the open editor checks again then too)
      const L = posterLayout(Y, { check: true }), sc = L.scene;
      const html = pstDetached(sc, D => { pstDxDraw(); return [...D.C.children].map(g => { const c = g.cloneNode(true); c.querySelectorAll('.hit').forEach(h => h.remove()); return [g.dataset.id, c.outerHTML]; }); });   // .hit: the invisible click area, never exported
      const boxes = posterOf(sc).sections.map(x => { const o = sc.objects.find(q => q.id === x.el); return [x.role, x.col, o.x, o.y, o.w, o.h].map(v => typeof v === 'number' ? Math.round(v * 2) / 2 : v).join(':'); });
      const rows = L.rows.map(r => [r.kind, r.level, r.id || '', r.msg].join('|')).sort();
      return { boxes, html, rows, objs: JSON.stringify(sc.objects.map(o => [o.id, o.x, o.y, o.w, o.h])) }; }, file);
    const xState = () => ev(() => ({ sc: JSON.stringify(scene), h: hist.length, f: fut.length, ls: lastSaved, sel: [...sel].join(','), zoom, file: FILE, cur: typeof CUR === 'undefined' ? null : CUR, content: document.querySelector('#content').innerHTML.length, dx: PST_DX === null && SER_SC === null, left: document.querySelectorAll('[data-pst-dx]').length }));
    const runs = {};
    const asX = async (label, file, prep) => {
      await page.goto(`http://localhost:${t.PORT}/?file=${file}&tabdev=1`, { waitUntil: 'load' }); await ready(file); await wait(1200); if (prep) { await ev(prep); await wait(300); }
      const a = await xState(); const d = await detached(); const b = await xState(); runs[label] = d;
      // a detached run that throws midway: X's unsaved edit and state stay
      const thr = await ev(async () => { const Y = await (await fetch('zz-y.json', { cache: 'no-store' })).json(); const t0 = isDeck(scene) ? scene.slides[0].objects : scene.objects; const mark = t0.length;
        t0.push({ id: 'zzdirty', type: 'text', x: 50, y: 50, s: 1, r: 0, text: 'Made-up unsaved edit', size: 20, color: '#111111', anchor: 'start', weight: '400', font: FONT }); const ls = lastSaved, h = hist.length, before = JSON.stringify(scene);
        let err = ''; try { pstDetached(Y, D => { pstDxDraw(); pstSolve(); throw new Error('made-up failure inside fn'); }); } catch (e) { err = String(e.message); }
        const ok = JSON.stringify(scene) === before && lastSaved === ls && hist.length === h && PST_DX === null && SER_SC === null && !document.querySelector('[data-pst-dx]'); t0.splice(mark, 1); return { err, ok }; });
      return { a, b, thr };
    };
    for (const [label, file, prep] of [['poster', 'made-up-groups.json', () => { sel = new Set([posterOf(scene).sections[0].el]); render(); }], ['figure', 'zz-x-fig.json', null], ['deck', 'zz-x-deck.json', null]]) {
      if (label === 'figure') W('zz-x-fig.json', { version: 4, w: 1200, h: 800, bg: '#202020', palette: ['#00ff00'], seriesPal: ['#ff00ff'], objects: [{ id: 'f1', type: 'box', x: 300, y: 300, s: 1, r: 0, w: 300, h: 200, fill: '#000000', stroke: '#ffffff', sw: 1, rx: 4, title: 'Made-up box', titleFill: '#00ff00', text: 'Made-up words', size: 12, font: 'Courier New, Courier, monospace', grow: true }] });
      if (label === 'deck') W('zz-x-deck.json', { version: 4, w: 1600, h: 900, bg: '#ffffff', slides: [{ objects: [{ id: 'd1', type: 'text', x: 200, y: 200, s: 1, r: 0, text: 'Made-up slide one', size: 40, color: '#222222', anchor: 'start', weight: '400', font: 'Times New Roman, serif' }] }, { objects: [{ id: 'd2', type: 'text', x: 200, y: 200, s: 1, r: 0, text: 'Made-up slide two', size: 40, color: '#222222', anchor: 'start', weight: '400', font: 'Times New Roman, serif' }] }] });
      await step('A7b. X = ' + (label === 'poster' ? 'an open poster (made-up-groups, a section selected)' : label === 'figure' ? 'an open ordinary figure (dark page, other palette)' : 'an open deck of two slides') + ': Y laid out and checked on a detached copy; X afterwards byte for byte the same (figure, undo and redo, saved state, selection, zoom, file, drawing); a detached run that throws midway leaves X’s unsaved edit and state as they were, the context restored, no page left', async () => {
        const r = await asX(label, file, prep);
        return { pass: JSON.stringify(r.a) === JSON.stringify(r.b) && r.a.dx && !r.a.left && /made-up failure/.test(r.thr.err) && r.thr.ok, got: { a: Object.assign({}, r.a, { sc: r.a.sc.length, ls: (r.a.ls || '').length }), same: JSON.stringify(r.a) === JSON.stringify(r.b), thr: r.thr } };
      });
    }
    await step('A7c. The detached result for Y is the same whatever is open (poster, figure, deck): the same boxes, every element drawn with the same markup (fonts, fills, sizes), the same check findings', async () => {
      const k = Object.keys(runs), J = x => JSON.stringify(x), same = k.length === 3 && k.every(l => J(runs[l].boxes) === J(runs.poster.boxes) && J(runs[l].html) === J(runs.poster.html) && J(runs[l].rows) === J(runs.poster.rows));
      const dd = (A, B) => { const m = new Map(B); return A.filter(([i, h]) => m.get(i) !== h).slice(0, 3).map(([i, h]) => { const o = m.get(i) || ''; let j = 0; while (j < h.length && h[j] === o[j]) j++; return [i, h.slice(Math.max(0, j - 80), j + 160), o.slice(Math.max(0, j - 80), j + 160)]; }); };
      return { pass: same, got: { hd: k.map(l => [l, dd(runs[l].html, runs.poster.html), J(runs[l].rows) === J(runs.poster.rows), J(runs[l].boxes) === J(runs.poster.boxes)]), k, diff: k.filter(l => J(runs[l].html) !== J(runs.poster.html) || J(runs[l].rows) !== J(runs.poster.rows) || J(runs[l].boxes) !== J(runs.poster.boxes)) } };
    });
    await step('A7d. Y opened for real (zz-y-open.json, laid out the ordinary way at first open) has the same section boxes (0.5 px), each element drawn with the same markup as on the detached page, and the same findings for every rule the detached check runs', async () => {
      await page.goto(`http://localhost:${t.PORT}/?file=zz-y-open.json&tabdev=1`, { waitUntil: 'load' }); await ready('zz-y-open.json'); await wait(1800);
      const o = await ev(() => { const boxes = posterOf(scene).sections.map(x => { const q = get(x.el); return [x.role, x.col, q.x, q.y, q.w, q.h].map(v => typeof v === 'number' ? Math.round(v * 2) / 2 : v).join(':'); });
        const html = [...document.querySelector('#content').children].filter(g => g.dataset.id && !g.classList.contains('note')).map(g => { const c = g.cloneNode(true); c.querySelectorAll('.hit').forEach(h => h.remove()); return [g.dataset.id, c.outerHTML]; });
        const KEEP = new Set(['text', 'colors', 'offpage', 'sheet', 'lines', 'ppi', 'fonts', 'flow']);
        const rows = posterCheck().filter(r => KEEP.has(r.kind) || r.kind === 'other' && /QR code/.test(r.msg)).map(r => [r.kind, r.level, r.id || '', r.msg].join('|')).sort();
        return { boxes, html, rows }; });
      const d = runs.poster, J = x => JSON.stringify(x);
      const bOk = o.boxes.length === d.boxes.length && o.boxes.every((b, i) => { const A = b.split(':'), B = d.boxes[i].split(':'); return A[0] === B[0] && A[1] === B[1] && [2, 3, 4, 5].every(j => Math.abs(+A[j] - +B[j]) <= .5); });
      const hd = new Map(d.html), diffs = o.html.filter(([id, h]) => hd.get(id) !== h).map(([id]) => id);
      return { pass: bOk && !diffs.length && o.html.length === d.html.length && J(o.rows) === J(d.rows), got: { snip: diffs.map(id => { const h = o.html.find(x => x[0] === id)[1], q = hd.get(id) || ''; let j = 0; while (j < h.length && h[j] === q[j]) j++; return [id, h.slice(Math.max(0, j - 80), j + 200), q.slice(Math.max(0, j - 80), j + 200)]; }), bOk, diffs, n: [o.html.length, d.html.length], rowsOpen: o.rows, rowsDet: d.rows, bo: o.boxes, bd: d.boxes } };
    });
    // A8 (round 3): the ink is looked up on the copy's geometry AFTER the solve, not on the grid of the first drawing (the solver moves the boxes):
    // a dark section box and a note in it are written 900 px below their place, so only the laid-out page has the note on the dark box
    await step('A8. Icon captions that sit on a dark section box only after the smart layout moved the box (the Methods box and everything in it written 900 px below their place): the detached drawing gives them the ink the poster opened for real gives them (light), with the same findings, contrast included', async () => {
      const y = JSON.parse(JSON.stringify(Y0)), s1 = y.poster.sections.find(x => x.role === 'methods') || y.poster.sections[1], b = y.objects.find(o => o.id === s1.el);
      const inside = y.objects.filter(o => o !== b && o.type !== 'arrow' && Math.abs(o.x - b.x) < b.w / 2 && Math.abs(o.y - b.y) < b.h / 2), icons = inside.filter(o => o.type === 'icon').map(o => o.id);
      b.fill = '#1f2937'; for (const o of [b].concat(inside)) o.y += 900; for (const o of y.objects) if (o.type === 'arrow' && inside.some(q => q.id === o.from || q.id === o.to)) { if (isFinite(o.y1)) o.y1 += 900; if (isFinite(o.y2)) o.y2 += 900; }
      W('zz-y3.json', y); W('zz-y3-open.json', y);
      await page.goto(`http://localhost:${t.PORT}/?file=made-up-groups.json&tabdev=1`, { waitUntil: 'load' }); await ready('made-up-groups.json'); await wait(800);
      const d = await detached('zz-y3.json');
      await page.goto(`http://localhost:${t.PORT}/?file=zz-y3-open.json&tabdev=1`, { waitUntil: 'load' }); await ready('zz-y3-open.json'); await wait(1800);
      const o = await ev(ids => { const KEEP = new Set(['text', 'colors', 'offpage', 'sheet', 'lines', 'ppi', 'fonts', 'flow']), bx = get(posterOf(scene).sections.find(x => x.role === 'methods').el);
        const html = ids.map(id => { const g = document.querySelector('#content [data-id="' + id + '"]'), c = g.cloneNode(true); c.querySelectorAll('.hit').forEach(h => h.remove()); return [id, c.outerHTML]; });
        return { html, inBox: ids.length > 0 && ids.every(id => { const q = get(id); return Math.abs(q.y - bx.y) < bx.h / 2; }), rows: posterCheck().filter(r => KEEP.has(r.kind) || r.kind === 'other' && /QR code/.test(r.msg)).map(r => [r.kind, r.level, r.id || '', r.msg].join('|')).sort() }; }, icons);
      const dm = new Map(d.html), same = o.html.every(([id, h]) => dm.get(id) === h), light = o.html.every(([, h]) => /fill="#d1d5db"/.test(h));
      return { pass: o.inBox && same && light && JSON.stringify(d.rows) === JSON.stringify(o.rows), got: { icons, inBox: o.inBox, same, light, snip: o.html.map(([id, h]) => [id, (h.match(/<text[^>]*>/) || [''])[0], ((dm.get(id) || '').match(/<text[^>]*>/) || [''])[0]]), rowsOpen: o.rows, rowsDet: d.rows } };
    });
  }

  async function partA() {
    await page.setViewportSize({ width: 1366, height: 900 });
    let P0 = null;
    await step('A1. New poster (A1 portrait, 3 columns, smart) is made and opened: an ordinary smart poster with its section boxes', async () => {
      await page.goto(`http://localhost:${t.PORT}/?file=zz-${t.key}.json&tabdev=1`, { waitUntil: 'load' }); await ready('zz-' + t.key + '.json'); await wait(500);
      await home(); await openTab('posters'); await page.waitForSelector(P + ' [data-wall-of="posters"]'); await wait(400);
      await page.click(P + ' [data-wall-new="0"], ' + P + ' [data-wall-newb="0"]'); await page.waitForSelector('[data-pw="size"]');
      await page.selectOption('#pstSize', 'f2'); await wait(150); await page.selectOption('#pstCols', '3'); await wait(150);
      await page.fill('[data-pw="title"]', 'A made-up comparison of groups A and B'); await page.fill('[data-pw="name"]', 'made-up-groups');
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-groups.json'), { timeout: 30000 }), page.click('[data-pw="create"]')]);
      await ready('made-up-groups.json'); await wait(1500);
      P0 = JSON.parse(RT('made-up-groups.json'));
      const r = await ev(() => ({ n: posterOf(scene).sections.length, smart: posterOf(scene).smart.on }));
      return { pass: r.n >= 4 && r.smart, got: r };
    });
    const boxesOf = 'sc => { const p = posterOf(sc), g = id => sc.objects.find(o => o.id === id); return p.sections.map(x => { const o = g(x.el); return { id: x.id, el: x.el, col: x.col, x: o.x, y: o.y, w: o.w, h: o.h }; }); }';
    const same = (A, B, tol) => A.length === B.length && A.every((a, i) => a.el === B[i].el && a.col === B[i].col && ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - B[i][k]) <= tol));
    await step('A2. The editor’s reading (pstRead) and solver (pstSolve, dry) on a detached copy of the open poster give exactly what they give on the open poster (sections, items, pins, head and foot; every column’s boxes, heights and tops)', async () => {
      const r = await ev(() => { const C = JSON.parse(JSON.stringify(scene)), ro = pstRead(), so = pstSolve({ dry: true }), rd = pstDetached(C, () => pstRead()), sd = pstDetached(C, () => pstSolve({ dry: true }));
        const cut = S => S.cols.map(L => L.map(s => [s.el, Math.round(s.H * 100) / 100, Math.round(s.top * 100) / 100].join(':')).join(' ')).join(' | ');
        return { read: JSON.stringify(ro) === JSON.stringify(rd), solve: cut(so) === cut(sd), so: cut(so), sd: cut(sd), ro: JSON.stringify(ro).slice(0, 300), rd: JSON.stringify(rd).slice(0, 300) }; });
      return { pass: r.read && r.solve, got: r };
    });
    await step('A2b. A template made from the open poster (its sections without items, not read yet), laid out on a detached copy by posterLayout (as pstOpened does at first open), puts every section box in the same column, at the same width and left edge as the open poster, the first box of each column at the same top', async () => {
      const r = await ev(bo => { const B = eval('(' + bo + ')'), C = JSON.parse(JSON.stringify(scene)); for (const x of posterOf(C).sections) { delete x.items; delete x.col; } const L = posterLayout(C); return { det: B(L.scene), open: B(scene), read: !!L.read }; }, boxesOf);
      const firstTop = L => { const m = new Map(); for (const b of L) if (!m.has(b.col)) m.set(b.col, b.y - b.h / 2); return [...m.values()].map(v => Math.round(v)); };
      const ok = r.det.length === r.open.length && r.det.every((a, i) => a.el === r.open[i].el && a.col === r.open[i].col && Math.abs(a.x - r.open[i].x) < .5 && Math.abs(a.w - r.open[i].w) < .5) && JSON.stringify(firstTop(r.det)) === JSON.stringify(firstTop(r.open));
      return { pass: r.read && ok, got: { read: r.read, det: r.det, open: r.open } };
    });
    await step('A3. With made-up content (a long Introduction, a wide picture in Results), saved: a copy whose section boxes were moved about and resized is laid out back to the open figure’s boxes; the copy passed in is not changed', async () => {
      await ev(() => {
        const cv = document.createElement('canvas'); cv.width = 120; cv.height = 80; const g = cv.getContext('2d'); g.fillStyle = '#3b7dd8'; g.fillRect(0, 0, 120, 80);
        const png = cv.toDataURL('image/png'), p = posterOf(scene), intro = get(p.sections.find(x => x.role === 'intro').el), res = get(p.sections.find(x => x.role === 'results').el);
        fig.update(intro.id, { text: 'Made-up sentence about samples from group A and group B. '.repeat(8) });
        fig.add('image', { src: png, x: res.x, y: res.y, w: res.w * .7, h: 180, name: 'made-up result picture' });
      });
      await wait(2500);
      const r = await ev(bo => { const B = eval('(' + bo + ')'), C = JSON.parse(JSON.stringify(scene)), p = posterOf(C);
        for (const [i, x] of p.sections.entries()) { const o = C.objects.find(q => q.id === x.el); o.y += 37 + 11 * i; o.h = Math.max(40, o.h * .6); }
        const before = JSON.stringify(C), L = posterLayout(C); return { det: B(L.scene), open: B(scene), untouched: JSON.stringify(C) === before, items: p.sections.map(x => (x.items || []).length) }; }, boxesOf);
      return { pass: r.untouched && same(r.det, r.open, .5) && r.items.some(n => n > 0), got: r };
    });
    await step('A4. The open figure is untouched by a detached layout and check: its figure, undo and redo stacks, saved state, drawing and Poster check are the same before and after, and no detached page is left in the document', async () => {
      const r = await ev(() => { const st = () => ({ sc: JSON.stringify(scene), h: hist.length, f: fut.length, ls: lastSaved, n: document.querySelector('#content').children.length, html: document.querySelector('#content').innerHTML.length, sel: [...sel].join(',') });
        const chk = () => posterCheck().map(r => r.kind + ':' + r.msg).join('|');
        const a = st(), ca = chk(), C = JSON.parse(JSON.stringify(scene)); C.poster.cols = 2; const L = posterLayout(C, { check: true }); const b = st(), cb = chk();
        return { same: JSON.stringify(a) === JSON.stringify(b), checkSame: ca === cb, left: document.querySelectorAll('[data-pst-dx]').length, cols: L.cols && L.cols.length, rows: (L.rows || []).length, dx: PST_DX === null }; });
      return { pass: r.same && r.checkSame && !r.left && r.cols === 2 && r.dx, got: r };
    });
    await step('A5. The Poster check on a detached copy: posterCheck(undefined, copy) finds the made-up faults put into the copy only (a header wider than its box, text under 24 pt at print size, low contrast of a header on its strip, an element off the page), its rows carry no buttons, and the open figure’s check has none of them', async () => {
      const r = await ev(() => { const C = JSON.parse(JSON.stringify(scene)), p = posterOf(C), g = id => C.objects.find(o => o.id === id), s0 = g(p.sections[0].el), s1 = g(p.sections[1].el);
        s0.title = 'A made-up header that is far too long to fit in one narrow column of this poster'; s1.size = 8; s1.text = 'Made-up small text.'; s1.titleFill = '#ffffff'; s1.titleColor = '#f4f4f4';
        C.objects.push({ id: 'zzoff1', type: 'text', x: C.w + 500, y: 100, s: 1, r: 0, text: 'Made-up parked text', size: 60 });
        const R = posterCheck(undefined, C), O = posterCheck(), has = (L, kind, re, id) => L.some(x => x.kind === kind && re.test(x.msg) && (!id || x.id === id));
        return { wide: has(R, 'text', /wider than its box/, s0.id), small: has(R, 'text', /under 24 pt/, s1.id), colors: has(R, 'colors', /contrast/, s1.id), off: has(R, 'offpage', /Outside the page/, 'zzoff1'), noAct: R.every(x => x.act === null),
          openClean: !has(O, 'text', /far too long/) && !O.some(x => x.id === 'zzoff1'), rows: R.map(x => x.kind + ': ' + x.msg.slice(0, 70)) }; });
      return { pass: r.wide && r.small && r.colors && r.off && r.noAct && r.openClean, got: r };
    });
    await step('A5b. The detached page is drawn from the copy’s own poster field, not the open figure’s (review): a header font set only in the copy (smart.headFont) is the font its section headers are drawn in, and the open figure’s drawing does not have it', async () => {
      const r = await ev(() => { const C = JSON.parse(JSON.stringify(scene)); posterOf(C).smart.headFont = 'Courier New, Courier, monospace';
        const det = pstDetached(C, D => { pstDxDraw(); return D.C.innerHTML.includes('Courier New'); }), open = document.querySelector('#content').innerHTML.includes('Courier New'); return { det, open, ser: SER_SC === null }; });
      return { pass: r.det && !r.open && r.ser, got: r };
    });
    await step('A6. Refusals: posterLayout and posterCheck’s detached form refuse the open figure itself and a figure that is no poster, with a plain error, and change nothing', async () => {
      const r = await ev(() => { const a = JSON.stringify(scene), errs = []; for (const f of [() => posterLayout(scene), () => posterLayout({ version: 4, w: 900, h: 900, objects: [] }), () => pstDetached(scene, () => 1)]) { try { f(); errs.push('no error'); } catch (e) { errs.push(String(e.message)); } }
        return { errs, same: JSON.stringify(scene) === a, left: document.querySelectorAll('[data-pst-dx]').length }; });
      return { pass: r.errs.every(e => /not the open one/.test(e)) && r.same && !r.left, got: r };
    });
  }
};

// ---------- Part B: the builder (item 108, phase 2), as a person uses it ----------
module.exports.partB = async (page, t, H) => {
  const { step, ev, wait, until, RT, P, openTab, home, DATA } = H;
  const TD = 'lab/poster-layouts', LS = () => { try { return fs.readdirSync(path.join(DATA, TD)).filter(n => /\.json$/.test(n)).sort(); } catch (e) { return []; } };
  const B = P + ' [data-ptb]';
  const tpls = async () => { await home(); await openTab('posters'); for (let i = 0; i < 3 && await page.locator(P + ' [data-wall-back]').count() && !(await page.locator(P + ' [data-wall-of="postertpl"]').count()); i++) { await page.click(P + ' [data-wall-back] >> nth=0'); await wait(400); }
    if (!(await page.locator(P + ' [data-wall-of="postertpl"]').count())) { await page.click(P + ' [data-act="my-template"]'); } await page.waitForSelector(P + ' [data-wall-of="postertpl"]'); await wait(600); };
  const alt = () => ev(() => [...document.querySelectorAll('[data-ptb="alt"] li')].map(l => l.textContent));
  const secs = () => ev(() => [...document.querySelectorAll('[data-ptb-sec] [data-ptb="name"]')].map(l => l.textContent));
  const pick = async (k, v) => { await page.selectOption(`[data-ptb-k="${k}"]`, v); await wait(700); };
  const typeNum = async (k, v) => { await page.fill(`[data-ptb-k="${k}"]`, String(v)); await page.press(`[data-ptb-k="${k}"]`, 'Enter'); await page.locator(`[data-ptb-k="${k}"]`).evaluate(e => e.dispatchEvent(new Event('change', { bubbles: true }))); await wait(700); };
  const setColor = async (k, v) => { await page.locator(`[data-ptb-k="${k}"]`).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v); await wait(700); };
  const hscroll = () => ev(() => { const m = document.querySelector('#hmMain') || document.scrollingElement; return Math.max(document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth, m.scrollWidth - m.clientWidth); });
  const menu = async (id, label) => { const c = P + ' [data-wall-of="postertpl"] .hmc[data-wall-id="' + id + '"]'; await page.hover(c); await page.click(c + ' .hmmore'); await page.waitForSelector('#ctxMenu button'); await page.click('#ctxMenu button:has-text("' + label + '")'); };
  let saved = '';

  await step('B1. My poster templates has a New card “New template…”; it opens the builder: Page, Columns, Sections, Bands, Type and color as labeled form controls, a live preview laid out by the smart layout with a text alternative listing the columns and sections, and the Poster check under it', async () => {
    await page.setViewportSize({ width: 1366, height: 900 }); await tpls();
    const news = await ev(() => [...document.querySelectorAll('.sdt[data-tab="posters"] [data-wall-newb], .sdt[data-tab="posters"] [data-wall-new]')].map(b => b.textContent.trim()));
    await page.click(P + ' [data-act="tpl-new"]'); await page.waitForSelector('[data-ptb="sheet"]'); await wait(800);
    const r = await ev(() => { const F = document.querySelector('[data-ptb="form"]'), unl = [...F.querySelectorAll('input,select')].filter(i => !(i.labels && i.labels.length) && !i.getAttribute('aria-label')).map(i => i.outerHTML.slice(0, 80));
      return { legends: [...F.querySelectorAll('legend')].map(l => l.textContent), unlabeled: unl, sheet: !!(document.querySelector('[data-ptb="sheet"]').shadowRoot || {}).querySelector && !!document.querySelector('[data-ptb="sheet"]').shadowRoot.querySelector('svg'), desc: document.querySelector('[data-ptb="sheet"]').getAttribute('aria-describedby'), check: document.querySelector('[data-ptb="check"] h3').textContent, title: document.querySelector('[data-ptb="title"]').textContent }; });
    const a = await alt(); await t.shot('bld-new');
    return { pass: news.some(x => /New template/.test(x)) && r.legends.join('|') === 'Page|Columns|Sections|Bands|Type and color' && !r.unlabeled.length && r.sheet && r.desc === 'ptb-alt' && a.length === 3 && a.every(x => /^Column \d: /.test(x)) && /Poster check/.test(r.check), got: { news, r, a } };
  });
  await step('B2. Columns: 2 columns relays the preview into 2 columns at once; Undo brings 3 back, Redo 2 again (also Ctrl+Z / Ctrl+Y)', async () => {
    await pick('cols', '2'); const a2 = await alt(); await page.click('[data-ptb="undo"]'); await wait(700); const a3 = await alt(); await page.click('[data-ptb="redo"]'); await wait(700); const a4 = await alt();
    await page.focus('[data-ptb-k="cols"]'); await page.keyboard.press('Control+z'); await wait(700); const a5 = await alt(); await page.keyboard.press('Control+y'); await wait(700); const a6 = await alt();
    return { pass: a2.length === 2 && a3.length === 3 && a4.length === 2 && a5.length === 3 && a6.length === 2, got: { a2, a3, a4, a5, a6 } };
  });
  await step('B3. Sections: + Add section adds a Discussion box (it shows in the preview); Alt+Up on its row moves it up, the Move up button too; × removes Contact; the order is the preview’s reading order', async () => {
    const s0 = await secs(); await page.selectOption('#ptb-add-role', 'discussion'); await page.click('[data-ptb="add"]'); await wait(800); const s1 = await secs();
    await page.focus('[data-ptb-sec="discussion"] [data-ptb-k="up"]'); await page.keyboard.press('Alt+ArrowUp'); await wait(800); const s2 = await secs();
    const fk = await ev(() => { const a = document.activeElement; return a && a.closest('[data-ptb-sec]') && a.closest('[data-ptb-sec]').dataset.ptbSec; });
    await page.click('[data-ptb-sec="discussion"] [data-ptb-k="up"]'); await wait(800); const s3 = await secs();
    const cid = await ev(() => { const r = [...document.querySelectorAll('[data-ptb-sec]')].find(r => /Contact/.test(r.textContent)); return r && r.dataset.ptbSec; });
    await page.click(`[data-ptb-sec="${cid}"] [data-ptb-k="remove"]`); await wait(800); const s4 = await secs(); const a = (await alt()).join(' | ');
    const n = s1.indexOf('Discussion');
    return { pass: s1.length === s0.length + 1 && n === s1.length - 1 && s2.indexOf('Discussion') === n - 1 && fk === 'discussion' && s3.indexOf('Discussion') === n - 2 && !s4.includes('Contact') && /Discussion/.test(a) && !/Contact/.test(a), got: { s0, s1, s2, s3, s4, a, fk } };
  });
  await step('B4. Bands: a taller head (the title band follows), two logos, a colored foot band; the preview’s description names them', async () => {
    const h0 = await ev(() => +document.querySelector('[data-ptb-k="head"]').value); await typeNum('head', h0 + 40); const h1 = await ev(() => +document.querySelector('[data-ptb-k="head"]').value);
    await pick('logos', 'two'); await page.check('#ptb-foot-band'); await wait(800);
    const d = await ev(() => document.querySelector('[data-ptb="alt"]').textContent);
    return { pass: Math.abs(h1 - (h0 + 40)) <= 1 && /logos: two/.test(d) && /foot band/.test(d) && await page.locator('[data-ptb-k="foot-color"]').count() === 1, got: { h0, h1, d } };
  });
  await step('B5. Type and color: a header strip color and a header size of 110 pt for every section box; the Poster check under the preview names the cut-off “Take-home message” header as wider than its box (as the screenshot shows it), and Save stays available (the check never blocks)', async () => {
    await setColor('strip', '#2b7a4b'); await typeNum('head-size', 110);
    const r = await ev(() => ({ rows: [...document.querySelectorAll('[data-ptb="check"] li')].map(l => l.dataset.kind + ': ' + l.textContent.slice(0, 90)), save: !document.querySelector('[data-ptb="save"]').disabled }));
    await t.shot('bld-edited');
    return { pass: r.rows.some(x => /Take-home message/.test(x) && /wider than its box/.test(x)) && r.save, got: r };
  });
  await step('B6. Save asks for a name (a new template) and writes lab/poster-layouts/made-up-two-columns.json: format 1, 2 columns, sections without items in the builder’s order, the strip color and header size, two logos, a foot band, no source file named', async () => {
    await typeNum('head-size', 40);
    await page.click('[data-ptb="save"]'); await page.waitForSelector('#akIn'); await page.fill('#akIn', 'Made-up two columns'); await page.click('#akOk'); await wait(1500);
    saved = TD + '/made-up-two-columns.json'; const f = JSON.parse(RT(saved)), sc = f.scene, p = sc.poster, g = id => sc.objects.find(o => o.id === id), S = p.sections.map(x => g(x.el));
    const title = await ev(() => document.querySelector('[data-ptb="title"]').textContent);
    return { pass: f.silicodraw === 'poster-template' && f.format === 1 && f.name === 'Made-up two columns' && !('from' in f) && p.cols === 2 && p.sections.every(x => !('items' in x)) && p.sections.some(x => x.role === 'discussion') && !p.sections.some(x => x.role === 'contact') && S.every(o => o.titleFill === '#2b7a4b') && sc.objects.filter(o => /^logo/.test(o.name || '')).length === 2 && sc.objects.some(o => o.name === 'foot band') && !/not saved/.test(title), got: { name: f.name, cols: p.cols, roles: p.sections.map(x => x.role), title } };
  });
  await step('B7. Back on the templates wall the card is there; its menu → Edit layout… opens the builder on it; a change, then ← asks before leaving: Cancel stays, Leave without saving goes back and the file is unchanged', async () => {
    const before = RT(saved);
    await page.click('[data-ptb="back"]'); await page.waitForSelector(P + ' [data-wall-of="postertpl"]'); await wait(800);
    await menu(saved, 'Edit layout…'); await page.waitForSelector('[data-ptb="sheet"]'); await wait(800);
    const t0 = await ev(() => document.querySelector('[data-ptb="title"]').textContent);
    await typeNum('gap', 30);
    await page.click('[data-ptb="back"]'); await page.waitForSelector('#akOk'); await page.click('#akNo'); await wait(500); const still = await page.locator('[data-ptb="form"]').count();
    await page.click('[data-ptb="back"]'); await page.waitForSelector('#akOk'); await page.click('#akOk'); await page.waitForSelector(P + ' [data-wall-of="postertpl"]'); await wait(600);
    return { pass: /^Made-up two columns$/.test(t0) && still === 1 && RT(saved) === before, got: { t0, still } };
  });
  await step('B8. Edit layout… → Save as new… keeps the original and writes a second template under the new name; Esc on an unchanged builder goes back to the templates', async () => {
    const before = RT(saved); await menu(saved, 'Edit layout…'); await page.waitForSelector('[data-ptb="sheet"]'); await wait(600);
    await pick('font', 'Georgia, serif'); await page.click('[data-ptb="save-as"]'); await page.waitForSelector('#akIn'); await page.fill('#akIn', 'Made-up serif layout'); await page.click('#akOk'); await wait(1500);
    const L1 = LS(), f2 = JSON.parse(RT(TD + '/made-up-serif-layout.json')), boxes = f2.scene.poster.sections.map(x => f2.scene.objects.find(o => o.id === x.el));
    await page.focus('[data-ptb="undo"]'); await page.keyboard.press('Escape'); await wait(800); const onWall = await page.locator(P + ' [data-wall-of="postertpl"]').count();
    return { pass: RT(saved) === before && L1.includes('made-up-serif-layout.json') && boxes.every(o => o.font === 'Georgia, serif') && onWall === 1, got: { L1, onWall } };
  });
  await step('B8b. Unsaved changes in the builder are asked about on every way out: another Home section, “Back to” the figure, the Go to dialog (Cancel stays each time); the browser’s Back and a reload ask through the browser (staying keeps the builder and its change); Leave without saving then goes, and the file is unchanged', async () => {
    const before = RT(saved); await menu(saved, 'Edit layout…'); await page.waitForSelector('[data-ptb="sheet"]'); await wait(600); await typeNum('gap', 27); await wait(300);
    const inB = () => ev(() => !!document.querySelector('[data-ptb="form"]') && HOME.on && /posters/.test(HOME.sec) && /not saved/.test(document.querySelector('[data-ptb="title"]').textContent));
    const asked = async () => { const ok = await until(() => { const m = document.querySelector('#modal'); return m && !m.hidden && !!document.querySelector('#akOk') && /Leave without saving/.test(m.textContent); }, null, 4000); if (ok) { await page.click('#akNo'); await wait(400); } return ok; };
    const R = {}; try {
    // 1. another Home section (its button in Home's navigation)
    await ev(() => { const b = [...document.querySelectorAll('#hmNav button')].find(x => !x.getAttribute('aria-current') && x.offsetParent); b.click(); }); R.section = [await asked(), await inB()];
    // 2. Back to the figure (Home's back button)
    await page.click('#hmBack'); R.back = [await asked(), await inB()];
    // 3. the Go to dialog: a Home section picked there
    await ev(() => goDialog()); await page.waitForSelector('#goQ'); await page.fill('#goQ', 'Figures'); await wait(300); await page.keyboard.press('Enter'); R.goto = [await asked(), await inB()];
    // 4. and 5. the browser's Back and a reload: the browser's own question (beforeunload); dismissed = stay
    const dl = []; const onD = d => { dl.push(d.type()); d.dismiss().catch(() => {}); }; page.on('dialog', onD);
    await page.goBack({ timeout: 4000 }).catch(() => {}); await wait(800); R.browserBack = [dl.slice(), await inB()];
    await page.reload({ timeout: 4000 }).catch(() => {}); await wait(800); R.reload = [dl.slice(), await inB()];
    page.off('dialog', onD);
    // Leave without saving: goes (to the other section), nothing written
    await ev(() => { const b = [...document.querySelectorAll('#hmNav button')].find(x => !x.getAttribute('aria-current') && x.offsetParent); window.__sec = b.textContent; b.click(); });
    await page.waitForSelector('#akOk'); await page.click('#akOk'); await wait(800); R.left = await ev(() => !/posters/.test(HOME.sec) && !document.querySelector('[data-ptb="form"]'));
    // back on Posters: the templates, not the dropped change
    await openTab('posters'); await wait(600); R.after = await ev(s => !!document.querySelector(s + ' [data-wall-of="postertpl"]') && !document.querySelector('[data-ptb="form"]'), P);
    } catch (e) { R.error = String(e.message || e).slice(0, 300); R.modal = await ev(() => { const m = document.querySelector('#modal'); return m && !m.hidden ? m.textContent.slice(0, 200) : ''; }); await ev(() => { try { closeModal(); } catch (e) {} }); return { pass: false, got: R }; }
    const ok2 = k => R[k][0] === true && R[k][1] === true, bu = k => R[k][0].filter(x => x === 'beforeunload').length;
    return { pass: ok2('section') && ok2('back') && ok2('goto') && bu('browserBack') >= 1 && R.browserBack[1] && bu('reload') >= 2 && R.reload[1] && R.left && R.after && RT(saved) === before, got: R };
  });
  await step('B8c. Nothing runs under a Home that did not close: with a change in the builder, Page settings (a command that closes Home, then opens the page panel) and fig.home(false, then) ask; Stay keeps the builder and runs nothing; a question replaced by another dialog is asked again on the next way out, never refused unseen; Leave closes Home and then opens Page settings; the file is unchanged; with nothing unsaved, both run at once in the same tick as before', async () => {
    const before = RT(saved), R = {};
    const visQ = () => ev(() => { const m = document.querySelector('#modal'); return !!m && !m.hidden && !!document.querySelector('#akOk') && /Leave without saving/.test(m.textContent); });
    try {
      await openTab('posters'); await wait(500); await menu(saved, 'Edit layout…'); await page.waitForSelector('[data-ptb="sheet"]'); await wait(600); await typeNum('gap', 29); await wait(300);
      await ev(() => { window.__ps = 0; pageSettings(); }); await wait(300); R.psAsked = await visQ(); await page.click('#akNo'); await wait(400);
      R.psStay = await ev(() => HOME.on && !!document.querySelector('[data-ptb="form"]') && !(document.activeElement && document.activeElement.id === 'cw'));
      await ev(() => { window.__n = 0; fig.home(false, () => { window.__n++; }); }); await wait(300); R.fhAsked = await visQ(); await page.click('#akNo'); await wait(400); R.fhStay = await ev(() => window.__n === 0 && HOME.on);
      // a question that another dialog replaced: the next way out asks again (not refused unseen)
      await ev(() => pageSettings()); await wait(300); await ev(() => goDialog()); await wait(300); R.replaced = !(await visQ());
      await ev(() => { try { closeModal(); } catch (e) {} }); await wait(200); await page.click('#hmBack'); await wait(300); R.askedAgain = await visQ(); await page.click('#akNo'); await wait(400);
      // Leave: Home closes, then the page panel opens with its width field focused
      await ev(() => pageSettings()); await wait(300); await page.click('#akOk'); await wait(700);
      R.left = await ev(() => !HOME.on && !!document.activeElement && document.activeElement.id === 'cw');
      R.same = RT(saved) === before;
      // nothing unsaved: at once, in the same tick
      await ev(() => homeShow('tab-posters')); await wait(800);
      R.clean = await ev(() => { pageSettings(); return !HOME.on; }); await wait(300); R.cleanFocus = await ev(() => !!document.activeElement && document.activeElement.id === 'cw');
      await ev(() => homeShow('tab-posters')); await wait(800);
      R.cleanThen = await ev(() => { let n = 0; fig.home(false, () => { n++; }); return n === 1 && !HOME.on; });
      await home(); await openTab('posters'); await wait(500); await page.click(P + ' .hmgrid [data-act="my-template"]'); await page.waitForSelector(P + ' [data-wall-of="postertpl"]'); await wait(600);   // back where B9 starts
    } catch (e) { R.error = String(e.message || e).slice(0, 300); await ev(() => { try { closeModal(); } catch (x) {} }); return { pass: false, got: R }; }
    return { pass: R.psAsked && R.psStay && R.fhAsked && R.fhStay && R.replaced && R.askedAgain && R.left && R.same && R.clean && R.cleanFocus && R.cleanThen, got: R };
  });
  await step('B8d. A question replaced by the Go to dialog and then settled late does not reset the new question: with a change in the builder, Page settings asks, Go to replaces the question, picking Figures there closes it (which settles the first question as Cancel) and asks again; after that settles, Home still knows a question is open, so one more way out keeps the same question in sight instead of replacing it; Leave without saving then goes and the file is unchanged', async () => {
    const before = RT(saved), R = {};
    const visQ = () => ev(() => { const m = document.querySelector('#modal'); return !!m && !m.hidden && !!document.querySelector('#akOk') && /Leave without saving/.test(m.textContent); });
    try {
      await menu(saved, 'Edit layout…'); await page.waitForSelector('[data-ptb="sheet"]'); await wait(600); await typeNum('gap', 31); await wait(300);
      await ev(() => pageSettings()); await wait(300); R.first = await visQ();
      await ev(() => goDialog()); await page.waitForSelector('#goQ'); await page.fill('#goQ', 'Figures'); await wait(300); await page.keyboard.press('Enter'); await wait(500);
      R.second = await visQ();
      R.state = await ev(() => { const k = document.querySelector('#akOk'); if (k) k.dataset.fu = 'b'; const asking = HOME.asking, kept = homeLeaveOk(() => {}) === false; const k2 = document.querySelector('#akOk'); return { asking, kept, same: !!k2 && k2.dataset.fu === 'b' }; });
      await wait(300); R.still = await visQ() && await ev(() => HOME.on && !!document.querySelector('[data-ptb="form"]'));
      await page.click('#akOk'); await wait(800); R.left = await ev(() => !/posters/.test(HOME.sec) && !document.querySelector('[data-ptb="form"]') && !HOME.asking);
      R.same = RT(saved) === before;
      await tpls();   // back where B9 starts (the templates wall)
    } catch (e) { R.error = String(e.message || e).slice(0, 300); await ev(() => { try { closeModal(); } catch (x) {} }); return { pass: false, got: R }; }
    return { pass: R.first && R.second && R.state.asking === true && R.state.kept && R.state.same && R.still && R.left && R.same, got: R };
  });
  await step('B9. A poster started from the saved template (its card → New poster from it) is laid out at first open exactly as the builder’s preview showed it (the same section boxes within 0.5 px)', async () => {
    const tpl = JSON.parse(RT(saved)).scene;
    const want = await ev(sc => { const L = posterLayout(sc), p = posterOf(L.scene); return p.sections.map(x => { const o = L.scene.objects.find(q => q.id === x.el); return [x.role, Math.round(o.x * 2) / 2, Math.round(o.y * 2) / 2, Math.round(o.w * 2) / 2, Math.round(o.h * 2) / 2]; }); }, tpl);
    await page.click(P + ' [data-wall-of="postertpl"] .hmc[data-wall-id="' + saved + '"] .hmopen, ' + P + ' [data-wall-of="postertpl"] .hmc[data-wall-id="' + saved + '"]'); await page.waitForSelector('[data-ptt="title"]');
    await page.fill('[data-ptt="title"]', 'Made-up plants in two light regimes'); await page.fill('[data-ptt="file"]', 'made-up-plants');
    await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-plants.json'), { timeout: 30000 }), page.click('[data-ptt="create"]')]);
    await page.waitForFunction(() => window.fig && FILE === 'made-up-plants.json' && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === 'made-up-plants.json'), null, { timeout: 30000 }); await wait(1500);
    const got = await ev(() => { const p = posterOf(scene); return p.sections.map(x => { const o = get(x.el); return [x.role, Math.round(o.x * 2) / 2, Math.round(o.y * 2) / 2, Math.round(o.w * 2) / 2, Math.round(o.h * 2) / 2]; }); });
    const ok = want.length === got.length && want.every((w, i) => w[0] === got[i][0] && [1, 2, 3, 4].every(j => Math.abs(w[j] - got[i][j]) <= .5));
    return { pass: ok, got: { want, got } };
  });
  await step('B10. Dark theme at 1366 × 900 and a narrow desktop window of 1024 × 800: the builder fits without sideways scrolling (one column below 900 px of room)', async () => {
    await page.setViewportSize({ width: 1366, height: 900 }); await ev(() => fig.prefs({ theme: 'dark' })); await tpls(); await menu(saved, 'Edit layout…'); await page.waitForSelector('[data-ptb="sheet"]'); await wait(900);
    const s1 = await hscroll(); await t.shot('bld-dark');
    await ev(() => fig.prefs({ theme: 'light' })); await page.setViewportSize({ width: 1024, height: 800 }); await wait(900);
    const s2 = await hscroll(); await t.shot('bld-1024');
    return { pass: s1 <= 1 && s2 <= 1, got: { s1, s2 } };
  });
  await step('B11. Phone (390 × 800): the builder opens view only, with one plain line and the preview, no form; nothing to save, no sideways scrolling; Edit layout… is reached from the same card menu', async () => {
    await page.setViewportSize({ width: 390, height: 800 }); await wait(400); await page.click('[data-ptb="back"]'); await wait(800);
    const ph = await ev(() => document.documentElement.classList.contains('phone'));
    await tpls(); await menu(saved, 'Edit layout…'); await page.waitForSelector('[data-ptb="sheet"]'); await wait(900);
    const r = await ev(() => ({ line: (document.querySelector('[data-ptb="phone"]') || {}).textContent || '', form: document.querySelectorAll('[data-ptb="form"]').length, save: document.querySelectorAll('[data-ptb="save"]').length }));
    const s = await hscroll(); await t.shot('bld-phone');
    await page.click('[data-ptb="back"]'); await wait(800); const back = await page.locator(P + ' [data-wall-of="postertpl"]').count();
    await page.setViewportSize({ width: 1366, height: 900 }); await wait(400);
    return { pass: /needs a wider window/.test(r.line) && !r.form && !r.save && s <= 1 && back === 1, got: { ph, r, s, back } };
  });
  await step('C1. Posters wall → a poster’s menu → Save layout as a template…: the form shows the Poster check of the template (with its prompts, at print size) and Save template stays available', async () => {
    await home(); await openTab('posters'); for (let i = 0; i < 3 && await page.locator(P + ' [data-wall-back]').count(); i++) { await page.click(P + ' [data-wall-back] >> nth=0'); await wait(400); }
    await page.waitForSelector(P + ' [data-wall-of="posters"]'); await wait(600);
    const c = P + ' [data-wall-of="posters"] .hmc[data-wall-id="made-up-groups.json"]'; await page.hover(c); await page.click(c + ' .hmmore'); await page.waitForSelector('#ctxMenu button'); await page.click('#ctxMenu button:has-text("Save layout as a template")');
    await page.waitForSelector('[data-ptt="check"]'); await wait(400);
    const r = await ev(() => ({ text: document.querySelector('[data-ptt="check"]').textContent.slice(0, 300), save: !!document.querySelector('[data-ptt="save"]') && !document.querySelector('[data-ptt="save"]').disabled, label: [...document.querySelectorAll('.pst-l')].map(l => l.textContent).includes('Poster check') }));
    await t.shot('bld-saveform-check'); await page.click('[data-ptt="cancel"]'); await wait(500);
    return { pass: /to look at/i.test(r.text) && /never stops you from saving/.test(r.text) && r.save && r.label, got: r };
  });
};
