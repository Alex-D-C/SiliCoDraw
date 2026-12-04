/* SiliCoDraw's own code (MIT License). The Presentations tab (item 53), first slice (2026-11-30).
   A presentation is what it has always been: a figure file with slides (`slides`, isDeck in figure-editor.html), opened in the figure editor,
   where the slide strip, the animations, the slideshow, the presenter view and the exports are. No new file field marks it, and a file with one
   slide counts too. This tab is where decks are found, started and handed on:
   - the wall: every figure file with slides, each card the first slide as its picture, the number of slides and the date; Open opens the deck in
     the editor; Rename, Duplicate, Move to trash and the trash are the editor's own figure functions (the loader's ui.figureWall, shared with
     the Posters tab);
   - the deck's own tools on each card's menu: Present from the beginning, Presenter view, Export…. A browser goes full screen or opens a second
     window only right after a click, and opening a deck changes the page, which loses the click: so a deck that is not the open one opens with
     one bar holding the button that starts the show (a click or a key there is that click). The open deck starts at once. Export… opens the
     Export dialog with PowerPoint and every slide chosen;
   - New presentation: the editor's own (New figure's Presentation: a title slide and a content slide, 16 : 9), asked for its name only. */
(function () {
  'use strict';
  let api = null, root = null, W = null, FL = null;
  const GO = 'fig.tab.presentations.go';   // (sessionStorage) what the editor does once the deck is open: {file, act: 'present' | 'view' | 'export', at}
  const files = a => FL || (FL = a.ui.figureFiles({ test: t => /"slides"\s*:/.test(t), read: infoOf }));
  const PV_MAX = 3e6;   // a first slide whose picture is larger than this (pictures inside it) is not drawn on the card

  /* ---------- the wall's list: every figure file with slides (a file without "slides" in its text is not parsed) ---------- */
  function infoOf(sc) {
    if (!sc || !isDeck(sc) || !sc.slides.length) return null;
    const S = sc.slides; let anim = 0, vid = 0, notes = 0;
    for (const s of S) {
      if (Array.isArray(s.anims) && s.anims.length) anim++;
      if (typeof s.notes === 'string' && s.notes.trim()) notes++;
      if (Array.isArray(s.objects)) for (const o of s.objects) if (o && o.type === 'video') vid++;
    }
    // only the first slide is kept for the card's picture (a deck of 500 slides keeps one)
    const first = Object.assign({}, sc, { slides: [S[0]] });
    return { first, n: S.length, anim, vid, notes, nv: !!nvMark(sc), w: +sc.w || 1600, h: +sc.h || 900, rs: sc.refSlide !== false };   // (rs, item 55: the deck keeps a reference slide)
  }
  const slidesText = n => n + (n === 1 ? ' slide' : ' slides');
  function cardOf(info) {
    const parts = [slidesText(info.n)];
    if (info.anim) parts.push(info.anim + ' with animations');
    if (info.vid) parts.push(info.vid + (info.vid === 1 ? ' video' : ' videos'));
    if (info.notes) parts.push('speaker notes on ' + info.notes);
    return { tag: (info.nv ? 'Named version · ' : '') + slidesText(info.n), tagTitle: (info.nv ? 'A named version: it stands still · ' : '') + parts.join(' · '),
      no: info.nv ? ['rename'] : [], rs: info.rs, nv: info.nv, preview: (pv, el) => preview(pv, el, info) };
  }
  // the card's picture: the first slide, in its own shape inside the card's frame
  function preview(pv, el, info) {
    pv.classList.add('prs-pv');
    const a = info.w / info.h, fw = 16 / 9, w = a >= fw ? 100 : 100 * a / fw, h = a >= fw ? 100 * fw / a : 100;
    const sheet = el('span', { class: 'prs-sheet', 'data-prs-sheet': '' });
    Object.assign(sheet.style, { width: w + '%', height: h + '%', left: (100 - w) / 2 + '%', top: (100 - h) / 2 + '%' });
    pv.appendChild(sheet);
    let svg = '';
    try { const pw = 320, ph = Math.max(1, Math.round(pw / a)); svg = sceneSvg(info.first, pw, ph); } catch (e) { svg = ''; }
    if (svg && svg.length <= PV_MAX) { try { hmThumbPaint(sheet, { svg }); sheet.dataset.drawn = '1'; return; } catch (e) { /* below */ } }
    pv.textContent = '';
    pv.append(el('span', { class: 'sdw-l sdw-mut', text: svg ? 'The first slide holds pictures too large to draw here' : 'The first slide could not be drawn' }));
  }
  const CSS = `
.sdw .hmc .hmth.sdw-pv.prs-pv{padding:0;background:var(--hover)}
.sdw .hmc .hmth.sdw-pv.prs-pv>.sdw-l{white-space:normal;padding:8px 10px}
.prs-sheet{position:absolute;display:block;background:#fff;box-shadow:0 0 0 1px var(--line-strong)}
`;

  /* ---------- the deck's tools: Present, Presenter view, Export… ---------- */
  // the open deck starts at once (this click is still fresh); another deck opens, and the editor shows the bar that starts it (presGo in figure-editor.html)
  async function present(it, view) {
    if (it.id === FILE && !fileGone && isDeck(scene)) { fig.home(false); try { await showStart({ view: !!view }); } catch (e) { toast(String(e && e.message || e)); } return; }
    go(it, view ? 'view' : 'present');
  }
  function exportIt(it) {
    if (it.id === FILE && !fileGone && isDeck(scene)) { fig.home(false); presExport(); return; }
    go(it, 'export');
  }
  function go(it, act) {
    try { sessionStorage.setItem(GO, JSON.stringify({ file: it.id, act, at: Date.now() })); } catch (e) { /* without it the deck still opens */ }
    openFile(it.id);
  }
  // (item 55) the switch of the reference slide kept by the editor at the end of a deck, as lines of the card's menu (one shows, by the deck's
  // refSlide). The open deck switches at once (turning it off asks what to do with the slide); another deck opens first, then the editor switches it
  // (presGo, act 'refslide'). A named version stands still: no line. Without the editor's reference slide (refSlideSet) there is no line.
  const refSlideGo = it => { if (it.id === FILE && !fileGone && isDeck(scene)) { fig.home(false); refSlideSet(scene.refSlide === false); return; } go(it, 'refslide'); };
  const refSlideLine = () => typeof refSlideSet === 'function' ? [
    { label: 'Reference slide: kept · turn off', when: it => it.rs !== false && !it.nv, run: refSlideGo },
    { label: 'Reference slide: off · turn on', when: it => it.rs === false && !it.nv, run: refSlideGo }] : null;
  function deckTools() {
    const L = [
      { label: 'Present from the beginning', run: it => present(it, false) },
      { label: 'Presenter view', run: it => present(it, true) },
      { label: 'Export…', run: it => exportIt(it) }];
    const r = refSlideLine(); if (r) L.push(...r);
    return L;
  }

  /* ---------- the view ---------- */
  function makeWall() {
    return api.ui.figureWall({
      key: 'presentations', noun: 'presentation', nouns: 'presentations', title: 'Presentations',
      empty: { title: 'No presentations yet', text: 'A presentation is a figure file with slides: you edit it in the figure editor, with its slide strip, animations, slideshow and exports. New presentation starts one with a title slide and a content slide.' },
      news: [{ label: 'New presentation', act: 'new-presentation', title: 'Start a presentation: a title slide and a content slide (16 : 9)', run: () => menuActs.new('slides', true) }],
      files: files(api), card: cardOf, more: deckTools()
    });
  }
  function showWall(...a) { return api && root ? api.ui.redraw(root, () => showWallInPlace(...a)) : showWallInPlace(...a); }   // (item 75) drawn again in place: every scroll and the focus stay
  function showWallInPlace() {
    if (!root) return; root.textContent = '';
    api.place({ view: 'wall', item: '', sub: {} });   // (item 54) a reload comes back to the wall (a deck opens in the editor, which a reload keeps by itself)
    if (!W) W = makeWall();
    root.appendChild(W.el); W.refresh();
  }

  /* ---------- the selfTest (tabs-check.html?tab=presentations): what is a deck, the card's words, the list, a file that is not parsed ---------- */
  async function selfTest(a) {
    const out = [], step = (name, pass, got) => out.push({ name, pass: !!pass, got: pass ? undefined : got });
    const slide = (id, extra) => Object.assign({ id, objects: [{ id: 't1', type: 'text', x: 400, y: 300, text: 'Made-up slide ' + id, size: 40 }] }, extra || {});
    const deck = n => ({ version: 4, w: 1600, h: 900, bg: '#ffffff', slides: Array.from({ length: n }, (x, i) => slide('s' + (i + 1))) });
    const plain = { version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 't1', type: 'text', x: 100, y: 100, text: 'Made-up', size: 20 }] };
    const rd = s => readFig(JSON.stringify(s), 'strict').scene;
    // what is a deck
    const i3 = infoOf(rd(deck(3))), i1 = infoOf(rd(deck(1)));
    step('a file with three slides is a presentation of 3 slides; one with one slide counts too (1 slide)', i3 && i3.n === 3 && i1 && i1.n === 1 && cardOf(i3).tag === '3 slides' && cardOf(i1).tag === '1 slide', { i3: i3 && i3.n, i1: i1 && i1.n });
    step('a figure without slides is no presentation, and reading it adds nothing', infoOf(rd(plain)) === null && !('slides' in rd(plain)) && !readFig(JSON.stringify(plain), 'strict').report.rows.length);
    let tpl = null; try { tpl = tplRead(newTemplate('slides')); } catch (e) { tpl = null; }
    const it = tpl && infoOf(tpl);
    step('New presentation\'s template (the editor\'s own) is a presentation of 2 slides at 16 : 9', !!it && it.n === 2 && it.w === 1600 && it.h === 900, it && { n: it.n, w: it.w, h: it.h });
    // the card's words: counted from the file, nothing else read
    const rich = deck(4); rich.slides[0].notes = 'Made-up notes'; rich.slides[2].notes = 'More made-up notes';
    rich.slides[1].anims = [{ id: 'a1', on: 't1', kind: 'in', fx: 'fade', start: 'click', dur: 0.5, delay: 0 }];
    const ir = infoOf(rd(rich)), cr = ir && cardOf(ir);
    step('the card: "4 slides", its tooltip counts the slides with animations and with speaker notes', !!cr && cr.tag === '4 slides' && /4 slides · 1 with animations · speaker notes on 2/.test(cr.tagTitle), cr && cr.tagTitle);
    step('only the first slide is kept for the card\'s picture', !!ir && ir.first.slides.length === 1 && ir.first.slides[0].id === 's1');
    // the list: a deck is listed, a plain figure and a poster are not; a file whose text has no "slides" is never parsed
    const D3 = 'zz-presentations-selftest-deck.json', D1 = 'zz-presentations-selftest-one.json', PF = 'zz-presentations-selftest-plain.json', PO = 'zz-presentations-selftest-poster.json', HX = 'zz-presentations-selftest-hostile.json';
    const poster = { version: 4, w: 2384, h: 3370, bg: '#ffffff', exportSize: '7.0', poster: { v: 1, cols: 3 }, objects: [] };
    const hostile = '{"version":4,"w":1600,"h":900,"objects":[{"id":"t1","type":"text","x":1,"y":1,"text":"zzPrsHostileMark","size":9}],"__proto__":{"zzPrs":1}}';
    const parse0 = JSON.parse; let seen = 0;
    try {
      for (const [n, b] of [[D3, deck(3)], [D1, deck(1)], [PF, plain], [PO, poster]]) await fetch(n, { method: 'POST', body: JSON.stringify(b) });
      await fetch(HX, { method: 'POST', body: hostile });
      JSON.parse = function (t) { if (typeof t === 'string' && t.includes('zzPrsHostileMark')) seen++; return parse0.apply(JSON, arguments); };
      const L = (await files(a).scan('')).map(x => x.f.name);
      JSON.parse = parse0;
      step('the wall lists the decks of 3 and of 1 slide, and not a plain figure or a poster', L.includes(D3) && L.includes(D1) && !L.includes(PF) && !L.includes(PO), L);
      step('a file without "slides" in its text is not parsed to be listed', seen === 0 && !L.includes(HX) && !({}).zzPrs, { seen });
    } catch (e) { JSON.parse = parse0; step('the wall\'s list ran', false, String(e && e.message || e)); }
    finally { JSON.parse = parse0; for (const n of [D3, D1, PF, PO, HX]) { await fetch('api/move?file=' + encodeURIComponent(n) + '&from=&to=trash', { method: 'POST' }).catch(() => {}); await fetch('api/delete?file=' + encodeURIComponent(n), { method: 'POST' }).catch(() => {}); files(a).forget(n); } }
    // the card's picture: drawn from the first slide (made by code, text as text)
    const box = document.createElement('span'); box.className = 'hmth sdw-pv';
    const mk = rd(deck(2)); mk.slides[0].objects[0].text = '<img src=x onerror="window.__prsMark=1">'; mk.slides[0].bg = '#fde2e2'; window.__prsMark = 0;
    preview(box, a.ui.el, infoOf(mk)); await new Promise(r => setTimeout(r, 60));
    const sh = box.querySelector('[data-prs-sheet]'), sr = sh && sh.shadowRoot;
    step('the card\'s picture is the first slide (its own background), and markup in it stays text', !!sr && !!sr.querySelector('svg') && /#fde2e2/i.test(sr.innerHTML) && !sr.querySelector('img, script, foreignObject') && window.__prsMark === 0, sr ? sr.innerHTML.slice(0, 200) : 'no picture');
    { const T = deckTools(), lab = T.map(x => x.label), rl = T.slice(3), on = { rs: true }, off = { rs: false }, nv = { rs: true, nv: true };
      step('the deck\'s tools on the card\'s menu: Present from the beginning, Presenter view, Export…, and the reference slide\'s switch (one line by the deck\'s refSlide; none for a named version)', JSON.stringify(lab.slice(0, 3)) === JSON.stringify(['Present from the beginning', 'Presenter view', 'Export…']) && (typeof refSlideSet !== 'function' ? rl.length === 0 : rl.length === 2 && rl.filter(x => x.when(on)).map(x => x.label).join() === 'Reference slide: kept · turn off' && rl.filter(x => x.when(off)).map(x => x.label).join() === 'Reference slide: off · turn on' && !rl.some(x => x.when(nv))), lab);
      step('a deck\'s card knows whether it keeps a reference slide (refSlide false = off)', infoOf(rd(Object.assign(deck(2), { refSlide: false }))).rs === false && infoOf(rd(deck(2))).rs === true); }
    return out;
  }

  SiliCoDrawTabs.register({
    key: 'presentations', title: 'Presentations',
    notYet: 'Not here yet: a presentation made from chosen figures, 4 : 3 slides and opening PowerPoint files.',
    mount(r, a) {
      api = a; root = r;
      api.ui.style('presentations', CSS);
      showWall();
    },
    show() { if (W) W.refresh(); },
    unmount() { if (W) W.destroy(); W = null; root = null; api = null; },
    selfTest
  });
})();
