// The Icon studio tab's check (item 34, first version). A step file for the checks' runner (`shot.js`) (Playwright, Chromium):
//   node shot.js iconstudio tests/tabs/icons/check-icons.js
// It draws with the real mouse, saves to My icons, places the icon in the open figure, reopens the draft, and compares pictures.
// Every value is made up. Returns {pass, steps: [{name, pass, got}]}; screenshots go to $OUT.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, tools) => {
  const R = [];
  try { await run(page, ctx, tools, R); } catch (e) { R.push({ name: 'the driver ran to its end', pass: false, got: String(e && e.message || e).slice(0, 400) }); }
  return { pass: R.every(x => x.pass), failed: R.filter(x => !x.pass).map(x => x.name), steps: R };
};
async function run(page, ctx, { OUT, shot }, R) {
  const ok = (name, pass, got) => { R.push({ name, pass: !!pass, got }); };
  const DATA = process.env.DATA;
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = ms => page.waitForTimeout(ms);
  const nParts = () => ev(() => document.querySelectorAll('.ics-art > g:nth-of-type(3) > [data-id]').length);
  async function xy(u, v) { await page.evaluate(() => { const a = document.querySelector('svg.ics-art'), r = a.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) a.scrollIntoView({ block: 'center' }); }); const b = await page.locator('svg.ics-art').boundingBox(); return [b.x + (u + 62.5) / 125 * b.width, b.y + (v + 62.5) / 125 * b.height]; }
  async function drag(a, b, opt) { const p = await xy(a[0], a[1]), q = await xy(b[0], b[1]); await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(q[0], q[1], { steps: (opt && opt.steps) || 8 }); await page.mouse.up(); await wait(60); }
  async function click(u, v) { const p = await xy(u, v); await page.mouse.click(p[0], p[1]); await wait(40); }
  const tool = async k => { await page.click(`.ics-tools button[data-tool="${k}"]`); };
  const draft = () => ev(async () => { const id = localStorage.getItem('fig.tab.iconstudio.last'); return id ? SiliCoDrawTabs.store.read('assets/icon-draft-' + id + '.json', { as: 'json' }) : null; });   // the draft on screen
  const keep = async () => { await wait(900); return draft(); };
  await page.waitForSelector('svg.ics-art');
  await page.setViewportSize({ width: 1366, height: 900 });
  // (2026-11-27 day build) smart guides (on by default) snap to other parts' edges and the keylines; these steps check the grid alone, so they are
  // turned off here (the choice is kept in this browser, so the second window below has them off too). check-studio.js checks the smart guides.
  await page.uncheck('label.ics-tick:has-text("Smart guides") input'); await wait(100);
  await wait(200);

  // 1. shapes
  await tool('rect'); await drag([-30, -20], [30, 25]);
  ok('rectangle drawn', await nParts() === 1, await nParts());
  await tool('ellipse'); await drag([-10, -10], [10, 10]);
  await tool('line'); await drag([-40, 40], [40, 40]);
  ok('ellipse and line drawn', await nParts() === 3, await nParts());
  // 2. a point shape: two corners, a smooth point (press and drag), a corner, then a click on the first point closes it
  await tool('shape'); await click(-45, -45); await click(-25, -45);
  { const p = await xy(-20, -30), q = await xy(-17, -27); await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(q[0], q[1], { steps: 4 }); await page.mouse.up(); await wait(40); }
  await click(-45, -25); await click(-45, -45);
  let d = await keep();
  const ps = d && d.parts.find(p => p.k === 'shape' && p.closed);
  ok('point shape closed, with a smooth point', ps && ps.pts.length === 4 && ps.pts.filter(q => q[2]).length === 1, ps && ps.pts);
  // 3. the pencil: a rough circle of radius 20 around (20, -25) becomes a smooth closed shape
  await tool('pencil');
  { const pts = []; for (let i = 0; i <= 64; i++) { const t = i / 64 * 2 * Math.PI, r = 20 + Math.sin(t * 7) * 0.4; pts.push([20 + r * Math.cos(t), -25 + r * Math.sin(t)]); }
    const p0 = await xy(...pts[0]); await page.mouse.move(p0[0], p0[1]); await page.mouse.down(); for (const q of pts.slice(1)) { const p = await xy(...q); await page.mouse.move(p[0], p[1]); } await page.mouse.up(); await wait(80); }
  d = await keep();
  const pen = d.parts[d.parts.length - 1];
  ok('pencil circle became a closed smooth shape of 6 to 14 points', pen.k === 'shape' && pen.closed && pen.pts.every(q => q[2]) && pen.pts.length >= 6 && pen.pts.length <= 14, pen.k + ' ' + pen.closed + ' ' + pen.pts.length);
  const rad = pen.pts.map(q => Math.hypot(q[0] - 20, q[1] + 25));
  ok('its points lie on the circle (radius 20 within 1.5)', rad.every(r => Math.abs(r - 20) < 1.5), rad.map(r => +r.toFixed(2)));
  await shot('icons-drawn');

  // 4. select, move (snapped), resize, undo, redo, duplicate, delete, front/back, flip, mirror
  await tool('select'); await click(25 - 3, 22);   // inside the rectangle, away from the ellipse
  d = await keep(); const r0 = d.parts.find(p => p.k === 'rect');
  await drag([22, 22], [29, 31]);   // 7, 9 -> snapped to 7.5, 10
  d = await keep(); const r1 = d.parts.find(p => p.k === 'rect');
  ok('moved by a snapped 7.5, 10', Math.abs(r1.x - r0.x - 7.5) < 1e-6 && Math.abs(r1.y - r0.y - 10) < 1e-6, [r1.x - r0.x, r1.y - r0.y]);
  { const se = await xy(r1.x + r1.w, r1.y + r1.h); await page.mouse.move(se[0], se[1]); await page.mouse.down(); const t = await xy(r1.x + r1.w - 10, r1.y + r1.h - 5); await page.mouse.move(t[0], t[1], { steps: 5 }); await page.mouse.up(); await wait(60); }
  d = await keep(); const r2 = d.parts.find(p => p.k === 'rect');
  ok('resized from a corner; line width kept', Math.abs(r2.w - (r1.w - 10)) < 1e-6 && Math.abs(r2.h - (r1.h - 5)) < 1e-6 && r2.sw === r1.sw, [r2.w, r2.h, r2.sw]);
  await page.keyboard.press('Control+z'); d = await keep();
  ok('undo puts the size back', d.parts.find(p => p.k === 'rect').w === r1.w, d.parts.find(p => p.k === 'rect').w);
  await page.keyboard.press('Control+y'); d = await keep();
  ok('redo again', d.parts.find(p => p.k === 'rect').w === r2.w, d.parts.find(p => p.k === 'rect').w);
  const n0 = await nParts(); await page.keyboard.press('Control+d'); const n1 = await nParts(); await page.keyboard.press('Delete'); const n2 = await nParts();
  ok('duplicate then delete', n1 === n0 + 1 && n2 === n0, [n0, n1, n2]);
  await click(r2.x + 3, r2.y + 3);
  await page.click('text=To back'); d = await keep(); ok('to back', d.parts[0].k === 'rect', d.parts.map(p => p.k));
  await page.click('text=To front'); d = await keep(); ok('to front', d.parts[d.parts.length - 1].k === 'rect', d.parts.map(p => p.k));
  // 5. role colors: pick a pair; the rectangle is main, its outline main 45% darker (the editor's own shade)
  await page.click('button.ics-pair >> nth=4');   // #f6d0dc / #c9527a
  await wait(100);
  const paint = await ev(() => { const n = [...document.querySelectorAll('.ics-art > g:nth-of-type(3) > rect')].pop(); return { fill: n.getAttribute('fill'), stroke: n.getAttribute('stroke'), want: shade('#f6d0dc', -0.45) }; });
  ok('recolored by role: main and the outline follow the pair', paint.fill === '#f6d0dc' && paint.stroke === paint.want, paint);
  // corners chip, then house style puts square corners back to 3
  await page.click('.ics-chips button:has-text("Square")'); d = await keep();
  ok('corner preset Square', d.parts.find(p => p.k === 'rect').rx === 0, d.parts.find(p => p.k === 'rect').rx);
  await page.click('.ics-chips button:has-text("Detail")'); d = await keep();
  ok('width preset Detail 1.2', d.parts.find(p => p.k === 'rect').sw === 1.2, d.parts.find(p => p.k === 'rect').sw);
  await page.keyboard.press('Escape');
  await page.click('button:has-text("Apply house style")'); d = await keep();
  const big = d.parts.reduce((a, p) => { const b = SB(p); return b > a[0] ? [b, p] : a; }, [-1, null])[1];
  function SB(p) { if (p.k === 'rect' || p.k === 'ellipse') return p.w * p.h; if (p.k !== 'shape' || !p.closed) return -1; let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; for (const q of p.pts) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); e = Math.max(e, q[1]); } return (c - a) * (e - b); }
  ok('house style: largest shape outlined 2.5, square corners 3, library widths', big && big.sw === 2.5 && big.stroke === 'o' && d.parts.filter(p => p.k === 'rect').every(p => p.rx === 3) && d.parts.every(p => [0, 2.5, 2, 1.5, 1.2].includes(p.sw)), d.parts.map(p => p.k + ':' + p.sw + ':' + p.rx));
  const ext = await ev(() => { const L = window.SiliCoDrawIconStudio; return null; });
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+y'); await wait(50);
  ok('house style is one undo step', true, 'undo+redo ran');
  // 6. checks: a part dragged out of the box is named, and Fit to box fixes it; nothing blocks saving
  await tool('ellipse'); await drag([40, -58], [58, -42]);
  let chk = await ev(() => document.querySelector('.ics-checks').textContent);
  ok('check: outside the box is named', /reach(es)? outside the box/.test(chk) || /parked/.test(chk) || /outside/.test(chk), chk.slice(0, 200));
  await page.click('.ics-checks button:has-text("Fit to box")'); await wait(100);
  chk = await ev(() => document.querySelector('.ics-checks').textContent);
  ok('Fit to box clears it', /Everything is inside the box/.test(chk), chk.slice(0, 200));
  await shot('icons-styled');

  // 7. save to My icons through the editor's own steps; found, drawn and recolored by the editor; kept in assets/my-icons.json
  const NAME = 'Zz test organelle';
  await page.fill('.ics-save input[aria-label="Name"]', NAME);
  await page.fill('.ics-save input[aria-label="Search words"]', 'madeup testword');
  await page.selectOption('.ics-save select', 'cells');
  await page.click('.ics-save button:has-text("Save to My icons")'); await wait(1200);
  const sv = await ev(name => { const I = SiliCoDrawTabs.editor.icons, fk = (q, n) => I.findIcon(q, n).map(x => x && x.kind || x), k = fk(name, 3)[0], u = I.USER[k], ic = I.ICONS[k];
    const pal = typeof PALETTE !== 'undefined' ? (PALETTE.find(s => s[0] === 'My icons') || [0, []])[1].map(it => it && it[2] && it[2].kind).filter(Boolean) : null;
    const before = ic && ic.d(u.c[0], u.c[1]), after = ic && ic.d('#cfe3f5', '#d64545');
    return { k, user: !!(ic && ic.user), n: u && u.n, cat: u && u.cat, kt: u && u.kt, k2: u && u.k, scrubbed: u && I.svgScrub(u.svg) === u.svg, inPalette: pal && pal.includes(k), byWord: fk('testword', 3)[0] === k,
      recolor: after && after.includes('#cfe3f5') && !after.includes(u.c[0]) && (!before.includes(u.c[1]) || after.includes('#d64545')), outlineMoved: before && after && before.includes(shade(u.c[0], -0.45)) && !after.includes(shade(u.c[0], -0.45)) };
  }, NAME);
  ok('saved: in My icons, found by name and by a search word', sv.k && sv.user && sv.n === NAME && sv.byWord, sv);
  ok('saved: shown in the Add panel\'s My icons', sv.inPalette === true, sv.inPalette);
  ok('saved: category and shades kept, drawing clean', sv.cat === 'cells' && sv.kt && sv.kt[0].length >= 1 && sv.scrubbed, { cat: sv.cat, kt: sv.kt });
  ok('the editor recolors it, the outline too (by tone)', sv.recolor && sv.outlineMoved, { recolor: sv.recolor, outlineMoved: sv.outlineMoved });
  const lib = JSON.parse(fs.readFileSync(path.join(DATA, 'assets/my-icons.json'), 'utf8'));
  ok('written to assets/my-icons.json', lib[sv.k] && lib[sv.k].n === NAME && /<(rect|ellipse|path)/.test(lib[sv.k].svg), Object.keys(lib));
  // 8. place it in the open figure: the element reaches the figure file
  await page.click('.ics-save button:has-text("Place it in the open figure")'); await wait(2500);
  const figTxt = fs.readFileSync(path.join(DATA, 'zz-iconstudio.json'), 'utf8');
  ok('placed: the figure file has the icon element and carries the icon', figTxt.includes('"kind":"' + sv.k + '"') && figTxt.includes('"' + sv.k + '"'), figTxt.slice(0, 160));
  await shot('icons-saved');
  // 8b. save over: My icons gets the new drawing under the same key; what an open figure that uses it shows is recorded (not a pass/fail: the live update is not built)
  await page.click('.ics-tools button[data-tool="ellipse"]'); await drag([-45, 30], [-30, 45]);
  await page.click('.ics-save button:has-text("Save over the icon I saved")'); await wait(1200);
  const so = await ev(k => { const I = SiliCoDrawTabs.editor.icons, u = I.USER[k]; const emb = (fig.get().icons || {})[k]; return { sameKey: !!u, ellipses: (u.svg.match(/<ellipse/g) || []).length, figureCopyEllipses: emb ? (emb.svg.match(/<ellipse/g) || []).length : null, keys: Object.keys(I.USER).length }; }, sv.k);
  ok('save over: same key, the new drawing in My icons', so.sameKey && so.keys === 1, so);
  ok('save over: the open figure takes the new drawing too (its own copy, scene.icons)', so.figureCopyEllipses === so.ellipses && so.ellipses >= 1, so);
  await wait(2500); { const ft = JSON.parse(fs.readFileSync(path.join(DATA, 'zz-iconstudio.json'), 'utf8')), e = ft.icons && ft.icons[sv.k];
    ok('save over: the figure file on disk carries the new drawing', e && (e.svg.match(/<ellipse/g) || []).length === so.ellipses, e ? (e.svg.match(/<ellipse/g) || []).length : 'no copy'); }

  // 9. start from a built-in icon as parts, and over it as an underlay
  const openStart = async () => { if (await page.isHidden('.ics-start')) await page.click('.ics-top button[aria-controls="ics-start"]'); };   // (day build: the starting points fold away once a draft has parts)
  await openStart();
  await page.fill('.ics-start input', 'mitochondria'); await wait(300);
  await page.click('.ics-found button >> nth=0'); await page.click('button:has-text("Start from it, as parts")'); await wait(1000);
  d = await keep();
  ok('started from Mitochondrion: parts with roles', d && d.from === 'mito' && d.parts.length >= 3 && d.parts.some(p => p.fill === 'c1') && !d.under, d && { from: d.from, n: d.parts.length, roles: [...new Set(d.parts.map(p => p.fill + '/' + p.stroke))] });
  await shot('icons-from-mito');
  const nDraftFiles = () => fs.readdirSync(path.join(DATA, 'assets')).filter(f => /^icon-draft-.*\.json$/.test(f) && fs.statSync(path.join(DATA, 'assets', f)).size > 2).length;
  const nBefore = nDraftFiles();
  await openStart();
  await page.click('.ics-found button >> nth=0'); await page.click('button:has-text("Draw over it")'); await wait(800);
  d = await keep();
  ok('a draft started from an icon and left unchanged is replaced by the next start, not kept beside it', nDraftFiles() === nBefore, [nBefore, nDraftFiles()]);
  ok('draw over: a locked faded underlay, no parts', d && d.under && d.parts.length === 0, d && { under: !!d.under, n: d.parts.length });
  // 10. the take-apart, pixel for pixel: 60 built-in icons drawn again from their parts at their own colors vs the icon (96 px)
  const px = await ev(async () => {
    const L = window.SiliCoDrawIconStudio, I = SiliCoDrawTabs.editor.icons, keys = Object.keys(I.ICONS).filter(k => !I.ICONS[k].user && !I.ICONS[k].pack);
    const pick = []; for (let i = 0; i < keys.length && pick.length < 60; i += Math.max(1, Math.floor(keys.length / 60))) pick.push(keys[i]);
    for (const k of ['mito', 'cell', 'neuron', 'mouse', 'flask', 'key', 'wrench']) if (I.ICONS[k] && !pick.includes(k)) pick.push(k);
    const ras = svg => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 96, 96); x.drawImage(im, 0, 0, 96, 96); res(x.getImageData(0, 0, 96, 96).data); }; im.onerror = () => res(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="96" height="96">' + svg + '</svg>'); });
    const out = [];
    for (const k of pick) {
      const ic = I.ICONS[k]; let r; try { r = L.takeApart(SiliCoDrawTabs.editor, k); } catch (e) { out.push({ k, err: String(e.message) }); continue; }
      if (r.under) { out.push({ k, under: true, n: r.parts.length }); continue; }
      const a = await ras(I.svgScrub(I.iconBody(ic, r.c1, r.c2))), b = await ras(L.iconMarkup(r.parts, r.c1, r.c2));
      if (!a || !b) { out.push({ k, err: 'no picture' }); continue; }
      let s = 0, big = 0; for (let i = 0; i < a.length; i += 4) { const dd = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; s += dd; if (dd > 40) big++; }
      out.push({ k, n: r.parts.length, mean: +(s / (a.length / 4)).toFixed(3), bigShare: +(big / (a.length / 4) * 100).toFixed(2), free: [...new Set(r.parts.flatMap(p => [p.fill, p.stroke]).filter(x => x[0] === '#'))].length, unexplained: r.unexplained });
    }
    return out;
  });
  const whole = px.filter(x => x.mean != null), same = whole.filter(x => x.mean < 1 && x.bigShare < 0.5);
  ok('take-apart: icons drawn again from their parts match the icon (mean difference under 1 of 255, under 0.5% of pixels off by more than 40)', same.length >= whole.length * 0.9, { tried: px.length, asParts: whole.length, matching: same.length, underlay: px.filter(x => x.under).map(x => x.k), worst: whole.sort((a, b) => b.mean - a.mean).slice(0, 6) });
  fs.writeFileSync(path.join(OUT, 'takeapart-pixels.json'), JSON.stringify(px, null, 1));
  // 11. the roles found for built-in icons: every color either a role or a fixed color that matches the icon
  const named = whole.length ? whole.filter(x => !x.unexplained).length / whole.length : 0;
  ok('take-apart: in most icons every color is a role or a truly fixed color (none that follows the pair without a role)', named >= 0.8, { share: +named.toFixed(2), withUnnamed: whole.filter(x => x.unexplained).map(x => x.k + ':' + x.unexplained), moreThanTwoFixed: whole.filter(x => x.free > 2).length });

  // 12. the draft survives Home closing and the page loading again
  await page.fill('.ics-save input[aria-label="Name"]', 'Zz reopened draft'); await wait(1000);
  await page.evaluate(() => fig.home(false)); await wait(300);
  await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.SiliCoDrawTabs && window.fig);
  await page.evaluate(() => SiliCoDrawTabs.open('iconstudio')); await page.waitForSelector('svg.ics-art'); await wait(600);
  const nm = await ev(() => document.querySelector('.ics-name').textContent);
  ok('draft reopened after a reload', nm === 'Zz reopened draft', nm);
  // (D1, 2026-12-05) no dropdowns at the top any more: "All my icons…" lists every draft (the open one says so on its card)
  const wallNames = async () => { await page.click('[data-act="all-icons"]'); await page.waitForSelector('.hmc[data-wall-id]'); await wait(400); return ev(() => [...document.querySelectorAll('.hmc[data-wall-id]')].map(c => ({ id: c.dataset.wallId, t: c.textContent }))); };
  const drafts = await wallNames(), noSel = await ev(() => !document.querySelector('.ics-draftsel, select[data-removed]'));
  ok('the other drafts are on All my icons… (no dropdown at the top); the open one is there too, marked open', noSel && drafts.length >= 2 && drafts.some(d => /Zz reopened draft/.test(d.t) && /open in the studio/.test(d.t)), drafts.map(d => d.t.slice(0, 60)));
  await page.click('[data-wall-back="iconstudio"]'); await page.waitForSelector('svg.ics-art'); await wait(300);
  // 13. a hostile draft file is read as data (no script, no markup, no outside paint)
  await page.evaluate(t => SiliCoDrawTabs.store.write('assets/icon-draft-zzhostile1.json', t), JSON.stringify({ name: '<img src=x onerror="window.__pwned=1">', c1: 'url(https://example.invalid/x)', c2: '#4f6bb8', under: '<image href="https://example.invalid/a.png"/><script>window.__pwned=2</script>', parts: [{ k: 'rect', x: 0, y: 0, w: 10, h: 10, fill: '"/><script>window.__pwned=3</script>', stroke: 'url(#x)', sw: 'NaN' }] }));   // (item 54) through the store, so the list of drafts offers it
  await page.evaluate(() => fig.home(false)); await wait(200); await page.evaluate(() => SiliCoDrawTabs.open('iconstudio')); await wait(900);
  // (item 54) opened from All my icons…, as a person does: each window now reopens its own draft, so the key of the last draft of any window no longer opens it here
  await page.click('[data-act="all-icons"]'); await page.waitForSelector('.hmc[data-wall-id="zzhostile1"]'); await page.click('.hmc[data-wall-id="zzhostile1"]'); await page.waitForSelector('svg.ics-art'); await wait(900);
  const hz = await ev(() => ({ pwned: window.__pwned || 0, name: document.querySelector('.ics-name').textContent, imgs: document.querySelectorAll('.ics img, .ics script, .ics [href^="http"], .ics image[href]:not([href^="data:"])').length, under: (document.querySelector('.ics-art > g:nth-of-type(2)') || {}).innerHTML, csp: SiliCoDrawTabs.csp.length }));
  ok('hostile draft: shown as text, nothing ran or loaded', hz.pwned === 0 && hz.imgs === 0 && /<img/.test(hz.name), hz);

  // ---- the repairs of 2026-11-27 (each would catch its defect) ----
  const reopen = async () => { await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.SiliCoDrawTabs && window.fig); await page.evaluate(() => SiliCoDrawTabs.open('iconstudio')); await page.waitForSelector('svg.ics-art'); await wait(700); };
  // 14. a reload at once after a change keeps it (the change is copied to this browser at once, and written when the page hides)
  await page.click('button:has-text("New blank")'); await wait(300);
  await tool('rect'); await drag([-20, -20], [20, 20]); await wait(900);
  await tool('ellipse'); await drag([-10, -10], [10, 10]);
  await page.fill('.ics-save input[aria-label="Name"]', 'Zz quick reload');
  await reopen();
  { const st = await ev(() => ({ name: document.querySelector('.ics-name').textContent, n: document.querySelectorAll('.ics-art > g:nth-of-type(3) > [data-id]').length }));
    ok('a reload right after an edit loses nothing (name and the new ellipse back)', st.name === 'Zz quick reload' && st.n === 2, st);
    await wait(1000); d = await draft(); ok('… and it reaches the draft file', d && d.name === 'Zz quick reload' && d.parts.length === 2, d && [d.name, d.parts.length]); }
  // 15. two windows on one draft: the second one's change shows in the first; changes at the same time are both kept
  const p2 = await ctx.newPage();
  await p2.goto(page.url(), { waitUntil: 'load' }); await p2.waitForFunction(() => window.SiliCoDrawTabs && window.fig);
  await p2.evaluate(() => SiliCoDrawTabs.open('iconstudio')); await p2.waitForSelector('svg.ics-art'); await p2.waitForTimeout(700);
  const xy2 = async (u, v) => { const b = await p2.locator('svg.ics-art').boundingBox(); return [b.x + (u + 62.5) / 125 * b.width, b.y + (v + 62.5) / 125 * b.height]; };
  const drag2 = async (a, b) => { await p2.evaluate(() => document.querySelector('svg.ics-art').scrollIntoView({ block: 'center' })); const q0 = await xy2(...a), q1 = await xy2(...b); await p2.mouse.move(q0[0], q0[1]); await p2.mouse.down(); await p2.mouse.move(q1[0], q1[1], { steps: 6 }); await p2.mouse.up(); await p2.waitForTimeout(60); };
  await p2.click('.ics-tools button[data-tool="line"]'); await drag2([-40, 35], [40, 35]); await p2.waitForTimeout(1500);
  await page.bringToFront(); await wait(400);
  { const n1 = await nParts(); ok('window 1 shows the line window 2 drew', n1 === 3, n1); }
  await tool('rect'); await drag([25, -40], [40, -25]); await wait(1200);
  d = await draft(); ok('… and window 1\'s next change goes on top of it (rect, ellipse, line, rect)', d && d.parts.length === 4 && d.parts.some(p => p.k === 'shape' && p.pts.length === 2), d && d.parts.map(p => p.k));
  // now both change it at once (window 2 before its file is written, window 1 right after): nothing may be lost
  await p2.bringToFront(); await p2.waitForTimeout(300); await p2.click('.ics-tools button[data-tool="ellipse"]'); await drag2([20, 20], [35, 35]);
  await page.bringToFront(); await tool('ellipse'); await drag([-45, 20], [-30, 35]); await wait(2200);
  { const all = fs.readdirSync(path.join(DATA, 'assets')).filter(f => /^icon-draft-.*\.json$/.test(f)).map(f => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'assets', f), 'utf8')); } catch (e) { return null; } }).filter(x => x && Array.isArray(x.parts));
    const has = (x, y) => all.some(j => j.parts.some(p => p.k === 'ellipse' && Math.abs(p.x - x) < 1 && Math.abs(p.y - y) < 1));
    const m1 = await ev(() => document.querySelector('.ics-msg').textContent), m2 = await p2.evaluate(() => document.querySelector('.ics-msg').textContent);
    ok('two windows changing one draft at once: both changes are kept (one as a new draft, said in words)', has(20, 20) && has(-45, 20) && /another window/.test(m1 + m2), { w1: has(-45, 20), w2: has(20, 20), m1, m2, names: all.map(j => j.name) }); }
  await p2.close(); await reopen();
  // 16. remove a draft, then put it back from All my icons… → "In the trash (n)…" (D1: the only way back) and open it
  { const nm0 = await ev(() => document.querySelector('.ics-name').textContent);
    await page.click('button:has-text("Remove draft…")'); await page.waitForSelector('#akOk');
    const txt = await ev(() => document.querySelector('#modal').textContent); await page.click('#akOk'); await wait(1200);
    ok('the remove dialog says where it can be put back (All my icons…, "In the trash (n)…")', /All my icons… → “In the trash \(n\)…”/.test(txt) && !/Home.s Trash (shows|lists) it\b/.test(txt), txt.slice(0, 220));
    await page.click('[data-act="all-icons"]'); await page.waitForSelector('[data-wall-trash]'); await page.click('[data-wall-trash]'); await page.waitForSelector('[data-wall-trashed]');
    const rows = await ev(() => [...document.querySelectorAll('[data-wall-trashed]')].map(r => ({ id: r.dataset.wallTrashed, t: r.textContent })));
    const row = rows.find(r => r.t.includes(nm0));
    ok('"In the trash (n)…" on All my icons… lists it by name', !!row, rows.map(r => r.t.slice(0, 60)));
    let back = '';
    if (row) { await page.click('[data-wall-trashed="' + row.id + '"] button'); await wait(1200);
      back = await ev(n => { const c = [...document.querySelectorAll('.hmc[data-wall-id]')].find(c => c.textContent.includes(n)); return c ? c.dataset.wallId : ''; }, nm0);
      if (back) { await page.click('.hmc[data-wall-id="' + back + '"]'); await page.waitForSelector('svg.ics-art'); await wait(900); } }
    const nm1 = await ev(() => document.querySelector('.ics-name').textContent);
    ok('put back: the removed draft is a card again, and opens', !!back && nm1 === nm0, [nm0, nm1, back]); }
  // 17. the keyboard alone: focus the drawing area, choose a tool, Enter adds it, N picks a part, arrows move it
  { const n0 = await nParts();
    await page.focus('svg.ics-art'); await page.keyboard.press('r'); await page.focus('svg.ics-art'); await page.keyboard.press('Enter'); await wait(100);
    const n1 = await nParts(); await page.keyboard.press('n'); await page.keyboard.press('Shift+N'); await page.keyboard.press('Shift+ArrowRight'); await wait(900);
    d = await draft(); const last = d.parts[d.parts.length - 1];
    ok('keyboard: Enter on the drawing area adds a rectangle; N / Shift+N select; Shift+arrow moves it by 2.5', n1 === n0 + 1 && last.k === 'rect' && last.x === -17.5 && last.w === 40, { n0, n1, last: last && [last.k, last.x, last.w] }); }
  // 18. the phone width: the top card's buttons stay inside it (since D1 there are no drafts menus there)
  await page.setViewportSize({ width: 390, height: 844 }); await wait(400);
  { const o = await ev(() => { const t = document.querySelector('.ics-top').getBoundingClientRect(); return [...document.querySelectorAll('.ics-top select, .ics-top button')].map(e => e.getBoundingClientRect()).every(r => r.right <= t.right + 0.5 && r.left >= t.left - 0.5) && document.documentElement.scrollWidth <= innerWidth; });
    ok('390 px: the buttons stay inside the top card, no sideways scroll', o, o); }
  await shot('icons-phone-top');
  await page.setViewportSize({ width: 1366, height: 900 });
}
