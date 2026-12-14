// Posters → From a PowerPoint template… (item 99): a click-through check for the checks' runner (shot.js), on a fresh, empty figures folder:
//   rm -rf <scratch>/pptx; NOTAB=1 W=1366 H=768 PORT=8944 node shot.js pptx tests/tabs/posters/check-pptximport.js
// Every template is MADE UP: written in the page by the importer's own writer (tab-posters-pptx.js, pure.madeUp / madeSpec) from a short description,
// never a real template. As a person does it (README.md beside it lists each step): the wall's entry and its file chooser; the form's report (page,
// layout, notes left out, the chart not brought over); Create poster opens a smart poster laid out in the template's columns, its logo stored beside
// it; a taken name; Manual keeps the template's exact places; a .pptx dropped on the Posters wall (the frame's words, then the form) and on another
// part of Home (where to drop it); a layout that does not fit (smart offered as not possible, with the reason); a template of two slides; a file that
// is no PowerPoint file; Cancel and Esc; 1366 x 768 light and dark, 390 x 800. The result: {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 15000 }).then(() => true, () => false);
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8'), EX = p => fs.existsSync(path.join(DATA, p));
  const P = '.sdt[data-tab="posters"]';
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  const home = async () => { if (!(await ev(() => HOME.on))) { await ev(() => homeShow(true)); await wait(600); } };
  const wall = async () => { await home(); await openTab('posters'); if (await page.locator(P + ' [data-wall-back]').count()) await page.click(P + ' [data-wall-back]'); await page.waitForSelector(P + ' [data-wall-of="posters"]'); await wait(600); };
  const size = async (w, h, dark) => { await page.setViewportSize({ width: w, height: h }); await ev(d => fig.prefs({ theme: d ? 'dark' : 'light' }), !!dark); await wait(500); };
  // a made-up template as bytes (base64), written in the page by the importer's own writer
  const made = async (kind, tweak) => ev(async ([kind, tweak]) => {
    let X = window.__ppx; if (!X) { const s = document.createElement('script'); s.src = 'lib/silicodraw/tab-posters-pptx.js'; await new Promise((res, rej) => { s.onload = res; s.onerror = rej; document.head.appendChild(s); }); X = window.__ppx = s.sdtPart; }
    const cv = document.createElement('canvas'); cv.width = 48; cv.height = 48; const g = cv.getContext('2d'); g.fillStyle = '#2f5597'; g.fillRect(0, 0, 48, 48); g.fillStyle = '#ffffff'; g.fillRect(12, 12, 24, 24);
    const png = new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/png'))).arrayBuffer());
    const sp = X.pure.madeSpec(kind, png); if (tweak === 'potx') sp.potx = true;
    const b = new Uint8Array(await zipStore(X.pure.madeUp(sp)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s);
  }, [kind, tweak || '']);
  const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  const choose = async (name, b64, mime) => {
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.click(P + ' [data-act="pptx-template"]')]);
    await fc.setFiles({ name, mimeType: mime || MIME, buffer: Buffer.from(b64, 'base64') });
    await until(() => document.querySelector('[data-pp="report"] li') || document.querySelector('[data-pp="msg"]') && document.querySelector('[data-pp="msg"]').textContent, null, 20000); await wait(300);
  };
  const form = () => ev(() => { const q = s => document.querySelector(s); return { file: (q('[data-pp="file"]') || {}).textContent || '', rep: [...document.querySelectorAll('[data-pp="report"] li')].map(l => l.textContent), smart: !!q('[data-pp="layout"] input[value="smart"]:checked'), smartOff: !!(q('[data-pp="layout"] input[value="smart"]') || {}).disabled, smartText: ((q('[data-pp="layout"] input[value="smart"]') || {}).parentElement || {}).textContent || '', slides: [...document.querySelectorAll('[data-pp="slide"] option')].map(o => o.textContent), name: (q('[data-pp="name"]') || {}).value || '', msg: (q('[data-pp="msg"]') || {}).textContent || '' }; });
  const create = async (name, layout) => {
    if (layout) { await page.check(P + ' [data-pp="layout"] input[value="' + layout + '"]'); await wait(200); }
    await page.fill(P + ' [data-pp="name"]', name); await page.click(P + ' [data-pp="create"]');
  };
  const opened = async f => { const ok = await until(f => typeof FILE !== 'undefined' && typeof HOME !== 'undefined' && FILE === f && !HOME.on, f, 30000); await until(() => { if (typeof posterOf !== 'function' || typeof scene === 'undefined') return false; const p = posterOf(scene); return !p || !p.smart || !p.smart.on || (p.sections || []).every(x => 'items' in x); }, null, 20000); await wait(1200); return ok; };
  const K = 36000 / 12700, cw = (594 - 40 - 34) / 3;   // the made-up template's px per mm (1 px = 1 pt) and its column width (mm)
  let b64 = '';

  await size(1366, 768);
  await step('the empty Posters wall offers From a PowerPoint template… beside New poster', async () => { await wall(); return ev(() => { const b = [...document.querySelectorAll('.sdt[data-tab="posters"] [data-act="pptx-template"]')].find(x => x.getClientRects().length); return !!b && /From a PowerPoint template/.test(b.textContent || b.getAttribute('aria-label')); }); });
  await step('choosing a made-up template (A1, three columns) shows the form: the file, smart layout chosen, and a report of what becomes what', async () => {
    b64 = await made('columns'); await choose('made-up-columns.pptx', b64); const f = await form();
    const ok = f.file === 'made-up-columns.pptx' && f.smart && !f.smartOff && !f.slides.length && f.name === 'poster-made-up-columns' && f.rep.some(r => /^Page: A1 portrait, 594 × 841 mm/.test(r)) && f.rep.some(r => /^Smart layout: 3 columns, 6 sections .*Introduction, Methods, Results, Discussion, Conclusions, Contact/.test(r))
      && f.rep.some(r => /Calibri → Calibri/.test(r)) && f.rep.some(r => /Not brought over: 1 chart/.test(r)) && f.rep.some(r => /Left out: 1 note on top of the template/.test(r)) && f.rep.some(r => /Left out: 1 part lying off the page/.test(r)) && f.rep.some(r => /1 logo/.test(r));
    await t.shot('pptx-form-1366'); return ok || { pass: false, got: f };
  });
  await step('the form fits 1366 dark and 390 x 800 (light and dark) without sideways scrolling', async () => {
    const R = []; for (const [w, h, d] of [[1366, 768, true], [390, 800, false], [390, 800, true]]) { await size(w, h, d); R.push(await ev(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, card: (() => { const c = document.querySelector('[data-pp="card"]').getBoundingClientRect(); return [Math.round(c.left), Math.round(c.right)]; })() }))); await t.shot('pptx-form-' + w + (d ? '-dark' : '')); }
    await size(1366, 768); return R.every(r => r.sw <= r.iw + 1 && r.card[0] >= 0 && r.card[1] <= r.iw + 1) || { pass: false, got: R };
  });
  await step('Create poster: the poster opens laid out in smart layout, its file has the template’s page (A1, 594 mm), three columns, six sections with column breaks, a clean field', async () => {
    await create('zz-pptx-smart'); const ok = await opened('zz-pptx-smart.json'); await ev(() => { fig.select([]); fit(true); }); await wait(500); await t.shot('pptx-smart-poster');
    const f = JSON.parse(RT('zz-pptx-smart.json')), p = f.poster, toast = await ev(() => document.querySelector('#toast').textContent);
    const live = await ev(() => { const p = posterOf(scene); return { w: scene.w, h: scene.h, em: scene.exportMm, mm: printMmOf(scene), items: p.sections.map(x => (x.items || []).length), rows: readFig(JSON.stringify(scene), 'strict').report.rows.length }; });
    return (ok && p.smart.on && p.cols === 3 && p.sections.map(x => x.id + ':' + x.col + (x.brk ? 'b' : '')).join() === 'intro:0,methods:0,results:1b,discussion:2b,concl:2,contact:2' && Math.abs(live.mm - 594) < .2 && Math.abs(f.w - 594 * K) < .01 && live.rows === 0 && live.items[2] >= 2 && /Poster made from made-up-columns\.pptx: smart layout, 6 sections/.test(toast)) || { pass: false, got: { ok, p, live, toast } };
  });
  await step('…each section box sits in its column of the grid (margin 20 mm, gap 17 mm), its header strip in the template’s header color, the boxes of a column top to bottom', async () => {
    const g = await ev(() => { const p = posterOf(scene), G = pstGeo(scene), k = printMmOf(scene) / scene.w; return { G: { cw: G.cw * k, L: [0, 1, 2].map(i => G.colL(i) * k) }, secs: p.sections.map(x => { const o = get(x.el); return { col: x.col, x: (o.x - o.w / 2) * k, w: o.w * k, top: (o.y - o.h / 2) * k, bot: (o.y + boxH(o) - o.h / 2) * k, tf: o.titleFill, tc: o.titleColor, font: o.font }; }) }; });
    const ok = g.secs.every(s => Math.abs(s.x - g.G.L[s.col]) < .5 && Math.abs(s.w - g.G.cw) < .5 && s.tf === '#c0504d' && s.tc === '#ffffff' && s.font === 'Calibri, Carlito, sans-serif') && Math.abs(g.G.L[0] - 20) < .5 && Math.abs(g.G.L[1] - (20 + cw + 17)) < .5 && [0, 1, 2].every(c => { const L = g.secs.filter(s => s.col === c); return L.every((s, i) => !i || s.top >= L[i - 1].bot - .5); });
    return ok || { pass: false, got: g };
  });
  await step('…the head and foot stay where the template has them: the title (Georgia, white, in the title band), the logo (a PNG stored in assets/ beside the figures), the footer band; the note and the text off the page are not in it', async () => {
    const f = JSON.parse(RT('zz-pptx-smart.json')), o = f.objects, ti = o.find(q => q.name === 'title'), lg = o.find(q => q.type === 'image' && q.name === 'logo'), band = o.find(q => q.name === 'head band'), foot = o.find(q => q.name === 'footer text');
    const png = lg && /^assets\//.test(lg.src) && EX(lg.src) && fs.readFileSync(path.join(DATA, lg.src)).subarray(0, 4).toString('hex') === '89504e47';
    const ok = !!ti && ti.text === 'A made-up poster title for the check' && ti.font === 'Georgia, serif' && ti.color === '#ffffff' && Math.abs(ti.x - 90 * K) < .5 && png && Math.abs(lg.x - (18 + 32) * K) < .5 && Math.abs(lg.w - 64 * K) < .5 && !!band && band.fill === '#2f5597' && Math.abs(band.h - 110 * K) < .5 && !!foot && !o.some(q => /note on top|Beside the slide/.test(q.text || ''));
    return ok || { pass: false, got: { ti, lg, band: band && [band.fill, band.h], foot: !!foot, png } };
  });
  await step('…the picture placeholder and the chart are dashed frames in Results (its items), the footer band below the sections', async () => ev(() => { const p = posterOf(scene), r = p.sections.find(x => x.id === 'results'), its = (r.items || []).map(i => get(i.el)); return its.filter(o => o && o.type === 'box' && o.dash).length === 2 && its.some(o => /^Picture or plot$/.test(o.text)) && its.some(o => /A chart of the template/.test(o.text)); }));
  await step('a taken file name is refused with a plain sentence, nothing written', async () => {
    await wall(); await choose('made-up-columns.pptx', b64); await create('zz-pptx-smart'); await wait(800); const f = await form();
    return /is taken already/.test(f.msg) && (await ev(() => HOME.on)) || { pass: false, got: f.msg };
  });
  await step('Manual: every part at the template’s exact place and size (the Methods header box within 0.1 px, its text in the template’s font), no smart layout', async () => {
    await create('zz-pptx-manual', 'manual'); const ok = await opened('zz-pptx-manual.json'); const f = JSON.parse(RT('zz-pptx-manual.json'));
    const hb = f.objects.find(o => o.type === 'box' && o.name === 'header: Methods (its box)'), ht = f.objects.find(o => o.type === 'text' && o.name === 'header: Methods');
    return (ok && !(f.poster.smart && f.poster.smart.on) && hb && Math.abs(hb.x - (20 + cw / 2) * K) < .1 && Math.abs(hb.y - 429 * K) < .1 && Math.abs(hb.w - cw * K) < .1 && Math.abs(hb.h - 18 * K) < .1 && hb.fill === '#c0504d' && ht && ht.font === 'Calibri, Carlito, sans-serif' && ht.weight === '700' && Math.abs(ht.size - 36) < .01) || { pass: false, got: { hb, ht, smart: f.poster.smart } };
  });
  await step('a .pptx dragged over the Posters wall: the frame says it makes a poster from the template; dropped, the form opens with that file', async () => {
    await wall(); const r = await ev(async b64 => {
      const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const dt = new DataTransfer(); dt.items.add(new File([u], 'dropped-template.pptx', { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
      const h = document.querySelector('#home'), at = document.querySelector('.sdt[data-tab="posters"]'), o = { bubbles: true, cancelable: true, dataTransfer: dt };
      at.dispatchEvent(new DragEvent('dragenter', o)); at.dispatchEvent(new DragEvent('dragover', o));
      const frame = { drop: h.dataset.drop, words: getComputedStyle(h, '::after').content };
      at.dispatchEvent(new DragEvent('drop', o)); return frame; }, b64);
    const ok = await until(() => (document.querySelector('[data-pp="file"]') || {}).textContent === 'dropped-template.pptx' && document.querySelectorAll('[data-pp="report"] li').length > 3, null, 20000);
    return (r.drop === 'pptx' && /make a poster from the PowerPoint template/.test(r.words) && ok) || { pass: false, got: r };
  });
  await step('a .pptx dropped on another part of Home says where to drop it, and opens nothing', async () => {
    await ev(() => homeGo('figures')); await wait(500);
    const r = await ev(async b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const dt = new DataTransfer(); dt.items.add(new File([u], 'elsewhere.pptx', { type: '' })); const h = document.querySelector('#hmMain') || document.querySelector('#home');
      h.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); await new Promise(r => setTimeout(r, 400)); return { toast: document.querySelector('#toast').textContent, sec: HOME.sec, home: HOME.on }; }, b64);
    return (/open Posters and drop it there/.test(r.toast) && r.sec === 'figures' && r.home) || { pass: false, got: r };
  });
  await step('a layout that does not fit columns (a header across both): smart is offered as not possible with the reason, Manual chosen, and Create makes a manual poster', async () => {
    await wall(); await choose('made-up-across.pptx', await made('across')); const f = await form();
    const ok1 = f.smartOff && !f.smart && /not possible for this layout \(the section headers overlap from one column into the next\)/.test(f.smartText) && f.rep.some(r => /^Manual layout\./.test(r));
    await create('zz-pptx-across'); const ok2 = await opened('zz-pptx-across.json'); const p = JSON.parse(RT('zz-pptx-across.json')).poster;
    return (ok1 && ok2 && !(p.smart && p.smart.on)) || { pass: false, got: { f, p } };
  });
  await step('a template with columns of 300 and 200 mm (fuposter): the smart poster keeps those widths, each box as wide as its column; the Poster panel says so, Make them even gives two even columns and Ctrl+Z the template’s widths again', async () => {
    await wall(); await choose('made-up-unequal.pptx', await made('unequal')); const f = await form();
    await create('zz-pptx-unequal'); const ok = await opened('zz-pptx-unequal.json'); await ev(() => { fig.select([]); fit(true); }); await wait(600); await t.shot('pptx-unequal-poster');
    const geo = () => ev(() => { const p = posterOf(scene), G = pstGeo(scene), k = printMmOf(scene) / scene.w; return { colW: (p.smart.colW || []).slice(), cw: [0, 1].map(i => Math.round(G.cwOf(i) * k)), boxes: p.sections.map(x => { const o = get(x.el); return { col: x.col, w: Math.round(o.w * k), x: Math.round((o.x - o.w / 2) * k), L: Math.round(G.colL(x.col) * k) }; }), note: (document.querySelector('[data-pst-own="cols"]') || {}).parentElement ? document.querySelector('[data-pst-own="cols"]').parentElement.textContent : '' }; });
    const a = await geo(), disk = JSON.parse(RT('zz-pptx-unequal.json')).poster.smart;
    const okA = ok && f.rep.some(r => /keeps those widths/.test(r)) && a.colW.length === 2 && Array.isArray(disk.colW) && a.cw[0] / a.cw[1] > 1.4 && a.boxes.every(b => Math.abs(b.w - a.cw[b.col]) <= 1 && Math.abs(b.x - b.L) <= 1) && /Columns of the template’s widths \(60 % : 40 %\)/.test(a.note);
    await page.click('[data-pst-own="cols"]'); await wait(1200); const b = await geo();
    const okB = !b.colW.length && Math.abs(b.cw[0] - b.cw[1]) <= 1 && b.boxes.every(x => Math.abs(x.w - b.cw[x.col]) <= 1) && !b.note;
    await ev(() => undo()); await wait(1200); const c = await geo();
    const okC = c.colW.length === 2 && c.cw[0] / c.cw[1] > 1.4;
    return (okA && okB && okC) || { pass: false, got: { okA, okB, okC, rep: f.rep, a, b, c } };
  });
  await step('a template file (.potx) of two slides: both slides offered by their first words; choosing the second reads it again (no headers there: smart not possible)', async () => {
    await wall(); await choose('made-up-two.potx', await made('two', 'potx'), 'application/vnd.openxmlformats-officedocument.presentationml.template'); const f = await form();
    await page.selectOption(P + ' [data-pp="slide"]', '1'); await wait(500); const g = await form();
    return (f.slides.length === 2 && /^Slide 1: A made-up poster title/.test(f.slides[0]) && /^Slide 2: A second made-up slide/.test(f.slides[1]) && f.smart && g.smartOff && g.rep.some(r => /^Slide 2 of 2 was used/.test(r))) || { pass: false, got: { f, g } };
  });
  await step('Cancel and Esc go back to the wall', async () => {
    await page.click(P + ' [data-pp="cancel"]'); await wait(400); const a = await ev(() => !!document.querySelector('.sdt[data-tab="posters"] [data-wall-of="posters"]') && !document.querySelector('[data-pp="card"]'));
    await choose('made-up-columns.pptx', b64); await ev(() => document.querySelector('[data-pp="create"]').focus()); await page.keyboard.press('Escape'); await wait(500);
    const b = await ev(() => !document.querySelector('[data-pp="card"]') && !!document.querySelector('.sdt[data-tab="posters"] [data-wall-of="posters"]'));
    return (a && b) || { pass: false, got: { a, b } };
  });
  await step('a file that is no PowerPoint file (text named .pptx) gets a plain sentence and a way back; nothing is written', async () => {
    const before = fs.readdirSync(DATA).filter(n => n.endsWith('.json')).length;
    await choose('not-really.pptx', Buffer.from('just some text, not a zip').toString('base64')); const f = await form();
    const after = fs.readdirSync(DATA).filter(n => n.endsWith('.json')).length;
    return (/Could not read the template: This is not a PowerPoint file/.test(f.msg) && !f.rep.length && before === after && (await page.locator(P + ' [data-pp="cancel"]').count()) === 1) || { pass: false, got: f };
  });
  await step('the wall lists the posters made from templates', async () => { await page.click(P + ' [data-pp="cancel"]'); await wait(800); return ev(() => { const L = [...document.querySelectorAll('.sdt[data-tab="posters"] .hmc[data-wall-id]')].map(c => c.dataset.wallId); return ['zz-pptx-smart.json', 'zz-pptx-manual.json', 'zz-pptx-across.json', 'zz-pptx-unequal.json'].every(n => L.includes(n)) || L; }); });
  await step('no uncaught error', () => !perr.length || { pass: false, got: perr.slice(0, 4) });
  const passed = S.filter(s => s.pass).length;
  return { pass: passed === S.length, passed, of: S.length, steps: S };
};
