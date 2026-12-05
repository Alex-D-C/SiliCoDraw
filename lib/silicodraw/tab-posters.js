/* SiliCoDraw's own code (MIT License). The Posters tab (item 38), first usable slice (2026-11-29).
   A poster is a figure file of poster size, edited in the figure editor itself with every tool it has. Its file has the top-level field
   `poster` (the editor reads it strictly: posterRead in figure-editor.html); a figure without it is no poster. This tab is where posters
   are found and started:
   - the wall: every figure file with the poster field, each card drawn at its true size relative to the others, beside the outline of a
     person 1.7 m tall; Open opens the poster in the editor; Rename, Duplicate and Move to trash are the editor's own figure functions;
   - New poster: a size from the editor's own poster presets (A0, A1 and the US boards), portrait or landscape, 2 to 5 columns, the title,
     authors and affiliations. It starts from the editor's A0 template (3 columns portrait, 4 landscape) or from plain columns of section
     boxes in the template's look, writes the figure file and opens it. Smart layout is the default (item 56): the editor reads the new poster's
     sections when it first opens and from then on fits every box to its content, in the order set in the Poster panel's Sections list.
   The Poster panel (the size, the Poster check, the print export) is the editor's own, so it works on a poster also without this tab. */
(function () {
  'use strict';
  let api = null, root = null, W = null, view = 'wall', gone = false;
  let FL = null;   // the wall's list (the loader's ui.figureFiles: every figure file with the poster field, kept by modified time and size)
  const files = a => FL || (FL = a.ui.figureFiles({ test: t => /"poster"\s*:/.test(t), read: infoOf }));
  const base = n => String(n).replace(/\.json$/, '');

  /* ---------- sizes: the editor's poster presets, as families with their orientations ---------- */
  function sizes() {
    const gi = EXPORT_SIZES.findIndex(g => g[0] === 'Poster'); if (gi < 0) return [];
    const out = [];
    EXPORT_SIZES[gi][3].forEach((e, j) => {
      const it = { key: gi + '.' + j, name: e[0], w: e[1], h: e[2], inch: e[4] === 'in' }, a = Math.min(it.w, it.h), b = Math.max(it.w, it.h);
      const o = Math.abs(it.w - it.h) < .5 ? 'square' : it.h > it.w ? 'portrait' : 'landscape';
      let f = out.find(x => Math.abs(x.a - a) < .5 && Math.abs(x.b - b) < .5);
      if (!f) { f = { a, b, inch: it.inch, label: it.name.replace(/ (portrait|landscape|square|wide)$/, '') }; out.push(f); f.id = 'f' + out.length; }
      if (!f[o]) f[o] = it;
    });
    for (const f of out) f.text = f.label + (f.inch ? '' : ' (' + Math.round(f.a) + ' × ' + Math.round(f.b) + ' mm)') + (f.square ? ', square' : !f.portrait ? ', wide' : '');
    return out;
  }
  const entryOf = (f, orient) => f && (f[orient] || f.portrait || f.landscape || f.square) || null;
  const orientOf = e => Math.abs(e.w - e.h) < .5 ? 'square' : e.h > e.w ? 'portrait' : 'landscape';
  // the editor's A0 template fits only A0 with 3 columns (portrait) or 4 (landscape)
  const tplFits = (e, cols) => !!e && /^A0 /.test(e.name) && (orientOf(e) === 'portrait' ? cols === 3 : orientOf(e) === 'landscape' && cols === 4);

  /* ---------- the scaffold: a new poster as a figure ---------- */
  const ROLE = { introduction: 'intro', methods: 'methods', results: 'results', 'results (continued)': 'results', discussion: 'discussion', conclusions: 'concl', 'take-home message': 'take-home', references: 'refs', contact: 'contact', acknowledgments: 'ack' };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  // which sections go into which column, and how tall each is (a share of its column)
  const PLAN = {
    2: [['intro', 'methods', 'concl'], ['results', 'take', 'refs', 'contact']],
    3: [['intro', 'methods', 'take'], ['results'], ['results2', 'concl', 'refs', 'contact']],
    4: [['intro', 'methods'], ['results'], ['results2', 'concl'], ['take', 'refs', 'contact']],
    5: [['intro', 'methods'], ['results'], ['results2'], ['concl', 'take'], ['refs', 'contact']]
  };
  const SEC = {
    intro: ['Introduction', 1, 'Why this question matters, in two or three plain sentences.\n\nWhat was known, and the gap this work fills. End with the question or the hypothesis.'],
    methods: ['Methods', 1.1, 'Who or what was studied, how many, and the main measurements.\n\nOne line per step.'],
    results: ['Results', 3, 'Each result: one figure and one sentence that says what it shows. Place your plots and tables here: make them in the editor or in a tab of Home, then place them in this poster.'],
    results2: ['Results (continued)', 1.6, 'A further result, or a model that ties the results together.'],
    concl: ['Conclusions', .9, '• First main conclusion, stated plainly\n• Second conclusion or implication\n• What comes next'],
    take: ['Take-home message', .7, '**One sentence with the main result.**'],
    refs: ['References', .7, 'Cite with Add citation… (the Cite button), then Insert reference list… puts the list here.'],
    contact: ['Contact', .6, 'name@lab.example\nPaper: link']
  };
  function plain(e, cols, sc0) {
    const K = 72 / 25.4, PW = Math.ceil(e.w * K), PH = Math.floor(e.h * K);   // 1 px of the page prints as 1 pt: the font sizes are the printed ones (the height rounded down, so the print width is the sheet's own)
    const s = { version: SCENE_VERSION, w: PW, h: PH, bg: '#ffffff', objects: [] }; let n = 0;
    const o = (type, p) => { const x = Object.assign({ id: 'o' + (++n), type, x: 0, y: 0, s: 1, r: 0 }, JSON.parse(JSON.stringify(DEF[type])), p); s.objects.push(x); return x; };
    const A = '#34497a', B = '#e3955a', C = '#5fae8b', M = 60, G = 50, cw = Math.floor((PW - 2 * M - (cols - 1) * G) / cols), cx = i => M + cw / 2 + i * (cw + G), band = 520, top = band + 60, bot = PH - 90;
    const logos = PW >= 2000, tw = logos ? PW - 760 : PW - 2 * M - 40;
    o('box', { x: PW / 2, y: band / 2, w: PW, h: band, rx: 0, fill: A, stroke: 'none', sw: 0, name: 'title band' });
    o('text', { x: PW / 2, y: 150, text: 'Title of the poster: one line that states the main finding', size: 88, weight: '700', color: '#ffffff', boxW: tw, name: 'title' });
    o('text', { x: PW / 2, y: 350, text: 'First Author^{1}, Second Author^{2}, Last Author^{1,2}', size: 40, color: '#e5e9f5', boxW: tw, name: 'authors' });
    o('text', { x: PW / 2, y: 428, text: '^{1}Department, University, City, Country   ^{2}Institute, City, Country', size: 36, color: '#c9d2ea', boxW: tw, name: 'affiliations' });
    if (logos) [M + 130, PW - M - 130].forEach((x, i) => o('box', { x, y: band / 2, w: 240, h: 240, rx: 20, fill: '#ffffff', stroke: '#c7cfe6', sw: 2, dash: true, text: 'Logo', size: 30, color: '#9ca3af', anchor: 'middle', valign: 'middle', grow: false, name: 'logo ' + (i + 1) }));
    const plan = PLAN[cols] || PLAN[3];
    plan.forEach((col, i) => {
      const sum = col.reduce((a, k) => a + SEC[k][1], 0), room = bot - top - (col.length - 1) * G; let y = top;
      for (const k of col) {
        const [title, wt, text] = SEC[k], h = Math.round(room * wt / sum), p = { x: cx(i), y: y + h / 2, w: cw, h, rx: 18, fill: '#f6f7fb', stroke: '#dfe4ee', sw: 2, title, titleSize: 40, titleFill: A, text, size: 28, pad: 30, grow: false, name: title.toLowerCase() };
        if (k === 'take') Object.assign(p, { fill: '#fff4e8', stroke: '#f2cfae', titleFill: B, size: 36, valign: 'middle' });
        if (k === 'concl') p.titleFill = C;
        if (k === 'refs') p.size = 26;
        o('box', p);
        if (k === 'contact') { const q = Math.floor(Math.min(220, h - 40 * 1.9 - 50, cw * .38)); if (q >= 80) o('qr', { x: cx(i) + cw / 2 - 25 - q / 2, y: y + h - 25 - q / 2, size: q, name: 'QR code: paper / contact' }); }   // (bottom right, beside the two short lines)
        y += h + G;
      }
    });
    s.objects.push(Object.assign(creditObj(PW, PH), { size: 26, y: PH - 30 }));
    const p = exportPreset(e.key, false, PH / PW); s.exportSize = e.key; s.exportMm = p.mm; s.exportDpi = p.dpi;
    return s;
  }
  // the scene of a new poster: {start: 'template' | 'columns', family, orient, cols, title, authors, affil} -> a figure (read as a file is)
  function build(o) {
    const e = entryOf(o.family, o.orient), cols = Math.max(2, Math.min(5, o.cols | 0 || 3));
    const tpl = o.start === 'template' && tplFits(e, cols);
    const s = tpl ? newTemplate(orientOf(e) === 'portrait' ? 'posterA0p' : 'posterA0l') : plain(e, cols);
    const put = (nm, t) => { const x = s.objects.find(q => q.type === 'text' && q.name === nm); if (x && String(t || '').trim()) x.text = String(t).trim().slice(0, 2000); };
    put('title', o.title); put('authors', o.authors); put('affiliations', o.affil);
    const title = s.objects.find(q => q.type === 'text' && q.name === 'title'); if (title && !title.boxW && String(o.title || '').trim()) title.boxW = s.w - 760;   // (the template's own title has no wrap width: a typed title wraps)
    // the poster's settings: its columns, the template's gaps and margins in mm, and which box holds which section
    const mmPx = s.exportMm / s.w, M = 60, G = 50, cw = Math.floor((s.w - 2 * M - (cols - 1) * G) / cols), ids = new Set(), sections = [];
    for (const b of s.objects) {
      if (b.type !== 'box' || !b.title) continue;
      const role = ROLE[String(b.title).toLowerCase()] || 'other'; let id = role, i = 2; while (ids.has(id)) id = role + '-' + i++; ids.add(id);
      sections.push({ id, role, el: b.id, col: Math.max(0, Math.min(cols - 1, Math.round((b.x - M - cw / 2) / (cw + G)))) });
    }
    s.poster = { v: 1, cols, style: 'boxes', gapMm: Math.round(G * mmPx * 10) / 10, marginMm: Math.round(M * mmPx * 10) / 10, sections, made: today() };
    // (item 56) smart layout: the editor reads the sections' content and lays the poster out when it first opens (pstOpened); manual: placed as built
    if (o.layout === 'smart') s.poster.smart = { on: true, plan: 'classic', flow: 'balanced', fill: 'last' };
    return tplRead(s);
  }

  /* ---------- the wall's list: every figure file with the poster field (read by the loader's ui.figureFiles: a file without "poster" in it is not parsed) ---------- */
  const infoOf = sc => { if (!sc || !posterOf(sc)) return null; const z = posterSize(sc); return { sc, z, w: sc.w, h: sc.h, nv: !!nvMark(sc), cols: posterOf(sc).cols || 0 }; };
  function cardOf(info) {
    const z = info.z;
    return { tag: info.nv ? 'Named version' : z.name,
      tagTitle: (z.mm ? 'Prints ' + mmIn(z.mm, z.hmm, z.inch) : 'No print size set') + (info.cols ? ' · ' + info.cols + ' columns' : ''),
      no: info.nv ? ['rename'] : [], preview: (pv, el) => preview(pv, el, info) };
  }
  // the card's picture: a stretch of wall 3.2 m wide and 1.8 m tall, the poster at its true size on it (its bottom 0.5 m above the floor), and a person 1.7 m tall
  const WALL_MM = [3200, 1800], PERSON = '<circle cx="22" cy="11" r="9"/><path d="M8 82V36a10 10 0 0 1 10-10h8a10 10 0 0 1 10 10v46"/><path d="M15 50v116M29 50v116M15 104h14"/>';
  function preview(pv, el, info) {
    pv.classList.add('pst-pv');
    const z = info.z, mw = z.mm || 0, mh = z.hmm || 0, wall = el('span', { class: 'pst-wall', 'data-pst-wall': '' });
    const man = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); man.setAttribute('viewBox', '0 0 44 170'); man.setAttribute('class', 'pst-man'); man.innerHTML = PERSON;   // (our own constant drawing)
    const sheet = el('span', { class: 'pst-sheet', 'data-pst-sheet': '' });
    let w = 0, h = 0;
    if (mw > 0 && mh > 0 && mw <= WALL_MM[0] * .78 && mh + 500 <= WALL_MM[1]) { w = mw / WALL_MM[0] * 100; h = mh / WALL_MM[1] * 100; Object.assign(sheet.style, { width: w + '%', height: h + '%', left: (20 + (78 - w) / 2) + '%', bottom: (500 / WALL_MM[1] * 100) + '%' }); wall.append(man); }
    else { const a = info.w / info.h, bw = Math.min(90, 80 * a * 9 / 16); Object.assign(sheet.style, { width: bw + '%', height: (bw / a * 16 / 9) + '%', left: ((100 - bw) / 2) + '%', bottom: '8%' }); }   // no print size, or larger than the stretch of wall: drawn alone
    sheet.dataset.mm = mw ? Math.round(mw) + 'x' + Math.round(mh) : '';
    wall.append(el('span', { class: 'pst-floor' }), sheet, el('span', { class: 'pst-cap', text: mw ? mmIn(mw, mh, z.inch) : info.w + ' × ' + info.h + ' px' })); pv.appendChild(wall);
    try { const pw = 160, ph = Math.max(1, Math.round(pw * info.h / info.w)); hmThumbPaint(sheet, { svg: sceneSvg(info.sc, pw, ph) }); } catch (e) { sheet.textContent = ''; }
  }
  const CSS = `
.sdw .hmc .hmth.sdw-pv.pst-pv{padding:0}
.pst-wall{position:absolute;inset:0;display:block}
.pst-floor{position:absolute;left:4%;right:4%;bottom:6%;border-top:1px solid var(--line-strong)}
.pst-man{position:absolute;left:5%;bottom:6%;height:88%;width:auto;fill:none;stroke:var(--faint);stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.pst-cap{position:absolute;right:7px;top:5px;font-size:10px;line-height:1.2;color:var(--muted)}
.pst-sheet{position:absolute;display:block;background:#fff;box-shadow:0 0 0 1px var(--line-strong),0 2px 6px rgba(0,0,0,.18);margin-bottom:-6%}
.pst-wiz{max-width:760px;display:flex;flex-direction:column;gap:12px}
.pst-card{border:1px solid var(--line);background:var(--panel);border-radius:10px;padding:16px 20px;display:flex;flex-direction:column;gap:10px}
.pst-card h2{font-size:16px;margin:0;color:var(--ink)}
.pst-f{display:grid;grid-template-columns:150px minmax(0,1fr);gap:4px 12px;align-items:center;font-size:13.5px}
.pst-f>.pst-l{color:var(--ink-2)}
.pst-f input[type=text],.pst-f select{height:30px;padding:0 8px;border:1px solid var(--line-strong);border-radius:6px;background:var(--field);color:var(--ink);font:inherit;font-size:13.5px;box-sizing:border-box;width:100%;max-width:440px;min-width:0}
.pst-f input[type=text]:focus,.pst-f select:focus{outline:2px solid var(--focus);outline-offset:0;border-color:var(--accent)}
.pst-ch{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center}
.pst-ch label{display:inline-flex;gap:6px;align-items:center}
.pst-ch label.off{opacity:.55}
.pst-help{font-size:12.5px;color:var(--muted);line-height:1.45;margin:0}
.pst-sum{font-size:13px;color:var(--ink);padding:8px 12px;border:1px solid var(--accent-line);background:var(--accent-soft);border-radius:8px}
.pst-msg:empty{display:none}
.pst-msg{color:var(--danger-ink);font-size:13px}
.pst-btns{display:flex;flex-wrap:wrap;gap:8px}
html.phone .pst-f{grid-template-columns:minmax(0,1fr)}
html.phone .pst-f>.pst-l{margin-top:6px}
`;

  /* ---------- the wall's actions (Open, Rename, Duplicate, Move to trash, the trash): the editor's own figure functions, through the loader's ui.figureWall ---------- */

  /* ---------- the views ---------- */
  function makeWall() {
    return api.ui.figureWall({
      key: 'posters', noun: 'poster', nouns: 'posters', title: 'Posters',
      empty: { title: 'No posters yet', text: 'A poster is a figure of poster size: you edit it in the figure editor with every tool there, and its Page panel checks it for print. New poster starts one from a size, columns and your title.' },
      news: [{ label: 'New poster', act: 'new-poster', title: 'Start a poster: its size, orientation, columns and title', run: () => showWizard() }],
      files: files(api), card: cardOf
    });
  }
  function showWall() {
    view = 'wall'; if (!root) return; root.textContent = '';
    api.place({ view: 'wall', item: '', sub: {} });   // (item 54) a reload comes back to the wall (New poster is a form: not brought back)
    if (!W) W = makeWall();
    root.appendChild(W.el); W.refresh();
  }
  function showWizard() {
    view = 'new'; if (!root) return; const el = api.ui.el; root.textContent = '';
    const F = sizes(), st = { fam: F[0], orient: 'portrait', cols: 3, start: 'template', layout: 'smart' };
    const field = (lab, input, help) => el('div', { class: 'pst-f' }, [el('label', { class: 'pst-l', for: input.id || null, text: lab }), el('div', null, [input].concat(help ? [el('p', { class: 'pst-help', text: help })] : []))]);
    const size = el('select', { id: 'pstSize', 'data-pw': 'size', 'aria-label': 'Size' }, F.map(f => el('option', { value: f.id, text: f.text })));
    const orient = el('div', { class: 'pst-ch', role: 'radiogroup', 'aria-label': 'Orientation', 'data-pw': 'orient' });
    const cols = el('select', { id: 'pstCols', 'data-pw': 'cols', 'aria-label': 'Columns' }, [2, 3, 4, 5].map(n => el('option', { value: String(n), text: n + ' columns' })));
    const start = el('div', { class: 'pst-ch', role: 'radiogroup', 'aria-label': 'Start from', 'data-pw': 'start' });
    const layout = el('div', { class: 'pst-ch', role: 'radiogroup', 'aria-label': 'Layout', 'data-pw': 'layout' });
    const txt = (id, ph, dw) => el('input', { type: 'text', id, 'data-pw': dw, placeholder: ph, maxlength: '600', autocomplete: 'off' });
    const title = txt('pstTitle', 'Title of the poster: one line that states the main finding', 'title'), authors = txt('pstAuthors', 'First Author^{1}, Second Author^{2}', 'authors'), affil = txt('pstAffil', '^{1}Department, University, City   ^{2}Institute, City', 'affil');
    const name = txt('pstName', 'poster', 'name'); name.maxLength = 80;
    const sum = el('p', { class: 'pst-sum', 'data-pw': 'summary', 'aria-live': 'polite' }), msg = el('p', { class: 'pst-msg', role: 'alert', 'data-pw': 'msg' });
    const go = el('button', { type: 'button', class: 'primary', 'data-pw': 'create', text: 'Create poster' });
    const radio = (box, nm, v, text, on, off) => { const i = el('input', { type: 'radio', name: nm, value: v }); i.checked = on; i.disabled = !!off; box.appendChild(el('label', { class: off ? 'off' : null }, [i, text])); return i; };
    let nameTyped = false;
    function draw(...a) { return api && root ? api.ui.redraw(root, () => drawInPlace(...a)) : drawInPlace(...a); }   // (item 75) drawn again in place: every scroll and the focus stay
    function drawInPlace() {
      const f = st.fam; orient.textContent = '';
      const os = ['portrait', 'landscape', 'square'].filter(o => f[o]); if (!f[st.orient]) st.orient = os[0];
      for (const o of os) radio(orient, 'pstOr', o, o === 'square' ? 'Square' : o === 'portrait' ? 'Portrait' : f.portrait ? 'Landscape' : 'Wide (landscape)', st.orient === o).onchange = () => { st.orient = o; if (st.cols === 3 && o === 'landscape' || st.cols === 4 && o === 'portrait') st.cols = o === 'landscape' ? 4 : 3; draw(); };
      cols.value = String(st.cols);
      const e = entryOf(f, st.orient), fits = tplFits(e, st.cols); if (!fits) st.start = 'columns';
      start.textContent = '';
      radio(start, 'pstSt', 'template', 'The editor’s A0 template, with example text and charts', st.start === 'template', !fits).onchange = () => { st.start = 'template'; draw(); };
      radio(start, 'pstSt', 'columns', 'Plain columns of section boxes', st.start === 'columns').onchange = () => { st.start = 'columns'; draw(); };
      const K = 72 / 25.4;
      layout.textContent = '';
      radio(layout, 'pstLay', 'smart', 'Smart: boxes fit their content and keep your order', st.layout === 'smart').onchange = () => { st.layout = 'smart'; draw(); };
      radio(layout, 'pstLay', 'manual', 'Manual: you place every box', st.layout === 'manual').onchange = () => { st.layout = 'manual'; draw(); };
      sum.textContent = e.name + ': prints ' + mmIn(e.w, e.h, e.inch) + (e.inch ? ' (' + mmIn(e.w, e.h, false) + ')' : '') + ' · ' + st.cols + ' columns · page ' + (st.start === 'template' && fits ? (orientOf(e) === 'portrait' ? '2400 × 3393' : '3393 × 2400') : Math.ceil(e.w * K) + ' × ' + Math.floor(e.h * K)) + ' px, body text 28 pt · ' + (st.layout === 'smart' ? 'smart layout' : 'manual layout') + (fits ? '' : ' · The template is made for A0 with 3 columns (portrait) or 4 (landscape); this size starts from plain columns.');
      if (!nameTyped) name.value = suggest();
    }
    const suggest = () => { const t = String(title.value || '').toLowerCase().replace(/\^\{[^}]*\}|[*_~^{}]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, ''); return 'poster-' + (t || entryOf(st.fam, st.orient).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+$/, '')); };
    size.onchange = () => { st.fam = F.find(f => f.id === size.value) || F[0]; draw(); };
    cols.onchange = () => { st.cols = +cols.value || 3; draw(); };
    title.addEventListener('input', () => { if (!nameTyped) name.value = suggest(); });
    name.addEventListener('input', () => { nameTyped = true; });
    async function create() {
      msg.textContent = '';
      const n = cleanName(name.value); if (!n) { msg.textContent = 'Give the poster a file name of letters, digits, - or _.'; name.focus(); return; }
      go.disabled = true;
      try {
        const taken = new Set(); for (const sc of ['', 'archive', 'trash']) ((await listFiles(sc)) || []).forEach(x => taken.add(x.name.toLowerCase()));
        if (taken.has(n.toLowerCase())) { msg.textContent = '“' + base(n) + '” is taken already (by a figure, in Archive or in Trash). Pick another name.'; name.focus(); return; }
        const s = build({ start: st.start, layout: st.layout, family: st.fam, orient: st.orient, cols: st.cols, title: title.value, authors: authors.value, affil: affil.value });
        if (!s || !posterOf(s)) { msg.textContent = 'The poster could not be made (its settings did not read back).'; return; }
        const r = await fetch(encodeURIComponent(n), { method: 'POST', body: JSON.stringify(s) }).catch(() => null);
        if (!r || !r.ok) { msg.textContent = 'Could not create the file: ' + STILL_UP; return; }
        try { api.bus.emit('posters:made', { file: n }); } catch (e) { /* none */ }
        openFile(n);
      } finally { go.disabled = false; }
    }
    go.onclick = create;
    for (const i of [title, authors, affil, name]) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
    const back = W ? W.back(() => showWall()) : el('button', { type: 'button', text: '← All posters', onclick: () => showWall() });
    root.appendChild(el('div', { class: 'pst-wiz', 'data-pst-view': 'new' }, [back,
      el('div', { class: 'pst-card' }, [el('h2', { text: 'New poster' }),
        el('p', { class: 'pst-help', text: 'A poster is a figure file of poster size: it opens in the figure editor, where you place text, plots, tables, icons and pictures freely. Check your conference’s poster instructions: sizes differ and SiliCoDraw does not know them. The sizes here are the editor’s presets, not a standard.' }),
        field('Size', size), field('Orientation', orient), field('Columns', cols), field('Start from', start), field('Layout', layout, 'Smart layout rearranges the whole poster as you write and when you change the order of its sections. You can switch between smart and manual at any time on the poster’s Page panel.'),
        field('Title', title), field('Authors', authors, 'Mark affiliations with ^{1}, ^{2}: they print as superscripts.'), field('Affiliations', affil), field('File name', name),
        sum, msg, el('div', { class: 'pst-btns' }, [go, el('button', { type: 'button', 'data-pw': 'cancel', text: 'Cancel', onclick: () => showWall() })])])]));
    draw(); size.focus();
  }

  /* ---------- the selfTest (tabs-check.html?tab=posters): the sizes, the scaffolds, the field's reader against made-up cases, the wall ---------- */
  async function selfTest(a) {
    const out = [], step = (name, pass, got) => out.push({ name, pass: !!pass, got: pass ? undefined : got });
    const F = sizes();
    step('the sizes are the editor’s poster presets (A0, A1, US 36 × 48 in with both orientations, 44 × 44 in square, 72 × 36 in wide)', F.length === 5 && F.filter(f => f.portrait && f.landscape).length === 3 && F.some(f => f.square) && F.some(f => !f.portrait && f.landscape), F.map(f => f.text));
    // every size and column count: the page has the sheet's shape, the field reads back clean, every section box lies on the page and no two overlap, text prints at 24 pt or more
    const bad = [];
    for (const f of F) for (const orient of ['portrait', 'landscape', 'square']) { if (!f[orient]) continue; for (const cols of [2, 3, 4, 5]) for (const start of ['template', 'columns']) {
      if (start === 'template' && !tplFits(f[orient], cols)) continue;
      const s = build({ start, family: f, orient, cols, title: 'Made-up title ' + cols, authors: 'A. Made-Up^{1}', affil: '^{1}Made-up Institute' }), tag = f[orient].name + ' ' + cols + ' ' + start;
      if (!s) { bad.push(tag + ': no scene'); continue; }
      const pv = posterOf(s), R = readFig(JSON.stringify(s), 'strict'), rows = R.report.rows.filter(r => r.field === 'poster');
      if (!pv || rows.length || JSON.stringify(R.scene.poster) !== JSON.stringify(pv)) bad.push(tag + ': the field does not read back clean ' + JSON.stringify(rows).slice(0, 200));
      if (sheetGap(s)) bad.push(tag + ': the page is not the sheet’s shape');
      if (s.exportSize !== f[orient].key) bad.push(tag + ': print size ' + s.exportSize);
      const k = s.exportMm / 25.4 * 72 / s.w, boxes = s.objects.filter(o => o.type === 'box' && o.title);
      if (boxes.length < 5 || pv.sections.length !== boxes.length) bad.push(tag + ': ' + boxes.length + ' section boxes, ' + pv.sections.length + ' in the field');
      for (const b of boxes) { if (b.x - b.w / 2 < 0 || b.x + b.w / 2 > s.w || b.y - b.h / 2 < 0 || b.y + b.h / 2 > s.h) bad.push(tag + ': ' + b.title + ' off the page'); if (b.size * k < 23.5) bad.push(tag + ': ' + b.title + ' text ' + (b.size * k).toFixed(1) + ' pt'); }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const p = boxes[i], q = boxes[j]; if (Math.abs(p.x - q.x) < (p.w + q.w) / 2 - 1 && Math.abs(p.y - q.y) < (p.h + q.h) / 2 - 1) bad.push(tag + ': ' + p.title + ' overlaps ' + q.title); }
      if (cols !== pv.cols || pv.sections.some(x => x.col >= cols)) bad.push(tag + ': columns ' + pv.cols);
    } }
    step('every size, orientation, column count and start: the sheet’s shape, a clean field, section boxes on the page and apart, text at 24 pt or more', !bad.length, bad.slice(0, 8));
    // the field's reader against the made-up cases of the reference file (each: the input, and what must come out, or null)
    let cases = null; try { cases = await a.testRef('posters/poster-field-cases.json', 'json'); } catch (e) { step('the reference file posters/poster-field-cases.json is served', false, String(e && e.message || e)); }
    if (cases) {
      const fails = [];
      for (const c of cases.cases || []) { const [x, why] = posterRead(c.in); if (JSON.stringify(x) !== JSON.stringify(c.out) || (c.rows != null && why.length !== c.rows)) fails.push({ name: c.name, got: x, rows: why }); }
      step('the poster field’s reader: ' + (cases.cases || []).length + ' made-up cases come out as the reference file says (cleaned, or refused)', (cases.cases || []).length >= 10 && !fails.length, fails.slice(0, 4));
      // and through the editor's own read of a whole file: nothing of a crafted field reaches the figure unchecked
      const file = { version: 4, w: 2384, h: 3370, bg: '#ffffff', objects: [], exportSize: '7.0', poster: cases.crafted };
      const R = readFig(JSON.stringify(file), 'strict');
      step('a crafted file: the read report names the poster field, the figure keeps only the cleaned settings', R.report.rows.some(r => r.field === 'poster') && JSON.stringify(R.scene.poster) === JSON.stringify(cases.craftedOut), { rows: R.report.rows.filter(r => r.field === 'poster').map(r => r.why), poster: R.scene.poster });
    }
    const plainFig = { version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 't1', type: 'text', x: 100, y: 100, text: 'Made-up', size: 20 }] }, R0 = readFig(JSON.stringify(plainFig), 'strict');
    step('a figure without the field is unchanged by the reader and is no poster', !('poster' in R0.scene) && !posterOf(R0.scene) && !R0.report.rows.length, R0.report.rows);
    // the wall: a made-up poster file is listed, a made-up figure without the field is not
    const P1 = 'zz-posters-selftest-poster.json', P2 = 'zz-posters-selftest-plain.json';
    try {
      const sc = build({ start: 'columns', family: F[1] || F[0], orient: 'portrait', cols: 3, title: 'Made-up self-test poster' });
      await fetch(P1, { method: 'POST', body: JSON.stringify(sc) }); await fetch(P2, { method: 'POST', body: JSON.stringify(plainFig) });
      const L = (await files(a).scan('')).map(x => x.f.name);
      step('the wall lists a figure with the poster field and not one without it', L.includes(P1) && !L.includes(P2), L);
    } catch (e) { step('the wall’s list ran', false, String(e && e.message || e)); }
    finally { for (const n of [P1, P2]) { await fetch('api/move?file=' + encodeURIComponent(n) + '&from=&to=trash', { method: 'POST' }).catch(() => {}); await fetch('api/delete?file=' + encodeURIComponent(n), { method: 'POST' }).catch(() => {}); files(a).forget(n); } }
    // (item 60) the My things pane's part: it loads, and builds its pane in a box of its own (the kinds of the tabs this copy has)
    try {
      const host = document.createElement('div'), c = await thingsPane(a, host), kinds = [...host.querySelectorAll('.pth-k')].map(d => d.dataset.kind);
      const want = ['plots', 'figures', 'tables', 'schedule', 'refs', 'icons'].filter(k => ({ plots: 'workspace', tables: 'tables', schedule: 'schedule' })[k] ? a.has(({ plots: 'workspace', tables: 'tables', schedule: 'schedule' })[k]) : true);
      step('the My things part loads and builds its pane: a search box and one group per kind whose tab is here (' + want.join(', ') + ')', !!c && typeof c.place === 'function' && !!host.querySelector('input.pth-q') && kinds.join() === want.join(), { kinds, want });
    } catch (e) { step('the My things part loads', false, String(e && e.message || e)); }
    // (item 83) figures placed live: the part's pure steps on made-up figures (no file is read: a made-up reader stands in)
    try {
      const F = await figs(a), U = F.pure, fig = (srcs, extra) => ({ version: 4, w: 400, h: 300, bg: '#ffffff', objects: srcs.map((s, i) => ({ id: 'p' + i, type: 'custom', x: 100, y: 100, s: 1, r: 0, w: 10, h: 10, svg: '<rect width="10" height="10"/>', source: s })).concat(extra || []) });
      const files = { 'zz-a.json': fig(['zz-b.json']), 'zz-b.json': fig(['zz-c.json']), 'zz-c.json': fig([]), 'zz-loop.json': fig(['zz-host.json']), 'zz-l1.json': fig(['zz-l2.json']), 'zz-l2.json': fig(['zz-l1.json']),
        'zz-d1.json': fig(['zz-d2.json']), 'zz-d2.json': fig(['zz-d3.json']), 'zz-d3.json': fig(['zz-d4.json']), 'zz-d4.json': fig(['zz-d5.json']), 'zz-d5.json': fig([]) };
      const read = async n => files[n] ? { sc: files[n] } : { why: 'missing' }, ch = async n => U.chainOf(n, 'zz-host.json', read);
      const got = { a: await ch('zz-a.json'), loop: await ch('zz-loop.json'), cyc: await ch('zz-l1.json'), deep: await ch('zz-d1.json'), d4: await ch('zz-d2.json'), miss: await ch('zz-none.json'), self: await ch('zz-host.json') };
      step('placed figures: a chain of three is fine, one that holds the poster or a figure that holds itself is a loop, more than ' + PFG_DEPTH + ' levels is too deep, a missing file is no loop', got.a === '' && got.loop === 'loop' && got.cyc === 'loop' && got.deep === 'deep' && got.d4 === '' && got.miss === '' && got.self === 'loop', got);
      const crafted = { version: 4, w: 400, h: 300, bg: '#ffffff', objects: [{ id: 't1', type: 'text', x: 50, y: 50, text: 'zz <script>alert(1)</script> made up', size: 20 }, { id: 'c1', type: 'custom', x: 100, y: 100, s: 1, r: 0, w: 50, h: 50, svg: '<image href="https://example.invalid/x.png" width="9" height="9"/><rect width="9" height="9" style="fill:url(https://example.invalid/f)"/>' }] };
      const d = await U.drawingOf(a, readStrictFig(crafted));
      step('placed figures: a crafted figure\'s drawing keeps its text as text and nothing that runs or reaches the network; it carries the version mark', !!d && d.svg.includes(U.MARK) && !/<script|onload|example\.invalid|https?:/i.test(d.svg) && /made up/.test(d.svg) && d.w === 400 && d.h === 300, d && d.svg.slice(0, 300));
      const ph = U.placeholder({ w: 800, h: 600 }, 'loop');
      step('placed figures: the placeholder of a loop is a plain box of the size it had, with one line and no file name, and its own mark', U.verOf(ph.svg) === 'loop' && ph.w === 800 && ph.h === 600 && /would contain itself/.test(ph.svg) && !/\.json/.test(ph.svg), ph.svg.slice(0, 300));
    } catch (e) { step('the placed figures part loads', false, String(e && e.message || e)); }
    return out;
  }

  /* ---------- (item 60) My things: the pane beside a poster in the editor (the editor asks for it through the loader's use('posters')) ----------
     Its part, tab-posters-things.js, lists the user's things by kind and places them through each kind's own tab (their provides: things, place). */
  let THINGS = null;
  async function thingsPane(a, host, hooks) {   // hooks: {placed(id)}: the editor is told what a click placed (item 63: the box waiting for a figure takes it)
    if (!host || !host.appendChild) throw new Error('no place for the pane');
    if (!THINGS) { const s = await a.loadScript('things'); THINGS = s && s.sdtPart; if (typeof THINGS !== 'function') { THINGS = null; throw new Error('the My things part did not load'); } }
    return THINGS(a, host, hooks);
  }
  /* ---------- (item 83) figures placed live: its part tab-posters-figs.js (My things' Figures kind, and following the placed figures of the open figure) ---------- */
  let FIGS = null;
  async function figs(a) {
    if (!FIGS) { const s = await a.loadScript('figs'); FIGS = s && s.sdtPart; if (!FIGS || typeof FIGS.sync !== 'function') { FIGS = null; throw new Error('the placed figures part did not load'); } }
    return FIGS;
  }
  const figThings = async a => (await figs(a)).things(a);
  const figPlace = async (a, name, opt) => (await figs(a)).place(a, name, opt);
  const figChoose = async (a, id) => (await figs(a)).choose(a, id);   // (item 83 follow-up) "Choose its file…" on a placement that lost its file
  const figKeep = async (a, id) => (await figs(a)).keepSize(a, id);   // (item 83 follow-up) "Keep its print size"
  // the loader calls these for a figure that holds a placed figure (its link fields): as it opens or changes ('opened', 'changed'), after "Update from my
  // files" ('confirmed'), and when a figure it is drawn from was saved in another window (onFile with path = that figure's name)
  async function onFigure(a, info) { const w = info && info.what; if (w === 'opened' || w === 'changed' || w === 'confirmed') await (await figs(a)).sync(a, w); }
  async function onFile(a, m) { if (m && typeof m.path === 'string' && figLinkOk(m.path)) await (await figs(a)).sync(a, m.kind === 'figure-renamed' ? 'renamed' : 'file', m.path); }
  let figOff = null, renOff = null;   // while this tab is open, the loader leaves following to it: a figure saved in another window, a figure renamed (item 83 follow-up)
  const holds = name => objsAll(scene).some(o => pfgSrc(o) === name);   // (every slide of a presentation: item 83 follow-up)

  SiliCoDrawTabs.register({
    key: 'posters', title: 'Posters',
    notYet: 'Not here yet: a head and a foot strip laid out for you (logos, sponsors, QR code), sections that span columns, a reference box made for you at your first citation, a poster from a document, a placed figure edited in place (it opens in its own file), bleed and crop marks, an A4 proof, a flash talk and a handout.',
    mount(r, a) {
      api = a; root = r; gone = false;
      if (figOff) figOff(); if (renOff) renOff();
      figOff = a.bus.on('figure:changed', (m, i) => { if (i && i.remote && m && typeof m.file === 'string' && m.file !== FILE && figLinkOk(m.file) && holds(m.file)) onFile(a, { path: m.file }).catch(e => console.warn(e)); });
      renOff = a.bus.on('figure:renamed', (m, i) => { if (m && typeof m.from === 'string' && m.from !== FILE && figLinkOk(m.from) && holds(m.from)) Promise.resolve(i && i.remote ? SiliCoDrawTabs.links.read() : null).then(() => onFile(a, { path: m.from, kind: 'figure-renamed' })).catch(e => console.warn(e)); });
      api.ui.style('posters', CSS);
      if (view === 'new') showWizard(); else showWall();
    },
    show() { if (view === 'wall' && W) W.refresh(); },
    unmount() { if (figOff) { figOff(); figOff = null; } if (renOff) { renOff(); renOff = null; } gone = true; if (W) W.destroy(); W = null; root = null; api = null; view = 'wall'; },
    selfTest,
    onFigure, onFile,
    provides: { thingsPane, things: figThings, place: figPlace, figureChoose: figChoose, figureKeepSize: figKeep }   // (item 60) the editor's My things pane beside a poster; (item 83) its Figures kind: other figure files, placed live
  });
  void gone;
})();
