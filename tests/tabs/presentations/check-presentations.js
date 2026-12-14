// The Presentations tab's click-through check (item 53, first slice). Run with the checks' runner (shot.js), on a fresh, empty figures folder:
//   rm -rf <scratch>/presentations; NOTAB=1 W=1366 H=768 PORT=8941 node shot.js presentations tests/tabs/presentations/check-presentations.js
// What it does, as a person would (README.md beside it lists each step): the tab's file is not fetched before the tab is opened; the empty wall;
// New presentation (the editor's own dialog and template); three made-up decks of 1, 5 and 40 slides give three cards, each with its first slide
// drawn and the right count; Open; the card's menu; Present from the beginning and Presenter view from a card (the bar that asks for the browser's
// click, then the show; whether a page that has just loaded may go full screen without a click is measured, not assumed); Export… (PowerPoint, every
// slide); Present for the deck that is open (at once); Rename, Duplicate, Move to trash and Put back; a crafted deck (markup in its slides, 500
// slides, a first slide with an oversized picture) lists fast and injects nothing; previews are drawn only near the window; Home's Figures list
// tags decks "Presentation"; the wall at 390 x 800 and dark. Every file is made up. The result: {pass, passed, of, steps}.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('presentations-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const W = (p, d) => fs.writeFileSync(path.join(DATA, p), typeof d === 'string' ? d : JSON.stringify(d));
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8'), EX = p => fs.existsSync(path.join(DATA, p));
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async (f, q) => { await page.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1${q || ''}`, { waitUntil: 'load' }); await ready(f); await wait(500); };
  const P = '.sdt[data-tab="presentations"]';
  const openTab = async () => { await ev(() => SiliCoDrawTabs.show('presentations')); await until(() => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === 'presentations') && document.querySelector('.sdt[data-tab="presentations"]').isConnected, null, 20000); await page.waitForSelector(P + ' [data-wall-of="presentations"]'); await wait(900); };
  const reopen = async () => { await ev(() => { if (fig.home()) fig.home(false); }); await wait(300); await openTab(); };
  const cards = () => page.$$eval(P + ' .hmgrid .hmc[data-wall-id]', cs => cs.map(c => ({ id: c.dataset.wallId, name: c.querySelector('.hmnm').textContent, tag: (c.querySelector('.sdw-k') || {}).textContent || '', tip: (c.querySelector('.sdw-k') || {}).title || '', fresh: c.classList.contains('fresh') })));
  const size = async (w, h, dark) => { await page.setViewportSize({ width: w, height: h }); await page.waitForFunction(p => document.documentElement.classList.contains('phone') === p, w < 700, { timeout: 5000 }).catch(() => {}); await ev(d => fig.prefs({ theme: d ? 'dark' : 'light' }), !!dark); await wait(500); };
  const menuPick = async (id, label) => { await page.locator(P + ' .hmc[data-wall-id="' + id + '"]').click({ button: 'right' }); await page.waitForSelector('#ctxMenu.open'); const items = await page.$$eval('#ctxMenu.open button', bs => bs.map(b => b.textContent)); await page.locator('#ctxMenu.open button', { hasText: label }).first().click(); await wait(300); return items; };
  const showAll = () => ev(s => { for (const c of document.querySelectorAll(s + ' .hmc[data-wall-id]')) c.scrollIntoView({ block: 'nearest' }); }, P);
  const firstBg = id => ev(([s, id]) => { const h = document.querySelector(s + ' .hmc[data-wall-id="' + id + '"] [data-prs-sheet]'), r = h && h.shadowRoot; const m = r && /<rect[^>]*fill="(#[0-9a-f]{6})"/i.exec(r.innerHTML); return m ? m[1].toLowerCase() : null; }, [P, id]);
  page.setDefaultTimeout(12000);
  // ---------- made-up decks: each slide a background of its own (the first slide's tells which slide a card draws), a title, notes on some ----------
  const BG = ['#fde2e2', '#e2f0fd', '#e6fde2', '#fdf6e2'];
  const deck = (n, title, extra) => Object.assign({ version: 4, w: 1600, h: 900, bg: '#ffffff', slides: Array.from({ length: n }, (x, i) => ({ id: 's' + (i + 1), name: 'Made-up slide ' + (i + 1), bg: BG[i % 4], notes: i % 3 ? '' : 'Made-up notes ' + (i + 1),
    objects: [{ id: 't1', type: 'text', x: 800, y: 200, text: title + ' · slide ' + (i + 1), size: 60 }, { id: 'b1', type: 'box', x: 800, y: 560, w: 900, h: 300, title: 'Made-up point', text: 'Made-up text', size: 28 }] })) }, extra || {});
  // a valid PNG of noise (stored, not compressed), about 6.7 MB: an oversized picture
  function bigPng(w, h) {
    const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
    const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const chunk = (ty, d) => { const L = Buffer.alloc(4); L.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]), C = Buffer.alloc(4); C.writeUInt32BE(crc(td)); return Buffer.concat([L, td, C]); };
    const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
    const raw = Buffer.alloc((w * 3 + 1) * h); let s = 7; for (let i = 0; i < raw.length; i++) { s = (s * 1103515245 + 12345) >>> 0; raw[i] = i % (w * 3 + 1) ? s >>> 24 : 0; }
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 0 })), chunk('IEND', Buffer.alloc(0))]);
  }

  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('presentations-error-end').catch(() => {}); }
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    // the plain figure the steps open (zz-presentations.json, no slides): the runner writes zz-<key>.json, which is this file only under the key
    // "presentations"; under any other key it is written here, the same made-up empty figure, so the check proves the same with every key
    if (!EX('zz-presentations.json')) W('zz-presentations.json', '{"version":4,"w":1600,"h":900,"bg":"#ffffff","objects":[]}\n');
    await size(1366, 768);
    // ---------- 1. lazy: the tab's file is fetched only when the tab is opened ----------
    await step('the tab\'s file is not fetched before the tab is opened', async () => {
      const f = await ev(() => performance.getEntriesByType('resource').map(e => e.name).filter(n => /tab-presentations/.test(n)));
      return { pass: f.length === 0, got: f };
    });
    // ---------- 2. the empty wall ----------
    await step('the empty wall says what a presentation is here and offers New presentation; Home lists the tab, tested: no "(experimental)" and no notice (2026-12-06)', async () => {
      await openTab();
      const E = await ev(s => { const e = document.querySelector(s + ' [data-wall-empty]'), b = document.querySelector('#hmNav button[data-sec="tab-presentations"]'); return { shown: !!e && !e.hidden, text: e ? e.innerText : '', newb: (document.querySelector(s + ' [data-wall-empty] [data-wall-newb="0"]') || {}).textContent, nav: b ? b.innerText : '', notice: !!document.querySelector(s + ' .sdt-exp') }; }, P);
      const f = await ev(() => performance.getEntriesByType('resource').some(e => /tab-presentations\.js/.test(e.name)));
      await t.shot('presentations-wall-empty-1366');
      return { pass: E.shown && /No presentations yet/.test(E.text) && /figure file with slides/.test(E.text) && E.newb === 'New presentation' && !/experimental/i.test(E.nav) && !E.notice && /Presentations/.test(E.nav) && f && !(await cards()).length, got: E };
    });
    // ---------- 3. New presentation: the editor's own dialog and template ----------
    await step('New presentation: the editor\'s dialog asks for the name only; Create writes a file with 2 slides (16 : 9) and opens it', async () => {
      await page.click(P + ' [data-wall-empty] [data-wall-newb="0"]'); await page.waitForSelector('#nfName');
      const d = await ev(() => ({ h: document.querySelector('#modal h2').textContent, pres: !!document.querySelector('#nfPres'), tplHidden: getComputedStyle(document.querySelector('#nfTpl').closest('.row')).display === 'none' }));
      await page.fill('#nfName', 'made-up-talk'); await t.shot('presentations-new-1366');
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-talk.json'), { timeout: 30000 }), page.click('#nfGo')]);
      await ready('made-up-talk.json'); await wait(800);
      const F = JSON.parse(RT('made-up-talk.json'));
      return { pass: d.h === 'New presentation' && d.pres && d.tplHidden && Array.isArray(F.slides) && F.slides.length === 2 && F.w === 1600 && F.h === 900 && await ev(() => !fig.home()), got: { d, n: F.slides && F.slides.length } };
    });
    // ---------- 4. three made-up decks ----------
    W('made-up-one.json', deck(1, 'Made-up one-slide deck')); W('made-up-five.json', deck(5, 'Made-up five-slide deck')); W('made-up-forty.json', deck(40, 'Made-up forty-slide deck'));
    const anim = deck(3, 'Made-up animated deck'); anim.slides[1].anims = [{ id: 'a1', on: 't1', kind: 'in', fx: 'fade', start: 'click', dur: 0.5, delay: 0 }];
    await go('zz-presentations.json');
    await step('three made-up decks (1, 5 and 40 slides) and the new one give four cards after the New card, with the right counts; the plain figure is not on the wall', async () => {
      await openTab(); const C = await cards(), tag = id => (C.find(c => c.id === id) || {}).tag;
      const first = await page.$eval(P + ' .hmgrid .hmc', c => c.classList.contains('hmnew') && c.textContent.trim());
      return { pass: C.length === 4 && tag('made-up-one.json') === '1 slide' && tag('made-up-five.json') === '5 slides' && tag('made-up-forty.json') === '40 slides' && tag('made-up-talk.json') === '2 slides' && !C.some(c => c.id === 'zz-presentations.json') && first === 'New presentation', got: { C, first } };
    });
    await step('each card draws its deck\'s first slide (its background), and its tooltip counts slides and speaker notes', async () => {
      await showAll(); await wait(900);
      const bg = { one: await firstBg('made-up-one.json'), five: await firstBg('made-up-five.json'), forty: await firstBg('made-up-forty.json') }, C = await cards();
      await t.shot('presentations-wall-1366');
      const tip = (C.find(c => c.id === 'made-up-forty.json') || {}).tip;
      return { pass: bg.one === BG[0] && bg.five === BG[0] && bg.forty === BG[0] && /^40 slides · speaker notes on 14$/.test(tip || ''), got: { bg, tip } };
    });
    // ---------- 5. Open ----------
    await step('Open (a click on the card) opens the deck in the editor, on its first slide', async () => {
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-five.json'), { timeout: 30000 }), page.locator(P + ' .hmc[data-wall-id="made-up-five.json"]').click()]);
      await ready('made-up-five.json'); await wait(500);
      const g = await ev(() => ({ home: fig.home(), n: fig.slides().length, cur: (fig.slides().find(s => s.current) || {}).n }));
      return { pass: !g.home && g.n === 5 && g.cur === 1, got: g };
    });
    // ---------- 6. the card's menu ----------
    await go('zz-presentations.json'); await openTab();
    let items = [];
    await step('the card\'s menu: Open, Present from the beginning, Presenter view, Export…, Turn off the reference slide, Rename…, Duplicate, Move to trash', async () => {
      await page.locator(P + ' .hmc[data-wall-id="made-up-five.json"]').click({ button: 'right' }); await page.waitForSelector('#ctxMenu.open');
      items = await page.$$eval('#ctxMenu.open button', bs => bs.map(b => b.textContent)); await page.keyboard.press('Escape'); await wait(200);
      const rs = await ev(() => typeof refSlideSet === 'function');   // (item 55) the reference slide's switch is a line of its own, after Export…
      return { pass: JSON.stringify(items) === JSON.stringify(['Open', 'Present from the beginning', 'Presenter view', 'Export…'].concat(rs ? ['Turn off the reference slide'] : [], ['Rename…', 'Duplicate', 'Move to trash'])), got: items };
    });
    // ---------- 7. whether a page that has just loaded may go full screen or open a window without a click (measured) ----------
    let fresh = null;
    await step('measured: a page that has just loaded cannot go full screen without a fresh click (so Present from a card opens the deck with a button to click)', async () => {
      await page.addInitScript(() => { if (!/[?&]zzfsprobe=1/.test(location.search)) return; addEventListener('load', () => { window.__fsProbe = 'pending'; try { const w = window.open('', 'zzprobe', 'popup=yes,width=300,height=200'); window.__popProbe = w ? 'opened' : 'blocked'; if (w) w.close(); } catch (e) { window.__popProbe = 'blocked: ' + e.name; } try { document.documentElement.requestFullscreen().then(() => { window.__fsProbe = 'full screen'; document.exitFullscreen().catch(() => {}); }, e => { window.__fsProbe = 'refused: ' + e.name; }); } catch (e) { window.__fsProbe = 'refused: ' + e.name; } }); });
      await go('made-up-five.json', '&zzfsprobe=1'); await until(() => window.__fsProbe && window.__fsProbe !== 'pending', null, 5000);
      fresh = await ev(() => ({ fullScreen: window.__fsProbe, window: window.__popProbe }));   // (the window is reported, not judged: this test browser may let pop-ups through)
      return { pass: /^refused/.test(fresh.fullScreen || ''), got: fresh };
    });
    // ---------- 8. Present from the beginning from a card ----------
    const T5 = RT('made-up-five.json');
    await go('zz-presentations.json'); await openTab();
    await step('Present from the beginning on a card that is not the open deck: the deck opens with one bar that asks for the browser\'s click; nothing starts by itself', async () => {
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-five.json'), { timeout: 30000 }), menuPick('made-up-five.json', 'Present from the beginning')]);
      await ready('made-up-five.json'); const bar = await page.waitForSelector('#presGo', { timeout: 8000 }).catch(() => null);
      const B = await ev(() => { const b = document.querySelector('#presGo'); return b ? { text: b.innerText, btn: document.querySelector('#presGoGo').textContent, focus: document.activeElement && document.activeElement.id, show: !!fig.presenting(), full: !!document.fullscreenElement } : null; });
      await t.shot('presentations-present-bar-1366');
      return { pass: !!bar && /“made-up-five” is ready, 5 slides\. Your browser needs one click to go full screen\./.test(B.text) && B.btn === 'Present from the beginning' && B.focus === 'presGoGo' && !B.show && !B.full, got: B };
    });
    await step('the bar\'s button starts the slideshow on slide 1 (full screen, as far as this headless browser shows it); ending it leaves the file byte for byte as it was', async () => {
      await page.click('#presGoGo'); const on = await until(() => { const p = fig.presenting(); return p && p.ready; }, null, 15000);
      const p = await ev(() => ({ info: fig.presenting(), full: !!document.fullscreenElement, bar: !!document.querySelector('#presGo') }));
      await t.shot('presentations-present-show-1366');
      await ev(() => fig.present(false)); await wait(800);
      return { pass: on && p.info.slide === 1 && p.info.slides === 5 && !p.bar && RT('made-up-five.json') === T5, got: p };
    });
    await step('Not now closes the bar and starts nothing', async () => {
      await go('zz-presentations.json'); await openTab();
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-five.json'), { timeout: 30000 }), menuPick('made-up-five.json', 'Present from the beginning')]);
      await ready('made-up-five.json'); await page.waitForSelector('#presGo', { timeout: 8000 }); await page.click('#presGoNo'); await wait(400);
      return { pass: await ev(() => !document.querySelector('#presGo') && !fig.presenting()) };
    });
    // ---------- 9. Presenter view from a card ----------
    await step('Presenter view on a card: the bar asks for the click; its button starts the show with the presenter view in a window of its own', async () => {
      await go('zz-presentations.json'); await openTab();
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-five.json'), { timeout: 30000 }), menuPick('made-up-five.json', 'Presenter view')]);
      await ready('made-up-five.json'); await page.waitForSelector('#presGo', { timeout: 8000 });
      const text = await page.locator('#presGo').innerText(), btn = await page.locator('#presGoGo').innerText();
      const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null), page.click('#presGoGo')]);
      const on = await until(() => { const p = fig.presenting(); return p && p.ready; }, null, 15000);
      const info = await ev(() => fig.presenting());
      if (pop) await t.shot('presentations-presenter-1366');
      await ev(() => fig.present(false)); await wait(800);
      return { pass: /open the presenter view’s window and go full screen/.test(text) && btn === 'Start the presenter view' && !!pop && on && info.view === true && RT('made-up-five.json') === T5, got: { text, btn, pop: !!pop, info } };
    });
    // ---------- 10. Export… ----------
    await step('Export… on a card opens the deck with the Export dialog: PowerPoint and all 5 slides chosen; Export writes a .pptx with 5 slides', async () => {
      await go('zz-presentations.json'); await openTab();
      const before = new Set(fs.existsSync(path.join(DATA, 'exports')) ? fs.readdirSync(path.join(DATA, 'exports')) : []);
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-five.json'), { timeout: 30000 }), menuPick('made-up-five.json', 'Export…')]);
      await ready('made-up-five.json'); await page.waitForSelector('#exFmt', { timeout: 8000 }); await wait(400);
      const d = await ev(() => ({ fmt: document.querySelector('#exFmt').value, sl: document.querySelector('#exSl').value, slt: document.querySelector('#exSl option[value="all"]').textContent }));
      await t.shot('presentations-export-1366');
      await page.click('#exGo');
      let f = null; for (let i = 0; i < 240 && !f; i++) { await wait(500); f = (fs.existsSync(path.join(DATA, 'exports')) ? fs.readdirSync(path.join(DATA, 'exports')) : []).find(n => /\.pptx$/.test(n) && !before.has(n)); }
      await wait(1000); await ev(() => { try { closeModal(); } catch (e) { /* none */ } });
      const z = f ? fs.readFileSync(path.join(DATA, 'exports', f)).toString('latin1') : '', n = new Set((z.match(/ppt\/slides\/slide\d+\.xml/g) || [])).size;
      return { pass: d.fmt === 'pptx' && d.sl === 'all' && /All 5 slides/.test(d.slt) && !!f && n === 5, got: { d, f, n } };
    });
    // ---------- 11. Present for the open deck: at once ----------
    await step('Present from the beginning on the card of the deck that is open: the show starts at once (the click is still fresh), no page change', async () => {
      await go('made-up-five.json'); await openTab();
      await ev(() => { window.__prsSamePage = 1; }); await menuPick('made-up-five.json', 'Present from the beginning');
      const on = await until(() => { const p = fig.presenting(); return p && p.ready; }, null, 15000);
      const p = await ev(() => ({ info: fig.presenting(), home: fig.home(), bar: !!document.querySelector('#presGo'), same: window.__prsSamePage === 1, full: !!document.fullscreenElement }));
      await ev(() => fig.present(false)); await wait(600);
      return { pass: on && p.same && p.info.slide === 1 && !p.home && !p.bar, got: p };
    });
    // ---------- 12. Rename, Duplicate, Move to trash, Put back ----------
    await go('zz-presentations.json'); await openTab();
    await step('Rename from the wall (the editor\'s rename): the file and the card follow', async () => {
      await menuPick('made-up-forty.json', 'Rename'); await page.waitForSelector('#akIn'); await page.fill('#akIn', 'made-up-forty-renamed'); await page.keyboard.press('Enter'); await wait(1200);
      const C = await cards();
      return { pass: EX('made-up-forty-renamed.json') && !EX('made-up-forty.json') && C.some(c => c.id === 'made-up-forty-renamed.json' && c.fresh && c.tag === '40 slides'), got: C };
    });
    await step('Duplicate from the wall makes a copy (the editor\'s Duplicate), shown for a moment', async () => {
      await menuPick('made-up-one.json', 'Duplicate'); await wait(1200); const C = await cards();
      return { pass: EX('made-up-one-copy.json') && C.some(c => c.id === 'made-up-one-copy.json' && c.fresh) && JSON.parse(RT('made-up-one-copy.json')).slides.length === 1, got: C };
    });
    await step('Move to trash from the wall (asked first), In the trash (1)…, Put back', async () => {
      await menuPick('made-up-one-copy.json', 'Move to trash'); await page.waitForSelector('#akOk'); await page.click('#akOk'); await wait(1200);
      const C = await cards(), tl = await page.locator(P + ' [data-wall-trash]').innerText(), gone = !EX('made-up-one-copy.json') && EX('trash/made-up-one-copy.json');
      await page.click(P + ' [data-wall-trash]'); await wait(800); const tb = await page.locator(P + ' [data-wall-trashbox]').innerText();
      await page.locator(P + ' [data-wall-trashbox] .sdw-te', { hasText: 'made-up-one-copy' }).locator('button', { hasText: 'Put back' }).click(); await wait(1200);
      const C2 = await cards(); await page.click(P + ' [data-wall-trashclose]').catch(() => {});
      return { pass: gone && !C.some(c => c.id === 'made-up-one-copy.json') && /In the trash \(1\)…/.test(tl) && /made-up-one-copy/.test(tb) && C2.some(c => c.id === 'made-up-one-copy.json') && EX('made-up-one-copy.json'), got: { tl, tb: tb.slice(0, 200), n: C2.length } };
    });
    // ---------- 13. a crafted deck: markup, 500 slides, an oversized picture ----------
    const MARK = '<img src=x onerror="window.__prsMark=1"><b>bold</b>';
    const big = deck(500, MARK); big.slides[0].name = MARK; big.slides[0].notes = '<script>window.__prsMark=2</script>';
    const png = 'data:image/png;base64,' + bigPng(1500, 1500).toString('base64');
    big.slides[0].objects.push({ id: 'p1', type: 'image', x: 800, y: 450, w: 1500, h: 1500, src: png, fit: 'stretch' });
    W('zz-crafted-deck.json', big); W('made-up-animated.json', anim);
    let ms = 0;
    await step('a crafted deck (500 slides, markup in its texts, names and notes, a first slide holding a ' + Math.round(png.length / 1e6) + ' MB picture): listed within seconds, "500 slides", its markup stays text, nothing runs', async () => {
      await ev(() => { window.__prsMark = 0; }); await ev(() => { if (fig.home()) fig.home(false); }); await wait(300);
      const t0 = Date.now(); await openTab(); await until(s => !!document.querySelector(s + ' .hmc[data-wall-id="zz-crafted-deck.json"]'), P, 20000); ms = Date.now() - t0;
      await showAll(); await wait(1500);
      const X = await ev(s => { const c = document.querySelector(s + ' .hmc[data-wall-id="zz-crafted-deck.json"]'), w = document.querySelector(s + ' [data-wall-of]'); let inShadow = 0; for (const h of w.querySelectorAll('[data-prs-sheet]')) if (h.shadowRoot) inShadow += h.shadowRoot.querySelectorAll('img, script, foreignObject, b').length;
        return { card: !!c, tag: c && c.querySelector('.sdw-k').textContent, pv: c && c.querySelector('[data-wall-preview]').innerText, made: w.querySelectorAll('img, script, b, i').length, inShadow, mark: window.__prsMark }; }, P);
      const tag = (await cards()).find(c => c.id === 'made-up-animated.json');
      return { pass: X.card && X.tag === '500 slides' && X.made === 0 && X.inShadow === 0 && X.mark === 0 && ms < 8000 && tag && /1 with animations/.test(tag.tip), got: Object.assign(X, { ms, anim: tag && tag.tip }) };
    });
    await step('the crafted deck opens and edits normally in the editor (500 slides; an edit is saved), and nothing of its markup runs', async () => {
      await go('zz-crafted-deck.json'); await ev(() => { window.__prsMark = 0; }); await wait(1500);
      const n = await ev(() => fig.slides().length); await ev(() => fig.add('text', { x: 200, y: 100, text: 'Made-up added text', size: 30 })); await ev(() => flushSave()); await wait(1500);
      const F = JSON.parse(RT('zz-crafted-deck.json'));
      return { pass: n === 500 && F.slides.length === 500 && JSON.stringify(F.slides[0].objects).includes('Made-up added text') && await ev(() => window.__prsMark === 0), got: { n } };
    });
    fs.rmSync(path.join(DATA, 'zz-crafted-deck.json'), { force: true });
    // ---------- 14. lazy previews ----------
    for (let i = 0; i < 24; i++) W('zz-lazy-' + String(i).padStart(2, '0') + '.json', deck(2, 'Made-up lazy deck ' + i));
    await step('with 30 decks, the cards far below the window are not drawn until they come near it', async () => {
      await go('zz-presentations.json'); await openTab(); await ev(() => { document.getElementById('hmMain').scrollTop = 0; }); await wait(800);
      const a = await ev(s => { const L = [...document.querySelectorAll(s + ' .hmc[data-wall-id] [data-wall-preview]')]; return { all: L.length, drawn: L.filter(p => p.dataset.drawn).length }; }, P);
      await showAll(); await wait(1200);
      const b = await ev(s => { const L = [...document.querySelectorAll(s + ' .hmc[data-wall-id] [data-wall-preview]')]; return L.filter(p => p.dataset.drawn).length; }, P);
      return { pass: a.all >= 30 && a.drawn < a.all && b === a.all, got: { a, b } };
    });
    for (let i = 0; i < 24; i++) fs.rmSync(path.join(DATA, 'zz-lazy-' + String(i).padStart(2, '0') + '.json'), { force: true });
    // ---------- 15. Home's Figures list ----------
    await go('zz-presentations.json');
    await step('(item 81) Home\'s Figures list leaves the decks out (Presentations lists them); in the Archive a deck has a small "Presentation" tag before "N slides"; a figure without slides has neither', async () => {
      await ev(() => fig.home('figures')); await page.waitForSelector('.hmc[data-n="zz-presentations.json"]');
      const gone = await until(() => !document.querySelector('#hmMain .hmc[data-n="made-up-five.json"]') && !document.querySelector('#hmMain .hmc[data-n="made-up-one.json"]'), null, 15000);
      const zz0 = await ev(() => !!document.querySelector('#hmMain .hmc[data-n="zz-presentations.json"]'));
      for (const f of ['made-up-five.json', 'made-up-one.json']) await ev(f => moveFile(f, 'active', 'archive'), f);
      await ev(() => { homeLoad(true); fig.home('archive'); }); await page.waitForSelector('.hmc[data-n="made-up-five.json"]');
      const tagOf = async f => { let r = null; for (let i = 0; i < 40; i++) { r = await ev(f => { const c = document.querySelector('.hmc[data-n="' + f + '"]'); if (!c) return null; c.scrollIntoView(); return c.querySelector('[data-done]') ? (c.querySelector('.hmsl') || {}).textContent || '' : null; }, f); if (r !== null) break; await wait(300); } return r; };
      const T = { five: await tagOf('made-up-five.json'), one: await tagOf('made-up-one.json') };
      const tip = await ev(() => (document.querySelector('.hmc[data-n="made-up-five.json"] .hmsl .hmtag') || {}).title);
      await t.shot('presentations-home-figures-1366');
      await ev(() => fig.home('figures')); await page.waitForSelector('.hmc[data-n="zz-presentations.json"]'); T.zz = await tagOf('zz-presentations.json');
      for (const f of ['made-up-five.json', 'made-up-one.json']) await ev(f => moveFile(f, 'archive', 'active'), f);   // (back for the steps below)
      await ev(() => homeLoad(true));
      return { pass: gone && zz0 && T.five === 'Presentation5 slides' && T.one === 'Presentation' && T.zz === '' && tip === 'A presentation (Home → Presentations lists it)', got: { gone, zz0, T, tip } };
    });
    await ev(() => fig.home(false)); await wait(300);
    // ---------- 16. phone and dark ----------
    for (const z of [{ w: 1366, h: 768, dark: true }, { w: 390, h: 800 }, { w: 390, h: 800, dark: true }]) {
      const tg = z.w + (z.dark ? '-dark' : '');
      await step('the wall at ' + tg + ': the cards fit the width (no sideways scroll), each with its first slide; screenshots', async () => {
        await size(z.w, z.h, z.dark); await reopen(); await showAll(); await wait(800);
        const a = await ev(s => ({ doc: document.scrollingElement.scrollWidth <= innerWidth + 1, main: (() => { const m = document.getElementById('hmMain'); return !m || m.scrollWidth <= m.clientWidth + 1; })(), drawn: document.querySelectorAll(s + ' [data-prs-sheet][data-drawn]').length }), P);
        await ev(() => { document.getElementById('hmMain').scrollTop = 0; }); await wait(200); await t.shot('presentations-wall-' + tg);
        return { pass: a.doc && a.main && a.drawn >= 5, got: a };
      });
    }
    await step('the bar at 390 px fits the screen (screenshot)', async () => {
      await size(390, 800, false); await reopen();
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-five.json'), { timeout: 30000 }), menuPick('made-up-five.json', 'Present from the beginning')]);
      await ready('made-up-five.json'); await page.waitForSelector('#presGo', { timeout: 8000 }); await wait(300);
      const r = await ev(() => { const b = document.querySelector('#presGo').getBoundingClientRect(), g = document.querySelector('#presGoGo').getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: innerWidth, h: innerHeight, btn: g.width > 0 && g.right <= innerWidth }; });
      await t.shot('presentations-present-bar-390'); await page.click('#presGoNo');
      return { pass: r.l >= 0 && r.r <= r.w && r.t >= 0 && r.b <= r.h && r.btn, got: r };
    });
    await size(1366, 768, false);
    await step('no uncaught error in the page', async () => ({ pass: !perr.length, got: perr }));
  }
};
