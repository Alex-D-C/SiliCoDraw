/* SiliCoDraw's own code (MIT License). The Posters tab's "My things" pane (item 60): beside a poster in the editor, the user's own things by kind,
   to place in the poster with a click (at the first free place) or by dragging them onto it (where they are dropped; in a poster in smart layout,
   into the section under the pointer). Loaded by tab-posters.js (api.loadScript('things')) when the editor asks for the pane.
   - Each kind comes from its own tab, through the loader's api.use(key): that tab's provides `things()` lists them and `place(id, {at})` places one
     (entries with a `group`, such as a data set's several plots, are shown under a foldable row per group with its name and count),
     with the same code as the tab's own "put in the figure" (the same linked element, link token and record of placements). So a placed plot, table
     or schedule picture is the same live thing as everywhere and follows its file. A kind whose tab is not in this copy (api.has) is not shown.
   - Two kinds are the editor's own and need no tab: the reference list of the poster (fig.refList, kept up to date with the citations) and My icons
     (the Add panel's own way of adding one, addObjAt).
   - (item 83) Figures: the user's other plain figure files (not posters or presentations, never the open one), listed and placed by this tab's own
     part tab-posters-figs.js (provides things/place of tab-posters.js). A placed figure is drawn from its file and follows it; it is not edited in
     place (a double-click opens its own file).
   - Text from files is text (api.ui.el, textContent); pictures are the editor's own thumbnails (sceneSvg, shown in a shadow root by hmThumbPaint).
   - The drag carries {kind, id} as 'text/silicodraw-thing'; the editor's canvas takes it (figure-editor.html, pstDrop) and calls place() below. */
(function () {
  'use strict';
  const MIME = 'text/silicodraw-thing';
  const CSS = `
.pth{display:flex;flex-direction:column;gap:8px;font-size:13px;color:var(--ink)}
.pth-q{width:100%;box-sizing:border-box;height:30px;padding:0 8px;border:1px solid var(--line-strong);border-radius:6px;background:var(--field);color:var(--ink);font:inherit;font-size:13px}
.pth-q:focus{outline:2px solid var(--focus);outline-offset:0;border-color:var(--accent)}
.pth-help,.pth-foot,.pth-empty,.pth-none,.pth-msg{margin:0;font-size:12px;line-height:1.4;color:var(--muted)}
.pth-none:empty{display:none}
.pth-k{border-top:1px solid var(--line);padding-top:6px}
.pth-k>summary{cursor:pointer;font-weight:600;font-size:12.5px;color:var(--ink-2);padding:3px 0}
.pth-k>summary:focus-visible{outline:2px solid var(--focus);outline-offset:1px;border-radius:4px}
.pth-n{font-weight:400;color:var(--muted)}
.pth-list{list-style:none;margin:6px 0 4px;padding:0;display:flex;flex-direction:column;gap:4px}
.pth-it{display:grid;grid-template-columns:56px minmax(0,1fr);gap:8px;align-items:center;padding:4px 6px 4px 4px;border:1px solid var(--line);border-radius:8px;background:var(--elev);color:var(--ink);cursor:grab;user-select:none}
.pth-it:hover{background:var(--hover)}
.pth-it:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.pth-it[aria-disabled=true]{opacity:.6;cursor:progress}
.pth-pv{width:56px;height:42px;border-radius:4px;background:#fff;box-shadow:inset 0 0 0 1px var(--line);overflow:hidden;display:flex;align-items:center;justify-content:center;position:relative;color:#64748b}
.pth-pv>svg.pth-gl{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.pth-tx{min-width:0;display:flex;flex-direction:column;gap:1px}
.pth-nm{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pth-sub{font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pth-go{align-self:flex-start;margin-top:6px}
.pth-g{margin:4px 0 0}.pth-g>summary{cursor:pointer;font-size:12px;color:var(--ink-2);padding:2px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pth-g>summary:focus-visible{outline:2px solid var(--focus);outline-offset:1px;border-radius:4px}
.pth-g>.pth-list{margin:4px 0 2px 10px}
`;
  // small drawings for a thing without a picture of its own (our own constant markup)
  const GLYPH = {
    schedule: '<rect x="3.5" y="5" width="17" height="15" rx="1.5"/><path d="M3.5 10h17M7 13.5h6M10 16.5h7"/>',
    refs: '<path d="M6 3h8l4 4v14H6z"/><path d="M9 11h6M9 14h6M9 17h4"/>',
    icons: '<circle cx="12" cy="12" r="8"/><path d="M8.5 13.5a3.5 3.5 0 0 0 7 0"/>',
    plots: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
    tables: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M3 14h18M9 4v16"/>',
    figures: '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><circle cx="9" cy="10" r="1.8"/><path d="M5 17l4.5-4.5 3 3L15 13l4 4"/>'
  };

  function part(a, host, hooks) {
    const el = (t, at, k) => a.ui.el(t, at, k), E = a.editor, has = k => typeof a.has === 'function' && a.has(k);
    a.ui.style('posters-things', CSS);
    const DECK = typeof isDeck === 'function' && isDeck(scene), H = DECK ? 'slide' : 'poster';   // (item 83 follow-up, 2026-12-05) a presentation has this pane too: things go on the slide shown
    const KINDS = [
      { k: 'plots', tab: 'workspace', title: 'Plots', empty: 'No plots yet. Open a data set in Home → Data and choose its groups: its plots are listed here, under the data set.', go: 'Open Home → Data' },
      { k: 'figures', tab: 'posters', title: 'Figures', empty: 'No other figures yet. Make one in the editor (Home → Figures): your plain figures are listed here (not posters or presentations).' },
      { k: 'tables', tab: 'tables', title: 'Tables', empty: 'No tables yet. Make one in Tables, from a data set or typed in.', go: 'Open Tables' },
      { k: 'schedule', tab: 'schedule', title: 'Schedule pictures', empty: 'No experiments yet. Plan one in the Schedule: it goes in as a Gantt chart that follows the schedule.', go: 'Open the Schedule' },
      { k: 'refs', tab: '', title: 'Reference list', empty: 'No references in this ' + (DECK ? 'presentation' : 'poster') + ' yet. Cite with the Cite button in the top bar; the list of what you cite can then go here.' },
      { k: 'icons', tab: '', title: 'My icons', empty: 'No icons of your own yet. Right-click a drawing and choose Save as icon' + (has('iconstudio') ? ', or draw one in Icon studio.' : '.'), go: has('iconstudio') ? 'Open Icon studio' : '', goTab: 'iconstudio' }
    ].filter(K => !K.tab || has(K.tab));   // (a kind whose tab is not in this copy is never offered)
    const S = { q: '', lists: {}, why: {}, busy: false, gen: 0, drawn: {} };
    const sigOf = K => JSON.stringify([S.why[K.k] || '', (S.lists[K.k] || []).map(t => [t.id, t.name, t.sub, t.at, t.group || ''])]);
    const shut = new Set();   // the groups (a data set's plots) folded by the user: kept while the pane is open
    const q = el('input', { type: 'search', class: 'pth-q', placeholder: 'Search my things', 'aria-label': 'Search my things', autocomplete: 'off', 'data-pth': 'search' });
    const groups = el('div', { class: 'pth-groups', 'data-pth': 'groups' }), none = el('p', { class: 'pth-none', role: 'status', 'data-pth': 'none' });
    host.textContent = '';
    host.appendChild(el('div', { class: 'pth', 'data-pth': 'pane' }, [q,
      el('p', { class: 'pth-help', text: 'Click one to place it in this ' + H + ', or drag it onto the ' + H + '. Each stays linked to its own file and follows it.' }),
      groups, none,
      el('p', { class: 'pth-foot', 'data-pth': 'figures', text: 'A placed figure shows its own file and follows it: it is not edited in the ' + H + '. Double-click it to open that figure; when you save it there, the ' + H + ' shows the change.' })]));
    const details = {};
    for (const K of KINDS) {
      const d = el('details', { class: 'pth-k', open: true, 'data-kind': K.k });
      d.appendChild(el('summary', null, [K.title + ' ', el('span', { class: 'pth-n', 'data-pth': 'count' })]));
      d.appendChild(el('div', { class: 'pth-in' }, [el('p', { class: 'pth-msg', text: 'Reading…' })]));
      groups.appendChild(d); details[K.k] = d;
    }
    q.addEventListener('input', () => { S.q = q.value; draw(); });

    /* ---------- the lists ---------- */
    const P = {};   // the tabs' functions (api.use), once each
    async function tabOf(K) { if (!P[K.tab]) { const u = await a.use(K.tab); if (!u || typeof u.things !== 'function' || typeof u.place !== 'function') throw new Error(K.title + ' could not be read in this copy'); P[K.tab] = u; } return P[K.tab]; }
    const figObjs = () => { try { const g = E.fig.get() || {}; return Array.isArray(g.objects) ? g.objects : []; } catch (e) { return []; } };
    function refsThings() {
      let R = []; try { R = E.fig.refs() || []; } catch (e) { R = []; }
      if (!R.length) return [];
      const ids = new Set(R.map(r => r.id)), cited = new Set();
      for (const o of figObjs()) if (o && Array.isArray(o.cite)) for (const c of o.cite) if (ids.has(c)) cited.add(c);
      const n = cited.size;
      return [{ id: n ? 'cited' : 'all', name: 'Reference list', sub: n ? n + (n === 1 ? ' reference cited' : ' references cited') + ' in this ' + (DECK ? 'presentation' : 'poster') : 'all ' + R.length + (R.length === 1 ? ' reference' : ' references') + ' of this ' + (DECK ? 'presentation' : 'poster'), at: '' }];
    }
    function iconsThings() {
      const U = E.icons.USER || {}, I = E.icons.ICONS || {};
      return Object.keys(U).filter(k => I[k]).map(k => {
        let svg = '';
        try { if (typeof DEF !== 'undefined' && DEF.icon) { const o = Object.assign({ id: 'pth-icon', type: 'icon', x: 50, y: 50, s: 1, r: 0 }, JSON.parse(JSON.stringify(DEF.icon)), { kind: k, size: 84, label: '', c1: (I[k].c || [])[0] || DEF.icon.c1, c2: (I[k].c || [])[1] || DEF.icon.c2 }); svg = E.figures.sceneSvg({ version: 4, w: 100, h: 100, bg: '#ffffff', objects: [o] }, 100, 100); } } catch (e) { svg = ''; }
        return { id: k, name: String(U[k].n || I[k].n || k), sub: 'My icons', at: '', preview: svg ? box => (E.figures.hmThumbPaint || hmThumbPaint)(box, { svg }) : null };
      });
    }
    async function load(K) {
      try { S.lists[K.k] = K.tab ? await (await tabOf(K)).things() : K.k === 'refs' ? refsThings() : iconsThings(); S.why[K.k] = ''; }
      catch (e) { S.lists[K.k] = []; S.why[K.k] = 'Could not be read: ' + (e && e.message || e); }
      if (!Array.isArray(S.lists[K.k])) S.lists[K.k] = [];
    }
    async function refresh(keys) {
      const gen = ++S.gen, L = KINDS.filter(K => !keys || keys.includes(K.k));
      for (const K of L) {   // (one kind at a time: a tab's file loads once)
        const was = sigOf(K); await load(K);
        if (gen !== S.gen && keys == null) { soon(L.slice(L.indexOf(K)).map(x => x.k)); return; }   // (a newer read started: it covers only its own kinds, so this one's unread kinds go to it, or they stay at "Reading…" for good)
        if (!S.drawn[K.k] || sigOf(K) !== was) { drawKind(K); S.drawn[K.k] = true; }   // (unchanged: the entries stay, and so does the keyboard focus on one)
      }
      drawNone();
    }

    /* ---------- drawing ---------- */
    const fmt = at => { if (!at) return ''; const t = typeof at === 'number' ? at : Date.parse(at); if (!Number.isFinite(t)) return ''; try { return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return ''; } };
    const glyph = k => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'pth-gl'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = GLYPH[k] || GLYPH.refs; return s; };   // (our own constant drawings)
    const match = t => { const w = S.q.trim().toLowerCase(); return !w || w.split(/\s+/).every(x => (String(t.name || '') + ' ' + String(t.sub || '') + ' ' + String(t.group || '')).toLowerCase().includes(x)); };   // (a plot is found by its own name and by its data set's)
    function entry(K, t) {
      const date = fmt(t.at), pv = el('span', { class: 'pth-pv', 'aria-hidden': 'true' });
      const it = el('div', { class: 'pth-it', role: 'button', tabindex: '0', draggable: 'true', 'data-thing': String(t.id), 'data-kind': K.k,
        title: 'Place “' + t.name + '” in this ' + H + ' (click), or drag it onto the ' + H }, [pv,
        el('span', { class: 'pth-tx' }, [el('span', { class: 'pth-nm', text: String(t.name) }), el('span', { class: 'pth-sub', text: [t.sub, date].filter(Boolean).join(' · ') })])]);
      let drawn = false; if (typeof t.preview === 'function') try { t.preview(pv); drawn = true; } catch (e) { drawn = false; }
      if (!drawn) pv.appendChild(glyph(K.k));
      const go = () => place(K.k, String(t.id)).then(r => { if (r && r.id && hooks && typeof hooks.placed === 'function') hooks.placed(r.id); });   // (the editor puts it in the box that waits for it, or the section with the most room)
      it.addEventListener('click', go);
      it.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      it.addEventListener('dragstart', e => { if (S.busy) { e.preventDefault(); return; } try { e.dataTransfer.setData(MIME, JSON.stringify({ kind: K.k, id: String(t.id) })); e.dataTransfer.effectAllowed = 'copy'; } catch (x) { e.preventDefault(); } });
      return el('li', null, [it]);
    }
    function drawKind(K) {
      const d = details[K.k], inner = d.querySelector('.pth-in'), all = S.lists[K.k] || [], L = all.filter(match), cnt = d.querySelector('[data-pth="count"]');
      cnt.textContent = S.q.trim() ? '(' + L.length + ' of ' + all.length + ')' : '(' + all.length + ')';
      inner.textContent = '';
      if (S.why[K.k]) inner.appendChild(el('p', { class: 'pth-msg', role: 'alert', text: S.why[K.k] }));
      else if (!all.length) {
        inner.appendChild(el('p', { class: 'pth-empty', 'data-pth': 'empty', text: K.empty }));
        const tab = K.tab || K.goTab;
        if (K.go && tab && has(tab)) inner.appendChild(el('button', { type: 'button', class: 'pth-go', 'data-pth': 'go', text: K.go, onclick: () => { try { a.show(tab); } catch (e) { /* none */ } } }));
      } else if (L.length && L.some(t => t.group)) {   // (2026-12-01) things grouped by what they come from (a data set's plots): a foldable row each, its name and count
        const G = new Map(); for (const t of L) { const g = String(t.group || ''); if (!G.has(g)) G.set(g, []); G.get(g).push(t); }
        for (const [g, T] of G) {
          const n = all.filter(t => String(t.group || '') === g).length, dd = el('details', { class: 'pth-g', 'data-group': g, open: shut.has(g) && !S.q.trim() ? null : '' });
          dd.appendChild(el('summary', { title: g }, [g + ' ', el('span', { class: 'pth-n', text: S.q.trim() && T.length !== n ? '(' + T.length + ' of ' + n + ')' : '(' + n + ')' })]));
          dd.appendChild(el('ul', { class: 'pth-list', 'aria-label': K.title + ': ' + g }, T.map(t => entry(K, t))));
          dd.addEventListener('toggle', () => { if (S.q.trim()) return; if (dd.open) shut.delete(g); else shut.add(g); });
          inner.appendChild(dd);
        }
      } else if (L.length) inner.appendChild(el('ul', { class: 'pth-list', 'aria-label': K.title }, L.map(t => entry(K, t))));
      d.hidden = !!S.q.trim() && !L.length;
    }
    function drawNone() {
      const w = S.q.trim(), n = KINDS.reduce((s, K) => s + (S.lists[K.k] || []).filter(match).length, 0);
      none.textContent = w && !n ? 'Nothing here matches “' + w + '”.' : '';
    }
    function draw() { for (const K of KINDS) if (S.lists[K.k]) drawKind(K); drawNone(); }

    /* ---------- placing: through the kind's own tab, or the editor's own way for the reference list and My icons ---------- */
    const toastPut = (id, msg) => { try { E.ui.toastAct(msg, 'Show it', () => { try { E.fig.select([id]); } catch (e) { /* gone */ } }); } catch (e) { /* none */ } };
    function moveTo(f, id, at) {   // the element's box: its middle at `at`, or the first free place
      const r = (f.list() || []).find(x => x.id === id), o = ((f.get() || {}).objects || []).find(x => x.id === id); if (!r || !o || !Array.isArray(r.bbox)) return;
      const b = r.bbox, sp = at ? { x: at.x - b[2] / 2, y: at.y - b[3] / 2 } : a.freeSpot(b[2], b[3]);
      f.update(id, { x: Math.round(o.x + sp.x - b[0]), y: Math.round(o.y + sp.y - b[1]) });
    }
    function placeOwn(kind, id, at) {
      const f = E.fig, g = f.get() || {}, PW = +g.w || 1600, PH = +g.h || 900; let nid = null, name = '';
      if (kind === 'refs') {
        if (!refsThings().length) throw new Error('this ' + (DECK ? 'presentation' : 'poster') + ' has no references');
        f.batch(() => {
          nid = f.refList({ cited: id !== 'all' });
          const o = (f.get().objects || []).find(x => x.id === nid), cols = Math.max(1, Math.min(8, ((g.poster || {}).cols | 0) || 3));
          if (o && !o.refCols) f.update(nid, { boxW: Math.round(Math.max(200, DECK ? PW * 0.8 : PW / cols - PW * 0.04)) });   // (a column of the poster wide, not the page; on a slide most of its width)
          moveTo(f, nid, at);
        }, 'Reference list');
        name = 'the reference list';
      } else if (kind === 'icons') {
        const I = E.icons.ICONS || {}, U = E.icons.USER || {}; if (!U[id] || !I[id]) throw new Error('that icon is not in My icons any more');
        const pre = { kind: id, c1: (I[id].c || [])[0], c2: (I[id].c || [])[1] };
        f.batch(() => {
          if (typeof addObjAt === 'function') nid = addObjAt('icon', pre, at ? at.x : -4 * PW, at ? at.y : -4 * PH).id;   // (the Add panel's own way: its size on a poster too)
          else nid = f.add('icon', Object.assign({ x: at ? at.x : -4 * PW, y: at ? at.y : -4 * PH }, pre));
          if (!at) moveTo(f, nid, null);
        }, 'My icon');
        name = '“' + (U[id].n || id) + '”';
      } else throw new Error('unknown kind');
      toastPut(nid, 'Put ' + name + ' into this ' + H + (at ? ', where you dropped it.' : ', at the first free place.'));
      return { id: nid };
    }
    async function place(kind, id, opt) {
      const K = KINDS.find(x => x.k === kind); if (!K) throw new Error('no such kind here');
      const at = opt && opt.at && Number.isFinite(+opt.at.x) && Number.isFinite(+opt.at.y) ? { x: +opt.at.x, y: +opt.at.y } : null;
      if (S.busy) return null;
      S.busy = true; for (const x of host.querySelectorAll('.pth-it')) x.setAttribute('aria-disabled', 'true');
      try { return K.tab ? await (await tabOf(K)).place(id, at ? { at } : {}) : placeOwn(kind, id, at); }
      catch (e) { try { E.ui.toast('Not placed: ' + (e && e.message || e)); } catch (x) { /* none */ } return null; }
      finally { S.busy = false; for (const x of host.querySelectorAll('.pth-it')) x.removeAttribute('aria-disabled'); }
    }

    /* ---------- keeping up: a file of a kind changed (this window or another), the figure changed (its references), the window came back ---------- */
    const PREFIX = { plots: ['data/'], tables: ['tables/', 'data/'], schedule: ['lab/'], icons: ['assets/my-icons.json'] };
    let pend = new Set(), tm = 0;
    const soon = keys => { for (const k of keys) pend.add(k); clearTimeout(tm); tm = setTimeout(() => { const L = [...pend]; pend = new Set(); refresh(L); }, 400); };
    try { a.bus.on('file:changed', m => { const p = m && typeof m.path === 'string' ? m.path : ''; const ks = KINDS.filter(K => (PREFIX[K.k] || []).some(x => p.startsWith(x))).map(K => K.k); if (ks.length) soon(ks); }); } catch (e) { /* no bus */ }
    try { a.bus.on('figure:*', (m, i) => soon(i && i.remote ? ['refs', 'figures'] : ['refs'])); } catch (e) { /* no bus */ }   // (item 83: a figure saved in another window: its picture here)
    host.addEventListener('pointerenter', () => soon(['refs', 'icons']));   // (an icon saved with Save as icon, a citation added: cheap to read again)
    addEventListener('focus', () => soon(KINDS.map(K => K.k)));
    refresh();
    return { place, refresh: () => refresh() };
  }
  if (document.currentScript) document.currentScript.sdtPart = part;
})();
