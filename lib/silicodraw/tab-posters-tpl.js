/* SiliCoDraw's own code (MIT License). The Posters tab's own poster templates (item 108, first version): a user's smart-poster layouts kept as
   files, started from, renamed, duplicated, moved to the trash, exported and imported. Loaded by tab-posters.js (api.loadScript('tpl')).
   - A template is an ordinary poster figure with its content taken out, in a small wrapper file:
       {silicodraw: 'poster-template', format: 1, name, made, from?, scene}
     kept at lab/poster-layouts/<name>.json through the store (the user's SiliCoDraw folder: it syncs, is backed up, and is shared by sending the file).
     `scene` is a figure with the `poster` field, read with the editor's strict reader as any opened figure, then cut down to what a template carries:
     the page and print size, background, the head and foot bands (shapes, lines, built-in icons, their texts), the title, authors and affiliations as
     prompts, logos (pictures in the bands, kept in the file as data), every section box with its header, role, column, span, break and look, the poster
     settings (columns, widths, gaps, margins, smart layout, turned-off checks) and the palette. Never: body text (each box gets its role's prompt), plots,
     tables, figures placed live, pictures and QR codes in the sections, citations, comments, notes, named-version marks, the export record, My icons.
   - The cutting runs on save AND on every read, so a hand-edited or crafted file cannot bring plots, placed figures, links fields, pictures from
     elsewhere or section text through; what it cut is named. Texts in the bands, section headers and names stay as written (they are shown before saving).
   - A poster made from a template is an ordinary smart poster: its sections carry no items, so the editor reads and lays them out when it first opens
     (pstOpened), as New poster's do. Design: dev/queue/design-108-poster-template-builder.md (private). */
(function () {
  'use strict';
  const DIR = 'lab/poster-layouts/', KIND = 'poster-template', FORMAT = 1, MAX_BYTES = 8e6, MAX_PIC = 3e6, MAX_N = 200;
  const isO = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const plainName = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  const slugOf = n => (String(n).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'template');
  const pathOf = slug => DIR + slug + '.json';

  // the prompts a section box gets, by its role (general across fields; the same spirit as New poster's)
  const PROMPT = {
    intro: 'Why this question matters, in two or three plain sentences. What was known, and the gap this work fills.',
    methods: 'Who or what was studied, how many, and the main measurements. One line per step.',
    results: 'Each result: one figure and one sentence that says what it shows.',
    discussion: 'What the results mean, how they fit with earlier work, and their limits.',
    concl: '• First main conclusion, stated plainly\n• Second conclusion or implication\n• What comes next',
    'take-home': '**One sentence with the main result.**',
    refs: 'Cite with Add citation…, then Insert reference list… puts the list here.',
    contact: 'name@example.org',
    ack: 'Who helped, and who funded the work.',
    funding: 'Funders and grant numbers.',
    other: 'Text of this section.'
  };
  const HEAD_PROMPT = { title: 'Title of the poster: one line that states the main finding', authors: 'First Author^{1}, Second Author^{2}, Last Author^{1,2}', affiliations: '^{1}Department, University, City, Country   ^{2}Institute, City, Country' };
  const SCENE_KEEP = ['version', 'w', 'h', 'bg', 'palette', 'seriesPal', 'objects', 'exportMm', 'exportDpi', 'exportSize', 'poster', 'icons'];   // (icons: only the drawings of kept My-icons icons, below)
  // (round 3, finding 1) every text a kept band element carries, by field, with what it is; a text left out gets the neutral prompt
  const TXT_FIELDS = [['text', 'text', o => o.type === 'text'], ['text', 'text in a box', o => o.type === 'box' || o.type === 'shape' || o.type === 'badge'], ['title', 'header of a box', o => o.type === 'box'], ['label', 'label of an icon', o => o.type === 'icon'], ['label', 'label of an arrow', o => o.type === 'arrow']];
  const NEUTRAL = { text: 'Text', title: 'Header', label: 'Label' };
  // (fu1210b) the Layers names a kept element may carry as they are: the names the code finds elements by (the title, authors and affiliations texts, the
  // title and foot bands, logos, the credit lines, the background). Any other name (a user may have typed it, a picture's file name, an imported layer's
  // name) becomes a neutral name by zone and kind, so nothing typed travels without being listed
  const ROLE_NAMES = new Set(['title', 'authors', 'affiliations', 'title band', 'foot band', 'credit', 'icon credits', 'background']);
  const roleName = n => { const k = String(n == null ? '' : n).trim().toLowerCase(); return ROLE_NAMES.has(k) || /^logo( [0-9]{1,2})?$/.test(k) ? k : /^logo\b/.test(k) ? 'logo' : ''; };   // (a logo named "logo of …" stays a logo for the builder, without the rest)
  const neutralName = (o, z) => { if (!('name' in o)) return; const r = roleName(o.name); if (r) o.name = r; else if (String(o.name || '').trim()) o.name = (z === 'head' || z === 'foot' ? z + ' ' : '') + (o.type === 'shape' && o.kind === 'line' ? 'line' : o.type); else delete o.name; };
  const BAND_TYPES = new Set(['box', 'shape', 'text', 'icon', 'image', 'arrow', 'badge']);
  const kindOf = o => o.type === 'table' ? 'table' : o.type === 'image' ? 'picture' : o.type === 'qr' ? 'QR code' : o.type === 'custom' ? 'drawing or placed figure' : o.type === 'text' ? 'text' : o.type === 'comment' ? 'comment'
    : (typeof LAY_WH !== 'undefined' && LAY_WH.has(o.type)) ? 'plot' : o.type === 'structure' ? '3D structure' : 'other element';
  const PLURAL = { 'QR code': 'QR codes', '3D structure': '3D structures', 'drawing or placed figure': 'drawings or placed figures', 'section box': 'section boxes', 'shape or line': 'shapes or lines', 'icon of My icons': 'icons of My icons', 'other element': 'other elements' };
  const plural = (n, w) => n + ' ' + (n === 1 ? w : PLURAL[w] || w + 's');
  const count = arr => { const m = new Map(); for (const k of arr) m.set(k, (m.get(k) || 0) + 1); return [...m].map(([k, n]) => plural(n, k)); };
  const listWords = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const quote = t => '“' + String(t).replace(/\s+/g, ' ').trim().slice(0, 60) + (String(t).trim().length > 60 ? '…' : '') + '”';

  /* ---------- the cutting: a poster figure -> the template's figure, and what was kept and left out (pure: no file is read) ---------- */
  function cut(scene0) {
    if (!isFig(scene0) || Array.isArray(scene0.slides)) throw new Error('not a poster (a figure with the poster settings)');
    const sc = JSON.parse(JSON.stringify(scene0)), p = posterOf(sc);
    if (!p || !Array.isArray(p.sections) || !p.sections.length) throw new Error('this figure has no poster sections to keep');
    for (const k of Object.keys(sc)) if (!SCENE_KEEP.includes(k)) delete sc[k];
    const objs = Array.isArray(sc.objects) ? sc.objects : [], byId = new Map(objs.map(o => [o && o.id, o]));
    const own = new Map(), items = new Set();
    for (const x of p.sections) { if (x.el && byId.has(x.el) && byId.get(x.el).type === 'box') own.set(x.el, x); for (const it of x.items || []) if (it && it.el) items.add(it.el); }
    if (!own.size) throw new Error('this figure has no poster sections to keep');
    // the head is above the first section box, the foot below the last (by the boxes' own extent: also right for a poster in Manual layout)
    const hOf = o => { let h = +o.h || 0; try { h = boxH(o) || h; } catch (e) { /* as stored */ } return h * (+o.s || 1); };
    let top = Infinity, bot = -Infinity;
    for (const [id, x] of own) { if (x.zone && x.zone !== 'main') continue; const o = byId.get(id), h = hOf(o); if (!isFinite(+o.y) || !isFinite(h)) continue; top = Math.min(top, o.y - h / 2); bot = Math.max(bot, o.y + h / 2); }   // (only the main area's boxes: a head- or foot-zone section stays a section, but does not move the bands' edge, as pstMain)
    if (!isFinite(top) || !isFinite(bot)) throw new Error('this figure has no poster sections in its main area');
    const zoneOf = o => { const y = +o.y; return !isFinite(y) ? 'main' : y < top ? 'head' : y > bot ? 'foot' : 'main'; };
    const keep = [], kept = { sections: [], head: [], foot: [], logos: 0, prompts: [], texts: [], bg: [], packs: [], myIcons: 0 }, out = [], picsOut = [];
    // (round 3, finding 3) a page background: a shape, box without text or data: picture that covers the page, or lies behind every section box and covers them all
    const firstSec = objs.findIndex(o => o && own.has(o.id)), secs = [...own.keys()].map(id => byId.get(id));
    const covers = o => { const s = Math.abs(+o.s || 1), w = (+o.w || 0) * s / 2, h = (+o.h || 0) * s / 2, x = +o.x, y = +o.y; if (!(w > 0 && h > 0) || !isFinite(x) || !isFinite(y) || (+o.r || 0) % 360) return false;
      if (x - w <= sc.w * .05 && x + w >= sc.w * .95 && y - h <= sc.h * .05 && y + h >= sc.h * .95) return true;
      return objs.indexOf(o) < firstSec && secs.every(b => { const bh = hOf(b) / 2, bw = (+b.w || 0) * (+b.s || 1) / 2; return b.x - bw >= x - w && b.x + bw <= x + w && b.y - bh >= y - h && b.y + bh <= y + h; }); };
    const isBg = o => (o.type === 'shape' && o.kind !== 'line' || o.type === 'box' && !String(o.text || '').trim() && !String(o.title || '').trim() || o.type === 'image' && /^data:image\//i.test(String(o.src || ''))) && !o.source && !o.link && covers(o);
    // the title: a text named title, else the largest text in the head
    const headTexts = objs.filter(o => o && o.type === 'text' && !own.has(o.id) && zoneOf(o) === 'head');
    const named = n => headTexts.find(o => String(o.name || '').toLowerCase() === n);
    const big = headTexts.slice().sort((a, b) => (+b.size || 0) - (+a.size || 0))[0];
    const role = new Map(); for (const n of ['title', 'authors', 'affiliations']) { const o = named(n); if (o) role.set(o.id, n); }
    if (![...role.values()].includes('title') && big && !role.has(big.id)) role.set(big.id, 'title');
    // (round 3, finding 2) authors and affiliations not named: the head texts below the title, in order (as the PowerPoint import reads a head)
    { const tId = [...role].find(e => e[1] === 'title'), tt = tId && byId.get(tId[0]); if (tt) { const below = headTexts.filter(o => !role.has(o.id) && !isCredit(o) && +o.y > +tt.y && String(o.text || '').trim()).sort((a, b) => a.y - b.y);
      for (const n of ['authors', 'affiliations']) if (![...role.values()].includes(n) && below.length) role.set(below.shift().id, n); } }
    for (const o of objs) {
      if (!o || typeof o !== 'object') continue;
      if (o.type === 'comment') { out.push('comment'); continue; }
      if (own.has(o.id)) { const x = own.get(o.id); o.text = PROMPT[x.role] || PROMPT.other; delete o.link; delete o.source; if ('name' in o) o.name = String(o.title || '').trim().toLowerCase().slice(0, 80) || String(x.role || 'section');   /* (fu1210b) a section box's name: its header (listed in the report) or its role, never a typed name */
        keep.push(o); continue; }
      if (items.has(o.id)) { out.push(kindOf(o)); continue; }
      if (isBg(o)) { if (o.type === 'image' && String(o.src).length > MAX_PIC * 1.4) { out.push('picture'); continue; } delete o.poster; if (o.type === 'image' || !roleName(o.name)) o.name = 'background'; else o.name = roleName(o.name); keep.push(o); kept.bg.push(o.type === 'image' ? 'the page background picture' : 'the page background shape'); continue; }   // (round 3, finding 3)
      const z = zoneOf(o);
      if (z === 'main' || !BAND_TYPES.has(o.type) || o.source || o.link) { out.push(kindOf(o)); continue; }
      if (o.type === 'icon' && z !== 'main') {   // (round 3, finding 4) built-in = neither My icons nor a pack: kept by key; My icons: its drawing goes with the template; a pack's: by key, the report names the pack
        const d = typeof ICONS !== 'undefined' && Object.prototype.hasOwnProperty.call(ICONS, o.kind) ? ICONS[o.kind] : null, own0 = scene0.icons && isO(scene0.icons[o.kind]) && typeof scene0.icons[o.kind].svg === 'string' ? scene0.icons[o.kind] : null, pk = packOfKey(o.kind, own0 || d);
        if (pk) { if (!kept.packs.includes(pk)) kept.packs.push(pk); if (own0) { sc.icons = isO(sc.icons) ? sc.icons : {}; sc.icons[o.kind] = own0; } }
        else if (own0 || d && d.user) { const def = own0 || { n: String(d.n || o.kind).slice(0, 80), svg: d.svg }; if (typeof def.svg !== 'string') { out.push('icon of My icons'); continue; } sc.icons = isO(sc.icons) ? sc.icons : {}; sc.icons[o.kind] = JSON.parse(JSON.stringify(def)); delete sc.icons[o.kind].lid; delete sc.icons[o.kind].user; kept.myIcons++; }
        else if (!d) { out.push('icon of My icons'); continue; }
      }
      if (o.type === 'image') {
        if (!/^data:image\/(png|jpe?g|gif|webp|svg\+xml)[;,]/i.test(String(o.src || '')) || String(o.src).length > MAX_PIC * 1.4) { picsOut.push(o); continue; }
        delete o.poster; o.name = 'logo'; keep.push(o); kept.logos++; continue;   // (2026-12-10 review: a dropped picture's name is its file name, which may say more than the owner meant to share)
      }
      if (o.type === 'text' && role.has(o.id)) { o.text = HEAD_PROMPT[role.get(o.id)]; o.name = role.get(o.id);   // (a title found as the largest head text gets the name, so the typed title reaches it)
 keep.push(o); kept.prompts.push(role.get(o.id)); continue; }
      for (const [f, what, is] of TXT_FIELDS) if (is(o) && typeof o[f] === 'string' && o[f].trim() && !(f === 'text' && o.type !== 'text' && o[f].trim() === 'Logo') && !(o.type === 'text' && isCredit(o) && String(o.text).trim() === CREDIT)) kept.texts.push({ id: o.id, i: keep.length, f, what, z, t: o[f] });   // (round 3, finding 1: every text, in full; New poster's Logo places name nothing)
      neutralName(o, z); keep.push(o); kept[z].push(o.type);   // (i above: this element's place in the template's list, which "leave it out" changes by place, not by id)
    }
    // a picture that is not kept in the file (a picture of the folder, too large): its place stays as a dashed Logo box of the same size
    for (const o of picsOut) {
      const w = (+o.w || 200) * (+o.s || 1), h = (+o.h || 120) * (+o.s || 1);
      keep.push(Object.assign({ id: o.id, type: 'box', x: o.x, y: o.y, s: 1, r: 0 }, JSON.parse(JSON.stringify(DEF.box)), { w, h, rx: 12, fill: '#ffffff', stroke: '#c7cfe6', sw: 2, dash: true, text: 'Logo', size: Math.max(12, Math.round(Math.min(w, h) / 8)), color: '#6b7280', anchor: 'middle', valign: 'middle', grow: false, name: 'logo' }));
    }
    sc.objects = keep;
    if (isO(sc.icons)) { const used = new Set(keep.filter(o => o.type === 'icon').map(o => o.kind)); for (const k of Object.keys(sc.icons)) if (!used.has(k)) delete sc.icons[k]; if (!Object.keys(sc.icons).length) delete sc.icons; }
    const ids = new Set(keep.map(o => o.id));
    kept.sections = p.sections.filter(x => own.has(x.el)).map(x => String(byId.get(x.el).title || '').trim() || 'a section without a header');   // (in the poster's order)
    p.sections = p.sections.filter(x => !x.el || ids.has(x.el)).map(x => { const y = Object.assign({}, x); delete y.items; delete y.autoSum; return y; });
    p.made = today();
    return { scene: sc, kept, out: count(out), pics: picsOut.length };
  }
  // the lines of "What goes into the template"
  function report(sc, R) {
    const p = posterOf(sc) || {}, z = posterSize(sc), rows = [];
    rows.push((z.mm ? z.name + ' (prints ' + mmIn(z.mm, z.hmm, z.inch) + ')' : sc.w + ' × ' + sc.h + ' px') + ', ' + (p.cols || 1) + ' column' + (p.cols === 1 ? '' : 's') + ', ' + (p.smart && p.smart.on ? 'smart layout' : 'manual layout'));
    rows.push(plural(R.kept.sections.length, 'section box') + ': ' + listWords(R.kept.sections.slice(0, 12).map(s => s.slice(0, 40))) + (R.kept.sections.length > 12 ? ' and more' : '') + ', each with a short prompt in place of its text');
    const hd = []; if (R.kept.prompts.length) hd.push(listWords(R.kept.prompts) + ' as prompts'); if (R.kept.logos) hd.push(plural(R.kept.logos, 'logo') + ' (kept in the file)'); if (R.pics) hd.push(plural(R.pics, 'picture') + ' of your folder or too large: a dashed Logo box keeps the place');
    const sh = R.kept.head.length + R.kept.foot.length; if (sh) hd.push(plural(sh, 'shape or line') + ' of the bands');
    if (hd.length) rows.push('Head and foot: ' + hd.join('; '));
    if (R.kept.bg.length) rows.push('Kept: ' + listWords([...new Set(R.kept.bg)]));
    if (R.kept.myIcons) rows.push(plural(R.kept.myIcons, 'icon of My icons') + ': kept with its drawing');
    if (R.kept.packs.length) rows.push('Icons of an icon pack, kept by name: the template needs the pack' + (R.kept.packs.length > 1 ? 's ' : ' ') + listWords(R.kept.packs.map(k => '“' + k + '”')) + ' on the computer that uses it');
    if (R.kept.texts.length) rows.push('Kept as they are: ' + plural(R.kept.texts.length, 'text') + ' of the bands, each listed in full below');
    rows.push(R.out.length ? 'Left out: ' + listWords(R.out) + ', and the text of every section' : 'Left out: the text of every section');
    return rows;
  }

  // (round 3, finding 1) every kept text of the bands, in full, each with what it is and a "leave it out" switch (-> the neutral prompt)
  function textsField(el, C) {
    const T = (C && C.kept && C.kept.texts) || [], off = new Set();
    if (!T.length) return { el: el('span', { hidden: '' }), apply: sc => sc };
    const ul = el('ul', { class: 'ptt-txts', 'data-ptt': 'texts', tabindex: '0', 'aria-label': 'Texts kept in the template' }, T.map((t, i) => { const cb = el('input', { type: 'checkbox', id: 'pttOut' + i, 'data-ptt-out': String(i) }); cb.onchange = () => { if (cb.checked) off.add(i); else off.delete(i); };
      return el('li', { 'data-ptt-text': String(i) }, [el('span', { class: 'ptt-w', text: (t.z === 'head' ? 'Head' : t.z === 'foot' ? 'Foot' : 'Band') + ', ' + t.what }), el('span', { class: 'ptt-t', text: String(t.t) }), el('label', { for: 'pttOut' + i, class: 'pst-help' }, [cb, ' leave it out (a neutral prompt in its place)'])]); }));
    const apply = sc => leaveOut(sc, T, off);
    return { el: field(el, 'Texts kept as they are', ul, 'Every text the template keeps, in full. Tick the ones to leave out: names, e-mail addresses, rooms or phone numbers usually belong to one poster only.'), apply };
  }

  // (fu1210b) "leave it out": the listed texts T at the indexes in off get the neutral prompt, in a copy of sc. Each text is found by its place in the template's
  // list (t.i, given by cut) when that element still has its id AND the listed text there; else EVERY element with that id gets it (fails closed: two elements
  // sharing an id, which the readers never let through, or a list that no longer matches, lose words rather than keep them)
  function leaveOut(sc, T, off) {
    const s2 = JSON.parse(JSON.stringify(sc)), O = Array.isArray(s2.objects) ? s2.objects : [];
    for (const i of off) { const t = T[i]; if (!t) continue; const at = O[t.i], L = at && at.id === t.id && at[t.f] === t.t ? [at] : O.filter(q => q && q.id === t.id); for (const o of L) if (o && typeof o[t.f] === 'string') o[t.f] = NEUTRAL[t.f] || 'Text'; }
    return s2;
  }

  /* ---------- the file: wrap, read strictly ---------- */
  function wrap(name, scene, from) { const f = { silicodraw: KIND, format: FORMAT, name: plainName(name) || 'Poster template', made: today() }; if (from) f.from = plainName(from); f.scene = scene; return f; }
  // text or an object -> {tpl: {name, made, from, scene}, why: [plain sentences of what was cut or repaired]} ; throws a plain sentence when it is no template
  function readTpl(src) {
    let v = src;
    if (typeof src === 'string') { if (src.length > MAX_BYTES) throw new Error('the file is larger than 8 MB'); try { v = JSON.parse(src); } catch (e) { throw new Error('the file is not a SiliCoDraw poster template (it is not JSON)'); } }
    if (!isO(v) || v.silicodraw !== KIND) throw new Error('the file is not a SiliCoDraw poster template');
    if (v.format !== FORMAT) throw new Error('the template was made by a newer SiliCoDraw (template format ' + String(v.format).slice(0, 12) + '); update SiliCoDraw to read it');
    if (!isFig(v.scene)) throw new Error('the template holds no poster');
    const why = [], R = readFig(JSON.stringify(v.scene), 'strict');
    if (R.report.rows.length) why.push('The poster in the file was repaired as any opened figure is (' + plural(R.report.rows.length, 'part') + ' did not read).');
    if (!posterOf(R.scene)) throw new Error('the template holds no poster settings');
    const C = cut(R.scene);
    if (C.out.length) why.push('Left out, as a template carries layout only: ' + listWords(C.out) + '.');
    if (C.pics) why.push(plural(C.pics, 'picture') + ' not kept in the file: a dashed Logo box keeps the place.');
    const made = typeof v.made === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.made) ? v.made : today();
    const tpl = { name: plainName(v.name) || 'Poster template', made, scene: C.scene, cut: C };
    if (typeof v.from === 'string' && plainName(v.from)) tpl.from = plainName(v.from);
    return { tpl, why };
  }
  // a new poster from a template: {title, authors, affil} typed by the user -> a figure (read as a file is)
  function start(tpl, o) {
    const s = JSON.parse(JSON.stringify(tpl.scene)), p = posterOf(s); o = o || {};
    const put = (nm, t) => { const x = s.objects.find(q => q.type === 'text' && String(q.name || '').toLowerCase() === nm); if (x && String(t || '').trim()) x.text = String(t).trim().slice(0, 2000); };
    put('title', o.title); put('authors', o.authors); put('affiliations', o.affil);   // (round 3, finding 2: the start form says when the template has no such line)
    if (p) { p.made = today(); for (const x of p.sections || []) { delete x.items; delete x.autoSum; } }
    return tplRead(s);
  }

  /* ---------- the store: list, read, write ---------- */
  const CACHE = new Map();   // path -> {key, tpl | null, why}
  async function list(a) {
    const L = ((await a.store.list(DIR)) || []).filter(f => f && typeof f.path === 'string' && f.path.startsWith(DIR) && /\.json$/.test(f.path) && f.path.slice(DIR.length).indexOf('/') < 0).slice(0, MAX_N), out = [];
    for (const f of L) {
      const key = f.at + '|' + f.size; let c = CACHE.get(f.path);
      if (!c || c.key !== key) { c = { key, tpl: null, why: '' }; try { if (f.size > MAX_BYTES) throw new Error('the file is larger than 8 MB'); const t = await a.store.read(f.path, { as: 'text', peek: true }); c.tpl = readTpl(t).tpl; } catch (e) { c.why = String(e && e.message || e); } if (c.tpl) CACHE.set(f.path, c); else CACHE.set(f.path, Object.assign(c, { key: '' })); }
      out.push({ path: f.path, at: f.at, tpl: c.tpl, why: c.why });
    }
    return out;
  }
  async function freeSlug(a, name, but) {
    const have = new Set(((await a.store.list(DIR)) || []).map(f => f.path)); const s0 = slugOf(name); let s = s0, i = 2;
    while (have.has(pathOf(s)) && pathOf(s) !== but) s = s0.slice(0, 56) + '-' + i++;
    return s;
  }
  async function save(a, name, scene, from) {
    const f = wrap(name, scene, from); if (JSON.stringify(f, null, 1).length > MAX_BYTES) throw new Error('the template would be larger than 8 MB (its logos are too large): use smaller logo pictures in the poster and save again');
    const p = pathOf(await freeSlug(a, name)); await a.store.write(p, f); CACHE.delete(p); return p;
  }
  // pictures of the folder (assets/...) in the bands are put into the file as data, so a shared template shows its logos (each at most 3 MB)
  async function embedPics(scene) {
    const p = posterOf(scene); if (!p) return scene;
    for (const o of scene.objects || []) {
      if (!o || o.type !== 'image' || typeof o.src !== 'string' || !/^assets\//i.test(o.src) || (typeof readAsset === 'function' && !readAsset(o.src))) continue;
      try {
        const r = await fetch(o.src.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store' }); if (!r.ok) continue;
        const b = await r.blob(); if (b.size > MAX_PIC || !/^image\/(png|jpe?g|gif|webp|svg\+xml)$/i.test(b.type)) continue;
        o.src = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });
      } catch (e) { /* left as it is: the cutting turns it into a Logo box */ }
    }
    return scene;
  }

  /* ---------- the views (drawn into the Posters tab's root; ctx from tab-posters.js) ---------- */
  const CSS = `
.ptt-pv{display:flex!important;align-items:center;justify-content:center;padding:6px!important}
.ptt-sheet{display:block;background:#fff;box-shadow:0 0 0 1px var(--line-strong),0 1px 4px rgba(0,0,0,.16);max-width:92%;max-height:92%}
.ptt-big{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}
.ptt-big .ptt-sheet{flex:none}
.ptt-where{font-size:12.5px;color:var(--muted);margin:0;line-height:1.45}
.ptt-where code{font-size:12px}
.ptt-txts{list-style:none;margin:0;padding:0;max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:8px;display:flex;flex-direction:column}
.ptt-txts li{padding:6px 10px;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:2px;font-size:13px}
.ptt-txts li:first-child{border-top:0}
.ptt-txts .ptt-t{white-space:pre-wrap;overflow-wrap:anywhere;color:var(--ink)}
.ptt-txts .ptt-w{font-size:12px;color:var(--muted)}
.ptt-why{margin:0;padding:0 0 0 18px;font-size:13px;line-height:1.45;color:var(--ink-2)}
`;
  function sheetOf(el, sc, pw) {
    const ph = Math.max(1, Math.round(pw * sc.h / sc.w)), s = el('span', { class: 'ptt-sheet', 'data-ptt-sheet': '' });
    Object.assign(s.style, { width: pw + 'px', height: ph + 'px' });
    try { hmThumbPaint(s, { svg: sceneSvg(sc, pw, ph) }); } catch (e) { s.textContent = ''; }
    return s;
  }
  const tagOf = sc => { const z = posterSize(sc), p = posterOf(sc) || {}; return { tag: z.name, title: (z.mm ? 'Prints ' + mmIn(z.mm, z.hmm, z.inch) : 'No print size set') + ' · ' + plural(p.cols || 1, 'column') }; };

  // My poster templates: a wall of the template files (the shared wall: search, sort, keys, the card menu, the trash)
  function wallView(ctx) {
    const a = ctx.a, el = a.ui.el;
    let W2 = null;
    const go = (path) => { const c = CACHE.get(path); if (c && c.tpl) startView(ctx, path, c.tpl); else toast('This template file cannot be read: ' + (c && c.why || 'it is gone') + '.'); };
    W2 = a.ui.wall({
      key: 'postertpl', noun: 'poster template', nouns: 'poster templates', title: 'My poster templates',
      empty: { title: 'No poster templates yet', text: 'A template keeps a poster’s layout: its page, bands, logos, section boxes, colors and fonts, without your text and plots. Build one with New template…, save the layout of a poster you have (its menu … on the Posters wall → Save layout as a template…), or import a template file someone sent you.' },
      news: [{ label: 'New template…', act: 'tpl-new', title: 'Build a poster template of your own: page, columns, sections, bands, type and colors, with a live preview', run: () => ctx.build && ctx.build({}) },   // (item 108, phase 2)
        { label: 'Import a template file…', act: 'tpl-import', title: 'Add a poster template from a file (.json) someone sent you', run: () => pickImport(ctx) }],
      list: async () => (await list(a)).map(x => x.tpl ? Object.assign({ id: x.path, name: x.tpl.name, at: x.at, attrs: { 'data-ptt': x.path.slice(DIR.length) }, preview: (pv, el) => { pv.classList.add('ptt-pv'); pv.appendChild(sheetOf(el, x.tpl.scene, 96)); } }, (() => { const t = tagOf(x.tpl.scene); return { tag: t.tag, tagTitle: t.title }; })())
        : { id: x.path, name: x.path.slice(DIR.length).replace(/\.json$/, ''), at: x.at, tag: 'Cannot be read', tagTitle: x.why, no: ['duplicate'], attrs: { 'data-ptt': x.path.slice(DIR.length), 'data-ptt-bad': '' }, preview: pv => { pv.classList.add('sdw-none'); pv.textContent = x.why.slice(0, 120); } }),
      open: async it => go(it.id),
      rename: async it => {
        const c = CACHE.get(it.id); if (!c || !c.tpl) { toast('This file cannot be read: ' + (c && c.why || 'unknown')); return; }
        const n = plainName(await askText('Rename the template “' + c.tpl.name + '” to:', c.tpl.name)); if (!n || n === c.tpl.name) return;
        try {
          const np = pathOf(await freeSlug(a, n, it.id)), f = wrap(n, c.tpl.scene, c.tpl.from); f.made = c.tpl.made;
          if (np !== it.id) { await a.store.move(it.id, np); await a.store.read(np, { as: 'text' }); }
          await a.store.write(np, f); CACHE.delete(it.id); CACHE.delete(np);
          toast('Renamed to “' + n + '”'); await W2.refresh({ fresh: [np], focus: np });
        } catch (e) { CACHE.clear(); toast('The template could not be renamed: ' + String(e && e.message || e)); await W2.refresh().catch(() => {}); }
      },
      duplicate: async it => {
        const c = CACHE.get(it.id); if (!c || !c.tpl) return;
        try { const np = await save(a, c.tpl.name.slice(0, 72) + ' (copy)', c.tpl.scene, c.tpl.from); toast('Copy saved as “' + c.tpl.name.slice(0, 72) + ' (copy)”'); await W2.refresh({ fresh: [np], focus: np }); }
        catch (e) { toast('The template could not be copied: ' + String(e && e.message || e)); }
      },
      trash: async it => {
        const c = CACHE.get(it.id), nm = c && c.tpl ? c.tpl.name : it.name;
        if (!(await askYes('Move to trash', 'Move the template “' + nm + '” to the trash? You can put it back from the trash.', 'Move to trash', true))) return;
        try { await a.store.remove(it.id); CACHE.delete(it.id); toast('“' + nm + '” moved to the trash'); await W2.refresh(); } catch (e) { toast('The template could not be moved to the trash: ' + String(e && e.message || e)); }
      },
      trashList: async () => ((await a.store.trash()) || []).filter(x => typeof x.path === 'string' && x.path.startsWith(DIR) && x.why !== 'overwritten').map(x => ({ id: x.id, name: x.path.slice(DIR.length).replace(/\.json$/, ''), at: x.at })),
      restore: async x => { const p = await a.store.restore(x.id); CACHE.delete(p); return p; },
      more: [{ label: 'New poster from this', run: it => go(it.id), when: it => !!(CACHE.get(it.id) || {}).tpl },
        { label: 'Edit layout…', run: it => { const c = CACHE.get(it.id); if (c && c.tpl && ctx.build) ctx.build({ path: it.id, tpl: c.tpl }); }, when: it => !!(CACHE.get(it.id) || {}).tpl },   // (item 108, phase 2) the builder
        { label: 'Export file…', run: it => exportTpl(it.id), when: it => !!(CACHE.get(it.id) || {}).tpl }]
    });
    return W2;
  }
  async function exportTpl(path) {
    const c = CACHE.get(path); if (!c || !c.tpl) return;
    const f = wrap(c.tpl.name, c.tpl.scene, c.tpl.from); f.made = c.tpl.made;
    download('poster-template-' + path.slice(DIR.length), new Blob([JSON.stringify(f, null, 1)], { type: 'application/json' }));
    toast('Template file saved to your downloads: send it to share the layout');
  }

  function shell(ctx, viewName, back, title, help) {
    const a = ctx.a, el = a.ui.el, root = ctx.root(); ctx.setView(viewName); root.textContent = '';
    a.place({ view: 'wall', item: '', sub: {} });   // (a form: a reload comes back to the wall)
    const card = el('div', { class: 'pst-card', 'data-ptt-view': viewName }, [el('h2', { text: title })].concat(help ? [el('p', { class: 'pst-help', text: help })] : []));
    root.appendChild(el('div', { class: 'pst-wiz', 'data-pst-view': viewName }, [back, card]));
    return card;
  }
  // (item 108, phase 2) the Poster check on the template (with its prompts, at print size), laid out by the editor's own smart layout on a detached copy
  // (posterLayout): findings are shown; they never stop the saving
  function checkField(el, sc) {
    let R = null, out = null; const again = () => setTimeout(() => { if (out && out.isConnected) out.replaceWith(checkField(el, sc)); }, 0);   // a logo's pixel size is known once it has loaded: checked again then
    try { R = typeof posterLayout === 'function' ? posterLayout(sc, { check: true, again }).rows : null; } catch (e) { R = null; }
    if (!R) return el('span', { hidden: '' });
    const W = R.filter(r => r.level === 'warn');
    return out = field(el, 'Poster check', el('div', { 'data-ptt': 'check' }, [el('p', { class: 'pst-help', text: (W.length ? W.length + ' to look at' : 'Nothing to look at') + ', with the prompts in place of your text, at print size. It never stops you from saving.' }),
      el('ul', { class: 'ptt-why' }, W.slice(0, 8).map(r => el('li', { 'data-kind': r.kind, text: (r.name ? '“' + r.name + '”: ' : '') + r.msg })))]));
  }
  const field = (el, lab, input, help) => el('div', { class: 'pst-f' }, [el('label', { class: 'pst-l', for: input.id || null, text: lab }), el('div', null, [input].concat(help ? [el('p', { class: 'pst-help', text: help })] : []))]);
  const repList = (el, rows, attr) => el('ul', { class: 'pst-rep', 'data-ptt': attr }, rows.map(t => el('li', { text: t })));

  // (polish7) the name Save layout as a template… suggests: the poster's title (its text named "title", its markup read as the editor reads it, cut at a word
  // within 80 characters); '' when there is none or it is still the new poster's prompt (the file name is suggested then, as before)
  function titleName(s) {
    const o = s && Array.isArray(s.objects) ? s.objects.find(q => q && q.type === 'text' && q.name === 'title') : null;
    let t = String(o && typeof o.text === 'string' ? o.text : '');
    // (state 7b) only real markup goes, its marks not its letters: ^{…}, _{…} (CO_{2} → CO2), {#hex|…}, and **…**, *…*, __…__, _…_, ~~…~~, ~…~ around words;
    // a literal _ * ~ ^ inside a word or a number stays ("snake_case_gene_name study", "10^-3 M")
    for (let i = 0; i < 2; i++) t = t.replace(/[\^_]\{([^{}]*)\}/g, '$1').replace(/\{#[0-9a-fA-F]{3,8}\|([^{}]*)\}/g, '$1');   // (and {#hex|colored}; two levels)
    for (let i = 0; i < 2; i++) t = t.replace(/(^|[\s(\[“"'])(\*\*|\*|__|_|~~|~)(?=[^\s*_~])(.*?[^\s*_~])\2(?=$|[\s)\].,;:!?”"'])/g, '$1$3');
    t = t.replace(/\s+/g, ' ').trim();
    if (t.length > 80) { const k = t.lastIndexOf(' ', 80); t = (k > 20 ? t.slice(0, k) : t.slice(0, 80)).replace(/[\s,;:.\u2013\u2014-]+$/, ''); }
    t = plainName(t);
    return !t || /^Title of the poster\b/.test(t) ? '' : t;
  }
  // Save layout as a template… (a poster of the wall: its file name)
  async function saveView(ctx, file) {
    const a = ctx.a, el = a.ui.el, base = String(file).replace(/\.json$/, '');
    const card = shell(ctx, 'tplsave', ctx.wallBack(), 'Save layout as a template', 'The layout of “' + base + '” becomes a template: its page, bands, logos, section boxes, colors and fonts. Your text, plots, tables and pictures stay in the poster and are not copied.');
    const msg = el('p', { class: 'pst-msg', role: 'alert', 'data-ptt': 'msg' }); card.appendChild(msg);
    let C = null, title = '';
    try {
      const r = await fetch(String(file).split('/').map(encodeURIComponent).join('/'), { cache: 'no-store' }); if (!r.ok) throw new Error('the file could not be read');
      const t = await r.text(); let s = JSON.parse(t); s = readStrictFig(s); title = titleName(s); await embedPics(s); C = cut(s);
    } catch (e) { if (ctx.view() === 'tplsave') { msg.textContent = 'This poster cannot become a template: ' + String(e && e.message || e) + '.'; card.appendChild(el('div', { class: 'pst-btns' }, [el('button', { type: 'button', 'data-ptt': 'cancel', text: 'Back to the posters', onclick: () => ctx.showWall() })])); } return; }
    if (ctx.view() !== 'tplsave' || !ctx.root()) return;
    const name = el('input', { type: 'text', id: 'pttName', 'data-ptt': 'name', maxlength: '80', autocomplete: 'off', value: title || (base + ' layout').slice(0, 80) });
    const go = el('button', { type: 'button', class: 'primary', 'data-ptt': 'save', text: 'Save template' });
    async function doSave() {
      msg.textContent = ''; const n = plainName(name.value); if (!n) { msg.textContent = 'Give the template a name.'; name.focus(); return; }
      go.disabled = true;
      try { const p = await save(a, n, TX.apply(C.scene)); toast('Template saved: “' + n + '”'); await ctx.showTpls({ focus: p }); }
      catch (e) { msg.textContent = 'Could not save the template: ' + String(e && e.message || e); }
      finally { go.disabled = false; }
    }
    const TX = textsField(el, C);
    go.onclick = doSave; name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doSave(); } });
    card.insertBefore(el('div', { class: 'pst-f-wrap' }, [el('div', { class: 'ptt-big' }, [sheetOf(el, C.scene, 150), repList(el, report(C.scene, C), 'report')]), TX.el, checkField(el, C.scene), field(el, 'Template name', name, 'Templates are files in your SiliCoDraw folder (lab/poster-layouts). Send the file to share the layout.')]), msg);
    card.appendChild(el('div', { class: 'pst-btns' }, [go, el('button', { type: 'button', 'data-ptt': 'cancel', text: 'Cancel', onclick: () => ctx.showWall() })]));
    name.focus(); name.select();
  }

  // New poster from a template
  function startView(ctx, path, tpl) {
    const a = ctx.a, el = a.ui.el, sc = tpl.scene, p = posterOf(sc) || {}, z = posterSize(sc);
    const card = shell(ctx, 'tplnew', ctx.tplBack(), 'New poster from “' + tpl.name + '”', 'The poster starts with the template’s page, bands, logos and section boxes, each with a short prompt. It is an ordinary poster: place your plots, tables and figures in it as in any other.');
    const txt = (id, ph, dw) => el('input', { type: 'text', id, 'data-ptt': dw, placeholder: ph, maxlength: '600', autocomplete: 'off' });
    const title = txt('pttTitle', 'Title of the poster: one line that states the main finding', 'title'), authors = txt('pttAuthors', 'First Author^{1}, Second Author^{2}', 'authors'), affil = txt('pttAffil', '^{1}Department, University, City   ^{2}Institute, City', 'affil');
    const name = txt('pttFile', 'poster', 'file'); name.maxLength = 80;
    let typed = false; const suggest = () => { const t = String(title.value || '').toLowerCase().replace(/\^\{[^}]*\}|[*_~^{}]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), k = t.lastIndexOf('-', 40), c = t.length <= 40 ? t : k > 0 ? t.slice(0, k) : t.slice(0, 40); return 'poster-' + (c.replace(/-+$/, '') || slugOf(tpl.name)); };
    name.value = suggest(); title.addEventListener('input', () => { if (!typed) name.value = suggest(); }); name.addEventListener('input', () => { typed = true; });
    const msg = el('p', { class: 'pst-msg', role: 'alert', 'data-ptt': 'msg' }), go = el('button', { type: 'button', class: 'primary', 'data-ptt': 'create', text: 'Create poster' });
    const sum = el('p', { class: 'pst-sum', 'data-ptt': 'summary', text: (z.mm ? z.name + ': prints ' + mmIn(z.mm, z.hmm, z.inch) : sc.w + ' × ' + sc.h + ' px') + ' · ' + plural(p.cols || 1, 'column') + ' · ' + plural((p.sections || []).length, 'section') + ' · ' + (p.smart && p.smart.on ? 'smart layout' : 'manual layout') + '. Change the print size afterwards on the poster’s Page panel, as for any poster.' });
    async function create() {
      msg.textContent = '';
      const n = cleanName(name.value); if (!n) { msg.textContent = 'Give the poster a file name of letters, digits, - or _.'; name.focus(); return; }
      go.disabled = true;
      try {
        const taken = new Set(); for (const s of ['', 'archive', 'trash']) ((await listFiles(s)) || []).forEach(x => taken.add(x.name.toLowerCase()));
        if (taken.has(n.toLowerCase())) { msg.textContent = '“' + n.replace(/\.json$/, '') + '” is taken already (by a figure, in Archive or in Trash). Pick another name.'; name.focus(); return; }
        const s = start(tpl, { title: title.value, authors: authors.value, affil: affil.value });
        if (!s || !posterOf(s)) { msg.textContent = 'The poster could not be made (its settings did not read back).'; return; }
        const r = await fetch(encodeURIComponent(n), { method: 'POST', body: JSON.stringify(s) }).catch(() => null);
        if (!r || !r.ok) { msg.textContent = 'Could not create the file: ' + STILL_UP; return; }
        try { a.bus.emit('posters:made', { file: n }); } catch (e) { /* none */ }
        toastNext('Poster made from the template “' + tpl.name + '”');
        openFile(n);
      } finally { go.disabled = false; }
    }
    go.onclick = create;
    for (const i of [title, authors, affil, name]) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
    // (round 3, finding 2) a line the template does not have is not offered as if it worked
    const hasLine = nm => sc.objects.some(q => q && q.type === 'text' && String(q.name || '').toLowerCase() === nm), noLine = (inp, w) => { inp.disabled = true; inp.placeholder = ''; inp.dataset.pttNone = ''; return 'This template has no ' + w + ' line: what would be typed here has no place in it. Add one in the poster.'; };
    const hA = hasLine('authors') ? 'Mark affiliations with ^{1}, ^{2}: they print as superscripts.' : noLine(authors, 'authors'), hF = hasLine('affiliations') ? null : noLine(affil, 'affiliations'), hT = hasLine('title') ? null : noLine(title, 'title');
    card.append(el('div', { class: 'ptt-big' }, [sheetOf(el, sc, 150)]), field(el, 'Title', title, hT), field(el, 'Authors', authors, hA), field(el, 'Affiliations', affil, hF), field(el, 'File name', name), sum, msg,
      el('div', { class: 'pst-btns' }, [go, el('button', { type: 'button', 'data-ptt': 'cancel', text: 'Cancel', onclick: () => ctx.showTpls() })]));
    title.focus();
  }

  // Import a template file…: read here, in this browser; cut and read strictly; the user names it and adds it
  function pickImport(ctx) {
    const root = ctx.root(); if (!root) return; let i = root.querySelector('input[data-ptt="input"]');
    if (!i) { i = ctx.a.ui.el('input', { type: 'file', accept: '.json,application/json', hidden: '', 'data-ptt': 'input', 'aria-label': 'Poster template file' }); root.appendChild(i); }
    i.value = ''; i.onchange = () => { const f = i.files && i.files[0]; if (f) importView(ctx, f); }; i.click();
  }
  async function importView(ctx, file) {
    const a = ctx.a, el = a.ui.el;
    const card = shell(ctx, 'tplimp', ctx.tplBack(), 'Import a poster template', 'The file is read here, in this browser; nothing is sent anywhere. A template carries layout only: anything else in the file is left out and named below.');
    const msg = el('p', { class: 'pst-msg', role: 'alert', 'data-ptt': 'msg' });
    card.append(field(el, 'File', el('span', { class: 'pst-file', 'data-ptt': 'file', text: String(file.name || 'template.json').slice(0, 120) })), msg);
    const fail = t => { msg.textContent = t; card.appendChild(el('div', { class: 'pst-btns' }, [el('button', { type: 'button', 'data-ptt': 'cancel', text: 'Back to my templates', onclick: () => ctx.showTpls() })])); };
    let T;
    try { if (file.size > MAX_BYTES) throw new Error('the file is larger than 8 MB'); T = readTpl(await file.text()); }
    catch (e) { if (ctx.view() === 'tplimp') fail('“' + String(file.name || 'This file').slice(0, 80) + '” cannot be imported: ' + String(e && e.message || e) + '.'); return; }
    if (ctx.view() !== 'tplimp' || !ctx.root()) return;
    const have = new Set((await list(a)).filter(x => x.tpl).map(x => x.tpl.name.toLowerCase()));
    if (ctx.view() !== 'tplimp' || !ctx.root()) return;
    let nm = T.tpl.name, k = 2; while (have.has(nm.toLowerCase())) nm = T.tpl.name.slice(0, 74) + ' (' + k++ + ')';
    const name = el('input', { type: 'text', id: 'pttImpName', 'data-ptt': 'name', maxlength: '80', autocomplete: 'off', value: nm });
    const go = el('button', { type: 'button', class: 'primary', 'data-ptt': 'add', text: 'Add to my templates' });
    async function add() {
      msg.textContent = ''; const n = plainName(name.value); if (!n) { msg.textContent = 'Give the template a name.'; name.focus(); return; }
      go.disabled = true;
      try { const p = await save(a, n, TX.apply(T.tpl.scene), T.tpl.from); toast('Template added: “' + n + '”'); await ctx.showTpls({ focus: p }); }
      catch (e) { msg.textContent = 'Could not add the template: ' + String(e && e.message || e); }
      finally { go.disabled = false; }
    }
    go.onclick = add; name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    const rows = report(T.tpl.scene, T.tpl.cut).filter(r => !/^Left out:/.test(r)), TX = textsField(el, T.tpl.cut);
    card.insertBefore(el('div', { class: 'pst-f-wrap' }, [el('div', { class: 'ptt-big' }, [sheetOf(el, T.tpl.scene, 150), repList(el, rows, 'report')]), TX.el].concat(T.why.length ? [field(el, 'Changed on reading', el('ul', { class: 'ptt-why', 'data-ptt': 'why' }, T.why.map(t => el('li', { text: t }))))] : [], [field(el, 'Template name', name)])), msg);
    card.appendChild(el('div', { class: 'pst-btns' }, [go, el('button', { type: 'button', 'data-ptt': 'cancel', text: 'Cancel', onclick: () => ctx.showTpls() })]));
    go.focus({ preventScroll: true });
  }

  const pure = { cut, report, wrap, readTpl, start, slugOf, plainName, leaveOut, DIR, FORMAT };
  if (document.currentScript) document.currentScript.sdtPart = { CSS, wallView, saveView, startView, importView, pickImport, list, save, exportTpl, pure };
})();
