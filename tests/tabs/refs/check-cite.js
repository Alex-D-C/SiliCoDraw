// Cite in… (item 55): the References tab's button names where the citation goes, from this window's record of where you last worked, and its ▾ menu
// lists the other places. Clicks and keys at 1366x768 on a fresh, empty figures folder; every file is made up and nothing leaves the machine.
//   rm -rf <scratch>/references; NOTAB=1 W=1366 H=768 PORT=8942 node shot.js references tests/tabs/refs/check-cite.js
// Steps: a presentation's shown slide (with the reference slide made in the same undo step); a figure that is not open (opened, then cited there);
// a poster; a plain figure; a document open here, at its cursor (Undo); a document not open (written at the saved cursor); a document open in
// another window (that window places it); a figure gone since (said, dropped from the menu); a named version (the button says why and makes a
// working copy, where the citation lands); the record is never in a file. The result: {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('cite-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (pg, fn, a, ms) => pg.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const W = (p, d) => { fs.mkdirSync(path.dirname(path.join(DATA, p)), { recursive: true }); fs.writeFileSync(path.join(DATA, p), typeof d === 'string' ? d : JSON.stringify(d)); };
  const kept = require('../kept.js')(DATA), RD = p => { try { return fs.readFileSync(kept(p), 'utf8'); } catch (e) { return ''; } };
  const ready = (pg, f) => pg.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async (f, pg) => { pg = pg || page; await pg.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1`, { waitUntil: 'load' }); await ready(pg, f); await pg.waitForTimeout(600); };
  const P = '.sdt[data-tab="references"]';
  const openRefs = async () => { await ev(() => SiliCoDrawTabs.show('references')); await until(page, () => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === 'references') && document.querySelector('.sdt[data-tab="references"] .rl-row'), null, 20000); await wait(400);
    if (!(await page.locator(P + ' .rl-row').first().locator('.rl-acts').count())) await page.locator(P + ' .rl-row', { hasText: 'Quillfeather' }).first().click(); await wait(300); };
  const row = n => page.locator(P + ' .rl-row', { hasText: n || 'Quillfeather' }).first();
  const openRow = async n => { if (!(await row(n).locator('.rl-acts').count())) await row(n).click(); await wait(250); };
  const btn = async n => { await openRow(n); return row(n).locator('.rl-acts button[data-fk="cite"]'); };
  const menu = async n => { await openRow(n); await row(n).locator('.rl-acts button[data-fk="cite-more"]').click(); await page.waitForSelector('#ctxMenu.open'); return page.$$eval('#ctxMenu.open button', bs => bs.map(b => b.textContent)); };
  const pick = label => page.locator('#ctxMenu.open button', { hasText: label }).first().click();
  const toast = () => page.locator('#toast').innerText().catch(() => '');
  const cites = pg => (pg || page).evaluate(() => { const sc = fig.get({ slides: true }), all = Array.isArray(sc.slides) ? sc.slides.flatMap((s, i) => s.objects.map(o => Object.assign({ si: i + 1 }, o))) : sc.objects.map(o => Object.assign({ si: 1 }, o)); return all.filter(o => Array.isArray(o.cite)).map(o => ({ si: o.si, text: o.text })); });
  page.setDefaultTimeout(12000);
  // ---------- made-up files: a library of two references, a figure, a poster, a presentation of three slides, a figure to delete later, a document ----------
  const day = '2026-11-30T09:00:00.000Z', ent = (lid, fam, title, y) => ({ lid, v: 1, added: '2026-11-30', changed: day, tags: [], note: '', type: 'article', authors: [{ family: fam, given: 'A.' }], year: y, title, container: 'Fictional Journal of Tests', volume: '1', pages: '1–2' });
  W('assets/my-references.json', '{"version": 1, "refs": [\n' + [ent('aaaa1111', 'Quillfeather', 'A made-up paper about worms', 2020), ent('bbbb2222', 'Brandt', 'A second made-up paper about flies', 2021)].map(x => JSON.stringify(x)).join(',\n') + '\n], "removedRefs": []}\n');
  const page1 = (txt, extra) => Object.assign({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 't1', type: 'text', x: 200, y: 150, text: txt, size: 40 }] }, extra || {});
  W('zz-plain.json', page1('A made-up figure'));
  W('zz-poster.json', page1('A made-up poster', { w: 2384, h: 3370, exportSize: '7.0', poster: { v: 1, cols: 3 } }));
  W('zz-deck.json', { version: 4, w: 1600, h: 900, bg: '#ffffff', slides: [1, 2, 3].map(i => ({ id: 's' + i, objects: [{ id: 't' + i, type: 'text', x: 200, y: 150, text: 'Made-up slide ' + i, size: 40 }] })) });
  W('zz-gone.json', page1('A made-up figure to delete'));
  const docText = '{"version": 1, "kind": "silicodraw-document", "uid": "zzcite", "journal": "ej", "stage": "initial", "articleType": "article", "created": "' + day + '", "meta": {"title": "A made-up manuscript", "titleId": "t0", "authorsText": "", "affilText": ""}, "settings": {"credits": "figures"}, "blocks": [\n{"id": "h1", "t": "h", "lvl": 2, "role": "intro", "text": "Introduction"},\n{"id": "p1", "t": "p", "text": "Made-up sentence one."},\n{"id": "p2", "t": "p", "text": "Made-up sentence two"}\n], "refs": [\n]}\n';
  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('cite-error-end').catch(() => {}); }
  const passed = S.filter(x => x.pass).length;
  if (perr.length) S.push({ name: 'no page errors', pass: false, got: perr.slice(0, 4) });
  return { pass: passed === S.length, passed, of: S.length, steps: S };

  async function flow() {
    await go('zz-plain.json');
    await ev(t => SiliCoDrawTabs.store.write('documents/zz-doc.json', t), docText);
    // 1. a presentation, slide 2 shown: the button names it; the citation lands on slide 2 and the reference slide is made at the end, one undo step
    await go('zz-poster.json'); await go('zz-deck.json'); await ev(() => fig.slide(2)); await wait(1200); await openRefs();
    await step('a presentation with slide 2 shown: “Cite in the presentation “zz-deck”, slide 2”', async () => { const b = await btn(); const tx = await b.innerText(); return { pass: tx === 'Cite in the presentation “zz-deck”, slide 2', got: tx }; });
    await step('…a click places it on slide 2 and makes the reference slide at the end, in one undo step; the message names the slide', async () => {
      const h0 = await ev(() => hist.length); await (await btn()).click(); await wait(800); const c = await cites(), sl = await ev(() => fig.get({ slides: true }).slides.map(s => [s.name || '', s.auto || ''])), h1 = await ev(() => hist.length), tx = await toast();
      return { pass: c.length === 1 && c[0].si === 2 && sl.length === 4 && sl[3][1] === 'refs' && sl[3][0] === 'References' && h1 - h0 === 1 && /in “zz-deck”, slide 2, at the /.test(tx), got: { c, sl, steps: h1 - h0, tx } }; });
    // 2. the ▾ menu: the poster this window worked in before, not open now: opened, then cited there
    await step('the ▾ menu lists the poster as “Open “zz-poster” and cite there”, then “Open a figure or document…”', async () => { const m = await menu(); return { pass: m.includes('Open “zz-poster” and cite there') && m[m.length - 1] === 'Open a figure or document…' && !m.some(x => /zz-deck/.test(x)), got: m }; });
    await step('…it opens the poster and places the citation once it is read (with Undo)', async () => {
      await pick('Open “zz-poster” and cite there'); await ready(page, 'zz-poster.json'); await until(page, () => scene.objects.some(o => o.type === 'text' && Array.isArray(o.cite) && o.cite.length), null, 15000); await wait(400);
      const c = await cites(), tx = await toast(); return { pass: c.length === 1 && c[0].text === '[1]' && /Cited in “zz-poster”/.test(tx) && /Undo/.test(tx), got: { c, tx } }; });   // (item 116) on a poster in the poster's style: Numbered [1] for one without citations
    // 3. a poster open: the button says poster
    await openRefs();
    await step('the poster open: “Cite in the poster “zz-poster””, and a second citation is placed', async () => { const b = await btn('Brandt'), tx = await b.innerText(); await b.click(); await wait(700); const c = await cites(); return { pass: tx === 'Cite in the poster “zz-poster”' && c.length === 2, got: { tx, c } }; });
    // 4. a plain figure
    await go('zz-plain.json'); await openRefs();
    await step('a plain figure: “Cite in the figure “zz-plain”” places it there', async () => { const b = await btn(), tx = await b.innerText(); await b.click(); await wait(700); const c = await cites(); return { pass: tx === 'Cite in the figure “zz-plain”' && c.length === 1, got: { tx, c } }; });
    // 5. a document open in this window, at its cursor: the document's own [@id], one undo step of the document
    await ev(() => SiliCoDrawTabs.show('documents')); await page.waitForSelector('.hmc[data-doc="zz-doc"]', { timeout: 20000 }); await page.click('.hmc[data-doc="zz-doc"] .hmnm'); await until(page, () => !!document.querySelector('.sdd-ed .blk'), null, 20000); await wait(800);   // (item 48) through the wall of documents, on its card
    await page.locator('.sdd-ed .blk', { hasText: 'Made-up sentence two' }).first().click(); await page.keyboard.press('End'); await page.keyboard.type(' here'); await wait(2600);
    await openRefs();
    await step('a document worked in last: “Cite in the document “zz-doc”, at the cursor”; the style is the journal’s', async () => { const b = await btn(), tx = await b.innerText(), st = await row().locator('.rl-acts select').first().evaluate(s => ({ off: s.disabled, title: s.title })); return { pass: tx === 'Cite in the document “zz-doc”, at the cursor' && st.off && /journal sets the style/.test(st.title), got: { tx, st } }; });
    await step('…a click inserts [@r1] at the cursor (“Cited in “zz-doc”, paragraph 2”), and Undo takes it out', async () => {
      await (await btn()).click(); await wait(400); const tx = await toast(); await wait(2600); const f1 = RD('documents/zz-doc.json');
      await page.locator('#toast button', { hasText: 'Undo' }).click(); await wait(2600); const f2 = RD('documents/zz-doc.json');
      return { pass: /Cited in “zz-doc”, paragraph 2\./.test(tx) && f1.includes('Made-up sentence two here[@r1]') && /"lib":"aaaa1111"/.test(f1) && !f2.includes('[@r1]') && f2.includes('Made-up sentence two here'), got: { tx, f1: f1.slice(-400), f2: f2.slice(-300) } }; });
    // 6. a document not open in this window: its file, at the cursor saved for it
    await go('zz-plain.json'); await openRefs();
    await step('a document not open here: in the menu, and a click writes the citation into its file at the saved cursor', async () => { const m = await menu(); await pick('Cite in the document “zz-doc”, at the cursor'); await wait(1500); const f = RD('documents/zz-doc.json'), tx = await toast();
      return { pass: m.includes('Cite in the document “zz-doc”, at the cursor') && f.includes('Made-up sentence two here[@r1]') && /paragraph 2/.test(tx), got: { m, tx, f: f.slice(-300) } }; });
    // 7. a document open in another window: that window inserts it (its next save would have overwritten a file written from here)
    const p2 = await ctx.newPage(); p2.setDefaultTimeout(12000);
    try {
      await go('zz-plain.json', p2); await p2.evaluate(() => SiliCoDrawTabs.show('documents')); await until(p2, () => !!document.querySelector('.sdd-ed .blk, .hmc[data-doc="zz-doc"]'), null, 20000); if (!(await p2.$('.sdd-ed .blk'))) await p2.click('.hmc[data-doc="zz-doc"] .hmnm'); await until(p2, () => !!document.querySelector('.sdd-ed .blk'), null, 20000);   // (a new window opens the document worked in last; else its card on the wall) await p2.waitForTimeout(800);
      await step('a document open in another window: that window places it, this one writes nothing, and the message says so', async () => {
        await openRow('Brandt'); await row('Brandt').locator('.rl-acts button[data-fk="cite-more"]').click(); await page.waitForSelector('#ctxMenu.open'); const before = RD('documents/zz-doc.json');
        await pick('Cite in the document “zz-doc”, at the cursor'); await wait(900); const tx = await toast(), mid = RD('documents/zz-doc.json'); await p2.waitForTimeout(2600); const after = RD('documents/zz-doc.json');
        return { pass: /another window/.test(tx) && mid === before && /@r2/.test(after) && after.includes('[@r1'), got: { tx, wrote: mid !== before, after: after.slice(-300) } }; });
    } finally { await p2.close().catch(() => {}); }
    // 8. a figure gone since (moved to the trash elsewhere): said, and dropped from the menu
    await go('zz-gone.json'); await go('zz-plain.json'); await ev(() => fetch('api/move?file=zz-gone.json&from=&to=trash', { method: 'POST' })); await openRefs();
    await step('a figure gone since: “Open “zz-gone” and cite there” says it is not among your figures any more, cites nothing, and leaves the menu', async () => {
      const m = await menu(); await pick('Open “zz-gone” and cite there'); await wait(800); const tx = await toast(), m2 = await menu(); await page.keyboard.press('Escape');
      return { pass: m.includes('Open “zz-gone” and cite there') && /not among your figures any more/.test(tx) && !m2.some(x => /zz-gone/.test(x)), got: { m, tx, m2 } }; });
    // 9. a named version stands still: the button says so and makes a working copy, where the citation lands
    const nv = await ev(async () => { await fig.nameVersion('submitted'); const L = await fig.namedVersions(); return L && L[0] && L[0].file; });
    await go(nv); await openRefs();
    await step('a named version open: the button is “Make a working copy and cite there”, a line says it stands still, the menu never offers it', async () => { const b = await btn(), tx = await b.innerText(), note = await row().locator('.rl-fz').innerText().catch(() => ''), m = await menu(); await page.keyboard.press('Escape');
      return { pass: tx === 'Make a working copy and cite there' && /is a named version and stands still/.test(note) && !m.some(x => x.includes(nv.replace(/\.json$/, ''))), got: { tx, note, m } }; });
    await step('…it asks for the copy’s name, opens the working copy and places the citation there; the named version is unchanged', async () => {
      const before = RD(nv); await (await btn()).click(); await page.waitForSelector('#akIn'); await page.click('#akOk'); await page.waitForFunction(n => typeof FILE === 'string' && FILE !== n && window.fig && fileReady, nv, { timeout: 30000 }); await ready(page, await ev(() => FILE));
      const c0 = (await cites()).length; await until(page, n => fig.get().objects.filter(o => Array.isArray(o.cite)).length > n, c0 - 1 + 1, 15000); const c = await cites(), f = await ev(() => FILE), tx = await toast();
      return { pass: c.length >= 2 && f !== nv && RD(nv) === before && /Cited in/.test(tx), got: { f, c, tx } }; });
    // 10. the record is this window's: never in a figure, a document or the library
    await step('the record of where you worked is never written into a file', async () => { const hits = []; const visit = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) visit(p); else if (/\.json$/.test(e.name) && /fig\.cite|"k":"(fig|doc)"/.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(DATA, p)); } }; visit(DATA); return { pass: !hits.length, got: hits }; });
  }
};
