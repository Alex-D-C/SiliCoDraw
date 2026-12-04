// The reference slide kept by SiliCoDraw at the end of a presentation (item 55), through clicks at 1366x768 on a fresh, empty figures folder, with a
// made-up library of references. Nothing leaves the machine.
//   rm -rf <scratch>/references; NOTAB=1 W=1366 H=768 PORT=8943 node shot.js references tests/tabs/refs/check-refslide.js
// Steps: the first citation (Cite in…) makes it at the end; a second one on an earlier slide renumbers it as the slides number; a change of the library
// reaches it when the deck opens again (and libch says what changed; Undo keeps the deck's own); a hand edit, then a new citation, asks Update it ·
// Keep mine; the switch off (right-click a slide) keeps the slide and deletes nothing; undo and redo; a full slide continues on the next one; the
// slideshow shows it and writes nothing; the PowerPoint export has it as text (read from the exported file); the last citation removed takes it away;
// the presentation's card switch. The result: {pass, passed, of, steps}.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('refslide-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const W = (p, d) => { fs.mkdirSync(path.dirname(path.join(DATA, p)), { recursive: true }); fs.writeFileSync(path.join(DATA, p), typeof d === 'string' ? d : JSON.stringify(d)); };
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async f => { await page.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1`, { waitUntil: 'load' }); await ready(f); await wait(700); };
  const P = '.sdt[data-tab="references"]';
  const openRefs = async () => { await ev(() => SiliCoDrawTabs.show('references')); await until(() => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === 'references') && document.querySelector('.sdt[data-tab="references"] .rl-row'), null, 20000); await wait(400); };
  const row = n => page.locator(P + ' .rl-row', { hasText: n }).first();
  const cite = async n => { await openRefs(); if (!(await row(n).locator('.rl-acts').count())) await row(n).click(); await wait(250); await row(n).locator('.rl-acts button[data-fk="cite"]').click(); await wait(500); if (await page.locator('#modal:not([hidden]) #akOk', { hasText: 'Cite again' }).count()) { await page.click('#akOk'); } await wait(500); await ev(() => fig.home(false)); await wait(300); };
  const deck = () => ev(() => { const s = fig.get({ slides: true }); return s.slides.map(x => ({ id: x.id, name: x.name || '', auto: x.auto || '', part: x.part || 0, lists: x.objects.filter(o => o.refList).map(o => o.text) })); });
  const lines = async () => (await deck()).filter(x => x.auto === 'refs').flatMap(x => x.lists.join('\n').split('\n')).filter(Boolean);
  // the entries of a .zip (the exported .pptx): its central directory, each entry inflated
  const unzip = buf => { const out = {}; let e = buf.length - 22; while (e > 0 && buf.readUInt32LE(e) !== 0x06054b50) e--; let p = buf.readUInt32LE(e + 16); const n = buf.readUInt16LE(e + 10);
    for (let i = 0; i < n; i++) { const m = buf.readUInt16LE(p + 10), cs = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42), name = buf.toString('utf8', p + 46, p + 46 + nl);
      const ln = buf.readUInt16LE(off + 26), lx = buf.readUInt16LE(off + 28), d = buf.subarray(off + 30 + ln + lx, off + 30 + ln + lx + cs); out[name] = m === 8 ? zlib.inflateRawSync(d) : d; p += 46 + nl + xl + cl; } return out; };
  page.setDefaultTimeout(12000);
  const day = '2026-11-30T09:00:00.000Z', ent = (lid, fam, title, y, v, vol) => ({ lid, v: v || 1, added: '2026-11-30', changed: day, tags: [], note: '', type: 'article', authors: [{ family: fam, given: 'A.' }], year: y, title, container: 'Fictional Journal of Tests', volume: vol || '1', pages: '1–2' });
  const lib = (v, vol) => '{"version": 1, "refs": [\n' + [ent('aaaa1111', 'Quillfeather', 'A made-up paper about worms', 2020, v, vol), ent('bbbb2222', 'Brandt', 'A second made-up paper about flies', 2021), ent('cccc3333', 'Okonkwo', 'A third made-up paper about yeast', 2019)].map(x => JSON.stringify(x)).join(',\n') + '\n], "removedRefs": []}\n';
  W('assets/my-references.json', lib());
  W('zz-talk.json', { version: 4, w: 1600, h: 900, bg: '#ffffff', slides: [1, 2, 3].map(i => ({ id: 's' + i, objects: [{ id: 't' + i, type: 'text', x: 200, y: 150, text: 'Made-up slide ' + i, size: 40 }] })) });
  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('refslide-error-end').catch(() => {}); }
  const passed = S.filter(x => x.pass).length;
  if (perr.length) S.push({ name: 'no page errors', pass: false, got: perr.slice(0, 4) });
  return { pass: passed === S.length, passed, of: S.length, steps: S };

  async function flow() {
    await go('zz-talk.json'); await ev(() => fig.slide(2)); await wait(1200);
    await step('the first citation (Cite in…, on slide 2) makes a last slide “References” with the reference, numbered; its thumbnail is in the strip', async () => {
      await ev(() => { localStorage.setItem('fig.tab.references.style', 'num'); }); await cite('Quillfeather'); const d = await deck(), L = await lines(), th = await page.$$eval('#slList .sl', s => s.length);
      return { pass: d.length === 4 && d[3].auto === 'refs' && d[3].name === 'References' && L.length === 1 && /^1\. Quillfeather A\. A made-up paper about worms/.test(L[0]) && th === 4, got: { d, L, th } }; });
    await step('a citation on slide 1: the list follows the slides\' numbers (1 Brandt, 2 Quillfeather)', async () => { await ev(() => fig.slide(1)); await wait(300); await cite('Brandt'); const L = await lines(), c = await ev(() => fig.get({ slides: true }).slides.map(s => s.objects.filter(o => o.cite).map(o => o.text)));
      return { pass: L.length === 2 && /^1\. Brandt/.test(L[0]) && /^2\. Quillfeather/.test(L[1]) && c[0][0] === '[1]' && c[1][0] === '[2]', got: { L, c } }; });
    // a change of the library: the deck follows when it opens again, says what changed (libch), and Undo keeps the deck's own copy
    await step('the library changes (volume 1 → 7): opened again, the reference slide shows it, and the reference says what changed', async () => {
      await wait(1500); W('assets/my-references.json', lib(2, '7')); await go('zz-talk.json'); await until(() => fig.refs().some(r => r.volume === '7'), null, 12000);
      const L = await lines(), r = await ev(() => fig.refs().find(x => x.lib === 'aaaa1111')), note = await page.locator('.sdt-catch .sdt-catch-l').innerText().catch(() => '');
      return { pass: L.some(l => /Quillfeather.*;7:/.test(l) || /Quillfeather.*\b7\b/.test(l)) && r && r.libch && r.libch.f.volume === '1' && /updated from your library/.test(note), got: { L, libch: r && r.libch, note } }; });
    await step('…the citation\'s panel says “Updated from your library on …: volume 1 → 7”', async () => { await ev(() => { const o = fig.get({ slides: true }).slides[1].objects.find(x => x.cite); fig.slide(2); fig.select([o.id]); }); await wait(300);
      const tx = await page.locator('#props .ctpch').innerText().catch(() => ''); return { pass: /Updated from your library on .*: volume 1 → 7/.test(tx), got: tx }; });
    await step('…Undo (the lasting note) keeps the deck\'s own copy: volume 1 again on the slide and in the list', async () => { await page.locator('.sdt-catch button', { hasText: 'Undo' }).first().click(); await wait(600); const r = await ev(() => fig.refs().find(x => x.lib === 'aaaa1111')), L = await lines();
      return { pass: r.volume === '1' && !r.libch && !L.some(l => /;7:/.test(l)), got: { r, L } }; });
    // a hand edit makes it the user's; a new citation asks
    await step('typed over: the reference slide is the user\'s; a new citation leaves it as typed and the Page panel asks “Update it · Keep mine”', async () => {
      const id = await ev(() => { const s = fig.get({ slides: true }).slides; fig.slide(s.length); return fig.get().objects.find(o => o.refList).id; }); await ev(id => fig.update(id, { text: 'My own made-up list' }), id); await wait(300);
      await ev(() => fig.slide(3)); await cite('Okonkwo'); await ev(() => { fig.slide(fig.slides().length); fig.select([]); }); await wait(400);
      const d = await deck(), q = await page.locator('#props .rsask').innerText().catch(() => ''), th = await page.$$eval('#slList .sl.slask', s => s.length);
      return { pass: d[3].auto === 'mine' && !d.some(x => x.auto === 'refs') && /changed by hand/.test(q) && /Update it/.test(q) && /Keep mine/.test(q) && th === 1, got: { d, q, th } }; });
    await step('…Update it writes it again from the citations (three, numbered) in one step', async () => { const h = await ev(() => hist.length); await page.locator('#props .rsask button', { hasText: 'Update it' }).click(); await wait(500); const L = await lines(), h2 = await ev(() => hist.length);
      return { pass: L.length === 3 && /^3\. Okonkwo/.test(L[2]) && h2 - h === 1, got: { L, steps: h2 - h } }; });
    // the switch: right-click a slide → Keep a reference slide; off asks, keeps the slide (nothing deleted); undo / redo
    await step('the switch off (right-click a slide → “✓ Keep a reference slide”): it asks, “Keep the slide as it is” keeps all 4 slides, and new citations add none', async () => {
      await page.locator('#slList .sl').first().click({ button: 'right' }); await page.waitForSelector('#ctxMenu.open'); const items = await page.$$eval('#ctxMenu.open button', b => b.map(x => x.textContent));
      await page.locator('#ctxMenu.open button', { hasText: 'Keep a reference slide' }).click(); await page.waitForSelector('#akA'); const q = await page.locator('#modal').innerText(); await page.click('#akA'); await wait(400);
      const d = await deck(), off = await ev(() => fig.get({ slides: true }).refSlide); await ev(() => fig.slide(1)); await cite('Okonkwo'); const d2 = await deck();
      return { pass: items.includes('✓ Keep a reference slide') && /Keep the slide as it is/.test(q) && /Remove it/.test(q) && d.length === 4 && !d.some(x => x.auto) && d[3].name === 'References' && off === false && d2.length === 4, got: { items, d, off, n2: d2.length } }; });
    await step('undo and redo (Ctrl+Z, Ctrl+Y on the canvas) take the switch back and forth', async () => { const key = async k => { await ev(() => { fig.select([]); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }); await page.mouse.click(700, 420); await page.keyboard.press(k); await wait(400); };
      await key('Control+z'); await key('Control+z'); const a = await ev(() => fig.refSlide()); await key('Control+y'); const b = await ev(() => fig.refSlide()); await key('Control+z'); const c = await ev(() => fig.refSlide());
      return { pass: a.on && a.slides.length === 1 && b.off && c.on, got: { a, b, c } }; });
    // a full slide continues on the next one
    await step('40 more references cited: two columns, then “References (continued)” slides, numbered on, never smaller than the base size', async () => {
      await ev(() => { const L = []; for (let i = 0; i < 40; i++) L.push({ authors: ['Madeup' + i + ', A.', 'Second, B.', 'Third, C.'], year: 1990 + i % 30, title: 'A fairly long made-up title number ' + i + ' about the biology of aging in model organisms', container: 'Journal of Made-up Lists', volume: String(i), pages: '1–9' }); const ids = fig.addRef(L); fig.slide(1); fig.cite(ids, { style: 'num', x: 60, y: 60 }); }); await wait(500);
      const d = (await deck()).filter(x => x.auto === 'refs'), L = await lines(), sz = await ev(() => fig.get({ slides: true }).slides.filter(s => s.auto === 'refs').flatMap(s => s.objects.filter(o => o.refList).map(o => o.size))), base = await ev(() => refSlideGeo().base);
      return { pass: d.length >= 2 && d.slice(1).every(x => x.name === 'References (continued)') && L.length === 43 && L.map(l => +l.split('.')[0]).every((n, i) => n === i + 1) && sz.every(s => s >= base), got: { slides: d.map(x => [x.name, x.part]), n: L.length, sz, base } }; });
    // the slideshow
    await step('the slideshow shows the reference slide (End: the last slide) and writes nothing', async () => { const before = fs.readFileSync(path.join(DATA, 'zz-talk.json'), 'utf8'); await ev(() => fig.present({ fullscreen: false })); await wait(500); await page.keyboard.press('End'); await wait(400);
      const p = await ev(() => fig.presenting()); await page.keyboard.press('Escape'); await wait(800); return { pass: p && p.slide === p.slides && fs.readFileSync(path.join(DATA, 'zz-talk.json'), 'utf8') === before, got: p }; });
    // PowerPoint: the Export dialog, all slides; the exported file read back
    await step('the PowerPoint export (Export dialog, all slides) has the reference slides as text: read from the exported file', async () => {
      const before = new Set(fs.existsSync(path.join(DATA, 'exports')) ? fs.readdirSync(path.join(DATA, 'exports')) : []); await ev(() => presExport()); await page.waitForSelector('#exGo'); await wait(300); await page.click('#exGo');
      let f = null; for (let i = 0; i < 240 && !f; i++) { await wait(500); f = (fs.existsSync(path.join(DATA, 'exports')) ? fs.readdirSync(path.join(DATA, 'exports')) : []).find(n => /\.pptx$/.test(n) && !before.has(n)); }
      await wait(1000); await ev(() => { try { closeModal(); } catch (e) { /* none */ } }); if (!f) return { pass: false, got: 'no .pptx' };
      const Z = unzip(fs.readFileSync(path.join(DATA, 'exports', f))), sl = Object.keys(Z).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]), n = (await deck()).length, last = Z[sl[n - 1]] ? Z[sl[n - 1]].toString('utf8') : '';
      const ref = sl.slice(3).map(k => Z[k].toString('utf8')).join(''), txt = x => (x.match(/<a:t>[^<]*<\/a:t>/g) || []).map(s => s.slice(5, -6)).join(' ');
      return { pass: sl.length === n && /References/.test(txt(ref)) && /\d+\. Brandt A\. A second made-up paper about flies/.test(txt(ref)) && /^References 1\. /.test(txt(Z[sl[3]].toString('utf8'))) && /References \(continued\)/.test(txt(last)) && !/<p:pic>/.test(ref), got: { f, slides: sl.length, n, ref: txt(ref).slice(0, 200), last: txt(last).slice(0, 120) } }; });
    // the last citation removed takes it away
    await step('every citation removed: the reference slides go (in the same step), the other slides stay', async () => { await ev(() => { for (let i = 0; i < 3; i++) { fig.slide(i + 1); const ids = fig.get().objects.filter(o => o.cite).map(o => o.id); if (ids.length) fig.remove(ids); } }); await wait(400); const d = await deck();
      return { pass: d.length === 3 && !d.some(x => x.auto), got: d }; });
    // the presentation's card: the switch for a deck
    await step('the Presentations card menu: “Reference slide: kept · turn off” (for a deck that keeps one)', async () => {
      const has = await ev(() => SiliCoDrawTabs.has('presentations')); if (!has) return { pass: true, got: 'no Presentations tab in this copy' };
      await ev(() => SiliCoDrawTabs.show('presentations')); await page.waitForSelector('.sdt[data-tab="presentations"] .hmc[data-wall-id="zz-talk.json"]', { timeout: 20000 }); await wait(400);
      await page.locator('.sdt[data-tab="presentations"] .hmc[data-wall-id="zz-talk.json"]').click({ button: 'right' }); await page.waitForSelector('#ctxMenu.open'); const items = await page.$$eval('#ctxMenu.open button', b => b.map(x => x.textContent));
      await page.locator('#ctxMenu.open button', { hasText: 'Reference slide: kept · turn off' }).click(); await wait(600); const st = await ev(() => fig.refSlide());
      return { pass: items.includes('Reference slide: kept · turn off') && st.off === true, got: { items, st } }; });
  }
};
