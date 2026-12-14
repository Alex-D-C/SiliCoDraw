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
   - From a PowerPoint template… (item 99), or a .pptx dropped on the wall: a poster template made in PowerPoint becomes a new poster with its
     page size, background, title band, logos, section headers, body text, picture frames, colors and fonts (the nearest of the editor's own),
     in smart layout when its layout fits, else as plain placed elements. Its part tab-posters-pptx.js reads the file; a report says what
     became what before Create poster writes anything.
   The Poster panel (the size, the Poster check, the print export) is the editor's own, so it works on a poster also without this tab. */
(function () {
  'use strict';
  let api = null, root = null, W = null, view = 'wall', gone = false;
  let wizUntouched = () => false;   // (polish 2026-12-07) set by the New poster form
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
    const A = '#34497a', M = 60, G = 50, cw = Math.floor((PW - 2 * M - (cols - 1) * G) / cols), cx = i => M + cw / 2 + i * (cw + G), band = 520, top = band + 60, bot = PH - 90;
    const logos = PW >= 2000, tw = logos ? PW - 760 : PW - 2 * M - 40;
    o('box', { x: PW / 2, y: band / 2, w: PW, h: band, rx: 0, fill: A, stroke: 'none', sw: 0, name: 'title band' });
    o('text', { x: PW / 2, y: 150, text: 'Title of the poster: one line that states the main finding', size: 88, weight: '700', color: '#ffffff', boxW: tw, name: 'title' });
    o('text', { x: PW / 2, y: 350, text: 'First Author^{1}, Second Author^{2}, Last Author^{1,2}', size: 40, color: '#e5e9f5', boxW: tw, name: 'authors' });
    o('text', { x: PW / 2, y: 428, text: '^{1}Department, University, City, Country   ^{2}Institute, City, Country', size: 36, color: '#c9d2ea', boxW: tw, name: 'affiliations' });
    if (logos) [M + 130, PW - M - 130].forEach((x, i) => o('box', { x, y: band / 2, w: 240, h: 240, rx: 20, fill: '#ffffff', stroke: '#c7cfe6', sw: 2, dash: true, text: 'Logo', size: 30, color: '#6b7280', anchor: 'middle', valign: 'middle', grow: false, name: 'logo ' + (i + 1) }));
    const plan = PLAN[cols] || PLAN[3];
    // (bugpp) one header size for every box, as large as fits the column (40 at most, never under the 24 pt a poster needs): at 40 a 5-column poster's
    // "Results (continued)" ran out of its box over the next column (still too wide at 24 on an A1 with 5 columns: the Poster check names it)
    const hw = Math.max(...plan.flat().map(k => textW(SEC[k][0], 40, 700))), ts = Math.max(24, Math.min(40, Math.floor(40 * (cw - 60) / hw)));
    plan.forEach((col, i) => {
      const sum = col.reduce((a, k) => a + SEC[k][1], 0), room = bot - top - (col.length - 1) * G; let y = top;
      for (const k of col) {
        const [title, wt, text] = SEC[k], h = Math.round(room * wt / sum), p = { x: cx(i), y: y + h / 2, w: cw, h, rx: 18, fill: '#f6f7fb', stroke: '#dfe4ee', sw: 2, title, titleSize: ts, titleFill: A, text, size: 28, pad: 30, grow: false, name: title.toLowerCase() };
        if (k === 'take') Object.assign(p, { fill: '#fff4e8', stroke: '#f2cfae', titleFill: '#c0712f', size: 36, valign: 'middle' });
        if (k === 'concl') p.titleFill = '#3f9170';
        if (k === 'refs') p.size = 26;
        o('box', p);
        if (k === 'contact') { const q = Math.floor(Math.min(220, h - ts * 1.9 - 50, cw * .38)); if (q >= 80) o('qr', { x: cx(i) + cw / 2 - 25 - q / 2, y: y + h - 25 - q / 2, size: q, name: 'QR code: paper / contact' }); }   // (bottom right, beside the two short lines)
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
.pst-f{display:grid;grid-template-columns:150px minmax(0,1fr);gap:4px 12px;align-items:start;font-size:13.5px}
.pst-f>.pst-l{color:var(--ink-2);padding-top:6px}   /* (rel16) each label beside the first line of its field (Layout sat beside its help text, Start from between its two choices) */
.pst-f .pst-ch{min-height:30px}
.pst-f input[type=text],.pst-f input[type=number],.pst-f select{height:30px;padding:0 8px;border:1px solid var(--line-strong);border-radius:6px;background:var(--field);color:var(--ink);font:inherit;font-size:13.5px;box-sizing:border-box;width:100%;max-width:440px;min-width:0}
.pst-f input[type=text]:focus,.pst-f input[type=number]:focus,.pst-f select:focus{outline:2px solid var(--focus);outline-offset:0;border-color:var(--accent)}
.pst-f input[type=number]{width:84px;padding:0 4px 0 8px}   /* (item 108) the template builder's sizes; a color swatch the same height as a field */
.pst-f input[type=color]{width:44px;height:30px;padding:2px;border:1px solid var(--line-strong);border-radius:6px;background:var(--field);box-sizing:border-box}
.pst-ch{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center}
.pst-ch label{display:inline-flex;gap:6px;align-items:center}
.pst-ch label.off{opacity:.55}
.pst-help{font-size:12.5px;color:var(--muted);line-height:1.45;margin:0}
.pst-sum{font-size:13px;color:var(--ink);padding:8px 12px;border:1px solid var(--accent-line);background:var(--accent-soft);border-radius:8px}
.pst-msg:empty{display:none}
.pst-msg{color:var(--danger-ink);font-size:13px}
.pst-btns{display:flex;flex-wrap:wrap;gap:8px}
.pst-rep{margin:0;padding:0 0 0 18px;font-size:13px;line-height:1.45;color:var(--ink);display:flex;flex-direction:column;gap:4px}
.pst-rep li{overflow-wrap:anywhere}
.pst-f-wrap{display:flex;flex-direction:column;gap:10px}
.pst-file{font-size:13.5px;color:var(--ink);overflow-wrap:anywhere}
#home.dropping[data-drop=pptx]::after{content:'Drop to make a poster from the PowerPoint template'}
html.phone .pst-f{grid-template-columns:minmax(0,1fr)}
html.phone .pst-f>.pst-l{margin-top:6px;padding-top:0}
html.phone .pst-ch label{min-height:40px}   /* (phone round) a choice is tapped: a 40 px line (20) */
`;

  /* ---------- the wall's actions (Open, Rename, Duplicate, Move to trash, the trash): the editor's own figure functions, through the loader's ui.figureWall ---------- */

  /* ---------- the views ---------- */
  function makeWall() {
    return api.ui.figureWall({
      key: 'posters', noun: 'poster', nouns: 'posters', title: 'Posters',
      empty: { title: 'No posters yet', text: 'A poster is a figure of poster size: you edit it in the figure editor with every tool there, and its Page panel checks it for print. New poster starts one from a size, columns and your title.' },
      news: [{ label: 'New poster', act: 'new-poster', title: 'Start a poster: its size, orientation, columns and title', run: () => showWizard() },
        { label: 'From a PowerPoint template…', act: 'pptx-template', title: 'Make a poster from a poster template made in PowerPoint (.pptx or .potx): its size, colors, title band, logos and sections', run: () => pickPptx() },
        { label: 'From my template…', act: 'my-template', title: 'Start a poster from one of your own poster templates, or manage them (rename, duplicate, export, import)', run: () => showTpls({ first: true }) }],   // (item 108)
      more: [{ label: 'Save layout as a template…', run: it => showTplSave(it.id), when: it => it.tag !== 'Named version' }],   // (item 108) a poster's layout becomes a template file
      files: files(api), card: cardOf
    });
  }
  function showWall(first) {
    view = 'wall'; if (!root) return; root.textContent = '';
    api.place({ view: 'wall', item: '', sub: {} });   // (item 54) a reload comes back to the wall (New poster is a form: not brought back)
    if (!W) W = makeWall();
    root.appendChild(W.el); W.refresh(); if (!first) refocus(root, 'posters');
  }
  // (polish6) back on a wall from a form or a sub-wall (Cancel, ← All posters, after a template form): the button that was clicked is gone, so the focus fell
  // to the page; it goes to the wall's first card, else its first New card or button (only when it was lost: a click elsewhere meanwhile keeps its place).
  // Never on the first showing (the tab opened, a reload, From my template… from the wall): there Space or Enter must not open a card
  function refocus(r, of) {
    setTimeout(() => { const a = document.activeElement; if (!r || !r.isConnected || a && a !== document.body && a.isConnected) return;
      const vis = x => x && x.getClientRects().length, q = s => [...r.querySelectorAll(s)].find(vis);
      const b = q('[data-wall-of="' + of + '"] .hmc[data-wall-id]') || q('[data-wall-new]') || q('[data-wall-newb]'); if (b) b.focus({ preventScroll: true }); }, 80);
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
      radio(start, 'pstSt', 'template', 'The editor’s A0 template, with example text and charts' + (fits ? '' : ' (only for A0 with 3 columns, or 4 in landscape)'), st.start === 'template', !fits).onchange = () => { st.start = 'template'; draw(); };
      radio(start, 'pstSt', 'columns', 'Plain columns of section boxes', st.start === 'columns').onchange = () => { st.start = 'columns'; draw(); };
      const K = 72 / 25.4;
      layout.textContent = '';
      radio(layout, 'pstLay', 'smart', 'Smart: boxes fit their content and keep your order', st.layout === 'smart').onchange = () => { st.layout = 'smart'; draw(); };
      radio(layout, 'pstLay', 'manual', 'Manual: you place every box', st.layout === 'manual').onchange = () => { st.layout = 'manual'; draw(); };
      sum.textContent = e.name + ': prints ' + mmIn(e.w, e.h, e.inch) + (e.inch ? ' (' + mmIn(e.w, e.h, false) + ')' : '') + ' · ' + st.cols + ' columns · page ' + (st.start === 'template' && fits ? (orientOf(e) === 'portrait' ? '2400 × 3393' : '3393 × 2400') : Math.ceil(e.w * K) + ' × ' + Math.floor(e.h * K)) + ' px, body text 28 pt · ' + (st.layout === 'smart' ? 'smart layout' : 'manual layout') + (fits ? '' : ' · The template is made for A0 with 3 columns (portrait) or 4 (landscape); this size starts from plain columns.');
      if (!nameTyped) name.value = suggest();
    }
    // (rel16) a long title is cut at a word, not mid-word
    const suggest = () => { const t = String(title.value || '').toLowerCase().replace(/\^\{[^}]*\}|[*_~^{}]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), k = t.lastIndexOf('-', 40), c = t.length <= 40 ? t : k > 0 ? t.slice(0, k) : t.slice(0, 40); return 'poster-' + (c.replace(/-+$/, '') || entryOf(st.fam, st.orient).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+$/, '')); };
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
    // (polish 2026-12-07) Esc leaves the form for the wall, as Cancel does, unless something was typed in it (then Home's own Esc goes on as before)
    draw(); size.focus();
    const typed0 = [title, authors, affil, name].map(i => i.value);   // (after draw: it fills the file name in)
    wizUntouched = () => view === 'new' && [title, authors, affil, name].every((i, k) => i.value === typed0[k]);
  }

  /* ---------- (item 99) From a PowerPoint template…: the file, a report of what becomes what, the layout, the file name, Create poster ---------- */
  let PPTX = null;
  async function pptxPart(a) {
    if (!PPTX) { const s = await a.loadScript('pptx'); PPTX = s && s.sdtPart; if (!PPTX || typeof PPTX.open !== 'function') { PPTX = null; throw new Error('the PowerPoint part did not load'); } }
    return PPTX;
  }
  const PPTX_RE = /\.(pptx|potx)$/i, PPTX_ACCEPT = '.pptx,.potx,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.presentationml.template';
  function pickPptx() {
    if (!root) return; let i = root.querySelector('input[data-pp="input"]');
    if (!i) { i = api.ui.el('input', { type: 'file', accept: PPTX_ACCEPT, hidden: '', 'data-pp': 'input', 'aria-label': 'PowerPoint template' }); root.appendChild(i); }
    i.value = ''; i.onchange = () => { const f = i.files && i.files[0]; if (f) showImport(f); }; i.click();
  }
  async function showImport(file) {
    view = 'pptx'; if (!root) return; const el = api.ui.el, a = api; root.textContent = '';
    api.place({ view: 'wall', item: '', sub: {} });   // (a form: a reload comes back to the wall)
    const back = W ? W.back(() => showWall()) : el('button', { type: 'button', text: '← All posters', onclick: () => showWall() });
    const card = el('div', { class: 'pst-card', 'data-pp': 'card' }, [el('h2', { text: 'From a PowerPoint template' }), el('p', { class: 'pst-help', text: 'A poster template made in PowerPoint (.pptx or .potx) becomes a poster with its page size, colors, title band, logos and sections. The file is read here, in this browser; nothing is sent anywhere.' })]);
    const msg = el('p', { class: 'pst-msg', role: 'alert', 'data-pp': 'msg' });
    root.appendChild(el('div', { class: 'pst-wiz', 'data-pst-view': 'pptx' }, [back, card]));
    const field = (lab, input, help) => el('div', { class: 'pst-f' }, [el('label', { class: 'pst-l', for: input.id || null, text: lab }), el('div', null, [input].concat(help ? [el('p', { class: 'pst-help', text: help })] : []))]);
    const again = el('button', { type: 'button', 'data-pp': 'choose', text: 'Choose another file…', onclick: () => pickPptx() });
    const fileRow = field('Template', el('div', { class: 'pst-ch' }, [el('span', { class: 'pst-file', 'data-pp': 'file', text: file.name || 'template.pptx' }), again]));
    card.append(fileRow, msg);
    const fail = t => { msg.textContent = t; card.appendChild(el('div', { class: 'pst-btns' }, [el('button', { type: 'button', 'data-pp': 'cancel', text: 'Back to the posters', onclick: () => showWall() })])); };
    if (!PPTX_RE.test(file.name || '')) { fail('“' + (file.name || 'This file') + '” is not a PowerPoint file (.pptx or .potx).'); return; }
    let X, P, R;
    try { X = await pptxPart(a); P = await X.open(a, await file.arrayBuffer(), file.name); R = X.readSlide(P, 0); }
    catch (e) { if (view === 'pptx' && root) fail('Could not read the template: ' + String(e && e.message || e)); return; }
    if (view !== 'pptx' || !root || api !== a) return;
    const st = { layout: R.plan.fit ? 'smart' : 'manual' };
    const slide = el('select', { id: 'pstPpSlide', 'data-pp': 'slide', 'aria-label': 'Slide' }, P.slides.map((x, i) => el('option', { value: String(i), text: x.label })));
    const layout = el('div', { class: 'pst-ch', role: 'radiogroup', 'aria-label': 'Layout', 'data-pp': 'layout' });
    const rep = el('ul', { class: 'pst-rep', 'data-pp': 'report', 'aria-live': 'polite' });
    const stem = String(file.name || 'template').replace(/\.(pptx|potx)$/i, '');
    const name = el('input', { type: 'text', id: 'pstPpName', 'data-pp': 'name', maxlength: '80', autocomplete: 'off', value: (cleanName(/^poster/i.test(stem) ? stem : 'poster-' + stem) || 'poster.json').replace(/\.json$/, '') });
    const go = el('button', { type: 'button', class: 'primary', 'data-pp': 'create', text: 'Create poster' });
    const radio = (v, text, on, off) => { const i = el('input', { type: 'radio', name: 'pstPpLay', value: v }); i.checked = on; i.disabled = !!off; layout.appendChild(el('label', { class: off ? 'off' : null }, [i, text])); return i; };
    function draw() {
      layout.textContent = ''; const fit = R.plan.fit; if (!fit) st.layout = 'manual';
      radio('smart', fit ? 'Smart: sections in the template’s columns, each box fits its content' : 'Smart: not possible for this layout (' + (R.plan.why || 'its parts do not sit in columns') + ')', st.layout === 'smart', !fit).onchange = () => { st.layout = 'smart'; draw(); };
      radio('manual', 'Manual: every part at the template’s exact place and size', st.layout === 'manual').onchange = () => { st.layout = 'manual'; draw(); };
      rep.textContent = ''; const b = R.build(st.layout), c = X.picCheck(P, b);
      const rows = b.report.map(x => x.t);
      if (c.emf) rows.push(c.emf + ' picture' + (c.emf > 1 ? 's are' : ' is') + ' in EMF or WMF, which browsers cannot draw: a dashed frame will mark ' + (c.emf > 1 ? 'their places' : 'its place') + '. In PowerPoint, right-click it → Save as Picture… as PNG or SVG and put that in.');
      if (c.other) rows.push(c.other + ' picture' + (c.other > 1 ? 's' : '') + ' cannot be read (linked, missing or too large): a dashed frame will mark ' + (c.other > 1 ? 'their places' : 'its place') + '.');
      for (const t of rows) rep.appendChild(el('li', { text: t }));
    }
    slide.onchange = () => { try { R = X.readSlide(P, +slide.value || 0); st.layout = R.plan.fit ? 'smart' : 'manual'; msg.textContent = ''; draw(); } catch (e) { msg.textContent = 'Could not read that slide: ' + String(e && e.message || e); } };
    async function create() {
      msg.textContent = '';
      const n = cleanName(name.value); if (!n) { msg.textContent = 'Give the poster a file name of letters, digits, - or _.'; name.focus(); return; }
      go.disabled = true;
      try {
        const taken = new Set(); for (const sc of ['', 'archive', 'trash']) ((await listFiles(sc)) || []).forEach(x => taken.add(x.name.toLowerCase()));
        if (taken.has(n.toLowerCase())) { msg.textContent = '“' + base(n) + '” is taken already (by a figure, in Archive or in Trash). Pick another name.'; name.focus(); return; }
        const b = R.build(st.layout); await X.store(P, b);
        const sc = tplRead(b.scene);
        if (!sc || !posterOf(sc)) { msg.textContent = 'The poster could not be made (its settings did not read back).'; return; }
        const r = await fetch(encodeURIComponent(n), { method: 'POST', body: JSON.stringify(sc) }).catch(() => null);
        if (!r || !r.ok) { msg.textContent = 'Could not create the file: ' + STILL_UP; return; }
        try { api.bus.emit('posters:made', { file: n }); } catch (e) { /* none */ }
        const secs = (posterOf(sc).sections || []).length;
        toastNext('Poster made from ' + (file.name || 'the template') + ': ' + (st.layout === 'smart' && R.plan.fit ? 'smart layout, ' + secs + ' section' + (secs === 1 ? '' : 's') : 'manual layout, every part as placed in the template'));   // (said on the page that opens)
        openFile(n);
      } catch (e) { msg.textContent = 'Could not make the poster: ' + String(e && e.message || e); }
      finally { go.disabled = false; }
    }
    go.onclick = create;
    name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
    card.insertBefore(el('div', { class: 'pst-f-wrap' }, [].concat(P.slides.length > 1 ? [field('Slide', slide, 'The template has ' + P.slides.length + ' slides; one becomes the poster.')] : [], [field('Layout', layout), field('What becomes what', rep), field('File name', name)])), msg);
    card.appendChild(el('div', { class: 'pst-btns' }, [go, el('button', { type: 'button', 'data-pp': 'cancel', text: 'Cancel', onclick: () => showWall() })]));
    draw(); go.focus({ preventScroll: true });
  }

  /* ---------- (item 108) my poster templates: its part tab-posters-tpl.js (a template = an ordinary poster with its content taken out, kept at
     lab/poster-layouts/<name>.json); the views are drawn into this tab's root ---------- */
  let TPL = null, W2 = null;
  async function tplPart(a) {
    if (!TPL) { const s = await a.loadScript('tpl'); TPL = s && s.sdtPart; if (!TPL || typeof TPL.wallView !== 'function') { TPL = null; throw new Error('the poster templates part did not load'); } }
    return TPL;
  }
  function tplCtx(a) {
    return { a, root: () => (api === a ? root : null), view: () => view, setView: v => { view = v; }, showWall: () => showWall(), showTpls: o => showTpls(o),
      wallBack: () => W ? W.back(() => showWall()) : a.ui.el('button', { type: 'button', class: 'sdw-back', text: '← All posters', onclick: () => showWall() }),
      tplBack: () => W2 ? W2.back(() => showTpls()) : a.ui.el('button', { type: 'button', class: 'sdw-back', text: '← All poster templates', onclick: () => showTpls() }),
      build: o => showBuild(o) };   // (item 108, phase 2) the builder: New template… and Edit layout…
  }
  async function tplGo(fn) {
    const a = api; if (!a || !root) return;
    let X; try { X = await tplPart(a); } catch (e) { toast('Poster templates could not be opened: ' + String(e && e.message || e)); return; }
    if (api !== a || !root) return; a.ui.style('posters-tpl', X.CSS); return fn(X, tplCtx(a));
  }
  function showTpls(o) {
    return tplGo(async (X, ctx) => {
      view = 'tpls'; root.textContent = ''; api.place({ view: 'wall', item: '', sub: {} });
      if (!W2) W2 = X.wallView(ctx);
      root.append(ctx.wallBack(), W2.el); await W2.refresh(o && o.focus ? { fresh: [o.focus], focus: o.focus } : undefined); if (!(o && o.first)) refocus(root, 'postertpl');
    });
  }
  const showTplSave = file => tplGo((X, ctx) => X.saveView(ctx, file));
  // (item 108, phase 2) the template builder (its part tab-posters-build.js): o = {path, tpl} (Edit layout…) or {} (New template…: the plain-columns scaffold, 3 columns)
  let BLD = null, BV = null;
  const onUnload = e => { if (root && view === 'tplbuild' && BV && BV.unsaved && BV.unsaved()) { e.preventDefault(); e.returnValue = ''; } };   // (item 108) closing or reloading the window with the builder's changes not saved: the browser asks
  function showBuild(o) {
    return tplGo(async (X, ctx) => {
      const a = ctx.a; if (!BLD) { const s = await a.loadScript('build'); BLD = s && s.sdtPart; if (!BLD || typeof BLD.buildView !== 'function') { BLD = null; toast('The template builder could not be opened'); return; } }
      if (api !== a || !root) return; a.ui.style('posters-build', BLD.CSS);
      const F = sizes(), fam = F.find(f => /^A0\b/.test(f.label)) || F[0];
      let src = o && o.tpl ? o : null;
      if (!src) { try { src = { scene: X.pure.cut(build({ start: 'columns', layout: 'smart', family: fam, orient: 'portrait', cols: 3, title: '' })).scene, name: 'New poster template' }; } catch (e) { toast('The template builder could not start: ' + String(e && e.message || e)); return; } }
      BV = BLD.buildView(Object.assign(ctx, { sizes: () => F, pure: X.pure, save: (n, sc) => X.save(a, n, sc) }), src);
    });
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
      { // (bug round 11) the read cap (60 files) counts along one chain, not across the poster: 70 plain figures and then one that holds a figure are all fine; a figure that holds 70 is still capped
        const F2 = Object.assign({}, files); for (let i = 0; i < 70; i++) F2['zz-p' + i + '.json'] = fig([]); F2['zz-x.json'] = fig(['zz-c.json']); F2['zz-wide.json'] = fig([...Array(70)].map((_, i) => 'zz-p' + i + '.json'));
        let reads = 0; const rf = async n => { reads++; return F2[n] ? { sc: F2[n] } : { why: 'missing' }; }, cache = new Map(), top = U.reader(cache, Infinity, rf), seen = [];
        for (let i = 0; i < 70; i++) { await top('zz-p' + i + '.json'); seen.push(await U.chainOf('zz-p' + i + '.json', 'zz-host.json', U.reader(cache, 0, rf))); }
        await top('zz-x.json'); const x = await U.chainOf('zz-x.json', 'zz-host.json', U.reader(cache, 0, rf)), wide = await U.chainOf('zz-wide.json', 'zz-host.json', U.reader(cache, 0, rf));
        step('placed figures: the read cap counts one chain (70 plain figures then one holding a figure: all fine, each file read once); a figure holding 70 is still capped', seen.every(c => c === '') && x === '' && wide === 'deep' && reads === 73, { x, wide, reads, bad: seen.filter(Boolean).length }); }
      const crafted = { version: 4, w: 400, h: 300, bg: '#ffffff', objects: [{ id: 't1', type: 'text', x: 50, y: 50, text: 'zz <script>alert(1)</script> made up', size: 20 }, { id: 'c1', type: 'custom', x: 100, y: 100, s: 1, r: 0, w: 50, h: 50, svg: '<image href="https://example.invalid/x.png" width="9" height="9"/><rect width="9" height="9" style="fill:url(https://example.invalid/f)"/>' }] };
      const d = await U.drawingOf(a, readStrictFig(crafted));
      step('placed figures: a crafted figure\'s drawing keeps its text as text and nothing that runs or reaches the network; it carries the version mark', !!d && d.svg.includes(U.MARK) && !/<script|onload|example\.invalid|https?:/i.test(d.svg) && /made up/.test(d.svg) && d.w === 400 && d.h === 300, d && d.svg.slice(0, 300));
      const ph = U.placeholder({ w: 800, h: 600 }, 'loop');
      step('placed figures: the placeholder of a loop is a plain box of the size it had, with one line and no file name, and its own mark', U.verOf(ph.svg) === 'loop' && ph.w === 800 && ph.h === 600 && /would contain itself/.test(ph.svg) && !/\.json/.test(ph.svg), ph.svg.slice(0, 300));
    } catch (e) { step('the placed figures part loads', false, String(e && e.message || e)); }
    // (item 99) From a PowerPoint template…: made-up templates written by the part itself, read as a real one would be
    try {
      const X = await pptxPart(a), U = X.pure, A = { editor: a.editor };
      const cv = document.createElement('canvas'); cv.width = 48; cv.height = 48; const g = cv.getContext('2d'); g.fillStyle = '#2f5597'; g.fillRect(0, 0, 48, 48); g.fillStyle = '#ffffff'; g.fillRect(12, 12, 24, 24);
      const png = new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/png'))).arrayBuffer());
      const pk = async (kind, name, tweak) => { const sp = U.madeSpec(kind, png); if (tweak) tweak(sp); return X.open(A, await a.editor.zip.zipStore(U.madeUp(sp)).arrayBuffer(), name || 'made-up-' + kind + '.pptx'); };
      const P = await pk('columns'), R = X.readSlide(P, 0), pl = R.plan, sm = R.build('smart'), sc = sm.scene, pv = sc.poster, rd = readFig(JSON.stringify(sc), 'strict');
      const box = t => sc.objects.find(o => o.type === 'box' && o.title === t);
      step('PowerPoint template, three columns: the page is the template’s (A1 portrait, 594 × 841 mm, 1 px = 1 pt), the title and six headers are found in three columns in their order', Math.abs(sc.w - 594 * 36000 / 12700) < .01 && Math.abs(sc.h - 841 * 36000 / 12700) < .01 && Math.abs(printMmOf(sc) - 594) < .01 && pl.fit && pl.title && /made-up poster title/.test(pl.title.str) && pl.cols.length === 3 && pl.headers.map(h => h.str).join() === 'Introduction,Methods,Results,Discussion,Conclusions,Contact', { w: sc.w, h: sc.h, mm: printMmOf(sc), fit: pl.fit, why: pl.why, headers: pl.headers.map(h => h.str), cols: pl.cols.length });
      step('…the smart poster: one section per header in its column (column breaks keep the template’s columns), margins and gap from the template, its field reads back clean', pv.smart && pv.smart.on && pv.cols === 3 && pv.marginMm === 20 && pv.gapMm === 17 && pv.sections.map(x => x.id + ':' + x.col + (x.brk ? 'b' : '')).join() === 'intro:0,methods:0,results:1b,discussion:2b,concl:2,contact:2' && !rd.report.rows.length, { poster: pv, rows: rd.report.rows });
      step('…each header is its box’s header strip in the template’s colors and font (the header fill, white, Calibri), the text below it is the box’s own text (the slide’s own words where it has them, else the prompt)', !!box('Introduction') && box('Introduction').titleFill === '#c0504d' && box('Introduction').titleColor === '#ffffff' && box('Introduction').font === 'Calibri, Carlito, sans-serif' && /written on the slide itself/.test(box('Introduction').text) && /Body text of the made-up/.test(box('Methods').text) && box('Contact').text === 'name@made-up.example', ['Introduction', 'Methods', 'Contact'].map(t => box(t) && { f: box(t).titleFill, c: box(t).titleColor, font: box(t).font, text: box(t).text }));
      const pc = X.picCheck(P, sm);
      step('…the logo (from the master, its picture readable), the title band, the title and the authors stay in the head; the footer band below; the picture placeholder and the chart become dashed frames in Results; the note on top and the text off the page are left out and named', sc.objects.some(o => o.type === 'image' && o.name === 'logo') && !pc.emf && !pc.other && sc.objects.some(o => o.type === 'text' && o.name === 'title' && o.font === 'Georgia, serif') && sc.objects.some(o => o.type === 'text' && o.name === 'footer text') && sc.objects.filter(o => o.type === 'box' && o.dash).length === 2 && !sc.objects.some(o => /note on top|Beside the slide/.test(o.text || '')) && sm.report.some(r => r.k === 'notes') && sm.report.some(r => r.k === 'off') && sm.report.some(r => r.k === 'charts'), { objs: sc.objects.map(o => o.type + ':' + o.name), report: sm.report.map(r => r.k), pc });
      const mn = R.build('manual').scene, hb = mn.objects.find(o => o.type === 'box' && o.name === 'header: Methods (its box)'), K = 36000 / 12700, cw = (594 - 40 - 34) / 3;
      step('…Manual keeps every part at the template’s exact place and size (the Methods header box within 0.1 px), no smart layout, its field clean', !!hb && Math.abs(hb.x - (20 + cw / 2) * K) < .1 && Math.abs(hb.y - (420 + 9) * K) < .1 && Math.abs(hb.w - cw * K) < .1 && hb.fill === '#c0504d' && !(mn.poster.smart && mn.poster.smart.on) && !readFig(JSON.stringify(mn), 'strict').report.rows.length, hb && { x: hb.x, y: hb.y, w: hb.w, fill: hb.fill });
      const Q = X.readSlide(await pk('unequal'), 0), qs = Q.build('smart');
      const qw = qs.scene.objects.filter(o => o.type === 'box' && /^Made-up header/.test(o.title || '')).map(o => Math.round(o.w)), qc = qs.scene.poster.smart.colW || [];
      step('PowerPoint template, columns of 300 and 200 mm: smart, the columns keep their widths (smart.colW 3 : 2, the boxes as wide as their columns) and the report says so (fuposter)', Q.plan.fit && qs.scene.poster.cols === 2 && qc.length === 2 && Math.abs(qc[0] / qc[1] - 1.5) < .02 && Math.max(...qw) / Math.min(...qw) > 1.4 && qs.report.some(r => r.k === 'cols' && /300 and 200 mm/.test(r.t) && /keeps those widths/.test(r.t)) && !readFig(JSON.stringify(qs.scene), 'strict').report.rows.length, { colW: qc, w: qw, rep: qs.report.map(r => r.t) });
      const H = X.readSlide(await pk('unequal', 'made-up-headline.pptx', sp => sp.layout.filter(o => /^header /.test(o.name || '')).forEach(o => { delete o.fill; o.prompt = 'Part ' + o.ph.idx; o.color = '0B6E4F'; o.font = 'Arial'; o.line = { c: '0B6E4F', w: 3 }; })), 0), hs = H.build('smart'), hm = hs.scene.poster.smart;
      step('PowerPoint template whose headers are Arial with a line and no fill (the text below Calibri): the smart poster keeps the header font and the line (smart.headFont, headLine, headLineC) and the report says so (fuposter)', H.plan.fit && hm.headFont === 'Arial, sans-serif' && hm.headLine > 0 && hm.headLineC === '#0b6e4f' && hs.report.some(r => r.k === 'headers' && /header font \(Arial\)/.test(r.t) && /line under them/.test(r.t)) && !readFig(JSON.stringify(hs.scene), 'strict').report.rows.length, { smart: hm, rep: hs.report.map(r => r.t) });
      const Z = X.readSlide(await pk('across'), 0), zs = Z.build('smart');
      step('PowerPoint template with a header across both columns: no smart layout (the form says why), every part placed as in the template', !Z.plan.fit && /overlap/.test(Z.plan.why) && !(zs.scene.poster.smart && zs.scene.poster.smart.on) && zs.report[1] && /Not a smart layout/.test(zs.report.find(r => r.k === 'layout').t), { why: Z.plan.why, rep: zs.report.map(r => r.t) });
      const T2 = await pk('two'); const s2 = X.readSlide(T2, 1);
      step('a template of two slides: both are offered (each named by its first words) and the second reads on its own (no headers: plain)', T2.slides.length === 2 && /^Slide 2: A second made-up slide/.test(T2.slides[1].label) && !s2.plan.fit, T2.slides.map(x => x.label));
      const bad = [];
      const fails = async (fn, re) => { try { await fn(); bad.push('no error: ' + re); } catch (e) { if (!re.test(String(e && e.message))) bad.push(String(e && e.message)); } };
      await fails(() => X.open(A, new TextEncoder().encode('not a zip at all').buffer, 'x.pptx'), /not a PowerPoint file/);
      await fails(() => X.open(A, new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]).buffer, 'x.ppt'), /older PowerPoint file/);
      await fails(async () => X.open(A, await a.editor.zip.zipStore([{ name: '[Content_Types].xml', data: '<Types/>' }, { name: 'word/document.xml', data: '<w/>' }]).arrayBuffer(), 'x.pptx'), /not a PowerPoint presentation/);
      await fails(async () => X.readSlide(await pk('columns', 'x.pptx', sp => { sp.doctype = true; }), 0), /could not be read/);
      step('files that are not a usable template are refused with a plain sentence: no zip, an old .ppt, a Word file, a slide with a DOCTYPE (no entity is expanded)', !bad.length, bad);
      const nf = [['Arial', '', ''], ['Helvetica Neue', '', ''], ['Times New Roman', '', ''], ['Adobe Garamond Pro', '18', ''], ['Some Sans Light', '34', '020B0300000000000000'], ['Courier New', '', ''], ['Unknown Serif Face', '', '02020603050405020304']].map(([f, p, n]) => U.nearFont(f, p, n));
      step('fonts become the nearest of the editor’s own (by name, else by the font’s class in the file)', nf.join('|') === ['Arial, sans-serif', FONT, 'Times New Roman, serif', 'Georgia, serif', FONT, 'Courier New, Courier, monospace', 'Georgia, serif'].join('|'), nf);
    } catch (e) { step('the PowerPoint part loads and reads made-up templates', false, String(e && e.stack || e).slice(0, 400)); }
    // (item 108) my poster templates: the part's pure steps on made-up posters (no file is written)
    try {
      const X = await tplPart(a), U = X.pure, F2 = sizes();
      const src = build({ start: 'columns', layout: 'smart', family: F2[1] || F2[0], orient: 'portrait', cols: 3, title: 'Made-up title of a made-up poster', authors: 'A. Made-Up^{1}', affil: '^{1}Made-up Institute' });
      const P0 = posterOf(src), b0 = get0 => src.objects.find(o => o.id === get0);
      b0(P0.sections[0].el).text = 'Made-up private words only in this poster.';
      src.objects.push({ id: 'zzt1', type: 'custom', x: 300, y: 300, s: 1, r: 0, w: 50, h: 50, svg: '<rect width="9" height="9"/>', source: 'zz-made-up.json' });
      P0.sections[1].items = [{ el: 'zzt1' }];
      const C = U.cut(src), T = C.scene, PT = posterOf(T), txt = JSON.stringify(T);
      step('poster templates: a made-up 3-column poster cut to a template keeps every section box (no items, a prompt in place of its text), the title band and the prompts, and leaves out its words, the figure placed in a section and the QR code', PT.cols === 3 && PT.sections.length === P0.sections.length && PT.sections.every(x => !('items' in x) && !('autoSum' in x)) && !/Made-up private words|zzt1|Made-up title of a made-up poster/.test(txt) && /Title of the poster/.test(txt) && T.objects.some(o => o.name === 'title band') && C.out.includes('1 drawing or placed figure') && C.out.includes('1 QR code') && !readFig(JSON.stringify(T), 'strict').report.rows.length, { out: C.out, secs: PT.sections, n: T.objects.length });
      const W = U.wrap('Made-up layout', T, 'zz-made-up'), R = U.readTpl(JSON.stringify(W)), S2 = U.start(R.tpl, { title: 'A typed made-up title' });
      step('poster templates: the file reads back as the same template (format 1, its name), and a poster started from it is an ordinary smart poster with the typed title, laid out at first open (no items yet), its field clean', W.silicodraw === 'poster-template' && W.format === 1 && R.tpl.name === 'Made-up layout' && !R.why.length && JSON.stringify(R.tpl.scene.poster) === JSON.stringify(PT) && posterOf(S2) && posterOf(S2).smart.on && posterOf(S2).sections.every(x => !('items' in x)) && S2.objects.some(o => o.name === 'title' && o.text === 'A typed made-up title') && !readFig(JSON.stringify(S2), 'strict').report.rows.length, { why: R.why, name: R.tpl.name });
      { // (review) a section in the head zone does not move the bands' edge, and a title not named "title" (the largest head text) gets the name, so a typed title reaches it
        const h = build({ start: 'columns', layout: 'smart', family: F2[1] || F2[0], orient: 'portrait', cols: 2, title: 'Made-up title two' }), ph = posterOf(h), band = h.objects.find(o => o.name === 'title band'), tt = h.objects.find(o => o.name === 'title');
        tt.name = 'heading'; h.objects.push({ id: 'zzh1', type: 'box', x: band.x, y: band.y, s: 1, r: 0, w: 300, h: 120, title: 'Made-up head box', text: 'zz', grow: false }); ph.sections.push({ id: 'other-9', role: 'other', el: 'zzh1', zone: 'head' });
        const H = U.cut(h).scene, s2 = U.start({ scene: H }, { title: 'A typed made-up title two' });
        step('poster templates: a head-zone section keeps the title band and the title in the template; a title that was not named "title" becomes the title prompt, and a typed title reaches the new poster', H.objects.some(o => o.name === 'title band') && H.objects.some(o => o.id === 'zzh1') && H.objects.some(o => o.name === 'title' && /Title of the poster/.test(o.text)) && s2.objects.some(o => o.name === 'title' && o.text === 'A typed made-up title two'), H.objects.map(o => o.name || o.type)); }
      const bad = [], refuse = (src, re) => { try { U.readTpl(src); bad.push('read: ' + re); } catch (e) { if (!re.test(String(e && e.message))) bad.push(String(e && e.message)); } };
      refuse('not json', /not JSON/); refuse(JSON.stringify({ version: 4, w: 9, h: 9, objects: [] }), /not a SiliCoDraw poster template/); refuse(JSON.stringify(Object.assign({}, W, { format: 2 })), /newer SiliCoDraw/);
      refuse(JSON.stringify(Object.assign({}, W, { scene: { version: 4, w: 900, h: 900, objects: [] } })), /no poster settings/); refuse('x'.repeat(8e6 + 1), /larger than 8 MB/);
      const cr = JSON.parse(JSON.stringify(W)); cr.name = 'zz\u202e<b>made-up</b>\n' + 'x'.repeat(200); cr.scene.objects.push({ id: 'zzi2', type: 'image', x: 50, y: 20, s: 1, r: 0, w: 40, h: 40, src: 'https://example.invalid/p.png' }, { id: 'zzk2', type: 'comment', x: 9, y: 9, text: 'made-up' });
      const RC = U.readTpl(JSON.stringify(cr)), tc = JSON.stringify(RC.tpl.scene);
      step('poster templates: files that are no template are refused with a plain sentence (not JSON, a figure, a newer format, no poster, over 8 MB); a crafted name is plain text of 80 characters at most; a picture from the network and a comment are cut, and the cut is named', !bad.length && RC.tpl.name.length <= 80 && !/[\u202e\n]/.test(RC.tpl.name) && !/example\.invalid|zzk2/.test(tc) && RC.why.some(w => /Left out/.test(w) && /comment/.test(w)), { bad, name: RC.tpl.name, why: RC.why });
      { // (round 3, the review of phase 1) a labeled icon, a box header and an arrow label in the head are listed in full; unnamed authors and affiliations lines become prompts; a full-page background picture is kept as background; a My-icons icon keeps its drawing
        const q = build({ start: 'columns', layout: 'smart', family: F2[1] || F2[0], orient: 'portrait', cols: 3, title: 'Made-up title three', authors: 'Made-up Person A^{1}', affil: '^{1}Made-up Institute of Examples' }), band = q.objects.find(o => o.name === 'title band');
        for (const o of q.objects) if (o.name === 'authors' || o.name === 'affiliations') o.name = '';
        const L0 = 'made.up@example.org, +00 0000 0000, a label longer than sixty characters on purpose, to be listed in full';
        q.objects.unshift({ id: 'zzbg', type: 'image', x: q.w / 2, y: q.h / 2, s: 1, r: 0, w: q.w, h: q.h, src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' });
        q.objects.push({ id: 'zzic', type: 'icon', kind: 'cell', x: band.x - band.w / 2 + 120, y: band.y, s: 1, r: 0, size: 60, c1: '#cfe3f5', c2: '#6f86c8', label: L0, labelSize: 14 }, { id: 'zzbx', type: 'box', x: band.x + band.w / 2 - 260, y: band.y, s: 1, r: 0, w: 220, h: 70, title: 'Contact Made-Up Person, room 000', text: '', grow: false },
          { id: 'zzar', type: 'arrow', x: 0, y: 0, x1: 100, y1: band.y, x2: 300, y2: band.y, s: 1, r: 0, label: 'Made-up arrow note' }, { id: 'zzmy', type: 'icon', kind: 'zzmadeupmine', x: band.x + band.w / 2 - 100, y: band.y, s: 1, r: 0, size: 60, c1: '#cfe3f5', c2: '#6f86c8', label: '', labelSize: 14 });
        q.icons = { zzmadeupmine: { n: 'Made-up mine', svg: '<circle r="40"/>' } };
        const C3 = U.cut(q), T3 = C3.scene, t3 = JSON.stringify(T3), tx = C3.kept.texts, rp = U.report(T3, C3).join(' | ');
        step('poster templates (review of phase 1): every kept band text is listed in full with what it is (an icon label, a box header, an arrow label); unnamed authors and affiliations lines become prompts (none of their words kept); a full-page background picture is kept and named; a My-icons icon keeps its drawing',
          tx.some(x => x.t === L0 && x.what === 'label of an icon') && tx.some(x => x.what === 'header of a box' && /room 000/.test(x.t)) && tx.some(x => x.what === 'label of an arrow') && !/Made-up Person A|Made-up Institute of Examples/.test(t3)
          && T3.objects.some(o => o.name === 'authors') && T3.objects.some(o => o.name === 'affiliations') && T3.objects.some(o => o.id === 'zzbg') && /Kept: the page background picture/.test(rp) && !!(T3.icons && T3.icons.zzmadeupmine) && /icon of My icons: kept with its drawing/.test(rp), JSON.stringify({ n: tx.length, rp }).slice(0, 400));
      }
      { // (fu1210b) two band texts sharing an id (the readers never let that through; cut is given one directly): "leave it out" changes the one ticked, by its place in the list, and ticking both leaves neither's words; other Layers names become neutral
        const d = build({ start: 'columns', layout: 'smart', family: F2[1] || F2[0], orient: 'portrait', cols: 2, title: 'Made-up title four' }), band = d.objects.find(o => o.name === 'title band');
        d.objects.push({ id: 'zzdup', type: 'text', x: band.x - 200, y: band.y + band.h / 2 - 30, s: 1, r: 0, text: 'Made-up first shared words', size: 20, name: 'zz typed layer one' }, { id: 'zzdup', type: 'text', x: band.x + 200, y: band.y + band.h / 2 - 30, s: 1, r: 0, text: 'Made-up second shared words', size: 20, name: 'zz typed layer two' });
        const C4 = U.cut(d), T4 = C4.kept.texts, i1 = T4.findIndex(x => /first shared/.test(x.t)), i2 = T4.findIndex(x => /second shared/.test(x.t));
        const only2 = JSON.stringify(U.leaveOut(C4.scene, T4, new Set([i2]))), both = JSON.stringify(U.leaveOut(C4.scene, T4, new Set([i1, i2])));
        step('poster templates (fu1210b): two band texts sharing an id are both listed; leaving out the second changes only the second, leaving out both keeps neither’s words; typed Layers names become neutral names (“head text”)', i1 >= 0 && i2 >= 0 && /first shared/.test(only2) && !/second shared/.test(only2) && !/first shared|second shared/.test(both) && !/zz typed layer/.test(JSON.stringify(C4.scene)) && C4.scene.objects.filter(o => o.id === 'zzdup').every(o => o.name === 'head text'), { i1, i2, names: C4.scene.objects.filter(o => o.id === 'zzdup').map(o => o.name) });
      }
    } catch (e) { step('the poster templates part loads and cuts made-up posters', false, String(e && e.stack || e).slice(0, 400)); }
    // (item 108, phase 2) the template builder's model and the editor's smart layout and Poster check on a detached copy (no file is written)
    try {
      const X = await tplPart(a), sb = await a.loadScript('build'), BP = sb && sb.sdtPart && sb.sdtPart.pure; if (!BP) throw new Error('the builder part did not load');
      const F3 = sizes(), fam = F3.find(f => /^A0\b/.test(f.label)) || F3[0];
      const T0 = X.pure.cut(build({ start: 'columns', layout: 'smart', family: fam, orient: 'portrait', cols: 3, title: '' })).scene, t0 = JSON.stringify(T0);
      const open0 = JSON.stringify(scene), h0 = hist.length, f0 = fut.length, L0 = posterLayout(T0), n0 = posterOf(T0).sections.length;
      step('template builder: a made-up template is laid out by the editor’s own smart layout on a detached copy (posterLayout): 3 columns, every section box in one, the template passed in, the open figure and its undo untouched, no detached page left', L0.cols.length === 3 && L0.cols.flat().length === n0 && L0.cols.every(c => c.length) && JSON.stringify(T0) === t0 && JSON.stringify(scene) === open0 && hist.length === h0 && fut.length === f0 && !document.querySelector('[data-pst-dx]'), { cols: L0.cols.map(c => c.length) });
      const T1 = JSON.parse(t0); BP.setCols(T1, 2); const sid = BP.addSection(T1, 'discussion'); BP.moveSection(T1, sid, -1);
      const land = fam.landscape, tsz = T1.objects.find(o => o.name === 'title').size; if (land) BP.setPage(T1, land);
      const L1 = posterLayout(T1), order = L1.cols.flat().map(x => x.id);
      step('template builder: 2 columns, a Discussion section added and moved up one place, a landscape page: the layout has 2 columns, Discussion just before the last section, the page wider than tall, the title at its printed size', L1.cols.length === 2 && order.indexOf(sid) === order.length - 2 && (!land || L1.scene.w > L1.scene.h) && L1.scene.objects.find(o => o.name === 'title').size === tsz && posterOf(L1.scene).cols === 2, { order, w: L1.scene.w, h: L1.scene.h });
      const T2 = JSON.parse(t0), q = posterOf(T2), b = T2.objects.find(o => o.id === q.sections[0].el), c = T2.objects.find(o => o.id === q.sections[1].el);
      b.title = 'A made-up header far too long for one narrow column of this poster'; c.size = 6;
      const R2 = posterCheck(undefined, T2);
      step('template builder: the Poster check on a template (detached) names a header wider than its box and text under 24 pt at print size; its rows carry no buttons', R2.some(r => r.kind === 'text' && /wider than its box/.test(r.msg) && r.id === b.id) && R2.some(r => r.kind === 'text' && /under 24 pt/.test(r.msg) && r.id === c.id) && R2.every(r => r.act === null), R2.map(r => r.kind + ': ' + r.msg.slice(0, 60)));
    } catch (e) { step('the template builder part loads and lays out made-up templates', false, String(e && e.stack || e).slice(0, 400)); }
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

  // (item 99) a .pptx or .potx dropped on Home while Posters shows (Home's one drop handler hands it here): the same form as From a PowerPoint template…
  async function pptxDrop(a, file) { if (!file) return false; if (!root) { try { await a.show('posters'); } catch (e) { return false; } } if (!root) return false; showImport(file); return true; }

  SiliCoDrawTabs.register({
    key: 'posters', title: 'Posters',
    notYet: 'Not here yet: in the template builder, fine-tuning a template in the figure editor and a head and a foot strip laid out for you (logos, sponsors, QR code); in a poster, a section that spans two or more columns, a reference box made for you at your first citation, a poster from a document, a placed figure edited in place (it opens in its own file), bleed and crop marks, an A4 proof, a flash talk and a handout.',
    mount(r, a) {
      api = a; root = r; gone = false;
      if (figOff) figOff(); if (renOff) renOff();
      figOff = a.bus.on('figure:changed', (m, i) => { if (i && i.remote && m && typeof m.file === 'string' && m.file !== FILE && figLinkOk(m.file) && holds(m.file)) onFile(a, { path: m.file }).catch(e => console.warn(e)); });
      renOff = a.bus.on('figure:renamed', (m, i) => { if (m && typeof m.from === 'string' && m.from !== FILE && figLinkOk(m.from) && holds(m.from)) Promise.resolve(i && i.remote ? SiliCoDrawTabs.links.read() : null).then(() => onFile(a, { path: m.from, kind: 'figure-renamed' })).catch(e => console.warn(e)); });
      api.ui.style('posters', CSS); addEventListener('beforeunload', onUnload);
      if (view === 'new') showWizard(); else if (view === 'tpls' || view === 'tplbuild') showTpls({ first: true }); else { if (view !== 'wall') view = 'wall'; showWall(true); }   // (item 108: the templates' forms go back to the wall)
    },
    show() { if (view === 'wall' && W) W.refresh(); else if (view === 'tpls' && W2) W2.refresh(); },
    onKey(e) { if (e.key === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey && root && view === 'tplbuild' && BV) { if (!(document.activeElement && document.activeElement.matches && document.activeElement.matches('input[type=text],input[type=number]'))) { BV.leave(); return true; } return false; }   // (item 108, phase 2) Esc in the builder: leave it (asked first when something is not saved)
      if (e.key === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey && root && (wizUntouched() || view === 'tpls' || (view === 'pptx' || view === 'tplsave' || view === 'tplnew' || view === 'tplimp') && !(document.activeElement && document.activeElement.matches && document.activeElement.matches('input[type=text]')))) { if (view === 'tplnew' || view === 'tplimp') showTpls(); else showWall(); setTimeout(() => { const b = root && [...root.querySelectorAll('[data-wall-newb]')].find(x => x.getClientRects().length); if (b) b.focus({ preventScroll: true }); }, 60); return true; } return false; },   // (polish 2026-12-07) Esc on an untouched New poster form: back to the wall
    // (item 108, phase 2) the builder's unsaved changes: Home asks before it leaves the section (another section, Back to the figure, Go to, Esc), the window before it closes or reloads
    unsaved() { const u = root && view === 'tplbuild' && BV && BV.unsaved ? BV.unsaved() : null; return u ? Object.assign({}, u, { discard: () => { BV = null; if (root && view === 'tplbuild') showTpls(); } }) : null; },
    unmount() { removeEventListener('beforeunload', onUnload); if (figOff) { figOff(); figOff = null; } if (renOff) { renOff(); renOff = null; } gone = true; if (W) W.destroy(); W = null; if (W2) W2.destroy(); W2 = null; BV = null; root = null; api = null; view = 'wall'; },
    selfTest,
    onFigure, onFile,
    provides: { thingsPane, things: figThings, place: figPlace, figureChoose: figChoose, figureKeepSize: figKeep, pptxDrop }   // (item 60) the editor's My things pane beside a poster; (item 83) its Figures kind: other figure files, placed live
  });
  void gone;
})();
