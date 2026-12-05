// SiliCoDraw's 3D viewer frame (item 14): runs Mol* (lib/molstar/molstar.js) inside a sealed frame and talks to the editor only by messages.
// The editor opens lib/silicodraw/mol-frame.html in an <iframe sandbox="allow-scripts">, and the server sends that page its own policy (FRAME_CSP
// in serve.py): an opaque origin (no storage, no cookies, no access to the editor's page), no network at all (connect-src 'none'), pictures only
// from data: addresses. So neither Mol* nor a hostile structure file can reach the figures: what comes out is numbers, short words and PNG
// pictures, which the editor checks again. Messages: {id, op, ...} from the editor (its window only), {id, ok, ...} back; unasked: {op: 'ready'},
// {op: 'picked', text, at} (an atom clicked in the live view; at = {c, a, n, shift}: its chain, residue number and name and whether Shift was down, item 74), {op: 'moved'} (the view was turned by hand), {op: 'key', key, shift} (a key pressed in the live view:
// Esc on the canvas, every plain key in the slideshow, where the editor's show acts on it).
'use strict';
(function () {
  const MOL_MAX = 500000;   // atoms: the editor counts them in the file before it sends it; checked again here: an mmCIF or BinaryCIF file's atom rows before its model is built, every file's atoms after
  const MOL_SIMPLE = 200000;   // (phase 3) over this many atoms the look is the simple one (no surface, lower detail), whatever the editor asks
  const MAX_PX = 8192, MAX_PARTS = 200, MAX_MASK = 60, MAX_HL = 20;
  const L = window.molstar && window.molstar.lib;
  const say = (m, tr) => { try { parent.postMessage(m, '*', tr || []); } catch (e) { /* the editor went away */ } };
  let plugin = null, structure = null, comps = [], fmt = '', info = null, live = false, moveT = 0, showKeys = false, anim = 0, fitted = false;
  // keys while live: on the canvas only Esc goes to the editor (the rest are Mol*'s); in the slideshow (live with keys) every key without Ctrl / Alt / Cmd goes to the
  // editor's show and none to Mol* (its W / A / S / D would move the camera). Heard first: this listener is added before Mol* adds its own
  addEventListener('keydown', e => {
    if (!live) return;
    if (showKeys) { if (e.ctrlKey || e.metaKey || e.altKey || typeof e.key !== 'string' || e.key.length > 12) return; e.stopImmediatePropagation(); e.preventDefault(); say({ op: 'key', key: e.key.replace(/[^\w .,]/g, ''), shift: !!e.shiftKey }); return; }
    if (e.key === 'Escape') say({ op: 'key', key: 'Escape' });
  }, true);
  addEventListener('pointerdown', () => { if (showKeys) stopAnim(); }, true);   // a hand on the structure in the show: a step still moving it stops (the drag turns it from there)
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
    try { plugin.behaviors.interaction.click.subscribe(e => { if (!live || !e || !e.current) return; const t = lociText(e.current.loci); if (t) say({ op: 'picked', text: t, at: lociAt(e.current.loci, !!(e.modifiers && e.modifiers.shift)) }); }); } catch (e) { /* (no labels then) */ }
    try { plugin.canvas3d.didDraw.subscribe(() => { if (!live) return; clearTimeout(moveT); moveT = setTimeout(() => say({ op: 'moved' }), 150); }); } catch (e) { /* (the editor asks for the view at Done anyway) */ }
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
  function lociAt(loci, shift) {
    try {
      const S = L.structure, E = S && S.StructureElement;
      if (!E || !E.Loci.is(loci) || E.Loci.isEmpty(loci)) return null;
      const loc = E.Loci.getFirstLocation(loci); if (!loc) return null;
      const P = S.StructureProperties, c = String(P.chain.auth_asym_id(loc)), a = +P.residue.auth_seq_id(loc), n = String(P.atom.label_comp_id(loc));
      if (!/^[A-Za-z0-9]{1,4}$/.test(c) || !Number.isInteger(a) || Math.abs(a) > 999999) return null;
      return { c, a, n: /^[A-Za-z0-9]{1,5}$/.test(n) ? n : '', shift: !!shift };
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
    fmt = f; fitted = false;
    const chains = new Set(), ligands = new Set(); let bmin = Infinity, bmax = -Infinity;
    const P = L.structure.StructureProperties, loc = L.structure.StructureElement.Location.create(s);
    for (const u of s.units) { loc.unit = u; const el = u.elements; for (let i = 0; i < el.length; i++) { loc.element = el[i];
      if (chains.size < 500) chains.add(String(P.chain.auth_asym_id(loc)).slice(0, 8));
      const b = P.atom.B_iso_or_equiv(loc); if (b < bmin) bmin = b; if (b > bmax) bmax = b;
      if (ligands.size < 200 && P.entity.type(loc) === 'non-polymer') ligands.add(String(P.atom.label_comp_id(loc)).slice(0, 8)); } }
    info = { atoms: s.elementCount, residues: s.polymerResidueCount, chains: [...chains].sort(), ligands: [...ligands].sort(), models: nModels, bmin: isFinite(bmin) ? bmin : 0, bmax: isFinite(bmax) ? bmax : 0 };
    return info;
  }
  async function clear() { stopAnim(); if (structure || comps.length) { try { await plugin.clear(); } catch (e) { /* (nothing to clear) */ } } structure = null; comps = []; info = null; }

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
    // (item 74) what is hidden: the element's own hide parts, then the slideshow steps' parts hidden and shown in their order (mask: [{h: true = hide, sel}]), a later one over
    // an earlier one: a part shown after "hide all" comes back, a part hidden after it was shown goes again
    let H = hides.length ? `(or ${hides.join(' ')})` : '';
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
    const hl = await highlight(m, add, reps);
    let own = 0;
    for (const lb of labels) {
      const t = lb && test(lb.sel); if (!t) continue;
      const txt = typeof lb.text === 'string' ? lb.text.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 60) : '', at = lb.above === true ? 'bottom-center' : 'middle-center', oy = lb.above === true ? 1.5 : 0;   // (item 74: a highlight's label sits above its part, which stays in sight)
      if (txt && await freeLabel(shown(t), txt, num(m.labelSize, 0.5, 20, 2.6), at, oy)) { own++; continue; }   // (phase 3) a label's own words: Mol*'s 3D text label, at the middle of what it names
      await add(t, 'label', 'label', 'one', '#111827', { typeParams: { level: 'residue', textSize: num(m.labelSize, 0.5, 20, 2.6), attachment: at, background: true, backgroundColor: 0xffffff, backgroundOpacity: 0.85, backgroundMargin: 0.25, borderWidth: 0, offsetY: oy, offsetZ: 6 } });   // (dark text on a light backing, drawn in front of the atoms it names)
    }
    for (const c of old) { try { await plugin.build().delete(c).commit(); } catch (e) { /* (gone already) */ } }
    bg(m);
    if (!fitted) { fitted = true; try { plugin.managers.camera.reset(undefined, 0); } catch (e) { /* (no scene yet) */ } }   // (phase 3) the camera's depth range and fog fit this molecule once it is drawn: a view set right after a load (no reset first) was washed out by fog
    plugin.canvas3d.commit(true);   // (drawn now: a still asked for next shows this look, also without a camera change)
    return { comps: comps.length, simple, own, hl };
  }
  /* (item 74) the slideshow's Highlight part: hl = [{sel, mark: 'color' | 'dim', color: '#rrggbb'}] (at most MAX_HL). A small part (a residue, a residue name, a stretch of at most
     12 residues, the ligands, water) is also drawn as thick sticks, so a single residue reads on a projector; then mark 'color' paints the part in its color on every
     representation of the look (Mol*'s overpaint, so the cartoon's own run of the part takes the color without a gap), mark 'dim' makes everything else pale (Mol*'s
     transparency) and leaves the part its own colors. A hidden part stays hidden. → the number of highlights drawn */
  async function highlight(m, add, reps) {
    const list = (Array.isArray(m.hl) ? m.hl : []).slice(0, MAX_HL).map(x => {
      if (!x || typeof x !== 'object' || !x.sel || typeof x.sel !== 'object') return null;
      const t = test(x.sel); if (!t) return null;
      const k = x.sel.k, small = k === 'res' || k === 'resn' || k === 'ligands' || k === 'water' || k === 'range' && Math.abs(Math.round(+x.sel.b) - Math.round(+x.sel.a)) <= 12;
      return { t, small, dim: x.mark === 'dim', c: typeof x.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(x.color) ? x.color : '#ff00ff' };
    }).filter(Boolean);
    if (!list.length) return 0;
    const T = L.plugin.StateTransforms.Representation;
    for (const h of list) if (h.small) await add(h.t, 'highlight', 'ball-and-stick', h.dim ? 'element' : h.c, m.c1, { typeParams: { sizeFactor: 0.28 } });
    const paint = list.filter(h => !h.dim).map(h => ({ script: { language: 'mol-script', expression: script(h.t) }, color: parseInt(h.c.slice(1), 16), clear: false }));
    const dim = list.filter(h => h.dim).map(h => h.t);
    for (const r of reps) {
      if (paint.length) await plugin.build().to(r).apply(T.OverpaintStructureRepresentation3DFromScript, { layers: paint }).commit();
      if (dim.length) await plugin.build().to(r).apply(T.TransparencyStructureRepresentation3DFromScript, { layers: [{ script: { language: 'mol-script', expression: script(`(not (or ${dim.join(' ')}))`) }, value: 0.8 }] }).commit();
    }
    return list.length;
  }
  // a label with its own words (plain text, at most 60 characters) at the middle of the atoms of t: the atoms as a selection bundle, Mol*'s "3D Label" on it
  // (StructureSelectionsLabel3D with customText: the measurement label's path). → true when made
  async function freeLabel(t, text, size, at, oy) {
    try {
      const { StateTransforms } = L.plugin, E = L.structure.StructureElement;
      const r = await comp(t, 'label part'); if (!r || !r.obj || !r.obj.data) { if (r) await plugin.build().delete(r.ref).commit(); return false; }
      const bundle = E.Bundle.fromSubStructure(structure.obj.data, r.obj.data); await plugin.build().delete(r.ref).commit();
      const s = await plugin.build().toRoot().apply(StateTransforms.Model.MultiStructureSelectionFromBundle, { selections: [{ key: 'a', ref: structure.ref, bundle }], isTransitive: true, label: 'Label' }, { dependsOn: [structure.ref] }).commit();
      if (!s) return false; comps.push(s.ref);
      await plugin.build().to(s).apply(StateTransforms.Representation.StructureSelectionsLabel3D, { customText: text, textSize: size * 0.5, textColor: 0x111827, background: true, backgroundColor: 0xffffff, backgroundOpacity: 0.85, backgroundMargin: 0.25, borderWidth: 0, offsetY: oy || 0, offsetZ: 6, attachment: at || 'middle-center', scaleByRadius: false }).commit();
      return true;
    } catch (e) { return false; }
  }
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
    return { view: { q: q.map(v => r6(v / n)), c: t.map(r3), d: r3(Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2])) } };
  }
  function setView(m) {
    stopAnim(); const v = m.view;
    if (!v || !Array.isArray(v.q) || v.q.length !== 4 || !Array.isArray(v.c) || v.c.length !== 3 || !v.q.every(isFinite) || !v.c.every(isFinite) || !(+v.d > 0)) throw new Error('not a view');
    const n = Math.hypot(...v.q) || 1, q = v.q.map(x => x / n), c = v.c.map(Number), z = rot(q, [0, 0, 1]), up = rot(q, [0, 1, 0]), d = Math.min(1e6, +v.d);
    plugin.canvas3d.camera.setState({ target: c, position: [c[0] + z[0] * d, c[1] + z[1] * d, c[2] + z[2] * d], up }, num(m.ms, 0, 10000, 0));
    plugin.canvas3d.commit(true);
    return {};
  }
  async function reset(m) { stopAnim(); plugin.managers.camera.reset(undefined, 0); plugin.canvas3d.commit(true); await new Promise(r => setTimeout(r, 30)); return getView(); }

  async function render(m) {   // a still at w × h px: PNG bytes, transferred
    const w = Math.round(num(m.w, 1, MAX_PX, 400)), h = Math.round(num(m.h, 1, MAX_PX, 300));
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
  function camTo(v) { const z = rot(v.q, [0, 0, 1]), up = rot(v.q, [0, 1, 0]), c = v.c, d = v.d; plugin.canvas3d.camera.setState({ target: c, position: [c[0] + z[0] * d, c[1] + z[1] * d, c[2] + z[2] * d], up }, 0); plugin.canvas3d.commit(true); }
  function stopAnim() { if (anim) cancelAnimationFrame(anim); anim = 0; }
  const ease = (k, u) => k === 'lin' ? u : u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);   // (gently in and out, as the editor's motion paths)
  function move(m) {
    stopAnim(); if (!plugin) throw new Error('not started');
    const from = okView(m.from) ? unit(m.from) : getView().view, ax = ['x', 'y', 'z'].includes(m.axis) ? m.axis : 'y', deg = num(m.deg, -36000, 36000, 0);
    const to = m.turn ? turned(from, ax, deg) : okView(m.to) ? unit(m.to) : null; if (!to) throw new Error('not a view');
    const ms = num(m.ms, 0, 120000, 0), k = m.ease === 'lin' ? 'lin' : 'io';
    if (!ms) { camTo(to); return {}; }
    const t0 = performance.now(), at = u => m.turn ? turned(from, ax, deg * u) : { q: slerp(from.q, to.q, u), c: from.c.map((x, i) => x + (to.c[i] - x) * u), d: from.d * Math.pow(to.d / from.d, u) };
    const step = () => { const u = Math.min(1, (performance.now() - t0) / ms); camTo(at(ease(k, u))); anim = u < 1 ? requestAnimationFrame(step) : 0; };
    anim = requestAnimationFrame(step); return {};
  }
  function spin(m) {
    stopAnim(); if (!plugin) throw new Error('not started');
    const from = okView(m.from) ? unit(m.from) : getView().view, ax = ['x', 'y', 'z'].includes(m.axis) ? m.axis : 'y', dps = num(m.deg, -720, 720, 0);
    camTo(from); if (!dps) return {};
    const t0 = performance.now(), step = () => { camTo(turned(from, ax, dps * (performance.now() - t0) / 1000)); anim = requestAnimationFrame(step); };
    anim = requestAnimationFrame(step); return {};
  }
  async function focus(m) {   // the view that shows the atoms of a selection from where the camera looks now (or from m.view): its middle, at a distance that fits it
    const t = test(m.sel); if (!t || !structure) throw new Error('no such part');
    const r = await comp(t, 'focus'); const s = r && r.obj && r.obj.data; let sph = null;
    try { sph = s && s.boundary && s.boundary.sphere; } catch (e) { sph = null; }
    if (r) await plugin.build().delete(r.ref).commit();
    if (!sph || !(sph.radius >= 0)) throw new Error('nothing matches');
    const v = okView(m.view) ? unit(m.view) : getView().view, R = Math.max(6, sph.radius), r3 = x => Math.round(x * 1e3) / 1e3;
    return { view: { q: v.q, c: [sph.center[0], sph.center[1], sph.center[2]].map(r3), d: r3(R / Math.sin(Math.PI / 8) * 1.15) } };   // (Mol*'s field of view is 45°: the sphere fits with a margin; a small part, a ligand or a residue, keeps 6 Å around it in sight)
  }

  // the live view: the editor shows this frame over the element (or a slide) and the pointer turns it (Mol*'s own trackball)
  function setLive(m) { live = !!m.on; showKeys = live && m.keys === true; if (!live) stopAnim(); fit(num(m.w, 1, 4000, 400), num(m.h, 1, 4000, 300));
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

  const OPS = { init, load, look, render, getView, setView, reset, live: setLive, move, spin, focus, probe, info: () => info || {} };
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
})();
