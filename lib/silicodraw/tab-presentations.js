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
   - New presentation: the editor's own (New figure's Presentation: a title slide and a content slide, 16 : 9), asked for its name only;
   - (round slidetmpl) Starting decks…: the editor's own starting decks (PRES_DECKS, deckTemplate in figure-editor.html: a conference talk, a lab
     meeting, a journal club, a defense, a lecture and more), each a card with its most telling slide, name, slides and length and a one-line description;
     a card asks for the name only, as New presentation does (the editor's dialog). New presentation stays the first choice. */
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
.prs-decks{display:flex;flex-direction:column;gap:12px}
.prs-decks>h2{font-size:16px;margin:0;color:var(--ink)}
.prs-decks>.prs-help{font-size:12.5px;color:var(--muted);line-height:1.45;margin:0;max-width:760px}
.prs-decks .hmc .prs-dsc{color:var(--muted);font-size:12px;line-height:1.35;white-space:normal;margin-top:2px}
.prs-decks .hmc .hmnm{white-space:normal;overflow-wrap:anywhere}
.sdw .hmc .hmth.sdw-pv.prs-pv>.sdw-l{white-space:normal;padding:8px 10px}
.prs-sheet{position:absolute;display:block;background:#fff;box-shadow:0 0 0 1px var(--line-strong)}
`;

  /* ---------- the deck's tools: Present, Presenter view, Export… ---------- */
  // the open deck starts at once (this click is still fresh); another deck opens, and the editor shows the bar that starts it (presGo in figure-editor.html)
  async function present(it, view) {
    if (it.id === FILE && !fileGone && isDeck(scene)) { fig.home(false, async () => { try { await showStart({ view: !!view }); } catch (e) { toast(String(e && e.message || e)); } }); return; }   // (round 3) the rest runs once Home is closed (not when the user stays with unsaved work)
    go(it, view ? 'view' : 'present');
  }
  function exportIt(it) {
    if (it.id === FILE && !fileGone && isDeck(scene)) { fig.home(false, () => presExport()); return; }
    go(it, 'export');
  }
  function go(it, act) {
    try { sessionStorage.setItem(GO, JSON.stringify({ file: it.id, act, at: Date.now() })); } catch (e) { /* without it the deck still opens */ }
    openFile(it.id);
  }
  // (item 55) the switch of the reference slide kept by the editor at the end of a deck, as lines of the card's menu (one shows, by the deck's
  // refSlide). The open deck switches at once (turning it off asks what to do with the slide); another deck opens first, then the editor switches it
  // (presGo, act 'refslide'). A named version stands still: no line. Without the editor's reference slide (refSlideSet) there is no line.
  const refSlideGo = it => { if (it.id === FILE && !fileGone && isDeck(scene)) { fig.home(false, () => refSlideSet(scene.refSlide === false)); return; } go(it, 'refslide'); };
  const refSlideLine = () => typeof refSlideSet === 'function' ? [
    { label: 'Turn off the reference slide', when: it => it.rs !== false && !it.nv, run: refSlideGo },
    { label: 'Turn on the reference slide', when: it => it.rs === false && !it.nv, run: refSlideGo }] : null;
  function deckTools() {
    const L = [
      { label: 'Present from the beginning', run: it => present(it, false) },
      { label: 'Presenter view', run: it => present(it, true) },
      { label: 'Export…', run: it => exportIt(it) }];
    const r = refSlideLine(); if (r) L.push(...r);
    return L;
  }

  /* ---------- (round slidetmpl) Starting decks…: the editor's starting decks as cards; a card asks for the name only (the editor's New presentation) ---------- */
  const deckList = () => typeof PRES_DECKS !== 'undefined' && Array.isArray(PRES_DECKS) && typeof deckTemplate === 'function' ? PRES_DECKS : [];
  // pv: the slide a deck's card shows (its most telling one, PRES_DECKS' last field), else the first
  function deckInfo(k, pv) { try { const sc = tplRead(newTemplate(k)), i = infoOf(sc); if (i && pv > 1 && sc.slides[pv - 1]) i.first = Object.assign({}, sc, { slides: [sc.slides[pv - 1]] }); return i; } catch (e) { return null; } }
  function showDecks() {
    if (!root || !W) return; const el = api.ui.el; root.textContent = '';
    const items = [['slides', 'Title and content', 'A title slide and a content slide: the same as New presentation', '']].concat(deckList().map(d => [d[0], d[1], d[3], d[2], d[6]]));
    const grid = el('div', { class: 'hmgrid', 'data-prs-decks': '' });
    for (const [k, name, dsc, len, at] of items) {
      const info = deckInfo(k, at); if (!info) continue;
      const pv = el('span', { class: 'hmth sdw-pv', 'aria-hidden': 'true' });
      const meta = slidesText(info.n) + (len ? ' · ' + len : '');
      const c = el('div', { class: 'hmc', role: 'button', tabindex: '0', 'data-prs-deck': k, title: name + ': ' + dsc, 'aria-label': name + ', ' + meta + '. ' + dsc }, [pv,
        el('span', { class: 'hmtx' }, [el('span', { class: 'hmnm', text: name }), el('span', { class: 'hmdt', text: meta }), el('span', { class: 'prs-dsc', text: dsc })])]);
      const pick = () => menuActs.new(k, true);
      c.onclick = pick; c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick(); } };
      grid.appendChild(c); preview(pv, el, info);
    }
    root.appendChild(el('div', { class: 'sdw prs-decks', 'data-prs-view': 'decks' }, [W.back(() => backFromDecks()), el('h2', { text: 'Starting decks' }),
      el('p', { class: 'prs-help', text: 'Each is an ordinary presentation of a common kind of talk, made of the editor\'s own slides: the placeholder text says what goes where, and each slide has a line of speaker notes. Pick one, give it a name, then replace the text and add your own figures.' }), grid]));
    const f = grid.querySelector('.hmc'); if (f) f.focus({ preventScroll: true });
  }

  // (polish7) back from Starting decks… (its ← All presentations, or Esc): the wall again, the focus on the Starting decks… card that opened the view
  // (it fell to the page; Esc left Home for the editor)
  function backFromDecks() { showWall(); setTimeout(() => { const c = root && root.querySelector('[data-act="pres-decks"]'); if (c && (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected)) c.focus({ preventScroll: true }); }, 60); }

  /* ---------- the view ---------- */
  function makeWall() {
    return api.ui.figureWall({
      key: 'presentations', noun: 'presentation', nouns: 'presentations', title: 'Presentations',
      empty: { title: 'No presentations yet', text: 'A presentation is a figure file with slides: you edit it in the figure editor, with its slide strip, animations, slideshow and exports. New presentation starts one with a title slide and a content slide; in a figure, File ▾ → Make a presentation from this figure turns it into one.' },
      news: [{ label: 'New presentation', act: 'new-presentation', title: 'Start a presentation: a title slide and a content slide (16 : 9)', run: () => menuActs.new('slides', true) }].concat(deckList().length ? [
        { label: 'Starting decks…', act: 'pres-decks', title: 'Start from a deck for a common talk: conference talk, lab meeting, journal club, defense, lecture and more', run: () => showDecks() }] : []),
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
      step('the deck\'s tools on the card\'s menu: Present from the beginning, Presenter view, Export…, and the reference slide\'s switch (one line by the deck\'s refSlide; none for a named version)', JSON.stringify(lab.slice(0, 3)) === JSON.stringify(['Present from the beginning', 'Presenter view', 'Export…']) && (typeof refSlideSet !== 'function' ? rl.length === 0 : rl.length === 2 && rl.filter(x => x.when(on)).map(x => x.label).join() === 'Turn off the reference slide' && rl.filter(x => x.when(off)).map(x => x.label).join() === 'Turn on the reference slide' && !rl.some(x => x.when(nv))), lab);
      step('a deck\'s card knows whether it keeps a reference slide (refSlide false = off)', infoOf(rd(Object.assign(deck(2), { refSlide: false }))).rs === false && infoOf(rd(deck(2))).rs === true); }
    // (round slidetmpl) the starting decks: the pinned list, each a presentation read strictly with nothing to report, a name and one line of notes on
    // every slide, the editor's own elements and built-in icons only, no text under 30 px (the round's rule; release/tests/tabs/presentations/check-decks.js
    // also opens each deck in the editor and measures it)
    { const PIN = [['deckConf', 10], ['deckLightning', 5], ['deckLab', 6], ['deckJournal', 8], ['deckDefense', 18], ['deckProposal', 9], ['deckLecture', 10], ['deckOneSlide', 1], ['deckProgress', 8], ['deckOutreach', 9]];
      const L = deckList(), got = L.map(d => { try { return [d[0], newTemplate(d[0]).slides.length]; } catch (e) { return [d[0], String(e && e.message || e)]; } });
      step('the starting decks: ten, in the pinned order, with their slide counts', JSON.stringify(got) === JSON.stringify(PIN), got);
      const bad = [];
      for (const [k] of PIN) {
        let r = null; try { r = readFig(JSON.stringify(newTemplate(k)), 'strict'); } catch (e) { bad.push([k, 'read', String(e && e.message || e)]); continue; }
        const sc = r.scene; if (r.report.rows.length) bad.push([k, 'rows', r.report.rows.length]);
        if (!isDeck(sc) || sc.w !== 1600 || sc.h !== 900) bad.push([k, 'not a 16 : 9 deck']);
        for (const sl of sc.slides || []) {
          if (!(typeof sl.name === 'string' && sl.name.trim()) || !(typeof sl.notes === 'string' && sl.notes.trim() && !/\n/.test(sl.notes))) bad.push([k, sl.id, 'name or notes']);
          for (const o of sl.objects || []) {
            if (!['text', 'box', 'chip', 'arrow', 'shape', 'icon', 'qr'].includes(o.type)) bad.push([k, sl.id, o.id, o.type]);
            if (o.type === 'icon' && !ICONS[o.kind]) bad.push([k, sl.id, o.id, 'icon ' + o.kind]);
            if (((o.type === 'text' || o.type === 'chip' || o.type === 'box') && String(o.text || '').trim() && +o.size < 30) || (o.type === 'box' && o.title && +o.titleSize < 30)) bad.push([k, sl.id, o.id, 'size ' + o.size]);
          }
        }
      }
      step('each starting deck reads strictly with nothing to report: 16 : 9, a name and one line of speaker notes on every slide, the editor\'s own elements and built-in icons, no text under 30 px', !bad.length, bad.slice(0, 12));
      const it2 = deckInfo('deckConf', 4), pvs = L.map(d => d[6]), okPv = L.every(d => Number.isInteger(d[6]) && d[6] >= 1 && d[6] <= newTemplate(d[0]).slides.length);
      step('a starting deck\'s card: its slides counted, one slide kept for the picture: the deck\'s most telling one (Conference talk: slide 4, Approach)', !!it2 && it2.n === 10 && it2.notes === 10 && it2.first.slides.length === 1 && it2.first.slides[0].name === 'Approach' && okPv && JSON.stringify(pvs) === '[4,3,2,3,5,6,6,1,3,6]', it2 && { n: it2.n, notes: it2.notes, pvs }); }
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
    onKey(e) { if (e.key === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey && root && root.querySelector('[data-prs-view="decks"]')) { backFromDecks(); return true; } return false; },
    unmount() { if (W) W.destroy(); W = null; root = null; api = null; },
    selfTest
  });
})();
