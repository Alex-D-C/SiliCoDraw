/* SiliCoDraw's own code (MIT License). The Posters tab's PowerPoint part (item 99, first version, 2026-12-09): a poster template made in
   PowerPoint (.pptx, or a .potx template file) becomes a new poster with the template's page size, background, title band, logos, section
   headers, body text, picture frames, footer, colors and fonts (the nearest of the editor's own). Loaded by tab-posters.js
   (api.loadScript('pptx')) when New poster → From a PowerPoint template… is chosen or a .pptx is dropped on the Posters wall.
   - The file is read with the editor's own unzip and DOMParser as XML (a part with a DOCTYPE or an ENTITY is refused, so no entity is ever
     expanded); its text is taken as text, never as markup. Nothing is fetched: linked pictures are counted, never followed. Macros, embedded
     spreadsheets and charts are never read or run. Pictures go through the editor's own picture cleaning (picSafe) before they are stored.
   - One slide is used (the first, or the one chosen). Its placeholders take their place, size, look and prompt text from the slide's layout
     and master, as PowerPoint draws them; an empty placeholder keeps its prompt text ("Body text…") as the starter of its section.
   - The layout is read into a smart poster (item 56) when it fits: section headers of one look, in columns that do not overlap, with
     everything else of the content inside one column. Each section becomes a section box (its header the box's header strip, the text below
     it the box's own text, its pictures, frames and captions its items); what lies above the sections (title, authors, logos) and below them
     stays where the template has it. Columns of different widths keep their widths (smart.colW), and the section headers keep the template's
     font and the line under them (smart.headFont, headLine, headLineC; round fuposter, 2026-12-10, the owner's answer to the digest's question 14).
     A layout that does not fit, or Manual, keeps every part as a plain placed element at the template's exact place and size.
   - plan() is pure (the made-up templates of the checks read the same way as a real one); scene() writes the figure; store() puts the
     pictures beside the figure only when Create poster is pressed. */
(function () {
  'use strict';
  const CAP = { file: 100e6, xml: 20e6, items: 1500, pics: 60, pic: 25e6, text: 20000 };
  const EMU = 12700;   // EMU per page px: 1 px of the page prints as 1 pt at the template's own size, so font sizes are the printed ones
  const RNS = ['http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'http://purl.oclc.org/ooxml/officeDocument/relationships'];
  const dec = new TextDecoder('utf-8', { fatal: false });
  const kids = (el, ln) => { const o = []; if (el) for (let c = el.firstElementChild; c; c = c.nextElementSibling) if (!ln || c.localName === ln) o.push(c); return o; };
  const kid = (el, ln) => { if (el) for (let c = el.firstElementChild; c; c = c.nextElementSibling) if (c.localName === ln) return c; return null; };
  const path = (el, ...ns) => { for (const n of ns) { el = kid(el, n); if (!el) return null; } return el; };
  const att = (el, n) => el ? el.getAttribute(n) : null;
  const num = (el, n, d) => { const v = el && el.getAttribute(n); return v == null || v === '' || !isFinite(+v) ? d : +v; };
  const rid = (el, n) => { if (!el) return ''; for (const ns of RNS) { const v = el.getAttributeNS(ns, n || 'embed'); if (v) return v; } return el.getAttribute('r:' + (n || 'embed')) || ''; };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;

  function xmlOf(bytes, what, rep) {
    if (!bytes) return null;
    if (bytes.length > CAP.xml) { rep.refused.push(what + ' is larger than ' + CAP.xml / 1e6 + ' MB: not read'); return null; }
    const t = dec.decode(bytes);
    if (/<!DOCTYPE|<!ENTITY/i.test(t)) { rep.refused.push(what + ' has a DOCTYPE or an ENTITY (PowerPoint never writes one): not read, so no entity is ever expanded'); return null; }
    const d = new DOMParser().parseFromString(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t, 'application/xml');
    if (d.getElementsByTagName('parsererror').length) { rep.refused.push(what + ' is not well-formed XML: not read'); return null; }
    return d;
  }
  // a part's path from the part that names it (relationship targets are relative to the naming part's folder)
  function resolve(from, tg) {
    if (/^[a-z]+:/i.test(tg)) return null;
    const parts = (tg.startsWith('/') ? tg.slice(1) : from.replace(/[^/]*$/, '') + tg).split('/'), out = [];
    for (const p of parts) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
    return out.join('/');
  }

  /* ============================== the package ============================== */
  // -> {F, rep, cx, cy, slides: [{path, label}], name}; throws a plain sentence when the file cannot be read at all
  async function open(api, buf, fileName) {
    const rep = { file: String(fileName || 'template.pptx'), notes: [], dropped: [], refused: [], fonts: [], used: '' };
    if (buf.byteLength > CAP.file) throw new Error('The file is ' + (buf.byteLength / 1e6).toFixed(1) + ' MB; at most ' + CAP.file / 1e6 + ' MB are read.');
    const u = new Uint8Array(buf);
    if (u[0] === 0xd0 && u[1] === 0xcf && u[2] === 0x11 && u[3] === 0xe0) throw new Error('This is an older PowerPoint file (.ppt) or a password-protected one: neither is read. In PowerPoint, save it as a .pptx without a password, then use that.');
    let ents;
    try { ents = await api.editor.zip.unzip(buf); } catch (e) { throw new Error('This is not a PowerPoint file (it is not a zip package: ' + e.message + ').'); }
    const F = new Map(); for (const e of ents) F.set(e.name.replace(/^\/+/, ''), e.data);
    const unread = ents.filter(e => !e.data).length;
    if (unread) rep.notes.push(unread + ' part' + (unread > 1 ? 's' : '') + ' of the package could not be unpacked (too large or damaged) and were left out.');
    const ct = dec.decode(F.get('[Content_Types].xml') || new Uint8Array());
    if (!/presentationml\.(presentation|template|slideshow)\.main|presentationml\.presentation\.macroEnabled|presentationml\.template\.macroEnabled/i.test(ct)) throw new Error('This is not a PowerPoint presentation or template (.pptx, .potx).');
    if ([...F.keys()].some(n => /vbaProject\.bin$/i.test(n)) || /macroEnabled/i.test(ct)) rep.dropped.push('Macros: the file has them. They were never read or run.');
    const root = xmlOf(F.get('_rels/.rels'), 'The package’s list of parts', rep);
    let presPath = 'ppt/presentation.xml';
    if (root) for (const r of kids(root.documentElement, 'Relationship')) if (/\/officeDocument$/.test(att(r, 'Type') || '')) { const p = resolve('', att(r, 'Target') || ''); if (p) presPath = p; }
    const pres = xmlOf(F.get(presPath), 'The presentation', rep);
    if (!pres) throw new Error(rep.refused.join('; ') || 'The presentation part of this file could not be read.');
    const sz = path(pres.documentElement, 'sldSz'), cx = num(sz, 'cx', 0), cy = num(sz, 'cy', 0);
    if (!(cx >= 9e5 && cy >= 9e5 && cx <= 1.8e8 && cy <= 1.8e8)) throw new Error('The slide size of this file (' + r1(cx / 36000) + ' × ' + r1(cy / 36000) + ' mm) is not one a poster can have (25 mm to 5 m a side).');
    const prel = relsOf(F, presPath, rep), slides = [];
    for (const s of kids(path(pres.documentElement, 'sldIdLst'), 'sldId')) { const r = prel.get(rid(s, 'id')); if (r && r.path && F.get(r.path)) slides.push({ path: r.path }); }
    if (!slides.length) throw new Error('This file has no slide to read (a template file with only layouts: add a slide with the poster layout in PowerPoint and save it).');
    const P = { F, rep, cx, cy, slides, name: rep.file, defText: path(pres.documentElement, 'defaultTextStyle'), cache: new Map() };
    slides.forEach((s, i) => { let t = ''; try { const d = part(P, s.path); if (d) for (const e of d.doc.getElementsByTagNameNS('*', 't')) { t += e.textContent + ' '; if (t.length > 60) break; } } catch (e) { /* none */ } s.label = 'Slide ' + (i + 1) + (t.trim() ? ': ' + t.trim().replace(/\s+/g, ' ').slice(0, 48) : ''); });
    return P;
  }
  function relsOf(F, p, rep) {
    const m = new Map(), rp = p.replace(/([^/]*)$/, '_rels/$1.rels'), d = xmlOf(F.get(rp), 'The list of parts of ' + p, rep);
    if (d) for (const r of kids(d.documentElement, 'Relationship')) { const ext = /external/i.test(att(r, 'TargetMode') || ''); m.set(att(r, 'Id'), { type: att(r, 'Type') || '', ext, path: ext ? null : resolve(p, att(r, 'Target') || '') }); }
    return m;
  }
  function part(P, p) {
    if (P.cache.has(p)) return P.cache.get(p);
    const doc = xmlOf(P.F.get(p), p, P.rep), v = doc ? { path: p, doc, root: doc.documentElement, rels: relsOf(P.F, p, P.rep) } : null;
    P.cache.set(p, v); return v;
  }
  const relOf = (pt, type) => { if (pt) for (const r of pt.rels.values()) if (r.path && r.type.endsWith('/' + type)) return r.path; return null; };

  /* ============================== colors ============================== */
  const hex2 = n => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  const rgbHex = (r, g, b) => '#' + hex2(r) + hex2(g) + hex2(b);
  function hexRgb(h) { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgbHsl([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, s, l]; }
  function hslRgb([h, s, l]) { if (!s) return [l * 255, l * 255, l * 255]; const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = t => { t = (t % 1 + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]; }
  const PRST = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', grey: '808080', orange: 'FFA500', navy: '000080', darkBlue: '00008B', darkRed: '8B0000', darkGreen: '006400', ltGray: 'D3D3D3', dkGray: 'A9A9A9' };
  // a color element (srgbClr, schemeClr…) with its changes (lumMod, tint…) -> {hex, a} or null; ctx: {theme, map, ph}
  function colorEl(c, ctx) {
    if (!c) return null; let rgb = null;
    switch (c.localName) {
      case 'srgbClr': rgb = hexRgb(att(c, 'val')); break;
      case 'sysClr': rgb = hexRgb(att(c, 'lastClr')) || (/window$/i.test(att(c, 'val') || '') ? [255, 255, 255] : [0, 0, 0]); break;
      case 'prstClr': rgb = hexRgb(PRST[att(c, 'val')] || '808080'); break;
      case 'scrgbClr': { const g = v => { v = clamp(v / 1e5, 0, 1); return 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055); }; rgb = [g(num(c, 'r', 0)), g(num(c, 'g', 0)), g(num(c, 'b', 0))]; break; }
      case 'hslClr': rgb = hslRgb([num(c, 'hue', 0) / 21600000, num(c, 'sat', 0) / 1e5, num(c, 'lum', 0) / 1e5]); break;
      case 'schemeClr': { let v = att(c, 'val') || ''; if (v === 'phClr') { if (!ctx.ph) return null; rgb = hexRgb(ctx.ph.hex); break; } v = ctx.map[v] || v; rgb = hexRgb(ctx.theme.colors[v] || ''); break; }
      default: return null;
    }
    if (!rgb) return null; let a = 1, hsl = null;
    const H = () => hsl || (hsl = rgbHsl(rgb)), back = () => { if (hsl) { rgb = hslRgb(hsl); hsl = null; } };
    for (const m of kids(c)) {
      const v = num(m, 'val', 0) / 1e5;
      switch (m.localName) {
        case 'alpha': a = clamp(v, 0, 1); break;
        case 'lumMod': H()[2] = clamp(H()[2] * v, 0, 1); break;
        case 'lumOff': H()[2] = clamp(H()[2] + v, 0, 1); break;
        case 'satMod': H()[1] = clamp(H()[1] * v, 0, 1); break;
        case 'satOff': H()[1] = clamp(H()[1] + v, 0, 1); break;
        case 'tint': back(); rgb = rgb.map(x => x + (255 - x) * (1 - v)); break;
        case 'shade': back(); rgb = rgb.map(x => x * v); break;
        case 'inv': back(); rgb = rgb.map(x => 255 - x); break;
        case 'gray': back(); { const y = .3 * rgb[0] + .59 * rgb[1] + .11 * rgb[2]; rgb = [y, y, y]; } break;
        default: break;
      }
    }
    back(); return { hex: rgbHex(...rgb), a };
  }
  const colorIn = (el, ctx) => { if (!el) return null; for (const c of kids(el)) { const v = colorEl(c, ctx); if (v) return v; } return null; };
  // a fill (spPr or bgPr): {hex, a} | 'none' | null (not said here); gradients take their first stop, pictures say so
  function fillOf(sp, ctx, note) {
    if (!sp) return null;
    for (const c of kids(sp)) {
      if (c.localName === 'noFill') return 'none';
      if (c.localName === 'solidFill') return colorIn(c, ctx) || 'none';
      if (c.localName === 'gradFill') { const g = kids(path(c, 'gsLst'), 'gs'); if (note) note('gradient'); return g.length ? colorIn(g[Math.floor((g.length - 1) / 2)], ctx) || 'none' : 'none'; }
      if (c.localName === 'pattFill') { if (note) note('pattern'); return colorIn(kid(c, 'fgClr'), ctx) || 'none'; }
      if (c.localName === 'blipFill') return { blip: c };
      if (c.localName === 'grpFill') return ctx.grpFill || null;
    }
    return null;
  }

  /* ============================== the slide: what PowerPoint draws, flattened ============================== */
  // one slide -> {W, H, bg, items, theme, layoutName} (items in page px, back to front)
  function slideModel(P, si) {
    const rep = P.rep, S = part(P, P.slides[si].path); if (!S) throw new Error('The slide could not be read.');
    const L = part(P, relOf(S, 'slideLayout')), M = L && part(P, relOf(L, 'slideMaster')), TH = M && part(P, relOf(M, 'theme'));
    const theme = { colors: {}, major: 'Calibri', minor: 'Calibri' };
    if (TH) {
      const cs = TH.doc.getElementsByTagNameNS('*', 'clrScheme')[0];
      for (const c of kids(cs)) { const v = colorIn(c, { theme, map: {} }); if (v) theme.colors[c.localName] = v.hex; }
      const fs = TH.doc.getElementsByTagNameNS('*', 'fontScheme')[0], lat = n => att(path(fs, n, 'latin'), 'typeface');
      if (fs) { theme.major = lat('majorFont') || theme.major; theme.minor = lat('minorFont') || theme.minor; }
      theme.lnW = kids(TH.doc.getElementsByTagNameNS('*', 'lnStyleLst')[0], 'ln').map(l => num(l, 'w', 9525));
    }
    const map = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' };
    const mapFrom = el => { if (el) for (const a of el.attributes) map[a.name] = a.value; };
    if (M) mapFrom(path(M.root, 'clrMap'));
    for (const X of [L, S]) { const o = X && path(X.root, 'clrMapOvr', 'overrideClrMapping'); if (o) mapFrom(o); }
    const ctx = { theme, map, ph: null }, W = Math.round(P.cx / EMU * 100) / 100, H = Math.floor(W * P.cy / P.cx * 100 + 1e-9) / 100, items = [], notes = new Set();   // H rounded down: the page is never taller for its width than the template's, so a poster preset's sheet width is kept exactly (exportPreset fits the width to the shape)
    const note = k => notes.add(k);
    // the background: the slide's, else the layout's, else the master's
    let bg = '#ffffff';
    for (const X of [S, L, M]) {
      const b = X && path(X.root, 'cSld', 'bg'); if (!b) continue;
      const pr = kid(b, 'bgPr'), rf = kid(b, 'bgRef');
      if (pr) { const f = fillOf(pr, ctx, note); if (f && f.blip) { items.push({ kind: 'pic', layer: X === S ? 'slide' : X === L ? 'layout' : 'master', blip: f.blip, part: X, x: 0, y: 0, w: W, h: H, name: 'background picture', back: true }); } else if (f && f !== 'none') bg = f.hex; }
      else if (rf) { const c = colorIn(rf, ctx); if (c) bg = c.hex; }
      break;
    }
    const show = el => att(el, 'showMasterSp') !== '0';
    const layers = [];
    if (M && L && show(L.root) && show(S.root)) layers.push(['master', M]);
    if (L && show(S.root)) layers.push(['layout', L]);
    layers.push(['slide', S]);
    // the placeholders of the layout and the master a slide's placeholder takes its place, look and prompt from
    const phOf = sp => { const p = path(sp, 'nvSpPr', 'nvPr', 'ph') || path(sp, 'nvPicPr', 'nvPr', 'ph') || path(sp, 'nvGraphicFramePr', 'nvPr', 'ph'); return p ? { type: att(p, 'type') || 'obj', idx: att(p, 'idx') } : null; };
    const phList = X => X ? [...X.root.getElementsByTagNameNS('*', 'sp')].concat([...X.root.getElementsByTagNameNS('*', 'pic')]).map(sp => ({ sp, ph: phOf(sp) })).filter(x => x.ph) : [];
    const LPH = phList(L), MPH = phList(M);
    const kindOf = t => /^(title|ctrTitle)$/.test(t) ? 'title' : /^(body|obj|subTitle|tbl|chart|dgm|media|clipArt|pic)$/.test(t) ? 'body' : t;
    const findPh = (list, ph, byIdx) => (byIdx && ph.idx != null && list.find(x => x.ph.idx === ph.idx)) || list.find(x => x.ph.type === ph.type) || list.find(x => kindOf(x.ph.type) === kindOf(ph.type));
    const txStyle = (ph) => { const ts = M && path(M.root, 'txStyles'); if (!ts) return null; return !ph ? kid(ts, 'otherStyle') : kindOf(ph.type) === 'title' ? kid(ts, 'titleStyle') : kindOf(ph.type) === 'body' ? kid(ts, 'bodyStyle') : kid(ts, 'otherStyle'); };
    let count = 0;
    function walk(tree, layer, X, T) {
      for (const el of kids(tree)) {
        if (++count > CAP.items) { note('items'); return; }
        const n = el.localName;
        if (n === 'grpSp') {
          const xf = path(el, 'grpSpPr', 'xfrm'), off = kid(xf, 'off'), ext = kid(xf, 'ext'), co = kid(xf, 'chOff'), ce = kid(xf, 'chExt');
          if (num(xf, 'rot', 0)) note('grouprot');
          const sx = ce && num(ce, 'cx', 0) ? num(ext, 'cx', 0) / num(ce, 'cx', 1) : 1, sy = ce && num(ce, 'cy', 0) ? num(ext, 'cy', 0) / num(ce, 'cy', 1) : 1;
          const T2 = { sx: T.sx * sx, sy: T.sy * sy, dx: T.dx + T.sx * (num(off, 'x', 0) - num(co, 'x', 0) * sx), dy: T.dy + T.sy * (num(off, 'y', 0) - num(co, 'y', 0) * sy), grpFill: fillOf(path(el, 'grpSpPr'), ctx, note) || T.grpFill };
          walk(el, layer, X, T2); continue;
        }
        if (n === 'AlternateContent') { const ch = kid(el, 'Choice') || kid(el, 'Fallback'); const fb = kid(el, 'Fallback'); walk(fb || ch, layer, X, T); continue; }
        if (!/^(sp|pic|cxnSp|graphicFrame)$/.test(n)) continue;
        const ph = phOf(el);
        if (ph && layer !== 'slide') continue;   // a layout's or master's placeholders are not drawn on the slide (only the slide's own, which take from them)
        const inh = ph ? [findPh(LPH, ph, true), findPh(MPH, ph, false)].filter(Boolean).map(x => x.sp) : [];
        const it = shapeOf(el, n, ph, inh, layer, X, T); if (it) items.push(it);
      }
    }
    function xfrmOf(el, n) { return n === 'graphicFrame' ? kid(el, 'xfrm') : path(el, n === 'pic' ? 'spPr' : 'spPr', 'xfrm'); }
    function shapeOf(el, n, ph, inh, layer, X, T) {
      const own = n === 'graphicFrame' ? el : kid(el, 'spPr'), chain = [el].concat(inh);
      let xf = xfrmOf(el, n); for (const s of inh) { if (xf && kid(xf, 'off')) break; xf = xfrmOf(s, 'sp'); }
      if (!xf || !kid(xf, 'off') || !kid(xf, 'ext')) return null;
      const off = kid(xf, 'off'), ext = kid(xf, 'ext');
      const x = (T.dx + T.sx * num(off, 'x', 0)) / EMU, y = (T.dy + T.sy * num(off, 'y', 0)) / EMU, w = T.sx * num(ext, 'cx', 0) / EMU, h = T.sy * num(ext, 'cy', 0) / EMU;
      const rot = num(xf, 'rot', 0) / 60000, flipH = att(xf, 'flipH') === '1', flipV = att(xf, 'flipV') === '1';
      const nm = att(path(el, n === 'sp' ? 'nvSpPr' : n === 'pic' ? 'nvPicPr' : n === 'cxnSp' ? 'nvCxnSpPr' : 'nvGraphicFramePr', 'cNvPr'), 'name') || '';
      const base = { layer, part: X, x, y, w, h, rot, flipH, flipV, ph, srcName: nm };
      if (n === 'graphicFrame') {
        const uri = att(path(el, 'graphic', 'graphicData'), 'uri') || '';
        return Object.assign(base, { kind: 'graphic', what: /chart/.test(uri) ? 'chart' : /table/.test(uri) ? 'table' : /diagram/.test(uri) ? 'SmartArt graphic' : /ole/.test(uri) ? 'embedded object' : 'graphic' });
      }
      // the shape's style (fill, line and font references to the theme)
      const style = kid(el, 'style'), styleColor = r => { const c = kid(style, r); return c && num(c, 'idx', 0) > 0 ? colorIn(c, ctx) : null; };
      let fill = null; for (const s of chain) { fill = fillOf(s === el ? own : kid(s, 'spPr'), Object.assign({}, ctx, { grpFill: T.grpFill }), note); if (fill) break; }
      if (!fill && n !== 'pic') { const c = styleColor('fillRef'); fill = c || 'none'; }
      let ln = null; for (const s of chain) { const l = path(s === el ? own : kid(s, 'spPr'), 'ln'); if (l && (kid(l, 'noFill') || kid(l, 'solidFill') || kid(l, 'gradFill'))) { ln = l; break; } }
      let line = null;
      if (ln && !kid(ln, 'noFill')) { const c = colorIn(kid(ln, 'solidFill'), ctx) || (kid(ln, 'gradFill') ? colorIn(kids(path(kid(ln, 'gradFill'), 'gsLst'), 'gs')[0], ctx) : null); if (c) line = { hex: c.hex, a: c.a, w: num(ln, 'w', 9525) / EMU, dash: !!kid(ln, 'prstDash') && !/^solid$/.test(att(kid(ln, 'prstDash'), 'val') || '') }; }
      else if (!ln) { const c = styleColor('lnRef'); if (c) { const i = num(kid(style, 'lnRef'), 'idx', 1); line = { hex: c.hex, a: c.a, w: ((theme.lnW || [])[i - 1] || 9525) / EMU, dash: false }; } }
      let geo = null; for (const s of chain) { const g = path(s === el ? own : kid(s, 'spPr'), 'prstGeom'); if (g) { geo = g; break; } if (path(s === el ? own : kid(s, 'spPr'), 'custGeom')) { geo = 'cust'; break; } }
      const prst = geo === 'cust' ? 'cust' : geo ? att(geo, 'prst') || 'rect' : 'rect';
      let adj = null; const adjs = {}; if (geo && geo !== 'cust') for (const g of kids(path(geo, 'avLst'), 'gd')) { const m = /val\s+(-?\d+)/.exec(att(g, 'fmla') || ''); if (m) { adjs[att(g, 'name')] = +m[1]; if (adj == null) adj = +m[1]; } }
      Object.assign(base, { fill, line, prst, adj, adjs });
      if (n === 'cxnSp' || /^(line|straightConnector1|bentConnector\d|curvedConnector\d)$/.test(prst)) return Object.assign(base, { kind: 'line' });
      if (n === 'pic' || fill && fill.blip) {
        const bf = n === 'pic' ? kid(el, 'blipFill') : fill.blip, blip = kid(bf, 'blip');
        let svg = ''; for (const e of kids(path(blip, 'extLst'), 'ext')) { const s = kid(e, 'svgBlip'); if (s) svg = rid(s); }
        const sr = kid(bf, 'srcRect'), crop = sr ? { l: num(sr, 'l', 0) / 1e5, t: num(sr, 't', 0) / 1e5, r: num(sr, 'r', 0) / 1e5, b: num(sr, 'b', 0) / 1e5 } : null;
        const linked = rid(blip, 'link');
        return Object.assign(base, { kind: 'pic', emb: rid(blip), svg, crop, linked: !!linked && !rid(blip) });
      }
      // text: the paragraphs with each run's look, through the shape's own list style, the layout's and master's placeholder, the master's text styles
      const tb = kid(el, 'txBody'), tbs = [tb].concat(inh.map(s => kid(s, 'txBody'))).filter(Boolean);
      const lst = tbs.map(t => kid(t, 'lstStyle')).concat([txStyle(ph), P.defText]).filter(Boolean);
      let text = textOf(tb, lst, ctx, theme), prompt = false;
      if (ph && (!text || !text.str.trim())) { for (const s of inh) { const t2 = textOf(kid(s, 'txBody'), lst, ctx, theme); if (t2 && t2.str.trim()) { text = t2; prompt = true; break; } } }
      const bp = tbs.map(t => kid(t, 'bodyPr')), bv = (k, d) => { for (const b of bp) { const v = att(b, k); if (v != null && v !== '') return v; } return d; };
      const autofit = bp.map(b => b && kid(b, 'normAutofit')).find(Boolean), scale = autofit ? num(autofit, 'fontScale', 1e5) / 1e5 : 1;
      if (text && scale !== 1) for (const p of text.paras) for (const r of p.runs) r.sz *= scale;
      const body = { l: +bv('lIns', 91440) / EMU, t: +bv('tIns', 45720) / EMU, r: +bv('rIns', 91440) / EMU, b: +bv('bIns', 45720) / EMU, anchor: bv('anchor', 't'), wrap: bv('wrap', 'square'), vert: bv('vert', 'horz') };
      if (body.vert !== 'horz') note('vertical');
      const isPicPh = ph && ph.type === 'pic';
      if (isPicPh) return Object.assign(base, { kind: 'frame', label: text && text.str.trim() ? text.str.trim() : 'Picture', prompt: true });
      if (ph && /^(dt|sldNum|ftr|hdr)$/.test(ph.type) && !(text && text.str.trim())) return null;
      const has = text && text.str.trim();
      if (!has && fill === 'none' && !line) return null;   // an empty, invisible shape
      return Object.assign(base, { kind: has ? 'text' : prst === 'ellipse' ? 'ellipse' : 'rect', text: has ? text : null, prompt, body });
    }
    const T0 = { sx: 1, sy: 1, dx: 0, dy: 0 };
    for (const [layer, X] of layers) walk(path(X.root, 'cSld', 'spTree'), layer, X, T0);   // back to front: the master's shapes, the layout's, the slide's
    const layoutName = L ? att(path(L.root, 'cSld'), 'name') || '' : '';
    return { W, H, bg, items, theme, notes, layoutName };
  }

  // a text body -> {paras: [{runs: [{text, sz, b, i, u, color, face, pitch, panose, base}], algn, spc, bullet}], str, size, ...} or null
  function textOf(tb, lst, ctx, theme) {
    if (!tb) return null;
    const lvlP = (lv) => lst.map(s => kid(s, 'lvl' + (lv + 1) + 'pPr')).filter(Boolean);
    const paras = [];
    for (const p of kids(tb, 'p')) {
      const pPr = kid(p, 'pPr'), lv = clamp(num(pPr, 'lvl', 0), 0, 8), L = [pPr].concat(lvlP(lv)).filter(Boolean);
      const pv = k => { for (const e of L) { const v = att(e, k); if (v != null) return v; } return null; };
      const pk = k => { for (const e of L) { const v = kid(e, k); if (v) return v; } return null; };
      let bullet = '';
      for (const e of L) { if (kid(e, 'buNone')) break; const c = kid(e, 'buChar'); if (c) { bullet = att(c, 'char') || '•'; break; } if (kid(e, 'buAutoNum')) { bullet = '1.'; break; } }
      const ls = pk('lnSpc'), spc = ls && kid(ls, 'spcPct') ? num(kid(ls, 'spcPct'), 'val', 1e5) / 1e5 : 1;
      const defs = L.map(e => kid(e, 'defRPr')).filter(Boolean);
      const runs = [];
      const look = rPr => {
        const R = [rPr].concat(defs).filter(Boolean), rv = k => { for (const e of R) { const v = att(e, k); if (v != null) return v; } return null; };
        let color = null; for (const e of R) { const f = kid(e, 'solidFill'); if (f) { color = colorIn(f, ctx); break; } if (kid(e, 'noFill')) { color = { hex: 'none', a: 0 }; break; } }
        let face = null, pitch = null, panose = null; for (const e of R) { const l = kid(e, 'latin'); if (l && att(l, 'typeface')) { face = att(l, 'typeface'); pitch = att(l, 'pitchFamily'); panose = att(l, 'panose'); break; } }
        if (!face || face === '+mn-lt') face = theme.minor; else if (face === '+mj-lt') face = theme.major;
        return { sz: +(rv('sz') || 1800) / 100, b: rv('b') === '1' || rv('b') === 'true', i: rv('i') === '1' || rv('i') === 'true', u: !!rv('u') && rv('u') !== 'none', base: +(rv('baseline') || 0), color: color || { hex: theme.colors[ctx.map.tx1 || 'dk1'] || '#000000', a: 1 }, face, pitch, panose };
      };
      for (const r of kids(p)) {
        if (r.localName === 'r' || r.localName === 'fld') { const t = kid(r, 't'); runs.push(Object.assign(look(kid(r, 'rPr')), { text: t ? t.textContent : '' })); }
        else if (r.localName === 'br') runs.push(Object.assign(look(kid(r, 'rPr')), { text: '\n' }));
      }
      const end = look(kid(p, 'endParaRPr'));
      paras.push({ runs, algn: pv('algn') || 'l', spc, bullet, end });
    }
    const str = paras.map(p => p.runs.map(r => r.text).join('')).join('\n').slice(0, CAP.text);
    return { paras, str };
  }

  /* ============================== fonts: the nearest of the editor's own ============================== */
  // FONTS (figure-editor.html) holds the choices; a typeface is matched by name, else by its class (the file's pitch family or PANOSE number)
  function nearFont(face, pitch, panose) {
    const f = String(face || '').toLowerCase(), pick = v => (typeof FONTS !== 'undefined' && FONTS.some(x => x[0] === v)) ? v : FONT;
    if (/helvetica/.test(f)) return FONT;
    if (/^arial|arimo|liberation sans|nimbus sans/.test(f)) return pick('Arial, sans-serif');
    if (/calibri|carlito/.test(f)) return pick('Calibri, Carlito, sans-serif');
    if (/segoe/.test(f)) return pick('Segoe UI, sans-serif');
    if (/verdana|tahoma|dejavu sans/.test(f)) return pick('Verdana, sans-serif');
    if (/times|tinos|liberation serif|nimbus roman/.test(f)) return pick('Times New Roman, serif');
    if (/courier|consolas|mono|menlo|monaco|lucida console/.test(f)) return pick('Courier New, Courier, monospace');
    if (/georgia|cambria|garamond|palatino|book antiqua|baskerville|caslon|minion|charter|didot|bodoni|serif/.test(f)) return pick('Georgia, serif');
    const fam = +pitch >> 4, pn = String(panose || ''), serifStyle = pn.length >= 4 ? parseInt(pn.slice(2, 4), 16) : 0;
    if (fam === 1 || serifStyle >= 2 && serifStyle <= 10) return pick('Georgia, serif');
    if (fam === 3 || pn.length >= 8 && parseInt(pn.slice(6, 8), 16) === 9) return pick('Courier New, Courier, monospace');
    return FONT;
  }
  const fontLabel = v => { const e = typeof FONTS !== 'undefined' && FONTS.find(x => x[0] === v); return e ? e[1] : v; };

  /* ============================== a text frame's look and its text in the editor's marks ============================== */
  const escSrc = t => String(t).replace(/[\\*_~^{}]/g, '\\$&');
  function frameLook(T) {
    const runs = T.paras.flatMap(p => p.runs).filter(r => r.text.trim() && r.text !== '\n'), first = runs[0] || (T.paras[0] && T.paras[0].end) || { sz: 18, b: false, i: false, color: { hex: '#000000' }, face: 'Arial' };
    const sizes = runs.map(r => r.sz), size = sizes.length ? Math.max(...sizes.slice(0, 3)) : first.sz;
    const allB = runs.length && runs.every(r => r.b), allI = runs.length && runs.every(r => r.i);
    let chars = 0; for (const r of runs) chars += r.text.length;
    return { size, bold: !!allB, italic: !!allI, color: first.color && first.color.hex && first.color.hex !== 'none' ? first.color.hex : '#000000', face: first.face, font: nearFont(first.face, first.pitch, first.panose), algn: (T.paras[0] || {}).algn || 'l', spc: (T.paras[0] || {}).spc || 1, chars, mixed: new Set(sizes.map(Math.round)).size > 1 };
  }
  function markup(T, look) {
    const lines = [];
    for (const p of T.paras) {
      let s = '', R = [];
      for (const r of p.runs) { const k = [r.b && !look.bold, r.i && !look.italic, r.base > 0, r.base < 0].map(Number).join(''); const L = R[R.length - 1]; if (L && L.k === k && r.text !== '\n') L.text += r.text; else R.push({ k, text: r.text, r }); }
      for (const x of R) {
        if (x.text === '\n') { s += '\n'; continue; }
        const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(x.text); let core = escSrc(m[2]);
        if (core) { if (x.k[2] === '1') core = '^{' + core + '}'; else if (x.k[3] === '1') core = '_{' + core + '}'; if (x.k[1] === '1') core = '*' + core + '*'; if (x.k[0] === '1') core = '**' + core + '**'; }
        s += m[1] + core + m[3];
      }
      if (p.bullet && s.trim()) s = (p.bullet.length === 1 ? p.bullet : '•') + ' ' + s;
      lines.push(s);
    }
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.join('\n').replace(/[ \t]{2,}/g, ' ').slice(0, CAP.text);
  }

  /* ============================== the plan: roles, columns and sections (pure: page px in, a plan out) ============================== */
  const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  function linesOf(it, look, str) {
    const bw = Math.max(look.size, it.w - it.body.l - it.body.r);
    try { if (typeof wrapRuns === 'function') return Math.max(1, wrapRuns(str, bw, look.size, look.bold ? 700 : 400, look.font).length); } catch (e) { /* none */ }
    return Math.max(1, Math.ceil(str.length * look.size * .5 / bw));
  }
  // -> {fit, why, cols: [{L, R}], sections: [{col, header, items, T, B, text}], head, foot, deco, free, title, body, headTop, notes}
  function plan(Mdl) {
    const { W, H } = Mdl;
    for (const it of Mdl.items) if (it.kind === 'text') { it.look = frameLook(it.text); it.str = markup(it.text, it.look); it.lines = linesOf(it, it.look, it.str); }
    // left out: what lies mostly off the page (PowerPoint's pasteboard), and notes on top of the template: a text box of the slide itself (no
    // placeholder) with a fill of its own that covers the template's placeholders ("Use this page as a tool box…", "Delete this note")
    const area = it => Math.max(1, it.w * it.h), ov = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const phs = Mdl.items.filter(it => it.ph);
    for (const it of Mdl.items) {
      const on = ov(it, { x: 0, y: 0, w: W, h: H });
      if (it.w * it.h > 0 && on < .5 * area(it)) it.skip = 'off';
      else if (it.layer === 'slide' && !it.ph && it.kind === 'text' && it.fill && it.fill.hex && phs.reduce((a, q) => a + ov(it, q), 0) >= .25 * area(it)) it.skip = 'note';
    }
    const items = Mdl.items.filter(it => !it.skip);
    items.forEach((it, i) => { it.i = i; });
    const texts = items.filter(it => it.kind === 'text' && it.str.trim());
    const long = texts.filter(t => t.look.chars >= 15);
    const body = median((long.length ? long : texts).map(t => t.look.size)) || 24;
    // the title: a title placeholder with text, else the largest text in the top third
    let title = texts.find(t => t.ph && /^(title|ctrTitle)$/.test(t.ph.type));
    if (!title) { const top = texts.filter(t => t.y + t.h / 2 < H * .33 && t.look.size >= body * 1.25).sort((a, b) => b.look.size - a.look.size || b.w - a.w); title = top[0] || null; }
    // section headers: short texts larger than the body text (or bold on a fill of their own) below the title, of one look shared by two or more
    const cand = texts.filter(t => t !== title && (!title || t.y >= title.y + title.h * .5) && t.lines <= 2 && t.str.length <= 80 && t.w >= W * .08 && (t.look.size >= body * 1.15 || t.look.bold && t.fill && t.fill !== 'none'));
    const keyOf = t => [Math.round(t.look.size), t.look.color, t.look.font, t.look.bold ? 'b' : '', t.fill && t.fill.hex ? t.fill.hex : ''].join('|');
    const groups = new Map(); for (const t of cand) { const k = keyOf(t); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
    let headers = [...groups.values()].filter(g => g.length >= 2).sort((a, b) => b.length - a.length || b[0].look.size - a[0].look.size)[0] || [];
    // and the headers of a smaller size in the same font (a template's own "Contact" header, set a size down), one line each
    if (headers.length >= 2) { const h0 = headers[0].look; for (const t of cand) if (!headers.includes(t) && t.look.font === h0.font && t.lines === 1 && t.look.size >= body * 1.15 && (!!t.line === !!headers[0].line || t.look.color === h0.color)) headers.push(t); }
    const P = { W, H, body, title, headers, cols: [], sections: [], head: [], foot: [], deco: [], free: [], span: [], fit: false, why: '' };
    // what covers much of the page and holds no text is the background (a band or a panel): kept at the back, locked
    for (const it of items) if ((it.kind === 'rect' || it.kind === 'ellipse') && it.w * it.h > W * H * .2 || it.kind === 'pic' && it.back) P.deco.push(it);
    const decoS = new Set(P.deco);
    if (headers.length < 2) { P.why = headers.length ? 'only one section header was found' : 'no section headers were found (short texts of one look, larger than the body text, below the title)'; return finishPlain(P, items, decoS); }
    // the columns: the headers' left edges, near enough together
    const tol = W * .02, cols = [];
    for (const h of [...headers].sort((a, b) => a.x - b.x)) { const c = cols.find(c => Math.abs(c.x0 - h.x) <= tol); if (c) { c.L = Math.min(c.L, h.x); c.R = Math.max(c.R, h.x + h.w); c.n++; } else cols.push({ x0: h.x, L: h.x, R: h.x + h.w, n: 1 }); }
    cols.sort((a, b) => a.L - b.L);
    for (let i = 0; i + 1 < cols.length; i++) if (cols[i].R > cols[i + 1].L + W * .01) { P.why = 'the section headers overlap from one column into the next'; return finishPlain(P, items, decoS); }
    if (cols.length > 8) { P.why = 'more than 8 columns'; return finishPlain(P, items, decoS); }
    P.cols = cols.map(c => ({ L: c.L, R: c.R }));
    const headTop = Math.min(...headers.map(h => h.y)), lastHead = Math.max(...headers.map(h => h.y)), hs = new Set(headers);
    P.headTop = headTop;
    const colOf = it => { for (let c = 0; c < P.cols.length; c++) { const C = P.cols[c], ov = Math.min(C.R, it.x + it.w) - Math.max(C.L, it.x); if (it.w <= (C.R - C.L) * 1.12 && ov >= .8 * Math.max(1, it.w)) return c; } return -1; };
    const inCol = P.cols.map(() => []);
    for (const it of items) {
      if (hs.has(it) || decoS.has(it)) continue;
      if (it === title || it.y + it.h <= headTop + 2) { P.head.push(it); continue; }
      const c = colOf(it);
      if (c >= 0) { inCol[c].push(it); continue; }
      if (it.y >= lastHead) { P.foot.push(it); continue; }
      if (it.kind === 'line' || (it.kind === 'rect' && !it.text)) { P.free.push(it); continue; }   // a rule or a frame across the columns: decoration, stays where it is
      P.span.push(it);
    }
    for (const h of headers) inCol[colOf(h) >= 0 ? colOf(h) : P.cols.findIndex(C => Math.abs(C.L - h.x) <= tol)].push(h);
    // each column: its headers and what lies below each, top to bottom; what lies above the first header is a section without a header
    inCol.forEach((L, c) => {
      L.sort((a, b) => a.y - b.y || a.x - b.x); let cur = null;
      for (const it of L) {
        if (hs.has(it)) { cur = { col: c, header: it, items: [] }; P.sections.push(cur); continue; }
        if (!cur) { cur = { col: c, header: null, items: [] }; P.sections.push(cur); }
        cur.items.push(it);
      }
    });
    for (const s of P.sections) {
      const C = P.cols[s.col], all = (s.header ? [s.header] : []).concat(s.items);
      s.T = Math.min(...all.map(i => i.y)); s.B = Math.max(...all.map(i => i.y + i.h)); s.L = C.L; s.R = C.R;
      // the text right below the header, as wide as the column: the section's own text
      const f = s.items[0];
      if (f && f.kind === 'text' && f.w >= (C.R - C.L) * .7 && (!s.header || f.y - (s.header.y + s.header.h) < H * .06) && f.look.size < (s.header ? s.header.look.size : 1e9)) s.text = f;
    }
    // a section's box ends above the next header of its column
    for (const s of P.sections) { const nx = P.sections.filter(q => q.col === s.col && q.T > s.T).sort((a, b) => a.T - b.T)[0]; if (nx && s.B > nx.T - 1) s.B = nx.T - 1; }
    if (P.span.length) { P.why = P.span.length + ' part' + (P.span.length > 1 ? 's lie' : ' lies') + ' across two columns'; P.fit = false; return P; }
    P.fit = true; return P;
  }
  function finishPlain(P, items, decoS) { for (const it of items) if (!decoS.has(it) && it !== P.title) P.free.push(it); return P; }

  /* ============================== the figure ============================== */
  const fmtMm = v => String(Math.round(v));
  // the poster preset whose sheet the template's page is (within 1 mm), or null
  function presetOf(mmW, mmH) {
    const gi = EXPORT_SIZES.findIndex(g => g[0] === 'Poster'); if (gi < 0) return null;
    const j = EXPORT_SIZES[gi][3].findIndex(e => Math.abs(e[1] - mmW) <= 1 && Math.abs(e[2] - mmH) <= 1);
    return j < 0 ? null : { key: gi + '.' + j, name: EXPORT_SIZES[gi][3][j][0] };
  }
  // P, plan -> {scene, report, pics: [{id, it}]}; opt: {layout: 'smart' | 'manual'}
  function scene(Pk, Mdl, pl, opt) {
    const smart = opt.layout === 'smart' && pl.fit, W = Mdl.W, H = Mdl.H, mmW = Pk.cx / 36000, mmH = Pk.cy / 36000;
    const s = { version: SCENE_VERSION, w: W, h: H, bg: Mdl.bg, objects: [] }, pics = [], rep = [];
    let n = 0; const o = (type, p) => { const x = Object.assign({ id: 'o' + (++n), type, x: 0, y: 0, s: 1, r: 0 }, JSON.parse(JSON.stringify(DEF[type])), p); s.objects.push(x); return x; };
    const pre = presetOf(mmW, mmH);
    if (pre) { const e = exportPreset(pre.key, false, H / W); s.exportSize = pre.key; s.exportMm = e.mm; s.exportDpi = e.dpi; }
    else { s.exportMm = Math.round(mmW * 10) / 10; let dpi = 300; while (dpi > 150 && Math.pow(Math.round(mmW / 25.4 * dpi), 2) * H / W > 2.5e8) dpi /= 2; s.exportDpi = dpi; }
    const fonts = new Map(), noteFont = l => { if (l && l.face) fonts.set(l.face, l.font); };
    const op = c => c && c.a != null && c.a < .99 ? { op: r2(c.a) } : {};
    // the plain elements
    const textEl = (it, nm, X) => {
      const l = it.look, b = it.body, an = l.algn === 'ctr' ? 'middle' : l.algn === 'r' ? 'end' : 'start'; noteFont(l);
      const bw = Math.max(l.size, it.w - b.l - b.r), lh = 1.2 * (l.spc || 1), lines = it.lines || 1, blk = (lines - 1) * l.size * lh + l.size * 1.2;
      const top = b.anchor === 'b' ? it.y + it.h - b.b - blk : b.anchor === 'ctr' ? it.y + (it.h - blk) / 2 : it.y + b.t;
      const x = an === 'start' ? it.x + b.l : an === 'end' ? it.x + it.w - b.r : it.x + it.w / 2;
      const t = o('text', { x: r2(X ? X(x) : x), y: r2(top + l.size * .95), text: it.str, size: r2(l.size), weight: l.bold ? '700' : '400', italic: l.italic, color: l.color, anchor: an, font: l.font, boxW: r2(X ? bw * X.f : bw), name: nm });
      if (Math.abs(lh - 1.25) > .02) t.lh = r2(lh);
      if (it.rot) t.r = r1(it.rot);
      return t;
    };
    const lineEl = (it, nm) => { const c = it.line || { hex: '#000000', w: 1 }; const [x1, x2] = it.flipH ? [it.x + it.w, it.x] : [it.x, it.x + it.w], [y1, y2] = it.flipV ? [it.y + it.h, it.y] : [it.y, it.y + it.h];
      return o('arrow', Object.assign({ x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), color: c.hex, width: r2(Math.max(.5, c.w)), head: 'none', tail: 'none', style: c.dash ? 'dashed' : 'solid', name: nm }, op(c))); };
    const shapeEl = (it, nm, lock) => {
      const f = it.fill && it.fill.hex ? it.fill : null, l = it.line;
      const p = { x: r2(it.x + it.w / 2), y: r2(it.y + it.h / 2), w: r2(it.w), h: r2(it.h), fill: f ? f.hex : 'none', stroke: l ? l.hex : 'none', sw: l ? r2(l.w) : 0, name: nm };
      if (f && f.a < .99) p.op = r2(f.a);
      if (it.rot) p.r = r1(it.rot);
      if (lock) p.locked = true;
      if (it.kind === 'ellipse') return o('shape', Object.assign({ kind: 'ellipse', dash: !!(l && l.dash) }, p));
      const rx = /^round/.test(it.prst || '') ? Math.min(it.w, it.h) * (it.adj != null ? it.adj : 16667) / 1e5 : 0;
      return o('box', Object.assign({ rx: r2(rx), dash: !!(l && l.dash), text: '', grow: false }, p));
    };
    const frameEl = (it, nm, X) => {
      const w = X ? it.w * X.f : it.w, h = X ? it.h * X.f : it.h, x = X ? X(it.x) + w / 2 : it.x + it.w / 2;
      const label = it.kind === 'graphic' ? 'A ' + it.what + ' of the template: put your own here' : it.label || 'Picture';
      return o('box', { x: r2(x), y: r2(it.y + h / 2), w: r2(w), h: r2(h), rx: 0, fill: 'none', stroke: '#9ca3af', sw: 3, dash: true, text: label, size: r2(Math.max(18, Math.min(pl.body, h / 4))), color: '#6b7280', anchor: 'middle', valign: 'middle', grow: false, name: nm });
    };
    const picEl = (it, nm, X, lock) => {
      const w = X ? it.w * X.f : it.w, h = X ? it.h * X.f : it.h, x = X ? X(it.x) + w / 2 : it.x + it.w / 2;
      const p = { x: r2(x), y: r2(it.y + h / 2), w: r2(w), h: r2(h), src: '', fit: 'stretch', name: nm };
      if (it.crop) { const c = it.crop; p.fit = 'crop'; p.fx = r2(clamp(c.l + (1 - c.l - c.r) / 2, 0, 1)); p.fy = r2(clamp(c.t + (1 - c.t - c.b) / 2, 0, 1)); }
      if (it.rot) p.r = r1(it.rot);
      if (it.flipH) p.flip = true;
      if (lock) p.locked = true;
      const e = o('image', p); pics.push({ id: e.id, it }); return e;
    };
    // a line callout without a border (callout1-3, accentCallout1-3: a header underlined by its callout line): its line alone, from the shape's own points
    const callout = it => /^(accent)?[cC]allout[123]$/.test(it.prst || '') && it.line;
    const calloutEl = (it, nm) => { const a = it.adjs || {}, P = k => a[k] != null ? a[k] / 1e5 : null; const y1 = P('adj1'), x1 = P('adj2'), y2 = P('adj3'), x2 = P('adj4'); if ([x1, y1, x2, y2].some(v => v == null)) return null;
      return lineEl({ x: it.x + it.w * Math.min(x1, x2), y: it.y + it.h * Math.min(y1, y2), w: it.w * Math.abs(x2 - x1), h: it.h * Math.abs(y2 - y1), flipH: x2 < x1, flipV: y2 < y1, line: it.line }, nm); };
    const textWithBox = (it, nm, X, lock) => { const out = []; if (callout(it)) { if (it.fill && it.fill.hex) out.push(shapeEl(Object.assign({}, it, { line: null }), nm + ' (its box)', lock)); const l = calloutEl(it, nm + ' (its line)'); if (l) out.push(l); } else out.push(shapeEl(it, nm + ' (its box)', lock)); out.push(textEl(it, nm, X)); return out; };
    const plainEl = (it, nm, X, lock) => it.kind === 'text' ? (it.fill && it.fill.hex || it.line ? textWithBox(it, nm, X, lock) : textEl(it, nm, X))
      : it.kind === 'line' ? lineEl(it, nm) : it.kind === 'pic' ? picEl(it, nm, X, lock) : it.kind === 'frame' || it.kind === 'graphic' ? frameEl(it, nm, X) : shapeEl(it, nm, lock);
    // names: plain words of the role, never the template's own shape names (often in another language)
    const nameOf = (it, where) => it === pl.title ? 'title' : it.kind === 'pic' ? (where === 'head' || where === 'foot' ? 'logo' : it.back ? 'background picture' : 'picture') : it.kind === 'frame' ? 'picture frame' : it.kind === 'graphic' ? it.what + ' frame' : it.kind === 'line' ? 'line' : it.kind === 'text' ? (where === 'head' ? 'head text' : where === 'foot' ? 'footer text' : 'text') : where === 'deco' ? 'background' : where === 'head' ? 'head band' : where === 'foot' ? 'footer band' : 'shape';
    let logos = 0, frames = 0, charts = new Map(), headTexts = 0, kept = 0;
    const count = (it, where) => { if (it.kind === 'pic' && (where === 'head' || where === 'foot')) logos++; if (it.kind === 'frame') frames++; if (it.kind === 'graphic') charts.set(it.what, (charts.get(it.what) || 0) + 1); };
    // names for the head's texts in order: title, authors, affiliations, then plain
    const headNames = new Map(); { const ht = pl.head.filter(it => it.kind === 'text' && it !== pl.title).sort((a, b) => a.y - b.y); ht.forEach((it, i) => headNames.set(it, i === 0 ? 'authors' : i === 1 ? 'affiliations' : 'head text')); headTexts = ht.length; }
    const all = Mdl.items.filter(it => !it.skip), decoS = new Set(pl.deco), headS = new Set(pl.head), footS = new Set(pl.foot);
    const whereOf = it => decoS.has(it) ? 'deco' : headS.has(it) ? 'head' : footS.has(it) ? 'foot' : 'free';
    if (!smart) {
      for (const it of all) { const w = whereOf(it); count(it, w); plainEl(it, headNames.get(it) || (it === pl.title ? 'title' : pl.headers.includes(it) ? 'header: ' + String(it.str).slice(0, 40) : nameOf(it, w)), null, w === 'deco'); kept++; }
      s.poster = { v: 1, cols: clamp(pl.cols.length || 2, 1, 8), style: 'boxes', gapMm: 15, marginMm: 20, sections: [], made: today() };
      if (pl.cols.length) Object.assign(s.poster, geoMm(pl, W, s.exportMm));
    } else {
      s.poster = Object.assign({ v: 1, cols: pl.cols.length, style: 'boxes' }, geoMm(pl, W, s.exportMm), { sections: [], made: today(), smart: { on: true, plan: 'classic', flow: 'balanced', fill: 'spread' } });
      { const ws = pl.cols.map(C => C.R - C.L), M = s.poster.smart; if (ws.length > 1 && Math.max(...ws) / Math.min(...ws) > 1.03) M.colW = ws.map(w => r1(w * s.exportMm / W));   // (fuposter) the template's own column widths (mm: their shares of the width)
        const hd = pl.headers[0], bt = (pl.sections.find(x => x.text) || {}).text;
        if (hd && hd.look && typeof FONTS !== 'undefined' && FONTS.some(f => f[0] === hd.look.font) && (!bt || bt.look.font !== hd.look.font)) M.headFont = hd.look.font;   // its header font, when the text below has another
        if (hd && hd.line && !(hd.fill && hd.fill.hex) && hd.line.w > 0) { M.headLine = r2(clamp(hd.line.w, .5, 60)); if (/^#[0-9a-f]{6}$/i.test(hd.line.hex || '')) M.headLineC = hd.line.hex; } }   // the line under (or around) its headers, as a line under the header
      const G = pstGeo(s), secS = new Set(pl.sections.flatMap(x => x.items).concat(pl.headers));
      // back to front as the template draws them: the background and the head and foot as they are, then the sections in their columns
      for (const it of all) { if (secS.has(it)) continue; const w = whereOf(it); count(it, w); plainEl(it, headNames.get(it) || nameOf(it, w), null, w === 'deco'); }
      const ids = new Set(), colFirst = new Set(), shift = new Map();
      pl.sections.forEach(x => { if (!pl.sections.some(q => q.col === x.col && q.T < x.T)) colFirst.add(x); });
      // the color of what lies under a header: a panel of the template, seen through its own transparency over the page
      const blend = (c, a, b) => { const p = hexRgb(c), q = hexRgb(b) || [255, 255, 255]; return p ? rgbHex(...p.map((v, i) => v * a + q[i] * (1 - a))) : c; };
      for (const x of [...pl.sections].sort((a, b) => a.col - b.col || a.T - b.T)) {
        const C = pl.cols[x.col], cw = G.cwOf(x.col), f = cw / Math.max(1, C.R - C.L), L0 = G.colL(x.col), X = v => L0 + (v - C.L) * f; X.f = f;
        const hd = x.header, tx = x.text, hl = hd ? hd.look : null, bl = tx ? tx.look : null;
        if (hl) noteFont(hl); if (bl) noteFont(bl);
        // the header strip's color: the header's own fill, else what lies under it (a panel of the template), else the page
        const under = hd ? [...pl.deco, ...all.filter(q => q.kind === 'rect')].filter(q => q.fill && q.fill.hex && q.x <= hd.x + 1 && q.x + q.w >= hd.x + hd.w - 1 && q.y <= hd.y + 1 && q.y + q.h >= hd.y + hd.h - 1).pop() : null;
        const tFill = hd && hd.fill && hd.fill.hex ? blend(hd.fill.hex, hd.fill.a == null ? 1 : hd.fill.a, Mdl.bg) : under ? blend(under.fill.hex, under.fill.a == null ? 1 : under.fill.a, Mdl.bg) : Mdl.bg;
        const role = hd ? pstRole(hd.text.str) : x.items.some(i => i.kind === 'pic' || i.kind === 'frame' || i.kind === 'graphic') ? 'results' : 'other';
        let id = role; for (let i = 2; ids.has(id); i++) id = role + '-' + i; ids.add(id);
        const pad = clamp(Math.round(tx ? Math.min(tx.x - C.L + 10, (hd ? tx.y - (hd.y + hd.h) : 10)) : 12), 10, 40);
        // the items, widened or narrowed with their column (pictures and frames keep their shape): stacked again in the template's order with the
        // template's gaps, rows side by side kept as rows, so none comes to overlap the next and the layout reads them in the template's order
        const dy = shift.get(x.col) || 0, rows = [];
        for (const it of [...x.items].sort((a, b) => a.y - b.y || a.x - b.x)) { const R = rows[rows.length - 1]; if (R && it.y < R.bot - .5) { R.its.push(it); R.bot = Math.max(R.bot, it.y + it.h); } else rows.push({ top: it.y, bot: it.y + it.h, its: [it] }); }
        const grows = it => it.kind === 'pic' || it.kind === 'frame' || it.kind === 'graphic';
        let cur = (hd ? hd.y + hd.h : x.T) + dy, was = hd ? hd.y + hd.h : x.T; const place = [];
        for (const R of rows) { const top = cur + Math.max(0, R.top - was); let h = 0; for (const it of R.its) { place.push([it, top + (it.y - R.top)]); h = Math.max(h, it.y - R.top + (grows(it) ? it.h * f : it.h)); } cur = top + h; was = R.bot; }
        const T2 = x.T + dy, B2 = Math.max(cur + Math.max(0, x.B - was), T2 + 20);
        shift.set(x.col, B2 - x.B);
        const box = o('box', { x: r2(L0 + cw / 2), y: r2((T2 + B2) / 2), w: cw, h: r2(B2 - T2), rx: 0, fill: 'none', stroke: 'none', sw: 0,
          title: hd ? hd.text.str.replace(/\s+/g, ' ').trim().slice(0, 300) : '', titleSize: hl ? r2(hl.size) : 22, titleFill: tFill, titleColor: hl ? hl.color : '#ffffff',
          text: tx ? tx.str : '', size: bl ? r2(bl.size) : r2(pl.body), weight: bl && bl.bold ? '700' : '400', color: bl ? bl.color : '#1f2328', font: bl ? bl.font : hl ? hl.font : FONT, anchor: 'start', valign: 'top', pad, grow: true,
          name: hd ? String(hd.text.str).replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60) : 'section' });
        if (bl && Math.abs(1.2 * (bl.spc || 1) - 1.25) > .02) box.lh = r2(1.2 * (bl.spc || 1));
        const sec = { id, role, el: box.id, col: x.col }; if (x.col > 0 && colFirst.has(x)) sec.brk = true;
        s.poster.sections.push(sec);
        for (const [it, y] of place) { if (it === tx) continue; count(it, 'sec'); plainEl(Object.assign({}, it, { y }), nameOf(it, 'sec'), X, false); }
      }
      // the sections in reading order: column by column, top to bottom (the layout reads them so when the poster first opens)
      s.poster.sections.sort((a, b) => a.col - b.col || s.objects.find(q => q.id === a.el).y - s.objects.find(q => q.id === b.el).y);
    }
    s.objects.push(Object.assign(creditObj(W, H), { size: 26, y: H - 30 }));
    // the report: plain sentences, in the order a person checks them
    const z = pre ? pre.name + ', ' : '', mm = fmtMm(mmW) + ' × ' + fmtMm(mmH) + ' mm';
    rep.push({ k: 'page', t: 'Page: ' + z + mm + ', the template’s own size' + (Mdl.bg && Mdl.bg !== '#ffffff' ? ', its background color ' + Mdl.bg : '') + '.' });
    if (Pk.slides.length > 1) rep.push({ k: 'slide', t: 'Slide ' + (opt.slide + 1) + ' of ' + Pk.slides.length + ' was used' + (Mdl.layoutName ? ' (its layout: “' + Mdl.layoutName.slice(0, 60) + '”)' : '') + '.' });
    if (smart) {
      const names = s.poster.sections.map(x => { const b = s.objects.find(q => q.id === x.el); return b.title || 'a section without a header'; });
      rep.push({ k: 'layout', t: 'Smart layout: ' + pl.cols.length + ' column' + (pl.cols.length > 1 ? 's' : '') + ', ' + names.length + ' sections in the template’s order (' + names.slice(0, 12).join(', ') + (names.length > 12 ? ', …' : '') + '). Each box fits its content; the head (title, authors, logos) and what lies below the sections stay where the template has them.' });
      const ws = pl.cols.map(C => (C.R - C.L) * s.exportMm / W), G = pstGeo(s);
      if (ws.length > 1 && Math.max(...ws) / Math.min(...ws) > 1.03) rep.push({ k: 'cols', t: 'The template’s columns are ' + ws.map(fmtMm).join(', ').replace(/, ([^,]*)$/, ' and $1') + ' mm wide. The smart layout keeps those widths (' + ws.map((w, i) => fmtMm(G.cwOf(i) * s.exportMm / W)).join(', ').replace(/, ([^,]*)$/, ' and $1') + ' mm here); the Poster panel can make them even.' });
      const hd = pl.headers[0];
      if (hd) {
        const hf = hd.look.font, bf = (pl.sections.find(x => x.text) || {}).text;
        const parts = [];
        const M = s.poster.smart;
        if (M.headFont) parts.push('in the template’s header font (' + fontLabel(M.headFont) + ')'); else if (bf && bf.look.font !== hf) parts.push('in the font of the text below it (' + fontLabel(bf.look.font) + '), not the template’s ' + hd.look.face);
        if (!hd.look.bold) parts.push('in bold');
        if (M.headLine) parts.push('with the template’s line under them');
        rep.push({ k: 'headers', t: 'Section headers are each box’s header strip' + (parts.length ? ': ' + parts.join(', ') : '') + '.' });
      }
    } else {
      rep.push({ k: 'layout', t: (opt.layout === 'smart' && !pl.fit ? 'Not a smart layout: ' + (pl.why || 'the parts do not sit in columns') + '. ' : 'Manual layout. ') + 'Every part is a plain placed element at the template’s exact place and size' + (pl.headers.length >= 2 ? ' (' + pl.headers.length + ' section headers found)' : '') + '.' });
      if (pl.span && pl.span.length) rep.push({ k: 'span', t: 'Across two columns: ' + pl.span.slice(0, 6).map(it => nameOf(it, 'free') + (it.str ? ' “' + String(it.str).replace(/\s+/g, ' ').slice(0, 30) + '”' : '')).join(', ') + '.' });
    }
    if (fonts.size) rep.push({ k: 'fonts', t: 'Fonts (the nearest of SiliCoDraw’s own): ' + [...fonts].map(([a, b]) => a + ' → ' + fontLabel(b)).join('; ') + '.' });
    const pr = [];
    if (logos) pr.push(logos + ' logo' + (logos > 1 ? 's' : '') + ' or picture' + (logos > 1 ? 's' : '') + ' in the head or foot');
    const secPics = pics.length - logos - pl.deco.filter(d => d.kind === 'pic').length; if (secPics > 0) pr.push(secPics + ' picture' + (secPics > 1 ? 's' : '') + ' in the sections');
    if (frames) pr.push(frames + ' empty picture placeholder' + (frames > 1 ? 's as dashed frames' : ' as a dashed frame') + ' to fill');
    if (pr.length) rep.push({ k: 'pics', t: 'Pictures: ' + pr.join('; ') + '.' });
    const starters = all.filter(it => it.prompt && it.kind === 'text').length;
    if (starters) rep.push({ k: 'starters', t: starters + ' placeholder text' + (starters > 1 ? 's are' : ' is') + ' kept as written in the template (for example “' + String((all.find(it => it.prompt && it.kind === 'text') || {}).str || '').replace(/\s+/g, ' ').slice(0, 50) + '”): replace ' + (starters > 1 ? 'them' : 'it') + ' with your own.' });
    const nCh = [...charts.values()].reduce((s, c) => s + c, 0);   // (polish6) "1 chart (a dashed frame marks its place…)", not "(dashed frames mark their places…)"
    if (charts.size) rep.push({ k: 'charts', t: 'Not brought over: ' + [...charts].map(([w, c]) => c + ' ' + w + (c > 1 ? 's' : '')).join(', ') + (nCh > 1 ? ' (dashed frames mark their places' : ' (a dashed frame marks its place') + ': make your plots and tables in SiliCoDraw and place them there).' });
    const nt = Mdl.notes; const nn = [];
    if (nt.has('gradient')) nn.push('gradient fills take one color of the gradient'); if (nt.has('pattern')) nn.push('pattern fills take their main color'); if (nt.has('vertical')) nn.push('vertical text is drawn across');
    if (nt.has('grouprot')) nn.push('a turned group is drawn unturned'); if (nt.has('items')) nn.push('only the first ' + CAP.items + ' shapes were read');
    if (Mdl.items.some(it => it.prst === 'cust')) nn.push('freeform shapes are drawn as their box');
    if (Mdl.items.some(it => it.kind === 'text' && it.look && it.look.mixed)) nn.push('a text with several sizes takes its largest');
    if (nn.length) rep.push({ k: 'approx', t: 'Drawn approximately: ' + nn.join('; ') + '.' });
    const notesOut = Mdl.items.filter(it => it.skip === 'note'), offOut = Mdl.items.filter(it => it.skip === 'off');
    if (notesOut.length) rep.push({ k: 'notes', t: 'Left out: ' + notesOut.length + ' note' + (notesOut.length > 1 ? 's' : '') + ' on top of the template (' + notesOut.slice(0, 4).map(it => '“' + String(it.str || '').replace(/\s+/g, ' ').slice(0, 40) + '…”').join(', ') + '): read ' + (notesOut.length > 1 ? 'them' : 'it') + ' in PowerPoint if ' + (notesOut.length > 1 ? 'they matter' : 'it matters') + '.' });
    if (offOut.length) rep.push({ k: 'off', t: 'Left out: ' + offOut.length + ' part' + (offOut.length > 1 ? 's' : '') + ' lying off the page (beside the slide in PowerPoint).' });
    for (const d of Pk.rep.dropped) rep.push({ k: 'dropped', t: d });
    for (const d of Pk.rep.notes) rep.push({ k: 'note', t: d });
    void headTexts; void kept;
    return { scene: s, report: rep, pics };
  }
  // the poster field's grid from the template's columns: margin (the narrower outer one), gap (the narrowest between columns), in printed mm
  function geoMm(pl, W, mmW) {
    const k = mmW / W, C = pl.cols; if (!C.length) return { gapMm: 15, marginMm: 20 };
    const mar = Math.max(0, Math.min(C[0].L, W - C[C.length - 1].R)), gaps = C.slice(1).map((c, i) => c.L - C[i].R);
    return { marginMm: clamp(r1(mar * k), 0, 300), gapMm: clamp(r1(gaps.length ? Math.min(...gaps) * k : 15), 0, 200) };
  }
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  /* ============================== the pictures: cleaned and stored when the poster is made ============================== */
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', tif: 'image/tiff', tiff: 'image/tiff', bmp: 'image/bmp' };
  // the bytes of a picture item: its SVG when it has one, else its bitmap -> {bytes, ext} or {why}
  function picBytesOf(Pk, it) {
    if (it.linked) return { why: 'linked' };
    const X = it.part, tryRid = r => { const e = r && X.rels.get(r); if (!e || e.ext || !e.path) return null; const b = Pk.F.get(e.path); return b ? { bytes: b, ext: (/\.([a-z0-9]+)$/i.exec(e.path) || [, ''])[1].toLowerCase(), name: e.path.replace(/^.*\//, '') } : null; };
    const v = tryRid(it.svg) || tryRid(it.emb);
    if (!v) return { why: 'missing' };
    if (/^(emf|wmf)$/.test(v.ext)) return { why: 'emf', ext: v.ext };
    if (v.bytes.length > CAP.pic) return { why: 'large' };
    return v;
  }
  // put each picture beside the figure (desktop: assets/ through the server; website: in the figure when small, else this browser's store) -> notes
  async function store(Pk, built) {
    const S = built.scene, out = [], gone = new Set(), why = { emf: 0, linked: 0, missing: 0, large: 0, bad: 0 };
    for (const [i, p] of built.pics.entries()) {
      if (i >= CAP.pics) { why.large++; gone.add(p.id); continue; }
      const v = picBytesOf(Pk, p.it); if (v.why) { why[v.why]++; gone.add(p.id); continue; }
      let b = v.bytes, type = MIME[v.ext] || (typeof picKind === 'function' ? picKind(b) : '') || '';
      try { if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(type) && typeof imgConvert === 'function') { const r = await imgConvert(new File([b], v.name, { type })); b = new Uint8Array(await r.file.arrayBuffer()); type = r.file.type; } } catch (e) { why.bad++; gone.add(p.id); continue; }
      let b1 = null; try { b1 = await picSafe(b); } catch (e) { b1 = null; }
      if (!b1) { why.bad++; gone.add(p.id); continue; }
      if (b1 !== b) type = picKind(b1) || type;
      const file = new File([b1], (v.name || 'picture').replace(/\.[a-z0-9]+$/i, '') + '.' + (type === 'image/svg+xml' ? 'svg' : type === 'image/jpeg' ? 'jpg' : type.replace('image/', '')), { type });
      let src = '';
      if (typeof FILE_SYNC !== 'undefined' && FILE_SYNC && serverOk) { const nm = assetName('template-' + file.name, 'picture'); try { const r = await fetch('assets/' + nm, { method: 'POST', body: file }); if (r.ok) src = 'assets/' + nm; } catch (e) { /* none */ } }
      if (!src && typeof WEB !== 'undefined' && WEB && file.size > MEDIA_INLINE) { const m = await mediaPut(file.name, file); if (m) src = m; }
      if (!src) src = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(''); fr.readAsDataURL(file); });
      if (!src) { why.bad++; gone.add(p.id); continue; }
      const e = S.objects.find(q => q.id === p.id); if (e) e.src = src;
    }
    if (gone.size) {   // a picture that could not be brought over becomes a dashed frame of its size (a logo's place stays visible)
      S.objects = S.objects.map(q => { if (!gone.has(q.id)) return q; return { id: q.id, type: 'box', x: q.x, y: q.y, s: 1, r: q.r || 0, ...JSON.parse(JSON.stringify(DEF.box)), w: q.w, h: q.h, rx: 0, fill: 'none', stroke: '#9ca3af', sw: 3, dash: true, text: 'Picture', size: Math.max(18, Math.min(40, q.h / 4)), color: '#6b7280', anchor: 'middle', valign: 'middle', grow: false, name: (q.name || 'picture') + ' (not brought over)' }; });
      if (S.poster && Array.isArray(S.poster.sections)) for (const x of S.poster.sections) if (Array.isArray(x.items)) x.items = x.items.filter(it => S.objects.some(q => q.id === it.el));
    }
    if (why.emf) out.push(why.emf + ' picture' + (why.emf > 1 ? 's are' : ' is') + ' in EMF or WMF, which browsers cannot draw: a dashed frame marks ' + (why.emf > 1 ? 'their places' : 'its place') + '. In PowerPoint, right-click it → Save as Picture… as PNG or SVG and put that in.');
    if (why.linked) out.push(why.linked + ' linked picture' + (why.linked > 1 ? 's were' : ' was') + ' not fetched (a dashed frame marks the place).');
    if (why.missing + why.large + why.bad) out.push((why.missing + why.large + why.bad) + ' picture' + (why.missing + why.large + why.bad > 1 ? 's' : '') + ' could not be read or were too large (a dashed frame marks the place).');
    return out;
  }
  // the pictures the poster will get, counted before Create (so the report says it beforehand)
  function picCheck(Pk, built) { const c = { emf: 0, other: 0 }; for (const p of built.pics) { const v = picBytesOf(Pk, p.it); if (v.why === 'emf') c.emf++; else if (v.why) c.other++; } return c; }

  /* ============================== the whole step: file -> what the form shows ============================== */
  // -> {pk, slide, model, plan, built(layout)} for one slide; read again for another slide
  function readSlide(Pk, si) {
    const Mdl = slideModel(Pk, si), pl = plan(Mdl);
    return { pk: Pk, slide: si, model: Mdl, plan: pl, build: layout => scene(Pk, Mdl, pl, { layout, slide: si }) };
  }

  /* ============================== made-up templates for the checks (never a real template: written here from a short description) ============================== */
  // spec: {w, h (mm), colors: {accent1: 'RRGGBB', …}, fonts: {major, minor}, bg, master: [shape], layout: [shape], slides: [[shape]], png: Uint8Array, doctype}
  // shape: {t: 'rect'|'ellipse'|'text'|'pic'|'line'|'chart', x, y, w, h (mm), fill, line: {c, w (pt)}, text ('\n' = a new paragraph), size (pt), bold, color, font,
  //   algn, ph: {type, idx}, prompt (a layout placeholder's prompt text), name}; a color is 'RRGGBB' or a theme name (accent1, tx1, bg2…)
  function madeUp(spec) {
    const E = mm => Math.round(mm * 36000), X = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const clr = c => /^[0-9a-f]{6}$/i.test(c) ? '<a:srgbClr val="' + c + '"/>' : '<a:schemeClr val="' + X(c) + '"/>';
    const xfrm = o => o.x == null ? '' : '<a:xfrm><a:off x="' + E(o.x) + '" y="' + E(o.y) + '"/><a:ext cx="' + E(o.w) + '" cy="' + E(o.h) + '"/></a:xfrm>';
    const rpr = o => '<a:rPr lang="en-US"' + (o.size ? ' sz="' + Math.round(o.size * 100) + '"' : '') + (o.bold != null ? ' b="' + (o.bold ? 1 : 0) + '"' : '') + '>' + (o.color ? '<a:solidFill>' + clr(o.color) + '</a:solidFill>' : '') + (o.font ? '<a:latin typeface="' + X(o.font) + '"/>' : '') + '</a:rPr>';
    const lst = o => o.ph && (o.size || o.color || o.font || o.bold != null) ? '<a:lvl1pPr marL="0" indent="0"' + (o.algn ? ' algn="' + o.algn + '"' : '') + '><a:buNone/>' + rpr(o).replace('<a:rPr lang="en-US"', '<a:defRPr').replace('</a:rPr>', '</a:defRPr>') + '</a:lvl1pPr>' : '';
    const paras = (o, t, own) => String(t || '').split('\n').map(line => '<a:p>' + (o.algn && own ? '<a:pPr algn="' + o.algn + '"/>' : '') + (line ? '<a:r>' + (own ? rpr(o) : '<a:rPr lang="en-US"/>') + '<a:t>' + X(line) + '</a:t></a:r>' : '') + '</a:p>').join('');
    let id = 1;
    const shape = (o, rels) => {
      const nm = X(o.name || o.t + ' ' + (id + 1)); id++;
      if (o.t === 'pic') { rels.push(['image', '../media/image1.png']); return '<p:pic><p:nvPicPr><p:cNvPr id="' + id + '" name="' + nm + '"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId' + rels.length + '"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>' + xfrm(o) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>'; }
      if (o.t === 'chart') { rels.push(['chart', '../charts/chart1.xml']); return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="' + nm + '"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="' + E(o.x) + '" y="' + E(o.y) + '"/><a:ext cx="' + E(o.w) + '" cy="' + E(o.h) + '"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId' + rels.length + '"/></a:graphicData></a:graphic></p:graphicFrame>'; }
      const sp = xfrm(o) + (o.x == null ? '' : '<a:prstGeom prst="' + (o.t === 'ellipse' ? 'ellipse' : o.t === 'line' ? 'line' : o.prst || 'rect') + '"><a:avLst/></a:prstGeom>') + (o.fill ? '<a:solidFill>' + clr(o.fill) + '</a:solidFill>' : o.x != null && o.t !== 'line' ? '<a:noFill/>' : '') + (o.line ? '<a:ln w="' + Math.round(o.line.w * 12700) + '"><a:solidFill>' + clr(o.line.c) + '</a:solidFill></a:ln>' : '');
      if (o.t === 'line') return '<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="' + id + '" name="' + nm + '"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>' + sp + '</p:spPr></p:cxnSp>';
      const ph = o.ph ? '<p:ph' + (o.ph.type ? ' type="' + o.ph.type + '"' : '') + (o.ph.idx != null ? ' idx="' + o.ph.idx + '"' : '') + '/>' : '';
      const tx = o.text != null || o.prompt != null || o.ph ? '<p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0"/><a:lstStyle>' + lst(o) + '</a:lstStyle>' + (o.prompt != null ? paras(o, o.prompt, false) : paras(o, o.text, !o.ph || o.own)) + '</p:txBody>' : '';
      return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + nm + '"/><p:cNvSpPr/><p:nvPr>' + ph + '</p:nvPr></p:nvSpPr><p:spPr>' + sp + '</p:spPr>' + tx + '</p:sp>';
    };
    const relsXml = L => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + L.map(([t, tg], i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' + t + '" Target="' + tg + '"/>').join('') + '</Relationships>';
    const tree = (L, rels) => '<p:cSld>' + (rels.bg ? '<p:bg><p:bgPr><a:solidFill>' + clr(rels.bg) + '</a:solidFill><a:effectLst/></p:bgPr></p:bg>' : '') + '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>' + L.map(o => shape(o, rels)).join('') + '</p:spTree></p:cSld>';
    const H0 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + (spec.doctype ? '<!DOCTYPE p:sld [<!ENTITY x "x">]>' : '');
    const files = [], add = (n, d) => files.push({ name: n, data: d });
    const C = Object.assign({ dk1: '000000', lt1: 'FFFFFF', dk2: '1F2937', lt2: 'EEF2F7', accent1: '2F5597', accent2: 'C0504D', accent3: '9BBB59', accent4: '8064A2', accent5: '4BACC6', accent6: 'F79646', hlink: '0000FF', folHlink: '800080' }, spec.colors || {});
    const F = Object.assign({ major: 'Calibri', minor: 'Calibri' }, spec.fonts || {});
    const slides = spec.slides || [[]];
    add('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.' + (spec.potx ? 'template' : 'presentation') + '.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' + slides.map((_, i) => '<Override PartName="/ppt/slides/slide' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>').join('') + '</Types>');
    add('_rels/.rels', relsXml([['officeDocument', 'ppt/presentation.xml']]));
    add('ppt/presentation.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ' + NS + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + slides.map((_, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 2) + '"/>').join('') + '</p:sldIdLst><p:sldSz cx="' + E(spec.w) + '" cy="' + E(spec.h) + '"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
    add('ppt/_rels/presentation.xml.rels', relsXml([['slideMaster', 'slideMasters/slideMaster1.xml']].concat(slides.map((_, i) => ['slide', 'slides/slide' + (i + 1) + '.xml']), [['theme', 'theme/theme1.xml']])));
    add('ppt/theme/theme1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Made-up"><a:themeElements><a:clrScheme name="Made-up">' + Object.keys(C).map(k => '<a:' + k + '><a:srgbClr val="' + C[k] + '"/></a:' + k + '>').join('') + '</a:clrScheme><a:fontScheme name="Made-up"><a:majorFont><a:latin typeface="' + X(F.major) + '"/></a:majorFont><a:minorFont><a:latin typeface="' + X(F.minor) + '"/></a:minorFont></a:fontScheme><a:fmtScheme name="Made-up"><a:fillStyleLst/><a:lnStyleLst><a:ln w="9525"/><a:ln w="25400"/><a:ln w="38100"/></a:lnStyleLst><a:effectStyleLst/><a:bgFillStyleLst/></a:fmtScheme></a:themeElements></a:theme>');
    const mr = [['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']]; mr.bg = spec.bg || null;
    const mTree = tree(spec.master || [], mr);
    add('ppt/slideMasters/slideMaster1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster ' + NS + '>' + mTree + '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="8800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr marL="0" indent="0"><a:buNone/><a:defRPr sz="2800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>');
    add('ppt/slideMasters/_rels/slideMaster1.xml.rels', relsXml(mr));
    const lr = [['slideMaster', '../slideMasters/slideMaster1.xml']];
    add('ppt/slideLayouts/slideLayout1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout ' + NS + '>' + tree(spec.layout || [], lr).replace('<p:cSld>', '<p:cSld name="Made-up poster">') + '</p:sldLayout>');
    add('ppt/slideLayouts/_rels/slideLayout1.xml.rels', relsXml(lr));
    slides.forEach((L, i) => { const r = [['slideLayout', '../slideLayouts/slideLayout1.xml']]; add('ppt/slides/slide' + (i + 1) + '.xml', (i === 0 ? H0 : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>') + '<p:sld ' + NS + '>' + tree(L, r) + '</p:sld>'); add('ppt/slides/_rels/slide' + (i + 1) + '.xml.rels', relsXml(r)); });
    if (spec.png) add('ppt/media/image1.png', spec.png);
    return files;
  }

  // the made-up templates the checks use: 'columns' (A1 portrait, three columns of one width, colored header boxes, a title band, a logo, a picture
  // placeholder, a chart, a footer band, a note on top and a text off the page), 'unequal' (two columns of 300 and 200 mm), 'across' (a header across
  // both columns: no smart layout), 'two' (two slides)
  function madeSpec(kind, png) {
    const hdr = (x, y, w, t, idx) => ({ t: 'text', x, y, w, h: 18, fill: 'accent2', ph: { type: 'body', idx }, prompt: t, size: 36, bold: true, color: 'bg1', font: 'Calibri', name: 'header ' + idx });
    const body = (x, y, w, h, idx, t) => ({ t: 'text', x, y, w, h, ph: { type: 'body', idx }, prompt: t || 'Body text of the made-up template: what this part says.', size: 28, color: 'tx1', font: 'Calibri', name: 'body ' + idx });
    if (kind === 'unequal' || kind === 'across') {
      const L = [{ t: 'rect', x: 0, y: 0, w: 594, h: 90, fill: '0B6E4F', name: 'band' }, { t: 'text', x: 30, y: 20, w: 534, h: 50, ph: { type: 'title' }, prompt: 'Made-up title', size: 72, color: 'FFFFFF', font: 'Arial' }];
      const cols = kind === 'unequal' ? [[30, 300], [364, 200]] : [[30, 250], [314, 250]];
      let i = 10; for (const [x, w] of cols) for (const y of [120, 400]) { L.push(Object.assign(hdr(x, y, w, 'Made-up header ' + i, i++), { fill: '0B6E4F' })); L.push(body(x, y + 24, w, 200, i++)); }
      if (kind === 'across') L.push(Object.assign(hdr(30, 700, 534, 'A header across both columns', 90), { fill: '0B6E4F' }), body(30, 724, 534, 80, 91));
      return { w: 594, h: 841, layout: L, slides: [L.filter(o => o.ph).map(o => ({ t: 'text', ph: o.ph }))] };
    }
    const cw = (594 - 40 - 34) / 3, cx = i => 20 + i * (cw + 17);
    const layout = [{ t: 'rect', x: 0, y: 0, w: 594, h: 110, fill: 'accent1', name: 'title band' },
      { t: 'text', x: 90, y: 14, w: 480, h: 50, ph: { type: 'title' }, prompt: 'Title of the made-up poster', size: 66, color: 'bg1', font: 'Georgia' },
      { t: 'text', x: 90, y: 72, w: 480, h: 24, ph: { type: 'body', idx: 1 }, prompt: 'Made-up Author, Made-up Institute', size: 32, color: 'bg1', font: 'Calibri' },
      hdr(cx(0), 130, cw, 'Introduction', 10), body(cx(0), 154, cw, 220, 11), hdr(cx(0), 420, cw, 'Methods', 12), body(cx(0), 444, cw, 300, 13),
      hdr(cx(1), 130, cw, 'Results', 14), body(cx(1), 154, cw, 120, 15), { t: 'text', x: cx(1), y: 290, w: cw, h: 170, ph: { type: 'pic', idx: 16 }, prompt: 'Picture or plot', name: 'picture placeholder' },
      hdr(cx(2), 130, cw, 'Discussion', 17), body(cx(2), 154, cw, 220, 18), hdr(cx(2), 420, cw, 'Conclusions', 19), body(cx(2), 444, cw, 150, 20), hdr(cx(2), 640, cw, 'Contact', 21), body(cx(2), 664, cw, 100, 22, 'name@made-up.example'),
      { t: 'text', x: 0, y: 800, w: 594, h: 41, fill: 'dk2', text: 'Made-up footer: a department of nowhere', size: 24, color: 'FFFFFF', font: 'Calibri', algn: 'ctr', name: 'footer band' }];
    const slide = layout.filter(o => o.ph).map(o => ({ t: 'text', ph: o.ph }));
    slide[0].text = 'A made-up poster title for the check'; slide[0].own = false;
    slide.find(o => o.ph.idx === 11).text = 'Made-up introduction text written on the slide itself.';
    slide.push({ t: 'chart', x: cx(1), y: 480, w: cw, h: 160, name: 'chart' },
      { t: 'text', x: cx(0) + 10, y: 200, w: 120, h: 60, fill: 'FFFF00', text: 'A note on top of the template: delete me.', size: 28, color: '000000', font: 'Arial', name: 'note' },
      { t: 'text', x: -200, y: 300, w: 150, h: 60, text: 'Beside the slide', size: 28, name: 'off the page' });
    const out = { w: 594, h: 841, master: png ? [{ t: 'pic', x: 18, y: 15, w: 64, h: 64, name: 'logo' }] : [], layout, slides: [slide], png };
    if (kind === 'two') out.slides.push([{ t: 'text', x: 30, y: 30, w: 300, h: 40, text: 'A second made-up slide', size: 40 }]);
    return out;
  }

  if (document.currentScript) document.currentScript.sdtPart = { open, readSlide, store, picCheck, pure: { plan, nearFont, resolve, colorEl, presetOf, geoMm, markup, frameLook, madeUp, madeSpec } };
})();
