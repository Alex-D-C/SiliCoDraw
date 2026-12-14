/* SiliCoDraw's own code (MIT License). The References tab (item 32, design-32-reference-library.md), first testable slice (first version, 2026-11-26).
   One library of references across figures, kept as one file, assets/my-references.json (the design's final path; one reference per line).
   - Gather from my figures: reads the references of the active and archived figures with the editor's own readers (hmReadFig, listFiles),
     after a question, shows what it found, and adds it: "the same reference" is the editor's own rule (refSame); when two copies differ the
     fullest copy is kept, what it lacks is filled in from the others, and each differing field is listed as a difference until you pick one.
   - The list: search, sort, filters, tags, a short note, "cited in" with links that open the figure.
   - Edit with the editor's own reference form (refForm); import RIS / BibTeX / EndNote / CSL JSON / .nbib with the editor's own parser
     (refParse); export RIS / BibTeX with its own writers (refsRis, refsBib).
   - Cite in…: the figure, poster, presentation (its slide) or document you last worked in, in this window (item 55; below). After an edit, an offer to update the open figure's copy (fig.updateRef).
   Day build 2026-11-27 (toward a usable prototype): Add references… (DOIs, PMIDs and arXiv ids looked up with the editor's own refLookup, only
   after a question that says what is sent; or filled in by hand with refForm), Look up on one reference (fills in, lists differences, never
   overwrites), an edit reaches the open figure's copy at once when that copy matched the library (Undo), a line when the open figure's copies
   differ from the library, Undo for edits, tags, picks, imports and merges, possible duplicates with Merge (Undo) and preprint / published
   pairs, Delete for good, Shift-click and Ctrl+A selection, CSL JSON export.
   Not yet (said in the tab): figures that are not open take a library edit only when opened and updated from here; lib / libv link fields
   (refClean would drop them: an editor change), Add citation…'s Library tab, the website build. Text from files and figures is data:
   everything is drawn with textContent. */
(function () {
  'use strict';
  const KEY = 'references', LIB = 'assets/my-references.json';
  const FIELDS = ['type', 'authors', 'etal', 'year', 'title', 'container', 'short', 'volume', 'issue', 'pages', 'publisher', 'doi', 'url', 'pmid'];
  const LABEL = { type: 'type', authors: 'authors', etal: 'et al.', year: 'year', title: 'title', container: 'journal', short: 'short name', volume: 'volume', issue: 'issue', pages: 'pages', publisher: 'publisher', doi: 'DOI', url: 'link', pmid: 'PMID' };
  const LID_RE = /^[A-Za-z0-9]{8}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const CAP = { refs: 20000, note: 2000, tags: 30, tag: 40, diffs: 50 };
  const PAGE = 200;   // rows drawn at a time ("Show more")
  const NOT_YET = 'An edit reaches the open figure at once and every other figure when it is next opened (with Undo there), for the copies linked to your library; a copy that only looks the same is offered here, never changed by itself, and cannot be linked from here yet. A named version of a figure (File ▾ → Name this version…, for example as submitted) stands still: your library never changes it.';   // (usability check 2, finding 7: named versions exist since 2026-11-27)
  const figLabel = n => String(n || '').split(/[\\/]/).pop().replace(/\.json$/i, '');   // a figure by its name, without the folder or ".json"
  const fromLabel = s => String(s || '').replace(/\.json(?=$| \(archived\)$)/i, '');   // where a copy came from: a figure's name without ".json"
  const LOOKUP_MAX = 100;   // identifiers looked up in one go (one request each, one after the other)

  let api = null, R = null, root = null, offs = [];
  const lib = { refs: [], tags: [], merged: {}, deleted: {}, loaded: false, error: '' };   // the library in memory
  const ui = { q: '', sort: 'added', filter: 'all', tag: '', open: new Set(), sel: new Set(), lastSel: '', shown: PAGE, preview: null, offers: new Map(), status: '', figHide: '' };
  const idx = { state: 'idle', figs: [], byLid: new Map(), done: 0, total: 0, seq: 0 };   // the "cited in" index (read from the figures)

  /* ---------- small helpers ---------- */
  // the editor's own functions that the api does not list (CONTRACT GAP: refForm, citeDefs, download, citeCopy are not in api.editor):
  // a classic script sees the editor's top-level function names; each is checked before use and a plain fallback is used without it.
  const editorFn = {
    refForm: () => (typeof refForm === 'function' ? refForm : null),               // eslint-disable-line no-undef
    citeDefs: () => (typeof citeDefs === 'function' ? citeDefs : null),            // eslint-disable-line no-undef
    download: () => (typeof download === 'function' ? download : null),            // eslint-disable-line no-undef
    citeCopy: () => (typeof citeCopy === 'function' ? citeCopy : null),            // eslint-disable-line no-undef
    serviceSay: () => (typeof refServiceSay === 'function' ? refServiceSay : null)  // eslint-disable-line no-undef
  };
  const today = () => new Date().toISOString().slice(0, 10);
  const nowIso = () => new Date().toISOString();
  function newLid(taken) { const A = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; for (;;) { const u = new Uint8Array(8); crypto.getRandomValues(u); const s = Array.from(u, b => A[b % A.length]).join(''); if (!taken || !taken.has(s)) return s; } }
  const nf = n => Number(n).toLocaleString('en-US');
  const plural = (n, one, many) => nf(n) + ' ' + (n === 1 ? one : (many || one + 's'));
  const toast = m => { if (quiet) return; try { api.editor.ui.toast(m); } catch (e) { /* none */ } };
  const plain = s => { try { return api.editor.text.plainText(String(s || '')); } catch (e) { return String(s || ''); } };
  const has = v => v != null && v !== '' && !(Array.isArray(v) && !v.length);
  const same = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
  const authorsText = A => (A || []).map(a => a.literal || (a.family + (a.given ? ', ' + a.given : '') + (a.suffix ? ', ' + a.suffix : ''))).join('; ');
  const valText = (k, v) => k === 'authors' ? authorsText(v) : k === 'etal' ? (v ? 'yes' : 'no') : String(v == null ? '' : v);
  const bare = r => { const c = R.refClean(r); if (c) { delete c.lib; delete c.libv; delete c.libkeep; delete c.libch; } return c; };   // a figure's copy without its link to the library (lib, libv: ground work 2026-11-27; libkeep: the fields it keeps, the trust rule)
  const refOf = e => { const o = {}; for (const k of FIELDS) if (has(e[k]) || (k === 'etal' && e.etal)) o[k] = JSON.parse(JSON.stringify(e[k])); return o; };   // the reference as a figure keeps it (no lid, tags, note)
  const fullness = r => FIELDS.reduce((n, k) => n + (k === 'etal' ? 0 : has(r[k]) ? 1 : 0), 0) + Math.min((r.authors || []).length, 99) / 100;
  const firstAuthor = r => { const a = (r.authors || [])[0]; return a ? (a.family || a.literal || '') : ''; };
  const who = r => { const A = r.authors || []; if (!A.length) return 'No author'; const n = a => a.literal || a.family; return A.length === 1 ? n(A[0]) + (r.etal ? ' et al.' : '') : A.length === 2 && !r.etal ? n(A[0]) + ' & ' + n(A[1]) : n(A[0]) + ' et al.'; };

  /* ---------- "the same reference": the editor's own rule (refSame), found fast through three keys that cover every way it can say yes ---------- */
  function sigKeys(r) {
    const k = R.refKey(r.title), a = firstAuthor(r);
    return { d: r.doi ? 'd:' + String(r.doi).toLowerCase() : '', p: r.pmid ? 'p:' + String(r.pmid) : '', k: k ? 'k:' + k + '|' + String(r.year == null ? '' : r.year) + '|' + R.refKey(a) : '' };
  }
  function makeFinder(list) {   // -> {find(ref) -> item or null, add(item)}; list items are references (or entries)
    const m = new Map(), put = (key, it) => { if (!key) return; if (!m.has(key)) m.set(key, []); m.get(key).push(it); };
    const add = it => { const s = sigKeys(it); put(s.d, it); put(s.p, it); put(s.k, it); };
    list.forEach(add);
    return {
      add,
      find(r) { const s = sigKeys(r); for (const key of [s.d, s.p, s.k]) for (const it of (key && m.get(key)) || []) if (R.refSame(it, r)) return it; return null; }
    };
  }

  /* ---------- the library file: read (a field reader with caps), merged with what is on disk, written one reference per line ---------- */
  function cleanTags(t) { const out = []; for (const x of Array.isArray(t) ? t : []) { if (typeof x !== 'string') continue; const s = x.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CAP.tag); if (s && !out.some(y => y.toLowerCase() === s.toLowerCase())) out.push(s); if (out.length >= CAP.tags) break; } return out; }
  function cleanDiffs(d) {
    const out = [];
    for (const x of Array.isArray(d) ? d : []) {
      if (!x || typeof x !== 'object' || !FIELDS.includes(x.field) || x.field === 'etal') continue;
      const probe = R.refClean(Object.assign({ title: 'x' }, { [x.field]: x.value }));   // the value read as the editor reads that field
      const v = x.field === 'title' ? (probe && probe.title) : probe && probe[x.field];
      if (!has(v)) continue;
      out.push({ field: x.field, value: v, from: typeof x.from === 'string' ? x.from.slice(0, 200) : '' });
      if (out.length >= CAP.diffs) break;
    }
    return out;
  }
  function readEntry(x, taken) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
    const c = R.refClean(x); if (!c) return null;
    let lid = typeof x.lid === 'string' && LID_RE.test(x.lid) && !taken.has(x.lid) ? x.lid : newLid(taken); taken.add(lid);
    const e = { lid, v: Number.isInteger(x.v) && x.v > 0 && x.v < 1e9 ? x.v : 1, added: typeof x.added === 'string' && DATE_RE.test(x.added) ? x.added : today(),
      changed: typeof x.changed === 'string' && DATE_RE.test(x.changed) ? x.changed : nowIso(), tags: cleanTags(x.tags), note: typeof x.note === 'string' ? x.note.slice(0, CAP.note) : '' };
    Object.assign(e, c);
    if (typeof x.removed === 'string' && DATE_RE.test(x.removed)) e.removed = x.removed;
    const d = cleanDiffs(x.diffs); if (d.length) e.diffs = d;
    if (typeof x.pair === 'string' && LID_RE.test(x.pair)) e.pair = x.pair;   // its preprint or published version (design 3.2)
    if (typeof x.mergedInto === 'string' && LID_RE.test(x.mergedInto) && e.removed) e.mergedInto = x.mergedInto;   // a merged one's tombstone
    const ds = (Array.isArray(x.distinct) ? x.distinct : []).filter(s => typeof s === 'string' && LID_RE.test(s)).slice(0, 50); if (ds.length) e.distinct = ds;   // "not the same" as these
    return e;
  }
  function parseLib(text) {   // -> {refs, tags, merged}; a file that is no library gives an empty one and says why
    let j = null; try { j = JSON.parse(text); } catch (e) { return { refs: [], tags: [], merged: {}, deleted: {}, error: 'Your library file could not be read (' + e.message + '). It was left as it is.' }; }
    if (!j || typeof j !== 'object' || !Array.isArray(j.refs)) return { refs: [], tags: [], merged: {}, deleted: {}, error: 'Your library file has no list of references. It was left as it is.' };
    const deleted = {}; if (j.deleted && typeof j.deleted === 'object' && !Array.isArray(j.deleted)) for (const k of Object.keys(j.deleted).slice(0, 100000)) if (LID_RE.test(k) && typeof j.deleted[k] === 'string' && DATE_RE.test(j.deleted[k])) deleted[k] = j.deleted[k];
    const taken = new Set(), refs = [];
    for (const x of j.refs.slice(0, CAP.refs)) { if (x && Object.prototype.hasOwnProperty.call(deleted, x.lid)) continue; const e = readEntry(x, taken); if (e) refs.push(e); }
    for (const x of (Array.isArray(j.removedRefs) ? j.removedRefs : []).slice(0, Math.max(0, CAP.refs - refs.length))) { if (x && Object.prototype.hasOwnProperty.call(deleted, x.lid)) continue; const e = readEntry(x, taken); if (e) { if (!e.removed) e.removed = today(); refs.push(e); } }
    const merged = {}; if (j.merged && typeof j.merged === 'object') for (const k of Object.keys(j.merged)) if (LID_RE.test(k) && typeof j.merged[k] === 'string' && LID_RE.test(j.merged[k])) merged[k] = j.merged[k];
    const tags = []; for (const t of Array.isArray(j.tags) ? j.tags : []) if (t && typeof t.name === 'string') { const n = cleanTags([t.name])[0]; if (n) tags.push({ name: n, color: /^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '' }); }
    return { refs, tags, merged, deleted, error: '' };
  }
  const libState = () => ({ refs: lib.refs, tags: lib.tags, merged: lib.merged, deleted: lib.deleted });
  const setLib = M => { lib.refs = M.refs; lib.tags = M.tags; lib.merged = M.merged; lib.deleted = M.deleted || {}; };
  // The file (other tabs read it; written down in release/tests/tabs/refs/README.md):
  //   {"version": 1, "refs": [ live references, one per line ], "removedRefs": [ removed ones, one per line ], "tags": [...], "merged": {...}}
  //   Each line: lid, v, added, changed, tags, note, (removed), the reference's fields as the editor's refClean keeps them, (diffs).
  //   "refs" holds only references that are NOT removed, so a reader that takes refs gets the live library.
  function serialize(L) {   // one reference per line, so a backup, a diff or an assistant can read it
    const line = e => JSON.stringify(lineOf(e));
    const live = L.refs.filter(e => !e.removed), gone = L.refs.filter(e => e.removed);
    return '{"version": 1, "refs": [\n' + live.map(line).join(',\n') + '\n], "removedRefs": [' + (gone.length ? '\n' + gone.map(line).join(',\n') + '\n' : '') + '], "tags": ' + JSON.stringify(L.tags || []) + ', "merged": ' + JSON.stringify(L.merged || {}) + ', "deleted": ' + JSON.stringify(L.deleted || {}) + '}\n';
  }
  // merge before write (two windows, or an assistant editing the file): by lid; the higher v wins (the same v: the newer `changed`, then
  // the larger line as text, so two windows always pick the same one). A lid deleted for good in either is gone in both.
  function mergeLib(mine, disk) {
    const deleted = Object.assign({}, disk.deleted || {}, mine.deleted || {}), gone = e => Object.prototype.hasOwnProperty.call(deleted, e.lid);   // (review 4) own keys only: a lid such as toString is a lid
    mine = Object.assign({}, mine, { refs: mine.refs.filter(e => !gone(e)), merged: mine.merged || {} }); disk = Object.assign({}, disk, { refs: disk.refs.filter(e => !gone(e)) });
    const out = [], seen = new Map(mine.refs.map(e => [e.lid, e])), notes = [];
    for (const d of disk.refs) {
      const m = seen.get(d.lid);
      if (!m) { if (!Object.prototype.hasOwnProperty.call(mine.merged, d.lid)) { out.push(d); notes.push('added elsewhere: ' + who(d) + ' ' + (d.year || '')); } continue; }
      const take = d.v > m.v || (d.v === m.v && (String(d.changed) > String(m.changed) || (d.changed === m.changed && JSON.stringify(lineOf(d)) > JSON.stringify(lineOf(m))))) ? d : m;
      out.push(take); seen.delete(d.lid);
      if (take === d && !same(refOf(d), refOf(m))) notes.push('changed elsewhere: ' + who(d) + ' ' + (d.year || ''));
    }
    for (const m of mine.refs) if (seen.has(m.lid)) out.push(m);   // ours alone (new here)
    const order = new Map(mine.refs.map((e, i) => [e.lid, i])); out.sort((a, b) => (order.has(a.lid) ? order.get(a.lid) : 1e9) - (order.has(b.lid) ? order.get(b.lid) : 1e9));
    const tags = (mine.tags || []).slice(); for (const t of disk.tags || []) if (!tags.some(x => x.name.toLowerCase() === t.name.toLowerCase())) tags.push(t);
    return { refs: out, tags, merged: Object.assign({}, disk.merged, mine.merged), deleted, notes };
  }

  // Saving. Every change is kept in a small journal in this browser (localStorage, fig.tab.references.pending) the moment it is made, and
  // written to the file at once (tags, edits, removals) or 400 ms after the last keystroke (the note), and again when Home closes or the
  // page is hidden or reloaded. The journal is cleared once the file holds the change; a change that did not reach the file (a reload in
  // the middle of a save) is put back from the journal on the next start. A save queued before Home closes still runs (it keeps its own api).
  let saving = Promise.resolve(), saveTimer = 0, dirty = false, quiet = false;   // quiet: the self-test runs (nothing is written, no toast)
  const savedV = new Map();   // lid -> the v the file holds (what was read or last written)
  const JOURNAL = 'fig.tab.references.pending';
  const lineOf = e => { const o = { lid: e.lid, v: e.v, added: e.added, changed: e.changed, tags: e.tags, note: e.note }; if (e.removed) o.removed = e.removed; Object.assign(o, refOf(e)); if (e.diffs && e.diffs.length) o.diffs = e.diffs; if (e.pair) o.pair = e.pair; if (e.mergedInto) o.mergedInto = e.mergedInto; if (e.distinct && e.distinct.length) o.distinct = e.distinct; return o; };
  function journalWrite() {   // the entries this window changed and the file does not hold yet
    try {
      const P = lib.refs.filter(e => savedV.get(e.lid) !== e.v);
      if (!P.length) { localStorage.removeItem(JOURNAL); return; }
      if (P.length > 500) return;   // a big gather or import: the file write itself is the record
      localStorage.setItem(JOURNAL, JSON.stringify({ at: nowIso(), refs: P.map(lineOf), merged: lib.merged, deleted: lib.deleted }));
    } catch (e) { /* a private window or full storage: the file write still happens */ }
  }
  function journalRead() { try { const t = localStorage.getItem(JOURNAL); return t ? parseLib(t) : null; } catch (e) { return null; } }
  async function loadLib() {
    try {
      const t = await api.store.read(LIB);
      const L = t == null ? { refs: [], tags: [], merged: {}, deleted: {}, error: '' } : parseLib(t);
      setLib(L); lib.error = L.error; lib.loaded = true;
      savedV.clear(); for (const e of L.refs) savedV.set(e.lid, e.v);
      const J = !L.error && journalRead();   // changes that did not reach the file last time
      if (J && !J.error && J.refs.length) {
        const byLid = new Map(L.refs.map(e => [e.lid, e])), fresh = J.refs.filter(j => { const d = byLid.get(j.lid); return !d ? !Object.prototype.hasOwnProperty.call(L.merged, j.lid) : j.v > d.v; });
        if (fresh.length) { const M = mergeLib(libState(), { refs: fresh, tags: [], merged: {}, deleted: J.deleted }); setLib(M); return plural(fresh.length, 'change') + ' that had not been saved'; }
        try { localStorage.removeItem(JOURNAL); } catch (e) { /* convenience */ }
      }
    } catch (e) { lib.loaded = true; lib.error = e.message; }
    return '';
  }
  function saveSoon() { if (quiet) return; dirty = true; journalWrite(); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); }
  function saveNow() {
    if (quiet) return saving;
    clearTimeout(saveTimer);
    const A = api; if (!A) return saving;
    if (lib.error) { toast('Not saved: your library file could not be read, so it was left as it is.'); return saving; }
    dirty = false; journalWrite();
    return (saving = saving.then(async () => {
      const t = await A.store.read(LIB), disk = t == null ? null : parseLib(t);
      let L = libState();
      if (disk && !disk.error) { const M = mergeLib(L, disk); if (M.notes.length) toastA(A, 'Your library was changed in another window: ' + M.notes.length + ' kept'); L = M; setLib(M); }
      const wrote = new Map(L.refs.map(e => [e.lid, e.v]));
      await A.store.write(LIB, serialize(L));
      for (const [k, v] of wrote) savedV.set(k, v);
      journalWrite();
      A.bus.emit('references:changed', { path: LIB, count: lib.refs.filter(e => !e.removed).length });
    }).catch(e => { console.warn('References: not saved', e); const big = lib.refs.filter(x => savedV.get(x.lid) !== x.v).length > 500;   // (bug round 11) over 500 changed entries the journal is not written (journalWrite): say so, never "kept"
      toastA(A, 'Your library was not saved: ' + e.message + (big ? '. These changes are too many to keep in this browser: keep this window open, they are saved at your next change (or export them now).' : '. Your change is kept in this browser and saved next time.')); dirty = true; }));
  }
  const toastA = (A, m) => { try { A.editor.ui.toast(m); } catch (e) { /* none */ } };
  const touch = e => { e.v += 1; e.changed = nowIso(); };
  // Undo: a snapshot of entries as they were; putting it back is itself a change (v goes up), so the other windows take it too
  const EXTRA = ['removed', 'diffs', 'pair', 'mergedInto', 'distinct'];
  const snap = list => list.map(e => ({ e, line: JSON.parse(JSON.stringify(lineOf(e))) }));
  function unsnap(S) {
    for (const { e, line } of S) {
      for (const k of FIELDS.concat(EXTRA)) delete e[k];
      for (const k of FIELDS.concat(EXTRA, ['tags', 'note'])) if (k in line) e[k] = JSON.parse(JSON.stringify(line[k]));
      if (!lib.refs.includes(e)) lib.refs.push(e);
      touch(e);
    }
  }
  // a toast with Undo (the editor's toastAct), and the same step on this tab's own undo list (Ctrl+Z while not typing, up to 30 steps);
  // `after` runs after the undo (e.g. deleting what an import added)
  const undos = [];
  function undoStep(u) {
    const i = undos.indexOf(u); if (i < 0) return false; undos.splice(i, 1);
    unsnap(u.S); if (u.after) u.after(); saveNow(); relink(); draw(); toast('Undone: ' + u.msg.replace(/ \(.*\)$/, '')); return true;
  }
  function undoToast(msg, S, after) {
    const u = { msg, S, after }; undos.push(u); if (undos.length > 30) undos.shift();
    if (quiet) return; try { api.editor.ui.toastAct(msg, 'Undo', () => undoStep(u)); } catch (x) { toast(msg); }
  }
  // the page is about to go (reload, close, another figure): save what is held now; the journal covers a write the browser cuts off
  const onLeave = () => { if (dirty || lib.refs.some(e => savedV.get(e.lid) !== e.v)) { journalWrite(); saveNow(); } };
  const onHidden = () => { if (document.visibilityState === 'hidden') onLeave(); };

  /* ---------- gathering and importing: the same plan for both ---------- */
  // copies: [{ref (clean), from: a figure name or a file name}] -> {groups: [{entry|null, base, copies, fills: [{field, value, from}], diffs: [...]}]}
  function planAdd(copies, entries) {
    const libFind = makeFinder(entries), clusters = [], cf = makeFinder([]);
    for (const c of copies) {
      const hit = cf.find(c.ref);
      if (hit) hit._cl.push(c); else { const r = Object.assign({}, c.ref); Object.defineProperty(r, '_cl', { value: [c] }); clusters.push(r); cf.add(r); }
    }
    const groups = [];
    for (const head of clusters) {
      const cl = head._cl, entry = cl.map(c => libFind.find(c.ref)).find(Boolean) || null;
      let base, rest;
      if (entry) { base = refOf(entry); rest = cl; }
      else { const best = cl.reduce((a, c) => fullness(c.ref) > fullness(a.ref) ? c : a, cl[0]); base = JSON.parse(JSON.stringify(best.ref)); rest = cl.filter(c => c !== best); base._from = best.from; }
      const fills = [], diffs = [];
      for (const c of rest) for (const k of FIELDS) {
        if (k === 'etal') continue;
        const v = c.ref[k]; if (!has(v)) continue;
        if (!has(base[k])) { base[k] = JSON.parse(JSON.stringify(v)); if (k === 'authors' && c.ref.etal) base.etal = true; fills.push({ field: k, value: v, from: c.from }); }
        else if (!same(base[k], v) && !diffs.some(d => d.field === k && same(d.value, v)) && !(entry && (entry.diffs || []).some(d => d.field === k && same(d.value, v)))) diffs.push({ field: k, value: JSON.parse(JSON.stringify(v)), from: c.from });
      }
      groups.push({ entry, base, from: [...new Set(cl.map(c => c.from))], copies: cl.length, fills, diffs });
    }
    return {
      groups, copies: copies.length,
      sources: new Set(copies.map(c => c.from)).size,
      fresh: groups.filter(x => !x.entry).length, known: groups.filter(x => x.entry).length,
      withDiffs: groups.filter(x => x.diffs.length).length,
      restored: groups.filter(x => x.entry && x.entry.removed).length
    };
  }
  function applyPlan(P, opt) {   // -> {added, filled, diffs, restored}; mutates lib.refs
    opt = opt || {}; const taken = new Set(lib.refs.map(e => e.lid)), out = { added: 0, filled: 0, diffs: 0, restored: 0, lids: [] }, tag = opt.tag ? cleanTags([opt.tag])[0] : '';
    for (const gr of P.groups) {
      if (!gr.entry) {
        const c = R.refClean(gr.base); if (!c) continue;
        const e = Object.assign({ lid: newLid(taken), v: 1, added: today(), changed: nowIso(), tags: tag ? [tag] : [], note: '' }, c);
        taken.add(e.lid); if (gr.diffs.length) e.diffs = gr.diffs.slice(0, CAP.diffs);
        lib.refs.push(e); out.lids.push(e.lid); out.added++; out.diffs += gr.diffs.length; continue;
      }
      const e = gr.entry; let ch = false;
      if (e.removed) { delete e.removed; out.restored++; ch = true; }   // a removed reference added again comes back with its note and tags (the same lid)
      if (gr.fills.length) { const c = R.refClean(Object.assign(refOf(e), ...gr.fills.map(f => ({ [f.field]: f.value })))); if (c) { for (const k of FIELDS) delete e[k]; Object.assign(e, c); out.filled++; ch = true; } }
      if (gr.diffs.length) { e.diffs = (e.diffs || []).concat(gr.diffs).slice(0, CAP.diffs); out.diffs += gr.diffs.length; ch = true; }
      if (tag && !e.tags.some(t => t.toLowerCase() === tag.toLowerCase())) { e.tags.push(tag); ch = true; }
      if (ch) touch(e);
    }
    return out;
  }

  /* ---------- reading the figures (the editor's own readers), four at a time, as Home's thumbnails ---------- */
  const F = () => api.editor.figures;
  const openName = () => { try { return F().FILE || ''; } catch (e) { return ''; } };
  function citedIn(scene) { const S = new Set(); const objs = Array.isArray(scene.slides) ? scene.slides.flatMap(s => (s && s.objects) || []) : scene.objects || []; for (const o of objs) if (o && Array.isArray(o.cite)) o.cite.forEach(id => S.add(id)); return S; }
  async function figureList() {
    const [a, b] = await Promise.all([F().listFiles(''), F().listFiles('archive')]);
    return [].concat((a || []).map(f => ({ name: f.name, scope: 'active', path: f.name, stamp: f.modified + '@' + f.size })), (b || []).map(f => ({ name: f.name, scope: 'archive', path: 'archive/' + f.name, stamp: f.modified + '@' + f.size })));
  }
  const figCache = new Map();   // path@stamp -> {refs, cited}
  async function readFigures(list, onStep) {
    const out = [], open = openName(); let i = 0, n = 0;
    const one = async f => {
      let sc = null;
      if (f.scope === 'active' && f.name === open) { try { sc = F().scene; } catch (e) { sc = null; } }   // the open figure: as it is now, not as last saved
      const ck = f.path + '@' + f.stamp;
      if (!sc && figCache.has(ck)) { out.push(Object.assign({}, f, figCache.get(ck))); return; }
      if (!sc) try { sc = await F().hmReadFig(f.path); } catch (e) { sc = null; }
      const refs = sc && Array.isArray(sc.refs) ? JSON.parse(JSON.stringify(sc.refs)) : [], rec = { refs, cited: sc ? citedIn(sc) : new Set(), ok: !!sc };
      if (!(f.scope === 'active' && f.name === open)) figCache.set(ck, rec);
      out.push(Object.assign({}, f, rec));
    };
    const worker = async () => { while (i < list.length) { const f = list[i++]; await one(f); n++; if (onStep) onStep(n, list.length); } };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return out.sort((a, b) => a.path < b.path ? -1 : 1);
  }
  async function buildIndex() {
    const seq = ++idx.seq; idx.state = 'reading'; idx.done = 0; idx.total = 0; drawStatus();
    try {
      const list = await figureList(); idx.total = list.length;
      const figs = await readFigures(list, (d) => { if (seq === idx.seq) { idx.done = d; drawStatus(); } });
      if (seq !== idx.seq) return;
      idx.figs = figs; relink(); idx.state = 'done';
    } catch (e) { if (seq === idx.seq) { idx.state = 'failed'; idx.why = e.message; } }
    if (seq === idx.seq && root) draw();
  }
  function relink() {   // lid -> [{name, scope, id, cited}]
    const find = makeFinder(lib.refs), m = new Map();
    for (const f of idx.figs) for (const r of f.refs) { const e = find.find(r); if (!e) continue; if (!m.has(e.lid)) m.set(e.lid, []); m.get(e.lid).push({ name: f.name, scope: f.scope, id: r.id, cited: f.cited.has(r.id) }); }
    idx.byLid = m;
  }
  const citedCount = e => (idx.byLid.get(e.lid) || []).filter(x => x.cited).length;

  /* ---------- actions ---------- */
  async function gather() {
    let list; try { list = await figureList(); } catch (e) { toast(e.message); return; }
    const nA = list.filter(f => f.scope === 'active').length, nB = list.length - nA;
    if (!list.length) { toast('There are no figures in this folder yet.'); return; }
    const ok = await api.editor.ui.askYes('Gather references from your figures?', 'I will read the references of your ' + plural(nA, 'figure') + (nB ? ' and ' + plural(nB, 'archived figure') : '') + ' and show you what I find before anything is added. Your figures are not changed, and nothing leaves this computer.', 'Read my figures');
    if (!ok) return;
    try { localStorage.setItem('fig.tab.references.asked', '1'); } catch (e) { /* a convenience only */ }
    ui.preview = { kind: 'gather', busy: true, text: 'Reading 0 of ' + list.length + ' figures…' }; draw();
    const figs = await readFigures(list, (d, t) => { if (ui.preview && ui.preview.busy) { ui.preview.text = 'Reading ' + d + ' of ' + t + ' figures…'; drawPreview(); } });
    const copies = []; for (const f of figs) for (const r of f.refs) { const c = bare(r); if (c) copies.push({ ref: c, from: f.name + (f.scope === 'archive' ? ' (archived)' : '') }); }
    idx.figs = figs; relink(); idx.state = 'done';
    ui.preview = { kind: 'gather', plan: planAdd(copies, lib.refs), figs: figs.length, unread: figs.filter(f => !f.ok).length };
    draw();
  }
  // (bug round bugdoc) a library file read as the Data tab reads a CSV (the editor's dtDecode): a BOM (UTF-8, UTF-16), UTF-16 without one, UTF-8, else
  // Windows-1252. f.text() read every file as UTF-8, so a RIS or .enw saved as "Unicode" (UTF-16; Notepad, EndNote's Unicode export) gave no reference
  // at all, and one saved as "ANSI" (Windows-1252) turned Müller into M�ller in every citation
  function bytesText(u8) { const D = api && api.editor && api.editor.data && api.editor.data.dtDecode; try { if (typeof D === 'function') return D(u8).text; } catch (e) { /* plain UTF-8 below */ } return new TextDecoder('utf-8').decode(u8); }
  async function fileText(f) { return bytesText(new Uint8Array(await f.arrayBuffer())); }
  // refParse's format 'id': the text was identifiers only (DOI, PMID, arXiv id; its refs are stubs that hold only the identifier), so they are
  // looked up (after a question) instead of added as stubs. (In formatted text, ids run beside refs: those references are read as they are.)
  function importText(text, name, src) {
    let P; try { P = R.refParse(text); } catch (e) { toast('Could not read ' + name + ': ' + e.message); return; }
    const ids = P.format === 'id' ? (P.ids || []).filter(x => x && /^(doi|pmid|arxiv)$/.test(x.kind)) : [], refs = P.format === 'id' ? [] : P.refs;
    const copies = refs.map(r => ({ ref: bare(r), from: name })).filter(c => c.ref);
    if (ids.length) { ui.preview = { kind: 'ids', name, ids: ids.slice(0, LOOKUP_MAX), more: Math.max(0, ids.length - LOOKUP_MAX), copies, format: P.format, src: src || '' }; draw(); return; }
    if (!copies.length) { ui.preview = { kind: 'import', empty: true, name, ids: 0, src: src || '' }; draw(); return; }
    ui.preview = { kind: 'import', name, format: P.format, plan: planAdd(copies, lib.refs), cut: String(text).length > 4e6, tagIt: name !== 'pasted text' };
    draw();
  }
  /* ---------- looking up identifiers: the editor's own refLookup (one request per identifier, only the identifier, only after a question) ---------- */
  const SERVICE = { doi: 'Crossref', pmid: 'PubMed', arxiv: 'arXiv' };
  function sendSay(kinds, n) {   // the editor's own sentence of what is sent (refServiceSay; "these DOIs" for several, as Add citation… says), or a plain one
    const f = editorFn.serviceSay(); try { if (f) { const t = f(kinds); return n > 1 && kinds.length === 1 ? t.replace(/this (DOI|PMID|arXiv id)/, (m, w) => 'these ' + w + 's') : t; } } catch (e) { /* fall through */ }
    return 'Sends only the identifiers to the services that know them (' + kinds.map(k => SERVICE[k]).join(', ') + '). Nothing else is sent.';
  }
  // ids: [{kind, id}] -> {got: [{ref, from}], fails: [{x, msg}], notAsked: [x]}; lookup is refLookup (a stub in the self-test); a service that
  // cannot be reached (er.down) stops the run, so the rest are not sent for nothing
  async function lookupAll(ids, lookup, onStep, stopped) {
    const got = [], fails = [], notAsked = [];
    for (let i = 0; i < ids.length; i++) {
      const x = ids[i];
      if (stopped && stopped()) { notAsked.push(...ids.slice(i)); break; }
      try { const c = R.refClean(await lookup({ kind: x.kind, id: x.id })); if (c) got.push({ ref: c, from: 'look-up of ' + x.id }); else fails.push({ x, msg: 'The answer held no usable reference.' }); }
      catch (e) { fails.push({ x, msg: String(e && e.message || e) }); if (e && e.down) { notAsked.push(...ids.slice(i + 1)); break; } }
      if (onStep) onStep(i + 1, ids.length);
    }
    return { got, fails, notAsked };
  }
  async function runLookup(pv) {
    const kinds = [...new Set(pv.ids.map(x => x.kind))];
    const ok = await api.editor.ui.askYes('Look up ' + plural(pv.ids.length, 'identifier') + '?', sendSay(kinds, pv.ids.length) + ' One request per identifier, one after the other.', 'Look up');
    if (!ok || !api) return;
    const run = { kind: 'lookup', busy: true, text: 'Looking up 0 of ' + pv.ids.length + '…', stop: false };
    ui.preview = run; draw();
    const res = await lookupAll(pv.ids, x => R.refLookup(x), (d, t) => { run.text = 'Looking up ' + d + ' of ' + t + '…'; if (ui.preview === run) drawPreview(); }, () => run.stop || ui.preview !== run);
    if (!api || ui.preview !== run) return;
    const copies = pv.copies.concat(res.got);
    if (!copies.length) { ui.preview = { kind: 'lookfail', fails: res.fails, notAsked: res.notAsked.length + pv.more }; draw(); return; }
    ui.preview = { kind: 'import', name: pv.name === 'pasted text' ? 'the look-up' : pv.name, format: res.got.length ? 'looked up' : pv.format, plan: planAdd(copies, lib.refs), tagIt: false, fails: res.fails, notAsked: res.notAsked.length + pv.more };
    draw();
  }
  async function lookupEntry(e) {   // Look up on one reference: fills in what it lacks, lists what differs, never overwrites
    const x = e.doi ? { kind: 'doi', id: String(e.doi) } : e.pmid ? { kind: 'pmid', id: String(e.pmid) } : null;
    if (!x) { toast('This reference has no DOI or PMID to look up. Add one with Edit…'); return; }
    const ok = await api.editor.ui.askYes('Look up this reference?', sendSay([x.kind]) + ' What comes back fills in what is missing; a value that differs is listed for you to pick, never written over.', 'Look up');
    if (!ok || !api) return;
    ui.busy = e.lid; drawList();
    let c = null;
    try { c = R.refClean(await R.refLookup(x)); } catch (er) { ui.busy = ''; drawList(); toast(String(er && er.message || er)); return; }
    ui.busy = ''; if (!api) return;
    if (!c) { drawList(); toast('The answer held no usable reference. Nothing changed.'); return; }
    const P = planAdd([{ ref: c, from: SERVICE[x.kind] + ', ' + today() }], [e]), g = P.groups[0];
    if (!g || g.entry !== e) { drawList(); toast(SERVICE[x.kind] + ' gave a different reference for ' + x.id + ' (' + who(c) + ' ' + (c.year || '') + '). Nothing changed: check the identifier.'); return; }
    const S = snap([e]), before = refOf(e), r = applyPlan(P, {});
    if (!r.filled && !r.diffs) { drawList(); toast('Looked up: your library already has the same'); return; }
    const f = followFigure(e, before); saveNow(); relink();
    undoToast('Looked up: ' + [r.filled && 'filled in ' + [...new Set(g.fills.map(d => LABEL[d.field]))].join(', '), r.diffs && plural(r.diffs, 'difference') + ' to look at'].filter(Boolean).join(', ') + (f ? '; updated in “' + figLabel(f.file) + '”' : ''), S, f ? f.undo : null);
    draw();
  }
  /* ---------- the open figure follows the library (integration): its copy takes an edit at once when it matched the library before it ---------- */
  const fillEmpty = p => { p = Object.assign({}, p); for (const k of FIELDS) if (!(k in p)) p[k] = k === 'etal' ? false : k === 'authors' ? [] : ''; return p; };
  function followFigure(e, before) {   // -> {file, undo} when the open figure's copy was updated, else null (an offer is kept when its copy had its own changes)
    let fr = []; try { fr = api.editor.fig.refs() || []; } catch (x) { return null; }
    const hit = fr.find(r => R.refSame(r, before) || R.refSame(r, e)); if (!hit) return null;
    const theirs = bare(hit), file = openName();
    if (same(theirs, R.refClean(refOf(e)))) return null;
    if (hit.lib !== e.lid) { ui.offers.set(e.lid, { id: hit.id, file }); return null; }   // (the trust rule: a copy that only looks the same is offered, never changed by itself)
    if (!same(theirs, R.refClean(before))) { ui.offers.set(e.lid, { id: hit.id, file }); return null; }   // the figure has its own version: ask
    try { api.editor.fig.updateRef(hit.id, fillEmpty(refOf(e))); } catch (x) { return null; }
    const old = fillEmpty(theirs);
    return { file, undo: () => { try { if (openName() === file) api.editor.fig.updateRef(hit.id, old); } catch (x) { /* the reference left the figure */ } } };
  }
  function figState() {   // the open figure against the library: {file, differ: [{e, id, theirs}], missing: [clean refs]}
    const file = openName(); if (!file || !lib.loaded || lib.error) return null;
    let fr = []; try { fr = api.editor.fig.refs() || []; } catch (x) { return null; }
    if (!fr.length) return null;
    const find = makeFinder(lib.refs.filter(e => !e.removed)), differ = [], missing = [];
    for (const r of fr) { const c = bare(r); if (!c) continue; const e = find.find(c); if (!e) missing.push(c); else if (!same(c, R.refClean(refOf(e)))) differ.push({ e, id: r.id, theirs: c }); }
    return { file, differ, missing };
  }
  function updateFigureAll(st) {
    const done = [];
    for (const d of st.differ) { try { api.editor.fig.updateRef(d.id, fillEmpty(refOf(d.e))); done.push(d); ui.offers.delete(d.e.lid); } catch (x) { /* skip that one */ } }
    if (!done.length) { toast('Nothing was updated'); return; }
    const file = st.file;
    try { api.editor.ui.toastAct('Updated ' + plural(done.length, 'reference') + ' in “' + figLabel(file) + '” from your library', 'Undo', () => { if (openName() !== file) return; for (const d of done) try { api.editor.fig.updateRef(d.id, fillEmpty(d.theirs)); } catch (x) { /* gone */ } buildIndex(); draw(); }); } catch (x) { /* none */ }
    buildIndex(); draw();
  }
  function addFromFigure(st) { ui.preview = { kind: 'import', name: st.file, format: '', plan: planAdd(st.missing.map(ref => ({ ref, from: st.file })), lib.refs), tagIt: false }; draw(); }
  /* ---------- delete for good (only from Removed, after a question; the lid is kept in "deleted" so another window does not bring it back) ---------- */
  function deleteForGood(lids, quiet) {
    const S = new Set(lids), at = nowIso(); lib.refs = lib.refs.filter(e => !S.has(e.lid)); for (const l of S) { lib.deleted[l] = at; ui.sel.delete(l); ui.open.delete(l); }
    if (!quiet) { saveNow(); relink(); draw(); }
  }
  async function askDelete(list) {
    if (!list.length) return;
    const ok = await api.editor.ui.askYes('Delete ' + (list.length === 1 ? 'this reference' : plural(list.length, 'reference')) + ' for good?', 'Its note and tags go too, and this cannot be undone. Figures keep their own copies.', 'Delete for good', true);
    if (!ok || !api) return; deleteForGood(list.map(e => e.lid)); toast('Deleted ' + plural(list.length, 'reference') + ' for good');
  }
  /* ---------- possible duplicates: the same DOI or PMID on two entries, or the same title with another year or author; never merged by itself ---------- */
  let dupMemo = { key: '', pairs: [] };
  function dupPairs() {
    const live = lib.refs.filter(e => !e.removed), key = live.length + ':' + live.reduce((n, e) => n + e.v, 0);
    if (dupMemo.key === key) return dupMemo.pairs;
    const m = new Map(), put = (k, e) => { if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(e); };
    for (const e of live) { const t = R.refKey(e.title); if (t.length >= 12) put('t:' + t, e); if (e.doi) put('d:' + String(e.doi).toLowerCase(), e); if (e.pmid) put('p:' + String(e.pmid), e); }
    const out = [], seen = new Set();
    for (const [k, L] of m) {
      if (L.length < 2 || L.length > 12) continue;   // a title many papers share ("Introduction") is no sign
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j], id = a.lid < b.lid ? a.lid + b.lid : b.lid + a.lid;
        if (seen.has(id) || a.pair === b.lid || b.pair === a.lid || (a.distinct || []).includes(b.lid) || (b.distinct || []).includes(a.lid)) continue;
        seen.add(id); out.push({ a, b, why: dupWhy(a, b, k) });
      }
    }
    dupMemo = { key, pairs: out }; return out;
  }
  const isPre = e => e.type === 'preprint';
  function dupWhy(a, b, k) {
    if (k.startsWith('d:')) return 'Same DOI';
    if (k.startsWith('p:')) return 'Same PMID';
    if (isPre(a) !== isPre(b)) return 'Same title: a preprint and its published version?';
    const w = []; if (String(a.year || '') !== String(b.year || '')) w.push('years ' + (a.year || 'none') + ' and ' + (b.year || 'none'));
    if (R.refKey(firstAuthor(a)) !== R.refKey(firstAuthor(b))) w.push('first authors ' + (firstAuthor(a) || 'none') + ' and ' + (firstAuthor(b) || 'none'));
    if ((a.doi || '') !== (b.doi || '')) w.push(a.doi && b.doi ? 'two DOIs' : 'a DOI on one only');
    return 'Same title' + (w.length ? ', ' + w.join(', ') : '');
  }
  function mergePlan(a, b) {   // the fields that differ, each with a default pick ('a' or 'b'): the value that is there, else the fuller entry's
    const fa = fullness(a) >= fullness(b), rows = [];
    for (const k of FIELDS) { if (k === 'etal') continue; const va = a[k], vb = b[k]; if (same(has(va) ? va : null, has(vb) ? vb : null)) continue; rows.push({ field: k, pick: !has(vb) ? 'a' : !has(va) ? 'b' : fa ? 'a' : 'b' }); }
    return rows;
  }
  function doMerge(a, b, rows) {   // keeps a's lid; b stays under Removed as merged (mergedInto), so Undo or Restore splits them again
    const S = snap([a, b]), o = refOf(a);
    for (const r of rows) if (r.pick === 'b') { if (has(b[r.field])) o[r.field] = JSON.parse(JSON.stringify(b[r.field])); else delete o[r.field]; if (r.field === 'authors') { if (b.etal) o.etal = true; else delete o.etal; } }
    const c = R.refClean(o); if (!c) { toast('Not merged: the result would be empty'); return; }
    for (const k of FIELDS) delete a[k]; Object.assign(a, c);
    a.tags = cleanTags(a.tags.concat(b.tags)); a.note = [a.note, b.note].filter(Boolean).join('\n').slice(0, CAP.note);
    const D = (a.diffs || []).concat(b.diffs || []).filter(d => !same(d.value, a[d.field])); if (D.length) a.diffs = D.slice(0, CAP.diffs); else delete a.diffs;
    if (b.pair && !a.pair && b.pair !== a.lid) a.pair = b.pair;
    b.removed = nowIso(); b.mergedInto = a.lid; ui.sel.delete(b.lid); ui.open.delete(b.lid);
    touch(a); touch(b); ui.preview = null; saveNow(); relink();
    undoToast('Merged into one reference; the other is kept under Removed', S); draw();
  }
  function linkPair(a, b) { const S = snap([a, b]); a.pair = b.lid; b.pair = a.lid; touch(a); touch(b); saveNow(); undoToast('Linked as a preprint and its published version (kept apart: they are cited apart)', S); draw(); }
  function notSame(a, b) { const S = snap([a]); a.distinct = (a.distinct || []).concat([b.lid]).slice(-50); touch(a); saveNow(); undoToast('Marked as two different references', S); draw(); }
  /* ---------- CSL JSON (a small writer; the editor's own refCsl reads it back) ---------- */
  const CSL_TYPE = { article: 'article-journal', preprint: 'article', book: 'book', chapter: 'chapter', conference: 'paper-conference', thesis: 'thesis', report: 'report', web: 'webpage', other: 'document' };
  function toCsl(e, withNote) {
    const o = { id: e.lid, type: CSL_TYPE[e.type] || 'article-journal' };
    if (has(e.authors)) o.author = e.authors.map(a => a.literal ? { literal: a.literal } : Object.assign({ family: a.family }, a.given ? { given: a.given } : {}, a.suffix ? { suffix: a.suffix } : {}));
    if (has(e.year)) o.issued = { 'date-parts': [[/^\d+$/.test(String(e.year)) ? +e.year : String(e.year)]] };
    const map = { title: 'title', container: 'container-title', short: 'container-title-short', volume: 'volume', issue: 'issue', pages: 'page', publisher: 'publisher', doi: 'DOI', url: 'URL', pmid: 'PMID' };
    for (const k of Object.keys(map)) if (has(e[k])) o[map[k]] = String(e[k]);
    if (withNote && e.note) o.note = e.note;
    return o;
  }
  function confirmPreview() {
    const pv = ui.preview; if (!pv || !pv.plan) return;
    const tag = pv.kind === 'import' && pv.tagIt ? 'from ' + pv.name.replace(/\.[A-Za-z0-9]{1,6}$/, '').slice(0, 24) + ', ' + today() : '';
    const S = snap(pv.plan.groups.map(g => g.entry).filter(Boolean)), r = applyPlan(pv.plan, { tag });
    ui.preview = null; relink(); saveNow();
    const msg = [r.added && plural(r.added, 'reference') + ' added', r.filled && plural(r.filled, 'reference') + ' filled in', r.restored && plural(r.restored, 'reference') + ' restored', r.diffs && plural(r.diffs, 'difference') + ' to look at'].filter(Boolean).join(', ');
    if (!msg) toast('Nothing new: everything was already in your library');
    else undoToast(msg, S, () => deleteForGood(r.lids, true));
    if (r.added === 1 && !r.filled) { ui.open.add(r.lids[0]); }   // one new reference: open it, so it can be tagged or cited at once
    draw();
  }
  function editEntry(e) {
    const form = editorFn.refForm();
    const done = c => {
      if (!c) return;
      const before = refOf(e); if (same(before, c)) return;
      const S = snap([e]);
      for (const k of FIELDS) delete e[k]; Object.assign(e, c);
      if (e.diffs) { e.diffs = e.diffs.filter(d => !same(d.value, e[d.field])); if (!e.diffs.length) delete e.diffs; }
      touch(e); const f = followFigure(e, before); saveNow(); relink();
      const others = (idx.byLid.get(e.lid) || []).filter(w => !(w.scope === 'active' && w.name === openName())).length;
      undoToast('Saved' + (f ? ', and updated in “' + figLabel(f.file) + '”' : '') + (others ? '. ' + plural(others, 'other figure keeps its', 'other figures keep their') + ' own copy until opened and updated from here' : ''), S, f ? f.undo : null);
      draw();
    };
    if (form) form(refOf(e), done, 'Edit reference');
    else simpleForm(e, done);
  }
  function simpleForm(e, done) {   // only when this editor has no refForm: the same fields, plain (the editor's refClean reads them)
    const { el } = api.ui, q = {};
    const row = (k, val, area) => el('label', { class: 'rl-frow' }, [el('span', { text: LABEL[k] }), q[k] = el(area ? 'textarea' : 'input', area ? { rows: 3 } : { type: 'text' })]);
    const box = el('div', { class: 'rl-simpleform' }, [row('authors', '', true), row('year'), row('title', '', true), row('container'), row('volume'), row('issue'), row('pages'), row('doi'), row('url'), row('pmid')]);
    for (const k of Object.keys(q)) q[k].value = k === 'authors' ? (e.authors || []).map(a => a.literal || a.family + (a.given ? ', ' + a.given : '')).join('\n') : (e[k] == null ? '' : String(e[k]));
    ui.preview = { kind: 'form', box, ok: () => { const c = R.refClean(Object.assign({ type: e.type }, Object.fromEntries(Object.keys(q).map(k => [k, k === 'authors' ? q[k].value.split('\n').filter(Boolean) : q[k].value])))); ui.preview = null; done(c); draw(); } };
    draw();
  }
  const offerFigure = followFigure;   // (the first slice's name)
  function updateFigureCopy(e) {
    const o = ui.offers.get(e.lid); if (!o) return;
    if (o.file !== openName()) { ui.offers.delete(e.lid); draw(); return; }
    let old = null; try { old = fillEmpty(bare((api.editor.fig.refs() || []).find(r => r.id === o.id) || {}) || {}); } catch (x) { /* none */ }
    try { api.editor.fig.updateRef(o.id, fillEmpty(refOf(e)));   // an emptied field goes in the figure too
      const file = o.file; if (!quiet) api.editor.ui.toastAct('Updated the copy in “' + figLabel(file) + '”', 'Undo', () => { try { if (old && openName() === file) api.editor.fig.updateRef(o.id, old); buildIndex(); draw(); } catch (x) { /* gone */ } });
    } catch (x) { toast('Not updated: ' + x.message); }
    ui.offers.delete(e.lid); buildIndex(); draw();
  }
  function alreadyCited(list) {   // the references of `list` that the open figure already cites (a citation element names them)
    let fr = [], sc = null; try { fr = api.editor.fig.refs() || []; sc = F().scene; } catch (x) { return []; }
    const cited = sc ? citedIn(sc) : new Set();
    return list.filter(e => fr.some(r => cited.has(r.id) && R.refSame(r, e)));
  }
  async function citeOpen(list, style) {
    const name = openName(); if (!name) { toast('No figure is open under Home.'); return; }
    const twice = alreadyCited(list);   // warn, never block: a second citation of the same paper can be on purpose
    if (twice.length) {
      const go = await api.editor.ui.askYes('Cite again?', (twice.length === list.length ? (list.length === 1 ? 'This reference is' : 'These references are') : plural(twice.length, 'of these references is', 'of these references are')) + ' already cited in “' + figLabel(name) + '”. Citing again places a second citation; the reference itself stays in the figure once.', 'Cite again');
      if (!go || !api) return;
    }
    try {
      let cid = null;
      if (typeof citeHere === 'function') cid = citeHere(list.map(libRef), style || 'short');   // eslint-disable-line no-undef   (item 55: the reference and the citation in one undo step, linked to the library)
      else { const ids = api.editor.fig.addRef(list.map(refOf)); cid = api.editor.fig.cite(ids, { style: style || 'short' }); }
      // (usability round 2026-11-27) the citation is placed already: say where, with Show it; a second one never lands on top of the first
      const where = placeCitation(cid);
      let sl = ''; try { const sc = F().scene; if (sc && Array.isArray(sc.slides) && sc.slides.length > 1) sl = 'slide ' + ((api.editor.fig.slides() || []).findIndex(x => x.current) + 1) + ', '; } catch (x) { sl = ''; }
      showPlaced(cid, 'Placed a citation of ' + plural(list.length, 'reference') + ' in “' + String(name).split(/[\\/]/).pop().replace(/\.json$/i, '') + '”, ' + sl + where + '.');
      buildIndex();
    } catch (x) { toast('Not cited: ' + x.message); }
  }
  // where a placed thing lands (the shared rule of the usability round, 2026-11-27). The editor puts a citation at the bottom left; when that
  // place is taken, it moves to api.freeSpot (when the loader has it), else to the first free place left to right, top to bottom.
  let lastSpot = null;
  function freeSpot(w, h, skip) {
    const fig = api.editor.fig, g = fig.get(), W = g.w || 1600, H = g.h || 900, m = Math.round(W * 0.025);
    let boxes = []; try { boxes = (fig.list() || []).filter(o => o.id !== skip).map(o => o.bbox).filter(b => Array.isArray(b) && b[2] > 0 && b[3] > 0); } catch (x) { boxes = []; }
    const hit = (x, y) => boxes.some(b => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]), step = Math.max(8, Math.round(Math.min(W, H) / 60));
    for (let y = m; y + h <= H - m; y += step) for (let x = m; x + w <= W - m; x += step) if (!hit(x, y)) return { x, y };
    const x = lastSpot ? lastSpot.x + 24 : m, y = lastSpot ? lastSpot.y + 24 : m;
    return { x: Math.max(0, Math.min(x, W - w)), y: Math.max(0, Math.min(y, H - h)) };
  }
  function placeCitation(id) {
    const fig = api.editor.fig, g = fig.get(), W = g.w || 1600, H = g.h || 900;
    let L = []; try { L = fig.list() || []; } catch (x) { L = []; }
    const me = L.find(o => o.id === id), b = me && me.bbox, o = (g.objects || []).find(x => x.id === id);
    if (!b || !o || !(b[2] > 0)) return 'at the bottom left';
    const over = L.some(x => x.id !== id && Array.isArray(x.bbox) && x.bbox[2] > 0 && b[0] < x.bbox[0] + x.bbox[2] && b[0] + b[2] > x.bbox[0] && b[1] < x.bbox[1] + x.bbox[3] && b[1] + b[3] > x.bbox[1]);
    let at = { x: b[0], y: b[1] };
    if (over) { at = api.freeSpot ? api.freeSpot(b[2], b[3]) : freeSpot(b[2], b[3], id);
      try { fig.update(id, { x: Math.round(o.x + at.x - b[0]), y: Math.round(o.y + at.y - b[1]) }); } catch (x) { at = { x: b[0], y: b[1] }; } }
    lastSpot = at;
    const cx = at.x + b[2] / 2, cy = at.y + b[3] / 2, v = cy < H / 3 ? 'top' : cy > H * 2 / 3 ? 'bottom' : 'middle', hz = cx < W / 3 ? 'left' : cx > W * 2 / 3 ? 'right' : 'center';
    return 'at the ' + (v === 'middle' && hz === 'center' ? 'center' : v === 'middle' ? hz + ' side' : v + (hz === 'center' ? '' : ' ' + hz));
  }
  function showPlaced(id, msg) { const A = api; try { A.editor.ui.toastAct(msg, 'Show it', () => { try { A.editor.fig.home(false, () => setTimeout(() => { try { A.editor.fig.select([id]); } catch (x) { /* gone */ } }, 60)); } catch (x) { /* none */ } }); } catch (x) { toast(msg); } }
  function removeEntries(list) {
    const S = snap(list), at = nowIso(); list.forEach(e => { e.removed = at; touch(e); ui.sel.delete(e.lid); });
    saveNow(); draw();
    undoToast(plural(list.length, 'reference') + ' removed from your library (figures keep their copies)', S);
  }
  function restoreEntry(e) { const S = snap([e]); delete e.removed; delete e.mergedInto; touch(e); saveNow(); relink(); draw(); undoToast('Restored, with its note and tags', S); }
  function exportText(list, fmt, notes) {
    const L = list.map(refOf).map(r => Object.assign({ authors: [] }, r));
    if (fmt === 'bib') return R.refsBib(L);
    if (fmt === 'csl') return JSON.stringify(list.map(e => toCsl(e, notes)), null, 1) + '\n';
    if (!notes) return R.refsRis(L);
    return list.map((e, i) => { let t = R.refsRis([L[i]]); if (e.note) t = t.replace(/ER {2}- ?\r?\n?$/, 'N1  - ' + e.note.replace(/\s+/g, ' ') + '\r\nER  - \r\n'); return t; }).join('\r\n');
  }
  function doExport(list, fmt, notes, how) {
    if (!list.length) { toast('Nothing to export'); return; }
    const t = exportText(list, fmt, notes), name = 'my-references-' + today() + (fmt === 'bib' ? '.bib' : fmt === 'csl' ? '.json' : '.ris'), what = plural(list.length, 'reference') + (fmt === 'bib' ? ' as BibTeX' : fmt === 'csl' ? ' as CSL JSON' : ' as RIS') + (notes && fmt !== 'bib' && list.some(e => e.note) ? ', with notes' : '');
    if (how === 'copy') { const cc = editorFn.citeCopy(); if (cc) cc(t, what); else navigator.clipboard.writeText(t).then(() => toast(what + ' copied'), () => toast('Could not copy')); return; }
    const dl = editorFn.download(), blob = new Blob([t], { type: fmt === 'bib' ? 'application/x-bibtex' : fmt === 'csl' ? 'application/json' : 'application/x-research-info-systems' });
    if (dl) dl(name, blob); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
    toast('Saved ' + what + ' to your downloads (' + name + ')');
  }

  /* ---------- the list: search, sort, filters ---------- */
  function hay(e) { return [authorsText(e.authors), e.title, e.container, e.short, e.year, e.doi, e.pmid, e.publisher, (e.tags || []).join(' '), e.note].filter(has).join(' ').toLowerCase(); }
  function shownList() {
    const words = ui.q.toLowerCase().split(/\s+/).filter(Boolean);
    let L = lib.refs.filter(e => ui.filter === 'removed' ? !!e.removed : !e.removed);
    if (ui.filter === 'diffs') L = L.filter(e => e.diffs && e.diffs.length);
    if (ui.filter === 'uncited' && idx.state === 'done') L = L.filter(e => !citedCount(e));
    if (ui.filter === 'figdiff') { const st = figState(), S = new Set(st ? st.differ.map(d => d.e) : []); L = L.filter(e => S.has(e)); }
    if (ui.filter === 'dups') { const S = new Set(); for (const p of dupPairs()) { S.add(p.a); S.add(p.b); } L = L.filter(e => S.has(e)); }
    if (ui.tag) L = L.filter(e => e.tags.some(t => t.toLowerCase() === ui.tag.toLowerCase()));
    if (words.length) L = L.filter(e => { const h = hay(e); return words.every(w => h.includes(w)); });
    const by = {
      added: (a, b) => String(b.added).localeCompare(String(a.added)) || lib.refs.indexOf(b) - lib.refs.indexOf(a),
      changed: (a, b) => String(b.changed).localeCompare(String(a.changed)),
      year: (a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0),
      author: (a, b) => firstAuthor(a).localeCompare(firstAuthor(b), undefined, { sensitivity: 'base' }),
      title: (a, b) => String(a.title || '').localeCompare(String(b.title || ''), undefined, { sensitivity: 'base' }),
      cited: (a, b) => citedCount(b) - citedCount(a)
    }[ui.sort] || (() => 0);
    return L.slice().sort((a, b) => by(a, b) || firstAuthor(a).localeCompare(firstAuthor(b)));
  }
  const allTags = () => { const m = new Map(); for (const e of lib.refs) if (!e.removed) for (const t of e.tags) m.set(t.toLowerCase(), { name: t, n: ((m.get(t.toLowerCase()) || {}).n || 0) + 1 }); return [...m.values()].sort((a, b) => a.name.localeCompare(b.name)); };

  /* ---------- drawing (text only: every value goes in as textContent) ---------- */
  const CSS = `
.rl{display:flex;flex-direction:column;gap:12px;max-width:1100px}
.rl-intro{margin:0;color:var(--ink-2);font-size:13.5px;line-height:1.5;max-width:760px}
.rl-intro code{font-size:12.5px;color:var(--ink);background:var(--field);border:1px solid var(--line);border-radius:4px;padding:0 4px}
.rl-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.rl-bar input[type=search]{flex:1 1 220px;min-width:0;height:32px;padding:0 10px;border:1px solid var(--line-strong);border-radius:var(--r);background:var(--field);color:var(--ink);font:inherit;font-size:13.5px}
.rl-bar select{height:32px}
.rl-sp{flex:1}
.rl-exp{display:inline-flex;flex-wrap:wrap;gap:8px;align-items:center}
.rl-exp label{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.rl-expb{display:inline-flex;gap:8px;align-items:center}   /* (polish 2026-12-07) Save… and Copy wrap together on a narrow screen */
.rl-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12.5px;color:var(--muted)}
.rl-chip{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 10px;border:1px solid var(--line);border-radius:999px;background:var(--panel);color:var(--ink-2);font-size:12px;cursor:pointer}
.rl-chip.on{background:var(--accent-soft);border-color:var(--accent-line);color:var(--accent)}
.rl-chip .rl-x{border:0;background:none;color:inherit;padding:0 0 0 2px;font-size:13px;line-height:1;cursor:pointer;height:auto;min-height:0}
html.phone .rl-chip .rl-x{min-width:40px;margin:0 -10px 0 0;padding:0;display:inline-flex;align-items:center;justify-content:center}   /* (polish6) a finger: the × of a tag was 13 px wide */
.rl-status{font-size:12.5px;color:var(--muted);min-height:18px}
.rl-selbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 10px;border:1px solid var(--accent-line);border-radius:10px;background:var(--accent-soft);font-size:13px}
.rl-selbar b{color:var(--accent);font-weight:650}
.rl-selbar{position:sticky;top:6px;z-index:2;box-shadow:0 2px 8px rgba(0,0,0,.12)}   /* (polish 2026-12-07) stays in sight while you tick rows further down */
.rl-selbar[hidden],.rl-pvwrap:empty{display:none}
.rl-acts select,.rl-selbar select{height:30px;max-width:100%}
.rl-acts select:disabled,.rl-selbar select:disabled{opacity:.5;cursor:not-allowed}   /* (rel16) a document's journal sets the style: the list looked as if it could be chosen */
.rl-list{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:10px;background:var(--panel);overflow:hidden}
.rl-row{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:4px 8px;padding:10px 12px;border-top:1px solid var(--line);align-items:start}
.rl-row:first-child{border-top:0}
.rl-row.open{background:var(--hover)}
.rl-row.gone .rl-main{opacity:.7}
.rl-row input[type=checkbox]{margin:3px 0 0}.rl-ck{display:block}
.rl-main{min-width:0;cursor:pointer;border:0;background:none;text-align:left;padding:0;color:inherit;font:inherit;display:block;height:auto;min-height:0;width:100%;white-space:normal;overflow-wrap:anywhere}
.rl-main *{white-space:normal}
.rl-main:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}
.rl-who{font-weight:600;font-size:13.5px;color:var(--ink);overflow-wrap:anywhere}
.rl-who span{font-weight:400;color:var(--muted)}
.rl-title{font-size:13.5px;color:var(--ink);line-height:1.4;margin-top:1px;overflow-wrap:anywhere}
.rl-src{font-size:12px;color:var(--muted);margin-top:2px;overflow-wrap:anywhere}
.rl-side{display:flex;flex-direction:column;align-items:flex-end;gap:4px;font-size:12px;color:var(--muted);white-space:nowrap;min-width:0}
.rl-badge{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11.5px;border:1px solid var(--line);background:var(--bg);color:var(--ink-2)}
.rl-badge.diff{border-color:var(--note-card-line);background:var(--note-card);color:var(--note-btn-ink)}
.rl-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
.rl-tag{font-size:11.5px;padding:0 7px;border-radius:999px;background:var(--accent-soft);color:var(--accent);line-height:18px}
.rl-detail{grid-column:2 / 4;display:flex;flex-direction:column;gap:10px;padding:10px 0 4px}
.rl-full{font-size:13px;line-height:1.5;color:var(--ink-2);padding:8px 10px;border-left:3px solid var(--line-strong);background:var(--field);border-radius:0 6px 6px 0;overflow-wrap:anywhere}
.rl-acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.rl-acts .rl-more,.rl-selbar .rl-more{min-width:30px;padding:0 6px;margin-left:-6px}.rl-fz{flex-basis:100%}
.rl-citeg{display:inline-flex;gap:8px;align-items:stretch;min-width:0;max-width:100%}
.rl-citeg>button:first-child{min-width:0;height:auto;min-height:30px;white-space:normal;text-align:left;overflow-wrap:anywhere}
.rl-citeg>.rl-more{flex:none}
.rl-h{font-size:12px;font-weight:650;color:var(--muted);text-transform:none;margin:0 0 4px}
.rl-note{width:100%;box-sizing:border-box;min-height:54px;padding:6px 8px;border:1px solid var(--line-strong);border-radius:var(--r);background:var(--field);color:var(--ink);font:inherit;font-size:13px;resize:vertical}
.rl-small{font-size:11.5px;color:var(--muted)}
.rl-tagadd{height:26px;width:140px;padding:0 8px;border:1px solid var(--line-strong);border-radius:var(--r);background:var(--field);color:var(--ink);font:inherit;font-size:12.5px}
.rl-cites{display:flex;flex-direction:column;gap:3px;font-size:13px}
.rl-link{border:0;background:none;padding:0;height:auto;min-height:0;color:var(--accent);text-decoration:underline;text-underline-offset:2px;cursor:pointer;font:inherit;font-size:13px}
.rl-diff,.rl-offer{padding:8px 10px;border:1px solid var(--note-card-line);border-radius:8px;background:var(--note-card);color:var(--note-btn-ink);font-size:12.5px;display:flex;flex-direction:column;gap:6px}
.rl-diff .rl-dv{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.rl-diff .rl-dv span{overflow-wrap:anywhere}
.rl-pv{padding:14px 16px;border:1px solid var(--accent-line);border-radius:10px;background:var(--panel);display:flex;flex-direction:column;gap:10px}
.rl-pv h3{margin:0;font-size:15px;color:var(--ink)}
.rl-pv p{margin:0;font-size:13px;color:var(--ink-2);line-height:1.5}
.rl-pvlist{overflow-x:auto;border:1px solid var(--line);border-radius:8px;font-size:12.5px}
.rl-pvrow{display:flex;gap:8px;padding:6px 10px;border-top:1px solid var(--line);align-items:baseline}
.rl-pvrow:first-child{border-top:0}
.rl-pvrow .rl-what{flex:none;width:118px;color:var(--muted)}
.rl-pvrow .rl-what.new{color:#13794d}html.dark .rl-pvrow .rl-what.new{color:var(--ok)}   /* (polish6) the light green read 3.3 : 1 on white */
.rl-pvrow .rl-what.diff{color:var(--note-btn-ink)}
.rl-pvrow .rl-warn,.rl-pv p.rl-warn{color:var(--note-btn-ink)}
.rl-pvrow div{min-width:0;overflow-wrap:anywhere;color:var(--ink-2)}
.rl-paste{width:100%;box-sizing:border-box;min-height:110px;padding:8px;border:1px solid var(--line-strong);border-radius:var(--r);background:var(--field);color:var(--ink);font:12.5px/1.45 ui-monospace,Consolas,monospace}
.rl-empty{padding:28px 20px;text-align:center;color:var(--ink-2);font-size:13.5px;line-height:1.5}
.rl-empty h3{margin:0 0 6px;color:var(--ink);font-size:16px}
.rl-empty .rl-acts{justify-content:center;margin-top:12px}
.rl-more{padding:10px;text-align:center;border-top:1px solid var(--line)}
.rl-fig{padding:8px 12px;border:1px solid var(--accent-line);border-radius:10px;background:var(--accent-soft);color:var(--ink);font-size:13px;display:flex;flex-direction:column;gap:6px;position:relative}
.rl-figline{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.rl-figline span{flex:1 1 260px;min-width:0;overflow-wrap:anywhere}
.rl-figx{align-self:flex-end;font-size:12.5px}
.rl-figwrap:empty{display:none}
.rl-fails{padding:8px 10px;border:1px solid var(--note-card-line);border-radius:8px;background:var(--note-card);color:var(--note-btn-ink);font-size:12.5px;display:flex;flex-direction:column;gap:3px;overflow-wrap:anywhere}
.rl-fails .rl-small{color:inherit}
.rl-lefts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;text-align:left;border-top:0;border-bottom:1px solid var(--line)}
.rl-dup{padding:10px 12px;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:8px}
.rl-duppair{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.rl-dupone{min-width:0;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg)}
.rl-mvals{display:flex;flex-direction:column;gap:4px}
.rl-mpick{display:flex;gap:4px;align-items:baseline;cursor:pointer;overflow-wrap:anywhere}
.rl-mpick input{flex:none}
.rl-mpick b{color:var(--muted);font-weight:650;min-width:14px}
html.phone .rl-duppair,.rl-narrow .rl-duppair{grid-template-columns:1fr}
.rl-frow{display:grid;grid-template-columns:90px 1fr;gap:8px;align-items:start;font-size:13px}
.rl-simpleform{display:flex;flex-direction:column;gap:6px}
html.phone .rl-row,.rl-narrow .rl-row{grid-template-columns:26px minmax(0,1fr)}
html.phone .rl-side,.rl-narrow .rl-side{grid-column:2;flex-direction:row;flex-wrap:wrap;align-items:center;white-space:normal}
html.phone .rl-detail,.rl-narrow .rl-detail{grid-column:1 / 3}
html.phone .rl-pvrow .rl-what,.rl-narrow .rl-pvrow .rl-what{width:88px}
html.phone .rl-sp,.rl-narrow .rl-sp{display:none}
html.phone .rl-exp,.rl-narrow .rl-exp{flex:1 1 100%}
html.phone .rl-bar input[type=search],.rl-narrow .rl-bar input[type=search]{flex-basis:100%}
html.phone .rl-bar>select,.rl-narrow .rl-bar>select{flex:1 1 140px;min-width:0}
/* (phone round 2026-12-09) a finger: a row's tick has a 44 x 48 box to tap, the export's tick line is 40 px, the ▾ beside Cite 40 px wide */
html.phone .rl-ck{display:flex;justify-content:center;min-height:40px;margin:-8px -4px 0 -8px;padding-top:8px}
html.phone .rl-exp label{min-height:40px}
html.phone .rl-acts .rl-more,html.phone .rl-selbar .rl-more{min-width:40px}
`;
  let els = {};
  function build() {
    const { el } = api.ui;
    root.textContent = '';
    const fileIn = el('input', { type: 'file', accept: '.ris,.bib,.bibtex,.enw,.nbib,.txt,.xml,.json', multiple: true, hidden: true, 'aria-hidden': 'true', onchange: async () => { for (const f of [...fileIn.files]) { if (f.size > 50 * 1048576) { toast(f.name + ' is over 50 MB: not read in this first version'); continue; } importText(await fileText(f), f.name); } fileIn.value = ''; } });
    els.search = el('input', { type: 'search', placeholder: 'Search authors, title, journal, year, DOI, tags, notes', 'aria-label': 'Search your references', value: ui.q, oninput: () => { ui.q = els.search.value; ui.shown = PAGE; drawList(); } });
    const opt = (v, t, cur) => el('option', { value: v, text: t, selected: v === cur });
    els.sort = el('select', { 'aria-label': 'Sort', onchange: () => { ui.sort = els.sort.value; remember(); drawList(); } }, [['added', 'Recently added'], ['changed', 'Recently changed'], ['year', 'Year, newest first'], ['author', 'First author'], ['title', 'Title'], ['cited', 'Most cited']].map(([v, t]) => opt(v, t, ui.sort)));
    els.filter = el('select', { 'aria-label': 'Show', onchange: () => { ui.filter = els.filter.value; ui.shown = PAGE; drawList(); } }, [['all', 'All references'], ['uncited', 'Not cited anywhere'], ['diffs', 'With differences'], ['dups', 'Possible duplicates'], ['figdiff', 'Differ from the open figure'], ['removed', 'Removed']].map(([v, t]) => opt(v, t, ui.filter)));
    els.fmt = el('select', { 'aria-label': 'Export format' }, [opt('ris', 'RIS', 'ris'), opt('bib', 'BibTeX', 'ris'), opt('csl', 'CSL JSON', 'ris')]);
    els.notes = el('input', { type: 'checkbox', id: 'rlNotes' });
    root.appendChild(el('div', { class: 'rl' }, [
      el('p', { class: 'rl-intro', title: 'The library is the file my-references.json in your figures folder.' }, ['One library of the references in your figures, kept in a file beside them. Each figure still keeps its own copy of what it cites, so it opens anywhere. Nothing here leaves this computer.']),
      el('div', { class: 'rl-bar' }, [
        el('button', { type: 'button', class: 'primary', text: 'Gather from my figures…', onclick: gather }),
        el('button', { type: 'button', text: 'Import a library file…', onclick: () => fileIn.click() }),
        el('button', { type: 'button', text: 'Add references…', title: 'A DOI, PMID or arXiv id to look up, pasted references, or one filled in by hand', onclick: () => { ui.preview = { kind: 'paste' }; draw(); } }),
        el('span', { class: 'rl-sp' }),
        el('span', { class: 'rl-exp', role: 'group', 'aria-label': 'Export the selected references, or else all shown' }, [
          el('span', { class: 'rl-small', text: 'Export' }), els.fmt,
          el('label', { class: 'rl-small', title: 'Notes go out in RIS (N1) and CSL JSON (note); not in BibTeX yet' }, [els.notes, ' with notes']),
          el('span', { class: 'rl-expb' }, [els.save = el('button', { type: 'button', text: 'Save…', title: 'The selected references, or else all shown', onclick: () => doExport(exportScope(), els.fmt.value, els.notes.checked, 'save') }),
          els.copy = el('button', { type: 'button', text: 'Copy', title: 'The selected references, or else all shown', onclick: () => doExport(exportScope(), els.fmt.value, els.notes.checked, 'copy') })])]),
        els.file = fileIn
      ]),
      els.pv = el('div', { class: 'rl-pvwrap' }),
      els.fig = el('div', { class: 'rl-figwrap' }),
      el('div', { class: 'rl-bar' }, [els.search, els.sort, els.filter]),
      els.chips = el('div', { class: 'rl-chips' }),
      els.selbar = el('div', { class: 'rl-selbar', hidden: true }),
      els.status = el('div', { class: 'rl-status', role: 'status', 'aria-live': 'polite' }),
      els.list = el('div', { class: 'rl-list', role: 'list' })
    ]));
    root.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    root.addEventListener('drop', async e => { const fs = [...((e.dataTransfer && e.dataTransfer.files) || [])].filter(f => /\.(ris|bib|bibtex|enw|nbib|txt|xml|json)$/i.test(f.name)); if (!fs.length) return; e.preventDefault(); e.stopPropagation(); for (const f of fs) { if (f.size > 50 * 1048576) { toast(f.name + ' is over 50 MB: not read in this first version'); continue; } importText(await fileText(f), f.name); } });   // (bug round 11) the same cap as Import…: a dropped file of gigabytes was read whole first
  }
  const exportScope = () => { const L = shownList(); const s = L.filter(e => ui.sel.has(e.lid)); return s.length ? s : L; };
  function remember() { try { localStorage.setItem('fig.tab.references.sort', ui.sort); } catch (e) { /* convenience */ } }
  // keyboard focus survives a redraw: each control in a row carries data-fk (and data-fb, where to go when it is gone, as a removed tag)
  function focusMark() {
    const a = document.activeElement; if (!a || !root || !root.contains(a)) return null;
    const row = els.list && els.list.contains(a) ? a.closest('[data-lid]') : null;
    if (row) return { lid: row.dataset.lid, fk: a.dataset.fk || '', fb: a.dataset.fb || '', at: [...els.list.querySelectorAll('[data-lid]')].indexOf(row) };
    if (els.chips && els.chips.contains(a)) return { chip: [...els.chips.querySelectorAll('button')].indexOf(a) };
    if (els.pv && els.pv.contains(a)) return { pv: true };
    return { other: true };
  }
  function focusBack(k) {
    if (!k || !root) return; const a = document.activeElement; if (a && a !== document.body && a.isConnected) return;
    let t = null;
    if (k.lid) {
      const row = els.list.querySelector('[data-lid="' + k.lid + '"]');
      if (row) t = (k.fk && row.querySelector('[data-fk="' + k.fk + '"]')) || (k.fb && row.querySelector('[data-fk="' + k.fb + '"]')) || row.querySelector('[data-fk="edit"]') || row.querySelector('.rl-main');
      else { const R2 = els.list.querySelectorAll('[data-lid]'); const near = R2[Math.min(k.at, R2.length - 1)]; t = near ? near.querySelector('.rl-main') : els.search; }
    } else if (k.chip != null) { const B = els.chips.querySelectorAll('button'); t = B[Math.min(k.chip, B.length - 1)] || els.search; }
    else if (k.pv) t = (els.pv.querySelector('textarea, button')) || els.search;
    else t = els.search;
    if (t) try { t.focus({ preventScroll: true }); } catch (e) { /* fine */ }
  }
  function draw() { if (!root || !els.list) return; const k = focusMark(); drawPreview(); drawFig(); drawChips(); drawListOnly(); focusBack(k); }
  function drawFig() {   // a line when the open figure's copies differ from the library, or it holds references the library lacks
    const { el } = api.ui; if (!els.fig) return; els.fig.textContent = '';
    const st = figState(); if (!st || (!st.differ.length && !st.missing.length)) return;
    const hide = st.file + '|' + st.differ.map(d => d.e.lid + d.e.v).join() + '|' + st.missing.length; if (ui.figHide === hide) return;
    const parts = [];
    if (st.differ.length) parts.push(el('div', { class: 'rl-figline' }, [el('span', { text: 'The open figure, “' + figLabel(st.file) + '”, has its own copies of ' + plural(st.differ.length, 'reference') + ' that differ from your library.' }),
      el('button', { type: 'button', class: 'primary', text: 'Update ' + (st.differ.length === 1 ? 'it' : 'them') + ' in the figure', onclick: () => updateFigureAll(st) }),
      el('button', { type: 'button', text: 'Show ' + (st.differ.length === 1 ? 'it' : 'them'), onclick: () => { ui.filter = 'figdiff'; if (els.filter) els.filter.value = 'figdiff'; ui.q = ''; if (els.search) els.search.value = ''; ui.shown = PAGE; st.differ.forEach(d => ui.open.add(d.e.lid)); draw(); } })]));
    if (st.missing.length) parts.push(el('div', { class: 'rl-figline' }, [el('span', { text: plural(st.missing.length, 'reference') + ' in “' + figLabel(st.file) + '”' + (st.missing.length === 1 ? ' is' : ' are') + ' not in your library yet.' }),
      el('button', { type: 'button', text: 'Add ' + (st.missing.length === 1 ? 'it' : 'them') + '…', onclick: () => addFromFigure(st) })]));
    parts.push(el('button', { type: 'button', class: 'rl-link rl-figx', text: 'Not now', onclick: () => { ui.figHide = hide; drawFig(); } }));
    els.fig.appendChild(el('div', { class: 'rl-fig', role: 'note' }, parts));
  }
  function drawStatus() {
    if (!els.status) return;
    const live = lib.refs.filter(e => !e.removed).length, rem = lib.refs.length - live, d = lib.refs.filter(e => !e.removed && e.diffs && e.diffs.length).length;
    for (const b of [els.save, els.copy]) if (b) { b.disabled = !live; b.title = live ? 'The selected references, or else all shown' : 'Nothing to export yet: your library is empty'; }   // (polish 2026-12-07)
    const parts = [plural(live, 'reference') + ' in your library'];
    if (d) parts.push(plural(d, 'with differences', 'with differences'));
    if (rem) parts.push(nf(rem) + ' removed');
    const dp = lib.loaded ? dupPairs().length : 0; if (dp) parts.push(plural(dp, 'possible duplicate'));
    parts.push(idx.state === 'reading' ? 'reading figures for “cited in”: ' + idx.done + ' of ' + (idx.total || '…') : idx.state === 'failed' ? '“cited in” could not be read' : idx.state === 'done' ? '“cited in” from ' + plural(idx.figs.length, 'figure') : '');
    els.status.textContent = parts.filter(Boolean).join(' · ');
  }
  function drawChips() {
    const { el } = api.ui, T = allTags(); els.chips.textContent = '';
    if (!T.length) return;
    els.chips.appendChild(el('span', { text: 'Tags:' }));
    for (const t of T) els.chips.appendChild(el('button', { type: 'button', class: 'rl-chip' + (ui.tag.toLowerCase() === t.name.toLowerCase() ? ' on' : ''), 'aria-pressed': ui.tag.toLowerCase() === t.name.toLowerCase() ? 'true' : 'false', text: t.name + ' · ' + t.n, onclick: () => { ui.tag = ui.tag.toLowerCase() === t.name.toLowerCase() ? '' : t.name; ui.shown = PAGE; draw(); } }));
  }
  function drawSelbar(L) {
    const { el } = api.ui, S = lib.refs.filter(e => ui.sel.has(e.lid) && !e.removed);
    els.selbar.textContent = ''; els.selbar.hidden = !S.length; if (!S.length) return;
    const style = styleSelect();
    els.selbar.append(el('b', { text: S.length + ' selected' }),
      ...citeButtons(S, style, 'cite-sel'), style,
      el('button', { type: 'button', text: 'Add a tag…', onclick: async () => { const t = cleanTags([await api.editor.ui.askText('Tag for ' + plural(S.length, 'reference'), '') || ''])[0]; if (!t || !api) return; const U = snap(S); S.forEach(e => { if (!e.tags.some(x => x.toLowerCase() === t.toLowerCase())) { e.tags.push(t); touch(e); } }); saveNow(); undoToast('Tagged ' + plural(S.length, 'reference') + ' “' + t + '”', U); draw(); } }),
      el('button', { type: 'button', text: 'Remove a tag…', onclick: async () => { const t = cleanTags([await api.editor.ui.askText('Tag to take off ' + plural(S.length, 'reference'), ui.tag || '') || ''])[0]; if (!t || !api) return; const hit = S.filter(e => e.tags.some(x => x.toLowerCase() === t.toLowerCase())); if (!hit.length) { toast('None of them has the tag “' + t + '”'); return; } const U = snap(hit); hit.forEach(e => { e.tags = e.tags.filter(x => x.toLowerCase() !== t.toLowerCase()); touch(e); }); saveNow(); undoToast('Took “' + t + '” off ' + plural(hit.length, 'reference'), U); draw(); } }),
      el('button', { type: 'button', class: 'hmdanger', text: 'Remove', onclick: () => removeEntries(S) }),
      el('button', { type: 'button', text: 'Select all shown', onclick: () => { L.forEach(e => ui.sel.add(e.lid)); drawList(); } }),
      el('button', { type: 'button', text: 'Clear selection', onclick: () => { ui.sel.clear(); drawList(); } }));
  }
  /* ---------- Cite in…: the citation goes where you last worked in this window (item 55) ----------
     The editor keeps this window's record of recent targets (citeTargets: the figure, poster or presentation with its shown slide, and the document
     at its cursor; never in a file, never sent). The button names the newest; its ▾ menu lists the others. A figure that is not open here opens and
     the citation is placed once it is read (citeWantPut); a document is cited by the document's own citeAt (in this window, another window that
     holds it open, or its file). A named version stands still: the button says so and offers a working copy. */
  const libRef = e => Object.assign(refOf(e), { lib: e.lid, libv: e.v });
  const cutName = (n, k) => { const t = String(n); return t.length > (k || 40) ? t.slice(0, (k || 40) - 1) + '…' : t; };
  function citeTargetsNow() {
    let L = []; try { L = typeof citeTargets === 'function' ? citeTargets() : []; } catch (x) { L = []; }   // eslint-disable-line no-undef
    const docs = api.has('documents'); L = (Array.isArray(L) ? L : []).filter(t => t && (t.k === 'fig' || (t.k === 'doc' && docs)));
    const open = openName(); if (open && !L.some(t => t.k === 'fig' && t.name === open)) L.push({ k: 'fig', name: open, open: true, as: 'fig' });   // (an editor without the record: the open figure)
    return L;
  }
  function targetName(t) { return t.k === 'doc' ? t.name : figLabel(t.name); }
  function targetLabel(t) {
    const nm = '“' + cutName(targetName(t)) + '”';
    if (t.k === 'doc') return 'Cite in the document ' + nm + ', at the cursor';
    if (t.as === 'deck') return 'Cite in the presentation ' + nm + (t.n ? ', slide ' + t.n : '');
    return 'Cite in the ' + (t.as === 'poster' ? 'poster ' : 'figure ') + nm;
  }
  // the button, its ▾ menu and (for a named version) the line that says why it cannot cite there
  function citeButtons(list, style, fk) {
    const { el } = api.ui, L = citeTargetsNow(), t = L[0];
    if (t && t.k === 'doc') { style.disabled = true; style.title = 'The document’s journal sets the style'; style.setAttribute('aria-label', 'Citation style: the document’s journal sets it'); }
    else if (t && t.as === 'poster') { style.disabled = true; style.title = 'The poster sets the style: the one its citations use, else Numbered [1]'; style.setAttribute('aria-label', 'Citation style: the poster sets it'); }   // (item 116) as Add citation there
    let main;
    if (!t) main = el('button', { type: 'button', 'data-fk': fk, text: 'Cite…', title: 'Open a figure, poster, presentation or document first: the citation goes where you last worked', onclick: () => openSomething() });
    else if (t.k === 'fig' && t.fz) main = el('button', { type: 'button', 'data-fk': fk, text: 'Make a working copy and cite there', title: '“' + targetName(t) + '” is a named version and stands still', onclick: () => citeTo(t, list, style.value) });
    else main = el('button', { type: 'button', 'data-fk': fk, text: targetLabel(t), title: targetLabel(t).replace(cutName(targetName(t)), targetName(t)) + (t.k === 'fig' && !t.open ? ' (opens it, then places the citation)' : ''), onclick: () => citeTo(t, list, style.value) });
    const more = el('button', { type: 'button', class: 'rl-more', 'data-fk': fk + '-more', 'aria-haspopup': 'menu', 'aria-label': 'Cite somewhere else', title: 'Cite somewhere else', text: '▾', onclick: ev => citeMenu(ev, list, style.value) });
    const out = [el('span', { class: 'rl-citeg' }, [main, more])];   // (rel16) the button and its ▾ stay together (on a phone the ▾ wrapped onto a line of its own)
    if (t && t.k === 'fig' && t.fz) out.push(el('span', { class: 'rl-small rl-fz', role: 'note', text: '“' + targetName(t) + (t.frozen ? ' — ' + t.frozen : '') + '” is a named version and stands still.' }));
    return out;
  }
  function citeMenu(ev, list, style) {
    const L = citeTargetsNow(), items = [];
    for (const t of L.slice(1)) { if (t.k === 'fig' && t.fz) continue; items.push({ t: t.k === 'fig' && !t.open ? 'Open “' + cutName(targetName(t)) + '” and cite there' : targetLabel(t), f: () => citeTo(t, list, style) }); }
    if (items.length) items.push('-');
    items.push({ t: 'Open a figure or document…', f: () => openSomething() });
    if (typeof showMenu === 'function') { const r = ev.currentTarget.getBoundingClientRect(); showMenu(items, r.left, r.bottom + 2); }   // eslint-disable-line no-undef
    else items.filter(x => x !== '-')[0].f();
  }
  function openSomething() { try { if (typeof homeShow === 'function') homeShow('figures'); } catch (x) { toast('Open a figure from Home first.'); } }   // eslint-disable-line no-undef
  async function citeTo(t, list, style) {
    if (!t || !list.length) return;
    if (t.k === 'doc') return citeDoc(t, list);
    if (t.fz) {   // a named version: a working copy first (the editor's own File ▾ action), the citation is placed in it once it opens
      if (!t.open || typeof nvWorkCopy !== 'function' || typeof citeWantPut !== 'function') { toast('“' + targetName(t) + '” is a named version and stands still: open it and make a working copy to cite there.'); return; }   // eslint-disable-line no-undef
      citeWantPut('', list.map(libRef), style, null, t.name); try { await nvWorkCopy(); } catch (x) { toast(String(x && x.message || x)); } return;   // eslint-disable-line no-undef
    }
    if (t.open && t.name === openName()) return citeOpen(list, style);
    if (typeof citeWantPut !== 'function') { toast('Open “' + targetName(t) + '” first, then cite.'); return; }   // eslint-disable-line no-undef
    let have = true; try { have = (await F().listFiles('') || []).some(f => f.name === t.name); } catch (x) { have = true; }
    if (!have) { try { if (typeof citeRecentDrop === 'function') citeRecentDrop('fig', t.name); } catch (x) { /* fine */ } toast('“' + targetName(t) + '” is not among your figures any more (renamed, archived or deleted): nothing was cited.'); drawList(); return; }   // eslint-disable-line no-undef
    citeWantPut(t.name, list.map(libRef), style, t.slide);   // eslint-disable-line no-undef
    await saveNow(); try { F().openFile(t.name); } catch (x) { toast('Could not open “' + targetName(t) + '”.'); }
  }
  async function citeDoc(t, list) {
    let D = null; try { D = await api.use('documents'); } catch (x) { D = null; }
    if (!D || typeof D.citeAt !== 'function') { toast('The document cannot be reached here: nothing was cited.'); return; }
    let r = null; try { r = await D.citeAt(t.name, list.map(e => Object.assign(refOf(e), { lid: e.lid, libv: e.v }))); } catch (x) { r = { ok: false, msg: 'Not cited: ' + (x && x.message || x) }; }
    if (!r || !api) return;
    if (r.gone) { try { if (typeof citeRecentDrop === 'function') citeRecentDrop('doc', t.name); } catch (x) { /* fine */ } drawList(); }   // eslint-disable-line no-undef
    if (r.ok && typeof r.undo === 'function') { try { api.editor.ui.toastAct(r.msg, 'Undo', () => r.undo()); } catch (x) { toast(r.msg); } } else toast(r.msg || (r.ok ? 'Cited.' : 'Not cited.'));
  }
  function styleSelect() {
    const D = editorFn.citeDefs(), S = D ? D().STYLES : [['short', 'Short for slides'], ['authoryear', 'Author–year'], ['num', 'Numbered [1]'], ['vancouver', 'Full reference (Vancouver)'], ['apa', 'Full reference (APA)']];
    let cur = 'short'; try { cur = localStorage.getItem('fig.tab.references.style') || 'short'; } catch (e) { /* convenience */ }
    const s = api.ui.el('select', { 'aria-label': 'Citation style', onchange: () => { try { localStorage.setItem('fig.tab.references.style', s.value); } catch (e) { /* convenience */ } } }, S.map(([v, t]) => api.ui.el('option', { value: v, text: t, selected: v === cur })));
    return s;
  }
  function drawList() { const k = focusMark(); drawListOnly(); focusBack(k); }
  // (item 54) this window's place: the list shown (its filter), the entry open last, the search and the tag
  function placeHere() { if (!api || !lib.loaded) return; const o = [...ui.open].filter(l => lib.refs.some(e => e.lid === l)).pop() || '', e = o ? lib.refs.find(x => x.lid === o) : null; api.place({ view: ui.filter, item: o, sub: { q: String(ui.q || '').slice(0, 200), tag: String(ui.tag || '').slice(0, 200), name: e ? String(e.title || '').slice(0, 120) : '' } }); }
  function drawListOnly(...a) { return api && root ? api.ui.redraw(root, () => drawListOnlyInPlace(...a)) : drawListOnlyInPlace(...a); }   // (item 75) drawn again in place: every scroll and the focus stay
  function drawListOnlyInPlace() {
    const { el } = api.ui; drawStatus(); placeHere();
    if (!els.list) return;
    els.list.textContent = ''; els.list.parentNode.classList.toggle('rl-narrow', root.clientWidth > 0 && root.clientWidth < 620);
    if (!lib.loaded) { els.list.appendChild(el('div', { class: 'rl-empty', text: 'Reading your library…' })); return; }
    if (lib.error) els.list.appendChild(el('div', { class: 'rl-diff', role: 'alert', text: lib.error + ' Nothing will be written over it from this tab.' }));
    const L = shownList(); drawSelbar(L);
    if (!lib.refs.length) {
      let asked = false; try { asked = !!localStorage.getItem('fig.tab.references.asked'); } catch (e) { /* convenience */ }
      els.list.appendChild(el('div', { class: 'rl-empty' }, [el('h3', { text: 'Your library is empty' }),
        el('p', { text: asked ? 'Gather the references of your figures, import a library file (RIS, BibTeX, EndNote, CSL JSON, PubMed), or paste references.' : 'Gather the references of your figures into one library? I will show you what I find first; your figures are not changed.' }),
        el('div', { class: 'rl-acts' }, [el('button', { type: 'button', class: 'primary', text: 'Gather from my figures…', onclick: gather }),
          el('button', { type: 'button', text: 'Import a library file…', onclick: () => { if (els.file) els.file.click(); } }),   // (polish 2026-12-07) the other two ways in, for a folder whose figures cite nothing yet
          el('button', { type: 'button', text: 'Add references…', onclick: () => { ui.preview = { kind: 'paste' }; draw(); } })])]));
      return;
    }
    if (!L.length) { els.list.appendChild(el('div', { class: 'rl-empty', text: ui.filter === 'removed' ? 'Nothing removed.' : ui.filter === 'dups' ? 'No possible duplicates.' : ui.filter === 'figdiff' ? 'The open figure\'s copies match your library.' : 'No reference matches.' })); return; }
    if (ui.filter === 'dups' && !ui.q && !ui.tag) { drawDups(); return; }
    if (ui.filter === 'removed') els.list.appendChild(el('div', { class: 'rl-more rl-lefts' }, [el('span', { class: 'rl-small', text: 'Removed references keep their note and tags until deleted for good. Figures keep their own copies either way.' }),
      el('button', { type: 'button', class: 'hmdanger', text: 'Delete ' + (L.length === 1 ? 'it' : 'all ' + nf(L.length)) + ' for good…', onclick: () => askDelete(L) })]));
    for (const e of L.slice(0, ui.shown)) els.list.appendChild(rowOf(e));
    if (L.length > ui.shown) els.list.appendChild(el('div', { class: 'rl-more' }, [el('button', { type: 'button', text: 'Show more (' + (L.length - ui.shown) + ' left)', onclick: () => { ui.shown += PAGE; drawList(); } })]));
  }
  function drawDups() {   // possible duplicates as pairs: Merge…, Preprint and published, Not the same
    const { el } = api.ui, P = dupPairs(), mini = (e, tag) => el('div', { class: 'rl-dupone' }, [el('div', { class: 'rl-small', text: tag + ' · added ' + e.added + (citedCount(e) ? ' · cited in ' + plural(citedCount(e), 'figure') : '') }),
      el('div', { class: 'rl-who' }, [who(e), el('span', { text: e.year != null ? ' · ' + e.year : '' })]), el('div', { class: 'rl-title', text: e.title || '(no title)' }),
      el('div', { class: 'rl-src', text: [e.type === 'preprint' ? 'preprint' : '', e.short || e.container, e.volume && 'vol. ' + e.volume, e.doi && 'doi:' + e.doi, e.pmid && 'PMID ' + e.pmid].filter(Boolean).join(' · ') })]);
    els.list.appendChild(el('div', { class: 'rl-more rl-lefts' }, [el('span', { class: 'rl-small', text: plural(P.length, 'pair') + ' that may be the same reference. Nothing is merged unless you choose it, and a merge can be undone (the other copy stays under Removed).' })]));
    for (const p of P.slice(0, ui.shown)) {
      const pre = isPre(p.a) !== isPre(p.b) && !p.why.startsWith('Same DOI');
      els.list.appendChild(el('div', { class: 'rl-dup', role: 'listitem', 'data-lid': p.a.lid }, [
        el('div', { class: 'rl-h', text: p.why }),
        el('div', { class: 'rl-duppair' }, [mini(p.a, 'A'), mini(p.b, 'B')]),
        el('div', { class: 'rl-acts' }, [
          el('button', { type: 'button', class: pre ? '' : 'primary', 'data-fk': 'merge', text: 'Merge…', onclick: () => { const [a, b] = fullness(p.a) >= fullness(p.b) ? [p.a, p.b] : [p.b, p.a]; ui.preview = { kind: 'merge', a, b, rows: mergePlan(a, b) }; draw(); if (els.pv) els.pv.scrollIntoView({ block: 'nearest' }); } }),
          pre ? el('button', { type: 'button', class: 'primary', 'data-fk': 'pair', text: 'A preprint and its published version', onclick: () => linkPair(p.a, p.b) }) : null,
          el('button', { type: 'button', 'data-fk': 'distinct', text: 'Not the same', onclick: () => notSame(p.a, p.b) })])]));
    }
    if (P.length > ui.shown) els.list.appendChild(el('div', { class: 'rl-more' }, [el('button', { type: 'button', text: 'Show more (' + nf(P.length - ui.shown) + ' left)', onclick: () => { ui.shown += PAGE; drawList(); } })]));
  }
  function addByHand(text) {   // the editor's own form, empty (or with what was typed); the same "same reference" rule decides new or known
    const form = editorFn.refForm(), done = c => {
      if (!c || !api) return;
      const P = planAdd([{ ref: c, from: 'filled in by hand' }], lib.refs), g = P.groups[0];
      if (g && g.entry && !g.entry.removed && !g.fills.length && !g.diffs.length) { ui.open.add(g.entry.lid); ui.preview = null; ui.q = ''; if (els.search) els.search.value = ''; draw(); toast('Already in your library: opened it'); return; }
      ui.preview = { kind: 'import', name: 'the form', format: '', plan: P, tagIt: false }; confirmPreview();
    };
    if (form) form(text ? { authors: [], title: text } : { authors: [] }, done, 'New reference');
    else simpleForm({ authors: [], tags: [] }, done);
  }
  function rowOf(e) {
    const { el } = api.ui, open = ui.open.has(e.lid), n = idx.state === 'done' ? citedCount(e) : null, held = (idx.byLid.get(e.lid) || []).length;
    const cb = el('input', { type: 'checkbox', 'data-fk': 'cb', 'aria-label': 'Select ' + who(e) + ' ' + (e.year || ''), title: 'Shift-click selects a range; Ctrl+A selects all shown', onclick: ev => {
      const L = shownList();
      if (ev.shiftKey && ui.lastSel && ui.lastSel !== e.lid) {   // a range, as on Figures
        const i = L.findIndex(x => x.lid === ui.lastSel), j = L.findIndex(x => x.lid === e.lid);
        if (i >= 0 && j >= 0) { const on = cb.checked; for (let k = Math.min(i, j); k <= Math.max(i, j); k++) { if (on) ui.sel.add(L[k].lid); else ui.sel.delete(L[k].lid); } ui.lastSel = e.lid; drawList(); return; }
      }
      if (cb.checked) ui.sel.add(e.lid); else ui.sel.delete(e.lid); ui.lastSel = e.lid; drawSelbar(L);
    } }); cb.checked = ui.sel.has(e.lid);
    const src = [e.short || e.container, e.volume && ('vol. ' + e.volume), e.doi && ('doi:' + e.doi), !e.doi && e.pmid && ('PMID ' + e.pmid)].filter(Boolean).join(' · ');
    const main = el('button', { type: 'button', class: 'rl-main', 'data-fk': 'main', 'aria-expanded': open ? 'true' : 'false', onclick: () => { if (ui.open.has(e.lid)) ui.open.delete(e.lid); else ui.open.add(e.lid); drawList(); } }, [
      el('div', { class: 'rl-who' }, [who(e), el('span', { text: e.year != null ? ' · ' + e.year : '' })]),
      el('div', { class: 'rl-title', text: e.title || '(no title)' }),
      src ? el('div', { class: 'rl-src', text: src }) : null,
      e.tags.length ? el('div', { class: 'rl-tags' }, e.tags.map(t => el('span', { class: 'rl-tag', text: t }))) : null]);
    const side = el('div', { class: 'rl-side' }, [
      el('span', { text: n == null ? 'cited in …' : n ? 'cited in ' + plural(n, 'figure') : held ? 'in ' + plural(held, 'figure') + ', not cited' : 'not in a figure' }),
      e.diffs && e.diffs.length ? el('span', { class: 'rl-badge diff', text: plural(e.diffs.length, 'difference') }) : null,
      e.removed ? el('span', { class: 'rl-badge', text: 'removed' }) : null,
      e.note ? el('span', { class: 'rl-badge', text: 'note' }) : null,
      e.pair ? el('span', { class: 'rl-badge', text: isPre(e) ? 'has a published version' : 'has a preprint' }) : null,
      ui.busy === e.lid ? el('span', { class: 'rl-badge', text: 'looking up…' }) : null]);
    const row = el('div', { class: 'rl-row' + (open ? ' open' : '') + (e.removed ? ' gone' : ''), role: 'listitem', 'data-lid': e.lid }, [el('label', { class: 'rl-ck' }, [cb]), main, side]);   // (phone round) the label: a finger-sized box around the 20 px tick
    if (open) row.appendChild(detailOf(e));
    return row;
  }
  function detailOf(e) {
    const { el } = api.ui, full = (() => { try { return plain(R.citeVanc(Object.assign({ authors: [] }, refOf(e)), { doi: true })); } catch (x) { return e.title || ''; } })();
    const box = el('div', { class: 'rl-detail' });
    box.appendChild(el('div', { class: 'rl-full', text: full }));
    if (e.removed) {
      const into = e.mergedInto && lib.refs.find(x => x.lid === e.mergedInto);
      box.appendChild(el('div', { class: 'rl-acts' }, [el('span', { class: 'rl-small', text: (into ? 'Merged into ' + who(into) + ' ' + (into.year || '') + ' on ' : 'Removed ') + e.removed.slice(0, 10) + '. Its note and tags are kept.' }),
        el('button', { type: 'button', class: 'primary', 'data-fk': 'restore', text: into ? 'Restore (split again)' : 'Restore', onclick: () => restoreEntry(e) }),
        el('button', { type: 'button', class: 'hmdanger', 'data-fk': 'delete', 'data-fb': 'restore', text: 'Delete for good…', onclick: () => askDelete([e]) })]));
      return box;
    }
    const style = styleSelect();
    box.appendChild(el('div', { class: 'rl-acts' }, [
      el('button', { type: 'button', 'data-fk': 'edit', text: 'Edit…', onclick: () => editEntry(e) }),
      e.doi || e.pmid ? el('button', { type: 'button', 'data-fk': 'look', text: ui.busy === e.lid ? 'Looking up…' : 'Look up', disabled: ui.busy === e.lid, title: 'Ask ' + (e.doi ? 'Crossref' : 'PubMed') + ' for this reference (asks first; only the identifier is sent)', onclick: () => lookupEntry(e) }) : null,
      ...citeButtons([e], style, 'cite'), style,
      el('button', { type: 'button', class: 'hmdanger', 'data-fk': 'remove', text: 'Remove', onclick: () => removeEntries([e]) })]));
    const o = ui.offers.get(e.lid);
    if (o && o.file === openName()) box.appendChild(el('div', { class: 'rl-offer', role: 'note' }, [
      el('div', { text: 'The open figure, “' + figLabel(o.file) + '”, has its own copy of this reference, which now differs from your library. Figures are not updated by themselves yet.' }),
      el('div', { class: 'rl-acts' }, [el('button', { type: 'button', class: 'primary', 'data-fk': 'upd', 'data-fb': 'edit', text: 'Update the copy in “' + figLabel(o.file) + '”', onclick: () => updateFigureCopy(e) }), el('button', { type: 'button', 'data-fk': 'keep', 'data-fb': 'edit', text: 'Keep it as it is', onclick: () => { ui.offers.delete(e.lid); drawList(); } })])]));
    if (e.diffs && e.diffs.length) {
      const d = el('div', { class: 'rl-diff' }, [el('div', { text: 'Other copies of this reference differ. Your library keeps the fullest copy; pick a value to use it, or dismiss it.' })]);
      e.diffs.forEach((x, i) => d.appendChild(el('div', { class: 'rl-dv' }, [el('span', { text: LABEL[x.field] + ': library has “' + valText(x.field, e[x.field]) + '”, ' + (fromLabel(x.from) || 'another copy') + ' has “' + valText(x.field, x.value) + '”' }),
        el('button', { type: 'button', 'data-fk': 'use' + i, 'data-fb': 'use0', text: 'Use this', onclick: () => { const S = snap([e]); let f = null; const c = R.refClean(Object.assign(refOf(e), { [x.field]: x.value })); if (c) { const before = refOf(e); for (const k of FIELDS) delete e[k]; Object.assign(e, c); f = followFigure(e, before); } e.diffs = e.diffs.filter(y => y.field !== x.field); if (!e.diffs.length) delete e.diffs; touch(e); saveNow(); relink(); undoToast('Now ' + LABEL[x.field] + ' “' + valText(x.field, x.value).slice(0, 60) + '”' + (f ? ', also in ' + f.file : ''), S, f ? f.undo : null); draw(); } }),
        el('button', { type: 'button', 'data-fk': 'dis' + i, 'data-fb': 'dis0', text: 'Dismiss', onclick: () => { const S = snap([e]); e.diffs.splice(i, 1); if (!e.diffs.length) delete e.diffs; touch(e); saveNow(); undoToast('Difference dismissed', S); drawList(); } })])));
      box.appendChild(d);
    }
    // tags
    const tagIn = el('input', { class: 'rl-tagadd', 'data-fk': 'tagadd', type: 'text', placeholder: 'Add a tag', 'aria-label': 'Add a tag', maxlength: CAP.tag, onkeydown: ev => { if (ev.key === 'Enter') { ev.preventDefault(); const t = cleanTags([tagIn.value])[0]; if (t && !e.tags.some(x => x.toLowerCase() === t.toLowerCase())) { e.tags.push(t); touch(e); saveNow(); draw(); } } } });
    box.appendChild(el('div', null, [el('div', { class: 'rl-h', text: 'Tags' }), el('div', { class: 'rl-chips' }, e.tags.map(t => el('span', { class: 'rl-chip on' }, [t, el('button', { type: 'button', class: 'rl-x', 'data-fk': 'tagx' + e.tags.indexOf(t), 'data-fb': 'tagadd', 'aria-label': 'Remove the tag ' + t, text: '×', onclick: () => { const S = snap([e]); e.tags = e.tags.filter(x => x !== t); touch(e); saveNow(); undoToast('Tag “' + t + '” taken off', S); draw(); } })])).concat([tagIn]))]));
    // note (library only: never copied into a figure, and into an export only when ticked)
    const note = el('textarea', { class: 'rl-note', 'data-fk': 'note', maxlength: CAP.note, 'aria-label': 'Note', placeholder: 'A short note, kept in your library only (for example: used for the Fig. 2 claim)' }); note.value = e.note || '';
    const cnt = el('span', { class: 'rl-small', text: (e.note || '').length + ' / ' + CAP.note });
    note.addEventListener('input', () => { e.note = note.value.slice(0, CAP.note); cnt.textContent = e.note.length + ' / ' + CAP.note; touch(e); saveSoon(); });
    note.addEventListener('blur', () => { if (dirty) saveNow(); });
    box.appendChild(el('div', null, [el('div', { class: 'rl-h' }, ['Note ', cnt]), note]));
    // cited in
    const where = idx.byLid.get(e.lid) || [];
    const cites = el('div', { class: 'rl-cites' });
    if (idx.state !== 'done') cites.appendChild(el('span', { class: 'rl-small', text: 'Reading the figures…' }));
    else if (!where.length) cites.appendChild(el('span', { class: 'rl-small', text: 'No figure in this folder holds it.' }));
    else for (const w of where) cites.appendChild(el('div', null, [
      w.scope === 'active' && w.name !== openName() ? el('button', { type: 'button', class: 'rl-link', 'data-fk': 'open:' + where.indexOf(w), text: figLabel(w.name), title: 'Open ' + figLabel(w.name), onclick: () => { saveNow().then(() => F().openFile(w.name)); } }) : el('span', { text: figLabel(w.name) }),
      el('span', { class: 'rl-small', text: (w.scope === 'archive' ? ' · archived' : '') + (w.name === openName() && w.scope === 'active' ? ' · open now' : '') + (w.cited ? ' · cited' : ' · in its list, not cited') })]));
    box.appendChild(el('div', null, [el('div', { class: 'rl-h', text: 'Cited in' }), cites]));
    const pr = e.pair && lib.refs.find(x => x.lid === e.pair && !x.removed);
    if (pr) box.appendChild(el('div', { class: 'rl-small' }, [(isPre(e) ? 'Published version: ' : 'Preprint: ') + who(pr) + ' ' + (pr.year || '') + ', ' + (pr.title || '') + ' ',
      el('button', { type: 'button', class: 'rl-link', 'data-fk': 'pair', text: 'Show it', onclick: () => { ui.open.add(pr.lid); ui.q = pr.doi || pr.title || ''; if (els.search) els.search.value = ui.q; ui.filter = 'all'; if (els.filter) els.filter.value = 'all'; drawList(); } }),
      ' · ', el('button', { type: 'button', class: 'rl-link', 'data-fk': 'unpair', text: 'Unlink', onclick: () => { const S = snap([e, pr]); delete e.pair; delete pr.pair; touch(e); touch(pr); saveNow(); undoToast('Unlinked', S); draw(); } })]));
    box.appendChild(el('div', { class: 'rl-small', text: 'Added ' + e.added + ' · changed ' + String(e.changed).slice(0, 10) + ' · version ' + e.v, title: 'Library id ' + e.lid }));
    return box;
  }
  function drawPreview() {
    const { el } = api.ui, pv = ui.preview; if (!els.pv) return;
    els.pv.textContent = ''; if (!pv) return;
    const close = el('button', { type: 'button', text: 'Cancel', onclick: () => { ui.preview = null; draw(); } });
    if (pv.kind === 'paste') {
      const ta = el('textarea', { class: 'rl-paste', placeholder: 'One DOI, PMID or arXiv id per line (10.5555/…, PMID 12345678, arXiv:2101.00001), or references as RIS, BibTeX, EndNote, CSL JSON or PubMed text, or formatted references, one per line.', 'aria-label': 'References or identifiers' });
      ta.value = pv.text || ''; ta.addEventListener('input', () => { pv.text = ta.value; });
      ta.addEventListener('keydown', ev => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); if (ta.value.trim()) importText(ta.value, 'pasted text', ta.value); } });
      els.pv.appendChild(el('div', { class: 'rl-pv' }, [el('h3', { text: 'Add references' }),
        el('p', { text: 'Identifiers are looked up only after you say yes, and only the identifier is sent. Everything else is read here, on this computer.' }), ta,
        el('div', { class: 'rl-acts' }, [el('button', { type: 'button', class: 'primary', text: 'Read them', title: 'Ctrl+Enter', onclick: () => { if (!ta.value.trim()) { toast('Paste something first, or fill one in by hand'); ta.focus(); return; } importText(ta.value, 'pasted text', ta.value); } }),
          el('button', { type: 'button', text: 'Fill one in by hand…', onclick: () => addByHand('') }), close])]));
      setTimeout(() => { if (ta.isConnected) ta.focus(); }, 0); return;
    }
    const back = pv.src ? el('button', { type: 'button', text: 'Back to the text', onclick: () => { ui.preview = { kind: 'paste', text: pv.src }; draw(); } }) : null;
    if (pv.kind === 'ids') {
      const kinds = [...new Set(pv.ids.map(x => x.kind))];
      els.pv.appendChild(el('div', { class: 'rl-pv', role: 'region', 'aria-label': 'Identifiers to look up' }, [el('h3', { text: plural(pv.ids.length + pv.more, 'identifier') + ' to look up' + (pv.copies.length ? ', and ' + plural(pv.copies.length, 'reference') + ' read' : '') }),
        el('div', { class: 'rl-pvlist' }, pv.ids.map(x => el('div', { class: 'rl-pvrow' }, [el('span', { class: 'rl-what', text: { doi: 'DOI', pmid: 'PMID', arxiv: 'arXiv id' }[x.kind] }), el('div', { text: x.id })]))),
        pv.more ? el('p', { class: 'rl-warn', text: 'Only the first ' + LOOKUP_MAX + ' are looked up in one go; ' + nf(pv.more) + ' more stay out. Add them in a second round.' }) : null,
        el('p', { text: sendSay(kinds, pv.ids.length) + ' Nothing is added before you see what came back.' }),
        el('div', { class: 'rl-acts' }, [el('button', { type: 'button', class: 'primary', text: 'Look up ' + (pv.ids.length === 1 ? 'it' : 'all ' + pv.ids.length) + '…', onclick: () => runLookup(pv) }),
          pv.copies.length ? el('button', { type: 'button', text: 'Add only the ' + plural(pv.copies.length, 'reference') + ' read', onclick: () => { ui.preview = { kind: 'import', name: pv.name, format: pv.format, plan: planAdd(pv.copies, lib.refs), tagIt: false, src: pv.src }; draw(); } }) : null,
          el('button', { type: 'button', text: 'Fill one in by hand…', onclick: () => addByHand('') }), back, close])]));
      return;
    }
    if (pv.kind === 'lookup') { els.pv.appendChild(el('div', { class: 'rl-pv' }, [el('h3', { text: 'Looking up' }), el('p', { role: 'status', text: pv.text }), el('div', { class: 'rl-acts' }, [el('button', { type: 'button', text: 'Stop', onclick: () => { pv.stop = true; } })])])); return; }
    const failList = (F, n) => !(F && F.length) && !n ? null : el('div', { class: 'rl-fails', role: 'alert' }, [el('div', { text: (F && F.length ? plural(F.length, 'identifier') + ' could not be looked up' : '') + (n ? (F && F.length ? '; ' : '') + nf(n) + ' not asked' : '') + '. Check them, try again later, or fill them in by hand.' })].concat((F || []).slice(0, 20).map(f => el('div', { class: 'rl-small', text: f.x.id + ': ' + f.msg }))));
    if (pv.kind === 'lookfail') { els.pv.appendChild(el('div', { class: 'rl-pv' }, [el('h3', { text: 'Nothing came back' }), failList(pv.fails, pv.notAsked), el('div', { class: 'rl-acts' }, [el('button', { type: 'button', text: 'Fill one in by hand…', onclick: () => addByHand('') }), close])])); return; }
    if (pv.kind === 'merge') {
      const { a, b, rows } = pv, box = el('div', { class: 'rl-pvlist rl-mlist' });
      if (!rows.length) box.appendChild(el('div', { class: 'rl-pvrow' }, [el('div', { text: 'The two hold the same fields; merging keeps one and joins their notes and tags.' })]));
      rows.forEach((r, i) => { const nm = 'rlm' + i, pick = w => { const inp = el('input', { type: 'radio', name: nm, onchange: () => { r.pick = w; } }); inp.checked = r.pick === w; const v = (w === 'a' ? a : b)[r.field]; return el('label', { class: 'rl-mpick' }, [inp, el('b', { class: 'rl-small', text: w === 'a' ? 'A' : 'B' }), has(v) ? valText(r.field, v) : '(empty)']); };
        box.appendChild(el('div', { class: 'rl-pvrow' }, [el('span', { class: 'rl-what', text: LABEL[r.field] }), el('div', { class: 'rl-mvals' }, [pick('a'), pick('b')])])); });
      els.pv.appendChild(el('div', { class: 'rl-pv', role: 'region', 'aria-label': 'Merge two references' }, [el('h3', { text: 'Merge two references' }),
        el('p', { text: 'Pick a value where they differ. Notes and tags of both are kept. The other copy stays under Removed, marked as merged, so Undo or Restore splits them again. Figures keep their own copies.' }), box,
        el('div', { class: 'rl-acts' }, [el('button', { type: 'button', class: 'primary', text: 'Merge', onclick: () => doMerge(a, b, rows) }), close])]));
      return;
    }
    if (pv.kind === 'form') { els.pv.appendChild(el('div', { class: 'rl-pv' }, [el('h3', { text: 'Edit reference' }), pv.box, el('div', { class: 'rl-acts' }, [el('button', { type: 'button', class: 'primary', text: 'Save', onclick: pv.ok }), close])])); return; }
    if (pv.busy) { els.pv.appendChild(el('div', { class: 'rl-pv' }, [el('h3', { text: 'Gathering from your figures' }), el('p', { role: 'status', text: pv.text })])); return; }
    if (pv.empty) { els.pv.appendChild(el('div', { class: 'rl-pv' }, [el('h3', { text: 'No reference found in ' + pv.name }), el('p', { text: 'Supported: DOIs, PMIDs and arXiv ids (looked up after a question), RIS, BibTeX, EndNote (.enw and XML), CSL JSON, PubMed (.nbib) and formatted references.' }), el('div', { class: 'rl-acts' }, [el('button', { type: 'button', text: 'Fill one in by hand…', onclick: () => addByHand('') }), back, close])])); return; }
    const P = pv.plan, head = pv.kind === 'gather'
      ? 'Found ' + plural(P.copies, 'reference') + ' in ' + plural(P.sources, 'figure') + ' (of ' + pv.figs + ' read' + (pv.unread ? ', ' + pv.unread + ' could not be read' : '') + '): ' + plural(P.groups.length, 'different reference') + '.'
      : (pv.format === 'looked up' ? 'Got ' : 'Read ') + plural(P.copies, 'reference') + ' from ' + pv.name + (pv.format && pv.format !== 'looked up' ? ' (' + pv.format.toUpperCase() + ')' : '') + ': ' + plural(P.groups.length, 'different reference') + '.';
    const sum = [P.fresh ? nf(P.fresh) + ' new to your library' : 'nothing new', P.known ? nf(P.known) + ' already there' + (P.restored ? ' (' + nf(P.restored) + ' removed earlier, would come back with their notes and tags)' : '') : '', P.withDiffs ? nf(P.withDiffs) + ' with differences: the fullest copy is kept and the differences are listed for you to pick' : ''].filter(Boolean).join(', ') + '.';
    const rows = el('div', { class: 'rl-pvlist' }, P.groups.map(gr => {
      const r = gr.entry ? refOf(gr.entry) : gr.base, kind = !gr.entry ? 'new' : gr.diffs.length ? 'diff' : 'known';
      const thin = !gr.entry && !has(r.authors) && !has(r.year) && !has(r.container) && !has(r.doi) && !has(r.pmid);
      const tail = (gr.copies > 1 ? ' · ' + gr.copies + ' copies: ' + gr.from.join(', ') : ' · from ' + gr.from[0]) + (gr.diffs.length ? ' · differs in ' + [...new Set(gr.diffs.map(d => LABEL[d.field]))].join(', ') : '') + (gr.fills.length ? ' · fills in ' + [...new Set(gr.fills.map(d => LABEL[d.field]))].join(', ') : '');
      return el('div', { class: 'rl-pvrow' }, [el('span', { class: 'rl-what ' + (thin ? 'diff' : kind === 'new' ? 'new' : kind === 'diff' ? 'diff' : ''), text: thin ? 'New, check it' : kind === 'new' ? 'New' : kind === 'diff' ? 'Differs' : 'Already there' }), el('div', null, [who(r) + ' ' + (r.year || '') + ': ' + (r.title || '(no title)') + tail, thin ? el('span', { class: 'rl-warn', text: ' · no author, year, journal or identifier: this may not be a reference' }) : null])]);
    }));
    const tagBox = pv.kind === 'import' ? el('input', { type: 'checkbox', onchange: () => { pv.tagIt = tagBox.checked; } }) : null; if (tagBox) tagBox.checked = pv.tagIt;
    els.pv.appendChild(el('div', { class: 'rl-pv', role: 'region', 'aria-label': 'What was found' }, [
      el('h3', { text: pv.kind === 'gather' ? 'What I found in your figures' : pv.format === 'looked up' ? 'What came back' : 'What is in ' + pv.name }),
      el('p', { text: head + ' ' + sum }),
      pv.format === 'text' ? el('p', { class: 'rl-warn', text: 'This was read as formatted references, one per line (not RIS or BibTeX). Any line of text becomes a reference here, so check the list before you add it.' }) : null,
      pv.cut ? el('p', { text: 'Only the first 4,000,000 characters of this file were read (the editor\'s reader stops there).' }) : null,
      failList(pv.fails, pv.notAsked),
      rows,
      tagBox ? el('label', { class: 'rl-small' }, [tagBox, ' Tag them “from ' + pv.name.replace(/\.[A-Za-z0-9]{1,6}$/, '').slice(0, 24) + ', ' + today() + '”']) : null,
      el('div', { class: 'rl-acts' }, [el('button', { type: 'button', class: 'primary', text: P.fresh || P.withDiffs || P.groups.some(g => g.fills.length || (g.entry && g.entry.removed)) ? 'Add to my library' : 'Nothing new: close', onclick: confirmPreview }), back, close])]));
  }

  /* ---------- the part ---------- */
  SiliCoDrawTabs.register({
    key: KEY,
    title: 'References',
    notYet: NOT_YET,
    async mount(r, a) {
      api = a; R = a.editor.refs; root = r; els = {};
      try { ui.sort = localStorage.getItem('fig.tab.references.sort') || ui.sort; } catch (e) { /* convenience */ }
      const pw = a.placeWas();   // (item 54) this window's search, tag and list; the entry once the library is read
      if (pw) { if (typeof pw.sub.q === 'string') ui.q = pw.sub.q; if (typeof pw.sub.tag === 'string') ui.tag = pw.sub.tag; if (/^(all|uncited|diffs|dups|figdiff|removed)$/.test(pw.view)) ui.filter = pw.view; }
      a.placeAnchor('.rl-row', 'data-lid');
      api.ui.style(KEY, CSS);
      build(); draw();
      offs.push(api.bus.on('file:changed', async (m, how) => {   // a live link to the file: another window (or this one's store) changed it
        if (!m || m.path !== LIB || !(how.remote || m.by === 'editor')) return;   // (by 'editor': a reference that entered a figure entered the library, ground work 2026-11-27)
        await saving; if (!api) return; const t = await api.store.read(LIB).catch(() => null); if (t == null || !api) return;
        const disk = parseLib(t); if (disk.error) return;
        const M = mergeLib(libState(), disk); setLib(M);
        // what the other window wrote is now known; if this window still holds something newer than that file (both saved at the same
        // moment, and theirs came last), write again so the file gets it too. The rule above picks the same winner in both windows.
        const onDisk = new Map(disk.refs.map(e => [e.lid, e]));
        for (const e of disk.refs) savedV.set(e.lid, e.v);
        const behind = lib.refs.some(e => { const d = onDisk.get(e.lid); return !d || d.v !== e.v || JSON.stringify(lineOf(d)) !== JSON.stringify(lineOf(e)); });
        if (behind) saveNow(); else journalWrite();
        relink(); if (!(document.activeElement && root && root.contains(document.activeElement) && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName))) draw(); else drawStatus();
      }));
      window.addEventListener('pagehide', onLeave); document.addEventListener('visibilitychange', onHidden);
      offs.push(() => { window.removeEventListener('pagehide', onLeave); document.removeEventListener('visibilitychange', onHidden); });
      const back = await loadLib(); if (!api) return;
      if (pw && pw.item) { if (lib.refs.some(e => e.lid === pw.item)) ui.open.add(pw.item); else api.placeGone(pw.item, typeof pw.sub.name === 'string' && pw.sub.name ? pw.sub.name : 'The reference'); }
      draw(); buildIndex();
      if (back) { saveNow(); toast('Put back ' + back + ' (kept in this browser when the page closed)'); }
    },
    show() { if (api) { buildIndex(); draw(); } },   // back on the tab: the open figure may have changed
    // keys while the tab shows (typing: focus is in a text field): Ctrl+A selects all shown, Ctrl+Z undoes this tab's last step, Esc closes
    // an open panel or clears the selection before it would close Home
    onKey(e, typing) {
      if (!api) return false;
      const mod = e.ctrlKey || e.metaKey, k = String(e.key || '').toLowerCase();
      if (!typing && mod && !e.shiftKey && !e.altKey && k === 'a') { shownList().forEach(x => ui.sel.add(x.lid)); drawList(); return true; }
      if (!typing && mod && !e.shiftKey && !e.altKey && k === 'z') { if (undos.length) { undoStep(undos[undos.length - 1]); return true; } toast('Nothing to undo in References'); return true; }
      if (e.key === 'Escape' && (document.getElementById('modal') || {}).hidden !== false) {
        if (ui.preview && !ui.preview.busy) { ui.preview = null; draw(); if (els.search) els.search.focus(); return true; }
        if (!typing && ui.sel.size) { ui.sel.clear(); drawList(); return true; }
      }
      return false;
    },
    unmount() { if (dirty || lib.refs.some(e => savedV.get(e.lid) !== e.v)) saveNow(); offs.forEach(f => f()); offs = []; clearTimeout(saveTimer); api = null; root = null; els = {}; idx.seq++; ui.offers.clear(); },
    // the check page (release/tests/tabs-check.html) runs this; it uses made-up references only, and puts back what it changed
    async selfTest(a) {
      const T = [], ok = (name, pass, got) => T.push({ name, pass: !!pass, got });
      const RR = a.editor.refs; R = R || RR;
      const mk = (o) => RR.refClean(o);
      const A1 = mk({ type: 'article', authors: ['Example, Ada', 'Sample, Bo', 'Testcase, Cy'], year: 2024, title: 'Made-up worms live longer on imaginary diets', container: 'Journal of Made-up Results', volume: '5', doi: '10.5555/madeup.001' });
      const B1 = mk(Object.assign({}, A1, { volume: '6', issue: '2', pages: '10-19' }));
      const A2 = mk({ type: 'article', authors: ['Sample, Bo'], year: 2023, title: 'A fictional atlas of pretend cells', container: 'Pretend Biology', pmid: '99000001' });
      const G1 = mk({ type: 'article', authors: ['Sample, Bo'], year: 2023, title: 'A fictional atlas of pretend cells', container: 'Pretend Biology', volume: '12' });
      const B2 = mk({ type: 'preprint', authors: ['Placeholder, Cleo', 'Example, Ada'], year: 2022, title: 'A toy model of nothing in particular', container: 'madeupRxiv', doi: '10.5555/madeup.003' });
      const copies = [{ ref: A1, from: 'fig-alpha.json' }, { ref: A2, from: 'fig-alpha.json' }, { ref: B1, from: 'fig-beta.json' }, { ref: B2, from: 'fig-beta.json' }, { ref: G1, from: 'fig-gamma.json' }];
      const keep = libState(), keepUndos = undos.splice(0); quiet = true;
      try {
        lib.refs = []; lib.tags = []; lib.merged = {}; lib.deleted = {};
        const P = planAdd(copies, []);
        ok('gather: 5 copies are 3 references (the editor\'s refSame)', P.groups.length === 3 && P.fresh === 3, P.groups.length);
        const g1 = P.groups.find(x => x.base.doi === '10.5555/madeup.001');
        ok('gather: the fullest copy is kept (issue and pages)', g1 && g1.base.issue === '2' && g1.base.pages === '10–19' && g1.base.volume === '6', g1 && g1.base);
        ok('gather: the differing volume is listed, not changed', g1 && g1.diffs.length === 1 && g1.diffs[0].field === 'volume' && g1.diffs[0].value === '5' && g1.diffs[0].from === 'fig-alpha.json', g1 && g1.diffs);
        const g2 = P.groups.find(x => x.base.pmid === '99000001');
        ok('gather: a missing field is filled in from another copy', g2 && g2.base.volume === '12' && g2.diffs.length === 0, g2 && g2.base);
        const r1 = applyPlan(P, {});
        ok('apply: 3 added, 1 difference', r1.added === 3 && r1.diffs === 1 && lib.refs.length === 3, r1);
        const P2 = planAdd(copies, lib.refs), r2 = applyPlan(P2, {});
        ok('gather again adds nothing', P2.fresh === 0 && r2.added === 0 && r2.diffs === 0 && lib.refs.length === 3, r2);
        const ris = 'TY  - JOUR\nAU  - Fakename, Dee\nTI  - Invented enzymes in a pretend pathway\nT2  - Journal of Made-up Results\nPY  - 2021\nDO  - 10.5555/madeup.004\nER  - \n\nTY  - JOUR\nAU  - Placeholder, Cleo\nAU  - Example, Ada\nTI  - A toy model of nothing in particular\nT2  - madeupRxiv\nPY  - 2022\nDO  - 10.5555/madeup.003\nER  - \n';
        const PI = planAdd(RR.refParse(ris).refs.map(r => ({ ref: RR.refClean(r), from: 'made-up.ris' })), lib.refs);
        ok('import RIS (refParse): 1 new, 1 already there', PI.fresh === 1 && PI.known === 1, { fresh: PI.fresh, known: PI.known });
        applyPlan(PI, { tag: 'from made-up, test' });
        ok('import: the tag for the whole import', lib.refs.filter(e => e.tags.includes('from made-up, test')).length === 2, lib.refs.map(e => e.tags));
        lib.refs[0].note = 'A made-up note';
        const outR = RR.refParse(exportText(lib.refs, 'ris', true)).refs, outB = RR.refParse(exportText(lib.refs, 'bib', false)).refs;
        ok('export RIS reads back as the same references', outR.length === 4 && lib.refs.every(e => outR.some(r => RR.refSame(RR.refClean(r), e))), outR.length);
        ok('export BibTeX reads back as the same references', outB.length === 4 && lib.refs.every(e => outB.some(r => RR.refSame(RR.refClean(r), e))), outB.length);
        ok('export with notes: RIS N1', /N1 {2}- A made-up note/.test(exportText(lib.refs, 'ris', true)) && !/made-up note/.test(exportText(lib.refs, 'ris', false)), '');
        const txt = serialize(lib), back = parseLib(txt);
        ok('library file: one reference per line, read back the same', txt.trim().split('\n').length === lib.refs.length + 2 && back.refs.length === 4 && back.refs.every((e, i) => e.lid === lib.refs[i].lid && same(refOf(e), refOf(lib.refs[i])) && e.note === lib.refs[i].note), txt.split('\n').length);
        const evil = parseLib('{"refs":[{"lid":"AAAAAAAA","title":"<img src=x onerror=alert(1)>","authors":["X, Y"],"tags":["<b>t</b>",3],"note":5,"diffs":[{"field":"__proto__","value":1}],"zz":1}]}');
        { const pw = parseLib('{"refs":[{"lid":"toString","title":"A made-up paper","authors":["Made-Up, Ann"],"year":2024}],"deleted":{},"merged":{}}'), M2 = mergeLib({ refs: [], tags: [], merged: {}, deleted: {} }, pw);   // (review 4)
          ok('library file: a reference whose lid is toString is a reference like any other (read, merged in, not taken for deleted or merged)', pw.refs.length === 1 && M2.refs.length === 1, { read: pw.refs.length, merged: M2.refs.length }); }
        ok('library file from elsewhere: fields read by refClean, unknown dropped', evil.refs.length === 1 && !('zz' in evil.refs[0]) && evil.refs[0].note === '' && evil.refs[0].tags.length === 1 && !evil.refs[0].diffs, evil.refs[0]);
        const other = parseLib(txt); other.refs[1].v += 1; other.refs[1].title = 'Changed elsewhere'; other.refs.push(Object.assign({}, other.refs[0], { lid: 'Zz000000', title: 'Added elsewhere' }));
        const M = mergeLib({ refs: lib.refs, tags: [], merged: {} }, other);
        ok('merge before write: the newer edit wins, both windows\' additions kept', M.refs.length === 5 && M.refs.find(e => e.lid === lib.refs[1].lid).title === 'Changed elsewhere', M.refs.length);
        // the store: read only (a write would leave a trash copy in the user's folder each run, as the store has no delete for good)
        const rb = await a.store.read(LIB), rbl = rb == null ? null : parseLib(rb);
        ok('store: the library file reads (or there is none yet), nothing written', rb == null || (rbl && !rbl.error), a.store.where(LIB));
        // removed references are kept apart in the file, so a reader of "refs" (Documents) sees only the live library
        lib.refs[1].removed = nowIso();
        const t2 = serialize(lib), j2 = JSON.parse(t2), b2 = parseLib(t2);
        ok('file: removed ones under removedRefs, not refs; read back as removed', j2.refs.length === 3 && j2.removedRefs.length === 1 && !j2.refs.some(x => x.removed) && b2.refs.length === 4 && b2.refs.filter(e => e.removed).length === 1, { refs: j2.refs.length, removed: (j2.removedRefs || []).length });
        delete lib.refs[1].removed;
        // two windows that saved at the same moment pick the same winner (the merge rule is the same both ways round)
        const tw = parseLib(txt); tw.refs[2].tags = ['raceA']; tw.refs[2].changed = lib.refs[2].changed;
        const mAB = mergeLib({ refs: lib.refs.map(x => Object.assign({}, x)), tags: [], merged: {} }, tw), mBA = mergeLib(tw, { refs: lib.refs.map(x => Object.assign({}, x)), tags: [], merged: {} });
        ok('merge: the same winner in both windows on a tie', JSON.stringify(lineOf(mAB.refs.find(e => e.lid === lib.refs[2].lid))) === JSON.stringify(lineOf(mBA.refs.find(e => e.lid === lib.refs[2].lid))), '');
        // cite in the open figure (the editor's fig.addRef + fig.cite), then put the figure back as it was
        const before = JSON.stringify(a.editor.fig.refs()), stamp = a.randomSeed().slice(0, 10);
        const own = Object.assign({ lid: 'SelfTst0', v: 1, added: today(), changed: nowIso(), tags: [], note: '' }, mk({ type: 'article', authors: ['Selftest, Zed'], year: 2001, title: 'Self-test reference ' + stamp + ', not a real paper', container: 'Journal of Made-up Results', volume: '1' }));
        const ids = a.editor.fig.addRef([refOf(own)]), cid = a.editor.fig.cite(ids, { style: 'short' });
        const el1 = a.editor.fig.get().objects.find(o => o.id === cid);
        ok('cite in the open figure: a citation that names the reference', el1 && Array.isArray(el1.cite) && el1.cite[0] === ids[0] && /Selftest/.test(el1.text) && !('note' in a.editor.fig.refs().find(r => r.id === ids[0])), el1 && el1.text);
        // an edit reaches the open figure's copy at once when that copy is linked to the entry and matched it before (integration), and Undo puts it back
        a.editor.fig.updateRef(ids[0], { lib: own.lid });   // (the trust rule: only a copy linked to the entry follows it; one that only looks the same is offered, below)
        const old = refOf(own); own.volume = '2';
        const fl = followFigure(own, old);
        ok('after an edit: the open figure\'s matching copy follows at once', fl && (a.editor.fig.refs().find(r => r.id === ids[0]) || {}).volume === '2', a.editor.fig.refs().find(r => r.id === ids[0]));
        if (fl) fl.undo();
        ok('Undo of that: the figure\'s copy is back', (a.editor.fig.refs().find(r => r.id === ids[0]) || {}).volume === '1', a.editor.fig.refs().find(r => r.id === ids[0]));
        // a figure copy with its own change is offered an update instead (never changed by itself)
        a.editor.fig.updateRef(ids[0], { pages: '5–6' });
        const old2 = refOf(own); own.volume = '3'; followFigure(own, old2);
        const of = ui.offers.get(own.lid);
        ok('a figure copy with its own changes: offered, not changed', of && of.id === ids[0] && (a.editor.fig.refs().find(r => r.id === ids[0]) || {}).volume === '1', of);
        if (of) updateFigureCopy(own);
        ok('update the figure\'s copy (fig.updateRef)', (a.editor.fig.refs().find(r => r.id === ids[0]) || {}).volume === '3', a.editor.fig.refs().find(r => r.id === ids[0]));
        // the open figure against the library: a copy that differs, one the library lacks
        lib.refs.push(own); const st = figState(); lib.refs.pop();
        ok('the open figure against the library (figState)', st && st.file === openName() && Array.isArray(st.differ) && Array.isArray(st.missing), st && { differ: st.differ.length, missing: st.missing.length });
        a.editor.fig.remove(cid); a.editor.fig.removeRef(ids[0]);
        ok('the open figure put back as it was', JSON.stringify(a.editor.fig.refs()) === before, a.editor.fig.refs().length);
        // looking up identifiers: the editor's refLookup is replaced here by a stub (no network); a service that is down stops the run
        const stub = async x => { if (x.id === '10.5555/madeup.known') return { type: 'article', authors: [{ family: 'Lookupson', given: 'Ada' }], year: 2020, title: 'A made-up record from a stub', container: 'Journal of Made-up Results', doi: x.id }; if (x.id === '99000002') { const er = new Error('PubMed did not answer (stub)'); er.down = true; throw er; } throw new Error('Crossref and DataCite do not know the DOI ' + x.id + ' (stub)'); };
        const LU = await lookupAll([{ kind: 'doi', id: '10.5555/madeup.known' }, { kind: 'doi', id: '10.5555/madeup.unknown' }, { kind: 'pmid', id: '99000002' }, { kind: 'doi', id: '10.5555/madeup.never' }], stub);
        ok('look-up: one found, one unknown, a service down stops the rest', LU.got.length === 1 && LU.got[0].ref.title === 'A made-up record from a stub' && LU.fails.length === 2 && LU.notAsked.length === 1 && LU.notAsked[0].id === '10.5555/madeup.never', { got: LU.got.length, fails: LU.fails.map(f => f.msg), notAsked: LU.notAsked });
        const pIds = RR.refParse('10.5555/madeup.known\nPMID: 99000003\narXiv:2101.00001');
        ok('pasted identifiers are found by refParse and kept apart from references', pIds.format === 'id' && (pIds.ids || []).length === 3, { format: pIds.format, ids: pIds.ids });
        // CSL JSON export reads back through the editor's own CSL reader
        const csl = exportText(lib.refs, 'csl', true), cb = RR.refParse(csl);
        ok('export CSL JSON reads back as the same references (refParse)', cb.format && /csl|json/i.test(cb.format) && cb.refs.length === lib.refs.length && lib.refs.every(e => cb.refs.some(r => RR.refSame(RR.refClean(r), e))), { format: cb.format, n: cb.refs.length });
        ok('export CSL JSON: the note only when ticked', /A made-up note/.test(csl) && !/A made-up note/.test(exportText(lib.refs, 'csl', false)), '');
        // possible duplicates, merge and Undo
        const d1 = Object.assign({ lid: 'DupAaaa1', v: 1, added: today(), changed: nowIso(), tags: ['one'], note: 'first note' }, mk({ type: 'article', authors: ['Duplicate, Dana'], year: 2019, title: 'An entirely made-up study of pretend duplicates', container: 'Pretend Biology', doi: '10.5555/madeup.dup' }));
        const d2 = Object.assign({ lid: 'DupBbbb2', v: 1, added: today(), changed: nowIso(), tags: ['two'], note: 'second note' }, mk({ type: 'article', authors: ['Duplicate, Dana'], year: 2020, title: 'An entirely made-up study of pretend duplicates', container: 'Pretend Biology', volume: '4' }));
        const d3 = Object.assign({ lid: 'DupCccc3', v: 1, added: today(), changed: nowIso(), tags: [], note: '' }, mk({ type: 'preprint', authors: ['Duplicate, Dana'], year: 2018, title: 'An entirely made-up study of pretend duplicates', container: 'madeupRxiv', doi: '10.5555/madeup.duppre' }));
        lib.refs.push(d1, d2, d3); dupMemo.key = '';
        const DP = dupPairs();
        ok('possible duplicates: same title, other year; a preprint pair is named so', DP.length === 3 && DP.some(p => /years 2019 and 2020|years 2020 and 2019/.test(p.why)) && DP.filter(p => /preprint/.test(p.why)).length === 2, DP.map(p => p.why));
        const rows = mergePlan(d1, d2); doMerge(d1, d2, rows);
        ok('merge: one kept with both notes and tags, the other under Removed as merged', d1.volume === '4' && d1.year === 2019 && d1.tags.join() === 'one,two' && d1.note === 'first note\nsecond note' && d2.removed && d2.mergedInto === d1.lid, { d1: refOf(d1), tags: d1.tags, d2: { removed: d2.removed, into: d2.mergedInto } });
        ok('merge: one undo step', undos.length > 0 && undoStep(undos[undos.length - 1]) && !d2.removed && !d2.mergedInto && d1.note === 'first note' && d1.tags.join() === 'one' && !('volume' in d1), { d1: refOf(d1), d2removed: d2.removed });
        linkPair(d1, d3); dupMemo.key = '';
        ok('a preprint and its published version: linked, no longer a possible duplicate', d1.pair === d3.lid && d3.pair === d1.lid && !dupPairs().some(p => (p.a === d1 && p.b === d3) || (p.a === d3 && p.b === d1)), dupPairs().map(p => p.why));
        notSame(d2, d1); dupMemo.key = '';
        ok('Not the same: the pair is no longer listed', !dupPairs().some(p => (p.a === d1 && p.b === d2) || (p.a === d2 && p.b === d1)), dupPairs().length);
        // delete for good: gone from both windows' merge, and kept out when another window still holds it
        const keepRefs = lib.refs.slice(); deleteForGood([d3.lid], true);
        const M2 = mergeLib(libState(), { refs: keepRefs, tags: [], merged: {}, deleted: {} });
        ok('delete for good: another window that still holds it does not bring it back', !M2.refs.some(e => e.lid === d3.lid) && M2.deleted[d3.lid], M2.refs.length);
        const t3 = serialize(libState()), b3 = parseLib(t3);
        ok('file: "deleted" read back, and a deleted lid in refs is skipped', b3.deleted[d3.lid] && !b3.refs.some(e => e.lid === d3.lid) && parseLib(t3.replace('"refs": [\n', '"refs": [\n' + JSON.stringify(lineOf(d3)) + ',\n')).refs.every(e => e.lid !== d3.lid), Object.keys(b3.deleted));
        { // (bug round bugdoc) library files as other programs save them, each read in full
          const risT = 'TY  - JOUR\r\nAU  - Müller, Jörg\r\nTI  - A made-up study of cold worms\r\nT2  - Journal of Made-up Results\r\nPY  - 2020\r\nER  - \r\n';
          const u16 = new Uint8Array(2 + risT.length * 2); u16[0] = 0xff; u16[1] = 0xfe; for (let k = 0; k < risT.length; k++) { const c = risT.charCodeAt(k); u16[2 + 2 * k] = c & 255; u16[3 + 2 * k] = c >> 8; }
          const ansi = Uint8Array.from(risT, ch => ch.charCodeAt(0) < 256 ? ch.charCodeAt(0) : 63);   // ü = 0xFC, ö = 0xF6 in Windows-1252
          const rd = u8 => { try { const t = typeof bytesText === 'function' ? bytesText(u8) : new TextDecoder('utf-8').decode(u8); const r = RR.refParse(t).refs[0]; return r ? (r.authors[0] || {}).family + '|' + r.title : ''; } catch (e) { return 'error ' + e.message; } };
          const g16 = rd(u16), g16n = rd(u16.subarray(2)), gA = rd(ansi);
          ok('import (bug round bugdoc): a RIS file saved as UTF-16 ("Unicode", with or without its byte-order mark) or as Windows-1252 ("ANSI") reads with its accents', g16 === 'Müller|A made-up study of cold worms' && g16n === g16 && gA === 'Müller|A made-up study of cold worms', { utf16: g16, utf16NoBom: g16n, ansi: gA });
          const one = t => RR.refParse(t).refs[0] || {};
          const dp = one('@article{zz1, author={Example, Ada}, title={Parenthesis DOI}, journal={J}, year=2020, doi={10.5555/madeup.(123)}}'), dn = one('TY  - JOUR\nAU  - Example, Ada\nTI  - DOI in a note\nN1  - (see doi 10.5555/madeup.n1)\nPY  - 2020\nER  - \n');
          ok('DOI (bug round bugdoc): a closing parenthesis that belongs to the DOI is kept; one that closes the sentence around it is not', dp.doi === '10.5555/madeup.(123)' && dn.doi === '10.5555/madeup.n1', { field: dp.doi, note: dn.doi });
          const cr = RR.refParse('@inproceedings{zzp1,\n  author = {Example, Ada},\n  title = {A made-up method},\n  crossref = {zzconf20},\n  pages = {1--10},\n  doi = {10.5555/madeup.paper}\n}\n@proceedings{zzconf20,\n  editor = {Sample, Bo},\n  title = {Proceedings of the Made-up Conference 2020},\n  publisher = {Made-up Press},\n  year = {2020},\n  doi = {10.5555/madeup.book}\n}').refs, c1 = cr.find(r => r.title === 'A made-up method') || {};
          ok('BibTeX crossref (bug round bugdoc): a paper takes the title, year and publisher of the proceedings it names, never their DOI', c1.container === 'Proceedings of the Made-up Conference 2020' && c1.year === 2020 && c1.publisher === 'Made-up Press' && c1.doi === '10.5555/madeup.paper' && c1.pages === '1–10', c1);
          const X = r => `<?xml version="1.0" encoding="UTF-8"?><xml><records>${r}</records></xml>`, xb = RR.refParse(X('<record><ref-type>6</ref-type><contributors><authors><author>Example, Ada</author></authors></contributors><titles><title>A made-up book</title></titles><publisher>Made-up Press</publisher><dates><pub-dates><date>2015-03-01</date></pub-dates></dates></record><record><ref-type>5</ref-type><contributors><authors><author>Sample, Bo</author></authors></contributors><titles><title>A made-up chapter</title><secondary-title>A made-up book</secondary-title></titles><dates><year>2016</year></dates></record>')).refs;
          ok('EndNote XML (bug round bugdoc): a record with only EndNote’s type number (6 Book, 5 Book Section) and a date with no year element reads its type and year', xb.length === 2 && xb[0].type === 'book' && xb[0].year === 2015 && xb[1].type === 'chapter' && xb[1].container === 'A made-up book', xb.map(r => [r.type, r.year, r.container]));
        }
      } catch (e) { ok('no error', false, String(e && e.stack || e).slice(0, 400)); }
      finally { setLib(keep); ui.offers.clear(); undos.splice(0, undos.length, ...keepUndos); quiet = false; dupMemo.key = ''; relink(); if (root) draw(); }
      return T;
    }
  });
})();
