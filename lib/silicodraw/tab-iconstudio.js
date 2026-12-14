/* SiliCoDraw's own code (MIT License). The Icon studio tab (item 34), first testable slice (first version, 2026-11-26).
   Design: my design notes (not published). Its final form is the editor itself on a studio page (decision 1a); that needs the
   big file, so this slice is a drawing surface of its own inside the tab, which saves REAL icons into My icons through the editor's own steps.
   - The icon box is 100 units, centered on 0, 0 (the frame of every built-in icon's d() and of My icons' svg). Shown large, with a 2.5-unit grid
     and keylines (design 3.2 / decision 7a). Parts can be parked outside the box: they are not saved.
   - Each part is painted by ROLE (main c1, accent c2, outline = main 45% darker, shade steps, a mix, white, ink, or a fixed color), so the icon
     recolors (design 3.6). The color math is the editor's own formula (mix / shade), compared with the editor's functions in the self-test.
   - Text from files (drafts, built-in markup, names) is data: the DOM is built with textContent / setAttribute of checked numbers and colors;
     the only markup that goes into the page is a built-in icon's drawing after svgScrub, and the saved icon passes svgScrub (via iconRead).
   - Drafts are files: assets/icon-draft-<id>.json through the store (one file per draft; written as you go, at most 0.7 s after a change).
   Nothing here talks to the network. */
(function () {
  'use strict';
  const KEY = 'iconstudio', NS = 'http://www.w3.org/2000/svg', LS = 'fig.tab.iconstudio.';
  const DRAFT_RE = /^assets\/icon-draft-([a-z0-9]{6,32})\.json$/;
  const BOX = 50, VIEW = 62.5, GRID = 2.5, TRACE = 47.5;        // the box is -50..50; the artboard shows -62.5..62.5 (a margin to park parts); a picture to trace fills -47.5..47.5 (the 95 units Fit to box uses)
  const INK = '#1f2937', WHITE = '#ffffff';                     // the library's dark ink and white (measured: style sheet, "fixed colors")
  // the most used default pairs of the built-in icons (measured, summary-output.txt "top pairs")
  const PAIRS = [['#d9dde3', '#4f6bb8'], ['#cfe3f5', '#4f6bb8'], ['#eef2f6', '#4f6bb8'], ['#6f86c8', '#e3955a'], ['#f6d0dc', '#c9527a'], ['#f6d9c8', '#d9824a'], ['#9bc47c', '#3f8f6b'], ['#e9d5f3', '#b07cc6'], ['#f3b6b6', '#d64545'], ['#cfe8d8', '#5fae8b']];
  const OTHER_PAIRS = [['#f6d0dc', '#c9527a'], ['#9bc47c', '#3f8f6b']];   // the preview's two recolorings
  const DARK_PAGE = '#1b1f27';                                   // the style sheet's dark page (the measurer's choice, design section 7)
  // the swatches, in the order the design lists them (3.2); the percent is in the tooltip; the word "role" is never shown
  const SWATCHES = [['c1', 'Main'], ['c2', 'Accent'], ['o', 'Outline (main 45% darker)'], ['mix:0.5', 'Mix of main and accent'], ['c1:-0.3', 'Main 30% darker'], ['c1:0.5', 'Main 50% lighter'],
    ['c2:-0.3', 'Accent 30% darker'], ['c2:0.5', 'Accent 50% lighter'], ['white', 'White (shine)'], ['ink', 'Ink (dark gray)']];
  const WIDTHS = [['Outline', 2.5], ['Thin outline', 2], ['Detail', 1.2]];
  const CORNERS = [['Square', 0], ['Soft', 2], ['Round', 3], ['Pill', 'pill']];
  const OPAC = [['Solid', 1], ['See-through', 0.8], ['Shine', 0.6]];
  // live symmetry of a part (design 3.3 "later": live mirror and 3, 4, 6, 8 copies around the center, baked at save)
  const SYMS = ['x', 'y', 'xy', 'r3', 'r4', 'r6', 'r8'];
  const SYM_NAMES = [['', 'None'], ['x', 'Mirror left-right'], ['y', 'Mirror up-down'], ['xy', 'Four ways'], ['r3', '3 around'], ['r4', '4 around'], ['r6', '6 around'], ['r8', '8 around']];
  const TOOLS = [['select', 'Select and move', 'V'], ['rect', 'Rectangle (rounded corners)', 'R'], ['ellipse', 'Ellipse', 'E'], ['line', 'Line', 'L'],
    ['shape', 'Pen: click for corners, drag for curves with handles', 'P'], ['pencil', 'Pencil: draw freely, becomes a smooth shape', 'B']];
  const TOOL_ICON = {   // our own constant drawings (24 x 24), never data
    select: '<path d="M6 4l12 7-5.5 1.5L10 18z"/>', rect: '<rect x="4" y="6" width="16" height="12" rx="3"/>', ellipse: '<ellipse cx="12" cy="12" rx="8.5" ry="6"/>',
    line: '<path d="M5 19L19 5"/>', shape: '<path d="M5 17L8 6l7 2 4 9z"/><circle cx="5" cy="17" r="1.4"/><circle cx="8" cy="6" r="1.4"/><circle cx="15" cy="8" r="1.4"/><circle cx="19" cy="17" r="1.4"/>',
    pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>'
  };

  /* ---------------- color: the editor's own formula (figure-editor.html: hex2rgb, mix, shade); the self-test compares them ---------------- */
  const HEX = /^#[0-9a-f]{6}$/;
  function hex6(v) {
    let s = String(v == null ? '' : v).trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s.slice(1).split('').map(c => c + c).join('');
    if (s === 'white') return WHITE; if (s === 'black') return '#000000';
    return HEX.test(s) ? s : null;
  }
  const rgb = h => { const n = parseInt(h.slice(1), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  function cMix(a, b, t) { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
  const cShade = (c, t) => t < 0 ? cMix(c, '#000000', -t) : cMix(c, '#ffffff', t);
  const ROLE_RE = /^(c1|c2|o)(:-?(0(\.\d+)?|1))?$|^mix:(0(\.\d+)?|1)(:-?(0(\.\d+)?|1))?$|^(white|ink|none)$|^#[0-9a-f]{6}$/;
  function col(role, c1, c2) {   // a role -> the color it paints with this pair
    if (!role || role === 'none') return 'none';
    if (role === 'white') return WHITE; if (role === 'ink') return INK;
    if (role[0] === '#') return role;
    const o = cShade(c1, -0.45);
    const mm = /^mix:([\d.]+)(?::(-?[\d.]+))?$/.exec(role); if (mm) { const v = cMix(c1, c2, +mm[1]); return mm[2] ? cShade(v, +mm[2]) : v; }   // a mix, or a shade of a mix (some built-in icons)
    const m = /^(c1|c2|o)(?::(-?[\d.]+))?$/.exec(role); if (!m) return 'none';
    const t = m[2] == null ? 0 : +m[2];
    const base = m[1] === 'c1' ? c1 : m[1] === 'c2' ? c2 : o;
    return t ? cShade(base, t) : base;
  }
  function roleName(role) {
    const s = SWATCHES.find(x => x[0] === role); if (s) return s[1];
    if (role === 'none') return 'None';
    if (role && role[0] === '#') return 'Fixed color ' + role + ' (does not follow main and accent)';
    const m = /^(c1|c2|o|mix)(?::(-?[\d.]+))?/.exec(role || ''); if (!m) return String(role);
    const t = +(m[2] || 0), w = m[1] === 'c1' ? 'Main' : m[1] === 'c2' ? 'Accent' : m[1] === 'o' ? 'Outline' : 'Mix';
    if (m[1] === 'mix') { const q = /^mix:([\d.]+)(?::(-?[\d.]+))?$/.exec(role) || []; const tt = +(q[2] || 0); return 'Mix of main and accent (' + Math.round(+q[1] * 100) + '% accent)' + (tt ? ', ' + Math.round(Math.abs(tt) * 100) + '% ' + (tt < 0 ? 'darker' : 'lighter') : ''); }
    return t ? w + ' ' + Math.round(Math.abs(t) * 100) + '% ' + (t < 0 ? 'darker' : 'lighter') : w;
  }
  const isFree = r => typeof r === 'string' && r[0] === '#';        // a fixed color other than white and ink
  const dist = (a, b) => { const A = rgb(a), B = rgb(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };

  /* ---------------- numbers, points, segments ---------------- */
  const f2 = n => { const v = Math.round(n * 100) / 100; return String(Object.is(v, -0) ? 0 : v); };
  const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const snapV = v => Math.round(v / GRID) * GRID;
  // every part as absolute segments: [['M',x,y], ['L',x,y], ['C',x1,y1,x2,y2,x,y], ['Z']]. Rect corners and ellipses as cubic arcs (k = 0.5523)
  const KAPPA = 0.5522847498;
  function segsOf(p) {
    if (p.k === 'path') return p.d;
    if (p.k === 'shape') return p.more && p.more.length ? contours(p).flatMap(c => shapeSegs(c.pts, c.closed)) : shapeSegs(p.pts, p.closed);
    if (p.k === 'ellipse') {
      const cx = p.x + p.w / 2, cy = p.y + p.h / 2, rx = p.w / 2, ry = p.h / 2, kx = rx * KAPPA, ky = ry * KAPPA;
      return [['M', cx + rx, cy], ['C', cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry], ['C', cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy],
        ['C', cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry], ['C', cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy], ['Z']];
    }
    const r = rxOf(p), x = p.x, y = p.y, w = p.w, h = p.h, k = r * KAPPA;   // rect
    if (!r) return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
    return [['M', x + r, y], ['L', x + w - r, y], ['C', x + w - r + k, y, x + w, y + r - k, x + w, y + r], ['L', x + w, y + h - r], ['C', x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h],
      ['L', x + r, y + h], ['C', x + r - k, y + h, x, y + h - r + k, x, y + h - r], ['L', x, y + r], ['C', x, y + r - k, x + r - k, y, x + r, y], ['Z']];
  }
  const rxOf = p => p.rx === 'pill' ? Math.min(p.w, p.h) / 2 : clamp(num(p.rx, 0), 0, Math.min(p.w, p.h) / 2);
  // a point shape: corner points join with straight lines; a smooth point is passed by a Catmull-Rom curve, written as cubic Beziers
  // (the curve memPath draws for membranes, design 3.3). pts: [[x, y, kind, inX, inY, outX, outY], ...]
  // kind 0 corner, 1 smooth (automatic), 2 smooth with handles (the two handles stay in one line), 3 free handles (each its own way).
  // The handles of kinds 2 and 3 are offsets from the point: the control points of the cubic Bezier on each side (the pen's handles).
  // A shape may have more outlines (holes, separate pieces): p.more = [{pts, closed}], drawn as one path (with p.rule evenodd for holes).
  const contours = p => [{ pts: p.pts, closed: p.closed, c: 0 }].concat((p.more || []).map((m, i) => ({ pts: m.pts, closed: m.closed, c: i + 1 })));
  const ctrOf = (p, c) => c ? p.more[c - 1] : p;   // the object that holds .pts and .closed of outline c
  function ctrl(pts, closed, i, side) {   // the control point of point i on its side ('in' or 'out'), absolute
    const n = pts.length, q = pts[i];
    if (q[2] >= 2) return side === 'in' ? [q[0] + (q[3] || 0), q[1] + (q[4] || 0)] : [q[0] + (q[5] || 0), q[1] + (q[6] || 0)];
    if (q[2] !== 1) return [q[0], q[1]];
    const P = j => closed ? pts[((j % n) + n) % n] : pts[clamp(j, 0, n - 1)], a = P(i - 1), b = P(i + 1), dx = (b[0] - a[0]) / 6, dy = (b[1] - a[1]) / 6;
    return side === 'in' ? [q[0] - dx, q[1] - dy] : [q[0] + dx, q[1] + dy];
  }
  function shapeSegs(pts, closed) {
    const n = pts.length; if (!n) return [];
    const S = [['M', pts[0][0], pts[0][1]]]; if (n === 1) return S;
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % n, a = pts[i], b = pts[j];
      if (!a[2] && !b[2]) { S.push(['L', b[0], b[1]]); continue; }
      const c1 = ctrl(pts, closed, i, 'out'), c2 = ctrl(pts, closed, j, 'in');
      if (c1[0] === a[0] && c1[1] === a[1] && c2[0] === b[0] && c2[1] === b[1]) { S.push(['L', b[0], b[1]]); continue; }
      S.push(['C', c1[0], c1[1], c2[0], c2[1], b[0], b[1]]);
    }
    if (closed) S.push(['Z']);
    return S;
  }
  // give point i explicit handles (kind 2, or 3 when kind3) equal to the ones it draws with now: the drawing does not change
  function freeze(pts, closed, i, kind3) {
    const q = pts[i]; if (q[2] >= 2) { if (kind3) q[2] = 3; return q; }
    const a = ctrl(pts, closed, i, 'in'), b = ctrl(pts, closed, i, 'out');
    pts[i] = [q[0], q[1], kind3 || !q[2] ? 3 : 2, a[0] - q[0], a[1] - q[1], b[0] - q[0], b[1] - q[1]]; return pts[i];
  }
  const handleLen = (x, y) => Math.hypot(x || 0, y || 0);
  // the point's kind from its handles: none -> corner, opposite and in one line -> smooth (2), else free (3)
  function kindOf(q) {
    const a = handleLen(q[3], q[4]), b = handleLen(q[5], q[6]); if (a < 1e-9 && b < 1e-9) return 0;
    if (a < 1e-9 || b < 1e-9) return 3;
    const cr = (q[3] * q[6] - q[4] * q[5]) / (a * b), dot = (q[3] * q[5] + q[4] * q[6]) / (a * b);
    return Math.abs(cr) < 2e-3 && dot < 0 ? 2 : 3;
  }
  // absolute segments (M L C Z) -> outlines of points with handles: EXACT (the same curves), so any part can be edited point by point
  function segsToContours(S) {
    const out = []; let cur = null, sx = 0, sy = 0;
    const setH = (q, side, dx, dy) => { while (q.length < 7) q.push(0); if (q[2] < 2) q[2] = 3; if (side === 'in') { q[3] = dx; q[4] = dy; } else { q[5] = dx; q[6] = dy; } };
    for (const s of S) {
      if (s[0] === 'M') { cur = { pts: [[s[1], s[2], 0]], closed: false }; out.push(cur); sx = s[1]; sy = s[2]; continue; }
      if (!cur || cur.closed) { cur = { pts: [[sx, sy, 0]], closed: false }; out.push(cur); }
      if (s[0] === 'L') cur.pts.push([s[1], s[2], 0]);
      else if (s[0] === 'C') { const a = cur.pts[cur.pts.length - 1]; if (s[1] !== a[0] || s[2] !== a[1]) setH(a, 'out', s[1] - a[0], s[2] - a[1]); const b = [s[5], s[6], 0]; if (s[3] !== s[5] || s[4] !== s[6]) setH(b, 'in', s[3] - s[5], s[4] - s[6]); cur.pts.push(b); }
      else if (s[0] === 'Z') {
        cur.closed = true; const P = cur.pts, f = P[0], l = P[P.length - 1];
        if (P.length > 1 && Math.abs(f[0] - l[0]) < 1e-6 && Math.abs(f[1] - l[1]) < 1e-6) { P.pop(); if (l[2] >= 2 && handleLen(l[3], l[4]) > 1e-9) setH(f, 'in', l[3], l[4]); }
      }
    }
    for (const c of out) {   // two points on one spot (a zero-length line, e.g. between the arcs of a pill): one point, the first one's handle in, the second one's out
      const P = c.pts; for (let i = 0; i < P.length && P.length > 1; i++) { const j = (i + 1) % P.length; if (!c.closed && j === 0) break; const a = P[i], b = P[j]; if (i !== j && Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) { const m = [a[0], a[1], 3, a.length >= 7 && a[2] >= 2 ? a[3] : 0, a.length >= 7 && a[2] >= 2 ? a[4] : 0, b.length >= 7 && b[2] >= 2 ? b[5] : 0, b.length >= 7 && b[2] >= 2 ? b[6] : 0]; P.splice(i, 1, m); P.splice(j > i ? i + 1 : 0, 1); i--; } }
    }
    for (const c of out) c.pts = c.pts.map(q => { if (q.length < 7) return [q[0], q[1], 0]; const k = kindOf(q); return k ? [q[0], q[1], k, q[3], q[4], q[5], q[6]] : [q[0], q[1], 0]; });
    return out.filter(c => c.pts.length >= 1);
  }
  // any part -> a point shape with the same drawing (rect, ellipse, curved part); nothing changes on screen
  function toShape(p) {
    if (p.k === 'shape') return p;
    const C = segsToContours(segsOf(p)); if (!C.length) return p;
    Object.assign(p, { k: 'shape', pts: C[0].pts, closed: C[0].closed }); if (C.length > 1) p.more = C.slice(1).map(c => ({ pts: c.pts, closed: c.closed })); else delete p.more;
    delete p.d; delete p.x; delete p.y; delete p.w; delete p.h; delete p.rx;
    return p;
  }
  // a general map (2 x 3 matrix [a, b, c, d, e, f]): turns, slants. Rectangles and ellipses stay boxes when the map keeps axes, else become point shapes
  function affinePart(p, M) {
    const ax = Math.abs(M[1]) < 1e-12 && Math.abs(M[2]) < 1e-12, sw = Math.abs(M[0]) < 1e-12 && Math.abs(M[3]) < 1e-12;
    if ((p.k === 'rect' || p.k === 'ellipse') && (ax || sw)) {
      if (ax) { mapPart(p, x => M[0] * x + M[4], y => M[3] * y + M[5]); return p; }
      const b = boxOf(p), cx = b.x + b.w / 2, cy = b.y + b.h / 2, nx = M[2] * cy + M[4], ny = M[1] * cx + M[5], w = Math.abs(M[2]) * b.h, h = Math.abs(M[1]) * b.w;   // a quarter turn: the box turns
      if (p.k === 'rect' && p.rx !== 'pill') p.rx = num(p.rx, 0) * Math.min(Math.abs(M[1]), Math.abs(M[2]));
      Object.assign(p, { x: nx - w / 2, y: ny - h / 2, w, h }); return p;
    }
    if (p.k === 'path') { p.d = mapSegs(p.d, M); return p; }
    toShape(p);
    const T = (x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]], L = (x, y) => [M[0] * x + M[2] * y, M[1] * x + M[3] * y];
    for (const c of contours(p)) for (let i = 0; i < c.pts.length; i++) { const q = c.pts[i], a = T(q[0], q[1]); if (q[2] >= 2) { const hi = L(q[3], q[4]), ho = L(q[5], q[6]); c.pts[i] = [a[0], a[1], q[2], hi[0], hi[1], ho[0], ho[1]]; } else c.pts[i] = [a[0], a[1], q[2]]; }
    if (M[0] * M[3] - M[1] * M[2] < 0) reverseShape(p);   // a mirror keeps the outline's direction the same way round (holes stay holes)
    return p;
  }
  function reverseShape(p) {   // the same drawing, points in the other order (handles swap sides)
    for (const c of contours(p)) { const R = c.pts.slice().reverse().map(q => q[2] >= 2 ? [q[0], q[1], q[2], q[5], q[6], q[3], q[4]] : q.slice()); ctrOf(p, c.c).pts = R; }
  }
  const rotM = (deg, cx, cy) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), r = v => Math.abs(v) < 1e-12 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-12 ? Math.sign(v) : v, C = r(c), S2 = r(s); return [C, S2, -S2, C, cx - C * cx + S2 * cy, cy - S2 * cx - C * cy]; };
  // split segment i -> i+1 of outline c at t (de Casteljau): a new point, the drawing unchanged
  function splitAt(p, c, i, t) {
    const o = ctrOf(p, c), P = o.pts, n = P.length, j = (i + 1) % n;
    const a0 = P[i], b0 = P[j], line = !a0[2] && !b0[2];
    if (line) { P.splice(i + 1, 0, [a0[0] + (b0[0] - a0[0]) * t, a0[1] + (b0[1] - a0[1]) * t, 0]); return i + 1; }
    const c1 = ctrl(P, o.closed, i, 'out'), c2 = ctrl(P, o.closed, j, 'in');
    if (a0[2] === 1) freeze(P, o.closed, i); if (b0[2] === 1) freeze(P, o.closed, j);
    const a = P[i], b = P[j], lp = (u, v) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
    const q0 = lp(a, c1), r = lp(c1, c2), q2 = lp(c2, b), s0 = lp(q0, r), s1 = lp(r, q2), m = lp(s0, s1);
    const put = (q, side, v) => { const dx = v[0] - q[0], dy = v[1] - q[1]; if (q[2] < 2) { if (Math.hypot(dx, dy) < 1e-9) return q; q = [q[0], q[1], 3, 0, 0, 0, 0]; } if (side === 'in') { q[3] = dx; q[4] = dy; } else { q[5] = dx; q[6] = dy; } return q; };
    P[i] = put(a, 'out', q0); P[j] = put(b, 'in', q2);
    const nq = [m[0], m[1], 2, s0[0] - m[0], s0[1] - m[1], s1[0] - m[0], s1[1] - m[1]]; nq[2] = kindOf(nq) || 0; if (!nq[2]) nq.length = 3;
    P.splice(i + 1, 0, nq); return i + 1;
  }
  // the segment of a shape nearest to (x, y): {c, i, t, d}
  function nearestSeg(p, x, y) {
    let best = null;
    for (const o of contours(p)) {
      const P = o.pts, n = P.length, segs = o.closed ? n : n - 1;
      for (let i = 0; i < segs; i++) {
        const j = (i + 1) % n, a = P[i], b = P[j], c1 = ctrl(P, o.closed, i, 'out'), c2 = ctrl(P, o.closed, j, 'in');
        for (let k = 0; k <= 48; k++) { const t = k / 48, u = 1 - t, X = u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b[0], Y = u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b[1], d = Math.hypot(X - x, Y - y); if (!best || d < best.d) best = { c: o.c, i, t, d }; }
      }
    }
    if (best) best.t = clamp(best.t, 0.02, 0.98);
    return best;
  }
  const nPoints = p => p.k === 'shape' ? contours(p).reduce((a, c) => a + c.pts.length, 0) : p.k === 'path' ? p.d.filter(s => s[0] !== 'Z').length : p.k === 'rect' ? (rxOf(p) ? 8 : 4) : 4;
  const segD = S => S.map(s => s[0] + (s.length > 1 ? s.slice(1).map(f2).join(' ') : '')).join('');
  // points along the segments (each curve at n steps): for boxes, hit tests and "Make points editable"
  function sample(S, n) {
    const out = []; let cx = 0, cy = 0, sx = 0, sy = 0;
    for (const s of S) {
      if (s[0] === 'M') { cx = sx = s[1]; cy = sy = s[2]; out.push([cx, cy, 1]); }
      else if (s[0] === 'L') { cx = s[1]; cy = s[2]; out.push([cx, cy]); }
      else if (s[0] === 'C') { for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * u * cx + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5], u * u * u * cy + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6]]); } cx = s[5]; cy = s[6]; }
      else if (s[0] === 'Z') { cx = sx; cy = sy; }
    }
    return out;
  }
  function boxOf(p) {   // the geometry's box (no stroke)
    if (p.k === 'rect' || p.k === 'ellipse') return { x: p.x, y: p.y, w: p.w, h: p.h };
    const P = sample(segsOf(p), 12); if (!P.length) return { x: 0, y: 0, w: 0, h: 0 };
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const q of P) { if (q[0] < a) a = q[0]; if (q[1] < b) b = q[1]; if (q[0] > c) c = q[0]; if (q[1] > d) d = q[1]; }
    return { x: a, y: b, w: c - a, h: d - b };
  }
  function inkBox(p) { const b = boxOf(p), h = p.stroke && p.stroke !== 'none' ? p.sw / 2 : 0; return { x: b.x - h, y: b.y - h, w: b.w + 2 * h, h: b.h + 2 * h }; }
  function unionBox(L, fn) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const p of L) { const q = (fn || boxOf)(p); a = Math.min(a, q.x); b = Math.min(b, q.y); c = Math.max(c, q.x + q.w); d = Math.max(d, q.y + q.h); }
    return isFinite(a) ? { x: a, y: b, w: c - a, h: d - b } : null;
  }
  // an axis-aligned map of a part (move, resize, flip): fx, fy map one coordinate each. Line widths stay (the drawn width rule, design 3.3)
  function mapPart(p, fx, fy) {
    if (p.k === 'rect' || p.k === 'ellipse') { const x1 = fx(p.x), x2 = fx(p.x + p.w), y1 = fy(p.y), y2 = fy(p.y + p.h); p.x = Math.min(x1, x2); p.y = Math.min(y1, y2); p.w = Math.abs(x2 - x1); p.h = Math.abs(y2 - y1); }
    else if (p.k === 'shape') {
      const m = q => { const x = fx(q[0]), y = fy(q[1]); return q[2] >= 2 ? [x, y, q[2], fx(q[0] + (q[3] || 0)) - x, fy(q[1] + (q[4] || 0)) - y, fx(q[0] + (q[5] || 0)) - x, fy(q[1] + (q[6] || 0)) - y] : [x, y, q[2]]; };
      p.pts = p.pts.map(m); if (p.more) p.more = p.more.map(c => ({ pts: c.pts.map(m), closed: c.closed }));
      if ((fx(1) - fx(0)) * (fy(1) - fy(0)) < 0) reverseShape(p);
    }
    else if (p.k === 'path') p.d = p.d.map(s => s[0] === 'Z' ? s : [s[0]].concat(s.slice(1).map((v, i) => i % 2 ? fy(v) : fx(v))));
  }
  const movePart = (p, dx, dy) => mapPart(p, x => x + dx, y => y + dy);
  const findKeys = (e, q, n) => (e.icons.findIcon(q, n) || []).map(x => x && typeof x === 'object' ? x.kind : x).filter(k => typeof k === 'string');   // findIcon gives {kind, name, group}
  // Ramer-Douglas-Peucker (as the editor's animSimplify; written here, since that one is inside the motion-path code)
  function rdp(P, eps) {
    if (P.length < 3) return P.slice();
    const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
    const st = [[0, P.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); let mi = -1, md = 0;
      const ax = P[a][0], ay = P[a][1], bx = P[b][0], by = P[b][1], L = Math.hypot(bx - ax, by - ay);
      for (let i = a + 1; i < b; i++) { const d = L < 1e-6 ? Math.hypot(P[i][0] - ax, P[i][1] - ay) : Math.abs((bx - ax) * (ay - P[i][1]) - (ax - P[i][0]) * (by - ay)) / L;   /* a closed loop: its ends meet, so the distance to the point */ if (d > md) { md = d; mi = i; } }
      if (md > eps && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return P.filter((_, i) => keep[i]);
  }
  // freehand points -> a point shape: thinned (rdp), every point smooth, closed when it ends near its start. detail 0..1 (more points)
  function pencilShape(raw, detail) {
    const P = [];
    for (const q of raw) if (!P.length || Math.hypot(q[0] - P[P.length - 1][0], q[1] - P[P.length - 1][1]) > 0.3) P.push([q[0], q[1]]);
    if (P.length < 2) return null;
    let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const closed = len > 20 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < Math.max(6, len * 0.08);
    const eps = 0.6 + (1 - clamp(detail, 0, 1)) * 3.4;   // units: 0.6 (much detail) .. 4 (smooth)
    let S = rdp(P, eps);
    if (closed && S.length > 3 && Math.hypot(S[0][0] - S[S.length - 1][0], S[0][1] - S[S.length - 1][1]) < 6) S = S.slice(0, -1);
    if (S.length < 2) return null;
    return { pts: S.map(q => [q[0], q[1], 1]), closed: closed && S.length >= 3 };
  }

  /* ---------------- reading a built-in icon into parts (design 3.4: roles by sentinel colors) ---------------- */
  function parseMatrix(t) {   // an SVG transform list -> [a, b, c, d, e, f]
    let M = [1, 0, 0, 1, 0, 0];
    const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
    const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g; let m;
    while ((m = re.exec(String(t || '')))) {
      const v = m[2].split(/[\s,]+/).filter(Boolean).map(Number); if (v.some(x => !isFinite(x))) return null;
      let T;
      if (m[1] === 'matrix') { if (v.length !== 6) return null; T = v; }
      else if (m[1] === 'translate') T = [1, 0, 0, 1, v[0] || 0, v[1] || 0];
      else if (m[1] === 'scale') T = [v[0], 0, 0, v.length > 1 ? v[1] : v[0], 0, 0];
      else if (m[1] === 'rotate') { const a = (v[0] || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), cx = v[1] || 0, cy = v[2] || 0; T = mul(mul([1, 0, 0, 1, cx, cy], [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]); }
      else if (m[1] === 'skewX') T = [1, 0, Math.tan((v[0] || 0) * Math.PI / 180), 1, 0, 0];
      else T = [1, Math.tan((v[0] || 0) * Math.PI / 180), 0, 1, 0, 0];
      M = mul(M, T);
    }
    return M;
  }
  const mulM = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  // path data -> absolute M L C Z (H V S Q T A converted; an arc becomes cubic Beziers)
  function parsePath(d) {
    const tok = String(d || '').match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi); if (!tok) return null;
    const out = []; let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lc = null, lq = null;
    const n = () => { const v = +tok[i++]; if (!isFinite(v)) throw 0; return v; };
    const isNum = () => i < tok.length && !/[a-z]/i.test(tok[i]);
    try {
      while (i < tok.length) {
        if (/[a-z]/i.test(tok[i])) cmd = tok[i++]; else if (!cmd) return null;
        const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
        if (C === 'Z') { out.push(['Z']); x = sx; y = sy; lc = lq = null; if (isNum()) cmd = rel ? 'l' : 'L'; continue; }
        do {
          if (C === 'M') { x = (rel ? x : 0) + n(); y = (rel ? y : 0) + n(); sx = x; sy = y; out.push(['M', x, y]); cmd = rel ? 'l' : 'L'; lc = lq = null; break; }
          if (C === 'L') { x = (rel ? x : 0) + n(); y = (rel ? y : 0) + n(); out.push(['L', x, y]); lc = lq = null; }
          else if (C === 'H') { x = (rel ? x : 0) + n(); out.push(['L', x, y]); lc = lq = null; }
          else if (C === 'V') { y = (rel ? y : 0) + n(); out.push(['L', x, y]); lc = lq = null; }
          else if (C === 'C' || C === 'S') {
            let x1, y1; if (C === 'C') { x1 = (rel ? x : 0) + n(); y1 = (rel ? y : 0) + n(); } else { x1 = lc ? 2 * x - lc[0] : x; y1 = lc ? 2 * y - lc[1] : y; }
            const x2 = (rel ? x : 0) + n(), y2 = (rel ? y : 0) + n(), ex = (rel ? x : 0) + n(), ey = (rel ? y : 0) + n();
            out.push(['C', x1, y1, x2, y2, ex, ey]); lc = [x2, y2]; lq = null; x = ex; y = ey;
          } else if (C === 'Q' || C === 'T') {
            let qx, qy; if (C === 'Q') { qx = (rel ? x : 0) + n(); qy = (rel ? y : 0) + n(); } else { qx = lq ? 2 * x - lq[0] : x; qy = lq ? 2 * y - lq[1] : y; }
            const ex = (rel ? x : 0) + n(), ey = (rel ? y : 0) + n();
            out.push(['C', x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), ex + 2 / 3 * (qx - ex), ey + 2 / 3 * (qy - ey), ex, ey]); lq = [qx, qy]; lc = null; x = ex; y = ey;
          } else if (C === 'A') {
            const rx = n(), ry = n(), rot = n(), la = n(), sw = n(), ex = (rel ? x : 0) + n(), ey = (rel ? y : 0) + n();
            for (const c of arcToCubic(x, y, rx, ry, rot, la, sw, ex, ey)) out.push(c);
            x = ex; y = ey; lc = lq = null;
          } else return null;
        } while (isNum());
      }
    } catch (e) { return null; }
    return out;
  }
  function arcToCubic(x1, y1, rx, ry, phi, fa, fs, x2, y2) {   // the SVG arc (endpoint form, F.6 of the SVG spec) as cubic Beziers
    if (!rx || !ry || (x1 === x2 && y1 === y2)) return [['L', x2, y2]];
    rx = Math.abs(rx); ry = Math.abs(ry); const p = phi * Math.PI / 180, cp = Math.cos(p), sp = Math.sin(p);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
    const lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry); if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    let co = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p) / (rx * rx * y1p * y1p + ry * ry * x1p * x1p))); if (fa === fs) co = -co;
    const cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx, cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
    let t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry), dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
    const segs = Math.ceil(Math.abs(dt) / (Math.PI / 2)), d = dt / segs, out = [], k = 4 / 3 * Math.tan(d / 4);
    const pt = t => [cx + rx * Math.cos(t) * cp - ry * Math.sin(t) * sp, cy + rx * Math.cos(t) * sp + ry * Math.sin(t) * cp];
    const dv = t => [-rx * Math.sin(t) * cp - ry * Math.cos(t) * sp, -rx * Math.sin(t) * sp + ry * Math.cos(t) * cp];
    for (let i = 0; i < segs; i++) { const a = t1 + i * d, b = a + d, A = pt(a), B = pt(b), DA = dv(a), DB = dv(b); out.push(['C', A[0] + k * DA[0], A[1] + k * DA[1], B[0] - k * DB[0], B[1] - k * DB[1], B[0], B[1]]); }
    if (out.length) { const L = out[out.length - 1]; L[5] = x2; L[6] = y2; }
    return out;
  }
  const mapSegs = (S, M) => S.map(s => s[0] === 'Z' ? s : [s[0]].concat(s.slice(1).reduce((a, v, i, A) => { if (i % 2 === 0) a.push(M[0] * v + M[2] * A[i + 1] + M[4], M[1] * v + M[3] * A[i + 1] + M[5]); return a; }, [])));
  // the leaves of a drawing (scrubbed markup) with their matrix and inherited paint, in drawing order
  function leaves(markup) {
    const D = document.implementation.createHTMLDocument(''), g = D.createElementNS(NS, 'g');
    g.innerHTML = markup;   // an inert document: nothing loads or runs (the editor's svgScrub parses the same way); markup is already svgScrub'ed
    const out = [];
    const walk = (node, M, st) => {
      for (const c of node.children) {
        const tag = c.localName; if (tag === 'defs' || tag === 'title' || tag === 'desc' || tag === 'style' || tag === 'clipPath' || tag === 'mask' || tag === 'linearGradient' || tag === 'radialGradient' || tag === 'pattern' || tag === 'symbol') continue;
        const T = c.hasAttribute('transform') ? parseMatrix(c.getAttribute('transform')) : [1, 0, 0, 1, 0, 0];
        const s = Object.assign({}, st);
        for (const a of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-rule', 'stroke-dasharray']) if (c.hasAttribute(a)) s[a] = c.getAttribute(a);
        const sty = c.getAttribute('style'); if (sty) for (const decl of sty.split(';')) { const kv = decl.split(':'); if (kv.length === 2) { const k = kv[0].trim(), v = kv[1].trim(); if (/^(fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|opacity|fill-opacity|fill-rule)$/.test(k)) { if (k === 'opacity' || k === 'fill-opacity') s.op = (s.op == null ? 1 : s.op) * (+v || 0); else s[k] = v; } } }
        if (c.hasAttribute('opacity')) s.op = (s.op == null ? 1 : s.op) * num(+c.getAttribute('opacity'), 1);
        if (c.hasAttribute('fill-opacity')) s.op = (s.op == null ? 1 : s.op) * num(+c.getAttribute('fill-opacity'), 1);
        const MM = T ? mulM(M, T) : null;
        if (tag === 'g' || tag === 'a') { if (!MM) { out.push({ bad: 'transform', el: c, M }); continue; } walk(c, MM, s); continue; }
        out.push({ el: c, tag, M: MM, st: s, bad: MM ? '' : 'transform' });
      }
    };
    walk(g, [1, 0, 0, 1, 0, 0], { fill: '#000000', stroke: 'none', 'stroke-width': '1' });
    return out;
  }
  // a lookup: color -> role, for the drawing made with sentinel colors a, b (o = cShade(a, -0.45), as iconBody passes it)
  function roleTable(a, b) {
    const T = new Map(), put = (c, r) => { if (!T.has(c)) T.set(c, r); };
    const o = cShade(a, -0.45); put(a, 'c1'); put(b, 'c2'); put(o, 'o');
    const step = i => +(i / 100).toFixed(2), name = t => String(t);   // steps of 0.01: the library uses -0.12, -0.16, -0.32, 0.68… (seen in its icons)
    for (const i of [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95]) for (const sg of [-1, 1]) { const t = step(sg * i); put(cShade(a, t), 'c1:' + name(t)); put(cShade(b, t), 'c2:' + name(t)); }   // the round steps first
    for (let i = 1; i <= 99; i++) for (const sg of [-1, 1]) { const t = step(sg * i); put(cShade(a, t), 'c1:' + name(t)); put(cShade(b, t), 'c2:' + name(t)); }
    for (let i = 1; i <= 99; i++) put(cMix(a, b, step(i)), 'mix:' + name(step(i)));
    for (let i = 1; i <= 99; i++) for (const sg of [-1, 1]) { const t = step(sg * i); put(cShade(o, t), 'o:' + name(t)); }
    for (let i = 1; i <= 99; i++) { const v = cMix(a, b, step(i)); for (let j = 1; j <= 99; j++) for (const sg of [-1, 1]) { const t = step(sg * j); put(cShade(v, t), 'mix:' + name(step(i)) + ':' + name(t)); } }   // shades of a mix, last
    return T;
  }
  const SENT = [['#d24a1e', '#1e6ad2'], ['#2aa04a', '#a02a90']];   // two sets of sentinel colors: a role counts only when both agree
  function fixedRole(c) { const h = hex6(c); if (c === 'none' || c == null) return 'none'; if (!h) return null; if (h === WHITE) return 'white'; if (h === INK) return 'ink'; return h; }
  // ICONS[key] -> {parts, notes, under (markup of the whole original when some pieces could not be taken apart), c1, c2}
  function takeApart(ed, key) {
    const ic = ed.icons.ICONS[key]; if (!ic) throw new Error('There is no icon "' + key + '".');
    const c1 = hex6(ic.c && ic.c[0]) || '#cfe3f5', c2 = hex6(ic.c && ic.c[1]) || '#6f86c8';
    const scrub = ed.icons.svgScrub;
    const base = scrub(String(ed.icons.iconBody(ic, c1, c2)));
    const R = SENT.map(([a, b]) => ({ L: leaves(scrub(String(ic.d(a, b, cShade(a, -0.45))))), T: roleTable(a, b) }));
    const L0 = leaves(base), notes = []; let bad = 0, unexpl = 0;
    if (R.some(r => r.L.length !== L0.length)) return { parts: [], notes: ['This icon draws itself differently each time; it is shown faded underneath to draw over.'], under: base, c1, c2 };
    const roleOf = (i, attr) => {
      const v0 = L0[i].st[attr], v1 = R[0].L[i].st[attr], v2 = R[1].L[i].st[attr];
      if (/url\(/i.test(String(v0))) return null;
      const h1 = hex6(v1), h2 = hex6(v2);
      if (v1 === v2 || (h1 && h1 === h2)) return fixedRole(v0);
      const r1 = h1 && R[0].T.get(h1), r2 = h2 && R[1].T.get(h2);
      if (r1 && r1 === r2) return r1;
      unexpl++; return fixedRole(v0);   // follows the colors in a way the roles cannot say: kept as its own color (the checks name it)
    };
    const parts = []; let n = 0;
    L0.forEach((lf, i) => {
      const fail = why => { bad++; if (!notes.includes(why)) notes.push(why); };
      if (lf.bad) return fail('a piece with a transform that could not be read');
      const el = lf.el, tag = lf.tag, M = lf.M, s = lf.st;
      if (!/^(rect|circle|ellipse|line|polyline|polygon|path)$/.test(tag)) return fail(tag === 'text' ? 'text (labels are not parts yet)' : 'a piece of kind ' + tag);
      const fill = roleOf(i, 'fill'), stroke = roleOf(i, 'stroke');
      if (fill == null || stroke == null) return fail('a gradient or pattern');
      const at = a => num(parseFloat(el.getAttribute(a)), 0), det = Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2])) || 1;
      const p = { id: 'p' + (++n), fill: tag === 'line' || tag === 'polyline' ? (fill === 'none' || !el.hasAttribute('fill') && !('fill' in s) ? 'none' : fill) : fill, stroke, sw: +(num(parseFloat(s['stroke-width']), 1) * det).toFixed(2),
        op: +clamp(num(s.op, 1), 0, 1).toFixed(2), cap: s['stroke-linecap'] === 'butt' || s['stroke-linecap'] === 'square' ? s['stroke-linecap'] : 'round', join: s['stroke-linejoin'] === 'miter' ? 'miter' : 'round' };
      if (tag === 'line' || tag === 'polyline') p.fill = (s.fill && s.fill !== 'none' && tag === 'polyline') ? fill : 'none';
      if (s['fill-rule'] === 'evenodd') p.rule = 'evenodd';
      if (s['stroke-dasharray'] && s['stroke-dasharray'] !== 'none') { const ds = s['stroke-dasharray'].split(/[\s,]+/).map(Number).filter(v => isFinite(v) && v >= 0).slice(0, 8); if (ds.length) p.dash = ds.map(v => +(v * det).toFixed(2)); }
      const axis = Math.abs(M[1]) < 1e-9 && Math.abs(M[2]) < 1e-9;
      let S = null;
      if (tag === 'rect' || tag === 'circle' || tag === 'ellipse') {
        let x, y, w, h, rx = 0;
        if (tag === 'rect') { x = at('x'); y = at('y'); w = at('width'); h = at('height'); rx = el.hasAttribute('rx') ? at('rx') : el.hasAttribute('ry') ? at('ry') : 0; }
        else { const cx = at('cx'), cy = at('cy'), r1 = tag === 'circle' ? at('r') : at('rx'), r2 = tag === 'circle' ? at('r') : at('ry'); x = cx - r1; y = cy - r2; w = 2 * r1; h = 2 * r2; }
        if (!(w > 0 && h > 0)) return;
        if (axis) { const q = { k: tag === 'rect' ? 'rect' : 'ellipse', x, y, w, h }; if (tag === 'rect') q.rx = Math.min(rx, w / 2, h / 2); mapPart(q, v => M[0] * v + M[4], v => M[3] * v + M[5]); if (q.rx != null) q.rx = +(q.rx * Math.abs(M[0])).toFixed(2); Object.assign(p, q); parts.push(p); return; }
        S = mapSegs(segsOf(tag === 'rect' ? { k: 'rect', x, y, w, h, rx: Math.min(rx, w / 2, h / 2) } : { k: 'ellipse', x, y, w, h }), M);
      } else if (tag === 'line') S = mapSegs([['M', at('x1'), at('y1')], ['L', at('x2'), at('y2')]], M);
      else if (tag === 'polyline' || tag === 'polygon') {
        const v = String(el.getAttribute('points') || '').split(/[\s,]+/).filter(Boolean).map(Number); if (v.length < 4 || v.some(z => !isFinite(z))) return fail('a piece whose points could not be read');
        S = [['M', v[0], v[1]]]; for (let j = 2; j + 1 < v.length; j += 2) S.push(['L', v[j], v[j + 1]]); if (tag === 'polygon') S.push(['Z']); S = mapSegs(S, M);
      } else { const P = parsePath(el.getAttribute('d')); if (!P || !P.length) return fail('a piece whose outline could not be read'); S = mapSegs(P, M); }
      // a single run of straight lines is a point shape (its points can be moved); anything else stays a curved part (moved, resized, recolored)
      const moves = S.filter(q => q[0] === 'M').length;
      if (moves === 1 && S.every(q => q[0] === 'M' || q[0] === 'L' || q[0] === 'Z') && (S[S.length - 1][0] !== 'Z' || S.slice(0, -1).every(q => q[0] !== 'Z'))) {
        const closed = S[S.length - 1][0] === 'Z'; let pts = S.filter(q => q[0] !== 'Z').map(q => [q[1], q[2], 0]);
        if (closed && pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-6) pts = pts.slice(0, -1);
        Object.assign(p, { k: 'shape', pts, closed }); if (!closed && tag !== 'polygon' && p.fill !== 'none' && pts.length < 3) p.fill = 'none';
      } else Object.assign(p, { k: 'path', d: S });
      parts.push(p);
    });
    // a fill with, right above it, an outline of the same shape (how many library icons draw one shape): one part with both. It is drawn the
    // same way (a part's fill is painted under its own outline), and its points are moved once, not twice. Only when nothing
    // lies between the two, both are opaque and the fill has no outline of its own
    const geo = p => JSON.stringify([p.k, p.x, p.y, p.w, p.h, p.rx, p.pts, p.closed, p.d && segD(p.d)]); let paired = 0;
    for (let i = parts.length - 2; i >= 0; i--) {
      const a = parts[i], b = parts[i + 1];
      if (a.fill !== 'none' && (a.stroke === 'none' || !(a.sw > 0)) && b.fill === 'none' && b.stroke !== 'none' && b.sw > 0 && a.op === 1 && b.op === 1 && !b.rule && geo(a) === geo(b)) {
        Object.assign(a, { stroke: b.stroke, sw: b.sw, cap: b.cap, join: b.join }); if (b.dash) a.dash = b.dash; else delete a.dash; parts.splice(i + 1, 1); paired++;
      }
    }
    if (paired) notes.push(paired + (paired > 1 ? ' shapes are' : ' shape is') + ' drawn as a fill and an outline: each is one part here, so its points move together.');
    // the library's seamless union (iNoStroke): every part with its outline, then again without: the two copies become one group
    const gkey = p => JSON.stringify([p.k, p.x, p.y, p.w, p.h, p.rx, p.pts, p.closed, p.d && segD(p.d), p.fill]);
    const seen = new Map(); let g = 0;
    for (const p of parts) { const k = gkey(p); if (p.stroke !== 'none') { if (!seen.has(k)) seen.set(k, p); } else if (seen.has(k)) { const q = seen.get(k); q.g = q.g || ('j' + (++g)); p.g = q.g; } }
    if (g) notes.push(g + ' outlined part' + (g > 1 ? 's are' : ' is') + ' drawn twice, the library\'s way of hiding inner seams: each pair moves as one group.');
    if (bad) notes.unshift(bad + ' piece' + (bad > 1 ? 's' : '') + ' could not be taken apart (' + notes.filter(x => !/drawn twice/.test(x)).join('; ') + '): the whole original is shown faded underneath to draw over.');
    if (unexpl) notes.push(unexpl + ' color' + (unexpl > 1 ? 's follow' : ' follows') + ' main and accent in a way this version cannot name, so ' + (unexpl > 1 ? 'they were' : 'it was') + ' kept as fixed.');
    return { parts, notes: bad ? [notes[0]].concat(notes.filter(x => !/could not be taken apart/.test(x) && !/^(text|a piece|a gradient)/.test(x))) : notes, under: bad ? base : null, c1, c2, unexplained: unexpl };
  }

  /* ---------------- a draft: checked when read (a file is data) ---------------- */
  function cleanPart(q, i) {
    if (!q || typeof q !== 'object') return null;
    const k = q.k, role = r => typeof r === 'string' && ROLE_RE.test(r) ? r : 'none', N = (v, d) => { v = +v; return isFinite(v) ? clamp(v, -1000, 1000) : d; };
    const p = { id: typeof q.id === 'string' && /^[a-z0-9]{1,12}$/i.test(q.id) ? q.id : 'p' + i, fill: role(q.fill), stroke: role(q.stroke), sw: clamp(N(q.sw, 2.5), 0, 40), op: clamp(N(q.op, 1), 0, 1),
      cap: q.cap === 'butt' || q.cap === 'square' ? q.cap : 'round', join: q.join === 'miter' ? 'miter' : 'round' };
    if (typeof q.g === 'string' && /^[a-z0-9]{1,12}$/i.test(q.g)) p.g = q.g;
    if (typeof q.j === 'string' && /^[a-z0-9]{1,12}$/i.test(q.j)) p.j = q.j;   // joined: one outline, no inner seams (the library's iNoStroke)
    if (SYMS.includes(q.sym)) p.sym = q.sym;                                   // a live mirrored or turned copy (baked at save)
    if (q.hid === 1 || q.hid === true) p.hid = 1;                              // hidden: not drawn, not saved
    if (q.lock === 1 || q.lock === true) p.lock = 1;                           // locked: not picked on the drawing
    if (q.rule === 'evenodd') p.rule = 'evenodd';
    if (Array.isArray(q.dash)) { const d = q.dash.map(Number).filter(v => isFinite(v) && v >= 0 && v < 200).slice(0, 8); if (d.length) p.dash = d; }
    if (k === 'rect' || k === 'ellipse') { Object.assign(p, { k, x: N(q.x, 0), y: N(q.y, 0), w: clamp(N(q.w, 10), 0, 2000), h: clamp(N(q.h, 10), 0, 2000) }); if (k === 'rect') p.rx = q.rx === 'pill' ? 'pill' : clamp(N(q.rx, 0), 0, 1000); return p; }
    if (k === 'shape' && Array.isArray(q.pts)) {
      const H = v => { v = +v; return isFinite(v) ? clamp(v, -500, 500) : 0; };
      const cp = L => (Array.isArray(L) ? L : []).filter(a => Array.isArray(a) && isFinite(+a[0]) && isFinite(+a[1])).slice(0, 2000).map(a => { const kd = a[2] === 2 || a[2] === 3 ? a[2] : a[2] ? 1 : 0; return kd >= 2 ? [N(a[0], 0), N(a[1], 0), kd, H(a[3]), H(a[4]), H(a[5]), H(a[6])] : [N(a[0], 0), N(a[1], 0), kd]; });
      const pts = cp(q.pts); if (!pts.length) return null; Object.assign(p, { k, pts, closed: !!q.closed });
      if (Array.isArray(q.more)) { const more = q.more.slice(0, 200).map(c => c && typeof c === 'object' ? { pts: cp(c.pts), closed: !!c.closed } : null).filter(c => c && c.pts.length); if (more.length) p.more = more; }
      return p;
    }
    if (k === 'path' && Array.isArray(q.d)) {
      const d = []; for (const s of q.d.slice(0, 20000)) { if (!Array.isArray(s)) return null; const c = s[0], need = { M: 2, L: 2, C: 6, Z: 0 }[c]; if (need == null || s.length !== need + 1) return null; const v = s.slice(1).map(Number); if (v.some(x => !isFinite(x))) return null; d.push([c].concat(v.map(x => clamp(x, -1000, 1000)))); }
      if (!d.length || d[0][0] !== 'M') return null; return Object.assign(p, { k, d });
    }
    return null;
  }
  function cleanDraft(d, id) {
    d = d && typeof d === 'object' ? d : {};
    const txt = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').slice(0, n) : '';
    const parts = (Array.isArray(d.parts) ? d.parts : []).slice(0, 400).map(cleanPart).filter(Boolean);
    const ids = new Set(); parts.forEach((p, i) => { if (ids.has(p.id)) p.id = 'p' + (1000 + i); ids.add(p.id); });
    return { v: 1, id, name: txt(d.name, 80), words: txt(d.words, 300), cat: txt(d.cat, 40), c1: hex6(d.c1) || PAIRS[0][0], c2: hex6(d.c2) || PAIRS[0][1], parts,
      under: typeof d.under === 'string' && d.under.length < 600000 ? d.under : null, underOn: d.underOn !== false,
      trace: typeof d.trace === 'string' && d.trace.length < 3000000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d.trace) ? d.trace : null, traceOn: d.traceOn !== false, traceOp: clamp(num(+d.traceOp, 0.3), 0.05, 0.9), from: typeof d.from === 'string' ? d.from.slice(0, 120) : '',
      origin: typeof d.origin === 'string' && /^(-|[\w.:-]{1,360})$/.test(d.origin) ? d.origin : '',   // where the drawing started (item 57): '-' drawn here from a blank box, a library icon's key, '' not known
      savedKey: typeof d.savedKey === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(d.savedKey) ? d.savedKey : '', at: txt(d.at, 40), rev: typeof d.rev === 'string' && /^[a-z0-9]{1,32}$/.test(d.rev) ? d.rev : '' };
  }

  /* ---------------- the icon as SVG markup (our own numbers and colors only), and the checks ---------------- */
  // a part's live copies (symmetry): the part itself first, then each copy as a part of its own geometry (same paint)
  function copiesOf(p) {
    if (!p.sym) return [p];
    const out = [p], cl = () => JSON.parse(JSON.stringify(p));
    if (p.sym === 'x' || p.sym === 'xy') { const q = cl(); mapPart(q, x => -x, y => y); out.push(q); }
    if (p.sym === 'y' || p.sym === 'xy') { const q = cl(); mapPart(q, x => x, y => -y); out.push(q); }
    if (p.sym === 'xy') { const q = cl(); mapPart(q, x => -x, y => -y); out.push(q); }
    const r = /^r(\d)$/.exec(p.sym); if (r) for (let k = 1; k < +r[1]; k++) { const q = cl(); affinePart(q, rotM(360 * k / +r[1], 0, 0)); out.push(q); }
    out.forEach((q, i) => { if (i) { delete q.sym; q.copyOf = p.id; } });
    return out;
  }
  // the drawing order: every copy; a joined set (p.j) is drawn the library's way (iNoStroke): all its parts with their outline, then all again without
  function drawList(parts, opt) {
    const L = parts.filter(p => !p.hid && !(opt && opt.save && parked(p))), out = [], done = new Set();
    for (const p of L) {
      if (p.j) { if (done.has(p.j)) continue; done.add(p.j); const G = L.filter(q => q.j === p.j).flatMap(copiesOf); if (G.length < 2) { G.forEach(q => out.push({ p: q })); continue; } G.forEach(q => out.push({ p: q })); G.forEach(q => out.push({ p: q, ns: true })); continue; }
      copiesOf(p).forEach(q => out.push({ p: q }));
    }
    return out;
  }
  const drawnParts = parts => parts.filter(p => !p.hid).flatMap(copiesOf);   // for boxes and checks
  function partMarkup(p, c1, c2, ns) {
    const fill = col(p.fill, c1, c2), stroke = ns ? 'none' : col(p.stroke, c1, c2), a = [];
    if (p.k === 'rect') a.push('<rect x="' + f2(p.x) + '" y="' + f2(p.y) + '" width="' + f2(p.w) + '" height="' + f2(p.h) + '"' + (rxOf(p) ? ' rx="' + f2(rxOf(p)) + '"' : ''));
    else if (p.k === 'ellipse') a.push('<ellipse cx="' + f2(p.x + p.w / 2) + '" cy="' + f2(p.y + p.h / 2) + '" rx="' + f2(p.w / 2) + '" ry="' + f2(p.h / 2) + '"');
    else a.push('<path d="' + segD(segsOf(p)) + '"');
    a.push(' fill="' + fill + '"');
    if (stroke !== 'none' && p.sw > 0) a.push(' stroke="' + stroke + '" stroke-width="' + f2(p.sw) + '" stroke-linecap="' + p.cap + '" stroke-linejoin="' + p.join + '"' + (p.dash ? ' stroke-dasharray="' + p.dash.map(f2).join(' ') + '"' : ''));
    if (p.rule) a.push(' fill-rule="evenodd"');
    if (p.op < 1) a.push(' opacity="' + f2(p.op) + '"');
    return a.join('') + '/>';
  }
  const parked = p => { const b = inkBox(p); return b.x > BOX || b.y > BOX || b.x + b.w < -BOX || b.y + b.h < -BOX; };
  const iconMarkup = (parts, c1, c2) => drawList(parts, { save: true }).map(x => partMarkup(x.p, c1, c2, x.ns)).join('');
  const lum = h => { const v = rgb(h).map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };   // relative luminance (WCAG formula)
  // every part as drawn (copies included), for the checks; .src = the part it belongs to
  const checkParts = d => d.parts.filter(p => !p.hid && !parked(p)).flatMap(p => copiesOf(p).map(q => Object.assign(q === p ? JSON.parse(JSON.stringify(p)) : q, { src: p.id })));
  function checks(d) {
    const P = checkParts(d), out = [];
    const add = (id, ok, msg, fix, sel, why) => out.push({ id, ok, msg, fix: fix || null, sel: [...new Set((sel || []).map(x => x))], why: why || '' });
    if (!P.length) return [{ id: 'empty', ok: false, msg: 'There is nothing in the box yet.', fix: null, sel: [], why: '' }];
    const real = L => { const s = new Set(L.map(p => p.src)); return d.parts.filter(p => s.has(p.id)); }, ids = L => L.map(p => p.src);
    const thin = P.filter(p => p.stroke !== 'none' && p.sw > 0 && p.sw < 1.2);
    add('thin', !thin.length, thin.length ? thin.length + ' line' + (thin.length > 1 ? 's are' : ' is') + ' thinner than 1.2 units (' + f2(Math.min(...thin.map(p => p.sw))) + '): at 16 px that is ' + f2(Math.min(...thin.map(p => p.sw)) * 0.16) + ' px, and it may disappear.' : 'Every line is at least 1.2 units wide (the box is 100 units across), the library\'s thinnest common width.',
      thin.length ? { label: 'Make them 1.2', run: () => real(thin).forEach(p => { if (p.sw < 1.2) p.sw = 1.2; }) } : null, ids(thin),
      'The library\'s most common widths are 2.5, 2.0, 1.2 and 1.5; its details are drawn at about half the outline (measured on 1,598 icons). Charts and maths are drawn finer.');
    const out1 = P.filter(p => { const b = inkBox(p); return b.x < -BOX - 0.01 || b.y < -BOX - 0.01 || b.x + b.w > BOX + 0.01 || b.y + b.h > BOX + 0.01; });
    add('box', !out1.length, out1.length ? out1.length + ' part' + (out1.length > 1 ? 's reach' : ' reaches') + ' outside the box and will be cut off.' : 'Everything is inside the box.', out1.length ? { label: 'Fit to box', run: () => fitToBox(d.parts) } : null, ids(out1),
      'An icon is drawn in a box of 100 units; what reaches outside it is cut off when the icon is placed. 1.3% of the library is over 106 units across.');
    const free = [...new Set(P.flatMap(p => [p.fill, p.stroke]).filter(isFree))];
    add('free', free.length <= 2, free.length > 2 ? free.length + ' colors do not follow main and accent, so they stay when the icon is recolored (' + free.join(', ') + ').' : free.length ? free.length + ' fixed color' + (free.length > 1 ? 's' : '') + ' (' + free.join(', ') + '): ' + (free.length > 1 ? 'they stay' : 'it stays') + ' when the icon is recolored.' : 'Every color follows main and accent (or is white or ink).',
      free.length > 2 ? { label: 'Use the nearest main or accent shade', run: () => d.parts.forEach(p => { if (isFree(p.fill)) p.fill = nearestRole(p.fill, d.c1, d.c2); if (isFree(p.stroke)) p.stroke = nearestRole(p.stroke, d.c1, d.c2); }) } : null,
      ids(P.filter(p => isFree(p.fill) || isFree(p.stroke))), 'In the library, white is used by 44% of icons and other fixed colors by 25%; everything else is main, accent, the outline or a shade or mix of them (measured).');
    const B = unionBox(P, inkBox), ext = Math.max(B.w, B.h), cx = B.x + B.w / 2, cy = B.y + B.h / 2;
    add('size', ext >= 80 && !out1.length, ext < 80 ? 'The drawing is ' + f2(ext) + ' units across; 82% of the library\'s icons are 88 to 100 (measured).' : out1.length ? 'The drawing is ' + f2(ext) + ' units across, but part of it reaches outside the box of 100 units (see above).' : 'The drawing is ' + f2(ext) + ' units across (82% of the library: 88 to 100).', ext < 80 || out1.length ? { label: 'Fit to box', run: () => fitToBox(d.parts) } : null, [],
      'The median icon is 95 units across on its larger side; 0.4% are under 80 (measured). A small drawing looks lighter than its neighbors in a figure.');
    add('center', Math.hypot(cx, cy) <= 6, Math.hypot(cx, cy) > 6 ? 'The drawing is ' + f2(Math.hypot(cx, cy)) + ' units off center.' : 'The drawing is centered (within 6 units).', Math.hypot(cx, cy) > 6 ? { label: 'Center', run: () => d.parts.forEach(p => movePart(p, -cx, -cy)) } : null, [],
      '83% of the library\'s icons are centered within 3 units; 54 icons are more than 6 off (measured).');
    const sq = P.filter(p => p.stroke !== 'none' && p.cap !== 'round' && (p.k === 'shape' && !p.closed || p.k === 'path'));
    add('ends', !sq.length, sq.length ? sq.length + ' line' + (sq.length > 1 ? 's have' : ' has') + ' square ends; 99% of the library\'s open lines are round (measured).' : 'Line ends are round.', sq.length ? { label: 'Make round', run: () => real(sq).forEach(p => { p.cap = 'round'; p.join = 'round'; }) } : null, ids(sq),
      '99.3% of the library\'s open lines have round ends and bends; 16 icons are square-ended (measured).');
    const npt = P.reduce((a, p) => a + nPoints(p), 0), heavy = d.parts.filter(p => !p.hid && !parked(p) && p.k === 'shape' && nPoints(p) > 40);
    add('points', npt <= 250, npt > 250 ? 'The drawing has ' + npt + ' points; 95% of the library\'s icons have 236 or fewer, and a heavy icon slows the Add panel.' : 'The drawing has ' + npt + ' point' + (npt === 1 ? '' : 's') + ' (95% of the library: 236 or fewer).',
      npt > 250 && heavy.length ? { label: 'Simplify the largest shapes', run: () => heavy.forEach(p => simplifyShape(p, 0.5)) } : null, heavy.map(p => p.id),
      'The median icon has 16 shapes and 55 points; 95% have 236 points or fewer (measured). Simplify keeps the outline within about half a unit.');
    const dark = lum(d.c1) < 0.2 && lum(d.c1) < lum(d.c2);
    add('dark', !dark, dark ? 'The main color is dark, so the icon nearly disappears on a dark slide; most of the library uses a pale main color with a stronger accent.' : 'The main color is pale enough to show on a dark slide.',
      dark ? { label: 'Swap the colors', run: () => { const t = d.c1; d.c1 = d.c2; d.c2 = t; } } : null, [], '83% of the library\'s icons pair a pale main color with a stronger accent; the most used pairs are #d9dde3 / #4f6bb8 and #cfe3f5 / #4f6bb8 (measured).');
    return out;
  }
  function nearestRole(c, c1, c2) { let best = c, bd = 60; for (const [r] of SWATCHES) { const v = col(r, c1, c2), dd = dist(c, v); if (dd < bd) { bd = dd; best = r; } } return best; }
  const fitOf = B => { const s = 95 / Math.max(B.w, B.h), cx = B.x + B.w / 2, cy = B.y + B.h / 2; return { s, cx, cy, fx: x => (x - cx) * s, fy: y => (y - cy) * s }; };
  function fitToBox(parts) {   // the drawing to 95 units across, centered (the measured median, design 3.1)
    const P = parts.filter(p => !parked(p) && !p.hid); const B = unionBox(P.flatMap(copiesOf), inkBox); if (!B || !B.w || !B.h) return;
    const F = fitOf(B); P.forEach(p => mapPart(p, F.fx, F.fy));
  }
  // (item 52) an icon started from (the library's, or one of My icons) that reaches outside the box is fitted as it comes in, with the rule of Fit to box
  // (95 units across, centered, proportions kept), on every part (parked ones too), its line widths, dashes and corners scaled with it, so it draws as it
  // did, only smaller; a faded original underneath (ub: its measured box) moves with it. Returns the scale, or 0 when it was inside the box (nothing moves)
  function fitStart(d, ub) {
    const B = unionBox(d.parts.filter(p => !p.hid).flatMap(copiesOf).map(inkBox).concat(ub ? [ub] : []), b => b), e = 0.01;
    if (!B || !B.w || !B.h || B.x >= -BOX - e && B.y >= -BOX - e && B.x + B.w <= BOX + e && B.y + B.h <= BOX + e) return 0;
    const F = fitOf(B), r3 = v => +(v * F.s).toFixed(3);
    for (const p of d.parts) {
      const rx = p.k === 'rect' && p.rx !== 'pill' ? rxOf(p) : 0;
      mapPart(p, F.fx, F.fy);
      if (rx) p.rx = r3(rx); p.sw = r3(p.sw); if (p.dash) p.dash = p.dash.map(r3);
    }
    if (d.under) d.under = '<g transform="matrix(' + [F.s, 0, 0, F.s, -F.cx * F.s, -F.cy * F.s].map(v => +v.toFixed(4)).join(' ') + ')">' + d.under + '</g>';
    return F.s;
  }
  function simplifyShape(p, eps) {   // fewer points (lossy, a button): each outline sampled, thinned (rdp), every point smooth
    toShape(p);
    const C = contours(p).map(o => { const pts = sample(shapeSegs(o.pts, o.closed), 10).map(q => [q[0], q[1]]); if (o.closed && pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.01) pts.pop(); const R = rdp(pts, eps); return { pts: (R.length >= 3 || !o.closed ? R : pts.slice(0, 3)).map(q => [+q[0].toFixed(2), +q[1].toFixed(2), 1]), closed: o.closed }; });
    p.pts = C[0].pts; p.closed = C[0].closed; if (C.length > 1) p.more = C.slice(1); else delete p.more;
  }
  // Apply house style (design 3.3): what the measurement says the library does, on the parts given; returns what changed, in words
  function houseStyle(d, parts, opt) {
    const said = [], P = parts.filter(p => !parked(p)); if (!P.length) return said;
    if (opt.widths) {
      const filled = P.filter(p => p.fill !== 'none' && (p.k !== 'shape' || p.closed)); let big = null, ba = -1;
      for (const p of filled) { const b = boxOf(p), a = b.w * b.h; if (a > ba) { ba = a; big = p; } }
      let n = 0;
      if (big && (big.stroke !== 'o' || big.sw !== 2.5)) { big.stroke = 'o'; big.sw = 2.5; n++; }
      for (const p of P) if (p !== big && p.stroke !== 'none' && p.sw > 0) { const w = [2.5, 2, 1.5, 1.2].reduce((a, b) => Math.abs(b - p.sw) < Math.abs(a - p.sw) ? b : a); if (w !== p.sw) { p.sw = w; n++; } }
      if (n) said.push(n + ' line width' + (n > 1 ? 's' : '') + ' set to the library\'s (2.5 outline; 2.0, 1.5, 1.2)');
    }
    if (opt.ends) { let n = 0; for (const p of P) if (p.stroke !== 'none' && (p.cap !== 'round' || p.join !== 'round')) { p.cap = 'round'; p.join = 'round'; n++; } if (n) said.push(n + ' made round at ends and bends'); }
    if (opt.corners) { let n = 0; for (const p of P) if (p.k === 'rect' && !p.rx) { p.rx = 3; n++; } if (n) said.push(n + ' square corner' + (n > 1 ? 's' : '') + ' rounded (3)'); }
    if (opt.colors) { let n = 0; for (const p of P) for (const f of ['fill', 'stroke']) if (isFree(p[f])) { const r = nearestRole(p[f], d.c1, d.c2); if (r !== p[f]) { p[f] = r; n++; } } if (n) said.push(n + ' color' + (n > 1 ? 's' : '') + ' moved to the nearest palette color'); }
    if (opt.opacity) { let n = 0; for (const p of P) if (p.op < 1) { const o = [0.6, 0.7, 0.8, 1].reduce((a, b) => Math.abs(b - p.op) < Math.abs(a - p.op) ? b : a); if (o !== p.op) { p.op = o; n++; } } if (n) said.push(n + ' see-through value' + (n > 1 ? 's' : '') + ' set to 0.6, 0.7, 0.8 or solid'); }
    if (opt.fit) { const before = JSON.stringify(d.parts.map(boxOf)); fitToBox(parts); if (JSON.stringify(d.parts.map(boxOf)) !== before) said.push('fitted to the box (95 across, centered)'); }
    return said;
  }

  /* ---------------- the tab ---------------- */
  let api = null, ed = null, root = null, ui = null, D = null;   // D: the draft being drawn
  const S = { tool: 'select', sel: new Set(), pt: -1, undo: [], redo: [], traces: new Map(), drag: null, draw: null, snap: true, detail: 0.35, saveTimer: 0, saving: null, chain: Promise.resolve(), diskRev: '', fresh: '', status: '', msg: '', house: { widths: true, ends: true, corners: true, colors: true, opacity: true, fit: true }, offs: [], found: [], pick: '', notes: [], winOff: [],
    pc: 0, pts: new Set(), view: { x: -VIEW, y: -VIEW, s: 2 * VIEW }, smart: true, guides: [], symNew: '', startOpen: null, startTab: 'lib', space: false, hover: false, touches: new Map(), clip: null };
  // chosen points of the one selected shape: keys "outline:index"; S.pt / S.pc is the last one chosen (the side panel speaks of it)
  const ptKey = (c, i) => c + ':' + i, ptOf = k => k.split(':').map(Number);
  function choosePt(c, i, add) { if (!add) S.pts = new Set(); const k = ptKey(c, i); if (add && S.pts.has(k)) { S.pts.delete(k); const L = [...S.pts]; if (L.length) { [S.pc, S.pt] = ptOf(L[L.length - 1]); } else { S.pt = -1; S.pc = 0; } return; } S.pts.add(k); S.pc = c; S.pt = i; }
  function clearPts() { S.pts = new Set(); S.pt = -1; S.pc = 0; }
  const $ = (tag, attrs, kids) => api.ui.el(tag, attrs, kids);
  const put = (el, ...kids) => el.replaceChildren(...kids.filter(k => k != null && k !== false));   // (replaceChildren would write "null")
  const svgEl = (tag, attrs) => { const n = document.createElementNS(NS, tag); if (attrs) for (const k of Object.keys(attrs)) if (attrs[k] != null) n.setAttribute(k, String(attrs[k])); return n; };
  const icon24 = body => { const s = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'ics-ti' }); s.innerHTML = body; return s; };   // our constants only
  const lsGet = k => { try { return localStorage.getItem(LS + k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(LS + k); else localStorage.setItem(LS + k, v); } catch (e) { /* none */ } };
  const newId = () => api.randomSeed().slice(0, 10);
  const nextPid = () => { let n = D.parts.length + 1; const has = new Set(D.parts.map(p => p.id)); while (has.has('p' + n)) n++; return 'p' + n; };
  const selParts = () => D.parts.filter(p => S.sel.has(p.id));
  const core = () => JSON.stringify({ parts: D.parts, c1: D.c1, c2: D.c2, under: D.under, underOn: D.underOn });
  function change(fn, keepSel) {   // one undo step
    S.colFrom = null; const before = core(); fn();
    if (core() !== before) { S.undo.push(before); if (S.undo.length > 200) S.undo.shift(); S.redo = []; touch(); }
    if (!keepSel) S.sel = new Set([...S.sel].filter(id => D.parts.some(p => p.id === id)));
    draw();
  }
  function restore(txt) { S.colFrom = null; const o = JSON.parse(txt), c = cleanDraft(Object.assign({}, D, o), D.id); D.parts = c.parts; D.c1 = c.c1; D.c2 = c.c2; D.under = c.under; D.underOn = c.underOn; if (Object.prototype.hasOwnProperty.call(o, 'tr')) { const u = o.tr && S.traces.get(o.tr); D.trace = u || null; if (u) D.traceOn = true; } S.sel = new Set([...S.sel].filter(id => D.parts.some(p => p.id === id))); clearPts(); touch(); draw(); }
  // (round fumisc, the owner's choice on digest question 60) "Remove picture" is one undo step. The picture to trace stays out of every other
  // step (it can be megabytes): only that step's snapshot names it, by a short token kept in S.traces, and undo / redo of it put it back or take it away
  const traceTok = url => { if (!url) return null; for (const [k, v] of S.traces) if (v === url) return k; const k = 't' + (S.traces.size + 1) + '-' + newId().slice(0, 4); S.traces.set(k, url); return k; };
  const coreT = () => { const o = JSON.parse(core()); o.tr = traceTok(D.trace); return JSON.stringify(o); };
  const hasTr = t => { try { return Object.prototype.hasOwnProperty.call(JSON.parse(t), 'tr'); } catch (e) { return false; } };
  const undo = () => { if (!S.undo.length) return; const t = S.undo.pop(); S.redo.push(hasTr(t) ? coreT() : core()); restore(t); };
  const redo = () => { if (!S.redo.length) return; const t = S.redo.pop(); S.undo.push(hasTr(t) ? coreT() : core()); restore(t); };
  function removeTrace() { const before = coreT(); D.trace = null; S.undo.push(before); if (S.undo.length > 200) S.undo.shift(); S.redo = []; touch(); draw(); msg('The picture to trace was removed from this draft. Ctrl+Z brings it back.'); }
  const draftPath = id => 'assets/icon-draft-' + id + '.json';
  // Keeping a draft (2026-11-27 repair): every change is also copied at once to this browser (a backup that survives a reload or a closed window within the 0.7 s
  // before the file is written), and each write carries a revision (rev). A write that finds the file changed by another window since this one read it keeps this
  // window's version as a new draft instead of overwriting the other: nothing is lost, and the message says so.
  const backupKey = id => 'backup.' + id;
  // times on screen: local time in the viewer's own format (as the other tabs show them); the files keep UTC (toISOString), so a time read
  // from them is turned into local time here (the drafts list showed UTC, an hour off the "Draft kept" line, in another clock format)
  function clock(at, timeOnly) { const d = at instanceof Date ? at : new Date(String(at || '')); if (!Number.isFinite(d.getTime())) return ''; try { return timeOnly ? d.toLocaleTimeString([], { timeStyle: 'short' }) : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return timeOnly ? d.toLocaleTimeString() : d.toLocaleString(); } }
  function backup() { try { const t = JSON.stringify({ base: S.diskRev || '', d: Object.assign({}, D, { trace: undefined }) });   /* (the tracing picture stays in the file: too large for this browser's copy) */ if (t.length < 2000000) lsSet(backupKey(D.id), t); } catch (e) { /* none */ } }
  // (item 54) this window's draft (fig.tab.iconstudio.last, the last of any window, is read only when this window has no place)
  function keepLast(id, name) { lsSet('last', id || null); if (api && !S.wall) api.place({ view: 'draft', item: String(id || ''), sub: { name: String(name || '').slice(0, 120) } }); }
  function touch() {   // the draft goes to its file soon after a change
    D.at = new Date().toISOString(); S.fresh = ''; S.status = 'Not kept yet…'; status(); backup(); keepLast(D.id, D.name);
    clearTimeout(S.saveTimer); S.saveTimer = setTimeout(keepDraft, 700);
  }
  function keepDraft() { clearTimeout(S.saveTimer); S.saveTimer = 0; const me = D, a = api; if (!me || !a) return S.chain; S.chain = S.chain.then(() => keepOne(me, a)).catch(() => {}); return S.chain; }
  async function keepOne(me, a) {   // one after the other (S.chain), so a write never races the next one's check
    const d = JSON.parse(JSON.stringify(me)), mine = D === me;
    let disk = null; try { disk = await a.store.read(draftPath(d.id), { as: 'json' }); } catch (e) { disk = null; }
    const base = mine ? (S.diskRev || '') : (me.rev || '');
    if (disk && typeof disk === 'object' && Array.isArray(disk.parts) && (disk.rev || '') !== base) {   // another window wrote this draft since: keep both
      const old = d.id; d.id = me.id = a.randomSeed().slice(0, 10); d.name = me.name = ((me.name || 'Untitled draft').slice(0, 64) + ' (this window)');
      lsSet(backupKey(old), null);
      S.msg = 'This draft was changed in another window meanwhile. Your version here is kept as a new draft, "' + d.name + '"; the other version is kept too (All my icons… lists both).';   // (studio round) "Drafts" was the list D1 removed
      if (ui && api && D === me) { ui.msg.textContent = S.msg; ui.name.textContent = D.name; ed.ui.srSay(S.msg); nameField(); }
    }
    d.rev = a.randomSeed().slice(0, 12);
    try {
      S.saving = a.store.write(draftPath(d.id), d); await S.saving; S.saving = null;
      me.rev = d.rev; if (D === me) S.diskRev = d.rev;
      if (me.at === d.at && me.id === d.id) lsSet(backupKey(d.id), null);   // nothing newer than the file is left in this browser
      if (D === me) keepLast(d.id, d.name);
      S.status = 'Draft kept · ' + clock(new Date(), true);
    } catch (e) { S.saving = null; S.status = 'The draft could not be kept: ' + e.message + ' (this browser still holds your last change)'; }
    if (api && D === me) status();
  }
  // read a draft: the file, or this browser's newer copy of it (a change made just before the page closed)
  async function loadDraft(id) {
    let disk = null; try { disk = await api.store.read(draftPath(id), { as: 'json' }); } catch (e) { disk = null; }
    if (!disk || typeof disk !== 'object' || !Array.isArray(disk.parts)) disk = null;
    let bk = null; try { bk = JSON.parse(lsGet(backupKey(id)) || 'null'); } catch (e) { bk = null; }
    if (bk && bk.d && typeof bk.d === 'object' && String(bk.d.at || '') > String((disk && disk.at) || '')) {
      if (!disk || (disk.rev || '') === (bk.base || '')) return { d: cleanDraft(Object.assign({}, bk.d, { trace: disk ? disk.trace : null }), id), rev: disk ? disk.rev || '' : '', pending: true, note: 'Your last change, made just before the page closed, was brought back.' };
      lsSet(backupKey(id), null);
      const d = cleanDraft(bk.d, api.randomSeed().slice(0, 10)); d.name = (d.name || 'Untitled draft').slice(0, 64) + ' (this window)';
      return { d, rev: '', pending: true, note: 'This draft was changed in another window after your last change here. Your change is kept as a new draft, "' + d.name + '"; the other version is kept too (All my icons… lists both).' };
    }
    if (bk) lsSet(backupKey(id), null);   // older than the file: nothing to bring back
    return disk ? { d: cleanDraft(disk, id), rev: disk.rev || '' } : null;
  }
  async function fromDisk(why) {   // another window wrote the open draft and this one has no change of its own waiting: show that version
    if (!D || !api || S.saveTimer || S.saving || S.draw || S.winOff.length) return;
    const me = D; let disk = null; try { disk = await api.store.read(draftPath(me.id), { as: 'json' }); } catch (e) { return; }
    if (!api || D !== me || S.saveTimer || !disk || typeof disk !== 'object' || !Array.isArray(disk.parts) || (disk.rev || '') === (S.diskRev || '')) return;
    D = cleanDraft(disk, me.id); S.diskRev = disk.rev || ''; S.undo = []; S.redo = []; S.sel = new Set(); clearPts(); S.msg = why; build(); listDrafts();
  }
  function blank() { return cleanDraft({ name: '', c1: PAIRS[0][0], c2: PAIRS[0][1], parts: [], origin: '-' }, newId()); }
  // (polish7) the tab is built again (a draft opened from All my icons…, New icon, New blank, Remove draft…): when the keyboard focus was in the tab and the
  // build dropped it to the page, it goes to All my icons… (never moved on a first showing, where the focus was not in the tab)
  function keepFocus() { const had = !!(root && root.contains(document.activeElement) && document.activeElement !== root); return () => { if (!had || !root) return; const a = document.activeElement; if (a && a !== document.body && root.contains(a)) return; const b = root.querySelector('[data-act="all-icons"]'); if (b) b.focus({ preventScroll: true }); }; }
  async function openDraft(id) {
    if (S.saveTimer) await keepDraft(); else await S.chain;
    const r = await loadDraft(id);
    if (!r) { msg('That draft could not be read; a new one is started.'); D = blank(); S.diskRev = ''; }
    else { D = r.d; S.diskRev = r.rev; S.msg = r.note || ''; }
    S.fresh = ''; S.undo = []; S.redo = []; S.sel = new Set(); clearPts(); keepLast(D.id, D.name); S.status = D.at ? 'Draft opened' : ''; const had = keepFocus(); build(); had(); listDrafts();
    if (r && r.pending) { touch(); await keepDraft(); }
  }
  async function startNew(d, why, sameFile, undo0) {   // undo0: the state one Ctrl+Z goes back to (an icon as it was before it was fitted), else none
    if (S.saveTimer) await keepDraft(); else await S.chain;
    if (!sameFile) S.diskRev = '';
    D = d; S.fresh = ''; S.undo = undo0 ? [undo0] : []; S.redo = []; S.sel = new Set(); clearPts(); S.tool = 'select'; S.step = null; if (!d.parts.length && !d.under) S.startOpen = true; else if (S.startOpen) S.startOpen = false;
    const had = keepFocus(); build(); had(); if (why) msg(why);
    if (D.parts.length || D.under) await keepDraft(); else S.status = 'A new draft is kept as soon as you draw.';
    status(); listDrafts();
  }
  // the other drafts, newest first (S.draftRows: Open in studio finds the draft an icon of My icons was saved from). (D1, 2026-12-05) No list at the
  // top any more: "Other drafts…" and "In the trash…" were two dropdowns for what "All my icons…" (the wall, with its own trash list) does.
  async function listDrafts() {
    if (!ui) return; let L = [];
    try { L = (await api.store.list('assets/')).filter(x => DRAFT_RE.test(x.path) && x.size > 2); } catch (e) { S.draftRows = null; return; }
    L.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    const rows = [], more = L.length > 60;
    for (const x of L.slice(0, 60)) { const id = DRAFT_RE.exec(x.path)[1]; if (D && id === D.id) continue; let n = '', sk = ''; try { const j = await api.store.read(x.path, { as: 'json' }); n = j && typeof j.name === 'string' ? j.name.slice(0, 60) : ''; sk = j && typeof j.savedKey === 'string' ? j.savedKey : ''; } catch (e) { continue; } rows.push({ id, n, at: x.at || '', k: sk }); }
    S.draftRows = rows; void more;
  }
  async function removeDraft() {
    // (studio round) an empty draft that was never kept has no file: it said "moved to the trash" for nothing
    if (!D.at && !D.parts.length && !D.under && !D.trace) { msg('This draft is empty and was never kept, so there is nothing to remove.'); return; }
    const ok = await ed.ui.askYes('Remove this draft?', 'It goes to the trash in your figures folder. All my icons… → “In the trash (n)…” puts it back, also after a reload. Icons already saved to My icons stay.', 'Remove');
    if (!ok) return;
    clearTimeout(S.saveTimer); S.saveTimer = 0; await S.chain; lsSet(backupKey(D.id), null);
    try { if (await api.store.read(draftPath(D.id))) await api.store.remove(draftPath(D.id)); } catch (e) { msg('Not removed: ' + e.message); return; }
    keepLast('', ''); await startNew(blank(), 'The draft was moved to the trash; All my icons… → “In the trash…” puts it back. A new one is started.');
  }
  /* ----- (item 48) "All my icons…": my drafts as cards (the loader's ui.wall, as Home's figure cards) -----
     The studio still opens on the drawing; the wall is behind a button. Every icon I draw here is a draft
     (kept as soon as I draw, and kept after it is saved to My icons), so the wall shows every draft: its drawing in its own colors, its name,
     when it last changed, tagged "In My icons" once saved there. Open, Rename…, Duplicate and Move to trash are the studio's own draft files
     (the store's trash: "In the trash (n)…" puts one back; since D1 of 2026-12-05 the only way back, the two dropdowns at the top are gone).
     "← Drawing" goes back to the draft that was open. */
  let IW = null;
  function draftPic(d) {   // the draft drawn small, as the previews draw it (our own numbers and colors only)
    const s = svgEl('svg', { viewBox: '-50 -50 100 100', width: '100%', style: 'flex:1 1 auto;height:64px;min-height:0;display:block', 'aria-hidden': 'true', 'data-draft-pic': '' });
    const D0 = D; D = d; try { drawList(d.parts, { save: true }).forEach(x => s.appendChild(partNode(x.p, x.ns))); } finally { D = D0; }
    return s;
  }
  async function wallList() {
    const L = (await api.store.list('assets/')).filter(x => DRAFT_RE.test(x.path) && x.size > 2), out = [];
    const U = (ed && ed.icons && ed.icons.USER) || {};
    for (const x of L) {
      const id = DRAFT_RE.exec(x.path)[1]; let j = null;
      try { j = await api.store.read(x.path, { as: 'json' }); } catch (e) { j = null; }
      if (!j || typeof j !== 'object' || !Array.isArray(j.parts)) {   // (round wrap) a draft that cannot be read is named on the wall (as Documents names such a file), not left out; it stays as it is
        out.push({ id, name: 'Draft ' + id, at: x.at, bad: true, tag: 'Cannot be read', tagTitle: 'This file cannot be read as an icon draft. It is kept as it is.', no: ['duplicate', 'rename'], attrs: { 'data-draft': id, 'data-bad': 'draft' },
          preview: pv => { pv.append($('div', { class: 'sdw-l sdw-big', text: 'Cannot be read' }), $('div', { class: 'sdw-mut', text: 'This file (' + x.path.split('/').pop() + ') cannot be read as an icon draft. It is kept as it is; Move to trash takes it away.' })); } });
        continue; }
      const d = cleanDraft(j, id), n = d.parts.filter(p => !p.hid).length, mine = !!(d.savedKey && U[d.savedKey]);
      out.push({ id, name: d.name || 'Untitled draft', at: x.at || d.at, tag: mine ? 'In My icons' : '', tagTitle: mine ? 'Saved to My icons; Save over in the studio updates it' : '', attrs: { 'data-draft': id },
        preview: pv => { pv.style.alignItems = 'stretch'; pv.append(draftPic(d), $('div', { class: 'sdw-l sdw-mut', text: n + (n === 1 ? ' part' : ' parts') + (d.id === (D && D.id) ? ' · open in the studio' : '') }));
          if (d.words) pv.append($('div', { class: 'sdw-l', text: d.words })); } });
    }
    return out;
  }
  async function wallTrash() {
    let L = [], T = [];
    try { L = (await api.store.list('assets/')).filter(x => DRAFT_RE.test(x.path) && x.size > 2); } catch (e) { L = []; }
    const live = new Set(L.map(x => x.path));
    T = (await api.store.trash()).filter(x => DRAFT_RE.test(x.path || '') && !live.has(x.path) && x.size > 2);
    T.sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))); T = T.slice(0, 60);
    for (const t of T) { try { const j = await api.store.read(t.kept, { as: 'json' }); t.n = j && typeof j.name === 'string' ? j.name.slice(0, 80) : ''; } catch (e) { t.n = ''; } }   // (the name, from the kept copy, as the drafts list reads it)
    return T.map(t => ({ id: t.id, name: t.n || 'Untitled draft', at: t.at }));
  }
  // a draft's file changed from the wall (Rename): read as it is now (another window may have changed it), the change applied, a new revision
  async function wallEdit(id, fn) {
    if (D && D.id === id) { fn(D); touch(); await keepDraft(); return; }
    const j = await api.store.read(draftPath(id), { as: 'json' });
    if (!j || typeof j !== 'object' || !Array.isArray(j.parts)) throw new Error('That draft is not there any more');
    const d = cleanDraft(j, id); fn(d); d.at = new Date().toISOString(); d.rev = api.randomSeed().slice(0, 12);
    await api.store.write(draftPath(id), d);
  }
  function wallPlace() { if (api) api.place({ view: 'wall', item: D && D.at ? D.id : '', sub: { name: String((D && D.at && D.name) || '').slice(0, 120) } }); }   // (item 54) the wall, with the draft to go back to
  function makeIconWall() {
    return api.ui.wall({
      key: KEY, noun: 'icon', nouns: 'icons', title: 'All my icons',
      empty: { title: 'No icons yet', text: 'An icon you draw here is kept as a draft as soon as you draw, and stays here to change later, also after you save it to My icons.' },
      news: [{ label: 'New icon', act: 'new-icon', title: 'A blank drawing area for a new icon', attrs: { 'data-k': 'wall-new' }, run: async () => { S.wall = false; lsSet('q', null); S.pick = ''; S.found = []; S.msg = ''; await startNew(blank()); } }],
      list: wallList,
      open: async it => { if (it.bad) { ed.ui.toast('That file cannot be read as an icon draft, so it is kept as it is (Move to trash takes it away).'); return; } if (D && it.id === D.id) { closeWall(); return; } S.wall = false; await openDraft(it.id); },
      rename: async it => {
        const v = await ed.ui.askText('Name of the icon', it.name === 'Untitled draft' ? '' : it.name); if (v == null || !String(v).trim()) return;
        await wallEdit(it.id, d => { d.name = String(v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80); });
        if (IW) await IW.refresh({ fresh: [it.id], focus: it.id });
      },
      duplicate: async it => {
        const j = await api.store.read(draftPath(it.id), { as: 'json' });
        if (!j || typeof j !== 'object' || !Array.isArray(j.parts)) throw new Error('That draft is not there any more');
        const nid = newId(), d = cleanDraft(j, nid);
        d.name = (d.name || 'Untitled draft').slice(0, 73) + ' (copy)'; d.savedKey = ''; d.at = new Date().toISOString(); d.rev = api.randomSeed().slice(0, 12);   // (a copy is a new icon: Save over never writes into the first one's icon)
        await api.store.write(draftPath(nid), d);
        if (IW) await IW.refresh({ fresh: [nid], focus: nid });
      },
      trash: async it => {
        if (!(await ed.ui.askYes('Move this draft to the trash?', 'It goes to the trash in your figures folder; “In the trash (n)…” on All my icons puts it back, also after a reload. An icon already saved to My icons stays there.', 'Move to trash', true))) return;
        const open = D && D.id === it.id;
        if (open) { clearTimeout(S.saveTimer); S.saveTimer = 0; await S.chain; }
        lsSet(backupKey(it.id), null);
        await api.store.remove(draftPath(it.id));
        if (open) { D = blank(); S.diskRev = ''; S.undo = []; S.redo = []; S.sel = new Set(); clearPts(); S.startOpen = true; S.step = null; S.fresh = ''; lsSet('last', null); wallPlace();
          S.status = 'A new draft is kept as soon as you draw.'; S.msg = 'The draft that was open went to the trash; “In the trash (n)…” on All my icons puts it back. A new one is started.'; }   // (studio round) the drawing's top bar said "Draft kept" of the blank draft
        if (IW) await IW.refresh();
      },
      trashList: wallTrash,
      restore: async entry => { const p = await api.store.restore(entry.id), m = DRAFT_RE.exec(p || ''); return m ? m[1] : null; }
    });
  }
  async function showWall(opt) {
    if (!api || !root) return;
    if (S.draw) cancelDraw();
    if (S.saveTimer) await keepDraft(); else await S.chain;   // the open draft's card shows its last change
    if (!api || !root) return;
    S.wall = true; ui = null; S.drag = null;
    if (!IW) IW = makeIconWall();
    const back = $('button', { type: 'button', class: 'sdw-back', 'data-wall-back': KEY, 'data-act': 'wall-back', text: '← Drawing', title: 'Back to the drawing', onclick: () => closeWall() });
    root.replaceChildren($('div', { class: 'ics ics-wallw' }, [$('div', { class: 'ics-top' }, [back, $('h2', { text: 'All my icons', style: { margin: '0', fontSize: '15px' } })]), IW.el]));
    wallPlace();
    await IW.refresh(opt || {});
  }
  function closeWall() {
    S.wall = false; if (!api || !root) return;
    build(); listDrafts();
    if (D && D.at) keepLast(D.id, D.name); else api.place({ view: 'draft', item: '', sub: {} });
    const b = root.querySelector('[data-act="all-icons"]'); if (b) b.focus({ preventScroll: true });
  }
  function msg(t) { S.msg = t || ''; if (ui) ui.msg.textContent = S.msg; if (t) ed.ui.srSay(t); }
  // (studio round 2026-12-09) the icon this draft was saved as, while it is still in My icons ('' once it was removed there, e.g. from the Add panel):
  // the save card offered "Save over the icon I saved" for an icon that was gone, and then said "Saved over" for what was saved as a new icon
  const mine = () => (D && D.savedKey && ed && ed.icons && ed.icons.USER && ed.icons.USER[D.savedKey] ? D.savedKey : '');
  // the save card's Name field follows a name changed by the program (a draft kept as "… (this window)"), unless it is being typed in
  function nameField() { const n = ui && ui.save && ui.save.querySelector('input[aria-label="Name"]'); if (n && document.activeElement !== n && n.value !== D.name) n.value = D.name; }
  function status() { if (ui) ui.status.textContent = S.status; }

  /* ----- the screen ----- */
  const CSS = `
.ics{display:flex;flex-direction:column;gap:10px;font-size:13px;color:var(--ink)}
.ics-muted{color:var(--muted)}
.ics input[type=search],.ics input[type=text],.ics input[type=number],.ics select{height:30px;padding:0 8px;border:1px solid var(--line-strong);border-radius:6px;background:var(--field);color:var(--ink);font:inherit;font-size:13px;box-sizing:border-box;max-width:100%}
.ics input:focus-visible,.ics select:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.ics .ics-art:focus{outline:none}
.ics .ics-art:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ics-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ics-top{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}
.ics-top .ics-name{font-weight:600;min-width:10ch}
.ics .ics-top button[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft)}
.ics-status{color:var(--muted);font-size:12px}
.ics-top .ics-status{flex:100 1 0;min-width:12ch;line-height:1.25}   /* (item 48) the status line wraps beside the name, so "All my icons…" adds no row at 1366 px */
.ics-msg{color:var(--ink-2);font-size:12.5px;min-height:1.45em;line-height:1.45}
.ics-msg:empty{visibility:hidden}   /* (usability round: the line keeps its place, so a message does not push the drawing area down under the pointer) */
.ics-steps{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center;font-size:12px;flex-basis:100%;padding-top:6px;border-top:1px solid var(--line)}
.ics-steps:empty{display:none}
.ics .ics-steps button.ics-step{height:26px;padding:0 10px;border-radius:999px;font-size:12px;border:1px solid var(--line);background:var(--field);color:var(--ink-2)}
.ics .ics-steps button.ics-step[aria-current=step]{border-color:var(--accent);background:var(--accent-soft);color:var(--ink);font-weight:600}
.ics-steps .ics-stephelp{flex:1 1 220px;color:var(--muted);min-width:0;font-size:11.5px;line-height:1.3;min-height:2.6em}
.ics .ics-steps button.ics-link,.ics button.ics-link{border:none;background:none;height:auto;padding:0 2px;color:var(--accent);text-decoration:underline;font-size:12px;cursor:pointer}
.ics-start{display:flex;flex-direction:column;gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}
.ics-start[hidden]{display:none}
.ics-startrow{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center}
.ics-tabs{display:flex;gap:4px}
.ics-tabs{flex-wrap:wrap}   /* (item 75) on a narrow phone the three tabs wrap instead of making the page wider than the screen */
.ics .ics-tabs button{height:26px;padding:0 10px;font-size:12px;border-radius:6px}
.ics .ics-tabs button[aria-selected=true]{background:var(--accent-soft);border-color:var(--accent);color:var(--ink);font-weight:600}
.ics-start h3,.ics-side h3,.ics-prev h3,.ics-save h3,.ics-checks h3{margin:0 0 6px;font-size:13px;font-weight:650;color:var(--ink)}
.ics-found{display:flex;flex-wrap:wrap;gap:6px;flex:1 1 100%;min-width:0;padding-bottom:2px}   /* (usability round: the icons wrap onto rows instead of running off the right edge) */
.ics-said{margin:8px 0 0;padding:6px 10px;border-left:3px solid var(--ok);background:var(--accent-soft);border-radius:6px;font-size:12.5px;color:var(--ink)}
.ics button.ics-ic{flex:none;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;height:auto;white-space:normal;gap:1px;width:64px;padding:3px 2px;border:1px solid var(--line);border-radius:8px;background:var(--field);color:var(--ink-2);font-size:10.5px;cursor:pointer;text-align:center;line-height:1.15;overflow:hidden}
.ics button.ics-ic[aria-pressed=true]{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-soft)}
.ics-ic svg{width:30px;height:30px}
.ics-ic span{max-width:60px;overflow:hidden;white-space:normal;overflow-wrap:break-word;hyphens:auto;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;height:2.3em}   /* (round 10, ed2) a long name wraps to two lines, then an ellipsis (it was cut after a few letters on one line); two lines are kept for every name so the cells line up; the full name is the cell's tooltip and accessible name */
.ics-mine{display:flex;flex-wrap:wrap;gap:8px}
.ics-mine .ics-mi{display:flex;gap:8px;align-items:center;padding:4px 8px 4px 4px;border:1px solid var(--line);border-radius:8px;background:var(--field);max-width:100%}
.ics-mi svg{flex:none}
.ics-mi span{max-width:18ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ics-mi button{height:26px;font-size:12px;padding:0 8px}
.ics-main{display:grid;grid-template-columns:44px minmax(280px,1fr) 300px;gap:12px;align-items:start}
.ics-tools{display:flex;flex-direction:column;gap:4px;position:sticky;top:8px}
.ics-tools button{width:40px;height:40px;padding:0;display:grid;place-items:center;border-radius:8px}
.ics-tools button[aria-pressed=true]{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
.ics-tools hr{width:30px;border:none;border-top:1px solid var(--line);margin:3px auto}
.ics-ti{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
.ics-board{position:sticky;top:8px;z-index:2;border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:8px}   /* (polish 2026-12-07) z-index: on a phone the side cards scroll under the board; their swatches no longer paint over it */
.ics-artwrap{position:relative;max-width:min(820px,calc(100vh - 96px));min-width:240px;margin:0 auto}
.ics-board svg.ics-art{display:block;width:100%;aspect-ratio:1;touch-action:none;user-select:none;-webkit-user-select:none;background:var(--field);border-radius:6px}
.ics-board svg.ics-art.pan{cursor:grab}
.ics-zoom{position:absolute;left:6px;bottom:6px;display:flex;gap:3px;align-items:center;flex-wrap:wrap;padding:3px;border:1px solid var(--line);border-radius:8px;background:var(--panel);opacity:.93}
.ics .ics-zoom button{height:24px;min-width:26px;padding:0 7px;font-size:12px}
.ics-zoom output{min-width:44px;text-align:center;font-size:12px;color:var(--ink-2);font-variant-numeric:tabular-nums}
.ics-hint{color:var(--muted);font-size:12px;margin:6px 2px 0;min-height:1.3em}
.ics-quiet{font-size:12px;color:var(--ink-2);margin:2px 2px 0}
.ics-side{display:flex;flex-direction:column;gap:10px;padding-right:2px} /* (item 46: one scroll, no box of its own inside the scrolling page) */
.ics-card{padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}
.ics-sw{display:flex;flex-wrap:wrap;gap:4px}
.ics .ics-sw button{width:26px;height:26px;padding:0;border-radius:6px;border:1px solid var(--line-strong);position:relative}
.ics-sw button[aria-pressed=true]{outline:2px solid var(--accent);outline-offset:1px}
html.dark .ics .ics-sw button:not(.none),html.dark .ics button.ics-pair{border-color:#8b93a1}   /* (polish 2) a dark swatch (navy) on the dark card had no edge to see */
.ics-sw button.none:after{content:"";position:absolute;left:3px;right:3px;top:50%;border-top:2px solid var(--danger)}
.ics-lab{font-size:11.5px;color:var(--muted);margin:8px 0 3px}
.ics-chips{display:flex;flex-wrap:wrap;gap:4px}
.ics .ics-chips button{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:0;height:auto;line-height:1.15;padding:3px 8px;min-width:52px;font-size:12px}
.ics-chips button small{font-size:10px;color:var(--muted)}
.ics-chips button[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft)}
.ics button.ics-pair{display:flex;gap:0;width:34px;height:20px;padding:0;border-radius:5px;overflow:hidden;border:1px solid var(--line-strong)}
.ics-pair i{flex:1;display:block;height:100%}
.ics-colors{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.ics-colors label{display:flex;align-items:center;gap:5px}
.ics-colors input[type=color]{width:34px;height:26px;padding:0;border:1px solid var(--line-strong);border-radius:5px;background:none}
.ics-parts{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px}
.ics-parts li{display:flex;align-items:center;gap:6px;padding:2px 4px;border-radius:6px;border:1px solid transparent}
.ics-parts li[aria-selected=true]{background:var(--accent-soft);border-color:var(--accent-line)}
.ics-parts li.off .ics-pn{opacity:.5;text-decoration:line-through}
.ics-parts svg{flex:none;width:22px;height:22px;background:var(--field);border:1px solid var(--line);border-radius:4px}
.ics .ics-parts button.ics-pn{flex:1;min-width:0;text-align:left;height:24px;border:none;background:none;padding:0 2px;font-size:12px;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;line-height:24px}   /* (rel16) block: a flex button cut its name mid-letter without the … */
.ics .ics-parts button.ics-pt{flex:none;height:22px;min-width:22px;padding:0 5px;font-size:11px}
.ics .ics-parts button.ics-pt[aria-pressed=true]{background:var(--accent-soft);border-color:var(--accent)}
.ics-prev{padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}
.ics-strip{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}
.ics-page{display:flex;gap:10px;align-items:flex-end;padding:10px 12px;border-radius:8px;border:1px solid var(--line)}
.ics-page.light{background:#ffffff}
.ics-page.dark{background:${DARK_PAGE}}
.ics-page figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:3px}
.ics-page figcaption{font-size:10px;color:#6b7280}
.ics-page.dark figcaption{color:#9ca3af}
.ics-px canvas{image-rendering:pixelated;image-rendering:crisp-edges;border:1px solid var(--line);background:#fff}
.ics-checks ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}
.ics-checks li{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.ics-checks li b{font-size:11px;padding:0 6px;border-radius:999px}
.ics-checks li.ok b{background:var(--accent-soft);color:var(--ink-2)}
.ics-checks li.warn b{background:var(--note-card);color:var(--note-btn-ink);border:1px solid var(--note-card-line)}
.ics-checks li button{font-size:12px;padding:1px 8px}
.ics-checks li .ics-why{flex-basis:100%;margin:0 0 0 44px;font-size:12px;color:var(--muted)}
.ics-save .ics-fields{display:grid;grid-template-columns:auto 1fr;gap:6px 8px;align-items:center}
.ics-save input,.ics-save select{min-width:0;width:100%}
.ics-sum{font-size:12px;color:var(--ink-2)}
.ics-under{font-size:12px}
.ics-tick{display:flex;gap:7px;align-items:flex-start;line-height:1.35;padding:1px 0}
.ics-tick input{margin:2px 0 0;flex:none}
.ics-slide{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--muted)}
.ics-slide input{flex:1;min-width:60px}
.ics-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media (max-width:1100px){.ics-main{grid-template-columns:44px minmax(260px,1fr)}.ics-side{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));position:static;max-height:none;overflow:visible}}
@media (max-width:820px){.ics-two{grid-template-columns:1fr}}
/* (polish 2) a phone: the tools share one row (Mirror sat alone on a second one) and the board scrolls with the page: kept at the top it took half the screen while the cards were changed */
/* (2026-12-08, the owner chose B) on a phone the board shrinks to fit and stays at the top while the controls scroll under it (.ics-main steps aside, so the board can stay up while every card below it scrolls, not only the side cards) */
@media (max-width:640px){.ics-main{display:contents}.ics-tools{flex-direction:row;flex-wrap:wrap;position:static}.ics-tools{flex-wrap:nowrap;gap:3px}.ics-tools button{flex:1 1 0;width:auto;min-width:0;max-width:44px}.ics-tools hr{flex:none;width:1px;height:30px;border-top:none;border-left:1px solid var(--line);margin:5px 1px}.ics-board{position:sticky;top:0;padding:6px;border-radius:0 0 10px 10px;box-shadow:0 6px 12px -8px rgba(0,0,0,.35)}.ics-artwrap{max-width:min(100%,46vh);min-width:0}.ics-side{display:flex}.ics-startrow input{flex-basis:100%!important}}
/* (phone round 2026-12-09) a finger: the zoom buttons 36 px (they sit on the board), the color pairs 40 x 32, the color fields 40 px tall, a tick's
   line and a link-styled button 32, a part's color swatches 36; and on a phone what a step or Save... brings into sight lands below the board that stays at the top (it went
   under it): --ics-bh is the board's height, kept by boardKeep() */
html.phone .ics .ics-zoom button{height:36px;min-height:36px;min-width:36px}
html.phone .ics button.ics-pair{width:40px;height:32px;min-height:32px}
html.phone .ics-colors input[type=color]{width:44px;height:40px}
html.phone .ics-tick{min-height:32px;align-items:center}html.phone .ics-tick input{margin:0}
html.phone .ics button.ics-link{min-height:32px;min-width:40px;justify-content:center}
html.phone .ics .ics-sw button{width:36px;height:36px;min-height:36px}
@media (max-width:640px){.ics-side,.ics-prev,.ics-two,.ics-side *,.ics-prev *,.ics-two *{scroll-margin-top:calc(var(--ics-bh,0px) + 8px)}}
/* (round fumisc, digest question 11) a phone: the tool's hint under the drawing is one line (it took six, about 100 px of the board that stays at
   the top) with "more" beside it for the rest; a desktop shows the whole hint and no "more" */
.ics-hintrow{display:block}.ics-hintrow>.ics-more{display:none}
@media (max-width:640px){.ics-hintrow{display:flex;align-items:center;gap:6px;margin:6px 2px 0}.ics-hintrow>.ics-hint{flex:1 1 auto;min-width:0;margin:0}
  .ics-hintrow:not(.open)>.ics-hint{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ics-hintrow>.ics-more:not([hidden]){display:inline-flex;flex:none}}
`;
  const STEPS = [['What are you drawing?', 'Type what it is in the search box below: if the library has it, start from it instead of drawing it again.'],
    ['Start from', 'Take the icon apart into parts you can change, draw over it faded, or start from a blank box.'],
    ['Draw or change it', 'Shapes, the pen (P: click for corners, drag for curves with handles) and the pencil (B). Double-click a part to edit its points.'],
    ['Colors', 'Pick a pair on the right: every part follows main, accent or a shade of them, so the icon recolors like a built-in one.'],
    ['Check and save', 'Read the checks below (they never stop you), then save it to My icons and place it in your figure.']];
  // (phone round) a phone: the board stays at the top of the page while the cards scroll under it (the owner chose B, 2026-12-08); its height is kept in
  // --ics-bh, so what a step or Save... scrolls to (scroll-margin-top in the CSS) lands below it, not under it
  let boardRO = null;
  function boardKeep(board) {
    if (boardRO) { boardRO.disconnect(); boardRO = null; }
    const put = () => { const ics = board.closest('.ics'); if (ics) ics.style.setProperty('--ics-bh', Math.round(board.getBoundingClientRect().height) + 'px'); };
    if (typeof ResizeObserver === 'function') { boardRO = new ResizeObserver(put); boardRO.observe(board); } else setTimeout(put, 0);
  }
  // (round fumisc) the one-line hint on a phone: "more" shows only while the line is cut (or opened); it follows every new hint and width
  let hintObs = [];
  function hintFit() {
    const h = ui && ui.hint, row = h && h.parentElement, b = row && row.querySelector('.ics-more'); if (!b) return;
    const open = row.classList.contains('open'), cut = !open && h.scrollWidth > h.clientWidth + 1;
    b.hidden = !(open || cut) || !matchMedia('(max-width:640px)').matches; b.textContent = open ? 'less' : 'more'; b.setAttribute('aria-expanded', String(open)); b.title = open ? 'Show the hint on one line' : 'Show the whole hint';
  }
  function hintWatch(h) {
    hintObs.forEach(o => o.disconnect()); hintObs = [];
    const go = () => requestAnimationFrame(hintFit);
    if (typeof MutationObserver === 'function') { const m = new MutationObserver(go); m.observe(h, { childList: true, characterData: true, subtree: true }); hintObs.push(m); }
    if (typeof ResizeObserver === 'function') { const r = new ResizeObserver(go); r.observe(h); hintObs.push(r); }
  }
  function boardSticks() { const b = ui && ui.art && ui.art.closest('.ics-board'); return !!b && getComputedStyle(b).position === 'sticky' && matchMedia('(max-width:640px)').matches; }
  function stepNow() { if (S.step != null) return S.step; if (mine()) return 4; if (D.parts.length) return 2; return S.pick ? 1 : 0; }
  function buildSteps() {
    if (!ui) return; const box = ui.steps;
    if (lsGet('steps') === 'off') { box.replaceChildren($('button', { type: 'button', class: 'ics-link', text: 'Show the five steps', onclick: () => { lsSet('steps', null); buildSteps(); const b = ui.steps.querySelector('[aria-current="step"]') || ui.steps.querySelector('button'); if (b) b.focus({ preventScroll: true }); } })); return; }   // (polish7: Hide and Show the five steps keep the keyboard focus in the bar; it fell to the page)
    const cur = stepNow();
    box.replaceChildren(...STEPS.map(([t], i) => $('button', { type: 'button', class: 'ics-step', 'aria-current': i === cur ? 'step' : null, text: (i + 1) + ' ' + t, onclick: () => goStep(i) })),
      $('span', { class: 'ics-stephelp', text: STEPS[cur][1] }), $('button', { type: 'button', class: 'ics-link', text: 'Hide', onclick: () => { lsSet('steps', 'off'); buildSteps(); const b = ui.steps.querySelector('button'); if (b) b.focus({ preventScroll: true }); } }));
  }
  function goStep(i) {
    S.step = i; buildSteps();
    if (i <= 1) { openStart(true, 'lib'); if (i === 0) ui.q.focus(); }
    else if (i === 2) { ui.art.focus({ preventScroll: true }); ui.art.scrollIntoView({ block: 'nearest' }); }
    else if (i === 3) { const c = ui.side.querySelector('.ics-card'); if (c) c.scrollIntoView({ block: 'nearest' }); const b = ui.side.querySelector('input[type=color]'); if (b) b.focus({ preventScroll: true }); }
    else { ui.chk.scrollIntoView({ block: 'start' }); }
  }
  function openStart(open, tab) {
    if (!ui) return; S.startOpen = open; if (tab) S.startTab = tab;
    ui.start.hidden = !open; ui.startBtn.setAttribute('aria-expanded', String(open)); ui.startBtn.textContent = 'Start from an icon…'; ui.startBtn.setAttribute('aria-pressed', String(open)); ui.startBtn.title = open ? 'Fold the starting points away' : 'Search the library or open one of My icons';
    if (open) buildStart();
  }
  function build() {
    root.replaceChildren(); S.draw = null; S.drag = null;
    const status = $('span', { class: 'ics-status', role: 'status', text: S.status });
    const name = $('span', { class: 'ics-name', text: D.name || 'Untitled draft' });
    const startBtn = $('button', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'ics-start', onclick: () => openStart(!S.startOpen) });
    const steps = $('nav', { class: 'ics-steps', 'aria-label': 'Five steps to an icon' });
    const allBtn = $('button', { type: 'button', text: 'All my icons…', 'data-act': 'all-icons', title: 'Every icon drawn here as a card, with search and sort', onclick: () => showWall({ focus: D && D.at ? D.id : null }) });   // (item 48) the wall of my drafts
    const top = $('div', { class: 'ics-top' }, [name, status, $('span', { style: { flex: '1' } }), allBtn, startBtn,
      $('button', { type: 'button', text: 'Save…', title: 'Name it and save it to My icons (the card below the drawing)', onclick: () => { ui.save.scrollIntoView({ block: boardSticks() ? 'start' : 'center' }); const n = ui.save.querySelector('input[aria-label="Name"]'); if (n) n.focus({ preventScroll: true }); } }),
      $('button', { type: 'button', text: 'New blank', onclick: () => { lsSet('q', null); S.pick = ''; S.found = []; S.msg = ''; return startNew(blank()); } }),
      $('button', { type: 'button', text: 'Remove draft…', onclick: removeDraft }), steps]);
    const msgEl = $('div', { class: 'ics-msg', role: 'status', 'aria-live': 'polite', text: S.msg });
    // start from a built-in icon (design 3.4 / guided step 1: "What are you drawing?") or from one of My icons (Open in studio)
    const q = $('input', { type: 'search', placeholder: 'What are you drawing? (mitochondrion, mouse, flask…)', 'aria-label': 'What are you drawing? Search the icons', style: { flex: '1 1 300px', minWidth: '0', maxWidth: '460px' }, value: lsGet('q') || '' });
    const found = $('div', { class: 'ics-found', role: 'list', 'aria-label': 'Icons of the library' });
    const pickRow = $('div', { class: 'ics-row', style: { flexBasis: '100%' } });
    q.addEventListener('input', () => { lsSet('q', q.value); search(q.value); });
    const startBody = $('div');
    const start = $('section', { class: 'ics-start', id: 'ics-start', 'aria-label': 'Starting points' }, [startBody]);
    // tools
    const toolBtns = TOOLS.map(([k, t, key]) => { const b = $('button', { type: 'button', title: t + ' (' + key + ')', 'aria-label': t, 'aria-pressed': String(S.tool === k), 'data-tool': k, onclick: () => { setTool(k); showArt(); } }); b.appendChild(icon24(TOOL_ICON[k])); return b; });
    const undoB = $('button', { type: 'button', title: 'Undo (Ctrl+Z)', 'aria-label': 'Undo', 'data-act': 'undo', onclick: () => undo() }); undoB.appendChild(icon24('<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -6)"/>'));
    const redoB = $('button', { type: 'button', title: 'Redo (Ctrl+Y)', 'aria-label': 'Redo', 'data-act': 'redo', onclick: () => redo() }); redoB.appendChild(icon24('<path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 0 0 0 12h2" transform="translate(0 -6)"/>'));
    const symB = $('button', { type: 'button', title: 'Mirror while drawing: each new part gets a live mirrored copy (left-right)', 'aria-label': 'Mirror while drawing', 'aria-pressed': String(S.symNew === 'x'), 'data-act': 'symnew', onclick: () => { S.symNew = S.symNew ? '' : 'x'; symB.setAttribute('aria-pressed', String(!!S.symNew)); msg(S.symNew ? 'Mirror while drawing is on: each new part gets a live mirrored copy about the middle line. It is saved as real parts.' : 'Mirror while drawing is off.'); drawUi(); } });
    symB.appendChild(icon24('<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 6L4 18h5z"/><path d="M15 6l5 12h-5z"/>'));
    const tools = $('div', { class: 'ics-tools', role: 'toolbar', 'aria-label': 'Drawing tools' }, toolBtns.concat([$('hr'), undoB, redoB, $('hr'), symB]));
    // the artboard
    const art = svgEl('svg', { class: 'ics-art', viewBox: [S.view.x, S.view.y, S.view.s, S.view.s].map(f2).join(' '), role: 'application', tabindex: '0', 'aria-label': 'The icon\'s drawing area: a box of 100 units. With the keyboard: choose a tool (R, E, L, P, B), press Enter here to add that shape in the middle; N picks the next part, Shift+N the one before; arrow keys move it (Shift: by 2.5); Delete removes it; plus and minus zoom, 0 fits.' });
    const gGuide = svgEl('g', { 'pointer-events': 'none' }), gUnder = svgEl('g', { 'pointer-events': 'none' }), gParts = svgEl('g'), gUi = svgEl('g');
    art.append(gGuide, gUnder, gParts, gUi);
    art.addEventListener('pointerdown', down); art.addEventListener('dblclick', dbl);
    art.addEventListener('wheel', wheel, { passive: false });
    art.addEventListener('pointerenter', () => { S.hover = true; }); art.addEventListener('pointerleave', () => { S.hover = false; });
    const zl = $('output', { 'aria-live': 'polite', title: 'Zoom (100% = the whole artboard)' });
    const zoom = $('div', { class: 'ics-zoom', role: 'group', 'aria-label': 'Zoom' }, [
      $('button', { type: 'button', text: '−', title: 'Zoom out (-)', 'aria-label': 'Zoom out', onclick: () => zoomAt(1 / 1.5) }), zl,
      $('button', { type: 'button', text: '+', title: 'Zoom in (+)', 'aria-label': 'Zoom in', onclick: () => zoomAt(1.5) }),
      $('button', { type: 'button', text: 'Fit', title: 'The whole artboard (0)', onclick: zoomFit }),
      $('button', { type: 'button', text: 'Selection', title: 'Zoom to the selection', onclick: zoomSel })]);
    zoom.title = 'Ctrl+wheel or + and - zoom; Space+drag, the middle button or two fingers pan; 0 fits';
    const hint = $('div', { class: 'ics-hint', 'aria-live': 'polite' });
    const hintMore = $('button', { type: 'button', class: 'ics-link ics-more', hidden: true, 'aria-expanded': 'false', text: 'more', title: 'Show the whole hint' });
    const hintRow = $('div', { class: 'ics-hintrow' + (S.hintOpen ? ' open' : '') }, [hint, hintMore]);
    hintMore.addEventListener('click', () => { S.hintOpen = !hintRow.classList.contains('open'); hintRow.classList.toggle('open', S.hintOpen); hintFit(); });
    const quiet = $('div', { class: 'ics-quiet' });
    const underRow = $('div', { class: 'ics-row ics-under' });
    const board = $('div', { class: 'ics-board' }, [$('div', { class: 'ics-artwrap' }, [art, zoom]), hintRow, quiet, underRow]);
    hintWatch(hint);
    const side = $('div', { class: 'ics-side' });
    const main = $('div', { class: 'ics-main' }, [tools, board, side]);
    boardKeep(board);
    const prev = $('section', { class: 'ics-prev', 'aria-label': 'Previews' });
    const chk = $('section', { class: 'ics-card ics-checks', 'aria-label': 'Checks' });
    const save = $('section', { class: 'ics-card ics-save', 'aria-label': 'Save to My icons' });
    root.appendChild($('div', { class: 'ics' }, [top, msgEl, start, main, prev, $('div', { class: 'ics-two' }, [chk, save])]));
    ui = { name, status, msg: msgEl, steps, start, startBody, startBtn, q, found, pickRow, tools, undoB, redoB, symB, art, gGuide, gUnder, gParts, gUi, zl, hint, quiet, underRow, side, prev, chk, save };
    guides(gGuide); zoomLabel();
    openStart(S.startOpen == null ? !(D.parts.length || D.under) : S.startOpen);
    draw(); buildSave(); buildSteps();
  }
  function buildStart() {
    const lib = S.startTab !== 'mine', tab = (k, t) => $('button', { type: 'button', role: 'tab', 'aria-selected': String((k === 'lib') === lib), text: t, onclick: () => { S.startTab = k; buildStart(); } });
    const tabs = $('div', { class: 'ics-tabs', role: 'tablist' }, [tab('lib', 'The library'), tab('mine', 'My icons'), tab('trace', 'A picture to trace')]);
    if (S.startTab === 'trace') { const inp = $('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: e => { const f = e.target.files && e.target.files[0]; if (f) pickTrace(f); e.target.value = ''; } });
      put(ui.startBody, $('div', { class: 'ics-startrow' }, [$('b', { text: 'Start from' }), tabs, inp, $('button', { type: 'button', text: D.trace ? 'Choose another picture…' : 'Choose a picture…', onclick: () => inp.click() })]),
        $('div', { class: 'ics-muted', text: 'A sketch or a photo shown faded under the drawing, locked; it stays in this draft and is never saved with the icon. Tracing or copying someone else\'s drawing can copy their work: check you may use it, and credit it.' })); return; }
    if (lib) { put(ui.startBody, $('div', { class: 'ics-startrow' }, [$('b', { text: 'Start from' }), tabs, ui.q, ui.found, ui.pickRow])); search(ui.q.value); return; }
    const I = ed.icons, keys = Object.keys(I.USER || {}).filter(k => I.ICONS[k]).slice(0, 200);
    put(ui.startBody, $('div', { class: 'ics-startrow' }, [$('b', { text: 'Start from' }), tabs]),
      keys.length ? $('div', { class: 'ics-mine', role: 'list', 'aria-label': 'My icons' }, keys.map(k => $('div', { class: 'ics-mi', role: 'listitem' }, [thumb(k, 34), $('span', { text: I.USER[k].n || k, title: I.USER[k].n || k }),
        $('button', { type: 'button', text: 'Open in studio', title: 'Change its drawing here; Save over updates My icons', onclick: () => openMine(k) }),
        $('button', { type: 'button', text: 'Place', title: 'Place it in the open figure', onclick: () => placeKey(k) })])))
        : $('div', { class: 'ics-muted', text: 'My icons is empty. Icons you save here, or with Save as icon in the editor, are listed here to change later.' }));
  }
  async function openMine(k) {   // design 3.6 "Editing later": its draft if kept, else its parts (colors read back as roles where they can be)
    if (D && D.savedKey === k) { msg('This icon is the draft already open.'); return; }
    if (!S.draftRows) await listDrafts();
    const row = (S.draftRows || []).find(r => r.k === k);
    if (row) { await openDraft(row.id); msg('Opened the draft of "' + (ed.icons.USER[k].n || k) + '". Save over the icon I saved writes the change into My icons.'); return; }
    let r; try { r = takeApart(ed, k); } catch (e) { msg('Could not open it: ' + e.message); return; }
    const u = ed.icons.USER[k] || {};
    const f = fitIn(r, t => cleanDraft({ name: u.n || k, words: String(u.t || '').split(/\s+/).slice(0, 8).join(' '), cat: u.cat || '', c1: t.c1, c2: t.c2, parts: t.parts, under: t.under, from: u.from || '', savedKey: k }, newId())), d = f.d;
    await startNew(d, 'Opened "' + (u.n || k) + '" from My icons as ' + d.parts.length + ' parts. ' + f.said + r.notes.join(' ') + ' Save over the icon I saved writes the change into My icons.', false, f.undo0);
  }
  // a tool chosen while the drawing area is mostly out of sight brings it into view; one that is mostly in view (at 1366 x 768 its foot is often
  // cut) no longer moves the page (usability round 2026-11-27, finding 18: the page jumped between choosing the Pencil and drawing)
  function showArt() { if (!ui) return; const r = ui.art.getBoundingClientRect(), h = window.innerHeight, vis = Math.min(r.bottom, h) - Math.max(r.top, 56); if (vis >= Math.min(300, 0.45 * r.height)) return; ui.art.closest('.ics-board').scrollIntoView({ block: 'start' }); }
  function pickTrace(file) {   // the picture is read here and drawn again on a canvas (no metadata kept, at most 1,200 px); nothing is sent anywhere
    if (!/^image\/(png|jpeg|webp)$/.test(file.type || '') || file.size > 30e6) { msg('That file is not a PNG, JPEG or WebP picture under 30 MB.'); return; }
    const rd = new FileReader(); rd.onerror = () => msg('The picture could not be read.');
    rd.onload = () => { const im = new Image(); im.onerror = () => msg('The picture could not be read.'); im.onload = () => {
      const k = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(im, 0, 0, w, h); let url = c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.85); if (url.length > 2900000) url = c.toDataURL('image/jpeg', 0.6);
      if (!D || url.length > 2900000) { msg('The picture is too large to keep in the draft.'); return; }
      D.trace = url; D.traceOn = true; touch(); draw(); openStart(false); msg('The picture is under the drawing, faded and locked; it is never saved with the icon. Tracing someone else\'s drawing can copy their work: check you may use it, and credit it.'); };
      im.src = rd.result; };
    rd.readAsDataURL(file);
  }
  function zoomLabel() { if (ui) ui.zl.textContent = Math.round(2 * VIEW / S.view.s * 100) + '%'; }
  function setView(v) {
    const s = clamp(v.s, 2 * VIEW / 32, 2 * VIEW * 1.2), cx = clamp(v.x + v.s / 2, -VIEW, VIEW), cy = clamp(v.y + v.s / 2, -VIEW, VIEW);
    S.view = { x: cx - s / 2, y: cy - s / 2, s };
    if (!ui) return; ui.art.setAttribute('viewBox', [S.view.x, S.view.y, s, s].map(v2 => (Math.round(v2 * 1000) / 1000)).join(' ')); guides(ui.gGuide); drawUi(); zoomLabel();
  }
  function zoomAt(f, ux, uy) { const v = S.view; if (ux == null) { ux = v.x + v.s / 2; uy = v.y + v.s / 2; } const s = clamp(v.s / f, 2 * VIEW / 32, 2 * VIEW * 1.2), k = s / v.s; setView({ x: ux - (ux - v.x) * k, y: uy - (uy - v.y) * k, s }); }
  function zoomFit() { setView({ x: -VIEW, y: -VIEW, s: 2 * VIEW }); }
  function zoomSel() { const P = selParts(), B = unionBox((P.length ? P : D.parts.filter(p => !p.hid)).flatMap(copiesOf), inkBox); if (!B) return zoomFit(); const s = Math.max(B.w, B.h, 4) * 1.25; setView({ x: B.x + B.w / 2 - s / 2, y: B.y + B.h / 2 - s / 2, s }); }
  function wheel(e) {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); const [x, y] = at(e); zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0025)), x, y); return; }
    if (S.view.s < 2 * VIEW - 1e-6) { e.preventDefault(); const u = 1 / px(), k = e.deltaMode ? 16 : 1; setView({ x: S.view.x + (e.shiftKey ? e.deltaY : e.deltaX) * u * k, y: S.view.y + (e.shiftKey ? 0 : e.deltaY) * u * k, s: S.view.s }); }
  }
  function guides(g) {   // the box, the 88-100 ring, the grid, the center cross, keylines (decision 7a); drawn on the artboard only, never saved
    g.replaceChildren(); const ns = { 'vector-effect': 'non-scaling-stroke' }, fine = S.view.s <= 2 * VIEW / 4 + 1e-6;
    g.append(svgEl('rect', { x: -BOX, y: -BOX, width: 2 * BOX, height: 2 * BOX, fill: 'var(--panel)' }));
    if (fine) { const v = S.view, a = Math.max(-BOX, Math.floor(v.x / 0.5) * 0.5), b = Math.min(BOX, v.x + v.s), c = Math.max(-BOX, Math.floor(v.y / 0.5) * 0.5), d2 = Math.min(BOX, v.y + v.s);
      for (let x = a; x <= b; x += 0.5) if (Math.abs(x / GRID - Math.round(x / GRID)) > 1e-6) g.append(svgEl('line', Object.assign({ x1: x, y1: Math.max(-BOX, v.y), x2: x, y2: Math.min(BOX, v.y + v.s), stroke: 'var(--line)', 'stroke-width': 0.5, 'stroke-opacity': 0.45 }, ns)));
      for (let y = c; y <= d2; y += 0.5) if (Math.abs(y / GRID - Math.round(y / GRID)) > 1e-6) g.append(svgEl('line', Object.assign({ x1: Math.max(-BOX, v.x), y1: y, x2: Math.min(BOX, v.x + v.s), y2: y, stroke: 'var(--line)', 'stroke-width': 0.5, 'stroke-opacity': 0.45 }, ns))); }
    for (let i = 1; i < 40; i++) { const v = -BOX + i * GRID, major = i % 4 === 0, w = major ? 1 : 0.6, o = major ? 0.95 : 0.7;
      g.append(svgEl('line', Object.assign({ x1: v, y1: -BOX, x2: v, y2: BOX, stroke: 'var(--line)', 'stroke-width': w, 'stroke-opacity': o }, ns)), svgEl('line', Object.assign({ x1: -BOX, y1: v, x2: BOX, y2: v, stroke: 'var(--line)', 'stroke-width': w, 'stroke-opacity': o }, ns))); }
    g.append(svgEl('path', { d: 'M-50 -50H50V50H-50Z M-44 -44V44H44V-44Z', fill: 'var(--accent)', 'fill-opacity': 0.05, 'fill-rule': 'evenodd' }));   // the band where 82% of the library's icons end (88 to 100 across)
    const key = Object.assign({ fill: 'none', stroke: 'var(--accent)', 'stroke-opacity': 0.32, 'stroke-width': 1 }, ns);
    g.append(svgEl('circle', Object.assign({ r: 44, 'stroke-dasharray': '4 4' }, key)), svgEl('rect', Object.assign({ x: -40, y: -40, width: 80, height: 80, 'stroke-dasharray': '4 4' }, key)),
      svgEl('rect', Object.assign({ x: -32, y: -44, width: 64, height: 88 }, key, { 'stroke-opacity': 0.18 })), svgEl('rect', Object.assign({ x: -44, y: -32, width: 88, height: 64 }, key, { 'stroke-opacity': 0.18 })));
    g.append(svgEl('rect', Object.assign({ x: -BOX, y: -BOX, width: 2 * BOX, height: 2 * BOX, fill: 'none', stroke: 'var(--line-strong)', 'stroke-width': 1.3 }, ns)));
    g.append(svgEl('path', Object.assign({ d: 'M-2.5 0H2.5M0 -2.5V2.5', stroke: 'var(--muted)', 'stroke-width': 1 }, ns)));
    const t = svgEl('text', { x: 0, y: -BOX - 4, 'font-size': 3, 'text-anchor': 'middle', fill: 'var(--muted)' }); t.textContent = 'Parts outside the box are parked: they are not saved'; g.append(t);
  }
  function setTool(k) { finishShape(); S.tool = k; if (k !== 'select') clearPts(); for (const b of ui.tools.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === k)); hintFor(); drawParts(); drawUi(); }
  function hintFor() {
    const H = { select: 'Click a part to select it (Shift adds), drag to move, drag a corner to resize, the round handle above to turn. Double-click a part to edit its points; double-click its outline to add a point; drag a point\'s handles to bend (Alt: each handle its own way).',
      rect: 'Drag to draw a rectangle (Shift: a square). Corners start Round (3).', ellipse: 'Drag to draw an ellipse (Shift: a circle).', line: 'Drag to draw a line (Shift: steps of 45°).',
      shape: 'The pen: click for a corner, press and drag for a smooth point with handles (Shift: steps of 15°). Click the first point to close the shape; Enter, Esc or a double-click leaves it open; Backspace takes back the last point.',
      pencil: 'Draw freely. When you let go the stroke becomes a smooth point shape; it closes when it ends near its start.' };
    ui.hint.textContent = H[S.tool] + (S.snap ? ' Points snap to the grid' + (S.smart ? ' and to other parts' : '') + ' (Alt frees).' : '');
  }
  async function search(qs) {
    if (!ui || !ui.found.isConnected && S.startTab === 'mine') return;
    // (polish7) a word too long for the 60 px cell ("Mitochondrion") broke mid-word with no mark in a browser that has no hyphenation dictionary for
    // hyphens:auto (Chromium on Linux): soft hyphens in Latin-script words of 10 letters or more let it break with a hyphen, never leaving fewer than 3
    // letters on either side (other scripts are left alone; the cell's title and name stay plain)
    const softBreaks = s => String(s).replace(/\p{Script=Latin}{10,}/gu, w => w.slice(0, 3) + [...w.slice(3, -3)].map(c => '\u00ad' + c).join('') + '\u00ad' + w.slice(-3));
    const ic = ed.icons.ICONS, keys = String(qs || '').trim() ? findKeys(ed, qs, 24) : ['mito', 'cell', 'neuron', 'bacterium', 'virus', 'mouse', 'flask', 'beaker', 'pipette', 'leaf', 'heart', 'drop'].filter(k => ic[k]);
    S.found = keys.filter(k => ic[k]);
    put(ui.found, ...(S.found.length ? S.found.map(k => {
      const b = $('button', { type: 'button', class: 'ics-ic', role: 'listitem', title: ic[k].n || k, 'aria-label': ic[k].n || k, 'aria-pressed': String(S.pick === k), onclick: () => { S.pick = k; S.step = null; search(qs); buildSteps(); } });
      b.appendChild(thumb(k, 40)); b.appendChild($('span', { text: softBreaks(ic[k].n || k) })); return b; }) : [$('span', { class: 'ics-muted', text: 'No icon has that word. Draw it from a blank box.' })]));
    const k = S.pick && ic[S.pick] ? S.pick : '';
    put(ui.pickRow, ...(k ? [$('span', { text: 'SiliCoDraw already has ' + (ic[k].n || k) + ':' }),
      $('button', { type: 'button', text: 'Start from it, as parts', onclick: () => fromIcon(k, true) }),
      $('button', { type: 'button', text: 'Draw over it (faded, locked)', onclick: () => fromIcon(k, false) })] : [$('span', { class: 'ics-muted', text: 'Pick an icon to start from it, or close this and use the tools on a blank box.' })]));
  }
  function thumb(k, px, c1, c2) {   // a library icon drawn small (its markup through svgScrub)
    const ic = ed.icons.ICONS[k], s = svgEl('svg', { viewBox: '-50 -50 100 100', width: px, height: px, 'aria-hidden': 'true' });
    try { const g = svgEl('g'); g.innerHTML = ed.icons.svgScrub(String(c1 ? ed.icons.iconBody(ic, c1, c2) : ed.icons.iconBody(ic, ic.c[0], ic.c[1]))); s.appendChild(g); } catch (e) { /* draws nothing */ }
    return s;
  }
  // a freshly started icon (item 52): fitted to the box when it reaches outside it (fitStart), as one step Ctrl+Z undoes (as Fit to box is), and
  // shown on the whole drawing area, so nothing of it is outside the box or out of sight. r: the icon taken apart; mk(r) makes its draft. The fit is made
  // on r, before the draft reads it, so a line wider than a draft keeps (40) is scaled first, not cut (the library's sepsis has one of 42)
  function fitIn(r, mk) {
    const d0 = mk(r), undo0 = JSON.stringify({ parts: d0.parts, c1: d0.c1, c2: d0.c2, under: d0.under, underOn: d0.underOn });
    S.view = { x: -VIEW, y: -VIEW, s: 2 * VIEW };
    const s = fitStart(r, r.under ? markupBox(r.under) : null);
    return s ? { d: mk(r), undo0, said: 'It reached outside the box, so it was fitted to it (' + (s < 1 ? 'made smaller' : 'resized') + ' to 95 units across and centered, its lines with it); Ctrl+Z undoes the fit. ' } : { d: d0, undo0: null, said: '' };
  }
  function markupBox(markup) {   // the drawn box of SVG markup, outline widths included, measured in this page (a faded original underneath); null when it draws nothing
    const sv = svgEl('svg', { width: 10, height: 10, viewBox: '-50 -50 100 100', 'aria-hidden': 'true', style: 'position:fixed;left:-9999px;top:0;visibility:hidden' }), g = svgEl('g');
    g.innerHTML = ed.icons.svgScrub(String(markup)); sv.appendChild(g); document.body.appendChild(sv);
    let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
    try {
      const G = g.getCTM().inverse();
      for (const el of g.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon,text,image,use')) {
        if (el.closest('defs,clipPath,mask,pattern,symbol,marker')) continue;
        let q; try { q = el.getBBox(); } catch (err) { continue; } if (!q || !q.width && !q.height) continue;
        const M = G.multiply(el.getCTM()), cs = getComputedStyle(el), h = cs.stroke && cs.stroke !== 'none' ? (parseFloat(cs.strokeWidth) || 0) * Math.sqrt(Math.abs(M.a * M.d - M.b * M.c)) / 2 : 0;
        for (const [x, y] of [[q.x, q.y], [q.x + q.width, q.y], [q.x, q.y + q.height], [q.x + q.width, q.y + q.height]]) { const X = M.a * x + M.c * y + M.e, Y = M.b * x + M.d * y + M.f; a = Math.min(a, X - h); b = Math.min(b, Y - h); c = Math.max(c, X + h); e = Math.max(e, Y + h); }
      }
    } catch (err) { /* not measured: nothing moves */ } finally { sv.remove(); }
    return isFinite(a) ? { x: a, y: b, w: c - a, h: e - b } : null;
  }
  function fromIcon(k, apart) {
    const ic = ed.icons.ICONS[k]; let r;
    if (apart) { try { r = takeApart(ed, k); } catch (e) { msg('Could not take it apart: ' + e.message); return; } }
    else { const c1 = hex6(ic.c[0]) || PAIRS[0][0], c2 = hex6(ic.c[1]) || PAIRS[0][1]; r = { parts: [], notes: [], under: ed.icons.svgScrub(String(ed.icons.iconBody(ic, c1, c2))), c1, c2 }; }
    // a draft just started from an icon and not changed since is replaced, not kept beside the new one (so trying icons in a row leaves one file, not one each)
    const reuse = !!(D && S.fresh === D.id && !D.savedKey), was = reuse ? D.name : '';
    const id = reuse ? D.id : newId(), f = fitIn(r, t => cleanDraft({ name: (ic.n || k) + ' (my version)', words: String(ic.t || '').split(/\s+/).slice(0, 8).join(' '), c1: t.c1, c2: t.c2, parts: t.parts, under: t.under, from: k, origin: k }, id)), d = f.d;
    const free = new Set(d.parts.flatMap(p => [p.fill, p.stroke]).filter(isFree));
    S.startOpen = false; S.step = null;
    startNew(d, (apart ? ('Started from ' + (ic.n || k) + ': ' + d.parts.length + ' parts' + (free.size ? ', ' + free.size + ' with a fixed color' : '') + '. ' + f.said + 'Double-click a part to edit its points. ' + r.notes.join(' ')) : ('Started over ' + (ic.n || k) + ': it is shown faded underneath and is never saved with your icon. ' + f.said.trim())) + (reuse ? ' It replaced "' + was + '", which you had not changed.' : ''), reuse, f.undo0)
      .then(() => { if (D === d) S.fresh = d.id; });
  }

  /* ----- drawing the artboard ----- */
  function draw() { if (!ui) return; drawParts(); drawUi(); side(); previews(); drawChecks(); ui.name.textContent = D.name || 'Untitled draft'; underRow(); ui.undoB.disabled = !S.undo.length; ui.redoB.disabled = !S.redo.length; buildSteps(); saveSum(); }
  function partNode(p, ns) {
    const fill = col(p.fill, D.c1, D.c2), stroke = ns ? 'none' : col(p.stroke, D.c1, D.c2); let n;
    if (p.k === 'rect') n = svgEl('rect', { x: f2(p.x), y: f2(p.y), width: f2(p.w), height: f2(p.h), rx: rxOf(p) ? f2(rxOf(p)) : null });
    else if (p.k === 'ellipse') n = svgEl('ellipse', { cx: f2(p.x + p.w / 2), cy: f2(p.y + p.h / 2), rx: f2(p.w / 2), ry: f2(p.h / 2) });
    else n = svgEl('path', { d: segD(segsOf(p)) });
    n.setAttribute('fill', fill);
    if (stroke !== 'none' && p.sw > 0) { n.setAttribute('stroke', stroke); n.setAttribute('stroke-width', f2(p.sw)); n.setAttribute('stroke-linecap', p.cap); n.setAttribute('stroke-linejoin', p.join); if (p.dash) n.setAttribute('stroke-dasharray', p.dash.map(f2).join(' ')); }
    if (p.rule) n.setAttribute('fill-rule', 'evenodd');
    if (p.op < 1) n.setAttribute('opacity', f2(p.op));
    return n;
  }
  function drawParts() {
    ui.gUnder.replaceChildren();
    if (D.trace && D.traceOn) ui.gUnder.appendChild(svgEl('image', { href: D.trace, x: -TRACE, y: -TRACE, width: 2 * TRACE, height: 2 * TRACE, preserveAspectRatio: 'xMidYMid meet', opacity: f2(D.traceOp) }));   // a data: picture of the user's own, checked by cleanDraft
    if (D.under && D.underOn) { const g = svgEl('g', { opacity: 0.3 }); g.innerHTML = ed.icons.svgScrub(D.under); ui.gUnder.appendChild(g); }
    const byId = new Map(D.parts.map(p => [p.id, p]));
    ui.gParts.replaceChildren(...drawList(D.parts).map(({ p, ns }) => {
      const n = partNode(p, ns), src = byId.get(p.copyOf || p.id) || p;
      if (p.copyOf || ns) n.dataset.of = src.id; else n.dataset.id = p.id;
      n.style.cursor = S.tool === 'select' ? 'move' : 'crosshair'; if (src.lock) n.setAttribute('pointer-events', 'none');
      if (parked(src)) n.setAttribute('opacity', f2(src.op * 0.55));
      if (S.tool === 'select' && !src.lock && (p.fill === 'none' || p.op < 0.4) && !ns) { const h = svgEl('path', { d: segD(segsOf(p)), fill: 'none', stroke: 'transparent', 'stroke-width': 10, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'stroke' }); h.dataset.of = src.id; h.style.cursor = 'move'; return [n, h]; }   // a thin line is easy to pick: 10 screen px around it
      return n; }).flat());
    if (S.draw && S.draw.part) { const q = JSON.parse(JSON.stringify(S.draw.part)); if (S.draw.cursor) q.pts.push(S.draw.cursor.concat([0])); for (const c of copiesOf(q)) { const n = partNode(c); n.setAttribute('pointer-events', 'none'); ui.gParts.appendChild(n); } }
    if (S.draw && S.draw.raw) ui.gParts.appendChild(svgEl('path', { d: 'M' + S.draw.raw.map(q => f2(q[0]) + ' ' + f2(q[1])).join('L'), fill: 'none', stroke: 'var(--accent)', 'stroke-width': 0.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'pointer-events': 'none' }));
  }
  const px = () => { const m = ui.art.getScreenCTM(); return m ? m.a : 4; };   // screen px per unit
  function anchorNode(x, y, kind, on, u, data) {   // a point on the drawing: a square for a corner, a circle for a smooth point
    const r = (on ? 6 : 4.8) * u, a = { fill: on ? 'var(--accent)' : 'var(--panel)', stroke: 'var(--accent)', 'stroke-width': 1.5 * u };
    const n = kind ? svgEl('circle', Object.assign({ cx: x, cy: y, r }, a)) : svgEl('rect', Object.assign({ x: x - r * 0.9, y: y - r * 0.9, width: r * 1.8, height: r * 1.8 }, a));
    if (data) { for (const k of Object.keys(data)) n.dataset[k] = data[k]; n.style.cursor = 'grab'; } else n.setAttribute('pointer-events', 'none');
    return n;
  }
  function handleNodes(g, P, closed, i, c, u, live) {   // the two handles of point i: lines and round tips (dashed when automatic)
    const q = P[i], auto = q[2] === 1, n = P.length;
    for (const side of ['in', 'out']) {
      if (!closed && ((side === 'in' && i === 0) || (side === 'out' && i === n - 1))) continue;
      const h = ctrl(P, closed, i, side); if (Math.hypot(h[0] - q[0], h[1] - q[1]) < 1e-6) continue;
      g.appendChild(svgEl('line', { x1: q[0], y1: q[1], x2: h[0], y2: h[1], stroke: 'var(--accent)', 'stroke-width': 1.2 * u, 'stroke-dasharray': auto ? (3 * u) + ' ' + (2 * u) : null, 'pointer-events': 'none' }));
      const t = svgEl('circle', { cx: h[0], cy: h[1], r: 4 * u, fill: 'var(--accent)', stroke: 'var(--panel)', 'stroke-width': 1.2 * u });
      if (live) { t.dataset.h = c + ':' + i + ':' + side; t.style.cursor = 'grab'; } else t.setAttribute('pointer-events', 'none');
      g.appendChild(t);
    }
  }
  function drawUi() {
    if (!ui) return; const g = ui.gUi; g.replaceChildren(); const u = 1 / px(), v = S.view;
    // symmetry axes: where live copies are made (shown while any part has them, or while Mirror while drawing is on)
    const sy = new Set(D.parts.filter(p => p.sym && !p.hid).map(p => p.sym)); if (S.symNew) sy.add(S.symNew);
    if (sy.size) { const st = { stroke: 'var(--accent)', 'stroke-width': 1, 'stroke-opacity': 0.55, 'stroke-dasharray': '6 4', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' };
      if ([...sy].some(s => s === 'x' || s === 'xy' || s[0] === 'r')) g.appendChild(svgEl('line', Object.assign({ x1: 0, y1: -BOX - 6, x2: 0, y2: BOX + 6 }, st)));
      if ([...sy].some(s => s === 'y' || s === 'xy')) g.appendChild(svgEl('line', Object.assign({ x1: -BOX - 6, y1: 0, x2: BOX + 6, y2: 0 }, st))); }
    for (const gd of S.guides) g.appendChild(svgEl('line', Object.assign(gd.x != null ? { x1: gd.x, y1: v.y, x2: gd.x, y2: v.y + v.s } : { x1: v.x, y1: gd.y, x2: v.x + v.s, y2: gd.y }, { stroke: '#e5487a', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' })));
    if (S.tool === 'shape' && S.draw && S.draw.part) { const P = S.draw.part.pts; P.forEach((q, i) => g.appendChild(anchorNode(q[0], q[1], q[2], i === 0, u, null))); if (P.length) handleNodes(g, P, false, P.length - 1, 0, u, false); return; }
    if (S.tool !== 'select') return;
    const P = selParts(); if (!P.length) return;
    const B = unionBox(P);
    g.appendChild(svgEl('rect', { x: B.x, y: B.y, width: B.w, height: B.h, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 1.2 * u, 'stroke-dasharray': (4 * u) + ' ' + (3 * u), 'pointer-events': 'none' }));
    const one = P.length === 1 && P[0].k === 'shape' ? P[0] : null;
    if (one) { const o = svgEl('path', { d: segD(segsOf(one)), fill: 'none', stroke: 'transparent', 'stroke-width': 12, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'stroke' }); o.dataset.outline = one.id; o.style.cursor = 'copy'; g.appendChild(o); }
    const hs = 9 * u;
    [['nw', B.x, B.y], ['n', B.x + B.w / 2, B.y], ['ne', B.x + B.w, B.y], ['e', B.x + B.w, B.y + B.h / 2], ['se', B.x + B.w, B.y + B.h], ['s', B.x + B.w / 2, B.y + B.h], ['sw', B.x, B.y + B.h], ['w', B.x, B.y + B.h / 2]].forEach(([h, x, y]) => {
      const r = svgEl('rect', { x: x - hs / 2, y: y - hs / 2, width: hs, height: hs, fill: 'var(--panel)', stroke: 'var(--accent)', 'stroke-width': 1.4 * u, rx: 1.5 * u }); r.dataset.handle = h; r.style.cursor = h + '-resize'; g.appendChild(r); });
    const ry = B.y - 22 * u; g.appendChild(svgEl('line', { x1: B.x + B.w / 2, y1: B.y, x2: B.x + B.w / 2, y2: ry, stroke: 'var(--accent)', 'stroke-width': 1.2 * u, 'pointer-events': 'none' }));
    const rot = svgEl('circle', { cx: B.x + B.w / 2, cy: ry, r: 5 * u, fill: 'var(--panel)', stroke: 'var(--accent)', 'stroke-width': 1.5 * u }); rot.dataset.handle = 'rot'; rot.style.cursor = 'grab'; rot.appendChild(svgEl('title')).textContent = 'Turn (Shift: steps of 15°)'; g.appendChild(rot);
    if (one) for (const o of contours(one)) {
      o.pts.forEach((q, i) => { if (S.pts.has(ptKey(o.c, i))) handleNodes(g, o.pts, o.closed, i, o.c, u, true); });
      o.pts.forEach((q, i) => g.appendChild(anchorNode(q[0], q[1], q[2], S.pts.has(ptKey(o.c, i)), u, { pt: i, pc: o.c })));
    }
  }
  function underRow() {
    ui.underRow.replaceChildren();
    if (D.trace) ui.underRow.append($('label', { class: 'ics-tick' }, [$('input', { type: 'checkbox', checked: D.traceOn, onchange: e => { D.traceOn = e.target.checked; touch(); drawParts(); } }), $('span', { text: 'Show the picture to trace (locked, never saved)' })]),
      $('label', { class: 'ics-slide' }, [$('span', { text: 'fainter' }), $('input', { type: 'range', min: 0.05, max: 0.9, step: 0.05, value: D.traceOp, 'aria-label': 'How strongly the picture to trace shows', oninput: e => { D.traceOp = +e.target.value; drawParts(); }, onchange: () => touch() }), $('span', { text: 'stronger' })]),
      $('button', { type: 'button', text: 'Remove picture', title: 'Ctrl+Z brings it back', onclick: removeTrace }));
    if (!D.under) return;
    const cb = $('input', { type: 'checkbox', checked: D.underOn, onchange: e => change(() => { D.underOn = e.target.checked; }) });
    ui.underRow.append($('label', { class: 'ics-tick' }, [cb, $('span', { text: 'Show the original faded underneath (locked, never saved)' })]),
      $('button', { type: 'button', text: 'Remove it', onclick: () => change(() => { D.under = null; }) }));
  }

  /* ----- pointer input ----- */
  function at(e) { const m = ui.art.getScreenCTM(); if (!m) return [0, 0]; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return [p.x, p.y]; }
  const step = () => S.view.s <= 2 * VIEW / 4 + 1e-6 ? 0.5 : GRID;   // the grid that is shown: 2.5, or 0.5 when zoomed in 4 times or more
  const snapS = v => Math.round(v / step()) * step();
  const r2 = v => Math.round(v * 100) / 100;
  const sn = (v, e) => (S.snap && !(e && e.altKey)) ? snapS(v) : r2(v);
  // smart guides: positions other parts and the box offer (edges, middles, points); cached at the start of a drag
  function targets(skip) {
    const xs = [-BOX, 0, BOX, -44, 44, -40, 40], ys = [-BOX, 0, BOX, -44, 44, -40, 40];
    for (const p of D.parts) { if (p.hid || skip.has(p.id)) continue; for (const q of copiesOf(p)) { const b = boxOf(q); xs.push(b.x, b.x + b.w / 2, b.x + b.w); ys.push(b.y, b.y + b.h / 2, b.y + b.h); if (q.k === 'shape') for (const o of contours(q)) for (const t of o.pts) { xs.push(t[0]); ys.push(t[1]); } } }
    return { xs, ys };
  }
  function near(L, v, thr) { let best = null, bd = thr; for (const t of L) { const d = Math.abs(t - v); if (d < bd) { bd = d; best = t; } } return best; }
  function snapPoint(x, y, e, T) {   // a point being placed or dragged: the grid, overridden by a smart guide within 6 screen px
    S.guides = [];
    if (!S.snap || (e && e.altKey)) return [r2(x), r2(y)];
    let X = snapS(x), Y = snapS(y);
    if (S.smart && T) { const thr = 5 / px(), a = near(T.xs, x, thr), b = near(T.ys, y, thr); if (a != null) { X = a; S.guides.push({ x: a }); } if (b != null) { Y = b; S.guides.push({ y: b }); } }
    return [X, Y];
  }
  function snapMove(dx, dy, B, e, T) {   // a selection moved by dx, dy: its edges and middle snap to guides, else the move is a whole grid step
    S.guides = [];
    if (!S.snap || e.altKey) return [r2(dx), r2(dy)];
    let gx = snapS(dx), gy = snapS(dy);
    if (S.smart && T) { const thr = 5 / px(); let bx = null, by = null, bdx = thr, bdy = thr;
      for (const v of [B.x, B.x + B.w / 2, B.x + B.w]) { const t = near(T.xs, v + dx, thr); if (t != null && Math.abs(t - v - dx) < bdx) { bdx = Math.abs(t - v - dx); bx = [t, t - v]; } }
      for (const v of [B.y, B.y + B.h / 2, B.y + B.h]) { const t = near(T.ys, v + dy, thr); if (t != null && Math.abs(t - v - dy) < bdy) { bdy = Math.abs(t - v - dy); by = [t, t - v]; } }
      if (bx) { gx = bx[1]; S.guides.push({ x: bx[0] }); } if (by) { gy = by[1]; S.guides.push({ y: by[0] }); } }
    return [gx, gy];
  }
  function winOn(move, up) { const m = e => move(e), u2 = e => { offWin(); up(e); }; window.addEventListener('pointermove', m); window.addEventListener('pointerup', u2); window.addEventListener('pointercancel', u2); S.winOff = [() => window.removeEventListener('pointermove', m), () => window.removeEventListener('pointerup', u2), () => window.removeEventListener('pointercancel', u2)]; }
  function offWin() { S.winOff.forEach(f => f()); S.winOff = []; }
  function groupOf(id) { const p = D.parts.find(q => q.id === id); return p && p.g ? D.parts.filter(q => q.g === p.g).map(q => q.id) : [id]; }
  const endDrag = (before, moved) => { S.guides = []; if (moved && core() !== before) { S.undo.push(before); if (S.undo.length > 200) S.undo.shift(); S.redo = []; touch(); } draw(); };
  function panStart(e) {
    const x0 = e.clientX, y0 = e.clientY, v0 = Object.assign({}, S.view), u = 1 / px(); ui.art.classList.add('pan');
    winOn(ev => setView({ x: v0.x - (ev.clientX - x0) * u, y: v0.y - (ev.clientY - y0) * u, s: v0.s }), () => ui.art.classList.remove('pan'));
  }
  function touchTrack(e) {   // two fingers: pinch to zoom and pan (the drawing in progress is cancelled)
    S.touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (S.touches.size !== 2) return false;
    if (S.draw || S.winOff.length) cancelDraw();
    const r = ui.art.getBoundingClientRect(), [a, b] = [...S.touches.values()], v0 = Object.assign({}, S.view);
    const d0 = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u0 = [v0.x + (m0[0] - r.left) / r.width * v0.s, v0.y + (m0[1] - r.top) / r.height * v0.s];
    const mv = ev => { if (!S.touches.has(ev.pointerId)) return; S.touches.set(ev.pointerId, [ev.clientX, ev.clientY]); if (S.touches.size !== 2) return; const [p, q] = [...S.touches.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], s = clamp(v0.s * d0 / d, 2 * VIEW / 32, 2 * VIEW * 1.2); setView({ x: u0[0] - (m[0] - r.left) / r.width * s, y: u0[1] - (m[1] - r.top) / r.height * s, s }); };
    const up = ev => { S.touches.delete(ev.pointerId); if (S.touches.size < 2) { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); S.touches.clear(); } };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    return true;
  }
  function down(e) {
    if (e.pointerType === 'touch') { if (touchTrack(e)) return; const id = e.pointerId, rm = ev => { if (ev.pointerId === id) { S.touches.delete(id); window.removeEventListener('pointerup', rm); window.removeEventListener('pointercancel', rm); } }; window.addEventListener('pointerup', rm); window.addEventListener('pointercancel', rm); }
    if (e.button === 1 || (e.button === 0 && S.space)) { e.preventDefault(); return panStart(e); }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault(); try { ui.art.focus({ preventScroll: true }); } catch (er) { /* none */ }
    const [x, y] = at(e), t = e.target, now = performance.now(), L = S.lastDown, isDbl = !!(L && now - L.t < 450 && Math.hypot(e.clientX - L.cx, e.clientY - L.cy) < 6);
    S.lastDown = isDbl ? null : { t: now, cx: e.clientX, cy: e.clientY, data: Object.assign({}, t.dataset || {}) };
    if (isDbl && S.tool === 'select') { dblAt(L.data, x, y); return; }
    if (isDbl && S.tool === 'shape' && S.draw && S.draw.part) { finishShape(); return; }
    if (S.tool === 'select') {
      if (t.dataset && t.dataset.h) { const [c, i, side] = t.dataset.h.split(':'); return handleStart(+c, +i, side); }
      if (t.dataset && t.dataset.pt != null) return pointStart(e, +t.dataset.pc || 0, +t.dataset.pt, x, y);
      if (t.dataset && t.dataset.handle) return t.dataset.handle === 'rot' ? rotateStart(e, x, y) : resizeStart(e, t.dataset.handle, x, y);
      const id = t.dataset && (t.dataset.id || t.dataset.of || t.dataset.outline);
      if (id) {
        const ids = groupOf(id);
        if (e.shiftKey) { ids.forEach(i => S.sel.has(i) ? S.sel.delete(i) : S.sel.add(i)); clearPts(); draw(); return; }
        if (!S.sel.has(id)) { S.sel = new Set(ids); clearPts(); }
        const before = core(), P = selParts(), orig = P.map(p => JSON.stringify(p)), B = unionBox(P), T = targets(new Set(P.map(p => p.id))); let moved = false;
        winOn(ev => { const [a, b] = at(ev); if (!moved && Math.hypot(a - x, b - y) * px() < 3) return; const [dx, dy] = snapMove(a - x, b - y, B, ev, T); P.forEach((p, i) => { Object.assign(p, JSON.parse(orig[i])); movePart(p, dx, dy); }); moved = true; drawParts(); drawUi(); },
          () => endDrag(before, moved));
        draw(); return;
      }
      // rubber band: the points of the one selected shape inside it, else the parts it touches
      const one = selParts().length === 1 && selParts()[0].k === 'shape' ? selParts()[0] : null;
      if (!e.shiftKey && !one) S.sel = new Set();
      const r = svgEl('rect', { fill: 'var(--accent)', 'fill-opacity': 0.08, stroke: 'var(--accent)', 'stroke-width': 1 / px(), 'pointer-events': 'none' }); ui.gUi.appendChild(r);
      let box = null;
      winOn(ev => { const [a, b] = at(ev); box = { x: Math.min(a, x), y: Math.min(b, y), w: Math.abs(a - x), h: Math.abs(b - y) }; r.setAttribute('x', box.x); r.setAttribute('y', box.y); r.setAttribute('width', box.w); r.setAttribute('height', box.h); },
        () => {
          const inB = (X, Y) => box && X >= box.x && X <= box.x + box.w && Y >= box.y && Y <= box.y + box.h;
          if (box && box.w + box.h > 1 && one) { const got = []; for (const o of contours(one)) o.pts.forEach((q, i) => { if (inB(q[0], q[1])) got.push([o.c, i]); }); if (got.length) { if (!e.shiftKey) clearPts(); got.forEach(([c, i]) => choosePt(c, i, true)); draw(); return; } if (!e.shiftKey) S.sel = new Set(); }
          if (!box || box.w + box.h <= 1) { if (!e.shiftKey) { S.sel = new Set(); } clearPts(); draw(); return; }
          clearPts(); for (const p of D.parts) { if (p.hid || p.lock) continue; const q = boxOf(p); if (q.x < box.x + box.w && q.x + q.w > box.x && q.y < box.y + box.h && q.y + q.h > box.y) groupOf(p.id).forEach(i => S.sel.add(i)); } draw(); });
      draw(); return;
    }
    const T = S.snap && S.smart ? targets(new Set()) : null;
    if (S.tool === 'rect' || S.tool === 'ellipse' || S.tool === 'line') {
      const [x0, y0] = snapPoint(x, y, e, T);
      const base = S.tool === 'line' ? { k: 'shape', pts: [[x0, y0, 0], [x0, y0, 0]], closed: false, fill: 'none', stroke: 'o', sw: 2.5 } : { k: S.tool, x: x0, y: y0, w: 0, h: 0, rx: S.tool === 'rect' ? 3 : undefined, fill: 'c1', stroke: 'o', sw: 2.5 };
      S.draw = { part: cleanPart(Object.assign({ id: 'new', op: 1, cap: 'round', join: 'round', sym: S.symNew || undefined }, base), 0) };
      winOn(ev => { const [a, b] = at(ev); let [x1, y1] = snapPoint(a, b, ev, T); const p = S.draw.part;
        if (p.k === 'shape') { if (ev.shiftKey) { const ang = Math.round(Math.atan2(y1 - y0, x1 - x0) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(x1 - x0, y1 - y0); x1 = sn(x0 + L * Math.cos(ang)); y1 = sn(y0 + L * Math.sin(ang)); S.guides = []; } p.pts[1] = [x1, y1, 0]; }
        else { let w = x1 - x0, h = y1 - y0; if (ev.shiftKey) { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; S.guides = []; } p.x = Math.min(x0, x0 + w); p.y = Math.min(y0, y0 + h); p.w = Math.abs(w); p.h = Math.abs(h); }
        drawParts(); drawUi(); },
        () => { const p = S.draw.part; S.draw = null; S.guides = [];
          if (p.k === 'shape') { if (Math.hypot(p.pts[1][0] - p.pts[0][0], p.pts[1][1] - p.pts[0][1]) < 1.5) p.pts[1] = [p.pts[0][0] + 20, p.pts[0][1], 0]; }
          else if (p.w < 1.5 || p.h < 1.5) { p.x -= 15; p.y -= 10; p.w = 30; p.h = 20; }
          addPart(p); });
      drawParts(); return;
    }
    if (S.tool === 'shape') return penDown(e, x, y, T);
    if (S.tool === 'pencil') {
      S.draw = { raw: [[x, y]] };
      winOn(ev => { S.draw.raw.push(at(ev)); drawParts(); }, () => { const raw = S.draw.raw; S.draw = null; const r = pencilShape(raw, S.detail);
        if (!r) { drawParts(); return; }
        addPart(cleanPart({ id: 'new', k: 'shape', pts: r.pts, closed: r.closed, fill: r.closed ? 'c1' : 'none', stroke: 'o', sw: 2.5, op: 1, sym: S.symNew || undefined }, 0), 'Your stroke became a smooth shape of ' + r.pts.length + ' points' + (r.closed ? ' (closed)' : '') + '.'); });
    }
  }
  // the pen (design 3.3, with Bezier handles as I asked): click = corner, press and drag = a smooth point whose handles follow the drag
  function penDown(e, x, y, T) {
    const [px0, py0] = snapPoint(x, y, e, T);
    if (!S.draw || !S.draw.part) {
      S.draw = { part: cleanPart({ id: 'new', k: 'shape', pts: [[px0, py0, 0]], closed: false, fill: 'c1', stroke: 'o', sw: 2.5, op: 1, sym: S.symNew || undefined }, 0), cursor: null };
      S.draw.follow = ev => { if (!S.draw || !S.draw.part || S.winOff.length) return; const [a, b] = at(ev); S.draw.cursor = snapPoint(a, b, ev, T); drawParts(); drawUi(); };
      ui.art.addEventListener('pointermove', S.draw.follow);
    } else {
      const P = S.draw.part.pts, f = P[0], last = P[P.length - 1];
      if (P.length >= 2 && Math.hypot(x - f[0], y - f[1]) * px() < 9) { S.draw.closing = true; S.draw.part.closed = true; }
      else if (Math.hypot(px0 - last[0], py0 - last[1]) > 1e-6) P.push([px0, py0, 0]);
      else S.draw.same = true;   // the second click of a double-click: no point on top of the last one
    }
    S.draw.cursor = null;
    const P = S.draw.part.pts, i = S.draw.closing ? 0 : P.length - 1, sx = e.clientX, sy = e.clientY; let dragged = false;
    winOn(ev => {
      if (!dragged && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return; dragged = true;
      const q = P[i]; let [a, b] = at(ev), hx = a - q[0], hy = b - q[1];
      if (ev.shiftKey) { const L = Math.hypot(hx, hy), ang = Math.round(Math.atan2(hy, hx) / (Math.PI / 12)) * Math.PI / 12; hx = L * Math.cos(ang); hy = L * Math.sin(ang); }
      P[i] = [q[0], q[1], 2, -r2(hx), -r2(hy), r2(hx), r2(hy)];
      drawParts(); drawUi();
    }, () => { S.draw.same = false; if (S.draw.closing) { finishShape(); return; } drawParts(); drawUi(); });
    drawParts(); drawUi();
  }
  function finishShape() {
    if (!S.draw || !S.draw.part || S.tool !== 'shape') return;
    const p = S.draw.part; if (S.draw.follow) ui.art.removeEventListener('pointermove', S.draw.follow); S.draw = null; S.guides = [];
    if (p.pts.length < 2) { drawParts(); drawUi(); return; }
    if (!p.closed) p.fill = 'none';
    addPart(p, p.closed ? 'Closed shape of ' + p.pts.length + ' points.' : 'Open line of ' + p.pts.length + ' points.');
  }
  function cancelDraw() { if (S.draw && S.draw.follow) ui.art.removeEventListener('pointermove', S.draw.follow); S.draw = null; S.guides = []; offWin(); drawParts(); drawUi(); }
  function dbl(e) { /* double-clicks are found in down(): the drawing is redrawn between the two presses, so the browser's dblclick may not reach the part */ }
  function dblAt(data, x, y) {
    const t = { dataset: data || {} };
    if (t.dataset && t.dataset.pt != null) { const c = +t.dataset.pc || 0, i = +t.dataset.pt; change(() => { const p = selParts()[0], o = ctrOf(p, c), q = o.pts[i]; if (q[2]) o.pts[i] = [q[0], q[1], 0]; else { q[2] = 1; freeze(o.pts, o.closed, i); } }, true); choosePt(c, i); drawUi(); return; }
    if (t.dataset && t.dataset.outline) { const p = D.parts.find(q => q.id === t.dataset.outline); if (!p) return; const s = nearestSeg(p, x, y); if (!s) return; let ni = -1; change(() => { ni = splitAt(p, s.c, s.i, s.t); }, true); choosePt(s.c, ni); draw(); msg('A point was added on the outline. Drag it, or its handles.'); return; }
    const id = t.dataset && (t.dataset.id || t.dataset.of); if (!id) return;
    const p = D.parts.find(q => q.id === id); if (!p || p.k === 'shape') return;
    change(() => toShape(p), true); S.sel = new Set([p.id]); clearPts(); draw(); msg('Its points are now editable (the drawing is exactly the same). Click a point to see its handles; double-click the outline to add one.');
  }
  function pointStart(e, c, i, x, y) {
    const p = selParts()[0]; if (!p) return;
    if (e.shiftKey) { choosePt(c, i, true); draw(); return; }
    if (!S.pts.has(ptKey(c, i))) choosePt(c, i);
    else { S.pc = c; S.pt = i; }
    const before = core(), o0 = ctrOf(p, c), q0 = o0.pts[i].slice(), chosen = [...S.pts].map(ptOf), orig = chosen.map(([cc, ii]) => ctrOf(p, cc).pts[ii].slice());
    const T = S.snap && S.smart ? (() => { const t = targets(new Set([p.id])); for (const o of contours(p)) o.pts.forEach((q, j) => { if (!S.pts.has(ptKey(o.c, j))) { t.xs.push(q[0]); t.ys.push(q[1]); } }); return t; })() : null;
    let moved = false;
    winOn(ev => { const [a, b] = at(ev); if (!moved && Math.hypot(a - x, b - y) * px() < 3) return; const [nx, ny] = snapPoint(q0[0] + a - x, q0[1] + b - y, ev, T), dx = nx - q0[0], dy = ny - q0[1];
      chosen.forEach(([cc, ii], k) => { const q = orig[k].slice(); q[0] = r2(q[0] + dx); q[1] = r2(q[1] + dy); ctrOf(p, cc).pts[ii] = q; }); moved = true; drawParts(); drawUi(); },
      () => endDrag(before, moved));
    draw();
  }
  function handleStart(c, i, side) {
    const p = selParts()[0]; if (!p) return;
    const before = core(), o = ctrOf(p, c); if (o.pts[i][2] < 2) freeze(o.pts, o.closed, i);
    let moved = false;
    winOn(ev => {
      const q = o.pts[i]; let [a, b] = at(ev), hx = a - q[0], hy = b - q[1];
      if (ev.shiftKey) { const L = Math.hypot(hx, hy), ang = Math.round(Math.atan2(hy, hx) / (Math.PI / 12)) * Math.PI / 12; hx = L * Math.cos(ang); hy = L * Math.sin(ang); }
      hx = r2(hx); hy = r2(hy);
      if (ev.altKey && q[2] === 2) q[2] = 3;
      const I = side === 'in' ? 3 : 5, O = side === 'in' ? 5 : 3; q[I] = hx; q[I + 1] = hy;
      if (q[2] === 2) { const L = handleLen(q[O], q[O + 1]) || Math.hypot(hx, hy), l = Math.hypot(hx, hy) || 1; q[O] = r2(-hx / l * L); q[O + 1] = r2(-hy / l * L); }
      moved = true; drawParts(); drawUi();
    }, () => endDrag(before, moved));
  }
  // the first part folds the starting points away, but only when the page can keep the drawing where it is (scrolled down by at least their
  // height, so the browser holds the box in place): at the top of the page the fold would pull the box up under the pointer (usability round
  // 2026-11-27, finding 18); they then stay open until folded by hand ("Start from an icon…")
  function startFoldOk() { for (let n = ui && ui.start && ui.start.parentElement; n; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if (o === 'auto' || o === 'scroll') return n.scrollTop >= ui.start.offsetHeight + 8; } return true; }
  function addPart(p, say) { if (S.startOpen && !D.parts.length && startFoldOk()) openStart(false); change(() => { p.id = nextPid(); D.parts.push(p); }); S.sel = new Set([p.id]); clearPts(); draw(); if (say) msg(say); }
  function resizeStart(e, h, x, y) {
    const P = selParts(), B = unionBox(P), before = core(), orig = P.map(p => JSON.stringify(p)), T = S.snap && S.smart ? targets(new Set(P.map(p => p.id))) : null; let moved = false;
    winOn(ev => {
      const [a, b] = at(ev); let X0 = B.x, Y0 = B.y, X1 = B.x + B.w, Y1 = B.y + B.h; const gs = [];
      if (/w/.test(h)) { X0 = snapPoint(B.x + a - x, 0, ev, T)[0]; gs.push(...S.guides.filter(g => g.x != null)); } if (/e/.test(h)) { X1 = snapPoint(B.x + B.w + a - x, 0, ev, T)[0]; gs.push(...S.guides.filter(g => g.x != null)); }
      if (/n/.test(h)) { Y0 = snapPoint(0, B.y + b - y, ev, T)[1]; gs.push(...S.guides.filter(g => g.y != null)); } if (/s/.test(h)) { Y1 = snapPoint(0, B.y + B.h + b - y, ev, T)[1]; gs.push(...S.guides.filter(g => g.y != null)); }
      S.guides = gs;
      if (ev.shiftKey && h.length === 2 && B.w && B.h) { const s = Math.max(Math.abs(X1 - X0) / B.w, Math.abs(Y1 - Y0) / B.h); if (/w/.test(h)) X0 = X1 - B.w * s; else X1 = X0 + B.w * s; if (/n/.test(h)) Y0 = Y1 - B.h * s; else Y1 = Y0 + B.h * s; S.guides = []; }
      const sx = B.w ? (X1 - X0) / B.w : 1, sy = B.h ? (Y1 - Y0) / B.h : 1;
      P.forEach((p, i) => { Object.assign(p, JSON.parse(orig[i])); mapPart(p, v => X0 + (v - B.x) * sx, v => Y0 + (v - B.y) * sy); });
      moved = true; drawParts(); drawUi();
    }, () => endDrag(before, moved));
  }
  function rotateStart(e, x, y) {
    const P = selParts(), B = unionBox(P), cx = B.x + B.w / 2, cy = B.y + B.h / 2, before = core(), orig = P.map(p => JSON.stringify(p)), a0 = Math.atan2(y - cy, x - cx); let moved = false, deg = 0;
    winOn(ev => { const [a, b] = at(ev); deg = (Math.atan2(b - cy, a - cx) - a0) * 180 / Math.PI; deg = ev.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg); deg = ((deg + 540) % 360) - 180;
      P.forEach((p, i) => { const o = JSON.parse(orig[i]); Object.keys(p).forEach(k => delete p[k]); Object.assign(p, o); if (deg) affinePart(p, rotM(deg, cx, cy)); }); moved = true; ui.hint.textContent = 'Turned by ' + deg + '°' + (ev.shiftKey ? ' (steps of 15°)' : ' (Shift: steps of 15°)'); drawParts(); drawUi(); },
      () => { endDrag(before, moved && deg !== 0); hintFor(); if (moved && deg) msg('Turned by ' + deg + '°.' + (P.some(p => p.k === 'shape' && JSON.parse(orig[P.indexOf(p)]).k !== 'shape') ? ' Rectangles and ellipses turned at an angle became point shapes (their points are editable).' : '')); });
  }
  function turn(deg) { const P = selParts(); if (!P.length) return; const B = unionBox(P), cx = B.x + B.w / 2, cy = B.y + B.h / 2; change(() => P.forEach(p => affinePart(p, rotM(deg, cx, cy))), true); }

  /* ----- the side: colors, the selection's properties, arrange, symmetry, combine, the parts list, house style ----- */
  function swatchRow(cur, pick, withNone) {
    const L = SWATCHES.slice(); if (withNone) L.push(['none', 'None']);
    if (cur && !L.some(x => x[0] === cur)) L.push([cur, roleName(cur)]);
    return $('div', { class: 'ics-sw', role: 'group' }, L.map(([r, n]) => { const c = col(r, D.c1, D.c2); return $('button', { type: 'button', class: r === 'none' ? 'none' : '', title: n, 'aria-label': n, 'aria-pressed': String(cur === r), style: { background: c === 'none' ? 'transparent' : c }, onclick: () => pick(r) }); }));
  }
  function chips(L, cur, pick, unit) { return $('div', { class: 'ics-chips' }, L.map(([n, v]) => $('button', { type: 'button', 'aria-pressed': String(cur === v), onclick: () => pick(v) }, [n, typeof v === 'string' && v !== 'pill' ? null : $('small', { text: v === 'pill' ? 'half the short side' : String(v) + (unit || '') })]))); }
  const PT_KINDS = [[0, 'Corner', 'No handles: straight lines meet here'], [2, 'Smooth', 'Two handles in one line'], [3, 'Free handles', 'Each handle its own way: a sharp bend between curves'], [1, 'Automatic', 'Smooth, its handles follow its neighbors']];
  function setPtKind(p, keys, k) {
    change(() => keys.forEach(([c, i]) => { const o = ctrOf(p, c), q = o.pts[i];
      if (k === 0) o.pts[i] = [q[0], q[1], 0];
      else if (k === 1) o.pts[i] = [q[0], q[1], 1];
      else { if (q[2] === 0) { q[2] = 1; freeze(o.pts, o.closed, i); } else if (q[2] === 1) freeze(o.pts, o.closed, i); const r = o.pts[i]; r[2] = k; if (k === 2) { const a = handleLen(r[3], r[4]), b = handleLen(r[5], r[6]); if (a > 1e-9 && b > 1e-9) { r[3] = r2(-r[5] / b * a); r[4] = r2(-r[6] / b * a); } } } }), true);
  }
  const ctlName = x => x.tagName + '|' + (x.getAttribute('aria-label') || '') + '|' + (x.tagName === 'BUTTON' ? x.textContent : '');
  const textField = x => !!x && x.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|color)$/i.test(x.type || '');
  function side(...a) {   // (item 75) drawn again in place: every scroll and the focus stay
    const ae = document.activeElement, inSel = !!(ui && ae && ae.closest && ui.side.contains(ae) && ae.closest('[data-sel]')), was = inSel ? ctlName(ae) : '';
    const r = api && root ? api.ui.redraw(root, () => sideInPlace(...a)) : sideInPlace(...a);
    // (studio round 2026-12-09) a control of the selection's cards that is gone after the change (the selection went with Esc or Delete; Unjoin, Edit points),
    // or one whose stand-in is a number field: the keyboard goes back to the drawing area. The loader's nearest-control rule put it on a far control
    // (Apply house style, the Pencil slider, where the next Esc closed Home) or in the Line width field, where Delete and Ctrl+A were typed into the field
    if (inSel && ui && !ae.isConnected) {
      const now = document.activeElement, gone = ![...ui.side.querySelectorAll('[data-sel] button, [data-sel] input')].some(x => ctlName(x) === was);
      if (!now || now === document.body || gone || !(now.closest && now.closest('.ics-side [data-sel]')) || (textField(now) && !textField(ae))) ui.art.focus({ preventScroll: true });
    }
    return r;
  }
  function sideInPlace() {
    const s = ui.side, keep = s.scrollTop; s.replaceChildren();
    // colors of the whole icon
    // (studio round 2026-12-09) the drawing follows the color while it is being picked (the browser's picker sends input as it moves, change when it closes;
    // only change was heard, so nothing moved until the picker closed); the pick is still one undo step, from the colors before it
    const live = k => e => { const v = hex6(e.target.value); if (!v) return; if (S.colFrom == null) S.colFrom = { c1: D.c1, c2: D.c2 }; D[k] = v; drawParts(); };
    const done = k => e => { const v = hex6(e.target.value) || D[k], was = S.colFrom; S.colFrom = null; if (was) { D.c1 = was.c1; D.c2 = was.c2; } change(() => { D[k] = v; }); };
    const c1 = $('input', { type: 'color', value: D.c1, 'aria-label': 'Main color', oninput: live('c1'), onchange: done('c1') });
    const c2 = $('input', { type: 'color', value: D.c2, 'aria-label': 'Accent color', oninput: live('c2'), onchange: done('c2') });
    s.appendChild($('div', { class: 'ics-card' }, [$('h3', { text: 'Colors of the icon' }),
      $('div', { class: 'ics-colors' }, [$('label', null, [c1, 'Main']), $('label', null, [c2, 'Accent']), $('button', { type: 'button', text: 'Swap', title: 'Swap main and accent', onclick: () => change(() => { const t = D.c1; D.c1 = D.c2; D.c2 = t; }) })]),
      $('div', { class: 'ics-lab', text: 'Pairs the library uses most (measured)' }),
      $('div', { class: 'ics-row' }, PAIRS.map(([a, b]) => $('button', { type: 'button', class: 'ics-pair', title: a + ' and ' + b, 'aria-label': 'Main ' + a + ', accent ' + b, onclick: () => change(() => { D.c1 = a; D.c2 = b; }) }, [$('i', { style: { background: a } }), $('i', { style: { background: b } })]))),
      $('div', { class: 'ics-lab', text: 'Each part is painted with main, accent, the outline or a shade of them, so the whole icon recolors when these change.' })]));
    const P = selParts();
    if (!P.length) {
      s.appendChild($('div', { class: 'ics-card' }, [$('h3', { text: 'Nothing selected' }), $('div', { class: 'ics-muted', text: D.parts.length ? 'Click a part, or drag on empty space to select several. Ctrl+A selects all.' : 'Draw with the tools on the left, or start from an icon (the button at the top).' }),
        D.parts.length ? $('div', { class: 'ics-row', style: { marginTop: '8px' } }, [$('button', { type: 'button', text: 'Select all', onclick: () => { S.sel = new Set(D.parts.map(p => p.id)); draw(); } }), S.clip ? $('button', { type: 'button', text: 'Paste', onclick: paste }) : null]) : null]));
    } else {
      const one = P.length === 1 ? P[0] : null, same = f => P.every(p => p[f] === P[0][f]) ? P[0][f] : undefined, set = (f, v) => change(() => P.forEach(p => { p[f] = v; }), true);
      const kind = one ? ({ rect: 'Rectangle', ellipse: 'Ellipse', shape: one.closed ? 'Point shape' : 'Line', path: 'Curved part' })[one.k] : P.length + ' parts';
      const card = $('div', { class: 'ics-card', 'data-sel': '' }, [$('h3', { text: kind + (one ? ' · ' + roleName(one.fill === 'none' ? one.stroke : one.fill).split(' (')[0].toLowerCase() : '') }),
        $('div', { class: 'ics-lab', text: 'Fill' }), swatchRow(same('fill'), r => set('fill', r), true),
        $('div', { class: 'ics-lab', text: 'Outline color' }), swatchRow(same('stroke'), r => set('stroke', r), true),
        $('div', { class: 'ics-lab', text: 'Line width (units of the 100 box)' }),
        $('div', { class: 'ics-row' }, [chips(WIDTHS, same('sw'), v => set('sw', v)), $('input', { type: 'number', min: 0, max: 20, step: 0.1, value: same('sw') != null ? same('sw') : '', 'aria-label': 'Line width', style: { width: '64px' }, onchange: e => { const v = +e.target.value; if (isFinite(v) && v >= 0) set('sw', clamp(v, 0, 20)); } })])]);
      if (P.some(p => p.k === 'rect')) card.append($('div', { class: 'ics-lab', text: 'Corners' }), chips(CORNERS, same('rx'), v => change(() => P.forEach(p => { if (p.k === 'rect') p.rx = v; }), true)));
      card.append($('div', { class: 'ics-lab', text: 'See-through' }), chips(OPAC, same('op'), v => set('op', v)));
      if (P.some(p => p.stroke !== 'none')) card.append($('div', { class: 'ics-lab', text: 'Line ends' }), chips([['Round', 'round'], ['Square', 'butt']], same('cap'), v => change(() => P.forEach(p => { p.cap = v; p.join = v === 'round' ? 'round' : 'miter'; }), true)));
      s.appendChild(card);
      if (one && one.k === 'shape') {
        const keys = [...S.pts].map(ptOf).filter(([c, i]) => ctrOf(one, c) && ctrOf(one, c).pts[i]), o = ctrOf(one, S.pc) || one, i = keys.length && S.pt >= 0 && o.pts[S.pt] ? S.pt : -1, q = i >= 0 ? o.pts[i] : null;
        const nOut = contours(one).length, cur = keys.length ? (keys.every(([c, j]) => ctrOf(one, c).pts[j][2] === ctrOf(one, keys[0][0]).pts[keys[0][1]][2]) ? ctrOf(one, keys[0][0]).pts[keys[0][1]][2] : -1) : -1;
        s.appendChild($('div', { class: 'ics-card', 'data-sel': '' }, [$('h3', { text: 'Points (' + nPoints(one) + (nOut > 1 ? ', ' + nOut + ' outlines' : '') + ')' }),
          $('div', { class: 'ics-muted', text: keys.length > 1 ? keys.length + ' points are chosen: drag one to move them all, or use the arrow keys.' : q ? 'Point ' + (i + 1) + (nOut > 1 ? ' of outline ' + (S.pc + 1) : '') + ' is chosen: ' + PT_KINDS.find(k => k[0] === q[2])[1].toLowerCase() + '. Drag its handles to bend the line (Alt: each its own way).' : 'Click a point to choose it (Shift adds, or drag a box around several). Double-click the outline to add a point; double-click a point: corner or smooth.' }),
          keys.length ? $('div', { class: 'ics-lab', text: 'Kind of point' }) : null,
          keys.length ? $('div', { class: 'ics-chips' }, PT_KINDS.map(([k, n, t]) => $('button', { type: 'button', title: t, 'aria-pressed': String(cur === k), onclick: () => setPtKind(one, keys, k) }, [n]))) : null,
          q ? $('div', { class: 'ics-row', style: { marginTop: '6px' } }, [
            $('button', { type: 'button', text: 'Add a point after it', onclick: () => { let ni = -1; change(() => { if (!o.closed && i === o.pts.length - 1) return; ni = splitAt(one, S.pc, i, 0.5); }, true); if (ni >= 0) { choosePt(S.pc, ni); draw(); } } }),
            $('button', { type: 'button', text: keys.length > 1 ? 'Remove them' : 'Remove it', onclick: () => removePts(one) })]) : null,
          $('div', { class: 'ics-row', style: { marginTop: '6px' } }, [
            $('button', { type: 'button', text: one.closed ? 'Open the shape' : 'Close the shape', onclick: () => change(() => { one.closed = !one.closed; if (one.closed && one.fill === 'none') one.fill = 'c1'; }, true) }),
            $('button', { type: 'button', text: 'All smooth', title: 'Every point automatic smooth', onclick: () => change(() => contours(one).forEach(c => c.pts.forEach((t, j) => { c.pts[j] = [t[0], t[1], 1]; })), true) }),
            $('button', { type: 'button', text: 'All corners', onclick: () => change(() => contours(one).forEach(c => c.pts.forEach((t, j) => { c.pts[j] = [t[0], t[1], 0]; })), true) }),
            nPoints(one) > 12 ? $('button', { type: 'button', text: 'Simplify', title: 'Fewer points; the outline moves by up to about half a unit', onclick: () => { const n0 = nPoints(one); change(() => simplifyShape(one, 0.5), true); clearPts(); draw(); msg('Simplified: ' + n0 + ' points became ' + nPoints(one) + '. Ctrl+Z undoes it.'); } }) : null])]));
      }
      if (one && one.k !== 'shape') s.appendChild($('div', { class: 'ics-card', 'data-sel': '' }, [$('h3', { text: 'Points' }),
        $('div', { class: 'ics-muted', text: one.k === 'path' ? 'A curved part from an icon. Edit points turns it into a point shape with handles, drawn exactly the same.' : 'Its shape is set by its box. Edit points turns it into a point shape with handles, drawn exactly the same.' }),
        $('button', { type: 'button', style: { marginTop: '6px' }, text: 'Edit points (or double-click it)', onclick: () => { change(() => toShape(one), true); clearPts(); draw(); msg('Its points are now editable (the drawing is exactly the same).'); } })]));
      s.appendChild($('div', { class: 'ics-card', 'data-sel': '' }, [$('h3', { text: 'Arrange' }), $('div', { class: 'ics-row' }, [
        $('button', { type: 'button', text: 'To front', onclick: () => order(1) }), $('button', { type: 'button', text: 'To back', onclick: () => order(-1) }),
        $('button', { type: 'button', text: 'Forward', title: 'One step up (])', onclick: () => order1(1) }), $('button', { type: 'button', text: 'Backward', title: 'One step down ([)', onclick: () => order1(-1) }),
        $('button', { type: 'button', text: 'Duplicate', title: 'Ctrl+D', onclick: dup }), $('button', { type: 'button', text: 'Copy', title: 'Ctrl+C', onclick: copySel }), $('button', { type: 'button', text: 'Delete', title: 'Delete', onclick: del }),
        $('button', { type: 'button', text: 'Flip', title: 'Flip left to right', onclick: () => flip('h') }), $('button', { type: 'button', text: 'Flip up-down', onclick: () => flip('v') }),
        $('button', { type: 'button', text: 'Turn left', title: '90° to the left', onclick: () => turn(-90) }), $('button', { type: 'button', text: 'Turn right', title: '90° to the right', onclick: () => turn(90) }),
        $('input', { type: 'number', step: 1, min: -360, max: 360, value: '', placeholder: '°', 'aria-label': 'Turn by degrees (Enter)', title: 'Turn by degrees (Enter)', style: { width: '64px' }, onchange: e => { const v = +e.target.value; if (isFinite(v) && v) turn(clamp(v, -360, 360)); } }),
        $('button', { type: 'button', text: 'Mirror to make symmetric', title: 'A flipped copy about the box\'s middle line, as real parts', onclick: mirrorSym }),
        P.length > 1 ? $('button', { type: 'button', text: 'Group', onclick: () => change(() => { const g = 'g' + newId().slice(0, 6); P.forEach(p => { p.g = g; }); }, true) }) : null,
        P.some(p => p.g && !p.j) ? $('button', { type: 'button', text: 'Ungroup', onclick: () => change(() => P.forEach(p => { if (!p.j) delete p.g; }), true) }) : null]),
        $('div', { class: 'ics-lab', text: 'Align' }), $('div', { class: 'ics-row' }, [['Left', 'l'], ['Centers', 'cx'], ['Right', 'r'], ['Top', 't'], ['Middles', 'cy'], ['Bottom', 'b']].map(([n, k]) => $('button', { type: 'button', text: n, title: P.length > 1 ? 'Align the selected parts' : 'Align to the box', onclick: () => align(k) })).concat([$('button', { type: 'button', text: 'Center in the box', onclick: () => align('box') })]))]));
      // live symmetry
      const sy = same('sym') || '';
      s.appendChild($('div', { class: 'ics-card', 'data-sel': '' }, [$('h3', { text: 'Symmetry (live)' }),
        $('div', { class: 'ics-muted', text: 'Copies about the box\'s middle that follow every change of the part; saved as real parts.' }),
        $('div', { class: 'ics-chips', style: { marginTop: '6px' } }, SYM_NAMES.map(([k, n]) => $('button', { type: 'button', 'aria-pressed': String(sy === k), onclick: () => change(() => P.forEach(p => { if (k) p.sym = k; else delete p.sym; }), true) }, [n]))),
        P.some(p => p.sym) ? $('button', { type: 'button', style: { marginTop: '6px' }, text: 'Make the copies real parts', onclick: bakeSym }) : null]));
      // combine: the library's join, holes, split
      const closedOnes = P.filter(p => p.k !== 'shape' || p.closed), joined = P.some(p => p.j), multi = one && one.k === 'shape' && one.more && one.more.length;
      s.appendChild($('div', { class: 'ics-card', 'data-sel': '' }, [$('h3', { text: 'Combine' }),
        $('div', { class: 'ics-muted', text: 'Join draws the parts the library\'s way: one outline around them all, no lines inside. Make a hole cuts the smaller shapes out of the largest one.' }),
        $('div', { class: 'ics-row', style: { marginTop: '6px' } }, [
          $('button', { type: 'button', text: 'Join', disabled: P.length < 2, title: P.length < 2 ? 'Select two or more parts' : 'One outline around them, no seams inside', onclick: joinSel }),
          joined ? $('button', { type: 'button', text: 'Unjoin', onclick: () => change(() => P.forEach(p => { if (p.j) { delete p.j; delete p.g; } }), true) }) : null,
          $('button', { type: 'button', text: 'Make a hole', disabled: closedOnes.length < 2, title: closedOnes.length < 2 ? 'Select a shape and the shapes inside it' : 'The smaller shapes become holes in the largest', onclick: makeHole }),
          multi ? $('button', { type: 'button', text: 'Split outlines', title: 'Each outline becomes a part of its own', onclick: splitOutlines }) : null])]));
    }
    // the parts list
    if (D.parts.length) s.appendChild(partsList());
    // house style (design 3.3)
    const H = S.house, tick = (k, t) => $('label', { class: 'ics-tick' }, [$('input', { type: 'checkbox', checked: H[k], onchange: e => { H[k] = e.target.checked; } }), $('span', { text: t })]);
    s.appendChild($('div', { class: 'ics-card' }, [$('h3', { text: 'House style' }),
      $('div', { class: 'ics-muted', text: 'What most of the library does (measured on its 1,598 icons). Presets above are one click; this does them all at once, in one undo step.' }),
      $('div', { style: { display: 'grid', gap: '2px', margin: '6px 0' } }, [tick('widths', 'Outline 2.5 on the largest shape, other lines to 2.0, 1.5 or 1.2'), tick('ends', 'Round ends and bends'), tick('corners', 'Square corners rounded (3)'), tick('colors', 'Fixed colors to the nearest palette color'), tick('opacity', 'See-through to 0.6, 0.7, 0.8 or solid'), tick('fit', 'Fit to the box (95 across, centered)')]),
      $('div', { class: 'ics-row' }, [$('button', { type: 'button', text: P.length ? 'Apply house style to the selection' : 'Apply house style', onclick: applyHouse }),
        $('button', { type: 'button', text: 'Fit to box', onclick: () => change(() => fitToBox(P.length ? P : D.parts), true) })]),
      $('label', { class: 'ics-tick', style: { marginTop: '8px' } }, [$('input', { type: 'checkbox', checked: S.snap, onchange: e => { S.snap = e.target.checked; lsSet('snap', S.snap ? null : 'off'); hintFor(); } }), $('span', { text: 'Snap points to the grid (2.5; 0.5 when zoomed in; Alt frees)' })]),
      $('label', { class: 'ics-tick' }, [$('input', { type: 'checkbox', checked: S.smart, onchange: e => { S.smart = e.target.checked; lsSet('smart', S.smart ? null : 'off'); hintFor(); } }), $('span', { text: 'Smart guides: snap to the edges, middles and points of other parts and of the box' })]),
      $('div', { class: 'ics-lab', text: 'Pencil' }), $('label', { class: 'ics-slide' }, [$('span', { text: 'smoother' }), $('input', { type: 'range', min: 0, max: 1, step: 0.05, value: S.detail, 'aria-label': 'Pencil: smoother or more detail', oninput: e => { S.detail = +e.target.value; } }), $('span', { text: 'more detail' })])]));
    if (!ui.hint.textContent) hintFor();
    s.scrollTop = keep;
  }
  function partsList() {
    const kindOfPart = p => (p.k === 'rect' ? 'Rectangle' : p.k === 'ellipse' ? 'Ellipse' : p.k === 'path' ? 'Curved part' : p.closed ? (p.more ? 'Shape with ' + (p.more.length + 1) + ' outlines' : 'Point shape') : 'Line');
    const rows = D.parts.slice().reverse().map(p => {
      const b = inkBox(p), m = Math.max(b.w, b.h, 1) * 1.15, sv = svgEl('svg', { viewBox: [b.x + b.w / 2 - m / 2, b.y + b.h / 2 - m / 2, m, m].map(f2).join(' '), 'aria-hidden': 'true' }); sv.appendChild(partNode(p));
      const extra = [p.j ? 'joined' : p.g ? 'grouped' : '', p.sym ? 'symmetric' : '', parked(p) ? 'parked' : ''].filter(Boolean).join(', ');
      const pn = kindOfPart(p) + ', ' + roleName(p.fill === 'none' ? p.stroke : p.fill).split(' (')[0].toLowerCase() + (extra ? ' · ' + extra : '');
      return $('li', { 'aria-selected': String(S.sel.has(p.id)), class: p.hid ? 'off' : '' }, [sv,
        $('button', { type: 'button', class: 'ics-pn', title: pn + ': select it (Shift adds)', text: pn, onclick: e => { if (S.tool !== 'select') setTool('select'); if (e.shiftKey) { S.sel.has(p.id) ? S.sel.delete(p.id) : S.sel.add(p.id); } else S.sel = new Set([p.id]); clearPts(); draw(); } }),
        $('button', { type: 'button', class: 'ics-pt', 'aria-pressed': String(!!p.hid), title: p.hid ? 'Hidden (not drawn, not saved): show it' : 'Hide it (a hidden part is not saved)', 'aria-label': (p.hid ? 'Show ' : 'Hide ') + kindOfPart(p), text: p.hid ? 'Show' : 'Hide', onclick: () => { change(() => { if (p.hid) delete p.hid; else p.hid = 1; }, true); } }),
        $('button', { type: 'button', class: 'ics-pt', 'aria-pressed': String(!!p.lock), title: p.lock ? 'Locked (cannot be picked on the drawing): unlock' : 'Lock it so clicks on the drawing pass through', 'aria-label': (p.lock ? 'Unlock ' : 'Lock ') + kindOfPart(p), text: p.lock ? 'Unlock' : 'Lock', onclick: () => { change(() => { if (p.lock) delete p.lock; else { p.lock = 1; S.sel.delete(p.id); } }, true); } })]);
    });
    const hid = D.parts.filter(p => p.hid).length;
    return $('div', { class: 'ics-card' }, [$('h3', { text: 'Parts (' + D.parts.length + ', the top one first)' + (hid ? ' · ' + hid + ' hidden' : '') }), $('ul', { class: 'ics-parts', 'aria-label': 'Parts, the top one first' }, rows)]);
  }
  function applyHouse() { let said = []; const P = selParts(); change(() => { said = houseStyle(D, P.length ? P : D.parts, S.house); }, true); msg(said.length ? 'House style: ' + said.join('; ') + '. Ctrl+Z undoes it.' : 'House style: nothing to change.'); }
  function order(dir) { change(() => { const P = selParts(), rest = D.parts.filter(p => !S.sel.has(p.id)); D.parts = dir > 0 ? rest.concat(P) : P.concat(rest); }, true); }
  function order1(dir) {   // one step up or down past the next part that is not selected
    change(() => { const L = D.parts.slice(), idx = L.map((p, i) => S.sel.has(p.id) ? i : -1).filter(i => i >= 0); if (dir > 0) idx.reverse();
      for (const i of idx) { const j = i + dir; if (j < 0 || j >= L.length || S.sel.has(L[j].id)) continue; const t = L[i]; L[i] = L[j]; L[j] = t; } D.parts = L; }, true);
  }
  function align(k) {
    const P = selParts(); if (!P.length) return; const B = k === 'box' || P.length === 1 ? { x: -BOX, y: -BOX, w: 2 * BOX, h: 2 * BOX } : unionBox(P);
    change(() => { if (k === 'box') { const U = unionBox(P), dx = -(U.x + U.w / 2), dy = -(U.y + U.h / 2); P.forEach(p => movePart(p, dx, dy)); return; }
      const units = [...new Set(P.map(p => p.g || p.id))].map(g => P.filter(p => (p.g || p.id) === g));
      for (const U of units) { const b = unionBox(U); let dx = 0, dy = 0;
        if (k === 'l') dx = B.x - b.x; else if (k === 'r') dx = B.x + B.w - b.x - b.w; else if (k === 'cx') dx = B.x + B.w / 2 - b.x - b.w / 2;
        else if (k === 't') dy = B.y - b.y; else if (k === 'b') dy = B.y + B.h - b.y - b.h; else if (k === 'cy') dy = B.y + B.h / 2 - b.y - b.h / 2;
        U.forEach(p => movePart(p, dx, dy)); } }, true);
  }
  function removePts(p) {
    const keys = [...S.pts].map(ptOf).sort((a, b) => b[0] - a[0] || b[1] - a[1]); if (!keys.length) return;
    let note = '';
    change(() => { for (const [c, i] of keys) { const o = ctrOf(p, c); if (!o) continue; if (o.pts.length > 2) o.pts.splice(i, 1); else if (c > 0) { p.more.splice(c - 1, 1); if (!p.more.length) delete p.more; } else note = 'A shape keeps at least two points; delete the part to remove it.'; } }, true);
    clearPts(); draw(); if (note) msg(note);
  }
  function dup() { const P = selParts(); if (!P.length) return; const ids = []; change(() => { const gm = Object.create(null); P.forEach(p => { const q = JSON.parse(JSON.stringify(p)); q.id = nextPid(); if (q.g) q.g = gm[q.g] || (gm[q.g] = 'g' + newId().slice(0, 6)); if (q.j) q.j = q.g; movePart(q, GRID * 2, GRID * 2); D.parts.push(q); ids.push(q.id); }); }); S.sel = new Set(ids); draw(); }
  function copySel() { const P = selParts(); if (!P.length) return false; S.clip = JSON.stringify(P); lsSet('clip', S.clip.length < 500000 ? S.clip : null); msg(P.length + ' part' + (P.length > 1 ? 's' : '') + ' copied: Ctrl+V pastes them, here or in another draft.'); return true; }
  function paste() {
    let L = null; try { L = JSON.parse(S.clip || lsGet('clip') || 'null'); } catch (e) { L = null; } if (!Array.isArray(L) || !L.length) { msg('Nothing to paste: copy parts first (Ctrl+C).'); return; }
    const ids = []; change(() => { const gm = Object.create(null); L.slice(0, 400).forEach((q0, i) => { const q = cleanPart(q0, i); if (!q) return; q.id = nextPid(); if (q.g) q.g = gm[q.g] || (gm[q.g] = 'g' + newId().slice(0, 6)); if (q.j) q.j = q.g; delete q.lock; delete q.hid; movePart(q, GRID * 2, GRID * 2); D.parts.push(q); ids.push(q.id); }); });
    if (S.tool !== 'select') setTool('select'); S.sel = new Set(ids); clearPts(); draw(); msg(ids.length + ' part' + (ids.length > 1 ? 's' : '') + ' pasted.');
  }
  function del() { if (!S.sel.size) return; change(() => { D.parts = D.parts.filter(p => !S.sel.has(p.id)); }); S.sel = new Set(); clearPts(); draw(); }
  function flip(ax) { const P = selParts(); if (!P.length) return; const B = unionBox(P), cx = B.x + B.w / 2, cy = B.y + B.h / 2; change(() => P.forEach(p => ax === 'h' ? mapPart(p, x => 2 * cx - x, y => y) : mapPart(p, x => x, y => 2 * cy - y)), true); }
  function mirrorSym() { const P = selParts(); if (!P.length) return; const ids = []; change(() => P.forEach(p => { const q = JSON.parse(JSON.stringify(p)); q.id = nextPid(); delete q.g; delete q.j; mapPart(q, x => -x, y => y); D.parts.push(q); ids.push(q.id); })); ids.forEach(i => S.sel.add(i)); draw(); msg('A copy flipped about the box\'s middle line was added (' + ids.length + ' part' + (ids.length > 1 ? 's' : '') + ').'); }
  function bakeSym() { const P = selParts().filter(p => p.sym); if (!P.length) return; let n = 0; change(() => P.forEach(p => { const C = copiesOf(p).slice(1); delete p.sym; const at = D.parts.indexOf(p); C.forEach((q, k) => { delete q.copyOf; q.id = nextPid(); D.parts.splice(at + 1 + k, 0, q); n++; }); }), true); draw(); msg(n + ' cop' + (n > 1 ? 'ies are' : 'y is') + ' now real parts: each can be changed on its own.'); }
  function joinSel() {
    const P = selParts(); if (P.length < 2) return; const g = 'j' + newId().slice(0, 6);
    change(() => P.forEach(p => { p.j = g; p.g = g; }), true);
    msg('Joined ' + P.length + ' parts: one outline around them, no lines inside (the library\'s way). They move as one; Unjoin takes them apart.');
  }
  function makeHole() {
    const P = selParts().filter(p => p.k !== 'shape' || p.closed); if (P.length < 2) return;
    let outer = P[0], ba = -1; for (const p of P) { const b = boxOf(p), a = b.w * b.h; if (a > ba) { ba = a; outer = p; } }
    const ob = boxOf(outer), outside = P.filter(p => p !== outer && (() => { const b = boxOf(p); return b.x < ob.x - 0.01 || b.y < ob.y - 0.01 || b.x + b.w > ob.x + ob.w + 0.01 || b.y + b.h > ob.y + ob.h + 0.01; })());
    change(() => { toShape(outer); outer.more = outer.more || []; for (const p of P) { if (p === outer) continue; const q = toShape(JSON.parse(JSON.stringify(p))); contours(q).forEach(c => outer.more.push({ pts: c.pts, closed: true })); } outer.rule = 'evenodd'; outer.closed = true; delete outer.j; D.parts = D.parts.filter(p => p === outer || !P.includes(p)); }, true);
    S.sel = new Set([outer.id]); clearPts(); draw();
    msg('Made ' + (P.length - 1) + ' hole' + (P.length > 2 ? 's' : '') + ' in the largest shape (its paint is kept).' + (outside.length ? ' ' + outside.length + ' shape' + (outside.length > 1 ? 's were' : ' was') + ' not fully inside it: where shapes overlap, the overlap is cut out.' : '') + ' Split outlines takes them apart again.');
  }
  function splitOutlines() {
    const p = selParts()[0]; if (!p || p.k !== 'shape' || !p.more) return; const ids = [];
    change(() => { const C = contours(p).map(c => ({ pts: c.pts, closed: c.closed })), at = D.parts.indexOf(p); p.pts = C[0].pts; p.closed = C[0].closed; delete p.more; delete p.rule; ids.push(p.id);
      C.slice(1).forEach((c, k) => { const q = JSON.parse(JSON.stringify(p)); q.id = nextPid(); q.pts = c.pts; q.closed = c.closed; D.parts.splice(at + 1 + k, 0, q); ids.push(q.id); }); }, true);
    S.sel = new Set(ids); draw(); msg('Split into ' + ids.length + ' parts.');
  }

  /* ----- previews: 16 to 64 px, light and dark page, two other pairs, three neighbors; a pixel view of 16 and 24 px ----- */
  function iconSvgPair(a, b, size) { const s = svgEl('svg', { viewBox: '-50 -50 100 100', width: size, height: size, role: 'img', 'aria-label': 'The icon at ' + size + ' px' }); const cc = D.c1, dd = D.c2; D.c1 = a; D.c2 = b; try { drawList(D.parts, { save: true }).forEach(x => s.appendChild(partNode(x.p, x.ns))); } finally { D.c1 = cc; D.c2 = dd; } return s; }

  function previews() {
    const box = ui.prev; box.replaceChildren($('h3', { text: 'Previews: at its real sizes, on a light and a dark page, in two other color pairs, and beside icons of the library' }));
    const sizes = [16, 24, 32, 48, 64];
    const page = (cls, a, b, label) => $('div', { class: 'ics-page ' + cls, title: label }, sizes.map(z => $('figure', null, [iconSvgPair(a, b, z), $('figcaption', { text: z + ' px' })])));
    const pairs = OTHER_PAIRS.map(([a, b]) => $('div', { class: 'ics-page light', title: 'Recolored: ' + a + ' and ' + b }, [24, 48].map(z => $('figure', null, [iconSvgPair(a, b, z), $('figcaption', { text: z + ' px' })]))));
    // three neighbors from the library: the closest by name or words, else the icon it came from
    const qs = [D.name, D.words, D.from].filter(Boolean).join(' ').replace(/\(my version\)/i, '').trim();
    let nb = []; try { nb = (qs ? findKeys(ed, qs, 8) : []).filter(k => k !== D.savedKey && ed.icons.ICONS[k] && !ed.icons.ICONS[k].user); } catch (e) { nb = []; }
    if (D.from && ed.icons.ICONS[D.from] && !nb.includes(D.from)) nb.unshift(D.from);
    for (const k of ['cell', 'mito', 'flask']) if (nb.length < 3 && ed.icons.ICONS[k] && !nb.includes(k)) nb.push(k);
    nb = nb.slice(0, 3);
    const nbRow = $('div', { class: 'ics-page light', title: 'Beside ' + nb.map(k => ed.icons.ICONS[k].n || k).join(', ') }, [$('figure', null, [iconSvgPair(D.c1, D.c2, 48), $('figcaption', { text: 'yours' })])].concat(nb.map(k => $('figure', null, [thumb(k, 48), $('figcaption', { text: ed.icons.ICONS[k].n || k })]))));
    const nbDark = $('div', { class: 'ics-page dark' }, [$('figure', null, [iconSvgPair(D.c1, D.c2, 48), $('figcaption', { text: 'yours' })])].concat(nb.map(k => $('figure', null, [thumb(k, 48), $('figcaption', { text: ed.icons.ICONS[k].n || k })]))));
    const pix = $('div', { class: 'ics-page light ics-px', title: 'The pixels at 16 and 24 px, shown 4 times larger' }, [16, 24].map(z => { const c = $('canvas', { width: z, height: z, style: { width: (z * 4) + 'px', height: (z * 4) + 'px' }, 'aria-label': 'The pixels at ' + z + ' px' }); paintPixels(c, z); return $('figure', null, [c, $('figcaption', { text: z + ' px, pixels ×4' })]); }));
    box.append($('div', { class: 'ics-strip' }, [page('light', D.c1, D.c2, 'Light page'), page('dark', D.c1, D.c2, 'Dark page'), pix]),
      $('div', { class: 'ics-strip', style: { marginTop: '10px' } }, pairs.concat([nbRow, nbDark])));
    if (D.savedKey && ed.icons.ICONS[D.savedKey]) {
      const k = D.savedKey;
      box.append($('div', { class: 'ics-lab', text: 'As saved in My icons, recolored by the editor itself (its shades follow the new colors approximately)' }),
        $('div', { class: 'ics-strip' }, [$('div', { class: 'ics-page light' }, [[D.c1, D.c2]].concat(OTHER_PAIRS).map(([a, b]) => $('figure', null, [thumb(k, 48, a, b), $('figcaption', { text: a + ' ' + b })])))]));
    }
  }  function paintPixels(cv, z) {   // the icon drawn at z px (the browser's own rendering of the SVG), shown with no smoothing
    try {
      const s = iconSvgPair(D.c1, D.c2, z); s.setAttribute('xmlns', NS);
      const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(s)), im = new Image();
      im.onload = () => { const c = cv.getContext('2d'); c.clearRect(0, 0, z, z); c.fillStyle = '#ffffff'; c.fillRect(0, 0, z, z); c.drawImage(im, 0, 0, z, z); };
      im.src = url;
    } catch (e) { /* no pixel view */ }
  }

  /* ----- checks (warn, never block) and saving ----- */
  function drawChecks() {
    const C = checks(D), ok = C.filter(c => c.ok).length, fixes = C.filter(SAFE_FIX);
    put(ui.quiet, $('span', { text: C[0].id === 'empty' ? '' : 'Looks like the library: ' + ok + ' of ' + C.length + ' ' }), C[0].id === 'empty' ? null : $('button', { type: 'button', class: 'ics-link', text: ok === C.length ? 'see the checks' : 'see what differs', onclick: () => ui.chk.scrollIntoView({ block: 'start' }) }));
    put(ui.chk, $('h3', { text: 'Checks: looks like the library on ' + ok + ' of ' + C.length }), $('div', { class: 'ics-muted', style: { marginBottom: '6px' }, text: 'These only describe; nothing here stops you from saving.' }),
      fixes.length > 1 ? $('div', { class: 'ics-row', style: { marginBottom: '6px' } }, [$('button', { type: 'button', text: 'Fix all (' + fixes.length + ')', title: fixes.map(c => c.fix.label).join(', ') + ': one undo step', onclick: fixAll })]) : null,
      $('ul', null, C.map(c => { const why = c.why ? $('div', { class: 'ics-why', hidden: true, text: c.why }) : null;
        return $('li', { class: c.ok ? 'ok' : 'warn', 'data-check': c.id }, [$('b', { text: c.ok ? 'fine' : 'note' }), $('span', { text: c.msg }),
        c.fix ? $('button', { type: 'button', text: c.fix.label, onclick: () => { change(() => c.fix.run(), true); msg(c.fix.label + ': done. Ctrl+Z undoes it.'); } }) : null,
        !c.ok && c.sel.length ? $('button', { type: 'button', text: 'Show', onclick: () => { S.tool === 'select' || setTool('select'); S.sel = new Set(c.sel.filter(id => D.parts.some(p => p.id === id))); clearPts(); draw(); ui.art.scrollIntoView({ block: 'nearest' }); } }) : null,
        why ? $('button', { type: 'button', class: 'ics-link', text: 'Why', 'aria-expanded': 'false', onclick: e => { why.hidden = !why.hidden; e.target.setAttribute('aria-expanded', String(!why.hidden)); } }) : null, why]); })));
  }

  const cats = () => (typeof PAL_CATS !== 'undefined' && Array.isArray(PAL_CATS) ? PAL_CATS : []).map(x => [String(x[0]), String(x[2] || x[1])]);
  function buildSave() {
    const box = ui.save;
    const nm = $('input', { type: 'text', value: D.name, maxlength: 80, 'aria-label': 'Name', placeholder: 'e.g. Damaged mitochondrion', oninput: e => { D.name = e.target.value.slice(0, 80); ui.name.textContent = D.name || 'Untitled draft'; touch(); },
      // (round fumisc, digest question 12) Enter in the Name field saves: over the icon saved before (while it is still in My icons), else as a new one
      onkeydown: e => { if (e.key !== 'Enter' || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); saveIcon(!!mine()); } });
    const wd = $('input', { type: 'text', value: D.words, maxlength: 300, 'aria-label': 'Search words', placeholder: 'words people would search for', oninput: e => { D.words = e.target.value.slice(0, 300); touch(); } });
    const ct = $('select', { 'aria-label': 'Category', onchange: e => { D.cat = e.target.value; touch(); } }, [$('option', { value: '', text: 'Choose a category…' })].concat(cats().map(([k, n]) => $('option', { value: k, text: n, selected: D.cat === k }))));
    const sum = $('div', { class: 'ics-sum', 'aria-live': 'polite' });
    const placeBtn = $('button', { type: 'button', text: 'Place it in the open figure', disabled: !mine(), title: mine() ? 'Place the icon saved in My icons in the open figure' : 'Save it to My icons first: the figure places it from there', onclick: place });   // (polish7: grayed out with no reason)
    S.mineShown = mine();   // (studio round) what the card was built for: saveRefresh() builds it again when the icon came or went elsewhere
    box.replaceChildren($('h3', { text: 'Save to My icons' }),
      $('div', { class: 'ics-fields' }, [$('label', { text: 'Name' }), nm, $('label', { text: 'Search words' }), wd, $('label', { text: 'Category' }), ct]),
      $('div', { class: 'ics-muted', style: { margin: '6px 0' }, text: 'The category is kept with the icon; the Add panel does not sort My icons by it yet.' }),
      // (round fumisc, digest question 12) once saved, "Save over" is the blue (primary) button: a quick click on the blue one made a second icon
      $('div', { class: 'ics-row' }, [mine() ? $('button', { type: 'button', class: 'primary', text: 'Save over the icon I saved', title: 'Enter in the Name field does this too', onclick: () => saveIcon(true) }) : null,
        $('button', { type: 'button', class: mine() ? null : 'primary', text: mine() ? 'Save as a new icon' : 'Save to My icons', title: mine() ? '' : 'Enter in the Name field does this too', onclick: () => saveIcon(false) }), placeBtn,
        $('button', { type: 'button', text: 'Export…', 'data-act': 'export', title: 'Save the icon as a file (SVG or PNG) to use anywhere', onclick: exportDialog })]), sum);
    ui.sum = sum; saveSum();
  }
  // (studio round) the save card again when the icon it speaks of came or went in My icons meanwhile (removed in the Add panel, saved in another window)
  function saveRefresh() { if (!ui || !ui.save || (S.mineShown || '') === mine()) return; api && root ? api.ui.redraw(root, buildSave) : buildSave(); buildSteps(); }
  const SAFE_FIX = c => !c.ok && c.fix && c.id !== 'free' && c.id !== 'dark' && c.id !== 'points';
  function fixAll() {   // the safe fixes, one after the other (each on the drawing as the one before left it), in one undo step
    const done = []; change(() => { for (let n = 0; n < 8; n++) { const c = checks(D).find(SAFE_FIX); if (!c || done.includes(c.id)) break; c.fix.run(); done.push(c.id); } }, true);
    msg(done.length ? 'Fixed: ' + done.map(id => ({ thin: 'thin lines', box: 'fitted to the box', size: 'fitted to the box', center: 'centered', ends: 'round ends' })[id] || id).filter((v, i, a) => a.indexOf(v) === i).join(', ') + '. Ctrl+Z undoes it.' : 'Nothing to fix.');
  }
  function saveSum() {
    if (!ui || !ui.sum) return; const pk = D.parts.filter(p => !p.hid && parked(p)).length, hd = D.parts.filter(p => p.hid).length;
    const told = !!(ui.save && ui.save.querySelector('.ics-said'));   // (rel16) the save's own message is shown just below: the line said the same again, in other words
    ui.sum.textContent = (mine() && !told ? 'Saved as “' + (ed.icons.USER[D.savedKey].n || D.savedKey) + '” in My icons (Add panel → My icons). ' : D.savedKey && !mine() ? 'The icon this was saved as is no longer in My icons; Save to My icons adds it again. ' : '') + (pk ? pk + ' parked part' + (pk > 1 ? 's are' : ' is') + ' outside the box and will not be saved. ' : '') + (hd ? hd + ' hidden part' + (hd > 1 ? 's are' : ' is') + ' not saved. ' : '') + (D.under ? 'The faded original underneath is never saved. ' : '');
  }

  function kt(parts) {   // the shades of main and accent that the drawing uses (the editor recolors them by their tone: toneOf)
    const A = new Set(), B = new Set();
    for (const p of parts) for (const r of [p.fill, p.stroke]) { if (/^c1:|^o/.test(r) || /^mix/.test(r)) A.add(col(r, D.c1, D.c2)); else if (/^c2:/.test(r)) B.add(col(r, D.c1, D.c2)); }
    A.delete(D.c1); A.delete(D.c2); B.delete(D.c1); B.delete(D.c2); return [[...A].slice(0, 256), [...B].slice(0, 256)];
  }
  async function saveIcon(over) {
    const P = D.parts.filter(p => !parked(p)); if (!P.length) { msg('There is nothing in the box to save.'); return; }
    if (over && !mine()) over = false;   // (studio round) the icon was removed from My icons meanwhile: this saves it as a new one, and says so
    const name = (D.name || '').trim() || 'My icon', I = ed.icons;
    const svg = iconMarkup(D.parts, D.c1, D.c2);
    let key, prevK = null, prevN = '';
    try {
      if (over && D.savedKey && I.USER[D.savedKey]) { key = D.savedKey; prevN = String(I.USER[key].n || ''); prevK = Array.isArray(I.USER[key].k) ? I.USER[key].k.map(x => String(x).toLowerCase()) : null; }
      else ({ key } = I.saveAsIcon(name, svg, { tags: D.words, colors: [D.c1, D.c2], by: KEY }));   // the editor's own steps: svgScrub, iconRead, My icons, assets/my-icons.json
      // what that call cannot pass yet: the shades (kt, so outline and shades follow a recoloring), the category, the words as typed
      const prev = I.USER[key] || {}, def = { n: name, t: [name.toLowerCase(), D.words, 'custom my icon'].filter(Boolean).join(' '), svg: I.svgScrub(svg), k: [D.c1, D.c2], c: [D.c1, D.c2], from: startKey(I) || D.from || (over ? prev.from : '') || 'iconstudio' };
      const T = kt(P); if (T[0].length || T[1].length) def.kt = T; if (D.cat) def.cat = D.cat; if (prev.lid) def.lid = prev.lid;   // (the icon's id stays: figures that placed it follow the new drawing)
      { const A = savedCredits(I, over ? prev : null); if (A) def.att = A; }   // (item 57) the credits of the library icon it started from stay with it, also once its draft is gone
      const v = I.iconRead(def, key, null, true); if (!v) throw new Error('This drawing cannot be kept as an icon');
      I.USER[key] = v; I.registerIcon(key, v); I.refreshUserPalette(); await I.saveUserIcons();
      api.bus.emit('file:changed', { path: 'assets/my-icons.json', kind: 'write', by: KEY });
      api.bus.emit('iconstudio:saved', { key, name });
    } catch (e) { msg('Not saved: ' + e.message); return; }
    // Save over: the figure open under Home carries its own copy of the icon (scene.icons); it takes the new drawing too, as one step of the figure (its Ctrl+Z undoes it)
    let fig = '';
    if (over) { const sc = ed.figures.scene; if (sc && sc.icons && typeof sc.icons === 'object' && Object.prototype.hasOwnProperty.call(sc.icons, key) && I.USER[key] && I.USER[key].lid && sc.icons[key] && sc.icons[key].lid === I.USER[key].lid) {   // (the trust rule: only the figure's copy of this very icon, by its id)
      try { sc.icons[key] = JSON.parse(JSON.stringify(I.USER[key])); ed.figures.commit(); ed.figures.render(); fig = ' The open figure (' + figNm() + ') now shows the new drawing too.'; } catch (e) { fig = ' The open figure could not be updated: ' + e.message + '.'; }
      // new Main and Accent colors (usability round 2026-11-27): the copies placed in this figure that still show the icon's old colors take the new ones, as one
      // step of the figure (Ctrl+Z there undoes it). A copy recolored in the figure keeps its own colors. Only this icon, by its id (the check above), follows.
      try {
        const nk = [String(D.c1).toLowerCase(), String(D.c2).toLowerCase()], same = o => (!o.c1 && !o.c2) || (prevK && String(o.c1 || '').toLowerCase() === prevK[0] && String(o.c2 || '').toLowerCase() === prevK[1]);
        const els = []; const walk = L => { for (const o of L || []) { if (o && o.type === 'icon' && o.kind === key && same(o) && !(String(o.c1 || '').toLowerCase() === nk[0] && String(o.c2 || '').toLowerCase() === nk[1])) els.push(o.id); if (o && o.objects) walk(o.objects); } };
        walk((ed.fig.get() || {}).objects);
        if (els.length && prevK && (prevK[0] !== nk[0] || prevK[1] !== nk[1])) {
          const run = () => { for (const id of els) ed.fig.update(id, { c1: D.c1, c2: D.c2 }); };
          if (typeof ed.fig.batch === 'function') ed.fig.batch(run, 'New icon colors'); else run();
          fig += ' ' + (els.length === 1 ? 'Its copy there takes' : 'Its ' + els.length + ' copies there take') + ' the new colors.';
        }
      } catch (e) { fig += ' Its copies there keep their colors (' + e.message + ').'; } } }
    // (polish7) a save with the Name left empty gives the icon the name "My icon": the field shows it (it kept the placeholder); the keyboard focus stays on the
    // Name field or the save button it was on (the card is built again: it fell to the page)
    if (!(D.name || '').trim()) { D.name = name; if (ui.name) ui.name.textContent = name; }
    const fIn = ui.save.contains(document.activeElement), fName = fIn && document.activeElement.getAttribute('aria-label') === 'Name';
    D.savedKey = key; touch(); await keepDraft(); buildSave(); previews(); buildSteps();   // (studio round) the steps move on to 5 at once (they stayed on 3 until the next change)
    if (fIn && (!document.activeElement || document.activeElement === document.body)) { const n = ui.save.querySelector(fName ? 'input[aria-label="Name"]' : 'button.primary'); if (n) n.focus({ preventScroll: true }); }
    const was = over && prevN && prevN !== name ? 'Saved over “' + prevN + '”, now named “' : over ? 'Saved over “' : 'Saved “';   // (polish7) a new name typed before Save over: the icon it replaced is named (it said "Saved over" the new name)
    const said = was + name + '” in My icons (the Add panel, under My icons).' + fig + (over ? ' Other figures that placed it from My icons take the new drawing when they are next opened, and their copies that still show the old colors take the new ones (with Undo there). A copy you recolored keeps its own colors.' : '');
    msg(said); saidHere(said); saveSum();
    try { ed.ui.toast(was + name + '” in My icons' + (fig ? '; the open figure shows it too' : '')); } catch (e) { /* none */ }   // (usability round: a confirmation where the eye is, not only the line at the top)
  }
  // (item 57) the library icon this draft started from (its origin), when that icon is in the library now; '' for a drawing from a blank box or an origin not known
  function startKey(I) { const o = D && typeof D.origin === 'string' ? D.origin : ''; return o && o !== '-' && hasOwn(I.ICONS, o) && I.ICONS[o] ? o : ''; }
  // (item 57) the credits a saved icon carries ({icon key: credit}, the field att), the way the editor's Save as icon writes them for icons made from
  // pack icons: every key the editor's own attKeys gives for the icon it started from and for the icon of My icons it was opened from, each credit from
  // the editor's own attMeta. The saved icon is read again strictly (iconRead) before it is kept. null when there is none or this build lacks them.
  function savedCredits(I, prev) {
    const A = {}, from = [startKey(I), D && D.savedKey && hasOwn(I.ICONS, D.savedKey) ? D.savedKey : ''].filter(Boolean);
    try {
      if (typeof attKeys === 'function' && typeof attMeta === 'function') for (const k of from) for (const a of attKeys({ type: 'icon', kind: k }).slice(0, 50)) { const m = attMeta(a); if (m && !hasOwn(A, a)) A[a] = JSON.parse(JSON.stringify(m)); }   // eslint-disable-line no-undef
    } catch (e) { /* none: the icon is saved without credits, as before */ }
    if (prev && prev.att && typeof prev.att === 'object' && !Array.isArray(prev.att)) for (const a of Object.keys(prev.att).slice(0, 50)) if (!hasOwn(A, a) && prev.att[a] && typeof prev.att[a] === 'object') A[a] = prev.att[a];   // (Save over: what it carried stays)
    return Object.keys(A).length ? A : null;
  }
  const figNm = () => String(ed.figures.FILE || '').replace(/\.json$/i, '') || 'the open figure';
  function saidHere(t) { if (!ui || !ui.save) return; let n = ui.save.querySelector('.ics-said'); if (!n) { n = $('p', { class: 'ics-said', role: 'status', 'aria-live': 'polite' }); ui.save.appendChild(n); } n.textContent = t; try { const r = n.getBoundingClientRect(); if (r.top < 56 || r.bottom > innerHeight - 90) n.scrollIntoView({ block: 'center' }); } catch (e) { /* none */ } }   // (in view, clear of the toast at the foot of the window)
  function place() { placeKey(D.savedKey, D.c1, D.c2); }
  function placeKey(k, c1, c2) {
    const I = ed.icons; if (!k || !I.ICONS[k]) { msg('Save it to My icons first.'); return; }
    try {
      const sc = ed.figures.scene || {}, W = +sc.w || 1600, H = +sc.h || 900, ic = I.ICONS[k], a = hex6(c1) || hex6(ic.c && ic.c[0]) || PAIRS[0][0], b = hex6(c2) || hex6(ic.c && ic.c[1]) || PAIRS[0][1];
      // where it lands (usability round 2026-11-27): the first free place on the page (the loader's api.freeSpot), never stacked on the middle
      const sp = typeof api.freeSpot === 'function' ? api.freeSpot(120, 120) : { x: Math.round(W / 2) - 60, y: Math.round(H / 2) - 60 };
      const id = ed.fig.add('icon', { kind: k, x: Math.round(sp.x + 60), y: Math.round(sp.y + 60), size: 120, c1: a, c2: b });
      const nm = (I.USER[k] && I.USER[k].n) || ic.n || 'the icon', said = 'Put the icon “' + nm + '” into “' + figNm() + '”, at the first free place on the page.';
      msg(said); saidHere(said);
      try { ed.ui.toastAct(said, 'Show it', () => { try { ed.fig.home(false, () => { try { ed.fig.select([id]); } catch (e) { /* fine */ } }); } catch (e) { /* fine */ } }); } catch (e) { /* none */ }
    } catch (e) { msg('Not placed: ' + e.message); saidHere('Not placed: ' + e.message); }
  }

  /* ----- export as a file (item 57): an SVG and a PNG made in this page from the same drawing, saved through the editor's own download (a blob:
     link: nothing is uploaded, and on the website the file's name never reaches the host). What is exported is what Save to My icons keeps
     (iconMarkup): the parts inside the box, never a parked or hidden part, the picture to trace or the faded original. The SVG passes the editor's
     own svgScrub (api.editor.icons.svgScrub) twice, the drawing and the finished file, and nothing may be cut. No PDF: the editor's PDF writer
     (makePdf) draws a whole figure and tabs cannot reach it, so a single icon would need a second writer. ----- */
  const PNG_SIZES = [64, 128, 256, 512, 1024], PNG_MIN = 16, PNG_MAX = 4096;   // 4,096 px: a 64 MB canvas, which every browser here draws
  const hasOwn = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  const plainTxt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f￾￿]/g, ' ').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1').replace(/\s+/g, ' ').trim().slice(0, n);   // text XML can carry (no control codes, no broken emoji half)
  // a file name from the icon's name: letters, digits, spaces and . _ ( ) - only, no dots at its ends, at most 60 characters; "icon" when nothing is left
  function fileBase(name) {
    let s = plainTxt(name, 200).normalize('NFKC').replace(/[^\p{L}\p{N} ._()-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/^[\s.-]+|[\s.]+$/g, '');
    if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s += ' icon';   // names Windows keeps for devices
    return s || 'icon';
  }
  // one credit as the pack's own data gives it: a pack icon's definition (packDef: packName, packCredit, lic, perIcon, req…) or a credit an own icon carries (att)
  function creditRec(m, n) {
    m = m && typeof m === 'object' ? m : {};
    const s = v => typeof v === 'string' || typeof v === 'number' ? plainTxt(v, 600) : '';
    const r = { n: s(m.title) || s(m.n) || s(n), pack: s(m.packName) || s(m.pack), by: s(m.by), doi: s(m.doi), lic: s(m.lic), site: s(m.site) || s(m.packSite), credit: s(m.credit) || s(m.packCredit),
      url: s(m.licUrl) || s(m.packLicUrl), per: typeof m.per === 'boolean' ? m.per : !!m.perIcon, req: m.req !== false };
    if (!/^https:\/\/[^\s"<>]+$/.test(r.url)) r.url = '';
    return r;
  }
  // the credit as the editor's credit line writes it for one icon (iconCreditText): per icon "name by creator (doi:…), site, license, adapted", else the pack's own sentence
  const creditText = r => r.per ? r.n + (r.by ? ' by ' + r.by : '') + (r.doi ? ' (doi:' + r.doi + ')' : '') + ', ' + (r.site || r.pack) + (r.lic ? ', ' + r.lic : '') + (/^CC BY/i.test(r.lic) ? ', adapted' : '') : r.credit || (r.pack + (r.lic ? ', ' + r.lic : ''));
  const attRecs = ic => { const A = ic && ic.def && ic.def.att; if (!A || typeof A !== 'object') return []; const seen = new Set(); return Object.keys(A).slice(0, 50).map(k => creditRec(A[k], k)).filter(r => r.pack && !seen.has(creditText(r)) && seen.add(creditText(r))); };
  // where the drawing started, and the sentences the export dialog says about it. Only what the draft records (origin, set when it was started) and what
  // the icon's own data says; a license is never named from anything else
  function provenance(d, E) {
    const I = E.icons, ICN = I.ICONS, o = d.origin || (!d.savedKey && d.from ? d.from : ''), out = { kind: 'unknown', name: '', recs: [], line: '', credit: '' };
    if (o === '-') out.kind = 'scratch';
    else if (o && hasOwn(ICN, o) && ICN[o]) {
      const ic = ICN[o]; out.name = plainTxt(ic.n || o, 120);
      if (ic.pack) { out.kind = 'pack'; out.recs = [creditRec(ic.def || ic.meta, ic.n || o)]; }
      else if (hasOwn(I.USER, o)) { out.kind = 'mine'; out.recs = attRecs(ic); }
      else out.kind = 'builtin';
    } else if (o) out.kind = 'gone';
    else if (d.savedKey && hasOwn(ICN, d.savedKey) && attRecs(ICN[d.savedKey]).length) { out.kind = 'mine'; out.name = plainTxt(ICN[d.savedKey].n || '', 120); out.recs = attRecs(ICN[d.savedKey]); }
    const q = '“' + out.name + '”';
    if (out.kind === 'scratch') out.line = 'You drew this icon yourself: it is yours to use as you like.';
    else if (out.kind === 'builtin') { out.line = 'It started from ' + q + ', a built-in icon of SiliCoDraw, which comes under SiliCoDraw\'s own MIT License.'; out.credit = 'Based on ' + q + ' from SiliCoDraw (MIT License)'; }
    else if (out.kind === 'pack') {
      const r = out.recs[0];
      out.line = r.lic ? 'It started from ' + q + ' of ' + r.pack + ', under ' + r.lic + '. That license and its credit stay with your icon.' + (r.req ? '' : ' This license asks for no credit; giving one is still welcome.')
        : 'It started from ' + q + ' of ' + r.pack + '. Its license is not recorded with the icon here: read the pack\'s terms in the Add panel (Import more icons) before you share your icon, and keep its credit with it.';
      out.credit = creditText(r) + (r.url ? ' (' + r.url + ')' : '');
    } else if (out.kind === 'mine' && out.recs.length) { out.line = 'It was made from icons of other libraries: their licenses and credits stay with it.'; out.credit = out.recs.slice(0, 6).map(creditText).join('; '); }
    else if (out.kind === 'gone') out.line = 'It started from an icon of a library that is not loaded here now: import that library again to see its license, and keep its credit with your icon.';
    else { out.kind = 'unknown'; out.line = 'An icon you drew yourself is yours to use as you like. An icon started from a library icon keeps that library\'s license and credit; this draft does not record where it started, so check the icon you began from (its tooltip in the Add panel names its license).'; }
    if (d.trace) out.line += ' You traced a picture: if it is someone else\'s work, check you may use it, and credit it.';
    return out;
  }
  // the SVG file: viewBox of the icon's box, a <title> from its name, an optional <desc> with the credit, real fills and strokes as plain attributes
  function svgFile(d, E, credit) {
    const I = E.icons, body = iconMarkup(d.parts, d.c1, d.c2);
    if (!/<(rect|ellipse|path)\b/.test(body)) throw new Error('there is nothing in the box to export');
    const clean = I.svgScrub(body); if (I.svgScrub.cut) throw new Error('the drawing did not pass the editor\'s SVG check');
    const doc = new DOMParser().parseFromString('<svg xmlns="' + NS + '" viewBox="-50 -50 100 100" width="100" height="100">' + clean + '</svg>', 'image/svg+xml');
    if (doc.getElementsByTagName('parsererror').length || !doc.documentElement || doc.documentElement.localName !== 'svg') throw new Error('the drawing could not be written as SVG');
    const svg = doc.documentElement, t = doc.createElementNS(NS, 'title'); t.textContent = plainTxt(d.name, 80) || 'Icon'; svg.insertBefore(t, svg.firstChild);
    const cr = plainTxt(credit, 2000); if (cr) { const ds = doc.createElementNS(NS, 'desc'); ds.textContent = 'Credit: ' + cr; svg.insertBefore(ds, t.nextSibling); }
    const ser = new XMLSerializer(), inner = [...svg.childNodes].map(n => ser.serializeToString(n)).join('');
    I.svgScrub(inner); if (I.svgScrub.cut) throw new Error('the file did not pass the editor\'s SVG check');
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + ser.serializeToString(svg) + '\n';
  }
  // the PNG: that same SVG drawn by the browser on a transparent canvas of px x px (so the two files always agree)
  function pngFile(svgText, px) {
    return new Promise((res, rej) => {
      const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml'), s = doc.documentElement;
      s.setAttribute('width', String(px)); s.setAttribute('height', String(px));   // (Firefox draws an SVG picture on a canvas only at a size of its own)
      const im = new Image();
      im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'); g.clearRect(0, 0, px, px); g.drawImage(im, 0, 0, px, px); c.toBlob(b => b ? res(b) : rej(new Error('the browser could not make the PNG')), 'image/png'); } catch (e) { rej(e); } };
      im.onerror = () => rej(new Error('the browser could not draw the icon'));
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(s));
    });
  }
  // the dialog: the editor's own (modal: focus inside, Tab kept inside, Esc closes, the focus goes back to the Export… button; full screen on a phone)
  const EXPORT_HTML = '<h2>Export the icon</h2>' +
    '<div class="icx-top"><span class="icx-pv" data-icx="pv"></span><p class="muted" data-icx="what"></p></div>' +
    '<div class="row"><span>Format</span><select data-icx="fmt"><option value="svg">SVG: a drawing, sharp at any size</option><option value="png">PNG: a picture, transparent background</option></select></div>' +
    '<div class="row" data-icx="sizerow" hidden><span>Size</span><span class="icx-size"><select data-icx="size" aria-label="Size in pixels">' + PNG_SIZES.map(z => '<option value="' + z + '"' + (z === 256 ? ' selected' : '') + '>' + z + ' × ' + z + ' px</option>').join('') + '<option value="custom">Other size…</option></select>' +
    '<input type="number" data-icx="custom" min="' + PNG_MIN + '" max="' + PNG_MAX + '" step="1" value="2048" aria-label="Other size in pixels, ' + PNG_MIN + ' to 4,096" hidden><span class="muted" data-icx="custnote" hidden>' + PNG_MIN + ' to 4,096 px</span></span></div>' +
    '<div class="row"><span>File name</span><output data-icx="file"></output></div>' +
    '<p class="icx-lic" data-icx="lic"></p><p class="muted icx-cr" data-icx="credit" hidden></p>' +
    '<label class="icx-tick" data-icx="crrow" hidden><input type="checkbox" data-icx="cr" checked> Put the credit in the SVG file (its description)</label>' +
    '<p class="muted" data-icx="pngnote" hidden>A PNG carries no text: give the credit where you use the picture.</p>' +
    '<div class="btns"><button class="primary" data-icx="go">Export</button><button data-icx="no">Close</button></div>' +
    '<p class="muted" data-icx="said" role="status" aria-live="polite"></p>';
  const EXPORT_CSS = `
#modalBox [data-icx][hidden]{display:none}
#modalBox .icx-top{display:flex;gap:12px;align-items:center;margin:0 0 10px}
#modalBox .icx-top p{margin:0;flex:1;min-width:0}
#modalBox .icx-pv{flex:0 0 72px;width:72px;height:72px;border:1px solid var(--line);border-radius:6px;background:repeating-conic-gradient(var(--hover) 0 25%,transparent 0 50%) 0 0/12px 12px;display:grid;place-items:center}
#modalBox .icx-pv img{width:64px;height:64px;display:block}
#modalBox .icx-size{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0}
#modalBox .icx-size input{width:8em}
#modalBox output[data-icx=file]{overflow-wrap:anywhere}
#modalBox .icx-lic{margin:10px 0 4px;line-height:1.45}
#modalBox .icx-cr{margin:0 0 6px;overflow-wrap:anywhere}
#modalBox .icx-tick{display:flex;gap:6px;align-items:flex-start;margin:4px 0 10px}
#modalBox .icx-tick input{margin-top:2px}
`;
  function exportDialog() {
    if (!D || !D.parts.some(p => !p.hid && !parked(p))) { msg('There is nothing in the box to export.'); return; }
    api.ui.style(KEY + '-export', EXPORT_CSS);
    const box = ed.ui.modal(EXPORT_HTML), q = k => box.querySelector('[data-icx="' + k + '"]');
    const pv = provenance(D, ed), base = fileBase(D.name);
    let svgNow = '';
    try { svgNow = svgFile(D, ed, ''); } catch (e) { q('said').textContent = 'Not ready to export: ' + e.message + '.'; q('go').disabled = true; }
    if (svgNow) { const im = document.createElement('img'); im.alt = 'The icon as it is exported'; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgNow); q('pv').appendChild(im); }
    q('what').textContent = 'What is inside the box, as Save to My icons keeps it. Parts parked outside the box, hidden parts, a picture to trace and a faded original are left out.';
    q('lic').textContent = pv.line;
    if (pv.credit) { q('credit').textContent = 'Credit: ' + pv.credit; q('credit').hidden = false; }
    const px = () => { if (q('size').value !== 'custom') return +q('size').value; const v = Number(q('custom').value); return Number.isInteger(v) && v >= PNG_MIN && v <= PNG_MAX ? v : 0; };
    const fname = () => q('fmt').value === 'png' ? base + '-' + (px() || '?') + 'px.png' : base + '.svg';
    const sync = () => {
      const png = q('fmt').value === 'png', cus = q('size').value === 'custom';
      q('sizerow').hidden = !png; q('custom').hidden = !cus; q('custnote').hidden = !cus;
      q('crrow').hidden = png || !pv.credit; q('pngnote').hidden = !png || !pv.credit;
      q('file').textContent = fname();
    };
    for (const k of ['fmt', 'size']) q(k).addEventListener('change', () => { sync(); q('said').textContent = ''; if (k === 'size' && q('size').value === 'custom') q('custom').focus(); });
    q('custom').addEventListener('input', sync);
    q('no').onclick = () => ed.ui.closeModal();
    q('go').onclick = async () => {
      const said = q('said'), png = q('fmt').value === 'png', z = px();
      if (png && !z) { said.textContent = 'Choose a size from ' + PNG_MIN + ' to 4,096 px.'; q('custom').focus(); return; }
      q('go').disabled = true;
      try {
        const svg = svgFile(D, ed, !png && pv.credit && q('cr').checked ? pv.credit : ''), name = fname();
        const blob = png ? await pngFile(svg, z) : new Blob([svg], { type: 'image/svg+xml' });
        ed.ui.download(name, blob);
        said.textContent = 'Downloaded “' + name + '”: made in this page, nothing was sent anywhere.';
      } catch (e) { said.textContent = 'Not exported: ' + (e && e.message || e) + '.'; }
      finally { if (box.isConnected) q('go').disabled = false; }
    };
    sync();
    setTimeout(() => { if (box.contains(document.activeElement) || document.activeElement === box || document.activeElement === document.body) q('fmt').focus(); }, 0);
  }

  /* ----- keys ----- */
  function keyFn(e, typing) {
    if (typing || !D) return false;
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    if (k === 'Escape') { if (S.draw && S.draw.part && S.draw.part.pts.length >= 2 && S.tool === 'shape') { finishShape(); return true; } if (S.draw) { cancelDraw(); return true; } if (S.pts.size) { clearPts(); draw(); return true; } if (S.sel.size) { S.sel = new Set(); clearPts(); draw(); return true; }
      if (S.escAt && performance.now() - S.escAt < 1500) { S.escAt = 0; return false; }   // a second Esc closes Home, as everywhere in Home
      S.escAt = performance.now(); msg('Nothing to cancel. Press Esc again to close Home (your draft is kept).'); return true; }
    if (mod && (k === 'z' || k === 'Z')) { e.preventDefault(); e.shiftKey ? redo() : undo(); return true; }
    if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); redo(); return true; }
    if (mod && (k === 'd' || k === 'D')) { e.preventDefault(); dup(); return true; }
    if (mod && (k === 'c' || k === 'C')) { if (!copySel()) return false; e.preventDefault(); return true; }
    if (mod && (k === 'x' || k === 'X')) { if (!copySel()) return false; del(); e.preventDefault(); return true; }
    if (mod && (k === 'v' || k === 'V')) { if (!S.clip && !lsGet('clip')) return false; e.preventDefault(); paste(); return true; }
    if (mod && (k === 'a' || k === 'A')) { e.preventDefault(); S.sel = new Set(D.parts.filter(p => !p.lock && !p.hid).map(p => p.id)); clearPts(); draw(); return true; }
    if (mod && (k === 'g' || k === 'G')) { e.preventDefault(); const P = selParts(); if (P.length > 1) change(() => { const g = 'g' + newId().slice(0, 6); P.forEach(p => { p.g = g; }); }, true); return true; }
    if (mod && (k === '0')) { e.preventDefault(); zoomFit(); return true; }
    if (mod) return false;
    if (k === ' ' && (S.hover || document.activeElement === ui.art)) { S.space = true; ui.art.classList.add('pan'); e.preventDefault(); return true; }
    if (k === 'Enter' && S.draw && S.draw.part) { finishShape(); return true; }
    if (k === 'Backspace' && S.draw && S.draw.part) { const P = S.draw.part.pts; if (P.length > 1) P.pop(); else cancelDraw(); drawParts(); drawUi(); return true; }
    if ((k === 'Delete' || k === 'Backspace') && S.sel.size) { const P = selParts(); if (S.pts.size && P.length === 1 && P[0].k === 'shape') removePts(P[0]); else del(); e.preventDefault(); return true; }
    if (/^Arrow/.test(k) && S.sel.size) {
      const st = e.shiftKey ? GRID : 0.25, dx = k === 'ArrowLeft' ? -st : k === 'ArrowRight' ? st : 0, dy = k === 'ArrowUp' ? -st : k === 'ArrowDown' ? st : 0, P = selParts();
      if (S.pts.size && P.length === 1 && P[0].k === 'shape') change(() => [...S.pts].map(ptOf).forEach(([c, i]) => { const q = ctrOf(P[0], c).pts[i]; if (q) { q[0] = r2(q[0] + dx); q[1] = r2(q[1] + dy); } }), true);
      else change(() => P.forEach(p => movePart(p, dx, dy)), true);
      e.preventDefault(); return true; }
    if (k === 'Enter' && !S.draw && ui && document.activeElement === ui.art) { keyAdd(); return true; }
    if (k === '+' || k === '=') { zoomAt(1.5); return true; }
    if (k === '-' || k === '_') { zoomAt(1 / 1.5); return true; }
    if (k === '0') { zoomFit(); return true; }
    if (k === ']' && S.sel.size) { order1(1); return true; }
    if (k === '[' && S.sel.size) { order1(-1); return true; }
    if ((k === 'n' || k === 'N') && !e.altKey && D.parts.length) { const ids = D.parts.map(p => p.id), cur = ids.indexOf(selParts()[0] ? selParts()[0].id : ''), n = ids.length;
      const i = cur < 0 ? (e.shiftKey ? n - 1 : 0) : (cur + (e.shiftKey ? n - 1 : 1)) % n; if (S.tool !== 'select') setTool('select'); S.sel = new Set([ids[i]]); clearPts(); draw(); msg('Part ' + (i + 1) + ' of ' + n + ' selected (' + KIND_WORD(D.parts[i]) + ').'); return true; }
    const t = TOOLS.find(x => x[2].toLowerCase() === String(k).toLowerCase()); if (t && !e.altKey) { setTool(t[0]); return true; }
    return false;
  }


  const KIND_WORD = p => p.k === 'rect' ? 'rectangle' : p.k === 'ellipse' ? 'ellipse' : p.k === 'shape' ? (p.pts.length === 2 && !p.closed && !p.more ? 'line' : 'point shape') : 'curved part';
  function keyAdd() {   // the keyboard's way to draw: the chosen tool's shape, 40 units, in the middle (then arrows, the handles' chips and the side panel shape it)
    const T = S.tool; if (T === 'select') { msg('Choose a drawing tool first (R rectangle, E ellipse, L line, P point shape, B pencil), then press Enter on the drawing area.'); return; }
    const base = { id: 'new', op: 1, cap: 'round', join: 'round', fill: 'c1', stroke: 'o', sw: 2.5 }, sm = T === 'pencil' ? 1 : 0;
    const p = T === 'rect' ? Object.assign(base, { k: 'rect', x: -20, y: -20, w: 40, h: 40, rx: 3 }) : T === 'ellipse' ? Object.assign(base, { k: 'ellipse', x: -20, y: -20, w: 40, h: 40 })
      : T === 'line' ? Object.assign(base, { k: 'shape', pts: [[-20, 0, 0], [20, 0, 0]], closed: false, fill: 'none' }) : Object.assign(base, { k: 'shape', pts: [[0, -20, sm], [20, 15, sm], [-20, 15, sm]], closed: true });
    const q = cleanPart(p, 0); setTool('select'); addPart(q, 'Added a ' + KIND_WORD(q) + (sm ? ' (smooth)' : '') + ' in the middle. Arrow keys move it (Shift: by 2.5), N picks the next part, Delete removes it.');
  }
  // the editor's own mix and shade (top-level consts of figure-editor.html's script: visible here by name, outside this function's own names)
  function globalShade() { return typeof shade === 'function' && typeof mix === 'function' ? { shade, mix } : null; }   // eslint-disable-line no-undef
  /* ----- the part ----- */
  SiliCoDrawTabs.register({
    key: KEY,
    title: 'Icon studio',
    notYet: 'A drawing surface of its own, apart from the figure. No labels in an icon yet. An icon saved over updates the open figure at once, and every other figure that placed it from My icons when that figure is next opened (with Undo there); a copy placed with an older version of SiliCoDraw, and another person’s icon of the same name, keep their own drawing.',
    async mount(r, a) {
      api = a; ed = a.editor; root = r;
      api.ui.style(KEY, CSS);
      S.snap = lsGet('snap') !== 'off'; S.smart = lsGet('smart') !== 'off';   // the viewer's own choices (a convenience of this browser)
      await S.chain;   // a write left from the last time the tab was open
      if (!api) return;
      const pw = api.placeWas(), last = pw ? pw.item : lsGet('last'); D = null; S.msg = ''; S.diskRev = ''; S.fresh = ''; let got = null;
      if (last && /^[a-z0-9]{6,32}$/.test(last)) { try { got = await loadDraft(last); } catch (e) { got = null; } if (got) { D = got.d; S.diskRev = got.rev; S.msg = got.note || ''; S.status = 'Draft opened'; } }
      if (!api) return;   // unmounted meanwhile
      if (!D && last && pw && pw.view !== 'wall') api.placeGone(last, typeof pw.sub.name === 'string' && pw.sub.name ? pw.sub.name : 'The draft');   // (item 54) the draft open before the reload is no longer there
      if (!D) { D = blank(); S.status = 'A new draft is kept as soon as you draw.'; }
      S.undo = []; S.redo = []; S.sel = new Set(); clearPts();
      S.wall = false; build(); listDrafts();
      if (pw && pw.view === 'wall') showWall();   // (item 48, item 54) a reload on All my icons comes back to it
      if (got && got.pending) { touch(); keepDraft(); }
      // the page closing or hidden: write a waiting change now (the backup in this browser covers a write the browser cuts short)
      const flush = () => { if (S.saveTimer) keepDraft(); };
      const onVis = () => { if (document.visibilityState === 'hidden') flush(); else if (ui) fromDisk('This draft was changed in another window; it now shows that version.'); };
      window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', onVis);
      S.offs.push(() => window.removeEventListener('pagehide', flush), () => document.removeEventListener('visibilitychange', onVis));
      // another window of this browser changing the same draft (its backup key comes and goes): follow it when nothing is waiting here, else say so
      const onStore = e => { if (!ui || !D || !e || e.key !== LS + backupKey(D.id)) return;
        if (e.newValue == null) fromDisk('This draft was changed in another window; it now shows that version.');
        else if (S.saveTimer || S.undo.length) { if (!S.warned) { S.warned = true; msg('This draft is open in another window too. Nothing is lost: if both change it, the later one is kept as a new draft.'); } } };
      window.addEventListener('storage', onStore); S.offs.push(() => window.removeEventListener('storage', onStore));
      S.offs.push(api.bus.on('file:changed', m => { if (S.wall && IW && m && (DRAFT_RE.test(m.path || '') || m.path === 'assets/my-icons.json')) IW.refresh(); }));   // (item 48) the wall follows another window's drafts and My icons
      S.offs.push(api.bus.on('file:changed', m => { if (m && m.path === 'assets/my-icons.json' && ui) { if (m.by !== KEY) { previews(); saveSum(); saveRefresh(); } if (S.startOpen && S.startTab === 'mine') buildStart(); } if (m && DRAFT_RE.test(m.path || '') && m.by !== KEY && ui) listDrafts(); }));
      // keys: the contract's def.key is both the tab key and the key handler (CONTRACT GAP), so this tab listens itself, only while it is on screen
      const onKey = e => { if (!ui || !root || !root.isConnected || !root.offsetParent) return; const t = e.target; let typing = !!(t && (t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset)$/i.test(t.type || ''))));   // a tick box or a button keeps the studio's keys (Ctrl+Z after a click on a preset)
        if (typing && e.key === 'Escape' && t.tagName === 'INPUT' && /^(range|color)$/i.test(t.type || '')) typing = false;   // (studio round) Esc on a slider or a color field is the studio's (one Esc closed Home from there; the drawing area asks for a second)
        if (t && t !== document.body && t !== document.documentElement && !root.contains(t) && !(t.closest && t.closest('#hmMain'))) return;   // a key meant for Home's own list or another control
        const md = document.getElementById('modal'); if (md && !md.hidden) return;   // a dialog of the editor is open
        if (keyFn(e, typing)) { e.preventDefault(); e.stopPropagation(); } };
      window.addEventListener('keydown', onKey, true); S.offs.push(() => window.removeEventListener('keydown', onKey, true));
      const onKeyUp = e => { if (e.key === ' ' && S.space) { S.space = false; if (ui) ui.art.classList.remove('pan'); } }; window.addEventListener('keyup', onKeyUp, true); S.offs.push(() => window.removeEventListener('keyup', onKeyUp, true));
      const onResize = () => { if (ui) drawUi(); }; window.addEventListener('resize', onResize); S.offs.push(() => window.removeEventListener('resize', onResize));
    },
    unmount() {
      if (S.draw) { if (S.draw.follow && ui) ui.art.removeEventListener('pointermove', S.draw.follow); S.draw = null; }
      offWin(); S.offs.forEach(f => f()); S.offs = [];
      if (S.saveTimer) keepDraft();   // the last change goes to its file (the store writes one after the other)
      if (IW) IW.destroy(); IW = null; S.wall = false;   // (item 48) the wall is made again at the next mount
      if (boardRO) { boardRO.disconnect(); boardRO = null; }
      hintObs.forEach(o => o.disconnect()); hintObs = [];
      ui = null; root = null; api = null; ed = null;
    },
    show() { if (ui) { previews(); listDrafts(); saveRefresh(); } },   // (studio round) an icon removed from My icons while Home was closed: the save card says so
    // the check page (release/tests/tabs-check.html) runs this; the full driver is release/tests/tabs/icons/check-icons.js
    async selfTest(a) {
      const R = [], ok = (name, pass, got) => R.push({ name, pass: !!pass, got });
      // 1. the color formula equals the editor's own (global mix / shade of figure-editor.html)
      { const G = typeof window.SiliCoDrawTabs !== 'undefined' ? globalShade() : null;
        if (!G) ok('the editor\'s shade and mix found', false, 'not global');
        else { let bad = 0; const r = a.rng('iconstudio colors'); for (let i = 0; i < 300; i++) { const c = '#' + [0, 0, 0].map(() => r.int(256).toString(16).padStart(2, '0')).join(''), t = (r.int(181) - 90) / 100, c2 = '#' + [0, 0, 0].map(() => r.int(256).toString(16).padStart(2, '0')).join(''), u = r.int(101) / 100; if (G.shade(c, t) !== cShade(c, t) || G.mix(c, c2, u) !== cMix(c, c2, u)) bad++; } ok('color formula = the editor\'s shade and mix (300 cases each)', bad === 0, bad); } }
      // 2. take apart a built-in icon: parts with roles, and drawing them again at its colors gives the same colors as the icon
      const ic = a.editor.icons.ICONS.mito; let tp = null; try { tp = takeApart(a.editor, 'mito'); } catch (e) { tp = { parts: [], notes: [String(e.message)] }; }
      ok('mito taken apart into parts', tp.parts.length >= 3, tp.parts.length + ' parts; ' + tp.notes.join(' '));
      ok('mito parts have roles', tp.parts.some(p => p.fill === 'c1') && tp.parts.some(p => p.stroke === 'o'), [...new Set(tp.parts.map(p => p.fill + '/' + p.stroke))].slice(0, 8));
      // 3. a saved icon: through saveAsIcon and readIconDef, in My icons, found by its name, drawn by the editor, the drawing clean
      const I = a.editor.icons, name = 'Selftest studio icon ' + a.randomSeed().slice(0, 6);
      const rmIcon = k => { if (typeof removeUserIcon === 'function') removeUserIcon(k); else { delete I.USER[k]; I.refreshUserPalette(); I.saveUserIcons(); } };   // eslint-disable-line no-undef
      for (const k of Object.keys(I.USER)) if (/^Selftest studio icon/.test(String(I.USER[k] && I.USER[k].n || ''))) rmIcon(k);   // left by an earlier version of this test
      const d = cleanDraft({ name, c1: '#cfe3f5', c2: '#d64545', parts: [{ k: 'rect', x: -40, y: -30, w: 80, h: 60, rx: 3, fill: 'c1', stroke: 'o', sw: 2.5 }, { k: 'ellipse', x: -10, y: -10, w: 20, h: 20, fill: 'c2', stroke: 'c2:-0.3', sw: 1.2 }] }, 'selftest01');
      const svg = iconMarkup(d.parts, d.c1, d.c2);
      { const once = I.svgScrub(svg), cut = I.svgScrub.cut; ok('svgScrub removes nothing from the drawing', cut === 0 && I.svgScrub(once) === once && (once.match(/<(rect|ellipse|path)/g) || []).length === 2, { cut, len: once.length }); }
      const { key } = I.saveAsIcon(name, svg, { tags: 'selftest', colors: [d.c1, d.c2], by: KEY });
      ok('in My icons', !!I.USER[key], key);
      ok('found by its name', findKeys(a.editor, name, 3)[0] === key, findKeys(a.editor, name, 3));
      const drawn = I.ICONS[key] && I.ICONS[key].d('#ffd166', '#118ab2');
      ok('the editor recolors main and accent', /#ffd166/.test(drawn) && /#118ab2/.test(drawn) && !/#cfe3f5/.test(drawn), drawn && drawn.slice(0, 120));
      rmIcon(key); await new Promise(r => setTimeout(r, 300)); a.bus.emit('file:changed', { path: 'assets/my-icons.json', kind: 'write', by: KEY });
      ok('the test icon is taken out of My icons again', !I.USER[key] && !Object.keys(I.USER).some(k => /^Selftest studio icon/.test(String(I.USER[k].n || ''))), Object.keys(I.USER));
      // 4. a hostile draft file is read as data
      const h = cleanDraft({ name: '<img src=x onerror=alert(1)>', c1: 'url(http://x)', parts: [{ k: 'rect', x: 0, y: 0, w: 5, h: 5, fill: '"/><script>', stroke: 'javascript:1' }, { k: 'path', d: [['M', 0, 0], ['Q', 1, 1, 2, 2]] }] }, 'x0000001');
      { const m = iconMarkup(h.parts, h.c1, h.c2); ok('hostile draft cleaned', h.c1 === PAIRS[0][0] && h.parts.length === 1 && h.parts[0].fill === 'none' && h.parts[0].stroke === 'none' && /^<rect [^<>]*\/>$/.test(m) && !/script|url\(|javascript/i.test(m), m); }
      // 5. the pixels: icons taken apart and drawn again from their parts look like the icon (12 icons, 96 px)
      { const ras = svg => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 96, 96); x.drawImage(im, 0, 0, 96, 96); res(x.getImageData(0, 0, 96, 96).data); }; im.onerror = () => res(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="96" height="96">' + svg + '</svg>'); });
        const got = [];
        for (const k of ['mito', 'cell', 'neuron', 'mouse', 'flask', 'beaker', 'bacterium', 'virus', 'heart', 'leaf', 'wrench', 'key'].filter(k => I.ICONS[k])) {
          let r; try { r = takeApart(a.editor, k); } catch (e) { got.push(k + ': ' + e.message); continue; } if (r.under) { got.push(k + ': underlay'); continue; }
          const A = await ras(I.svgScrub(I.iconBody(I.ICONS[k], r.c1, r.c2))), B = await ras(iconMarkup(r.parts, r.c1, r.c2)); if (!A || !B) { got.push(k + ': no picture'); continue; }
          let sum = 0; for (let i = 0; i < A.length; i += 4) sum += (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3; got.push(k + ': ' + (sum / (A.length / 4)).toFixed(3));
        }
        ok('icons drawn again from their parts match (mean difference under 1 of 255)', got.length && got.every(x => / \d/.test(x) && parseFloat(x.split(': ')[1]) < 1), got); }
      // 5b. the day build's geometry (2026-11-27): exact point editing, splitting, turning, joins, holes, symmetry
      { const ras = svg => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 96, 96); x.drawImage(im, 0, 0, 96, 96); res(x.getImageData(0, 0, 96, 96).data); }; im.onerror = () => res(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="96" height="96">' + svg + '</svg>'); });
        const got = [];
        for (const k of ['mito', 'cell', 'neuron', 'mouse', 'flask', 'heart', 'leaf', 'key'].filter(k => I.ICONS[k])) {
          let r; try { r = takeApart(a.editor, k); } catch (e) { got.push(k + ': ' + e.message); continue; } if (r.under) { got.push(k + ': underlay'); continue; }
          const E = JSON.parse(JSON.stringify(r.parts)); E.forEach(toShape);
          const A = await ras(iconMarkup(r.parts, r.c1, r.c2)), B = await ras(iconMarkup(E, r.c1, r.c2)); if (!A || !B) { got.push(k + ': no picture'); continue; }
          let sum = 0; for (let i = 0; i < A.length; i += 4) sum += (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3; got.push(k + ': ' + (sum / (A.length / 4)).toFixed(3));
        }
        ok('Edit points on every part of 8 icons: drawn the same (mean difference under 0.5 of 255)', got.length && got.every(x => / \d/.test(x) && parseFloat(x.split(': ')[1]) < 0.5), got); }
      { const dens = p => sample(segsOf(p), 1500), dist2 = (P, Q) => P.reduce((m, q) => Math.max(m, Math.min(...Q.map(r => Math.hypot(r[0] - q[0], r[1] - q[1])))), 0);
        const e = toShape({ id: 'e', k: 'ellipse', x: -30, y: -20, w: 60, h: 40, fill: 'c1', stroke: 'o', sw: 2.5, op: 1, cap: 'round', join: 'round' }), before = dens(JSON.parse(JSON.stringify(e)));
        splitAt(e, 0, 1, 0.37); splitAt(e, 0, 3, 0.5);
        const dd = dist2(sample(segsOf(e), 40), before); ok('a point added on an outline keeps it where it was (within 0.02)', e.pts.length === 6 && dd < 0.02, [e.pts.length, +dd.toFixed(4)]);
        const q = JSON.parse(JSON.stringify(e)); for (let i = 0; i < 4; i++) affinePart(q, rotM(90, 3, -2));
        ok('four quarter turns give the same points and handles back', q.pts.every((t, i) => t.every((v, j) => Math.abs(v - e.pts[i][j]) < 1e-9)), q.pts[0]);
        const r = { id: 'r', k: 'rect', x: -10, y: -5, w: 20, h: 10, rx: 2, fill: 'c1', stroke: 'o', sw: 2.5, op: 1, cap: 'round', join: 'round' }; affinePart(r, rotM(90, 0, 0));
        ok('a quarter turn keeps a rectangle a rectangle (sides swapped)', r.k === 'rect' && Math.abs(r.w - 10) < 1e-9 && Math.abs(r.h - 20) < 1e-9 && Math.abs(r.x + 5) < 1e-9, [r.k, r.x, r.y, r.w, r.h]); }
      { const P = [{ id: 'a', k: 'ellipse', x: -30, y: -15, w: 35, h: 30, fill: 'c1', stroke: 'o', sw: 2.5, op: 1, cap: 'round', join: 'round', j: 'j1', g: 'j1' }, { id: 'b', k: 'ellipse', x: -5, y: -15, w: 35, h: 30, fill: 'c1', stroke: 'o', sw: 2.5, op: 1, cap: 'round', join: 'round', j: 'j1', g: 'j1' }];
        const m = iconMarkup(P, '#cfe3f5', '#4f6bb8'), L = m.match(/<ellipse[^>]*>/g) || [];
        ok('joined parts are drawn the library\'s way: outlined, then again without outline', L.length === 4 && /stroke=/.test(L[0]) && /stroke=/.test(L[1]) && !/stroke=/.test(L[2]) && !/stroke=/.test(L[3]), L.map(x => /stroke=/.test(x) ? 's' : 'f').join(''));
        const h = { id: 'h', k: 'shape', pts: [[-40, -40, 0], [40, -40, 0], [40, 40, 0], [-40, 40, 0]], closed: true, more: [{ pts: [[-10, -10, 0], [10, -10, 0], [10, 10, 0], [-10, 10, 0]], closed: true }], rule: 'evenodd', fill: 'c1', stroke: 'o', sw: 2.5, op: 1, cap: 'round', join: 'round' };
        const hm = iconMarkup([cleanPart(h, 0)], '#cfe3f5', '#4f6bb8'); ok('a shape with a hole: one path of two outlines, even-odd, kept through a draft read', /fill-rule="evenodd"/.test(hm) && (hm.match(/M/g) || []).length === 2, hm.slice(0, 120));
        const sy = cleanPart({ id: 's', k: 'rect', x: 10, y: -5, w: 20, h: 10, fill: 'c1', stroke: 'o', sw: 2.5, sym: 'r4' }, 0), sm = iconMarkup([sy], '#cfe3f5', '#4f6bb8');
        ok('live symmetry (4 around) is saved as 4 real outlines', (sm.match(/<(rect|path)/g) || []).length === 4 && (I.svgScrub(sm), I.svgScrub.cut === 0), (sm.match(/<(rect|path)/g) || []).length); }
      // 6. the drawing surface with pointer events (a new draft, removed again afterwards)
      // (item 57) export as a file: the SVG is clean and passes svgScrub untouched; the PNG drawn from it is transparent at its corners and has the icon's colors; safe file names
      { const E = a.editor, NM = 'Made-up <b>"vial"</b> & co/..\\x:*?|';
        const xd = cleanDraft({ name: NM, c1: '#cfe3f5', c2: '#d64545', origin: '-', parts: [{ k: 'rect', x: -30, y: -30, w: 60, h: 60, rx: 3, fill: 'c1', stroke: 'o', sw: 2.5 }, { k: 'ellipse', x: -10, y: -10, w: 20, h: 20, fill: 'c2', stroke: 'none', sw: 0 },
          { k: 'rect', x: 55, y: 55, w: 5, h: 5, fill: 'ink', stroke: 'none', sw: 0 }, { k: 'rect', x: -50, y: -50, w: 8, h: 8, fill: 'ink', stroke: 'none', sw: 0, hid: 1 }] }, 'selftestx1');
        let txt = '', err = ''; try { txt = svgFile(xd, E, 'Made-up credit <x>'); } catch (e) { err = e.message; }
        const doc = txt ? new DOMParser().parseFromString(txt, 'image/svg+xml') : null, rt = doc && doc.documentElement, all = rt ? [rt, ...rt.querySelectorAll('*')] : [];
        const okAttr = /^(xmlns|viewBox|width|height|x|y|rx|ry|cx|cy|d|fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|stroke-dasharray|fill-rule|opacity)$/;
        ok('export: the SVG parses, the box is its viewBox, the name an escaped <title>, the credit a <desc>', !!rt && rt.localName === 'svg' && !doc.getElementsByTagName('parsererror').length && rt.getAttribute('viewBox') === '-50 -50 100 100' && rt.querySelector('title').textContent === NM && /&lt;b&gt;/.test(txt) && rt.querySelector('desc').textContent === 'Credit: Made-up credit <x>', err || txt.slice(0, 300));
        ok('export: only the two shapes in the box (no parked or hidden part), plain colors, no attribute that runs, loads or belongs to the editor', all.length > 0 && rt.querySelectorAll('rect,ellipse,path').length === 2 && all.every(n => [...n.attributes].every(t => okAttr.test(t.name))) && all.filter(n => n.hasAttribute('fill')).every(n => /^(#[0-9a-f]{6}|none)$/.test(n.getAttribute('fill'))) && !/<script|\son\w+=|href|data-|\sid=/i.test(txt), all.map(n => n.localName + ':' + [...n.attributes].map(t => t.name).join(',')).join(' '));
        { const inner = rt ? [...rt.childNodes].map(n => new XMLSerializer().serializeToString(n)).join('') : ''; E.icons.svgScrub(inner); ok('export: svgScrub takes nothing out of the file', !!inner && E.icons.svgScrub.cut === 0, E.icons.svgScrub.cut); }
        let px = null; try { const b = await pngFile(txt, 32), bm = await createImageBitmap(b), c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.drawImage(bm, 0, 0); const at = (x, y) => [...g.getImageData(x, y, 1, 1).data]; px = { type: b.type, w: bm.width, corner: at(0, 0), far: at(31, 31), mid: at(16, 16), body: at(9, 9) }; } catch (e) { px = { error: String(e && e.message || e) }; }
        const near = (p, h) => p && Math.abs(p[0] - parseInt(h.slice(1, 3), 16)) <= 3 && Math.abs(p[1] - parseInt(h.slice(3, 5), 16)) <= 3 && Math.abs(p[2] - parseInt(h.slice(5, 7), 16)) <= 3 && p[3] === 255;
        ok('export: the PNG drawn from that SVG is 32 px, transparent at its corners (the parked part is not there), main and accent inside', px && px.type === 'image/png' && px.w === 32 && px.corner[3] === 0 && px.far[3] === 0 && near(px.mid, '#d64545') && near(px.body, '#cfe3f5'), px);
        const fb = [fileBase(NM), fileBase(''), fileBase(' ... '), fileBase('CON'), fileBase('Zelle α-1')];
        ok('export: file names are safe ("icon" when nothing is left)', !/[\\/:*?"<>|&]/.test(fb[0]) && !/^[.\s]/.test(fb[0]) && fb[0].length > 0 && fb[1] === 'icon' && fb[2] === 'icon' && fb[3] === 'CON icon' && fb[4] === 'Zelle α-1', fb);
        const p1 = provenance(xd, E), p2 = provenance(cleanDraft({ parts: [], origin: 'mito' }, 'selftestx2'), E), p3 = provenance(cleanDraft({ parts: [] }, 'selftestx3'), E);
        ok('export: what the dialog says of a drawing from a blank box, from a built-in icon, and of one whose start is not recorded', p1.kind === 'scratch' && !p1.credit && p2.kind === 'builtin' && /MIT License/.test(p2.line) && /SiliCoDraw/.test(p2.credit) && p3.kind === 'unknown' && !p3.credit, [p1, p2, p3].map(p => p.kind + ': ' + p.line));
      }
      if (ui && api) {
        const prev = D.id, hadPrev = D.parts.length > 0 || !!D.under, smart0 = S.smart; S.smart = false;   // the grid alone here (smart guides would pull to the pencil circle)
        await startNew(blank());
        const fire = (type, u, v, on) => { const m = ui.art.getScreenCTM(), p = new DOMPoint(u, v).matrixTransform(m); (on || ui.art).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 1, pointerType: 'mouse', isPrimary: true })); };
        const dragIt = (pts) => { fire('pointerdown', pts[0][0], pts[0][1]); for (const q of pts.slice(1)) fire('pointermove', q[0], q[1], window); const L = pts[pts.length - 1]; fire('pointerup', L[0], L[1], window); };
        setTool('rect'); dragIt([[-20, -20], [0, -5], [20, 10]]);
        const r0 = D.parts[0]; ok('rectangle by pointer (snapped)', r0 && r0.k === 'rect' && r0.w === 40 && r0.h === 30 && r0.rx === 3, r0 && [r0.w, r0.h, r0.rx]);
        setTool('pencil'); const circ = []; for (let i = 0; i <= 60; i++) { const t = i / 60 * 2 * Math.PI; circ.push([15 + 20 * Math.cos(t), 10 + 20 * Math.sin(t)]); } dragIt(circ);
        const pc = D.parts[1]; ok('pencil circle: a closed smooth shape of 6 to 14 points on the circle', pc && pc.k === 'shape' && pc.closed && pc.pts.length >= 6 && pc.pts.length <= 14 && pc.pts.every(q => q[2] && Math.abs(Math.hypot(q[0] - 15, q[1] - 10) - 20) < 1.5), pc && pc.pts.length);
        setTool('shape'); fire('pointerdown', -40, 40); fire('pointerup', -40, 40, window); fire('pointerdown', -20, 30); fire('pointermove', -20, 40, window); fire('pointerup', -20, 40, window); keyFn(new KeyboardEvent('keydown', { key: 'Enter' }), false);
        const pn = D.parts[2]; ok('pen by pointer: a click and a press-and-drag give a corner and a smooth point with handles', pn && pn.k === 'shape' && pn.pts.length === 2 && pn.pts[0][2] === 0 && pn.pts[1][2] === 2 && Math.abs(pn.pts[1][6] - 10) < 0.01 && Math.abs(pn.pts[1][4] + 10) < 0.01, pn && pn.pts);
        S.lastDown = null;
        setTool('select'); fire('pointerdown', -15, -15, ui.gParts.querySelector('[data-id="' + r0.id + '"]')); fire('pointermove', -7, -3, window); fire('pointerup', -7, -3, window);
        ok('moved by a snapped step', D.parts[0].x === -12.5 && D.parts[0].y === -7.5, [D.parts[0].x, D.parts[0].y]);
        undo(); ok('undo', D.parts[0].x === -20, D.parts[0].x); redo(); ok('redo', D.parts[0].x === -12.5, D.parts[0].x);
        S.sel = new Set(D.parts.map(p => p.id)); D.parts[0].rx = 0; D.parts[1].sw = 1.7; applyHouse();
        ok('house style', D.parts[0].rx === 3 && [2.5, 2, 1.5, 1.2].includes(D.parts[1].sw) && D.parts.some(p => p.sw === 2.5 && p.stroke === 'o'), D.parts.map(p => [p.k, p.sw, p.rx]));
        change(() => { D.c1 = '#f6d0dc'; D.c2 = '#c9527a'; }, true);
        const n = ui.gParts.querySelector('[data-id="' + r0.id + '"]'); ok('repainted by role', n && n.getAttribute('fill') === '#f6d0dc' && n.getAttribute('stroke') === shade('#f6d0dc', -0.45), n && [n.getAttribute('fill'), n.getAttribute('stroke')]);   // eslint-disable-line no-undef
        clearTimeout(S.saveTimer); S.saveTimer = 0; await S.chain;
        const me = D.id; lsSet(backupKey(me), null); try { if (await api.store.read(draftPath(me))) await api.store.remove(draftPath(me)); } catch (e) { /* none */ }
        S.smart = smart0;
        if (hadPrev) await openDraft(prev); else await startNew(blank());
      }
      return R;
    }
  });
  // for the check driver only (pure functions: no state, nothing written)
  window.SiliCoDrawIconStudio = Object.freeze({ mix: cMix, shade: cShade, col, roleTable, takeApart, pencilShape, rdp, shapeSegs, parsePath, segD, checks, houseStyle, cleanDraft, iconMarkup, fitToBox, unionBox, inkBox, segsOf, sample, segsToContours, toShape, affinePart, rotM, splitAt, copiesOf, drawList, simplifyShape, nearestSeg });   // (SiliCoDrawTabs is frozen: a global of its own)
})();
