// Figures placed live in a poster (item 83, first version: they follow their file and are not edited in place): a click-through check for the checks'
// runner (shot.js), on a fresh, empty figures folder:
//   rm -rf <scratch>/figures; NOTAB=1 W=1366 H=768 PORT=8946 node shot.js figures tests/tabs/posters/check-figures.js
// It writes its own made-up figures and proves, as a person would use it (README.md beside it lists each step): My things lists the plain figures with
// a picture (never the poster, another poster or a presentation) and its search finds them; a click and a drag place one (a drawing whose source is the
// figure's file, a link token recorded for this poster; with smart layout the drop joins the section under the pointer in one undo step and takes the
// column's width, its shape kept); the placement follows its file when that figure is saved in another window and when the poster opens again;
// a double-click opens the figure's own file (the poster saved first); a figure that would contain the poster is refused, and one that turned into a
// loop draws a plain placeholder; a missing file keeps the last drawing with a plain note; a copy of the poster asks before following; SVG, PNG, PDF,
// TIFF and Home's thumbnail show the placed figure's content (vectors in SVG and PDF). The result: {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('figures-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8'), WT = (p, j) => fs.writeFileSync(path.join(DATA, p), typeof j === 'string' ? j : JSON.stringify(j));
  const ready = (f, pg) => (pg || page).waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async (f, pg) => { pg = pg || page; await pg.goto(`http://localhost:${t.PORT}/?file=${encodeURIComponent(f)}&tabdev=1`, { waitUntil: 'load' }); await ready(f, pg); await pg.waitForTimeout(700); };
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  const settled = () => until(() => { const d = [...document.querySelectorAll('#things .pth-k')]; return d.length && d.every(x => !/Reading…/.test(x.textContent)); }, null, 30000);
  const figItems = () => page.$$eval('#things .pth-k[data-kind="figures"] .pth-it', L => L.map(i => ({ id: i.dataset.thing, name: i.querySelector('.pth-nm').textContent, pv: !!i.querySelector('.pth-pv').shadowRoot })));
  const objs = () => ev(() => fig.get().objects);
  const placed = () => ev(() => fig.get().objects.filter(o => o.type === 'custom' && typeof o.source === 'string' && /\.json$/.test(o.source) && !o.source.includes('/')));
  const linkOk = (id, src) => ev(([id, s]) => SiliCoDrawTabs.links.state(fig.get().objects.find(o => o.id === id), 'posters', s), [id, src]);
  const toClient = (X, Y) => ev(([X, Y]) => { const m = svg.getScreenCTM(); return { x: m.a * X + m.c * Y + m.e, y: m.b * X + m.d * Y + m.f }; }, [X, Y]);
  const sectionOf = role => ev(r => { const p = posterOf(scene), x = (p.sections || []).find(s => s.role === r), o = x && fig.get().objects.find(q => q.id === x.el); return x && o ? { id: x.id, el: x.el, x: o.x, y: o.y, w: o.w * (o.s || 1), pad: (o.pad == null ? 16 : +o.pad) * (o.s || 1) } : null; }, role);
  const itemsOf = id => ev(i => { const x = (posterOf(scene).sections || []).find(s => s.id === i); return x ? (x.items || []).map(i => i.el) : null; }, id);
  const panelText = id => ev(id => { fig.select([id]); buildPanel(); const P = document.querySelector('#props'); return P ? P.textContent : ''; }, id);
  const caught = () => ev(() => [...document.querySelectorAll('.sdt-catch .sdt-catch-l')].map(x => x.textContent).join(' | '));
  async function dropOn(sel, X, Y) {   // as check-things.js: the drag events a browser sends, dispatched in the page
    const c = await toClient(X, Y);
    return ev(([sel, x, y]) => {
      const it = document.querySelector(sel), st = document.querySelector('#stage'), dt = new DataTransfer(), o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: x, clientY: y };
      const r = it.getBoundingClientRect(); it.dispatchEvent(new DragEvent('dragstart', Object.assign({}, o, { clientX: r.left + 10, clientY: r.top + 10 })));
      const tgt = document.elementFromPoint(x, y) || st; tgt.dispatchEvent(new DragEvent('dragenter', o)); const over = new DragEvent('dragover', o); tgt.dispatchEvent(over);
      const dropped = over.defaultPrevented && tgt.dispatchEvent(new DragEvent('drop', o)) === false; it.dispatchEvent(new DragEvent('dragend', o));
      return { over: over.defaultPrevented, dropped };
    }, [sel, c.x, c.y]);
  }
  page.setDefaultTimeout(15000);
  const POSTER = 'figs-poster.json', A = 'figs-a.json', B = 'figs-b.json', C = 'figs-c.json', DECK = 'figs-deck.json', OTHER = 'figs-other-poster.json', COPY = 'figs-poster-copy.json';
  const BLUE = '#123abc';   // a color only figure A has: found in every export (PDF: 0.071 0.227 0.737 rg)
  const figA = v => ({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'r1', type: 'shape', kind: 'rect', x: 400, y: 450, w: 600, h: 600, fill: BLUE, stroke: 'none', sw: 0 }, { id: 't1', type: 'text', x: 1100, y: 450, text: 'Made-up figure A, version ' + v, size: 60 }] });
  const figB = extra => ({ version: 4, w: 1200, h: 1200, bg: '#ffffff', objects: [{ id: 't1', type: 'text', x: 600, y: 600, text: 'Made-up figure B', size: 80, anchor: 'middle' }].concat(extra || []) });
  const into = src => ({ id: 'pf1', type: 'custom', x: 300, y: 300, s: 0.2, r: 0, w: 1600, h: 900, svg: '<g transform="translate(-800,-450)"><rect width="1600" height="900" fill="#eeeeee"/></g>', source: src });   // a placed figure as a file holds it (made up)

  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('figures-error-end').catch(() => {}); }
  S.push({ name: 'no uncaught error in the page', pass: !perr.length, got: perr.slice(0, 4) });
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    await page.setViewportSize({ width: 1366, height: 768 });
    WT(A, figA(1)); WT(B, figB());
    WT(DECK, { version: 4, w: 1600, h: 900, bg: '#ffffff', slides: [{ objects: [{ id: 't1', type: 'text', x: 200, y: 200, text: 'A made-up deck', size: 30 }] }, { objects: [] }] });
    await go(A);
    // a poster made with New poster (A0, the template, smart layout), and a copy of it on disk as a second poster
    await openTab('posters'); await page.click('.sdt[data-tab="posters"] [data-wall-empty] [data-wall-newb="0"]').catch(() => page.click('.sdt[data-tab="posters"] [data-act="new-poster"]'));
    await page.waitForSelector('[data-pw="size"]'); await page.fill('[data-pw="title"]', 'A made-up poster of figures'); await page.fill('[data-pw="name"]', 'figs-poster');
    await Promise.all([page.waitForURL(u => String(u).includes('file=' + POSTER), { timeout: 30000 }), page.click('[data-pw="create"]')]);
    await ready(POSTER); await until(() => document.documentElement.classList.contains('pst-things'), null, 15000);
    WT(OTHER, RT(POSTER)); await page.reload({ waitUntil: 'load' }); await ready(POSTER); await until(() => document.documentElement.classList.contains('pst-things'), null, 15000); await settled(); await wait(800);

    // ---------- 1. the list ----------
    await step('My things has a Figures kind: the plain figures A and B with a picture each, never this poster, another poster or a presentation; the pane says a placed figure follows its file', async () => {
      const L = await figItems(), ids = L.map(i => i.id), foot = await ev(() => document.querySelector('#things [data-pth="figures"]').textContent);
      await t.shot('figures-pane');
      return { pass: ids.includes(A) && ids.includes(B) && L.filter(i => i.id === A || i.id === B).every(i => i.pv) && !ids.includes(POSTER) && !ids.includes(OTHER) && !ids.includes(DECK) && /follows it/.test(foot), got: { ids, foot } };
    });
    await step('the search finds a figure by its name ("figs-a" leaves figure A only)', async () => {
      await page.fill('#things .pth-q', 'figs-a'); await wait(250); const L = await figItems(); await page.fill('#things .pth-q', ''); await wait(250);
      return { pass: L.length === 1 && L[0].id === A, got: L };
    });
    // ---------- 2. click ----------
    let aId = '';
    await step('a click on figure A places it: a drawing whose source is its file, drawn as vectors from it (its text and color), with a link token recorded for this poster', async () => {
      const before = (await objs()).map(o => o.id);
      await page.click('#things .pth-it[data-kind="figures"][data-thing="' + A + '"]'); await until(b => fig.get().objects.some(o => o.type === 'custom' && o.source === 'figs-a.json' && !b.includes(o.id)), before, 15000); await wait(600);
      const o = (await placed()).find(x => x.source === A && !before.includes(x.id)); aId = o && o.id;
      return { pass: !!o && /Made-up figure A, version 1/.test(o.svg) && o.svg.toLowerCase().includes(BLUE) && /SiliCoDraw placed figure, version [0-9a-f]{16}/.test(o.svg) && !/<image|<script|on\w+=/i.test(o.svg) && (await linkOk(aId, A)) === 'ok', got: o && { source: o.source, s: o.s, w: o.w, h: o.h, len: o.svg.length } };
    });
    await step('its panel says it shows the figure and follows its file, that it is not edited here, and offers Open the figure', async () => {
      const T = await panelText(aId); await ev(() => { fig.select([]); buildPanel(); });
      return { pass: /Placed figure/.test(T) && /follows its file/.test(T) && /not edited here/.test(T) && /Open the figure/.test(T), got: T.slice(0, 400) };
    });
    // ---------- 3. drag into a section ----------
    let bId = '';
    await step('a drag of figure B onto the Results section places it there: it joins Results in one undo step and takes the column\'s inner width, its shape kept', async () => {
      const R = await sectionOf('results'), before = (await objs()).map(o => o.id), h0 = await ev(() => hist.length);
      await dropOn('#things .pth-it[data-kind="figures"][data-thing="' + B + '"]', R.x, R.y);
      await until(b => fig.get().objects.some(o => o.type === 'custom' && o.source === 'figs-b.json' && !b.includes(o.id)), before, 15000); await wait(1200);
      const o = (await placed()).find(x => x.source === B && !before.includes(x.id)); bId = o && o.id;
      const its = await itemsOf(R.id), h1 = await ev(() => hist.length), b = await ev(id => { const r = bbox(id); return r && { w: r.w, h: r.h }; }, bId), R2 = await sectionOf('results');
      return { pass: !!o && its.includes(bId) && h1 === h0 + 1 && Math.abs(b.w - (R2.w - 2 * R2.pad)) < 3 && Math.abs(b.w / b.h - 1) < 0.02 && (await linkOk(bId, B)) === 'ok', got: { its, h0, h1, b, inner: R2.w - 2 * R2.pad } };
    });
    // ---------- 4. it follows its file ----------
    await step('figure A saved in another window (the editor, a text changed): the poster\'s placement is drawn again at once, with a lasting note and Undo', async () => {
      const p2 = await page.context().newPage(); await go(A, p2);
      await p2.evaluate(() => { fig.update('t1', { text: 'Made-up figure A, version 2' }); }); await p2.evaluate(() => flushSave()); await p2.waitForTimeout(400);
      const ok = await until(id => /version 2/.test((fig.get().objects.find(o => o.id === id) || {}).svg || ''), aId, 15000);
      await p2.close(); const note = await caught();
      return { pass: ok && /figs-a/.test(note) && /redrawn from its file/.test(note), got: { ok, note } };
    });
    await step('figure A changed on disk while the poster is closed: opened again, the poster shows the new version and says so; a save made nothing else change', async () => {
      await ev(() => flushSave()); WT(A, figA(3)); await page.reload({ waitUntil: 'load' }); await ready(POSTER);
      const ok = await until(id => /version 3/.test((fig.get().objects.find(o => o.id === id) || {}).svg || ''), aId, 15000); await wait(400);
      return { pass: ok && /as the poster opened/.test(await caught()), got: { ok, note: await caught() } };
    });
    // ---------- 5. exports and thumbnails ----------
    await step('the exports draw it: the SVG holds its text and color as vectors, the PNG and the TIFF show its color where it sits, the PDF fills with its color as a vector, PowerPoint has it as a picture, Home\'s thumbnail draws it', async () => {
      await ev(() => flushSave());
      const r = await ev(async ([id, blue]) => {
        const out = {}, o = fig.get().objects.find(x => x.id === id), b = bbox(id);
        const sv = await svgString({}); out.svg = sv.includes('Made-up figure A, version 3') && sv.toLowerCase().includes(blue) && !/<image[^>]+figs-a/.test(sv);
        // a point inside its blue square: the square is the left part of figure A (x 100..700 of 1600, y 150..750 of 900)
        const px = b.x + b.w * (400 / 1600), py = b.y + b.h * (450 / 900), W = 600, k = W / scene.w, X = Math.round(px * k), Y = Math.round(py * k);
        const pn = await makePng(W, 96, {}), im = new Image(); im.src = URL.createObjectURL(new Blob([pn.bytes], { type: 'image/png' })); await im.decode();
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); out.png = [...x.getImageData(X, Y, 1, 1).data].slice(0, 3);
        const tf = await makeTiff(W, 96, {}), T = await tiffDecode(new Uint8Array(await tf.blob.arrayBuffer())); out.tif = T && T.w ? [...T.px.slice((Y * T.w + X) * 4, (Y * T.w + X) * 4 + 3)] : null;
        const pd = new Uint8Array(await (await makePdf({ mm: 200, dpi: 150 })).blob.arrayBuffer()), lat = new TextDecoder('latin1').decode(pd); let txt = '', i = 0;
        for (;;) { const s0 = lat.indexOf('stream', i); if (s0 < 0) break; if (lat.slice(s0 - 3, s0) === 'end') { i = s0 + 6; continue; } const s1 = lat[s0 + 6] === '\r' ? s0 + 8 : s0 + 7, e = lat.indexOf('endstream', s1); if (e < 0) break; let e1 = e; while (e1 > s1 && (lat[e1 - 1] === '\n' || lat[e1 - 1] === '\r')) e1--; const raw = pd.subarray(s1, e1);
          try { txt += new TextDecoder('latin1').decode(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); } catch (er) { txt += new TextDecoder('latin1').decode(raw); }
          i = e + 9; }
        out.pdf = txt.includes('0.071 0.227 0.737 rg');
        out.thumb = sceneSvg(fig.get(), 320, 450).toLowerCase().includes(blue);
        // PowerPoint: as a placed table, a picture (its SVG with a PNG beside it) of the drawing
        try { const rp = await exportPptx(), z = await unzip(await rp.blob.arrayBuffer(), n => /^ppt\/media\/.+\.svg$/.test(n)); out.pptx = { pictures: rp.pictures, blue: z.some(e => e.data && new TextDecoder().decode(e.data).toLowerCase().includes(blue)) }; } catch (e) { out.pptx = { error: String(e && e.message || e) }; }
        return out;
      }, [aId, BLUE]);
      const near = p => !!p && Math.abs(p[0] - 0x12) < 12 && Math.abs(p[1] - 0x3a) < 12 && Math.abs(p[2] - 0xbc) < 12;
      return { pass: r.svg && near(r.png) && near(r.tif) && r.pdf && r.thumb && r.pptx.blue === true && r.pptx.pictures >= 2, got: r };
    });
    // ---------- 6. not edited in place: a double-click opens its own file ----------
    await step('a double-click on the placed figure opens figure A itself in the editor (the poster saved first, the placement in its file)', async () => {
      const c = await ev(id => { const b = bbox(id), m = svg.getScreenCTM(); const X = b.x + b.w * 0.8, Y = b.y + b.h * 0.5; return { x: m.a * X + m.e, y: m.d * Y + m.f }; }, aId);
      await Promise.all([page.waitForURL(u => String(u).includes('file=' + A), { timeout: 20000 }), page.mouse.dblclick(c.x, c.y)]);
      await ready(A); const onDisk = JSON.parse(RT(POSTER)).objects.some(o => o.id === aId && o.source === A);
      return { pass: onDisk, got: { url: page.url(), onDisk } };
    });
    // ---------- 7. loops ----------
    await step('figure C contains this poster (made up): it is listed, and a click places nothing and says it would make a loop', async () => {
      WT(C, figB([into(POSTER)])); await go(POSTER); await settled(); await ev(() => SiliCoDrawTabs.use('posters')); await page.dispatchEvent('#things', 'pointerenter').catch(() => {});
      await ev(() => window.dispatchEvent(new Event('focus'))); await until(() => !!document.querySelector('#things .pth-it[data-thing="figs-c.json"]'), null, 15000);
      const n0 = (await placed()).length;
      await page.click('#things .pth-it[data-thing="' + C + '"]'); await wait(1500);
      const n1 = (await placed()).length, toast = await ev(() => (document.querySelector('#toast') || {}).textContent || '');
      return { pass: n1 === n0 && /loop/.test(toast), got: { n0, n1, toast } };
    });
    await step('figure B turns into a loop (it now holds this poster): the poster opens at once and draws B as a plain placeholder; the panel says why', async () => {
      await ev(() => flushSave()); WT(B, figB([into(POSTER)])); const t0 = Date.now();
      await page.reload({ waitUntil: 'load' }); await ready(POSTER); const ok = await until(id => /Not drawn: this figure would contain itself/.test((fig.get().objects.find(o => o.id === id) || {}).svg || ''), bId, 15000);
      const ms = Date.now() - t0, T = await panelText(bId);
      return { pass: ok && ms < 30000 && /would be a loop/.test(T), got: { ok, ms, T: T.slice(0, 300) } };
    });
    // ---------- 8. a missing file ----------
    await step('figure A renamed on disk: the poster keeps its last drawing, says once it was not found, and the panel says so plainly', async () => {
      await ev(() => flushSave()); fs.renameSync(path.join(DATA, A), path.join(DATA, 'figs-a-renamed.json'));
      await page.reload({ waitUntil: 'load' }); await ready(POSTER); await until(() => /not found/.test([...document.querySelectorAll('.sdt-catch .sdt-catch-l')].map(x => x.textContent).join(' ')), null, 15000);
      const o = (await placed()).find(x => x.id === aId), note = await caught(), T = await panelText(aId);
      return { pass: !!o && /version 3/.test(o.svg) && /figs-a/.test(note) && /not found/.test(note) && /was not found/.test(T), got: { note, T: T.slice(0, 300) } };
    });
    // ---------- 9. the trust rule ----------
    await step('a copy of the poster made on disk: its placement is not followed until the user says so (the line asks), and its drawing stays as it was', async () => {
      fs.renameSync(path.join(DATA, 'figs-a-renamed.json'), path.join(DATA, A)); WT(A, figA(4)); WT(B, figB());
      WT(COPY, RT(POSTER)); await go(COPY); await wait(1500);
      const ask = await ev(() => (document.querySelector('[data-sdt-ask]') || {}).textContent || ''), o = (await placed()).find(x => x.source === A);
      return { pass: /linked to your files/.test(ask) && /figure “figs-a”/.test(ask) && !!o && /version 3/.test(o.svg), got: { ask } };
    });
    await step('"Update from my files" on the copy: the placement gets its own token and follows (version 4)', async () => {
      await page.click('[data-sdt-ask] [data-ask="yes"]'); const ok = await until(() => fig.get().objects.some(o => o.source === 'figs-a.json' && /version 4/.test(o.svg)), null, 15000);
      const o = (await placed()).find(x => x.source === A);
      return { pass: ok && (await linkOk(o.id, A)) === 'ok', got: ok };
    });
    await followUp(aId, bId);
    await t.shot('figures-end');
  }

  // ---------- the follow-up of 2026-12-05: renames, "Choose its file…", small text and its print size, presentations ----------
  async function followUp(aId, bId) {
    const A2 = 'figs-a2.json', B2 = 'figs-b2.json', GONE = 'figs-a-gone.json', D = 'figs-d.json', E = 'figs-e.json';
    const placedIn = id => ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? { source: o.source, s: o.s, w: o.w, h: o.h, svg: o.svg } : null; }, id);
    async function renameIn(pg, from, to) {   // the File menu's Rename in an editor window (askNewName's own dialog), as a person does it
      await go(from, pg); pg.evaluate(() => menuActs.rename()).catch(() => {});
      await pg.waitForSelector('#akIn'); await pg.fill('#akIn', to.replace(/\.json$/, ''));
      await Promise.all([pg.waitForURL(u => String(u).includes('file=' + to), { timeout: 20000 }), pg.click('#akOk')]); await ready(to, pg);
    }
    const choiceIds = () => page.$$eval('#pfgChL [data-pfg-choose]', L => L.map(b => b.dataset.pfgChoose));
    const rows = id => ev(id => posterCheck().filter(r => r.id === id && r.kind === 'text').map(r => ({ msg: r.msg, acts: [].concat(r.act || []).map(a => a.label) })), id);
    await go(POSTER); await wait(800);

    await step('figure A renamed in another window (File, Rename): the open poster re-points its placement at once: its source is the new file, still followed, one undo step, a lasting note; nothing is asked', async () => {
      const p2 = await page.context().newPage(); await go(A, p2); await p2.evaluate(() => flushSave()); await wait(1500);   // (opening A may save it: the poster follows that first, a step of its own)
      const h0 = await ev(() => hist.length);
      await renameIn(p2, A, A2); await p2.close();
      const ok = await until(([id, n]) => (fig.get().objects.find(o => o.id === id) || {}).source === n, [aId, A2], 15000); await wait(500);
      const h1 = await ev(() => hist.length), note = await caught(), st = await linkOk(aId, A2), rec = await ev(() => SiliCoDrawTabs.links.read()), ask = await ev(() => !!document.querySelector('[data-sdt-ask]'));
      return { pass: ok && st === 'ok' && h1 === h0 + 1 && /renamed to “figs-a2”/.test(note) && !ask && rec.some(x => x.tab === 'posters' && x.src === A2 && x.file === POSTER) && !rec.some(x => x.src === A), got: { ok, st, h0, h1, note, ask } };
    });
    await step('figure B renamed while the poster is closed: opened again, the poster follows the new name (its source is the new file; no "not found" note)', async () => {
      await ev(() => flushSave()); await go(A2); const p2 = await page.context().newPage(); await renameIn(p2, B, B2); await p2.close();
      await go(POSTER); const ok = await until(([id, n]) => (fig.get().objects.find(o => o.id === id) || {}).source === n, [bId, B2], 15000); await wait(600);
      const note = await caught();
      return { pass: ok && (await linkOk(bId, B2)) === 'ok' && /renamed to “figs-b2”/.test(note) && !/not found/.test(note), got: { ok, note } };
    });
    await step('a placement whose file was renamed outside SiliCoDraw: the note says to choose its file, the panel offers "Choose its file…", and its list offers plain figures only; one that would make a loop is refused and nothing changes', async () => {
      await ev(() => flushSave()); fs.renameSync(path.join(DATA, A2), path.join(DATA, GONE));
      await page.reload({ waitUntil: 'load' }); await ready(POSTER); await until(() => /not found/.test([...document.querySelectorAll('.sdt-catch .sdt-catch-l')].map(x => x.textContent).join(' ')), null, 15000);
      const note = await caught(), T = await panelText(aId);
      await ev(id => { fig.select([id]); buildPanel(); }, aId); await page.click('#props button:has-text("Choose its file")');
      await page.waitForSelector('#pfgChL [data-pfg-choose]', { timeout: 15000 }); const ids = await choiceIds(); await wait(400); await t.shot('figures-choose');
      await page.click('#pfgChL [data-pfg-choose="' + C + '"]'); await until(() => /loop/.test((document.querySelector('#pfgChMsg') || {}).textContent || ''), null, 15000);
      const msg = await ev(() => document.querySelector('#pfgChMsg').textContent), still = (await placedIn(aId)).source;
      return { pass: /choose its file/i.test(note) && /Choose its file/.test(T) && ids.includes(GONE) && ids.includes(B2) && !ids.includes(POSTER) && !ids.includes(OTHER) && !ids.includes(DECK) && /loop/.test(msg) && still === A2, got: { note, ids, msg, still } };
    });
    await step('choosing the renamed file: the placement shows it and follows it (a fresh token recorded for this poster, one undo step); a save of that figure in another window redraws it', async () => {
      const h0 = await ev(() => hist.length);
      await page.click('#pfgChL [data-pfg-choose="' + GONE + '"]'); await until(() => document.querySelector('#modal').hidden, null, 15000);
      const o = await placedIn(aId), h1 = await ev(() => hist.length), st = await linkOk(aId, GONE);
      const p2 = await page.context().newPage(); await go(GONE, p2); await p2.evaluate(() => { fig.update('t1', { text: 'Made-up figure A, version 5' }); }); await p2.evaluate(() => flushSave()); await p2.waitForTimeout(400); await p2.close();
      const ok = await until(id => /version 5/.test((fig.get().objects.find(o => o.id === id) || {}).svg || ''), aId, 15000);
      return { pass: o.source === GONE && /version 4/.test(o.svg) && st === 'ok' && h1 === h0 + 1 && ok, got: { source: o.source, st, h0, h1, ok } };
    });
    // small text: figure D (no print size, 16 px text) dropped into Results takes the column's width; figure E (a print size of 600 mm) placed by hand
    WT(D, { version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 't1', type: 'text', x: 800, y: 450, text: 'Made-up small text D', size: 16, anchor: 'middle' }] });
    WT(E, { version: 4, w: 1600, h: 900, bg: '#ffffff', exportMm: 600, objects: [{ id: 't1', type: 'text', x: 800, y: 450, text: 'Made-up small text E', size: 16, anchor: 'middle' }] });
    let dId = '', eId = '';
    await step('small text inside a placed figure that fills its column: the Poster check names the placed figure, says the column sets its width, and offers "Open the figure" (not "Raise all", which cannot change a figure\'s own text)', async () => {
      await ev(() => window.dispatchEvent(new Event('focus'))); await until(d => !!document.querySelector('#things .pth-it[data-thing="' + d + '"]'), D, 15000);
      const R = await sectionOf('results'), before = (await objs()).map(o => o.id);
      await dropOn('#things .pth-it[data-kind="figures"][data-thing="' + D + '"]', R.x, R.y);
      await until(b => fig.get().objects.some(o => o.source === 'figs-d.json' && !b.includes(o.id)), before, 15000); await wait(1200);
      dId = (await placed()).find(x => x.source === D && !before.includes(x.id)).id;
      const L = await rows(dId);
      return { pass: L.length === 1 && /Text in the placed figure “figs-d” prints at [\d.]+ pt, under 24 pt/.test(L[0].msg) && /column sets its width/.test(L[0].msg) && L[0].acts.join() === 'Open the figure', got: L };
    });
    await step('figure E (a print size of 600 mm) placed by hand at a third of that: the Poster check offers "Keep its print size"; it shows E 600 mm wide on the poster (one undo step), and its row says no more than the text it has then', async () => {
      const before = (await objs()).map(o => o.id);
      await ev(() => { const p = posterOf(scene); p.smart.on = false; commit(); });   // the poster's Layout: Manual (as its switch does)
      const r = await ev(async e => (await (await SiliCoDrawTabs.use('posters')).place(e, {})), E); eId = r.id;
      const mm = await ev(() => printMm()), W = await ev(() => scene.w);
      await ev(([id, s]) => fig.update(id, { s }), [eId, +(200 * W / mm / 1600).toFixed(4)]); await wait(300);
      const L0 = await rows(eId), h0 = await ev(() => hist.length);
      await ev(id => { const r = posterCheck().find(x => x.id === id && x.kind === 'text'); [].concat(r.act).find(a => a.label === 'Keep its print size').fn(); }, eId);
      const ok = await until(([id, W, mm]) => { const o = fig.get().objects.find(x => x.id === id); return o && Math.abs(o.s * o.w * mm / W - 600) < 3; }, [eId, W, mm], 15000);
      const o = await placedIn(eId), h1 = await ev(() => hist.length), toast = await ev(() => document.querySelector('#toast').textContent);
      return { pass: L0.length === 1 && L0[0].acts.includes('Keep its print size') && ok && h1 === h0 + 1 && /shown at its print size, 600 mm wide/.test(toast) && !before.includes(eId), got: { L0, s: o.s, mmWide: o.s * o.w * mm / W, h0, h1, toast } };
    });
    await ev(() => { const p = posterOf(scene); p.smart.on = true; commit(); }); await ev(() => flushSave());

    // ---------- a presentation: the same Figures choice in its My things ----------
    await step('a presentation has My things too: hidden at first (its tab at the canvas edge shows it; the icons are not tucked); Figures lists the plain figures, never a poster or the presentation itself', async () => {
      await go(DECK); const tab = await until(() => { const t = document.getElementById('expT'); return !!t && !t.hidden && !document.documentElement.classList.contains('pst-things'); }, null, 15000);
      await page.click('#expT'); await until(() => document.documentElement.classList.contains('pst-things'), null, 15000); await settled();
      const ids = (await figItems()).map(i => i.id), tucked = await ev(() => !!PANELS.l), help = await ev(() => document.querySelector('#things .pth-help').textContent);
      await t.shot('figures-deck-pane');
      return { pass: tab && ids.includes(D) && ids.includes(B2) && !ids.includes(DECK) && !ids.includes(POSTER) && !tucked && /in this slide/.test(help), got: { tab, ids, tucked, help } };
    });
    let d1 = '', b2 = '';
    await step('a click places figure D on the slide shown, at most 80 % of the slide, followed (a token recorded); the line offers "Keep its print size", which shows it at its own size as far as the slide allows', async () => {
      await page.click('#things .pth-it[data-kind="figures"][data-thing="' + D + '"]'); await until(() => fig.get().objects.some(o => o.source === 'figs-d.json'), null, 15000); await wait(500);
      const o = (await placed()).find(x => x.source === D); d1 = o.id;
      const btn = await ev(() => [...document.querySelectorAll('#toast button')].map(b => b.textContent)), st = await linkOk(d1, D);
      await page.click('#toast button:has-text("Keep its print size")'); const ok = await until(id => Math.abs((fig.get().objects.find(x => x.id === id) || {}).s - 0.9) < 0.002, d1, 15000);
      return { pass: Math.abs(o.s - 0.8) < 0.002 && btn.includes('Keep its print size') && st === 'ok' && ok, got: { s: o.s, btn, st, ok } };
    });
    await step('figure B2 placed on slide 2 follows its file while slide 1 is shown: a save in another window redraws it there', async () => {
      await ev(() => fig.slide(2)); await wait(300);
      await page.click('#things .pth-it[data-kind="figures"][data-thing="' + B2 + '"]'); await until(() => fig.get().objects.some(o => o.source === 'figs-b2.json'), null, 15000); await wait(400);
      b2 = (await placed()).find(x => x.source === B2).id; await ev(() => fig.slide(1)); await wait(300);
      const p2 = await page.context().newPage(); await go(B2, p2); await p2.evaluate(() => { fig.update('t1', { text: 'Made-up figure B, later' }); }); await p2.evaluate(() => flushSave()); await p2.waitForTimeout(400); await p2.close();
      const ok = await until(id => /figure B, later/.test(((fig.get({ slides: true }).slides[1].objects || []).find(o => o.id === id) || {}).svg || ''), b2, 15000);
      const shown = await ev(() => fig.slide().n);
      return { pass: ok && shown === 1, got: { ok, shown } };
    });
    await step('the presentation\'s placement follows a rename inside SiliCoDraw too, on a slide that is not shown', async () => {
      await ev(() => flushSave()); const p2 = await page.context().newPage(); await renameIn(p2, D, 'figs-d2.json'); await p2.close();
      await ev(() => fig.slide(2)); await wait(200);
      const ok = await until(id => ((fig.get({ slides: true }).slides[0].objects || []).find(o => o.id === id) || {}).source === 'figs-d2.json', d1, 15000);
      return { pass: ok && /renamed to “figs-d2”/.test(await caught()), got: { ok, note: await caught() } };
    });
  }
};
