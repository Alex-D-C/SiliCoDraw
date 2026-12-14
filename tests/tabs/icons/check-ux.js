// Icon studio: the usability round of 2026-11-27 (findings 8, 9 and 18 of my usability notes (not published)), then one made-up job end
// to end: a simple two-color icon drawn with the pen from a blank box, the checks' fixes, saved to My icons, placed, changed, saved over.
// A steps file for shot.js, at the tester's screen size, on a fresh figures folder:
//   rm -rf iconstudio/data; W=1366 H=768 node shot.js iconstudio tests/tabs/icons/check-ux.js
// Real mouse and keys. Each step names what it covers and fails without its fix. Made-up names only.
module.exports = async (page, ctx, { shot }) => {
  const R = [], ok = (name, pass, got) => { R.push({ name, pass: !!pass, got }); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = ms => page.waitForTimeout(ms);
  const vb = () => ev(() => document.querySelector('svg.ics-art').getAttribute('viewBox').split(' ').map(Number));
  const toScreen = async (u, v) => { const b = await page.locator('svg.ics-art').boundingBox(), V = await vb(); return [b.x + (u - V[0]) / V[2] * b.width, b.y + (v - V[1]) / V[3] * b.height]; };
  const artIntoView = () => ev(() => { const a = document.querySelector('svg.ics-art'), r = a.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) a.scrollIntoView({ block: 'center' }); });
  const click = async (u, v) => { const p = await toScreen(u, v); await page.mouse.click(p[0], p[1]); await wait(60); };
  const tool = async k => { await page.click(`.ics-tools button[data-tool="${k}"]`); await wait(40); };
  const scrolls = () => ev(() => { const out = []; let n = document.querySelector('.ics'); while (n) { if (n.scrollTop) out.push(Math.round(n.scrollTop)); n = n.parentElement; } return { s: out.join(','), art: Math.round(document.querySelector('svg.ics-art').getBoundingClientRect().top) }; });
  const draft = () => ev(async () => { const id = localStorage.getItem('fig.tab.iconstudio.last'); return id ? SiliCoDrawTabs.store.read('assets/icon-draft-' + id + '.json', { as: 'json' }) : null; });
  try {
    await page.waitForSelector('svg.ics-art');
    await ev(() => { try { localStorage.removeItem('fig.tab.iconstudio.smart'); } catch (e) { /* none */ } });
    await page.click('button:has-text("New blank")'); await wait(400);
    // finding 18: the library's icons in "Start from" stay inside the card (they wrap to rows; none runs off the right edge)
    const chips = await ev(() => { const f = document.querySelector('.ics-found'), r = f.getBoundingClientRect(); return [...f.querySelectorAll('button')].map(b => { const q = b.getBoundingClientRect(); return { r: Math.round(q.right), fr: Math.round(r.right), vis: q.right <= r.right + 1 && q.right <= innerWidth && q.bottom <= r.bottom + 1 }; }); });
    ok('finding 18: every icon chip of "Start from" is inside its card and the window (none cut at the right edge)', chips.length >= 8 && chips.every(c => c.vis), chips.filter(c => !c.vis).slice(0, 3));
    await shot('ux-ic-start');

    // finding 18: a Pencil stroke does not move the page (the tester's case: the first stroke of a blank draft folds the starting points above the box)
    await ev(() => { let n = document.querySelector('.ics'); while (n) { n.scrollTop = 0; n = n.parentElement; } }); await wait(200);   // (the page at its top: the box's foot is below the window at 768 px)
    const s0 = await scrolls();
    await tool('pencil'); await wait(300);
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * 2 * Math.PI; pts.push(await toScreen(-10 + 8 * Math.cos(t), -20 + 8 * Math.sin(t))); }
    await page.mouse.move(pts[0][0], pts[0][1]); await page.mouse.down(); for (const p of pts.slice(1)) await page.mouse.move(p[0], p[1]); await page.mouse.up();
    await wait(600);
    const s1 = await scrolls();
    ok('finding 18: choosing the Pencil and drawing a stroke do not move the page (same scroll, the drawing area where it was)', s0.s === s1.s && Math.abs(s0.art - s1.art) <= 1, [s0, s1]);
    await page.keyboard.press('Control+z'); await wait(400);
    ok('(at the top of the page the first stroke leaves the starting points open rather than pull the box up)', await ev(() => !document.querySelector('.ics-start').hidden));
    // ---- the job: two parts with the pen, one main, one accent ----
    await artIntoView();
    await tool('shape');
    await click(-30, -30); await click(30, -30); await click(30, 30); await click(-30, 30); await click(-30, -30);   // a square body, closed on the first point
    await click(-12, -45); await click(12, -45); await click(12, -30); await click(-12, -30); await click(-12, -45);   // a cap on top
    let d = await draft(); await wait(900); d = await draft();
    ok('the pen drew two closed shapes', d && d.parts.filter(p => p.k === 'shape' && p.closed).length === 2, d && d.parts.map(p => p.k + (p.closed ? '+' : '')));
    // the cap in the accent color: select it, pick Accent as its fill
    await tool('select'); await click(0, -38); await wait(150);
    await page.locator('.ics-side .ics-sw').first().getByRole('button', { name: 'Accent', exact: true }).click(); await wait(900);
    d = await draft();
    ok('the cap takes the accent color (its fill role c2)', d.parts.filter(p => p.fill === 'c2').length === 1, d.parts.map(p => p.fill));
    // the checks: Fix all (or the one fix) brings them to fine
    const fix = page.locator('.ics-checks button').filter({ hasText: /^Fix all|^Fit to the box|^Center|^Round ends|^Thicker/ }).first();
    if (await fix.count()) { await fix.click(); await wait(600); }
    const bad = await ev(() => [...document.querySelectorAll('.ics-checks li, .ics-checks .ics-chk')].filter(n => /fix|look/i.test(n.querySelector('b, .ics-tag, span') ? n.querySelector('b, .ics-tag, span').textContent : '')).length);
    ok('the checks\' fixes ran (nothing left to fix with one click)', (await page.locator('.ics-checks button').filter({ hasText: /^Fix all/ }).count()) === 0, bad);

    // ---- finding 9: Save says so where the eye is ----
    const name = page.locator('.ics-save input[aria-label="Name"]');
    await name.fill('made-up vial');
    await page.locator('.ics-save button.primary').click(); await wait(800);
    const said = page.locator('.ics-save .ics-said');
    const saidTxt = await said.textContent().catch(() => '');
    const saveToast = await page.locator('#toast').textContent();
    ok('finding 9: Save shows a confirmation beside the button (in view) and a toast', /Saved “made-up vial” in My icons/.test(saidTxt) && await said.evaluate(n => { const r = n.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }) && /Saved “made-up vial” in My icons/.test(saveToast), [saidTxt, saveToast, await said.evaluate(n => { const r = n.getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; }).catch(() => null)]);
    // ---- findings 8 and 9: Place says what and where, offers Show it, and the icon lands on a free place ----
    await ev(() => fig.set({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'made-up-label', type: 'text', text: 'Made-up label', x: 800, y: 450, size: 40 }] }));
    await page.locator('.ics-save button', { hasText: 'Place it in the open figure' }).click(); await wait(600);
    const placeToast = await page.locator('#toast').textContent();
    const pl = await ev(() => fig.list().filter(o => o.bbox).map(o => ({ id: o.id, type: o.type, b: o.bbox })));
    const ic = pl.find(o => o.type === 'icon'), tx = pl.find(o => o.type === 'text');
    const meet = (a, b) => !(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]);
    ok('finding 9: Place says what was placed and where (no .json, no element id) and offers Show it', /Put the icon “made-up vial” into “zz-iconstudio”, at the first free place/.test(placeToast) && /Show it/.test(placeToast) && !/\.json/.test(placeToast), placeToast);
    ok('finding 8: the icon lands at a free place, not on the label in the middle', ic && tx && !meet(ic.b, tx.b) && ic.b[0] < 100 && ic.b[1] < 100, pl);
    await page.locator('.ics-save button', { hasText: 'Place it in the open figure' }).click(); await wait(600);
    const pl2 = await ev(() => fig.list().filter(o => o.type === 'icon').map(o => o.bbox));
    ok('a second placing lands beside the first, not on it', pl2.length === 2 && !meet(pl2[0], pl2[1]), pl2);
    await shot('ux-ic-placed');
    // ---- finding 18: new Main and Accent colors reach the copies placed in the open figure (the same icon, by its id), on Save over ----
    const before = await ev(() => fig.get().objects.filter(o => o.type === 'icon').map(o => [o.c1, o.c2]));
    await page.locator('.ics-side button.ics-pair').nth(3).click(); await wait(400);
    const want = await ev(() => { const i = document.querySelectorAll('.ics-side input[type=color]'); return [i[0].value, i[1].value]; });
    // one copy recolored in the figure keeps its own colors
    const ids = await ev(() => fig.get().objects.filter(o => o.type === 'icon').map(o => o.id));
    await ev(id => fig.update(id, { c1: '#ffeedd', c2: '#aa3311' }), ids[1]);
    await page.locator('.ics-save button', { hasText: 'Save over the icon I saved' }).click(); await wait(900);
    const after = await ev(() => fig.get().objects.filter(o => o.type === 'icon').map(o => [String(o.c1).toLowerCase(), String(o.c2).toLowerCase()]));
    ok('finding 18: Save over with new colors: the placed copy takes them; a copy recolored in the figure keeps its own', after[0][0] === want[0].toLowerCase() && after[0][1] === want[1].toLowerCase() && after[1][0] === '#ffeedd' && after[1][1] === '#aa3311' && before[0][0] !== after[0][0], { before, after, want });
    ok('and the Save card says so', /copy there takes the new colors/.test(await said.textContent()), await said.textContent());
    await page.keyboard.press('Escape'); await ev(() => fig.home(false)); await wait(300);
    await ev(() => { if (typeof undo === 'function') undo(); }); await wait(300);
    const undone = await ev(() => fig.get().objects.filter(o => o.type === 'icon').map(o => String(o.c1).toLowerCase()));
    ok('one Ctrl+Z in the figure takes the new colors back', undone[0] === String(before[0][0]).toLowerCase(), { undone, before });
    // ---- usability check 3 (2026-11-29): what a first-time user met in Icon studio ----
    const back = async () => { await ev(() => SiliCoDrawTabs.open('iconstudio')); await page.waitForSelector('svg.ics-art'); await wait(500); };
    await back();
    // I-2: the check's sequence: recolor only the accent of a placed copy in the figure (the editor's own group recoloring), then Save over with a new pair:
    // the copy keeps both of its own colors (c2 is never rewritten to the outline color) and is drawn so, and the Save card says so
    { const id = await ev(() => fig.get().objects.filter(o => o.type === 'icon')[0].id);
      const r0 = await ev(id => { const o = get(id), G = grpOf(o.kind), gi = G.by.get(String(ICONS[o.kind].def.k[1]).toLowerCase()); grpSet(o, gi, '#aa3311'); commit(); render(); return { c1: get(id).c1, c2: get(id).c2 }; }, id);
      ok('I-2: recoloring the accent of a placed copy alone leaves its main color, and c2 is the new accent', r0.c2 === '#aa3311', r0);
      await page.locator('.ics-side button.ics-pair').nth(5).click(); await wait(400);
      await page.locator('.ics-save button', { hasText: 'Save over the icon I saved' }).click(); await wait(900);
      const r1 = await ev(id => { const o = get(id), ic = ICONS[o.kind], G = grpOf(o.kind), N = grpNow(o, ic, G), k = ic.def.k.map(x => String(x).toLowerCase()); return { c1: o.c1, c2: o.c2, main: N.get(G.groups[G.by.get(k[0])].main), accent: N.get(G.groups[G.by.get(k[1])].main) }; }, id);
      ok('I-2: after Save over with a new pair, that copy keeps its own colors (main as it was, the accent it was given), drawn so', r1.c1 === r0.c1 && r1.c2 === '#aa3311' && r1.main === r0.c1 && r1.accent === '#aa3311', { r0, r1 });
      ok('I-2: the Save card says a recolored copy keeps its own colors', /A copy you recolored keeps its own colors/.test(await said.textContent()), await said.textContent()); }
    // I-5: the words a user reads hold no internal notes or outdated claims
    { const ny = await page.locator('[data-tab=iconstudio] .sdt-ny, .sdt-ny').first().textContent().catch(() => ''), lab = await ev(() => [...document.querySelectorAll('.ics .ics-lab')].map(n => n.textContent).join(' | '));
      // (2026-12-08) Icon studio is marked tested (the owner: no "(experimental)" there), so it has no notice: an absent notice passes; a notice, if any, must hold no internal words
      const tested = await ev(() => !!((window.SiliCoDrawTabs && SiliCoDrawTabs.tabs ? SiliCoDrawTabs.tabs() : []).find(t => t.key === 'iconstudio') || {}).tested).catch(() => false);
      ok('I-5/I-6: no internal words in the notice or the previews (design, final studio, a date, "no true cut-out")', (ny ? !/design|final studio|2026|cut-out/.test(ny) : tested) && !/design \d/.test(lab), { ny, lab, tested }); }
    // I-4: the checks agree: with a part outside the box the size check is not "fine"; the line check says plainly that it is fine
    { await page.click('button:has-text("New blank")'); await wait(400); await artIntoView();
      await tool('rect'); { const a = await toScreen(-40, -40), b = await toScreen(56, 40); await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(b[0], b[1], { steps: 6 }); await page.mouse.up(); } await wait(900);
      const C = await ev(() => Object.fromEntries([...document.querySelectorAll('.ics-checks li[data-check]')].map(li => [li.dataset.check, [li.className, li.querySelector('span').textContent]])));
      ok('I-4: a part reaching outside the box: the size check is a note, not "fine"', C.box && C.box[0] === 'warn' && C.size && C.size[0] === 'warn' && /outside the box/.test(C.size[1]), C);
      ok('I-4: the line check reads as fine, in plain words (no "0.19 px")', C.thin && C.thin[0] === 'ok' && !/px/.test(C.thin[1]) && /at least 1\.2 units/.test(C.thin[1]), C.thin); }
    // I-5: New blank starts clean: no search results and no message from before
    { await page.click('.ics-top button[aria-controls="ics-start"]').catch(() => {}); await wait(200);
      const q = page.locator('.ics-start input[type=search]'); if (await q.count()) { await q.fill('flask'); await wait(300); }
      await ev(() => { const m = document.querySelector('.ics-msg'); if (m) m.textContent = ''; });
      await page.locator('.ics-save input[aria-label="Name"]').fill('made-up box'); await page.locator('.ics-save button.primary').click(); await wait(800);
      const before = await ev(() => document.querySelector('.ics-msg').textContent);
      await page.click('button:has-text("New blank")'); await wait(500);
      const after = await ev(() => ({ msg: document.querySelector('.ics-msg').textContent, q: (document.querySelector('.ics-start input[type=search]') || {}).value || '', pick: (document.querySelector('.ics-found [aria-pressed=true]') || {}).title || '' }));
      ok('I-5: New blank clears the old "Saved …" line and the search', /Saved/.test(before) && !/Saved/.test(after.msg) && after.q === '' && !after.pick, { before, after }); }
    // I-3 (since D1 of 2026-12-05: the drafts list at the top is gone; the drafts are on All my icons…, whose dates are the loader's wall's, checked by
    // check-walls): no dropdown at the top, and the "Draft kept" line still says local time
    { const r = await ev(() => ({ sel: !!document.querySelector('.ics-top select, .ics-draftsel'), st: (document.querySelector('.ics-status') || {}).textContent || '' }));
      ok('I-3: no drafts dropdown at the top (All my icons… lists them); the "Draft kept" line is in local time', !r.sel && (!/Draft kept/.test(r.st) || !/T\d\d:/.test(r.st)), r); }
    // S-1: a removed draft is put back from the tab after a reload, byte for byte; the question says where
    { await page.locator('.ics-save input[aria-label="Name"]').fill('made-up trash draft'); await wait(1200);
      const id = await ev(() => localStorage.getItem('fig.tab.iconstudio.last')), p = 'assets/icon-draft-' + id + '.json', bytes = await ev(p => SiliCoDrawTabs.store.read(p), p);
      await page.click('.ics-top button:has-text("Remove draft…")'); await wait(300);
      const ask = await ev(() => { const b = document.getElementById('akOk'), m = b && b.parentElement.parentElement.querySelector('p.muted'); return m ? m.textContent : ''; });
      await page.click('#akOk'); await wait(1200);
      ok('S-1: the remove question says where it is put back: All my icons…, "In the trash (n)…" (no "trash of the new tabs")', /All my icons… → “In the trash \(n\)…”/.test(ask) && /after a reload/.test(ask) && !/new tabs|Home's Trash/.test(ask), ask);
      await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.SiliCoDrawTabs && window.fig); await back(); await wait(800);
      await page.click('[data-act="all-icons"]'); await page.waitForSelector('[data-wall-trash]'); await page.waitForFunction(() => /\(\d+\)/.test(document.querySelector('[data-wall-trash]').textContent), null, { timeout: 8000 }).catch(() => {}); const tb = await ev(() => document.querySelector('[data-wall-trash]').textContent);
      await page.click('[data-wall-trash]'); await page.waitForSelector('[data-wall-trashed]');
      const rows = await ev(() => [...document.querySelectorAll('[data-wall-trashed]')].map(r => [r.dataset.wallTrashed, r.textContent]));
      const row = rows.find(o => /made-up trash draft/.test(o[1]));
      ok('S-1: after a reload, All my icons… → "In the trash (n)…" lists the draft by name, with when it was moved', /^In the trash \(\d+\)…$/.test(tb) && row && /moved /.test(row[1]), { tb, rows });
      if (row) { await page.click('[data-wall-trashed="' + row[0] + '"] button'); await wait(1200);
        const c = await ev(() => { const x = [...document.querySelectorAll('.hmc[data-wall-id]')].find(c => /made-up trash draft/.test(c.textContent)); return x ? x.dataset.wallId : ''; });
        if (c) { await page.click('.hmc[data-wall-id="' + c + '"]'); await page.waitForSelector('svg.ics-art'); await wait(900); } }
      const now = await ev(p => SiliCoDrawTabs.store.read(p), p), nm = await ev(() => document.querySelector('.ics-name').textContent);
      ok('S-1: Put back brings the draft back byte for byte, and opens it', !!bytes && now === bytes && nm === 'made-up trash draft', { same: now === bytes, nm }); }
    // item 52: an icon you start from fits inside the box. The library's tallest, widest and largest icons (measured here, from their parts as taken
    // apart, outline widths included) and three ordinary ones: after "Start from it, as parts" every part lies inside the box, nothing is parked, the
    // whole drawing area is shown, the message says when it was fitted, and the saved icon draws as the library's own icon fitted the same way (64 px,
    // the take-apart check's tolerance). One Ctrl+Z goes back to the icon as it came (as Fit to box is one step). The faded original ("Draw over it")
    // and an icon of My icons larger than the box (Open in studio) are fitted too.
    { const M = await ev(() => { const L = window.SiliCoDrawIconStudio, I = SiliCoDrawTabs.editor.icons, rows = [];
        for (const k of Object.keys(I.ICONS).filter(k => !I.ICONS[k].user && !I.ICONS[k].pack)) { let t; try { t = L.takeApart(SiliCoDrawTabs.editor, k); } catch (e) { continue; } if (t.under || !t.parts.length) continue;
          const B = L.unionBox(t.parts.flatMap(L.copiesOf), L.inkBox); if (B) rows.push({ k, n: I.ICONS[k].n || k, w: B.w, h: B.h, x: B.x, y: B.y }); }
        const by = f => rows.slice().sort((a, b) => f(b) - f(a) || (a.k < b.k ? -1 : 1)), pick = [];
        for (const [why, f] of [['tallest', r => r.h], ['widest', r => r.w], ['largest', r => Math.max(r.w, r.h)]]) { const r = by(f).find(x => !pick.some(q => q.k === x.k)); pick.push(Object.assign({ why }, r)); }
        for (const k of ['flask', 'leaf', 'drop', 'beaker', 'pipette', 'virus']) { const r = rows.find(x => x.k === k); if (r && pick.length < 6) pick.push(Object.assign({ why: 'ordinary' }, r)); }
        return { n: rows.length, pick }; });
      const out = r => r.x < -50.01 || r.y < -50.01 || r.x + r.w > 50.01 || r.y + r.h > 50.01;
      ok('item 52: the library\'s tallest, widest and largest icons were measured and reach outside the box (over 100 units on a side)', M.pick.length === 6 && M.pick.slice(0, 3).every(r => out(r) && Math.max(r.w, r.h) > 100), M.pick.map(r => [r.why, r.k, +r.w.toFixed(1), +r.h.toFixed(1)]));
      const startIt = async (r, how) => { if (await page.isHidden('.ics-start')) await page.click('.ics-top button[aria-controls="ics-start"]');
        await page.click('.ics-start [role=tab]:has-text("The library")'); await page.fill('.ics-start input[type=search]', r.n); await wait(400);
        const chip = page.locator('.ics-found button[title="' + r.n.replace(/"/g, '\\"') + '"]').first(); if (!(await chip.count())) return false;
        await chip.click(); await wait(150); await page.click('button:has-text("' + how + '")'); await wait(1200); return true; };
      const inBox = () => ev(() => { const L = window.SiliCoDrawIconStudio, id = localStorage.getItem('fig.tab.iconstudio.last');
        return SiliCoDrawTabs.store.read('assets/icon-draft-' + id + '.json', { as: 'json' }).then(d => { const bad = d.parts.filter(p => !p.hid).flatMap(L.copiesOf).map(L.inkBox).filter(b => b.x < -50.01 || b.y < -50.01 || b.x + b.w > 50.01 || b.y + b.h > 50.01);
          return { n: d.parts.length, bad: bad.length, box: L.unionBox(d.parts.flatMap(L.copiesOf), L.inkBox), msg: document.querySelector('.ics-msg').textContent, sum: (document.querySelector('.ics-save') || {}).textContent || '', chk: (document.querySelector('.ics-checks li[data-check="box"]') || {}).className, vb: document.querySelector('svg.ics-art').getAttribute('viewBox') }; }); });
      const pix = (key, lib, B) => ev(async ({ key, lib, B }) => {   // the saved icon vs the library's icon (fitted by the same rule, 95 across and centered, when it reached outside the box: B), both at 64 px; and the saved icon's ink outside the box (125 units at 125 px)
        const I = SiliCoDrawTabs.editor.icons, ic = I.ICONS[lib], u = I.ICONS[key], s = B ? 95 / Math.max(B.w, B.h) : 1, cx = B ? B.x + B.w / 2 : 0, cy = B ? B.y + B.h / 2 : 0;
        const ras = (svg, px, vb) => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, px, px); x.drawImage(im, 0, 0, px, px); res(x.getImageData(0, 0, px, px).data); }; im.onerror = () => res(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="' + px + '" height="' + px + '">' + svg + '</svg>'); });
        const T = SiliCoDrawTabs.editor && window.SiliCoDrawIconStudio.takeApart(SiliCoDrawTabs.editor, lib), fit = m => '<g transform="matrix(' + [s, 0, 0, s, -cx * s, -cy * s].join(' ') + ')">' + m + '</g>';
        const want = fit(I.svgScrub(I.iconBody(ic, ic.c[0], ic.c[1]))), parts = fit(window.SiliCoDrawIconStudio.iconMarkup(T.parts, T.c1, T.c2)), got = I.svgScrub(I.iconBody(u, ic.c[0], ic.c[1]));
        const a = await ras(want, 64, '-50 -50 100 100'), b = await ras(got, 64, '-50 -50 100 100'), w = await ras(got, 125, '-62.5 -62.5 125 125'), q = await ras(parts, 64, '-50 -50 100 100');
        const a0 = await ras(I.svgScrub(I.iconBody(ic, ic.c[0], ic.c[1])), 64, '-50 -50 100 100'), q0 = await ras(window.SiliCoDrawIconStudio.iconMarkup(T.parts, T.c1, T.c2), 64, '-50 -50 100 100');
        if (!a || !b || !w || !q || !a0 || !q0) return { err: 'no picture' };
        const diff = (A, B) => { let sm = 0, big = 0; for (let i = 0; i < A.length; i += 4) { const dd = (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3; sm += dd; if (dd > 40) big++; } return { mean: +(sm / (A.length / 4)).toFixed(3), bigShare: +(big / (A.length / 4) * 100).toFixed(2) }; };
        let outside = 0, x0 = 125, x1 = -1; for (let y = 0; y < 125; y++) for (let x = 0; x < 125; x++) { const i = (y * 125 + x) * 4; if (w[i] < 235 || w[i + 1] < 235 || w[i + 2] < 235) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); if (x < 12 || x >= 113 || y < 12 || y >= 113) outside++; } }
        return { lib: diff(a, b), parts: diff(q, b), before: diff(a0, q0), outside, across: x1 - x0 + 1 }; }, { key, lib, B });
      const near = d => d && d.mean < 1 && d.bigShare < 0.5;   // the take-apart check's tolerance
      let across = 0;
      await page.click('.ics-zoom button[aria-label="Zoom in"]'); await page.click('.ics-zoom button[aria-label="Zoom in"]'); await wait(200);   // zoomed in before the start: the start shows the whole drawing area again
      let i = 0;
      for (const r of M.pick) {
        i++; const went = await startIt(r, 'Start from it, as parts'), g = went ? await inBox() : null, fitted = out(r);
        ok('item 52 (' + r.why + ', ' + r.k + '): after Start, every part lies inside the box, none is parked, the whole drawing area shows, the message ' + (fitted ? 'says it was fitted' : 'says nothing of a fit'),
          g && g.n > 0 && g.bad === 0 && !/parked/.test(g.sum) && g.chk === 'ok' && g.vb === '-62.5 -62.5 125 125' && (fitted ? /fitted to it/.test(g.msg) : !/fitted/.test(g.msg)), g);
        if (i === 2 && g) {   // the widest: one Ctrl+Z goes back to the icon as it came, Ctrl+Y fits it again
          await artIntoView(); await page.locator('svg.ics-art').focus(); await page.keyboard.press('Control+z'); await wait(900); const u = await inBox();
          await page.keyboard.press('Control+y'); await wait(900); const v = await inBox();
          ok('item 52: one Ctrl+Z after a fitted start brings the icon back as it came (reaching outside the box), Ctrl+Y fits it again', u.bad > 0 && Math.max(u.box.w, u.box.h) > 100 && v.bad === 0 && Math.abs(Math.max(v.box.w, v.box.h) - 95) < 0.05, { undone: u.box, redone: v.box }); }
        await page.locator('.ics-save input[aria-label="Name"]').fill('made-up fit ' + i); await page.locator('.ics-save button.primary').click(); await wait(900);
        const key = (await draft()).savedKey, B = out(r) ? { x: r.x, y: r.y, w: r.w, h: r.h } : null, px = key ? await pix(key, r.k, B) : null;
        ok('item 52 (' + r.k + '): the saved icon draws as the library\'s own, fitted the same way (64 px: mean difference under 1 of 255, under 0.5% of pixels off by more than 40), nothing outside the box' + (px && !near(px.before) ? ' [this icon\'s take-apart already differs from the library before any fit (before); checked against its own parts fitted the same way]' : ''),
          px && px.outside === 0 && near(px.parts) && (near(px.lib) || !near(px.before)), { key, px });
        if (i === 2 && px) across = px.across;
      }
      // "Draw over it": the faded original is fitted the same way
      const wide = M.pick[1];
      await startIt(wide, 'Draw over it');
      const ub = await ev(async r => { const g = document.querySelector('.ics-art > g:nth-of-type(2) > g'); if (!g) return null;   // the faded original drawn at 125 px over the whole drawing area (125 units): its ink, box by box
        const I = SiliCoDrawTabs.editor.icons, ic = I.ICONS[r.k], s = 95 / Math.max(r.w, r.h), lib = '<g transform="matrix(' + [s, 0, 0, s, -(r.x + r.w / 2) * s, -(r.y + r.h / 2) * s].join(' ') + ')">' + I.svgScrub(I.iconBody(ic, ic.c[0], ic.c[1])) + '</g>';
        const draw = svg => new Promise(res => { const m = new Image(); m.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 125; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 125, 125); x.drawImage(m, 0, 0, 125, 125); res(x.getImageData(0, 0, 125, 125).data); }; m.onerror = () => res(null); m.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-62.5 -62.5 125 125" width="125" height="125">' + svg + '</svg>'); });
        const ink = im => { let outside = 0, a = 125, b = -1; for (let y = 0; y < 125; y++) for (let x = 0; x < 125; x++) { const i = (y * 125 + x) * 4; if (im[i] < 235 || im[i + 1] < 235 || im[i + 2] < 235) { if (x < 12 || x >= 113 || y < 12 || y >= 113) outside++; a = Math.min(a, x); b = Math.max(b, x); } } return { outside, across: b - a + 1 }; };
        const im = await draw(g.innerHTML), want = await draw(lib); if (!im || !want) return { err: 'no picture' };
        return Object.assign(ink(im), { want: ink(want).across, msg: document.querySelector('.ics-msg').textContent }); }, wide);
      ok('item 52: "Draw over it" with the widest icon: the faded original lies inside the box, as wide as the library\'s icon fitted by the same rule, and the message says it was fitted', ub && ub.outside === 0 && ub.want > 40 && Math.abs(ub.across - ub.want) <= 1 && /fitted to it/.test(ub.msg), { ub, asParts: across });
      // Open in studio: one of My icons larger than the box (made up: a wide bar of 140 units)
      await ev(() => SiliCoDrawTabs.editor.icons.saveAsIcon('made-up wide bar', '<rect x="-70" y="-15" width="140" height="30" rx="6" fill="#cfe3f5" stroke="#4f6bb8" stroke-width="2.5"/><circle cx="55" cy="0" r="10" fill="#4f6bb8"/>', { colors: ['#cfe3f5', '#4f6bb8'] })); await wait(300);
      if (await page.isHidden('.ics-start')) await page.click('.ics-top button[aria-controls="ics-start"]');
      await page.click('.ics-start [role=tab]:has-text("My icons")'); await wait(300);
      await page.locator('.ics-mi', { hasText: 'made-up wide bar' }).getByRole('button', { name: 'Open in studio' }).click(); await wait(1200);
      const mg = await inBox();
      ok('item 52: Open in studio with an icon of My icons larger than the box: every part inside the box, nothing parked, the message says it was fitted', mg && mg.n === 2 && mg.bad === 0 && !/parked/.test(mg.sum) && /fitted to it/.test(mg.msg), mg); }
    // I-1: "Start from it, as parts": a fill and its outline of the same shape are one part (points move once), drawn the same (an icon
    // whose fill or outline is see-through keeps the two: one part cannot draw them with two opacities)
    { const r = await ev(() => { const L = window.SiliCoDrawIconStudio, I = SiliCoDrawTabs.editor.icons, out = []; let pairs = 0, merged = 0;
        for (const k of Object.keys(I.ICONS).filter(k => !I.ICONS[k].user && !I.ICONS[k].pack)) { let t; try { t = L.takeApart(SiliCoDrawTabs.editor, k); } catch (e) { continue; } if (t.under) continue;
          const geo = p => JSON.stringify([p.k, p.x, p.y, p.w, p.h, p.rx, p.pts, p.closed, p.d && L.segD(p.d)]);
          for (let i = 0; i + 1 < t.parts.length; i++) { const a = t.parts[i], b = t.parts[i + 1]; if (a.fill !== 'none' && a.stroke === 'none' && b.fill === 'none' && b.stroke !== 'none' && a.op === 1 && b.op === 1 && geo(a) === geo(b)) { pairs++; if (out.length < 5) out.push(k); } }
          if (t.notes.some(x => /one part here/.test(x))) merged++; }
        return { pairs, merged, out }; });
      ok('I-1: no library icon is taken apart into an opaque fill and a separate opaque outline of the same shape; such shapes are one part, and the message says so', r.pairs === 0 && r.merged > 0, r); }
  } catch (e) { ok('the check ran to the end', false, String(e && e.stack || e).slice(0, 700)); await shot('ux-ic-error').catch(() => {}); }
  return { pass: R.every(r => r.pass), passed: R.filter(r => r.pass).length, of: R.length, failed: R.filter(r => !r.pass) };
};
