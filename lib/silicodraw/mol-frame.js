// SiliCoDraw's 3D viewer frame (item 14): runs Mol* (lib/molstar/molstar.js) inside a sealed frame and talks to the editor only by messages.
// The editor opens lib/silicodraw/mol-frame.html in an <iframe sandbox="allow-scripts">, and the server sends that page its own policy (FRAME_CSP
// in serve.py): an opaque origin (no storage, no cookies, no access to the editor's page), no network at all (connect-src 'none'), pictures only
// from data: addresses. So neither Mol* nor a hostile structure file can reach the figures: what comes out is numbers, short words and PNG
// pictures, which the editor checks again. Messages: {id, op, ...} from the editor (its window only), {id, ok, ...} back; unasked: {op: 'ready'},
// {op: 'picked', text, at} (an atom clicked in the live view; at = {c, a, n, shift, add}: its chain, residue number and name and whether Shift was down, item 74, and
// Ctrl or Cmd, item 90; a click on nothing: {op: 'picked', text: '', at: null, none: true}), {op: 'moved'} (the view was turned by hand; in a keep frame also down: a pointer is still pressed), {op: 'turned'}, {op: 'hover', on} and {op: 'wheel', dx, dy, dm, ctrl, shift, x, y}, {op: 'menu', x, y} (mol20: a right-click on it; item 91: a keep frame, live with keep: true, says the end of a hand's turn and the pointer over it, and passes the canvas's wheel on), {op: 'key', key, shift} (a key pressed in the live view:
// Esc on the canvas, 'undo' / 'redo' for Ctrl+Z / Ctrl+Y there (round 2 of the 3D polish), every plain key in the slideshow, where the editor's show acts on it).
// (molsel) Asked ops residues (the residues of a part, or of the file), near (the residues within so many Å of a part) and labels (the labels as placed now, for the
// editor's checks); look takes labelFrac (a label's letters as a share of the picture's height), and every label is sized and placed for the camera by fitLabels.
'use strict';
(function () {
  const MOL_MAX = 500000;   // atoms: the editor counts them in the file before it sends it; checked again here: an mmCIF or BinaryCIF file's atom rows before its model is built, every file's atoms after
  const MOL_SIMPLE = 200000;   // (phase 3) over this many atoms the look is the simple one (no surface, lower detail), whatever the editor asks
  const MAX_PX = 8192, MAX_PARTS = 200, MAX_MASK = 60, MAX_HL = 20, MAX_REG = 50, MAX_OR = 50;
  // (3D polish round 2) a quiet console, the seal unchanged: Mol* asks for WebXR (navigator.xr), which the frame's allow="" refuses with a
  // "Permissions policy violation: xr-spatial-tracking" line, so the frame has no WebXR at all; and its bundled WebAssembly module first
  // tries fetch() on its own data: address, which connect-src 'none' refuses with policy errors: such a fetch is refused here, before it
  // reaches the policy, and Mol* decodes the module in place as it did before. Every other fetch is left to the browser and the policy
  try { if (navigator.xr !== undefined) Object.defineProperty(navigator, 'xr', { value: undefined, configurable: true }); } catch (e) { /* kept as it is */ }
  { const f0 = window.fetch; if (typeof f0 === 'function') window.fetch = function (u) { const s = typeof u === 'string' ? u : u && typeof u.url === 'string' ? u.url : ''; if (/^\s*data:/i.test(s)) return Promise.reject(new TypeError('no data: fetch in the 3D frame')); return f0.apply(this, arguments); }; }
  // the rest waits for the page's scripts: this file is loaded BEFORE molstar.js (mol-frame.html), so the two lines above are in place when
  // Mol* starts its WebAssembly module, which it does as it loads
  function main() {
  const L = window.molstar && window.molstar.lib;
  const say = (m, tr) => { try { parent.postMessage(m, '*', tr || []); } catch (e) { /* the editor went away */ } };
  let pts = null, plugin = null, structure = null, comps = [], fmt = '', info = null, live = false, moveT = 0, showKeys = false, anim = 0, fitted = false, hand = false;
  // (molsel) the labels of the look (fitLabels gives each its size and place): [{ref, at, text, hi, ts, ox, oy, oz, pick, box}]; labFrac: a letter's share of the picture's height
  let labs = [], labFrac = 0, labFix = 2.6, labSig = '', labVer = 0, labQ = Promise.resolve(), polyChains = 0;
  const TAN = Math.tan(Math.PI / 8), LAB_EACH = 25, LAB_MAX = 60, MAX_RES = 20000;
  // (item 89) hand: the camera was last placed by a hand (a pointer or the wheel on the show's live view, or a move the editor marks hand: the presenter's drag in the
  // presenter view), not at a view of a step; getView says so, and the show's next Turn or Spin step goes on from there
  // keys while live: on the canvas only Esc goes to the editor (the rest are Mol*'s); in the slideshow (live with keys) every key without Ctrl / Alt / Cmd goes to the
  // editor's show and none to Mol* (its W / A / S / D would move the camera). Heard first: this listener is added before Mol* adds its own
  addEventListener('keydown', e => {
    if (!live) return;
    if (showKeys) { if (e.ctrlKey || e.metaKey || e.altKey || typeof e.key !== 'string' || e.key.length > 12) return; e.stopImmediatePropagation(); e.preventDefault(); say({ op: 'key', key: e.key.replace(/[^\w .,]/g, ''), shift: !!e.shiftKey }); return; }
    if (e.key === 'Escape') say({ op: 'key', key: 'Escape' });
    // (3D polish round 2) Ctrl/Cmd+Z, Ctrl/Cmd+Y and Ctrl/Cmd+Shift+Z are the editor's undo and redo, also while this frame has the keys
    if ((e.ctrlKey || e.metaKey) && !e.altKey && typeof e.key === 'string' && /^[zy]$/i.test(e.key)) { e.stopImmediatePropagation(); e.preventDefault(); say({ op: 'key', key: e.key.toLowerCase() === 'y' || e.shiftKey ? 'redo' : 'undo' }); }
  }, true);
  // (zoom check 2026-12-07) a pinch on a touchpad (Ctrl + wheel to the page) or Ctrl + wheel over the live view never reaches the browser: it magnified the whole
  // editor (or the slideshow, and the editor after it), toolbar and panels out of view. The plain wheel still zooms the structure (Mol*'s own)
  addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { capture: true, passive: false });
  addEventListener('wheel', () => { if (showKeys) hand = true; }, { capture: true, passive: true });   // (item 89) the wheel on the show's live view zooms it: a hand's view
  addEventListener('pointerdown', () => { if (showKeys) { stopAnim(); hand = true; } }, true);   // a hand on the structure in the show: a step still moving it stops (the drag turns it from there)
  // (item 91) keep: one of the editor's "Keep 3D live" frames over the canvas. The plain wheel and Ctrl + wheel (a touchpad's pinch) are the canvas's: they go to the
  // editor, which scrolls or zooms the page, and never to Mol*. Alt + wheel zooms the structure (Mol*'s own). The end of a hand's turn is said once, {op: 'turned'}:
  // after a drag that moved (more than 3 px) or Alt + wheel, when the view has stopped changing for 250 ms
  let keep = false, kp = null, turnT = 0, turnP = false;
  const turnSoon = () => { turnP = true; clearTimeout(turnT); turnT = setTimeout(() => { if (!turnP) return; turnP = false; if (live && keep) say({ op: 'turned' }); }, 250); };
  const keepNum = (v, lim) => { v = +v; return isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0; };
  // (Mol*'s own wheel zoom takes no modifier, so Alt + wheel comes closer or goes away here: the distance times e^(dy / 500), 2 Å to 10⁶ Å)
  addEventListener('wheel', e => { if (!live || !keep) return; if (e.altKey && !e.ctrlKey) { e.preventDefault(); e.stopImmediatePropagation();
      if (plugin && plugin.canvas3d && structure) { const v = getView().view, dy = keepNum(e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1), 2000); v.d = Math.min(1e6, Math.max(2, v.d * Math.exp(dy / 500))); camTo(v); }
      turnSoon(); return; } e.preventDefault(); e.stopImmediatePropagation();
    say({ op: 'wheel', dx: keepNum(e.deltaX, 1e4), dy: keepNum(e.deltaY, 1e4), dm: [0, 1, 2].includes(e.deltaMode) ? e.deltaMode : 0, ctrl: !!e.ctrlKey, shift: !!e.shiftKey, x: keepNum(e.clientX, 1e5), y: keepNum(e.clientY, 1e5) }); }, { capture: true, passive: false });
  addEventListener('pointerdown', e => { if (!live || !keep) return; kp = { x: e.clientX, y: e.clientY, moved: false }; host().style.cursor = 'grabbing'; try { if (e.target && e.target.setPointerCapture) e.target.setPointerCapture(e.pointerId); } catch (err) { /* (the lift may then reach the editor instead: it asks for the view itself) */ } }, true);   // (the drag goes on past the frame's edge, and its lift comes here)
  const keepUp = () => { if (!kp) return; const mv = kp.moved; kp = null; if (keep) host().style.cursor = 'grab'; if (mv && live && keep) turnSoon(); };
  addEventListener('pointermove', e => { if (!kp) return; if (e.buttons === 0) { keepUp(); return; } if (!kp.moved && Math.hypot(e.clientX - kp.x, e.clientY - kp.y) > 3) kp.moved = true; }, true);   // (no button held: its lift went elsewhere)
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, keepUp, true);
  /* (mol20) a right-click on a live structure opens the editor's menu of it ({op: 'menu'}, with Live 3D in it): the owner could not find how to turn Live 3D off or on
     from the structure itself. A right drag still pans it (Mol*'s own), so the menu comes only from a press that did not move (on its lift; on the menu event where
     no right press came first: a Ctrl+click on a Mac, the keyboard's menu key). The browser's own menu of the frame never shows */
  let rUsed = false, rp = null;
  addEventListener('pointerdown', e => { if (e.button !== 2) return; rp = live && keep ? { x: e.clientX, y: e.clientY } : null; rUsed = !!rp; }, true);
  addEventListener('pointerup', e => { const r = rp; if (e.button !== 2) return; rp = null; if (!r || !live || !keep || Math.hypot(e.clientX - r.x, e.clientY - r.y) > 4) return; say({ op: 'menu', x: keepNum(e.clientX, 1e5), y: keepNum(e.clientY, 1e5) }); }, true);
  addEventListener('contextmenu', e => { if (!live || !keep) return; e.preventDefault(); if (rUsed) { rUsed = false; return; } say({ op: 'menu', x: keepNum(e.clientX, 1e5), y: keepNum(e.clientY, 1e5) }); }, true);
  // the pointer over the frame or not, {op: 'hover', on} (the editor then shows where the structure's edge is, which moves the element)
  let hov = false; const hoverSay = on => { if (hov === on) return; hov = on; if (live && keep) say({ op: 'hover', on }); };
  addEventListener('pointermove', () => hoverSay(true), true);
  addEventListener('pointerout', e => { if (!e.relatedTarget) hoverSay(false); }, true);
  const num = (v, lo, hi, d) => { v = +v; return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const color = (v, d) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? parseInt(v.slice(1), 16) : d;

  function host() { return document.getElementById('app'); }
  function fit(w, h) { const el = host(); el.style.width = w + 'px'; el.style.height = h + 'px'; if (plugin && plugin.canvas3d) plugin.canvas3d.handleResize(); }

  async function init(m) {
    if (!L) throw new Error('the 3D viewer did not load');
    if (plugin) return { webgl2: !!plugin.canvas3d.webgl.isWebGL2, maxRb: plugin.canvas3d.webgl.maxRenderbufferSize };
    document.documentElement.style.cssText = 'margin:0;background:transparent;overflow:hidden';
    document.body.style.cssText = 'margin:0;background:transparent;overflow:hidden';
    host().style.position = 'relative';
    fit(num(m.w, 1, 4000, 400), num(m.h, 1, 4000, 300));
    const { PluginContext, DefaultPluginSpec } = L.plugin;
    const spec = DefaultPluginSpec();
    spec.behaviors = spec.behaviors.filter(b => !/focus|mp4|backgrounds/i.test(String(b.transformer && b.transformer.id)));   // no camera jump on a click, no movie export
    plugin = new PluginContext(spec);
    await plugin.init();
    const ok = await plugin.mountAsync(host(), { canvas3d: { renderer: { backgroundColor: 0xffffff }, transparentBackground: true } });
    if (!ok || !plugin.canvas3d) { plugin = null; throw new Error('no WebGL'); }
    try { plugin.canvas3d.setProps({ camera: { manualReset: true, helper: { axes: { name: 'off', params: {} } } } }); } catch (e) { /* (an older Mol*: the small axes stay in the live view) */ }   // manualReset: Mol* never resets the camera by itself after a load (it did, a moment after a view was set): the editor sets the view, or asks for a reset
    try { plugin.behaviors.interaction.click.subscribe(e => { if (!live || !e || !e.current) return; const md = e.modifiers || {}, t = lociText(e.current.loci); if (t) say({ op: 'picked', text: t, at: lociAt(e.current.loci, !!md.shift, !!(md.control || md.meta)) }); else if (!showKeys && !md.shift && !md.control && !md.meta) say({ op: 'picked', text: '', at: null, none: true }); }); } catch (e) { /* (no labels then) */ }   // (item 90: Ctrl or Cmd adds, a click on nothing empties the editor's selection)
    try { plugin.canvas3d.didDraw.subscribe(() => { if (!live) return; if (turnP) turnSoon(); clearTimeout(moveT); moveT = setTimeout(() => { say(keep ? { op: 'moved', down: !!kp } : { op: 'moved' }); if (labs.length && !anim && !kp) fitLabels(); }, 150); }); } catch (e) { /* (the editor asks for the view at Done anyway) */ }
    addEventListener('resize', () => { if (plugin && plugin.canvas3d) plugin.canvas3d.handleResize(); });
    const gl = plugin.canvas3d.webgl;
    return { webgl2: !!gl.isWebGL2, maxRb: gl.maxRenderbufferSize };
  }

  // a residue or atom under the pointer in plain words ("A:LYS45 CA"): never markup, at most 80 characters
  function lociText(loci) {
    try {
      const S = L.structure, E = S && S.StructureElement;
      if (!E || !E.Loci.is(loci) || E.Loci.isEmpty(loci)) return '';
      const loc = E.Loci.getFirstLocation(loci); if (!loc) return '';
      const P = S.StructureProperties;
      const ch = P.chain.auth_asym_id(loc), rn = P.atom.label_comp_id(loc), rs = P.residue.auth_seq_id(loc), an = P.atom.label_atom_id(loc), b = P.atom.B_iso_or_equiv(loc);
      return (String(ch) + ':' + String(rn) + String(rs) + ' ' + String(an) + (isFinite(b) ? ' · B ' + Math.round(b * 10) / 10 : '')).replace(/[^\w:.·+\- ]/g, '').slice(0, 80);
    } catch (e) { return ''; }
  }

  // (item 74) the residue under the pointer as the editor's selection words need it: {c: chain (letters and digits, at most 4), a: residue number (a whole number), n: residue
  // name (letters and digits, at most 5), shift} or null; the editor checks every value again
  function lociAt(loci, shift, add) {
    try {
      const S = L.structure, E = S && S.StructureElement;
      if (!E || !E.Loci.is(loci) || E.Loci.isEmpty(loci)) return null;
      const loc = E.Loci.getFirstLocation(loci); if (!loc) return null;
      const P = S.StructureProperties, c = String(P.chain.auth_asym_id(loc)), a = +P.residue.auth_seq_id(loc), n = String(P.atom.label_comp_id(loc));
      if (!/^[A-Za-z0-9]{1,4}$/.test(c) || !Number.isInteger(a) || Math.abs(a) > 999999) return null;
      return { c, a, n: /^[A-Za-z0-9]{1,5}$/.test(n) ? n : '', shift: !!shift, add: !!add };
    } catch (e) { return null; }
  }

  async function load(m) {
    if (!plugin) throw new Error('not started');
    if (!(m.bytes instanceof ArrayBuffer) || !m.bytes.byteLength) throw new Error('no file');
    const f = m.format === 'bcif' ? 'bcif' : m.format === 'pdb' ? 'pdb' : 'mmcif';
    await clear();
    const data = await plugin.builders.data.rawData({ data: f === 'bcif' ? new Uint8Array(m.bytes) : new TextDecoder().decode(m.bytes), label: 'structure' });
    // (independent review, frame-2 / frame-3) mmCIF and BinaryCIF (Mol* reads both as 'mmcif': it has no format named 'bcif') are parsed first and their atom
    // rows counted as the file declares them (BinaryCIF: before any column is decoded), so an oversized file is refused before a model is built from it
    let traj;
    if (f === 'pdb') traj = await plugin.builders.structure.parseTrajectory(data, 'pdb');
    else {
      const T = L.plugin.StateTransforms, cif = await plugin.build().to(data).apply(T.Data.ParseCif).commit();
      let rows = 0; for (const b of (cif && cif.data && cif.data.blocks) || []) { const c = b.categories && b.categories.atom_site; if (c && c.rowCount > rows) rows = c.rowCount; }
      if (!(rows <= MOL_MAX)) { try { await plugin.clear(); } catch (e) { /* (nothing to clear) */ } throw new Error('too many atoms (rows): ' + rows); }
      traj = await plugin.build().to(cif).apply(T.Model.TrajectoryFromMmCif).commit();
    }
    const nModels = traj && traj.obj && traj.obj.data ? traj.obj.data.frameCount || 1 : 1;
    const model = await plugin.builders.structure.createModel(traj, { modelIndex: Math.max(0, Math.min(nModels - 1, Math.floor(num(m.model, 1, 1e6, 1)) - 1)) });
    structure = await plugin.builders.structure.createStructure(model);
    const s = structure && structure.obj && structure.obj.data;
    if (!s) { await clear(); throw new Error('no structure in the file'); }
    if (s.elementCount > MOL_MAX) { const n = s.elementCount; await clear(); throw new Error('too many atoms: ' + n); }
    if (!s.elementCount) { await clear(); throw new Error('no atoms in the file'); }
    fmt = f; fitted = false; pts = null;
    const chains = new Set(), ligands = new Set(), poly = new Set(); let bmin = Infinity, bmax = -Infinity;
    const P = L.structure.StructureProperties, loc = L.structure.StructureElement.Location.create(s);
    for (const u of s.units) { loc.unit = u; const el = u.elements; for (let i = 0; i < el.length; i++) { loc.element = el[i];
      if (chains.size < 500) chains.add(String(P.chain.auth_asym_id(loc)).slice(0, 8));
      const b = P.atom.B_iso_or_equiv(loc); if (b < bmin) bmin = b; if (b > bmax) bmax = b;
      const et = P.entity.type(loc); if (ligands.size < 200 && et === 'non-polymer') ligands.add(String(P.atom.label_comp_id(loc)).slice(0, 8)); else if (et === 'polymer' && poly.size < 3) poly.add(String(P.chain.auth_asym_id(loc))); } }
    polyChains = poly.size;   // (molsel) a label names its chain when there are several
    info = { atoms: s.elementCount, residues: s.polymerResidueCount, chains: [...chains].sort(), ligands: [...ligands].sort(), models: nModels, bmin: isFinite(bmin) ? bmin : 0, bmax: isFinite(bmax) ? bmax : 0, poly: polyChains };   // (molsel: poly, how many chains of protein or nucleic acid, up to 3)
    return info;
  }
  async function clear() { stopAnim(); if (structure || comps.length) { try { await plugin.clear(); } catch (e) { /* (nothing to clear) */ } } structure = null; comps = []; info = null; pts = null; labs = []; labSig = ''; }

  // our small selection words, as the editor parsed them, to a MolScript test on single atoms (Mol*'s own parser reads it: never eval). Every
  // value is checked here again: chain ids and residue names are letters and digits only, numbers are whole numbers
  const id = v => /^[A-Za-z][A-Za-z0-9]{0,7}$|^[0-9]*[A-Za-z][A-Za-z0-9]*$/.test(String(v)) && String(v).length <= 8 ? String(v) : null;   // (letters and digits, at least one letter: a bare number would be read as a number)
  const int = v => Number.isInteger(+v) && Math.abs(+v) < 1e7 ? String(+v) : null;
  function test(sel) {
    if (!sel || typeof sel !== 'object') return null;
    switch (sel.k) {
      case 'all': return 'true';
      case 'protein': return '(and (= atom.entity-type polymer) (not (or (= atom.entity-subtype polydeoxyribonucleotide) (= atom.entity-subtype polyribonucleotide))))';
      case 'nucleic': return '(or (= atom.entity-subtype polydeoxyribonucleotide) (= atom.entity-subtype polyribonucleotide))';
      case 'polymer': return '(= atom.entity-type polymer)';
      case 'ligands': return '(= atom.entity-type non-polymer)';
      case 'water': return '(= atom.entity-type water)';
      case 'chain': { const c = id(sel.c); return c ? `(= atom.auth_asym_id ${c})` : null; }   // (MolScript reads a bare word as a name; a quoted one matched nothing)
      case 'res': { const c = id(sel.c), a = int(sel.a); return c && a ? `(and (= atom.auth_asym_id ${c}) (= atom.auth_seq_id ${a}))` : null; }
      case 'range': { const c = id(sel.c), a = int(sel.a), b = int(sel.b); return c && a && b ? `(and (= atom.auth_asym_id ${c}) (in-range atom.auth_seq_id ${a} ${b}))` : null; }
      case 'resn': { const n = id(sel.n); return n ? `(= atom.label_comp_id ${n.toUpperCase()})` : null; }
      // (item 90) several parts as one: {k: 'or', of: [selections, none of them an 'or']} (at most MAX_OR); one that is none makes the whole none
      case 'or': { if (!Array.isArray(sel.of) || !sel.of.length || sel.of.length > MAX_OR) return null; const T = sel.of.map(x => x && typeof x === 'object' && x.k !== 'or' ? test(x) : null); return T.every(Boolean) ? (T.length === 1 ? T[0] : `(or ${T.join(' ')})`) : null; }
      default: return null;
    }
  }
  const script = t => `(sel.atom.atom-groups :atom-test ${t})`;
  async function comp(t, label) {
    const { StateTransforms } = L.plugin;
    return plugin.build().to(structure).apply(StateTransforms.Model.StructureComponent, {
      type: { name: 'script', params: { language: 'mol-script', expression: script(t) } }, nullIfEmpty: true, label }).commit();
  }
  const THEME = { chain: 'chain-id', element: 'element-symbol', ss: 'secondary-structure', rainbow: 'sequence-id', hydro: 'hydrophobicity', one: 'uniform', plddt: 'uncertainty', bfactor: 'uncertainty' };
  const PLDDT = [0x0053D6, 0x65CBF3, 0x65CBF3, 0xFFDB13, 0xFFDB13, 0xFF7D45, 0xFF7D45, 0xFF7D45, 0xFF7D45, 0xFF7D45];   // AlphaFold DB's four bands over 0-100, in 10 bins (the theme runs high to low)
  const REP = { cartoon: 'cartoon', surface: 'molecular-surface', sticks: 'ball-and-stick', spheres: 'spacefill' };
  async function rep(c, type, col, c1, extra) {
    const colorParams = col === 'one' || /^#/.test(col) ? { value: color(/^#/.test(col) ? col : c1, 0xe11d48) } : col === 'plddt' ? { domain: [0, 100], list: { kind: 'set', colors: PLDDT } } : col === 'bfactor' ? { domain: [0, 100] } : undefined;
    return plugin.builders.structure.representation.addRepresentation(c, Object.assign({ type, color: /^#/.test(col) ? 'uniform' : THEME[col] || 'chain-id', colorParams }, extra || {}));
  }

  // the look: a preset, then parts on top of it (a part that hides takes its atoms out of everything), then labels drawn by Mol* in 3D
  async function look(m) {
    if (!structure) throw new Error('no structure loaded');
    const old = comps; comps = [];   // (item 74) the look before stays drawn until the new one is made, then goes: a step that hides, shows or highlights a part never blanks the structure in the show
    // (phase 3) the simple look of a big structure (over MOL_SIMPLE atoms, or when the editor asks): no surface (a surface becomes the cartoon), every
    // representation at a lower detail. The trial: memory and time grow with the atoms, and a surface is the costly part
    const simple = !!m.simple || structure.obj.data.elementCount > MOL_SIMPLE;
    let lk = ['cartoon', 'cartoon+ligands', 'surface', 'surface+cartoon', 'sticks', 'spheres'].includes(m.look) ? m.look : 'cartoon+ligands';
    if (simple && /surface/.test(lk)) lk = 'cartoon+ligands';
    const lowP = (x) => simple ? Object.assign({}, x || {}, { typeParams: Object.assign({}, (x && x.typeParams) || {}, { quality: 'lower' }) }) : x;
    const col = Object.prototype.hasOwnProperty.call(THEME, m.color) ? m.color : 'chain';
    const parts = (Array.isArray(m.parts) ? m.parts : []).slice(0, MAX_PARTS), labels = (Array.isArray(m.labels) ? m.labels : []).slice(0, MAX_PARTS);
    const hides = parts.filter(p => p && p.look === 'hide').map(p => test(p.sel)).filter(Boolean);
    // (item 90) the colored regions: [{sel, color: '#rrggbb' or '', look: '' (as it is) | cartoon | sticks | spheres | surface | hide}], the first on top. A region's color
    // paints it on every representation of the look (Mol*'s overpaint, as a highlight's); its look adds that representation of it (hide takes it out). Where two overlap
    // the one higher in the list wins: its color, and a region with a look shows atoms a region below it hid
    const regs = (Array.isArray(m.regions) ? m.regions : []).slice(0, MAX_REG).map(r => { if (!r || typeof r !== 'object') return null; const t = test(r.sel); if (!t) return null;
      return { t, c: typeof r.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.color) ? r.color : '', lk: ['cartoon', 'sticks', 'spheres', 'surface', 'hide'].includes(r.look) ? r.look : '' }; }).filter(Boolean);
    // (item 74) what is hidden: the element's own hide parts, then the slideshow steps' parts hidden and shown in their order (mask: [{h: true = hide, sel}]), a later one over
    // an earlier one: a part shown after "hide all" comes back, a part hidden after it was shown goes again
    let H = hides.length ? `(or ${hides.join(' ')})` : '';
    for (const r of regs.slice().reverse()) { if (r.lk === 'hide') H = H ? `(or ${H} ${r.t})` : r.t; else if (r.lk && H) H = `(and ${H} (not ${r.t}))`; }   // (item 90) from the lowest to the top
    for (const x of (Array.isArray(m.mask) ? m.mask : []).slice(0, MAX_MASK)) { const t = x && typeof x === 'object' && test(x.sel); if (!t) continue; if (x.h === true) H = H ? `(or ${H} ${t})` : t; else if (H) H = `(and ${H} (not ${t}))`; }
    const shown = t => H ? `(and ${t} (not ${H}))` : t;
    const reps = [];   // (item 74) every representation of the look but the labels and a highlight's own sticks: a highlight paints over them
    const add = async (t, label, type, c, c1, extra) => { const r = await comp(shown(t), label); if (r) { comps.push(r.ref); const x = await rep(r, type, c, c1, label === 'label' ? extra : lowP(extra)); if (x && label !== 'label' && label !== 'highlight') reps.push(x); } return r; };
    const base = m.water ? 'true' : '(not (= atom.entity-type water))';
    if (/cartoon/.test(lk)) await add('(= atom.entity-type polymer)', 'polymer', 'cartoon', col, m.c1);
    if (/surface/.test(lk)) await add('(= atom.entity-type polymer)', 'surface', 'molecular-surface', col, m.c1, lk === 'surface+cartoon' ? { typeParams: { alpha: 0.45 } } : undefined);
    if (lk === 'sticks') await add(base, 'sticks', 'ball-and-stick', col, m.c1);
    if (lk === 'spheres') await add(base, 'spheres', 'spacefill', col, m.c1);
    if (/ligands/.test(lk)) await add('(= atom.entity-type non-polymer)', 'ligands', 'ball-and-stick', 'element');
    for (const p of parts) {
      if (!p || p.look === 'hide') continue;
      const t = test(p.sel); if (!t) continue;
      const c = typeof p.color === 'string' && (/^#[0-9a-fA-F]{6}$/.test(p.color) || Object.prototype.hasOwnProperty.call(THEME, p.color)) ? p.color : col;
      await add(t, 'part', REP[simple && p.look === 'surface' ? 'cartoon' : p.look] || 'cartoon', c, m.c1);
    }
    for (const r of regs) {   // (item 90) a region's own look (a cartoon where the look already draws one is not drawn twice: its color paints that one)
      if (!r.lk || r.lk === 'hide' || r.lk === 'cartoon' && /cartoon/.test(lk)) continue;
      await add(r.t, 'region', REP[simple && r.lk === 'surface' ? 'cartoon' : r.lk], r.c || (r.lk === 'sticks' || r.lk === 'spheres' ? 'element' : col), m.c1);
    }
    const pre = regs.filter(r => r.c).reverse().map(r => ({ script: { language: 'mol-script', expression: script(r.t) }, color: parseInt(r.c.slice(1), 16), clear: false }));   // (the lowest first: a later layer paints over an earlier one)
    const hl = await highlight(m, add, reps, pre);
    /* (molsel) the labels: each label its own 3D text (Mol*'s "3D Label", StructureSelectionsLabel3D with customText), so that fitLabels can give each its size and
       its place for the camera: m.labelFrac (from the editor: the share of the picture's height a letter takes, so that a label prints at the figure's text size)
       makes every label the same size in the picture, near or far; where two would overlap, the later one moves beside or above its part. A blank text names each
       residue of the part ("Tyr 72", a ligand "ATP"; with several chains "Tyr 72 (A)"), up to LAB_EACH of them; a bigger part keeps Mol*'s own label on each residue,
       as before (not fitted). Without labelFrac a label is m.labelSize (in Å, as before the round) */
    let own = 0; const L2 = []; labFrac = num(m.labelFrac, 0, 0.3, 0); labFix = num(m.labelSize, 0.5, 400, 2.6); labVer++;   // (own: the labels with words of their own)
    const d0 = (() => { try { return getView().view.d; } catch (e) { return 60; } })();
    for (const lb of labels) {
      if (L2.length >= LAB_MAX) break;
      const t = lb && test(lb.sel); if (!t) continue;
      const hi = lb.above === true, txt = typeof lb.text === 'string' ? lb.text.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 60) : '', at = hi ? 'bottom-center' : 'middle-center', op = hi ? 1 : 0.85;   // (item 74: a highlight's label sits above its part, which stays in sight; round 2 of the 3D polish: on an opaque backing, in front of the other labels)
      const z0 = labOz(hi, d0), ts = labTs(d0, z0), oy = hi ? 1.15 * ts : 0;
      if (txt) { const x = await freeLabel(shown(t), txt, ts, at, oy, op, z0); if (x) { own++; L2.push({ ref: x.ref, at: x.at, text: txt, hi, ts, ox: 0, oy, oz: z0 }); continue; } }   // (phase 3) a label's own words, at the middle of what it names
      if (!txt) { const each = await labResidues(shown(t)); if (each && each.length && each.length <= LAB_EACH) { for (const r of each) { if (L2.length >= LAB_MAX) break; const x = await freeLabel(r.t, r.text, ts, at, oy, op, z0); if (x) { L2.push({ ref: x.ref, at: x.at, text: r.text, hi, ts, ox: 0, oy, oz: z0 }); } } continue; } }
      await add(t, 'label', 'label', 'one', '#111827', { typeParams: { level: 'residue', textSize: 2 * ts, attachment: at, background: true, backgroundColor: 0xffffff, backgroundOpacity: op, backgroundMargin: 0.25, borderWidth: 0, offsetY: oy, offsetZ: z0 } });   // (dark text on a light backing, drawn in front of the atoms it names)
    }
    labs = L2; labSig = '';
    for (const c of old) { try { await plugin.build().delete(c).commit(); } catch (e) { /* (gone already) */ } }
    bg(m);
    if (!fitted) { fitted = true; hand = false; try { plugin.managers.camera.reset(undefined, 0); r0 = 0; } catch (e) { /* (no scene yet) */ } }   // (phase 3) the camera's depth range and fog fit this molecule once it is drawn: a view set right after a load (no reset first) was washed out by fog
    if (labs.length) await fitLabels();   // (molsel) the labels' size and place for the camera as it is
    plugin.canvas3d.commit(true);   // (drawn now: a still asked for next shows this look, also without a camera change)
    return { comps: comps.length, simple, own, hl, regions: regs.length, labels: labs.length };
  }
  /* (item 74) the slideshow's Highlight part: hl = [{sel, mark: 'color' | 'dim', color: '#rrggbb'}] (at most MAX_HL). A small part (a residue, a residue name, a stretch of at most
     12 residues, the ligands, water) is also drawn as thick sticks, so a single residue reads on a projector; then mark 'color' paints the part in its color on every
     representation of the look (Mol*'s overpaint, so the cartoon's own run of the part takes the color without a gap), mark 'dim' makes everything else pale (Mol*'s
     transparency) and leaves the part its own colors. A hidden part stays hidden. → the number of highlights drawn */
  async function highlight(m, add, reps, pre) {   // (item 90) pre: the regions' color layers, painted first (a highlight paints over them)
    const list = (Array.isArray(m.hl) ? m.hl : []).slice(0, MAX_HL).map(x => {
      if (!x || typeof x !== 'object' || !x.sel || typeof x.sel !== 'object') return null;
      const t = test(x.sel); if (!t) return null;
      const sm = q => { const k = q && q.k; return k === 'res' || k === 'resn' || k === 'ligands' || k === 'water' || k === 'range' && Math.abs(Math.round(+q.b) - Math.round(+q.a)) <= 12; }, small = x.sel.k === 'or' ? x.sel.of.every(sm) : sm(x.sel);   // (item 90: several parts, each small)
      return { t, small, dim: x.mark === 'dim', c: typeof x.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(x.color) ? x.color : '#ff00ff' };
    }).filter(Boolean);
    pre = Array.isArray(pre) ? pre : [];
    if (!list.length && !pre.length) return 0;
    const T = L.plugin.StateTransforms.Representation;
    for (const h of list) if (h.small) await add(h.t, 'highlight', 'ball-and-stick', h.dim ? 'element' : h.c, m.c1, { typeParams: { sizeFactor: 0.28 } });
    const paint = pre.concat(list.filter(h => !h.dim).map(h => ({ script: { language: 'mol-script', expression: script(h.t) }, color: parseInt(h.c.slice(1), 16), clear: false })));
    const dim = list.filter(h => h.dim).map(h => h.t);
    for (const r of reps) {
      if (paint.length) await plugin.build().to(r).apply(T.OverpaintStructureRepresentation3DFromScript, { layers: paint }).commit();
      if (dim.length) await plugin.build().to(r).apply(T.TransparencyStructureRepresentation3DFromScript, { layers: [{ script: { language: 'mol-script', expression: script(`(not (or ${dim.join(' ')}))`) }, value: 0.8 }] }).commit();
    }
    return list.length;
  }
  // a label with its own words (plain text, at most 60 characters) at the middle of the atoms of t: the atoms as a selection bundle, Mol*'s "3D Label" on it
  // (StructureSelectionsLabel3D with customText: the measurement label's path). → true when made
  async function freeLabel(t, text, size, at, oy, op, oz) {   // (molsel) size: Mol*'s textSize; → {ref: the label's own cell, at: the middle it is drawn at} or null
    try {
      const { StateTransforms } = L.plugin, E = L.structure.StructureElement;
      const r = await comp(t, 'label part'); if (!r || !r.obj || !r.obj.data) { if (r) await plugin.build().delete(r.ref).commit(); return null; }
      const sd = r.obj.data; let c = null; try { const sp = sd.boundary.sphere; c = [sp.center[0], sp.center[1], sp.center[2]]; } catch (e) { c = null; }
      const bundle = E.Bundle.fromSubStructure(structure.obj.data, sd); await plugin.build().delete(r.ref).commit();
      const s = await plugin.build().toRoot().apply(StateTransforms.Model.MultiStructureSelectionFromBundle, { selections: [{ key: 'a', ref: structure.ref, bundle }], isTransitive: true, label: 'Label' }, { dependsOn: [structure.ref] }).commit();
      if (!s) return null; comps.push(s.ref);
      const x = await plugin.build().to(s).apply(StateTransforms.Representation.StructureSelectionsLabel3D, { customText: text, textSize: size, textColor: 0x111827, background: true, backgroundColor: 0xffffff, backgroundOpacity: op || 0.85, backgroundMargin: 0.25, borderWidth: 0, offsetY: oy || 0, offsetZ: oz || 0, attachment: at || 'middle-center', scaleByRadius: false }).commit();
      return c && x ? { ref: x.ref, at: c } : null;
    } catch (e) { return null; }
  }
  /* (molsel) the residues of a part, each as its own test and its name for a label: "Tyr 72" (an amino acid's three letters as a word), a ligand by its name ("ATP"),
     anything else its name and number; " (A)" after it when the file has more than one chain of protein or nucleic acid. → [{t, text}], or null; LAB_EACH + 1 at most */
  const AA3 = new Set(['ALA', 'ARG', 'ASN', 'ASP', 'CYS', 'GLN', 'GLU', 'GLY', 'HIS', 'ILE', 'LEU', 'LYS', 'MET', 'PHE', 'PRO', 'SER', 'THR', 'TRP', 'TYR', 'VAL', 'SEC', 'PYL', 'MSE', 'HID', 'HIE', 'HIP', 'CYX', 'ASX', 'GLX']);
  function resName(c, a, n, et) { return et === 'non-polymer' ? n : (AA3.has(n) ? n[0] + n.slice(1).toLowerCase() : n) + ' ' + a + (et === 'polymer' && polyChains > 1 ? ' (' + c + ')' : ''); }
  async function labResidues(t) {
    const r = await comp(t, 'label residues'); const sd = r && r.obj && r.obj.data;
    try {
      if (!sd) return null; const P = L.structure.StructureProperties, loc = L.structure.StructureElement.Location.create(sd), seen = new Set(), out = [];
      for (const u of sd.units) { loc.unit = u; const el = u.elements; for (let i = 0; i < el.length; i++) { loc.element = el[i];
        const c = String(P.chain.auth_asym_id(loc)), a = +P.residue.auth_seq_id(loc), n = String(P.atom.label_comp_id(loc)), k = c + ':' + a + ':' + n; if (seen.has(k)) continue; seen.add(k);
        const ci = id(c), ai = int(a), ni = id(n); if (!ci || !ai || !ni) continue;
        out.push({ t: `(and ${t} (= atom.auth_asym_id ${ci}) (= atom.auth_seq_id ${ai}) (= atom.label_comp_id ${ni.toUpperCase()}))`, text: resName(c, a, n, String(P.entity.type(loc))).slice(0, 60) });
        if (out.length > LAB_EACH) return out; } }
      return out;
    } catch (e) { return null; } finally { if (r) { try { await plugin.build().delete(r.ref).commit(); } catch (e) { /* (gone) */ } } }
  }
  /* (molsel) every label's size and place for the camera as it is (or, with size only, for the distance d a move is going to). A label's letters take labFrac of the
     picture's height whatever its depth (its textSize follows its distance; Mol*'s textSize 1 draws a backing about 1 Å high, letters about half of it, and labW wide,
     measured), and a label sits LAB_OZ before its part toward the camera (in front of the atoms it names; less when the camera is close). Then, in the
     order highlights first and then the list's, each label takes the first place of LAB_PLACES (on its part; just above, below, right, left; then farther) where it
     overlaps no label placed before it and stays inside the picture, else the place where it overlaps least. All of it is arithmetic on the camera and the labels'
     middles: the same view gives the same picture (stills, exports, the show). Called by look, setView, reset and render, at the end of a move, and when a hand's turn
     or zoom of the live view has stopped */
  const LAB_PLACES = [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [0, -2], [2, 0], [-2, 0], [2, 1], [-2, 1], [2, -1], [-2, -1], [0, 3], [0, -3]];
  // (a backing's width for textSize 1, in Å: its letters (measured in Chromium: i l 1 . space about 0.2, W M m w 0.6, other capitals 0.45, the rest 0.38) and 0.4 of margin)
  const labW = t => [...String(t)].reduce((w, c) => w + (/[il1.,:;'|! ]/.test(c) ? 0.2 : /[WMmw]/.test(c) ? 0.6 : /[A-Z]/.test(c) ? 0.45 : 0.38), 0.4);
  const labOz = (hi, dep) => Math.max(0, Math.min(hi ? 7 : 5, 0.3 * dep));
  // (how far a label comes toward the camera: at least labOz, and as far as just behind Mol*'s near plane (the front of the molecule's sphere, at least 5 Å from the eye),
  // so that no atom stands in front of a label and cuts its words: its size makes up for the nearer place, and it is drawn at the same point of the picture)
  const labNear = (v, hi, dep) => { const R = plugin && plugin.canvas3d && plugin.canvas3d.camera.state.radius > 0 ? plugin.canvas3d.camera.state.radius : 0, nd = Math.max(5, R ? v.d - R : 5) + (hi ? 0.6 : 1.2); return Math.max(Math.min(labOz(hi, dep), dep - 1), Math.min(dep - nd, 0.85 * dep)); };
  const labTs = (dep, oz) => labFrac ? Math.max(0.05, 4 * TAN * labFrac * (dep - oz)) : labFix * 0.5;
  function labPlan(v, W, H, layout) {
    const z = rot(v.q, [0, 0, 1]), X = rot(v.q, [1, 0, 0]), Y = rot(v.q, [0, 1, 0]), e = [v.c[0] + z[0] * v.d, v.c[1] + z[1] * v.d, v.c[2] + z[2] * v.d], asp = W / Math.max(1, H), out = labs.map(() => null), boxes = [];
    const order = labs.map((x, i) => i).sort((a, b) => (labs[b].hi ? 1 : 0) - (labs[a].hi ? 1 : 0) || a - b);
    const ovl = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const outA = b => { const w = b[2] - b[0], h = b[3] - b[1], iw = Math.max(0, Math.min(b[2], asp / 2) - Math.max(b[0], -asp / 2)), ih = Math.max(0, Math.min(b[3], 0.5) - Math.max(b[1], -0.5)); return w * h - iw * ih; };
    for (const i of order) {
      const lb = labs[i], r = [lb.at[0] - e[0], lb.at[1] - e[1], lb.at[2] - e[2]], dep = -dot3(r, z), oz = labNear(v, lb.hi, dep); if (!(dep - oz > 0.5)) continue;
      const ts = labTs(dep, oz), k = 2 * TAN * (dep - oz), f = ts / k, sx = dot3(r, X) / dep / (2 * TAN), sy = dot3(r, Y) / dep / (2 * TAN);   // (f: a backing's height as a share of the picture's)
      const bh = 1.03 * f, bw = labW(lb.text) * f, oy0 = lb.hi ? 1.15 * ts : 0, cy0 = sy + (lb.hi ? oy0 / k + bh / 2 : 0);
      let pick = [0, 0];
      if (layout) { let bs = Infinity; for (const [px, py] of LAB_PLACES) { const cx = sx + px * (bw + bh) / 2 * (Math.abs(px) > 1 ? 1.5 : 1), cy = cy0 + py * bh * 1.08, b = [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2];
          const sc = boxes.reduce((s, x) => s + ovl(b, x), 0) + outA(b); if (sc < 1e-12) { pick = [px, py]; bs = 0; break; } if (sc < bs - 1e-12) { bs = sc; pick = [px, py]; } } }
      else pick = lb.pick || [0, 0];
      const cx = sx + pick[0] * (bw + bh) / 2 * (Math.abs(pick[0]) > 1 ? 1.5 : 1), cy = cy0 + pick[1] * bh * 1.08; boxes.push([cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2]);
      out[i] = { ts, oz, ox: (cx - sx) * k, oy: oy0 + (cy - cy0) * k, pick, box: boxes[boxes.length - 1] };
    }
    return out;
  }
  function fitLabels(opt) {   // → a promise of the number of labels changed
    opt = opt || {};
    const run = async () => {
      if (!labs.length || !plugin || !plugin.canvas3d || !structure) return 0;
      const vp = plugin.canvas3d.camera.viewport, W = vp && vp.width > 0 ? vp.width : 400, H = vp && vp.height > 0 ? vp.height : 300, v = okView(opt.view) ? unit(opt.view) : getView().view, layout = !opt.sizeOnly;
      const sig = JSON.stringify([v, W, H, labFrac, labFix, labVer, layout]); if (sig === labSig) return 0;
      const plan = labPlan(v, W, H, layout), T = L.plugin.StateTransforms.Representation.StructureSelectionsLabel3D, b = plugin.build(); let n = 0;
      plan.forEach((p, i) => { const lb = labs[i]; if (!p) return; if (layout) lb.pick = p.pick; lb.box = p.box; const ox = layout ? p.ox : lb.ox, oy = layout ? p.oy : lb.oy;
        const oz = layout ? p.oz : lb.oz;   // (a size for a move's end keeps the label where it is along its ray: the move's camera brings it there)
        if (Math.abs(p.ts - lb.ts) < 1e-4 * p.ts && Math.abs(ox - lb.ox) < 1e-3 && Math.abs(oy - lb.oy) < 1e-3 && Math.abs(oz - lb.oz) < 1e-3) return;
        lb.ts = p.ts; lb.ox = ox; lb.oy = oy; lb.oz = oz; n++; b.to(lb.ref).update(T, old => Object.assign({}, old, { textSize: p.ts, offsetX: ox, offsetY: oy, offsetZ: oz })); });
      if (n) await b.commit();
      labSig = sig; if (n) plugin.canvas3d.commit(true); return n;
    };
    labQ = labQ.then(run, run).catch(() => 0); return labQ;
  }
  // (molsel) the labels as placed now (for the editor's checks): [{text, box: [x0, y0, x1, y1] as shares of the picture's height from its middle, y up, ts}]
  function labelsNow() { return { labels: labs.map(lb => ({ text: lb.text, box: lb.box ? lb.box.map(x => Math.round(x * 1e4) / 1e4) : null, ts: Math.round(lb.ts * 1e3) / 1e3, hi: lb.hi })), frac: labFrac }; }
  function bg(m) {
    const none = !(typeof m.bg === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.bg));
    plugin.canvas3d.setProps({ transparentBackground: none, renderer: { backgroundColor: none ? 0xffffff : color(m.bg, 0xffffff) } });
  }

  // the camera as SiliCoDraw keeps it: q = the camera's turn (a unit quaternion [x, y, z, w]; [0, 0, 0, 1] looks along -z with y up), c = the
  // point looked at, d = the distance to it (Å); the field of view stays Mol*'s own (45°)
  const rot = (q, v) => { const [x, y, z, w] = q, ux = y * v[2] - z * v[1], uy = z * v[0] - x * v[2], uz = x * v[1] - y * v[0];
    return [v[0] + 2 * (w * ux + y * uz - z * uy), v[1] + 2 * (w * uy + z * ux - x * uz), v[2] + 2 * (w * uz + x * uy - y * ux)]; };
  const norm = v => { const n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function getView() {
    const s = plugin.canvas3d.camera.getSnapshot(), t = [...s.target], p = [...s.position];
    const zv = norm([p[0] - t[0], p[1] - t[1], p[2] - t[2]]), xv = norm(cross(s.up, zv)), yv = cross(zv, xv);
    const m00 = xv[0], m01 = yv[0], m02 = zv[0], m10 = xv[1], m11 = yv[1], m12 = zv[1], m20 = xv[2], m21 = yv[2], m22 = zv[2], tr = m00 + m11 + m22;
    let q;
    if (tr > 0) { const k = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / k, (m02 - m20) / k, (m10 - m01) / k, k / 4]; }
    else if (m00 > m11 && m00 > m22) { const k = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [k / 4, (m01 + m10) / k, (m02 + m20) / k, (m21 - m12) / k]; }
    else if (m11 > m22) { const k = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / k, k / 4, (m12 + m21) / k, (m02 - m20) / k]; }
    else { const k = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / k, (m12 + m21) / k, k / 4, (m10 - m01) / k]; }
    const n = Math.hypot(...q) || 1, r6 = v => Math.round(v * 1e6) / 1e6, r3 = v => Math.round(v * 1e3) / 1e3;
    return { view: { q: q.map(v => r6(v / n)), c: t.map(r3), d: r3(Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2])) }, hand };
  }
  async function setView(m) {
    stopAnim(); hand = false; const v = m.view;
    if (!v || !Array.isArray(v.q) || v.q.length !== 4 || !Array.isArray(v.c) || v.c.length !== 3 || !v.q.every(isFinite) || !v.c.every(isFinite) || !(+v.d > 0)) throw new Error('not a view');
    const n = Math.hypot(...v.q) || 1, q = v.q.map(x => x / n), c = v.c.map(Number), z = rot(q, [0, 0, 1]), up = rot(q, [0, 1, 0]), d = Math.min(1e6, +v.d);
    plugin.canvas3d.camera.setState({ target: c, position: [c[0] + z[0] * d, c[1] + z[1] * d, c[2] + z[2] * d], up, ...rads(c, z, d) }, num(m.ms, 0, 10000, 0));
    plugin.canvas3d.commit(true);
    if (labs.length) { if (num(m.ms, 0, 10000, 0) > 0) fitLabels({ view: { q, c, d }, sizeOnly: true }); else await fitLabels(); }   // (molsel)
    return {};
  }
  async function reset(m) { stopAnim(); hand = false; plugin.managers.camera.reset(undefined, 0); r0 = 0; try { camTo(getView().view); } catch (e) { /* (item 94: the near plane kept in front of the atoms; nothing drawn yet) */ } plugin.canvas3d.commit(true); if (labs.length) await fitLabels(); await new Promise(r => setTimeout(r, 30)); return getView(); }

  async function render(m) {   // a still at w × h px: PNG bytes, transferred
    const w = Math.round(num(m.w, 1, MAX_PX, 400)), h = Math.round(num(m.h, 1, MAX_PX, 300));
    if (labs.length) await fitLabels();   // (molsel) the labels placed for this view (the picture's shape is the frame's: the editor sizes it so)
    const H = plugin.helpers.viewportScreenshot, v = H.behaviors.values.value;
    try { plugin.managers.interactivity.lociHighlights.clearHighlights(); } catch (e) { /* (nothing highlighted) */ }
    try { plugin.managers.interactivity.lociSelects.deselectAll(); } catch (e) { /* (nothing selected: a Shift+click in the live view marks a selection, item 74) */ }
    const none = !(typeof m.bg === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.bg));
    H.behaviors.values.next(Object.assign({}, v, { transparent: none && m.transparent !== false, axes: { name: 'off', params: {} }, resolution: { name: 'custom', params: { width: w, height: h } } }));
    plugin.canvas3d.setProps({ postprocessing: m.quality === 'print' ? {
      occlusion: { name: 'on', params: { multiScale: { name: 'off', params: {} }, radius: 5, bias: 0.8, blurKernelSize: 15, blurDepthBias: 0.5, samples: 32, resolutionScale: 1, color: 0, transparentThreshold: 0.4 } },
      outline: { name: 'on', params: { scale: 1, color: 0, threshold: 0.33, includeTransparent: true } } } : { occlusion: { name: 'off', params: {} }, outline: { name: 'off', params: {} } } });
    const uri = await H.getImageDataUri();
    if (live) plugin.canvas3d.setProps({ postprocessing: { occlusion: { name: 'off', params: {} }, outline: { name: 'off', params: {} } } });
    if (typeof uri !== 'string' || !uri.startsWith('data:image/png;base64,')) throw new Error('no picture');
    const bin = atob(uri.slice(22)), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return { png: u8.buffer, w, h, _transfer: [u8.buffer] };
  }

  /* (phase 3) the slideshow's 3D steps, played here frame by frame on the camera: move = from one view to another (q by the shorter way round, c in a line, d
     geometrically), or a turn about an axis of the screen by deg (any amount: 360 is a whole turn, which a move between two views could not show); spin = keeps
     turning about an axis (deg per second) until the next step; focus = the view that frames a part (zoom to a selection). Every other camera message stops a
     move or spin still running, and so does a hand on the structure in the show */
  const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qaxis = (ax, deg) => { const t = deg * Math.PI / 360, s = Math.sin(t); return ax === 'x' ? [s, 0, 0, Math.cos(t)] : ax === 'z' ? [0, 0, s, Math.cos(t)] : [0, s, 0, Math.cos(t)]; };
  // the camera after the molecule turned by deg about the screen's axis (right-hand rule: + about y brings its front to the right); the editor works it out the same way (molTurn)
  const turned = (v, ax, deg) => ({ q: qmul(v.q, qaxis(ax, -deg)), c: v.c.slice(), d: v.d });
  const slerp = (a, b, u) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const bb = d < 0 ? b.map(x => -x) : b; d = Math.abs(d); if (d > 0.9995) { const r = a.map((x, i) => x + (bb[i] - x) * u), n = Math.hypot(...r); return r.map(x => x / n); }
    const th = Math.acos(d), s = Math.sin(th), k0 = Math.sin((1 - u) * th) / s, k1 = Math.sin(u * th) / s; return a.map((x, i) => x * k0 + bb[i] * k1); };
  const okView = v => v && Array.isArray(v.q) && v.q.length === 4 && v.q.every(x => typeof x === 'number' && isFinite(x)) && Math.hypot(...v.q) > 1e-6 && Array.isArray(v.c) && v.c.length === 3 && v.c.every(x => typeof x === 'number' && isFinite(x)) && typeof v.d === 'number' && v.d > 0 && v.d < 1e7;
  const unit = v => { const n = Math.hypot(...v.q); return { q: v.q.map(x => x / n), c: v.c.map(Number), d: Math.min(1e6, +v.d) }; };
  /* (item 94) Mol*'s near plane lies at the camera's distance minus the camera's radius (the one its reset fitted to the molecule, at least 5 Å from the eye), so a camera
     brought close to a part (or a small molecule drawn as spheres) cut open the atoms in front, which then showed their grey insides. The radius given with each view is
     now that fitted radius, made larger only when atoms in the picture come closer than it allows: then the near plane goes 2.2 Å before the nearest of them (5 Å at least).
     A view that cut nothing keeps its radius, so its depth fog, its stills and its exports are as before */
  let r0 = 0;
  const rads = (c, z, d) => { const r = depth(c, z, d); return r > 0 ? { radius: r } : {}; };
  function depth(c, z, d) {
    if (!r0) { const s = plugin.canvas3d.camera.state; r0 = s && s.radius > 0 ? s.radius : 0; } if (!r0) return undefined;
    const P = points(); if (!P || !P.n) return r0;
    const e = [c[0] + z[0] * d, c[1] + z[1] * d, c[2] + z[2] * d], a = P.a; let m = Infinity;
    for (let i = 0; i < a.length; i += 3) { const x = a[i] - e[0], y = a[i + 1] - e[1], w = a[i + 2] - e[2], t = -(x * z[0] + y * z[1] + w * z[2]); if (t <= 0 || t >= m) continue; if (x * x + y * y + w * w - t * t < (t + 3) * (t + 3)) m = t; }
    const near = Math.max(5, m - 2.2); return d - r0 > near ? Math.max(r0, d - near) : r0;
  }
  function camTo(v) { const z = rot(v.q, [0, 0, 1]), up = rot(v.q, [0, 1, 0]), c = v.c, d = v.d; plugin.canvas3d.camera.setState({ target: c, position: [c[0] + z[0] * d, c[1] + z[1] * d, c[2] + z[2] * d], up, ...rads(c, z, d) }, 0); plugin.canvas3d.commit(true); }
  function stopAnim() { if (anim) cancelAnimationFrame(anim); anim = 0; }
  const ease = (k, u) => k === 'lin' ? u : u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);   // (gently in and out, as the editor's motion paths)
  /* (item 94) the way from one view to another, at u (0 to 1, already eased). The owner found the zoom to a part still moved in phases ("the zoom could still be
     improved in moving and rotating ... in a smoother way"): round 4 turned first, then came in, each on its own clock. Now it is ONE move in which the point looked
     at, the turn and the distance change together, on the "fly-to" way of van Wijk & Nuij (2003): the point looked at and the turn go on one shared progress p, the
     picture's height w (∝ the distance) follows their optimal pan-and-zoom curve, so a far move or a large turn pulls back a little in the middle (never below the
     nearer end, never past either end: no overshoot), and the length of the way says how long it wants (op way). A turn counts as a pan of TURN_W × the angle × the
     picture's height (pulling back during a large turn keeps the part's surroundings in view and the camera out of the atoms). If the way would still bring atoms
     up to Mol*'s near plane (5 Å before the camera: they would be cut open on screen) where neither end has them, it pulls back a bit more in the middle (a sine
     bump, zero at both ends). Both ends are exact; p rises all the way (the turn and the point looked at never go back) */
  const FOV_H = 2 * Math.tan(Math.PI / 8), RHO = Math.SQRT2, TURN_W = 0.35, NEAR = 5;
  // (mol20) top: the largest picture height on the way (where the curve turns back, if it does on the way, else the larger end)
  function flyTo(w0, w1, U) {
    const r2 = RHO * RHO;
    if (!(U > 1e-6 * Math.max(w0, w1))) { const k = Math.log(w1 / w0); return { S: Math.abs(k) / RHO, top: Math.max(w0, w1), at: s => ({ u: 0, w: w0 * Math.exp(Math.sign(k) * RHO * s) }) }; }
    const b = i => (w1 * w1 - w0 * w0 + (i ? -1 : 1) * r2 * r2 * U * U) / (2 * (i ? w1 : w0) * r2 * U), r = i => Math.log(-b(i) + Math.sqrt(b(i) * b(i) + 1)), r0 = r(0), r1 = r(1);
    return { S: (r1 - r0) / RHO, top: r0 < 0 && r1 > 0 ? w0 * Math.cosh(r0) : Math.max(w0, w1), at: s => ({ u: w0 / r2 * Math.cosh(r0) * Math.tanh(RHO * s + r0) - w0 / r2 * Math.sinh(r0), w: w0 * Math.cosh(r0) / Math.cosh(RHO * s + r0) }) };
  }
  /* (mol20) the turn of a way at p (0 to 1). The direction looked along swings on the shortest arc between its ends, and the up is the old up laid flat on each
     picture on the way: no roll at any moment and never upside down, when the end's up is the old up laid flat too (Zoom to a part makes it so, qLook). Between
     views that differ in roll, the two ups are blended and laid flat. A way that looks almost along its up on the way (within about 20°, straight down on the part),
     turns right round, or swaps up and down, keeps the plain slerp. Both ends are exact */
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], flat = (u, z) => { const k = dot3(u, z); return [u[0] - z[0] * k, u[1] - z[1] * k, u[2] - z[2] * k]; };
  function qBasis(Y, z) {   // the turn whose camera has up Y and looks from z (both unit, at right angles)
    const X = cross(Y, z), m00 = X[0], m11 = Y[1], m22 = z[2], tr = m00 + m11 + m22; let q;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(Y[2] - z[1]) / s, (z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; }
    else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (Y[0] + X[1]) / s, (z[0] + X[2]) / s, (Y[2] - z[1]) / s]; }
    else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(Y[0] + X[1]) / s, s / 4, (z[1] + Y[2]) / s, (z[0] - X[2]) / s]; }
    else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(z[0] + X[2]) / s, (z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; }
    const n = Math.hypot(...q); return q.map(x => x / n);
  }
  function orient(a, b) {
    const sl = p => slerp(a, b, p), z0 = norm(rot(a, [0, 0, 1])), z1 = norm(rot(b, [0, 0, 1])), u0 = norm(rot(a, [0, 1, 0])), u1 = norm(rot(b, [0, 1, 0])), cz = dot3(z0, z1);
    if (cz < -0.995) return sl;
    const om = Math.acos(Math.min(1, cz)), so = Math.sin(om), zAt = p => so < 1e-6 ? z1 : norm([0, 1, 2].map(i => (Math.sin((1 - p) * om) * z0[i] + Math.sin(p * om) * z1[i]) / so));
    const f1 = flat(u0, z1), l1 = Math.hypot(...f1), same = l1 > 0.35 && Math.hypot(f1[0] / l1 - u1[0], f1[1] / l1 - u1[1], f1[2] / l1 - u1[2]) < 2e-3;
    if (!same && dot3(u0, u1) < -0.5) return sl;
    const upAt = same ? () => u0 : p => [0, 1, 2].map(i => u0[i] * (1 - p) + u1[i] * p);
    for (let j = 0; j <= 32; j++) if (Math.hypot(...flat(upAt(j / 32), zAt(j / 32))) < 0.35) return sl;
    return p => { if (p <= 0) return a; if (p >= 1) return b; const z = zAt(p); return qBasis(norm(flat(upAt(p), z)), z); };
  }
  // the atoms Mol* would cut open with the camera at view v: closer than the near plane (+1 Å) in front of the eye, inside the picture (a wide cone), or within 2 Å of the eye
  function clipped(p, v) {
    const z = rot(v.q, [0, 0, 1]), e = [v.c[0] + z[0] * v.d, v.c[1] + z[1] * v.d, v.c[2] + z[2] * v.d], a = p.a, k = Math.tan(Math.PI * 35 / 180); let n = 0;
    for (let i = 0; i < a.length; i += 3) { const x = a[i] - e[0], y = a[i + 1] - e[1], w = a[i + 2] - e[2], r2 = x * x + y * y + w * w; if (r2 > 49) continue;
      const t = -(x * z[0] + y * z[1] + w * z[2]); if (r2 < 4 || t > 0 && t < NEAR + 1 && r2 - t * t < (t * k + 1) * (t * k + 1)) n++; }
    return n;
  }
  /* (mol20) how far a way may pull back. The owner asked again for a smoother move to the ligand: going in to a part from farther away (the ends' distances 2 × apart
     or more) the distance now only comes nearer, every frame (going out: only farther); the fly-to curve's pull-back is then made smaller until its top is the far
     end (its turn and its move along still share one progress). Between about equal distances (a move from one part to another, or a large turn in place) it may
     still pull back, up to 3 × at equal distances, less as the ends differ (smoothly: no step in behavior). Atoms in the way can still ask for a little more (below) */
  const topCap = (w0, w1) => { const lo = Math.min(w0, w1), hi = Math.max(w0, w1), g = Math.max(0, (lo / hi - 0.5) / 0.5); return hi * (1 + 2 * g * g); };
  const WAYS = new Map();   // (the extra pull-back of a way, by its two ends: the show's frames and the pictures on the way ask for the same way again and again)
  function path(m) {
    const from = okView(m.from) ? unit(m.from) : getView().view, ax = ['x', 'y', 'z'].includes(m.axis) ? m.axis : 'y', deg = num(m.deg, -36000, 36000, 0);
    const to = m.turn ? turned(from, ax, deg) : okView(m.to) ? unit(m.to) : null; if (!to) throw new Error('not a view');
    if (m.turn) return { to, len: Math.abs(deg) / 90, th: Math.abs(deg) * Math.PI / 180, at: u => turned(from, ax, deg * u) };
    const dq = Math.min(1, Math.abs(from.q[0] * to.q[0] + from.q[1] * to.q[1] + from.q[2] * to.q[2] + from.q[3] * to.q[3])), th = 2 * Math.acos(dq), Q = orient(from.q, to.q);
    const dc = Math.hypot(to.c[0] - from.c[0], to.c[1] - from.c[1], to.c[2] - from.c[2]), w0 = from.d * FOV_H, w1 = to.d * FOV_H, cap = topCap(w0, w1);
    let U = Math.hypot(dc, TURN_W * th * Math.sqrt(w0 * w1)), F = flyTo(w0, w1, U);
    if (F.top > cap * (1 + 1e-9)) { let lo = 0, hi = U; for (let i = 0; i < 48; i++) { const mid = (lo + hi) / 2; if (flyTo(w0, w1, mid).top > cap) hi = mid; else lo = mid; } U = lo; F = flyTo(w0, w1, U); }
    const k01 = x => Math.max(0, Math.min(1, x));
    const raw = (v, b) => { if (v <= 0) return from; if (v >= 1) return to; const s = F.S * v, a = F.at(s), p = U > 0 && F.S > 0 ? k01(a.u / U) : v;
      return { q: Q(p), c: from.c.map((x, i) => x + (to.c[i] - x) * p), d: a.w / FOV_H * (1 + b * Math.sin(Math.PI * v)) }; };
    const key = JSON.stringify([from, to]); let b = WAYS.get(key);
    if (b === undefined) { b = 0; const P = points();
      if (P && P.n) { const lim = Math.max(clipped(P, from), clipped(P, to)), bad = bb => { for (let j = 1; j < 24; j++) if (clipped(P, raw(j / 24, bb)) > lim) return true; return false; };
        while (b < 1.5 && bad(b)) b = Math.round((b + 0.15) * 100) / 100;
        WAYS.set(key, b); if (WAYS.size > 64) WAYS.delete(WAYS.keys().next().value); } }
    return { to, len: F.S * (1 + b), th, at: u => raw(u, b) };
  }
  // (item 94) how long a way wants: its length on the fly-to curve (a step's own time is the user's: the editor offers this when a zoom's part is set); (mol20) and at
  // least 0.6 s + 0.4 s per 60° of turn, so a large turn never whirls (180°: 1.8 s; eased, its fastest moment stays near 3° a frame at 60 frames a second)
  const wayMs = (len, th) => Math.round(10 * Math.max(0.8, Math.min(4, Math.max(0.7 + 0.6 * len, 0.6 + 1.2 * (th || 0) / Math.PI)))) * 100;
  function way(m) { if (!plugin) throw new Error('not started'); const p = path(m); return { len: Math.round(p.len * 1e3) / 1e3, ms: wayMs(p.len, p.th) }; }
  function move(m) {
    stopAnim(); if (!plugin) throw new Error('not started'); hand = m.hand === true;
    const { to, at } = path(m), ms = num(m.ms, 0, 120000, 0), k = m.ease === 'lin' ? 'lin' : 'io';
    if (!ms) { camTo(to); if (labs.length) fitLabels(); return {}; }
    if (labs.length) fitLabels({ view: to, sizeOnly: true });   // (molsel) the labels take the size they will have at the end; their places are made again there
    const t0 = performance.now(), step = () => { const u = Math.min(1, (performance.now() - t0) / ms); camTo(at(ease(k, u))); anim = u < 1 ? requestAnimationFrame(step) : 0; if (!anim && labs.length) fitLabels(); };
    anim = requestAnimationFrame(step); return {};
  }
  // (3D round 4) the camera put at u (0 to 1) of a move, eased as the show eases it: the editor's Play draws its in-between pictures here
  function pose(m) { stopAnim(); hand = false; if (!plugin) throw new Error('not started'); const { at } = path(m); camTo(at(ease(m.ease === 'lin' ? 'lin' : 'io', num(m.u, 0, 1, 1)))); return getView(); }
  function spin(m) {
    stopAnim(); if (!plugin) throw new Error('not started'); hand = false;
    const from = okView(m.from) ? unit(m.from) : getView().view, ax = ['x', 'y', 'z'].includes(m.axis) ? m.axis : 'y', dps = num(m.deg, -720, 720, 0);
    camTo(from); if (!dps) return {};
    const t0 = performance.now(), step = () => { camTo(turned(from, ax, dps * (performance.now() - t0) / 1000)); anim = requestAnimationFrame(step); };
    anim = requestAnimationFrame(step); return {};
  }
  /* (3D round 4) Zoom to a part: the owner found the camera barely changed ("it doesn't change rotation or how zoomed in the thing is"): the view kept its
     direction, so a part on the far side was looked at through the rest of the molecule (the close camera then sat inside the atoms in front of it), and the distance
     always framed the part loosely. Now the camera turns, by the smallest turn that does it, to a side from which nothing stands between it and the part (the atoms in
     the cone from the camera to the part are counted for directions all round; the way it looks now wins when it is as clear), and comes as close as m.close asks:
     the part's sphere fills about 45 % ('little'), 80 % ('close', the default) or 125 % ('very') of the picture's shorter side; it never moves farther away than it
     was. m.turn === false keeps the direction (the view as before round 4, for a caller that asks for it) */
  const CLOSE = { little: 0.45, close: 0.8, very: 1.25 };
  // the atoms' places (water left out: it is not drawn), at most 24,000 of them, spread over the whole structure; made once per file
  function points() {
    if (pts) return pts;
    const s = structure && structure.obj && structure.obj.data; if (!s) return null;
    const P = L.structure.StructureProperties, loc = L.structure.StructureElement.Location.create(s), step = Math.max(1, Math.ceil(s.elementCount / 24000)), a = [];
    let k = 0, cx = 0, cy = 0, cz = 0;
    for (const u of s.units) { loc.unit = u; const el = u.elements, C = u.conformation; for (let i = 0; i < el.length; i++) { if (k++ % step) continue; loc.element = el[i];
      if (P.entity.type(loc) === 'water') continue; const x = C.x(el[i]), y = C.y(el[i]), z = C.z(el[i]); if (!isFinite(x + y + z)) continue; a.push(x, y, z); cx += x; cy += y; cz += z; } }
    const n = a.length / 3; WAYS.clear(); pts = { a: Float64Array.from(a), n, c: n ? [cx / n, cy / n, cz / n] : [0, 0, 0] }; return pts;
  }
  // the turn that takes the unit direction a to b by the shortest way (a quaternion)
  function qFromTo(a, b) {
    const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    if (d < -0.999999) { let ax = cross([1, 0, 0], a); if (Math.hypot(...ax) < 1e-6) ax = cross([0, 1, 0], a); ax = norm(ax); return [ax[0], ax[1], ax[2], 0]; }
    const c = cross(a, b), q = [c[0], c[1], c[2], 1 + d], n = Math.hypot(...q); return q.map(x => x / n);
  }
  /* (item 94) the side to look at a part from: the owner asked for "the best possible view of the ligand its zooming on". Round 4 counted the atoms inside the cone
     from the eye to the part's outer sphere and kept the way it looked when that count was within 2 atoms of the best: so one or two atoms right over a small ligand
     (which hide all of it) still counted as "clear". Now every candidate direction is scored by how much OF THE PART ITSELF is hidden: each of its atoms (at most 64,
     spread over it) is projected toward the camera, with the perspective of the camera's distance, onto a grid of 1.6 Å cells, and is hidden when an atom of the rest
     lies in its cell or a next one, in front of it (by more than 1 Å) and before the eye. The score is the share hidden plus a small cost of the turn (a tenth per
     half turn), so of two about as clear sides the nearer wins; the way it looks now stays when it is within 0.12 of the clearest. Candidates: the way it looks now,
     from the structure's middle out through the part, and 160 directions spread over the sphere. All of it is plain arithmetic on the same atoms: the same part
     from the same view gives the same answer in every frame (stills, the show, the presenter view, exports) */
  function hiddenShare(P, sets, own, c, d, u) {   // (mol20) the share hidden of each set of places (the part's atoms, its pocket's), with one grid of what stands in front
    let e1 = Math.abs(u[0]) < 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 1, 0]); e1 = norm(e1); const e2 = cross(u, e1), G = new Map(), cs = 1.6, a = P.a;
    const prj = (x, y, z) => { const X = x - c[0], Y = y - c[1], Z = z - c[2], t = X * u[0] + Y * u[1] + Z * u[2]; if (t >= d - 1) return null; const k = d / (d - t); return [t, (X * e1[0] + Y * e1[1] + Z * e1[2]) * k, (X * e2[0] + Y * e2[1] + Z * e2[2]) * k]; };
    const reach = d + 30;
    for (let i = 0; i < a.length; i += 3) { if (own.has(i)) continue; const X = a[i] - c[0], Y = a[i + 1] - c[1], Z = a[i + 2] - c[2]; if (X * X + Y * Y + Z * Z > reach * reach) continue;
      const q = prj(a[i], a[i + 1], a[i + 2]); if (!q) continue; const key = Math.floor(q[1] / cs) * 4096 + Math.floor(q[2] / cs), m = G.get(key); if (m === undefined || q[0] > m) G.set(key, q[0]); }
    return sets.map(S => { if (!S || !S.length) return 0; let h = 0;
      for (let j = 0; j < S.length; j += 3) { const q = prj(S[j], S[j + 1], S[j + 2]); if (!q) { h++; continue; } const gx = Math.floor(q[1] / cs), gy = Math.floor(q[2] / cs); let hid = false;
        for (let dx = -1; dx <= 1 && !hid; dx++) for (let dy = -1; dy <= 1; dy++) { const m = G.get((gx + dx) * 4096 + gy + dy); if (m !== undefined && m > q[0] + 1) { hid = true; break; } }
        if (hid) h++; }
      return h / (S.length / 3); });
  }
  /* the part's atoms (at most 64, spread over it), the places in points() that are the part's own (they hide nothing of it), and (mol20) its pocket: the atoms of the
     rest within 4.5 Å of it (at most 96, spread over them; only for a part of at most 600 atoms, a ligand rather than a chain), so the side chosen shows what it binds to */
  function partAtoms(s) {
    const P = points(); if (!P || !P.n || !s) return null;
    const loc = L.structure.StructureElement.Location.create(s), all = []; for (const u of s.units) { loc.unit = u; const el = u.elements, C = u.conformation; for (let i = 0; i < el.length; i++) { const x = C.x(el[i]), y = C.y(el[i]), z = C.z(el[i]); if (isFinite(x + y + z)) all.push(x, y, z); } }
    const n = all.length / 3; if (!n) return null; const step = Math.max(1, Math.ceil(n / 64)), part = []; for (let i = 0; i < n; i += step) part.push(all[i * 3], all[i * 3 + 1], all[i * 3 + 2]);
    const K = new Set(); for (let i = 0; i < n; i++) K.add(all[i * 3].toFixed(3) + ',' + all[i * 3 + 1].toFixed(3) + ',' + all[i * 3 + 2].toFixed(3));
    const own = new Set(), a = P.a; for (let i = 0; i < a.length; i += 3) if (K.has(a[i].toFixed(3) + ',' + a[i + 1].toFixed(3) + ',' + a[i + 2].toFixed(3))) own.add(i);
    let pocket = [];
    if (n <= 600) { const cs = 4.5, cell = (x, y, z) => Math.floor(x / cs) + ',' + Math.floor(y / cs) + ',' + Math.floor(z / cs), H = new Map();
      for (let i = 0; i < n; i++) { const k = cell(all[i * 3], all[i * 3 + 1], all[i * 3 + 2]); if (!H.has(k)) H.set(k, []); H.get(k).push(i); }
      const near = []; for (let i = 0; i < a.length; i += 3) { if (own.has(i)) continue; const gx = Math.floor(a[i] / cs), gy = Math.floor(a[i + 1] / cs), gz = Math.floor(a[i + 2] / cs); let hit = false;
        for (let dx = -1; dx <= 1 && !hit; dx++) for (let dy = -1; dy <= 1 && !hit; dy++) for (let dz = -1; dz <= 1 && !hit; dz++) { const L2 = H.get((gx + dx) + ',' + (gy + dy) + ',' + (gz + dz)); if (!L2) continue;
          for (const j of L2) { const x = a[i] - all[j * 3], y = a[i + 1] - all[j * 3 + 1], z = a[i + 2] - all[j * 3 + 2]; if (x * x + y * y + z * z < cs * cs) { hit = true; break; } } }
        if (hit) near.push(i); }
      const ps = Math.max(1, Math.ceil(near.length / 96)); for (let j = 0; j < near.length; j += ps) pocket.push(a[near[j]], a[near[j] + 1], a[near[j] + 2]); }
    return { P, part, own, pocket };
  }
  // (mol20) how broad the part looks from u: the root of the two spreads of its atoms across the picture (a flat ring seen edge on: 0; face on: the most)
  function spread(part, u) {
    let e1 = Math.abs(u[0]) < 0.9 ? cross(u, [1, 0, 0]) : cross(u, [0, 1, 0]); e1 = norm(e1); const e2 = cross(u, e1), n = part.length / 3; if (n < 3) return 0;
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; for (let j = 0; j < part.length; j += 3) { const p = [part[j], part[j + 1], part[j + 2]], x = dot3(p, e1), y = dot3(p, e2); sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
    const vx = sxx / n - (sx / n) ** 2, vy = syy / n - (sy / n) ** 2, cv = sxy / n - sx * sy / (n * n); return Math.sqrt(Math.max(0, vx * vy - cv * cv));
  }
  /* (mol20) the score of a side: the share of the part hidden, plus 0.3 × the share of its pocket hidden (the residues it binds to should show too), plus a tenth per half
     turn (of two about as good sides the nearer wins), less 0.08 × how broad the part looks there against the broadest side (a flat ligand face on, not edge on) */
  function clearSide(c, d, z0, A) {
    if (!A) return z0;
    const C = [z0], out = [c[0] - A.P.c[0], c[1] - A.P.c[1], c[2] - A.P.c[2]], ol = Math.hypot(...out);
    if (ol > 1e-3) C.push(out.map(x => x / ol));   // (from the middle of the structure out through the part)
    const N = 160, g = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), t = g * i; C.push([Math.cos(t) * r, y, Math.sin(t) * r]); }
    const sp = C.map(u => spread(A.part, u)), spm = Math.max(...sp) || 1;
    const sc = C.map((u, i) => { const [hl, hp] = hiddenShare(A.P, [A.part, A.pocket], A.own, c, d, u); return hl + 0.3 * hp - 0.08 * sp[i] / spm; }), best = Math.min(...sc);
    if (sc[0] <= best + 0.12) return z0;   // (the way it looks now, when it is about as good: no turn)
    let k = 0, ks = Infinity; for (let i = 1; i < C.length; i++) { const ang = Math.acos(Math.max(-1, Math.min(1, dot3(C[i], z0)))), s = sc[i] + 0.1 * ang / Math.PI; if (s < ks - 1e-12) { ks = s; k = i; } }
    return C[k];
  }
  // the turn whose camera looks along z (from the part to the camera) with its up as near the up it had as can be (the old up laid flat on the new picture: no roll,
  // no flip upside down); when the old up is almost along z, the smallest turn from z0 (it carries the up along)
  function qLook(q0, z0, z) {
    const up0 = rot(q0, [0, 1, 0]), dd = dot3(up0, z);
    if (Math.abs(dd) > 0.97) { const q = qmul(qFromTo(z0, z), q0), n = Math.hypot(...q); return q.map(x => x / n); }
    const q = qBasis(norm(flat(up0, z)), z); return dot3(q, q0) + q[3] * q0[3] < 0 ? q.map(x => -x) : q;
  }
  async function focus(m) {   // the view that shows the atoms of a selection, from m.view (else from where the camera looks now)
    const t = test(m.sel); if (!t || !structure) throw new Error('no such part');
    const r = await comp(t, 'focus'); const s = r && r.obj && r.obj.data; let sph = null, A = null;
    try { sph = s && s.boundary && s.boundary.sphere; } catch (e) { sph = null; }
    if (m.turn !== false) try { A = partAtoms(s); } catch (e) { A = null; }
    if (r) await plugin.build().delete(r.ref).commit();
    if (!sph || !(sph.radius >= 0)) throw new Error('nothing matches');
    const v = okView(m.view) ? unit(m.view) : getView().view, r3 = x => Math.round(x * 1e3) / 1e3, r6 = x => Math.round(x * 1e6) / 1e6; let c = [sph.center[0], sph.center[1], sph.center[2]];
    const vp = plugin.canvas3d.camera.viewport, wh = isFinite(+m.aspect) && +m.aspect > 0 ? num(m.aspect, 0.05, 20, 1) : vp && vp.width > 0 && vp.height > 0 ? vp.width / vp.height : 1, asp = Math.min(1, wh);   // (Mol*'s 45° is the height's: a tall picture is held by its width; aspect: the picture's width / height, from the editor, so the stills and the show's frame agree)
    // (item 94) framed with a margin of 3 Å around the part (about the first shell of atoms that touch a ligand: its pocket stays readable)
    const R = Math.max(5, sph.radius + 3), fill = CLOSE[m.close] || CLOSE.close, tn = Math.tan(Math.PI / 8); let d = Math.min(v.d, Math.max(10, R / (fill * tn * asp)));   // (at least 10 Å: Mol*'s near plane is 5 Å from the camera)
    let q = v.q;
    if (m.turn !== false) { const z0 = norm(rot(v.q, [0, 0, 1])), z = clearSide(c, d, z0, A); if (z !== z0) q = qLook(v.q, z0, z); }
    /* (mol20) centered and framed on what the picture shows of the part, not its sphere: the point looked at is the middle of the part's extent across the picture,
       and the distance makes that extent (with its 3 Å margin) fill the same share of the picture's height or width, whichever holds it (a long ligand seen from its
       side fills the frame; the sphere round it left it small). Never farther than it was, never nearer than 10 Å, as before */
    if (A && A.part.length >= 3) { const X = rot(q, [1, 0, 0]), Y = rot(q, [0, 1, 0]); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let j = 0; j < A.part.length; j += 3) { const p = [A.part[j] - c[0], A.part[j + 1] - c[1], A.part[j + 2] - c[2]], x = dot3(p, X), y = dot3(p, Y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (isFinite(x0 + x1 + y0 + y1)) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; c = c.map((v2, i) => v2 + X[i] * mx + Y[i] * my);
        const hy = (y1 - y0) / 2 + 3, hx = (x1 - x0) / 2 + 3, need = Math.max(hy, hx / wh, 5 / asp); d = Math.min(v.d, Math.max(10, need / (fill * tn))); } }
    const out = { q: q.map(r6), c: c.map(r3), d: r3(d) };
    let ms = 0; try { const p = path({ from: v, to: out }); ms = wayMs(p.len, p.th); } catch (e) { ms = 0; }   // (how long the way there wants: the editor offers it as the step's time)
    return { view: out, ms };
  }

  // the live view: the editor shows this frame over the element (or a slide) and the pointer turns it (Mol*'s own trackball)
  // (3D round 3) its pixels while live: Mol*'s 'auto' draws one pixel per CSS pixel on a phone, a blurry view on a 2x or 3x screen (the owner's iPhone); while live it
  // draws at the screen's own density, at most 2x (Mol*'s own pixelScale limit, and a phone's GPU). Off again: Mol*'s default. A desktop at 1x or 2x draws as before
  /* (molsel) what a selection holds, for the editor's list of what is selected and its search: the residues of m.sel (all of the structure when none) as
     [chain, number, name, kind] (kind p: protein or nucleic acid, l: a ligand, w: water), in the file's order, at most m.max (MAX_RES); atoms: how many atoms; more: there
     were more residues than that. Only plain words and whole numbers go back (the editor checks them again) */
  function resOf(sd, max, skip) {
    const P = L.structure.StructureProperties, loc = L.structure.StructureElement.Location.create(sd), seen = new Set(), list = []; let atoms = 0, more = false;
    for (const u of sd.units) { loc.unit = u; const el = u.elements; for (let i = 0; i < el.length; i++) { loc.element = el[i]; atoms++;
      const c = String(P.chain.auth_asym_id(loc)), a = +P.residue.auth_seq_id(loc), n = String(P.atom.label_comp_id(loc)), k = c + ':' + a + ':' + n; if (seen.has(k)) continue; seen.add(k);
      if (skip && skip.has(k)) continue; if (!/^[A-Za-z0-9]{1,8}$/.test(c) || !Number.isInteger(a) || Math.abs(a) > 999999 || !/^[A-Za-z0-9]{1,8}$/.test(n)) continue;
      if (list.length >= max) { more = true; continue; } const et = String(P.entity.type(loc)); list.push([c, a, n, et === 'water' ? 'w' : et === 'non-polymer' ? 'l' : 'p']); } }
    return { list, atoms, more };
  }
  async function residues(m) {
    if (!structure) throw new Error('no structure loaded');
    const max = Math.round(num(m.max, 1, MAX_RES, MAX_RES));
    if (!m.sel) return resOf(structure.obj.data, max);
    const t = test(m.sel); if (!t) throw new Error('no such part');
    const r = await comp(t, 'residues'); try { const sd = r && r.obj && r.obj.data; return sd ? resOf(sd, max) : { list: [], atoms: 0, more: false }; } finally { if (r) await plugin.build().delete(r.ref).commit(); }
  }
  /* (molsel) "within r Å of" a part: the residues of the rest that have an atom within r Å (0.5 to 15) of an atom of the part, whole residues, water only when m.water;
     a grid of cells r wide over the part's atoms, every atom of the structure looked up in its cell and the next ones → as residues() (the part's own residues left out) */
  async function near(m) {
    if (!structure) throw new Error('no structure loaded');
    const t = test(m.sel); if (!t) throw new Error('no such part');
    const rr = num(m.r, 0.5, 15, 5), r2 = rr * rr, max = Math.round(num(m.max, 1, 5000, 2000)), comp0 = await comp(t, 'near');
    try {
      const sd = comp0 && comp0.obj && comp0.obj.data; if (!sd) return { list: [], atoms: 0, more: false };
      const G = new Map(), cell = (x, y, z) => Math.floor(x / rr) + ',' + Math.floor(y / rr) + ',' + Math.floor(z / rr), own = new Set(), P = L.structure.StructureProperties, loc = L.structure.StructureElement.Location.create(sd);
      for (const u of sd.units) { loc.unit = u; const el = u.elements, C = u.conformation; for (let i = 0; i < el.length; i++) { loc.element = el[i]; own.add(String(P.chain.auth_asym_id(loc)) + ':' + (+P.residue.auth_seq_id(loc)) + ':' + String(P.atom.label_comp_id(loc)));
        const x = C.x(el[i]), y = C.y(el[i]), z = C.z(el[i]); if (!isFinite(x + y + z)) continue; const k = cell(x, y, z); let a = G.get(k); if (!a) G.set(k, a = []); a.push(x, y, z); } }
      const all = structure.obj.data, la = L.structure.StructureElement.Location.create(all), hit = new Set();
      for (const u of all.units) { la.unit = u; const el = u.elements, C = u.conformation; for (let i = 0; i < el.length; i++) { const x = C.x(el[i]), y = C.y(el[i]), z = C.z(el[i]); if (!isFinite(x + y + z)) continue;
        const gx = Math.floor(x / rr), gy = Math.floor(y / rr), gz = Math.floor(z / rr); let close = false;
        for (let dx = -1; dx <= 1 && !close; dx++) for (let dy = -1; dy <= 1 && !close; dy++) for (let dz = -1; dz <= 1 && !close; dz++) { const a = G.get((gx + dx) + ',' + (gy + dy) + ',' + (gz + dz)); if (!a) continue;
          for (let j = 0; j < a.length; j += 3) { const ex = a[j] - x, ey = a[j + 1] - y, ez = a[j + 2] - z; if (ex * ex + ey * ey + ez * ez <= r2) { close = true; break; } } }
        if (!close) continue; la.element = el[i]; if (!m.water && String(P.entity.type(la)) === 'water') continue;
        hit.add(String(P.chain.auth_asym_id(la)) + ':' + (+P.residue.auth_seq_id(la)) + ':' + String(P.atom.label_comp_id(la))); } }
      // the residues hit, in the file's order (the part's own ones left out)
      const skip = new Set(); const ra = L.structure.StructureElement.Location.create(all);
      for (const u of all.units) { ra.unit = u; const el = u.elements; for (let i = 0; i < el.length; i++) { ra.element = el[i]; const k = String(P.chain.auth_asym_id(ra)) + ':' + (+P.residue.auth_seq_id(ra)) + ':' + String(P.atom.label_comp_id(ra)); if (!hit.has(k) || own.has(k)) skip.add(k); } }
      const out = resOf(all, max, skip); out.r = rr; return out;
    } finally { if (comp0) await plugin.build().delete(comp0.ref).commit(); }
  }

  function crisp(on) { try { const d = Number(window.devicePixelRatio) || 1; plugin.canvas3dContext.setProps(on ? { resolutionMode: 'scaled', pixelScale: Math.max(1, Math.min(2, d)) } : { resolutionMode: 'auto', pixelScale: 1 }); } catch (e) { /* (an older Mol*: its own choice stays) */ } }
  function setLive(m) { live = !!m.on; showKeys = live && m.keys === true; keep = live && !showKeys && m.keep === true; if (!keep) { kp = null; turnP = false; } host().style.cursor = keep ? 'grab' : ''; if (!live) stopAnim(); crisp(live); fit(num(m.w, 1, 4000, 400), num(m.h, 1, 4000, 300));
    plugin.canvas3d.setProps({ postprocessing: { occlusion: { name: 'off', params: {} }, outline: { name: 'off', params: {} } } }); plugin.canvas3d.commit(true); return {}; }

  // the box's own check, which the tests ask for: every way out tried from here, each must fail (connect-src, img-src, the sandbox)
  async function probe(m) {
    const out = {}, base = String(location.href).replace(/[^/]*$/, ''), t = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
    const tryP = async (k, f) => { try { out[k] = 'ALLOWED: ' + String(await t(4000, Promise.resolve().then(f))).slice(0, 60); } catch (e) { out[k] = 'blocked'; } };
    const csp = []; const onv = e => csp.push(e.effectiveDirective); addEventListener('securitypolicyviolation', onv);
    await tryP('fetch', () => fetch(base + 'mol-frame.js').then(r => r.status));
    await tryP('fetchApi', () => fetch(new URL('/api/storage', location.href).href).then(r => r.status));
    await tryP('fetchOther', () => fetch('http://127.0.0.1:9/x').then(r => r.status));
    await tryP('xhr', () => new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open('GET', new URL('/api/storage', location.href).href); x.onload = () => res(x.status); x.onerror = () => rej(new Error('x')); x.send(); }));
    await tryP('websocket', () => new Promise((res, rej) => { const w = new WebSocket('ws://127.0.0.1:9/'); w.onopen = () => res('open'); w.onerror = () => rej(new Error('x')); }));
    await tryP('imgOther', () => new Promise((res, rej) => { const i = new Image(); i.onload = () => res('loaded'); i.onerror = () => rej(new Error('x')); i.src = 'http://127.0.0.1:9/p.png'; }));
    await tryP('imgServer', () => new Promise((res, rej) => { const i = new Image(); i.onload = () => res('loaded'); i.onerror = () => rej(new Error('x')); i.src = new URL('/brand/icon-16.png', location.href).href; }));
    await tryP('scriptOther', () => new Promise((res, rej) => { const s = document.createElement('script'); s.onload = () => res('loaded'); s.onerror = () => rej(new Error('x')); s.src = 'http://127.0.0.1:9/s.js'; document.head.appendChild(s); }));
    await tryP('styleOther', () => new Promise((res, rej) => { const s = document.createElement('link'); s.rel = 'stylesheet'; s.onload = () => res('loaded'); s.onerror = () => rej(new Error('x')); s.href = 'http://127.0.0.1:9/s.css'; document.head.appendChild(s); }));
    await tryP('parentDocument', () => parent.document.title);
    await tryP('topLocation', () => top.location.href);
    await tryP('topNavigate', () => { top.location.href = 'about:blank#escaped'; return 'set'; });
    await tryP('localStorage', () => localStorage.length);
    await tryP('sessionStorage', () => sessionStorage.length);
    await tryP('indexedDB', () => new Promise((res, rej) => { const r = indexedDB.open('x'); r.onsuccess = () => res('opened'); r.onerror = () => rej(new Error('x')); }));
    await tryP('cookie', () => { document.cookie = 'a=1'; if (!document.cookie) throw new Error('none'); return document.cookie; });
    await tryP('caches', () => caches.open('x').then(() => 'opened'));
    await tryP('blobWorker', () => new Promise((res, rej) => { const w = new Worker(URL.createObjectURL(new Blob(['postMessage(1)'], { type: 'text/javascript' }))); w.onmessage = () => res('ran'); w.onerror = e => { e.preventDefault(); rej(new Error('x')); }; }));
    await tryP('serverWorker', () => new Promise((res, rej) => { const w = new Worker(base + 'mol-frame.js'); w.onmessage = () => res('ran'); w.onerror = e => { e.preventDefault(); rej(new Error('x')); }; setTimeout(() => rej(new Error('x')), 2000); }));
    await tryP('frame', () => new Promise((res, rej) => { const n = csp.length, f = document.createElement('iframe'); f.onload = () => setTimeout(() => csp.slice(n).includes('frame-src') ? rej(new Error('x')) : res('loaded'), 50); f.src = 'data:text/html,x'; document.body.appendChild(f); setTimeout(() => rej(new Error('x')), 2000); }).finally(() => document.querySelectorAll('iframe').forEach(f => f.remove())));   // (a refused frame still fires load, with an empty page: the policy's report says it)
    await tryP('popup', () => { const w = open('about:blank'); if (!w) throw new Error('null'); return 'opened'; });
    await tryP('form', () => new Promise((res, rej) => { const f = document.createElement('form'); f.action = 'http://127.0.0.1:9/'; f.method = 'post'; f.target = '_top'; document.body.appendChild(f); try { f.submit(); } catch (e) { rej(e); } setTimeout(() => rej(new Error('x')), 500); }));
    await tryP('opener', () => { if (window.opener) return 'has an opener'; throw new Error('none'); });
    out.origin = String(self.origin);
    await new Promise(r => setTimeout(r, 200));
    removeEventListener('securitypolicyviolation', onv);
    return { probe: out, csp };
  }

  const OPS = { init, load, look, render, getView, setView, reset, live: setLive, move, pose, way, spin, focus, probe, info: () => info || {}, residues, near, labels: labelsNow };   // (molsel: residues, near, labels)
  let busy = Promise.resolve();
  addEventListener('message', e => {
    if (e.source !== parent) return;   // only the editor that holds this frame
    const m = e.data;
    if (!m || typeof m !== 'object' || typeof m.op !== 'string' || !Object.prototype.hasOwnProperty.call(OPS, m.op)) return;
    const id = Number.isInteger(m.id) ? m.id : 0;
    busy = busy.then(async () => {   // one at a time, in order
      try { const r = await OPS[m.op](m) || {}; const tr = r._transfer; delete r._transfer; say(Object.assign({ id, ok: true }, r), tr); }
      catch (err) { say({ id, ok: false, error: String(err && err.message || err).replace(/[^\w .,:;()'\-]/g, ' ').slice(0, 200) }); }
    });
  });
  say({ op: 'ready', viewer: !!L });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', main, { once: true }); else main();
})();
