// Posters, bug round "bugpp" (2026-12-09): a click-through check for the checks' runner (shot.js), on a fresh, empty figures folder:
//   rm -rf <scratch>/bugpp; NOTAB=1 W=1366 H=768 PORT=8947 node shot.js bugpp tests/tabs/posters/check-bugpp.js
// Each step makes a poster with New poster (as a person would) and proves one fix; every step failed on the program before the round:
// 1. the A0 landscape template's QR code (in the middle of Contact) is read into Contact, so it moves with that box when the sections move;
// 2. a new print size of another orientation and "Give the page the sheet's shape" keep the sections below the title band (they started under it), and the
//    title strip stays at the top on a poster in smart layout (round fuposter; a poster in Manual layout is centered as before);
// 3. a new print size of the same shape (A0 to A1) keeps the first sections right under the head (they started far below it);
// 4. a 5-column poster's headers fit their boxes where they can, never under 24 pt; one that cannot fit is named by the Poster check.
// Every file and value is made up. The result: {pass, passed, of, steps}; screenshots bugpp-*.png.
module.exports = async (page, ctx, t) => {
  const S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('bugpp-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const P = '.sdt[data-tab="posters"]';
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  // New poster through the tab's form: size (the form's family id: f1 A0, f2 A1, ...), orientation, columns, file name
  async function make(fam, orient, cols, name) {
    await page.goto(`http://localhost:${t.PORT}/?file=zz-${t.key}.json&tabdev=1`, { waitUntil: 'load' }); await ready('zz-' + t.key + '.json'); await wait(500);
    await ev(() => SiliCoDrawTabs.show('posters')); await page.waitForSelector(P + ' [data-wall-of="posters"]'); await wait(500);
    await page.click(P + ' [data-wall-new="0"], ' + P + ' [data-wall-newb="0"]'); await page.waitForSelector('[data-pw="size"]');
    await page.selectOption('#pstSize', fam); await wait(150);
    await page.check('[data-pw="orient"] input[value="' + orient + '"]').catch(() => {}); await wait(150);   // (the form is drawn again by the change: the check reports a detached input)
    await page.selectOption('#pstCols', String(cols)); await wait(150);
    await page.fill('[data-pw="title"]', 'A made-up finding about made-up cells'); await page.fill('[data-pw="name"]', name);
    await Promise.all([page.waitForURL(u => String(u).includes('file=' + name + '.json'), { timeout: 30000 }), page.click('[data-pw="create"]')]);
    await ready(name + '.json'); await wait(1500);
  }
  // where the section boxes are against everything that is in no section (the head, the foot, free things): the overlaps, and the boxes off the page
  const geo = () => ev(() => {
    const p = posterOf(scene), M = svg.getScreenCTM().inverse(), bb = o => { const b = bboxM(o.id, M); return b && { x: b.x, y: b.y, w: b.w, h: b.h, n: o.name || o.type }; };
    const rb = o => { const sc = +o.s || 1, w = o.w * sc, h = boxH(o) * sc; return { x: o.x - w / 2, y: o.y - h / 2, w, h, n: o.title || o.name }; };
    const own = new Set(), items = new Set(); for (const x of p.sections || []) { if (x.el) own.add(x.el); for (const it of x.items || []) items.add(it.el); }
    const secs = [...own].map(get).filter(Boolean).map(rb), free = scene.objects.filter(o => !own.has(o.id) && !items.has(o.id) && o.type !== 'comment' && !o.hidden).map(bb).filter(Boolean);
    const ov = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const bad = [];
    for (const s of secs) for (const f of free) if (ov(s, f) > 0.02 * Math.min(s.w * s.h, f.w * f.h)) bad.push(s.n + ' / ' + f.n);
    const band = scene.objects.find(o => o.name === 'title band'), top = Math.min(...secs.map(s => s.y));
    return { bad, top: Math.round(top), band: band ? Math.round(band.y + band.h / 2) : null, w: scene.w, h: scene.h, head: p.smart && p.smart.headMm, hist: hist.length };
  });
  const posterIdx = () => ev(() => EXPORT_SIZES.findIndex(g => g[0] === 'Poster'));
  page.setDefaultTimeout(12000);
  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('bugpp-error-end').catch(() => {}); }
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0 && !perr.length, passed, of: S.length, steps: S, perr };

  async function flow() {
    await page.setViewportSize({ width: 1366, height: 768 });
    // ---------- 1. the QR code of the A0 landscape template ----------
    await step('A0 landscape template, smart: its QR code (in the middle of Contact) is read into Contact; a long Introduction moves the sections and the code stays inside Contact, over no other box', async () => {
      await make('f1', 'landscape', 4, 'made-up-qr');
      const a = await ev(() => { const p = posterOf(scene), q = scene.objects.find(o => o.type === 'qr'), c = p.sections.find(x => x.role === 'contact'); return { qr: !!q, inContact: !!(q && c && (c.items || []).some(i => i.el === q.id && i.pin)) }; });
      await ev(() => { const o = get(posterOf(scene).sections[0].el); fig.update(o.id, { text: 'Made-up sentence about made-up cells, long enough to wrap. '.repeat(14) }); }); await wait(900);
      const g = await geo(), inBox = await ev(() => { const p = posterOf(scene), q = scene.objects.find(o => o.type === 'qr'), c = get(p.sections.find(x => x.role === 'contact').el), b = bboxM(q.id, svg.getScreenCTM().inverse()), sc = +c.s || 1, h = boxH(c) * sc;
        return b.x >= c.x - c.w * sc / 2 - .5 && b.x + b.w <= c.x + c.w * sc / 2 + .5 && b.y >= c.y - h / 2 - .5 && b.y + b.h <= c.y + h / 2 + .5; });
      await t.shot('bugpp-qr');
      return { pass: a.qr && a.inContact && inBox && !g.bad.length, got: { a, inBox, bad: g.bad } };
    });
    // ---------- 2. another orientation and the sheet's shape ----------
    // (round fuposter, 2026-12-10: the owner's answer to the digest's question 1) on a poster in smart layout the title strip stays at the top and the smart
    // layout lays the sections out again; the credit line at the bottom moves down with the bottom edge. Before, everything moved down by half the added height
    // (an empty band above the title band)
    const credit = () => ev(() => { const c = scene.objects.find(o => typeof isCredit === 'function' ? isCredit(o) : /SiliCoDraw/.test(o.text || '')); return c ? Math.round(c.y) : null; });
    await step('A0 landscape template, smart: print size A0 portrait, then "Give the page the sheet\'s shape": the page grows, the title strip stays at the top (no empty band above it), the sections start under it where they were and lie over nothing, the credit line moves down with the bottom edge; one Ctrl+Z gives the page back', async () => {
      await make('f1', 'landscape', 4, 'made-up-sheet');
      const g0 = await geo(), c0 = await credit(), pi = await posterIdx();
      await ev(i => { setPrintSize(i + '.0'); buildPanel(); }, pi); await wait(500);
      const gap = await ev(() => { const g = sheetGap(); return g && [g.W, g.H]; });
      await ev(() => sheetPage()); await wait(1200);
      const g1 = await geo(), c1 = await credit(), still = await ev(() => { const R = pstSolve({ dry: true }); return R && !R.changed; }); await t.shot('bugpp-sheet');
      const dH = gap ? gap[1] - g0.h : 0;
      await page.locator('#stage').focus(); await page.keyboard.press('Control+z'); await wait(800);
      const g2 = await geo();
      return { pass: !!gap && dH > 0 && g1.h === gap[1] && !g1.bad.length && Math.abs(g1.top - g0.top) <= 2 && g1.band === g0.band && c0 != null && Math.abs((c1 - c0) - dH) <= 1 && still && g2.h === g0.h && g2.band === g0.band, got: { g0, gap, g1, g2, c0, c1, still } };
    });
    await step('the same poster in Manual layout: "Give the page the sheet\'s shape" still moves everything to the middle of the new page, as for any figure', async () => {
      await make('f1', 'landscape', 4, 'made-up-sheet-manual');
      await ev(() => { posterOf(scene).smart.on = false; commit(); }); await wait(500);
      const g0 = await geo(), pi = await posterIdx();
      await ev(i => { setPrintSize(i + '.0'); buildPanel(); }, pi); await wait(500);
      const gap = await ev(() => { const g = sheetGap(); return g && [g.W, g.H]; });
      await ev(() => sheetPage()); await wait(1200);
      const g1 = await geo(), dy = gap ? Math.round((gap[1] - g0.h) / 2) : 0;
      return { pass: !!gap && dy > 0 && g1.h === gap[1] && g1.band - g0.band === dy && Math.abs((g1.top - g0.top) - dy) <= 1, got: { g0, gap, g1, dy } };
    });
    // ---------- 3. the same shape, another size ----------
    await step('A0 portrait template, smart: print size A1 portrait (the same shape, printed smaller): the sections still start right under the head, where they were', async () => {
      await make('f1', 'portrait', 3, 'made-up-a1');
      const g0 = await geo(), pi = await posterIdx();
      await ev(i => { setPrintSize(i + '.2'); buildPanel(); }, pi); await wait(900);
      const g1 = await geo(), mm = await ev(() => printMm());
      return { pass: Math.abs(mm - 594) < 1 && Math.abs(g1.top - g0.top) <= 2 && !g1.bad.length, got: { g0, g1, mm } };
    });
    // ---------- 4. headers in narrow columns ----------
    await step('A0 portrait, 5 columns: every header fits its box (one header size for all, 24 pt or more) and the Poster check names none', async () => {
      await make('f1', 'portrait', 5, 'made-up-five');
      const r = await ev(() => { const p = posterOf(scene), out = [];
        for (const x of p.sections) { const o = get(x.el); if (!o || !o.title) continue; const g = document.querySelector('#content [data-id="' + o.id + '"] text.boxttl'); out.push({ t: o.title, ts: o.titleSize, fits: !!g && g.getComputedTextLength() + (+o.pad || 0) <= o.w + .5 }); }
        return { out, rows: posterCheck().filter(r => /header/.test(r.msg)).length, pt: printK() }; });
      const sizes = [...new Set(r.out.map(x => x.ts))];
      return { pass: r.out.length >= 7 && r.out.every(x => x.fits) && sizes.length === 1 && sizes[0] * r.pt >= 23.9 && !r.rows, got: r };
    });
    await step('A1 portrait, 5 columns: the headers are 24 pt (as small as a poster allows); "Results (continued)" still cannot fit, and the Poster check says so for that box, with Show it', async () => {
      await make('f2', 'portrait', 5, 'made-up-a1-five');
      const r = await ev(() => { const p = posterOf(scene), hs = p.sections.map(x => get(x.el)).filter(o => o && o.title), rc = hs.find(o => /continued/.test(o.title));
        const rows = posterCheck().filter(r => /header/.test(r.msg)); return { ts: [...new Set(hs.map(o => o.titleSize))], pt: printK(), rows: rows.map(r => ({ id: r.id, msg: r.msg })), rc: rc && rc.id }; });
      await ev(() => { fig.select([]); }); await page.waitForSelector('#posterSec'); await wait(400);
      const ui = await ev(() => [...document.querySelectorAll('#pstList .pst-row')].filter(r => /header/.test(r.textContent)).map(r => ({ id: r.dataset.pstId, show: !!r.querySelector('[data-pst-show]') })));
      await t.shot('bugpp-headers');
      return { pass: r.ts.length === 1 && Math.abs(r.ts[0] * r.pt - 24) < .6 && r.rows.some(x => x.id === r.rc && /wider than its box/.test(x.msg)) && ui.some(x => x.id === r.rc && x.show), got: { r, ui } };
    });
  }
};
