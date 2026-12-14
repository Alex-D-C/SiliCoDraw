// The Icon studio tab: the drawing tools of the day build (2026-11-27), with the real mouse and keyboard. A step file for shot.js (Chromium):
//   node shot.js iconstudio tests/tabs/icons/check-studio.js
// Three jobs from a blank box, each step checked on the draft file the tab writes: a leaf drawn with the pen (handles, symmetry, points),
// a dish with a hole and a joined pair, and an icon of My icons opened again and saved over. Plus zoom and pan, smart guides, turning,
// copy and paste, the parts list (hide, lock), the checks (Why, Fix all), the five steps, and pictures in light, dark and at 390 px.
// Every value is made up. Returns {pass, steps: [{name, pass, got}]}; screenshots go to $OUT (studio-*.png).
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, tools) => {
  const R = [];
  try { await run(page, ctx, tools, R); } catch (e) { R.push({ name: 'the driver ran to its end', pass: false, got: String(e && e.stack || e).slice(0, 600) }); }
  return { pass: R.every(x => x.pass), failed: R.filter(x => !x.pass).map(x => x.name), steps: R };
};
async function run(page, ctx, { shot }, R) {
  const ok = (name, pass, got) => { R.push({ name, pass: !!pass, got }); };
  const DATA = process.env.DATA;
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = ms => page.waitForTimeout(ms);
  const near = (a, b, e) => Math.abs(a - b) < (e || 1e-6);
  const vb = () => ev(() => document.querySelector('svg.ics-art').getAttribute('viewBox').split(' ').map(Number));
  async function xy(u, v) {
    await ev(() => { const a = document.querySelector('svg.ics-art'), r = a.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) a.closest('.ics-board').scrollIntoView({ block: 'start' }); });
    const b = await page.locator('svg.ics-art').boundingBox(), V = await vb(); return [b.x + (u - V[0]) / V[2] * b.width, b.y + (v - V[1]) / V[3] * b.height];
  }
  async function drag(a, b, opt) { const p = await xy(a[0], a[1]), q = await xy(b[0], b[1]); if (opt && opt.alt) await page.keyboard.down('Alt'); if (opt && opt.shift) await page.keyboard.down('Shift'); await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(q[0], q[1], { steps: (opt && opt.steps) || 8 }); await page.mouse.up(); if (opt && opt.alt) await page.keyboard.up('Alt'); if (opt && opt.shift) await page.keyboard.up('Shift'); await wait(60); }
  async function click(u, v, opt) { const p = await xy(u, v); if (opt && opt.shift) await page.keyboard.down('Shift'); await page.mouse.click(p[0], p[1], opt && opt.dbl ? { clickCount: 2 } : undefined); if (opt && opt.shift) await page.keyboard.up('Shift'); await wait(50); }
  async function dbl(u, v) { const p = await xy(u, v); await page.mouse.dblclick(p[0], p[1]); await wait(80); }
  const tool = async k => { await page.click(`.ics-tools button[data-tool="${k}"]`); await wait(30); };
  const draft = () => ev(async () => { const id = localStorage.getItem('fig.tab.iconstudio.last'); return id ? SiliCoDrawTabs.store.read('assets/icon-draft-' + id + '.json', { as: 'json' }) : null; });
  const keep = async () => { await wait(900); return draft(); };
  const msgText = () => ev(() => document.querySelector('.ics-msg').textContent);
  const samp = (part) => ev(p => { const I = window.SiliCoDrawIconStudio; return I.sample(I.segsOf(p), 16); }, part);
  const sameOutline = (A, B, e) => A.length === B.length && A.every((q, i) => near(q[0], B[i][0], e || 1e-6) && near(q[1], B[i][1], e || 1e-6));

  await page.waitForSelector('svg.ics-art');
  await page.setViewportSize({ width: 1366, height: 900 });
  await ev(() => { try { localStorage.removeItem('fig.tab.iconstudio.smart'); localStorage.removeItem('fig.tab.iconstudio.steps'); } catch (e) { /* none */ } });
  await page.click('button:has-text("New blank")'); await wait(400);

  // ---- the five steps and the starting points (a blank draft opens them; the first drawn part folds them away) ----
  { const st = await ev(() => ({ steps: [...document.querySelectorAll('.ics-steps .ics-step')].map(b => b.textContent), cur: (document.querySelector('.ics-steps [aria-current=step]') || {}).textContent, start: !document.querySelector('.ics-start').hidden }));
    ok('a blank draft shows the five steps (on step 1) and the starting points', st.steps.length === 5 && /^1 /.test(st.cur || '') && st.start, st); }
  await shot('studio-blank');

  // ---- job 1: a leaf with the pen: handles, symmetry, points ----
  await tool('shape');
  await click(0, -42); await drag([-30, 0], [-30, 20], { steps: 6 }); await click(0, 42); await click(0, -42);   // the last click closes it on the first point
  let d = await keep(), leaf = d && d.parts[d.parts.length - 1];
  ok('pen: click, press and drag, click, click the first point: a closed shape of 3 points, the middle one smooth with handles (0, -20) and (0, 20)',
    leaf && leaf.k === 'shape' && leaf.closed && leaf.pts.length === 3 && leaf.pts[1][2] === 2 && near(leaf.pts[1][3], 0, 0.01) && near(leaf.pts[1][4], -20, 0.3) && near(leaf.pts[1][6], 20, 0.3), leaf && leaf.pts);
  { const st = await ev(() => ({ start: document.querySelector('.ics-start').hidden, cur: (document.querySelector('.ics-steps [aria-current=step]') || {}).textContent }));
    ok('the first part folds the starting points away and the steps move on to 3', st.start && /^3 /.test(st.cur || ''), st); }
  // select it, choose the smooth point: its handles show; drag the lower handle: the upper one turns with it and keeps its length (a smooth point)
  await tool('select'); await click(-22, 0); await wait(80);
  { const p = await xy(-30, 0); await page.mouse.click(p[0], p[1]); await wait(80); }
  const nh = await ev(() => document.querySelectorAll('.ics-art [data-h]').length);
  ok('a chosen smooth point shows its two handles', nh === 2, nh);
  await drag([-30, 20], [-38, 26], { steps: 6 }); d = await keep(); leaf = d.parts[d.parts.length - 1];
  { const q = leaf.pts[1], lin = Math.hypot(q[3], q[4]), cr = q[3] * q[6] - q[4] * q[5];
    ok('dragging a handle of a smooth point: that handle moves, the other stays in one line with it and keeps its length (20)', near(q[5], -8, 0.3) && near(q[6], 26, 0.3) && near(lin, 20, 0.05) && Math.abs(cr) < 0.5, q); }
  // Alt-drag the upper handle: it moves alone (free handles)
  { const q = leaf.pts[1]; await drag([-30 + q[3], q[4]], [-40, -12], { alt: true, steps: 6 }); }
  d = await keep(); leaf = d.parts[d.parts.length - 1];
  ok('Alt+drag of a handle breaks the pair: free handles, the other handle unchanged', leaf.pts[1][2] === 3 && near(leaf.pts[1][3], -10, 0.3) && near(leaf.pts[1][4], -12, 0.3) && near(leaf.pts[1][5], -8, 0.3) && near(leaf.pts[1][6], 26, 0.3), leaf.pts[1]);
  // double-click the outline: a point is added and the drawing does not change
  { const before = await samp(leaf), mid = await ev(p => { const I = window.SiliCoDrawIconStudio, S = I.segsOf(p), s = S[1]; const t = 0.5, u = 0.5, a = [S[0][1], S[0][2]]; return [u * u * u * a[0] + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5], u * u * u * a[1] + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6]]; }, leaf);
    await dbl(mid[0], mid[1]); d = await keep(); const l2 = d.parts[d.parts.length - 1];
    const a1 = await ev(p => { const I = window.SiliCoDrawIconStudio; return I.sample(I.segsOf(p), 400); }, leaf), a2 = await ev(p => { const I = window.SiliCoDrawIconStudio; return I.sample(I.segsOf(p), 200); }, l2);
    const dmax = a2.reduce((m, q) => Math.max(m, Math.min(...a1.map(r => Math.hypot(r[0] - q[0], r[1] - q[1])))), 0);
    ok('double-click on the outline adds a point (4 points) and the outline stays where it was (within 0.05)', l2.pts.length === 4 && dmax < 0.05, { n: l2.pts.length, dmax: +dmax.toFixed(4), before: before.length });
    leaf = l2; }
  // the kind of the chosen point (the new one): Corner; arrows move it by 0.25; Delete removes it; the toolbar's undo and redo
  await page.click('.ics-side .ics-chips button:has-text("Corner")'); d = await keep(); leaf = d.parts[d.parts.length - 1];
  ok('the side panel makes the chosen point a corner', leaf.pts[1][2] === 0 && leaf.pts[1].length === 3, leaf.pts[1]);
  const p1 = leaf.pts[1].slice(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); d = await keep(); leaf = d.parts[d.parts.length - 1];
  ok('arrow keys move the chosen point (2 × 0.25), not the whole part', near(leaf.pts[1][0], p1[0] + 0.5) && near(leaf.pts[0][0], 0), [p1, leaf.pts[1]]);
  await page.keyboard.press('Delete'); d = await keep(); leaf = d.parts[d.parts.length - 1];
  ok('Delete removes the chosen point, not the part', d.parts.length === 1 && leaf.pts.length === 3, leaf.pts.length);
  await page.click('.ics-tools [data-act="undo"]'); d = await keep(); const nU = d.parts[d.parts.length - 1].pts.length;
  await page.click('.ics-tools [data-act="redo"]'); d = await keep(); const nR = d.parts[d.parts.length - 1].pts.length;
  ok('the toolbar\'s Undo and Redo buttons', nU === 4 && nR === 3, [nU, nR]);
  // live symmetry: mirror left-right; the copy follows a change of the part; it is drawn and saved as real outlines
  await page.click('.ics-side .ics-chips button:has-text("Mirror left-right")'); await wait(100);
  { const n = await ev(() => document.querySelectorAll('.ics-art > g:nth-of-type(3) > [data-of]').length); d = await keep(); ok('symmetry: Mirror left-right draws a live copy', d.parts[0].sym === 'x' && n >= 1, [d.parts[0].sym, n]); }
  await page.keyboard.press('Shift+ArrowUp');   // the chosen points are cleared by the chip? then the part moves; either way the copy must follow
  await wait(100);
  { const m = await ev(() => { const I = window.SiliCoDrawIconStudio, L = [...document.querySelectorAll('.ics-art > g:nth-of-type(3) > path')].map(n => n.getAttribute('d')); return L; });
    d = await keep(); const p = d.parts[0], C = await ev(q => { const I = window.SiliCoDrawIconStudio; return I.copiesOf(q).map(c => I.segD(I.segsOf(c))); }, p);
    ok('… the mirrored copy follows the part\'s change (drawn = the part and its mirror)', C.length === 2 && C.every(x => m.includes(x)), { drawn: m.length }); }
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.fill('.ics-save input[aria-label="Name"]', 'Zz studio leaf');
  await page.click('.ics-side .ics-pair >> nth=8'); await wait(100);   // #f3b6b6 / #d64545, a made-up choice
  await page.click('.ics-save button:has-text("Save to My icons")'); await wait(1200);
  { const mi = JSON.parse(fs.readFileSync(path.join(DATA, 'assets', 'my-icons.json'), 'utf8')), k = Object.keys(mi.icons || mi).find(k => ((mi.icons || mi)[k].n || '') === 'Zz studio leaf'), e = k && (mi.icons || mi)[k];
    ok('saved to My icons: the mirrored copy is baked into the drawing (2 outlines)', e && (e.svg.match(/<path/g) || []).length === 2, e ? e.svg.slice(0, 200) : Object.keys(mi.icons || mi)); }
  await shot('studio-leaf');

  // ---- zoom and pan ----
  await page.click('.ics-board'); await ev(() => document.querySelector('svg.ics-art').focus());
  await page.keyboard.press('+'); let V = await vb();
  ok('+ zooms in (150%)', near(V[2], 125 / 1.5, 0.01) && /150%/.test(await ev(() => document.querySelector('.ics-zoom output').textContent)), V);
  { const p = await xy(20, 20); await page.mouse.move(p[0], p[1]); await page.keyboard.down('Control'); await page.mouse.wheel(0, -200); await page.keyboard.up('Control'); await wait(80);
    const V2 = await vb(), q = await xy(20, 20); ok('Ctrl+wheel zooms in at the pointer (the point under it stays put)', V2[2] < V[2] && Math.hypot(q[0] - p[0], q[1] - p[1]) < 2, { V2, moved: Math.hypot(q[0] - p[0], q[1] - p[1]) }); V = V2; }
  { const a = await xy(0, 0); await page.mouse.move(a[0], a[1]); await page.keyboard.down(' '); await page.mouse.down(); await page.mouse.move(a[0] + 80, a[1] + 40, { steps: 5 }); await page.mouse.up(); await page.keyboard.up(' '); await wait(60);
    const V3 = await vb(); d = await keep(); ok('Space+drag pans the view (and draws nothing)', V3[0] < V[0] && V3[1] < V[1] && near(V3[2], V[2]) && d.parts.length === 1, { V, V3, n: d.parts.length }); }
  await page.click('.ics-zoom button:has-text("Fit")'); V = await vb();
  ok('Fit shows the whole artboard again', near(V[0], -62.5) && near(V[2], 125), V);
  // zoomed in four times or more, the grid and the snap become 0.5
  await page.click('button:has-text("New blank")'); await wait(300);
  for (let i = 0; i < 4; i++) await page.keyboard.press('+');
  await tool('rect'); await drag([1.2, 1.3], [6.3, 4.6]); d = await keep();
  { const r = d.parts[0]; ok('zoomed in (≥ 400%), points snap to the 0.5 grid', r && near(r.x, 1) && near(r.y, 1.5) && near(r.w, 5.5) && near(r.h, 3) , r && [r.x, r.y, r.w, r.h]); }
  await page.keyboard.press('0');

  // ---- job 2: a dish: rectangle and ellipse, edit points exactly, turn, smart guides, join, a hole ----
  await page.click('button:has-text("New blank")'); await wait(300);
  await tool('rect'); await drag([-40, -15], [40, 25]); await tool('select');
  d = await keep(); const rect0 = d.parts[0];
  await dbl(0, 20); d = await keep();
  { const s0 = await samp(rect0), s1 = await samp(d.parts[0]); ok('double-click a rectangle: it becomes a point shape with handles, drawn exactly the same', d.parts[0].k === 'shape' && d.parts[0].pts.length === 8 && sameOutline(s0, s1, 1e-6), { k: d.parts[0].k, n: d.parts[0].pts && d.parts[0].pts.length }); }
  // turn with the round handle (Shift: 15° steps), then Turn right (90°) on a fresh rectangle that stays a rectangle
  { const b = await ev(() => { const h = document.querySelector('.ics-art [data-handle="rot"]'); return { x: +h.getAttribute('cx'), y: +h.getAttribute('cy') }; });
    const cx = 0, cy = 5, r = Math.hypot(b.x - cx, b.y - cy), a = -Math.PI / 2 + 33 * Math.PI / 180;
    await drag([b.x, b.y], [cx + r * Math.cos(a), cy + r * Math.sin(a)], { shift: true, steps: 10 }); d = await keep();
    const p = d.parts[0], ang = Math.atan2(p.pts[1][1] - p.pts[0][1], p.pts[1][0] - p.pts[0][0]) * 180 / Math.PI;
    ok('the round handle turns the part; Shift gives steps of 15° (33° → 30°)', near(ang, 30, 0.2), +ang.toFixed(3)); }
  await page.keyboard.press('Control+z'); await wait(50);
  await tool('rect'); await drag([-10, -40], [10, -30]); await page.click('.ics-side button:has-text("Turn right")'); d = await keep();
  { const r = d.parts[1]; ok('Turn right (90°) keeps a rectangle a rectangle, its sides swapped', r.k === 'rect' && near(r.w, 10) && near(r.h, 20) && near(r.x + r.w / 2, 0) && near(r.y + r.h / 2, -35), r && [r.k, r.x, r.y, r.w, r.h]); }
  // smart guides: a part drawn off the grid (Alt) offers its edge; another part dragged near it snaps to it, and a guide line shows meanwhile
  await page.keyboard.press('Delete');
  await tool('ellipse'); await drag([-27.3, -45.1], [-19.1, -37.3], { alt: true });
  await tool('rect'); await drag([10, -45], [30, -37.5]);   // 20 wide, so its middle stays far from the ellipse's middle
  await tool('select');
  // its left edge to -27.0: 0.3 from the ellipse's edge (-27.3), 0.5 from the grid (-27.5), far from every other edge and point
  { const a = await xy(15, -41), b = await xy(15 - 37, -41); await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(b[0], b[1], { steps: 8 });
    const lines = await ev(() => document.querySelectorAll('.ics-art line[stroke="#e5487a"]').length); await page.mouse.up(); await wait(60); d = await keep();
    const r = d.parts.find(p => p.k === 'rect'); ok('smart guides: the dragged edge snaps to another part\'s edge off the grid (-27.3), with a guide line while dragging', r && near(r.x, -27.3, 1e-6) && lines >= 1, { x: r && r.x, lines }); }
  // join: two overlapping ellipses become one outline (the library's way: all outlined, then all again without outline)
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
  await tool('ellipse'); await drag([-30, -15], [5, 15]); await tool('ellipse'); await drag([-5, -15], [30, 15]);
  await tool('select'); await page.keyboard.press('Control+a'); await page.click('.ics-side button:has-text("Join")'); d = await keep();
  { const dom = await ev(() => [...document.querySelectorAll('.ics-art > g:nth-of-type(3) > ellipse')].map(n => n.getAttribute('stroke') ? 's' : 'f').join(''));
    ok('Join: the two parts drawn outlined first, then again without outline (no line inside)', d.parts.every(p => p.j && p.j === d.parts[0].j) && dom === 'ssff', { dom, j: d.parts.map(p => p.j) }); }
  await page.click('.ics-side button:has-text("Unjoin")'); d = await keep(); ok('Unjoin takes them apart', d.parts.every(p => !p.j), d.parts.map(p => p.j));
  // a hole: a big shape and a small one inside it
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
  await tool('ellipse'); await drag([-40, -40], [40, 40]); await tool('ellipse'); await drag([-12.5, -12.5], [12.5, 12.5]);
  await tool('select'); await page.keyboard.press('Control+a'); await page.click('.ics-side button:has-text("Make a hole")'); d = await keep();
  ok('Make a hole: one shape of two outlines, filled even-odd, the paint of the large one', d.parts.length === 1 && d.parts[0].k === 'shape' && d.parts[0].more && d.parts[0].more.length === 1 && d.parts[0].rule === 'evenodd', d.parts.map(p => [p.k, p.more && p.more.length, p.rule]));
  { const hole = await ev(() => { const n = document.querySelector('.ics-art > g:nth-of-type(3) > path'), b = n.getBoundingClientRect(); const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return e && e.closest('[data-id],[data-of]') ? 'part' : 'hole'; });
    ok('… the middle is see-through (a click there does not reach the shape)', hole === 'hole', hole); }
  await shot('studio-hole');
  await page.click('.ics-side button:has-text("Split outlines")'); d = await keep(); ok('Split outlines gives two parts again', d.parts.length === 2 && d.parts.every(p => !p.more && !p.rule), d.parts.length);
  // copy and paste
  await page.keyboard.press('Escape'); await click(30, 0); await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v'); d = await keep();
  ok('Ctrl+C, Ctrl+V: a copy 5 units down and to the right, selected', d.parts.length === 3 && near(d.parts[2].pts[0][0], d.parts[0].pts[0][0] + 5, 1e-6), d.parts.map(p => p.pts && p.pts[0]));
  // the parts list: hide (not drawn, not saved), lock (a click passes through)
  await page.click('.ics-parts li >> nth=0 >> button:has-text("Hide")'); d = await keep();
  { const sum = await ev(() => document.querySelector('.ics-sum').textContent), svg = await ev(dd => window.SiliCoDrawIconStudio.iconMarkup(dd.parts, dd.c1, dd.c2), d);
    ok('Hide in the parts list: the part is not drawn and not saved, and the save card says so', d.parts[2].hid === 1 && (svg.match(/<path/g) || []).length === 2 && /1 hidden part/.test(sum), { hid: d.parts[2].hid, paths: (svg.match(/<path/g) || []).length, sum }); }
  await page.click('.ics-parts li >> nth=0 >> button:has-text("Show")');
  await page.click('.ics-parts li >> nth=1 >> button:has-text("Lock")'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await click(0, 0); await wait(60);
  { const sel = await ev(() => [...document.querySelectorAll('.ics-parts li')].map(li => li.getAttribute('aria-selected'))); d = await keep();
    ok('a locked part is not picked by a click on the drawing', d.parts.some(p => p.lock) && !sel.some((s, i) => s === 'true' && i === 1), { sel, lock: d.parts.map(p => p.lock) }); }

  // ---- the checks: Why, Fix all ----
  await page.click('button:has-text("New blank")'); await wait(300);
  await tool('rect'); await drag([20, 20], [35, 30]); await page.click('.ics-chips button:has-text("Square")');
  await page.fill('.ics-side input[aria-label="Line width"]', '0.6'); await page.keyboard.press('Tab'); await wait(100);
  { const c = await ev(() => [...document.querySelectorAll('.ics-checks li.warn')].map(li => li.dataset.check)); ok('the checks name a thin line, a small drawing and an off-center one', ['thin', 'size', 'center'].every(k => c.includes(k)), c); }
  await page.click('.ics-checks li[data-check="thin"] button:has-text("Why")');
  { const w = await ev(() => { const x = document.querySelector('.ics-checks li[data-check="thin"] .ics-why'); return x && !x.hidden ? x.textContent : ''; }); ok('Why shows the library\'s numbers', /2\.5, 2\.0, 1\.2 and 1\.5/.test(w), w); }
  await page.click('.ics-checks button:has-text("Fix all")'); d = await keep();
  { const c = await ev(() => [...document.querySelectorAll('.ics-checks li.warn')].map(li => li.dataset.check)); ok('Fix all fixes them in one step (no notes left), and one Ctrl+Z undoes it', c.length === 0, c); }
  await page.keyboard.press('Control+z'); await wait(50);
  { const c = await ev(() => document.querySelectorAll('.ics-checks li.warn').length); ok('… Ctrl+Z brings the notes back', c >= 3, c); }
  { const q = await ev(() => document.querySelector('.ics-quiet').textContent); ok('the quiet line under the drawing says how many checks pass', /Looks like the library: \d of \d/.test(q), q); }
  await page.click('.ics-steps button:has-text("4 Colors")'); await wait(100);
  { const f = await ev(() => document.activeElement && document.activeElement.getAttribute('aria-label')); ok('step 4 Colors takes you to the main color', f === 'Main color', f); }

  // ---- job 3: an icon of My icons (made elsewhere) opened in the studio and saved over ----
  const mk = await ev(() => { const I = SiliCoDrawTabs.editor.icons; return I.saveAsIcon('Zz made elsewhere', '<rect x="-40" y="-30" width="80" height="60" rx="3" fill="#cfe3f5" stroke="#727d87" stroke-width="2.5"/><circle cx="0" cy="0" r="12" fill="#4f6bb8"/>', { tags: 'madeup', colors: ['#cfe3f5', '#4f6bb8'] }).key; });
  if (await page.isHidden('.ics-start')) await page.click('.ics-top button[aria-controls="ics-start"]');
  await page.click('.ics-start [role=tab]:has-text("My icons")'); await wait(150);
  { const names = await ev(() => [...document.querySelectorAll('.ics-mine .ics-mi span')].map(s => s.textContent)); ok('My icons in the starting points lists the saved icons', names.includes('Zz made elsewhere') && names.includes('Zz studio leaf'), names); }
  await page.click('.ics-mi:has-text("Zz made elsewhere") button:has-text("Open in studio")'); await wait(900); d = await keep();
  ok('Open in studio: its parts, ready to Save over the same icon', d && d.savedKey === mk && d.parts.length === 2 && d.parts.some(p => p.fill === 'c1'), d && { k: d.savedKey, n: d.parts.length, fills: d.parts.map(p => p.fill) });
  await tool('select'); await click(0, 0); await page.keyboard.press('Delete');
  await page.click('.ics-save button:has-text("Save over the icon I saved")'); await wait(1200);
  { const mi = JSON.parse(fs.readFileSync(path.join(DATA, 'assets', 'my-icons.json'), 'utf8')), e = (mi.icons || mi)[mk]; ok('Save over writes the change into that icon of My icons (the circle is gone)', e && !/<circle|<ellipse/.test(e.svg) && /<rect|<path/.test(e.svg), e && e.svg.slice(0, 160)); }

  // ---- a picture to trace (made up here: a drawn circle), shown faded and locked, never saved with the icon ----
  const png = Buffer.from((await ev(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 120; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 200, 120); x.strokeStyle = '#000'; x.lineWidth = 6; x.beginPath(); x.arc(100, 60, 45, 0, 7); x.stroke(); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  if (await page.isHidden('.ics-start')) await page.click('.ics-top button[aria-controls="ics-start"]');
  await page.click('.ics-start [role=tab]:has-text("A picture to trace")');
  await page.setInputFiles('.ics-start input[type=file]', { name: 'made-up-sketch.png', mimeType: 'image/png', buffer: png }); await wait(800);
  d = await keep();
  { const im = await ev(() => { const n = document.querySelector('.ics-art > g:nth-of-type(2) > image'); return n ? { href: n.getAttribute('href').slice(0, 22), op: n.getAttribute('opacity'), pe: getComputedStyle(n).pointerEvents } : null; });
    const svg = await ev(dd => window.SiliCoDrawIconStudio.iconMarkup(dd.parts, dd.c1, dd.c2), d);
    ok('a picture to trace: shown faded under the drawing, kept in the draft, never in the icon', im && /^data:image\/png;base64/.test(im.href) && im.op === '0.3' && d.trace && /^data:image\/png/.test(d.trace) && !/image|data:/.test(svg), { im, draft: !!(d && d.trace), svg: svg.slice(0, 80) }); }
  await page.click('.ics-under button:has-text("Remove picture")'); d = await keep();
  ok('Remove picture takes it out of the draft', !d.trace && !(await ev(() => document.querySelector('.ics-art > g:nth-of-type(2) > image'))), !!d.trace);

  // ---- (round 10, ed2) long names in Start from: two lines, then an ellipsis; the full name as tooltip and accessible name; every cell as high as the others ----
  await page.click('button:has-text("New blank")'); await wait(300);
  if (await page.isHidden('.ics-start')) await page.click('.ics-top button[aria-controls="ics-start"]');
  await page.click('.ics-start [role=tab]:has-text("The library")');
  await page.fill('.ics-start input', 'junction'); await wait(400);
  { const o = await ev(() => [...document.querySelectorAll('.ics-found button.ics-ic')].map(b => { const s = b.querySelector('span'), r = b.getBoundingClientRect(), sv = b.querySelector('svg').getBoundingClientRect(), cs = getComputedStyle(s), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.15;
      return { n: s.textContent.replace(/\u00ad/g, ''), title: b.title, aria: b.getAttribute('aria-label'), h: Math.round(r.height), w: Math.round(r.width), top: Math.round(r.top), sh: s.scrollHeight, ch: s.clientHeight, lines: Math.round(s.clientHeight / lh), clamp: cs.webkitLineClamp || cs.lineClamp, svg: Math.round(sv.width), tl: (() => { const g = document.createRange(); g.selectNodeContents(s); return new Set([...g.getClientRects()].map(q => Math.round(q.top))).size; })() }; }));
    const long = o.filter(c => c.n.length > 14);
    ok('Start from: a search with long names lists icons', o.length >= 2 && long.length >= 1, o.map(c => c.n));
    ok('Start from: the full name is the tooltip and the accessible name of every cell', o.every(c => c.title === c.n && c.aria === c.n), o.filter(c => c.title !== c.n || c.aria !== c.n));
    ok('Start from: every name has room for two lines and no more, so the cells keep one height', o.every(c => c.lines === 2) && new Set(o.map(c => c.h)).size === 1, o.map(c => [c.n, c.lines, c.h]));
    ok('Start from: a long name wraps onto a second line (it was cut on one), clamped at two with an ellipsis', long.every(c => String(c.clamp) === '2' && c.tl >= 2), long);
    ok('Start from: the thumbnails and the cells keep their size (30 px drawing, 64 px cell)', o.every(c => c.svg === 30 && c.w === 64), o.map(c => [c.svg, c.w]));
    const rows = [...new Set(o.map(c => c.top))]; ok('Start from: the cells of a row line up (one top per row)', rows.length <= Math.ceil(o.length / 2), rows); }
  await shot('studio-start-long-names');

  // ---- pictures: light, dark, 390 px ----
  await page.click('button:has-text("New blank")'); await wait(300);
  if (await page.isHidden('.ics-start')) await page.click('.ics-top button[aria-controls="ics-start"]');
  await page.click('.ics-start [role=tab]:has-text("The library")');
  await page.fill('.ics-start input', 'mitochondria'); await wait(300); await page.click('.ics-found button >> nth=0'); await page.click('button:has-text("Start from it, as parts")'); await wait(900);
  await tool('select'); await dbl(0, -30); await wait(100); await click(0, -30); await wait(100);
  await shot('studio-mito-light');
  await ev(() => fig.prefs({ theme: 'dark' })); await wait(300); await shot('studio-mito-dark');
  await page.setViewportSize({ width: 390, height: 844 }); await wait(400);
  { const o = await ev(() => { const m = document.getElementById('hmMain') || document.scrollingElement; return { sw: m.scrollWidth, cw: m.clientWidth, art: document.querySelector('svg.ics-art').getBoundingClientRect().width }; });
    ok('390 px: no sideways scroll, the drawing area fills the width', o.sw <= o.cw + 1 && o.art > 300, o); }
  await shot('studio-phone');
  { const o = await ev(async () => { const m = document.getElementById('hmMain') || document.scrollingElement; m.scrollTop = m.scrollHeight; await new Promise(r => setTimeout(r, 200)); const r = document.querySelector('svg.ics-art').getBoundingClientRect(), mt = m === document.scrollingElement ? 0 : m.getBoundingClientRect().top; const o = { top: Math.round(r.top - mt), bottom: Math.round(r.bottom), h: innerHeight, w: Math.round(r.width), scrolled: m.scrollTop }; m.scrollTop = 0; return o; });
    ok('390 px: scrolled down to the controls, the whole board stays at the top and fits in about half the screen (Alex chose B, 2026-12-08)', o.scrolled > 100 && o.top >= -1 && o.top < 30 && o.bottom <= o.h * 0.62 && o.w > 300, o); }
  await ev(() => fig.prefs({ theme: 'light' })); await page.setViewportSize({ width: 1366, height: 900 }); await wait(200);
}
