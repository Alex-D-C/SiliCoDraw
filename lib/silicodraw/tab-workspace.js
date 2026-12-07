/* SiliCoDraw's own code (MIT License). The Data workspace tab (item 27, design-27-data-workspace.md): first version, 2026-11-26, day build 2026-11-27.
   Day build: a corrected file imported as a new version with its cell diff shown first (every version kept, an older one can be put back),
   computed columns (our own formula parser, closures only), tables read as one column per group, a preview of the plot and live placements
   in the open figure (quiet mark, Undo holds, Follow again), Replay of the log (here, and of an exported .zip from the list), the export as
   one .zip (data set byte for byte, analysis table, readable log, JSON log), tests inside a test copy, a jump bar over the panels.
   What it does: opens a data set of Home → Data (data/<name>.csv, read through the store and the editor's own reader dtParse / dtTable), shows its
   table read-only, groups with descriptives (STATS.describe), one exclusion rule for every group alike plus exclusions by hand (with and
   without, side by side), the tests the editor's verified STATS block has (run through the editor's own dpStats, the same code a data plot
   uses), and the analysis log (data/<name>.analysis.json: SHA-256 fingerprints, entries chained by SHA-256, results logged when first shown,
   undone pending steps leave no entry, shown results stay under "Tried and not kept"), exported as plain text. "Make a test copy" writes
   data/<name>.test-<k>.json in the Tables tab's stored form (the parent's rows plus edits), so the same file opens there as a sheet and here, amber.
   "Put in figure" adds a dplot to the open figure through window.fig.
   Text from files and users is data: everything is built with api.ui.el (textContent). No eval, no network: reads and writes go through
   api.store and the editor's own functions. */
(function () {
  'use strict';
  const KEY = 'workspace';
  const BUILD = 'day build 2026-11-27';
  const DEV = /[?&]tabdev(=|&|$)/.test(location.search);
  const MISS = /^(|na|n\/a|#n\/a|nan|-|–|—|null|n\.d\.?|nd|n\/d|not determined|#value!|#div\/0!|#num!|#ref!)$/i;   // the editor's DT_MISS (blank, NA, N/A, #N/A, NaN, -, null)
  const ROW_CAP = 1000;                            // rows drawn in the table (the analysis uses all)
  const SMALL_N = 10;                              // the design's "about 10" (to check with the statistics literature)
  const TESTS_OK = ['welch', 'student', 'mannwhitney', 'paired', 'wilcoxon', 'anova', 'welchanova', 'kruskal'];
  const CORR = [['holm', 'Holm'], ['bonferroni', 'Bonferroni'], ['bh', 'Benjamini–Hochberg'], ['none', 'none']];
  const OPS = ['==', '!=', '<', '<=', '>', '>='];

  let api = null, root = null, offs = [], view = null;   // view: {kind: 'list'} | {kind: 'set', W} | {kind: 'copy', C}
  let W = null;   // the open workspace: {name, set (the read data set), A (the analysis file), undo: [], redo: [], stale, form}

  /* ---------- small helpers ---------- */
  const el = (t, a, k) => api.ui.el(t, a, k);
  const ED = () => api.editor;
  const utcMin = () => new Date().toISOString().slice(0, 16) + 'Z';   // decision 5: UTC to the minute
  // on screen (usability round 2026-11-27): a stored UTC time shown as local time in the user's own format (the date too when it is not today); a figure by its name without .json
  const localAt = iso => { const d = new Date(String(iso || '')); if (!isFinite(d)) return String(iso || '').slice(11); const t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + t; };
  const figName = f => String(f || '').replace(/\.json$/i, '');
  const plotWord = (kind, st) => ({ dot: 'dot plot', box: 'box plot', bar: 'bar plot', line: 'time course', paired: 'paired plot', km: 'survival plot', stack: 'stacked bar plot of counts', scatter: 'scatter plot', trace: 'trace plot', calib: 'calibration curve', dose: 'dose–response curve', stick: 'stick spectrum', heat: 'heat map' })[kind] || (kind || 'data') + ' plot';
  const plotName = (p, st) => p.kind === 'trace' || p.kind === 'stick' || p.kind === 'heat' ? plotWord(p.kind) : p.kind === 'calib' || p.kind === 'dose' ? plotWord(p.kind) + (st && st.xy && st.xy.x ? ' of ' + st.xy.y + ' against ' + st.xy.x : '') : p.kind === 'stack' || p.kind === 'scatter' ? plotWord(p.kind) + (p.kind === 'scatter' && st && st.xy && st.xy.x ? ' of ' + st.xy.y + ' against ' + st.xy.x : p.kind === 'stack' && st && st.xt && st.xt.row ? ' by ' + st.xt.row : '') : plotWord(p.kind) + (st && st.value ? ' of ' + st.value + (st.shape === 'wide' ? ' by column' : st.group ? ' by ' + st.group : '') : '');
  const fmt = v => typeof dpNum === 'function' ? (dpNum(v) || '—') : (isFinite(v) ? String(+(+v).toPrecision(4)) : '—');
  const fmtP = p => typeof dpFmtP === 'function' ? dpFmtP(p) : !isFinite(p) ? 'p not computed' : p < 1e-4 ? 'p < 0.0001' : 'p = ' + p.toPrecision(2);
  const ONE_T = { onesample: 'One-sample t test', onewilcoxon: 'One-sample Wilcoxon signed-rank test' }, isOne = t => !!ONE_T[t];   // (item 87, round 4)
  const LM_T = { anova2: 'Two-way ANOVA', ancova: 'ANCOVA' }, isLm = t => !!LM_T[t];   // (item 87, round 7) linear models
  const testName = t => { if (t === 'friedman') return 'Friedman’s test + Wilcoxon for the pairs'; if (ONE_T[t]) return ONE_T[t]; if (LM_T[t]) return LM_T[t]; try { const x = DP_TESTS.find(z => z[0] === t); if (x) return x[1]; } catch (e) { /* older editor */ } return t; };
  const clone = o => JSON.parse(JSON.stringify(o));
  function canon(v) {   // canonical JSON: keys sorted, no spaces, numbers as ECMAScript prints them (JSON.stringify)
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  }
  function slug(name) {   // a data set name as one part of a store path (the store takes no "_"; a long name keeps a hash of itself)
    let s = String(name).replace(/\.csv$/i, '').replace(/_/g, '--');
    if (!/^[A-Za-z0-9]/.test(s)) s = 'x' + s;
    if (s.length > 50) s = s.slice(0, 50) + '-' + api.sha256Sync(name).slice(0, 10);
    return s;
  }
  const anPath = name => 'data/' + slug(name) + '.analysis.json';
  const altPath = name => 'data/' + slug(name).slice(0, 40) + '-' + api.sha256Sync(name).slice(0, 10) + '.analysis.json';   // when anPath holds another set's log
  // test copies use the Tables tab's naming (tab-tables.js newTestCopy: "_" and other signs become "-"), so both tabs find the same files;
  // two names can share a slug ("a_b" and "a-b"): a copy belongs to the data set its parent.name says
  function tcSlug(name) {
    let s = String(name).replace(/\.csv$/i, '').replace(/_/g, '-').replace(/[^A-Za-z0-9.\-]/g, '-').replace(/\.{2,}/g, '.').replace(/^[^A-Za-z0-9]+/, '') || 'data';
    if (s.length > 60) s = s.slice(0, 50) + '-' + api.sha256Sync(name).slice(0, 10);
    return s;
  }
  const tcPath = (name, k) => 'data/' + tcSlug(name) + '.test-' + k + '.json';
  function copyKs(files, name) {   // every k already used by data/<tcSlug>.test-<k>.json, whoever's parent (plain string work: no text becomes a pattern)
    const pre = 'data/' + tcSlug(name) + '.test-', out = [];
    for (const f of files) { if (!f.path.startsWith(pre) || !f.path.endsWith('.json')) continue; const k = f.path.slice(pre.length, -5); if (/^\d{1,4}$/.test(k)) out.push(+k); }
    return out.sort((x, y) => x - y);
  }
  async function copiesOf(files, name) {   // this data set's test copies (made here or in Tables): [{k, path, name}]
    const out = [];
    for (const k of copyKs(files, name)) {
      const path = tcPath(name, k);
      try { const c = await api.store.read(path, { as: 'json' }); if (c && c.test === true && c.parent && c.parent.name === name) out.push({ k, path, name: String(c.name || 'test copy ' + k) }); } catch (e) { /* unreadable: not listed */ }
    }
    return out;
  }
  // focus kept across a redraw (every choice redraws the panel): the same control is focused again afterwards
  const fkey = a => [a.tagName, a.getAttribute('aria-label') || '', a.getAttribute('data-do') || '', (a.closest('[data-row]') || { getAttribute: () => '' }).getAttribute('data-row') || '', a.tagName === 'BUTTON' ? a.textContent : ''].join('\u0001');
  function keepFocus(fn) {
    const a = document.activeElement, key = a && root && root.contains(a) && a !== root ? fkey(a) : null;
    fn();
    if (!key || !root) return;
    for (const x of root.querySelectorAll('select,button,input,textarea,[tabindex]')) if (fkey(x) === key) { try { x.focus({ preventScroll: true }); } catch (e) { /* none */ } return; }
  }
  const say = t => { try { ED().ui.toast(t); } catch (e) { /* none */ } try { ED().ui.srSay(t); } catch (e) { /* none */ } };
  const btn = (text, fn, o) => el('button', Object.assign({ type: 'button', text, onclick: fn }, o || {}));
  const sel = (opts, value, onchange, label) => {
    const s = el('select', { 'aria-label': label || '' }, opts.map(([v, l]) => el('option', { value: v, text: l })));
    s.value = value == null ? '' : String(value); s.onchange = () => onchange(s.value); return s;
  };
  const panel = (title, kids, cls, id) => el('section', { class: 'dw-pan' + (cls ? ' ' + cls : ''), 'data-pan': id || '' }, [el('h3', { text: title })].concat(kids));

  /* ---------- the data set: read through the store (the real file's bytes), parsed by the editor's own reader ---------- */
  function canonText(T) {   // design 3.3 "values": headers, then n:/t:/m:/d: cells joined by tab, rows by line feed
    const lines = [T.head.join('\t')];
    for (let i = 0; i < T.n; i++) lines.push(T.cols.map(c => {
      const raw = c.raw[i];
      if (MISS.test(raw)) return 'm:';
      if ((c.kind === 'number' || c.kind === 'bin') && isFinite(c.num[i])) return 'n:' + String(c.num[i]);
      if (c.kind === 'date') return 'd:' + raw;
      return 't:' + raw.normalize('NFC').trim();
    }).join('\t'));
    return lines.join('\n');
  }
  async function readSet(name) {
    // through the store (the file's own bytes); a name the store's paths do not take (with "_", or over 80 characters, both allowed by Home → Data)
    // is read with the editor's own dsRead instead, and then its fingerprint is of the text as read (UTF-8), which differs from the bytes only for a BOM
    let bytes = null, text, how = 'bytes';
    try { bytes = await api.store.read('data/' + name, { as: 'bytes' }); }
    catch (e) { if (!/^store: (each part of a path|the path)/.test(String(e && e.message))) throw e; how = 'text'; }
    if (how === 'bytes') { if (!bytes) return null; text = new TextDecoder('utf-8').decode(bytes); }
    else { text = await ED().data.dsRead(name); if (text == null) return null; bytes = new TextEncoder().encode(text); }
    const P = ED().data.dtParse(text), T = ED().data.dtTable(P.rows, P.dec);
    return { name, bytes: bytes.length, raw: bytes, how, text, rows: P.rows, dec: P.dec, T, stored: await api.sha256(bytes), textSha: await api.sha256(text), values: await api.sha256(canonText(T)) };
  }
  const rowCells = (T, row) => T.cols.map(c => c.raw[row - 1] == null ? '' : String(c.raw[row - 1]));
  // a row's signature: its cells in the file's own columns. (Computed columns are left out: adding or removing one is a step of the analysis, not
  // a change of the file; a signature made before 2026-11-29 also held them, so sigIs accepts that form too.)
  const fileCells = (T, row) => T.cols.filter(c => !c.computed).map(c => c.raw[row - 1] == null ? '' : String(c.raw[row - 1]));
  const rowSig = (T, row) => row >= 1 && row <= T.n ? api.sha256Sync(fileCells(T, row).join('\u001f')).slice(0, 16) : '';
  const rowSigAll = (T, row) => row >= 1 && row <= T.n ? api.sha256Sync(rowCells(T, row).join('\u001f')).slice(0, 16) : '';
  const sigIs = (T, row, sig) => !!sig && (rowSig(T, row) === sig || (T.cols.some(c => c.computed) && rowSigAll(T, row) === sig));

  /* ---------- computed columns (design 3.5): our own small parser that builds closures; no eval, no text becomes code or a pattern ----------
     numbers, "text" (for comparisons), column names (plain, or any header in [square brackets]), + - * / ^, < <= > >= == !=, and, or, not,
     if(c, a, b), ln, log10, log2, exp, sqrt, abs, round(x, digits), min(a, b, ...), max(a, b, ...), isna(x), and aggregates computed within
     each group of the group column: mean, median, sd (sample), n, sum, min_of, max_of; a second argument narrows them: all (the whole table)
     or a condition (mean(value, strain == "N2")). A missing input gives a missing result (never 0); a cell that cannot be computed (division
     by zero, ln of a value <= 0, sqrt of a negative) is missing with its reason counted. */
  const F_CAP = 2000, F_DEPTH = 64, COL_CAP = 100;
  const F_ONE = { ln: Math.log, log10: Math.log10, log2: Math.log2, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs };
  const F_AGG = new Set(['mean', 'median', 'sd', 'n', 'sum', 'min_of', 'max_of']);
  const F_ALL = Object.keys(F_ONE).concat(['round', 'min', 'max', 'isna', 'if'], [...F_AGG]);
  function fTokens(s) {
    const t = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      const at = i;
      if (/[0-9.]/.test(c)) { const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i)); if (!m) throw fErr('a number is not written right', at); t.push({ k: 'n', v: +m[0], at }); i += m[0].length; continue; }
      if (/[A-Za-z_]/.test(c)) { const m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(s.slice(i)); t.push({ k: 'id', v: m[0], at }); i += m[0].length; continue; }
      if (c === '[') { const j = s.indexOf(']', i); if (j < 0) throw fErr('a [ has no ]', at); t.push({ k: 'col', v: s.slice(i + 1, j).trim(), at }); i = j + 1; continue; }
      if (c === '"') { const j = s.indexOf('"', i + 1); if (j < 0) throw fErr('a " has no closing "', at); t.push({ k: 's', v: s.slice(i + 1, j), at }); i = j + 1; continue; }
      const two = s.slice(i, i + 2);
      if (['<=', '>=', '==', '!='].includes(two)) { t.push({ k: 'op', v: two, at }); i += 2; continue; }
      if ('+-*/^(),<>'.includes(c)) { t.push({ k: 'op', v: c, at }); i++; continue; }
      if (c === '=') throw fErr('write == to compare (a formula starts without =)', at);
      throw fErr('“' + c + '” is not part of a formula', at);
    }
    return t;
  }
  function fErr(msg, at) { const e = new Error(msg + (at != null ? ' (at character ' + (at + 1) + ')' : '')); e.formula = true; return e; }
  // parse to a tree: {t: 'num'|'str'|'col'|'neg'|'not'|'bin'|'fn', ...}; columns are checked against the names known at that point
  function fParse(src, names) {
    src = String(src == null ? '' : src).trim().replace(/^=/, '');
    if (!src) throw fErr('the formula is empty');
    if (src.length > F_CAP) throw fErr('a formula has at most ' + F_CAP + ' characters');
    const T = fTokens(src); let p = 0, depth = 0;
    const peek = () => T[p], isOp = v => T[p] && T[p].k === 'op' && T[p].v === v, isId = v => T[p] && T[p].k === 'id' && T[p].v.toLowerCase() === v;
    const deeper = () => { if (++depth > F_DEPTH) throw fErr('the formula is nested too deeply'); };
    function or() { let a = and(); while (isId('or')) { p++; a = { t: 'bin', op: 'or', a, b: and() }; } return a; }
    function and() { let a = not(); while (isId('and')) { p++; a = { t: 'bin', op: 'and', a, b: not() }; } return a; }
    function not() { if (isId('not')) { p++; deeper(); const a = not(); depth--; return { t: 'not', a }; } return cmpE(); }
    function cmpE() { const a = add(); const x = peek(); if (x && x.k === 'op' && ['<', '<=', '>', '>=', '==', '!='].includes(x.v)) { p++; return { t: 'bin', op: x.v, a, b: add() }; } return a; }
    function add() { let a = mul(); while (isOp('+') || isOp('-')) { const op = T[p++].v; a = { t: 'bin', op, a, b: mul() }; } return a; }
    function mul() { let a = una(); while (isOp('*') || isOp('/')) { const op = T[p++].v; a = { t: 'bin', op, a, b: una() }; } return a; }
    function una() { if (isOp('-')) { p++; deeper(); const a = una(); depth--; return { t: 'neg', a }; } if (isOp('+')) { p++; return una(); } return pow(); }
    function pow() { const a = atom(); if (isOp('^')) { p++; deeper(); const b = una(); depth--; return { t: 'bin', op: '^', a, b }; } return a; }
    function atom() {
      const x = T[p++];
      if (!x) throw fErr('the formula ends too early');
      if (x.k === 'n') return { t: 'num', v: x.v };
      if (x.k === 's') return { t: 'str', v: x.v };
      if (x.k === 'col') { if (!names.includes(x.v)) throw fErr('there is no column “' + x.v + '”', x.at); return { t: 'col', v: x.v }; }
      if (x.k === 'op' && x.v === '(') { deeper(); const e = or(); depth--; if (!isOp(')')) throw fErr('a ( has no )', x.at); p++; return e; }
      if (x.k === 'id') {
        const lw = x.v.toLowerCase();
        if (isOp('(')) {
          p++;
          if (lw === 'log') throw fErr('write ln (natural log) or log10: “log” means one in Excel and the other in many programs', x.at);
          if (!F_ALL.includes(lw)) { const near = F_ALL.filter(f => f[0] === lw[0]).slice(0, 3); throw fErr('“' + x.v + '” is not a function' + (near.length ? ' (did you mean ' + near.join(', ') + '?)' : ''), x.at); }
          const args = []; deeper();
          if (!isOp(')')) for (;;) { if (F_AGG.has(lw) && args.length === 1 && isId('all') && T[p + 1] && T[p + 1].k === 'op' && T[p + 1].v === ')') { p++; args.push({ t: 'all' }); } else args.push(or()); if (isOp(',')) { p++; continue; } break; }
          depth--;
          if (!isOp(')')) throw fErr(x.v + '( has no )', x.at); p++;
          const want = lw === 'if' ? [3, 3] : lw === 'round' ? [1, 2] : lw === 'min' || lw === 'max' ? [1, 50] : F_AGG.has(lw) ? [1, 2] : [1, 1];
          if (args.length < want[0] || args.length > want[1]) throw fErr(x.v + ' takes ' + (want[0] === want[1] ? want[0] : want[0] + ' to ' + want[1]) + ' argument' + (want[1] === 1 ? '' : 's'), x.at);
          if (F_AGG.has(lw) && aggInside(args[0])) throw fErr('an aggregate cannot hold another aggregate', x.at);
          return { t: 'fn', f: lw, args };
        }
        if (['and', 'or', 'not', 'all'].includes(lw)) throw fErr('“' + x.v + '” is out of place', x.at);
        if (names.includes(x.v)) return { t: 'col', v: x.v };
        throw fErr('there is no column “' + x.v + '”' + (names.some(n => n.toLowerCase() === lw) ? ' (names are case-sensitive)' : ' (a header with spaces goes in [square brackets])'), x.at);
      }
      throw fErr('“' + x.v + '” is out of place', x.at);
    }
    const tree = or();
    if (p < T.length) throw fErr('“' + T[p].v + '” is out of place', T[p].at);
    return tree;
  }
  function aggInside(n) { return !!n && (n.t === 'fn' && F_AGG.has(n.f) || ['a', 'b'].some(k => n[k] && aggInside(n[k])) || (n.args || []).some(aggInside)); }
  function fRound(x, d) {   // half away from zero on the number as written (2.675 -> 2.68): the decimal point moved in the text, not by multiplying
    d = Math.max(-15, Math.min(15, Math.trunc(d || 0)));
    const s = Math.sign(x), a = Math.abs(x), up = Math.round(Number(a + 'e' + d));
    return s * Number(up + 'e' + (-d));
  }
  function aggOf(f, xs) {   // xs: numbers, missing left out (counted by the caller)
    if (f === 'n') return xs.length;
    if (!xs.length) return null;
    if (f === 'sum') return xs.reduce((s, v) => s + v, 0);
    if (f === 'mean') return xs.reduce((s, v) => s + v, 0) / xs.length;
    if (f === 'min_of') return Math.min(...xs);
    if (f === 'max_of') return Math.max(...xs);
    if (f === 'median') { const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
    if (f === 'sd') { if (xs.length < 2) return null; const m = xs.reduce((s, v) => s + v, 0) / xs.length; return Math.sqrt(xs.reduce((s, v) => s + (v - m) * (v - m), 0) / (xs.length - 1)); }
    return null;
  }
  // evaluate one computed column over table T (cols by name); groupCol: the name of the group column (aggregates within each group) or ''
  function fColumn(tree, T, groupCol) {
    const byName = new Map(T.cols.map(c => [c.name, c])), g = groupCol ? byName.get(groupCol) : null, why = {}, aggCache = new Map();
    const miss = r => { why[r] = (why[r] || 0) + 1; return null; };
    const cell = (name, i) => { const c = byName.get(name), raw = c.raw[i]; if (raw == null || MISS.test(raw)) return null; if ((c.kind === 'number' || c.kind === 'bin' || c.computed) && isFinite(c.num[i])) return c.num[i]; return String(raw).trim(); };
    const num = v => typeof v === 'number' ? v : null;
    let reason = null;
    function ev(n, i) {
      switch (n.t) {
        case 'num': return n.v;
        case 'str': return n.v;
        case 'col': return cell(n.v, i);
        case 'neg': { const a = ev(n.a, i); return typeof a === 'number' ? -a : null; }
        case 'not': { const a = ev(n.a, i); return a == null ? null : (a === 0 || a === '' ? 1 : 0); }
        case 'bin': {
          const a = ev(n.a, i), b = ev(n.b, i);
          if (n.op === 'and') return a == null || b == null ? null : (a !== 0 && b !== 0 ? 1 : 0);
          if (n.op === 'or') return a == null || b == null ? null : (a !== 0 || b !== 0 ? 1 : 0);
          if (a == null || b == null) return null;
          if (['<', '<=', '>', '>=', '==', '!='].includes(n.op)) { if (typeof a !== typeof b) return n.op === '!=' ? 1 : n.op === '==' ? 0 : null; return cmp(a, n.op, b) ? 1 : 0; }
          if (typeof a !== 'number' || typeof b !== 'number') { reason = reason || 'text where a number is needed'; return null; }
          if (n.op === '+') return a + b; if (n.op === '-') return a - b; if (n.op === '*') return a * b;
          if (n.op === '/') { if (b === 0) { reason = reason || 'division by zero'; return null; } return a / b; }
          if (n.op === '^') { const r = Math.pow(a, b); if (!isFinite(r)) { reason = reason || 'a power that has no real value'; return null; } return r; }
          return null;
        }
        case 'fn': {
          const f = n.f;
          if (F_AGG.has(f)) return agg(n, i);
          if (f === 'if') { const c = ev(n.args[0], i); if (c == null) return null; return c !== 0 && c !== '' ? ev(n.args[1], i) : ev(n.args[2], i); }
          if (f === 'isna') return ev(n.args[0], i) == null ? 1 : 0;
          const xs = n.args.map(a => ev(a, i));
          if (xs.some(x => x == null)) return null;
          if (xs.some(x => typeof x !== 'number')) { reason = reason || 'text where a number is needed'; return null; }
          if (f === 'min') return Math.min(...xs);
          if (f === 'max') return Math.max(...xs);
          if (f === 'round') return fRound(xs[0], xs.length > 1 ? xs[1] : 0);
          const x = xs[0];
          if ((f === 'ln' || f === 'log10' || f === 'log2') && x <= 0) { reason = reason || f + ' of a value ≤ 0'; return null; }
          if (f === 'sqrt' && x < 0) { reason = reason || 'sqrt of a negative value'; return null; }
          const r = F_ONE[f](x); return isFinite(r) ? r : null;
        }
      }
      return null;
    }
    function agg(n, i) {
      const sc = n.args[1], all = sc && sc.t === 'all', key = n, gk = sc ? '*' : (g ? (MISS.test(g.raw[i]) ? null : g.raw[i]) : '*');
      if (gk === null) return null;   // a row with no group has no group mean
      let m = aggCache.get(key); if (!m) aggCache.set(key, m = new Map());
      if (!m.has(gk)) {
        const xs = [], keep = reason;
        for (let j = 0; j < T.n; j++) {
          if (sc && !all) { const c = ev(sc, j); if (c == null || c === 0 || c === '') continue; }
          else if (!sc && g && g.raw[j] !== gk) continue;
          const v = num(ev(n.args[0], j)); if (v != null && isFinite(v)) xs.push(v);
        }
        m.set(gk, aggOf(n.f, xs)); reason = keep;
      }
      const v = m.get(gk);
      if (v == null && n.f !== 'n') { reason = reason || n.f + ' of no values'; }
      return v;
    }
    const out = new Array(T.n);
    for (let i = 0; i < T.n; i++) {
      reason = null;
      const v = ev(tree, i);
      if (typeof v === 'number' && isFinite(v)) out[i] = v;
      else { out[i] = NaN; if (typeof v === 'string') miss('the formula gives text, not a number'); else if (reason) miss(reason); }
    }
    return { values: out, why };
  }

  /* ---------- the analysis table: the source, read in its layout (long, or one column per group), plus the computed columns ---------- */
  const anaMemo = { T: null, key: '', R: null };
  function anaTable(T0, st) {
    const shape = st && (st.shape === 'wide' || st.shape === 'paired') ? st.shape : 'long', cols = st && Array.isArray(st.cols) ? st.cols.slice(0, COL_CAP) : [];
    if (shape === 'long' && !cols.length) return { T: T0, errs: {}, bad: {} };
    const key = canon({ shape, w: st.wcols || null, cols, g: st.group || '', pid: st.pid || '' });
    if (anaMemo.T === T0 && anaMemo.key === key) return anaMemo.R;
    let T = T0;
    if (shape === 'wide') {
      const use = T0.cols.filter(c => (Array.isArray(st.wcols) && st.wcols.length ? st.wcols.includes(c.name) : (c.kind === 'number' || c.kind === 'bin')));
      const rows = [['group', 'value', 'row in file']];
      for (const c of use) for (let i = 0; i < T0.n; i++) { const raw = c.raw[i]; if (raw == null || MISS.test(raw)) continue; rows.push([c.name, isFinite(c.num[i]) ? String(c.num[i]) : raw, String(i + 1)]); }
      T = ED().data.dtTable(rows, '.');
      T.wide = use.map(c => c.name);
    } else if (shape === 'paired') {   // (item 87, round 1) one column per condition, each row one subject (id, pre, post): read as condition, value, subject
      const use = T0.cols.filter(c => Array.isArray(st.wcols) && st.wcols.includes(c.name)), idc = st.pid ? T0.cols.find(c => c.name === st.pid) : null;
      const rows = [['condition', 'value', 'subject']];
      for (let i = 0; i < T0.n; i++) { const id = idc && idc.raw[i] != null && !MISS.test(String(idc.raw[i]).trim()) ? String(idc.raw[i]).trim() : 'row ' + (i + 1); for (const c of use) { const raw = c.raw[i]; if (raw == null || MISS.test(raw)) continue; rows.push([c.name, isFinite(c.num[i]) ? String(c.num[i]) : raw, id]); } }
      T = ED().data.dtTable(rows, '.');
      T.paired = use.map(c => c.name);
    }
    const errs = Object.create(null), bad = Object.create(null);   // (review 4) by column name: a name is its own key
    if (cols.length) {
      T = { head: T.head.slice(), cols: T.cols.slice(), n: T.n, wide: T.wide };
      for (const c of cols) {
        let tree;
        try { if (T.head.includes(c.name)) throw fErr('a column of this name exists already'); tree = fParse(c.formula, T.head); }
        catch (e) { bad[c.name] = e.message; continue; }
        const r = fColumn(tree, T, shape === 'wide' ? 'group' : (st.group || ''));
        const raw = r.values.map(v => isFinite(v) ? String(v) : '');
        T.cols.push({ name: c.name, kind: 'number', computed: true, formula: c.formula, num: r.values, raw, missing: raw.filter(x => !x).length });
        T.head.push(c.name);
        if (Object.keys(r.why).length) errs[c.name] = r.why;
      }
    }
    const R = { T, errs, bad };
    anaMemo.T = T0; anaMemo.key = key; anaMemo.R = R;
    return R;
  }

  /* ---------- the analysis: pure functions of the table and the state (the check calls them too) ---------- */
  // state: {group, value, subject, rule: null | {kind, ...}, hand: [{row, reason, at, after}], test: {test, compare, correct}}
  // (item 87, round 1) group names that differ only in letter case or spaces ("Control", "control ") are one group in the analysis, unless the
  // user unticks it under Groups (st.joinCase true/false; set true by firstState, so an analysis made before keeps its groups). The file is never changed; Things to check names the spellings joined.
  // -> Map raw spelling -> the spelling used (the most frequent one, trimmed), or null when nothing is joined
  const joinKey = v => String(v == null ? '' : v).trim().replace(/\s+/g, ' ').toLowerCase();
  function joinMap(T, st) {
    if (!st || st.joinCase !== true || st.shape === 'wide') return null;   // (true from the first reading of a data set opened since round 1; an older analysis keeps its groups as they were)
    const g = T.cols.find(c => c.name === st.group); if (!g || g.kind !== 'text') return null;
    return ocOf(T, 'join:' + g.name, () => {
      const cnt = new Map(); for (let i = 0; i < T.n; i++) { const v = String(g.raw[i] == null ? '' : g.raw[i]); if (MISS.test(v.trim())) continue; cnt.set(v, (cnt.get(v) || 0) + 1); }
      const by = new Map(); for (const [v, k] of cnt) { const q = joinKey(v); if (!by.has(q)) by.set(q, []); by.get(q).push([v, k]); }
      const M = new Map(); let joined = 0;
      for (const L of by.values()) { L.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); const use = L[0][0].trim().replace(/\s+/g, ' '); for (const [v] of L) { if (v !== use) M.set(v, use); } if (L.length > 1 || L[0][0] !== use) joined += L.length > 1 ? 1 : 0; }
      return M.size ? Object.assign(M, { joined, sets: [...by.values()].filter(L => L.length > 1).map(L => L.map(x => x[0])) }) : null;
    });
  }
  function validRows(T, st) {
    const g = T.cols.find(c => c.name === st.group), v = T.cols.find(c => c.name === st.value), s = st.subject ? T.cols.find(c => c.name === st.subject) : null, out = [], jm = joinMap(T, st);
    if (!g || !v) return out;
    for (let i = 0; i < T.n; i++) { if (MISS.test(g.raw[i]) || !isFinite(v.num[i])) continue; out.push({ row: i + 1, group: jm && jm.has(g.raw[i]) ? jm.get(g.raw[i]) : g.raw[i], value: v.num[i], subj: s ? s.raw[i] : null }); }
    return out;
  }
  const orderOf = rows => { const o = []; for (const r of rows) if (!o.includes(r.group)) o.push(r.group); return o; };
  function ruleOut(T, st, rows) {   // the rows the rule excludes, worked out on every valid row (hand exclusions are separate), within each group
    const R = st.rule, out = new Set(), S = ED().stats.STATS;
    if (!R) return out;
    if (R.kind === 'criterion') {
      const c = T.cols.find(x => x.name === R.col); if (!c) return out;
      const numeric = (c.kind === 'number' || c.kind === 'bin') && isFinite(+R.value) && String(R.value).trim() !== '';
      for (let i = 0; i < T.n; i++) {
        const raw = c.raw[i]; if (MISS.test(raw)) continue;
        const a = numeric ? c.num[i] : raw.trim(), b = numeric ? +R.value : String(R.value).trim();
        if (numeric && !isFinite(a)) continue;
        if (cmp(a, R.op, b)) out.add(i + 1);
      }
      return out;
    }
    if (R.kind === 'cut') { for (const r of rows) if (cmp(r.value, R.op, +R.value)) out.add(r.row); return out; }
    for (const g of orderOf(rows)) {
      const rs = rows.filter(r => r.group === g), x = rs.map(r => r.value);
      if (R.kind === 'tukey') {
        const q1 = S.quantile(x, .25), q3 = S.quantile(x, .75), k = +R.k, lo = q1 - k * (q3 - q1), hi = q3 + k * (q3 - q1);
        for (const r of rs) if (r.value < lo || r.value > hi) out.add(r.row);
      } else if (R.kind === 'mad') {
        const med = S.quantile(x, .5), mad = S.quantile(x.map(v => Math.abs(v - med)), .5);
        if (mad > 0) for (const r of rs) if (Math.abs(0.6745 * (r.value - med) / mad) > 3.5) out.add(r.row);
      }
    }
    return out;
  }
  function cmp(a, op, b) { return op === '==' ? a === b : op === '!=' ? a !== b : op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : false; }
  function statsFor(rows, st, order, test, nLabel) {   // the editor's own dpStats on a plot-like object: the same code, results and methods as a data plot
    if (!test || !test.test || typeof dpStats !== 'function') return null;
    const gN = st.group, vN = st.value, sN = st.subject || '';
    const head = sN ? [gN, vN, sN] : [gN, vN], body = rows.map(r => sN ? [r.group, String(r.value), r.subj] : [r.group, String(r.value)]);
    const o = { kind: 'dot', table: ED().data.dtTsv([head].concat(body)), colX: gN, colY: vN, colGroup: '', colSubject: sN, subjMeans: true, test: test.test, compare: test.compare || 'all',
      correct: test.correct || 'holm', err: 'sd', center: 'mean', nLabel: nLabel || '', order: order.join('\n'), yscale: 'linear', kmTable: 'rows', colCens: '' };
    return dpStats(o);
  }
  /* ---------- survival rows (item 43, phase 2): the editor's own Kaplan–Meier code and log-rank test on a plot-like object ----------
     The event column holds 1 = died (0 = censored); a column named censored or alive holds the opposite, and is turned round here. The plate
     column (the cluster) goes along, so the methods say that the animals of each plate were pooled. */
  const survOn = st => !!(st && st.shape !== 'wide' && st.roles && st.roles.event && st.roles.ttime);
  function evOf(T, st) { const c = T.cols.find(x => x.name === (st.roles || {}).event), flip = !!(st.roles || {}).censFlip; return i => { const v = c ? c.num[i] : NaN; return v === 0 || v === 1 ? (flip ? 1 - v : v) : NaN; }; }
  function kmObj(T, st, rows, order, test, nLabel) {
    const ev = evOf(T, st), cl = (st.roles || {}).cluster && T.cols.find(c => c.name === st.roles.cluster), gN = st.group || 'group', tN = st.value || 'time';
    const head = [tN, 'event', gN].concat(cl && cl.name !== gN && cl.name !== tN ? [cl.name] : []);
    const body = rows.map(r => [String(r.value), isFinite(ev(r.row - 1)) ? String(ev(r.row - 1)) : '', r.group].concat(head.length > 3 ? [cl.raw[r.row - 1]] : []));
    return { kind: 'km', table: ED().data.dtTsv([head].concat(body)), colX: tN, colY: 'event', colGroup: gN, colSubject: '', kmTable: 'rows', colCens: '', test: test ? test.test : '', compare: test && test.compare || 'all', correct: test && test.correct || 'holm', order: order.join('\n'), nLabel: nLabel || '', yscale: 'linear' };
  }
  function kmStatsFor(T, st, rows, order, test, nLabel) { return typeof dpStats === 'function' ? dpStats(kmObj(T, st, rows, order, test, nLabel)) : null; }
  function kmDescribe(T, st, rows, order) {   // per group: n, deaths, censored, median survival and its 95 % interval (the editor's kmCurve / kmMedian, checked against SciPy's ecdf)
    const S = ED().stats.STATS, ev = evOf(T, st);
    return order.map(g => { const rs = rows.filter(r => r.group === g).map(r => ({ t: r.value, e: ev(r.row - 1) })).filter(r => r.e === 0 || r.e === 1), c = S.kmCurve(rs), m = S.kmMedian(c);
      return { n: rs.length, deaths: rs.filter(r => r.e === 1).length, censored: rs.filter(r => r.e === 0).length, median: m.median, lo: m.lo, hi: m.hi }; });
  }
  /* ---------- effect sizes, assumption checks and Friedman's test (2026-11-30) ----------
     Computed here with the editor's STATS primitives (normal, t, F and chi-square tails, ranks). Every number is checked against SciPy 1.18.1 / NumPy
     on made-up data: release/tests/tabs/data/make-ref-effects.py writes ref-effects.json, and the tab's selfTest and check-effects.js compare. */
  const SW = { c1: [0, 0.221157, -0.147981, -2.071190, 4.434685, -2.706056], c2: [0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633], c3: [0.544, -0.39978, 0.025054, -6.714e-4],
    c4: [1.3822, -0.77857, 0.062767, -0.0020322], c5: [-1.5861, -0.31082, -0.083751, 0.0038915], c6: [-0.4803, -0.082676, 0.0030302], g: [-2.273, 0.459] };
  const poly = (c, x) => { let r = 0; for (let i = c.length - 1; i >= 0; i--) r = r * x + c[i]; return r; };
  // the Shapiro–Wilk test: Royston's algorithm AS R94 (Applied Statistics 44, 1995), the one scipy.stats.shapiro runs. n from 3 to 5,000
  function shapiroWilk(raw) {
    const S = ED().stats.STATS, x = (raw || []).filter(v => isFinite(v)).slice().sort((a, b) => a - b), n = x.length;
    if (n < 3) return { n, W: NaN, p: NaN, why: 'needs 3 or more values' };
    if (n > 5000) return { n, W: NaN, p: NaN, why: 'more than 5,000 values' };
    const range = x[n - 1] - x[0]; if (!(range > 0)) return { n, W: NaN, p: NaN, why: 'all values are equal' };
    const nn2 = Math.floor(n / 2), a = new Array(nn2 + 1).fill(0);
    if (n === 3) a[1] = Math.SQRT1_2;
    else {
      const an25 = n + 0.25; let summ2 = 0;
      for (let i = 1; i <= nn2; i++) { a[i] = S.normPpf((i - 0.375) / an25); summ2 += a[i] * a[i]; }
      summ2 *= 2; const ssumm2 = Math.sqrt(summ2), rsn = 1 / Math.sqrt(n), a1 = poly(SW.c1, rsn) - a[1] / ssumm2;
      let i1, fac;
      if (n > 5) { i1 = 3; const a2 = -a[2] / ssumm2 + poly(SW.c2, rsn); fac = Math.sqrt((summ2 - 2 * a[1] * a[1] - 2 * a[2] * a[2]) / (1 - 2 * a1 * a1 - 2 * a2 * a2)); a[2] = a2; }
      else { i1 = 2; fac = Math.sqrt((summ2 - 2 * a[1] * a[1]) / (1 - 2 * a1 * a1)); }
      a[1] = a1; for (let i = i1; i <= nn2; i++) a[i] = -a[i] / fac;
    }
    // W: the squared correlation of the ordered values with the coefficients (as AS R94 computes it, 1 − W kept apart so that it keeps its digits)
    const co = x.map((v, i) => { const j = n - 1 - i; return i < j ? -a[i + 1] : i > j ? a[j + 1] : 0; }), xs = x.map(v => v / range);
    const ma = co.reduce((s, v) => s + v, 0) / n, mx = xs.reduce((s, v) => s + v, 0) / n;
    let ssa = 0, ssx = 0, sax = 0; for (let i = 0; i < n; i++) { const p = co[i] - ma, q = xs[i] - mx; ssa += p * p; ssx += q * q; sax += p * q; }
    const r = Math.sqrt(ssa * ssx), w1 = (r - sax) * (r + sax) / (ssa * ssx), W = 1 - w1;
    let p;
    if (n === 3) p = Math.max(0, 1.90985931710274 * (Math.asin(Math.sqrt(W)) - 1.04719755119660));
    else {
      let y = Math.log(w1), m, s; const ln = Math.log(n);
      if (n <= 11) { const gm = poly(SW.g, n); if (y >= gm) return { n, W, p: 1e-99 }; y = -Math.log(gm - y); m = poly(SW.c3, n); s = Math.exp(poly(SW.c4, n)); }
      else { m = poly(SW.c5, ln); s = Math.exp(poly(SW.c6, ln)); }
      p = S.normSf((y - m) / s);
    }
    return { n, W, p: Math.min(1, p) };
  }
  // the Brown–Forsythe test of equal spreads: one-way ANOVA on each value's distance from its group's median (scipy.stats.levene, center='median')
  function brownForsythe(groups) {
    const S = ED().stats.STATS, G = groups.map(g => g.filter(v => isFinite(v)));
    if (G.length < 2 || G.some(g => g.length < 2)) return null;
    const z = G.map(g => { const m = S.quantile(g, 0.5); return g.map(v => Math.abs(v - m)); });
    if (z.every(g => g.every(v => v === z[0][0]))) return null;
    const r = S.anova(z); return { stat: r.stat, df: r.df, p: r.p };
  }
  // Friedman's test for k conditions measured on the same n units (complete units only; ranks within each unit, ties averaged, with the tie
  // correction, as scipy.stats.friedmanchisquare); Kendall's W = chi-square / (n (k − 1))
  function friedman(blocks) {
    const S = ED().stats.STATS, n = blocks.length, k = n ? blocks[0].length : 0;
    if (n < 2 || k < 3) return null;
    const R = new Array(k).fill(0); let ties = 0;
    for (const b of blocks) { const rk = S.rank(b); rk.r.forEach((v, j) => { R[j] += v; }); for (const t of rk.ties) ties += t * (t * t - 1); }
    const c = 1 - ties / (k * (k * k - 1) * n); if (!(c > 0)) return null;
    const chi = (12 / (k * n * (k + 1)) * R.reduce((s, v) => s + v * v, 0) - 3 * n * (k + 1)) / c;
    return { stat: chi, df: k - 1, p: S.chi2Sf(chi, k - 1), W: chi / (n * (k - 1)), n, k, meanRanks: R.map(v => v / n) };
  }
  // effect sizes. Hedges' g: (mean A − mean B) / pooled SD, times the exact small-sample factor J = Γ(m/2) / (√(m/2) Γ((m − 1)/2)), m = nA + nB − 2
  // (Hedges 1981). Rank-biserial r = 2 U / (nA nB) − 1 (Kerby 2014): + when A tends to be larger. Paired: Cohen's d_z = mean difference / SD of the
  // differences, and the matched-pairs rank-biserial r = (W+ − W−) / (W+ + W−) over the differences that are not 0. One-way ANOVA: η² = SSbetween / SStotal
  function hedgesG(x, y) {
    const S = ED().stats.STATS, n1 = x.length, n2 = y.length, m = n1 + n2 - 2; if (n1 < 2 || n2 < 2 || m < 2) return NaN;
    const sp = Math.sqrt(((n1 - 1) * S.variance(x) + (n2 - 1) * S.variance(y)) / m); if (!(sp > 0)) return NaN;
    const J = Math.exp(S.lgamma(m / 2) - S.lgamma((m - 1) / 2)) / Math.sqrt(m / 2);
    return J * (S.mean(x) - S.mean(y)) / sp;
  }
  function pairedDiffs(xa, ya) { const d = []; for (let i = 0; i < Math.min(xa.length, ya.length); i++) if (isFinite(xa[i]) && isFinite(ya[i])) d.push(xa[i] - ya[i]); return d; }
  function dz(d) { const S = ED().stats.STATS; if (d.length < 2) return NaN; const s = Math.sqrt(S.variance(d)); return s > 0 ? S.mean(d) / s : NaN; }
  function rbPaired(d) { const S = ED().stats.STATS, nz = d.map(v => +v.toPrecision(12)).filter(v => v !== 0); if (!nz.length) return NaN; const r = S.rank(nz.map(Math.abs)).r; let wp = 0, wm = 0; nz.forEach((v, i) => { if (v > 0) wp += r[i]; else wm += r[i]; }); return (wp - wm) / (wp + wm); }
  function etaSq(groups) { const all = groups.flat(), S = ED().stats.STATS, gm = S.mean(all); let sst = 0, ssb = 0; for (const v of all) sst += (v - gm) * (v - gm); for (const g of groups) { const m = S.mean(g); ssb += g.length * (m - gm) * (m - gm); } return sst > 0 ? ssb / sst : NaN; }
  // the numbers a test compared, per group, as dpStats takes them: with a unit column, one mean per unit (in the order the units first appear)
  function testGroups(rows, st, order) {
    return order.map(g => { const rs = rows.filter(r => r.group === g); if (!st.subject) return { vals: rs.map(r => r.value), subj: rs.map(() => null) };
      const by = new Map(); for (const r of rs) { const s = r.subj == null ? '' : r.subj; if (!by.has(s)) by.set(s, []); by.get(s).push(r.value); }
      const S = ED().stats.STATS, k = [...by.keys()]; return { vals: k.map(s => S.mean(by.get(s))), subj: k }; });
  }
  function matched(A, B) { const ma = new Map(A.subj.map((s, i) => [s, A.vals[i]])), x = [], y = []; B.subj.forEach((s, i) => { if (ma.has(s)) { x.push(ma.get(s)); y.push(B.vals[i]); } }); return [x, y]; }
  // effect sizes and checks for a shown result R (dpStats' rows, in place): r.es = {name, v}; R.checks = {normal: [...], spread, note}
  function addEffects(R, rows, st, order, test) {
    if (!R || !test || !R.rows) return R;
    const G = testGroups(rows, st, order), t = test.test;
    for (const r of R.rows) {
      if (r.a == null || r.b == null || !G[r.a] || !G[r.b]) continue;
      if (t === 'welch' || t === 'student') r.es = { name: 'Hedges’ g', v: hedgesG(G[r.a].vals, G[r.b].vals) };
      else if (t === 'mannwhitney' && isFinite(r.stat)) r.es = { name: 'rank-biserial r', v: 2 * r.stat / (G[r.a].vals.length * G[r.b].vals.length) - 1 };
      else if (t === 'paired' || t === 'wilcoxon') { const [x, y] = matched(G[r.a], G[r.b]), d = pairedDiffs(x, y); r.es = t === 'paired' ? { name: 'Cohen’s d_z', v: dz(d) } : { name: 'rank-biserial r', v: rbPaired(d) }; }
    }
    if (t === 'anova' && R.overall) R.overall.es = { name: 'η²', v: etaSq(G.map(g => g.vals)) };
    // assumption checks (shown, never acted on): normality of each group (paired: of the differences) for the tests that assume it; equal spreads
    const para = ['welch', 'student', 'anova', 'welchanova', 'paired'].includes(t), ck = { normal: [], spread: null, test: t };
    if (t === 'paired') { if (order.length === 2) { const [x, y] = matched(G[0], G[1]); ck.normal.push(Object.assign({ name: 'differences (' + order[0] + ' − ' + order[1] + ')' }, shapiroWilk(pairedDiffs(x, y)))); } }
    else if (para) { G.forEach((g, i) => ck.normal.push(Object.assign({ name: order[i] }, shapiroWilk(g.vals)))); ck.spread = brownForsythe(G.map(g => g.vals)); }
    else if (t === 'mannwhitney' || t === 'kruskal') ck.spread = brownForsythe(G.map(g => g.vals));
    R.checks = ck;
    return R;
  }
  // Friedman's test on the units measured in every condition, then each pair with the Wilcoxon signed-rank test, corrected as chosen
  function friedmanStats(rows, st, order, test, nLabel) {
    const S = ED().stats.STATS, G = testGroups(rows, Object.assign({}, st, { subject: st.subject || '' }), order), warn = [], out = [];
    const R = { test: 'friedman', name: 'Friedman’s test with Wilcoxon signed-rank tests for the pairs', rows: out, overall: null, warn, note: STATS_NOTE_W(), methods: '' };
    if (!st.subject) { warn.push('Friedman’s test needs the unit column (which values belong together)'); return R; }
    const maps = G.map(g => new Map(g.subj.map((s, i) => [s, g.vals[i]]))), units = [...maps[0].keys()].filter(s => maps.every(m => m.has(s)));
    const all = new Set(G.flatMap(g => g.subj)), left = all.size - units.length, blocks = units.map(s => maps.map(m => m.get(s)));
    const F = friedman(blocks);
    if (!F) { warn.push('Friedman’s test needs 3 or more conditions and 2 or more ' + (nLabel || 'units') + ' measured in all of them'); return R; }
    R.overall = { stat: F.stat, statName: 'χ²', df: F.df, p: F.p, es: { name: 'Kendall’s W', v: F.W } };
    const pairs = []; if (test.compare === 'all') { for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) pairs.push([i, j]); } else for (let j = 1; j < order.length; j++) pairs.push([0, j]);
    for (const [a, b] of pairs) { const x = blocks.map(r => r[a]), y = blocks.map(r => r[b]), w = S.wilcoxon(x, y); out.push({ a, b, n: [units.length, units.length], stat: w.stat, statName: 'W+', p: w.p, method: w.method, es: { name: 'rank-biserial r', v: rbPaired(pairedDiffs(x, y)) } }); }
    const adj = out.length > 1 && test.correct !== 'none' ? S.adjust(out.map(r => r.p), test.correct) : out.map(r => r.p); out.forEach((r, i) => { r.padj = adj[i]; });
    if (left) warn.push(left + ' ' + (nLabel || 'units') + ' not measured in every condition are left out (Friedman’s test needs complete units)');
    if (units.length < 3) warn.push('n below 3: a test says little with so few ' + (nLabel || 'units'));
    const cmp = test.compare === 'all' || order.length === 2 ? 'the ' + out.length + ' pairwise comparisons' : 'the ' + out.length + ' comparisons with ' + order[0];
    R.methods = 'Values of the ' + units.length + ' ' + (nLabel || 'units') + ' measured under all ' + order.length + ' conditions were compared with Friedman’s test (ranks within each unit, ties averaged and corrected); ' + cmp + ' used the Wilcoxon signed-rank test (two-sided)' + (out.length > 1 && test.correct !== 'none' ? ', with p values adjusted with ' + ((typeof DP_CORRN !== 'undefined' && DP_CORRN[test.correct]) || test.correct) : '') + '. n = ' + units.length + ' ' + (nLabel || 'units') + '.';
    return R;
  }
  // (item 87, round 4) each group against a stated value mu: the one-sample t test (Cohen's d = (mean − mu) / SD; the interval is of the mean minus mu)
  // or the one-sample Wilcoxon signed-rank test (the matched rank-biserial r of the values minus mu); on one number per unit when there is a unit
  // column; with 2 or more groups, each group is tested and the p values corrected as chosen. STATS.oneSample / oneWilcoxon, checked against SciPy.
  function oneStats(rows, order, test, nLabel) {
    const S = ED().stats.STATS, mu = test.mu === '' || test.mu == null ? NaN : +test.mu, wil = test.test === 'onewilcoxon', out = [], warn = [], u = nLabel || 'values';
    const R = { test: test.test, name: testName(test.test), rows: out, overall: null, warn, note: STATS_NOTE_W(), methods: '' };
    if (!isFinite(mu)) { warn.push('Type the value to compare with first.'); return R; }
    order.forEach((g, i) => { const v = rows.filter(r => r.group === g).map(r => r.value).filter(x => isFinite(x)), name = g + ' against ' + fmt(mu);
      if (v.length < 2) { out.push({ a: i, group: name, n: [v.length], p: NaN, why: 'needs 2 or more ' + u }); return; }
      if (wil) { const w = S.oneWilcoxon(v, mu); out.push({ a: i, group: name, n: [v.length], stat: w.stat, statName: 'W+', p: w.p, method: w.method, es: { name: 'rank-biserial r', v: rbPaired(v.map(x => x - mu)) } }); }
      else { const t = S.oneSample(v, mu); out.push({ a: i, group: name, n: [v.length], stat: t.stat, statName: 't', df: t.df, p: t.p, diff: t.diff, ci: [t.ci[0] - mu, t.ci[1] - mu], es: { name: 'Cohen’s d', v: t.d } }); }
    });
    const ok = out.filter(r => isFinite(r.p)), adj = ok.length > 1 && test.correct !== 'none' ? S.adjust(ok.map(r => r.p), test.correct) : ok.map(r => r.p); ok.forEach((r, i) => { r.padj = adj[i]; });
    const ns = out.map(r => r.n[0]), lo = Math.min(...ns), hi = Math.max(...ns);
    if (ns.length && lo < 3) warn.push('n below 3: a test says little with so few ' + u + '.');
    if (wil && out.some(r => r.method === 'normal')) warn.push('Ties or values equal to ' + fmt(mu) + ': the p value uses the normal approximation (with continuity correction); values equal to ' + fmt(mu) + ' are left out, as Wilcoxon’s test does.');
    R.methods = (wil ? 'The values minus ' + fmt(mu) + ' were tested with the Wilcoxon signed-rank test (two-sided' + (out.some(r => r.method === 'exact') ? ', exact where there are no ties' : '') + ')' : 'The mean was compared with ' + fmt(mu) + ' by a one-sample t test (two-sided)') +
      (order.length > 1 ? ' in each of the ' + order.length + ' groups, the p values corrected by ' + corrName(test) : '') + '; n = ' + (lo === hi ? nf(lo) : nf(lo) + ' to ' + nf(hi)) + ' ' + u + (order.length > 1 ? ' per group' : '') +
      (nLabel ? ' (one mean per ' + nLabel.replace(/s$/, '') + ')' : '') + '. The value ' + fmt(mu) + ' is part of the setup and is written in the analysis log with the result.';
    return R;
  }
  // a suggestion for the value to compare with, from the column's name only (offered as a button, never filled in by itself)
  const muHint = name => { const v = String(name || ''); return /fold|ratio|relative|normali[sz]ed|rel_/i.test(v) ? [1, 'a ratio or fold change: 1 means no change'] : /percent|pct|%|_perc/i.test(v) ? [100, 'a percentage: 100 means the same as the reference'] : /change|diff|delta|δ/i.test(v) ? [0, 'a change or difference: 0 means none'] : null; };
  const muName = (st, C) => st.shape === 'wide' ? (st.wcols || C.order).join(' ') : st.value;
  function muBox(st, C, onSet) {   // the value to compare with: typed, or the suggestion taken with one click
    const t = st.test || {}, cur = t.mu === '' || t.mu == null ? '' : String(t.mu), h = muHint(muName(st, C));
    const inp = el('input', { type: 'text', inputmode: 'decimal', size: '8', value: cur, 'data-do': 'mu', 'aria-label': 'The value to compare with' });
    const set = v => { const x = String(v).trim().replace(',', '.'); if (x !== '' && !isFinite(+x)) { say('Type a number'); return; } onSet(x === '' ? '' : +x); };
    inp.onchange = () => set(inp.value);
    return el('div', { class: 'dw-row', 'data-mu': cur || 'none' }, [el('label', null, ['Compare the mean with ', inp]),
      h && String(h[0]) !== cur ? btn('Use ' + h[0], () => set(h[0]), { 'data-do': 'mu-hint', title: muName(st, C) + ': ' + h[1] }) : null,
      h ? el('span', { class: 'muted', text: muName(st, C) + ' looks like ' + h[1] + '.' }) : el('span', { class: 'muted', text: 'The value the mean is tested against: 0 for changes, 1 for ratios, 100 for percentages, or a reference value.' })]);
  }
  /* ---------- (item 87, round 7) two factors, or a covariate: two-way ANOVA and ANCOVA (linear models) ----------
     Two-way ANOVA: the group column and a second factor that crosses it (a text column with 2 to 12 levels, every combination of the two with 2 or
     more values): each factor's effect and their interaction, F tests with type III sums of squares (sum-to-zero coding, as GraphPad Prism and SPSS
     give them; type II as a setting), partial η²; the means per combination. ANCOVA: the groups compared adjusted for a covariate (a number column
     the reading names as one: a baseline, an age...): one common slope; the adjusted means at the covariate's mean with 95 % intervals; the test of
     equal slopes, said when they differ. Offered on one value per row (no unit, no time); first in the list when the table has such a column, never
     run by itself. STATS.anova2 / STATS.ancova, checked against statsmodels (dev/stats-ref/make-refs.py; make-ref-lm.py for the check's tables). */
  function lmFactors(T, st, rows) {
    const R = st.roles || {}, skip = new Set([st.group, st.value, st.subject, timeOf(st), R.event, R.ttime, R.cluster].concat(R.rowno || []).filter(Boolean)), out = [], G = new Set(rows.map(r => r.group));
    for (const c of T.cols) {
      if (skip.has(c.name) || c.kind === 'number' || c.kind === 'date' || c.computed) continue;
      const cell = new Map(), L = new Set(); let ok = rows.length > 0;
      for (const r of rows) { const v = String(c.raw[r.row - 1] == null ? '' : c.raw[r.row - 1]).trim(); if (!v || MISS.test(v)) { ok = false; break; } L.add(v); const k = r.group + '\u0001' + v; cell.set(k, (cell.get(k) || 0) + 1); }
      if (ok && L.size >= 2 && L.size <= 12 && cell.size === L.size * G.size && [...cell.values()].every(n => n >= 2)) out.push(c.name);
    }
    return out;
  }
  // a covariate: one the reading named (a number constant within each unit), or a number column named as one measured before or beside the outcome
  const LM_COV = /(^|_)(baseline|base|pre|before|initial|start|t0|day_?0|week_?0|d0|w0|covariate|age)(_|$)/i;
  const lmCovs = (T, st) => { const R = st.roles || {}, skip = new Set([st.value, st.group, st.subject, timeOf(st), R.event, R.ttime].concat(R.rowno || []).filter(Boolean));
    const L = (R.covariates || []).concat(T.cols.filter(c => LM_COV.test(String(c.name).trim().replace(/[\s.-]+/g, '_'))).map(c => c.name));
    return [...new Set(L)].filter(n => !skip.has(n) && (T.cols.find(c => c.name === n) || {}).kind === 'number'); };
  function lmOffer(T, st, rows, S) {   // {factors, covs, first, rest}, or null: on one value per row only
    if (st.shape === 'wide' || timeOf(st) || (S && S.unit && S.kind !== 'onerow')) return null;
    const factors = lmFactors(T, st, rows), covs = lmCovs(T, st); if (!factors.length && !covs.length) return null;
    const first = factors.length ? 'anova2' : 'ancova';
    return { factors, covs, first, rest: first === 'anova2' && covs.length ? ['ancova'] : [] };
  }
  function lmStats(T, st, rows, test) {
    const S = ED().stats.STATS, R = { test: test.test, name: testName(test.test), rows: [], overall: null, warn: [], note: STATS_NOTE_W(), methods: '' };
    const c = T.cols.find(x => x.name === test.by), two = test.test === 'anova2';
    if (!c) { R.warn.push(two ? 'Choose the second factor first.' : 'Choose the covariate first.'); return R; }
    const y = rows.map(r => r.value), g = rows.map(r => r.group), b = rows.map(r => c.raw[r.row - 1]);
    if (two) {
      const M = S.anova2(y, g, b, { ss: test.ss === 'II' ? 'II' : 'III' }); R.lm = M;
      if (M.why) { R.warn.push('No two-way ANOVA: ' + M.why + '.'); return R; }
      const nm = { a: st.group, b: test.by, ab: st.group + ' × ' + test.by + ' (interaction)' };
      R.rows = M.rows.map((x, i) => ({ a: i, group: nm[x.term], n: [M.n], stat: x.F, statName: 'F', df: [x.df, M.resid.df], p: x.p, es: { name: 'partial η²', v: x.eta2p } }));
      const ns = M.cells.map(x => x.n), lo = Math.min(...ns), hi = Math.max(...ns);
      if (lo < 3) R.warn.push('Fewer than 3 values in a combination of ' + st.group + ' and ' + test.by + ': a test says little with so few.');
      if (isFinite(M.rows[2].p) && M.rows[2].p < 0.05) R.warn.push('The interaction is clear: the effect of ' + st.group + ' depends on ' + test.by + ' (and the other way round), so each factor’s own effect should not be read alone. The means per combination, below, show how.');
      R.methods = 'The values were analyzed by two-way ANOVA with ' + st.group + ' and ' + test.by + ' as fixed factors and their interaction (' + (M.ss === 'III' ? 'type III sums of squares, sum-to-zero coding' : 'type II sums of squares') + (M.balanced ? '; the same number of values in every combination, so type II and type III agree' : '') +
        '); F tests on ' + nf(M.resid.df) + ' residual degrees of freedom; effect sizes are partial η². n = ' + nf(M.n) + ' values in ' + M.cells.length + ' combinations (' + (lo === hi ? nf(lo) : nf(lo) + ' to ' + nf(hi)) + ' each). The three F tests are not corrected for one another.';
    } else {
      const M = S.ancova(y, g, b); R.lm = M;
      if (M.why) { R.warn.push('No ANCOVA: ' + M.why + '.'); return R; }
      R.rows = [{ a: 0, group: st.group + ', adjusted for ' + test.by, n: [M.n], stat: M.group.F, statName: 'F', df: [M.group.df, M.resid.df], p: M.group.p, es: { name: 'partial η²', v: M.group.eta2p } },
        { a: 1, group: test.by + ' (the covariate)', n: [M.n], stat: M.cov.F, statName: 'F', df: [1, M.resid.df], p: M.cov.p, es: { name: 'partial η²', v: M.cov.eta2p } }];
      const sl = M.slopes;
      if (sl && isFinite(sl.p) && sl.p < 0.05) R.warn.push('The slopes of ' + st.value + ' on ' + test.by + ' differ between the groups (F(' + sl.df.map(fmt).join(', ') + ') = ' + fmt(sl.F) + ', ' + fmtP(sl.p) + '). ANCOVA assumes one common slope: here the difference between the groups depends on ' + test.by + ', so the adjusted means should not be read alone.');
      R.methods = 'The values of ' + st.value + ' were compared between the groups of ' + st.group + ' adjusted for ' + test.by + ' by ANCOVA (a linear model with one common slope; type II sums of squares); the adjusted means are at the mean ' + test.by + ' (' + fmt(M.xMean) + '), with 95% confidence intervals' +
        (sl ? '; equal slopes were checked by the ' + st.group + ' × ' + test.by + ' interaction (F(' + sl.df.map(fmt).join(', ') + ') = ' + fmt(sl.F) + ', ' + fmtP(sl.p) + ')' : '') + '. n = ' + nf(M.n) + ' values with both ' + st.value + ' and ' + test.by + '.';
    }
    return R;
  }
  function lmBlock(st, C, R) {   // the means per combination (two-way ANOVA), the adjusted means and the slope (ANCOVA)
    const M = R && R.lm; if (!M || M.why) return null;
    const tbl = (cap, head, rows, mark) => el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d', 'data-lm': mark }, [el('caption', { text: cap }), el('thead', null, [el('tr', null, head.map(h => el('th', { text: h })))]), el('tbody', null, rows.map(r => el('tr', null, r.map(x => el('td', { text: x })))))])]);
    if (M.test === 'anova2') return el('div', { class: 'dw-lm' }, [tbl('Means per combination of ' + st.group + ' and ' + st.test.by, [st.group, st.test.by, 'n', 'mean', 'SD'], M.cells.map(c => [c.a, c.b, nf(c.n), fmt(c.mean), isFinite(c.sd) ? fmt(c.sd) : '—']), 'cells')]);
    return el('div', { class: 'dw-lm' }, [tbl('Adjusted means of ' + st.value + ' (at ' + st.test.by + ' = ' + fmt(M.xMean) + ')', [st.group, 'n', 'mean', 'mean ' + st.test.by, 'adjusted mean (95% CI)'], M.adj.map(a => [a.level, nf(a.n), fmt(a.mean), fmt(a.xMean), fmt(a.adj) + ' (' + fmt(a.ci[0]) + ' to ' + fmt(a.ci[1]) + ')']), 'adjusted'),
      el('p', { 'data-lm': 'slope', text: 'Common slope: ' + fmt(M.slope) + ' (SE ' + fmt(M.slopeSe) + ') per unit of ' + st.test.by + (M.slopes ? '. Equal slopes: F(' + M.slopes.df.map(fmt).join(', ') + ') = ' + fmt(M.slopes.F) + ', ' + fmtP(M.slopes.p) + (M.slopes.p < 0.05 ? ': they differ.' : ': no clear difference.') : '.') }),
      el('p', { class: 'muted', text: 'An adjusted mean is the mean each group would have at the same ' + st.test.by + ': its mean moved along the common slope to the overall mean of ' + st.test.by + '.' })]);
  }
  const setMu = v => { act('setup', 'value compared with: ' + (v === '' ? 'none' : v), s => { s.test = Object.assign({ compare: 'all', correct: 'holm' }, s.test || {}, { mu: v }); }); saveA(); draw(); };
  const STATS_NOTE_W = () => { try { return STATS_NOTE; } catch (e) { return 'Experimental statistics: not peer-reviewed yet. Do not use them for publications.'; } };
  function compute(T0, st) {
    const AN = anaTable(T0, st), T = AN.T;
    const rows = validRows(T, st), order = orderOf(rows), rOut = ruleOut(T, st, rows), hand = new Set((st.hand || []).map(h => h.row));
    const ex = new Set([...rOut, ...hand]), kept = rows.filter(r => !ex.has(r.row)), D = ED().stats.STATS.describe;
    const by = (rs, g) => rs.filter(r => r.group === g).map(r => r.value);
    // (item 43, phase 1) the structure the roles give, and n in units: descriptives over one number per unit (its mean; for repeated measures over
    // time, the summary chosen for the tests, or the unit's mean until one is chosen); tests per the structure (design 4 and 6)
    const S = st.shape === 'wide' ? null : structOf(T, st, rows), how = sumOf(st), rep = !!(S && S.kind === 'repeated'), units = !!(S && S.unit && S.kind !== 'onerow');
    const sumAll = units ? unitSummaries(T, st, rows, rep ? (how || 'mean') : 'mean') : null, sumKept = units ? unitSummaries(T, st, kept, rep ? (how || 'mean') : 'mean') : null;
    const t = st.test, nl = units ? unitsWord(st.subject) : '', vst = { group: st.group, value: st.value, subject: '' };
    let results = null;
    const surv = !!(S && S.kind === 'survival');
    if (t && t.test) {
      if (t.rows) results = { all: statsFor(rows, vst, order, t, 'rows'), kept: statsFor(kept, vst, order, t, 'rows') };   // (Other tests: rows as independent, acknowledged)
      else if (surv) results = t.test === 'logrank' ? { all: kmStatsFor(T, st, rows, order, t, ''), kept: kmStatsFor(T, st, kept, order, t, '') } : null;
      else if (t.test === 'friedman') results = { all: friedmanStats(rows, st, order, t, nl), kept: friedmanStats(kept, st, order, t, nl) };
      else if (isOne(t.test)) { const src = rs => rep ? (how ? unitSummaries(T, st, rs, how).rows : null) : units ? unitSummaries(T, st, rs, 'mean').rows : rs, a = src(rows); results = a ? { all: oneStats(a, order, t, nl), kept: oneStats(src(kept), order, t, nl) } : null; }   // (item 87, round 4)
      else if (isLm(t.test)) results = { all: lmStats(T, st, rows, t), kept: lmStats(T, st, kept, t) };   // (item 87, round 7)
      else if (rep) results = how ? { all: statsFor(unitSummaries(T, st, rows, how).rows, vst, order, t, nl), kept: statsFor(unitSummaries(T, st, kept, how).rows, vst, order, t, nl) } : null;
      else results = { all: statsFor(rows, st, order, t, nl), kept: statsFor(kept, st, order, t, nl) };
      if (results && !surv && t.test !== 'friedman' && !isOne(t.test) && !isLm(t.test)) {   // (2026-11-30) effect sizes and assumption checks beside the p values, on the numbers each test compared
        const src = rs => t.rows ? rs : rep ? unitSummaries(T, st, rs, how).rows : rs, sst = t.rows || rep ? vst : st;
        for (const [k, rs] of [['all', rows], ['kept', kept]]) if (results[k]) results[k] = addEffects(Object.assign({}, results[k], { rows: results[k].rows.map(r => Object.assign({}, r)), overall: results[k].overall ? Object.assign({}, results[k].overall) : null }), src(rs), sst, order, t);
      }
    }
    return {
      T, AN, rows, order, ruleOut: rOut, hand, excluded: ex, kept, S, sumAll, sumKept, needSummary: rep && !how,
      describeAll: order.map(g => D(units ? by(sumAll.rows, g) : by(rows, g))), describeKept: order.map(g => D(units ? by(sumKept.rows, g) : by(kept, g))),
      rowsN: order.map(g => rows.filter(r => r.group === g).length), rowsKeptN: order.map(g => kept.filter(r => r.group === g).length),
      lost: order.map(g => rows.filter(r => r.group === g && ex.has(r.row)).length),
      lostHand: order.map(g => rows.filter(r => r.group === g && hand.has(r.row) && !rOut.has(r.row)).length),
      results, surv, km: surv ? { all: kmDescribe(T, st, rows, order), kept: kmDescribe(T, st, kept, order) } : null
    };
  }
  function ruleText(R) {
    if (!R) return 'not decided yet';
    if (R.kind === 'criterion') return 'exclude rows where ' + R.col + ' ' + R.op + ' ' + R.value;
    if (R.kind === 'cut') return 'a cut on the measured value: exclude ' + R.op + ' ' + R.value + (R.why ? ' (why: ' + R.why + ')' : '');
    if (R.kind === 'tukey') return 'Tukey’s fences, ' + R.k + ' × IQR within each group';
    if (R.kind === 'mad') return 'modified z-score (median and MAD) over 3.5 within each group';
    return R.kind;
  }

  /* ---------- the analysis file and its log ---------- */
  function firstState(T) {   // the state of a data set opened for the first time (2026-12-01: one function, so the check reads a table as the workspace does)
    const set = { T }, A = {};
    const g = ED().data.dtGuess(set.T);
    A.state = { joinCase: true, group: g.shape === 'long' ? g.x : (set.T.cols.find(c => c.kind === 'text') || {}).name || '', value: g.shape === 'long' ? g.y : (set.T.cols.find(c => c.kind === 'number') || {}).name || '', subject: '', rule: null, hand: [], test: { test: '', compare: 'all', correct: 'holm' } };
    // a first reading that gives a result (usability round 2026-11-27): a column named as a group (condition, blind_group, strain…) is the group, and a
    // day, date, id or plate column is never the value when another column of numbers is there (Lab tools' scoring table read "date" by "day")
    { const GR = /^(condition|conditions|group|groups|blind[_ ]?group|treatment|strain|genotype)$/i, NOTV = /^(day|days|date|time|row|id|index|plate|well|n)$/i, C = set.T.cols;
    const gc = C.find(c => c.kind === 'text' && GR.test(c.name)); if (gc && g.shape !== 'wide') A.state.group = gc.name;
    if (gc || NOTV.test(A.state.value || '') || A.state.value === A.state.group) { const vc = C.find(c => (c.kind === 'number' || c.kind === 'bin') && !NOTV.test(c.name) && c.name !== A.state.group); if (vc) A.state.value = vc.name; } }
    const sp = readSpec(set.T), mt = !sp && readMat(set.T);   // (item 78, slice 3) a mass spectrum or a matrix is no table of one column per group either
    if (sp) { A.state.value = sp.form === 'long' ? sp.y : sp.ys[0]; A.state.group = sp.form === 'long' ? sp.sample : ''; }
    if (mt) { A.state.value = mt.colNames[0]; A.state.group = ''; }
    const trc = !sp && !mt && readTrace(set.T);   // (item 78) a signal over an axis is no table of one column per group: its first signal is the value
    if (trc) { A.state.value = trc.form === 'long' ? trc.y : trc.ys[0]; A.state.group = trc.form === 'long' ? trc.sample : ''; }
    const cal = !trc && !sp && !mt && readCal(set.T);   // (item 78, slice 2) nor is a concentration and a signal (named so): two measurements, offered as a calibration
    if (cal) { A.state.value = cal.y; A.state.group = ''; }
    // (item 87, round 1) a measurement before and after on each row (pre / post, baseline / follow-up) with no group column: each row is one
    // subject measured twice, read as paired (one column per condition)
    const pp = !trc && !cal && !sp && !mt && prePostOf(set.T), grpCol = set.T.cols.find(c => c.kind === 'text' && (() => { const d = new Set(c.raw.map(v => String(v == null ? '' : v).trim()).filter(v => v && !MISS.test(v))); return d.size >= 2 && d.size <= Math.max(2, set.T.n / 2); })());
    if (pp && !grpCol) { Object.assign(A.state, pairedState(set.T, [pp.pre, pp.post])); applyReading(A.state, anaTable(set.T, A.state).T, 'reading'); Object.assign(A.state, { group: 'condition', value: 'value', subject: 'subject' }); if (A.state.roles) A.state.roles = Object.assign({}, A.state.roles, { unit: 'subject', group: 'condition', value: 'value' }); return A.state; }
    // (item 87, round 1) a group written as a number code (group = 1, 2, 3 beside a score) is a group column, not one column per group: named like a
    // group, whole numbers, 2 to 12 codes, each on at least two rows, and another column of numbers to be the value
    const codeG = g.shape === 'wide' && !trc && !cal && !sp && !mt && set.T.cols.find(c => (c.kind === 'number' || c.kind === 'bin') && /^(group|groups|condition|conditions|treatment|treatments|arm|arms|cohort|strain|genotype|dose[_ ]?group|group[_ ]?code|grp)$/i.test(c.name) && (() => { const m = new Map(); let ok = true; for (const v of c.num) { if (!isFinite(v)) continue; if (!Number.isInteger(v)) { ok = false; break; } m.set(v, (m.get(v) || 0) + 1); } return ok && m.size >= 2 && m.size <= 12 && [...m.values()].every(k => k >= 2); })());
    const codeV = codeG && set.T.cols.find(c => c !== codeG && (c.kind === 'number' || c.kind === 'bin') && !/^(id|row|index|n|no|number|subject|sample|animal|mouse|patient|participant)$/i.test(c.name));
    if (codeG && codeV) { A.state.group = codeG.name; A.state.value = codeV.name; applyReading(A.state, set.T, 'reading'); A.state.group = codeG.name; A.state.value = codeV.name; return A.state; }
    if (set.T.n && g.shape === 'wide' && !trc && !cal && !sp && !mt) Object.assign(A.state, wideState(set.T));   // one column per group: read so at once (a reading setting, logged with the first result)
    else applyReading(A.state, set.T, 'reading');   // (item 43, phase 1) the reading: unit, group, time, value (a pending step, logged with the first result)
    return A.state;
  }
  // ---- (item 87, round 2) the guided path. The readings a table allows: a family of design (each subject measured once, measured more than
  // once, survival, counts, two measurements, a signal, a grid), a layout within it, and the columns that could fill each role. One short question
  // at a time, asked only where the readings left still differ; each answer rules readings out until one is left. The first option of every
  // question is SiliCoDraw's own reading (the analysis in force), so answering with it each time keeps that reading. Nothing is written until
  // the user takes the reading at the end (one 'setup' step, undoable, logged with the next result like any change of roles).
  const GD_FAM = [
    ['once', 'Groups to compare, each animal, sample or person measured once', 'two or more groups (control, treated…); one value each'],
    ['repeat', 'The same animals, samples or people measured more than once', 'before and after, over days or weeks, or several readings of each sample'],
    ['survival', 'Time until an event, such as death', 'a time for each one, and whether the event happened or it was censored'],
    ['counts', 'Counts of outcomes', 'how many in each group were alive or dead, yes or no; or successes out of trials'],
    ['relate', 'Two measurements on each row, to see how they relate', 'a correlation, or a calibration line of known amounts and their signal'],
    ['signal', 'A signal along an axis', 'a chromatogram, a time course of one signal, a spectrum'],
    ['grid', 'A grid of numbers with a named row and column for each cell', 'genes × samples, a plate: drawn as a heat map']];
  const GD_KINDS = { once: ['groups', 'wide'], repeat: ['groups', 'paired'], survival: ['survival'], counts: ['counts', 'trials'], relate: ['xy', 'cal', 'dose'], signal: ['trace', 'spec'], grid: ['mat'] };
  const GD_LAYOUT = {
    once: { groups: ['A column says the group, another holds the values', 'one row per measurement'], wide: ['One column per group', 'each column holds one group’s values'] },
    repeat: { groups: ['One row per measurement, and a column names who or what was measured', 'an id that repeats on several rows'], paired: ['One row per animal, sample or person, one column per condition', 'before and after side by side'] },
    counts: { counts: ['One row per animal or person, with its outcome (or a column of counts)', 'alive / dead, yes / no'], trials: ['Successes and trials as two columns of numbers', 'hatched out of laid, germinated out of sown'] },
    relate: { xy: ['Two measurements to relate', 'a correlation: does one go up with the other?'], cal: ['Known amounts and the signal each gives', 'a calibration line, with the limits of detection'], dose: ['Doses and the response each gives', 'a dose–response curve, with the EC50'] },
    signal: { trace: ['A signal along an axis', 'peaks along a time or a wavelength'], spec: ['A mass spectrum', 'm/z and intensity'] } };
  const GD_INFO = new WeakMap();
  function gdI(c) {   // what a column holds: distinct values (missing left out), how often each repeats, its range
    let r = GD_INFO.get(c); if (r) return r;
    const m = new Map(); let nn = 0, lo = Infinity, hi = -Infinity, fin = 0, whole = true;
    for (const v of c.raw) { const s = String(v == null ? '' : v).trim(); if (!s || MISS.test(s)) continue; nn++; m.set(s, (m.get(s) || 0) + 1); }
    for (const v of (c.num || [])) if (isFinite(v)) { fin++; if (v < lo) lo = v; if (v > hi) hi = v; if (Math.abs(v - Math.round(v)) > 1e-9) whole = false; }
    let minRep = Infinity, maxRep = 0; for (const k of m.values()) { if (k < minRep) minRep = k; if (k > maxRep) maxRep = k; }
    r = { D: m.size, nn, keys: [...m.keys()], minRep: m.size ? minRep : 0, maxRep, lo, hi, fin, whole: fin > 0 && whole };
    GD_INFO.set(c, r); return r;
  }
  const gdNumeric = c => c.kind === 'number' || c.kind === 'bin';
  const GD_NOTV = /^(day|days|date|time|row|id|index|plate|well|n|no|number|subject|sample|animal|mouse|patient|participant)$/i;
  const GD_ID = /(^|[_ ])(id|subject|participant|patient|animal|mouse|rat|worm|fish|sample|donor|individual|plant|plate|well|replicate|rep|tube|dish)([_ ]|$)/i;
  const GD_TIME = /(^|[_ ])(time|times|day|days|week|weeks|visit|visits|month|months|hour|hours|h|min|minutes|session|sessions|date|t|timepoint|age)([_ (]|$)/i;
  function gdHint(c) {
    const I = gdI(c), sh = I.keys.slice(0, 3).map(k => k.length > 18 ? k.slice(0, 17) + '…' : k).join(', ') + (I.D > 3 ? ', …' : '');
    if (gdNumeric(c) && I.fin >= 3 && I.D > 12) return 'numbers from ' + fmt(I.lo) + ' to ' + fmt(I.hi);
    return I.D + (I.D === 1 ? ' value: ' : ' values: ') + sh;
  }
  const gdCol = (T, n) => T.cols.find(c => c.name === n && !c.computed);
  // the columns that could fill one role, the reading's own first; `a` holds the answers so far (a column used for one role is not offered for another)
  function gdDom(T, st, a, role) {
    const cols = T.cols.filter(c => !c.computed), used = new Set(['value', 'group', 'unit', 'time', 'event', 'x', 'y', 'outcome'].filter(k => k !== role && a[k]).map(k => a[k]));
    const free = cols.filter(c => !used.has(c.name)), rank = (L, f) => L.map((c, i) => [c, f(c) * 1000 + i]).sort((p, q) => p[1] - q[1]).map(p => p[0].name);
    const groupish = c => { const I = gdI(c); if (I.D < 2 || I.D > 12 || I.D >= I.nn) return false; if (c.kind === 'text') return true; return gdNumeric(c) && I.whole && I.minRep >= 2; };
    const measured = c => gdNumeric(c) && gdI(c).fin >= 3 && (c.kind === 'bin' || gdI(c).D >= 3);
    let L;
    const plain = c => !(GD_NOTV.test(c.name) || GD_ID.test(c.name) || GD_TIME.test(c.name));
    if (role === 'value' && a.kind === 'survival') L = rank(free.filter(c => c.kind === 'number' && gdI(c).D >= 3 && !(c.num || []).some(v => v < 0)), c => GD_TIME.test(c.name) ? 0 : GD_ID.test(c.name) ? 2 : 1);   // (the time until the event: a time is what is wanted here)
    else if (role === 'value') { const M = free.filter(measured); L = rank(M.some(plain) ? M.filter(plain) : M, () => 0); }   // (a day, an id or a time is offered as the value only when no other column of numbers is there)
    else if (role === 'y' || role === 'x') L = rank(free.filter(c => c.kind === 'number' && gdI(c).D >= 3), c => (GD_NOTV.test(c.name) || GD_ID.test(c.name) ? 2 : 0));
    else if (role === 'group') { const G0 = free.filter(groupish), G = G0.some(c => !GD_ID.test(c.name)) ? G0.filter(c => !GD_ID.test(c.name)) : G0, named = c => c.kind === 'text' || rdWords(c.name).some(w => RD_GROUP.has(w)) || /^(grp|group[_ ]?code|dose[_ ]?group)$/i.test(c.name);
      L = rank(G.some(named) ? G.filter(named) : G, c => (c.kind === 'text' ? 0 : 1) + (GD_TIME.test(c.name) ? 2 : 0) + (GD_ID.test(c.name) ? 2 : 0)); }   // (numbers as a group only when named so, or when nothing else can be)
    else if (role === 'outcome') L = rank(free.filter(c => { const I = gdI(c); return I.D >= 2 && I.D <= 12 && I.D < I.nn && (c.kind === 'text' || c.kind === 'bin'); }), c => (c.kind === 'bin' || XT_OUT.has(rdWords(c.name).slice(-1)[0] || '') ? 0 : 1));
    else if (role === 'unit') L = rank(free.filter(c => { const I = gdI(c); return (c.kind === 'text' || (gdNumeric(c) && I.whole && GD_ID.test(c.name))) && I.D >= 3 && I.maxRep >= 2 && I.D < I.nn; }), c => GD_ID.test(c.name) ? 0 : 1);
    else if (role === 'time') L = rank(free.filter(c => { const I = gdI(c); return (c.kind === 'date' || (gdNumeric(c) && I.fin >= 3 && (GD_TIME.test(c.name) || c.name === timeOf(st)))) && I.D >= 2 && I.D <= 40 && I.D < I.nn; }), c => GD_TIME.test(c.name) ? 0 : 1);
    else if (role === 'event') L = free.filter(c => gdNumeric(c) && gdI(c).fin >= 3 && c.num.every(v => !isFinite(v) || v === 0 || v === 1)).map(c => c.name);
    else L = [];
    // the reading's own choice first (when it is one of them)
    const mine = gdMine(T, st, role);
    if (mine && L.includes(mine)) L = [mine].concat(L.filter(x => x !== mine));
    return L.slice(0, 8);
  }
  function gdMine(T, st, role) {
    const R = (st && st.roles) || {}, xy = st && xyOf(T, st), cl = readCal(T);
    return ({ value: st.value, group: st.group, unit: st.subject, time: timeOf(st), event: R.event, outcome: st.value, x: (xy || cl || {}).x, y: (xy || cl || {}).y })[role] || '';
  }
  function gdKindOf(T, st) {   // the kind of reading in force
    if (!T || !T.n || !st) return '';
    if (st.shape === 'wide') return 'wide'; if (st.shape === 'paired') return 'paired';
    if (specOf(T, st)) return 'spec'; if (matOf(T, st)) return 'mat'; if (traceOf(T, st)) return 'trace'; if (calOf(T, st)) return 'cal'; if (doseOf(T, st)) return 'dose';
    if (survOn(st)) return 'survival';
    const xt = xtOf(T, st), vc = T.cols.find(c => c.name === st.value);
    if (xt && xt.trials && [xt.trials, xt.succ].includes(st.value)) return 'trials';
    if (xt && (!vc || !gdNumeric(vc))) return 'counts';
    const gc = T.cols.find(c => c.name === st.group); if ((!gc || gdI(gc).D >= gdI(gc).nn) && xyOf(T, st)) return 'xy';   // (a group column with a different value on each row is no group)
    return 'groups';
  }
  const gdFamOf = (k, st) => ({ wide: 'once', paired: 'repeat', survival: 'survival', counts: 'counts', trials: 'counts', xy: 'relate', cal: 'relate', dose: 'relate', trace: 'signal', spec: 'signal', mat: 'grid' })[k] || (st && st.subject ? 'repeat' : 'once');
  function gdCan(T, st, kind) {   // could this table be read so at all?
    const num = T.cols.filter(c => !c.computed && gdNumeric(c) && gdI(c).fin >= 2);
    if (kind === 'groups') return gdDom(T, st, {}, 'group').length > 0 && gdDom(T, st, {}, 'value').length > 0;
    if (kind === 'wide' || kind === 'paired') return num.length >= 2 && num.length <= 24 && !T.cols.some(c => !c.computed && c.kind === 'text' && gdI(c).D < gdI(c).nn);   // (a text column that repeats, a group or an id, makes it a long table)
    if (kind === 'survival') return gdDom(T, st, {}, 'event').length > 0 && T.cols.some(c => !c.computed && c.kind === 'number' && gdI(c).D >= 3);
    if (kind === 'counts') return gdDom(T, st, {}, 'group').length > 0 && (gdDom(T, st, {}, 'outcome').length > 1 || !!readCounts(T, Object.assign({}, st, { shape: '' })));
    if (kind === 'trials') return !!trialsOf(T);
    if (kind === 'xy') return gdDom(T, st, {}, 'y').length >= 2;
    if (kind === 'cal') return !!readCal(T);
    if (kind === 'dose') return !!readDose(T);
    if (kind === 'trace') return !!readTrace(T);
    if (kind === 'spec') return !!readSpec(T);
    if (kind === 'mat') return !!(readMat(T) || readMatNamed(T));
    return false;
  }
  const GD_ROLES = { groups: ['value', 'group', 'unit', 'time', 'join'], survival: ['value', 'event', 'group'], counts: ['group', 'outcome'], trials: ['group'], xy: ['y', 'x'] };
  const GD_Q = {
    value: (T, a) => a.kind === 'survival' ? 'Which column holds the time until the event (or until the last check)?' : 'Which column holds what you measured?',
    group: (T, a) => a.kind === 'counts' || a.kind === 'trials' ? 'Which column says the group?' : 'Which column says which group each ' + (a.fam === 'repeat' ? 'measurement' : 'row') + ' belongs to?',
    unit: (T, a) => a.fam === 'repeat' ? 'Which column names the animal, sample or person that was measured more than once?' : 'Was any animal, sample or person measured on more than one row?',
    time: () => 'Were the measurements taken over time, or in an order (day, week, visit)?',
    event: () => 'Which column says whether the event happened (1) or not, censored (0)?',
    outcome: () => 'Which column holds the outcome (alive / dead, yes / no)?',
    y: () => 'Which measurement do you want to explain (drawn up the y axis)?',
    x: () => 'And which measurement is it related to (along the x axis)?',
    join: () => 'Are these the same group, written in two ways?' };
  function gdOpts(T, st, a, role) {   // -> [{v, label, hint}] ('' = none)
    if (role === 'join') { const jm = joinMap(T, { group: a.group, joinCase: true }); if (!jm || !jm.sets.length) return []; const s = jm.sets.slice(0, 3).map(L => L.map(x => '“' + x + '”').join(' and ')).join('; ');
      return [{ v: 'yes', label: 'Yes: read them as one group', hint: s + ' (the file is unchanged)' }, { v: 'no', label: 'No: keep them apart', hint: s }]; }
    const L = gdDom(T, st, a, role), o = L.map(n => ({ v: n, label: n, hint: gdHint(gdCol(T, n)) }));
    if (role === 'unit') { const none = { v: '', label: 'No: every row is a different one', hint: 'each row counts once' };
      if (a.fam === 'repeat') return o; return (st.subject && L[0] === st.subject ? o.concat([none]) : [none].concat(o)); }
    if (role === 'time') { const none = { v: '', label: 'No, no time or order', hint: '' }; return timeOf(st) && L[0] === timeOf(st) ? o.concat([none]) : [none].concat(o); }
    if (role === 'group' && a.kind === 'survival') return o.concat([{ v: '', label: 'No groups: one survival curve', hint: '' }]);
    return o;
  }
  // the next question, or the reading the answers lead to. -> {q: {key, text, opts, mine}, n, left} | {done: answers, n, left}
  function guideNext(T, st, ans) {
    const a = Object.assign({}, ans || {}), mineK = gdKindOf(T, st), asked = [];
    const kinds = Object.keys(GD_KINDS).map(f => [f, GD_KINDS[f].filter(k => gdCan(T, st, k))]).filter(p => p[1].length);
    const left = () => { let n = 0; for (const [f, K] of kinds) { if (a.fam && f !== a.fam) continue; for (const k of K) { if (a.kind && k !== a.kind) continue; let p = 1; for (const r of (GD_ROLES[k] || [])) { if (r in a) continue; const L = gdOpts(T, st, Object.assign({ kind: k, fam: f }, a), r); p *= Math.max(1, L.length); } n += p; } } return n; };
    const ask = (key, text, opts, mine) => ({ q: { key, text, opts, mine: mine != null ? mine : (opts[0] || {}).v }, left: left() });
    if (!a.fam) {
      const fams = kinds.map(p => p[0]), mf = gdFamOf(mineK, st), order = fams.includes(mf) ? [mf].concat(fams.filter(f => f !== mf)) : fams;
      if (order.length === 1) a.fam = order[0];
      else return ask('fam', 'What is in this table?', order.map(f => { const d = GD_FAM.find(x => x[0] === f); return { v: f, label: d[1], hint: d[2] }; }), order[0]);
    }
    if (!a.kind) {
      const K = (kinds.find(p => p[0] === a.fam) || [0, []])[1], order = K.includes(mineK) ? [mineK].concat(K.filter(k => k !== mineK)) : K;
      if (!order.length) return { done: a, left: 0, none: true };
      if (order.length === 1) a.kind = order[0];
      else return ask('kind', 'How is the table laid out?', order.map(k => ({ v: k, label: GD_LAYOUT[a.fam][k][0], hint: GD_LAYOUT[a.fam][k][1] })), order[0]);
    }
    const st2 = gdKindOf(T, st) === a.kind ? st : firstState(T);   // (another kind than the reading's: the defaults come from a fresh reading)
    for (const r of (GD_ROLES[a.kind] || [])) {
      if (r in a) continue;
      const o = gdOpts(T, st2, a, r);
      if (o.length === 0) { if (r === 'join') { continue; } a[r] = ''; continue; }
      if (o.length === 1) { a[r] = o[0].v; continue; }
      return Object.assign(ask(r, GD_Q[r](T, a), o), { a });
    }
    return { done: a, left: 1 };
  }
  // the analysis state the answers give: the reading's keys are replaced; rules, computed columns, exclusions by hand and the rest are kept
  function guideState(T, st, a) {
    const s = clone(st || {}), fresh = firstState(T);
    for (const k of ['shape', 'wcols', 'pid', 'xt', 'xy', 'cal', 'dr', 'trace', 'spec', 'mat']) delete s[k];
    s.test = Object.assign({ compare: 'all', correct: 'holm' }, s.test || {}, { test: '' });
    const long = () => { const r = {}; applyReading(r, T, 'user'); Object.assign(s, { group: r.group || fresh.group || '', value: r.value || fresh.value || '', subject: r.subject || '', roles: r.roles }); };
    const set = (k, v) => { if (v === undefined) return; if (k === 'unit') s.subject = v; else if (k === 'time') s.roles.time = v; else s[k] = v; };
    const tidy = () => { const R = s.roles; if (!R) return; const used = [s.group, s.value, s.subject, R.time, R.event].filter(Boolean); for (const k of ['covariates', 'rowno', 'calendar', 'batches']) if (Array.isArray(R[k])) R[k] = R[k].filter(n => !used.includes(n));
      s.roles = Object.assign({}, R, { unit: s.subject || '', group: s.group, value: s.value, by: 'user', asked: [] }); };
    const off = () => { if (readTrace(T)) s.trace = { off: true }; if (readSpec(T)) s.spec = { off: true }; if (readMat(T)) s.mat = { off: true }; };
    if (a.kind === 'wide') return Object.assign(s, wideState(T), { roles: undefined });
    if (a.kind === 'paired') { const pp = prePostOf(T); Object.assign(s, pairedState(T, pp ? [pp.pre, pp.post] : null)); const r = {}; applyReading(r, anaTable(T, s).T, 'user'); s.roles = Object.assign({}, r.roles || {}, { unit: 'subject', group: 'condition', value: 'value', time: '', by: 'user', asked: [] }); return Object.assign(s, { group: 'condition', value: 'value', subject: 'subject' }); }
    if (a.kind === 'trace' || a.kind === 'spec' || a.kind === 'mat') { Object.assign(s, { group: fresh.group, value: fresh.value, subject: fresh.subject, roles: fresh.roles });
      if (a.kind === 'mat' && !readMat(T)) s.mat = { on: true }; if (a.kind === 'trace' && readSpec(T)) s.spec = { off: true }; return s; }
    long();
    if (a.kind === 'groups' || a.kind === 'survival') { off(); for (const k of ['value', 'group', 'unit', 'time']) set(k, a[k]); if (a.kind === 'groups' && a.fam === 'once' && a.unit === undefined) s.subject = '';
      s.roles = Object.assign({}, s.roles, a.kind === 'survival' ? { event: a.event || '', ttime: s.value, censFlip: !!a.event && RD_CENS.has(rdWords(a.event).slice(-1)[0] || '') } : { event: '', ttime: '', censFlip: false });
      if (a.kind === 'survival') s.roles.time = '';
      if (a.join) s.joinCase = a.join === 'yes';
      tidy(); return s; }
    if (a.kind === 'counts') { off(); set('group', a.group); const rc = readCounts(T, Object.assign({}, s, { shape: '' })) || {};
      s.xt = { row: a.group, col: a.outcome, count: rc.col === a.outcome ? rc.count || '' : '', wcols: [] }; if (a.outcome) s.value = a.outcome; tidy(); return s; }
    if (a.kind === 'trials') { off(); const tr = trialsOf(T); set('group', a.group); s.xt = { row: a.group, col: '', count: '', wcols: [], trials: tr.trials, succ: tr.succ }; s.value = tr.succ; tidy(); return s; }
    if (a.kind === 'xy') { off(); s.xy = { x: a.x, y: a.y }; s.value = a.y; tidy(); return s; }
    if (a.kind === 'cal') { off(); const c = readCal(T); s.cal = { on: true }; s.xy = { x: c.x, y: c.y }; s.value = c.y; tidy(); return s; }
    if (a.kind === 'dose') { off(); const c = readDose(T); s.dr = { on: true }; s.xy = { x: c.x, y: c.y }; s.value = c.y; tidy(); return s; }
    return s;
  }
  // (item 87, round 2) the guided path on the page: W.guide = {ans, hist} while it is open (never saved: leaving the data set drops it)
  function guideOpen() { W.guide = { ans: {}, hist: [] }; draw(); gdFocus(); }
  const gdFocus = () => setTimeout(() => { const b = root && root.querySelector('[data-pan="guide"] [data-guide-opt], [data-pan="guide"] [data-do="guide-take"]'); if (b) b.focus(); }, 0);
  const GD_WORDS = { groups: 'groups compared', wide: 'one column per group', paired: 'paired: one row per subject, one column per condition', survival: 'survival', counts: 'counts of outcomes', trials: 'successes out of trials',
    xy: 'two measurements related', cal: 'a calibration line', dose: 'a dose–response curve', trace: 'a signal along an axis', spec: 'a mass spectrum', mat: 'a heat map of a grid' };
  function gdSummary(a) {   // the reading the answers leave, in one line: kind; then each role as "role: column"
    const r = [];
    if ((a.kind === 'groups' || a.kind === 'survival' || a.kind === 'counts' || a.kind === 'trials') && a.group) r.push('group column: ' + a.group);
    if (a.value && (a.kind === 'groups' || a.kind === 'survival')) r.push((a.kind === 'survival' ? 'time to the event: ' : 'values: ') + a.value);
    if (a.event) r.push('event: ' + a.event); if (a.outcome) r.push('outcome: ' + a.outcome); if (a.y) r.push(a.y + ' against ' + a.x);
    if (a.kind === 'groups') { r.push('unit: ' + (a.unit || 'none, each row counts once')); if (a.time) r.push('time: ' + a.time); }
    if (a.join) r.push(a.join === 'yes' ? 'names that differ only in letter case joined' : 'names that differ only in letter case kept apart');
    return (GD_WORDS[a.kind] || a.kind) + (r.length ? '; ' + r.join('; ') : '');
  }
  function guideBlock() {
    const T = W.set.T, st = W.A.state, G = W.guide;
    let r; try { r = guideNext(T, st, G.ans); } catch (e) { r = { err: String(e && e.message || e) }; }
    const nav = el('div', { class: 'dw-row' }, [
      G.hist.length ? btn('← Back', () => { const k = G.hist.pop(); delete G.ans[k]; draw(); gdFocus(); }, { 'data-do': 'guide-back' }) : null,
      btn('Close the questions', () => { W.guide = null; draw(); }, { 'data-do': 'guide-close', title: 'Nothing changes: the reading stays as it is' })]);
    const kids = [];
    if (r.err || (r.done && r.none)) { kids.push(el('p', { class: 'dw-flag', text: r.err ? 'The questions stopped: ' + r.err : 'No reading of this kind fits this table. Go back and choose another answer.' }), nav); return panel('Questions about the table', kids, 'dw-guide', 'guide'); }
    if (r.q) {
      const n = G.hist.length + 1;
      kids.push(el('p', { class: 'muted dw-guide-n', text: 'Question ' + n + (r.left > 1 ? ' · ' + nf(r.left) + ' readings of this table are still possible; each answer rules some out' : '') }));
      kids.push(el('p', { class: 'dw-guide-q', 'data-guide-q': r.q.key, text: r.q.text }));
      kids.push(el('div', { class: 'dw-guide-opts', role: 'group', 'aria-label': r.q.text }, r.q.opts.map(o => el('button', { type: 'button', class: 'dw-guide-opt', 'data-guide-opt': o.v, 'data-mine': o.v === r.q.mine ? '1' : null,
        onclick: () => { G.ans[r.q.key] = o.v; G.hist.push(r.q.key); draw(); gdFocus(); } }, [el('b', { text: o.label }), o.v === r.q.mine ? el('span', { class: 'dw-chip', text: 'SiliCoDraw’s reading' }) : null, o.hint ? el('span', { class: 'muted', text: o.hint }) : null]))));
      kids.push(nav);
      return panel('Questions about the table', kids, 'dw-guide', 'guide');
    }
    // one reading left: what it gives, before anything changes
    const a = r.done; let s1 = null, C1 = null, t = '', test = '', plot = '';
    try { s1 = guideState(T, st, a); C1 = compute(T, s1); } catch (e) { s1 = null; }
    if (s1) { try { if (s1.shape !== 'wide' && C1.S) t = readingText(s1, C1); } catch (e) { t = ''; }
      try { const o = testOffer(s1, C1); test = o.main && o.main[0] ? testName(o.main[0]) : ''; } catch (e) { test = ''; }
      try { const p = plotSuggest(s1, C1); plot = p.best && p.best[0] ? p.best[0].name : ''; } catch (e) { plot = ''; } }
    const core = x => { const c = rolesCore(x); delete c.by; delete c.covariates; return canon(c); }, same = s1 && core(s1) === core(st) && (s1.shape || '') === (st.shape || '') && gdKindOf(T, s1) === gdKindOf(T, st) && (s1.joinCase === true) === (st.joinCase === true);
    kids.push(el('p', { class: 'dw-guide-q', text: G.hist.length ? 'Your answers leave one reading:' : 'Only one reading fits this table:' }));
    kids.push(el('p', { class: 'dw-read-o', 'data-guide-done': a.kind, text: gdSummary(a).replace(/^./, c => c.toUpperCase()) + '.' }));
    if (t) kids.push(el('p', { class: 'dw-read-s', text: t }));
    if (test || plot) kids.push(el('p', { text: (test ? 'The test it offers first: ' + test + '. ' : '') + (plot ? 'The plot it suggests: ' + plot + '.' : '') }));
    if (same) kids.push(el('p', { class: 'muted', 'data-guide-same': '1', text: 'This is the reading already in force.' }));
    kids.push(el('div', { class: 'dw-row' }, [
      el('button', { type: 'button', class: 'primary dw-guide-take', 'data-do': 'guide-take', onclick: () => guideTake(a), disabled: !s1 }, [same ? 'Keep this reading' : 'Use this reading']),
      G.hist.length ? btn('← Back', () => { const k = G.hist.pop(); delete G.ans[k]; draw(); gdFocus(); }, { 'data-do': 'guide-back' }) : null,
      btn('Close the questions', () => { W.guide = null; draw(); }, { 'data-do': 'guide-close' })]));
    kids.push(el('p', { class: 'muted', text: 'Nothing changes until you use it; Undo puts the earlier reading back. Every setting stays open to change below.' }));
    return panel('Questions about the table', kids, 'dw-guide', 'guide');
  }
  async function guideTake(a) {
    const A = W.A, T = W.set.T, st0 = A.state, s1 = guideState(T, st0, a), shp = s => s.shape === 'wide' || s.shape === 'paired' ? s.shape : 'long';
    const nh = (st0.hand || []).length, moved = nh > 0 && shp(s1) !== shp(st0);
    if (moved && !(await ED().ui.askYes('Change how the table is read?', nh + ' row' + (nh === 1 ? ' was' : 's were') + ' excluded by hand in the current layout. Rows are numbered differently in the other one, so ' + (nh === 1 ? 'this exclusion is' : 'these exclusions are') + ' removed, and the log says so.', 'Change it'))) { draw(); return; }
    if (moved) { const n = resultsShown(A); await addEntry(A, 'removed', 'hand exclusions of rows ' + st0.hand.map(h => h.row).join(', ') + ' removed by a change of layout; ' + n + ' test result' + (n === 1 ? ' had' : 's had') + ' been shown', { rows: st0.hand.map(h => h.row), shownBefore: n }); s1.hand = []; }
    const n = resultsShown(A);
    act('setup', 'reading from the questions: ' + gdSummary(a), s => { for (const k of Object.keys(s)) delete s[k]; Object.assign(s, clone(s1)); }, { logged: moved });
    if (n > 0 && s1.shape !== 'wide') await logRoles(A, 'set by the questions');
    W.guide = null; await saveA(); draw(); say('Reading set: ' + gdSummary(a) + '. Undo puts the earlier one back.');
    syncPlots('reading from the questions');
  }
  // ---- (item 87, round 3) the calm view, the default: what a first look needs, in order: the data, what SiliCoDraw read in it (one sentence,
  // and the questions when it is unsure), the plot, the result in plain words, and putting the plot in a figure. Everything else (exclusions,
  // computed columns, other tests, the log, versions) is one click away under "All options". Which view shows is remembered in this browser.
  const VIEW_KEY = 'fig.tab.workspace.view';
  const viewAll = () => { try { return localStorage.getItem(VIEW_KEY) === 'all'; } catch (e) { return false; } };
  function setView(all, jump) {
    try { localStorage.setItem(VIEW_KEY, all ? 'all' : 'calm'); } catch (e) { /* a convenience: the calm view shows */ }
    draw(); say(all ? 'All options shown' : 'The guided view');
    if (jump) setTimeout(() => { const s = root && root.querySelector('[data-pan="' + jump + '"]'); if (s) s.scrollIntoView({ block: 'start' }); }, 0);
  }
  function gdUnsure(T, st) {   // the reading asks something itself, or a table could be a heat map that is not drawn as one
    if (!T || !T.n || st.shape === 'wide') return false;
    return ((st.roles || {}).asked || []).some(q => (q.role === 'unit' ? st.subject : q.role === 'group' ? st.group : timeOf(st)) === q.col) || (!!readMatNamed(T) && !matOf(T, st));
  }
  function calmView(T, st, C) {
    const col = el('div', { class: 'dw-calm' });
    // 1. the data: the first rows, and the way to all of it
    { const n = Math.min(6, T.n), head = T.head.slice(0, 8);
      col.appendChild(panel('Your data', [
        el('p', { class: 'muted', text: nf(W.set.T.n) + ' rows × ' + nf(W.set.T.cols.length) + ' columns' + (T.head.length > 8 ? ' (the first 8 shown)' : '') + '. The file itself is never changed here.' }),
        el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d dw-calm-t', 'data-calm': 'table' }, [el('thead', null, [el('tr', null, head.map(h => el('th', { text: h })))]),
          el('tbody', null, Array.from({ length: n }, (_, i) => el('tr', null, head.map(h => { const c = T.cols[T.head.indexOf(h)]; return el('td', { text: String(c.raw[i] == null ? '' : c.raw[i]) }); }))))])]),
        el('div', { class: 'dw-row' }, [btn('See the whole table', () => setView(true, 'table'), { 'data-do': 'calm-table' })])], '', 'calm-data'));
    }
    // (item 87, round 7) the table starts lower in the file (title or comment lines above its header): nothing below would be read right, so the
    // calm view says so in one sentence and offers the tidy copy; no plot, no test, no questions on a misread table (All options keeps everything)
    { const TB = tidyR(); if (TB && TB.head.join('\u0001') !== W.set.T.head.map(h => String(h).trim()).join('\u0001')) {
      col.appendChild(panel('What SiliCoDraw read', [el('p', { class: 'dw-read-s', 'data-calm': 'reading', 'data-tidy': 'first', text: 'The table in this file does not start on its first line, so it is not read here yet: a tidy copy holds the table alone, and SiliCoDraw reads that.' }), tidyBox()], '', 'calm-read'));
      col.appendChild(el('div', { class: 'dw-row dw-calm-more' }, [btn('All options…', () => setView(true), { 'data-do': 'view-all', title: 'The whole table, exclusions, computed columns, every test and its settings, the log and the versions' }),
        el('span', { class: 'muted', text: 'The file as it stands, every setting, the log and the versions.' })]));
      return col; } }
    // 2. what SiliCoDraw read: one sentence; the questions open by themselves the first time when it is unsure
    if (W.guideAuto === undefined) { W.guideAuto = true; if (gdUnsure(W.set.T, st)) W.guide = { ans: {}, hist: [], auto: true }; }
    { const kind = gdKindOf(W.set.T, st), kids = [];
      let t = ''; try { if (st.shape !== 'wide' && C.S && C.order.length) t = readingText(st, C); } catch (e) { t = ''; }
      if (!t) t = (GD_WORDS[kind] || 'a table').replace(/^./, c => c.toUpperCase()) + (st.shape === 'wide' ? ': ' + (st.wcols || []).join(', ') : '') + '.';
      kids.push(el('p', { class: 'dw-read-s', 'data-calm': 'reading', text: t }));
      { const tb = tidyBox(); if (tb) kids.push(tb); }   // (item 87, round 6)
      const Q = st.shape === 'wide' ? null : qcOf(st), nq = Q ? Q.items.length : 0;
      if (nq) kids.push(el('div', { class: 'dw-row' }, [el('span', { class: 'dw-flag', 'data-calm': 'quality', text: nf(nq) + (nq === 1 ? ' thing' : ' things') + ' in the table to look at: empty cells or values that look like a slip.' }), btn('Show them', () => setView(true, 'quality'), { 'data-do': 'calm-quality' })]));
      { const ru = repeatedUnit(C.T, st); if (ru) { kids.push(el('p', { class: 'dw-flag', 'data-warn': 'repeated', text: repeatedText(ru) })); logRepeated(W, ru); } }
      if (!W.guide) kids.push(el('div', { class: 'dw-row' }, [el('span', { class: 'muted', text: 'Not what the table holds?' }), btn('Answer a few questions…', guideOpen, { 'data-do': 'guide' })]));
      const p = panel('What SiliCoDraw read', kids, '', 'calm-read');
      if (W.guide) { if (W.guide.auto && !W.guide.hist.length) p.appendChild(el('p', { class: 'muted', 'data-guide-auto': '1', text: 'SiliCoDraw is not sure how to read this table: a few questions settle it. Close them to keep the reading above.' })); p.appendChild(guideBlock()); }
      col.appendChild(p);
    }
    // 3. the plot (the Plot panel itself: its kinds, its preview, Put in the figure)
    { const pp = plotPanel(st, C); col.appendChild(pp); }
    // 4. the result in plain words (groups compared), or the panel of what the table is (counts, two measurements, a trace…)
    if (W.rel.xt) col.appendChild(countsPanel(T, st, C, W.rel.xt));
    else if (W.rel.tr) col.appendChild(tracePanel(T, st, C, W.rel.tr));
    else if (W.rel.sp) col.appendChild(specPanel(T, st, C, W.rel.sp));
    else if (W.rel.mt) col.appendChild(matPanel(T, st, C, W.rel.mt));
    else if (W.rel.dr) col.appendChild(dosePanel(T, st, C, W.rel.dr));   // (item 87, round 4)
    else if (W.rel.cal) col.appendChild(calPanel(T, st, C, W.rel.cal));
    else if (W.rel.xy && (!C.order.length || gdKindOf(W.set.T, st) === 'xy')) col.appendChild(xyPanel(T, st, C, W.rel.xy));
    else col.appendChild(calmResult(st, C));
    col.appendChild(el('div', { class: 'dw-row dw-calm-more' }, [btn('All options…', () => setView(true), { 'data-do': 'view-all', title: 'The whole table, exclusions, computed columns, every test and its settings, the log and the versions' }),
      el('span', { class: 'muted', text: 'The whole table, exclusions, computed columns, other tests, the log and the versions.' })]));
    return col;
  }
  function calmResult(st, C) {
    const O = (() => { try { return testOffer(st, C); } catch (e) { return { main: [], other: [] }; } })(), k = C.order.length, kids = [api.ui.statsNote()];
    if ((k < 2 && O.kind !== 'one') || !O.main.length) { kids.push(el('p', { class: 'muted', 'data-calm': 'no-test', text: O.missing || (k < 2 ? 'A test needs at least two groups with values.' : 'No test fits this reading.') + ' All options shows every setting.' })); return panel('Result', kids, '', 'calm-result'); }
    const t = st.test && O.main.includes(st.test.test) && !st.test.rows ? st.test.test : O.main[0];
    if (resultShownNow(st) && st.test.test === t && C.results && C.results.all) {
      kids.push(el('p', { class: 'dw-calm-p', 'data-calm': 'plain', text: plainResult(st, C) }));
      kids.push(el('p', { class: 'muted', 'data-calm': 'differ', text: '“Differ” means p below 0.05. It says nothing on how large or important the difference is: the numbers below give the effect sizes.' }));
      const d = el('details', { class: 'dw-other', 'data-other': 'result' }, [el('summary', { text: 'The numbers: every comparison, the effect sizes, with and without the exclusions' }), resultsBlock(st, C, C.results)]);
      kids.push(d);
      { const eb = everyBlock(st, C); if (eb) kids.push(eb); }   // (item 87, round 5) several outcomes
      if (O.main.filter(x => x !== t && isOne(x) === isOne(t)).length) kids.push(el('p', { class: 'muted', text: 'Another test (' + O.main.filter(x => x !== t && isOne(x) === isOne(t)).map(testName).join(', ') + ') and its settings: All options.' }));
      return panel('Result', kids, '', 'calm-result');
    }
    if (C.needSummary) kids.push(summaryBlock(st, C));
    kids.push(el('p', { 'data-calm': 'test', text: 'The test that fits: ' + testWhy(st, C, { test: t, compare: (st.test || {}).compare || 'all', correct: (st.test || {}).correct || 'holm' }) }));
    const one = isOne(t), muOk = !one || isFinite((st.test || {}).mu === '' || (st.test || {}).mu == null ? NaN : +st.test.mu);
    if (one) kids.push(muBox(st, C, setMu));
    kids.push(el('div', { class: 'dw-row' }, [btn('Show the result', () => calmRun(t), { class: 'primary', 'data-do': 'calm-run', disabled: !!(C.needSummary && !sumOf(st)) || !muOk })]));
    kids.push(el('p', { class: 'muted', text: 'A result is written into the analysis log the first time it is shown, as in All options.' }));
    return panel('Result', kids, '', 'calm-result');
  }
  async function calmRun(t) {
    const st = W.A.state;
    const L = isLm(t) ? (testOffer(st, compute(W.set.T, st)).lm || {}) : null, pick = L ? (t === 'anova2' ? L.factors : L.covs) || [] : [];   // (item 87, round 7)
    if (!st.test || st.test.test !== t || st.test.rows || (L && !pick.includes(st.test.by))) { act('setup', 'test: ' + t + (L && pick[0] ? ' (' + (t === 'anova2' ? 'second factor ' : 'covariate ') + pick[0] + ')' : ''), s => { s.test = Object.assign({ compare: 'all', correct: 'holm' }, s.test || {}, { test: t }); delete s.test.rows; if (L && !pick.includes(s.test.by)) s.test.by = pick[0] || ''; }); await saveA(); }
    await showResults();
  }
  // the result in one or two plain sentences: what differs, the test and p (p below 0.05 read as a difference, said so), the means
  function plainResult(st, C) {
    const R = C.results && C.results.all; if (!R) return '';
    const k = C.order, name = testName(st.test.test), P = r => isFinite(r.padj) ? r.padj : r.p, sig = p => isFinite(p) && p < 0.05, rows = R.rows || [], S = C.S || {};
    const means = S.kind === 'survival' ? '' : (k.length === 1 ? ' Mean' + (C.sumAll ? ' of the ' + unitsWord(st.subject) + '’ means' : '') + ': ' + fmt(C.describeAll[0].mean) + ' (n = ' + nf(C.describeAll[0].n) + ').' : ' Means' + (C.sumAll ? ' per ' + unitOne(st.subject) : '') + ': ' + k.map((g, i) => g + ' ' + fmt(C.describeAll[i].mean)).join(', ') + '.');
    const pairs = rows.filter(r => sig(P(r))).map(r => r.group != null ? r.group : k[r.a] + ' and ' + k[r.b]);
    let t;
    if (isLm(st.test.test)) {   // (item 87, round 7)
      const M = R.lm, by = st.test.by; if (!M || M.why) return R.warn.join(' ');
      if (st.test.test === 'anova2') { const [A, B, I] = rows, w = (r, x) => (sig(r.p) ? x + ' matters' : 'no clear effect of ' + x) + ' (' + fmtP(r.p) + ')';
        return 'Two-way ANOVA: ' + w(A, st.group) + '; ' + w(B, by) + '; ' + (sig(I.p) ? 'the effect of ' + st.group + ' depends on ' + by + ' (interaction, ' + fmtP(I.p) + ')' : 'no clear interaction (' + fmtP(I.p) + ')') + '.' + (sig(I.p) ? ' Read the means per combination rather than each factor alone.' : ''); }
      return (sig(rows[0].p) ? 'Adjusted for ' + by + ', the groups differ' : 'Adjusted for ' + by + ', no clear difference between the groups') + ' (ANCOVA, ' + fmtP(rows[0].p) + '). Adjusted means: ' + M.adj.map(a => a.level + ' ' + fmt(a.adj)).join(', ') + '.' + (M.slopes && M.slopes.p < 0.05 ? ' But the slopes differ between the groups, so the adjusted means should not be read alone.' : ''); }
    if (isOne(st.test.test)) { const mu = fmt(+st.test.mu), nm = name.replace(/^One-sample/, 'one-sample');   // (item 87, round 4)
      if (k.length === 1 && rows[0]) t = (sig(P(rows[0])) ? 'The mean differs from ' + mu : 'No clear difference between the mean and ' + mu) + ' (' + nm + ', ' + fmtP(P(rows[0])) + ').';
      else t = pairs.length ? 'The groups whose values differ from ' + mu + ' (' + nm + '): ' + rows.filter(r => sig(P(r))).map(r => k[r.a]).join('; ') + '.' : 'No group differs clearly from ' + mu + ' (' + nm + ').'; }
    else if (k.length === 2 && rows[0]) t = (sig(P(rows[0])) ? 'The two groups differ' : 'No clear difference between the two groups') + ' (' + name + ', ' + fmtP(P(rows[0])) + ').';
    else if (R.overall) t = (sig(R.overall.p) ? 'The ' + k.length + ' groups are not all alike' : 'No clear difference among the ' + k.length + ' groups') + ' (' + name + ', ' + fmtP(R.overall.p) + ')' +
      (sig(R.overall.p) ? (pairs.length ? '; the pairs that differ: ' + pairs.join('; ') : '; no single pair differs after the correction') : '') + '.';
    else t = pairs.length ? 'The pairs that differ (' + name + '): ' + pairs.join('; ') + '.' : 'No pair differs clearly (' + name + ').';
    return t + means;
  }
  function newA(set) {
    return { format: 1, id: api.randomSeed(), name: set.name, made: BUILD,
      versions: [verOf(set, 1, 'import')],
      state: null, committed: null, log: [], head: null, shown: {}, used: [], testCopies: [], rev: 0, undo: [], redo: [] };
  }
  function verOf(set, v, made) {
    return { v, file: 'data/' + set.name, made, original: null, stored: { sha256: set.stored, bytes: set.bytes, of: set.how === 'text' ? 'the text as read (UTF-8)' : 'the stored bytes' }, values: { sha256: set.values }, rows: set.T.n, cols: set.T.cols.length };
  }
  const resultsShown = A => A.log.filter(e => e.kind === 'test' || e.kind === 'counts' || e.kind === 'corr' || e.kind === 'calib' || e.kind === 'dose').length;   // (item 78: a calibration's LOD and LOQ too)   // (2026-12-01: counts and two measurements are results too)
  // Entries are added one at a time (a promise chain): two calls that overlap (each awaits the hash) never share a prev. A notice that was only
  // shown (the repeated rows) is written just before the next entry the user's own action makes, so viewing a data set never writes its file.
  const SHOWN_ONLY = new Set(['import', 'changed-outside', 'plan', 'notice-repeated']);   // entries made by opening or reading, not by the user
  let entryQ = Promise.resolve();
  function addEntry(A, kind, body, extra) {
    const a = api, w = W;
    const one = async (k, b, x) => {
      const e = Object.assign({ n: A.log.length + 1, at: utcMin(), v: BUILD, stats: 'STATS (item 17)', via: 'ui', kind: k, body: b, inputs: { values: A.versions[A.versions.length - 1].values.sha256 } }, x || {}, { prev: A.head });
      e.hash = await a.sha256(canon(e));
      A.log.push(e); A.head = e.hash;
      return e;
    };
    const run = entryQ.then(async () => {
      if (w && w.A === A && w.repPend && !SHOWN_ONLY.has(kind)) {
        for (const r of w.repPend.splice(0)) if (!A.log.some(e => e.kind === 'notice-repeated' && e.col === r.col)) await one('notice-repeated', repeatedText(r), { col: r.col, units: r.units, rows: r.rows });
      }
      return one(kind, body, extra);
    });
    entryQ = run.catch(() => {});
    return run;
  }
  async function chainCheck(A) {   // -> 0 when intact, else the number of the first entry that does not match
    let prev = null;
    for (const e of A.log) { const c = Object.assign({}, e); delete c.hash; if (c.prev !== prev || (await api.sha256(canon(c))) !== e.hash) return e.n; prev = e.hash; }
    return A.head === prev ? 0 : (A.log.length ? A.log[A.log.length - 1].n : 1);
  }
  // Saving: the whole file is written. Before each write the file on disk is read back: when another window (or tab) wrote it since this page
  // read or wrote it (its "rev" is not the one this page knows), nothing is overwritten; that version is shown and the steps not kept are named.
  let saving = Promise.resolve();
  function saveA() {
    const w = W;
    if (!w || w.noSave) return saving;
    w.A.undo = w.undo.slice(-30); w.A.redo = w.redo.slice(-30);   // undo survives a reload (the steps themselves are in the state and the log)
    const p = w.ap, snap = clone(w.A), gen = w.gen, store = api.store;   // (kept: unmount lets go of api before the write runs)
    saving = saving.then(async () => {
      if (w.gen !== gen) return;   // made before a conflict was taken in: dropped (named in the conflict's message)
      let t = null, disk = null;
      try { t = await store.read(p, { as: 'text' }); } catch (e) { t = null; }
      if (t) try { disk = JSON.parse(t); } catch (e) { disk = 0; }
      if (disk === 0 || (disk && (typeof disk !== 'object' || (disk.name && disk.name !== w.name)))) {   // damaged on disk meanwhile, or not this set's: left alone
        w.noSave = true; w.damaged = { path: p, why: disk === 0 ? 'it became unreadable while open (cut short, or changed outside SiliCoDraw)' : 'it holds another data set’s log' };
        if (W === w && view && view.kind === 'set') draw();
        return;
      }
      if (disk && Array.isArray(disk.log) && (disk.id !== w.A.id || (disk.rev | 0) !== (w.rev | 0))) return takeTheirs(w, disk);
      snap.rev = (w.rev | 0) + 1;
      await store.write(p, snap, { by: KEY });
      w.rev = snap.rev; w.savedN = snap.log.length;
    }).catch(e => { console.warn('workspace: not kept', e); say('The analysis could not be kept: ' + e.message); });
    return saving;
  }
  async function takeTheirs(w, disk, quiet) {   // another window's version of the analysis file, taken in as it is
    const lost = w.A.log.slice(w.savedN || 0).filter(e => !disk.log.some(d => d.hash === e.hash)).map(e => e.kind + ': ' + e.body);
    w.gen++; w.A = disk; w.rev = disk.rev | 0; w.savedN = disk.log.length;
    w.undo = Array.isArray(disk.undo) ? disk.undo : []; w.redo = Array.isArray(disk.redo) ? disk.redo : []; w.stale = true; w.form = null;
    if (disk.state) ensurePlots(w);
    w.broken = await chainCheck(disk);
    if (!quiet || lost.length) w.conflict = 'This analysis was changed in another window or tab of SiliCoDraw at the same time. It is shown as that window saved it.' + (lost.length ? ' Not kept from this window (do them again if you want them): ' + lost.join(' · ') : '');
    if (W === w && view && view.kind === 'set') draw();
  }
  // the setup: what a result reads besides the rule and the hand exclusions (the layout, the computed columns, the group, value and subject columns)
  const setupOf = st => {
    const o = { group: st.group, value: st.value, subject: st.subject || '' };
    if (st.subject && timeOf(st)) o.time = timeOf(st);   // (item 43: only when they matter to a test, so the results of analyses without them keep their keys)
    if (sumOf(st)) o.summary = sumOf(st);
    if (st.shape === 'wide') { o.shape = 'wide'; o.wcols = Array.isArray(st.wcols) ? st.wcols.slice() : []; }
    if (Array.isArray(st.cols) && st.cols.length) o.cols = st.cols.map(c => ({ name: c.name, formula: c.formula }));
    return o;
  };
  const coreOf = s => { const o = setupOf(s); delete o.cols; return o; };
  const sameSetup = (a, b) => !!a && !!b && canon(setupOf(a)) === canon(setupOf(b));
  async function commitSetup(W) {   // pending tail (4.5): the setup is written into the chain only when a result that reads it is first shown (or at a use or an export)
    const A = W.A, st = A.state, was = A.committed || { group: '', value: '', subject: '' };
    if (sameSetup(was, st)) { if (rolesMatter(st) && A.rolesLogged !== canon(rolesCore(st))) await logRoles(A, st.roles.by === 'user' ? 'as you set it' : st.roles.by === 'plan' ? 'from the linked plan' : 'read from the table'); return; }
    const n = resultsShown(A), oldC = (setupOf(was).cols || []), newC = (setupOf(st).cols || []), key = c => c.name + '\u0001' + c.formula;
    for (const c of oldC) if (!newC.some(x => key(x) === key(c))) await addEntry(A, 'removed', 'computed column ' + c.name + ' = ' + c.formula + ' removed; ' + n + ' test result' + (n === 1 ? ' had' : 's had') + ' been shown', { column: c, shownBefore: n });
    for (const c of newC) if (!oldC.some(x => key(x) === key(c))) await addEntry(A, 'column', 'computed column ' + c.name + ' = ' + c.formula, { column: c });
    if (canon(coreOf(was)) !== canon(coreOf(st))) await addEntry(A, 'groups', (st.shape === 'wide' ? 'one column per group (' + (st.wcols || []).join(', ') + '), values from “' + st.value + '”' : 'groups from “' + st.group + '”, values from “' + st.value + '”' + (st.subject ? ', subject “' + st.subject + '”' : '')), { setup: setupOf(st) });
    if (rolesMatter(st) && A.rolesLogged !== canon(rolesCore(st))) await logRoles(A, st.roles.by === 'user' ? 'as you set it' : st.roles.by === 'plan' ? 'from the linked plan' : 'read from the table');   // (item 43: the roles step, logged with the first result that reads it)
    A.committed = setupOf(st);
    for (const u of W.undo) if (u.kind === 'setup') u.logged = true;
  }
  function resultKey(A, st) { return api.sha256Sync(canon({ setup: setupOf(st), rule: st.rule || null, hand: (st.hand || []).map(h => h.row).sort((a, b) => a - b), test: st.test, values: A.versions[A.versions.length - 1].values.sha256 })); }
  function summarize(R, order) {   // a shown result as plain data for the log
    if (!R) return null;
    const gn = i => order[i] == null ? '' : order[i];
    const fin = v => isFinite(v) ? v : null, es = e => e && isFinite(e.v) ? { name: e.name, v: e.v } : undefined;   // (2026-11-30: the sizes of the differences and the checks go into the log with the p values)
    const out = { name: R.name, overall: R.overall ? Object.assign({ stat: R.overall.stat, statName: R.overall.statName, df: R.overall.df, p: R.overall.p }, R.overall.es && isFinite(R.overall.es.v) ? { es: es(R.overall.es) } : {}) : null,
      rows: R.rows.map(r => Object.assign({ cmp: r.group != null ? r.group : gn(r.a) + ' vs ' + gn(r.b), n: r.n || null, stat: isFinite(r.stat) ? r.stat : null, p: isFinite(r.p) ? r.p : null, padj: isFinite(r.padj) ? r.padj : null, why: r.why || '' },
        isFinite(r.diff) ? { diff: r.diff, ci: r.ci ? r.ci.map(fin) : null } : {}, r.es && isFinite(r.es.v) ? { es: es(r.es) } : {})),
      warn: R.warn.slice(), methods: R.methods };
    if (R.checks) out.checks = { normal: R.checks.normal.map(x => ({ name: x.name, n: x.n, W: fin(x.W), p: fin(x.p) })), spread: R.checks.spread ? { stat: R.checks.spread.stat, df: R.checks.spread.df, p: R.checks.spread.p } : null };
    if (R.km) out.km = R.km.map(k => ({ name: k.name, n: k.n, deaths: k.events, censored: k.censored, median: fin(k.median), lo: fin(k.lo), hi: fin(k.hi) }));
    return out;
  }

  /* ---------- styles: Home's theme variables only ---------- */
  const CSS = `
.dw{container-type:inline-size;display:flex;flex-direction:column;gap:12px;color:var(--ink);font-size:13px}
.dw p{margin:0;line-height:1.45}
.dw .muted{color:var(--muted)}
.dw-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.dw-bar h2{margin:0 6px 0 0;font-size:16px;font-weight:650;overflow-wrap:anywhere}
.dw-chip{display:inline-flex;gap:6px;align-items:center;padding:2px 9px;border:1px solid var(--line);border-radius:999px;background:var(--panel);color:var(--ink-2);font-size:12px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dw-sp{flex:1}
.dw-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:stretch}
@container (min-width:900px){.dw-grid{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr)}.dw-col{display:flex;flex-direction:column;gap:12px;min-width:0}}
@container (max-width:899px){.dw-col{display:contents}}
@container (max-width:520px){.dw-pan{padding:10px 10px}.dw-d th,.dw-d td{padding:3px 4px}.dw-d td:first-child{white-space:normal;min-width:84px}.dw-d th.dw-grp{white-space:normal}}
.dw-pan{border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:12px 14px;min-width:0}
.dw-pan>h3{margin:0 0 8px;font-size:13.5px;font-weight:650;color:var(--ink)}
.dw-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:6px 0}
.dw-plate-c{display:inline-flex;flex-direction:column;align-items:center;gap:2px;font-size:11.5px}.dw-plate-c input{width:5.5em}.dw-plate,.dw-growth,.dw-every,.dw-tidy,.dw-lm{margin:8px 0}
.dw-row label{display:inline-flex;align-items:center;gap:6px;color:var(--ink-2)}
.dw-row label{flex-wrap:wrap;max-width:100%;min-width:0}.dw-row select{min-width:0;text-overflow:ellipsis}   /* (item 75) a select with a long choice never makes the page wider than a phone */
.dw-row select,.dw-row input[type=text],.dw-row input[type=number]{max-width:100%;height:28px;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--ink);padding:0 6px;font:inherit}
.dw-row input[type=number]{width:80px}
.dw-tw{overflow-x:auto;border:1px solid var(--line);border-radius:8px;background:var(--bg)}
.dw-t{border-collapse:separate;border-spacing:0;width:100%;font-size:12px;font-variant-numeric:tabular-nums}
.dw-t th,.dw-t td{padding:3px 8px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap;max-width:240px;overflow:hidden;text-overflow:ellipsis}
.dw-t thead th{position:sticky;top:0;background:var(--elev);color:var(--ink-2);font-weight:600;z-index:1}
.dw-t td.dw-num,.dw-t th.dw-num{text-align:right}
.dw-t tr.dw-x td:not(.dw-why):not(.dw-act){text-decoration:line-through;color:var(--muted)}
.dw-t td.dw-why{color:var(--note-btn-ink);font-size:11.5px}
.dw-t td.dw-act{padding-top:1px;padding-bottom:1px}.dw-t td.dw-act button{height:22px;padding:0 6px;font-size:11.5px;background:transparent;border:1px solid transparent;color:var(--accent);box-shadow:none}.dw-t td.dw-act button:hover,.dw-t td.dw-act button:focus-visible{border-color:var(--accent-line);background:var(--accent-soft)}
.dw-t tr.dw-ed td.dw-cell{background:var(--note-card)}
.dw-t input.dw-in{width:100%;min-width:60px;box-sizing:border-box;height:22px;border:1px solid transparent;border-radius:4px;background:transparent;color:var(--ink);font:inherit;padding:0 4px}
.dw-t input.dw-in:focus{border-color:var(--accent);background:var(--field);outline:none}
.dw-t input.dw-in.dw-changed{background:var(--note-card);border-color:var(--note-card-line)}
.dw-d{border-collapse:collapse;width:100%;font-size:12px;font-variant-numeric:tabular-nums}
.dw-d caption{text-align:left;color:var(--muted);font-size:12px;padding:0 0 4px}
.dw-d th,.dw-d td{padding:3px 6px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
.dw-d th:first-child,.dw-d td:first-child{text-align:left;max-width:140px;overflow:hidden;text-overflow:ellipsis}
.dw-d thead th{color:var(--ink-2);font-weight:600}.dw-d th.dw-grp{text-align:center;border-bottom:1px solid var(--line-strong);font-weight:650}
.dw-two{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.dw-sc{overflow-x:auto}
.dw-res.dw-stale{opacity:.45}
.dw-flag{color:var(--note-btn-ink);background:var(--note-card);border:1px solid var(--note-card-line);border-radius:8px;padding:6px 10px;font-size:12px}
.dw-warn{color:var(--danger-ink);background:var(--danger-soft);border-radius:8px;padding:6px 10px;font-size:12px}
.dw-form{border:1px solid var(--accent-line);background:var(--accent-soft);border-radius:8px;padding:8px 10px;margin:0 0 8px}
.dw-log{list-style:none;margin:0;padding:0;font-size:12px} /* (item 46: one scroll, no box of its own inside the scrolling page) */
.dw-log li{display:grid;grid-template-columns:auto auto minmax(0,1fr);gap:2px 8px;padding:4px 0;border-bottom:1px solid var(--line)}
.dw-log .n{color:var(--muted);font-variant-numeric:tabular-nums}
.dw-log .k{font-weight:600;color:var(--ink-2)}
.dw-log .b{overflow-wrap:anywhere;color:var(--ink)}
.dw-list{display:flex;flex-direction:column;gap:6px}
.dw-item{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}
.dw-item .nm{font-weight:600;overflow-wrap:anywhere}
.dw-item .inf{color:var(--muted);font-size:12px}
.dw-copies{display:flex;flex-wrap:wrap;gap:6px;flex-basis:100%}
.dw-band{padding:8px 12px;border-radius:10px}
.dw-jump{display:flex;flex-wrap:wrap;gap:4px;margin-top:-4px;position:sticky;top:0;z-index:3;padding:6px 0;background:var(--bg)}
.dw-jump button[aria-current="true"]{border-color:var(--accent-line);background:var(--accent-soft);color:var(--ink);font-weight:600}
.dw-paste{width:100%;box-sizing:border-box;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;margin-bottom:6px}
.dw-groups{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:2px 0 8px}.dw-groups .dw-chip b{font-weight:650;color:var(--ink)}
.dw-jump button{height:24px;padding:0 9px;font-size:12px;border-radius:999px;background:transparent;border:1px solid var(--line);color:var(--ink-2);box-shadow:none}
.dw-jump button:hover,.dw-jump button:focus-visible{border-color:var(--accent-line);background:var(--accent-soft);color:var(--ink)}
.dw-pan>h3:focus{outline:none}
.dw-t th.dw-fx,.dw-t td.dw-fx{color:var(--accent)}
.dw-colrow{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid var(--line)}
.dw-prev{width:100%;max-width:400px;aspect-ratio:332/236;border:1px solid var(--line);border-radius:8px;background:#fff;overflow:hidden;margin:4px 0;display:flex;align-items:center;justify-content:center}
.dw-form .dw-d th,.dw-form .dw-d td{text-align:left}
.dw-form input[type=text]{flex:1;min-width:min(220px,100%);height:28px;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--ink);padding:0 6px;font:inherit}
.dw-placed{list-style:none;margin:6px 0 0;padding:0;font-size:12px}
.dw-placed li{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:4px 0;border-top:1px solid var(--line);color:var(--ink-2)}
.dw-res tr[data-status="differs"] td{color:var(--danger-ink)}
[data-replay] .dw-d th,[data-replay] .dw-d td{text-align:left}
.dw-read{border:1px solid var(--accent-line);background:var(--accent-soft);border-radius:8px;padding:6px 10px;margin:0 0 8px;font-size:12.5px}.dw-read .dw-row{margin:4px 0}
.dw-outcome{margin:6px 0 2px;padding-top:6px;border-top:1px dashed var(--accent-line)}.dw-outcome p{margin:4px 0}.dw-read-o{font-weight:600}.dw-outcome .dw-flag{margin:4px 0}
.dw-calm{display:flex;flex-direction:column;gap:12px;max-width:820px;margin:0 auto}.dw-calm-t th,.dw-calm-t td{text-align:left}.dw-calm-p{font-size:14px;font-weight:600;margin:4px 0 8px}.dw-calm-more{justify-content:center;padding:4px 0 12px}
.dw-guide{border-color:var(--accent-line)}.dw-guide-q{font-weight:600;font-size:14px;margin:4px 0 8px}.dw-guide-n{margin:0;font-size:12px}
.dw-guide-opts{display:flex;flex-direction:column;gap:6px;margin:0 0 8px}.dw-guide-opt{display:flex;flex-direction:column;align-items:flex-start;gap:2px;height:auto;min-height:36px;padding:7px 12px;text-align:left;white-space:normal;font:inherit}
.dw-guide-opt .dw-chip{font-size:11px}.dw-guide-opt .muted{font-size:12px;font-weight:400}.dw-guide-opt[data-mine]{border-color:var(--accent-line)}
.dw-qc{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:8px}.dw-qc>li{border-left:3px solid var(--note-card-line);padding:2px 0 2px 8px;font-size:12.5px}.dw-qc .dw-row{margin:4px 0 0}
.dw-qc .dw-qc-c{background:var(--note-card);font-weight:600}.dw-qchip{cursor:pointer;font:inherit;font-size:12px}.dw-qchip-on{border-color:var(--note-card-line);background:var(--note-card);color:var(--note-btn-ink)}
.dw-other{margin:6px 0}.dw-other>summary{cursor:pointer;color:var(--ink-2)}
.dw-sug{list-style:none;margin:4px 0;padding:0;font-size:12px}.dw-sug li{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:3px 0}.dw-sug li button[aria-pressed="true"]{border-color:var(--accent-line);background:var(--accent-soft);font-weight:600}
.dw-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;overflow-wrap:anywhere}
.dw-eff{display:flex;flex-direction:column;gap:6px;margin:8px 0}.dw-checks{display:flex;flex-direction:column;gap:3px;border-left:3px solid var(--line-strong);padding:2px 0 2px 10px}
.dw-tot td{font-weight:600}.dw-d.dw-wrap td:first-child{white-space:normal;max-width:none;min-width:110px}.dw-d.dw-wrap td{white-space:normal}.dw-d td.dw-low{color:var(--danger-ink);font-weight:600}.dw-relplot{display:flex;flex-direction:column;gap:6px;margin-top:8px;border-top:1px solid var(--line);padding-top:8px}
.dw-cap{flex-wrap:nowrap;align-items:flex-start}.dw-cap p{flex:1;font-size:12px;color:var(--ink-2)}
.dw-plots{display:flex;flex-direction:column;gap:2px;margin:0 0 6px;padding:0 0 6px;border-bottom:1px solid var(--line)}
.dw-ptabs{display:flex;flex-wrap:wrap;gap:4px}.dw-ptabs button{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dw-ptabs button[aria-pressed="true"]{border-color:var(--accent-line);background:var(--accent-soft);color:var(--ink);font-weight:600}
.dw-lab{display:flex;flex-direction:column;gap:6px;margin:6px 0}.dw-lab label{display:flex;flex-direction:column;gap:3px;color:var(--ink-2);font-size:12px}.dw-lab input,.dw-lab textarea{box-sizing:border-box;width:100%;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--ink);padding:4px 6px;font:inherit;font-size:12.5px}.dw-lab input{height:28px}.dw-lab textarea{min-height:56px;resize:vertical}
.dw-placed-h{margin:8px 0 0;font-size:12px;font-weight:600;color:var(--ink-2)}
`;

  // a table pasted from a spreadsheet (usability round 2026-11-27: the job starts with a pasted table): kept as a data set by the editor's own
  // Home → Data steps (dsAddFiles: the same reading, the same free name), then opened here
  function pasteForm(box) {
    const old = box.querySelector('[data-form="paste"]'); if (old) { old.querySelector('textarea').focus(); return; }
    const ta = el('textarea', { rows: '7', 'aria-label': 'The table', placeholder: 'Paste from a spreadsheet: the first line holds the column names (for example group, value)', class: 'dw-paste' });
    const d = new Date(), nm = el('input', { type: 'text', 'aria-label': 'Name of the data set', value: 'pasted-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), maxlength: 80 });
    const go = async () => {
      const t = ta.value; if (!t.trim()) { ta.focus(); say('Paste a table first'); return; }
      const base = (nm.value.trim() || 'pasted').replace(/\.csv$/i, '').replace(/[^A-Za-z0-9_.\-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 90) || 'pasted';
      let before = []; try { before = ((await ED().data.dsList()) || []).map(x => x.name); } catch (e) { before = []; }
      try { await ED().data.dsAddFiles([new File([t], base + '.csv', { type: 'text/csv' })]); } catch (e) { say('Not kept: ' + e.message); return; }
      let after = []; try { after = ((await ED().data.dsList()) || []).map(x => x.name); } catch (e) { after = []; }
      const made = after.find(x => !before.includes(x));
      if (made) await openSet(made); else showList('The pasted text was not kept as a data set: it needs a line of column names and at least one row of values.');
    };
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } });
    nm.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    const f = el('div', { class: 'dw-pan', 'data-form': 'paste' }, [el('h3', { text: 'Paste a table' }), ta,
      el('div', { class: 'dw-row' }, [el('label', null, ['Name ', nm]), btn('Keep it as a data set and open it', go, { class: 'primary', 'data-do': 'paste-ok' }), btn('Cancel', () => f.remove(), { 'data-do': 'paste-cancel' })]),
      el('p', { class: 'muted', text: 'It becomes a data set of Home → Data like an added file; its values then change only by a new import (Import a corrected file…).' })]);
    const bar = box.querySelector('.dw-bar'); bar.after(f); ta.focus();
  }

  /* ---------- the list of data sets ---------- */
  async function showList(msg) {
    W = null; view = { kind: 'list' }; api.place({ view: 'list', item: '', sub: {} });
    const box = el('div', { class: 'dw' });
    root.textContent = ''; root.appendChild(box);
    const fi = el('input', { type: 'file', accept: '.csv,.tsv,.txt,.xlsx', multiple: true, hidden: true });
    fi.onchange = async () => { try { await ED().data.dsAddFiles([...fi.files]); } catch (e) { say('Not added: ' + e.message); } fi.value = ''; showList(); };
    const ri = el('input', { type: 'file', accept: '.json,.csv,.tsv,.txt', multiple: true, hidden: true, 'aria-label': 'An exported log and its CSV' });
    ri.onchange = () => { const L = [...ri.files]; ri.value = ''; if (L.length) replayFiles(L); };
    box.appendChild(el('div', { class: 'dw-bar' }, [el('h2', { text: 'Choose a data set' }), el('span', { class: 'dw-sp' }), ri, btn('Replay an exported analysis…', () => ri.click(), { 'data-do': 'replay-files', title: 'Pick an exported -log.json together with its CSV: every logged result is computed again and compared' }), fi, btn('Paste a table…', () => pasteForm(box), { 'data-do': 'paste' }), btn('Add a data file…', () => fi.click(), { class: 'primary', 'data-do': 'add' })]));
    // (item 68) this list is Home → Data when the workspace is in this copy (one entry): it says where the tables are kept and offers every step of the Data
    // section (the editor's own: Add a data file…, a file dropped here, the number in Home's list, New plot from it, Show, Delete…, where each is used)
    const web = !!ED().env.WEB;
    box.appendChild(el('p', { class: 'muted', 'data-note': 'data-where', text: 'Tables kept beside the figures (' + (web ? 'in this browser or the linked folder' : 'the data folder') + '). A plot keeps its own copy of the values. Opening one here never changes its values: the workspace keeps its steps, its versions and its log beside it. Choose the groups and a test, set an exclusion rule if you need one, then put the plot into your figure; every result you see is written into the log.' }));
    box.appendChild(el('p', { class: 'dpnote', role: 'note', 'data-note': 'data-exp', text: 'Experimental: the data plots and their statistics are not peer-reviewed yet. Do not use them for publications.' }));
    // (item 70) a file dropped here is taken by Home's own drop (the editor: one path for every Home page, which adds each file once and draws this list again through show())
    if (msg) box.appendChild(el('p', { class: 'dw-flag', text: msg }));
    let L = [], files = [];
    try { L = (await ED().data.dsList()) || []; files = await api.store.list('data/'); } catch (e) { if (api) box.appendChild(el('p', { class: 'dw-warn', text: e.message })); return; }
    if (!api || !box.isConnected) return;   // (item 70) the tab was left or the list drawn again meanwhile: nothing more to draw (api is null once unmounted)
    try { ED().data.dsCountSet(L.length); } catch (e) { /* (an editor without it: no number) */ }
    if (!L.length) { box.appendChild(el('div', { class: 'dw-pan', 'data-empty': 'data' }, [el('p', { text: 'No data sets yet. Add a CSV, TSV or Excel file (or drop one here), or keep a table as a data set when you make a plot. Nothing leaves ' + (web ? 'this browser.' : 'this computer.') })])); return; }
    const list = el('div', { class: 'dw-list', role: 'list' });
    for (const d of L) {
      const copies = await copiesOf(files, d.name);
      if (!api || !box.isConnected) return;   // (item 70) left meanwhile
      const an = files.some(f => f.path === anPath(d.name) || f.path === altPath(d.name));
      list.appendChild(el('div', { class: 'dw-item', role: 'listitem', 'data-n': d.name }, [
        el('span', { class: 'nm', text: d.name }),
        el('span', { class: 'inf' }, [[d.size != null ? Math.max(1, Math.round(d.size / 1024)) + ' KB' : '', d.modified ? String(d.modified).slice(0, 10) : '', an ? 'has an analysis log' : 'no analysis yet'].filter(Boolean).join(' · '), el('span', { class: 'dw-use' })]),
        el('span', { class: 'dw-sp' }),
        btn('Open', () => openSet(d.name), { class: 'primary', 'data-do': 'open' }),
        btn('New plot from it', () => ED().data.dsPlotFrom(d.name), { 'data-do': 'plot-from', title: 'A data plot in the open figure, made from this data set’s values (the plot keeps its own copy)' }),
        btn('Show', () => ED().data.dsShowTable(d.name), { 'data-do': 'show' }),
        btn('Delete…', async () => { if (await ED().data.dsAskDelete(d.name)) showList(); }, { class: 'hmdanger', 'data-do': 'delete' }),
        copies.length ? el('div', { class: 'dw-copies' }, copies.map(x => {
          return el('span', { class: api.ui.playClass + ' dw-chip', title: x.name }, [api.ui.playTag('Test copy ' + x.k), btn('Open', () => openCopy(d.name, x.k), { 'data-do': 'copy-' + x.k })]);
        })) : null
      ]));
    }
    box.appendChild(list);
    ED().data.dsUses(L.map(x => x.name)).then(U => { if (!list.isConnected) return; list.querySelectorAll('.dw-item[data-n]').forEach(r => { const u = U.get(r.dataset.n) || [], s = r.querySelector('.dw-use'); if (s && u.length) s.textContent = ' · used in ' + u.slice(0, 3).map(n => n.replace(/\.json$/i, '')).join(', ') + (u.length > 3 ? ' and ' + (u.length - 3) + ' more' : ''); }); }, () => null);   // (item 68) which figures use each data set, as Home → Data said
  }

  /* ---------- a data set's workspace ---------- */
  let openSeq = 0;
  async function openSet(name) {
    const seq = ++openSeq;   // the last data set asked for wins (plan.md request 3): an earlier open still reading gives up
    root.textContent = ''; root.appendChild(el('p', { class: 'muted', text: 'Reading ' + name + '…' }));
    let set, A = null, note = '', damaged = null, ap = anPath(name);
    try { set = await readSet(name); } catch (e) { if (seq !== openSeq) return; return showList('Could not read ' + name + ': ' + e.message); }
    if (seq !== openSeq || !api) return;
    if (!set) return showList('There is no data set ' + name + ' (any more).');
    // the analysis file: read as text and parsed here, so a damaged file is kept as it is (never overwritten without the user's choice)
    for (const p of [anPath(name), altPath(name)]) {
      ap = p; A = null;
      let raw = null;
      try { raw = await api.store.read(p, { as: 'text' }); } catch (e) { damaged = { path: p, why: e.message }; break; }
      if (raw == null) break;   // none yet: a new log at this path
      try { A = JSON.parse(raw); } catch (e) { A = null; }
      if (!A || typeof A !== 'object' || !Array.isArray(A.log) || !Array.isArray(A.versions) || !A.versions.length || !A.state || typeof A.name !== 'string') { A = null; damaged = { path: p, why: 'it is not a whole analysis file (cut short, or changed outside SiliCoDraw)' }; break; }
      if (A.name === name) break;
      A = null;   // another data set's log (two names with the same short form): this one's lives at the second path
    }
    if (seq !== openSeq || !api) return;
    const fresh = !A;
    if (!A) A = newA(set);
    W = { name, set, A, ap, undo: Array.isArray(A.undo) ? A.undo : [], redo: Array.isArray(A.redo) ? A.redo : [], stale: true, form: null, broken: 0, outside: '', conflict: '', rev: A.rev | 0, savedN: fresh ? 0 : A.log.length, gen: 0, noSave: !!damaged, damaged };
    view = { kind: 'set' };
    try { localStorage.setItem('fig.tab.workspace.last', name); } catch (e) { /* a convenience */ }
    api.place({ view: 'set', item: name, sub: {} });   // (item 54) this window's data set (fig.tab.workspace.last, the last of any window, is read only when this window has no place)
    if (fresh) {
      await addEntry(A, 'import', 'data set ' + name + ' (' + set.T.n + ' rows, ' + set.T.cols.length + ' columns) opened in the workspace. Fingerprints, SHA-256: stored file ' + set.stored + (set.how === 'text' ? ' (of the text as read: this name is read through the editor’s own reader)' : '') + '; values ' + set.values + '. The file as it was first dropped was not kept by Home → Data, so it has no fingerprint here.', { version: 1 });
      A.state = firstState(set.T);
      ensurePlots(W);   // (2026-12-01) its first plot: the kind the reading suggests first, until one is chosen
      await keepVersion(W, 1);
      await saveA();
    } else {
      if (A.state && A.state.roles === undefined && A.state.shape !== 'wide') applyReading(A.state, set.T, 'reading');   // (an analysis from before the reading: read now, kept with the next step; opening writes nothing)
      ensurePlots(W);   // (2026-12-01) an analysis from before the list of plots: read as a list in memory, written only with the next step
      W.broken = await chainCheck(A);
      const v = A.versions[A.versions.length - 1];
      if (v.stored.sha256 === set.stored && !v.kept && !W.noSave) { await keepVersion(W, v.v); await saveA(); }   // an analysis from before versions were kept
      if (v.stored.sha256 !== set.stored) {
        W.outsideFrom = v.kept ? v.v : 0;
        if (v.values.sha256 === set.values) W.outside = 'The file was saved again outside SiliCoDraw; its values are unchanged.';
        else W.outside = 'The values of ' + name + ' changed since this workspace last read them (an edit outside SiliCoDraw, or a new file put in its place). The steps and results below are worked out from the values as they are now.' + (v.kept ? ' A copy of v' + v.v + ' as it was imported is kept: you can see what changed, or put it back.' : '');
        const last = A.log[A.log.length - 1];
        if (!last || last.kind !== 'changed-outside' || last.now !== set.stored) {
          await addEntry(A, 'changed-outside', W.outside, { now: set.stored, nowValues: set.values });
          A.versions.push(verOf(set, v.v + 1, 'changed-outside'));
          await saveA();
        }
      }
    }
    if (set.T.n === 0) note = 'This table has a header but no rows: there is nothing to analyze yet.';
    W.note = note;
    draw();
    syncPlots('brought up to date');
    linkPlan(W).catch(e => console.warn('workspace: the plan was not looked up', e));
  }
  /* ---------- the plan's side of the link (design 28 3.7, plan.md request 1): a saved plan (lab/<slug>.plan.json, Plan tab) that names this data set as
     its results is recorded once in the analysis file (plan: {id, path, hash, saved}) with a log entry; its planned test is proposed when none is chosen yet.
     The plan is only read: nothing is written to it. Its fields read here: content.{name, test, design, settings.correction}, saved.{hash, at}, links.results.name */
  async function linkPlan(w) {
    if (!w || !api || w.noSave) return;
    const A = w.A; let L = [];
    try { L = (await api.store.list('lab/')).filter(x => /^lab\/[A-Za-z0-9][A-Za-z0-9.\-]*\.plan\.json$/.test(x.path)).slice(0, 200); } catch (e) { return; }
    let hit = null;
    for (const x of L) {
      let P = null; try { P = await api.store.read(x.path, { as: 'json' }); } catch (e) { P = null; }
      if (!P || typeof P !== 'object' || !P.links || typeof P.links !== 'object' || !P.links.results || P.links.results.name !== w.name) continue;
      const c = P.content && typeof P.content === 'object' ? P.content : {};
      hit = { path: x.path, id: typeof P.id === 'string' ? P.id.slice(0, 80) : '', name: typeof c.name === 'string' ? c.name.slice(0, 200) : x.path, saved: P.state === 'saved' && P.saved && typeof P.saved.at === 'string' ? P.saved.at.slice(0, 40) : '',
        hash: P.state === 'saved' && P.saved && typeof P.saved.hash === 'string' && /^[0-9a-f]{64}$/.test(P.saved.hash) ? P.saved.hash : '', c };
      break;
    }
    if (W !== w || !api) return;
    w.plan = hit;   // shown in the Tests panel (plan versus done), read again at every opening (live)
    if (hit) await planSeeds(w, hit.c);   // (item 43, design 3.4: a linked plan seeds the reading)
    if (hit && (!A.plan || A.plan.path !== hit.path || A.plan.hash !== hit.hash)) {
      const shown = resultsShown(A);
      A.plan = { id: hit.id, path: hit.path, hash: hit.hash, saved: hit.saved };
      await addEntry(A, 'plan', 'linked to plan ' + hit.name + ' (' + hit.path + ')' + (hit.saved ? ', saved ' + hit.saved : ', a draft (not saved)') + '; ' + shown + (shown === 1 ? ' result' : ' results') + ' shown before the link', { plan: A.plan, shownBefore: shown });
      const c = hit.c, st = A.state, planned = c.design === 'paired' ? 'paired' : typeof c.test === 'string' ? c.test : '';
      if (st && (!st.test || !st.test.test) && TESTS_OK.includes(planned)) st.test = c.design === 'several' ? { test: planned, compare: 'control', correct: (c.settings && ['holm', 'bonferroni', 'none'].includes(c.settings.correction)) ? c.settings.correction : 'holm' } : { test: planned, compare: 'all', correct: 'holm' };   // proposed: the user may still choose another (it is logged when shown)
      await saveA();
    }
    if (W === w && view && view.kind === 'set') draw();
  }
  async function planSeeds(w, c) {   // the plan's unit (unit.analyzed), its measure's name and its design (paired = crossed) seed the reading; the differences are said
    const A = w.A, st = A.state, T = w.set.T; w.planDiff = '';
    if (!st || st.shape === 'wide' || !T.n) return;
    const lc = x => String(x || '').trim().toLowerCase(), word = c.unit && typeof c.unit.analyzed === 'string' ? lc(c.unit.analyzed).replace(/s$/, '') : '', meas = c.measure && typeof c.measure.name === 'string' ? lc(c.measure.name) : '';
    let changed = false;
    if (st.roles && st.roles.by === 'reading' && !resultsShown(A)) {
      const uc = word ? T.cols.find(x => !x.computed && (unitWord(x.name) === word || lc(x.name) === word)) : null;
      const reps = x => { const k = x.raw.map(v => String(v == null ? '' : v).trim()).filter(v => !MISS_RE.test(v)), D = new Set(k).size; return D >= 3 && D <= T.n / 2; };
      const nested = x => { const g = T.cols.find(y => y.name === st.group); if (!g) return true; const m = new Map(); for (let i = 0; i < T.n; i++) { const k = String(x.raw[i] == null ? '' : x.raw[i]).trim(); if (!k || MISS_RE.test(k)) continue; if (m.has(k) && m.get(k) !== g.raw[i]) return false; m.set(k, g.raw[i]); } return true; };
      if (uc && uc.name !== st.subject && uc.name !== st.group && uc.name !== st.value && reps(uc) && (c.design === 'paired' || nested(uc))) { st.subject = uc.name; changed = true; }   // (a column that repeats, nested in the groups unless the plan says paired: never a batch)
      const vc = meas ? T.cols.find(x => !x.computed && (x.kind === 'number' || x.kind === 'bin') && lc(x.name) === meas) : null;
      if (vc && vc.name !== st.value && vc.name !== st.subject) { st.value = vc.name; changed = true; }
      if (changed) { st.roles = Object.assign({}, st.roles, { by: 'plan', unit: st.subject, value: st.value }); await saveA(); }
    }
    const S = structOf(T, st, validRows(anaTable(T, st).T, st)), d = [];
    if (word && !(st.subject && (unitWord(st.subject) === word || lc(st.subject) === word))) d.push('the plan names the unit “' + word + '”, and no column used here is named so');
    if (c.design === 'paired' && S.kind !== 'crossed') d.push(S.unit ? 'the plan says paired; in this table each ' + unitOne(st.subject) + ' is in one group only' : 'the plan says paired; no column of this table names the units that are in both conditions');
    if (d.length) w.planDiff = 'Where the data differ from the plan: ' + d.join('; ') + '.';
  }
  function planBox(st) {
    const P = W && W.plan; if (!P) return null;
    const c = P.c, planned = c.design === 'paired' ? 'paired' : c.test, tests = W.A.log.filter(e => e && e.kind === 'test' && e.test).map(e => e.test.test);
    const same = tests.length ? tests.every(t => t === planned) : null;
    // (usability check 2, finding 5, 2026-11-28) the plan's saving time in this computer's local time (the plan keeps "YYYY-MM-DD HH:MM UTC"; it showed "01:24 UTC")
    const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?(?: UTC|Z)$/.exec(P.saved || ''), when = m ? localAt(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])).toISOString()) : P.saved;
    return el('div', { class: 'dw-flag', 'data-plan': P.path }, [el('p', { text: 'Planned in ' + P.name + (P.saved ? ' (saved ' + when + ')' : ' (a draft, not saved)') + ': ' + testName(planned) + (c.design === 'several' ? ', each group with the first' : '') + '. ' +
      (same === null ? 'No test result shown yet.' : same ? 'The tests shown so far are the planned one.' : 'Tests shown so far: ' + [...new Set(tests)].map(testName).join(', ') + ' (not only the planned one: say why in your methods).') + (st.test && st.test.test && st.test.test !== planned ? ' The test chosen now is not the planned one.' : '') })]);
  }
  async function damagedAside() {   // the user's choice: the damaged file goes to the store's trash (restorable), and the new log is kept
    const w = W; if (!w || !w.damaged) return;
    let r = null;
    try { r = await api.store.remove(w.damaged.path, { by: KEY }); } catch (e) { say('Not moved: ' + e.message); return; }
    w.noSave = false; w.trashed = r && r.id ? 'The damaged analysis file was moved to the store’s trash (id ' + r.id + '); a new log is kept from now on.' : ''; w.damaged = null;
    await saveA(); draw();
  }

  const curAT = () => anaTable(W.set.T, W.A.state).T;
  const wideState = T => ({ shape: 'wide', wcols: T.cols.filter(c => c.kind === 'number' || c.kind === 'bin').map(c => c.name), group: 'group', value: 'value', subject: '' });

  /* ---------- versions and re-import (design 3.3, 3.4): the one way values of a real data set change ---------- */
  // the design's final name is data/<name>.import-<v>.csv; a .csv under data/ is a data set to the store and the servers tonight (it would show in
  // Home → Data), so the copy is kept as data/<name>.import-<v>.kept (bytes unchanged) until the servers take the design's names (REQUESTS.md)
  const keptPath = (name, v) => 'data/' + slug(name) + '.import-' + v + '.kept';
  async function keepVersion(w, v) {   // decision 3 (a): every imported version is kept as a file of its own
    const ver = w.A.versions.find(x => x.v === v); if (!ver || ver.kept || w.noSave) return;
    const p = keptPath(w.name, v);
    try { await api.store.write(p, w.set.raw, { by: KEY, replace: true }); ver.kept = p; } catch (e) { console.warn('workspace: the copy of version ' + v + ' was not kept', e); }
  }
  // rows of two tables matched: by a key column (unique, never missing, an id-like name or text) or by row content
  // (common start and end stripped, then a longest common subsequence of whole rows; rows left between two matches are paired in order as changed)
  function diffTables(T1, T2, groupCol) {
    const h1 = T1.head, h2 = T2.head;
    let colsRemoved = h1.filter(h => !h2.includes(h)), colsAdded = h2.filter(h => !h1.includes(h));
    const renamed = [];
    if (T1.n === T2.n) for (const a of colsRemoved.slice()) {
      const ca = T1.cols[h1.indexOf(a)], b = colsAdded.find(b => { const cb = T2.cols[h2.indexOf(b)]; return cb.raw.every((v, i) => v === ca.raw[i]); });
      if (b) { renamed.push([a, b]); colsRemoved = colsRemoved.filter(x => x !== a); colsAdded = colsAdded.filter(x => x !== b); }
    }
    const common = h1.filter(h => h2.includes(h)).map(h => [h, h]).concat(renamed);
    const i1 = common.map(([a]) => h1.indexOf(a)), i2 = common.map(([, b]) => h2.indexOf(b));
    const s1 = i => i1.map(j => T1.cols[j].raw[i]).join('\u001f'), s2 = i => i2.map(j => T2.cols[j].raw[i]).join('\u001f');
    const pairs = [], added = [], removed = [];
    let how = '';
    const uniq = c => { if (!c) return false; const s = new Set(); for (const v of c.raw) { if (MISS.test(v) || s.has(v)) return false; s.add(v); } return true; };
    const keyName = common.map(x => x[0]).find(h => h1.includes(h) && h2.includes(h) && (/^(id|key|sample|subject|animal|worm|mouse|well|code|name|label)\b/i.test(h) || T1.cols[h1.indexOf(h)].kind === 'text') && uniq(T1.cols[h1.indexOf(h)]) && uniq(T2.cols[h2.indexOf(h)]));
    if (keyName) {
      const k1 = T1.cols[h1.indexOf(keyName)].raw, k2 = T2.cols[h2.indexOf(keyName)].raw, at2 = new Map(k2.map((v, i) => [v, i]));
      const shared = k1.filter(v => at2.has(v)).length;
      if (shared * 2 >= Math.min(T1.n, T2.n)) {
        how = 'by the key column “' + keyName + '”';
        const used = new Set();
        k1.forEach((v, i) => { if (at2.has(v)) { pairs.push([i, at2.get(v)]); used.add(at2.get(v)); } else removed.push(i); });
        k2.forEach((v, j) => { if (!used.has(j)) added.push(j); });
      }
    }
    if (!how) {
      let a = 0, b = 0, ea = T1.n, eb = T2.n;
      while (a < ea && b < eb && s1(a) === s2(b)) { pairs.push([a, b]); a++; b++; }
      const tail = [];
      while (ea > a && eb > b && s1(ea - 1) === s2(eb - 1)) { tail.push([ea - 1, eb - 1]); ea--; eb--; }
      const n = ea - a, m = eb - b;
      const gap = (A, B) => { const k = Math.min(A.length, B.length); for (let x = 0; x < k; x++) pairs.push([A[x], B[x]]); for (let x = k; x < A.length; x++) removed.push(A[x]); for (let x = k; x < B.length; x++) added.push(B[x]); };
      if (n && m && n * m <= 4e6) {
        how = 'by row content (no key column)';
        const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1)), x1 = [], x2 = [];
        for (let i = 0; i < n; i++) x1.push(s1(a + i)); for (let j = 0; j < m; j++) x2.push(s2(b + j));
        for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x1[i] === x2[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
        let i = 0, j = 0, gA = [], gB = [];
        while (i < n && j < m) {
          if (x1[i] === x2[j]) { gap(gA, gB); gA = []; gB = []; pairs.push([a + i, b + j]); i++; j++; }
          else if (L[i + 1][j] >= L[i][j + 1]) { gA.push(a + i); i++; } else { gB.push(b + j); j++; }
        }
        while (i < n) gA.push(a + i++); while (j < m) gB.push(b + j++);
        gap(gA, gB);
      } else {
        how = n && m ? 'by position (too many changed rows to align by content: ' + n + ' × ' + m + ')' : 'by row content (no key column)';
        const A = [], B = []; for (let i = a; i < ea; i++) A.push(i); for (let j = b; j < eb; j++) B.push(j); gap(A, B);
      }
      pairs.push(...tail.reverse());
    }
    pairs.sort((x, y) => x[0] - y[0]);
    const g1 = groupCol ? T1.cols[h1.indexOf(groupCol)] : null, cells = [];
    for (const [o, nw] of pairs) common.forEach(([ca, cb], k) => {
      const v1 = T1.cols[i1[k]].raw[o], v2 = T2.cols[i2[k]].raw[nw];
      if (v1 !== v2) cells.push({ row: o + 1, nrow: nw + 1, col: cb, old: v1, new: v2, group: g1 ? g1.raw[o] : '' });
    });
    const map = new Map(pairs.map(([o, nw]) => [o + 1, nw + 1]));
    return { how, cells, added: added.map(x => x + 1).sort((p, q) => p - q), removed: removed.map(x => x + 1).sort((p, q) => p - q), colsAdded, colsRemoved, renamed, map, rows1: T1.n, rows2: T2.n };
  }
  function diffSummary(D) {   // plain words: per column and per group
    const out = [], byCol = new Map();
    for (const c of D.cells) { const m = byCol.get(c.col) || new Map(); m.set(c.group, (m.get(c.group) || 0) + 1); byCol.set(c.col, m); }
    if (!D.cells.length) out.push('no value changed');
    for (const [col, m] of byCol) { const n = [...m.values()].reduce((s, x) => s + x, 0); out.push(n + (n === 1 ? ' value' : ' values') + ' changed in “' + col + '”' + ([...m.keys()].some(Boolean) ? ' (' + [...m].map(([g, k]) => (g || 'no group') + ' ' + k).join(', ') + ')' : '')); }
    if (D.added.length) out.push(D.added.length + (D.added.length === 1 ? ' row' : ' rows') + ' added');
    if (D.removed.length) out.push(D.removed.length + (D.removed.length === 1 ? ' row' : ' rows') + ' removed');
    if (D.colsAdded.length) out.push((D.colsAdded.length === 1 ? 'column ' : 'columns ') + D.colsAdded.map(x => '“' + x + '”').join(', ') + ' added');
    if (D.colsRemoved.length) out.push((D.colsRemoved.length === 1 ? 'column ' : 'columns ') + D.colsRemoved.map(x => '“' + x + '”').join(', ') + ' removed');
    for (const [a, b] of D.renamed) out.push('column “' + a + '” renamed “' + b + '” (same values)');
    return out;
  }
  // a file picked (or a kept version) read exactly as Home → Data's "Add a data file…" reads one (the editor's own readers), then compared: nothing is written yet
  async function prepareImport(fileName, ab, from) {
    const w = W; if (!w) return;
    if (w.noSave) { say('The analysis file could not be read, so a new version could not be logged. Choose what to do with it first (the red box above).'); return; }
    const u8 = new Uint8Array(ab), D0 = ED().data;
    if (u8.length > (D0.DT_CAP && D0.DT_CAP.read || 5e7)) { say(fileName + ' is over the size limit for a data file'); return; }
    let rows;
    try {
      if (/\.xlsx$/i.test(fileName)) { const X = await D0.xlsxRead(ab); rows = X.sheets[0].rows; }
      else { const text = typeof dtDecode === 'function' ? dtDecode(u8).text : new TextDecoder('utf-8').decode(u8); const P = D0.dtParse(text); rows = D0.dpRowsOf(D0.dtTable(P.rows, P.dec)); }
    } catch (e) { say('Could not read ' + fileName + ': ' + e.message); return; }
    if (!rows || rows.length < 2) { say(fileName + ' holds no table'); return; }
    const stored = from ? new TextDecoder('utf-8').decode(u8) : D0.dtCsv(rows);   // a kept version goes back byte for byte
    const P2 = D0.dtParse(stored), T2 = D0.dtTable(P2.rows, P2.dec);
    const st = w.A.state, D = diffTables(w.set.T, T2, st.shape === 'wide' ? '' : st.group);
    const values = await api.sha256(canonText(T2)), same = w.A.versions.filter(v => v.values && v.values.sha256 === values).map(v => 'v' + v.v);
    w.re = { fileName, from: from || null, original: from ? null : { name: fileName, bytes: u8.length, sha256: await api.sha256(u8) }, stored, T: T2, D, values, same, reason: '', showCells: false };
    draw();
  }
  async function doImport() {
    const w = W, R = w && w.re; if (!R) return;
    const A = w.A, cur = A.versions[A.versions.length - 1], v = Math.max(...A.versions.map(x => x.v)) + 1, oldT = w.set.T, st = A.state;
    await keepVersion(w, cur.v);   // the bytes being replaced are kept first
    try { await api.store.write('data/' + w.name, R.stored, { by: KEY, replace: true }); }
    catch (e) { try { await ED().data.dsWrite(w.name, R.stored); } catch (e2) { say('Not imported: ' + e2.message); return; } }
    const set = await readSet(w.name); if (!set) { say('The data set could not be read back'); return; }
    // hand exclusions follow their rows; one whose row was removed is dropped, and said
    const moved = [], dropped = [], oldAT = anaTable(oldT, st).T;
    w.set = set; anaMemo.T = null;
    const newAT = anaTable(set.T, st).T, wide = st.shape === 'wide';
    const findWide = (g, fileRow) => { const gc = newAT.cols[0], rc = newAT.cols[2]; for (let i = 0; i < newAT.n; i++) if (gc.raw[i] === g && rc.raw[i] === String(fileRow)) return i + 1; return 0; };
    st.hand = (st.hand || []).map(h => {
      let to = 0;
      if (wide) { const g = oldAT.cols[0].raw[h.row - 1], fr = +oldAT.cols[2].raw[h.row - 1], nfr = R.D.map.get(fr); to = nfr ? findWide(g, nfr) : 0; }
      else to = R.D.map.get(h.row) || 0;
      if (!to) { dropped.push(h); return null; }
      if (to !== h.row) moved.push([h.row, to]);
      return Object.assign({}, h, { row: to, sig: rowSig(newAT, to), was: rowCells(newAT, to).map(x => x.slice(0, 60)) });
    }).filter(Boolean);
    const ver = Object.assign(verOf(set, v, R.from ? 'restored' : 'reimport'), { original: R.original, reason: R.reason || '', at: utcMin() });
    if (R.from) ver.from = R.from;
    A.versions.push(ver);
    await keepVersion(w, v);
    const sum = diffSummary(R.D), cells = R.D.cells.slice(0, 1000).map(c => ({ row: c.row, nrow: c.nrow, col: c.col, old: c.old, new: c.new }));
    await addEntry(A, R.from ? 'restored' : 'reimport',
      (R.from ? 'version ' + v + ': the kept copy of v' + R.from + ' put back' : 'version ' + v + ' imported from a corrected file (' + R.fileName + ')') + ': ' + sum.join(', ') + '; rows matched ' + R.D.how + '; reason: ' + (R.reason || 'no reason given')
        + (moved.length ? '; hand exclusions moved with their rows: ' + moved.map(m => 'row ' + m[0] + ' → ' + m[1]).join(', ') : '') + (dropped.length ? '; hand exclusions dropped (their rows are gone): ' + dropped.map(h => 'row ' + h.row).join(', ') : ''),
      { version: v, original: R.original, stored: set.stored, values: set.values, diff: { cells: R.D.cells.length <= 1000 ? cells : undefined, cellsHash: R.D.cells.length > 1000 ? api.sha256Sync(canon(R.D.cells)) : undefined, nCells: R.D.cells.length, added: R.D.added, removed: R.D.removed, colsAdded: R.D.colsAdded, colsRemoved: R.D.colsRemoved, renamed: R.D.renamed }, moved, dropped: dropped.map(h => h.row) });
    w.re = null; w.outside = ''; w.stale = true;
    await saveA(); draw();
    say(R.from ? 'Version ' + v + ': v' + R.from + ' is back' : 'Imported as version ' + v);
    syncPlots('a new version (v' + v + ')');
  }
  function importForm() {
    const R = W.re, D = R.D, st = W.A.state, v = Math.max(...W.A.versions.map(x => x.v)) + 1;
    const gone = [st.shape === 'wide' ? null : st.group, st.value, st.subject].filter(c => c && W.set.T.head.includes(c) && !R.T.head.includes(c) && !(D.renamed.some(x => x[0] === c)));
    const handGone = st.shape === 'wide' ? [] : (st.hand || []).filter(h => !D.map.get(h.row)), handChanged = st.shape === 'wide' ? [] : (st.hand || []).filter(h => D.cells.some(c => c.row === h.row));
    const reason = el('input', { type: 'text', placeholder: 'Reason (may be left blank), e.g. a typo on plate 3 fixed', 'aria-label': 'Reason for the new version', value: R.reason });
    reason.oninput = () => { R.reason = reason.value; };
    const kids = [
      el('p', null, [el('b', { text: R.from ? 'Put the kept copy of v' + R.from + ' back as version ' + v + '. ' : 'Import ' + R.fileName + ' as version ' + v + '. ' }), 'Nothing is written until you press ' + (R.from ? 'Put it back' : 'Import') + '. The current file is kept as a copy, and the log records what changed.']),
      el('p', { 'data-diff': 'summary', text: 'Compared with v' + W.A.versions[W.A.versions.length - 1].v + ': ' + diffSummary(D).join(', ') + '. Rows matched ' + D.how + ' (' + D.rows1 + ' rows before, ' + D.rows2 + ' now).' })
    ];
    if (R.same.length) kids.push(el('p', { class: 'dw-flag', text: 'These values are the same as ' + R.same.join(', ') + ' of this data set.' }));
    if (gone.length) kids.push(el('p', { class: 'dw-warn', text: 'The new file has no column ' + gone.map(x => '“' + x + '”').join(', ') + ', which the analysis uses. After the import, choose another column under Groups; until then no results are shown.' }));
    if (st.rule && st.rule.kind === 'criterion' && W.set.T.head.includes(st.rule.col) && !R.T.head.includes(st.rule.col)) kids.push(el('p', { class: 'dw-warn', text: 'The exclusion rule reads column “' + st.rule.col + '”, which the new file does not have: the rule will exclude nothing until it is changed.' }));
    if (handGone.length) kids.push(el('p', { class: 'dw-flag', text: 'Hand exclusions on rows that are gone will be dropped, and the log says so: ' + handGone.map(h => 'row ' + h.row).join(', ') + '.' }));
    if (handChanged.length) kids.push(el('p', { class: 'dw-flag', text: 'Rows excluded by hand whose values change: ' + handChanged.map(h => 'row ' + h.row).join(', ') + '. Their exclusions stay; check them after the import.' }));
    if (D.cells.length) {
      kids.push(el('div', { class: 'dw-row' }, [btn(R.showCells ? 'Hide the changed cells' : 'Show the changed cells (' + D.cells.length + ')', () => { R.showCells = !R.showCells; draw(); }, { 'data-do': 'diff-cells' })]));
      if (R.showCells) kids.push(el('div', { class: 'dw-sc dw-tw' }, [el('table', { class: 'dw-d', 'data-diff': 'cells' }, [
        el('thead', null, [el('tr', null, ['row', 'column', 'group', 'was', 'now'].map(t => el('th', { text: t })))]),
        el('tbody', null, D.cells.slice(0, 300).map(c => el('tr', null, [el('td', { text: c.row === c.nrow ? String(c.row) : c.row + ' → ' + c.nrow }), el('td', { text: c.col }), el('td', { text: c.group || '' }), el('td', { text: c.old === '' ? '(blank)' : c.old }), el('td', { text: c.new === '' ? '(blank)' : c.new })])))])]));
      if (R.showCells && D.cells.length > 300) kids.push(el('p', { class: 'muted', text: 'The first 300 of ' + D.cells.length + ' changed cells are shown; the log keeps up to 1,000 cells, and beyond that their fingerprint.' }));
    }
    kids.push(el('div', { class: 'dw-row' }, [reason, btn(R.from ? 'Put it back as version ' + v : 'Import as version ' + v, doImport, { class: 'primary', 'data-do': 'import-ok' }), btn('Cancel', () => { W.re = null; draw(); }, { 'data-do': 'import-cancel' })]));
    return el('div', { class: 'dw-form', role: 'group', 'aria-label': 'Import a new version', 'data-form': 'import' }, kids);
  }
  async function putBack(v) {   // a kept version back as the newest one: shown as a diff first, like any import
    const ver = W.A.versions.find(x => x.v === v); if (!ver || !ver.kept) return;
    let bytes = null; try { bytes = await api.store.read(ver.kept, { as: 'bytes' }); } catch (e) { bytes = null; }
    if (!bytes) { say('The kept copy of v' + v + ' could not be read'); return; }
    const okHash = (await api.sha256(bytes)) === ver.stored.sha256;
    if (!okHash) say('The kept copy of v' + v + ' changed since it was kept: its fingerprint does not match');
    prepareImport('the kept copy of v' + v + '.csv', bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), v);
  }

  function act(kind, label, mutate, opt) {   // one user step: undo keeps the state before it
    const before = clone(W.A.state);
    mutate(W.A.state);
    W.undo.push({ kind, label, before, after: clone(W.A.state), logged: !!(opt && opt.logged) }); W.redo = [];
    if (kind !== 'view' && kind !== 'plot') W.stale = true;   // (a plot's own choices change no result)
  }
  async function undo() {
    if (!W || !W.undo.length) return;
    const u = W.undo.pop(); W.A.state = clone(u.before); W.redo.push(u); W.stale = true;
    if (u.logged) await addEntry(W.A, 'undo', 'undone: ' + u.label + ' (' + resultsShown(W.A) + ' test results had been shown)');
    await saveA(); draw(); say('Undone: ' + u.label); if (u.kind === 'rule' || u.kind === 'hand' || u.kind === 'plot' || /^(counts|two measurements|trace|calibration|spectrum|matrix|dose–response)\b/.test(u.label)) syncPlots('undone: ' + u.label);
  }
  async function redo() {
    if (!W || !W.redo.length) return;
    const u = W.redo.pop(); W.A.state = clone(u.after); W.undo.push(u); W.stale = true;
    if (u.logged) await addEntry(W.A, 'redo', 'redone: ' + u.label);
    await saveA(); draw(); say('Redone: ' + u.label); if (u.kind === 'rule' || u.kind === 'hand' || u.kind === 'plot' || /^(counts|two measurements|trace|calibration|spectrum|matrix|dose–response)\b/.test(u.label)) syncPlots('redone: ' + u.label);
  }

  async function setRule(R) {
    const A = W.A, was = A.state.rule, n = resultsShown(A), label = 'rule: ' + ruleText(R);
    act('rule', label, st => { st.rule = R; }, { logged: true });
    const when = n ? 'chosen after ' + n + ' test result' + (n === 1 ? '' : 's') + ' had been shown' : 'chosen before any test result was shown';
    await addEntry(A, was ? 'rule-change' : 'rule', (was ? 'rule changed from “' + ruleText(was) + '” to “' + ruleText(R) + '”' : 'rule: ' + ruleText(R)) + '; ' + when + (R && R.kind === 'cut' ? '; flagged: a cut on the measured value' : ''),
      { rule: R, shownBefore: n, flagged: !!(n || (R && R.kind === 'cut') || was) });
    await saveA(); draw(); syncPlots(was ? 'exclusion rule changed' : R ? 'exclusion rule chosen' : 'no rule');
  }
  async function excludeHand(row, reason) {
    const A = W.A, n = resultsShown(A), T = curAT(), r = validRows(T, A.state).find(x => x.row === row);
    const sig = rowSig(T, row), was = rowCells(T, row).map(x => x.slice(0, 60));   // what the row held: checked again when the file changes
    act('hand', 'exclusion of row ' + row + ' by hand', st => { st.hand = (st.hand || []).concat([{ row, reason: reason || '', at: utcMin(), after: n, sig, was }]); }, { logged: true });
    await addEntry(A, 'exclude-hand', 'row ' + row + (r ? ' (' + r.group + ', ' + r.value + ')' : '') + ' excluded by hand; reason: ' + (reason || 'no reason given') + '; ' + (n ? 'made after ' + n + ' test result' + (n === 1 ? '' : 's') + ' had been shown (flagged)' : 'made before any test result was shown'),
      { row, reason: reason || '', shownBefore: n, flagged: n > 0 });
    W.form = null; await saveA(); draw(); syncPlots('row ' + row + ' excluded by hand');
  }
  async function includeAgain(row) {
    const A = W.A, n = resultsShown(A);
    act('hand', 'row ' + row + ' included again', st => { st.hand = (st.hand || []).filter(h => h.row !== row); }, { logged: true });
    await addEntry(A, 'removed', 'hand exclusion of row ' + row + ' removed; ' + n + ' test result' + (n === 1 ? ' had' : 's had') + ' been shown', { row, shownBefore: n });
    await saveA(); draw(); syncPlots('row ' + row + ' included again');
  }
  // a hand exclusion is kept by row number; when the file changed outside, a row may now hold another measurement: said, never moved silently
  function handMoved(T, st) {
    const out = [], taken = new Set((st.hand || []).map(h => h.row));
    for (const h of st.hand || []) {
      if (!h.sig || sigIs(T, h.row, h.sig)) continue;
      const m = []; for (let r = 1; r <= T.n && m.length < 2; r++) if (!taken.has(r) && sigIs(T, r, h.sig)) m.push(r);
      out.push({ h, now: h.row <= T.n ? rowCells(T, h.row) : null, match: m.length === 1 ? m[0] : null, several: m.length > 1 });
    }
    return out;
  }
  // (review 6) the hand exclusions as rows of the data set as it is NOW, for what reads the kept rows while nobody looks at them here (Tables,
  // through kept()): ONE definition, the workspace's own check. Each exclusion still on a row that holds the values it was made for (its
  // signature) stays there; one whose row changed goes to the one other row that holds those values (handMoved's re-match, with certainty only
  // when exactly one row does). -> the rows, or null when that is not certain: no row or several rows hold the values, two exclusions land on
  // one row, or the values differ from the analysis's last version and an exclusion has no signature to check it by. Never stale row numbers.
  function handNow(T, st, A, values) {
    const last = A && Array.isArray(A.versions) ? A.versions[A.versions.length - 1] : null, same = !!(last && last.values && last.values.sha256 === values);
    const M = new Map(handMoved(T, st).map(m => [m.h, m])), rows = [];
    for (const h of st.hand || []) { const m = M.get(h);
      if (!m) { if (!h.sig && !same) return null; if (h.row < 1 || h.row > T.n) return null; rows.push(h.row); continue; }
      if (!m.match) return null; rows.push(m.match); }
    return new Set(rows).size === rows.length ? rows : null;
  }
  async function handFix(row, how, to) {   // the user's answer to a moved hand exclusion: move it, keep it on this row, (or Include again)
    const A = W.A, T = curAT(), h = (A.state.hand || []).find(x => x.row === row); if (!h) return;
    if (how === 'move') {
      act('hand', 'hand exclusion moved from row ' + row + ' to row ' + to, st => { st.hand = st.hand.map(x => x.row === row ? Object.assign({}, x, { row: to }) : x); }, { logged: true });
      await addEntry(A, 'hand-moved', 'hand exclusion of row ' + row + ' (' + (h.was || []).join(', ') + ') moved to row ' + to + ', which holds the same values since the file changed outside SiliCoDraw', { from: row, to });
    } else {
      const now = rowCells(T, row).map(x => x.slice(0, 60));
      act('hand', 'hand exclusion kept on row ' + row, st => { st.hand = st.hand.map(x => x.row === row ? Object.assign({}, x, { sig: rowSig(T, row), was: now }) : x); }, { logged: true });
      await addEntry(A, 'hand-kept', 'hand exclusion kept on row ' + row + ', which held ' + (h.was || []).join(', ') + ' and now holds ' + now.join(', '), { row, flagged: true });
    }
    await saveA(); draw(); syncPlots('a hand exclusion followed its row');
  }
  async function showResults() {   // 4.2: a result counts as run when it is first shown; once per distinct test, options, rule state and inputs
    const A = W.A, st = A.state;
    if (!st.test || !st.test.test) { say('Choose a test first'); return; }
    const C = compute(W.set.T, st), key = resultKey(A, st);
    if (C.needSummary && !st.test.rows) { say('Choose which summary per ' + unitOne(st.subject) + ' to test first'); draw(); return; }   // (item 43, design 6.2)
    if (isOne(st.test.test) && !isFinite(st.test.mu === '' || st.test.mu == null ? NaN : +st.test.mu)) { say('Type the value to compare with first'); draw(); return; }   // (item 87, round 4)
    if ((C.order.length < 2 && !isOne(st.test.test)) || !C.results || !C.results.all) { say('Tests need at least two groups with values'); draw(); return; }
    W.stale = false;
    if (!A.shown[key]) { await logResult(st, C, ''); await saveA(); }
    draw();
    syncPlots('results shown');
  }
  async function logResult(st, C, where, extra) {   // one entry per distinct result, the first time it is shown (in the workspace or in a figure)
    const A = W.A, key = resultKey(A, st);
    if (A.shown[key]) return A.shown[key];
    await commitSetup(W);
    const k = C.order, lostTxt = k.map((g, i) => g + ' ' + C.lost[i]).join(', ');
    const e = await addEntry(A, 'test', testName(st.test.test) + (isLm(st.test.test) ? (st.test.test === 'anova2' ? ' of ' + st.group + ' and ' + st.test.by + ' with their interaction, type ' + (st.test.ss === 'II' ? 'II' : 'III') + ' sums of squares' : ' of ' + st.group + ' adjusted for ' + st.test.by) : isOne(st.test.test) ? ', against the value ' + fmt(+st.test.mu) + (k.length > 1 ? ' in each of the ' + k.length + ' groups, correction: ' + corrName(st.test) : '') : ', comparisons: ' + (k.length > 2 ? (st.test.compare === 'control' ? 'each with ' + k[0] : 'all pairs') : 'the one pair') + ', correction: ' + corrName(st.test)) + '; exclusions in force: rule ' + ruleText(st.rule) + ', ' + (st.hand || []).length + ' by hand (lost per group: ' + lostTxt + ')' + (where ? '; first shown ' + where : '') + (extra ? '; ' + extra : ''),
      { key, setup: setupOf(st), test: clone(st.test), rule: st.rule || null, hand: (st.hand || []).map(h => h.row), result: { all: summarize(C.results.all, k), kept: summarize(C.results.kept, k) } });
    A.shown[key] = e.n;
    return e.n;
  }
  function corrName(t) { if (isLm(t.test)) return 'none (one F test per term)'; if (t.test === 'anova' || t.test === 'welchanova') return 'by the post hoc test itself (' + (t.test === 'anova' ? 'Tukey' : 'Games–Howell') + ')'; const c = CORR.find(x => x[0] === t.correct); return c ? c[1] : t.correct; }

  /* ---------- drawing the workspace ---------- */
  function draw() { if (W) api.ui.redraw(root, () => keepFocus(drawSet)); }   // (item 75) the page, the panes and the table keep their scroll
  function drawSet() {
    const A = W.A, st = A.state, C = compute(W.set.T, st), T = C.T, box = el('div', { class: 'dw', 'data-set': W.name });
    const sc = (root.querySelector('.dw-tw') || {}).scrollTop || 0;
    root.textContent = ''; root.appendChild(box);
    W.rel = { xt: xtOf(T, st), xy: xyOf(T, st), tr: st.shape === 'wide' ? null : traceOf(T, st), cal: calOf(T, st), dr: doseOf(T, st), sp: specOf(T, st), mt: matOf(T, st) };
    const v = A.versions[A.versions.length - 1];
    const fi = el('input', { type: 'file', accept: '.csv,.tsv,.txt,.xlsx', hidden: true, 'aria-label': 'A corrected file' });
    fi.onchange = async () => { const f = fi.files && fi.files[0]; fi.value = ''; if (f) prepareImport(f.name, await f.arrayBuffer()); };
    box.appendChild(el('div', { class: 'dw-bar' }, [
      btn('← All data sets', () => showList(), { 'data-do': 'list' }),
      el('h2', { text: W.name }),
      el('span', { class: 'dw-chip', title: 'SHA-256 of the stored file: ' + v.stored.sha256 + '\nSHA-256 of the values: ' + v.values.sha256, text: 'v' + v.v + ' · ' + W.set.T.n + ' rows · SHA-256 ' + v.stored.sha256.slice(0, 8) + '…' + v.stored.sha256.slice(-4) }),
      st.shape === 'wide' ? null : qualityChip(st),   // (item 70) the count of Things to check
      el('span', { class: 'dw-sp' }),
      btn(viewAll() ? 'Guided view' : 'All options…', () => setView(!viewAll()), { 'data-do': 'view', title: viewAll() ? 'Back to the data, the reading, the plot and the result' : 'The whole table, exclusions, computed columns, every test, the log and the versions' }),
      btn('Undo', undo, { disabled: !W.undo.length, title: W.undo.length ? 'Undo: ' + W.undo[W.undo.length - 1].label + ' (Ctrl+Z)' : 'Nothing to undo', 'data-do': 'undo' }),
      btn('Redo', redo, { disabled: !W.redo.length, title: 'Ctrl+Y', 'data-do': 'redo' }),
      fi, ...(viewAll() ? [btn('Import a corrected file…', () => fi.click(), { 'data-do': 'reimport', title: 'The one way to change values of a real data set: a corrected file becomes a new version, compared cell by cell before anything is written' }),
      btn('Make a test copy', makeCopy, { 'data-do': 'testcopy', title: 'A copy where values may be changed, marked amber everywhere; the data set itself never changes' }),
      btn('Export the log', exportLog, { 'data-do': 'export', title: 'The analysis log as a plain text file and as JSON' })] : [])
    ]));
    const all = viewAll();   // (item 87, round 3) the calm view unless All options was chosen in this browser
    if (all) box.appendChild(jumpBar());
    if (W.note) box.appendChild(el('p', { class: 'dw-flag', text: W.note }));
    if (W.re) box.appendChild(importForm());
    if (W.outside) box.appendChild(el('div', { class: 'dw-flag', 'data-warn': 'outside' }, [el('p', { text: W.outside }), W.outsideFrom ? el('div', { class: 'dw-row' }, [btn('Show the changes and put v' + W.outsideFrom + ' back…', () => putBack(W.outsideFrom), { 'data-do': 'putback' })]) : null]));
    if (W.broken) box.appendChild(el('p', { class: 'dw-warn', text: 'The log was changed outside SiliCoDraw at entry ' + W.broken + '. New entries are added after it; nothing is repaired.' }));
    if (W.damaged) box.appendChild(el('div', { class: 'dw-warn', 'data-warn': 'damaged' }, [
      el('p', { text: 'The analysis file of ' + W.name + ' (' + W.damaged.path + ') could not be read: ' + W.damaged.why + '. It is left exactly as it is: nothing is written to it. You can work here, but your steps are NOT kept until you choose.' }),
      el('div', { class: 'dw-row' }, [btn('Move the damaged file to the trash and keep a new log', damagedAside, { 'data-do': 'damaged-aside' })])]));
    if (W.trashed) box.appendChild(el('p', { class: 'dw-flag', text: W.trashed }));
    if (W.conflict) box.appendChild(el('div', { class: 'dw-warn', 'data-warn': 'conflict' }, [el('p', { text: W.conflict }), el('div', { class: 'dw-row' }, [btn('OK', () => { W.conflict = ''; draw(); }, { 'data-do': 'conflict-ok' })])]));
    for (const m of handMoved(T, st)) {
      const r = m.h.row;
      box.appendChild(el('div', { class: 'dw-warn', 'data-warn': 'moved', 'data-row-was': r }, [
        el('p', { text: 'Row ' + r + ' was excluded by hand when it held ' + (m.h.was || []).join(', ') + '. The file changed outside SiliCoDraw: row ' + r + (m.now ? ' now holds ' + m.now.join(', ') : ' is gone') + '. The exclusion still applies to row ' + r + ' until you choose.' + (m.match ? ' Row ' + m.match + ' holds the values it was made for.' : m.several ? ' Several rows hold those values.' : ' No row holds those values now.') }),
        el('div', { class: 'dw-row' }, [
          m.match ? btn('Move it to row ' + m.match, () => handFix(r, 'move', m.match), { 'data-do': 'hand-move' }) : null,
          m.now ? btn('Keep it on row ' + r, () => handFix(r, 'keep'), { 'data-do': 'hand-keep' }) : null,
          btn('Include row ' + r + ' again', () => includeAgain(r), { 'data-do': 'hand-drop' })])]));
    }

    if (!all) { box.appendChild(calmView(T, st, C)); return; }
    const grid = el('div', { class: 'dw-grid' }), c1 = el('div', { class: 'dw-col' }), c2 = el('div', { class: 'dw-col' });
    grid.appendChild(c1); grid.appendChild(c2); box.appendChild(grid);
    c1.appendChild(tablePanel(T, st, C));
    if (W.guide) c2.appendChild(guideBlock());   // (item 87, round 2) the questions, above everything they change
    if (st.shape !== 'wide') c2.appendChild(qualityPanel(T, st, C));   // (item 70)
    c2.appendChild(setupPanel(T, st, C));
    c2.appendChild(columnsPanel(T, st, C));
    c2.appendChild(rulePanel(T, st, C));
    c2.appendChild(groupsPanel(st, C));
    { const ru = repeatedUnit(C.T, st); if (ru) { c2.appendChild(el('div', { class: 'dw-flag', 'data-warn': 'repeated', role: 'note' }, [el('p', { text: repeatedText(ru) })])); logRepeated(W, ru); } }   // (item 43, phase 0) a warning, never a block; (phase 1) shown when no unit is set (the reading found none, or the user said each row is independent)
    if (W.rel.xt) c2.appendChild(countsPanel(T, st, C, W.rel.xt));   // (2026-12-01) counts and two measurements, when the reading finds them or the user set them
    if (W.rel.tr) c2.appendChild(tracePanel(T, st, C, W.rel.tr));   // (item 78)
    if (W.rel.sp) c2.appendChild(specPanel(T, st, C, W.rel.sp));   // (item 78, slice 3)
    if (W.rel.mt) c2.appendChild(matPanel(T, st, C, W.rel.mt));
    else { const mo = matOffer(T, st); if (mo) c2.appendChild(mo); }   // (D24)
    if (W.rel.xy) c2.appendChild(xyPanel(T, st, C, W.rel.xy));
    if (W.rel.cal) c2.appendChild(calPanel(T, st, C, W.rel.cal));   // (item 78, slice 2)
    if (W.rel.dr) c2.appendChild(dosePanel(T, st, C, W.rel.dr));   // (item 87, round 4)
    { const tp = testsPanel(st, C), rb = readingBlock(st, C, 'tests'); if (rb) tp.insertBefore(rb, tp.children[1] || null); c2.appendChild(tp); }
    { const pp = plotPanel(st, C), rb = readingBlock(st, C, 'plot'); if (rb) pp.insertBefore(rb, pp.children[1] || null); c2.appendChild(pp); }
    c2.appendChild(logPanel());
    c2.appendChild(versionsPanel());
    const tw = root.querySelector('.dw-tw'); if (tw) tw.scrollTop = sc;
  }

  function tablePanel(T, st, C) {
    const reasonOf = row => C.ruleOut.has(row) ? 'rule' : C.hand.has(row) ? 'by hand' : '';
    const vrow = new Set(C.rows.map(r => r.row)); if (W.rel && (W.rel.xt || W.rel.xy)) for (const r of relRows(T, st)) vrow.add(r);
    const kids = [el('p', { class: 'muted', text: 'Values are read-only here: a real data set changes only by a new import (Import a corrected file…). Make a test copy to play with values.' + (T.wide ? ' Read as one column per group: each value is one row here, with its row in the file.' : '') })];
    { const tb = tidyBox(); if (tb) kids.unshift(tb); }   // (item 87, round 6)
    if (W.form) {
      const f = W.form, inp = el('input', { type: 'text', placeholder: 'Reason (may be left blank)', 'aria-label': 'Reason for the exclusion', value: f.reason || '' });
      inp.oninput = () => { f.reason = inp.value; };
      inp.onkeydown = e => { if (e.key === 'Enter') excludeHand(f.row, inp.value.trim()); };
      const n = resultsShown(W.A);
      kids.push(el('div', { class: 'dw-form', role: 'group', 'aria-label': 'Exclude by hand' }, [
        el('p', { text: 'Exclude row ' + f.row + ' by hand. It stays in the table, struck through, and is counted per group in every result.' + (n ? ' ' + n + ' test result' + (n === 1 ? ' has' : 's have') + ' been shown already: this exclusion will be flagged in the log.' : '') }),
        el('div', { class: 'dw-row' }, [inp, btn('Exclude', () => excludeHand(f.row, inp.value.trim()), { class: 'primary', 'data-do': 'exclude-ok' }), btn('Cancel', () => { W.form = null; draw(); })])
      ]));
      setTimeout(() => { try { inp.focus(); } catch (e) { /* none */ } }, 0);
    }
    const head = el('tr', null, [el('th', { class: 'dw-num', text: '#' })].concat(T.head.map((h, j) => { const c = T.cols[j]; return el('th', { class: (c.kind === 'number' ? 'dw-num' : '') + (c.computed ? ' dw-fx' : ''), text: (c.computed ? 'ƒ ' : '') + h, title: c.computed ? h + ' = ' + c.formula + ' (computed' + (c.missing ? ', ' + c.missing + ' missing' : '') + ')' : h + ' (' + c.kind + (c.missing ? ', ' + c.missing + ' missing' : '') + ')' }); }), [el('th', { text: 'excluded' }), el('th', { text: '' })]));
    const body = el('tbody'), cap = W.rowCap || ROW_CAP;
    for (let i = 0; i < Math.min(T.n, cap); i++) {
      const row = i + 1, why = reasonOf(row), tr = el('tr', { class: why ? 'dw-x' : '', 'data-row': row });
      tr.appendChild(el('td', { class: 'dw-num', text: row }));
      T.cols.forEach(c => tr.appendChild(c.computed ? el('td', { class: 'dw-num dw-fx', text: isFinite(c.num[i]) ? fmt(c.num[i]) : '', title: isFinite(c.num[i]) ? String(c.num[i]) : 'missing' }) : el('td', { class: c.kind === 'number' ? 'dw-num' : '', text: c.raw[i] })));
      tr.appendChild(el('td', { class: 'dw-why', text: why === 'rule' ? 'rule' + (C.hand.has(row) ? ', by hand' : '') : why }));
      tr.appendChild(el('td', { class: 'dw-act' }, C.hand.has(row) ? btn('Include again', () => includeAgain(row), { 'data-do': 'include' }) : vrow.has(row) ? btn('Exclude…', () => { W.form = { row, reason: '' }; draw(); }, { 'data-do': 'exclude', 'aria-label': 'Exclude row ' + row + ' by hand' }) : null));
      body.appendChild(tr);
    }
    kids.push(el('div', { class: 'dw-tw', tabindex: '0', 'aria-label': 'The table, read-only' }, [el('table', { class: 'dw-t' }, [el('thead', null, [head]), body])]));
    if (T.n > cap) kids.push(el('div', { class: 'dw-row' }, [el('span', { class: 'muted', text: 'The first ' + cap + ' of ' + T.n + ' rows are shown; the analysis uses all of them.' }), btn('Show ' + Math.min(ROW_CAP, T.n - cap) + ' more rows', () => { W.rowCap = cap + ROW_CAP; draw(); }, { 'data-do': 'more-rows' })]));
    return panel('Table', kids, '', 'table');
  }

  function pairedState(S, use) {   // (item 87, round 1) the paired reading: the given columns (else every column of numbers) are the conditions; an id column names the subjects
    const num = S.cols.filter(c => !c.computed && (c.kind === 'number' || c.kind === 'bin')), wc = (use && use.length >= 2 ? use : num.map(c => c.name)).slice(0, 12);
    const idc = S.cols.find(c => !wc.includes(c.name) && (/^(id|subject|subject[_ ]?id|participant|participant[_ ]?id|patient|patient[_ ]?id|animal|mouse|worm|sample|sample[_ ]?id|donor|individual)$/i.test(c.name) || (c.kind === 'text' && new Set(c.raw.map(v => String(v).trim())).size === S.n)));
    return { shape: 'paired', wcols: wc, pid: idc ? idc.name : '', group: 'condition', value: 'value', subject: 'subject' };
  }
  function setupPanel(T, st, C) {
    const S = W.set.T, wide = st.shape === 'wide';
    const all = T.head.filter(h => !(T.cols[T.head.indexOf(h)] || {}).computed).map(h => [h, h]), num = T.cols.filter(c => c.kind === 'number' || c.kind === 'bin' || c.computed).map(c => [c.name, (c.computed ? 'ƒ ' : '') + c.name]);
    const set = (k, label) => v => { act('setup', label + ': ' + (v || 'none'), s => { s[k] = v; }); saveA(); draw(); };
    const layout = sel([['long', 'a group column and a value column'], ['wide', 'one column per group'], ['paired', 'one column per condition, each row one subject (paired)']], wide ? 'wide' : st.shape === 'paired' ? 'paired' : 'long', v => setLayout(v), 'Layout');
    const kids = [el('div', { class: 'dw-row' }, [el('label', null, ['Read the table as', layout]), W.guide ? null : btn('Not sure? Answer a few questions…', guideOpen, { 'data-do': 'guide', title: 'Short questions about what the table holds; each answer rules readings out until one is left. Nothing changes until you use the reading.' })])];
    if (wide) {
      const nums = S.cols.filter(c => c.kind === 'number' || c.kind === 'bin');
      kids.push(el('div', { class: 'dw-row', role: 'group', 'aria-label': 'Columns that are groups' }, [el('span', { class: 'muted', text: 'Groups:' })].concat(nums.map(c => {
        const cb = el('input', { type: 'checkbox', 'aria-label': 'Group ' + c.name }); cb.checked = (st.wcols || []).includes(c.name);
        cb.onchange = () => { act('setup', (cb.checked ? 'group column ' : 'no group column ') + c.name, s => { const L = (s.wcols || []).filter(x => x !== c.name); if (cb.checked) L.push(c.name); s.wcols = S.head.filter(h => L.includes(h)); }); saveA(); draw(); };
        return el('label', null, [cb, c.name]);
      }))));
      const vals = [['value', 'value (as read)']].concat(num.filter(x => (T.cols[T.head.indexOf(x[0])] || {}).computed));
      if (vals.length > 1) kids.push(el('div', { class: 'dw-row' }, [el('label', null, ['Values', sel(vals, st.value, set('value', 'value column'), 'Value column')])]));
    } else {
      const role = k => v => setRole(k, v);   // (item 43: each role of the reading is changeable here; Unit "none" = each row is independent)
      const tOpts = [['', 'none']].concat(T.cols.filter(c => !c.computed && (c.kind === 'number' || c.kind === 'bin' || c.kind === 'date')).map(c => [c.name, c.name]));
      kids.push(el('div', { class: 'dw-row' }, [
        el('label', null, ['Group column', sel(all, st.group, role('group'), 'Group column')]),
        el('label', null, ['Values', sel(num.length ? num : all, st.value, role('value'), 'Value column')]),
        el('label', { title: 'The independent unit that may repeat over rows (a participant, an animal, a plate): n counts these' }, ['Unit', sel([['', 'none: each row is independent']].concat(all), st.subject || '', role('subject'), 'Subject column')]),
        el('label', { title: 'An ordered step: week, day, visit, a date' }, ['Time', sel(tOpts, timeOf(st), role('time'), 'Time column')]),
        (() => { const ev = T.cols.filter(c => !c.computed && (c.kind === 'number' || c.kind === 'bin') && c.num.some(v => v === 0 || v === 1) && c.num.every(v => !isFinite(v) || v === 0 || v === 1)); const cur = (st.roles || {}).event || '';   // (item 43, phase 2: survival rows)
          return ev.length || cur ? el('label', { title: 'Survival: a column of 0 and 1 (1 = died, 0 = censored; a column named censored or alive the other way round), with Values as the time to it' }, ['Event', sel([['', 'none']].concat(ev.map(c => [c.name, c.name])), cur, role('event'), 'Event column')]) : null; })()
      ]));
      const rb = readingBlock(st, C, 'groups'); if (rb) kids.unshift(rb);
    }
    { const jm = st.shape !== 'wide' && joinMap(T, Object.assign({}, st, { joinCase: true }));   // (item 87, round 1) shown only when some names differ only in case or spaces
      if (jm) { const cb = el('input', { type: 'checkbox', 'data-join-case': '1' }); cb.checked = st.joinCase === true;
        cb.onchange = () => { act('setup', (cb.checked ? 'join' : 'keep apart') + ' group names that differ only in letter case or spaces', s => { s.joinCase = cb.checked; }); saveA(); draw(); };
        kids.push(el('div', { class: 'dw-row' }, [el('label', { title: 'The file is unchanged; this is a reading setting, logged with the next result' }, [cb, 'Join group names that differ only in letter case or spaces (' + jm.sets.slice(0, 3).map(L => L.map(x => '“' + x + '”').join(' = ')).join('; ') + ')'])])); } }
    // the groups themselves, with their n (usability round 2026-11-27: before, this panel showed only the column choices)
    if (C.order.length) kids.push(el('div', { class: 'dw-groups', role: 'list', 'aria-label': C.order.length + ' groups found' }, [el('span', { class: 'muted', text: C.order.length + (C.order.length === 1 ? ' group:' : ' groups:') })].concat(C.order.slice(0, 40).map((g, i) => {
      const nA = C.describeAll[i].n, nK = C.describeKept[i].n, uu = C.sumAll ? ' ' + unitsWord(st.subject) : '', rw = C.sumAll ? ' · ' + nf(C.rowsN[i]) + ' rows' + (C.rowsKeptN[i] !== C.rowsN[i] ? ' (' + nf(C.rowsKeptN[i]) + ' kept)' : '') : '';   // (item 43: n counts units; rows as extra)
      return el('span', { class: 'dw-chip', role: 'listitem', 'data-group': g, title: g + ': ' + nA + (uu || (nA === 1 ? ' value' : ' values')) + (nK !== nA ? ', ' + nK + ' kept after the exclusions' : '') + (C.sumAll ? '; ' + nf(C.rowsN[i]) + ' rows' : '') }, [el('b', { text: g }), 'n = ' + nA + uu + (nK !== nA ? ' (' + nK + ' kept)' : '') + rw]);
    })).concat(C.order.length > 40 ? [el('span', { class: 'muted', text: 'and ' + (C.order.length - 40) + ' more' })] : [])));
    if (W.set.T.n && !C.order.length) kids.push(el('p', { class: 'dw-flag', text: wide ? 'Tick at least one column of numbers as a group.' : (!T.head.includes(st.group) || !T.head.includes(st.value) ? 'Choose a group column and a value column: ' + [st.group, st.value].filter(x => x && !T.head.includes(x)).map(x => '“' + x + '”').join(' and ') + ' is not in this version of the table.' : 'No row has both a group and a number in the value column.') }));
    const looksWide = !wide && S.n && ED().data.dtGuess(S).shape === 'wide';
    if (looksWide) kids.push(el('p', { class: 'dw-flag', text: 'This table looks like one column per group. Choose “one column per group” above to compare its columns.' }));
    kids.push(el('p', { class: 'muted', text: 'A change here is written into the log only when the first result that uses it is shown; a change undone before that leaves no entry.' }));
    return panel('Groups', kids, '', 'groups');
  }
  async function setLayout(v) {
    const st = W.A.state, S = W.set.T;
    if (v === (st.shape === 'wide' || st.shape === 'paired' ? st.shape : 'long')) return;
    const nh = (st.hand || []).length;
    if (nh && !(await ED().ui.askYes('Change how the table is read?', nh + ' row' + (nh === 1 ? ' was' : 's were') + ' excluded by hand in the current layout. Rows are numbered differently in the other one, so ' + (nh === 1 ? 'this exclusion is' : 'these exclusions are') + ' removed, and the log says so.', 'Change it'))) { draw(); return; }
    if (nh) { const n = resultsShown(W.A); await addEntry(W.A, 'removed', 'hand exclusions of rows ' + st.hand.map(h => h.row).join(', ') + ' removed by a change of layout; ' + n + ' test result' + (n === 1 ? ' had' : 's had') + ' been shown', { rows: st.hand.map(h => h.row), shownBefore: n }); }
    act('setup', v === 'wide' ? 'read as one column per group' : v === 'paired' ? 'read as one column per condition, each row one subject (paired)' : 'read as a group column and a value column', s => {
      s.hand = [];
      if (v === 'paired') { delete s.wcols; Object.assign(s, pairedState(S, (prePostOf(S) ? [prePostOf(S).pre, prePostOf(S).post] : null))); s.roles = Object.assign({}, s.roles || {}, { unit: 'subject', group: 'condition', value: 'value', time: '', by: 'user' }); }
      else if (v === 'wide') { delete s.pid; Object.assign(s, wideState(S)); }
      else { const g = ED().data.dtGuess(S); delete s.shape; delete s.wcols; delete s.pid; s.group = g.shape === 'long' ? g.x : (S.cols.find(c => c.kind === 'text') || {}).name || ''; s.value = g.shape === 'long' ? g.y : (S.cols.find(c => c.kind === 'number') || {}).name || ''; s.subject = ''; }
    }, { logged: nh > 0 });
    await saveA(); draw();
  }

  const fRef = n => /^[A-Za-z_][A-Za-z0-9_.]*$/.test(n) && !['and', 'or', 'not', 'all'].includes(n.toLowerCase()) && !F_ALL.includes(n.toLowerCase()) ? n : '[' + n + ']';
  function columnsPanel(T, st, C) {
    const cols = st.cols || [], d = W.colDraft || (W.colDraft = { name: '', formula: '', err: '' }), v = st.value && T.head.includes(st.value) ? fRef(st.value) : 'value';
    const g = st.shape === 'wide' ? 'group' : st.group, groups = C.order;
    const kids = [];
    for (const c of cols) {
      const bad = C.AN.bad[c.name], errs = C.AN.errs[c.name], col = T.cols.find(x => x.computed && x.name === c.name);
      kids.push(el('div', { class: 'dw-colrow', 'data-col': c.name }, [
        el('span', { class: 'dw-mono', text: 'ƒ ' + c.name + ' = ' + c.formula }),
        el('span', { class: 'dw-sp' }),
        btn('Remove', () => { act('setup', 'computed column ' + c.name + ' removed', s => { s.cols = (s.cols || []).filter(x => x.name !== c.name); if (s.value === c.name) s.value = st.shape === 'wide' ? 'value' : (W.set.T.cols.find(x => x.kind === 'number') || {}).name || ''; }); saveA(); draw(); }, { 'data-do': 'col-remove', 'aria-label': 'Remove the computed column ' + c.name })
      ]));
      if (bad) kids.push(el('p', { class: 'dw-warn', text: c.name + ' is not computed: ' + bad }));
      else if (errs) kids.push(el('p', { class: 'dw-flag', text: Object.entries(errs).map(([why, n]) => n + (n === 1 ? ' row' : ' rows') + ': ' + why).join('; ') + ' (left missing, never 0)' }));
      else if (col && col.missing) kids.push(el('p', { class: 'muted', text: col.missing + ' missing (a missing input gives a missing result)' }));
    }
    if (!cols.length) kids.push(el('p', { class: 'muted', text: 'No computed columns yet. A computed column is a step on top of the file (a transform, a ratio, a percent of control), never a change to it.' }));
    const name = el('input', { type: 'text', value: d.name, 'aria-label': 'Name of the new column', placeholder: 'name, e.g. log_value', style: 'width:150px' });
    const form = el('input', { type: 'text', value: d.formula, 'aria-label': 'Formula', placeholder: 'formula, e.g. log10(' + v + ')', style: 'flex:1;min-width:180px' });
    name.oninput = () => { d.name = name.value; }; form.oninput = () => { d.formula = form.value; };
    const add = () => {
      const nm = d.name.trim(), fm = d.formula.trim();
      d.err = '';
      if (!nm) d.err = 'Give the column a name.';
      else if (nm.length > 80) d.err = 'A name has at most 80 characters.';
      else if (T.head.includes(nm)) d.err = 'There is a column “' + nm + '” already.';
      else if (cols.length >= COL_CAP) d.err = 'At most ' + COL_CAP + ' computed columns.';
      else try { fParse(fm, T.head); } catch (e) { d.err = e.message; }
      if (d.err) { draw(); return; }
      act('setup', 'computed column ' + nm, s => { s.cols = (s.cols || []).concat([{ name: nm, formula: fm }]); });
      W.colDraft = null; saveA(); draw(); say('Added the computed column ' + nm);
    };
    form.onkeydown = e => { if (e.key === 'Enter') add(); };
    const presets = [['', 'quick formulas…'], ['log10', 'log10 of ' + v], ['ln', 'ln of ' + v], ['log2', 'log2 of ' + v], ['z', 'z-score within each group']].concat(groups.slice(0, 12).map(x => ['pct:' + x, 'percent of the mean of ' + x]));
    const pre = sel(presets, '', k => {
      if (!k) return;
      if (k === 'z') { d.name = 'z_' + (st.value || 'value').replace(/[^A-Za-z0-9]+/g, '_'); d.formula = '(' + v + ' - mean(' + v + ')) / sd(' + v + ')'; }
      else if (k.startsWith('pct:')) { const gr = k.slice(4); d.name = 'pct_of_' + gr.replace(/[^A-Za-z0-9]+/g, '_'); d.formula = '100 * ' + v + ' / mean(' + v + ', ' + fRef(g) + ' == "' + gr.replace(/"/g, '') + '")'; }
      else { d.name = k + '_' + (st.value || 'value').replace(/[^A-Za-z0-9]+/g, '_'); d.formula = k + '(' + v + ')'; }
      draw();
    }, 'Quick formulas');
    kids.push(el('div', { class: 'dw-row' }, [name, el('span', { text: '=' }), form, btn('Add', add, { class: 'primary', 'data-do': 'col-add' })]));
    kids.push(el('div', { class: 'dw-row' }, [pre]));
    if (d.err) kids.push(el('p', { class: 'dw-warn', 'data-err': 'formula', text: d.err }));
    kids.push(el('p', { class: 'muted', text: 'Column names as they are (a header with spaces or signs in [square brackets]); + − * / ^; ln, log10, log2, exp, sqrt, abs, round(x, 1), min, max, if(a > 1, 1, 0), isna(x); and, or, not; within each group: mean(x), median(x), sd(x), n(x), sum(x), min_of(x), max_of(x); mean(x, all) for the whole table, mean(x, ' + fRef(g || 'group') + ' == "N2") for one group. Aggregates use every row, before exclusions. A new column goes into the log when the first result that uses it is shown.' }));
    return panel('Computed columns', kids, '', 'columns');
  }

  function rulePanel(T, st, C) {
    const R = st.rule, others = T.head.filter(h => h !== st.value);
    const draft = W.ruleDraft || (W.ruleDraft = { kind: R ? R.kind : 'tukey', k: R && R.k ? R.k : 1.5, col: R && R.col || others[0] || '', op: R && R.op || '==', value: R && R.value != null ? String(R.value) : '', why: R && R.why || '' });
    const kinds = [['criterion', 'Criterion on another column'], ['cut', 'A cut on the measured value'], ['tukey', 'Tukey’s fences (IQR)'], ['mad', 'Modified z-score (median, MAD)']];
    const fields = el('div', { class: 'dw-row' }), redraw = () => { fields.textContent = ''; fill(); };
    function fill() {
      fields.appendChild(sel(kinds, draft.kind, v => { draft.kind = v; redraw(); }, 'Kind of rule'));
      if (draft.kind === 'criterion') {
        fields.appendChild(sel(others.map(h => [h, h]), draft.col, v => { draft.col = v; }, 'Column'));
        fields.appendChild(sel(OPS.map(o => [o, o]), draft.op, v => { draft.op = v; }, 'Comparison'));
        const vi = el('input', { type: 'text', value: draft.value, 'aria-label': 'Value', placeholder: 'yes' }); vi.oninput = () => { draft.value = vi.value; }; fields.appendChild(vi);
      } else if (draft.kind === 'cut') {
        fields.appendChild(el('span', { text: st.value }));
        fields.appendChild(sel(OPS.filter(o => o !== '==' && o !== '!=').map(o => [o, o]), draft.op === '==' || draft.op === '!=' ? '>' : draft.op, v => { draft.op = v; }, 'Comparison'));
        if (draft.op === '==' || draft.op === '!=') draft.op = '>';
        const vi = el('input', { type: 'number', value: draft.value, 'aria-label': 'Limit', step: 'any' }); vi.oninput = () => { draft.value = vi.value; }; fields.appendChild(vi);
        const wi = el('input', { type: 'text', value: draft.why, 'aria-label': 'Why', placeholder: 'why (may be left blank)' }); wi.oninput = () => { draft.why = wi.value; }; fields.appendChild(wi);
      } else if (draft.kind === 'tukey') {
        fields.appendChild(sel([['1.5', 'k = 1.5'], ['3', 'k = 3']], String(draft.k), v => { draft.k = +v; }, 'k'));
      }
      fields.appendChild(btn(R ? 'Change the rule' : 'Apply this rule', () => {
        const d = draft, r = d.kind === 'criterion' ? { kind: 'criterion', col: d.col, op: d.op, value: d.value } : d.kind === 'cut' ? { kind: 'cut', op: d.op, value: +d.value, why: d.why } : d.kind === 'tukey' ? { kind: 'tukey', k: +d.k } : { kind: 'mad' };
        if (r.kind === 'cut' && !isFinite(r.value)) { say('Type the limit first'); return; }
        if (r.kind === 'criterion' && !r.col) { say('Choose a column'); return; }
        setRule(r);
      }, { class: 'primary', 'data-do': 'rule-apply' }));
      if (R) fields.appendChild(btn('No rule', () => setRule(null), { 'data-do': 'rule-none' }));
    }
    fill();
    const assume = {
      criterion: 'Excludes the rows where another column meets the condition. Meant for a criterion recorded independently of the outcome, such as a plate marked contaminated before anything was measured.',
      cut: 'A cut on the measured value itself: allowed, and flagged in the log as a cut on the outcome. Values beyond a detection limit may be better treated as censored than dropped (to check in the statistics literature).',
      tukey: 'Outside Q1 − k × IQR or Q3 + k × IQR within each group (quartiles by linear interpolation, as R’s type 7 and NumPy). The fences assume no distribution; with few values the quartiles themselves are unstable.',
      mad: '|0.6745 × (x − median) / MAD| over 3.5 within each group (after Iglewicz and Hoaglin, 1993; the constants are still to be checked against that book). When MAD is 0, nothing is excluded.'
    }[draft.kind];
    const kids = [
      el('p', null, [el('b', { text: 'In force: ' }), ruleText(R)]),
      el('p', { class: 'muted', text: 'One rule for every group alike. Choosing it applies it at once and writes it into the log, also when undone later.' }),
      fields, el('p', { class: 'muted', text: assume })
    ];
    if (R) {
      kids.push(el('p', { text: 'Excluded by the rule: ' + C.order.map(g => g + ' ' + C.rows.filter(r => r.group === g && C.ruleOut.has(r.row)).length).join(', ') }));
      if (R.kind === 'mad') for (const g of C.order) { const x = C.rows.filter(r => r.group === g).map(r => r.value), S = ED().stats.STATS, m = S.quantile(x, .5); if (S.quantile(x.map(v => Math.abs(v - m)), .5) === 0) kids.push(el('p', { class: 'dw-flag', text: 'In ' + g + ' more than half the values are equal (MAD = 0): the rule excludes nothing there.' })); }
      if ((R.kind === 'tukey' || R.kind === 'mad') && C.S && C.S.unit && C.S.kind !== 'onerow') kids.push(el('p', { class: 'dw-flag', 'data-why': 'rule-rows', text: 'This rule is worked out over all rows of a group: with ' + unitsWord(st.subject) + ' measured ' + (C.S.kind === 'repeated' ? 'over time it pools every ' + C.S.time + ', so a trend over time alone can make early or late values look like outliers,' : 'several times') + ' and a ' + unitOne(st.subject) + ' with more rows weighs more. Applying it to each ' + unitOne(st.subject) + '’s summary instead is not built yet.' }));   // (item 43: the design's item 3, left for phase 2; said)
      const small = C.order.filter((g, i) => C.describeAll[i].n < SMALL_N);
      if (small.length && (R.kind === 'tukey' || R.kind === 'mad')) kids.push(el('p', { class: 'dw-flag', text: 'Small groups (' + small.join(', ') + ': under ' + SMALL_N + ' values): an outlier rule decides on very few values here. The threshold of ' + SMALL_N + ' is a placeholder still to check with the statistics literature.' }));
    }
    const hb = (st.hand || []).length;
    kids.push(el('p', { class: 'muted', text: hb ? hb + ' row' + (hb === 1 ? '' : 's') + ' excluded by hand (Exclude… on a row of the table).' : 'Rows can also be excluded by hand: Exclude… on a row of the table.' }));
    return panel('Exclusions', kids, '', 'rule');
  }

  function descTable(caption, order, D, lost) {
    const th = t => el('th', { text: t });
    return el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d' }, [el('caption', { text: caption }),
      el('thead', null, [el('tr', null, ['group', 'n', 'mean', 'SD', 'SEM', 'median', 'Q1–Q3', 'min–max'].concat(lost ? ['lost'] : []).map(th))]),
      el('tbody', null, order.map((g, i) => { const d = D[i]; return el('tr', { 'data-g': g }, [el('td', { text: g, title: g }), el('td', { text: d.n }), el('td', { text: fmt(d.mean) }), el('td', { text: fmt(d.sd) }), el('td', { text: fmt(d.sem) }), el('td', { text: fmt(d.median) }), el('td', { text: d.n ? fmt(d.q1) + '–' + fmt(d.q3) : '—' }), el('td', { text: d.n ? fmt(d.min) + '–' + fmt(d.max) : '—' })].concat(lost ? [el('td', { text: lost[i] })] : [])); }))])]);
  }
  const exText = (st, C) => 'rule: ' + (st.rule ? ruleText(st.rule) : 'none') + '; plus ' + C.hand.size + ' by hand';

  function groupsPanel(st, C) {
    if (!C.order.length) return panel('Descriptive statistics', [el('p', { class: 'muted', text: 'Choose a group column and a value column of numbers.' })], '', 'desc');
    if (C.surv && C.km) {   // (item 43, phase 2) survival rows: Kaplan–Meier medians, never the mean of times that include censored animals
      const L = d => C.order.map((g, i) => Object.assign({ name: g }, d[i]));
      return panel('Descriptive statistics', [api.ui.statsNote(), el('div', { class: 'dw-two' }, [kmTable('All data', L(C.km.all)), kmTable('Exclusions in force (' + exText(st, C) + ')', L(C.km.kept))]),
        el('p', { class: 'muted', 'data-desc-unit': 'survival', text: 'Median survival from the Kaplan–Meier curve: the first time at which half or fewer are still alive; its 95% interval from the curve’s pointwise interval (log(−log) scale). “Not reached”: the curve or its limit stays above one half. The mean and SD of the times are not shown: censored animals would pull them down. Descriptives are not test results: they write nothing into the log.' })], '', 'desc');
    }
    // (item 43) with a unit: one number per unit (n = units): its mean; for repeated measures over time the summary chosen under Tests (its mean until one is chosen)
    const S = C.S, per = C.sumAll ? 'One number per ' + unitOne(st.subject) + ': ' + (S.kind === 'repeated' ? (sumOf(st) ? 'its ' + sumWord(sumOf(st)) : 'its mean over all its rows, until you choose the summary to test under Tests') : 'the mean of its rows') + '; n counts ' + unitsWord(st.subject) + '. ' : '';
    return panel('Descriptive statistics', [
      el('div', { class: 'dw-two' }, [descTable('All data', C.order, C.describeAll), descTable('Exclusions in force (' + exText(st, C) + ')', C.order, C.describeKept, C.lost)]),
      el('p', { class: 'muted', 'data-desc-unit': C.sumAll ? 'unit' : 'rows', text: per + 'Descriptives are not test results: they write nothing into the log. Rows with a missing group or value are left out and counted, never read as 0.' })
    ], '', 'desc');
  }

  /* ---------- the reading shown (design 3.4): one plain sentence at the head of the Groups, Tests and Plot panels, each role changeable ---------- */
  const nf = v => Number(v).toLocaleString('en-US');
  const dayIso = d => { try { return new Date(d * 864e5).toISOString().slice(0, 10); } catch (e) { return String(d); } };
  function timeAdj(t) { const w = rdWords(t), L = w[w.length - 1] || ''; return /^weeks?$/.test(L) ? 'weekly ' : /^days?$/.test(L) ? 'daily ' : /^months?$/.test(L) ? 'monthly ' : /^(hours?|h)$/.test(L) ? 'hourly ' : ''; }
  function readingText(st, C) {
    const S = C.S; if (!S || !C.order.length) return '';
    const one = unitOne(S.unit), many = unitsWord(S.unit), G = S.groups, tc = S.time ? C.T.cols.find(c => c.name === S.time) : null;
    const gTxt = G.length + (G.length === 1 ? ' group' : ' groups') + ' (' + G.slice(0, 6).map(g => g.name + ' ' + nf(g.units)).join(', ') + (G.length > 6 ? ', …' : '') + ')';
    const tv = v => tc && tc.kind === 'date' ? dayIso(v) : String(+v.toPrecision(10));
    let t;
    if (S.kind === 'repeated') t = (S.lo === S.hi ? nf(S.lo) : nf(S.lo) + ' to ' + nf(S.hi)) + ' ' + timeAdj(S.time) + 'measurements (' + S.time + ' ' + tv(S.times[0]) + '–' + tv(S.times[S.times.length - 1]) + ') of ' + nf(S.units) + ' ' + many + ' in ' + gTxt + '; ' + nf(S.rows) + ' rows' + (S.missing ? ' (' + nf(S.missing) + ' missing)' : '');
    else if (S.kind === 'crossed') t = nf(S.units) + ' ' + many + ', each measured ' + (G.length === 2 ? G[0].name + ' and ' + G[1].name : 'under ' + G.length + ' conditions (' + G.map(g => g.name).join(', ') + ')') + (S.time && S.times.length > 1 ? ', at ' + S.times.length + ' values of ' + S.time : '') + '; ' + nf(S.rows) + ' rows';
    else if (S.kind === 'replicates') t = nf(S.units) + ' ' + many + ' in ' + gTxt + ', ' + (S.lo === S.hi ? nf(S.lo) : nf(S.lo) + ' to ' + nf(S.hi)) + ' rows each; ' + nf(S.rows) + ' rows';
    else if (S.kind === 'survival') t = nf(S.rows) + ' survival times (' + st.value + ') in ' + gTxt + ', with ' + S.event + ' as the event: ' + nf(S.deaths) + ' died, ' + nf(S.censored) + ' censored (still alive or lost at their last time)' + (S.cluster ? '; the animals of ' + nf(S.clusters || 0) + ' ' + (unitsWord(S.cluster) === S.cluster ? S.cluster + ' values' : unitsWord(S.cluster)) + ' are pooled within each group' : '');
    else if (S.kind === 'timerows') t = nf(S.rows) + ' rows in ' + gTxt.replace(/ \(.*\)$/, '') + ' at ' + S.times.length + ' values of ' + S.time + '; no column repeats a unit, so each row counts as one unit';
    else t = nf(S.rows) + ' rows in ' + gTxt.replace(/ \(.*\)$/, '') + (S.unit ? ', one row per ' + one : (st.roles && st.roles.onePer ? ', one row per ' + (unitWord(st.roles.onePer) || st.roles.onePer) : '; each row counts as one independent unit'));
    if (S.mixed) t += '; ' + nf(S.mixed) + ' ' + many + ' appear in more than one group: check the group column';
    if (S.noUnit) t += '; ' + nf(S.noUnit) + ' rows have no ' + S.unit + ' and are left out of the counts per ' + one;
    const R = st.roles || {}, here = n => C.T.head.includes(n);
    const cov = (R.covariates || []).filter(here); if (cov.length && S.unit) t += '; ' + cov.join(', ') + (cov.length > 1 ? ' are properties' : ' is a property') + ' of each ' + one;
    const cal = (R.calendar || []).filter(here); if (cal.length) t += '; ' + cal.join(', ') + (cal.length > 1 ? ' are' : ' is') + ' kept as a calendar date';
    for (const d of (R.textdates || []).filter(d => here(d.col))) t += '; ' + d.col + ' holds dates written as text' + (d.ambiguous ? ', and whether the day or the month comes first cannot be told' : '') + ': not used as the time';
    const bat = (Array.isArray(R.batches) ? R.batches : []).filter(here); if (bat.length) t += '; each ' + bat.join(', ') + ' holds several groups: read as a batch, not used';
    const rn = (R.rowno || []).filter(here); if (rn.length) t += '; ' + rn.join(', ') + (rn.length > 1 ? ' are row numbers' : ' is a row number');
    { const tr = st.shape !== 'wide' && traceOf(C.T, st); if (tr) t += '; ' + traceSentence(tr).replace(/^A /, 'a ').replace(/\.$/, ''); }   // (item 78)
    { const sp = specOf(C.T, st), mt = !sp && matOf(C.T, st); if (sp) t += '; ' + specSentence(sp).replace(/^A /, 'a ').replace(/\.$/, ''); else if (mt) t += '; a matrix of ' + nf(mt.rows) + ' rows × ' + nf(mt.cols) + ' columns (row headers in ' + mt.rowName + ')'; }   // (item 78, slice 3)
    return t.charAt(0).toUpperCase() + t.slice(1) + '.';
  }
  function readingBlock(st, C, where) {
    if (st.shape === 'wide' || !C.S || !C.order.length) return null;
    const R = st.roles || {}, kids = [el('p', { class: 'dw-read-s', text: readingText(st, C) })];
    if (where === 'groups') { const ob = outcomeBlock(st, C); if (ob) kids.push(ob); }   // (item 70) what is taken as the outcome, and why
    if (where === 'groups') {
      for (const q of (R.asked || []).filter(q => (q.role === 'unit' ? st.subject : q.role === 'group' ? st.group : timeOf(st)) === q.col)) {
        kids.push(el('div', { class: 'dw-row', 'data-ask': q.role }, [el('span', { text: q.q }), btn(q.alt ? 'Yes, ' + q.col : (q.yes || 'Yes'), () => answerAsk(q, 'yes'), { 'data-do': 'ask-yes' }),
          btn(q.alt ? 'No, ' + q.alt : (q.no || 'No'), () => answerAsk(q, 'no'), { 'data-do': 'ask-no' })]));
      }
      if (W.planDiff) kids.push(el('p', { class: 'muted', 'data-plan-diff': '1', text: W.planDiff }));
      { const xt = W.rel && W.rel.xt;   // (2026-12-01) a table of counts: said where the groups are read
        if (xt && (xt.count === st.value || (xt.wcols || []).includes(st.value))) kids.push(el('p', { class: 'muted', 'data-why': 'counts-value', text: st.value + ' holds counts: Counts, below, compares them. Here each row’s ' + st.value + ' is read as one measurement.' })); }
      kids.push(el('p', { class: 'muted', text: 'This is SiliCoDraw’s reading of the table’s structure, a suggestion: change any role below (Unit “none” = each row is independent). ' + (R.by === 'user' ? 'You changed it.' : R.by === 'plan' ? 'Started from the linked plan.' : 'Read from the column names and values.') }));
    }
    return el('div', { class: 'dw-read', 'data-reading': where, role: 'note' }, kids);
  }
  // the roles step (design 3.4): {op: 'roles', unit, group, time, value, ..., by, asked, summary}; st.subject, st.group and st.value stay where every result reads them
  function rolesOf(R, st, by) {
    return { op: 'roles', unit: R.unit || '', group: R.group || st.group || '', time: R.time || '', value: R.value || st.value || '', value2: '', dose: '', event: R.event || '', ttime: R.ttime || '', censFlip: !!R.censFlip, cluster: R.cluster || '', count: '', batch: (R.batch || [])[0] || '', batches: (R.batch || []).slice(),
      covariates: (R.covariates || []).slice(), rowno: (R.rowno || []).slice(), ignore: [], calendar: (R.calendar || []).slice(), textdates: (R.textdates || []).slice(), onePer: R.onePer || '', by: by || 'reading', asked: (R.asked || []).slice(), summary: null, props: (R.props || []).slice() };
  }
  function applyReading(st, T, by) {   // a first reading of a table (also of an analysis made before the reading existed): never for a table read as one column per group
    if (!st || st.shape === 'wide' || !T || !T.n) return false;
    const R = readRoles(T);
    const keepSubject = st.roles === undefined && st.subject;   // (an analysis whose unit the user had set: theirs stays)
    if (R.group) st.group = R.group;
    if (R.value) st.value = R.value;
    st.roles = rolesOf(R, st, keepSubject ? 'user' : by);
    if (keepSubject) st.roles.unit = st.subject; else st.subject = R.unit || '';
    st.roles.unit = st.subject;
    return true;
  }
  const rolesMatter = st => !!(st && st.roles && st.shape !== 'wide' && (st.subject || timeOf(st) || survOn(st) || st.roles.by === 'user'));   // (a reading that adds nothing to today's, one row per unit and no time, is not logged)
  const rolesCore = st => { const r = st.roles || {}; return Object.assign({ unit: st.subject || '', group: st.group || '', time: r.time || '', value: st.value || '', covariates: r.covariates || [], by: r.by || 'reading' }, r.event ? { event: r.event } : {}); };
  async function setRole(k, v) {   // the user changes a role: unit (st.subject), time, group or value
    const A = W.A, unitish = k === 'subject' || k === 'time' || k === 'event', n = unitish ? resultsShown(A) : 0, st0 = A.state, label = { subject: 'unit', time: 'time', group: 'group column', value: 'value column', event: 'event (survival)' }[k] + ': ' + (v || 'none');
    act('setup', label, s => { if (k === 'event') { const w = rdWords(v), L = w[w.length - 1] || ''; s.roles = Object.assign({}, s.roles || rolesOf({}, s, 'user'), { event: v, ttime: v ? s.value : '', censFlip: !!v && RD_CENS.has(L) }); }
      else if (k === 'value' && s.roles && s.roles.event) { s.value = v; s.roles = Object.assign({}, s.roles, { ttime: v }); }
      else if (k === 'time') { s.roles = Object.assign({}, s.roles || rolesOf({}, s, 'user'), { time: v }); } else s[k] = v; if (s.roles) { s.roles = Object.assign({}, s.roles, { by: unitish ? 'user' : s.roles.by, unit: s.subject || '', group: s.group, value: s.value }); s.roles.asked = (s.roles.asked || []).filter(q => q.role !== (k === 'subject' ? 'unit' : k)); if (k === 'subject' && !v) s.roles.unitNo = st0.subject || ''; } }, { logged: n > 0 });
    if (n > 0) await logRoles(A, 'changed by you');   // (design 3.4: a change after results were shown is a roles entry with that count, as a rule change is)
    await saveA(); draw();
    if (unitish) syncPlots(label);   // (placed plots that count rows are flagged, never changed by it: syncPlots, placedFlag)
  }
  async function logRoles(A, how) {
    const st = A.state, n = resultsShown(A), C = compute(W.set.T, st);
    await addEntry(A, 'roles', 'reading of the table (' + how + '): ' + (readingText(st, C) || 'no groups yet') + ' Unit: ' + (st.subject || 'none (each row is independent)') + '; group: ' + st.group + '; time: ' + (timeOf(st) || 'none') + '; value: ' + st.value + (survOn(st) ? '; event: ' + st.roles.event : '') + '; ' + (n ? 'after ' + n + ' test result' + (n === 1 ? ' had' : 's had') + ' been shown' : 'before any test result was shown'),
      { roles: Object.assign({}, st.roles || {}, { unit: st.subject || '', group: st.group, value: st.value }), shownBefore: n, flagged: n > 0 });
    A.rolesLogged = canon(rolesCore(st));
  }
  async function answerAsk(q, how) {
    if (how === 'yes') { act('setup', 'reading confirmed: ' + q.role + ' ' + q.col, s => { if (s.roles) s.roles = Object.assign({}, s.roles, { by: 'user', asked: (s.roles.asked || []).filter(x => x !== q && !(x.role === q.role && x.col === q.col)) }); }); await saveA(); draw(); return; }
    const k = q.role === 'unit' ? 'subject' : q.role;
    let v = q.alt || '';
    if (!v && q.role === 'group') { const g = ED().data.dtGuess(W.set.T); v = g.shape === 'long' && g.x !== q.col ? g.x : ''; if (!v) { say('No other column fits the group: choose one under Groups'); return; } }
    await setRole(k, v);
  }
  async function setSummary(s) {   // design 6.2: which summary per unit is tested; logged like a rule, with the count of results shown before it
    const A = W.A, n = resultsShown(A), was = sumOf(A.state), u = unitOne(A.state.subject);
    act('rule', 'summary per ' + u + ': ' + (s ? sumWord(s) : 'none'), st => { st.roles = Object.assign({}, st.roles || rolesOf({}, st, 'user'), { summary: s || null }); }, { logged: true });
    await addEntry(A, 'summary', (was ? 'summary per ' + u + ' changed from “' + sumWord(was) + '” to “' + sumWord(s) + '”' : 'summary per ' + u + ': ' + sumWord(s)) + '; ' + (n ? 'chosen after ' + n + ' test result' + (n === 1 ? '' : 's') + ' had been shown (flagged)' : 'chosen before any test result was shown'), { summary: s, shownBefore: n, flagged: n > 0 || !!was });
    await saveA(); draw(); syncPlots('summary per ' + u + ' chosen');
  }
  async function runRowsAnyway(test, C) {   // design 6.2: a test that treats repeated rows as independent: one click, logged with the acknowledgment
    const A = W.A, st = A.state, S = C.S;
    act('setup', 'test on rows: ' + testName(test), s => { s.test = Object.assign({}, s.test, { test, rows: true }); });
    if (S.kind === 'survival') await addEntry(A, 'ack', 'Run anyway: ' + testName(test) + ' compares the survival times as plain numbers; ' + nf(S.censored) + ' censored animals are read as deaths', { ack: 'censoring ignored', test: clone(A.state.test) });
    else if (testOffer(st, C).kind === 'trials') await addEntry(A, 'ack', 'Run anyway: ' + testName(test) + ' treats each of the ' + nf(C.rows.length) + ' rows as one independent unit; the rows hold counts out of counts per day (or count) and group, so they are paired and their sizes differ', { ack: 'rows as independent', test: clone(A.state.test) });
    else await addEntry(A, 'ack', 'Run anyway: ' + testName(test) + ' treats the ' + nf(S.rows) + ' rows as independent; the reading says ' + nf(S.units) + ' ' + unitsWord(st.subject), { ack: 'rows as independent', test: clone(A.state.test) });
    await showResults();
  }
  const rowsNote = (st, C) => { const S = C.S; if (S && !S.unit && trialsOf(C.T) && testOffer(st, C).kind === 'trials') return 'Each row (counts out of counts for one day or count of one group) was treated as one independent unit; the pairing of the rows and the counts behind each rate were ignored.'; if (S && S.kind === 'survival') return 'The survival times were compared as plain numbers: censoring was ignored, so ' + nf(S.censored) + ' censored animals were read as deaths.'; return 'Rows were treated as independent, although each ' + unitOne(st.subject) + ' contributed ' + (S.lo === S.hi ? nf(S.lo) : nf(S.lo) + ' to ' + nf(S.hi)) + ' rows.'; };
  // which tests fit the structure (design 6): the main list, and those that treat repeated rows as independent (Other tests)
  function testOffer(st, C) {
    const S = C.S || { kind: 'onerow' }, k = C.order.length, multi = x => k > 2 || !['anova', 'welchanova', 'kruskal'].includes(x);
    const OMNI = ['welchanova', 'anova', 'kruskal'], indep = TESTS_OK.filter(x => x !== 'paired' && x !== 'wilcoxon').filter(multi).sort((x, y) => k > 2 ? (OMNI.includes(x) ? OMNI.indexOf(x) : 9) - (OMNI.includes(y) ? OMNI.indexOf(y) : 9) : 0), paired = ['paired', 'wilcoxon'];   // (item 87, round 1) 3+ groups: one test over all groups first (Welch's ANOVA, as Welch's t for two), the pairwise tests after
    { const vc = C.T.cols.find(c => c.name === st.value); if (st.shape !== 'wide' && !(vc && (vc.kind === 'number' || vc.kind === 'bin') && st.value !== st.group) && xtOf(C.T, st)) return { main: [], other: [], kind: 'counts', missing: 'The outcome is a category, not a number: the counts below compare the share of each outcome between the groups (chi-square, or Fisher’s exact test for a 2 × 2 table).' }; }   // (item 87, round 1)
    if (S.kind === 'survival') return { main: ['logrank'], other: indep, kind: 'survival' };
    if (k === 1) return { main: ['onesample', 'onewilcoxon'], other: [], kind: 'one' };   // (item 87, round 4) one group: against a stated value
    const ONE = Object.keys(ONE_T);   // (a test on the times themselves reads every censored animal as a death: Other tests, labeled)
    if (st.shape !== 'wide' && (!S.unit || S.kind === 'onerow' || S.kind === 'timerows')) {   // (item 70) counts out of counts per row: no test on the rows as units; answers on a scale: rank tests first
      const tr = trialsOf(C.T), g = st.group;
      if (tr && ([tr.rate, tr.succ, tr.trials].includes(st.value) || (st.cols || []).some(c => c.name === st.value && c.formula === fRef(tr.succ) + ' / ' + fRef(tr.trials)))) return { main: [], other: indep, kind: 'trials', missing: 'Each row is one ' + (timeOf(st) ? (rdWords(timeOf(st)).slice(-1)[0] === 'date' ? 'day' : timeOf(st)) : 'count') + ' of one ' + g + ', so a test here would count every row as one independent unit. The first comparison is the pooled table under Counts; to compare ' + st.value + ' in pairs, use “Compare … in pairs” under Groups.' };
      const OI = ordinalItems(C.T);
      if (OI && OI.items.includes(st.value)) { const f = k > 2 ? 'kruskal' : 'mannwhitney'; return { main: [f].concat(indep.filter(x => x !== f), ONE), other: [], kind: 'plain', hint: st.value + ' holds answers on a ' + OI.lo + '–' + OI.hi + ' scale (ordinal): ' + testName(f) + ' is listed first, as it compares ranks; a t test or ANOVA compares means, a common shortcut.' }; }
    }
    if (st.shape === 'wide' || !S.unit || S.kind === 'onerow' || S.kind === 'timerows') {   // (item 87, round 7) a second factor or a covariate: its model first
      const L = lmOffer(C.T, st, C.rows, S); if (!L) return { main: indep.concat(ONE), other: [], kind: 'plain' };
      return { main: [L.first].concat(indep, ONE, L.rest), other: [], kind: 'plain', lm: L, hint: L.first === 'anova2' ? L.factors[0] + ' also divides the values, in every group of ' + st.group + ': a two-way ANOVA tests both factors and whether the effect of one depends on the other. The tests on ' + st.group + ' alone follow.' : L.covs[0] + ' was measured on every value: ANCOVA compares the groups adjusted for it. The tests on ' + st.value + ' alone follow.' };
    }
    if (S.kind === 'crossed') return { main: k > 2 ? ['friedman'].concat(paired) : paired, other: [], kind: 'crossed' };
    return { main: S.kind === 'repeated' ? indep : indep.concat(ONE), other: indep, kind: S.kind === 'repeated' ? 'repeated' : 'replicates' };   // (a summary of each unit over time compares the groups; no test against a value there)
  }
  const testLabel = (st, C, t) => { const S = C.S; if (!t) return ''; const tst = typeof t === 'string' ? { test: t } : t; if (tst.rows) return testName(tst.test) + (S && S.kind === 'survival' ? ' on the times (censoring ignored)' : ' on all rows (not independent)'); if (!S || !S.unit || S.kind === 'onerow' || S.kind === 'timerows' || S.kind === 'crossed' || S.kind === 'survival') return testName(tst.test);
    return testName(tst.test) + ' on each ' + unitOne(st.subject) + '’s ' + (S.kind === 'repeated' ? (sumOf(st) ? sumWord(sumOf(st)).replace(/ over time$/, '') : 'summary') : 'mean'); };
  function summaryBlock(st, C) {
    const cur = sumOf(st), u = unitOne(st.subject);
    return el('div', { class: 'dw-form', role: 'group', 'aria-label': 'Which summary per ' + u + '?', 'data-summary': cur || 'none' }, [
      el('p', null, [el('b', { text: 'Which summary per ' + u + '? ' }), 'Each ' + u + ' is measured several times, so the tests compare one number per ' + u + '. Each summary answers a different question; none is chosen for you.']),
      el('div', { class: 'dw-row' }, SUMS.map(([k, w, why]) => el('label', { title: why }, [(() => { const r = el('input', { type: 'radio', name: 'dw-sum', value: k, 'aria-label': w }); r.checked = cur === k; r.onchange = () => setSummary(k); return r; })(), w]))),
      el('p', { class: 'muted', text: cur ? (SUMS.find(x => x[0] === cur) || [0, 0, ''])[2] : SUMS.map(x => x[1] + ': ' + x[2]).join(' · ') })]);
  }
  function testsPanel(st, C) {
    const pb = planBox(st), inner = testsPanel0(st, C); if (pb) inner.insertBefore(pb, inner.children[1] || null); return inner;
  }
  /* ---------- (item 87, round 5) several outcomes on the same rows or units: the same test on each, the p values corrected over the outcomes ----------
     The outcomes: the number columns that are measurements (not the group, the unit, the time, a row number, the event, a cluster, a covariate or a
     batch), each with 3 or more distinct values. Each outcome's test is the test chosen, on the same setup, and is logged as its own test entry (so
     Versions recomputes it); the correction over the outcomes is the one chosen in Tests (Holm's method by default). A cut on the measured value
     applies to its own column only. Checked against SciPy (make-ref-shapes.py writes ref-shapes.json). */
  function outcomeCols(T, st) {
    const R = (st && st.roles) || {}, skip = new Set([st.group, st.subject, timeOf(st), R.event, R.ttime, R.cluster].concat(R.rowno || [], R.covariates || [], R.batches || []).filter(Boolean));
    return T.cols.filter(c => c.kind === 'number' && !skip.has(c.name) && !RD_ROWNO.has(rdWords(c.name).join('')) && new Set(c.num.filter(v => isFinite(v))).size >= 3).map(c => c.name);
  }
  const pCell = p => fmtP(p).replace(/^p = /, '').replace(/^p /, '');
  const pOf = R => !R ? NaN : R.overall && isFinite(R.overall.p) ? R.overall.p : R.rows && R.rows.length === 1 ? R.rows[0].p : NaN;
  function everyOf(st, C) {
    const t = st.test || {}; if (!t.test || t.rows || isOne(t.test) || isLm(t.test) || (C.S && C.S.kind === 'survival') || st.shape === 'wide') return null;
    const O = outcomeCols(C.T, st); if (O.length < 2 || !O.includes(st.value)) return null;
    const how = CORR.some(c => c[0] === t.correct) ? t.correct : 'holm';
    const L = O.map(o => { const s2 = Object.assign({}, st, { value: o }); if (o !== st.value && st.rule && st.rule.kind === 'cut') s2.rule = null;
      let C2 = null; try { C2 = compute(W.set.T, s2); } catch (e) { C2 = null; }
      const R = C2 && C2.results, p = pOf(R && R.kept);
      return { o, st: s2, C: C2, p, means: C2 ? C2.describeKept.map(d => d.mean) : [], cut: s2.rule !== st.rule }; });
    const fin = L.filter(x => isFinite(x.p)), adj = how === 'none' ? fin.map(x => x.p) : ED().stats.STATS.adjust(fin.map(x => x.p), how);
    fin.forEach((x, i) => { x.padj = adj[i]; });
    return { O, L, how, key: resultKey(W.A, st) };
  }
  async function everyRun(st, C) {
    const E = everyOf(st, C); if (!E) return;
    const cw = E.how === 'none' ? 'not corrected' : 'corrected over them by ' + (CORR.find(c => c[0] === E.how) || [0, E.how])[1];
    for (const x of E.L) if (x.C && x.C.results && x.C.results.all && !W.A.shown[resultKey(W.A, x.st)]) await logResult(x.st, x.C, '', 'outcome ' + x.o + ', one of ' + E.O.length + ' outcomes tested together (' + E.O.join(', ') + '), ' + cw + (x.cut ? ' (the cut on ' + st.value + ' left out: it is a cut on that column only)' : ''));
    W.every = E.key; await saveA(); draw();
  }
  function everyBlock(st, C) {
    const E = everyOf(st, C); if (!E) return null;
    const corr = E.how === 'none' ? '' : (CORR.find(c => c[0] === E.how) || [0, E.how])[1], name = testName(st.test.test);
    if (W.every !== E.key) return el('div', { class: 'dw-row', 'data-ask': 'every' }, [el('span', { class: 'muted', text: 'This table has ' + E.O.length + ' outcomes (' + E.O.join(', ') + '). The same test can compare the groups on each' + (corr ? ', corrected for testing ' + E.O.length + ' outcomes' : '') + '.' }),
      btn('Test every outcome (' + E.O.length + ')', () => everyRun(st, C), { 'data-do': 'every' })]);
    const k = E.L[0].C ? E.L[0].C.order : C.order, sig = p => isFinite(p) && p < 0.05, hit = E.L.filter(x => sig(E.how === 'none' ? x.p : x.padj)).map(x => x.o);
    const kids = [el('p', { class: 'dw-calm-p', 'data-every': 'plain', text: (hit.length ? hit.length + ' of ' + E.O.length + ' outcomes differ between the groups' + (corr ? ' after the correction' : '') + ': ' + hit.join(', ') : 'No outcome differs clearly between the groups' + (corr ? ' after the correction' : '')) + ' (' + name + ' on each' + (corr ? ', ' + corr + '’s correction over the ' + E.O.length + ' outcomes' : ', not corrected') + ').' })];
    kids.push(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d', 'data-every': 'table' }, [el('caption', { text: 'Every outcome: ' + name + (C.excluded && C.excluded.size ? ', with the exclusions in force' : '') }),
      el('thead', null, [el('tr', null, ['Outcome'].concat(k.map(g => 'Mean ' + g), ['p', corr ? 'p (' + corr + ', ' + E.O.length + ' outcomes)' : 'p (not corrected)']).map(h => el('th', { text: h })))]),
      el('tbody', null, E.L.map(x => el('tr', { 'data-outcome': x.o }, [x.o].concat(x.means.map(m => isFinite(m) ? fmt(m) : '–'), [isFinite(x.p) ? pCell(x.p) : '–', isFinite(x.padj) ? pCell(x.padj) : '–']).map(c => el('td', { text: c })))))])]));
    kids.push(el('p', { class: 'muted', text: 'Testing several outcomes raises the chance that one of them differs by chance alone; ' + (corr ? corr + '’s correction over the outcomes holds that chance at 5%. ' : 'these p values are not corrected for it. ') + 'Each outcome’s test is in the log as its own entry.' + (E.L.some(x => x.cut) ? ' The cut on ' + st.value + ' is used for ' + st.value + ' only.' : '') }));
    return el('div', { class: 'dw-every', 'data-every': 'block' }, kids);
  }
  function testsPanel0(st, C) {
    const k = C.order.length, t = st.test || (st.test = { test: '', compare: 'all', correct: 'holm' }), O = testOffer(st, C), S = C.S;
    const ok = O.main;   // (item 43: paired tests only when the same units are in both conditions; with a unit, tests on one number per unit)
    const lmPick = v => !O.lm ? [] : v === 'anova2' ? O.lm.factors : v === 'ancova' ? O.lm.covs : [];   // (item 87, round 7)
    const setT = (key, label) => v => { act('setup', label + ': ' + v, s => { s.test = Object.assign({}, s.test, { [key]: v }); if (key === 'test') { delete s.test.rows; const P = lmPick(v); if (P.length && !P.includes(s.test.by)) s.test.by = P[0]; } }); saveA(); draw(); };
    if (k < 2 && testOffer(st, C).kind !== 'one') {
      const wide = st.shape !== 'wide' && W.set.T.n && ED().data.dtGuess(W.set.T).shape === 'wide' && !readTrace(W.set.T) && !readCal(W.set.T) && !readSpec(W.set.T) && !readMat(W.set.T);   // (item 78: a trace, a calibration, a spectrum or a matrix was read so on purpose)
      return panel('Tests', [api.ui.statsNote(), el('p', { class: 'dw-flag', 'data-why': 'no-tests', text: !W.set.T.n ? 'This table has no rows: there is nothing to test.' : wide ? 'This table looks like one column per group: choose “one column per group” under Groups to compare its columns.' : 'Tests need at least two groups with values (' + (k ? 'one group found' : 'no group found') + ').' + (W.rel && W.rel.xt ? ' This table holds counts: see Counts, above.' : W.rel && W.rel.xy ? ' Two measurements are compared under Two measurements, above.' : '') })], '', 'tests');
    }
    const kids = [api.ui.statsNote()];
    if (W.rel && W.rel.xt && (C.T.cols.find(c => c.name === st.value) || {}).kind === 'bin') kids.push(el('p', { class: 'muted', 'data-why': 'bin-value', text: st.value + ' holds 0 and 1: Counts, above, compares the share of each in the groups. A test here compares the mean of the 0s and 1s' + (C.sumAll ? ' per ' + unitOne(st.subject) + ' (its share)' : '') + '.' }));
    if (O.kind === 'repeated') kids.push(summaryBlock(st, C));
    if (O.missing) kids.push(el('p', { class: 'dw-flag', 'data-why': 'missing-test', text: O.missing }));
    if (O.hint) kids.push(el('p', { class: 'muted', 'data-why': 'ordinal', text: O.hint }));
    const mainV = t.rows ? '' : (ok.includes(t.test) ? t.test : '');
    kids.push(el('div', { class: 'dw-row' }, [
      el('label', null, ['Test', sel([['', 'choose a test…']].concat(ok.map(x => [x, testLabel(st, C, x)])), mainV, setT('test', 'test'), 'Test')]),
      isLm(t.test) && lmPick(t.test).length ? el('label', null, [t.test === 'anova2' ? 'Second factor' : 'Covariate', sel(lmPick(t.test).map(x => [x, x]), t.by, setT('by', t.test === 'anova2' ? 'second factor' : 'covariate'), t.test === 'anova2' ? 'Second factor' : 'Covariate')]) : null,
      t.test === 'anova2' ? el('label', null, ['Sums of squares', sel([['III', 'type III (as Prism and SPSS)'], ['II', 'type II']], t.ss === 'II' ? 'II' : 'III', setT('ss', 'sums of squares'), 'Sums of squares')]) : null,
      k > 2 && !isOne(t.test) && !isLm(t.test) ? el('label', null, ['Comparisons', sel([['all', 'all pairs'], ['control', 'each with ' + C.order[0]]], t.compare, setT('compare', 'comparisons'), 'Comparisons')]) : null,
      isLm(t.test) ? null : el('label', null, ['Correction', sel(CORR, t.correct, setT('correct', 'correction'), 'Correction')]),
      btn('Show results', showResults, { class: 'primary', 'data-do': 'show', disabled: !t.test || (C.needSummary && !t.rows) })
    ]));
    if (isOne(t.test)) kids.push(muBox(st, C, setMu));
    if (t.test) kids.push(el('p', { 'data-why-test': t.test, text: testWhy(st, C, t) }));
    kids.push(el('p', { class: 'muted', text: 'You choose the test; nothing is switched for you. A result is written into the log the first time it is shown.' + (k > 2 || t.test === 'friedman' ? ' Correction: Holm’s method by default, because it holds the chance of even one false positive among all the comparisons at 5%, as Bonferroni’s does, and never finds fewer differences.' : '') + (t.test === 'anova' || t.test === 'welchanova' ? ' Tukey and Games–Howell adjust their p values themselves: the correction applies to the other tests.' : '') + (O.kind === 'repeated' || O.kind === 'replicates' ? ' n counts ' + unitsWord(st.subject) + ', not rows.' : '') }));
    if (O.other.length) {   // design 6.2: tests that treat repeated rows as independent stay reachable, labeled, with a logged one-click acknowledgment
      const pick = el('select', { 'aria-label': 'Test on rows' }, [el('option', { value: '', text: 'choose a test…' })].concat(O.other.map(x => el('option', { value: x, text: testName(x) })))); pick.value = t.rows ? t.test : '';
      const sv = O.kind === 'survival', trs = O.kind === 'trials', cl = !sv && !trs && clusterOf(C.T, st), lab = sv ? 'compare the times as plain numbers: censored animals are read as deaths' : trs ? 'treat each of the ' + nf(C.rows.length) + ' rows as one independent unit' : 'treats the ' + nf(S.rows) + ' rows as independent: the reading says ' + nf(S.units) + ' ' + unitsWord(st.subject) + (cl ? ': pseudo-replication' : '');
      const d = el('details', { class: 'dw-other', 'data-other': 'tests' }, [el('summary', { text: 'Other tests (' + lab + ')' }),
        el('p', { class: 'muted', text: trs ? 'These tests count every row as n: the rows are days (or other counts) of each group, so they are paired, and each rate stands on its own number of ' + (trialsOf(C.T) || {}).trials + '. Their p values can be wrong in either direction.' : sv ? 'These tests compare the times of the two groups as if every animal had died at its last time. ' + nf(S.censored) + ' animals were censored (still alive or lost), so their times are too short and the result can be wrong in either direction. If the event column is not an event, set Event to “none” under Groups.' : 'These tests count every row as n. Each ' + unitOne(st.subject) + ' has ' + (S.lo === S.hi ? nf(S.lo) : nf(S.lo) + ' to ' + nf(S.hi)) + ' rows, which are not independent, so their p values can be far too small. If you know the rows are independent, you can also set Unit to “none” under Groups.' }),
        el('div', { class: 'dw-row' }, [pick, btn('Run it anyway', () => { if (!pick.value) { say('Choose a test first'); return; } runRowsAnyway(pick.value, C); }, { 'data-do': 'rows-anyway' })])]);
      if (t.rows) d.open = true;
      kids.push(d);
    }
    const R = C.results, key = t.test ? resultKey(W.A, st) : '', shownHere = key && W.A.shown[key];
    if (R && R.all && shownHere && !W.stale) { kids.push(resultsBlock(st, C, R)); const eb = everyBlock(st, C); if (eb) kids.push(eb); }   // (item 87, round 5)
    else if (t.test && C.needSummary && !t.rows) kids.push(el('p', { class: 'dw-flag dw-res dw-stale', text: 'Choose which summary per ' + unitOne(st.subject) + ' to test (above), then press Show results.' }));
    else if (t.test) kids.push(el('p', { class: 'dw-flag dw-res dw-stale', text: shownHere ? 'The setup changed: press Show results.' : 'Press Show results to compute and show ' + testLabel(st, C, t) + ' (with and without the exclusions).' }));
    return panel('Tests', kids, '', 'tests');
  }
  // one plain line on what the chosen test compares, what it assumes, and on how many units (2026-11-30)
  const WHY = { welch: 'compares the means of two independent groups; does not assume equal spreads', student: 'compares the means of two independent groups; assumes normal values with equal spreads (Welch’s t test does not need equal spreads)',
    mannwhitney: 'compares two independent groups by ranks; assumes no normal distribution', anova: 'compares the means of 3 or more independent groups, then Tukey’s test for the pairs; assumes normal values with equal spreads',
    welchanova: 'compares the means of 3 or more independent groups without assuming equal spreads, then the Games–Howell test for the pairs', kruskal: 'compares 3 or more independent groups by ranks, then Dunn’s test for the pairs',
    paired: 'tests the mean of the differences within each unit measured in both conditions; assumes roughly normal differences', wilcoxon: 'tests the differences within each unit by their ranks; assumes no normal distribution',
    friedman: 'compares 3 or more conditions measured on the same units, by ranks within each unit, then the Wilcoxon signed-rank test for the pairs', logrank: 'compares whole survival curves; censored animals count until their last time',
    anova2: 'tests two factors at once: the effect of each and whether the effect of one depends on the other (their interaction); assumes normal values with equal spreads in every combination',
    ancova: 'compares the means of the groups adjusted for a covariate measured on every value (a baseline, say), with one common slope; assumes normal values with equal spreads and the same slope in every group',
    onesample: 'tests whether the mean differs from a stated value; assumes roughly normal values', onewilcoxon: 'tests whether the values tend to lie above or below a stated value, by the ranks of their distances from it; assumes no normal distribution' };
  function testWhy(st, C, t) {
    const S = C.S || {}, rows = !!t.rows, nn = C.describeKept.map(d => d.n), lo = nn.length ? Math.min(...nn) : 0, hi = nn.length ? Math.max(...nn) : 0, r = lo === hi ? nf(lo) : nf(lo) + ' to ' + nf(hi);
    const who = S.kind === 'survival' ? 'animals' : C.sumAll ? unitsWord(st.subject) : 'values';
    let n = rows ? nf(Math.min(...C.rowsKeptN)) + (Math.min(...C.rowsKeptN) === Math.max(...C.rowsKeptN) ? '' : ' to ' + nf(Math.max(...C.rowsKeptN))) + ' rows per group, which are not independent' : S.kind === 'survival' && C.km ? (() => { const L = C.km.kept.map(k => k.n), a = Math.min(...L), b = Math.max(...L); return (a === b ? nf(a) : nf(a) + ' to ' + nf(b)) + ' animals per group'; })() : r + ' ' + who + ' per group';
    if (!rows && S.kind === 'crossed') n = nf(S.units) + ' ' + unitsWord(st.subject) + (t.test === 'friedman' ? ' (those measured in every condition)' : ' (those measured in both conditions of a pair)');
    if (C.order.length === 1) n = n.replace(/ per group$/, '');
    return testName(t.test) + ': ' + (WHY[t.test] || '') + '. Here on ' + n + (S.kind === 'repeated' && !rows ? ', one ' + (sumOf(st) ? sumWord(sumOf(st)) : 'summary') + ' each' : '') + '.';
  }
  function resultsBlock(st, C, R) {
    const k = C.order, a = R.all, b = R.kept, gn = i => k[i] == null ? '' : k[i];
    const rowsA = a.rows, rowsB = b ? b.rows : [];
    if (!rowsA.length && !a.overall) return el('div', { class: 'dw-res' }, [el('p', { class: 'dw-flag', text: 'No comparison could be computed for these groups.' + (a.warn.length ? ' ' + a.warn.join(' ') : '') }), api.ui.statsNote()]);
    const line = r => r.group != null ? r.group : gn(r.a) + ' vs ' + gn(r.b);
    const pTxt = r => isFinite(r.padj) ? fmtP(r.padj).replace(/^p (= )?/, '') : isFinite(r.p) ? fmtP(r.p).replace(/^p (= )?/, '') : (r.why || 'not computed');
    const th = (t, c) => el('th', { text: t, class: c || '' });
    const table = el('table', { class: 'dw-d', 'data-res': '1' }, [
      el('caption', { text: (st.test.rows ? a.name + (C.S && C.S.kind === 'survival' ? ' on the times (censoring ignored)' : ' on all rows (not independent)') : testLabel(st, C, st.test) === testName(st.test.test) ? a.name : a.name + testLabel(st, C, st.test).slice(testName(st.test.test).length)) + ' · correction: ' + corrName(st.test) + (C.excluded.size ? '' : ' · nothing excluded: both sides are the same') }),
      el('thead', null, [el('tr', null, [el('th', { text: '' }), el('th', { text: 'All data', colspan: '2', class: 'dw-grp' }), el('th', { text: 'Exclusions in force', colspan: '2', class: 'dw-grp' })]),
        el('tr', null, [th(isLm(st.test.test) ? 'term' : 'comparison'), th('n'), th('p' + (rowsA.length > 1 && st.test.correct !== 'none' && !isLm(st.test.test) ? ' (adj.)' : '')), th('n'), th('p' + (rowsA.length > 1 && st.test.correct !== 'none' && !isLm(st.test.test) ? ' (adj.)' : ''))])]),
      el('tbody', null, rowsA.map((r, i) => { const q = rowsB.find(x => x.a === r.a && x.b === r.b) || {}; return el('tr', null, [el('td', { text: line(r) }), el('td', { text: r.n ? r.n.join(' / ') : '' }), el('td', { text: pTxt(r) }), el('td', { text: q.n ? q.n.join(' / ') : '' }), el('td', { text: q.a != null ? pTxt(q) : '' })]); }))
    ]);
    const kids = [el('div', { class: 'dw-sc' }, [table])];
    const ovT = o => o.statName + (o.df != null ? '(' + [].concat(o.df).map(fmt).join(', ') + ')' : '') + ' = ' + fmt(o.stat) + ', ' + fmtP(o.p) + (o.es && isFinite(o.es.v) ? ', ' + o.es.name + ' = ' + fmt(o.es.v) : '');
    if (a.overall) kids.push(el('p', { 'data-overall': '1', text: b && b.overall && ovT(b.overall) === ovT(a.overall) ? 'Overall: ' + ovT(a.overall) + (C.excluded.size ? ' (the same with the exclusions)' : '') : 'Overall, all data: ' + ovT(a.overall) + (b && b.overall ? ' · with exclusions: ' + ovT(b.overall) : '') }));   // (2026-12-01: said once when both sides are the same)
    { const E = effectsBlock(st, C, b || a, !!b); if (E) kids.push(E); }
    { const L = lmBlock(st, C, b || a); if (L) kids.push(L); }   // (item 87, round 7)
    const warn = [...new Set(a.warn.concat(b ? b.warn : []))];
    warn.forEach(w => kids.push(el('p', { class: 'muted', text: w })));
    if (C.S && C.S.kind === 'repeated' && sumOf(st) && !st.test.rows) {   // (item 43, design 6.1: units with few time points, said)
      const f = unitSummaries(C.T, st, C.rows, sumOf(st)).few, u = unitsWord(st.subject), tw = C.S.time;
      if (f.one) kids.push(el('p', { class: 'muted', 'data-few': 'one', text: nf(f.one) + ' ' + u + ' with only one ' + tw + ' have no ' + sumWord(sumOf(st)) + ' and are left out of this test.' }));
      if (f.two) kids.push(el('p', { class: 'muted', 'data-few': 'two', text: nf(f.two) + ' ' + u + ' have only two values of ' + tw + ': each of their slopes counts as much as one from more.' }));
    }
    { const m = missNote(st, C, 'test'); if (m) kids.push(el('p', { class: 'muted', 'data-missing': 'test', text: m })); }   // (item 70)
    kids.push(el('p', { text: methodsText(st, C, b || a) }));
    kids.push(api.ui.statsNote());
    return el('div', { class: 'dw-res' }, kids);
  }
  // (2026-11-30) beside the p values: the statistic, the difference with its 95 % interval and an effect size per comparison; the checks of
  // the assumptions and what they suggest (shown, never acted on: the test stays the one chosen); median survival with its interval
  function effectsBlock(st, C, R, kept) {
    const k = C.order, gn = i => k[i] == null ? '' : k[i], kids = [], side = !C.excluded.size ? 'nothing excluded' : kept ? 'exclusions in force' : 'all data';
    const has = f => R.rows.some(f), withDiff = has(r => isFinite(r.diff)), withEs = has(r => r.es && isFinite(r.es.v)), withStat = has(r => isFinite(r.stat));
    if (R.rows.length && (withDiff || withEs || withStat)) {
      const tk = st.test && (st.test.test === 'anova' || st.test.test === 'welchanova'), esN = [...new Set(R.rows.filter(r => r.es).map(r => r.es.name))];
      const head = [isLm(st.test.test) ? 'term' : 'comparison'].concat(withStat ? ['statistic'] : [], withDiff ? [tk ? 'difference A − B (95% CI, simultaneous)' : isOne(st.test.test) ? 'mean − ' + fmt(+st.test.mu) + ' (95% CI)' : 'difference A − B (95% CI)'] : [], withEs ? [esN.length === 1 ? esN[0] : 'effect size'] : []);
      kids.push(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d', 'data-effects': '1' }, [el('caption', { text: (isLm(st.test.test) ? 'F tests per term (' : withDiff || withEs ? 'Sizes of the differences (' : 'Test statistics (') + side + ')' }),
        el('thead', null, [el('tr', null, head.map(h => el('th', { text: h })))]),
        el('tbody', null, R.rows.map(r => el('tr', { 'data-cmp': r.group != null ? r.group : gn(r.a) + ' vs ' + gn(r.b) }, [el('td', { text: r.group != null ? r.group : gn(r.a) + ' vs ' + gn(r.b) })].concat(
          withStat ? [el('td', { text: isFinite(r.stat) ? r.statName + (r.df != null ? '(' + [].concat(r.df).map(fmt).join(', ') + ')' : '') + ' = ' + fmt(r.stat) : '' })] : [],
          withDiff ? [el('td', { text: isFinite(r.diff) ? fmt(r.diff) + (r.ci && isFinite(r.ci[0]) ? ' (' + fmt(r.ci[0]) + ' to ' + fmt(r.ci[1]) + ')' : '') : '' })] : [],
          withEs ? [el('td', { text: r.es && isFinite(r.es.v) ? (esN.length > 1 ? r.es.name + ' ' : '') + fmt(r.es.v) : '' })] : []))))])]));
      const say = [];
      if (withDiff && isOne(st.test.test)) say.push('The difference is the mean minus ' + fmt(+st.test.mu) + '; its 95% confidence interval.');
      else if (withDiff) say.push('The difference is the mean of A minus the mean of B' + (st.test.test === 'paired' ? ' over the pairs' : '') + '; its 95% confidence interval' + (tk ? ' holds for all pairs at once (it is the post hoc test’s own)' : '') + '.');
      if (esN.includes('partial η²')) say.push('Partial η² (eta squared): the share of the variation left after the other terms that this term explains.');
      if (esN.includes('Hedges’ g')) say.push('Hedges’ g: the difference in pooled standard deviations, corrected for small groups (around 0.2 is small, 0.5 medium, 0.8 large, by Cohen’s rough guide).');
      if (esN.includes('Cohen’s d')) say.push('Cohen’s d: the difference from ' + fmt(+st.test.mu) + ' in standard deviations of the values.');
      if (esN.includes('Cohen’s d_z')) say.push('Cohen’s d_z: the mean difference in standard deviations of the differences.');
      if (esN.includes('rank-biserial r')) say.push('Rank-biserial r runs from −1 to 1: ' + (st.test.test === 'mannwhitney' ? 'the share of pairs (one value from A, one from B) where A is larger, minus the share where B is larger.' : st.test.test === 'onewilcoxon' ? 'the ranks of the values above ' + fmt(+st.test.mu) + ' minus those below it, as a share of all.' : 'the ranks of the differences that favor A, minus those that favor B, as a share of all.'));
      kids.push(el('p', { class: 'muted', text: say.join(' ') }));
    }
    if (R.overall && R.overall.es && st.test.test === 'anova') kids.push(el('p', { class: 'muted', text: 'η² (eta squared): the share of all the variation that lies between the groups.' }));
    if (R.overall && R.overall.es && st.test.test === 'friedman') kids.push(el('p', { class: 'muted', text: 'Kendall’s W runs from 0 (no consistent order of the conditions within the units) to 1 (every unit ranks them the same way).' }));
    const ck = R.checks;
    if (ck && (ck.normal.length || ck.spread)) {
      const lines = [], u = C.sumAll ? unitsWord(st.subject) : 'values', bad = ck.normal.filter(x => isFinite(x.p) && x.p < 0.05), small = ck.normal.some(x => x.n < 20);
      if (ck.normal.length) lines.push(el('p', { 'data-check': 'normal', text: 'Normality, Shapiro–Wilk test (' + side + '): ' + ck.normal.map(x => x.name + ' ' + (isFinite(x.W) ? 'W = ' + fmt(x.W) + ', ' + fmtP(x.p) : '(' + x.why + ')')).join('; ') + '.' }));
      if (ck.normal.length) lines.push(el('p', { class: 'muted', text: (bad.length ? (bad.length === 1 ? bad[0].name + ' looks' : bad.map(x => x.name).join(' and ') + ' look') + ' unlikely to come from a normal distribution. ' + (ck.test === 'paired' ? 'The Wilcoxon signed-rank test does not assume normal differences.' : ck.test === 'anova' || ck.test === 'welchanova' ? 'The Kruskal–Wallis test does not assume normal values.' : 'The Mann–Whitney U test does not assume normal values.') : 'No group departs clearly from a normal distribution.') + (small ? ' With groups this small (' + ck.normal.map(x => x.n).filter((v, i, L) => L.indexOf(v) === i).join(', ') + ' ' + u + ') this check has little power: a p above 0.05 does not show that the values are normal.' : ' With many ' + u + ' it also flags departures too small to matter; the t tests cope with moderate ones.') }));
      if (ck.spread) {
        const sp = ck.spread, wide = sp.p < 0.05, t0 = ck.test;
        lines.push(el('p', { 'data-check': 'spread', text: 'Equal spreads, Brown–Forsythe test (' + side + '): F(' + [].concat(sp.df).map(fmt).join(', ') + ') = ' + fmt(sp.stat) + ', ' + fmtP(sp.p) + '.' }));
        lines.push(el('p', { class: 'muted', text: (wide ? 'The spreads may differ between the groups. ' : 'No clear difference in spread. ') + (t0 === 'student' ? (wide ? 'Student’s t test assumes equal spreads; Welch’s t test does not.' : 'Student’s t test assumes equal spreads; Welch’s t test does not need them.') : t0 === 'anova' ? (wide ? 'One-way ANOVA assumes equal spreads; Welch’s ANOVA does not.' : 'One-way ANOVA assumes equal spreads; Welch’s ANOVA does not need them.') : t0 === 'welch' || t0 === 'welchanova' ? 'This test does not assume equal spreads.' : (wide ? 'Rank tests then compare more than the medians: a different spread alone can make them differ.' : '')) }));
      }
      lines.push(el('p', { class: 'muted', text: 'These checks are shown, never acted on: the test stays the one you chose. Choosing a test after seeing them is a choice like any other, and the log keeps the order.' }));
      kids.push(el('div', { class: 'dw-checks', 'data-checks': '1' }, lines));
    } else if (ck && (ck.test === 'mannwhitney' || ck.test === 'wilcoxon' || ck.test === 'kruskal')) kids.push(el('p', { class: 'muted', text: 'This rank test does not assume normal values.' }));
    if (R.km) kids.push(el('div', { class: 'dw-sc' }, [kmTable('Median survival (' + side + ')', R.km.map(x => ({ name: x.name, n: x.n, deaths: x.events, censored: x.censored, median: x.median, lo: x.lo, hi: x.hi })))]));
    return kids.length ? el('div', { class: 'dw-eff' }, kids) : null;
  }
  function kmTable(caption, L) {
    const nr = v => isFinite(v) ? fmt(v) : 'not reached';
    return el('table', { class: 'dw-d', 'data-km': '1' }, [el('caption', { text: caption }), el('thead', null, [el('tr', null, ['group', 'n', 'died', 'censored', 'median survival', '95% CI'].map(h => el('th', { text: h })))]),
      el('tbody', null, L.map(x => el('tr', { 'data-g': x.name }, [el('td', { text: x.name }), el('td', { text: x.n }), el('td', { text: x.deaths }), el('td', { text: x.censored }), el('td', { text: nr(x.median) }), el('td', { text: nr(x.lo) + ' to ' + nr(x.hi) })])))]);
  }
  function methodsText(st, C, R) {
    const handBy = C.order.map((g, i) => [g, C.lostHand[i]]).filter(x => x[1]), lostRule = C.order.map(g => [g, C.rows.filter(r => r.group === g && C.ruleOut.has(r.row)).length]).filter(x => x[1]);
    let m = R.methods.replace(/ Error bars: [^.]*\./, '');   // (the plot's sentence: the workspace draws no error bars)
    { const S = C.S, u = unitOne(st.subject);   // (item 43) what was tested, named plainly: a summary measure per unit, or rows treated as independent
      if (st.test && st.test.rows && S && S.kind === 'survival') m = rowsNote(st, C) + ' ' + m;
      else if (st.test && st.test.rows && S && S.unit) m = rowsNote(st, C) + ' ' + m.replace(/ n = ([^ ]+) rows per group/, ' n = $1 rows per group (' + nf(S.units) + ' ' + unitsWord(st.subject) + ' in all)');
      else if (S && S.kind === 'repeated' && sumOf(st)) m = 'Summary measure per ' + u + ': ' + ({ mean: 'the mean of its values over ' + S.time, slope: 'the least-squares slope of its values over ' + S.time, last: 'its last value measured', change: 'its last value minus its first' })[sumOf(st)] + '. ' + m.replace(/^Values were/, 'These summaries were'); }
    m += st.rule ? ' Exclusions: ' + ruleText(st.rule) + (lostRule.length ? ' (' + lostRule.map(x => x[0] + ' ' + x[1]).join(', ') + ')' : ' (none excluded)') + '.' : ' No exclusion rule.';
    const vc = (C.T && C.T.cols || []).find(c => c.computed && c.name === st.value);
    if (vc) m += ' The values analyzed are “' + vc.name + '”, computed in SiliCoDraw as ' + vc.formula + '.';
    if (st.shape === 'wide') m += ' The table was read as one column per group.';
    const nh = handBy.reduce((s, x) => s + x[1], 0);
    if (handBy.length) m += ' ' + nh + (nh === 1 ? ' point' : ' points') + ' excluded by hand: ' + handBy.map(x => x[0] + ' ' + x[1]).join(', ') + '; see the analysis log.';
    return m;
  }

  // a column name as an axis label: words split at _ (and case), a last word that is a unit put in brackets with its symbol (body_length_um ->
  // body length (µm), lifespan_days -> lifespan (days)); a name without a known unit is only split. Never more than the name says
  const AX_UNIT = { um: 'µm', 'µm': 'µm', nm: 'nm', mm: 'mm', cm: 'cm', ug: 'µg', mg: 'mg', g: 'g', kg: 'kg', ml: 'mL', ul: 'µL', l: 'L', um2: 'µm²', mm2: 'mm²', um3: 'µm³', nmol: 'nmol', umol: 'µmol', mmol: 'mmol',
    s: 's', sec: 's', secs: 's', seconds: 's', ms: 'ms', min: 'min', mins: 'min', minutes: 'min', h: 'h', hr: 'h', hrs: 'h', hours: 'h', d: 'days', days: 'days', weeks: 'weeks', months: 'months', years: 'years',
    pct: '%', percent: '%', au: 'a.u.', rfu: 'RFU', degc: '°C', celsius: '°C', bpm: 'bpm', mmhg: 'mmHg', hz: 'Hz', mv: 'mV' };
  function axisLabel(name) {
    const s = String(name || ''); if (!/[_]/.test(s) || /\s/.test(s)) return s;
    const parts = s.split('_').filter(Boolean); if (parts.length < 2) return s.replace(/_/g, ' ');
    { const L2 = parts[parts.length - 2], L1 = parts[parts.length - 1], au = w => Object.prototype.hasOwnProperty.call(AX_UNIT, w.toLowerCase()) ? AX_UNIT[w.toLowerCase()] : '';   // (2026-12-01)
      if (parts.length >= 3 && L2.toLowerCase() === 'per' && au(L1)) return parts.slice(0, -2).join(' ') + ' (per ' + au(L1).replace(/^days$/, 'day').replace(/^weeks$/, 'week').replace(/^months$/, 'month').replace(/^years$/, 'year') + ')';
      if (parts.length >= 3 && au(L2) && /^(s|sec|min|h|hr|d|day)$/i.test(L1) && !/^(s|sec|secs|seconds|ms|min|mins|minutes|h|hr|hrs|hours|d|days|weeks|months|years)$/i.test(L2)) return parts.slice(0, -2).join(' ') + ' (' + au(L2) + '/' + (au(L1) || 'day').replace(/^days$/, 'day') + ')'; }
    const last = parts[parts.length - 1], conc = /^[unpm]M$/.test(last);   // (uM, nM, pM, mM: a concentration, told from mm by its capital M)
    const u = conc ? (last[0] === 'u' ? 'µM' : last) : Object.prototype.hasOwnProperty.call(AX_UNIT, last.toLowerCase()) ? AX_UNIT[last.toLowerCase()] : '';
    return u ? parts.slice(0, -1).join(' ') + ' (' + u + ')' : parts.join(' ');
  }
  /* ---------- counts and two measurements (2026-12-01) ----------
     Counts: two columns of categories (one row per counted animal or sample), two with a column of counts (one row per cell), or one column of
     groups with a column per outcome (alive, dead: the numbers on each row). A table of counts with its shares, the chi-square test of
     independence (no Yates correction), Cramér's V, and for 2 × 2 tables Fisher's exact test, the odds ratio, the relative risk (each with its
     95 % interval) and the risk difference; a stacked bar plot of the shares (the editor's dplot kind "stack").
     Two measurements: two columns of numbers; Pearson's correlation with its interval, Spearman's, and the least-squares line (the editor's STATS),
     over one point per unit (the mean of its rows) when the unit column repeats; a scatter plot with the line and its 95 % band.
     Every number is checked against SciPy 1.18.1 on made-up data: release/tests/tabs/data/make-ref-relations.py writes ref-relations.json, and
     selfTest and check-relations.js compare. Nothing here changes the main group comparison; both use the same exclusions. */
  const XT_OUT = new Set(['alive', 'dead', 'died', 'live', 'living', 'censored', 'yes', 'no', 'positive', 'negative', 'present', 'absent', 'affected', 'unaffected', 'normal', 'abnormal', 'moving', 'paralyzed', 'paralysed', 'responder', 'responders', 'nonresponder', 'nonresponders', 'success', 'successes', 'failure', 'failures', 'male', 'males', 'female', 'females', 'mutant', 'mutants', 'wildtype', 'survived', 'sick', 'healthy', 'infected', 'uninfected', 'cured', 'hatched', 'unhatched']);
  const XT_COUNT = new Set(['n', 'count', 'counts', 'number', 'freq', 'frequency', 'total', 'num']);
  const XT_MAX = 12;
  function xtCols(T, st) {   // the columns that can hold categories (text or 0/1, 2 to 12 values) and those that hold counts (whole numbers of 0 or more)
    const R = (st && st.roles) || {}, skip = new Set([st && st.subject, R.cluster].concat(R.batches || [], R.rowno || []).filter(Boolean)), out = { cats: [], counts: [] };
    for (const c of T.cols) {
      if (c.computed || skip.has(c.name)) continue;
      const keys = c.raw.map(v => v == null || MISS.test(String(v).trim()) ? null : String(v).trim()), D = new Set(keys.filter(k => k != null)), w = rdWords(c.name), last = w[w.length - 1] || '';
      if (RD_ROWNO.has(w.join('')) || !D.size) continue;
      if ((c.kind === 'text' || c.kind === 'bin') && D.size >= 2 && D.size <= XT_MAX && ![...D].every(k => RD_TEXTDATE.test(k))) out.cats.push(c.name);
      else if (c.kind === 'number' && c.num.every((v, i) => keys[i] == null || (Number.isInteger(v) && v >= 0))) out.counts.push({ name: c.name, count: XT_COUNT.has(last) || XT_COUNT.has(w.join('')), outcome: XT_OUT.has(last) || XT_OUT.has(w.join('')) });
    }
    return out;
  }
  // the reading of counts: (c) a group column and two or more count columns named like outcomes (alive, dead); (b) two columns of categories and
  // a count column named like one (n, count, number); (a) two columns of categories and no column of measurements (or the value holds 0 and 1)
  function readCounts(T, st) {
    if (!T || !T.n || (st && st.shape === 'wide')) return null;
    const I = xtCols(T, st), cats = I.cats.filter(n => n !== timeOf(st)), grp = cats.includes(st.group) ? st.group : cats.find(n => rdHas(n, RD_GROUP)) || cats[0];
    if (!grp) return null;
    { const tr = trialsOf(T); if (tr) return { row: grp, col: '', count: '', wcols: [], trials: tr.trials, succ: tr.succ }; }   // (item 70) signups out of sessions on every row
    const outs = I.counts.filter(c => c.outcome && c.name !== timeOf(st));
    if (outs.length >= 2) return { row: grp, col: '', count: '', wcols: outs.map(c => c.name) };
    const other = cats.filter(n => n !== grp), col = other.find(n => (T.cols.find(c => c.name === n) || {}).kind === 'bin') || other.find(n => XT_OUT.has(rdWords(n).slice(-1)[0] || '')) || other[0];
    if (!col) return null;
    const cnt = I.counts.find(c => c.count);
    if (cnt) return { row: grp, col, count: cnt.name, wcols: [] };
    const valueBin = (T.cols.find(c => c.name === st.value) || {}).kind === 'bin', R = (st && st.roles) || {};
    const meas = T.cols.filter(c => !c.computed && c.kind === 'number' && c.name !== timeOf(st) && !(R.rowno || []).includes(c.name) && !(R.covariates || []).includes(c.name));
    if (!meas.length || valueBin) return { row: grp, col, count: '', wcols: [] };
    return null;
  }
  // the counts setup in force: the user's (st.xt) while its columns exist, else the reading's. -> {row, col, count, wcols, event, by} or null
  function xtOf(T, st) {
    const has = n => !!n && T.head.includes(n), u = st.xt;
    if (u && u.off) return null;
    if (u && has(u.row) && (u.trials ? has(u.trials) && has(u.succ) : (u.wcols || []).length >= 2 ? u.wcols.every(has) : has(u.col)) && (!u.count || has(u.count))) return Object.assign({ count: '', wcols: [], event: '' }, u, { by: 'user' });
    const r = readCounts(T, st); return r ? Object.assign(r, { event: '', by: 'reading' }) : null;
  }
  const xtWide = xt => (xt.wcols || []).length >= 2 && !xt.trials;
  const xtTr = xt => !!(xt && xt.trials && xt.succ);   // (item 70) counts out of counts: succ of trials on each row (the rest = trials − succ)
  // the table of counts on the rows not excluded: groups and outcomes in the order they first appear; a blank cell is left out and counted,
  // a count that is not a whole number of 0 or more is left out and counted (never read as 0). Groups or outcomes with no count at all are dropped
  function xtCount(T, xt, ex) {
    const col = n => T.cols.find(c => c.name === n), G = col(xt.row), wide = xtWide(xt), O = wide ? null : col(xt.col), N = !wide && xt.count ? col(xt.count) : null, WC = wide ? xt.wcols.map(col).filter(Boolean) : [];
    const TR = xtTr(xt) ? [col(xt.succ), col(xt.trials)] : null, rest = TR ? xt.trials + ' without ' + xt.succ : '';
    if (!G || (!O && !WC.length && !(TR && TR[0] && TR[1]))) return null;
    const R = [], K = [], cell = new Map(), used = [], ck = (g, k) => g + '\u0001' + k; let bad = 0, miss = 0;
    const add = (g, k, v) => { if (!R.includes(g)) R.push(g); if (!K.includes(k)) K.push(k); cell.set(ck(g, k), (cell.get(ck(g, k)) || 0) + v); };
    for (let i = 0; i < T.n; i++) {
      if (ex && ex.has(i + 1)) continue;
      if (MISS.test(G.raw[i] == null ? '' : G.raw[i])) { miss++; continue; }
      const g = String(G.raw[i]).trim();
      if (TR) { const a = TR[0].num[i], b = TR[1].num[i]; if (!isFinite(a) || !isFinite(b)) { miss++; continue; } if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < a) { bad++; continue; } add(g, xt.succ, a); add(g, rest, b - a); used.push(i + 1); continue; }
      if (wide) { let any = false; for (const c of WC) { if (MISS.test(c.raw[i] == null ? '' : c.raw[i])) { miss++; continue; } const v = c.num[i]; if (!Number.isInteger(v) || v < 0) { bad++; continue; } add(g, c.name, v); any = true; } if (any) used.push(i + 1); continue; }
      if (MISS.test(O.raw[i] == null ? '' : O.raw[i])) { miss++; continue; }
      let v = 1; if (N) { if (MISS.test(N.raw[i] == null ? '' : N.raw[i])) { miss++; continue; } v = N.num[i]; if (!Number.isInteger(v) || v < 0) { bad++; continue; } }
      add(g, String(O.raw[i]).trim(), v); used.push(i + 1);
    }
    if (xt.ord && K.length && K.every(k => isFinite(+k))) K.sort((a, b) => +a - +b);   // (item 70) answers on a scale: 1, 2, 3 … in order
    const tot = (g, k) => cell.get(ck(g, k)) || 0, Rk = R.filter(g => K.some(k => tot(g, k) > 0)), Kk = K.filter(k => Rk.some(g => tot(g, k) > 0));
    return { R: Rk, K: Kk, t: Rk.map(g => Kk.map(k => tot(g, k))), n: Rk.reduce((s, g) => s + Kk.reduce((a, k) => a + tot(g, k), 0), 0), used, miss, bad, dropped: (R.length - Rk.length) + (K.length - Kk.length) };
  }
  // Pearson's chi-square test of independence, without Yates' continuity correction (scipy.stats.chi2_contingency(correction=False)); Cramér's V
  function chiSquare(t) {
    const S = ED().stats.STATS, r = t.length, k = r ? t[0].length : 0;
    if (r < 2 || k < 2) return null;
    const rs = t.map(x => x.reduce((a, b) => a + b, 0)), cs = t[0].map((_, j) => t.reduce((a, x) => a + x[j], 0)), n = rs.reduce((a, b) => a + b, 0);
    if (!(n > 0) || rs.some(v => !(v > 0)) || cs.some(v => !(v > 0))) return null;
    const E = t.map((x, i) => x.map((_, j) => rs[i] * cs[j] / n)); let X = 0;
    t.forEach((x, i) => x.forEach((o, j) => { X += (o - E[i][j]) * (o - E[i][j]) / E[i][j]; }));
    const df = (r - 1) * (k - 1);
    return { stat: X, df, p: S.chi2Sf(X, df), E, low: E.flat().filter(e => e < 5).length, cells: r * k, n, V: Math.sqrt(X / (n * (Math.min(r, k) - 1))) };
  }
  // Fisher's exact test of a 2 × 2 table, two-sided as scipy.stats.fisher_exact defines it: the sum of the probabilities (hypergeometric, the
  // margins fixed) of every table as likely as the one observed or less likely (ties within a relative 1e-7, as R's fisher.test). -> {p, or}
  function fisher2(t) {
    const S = ED().stats.STATS, a = t[0][0], b = t[0][1], c = t[1][0], d = t[1][1], n1 = a + b, n2 = c + d, m = a + c, N = n1 + n2;
    if (!n1 || !n2 || !m || !(b + d)) return { p: 1, or: NaN };
    const or = b > 0 && c > 0 ? a * d / (b * c) : Infinity;
    const lc = (x, y) => S.lgamma(x + 1) - S.lgamma(y + 1) - S.lgamma(x - y + 1), lN = lc(N, m), pmf = x => Math.exp(lc(n1, x) + lc(n2, m - x) - lN);
    const p0 = pmf(a); let p = 0;
    for (let x = Math.max(0, m - n2); x <= Math.min(m, n1); x++) { const q = pmf(x); if (q <= p0 * (1 + 1e-7)) p += q; }
    return { p: Math.min(1, p), or };
  }
  // a 2 × 2 table, the first group the control, the second the exposed one; ev: the outcome counted as the event (its column). The odds ratio of
  // the exposed group's odds over the control's with Woolf's 95 % interval (scipy.stats.contingency.odds_ratio(kind='sample')), the relative risk
  // with Katz's log interval (relative_risk), the risk difference (the exposed share minus the control's: plain arithmetic, no interval)
  function xt2(t, ev) {
    const S = ED().stats.STATS, o = 1 - ev, c0 = t[0], c1 = t[1], T2 = [[c1[ev], c1[o]], [c0[ev], c0[o]]], z = S.normPpf(0.975), n0 = c0[0] + c0[1], n1 = c1[0] + c1[1];
    const out = { fisher: fisher2(T2), risk: [c0[ev] / n0, c1[ev] / n1], T2 };
    out.rd = out.risk[1] - out.risk[0];
    if (T2.flat().every(v => v > 0)) { const v = T2[0][0] * T2[1][1] / (T2[0][1] * T2[1][0]), se = Math.sqrt(T2.flat().reduce((s, x) => s + 1 / x, 0)), L = Math.log(v); out.or = { v, ci: [Math.exp(L - z * se), Math.exp(L + z * se)] }; }
    if (c1[ev] > 0 && c0[ev] > 0) { const v = (c1[ev] / n1) / (c0[ev] / n0), se = Math.sqrt(1 / c1[ev] - 1 / n1 + 1 / c0[ev] - 1 / n0), L = Math.log(v); out.rr = { v, ci: [Math.exp(L - z * se), Math.exp(L + z * se)] }; }
    return out;
  }
  const xtEvent = (xt, X, T) => { if (!X || X.K.length !== 2) return -1; if (xtTr(xt)) return Math.max(0, X.K.indexOf(xt.succ)); const e = X.K.indexOf(xt.event); if (e >= 0) return e; const c = !xtWide(xt) && T.cols.find(x => x.name === xt.col);
    if (c && c.kind === 'bin' && X.K.includes('1')) return X.K.indexOf('1'); const w = X.K.findIndex(k => /^(dead|died|death|yes|positive|affected|abnormal|defect|defective|infected|sick|paralyzed|paralysed|mutant|present)$/i.test(String(k).trim())); return w >= 0 ? w : 0; };
  // everything the Counts panel shows, for the rows of one side ('all' or 'kept')
  function xtStats(T, xt, ex) {
    const X = xtCount(T, xt, ex); if (!X) return null;
    const out = { X, chi: chiSquare(X.t), ev: xtEvent(xt, X, T) };
    if (X.R.length === 2 && X.K.length === 2 && out.ev >= 0) out.two = xt2(X.t, out.ev);
    return out;
  }
  const xtDesc = (xt, T) => xtTr(xt) ? xt.row + ' with ' + xt.succ + ' out of ' + xt.trials + ' on every row (pooled)' : xtWide(xt) ? xt.row + ' with one column per outcome (' + xt.wcols.join(', ') + ')' : xt.row + ' × ' + xt.col + (xt.count ? ', counts in ' + xt.count : ', each row counted once');
  function xtKey(A, st, xt) { return api.sha256Sync(canon({ kind: 'counts', setup: setupOf(st), xt: Object.assign({ row: xt.row, col: xt.col, count: xt.count, wcols: xt.wcols || [], event: xt.event || '' }, xtTr(xt) ? { trials: xt.trials, succ: xt.succ } : {}, xt.ord ? { ord: true } : {}), rule: st.rule || null, hand: (st.hand || []).map(h => h.row).sort((a, b) => a - b), values: A.versions[A.versions.length - 1].values.sha256 })); }
  const sumRel = R => R ? Object.assign({ table: R.X.t, groups: R.X.R, outcomes: R.X.K, n: R.X.n }, R.chi ? { chi2: { stat: R.chi.stat, df: R.chi.df, p: R.chi.p, low: R.chi.low, V: R.chi.V } } : {},
    R.two ? { event: R.X.K[R.ev], fisher: R.two.fisher.p, oddsRatio: R.two.or || null, relativeRisk: R.two.rr || null, riskDiff: R.two.rd } : {}) : null;
  // the reading of two measurements: two or more columns of numbers that are measurements (not the unit, the time, a row number, a property of
  // the unit, a count, the event or its time); the value column is y when it is one of them
  /* ---------- (item 78) a signal over an axis: a chromatogram, a spectrum ----------
     Read from the table's structure: one x column (retention time, time, m/z, wavelength, wavenumber, chemical shift, drift time: by its name, or by
     running one way only with many distinct values) and one signal column per sample, or the long form (x, signal, sample). A column named like a
     gradient (% B) is read as a second axis. Drawn by the editor's dplot kind "trace"; the peak labels follow the rule of scipy.signal.find_peaks
     with a least prominence (checked against SciPy: release/tests/tabs/data/make-ref-analytical.py writes ref-analytical.json). The file is never
     changed: the choices (layout, peaks, markers, the reversed axis, the second axis) are setup steps in the analysis, undone like any other. */
  const TR_MIN = 20, TR_SAMPLES = 30;
  function trAxis(name) {   // what the x column is, from its name ('' = not told by the name)
    const s = String(name || '').toLowerCase().replace(/\s+/g, '_');
    if (/wave_?numbers?|cm_?-?1$|cm\^-1|1\/cm|per_?cm/.test(s)) return 'wavenumber';
    if (/chemical_?shift|^shift|^delta|^δ/.test(s) || /^(shift_|delta_)?ppm$/.test(s)) return 'ppm';
    if (/^(m\/z|mz|m_z)(_|$)|mass_?to_?charge/.test(s)) return 'mz';
    if (/wave_?length|^lambda/.test(s)) return 'wavelength';
    if (/drift/.test(s)) return 'drift';
    if (/retention|^rt(_|$)/.test(s)) return 'rt';
    if (/^(time|t)(_|$)/.test(s)) return 'time';
    return '';
  }
  const trGradName = n => /gradient|^%_?b$|^b_?(pct|percent|%)$|^percent_?b$|^solvent_?b|^pct_?b$/i.test(String(n || '').replace(/\s+/g, '_'));
  const trAxisLabel = (n, ax) => ax === 'wavenumber' ? 'Wavenumber (cm⁻¹)' : ax === 'ppm' ? 'Chemical shift (ppm)' : axisLabel(n);
  function trDir(xs) {   // +1 rising, -1 falling, 0 neither (every step the same way, no repeats)
    if (xs.length < 2) return 0; const d = Math.sign(xs[1] - xs[0]); if (!d) return 0;
    for (let i = 2; i < xs.length; i++) if (Math.sign(xs[i] - xs[i - 1]) !== d) return 0;
    return d;
  }
  function readTrace(T) { return T && typeof T === 'object' ? ocOf(T, 'trace78', () => readTrace0(T)) : null; }
  function readTrace0(T) {
    if (!T || !T.n || T.n < TR_MIN) return null;
    const nums = T.cols.filter(c => c.kind === 'number'), texts = T.cols.filter(c => c.kind !== 'number'), fin = c => c.num.filter(v => isFinite(v));
    if (!texts.length && nums.length >= 2) {   // one column per sample
      const run = c => { const v = fin(c); return v.length >= TR_MIN && v.length === T.n && trDir(v) !== 0; };
      let x = nums.find(c => trAxis(c.name) && run(c)), sure = !!x;
      if (!x && run(nums[0]) && T.n >= 50) x = nums[0];
      if (!x) return null;
      const grad = nums.find(c => c !== x && trGradName(c.name)), ys = nums.filter(c => c !== x && c !== grad && !RD_ROWNO.has(rdWords(c.name).join('')) && fin(c).length >= TR_MIN).map(c => c.name);
      if (!ys.length) return null;
      return { form: 'wide', x: x.name, ys, samples: ys.slice(), y: '', sample: '', grad: grad ? grad.name : '', axis: trAxis(x.name), sure, dir: trDir(fin(x)) };
    }
    if (texts.length === 1 && nums.length >= 2) {   // the long form: x, signal, sample
      const G = texts[0], by = new Map();
      for (let i = 0; i < T.n; i++) { const g = G.raw[i] == null ? '' : String(G.raw[i]).trim(); if (!g) return null; if (!by.has(g)) { if (by.size >= TR_SAMPLES) return null; by.set(g, []); } by.get(g).push(i); }
      const runs = c => [...by.values()].every(I => { const v = I.map(i => c.num[i]); return v.length >= TR_MIN && v.every(isFinite) && trDir(v) !== 0; });
      let x = nums.find(c => trAxis(c.name) && runs(c)), sure = !!x;
      if (!x && runs(nums[0]) && [...by.values()].every(I => I.length >= 50)) x = nums[0];
      if (!x) return null;
      const grad = nums.find(c => c !== x && trGradName(c.name)), y = nums.find(c => c !== x && c !== grad && !RD_ROWNO.has(rdWords(c.name).join('')));
      if (!y) return null;
      return { form: 'long', x: x.name, ys: [y.name], samples: [...by.keys()], y: y.name, sample: G.name, grad: grad ? grad.name : '', axis: trAxis(x.name), sure, dir: trDir(by.values().next().value.map(i => x.num[i])) };
    }
    return null;
  }
  // the trace in force: the reading, with the user's choices (st.trace: {yes, off, layout, prom, marks, xrev: '' | 'on' | 'off', grad: '' (as read) | '-' (none) | a column})
  function traceOf(T, st) {
    const u = (st && st.trace) || {}; if (u.off) return null;
    if (specOf(T, st) || matOf(T, st)) return null;   // (item 78, slice 3) a mass spectrum or a matrix is read so first
    const r = readTrace(T); if (!r) return null;
    const gradOk = u.grad && u.grad !== '-' && T.head.includes(u.grad) && u.grad !== r.x && !r.ys.includes(u.grad);
    const prom = u.prom != null && String(u.prom).trim() !== '' && isFinite(+u.prom) && +u.prom > 0 ? +u.prom : NaN;
    return Object.assign({}, r, { grad: u.grad === '-' ? '' : gradOk ? u.grad : r.grad, layout: u.layout === 'stack' ? 'stack' : 'overlay', prom, marks: typeof u.marks === 'string' ? u.marks.slice(0, 4000) : '',
      xrev: u.xrev === 'on' ? true : u.xrev === 'off' ? false : (r.axis === 'wavenumber' || r.axis === 'ppm'), steps: pcClean(u.steps), growth: u.growth === true, ask: !r.sure && !u.yes, by: u.yes || Object.keys(u).length ? 'user' : 'reading' });
  }
  /* (item 78, slice 3) processing steps on a trace: logged, undoable steps on top of the file (which is never changed), applied in their order to every
     sample; the peaks, the placed plot and its legend text use the result. crop: keep lo <= x <= hi; max: divide by the largest value; area: divide by
     the absolute area under the trace (the trapezoid rule over x); ma: the mean of the w samples centered on each point (w odd; at the ends the window
     holds the samples there are, no padding); sg: Savitzky-Golay of degree p over w samples, SciPy's savgol_filter with its defaults (mode 'interp':
     the first and last w/2 points from the polynomial fitted to the first and last w samples); it needs an even x spacing. Each checked against NumPy
     and SciPy (make-ref-processing.py writes ref-processing.json). Not built: baseline correction (no method stated and checked yet). */
  const PC_OPS = ['crop', 'max', 'area', 'ma', 'sg'];
  function pcSolve(A, b) { const n = b.length, M = A.map((r, i) => r.concat([b[i]])); for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; const t = M[c]; M[c] = M[p]; M[p] = t; for (let r = 0; r < n; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } } return M.map((r, i) => r[n] / r[i]); }
  // the least-squares polynomial of degree p through (t_i, y_i), t within [-1, 1]: a function of t
  function pcFit(t, y, p) { const m = p + 1, A = [...Array(m)].map(() => new Array(m).fill(0)), b = new Array(m).fill(0); for (let i = 0; i < t.length; i++) { const pw = [1]; for (let k = 1; k < 2 * m; k++) pw.push(pw[k - 1] * t[i]); for (let r = 0; r < m; r++) { b[r] += pw[r] * y[i]; for (let c = 0; c < m; c++) A[r][c] += pw[r + c]; } } const a = pcSolve(A, b); return u => { let v = 0, q = 1; for (let k = 0; k < m; k++) { v += a[k] * q; q *= u; } return v; }; }
  function pcSG(y, w, p) {
    const n = y.length, h = (w - 1) / 2; if (!(w % 2 === 1 && w > p && w <= n && p >= 0)) return null;
    const t = [...Array(w)].map((_, i) => (i - h) / h), c = t.map((_, j) => pcFit(t, t.map((_, k) => k === j ? 1 : 0), p)(0)), out = new Array(n);
    for (let i = h; i < n - h; i++) { let v = 0; for (let k = 0; k < w; k++) v += c[k] * y[i - h + k]; out[i] = v; }
    const f0 = pcFit(t, y.slice(0, w), p), f1 = pcFit(t, y.slice(n - w), p); for (let i = 0; i < h; i++) { out[i] = f0(t[i]); out[n - h + i] = f1(t[h + 1 + i]); }
    return out;
  }
  function pcMA(y, w) { const n = y.length, h = (w - 1) / 2, out = new Array(n); for (let i = 0; i < n; i++) { const a = Math.max(0, i - h), b = Math.min(n - 1, i + h); let s = 0; for (let k = a; k <= b; k++) s += y[k]; out[i] = s / (b - a + 1); } return out; }
  function pcClean(L) {   // the steps as stored, kept only when well formed (a hand-edited analysis file cannot run anything else)
    const out = [];
    for (const s of Array.isArray(L) ? L.slice(0, 20) : []) {
      if (!s || !PC_OPS.includes(s.op)) continue;
      if (s.op === 'crop') { const a = +s.lo, b = +s.hi; if (isFinite(a) && isFinite(b)) out.push({ op: 'crop', lo: Math.min(a, b), hi: Math.max(a, b) }); }
      else if (s.op === 'ma') { const w = +s.w; if (Number.isInteger(w) && w >= 3 && w <= 999 && w % 2) out.push({ op: 'ma', w }); }
      else if (s.op === 'sg') { const w = +s.w, p = +s.p; if (Number.isInteger(w) && w >= 3 && w <= 999 && w % 2 && Number.isInteger(p) && p >= 0 && p <= 6 && p < w) out.push({ op: 'sg', w, p }); }
      else out.push({ op: s.op });
    }
    return out;
  }
  const pcText = (s, xn) => s.op === 'crop' ? 'crop to ' + (xn || 'x') + ' ' + String(s.lo) + ' to ' + String(s.hi) : s.op === 'max' ? 'normalize to the maximum' : s.op === 'area' ? 'normalize to the area (trapezoid rule)' : s.op === 'ma' ? 'moving average over ' + s.w + ' samples' : 'Savitzky–Golay smoothing (window ' + s.w + ', degree ' + s.p + ')';
  // one sample through the steps, in place: s = {name, x, y, g, rows}; what could not be done is said in s.notes (never silent)
  function pcApply(s, steps) {
    s.notes = s.notes || [];
    for (const st of steps) {
      const n = s.y.length;
      if (st.op === 'crop') { const k = []; for (let i = 0; i < n; i++) if (s.x[i] >= st.lo && s.x[i] <= st.hi) k.push(i); for (const a of ['x', 'y', 'g', 'rows']) if (Array.isArray(s[a])) s[a] = k.map(i => s[a][i]); if (!k.length) s.notes.push(s.name + ': no point between ' + st.lo + ' and ' + st.hi); continue; }
      if (st.op === 'max') { let m = -Infinity; for (const v of s.y) if (v > m) m = v; if (m > 0) s.y = s.y.map(v => v / m); else s.notes.push(s.name + ': not normalized to the maximum (no value above 0)'); continue; }
      if (st.op === 'area') { let a = 0; for (let i = 0; i + 1 < n; i++) a += (s.x[i + 1] - s.x[i]) * (s.y[i] + s.y[i + 1]) / 2; a = Math.abs(a); if (a > 0) s.y = s.y.map(v => v / a); else s.notes.push(s.name + ': not normalized to the area (the area is 0)'); continue; }
      if (st.op === 'ma') { if (n) s.y = pcMA(s.y, st.w); continue; }
      if (st.op === 'sg') {
        if (n < st.w) { s.notes.push(s.name + ': Savitzky–Golay not applied (' + n + ' points, fewer than the window of ' + st.w + ')'); continue; }
        const d0 = s.x[1] - s.x[0]; let even = d0 !== 0; for (let i = 2; even && i < n; i++) if (Math.abs(s.x[i] - s.x[i - 1] - d0) > 1e-6 * Math.abs(d0)) even = false;
        if (!even) { s.notes.push(s.name + ': Savitzky–Golay not applied (the x spacing is not even)'); continue; }
        s.y = pcSG(s.y, st.w, st.p);
      }
    }
    return s;
  }
  // the samples as arrays in the file's order (the rows excluded by hand left out; slice 3: then the processing steps): [{name, x, y, g}]
  function traceSeries(T, tr, ex) {
    const col = n => T.cols.find(c => c.name === n), X = col(tr.x), Q = tr.grad ? col(tr.grad) : null, out = [];
    if (!X) return out;
    if (tr.form === 'wide') for (const n of tr.ys) { const Y = col(n), s = { name: n, x: [], y: [], g: [], rows: [] }; if (!Y) continue; for (let i = 0; i < T.n; i++) { if (ex && ex.has(i + 1)) continue; if (!isFinite(X.num[i]) || !isFinite(Y.num[i])) continue; s.x.push(X.num[i]); s.y.push(Y.num[i]); s.g.push(Q ? Q.num[i] : NaN); s.rows.push(i + 1); } out.push(s); }
    else { const Y = col(tr.y), G = col(tr.sample), by = new Map(); if (!Y || !G) return out;
      for (let i = 0; i < T.n; i++) { if (ex && ex.has(i + 1)) continue; const g = String(G.raw[i] == null ? '' : G.raw[i]).trim(); if (!g || !isFinite(X.num[i]) || !isFinite(Y.num[i])) continue; if (!by.has(g)) by.set(g, { name: g, x: [], y: [], g: [], rows: [] }); const s = by.get(g); s.x.push(X.num[i]); s.y.push(Y.num[i]); s.g.push(Q ? Q.num[i] : NaN); s.rows.push(i + 1); }
      out.push(...by.values()); }
    if (tr.steps && tr.steps.length) for (const s of out) pcApply(s, tr.steps);   // (item 78, slice 3)
    return out;
  }
  // the peaks of each sample by the editor's own rule (trPeaks: scipy.signal.find_peaks with prominence): [{name, peaks: [{x, height, prom, row}]}]
  function tracePeaks(T, tr, ex) {
    if (!isFinite(tr.prom) || typeof trPeaks !== 'function') return [];
    return traceSeries(T, tr, ex).map(s => ({ name: s.name, peaks: trPeaks(s.y, tr.prom).map(q => ({ x: s.x[q.i], height: s.y[q.i], prom: q.prom, row: s.rows[q.i] })) }));
  }
  const trWhat = tr => tr.form === 'wide' ? (tr.ys.length === 1 ? tr.ys[0] : nf(tr.ys.length) + ' samples (' + tr.ys.slice(0, 6).join(', ') + (tr.ys.length > 6 ? ', …' : '') + ')') : tr.y + ' of ' + nf(tr.samples.length) + (tr.samples.length === 1 ? ' sample' : ' samples') + ' (' + tr.samples.slice(0, 6).join(', ') + (tr.samples.length > 6 ? ', …' : '') + ', in ' + tr.sample + ')';
  const trRev = tr => tr.axis === 'wavenumber' ? 'wavenumbers' : tr.axis === 'ppm' ? 'chemical shifts' : '';
  function traceSentence(tr) {
    return 'A trace: ' + trWhat(tr) + ' over ' + tr.x + (tr.grad ? ', with ' + tr.grad + ' as a second axis (a gradient)' : '') + '.';
  }
  // (review 2026-12-04) how many whole samples one plot keeps: the editor draws at most TR_MAXG traces and DT_CAP.plotCells points, and a plot's
  // table is meant to stay under DT_CAP.plotText (2 MB); the first sample is always kept (the editor then draws its first points and says so)
  function traceFit(S, withGrad) {
    const capP = typeof DT_CAP === 'object' && DT_CAP.plotCells > 0 ? DT_CAP.plotCells : 2e5, capT = typeof DT_CAP === 'object' && DT_CAP.plotText > 0 ? DT_CAP.plotText : 2e6, maxG = typeof TR_MAXG === 'number' ? TR_MAXG : TR_SAMPLES;
    let pts = 0, txt = 0, k = 0;
    for (const s of S) {
      if (k >= maxG) break;
      let t = 0; for (let i = 0; i < s.x.length; i++) t += String(s.x[i]).length + String(s.y[i]).length + s.name.length + 3 + (withGrad ? String(s.g[i]).length + 1 : 0);
      if (k && (pts + s.x.length > capP || txt + t > capT)) break;
      pts += s.x.length; txt += t; k++;
    }
    return k;
  }
  function traceProps(st, C, base) {   // the dplot kind "trace": the long form (x, signal, sample, and the second axis), the choices in force
    const T = C.T, tr = traceOf(T, st); if (!tr) return Object.assign(base, { kind: 'trace', table: '', colX: '', colY: '', colGroup: '', order: '' });
    const S = traceSeries(T, tr, C.excluded).slice(0, traceFit(traceSeries(T, tr, C.excluded), !!tr.grad)), yN = tr.form === 'long' ? tr.y : tr.ys.length === 1 ? tr.ys[0] : 'signal', sN = tr.form === 'long' ? tr.sample : 'sample', gN = tr.grad || '';
    const head = [tr.x, yN, sN].concat(gN ? [gN] : []), rows = [head];
    for (const s of S) for (let i = 0; i < s.x.length; i++) rows.push([String(s.x[i]), String(s.y[i]), s.name].concat(gN ? [isFinite(s.g[i]) ? String(s.g[i]) : ''] : []));
    return Object.assign(base, { kind: 'trace', table: ED().data.dtTsv(rows), colX: tr.x, colY: yN, colGroup: sN, colGrad: gN, order: S.map(s => s.name).join('\n'), layout: tr.layout, peakProm: isFinite(tr.prom) ? String(tr.prom) : '', vmarks: tr.marks, xrev: !!tr.xrev,
      xlabel: trAxisLabel(tr.x, tr.axis), ylabel: (tr.form === 'wide' && tr.ys.length > 1 ? 'Signal' : axisLabel(yN)) + ((tr.steps || []).some(q => q.op === 'max' || q.op === 'area') ? ' (normalized)' : ''), y2label: gN ? axisLabel(gN) : '', legend: S.length > 1, exTable: '' });
  }
  function traceCaption(st, C, o) {
    const tr = traceOf(C.T, st); if (!tr) return '';
    const S0 = traceSeries(C.T, tr, C.excluded), S = S0.slice(0, traceFit(S0, !!tr.grad)), n = S.length, step = o && o.layout === 'stack' && n > 1 && typeof trStep === 'function' ? trStep(S.map(s => ({ vals: s.y }))) : 0;
    let t = 'Lines: ' + (n === 1 ? S[0] ? S[0].name : '' : n + ' traces (' + S.map(s => s.name).slice(0, 6).join(', ') + (n > 6 ? ', …' : '') + ')') + ' over ' + tr.x;
    if (step) t += '; stacked: each trace drawn ' + String(+step.toPrecision(10)) + ' higher than the one before (the y axis reads true for the first only)';
    if (isFinite(tr.prom)) t += '; labels: the ' + tr.x + ' of each local maximum with a prominence of at least ' + String(tr.prom) + ' (the rule of SciPy’s find_peaks)';
    if (tr.steps && tr.steps.length) { t += '; processed: ' + tr.steps.map(q => pcText(q, tr.x)).join(', then '); const nn = S.reduce((a, q) => a.concat(q.notes || []), []); if (nn.length) t += ' (' + nn.join('; ') + ')'; }   // (item 78, slice 3)
    if (tr.grad) t += '; dashed: ' + tr.grad + ' on the right axis';
    const M = typeof trMarks === 'function' ? trMarks({ vmarks: tr.marks }) : []; if (M.length) t += '; dotted: ' + M.length + (M.length === 1 ? ' marker' : ' markers') + ' at ' + M.map(m => String(m.x) + (m.label ? ' (' + m.label + ')' : '')).join(', ');
    if (tr.xrev) t += '; the x axis runs from high to low' + (trRev(tr) ? ', as is usual for ' + trRev(tr) : '');
    if (C.excluded && C.excluded.size) t += '; ' + C.excluded.size + ' excluded ' + (C.excluded.size === 1 ? 'row is' : 'rows are') + ' left out';
    if (S.length < S0.length) t += '; only the first ' + S.length + ' of ' + S0.length + ' samples fit in one plot (at most ' + (typeof TR_MAXG === 'number' ? TR_MAXG : TR_SAMPLES) + ' traces, 200,000 points and 2 MB)';
    return t + '.';
  }

  /* (item 87, round 5) growth curves: a trace over time, one growth curve per column (or sample). Per curve, on the points above 0 in time order:
     the steepest straight line through ln(y) over GR_W consecutive points (least squares): its slope is the maximum specific growth rate, the
     doubling time ln 2 / rate, the lag the time where that line reaches ln of the first value (0 when it gets there before the first time); the
     largest value and its time; the area under the curve (the trapezoid rule). The "easy linear" method of Hall et al. 2014 without its widening
     step. Checked against NumPy (make-ref-shapes.py writes ref-shapes.json). Offered for a trace over time; never computed by itself. */
  const GR_W = 5;
  function growthOf(s) {
    const P = []; for (let i = 0; i < s.x.length; i++) if (isFinite(s.x[i]) && isFinite(s.y[i]) && s.y[i] > 0) P.push([s.x[i], s.y[i]]);
    P.sort((a, b) => a[0] - b[0]);
    const n = P.length, out = { name: s.name, n, left: s.y.length - n };
    if (n < GR_W) return Object.assign(out, { why: 'fewer than ' + GR_W + ' points above 0' });
    const t = P.map(q => q[0]), y = P.map(q => q[1]), ly = y.map(v => Math.log(v));
    let best = null;
    for (let i = 0; i + GR_W <= n; i++) {
      let mt = 0, ml = 0; for (let k = i; k < i + GR_W; k++) { mt += t[k]; ml += ly[k]; } mt /= GR_W; ml /= GR_W;
      let sxy = 0, sxx = 0; for (let k = i; k < i + GR_W; k++) { sxy += (t[k] - mt) * (ly[k] - ml); sxx += (t[k] - mt) * (t[k] - mt); }
      if (!(sxx > 0)) continue; const sl = sxy / sxx; if (!best || sl > best.mu) best = { mu: sl, a: ml - sl * mt, i };
    }
    let mx = 0; for (let i = 1; i < n; i++) if (y[i] > y[mx]) mx = i;
    let auc = 0; for (let i = 0; i + 1 < n; i++) auc += (t[i + 1] - t[i]) * (y[i] + y[i + 1]) / 2;
    Object.assign(out, { first: y[0], max: y[mx], tmax: t[mx], auc, fold: y[mx] / y[0] });
    if (!best) return Object.assign(out, { why: 'its times do not differ' });
    Object.assign(out, { from: t[best.i], to: t[best.i + GR_W - 1], mu: best.mu });
    if (!(best.mu > 0)) return Object.assign(out, { why: 'no growth: ln of its values never rises' });
    return Object.assign(out, { doubling: Math.LN2 / best.mu, lag: Math.max(0, (ly[0] - best.a) / best.mu) });
  }
  const grUnit = x => { const m = /(?:^|[_\s(])(h|hr|hrs|hours?|min|mins|minutes?|s|sec|seconds?|d|days?)\)?$/i.exec(String(x || '')); return m ? m[1].toLowerCase() : ''; };
  function growthBlock(T, st, C, tr) {
    if (tr.axis !== 'time') return null;
    if (!tr.growth) return el('div', { class: 'dw-row', 'data-ask': 'growth' }, [el('span', { class: 'muted', text: 'Growth curves? Each curve can get its growth rate, doubling time, lag and maximum.' }),
      btn('Growth per curve', () => relSet('trace', 'trace: growth per curve (rate, doubling time, lag, maximum)', { growth: true }), { 'data-do': 'growth-on' })]);
    const u = grUnit(tr.x), tu = u ? ' (' + u + ')' : '', G = traceSeries(T, tr, C.excluded).map(growthOf), f = v => isFinite(v) ? fmt(v) : '–';
    const kids = [api.ui.statsNote(), el('b', { text: 'Growth per curve' })];
    kids.push(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d', 'data-growth': 'table' }, [el('caption', { text: 'Growth of ' + nf(G.length) + (G.length === 1 ? ' curve' : ' curves') + ' over ' + tr.x }),
      el('thead', null, [el('tr', null, ['Curve', 'Growth rate (per ' + (u || 'unit of ' + tr.x) + ')', 'Doubling time' + tu, 'Lag' + tu, 'Steepest from–to' + tu, 'Maximum', 'At' + tu, 'Area under the curve'].map(h => el('th', { text: h })))]),
      el('tbody', null, G.map(g => el('tr', { 'data-curve': g.name }, [g.name, g.why ? '–' : f(g.mu), f(g.doubling), f(g.lag), g.from != null ? fmt(g.from) + '–' + fmt(g.to) : '–', f(g.max), f(g.tmax), f(g.auc)].map(c => el('td', { text: c })))))])]));
    for (const g of G) {
      if (g.why) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'growth', text: g.name + ': ' + g.why + '.' }));
      else if (g.fold < 2) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'growth', text: g.name + ' grew less than 2-fold (from ' + fmt(g.first) + ' to ' + fmt(g.max) + '): its growth rate says little.' }));
      if (g.left) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'growth-left', text: g.name + ': ' + nf(g.left) + (g.left === 1 ? ' value' : ' values') + ' at or below 0 left out (a logarithm needs values above 0).' }));
    }
    kids.push(el('p', { class: 'muted', 'data-methods': 'growth', text: 'Growth rate: the steepest straight line through the natural log of the values over ' + GR_W + ' points in a row (the “easy linear” method of Hall et al. 2014, without its widening step); doubling time = ln 2 / rate; lag = the time where that line reaches the log of the first value (0 when earlier); area under the curve by the trapezoid rule.' + (tr.steps && tr.steps.length ? ' On the processed traces (the steps above).' : '') + (C.excluded && C.excluded.size ? ' Excluded rows left out.' : '') + ' Blank wells are not subtracted.' }));
    kids.push(el('div', { class: 'dw-row' }, [btn('Save as a data set', () => saveDerived('growth', ['curve', 'growth_rate', 'doubling_time', 'lag', 'max', 'time_of_max', 'auc'], G.map(g => [g.name, g.why ? '' : g.mu, g.doubling, g.lag, g.max, g.tmax, g.auc]), 'the growth per curve (' + nf(G.length) + ' curves)', false), { 'data-do': 'growth-save', title: 'A new data set with one row per curve; this data set does not change' }),
      btn('Hide', () => relSet('trace', 'trace: growth per curve off', { growth: false }), { 'data-do': 'growth-off' })]));
    return el('div', { class: 'dw-growth', 'data-growth': 'block' }, kids);
  }
  /* ---------- (item 87, round 6) a file with extras around the table: a tidy copy ----------
     Exports often carry more than the table: title lines above it, comment lines (#), a row of units under the header, summary rows (Mean, SD,
     n…) below it, empty rows and columns, numbers written with thousands separators, a percent sign or a unit, a stray text cell in a column of
     numbers (a value below a limit, "<15"), a group named only on the first row of its block. Nothing of this is changed in the file: SiliCoDraw
     says what it found and offers a tidy copy, a NEW data set (saveDerived), with every change listed in the panel and in this data set's log.
     The rules: tidyOf below; each one only acts when the table around it says so, and a value is never guessed (a stray text cell becomes empty). */
  const TD_FOOT = /^(mean|means|average|avg|sd|s\.d\.|std|stdev|std\.? ?dev\.?|sem|s\.e\.m\.|se|s\.e\.|n|count|total|totals|sum|median|min|max|minimum|maximum|cv|%cv|cv ?%|range)\s*:?$/i;
  const tdTrim = v => String(v == null ? '' : v).trim();
  // a number as written with a convention ('.' decimal with ',' thousands, or ',' decimal with '.' thousands) and an optional unit or %: {v, unit} or null
  function tdNum(x, conv) {
    let t = tdTrim(x), unit = '';
    const m = /^([-+]?[\d.,]*\d(?:[eE][-+]?\d+)?)\s*([^\d\s.,+-][^\d]{0,11})$/.exec(t); if (m) { t = m[1]; unit = m[2].trim(); }
    if (conv === ',') { if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?([eE][-+]?\d+)?$/.test(t)) t = t.replace(/\./g, ''); t = t.replace(',', '.'); }
    else if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?([eE][-+]?\d+)?$/.test(t)) t = t.replace(/,/g, '');
    return /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t) ? { v: +t, unit } : null;
  }
  function tidyOf(rows0, dec) {
    if (!Array.isArray(rows0) || rows0.length < 3) return null;
    const notes = [], ne = r => r.filter(c => tdTrim(c) !== '').length, say1 = (n, one, many) => nf(n) + ' ' + (n === 1 ? one : many);
    let R = rows0.map(r => r.map(c => String(c == null ? '' : c)));
    { const k = R.filter(r => /^\s*#/.test(r[0] || '')).length; if (k) { R = R.filter(r => !/^\s*#/.test(r[0] || '')); notes.push({ k: 'comments', text: say1(k, 'comment line', 'comment lines') + ' (starting with #) left out' }); } }
    { const k = R.filter(r => !ne(r)).length; if (k) { R = R.filter(r => ne(r)); notes.push({ k: 'empty-rows', text: say1(k, 'empty row', 'empty rows') + ' left out' }); } }
    if (R.length < 3) return null;
    // the header: the first row as wide as most rows; the shorter lines above it are a title
    { const w = R.map(ne), cnt = new Map(); for (const x of w) cnt.set(x, (cnt.get(x) || 0) + 1);
      let m = 0, best = -1; for (const [x, c] of cnt) if (c > best || (c === best && x > m)) { m = x; best = c; }
      const h = w.findIndex(x => x >= m);
      if (h > 0 && h <= 6 && m >= 2) { notes.push({ k: 'title', text: say1(h, 'line', 'lines') + ' above the table left out (a title: “' + R.slice(0, h).map(r => r.filter(c => tdTrim(c)).join(' ')).join(' / ').slice(0, 80) + '”)' }); R = R.slice(h); } }
    const W0 = Math.max(...R.map(r => r.length)); R = R.map(r => r.concat(Array(W0 - r.length).fill('')));
    { const keep = []; for (let j = 0; j < W0; j++) if (R.some(r => tdTrim(r[j]) !== '')) keep.push(j);
      if (keep.length < W0) { notes.push({ k: 'empty-cols', text: say1(W0 - keep.length, 'empty column', 'empty columns') + ' left out' }); R = R.map(r => keep.map(j => r[j])); } }
    const nc = R[0].length; if (nc < 1) return null;
    // the conventions of the numbers: the one most cells read with, decorated or plain
    const conv = (() => { let a = 0, b = 0; for (const r of R.slice(1)) for (const c of r) { const t = tdTrim(c); if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) || /^[-+]?\d+\.\d+$/.test(t)) a++; if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) || /^[-+]?\d+,\d+$/.test(t)) b++; } return b > a ? ',' : a > b ? '.' : (dec === ',' ? ',' : '.'); })();
    const isNum = c => { const t = tdTrim(c); return t !== '' && !MISS.test(t) && !!tdNum(t, conv); };
    const numCol = (j, from) => { const v = R.slice(from).map(r => r[j]).filter(c => tdTrim(c) !== '' && !MISS.test(tdTrim(c))); return v.length >= 3 && v.filter(isNum).length >= 0.8 * v.length; };
    // a row of units under the header
    if (R.length > 3) { const u = R[1], cells = u.map((c, j) => [tdTrim(c), j]).filter(x => x[0] !== '');
      if (cells.length && cells.every(([c, j]) => !isNum(c) && c.length <= 16 && numCol(j, 2))) { notes.push({ k: 'units', text: 'a row of units under the header left out (' + cells.map(([c, j]) => tdTrim(R[0][j]) + ': ' + c).join(', ') + ')' }); R.splice(1, 1); } }
    // summary rows below the table
    { let k = 0; const lab = []; while (R.length > 3) { const r = R[R.length - 1], f = r.map(tdTrim).find(c => c !== '') || ''; if (!TD_FOOT.test(f)) break; lab.unshift(f); R.pop(); k++; }
      if (k) notes.push({ k: 'footer', text: say1(k, 'summary row', 'summary rows') + ' below the table left out (' + lab.join(', ') + ')' }); }
    const body = R.slice(1); if (body.length < 2) return null;
    // the columns of numbers: written with thousands separators, a unit or %, or with a stray text cell among them
    for (let j = 0; j < nc; j++) {
      const name = tdTrim(R[0][j]) || 'column ' + (j + 1), vals = body.map(r => tdTrim(r[j])), real = vals.filter(v => v !== '' && !MISS.test(v));
      if (real.length < 3) continue;
      const P = real.map(v => tdNum(v, conv)), okN = P.filter(Boolean).length; if (okN < 0.8 * real.length) continue;
      const plain = real.filter(v => /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(dec === ',' ? v.replace(',', '.') : v)).length;
      const units = new Set(P.filter(Boolean).map(x => x.unit).filter(Boolean)); if (units.size > 1) continue;
      const deco = okN - plain, stray = real.length - okN;
      if (!deco && !stray && conv === (dec === ',' ? ',' : '.')) continue;
      const bad = []; body.forEach((r, i) => { const v = tdTrim(r[j]); if (v === '' || MISS.test(v)) return; const x = tdNum(v, conv); if (x) r[j] = String(x.v); else { bad.push(v); r[j] = ''; } });
      if (deco || conv !== (dec === ',' ? ',' : '.')) notes.push({ k: 'numbers', text: name + ': ' + say1(deco || okN, 'value', 'values') + ' read as plain numbers' + (units.size ? ' (the unit ' + [...units][0] + ' taken off' + ([...units][0] === '%' ? '' : '; it belongs in the column name') + ')' : '') + (conv === ',' ? ' (decimal commas' + (real.some(v => /\d\.\d{3}/.test(v)) ? ', points between thousands' : '') + ')' : real.some(v => /\d,\d{3}/.test(v)) ? ' (commas between thousands)' : '') });
      if (stray) notes.push({ k: 'stray', text: name + ': ' + say1(stray, 'cell that is not a number', 'cells that are not numbers') + ' left empty, never read as a number (' + [...new Set(bad)].slice(0, 4).map(v => '“' + v + '”').join(', ') + ')' });
    }
    // a group named only on the first row of its block
    for (let j = 0; j < nc; j++) {
      const v = body.map(r => tdTrim(r[j])); if (numCol(j, 1) || v[0] === '') continue;
      const blank = v.filter(x => x === '').length, named = v.length - blank;
      if (blank < 0.25 * v.length || named > v.length / 2 || named < 2) continue;
      if (!body.every((r, i) => v[i] !== '' || r.some((c, k) => k !== j && tdTrim(c) !== ''))) continue;
      let last = ''; body.forEach(r => { if (tdTrim(r[j]) !== '') last = tdTrim(r[j]); else r[j] = last; });
      notes.push({ k: 'filled', text: tdTrim(R[0][j]) + ': named only on the first row of each block; filled down (' + say1(blank, 'cell', 'cells') + ')' });
    }
    if (!notes.some(n => n.k !== 'empty-rows' && n.k !== 'empty-cols')) return null;   // (empty rows and columns alone: the reading already skips them)
    return { head: R[0].map((h, j) => tdTrim(h) || 'column ' + (j + 1)), rows: body, notes };
  }
  function tidyR() { if (!W || !W.set) return null; if (W.tidyFor !== W.set) { W.tidyFor = W.set; try { W.tidyRes = tidyOf(W.set.rows, W.set.dec); } catch (e) { W.tidyRes = null; } } return W.tidyRes; }
  function tidyBox() {
    const R = tidyR(); if (!R) return null;
    return el('div', { class: 'dw-tidy', 'data-tidy': 'offer' }, [el('p', { class: 'dw-flag', 'data-tidy': 'what', text: 'This file holds more than the table: ' + R.notes.map(n => n.text).join('; ') + '.' }),
      el('div', { class: 'dw-row' }, [btn('Make a tidy copy (a new data set)', () => saveDerived('tidy', R.head, R.rows, 'a tidy copy (' + R.notes.map(n => n.text).join('; ') + ')', true), { 'data-do': 'tidy', title: 'A new data set with these changes; this file does not change, and its log lists them' }),
        el('span', { class: 'muted', text: 'This file does not change; the copy opens as its own data set.' })])]);
  }
  // (item 87, round 5) a table made from this data set, written as a NEW data set in data/ (this one never changes; the log says so)
  async function saveDerived(suffix, head, rows, what, open) {
    const stem = String(W.name).replace(/\.[^.]+$/, ''); let L = []; try { L = ((await ED().data.dsList()) || []).map(x => x.name); } catch (e) { L = []; }
    let nm = stem + '-' + suffix + '.csv'; for (let k = 2; L.includes(nm) && k < 1000; k++) nm = stem + '-' + suffix + '-' + k + '.csv';
    const q = v => { const x = v == null || (typeof v === 'number' && !isFinite(v)) ? '' : String(v); return /[",\n\r]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    const csv = [head].concat(rows).map(r => r.map(q).join(',')).join('\n') + '\n';
    try { await api.store.write('data/' + nm, csv, { by: KEY }); } catch (e) { say('Not saved: ' + e.message); return null; }
    await addEntry(W.A, 'export', what + ' written as a new data set: data/' + nm + ' (' + nf(rows.length) + ' rows); this data set is unchanged'); await saveA();
    say('Saved as a new data set: ' + nm);
    if (open) await openSet(nm); else draw();
    return nm;
  }
  const TR_NOT_YET = ['LOD and LOQ from the standard deviation of y-intercepts', 'baseline correction as a logged step', 'contour and waterfall plots of a matrix', 'a library match score for spectra', 'PCA', 'clustering with a dendrogram', 'volcano plots', 'violin plots', 'QC control charts', 'a confusion matrix and ROC curves from a table of labels', 'feature importance', '3D surfaces', 'alignment and warping', 'PLS-DA and LDA', 'model training', 'instrument file formats (mzML, JCAMP-DX, vendor formats)', 'limits by DIN 32645 or by signal-to-noise'];
  function tracePanel(T, st, C, tr) {
    const kids = [], nums = T.cols.filter(c => c.kind === 'number' && c.name !== tr.x && !tr.ys.includes(c.name)).map(c => [c.name, (c.computed ? 'ƒ ' : '') + c.name]);
    let s = traceSentence(tr); if (trRev(tr)) s += ' The x axis is drawn from high to low, as is usual for ' + trRev(tr) + '; you can switch it.';
    kids.push(el('p', { class: 'dw-read-s', 'data-trace-read': tr.by, text: s }));
    if (tr.ask) kids.push(el('div', { class: 'dw-row', 'data-ask': 'trace' }, [el('span', { text: 'Is this a trace: a signal over ' + tr.x + '? (Told from the values only: ' + tr.x + (tr.form === 'wide' ? ' runs one way with ' + nf(T.n) + ' distinct values.)' : ' runs one way within each sample.)') }),
      btn('Yes, a trace', () => relSet('trace', 'trace: yes, a signal over ' + tr.x, { yes: true }), { 'data-do': 'trace-yes' }), btn('No', () => relSet('trace', 'trace: no', { off: true }), { 'data-do': 'trace-no' })]));
    const promIn = el('input', { type: 'number', min: '0', step: 'any', 'aria-label': 'Least prominence of a labeled peak', placeholder: 'none', 'data-trace': 'prom' }); promIn.value = isFinite(tr.prom) ? String(tr.prom) : '';
    promIn.addEventListener('change', () => { const v = String(promIn.value).trim(); if (v !== '' && !(isFinite(+v) && +v > 0)) { say('The prominence is a number above 0'); promIn.value = isFinite(tr.prom) ? String(tr.prom) : ''; return; } relSet('trace', v ? 'trace: peak labels at a prominence of ' + v : 'trace: no peak labels', { prom: v }); });
    const mk = el('textarea', { rows: '2', 'aria-label': 'Markers: x, then a label, one per line', placeholder: 'e.g. 4.2: caffeine', 'data-trace': 'marks' }); mk.value = tr.marks;
    mk.addEventListener('change', () => { const v = String(mk.value).slice(0, 4000); if (v !== tr.marks) relSet('trace', 'trace: markers ' + (v.trim() ? v.trim().split('\n').length : 'none'), { marks: v }); });
    const rv = el('input', { type: 'checkbox', 'aria-label': 'x axis from high to low', 'data-trace': 'xrev' }); rv.checked = !!tr.xrev;
    rv.addEventListener('change', () => relSet('trace', 'trace: x axis ' + (rv.checked ? 'from high to low' : 'from low to high'), { xrev: rv.checked ? 'on' : 'off' }));
    kids.push(el('div', { class: 'dw-row' }, [
      el('label', null, ['Layout', sel([['overlay', 'overlaid'], ['stack', 'stacked (waterfall)']], tr.layout, v => relSet('trace', 'trace: ' + (v === 'stack' ? 'stacked' : 'overlaid'), { layout: v }), 'Layout of the traces')]),
      el('label', { title: 'Label each local maximum whose prominence (its height above the higher of the two lowest points on either side before a higher one) is at least this. Empty: no labels.' }, ['Peak labels: least prominence', promIn]),
      el('label', null, [rv, ' x axis from high to low']),
      el('label', null, ['Second axis', sel([['-', 'none']].concat(nums), tr.grad || '-', v => relSet('trace', 'trace: second axis ' + (v === '-' ? 'none' : v), { grad: v }), 'Second axis column')])]));
    kids.push(el('label', { class: 'dw-lab' }, ['Markers (x: label, one per line)', mk]));
    { const ST = tr.steps || [], op = W.pcOp && PC_OPS.includes(W.pcOp) ? W.pcOp : 'sg', lab = { crop: ['From', 'To'], ma: ['Window (odd)', ''], sg: ['Window (odd)', 'Degree'], max: ['', ''], area: ['', ''] }[op];   // (item 78, slice 3) processing steps
      const a = el('input', { type: 'text', 'aria-label': lab[0] || 'none', 'data-proc': 'a', placeholder: op === 'crop' ? tr.x : '' }), b = el('input', { type: 'text', 'aria-label': lab[1] || 'none', 'data-proc': 'b', placeholder: op === 'crop' ? tr.x : '' });
      a.value = op === 'sg' ? '11' : op === 'ma' ? '5' : ''; b.value = op === 'sg' ? '3' : '';
      const add = () => { const va = String(a.value).trim().replace(',', '.'), vb = String(b.value).trim().replace(',', '.'), q = op === 'crop' ? { op, lo: va === '' ? NaN : +va, hi: vb === '' ? NaN : +vb } : op === 'ma' ? { op, w: +va } : op === 'sg' ? { op, w: +va, p: +vb } : { op }, c = pcClean([q]);
        if (!c.length) { say(op === 'crop' ? 'Cropping needs two numbers' : op === 'ma' ? 'The window is an odd whole number from 3 to 999' : 'The window is an odd whole number from 3 to 999, the degree a whole number from 0 to 6 and below the window'); return; }
        relSet('trace', 'trace: step added: ' + pcText(c[0], tr.x), { steps: ST.concat(c) }); };
      if (ST.length && !isFinite(tr.prom)) kids.push(api.ui.statsNote());
      const nn = ST.length ? traceSeries(T, tr, C.excluded).reduce((x, q) => x.concat(q.notes || []), []) : [];
      kids.push(el('div', { class: 'dw-proc', 'data-trace': 'steps' }, [el('b', { text: 'Processing' }),
        el('p', { class: 'muted', text: 'Steps on top of the file, which never changes: applied in this order to every sample; the peaks, the plot and its legend text use the result. Savitzky–Golay is SciPy’s savgol_filter with its defaults (it needs an even x spacing); the moving average shortens its window at the ends; the area is the trapezoid rule over ' + tr.x + '. No baseline correction yet.' }),
        ST.length ? el('ol', { 'data-proc': 'list' }, ST.map((q, i) => el('li', null, [pcText(q, tr.x) + ' ', btn('Remove', () => relSet('trace', 'trace: step removed: ' + pcText(q, tr.x), { steps: ST.filter((_, j) => j !== i) }), { 'data-do': 'proc-del-' + i, 'aria-label': 'Remove the step ' + pcText(q, tr.x) })]))) : null,
        el('div', { class: 'dw-row' }, [el('label', null, ['Step', sel([['crop', 'crop a range'], ['max', 'normalize to the maximum'], ['area', 'normalize to the area'], ['ma', 'moving average'], ['sg', 'Savitzky–Golay smoothing']], op, v => { W.pcOp = v; draw(); }, 'Processing step')]),
          lab[0] ? el('label', null, [lab[0], a]) : null, lab[1] ? el('label', null, [lab[1], b]) : null, btn('Add step', add, { 'data-do': 'proc-add' })])]));
      for (const t of nn) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'proc', text: t + '.' })); }
    if (isFinite(tr.prom)) {
      const P = tracePeaks(T, tr, C.excluded), rows = [];
      for (const s of P) for (const q of s.peaks) rows.push([s.name, fmt(q.x), fmt(q.height), fmt(q.prom)]);
      kids.push(api.ui.statsNote());
      kids.push(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d', 'data-trace-peaks': '1' }, [el('caption', { text: 'Peaks: ' + rows.length + ' with a prominence of at least ' + String(tr.prom) }),
        el('thead', null, [el('tr', null, ['Sample', tr.x, 'Height', 'Prominence'].map(h => el('th', { text: h })))]),
        el('tbody', null, rows.slice(0, 200).map(r => el('tr', null, r.map(c => el('td', { text: c })))))])]));
      if (rows.length > 200) kids.push(el('p', { class: 'muted', text: 'The first 200 of ' + rows.length + ' peaks are listed.' }));
      kids.push(el('p', { class: 'muted', text: 'A peak is a sample higher than the one before it and than the next different one (a flat top counts once, at its middle); its prominence is its height above the higher of the lowest points on either side, each searched until a higher sample or the end of the trace. The same rule as SciPy’s find_peaks with a prominence; no smoothing or baseline is applied first.' }));
    }
    { const gb = growthBlock(T, st, C, tr); if (gb) kids.push(gb); }   // (item 87, round 5)
    kids.push(relPlot('trace', st, C));
    kids.push(el('details', { class: 'dw-other', 'data-trace': 'not-yet' }, [el('summary', { text: 'Not there yet' }), el('p', { class: 'muted', text: 'For analytical chemistry, not in SiliCoDraw yet: ' + TR_NOT_YET.join('; ') + '.' })]));
    return panel('Trace', kids, '', 'trace');
  }
  /* ---------- (item 78, slice 2) a calibration curve with LOD and LOQ ----------
     Two measurements the user says are a calibration (x = the concentration of each standard, y = its signal). Every row is a point (replicate
     injections included). The editor's calFit gives the least-squares line and the limits by ICH Q2(R2) 3.2.3.3 (DL = 3.3 σ / S, QL = 10 σ / S;
     σ = the residual SD of the line, or the SD of the blanks at concentration 0), checked against SciPy / NumPy and NIST's certified Norris values
     (make-ref-calibration.py writes ref-calibration.json). Never automatic: the reading only offers it when the column names say concentration and
     signal. The choices (on, σ) are setup steps; a result is logged the first time it is shown, like the correlation's. */
  const CAL_X = /(^|_)(conc|concentration|concentrations|amount|level|standard|std|spike|spiked|nominal|added|dose|calibrant)(_|$)|(^|_)(pg|ng|ug|µg|mg|g|fmol|pmol|nmol|umol|µmol|mmol|mol|m|mm|um|µm|nm|ppm|ppb|ppt|percent|pct)_?(per_?)?(ul|µl|ml|l|g|kg|mg)?$/i;
  const CAL_Y = /(^|_)(signal|area|areas|response|absorbance|abs|intensity|height|counts|cps|fluorescence|peak|peak_area|od|au|mau|current|emission)(_|$)/i;
  const calLooks = xy => !!xy && CAL_X.test(String(xy.x).replace(/\s+/g, '_')) && CAL_Y.test(String(xy.y).replace(/\s+/g, '_'));
  // a table of numbers only, one column named as a concentration and another as a signal: not one column per group (the first reading reads it as
  // two measurements, and the Two measurements panel offers the calibration) -> {x, y} or null
  function readCal(T) {
    if (!T || !T.n || T.cols.some(c => c.kind !== 'number' && c.kind !== 'bin')) return null;
    const N = T.cols.filter(c => c.kind === 'number'), nm = c => String(c.name).replace(/\s+/g, '_'), x = N.find(c => CAL_X.test(nm(c))), y = N.find(c => c !== x && CAL_Y.test(nm(c)));
    return x && y ? { x: x.name, y: y.name } : null;
  }
  function calOf(T, st) {
    const u = st && st.cal; if (!u || !u.on || !T || !T.n || st.shape === 'wide') return null;
    const xy = xyOf(T, st); if (!xy) return null;
    return { x: xy.x, y: xy.y, only: xy.only || '', sig: u.sig === 'blank' || u.sig === 'none' ? u.sig : 'resid' };
  }
  const calPoints = (T, st, cal, ex) => xyPoints(T, st, { x: cal.x, y: cal.y, points: 'rows', only: cal.only }, ex);   // every row a point
  const calStats = (P, sig) => P && typeof calFit === 'function' ? calFit(P.x, P.y, sig) : null;
  const sigWords = (sig, F) => sig === 'blank' ? 'the SD of the ' + (F && F.nBlank != null ? F.nBlank + ' ' : '') + 'blank responses (concentration 0)' : sig === 'none' ? 'none' : 'the residual SD of the line';
  function calKey(A, st, cal) { return api.sha256Sync(canon({ kind: 'calib', setup: setupOf(st), cal: { x: cal.x, y: cal.y, only: cal.only, sig: cal.sig }, rule: st.rule || null, hand: (st.hand || []).map(h => h.row).sort((a, b) => a - b), values: A.versions[A.versions.length - 1].values.sha256 })); }
  const sumCal = F => F ? { n: F.n, k: F.k, slope: F.slope, intercept: F.intercept, r2: F.r2, sres: F.sres, sdBlank: isFinite(F.sdBlank) ? F.sdBlank : null, nBlank: F.nBlank, sig: F.sig, lod: isFinite(F.lod) ? F.lod : null, loq: isFinite(F.loq) ? F.loq : null } : null;
  function calWarn(F, cal) {   // what to look at before using the limits (each a fact about this table, never a block)
    const w = [];
    if (!F || !isFinite(F.slope)) return w;
    if (F.k < 5) w.push(['few', 'Only ' + F.k + ' different concentrations: ICH Q2(R2) recommends a minimum of five concentrations to assess a linear response.']);
    if (isFinite(F.loq) && isFinite(F.xMinPos) && F.loq < F.xMinPos) w.push(['below', 'The LOQ (' + fmt(F.loq) + ') lies below the lowest standard above 0 (' + fmt(F.xMinPos) + '): the limits are extrapolated below the calibrated range. ICH Q2(R2) asks for a specific calibration curve with samples in the range of the limits.']);
    if (cal.sig === 'blank' && F.nBlank > 0 && F.nBlank < 3) w.push(['blanks', 'Only ' + F.nBlank + ' blanks: a standard deviation from so few is very uncertain.']);
    return w;
  }
  function calRows(F, u) {
    if (!F || !isFinite(F.slope)) return [['n', nf(F ? F.n : 0) + ' ' + u]];
    const L = [['n', nf(F.n) + ' ' + u], ['Concentrations', nf(F.k) + (F.nBlank ? ' (' + nf(F.nBlank) + ' rows at 0)' : '')], ['Slope S', fmt(F.slope) + ' ± ' + fmt(F.seSlope) + ' SE'], ['Intercept', fmt(F.intercept) + ' ± ' + fmt(F.seIntercept) + ' SE'], ['R²', fmt(F.r2)], ['Residual SD', fmt(F.sres)]];
    if (F.sig === 'blank') L.push(['SD of the blanks', isFinite(F.sdBlank) ? fmt(F.sdBlank) + ' (' + nf(F.nBlank) + ')' : 'not computed']);
    if (F.sig !== 'none') L.push(['LOD = 3.3 σ / S', isFinite(F.lod) ? fmt(F.lod) : 'not computed'], ['LOQ = 10 σ / S', isFinite(F.loq) ? fmt(F.loq) : 'not computed']);
    return L;
  }
  function calPanel(T, st, C, cal) {
    const kids = [api.ui.statsNote()], Pk = calPoints(T, st, cal, C.excluded) || { x: [], rows: 0 }, F0 = calStats(Pk, cal.sig);
    kids.push(el('p', { class: 'dw-read-s', 'data-cal-read': '1', text: 'Calibration curve: ' + cal.y + ' (signal) against ' + cal.x + ' (concentration)' + (cal.only ? ', ' + st.group + ' ' + cal.only + ' only' : '') + '; ' + nf(Pk.x.length) + ' rows, every row a point (replicates included)' + (F0 ? ', ' + nf(F0.k) + ' concentrations' + (F0.nBlank ? ', ' + nf(F0.nBlank) + ' blanks at 0' : '') : '') + '.' }));
    kids.push(el('div', { class: 'dw-row' }, [
      el('label', { title: 'Which standard deviation σ goes into LOD = 3.3 σ / S and LOQ = 10 σ / S (ICH Q2(R2), 3.2.3.3; S = the slope)' }, ['σ', sel([['resid', 'residual SD of the line'], ['blank', 'SD of the blanks (concentration 0)'], ['none', 'no LOD or LOQ']], cal.sig, v => relSet('cal', 'calibration: σ = ' + sigWords(v), { sig: v }), 'Standard deviation for the limits')]),
      btn('Show results', () => showRel('cal'), { class: 'primary', 'data-do': 'cal-show', disabled: Pk.x.length < 3 }),
      btn('Not a calibration', () => relSet('cal', 'calibration: off', { on: false }), { 'data-do': 'cal-off' })]));
    if (Pk.x.length < 3) { kids.push(el('p', { class: 'dw-flag', text: 'A calibration line needs 3 or more points.' })); return panel('Calibration', kids, '', 'cal'); }
    if (relShown(W.A, calKey(W.A, st, cal))) kids.push(calResults(T, st, C, cal));
    else kids.push(el('p', { class: 'dw-flag dw-res dw-stale', text: 'Press Show results for the calibration line, its LOD and LOQ (with and without the exclusions).' }));
    kids.push(relPlot('calib', st, C));
    return panel('Calibration', kids, '', 'cal');
  }
  function calResults(T, st, C, cal) {
    const Pa = calPoints(T, st, cal, null), Pk = calPoints(T, st, cal, C.excluded), A = calStats(Pa, cal.sig), K = calStats(Pk, cal.sig), ex = Pa.rows !== Pk.rows, kids = [];
    const LK = calRows(K, 'rows'), LA = ex ? calRows(A, 'rows') : null;
    kids.push(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d dw-wrap', 'data-cal-res': '1' }, [el('caption', { text: 'Results' }),
      el('thead', null, [el('tr', null, [el('th', { text: '' }), el('th', { text: ex ? 'Exclusions in force' : 'All data' })].concat(ex ? [el('th', { text: 'All data' })] : []))]),
      el('tbody', null, LK.map((r, i) => el('tr', { 'data-stat': r[0].split(/[ =]/)[0].toLowerCase() }, [el('td', { text: r[0], title: r[0] }), el('td', { text: r[1] })].concat(ex ? [el('td', { text: LA[i] ? LA[i][1] : '' })] : []))))])]));
    for (const [k, t] of calWarn(K, cal)) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'cal-' + k, text: t }));
    if (K && K.why && K.sig !== 'none') kids.push(el('p', { class: 'dw-flag', 'data-warn': 'cal-none', text: 'LOD and LOQ are not computed: ' + K.why + '.' }));
    if (K && isFinite(K.slope)) {
      const rows = Pk.x.map((x, i) => { const yh = K.intercept + K.slope * x; return [fmt(x), fmt(Pk.y[i]), fmt(yh), fmt(Pk.y[i] - yh)]; });
      kids.push(el('details', { class: 'dw-other', 'data-cal': 'residuals' }, [el('summary', { text: 'Residuals (' + nf(rows.length) + ')' }), el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d' }, [
        el('thead', null, [el('tr', null, [cal.x, cal.y, 'Fitted', 'Residual'].map(h => el('th', { text: h })))]),
        el('tbody', null, rows.slice(0, 200).map(r => el('tr', null, r.map(c => el('td', { text: c })))))])]),
        rows.length > 200 ? el('p', { class: 'muted', text: 'The first 200 of ' + nf(rows.length) + ' rows are listed.' }) : null,
        el('p', { class: 'muted', text: 'ICH Q2(R2) asks to look at the residuals: a pattern in them (a curve, a funnel) means a straight line does not describe the response.' })]));
    }
    kids.push(el('p', { 'data-methods': 'cal', text: (typeof cbMethods === 'function' ? cbMethods(K) : '') + (st.rule ? ' Exclusions: ' + ruleText(st.rule) + '.' : '') + ((st.hand || []).length ? ' ' + st.hand.length + ' rows excluded by hand; see the analysis log.' : '') }));
    kids.push(api.ui.statsNote());
    return el('div', { class: 'dw-res' }, kids);
  }
  function calCaption(st, C) {
    const cal = calOf(C.T, st), P = cal && calPoints(C.T, st, cal, C.excluded), F = calStats(P, cal ? cal.sig : 'resid'); if (!F) return '';
    let t = 'Dots: each standard (every row, n = ' + nf(F.n) + (cal.only ? ', ' + st.group + ' ' + cal.only : '') + '); line: the least-squares fit over the range of the standards';
    if (isFinite(F.lod)) t += '; dashed: LOD = 3.3 σ / S = ' + fmt(F.lod) + ' and LOQ = 10 σ / S = ' + fmt(F.loq) + ' (ICH Q2(R2); σ = ' + sigWords(F.sig, F) + ', S = the slope); estimates, to be confirmed with samples near the limits';
    else if (F.sig !== 'none' && F.why) t += '; no LOD or LOQ: ' + F.why;
    if (C.excluded.size) t += '; excluded rows are not drawn';
    return t + '.';
  }
  function calProps(st, C, base) {   // the editor's dplot kind "calib": the points kept, the σ chosen
    const cal = calOf(C.T, st), P = cal && calPoints(C.T, st, cal, C.excluded); if (!P) return Object.assign(base, { kind: 'calib', table: '', colX: '', colY: '', colGroup: '', order: '' });
    const rows = [[cal.x, cal.y]]; P.x.forEach((x, i) => rows.push([String(x), String(P.y[i])]));
    return Object.assign(base, { kind: 'calib', table: ED().data.dtTsv(rows), colX: cal.x, colY: cal.y, colGroup: '', order: '', xlabel: axisLabel(cal.x), ylabel: axisLabel(cal.y), lim: cal.sig, exTable: '' });
  }
  /* ---------- (item 87, round 4) a dose-response curve: the four-parameter logistic, the EC50 ----------
     Two measurements the user says are doses and responses (x = the dose or concentration, y = the response); every row is a point. The curve
     y = bottom + (top − bottom) / (1 + 10^((logEC50 − x) · hill)), x = log10 of the dose, fitted by least squares: STATS.fit4pl, the one computation the
     editor's plot kind "dose" draws too (checked against scipy.optimize.curve_fit in stats-ref.json and ref-analyses.json). Rows at dose 0 (controls) are
     not on a log axis: left out of the curve, and said. Never automatic: offered under Two measurements when the doses span 10-fold or more over 5 or
     more doses, and said why when the column is named as a dose; the questions offer it too. */
  const DOSE_X = /(^|_)(dose|doses|dosage|conc|concentration|concentrations|um|µm|nm|mm|pm|molar|mg_?kg|ug_?ml|µg_?ml|ng_?ml|mg_?l|inhibitor|agonist|ligand)(_|$)/i;
  const doseSpan = (T, name) => { const c = T.cols.find(x => x.name === name); if (!c || c.kind !== 'number') return null; const p = [...new Set(c.num.filter(v => isFinite(v) && v > 0))]; if (p.length < 5) return null; const lo = Math.min(...p), hi = Math.max(...p); return hi / lo >= 10 ? { k: p.length, lo, hi } : null; };
  const doseLooks = (T, xy) => !!xy && DOSE_X.test(String(xy.x).replace(/\s+/g, '_')) && !/log/i.test(xy.x) && !!doseSpan(T, xy.x);
  // a calibration's names (conc_ng_ml against peak_area) also fit a dose series: the calibration is offered first unless the x names a dose or the y a response
  const doseFirst = (T, xy) => doseLooks(T, xy) && (!calLooks(xy) || /(^|_)(dose|doses|dosage|inhibitor|agonist|ligand)(_|$)/i.test(String(xy.x).replace(/\s+/g, '_')) || /(^|_)response(_|$)/i.test(String(xy.y).replace(/\s+/g, '_')));
  function readDose(T) {   // a number column named as a dose over 5 or more doses spanning 10-fold or more, and another number column -> {x, y} or null
    if (!T || !T.n) return null;
    const N = T.cols.filter(c => c.kind === 'number' && !c.computed), nm = c => String(c.name).replace(/\s+/g, '_'), x = N.find(c => DOSE_X.test(nm(c)) && !/log/i.test(c.name) && doseSpan(T, c.name));
    const y = x && (N.find(c => c !== x && /(^|_)(response|resp|viability|inhibition|activity|effect|survival|growth|binding|signal|percent|pct|od|absorbance|fluorescence|luminescence|rlu)(_|$)/i.test(nm(c))) || N.find(c => c !== x && !/^(id|row|index|n|no|number|well|replicate|rep)$/i.test(c.name)));
    return x && y ? { x: x.name, y: y.name } : null;
  }
  function doseOf(T, st) {
    const u = st && st.dr; if (!u || !u.on || !T || !T.n || st.shape === 'wide' || (st.cal && st.cal.on)) return null;
    const xy = xyOf(T, st); if (!xy) return null;
    return { x: xy.x, y: xy.y, only: xy.only || '' };
  }
  const dosePoints = (T, st, d, ex) => xyPoints(T, st, { x: d.x, y: d.y, points: 'rows', only: d.only }, ex);   // every row a point
  function doseFit(P) {   // the same filter as the editor's plot: doses above 0 on the log axis; 0 and below counted and said
    if (!P) return null; const S = ED().stats.STATS, lx = [], y = []; let zero = 0, neg = 0;
    P.x.forEach((x, i) => { if (x === 0) zero++; else if (x < 0) neg++; else { lx.push(Math.log10(x)); y.push(P.y[i]); } });
    const F = S.fit4pl(lx, y); F.zero = zero; F.neg = neg; F.yLo = y.length ? Math.min(...y) : NaN; F.yHi = y.length ? Math.max(...y) : NaN; return F;
  }
  function doseKey(A, st, d) { return api.sha256Sync(canon({ kind: 'dose', setup: setupOf(st), dose: { x: d.x, y: d.y, only: d.only }, rule: st.rule || null, hand: (st.hand || []).map(h => h.row).sort((a, b) => a - b), values: A.versions[A.versions.length - 1].values.sha256 })); }
  const ecName = F => F && F.hill < 0 ? 'IC50' : 'EC50';
  const sumDose = F => !F ? null : F.converged ? { n: F.n, k: F.k, zero: F.zero, ec50: F.ec50, logEC50: F.logEC50, hill: F.hill, bottom: F.bottom, top: F.top, r2: F.r2, ss: F.ss, ci: { ec50: F.ci.ec50.slice() }, why: F.why || '' } : { n: F.n, k: F.k, zero: F.zero, why: F.why || '' };
  function doseWarn(F) {   // facts about this fit to look at before using the EC50 (never a block)
    const w = []; if (!F || !F.converged) return w;
    if (F.k < 5) w.push(['few', 'Only ' + F.k + ' doses: a curve of 4 parameters rests on few points; 5 or more doses spread over the whole response are usual.']);
    const span = F.yHi - F.yLo;
    if (span > 0 && (F.top > F.yHi + 0.2 * span || F.bottom < F.yLo - 0.2 * span)) w.push(['plateau', 'The curve’s ' + (F.top > F.yHi + 0.2 * span ? 'top' : 'bottom') + ' lies well beyond the responses measured: the doses do not reach that plateau, so it is extrapolated, and the ' + ecName(F) + ' with it.']);
    if (F.outside) w.push(['outside', 'The ' + ecName(F) + ' lies outside the doses tested: an extrapolation, to be confirmed with doses around it.']);
    if (F.zero) w.push(['zero', F.zero + (F.zero === 1 ? ' row' : ' rows') + ' at dose 0 (controls) cannot be placed on a log axis: left out of the curve. To use them as the bottom or the top, normalize the responses to them first (a computed column).']);
    if (F.neg) w.push(['neg', F.neg + (F.neg === 1 ? ' row' : ' rows') + ' with a dose below 0 left out (if the column holds log doses already, the curve needs the doses themselves).']);
    return w;
  }
  function doseRows(F, u) {
    const ci = a => a && isFinite(a[0]) ? ' (' + fmt(a[0]) + ' to ' + fmt(a[1]) + ')' : '';
    if (!F || !F.converged) return [['n', nf(F ? F.n : 0) + ' ' + u]];
    return [['n', nf(F.n) + ' ' + u], ['Doses', nf(F.k)], [ecName(F) + ' (95% CI)', fmt(F.ec50) + ci(F.ci.ec50)], ['log ' + ecName(F), fmt(F.logEC50) + ' ± ' + fmt(F.se.logEC50) + ' SE'], ['Hill slope (95% CI)', fmt(F.hill) + ci(F.ci.hill)],
      ['Bottom (95% CI)', fmt(F.bottom) + ci(F.ci.bottom)], ['Top (95% CI)', fmt(F.top) + ci(F.ci.top)], ['R²', fmt(F.r2)], ['Residual SD', fmt(F.sres)]];
  }
  function dosePanel(T, st, C, d) {
    const kids = [api.ui.statsNote()], Pk = dosePoints(T, st, d, C.excluded) || { x: [], rows: 0 }, F0 = doseFit(Pk);
    kids.push(el('p', { class: 'dw-read-s', 'data-dose-read': '1', text: 'Dose–response curve: ' + d.y + ' (response) against ' + d.x + ' (dose, on a log axis)' + (d.only ? ', ' + st.group + ' ' + d.only + ' only' : '') + '; ' + nf(Pk.x.length) + ' rows, every row a point (replicates included)' + (F0 ? ', ' + nf(F0.k) + ' doses above 0' : '') + '.' }));
    kids.push(el('div', { class: 'dw-row' }, [btn('Show results', () => showRel('dose'), { class: 'primary', 'data-do': 'dose-show', disabled: !F0 || F0.k < 4 || Pk.x.length < 5 }),
      btn('Not a dose–response curve', () => { act('setup', 'dose–response: off', s => { s.dr = { on: false }; }); saveA(); draw(); syncPlots('dose–response: off'); }, { 'data-do': 'dose-off' })]));
    if (!F0 || F0.k < 4 || Pk.x.length < 5) { kids.push(el('p', { class: 'dw-flag', text: 'A dose–response curve needs 5 or more points at 4 or more doses above 0.' })); return panel('Dose–response', kids, '', 'dose'); }
    if (relShown(W.A, doseKey(W.A, st, d))) kids.push(doseResults(T, st, C, d));
    else kids.push(el('p', { class: 'dw-flag dw-res dw-stale', text: 'Press Show results for the fitted curve and its ' + ecName(F0) + ' (with and without the exclusions).' }));
    kids.push(relPlot('dose', st, C));
    return panel('Dose–response', kids, '', 'dose');
  }
  function doseResults(T, st, C, d) {
    const Pa = dosePoints(T, st, d, null), Pk = dosePoints(T, st, d, C.excluded), A = doseFit(Pa), K = doseFit(Pk), ex = Pa.rows !== Pk.rows, kids = [];
    const LK = doseRows(K, 'rows'), LA = ex ? doseRows(A, 'rows') : null;
    kids.push(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d dw-wrap', 'data-dose-res': '1' }, [el('caption', { text: 'Results' }),
      el('thead', null, [el('tr', null, [el('th', { text: '' }), el('th', { text: ex ? 'Exclusions in force' : 'All data' })].concat(ex ? [el('th', { text: 'All data' })] : []))]),
      el('tbody', null, LK.map((r, i) => el('tr', { 'data-stat': r[0].split(/[ (]/)[0].toLowerCase() }, [el('td', { text: r[0] }), el('td', { text: r[1] })].concat(ex ? [el('td', { text: LA[i] ? LA[i][1] : '' })] : []))))])]));
    if (K && !K.converged) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'dose-none', text: 'No curve: ' + K.why + '.' }));
    else if (K && K.why) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'dose-undetermined', text: K.why[0].toUpperCase() + K.why.slice(1) + ': the intervals cannot be computed.' }));
    for (const [k, t] of doseWarn(K)) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'dose-' + k, text: t }));
    kids.push(el('p', { class: 'muted', text: 'The ' + ecName(K) + ' is the dose at which the response is halfway between the bottom and the top of the curve. The Hill slope says how steep the curve is (1 is the usual shape; negative when the response falls with the dose).' }));
    kids.push(el('p', { 'data-methods': 'dose', text: (typeof drMethods === 'function' ? drMethods(K, { zero: K ? K.zero : 0 }) : '') + (st.rule ? ' Exclusions: ' + ruleText(st.rule) + '.' : '') + ((st.hand || []).length ? ' ' + st.hand.length + ' rows excluded by hand; see the analysis log.' : '') }));
    kids.push(api.ui.statsNote());
    return el('div', { class: 'dw-res' }, kids);
  }
  function doseCaption(st, C) {
    const d = doseOf(C.T, st), P = d && dosePoints(C.T, st, d, C.excluded), F = doseFit(P); if (!F) return '';
    let t = 'Dots: every row (n = ' + nf(F.n) + (d.only ? ', ' + st.group + ' ' + d.only : '') + '), the dose on a log axis';
    if (F.converged) t += '; curve: the four-parameter logistic fit over the doses tested; dashed: the ' + ecName(F) + ' = ' + fmt(F.ec50) + ' (95% CI ' + fmt(F.ci.ec50[0]) + ' to ' + fmt(F.ci.ec50[1]) + ')' + (F.outside ? ', outside the doses tested' : '');
    else if (F.why) t += '; no curve: ' + F.why;
    if (F.zero) t += '; ' + F.zero + ' rows at dose 0 are not drawn (no place on a log axis)';
    if (C.excluded.size) t += '; excluded rows are not drawn';
    return t + '.';
  }
  function doseProps(st, C, base) {   // the editor's dplot kind "dose": the points kept
    const d = doseOf(C.T, st), P = d && dosePoints(C.T, st, d, C.excluded); if (!P) return Object.assign(base, { kind: 'dose', table: '', colX: '', colY: '', colGroup: '', order: '' });
    const rows = [[d.x, d.y]]; P.x.forEach((x, i) => rows.push([String(x), String(P.y[i])]));
    return Object.assign(base, { kind: 'dose', table: ED().data.dtTsv(rows), colX: d.x, colY: d.y, colGroup: '', order: '', xlabel: axisLabel(d.x), ylabel: axisLabel(d.y), exTable: '' });
  }
  function doseOn(xy, label) {   // turn the curve on for these two columns (and the calibration off: one reading of two measurements at a time)
    const T = curAT(), r = doseLooks(T, xy) ? xy : readDose(T) || xy;
    act('setup', label || 'dose–response: ' + r.y + ' against ' + r.x, s => { s.dr = { on: true }; if (s.cal) s.cal = Object.assign({}, s.cal, { on: false }); s.xy = Object.assign({}, s.xy || {}, { x: r.x, y: r.y, points: '', only: (s.xy || {}).only || '' }); delete s.xy.by; });
    saveA(); draw(); syncPlots('dose–response on');
  }
  /* ---------- (item 78, slice 3) a mass spectrum (sticks, the mirror plot) and a matrix (a heat map) ----------
     A mass spectrum: a column named as m/z (by its name only, never told from the values) and the intensity of one or more spectra, one column each,
     or the long form (m/z, intensity, spectrum). Drawn by the editor's dplot kind "stick": vertical sticks, the N most intense labeled with their m/z as
     written in the file; each spectrum relative to its base peak (= 100) or absolute; with two spectra or more, the mirror plot (one above, one below the
     same m/z axis). No library match score: none is checked here. A matrix: a first column of row headers and three or more columns whose headers are
     all numbers (drift times, say): the editor's kind "heat", a colorblind-safe color scale with its legend; missing cells crossed out, never read as 0.
     The file is never changed: the choices are setup steps, undone like any other. Checked against NumPy (make-ref-spectra.py writes ref-spectra.json). */
  const SP_MAX = 30, SP_LAB = 50;
  const spNumTxt = (raw, x) => { const s = String(raw == null ? '' : raw).trim(); return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) && +s === x ? s.replace(/^\+/, '') : String(x); };   // the m/z as written (105.0700 stays so)
  function readSpec(T) { return T && typeof T === 'object' ? ocOf(T, 'spec78', () => readSpec0(T)) : null; }
  function readSpec0(T) {
    if (!T || !T.n) return null;
    const nums = T.cols.filter(c => c.kind === 'number' || c.kind === 'bin'), texts = T.cols.filter(c => c.kind !== 'number' && c.kind !== 'bin');
    const x = nums.find(c => trAxis(c.name) === 'mz'); if (!x || !x.num.some(v => isFinite(v))) return null;
    const val = c => c !== x && !RD_ROWNO.has(rdWords(c.name).join('')) && c.num.some(v => isFinite(v));
    if (!texts.length) { const all = nums.filter(val).map(c => c.name); return all.length ? { form: 'wide', x: x.name, ys: all.slice(0, SP_MAX), samples: all.slice(0, SP_MAX), y: '', sample: '', cut: Math.max(0, all.length - SP_MAX) } : null; }
    if (texts.length === 1) {
      const G = texts[0], y = nums.find(val); if (!y) return null;
      const names = [], seen = new Set(); let cut = 0;
      for (let i = 0; i < T.n; i++) { const g = String(G.raw[i] == null ? '' : G.raw[i]).trim(); if (!g || seen.has(g)) continue; seen.add(g); if (names.length >= SP_MAX) cut++; else names.push(g); }
      return names.length ? { form: 'long', x: x.name, ys: [y.name], samples: names, y: y.name, sample: G.name, cut } : null;
    }
    return null;
  }
  // the spectrum in force: the reading with the user's choices (st.spec: {off, mirror: '' | 'on' | 'off', top, bot, labN, rel: 'rel' | 'abs'})
  function specOf(T, st) {
    const u = (st && st.spec) || {}; if (u.off || (st && st.shape === 'wide')) return null;
    const r = readSpec(T); if (!r) return null;
    const S = r.samples, top = S.includes(u.top) ? u.top : S[0], bot = S.includes(u.bot) && u.bot !== top ? u.bot : (S.find(n => n !== top) || '');
    const mirror = S.length >= 2 && (u.mirror === 'on' || (u.mirror !== 'off' && S.length === 2));
    const lab = u.labN != null && String(u.labN).trim() !== '' && isFinite(+u.labN) ? Math.max(0, Math.min(SP_LAB, Math.floor(+u.labN))) : 5;
    return Object.assign({}, r, { top, bot: mirror ? bot : '', mirror, labN: lab, rel: u.rel === 'abs' ? 'abs' : 'rel', by: Object.keys(u).length ? 'user' : 'reading' });
  }
  // every spectrum as read (the rows excluded by hand left out): [{name, x, y, raw, rows, neg, miss}]; a blank intensity is no peak there
  function specSeries(T, sp, ex) {
    const col = n => T.cols.find(c => c.name === n), X = col(sp.x), by = new Map(sp.samples.map(n => [n, { name: n, x: [], y: [], raw: [], rows: [], neg: 0, miss: 0 }]));
    if (!X) return [...by.values()];
    const add = (s, i, Y) => { if (ex && ex.has(i + 1)) return; const a = X.num[i], b = Y.num[i]; if (!isFinite(a) || !isFinite(b)) { s.miss++; return; } if (b < 0) { s.neg++; return; } s.x.push(a); s.y.push(b); s.raw.push(X.raw[i]); s.rows.push(i + 1); };
    if (sp.form === 'wide') { for (const n of sp.ys) { const Y = col(n); if (Y) for (let i = 0; i < T.n; i++) add(by.get(n), i, Y); } }
    else { const Y = col(sp.y), G = col(sp.sample); if (Y && G) for (let i = 0; i < T.n; i++) { const s = by.get(String(G.raw[i] == null ? '' : G.raw[i]).trim()); if (s) add(s, i, Y); } }
    return [...by.values()];
  }
  // the N most intense peaks of one spectrum, by the editor's own rule (stTop: largest first, ties in the order of the file), with the relative intensity
  function specTop(s, n) {
    let base = -Infinity; for (const v of s.y) if (v > base) base = v;
    const I = typeof stTop === 'function' ? stTop(s.y, n) : [];
    return { base, peaks: I.map(i => ({ mz: s.x[i], label: spNumTxt(s.raw[i], s.x[i]), y: s.y[i], rel: base > 0 ? s.y[i] * 100 / base : NaN, row: s.rows[i] })) };
  }
  const spDrawn = sp => sp.mirror ? [sp.top, sp.bot] : [sp.top];
  const spWhat = sp => sp.form === 'wide' ? (sp.ys.length === 1 ? sp.ys[0] : nf(sp.ys.length) + ' spectra (' + sp.ys.slice(0, 6).join(', ') + (sp.ys.length > 6 ? ', …' : '') + ')') : sp.y + ' of ' + nf(sp.samples.length) + (sp.samples.length === 1 ? ' spectrum' : ' spectra') + ' (' + sp.samples.slice(0, 6).join(', ') + (sp.samples.length > 6 ? ', …' : '') + ', in ' + sp.sample + ')';
  function specSentence(sp) { return 'A mass spectrum: ' + spWhat(sp) + ' over ' + sp.x + '.'; }
  function specProps(st, C, base) {   // the dplot kind "stick": the drawn spectra in the long form (m/z as written, intensity, spectrum), the choices in force
    const T = C.T, sp = specOf(T, st); if (!sp) return Object.assign(base, { kind: 'stick', table: '', colX: '', colY: '', colGroup: '', order: '' });
    const keep = spDrawn(sp), S = specSeries(T, sp, C.excluded).filter(s => keep.includes(s.name)).sort((a, b) => keep.indexOf(a.name) - keep.indexOf(b.name));
    const yN = sp.form === 'long' ? sp.y : 'intensity', gN = sp.form === 'long' ? sp.sample : (sp.x === 'spectrum' ? 'spectrum name' : 'spectrum'), rows = [[sp.x, yN, gN]];
    for (const s of S) for (let i = 0; i < s.x.length; i++) rows.push([spNumTxt(s.raw[i], s.x[i]), String(s.y[i]), s.name]);
    return Object.assign(base, { kind: 'stick', table: ED().data.dtTsv(rows), colX: sp.x, colY: yN, colGroup: gN, order: keep.join('\n'), labN: String(sp.labN), yrel: sp.rel, mirror: sp.mirror,
      xlabel: 'm/z', ylabel: sp.rel === 'rel' ? 'Relative intensity (%)' : axisLabel(sp.form === 'long' ? sp.y : 'intensity'), legend: sp.mirror, exTable: '' });
  }
  function specCaption(st, C) {
    const sp = specOf(C.T, st); if (!sp) return '';
    const keep = spDrawn(sp), S = specSeries(C.T, sp, C.excluded).filter(s => keep.includes(s.name)), neg = S.reduce((t, s) => t + s.neg, 0);
    let t = 'Sticks: ' + (sp.mirror ? sp.top + ' above and ' + sp.bot + ' below the same m/z axis (a mirror plot)' : 'the peaks of ' + sp.top) + '; intensity ' + (sp.rel === 'rel' ? 'relative to each spectrum’s base peak (its largest peak = 100)' : 'as in the table' + (sp.mirror ? ', one scale for both' : ''));
    if (sp.labN) t += '; labels: the m/z of the ' + sp.labN + ' most intense peaks' + (sp.mirror ? ' of each' : '');
    if (neg) t += '; ' + neg + (neg === 1 ? ' intensity' : ' intensities') + ' below 0 left out';
    if (C.excluded && C.excluded.size) t += '; ' + C.excluded.size + ' excluded ' + (C.excluded.size === 1 ? 'row is' : 'rows are') + ' left out';
    if (sp.mirror) t += '; no match score is computed';
    return t + '.';
  }
  const SP_NOT_YET = ['a library match score (no score is checked here yet)', 'isotope patterns', 'centroiding of a profile spectrum', 'a search in a spectral library'];
  function specPanel(T, st, C, sp) {
    const kids = [api.ui.statsNote()], S = specSeries(T, sp, C.excluded), keep = spDrawn(sp), names = sp.samples.map(n => [n, n]);
    const nPk = S.reduce((t, s) => t + s.x.length, 0), blank = S.reduce((t, s) => t + s.miss, 0), neg = S.reduce((t, s) => t + s.neg, 0);
    kids.push(el('p', { class: 'dw-read-s', 'data-spec-read': sp.by, text: specSentence(sp) + ' ' + nf(nPk) + (nPk === 1 ? ' peak' : ' peaks') + (sp.form === 'wide' && blank ? ' (' + nf(blank) + ' blank cells read as no peak there)' : '') + '.' }));
    const labIn = el('input', { type: 'number', min: '0', max: String(SP_LAB), step: '1', 'aria-label': 'How many peaks to label, the most intense first', 'data-spec': 'labN' }); labIn.value = String(sp.labN);
    labIn.addEventListener('change', () => { const v = String(labIn.value).trim(), n = Math.floor(+v); if (v === '' || !isFinite(n) || n < 0 || n > SP_LAB) { say('The number of labels is a whole number from 0 to ' + SP_LAB); labIn.value = String(sp.labN); return; } if (n !== sp.labN) relSet('spec', n ? 'spectrum: labels on the ' + n + ' most intense peaks' : 'spectrum: no peak labels', { labN: String(n) }); });
    kids.push(el('div', { class: 'dw-row' }, [
      sp.samples.length >= 2 ? el('label', null, ['Draw', sel([['off', 'sticks: one spectrum'], ['on', 'mirror plot: two spectra']], sp.mirror ? 'on' : 'off', v => relSet('spec', v === 'on' ? 'spectrum: mirror plot' : 'spectrum: one spectrum', { mirror: v }), 'Draw the spectrum as')]) : null,
      sp.samples.length >= 2 ? el('label', null, [sp.mirror ? 'Above' : 'Spectrum', sel(names, sp.top, v => relSet('spec', 'spectrum: ' + v + (sp.mirror ? ' above' : ''), { top: v }), 'Spectrum drawn above')]) : null,
      sp.mirror ? el('label', null, ['Below', sel(names.filter(x => x[0] !== sp.top), sp.bot, v => relSet('spec', 'spectrum: ' + v + ' below', { bot: v }), 'Spectrum drawn below')]) : null,
      el('label', { title: 'The m/z of the most intense peaks of each drawn spectrum, as written in the file (ties: the one higher up in the file first). 0: no labels.' }, ['Peak labels: the most intense', labIn]),
      el('label', null, ['Intensity', sel([['rel', 'relative (base peak = 100)'], ['abs', 'absolute (as in the table)']], sp.rel, v => relSet('spec', 'spectrum: intensity ' + (v === 'abs' ? 'absolute' : 'relative'), { rel: v }), 'Intensity scale')]),
      btn(readTrace(T) ? 'Draw as a line' : 'Not a mass spectrum', () => relSet('spec', 'spectrum: off', { off: true }), { 'data-do': 'spec-off', title: readTrace(T) ? 'Not a stick spectrum: draw it as a trace (a line, as a profile spectrum is drawn)' : 'Not a mass spectrum: read the table as before' })]));
    if (sp.cut) kids.push(el('p', { class: 'dw-flag', text: 'More than ' + SP_MAX + ' spectra: the first ' + SP_MAX + ' are read (' + nf(sp.cut) + ' left out).' }));
    if (neg) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'spec-neg', text: nf(neg) + (neg === 1 ? ' intensity is' : ' intensities are') + ' below 0: left out of the spectrum (a stick spectrum has no peaks below 0).' }));
    const rows = [];
    for (const s of S.filter(x => keep.includes(x.name)).sort((a, b) => keep.indexOf(a.name) - keep.indexOf(b.name))) { const P = specTop(s, sp.labN); for (const q of P.peaks) rows.push([s.name, q.label, fmt(q.y), isFinite(q.rel) ? fmt(q.rel) : '—']); }
    if (rows.length) kids.push(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d', 'data-spec-peaks': '1' }, [el('caption', { text: 'Labeled peaks: the ' + sp.labN + ' most intense' + (sp.mirror ? ' of each spectrum' : '') }),
      el('thead', null, [el('tr', null, ['Spectrum', sp.x, 'Intensity', 'Relative (%)'].map(h => el('th', { text: h })))]),
      el('tbody', null, rows.map(r => el('tr', null, r.map(c => el('td', { text: c })))))])]));
    kids.push(el('p', { class: 'muted', text: 'Relative intensity: each intensity × 100 / the largest intensity of its spectrum (its base peak). No smoothing, centroiding or noise threshold is applied: every row with a number is a peak.' + (sp.mirror ? ' No match score is computed between the two spectra: none is checked here yet.' : '') }));
    kids.push(relPlot('stick', st, C));
    kids.push(el('details', { class: 'dw-other', 'data-spec': 'not-yet' }, [el('summary', { text: 'Not there yet' }), el('p', { class: 'muted', text: 'For mass spectra, not in SiliCoDraw yet: ' + SP_NOT_YET.join('; ') + '.' })]));
    return panel('Mass spectrum', kids, '', 'spec');
  }
  // a matrix: the first column holds the row headers, every other column's header is a number (3 or more columns, 3 or more rows, at least half the cells numbers)
  const MT_HEAD = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
  function readMat(T) { return T && typeof T === 'object' ? ocOf(T, 'mat78', () => readMat0(T)) : null; }
  function readMat0(T) {
    if (!T || T.n < 3 || T.cols.length < 4) return null;
    const R = T.cols[0], C = T.cols.slice(1), hn = c => { const s = String(c.name).trim(); return MT_HEAD.test(T.dec === ',' ? s.replace(',', '.') : s) ? +(T.dec === ',' ? s.replace(',', '.') : s) : NaN; }, H = C.map(hn);
    if (!H.every(v => isFinite(v))) return null;
    let fin = 0; for (const c of C) for (let i = 0; i < T.n; i++) if (isFinite(c.num[i])) fin++;
    const cells = T.n * C.length; if (fin * 2 < cells) return null;
    let lo = Infinity, hi = -Infinity; for (const v of H) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return { rowName: R.name, rows: T.n, cols: C.length, colNames: C.map(c => c.name), cells, missing: cells - fin, hlo: lo, hhi: hi, plate: plateOf(R, H, T.n) };
  }
  // (item 87, round 5) a plate: row headers A, B, C… (AA… past Z) and column headers 1, 2, 3… in the sizes plates come in
  const PL_SIZES = { '2x3': 6, '3x4': 12, '4x6': 24, '6x8': 48, '8x12': 96, '16x24': 384, '32x48': 1536 }, plRow = i => i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(65 + i - 26);
  function plateOf(R, H, n) { const w = PL_SIZES[n + 'x' + H.length]; if (!w) return 0; for (let i = 0; i < n; i++) if (String(R.raw[i] == null ? '' : R.raw[i]).trim().toUpperCase() !== plRow(i)) return 0; return H.every((v, j) => v === j + 1) ? w : 0; }
  function plLayout(u, r) { if (!r || !r.plate) return null; const by = u && u.by === 'row' ? 'row' : 'col', n = by === 'row' ? r.rows : r.cols; return { by, g: [...Array(n)].map((_, i) => u && Array.isArray(u.g) && typeof u.g[i] === 'string' ? u.g[i].slice(0, 60) : '') }; }
  // (D24, 2026-12-05) a matrix whose column headers are NAMES (samples, genes, conditions) instead of numbers: never read so by itself (such a table is
  // as often one column per group), only when the user asks ("Draw as a heat map": st.mat.on). The same rules otherwise: a first column of row headers,
  // three or more columns and three or more rows, at least half the cells numbers. The columns are then evenly spaced in the order of the table.
  function readMatNamed(T) { return T && typeof T === 'object' ? ocOf(T, 'mat24', () => readMatNamed0(T)) : null; }
  function readMatNamed0(T) {
    if (!T || T.n < 3 || T.cols.length < 4 || readMat(T)) return null;
    const R = T.cols[0], C = T.cols.slice(1);
    if (C.some(c => !String(c.name).trim()) || new Set(C.map(c => String(c.name).trim())).size < C.length) return null;   // (every column named, no two alike)
    if (R.kind === 'number' && R.num.every(v => isFinite(v))) return null;   // (a first column of plain numbers is no column of row headers)
    { const k = R.raw.map(v => String(v == null ? '' : v).trim()).filter(v => v && !MISS.test(v)); if (new Set(k).size < k.length) return null; }   // (item 87, round 1) row headers each name ONE row: a long table (an id repeated over weeks) is no matrix
    if (C.some(c => c.num.filter(v => isFinite(v)).length * 2 < T.n)) return null;   // (every column mostly numbers: a group or a text column beside them makes it a table, not a matrix)
    let fin = 0; for (const c of C) for (let i = 0; i < T.n; i++) if (isFinite(c.num[i])) fin++;
    const cells = T.n * C.length; if (fin * 2 < cells) return null;
    return { rowName: R.name, rows: T.n, cols: C.length, colNames: C.map(c => c.name), cells, missing: cells - fin, hlo: NaN, hhi: NaN, named: true };
  }
  // the matrix in force (st.mat: {off, on, cmap, zmin, zmax, xname, zname, trans: '' | 'on'}; on: a matrix with named columns, asked for by the user)
  function matOf(T, st) {
    const u = (st && st.mat) || {}; if (u.off || (st && st.shape === 'wide' && !u.on)) return null;
    const r = readMat(T) || (u.on ? readMatNamed(T) : null); if (!r) return null;
    const lim = v => { const s = String(v == null ? '' : v).trim(); return s !== '' && isFinite(+s) ? s : ''; };
    return Object.assign({}, r, { cmap: u.cmap === 'cividis' || u.cmap === 'grayr' ? u.cmap : 'viridis', zmin: lim(u.zmin), zmax: lim(u.zmax), xname: String(u.xname || '').slice(0, 120), zname: String(u.zname || '').slice(0, 120), trans: u.trans === 'on', layout: plLayout(u.layout, r), by: Object.keys(u).length ? 'user' : 'reading' });
  }
  const MT_MAPS = [['viridis', 'viridis (colorblind-safe)'], ['cividis', 'cividis (colorblind-safe)'], ['grayr', 'gray (white = low)']];
  // how many whole rows one plot keeps: the editor draws at most DT_CAP.plotCells cells, and a plot's table stays under DT_CAP.plotText (2 MB)
  function matFit(T, ex) {
    const capP = typeof DT_CAP === 'object' && DT_CAP.plotCells > 0 ? DT_CAP.plotCells : 2e5, capT = typeof DT_CAP === 'object' && DT_CAP.plotText > 0 ? DT_CAP.plotText : 2e6;
    const keep = []; for (let i = 0; i < T.n; i++) if (!(ex && ex.has(i + 1))) keep.push(i);
    const rows = []; let txt = T.head.join('\t').length + 1;
    for (const i of keep) { let t = 0; for (const c of T.cols) t += String(c.raw[i] == null ? '' : c.raw[i]).length + 1; if (rows.length && ((rows.length + 1) * (T.cols.length - 1) > capP || txt + t > capT)) break; txt += t; rows.push(i); }
    return { rows, all: keep.length };
  }
  function matProps(st, C, base) {   // the dplot kind "heat": the matrix rows kept (row headers first), the choices in force
    const T = C.T, m = matOf(T, st); if (!m) return Object.assign(base, { kind: 'heat', table: '', colX: '', colY: '', colGroup: '', order: '' });
    const F = matFit(T, C.excluded), rows = [T.head.slice()];
    for (const i of F.rows) rows.push(T.cols.map(c => c.raw[i] == null ? '' : c.raw[i]));
    const yl = axisLabel(m.rowName);
    return Object.assign(base, { kind: 'heat', table: ED().data.dtTsv(rows), colX: m.rowName, colY: '', colGroup: '', order: '', cmap: m.cmap, zmin: m.zmin, zmax: m.zmax, zlabel: m.zname, htrans: m.trans,
      xlabel: m.trans ? yl : m.xname, ylabel: m.trans ? m.xname : yl, legend: false, exTable: '' });
  }
  function matCaption(st, C, o) {
    const m = matOf(C.T, st); if (!m || !o || typeof hxData !== 'function') return '';
    const D = hxData(o); if (D.empty) return '';
    const F = matFit(C.T, C.excluded), mp = (MT_MAPS.find(x => x[0] === m.cmap) || MT_MAPS[0])[1];
    let t = 'Heat map: ' + nf(D.z.length) + ' rows (' + m.rowName + ', ' + (m.trans ? 'along x' : 'along y') + ') × ' + nf(D.C.length) + ' columns' + (m.xname ? ' (' + m.xname + ')' : '') + '; color: ' + mp + ', from ' + fmt(D.lo) + ' to ' + fmt(D.hi) + (m.zmin || m.zmax ? ' (set by hand)' : ' (the smallest and largest value)') + (m.zname ? ', ' + m.zname : '');
    if (D.below + D.above) t += '; ' + nf(D.below + D.above) + ' cells outside the scale drawn in its end colors';
    if (D.miss) t += '; ' + nf(D.miss) + ' missing ' + (D.miss === 1 ? 'cell' : 'cells') + ' crossed out (never read as 0)';
    if (D.cols && !D.cols.num) t += '; the columns evenly spaced in the order of the table';
    if (D.rows && !D.rows.num) t += '; the rows evenly spaced in the order of the table';
    if (C.excluded && C.excluded.size) t += '; ' + C.excluded.size + ' excluded ' + (C.excluded.size === 1 ? 'row is' : 'rows are') + ' left out';
    if (F.rows.length < F.all) t += '; only the first ' + nf(F.rows.length) + ' of ' + nf(F.all) + ' rows fit in one plot (200,000 cells, 2 MB)';
    return t + '.';
  }
  const MT_NOT_YET = ['contour lines', 'a waterfall of the rows', 'a log color scale', 'clustering with a dendrogram', 'binning a matrix too large for one plot', 'scaling each row (z-scores) before coloring'];
  // (D24) the quiet offer for a table that is a matrix with named columns: a button, never automatic (as "Use as a calibration curve")
  function matOffer(T, st) {
    if (W.rel.mt || !readMatNamed(T)) return null;
    const m = readMatNamed(T);
    return el('div', { class: 'dw-row', 'data-ask': 'mat-quiet' }, [el('span', { class: 'muted', text: 'Row headers in ' + m.rowName + ' and ' + nf(m.cols) + ' named columns of numbers: this table can also be drawn as a heat map.' }),
      btn('Draw as a heat map', () => relSet('mat', 'matrix: a heat map of ' + nf(m.rows) + ' rows × ' + nf(m.cols) + ' named columns', { on: true, off: false }), { 'data-do': 'mat-on', title: 'Each cell colored by its value, with a color bar; the columns in the order of the table. The file is not changed; Undo takes it back.' })]);
  }

  // (item 87, round 5) a plate's layout (a group per plate column or row) and its list of wells: a new data set, one row per well
  function plateBlock(T, st, C, m) {
    const L = m.layout, by = L.by, names = by === 'row' ? [...Array(m.rows)].map((_, i) => plRow(i)) : m.colNames;
    const ins = names.map((nm, i) => { const f = el('input', { type: 'text', 'aria-label': (by === 'row' ? 'Row ' : 'Column ') + nm, placeholder: '—', 'data-plate-g': String(i) }); f.value = L.g[i] || '';
      f.addEventListener('change', () => { const g = L.g.slice(); g[i] = String(f.value).trim().slice(0, 60); if (g[i] !== (L.g[i] || '')) relSet('mat', 'plate layout: ' + (by === 'row' ? 'row ' : 'column ') + nm + ' = ' + (g[i] || 'no group'), { layout: { by, g } }); });
      return el('label', { class: 'dw-plate-c' }, [nm, f]); });
    return el('div', { class: 'dw-plate', 'data-plate': 'layout' }, [el('b', { text: 'Layout' }),
      el('p', { class: 'muted', text: 'Name the group of each plate ' + (by === 'row' ? 'row' : 'column') + ' (blank: no group; type the same name in several to pool them). Then make a list of wells: a new data set with one row per well, which compares the groups like any other table. This file does not change.' }),
      el('div', { class: 'dw-row' }, [el('label', null, ['Groups by', sel([['col', 'plate columns'], ['row', 'plate rows']], by, v => relSet('mat', 'plate layout: groups by plate ' + (v === 'row' ? 'rows' : 'columns'), { layout: { by: v, g: [] } }), 'Groups by')])]),
      el('div', { class: 'dw-row dw-plate-g' }, ins),
      el('div', { class: 'dw-row' }, [btn('Make a list of wells (a new data set)', () => plateList(T, C, m), { 'data-do': 'plate-list' })])]);
  }
  async function plateList(T, C, m) {
    const L = m.layout, grp = L.g.some(Boolean), out = []; let skipped = 0;
    for (let i = 0; i < m.rows; i++) { if (C.excluded && C.excluded.has(i + 1)) { skipped++; continue; }
      for (let j = 0; j < m.cols; j++) { const c = T.cols[j + 1], v = c && isFinite(c.num[i]) ? c.num[i] : ''; out.push([plRow(i) + m.colNames[j]].concat(grp ? [(L.by === 'row' ? L.g[i] : L.g[j]) || ''] : [], [v, plRow(i), j + 1])); } }   // (the value before the plate's row and column, so it is read as the value)
    await saveDerived('wells', ['well'].concat(grp ? ['group'] : [], ['value', 'row', 'column']), out, 'the list of wells of the ' + m.plate + '-well plate' + (grp ? ' with its layout (' + (L.by === 'row' ? 'by plate row' : 'by plate column') + ')' : '') + (skipped ? ', ' + skipped + ' excluded plate ' + (skipped === 1 ? 'row' : 'rows') + ' left out' : ''), true);
  }
  function matPanel(T, st, C, m) {
    const kids = [api.ui.statsNote()];
    kids.push(el('p', { class: 'dw-read-s', 'data-mat-read': m.by, text: 'A matrix: ' + nf(m.rows) + ' rows (row headers in ' + m.rowName + ') × ' + nf(m.cols) + ' columns (' + (m.named ? 'named ' + m.colNames.slice(0, 4).join(', ') + (m.cols > 4 ? ', …' : '') + ', drawn in the order of the table' : 'headers from ' + String(m.hlo) + ' to ' + String(m.hhi)) + '); ' + nf(m.cells) + ' cells, ' + nf(m.missing) + ' missing.' }));
    const inp = (k, label, ph, val, what) => { const f = el('input', { type: 'text', 'aria-label': label, placeholder: ph, 'data-mat': k }); f.value = val; f.addEventListener('change', () => { const v = String(f.value).trim().slice(0, 120); if ((k === 'zmin' || k === 'zmax') && v !== '' && !isFinite(+v)) { say('The end of the color scale is a number, or blank for the data’s own'); f.value = val; return; } if (v !== val) relSet('mat', 'matrix: ' + what + ' ' + (v || (k === 'zmin' || k === 'zmax' ? 'auto' : 'none')), { [k]: v }); }); return el('label', null, [label, f]); };
    const tr = el('input', { type: 'checkbox', 'aria-label': 'Rows along x', 'data-mat': 'trans' }); tr.checked = m.trans;
    tr.addEventListener('change', () => relSet('mat', 'matrix: ' + (tr.checked ? 'rows along x' : 'rows along y'), { trans: tr.checked ? 'on' : '' }));
    kids.push(el('div', { class: 'dw-row' }, [
      el('label', null, ['Color map', sel(MT_MAPS, m.cmap, v => relSet('mat', 'matrix: color map ' + v, { cmap: v }), 'Color map')]),
      inp('zmin', 'Scale from', 'auto', m.zmin, 'color scale from'), inp('zmax', 'Scale to', 'auto', m.zmax, 'color scale to'),
      el('label', null, [tr, ' rows along x']),
      btn(m.named ? 'Not a heat map' : 'Not a matrix', () => relSet('mat', 'matrix: off', m.named ? { on: false, off: false } : { off: true }), { 'data-do': 'mat-off' })]));
    kids.push(el('div', { class: 'dw-row' }, [inp('xname', 'Columns are', 'e.g. drift time (ms)', m.xname, 'columns named'), inp('zname', 'Color scale label', 'e.g. intensity', m.zname, 'color scale label')]));
    kids.push(el('p', { class: 'muted', text: (m.named ? 'The columns are named, not numbers: they are drawn evenly spaced in the order of the table, and the column axis shows their names. Missing cells (blank, NA or text) are not colored and never read as 0: they are crossed out and counted beside the color bar. Values outside a scale set by hand are drawn in its end colors and counted.' : '') || 'The column headers are read as numbers and placed on a true axis when they run one way (each cell reaches halfway to its neighbors); the file does not say what they measure, so name them above. Missing cells (blank, NA or text) are not colored and never read as 0: they are crossed out and counted beside the color bar. Values outside a scale set by hand are drawn in its end colors and counted.' }));
    if (m.plate && m.layout) { kids.splice(1, 1, el('p', { class: 'dw-read-s', 'data-mat-read': m.by, 'data-plate-read': String(m.plate), text: 'A ' + m.plate + '-well plate: rows A–' + plRow(m.rows - 1) + ' × columns 1–' + m.cols + (m.missing ? '; ' + nf(m.missing) + ' empty ' + (m.missing === 1 ? 'well' : 'wells') : '') + '.' })); kids.push(plateBlock(T, st, C, m)); }   // (item 87, round 5)
    kids.push(relPlot('heat', st, C));
    kids.push(el('details', { class: 'dw-other', 'data-mat': 'not-yet' }, [el('summary', { text: 'Not there yet' }), el('p', { class: 'muted', text: 'For matrices, not in SiliCoDraw yet: ' + MT_NOT_YET.join('; ') + '.' })]));
    return panel('Matrix', kids, '', 'mat');
  }
  function readXY(T, st) {
    if (!T || !T.n || (st && st.shape === 'wide')) return null;
    if (!(st && st.trace && st.trace.off) && readTrace(T)) return null;   // (item 78) a trace is no pair of measurements
    if (!(st && st.spec && st.spec.off) && readSpec(T)) return null;   // (item 78, slice 3) nor is a mass spectrum or a matrix
    if (!(st && st.mat && st.mat.off) && readMat(T)) return null;
    if (st && st.mat && st.mat.on && !st.mat.off && readMatNamed(T)) return null;   // (D24) nor a table the user asked to draw as a heat map
    const R = (st && st.roles) || {}, skip = new Set([st.subject, timeOf(st), R.event, R.ttime, R.cluster].concat(R.rowno || [], R.covariates || [], R.batches || []).filter(Boolean)), I = xtCols(T, st);
    const cnt = new Set(I.counts.filter(c => c.count || c.outcome).map(c => c.name)), tr0 = trialsOf(T); if (tr0) [tr0.trials, tr0.succ, tr0.rate].forEach(n => { if (n) cnt.add(n); });   // (item 70)
    const L = T.cols.filter(c => c.kind === 'number' && !skip.has(c.name) && !cnt.has(c.name) && !RD_ROWNO.has(rdWords(c.name).join('')) && new Set(c.num.filter(v => isFinite(v))).size >= 3).map(c => c.name);
    if (L.length < 2) return null;
    const y = L.includes(st.value) && L.indexOf(st.value) > 0 ? st.value : L[1], x = L.find(n => n !== y);
    return { x, y };
  }
  function xyOf(T, st) {
    const u = st.xy, has = n => !!n && T.head.includes(n);
    if (u && u.off) return null;
    if (u && has(u.x) && has(u.y) && u.x !== u.y) return Object.assign({ points: '', only: '' }, u, { by: 'user' });
    const r = readXY(T, st); return r ? Object.assign(r, { points: '', only: '', by: 'reading' }) : null;
  }
  // the points: rows with both numbers (not excluded, of one group when chosen); with a unit column whose units have 2 or more such rows, one point
  // per unit, the mean of its x and the mean of its y, unless the user chose every row. -> {x, y, rows, units, repeat, perUnit, ids}
  function xyPoints(T, st, xy, ex) {
    const col = n => T.cols.find(c => c.name === n), X = col(xy.x), Y = col(xy.y), U = st.subject && st.shape !== 'wide' ? col(st.subject) : null, G = xy.only && st.group ? col(st.group) : null;
    const P = []; if (!X || !Y) return null;
    for (let i = 0; i < T.n; i++) { if (ex && ex.has(i + 1)) continue; if (G && String(G.raw[i]).trim() !== xy.only) continue; if (!isFinite(X.num[i]) || !isFinite(Y.num[i])) continue;
      const u = U && !MISS.test(U.raw[i] == null ? '' : U.raw[i]) ? String(U.raw[i]).trim() : null; P.push({ row: i + 1, x: X.num[i], y: Y.num[i], u }); }
    const by = new Map(); for (const p of P) if (p.u != null) { if (!by.has(p.u)) by.set(p.u, []); by.get(p.u).push(p); }
    const repeat = [...by.values()].some(L => L.length > 1), perUnit = repeat && xy.points !== 'rows';
    if (!perUnit) return { x: P.map(p => p.x), y: P.map(p => p.y), rows: P.length, units: by.size, repeat, perUnit, ids: [] };
    const ids = [...by.keys()], S = ED().stats.STATS;
    return { x: ids.map(k => S.mean(by.get(k).map(p => p.x))), y: ids.map(k => S.mean(by.get(k).map(p => p.y))), rows: P.length, units: ids.length, repeat, perUnit, ids, noUnit: P.filter(p => p.u == null).length };
  }
  function xyStats(Pt) {   // Pearson's r with its interval and p, Spearman's ρ and p, the least-squares line: the editor's STATS (checked here against SciPy)
    if (!Pt || Pt.x.length < 3) return { n: Pt ? Pt.x.length : 0 };
    const S = ED().stats.STATS, pe = S.pearson(Pt.x, Pt.y), sp = S.spearman(Pt.x, Pt.y), lr = S.linreg(Pt.x, Pt.y);
    return { n: Pt.x.length, pearson: { r: pe.stat, p: pe.p, ci: Pt.x.length > 3 ? pe.ci : [NaN, NaN] }, spearman: { rho: sp.stat, p: sp.p }, lin: { slope: lr.slope, intercept: lr.intercept, seSlope: lr.seSlope, seIntercept: lr.seIntercept, r2: lr.r2, p: lr.p, slopeCi: lr.slopeCi } };
  }
  function xyKey(A, st, xy) { return api.sha256Sync(canon({ kind: 'corr', setup: setupOf(st), xy: { x: xy.x, y: xy.y, points: xy.points || '', only: xy.only || '' }, rule: st.rule || null, hand: (st.hand || []).map(h => h.row).sort((a, b) => a - b), values: A.versions[A.versions.length - 1].values.sha256 })); }
  const sumXY = (R, Pt) => R && R.pearson ? { n: R.n, perUnit: !!(Pt && Pt.perUnit), pearson: R.pearson, spearman: R.spearman, lin: R.lin } : R ? { n: R.n } : null;
  const relShown = (A, k) => !!(A && A.shown && A.shown[k]);
  // the rows the counts and the two measurements read (a row there can be excluded by hand also when the group comparison does not use it)
  function relRows(T, st) {
    const s = new Set(), xt = xtOf(T, st), xy = xyOf(T, st);
    if (xt) { const X = xtCount(T, xt, null); if (X) X.used.forEach(r => s.add(r)); }
    if (xy) { const X = T.cols.find(c => c.name === xy.x), Y = T.cols.find(c => c.name === xy.y); if (X && Y) for (let i = 0; i < T.n; i++) if (isFinite(X.num[i]) && isFinite(Y.num[i])) s.add(i + 1); }
    return s;
  }
  function relSet(key, label, v) {   // one choice in the Counts or Two measurements panel: a setup step (undo keeps the state before it)
    const T = curAT(), st = W.A.state, cur = key === 'xt' ? xtOf(T, st) : key === 'trace' || key === 'cal' || key === 'spec' || key === 'mat' ? Object.assign({}, st[key] || {}) : xyOf(T, st);
    act('setup', label, s => { const o = Object.assign({}, cur || {}, v); delete o.by; s[key] = o; });
    saveA(); draw(); syncPlots(label);   // (a placed counts or scatter plot follows the choice: the same plot)
  }
  async function showRel(kind) {   // Show results for the counts or the two measurements: logged the first time each distinct result is shown
    const A = W.A, st = A.state, C = compute(W.set.T, st), T = C.T;
    if (kind === 'counts') {
      const xt = xtOf(T, st); if (!xt) return;
      const all = xtStats(T, xt, null), kept = xtStats(T, xt, C.excluded); if (!kept || !kept.chi) { say('The counts need two groups and two outcomes'); draw(); return; }
      if (!st.xt || st.xt.by) { st.xt = Object.assign({ row: xt.row, col: xt.col, count: xt.count, wcols: (xt.wcols || []).slice(), event: xt.event || '' }, xtTr(xt) ? { trials: xt.trials, succ: xt.succ } : {}, xt.ord ? { ord: true } : {}); }
      const key = xtKey(A, st, xt);
      if (!A.shown[key]) {
        await commitSetup(W);
        const K = kept, two = K.two, ex = C.excluded.size;
        const body = 'counts: ' + xtDesc(xt, T) + '; ' + K.X.n + ' counted; chi-square test of independence (no Yates correction): χ²(' + K.chi.df + ') = ' + fmt(K.chi.stat) + ', ' + fmtP(K.chi.p) + ', Cramér’s V = ' + fmt(K.chi.V) + (K.chi.low ? '; ' + K.chi.low + ' of ' + K.chi.cells + ' expected counts under 5' : '') +
          (two ? '; Fisher’s exact test ' + fmtP(two.fisher.p) + '; event “' + K.X.K[K.ev] + '”, ' + K.X.R[1] + ' vs ' + K.X.R[0] : '') + '; exclusions in force: rule ' + ruleText(st.rule) + ', ' + (st.hand || []).length + ' by hand' + (ex ? ' (' + (all.X.n - K.X.n) + ' fewer counted)' : '');
        const e = await addEntry(A, 'counts', body, { key, setup: setupOf(st), xt: clone(st.xt), rule: st.rule || null, hand: (st.hand || []).map(h => h.row), result: { all: sumRel(all), kept: sumRel(kept) } });
        A.shown[key] = e.n; await saveA();
      }
    } else if (kind === 'dose') {   // (item 87, round 4)
      const d = doseOf(T, st); if (!d) return;
      const Fa = doseFit(dosePoints(T, st, d, null)), Fk = doseFit(dosePoints(T, st, d, C.excluded));
      if (!Fk || Fk.k < 4 || Fk.n < 5) { say('A dose–response curve needs 5 or more points at 4 or more doses above 0'); draw(); return; }
      const key = doseKey(A, st, d);
      if (!A.shown[key]) {
        await commitSetup(W);
        const body = 'dose–response: ' + d.y + ' against ' + d.x + (d.only ? ' (' + st.group + ' ' + d.only + ' only)' : '') + '; n = ' + Fk.n + ' rows, ' + Fk.k + ' doses' + (Fk.zero ? ' (' + Fk.zero + ' rows at dose 0 left out)' : '') + '; ' +
          (Fk.converged ? 'four-parameter logistic fit: ' + ecName(Fk) + ' = ' + fmt(Fk.ec50) + ' (95% CI ' + fmt(Fk.ci.ec50[0]) + ' to ' + fmt(Fk.ci.ec50[1]) + '), Hill slope ' + fmt(Fk.hill) + ', bottom ' + fmt(Fk.bottom) + ', top ' + fmt(Fk.top) + ', R² = ' + fmt(Fk.r2) + (Fk.why ? '; ' + Fk.why : '') + (Fk.outside ? '; the ' + ecName(Fk) + ' lies outside the doses tested' : '') : 'no curve: ' + Fk.why) +
          '; exclusions in force: rule ' + ruleText(st.rule) + ', ' + (st.hand || []).length + ' by hand';
        const e = await addEntry(A, 'dose', body, { key, setup: setupOf(st), xy: clone(st.xy), dr: clone(st.dr), rule: st.rule || null, hand: (st.hand || []).map(h => h.row), result: { all: sumDose(Fa), kept: sumDose(Fk) } });
        A.shown[key] = e.n; await saveA();
      }
    } else if (kind === 'cal') {   // (item 78, slice 2)
      const cal = calOf(T, st); if (!cal) return;
      const Ra = calStats(calPoints(T, st, cal, null), cal.sig), Rk = calStats(calPoints(T, st, cal, C.excluded), cal.sig);
      if (!Rk || !isFinite(Rk.slope)) { say('A calibration line needs 3 or more points at 2 or more concentrations'); draw(); return; }
      if (!st.xy || st.xy.by) { const xy = xyOf(T, st); st.xy = { x: xy.x, y: xy.y, points: xy.points || '', only: xy.only || '' }; }
      const key = calKey(A, st, cal);
      if (!A.shown[key]) {
        await commitSetup(W);
        const body = 'calibration: ' + cal.y + ' against ' + cal.x + (cal.only ? ' (' + st.group + ' ' + cal.only + ' only)' : '') + '; n = ' + Rk.n + ' rows, ' + Rk.k + ' concentrations; least-squares line: slope S = ' + fmt(Rk.slope) + ', intercept ' + fmt(Rk.intercept) + ', R² = ' + fmt(Rk.r2) + ', residual SD ' + fmt(Rk.sres) +
          (Rk.sig === 'none' ? '; no limits' : isFinite(Rk.lod) ? '; LOD = 3.3 σ / S = ' + fmt(Rk.lod) + ', LOQ = 10 σ / S = ' + fmt(Rk.loq) + ' (ICH Q2(R2) 3.2.3.3; σ = ' + sigWords(Rk.sig, Rk) + (Rk.sig === 'blank' ? ' = ' + fmt(Rk.sdBlank) : '') + ')' : '; LOD and LOQ not computed: ' + Rk.why) +
          '; exclusions in force: rule ' + ruleText(st.rule) + ', ' + (st.hand || []).length + ' by hand';
        const e = await addEntry(A, 'calib', body, { key, setup: setupOf(st), xy: clone(st.xy), cal: clone(st.cal), rule: st.rule || null, hand: (st.hand || []).map(h => h.row), result: { all: sumCal(Ra), kept: sumCal(Rk) } });
        A.shown[key] = e.n; await saveA();
      }
    } else {
      const xy = xyOf(T, st); if (!xy) return;
      const Pa = xyPoints(T, st, xy, null), Pk = xyPoints(T, st, xy, C.excluded), Ra = xyStats(Pa), Rk = xyStats(Pk);
      if (!Rk.pearson) { say('A correlation needs 3 or more points'); draw(); return; }
      if (!st.xy || st.xy.by) { st.xy = { x: xy.x, y: xy.y, points: xy.points || '', only: xy.only || '' }; }
      const key = xyKey(A, st, xy);
      if (!A.shown[key]) {
        await commitSetup(W);
        const rowsAnyway = Pk.repeat && !Pk.perUnit, u = unitsWord(st.subject);
        const body = 'two measurements: ' + xy.y + ' against ' + xy.x + (xy.only ? ' (' + st.group + ' ' + xy.only + ' only)' : '') + '; n = ' + Rk.n + (Pk.perUnit ? ' ' + u + ' (the mean of each one’s rows)' : rowsAnyway ? ' rows, which are not independent (the reading says ' + Pk.units + ' ' + u + ')' : ' rows') + '; Pearson’s r = ' + fmt(Rk.pearson.r) + ', ' + fmtP(Rk.pearson.p) + '; Spearman’s ρ = ' + fmt(Rk.spearman.rho) + ', ' + fmtP(Rk.spearman.p) + '; slope ' + fmt(Rk.lin.slope) + ' (SE ' + fmt(Rk.lin.seSlope) + '), R² = ' + fmt(Rk.lin.r2) + '; exclusions in force: rule ' + ruleText(st.rule) + ', ' + (st.hand || []).length + ' by hand';
        const e = await addEntry(A, 'corr', body, Object.assign({ key, setup: setupOf(st), xy: clone(st.xy), rule: st.rule || null, hand: (st.hand || []).map(h => h.row), result: { all: sumXY(Ra, Pa), kept: sumXY(Rk, Pk) } }, rowsAnyway ? { flagged: true, ack: 'rows as independent' } : {}));
        A.shown[key] = e.n; await saveA();
      }
    }
    draw();
  }
  const pctT = v => isFinite(v) ? (Math.round(v * 1000) / 10).toFixed(1) + '%' : '—';
  const ciT = o => o && o.ci && isFinite(o.ci[0]) ? ' (95% CI ' + fmt(o.ci[0]) + ' to ' + fmt(o.ci[1]) + ')' : '';
  function countsPanel(T, st, C, xt) {
    const I = xtCols(T, st), wide = xtWide(xt), kids = [api.ui.statsNote()];
    const outs = I.counts.filter(c => c.outcome).map(c => c.name);
    const trx = xtTr(xt), tr0 = trialsOf(T);
    kids.push(el('p', { class: 'dw-read-s', 'data-counts-read': xt.by, text: (xt.by === 'reading' ? 'Read as counts: ' : 'Counts: ') + (trx ? xt.row + ' with ' + xt.succ + ' out of ' + xt.trials + ' on every row, added up within each ' + xt.row + '.' : wide ? xt.row + ' with the number in each of ' + xt.wcols.join(', ') + ' on every row.' : xt.row + ' × ' + xt.col + (xt.count ? ', with the number of each in ' + xt.count + '.' : ', each row counted once (one row per animal or sample).')) }));
    const from = [['', 'each row counted once']].concat(I.counts.map(c => [c.name, 'the numbers in ' + c.name]), outs.length >= 2 ? [['=wide', 'one column per outcome (' + outs.join(', ') + ')']] : [], tr0 ? [['=trials', tr0.succ + ' out of ' + tr0.trials]] : []);
    const cats = I.cats.map(n => [n, n]), X0 = xtCount(T, xt, C.excluded), two = X0 && X0.R.length === 2 && X0.K.length === 2, ev = two ? xtEvent(xt, X0, T) : -1;
    kids.push(el('div', { class: 'dw-row' }, [
      el('label', null, ['Groups', sel(cats.some(x => x[0] === xt.row) ? cats : cats.concat([[xt.row, xt.row]]), xt.row, v => relSet('xt', 'counts: groups from ' + v, { row: v }), 'Count groups')]),
      el('label', null, ['Counts', sel(from, trx ? '=trials' : wide ? '=wide' : xt.count || '', v => relSet('xt', 'counts from ' + (v === '=trials' ? tr0.succ + ' out of ' + tr0.trials : v === '=wide' ? 'one column per outcome' : v || 'each row'), v === '=trials' ? { trials: tr0.trials, succ: tr0.succ, wcols: [], count: '', col: '' } : v === '=wide' ? { wcols: outs, count: '', trials: '', succ: '' } : { count: v, wcols: [], col: xt.col || I.cats.find(n => n !== xt.row) || '', trials: '', succ: '' }), 'Counts from')]),
      wide || trx ? null : el('label', null, ['Outcome', sel(cats.filter(x => x[0] !== xt.row).concat(xt.col && !cats.some(x => x[0] === xt.col) ? [[xt.col, xt.col]] : []), xt.col, v => relSet('xt', 'counts: outcome ' + v, { col: v, event: '' }), 'Outcome column')]),
      two ? el('label', { title: 'The outcome whose share, odds and risk are compared (the other is its opposite)' }, ['Event', sel(X0.K.map(k => [k, k]), X0.K[ev], v => relSet('xt', 'counts: event ' + v, { event: v }), 'Event')]) : null,
      btn('Show results', () => showRel('counts'), { class: 'primary', 'data-do': 'counts-show' })]));
    if (!X0 || X0.R.length < 2 || X0.K.length < 2) { kids.push(el('p', { class: 'dw-flag', text: 'The counts need two or more groups and two or more outcomes with counts.' })); return panel('Counts', kids, '', 'counts'); }
    // the table of counts with the share of each outcome in its group (the rows kept)
    const tot = X0.t.map(r => r.reduce((a, b) => a + b, 0)), ct = X0.K.map((_, j) => X0.t.reduce((a, r) => a + r[j], 0));
    kids.push(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d', 'data-xt': '1' }, [el('caption', { text: 'Counts (and the share of each ' + (wide || trx ? 'outcome' : xt.col) + ' in its group)' + (C.excluded.size ? ', exclusions in force' : '') }),
      el('thead', null, [el('tr', null, [el('th', { text: xt.row })].concat(X0.K.map(k => el('th', { text: k })), [el('th', { text: 'total' })]))]),
      el('tbody', null, X0.R.map((g, i) => el('tr', { 'data-g': g }, [el('td', { text: g, title: g })].concat(X0.t[i].map(v => el('td', { text: nf(v) + ' (' + pctT(v / tot[i]) + ')' })), [el('td', { text: nf(tot[i]) })]))).concat([el('tr', { class: 'dw-tot' }, [el('td', { text: 'total' })].concat(ct.map(v => el('td', { text: nf(v) })), [el('td', { text: nf(X0.n) })]))]))])]));
    const notes = [];
    if (X0.miss || X0.bad) notes.push((X0.miss ? nf(X0.miss) + ' blank cell' + (X0.miss === 1 ? '' : 's') : '') + (X0.miss && X0.bad ? ' and ' : '') + (X0.bad ? nf(X0.bad) + ' count' + (X0.bad === 1 ? '' : 's') + ' that are no whole number of 0 or more' : '') + ' left out (never read as 0).');
    // units, not rows: the counted things must be independent; say when they are not (a unit that repeats over rows, animals pooled from plates)
    const U = st.subject && T.cols.find(c => c.name === st.subject);
    if (trx) { const tm = timeOf(st), tc = tm && T.cols.find(c => c.name === tm), nd = tc ? new Set(X0.used.map(r => String(tc.raw[r - 1]).trim())).size : 0;   // (item 70) pooled over days
      kids.push(el('p', { class: 'dw-flag', 'data-warn': 'counts-days', text: 'The counts of ' + (nd ? nf(nd) + ' values of ' + tm : nf(X0.used.length) + ' rows') + ' are added up within each ' + xt.row + ': pooling ignores how much the rate varies from one ' + (tm ? (rdWords(tm).slice(-1)[0] === 'date' ? 'day' : tm) : 'row') + ' to the next. Comparing the rates in pairs (under Groups) takes it into account.' })); }
    else if (U && !wide && !xt.count) { const seen = new Map(); for (const r of X0.used) { const u = String(U.raw[r - 1] == null ? '' : U.raw[r - 1]).trim(); if (u && !MISS.test(u)) seen.set(u, (seen.get(u) || 0) + 1); } const rep = [...seen.values()].filter(v => v > 1).length;
      if (rep) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'counts-units', text: 'Each row is counted as one, but the rows sit in ' + nf(seen.size) + ' ' + unitsWord(st.subject) + ' (' + st.subject + '): animals of the same ' + unitOne(st.subject) + ' are not independent, so the tests below treat them as more independent than they are. Comparing one share per ' + unitOne(st.subject) + ' (Tests, above, on ' + st.value + ') does not.' })); }
    else if (wide || xt.count) { const R0 = st.roles || {}, pc = [st.subject, R0.cluster].concat(R0.batches || []).filter(Boolean).find(n => T.head.includes(n)) || T.cols.map(c => c.name).find(n => /^(plate|well|batch|dish|cage|tank)$/.test(unitWord(n) || '') && n !== xt.row);
      if (pc) { const G = T.cols.find(c => c.name === xt.row), P = T.cols.find(c => c.name === pc), per = new Map(); for (const r of X0.used) { const g = String(G.raw[r - 1]).trim(); if (!per.has(g)) per.set(g, new Set()); per.get(g).add(String(P.raw[r - 1]).trim()); }
        if ([...per.values()].some(s => s.size > 1)) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'counts-pooled', text: 'The counts of ' + nf(new Set([...per.values()].flatMap(s => [...s])).size) + ' ' + (unitsWord(pc) === pc ? pc + ' values' : unitsWord(pc)) + ' are added up within each group. The tests below treat every counted animal as independent, so differences between ' + (unitsWord(pc) === pc ? pc + ' values' : unitsWord(pc)) + ' are not accounted for.' })); } }
    notes.forEach(t => kids.push(el('p', { class: 'muted', text: t })));
    const key = xtKey(W.A, st, xt);
    if (relShown(W.A, key)) kids.push(countsResults(T, st, C, xt));
    else kids.push(el('p', { class: 'dw-flag dw-res dw-stale', text: 'Press Show results for the chi-square test' + (two ? ', Fisher’s exact test and the sizes of the difference' : '') + ' (with and without the exclusions).' }));
    kids.push(relPlot('stack', st, C));
    return panel('Counts', kids, '', 'counts');
  }
  function countsResults(T, st, C, xt) {
    const A = xtStats(T, xt, null), K = xtStats(T, xt, C.excluded), ex = !!(A && K && A.X.n !== K.X.n), kids = [];
    if (!K || !K.chi) return el('p', { class: 'dw-flag', text: 'No test could be computed for these counts.' });
    const chiT = R => R && R.chi ? 'χ²(' + R.chi.df + ') = ' + fmt(R.chi.stat) + ', ' + fmtP(R.chi.p) : 'not computed';
    const rows = [['Chi-square test of independence', chiT(K), ex ? chiT(A) : null], ['Cramér’s V', fmt(K.chi.V), ex && A.chi ? fmt(A.chi.V) : null]];
    const two = K.two, ev = K.X.K[K.ev], g0 = K.X.R[0], g1 = K.X.R[1];
    if (two) {
      rows.push(['Fisher’s exact test (two-sided)', fmtP(two.fisher.p), ex && A.two ? fmtP(A.two.fisher.p) : null]);
      rows.push(['Share ' + ev + ' (' + g0 + ' → ' + g1 + ')', pctT(two.risk[0]) + ' → ' + pctT(two.risk[1]), ex && A.two ? pctT(A.two.risk[0]) + ' → ' + pctT(A.two.risk[1]) : null]);
      rows.push(['Risk difference', (two.rd > 0 ? '+' : '') + fmt(two.rd * 100) + ' percentage points', ex && A.two ? (A.two.rd > 0 ? '+' : '') + fmt(A.two.rd * 100) + ' points' : null]);
      rows.push(['Relative risk', two.rr ? fmt(two.rr.v) + ciT(two.rr) : 'not computed (a count of 0)', ex && A.two ? (A.two.rr ? fmt(A.two.rr.v) + ciT(A.two.rr) : 'not computed') : null]);
      rows.push(['Odds ratio', two.or ? fmt(two.or.v) + ciT(two.or) : 'not computed (a count of 0)', ex && A.two ? (A.two.or ? fmt(A.two.or.v) + ciT(A.two.or) : 'not computed') : null]);
    }
    kids.push(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d dw-wrap', 'data-counts-res': '1' }, [el('caption', { text: 'Results' + (two ? ' (' + g1 + ' compared with ' + g0 + ', the event “' + ev + '”)' : '') }),
      el('thead', null, [el('tr', null, [el('th', { text: '' }), el('th', { text: ex ? 'Exclusions in force' : 'All data' })].concat(ex ? [el('th', { text: 'All data' })] : []))]),
      el('tbody', null, rows.map(r => el('tr', { 'data-stat': r[0].split(' ')[0].toLowerCase() }, [el('td', { text: r[0], title: r[0] }), el('td', { text: r[1] })].concat(ex ? [el('td', { text: r[2] == null ? '' : r[2] })] : []))))])]));
    // the expected counts (what independence would give) and the plain warning when one is under 5
    const E = K.chi.E, low = K.chi.low;
    const ed = el('details', { class: 'dw-other', 'data-expected': '1' }, [el('summary', { text: 'Expected counts if ' + xt.row + ' and the outcome were independent' + (low ? ' (' + low + ' under 5)' : '') }),
      el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d' }, [el('thead', null, [el('tr', null, [el('th', { text: xt.row })].concat(K.X.K.map(k => el('th', { text: k }))))]),
        el('tbody', null, K.X.R.map((g, i) => el('tr', null, [el('td', { text: g })].concat(E[i].map(v => el('td', { class: v < 5 ? 'dw-low' : '', text: fmt(v) }))))))])])]);
    if (low) ed.open = true;
    kids.push(ed);
    if (low) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'expected', text: low + ' of the ' + K.chi.cells + ' expected counts ' + (low === 1 ? 'is' : 'are') + ' under 5: the chi-square p value may be off. ' + (two ? 'Fisher’s exact test does not need large counts.' : 'Combining rare outcomes or groups, or collecting more, makes it more reliable.') }));
    const say = ['Chi-square without Yates’ correction. Cramér’s V: 0 (the same shares in every group) to 1.'];
    if (two) say.push('Fisher’s exact test, two-sided: the chance of a table as unlikely as this one, or more, with the same totals. Intervals on the log scale (Katz; Woolf); the risk difference has none.');
    kids.push(el('p', { class: 'muted', text: say.join(' ') }));
    kids.push(el('p', { 'data-methods': 'counts', text: countsMethods(T, st, C, xt, K) }));
    kids.push(api.ui.statsNote());
    return el('div', { class: 'dw-res' }, kids);
  }
  function countsMethods(T, st, C, xt, K) {
    let m = 'The ' + nf(K.X.n) + ' ' + (xtTr(xt) ? xt.trials + ' (added up over the rows)' : xtWide(xt) || xt.count ? 'counted animals or samples' : 'rows') + ' in ' + K.X.R.length + ' groups of ' + xt.row + ' were cross-tabulated by ' + (xtTr(xt) ? xt.succ + ' or not' : xtWide(xt) ? 'outcome (' + xt.wcols.join(', ') + ')' : xt.col) + ' and compared with Pearson’s chi-square test of independence (no continuity correction; χ²(' + K.chi.df + ') = ' + fmt(K.chi.stat) + ', ' + fmtP(K.chi.p) + ')';
    if (K.two) m += ' and Fisher’s exact test (two-sided, ' + fmtP(K.two.fisher.p) + ')';
    m += '.';
    if (K.two && K.two.rr) m += ' Relative risk of “' + K.X.K[K.ev] + '”, ' + K.X.R[1] + ' versus ' + K.X.R[0] + ': ' + fmt(K.two.rr.v) + ciT(K.two.rr) + '.';
    m += st.rule ? ' Exclusions: ' + ruleText(st.rule) + '.' : '';
    const nh = (st.hand || []).length; if (nh) m += ' ' + nh + (nh === 1 ? ' row' : ' rows') + ' excluded by hand; see the analysis log.';
    return m;
  }
  function xyPanel(T, st, C, xy) {
    const kids = [api.ui.statsNote()], nums = T.cols.filter(c => c.kind === 'number').map(c => [c.name, (c.computed ? 'ƒ ' : '') + c.name]), u = unitsWord(st.subject), one = unitOne(st.subject);
    const Pk = xyPoints(T, st, xy, C.excluded) || { x: [], rows: 0, units: 0 }, groups = st.group && st.group !== st.subject && C.order.length >= 2 && C.order.length <= XT_MAX ? C.order : [];
    kids.push(el('p', { class: 'dw-read-s', 'data-xy-read': xy.by, text: (xy.by === 'reading' ? 'Two measurements read: ' : 'Two measurements: ') + xy.y + ' (y) against ' + xy.x + ' (x); ' + (Pk.perUnit ? nf(Pk.units) + ' ' + u + ', one point each (the mean of its ' + nf(Pk.rows) + ' rows in all).' : Pk.repeat ? nf(Pk.rows) + ' rows of ' + nf(Pk.units) + ' ' + u + ', every row a point (not independent).' : nf(Pk.rows) + ' rows, one point each.') }));
    kids.push(el('div', { class: 'dw-row' }, [
      el('label', null, ['x', sel(nums, xy.x, v => relSet('xy', 'two measurements: x ' + v, { x: v }), 'x column')]),
      el('label', null, ['y', sel(nums, xy.y, v => relSet('xy', 'two measurements: y ' + v, { y: v }), 'y column')]),
      Pk.repeat ? el('label', { title: 'Each ' + one + ' once (the mean of its rows), or every row (rows of one ' + one + ' are not independent)' }, ['Points', sel([['', 'each ' + one + ' (mean of its rows)'], ['rows', 'every row (not independent)']], xy.points === 'rows' ? 'rows' : '', v => relSet('xy', 'two measurements: points ' + (v || 'per ' + one), { points: v }), 'Points of the two measurements')]) : null,
      groups.length ? el('label', null, ['Rows', sel([['', 'all groups together']].concat(groups.map(g => [g, st.group + ' ' + g + ' only'])), xy.only || '', v => relSet('xy', 'two measurements: ' + (v ? st.group + ' ' + v + ' only' : 'all groups'), { only: v }), 'Rows of')]) : null,
      btn('Show results', () => showRel('corr'), { class: 'primary', 'data-do': 'xy-show', disabled: Pk.x.length < 3 })]));
    if (Pk.repeat && !Pk.perUnit) kids.push(el('p', { class: 'dw-flag', 'data-warn': 'xy-rows', text: 'Every row is a point, but the ' + nf(Pk.rows) + ' rows belong to ' + nf(Pk.units) + ' ' + u + ': rows of the same ' + one + ' are not independent (pseudo-replication), so the p values below are too small. One point per ' + one + ' avoids it.' }));
    if (groups.length && !xy.only) kids.push(el('p', { class: 'muted', text: 'All groups together: if the groups differ in both measurements, that alone can make a correlation. Rows: one group only shows it within a group.' }));
    if (!(st.cal && st.cal.on)) { const looks = calLooks(xy) && !doseFirst(T, xy);   // (item 87, round 4: a dose series is offered as a dose-response first)   // (item 78, slice 2) never automatic: offered, and said why when the names suggest it
      kids.push(el('div', { class: 'dw-row', 'data-ask': looks ? 'cal' : 'cal-quiet' }, [looks ? el('span', { text: 'This looks like a calibration: ' + xy.x + ' a concentration, ' + xy.y + ' a signal.' }) : null,
        btn(looks ? 'Use as a calibration curve' : 'Use as a calibration curve (LOD, LOQ)', () => relSet('cal', 'calibration: ' + xy.y + ' against ' + xy.x, { on: true, sig: 'resid' }), { 'data-do': 'cal-on' })])); }
    if (!(st.dr && st.dr.on) && doseSpan(T, xy.x)) { const looks = doseFirst(T, xy), sp = doseSpan(T, xy.x);   // (item 87, round 4) offered when the doses span 10-fold or more; never automatic
      kids.push(el('div', { class: 'dw-row', 'data-ask': looks ? 'dose' : 'dose-quiet' }, [looks ? el('span', { text: 'This looks like a dose–response: ' + xy.x + ' holds ' + nf(sp.k) + ' doses from ' + fmt(sp.lo) + ' to ' + fmt(sp.hi) + '.' }) : null,
        btn('Fit a dose–response curve (EC50)', () => doseOn(xy), { 'data-do': 'dose-on' })])); }
    if (Pk.x.length < 3) { kids.push(el('p', { class: 'dw-flag', text: 'A correlation needs 3 or more points.' })); return panel('Two measurements', kids, '', 'xy'); }
    const key = xyKey(W.A, st, xy);
    if (relShown(W.A, key)) kids.push(xyResults(T, st, C, xy));
    else kids.push(el('p', { class: 'dw-flag dw-res dw-stale', text: 'Press Show results for the correlation and the fitted line (with and without the exclusions).' }));
    kids.push(relPlot('scatter', st, C));
    return panel('Two measurements', kids, '', 'xy');
  }
  function xyResults(T, st, C, xy) {
    const Pa = xyPoints(T, st, xy, null), Pk = xyPoints(T, st, xy, C.excluded), A = xyStats(Pa), K = xyStats(Pk), ex = Pa.rows !== Pk.rows, kids = [];
    const u = Pk.perUnit ? unitsWord(st.subject) : 'rows';
    const L = R => R.pearson ? [
      ['n', nf(R.n) + ' ' + u],
      ['Pearson’s r', fmt(R.pearson.r) + ciT({ ci: R.pearson.ci }) + ', ' + fmtP(R.pearson.p)],
      ['Spearman’s ρ', fmt(R.spearman.rho) + ', ' + fmtP(R.spearman.p)],
      ['Slope (' + xy.y + ' per ' + xy.x + ')', fmt(R.lin.slope) + ' ± ' + fmt(R.lin.seSlope) + ' SE' + ciT({ ci: R.lin.slopeCi })],
      ['Intercept', fmt(R.lin.intercept) + ' ± ' + fmt(R.lin.seIntercept) + ' SE'],
      ['R²', fmt(R.lin.r2)]] : [['n', nf(R.n) + ' ' + u]];
    const LK = L(K), LA = ex ? L(A) : null;
    kids.push(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d dw-wrap', 'data-xy-res': '1' }, [el('caption', { text: 'Results' }),
      el('thead', null, [el('tr', null, [el('th', { text: '' }), el('th', { text: ex ? 'Exclusions in force' : 'All data' })].concat(ex ? [el('th', { text: 'All data' })] : []))]),
      el('tbody', null, LK.map((r, i) => el('tr', { 'data-stat': r[0].split(/[ ’(]/)[0].toLowerCase() }, [el('td', { text: r[0], title: r[0] }), el('td', { text: r[1] })].concat(ex ? [el('td', { text: LA[i] ? LA[i][1] : '' })] : []))))])]));
    kids.push(el('p', { class: 'muted', text: 'Pearson’s r measures a straight-line relation (its 95% interval from Fisher’s z); Spearman’s ρ any relation that only goes one way (ranks). The slope is the least-squares line of ' + xy.y + ' on ' + xy.x + ' (x taken as exact); its p equals Pearson’s. A correlation does not say which causes which.' }));
    if (Pk.repeat && !Pk.perUnit) kids.push(el('p', { class: 'dw-flag', text: 'Rows treated as independent although they belong to ' + nf(Pk.units) + ' ' + unitsWord(st.subject) + ' (logged).' }));
    kids.push(el('p', { 'data-methods': 'xy', text: 'Pearson’s and Spearman’s correlations and a least-squares line of ' + xy.y + ' on ' + xy.x + (Pk.perUnit ? ', over one point per ' + unitOne(st.subject) + ' (the mean of its rows; n = ' + nf(K.n) + ' ' + unitsWord(st.subject) + ')' : ' (n = ' + nf(K.n) + ' ' + u + ')') + (xy.only ? ', ' + st.group + ' ' + xy.only + ' only' : '') + ': r = ' + fmt(K.pearson.r) + ciT({ ci: K.pearson.ci }) + ', ' + fmtP(K.pearson.p) + '.' + (st.rule ? ' Exclusions: ' + ruleText(st.rule) + '.' : '') + ((st.hand || []).length ? ' ' + st.hand.length + ' rows excluded by hand; see the analysis log.' : '') }));
    kids.push(api.ui.statsNote());
    return el('div', { class: 'dw-res' }, kids);
  }
  // the plot of the counts (stacked bars of the shares, n on each bar) or of the two measurements (a scatter with the line and its band)
  function relPlot(kind, st, C) {
    const fileName = curFile() ? '“' + figName(curFile()) + '”' : 'the open figure', prev = el('div', { class: 'dw-prev', role: 'img', 'aria-label': 'Preview of the ' + (kind === 'stack' ? 'counts' : kind === 'trace' ? 'trace' : kind === 'calib' ? 'calibration' : kind === 'stick' ? 'mass spectrum' : kind === 'heat' ? 'heat map' : 'two measurements') + ' plot' });
    let o = null;
    try {
      if (typeof DEF !== 'undefined' && DEF.dplot) {
        o = Object.assign({ id: 'dw-prev-' + kind, type: 'dplot', x: 166, y: 118, s: 1, r: 0 }, clone(DEF.dplot), plotProps(st, C, kind, false, '', 'units', false, false, {}), { w: 240, h: 160 });
        let pw = 332, ph = 236; try { const L = dpLayout(o), pad = 12; pw = Math.ceil(L.ins.l + o.w + L.ins.r + 2 * pad); ph = Math.ceil(L.ins.t + o.h + L.ins.b + 2 * pad); o.x = pad + L.ins.l + o.w / 2; o.y = pad + L.ins.t + o.h / 2; } catch (e) { /* the fixed page */ }
        (ED().figures.hmThumbPaint || hmThumbPaint)(prev, { svg: ED().figures.sceneSvg({ version: 4, w: pw, h: ph, bg: '#ffffff', objects: [o] }, pw, ph) });
      }
    } catch (e) { prev.textContent = ''; prev.appendChild(el('p', { class: 'muted', text: 'No preview: ' + e.message })); o = null; }
    const cap = o ? relCaption(kind, st, C, o) : '';
    return el('div', { class: 'dw-relplot', 'data-relplot': kind }, [
      el('div', { class: 'dw-row' }, [el('b', { text: kind === 'stack' ? 'Plot: stacked bars of the shares' : kind === 'trace' ? 'Plot: the traces' : kind === 'calib' ? 'Plot: the calibration line with LOD and LOQ' : kind === 'dose' ? 'Plot: the dose–response curve' : kind === 'stick' ? 'Plot: the stick spectrum' : kind === 'heat' ? 'Plot: the heat map' : 'Plot: scatter with the fitted line' }), btn('Put in ' + fileName, () => putRel(kind), { class: 'primary', 'data-do': 'plot-' + kind })]),
      prev, cap ? el('div', { class: 'dw-row dw-cap' }, [el('p', { 'data-caption': kind, text: cap }), btn('Copy', () => copyText(cap, 'Copied the legend text'), { 'data-do': 'copy-caption-' + kind, 'aria-label': 'Copy the legend text' })]) : null]);
  }
  function relCaption(kind, st, C, o) {
    const T = C.T;
    if (kind === 'trace') return traceCaption(st, C, o);   // (item 78)
    if (kind === 'calib') return calCaption(st, C);
    if (kind === 'dose') return doseCaption(st, C);
    if (kind === 'stick') return specCaption(st, C);   // (item 78, slice 3)
    if (kind === 'heat') return matCaption(st, C, o);
    if (kind === 'stack') {
      const xt = xtOf(T, st), X = xt && xtCount(T, xt, C.excluded); if (!X) return '';
      const tot = X.t.map(r => r.reduce((a, b) => a + b, 0)), lo = Math.min(...tot), hi = Math.max(...tot);
      return 'Stacked bars: the percent of each ' + (xtWide(xt) || xtTr(xt) ? 'outcome' : xt.col) + ' in each group of ' + xt.row + '; n = ' + (lo === hi ? nf(lo) : nf(lo) + '–' + nf(hi)) + ' counted per group, under each bar' + (C.excluded.size ? '; ' + C.excluded.size + ' excluded ' + (C.excluded.size === 1 ? 'row is' : 'rows are') + ' not counted' : '') + '.';
    }
    const xy = xyOf(T, st), P = xy && xyPoints(T, st, xy, C.excluded); if (!P) return '';
    return 'Dots: ' + (P.perUnit ? 'each ' + unitOne(st.subject) + ' (the mean of its rows)' : 'each row' + (P.repeat ? ' (not independent: ' + nf(P.units) + ' ' + unitsWord(st.subject) + ')' : '')) + '; line: the least-squares fit; shaded: its 95% confidence band (of the line, not of single values); n = ' + nf(P.x.length) + (P.perUnit ? ' ' + unitsWord(st.subject) : ' rows') + (xy.only ? ' (' + st.group + ' ' + xy.only + ')' : '') + (C.excluded.size ? '; excluded rows are not drawn' : '') + '.';
  }
  function relProps(kind, st, C) {   // plotProps for the two kinds above: the plot definition from the setup in force and the rows kept
    const T = C.T, base = { dataSet: W.name, dataHash: api.sha256Sync(W.set.text).slice(0, 16), dataRev: String(W.A.head || '').slice(0, 16), test: '', compare: 'all', correct: 'holm', colSubject: '', nLabel: '' };
    if (kind === 'trace') return traceProps(st, C, base);   // (item 78)
    if (kind === 'calib') return calProps(st, C, base);
    if (kind === 'dose') return doseProps(st, C, base);
    if (kind === 'stick') return specProps(st, C, base);   // (item 78, slice 3)
    if (kind === 'heat') return matProps(st, C, base);
    if (kind === 'stack') {
      const xt = xtOf(T, st), X = xt && xtCount(T, xt, C.excluded); if (!X) return Object.assign(base, { kind, table: '', colX: '', colY: '', colGroup: '', order: '' });
      const ev = xtEvent(xt, X, T), K = ev > 0 ? [X.K[ev]].concat(X.K.filter((_, j) => j !== ev)) : X.K.slice(), oN = xtWide(xt) || xtTr(xt) ? 'outcome' : xt.col, nN = [xt.row, oN].includes('n') ? 'count' : 'n';
      const rows = [[xt.row, oN, nN]]; X.R.forEach((g, i) => K.forEach(k => rows.push([g, k, String(X.t[i][X.K.indexOf(k)])])));
      return Object.assign(base, { kind, table: ED().data.dtTsv(rows), colX: xt.row, colY: nN, colGroup: oN, order: X.R.join('\n'), xlabel: axisLabel(xt.row), ylabel: 'Percent', legend: true, exTable: '' });
    }
    const xy = xyOf(T, st), P = xy && xyPoints(T, st, xy, C.excluded); if (!P) return Object.assign(base, { kind, table: '', colX: '', colY: '', colGroup: '', order: '' });
    const rows = [[xy.x, xy.y]]; P.x.forEach((x, i) => rows.push([String(x), String(P.y[i])]));
    return Object.assign(base, { kind, table: ED().data.dtTsv(rows), colX: xy.x, colY: xy.y, colGroup: '', order: '', xlabel: axisLabel(xy.x), ylabel: axisLabel(xy.y), fit: true, band: true, exTable: '' });
  }
  // (2026-12-01) the counts or two measurements plot of the list: the plot given, else the first of that kind (made when there is none)
  async function putRel(kind, d0, at) {   // the counts or two measurements plot into the open figure: the same placement, link token, record and log as Put in … above
    const f = ED().fig; if (!f || typeof f.add !== 'function') { say('No figure is open'); return; }
    const A = W.A, st = A.state; let C = compute(W.set.T, st);
    const P = ensurePlots(W, C); let d = d0 ? P.find(x => x.id === d0.id) : P.find(x => !x.auto && x.kind === kind && !x.x && !x.y);
    if (!d) d = await plotAdd(kind, true);
    if (d.auto) fixPlot(W, d.id, x => freezePlot(x, st, C));
    { const PC = plotC(W.set.T, st, A, W.set.values); C = PC.C; if (PC.stale) C.staleMark = true; }
    const T = C.T, cur = kind === 'stack' ? xtOf(T, st) : kind === 'trace' ? traceOf(T, st) : kind === 'calib' ? calOf(T, st) : kind === 'dose' ? doseOf(T, st) : kind === 'stick' ? specOf(T, st) : kind === 'heat' ? matOf(T, st) : xyOf(T, st); if (!cur) return;
    if ((kind === 'calib' || kind === 'dose') && (!st.xy || st.xy.by)) { const xy = xyOf(T, st); st.xy = { x: xy.x, y: xy.y, points: xy.points || '', only: xy.only || '' }; }
    if (kind === 'stack' && (!st.xt || st.xt.by)) st.xt = { row: cur.row, col: cur.col, count: cur.count, wcols: (cur.wcols || []).slice(), event: cur.event || '' };
    if (kind === 'scatter' && (!st.xy || st.xy.by)) st.xy = { x: cur.x, y: cur.y, points: cur.points || '', only: cur.only || '' };
    A.placed = Array.isArray(A.placed) ? A.placed : [];
    const L = plotsOf(W), nm = plotLabel(d, st, C, L), DP = defProps(st, C, d, kind, false, 'units', false, false), props = Object.assign(DP.props, { name: 'from the Data workspace: ' + W.name + ', “' + nm + '”' });
    const own = kind === 'scatter' ? xyOf(T, DP.st) : cur;
    if (!props.table) { say('Nothing to plot yet'); return; }
    { const S0 = f.get() || {}, PW = +S0.w > 0 ? +S0.w : 1600, PH = +S0.h > 0 ? +S0.h : 900, w = Math.round(Math.max(200, Math.min(PW * 0.25, PH * 0.4 / 0.75))); props.w = w; props.h = Math.round(w * 0.75); }
    let id; const tok = api.linkToken(); props.link = tok;
    try { id = addFree(f, 'dplot', props, 'Data plot', at || null); } catch (e) { say('Not added: ' + e.message); return; }
    await api.links.record(id, 'data/' + W.name, tok);
    await commitSetup(W);
    const file = curFile();
    A.placed.push(Object.assign({ plot: d.id, def: d.id, sig: plotSig(d), pts: d.points, ln: d.lines, element: id, figure: file, kind, test: false, at: utcMin(), held: null, mode: 'units', keep: false, nl: '' }, kind === 'heat' ? { hxl: cur.xname } : {}));
    if (W && !W.light) draw();
    await addEntry(A, 'used', 'a ' + plotName({ kind }, st) + ' (plot “' + nm + '”) put into figure ' + figName(file) + ' (' + (kind === 'stack' ? 'counts: ' + xtDesc(cur, T) : kind === 'trace' ? 'trace: ' + trWhat(cur) + ' over ' + cur.x : kind === 'calib' ? 'calibration: ' + cur.y + ' against ' + cur.x + ', σ = ' + sigWords(cur.sig) : kind === 'dose' ? 'dose–response: ' + cur.y + ' against ' + cur.x : kind === 'stick' ? 'spectrum: ' + (cur.mirror ? cur.top + ' above, ' + cur.bot + ' below' : cur.top) + ' over ' + cur.x + ', ' + (cur.rel === 'rel' ? 'relative' : 'absolute') + ', ' + cur.labN + ' labels' : kind === 'heat' ? 'matrix: ' + cur.rows + ' × ' + cur.cols + ', ' + cur.cmap : own.y + ' against ' + own.x) + (C.excluded.size ? '; ' + C.excluded.size + ' rows excluded' : '') + '); it follows this analysis while the workspace can reach it', { element: id, key: null, plot: d.id });
    A.used.push({ element: id, figure: file, key: null });
    await saveA(); if (W && !W.light) draw();
    const said = 'Put a ' + plotName({ kind }, st) + ' into ' + (file ? '“' + figName(file) + '”' : 'the figure') + (at ? ', where you dropped it' : ', at the first free place on the page') + '. It follows this analysis.';
    try { ED().ui.toastAct(said, 'Show it', () => { try { f.home(false); f.select([id]); } catch (e) { /* none */ } }); } catch (e) { say(said); }
    return id;
  }
  // the time course over unit means (2026-12-01): one row per unit and time, the mean of its rows there, so the group mean and its band are
  // worked out over units (n under the axis counts them), never over rows. -> [[t, value, group, unit]]
  function unitTimeRows(L) {
    const by = new Map(), out = [];
    for (const r of L) { const k = r[2] + '\u0001' + r[3] + '\u0001' + r[0]; if (!by.has(k)) { by.set(k, { r, s: 0, n: 0 }); } const b = by.get(k); b.s += r[1]; b.n++; }
    for (const b of by.values()) out.push([b.r[0], b.s / b.n, b.r[2], b.r[3]]);
    return out;
  }

  /* ---------- the plot: one definition, drawn here by the editor's own dplot, placed in figures as the same plot (live while this tab can reach it) ---------- */
  // mode: 'units' (n counts the units; the default with a unit) or 'rows' (every row, n counts rows: chosen, or a plot placed before the unit was set);
  // keep: the user said "Keep, and say so" (the n row says rows (not independent))
  // opt (2026-11-30): {err: 'sd' | 'sem' | 'ci95' | 'none' (the error bars or band, chosen in the Plot panel), lines: 'means' (a time course without
  // each unit's line)}; the axis labels are read from the column names (body_length_um -> body length (µm)); a placed plot keeps what it was given
  function plotProps(st, C, kind, withTest, pid, mode, keep, had, opt) {
    if (REL_KINDS.includes(kind)) { const r = relProps(kind, st, C); if (pid) r.dataPlot = pid; return r; }   // (2026-12-01) the counts and the two measurements
    const wide = st.shape === 'wide', unit = wide ? '' : (st.subject || ''), rowsMode = !unit || mode === 'rows', k = kind || 'dot', S = C.S || {}, O = opt || {};
    const gN = wide ? 'group' : st.group, rows = C.kept, sN = rowsMode || (k === 'line' && O.lines === 'means') ? '' : unit;
    let head, body, colX = gN, colY = st.value, colGroup = '', xlabel = wide ? '' : axisLabel(gN), ylabel = axisLabel(st.value), extra = { err: O.err || (k === 'line' ? 'ci95' : 'sd') }, sumT = false;
    const tc = !wide && timeOf(st) ? C.T.cols.find(c => c.name === timeOf(st)) : null;
    if (k === 'km' && S.kind === 'survival') {   // (item 43, phase 2) survival rows: the editor's Kaplan–Meier kind, the plate (if any) carried along for the methods
      const o = kmObj(C.T, st, rows, C.order, withTest && st.test && st.test.test === 'logrank' && !st.test.rows ? st.test : null, '');
      const out = Object.assign(o, { xlabel: axisLabel(st.value), ylabel: 'Survival (%)', dataSet: W.name, dataHash: api.sha256Sync(W.set.text).slice(0, 16), dataRev: String(W.A.head || '').slice(0, 16) });
      if (pid) out.dataPlot = pid;
      out.nLabel = ''; return out;
    }
    if (k === 'line' && tc) {   // the time course (design 5): the group means over time, each unit's line behind (the editor's line kind with a subject column)
      const isDate = tc.kind === 'date', ts = rows.map(r => timeNum(tc, r.row - 1)), t0 = isDate ? Math.min(...ts.filter(isFinite)) : 0, tName = isDate ? 'days since ' + dayIso(t0) : tc.name;
      head = [tName, st.value, gN].concat(sN ? [sN] : []);
      // (2026-12-01) with a unit: one row per unit and time (the mean of its rows there), so the means and the band are over units, not rows
      const pts = rows.map((r, i) => [ts[i], r]).filter(x => isFinite(x[0])), um = unit && !rowsMode ? unitTimeRows(pts.map(([t, r]) => [t, r.value, r.group, r.subj == null ? '' : String(r.subj)])) : null;
      body = um ? um.map(q => [String(isDate ? q[0] - t0 : q[0]), String(q[1]), q[2]].concat(sN ? [q[3]] : [])) : pts.map(([t, r]) => [String(isDate ? t - t0 : t), String(r.value), r.group].concat(sN ? [r.subj] : []));
      colX = tName; colGroup = gN; xlabel = axisLabel(tName);
    } else if (!rowsMode && S.kind === 'repeated' && sumOf(st) && k !== 'paired') {   // a dot (box, bar) of the summary chosen: one row per unit
      colY = st.value + ' (' + sumWord(sumOf(st)) + ')'; ylabel = axisLabel(st.value) + ', ' + sumWord(sumOf(st));
      head = [gN, colY]; body = unitSummaries(C.T, st, rows, sumOf(st)).rows.map(r => [r.group, String(r.value)]); sumT = true;   // (each row is one unit: no subject column, so each dot is drawn once)
    } else {   // (2026-11-30) dots, boxes and bars draw the excluded values hollow: the editor's exTable, a second small table of the rows left out
      const hollow = (k === 'dot' || k === 'box' || k === 'bar') && C.excluded && C.excluded.size > 0;
      head = sN ? [gN, st.value, sN] : [gN, st.value];
      body = rows.map(r => sN ? [r.group, String(r.value), r.subj] : [r.group, String(r.value)]);
      extra.exTable = hollow ? ED().data.dtTsv([[gN, st.value]].concat(C.rows.filter(r => C.excluded.has(r.row)).map(r => [r.group, String(r.value)]))) : '';
    }
    const table = ED().data.dtTsv([head].concat(body));
    const t = withTest && k !== 'line' && st.test && st.test.test && st.test.test !== 'logrank' && st.test.test !== 'friedman' && !isLm(st.test.test) && C.order.length >= 2 && (!unit ? true : rowsMode ? (!!st.test.rows || !!had) : !st.test.rows && !C.needSummary) ? st.test : null;   // (a test on rows goes only on a plot of rows, a test per unit only on a plot of units; a plot of rows placed before the unit was set keeps its brackets, worked out on its rows)
    // the link fields (design 27 3.1; known to the editor since the ground work of 2026-11-27): dataSet (Home → Data's "used in" counts it), dataPlot
    // (the plot definition's id) and dataRev (the analysis head it last drew). A plot with dataPlot follows this workspace: the editor's own item-17
    // Update (which rebuilds from the raw columns) is not offered for it, and it is brought up to date in every figure that opens (onFigure)
    const out = Object.assign({ kind: k, table, colX, colY, colGroup, colSubject: sumT ? '' : sN, order: C.order.join('\n'), ylabel, xlabel,
      test: t ? t.test : '', compare: t ? t.compare || 'all' : 'all', correct: t ? t.correct || 'holm' : 'holm', dataSet: W.name, dataHash: api.sha256Sync(W.set.text).slice(0, 16), dataRev: String(W.A.head || '').slice(0, 16) }, extra);
    if (pid) out.dataPlot = pid;
    out.nLabel = nLabelOf(C, st, rowsMode, keep);
    return out;
  }
  /* ---------- one figure never shows two n (follow-up of review 6) and the rows of a repeated unit (item 43, phase 0) ----------
     A placed plot reads the hand exclusions as rows of the data set as it is NOW, by the same rule as Tables' kept rows (handNow): when they cannot
     be placed with certainty (the data set changed outside after they were made), it shows ALL rows, as Tables does, says so on its n row, and the
     workspace's warning about the moved exclusion stands; never rows dropped by stale numbers. */
  function plotC(T, st, A, values) {   // -> {C, stale}: what a placed plot draws
    const hn = (st.hand || []).length ? handNow(anaTable(T, st).T, st, A, values) : [];
    if (!hn) return { C: compute(T, Object.assign({}, st, { rule: null, hand: [] })), stale: true };
    return { C: (st.hand || []).length ? compute(T, Object.assign({}, st, { hand: hn.map(row => ({ row })) })) : compute(T, st), stale: false };
  }
  const STALE_N = 'all rows shown: the data set changed after the exclusions were made';
  // the unit words this tab writes on a placed plot's n row (a word the user typed there is never replaced)
  // (item 43) n counts units: the unit word in plural ("participants"); every row: "rows" ("rows (not independent)" once the user said Keep, and say so)
  const nLabelOf = (C, st, rowsMode, keep) => { const unit = st.shape !== 'wide' && st.subject, ru = !unit && repeatedUnit(C.T, st), base = unit && !rowsMode ? unitsWord(st.subject) : keep ? ROWS_NI : (unit || ru) ? 'rows' : ''; return C.staleMark ? (base || 'values') + ' (' + STALE_N + ')' : base; };
  const ROWS_NI = 'rows (not independent)';
  const ourNLabel = (v, p) => v === '' || v === 'rows' || v === ROWS_NI || (p && p.nl != null && v === p.nl) || / \(all rows shown: the data set changed after the exclusions were made\)$/.test(v);
  // (item 43, phase 0; design 43, 3.2 rule 2, as far as it is simple and safe) a column named like a subject or unit id (its last word, or the word
  // before _id / _no: id, subject, participant, patient, donor, animal, mouse, rat, worm, fish, individual, sample, plate, well) whose values repeat:
  // 3 or more ids, at least half of them with two or more rows, while no Subject is set. A plate or well counts only when each one sits in one group (else it
  // may be a batch: no claim). A row-number column (every value once) and one row per subject never fire. -> {col, units, rows, avg} or null
  const UNIT_W = new Set(['id', 'subject', 'participant', 'patient', 'donor', 'animal', 'mouse', 'rat', 'worm', 'fish', 'individual', 'sample', 'plate', 'well', 'site', 'clinic', 'centre', 'center', 'hospital', 'school', 'respondent', 'person', 'student']);   // (item 70: sites and clinics, respondents)
  const MISS_RE = /^(|na|n\/a|#n\/a|nan|-|–|—|null|n\.d\.?|nd|n\/d|not determined|#value!|#div\/0!|#num!|#ref!)$/i;
  function unitWord(name) {
    const w = String(name || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); if (!w.length) return '';
    const last = w[w.length - 1]; if ((last === 'id' || last === 'no') && w.length > 1 && UNIT_W.has(w[w.length - 2])) return w[w.length - 2];
    return UNIT_W.has(last) ? last : '';
  }
  function repeatedUnit(T, st) {
    if (!T || !Array.isArray(T.cols) || st.shape === 'wide' || st.subject) return null;
    const gc = T.cols.find(c => c.name === st.group);
    for (const c of T.cols) {
      if (c.name === st.group || c.name === st.value) continue;
      const u = unitWord(c.name); if (!u) continue;
      const idx = []; c.raw.forEach((v, i) => { if (!MISS_RE.test(String(v == null ? '' : v).trim())) idx.push(i); });
      // ids are compared as text after trimming: '1' and '1.0' stay two ids, as they are two different labels in the file
      const ids = new Map(); for (const i of idx) { const k = String(c.raw[i]).trim(); ids.set(k, (ids.get(k) || 0) + 1); }
      const D = ids.size, n = idx.length, cn = [...ids.values()], rep = cn.filter(k => k >= 2).length;
      if (D < 3 || rep * 2 < D) continue;   // most ids repeat: at least half of the ids have 2 or more rows
      const lo = cn.reduce((a, b) => Math.min(a, b)), hi = cn.reduce((a, b) => Math.max(a, b));
      if (u === 'plate' || u === 'well') {   // nested in the groups, or no claim
        if (!gc) continue; const g = new Map(); let one = true;
        for (const i of idx) { const k = String(c.raw[i]).trim(), gv = String(gc.raw[i] == null ? '' : gc.raw[i]).trim(); if (g.has(k) && g.get(k) !== gv) { one = false; break; } g.set(k, gv); }
        if (!one) continue;
      }
      return { col: c.name, units: D, rows: n, avg: Math.round(n / D * 10) / 10, lo, hi };
    }
    return null;
  }
  const repeatedText = r => 'On average each ' + r.col + ' has ' + (Number.isInteger(r.avg) ? r.avg : r.avg.toFixed(1)) + ' rows (from ' + r.lo + ' to ' + r.hi + '; ' + r.units + ' ' + r.col + ' values in ' + r.rows + ' rows). The rows are not independent: this plot’s n counts rows, and a test on rows can show a difference that is not there. Summarize per ' + r.col + ' first (Tables → results by group can do it), or set ' + r.col + ' as the Unit under Groups, so that n counts each ' + r.col + ' once and the tests compare one number per ' + r.col + '.';
  function logRepeated(w, r) {   // the notice was shown: kept in memory only, and logged once per analysis and column with the next entry the user makes (addEntry)
    if (!w || !w.A || (w.A.log || []).some(e => e.kind === 'notice-repeated' && e.col === r.col)) return;
    w.repPend = (w.repPend || []).filter(x => x.col !== r.col); w.repPend.push(r);
  }
  /* ---------- the reading (item 43, phase 1; design-43 3.2): which column is the unit that repeats, the group, the time and the value ----------
     Rules of thumb about tables, not statistics: a column's name (whole words, split at _, space, - and case) and its values. In this order:
     1 row number, 3 group by name, 2 unit by name (a plate or well only when each sits in one group, else a batch), 2 unit from values (asked),
     3 group from values (asked when a unit is set), 4 time (a date column or a time name; from values: asked, with the condition "at most 1.5 x as
     many distinct values as the unit with the most"), 9 covariate (constant within each unit), 10 value (the first column of numbers left,
     one that varies within units first). Name evidence wins over values; between two that fit equally the first in file order takes the role
     and the sentence asks. -> {unit, group, time, value, covariates, rowno, calendar, batch, textdates, onePer, asked: [{role, col, q, no}], why, from} */
  const RD_GROUP = new Set(['condition', 'conditions', 'group', 'groups', 'treatment', 'treatments', 'strain', 'strains', 'genotype', 'genotypes', 'arm', 'arms', 'cohort', 'cohorts', 'geno']);
  const RD_TIME = new Set(['week', 'weeks', 'day', 'days', 'time', 'times', 'hour', 'hours', 'h', 'min', 'mins', 'minute', 'minutes', 'visit', 'visits', 'timepoint', 'timepoints', 'month', 'months', 'session', 'sessions']);
  const RD_ROWNO = new Set(['row', 'rows', 'index', '#', 'no', 'obs', 'record', 'rowno', 'rownumber', 'rowid', 'recordno', 'obsno']);
  const RD_COV = new Set(['age', 'sex', 'gender', 'weight0', 'height', 'bmi']);
  const RD_TEXTDATE = /^(\d{1,2})[/.](\d{1,2})[/.](\d{2}|\d{4})$/;
  const rdWords = n => String(n || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9#]+/).filter(Boolean);
  const rdHas = (n, S) => { const w = rdWords(n); if (!w.length) return false; let L = w[w.length - 1]; if ((L === 'no' || L === 'number' || L === 'nr') && w.length > 1) L = w[w.length - 2]; return S.has(L) || S.has(w.join('')); };
  // rule 6 (item 43, phase 2): survival rows. A column of 0 and 1 named like an event (event, status, dead, died, death; censored or alive hold the
  // opposite) and a column of numbers of 0 or more named like the time to it (lifespan, survival, a time word: day, days, age, ...). One row per
  // animal: a unit read by name that repeats is no survival table, except a plate or well, whose animals are pooled (the plate is named: the cluster)
  const RD_EVENT = new Set(['event', 'events', 'status', 'dead', 'died', 'death', 'deaths', 'censor', 'censored', 'alive']);
  const RD_CENS = new Set(['censor', 'censored', 'alive']);
  const RD_TTE = new Set(['lifespan', 'survival', 'tte', 'time', 'day', 'days', 'age', 'hour', 'hours', 'h', 'week', 'weeks', 'month', 'months']);
  function survivalRoles(R, cols, n, I, free, take) {
    const num = c => c.kind === 'number' || c.kind === 'bin', last = c => { const w = rdWords(c.name); return w[w.length - 1] || ''; };
    const ev = cols.find(c => free(c) && num(c) && RD_EVENT.has(last(c)) && I(c).nn >= 2 && c.num.every((v, i) => I(c).keys[i] == null || v === 0 || v === 1));
    if (!ev) return;
    // a count table (a scoring sheet: deaths and censored animals counted per day and plate, as dead, censored, censored_<reason>) is no survival rows
    if (cols.some(c => c !== ev && /^(censored|censor)(_|$)|^(dead|died|deaths?)$/i.test(rdWords(c.name).join('_')))) return;
    const tts = cols.filter(c => c !== ev && free(c) && num(c) && rdWords(c.name).some(w => RD_TTE.has(w)) && I(c).nn >= 2 && c.num.every((v, i) => I(c).keys[i] == null || v >= 0));
    const tt = tts.find(c => rdWords(c.name).some(w => RD_TTE.has(w) && w !== 'age')) || tts[0];   // (item 70) time_months before age: an age is a property of each patient unless it is the only time named
    if (!tt) return;
    if (R.unit) { const u = unitWord(R.unit); if (u !== 'plate' && u !== 'well') return; R.cluster = R.unit; R.why[R.unit] = 'the ' + u + ' each animal lived on: its animals are pooled, and the methods say so'; R.unit = ''; R.asked = R.asked.filter(q => q.role !== 'unit'); }
    else { const b = R.batch.find(x => /^(plate|well)$/.test(unitWord(x))); if (b) R.cluster = b; }
    R.event = ev.name; R.ttime = tt.name; R.censFlip = RD_CENS.has(last(ev));
    take(ev, 'event', R.censFlip ? '0 and 1 named like censoring: 1 = still alive or lost, 0 = died' : '0 and 1 named like an event: 1 = died, 0 = censored', 'name');
    take(tt, 'ttime', 'the time to the event', 'name');
  }
  function readRoles(T, hint) {
    const R = { unit: '', group: '', time: '', value: '', covariates: [], rowno: [], calendar: [], batch: [], textdates: [], onePer: '', asked: [], why: {}, from: {}, props: [] };
    const n = T && T.n, cols = T && Array.isArray(T.cols) ? T.cols.filter(c => !c.computed) : [];
    if (!n || !cols.length) return R;
    const info = new Map(), taken = new Set(), I = c => info.get(c.name), free = c => !taken.has(c.name), take = (c, role, why, from) => { taken.add(c.name); R.why[c.name] = why; if (role) R.from[role] = from || 'name'; };
    for (const c of cols) {
      const keys = c.raw.map(v => v == null || MISS_RE.test(String(v).trim()) ? null : String(v).trim()), D = new Set(keys.filter(k => k != null)), nn = keys.filter(k => k != null).length;
      let td = c.kind === 'text' && nn > 0, amb = td;
      if (td) for (const k of D) { const m = RD_TEXTDATE.exec(k); if (!m) { td = false; amb = false; break; } if (+m[1] > 12 || +m[2] > 12) amb = false; }
      info.set(c.name, { keys, D: D.size, nn, td, amb });
    }
    const numeric = c => c.kind === 'number' || c.kind === 'bin';
    // rule 1: a row number
    for (const c of cols) {
      const x = I(c), w = rdWords(c.name).join('');
      let why = '';
      if (RD_ROWNO.has(w)) why = 'its name says it is a row number: never a unit or a value';
      else if (c.kind === 'number' && x.nn === n && x.D === n && n >= 3 && c.num.every((v, i) => Number.isInteger(v) && (!i || v === c.num[i - 1] + 1))) why = 'whole numbers, each one more than the last: read as a row number, never a unit or a value';
      else if (w === 'id' && x.nn === n && x.D === n) why = 'every value appears once: read as a row number, not as a unit';
      if (why) { take(c, '', why); R.rowno.push(c.name); }
    }
    // dates written as text (03/04/2026): the editor's date reading does not take them, so they are no time here; kept and said
    for (const c of cols) if (free(c) && I(c).td) { take(c, '', I(c).amb ? 'dates written as text, and whether the day or the month comes first cannot be told from them: kept as a calendar date, not used' : 'dates written as text: kept as a calendar date, not used'); R.textdates.push({ col: c.name, ambiguous: I(c).amb }); }
    // rule 3 by name: the group
    { const prop = c => rdWords(c.name).some(w => RD_PROP.has(w) || RD_COV.has(w)), L0 = cols.filter(c => free(c) && rdHas(c.name, RD_GROUP) && I(c).D >= 1), L = L0.filter(c => !prop(c)).concat(L0.filter(prop));
      // (item 70) a group named after a property of each unit (age_group): another text column of 2 to 12 values is as likely the group; the first in the file is used, and asked
      const other = L.length && prop(L[0]) ? cols.find(c => free(c) && c !== L[0] && c.kind === 'text' && !I(c).td && I(c).D >= 2 && I(c).D <= 12 && !unitWord(c.name)) : null;
      if (other && cols.indexOf(other) < cols.indexOf(L[0])) { R.group = other.name; take(other, 'group', 'text with ' + I(other).D + ' different values', 'values'); R.asked.push({ role: 'group', col: other.name, alt: L[0].name, q: 'Is ' + other.name + ' or ' + L[0].name + ' the group?' }); }
      else if (L.length) { R.group = L[0].name; take(L[0], 'group', 'its name says group', 'name'); if (L[1]) R.asked.push({ role: 'group', col: L[0].name, alt: L[1].name, q: 'Is ' + L[0].name + ' or ' + L[1].name + ' the group?' }); else if (other) R.asked.push({ role: 'group', col: L[0].name, alt: other.name, q: 'Is ' + L[0].name + ' or ' + other.name + ' the group?' }); } }
    const gk = R.group ? I(cols.find(c => c.name === R.group)).keys : null;
    const nestedIn = (keys, gkeys) => { const m = new Map(); for (let i = 0; i < n; i++) { const k = keys[i], g = gkeys[i]; if (k == null || g == null) continue; if (m.has(k) && m.get(k) !== g) return false; m.set(k, g); } return true; };
    // rule 2 by name: the unit (an id that repeats: 3 or more ids, two rows or more on average)
    { const cand = [];
      for (const c of cols) {
        if (!free(c) || !unitWord(c.name)) continue;
        const x = I(c), u = unitWord(c.name);
        if (x.D === x.nn && x.nn > 0) { if (!R.onePer) R.onePer = c.name; R.why[c.name] = 'every value appears once: one row per ' + u; continue; }
        if (x.D < 3 || x.D > n / 2) { R.why[c.name] = 'repeats too little to be read as a unit (fewer than two rows each on average)'; continue; }
        if ((u === 'plate' || u === 'well') && gk && !nestedIn(x.keys, gk)) { take(c, '', 'each ' + u + ' holds several groups: read as a batch, not as the unit'); R.batch.push(c.name); continue; }
        cand.push(c);
      }
      if (cand.length) { R.unit = cand[0].name; take(cand[0], 'unit', 'its name says an id, and it repeats', 'name'); if (cand[1]) R.asked.push({ role: 'unit', col: cand[0].name, alt: cand[1].name, q: 'Is ' + cand[0].name + ' or ' + cand[1].name + ' the unit that repeats?' }); } }
    // rule 2 from values: text codes with 6 or more values, each in two rows or more on average (asked, used meanwhile)
    if (!R.unit) {
      const c = cols.find(c => free(c) && c.kind === 'text' && !I(c).td && I(c).D >= 6 && I(c).D <= n / 2);
      if (c) { R.unit = c.name; take(c, 'unit', 'text codes that repeat (' + fmtAvg(I(c).nn / I(c).D) + ' rows each on average)', 'values'); R.asked.push({ role: 'unit', col: c.name, q: c.name + ' looks like an id that repeats: is each ' + c.name + ' one unit?', yes: 'Yes', no: 'No, each row is independent' }); }
    }
    // rule 6: survival rows (a 0/1 event column with a time to it, one row per animal); a plate that was read as the unit is then the cluster
    survivalRoles(R, cols, n, I, free, take);
    const uk = R.unit ? I(cols.find(c => c.name === R.unit)).keys : null;
    const constIn = keys => { const m = new Map(); for (let i = 0; i < n; i++) { const u = uk[i], k = keys[i]; if (u == null || k == null) continue; if (m.has(u) && m.get(u) !== k) return false; m.set(u, k); } return true; };
    // rule 3 from values: a text column of 2 to 12 values; else (with a unit) a column of numbers with up to 12 values that is constant within each unit (asked)
    if (!R.group) {
      const c = cols.find(c => free(c) && c.kind === 'text' && !I(c).td && I(c).D >= 2 && I(c).D <= 12);
      if (c) { R.group = c.name; take(c, 'group', 'text with ' + I(c).D + ' different values', 'values'); const c2 = !R.unit && cols.find(x => free(x) && x.kind === 'text' && !I(x).td && I(x).D >= 2 && I(x).D <= 12 && !unitWord(x.name));   // (item 70) two columns could be the group: asked
        if (R.unit) R.asked.push({ role: 'group', col: c.name, q: 'Is ' + c.name + ' the group?' }); else if (c2) R.asked.push({ role: 'group', col: c.name, alt: c2.name, q: 'Is ' + c.name + ' or ' + c2.name + ' the group?' }); }
      else if (uk) { const c2 = cols.find(c => free(c) && numeric(c) && !rdHas(c.name, RD_COV) && I(c).D >= 2 && I(c).D <= 12 && constIn(I(c).keys));
        if (c2) { R.group = c2.name; take(c2, 'group', 'a code of ' + I(c2).D + ' values, the same within each ' + R.unit, 'values'); R.asked.push({ role: 'group', col: c2.name, q: c2.name + ' holds ' + I(c2).D + ' codes, the same within each ' + R.unit + ': is it the group?' }); } }
    }
    // rule 4: the time. A date column or a time name; with a unit, each unit should have each time at most once. A column of numbers named
    // like a time is no time when it is the only column of numbers left (it is the value: lifespan_days) or, with no unit, when its values
    // hardly repeat (more distinct values than half the rows: a measurement in days, not a time axis)
    { const nFree = cols.filter(c => free(c) && numeric(c)).length;
      const named = cols.filter(c => free(c) && (c.kind === 'date' || (rdHas(c.name, RD_TIME) && numeric(c) && nFree > 1 && (uk || I(c).D <= n / 2))));
      if (named.length) {
        const pick = named.slice().sort((a, b) => ((rdHas(b.name, RD_TIME) ? 1 : 0) - (rdHas(a.name, RD_TIME) ? 1 : 0)) || (I(a).D - I(b).D) || (cols.indexOf(a) - cols.indexOf(b)))[0];
        R.time = pick.name; take(pick, 'time', pick.kind === 'date' ? 'dates' : 'its name says a time', 'name');
        for (const c of named) { if (c === pick) continue; if (c.kind === 'date') { take(c, '', 'kept as a calendar date (shown, not used)'); R.calendar.push(c.name); } else R.asked.push({ role: 'time', col: pick.name, alt: c.name, q: 'Is ' + pick.name + ' or ' + c.name + ' the time?' }); }
        if (uk && !perUnitOnce(uk, I(pick).keys)) R.asked.push({ role: 'time', col: pick.name, q: 'Some ' + R.unit + ' values have two rows at the same ' + pick.name + ': is ' + pick.name + ' the time?' });
      } else if (uk) {
        const nums = cols.filter(c => free(c) && numeric(c));
        for (const c of nums) {
          if (nums.length < 2) break;   // (one column of numbers left: it is the value)
          const x = I(c); if (x.D > 30 || !perUnitOnce(uk, x.keys)) continue;
          const per = new Map(); for (let i = 0; i < n; i++) { if (uk[i] == null || x.keys[i] == null) continue; if (!per.has(uk[i])) per.set(uk[i], new Set()); per.get(uk[i]).add(x.keys[i]); }
          const full = Math.max(0, ...[...per.values()].map(s => s.size));
          if (full < 2 || x.D > 1.5 * full || [...per.values()].filter(s => s.size >= full / 2).length < 0.8 * per.size) continue;
          R.time = c.name; take(c, 'time', 'few values, each ' + R.unit + ' has each one at most once', 'values');
          R.asked.push({ role: 'time', col: c.name, q: c.name + ' looks like an ordered step (each ' + R.unit + ' has each value once): is it the time?' });
          break;
        }
      }
    }
    // rule 9: a property of each unit (constant within it)
    if (uk) for (const c of cols) if (free(c) && I(c).nn && constIn(I(c).keys) && (numeric(c) || c.kind === 'text' || c.kind === 'date')) { take(c, '', 'the same within each ' + R.unit + ': a property of each ' + (unitWord(R.unit) || R.unit)); R.covariates.push(c.name); }
    // (item 70) a property of each unit in a table of one row per unit (age, sex, stage, region …): named, offered as a grouping or a covariate, never the value by default
    if (!uk) for (const c of cols) { const w = rdWords(c.name); if (free(c) && w.length && (RD_PROP.has(w[0]) || RD_PROP.has(w[w.length - 1])) && !w.some(x => RD_EVENT.has(x) || RD_TTE.has(x) && x !== 'age')) { take(c, '', 'a property of each ' + (R.onePer ? unitWord(R.onePer) || 'unit' : 'unit') + ': a grouping or a covariate, not the outcome'); R.props.push(c.name); } }
    // rule 10: the value (item 70: never an id; the rate or the successes of counts out of counts; the follow-up of a baseline and a follow-up)
    { const nums = cols.filter(c => free(c) && numeric(c));
      const varies = uk ? nums.filter(c => !constIn(I(c).keys)) : nums, base = varies.length ? varies : nums;
      const L = base.filter(c => c.name !== R.onePer && !/^(id|code)$/.test(rdWords(c.name).slice(-1)[0] || '')), pool = L.length ? L : base, tr = trialsOf(T), pp = prePostOf(T);
      const c = (tr && pool.find(x => x.name === tr.rate)) || (tr && pool.find(x => x.name === tr.succ)) || (pp && pool.find(x => x.name === pp.post)) || pool[0];
      if (c) { R.value = c.name; take(c, 'value', tr && c.name === tr.rate ? tr.succ + ' / ' + tr.trials + ' on every row' : tr && c.name === tr.succ ? 'counted out of ' + tr.trials : pp && c.name === pp.post ? 'measured after ' + pp.pre : 'the first column of numbers left', 'values'); } }
    if (R.event) R.value = R.ttime;   // (survival rows: the value is the time to the event)
    return R;
  }
  const fmtAvg = v => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
  function perUnitOnce(uk, keys) { const s = new Set(); for (let i = 0; i < uk.length; i++) { if (uk[i] == null || keys[i] == null) continue; const k = uk[i] + '\u0001' + keys[i]; if (s.has(k)) return false; s.add(k); } return true; }
  // the unit word in plural, for "n = 60 participants" (a column without a unit word keeps its own name)
  const PLURAL = { mouse: 'mice', fish: 'fish', id: 'units', no: 'units' };
  const dayCol = col => /^(date|day)$/.test(rdWords(col).slice(-1)[0] || '') && !unitWord(col);   // (item 70) a date that pairs rows: its unit word is day
  const unitsWord = col => { const u = unitWord(col); return u ? (PLURAL[u] || u + 's') : dayCol(col) ? 'days' : (col || 'units'); };
  const unitOne = col => { const u = unitWord(col); return u && u !== 'id' ? u : dayCol(col) ? 'day' : (col || 'unit'); };
  // the time of a row as a number: a number as it is, a date (YYYY-MM-DD) as days since 1970-01-01 (UTC)
  function timeNum(c, i) {
    if (!c) return NaN;
    if (c.kind === 'date') { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(c.raw[i] || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; }
    return c.num[i];
  }
  // the roles in force: the state's own (st.subject is the unit, st.group, st.value; st.roles keeps the time, the summary and what the reading said)
  const timeOf = st => (st && st.shape !== 'wide' && (st.roles ? st.roles.time : st.time)) || '';
  const sumOf = st => (st && (st.roles ? st.roles.summary : st.summary)) || '';
  // the structure the roles give (design 3.2 "The structure"): worked out on the valid rows
  function structOf(T, st, rows) {
    const S = { kind: 'onerow', units: 0, rows: rows.length, unit: st.shape !== 'wide' && st.subject || '', time: timeOf(st), groups: [], times: [], lo: 0, hi: 0, balanced: true, missing: 0, crossed: 0, noUnit: 0 };
    const tc = S.time ? T.cols.find(c => c.name === S.time) : null; if (S.time && !tc) S.time = '';
    const order = orderOf(rows), per = new Map(), gU = new Map(order.map(g => [g, new Set()])), gR = new Map(order.map(g => [g, 0])), allT = new Set();
    for (const r of rows) {
      gR.set(r.group, gR.get(r.group) + 1);
      const t = tc ? timeNum(tc, r.row - 1) : NaN; if (tc && isFinite(t)) allT.add(t);
      if (!S.unit) continue;
      const u = r.subj == null ? '' : String(r.subj).trim(); if (!u || MISS_RE.test(u)) { S.noUnit++; continue; }
      if (!per.has(u)) per.set(u, { groups: new Set(), times: new Set(), rows: 0 }); const p = per.get(u); p.groups.add(r.group); p.rows++; if (isFinite(t)) p.times.add(t);
      gU.get(r.group).add(u);
    }
    S.times = [...allT].sort((a, b) => a - b); S.units = S.unit ? per.size : rows.length; S.per = per;
    S.groups = order.map(g => ({ name: g, units: S.unit ? gU.get(g).size : gR.get(g), rows: gR.get(g) }));
    if (!S.unit && survOn(st) && st.value === st.roles.ttime && T.cols.some(c => c.name === st.roles.event)) { S.kind = 'survival'; S.event = st.roles.event; S.cluster = st.roles.cluster || ''; const ev = evOf(T, st); S.deaths = rows.filter(r => ev(r.row - 1) === 1).length; S.censored = rows.filter(r => ev(r.row - 1) === 0).length; if (S.cluster) { const cc = T.cols.find(c => c.name === S.cluster); S.clusters = cc ? new Set(rows.map(r => String(cc.raw[r.row - 1] == null ? '' : cc.raw[r.row - 1]).trim()).filter(v => v && !MISS_RE.test(v))).size : 0; } return S; }
    if (!S.unit) { S.kind = S.time && S.times.length > 1 ? 'timerows' : 'onerow'; return S; }
    const P = [...per.values()]; S.crossed = P.filter(p => p.groups.size > 1).length;
    const nr = P.map(p => p.rows); S.lo = Math.min(...nr); S.hi = Math.max(...nr);
    const all = S.crossed && S.crossed === P.length;
    if (S.time && S.times.length > 1) {
      const nt = P.map(p => p.times.size); S.lo = Math.min(...nt); S.hi = Math.max(...nt);
      S.balanced = P.every(p => p.times.size === S.times.length); S.missing = P.reduce((s, p) => s + (S.times.length - p.times.size), 0);
      S.kind = all ? 'crossed' : 'repeated';
    } else S.kind = all ? 'crossed' : S.hi <= 1 ? 'onerow' : 'replicates';
    if (S.crossed && !all) S.mixed = S.crossed;
    return S;
  }
  const SUMS = [['mean', 'mean over time', 'the average level over the whole period'], ['slope', 'slope over time', 'how fast it changes (the least-squares slope of each one’s values over time)'],
    ['last', 'last value', 'where each one ends (its last value measured)'], ['change', 'change from the first time point', 'how much it changed (its last value minus its first; adjusting for the first value instead is not in SiliCoDraw)']];
  const sumWord = s => (SUMS.find(x => x[0] === s) || [s, s])[1];
  // one number per unit (design 6.1 a): the unit's mean, its least-squares slope over time, its last value, or last minus first. Plain arithmetic.
  // Units are taken within their group (a unit that appears in two groups counts once in each). -> {rows: [{group, value, subj, row}], short: n of units left out}
  function unitSummaries(T, st, rows, how) {
    const tc = timeOf(st) ? T.cols.find(c => c.name === timeOf(st)) : null, by = new Map();
    for (const r of rows) { const u = r.subj == null ? '' : String(r.subj).trim(); if (!u || MISS_RE.test(u)) continue; const k = r.group + '\u0001' + u; if (!by.has(k)) by.set(k, { group: r.group, subj: u, row: r.row, pts: [] }); by.get(k).pts.push([tc ? timeNum(tc, r.row - 1) : NaN, r.value]); }
    const out = [], few = { one: 0, two: 0 };
    for (const b of by.values()) {
      const P = how === 'mean' ? b.pts : b.pts.filter(p => isFinite(p[0])), ts = [...new Set(P.map(p => p[0]))].sort((a, c) => a - c);
      let v = NaN;
      if (how === 'mean') v = b.pts.reduce((s, p) => s + p[1], 0) / b.pts.length;
      else if (how === 'last' || how === 'change') {
        const at = t => { const q = P.filter(p => p[0] === t).map(p => p[1]); return q.reduce((s, x) => s + x, 0) / q.length; };
        if (how === 'last' && ts.length) v = at(ts[ts.length - 1]);
        if (how === 'change' && ts.length >= 2) v = at(ts[ts.length - 1]) - at(ts[0]);
      } else if (how === 'slope' && ts.length >= 2) {
        const mx = P.reduce((s, p) => s + p[0], 0) / P.length, my = P.reduce((s, p) => s + p[1], 0) / P.length;
        let sxy = 0, sxx = 0; for (const p of P) { sxy += (p[0] - mx) * (p[1] - my); sxx += (p[0] - mx) * (p[0] - mx); }
        v = sxx > 0 ? sxy / sxx : NaN;
      }
      if ((how === 'slope' || how === 'change') && ts.length < 2) few.one++;
      else if (how === 'slope' && ts.length < 3) few.two++;
      if (isFinite(v)) out.push({ group: b.group, value: v, subj: b.subj, row: b.row });
    }
    return { rows: out, few };
  }
  /* ---------- what the outcome is (item 70): shapes the reading knows besides units, groups and time ----------
     Rules of thumb about tables, not statistics. trialsOf: counts out of counts per row (signups out of sessions: a whole number never larger
     than another whole number on every row), with a rate column when one equals their ratio; prePostOf: a measurement before and after
     (baseline and follow-up named so); ordinalItems: answers on one small scale (1 to 5, 0 to 10) in two or more columns; clusterOf: a unit
     that sits inside one group, with one row per person beneath it (the sites, not the patients, were assigned). Each is read from the
     table alone and kept in memory (a WeakMap per table); the roles stay the user's to change. */
  const OC_TRIALS = new Set(['visitors', 'visits', 'sessions', 'users', 'trials', 'attempts', 'tries', 'impressions', 'views', 'exposed', 'tested', 'total', 'totals', 'n', 'subjects', 'patients', 'participants', 'animals', 'worms', 'eggs', 'cells', 'seeds', 'plants', 'shots', 'offered', 'invited', 'sent', 'enrolled', 'screened', 'scored', 'laid', 'sown', 'planted', 'plated', 'seeded', 'injected', 'inoculated', 'treated', 'counted', 'examined', 'embryos', 'larvae', 'flies', 'mice', 'rats', 'fish', 'colonies', 'wells', 'denominator', 'started', 'attempted']);   // (item 87, round 1: hatched out of laid, germinated out of sown)
  const OC_SUCC = new Set(['conversions', 'conversion', 'signups', 'signup', 'successes', 'success', 'clicks', 'responders', 'responses', 'purchases', 'orders', 'positives', 'positive', 'cases', 'deaths', 'dead', 'died', 'events', 'hits', 'cured', 'hatched', 'germinated', 'infected', 'affected', 'sick', 'survivors', 'alive', 'goals', 'made', 'accepted', 'replied', 'opened', 'paralyzed', 'paralysed', 'moving']);
  const OC_RATE = /^(rate|rates|ratio|fraction|proportion|share|prop|pct|percent|percentage|perc|frac)$/;
  const OC_PRE = /^(baseline|base|pre|before|initial|start|week0|w0|t0|day0|visit1|v1|preop|pretest|entry)$/;
  const OC_POST = /^(followup|follow|fu|post|after|final|end|endline|last|outcome|w\d+|t[1-9]|week[1-9]\d*|day[1-9]\d*|visit[2-9]|v[2-9]|postop|posttest|exit)$/;
  const OC_CLUSTER = new Set(['site', 'clinic', 'centre', 'center', 'hospital', 'school', 'cluster', 'village', 'practice', 'ward', 'class', 'classroom', 'household', 'farm', 'cage', 'litter', 'tank', 'pond']);
  const OC_PERSON = new Set(['patient', 'participant', 'subject', 'respondent', 'person', 'student', 'child', 'pupil', 'animal', 'mouse', 'rat', 'individual', 'case', 'member', 'resident', 'code']);
  const RD_PROP = new Set(['age', 'sex', 'gender', 'stage', 'grade', 'region', 'country', 'state', 'city', 'area', 'ethnicity', 'race', 'smoker', 'smoking', 'education', 'income', 'bmi', 'height', 'weight0', 'band', 'bracket']);
  const ocMemo = new WeakMap();
  const ocOf = (T, k, f) => { if (!T || typeof T !== 'object') return f(); let m = ocMemo.get(T); if (!m) { m = new Map(); ocMemo.set(T, m); } if (!m.has(k)) m.set(k, f()); return m.get(k); };
  const ocWhole = c => !!c && (c.kind === 'number' || c.kind === 'bin') && c.num.every((v, i) => !isFinite(v) ? MISS.test(String(c.raw[i] == null ? '' : c.raw[i]).trim()) : Number.isInteger(v) && v >= 0);
  const ocDec = c => { let d = 0; for (const r of c.raw) { const m = /\.(\d+)$/.exec(String(r == null ? '' : r).trim()); if (m) d = Math.max(d, m[1].length); } return d; };
  // counts out of counts: s <= t on every row with both, most rows with t > 0, named so (or a rate column that equals s / t on 90 % of the rows or more)
  function trialsOf(T) {
    return ocOf(T, 'trials', () => {
      const cols = (T && T.cols || []).filter(c => !c.computed), W2 = cols.filter(ocWhole), lastW = c => { const w = rdWords(c.name); return w[w.length - 1] || ''; }, firstW = c => rdWords(c.name)[0] || '';
      const named = (c, S) => S.has(lastW(c)) || S.has(firstW(c)) || S.has(rdWords(c.name).join(''));
      let best = null;
      for (const t of W2) for (const s of W2) {
        if (s === t) continue;
        let both = 0, le = 0, pos = 0;
        for (let i = 0; i < T.n; i++) { const a = s.num[i], b = t.num[i]; if (!isFinite(a) || !isFinite(b)) continue; both++; if (a <= b) le++; if (b > 0) pos++; }
        if (both < 3 || le !== both || pos < 0.9 * both || s.num.every((v, i) => !isFinite(v) || v === t.num[i])) continue;
        const rate = cols.find(c => c !== s && c !== t && c.kind === 'number' && (() => { let ok = 0, m = 0; const tol = 0.5 * Math.pow(10, -ocDec(c)) + 1e-9; for (let i = 0; i < T.n; i++) { const a = s.num[i], b = t.num[i], r = c.num[i]; if (!isFinite(a) || !isFinite(b) || !isFinite(r) || !(b > 0)) continue; m++; if (Math.abs(r - a / b) <= tol || Math.abs(r - 100 * a / b) <= tol) ok++; } return m >= 3 && ok >= 0.9 * m; })());
        const score = (named(t, OC_TRIALS) ? 2 : 0) + (named(s, OC_SUCC) ? 2 : 0) + (rate ? 3 : 0);
        if (score >= 3 && (!best || score > best.score)) best = { trials: t.name, succ: s.name, rate: rate ? rate.name : '', pct: !!rate && rate.num.some(v => v > 1), score };
      }
      return best;
    });
  }
  function prePostOf(T) {
    return ocOf(T, 'prepost', () => {
      const cols = (T && T.cols || []).filter(c => !c.computed && c.kind === 'number'), has = (c, re) => rdWords(c.name).some(w => re.test(w)) || re.test(rdWords(c.name).join(''));
      const pre = cols.find(c => has(c, OC_PRE)); if (!pre) return null;
      const post = cols.find(c => c !== pre && has(c, OC_POST) && !has(c, OC_PRE)); if (!post) return null;
      return { pre: pre.name, post: post.name };
    });
  }
  // answers on one small scale: whole numbers from 0 or 1 up to 4 to 10 in two or more columns (three or more, or two named like items or scores)
  function ordinalItems(T) {
    return ocOf(T, 'items', () => {
      const cols = (T && T.cols || []).filter(c => !c.computed && c.kind === 'number' && ocWhole(c)), sc = new Map(), info = [];
      for (const c of cols) { const v = c.num.filter(isFinite); if (v.length < 5) continue; const D = new Set(v); if (D.size < 3 || D.size > 11) continue; const lo = Math.min(...v), hi = Math.max(...v); if (lo > 1 || hi > 11) continue; info.push({ c, v, lo, hi }); const k = lo + ':' + hi; sc.set(k, (sc.get(k) || 0) + 1); }
      if (info.length < 2) return null;
      const top = [...sc.entries()].sort((a, b) => b[1] - a[1])[0][0].split(':').map(Number), lo = top[0], hi = top[1];
      if (!(lo === 0 || lo === 1) || hi < 4 || hi > 10) return null;
      const items = info.filter(x => x.v.filter(v => v >= lo && v <= hi).length >= 0.95 * x.v.length && x.lo <= lo + 1).map(x => x.c.name);
      const named = items.filter(n => /^(q|i|item|question|likert|score|rating|scale|agree)\d*$/.test(rdWords(n)[0] || '') || /^(q|i)\d+/.test(n.toLowerCase())).length;
      if (items.length < 2 || (items.length < 3 && named < 2)) return null;
      return { items, lo, hi };
    });
  }
  // a unit inside one group with a person beneath it: each unit has one group, and a person column with one row each (or one per row)
  function clusterOf(T, st) {
    const u = st && st.shape !== 'wide' && st.subject, g = st && st.group; if (!u || !g) return null;
    const U = T.cols.find(c => c.name === u), G = T.cols.find(c => c.name === g); if (!U || !G) return null;
    const m = new Map(); for (let i = 0; i < T.n; i++) { const a = String(U.raw[i] == null ? '' : U.raw[i]).trim(), b = String(G.raw[i] == null ? '' : G.raw[i]).trim(); if (!a || !b || MISS.test(a) || MISS.test(b)) continue; if (m.has(a) && m.get(a) !== b) return null; m.set(a, b); }
    const uw = unitWord(u), words = rdWords(u), cw = words.find(w => OC_CLUSTER.has(w)) || (OC_CLUSTER.has(uw) ? uw : '');
    // the person beneath it: a column with one value per row (named like a person), else the reading's "one row per" column
    const once = c => { const s = new Set(); let k = 0; for (let i = 0; i < T.n; i++) { const v = String(c.raw[i] == null ? '' : c.raw[i]).trim(); if (MISS.test(v)) continue; k++; s.add(v); } return k >= 3 && s.size === k; };
    const pc = T.cols.find(c => c.name !== u && c.name !== g && !c.computed && rdWords(c.name).some(w => OC_PERSON.has(w) && w !== 'code') && once(c)) || T.cols.find(c => c.name === ((st.roles && st.roles.onePer) || ''));
    const pw = pc ? (rdWords(pc.name).find(w => OC_PERSON.has(w) && w !== 'code') || unitWord(pc.name)) : '';
    if (!cw && !(pw && OC_PERSON.has(pw))) return null;
    const by = new Map(); for (const v of m.values()) by.set(v, (by.get(v) || 0) + 1);
    return { unit: u, word: cw || unitOne(u), person: pc ? pc.name : '', pword: pw && pw !== 'id' ? pw : 'row', perGroup: [...by.entries()] };
  }
  const ocPlural = w => w === 'mouse' ? 'mice' : w === 'child' ? 'children' : w === 'person' ? 'people' : w === 'class' ? 'classes' : /s$/.test(w) ? w : w + 's';
  // Cronbach's alpha of the items on the rows with every item (k / (k - 1) * (1 - sum of the items' variances / variance of the totals), ddof 1)
  function cronbach(T, items, ex) {
    const C = items.map(n => T.cols.find(c => c.name === n)).filter(Boolean); if (C.length < 2) return null;
    const rows = []; for (let i = 0; i < T.n; i++) { if (ex && ex.has(i + 1)) continue; const v = C.map(c => c.num[i]); if (v.every(isFinite)) rows.push(v); }
    if (rows.length < 3) return null;
    const vr = a => { const m = a.reduce((s, x) => s + x, 0) / a.length; return a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1); };
    const k = C.length, iv = C.map((_, j) => vr(rows.map(r => r[j]))).reduce((s, x) => s + x, 0), tv = vr(rows.map(r => r.reduce((s, x) => s + x, 0)));
    return tv > 0 ? { alpha: k / (k - 1) * (1 - iv / tv), n: rows.length, k } : null;
  }

  /* ---------- Things to check (item 70): empty cells, stand-ins for missing, values that look like a slip ----------
     Flagged, never changed: the data set stays read-only, nothing is merged or dropped by the program, and an exclusion is the user's own
     logged act (Exclude… asks for the reason and writes it into the log). Each line says what it looks like, never what it is. */
  const QC_TXT_MISS = /^(\.|\?+|missing|none|n\.?a\.?|not available|unknown|#value!|#div\/0!|#ref!|--+|\*|na\.|nil|void)$/i;
  const QC_SENT = new Set([-9999, -999, -99, 99, 999, 9999, -888, 888, 8888, -777, 777]);
  const qcList = rows => (rows.length === 1 ? 'row ' : 'rows ') + rows.slice(0, 8).join(', ') + (rows.length > 8 ? ' and ' + nf(rows.length - 8) + ' more' : '');
  const qcQ = (s, p) => { const h = (s.length - 1) * p, lo = Math.floor(h); return lo + 1 < s.length ? s[lo] + (h - lo) * (s[lo + 1] - s[lo]) : s[lo]; };
  // dropout "about the same in each group": the shares within 5 percentage points, or the counts within 2 of each other (a rule of thumb, no test)
  const qcSame = B => { const sh = B.map(b => b[0] / b[1]), k = B.map(b => b[0]); return Math.max(...sh) - Math.min(...sh) <= 0.05 || Math.max(...k) - Math.min(...k) <= 2; };
  function qcEdit1(a, b) {   // one letter added, dropped, changed, or two side by side swapped
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    if (a.length === b.length) { const d = []; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d.push(i); return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]); }
    const [s, l] = a.length < b.length ? [a, b] : [b, a]; let i = 0; while (i < s.length && s[i] === l[i]) i++; return s.slice(i) === l.slice(i + 1);
  }
  function qualityOf(T, st) {
    const out = [], cols = (T && T.cols || []).filter(c => !c.computed), n = T ? T.n : 0, R = (st && st.roles) || {};
    if (!n) return { items: out, n: 0, empty: 0 };
    const raw = (c, i) => String(c.raw[i] == null ? '' : c.raw[i]).trim(), words = c => rdWords(c.name), numCol = c => c.kind === 'number' || c.kind === 'bin';
    const add = (k, c, rows, text, o) => out.push(Object.assign({ k, col: c ? c.name : '', rows, text }, o || {}));
    let empty = 0;
    // empty cells, and the stand-ins the editor reads as missing (NA, N/A, NaN, -, null)
    for (const c of cols) {
      const E = [], S = new Map();
      for (let i = 0; i < n; i++) { const v = raw(c, i); if (v === '') E.push(i + 1); else if (MISS.test(v)) { if (!S.has(v)) S.set(v, []); S.get(v).push(i + 1); } }
      empty += E.length;
      if (E.length) add('empty', c, E, c.name + ': ' + nf(E.length) + ' empty cell' + (E.length === 1 ? '' : 's') + ' (' + qcList(E) + '), read as missing', { miss: true });
      for (const [v, rs] of S) add('standin', c, rs, c.name + ': ' + nf(rs.length) + ' cell' + (rs.length === 1 ? '' : 's') + ' “' + v + '” (' + qcList(rs) + '), read as missing', { miss: true });
    }
    // a column of numbers read as text because of a few cells: a comma for the decimal point, a stray character, a stand-in the editor does not know
    for (const c of cols) {
      if (c.kind !== 'text') continue;
      const bad = []; let nn = 0, num = 0;
      for (let i = 0; i < n; i++) { const v = raw(c, i); if (MISS.test(v)) continue; nn++; if (isFinite(c.num[i])) num++; else bad.push(i + 1); }
      if (num < 5 || num < 0.8 * nn || !bad.length || bad.length > 10) continue;
      const why = r => { const v = raw(c, r - 1); return /^[-+]?\d+,\d+$/.test(v) ? 'a comma for the decimal point?' : QC_TXT_MISS.test(v) ? 'a code for missing?' : /\d/.test(v) ? 'a stray character?' : 'text among numbers'; };
      add('text', c, bad, c.name + ' is read as text, not as numbers, because of ' + (bad.length === 1 ? 'one cell' : nf(bad.length) + ' cells') + ': ' + bad.slice(0, 6).map(r => 'row ' + r + ' “' + raw(c, r - 1).slice(0, 20) + '” (' + why(r) + ')').join(', ') + (bad.length > 6 ? ' …' : '') + '. To use it as numbers, correct the file and import it again (Import a corrected file…).', { slip: true });
    }
    // codes for missing (-999, 9999 …) far outside the rest of their column; then values 10 or 100 times the rest (a slipped decimal point?)
    for (const c of cols.filter(numCol)) {
      const at = []; for (let i = 0; i < n; i++) if (isFinite(c.num[i])) at.push(i);
      if (at.length < 8) continue;
      const sent = new Set();
      for (const s of new Set(at.map(i => c.num[i]).filter(v => QC_SENT.has(v)))) {
        const rest = at.map(i => c.num[i]).filter(v => v !== s).sort((a, b) => a - b); if (rest.length < 5) continue;
        const q1 = qcQ(rest, 0.25), q3 = qcQ(rest, 0.75), iq = Math.max(q3 - q1, Math.abs(qcQ(rest, 0.5)) * 0.05, 1e-9);
        if (s > q3 + 10 * iq || s < q1 - 10 * iq) { sent.add(s); const rs = at.filter(i => c.num[i] === s).map(i => i + 1); add('sentinel', c, rs, c.name + ': ' + s + ' in ' + qcList(rs) + ' sits far outside the rest of the column (' + fmt(rest[0]) + ' to ' + fmt(rest[rest.length - 1]) + '): it looks like a code for missing. It is read as a number now.', { slip: true }); }
      }
      if (c.kind === 'bin') continue;
      const vals = at.map(i => c.num[i]).filter(v => !sent.has(v)), pos = vals.filter(v => v > 0).sort((a, b) => a - b);
      if (pos.length < 10 || pos.length < 0.95 * vals.length) continue;
      const big = [];
      for (const i of at) {
        const v = c.num[i]; if (sent.has(v) || !(v > 0)) continue;
        const rest = pos.filter(x => x !== v), q1 = qcQ(rest, 0.25), q3 = qcQ(rest, 0.75), md = qcQ(rest, 0.5), iq = q3 - q1;
        if (!(q1 > 0) || q3 / q1 > 4 || !(v > q3 + 3 * Math.max(iq, md * 0.05)) || v < 5 * md) continue;
        const f = [10, 100, 1000].find(k => v / k >= q1 - 0.5 * iq && v / k <= q3 + 0.5 * iq); if (f) big.push([i + 1, f]);
      }
      if (big.length && big.length <= 3) for (const [r, f] of big) add('tenfold', c, [r], c.name + ': ' + fmt(c.num[r - 1]) + ' in row ' + r + ' is about ' + f + ' times the column’s other values (most are ' + fmt(qcQ(pos, 0.25)) + ' to ' + fmt(qcQ(pos, 0.75)) + '): a slipped decimal point, or another unit?', { slip: true });
    }
    // values a column of its kind cannot hold
    for (const c of cols.filter(numCol)) {
      const w = words(c), L = w[w.length - 1] || '', all = w.join(''), at = []; for (let i = 0; i < n; i++) if (isFinite(c.num[i])) at.push(i);
      if (at.length < 5) continue;
      const vals = at.map(i => c.num[i]), outside = (lo, hi) => at.filter(i => c.num[i] < lo || c.num[i] > hi).map(i => i + 1);
      // a declared scale in the name: score_1to5, pain (0-10)
      const dm = /(?:^|[^0-9])(\d{1,2})\s*(?:-|–|to)\s*(\d{1,3})(?:[^0-9]|$)/.exec(c.name.replace(/_/g, ' '));
      if (dm && +dm[1] < +dm[2]) { const rs = outside(+dm[1], +dm[2]); if (rs.length && rs.length <= Math.max(3, at.length * 0.05)) { add('scale', c, rs, c.name + ': ' + rs.slice(0, 6).map(r => fmt(c.num[r - 1]) + ' (row ' + r + ')').join(', ') + ' outside the scale ' + dm[1] + '–' + dm[2] + ' its name declares', { slip: true }); continue; } }
      // a share: 0 to 1 when nearly all values are, 0 to 100 when named a percent
      if (w.some(x => OC_RATE.test(x)) && !w.some(x => /^(heart|pulse|growth|respiratory|breathing|flow|birth|frame|bit|interest|sample|sampling|exchange|metabolic)$/.test(x))) {
        const pc = w.some(x => /^(pct|percent|percentage|perc)$/.test(x)), frac = !pc && vals.filter(v => v >= 0 && v <= 1).length >= 0.9 * vals.length;
        if (pc || frac) { const rs = outside(0, pc ? 100 : 1); if (rs.length && rs.length <= Math.max(3, at.length * 0.05)) { add('range', c, rs, c.name + ': ' + rs.slice(0, 6).map(r => fmt(c.num[r - 1]) + ' (row ' + r + ')').join(', ') + ' outside 0–' + (pc ? '100 (a percent)' : '1 (a share)'), { slip: true }); continue; } }
      }
      // an event: 0 or 1
      if ((R.event === c.name || RD_EVENT.has(L)) && vals.filter(v => v === 0 || v === 1).length >= 0.9 * vals.length) { const rs = at.filter(i => c.num[i] !== 0 && c.num[i] !== 1).map(i => i + 1); if (rs.length) { add('event', c, rs, c.name + ': ' + rs.slice(0, 6).map(r => fmt(c.num[r - 1]) + ' (row ' + r + ')').join(', ') + ' where every other value is 0 or 1 (an event: happened or not)', { slip: true }); continue; } }
      // an age in years
      if ((w[0] === 'age' || L === 'age') && !w.some(x => /^(days?|weeks?|months?|hours?|h|d|min|minutes?)$/.test(x))) { const rs = outside(0, 120); if (rs.length) { add('range', c, rs, c.name + ': ' + rs.slice(0, 6).map(r => fmt(c.num[r - 1]) + ' (row ' + r + ')').join(', ') + ' is no plausible age in years', { slip: true }); continue; } }
      // a count or a time: a lone negative among values of 0 or more
      const neg = at.filter(i => c.num[i] < 0).map(i => i + 1);
      if (neg.length && neg.length <= 2 && at.length >= 8) {
        const isT = R.ttime === c.name || w.some(x => RD_TIME.has(x) || RD_TTE.has(x) || /^(duration|latency|elapsed|lifespan|followup|tte)$/.test(x));
        const isN = !isT && at.every(i => Number.isInteger(c.num[i])) && (XT_COUNT.has(L) || OC_TRIALS.has(L) || OC_SUCC.has(L) || /^(count|counts|cells|colonies|eggs|progeny|offspring|larvae|number|events)$/.test(L));
        if (isT || isN) add('negative', c, neg, c.name + ': ' + neg.map(r => fmt(c.num[r - 1]) + ' (row ' + r + ')').join(', ') + ' is negative where every other ' + (isT ? 'time' : 'count') + ' is 0 or more', { slip: true });
      }
    }
    // answers on one scale: a value outside the scale the other items share (a 6 on a 1–5 scale)
    { const OI = ordinalItems(T); if (OI) for (const nm of OI.items) { const c = T.cols.find(x => x.name === nm); if (out.some(x => x.col === nm && x.k === 'scale')) continue; const rs = []; for (let i = 0; i < n; i++) if (isFinite(c.num[i]) && (c.num[i] < OI.lo || c.num[i] > OI.hi)) rs.push(i + 1); if (rs.length) add('scale', c, rs, nm + ': ' + rs.slice(0, 6).map(r => fmt(c.num[r - 1]) + ' (row ' + r + ')').join(', ') + ' outside the scale ' + OI.lo + '–' + OI.hi + ' of the other answers', { slip: true }); } }
    // a follow-up date before its baseline date
    { const D = cols.filter(c => c.kind === 'date'), has = (c, re) => words(c).some(x => re.test(x)), a = D.find(c => has(c, /^(baseline|start|enrol|enroll|enrolment|enrollment|admission|randomization|randomisation|first|entry|onset|begin)$/)), b = D.find(c => c !== a && has(c, /^(followup|follow|end|discharge|last|exit|death|stop|final|visit2)$/));
      if (a && b) { const rs = []; for (let i = 0; i < n; i++) { const x = timeNum(a, i), y = timeNum(b, i); if (isFinite(x) && isFinite(y) && y < x) rs.push(i + 1); } if (rs.length) add('dates', b, rs, b.name + ' is before ' + a.name + ' in ' + qcList(rs), { slip: true }); } }
    // a category spelled two ways (letter case, spaces, one letter): suggested, never merged
    for (const c of cols) {
      if (c.kind !== 'text') continue;
      const cnt = new Map(); for (let i = 0; i < n; i++) { const v = String(c.raw[i] == null ? '' : c.raw[i]); if (MISS.test(v.trim())) continue; cnt.set(v, (cnt.get(v) || 0) + 1); }
      if (cnt.size < 2 || cnt.size > 40) continue;
      const key = v => v.trim().replace(/\s+/g, ' ').toLowerCase(), by = new Map(); for (const [v, k] of cnt) { const q = key(v); if (!by.has(q)) by.set(q, []); by.get(q).push([v, k]); }
      if (by.size > 30) continue;
      const rowsOf = vs => { const s = new Set(vs), r = []; for (let i = 0; i < n; i++) if (s.has(String(c.raw[i] == null ? '' : c.raw[i]))) r.push(i + 1); return r; };
      const sp = []; for (const L of by.values()) if (L.length > 1) { L.sort((a, b) => b[1] - a[1]); sp.push(L); }
      const K = [...by.keys()], tot = q => by.get(q).reduce((s, x) => s + x[1], 0);
      for (let a = 0; a < K.length; a++) for (let b = a + 1; b < K.length; b++) {
        const x = K[a], y = K[b]; if (Math.min(x.length, y.length) < 4 || !qcEdit1(x, y) || /\d/.test(x + y)) continue;
        const [big, small] = tot(x) >= tot(y) ? [x, y] : [y, x]; if (tot(small) > Math.max(2, 0.2 * tot(big))) continue;
        const at = sp.find(L => L.some(x => key(x[0]) === big)); if (at) at.push(...by.get(small)); else sp.push(by.get(big).concat(by.get(small)));
      }
      if (sp.length) { const rows = [...new Set(sp.flatMap(L => rowsOf(L.slice(1).map(x => x[0]))))].sort((a, b) => a - b);
        add('spelling', c, rows, c.name + ': ' + sp.slice(0, 4).map(L => L.map(x => '“' + x[0] + '” (' + nf(x[1]) + ')').join(', ')).join('; ') + ' look like one category spelled ' + (sp.length === 1 && sp[0].length === 2 ? 'two ways' : 'in several ways') + (() => { const jn = st && c.name === st.group && st.shape !== 'wide' && st.joinCase === true, caseOnly = L => new Set(L.map(x => joinKey(x[0]))).size === 1, some = jn && sp.some(L => L.some((x, i) => L.some((y, j) => j !== i && joinKey(x[0]) === joinKey(y[0]))));   // (item 87, round 1)
          if (jn && sp.every(caseOnly)) return '. They differ only in letter case or spaces, so this analysis reads them as one group; the file is unchanged (untick “Join group names…” under Groups to keep them apart).';
          if (some) return '. Names that differ only in letter case or spaces are read as one group in this analysis (untick “Join group names…” under Groups to keep them apart); the others are kept apart: to join them, correct the file and import it again.';
          return '. They are kept apart: to join them, correct the file and import it again.'; })(), { slip: true, spell: sp.map(L => L.map(x => x[0])) }); }
    }
    // a duplicated id (an id that appears once per row elsewhere), a unit with two rows at one time, and rows that are the same in every cell
    for (const c of cols) {
      const w = words(c), L = w[w.length - 1] || '';
      if (!(unitWord(c.name) || /^(id|code|no|number|nr)$/.test(L))) continue;
      const seen = new Map(); let nn = 0; for (let i = 0; i < n; i++) { const v = raw(c, i); if (MISS.test(v)) continue; nn++; if (!seen.has(v)) seen.set(v, []); seen.get(v).push(i + 1); }
      if (nn < 5 || seen.size < 0.9 * nn || seen.size === nn) continue;
      const D = [...seen.entries()].filter(([, r]) => r.length > 1);
      add('dupid', c, D.flatMap(([, r]) => r), c.name + ': ' + D.slice(0, 4).map(([v, r]) => '“' + v + '” in ' + qcList(r)).join('; ') + (D.length > 4 ? ' …' : '') + ' (every other ' + c.name + ' appears once)', { slip: true });
    }
    { const tm = timeOf(st), u = st && st.shape !== 'wide' && st.subject, U = u && T.cols.find(c => c.name === u), Tc = tm && T.cols.find(c => c.name === tm);
      if (U && Tc) { const m = new Map(), dup = []; for (let i = 0; i < n; i++) { const a = raw(U, i), b = raw(Tc, i); if (MISS.test(a) || MISS.test(b)) continue; const k = a + '\u0001' + b; if (m.has(k)) dup.push([m.get(k), i + 1, a, b]); else m.set(k, i + 1); }
        if (dup.length && dup.length <= Math.max(2, 0.05 * m.size)) add('duptime', U, [...new Set(dup.flatMap(d => [d[0], d[1]]))].sort((a, b) => a - b), dup.slice(0, 4).map(d => u + ' “' + d[2] + '” has two rows at ' + tm + ' ' + d[3] + ' (rows ' + d[0] + ' and ' + d[1] + ')').join('; ') + (dup.length > 4 ? ' …' : ''), { slip: true }); } }
    if (cols.length >= 4) {
      const m = new Map(), dup = []; for (let i = 0; i < n; i++) { const k = cols.map(c => raw(c, i)).join('\u0001'); if (cols.every(c => raw(c, i) === '')) continue; if (m.has(k)) dup.push([m.get(k), i + 1]); else m.set(k, i + 1); }
      if (dup.length) add('duprow', null, [...new Set(dup.flat())].sort((a, b) => a - b), dup.slice(0, 4).map(d => 'rows ' + d[0] + ' and ' + d[1]).join('; ') + (dup.length > 4 ? ' …' : '') + ' are the same in every column: entered twice?', { slip: true });
    }
    // a derived column that disagrees with its parts: rate = a / b (or 100 a / b) on most rows, beyond rounding on a few
    { const N = cols.filter(c => c.kind === 'number').slice(0, 24), parts = N.filter(c => c.num.every(v => !isFinite(v) || v >= 0));
      for (const r of N) {
        if (r.num.every(v => !isFinite(v) || Number.isInteger(v))) continue;
        const tol = 0.5 * Math.pow(10, -ocDec(r)) + 1e-9;
        let hit = null;
        for (const a of parts) { if (a === r) continue; for (const b of parts) { if (b === r || b === a) continue;
          for (const k of [1, 100]) { let m = 0, ok = 0; const bad = []; for (let i = 0; i < n; i++) { const x = a.num[i], y = b.num[i], z = r.num[i]; if (!isFinite(x) || !isFinite(y) || !isFinite(z) || !(y > 0)) continue; m++; if (Math.abs(z - k * x / y) <= tol) ok++; else bad.push(i + 1); if (m === 20 && ok < 16) break; }
            if (m >= 5 && ok >= 0.9 * m && bad.length) { hit = { a, b, k, bad }; break; } }
          if (hit) break; } if (hit) break; }
        if (hit) add('derived', r, hit.bad, r.name + ' is not ' + (hit.k === 100 ? '100 × ' : '') + hit.a.name + ' / ' + hit.b.name + ' in ' + qcList(hit.bad) + ', as it is on every other row (beyond rounding to ' + ocDec(r) + ' decimals): ' + hit.bad.slice(0, 3).map(i => fmt(r.num[i - 1]) + ' where ' + hit.a.name + ' / ' + hit.b.name + ' gives ' + fmt(hit.k * hit.a.num[i - 1] / hit.b.num[i - 1])).join('; '), { slip: true });
      } }
    // a baseline with no follow-up (dropout), counted per group: said, because dropout that differs between groups can bias the comparison
    { const pp = prePostOf(T), G = st && st.group && T.cols.find(c => c.name === st.group);
      if (pp && G) { const P = T.cols.find(c => c.name === pp.pre), F = T.cols.find(c => c.name === pp.post), by = new Map(), rows = [];
        for (let i = 0; i < n; i++) { const g = raw(G, i); if (MISS.test(g) || !isFinite(P.num[i])) continue; if (!by.has(g)) by.set(g, [0, 0]); const b = by.get(g); b[1]++; if (!isFinite(F.num[i])) { b[0]++; rows.push(i + 1); } }
        if (rows.length) { const L = [...by.entries()], same = qcSame(L.map(x => x[1]));
          add('dropout', F, rows, nf(rows.length) + ' row' + (rows.length === 1 ? ' has ' : 's have ') + pp.pre + ' but no ' + pp.post + ': ' + L.map(([g, b]) => nf(b[0]) + ' of ' + nf(b[1]) + ' in ' + g).join(', ') + (same ? ' (about the same share in each group).' : '. The share is not the same in each group: dropout that differs between groups can bias the comparison.'), { miss: true, dropout: L.map(([g, b]) => ({ group: g, missing: b[0], of: b[1] })), differs: !same }); } } }
    // a unit with no value at the last time point, counted per group (repeated measures over time)
    { const tm = timeOf(st), u = st && st.shape !== 'wide' && st.subject, U = u && T.cols.find(c => c.name === u), Tc = tm && T.cols.find(c => c.name === tm), G = st && st.group && T.cols.find(c => c.name === st.group), V = st && T.cols.find(c => c.name === st.value);
      if (U && Tc && G && V) { const last = new Map(), grp = new Map(); let tmax = -Infinity;
        for (let i = 0; i < n; i++) { const a = raw(U, i), t = timeNum(Tc, i); if (MISS.test(a) || !isFinite(t)) continue; if (!grp.has(a)) grp.set(a, raw(G, i)); if (isFinite(V.num[i])) { tmax = Math.max(tmax, t); last.set(a, Math.max(last.has(a) ? last.get(a) : -Infinity, t)); } }
        const miss = [...grp.keys()].filter(a => !(last.get(a) >= tmax));
        if (miss.length && miss.length < grp.size) { const by = new Map(); for (const [a, g] of grp) { if (!by.has(g)) by.set(g, [0, 0]); by.get(g)[1]++; if (miss.includes(a)) by.get(g)[0]++; }
          const L = [...by.entries()], same = qcSame(L.map(x => x[1])), rows = []; for (let i = 0; i < n; i++) if (miss.includes(raw(U, i))) rows.push(i + 1);
          add('dropout', U, rows, nf(miss.length) + ' ' + unitsWord(u) + ' have no ' + st.value + ' at the last ' + tm + ': ' + L.map(([g, b]) => nf(b[0]) + ' of ' + nf(b[1]) + ' in ' + g).join(', ') + (same ? ' (about the same share in each group).' : '. The share is not the same in each group: dropout that differs between groups can bias the comparison.'), { miss: true, dropout: L.map(([g, b]) => ({ group: g, missing: b[0], of: b[1] })), differs: !same }); } } }
    return { items: out, n, empty };
  }
  // (item 70) what the reading takes as the outcome, and why, with the warnings and the next steps that fit the shape; never acted on by itself
  function outcomeOf(st, C) {
    const T = C.T, S = C.S || {}, R = st.roles || {}, v = st.value, g = st.group, here = n => !!n && T.head.includes(n), o = { kind: 'plain', text: '', notes: [], acts: [], asks: [], stats: false };
    if (st.shape === 'wide' || !here(v) || !C.order.length) return null;
    const list = L => L.length <= 2 ? L.join(' and ') : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1];
    const isAre = L => L.length > 1 ? ' are properties' : ' is a property';
    const tr = trialsOf(T), pp = prePostOf(T), OI = ordinalItems(T), cl = clusterOf(T, st), tm = timeOf(st);
    const props = [...new Set((R.props || []).concat(R.covariates || []))].filter(n => here(n) && n !== g && n !== v && n !== st.subject);
    const per = (R.onePer && here(R.onePer)) ? (rdWords(R.onePer).find(w => OC_PERSON.has(w) && w !== 'code') || unitWord(R.onePer) || 'row') : '';
    const propNote = (who, extra) => { if (props.length) o.notes.push({ k: 'props', text: list(props) + isAre(props) + ' of each ' + who + ': ' + (extra || 'offered as a grouping (Group column) or a covariate, never as the outcome by default.') }); };
    if (S.kind === 'survival') {
      o.kind = 'survival';
      o.text = 'Outcome: the time to the event (' + v + ', with ' + S.event + ' as the event), because ' + S.event + ' holds 0 and 1 named like an event and ' + v + ' is named like the time to it.';
      propNote(per && per !== 'id' ? per : 'animal or patient', 'the log-rank test does not adjust for ' + (props.length > 1 ? 'them' : 'it') + '. A stratified log-rank test and Cox regression are not in SiliCoDraw.');
      for (const p of props) { const c = T.cols.find(x => x.name === p), D = c && new Set(c.raw.map(x => String(x == null ? '' : x).trim()).filter(x => !MISS.test(x))).size; if (c && c.kind === 'text' && D >= 2 && D <= 8) o.acts.push({ id: 'by-' + p, label: 'Survival curves by ' + p, fn: () => setRole('group', p), title: 'Group by ' + p + ' instead of ' + g + ' (a role change: the log says so)' }); }
      return o;
    }
    if (tr && (v === tr.rate || v === tr.succ || v === tr.trials || (st.cols || []).some(c => c.name === v && /\//.test(c.formula)))) {
      o.kind = 'trials';
      o.text = 'Outcome: the share of ' + tr.trials + ' with ' + tr.succ + ' (' + tr.succ + ' out of ' + tr.trials + ', in each ' + g + '), because ' + tr.succ + ' is never more than ' + tr.trials + ' on any row' + (tr.rate ? ' and ' + tr.rate + ' is ' + (tr.pct ? '100 × ' : '') + tr.succ + ' / ' + tr.trials + ' on every row (a rate worked out from them)' : '') + '.';
      const dc = tm || (st.subject && dayCol(st.subject) ? st.subject : ''), tc = dc && T.cols.find(c => c.name === dc), G = T.cols.find(c => c.name === g);   // the column that pairs the rows: the time, or the date set as the unit
      let pairs = 0, days = 0;
      if (tc && G) { const m = new Map(); for (let i = 0; i < T.n; i++) { const t = String(tc.raw[i] == null ? '' : tc.raw[i]).trim(), q = String(G.raw[i] == null ? '' : G.raw[i]).trim(); if (MISS.test(t) || MISS.test(q)) continue; if (!m.has(t)) m.set(t, []); m.get(t).push(q); } days = m.size; pairs = [...m.values()].filter(L => L.length === C.order.length && new Set(L).size === L.length).length; }
      const dw = dc ? (rdWords(dc).slice(-1)[0] === 'date' ? 'day' : dc) : 'row';
      if (st.subject && st.subject === dc) o.notes.push({ k: 'paired', text: 'Compared here: the rate of each ' + g + ' on the same ' + dw + ', in pairs (n = ' + nf(pairs) + ' ' + ocPlural(dw) + '). The pooled table is under Counts.' });
      else {
        o.notes.push({ k: 'pooled', text: 'Each row is one ' + dw + ' of one ' + g + ': the rows are not the units. First: the pooled table under Counts (chi-square or Fisher’s exact test, the risk difference and the relative risk). Pooling adds up the ' + nf(days || T.n) + ' ' + ocPlural(dw) + ', so it ignores how much the rate varies from ' + dw + ' to ' + dw + '.' });
        if (pairs >= 3) o.notes.push({ k: 'pairs', text: 'Each ' + dw + ' holds every ' + g + ' once, so the ' + ocPlural(dw) + ' pair them: comparing the ' + (tr.rate ? tr.rate : 'rate') + ' in pairs (paired t or Wilcoxon test on the ' + nf(pairs) + ' ' + ocPlural(dw) + ') is the alternative.' });
      }
      if (!tr.rate && !(st.cols || []).some(c => c.formula === fRef(tr.succ) + ' / ' + fRef(tr.trials))) o.acts.push({ id: 'rate', label: 'Add the rate (' + tr.succ + ' / ' + tr.trials + ') as a computed column', fn: () => ocAddCol(ocFree(T, 'rate'), fRef(tr.succ) + ' / ' + fRef(tr.trials)) });
      const rateN = tr.rate || ((st.cols || []).find(c => c.formula === fRef(tr.succ) + ' / ' + fRef(tr.trials)) || {}).name;
      if (pairs >= 3 && st.subject !== dc && rateN) o.acts.push({ id: 'pairs', label: 'Compare the ' + rateN + ' in pairs, by ' + dc, fn: async () => { if (st.value !== rateN) await setRole('value', rateN); await setRole('time', ''); await setRole('subject', dc); }, title: 'Unit: ' + dc + ' (each ' + dw + ' holds every ' + g + ' once); a role change, written into the log' });
      if (st.subject && st.subject === dc) o.acts.push({ id: 'pooled', label: 'Back to one row per ' + dw + ' and ' + g, fn: async () => { await setRole('subject', ''); await setRole('time', dc); }, title: 'Unit: none; time: ' + dc });
      const more = T.cols.filter(c => !c.computed && c.kind === 'number' && ![tr.trials, tr.succ, tr.rate, dc, st.subject].includes(c.name) && !(R.rowno || []).includes(c.name)).map(c => c.name);
      if (more.length) o.notes.push({ k: 'second', text: list(more) + (more.length > 1 ? ' are further outcomes' : ' is a second outcome') + ': choose ' + (more.length > 1 ? 'one' : 'it') + ' under Values to compare ' + (more.length > 1 ? 'it' : 'it') + ' (one value per ' + dw + ' and ' + g + ').' });
      o.notes.push({ k: 'plots', text: 'Plots: the rate over ' + (dc || 'the rows') + ' for each ' + g + ' (time course, under Plot) and the pooled shares with n (stacked bars, under Counts).' });
      return o;
    }
    if (OI && OI.items.includes(v)) {
      o.kind = 'ordinal';
      const k = C.order.length, I = OI.items;
      o.text = 'Outcome: ' + nf(I.length) + ' answers on a ' + OI.lo + '–' + OI.hi + ' scale (' + list(I) + '), because these columns hold whole numbers from ' + OI.lo + ' to ' + OI.hi + ' only. Each answer is an outcome of its own; the one compared now is ' + v + '.';
      o.notes.push({ k: 'ordinal', text: 'The answers are ordinal (ordered, but the steps between them need not be equal): medians and rank tests are the default (' + (k > 2 ? 'Kruskal–Wallis with Dunn’s test and Holm' : 'Mann–Whitney') + '); means are a common shortcut.' });
      if (I.length > 1) o.notes.push({ k: 'several', text: 'Comparing all ' + nf(I.length) + ' answers is ' + nf(I.length) + ' tests: correct across them (Holm) or name the one that matters most before you look.' });
      const a = cronbach(T, I, null);
      if (a) { o.stats = true; o.notes.push({ k: 'alpha', text: 'Cronbach’s alpha of the ' + nf(a.k) + ' answers: ' + fmt(a.alpha) + ' (' + nf(a.n) + ' rows with every answer): how consistently they measure one thing.', alpha: a.alpha }); }
      o.acts.push({ id: 'share', label: 'Share of each answer of ' + v + ' by ' + g, fn: () => relSet('xt', 'counts: share of each answer of ' + v + ' by ' + g, { row: g, col: v, count: '', wcols: [], event: '', ord: true, trials: '', succ: '' }), title: 'Counts: a stacked bar per ' + g + ' with the share of each answer' });
      propNote(per && per !== 'id' ? per : 'row');
      return o;
    }
    // a measurement before and after; a unit inside one group (randomized by cluster)
    const isChange = pp && (st.cols || []).some(c => c.name === v && c.formula.replace(/\s+/g, '') === (fRef(pp.post) + '-' + fRef(pp.pre)).replace(/\s+/g, ''));
    if (pp && (v === pp.post || isChange)) {
      o.kind = 'prepost';
      const pw = cl ? ocPlural(cl.pword) : per && per !== 'id' ? ocPlural(per) : 'rows';
      o.text = 'Outcome: ' + pp.post + ', measured after ' + pp.pre + ': the change (' + pp.post + ' − ' + pp.pre + ') per ' + (cl ? cl.pword + ', then per ' + cl.word : per && per !== 'id' ? per : 'row') + ', or ' + pp.post + ' adjusted for ' + pp.pre + ', because ' + pp.pre + ' is named like a measurement before and ' + pp.post + ' like one after.' + (isChange ? ' Compared now: the change, ' + v + '.' : '');
      o.notes.push({ k: 'ancova', text: 'Adjusting for the baseline (ANCOVA) is not in SiliCoDraw; the change is.' });
      if (!isChange) { const ex = (st.cols || []).find(c => c.formula.replace(/\s+/g, '') === (fRef(pp.post) + '-' + fRef(pp.pre)).replace(/\s+/g, '')); o.acts.push(ex ? { id: 'change', label: 'Compare the change (' + ex.name + ')', fn: () => setRole('value', ex.name) } : { id: 'change', label: 'Add the change (' + pp.post + ' − ' + pp.pre + ') and compare it', fn: () => ocAddCol(ocFree(T, 'change'), fRef(pp.post) + ' - ' + fRef(pp.pre)), title: 'A computed column (never a change to the file); missing where ' + pp.post + ' is missing' }); }
      else o.acts.push({ id: 'post', label: 'Compare ' + pp.post + ' itself', fn: () => setRole('value', pp.post) });
      void pw;
    } else if (S.kind === 'repeated') { o.kind = 'repeated'; o.text = 'Outcome: ' + v + ', because it is the column of numbers that changes within each ' + unitOne(st.subject) + '.'; }
    else {
      const skip = new Set([g, st.subject, tm, R.event, R.ttime, R.cluster].concat(R.rowno || [], R.covariates || [], R.props || [], R.batches || [], R.calendar || []).filter(Boolean));
      const cand = T.cols.filter(c => !c.computed && c.kind === 'number' && !skip.has(c.name) && c.name !== R.onePer && new Set(c.num.filter(isFinite)).size >= 3).map(c => c.name);
      o.text = 'Outcome: ' + v + ', because ' + (cand.length > 1 ? 'it is the first column of measurements' : 'it is the column of measurements') + ' (not an id, a group, a time or a property of each ' + (per && per !== 'id' ? per : 'unit') + ').';
      const alts = cand.filter(n => n !== v).slice(0, 2);
      const xt = xtOf(T, st), cnt = xt && ((xt.wcols || []).includes(v) || xt.count === v);   // (counts: Counts reads them)
      if (alts.length && !cnt && R.valueOk !== v && R.by !== 'user') o.asks.push({ q: 'Is ' + v + ' the outcome' + (alts.length > 1 ? ', or ' + alts.join(' or ') : ', or ' + alts[0]) + '?', yes: v, alts });
    }
    if (cl) {
      const per2 = cl.perGroup, eq = per2.every(x => x[1] === per2[0][1]), nU = per2.reduce((s, x) => s + x[1], 0);
      o.notes.push({ k: 'cluster', text: 'The ' + ocPlural(cl.word) + ', not the ' + ocPlural(cl.pword) + ', were assigned: ' + (eq ? nf(per2[0][1]) + ' ' + ocPlural(cl.word) + ' per ' + g : per2.map(x => nf(x[1]) + ' in ' + x[0]).join(', ')) + ' (randomized by ' + cl.word + '), so n is the number of ' + ocPlural(cl.word) + '. First: compare the ' + cl.word + ' means (the tests under Tests, n = ' + nf(nU) + ' ' + ocPlural(cl.word) + '). A test on the ' + nf(C.rows.length) + ' ' + ocPlural(cl.pword) + ' (Other tests) treats them as independent: pseudo-replication, with p values that are too small. Mixed models are not in SiliCoDraw.' });
    }
    if (o.kind === 'prepost') { const Q = qualityOf(T, st).items.find(x => x.k === 'dropout'); if (Q) o.notes.push({ k: 'dropout', text: 'Missing follow-ups: ' + Q.dropout.map(d => nf(d.missing) + ' of ' + nf(d.of) + ' in ' + d.group).join(', ') + (Q.differs ? ': not the same share in each group, and dropout that differs between groups can bias the comparison.' : ' (about the same share in each group).') }); }
    propNote(o.kind === 'repeated' ? unitOne(st.subject) : per && per !== 'id' ? per : 'unit');
    return o;
  }
  const ocFree = (T, b) => { let n = b, i = 2; while (T.head.includes(n)) n = b + '_' + (i++); return n; };
  async function ocAddCol(name, formula) {   // a computed column made from the reading's suggestion, then compared: the same step as Add under Computed columns
    act('setup', 'computed column ' + name, s => { s.cols = (s.cols || []).concat([{ name, formula }]); });
    await saveA(); say('Added the computed column ' + name); await setRole('value', name);
  }
  async function ocAnswer(q, v) {
    if (v === q.yes) { act('setup', 'reading confirmed: outcome ' + v, s => { s.roles = Object.assign({}, s.roles || rolesOf({}, s, 'user'), { valueOk: v }); }); await saveA(); draw(); return; }
    await setRole('value', v);
  }
  function outcomeBlock(st, C) {
    let o = null; try { o = outcomeOf(st, C); } catch (e) { console.warn('SiliCoDraw workspace: the outcome reading', e); o = null; }
    if (!o) return null;
    const kids = [el('p', { class: 'dw-read-o', 'data-outcome-text': o.kind, text: o.text })];
    for (const q of o.asks) kids.push(el('div', { class: 'dw-row', 'data-outcome-ask': '1' }, [el('span', { text: q.q }), btn('Yes, ' + q.yes, () => ocAnswer(q, q.yes), { 'data-do': 'outcome-yes' })].concat(q.alts.map(a => btn('No, ' + a, () => ocAnswer(q, a), { 'data-do': 'outcome-no', 'data-alt': a })))));
    for (const n of o.notes) kids.push(el('p', { class: n.k === 'cluster' || n.k === 'pooled' || (n.k === 'dropout' && /not the same/.test(n.text)) ? 'dw-flag' : 'muted', 'data-outcome-note': n.k, text: n.text }));
    if (o.stats) kids.push(api.ui.statsNote());
    if (o.acts.length) kids.push(el('div', { class: 'dw-row', 'data-outcome-acts': '1' }, o.acts.map(a => btn(a.label, a.fn, Object.assign({ 'data-do': 'outcome-' + a.id }, a.title ? { title: a.title } : {})))));
    return el('div', { class: 'dw-outcome', 'data-outcome': o.kind }, kids);
  }

  /* ---------- the panel "Things to check" (item 70) ---------- */
  const qcKey = st => canon({ j: st.joinCase === true ? 1 : 0, g: st.group || '', v: st.value || '', u: st.shape !== 'wide' && st.subject || '', t: timeOf(st), e: (st.roles || {}).event || '' });
  const qcOf = st => ocOf(W.set.T, 'quality:' + qcKey(st), () => qualityOf(W.set.T, st));
  async function excludeRows(rows, reason) {   // Exclude… of a line: the hand exclusion of each row (one step to undo), each logged as Exclude… on a row logs it
    const A = W.A, n = resultsShown(A), T = curAT(), st0 = A.state, have = new Set((st0.hand || []).map(h => h.row)), R = rows.filter(r => !have.has(r) && r >= 1 && r <= T.n);
    if (!R.length) { say('Those rows are excluded already'); return; }
    const V = validRows(T, st0), add = R.map(row => ({ row, reason: reason || '', at: utcMin(), after: n, sig: rowSig(T, row), was: rowCells(T, row).map(x => x.slice(0, 60)) }));
    act('hand', 'exclusion of ' + (R.length === 1 ? 'row ' + R[0] : R.length + ' rows') + ' by hand', st => { st.hand = (st.hand || []).concat(add); }, { logged: true });
    for (const row of R) { const r = V.find(x => x.row === row); await addEntry(A, 'exclude-hand', 'row ' + row + (r ? ' (' + r.group + ', ' + r.value + ')' : '') + ' excluded by hand; reason: ' + (reason || 'no reason given') + '; ' + (n ? 'made after ' + n + ' test result' + (n === 1 ? '' : 's') + ' had been shown (flagged)' : 'made before any test result was shown'), { row, reason: reason || '', shownBefore: n, flagged: n > 0 }); }
    W.qcForm = null; await saveA(); draw(); syncPlots(R.length === 1 ? 'row ' + R[0] + ' excluded by hand' : R.length + ' rows excluded by hand');
    say(R.length === 1 ? 'Row ' + R[0] + ' excluded (logged)' : R.length + ' rows excluded (logged)');
  }
  function qualityPanel(T, st, C) {
    const Q = qcOf(st), kids = [], open = W.qcOpen || (W.qcOpen = new Set());
    if (!Q.items.length) kids.push(el('p', { class: 'muted', 'data-quality': 'clean', text: 'Nothing to check found: ' + nf(Q.n) + ' rows, no empty cells.' }));
    else {
      kids.push(el('p', { class: 'muted', text: 'Flagged, never changed: the values stay as they are in the file. A missing value is left out of each test and plot that needs it (the n shown counts what is left). Exclude… is your own step, with a reason, and goes into the log.' }));
      const ul = el('ul', { class: 'dw-qc', role: 'list' });
      Q.items.forEach((it, j) => {
        const id = it.k + ':' + it.col + ':' + it.rows[0], li = el('li', { 'data-qc': it.k, 'data-col': it.col }, [el('span', { class: 'dw-qc-t', text: it.text })]);
        const shown = open.has(id), left = it.rows.filter(r => !C.hand.has(r));
        li.appendChild(el('div', { class: 'dw-row' }, [btn(shown ? 'Hide the rows' : 'Show the rows', () => { if (open.has(id)) open.delete(id); else open.add(id); draw(); }, { 'data-do': 'qc-show', 'aria-expanded': String(shown) }),
          it.slip && left.length ? btn('Exclude…', () => { W.qcForm = id; draw(); }, { 'data-do': 'qc-exclude', 'aria-label': 'Exclude ' + qcList(left) + ' by hand' }) : null,
          it.slip && !left.length ? el('span', { class: 'muted', text: 'excluded by hand' }) : null]));
        if (shown) {
          const R = it.rows.slice(0, 20), heads = T.cols.filter(c => !c.computed);
          li.appendChild(el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d', 'data-qc-rows': it.k }, [el('thead', null, [el('tr', null, [el('th', { text: '#' })].concat(heads.map(c => el('th', { text: c.name, class: c.name === it.col ? 'dw-qc-c' : '' }))))]),
            el('tbody', null, R.map(r => el('tr', { 'data-row': String(r), class: C.excluded.has(r) ? 'dw-x' : '' }, [el('td', { text: String(r) })].concat(heads.map(c => el('td', { class: c.name === it.col ? 'dw-qc-c' : '', text: String(c.raw[r - 1] == null ? '' : c.raw[r - 1]).slice(0, 40) }))))))])]));
          if (it.rows.length > 20) li.appendChild(el('p', { class: 'muted', text: 'The first 20 of ' + nf(it.rows.length) + ' rows.' }));
        }
        if (W.qcForm === id && it.slip && left.length) {
          const inp = el('input', { type: 'text', 'aria-label': 'Reason for the exclusion', value: 'looks like a slip: ' + it.text.slice(0, 120) });
          li.appendChild(el('div', { class: 'dw-form', 'data-qc-form': it.k }, [el('p', { text: 'Exclude ' + qcList(left) + ' by hand? The rows stay in the table, drawn hollow and left out of the results; the log keeps the reason.' }),
            el('div', { class: 'dw-row' }, [inp, btn('Exclude ' + (left.length === 1 ? 'the row' : nf(left.length) + ' rows'), () => excludeRows(left, inp.value.trim()), { class: 'primary', 'data-do': 'qc-exclude-ok' }), btn('Cancel', () => { W.qcForm = null; draw(); }, { 'data-do': 'qc-exclude-cancel' })])]));
        }
        ul.appendChild(li);
      });
      kids.push(ul);
    }
    return panel('Things to check', kids, '', 'quality');
  }
  function qualityChip(st) {
    const Q = qcOf(st), n = Q.items.length;
    return btn(n ? nf(n) + (n === 1 ? ' thing to check' : ' things to check') : 'Nothing to check', () => { const s = root && root.querySelector('[data-pan="quality"]'); if (s) { s.scrollIntoView({ block: 'start', behavior: 'smooth' }); const h = s.querySelector('h3'); if (h) { h.tabIndex = -1; try { h.focus({ preventScroll: true }); } catch (e) { /* none */ } } } },
      { class: 'dw-chip dw-qchip' + (n ? ' dw-qchip-on' : ''), 'data-do': 'quality-jump', 'data-n': String(n), title: n ? 'Empty cells and values that look like a slip: the panel Things to check' : 'No empty cell and no value that looks like a slip' });
  }
  // (item 70) how missing values were treated, said under each test result and plot: left out of that analysis; n counts what is left
  function missNote(st, C, what) {
    const T = C.T, G = T.cols.find(c => c.name === st.group), V = T.cols.find(c => c.name === st.value); if (!G || !V || st.shape === 'wide') return '';
    let nv = 0, ng = 0; for (let i = 0; i < T.n; i++) { if (MISS.test(String(G.raw[i] == null ? '' : G.raw[i]).trim())) ng++; else if (!isFinite(V.num[i])) nv++; }
    if (!nv && !ng) return '';
    return 'Missing values: ' + (nv ? nf(nv) + ' row' + (nv === 1 ? '' : 's') + ' with no ' + st.value : '') + (nv && ng ? ' and ' : '') + (ng ? nf(ng) + ' row' + (ng === 1 ? '' : 's') + ' with no ' + st.group : '') + ' are left out of this ' + what + ' (never read as 0)' + (C.sumAll ? '; each ' + unitOne(st.subject) + '’s ' + (C.S && C.S.kind === 'repeated' ? 'summary' : 'mean') + ' uses the rows it has' : '') + '. n counts what is left.';
  }
  const PLACE_KEYS = new Set(['id', 'type', 'x', 'y', 'w', 'h', 's', 'r', 'name', 'link', 'nLabel']);   // (2026-12-01) what a plot's own choices never set on a placement (its place, size, name and token; n's word as below)
  const LIVE_KEYS = ['table', 'colX', 'colY', 'colGroup', 'colSubject', 'order', 'test', 'compare', 'correct', 'dataSet', 'dataHash', 'dataPlot', 'exTable', 'colGrad', 'layout', 'peakProm', 'vmarks', 'xrev', 'lim', 'labN', 'yrel', 'mirror', 'cmap', 'zmin', 'zmax', 'zlabel', 'htrans'];   // (dataRev goes along when one of these changes; item 78: a trace's choices; slice 3: a spectrum's and a matrix's)
  const curFile = () => { try { return ED().figures.FILE || ''; } catch (e) { return ''; } };
  const figObj = id => { try { const sc = ED().fig.get(); const walk = L => { for (const o of L || []) { if (o.id === id) return o; const k = o.objects && walk(o.objects); if (k) return k; } return null; }; return walk(sc.objects || []); } catch (e) { return null; } };
  function resultShownNow(st) { return !!(st.test && st.test.test && W.A.shown[resultKey(W.A, st)] && !W.stale); }
  // live placements (integration map row 6): a plot placed from here follows the analysis in the figure open under Home, with a quiet mark and Undo (which holds it).
  // The trust rule: only a plot whose link token the user's record of placements lists for this figure and this data set is touched. A plot
  // that merely names the data set (another person's figure, a Save-as copy, one placed before the rule) is left as it is: no update, no log entry, no save of the
  // analysis file; onFigure asks about it (the loader's one line), and after a yes it is recorded and follows like the others.
  const figPlots = () => { try { const out = [], walk = L => { for (const o of L || []) { if (o && o.type === 'dplot') out.push(o); if (o && o.objects) walk(o.objects); } }; walk((ED().fig.get() || {}).objects); return out; } catch (e) { return []; } };
  async function syncPlots(why, caughtUp) {   // caughtUp: a figure caught up as it opened (or changed outside): the note that stays (the loader's catchUp)
    const w = W; if (!w || !Array.isArray(w.A.placed) || !api || !api.links) return;
    const file = curFile(), src = 'data/' + w.name, st = w.A.state, PC = plotC(w.set.T, st, w.A, w.set.values), C = PC.C, f = ED().fig, changed = [];
    C.staleMark = PC.stale;
    ensurePlots(w, C);
    for (const o of figPlots()) {   // a recorded placement in this figure that this analysis has no line for yet (the user said yes to it): it gets one
      if (o.dataSet !== w.name || !o.dataPlot || !api.links.ok(o, src) || w.A.placed.some(p => p.figure === file && p.element === o.id)) continue;
      w.A.placed.push({ plot: o.dataPlot, def: plotNum(o.dataPlot) >= (w.A.plotsFrom || 1) ? o.dataPlot : '', element: o.id, figure: file, kind: o.kind || 'dot', test: !!o.test, at: utcMin(), held: null });   // (2026-12-01: a plot of the list by its id; one placed before the list by its kind)
    }
    let took = false;
    for (const p of w.A.placed) {
      if (p.held || p.figure !== file) continue;
      const o = figObj(p.element); if (!o) { p.gone = true; continue; }
      p.gone = false;
      if (o.type !== 'dplot' || o.dataSet !== w.name || !api.links.ok(o, src)) continue;   // not recorded as placed here: never written into
      // (2026-12-01) the plot it shows: deleted, it keeps what it showed (said here and in the figure's check); a kind that does not fit the reading now: left as it is
      const d = defOfPlaced(w, p, o);
      if (!d) { try { if (typeof dpFlag === 'function') dpFlag(o.id, 'data plot: its plot was deleted in the Data workspace (data set ' + w.name + '); it keeps what it last showed and no longer follows'); } catch (e) { /* an editor without the hook */ } continue; }
      if (!kindOk(d.kind, st, C) && !d.auto) continue;
      // (item 43, design 3.4) a placed plot is never changed by a reading: one placed counting rows keeps counting rows until the user chooses
      // "Show the participants instead" or "Keep, and say so"; meanwhile it is flagged here and in the figure's check
      if (p.mode !== 'rows' && p.mode !== 'units') p.mode = o.colSubject ? 'units' : 'rows';
      // (2026-12-01) its plot's own choices changed since it took them (kind, error bars, points, lines, test, labels, a scatter's columns): it takes them now
      const sigNow = plotSig(d), take = (p.sig || d.base) !== sigNow;
      if (take) {
        if (d.points !== (p.pts === undefined ? 'units' : p.pts)) { p.mode = st.subject && d.points !== 'rows' ? 'units' : 'rows'; p.keep = !!(st.subject && d.points === 'rows'); }
        if (d.lines !== (p.ln === undefined ? 'units' : p.ln)) { if (d.lines === 'means') p.lines = 'means'; else delete p.lines; }
      }
      const kind = take ? kindNow(d, st, C) : o.kind, withT = (!!p.test || !!o.test) && d.test !== false;
      const want = take ? defProps(st, C, d, kind, withT, p.mode, p.keep, !!o.test, p.lines).props : defProps(st, C, Object.assign({}, d, { xlabel: '', ylabel: '' }), kind, withT, p.mode, p.keep, !!o.test, p.lines).props, diff = {}, before = {};
      if (p.plot) want.dataPlot = p.plot;   // (a placement made before the list keeps the id it has)
      flagPlaced(p, o, st, C);
      for (const k of take ? Object.keys(want).filter(k => !PLACE_KEYS.has(k)) : LIVE_KEYS) if (want[k] !== undefined && String(o[k] == null ? '' : o[k]) !== String(want[k])) { diff[k] = want[k]; before[k] = o[k] == null ? '' : o[k]; }
      { const have = o.nLabel == null ? '' : String(o.nLabel); if (have !== want.nLabel && ourNLabel(have, p) && !(p.mode === 'rows' && !p.keep && st.subject)) { diff.nLabel = want.nLabel; before.nLabel = have; p.nl = want.nLabel; } }   // (never a word the user typed; a plot counting rows keeps its word until the user chooses)
      if (!take && o.kind === 'heat' && want.kind === 'heat') {   // (item 78, slice 3) a heat map's axis labels: swapped with its axes; the columns' name follows while it is the one the workspace wrote (a label typed in the figure stays)
        const m = matOf(w.set.T, st), tw = !!want.htrans, s0 = v => v == null ? '' : String(v); let xl = s0(o.xlabel), yl = s0(o.ylabel);
        if (tw !== !!o.htrans) { const t = xl; xl = yl; yl = t; }
        if (m) { const last = s0(p.hxl), cur = tw ? yl : xl; if (cur === last && m.xname !== last) { if (tw) yl = m.xname; else xl = m.xname; } p.hxl = m.xname; }
        if (xl !== s0(o.xlabel)) { diff.xlabel = xl; before.xlabel = s0(o.xlabel); }
        if (yl !== s0(o.ylabel)) { diff.ylabel = yl; before.ylabel = s0(o.ylabel); }
      }
      if (take) { p.sig = sigNow; p.pts = d.points; p.ln = d.lines; p.kind = kind; took = true; }
      if (!Object.keys(diff).length) continue;
      diff.dataRev = want.dataRev; before.dataRev = o.dataRev == null ? '' : o.dataRev;
      if (diff.test || want.test) {
        let sL = PC.stale ? Object.assign({}, st, { rule: null, hand: [] }) : st, CL = C;
        if (p.mode === 'rows' && st.subject && !st.test.rows) { sL = Object.assign({}, sL, { test: Object.assign({}, st.test, { rows: true }) }); CL = compute(w.set.T, sL); }   // (item 43: what that plot shows is the test on its rows)
        if (CL.results && CL.results.all && want.test) await logResult(sL, CL, 'in figure ' + file);
      }
      try { f.update(p.element, diff); changed.push({ p, before }); p.at = utcMin(); p.why = why; } catch (e) { console.warn('workspace: a placed plot was not updated', e); }
    }
    if (!changed.length) { if (took) await saveA(); return; }
    await saveA();
    w.lastSync = { at: utcMin(), why, n: changed.length, file };
    const msg = (changed.length === 1 ? '1 plot' : changed.length + ' plots') + ' in ' + figName(file) + ' updated from ' + w.name + ' (' + why + ')' + (PC.stale ? '. The data set changed after the exclusions were made: all rows are shown until you check them in the Data workspace.' : '');
    const a0 = api; try { if (caughtUp && typeof api.catchUp === 'function') api.catchUp(msg, 'Undo', () => holdPlots(changed, w, a0)); else ED().ui.toastAct(msg, 'Undo', () => holdPlots(changed, w, a0)); } catch (e) { say(msg); }
    try { if (!(caughtUp && typeof api.catchUp === 'function')) ED().ui.srSay(msg); } catch (e) { /* none */ }
    if (W === w && view && view.kind === 'set') draw();
  }
  async function holdPlots(changed, w, a0) {   // the quiet mark's Undo: the plot goes back to what it showed and is held there (no analysis step: no log entry)
    w = w || W; const keepA = api, keepW = W, own = !api && a0; if (own) api = a0; if (w && w.light && W !== w) W = w;
    try {
      for (const { p, before } of changed) { try { ED().fig.update(p.element, before); } catch (e) { /* gone meanwhile */ } p.held = { at: utcMin(), why: p.why || '' }; }
      await saveA(); await saving; if (W && !W.light && view && view.kind === 'set') draw();
      say('Held as before. “Follow the data set again” is in the Plot panel.');
    } finally { if (W === w && w && w.light) W = keepW; if (own && !mountedNow) api = keepA; }
  }

  /* ---------- a figure opened (or changed outside) while this tab is not open: its plots follow too (the loader's onFigure, ground work 2026-11-27) ----------
     The loader calls it only when the figure holds a dplot with dataPlot (a plot placed from here). Each data set named there is read with its analysis file
     (nothing is drawn; a damaged or missing analysis file is left alone) and the plots follow it, with the same quiet mark and Undo as in the open tab. */
  let mountedNow = false, followQ = Promise.resolve();
  async function lightLoad(name) {
    if (!ED().data.DS_RE.test(name)) return null;
    const set = await readSet(name).catch(() => null); if (!set) return null;
    for (const p of [anPath(name), altPath(name)]) {
      let raw = null; try { raw = await api.store.read(p, { as: 'text' }); } catch (e) { return null; }
      if (raw == null) return null;
      let A = null; try { A = JSON.parse(raw); } catch (e) { return null; }
      if (!A || typeof A !== 'object' || !Array.isArray(A.log) || !Array.isArray(A.versions) || !A.versions.length || !A.state || typeof A.name !== 'string') return null;
      if (A.name !== name) continue;
      if (!Array.isArray(A.placed)) A.placed = [];
      if (!A.shown || typeof A.shown !== 'object') A.shown = {}; if (!Array.isArray(A.used)) A.used = [];
      if (A.state.roles === undefined && A.state.shape !== 'wide') applyReading(A.state, set.T, 'reading');   // (item 43: as when it is opened; kept only with a change the placements make)
      const lw = { name, set, A, ap: p, undo: Array.isArray(A.undo) ? A.undo : [], redo: Array.isArray(A.redo) ? A.redo : [], stale: false, form: null, broken: 0, outside: '', conflict: '', rev: A.rev | 0, savedN: A.log.length, gen: 0, noSave: false, damaged: null, light: true };
      ensurePlots(lw);   // (2026-12-01: the list of plots, in memory as when it is opened)
      return lw;
    }
    return null;
  }
  function onFigure(a, info) { return (followQ = followQ.then(() => followFigure(a, info)).catch(e => console.warn('workspace: a figure was not brought up to date', e))); }
  async function followFigure(a, info) {
    const own = !api; if (own) api = a;
    try {
      const plots = figPlots().filter(o => o.dataPlot && typeof o.dataSet === 'string' && o.dataSet), names = new Set(plots.map(o => o.dataSet));
      for (const name of names) {
        const src = 'data/' + name, mineN = plots.filter(o => o.dataSet === name), trusted = mineN.filter(o => a.links.ok(o, src));
        const asked = mineN.filter(o => { const s = a.links.state(o, src); return s === 'copy' || s === 'unknown' || s === 'none'; });
        // a plot that is not recorded as placed in this figure: asked about only when this computer has that data set with its analysis (else nothing would go in)
        if (asked.length && ((W && W.name === name && !W.light) || await lightLoad(name))) for (const o of asked) a.links.ask({ element: o.id, src, label: 'data set “' + name + '”' });
        if (!trusted.length) continue;
        if (mountedNow) { if (W && W.name === name && !W.light && view && view.kind === 'set') await syncPlots('brought up to date', true); continue; }   // (open on another data set: that one follows when it is opened)
        const w = await lightLoad(name); if (!w || mountedNow) continue;
        const keep = W; W = w;
        try { await syncPlots(info && info.what === 'opened' ? 'the analysis changed since' : info && info.what === 'confirmed' ? 'you said to follow your files' : 'brought up to date', true); await saving; } finally { if (W === w) W = keep; }
      }
    } finally { if (own && !mountedNow && api === a) api = null; }
  }
  async function followAgain(p) { p.held = null; await saveA(); await syncPlots('followed again'); draw(); }
  /* ---------- the kept rows, for the Tables tab (usability check 2, finding 1, 2026-11-28): ONE definition of what an analysis leaves out ----------
     A table made from a data set leaves out the rows this analysis excludes (its rule and its exclusions by hand), exactly as the placed plots do:
     compute()'s `excluded`, on the state the plots follow (the open analysis when it is this data set, else the analysis file). Given through the
     loader (register's `provides`; Tables calls api.use('workspace').kept(name)). Read-only: nothing is written, logged, drawn or asked.
     -> null when this computer has no readable analysis of the data set; else {rows: [rows of the file], cells: [[column, row of the file]] (a table
     read as one column per group: one value each), n, wide, rule, hand}. */
  function keptFor(a, name) { const q = followQ.then(() => keptNow(a, name)); followQ = q.catch(() => null); return q; }
  async function keptNow(a, name) {
    const own = !api; if (own) api = a;
    try {
      let set = null, st = null, A = null;
      if (W && !W.light && W.name === name && W.A && W.A.state) { set = W.set; st = W.A.state; A = W.A; }
      else { const w = await lightLoad(name); if (!w) return null; set = w.set; st = w.A.state; A = w.A; }
      const wide = st.shape === 'wide', hn = handNow(anaTable(set.T, st).T, st, A, set.values);
      if (!hn) return { rows: [], cells: [], n: 0, wide, rule: st.rule ? ruleText(st.rule) : '', hand: (st.hand || []).length, stale: true };   // (review 6) not certain: no row is dropped
      const C = compute(set.T, Object.assign({}, st, { hand: hn.map(row => ({ row })) })), rows = [], cells = [];
      for (const r of [...C.excluded].sort((x, y) => x - y)) {
        if (!wide) { rows.push(r); continue; }
        const g = C.T.cols[0].raw[r - 1], fr = +C.T.cols[2].raw[r - 1];   // (one column per group: the value's column and its row in the file)
        if (g != null && fr > 0) cells.push([String(g), fr]);
      }
      return { rows, cells, n: rows.length + cells.length, wide, rule: st.rule ? ruleText(st.rule) : '', hand: (st.hand || []).length };
    } finally { if (own && !mountedNow && api === a) api = null; }
  }
  function pathsFor(a, name) { const own = !api; if (own) api = a; try { return [anPath(name), altPath(name)]; } finally { if (own && !mountedNow && api === a) api = null; } }   // (the Tables tab keeps a copy of this rule; its self-test compares the two)
  /* ---------- several plots from one data set (2026-12-01): a list of named plots in the analysis, each its own live thing ----------
     state.plots = [{id, name, kind, err, points, lines, test, xlabel, ylabel, legend, x, y, made, base, old, auto?}]: id 'p<n>' (A.plotSeq: never used
     twice in one analysis, also after a delete or an undo); name '' = named by its kind ("Dots", "Dots 2"); err the error bars or band; points 'units' |
     'rows'; lines 'units' | 'means' (a time course); test false = no test result on it; xlabel, ylabel, legend '' = written from the data; x, y = a
     scatter's own columns ('' = the Two measurements panel's); auto = not chosen yet: it shows the kind the reading suggests first (fixed once it is
     placed or changed); base = its sig when made; old = made from an analysis of before the list: the kind of the earlier placements it stands for.
     The list sits in the state: Undo and Redo cover it. A placement names its plot in the figure (dataPlot) and here (placed[].def); it follows the
     data set as before and takes its plot's own choices when they change (placed[].sig, the sig it last took). The exclusions, the log and the
     results stay with the data set. An analysis from before the list is read as a list in memory (opening writes nothing): one plot per kind placed
     before, the counts and the scatter as entries of their own; its placements (ids below plotsFrom, one each) find their plot by their kind. A
     placement whose plot was deleted keeps what it showed (as when its data set is gone) and says so, never taking another plot's place. */
  const PLOT_KINDS = ['dot', 'box', 'bar', 'line', 'paired', 'km', 'stack', 'scatter', 'trace', 'calib', 'dose', 'stick', 'heat'];
  const REL_KINDS = ['stack', 'scatter', 'trace', 'calib', 'dose', 'stick', 'heat'];   // the kinds drawn from their own panel's reading (relProps / putRel), not from the groups
  const KIND_NAME = { dot: 'Dots', box: 'Box', bar: 'Bars', line: 'Time course', paired: 'Paired', km: 'Survival', stack: 'Counts', scatter: 'Two measurements', trace: 'Trace', calib: 'Calibration', dose: 'Dose–response', stick: 'Mass spectrum', heat: 'Heat map' };
  const errDef = k => k === 'line' ? 'ci95' : 'sd';
  const plotNum = id => { const m = /^p([0-9]{1,6})$/.exec(String(id || '')); return m ? +m[1] : 0; };
  const plotSig = d => api.sha256Sync(canon({ k: d.kind, e: d.err || '', p: d.points || 'units', l: d.lines || 'units', t: d.test === false ? 0 : 1, x: d.xlabel || '', y: d.ylabel || '', cx: d.x || '', cy: d.y || '' })).slice(0, 12);
  function normPlots(L) {   // read strictly (the analysis file may have been edited outside)
    const out = [], seen = new Set(), s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
    for (const d of Array.isArray(L) ? L : []) {
      if (!d || typeof d !== 'object' || !plotNum(d.id) || seen.has(d.id) || !PLOT_KINDS.includes(d.kind)) continue;
      seen.add(d.id);
      const o = { id: d.id, name: s(d.name, 80).trim(), kind: d.kind, err: ['sd', 'sem', 'ci95', 'none'].includes(d.err) ? d.err : errDef(d.kind), points: d.points === 'rows' ? 'rows' : 'units', lines: d.lines === 'means' ? 'means' : 'units', test: d.test !== false,
        xlabel: s(d.xlabel, 200), ylabel: s(d.ylabel, 200), legend: s(d.legend, 4000), x: s(d.x, 200), y: s(d.y, 200), made: s(d.made, 40), base: s(d.base, 16), old: PLOT_KINDS.includes(d.old) ? d.old : '' };
      if (d.auto === true) o.auto = true;
      out.push(o);
    }
    return out;
  }
  const plotsOf = w => (w && w.A && w.A.state && Array.isArray(w.A.state.plots)) ? w.A.state.plots : [];
  const blankPlot = (id, kind, more) => Object.assign({ id, name: '', kind, err: errDef(kind), points: 'units', lines: 'units', test: true, xlabel: '', ylabel: '', legend: '', x: '', y: '', made: '', base: '', old: '' }, more || {});
  function ensurePlots(w, C) {   // -> the list (made in memory for an analysis of before it, or a new one)
    const A = w && w.A, st = A && A.state; if (!st) return [];
    if (Array.isArray(st.plots)) { st.plots = normPlots(st.plots); if (!(A.plotsFrom > 0)) A.plotsFrom = 1; return st.plots; }
    const placed = Array.isArray(A.placed) ? A.placed : [], ids = (Array.isArray(A.plots) ? A.plots : []).map(p => plotNum(p && p.id)).concat(placed.map(p => plotNum(p && p.plot)));
    const n0 = Math.max(0, A.plotSeq | 0, ...ids), kinds = []; let n = n0;
    for (const p of placed) if (p && PLOT_KINDS.includes(p.kind) && !kinds.includes(p.kind)) kinds.push(p.kind);
    const mk = (kind, more) => { const d = blankPlot('p' + (++n), kind, Object.assign({ old: kind }, more)); d.base = plotSig(d); return d; };
    const L = kinds.filter(k => k !== 'stack' && k !== 'scatter').map(k => mk(k));
    if (!L.length) L.push(mk(bestKind(st, C || compute(w.set.T, st)), { auto: true, old: '', made: A.log.length ? '' : utcMin() }));
    for (const k of ['stack', 'scatter']) if (kinds.includes(k)) L.push(mk(k));
    A.plotsFrom = n0 + 1; A.plotSeq = n; st.plots = L;
    for (const u of (w.undo || []).concat(w.redo || [])) for (const x of [u && u.before, u && u.after]) if (x && typeof x === 'object' && !Array.isArray(x.plots)) x.plots = clone(L);   // (an undo never takes the list away)
    return L;
  }
  function newPlotId(w) {
    const A = w.A, nums = [A.plotSeq | 0, (A.plotsFrom | 0) - 1].concat((A.plots || []).map(p => plotNum(p && p.id)), (A.placed || []).map(p => Math.max(plotNum(p && p.plot), plotNum(p && p.def))), plotsOf(w).map(d => plotNum(d.id)));
    for (const u of (w.undo || []).concat(w.redo || [])) for (const x of [u && u.before, u && u.after]) for (const d of (x && Array.isArray(x.plots)) ? x.plots : []) nums.push(plotNum(d && d.id));
    A.plotSeq = Math.max(0, ...nums) + 1;
    return 'p' + A.plotSeq;
  }
  function kindOk(k, st, C) { return k === 'line' ? !!timeOf(st) : k === 'km' ? !!(C.S && C.S.kind === 'survival') : k === 'stack' ? !!xtOf(C.T, st) : k === 'scatter' ? !!xyOf(C.T, st) : k === 'trace' ? !!traceOf(C.T, st) : k === 'calib' ? !!calOf(C.T, st) : k === 'dose' ? !!doseOf(C.T, st) : k === 'stick' ? !!specOf(C.T, st) : k === 'heat' ? !!matOf(C.T, st) : PLOT_KINDS.includes(k); }
  const bestKind = (st, C) => (plotSuggest(st, C).best[0] || { k: 'dot' }).k;
  const kindNow = (d, st, C) => d.auto || !kindOk(d.kind, st, C) ? bestKind(st, C) : d.kind;
  function plotLabel(d, st, C, L) {   // its name, or its kind's ("Dots", then "Dots 2" for a second one)
    if (d.name) return d.name;
    const k = kindNow(d, st, C), same = (L || []).filter(x => !x.name && kindNow(x, st, C) === k), i = same.indexOf(d);
    return KIND_NAME[k] + (i > 0 ? ' ' + (i + 1) : '');
  }
  function defOfPlaced(w, p, o) {   // the plot a placement shows, or null (deleted, or an earlier placement whose kind has no plot)
    const L = plotsOf(w);
    if (p && p.def) return L.find(d => d.id === p.def) || null;
    const k = (p && p.kind) || (o && o.kind) || '';
    return L.find(d => d.old && d.old === k) || null;
  }
  // the placement's props from its plot: a scatter with columns of its own reads them instead of the Two measurements panel's; labels typed for the plot
  function defProps(st, C, d, kind, withTest, mode, keep, had, lines) {
    let s2 = st;
    if (kind === 'scatter' && (d.x || d.y)) { const cur = xyOf(C.T, st) || {}; s2 = Object.assign({}, st, { xy: { x: d.x || cur.x || '', y: d.y || cur.y || '', points: cur.points || '', only: cur.only || '' } }); }
    const out = plotProps(s2, C, kind, withTest, d.id, mode, keep, had, { err: d.err || errDef(kind), lines: lines === undefined ? d.lines : lines });
    if (d.xlabel) out.xlabel = d.xlabel;
    if (d.ylabel) out.ylabel = d.ylabel;
    return { props: out, st: s2 };
  }
  function freezePlot(d, st, C) { if (!d.auto) return; const k = kindNow(d, st, C); delete d.auto; if (d.kind !== k) { d.err = errDef(k); d.kind = k; } }
  function fixPlot(w, id, fn) {   // a change no undo takes back (a plot fixed as it is placed): in the state and in every state the undo steps keep
    const all = [w.A.state].concat(...(w.undo || []).concat(w.redo || []).map(u => [u && u.before, u && u.after]));
    for (const x of all) for (const d of (x && Array.isArray(x.plots)) ? x.plots : []) if (d && d.id === id) fn(d);
  }
  function plotAct(label, fn, logged) { ensurePlots(W); act('plot', label, st => fn(st.plots, st), { logged: !!logged }); }   // (logged: a step the log names, so its undo is named there too)
  const plotWhat = (k, st, C) => plotName({ kind: k }, k === 'scatter' ? Object.assign({}, st, { xy: xyOf(C.T, st) }) : k === 'stack' ? Object.assign({}, st, { xt: xtOf(C.T, st) }) : st);   // (what it is, in words: "scatter plot of y against x")
  const plotIn = (w, d, st, C) => { const k = kindNow(d, st, C); return k === 'scatter' && (d.x || d.y) ? plotName({ kind: k }, defProps(st, C, d, k, false, 'units', false, false).st) : plotWhat(k, st, C); };
  async function plotSet(d, key, v, label) {   // one choice of the plot shown (its kind, error bars, points, lines, test, labels, legend text)
    const st = W.A.state, C = compute(W.set.T, st);
    plotAct(label, (L, s) => { const x = L.find(y => y.id === d.id); if (!x) return; freezePlot(x, s, C); if (key === 'kind') { if (x.err === errDef(x.kind)) x.err = errDef(v); x.kind = v; } else x[key] = v; });
    await saveA(); draw(); await syncPlots(label);
  }
  async function logPlot(kind, body, extra) { await addEntry(W.A, kind, body, extra); }
  async function plotAdd(kind, quiet) {   // New plot: the first kind that fits and is not in the list yet (else the one suggested first); quiet: made for a Put in (the plot shown stays)
    const st = W.A.state, C = compute(W.set.T, st), L = ensurePlots(W, C), have = new Set(L.map(d => kindNow(d, st, C)));
    const k = kind || fitKinds(st, C).find(x => !have.has(x)) || bestKind(st, C), d = blankPlot(newPlotId(W), k, { made: utcMin() }); d.base = plotSig(d);
    plotAct('new plot (' + KIND_NAME[k] + ')', P => { P.push(d); }, true);
    if (!quiet) W.plotSel = d.id;
    const L2 = plotsOf(W), nm = plotLabel(L2.find(x => x.id === d.id) || d, st, C, L2);
    await logPlot('plot-new', 'plot “' + nm + '” added (' + plotName({ kind: k }, st) + '); ' + L2.length + (L2.length === 1 ? ' plot' : ' plots') + ' of this data set in all', { plot: d.id, name: nm, plotKind: k });
    if (!quiet) { await saveA(); draw(); say('Added the plot “' + nm + '”'); }
    return L2.find(x => x.id === d.id) || d;
  }
  // the kinds that fit (item 43's suggestions, then the counts and the two measurements when the reading finds them)
  function fitKinds(st, C) { const k = plotSuggest(st, C).best.map(x => x.k); if (xtOf(C.T, st)) k.push('stack'); if (xyOf(C.T, st)) k.push('scatter'); if (traceOf(C.T, st) && !k.includes('trace')) k.push('trace'); if (calOf(C.T, st)) k.push('calib'); if (doseOf(C.T, st)) k.push('dose'); if (specOf(C.T, st) && !k.includes('stick')) k.push('stick'); if (matOf(C.T, st) && !k.includes('heat')) k.push('heat'); return k; }
  async function plotsFit() {
    const st = W.A.state, C = compute(W.set.T, st), L = ensurePlots(W, C), have = new Set(L.map(d => kindNow(d, st, C))), add = fitKinds(st, C).filter(k => !have.has(k));
    if (!add.length) { say('Every plot that fits is in the list already'); return; }
    const made = add.map(k => { const d = blankPlot(newPlotId(W), k, { made: utcMin() }); d.base = plotSig(d); return d; });
    plotAct('plots that fit added (' + add.map(k => KIND_NAME[k]).join(', ') + ')', (P, s) => { for (const x of P) freezePlot(x, s, C); P.push(...made); }, true);
    const L2 = plotsOf(W);
    for (const d of made) { const nm = plotLabel(L2.find(x => x.id === d.id) || d, st, C, L2); await logPlot('plot-new', 'plot “' + nm + '” added (' + plotName({ kind: d.kind }, st) + ') by Add the plots that fit; ' + L2.length + ' plots of this data set in all', { plot: d.id, name: nm, plotKind: d.kind }); }
    W.plotSel = made[0].id;
    await saveA(); draw(); say('Added ' + made.length + (made.length === 1 ? ' plot: ' : ' plots: ') + made.map(d => plotLabel(L2.find(x => x.id === d.id) || d, st, C, L2)).join(', '));
  }
  async function plotRename(d) {
    const st = W.A.state, C = compute(W.set.T, st), L = plotsOf(W), was = plotLabel(d, st, C, L);
    let v = null; try { v = await ED().ui.askText('Rename the plot “' + was + '”', d.name || was); } catch (e) { v = null; }
    if (v == null) return;
    v = String(v).replace(/\s+/g, ' ').trim().slice(0, 80);
    if (v === was || (!v && !d.name)) return;
    plotAct('plot “' + was + '” renamed', P => { const x = P.find(y => y.id === d.id); if (x) x.name = v; }, true);
    const L2 = plotsOf(W), now = plotLabel(L2.find(y => y.id === d.id) || d, st, C, L2);
    await logPlot('plot-rename', 'plot “' + was + '” renamed “' + now + '”', { plot: d.id, from: was, name: now });
    await saveA(); draw(); say('Renamed to “' + now + '”');
  }
  async function plotDup(d) {
    const st = W.A.state, C = compute(W.set.T, st), L = plotsOf(W), was = plotLabel(d, st, C, L);
    const c = Object.assign(clone(d), { id: newPlotId(W), name: d.name ? (d.name + ' copy').slice(0, 80) : '', made: utcMin(), old: '' }); delete c.auto; c.kind = kindNow(d, st, C); c.base = plotSig(c);
    plotAct('plot “' + was + '” duplicated', (P, s) => { const x = P.find(y => y.id === d.id); if (x) freezePlot(x, s, C); const i = P.findIndex(y => y.id === d.id); P.splice(i < 0 ? P.length : i + 1, 0, c); }, true);
    W.plotSel = c.id;
    const L2 = plotsOf(W), nm = plotLabel(L2.find(y => y.id === c.id) || c, st, C, L2);
    await logPlot('plot-new', 'plot “' + nm + '” added as a copy of “' + was + '” (' + plotName({ kind: c.kind }, st) + ')', { plot: c.id, name: nm, plotKind: c.kind, from: d.id });
    await saveA(); draw(); say('Duplicated as “' + nm + '”');
  }
  // where a plot is placed: its placements in this analysis that the user's record of placements lists, by the figure name the record has now
  async function placedWhere(w, d) {
    const mine = (w.A.placed || []).filter(p => !p.gone && defOfPlaced(w, p, null) === d);
    let rec = null; try { rec = typeof api.links.where === 'function' ? await api.links.where('data/' + w.name) : null; } catch (e) { rec = null; }
    const out = [];
    for (const p of mine) { const r = rec ? rec.find(x => x.el === p.element) : null; if (rec && !r) continue; const f = figName(r ? r.file : p.figure); if (f && !out.includes(f)) out.push(f); }
    return out;
  }
  async function plotDelete(d) {
    const st = W.A.state, C = compute(W.set.T, st), L = plotsOf(W), nm = plotLabel(d, st, C, L), where = await placedWhere(W, d);
    if (where.length && !(await ED().ui.askYes('Delete the plot “' + nm + '”?', '“' + nm + '” is placed in ' + where.map(f => '“' + f + '”').join(', ') + '. There it keeps what it shows now and no longer follows the data set. Undo brings the plot back.', 'Delete', true))) return;
    plotAct('plot “' + nm + '” deleted', P => { const i = P.findIndex(y => y.id === d.id); if (i >= 0) P.splice(i, 1); }, true);
    if (W.plotSel === d.id) W.plotSel = '';
    await logPlot('plot-delete', 'plot “' + nm + '” deleted' + (where.length ? '; it was placed in ' + where.join(', ') + ', where it keeps what it showed and no longer follows' : '; it was not placed anywhere'), { plot: d.id, name: nm, placedIn: where });
    await saveA(); draw(); say('Deleted the plot “' + nm + '”' + (where.length ? ': where it is placed it stays as it is' : ''));
    await syncPlots('plot “' + nm + '” deleted');
  }

  /* ---------- (item 60) My things in a poster: this tab's plots, for a poster's pane in the editor (through the loader's api.use) ----------
     things() -> one entry per plot of each data set whose analysis is kept here and has groups, grouped by data set ({group, groupN}: the data set's
     name and how many plots it has), each with its name, what it is and a small picture. The first plot listed of a data set has the data set's name
     as its id (the form of before), the others "<data set>#<plot id>". place(id, {at}) puts that plot into the open figure exactly as the Plot panel's
     Put in … does (putInFigure: the same element, link token, record and log entries), its middle at `at` (figure units) or at the first free place.
     Listing writes nothing. */
  const thingId = (name, d, i) => i === 0 ? name : name + '#' + d.id;
  function thingsFor(a) { const q = followQ.then(() => thingsNow(a)); followQ = q.catch(() => null); return q; }
  async function thingsNow(a) {
    const own = !api; if (own) api = a;
    try {
      const L = (await ED().data.dsList()) || [], files = await api.store.list('data/'), out = [];
      for (const d of L) {
        const fa = files.find(f => f.path === anPath(d.name) || f.path === altPath(d.name)); if (!fa) continue;
        const w = W && !W.light && W.name === d.name ? W : await lightLoad(d.name); if (!w) continue;
        const keep = W; W = w;   // (plotProps reads the open workspace: this one, for the few lines below; nothing here awaits)
        try {
          const st = w.A.state, C = compute(w.set.T, st), P = ensurePlots(w, C), drawn = p => C.order.length || REL_KINDS.includes(kindNow(p, st, C));   // (a counts table has no groups of values: its counts plot is listed all the same)
          if (!P.some(drawn)) continue;
          const unit = st.shape !== 'wide' && st.subject, E = a.editor;
          P.filter(drawn).forEach((p, i) => {
            const kind = kindNow(p, st, C), rowsPick = !!unit && p.points === 'rows';
            let svg = '';
            if (out.length < 40 && typeof DEF !== 'undefined' && DEF.dplot) try {
              const o = Object.assign({ id: 'dw-thing', type: 'dplot', x: 166, y: 118, s: 1, r: 0 }, clone(DEF.dplot), defProps(st, C, p, kind, false, rowsPick ? 'rows' : 'units', rowsPick, false).props, { w: 240, h: 160 });
              svg = ED().figures.sceneSvg({ version: 4, w: 332, h: 236, bg: '#ffffff', objects: [o] }, 332, 236);
            } catch (e) { svg = ''; }
            out.push({ id: thingId(d.name, p, i), name: plotLabel(p, st, C, P), sub: plotIn(w, p, st, C), group: d.name, groupN: P.length, plot: p.id, at: fa.at || d.modified || '', preview: svg ? box => (E.figures.hmThumbPaint || hmThumbPaint)(box, { svg }) : null });
          });
        } catch (e) { continue; } finally { W = keep; }
      }
      return out;
    } finally { if (own && !mountedNow && api === a) api = null; }
  }
  function placeFor(a, name, opt) { const q = followQ.then(() => placeNow(a, name, opt || {})); followQ = q.catch(() => null); return q; }
  async function placeNow(a, id, opt) {
    const own = !api; if (own) api = a;
    const keep = W, cut = String(id || '').lastIndexOf('#'), name = cut > 0 ? String(id).slice(0, cut) : String(id || ''), pid = cut > 0 ? String(id).slice(cut + 1) : '';
    try {
      const w = W && !W.light && W.name === name ? W : await lightLoad(name);
      if (!w) throw new Error('the data set “' + name + '” has no analysis here (open it in the Data workspace)');
      W = w;
      const st = w.A.state, C = compute(w.set.T, st), P = ensurePlots(w, C), d = pid ? P.find(x => x.id === pid) : P.find(x => C.order.length || REL_KINDS.includes(kindNow(x, st, C))) || P[0];   // (the data set's name alone: its first plot listed)
      if (!d) throw new Error('that plot of “' + name + '” is not there any more');
      if (!C.order.length && !REL_KINDS.includes(kindNow(d, st, C))) throw new Error('the data set “' + name + '” has no groups to plot yet');
      const at = opt.at && Number.isFinite(+opt.at.x) && Number.isFinite(+opt.at.y) ? { x: +opt.at.x, y: +opt.at.y } : null;
      const k = kindNow(d, st, C), pl = REL_KINDS.includes(k) ? await putRel(k, d, at) : await putInFigure(st, C, at, d); await saving;
      if (!pl) throw new Error('the plot was not added');
      return { id: pl };
    } finally {
      if (W !== keep) { W = keep; if (mountedNow && W && view && view.kind === 'set') draw(); }   // (the workspace open on another data set shows it again)
      if (own && !mountedNow && api === a) api = null;
    }
  }
  // (item 43, design 5) the kinds that fit the structure, best first, each with one line of why; the others with why they are not suggested
  function plotSuggest(st, C) {
    const S = C.S || { kind: 'onerow' }, u = unitOne(st.subject), us = unitsWord(st.subject), hasT = !!timeOf(st) && st.shape !== 'wide', nt = S.times ? S.times.length : 0;
    const K = { dot: 'dots', box: 'box', bar: 'bar with points', line: 'time course', paired: 'paired', km: 'survival curves', trace: 'trace', stick: 'stick spectrum', heat: 'heat map', stack: 'stacked shares' };
    const vcol = C.T.cols.find(c => c.name === st.value), numV = !!vcol && (vcol.kind === 'number' || vcol.kind === 'bin') && st.value !== st.group;   // (item 87, round 1) no column of numbers to plot: a table of outcomes
    let best, other;
    const trc = st.shape !== 'wide' && traceOf(C.T, st), spc = specOf(C.T, st), mtx = matOf(C.T, st);
    const trV = (() => { const tr = st.shape !== 'wide' && trialsOf(C.T); return !!tr && [tr.succ, tr.trials].includes(st.value); })();   // (successes out of trials: raw counts drawn as dots or lines mislead when the totals differ; a rate column stays a time course)
    if ((!numV || trV) && st.shape !== 'wide' && !spc && !mtx && !trc && xtOf(C.T, st)) {   // (item 87, round 1) one row per subject with a text outcome, or successes out of trials: the shares of each outcome per group
      best = [['stack', 'the share of each outcome in each group, as stacked bars']];
      other = [['dot', 'there is no column of numbers: the outcome is a category'], ['box', 'there is no column of numbers'], ['bar', 'there is no column of numbers'], ['line', 'no time course here']];
    } else if (spc) {   // (item 78, slice 3)
      best = [['stick', spc.mirror ? 'a mirror plot: ' + spc.top + ' above, ' + spc.bot + ' below the same m/z axis' : 'each peak a stick at its m/z, the ' + spc.labN + ' most intense labeled']];
      other = [['dot', 'the intensities as groups say nothing here'], ['line', 'a time course needs units measured over time']];
    } else if (mtx) {
      best = [['heat', 'each cell of the matrix colored by its value, with a color bar']];
      other = [['dot', 'the cells as groups say nothing here'], ['line', 'a time course needs units measured over time']];
    } else if (trc) {   // (item 78) a signal over an axis
      best = [['trace', 'each sample a line over ' + trc.x + (trc.samples.length > 1 ? ', overlaid or stacked' : '')]];
      other = [['dot', 'the signal values as groups say nothing here'], ['line', 'a time course needs units measured over time']];
    } else if (S.kind === 'survival') {   // (item 43, phase 2)
      best = [['km', 'the share still alive over ' + st.value + ' (Kaplan–Meier), censored animals marked: they count until their last time']];
      other = [['dot', 'censored animals would be read as deaths'], ['box', 'censored animals would be read as deaths'], ['bar', 'censored animals would be read as deaths'], ['line', 'no time course here: one time per animal'], ['paired', 'no unit in two conditions']];
    } else if (st.shape === 'wide' || !S.unit || S.kind === 'onerow') {
      best = [['dot', 'every value is one unit: each dot is one'], ['box', 'the spread of each group, with every point'], ['bar', 'the mean of each group, with every point']];
      if (S.kind === 'timerows' && hasT) best.unshift(['line', 'the means over ' + timeOf(st) + ' (no unit repeats, so each row stands alone)']);
      other = (S.kind === 'timerows' ? [] : [['line', hasT ? 'needs a unit measured over time' : 'no time column']]).concat([['paired', 'no unit in two conditions']]);
    } else if (S.kind === 'repeated') {
      best = [['line', us + ' over ' + timeOf(st) + ': each ' + u + '’s line behind the group means, the change is the point'], ['dot', sumOf(st) ? 'each ' + u + '’s ' + sumWord(sumOf(st)) + ' as one dot (the summary you test)' : 'each ' + u + '’s mean as a large dot, its rows small behind (choose a summary under Tests to plot that instead)']];
      other = [['box', sumOf(st) ? 'a box of the ' + u + ' summaries hides the ' + u + 's’ own values less well than dots' : 'pools ' + (nt || 'all') + ' times into one box'], ['bar', sumOf(st) ? 'a bar of the summaries: dots show each ' + u : 'pools ' + (nt || 'all') + ' times into one bar'], ['paired', 'each ' + u + ' is in one group only']];
    } else if (S.kind === 'crossed') {
      best = [['paired', 'the same ' + us + ' in each condition: a line per ' + u + ' shows who went up and who went down'], ['dot', 'each ' + u + '’s value per condition']];
      other = [['box', 'hides which values belong together'], ['bar', 'hides which values belong together'], ['line', hasT ? 'not built yet for units in several conditions' : 'no time column']];
    } else {
      best = [['dot', 'each ' + u + '’s mean large, its rows small (a SuperPlot)']];
      other = [['box', 'drawn over all rows: the rows are not the units'], ['bar', 'the bar is the mean of the rows, not of the ' + us], ['line', hasT ? 'needs repeated measures over time' : 'no time column'], ['paired', 'each ' + u + ' is in one group only']];
    }
    return { best: best.map(([k, why]) => ({ k, name: K[k], why })), other: other.map(([k, why]) => ({ k, name: K[k], why })) };
  }
  function plotPanel(st, C) {
    const fileName = curFile() ? '“' + figName(curFile()) + '”' : 'the open figure', A = W.A, SG = plotSuggest(st, C), L = ensurePlots(W, C);
    const d = L.find(x => x.id === W.plotSel) || L[0] || null; W.plotSel = d ? d.id : '';
    const kids = [plotsBar(st, C, L, d)];
    if (!d) { kids.push(el('p', { class: 'muted', 'data-plots-none': '1', text: 'This data set has no plot. New plot makes one; Add the plots that fit makes one of each kind that fits.' })); placedList(st, C, kids); return panel('Plot', kids, '', 'plot'); }
    const kind = kindNow(d, st, C), rel = REL_KINDS.includes(kind), unit = st.shape !== 'wide' && st.subject, rowsPick = !!unit && d.points === 'rows', popt = { err: d.err || errDef(kind), lines: d.lines || 'units' };
    const prev = el('div', { class: 'dw-prev', role: 'img', 'aria-label': 'Preview of the plot' });
    const withTest = resultShownNow(st) && d.test !== false;
    let shown = null, shownSt = st;
    try {
      if ((C.order.length || rel) && typeof DEF !== 'undefined' && DEF.dplot) {
        const DP = defProps(st, C, d, kind, withTest, rowsPick ? 'rows' : 'units', rowsPick, false); shownSt = DP.st;
        const o = Object.assign({ id: 'dw-preview', type: 'dplot', x: 166, y: 118, s: 1, r: 0 }, clone(DEF.dplot), DP.props, { w: 240, h: 160 });   // (x, y: the plot's center, as in a figure)
        // (2026-11-30) the page around the plot is as large as its labels, n row and key need (the editor's own layout), so nothing is cut off
        let pw = 332, ph = 236; try { const L2 = dpLayout(o), pad = 12; pw = Math.ceil(L2.ins.l + o.w + L2.ins.r + 2 * pad); ph = Math.ceil(L2.ins.t + o.h + L2.ins.b + 2 * pad); o.x = pad + L2.ins.l + o.w / 2; o.y = pad + L2.ins.t + o.h / 2; } catch (e) { /* the fixed page */ }
        const svg = ED().figures.sceneSvg({ version: 4, w: pw, h: ph, bg: '#ffffff', objects: [o] }, pw, ph);
        (ED().figures.hmThumbPaint || hmThumbPaint)(prev, { svg });
        shown = o;
      } else prev.appendChild(el('p', { class: 'muted', text: 'The preview shows once there are groups with values.' }));
    } catch (e) { prev.textContent = ''; prev.appendChild(el('p', { class: 'muted', text: 'No preview: ' + e.message })); }
    const gen = shown ? (rel ? relCaption(kind, shownSt, C, shown) : plotCaption(st, C, shown)) : '', cap = d.legend || gen;
    const nm = plotLabel(d, st, C, L), set = (k, v, what) => plotSet(d, k, v, what + ' of “' + nm + '”: ' + v);
    const pickK = k => { if (k !== kind || d.auto) set('kind', k, 'kind'); };
    const KO = [['dot', 'dots'], ['box', 'box'], ['bar', 'bar with points'], ['line', 'time course'], ['paired', 'paired'], ['km', 'survival curves'], ['stack', 'counts (stacked bars)'], ['scatter', 'two measurements (scatter)'], ['trace', 'trace (a signal over an axis)'], ['calib', 'calibration line (LOD, LOQ)'], ['dose', 'dose–response curve (EC50)'], ['stick', 'stick spectrum (mirror plot)'], ['heat', 'heat map of the matrix']].filter(x => kindOk(x[0], st, C));
    const nums = C.T.cols.filter(c => c.kind === 'number').map(c => [c.name, (c.computed ? 'ƒ ' : '') + c.name]);
    const field = (label, k, ph, area) => { const f = el(area ? 'textarea' : 'input', Object.assign({ 'aria-label': label, placeholder: ph || '', 'data-lab': k }, area ? { rows: '3' } : { type: 'text' })); f.value = d[k] || ''; f.addEventListener('change', () => { const v = String(f.value).slice(0, area ? 4000 : 200); if (v !== (d[k] || '')) plotSet(d, k, v, label + ' of “' + nm + '”'); }); return el('label', null, [label, f]); };
    kids.push(
      el('ul', { class: 'dw-sug', 'aria-label': 'Suggested kinds, best first', 'data-sug': 'best' }, SG.best.map((x, i) => el('li', { 'data-kind': x.k }, [btn((i ? '' : 'Suggested: ') + x.name, () => pickK(x.k), { 'aria-pressed': String(kind === x.k), 'data-do': 'kind-' + x.k }), el('span', { class: 'muted', text: x.why })]))),
      el('details', { class: 'dw-other', 'data-other': 'kinds', open: SG.other.some(x => x.k === kind) ? '' : null }, [el('summary', { text: 'Other kinds' }),
        el('ul', { class: 'dw-sug' }, SG.other.map(x => el('li', { 'data-kind': x.k }, [btn(x.name, () => pickK(x.k), { 'aria-pressed': String(kind === x.k), 'data-do': 'kind-' + x.k, disabled: x.k === 'line' && !timeOf(st) }), el('span', { class: 'muted', text: x.why })])))]),
      el('div', { class: 'dw-row' }, [el('label', null, ['Kind', sel(KO, kind, v => pickK(v), 'Plot kind')]),
        unit && kind !== 'km' && !rel ? el('label', { title: 'Each unit (n counts them) or every row (n counts rows, which are not independent)' }, ['Points', sel([['units', 'each ' + unitOne(st.subject)], ['rows', 'every row (not independent)']], rowsPick ? 'rows' : 'units', v => set('points', v, 'points'), 'Points')]) : null,
        kind === 'dot' || kind === 'bar' || kind === 'line' ? el('label', { title: 'What the error bars (the band of a time course) show: SD = the spread of the values; SEM and 95% CI = how precisely the mean is known' }, [kind === 'line' ? 'Band' : 'Error bars', sel([['sd', 'SD'], ['sem', 'SEM'], ['ci95', '95% CI'], ['none', 'none']], popt.err, v => set('err', v, kind === 'line' ? 'band' : 'error bars'), kind === 'line' ? 'Band' : 'Error bars')]) : null,
        kind === 'line' && unit && !rowsPick ? el('label', { title: 'A faint line per unit behind the group means (a spaghetti plot), or the means only' }, ['Lines', sel([['units', 'each ' + unitOne(st.subject) + ' (faint)'], ['means', 'means only']], popt.lines, v => set('lines', v, 'lines'), 'Lines')]) : null,
        kind === 'scatter' ? el('label', null, ['x', sel([['', 'as in Two measurements']].concat(nums), d.x || '', v => set('x', v, 'x column'), 'Scatter x column')]) : null,
        kind === 'scatter' ? el('label', null, ['y', sel([['', 'as in Two measurements']].concat(nums), d.y || '', v => set('y', v, 'y column'), 'Scatter y column')]) : null,
        st.test && st.test.test && !isLm(st.test.test) && kind !== 'line' && !rel ? el('label', { title: 'This plot may show the result of the test chosen above (its brackets, or the log-rank p), once it is shown' }, ['Test result', sel([['on', 'shown on it'], ['off', 'not on it']], d.test === false ? 'off' : 'on', v => plotSet(d, 'test', v === 'on', 'test result on “' + nm + '”: ' + (v === 'on' ? 'shown' : 'not shown')), 'Test result on this plot')]) : null,
        btn('Put in ' + fileName, () => rel ? putRel(kind, d) : putInFigure(st, C, null, d), { class: 'primary', 'data-do': 'plot', disabled: !C.order.length && !rel })]),
      prev,
      cap ? el('div', { class: 'dw-row dw-cap' }, [el('p', { 'data-caption': '1', text: cap }), btn('Copy', () => copyText(cap, 'Copied the legend text'), { 'data-do': 'copy-caption', 'aria-label': 'Copy the legend text' })]) : null,
      !rel && missNote(st, C, 'plot') ? el('p', { class: 'muted', 'data-missing': 'plot', text: missNote(st, C, 'plot') }) : null,   // (item 70)
      el('details', { class: 'dw-other', 'data-other': 'labels', open: d.xlabel || d.ylabel || d.legend ? '' : null }, [el('summary', { text: 'Axis labels and legend text' }),
        el('div', { class: 'dw-lab' }, [field('x axis label', 'xlabel', shown ? shown.xlabel || '' : ''), field('y axis label', 'ylabel', shown ? shown.ylabel || '' : ''), field('Legend text', 'legend', gen, true),
          el('p', { class: 'muted', text: 'Empty: written from the data set. A legend text you type stays as you typed it, also when the data change: check it before you use it.' })])]),
      el('p', { class: 'muted', text: (rowsPick ? 'Every row is drawn and counted: the n row says “rows (not independent)”. ' : unit && !rel ? 'n under the plot counts ' + unitsWord(st.subject) + '. ' : '') + (withTest && kind !== 'line' && !rel ? (kind === 'km' ? 'With the log-rank p of the result shown above. ' : 'With the brackets of the result shown above. ') : st.test && st.test.test && kind !== 'line' && !rel && d.test !== false ? 'Brackets appear once the result is shown (Show results). ' : '') + (C.excluded.size ? (kind === 'dot' || kind === 'box' || kind === 'bar' ? 'The ' + C.excluded.size + ' excluded ' + (C.excluded.size === 1 ? 'value is' : 'values are') + ' drawn hollow; the statistics use the ' + C.kept.length + ' rows kept. ' : 'Drawn from the ' + C.kept.length + ' rows kept (' + C.excluded.size + ' excluded leave this kind of plot). ') : '') + 'A plot placed from here is the same plot: when the analysis changes (a rule, a hand exclusion, a computed column, a new version) or this plot’s own choices change, it follows in every figure, also one opened later, with a short note and Undo. Its panel in the figure says “Follows the Data workspace” and opens this data set.' }));
    placedList(st, C, kids);
    return panel('Plot', kids, '', 'plot');
  }
  // the plots of this data set: one button each (the one shown is pressed), New plot, Add the plots that fit, and Rename, Duplicate, Delete for the one shown
  function plotsBar(st, C, L, d) {
    const have = new Set(L.map(x => kindNow(x, st, C))), miss = fitKinds(st, C).filter(k => !have.has(k));
    return el('div', { class: 'dw-plots', 'data-plots': String(L.length) }, [
      el('div', { class: 'dw-ptabs', role: 'group', 'aria-label': 'Plots of this data set' }, L.map(x => btn(plotLabel(x, st, C, L), () => { W.plotSel = x.id; draw(); }, { 'aria-pressed': String(!!d && x.id === d.id), 'data-plot': x.id, title: plotIn(W, x, st, C) }))),
      el('div', { class: 'dw-row' }, [
        btn('New plot', () => plotAdd(), { 'data-do': 'plot-new', title: 'Another plot of this data set, with its own kind and choices' }),
        btn('Add the plots that fit', () => plotsFit(), { 'data-do': 'plots-fit', disabled: !miss.length, title: miss.length ? 'Adds ' + miss.map(k => KIND_NAME[k]).join(', ') + ' (each kind the reading suggests that is not in the list yet)' : 'Every kind that fits is in the list already' }),
        d ? btn('Rename…', () => plotRename(d), { 'data-do': 'plot-rename' }) : null,
        d ? btn('Duplicate', () => plotDup(d), { 'data-do': 'plot-dup' }) : null,
        d ? btn('Delete', () => plotDelete(d), { 'data-do': 'plot-delete' }) : null])]);
  }
  // where this data set's plots are placed, grouped by plot (the last placements: at most 12)
  function placedList(st, C, kids) {
    const A = W.A, L = plotsOf(W), placed = (A.placed || []).slice(-12); if (!placed.length) return;
    const groups = new Map();
    for (const p of placed) { const d = defOfPlaced(W, p, null), k = d ? d.id : ''; if (!groups.has(k)) groups.set(k, { d, list: [] }); groups.get(k).list.push(p); }
    for (const [k, g] of groups) {
      kids.push(el('p', { class: 'dw-placed-h', 'data-placed-plot': k, text: g.d ? '“' + plotLabel(g.d, st, C, L) + '” is placed in:' : 'Placed plots whose plot is no longer in this list:' }));
      kids.push(el('ul', { class: 'dw-placed', 'aria-label': g.d ? 'Where the plot “' + plotLabel(g.d, st, C, L) + '” is placed' : 'Placed plots whose plot was deleted' }, g.list.map(p => {
        const here = p.figure === curFile();
        const state = !g.d ? 'its plot was deleted here: it keeps what it last showed' : p.held ? 'held as of ' + localAt(p.held.at) : !here ? 'follows when ' + figName(p.figure) + ' is opened' : p.gone ? 'no longer in this figure' : 'follows the data set' + (p.at ? ' · updated ' + localAt(p.at) + (p.why ? ' (' + p.why + ')' : '') : '');
        const fl = g.d ? placedFlag(p, st, C) : '';
        return el('li', { 'data-el': p.element, 'data-flag': fl ? 'rows' : '', 'data-lost': g.d ? null : '1' }, [el('span', { text: plotName(p, A.state) + ' in “' + figName(p.figure) + '”: ' + state + (fl ? '. ' + fl : p.keep && st.subject ? '. Its n row says “' + ROWS_NI + '”' : '') }),
          p.held && g.d ? btn('Follow the data set again', () => followAgain(p), { 'data-do': 'follow' }) : null,
          fl && !p.held ? btn('Show the ' + unitsWord(st.subject) + ' instead', () => placedChoice(p, 'units'), { 'data-do': 'placed-units' }) : null,
          fl && !p.held ? btn('Keep, and say so', () => placedChoice(p, 'keep'), { 'data-do': 'placed-keep' }) : null,
          here && !p.gone ? btn('Show it', () => { try { ED().fig.home(false); ED().fig.select([p.element]); } catch (e) { /* none */ } }, { 'data-do': 'show-plot' }) : null]);
      })));
    }
  }
  async function copyText(text, done) {
    try { await navigator.clipboard.writeText(text); say(done); }
    catch (e) { const ta = el('textarea', { 'aria-hidden': 'true', style: 'position:fixed;left:-9999px;top:0' }); ta.value = text; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } ta.remove(); say(ok ? done : 'Could not copy: select the text and copy it by hand'); }
  }
  // the plot's legend text: what each mark is, what the error bars or band mean, n and its unit (written from the plot definition that is drawn)
  function plotCaption(st, C, o) {
    const ERR = { sd: '± SD (standard deviation of the values)', sem: '± SEM (standard error of the mean)', ci95: '95% confidence interval of the mean (t distribution)' };
    const u = o.colSubject ? unitOne(o.colSubject) : '', us = o.colSubject ? unitsWord(o.colSubject) : '', err = o.err && o.err !== 'none' ? ERR[o.err] : '', parts = [];
    const rg = a => { const L = a.filter(v => isFinite(v)); if (!L.length) return ''; const lo = Math.min(...L), hi = Math.max(...L); return lo === hi ? nf(lo) : nf(lo) + '–' + nf(hi); };
    if (o.kind === 'km') {
      const K = C.km ? C.km.kept : [];
      parts.push('Kaplan–Meier curves: the percent still alive over ' + axisLabel(st.value) + '; shaded: the pointwise 95% confidence interval; ticks: censored animals; the number still at risk under the axis');
      parts.push('n = ' + rg(K.map(k => k.n)) + ' animals per group (' + K.reduce((s, k) => s + k.censored, 0) + ' censored in all)');
      if (C.S && C.S.cluster) parts.push('the animals of each ' + C.S.cluster + ' are pooled');
    } else if (o.kind === 'line') {
      const um = !!st.subject && st.shape !== 'wide' && (o.colSubject || (o.nLabel && o.nLabel !== 'rows' && o.nLabel !== ROWS_NI)), tcol = um && C.T.cols.find(c => c.name === timeOf(st)), seen = new Set();   // (2026-12-01: over the units' means)
      const dup = !!tcol && C.kept.some(r => { const k = r.group + '\u0001' + r.subj + '\u0001' + timeNum(tcol, r.row - 1); if (seen.has(k)) return true; seen.add(k); return false; });
      parts.push('Thick lines: the mean of each group at each ' + axisLabel(o.colX) + (dup ? ', over the ' + unitsWord(st.subject) + ' (each one’s rows there averaged first)' : '')); if (err) parts.push('band: ' + err); else parts.push('no band');
      if (o.colSubject) parts.push('faint lines: each ' + u); parts.push(o.colSubject ? 'n = the number of ' + us + ' at each ' + axisLabel(o.colX) + ', under the axis' : 'n = the number of rows at each ' + axisLabel(o.colX));
    } else {
      const sum = C.S && C.S.kind === 'repeated' && sumOf(st) && !o.colSubject, ns = o.colSubject ? C.describeKept.map(d => d.n) : sum ? C.describeKept.map(d => d.n) : C.rowsKeptN;
      const pts = o.colSubject ? 'large dots: each ' + u + '’s mean; small dots: its rows' : sum ? 'dots: each ' + unitOne(st.subject) + '’s ' + sumWord(sumOf(st)) : 'dots: each value';
      if (o.kind === 'box') parts.push('Boxes: median and quartiles; whiskers: the furthest values within 1.5 × IQR; ' + pts);
      else if (o.kind === 'bar') parts.push('Bars: the mean' + (err ? '; error bars: ' + err : '') + '; ' + pts);
      else if (o.kind === 'paired') parts.push('Lines join the values of each ' + (u || 'unit'));
      else parts.push(pts.charAt(0).toUpperCase() + pts.slice(1) + '; line: the mean' + (err ? '; error bars: ' + err : ''));
      parts.push('n = ' + rg(ns) + ' ' + (o.nLabel && o.nLabel !== 'rows' ? o.nLabel : o.colSubject || sum ? unitsWord(st.subject) : o.nLabel === 'rows' ? 'rows' : 'values') + ' per group');
      if (o.colSubject && (o.kind === 'dot' || o.kind === 'bar') && err) parts.push('the mean and error bars are worked out over the ' + us + '’ means');
    }
    if (o.test && o.kind === 'km') parts.push('p: the ' + testName(o.test));
    else if (o.test) parts.push('brackets: p values of ' + testName(o.test) + (C.order.length > 2 && o.correct !== 'none' && !['anova', 'welchanova'].includes(o.test) ? ', corrected with ' + (CORR.find(x => x[0] === o.correct) || [0, o.correct])[1] : ''));
    if (C.excluded.size) parts.push(o.exTable ? 'open circles: ' + C.excluded.size + (C.excluded.size === 1 ? ' excluded value' : ' excluded values') + ', not in the statistics' : o.kind === 'km' ? C.excluded.size + (C.excluded.size === 1 ? ' excluded animal is' : ' excluded animals are') + ' left out of the curves' : o.kind === 'line' ? C.excluded.size + (C.excluded.size === 1 ? ' excluded row is' : ' excluded rows are') + ' left out of the lines, the means and the band' : C.excluded.size + (C.excluded.size === 1 ? ' excluded value is' : ' excluded values are') + ' not drawn');
    return parts.join('; ') + '.';
  }
  // (item 43, design 3.4) a placed plot that counts rows while the reading says the rows repeat a unit: flagged, never changed until the user chooses
  function placedFlag(p, st, C) {
    if (!st.subject || st.shape === 'wide' || p.mode !== 'rows' || p.keep || !C.S || !C.S.unit) return '';
    const rg = a => { const lo = Math.min(...a), hi = Math.max(...a); return lo === hi ? nf(lo) : nf(lo) + ' to ' + nf(hi); };
    return 'It counts rows as n (' + rg(C.rowsKeptN) + ' per group); this data set has ' + rg(C.describeKept.map(d => d.n)) + ' ' + unitsWord(st.subject) + ' per group';
  }
  function flagPlaced(p, o, st, C) {   // the same row in the figure's check (the editor keeps it for this page only; nothing is written into the figure)
    const fl = placedFlag(p, st, C);
    try { if (typeof dpFlag === 'function') dpFlag(o.id, fl ? 'data plot: ' + fl.charAt(0).toLowerCase() + fl.slice(1) + ' (the Data workspace reads ' + st.subject + ' as the unit). In the Data workspace (Plot panel): Show the ' + unitsWord(st.subject) + ' instead, or Keep, and say so' : null); } catch (e) { /* an editor without the hook */ }
  }
  async function placedChoice(p, how) {
    const A = W.A, st = A.state, file = curFile();
    if (how === 'units') { p.mode = 'units'; p.keep = false; } else p.keep = true;
    await addEntry(A, 'plot', 'the ' + plotName(p, st) + ' in figure ' + figName(p.figure) + (how === 'units' ? ' now shows the ' + unitsWord(st.subject) + ' (n counts them) instead of counting rows' : ' keeps counting rows; its n row says “' + ROWS_NI + '”') + '; your choice', { element: p.element, choice: how === 'units' ? 'units' : 'keep rows' });
    await saveA();
    if (p.figure === file) await syncPlots(how === 'units' ? 'shows the ' + unitsWord(st.subject) + ' instead' : 'kept, and says so');
    else say('Noted: the plot follows when ' + figName(p.figure) + ' is opened');
    draw();
  }
  // where a placed plot lands (usability round 2026-11-27): the first free place on the page (the loader's api.freeSpot, else the same rule here),
  // never stacked on the middle. Added off the page, measured, then moved so that its box's top left is on that place: one undo step (fig.batch)
  function spotHere(w, h, W, H) {
    let B = []; try { B = ED().fig.list().filter(r => r.bbox && r.type !== 'comment' && !r.hidden && r.bbox[0] < W && r.bbox[1] < H && r.bbox[0] + r.bbox[2] > 0 && r.bbox[1] + r.bbox[3] > 0).map(r => r.bbox); } catch (e) { B = []; }
    const m = 24, step = Math.max(8, Math.round(Math.min(W, H) / 40)), free = (x, y) => B.every(b => x + w + 8 <= b[0] || b[0] + b[2] + 8 <= x || y + h + 8 <= b[1] || b[1] + b[3] + 8 <= y);
    for (let y = m; y + h <= H - m; y += step) for (let x = m; x + w <= W - m; x += step) if (free(x, y)) return { x, y };
    const l = B[B.length - 1]; return l ? { x: Math.max(0, Math.min(l[0] + 24, W - w)), y: Math.max(0, Math.min(l[1] + 24, H - h)) } : { x: m, y: m };
  }
  function addFree(f, type, props, label, at) {   // at: (item 60) the point it was dropped at, its middle goes there; else the first free place
    let id = '';
    const run = () => {
      const S0 = f.get() || {}, PW = +S0.w || 1600, PH = +S0.h || 900;
      id = f.add(type, Object.assign({}, props, { x: -4 * PW, y: -4 * PH }));
      try {
        const r = f.list().find(x => x.id === id), b = r && r.bbox, o = ((f.get() || {}).objects || []).find(x => x.id === id);
        if (!b || !o) throw new Error('not measured');
        const sp = at ? { x: at.x - b[2] / 2, y: at.y - b[3] / 2 } : typeof api.freeSpot === 'function' ? api.freeSpot(b[2], b[3]) : spotHere(b[2], b[3], PW, PH);
        f.update(id, { x: Math.round(o.x + sp.x - b[0]), y: Math.round(o.y + sp.y - b[1]) });
      } catch (e) { f.update(id, { x: Math.round(PW / 2), y: Math.round(PH / 2) }); }
    };
    if (typeof f.batch === 'function') f.batch(run, label); else run();
    return id;
  }
  async function putInFigure(st, C, at, d0) {   // at: (item 60, My things in a poster) the point it was dropped at, or none; d0: the plot (2026-12-01; else the one shown)
    const f = ED().fig; if (!f || typeof f.add !== 'function') { say('No figure is open'); return; }
    const A = W.A, P = ensurePlots(W, C), d = (d0 && P.find(x => x.id === d0.id)) || P.find(x => x.id === W.plotSel) || P[0];
    if (!d) { say('This data set has no plot: New plot makes one'); return; }
    if (d.auto) fixPlot(W, d.id, x => freezePlot(x, st, C));   // (placed: its kind is the one shown now, also after an undo)
    const kind = kindNow(d, st, C), mode = st.subject && d.points !== 'rows' ? 'units' : 'rows', keep = !!(st.subject && mode === 'rows');   // (item 43: every row, chosen with a unit set, says so)
    if (REL_KINDS.includes(kind)) return putRel(kind, d, at);   // (review 2026-12-04: the trace too, as from its own panel)
    const tOk = st.test && st.test.test && !isLm(st.test.test) && (kind === 'km' ? st.test.test === 'logrank' && !st.test.rows : st.test.test !== 'logrank' && st.test.test !== 'friedman');   // (2026-11-30: survival curves carry the log-rank test, the other kinds the tests the editor's plot knows)
    const withTest = !!(d.test !== false && kind !== 'line' && tOk && C.order.length >= 2 && C.results && C.results.all && (kind === 'km' || !st.test.rows === (mode === 'units' || !st.subject)));
    A.placed = Array.isArray(A.placed) ? A.placed : [];
    { const PC = plotC(W.set.T, st, A, W.set.values); if (PC.stale) { C = PC.C; C.staleMark = true; } else if ((st.hand || []).length) C = PC.C; }   // (follow-up of review 6) what the figure will follow
    const nm = plotLabel(d, st, C, P), props = Object.assign(defProps(st, C, d, kind, withTest, mode, keep, false).props, { name: 'from the Data workspace: ' + W.name + ', “' + nm + '”' });   // (dataPlot = the plot's id; the placement itself is known by its link token, recorded with the figure's name: the trust rule)
    // its size: the editor's default plot area (160 x 120) is a thumbnail on a slide. A quarter of the page's width, 4 : 3, no taller than 40 % of the
    // page, at least 200 px wide (1600 x 900 -> 400 x 300; a 2400 x 1700 poster -> 600 x 450); the labels come on top of that, outside the plot area
    if (!(+props.w > 0) || !(+props.h > 0)) { const S0 = f.get() || {}, PW = +S0.w > 0 ? +S0.w : 1600, PH = +S0.h > 0 ? +S0.h : 900, w = Math.round(Math.max(200, Math.min(PW * 0.25, PH * 0.4 / 0.75))); props.w = w; props.h = Math.round(w * 0.75); }
    let id; const tok = api.linkToken(); props.link = tok;   // (the trust rule: the token is recorded with this figure's name below)
    try { id = addFree(f, 'dplot', props, 'Data plot', at); } catch (e) { say('Not added: ' + e.message); return; }
    await api.links.record(id, 'data/' + W.name, tok);
    if (withTest) { await logResult(C.staleMark ? Object.assign({}, st, { rule: null, hand: [] }) : st, C, 'in figure ' + curFile()); W.stale = false; }
    else await commitSetup(W);
    const file = curFile();
    A.placed.push(Object.assign({ plot: d.id, def: d.id, sig: plotSig(d), pts: d.points, ln: d.lines, element: id, figure: file, kind: props.kind, test: withTest, at: utcMin(), held: null, mode, keep, nl: props.nLabel }, kind === 'line' && d.lines === 'means' ? { lines: 'means' } : {}));
    if (W && !W.light) draw();   // (the list of placements shows the new plot at once, before the log entry is written and saved; a data set read for another tab's placing draws nothing: no view may be open, and the rest of this step must run)
    await addEntry(A, 'used', 'a ' + plotName(props, st) + ' (plot “' + nm + '”) put into figure ' + figName(file) + ' with ' + C.kept.length + ' rows' + (C.excluded.size ? ' (' + C.excluded.size + ' excluded)' : '') + (withTest ? ', test ' + testName(props.test) : '') + '; it follows this analysis while the workspace can reach it', { element: id, key: withTest ? resultKey(A, st) : null, plot: d.id });
    A.used.push({ element: id, figure: file, key: withTest ? resultKey(A, st) : null });
    await saveA(); if (W && !W.light) draw();   // (item 60: a data set read for My things, while the workspace shows another or none, draws nothing)
    const said = 'Put a ' + plotName(props, st) + ' into ' + (file ? '“' + figName(file) + '”' : 'the figure') + (at ? ', where you dropped it' : ', at the first free place on the page') + '. It follows this analysis.';
    try { ED().ui.toastAct(said, 'Show it', () => { try { f.home(false); f.select([id]); } catch (e) { /* none */ } }); } catch (e) { say(said); }
    return id;
  }
  function logPanel() {
    const A = W.A, last = A.log.slice(-14).reverse();
    const kids = [
      el('p', { class: 'muted', text: A.log.length + ' entries, chained by SHA-256 · head ' + (A.head ? A.head.slice(0, 12) + '…' : 'none') + (W.broken ? ' · changed outside at entry ' + W.broken : ' · chain intact') }),
      el('ol', { class: 'dw-log', reversed: true }, last.map(e => el('li', { 'data-kind': e.kind }, [el('span', { class: 'n', text: e.n + ' · ' + localAt(e.at), title: e.at + ' (UTC, as kept in the log)' }), el('span', { class: 'k', text: e.kind }), el('span', { class: 'b', text: e.body })]))),
      el('div', { class: 'dw-row' }, [btn('Export the log', exportLog, { 'data-do': 'export2', title: 'The readable log (.txt)' }), btn('Export the analysis (.zip)', exportAnalysis, { 'data-do': 'export-zip', title: 'The data set byte for byte, the analysis table, the readable log and the log as JSON, in one .zip' }), btn('Replay the log', () => replayHere(), { 'data-do': 'replay' })])
    ];
    if (W.replay) kids.push(replayBlock(W.replay));
    return panel('Analysis log', kids, '', 'log');
  }
  function versionsPanel() {
    const A = W.A, cur = A.versions[A.versions.length - 1];
    return panel('Versions', [
      el('ol', { class: 'dw-log', reversed: true }, A.versions.slice().reverse().map(v => el('li', { 'data-v': v.v }, [
        el('span', { class: 'n', text: 'v' + v.v + (v.at ? ' · ' + v.at.slice(0, 10) : '') }),
        el('span', { class: 'k', text: ({ import: 'first read', reimport: 'corrected file', restored: 'put back', 'changed-outside': 'changed outside' })[v.made] || v.made }),
        el('span', { class: 'b' }, [(v.original && v.original.name ? 'from ' + v.original.name + '; ' : '') + (v.reason ? 'reason: ' + v.reason + '; ' : '') + v.rows + ' rows; SHA-256 ' + v.stored.sha256.slice(0, 12) + '…' + (v.kept ? '' : ' (no copy kept)') + ' ',
          v.kept && v !== cur ? btn('Put v' + v.v + ' back…', () => putBack(v.v), { 'data-do': 'putback-' + v.v }) : null])
      ]))),
      el('p', { class: 'muted', text: 'Every version is kept as a file of its own. A corrected file becomes a new version (Import a corrected file…); putting an older one back is a new version too. No value is ever typed into a real data set.' })
    ], '', 'versions');
  }
  // the jump bar stays at the top while the panels scroll under it (usability round 2026-11-27), and marks the panel in view (aria-current)
  let jumpSeen = null;
  function jumpBar() {
    const mark = id => { if (!root) return; for (const b of root.querySelectorAll('.dw-jump [data-jump]')) b.setAttribute('aria-current', String(b.dataset.jump === id)); };
    const go = id => { const s = root && root.querySelector('[data-pan="' + id + '"]'); if (s) { const bar = root.querySelector('.dw-jump'), hh = bar ? bar.getBoundingClientRect().height + 8 : 0; s.style.scrollMarginTop = hh + 'px'; s.scrollIntoView({ block: 'start', behavior: 'smooth' }); mark(id); const h = s.querySelector('h3'); if (h) { h.tabIndex = -1; try { h.focus({ preventScroll: true }); } catch (e) { /* none */ } } } };
    const nav = el('nav', { class: 'dw-jump', 'aria-label': 'Panels' }, [['table', 'Table']].concat(W && W.A && W.A.state.shape !== 'wide' ? [['quality', 'Things to check']] : [], [['groups', 'Groups']]).concat([ ['columns', 'Computed columns'], ['rule', 'Exclusions'], ['desc', 'Descriptives']]).concat(W && W.rel && W.rel.xt ? [['counts', 'Counts']] : [], W && W.rel && W.rel.tr ? [['trace', 'Trace']] : [], W && W.rel && W.rel.sp ? [['spec', 'Mass spectrum']] : [], W && W.rel && W.rel.mt ? [['mat', 'Matrix']] : [], W && W.rel && W.rel.xy ? [['xy', 'Two measurements']] : [], W && W.rel && W.rel.cal ? [['cal', 'Calibration']] : [], W && W.rel && W.rel.dr ? [['dose', 'Dose–response']] : [], [['tests', 'Tests'], ['plot', 'Plot'], ['log', 'Log'], ['versions', 'Versions']]).map(([id, t]) => btn(t, () => go(id), { 'data-jump': id, 'aria-current': 'false' })));
    if (jumpSeen) { jumpSeen.disconnect(); jumpSeen = null; }
    if (typeof IntersectionObserver === 'function') setTimeout(() => {
      if (!root || !nav.isConnected) return;
      const vis = new Map();
      jumpSeen = new IntersectionObserver(es => { for (const e of es) vis.set(e.target.dataset.pan, e.isIntersecting ? e.boundingClientRect.top : null); let best = null, bt = Infinity; for (const [k, t] of vis) if (t != null && Math.abs(t - 60) < bt) { bt = Math.abs(t - 60); best = k; } if (best) mark(best); }, { rootMargin: '-40px 0px -55% 0px' });
      for (const s of root.querySelectorAll('.dw-pan[data-pan]')) if (s.dataset.pan) jumpSeen.observe(s);
    }, 0);
    return nav;
  }

  /* ---------- replay (design 4.3): every logged test result computed again from its version's values and its logged steps ---------- */
  function sameNum(a, b, tukey) { if (a == null && b == null) return true; if (a == null || b == null || !isFinite(a) || !isFinite(b)) return a === b; return Math.abs(a - b) <= (tukey ? 1e-7 : Math.max(1e-12, 1e-9 * Math.abs(b))); }
  function replayEntries(log, tableFor, missing) {   // tableFor(valuesHash) -> T or null; missing(entry) -> why it is not checked
    const out = [];
    for (const e of log) {
      if ((e.kind === 'counts' || e.kind === 'corr' || e.kind === 'calib' || e.kind === 'dose') && e.result && e.setup) { out.push(replayRel(e, tableFor, missing)); continue; }   // (2026-12-01)
      if (e.kind !== 'test' || !e.result || !e.setup || !e.test) continue;
      const T = tableFor(e.inputs && e.inputs.values);
      if (!T) { out.push({ n: e.n, name: (e.result.all || {}).name || e.test.test, status: 'no-table', text: missing ? missing(e) : 'the values it ran on are not at hand (their version has no kept copy here)' }); continue; }
      const st = Object.assign({}, e.setup, { rule: e.rule || null, hand: (e.hand || []).map(row => ({ row })), test: e.test });
      let C; try { C = compute(T, st); } catch (er) { out.push({ n: e.n, name: e.test.test, status: 'differs', text: 'could not be computed again: ' + er.message }); continue; }
      const tk = e.test.test === 'anova';
      let compared = 0, worst = 0, bad = [];
      for (const side of ['all', 'kept']) {
        const L = e.result[side], R = C.results && C.results[side] ? summarize(C.results[side], C.order) : null;
        if (!L) continue;
        if (!R) { bad.push(side + ': no result now'); continue; }
        if (L.overall) { compared += 2; if (!R.overall || !sameNum(R.overall.stat, L.overall.stat) || !sameNum(R.overall.p, L.overall.p)) bad.push(side + ' overall'); else worst = Math.max(worst, Math.abs(R.overall.p - L.overall.p)); }
        for (const r of L.rows) {
          const m = R.rows.find(x => x.cmp === r.cmp); compared += 2;
          if (!m) { bad.push(side + ' ' + r.cmp + ': missing now'); continue; }
          for (const k of ['p', 'padj']) { if (!sameNum(m[k], r[k], tk)) bad.push(side + ' ' + r.cmp + ' ' + k + ': logged ' + r[k] + ', now ' + m[k]); else if (r[k] != null) worst = Math.max(worst, Math.abs(m[k] - r[k])); }
        }
      }
      out.push({ n: e.n, name: (e.result.all || {}).name || e.test.test, status: bad.length ? 'differs' : 'same', compared, worst, text: bad.length ? bad.slice(0, 4).join('; ') : compared + ' numbers equal (largest difference ' + (worst ? worst.toExponential(1) : '0') + ')' });
    }
    return out;
  }
  function replayRel(e, tableFor, missing) {   // a logged counts or two-measurements result, computed again from its values, setup, rule and hand exclusions
    const T0 = tableFor(e.inputs && e.inputs.values), name = e.kind === 'counts' ? 'counts (chi-square, Fisher)' : e.kind === 'calib' ? 'calibration (LOD, LOQ)' : e.kind === 'dose' ? 'dose–response (EC50)' : 'two measurements (correlation)';
    if (!T0) return { n: e.n, name, status: 'no-table', text: missing ? missing(e) : 'the values it ran on are not at hand (their version has no kept copy here)' };
    try {
      const st = Object.assign({}, e.setup, { rule: e.rule || null, hand: (e.hand || []).map(row => ({ row })), test: {} }), C = compute(T0, st), T = C.T, bad = [];
      let compared = 0, worst = 0;
      const one = (what, a, b) => { compared++; if (!sameNum(a == null ? null : a, b == null ? null : b)) bad.push(what + ': logged ' + b + ', now ' + a); else if (b != null) worst = Math.max(worst, Math.abs(a - b)); };
      for (const side of ['all', 'kept']) {
        const ex = side === 'all' ? null : C.excluded, L = e.result[side]; if (!L) continue;
        if (e.kind === 'counts') { const R = sumRel(xtStats(T, Object.assign({ col: '', count: '', wcols: [], event: '' }, e.xt || {}), ex)); if (!R) { bad.push(side + ': no result now'); continue; }
          if (L.chi2) one(side + ' chi-square p', R.chi2 ? R.chi2.p : null, L.chi2.p); if (L.fisher != null) one(side + ' Fisher p', R.fisher, L.fisher); }
        else if (e.kind === 'dose') { const R = sumDose(doseFit(xyPoints(T, st, Object.assign({ only: '' }, e.xy || {}, { points: 'rows' }), ex))); if (!R) { bad.push(side + ': no result now'); continue; }
          for (const k of ['ec50', 'logEC50', 'hill', 'bottom', 'top']) if (L[k] != null || R[k] != null) one(side + ' ' + k, R[k], L[k]); }
        else if (e.kind === 'calib') { const cs = (e.cal && e.cal.sig) || 'resid', R = sumCal(calStats(xyPoints(T, st, Object.assign({ only: '' }, e.xy || {}, { points: 'rows' }), ex), cs)); if (!R) { bad.push(side + ': no result now'); continue; }
          for (const k of ['slope', 'intercept', 'sres', 'lod', 'loq']) if (L[k] != null || R[k] != null) one(side + ' ' + k, R[k], L[k]); }
        else { const R = xyStats(xyPoints(T, st, Object.assign({ points: '', only: '' }, e.xy || {}), ex)); if (L.pearson) { one(side + ' Pearson p', R.pearson ? R.pearson.p : null, L.pearson.p); one(side + ' Spearman p', R.spearman ? R.spearman.p : null, L.spearman.p); } }
      }
      return { n: e.n, name, status: bad.length ? 'differs' : 'same', compared, worst, text: bad.length ? bad.slice(0, 4).join('; ') : compared + ' numbers equal (largest difference ' + (worst ? worst.toExponential(1) : '0') + ')' };
    } catch (er) { return { n: e.n, name, status: 'differs', text: 'could not be computed again: ' + er.message }; }
  }
  async function tablesOfVersions(A, cur) {   // values hash -> table, from the current file and every kept copy whose fingerprint still matches
    const M = new Map([[cur.values, cur.T]]);
    for (const v of A.versions) {
      if (!v.kept || M.has(v.values.sha256)) continue;
      try { const b = await api.store.read(v.kept, { as: 'bytes' }); if (!b || (await api.sha256(b)) !== v.stored.sha256) continue; const P = ED().data.dtParse(new TextDecoder('utf-8').decode(b)); M.set(v.values.sha256, ED().data.dtTable(P.rows, P.dec)); } catch (e) { /* not at hand */ }
    }
    return M;
  }
  async function replayHere() {
    const M = await tablesOfVersions(W.A, W.set), R = replayEntries(W.A.log, h => M.get(h) || null);
    W.replay = { at: utcMin(), rows: R, chain: W.broken, title: 'Replay of this log' }; draw();
    say(R.length ? R.filter(x => x.status === 'same').length + ' of ' + R.length + ' logged results came out the same' : 'No test results in the log yet');
  }
  function replayBlock(P) {
    const same = P.rows.filter(x => x.status === 'same').length;
    return el('div', { class: 'dw-res', 'data-replay': '1' }, [
      el('p', null, [el('b', { text: P.title + ': ' }), P.rows.length ? same + ' of ' + P.rows.length + ' logged results came out the same' + (same < P.rows.length ? '; see below' : '') + '.' : 'there are no test results in this log yet.', P.chain ? ' The chain breaks at entry ' + P.chain + '.' : ' The chain is intact.', P.extra ? ' ' + P.extra : '']),
      P.rows.length ? el('div', { class: 'dw-sc' }, [el('table', { class: 'dw-d' }, [el('thead', null, [el('tr', null, ['entry', 'test', 'result', ''].map(t => el('th', { text: t })))]),
        el('tbody', null, P.rows.map(r => el('tr', { 'data-status': r.status }, [el('td', { text: String(r.n) }), el('td', { text: r.name }), el('td', { text: r.status === 'same' ? 'the same' : r.status === 'differs' ? 'DIFFERS' : 'not checked' }), el('td', { text: r.text, style: 'white-space:normal;text-align:left' })])))])]) : null,
      el('p', { class: 'muted', text: '“The same” means equal within the tolerance the statistics were verified to (1e-9 relative; 1e-7 for Tukey), with this version of SiliCoDraw. Replay writes nothing into the log.' }),
      api.ui.statsNote(),
      el('div', { class: 'dw-row' }, [btn('Close', () => { if (W) { W.replay = null; draw(); } else if (view && view.kind === 'list') showList(); }, { 'data-do': 'replay-close' })])
    ]);
  }

  /* ---------- the export folder as one .zip (design 4.4) and the JSON log ---------- */
  const LIMITS = 'This log is evidence of what SiliCoDraw did to this table, not proof. Each entry is chained to the one before by SHA-256, so an entry changed later shows as a break; but anyone can rewrite the whole file, chain included, and SiliCoDraw cannot stop values being changed before import. Steps undone before any result was shown are not recorded. Work done in a test copy is not recorded here.';
  function logJson(A) {
    const kept = keptKeys(A);
    return { format: 1, what: 'SiliCoDraw analysis log', label: ED().stats.STATS_NOTE, experimental: 'Experimental: first version (' + BUILD + ').', limits: LIMITS, name: A.name, id: A.id,
      versions: A.versions.map(v => ({ v: v.v, made: v.made, at: v.at || null, original: v.original || null, reason: v.reason || '', rows: v.rows, cols: v.cols, stored: { sha256: v.stored.sha256 }, values: { sha256: v.values.sha256 } })),
      state: A.state, log: A.log, head: A.head, kept: A.log.filter(e => e.kind !== 'test' || kept.has(e.key)).map(e => e.n),
      replay: 'Home → Data → Replay an exported analysis…: pick this file and the data set’s CSV.' };
  }
  async function exportAnalysis() {
    const w = W, A = w.A;
    await commitSetup(w);
    await addEntry(A, 'export', 'the analysis exported as a .zip (the data set, the analysis table, the readable log and the JSON log)');
    await saveA();
    const st = A.state, C = compute(w.set.T, st), T = C.T, b = slug(w.name);
    const rows = [T.head.concat(['excluded', 'why'])];
    for (let i = 0; i < T.n; i++) { const r = i + 1; rows.push(T.cols.map(c => c.computed ? (isFinite(c.num[i]) ? String(c.num[i]) : '') : c.raw[i]).concat([C.excluded.has(r) ? 'yes' : '', C.ruleOut.has(r) ? 'rule' : C.hand.has(r) ? 'by hand' : ''])); }
    const files = [
      { name: b + '-analysis/' + w.name, data: w.set.raw },
      { name: b + '-analysis/' + b + '-analysis-table.csv', data: ED().data.dtCsv(rows) },
      { name: b + '-analysis/' + b + '-log.txt', data: logText(A) },
      { name: b + '-analysis/' + b + '-log.json', data: JSON.stringify(logJson(A), null, 1) }
    ];
    let blob;
    try { blob = await (ED().zip.zipPack || zipPack)(files); } catch (e) { say('The .zip could not be made: ' + e.message); return; }
    try { if (typeof download === 'function') download(b + '-analysis.zip', blob); } catch (e) { say('The download did not start: ' + e.message); }
    say('Exported ' + b + '-analysis.zip'); draw();
  }
  // Replay an exported analysis (from the list): the JSON log and the data set's CSV, picked together
  async function replayFiles(files) {
    let J = null, csv = null, jn = '', cn = '';
    for (const f of files) {
      if (f.size > 20e6) { say(f.name + ' is over 20 MB'); return; }
      if (/\.json$/i.test(f.name)) { try { J = JSON.parse(await f.text()); jn = f.name; } catch (e) { say(f.name + ' is not a JSON file'); return; } }
      else if (/\.(csv|tsv|txt)$/i.test(f.name)) { csv = new Uint8Array(await f.arrayBuffer()); cn = f.name; }
    }
    if (!J || !Array.isArray(J.log) || !Array.isArray(J.versions)) { say('Pick the exported -log.json together with its CSV'); return; }
    let T = null, values = '', fileSha = '';
    if (csv) { const P = ED().data.dtParse(new TextDecoder('utf-8').decode(csv)); T = ED().data.dtTable(P.rows, P.dec); values = await api.sha256(canonText(T)); fileSha = await api.sha256(csv); }
    const A = { log: J.log, head: J.head };
    const brk = await chainCheck(A);
    const ver = J.versions.find(v => v.values && v.values.sha256 === values), fv = J.versions.find(v => v.stored && v.stored.sha256 === fileSha);
    const vOf = h => { const x = J.versions.find(v => v.values && v.values.sha256 === h); return x ? 'v' + x.v : 'another version'; };
    const R = replayEntries(J.log, h => (T && h === values ? T : null), e => 'it ran on the values of ' + vOf(e.inputs && e.inputs.values) + '; pick that version’s CSV to check it');
    const extra = !csv ? 'No CSV was picked, so no result could be computed again.' : (fv ? 'The CSV is byte for byte v' + fv.v + ' of the log.' : ver ? 'The CSV’s values are those of v' + ver.v + ' (the file itself was saved again).' : 'The CSV’s values match no version in this log.') + ' ' + (String(J.name || '') ? 'Data set: ' + String(J.name).slice(0, 100) + '.' : '');
    await showList();
    const box = root && root.querySelector('.dw');
    if (box) box.insertBefore(replayBlock({ at: utcMin(), rows: R, chain: brk, title: 'Replay of ' + jn + (cn ? ' with ' + cn : ''), extra }), box.children[2] || null);
  }

  /* ---------- the readable log (decision 4: plain text) ---------- */
  function keptKeys(A) { const k = new Set(A.used.map(u => u.key).filter(Boolean)); if (A.state && A.state.test && A.state.test.test) k.add(resultKey(A, A.state)); return k; }
  function notKeptWhy(A, e) {
    const st = A.state;
    if (e.setup && !sameSetup(e.setup, st)) return 'group setup changed';
    if (canon(e.rule || null) !== canon(st.rule || null)) return 'rule changed';
    if (canon((e.hand || []).slice().sort((a, b) => a - b)) !== canon((st.hand || []).map(h => h.row).sort((a, b) => a - b))) return 'hand exclusions changed';
    if (canon(e.test) !== canon(st.test)) return 'another test or option chosen';
    if (e.inputs && e.inputs.values !== A.versions[A.versions.length - 1].values.sha256) return 'the values changed';
    return 'setup changed';
  }
  function logText(A) {
    const L = [], kept = keptKeys(A), P = s => L.push(s);
    P(ED().stats.STATS_NOTE);
    P('SiliCoDraw analysis log: ' + A.name);
    P('Experimental: first version (' + BUILD + ').');
    P('');
    P(LIMITS);
    P('');
    P('VERSIONS');
    for (const v of A.versions) P('  v' + v.v + ': ' + (v.made === 'import' ? 'from Home → Data (the file as first dropped was not kept, so it has no fingerprint here)' : v.made === 'reimport' ? 'a corrected file' + (v.original ? ' (SHA-256 of the file as picked ' + v.original.sha256 + ')' : '') + (v.reason ? ', reason: ' + v.reason : '') : v.made === 'restored' ? 'the kept copy of v' + v.from + ' put back' : v.made) + (v.at ? ', ' + v.at : '') + '; ' + v.rows + ' rows, ' + v.cols + ' columns; SHA-256 of the stored file ' + v.stored.sha256 + '; of the values ' + v.values.sha256);
    P('');
    P('THE ANALYSIS AS IT STANDS');
    P('  ' + (A.state.shape === 'wide' ? 'one column per group: ' + (A.state.wcols || []).join(', ') + '; values: “' + A.state.value + '”' : 'groups: “' + A.state.group + '”, values: “' + A.state.value + '”' + (A.state.subject ? ', subject: “' + A.state.subject + '”' : '')));
    for (const c of A.state.cols || []) P('  computed column: ' + c.name + ' = ' + c.formula);
    P('  rule: ' + ruleText(A.state.rule));
    P('  by hand: ' + ((A.state.hand || []).map(h => 'row ' + h.row + ' (' + (h.reason || 'no reason given') + ')').join('; ') || 'none'));
    P('');
    P('MAIN LIST (steps and kept results, in time order)');
    const tried = [];
    let pend = [];
    const flush = () => { if (pend.length) { P('  (' + pend.length + ' result' + (pend.length === 1 ? '' : 's') + ' tried and not kept here: ' + pend.map(e => 'entry ' + e.n).join(', ') + ')'); pend = []; } };
    for (const e of A.log) {
      if (e.kind === 'test' && !kept.has(e.key)) { tried.push(e); pend.push(e); continue; }
      flush();
      P('  ' + e.n + '. ' + e.at + ' ' + e.kind + (e.via === 'api' ? ' (through window.fig)' : '') + ': ' + e.body + (e.flagged ? '  [flagged]' : ''));
      if (e.kind === 'test' && e.result) resultLines(e).forEach(P);
    }
    flush();
    P('');
    P('TRIED AND NOT KEPT');
    if (!tried.length) P('  none');
    for (const e of tried) { P('  ' + e.n + '. ' + e.at + ' ' + e.body + '  (not kept: ' + notKeptWhy(A, e) + ')'); resultLines(e).forEach(P); }
    P('');
    P('CHAIN: ' + A.log.length + ' entries, head ' + A.head);
    P('To check: the SHA-256 of the data set file must be the one under VERSIONS. To replay: SiliCoDraw, Home → Data → Replay an exported analysis…, with the -log.json and the CSV.');
    return L.join('\n') + '\n';
  }
  function resultLines(e) {
    const out = [], R = e.result;
    for (const [lab, r] of [['all data', R.all], ['exclusions in force', R.kept]]) {
      if (!r) continue;
      out.push('       ' + lab + ': ' + r.name + (r.overall ? '; overall ' + r.overall.statName + ' = ' + fmt(r.overall.stat) + ', ' + fmtP(r.overall.p) : ''));
      for (const q of r.rows) out.push('         ' + q.cmp + ': n = ' + (q.n ? q.n.join(', ') : '?') + ', ' + (q.padj != null ? fmtP(q.padj) + (q.p != null && q.padj !== q.p ? ' (adjusted; raw ' + fmtP(q.p).replace(/^p /, '') + ')' : '') : q.why || 'not computed'));
    }
    return out;
  }
  async function exportLog() {
    const A = W.A;
    await commitSetup(W);
    await addEntry(A, 'export', 'the readable log exported as plain text');
    await saveA();
    const text = logText(A), name = slug(W.name) + '-log.txt';
    if (!W.noSave) try { await api.store.write('data/' + slug(W.name) + '.log.txt', text, { by: KEY }); } catch (e) { console.warn(e); }
    try { if (typeof download === 'function') download(name, new Blob([text], { type: 'text/plain;charset=utf-8' })); } catch (e) { say('The download did not start: ' + e.message); }
    W.lastExport = text; say('Exported ' + name); draw();
  }

  /* ---------- test copies (3.10), in the Tables tab's stored form so both tabs open the same file ----------
     tab-tables.js (sheetFromFile / sheetToFile): {format: 1, test: true, name, label, made, dec, workings, view, saved,
     parent: {name, v: SHA-256 of the data set's text, values: its rows as text, header first}, edits: [{row, col, old, new}] (row 0 is the
     header, col a column number), rowsAdded}. Fields only this tab uses ("from", "testLog") ride along; Tables drops them when it saves. */
  function copyCells(c) {   // the copy's cells as Tables builds them: the parent's rows, the added rows, the edits on top
    const rows = a => Array.isArray(a) ? a.map(r => Array.isArray(r) ? r.map(x => x == null ? '' : String(x)) : []) : [];
    const cells = rows(c.parent.values).concat(rows(c.rowsAdded));
    for (const e of Array.isArray(c.edits) ? c.edits : []) { const r = e.row | 0, k = e.col | 0; if (r < 0 || k < 0 || k > 999) continue; while (cells.length <= r) cells.push([]); cells[r][k] = String(e.new == null ? '' : e.new); }
    const w = Math.max(1, ...cells.map(r => r.length)); cells.forEach(r => { while (r.length < w) r.push(''); });
    return cells;
  }
  function cellsToFile(c, cells) {   // the edits and added rows from the cells, exactly as Tables' sheetToFile works them out
    const P = c.parent.values, edits = [];
    for (let r = 0; r < Math.min(P.length, cells.length); r++) for (let k = 0; k < Math.max(P[r].length, cells[r].length); k++) { const a = P[r][k] || '', b = cells[r][k] || ''; if (a !== b) edits.push({ row: r, col: k, old: a, new: b }); }
    return Object.assign({}, c, { edits, rowsAdded: cells.slice(P.length), saved: new Date().toISOString() });
  }
  async function makeCopy() {
    const A = W.A, set = W.set, files = await api.store.list('data/'), ks = copyKs(files, W.name);
    const k = ks.length ? Math.max(...ks) + 1 : 1;
    if (ks.length >= 20) say('This data set has 20 test copies already: consider deleting an old one.');
    const v = A.versions[A.versions.length - 1], rows = set.rows.map(r => r.map(x => x == null ? '' : String(x))), w = Math.max(1, ...rows.map(r => r.length));
    rows.forEach(r => { while (r.length < w) r.push(''); });
    const copy = { format: 1, test: true, name: 'test copy ' + k + ' of ' + W.name.replace(/\.csv$/i, ''), label: '', made: new Date().toISOString(), dec: set.dec === ',' ? ',' : '.',
      workings: [], view: { sort: null, filter: null }, saved: new Date().toISOString(),
      parent: { name: W.name, v: set.textSha, values: rows }, edits: [], rowsAdded: [],
      from: { by: KEY, analysis: A.id, version: v.v, stored: v.stored.sha256, values: v.values.sha256, ops: { setup: setupOf(A.state), rule: A.state.rule || null, hand: (A.state.hand || []).map(h => h.row) } },
      testLog: [{ n: 1, at: utcMin(), kind: 'made', body: 'TEST LOG: a record of trying things in a test copy, not an analysis record. Made from ' + W.name + ' v' + v.v + ' in the Data workspace.' }] };
    const path = tcPath(W.name, k);
    try { await api.store.write(path, copy, { by: KEY }); } catch (e) { say('The test copy was not made: ' + e.message); return; }
    if (!A.testCopies.includes(k)) A.testCopies.push(k);   // (a list only: the real log mentions copies only when steps come back, decision 13 (d))
    await saveA();
    api.bus.emit('workspace:testcopy', { path, parent: W.name, k, name: copy.name });
    openCopy(W.name, k);
  }
  async function readCopy(name, k) {
    const c = await api.store.read(tcPath(name, k), { as: 'json' });
    if (!c || c.test !== true || !c.parent || c.parent.name !== name) return null;
    if (!Array.isArray(c.parent.values)) return { old: true };   // the form of an earlier build tonight (fingerprints only): no values to show
    return c;
  }
  async function openCopy(name, k) {
    let set, c;
    try { set = await readSet(name); c = await readCopy(name, k); } catch (e) { return showList('Could not open the test copy: ' + e.message); }
    if (c && c.old) return showList('Test copy ' + k + ' of ' + name + ' was made by an earlier build and holds no values; make a new one.');
    if (!set || !c) return showList('Test copy ' + k + ' of ' + name + ' could not be read.');
    view = { kind: 'copy', C: { name, k, path: tcPath(name, k), set, c, cells: copyCells(c) } }; api.place({ view: 'copy', item: name, sub: { k } }); drawCopy();
  }
  function drawCopy() { if (view && view.kind === 'copy') api.ui.redraw(root, () => keepFocus(drawCopyNow)); }   // (item 75)
  function drawCopyNow() {
    const { name, k, set, c, cells } = view.C, box = el('div', { class: 'dw', 'data-copy': name + '#' + k });
    const sc = (root.querySelector('.dw-tw') || {}).scrollTop || 0;
    root.textContent = ''; root.appendChild(box);
    const P = c.parent.values, pw = Math.max(0, ...P.map(r => r.length)), head = cells[0] || [];
    const sameParent = c.parent.v === set.textSha;
    const file = cellsToFile(c, cells), nEd = file.edits.filter(e => e.col < pw && e.row > 0).length, nHead = file.edits.filter(e => e.row === 0).length, nAdd = file.rowsAdded.length, nCol = head.length - pw;
    const old = new Map(file.edits.map(e => [e.row * 100000 + e.col, e.old]));
    box.appendChild(el('div', { class: 'dw-bar' }, [
      btn('← ' + name, () => openSet(name), { 'data-do': 'back' }),
      el('h2', { text: c.name + (c.label ? ': ' + c.label : '') }), el('span', { class: 'dw-sp' }),
      (!api.has || api.has('tables')) && btn('Open in Tables', () => {
        try { sessionStorage.setItem('fig.tab.workspace.handoff', JSON.stringify({ path: view.C.path, parent: name, k })); } catch (e) { /* none */ }
        api.bus.emit('workspace:testcopy', { path: view.C.path, parent: name, k, name: c.name, open: true });
        api.show('tables');
        say('Opened in Tables: ' + c.name);
      }, { title: 'The same file opens as a sheet in the Tables tab', 'data-do': 'tables' }),
      btn('Delete this test copy…', async () => {
        if (!(await ED().ui.askYes('Delete ' + c.name + '?', 'It goes to the store’s trash and can be restored. The data set and its log do not change.', 'Delete'))) return;
        try { await api.store.remove(view.C.path, { by: KEY }); say('Moved to the trash: ' + c.name); } catch (e) { say('Not deleted: ' + e.message); }
        openSet(name);
      }, { class: 'hmdanger', 'data-do': 'delcopy' })
    ]));
    const said = [nEd ? nEd + (nEd === 1 ? ' value' : ' values') + ' edited' : '', nHead ? nHead + (nHead === 1 ? ' column name' : ' column names') + ' changed' : '', nAdd ? nAdd + (nAdd === 1 ? ' row' : ' rows') + ' added' : '', nCol > 0 ? nCol + (nCol === 1 ? ' column' : ' columns') + ' added' : ''].filter(Boolean);
    box.appendChild(el('div', { class: api.ui.playClass + ' dw-band', role: 'note', 'data-band': '1' }, [api.ui.playTag(), ' ' + c.name.replace(/^t/, 'T') + ': ' + (said.length ? said.join(', ') : 'no values changed') + '. Not the imported data.' + (sameParent ? '' : ' The data set changed since this copy was made: the copy keeps the values it was made from.')]));
    if (!api.has || api.has('tables')) box.appendChild(el('p', { class: 'muted', text: 'This copy is one file shared with the Tables tab: an edit made there shows here, and the other way round. “Open in Tables” opens it there.' }));
    const body = el('tbody');
    for (let i = 1; i < Math.min(cells.length, ROW_CAP + 1); i++) {
      const tr = el('tr', { 'data-row': i }, [el('td', { class: 'dw-num', text: i })]);
      head.forEach((h, j) => {
        const o = old.get(i * 100000 + j), inp = el('input', { class: 'dw-in' + (o != null ? ' dw-changed' : ''), type: 'text', value: cells[i][j], 'aria-label': (h || 'column ' + (j + 1)) + ', row ' + i, title: o != null ? 'Was ' + (o === '' ? '(blank)' : o) + ' in the data set' : i >= P.length ? 'An added row' : '' });
        inp.onchange = () => editCopy(i, j, inp.value);
        tr.appendChild(el('td', { class: 'dw-cell' }, [inp]));
      });
      body.appendChild(tr);
    }
    const T2 = ED().data.dtTable(cells, c.dec === ',' ? ',' : '.'), ops = c.from && c.from.ops && c.from.ops.setup;
    if (!view.C.st) {   // the copy's own setup (a free place: nothing here reaches the real log), started from the data set's
      let s0 = { group: ops ? ops.group : '', value: ops ? ops.value : '', subject: '', rule: null, hand: [], test: { test: '', compare: 'all', correct: 'holm' } };
      if (ops && ops.shape === 'wide') Object.assign(s0, { shape: 'wide', wcols: ops.wcols || [] });
      if (ops && Array.isArray(ops.cols)) s0.cols = ops.cols.slice(0, COL_CAP);
      if (c.from && c.from.ops && c.from.ops.rule) s0.rule = c.from.ops.rule;
      if (s0.shape !== 'wide' && (!T2.cols.some(x => x.name === s0.group) || !T2.cols.some(x => x.name === s0.value))) { const g = ED().data.dtGuess(T2); s0 = Object.assign(s0, g.shape === 'long' ? { group: g.x, value: g.y } : wideState(T2)); }
      view.C.st = s0;
    }
    const st = view.C.st, Cc = compute(T2, st);
    const grid = el('div', { class: 'dw-grid' }), c1 = el('div', { class: 'dw-col' }), c2 = el('div', { class: 'dw-col' });
    c1.appendChild(panel('Table (test copy: values may be changed)', [el('div', { class: 'dw-tw ' + api.ui.playClass, tabindex: '0' }, [el('table', { class: 'dw-t' }, [el('thead', null, [el('tr', null, [el('th', { class: 'dw-num', text: '#' })].concat(head.map(h => el('th', { text: h }))))]), body])])].concat(cells.length > ROW_CAP + 1 ? [el('p', { class: 'muted', text: 'The first ' + ROW_CAP + ' rows are shown.' })] : []), api.ui.playClass));
    c2.appendChild(panel('Descriptive statistics of the copy', [Cc.order.length ? descTable('Test copy (' + st.group + ' / ' + st.value + ')', Cc.order, Cc.describeAll) : el('p', { class: 'muted', text: 'No group and value columns could be found in the copy.' }),
      el('p', { class: 'muted', text: 'The real data set’s log does not mention this copy.' })], api.ui.playClass));
    c2.appendChild(copyTests(T2, st, Cc));
    const TL = Array.isArray(c.testLog) ? c.testLog : null;
    c2.appendChild(panel('Test log', [TL ? el('ol', { class: 'dw-log' }, TL.slice(-12).reverse().map(e => el('li', null, [el('span', { class: 'n', text: e.n + ' · ' + localAt(e.at), title: String(e.at) + ' (UTC, as kept in the log)' }), el('span', { class: 'k', text: e.kind }), el('span', { class: 'b', text: e.body })])))
      : el('p', { class: 'muted', text: 'No test log: this copy was made or last saved in the Tables tab, which keeps none yet.' })], api.ui.playClass));
    grid.appendChild(c1); grid.appendChild(c2); box.appendChild(grid);
    const tw = root.querySelector('.dw-tw'); if (tw) tw.scrollTop = sc;
  }
  function copyTests(T2, st, Cc) {   // tests inside a test copy (3.10: anything goes here), shown with the amber mark, written into the copy's own test log
    const C = view.C, k = Cc.order.length, t = st.test, wide = st.shape === 'wide';
    const re = () => { C.shown = null; drawCopy(); };
    const cols = T2.head.map(h => [h, h]), nums = T2.cols.filter(c => c.kind === 'number' || c.kind === 'bin').map(c => [c.name, c.name]);
    const kids = [api.ui.playTag('Test copy: results here are for playing, not the analysis'), api.ui.statsNote(), el('div', { class: 'dw-row' }, [
      wide ? el('span', { class: 'muted', text: 'One column per group' }) : el('label', null, ['Groups', sel(cols, st.group, v => { st.group = v; re(); }, 'Copy group column')]),
      wide ? null : el('label', null, ['Values', sel(nums.length ? nums : cols, st.value, v => { st.value = v; re(); }, 'Copy value column')]),
      el('label', null, ['Test', sel([['', 'choose a test…']].concat(TESTS_OK.filter(x => x !== 'paired' && x !== 'wilcoxon').filter(x => k > 2 || !['anova', 'welchanova', 'kruskal'].includes(x)).map(x => [x, testName(x)])), t.test, v => { t.test = v; re(); }, 'Copy test')]),
      el('label', null, ['Correction', sel(CORR, t.correct, v => { t.correct = v; re(); }, 'Copy correction')]),
      btn('Show results', async () => {
        if (!t.test || k < 2) { say(k < 2 ? 'Tests need at least two groups with values' : 'Choose a test first'); return; }
        const R = compute(T2, st).results;
        C.shown = { key: canon({ st: setupOf(st), t, v: api.sha256Sync(canonText(T2)) }), R };
        const all = R.all && summarize(R.all, Cc.order);
        if (Array.isArray(C.c.testLog) && all) {
          C.c = Object.assign({}, C.c, { testLog: C.c.testLog.concat([{ n: C.c.testLog.length + 1, at: utcMin(), kind: 'test', body: all.name + ' on the copy’s values: ' + all.rows.map(r => r.cmp + ' ' + (r.padj != null ? fmtP(r.padj) : r.why || 'not computed')).join('; ') + (all.overall ? '; overall ' + fmtP(all.overall.p) : '') }]) });
          try { await api.store.write(C.path, C.c, { by: KEY }); } catch (e) { say('Not kept: ' + e.message); }
        }
        drawCopy();
      }, { class: 'primary', 'data-do': 'copy-show', disabled: !t.test })
    ])];
    if (C.shown && C.shown.R && C.shown.R.all) kids.push(resultsBlock(st, Cc, C.shown.R));
    else if (k < 2) kids.push(el('p', { class: 'muted', text: 'Tests need at least two groups with values.' }));
    return panel('Tests in the test copy', kids, api.ui.playClass, 'copy-tests');
  }
  async function editCopy(row, col, val) {
    const C = view.C, P = C.c.parent.values, was = C.cells[row][col];
    if (val === was) return;
    C.cells[row][col] = val;
    const orig = row < P.length ? (P[row][col] || '') : '';
    const next = cellsToFile(C.c, C.cells);
    if (Array.isArray(C.c.testLog)) next.testLog = C.c.testLog.concat([{ n: C.c.testLog.length + 1, at: utcMin(), kind: 'edit', body: 'row ' + row + ', ' + (C.cells[0][col] || 'column ' + (col + 1)) + ': ' + (orig === '' ? '(blank)' : orig) + ' → ' + (val === '' ? '(blank)' : val) }]);
    C.c = next; C.shown = null;
    try { await api.store.write(C.path, next, { by: KEY }); } catch (e) { say('Not kept: ' + e.message); }
    drawCopy();
  }

  // "Open its data set" on a plot in a figure (the editor's data plot panel) names the plot: the Plot panel is shown
  function jumpWanted() {
    let pl = ''; try { pl = sessionStorage.getItem('fig.tab.workspace.wantPlot') || ''; sessionStorage.removeItem('fig.tab.workspace.wantPlot'); } catch (e) { /* none */ }
    if (!pl || !root) return; const s = root.querySelector('[data-pan="plot"]'); if (s) { try { s.scrollIntoView({ block: 'start' }); } catch (e) { /* none */ } }
  }
  function onKeyHandled(e, typing) {
    if (!W || !view || view.kind !== 'set') return false;
    if (e.key === 'Escape' && W.form) { W.form = null; draw(); return true; }
    if (typing) return false;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) { undo(); return true; }
    if (mod && !e.altKey && (e.key === 'y' || e.key === 'Y' || ((e.key === 'z' || e.key === 'Z') && e.shiftKey))) { redo(); return true; }
    return false;
  }

  /* ---------- the part ---------- */
  SiliCoDrawTabs.register({
    key: KEY,
    title: 'Data workspace',
    notYet: 'Not there yet: the generalized ESD outlier rule, Dunnett’s test against a control, intervals of the effect sizes, and the dose–response and violin plots. For analytical chemistry (traces are read and drawn, with peak labels; a calibration curve gives LOD and LOQ by ICH Q2(R2); stick mass spectra with the mirror plot, and heat maps of a matrix): a library match score, LOD and LOQ from the standard deviation of y-intercepts, baseline correction, contour and waterfall plots of a matrix, PCA, clustering, volcano plots, QC control charts, confusion matrices and ROC curves, feature importance, 3D surfaces, alignment, PLS-DA and LDA, model training, instrument file formats, and limits by DIN 32645 or by signal-to-noise.',
    onFigure,
    provides: { kept: keptFor, paths: pathsFor, things: thingsFor, place: placeFor },   // (for other tabs, through the loader's api.use)
    mount(r, a) {
      api = a; root = r; mountedNow = true;
      api.ui.style('workspace', CSS);
      const onKey = e => {   // (the contract's key(e, typing) cannot be used: an object has one "key", and register needs it for the tab's key)
        const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target && e.target.tagName || '') || (e.target && e.target.isContentEditable);
        if (onKeyHandled(e, typing)) { e.preventDefault(); e.stopPropagation(); }
      };
      root.addEventListener('keydown', onKey);
      offs.push(() => { if (r) r.removeEventListener('keydown', onKey); });
      offs.push(api.bus.on('file:changed', async (m, info) => {
        if (!api || !m || typeof m.path !== 'string') return;
        if (view && view.kind === 'set' && W && m.path === 'data/' + W.name && (info.remote || m.by !== KEY)) { say('The data set ' + W.name + ' changed: it is read again'); openSet(W.name); }
        if (view && view.kind === 'copy' && m.path === view.C.path && (info.remote || m.by !== KEY)) openCopy(view.C.name, view.C.k);   // e.g. edited in the Tables tab
        if (view && view.kind === 'set' && W && m.path === W.ap && info.remote && !W.noSave) {   // the same analysis saved in another window: taken in at once
          const w = W; await saving;
          let disk = null; try { disk = await api.store.read(w.ap, { as: 'json' }); } catch (e) { disk = null; }
          if (W === w && disk && Array.isArray(disk.log) && disk.name === w.name && (disk.id !== w.A.id || (disk.rev | 0) !== (w.rev | 0))) { await takeTheirs(w, disk, true); say('This analysis was saved in another window: shown as it is now'); }
        }
      }));
      offs.push(api.bus.on('workspace:open', m => { if (api && m && typeof m.name === 'string') openSet(m.name); }));
      let want = (/[?&]data=([A-Za-z0-9_][A-Za-z0-9_.\-]{0,99}\.csv)(&|$)/.exec((typeof tabAddr === 'function' ? tabAddr() : typeof WEB !== 'undefined' && WEB ? '&' + location.hash.slice(1) : location.search)) || [])[1] || '';   // a file's name in the address: #… on the website, never ?… (it would reach the host's logs)
      try { const s = sessionStorage.getItem('fig.tab.workspace.want'); if (s) { want = s; sessionStorage.removeItem('fig.tab.workspace.want'); } } catch (e) { /* none */ }
      // (item 54) then this window's place (a data set, a test copy, the list; the panel at the top of the page), else the last data set of any window
      const pw = api.placeWas(), fromPlace = !want && !!pw; api.placeAnchor('section.dw-pan', 'data-pan');
      if (!want && pw && pw.view === 'set') want = pw.item;
      if (!want && !pw) try { want = localStorage.getItem('fig.tab.workspace.last') || ''; } catch (e) { /* none */ }
      const copyWas = !want && pw && pw.view === 'copy' && ED().data.DS_RE.test(pw.item) && /^[0-9]{1,6}$/.test(String(pw.sub.k)) ? pw : null;
      if (copyWas) openCopy(copyWas.item, copyWas.sub.k);
      else if (want && ED().data.DS_RE.test(want)) {
        ED().data.dsList().then(L => { if (!api) return; if ((L || []).some(x => x.name === want)) openSet(want).then(jumpWanted); else { if (fromPlace) api.placeGone(want); showList(); } }, () => showList());
      } else showList();
      if (DEV) window.__sdtWorkspace = { compute: (T, st) => compute(T, st), firstState, guideNext, guideState, gdKindOf, testOffer, readSpec, specOf, readMat, matOf, repeatedUnit, readRoles, structOf: (T, st) => structOf(T, st, validRows(T, st)), unitSummaries, readingText, plotSuggest, applyReading, unitsWord, plotC, canonText, readSet, chainCheck, logText: () => W && logText(W.A), logJson: () => W && logJson(W.A), A: () => W && W.A, W: () => W, open: openSet, openCopy, list: showList, plots: () => plotsOf(W), plotSel: () => W && W.plotSel, normPlots, plotSig, canon, slug, fParse, fColumn, anaTable, diffTables, replayEntries, view: () => view, shapiroWilk, brownForsythe, friedman, hedgesG, axisLabel, readCounts, xtOf, xtCount, chiSquare, fisher2, xt2, xtStats, readXY, xyOf, xyPoints, xyStats, unitTimeRows, plotProps: (st, C, k) => plotProps(st, C, k, false, '', 'units', false, false, {}), qualityOf, outcomeOf, trialsOf, prePostOf, ordinalItems, clusterOf, cronbach, readTrace, traceOf, traceSeries, growthOf, outcomeCols, tidyOf, readDose, lmOffer, lmFactors, tracePeaks, traceCaption, traceFit, readCal, calOf, calPoints, calLooks, calCaption, calProps };
    },
    show() {   // the tab shown again (kept element): Home → Data's "Open in workspace" (assembly patch) may have asked for a data set
      let want = ''; try { want = sessionStorage.getItem('fig.tab.workspace.want') || ''; if (want) sessionStorage.removeItem('fig.tab.workspace.want'); } catch (e) { /* none */ }
      if (want && api && ED().data.DS_RE.test(want) && !(W && W.name === want && view.kind === 'set')) openSet(want).then(jumpWanted);
      else if (!want && api && view && view.kind === 'list') showList();   // (item 70) the list read again: data files dropped on Home may have come in
      else if (want && api && W && W.name === want) jumpWanted();
      else if (api && view && view.kind === 'copy') openCopy(view.C.name, view.C.k);   // read again: Tables may have changed the same file meanwhile
      else if (api && W && view && view.kind === 'set') syncPlots('brought up to date');   // the figure under Home may be another one now
    },
    unmount() { for (const f of offs) try { f(); } catch (e) { /* none */ } offs = []; saveA(); mountedNow = false; api = null; root = null; W = null; view = null; },
    async selfTest(a) {
      const R = [], ok = (name, pass, got) => R.push({ name, pass: !!pass, got });
      const csv = 'group,value\nA,1.5\nA,2\nA,2.5\nB,3\nB,3.5\nB,9\n', nm = 'zz-selftest-workspace.csv';
      try { if (!((await a.editor.data.dsList()) || []).some(x => x.name === nm)) await a.store.write('data/' + nm, csv); } catch (e) { ok('a made-up data set written', false, e.message); return R; }
      const set = await readSet(nm);
      ok('read back through the store', set && set.T.n === 6, set && set.T.n);
      ok('fingerprint of the stored bytes', set && set.stored === (await a.sha256(csv)), set && set.stored);
      const st = { group: 'group', value: 'value', subject: '', rule: { kind: 'tukey', k: 1.5 }, hand: [{ row: 1 }], test: { test: 'welch', compare: 'all', correct: 'holm' } };
      const C = compute(set.T, st);
      ok('groups found', C.order.join() === 'A,B', C.order);
      ok('hand exclusion counted', C.hand.has(1) && C.excluded.has(1), [...C.excluded]);
      ok('a result through the editor’s dpStats', C.results && C.results.all && C.results.all.rows.length === 1 && isFinite(C.results.all.rows[0].p), C.results && C.results.all && C.results.all.rows[0].p);
      const A = { log: [], head: null, versions: [{ values: { sha256: set.values } }] };
      await addEntry(A, 'note', 'one'); await addEntry(A, 'note', 'two');
      ok('log chain intact', (await chainCheck(A)) === 0, A.head);
      A.log[0].body = 'changed'; ok('a changed entry breaks the chain', (await chainCheck(A)) === 1);
      { const A2 = { log: [], head: null, versions: [{ values: { sha256: set.values } }] }, P = [];   // twenty entries fired at once, none awaited: one unbroken chain
        for (let i = 0; i < 20; i++) P.push(addEntry(A2, 'note', 'at once ' + i));
        await Promise.all(P);
        ok('twenty entries added without waiting form one unbroken chain', A2.log.length === 20 && new Set(A2.log.map(e => e.prev)).size === 20 && (await chainCheck(A2)) === 0, A2.log.map(e => String(e.prev).slice(0, 6))); }
      ok('the slug of a name with _', slug('a_b.csv') === 'a--b');
      ok('test copies named as the Tables tab names them', tcPath('a_b.csv', 2) === 'data/a-b.test-2.json', tcPath('a_b.csv', 2));
      const tc = { parent: { values: [['g', 'v'], ['A', '1'], ['B', '2']] }, edits: [{ row: 2, col: 1, old: '2', new: '9' }], rowsAdded: [['C', '3']] }, cc = copyCells(tc);
      ok('a test copy read as Tables reads it (row 0 = header, col = number)', cc.length === 4 && cc[2][1] === '9' && cc[3][0] === 'C', cc);
      ok('and written as Tables writes it', canon(cellsToFile(tc, cc).edits) === canon(tc.edits) && cellsToFile(tc, cc).rowsAdded.length === 1);
      try { await a.store.remove('data/' + nm); } catch (e) { /* left in place */ }
      // a data set name the store's paths refuse ("_", over 80 characters) is still opened, through the editor's own reader
      for (const odd of ['zz_self_test_ws.csv', 'zz-' + 'x'.repeat(88) + '.csv']) {
        try {
          if (!((await a.editor.data.dsList()) || []).some(x => x.name === odd)) await a.editor.data.dsWrite(odd, csv);
          const s3 = await readSet(odd);
          ok('read a data set named ' + odd.slice(0, 24) + '… (' + odd.length + ' characters)', s3 && s3.T.n === 6 && s3.how === 'bytes' && s3.stored === (await a.sha256(csv)), s3 && [s3.T.n, s3.how]);
          ok('its analysis path is a store path', !!a.store.where(anPath(odd)) && !!a.store.where(tcPath(odd, 1)), anPath(odd));
        } catch (e) { ok('read a data set named ' + odd.slice(0, 24) + '…', false, e.message); }
        try { await a.editor.data.dsDelete(odd); } catch (e) { /* left in place */ }
      }
      // with a --test server: every reference number of release/tests/tabs/data/ref.json (SciPy), so the check page compares them in any browser
      let REF = null, fx = null;
      let whyR = ''; try { REF = await a.testRef('data/ref.json', 'json'); fx = await a.testRef('data/fixture-made-up.csv', 'bytes'); } catch (e) { REF = null; whyR = e.message; } /* (the loader finds them in either layout) */
      if (!REF) { ok('reference numbers (tests/tabs/data/ref.json; needs a --test server)', false, whyR); return R; }   // never a silent skip
      const rn = 'zz-selftest-ref.csv';
      try { if (!((await a.editor.data.dsList()) || []).some(x => x.name === rn)) await a.store.write('data/' + rn, fx); } catch (e) { ok('the fixture written', false, e.message); return R; }
      const S2 = await readSet(rn);
      ok('SHA-256 of the file = hashlib', S2.stored === REF.sha256File, S2.stored);
      ok('SHA-256 of the values text = hashlib', S2.values === REF.sha256Values && canonText(S2.T) === REF.canon, S2.values);
      const near = (x, y, rel, abs) => x === y || (isFinite(x) && isFinite(y) && Math.abs(x - y) <= Math.max(abs || 0, rel * Math.abs(y)));
      let checked = 0; const bad = [];
      for (const c of REF.cases) for (const r of c.results) {
        const C2 = compute(S2.T, { group: 'group', value: 'value', subject: '', rule: c.rule, hand: c.hand.map(row => ({ row })), test: { test: r.test, compare: 'all', correct: r.correct } });
        checked++; if ([...C2.excluded].sort((x, y) => x - y).join() !== c.excluded.join()) bad.push([c.id, 'excluded']);
        for (const [mine, th] of [[C2.describeAll, c.describeAll], [C2.describeKept, c.describeKept]]) th.forEach((d, i) => { for (const k of ['n', 'mean', 'sd', 'sem', 'median', 'q1', 'q3', 'min', 'max']) { checked++; if (!near(mine[i][k], d[k], 1e-12, 1e-12)) bad.push([c.id, k, mine[i][k], d[k]]); } for (const j of [0, 1]) { checked++; if (!near(mine[i].ci[j], d.ci[j], 1e-10, 1e-12)) bad.push([c.id, 'ci']); } });
        for (const side of ['all', 'kept']) {
          const Rs = C2.results[side], E = r[side], tk = r.test === 'anova';
          if (E.overall) { checked++; if (!Rs.overall || !near(Rs.overall.stat, E.overall.stat, 1e-10) || !near(Rs.overall.p, E.overall.p, 1e-9, 1e-14)) bad.push([c.id, r.test, side, 'overall']); }
          if (r.test !== 'kruskal') for (const e of E.pairs) { const m = Rs.rows.find(x => x.a === e.a && x.b === e.b); checked += 2; if (!m || !near(m.p, e.p, tk ? 0 : 1e-9, tk ? 1e-7 : 1e-14) || !near(m.padj, e.padj, tk ? 0 : 1e-9, tk ? 1e-7 : 1e-14)) bad.push([c.id, r.test, side, e.a, e.b, m && m.p, e.p]); }
        }
      }
      ok('reference numbers equal SciPy (' + checked + ' compared)', !bad.length, bad.slice(0, 6));
      // the day build's numbers (ref-day.json, NumPy / SciPy): computed columns, Welch on a computed column, a table of one column per group; and the diff
      try {
        const g3 = f => a.testRef('data/' + f);   // (either layout; a file not served throws: the catch below fails the step with the reason)
        const RD = JSON.parse(await g3('ref-day.json')), wideTx = await g3('fixture-wide-made-up.csv'), corrTx = await g3('fixture-corrected-made-up.csv');
        const fb = []; let fn = 0;
        for (const f of RD.formulas) { const r = fColumn(fParse(f.formula, S2.T.head), S2.T, 'group'); f.values.forEach((v, i) => { fn++; const m = r.values[i]; if (v == null ? isFinite(m) : !near(m, v, 1e-12, 1e-12)) fb.push([f.formula, i + 1, m, v]); }); }
        ok('computed columns equal NumPy (' + fn + ' values, missing where NumPy has none)', !fb.length, fb.slice(0, 6));
        const Cl = compute(S2.T, { group: 'group', value: 'lv', subject: '', cols: [{ name: 'lv', formula: 'log10(value)' }], rule: null, hand: [], test: { test: 'welch', compare: 'all', correct: 'holm' } });
        ok('Welch on log10(value) equals SciPy', RD.welchOnLog10.every(e => { const m = Cl.results.all.rows.find(x => x.a === e.a && x.b === e.b); return m && near(m.p, e.p, 1e-9, 1e-14) && near(m.padj, e.padj, 1e-9, 1e-14); }), Cl.results.all.rows.map(x => x.p));
        const PW = a.editor.data.dtParse(wideTx), TW = a.editor.data.dtTable(PW.rows, PW.dec), sw = Object.assign({ rule: null, hand: [], test: { test: 'kruskal', compare: 'all', correct: 'holm' } }, wideState(TW));
        const Cw = compute(TW, sw), Cw2 = compute(TW, Object.assign({}, sw, { test: { test: 'welch', compare: 'all', correct: 'holm' } }));
        ok('one column per group: Kruskal–Wallis and Welch equal SciPy', Cw.order.join() === RD.wide.groups.join() && near(Cw.results.all.overall.p, RD.wide.kruskal.p, 1e-9, 1e-14) && RD.wide.welch.every(e => { const m = Cw2.results.all.rows.find(x => x.a === e.a && x.b === e.b); return m && near(m.p, e.p, 1e-9, 1e-14) && near(m.padj, e.padj, 1e-9, 1e-14); }), Cw.results.all.overall);
        const PC = a.editor.data.dtParse(corrTx), D = diffTables(S2.T, a.editor.data.dtTable(PC.rows, PC.dec), 'group');
        ok('the diff of the corrected fixture: 1 cell (row 2), row 20 removed, 1 row added', D.cells.length === 1 && D.cells[0].row === 2 && D.removed.join() === '20' && D.added.length === 1, { cells: D.cells, removed: D.removed, added: D.added });
        const Fe = t => { try { fParse(t, ['value']); return ''; } catch (e) { return e.message; } };
        ok('formulas refused in plain words (log, =, unknown names)', /ln \(natural log\) or log10/.test(Fe('log(value)')) && /write ==/.test(Fe('value = 1')) && /no column/.test(Fe('valu + 1')));
      } catch (e) { ok('the day build’s reference numbers', false, e.message); }
      // (item 43, phase 1) the reading and the summaries per unit against ref-reading.json (NumPy / SciPy: make-ref-reading.py), in any browser
      try {
        const RR = await a.testRef('data/ref-reading.json', 'json'), near2 = (x, y) => near(x, y, 1e-9, 1e-12);
        for (const name of ['fixture-weekly-made-up.csv', 'fixture-weekly-missing-made-up.csv']) {
          const tx = await a.testRef('data/' + name), P = a.editor.data.dtParse(tx), T = a.editor.data.dtTable(P.rows, P.dec), E = RR.sets[name], Rd = readRoles(T);
          ok(name + ': read as unit participant_id, group, time week, value outcome_score (date a calendar date, age a property)', Rd.unit === 'participant_id' && Rd.group === 'group' && Rd.time === 'week' && Rd.value === 'outcome_score' && Rd.calendar.join() === 'date' && Rd.covariates.join() === 'age', Rd);
          const bad = []; let n = 0;
          for (const k of ['mean', 'slope', 'last', 'change']) {
            const st = { group: 'group', value: 'outcome_score', subject: 'participant_id', rule: null, hand: [], roles: { time: 'week', summary: k }, test: { test: 'welch', compare: 'all', correct: 'holm' } }, C = compute(T, st);
            const U = Object.fromEntries(unitSummaries(T, st, C.rows, k).rows.map(x => [x.subj, x.value]));
            for (const pp of Object.keys(E.summaries[k])) { n++; if (!near2(U[pp], E.summaries[k][pp])) bad.push([k, pp]); }
            n++; if (Object.keys(U).length !== Object.keys(E.summaries[k]).length || !near2(C.results.all.rows[0].p, E.tests[k].welch)) bad.push([k, 'welch', C.results.all.rows[0].p, E.tests[k].welch]);
          }
          ok(name + ': the four summaries per participant and Welch’s t test on each = NumPy / SciPy (' + n + ' numbers)', !bad.length, bad.slice(0, 6));
        }
      } catch (e) { ok('the reading’s reference numbers (ref-reading.json)', false, e.message); }
      // (2026-11-30) effect sizes, the assumption checks, Friedman's test and survival rows against ref-effects.json (SciPy / NumPy: make-ref-effects.py)
      try {
        const RE = await a.testRef('data/ref-effects.json', 'json'), nr = (x, y, rel) => near(x, y, rel || 1e-9, 1e-12), bad = []; let n = 0;
        const tab = async name => { const tx = await a.testRef('data/' + name), P = a.editor.data.dtParse(tx); return a.editor.data.dtTable(P.rows, P.dec); };
        const chk = (what, x, y, rel) => { n++; if (!nr(x, y, rel)) bad.push([what, x, y]); };
        for (const c of RE.shapiro) { const r = shapiroWilk(c.x); chk('Shapiro–Wilk W n=' + c.n, r.W, c.W, 1e-6); chk('Shapiro–Wilk p n=' + c.n, r.p, c.p, 1e-4); }
        for (const c of RE.brownForsythe) { const r = brownForsythe(c.groups); chk('Brown–Forsythe F', r.stat, c.stat); chk('Brown–Forsythe p', r.p, c.p); }
        { const r = friedman(RE.friedmanTies.blocks); chk('Friedman with ties', r.stat, RE.friedmanTies.stat); chk('Friedman with ties p', r.p, RE.friedmanTies.p); }
        const run = (T, st, test, extra) => compute(T, Object.assign({ rule: null, hand: [], test: Object.assign({ compare: 'all', correct: 'holm' }, { test }) }, st, extra || {}));
        { const E = RE.sets['fixture-effects-two-made-up.csv'], T = await tab('fixture-effects-two-made-up.csv'), Rd = readRoles(T);
          ok('lifespan_days is read as the value, not as a time', Rd.value === 'lifespan_days' && !Rd.time && Rd.group === 'strain', Rd);
          for (const k of ['welch', 'student']) { const r = run(T, { group: 'strain', value: 'lifespan_days', subject: '' }, k).results.kept.rows[0], e = E.tests[k]; chk(k + ' t', r.stat, e.stat); chk(k + ' df', r.df, e.df); chk(k + ' diff', r.diff, e.diff); chk(k + ' ci low', r.ci[0], e.ci[0]); chk(k + ' ci high', r.ci[1], e.ci[1]); chk(k + ' Hedges g', r.es.v, e.g); }
          const C = run(T, { group: 'strain', value: 'lifespan_days', subject: '' }, 'welch'), K = C.results.kept.checks;
          K.normal.forEach((x, i) => { chk('Shapiro W ' + x.name, x.W, E.shapiro[i].W, 1e-6); chk('Shapiro p ' + x.name, x.p, E.shapiro[i].p, 1e-4); }); chk('Brown–Forsythe', K.spread.p, E.bf.p);
          const m = run(T, { group: 'strain', value: 'lifespan_days', subject: '' }, 'mannwhitney').results.kept.rows[0]; chk('U', m.stat, E.tests.mannwhitney.U); chk('Mann–Whitney p', m.p, E.tests.mannwhitney.p); chk('rank-biserial', m.es.v, E.tests.mannwhitney.r); }
        { const E = RE.sets['fixture-effects-four-made-up.csv'], T = await tab('fixture-effects-four-made-up.csv'), st = { group: 'treatment', value: 'body_length_um', subject: '' };
          const C = run(T, st, 'anova'), o = C.results.kept.overall; chk('F', o.stat, E.anova.F); chk('ANOVA p', o.p, E.anova.p); chk('η²', o.es.v, E.anova.eta2);
          for (const e of E.tukey) { const r = C.results.kept.rows.find(x => x.a === e.a && x.b === e.b); chk('Tukey diff', r.diff, e.diff); chk('Tukey p', r.p, e.p, 1e-6); chk('Tukey ci', r.ci[0], e.ci[0], 1e-6); chk('Tukey ci', r.ci[1], e.ci[1], 1e-6); }
          const Cw = run(T, st, 'welch'); for (const e of E.tukey) { const r = Cw.results.kept.rows.find(x => x.a === e.a && x.b === e.b); chk('Welch g ' + e.a + e.b, r.es.v, e.welch.g); chk('Welch ci', r.ci[0], e.welch.ci[0]); }
          C.results.kept.checks.normal.forEach((x, i) => { chk('Shapiro W', x.W, E.shapiro[i].W, 1e-6); chk('Shapiro p', x.p, E.shapiro[i].p, 1e-4); }); chk('Brown–Forsythe 4 groups', C.results.kept.checks.spread.stat, E.bf.stat); }
        { const E = RE.sets['fixture-effects-paired-made-up.csv'], T = await tab('fixture-effects-paired-made-up.csv'), st = { group: 'condition', value: 'weight_g', subject: 'mouse' };
          const r = run(T, st, 'paired').results.kept; chk('paired t', r.rows[0].stat, E.paired.stat); chk('paired ci', r.rows[0].ci[0], E.paired.ci[0]); chk('paired ci', r.rows[0].ci[1], E.paired.ci[1]); chk('d_z', r.rows[0].es.v, E.paired.dz); chk('Shapiro of the differences', r.checks.normal[0].W, E.shapiroDiff.W, 1e-6);
          const w = run(T, st, 'wilcoxon').results.kept.rows[0]; chk('Wilcoxon p', w.p, E.wilcoxon.p); chk('matched rank-biserial', w.es.v, E.wilcoxon.r); }
        { const E = RE.sets['fixture-effects-friedman-made-up.csv'], T = await tab('fixture-effects-friedman-made-up.csv'), r = run(T, { group: 'condition', value: 'weight_g', subject: 'mouse' }, 'friedman').results.kept;
          chk('Friedman χ²', r.overall.stat, E.friedman.stat); chk('Friedman p', r.overall.p, E.friedman.p); chk('Kendall’s W', r.overall.es.v, E.friedman.W);
          for (const e of E.pairs) { const m = r.rows.find(x => x.a === e.a && x.b === e.b); chk('Wilcoxon pair p', m.p, e.p); chk('Holm', m.padj, e.holm); chk('pair r', m.es.v, e.r); } }
        { const E = RE.sets['fixture-effects-survival-made-up.csv'], T = await tab('fixture-effects-survival-made-up.csv'), Rd = readRoles(T), st = { group: 'condition', value: 'day', subject: '', roles: rolesOf(Rd, { group: 'condition', value: 'day' }, 'reading') };
          ok('survival rows: event dead, time day, plate the cluster (not the unit)', Rd.event === 'dead' && Rd.ttime === 'day' && Rd.value === 'day' && !Rd.unit && Rd.cluster === 'plate' && Rd.group === 'condition', Rd);
          const C = run(T, st, 'logrank'), r = C.results.kept; chk('log-rank χ²', r.rows[0].stat, E.logrank.chi2); chk('log-rank p', r.rows[0].p, E.logrank.p);
          C.km.kept.forEach((k, i) => { const e = E.km[i]; n++; if (k.n !== e.n || k.deaths !== e.deaths || k.censored !== e.censored || k.median !== e.median || k.lo !== e.lo || k.hi !== e.hi) bad.push(['median survival', k, e]); });
          ok('the methods say that the animals of 6 plates were pooled', /of 6 plates were pooled within each group/.test(r.methods), r.methods); }
        { const P = a.editor.data.dtParse('day,plate,condition,dead,censored,censored_end\n1,p1,a,0,0,0\n2,p1,a,1,0,0\n3,p1,a,1,1,0\n1,p2,b,0,0,0\n2,p2,b,1,0,0\n3,p2,b,0,0,1\n'), Rc = readRoles(a.editor.data.dtTable(P.rows, P.dec));
          ok('a scoring sheet’s count table (dead, censored, censored_end per day and plate) is not read as survival rows', !Rc.event && !Rc.ttime, Rc); }
        ok('effect sizes, checks, Friedman and survival = SciPy / NumPy (' + n + ' numbers)', !bad.length, bad.slice(0, 6));
      } catch (e) { ok('the reference numbers of ref-effects.json', false, e.message); }
      // (2026-12-01) counts, two measurements and the time course over unit means against ref-relations.json (SciPy / NumPy: make-ref-relations.py)
      try {
        const RL = await a.testRef('data/ref-relations.json', 'json'), bad = []; let n = 0;
        const chk = (what, x, y, rel) => { n++; if (!near(x, y, rel || 1e-9, 1e-12)) bad.push([what, x, y]); };
        const tab = async name => { const tx = await a.testRef('data/' + name), P = a.editor.data.dtParse(tx); return a.editor.data.dtTable(P.rows, P.dec); };
        const opened = T => firstState(T);
        for (const c of RL.fisher) { const r = fisher2(c.t); chk('Fisher p ' + JSON.stringify(c.t), r.p, c.p); n++; if (!(c.or === 'inf' ? r.or === Infinity : c.or == null ? !isFinite(r.or) : near(r.or, c.or, 1e-12, 0))) bad.push(['Fisher odds ratio', c.t, r.or, c.or]); }
        for (const c of RL.chi2) { const r = chiSquare(c.t); chk('chi-square', r.stat, c.stat); chk('chi-square p', r.p, c.p); chk('Cramér’s V', r.V, c.cramerV); n++; if (r.df !== c.df) bad.push(['df', c.t, r.df, c.df]); }
        const want = { 'fixture-counts-rows-made-up.csv': { row: 'strain', col: 'phenotype', count: '', wcols: '' }, 'fixture-counts-dead-made-up.csv': { row: 'condition', col: 'dead', count: '', wcols: '' },
          'fixture-counts-wide-made-up.csv': { row: 'condition', col: '', count: '', wcols: 'alive,dead' }, 'fixture-counts-long-made-up.csv': { row: 'genotype', col: 'phenotype', count: 'count', wcols: '' } };
        for (const name of Object.keys(want)) {
          const E = RL.sets[name], T = await tab(name), st = opened(T), xt = xtOf(T, st), w = want[name];
          ok(name + ': read as counts (' + (w.wcols ? w.row + ' with ' + w.wcols : w.row + ' × ' + w.col + (w.count ? ' in ' + w.count : '')) + ')', !!xt && xt.row === w.row && (xt.col || '') === w.col && (xt.count || '') === w.count && (xt.wcols || []).join() === w.wcols && !xyOf(T, st), xt);
          if (!xt) continue;
          const R = xtStats(T, xt, null); n++; if (JSON.stringify(R.X.t) !== JSON.stringify(E.table) || R.X.R.join() !== E.rows.join() || R.X.K.join() !== E.cols.join()) bad.push([name, 'table', R.X.t, E.table]);
          chk(name + ' χ²', R.chi.stat, E.chi2.stat); chk(name + ' p', R.chi.p, E.chi2.p); chk(name + ' V', R.chi.V, E.cramerV); n++; if (R.chi.df !== E.chi2.df) bad.push([name, 'df']);
          E.chi2.expected.forEach((row, i) => row.forEach((v, j) => chk(name + ' expected', R.chi.E[i][j], v, 1e-12)));
          if (E.fisher) { n++; if (R.X.K[R.ev] !== E.event) bad.push([name, 'event', R.X.K[R.ev], E.event]); chk(name + ' Fisher p', R.two.fisher.p, E.fisher.p); chk(name + ' risk difference', R.two.rd, E.riskDiff, 1e-12); chk(name + ' risk', R.two.risk[0], E.risk[0], 1e-12); chk(name + ' risk', R.two.risk[1], E.risk[1], 1e-12);
            chk(name + ' odds ratio', R.two.or.v, E.oddsRatio.v, 1e-12); chk(name + ' OR ci', R.two.or.ci[0], E.oddsRatio.ci[0]); chk(name + ' OR ci', R.two.or.ci[1], E.oddsRatio.ci[1]);
            chk(name + ' relative risk', R.two.rr.v, E.relativeRisk.v, 1e-12); chk(name + ' RR ci', R.two.rr.ci[0], E.relativeRisk.ci[0]); chk(name + ' RR ci', R.two.rr.ci[1], E.relativeRisk.ci[1]); }
        }
        const xyChk = (what, R, E, P, at) => { n++; if (R.n !== E.n) bad.push([what, 'n', R.n, E.n]); chk(what + ' r', R.pearson.r, E.pearson.r); chk(what + ' r p', R.pearson.p, E.pearson.p); chk(what + ' r ci', R.pearson.ci[0], E.pearson.ci[0]); chk(what + ' r ci', R.pearson.ci[1], E.pearson.ci[1]);
          chk(what + ' ρ', R.spearman.rho, E.spearman.rho); chk(what + ' ρ p', R.spearman.p, E.spearman.p); for (const k of ['slope', 'intercept', 'seSlope', 'seIntercept', 'r2', 'p']) chk(what + ' ' + k, R.lin[k], E.linreg[k]); chk(what + ' slope ci', R.lin.slopeCi[0], E.linreg.slopeCi[0]); chk(what + ' slope ci', R.lin.slopeCi[1], E.linreg.slopeCi[1]);
          const b = ED().stats.STATS.linreg(P.x, P.y).band(E.bandAt); E.band.forEach((q, i) => { chk(what + ' band', b[i][0], q[0]); chk(what + ' band', b[i][1], q[1]); }); };
        { const name = 'fixture-xy-units-made-up.csv', E = RL.sets[name], T = await tab(name), st = opened(T), xy = xyOf(T, st);
          ok(name + ': two measurements read (x body_length_um, y speed_um_s), one point per animal_id', !!xy && xy.x === 'body_length_um' && xy.y === 'speed_um_s' && st.subject === 'animal_id' && !xtOf(T, st), [xy, st.subject]);
          if (xy) { const P = xyPoints(T, st, xy, null); n++; if (!P.perUnit || P.units !== 20 || P.rows !== 60) bad.push(['units', P.units, P.rows]); xyChk('per animal', xyStats(P), E.units, P);
            const Pr = xyPoints(T, st, Object.assign({}, xy, { points: 'rows' }), null); xyChk('every row', xyStats(Pr), E.rows, Pr); } }
        { const name = 'fixture-xy-plain-made-up.csv', E = RL.sets[name], T = await tab(name), st = opened(T), xy = xyOf(T, st);
          ok(name + ': two measurements read beside the groups (x body_length_um, y pumping_per_min)', !!xy && xy.x === 'body_length_um' && xy.y === 'pumping_per_min' && st.group === 'strain', [xy, st.group, st.value]);
          if (xy) { const P = xyPoints(T, st, xy, null); xyChk('all worms', xyStats(P), E.all, P); const P2 = xyPoints(T, st, Object.assign({}, xy, { only: 'N2' }), null); xyChk('N2 only', xyStats(P2), E.N2, P2); } }
        { const name = 'fixture-timecourse-dup-made-up.csv', E = RL.sets[name], T = await tab(name), st = opened(T), C = compute(T, st), tc = T.cols.find(c => c.name === 'week');
          const U = unitTimeRows(C.rows.map(r => [tc.num[r.row - 1], r.value, r.group, String(r.subj)])), D = ED().stats.STATS.describe;
          for (const g of Object.keys(E)) for (const e of E[g]) { const d = D(U.filter(q => q[2] === g && q[0] === e.week).map(q => q[1])); n++; if (d.n !== e.n) bad.push(['time course n', g, e.week, d.n]); chk('time course mean', d.mean, e.mean); chk('time course SD', d.sd, e.sd); chk('time course SEM', d.sem, e.sem); chk('time course CI', d.ci[1] - d.mean, e.ci); } }
        for (const name of ['fixture-made-up.csv', 'fixture-effects-two-made-up.csv', 'fixture-effects-four-made-up.csv', 'fixture-effects-paired-made-up.csv', 'fixture-effects-friedman-made-up.csv', 'fixture-effects-survival-made-up.csv', 'fixture-weekly-made-up.csv', 'fixture-paired-made-up.csv']) {
          const T = await tab(name), st = opened(T); ok(name + ': read as neither counts nor two measurements (the panels stay away)', !xtOf(T, st) && !xyOf(T, st), [xtOf(T, st), xyOf(T, st)]); }
        { const L = ['speed_um_s', 'pumping_per_min', 'body_length_um', 'lifespan_days', 'growth_mm_day', 'dose_mg_kg'].map(axisLabel);
          ok('axis labels of a unit per unit: speed (µm/s), pumping (per min); the others as before', L.join('|') === 'speed (µm/s)|pumping (per min)|body length (µm)|lifespan (days)|growth (mm/day)|dose mg (kg)', L); }
        for (const name of ['fixture-repeated-made-up.csv', 'fixture-rownumber-made-up.csv', 'fixture-onerow-made-up.csv', 'fixture-weekly-missing-made-up.csv', 'fixture-wide-made-up.csv', 'fixture-corrected-made-up.csv']) {
          const T = await tab(name), st = opened(T); ok(name + ': read as neither counts nor two measurements', !xtOf(T, st) && !xyOf(T, st), [xtOf(T, st), xyOf(T, st)]); }
        ok('counts, Fisher, chi-square, correlation, regression and the time course over units = SciPy / NumPy (' + n + ' numbers)', !bad.length, bad.slice(0, 6));
      } catch (e) { ok('the reference numbers of ref-relations.json', false, e.message + ' ' + (e.stack || '').split('\n')[1]); }
      // (item 78) a signal over an axis: the reading on made-up traces (and on every other made-up table: no false trace), the peaks against
      // ref-analytical.json (scipy.signal.find_peaks with prominence: make-ref-analytical.py), the plot definition and its caption
      try {
        const RA = await a.testRef('data/ref-analytical.json', 'json'), bad = []; let n = 0;
        const tab = async name => { const tx = await a.testRef('data/' + name), P = a.editor.data.dtParse(tx); return a.editor.data.dtTable(P.rows, P.dec); };
        const Tc = await tab(RA.chromatogram.set), Tf = await tab(RA.ftir.set), Tl = await tab(RA.long.set), sc = firstState(Tc), sf = firstState(Tf), sl = firstState(Tl);
        const rc = traceOf(Tc, sc), rf = traceOf(Tf, sf), rl = traceOf(Tl, sl);
        ok('item 78: a chromatogram (one column per sample) read as a trace: x retention_time_min (by its name), 3 samples, B_pct a second axis; x low to high; no two measurements read', !!rc && rc.form === 'wide' && rc.x === 'retention_time_min' && rc.ys.join() === 'sample_a,sample_b,sample_c' && rc.grad === 'B_pct' && rc.sure && !rc.ask && !rc.xrev && !xyOf(Tc, sc), rc);
        ok('…the sentence: “A trace: 3 samples (sample_a, sample_b, sample_c) over retention_time_min, with B_pct as a second axis (a gradient).”', !!rc && traceSentence(rc) === 'A trace: 3 samples (sample_a, sample_b, sample_c) over retention_time_min, with B_pct as a second axis (a gradient).', rc && traceSentence(rc));
        ok('an FTIR-like trace: x wavenumber_cm-1 (falling), 2 samples, drawn from high to low as is usual for wavenumbers; the label Wavenumber (cm⁻¹)', !!rf && rf.axis === 'wavenumber' && rf.xrev && rf.dir === -1 && rf.ys.length === 2 && !rf.grad, rf);
        ok('the long form (time_s, intensity, run): 2 samples in run, the signal intensity', !!rl && rl.form === 'long' && rl.x === 'time_s' && rl.y === 'intensity' && rl.sample === 'run' && rl.samples.join() === 'run_1,run_2' && rl.sure, rl);
        { const mk = (rowsN, name) => { const L = [name + ',signal_1,signal_2']; for (let i = 0; i < rowsN; i++) L.push((i * 0.3).toFixed(1) + ',' + ((i * 7) % 11 + 0.5) + ',' + ((i * 5) % 13 + 0.25)); const P = a.editor.data.dtParse(L.join('\n') + '\n'); return a.editor.data.dtTable(P.rows, P.dec); };
          const T60 = mk(60, 'position'), T30 = mk(30, 'position'), r60 = traceOf(T60, firstState(T60)), r30 = readTrace(T30), r30n = readTrace(mk(30, 'wavelength_nm'));
          ok('an x told from its values only (position runs one way, 60 distinct values): read, but asked; 30 rows are too few without a name; with a name (wavelength_nm) 30 rows are read', !!r60 && r60.ask && !r60.sure && r60.x === 'position' && !r30 && !!r30n && r30n.axis === 'wavelength', [r60, r30, r30n]);
          const so = Object.assign({}, firstState(T60), { trace: { off: true } }), sy = Object.assign({}, firstState(T60), { trace: { yes: true } });
          ok('…answered No: no trace (and the two measurements come back); answered Yes: not asked again', !traceOf(T60, so) && !!xyOf(T60, so) && !traceOf(T60, sy).ask, [traceOf(T60, so), xyOf(T60, so)]); }
        { const L = {}; for (const nm of ['fixture-made-up.csv', 'fixture-wide-made-up.csv', 'fixture-repeated-made-up.csv', 'fixture-weekly-made-up.csv', 'fixture-weekly-missing-made-up.csv', 'fixture-paired-made-up.csv', 'fixture-effects-two-made-up.csv', 'fixture-effects-four-made-up.csv', 'fixture-effects-paired-made-up.csv', 'fixture-effects-friedman-made-up.csv', 'fixture-effects-survival-made-up.csv', 'fixture-counts-rows-made-up.csv', 'fixture-counts-dead-made-up.csv', 'fixture-counts-wide-made-up.csv', 'fixture-counts-long-made-up.csv', 'fixture-xy-units-made-up.csv', 'fixture-xy-plain-made-up.csv', 'fixture-timecourse-dup-made-up.csv', 'fixture-trials-made-up.csv', 'fixture-cluster-made-up.csv', 'fixture-likert-made-up.csv', 'fixture-tte-made-up.csv', 'fixture-slips-made-up.csv', 'fixture-clean-made-up.csv']) { const T = await tab(nm); if (readTrace(T)) L[nm] = readTrace(T); }
          ok('no false trace on the 24 other made-up tables of the workspace', !Object.keys(L).length, L); }
        const cmpPeaks = (what, got, want) => { n++; if (got.length !== want.length) { bad.push([what, 'count', got.length, want.length]); return; } want.forEach((w, k) => { const g = got[k]; n += 3; if (g.x !== w.x || g.height !== w.height || !near(g.prom, w.prom, 1e-12, 1e-12)) bad.push([what, k, g, w]); }); };
        for (const [E, T, st] of [[RA.chromatogram, Tc, sc], [RA.ftir, Tf, sf], [RA.long, Tl, sl]]) {
          const tr = traceOf(T, Object.assign({}, st, { trace: { prom: String(E.prominence) } })), P = tracePeaks(T, tr, null);
          for (const name of Object.keys(E.samples)) { const s = P.find(x => x.name === name); cmpPeaks(E.set + ' ' + name, s ? s.peaks : [], E.samples[name]); }
        }
        for (const c of RA.direct) { const g = trPeaks(c.y, c.prominence); n++; if (g.map(q => q.i).join() !== c.i.join() || g.some((q, k) => !near(q.prom, c.prom[k], 1e-12, 1e-12))) bad.push(['direct', c.y, c.prominence, g, c.i]); }
        ok('item 78: the peaks (x, height, prominence) of 7 samples and ' + RA.direct.length + ' direct cases = scipy.signal.find_peaks with the same prominence (' + n + ' checks)', !bad.length, bad.slice(0, 4));
        const s2 = Object.assign({}, sc, { trace: { prom: '50', layout: 'stack', marks: '3.25: caffeine\n7.4' } }), C2 = compute(Tc, s2), pp = traceProps(s2, C2, {});
        const o = Object.assign({}, DEF.dplot, pp, { type: 'dplot', id: 'st78' }), D = dpData(o), L2 = dpLayout(o);
        ok('the plot definition: the editor’s kind trace, the long form (4,503 rows: 3 samples × 1,501), B_pct on the second axis, stacked, peaks at 50, two markers; the editor draws 3 lines and finds the same 18 peaks', o.kind === 'trace' && D.groups.length === 3 && D.groups.every(g => g.x.length === 1501) && o.colGrad === 'B_pct' && !!D.grad && o.layout === 'stack' && o.peakProm === '50' && trMarks(o).length === 2 && L2.peaks.reduce((t, p) => t + p.length, 0) === 18 && /data-trace-grad/.test(drawDplot(o)) && (drawDplot(o).match(/data-peak=/g) || []).length === 18 && dpStats(o) === null, [o.kind, D.groups.length, L2.peaks.map(p => p.length)]);
        const cap = traceCaption(s2, C2, o), capF = traceCaption(sf, compute(Tf, sf), Object.assign({}, DEF.dplot, traceProps(sf, compute(Tf, sf), {})));
        ok('…its caption says the layout and its offset, the peak rule, the second axis and the markers; the FTIR caption says the axis runs from high to low, as is usual for wavenumbers', /^Lines: 3 traces \(sample_a, sample_b, sample_c\) over retention_time_min; stacked: each trace drawn [0-9.]+ higher than the one before/.test(cap) && /prominence of at least 50 \(the rule of SciPy’s find_peaks\)/.test(cap) && /dashed: B_pct on the right axis/.test(cap) && /2 markers at 3\.25 \(caffeine\), 7\.4/.test(cap) && /the x axis runs from high to low, as is usual for wavenumbers\.$/.test(capF), [cap, capF]);
      } catch (e) { ok('item 78 (ref-analytical.json)', false, e.message + ' ' + (e.stack || '').split('\n')[1]); }
      // (item 78, slice 2) the calibration curve: calFit (the editor's one computation) against ref-calibration.json (scipy.stats.linregress, numpy.polyfit,
      // numpy.std; make-ref-calibration.py) and NIST's certified Norris values; the workspace's offer, its plot definition and caption, the editor's drawing
      try {
        const RC = await a.testRef('data/ref-calibration.json', 'json'), bad = []; let n = 0;
        const tab = async name => { const tx = await a.testRef('data/' + name), P = a.editor.data.dtParse(tx); return a.editor.data.dtTable(P.rows, P.dec); };
        const KEYS = ['n', 'k', 'nBlank', 'slope', 'intercept', 'seSlope', 'seIntercept', 'r2', 'sres', 'sdBlank', 'lod', 'loq'];
        const cmp = (what, F, R) => { for (const k of KEYS) { if (!(k in R)) continue; n++; const w = R[k], g = F[k]; if (w == null ? isFinite(g) : !near(g, w, 1e-9, 1e-12)) bad.push([what, k, g, w]); } };
        const Tm = await tab(RC.madeUp.set), Tn = await tab(RC.norris.set), col = (T, nm) => T.cols.find(c => c.name === nm).num;
        for (const sig of ['resid', 'blank']) cmp('made-up ' + sig, calFit(col(Tm, RC.madeUp.x), col(Tm, RC.madeUp.y), sig), RC.madeUp[sig]);
        const Fn = calFit(col(Tn, RC.norris.x), col(Tn, RC.norris.y), 'resid'); cmp('Norris', Fn, RC.norris.resid);
        const Z = RC.norris.certified; for (const [k, w] of [['slope', Z.B1], ['intercept', Z.B0], ['seSlope', Z.sdB1], ['seIntercept', Z.sdB0], ['sres', Z.residualSD], ['r2', Z.R2]]) { n++; if (!near(Fn[k], w, 1e-10, 1e-13)) bad.push(['Norris certified', k, Fn[k], w]); }
        for (const c of RC.direct) { const F = calFit(c.x, c.y, c.sig); if (c.slope == null) { n++; if (isFinite(F.slope) || isFinite(F.lod) || !F.why) bad.push([c.name, F]); continue; } cmp(c.name, F, c); n++; if ((c.lod == null) !== !!F.why) bad.push([c.name, 'why', F.why]); }
        ok('item 78, slice 2: the calibration line, residual SD, SD of the blanks, LOD = 3.3 σ / S and LOQ = 10 σ / S = SciPy / NumPy on 2 tables and ' + RC.direct.length + ' direct cases, and NIST’s certified Norris values (' + n + ' checks)', !bad.length, bad.slice(0, 4));
        { const L = []; for (const nm of ['fixture-made-up.csv', 'fixture-wide-made-up.csv', 'fixture-repeated-made-up.csv', 'fixture-weekly-made-up.csv', 'fixture-paired-made-up.csv', 'fixture-effects-two-made-up.csv', 'fixture-effects-four-made-up.csv', 'fixture-effects-friedman-made-up.csv', 'fixture-effects-survival-made-up.csv', 'fixture-counts-rows-made-up.csv', 'fixture-counts-wide-made-up.csv', 'fixture-counts-long-made-up.csv', 'fixture-xy-units-made-up.csv', 'fixture-xy-plain-made-up.csv', 'fixture-trials-made-up.csv', 'fixture-likert-made-up.csv', 'fixture-tte-made-up.csv', 'fixture-clean-made-up.csv', 'fixture-chromatogram-made-up.csv', 'fixture-ftir-made-up.csv', 'fixture-trace-long-made-up.csv', RC.norris.set]) { const T = await tab(nm); if (readCal(T)) L.push(nm); }
          ok('…no other made-up table (nor the Norris table, columns x and y) is read as a concentration and a signal', !L.length, L); }
        const sm = firstState(Tm), xy = xyOf(Tm, sm);
        ok('…the made-up calibration is read as two measurements and offered as a calibration by its names (conc_ng_ml, peak_area); not on until the user says so', !!xy && xy.x === 'conc_ng_ml' && xy.y === 'peak_area' && calLooks(xy) && !calOf(Tm, sm) && !calLooks({ x: 'body_length_um', y: 'age_days' }), xy);
        const s1 = Object.assign({}, sm, { cal: { on: true, sig: 'resid' } }), C1 = compute(Tm, s1), cal = calOf(Tm, s1), pp = calProps(s1, C1, {});
        const o = Object.assign({}, DEF.dplot, pp, { type: 'dplot', id: 'cb78' }), D = dpData(o), svg = drawDplot(o), cap = calCaption(s1, C1);
        ok('…the plot definition: the editor’s kind calib, 18 points, σ = the residual SD; the editor draws the line, the 18 points, LOD and LOQ at the reference values; no test', !!cal && o.kind === 'calib' && o.lim === 'resid' && D.x.length === 18 && near(D.fit.lod, RC.madeUp.resid.lod, 1e-9, 0) && near(D.fit.loq, RC.madeUp.resid.loq, 1e-9, 0) && (svg.match(/data-calib-lim=/g) || []).length === 2 && /data-calib-line/.test(svg) && /data-calib-points="18"/.test(svg) && dpStats(o) === null, [o.kind, o.lim, D.x.length, D.fit]);
        { const t = cbPanel(o, D).textContent; ok('…the editor’s side panel lists the slope, the residual SD, LOD and LOQ (4 digits) and says what σ and S are and that the limits are estimates', /LOD = 3\.3 σ \/ S0\.3101/.test(t) && /LOQ = 10 σ \/ S0\.9397/.test(t) && /residual SD79\.41/.test(t) && /σ = the residual standard deviation of the line \(n − 2 degrees of freedom\)/.test(t) && /confirmed by analyzing samples at or near the limits/.test(t), t.slice(0, 400)); }
        ok('…its caption names the rule, σ and S, and says the limits are estimates', /^Dots: each standard \(every row, n = 18\); line: the least-squares fit over the range of the standards; dashed: LOD = 3\.3 σ \/ S = 0\.3101 and LOQ = 10 σ \/ S = 0\.9397 \(ICH Q2\(R2\); σ = the residual SD of the line, S = the slope\); estimates, to be confirmed with samples near the limits\.$/.test(cap), cap);
        const s2 = Object.assign({}, sm, { cal: { on: true, sig: 'blank' } }), o2 = Object.assign({}, DEF.dplot, calProps(s2, compute(Tm, s2), {}), { type: 'dplot', id: 'cb78b' });
        ok('…σ from the 3 blanks: the limits = the reference (SD of the blanks ' + RC.madeUp.blank.sdBlank.toPrecision(4) + ')', o2.lim === 'blank' && near(dpData(o2).fit.lod, RC.madeUp.blank.lod, 1e-9, 0) && near(dpData(o2).fit.loq, RC.madeUp.blank.loq, 1e-9, 0), dpData(o2).fit);
        const fall = Object.assign({}, DEF.dplot, { type: 'dplot', id: 'cb78c', kind: 'calib', table: 'c\ts\n0\t10.2\n1\t8.1\n2\t5.9\n3\t4.2\n4\t1.8', colX: 'c', colY: 's', lim: 'resid' });
        ok('…a falling line: no LOD or LOQ, and the plot says why', !isFinite(dpData(fall).fit.lod) && /LOD and LOQ not shown: the slope is not above 0/.test(drawDplot(fall)), dpData(fall).fit);
      } catch (e) { ok('item 78, slice 2 (ref-calibration.json)', false, e.message + ' ' + (e.stack || '').split('\n')[1]); }
      // (item 78, slice 3) stick spectra, the mirror plot and the heat map of a matrix: the reading on made-up tables (and no false reading on every other
      // made-up table), the editor's numbers against ref-spectra.json (NumPy, matplotlib's color rule written out: make-ref-spectra.py), the plot
      // definitions the workspace makes, the editor's drawing and the legend texts
      try {
        const RS = await a.testRef('data/ref-spectra.json', 'json'), bad = []; let n = 0;
        const txt = async name => a.testRef('data/' + name), tab = async name => { const P = a.editor.data.dtParse(await txt(name)); return a.editor.data.dtTable(P.rows, P.dec); };
        const Tw = await tab(RS.msWide.set), Tl = await tab(RS.msLong.set), Tg = await tab(RS.gcims.set), sw = firstState(Tw), sl = firstState(Tl), sg = firstState(Tg);
        const pw = specOf(Tw, sw), pl = specOf(Tl, sl), mg = matOf(Tg, sg);
        ok('item 78, slice 3: a made-up peak list (mz, measured, library) read as a mass spectrum by the name mz: 2 spectra, a mirror plot, 5 labels, relative; no trace, two measurements, matrix or one column per group', !!pw && pw.form === 'wide' && pw.x === 'mz' && pw.samples.join() === 'measured,library' && pw.mirror && pw.top === 'measured' && pw.bot === 'library' && pw.labN === 5 && pw.rel === 'rel' && !traceOf(Tw, sw) && !xyOf(Tw, sw) && !matOf(Tw, sw) && sw.shape !== 'wide', pw);
        ok('…the long form (m/z, intensity, spectrum): 3 spectra; one drawn (no mirror plot by default with 3), the first in the file', !!pl && pl.form === 'long' && pl.samples.join() === 'sample_1,sample_2,reference' && !pl.mirror && pl.top === 'sample_1' && !traceOf(Tl, sl), pl);
        ok('a made-up GC-IMS-shaped matrix read as a matrix: 40 rows (retention_time_s) × 60 columns (headers 7 to 9.95), 7 cells missing; not a trace, not one column per group', !!mg && mg.rows === 40 && mg.cols === 60 && mg.rowName === 'retention_time_s' && mg.missing === 7 && mg.hlo === 7 && mg.hhi === 9.95 && !traceOf(Tg, sg) && !specOf(Tg, sg) && !xyOf(Tg, sg) && sg.shape !== 'wide', mg);
        { const so = Object.assign({}, sw, { spec: { off: true } }), mo = Object.assign({}, sg, { mat: { off: true } });
          ok('…answered “Not a mass spectrum” / “Not a matrix”: no spectrum, no matrix (the matrix then reads as the trace it also is)', !specOf(Tw, so) && !matOf(Tg, mo) && !!traceOf(Tg, mo), [specOf(Tw, so), traceOf(Tg, mo) && traceOf(Tg, mo).x]); }
        { const L = {}; for (const nm of ['fixture-made-up.csv', 'fixture-wide-made-up.csv', 'fixture-repeated-made-up.csv', 'fixture-weekly-made-up.csv', 'fixture-weekly-missing-made-up.csv', 'fixture-paired-made-up.csv', 'fixture-effects-two-made-up.csv', 'fixture-effects-four-made-up.csv', 'fixture-effects-paired-made-up.csv', 'fixture-effects-friedman-made-up.csv', 'fixture-effects-survival-made-up.csv', 'fixture-counts-rows-made-up.csv', 'fixture-counts-dead-made-up.csv', 'fixture-counts-wide-made-up.csv', 'fixture-counts-long-made-up.csv', 'fixture-xy-units-made-up.csv', 'fixture-xy-plain-made-up.csv', 'fixture-timecourse-dup-made-up.csv', 'fixture-trials-made-up.csv', 'fixture-cluster-made-up.csv', 'fixture-likert-made-up.csv', 'fixture-tte-made-up.csv', 'fixture-slips-made-up.csv', 'fixture-clean-made-up.csv', 'fixture-chromatogram-made-up.csv', 'fixture-ftir-made-up.csv', 'fixture-trace-long-made-up.csv', 'fixture-calibration-made-up.csv', 'fixture-calibration-norris-nist.csv']) { const T = await tab(nm), st = firstState(T); if (readSpec(T) || readMat(T) || specOf(T, st) || matOf(T, st)) L[nm] = [readSpec(T), readMat(T)]; }
          ok('no false mass spectrum or matrix on the 29 other made-up tables of the workspace (the traces and calibrations included)', !Object.keys(L).length, L); }
        // the stick numbers: the peaks kept, the relative intensity and the labeled peaks of every spectrum and of the direct cases
        const near12 = (x, y) => near(x, y, 1e-12, 1e-12);
        const cmpStick = (what, D, R) => {
          const g = D.drawn[0]; n++; if (!g) { if (R.mz.length) bad.push([what, 'nothing drawn']); return; }
          n++; if (g.x.length !== R.mz.length || g.x.some((v, i) => v !== R.mz[i]) || g.vals.some((v, i) => v !== R.intensity[i])) bad.push([what, 'peaks', g.x, R.mz]);
          n++; if (D.neg !== R.negative) bad.push([what, 'negative', D.neg, R.negative]);
          if (R.relative) R.relative.forEach((w, i) => { n++; if (!near12(g.v[i], w)) bad.push([what, 'relative', i, g.v[i], w]); }); else { n++; if (g.v.some((v, i) => v !== g.vals[i]) || !D.notes.some(t => /no intensity above 0/.test(t))) bad.push([what, 'no base peak', D.notes]); }
          for (const k of Object.keys(R.labelIdx || {})) { n++; const I = stTop(g.vals, +k); if (I.join() !== R.labelIdx[k].join() || I.some((i, j) => g.x[i] !== R.labels[k][j])) bad.push([what, 'labels ' + k, I, R.labelIdx[k]]); }
        };
        const twTxt = await txt(RS.msWide.set), tlTxt = await txt(RS.msLong.set), base = { type: 'dplot', kind: 'stick', yrel: 'rel' };
        for (const nm of Object.keys(RS.msWide.spectra)) cmpStick('wide ' + nm, stData(Object.assign({}, DEF.dplot, base, { id: 'sk' + nm, table: twTxt, colX: 'mz', colY: nm, colGroup: '' })), RS.msWide.spectra[nm]);
        for (const nm of Object.keys(RS.msLong.spectra)) cmpStick('long ' + nm, stData(Object.assign({}, DEF.dplot, base, { id: 'skl' + nm, table: tlTxt, colX: 'm/z', colY: 'intensity', colGroup: 'spectrum', order: nm })), RS.msLong.spectra[nm]);
        for (const c of RS.directStick) { const tb = 'mz\ty\n' + c.x.map((v, i) => (v == null ? '' : v) + '\t' + (c.y[i] == null ? '' : c.y[i])).join('\n'); cmpStick('direct ' + c.name, stData(Object.assign({}, DEF.dplot, base, { id: 'skd', table: tb, colX: 'mz', colY: 'y', colGroup: '' })), c); }
        ok('item 78, slice 3: the stick spectra: the peaks kept, the relative intensities (base peak = 100) and the N most intense peaks (N = ' + RS.labels.join(', ') + ') of 5 made-up spectra and ' + RS.directStick.length + ' direct cases = NumPy (' + n + ' checks)', !bad.length, bad.slice(0, 4));
        // the plot the workspace makes of the made-up peak list, and its legend text
        { const C1 = compute(Tw, sw), o = Object.assign({}, DEF.dplot, specProps(sw, C1, {}), { type: 'dplot', id: 'sk78' }), D = dpData(o), svg = drawDplot(o), L = dpLayout(o), cap = specCaption(sw, C1);
          const labs = L.labs.filter(l => l.k === 0).map(l => l.t), want = ['91.0542', '119.0491', '147.0804', '105.0335', '77.0386'];
          ok('…the plot definition: the editor’s kind stick, the long form of the 2 drawn spectra (24 and 18 peaks), mirror, 5 labels, relative; the editor draws both, the zero line, 10 labels with the m/z as written (91.0542, 119.0491, 147.0804, 105.0335, 77.0386 above); no test', o.kind === 'stick' && o.mirror === true && o.labN === '5' && o.yrel === 'rel' && D.drawn.length === 2 && D.drawn[0].x.length === 24 && D.drawn[1].x.length === 18 && /data-stick-zero/.test(svg) && (svg.match(/data-stick-label=/g) || []).length === 10 && labs.join() === want.join() && dpStats(o) === null && o.xlabel === 'm/z' && o.ylabel === 'Relative intensity (%)', [o.kind, o.mirror, D.drawn.map(g => g.x.length), labs]);
          ok('…its legend text says which spectrum is above and below, the scale, the labels, and that no match score is computed', cap === 'Sticks: measured above and library below the same m/z axis (a mirror plot); intensity relative to each spectrum’s base peak (its largest peak = 100); labels: the m/z of the 5 most intense peaks of each; no match score is computed.', cap);
          const s2 = Object.assign({}, sw, { spec: { mirror: 'off', top: 'library', labN: '0', rel: 'abs' } }), o2 = Object.assign({}, DEF.dplot, specProps(s2, compute(Tw, s2), {}), { type: 'dplot', id: 'sk78b' }), D2 = dpData(o2), svg2 = drawDplot(o2);
          ok('…one spectrum (library), absolute, no labels: one drawn, no zero line, no label, the y label from the column', !o2.mirror && D2.drawn.length === 1 && D2.drawn[0].name === 'library' && !D2.rel && !/data-stick-zero/.test(svg2) && !/data-stick-label=/.test(svg2) && o2.ylabel === 'intensity', [o2.mirror, D2.drawn.map(g => g.name), o2.ylabel]); }
        { const big = ['mz\tintensity']; for (let i = 0; i < 150000; i++) big.push((50 + i * 0.01).toFixed(2) + '\t' + ((i * 7919) % 1000)); const o = Object.assign({}, DEF.dplot, base, { id: 'skbig', table: big.join('\n'), colX: 'mz', colY: 'intensity', colGroup: '', labN: '3' }); let ok1 = false, why = ''; try { const s = drawDplot(o); ok1 = (s.match(/data-stick-label=/g) || []).length === 3 && /data-sticks="150000"/.test(s); } catch (e) { why = e.message; }
          ok('…150,000 sticks draw (no Math.min(...array)), 3 labels', ok1, why); }
        // the heat map: color tables, edges, the color of every cell (auto and with limits) and the direct cases
        const bh = [];
        { n = 0; for (const mp of ['viridis', 'cividis']) { n++; if (HX_MAPS[mp] !== RS.maps[mp]) bh.push(['table', mp]); } for (let i = 0; i < 256; i++) { n++; if (hxColor('grayr', i) !== '#' + RS.maps.grayr.substr(i * 6, 6) || hxColor('viridis', i) !== '#' + RS.maps.viridis.substr(i * 6, 6)) bh.push(['color', i]); } }
        const gTxt = await txt(RS.gcims.set), hb = { type: 'dplot', kind: 'heat' };
        const cmpHeat = (what, D, R) => { n++; if (D.empty) { bh.push([what, D.empty]); return; } n += 5; if (!near12(D.lo, R.zmin) || !near12(D.hi, R.zmax) || D.miss !== R.missing || D.below !== R.below || D.above !== R.above) bh.push([what, 'scale', D.lo, D.hi, D.miss, D.below, D.above, R]);
          const W2 = R.idx[0].length; R.idx.forEach((r, i) => r.forEach((w, j) => { n++; if (D.idx[i * W2 + j] !== w) bh.push([what, 'cell', i, j, D.idx[i * W2 + j], w]); })); };
        { const Da = hxData(Object.assign({}, DEF.dplot, hb, { id: 'hx1', table: gTxt, colX: 'retention_time_s' })); cmpHeat('gcims auto', Da, RS.gcims.auto);
          RS.gcims.rowEdges.forEach((w, i) => { n++; if (!near12(Da.rows.e[i], w)) bh.push(['row edge', i, Da.rows.e[i], w]); }); RS.gcims.colEdges.forEach((w, i) => { n++; if (!near12(Da.cols.e[i], w)) bh.push(['col edge', i, Da.cols.e[i], w]); });
          n++; if (!Da.rows.num || !Da.cols.num) bh.push(['numeric axes', Da.rows.num, Da.cols.num]); }
        cmpHeat('gcims limits 0 to 30', hxData(Object.assign({}, DEF.dplot, hb, { id: 'hx2', table: gTxt, colX: 'retention_time_s', zmin: '0', zmax: '30' })), RS.gcims.limits);
        for (const c of RS.directHeat) { const tb = ['r'].concat(c.z[0].map((_, j) => 'c' + j)).join('\t') + '\n' + c.z.map((r, i) => ['r' + i].concat(r.map(v => v == null ? '' : String(v))).join('\t')).join('\n'); cmpHeat('direct ' + c.name, hxData(Object.assign({}, DEF.dplot, hb, { id: 'hxd', table: tb, colX: 'r' }, c.given ? { zmin: String(c.given[0]), zmax: String(c.given[1]) } : {})), c); }
        for (const [k, nums] of [['numeric', [1, 2, 4, 8]], ['one', [5]], ['falling', [9, 6, 3]]]) { const A2 = hxAxis(nums.map(String), nums); n++; if (!A2.num || A2.e.length !== RS.edges[k].length || A2.e.some((v, i) => !near12(v, RS.edges[k][i]))) bh.push(['edges', k, A2.e, RS.edges[k]]); }
        { const A3 = hxAxis(['b', 'a', 'c'], [NaN, NaN, NaN]), A4 = hxAxis(['1', '3', '2'], [1, 3, 2]); n++; if (A3.num || A4.num || A4.e.join() !== '0,1,2,3') bh.push(['categorical', A3, A4]); }
        ok('item 78, slice 3: the heat map: viridis and cividis = matplotlib’s 256-color tables, gray = 255 − index; the color of every cell of the made-up matrix (auto scale and 0 to 30), of ' + RS.directHeat.length + ' direct cases and the cell edges = matplotlib’s rule in NumPy (' + n + ' checks)', !bh.length, bh.slice(0, 4));
        { const C3 = compute(Tg, sg), o = Object.assign({}, DEF.dplot, matProps(sg, C3, {}), { type: 'dplot', id: 'hx78' }), D = dpData(o), svg = drawDplot(o), cap = matCaption(sg, C3, o);
          ok('…the plot definition: the editor’s kind heat, the 40 × 60 matrix, viridis, auto scale, the y label from retention_time_s; the editor colors 2,393 cells, crosses out 7 and draws the color bar and the missing key; no test', o.kind === 'heat' && o.colX === 'retention_time_s' && o.cmap === 'viridis' && o.zmin === '' && D.z.length === 40 && D.C.length === 60 && /data-heat-cells="2393"/.test(svg) && /data-heat-missing="7"/.test(svg) && /data-heat-bar="viridis"/.test(svg) && /data-heat-misskey="7"/.test(svg) && o.ylabel === 'retention time (s)' && dpStats(o) === null, [o.kind, o.cmap, D.z.length, o.ylabel, (/data-heat-cells="(\d+)"/.exec(svg) || [])[1]]);
          ok('…its legend text names the map, the scale and the missing cells', /^Heat map: 40 rows \(retention_time_s, along y\) × 60 columns; color: viridis \(colorblind-safe\), from -1\.6 to 40\.5 \(the smallest and largest value\); 7 missing cells crossed out \(never read as 0\)\.$/.test(cap), cap);
          const s4 = Object.assign({}, sg, { mat: { cmap: 'cividis', zmin: '0', zmax: '30', trans: 'on', xname: 'drift time (ms)', zname: 'intensity' } }), o4 = Object.assign({}, DEF.dplot, matProps(s4, compute(Tg, s4), {}), { type: 'dplot', id: 'hx78b' }), cap4 = matCaption(s4, compute(Tg, s4), o4), svg4 = drawDplot(o4);
          ok('…cividis, 0 to 30 by hand, the rows along x: the labels follow, the cells outside the scale are counted in the legend text', o4.cmap === 'cividis' && o4.htrans === true && o4.xlabel === 'retention time (s)' && o4.ylabel === 'drift time (ms)' && o4.zlabel === 'intensity' && /data-heat-bar="cividis"/.test(svg4) && /from 0 to 30 \(set by hand\), intensity; [0-9]+ cells outside the scale drawn in its end colors/.test(cap4) && new RegExp(' ' + (RS.gcims.limits.below + RS.gcims.limits.above) + ' cells outside').test(cap4), [o4.xlabel, o4.ylabel, cap4]); }
        { const big = ['name\tv']; for (let i = 0; i < 130000; i++) big.push('row ' + i + '\t' + (i % 97)); const o = Object.assign({}, DEF.dplot, { type: 'dplot', kind: 'heat', id: 'hxbig', table: big.join('\n'), colX: 'name', htrans: true }); let ok1 = false, why = ''; try { const s = drawDplot(o); ok1 = /data-heat-cells="130000"/.test(s) && !hxData(o).rows.num; } catch (e) { why = e.message; }
          ok('…a matrix of 130,000 named rows along x draws (no Math.max(...array)), evenly spaced', ok1, why); }
      } catch (e) { ok('item 78, slice 3 (ref-spectra.json)', false, e.message + ' ' + (e.stack || '').split('\n')[1]); }
      // (item 78, slice 3) processing steps on a trace: crop, normalize to the maximum or the area, moving average, Savitzky-Golay, alone and chained,
      // and the peaks of the result, against ref-processing.json (NumPy, scipy.signal.savgol_filter and find_peaks: make-ref-processing.py)
      try {
        const RP = await a.testRef('data/ref-processing.json', 'json'), bad = []; let n = 0;
        const P = a.editor.data.dtParse(await a.testRef('data/' + RP.set)), T = a.editor.data.dtTable(P.rows, P.dec), st = firstState(T);
        for (const c of RP.cases) {
          const tr = traceOf(T, Object.assign({}, st, { trace: { steps: c.steps, prom: String(c.prominence) } })), S = traceSeries(T, tr, null).find(q => q.name === RP.sample);
          n++; if (!S || S.x.length !== c.x.length || S.x.some((v, i) => v !== c.x[i])) { bad.push([c.name, 'x', S && S.x.length, c.x.length]); continue; }
          c.y.forEach((w, i) => { n++; if (!near(S.y[i], w, 1e-9, 1e-12)) bad.push([c.name, 'y', i, S.y[i], w]); });
          const pk = (tracePeaks(T, tr, null).find(q => q.name === RP.sample) || { peaks: [] }).peaks; n++;
          if (pk.length !== c.peaks.length || pk.some((q, k) => q.x !== c.peaks[k].x || !near(q.height, c.peaks[k].height, 1e-9, 1e-12) || !near(q.prom, c.peaks[k].prom, 1e-9, 1e-12))) bad.push([c.name, 'peaks', pk.length, c.peaks.length]);
        }
        for (const c of RP.direct) { const q = pcApply({ name: 'd', x: c.y.map((_, i) => i), y: c.y.slice(), g: [], rows: [] }, pcClean(c.steps)); c.out.forEach((w, i) => { n++; if (!near(q.y[i], w, 1e-9, 1e-12)) bad.push([c.name, i, q.y[i], w]); }); }
        ok('item 78, slice 3: processing steps (crop, normalize to the maximum and to the area, moving average, Savitzky–Golay; ' + RP.cases.length + ' cases, chains included, and ' + RP.direct.length + ' direct cases) and the peaks after them = NumPy / SciPy (' + n + ' checks)', !bad.length, bad.slice(0, 4));
        const u = { name: 'u', x: [0, 1, 2, 4, 5, 6, 7], y: [1, 2, 3, 4, 5, 6, 7], g: [], rows: [] }; pcApply(u, [{ op: 'sg', w: 5, p: 2 }]);
        const z = pcApply({ name: 'z', x: [0, 1, 2], y: [0, 0, 0], g: [], rows: [] }, [{ op: 'max' }]);
        ok('…Savitzky–Golay refused on an uneven x spacing, normalizing refused on a trace of zeros: each said, the values left as they were; a step that is not well formed is dropped', u.y.join() === '1,2,3,4,5,6,7' && /x spacing is not even/.test(u.notes.join()) && /no value above 0/.test(z.notes.join()) && pcClean([{ op: 'sg', w: 4, p: 2 }, { op: 'ma', w: 1 }, { op: 'run' }, { op: 'crop', lo: 'a', hi: 2 }]).length === 0, [u.y, u.notes, z.notes]);
        const s2 = Object.assign({}, st, { trace: { steps: [{ op: 'sg', w: 11, p: 3 }, { op: 'max' }] } }), C2 = compute(T, s2), cap = traceCaption(s2, C2, null), pp = traceProps(s2, C2, {});
        ok('…the legend text names the steps in order; the placed plot holds the processed values and says normalized on its y axis', /; processed: Savitzky–Golay smoothing \(window 11, degree 3\), then normalize to the maximum/.test(cap) && / \(normalized\)$/.test(pp.ylabel) && Math.max(...dpData(Object.assign({}, DEF.dplot, pp, { type: 'dplot', id: 'pc78' })).groups[0].vals.slice(0, 2000)) === 1, [cap, pp.ylabel]);
      } catch (e) { ok('item 78, slice 3 (ref-processing.json)', false, e.message + ' ' + (e.stack || '').split('\n')[1]); }
      // (item 70) what the outcome is, and Things to check, on made-up tables of five shapes, against ref-outcome.json (SciPy / NumPy: make-ref-outcome.py)
      try {
        const RO = await a.testRef('data/ref-outcome.json', 'json'), bad = []; let n = 0;
        const chk = (what, x, y, rel) => { n++; if (!near(x, y, rel || 1e-9, 1e-12)) bad.push([what, x, y]); };
        const tab = async name => { const tx = await a.testRef('data/' + name), P = a.editor.data.dtParse(tx); return a.editor.data.dtTable(P.rows, P.dec); };
        const run = (T, st, test) => compute(T, Object.assign({}, st, { test: { test, compare: 'all', correct: 'holm' } })).results;
        const pOf = R => R && R.all ? (R.all.overall ? R.all.overall.p : R.all.rows[0] && R.all.rows[0].p) : NaN;
        // counts out of counts per day and design
        { const E = RO.trials, T = await tab(E.set), st = firstState(T), C = compute(T, st), O = outcomeOf(st, C), xt = xtOf(T, st), K = xt && xtStats(T, xt, null);
          ok('counts per day and design: the value is the rate (signup_rate), the group design, the time date, no unit; read as signups out of sessions; nothing to check', st.value === 'signup_rate' && st.group === 'design' && timeOf(st) === 'date' && !st.subject && O.kind === 'trials' && xtTr(xt) && xt.trials === 'sessions' && xt.succ === 'signups' && !qualityOf(T, st).items.length, [st.value, st.group, timeOf(st), st.subject, O.kind, xt]);
          ok('…the reading says why, that the rows are not the units, that pooling ignores the days and that the days pair the designs; no test on the rows is offered, only under Other tests', /because signups is never more than sessions on any row and signup_rate is signups \/ sessions on every row/.test(O.text) && O.notes.some(x => x.k === 'pooled' && /ignores how much the rate varies/.test(x.text)) && O.notes.some(x => x.k === 'pairs' && /40 days/.test(x.text)) && testOffer(st, C).main.length === 0 && testOffer(st, C).other.includes('welch'), [O.text, O.notes.map(x => x.text), testOffer(st, C)]);
          if (K) { chk('pooled table', canon(K.X.t) === canon(E.table) ? 1 : 0, 1); chk('chi-square', K.chi.stat, E.chi2); chk('chi-square p', K.chi.p, E.chi2p); chk('Fisher p', K.two.fisher.p, E.fisher); chk('share old', K.two.risk[0], E.risk[0], 1e-12); chk('share new', K.two.risk[1], E.risk[1], 1e-12); chk('risk difference', K.two.rd, E.rd, 1e-12);
            chk('relative risk', K.two.rr.v, E.rr[0], 1e-12); chk('relative risk low', K.two.rr.ci[0], E.rr[1]); chk('relative risk high', K.two.rr.ci[1], E.rr[2]); chk('odds ratio', K.two.or.v, E.or[0], 1e-12); chk('odds ratio low', K.two.or.ci[0], E.or[1]); chk('odds ratio high', K.two.or.ci[1], E.or[2]); } else bad.push(['no pooled table']);
          const sp = Object.assign({}, st, { subject: 'date' }), Cp = compute(T, sp);
          ok('…with Unit date (the pairs) it is units measured in both designs: the paired tests are offered first', Cp.S.kind === 'crossed' && Cp.S.units === 40 && testOffer(sp, Cp).main[0] === 'paired', [Cp.S.kind, Cp.S.units, testOffer(sp, Cp).main]);
          chk('paired t on the 40 day pairs, p', pOf(run(T, sp, 'paired')), E.paired_p); chk('Wilcoxon signed-rank on the 40 day pairs, p (exact)', pOf(run(T, sp, 'wilcoxon')), E.wilcoxon_p); }
        // randomized by clinic, baseline and follow-up
        { const E = RO.cluster, T = await tab(E.set), st = firstState(T), C = compute(T, st), O = outcomeOf(st, C), Q = qualityOf(T, st).items, dq = Q.find(x => x.k === 'dropout');
          ok('randomized by clinic: unit clinic_id, group arm, value score_followup (not the baseline); the outcome is the follow-up or the change, because of the names', st.subject === 'clinic_id' && st.group === 'arm' && st.value === 'score_followup' && O.kind === 'prepost' && /the change \(score_followup − score_baseline\) per patient, then per clinic, or score_followup adjusted for score_baseline, because/.test(O.text), [st.subject, st.group, st.value, O.text]);
          ok('…“The clinics, not the patients, were assigned: 5 clinics per arm”, the patient-level test is pseudo-replication, mixed models are not in SiliCoDraw', O.notes.some(x => x.k === 'cluster' && /^The clinics, not the patients, were assigned: 5 clinics per arm \(randomized by clinic\), so n is the number of clinics\./.test(x.text) && /pseudo-replication/.test(x.text) && /Mixed models are not in SiliCoDraw/.test(x.text)), O.notes.map(x => x.text));
          ok('…6 missing follow-ups, 5 of 60 in control and 1 of 60 in intervention: said to differ (differential dropout); the 6 empty cells listed', !!dq && dq.differs && canon(dq.dropout) === canon([{ group: 'control', missing: 5, of: 60 }, { group: 'intervention', missing: 1, of: 60 }]) && Q.some(x => x.k === 'empty' && x.rows.length === 6) && Q.length === 2, Q.map(x => x.text));
          const W1 = run(T, st, 'welch').all.rows[0]; chk('Welch on the clinic means of the follow-up, p', W1.p, E.welchFollow.p); if (isFinite(W1.df)) chk('…its df', W1.df, E.welchFollow.df);
          const sc = Object.assign({}, st, { cols: [{ name: 'change', formula: 'score_followup - score_baseline' }], value: 'change' }), Cc = compute(T, sc), W2 = run(T, sc, 'welch').all.rows[0];
          chk('Welch on the clinic means of the change, p', W2.p, E.welchChange.p); if (isFinite(W2.df)) chk('…its df', W2.df, E.welchChange.df);
          const mm = g => Cc.sumAll.rows.filter(r => r.group === g).map(r => r.value); E.changeMeans.control.forEach((v, i) => chk('change, clinic ' + (i + 1), mm('control')[i], v, 1e-12)); E.changeMeans.intervention.forEach((v, i) => chk('change, clinic ' + (i + 6), mm('intervention')[i], v, 1e-12));
          ok('…with the change as the value the reading says so', outcomeOf(sc, Cc).kind === 'prepost' && /Compared now: the change, change\./.test(outcomeOf(sc, Cc).text), outcomeOf(sc, Cc).text); }
        // answers on a 1–5 scale
        { const E = RO.likert, T = await tab(E.set), st = firstState(T), C = compute(T, st), O = outcomeOf(st, C), al = O && O.notes.find(x => x.k === 'alpha');
          ok('answers on a scale: group area (asked against age_band), value i1_clarity, read as 4 ordinal answers; age_band a property, never the value; rank tests listed first; nothing to check', st.group === 'area' && st.value === 'i1_clarity' && O.kind === 'ordinal' && (st.roles.asked || []).some(q => q.role === 'group' && q.alt === 'age_band') && st.roles.props.includes('age_band') && testOffer(st, C).main[0] === 'kruskal' && !qualityOf(T, st).items.length, [st.group, st.value, O.kind, st.roles.asked, st.roles.props, testOffer(st, C).main]);
          ok('…ordinal (medians and rank tests the default), several outcomes (4 tests: Holm)', O.notes.some(x => x.k === 'ordinal' && /Kruskal–Wallis with Dunn’s test and Holm/.test(x.text)) && O.notes.some(x => x.k === 'several' && /4 tests: correct across them \(Holm\)/.test(x.text)), O.notes.map(x => x.text));
          chk('Cronbach’s alpha (NumPy, independent)', al ? al.alpha : NaN, E.alpha, 1e-12); chk('Kruskal–Wallis on i1_clarity by area, p', pOf(run(T, st, 'kruskal')), E.kruskal_i1_area.p);
          const sx = Object.assign({}, st, { xt: { row: 'area', col: 'i1_clarity', count: '', wcols: [], event: '', ord: true } }), X = xtCount(T, xtOf(T, sx), null);
          ok('…the share of each answer per area: answers 1 to 5 in order, 150 counted', !!X && X.K.join() === '1,2,3,4,5' && X.n === 150, X && [X.K, X.n]); }
        // time to event with properties of each case
        { const E = RO.tte, T = await tab(E.set), st = firstState(T), C = compute(T, st), O = outcomeOf(st, C);
          ok('time to event: the time is followup_months (not age_years), the event died; age_years and stage are properties the log-rank test does not adjust for; curves by stage offered', st.value === 'followup_months' && st.roles.event === 'died' && C.S.kind === 'survival' && st.roles.props.join() === 'age_years,stage' && O.notes.some(x => x.k === 'props' && /the log-rank test does not adjust for them\. A stratified log-rank test and Cox regression are not in SiliCoDraw\./.test(x.text)) && O.acts.some(x => x.id === 'by-stage'), [st.value, st.roles.event, st.roles.props, O.notes, O.acts.map(x => x.id)]);
          chk('log-rank test, arm, p', pOf(run(T, st, 'logrank')), E.logrank_p); }
        // planted slips: each found on its rows, nothing else
        { const T = await tab(RO.slips.set), st = firstState(T), Q = qualityOf(T, st).items, P = RO.slips.planted, has = (k, col, rows) => Q.some(x => x.k === k && (!col || x.col === col) && rows.every(r => x.rows.includes(r)));
          const want = [['dupid', 'sample_id', [17, 18]], ['spelling', 'group', [5, 9]], ['tenfold', 'dose_mg', P.tenfold.map(x => x.row)], ['range', 'viability_pct', P.range.map(x => x.row)], ['negative', 'cells', P.negative.map(x => x.row)], ['negative', 'time_h', P['negative-time'].map(x => x.row)], ['event', 'dead', P.event.map(x => x.row)], ['scale', 'score_1to5', P.scale.map(x => x.row)],
            ['sentinel', 'weight_g', P.sentinel.map(x => x.row)], ['standin', 'weight_g', P.standin.map(x => x.row)], ['empty', 'weight_g', P.empty.map(x => x.row)], ['text', 'length_mm', P.comma.concat(P.stray, P['standin-text']).map(x => x.row)], ['derived', 'live_fraction', P.derived.map(x => x.row)], ['duprow', '', [39, 40]]];
          const miss = want.filter(w => !has(w[0], w[1], w[2]));
          ok('a table with one slip of each kind: every planted slip is found on its rows (' + want.length + ' kinds), and nothing else (14 lines, sample_id also names S39 of the row entered twice)', !miss.length && Q.length === 14, { miss, got: Q.map(x => x.k + ' ' + x.col + ' ' + x.rows.join('/')) });
          ok('…the words say what it looks like, never what it is: a code for missing, a slipped decimal point, a comma for the decimal point, spelled two ways (what is joined and what is kept apart is said)', /looks like a code for missing/.test(Q.find(x => x.k === 'sentinel').text) && /a slipped decimal point, or another unit\?/.test(Q.find(x => x.k === 'tenfold').text) && /a comma for the decimal point\?/.test(Q.find(x => x.k === 'text').text) && /(They are|the others are) kept apart/.test(Q.find(x => x.k === 'spelling').text), Q.map(x => x.text)); }
        // no false alarms: the made-up tables of the other checks
        { const L = {}; for (const nm of ['fixture-clean-made-up.csv', 'fixture-trials-made-up.csv', 'fixture-likert-made-up.csv', 'fixture-tte-made-up.csv', 'fixture-weekly-made-up.csv', 'fixture-effects-two-made-up.csv', 'fixture-effects-four-made-up.csv', 'fixture-effects-survival-made-up.csv', 'fixture-counts-wide-made-up.csv', 'fixture-xy-plain-made-up.csv', 'fixture-timecourse-dup-made-up.csv', 'fixture-repeated-made-up.csv']) { const T = await tab(nm); L[nm] = qualityOf(T, firstState(T)).items.map(x => x.k); }
          ok('no false alarms: nothing to check on 12 made-up tables without slips (two rows per mouse and week by design is no slip)', Object.values(L).every(x => !x.length), L);
          const Tm = await tab('fixture-weekly-missing-made-up.csv'), dm = qualityOf(Tm, firstState(Tm)).items.find(x => x.k === 'dropout');
          ok('weeks missing: the participants without the last week counted per group (18 of 60, 16 of 60), said to be about the same share', !!dm && !dm.differs && canon(dm.dropout.map(d => d.missing)) === canon([18, 16]), dm && dm.text); }
        ok('item 70: the pooled table, the paired tests, Welch on the clinic means, the changes, Cronbach’s alpha, Kruskal–Wallis and the log-rank test = SciPy / NumPy (' + n + ' numbers)', !bad.length, bad.slice(0, 6));
      } catch (e) { ok('item 70 (ref-outcome.json)', false, e.message + ' ' + (e.stack || '').split('\n')[1]); }
      // (2026-12-01) several plots per data set: analyses written before the list (fixture-old-plots, made by the program of before) are read as a list in
      // memory, the same each time; their placements find their plot by kind; a deleted plot's id is never used again; the list is read strictly
      try {
        const old = async n => { const A = await a.testRef('data/fixture-old-plots/' + n + '.analysis.json', 'json'); return { A, set: null, undo: A.undo || [], redo: A.redo || [] }; };
        const wx = await old('old-xy-made-up'), wx2 = await old('old-xy-made-up'), L = ensurePlots(wx), L2 = ensurePlots(wx2);
        ok('an analysis of before with a dot plot and a scatter placed: read as two plots (Dots, Two measurements), ids after the old ones (p3, p4)', L.map(d => d.kind + ':' + d.id + ':' + d.old).join() === 'dot:p3:dot,scatter:p4:scatter' && wx.A.plotsFrom === 3 && wx.A.plotSeq === 4, L.map(d => [d.id, d.kind, d.old]));
        ok('…the same list each time it is read (ids and sigs), and nothing marked as chosen by the user', canon(L.map(d => [d.id, d.base])) === canon(L2.map(d => [d.id, d.base])) && L.every(d => !d.auto && d.base === plotSig(d)), [L.map(d => d.base), L2.map(d => d.base)]);
        ok('…its two placements find their plots by their kind; a placement naming a plot id that is gone finds none (never another plot)', defOfPlaced(wx, wx.A.placed[0]) === L[0] && defOfPlaced(wx, wx.A.placed[1]) === L[1] && defOfPlaced(wx, { def: 'p9', kind: 'dot' }) === null && defOfPlaced(wx, { plot: 'p7', kind: 'box' }) === null);
        const wd = await old('old-dots-made-up'), Ld = ensurePlots(wd);
        ok('an analysis of before with one dot plot placed opens as a list of one (p2, after the old p1), its placement finds it', Ld.length === 1 && Ld[0].kind === 'dot' && Ld[0].id === 'p2' && defOfPlaced(wd, wd.A.placed[0]) === Ld[0], Ld.map(d => [d.id, d.kind]));
        const id1 = newPlotId(wx); wx.A.state.plots = wx.A.state.plots.filter(d => d.id !== 'p4'); const id2 = newPlotId(wx);
        ok('a new plot gets an id never used in this analysis, also after one was deleted (p5, then p6)', id1 === 'p5' && id2 === 'p6', [id1, id2]);
        const N = normPlots([{ id: 'p1', kind: 'dot', name: 'x'.repeat(200), err: 'bogus', points: 'all', test: 0 }, { id: 'p1', kind: 'box' }, { id: 'q2', kind: 'dot' }, { id: 'p3', kind: 'violin' }, { id: 'p4', kind: 'line', auto: 'yes' }, null, 'p5']);
        ok('the list is read strictly: a duplicate id, a wrong id, an unknown kind and a non-object are left out; names cut at 80 characters; unknown choices fall back', N.length === 2 && N[0].name.length === 80 && N[0].err === 'sd' && N[0].points === 'units' && N[0].test === true && N[1].id === 'p4' && N[1].err === 'ci95' && !N[1].auto, N);
      } catch (e) { ok('several plots per data set (fixture-old-plots)', false, e.message + ' ' + (e.stack || '').split('\n')[1]); }
      try { await a.store.remove('data/' + rn); } catch (e) { /* left in place */ }
      return R;
    }
  });
})();
