/* SiliCoDraw's own code (MIT License). The Posters tab's poster template builder (item 108, phase 2). Loaded by tab-posters.js (api.loadScript('build')).
   A form with a live preview that changes one of the user's poster templates (tab-posters-tpl.js: an ordinary smart poster with its content taken out,
   kept at lab/poster-layouts/<name>.json). Every control writes what a person could set by hand in the editor: the page size, the poster field's
   columns (cols, smart.colW, gapMm, marginMm), the sections list (order, role, "starts a column": brk), smart.headMm and footMm with the title band's and
   a foot band's size and color, the logo boxes, the section boxes' font, sizes and colors, and smart.headFont. Nothing new is stored.
   The preview is laid out by the editor's OWN smart layout on a detached copy (posterLayout in figure-editor.html): never by a layout of its own, and never
   by swapping the open figure. The Poster check runs on the same copy (posterCheck's detached form) and shows findings; it never blocks saving.
   On a phone the builder is view only (one plain line). Design: dev/queue/design-108-poster-template-builder.md, 4.6 and 4.7 (private). */
(function () {
  'use strict';
  const ROLES = [['intro', 'Introduction'], ['methods', 'Methods'], ['results', 'Results'], ['discussion', 'Discussion'], ['concl', 'Conclusions'], ['take-home', 'Take-home message'],
    ['refs', 'References'], ['contact', 'Contact'], ['ack', 'Acknowledgments'], ['funding', 'Funding'], ['other', 'Other']];
  const ROLE_TXT = Object.fromEntries(ROLES);
  const MAX_UNDO = 100, MAX_SEC = 24;
  const STYLE = `
.ptb{display:flex;flex-direction:column;gap:12px;max-width:1240px}
.ptb-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.ptb-bar h2{font-size:16px;margin:0 auto 0 4px;color:var(--ink);min-width:0;overflow-wrap:anywhere}
.ptb-main{display:grid;grid-template-columns:minmax(300px,400px) minmax(0,1fr);gap:16px;align-items:start}
.ptb-form{display:flex;flex-direction:column;gap:10px;min-width:0}
.ptb-form fieldset.pst-card{margin:0;padding:10px 14px 14px;gap:8px;min-width:0}   /* the tabs' own card, field, label and help styles (tab-posters.js); here only the narrower label column of a side panel */
.ptb-form legend{font-weight:600;font-size:13.5px;padding:0 4px;color:var(--ink)}
.ptb-form .pst-f{grid-template-columns:112px minmax(0,1fr)}
.ptb-form .pst-f .pst-ch{gap:6px 8px}
.ptb-form .pst-ch[role=group] input[type=number]{width:64px}
.ptb-secs{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.ptb-sec{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;padding:4px 6px;border:1px solid var(--line);border-radius:8px;background:var(--bg);font-size:13px}
.ptb-sec:focus-within{border-color:var(--accent,#3b6fd8)}
.ptb-sec .ptb-nm{flex:1 1 100%;min-width:0;font-weight:600;overflow-wrap:anywhere}
.ptb-sec .ptb-nm .ptb-col{font-weight:400;margin-left:6px}
.ptb-sec .ptb-brk{margin-right:auto}
.ptb-sec .ptb-col{color:var(--muted);font-size:12px}
.ptb-sec button{height:26px;min-height:0;padding:0 7px;font-size:12.5px}
.ptb-pv{position:sticky;top:8px;display:flex;flex-direction:column;gap:8px;min-width:0}
.ptb-sheet{display:block;background:#fff;box-shadow:0 0 0 1px var(--line-strong),0 1px 4px rgba(0,0,0,.16);max-width:100%;height:auto!important;margin:0 auto}
.ptb-alt{font-size:12.5px;color:var(--ink-2);margin:0;line-height:1.45}
.ptb-alt ul{margin:2px 0 0;padding-left:18px}
.ptb-chk.pst-card{padding:10px 14px;gap:4px}
.ptb-chk h3{font-size:13.5px;margin:0}
.ptb-chk ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3px}
.ptb-chk li{font-size:12.5px;line-height:1.4;padding:2px 0 2px 8px;border-left:3px solid var(--line);overflow-wrap:anywhere}
.ptb-chk li[data-level=warn]{border-left-color:var(--note,#d97706)}
@media (max-width:900px){.ptb-main{grid-template-columns:minmax(0,1fr)}.ptb-main .ptb-pv{position:static;order:-1}}
`;

  /* ---------- the model: pure functions on a template's figure (sc) ---------- */
  const P = sc => posterOf(sc);
  const ptPerPx = sc => { const mm = printMmOf(sc); return mm > 0 && sc.w > 0 ? mm / 25.4 * 72 / sc.w : .75; };
  const mmPerPx = sc => { const mm = printMmOf(sc); return mm > 0 && sc.w > 0 ? mm / sc.w : 25.4 / 72; };
  const byId = (sc, id) => sc.objects.find(o => o && o.id === id);
  const secBoxes = sc => (P(sc).sections || []).filter(x => (!x.zone || x.zone === 'main') && x.el).map(x => ({ x, o: byId(sc, x.el) })).filter(s => s.o && s.o.type === 'box');
  const r1 = v => Math.round(v * 10) / 10;
  const hOf = o => { let h = +o.h || 0; try { h = boxH(o) || h; } catch (e) { /* as stored */ } return h * (+o.s || 1); };
  // the main zone (px): where the section boxes start and end. smart.headMm / footMm when set (the editor's own values), else read from the boxes
  function zone(sc) {
    const p = P(sc), M = p.smart || {}, k = mmPerPx(sc), S = secBoxes(sc);
    let top = Infinity, bot = -Infinity; for (const s of S) { const h = hOf(s.o); top = Math.min(top, s.o.y - h / 2); bot = Math.max(bot, s.o.y + h / 2); }
    const head = M.headMm > 0 ? M.headMm / k : isFinite(top) ? top : sc.h * .2, foot = M.footMm > 0 ? M.footMm / k : isFinite(bot) ? sc.h - bot : 60;
    return { head: Math.max(0, Math.min(sc.h * .6, head)), foot: Math.max(0, Math.min(sc.h * .4, foot)) };
  }
  const titleBand = sc => sc.objects.find(o => o && o.type === 'box' && o.name === 'title band') || null;
  const footBand = sc => sc.objects.find(o => o && o.type === 'box' && o.name === 'foot band') || null;
  const isLogo = o => o && (o.type === 'box' || o.type === 'image') && /^logo\b/i.test(String(o.name || ''));
  const secIds = sc => new Set((P(sc).sections || []).map(x => x.el));
  // places the section boxes in the order of the sections list, in rough columns (a column starts at a section that starts one), stacked in the main zone:
  // the editor's reading (pstRead) then finds this order and the smart layout (pstSolve) lays it out. Writes smart.headMm / footMm (the main zone)
  function normalize(sc, z) {
    const p = P(sc), S = secBoxes(sc), G = pstGeo(sc), k = mmPerPx(sc); z = z || zone(sc);
    p.smart = p.smart || { on: true, plan: 'classic', flow: 'balanced', fill: 'last' };
    p.smart.headMm = r1(z.head * k); p.smart.footMm = r1(z.foot * k);
    const G2 = pstGeo(sc), cols = G2.cols, colOf = []; let c = 0;
    S.forEach((s, i) => { if (i && s.x.brk && c < cols - 1) c++; colOf.push(c); });
    // without enough breaks the sections are spread over the columns by count (the layout balances them anyway)
    const used = new Set(colOf).size; if (used < cols && S.length >= cols && !S.some((s, i) => i && s.x.brk)) S.forEach((s, i) => { colOf[i] = Math.min(cols - 1, Math.floor(i * cols / S.length)); });
    const room = sc.h - z.head - z.foot;
    for (let ci = 0; ci < cols; ci++) {
      const L = S.filter((s, i) => colOf[i] === ci); if (!L.length) continue;
      const h = Math.max(40, (room - (L.length - 1) * G2.gap) / L.length); let y = z.head;
      for (const s of L) { const sc0 = +s.o.s || 1; s.o.w = G2.cwOf(ci) / sc0; s.o.x = G2.colL(ci) + G2.cwOf(ci) / 2; s.o.h = h / sc0; s.o.y = y + h / 2; s.x.col = ci; y += h + G2.gap; }
    }
    void G; void k;
  }
  // the head: the title band ends one gap above the main zone; the texts and logos in it keep their share of its height
  function setHead(sc, headPx) {
    const b = titleBand(sc), G = pstGeo(sc), z = zone(sc), was = z.head;
    if (b) {
      const top = b.y - (+b.h || 0) * (+b.s || 1) / 2, oldH = (+b.h || 0) * (+b.s || 1), newH = Math.max(40, headPx - top - G.gap), f = oldH > 0 ? newH / oldH : 1, ids = secIds(sc);
      for (const o of sc.objects) { if (!o || o === b || ids.has(o.id) || o.type === 'arrow') continue; if (o.y >= top && o.y <= top + oldH) o.y = top + (o.y - top) * f; }
      b.h = newH / (+b.s || 1); b.y = top + newH / 2;
    }
    normalize(sc, { head: Math.max(G.mar, headPx), foot: z.foot }); void was;
  }
  // the foot: a foot band (on or off) of the foot's height less one gap, at the bottom; what lies below the main zone moves with its edge
  function setFoot(sc, footPx, band, color) {
    const z = zone(sc), G = pstGeo(sc), ids = secIds(sc), oldEdge = sc.h - z.foot, newEdge = sc.h - Math.max(G.mar, footPx);
    for (const o of sc.objects) { if (!o || ids.has(o.id) || o.name === 'foot band') continue; const y = o.type === 'arrow' ? ((+o.y1 || 0) + (+o.y2 || 0)) / 2 : +o.y || 0; if (y > oldEdge) { if (o.type === 'arrow') { o.y1 += newEdge - oldEdge; o.y2 += newEdge - oldEdge; } else o.y += newEdge - oldEdge; } }
    let fb = footBand(sc);
    const fh = Math.max(20, sc.h - newEdge - G.gap);
    if (band) {
      if (!fb) { fb = Object.assign({ id: freeId(sc, 'fb'), type: 'box', x: sc.w / 2, y: 0, s: 1, r: 0 }, JSON.parse(JSON.stringify(DEF.box)), { w: sc.w, h: fh, rx: 0, fill: color || '#34497a', stroke: 'none', sw: 0, grow: false, name: 'foot band' }); const bi = sc.objects.findIndex(o => o && ids.has(o.id)); sc.objects.splice(bi < 0 ? 0 : bi, 0, fb); }
      fb.w = sc.w / (+fb.s || 1); fb.x = sc.w / 2; fb.h = fh / (+fb.s || 1); fb.y = sc.h - fh / 2; if (color) fb.fill = color;
    } else if (fb) sc.objects.splice(sc.objects.indexOf(fb), 1);
    normalize(sc, { head: z.head, foot: sc.h - newEdge });
  }
  function freeId(sc, pre) { const have = new Set(sc.objects.map(o => o && o.id)); let i = 1; while (have.has(pre + i)) i++; return pre + i; }
  // logos: none, one on the left, one on the right, or two (left and right): dashed "Logo" boxes in the title band (pictures already there keep their place)
  function setLogos(sc, kind) {
    const b = titleBand(sc), G = pstGeo(sc), L = sc.objects.filter(isLogo), band = b ? { top: b.y - b.h * (+b.s || 1) / 2, h: b.h * (+b.s || 1) } : { top: 0, h: zone(sc).head - G.gap };
    const want = kind === 'two' ? ['left', 'right'] : kind === 'left' ? ['left'] : kind === 'right' ? ['right'] : [];
    const side = o => o.x < sc.w / 2 ? 'left' : 'right', size = Math.max(40, Math.min(240, band.h * .5));
    for (const o of L) if (!want.includes(side(o))) sc.objects.splice(sc.objects.indexOf(o), 1);
    for (const w of want) {
      if (sc.objects.some(o => isLogo(o) && side(o) === w)) continue;
      const x = w === 'left' ? G.mar + size / 2 + 10 : sc.w - G.mar - size / 2 - 10;
      const o = Object.assign({ id: freeId(sc, 'lg'), type: 'box', x, y: band.top + band.h / 2, s: 1, r: 0 }, JSON.parse(JSON.stringify(DEF.box)), { w: size, h: size, rx: 20, fill: '#ffffff', stroke: '#c7cfe6', sw: 2, dash: true, text: 'Logo', size: Math.max(12, Math.round(size / 8)), color: '#6b7280', anchor: 'middle', valign: 'middle', grow: false, name: 'logo ' + (w === 'left' ? 1 : 2) });
      const bi = b ? sc.objects.indexOf(b) + 1 : 0; sc.objects.splice(bi, 0, o);
    }
    // the title, authors and affiliations wrap between the logos
    const tw = want.length ? sc.w - 2 * (G.mar + size + 40) : sc.w - 2 * G.mar - 40;
    for (const o of sc.objects) if (o && o.type === 'text' && /^(title|authors|affiliations)$/.test(o.name || '') && +o.boxW > 0) o.boxW = Math.max(200, tw);
  }
  const logoKind = sc => { const L = sc.objects.filter(isLogo), l = L.some(o => o.x < sc.w / 2), r = L.some(o => o.x >= sc.w / 2); return l && r ? 'two' : l ? 'left' : r ? 'right' : 'none'; };
  // the page size: the same px per mm (printed sizes stay), the bands stretched, what is right of the middle moves with the right edge, the foot with the bottom
  function setPage(sc, e) {
    const k = mmPerPx(sc), W = sc.w, H = sc.h, W2 = Math.max(100, Math.round(e.w / k)), H2 = Math.max(100, Math.round(e.h / k)), dW = W2 - W, dH = H2 - H, z = zone(sc), ids = secIds(sc);
    for (const o of sc.objects) {
      if (!o || ids.has(o.id)) continue;
      const s0 = +o.s || 1, wide = (o.type === 'box' || o.type === 'shape') && !(+o.r) && Math.abs((+o.x || 0) - W / 2) < 1 && (+o.w || 0) * s0 >= W - 1;
      if (o.type === 'arrow') { const f = x => x > W * 2 / 3 ? x + dW : x > W / 3 ? x + dW / 2 : x; o.x1 = f(o.x1); o.x2 = f(o.x2); if ((o.y1 + o.y2) / 2 > H - z.foot) { o.y1 += dH; o.y2 += dH; } continue; }
      if (wide) { o.w = W2 / s0; o.x = W2 / 2; } else o.x = o.x > W * 2 / 3 ? o.x + dW : o.x > W / 3 ? o.x + dW / 2 : o.x;
      if (o.type === 'text' && +o.boxW * s0 > W / 2) o.boxW = Math.max(100, o.boxW + dW / s0);
      if (o.y > H - z.foot) o.y += dH;
    }
    sc.w = W2; sc.h = H2; sc.exportSize = e.key; const pr = exportPreset(e.key, false, H2 / W2); if (pr) { sc.exportMm = pr.mm; sc.exportDpi = pr.dpi; }
    normalize(sc, z);
  }
  function setCols(sc, n) {
    const p = P(sc), M = p.smart || (p.smart = {}); p.cols = Math.max(1, Math.min(POSTER_MAXCOL, n | 0));
    if (Array.isArray(M.colW) && M.colW.length !== p.cols) delete M.colW;
    normalize(sc);
  }
  function addSection(sc, role) {
    const p = P(sc), S = secBoxes(sc), last = S.length ? S[S.length - 1].o : null;
    const look = last ? JSON.parse(JSON.stringify(last)) : Object.assign(JSON.parse(JSON.stringify(DEF.box)), { grow: false });
    const id = freeId(sc, 'sb'), o = Object.assign(look, { id, title: ROLE_TXT[role] || 'Section', text: (PROMPTS[role] || PROMPTS.other), name: String(ROLE_TXT[role] || 'section').toLowerCase() });
    delete o.link; delete o.source; delete o.valign; if (role === 'take-home') o.valign = 'middle';
    const at = last ? sc.objects.indexOf(last) + 1 : sc.objects.length; sc.objects.splice(at, 0, o);
    const used = new Set((p.sections || []).map(x => x.id)); let sid = role, i = 2; while (used.has(sid)) sid = role + '-' + i++;
    (p.sections = p.sections || []).push({ id: sid, role, el: id });
    normalize(sc); return sid;
  }
  function removeSection(sc, sid) { const p = P(sc), x = p.sections.find(s => s.id === sid); if (!x) return; const o = byId(sc, x.el); if (o) sc.objects.splice(sc.objects.indexOf(o), 1); p.sections.splice(p.sections.indexOf(x), 1); normalize(sc); }
  function moveSection(sc, sid, d) { const L = P(sc).sections, i = L.findIndex(s => s.id === sid), j = i + d; if (i < 0 || j < 0 || j >= L.length) return false; [L[i], L[j]] = [L[j], L[i]]; normalize(sc); return true; }
  function eachBox(sc, fn) { for (const s of secBoxes(sc)) fn(s.o); }
  const PROMPTS = { intro: 'Why this question matters, in two or three plain sentences. What was known, and the gap this work fills.', methods: 'Who or what was studied, how many, and the main measurements. One line per step.',
    results: 'Each result: one figure and one sentence that says what it shows.', discussion: 'What the results mean, how they fit with earlier work, and their limits.', concl: '• First main conclusion, stated plainly\n• Second conclusion or implication\n• What comes next',
    'take-home': '**One sentence with the main result.**', refs: 'Cite with Add citation…, then Insert reference list… puts the list here.', contact: 'name@example.org', ack: 'Who helped, and who funded the work.', funding: 'Funders and grant numbers.', other: 'Text of this section.' };

  /* ---------- the view ---------- */
  // o: {path, tpl} (Edit layout… of a template) or {scene, name} (New template…: the plain-columns scaffold)
  function buildView(ctx, o) {
    const a = ctx.a, el = a.ui.el, root = ctx.root(); if (!root) return;
    ctx.setView('tplbuild'); root.textContent = ''; a.place({ view: 'wall', item: '', sub: {} });
    let T = JSON.parse(JSON.stringify(o.tpl ? o.tpl.scene : o.scene)), path = o.path || '', name = o.tpl ? o.tpl.name : (o.name || 'New poster template');
    const undo = [], redo = []; let dirty = !path, L = null, seq = 0, focusKey = '';
    const phone = typeof PHONE === 'function' && PHONE();
    const wrapEl = el('div', { class: 'ptb', 'data-ptb': '' });
    const title = el('h2', { 'data-ptb': 'title' });
    const bUndo = el('button', { type: 'button', 'data-ptb': 'undo', text: 'Undo', title: 'Undo the last change (Ctrl+Z)' }), bRedo = el('button', { type: 'button', 'data-ptb': 'redo', text: 'Redo', title: 'Redo (Ctrl+Y)' });
    const bSave = el('button', { type: 'button', class: 'primary', 'data-ptb': 'save', text: 'Save' }), bSaveAs = el('button', { type: 'button', 'data-ptb': 'save-as', text: 'Save as new…' });
    const back = el('button', { type: 'button', class: 'sdw-back', 'data-wall-back': 'postertpl', 'data-ptb': 'back', text: '← All poster templates', 'aria-label': 'Back to all poster templates', onclick: () => leave() });
    const form = el('div', { class: 'ptb-form', 'data-ptb': 'form' }), pv = el('div', { class: 'ptb-pv', 'data-ptb': 'preview' }), msg = el('p', { class: 'pst-msg', role: 'alert', 'data-ptb': 'msg' });
    wrapEl.append(el('div', { class: 'ptb-bar' }, phone ? [back, title] : [back, title, bUndo, bRedo, bSave, bSaveAs]), msg);
    if (phone) wrapEl.append(el('p', { class: 'pst-sum', 'data-ptb': 'phone', text: 'The builder needs a wider window: on a phone the template is shown here, view only.' }), pv);
    else wrapEl.append(el('div', { class: 'ptb-main' }, [form, pv]));
    root.appendChild(wrapEl);

    const live = () => ctx.view() === 'tplbuild' && ctx.root() && wrapEl.isConnected;
    function change(fn) {
      undo.push(JSON.stringify(T)); if (undo.length > MAX_UNDO) undo.shift(); redo.length = 0;
      try { fn(T); } catch (e) { T = JSON.parse(undo.pop()); msg.textContent = 'That change could not be made: ' + String(e && e.message || e); return; }
      dirty = true; msg.textContent = ''; draw();
    }
    function step(from, to) { if (!from.length) return; const had = document.activeElement; to.push(JSON.stringify(T)); T = JSON.parse(from.pop()); dirty = true; draw(); if ((had === bUndo || had === bRedo) && had.disabled) (had === bUndo ? bRedo : bUndo).focus(); }   // (a button that became disabled keeps the focus in the builder)
    bUndo.onclick = () => step(undo, redo); bRedo.onclick = () => step(redo, undo);
    wrapEl.addEventListener('keydown', e => {
      const t = e.target, typing = !!t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' && !/^(checkbox|radio|button|color|submit)$/.test(t.type || ''));   // (a text or number field keeps its own Ctrl+Z)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing) { const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); step(undo, redo); } else if (k === 'y' || k === 'z' && e.shiftKey) { e.preventDefault(); step(redo, undo); } }
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { const row = t && t.closest && t.closest('[data-ptb-sec]'); if (row) { e.preventDefault(); const sid = row.dataset.ptbSec; focusKey = 'sec:' + sid + ':' + (t.dataset.ptbK || 'up'); change(sc => moveSection(sc, sid, e.key === 'ArrowUp' ? -1 : 1)); } }
    });

    // a labeled control: k = its key (focus comes back to it after the form is drawn again)
    const ctl = (k, label, input, after) => { input.dataset.ptbK = k; if (!input.id) input.id = 'ptb-' + k.replace(/[^a-z0-9-]/gi, '-'); return field(label, after ? el('span', { class: 'pst-ch' }, [input].concat(after)) : input, null, input.id); };
    // the tabs' own field (the New poster form's and the template save form's): .pst-f, its .pst-l label tied to the control, the control, a .pst-help line
    const field = (label, body, help, forId) => el('div', { class: 'pst-f' }, [el(forId ? 'label' : 'span', { class: 'pst-l', for: forId || null, text: label }), el('div', null, [body].concat(help ? [el('p', { class: 'pst-help', text: help })] : []))]);
    const num = (k, label, v, min, max, stepv, fn, unit) => { const i = el('input', { type: 'number', value: String(v), min: String(min), max: String(max), step: String(stepv || 1), inputmode: 'decimal' }); const keepV = () => { if (String(i.value).trim() === '' || !isFinite(+i.value)) i.value = String(v); }; i.addEventListener('blur', keepV);   // (round 3) an emptied field keeps the last value until a number is typed
      i.addEventListener('change', () => { const x = +i.value; if (String(i.value).trim() === '' || !isFinite(x)) return; focusKey = k; change(sc => fn(sc, Math.max(min, Math.min(max, x)))); }); return ctl(k, label, i, unit ? [el('span', { class: 'pst-help', text: unit })] : null); };
    const col = (k, label, v, fn) => { const i = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#000000' }); i.addEventListener('change', () => { if (!/^#[0-9a-f]{6}$/i.test(i.value)) return; focusKey = k; change(sc => fn(sc, i.value.toLowerCase())); }); return ctl(k, label, i); };
    const sel = (k, label, opts, v, fn) => { const s = el('select', null, opts.map(([val, t]) => el('option', { value: val, text: t }))); s.value = v; s.addEventListener('change', () => { focusKey = k; change(sc => fn(sc, s.value)); }); return ctl(k, label, s); };

    function drawForm() {
      if (phone) return;
      const p = P(T), M = p.smart || {}, k = mmPerPx(T), pt = ptPerPx(T), z = zone(T), S = secBoxes(T), b0 = S.length ? S[0].o : DEF.box, tb = titleBand(T), fb = footBand(T);
      const F = ctx.sizes(), cur = F.map(f => ['portrait', 'landscape', 'square'].map(or => f[or] && f[or].key === T.exportSize ? { f, or } : null).find(Boolean)).find(Boolean);
      const keep = document.activeElement && wrapEl.contains(document.activeElement) ? focusKey || document.activeElement.dataset.ptbK : focusKey;
      form.textContent = '';
      // Page
      const fsPage = el('fieldset', { class: 'pst-card', 'data-ptb': 'page' }, [el('legend', { text: 'Page' })]);
      const fam = cur ? cur.f : null;
      fsPage.append(sel('size', 'Size', F.map(f => [f.id, f.text]).concat(cur ? [] : [['', 'Its own size (' + Math.round(T.w * k) + ' × ' + Math.round(T.h * k) + ' mm)']]), cur ? cur.f.id : '', (sc, id) => { const f = F.find(x => x.id === id); const e = f && (f[cur ? cur.or : 'portrait'] || f.portrait || f.landscape || f.square); if (e) setPage(sc, e); }));
      const ors = fam ? ['portrait', 'landscape', 'square'].filter(or => fam[or]) : [];
      if (ors.length > 1) fsPage.append(sel('orient', 'Orientation', ors.map(or => [or, or[0].toUpperCase() + or.slice(1)]), cur.or, (sc, or) => setPage(sc, fam[or])));
      fsPage.append(el('p', { class: 'pst-help', 'data-ptb': 'page-size', text: 'Prints ' + mmIn(T.w * k, T.h * k, false) + '. Text keeps its printed size when the page changes.' }));
      // Columns
      const cols = p.cols || 3, cw = Array.isArray(M.colW) && M.colW.length === cols ? M.colW : null;
      const fsCols = el('fieldset', { class: 'pst-card', 'data-ptb': 'columns' }, [el('legend', { text: 'Columns' })]);
      fsCols.append(sel('cols', 'Number of columns', [1, 2, 3, 4, 5, 6].map(n => [String(n), String(n)]), String(cols), (sc, v) => setCols(sc, +v)));
      if (cols > 1) { const r = el('span', { class: 'pst-ch', role: 'group', 'aria-labelledby': 'ptb-colw-l' });
        for (let i = 0; i < cols; i++) { const inp = el('input', { type: 'number', value: String(cw ? cw[i] : 1), min: '0.2', max: '10', step: '0.1', id: 'ptb-colw-' + i, 'aria-label': 'Width of column ' + (i + 1) + ', as a share' }); inp.dataset.ptbK = 'colw-' + i;
          inp.addEventListener('blur', () => { if (!(+inp.value > 0)) inp.value = String(cw ? cw[i] : 1); });   // (round 3) an emptied field keeps the last value
          inp.addEventListener('change', () => { const x = +inp.value; if (String(inp.value).trim() === '' || !(x > 0)) return; focusKey = 'colw-' + i; change(sc => { const q = P(sc), m = q.smart || (q.smart = {}), w = Array.isArray(m.colW) && m.colW.length === cols ? m.colW.slice() : Array(cols).fill(1); w[i] = Math.max(.2, Math.min(10, Math.round(x * 100) / 100)); if (w.every(v => Math.abs(v - w[0]) < 1e-9)) delete m.colW; else m.colW = w; normalize(sc); }); });
          r.appendChild(inp); }
        const fw = field('Widths', r, 'Shares of the width: 2 is twice as wide as 1.'); fw.querySelector('.pst-l').id = 'ptb-colw-l'; fsCols.append(fw); }
      fsCols.append(num('gap', 'Gap', r1(p.gapMm != null ? p.gapMm : 15), 0, 200, .5, (sc, v) => { P(sc).gapMm = v; normalize(sc); }, 'mm'), num('margin', 'Margin', r1(p.marginMm != null ? p.marginMm : 20), 0, 300, .5, (sc, v) => { P(sc).marginMm = v; normalize(sc); }, 'mm'));
      // Sections
      const fsSec = el('fieldset', { class: 'pst-card', 'data-ptb': 'sections' }, [el('legend', { text: 'Sections' }), el('p', { class: 'pst-help', text: 'In reading order: upper left first. The smart layout balances the columns; “starts a column” puts a section at the top of the next one. Alt+Up and Alt+Down move the section you are on.' })]);
      const ul = el('ul', { class: 'ptb-secs', 'data-ptb': 'sec-list', 'aria-label': 'Sections, in reading order' });
      const colOfSec = new Map(); if (L && L.cols) L.cols.forEach((C, ci) => C.forEach(s => colOfSec.set(s.el, ci)));
      (p.sections || []).forEach((x, i) => {
        const ob = byId(T, x.el); if (!ob) return; const nm = String(ob.title || '').trim() || ROLE_TXT[x.role] || 'Section';
        const btn = (kk, t, aria, fn, dis, to) => { const b = el('button', { type: 'button', text: t, 'aria-label': aria, 'data-ptb-k': kk }); if (dis) b.disabled = true; b.onclick = () => { focusKey = 'sec:' + (to || x.id) + ':' + kk; change(fn); }; return b; };
        const brk = el('input', { type: 'checkbox', id: 'ptb-brk-' + i }); brk.checked = !!x.brk; brk.disabled = i === 0; brk.dataset.ptbK = 'brk'; brk.addEventListener('change', () => { focusKey = 'sec:' + x.id + ':brk'; change(sc => { const y = P(sc).sections.find(s => s.id === x.id); if (y) { if (brk.checked) y.brk = true; else delete y.brk; normalize(sc); } }); });
        const ci = colOfSec.has(x.el) ? colOfSec.get(x.el) : x.col;
        ul.appendChild(el('li', { class: 'ptb-sec', 'data-ptb-sec': x.id }, [el('span', { class: 'ptb-nm' }, [el('span', { 'data-ptb': 'name', text: nm }), el('span', { class: 'ptb-col', 'data-ptb': 'col', text: Number.isInteger(ci) ? 'column ' + (ci + 1) : '' })]),
          el('span', { class: 'pst-ch ptb-brk' }, [el('label', { for: 'ptb-brk-' + i, class: 'pst-help' }, [brk, ' starts a column'])]),
          btn('up', '↑', 'Move ' + nm + ' up', sc => moveSection(sc, x.id, -1), i === 0), btn('down', '↓', 'Move ' + nm + ' down', sc => moveSection(sc, x.id, 1), i === p.sections.length - 1),
          btn('remove', '×', 'Remove ' + nm, sc => removeSection(sc, x.id), p.sections.length <= 1, (p.sections[i + 1] || p.sections[i - 1] || {}).id)]));
      });
      const addSel = el('select', { id: 'ptb-add-role', 'data-ptb-k': 'add-role' }, ROLES.map(([v, t]) => el('option', { value: v, text: t })));
      const addB = el('button', { type: 'button', 'data-ptb': 'add', 'data-ptb-k': 'add', text: '+ Add section' }); addB.disabled = (p.sections || []).length >= MAX_SEC;
      addB.onclick = () => { focusKey = 'add'; change(sc => addSection(sc, addSel.value)); };
      fsSec.append(ul, field('New section', el('span', { class: 'pst-ch' }, [addSel, addB]), null, 'ptb-add-role'));
      // Bands
      const fsBand = el('fieldset', { class: 'pst-card', 'data-ptb': 'bands' }, [el('legend', { text: 'Bands' })]);
      fsBand.append(num('head', 'Head height', Math.round(z.head * k), 20, Math.round(T.h * k * .5), 1, (sc, v) => setHead(sc, v / k), 'mm'));
      if (tb) fsBand.append(col('head-color', 'Head color', tb.fill, (sc, v) => { const b = titleBand(sc); if (b) b.fill = v; }));
      fsBand.append(sel('logos', 'Logos', [['none', 'None'], ['left', 'One, on the left'], ['right', 'One, on the right'], ['two', 'Two, left and right']], logoKind(T), (sc, v) => setLogos(sc, v)));
      fsBand.append(num('foot', 'Foot height', Math.round(z.foot * k), 5, Math.round(T.h * k * .3), 1, (sc, v) => setFoot(sc, v / k, !!footBand(sc), footBand(sc) && footBand(sc).fill), 'mm'));
      const fbOn = el('input', { type: 'checkbox', id: 'ptb-foot-band' }); fbOn.checked = !!fb; fbOn.dataset.ptbK = 'foot-band';
      fbOn.addEventListener('change', () => { focusKey = 'foot-band'; change(sc => setFoot(sc, zone(sc).foot, fbOn.checked, tb ? tb.fill : '#34497a')); });
      fsBand.append(field('Foot band', el('span', { class: 'pst-ch' }, [el('label', { for: 'ptb-foot-band' }, [fbOn, 'A colored band in the foot'])])));
      if (fb) fsBand.append(col('foot-color', 'Foot color', fb.fill, (sc, v) => { const b = footBand(sc); if (b) b.fill = v; }));
      // Type and color
      const fsType = el('fieldset', { class: 'pst-card', 'data-ptb': 'type' }, [el('legend', { text: 'Type and color' })]);
      const fonts = FONTS.map(([v, t]) => [v, t]), bf = b0.font || FONT, hf = M.headFont || bf;
      fsType.append(sel('font', 'Text font', fonts.concat(fonts.some(f => f[0] === bf) ? [] : [[bf, String(bf).split(',')[0]]]), bf, (sc, v) => eachBox(sc, q => { q.font = v; })));
      fsType.append(sel('head-font', 'Header font', [['', 'Same as the text']].concat(fonts), M.headFont && fonts.some(f => f[0] === M.headFont) ? M.headFont : '', (sc, v) => { const m = P(sc).smart || (P(sc).smart = {}); if (v) m.headFont = v; else delete m.headFont; }));
      const tt = T.objects.find(q => q && q.type === 'text' && q.name === 'title');
      if (tt) fsType.append(num('title-size', 'Title size', Math.round((+tt.size || 40) * (+tt.s || 1) * pt), 24, 400, 1, (sc, v) => { const q = sc.objects.find(x => x && x.type === 'text' && x.name === 'title'); if (q) q.size = Math.round(v / pt / (+q.s || 1) * 10) / 10; }, 'pt'));
      fsType.append(num('head-size', 'Header size', Math.round((+b0.titleSize || 22) * (+b0.s || 1) * pt), 12, 200, 1, (sc, v) => eachBox(sc, q => { q.titleSize = Math.round(v / pt / (+q.s || 1) * 10) / 10; }), 'pt'),
        num('body-size', 'Text size', Math.round((+b0.size || 18) * (+b0.s || 1) * pt), 8, 200, 1, (sc, v) => { eachBox(sc, q => { q.size = Math.round(v / pt / (+q.s || 1) * 10) / 10; }); normalize(sc); }, 'pt'));
      fsType.append(col('strip', 'Header strip', b0.titleFill || DEF.box.titleFill, (sc, v) => eachBox(sc, q => { q.titleFill = v; })), col('strip-text', 'Header text', b0.titleColor || DEF.box.titleColor, (sc, v) => eachBox(sc, q => { q.titleColor = v; })),
        col('box-fill', 'Box fill', b0.fill || DEF.box.fill, (sc, v) => eachBox(sc, q => { q.fill = v; })), col('box-line', 'Box line', b0.stroke && b0.stroke !== 'none' ? b0.stroke : '#d1d5db', (sc, v) => eachBox(sc, q => { q.stroke = v; if (!(+q.sw > 0)) q.sw = 2; })),
        col('box-text', 'Text color', b0.color || DEF.box.color, (sc, v) => eachBox(sc, q => { q.color = v; })));
      form.append(fsPage, fsCols, fsSec, fsBand, fsType);
      if (keep) { const [k0, sid, kk] = keep.split(':'); const t = k0 === 'sec' ? (form.querySelector('[data-ptb-sec="' + CSS.escape(sid) + '"] [data-ptb-k="' + CSS.escape(kk) + '"]') || form.querySelector('[data-ptb-sec="' + CSS.escape(sid) + '"] button:not([disabled])')) : form.querySelector('[data-ptb-k="' + CSS.escape(keep) + '"]'); const t2 = t && !t.disabled ? t : k0 === 'sec' ? form.querySelector('[data-ptb-k="add"]') : null; if (t2 && !t2.disabled) t2.focus({ preventScroll: true }); }   // (polish6) a removed section's × gives the focus to the next row's (it fell to the page)
      focusKey = '';
    }
    // (polish7) the sheet is never taller than the scrolling area less its sticky top (an A0 portrait sheet 560 px wide was 792 px high in a 768 px window,
    // so the title band was out of sight while the lower fields were edited), and the column it heads scrolls on its own beside the form
    function drawPreview() {
      pv.textContent = '';
      let R = null; try { R = posterLayout(T, { check: true, again: () => setTimeout(() => { if (pv.isConnected) drawPreview(); }, 0) }); }   // again: a logo's pixel size is known once it has loaded, then its print ppi is checked
      catch (e) { pv.appendChild(el('p', { class: 'pst-msg', text: 'The preview could not be laid out: ' + String(e && e.message || e) })); return; }
      L = R; const sc = R.scene, vh = (pv.closest('#hmMain') || document.documentElement).clientHeight || window.innerHeight || 768, pw = phone ? Math.min(340, (window.innerWidth || 360) - 48) : Math.min(Math.max(260, Math.min(560, Math.floor((pv.clientWidth || 520)))), Math.max(200, Math.floor((vh - 24) * sc.w / sc.h))), ph = Math.max(1, Math.round(pw * sc.h / sc.w));
      const sheet = el('span', { class: 'ptb-sheet', role: 'img', 'aria-label': 'Preview of the template laid out by the smart layout (described below)', 'data-ptb': 'sheet' }); Object.assign(sheet.style, { width: pw + 'px', aspectRatio: sc.w + ' / ' + sc.h }); void ph;   // (the shape kept when the window narrows)
      try { hmThumbPaint(sheet, { svg: sceneSvg(sc, pw, ph) }); } catch (e) { sheet.textContent = ''; }
      const nm = id => { const q = sc.objects.find(x => x && x.id === id); return q && String(q.title || '').trim() || 'Section'; };
      const z = posterSize(sc), p = P(sc), cols = (R.cols || []).filter(C => C.length);
      const alt = el('div', { class: 'ptb-alt', 'data-ptb': 'alt', id: 'ptb-alt' }, [el('span', { text: (z.mm ? z.name + ', prints ' + mmIn(z.mm, z.hmm, z.inch) : sc.w + ' × ' + sc.h + ' px') + ' · ' + (p.cols || 1) + ' column' + ((p.cols || 1) === 1 ? '' : 's') + (p.smart && p.smart.on ? ' · smart layout' : ' · manual layout') + (logoKind(sc) !== 'none' ? ' · logos: ' + { left: 'one, left', right: 'one, right', two: 'two' }[logoKind(sc)] : '') + (footBand(sc) ? ' · a foot band' : '') }),
        el('ul', null, cols.map((C, i) => el('li', { text: 'Column ' + (i + 1) + ': ' + C.map(s => nm(s.el)).join(', ') })))]);
      sheet.setAttribute('aria-describedby', 'ptb-alt');
      const rows = (R.rows || []).filter(r => r.level === 'warn'), info = (R.rows || []).filter(r => r.level !== 'warn');
      const chk = el('section', { class: 'pst-card ptb-chk', 'data-ptb': 'check', 'aria-label': 'Poster check of the template' }, [el('h3', { text: 'Poster check: ' + (rows.length ? rows.length + ' to look at' : 'nothing to look at') }),
        el('ul', null, rows.concat(info).slice(0, 12).map(r => el('li', { 'data-level': r.level, 'data-kind': r.kind, text: (r.level === 'warn' ? '! ' : '') + (r.name ? '“' + r.name + '”: ' : '') + r.msg }))),
        el('p', { class: 'pst-help', text: 'With the prompts in place of your text, at print size. The check shows what to look at; it never stops you from saving.' })]);
      pv.append(sheet, alt, chk);
      { const st = getComputedStyle(pv).position === 'sticky'; pv.style.maxHeight = st ? Math.max(240, vh - 16) + 'px' : ''; pv.style.overflowY = st ? 'auto' : ''; }   // (polish7) the preview column (sheet, description, check) is never taller than the scrolling area: at the end of the form the taller column was pushed up with it, the sheet out of sight
    }
    // (state 7b) the cap follows the window: a resize draws the preview again (debounced; the listener goes with the builder at the next resize after it)
    let rzT = 0; const onRz = () => { clearTimeout(rzT); rzT = setTimeout(() => { if (!pv.isConnected) { window.removeEventListener('resize', onRz); return; } drawPreview(); }, 250); };
    window.addEventListener('resize', onRz);
    function draw() {
      const my = ++seq; title.textContent = name + (dirty ? ' (not saved)' : '');
      bUndo.disabled = !undo.length; bRedo.disabled = !redo.length;
      drawPreview(); if (my !== seq) return; drawForm();
    }
    async function writeTo(n, asNew) {
      const lay = posterLayout(T), s = lay.scene; for (const x of P(s).sections || []) { delete x.items; delete x.autoSum; }
      if (asNew || !path) return ctx.save(n, s);
      const f = ctx.pure.wrap(n, s); if (o.tpl && o.tpl.made) f.made = o.tpl.made;
      if (JSON.stringify(f, null, 1).length > 8e6) throw new Error('the template would be larger than 8 MB (its logos are too large): use smaller logo pictures');   // (round 3) the same limit as Save as new
      await a.store.write(path, f); return path;
    }
    async function doSave(asNew) {
      msg.textContent = '';
      let n = name;
      if (asNew || !path) { const t = ctx.pure.plainName(await askText(asNew ? 'Save as a new template, named:' : 'Name of the new template:', asNew ? (name + ' (copy)').slice(0, 80) : name)); if (!t) return; n = t; }
      bSave.disabled = bSaveAs.disabled = true;
      try { const p2 = await writeTo(n, asNew); if (!live()) return; path = p2; name = n; dirty = false; toast('Template saved: “' + n + '”'); draw(); }
      catch (e) { msg.textContent = 'Could not save the template: ' + String(e && e.message || e); }
      finally { bSave.disabled = bSaveAs.disabled = false; const f = document.activeElement; if (live() && (!f || f === document.body)) (asNew ? bSaveAs : bSave).focus({ preventScroll: true }); }   // (polish6) the disabled button had dropped the focus to the page
    }
    bSave.onclick = () => doSave(false); bSaveAs.onclick = () => doSave(true);
    async function leave() {
      if (dirty && !phone && !(await askYes('Leave the builder', 'Leave without saving? Your changes to “' + name + '” are lost.', 'Leave without saving', true))) return;
      ctx.showTpls(path ? { focus: path } : undefined);
    }
    // on phones the builder is view only: nothing changes, so nothing is asked when leaving
    if (phone) dirty = false;
    draw(); setTimeout(() => { if (live() && !phone) { const f = form.querySelector('select,input,button'); if (f) f.focus({ preventScroll: true }); } }, 0);
    // (item 108) every other way out (another Home section, Back to the figure, Go to, closing or reloading the window): the tab asks with this
    const unsaved = () => dirty && !phone ? { title: 'Leave the builder', msg: 'Leave without saving? Your changes to “' + name + '” are lost.', ok: 'Leave without saving' } : null;
    return { leave, dirty: () => dirty, unsaved };
  }

  const pure = { normalize, setHead, setFoot, setLogos, setPage, setCols, addSection, removeSection, moveSection, zone, logoKind, ROLES };
  if (document.currentScript) document.currentScript.sdtPart = { CSS: STYLE, buildView, pure };
})();
