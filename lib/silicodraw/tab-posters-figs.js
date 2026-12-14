/* SiliCoDraw's own code (MIT License). The Posters tab's figures placed live (item 83, first version): another figure file shown inside a poster, drawn
   from its file and following it by itself; it is not edited in place (a double-click opens its own file: pfgOpen in figure-editor.html).
   Loaded by tab-posters.js (api.loadScript('figs')) for My things (its Figures kind) and when a poster that holds a placed figure opens.
   - The placement is the editor's drawing element (custom) with `source` = the figure file's name (the folder's top level, figLinkOk) and `link` = a
     token recorded for this poster (api.links.record): the same link fields, record and trust rule as a table placed from Tables. The drawing kept in
     the poster is what shows wherever the file is missing, cannot be read, or the placement is not followed (another computer, a Save-as copy).
   - Followed: when the poster opens (onFigure), after "Update from my files" (what: 'confirmed'), and when that figure is saved in another window
     (the loader's placedEventNow / the tab's own bus listener while it is open). Only placements whose state is 'ok' are redrawn; others are asked about.
   - Drawn as the editor draws a figure file it did not open (sceneBody: Home's thumbnails, without the frame), clipped to the figure's page and scaled
     by the element's s, so it stays vectors in every export. Its version (a hash of what the drawing is made from) is kept in the drawing's <desc>.
   - The file goes through the editor's strict reader (readStrictFig) and its drawing through svgScrub: nothing of it runs or reaches the network. On the
     website its pictures are put in as data: addresses from the bytes this browser keeps (mediaBytes), never asked of the host.
   - Loops: a figure that contains the poster it would be placed in, directly or through figures placed in it, is refused; a chain deeper than
     PFG_DEPTH too. Found when the poster opens, such a placement is drawn as a plain placeholder. The reads are bounded (a set of names, READ_CAP files).
   - (follow-up of 2026-12-05) A figure renamed inside SiliCoDraw: the loader re-points its records (figureRenamed) and this part re-points the element
     when the poster is open (links.recorded names the new file), one undo step. A placement whose file is missing gets "Choose its file…" (choose):
     another figure takes its place with a fresh token. "Keep its print size" (keepSize) shows a placed figure at the width it prints at by itself
     (its own print size; one without a print size at its own page size); placing offers it when the figure would show smaller than that.
   - (same follow-up) A presentation gets the same Figures choice (its My things): a placement there is the same element, on the slide shown; it is
     followed on every slide of the file. */
(function () {
  'use strict';
  const MARK = 'SiliCoDraw placed figure, version ', READ_CAP = 60, SVG_CAP = 19e5, PIC_CAP = 12e5;
  const base = n => String(n).replace(/\.json$/i, '');
  const verOf = svg => (new RegExp(MARK + '([0-9a-z]+)').exec(typeof svg === 'string' ? svg : '') || [])[1] || '';
  const firstObjs = sc => { try { return (isDeck(sc) ? (sc.slides[0] && sc.slides[0].objects) || [] : sc.objects || []); } catch (e) { return []; } };
  const srcsOf = sc => [...new Set(firstObjs(sc).filter(o => o && o.type === 'custom' && !o.hidden && figLinkOk(o.source)).map(o => o.source))];
  const hostIs = () => isDeck(scene) ? 'presentation' : 'poster';   // what the open file is called in the lines below
  // the open file's placements with the slide each is on (-1: a file without slides); the editor's own scene, every slide
  const placedAll = only => (isDeck(scene) ? scene.slides.map((sl, i) => [(sl && sl.objects) || [], i]) : [[scene.objects || [], -1]])
    .flatMap(([L, si]) => L.filter(o => pfgSrc(o) && (!only || o.source === only)).map(o => ({ o, si })));
  function put(f, si, id, props) {   // inside a batch: an element of the slide shown through fig.update, one on another slide in place (the batch commits it)
    if (si < 0 || !isDeck(scene) || si === CUR) { f.update(id, props); return; }
    const t = ((scene.slides[si] || {}).objects || []).find(x => x.id === id); if (t) Object.assign(t, JSON.parse(JSON.stringify(props)));
  }

  /* ---------- reading a figure file, strictly, as a figure that is opened ---------- */
  async function readFig(name) {   // -> {sc, ver} or {why: 'missing' | 'unread'}
    if (!figLinkOk(name)) return { why: 'unread' };
    let r = null; try { r = await fetch(encodeURIComponent(name), { cache: 'no-store' }); } catch (e) { return { why: 'unread' }; }
    let t = ''; try { t = await r.text(); } catch (e) { t = ''; }   // (the body is always read, also of a 404)
    if (r.status === 404) return { why: 'missing' };
    if (!r.ok || t.length > 8e7) return { why: 'unread' };
    let j = null; try { j = JSON.parse(t); } catch (e) { return { why: 'unread' }; }
    if (!isFig(j)) return { why: 'unread' };
    let sc = null; try { sc = readStrictFig(MAIN && (numOf(j.version) || 1) < SCENE_VERSION ? migrate(j) : j); } catch (e) { sc = null; }
    if (!sc) return { why: 'unread' };
    return { sc };
  }
  function reader(C0, cap, rf) {   // one read per file name for one step (a placement checked, a list drawn); C0: a cache shared with other readers of that step
    const C = C0 || new Map(), seen = new Set(), max = cap || READ_CAP;   // (bug round 11) the cap counts the names THIS reader asked for (one chain), the reads are shared:
    return name => { if (!seen.has(name)) { if (seen.size >= max) return Promise.resolve({ why: 'unread', cap: true }); seen.add(name); }   // one cap for the whole poster put a good
      if (!C.has(name)) C.set(name, (rf || readFig)(name)); return C.get(name); };                                                                 // drawing past the 60th file under a "too deep" box
  }
  // what would hold the poster `host` if `name` were placed in it: '' (nothing wrong), 'loop' (it contains the host, or a figure in the chain contains
  // itself) or 'deep' (more than PFG_DEPTH figures placed in figures, or past READ_CAP files)
  async function chainOf(name, host, read) {
    async function walk(n, d, path) {
      if (n === host || path.includes(n)) return 'loop';
      if (d > PFG_DEPTH) return 'deep';
      const R = await read(n); if (R.cap) return 'deep'; if (!R.sc) return '';   // (a file that is not there draws as it was kept: no loop through it now)
      for (const m of srcsOf(R.sc)) { const w = await walk(m, d + 1, path.concat(n)); if (w) return w; }
      return '';
    }
    return walk(name, 1, []);
  }

  /* ---------- the drawing ---------- */
  function verFor(a, sc) {   // what the drawing is made from: the first page, the page's size and color, the figure's own icons and series colors
    const p = isDeck(sc) ? sc.slides[0] || {} : sc;
    return a.sha256Sync(JSON.stringify([sc.w, sc.h, sc.bg || '', p.bg || '', firstObjs(sc), sc.icons || null, sc.seriesPal || null, sc.font || null])).slice(0, 16);
  }
  async function webPics(sc) {   // (website) a copy of the figure whose pictures are data: addresses made from this browser's bytes (no request at all)
    if (!WEB) return sc;
    const c = JSON.parse(JSON.stringify(sc)), L = firstObjs(c); let used = 0;
    for (const o of L) {
      if (!o || o.type !== 'image' || typeof o.src !== 'string' || !webMedia(o.src) || !/\.(png|jpe?g|gif|webp)$/i.test(o.src)) continue;
      const b = await mediaBytes(o.src); if (!b || b.length * 1.37 + used > PIC_CAP) continue;
      let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
      const ext = (/\.([a-z]+)$/i.exec(o.src) || [])[1].toLowerCase(), u = 'data:image/' + (ext === 'jpg' ? 'jpeg' : ext) + ';base64,' + btoa(bin);
      used += u.length; o.src = u;
    }
    return c;
  }
  async function drawingOf(a, sc) {   // -> {svg, w, h, ver} or null when it would be too large to keep
    const ver = verFor(a, sc), B = sceneBody(await webPics(sc), { own: true }), w = B.w, h = B.h;
    const svg = svgScrub(`<g transform="translate(${-w / 2},${-h / 2})"><desc>${MARK}${ver}</desc><clipPath id="pfgclip"><rect width="${w}" height="${h}"/></clipPath><g clip-path="url(#pfgclip)"><rect width="${w}" height="${h}" fill="${esc(B.bg)}"/>${B.inner}</g></g>`);
    return svg.length > SVG_CAP ? null : { svg, w, h, ver };
  }
  function placeholder(o, why) {   // a loop or a chain too deep, found when the poster opened: a plain box of the size it had, with one line (no file name: it may be exported)
    const w = +o.w > 0 ? +o.w : 400, h = +o.h > 0 ? +o.h : 300, fs = Math.max(10, Math.min(48, w / 22));
    const t = why === 'loop' ? 'Not drawn: this figure would contain itself' : 'Not drawn: figures placed too many levels deep';
    return { svg: svgScrub(`<g transform="translate(${-w / 2},${-h / 2})"><desc>${MARK}${why}</desc><rect width="${w}" height="${h}" fill="#f3f4f6" stroke="#9ca3af" stroke-width="${Math.max(1, w / 400)}" stroke-dasharray="${w / 80} ${w / 120}"/><text x="${w / 2}" y="${h / 2}" font-family="${esc(FONT)}" font-size="${fs}" fill="#4b5563" text-anchor="middle" dominant-baseline="middle">${esc(t)}</text></g>`), w, h, ver: why };
  }

  /* ---------- (follow-up 2026-12-05) its print size: the scale at which a placed figure is as large as it prints by itself ----------
     A figure with a print size (File ▾ Print size, exportMm) in a host with one: its width on the host = its own print width. Otherwise its own page
     size: one of its pixels is one of the host's. -> {s, how: 'print' | 'own', mm} */
  function keepOf(sc, d) {
    const fm = printMmOf(sc), hm = printMm(), W = +scene.w || 1600, dw = +d.w || +sc.w || 1600;
    if (fm > 0 && hm > 0) return { s: fm * W / hm / dw, how: 'print', mm: fm };
    return { s: 1, how: 'own', mm: 0 };
  }
  const pct = v => Math.round(v * 100);
  function keepWords(name, k, got) {   // what keepSize did, in words
    const shown = got >= k.s * 0.995 ? '' : ' (as large as ' + (sectionOf(null) ? 'its column allows' : 'the page allows') + ': ' + pct(got / k.s) + ' %)';
    return k.how === 'print' ? '“' + name + '” is shown at its print size, ' + Math.round(k.mm) + ' mm wide, as it prints by itself' + shown + '.'
      : '“' + name + '” has no print size, so it is shown at its own page size (one of its pixels is one of this ' + hostIs() + '\'s)' + shown + '.';
  }
  function sectionOf(id) {   // the smart-layout section item that holds element id, or null (manual layout, a presentation, not in a section)
    const p = posterOf(scene); if (!p || !p.smart || !p.smart.on || !id) return null;
    for (const x of p.sections || []) for (const it of x.items || []) if (it && it.el === id && !it.pin) return it;
    return null;
  }
  async function keepSize(a, id) {   // "Keep its print size" on a placed figure of the open file (the panel, the Poster check, the line after placing)
    const f = a.editor.fig, o = get(id); if (!o || !pfgSrc(o)) throw new Error('that is not a placed figure');
    if (figFrozen()) throw new Error('this is a named version: it stays as it was named');
    const name = base(o.source), R = await reader()(o.source);
    const k = R.sc ? keepOf(R.sc, { w: o.w }) : { s: 1, how: 'own', mm: 0 };
    const it = sectionOf(id), s0 = +o.s || 1; let got = k.s;
    if (it) {   // smart layout: the section sets the width (pstSize); its item's share of the column says how much: 25 % to 100 %
      const iw = s0 * (+o.w || 1) / (+it.w || 1), fr = k.s * (+o.w || 1) / iw, w = Math.max(.25, Math.min(1, Math.round(fr * 100) / 100));
      got = w * iw / (+o.w || 1);
      await f.batch(() => { if (w >= 1) delete it.w; else it.w = w; f.update(id, { s: +got.toFixed(4) }); }, 'Placed figure at its print size');
    } else {
      const PW = +scene.w || 1600, PH = +scene.h || 900, cap = Math.min(PW * 0.96 / (+o.w || 1), PH * 0.9 / (+o.h || 1));
      got = Math.min(k.s, cap); await f.batch(() => f.update(id, { s: +got.toFixed(4) }), 'Placed figure at its print size');
    }
    const msg = keepWords(name, k, got) + (R.sc ? '' : ' Its file was not found, so its own page size is used.');
    try { a.editor.ui.toast(msg); } catch (e) { /* none */ }
    return { s: got, how: k.how, msg };
  }

  /* ---------- (follow-up 2026-12-05) "Choose its file…": a placement whose file is missing shows another figure, chosen from the list ---------- */
  async function choose(a, id) {
    const o = get(id); if (!o || !pfgSrc(o)) throw new Error('that is not a placed figure');
    if (figFrozen()) throw new Error('this is a named version: it stays as it was named');
    const L = await things(a), was = base(o.source);
    return new Promise(res => {
      const box = modal('<h2>Choose its file</h2><p class="muted" id="pfgChWhy"></p><div class="row"><span>Find</span><input id="pfgChQ" type="search" autocomplete="off"></div><div id="pfgChL" role="listbox" aria-label="Figures" style="display:flex;flex-direction:column;gap:4px;max-height:50vh;overflow-y:auto;margin:6px 0"></div><p class="muted" id="pfgChMsg" role="status"></p><div class="btns"><button id="pfgChNo">Cancel</button></div>');
      box.querySelector('#pfgChWhy').textContent = 'The figure “' + was + '” this placement showed was not found. Choose the figure it should show now: it is drawn from that file and follows it from now on. Nothing else in this ' + hostIs() + ' changes.';
      const q = box.querySelector('#pfgChQ'), list = box.querySelector('#pfgChL'), msg = box.querySelector('#pfgChMsg');
      const done = v => { closeModal(); res(v); };
      box.querySelector('#pfgChNo').onclick = () => done(null);
      const draw = () => {
        const t = q.value.trim().toLowerCase(); list.textContent = '';
        const shown = L.filter(x => !t || x.name.toLowerCase().includes(t));
        if (!shown.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = L.length ? 'No figure has that in its name.' : 'There are no other plain figures to choose from.'; list.appendChild(p); }
        for (const x of shown) {
          const b = document.createElement('button'); b.type = 'button'; b.dataset.pfgChoose = x.id; b.setAttribute('role', 'option');
          b.style.cssText = 'display:flex;align-items:center;gap:10px;text-align:left;justify-content:flex-start;height:auto;padding:4px 8px';
          const pv = document.createElement('span'); pv.style.cssText = 'flex:0 0 auto;width:56px;height:42px;display:inline-block'; if (x.preview) try { x.preview(pv); } catch (e) { /* no picture */ }
          const nm = document.createElement('span'); nm.style.cssText = 'display:flex;flex-direction:column;min-width:0'; const n1 = document.createElement('b'); n1.textContent = x.name; const n2 = document.createElement('small'); n2.className = 'muted'; n2.textContent = x.sub;
          nm.append(n1, n2); b.append(pv, nm);
          b.onclick = async () => {
            list.querySelectorAll('button').forEach(y => { y.disabled = true; }); msg.textContent = 'Reading “' + x.name + '”…';
            try { const r = await rechoose(a, id, x.id); done(r); } catch (e) { msg.textContent = 'Not chosen: ' + (e && e.message || e) + '.'; list.querySelectorAll('button').forEach(y => { y.disabled = false; }); }
          };
          list.appendChild(b);
        }
      };
      q.oninput = draw; q.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); done(null); } e.stopPropagation(); };
      draw(); setTimeout(() => { try { q.focus(); } catch (e) { /* gone */ } }, 0);
    });
  }
  async function rechoose(a, id, name) {   // the placement id shows the figure file `name` from now on (a fresh token, recorded for this file), one undo step
    const f = a.editor.fig, host = FILE, o = get(id);
    if (!o || !pfgSrc(o)) throw new Error('that is not a placed figure');
    if (!figLinkOk(name) || name === host) throw new Error('that figure cannot be shown here');
    const read = reader(), R = await read(name);
    if (!R.sc) throw new Error(R.why === 'missing' ? 'the figure “' + base(name) + '” was not found' : 'the figure “' + base(name) + '” could not be read');
    if (posterOf(R.sc) || isDeck(R.sc)) throw new Error('only plain figures can be shown (not posters or presentations)');
    const c = await chainOf(name, host, read);
    if (c === 'loop') throw new Error('“' + base(name) + '” contains this ' + hostIs() + ' (directly or through figures placed in it): showing it would make a loop');
    if (c === 'deep') throw new Error('“' + base(name) + '” holds figures placed in figures more than ' + PFG_DEPTH + ' levels deep');
    const d = await drawingOf(a, R.sc); if (!d) throw new Error('“' + base(name) + '” is too large to show inside another figure');
    if (FILE !== host || !get(id)) throw new Error('the ' + hostIs() + ' changed meanwhile');
    const s = +(((+o.s || 1) * (+o.w || d.w)) / d.w).toFixed(4), tok = a.linkToken();   // the width it is shown at stays
    await f.batch(() => f.update(id, { svg: d.svg, w: d.w, h: d.h, s, source: name, link: tok, name: 'Figure: ' + base(name).slice(0, 60) }), 'Placed figure: its file chosen');
    await a.links.record(id, name, tok); PFG_NOTE.delete(id);
    try { a.editor.ui.toast('This placement shows “' + base(name) + '” now and follows its file.'); } catch (e) { /* none */ }
    try { if (typeof buildPanel === 'function') buildPanel(); } catch (e) { /* none */ }
    return { id, source: name };
  }

  /* ---------- My things: the Figures kind ---------- */
  let FL = null;
  async function things(a) {
    if (!FL) FL = a.ui.figureFiles({ read: sc => posterOf(sc) || isDeck(sc) ? null : { sc } });   // plain figures only (a poster or a presentation is not offered)
    const L = await FL.scan(''), host = FILE, out = [];
    for (const x of L) {
      if (x.f.name === host || !figLinkOk(x.f.name)) continue;   // never the poster itself
      const sc = x.info.sc; let svg = '';
      if (out.length < 60) try { const k = Math.min(112 / (+sc.w || 1600), 84 / (+sc.h || 900)); svg = sceneSvg(sc, Math.max(1, Math.round((+sc.w || 1600) * k)), Math.max(1, Math.round((+sc.h || 900) * k))); } catch (e) { svg = ''; }
      out.push({ id: x.f.name, name: base(x.f.name), sub: (nvMark(sc) ? 'Named version · ' : '') + (+sc.w || 1600) + ' × ' + (+sc.h || 900) + ' px', at: String(x.f.modified || '').replace(' ', 'T'),
        preview: svg ? box => hmThumbPaint(box, { svg }) : null });
    }
    out.sort((p, q) => String(q.at).localeCompare(String(p.at)));   // the latest changed first
    return out;
  }
  async function place(a, name, opt) {
    const host = FILE, f = a.editor.fig;
    if (!figLinkOk(name)) throw new Error('that is not a figure file of this folder');
    if (name === host) throw new Error('a poster cannot show itself');
    if (figFrozen()) throw new Error('this is a named version: it stays as it was named');
    const read = reader(), R = await read(name);
    if (!R.sc) throw new Error(R.why === 'missing' ? 'the figure “' + base(name) + '” was not found' : 'the figure “' + base(name) + '” could not be read');
    if (posterOf(R.sc) || isDeck(R.sc)) throw new Error('only plain figures can be placed here (not posters or presentations)');
    const c = await chainOf(name, host, read);
    if (c === 'loop') throw new Error('“' + base(name) + '” contains this ' + hostIs() + ' (directly or through figures placed in it): placing it would make a loop');
    if (c === 'deep') throw new Error('“' + base(name) + '” holds figures placed in figures more than ' + PFG_DEPTH + ' levels deep');
    const d = await drawingOf(a, R.sc); if (!d) throw new Error('“' + base(name) + '” is too large to show inside another figure');
    const g = f.get() || {}, PW = +g.w || 1600, PH = +g.h || 900, P = posterOf(g), cols = P ? Math.max(1, Math.min(8, P.cols | 0 || 3)) : 3;
    const s = isDeck(scene) ? Math.min(PW * 0.8 / d.w, PH * 0.8 / d.h) : Math.min((PW / cols - PW * 0.04) / d.w, PH * 0.8 / d.h), pw = d.w * s, ph = d.h * s;   // a column of the poster wide (as the reference list), never past 80 % of its height; on a slide at most 80 % of it each way
    const at = opt && opt.at && Number.isFinite(+opt.at.x) && Number.isFinite(+opt.at.y) ? { x: +opt.at.x - pw / 2, y: +opt.at.y - ph / 2 } : a.freeSpot(pw, ph);
    const tok = a.linkToken();
    const id = f.add('custom', { svg: d.svg, w: d.w, h: d.h, x: Math.round(at.x + pw / 2), y: Math.round(at.y + ph / 2), s: +s.toFixed(4), name: 'Figure: ' + base(name).slice(0, 60), source: name, link: tok });
    await a.links.record(id, name, tok);
    PFG_NOTE.delete(id);
    // (follow-up) shown smaller than it prints by itself, with room to grow: the line offers its print size. In a poster in smart layout the column sets
    // the width (a placed figure fills it), so there is no room: the Poster check says so if its text prints too small.
    const k = keepOf(R.sc, d), smart = !!(P && P.smart && P.smart.on), room = smart ? s : Math.min(k.s, PW * 0.96 / d.w, PH * 0.9 / d.h), small = room > s * 1.1;
    try {
      const said = 'Put the figure “' + base(name) + '” into this ' + (isDeck(scene) ? 'slide' : 'poster') + ', ' + (opt && opt.at ? 'where you dropped it' : 'at the first free place') + '. It follows its file: double-click it to open that figure.';
      if (small) a.editor.ui.toastAct(said + ' It is shown at ' + pct(s / k.s) + ' % of its ' + (k.how === 'print' ? 'print size' : 'own size') + ', so its text is smaller than in its own file.', 'Keep its print size', () => { keepSize(a, id).catch(e => { try { a.editor.ui.toast('Not changed: ' + (e && e.message || e)); } catch (x) { /* none */ } }); });
      else a.editor.ui.toastAct(said, 'Show it', () => { try { f.select([id]); } catch (e) { /* gone */ } });
    } catch (e) { /* none */ }
    try { a.bus.emit('posters:figure-placed', { id }); } catch (e) { /* none */ }
    return { id, keep: small ? pct(s / k.s) : 0 };
  }

  /* ---------- following: the open figure's placed figures drawn again from their files ---------- */
  let Q = Promise.resolve();
  function sync(a, why, only) { const q = Q.then(() => syncNow(a, why, only)); Q = q.catch(e => console.warn('Posters tab: the placed figures were not brought up to date', e)); return q; }
  async function syncNow(a, why, only) {   // why: 'opened' | 'changed' | 'confirmed' | 'file' | 'renamed' (only: that figure file's name, the OLD one for 'renamed')
    if (figFrozen() || !a) return 0;
    const f = a.editor.fig, host = FILE, P = placedAll(only); if (!P.length) return 0;
    const cache = new Map(), read = reader(cache, Infinity), chains = new Map(), draws = new Map(), up = [], was = [], names = [], miss = [], ren = [];   // (the poster's own placements are not capped: it names them itself)
    for (const { o, si } of P) {
      // (follow-up) a figure renamed inside SiliCoDraw: the record of this placement names its new file; the element still holds the old one
      const rec = typeof a.links.recorded === 'function' ? a.links.recorded(o) : '', name = rec && rec !== o.source && figLinkOk(rec) && rec !== host ? rec : o.source;
      const st = a.links.state(o, name), R = await read(name);
      if (st !== 'ok') {
        if (R.sc && (st === 'copy' || st === 'unknown' || st === 'none')) { if (why !== 'file' && why !== 'renamed') a.links.ask({ element: o.id, src: name, label: 'figure “' + base(name) + '”' }); PFG_NOTE.set(o.id, { why: 'ask' }); }
        else PFG_NOTE.delete(o.id);
        continue;
      }
      const moved = name !== o.source;
      if (!R.sc) {
        PFG_NOTE.set(o.id, { why: R.why });
        if (moved) { was.push({ si, id: o.id, props: { source: o.source } }); up.push([si, o.id, { source: name }]); ren.push([base(o.source), base(name)]); }   // (its file is gone too: it still follows the new name)
        if (why === 'opened' && R.why === 'missing' && !miss.includes(base(name))) miss.push(base(name)); continue;
      }
      if (!chains.has(name)) chains.set(name, await chainOf(name, host, reader(cache)));   // (each chain its own count of READ_CAP files)
      const c = chains.get(name); let d = null;
      if (c) { PFG_NOTE.set(o.id, { why: c }); d = placeholder(o, c); }
      else { if (!draws.has(name)) draws.set(name, await drawingOf(a, R.sc)); d = draws.get(name); if (!d) { PFG_NOTE.set(o.id, { why: 'unread' }); continue; } PFG_NOTE.delete(o.id); }
      if (verOf(o.svg) === d.ver && !moved) continue;
      const s = +o.s || 1, ns = +o.w > 0 && d.w !== +o.w ? +(s * o.w / d.w).toFixed(4) : s;   // a figure whose page changed size keeps the width it is shown at
      const props = verOf(o.svg) === d.ver ? {} : { svg: d.svg, w: d.w, h: d.h, s: ns }, back = verOf(o.svg) === d.ver ? {} : { svg: o.svg, w: o.w, h: o.h, s };
      if (moved) { props.source = name; back.source = o.source; ren.push([base(o.source), base(name)]); }
      was.push({ si, id: o.id, props: back }); up.push([si, o.id, props]);
      if (!c && !moved && !names.includes(base(name))) names.push(base(name));
    }
    if (FILE !== host || figFrozen()) return 0;   // (the open figure changed meanwhile)
    const H = hostIs();
    if (up.length) {
      const go = () => { for (const [si, id, p] of up) try { put(f, si, id, p); } catch (e) { /* gone meanwhile */ } };
      if (typeof f.batch === 'function') await f.batch(go, ren.length ? 'Placed figure follows its renamed file' : 'Placed figure redrawn from its file'); else go();
      const undoIt = () => { try { const g2 = () => { for (const x of was) try { put(f, x.si, x.id, x.props); } catch (e) { /* gone */ } }; if (typeof f.batch === 'function') f.batch(g2, 'Placed figure put back'); else g2(); a.editor.ui.toast('Put back as it was. The next save of that figure redraws it again.'); } catch (e) { console.warn('Posters tab: not put back', e); } };
      const lines = [];
      if (ren.length) { const r = ren.filter((x, i) => ren.findIndex(y => y[0] === x[0] && y[1] === x[1]) === i); lines.push(r.length === 1 ? 'The figure “' + r[0][0] + '” placed in this ' + H + ' was renamed to “' + r[0][1] + '”: the placement follows it' : r.length + ' figures placed in this ' + H + ' were renamed (' + r.slice(0, 3).map(x => '“' + x[0] + '” to “' + x[1] + '”').join(', ') + (r.length > 3 ? ', …' : '') + '): the placements follow them'); }
      if (names.length) {
        const n = names.length; lines.push((n === 1 ? 'The figure “' + names[0] + '”' : n + ' figures (' + names.slice(0, 3).map(x => '“' + x + '”').join(', ') + (n > 3 ? ', …' : '') + ')') + ' in this ' + H + ' ' + (n === 1 ? 'was' : 'were') + ' redrawn from ' + (n === 1 ? 'its file' : 'their files') + (why === 'opened' ? ' as the ' + H + ' opened' : why === 'file' ? ': ' + (n === 1 ? 'it was' : 'they were') + ' saved' : ''));
      }
      if (lines.length) try { a.catchUp(lines.join('. '), 'Undo', undoIt); } catch (e) { /* none */ }
    }
    if (miss.length) try { const x = P.find(q => miss.includes(base(q.o.source)) || miss.includes(base(a.links.recorded ? a.links.recorded(q.o) || '' : ''))), id = x && x.o.id; a.catchUp((miss.length === 1 ? 'The figure “' + miss[0] + '” placed in this ' + H + ' was' : miss.length + ' figures placed in this ' + H + ' were') + ' not found (renamed, moved or deleted): ' + (miss.length === 1 ? 'it shows its' : 'they show their') + ' last drawing. Select it and choose its file to show another figure.', 'Show it', () => { try { if (x && isDeck(scene) && x.si >= 0 && x.si !== CUR && scene.slides[x.si]) f.slide(scene.slides[x.si].id); f.select([id]); } catch (e) { /* gone */ } }); } catch (e) { /* none */ }
    try { if (typeof buildPanel === 'function' && sel && [...sel].some(id => P.some(q => q.o.id === id))) buildPanel(); } catch (e) { /* none */ }
    return up.length;
  }

  // (selfTest) the pure parts, on made-up scenes
  const pure = { verOf, srcsOf, chainOf, reader, placeholder, drawingOf, keepOf, MARK };
  if (document.currentScript) document.currentScript.sdtPart = { things, place, sync, choose, rechoose, keepSize, pure };
})();
