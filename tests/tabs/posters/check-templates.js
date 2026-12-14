// Posters → my poster templates (item 108, first version): a click-through check for the checks' runner (shot.js), on a fresh, empty figures folder:
//   rm -rf <scratch>/tpl; NOTAB=1 W=1366 H=900 PORT=8948 node shot.js tpl tests/tabs/posters/check-templates.js
// As a person does it: New poster (A1 portrait, 2 columns) with made-up content (a long Introduction, a logo in the head, a meeting line in the foot,
// a picture in Results); the poster card's menu → Save layout as a template… (what goes in and what is left out, said before anything is written);
// the template file at lab/poster-layouts/ (layout only: no section text, no picture of the sections, the logo kept as data); From my template… →
// New poster from it (an ordinary smart poster, laid out at first open, the typed title in it); Rename, Duplicate, Move to trash and Put back; Export
// file… and Import a template file… (the same template comes back under a free name); a crafted file (a script in a text, a placed figure, a picture
// from the network, a section with items) is cut to layout and the cut is named; files that are no template are refused with a plain sentence; Esc;
// 1366 × 900 light and dark, 390 × 800. Every file and value is made up. The result: {pass, passed, of, steps}; screenshots tpl-*.png.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('tpl-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 15000 }).then(() => true, () => false);
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8'), EX = p => fs.existsSync(path.join(DATA, p)), LS = p => { try { return fs.readdirSync(path.join(DATA, p)).sort(); } catch (e) { return []; } };
  const TD = 'lab/poster-layouts';
  const P = '.sdt[data-tab="posters"]';
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  const home = async () => { if (!(await ev(() => HOME.on))) { await ev(() => homeShow(true)); await wait(600); } };
  const wall = async () => { await home(); await openTab('posters'); for (let i = 0; i < 3 && await page.locator(P + ' [data-wall-back]').count(); i++) { await page.click(P + ' [data-wall-back] >> nth=0'); await wait(400); } await page.waitForSelector(P + ' [data-wall-of="posters"]'); await wait(600); };
  const tpls = async () => { await wall(); await page.click(P + ' [data-act="my-template"]'); await page.waitForSelector(P + ' [data-wall-of="postertpl"]'); await wait(800); };
  const size = async (w, h, dark) => { await page.setViewportSize({ width: w, height: h }); await ev(d => fig.prefs({ theme: d ? 'dark' : 'light' }), !!dark); await wait(500); };
  const menu = async (wallKey, id, label) => { const c = P + ' [data-wall-of="' + wallKey + '"] .hmc[data-wall-id="' + id + '"]'; await page.hover(c); await page.click(c + ' .hmmore'); await page.waitForSelector('#ctxMenu button'); await page.click('#ctxMenu button:has-text("' + label + '")'); await wait(500); };
  const lis = sel => ev(s => [...document.querySelectorAll(s)].map(l => l.textContent), sel);
  const tplFiles = () => LS(TD).filter(n => /\.json$/.test(n));
  page.setDefaultTimeout(12000);
  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('tpl-error-end').catch(() => {}); }
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0 && !perr.length, passed, of: S.length, steps: S, perr };

  async function flow() {
    await page.setViewportSize({ width: 1366, height: 900 });
    // ---------- 1. a made-up poster with content ----------
    await step('New poster A1 portrait, 2 columns, smart; made-up content: a long Introduction, a logo in the head, a meeting line in the foot, a picture in Results; saved', async () => {
      await page.goto(`http://localhost:${t.PORT}/?file=zz-${t.key}.json&tabdev=1`, { waitUntil: 'load' }); await ready('zz-' + t.key + '.json'); await wait(500);
      await home(); await openTab('posters'); await page.waitForSelector(P + ' [data-wall-of="posters"]'); await wait(400);
      await t.shot('tpl-wall-empty');
      await page.click(P + ' [data-wall-new="0"], ' + P + ' [data-wall-newb="0"]'); await page.waitForSelector('[data-pw="size"]');
      await page.selectOption('#pstSize', 'f2'); await wait(150); await page.selectOption('#pstCols', '2'); await wait(150);
      await page.fill('[data-pw="title"]', 'A made-up finding about made-up cells'); await page.fill('[data-pw="name"]', 'made-up-cells');
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-cells.json'), { timeout: 30000 }), page.click('[data-pw="create"]')]);
      await ready('made-up-cells.json'); await wait(1500);
      await ev(() => {
        const cv = document.createElement('canvas'); cv.width = 96; cv.height = 96; const g = cv.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 96, 96); g.fillStyle = '#2f8f6b'; g.beginPath(); g.arc(48, 48, 40, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.fillRect(30, 30, 36, 36);
        const png = cv.toDataURL('image/png'), p = posterOf(scene), intro = get(p.sections.find(x => x.role === 'intro').el), res = get(p.sections.find(x => x.role === 'results').el);
        fig.update(intro.id, { text: 'Made-up private sentence about made-up cells, only in this poster. '.repeat(6) });
        fig.add('image', { src: png, x: 140, y: 120, w: 160, h: 160, name: 'logo picture' });
        fig.add('text', { text: 'Made-up Meeting 2026, Example City', x: scene.w / 2, y: scene.h - 12, size: 24, name: 'meeting line' });
        fig.add('image', { src: png, x: res.x, y: res.y, w: res.w * .6, h: 200, name: 'result picture' });
      });
      await wait(2500); await ev(() => typeof saveNow === 'function' ? saveNow() : null).catch(() => {}); await wait(1500);
      const f = RT('made-up-cells.json');
      return { pass: /Made-up private sentence/.test(f) && /Made-up Meeting 2026/.test(f) && /logo picture/.test(f), got: { len: f.length } };
    });
    // ---------- 2. Save layout as a template… ----------
    let tplPath = '';
    await step('Posters wall: the New cards are New poster, From a PowerPoint template…, From my template…; the poster card\'s menu has Save layout as a template…', async () => {
      await wall(); const news = await lis(P + ' [data-wall-of="posters"] [data-wall-new]'); await t.shot('tpl-wall');
      const c = P + ' [data-wall-of="posters"] .hmc[data-wall-id="made-up-cells.json"]'; await page.hover(c); await page.click(c + ' .hmmore'); await page.waitForSelector('#ctxMenu button');
      const m = await lis('#ctxMenu button'); await t.shot('tpl-menu'); await page.keyboard.press('Escape'); await wait(300);
      return { pass: news.length === 3 && /New poster/.test(news[0]) && /PowerPoint/.test(news[1]) && /From my template/.test(news[2]) && m.some(x => /Save layout as a template/.test(x)), got: { news, m } };
    });
    await step('Save layout as a template…: the form says what goes in (A1 portrait, 2 columns, smart, the section boxes, the title, authors and affiliations as prompts, the logo, the meeting line kept as it is, listed in full) and what is left out (the picture in Results, the section texts) before anything is written; the name it suggests is the poster\'s title (polish7)', async () => {
      await menu('posters', 'made-up-cells.json', 'Save layout as a template'); await page.waitForSelector('[data-ptt="report"] li');
      const rep = await lis('[data-ptt="report"] li'), nm = await page.inputValue('[data-ptt="name"]'), before = tplFiles();
      await t.shot('tpl-save');
      const all = rep.join(' | ');
      return { pass: before.length === 0 && nm === 'A made-up finding about made-up cells' && /A1 portrait/.test(all) && /2 columns, smart layout/.test(all) && /section boxes: Introduction/.test(all) && /title, authors and affiliations as prompts/.test(all) && /1 logo/.test(all) && /Kept as they are: 1 text of the bands, each listed in full below/.test(all) && (await lis('[data-ptt="texts"] li')).some(x => /^Foot, text/.test(x) && /Made-up Meeting 2026/.test(x)) && /Left out: .*1 picture.*text of every section/.test(all), got: { rep, nm, before } };
    });
    await step('Save template: the file lab/poster-layouts/made-up-cells-layout.json is a template of format 1 with the name, a clean poster of 2 columns whose sections have no items, prompts in place of the texts, the logo as data under the name "logo" (its own name, "logo picture", stands for a dropped file\'s name and is not kept), and nothing of the content (no private sentence, no result picture)', async () => {
      await page.fill('[data-ptt="name"]', 'made-up-cells layout');   // (polish7: the suggestion is the poster's title, step above; the file name below comes from this name)
      await page.click('[data-ptt="save"]'); await page.waitForSelector(P + ' [data-wall-of="postertpl"] .hmc[data-wall-id]'); await wait(600);
      const L = tplFiles(); tplPath = TD + '/' + L[0];
      const f = JSON.parse(RT(tplPath)), sc = f.scene, p = sc.poster, txt = JSON.stringify(sc);
      const rd = await ev(sc => { const R = readFig(JSON.stringify(sc), 'strict'); return { rows: R.report.rows.length, poster: !!posterOf(R.scene) }; }, sc);
      await t.shot('tpl-tpls');
      return { pass: L.join() === 'made-up-cells-layout.json' && f.silicodraw === 'poster-template' && f.format === 1 && f.name === 'made-up-cells layout' && !('from' in f) && p.cols === 2 && p.smart.on && p.sections.length >= 5 && p.sections.every(x => !('items' in x))
        && !/Made-up private sentence/.test(txt) && !/result picture/.test(txt) && !/logo picture/.test(txt) && /^data:image\/png/.test((sc.objects.find(o => o.type === 'image' && o.name === 'logo') || {}).src) && /Made-up Meeting 2026/.test(txt) && /Title of the poster/.test(txt) && !('refs' in sc) && rd.rows === 0 && rd.poster,
        got: { L, name: f.name, cols: p.cols, secs: p.sections, rd } };
    });
    // ---------- 3. New poster from the template ----------
    await step('My poster templates: the card shows the name and A1 portrait; opening it gives New poster from “made-up-cells layout” with the size, columns and sections; Create poster opens an ordinary smart poster laid out at first open, with the typed title, the logo and the prompts', async () => {
      const card = await ev(s => { const c = document.querySelector(s); return c && c.textContent; }, P + ' [data-wall-of="postertpl"] .hmc[data-wall-id="' + tplPath + '"]');
      await page.click(P + ' [data-wall-of="postertpl"] .hmc[data-wall-id="' + tplPath + '"]'); await page.waitForSelector('[data-ptt="create"]');
      const sum = await page.textContent('[data-ptt="summary"]'), h = await page.textContent(P + ' [data-ptt-view="tplnew"] h2');
      await page.fill('[data-ptt="title"]', 'A second made-up finding about made-up plants'); await wait(100);
      const fn = await page.inputValue('[data-ptt="file"]'); await t.shot('tpl-start');
      await Promise.all([page.waitForURL(u => String(u).includes('file=' + fn + '.json'), { timeout: 30000 }), page.click('[data-ptt="create"]')]);
      await ready(fn + '.json'); await wait(1800);
      const g = await ev(() => { const p = posterOf(scene), t = scene.objects.find(o => o.name === 'title'); return { cols: p.cols, n: p.sections.length, items: p.sections.every(x => Array.isArray(x.items)), title: t && t.text, logo: scene.objects.some(o => o.type === 'image' && o.name === 'logo'), intro: get(p.sections.find(x => x.role === 'intro').el).text, smart: p.smart.on, rows: readFig(JSON.stringify(scene), 'strict').report.rows.length }; });
      await t.shot('tpl-made');
      return { pass: /made-up-cells layout/.test(card) && /A1 portrait/.test(card) && /made-up-cells layout/.test(h) && /A1 portrait: prints 594 × 841 mm/.test(sum) && /2 columns/.test(sum) && fn === 'poster-a-second-made-up-finding-about-made-up' && g.cols === 2 && g.smart && g.items && /second made-up finding/.test(g.title) && g.logo && /Why this question matters/.test(g.intro) && g.rows === 0, got: { card, sum, fn, g } };
    });
    // ---------- 4. Rename, Duplicate, Move to trash, Put back ----------
    await step('Rename… “Wide made-up layout”: the shown name and the file name change together (the old file is gone, the name inside is new)', async () => {
      await tpls(); await menu('postertpl', tplPath, 'Rename');
      await page.waitForSelector('#akIn'); await page.fill('#akIn', 'Wide made-up layout'); await page.click('#akOk'); await wait(1200);
      const L = tplFiles(), f = EX(TD + '/wide-made-up-layout.json') ? JSON.parse(RT(TD + '/wide-made-up-layout.json')) : {};
      const names = await lis(P + ' [data-wall-of="postertpl"] .hmc[data-wall-id] .hmname, ' + P + ' [data-wall-of="postertpl"] .hmc[data-wall-id] [class*="name"]');
      tplPath = TD + '/wide-made-up-layout.json';
      return { pass: L.join() === 'wide-made-up-layout.json' && f.name === 'Wide made-up layout' && f.format === 1, got: { L, name: f.name, names } };
    });
    await step('Duplicate: “Wide made-up layout (copy)” beside it; Move to trash (asked first) removes the copy from the folder and the wall, and the trash list puts it back', async () => {
      await menu('postertpl', tplPath, 'Duplicate'); await wait(1000);
      const L1 = tplFiles(), cp = TD + '/wide-made-up-layout-copy.json', f = EX(cp) ? JSON.parse(RT(cp)) : {};
      await menu('postertpl', cp, 'Move to trash'); await page.waitForSelector('#akOk'); await page.click('#akOk'); await wait(1200);
      const L2 = tplFiles(), onWall = await page.locator(P + ' [data-wall-of="postertpl"] .hmc[data-wall-id="' + cp + '"]').count();
      await page.click(P + ' [data-wall-trash]'); await wait(800); await t.shot('tpl-trash');
      const tr = await lis(P + ' .sdw-trash .sdw-te b');
      await page.click(P + ' .sdw-trash .sdw-te button:has-text("Put back")'); await wait(1200);
      const L3 = tplFiles();
      return { pass: L1.join() === 'wide-made-up-layout-copy.json,wide-made-up-layout.json' && f.name === 'Wide made-up layout (copy)' && L2.join() === 'wide-made-up-layout.json' && onWall === 0 && tr.some(x => /wide-made-up-layout-copy/.test(x)) && L3.join() === L1.join(), got: { L1, L2, L3, tr, onWall } };
    });
    // ---------- 5. Export and import ----------
    let exported = null;
    await step('Export file…: the template file is downloaded as poster-template-wide-made-up-layout.json and holds the same template', async () => {
      const dl = page.waitForEvent('download', { timeout: 10000 }).catch(() => null); await menu('postertpl', tplPath, 'Export file'); const d = await dl;
      const p = await d.path(); exported = fs.readFileSync(p, 'utf8'); const f = JSON.parse(exported), k = JSON.parse(RT(tplPath));
      return { pass: d.suggestedFilename() === 'poster-template-wide-made-up-layout.json' && f.name === k.name && JSON.stringify(f.scene) === JSON.stringify(k.scene), got: { fn: d.suggestedFilename() } };
    });
    const pick = async (name, text) => {
      const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.click(P + ' [data-act="tpl-import"]')]);
      await fc.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text, 'utf8') });
      await until(() => document.querySelector('[data-ptt="add"]') || (document.querySelector('[data-ptt="msg"]') || {}).textContent, null, 15000); await wait(300);
    };
    await step('Import a template file… with the exported file: the form shows the template and offers the free name “Wide made-up layout (2)”; Add to my templates writes it beside the first', async () => {
      await pick('poster-template-wide-made-up-layout.json', exported);
      const nm = await page.inputValue('[data-ptt="name"]'), rep = await lis('[data-ptt="report"] li'), why = await page.locator('[data-ptt="why"]').count(); await t.shot('tpl-import');
      await page.click('[data-ptt="add"]'); await page.waitForSelector(P + ' [data-wall-of="postertpl"]'); await wait(1000);
      const L = tplFiles(), f = EX(TD + '/wide-made-up-layout-2.json') ? JSON.parse(RT(TD + '/wide-made-up-layout-2.json')) : {};
      return { pass: nm === 'Wide made-up layout (2)' && rep.length >= 3 && why === 0 && L.includes('wide-made-up-layout-2.json') && f.name === 'Wide made-up layout (2)', got: { nm, rep, why, L } };
    });
    await step('Import of a crafted template (a script in a section text, a placed figure in the head, a picture from the network, a plot in a section, a section with items, a comment): only layout comes in; what was cut is named; the saved file holds none of it', async () => {
      const k = JSON.parse(RT(tplPath)), sc = k.scene, sec = sc.poster.sections[0], box = sc.objects.find(o => o.id === sec.el);
      box.text = 'zz <script>alert(1)</script> made-up crafted text';
      sc.objects.push({ id: 'zzc1', type: 'custom', x: 300, y: 60, s: 1, r: 0, w: 50, h: 50, svg: '<rect width="9" height="9"/>', source: 'made-up-cells.json', link: 'zzzz' });
      sc.objects.push({ id: 'zzi1', type: 'image', x: 600, y: 60, s: 1, r: 0, w: 50, h: 50, src: 'https://example.invalid/logo.png' });
      sc.objects.push({ id: 'zzp1', type: 'image', x: box.x, y: box.y, s: 1, r: 0, w: 50, h: 50, src: k.scene.objects.find(o => o.type === 'image').src });
      sc.objects.push({ id: 'zzk1', type: 'comment', x: 10, y: 10, text: 'made-up comment' });
      sec.items = [{ el: 'zzp1' }]; k.name = 'Crafted made-up layout';
      await pick('crafted.json', JSON.stringify(k));
      const why = await lis('[data-ptt="why"] li'); await t.shot('tpl-import-crafted');
      await page.click('[data-ptt="add"]'); await page.waitForSelector(P + ' [data-wall-of="postertpl"]'); await wait(1000);
      const p = TD + '/crafted-made-up-layout.json', f = EX(p) ? RT(p) : '';
      return { pass: why.some(x => /Left out/.test(x) && /picture/.test(x) && /comment/.test(x) && /drawing or placed figure/.test(x)) && !!f && !/<script|example\.invalid|zzc1|zzp1|zzk1|made-up crafted text/.test(f) && /Why this question matters|Text of this section|Who or what/.test(f), got: { why, len: f.length } };
    });
    await step('Files that are no template are refused with a plain sentence and nothing is written: not JSON, another kind of JSON, a template of a newer format', async () => {
      const n0 = tplFiles().length, msgs = [];
      for (const [nm, tx] of [['notes.json', 'not json at all'], ['figure.json', JSON.stringify({ version: 4, w: 100, h: 100, objects: [] })], ['newer.json', JSON.stringify({ silicodraw: 'poster-template', format: 2, name: 'x', scene: {} })]]) {
        await pick(nm, tx); msgs.push(await page.textContent('[data-ptt="msg"]')); await page.click('[data-ptt="cancel"]'); await page.waitForSelector(P + ' [data-wall-of="postertpl"]'); await wait(400);
      }
      return { pass: /not JSON/.test(msgs[0]) && /not a SiliCoDraw poster template/.test(msgs[1]) && /newer SiliCoDraw/.test(msgs[2]) && tplFiles().length === n0, got: msgs };
    });
    // ---------- 6. Esc, dark, phone ----------
    await step('Esc on New poster from a template goes back to My poster templates; Esc there goes back to the Posters wall', async () => {
      await page.click(P + ' [data-wall-of="postertpl"] .hmc[data-wall-id="' + tplPath + '"]'); await page.waitForSelector('[data-ptt="create"]');
      await page.locator('[data-ptt="create"]').focus(); await page.keyboard.press('Escape'); await wait(700);
      const a = await page.locator(P + ' [data-wall-of="postertpl"]').count();
      await page.locator(P + ' [data-wall-of="postertpl"] .hmc[data-wall-id] >> nth=0').focus(); await page.keyboard.press('Escape'); await wait(700);
      const b = await page.locator(P + ' [data-wall-of="posters"]').count();
      return { pass: a === 1 && b === 1, got: { a, b } };
    });
    await step('dark, and 390 × 800: My poster templates and New poster from a template show without sideways scrolling', async () => {
      await size(1366, 900, true); await tpls(); await t.shot('tpl-tpls-dark');
      await size(390, 800, false); await tpls(); await t.shot('tpl-tpls-phone');
      const o1 = await ev(() => document.documentElement.scrollWidth - innerWidth);
      await page.click(P + ' [data-wall-of="postertpl"] .hmc[data-wall-id="' + tplPath + '"]'); await page.waitForSelector('[data-ptt="create"]'); await wait(400); await t.shot('tpl-start-phone');
      const o2 = await ev(() => document.documentElement.scrollWidth - innerWidth);
      await size(1366, 900, false);
      return { pass: o1 <= 1 && o2 <= 1, got: { o1, o2 } };
    });
    await step('390 × 800: the Posters wall (with From my template…), Save layout as a template… and Import a template file… show without sideways scrolling', async () => {
      await size(390, 800, false); await wall(); await t.shot('tpl-wall-phone'); const o = [await ev(() => document.documentElement.scrollWidth - innerWidth)];
      await menu('posters', 'made-up-cells.json', 'Save layout as a template'); await page.waitForSelector('[data-ptt="report"] li'); await wait(300); await t.shot('tpl-save-phone'); o.push(await ev(() => document.documentElement.scrollWidth - innerWidth));
      await page.click('[data-ptt="cancel"]'); await wait(400); await tpls(); await pick('poster-template-wide-made-up-layout.json', exported); await t.shot('tpl-import-phone'); o.push(await ev(() => document.documentElement.scrollWidth - innerWidth));
      await page.click('[data-ptt="cancel"]'); await wait(400); await size(1366, 900, false);
      return { pass: o.every(x => x <= 1), got: o };
    });

    // (round 3, the review of phase 1) the four cases: a labeled icon, a box header and an arrow label in the head (every kept text listed in full, each can be left out);
    // authors and affiliations lines without names (found below the title and made prompts); a full-page background picture (kept as background); a My-icons logo (kept with its drawing)
    await step('Save layout of a made-up poster with a labeled icon, a box header and an arrow label in the head, unnamed authors and affiliations lines, a full-page background picture and a My-icons logo: the form lists every kept text in full with what it is; the icon label left out becomes a neutral prompt; the authors and affiliations become prompts (none of their words in the file); the background picture and the My-icons drawing are kept and named', async () => {
      const y = JSON.parse(RT('made-up-cells.json')), band = y.objects.find(o => o.name === 'title band'), tt = y.objects.find(o => o.name === 'title');
      for (const o of y.objects) { if (o.name === 'authors') { o.name = ''; o.text = 'Made-up Person A, Made-up Person B'; } if (o.name === 'affiliations') { o.name = ''; o.text = 'Made-up Institute of Examples, Made-up City'; } }
      const L0 = 'made.up@example.org, +00 0000 0000, a made-up label that is longer than sixty characters on purpose';
      const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      y.objects.unshift({ id: 'zzbg', type: 'image', x: y.w / 2, y: y.h / 2, s: 1, r: 0, w: y.w, h: y.h, src: png, name: 'page background' });
      y.objects.push({ id: 'zzic', type: 'icon', kind: 'cell', x: band.x - band.w / 2 + 120, y: band.y, s: 1, r: 0, size: 60, c1: '#cfe3f5', c2: '#6f86c8', label: L0, labelSize: 14 },
        { id: 'zzbx', type: 'box', x: band.x + band.w / 2 - 260, y: band.y + band.h / 2 - 60, s: 1, r: 0, w: 220, h: 70, rx: 4, fill: '#ffffff', stroke: '#d1d5db', sw: 1, title: 'Contact Made-Up Person, room 000', text: '', size: 14, titleSize: 14, grow: false },
        { id: 'zzar', type: 'arrow', x: 0, y: 0, x1: band.x - 300, y1: band.y + band.h / 2 - 20, x2: band.x - 100, y2: band.y + band.h / 2 - 20, s: 1, r: 0, label: 'Made-up arrow note', color: '#374151', width: 3, head: 'arrow', tail: 'none' },
        { id: 'zzmy', type: 'icon', kind: 'zzmadeupmine', x: band.x + band.w / 2 - 100, y: band.y - band.h / 2 + 60, s: 1, r: 0, size: 60, c1: '#cfe3f5', c2: '#6f86c8', label: '', labelSize: 14 });
      y.icons = Object.assign({}, y.icons, { zzmadeupmine: { n: 'Made-up mine', svg: '<circle cx="0" cy="0" r="40" fill="#6f86c8"/>' } });
      fs.writeFileSync(path.join(DATA, 'made-up-review.json'), JSON.stringify(y));
      await page.goto(`http://localhost:${t.PORT}/?file=zz-${t.key}.json&tabdev=1`, { waitUntil: 'load' }); await ready('zz-' + t.key + '.json'); await wait(500);
      await wall(); await menu('posters', 'made-up-review.json', 'Save layout as a template'); await page.waitForSelector('[data-ptt="texts"] li');
      const items = await lis('[data-ptt="texts"] li'), rep = (await lis('[data-ptt="report"] li')).join(' | ');
      const i = items.findIndex(x => x.includes(L0)); await page.check('[data-ptt-out="' + i + '"]');
      await page.fill('[data-ptt="name"]', 'made-up review layout'); await page.click('[data-ptt="save"]'); await page.waitForSelector(P + ' [data-wall-of="postertpl"] .hmc[data-wall-id]'); await wait(600);
      const f = JSON.parse(RT(TD + '/made-up-review-layout.json')), sc = f.scene, txt = JSON.stringify(sc), g = id => sc.objects.find(o => o.id === id);
      const R = { listed: i >= 0 && items[i].startsWith('Head, label of an icon') && items.some(x => /^Head, header of a box/.test(x) && x.includes('Contact Made-Up Person, room 000')) && items.some(x => /label of an arrow/.test(x) && x.includes('Made-up arrow note')),
        rep: /Kept: the page background picture/.test(rep) && /1 icon of My icons: kept with its drawing/.test(rep), label: g('zzic') && g('zzic').label === 'Label', header: g('zzbx') && g('zzbx').title === 'Contact Made-Up Person, room 000',
        names: !/Made-up Person A|Made-up Institute of Examples/.test(txt) && sc.objects.some(o => o.name === 'authors') && sc.objects.some(o => o.name === 'affiliations'), bg: !!g('zzbg') && /^data:image\/png/.test(g('zzbg').src), mine: !!(sc.icons && sc.icons.zzmadeupmine && /circle/.test(sc.icons.zzmadeupmine.svg)) && !!g('zzmy') };
      return { pass: Object.values(R).every(Boolean), got: Object.assign(R, { items, rep }) };
    });
    await step('(fu1210b) Layers names never travel unlisted: a head box named “secret-layer-name”, a head picture dropped as “secret-file-name.png” and a section box named “secret-section-name” → the written template file holds none of these names; the names the code finds things by (title band, title, logo) are kept, the box gets a neutral name by zone and kind, the section box its header', async () => {
      const y = JSON.parse(RT('made-up-cells.json')), band = y.objects.find(o => o.name === 'title band'), sec = y.objects.find(o => o.id === y.poster.sections[0].el);
      const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      y.objects.push({ id: 'zzsb', type: 'box', x: band.x + band.w / 2 - 200, y: band.y, s: 1, r: 0, w: 120, h: 60, rx: 4, fill: '#ffffff', stroke: '#d1d5db', sw: 1, text: '', size: 14, grow: false, name: 'secret-layer-name' },
        { id: 'zzsp', type: 'image', x: band.x - band.w / 2 + 300, y: band.y, s: 1, r: 0, w: 80, h: 80, src: png, name: 'secret-file-name.png' });
      sec.name = 'secret-section-name';
      fs.writeFileSync(path.join(DATA, 'made-up-names.json'), JSON.stringify(y));
      await page.goto(`http://localhost:${t.PORT}/?file=zz-${t.key}.json&tabdev=1`, { waitUntil: 'load' }); await ready('zz-' + t.key + '.json'); await wait(500);
      await wall(); await menu('posters', 'made-up-names.json', 'Save layout as a template'); await page.waitForSelector('[data-ptt="name"]');
      await page.fill('[data-ptt="name"]', 'made-up names layout'); await page.click('[data-ptt="save"]'); await page.waitForSelector(P + ' [data-wall-of="postertpl"] .hmc[data-wall-id]'); await wait(600);
      const raw = RT(TD + '/made-up-names-layout.json'), sc = JSON.parse(raw).scene, g = id => sc.objects.find(o => o.id === id);
      const R = { none: !/secret-layer-name|secret-file-name|secret-section-name/.test(raw), band: sc.objects.some(o => o.name === 'title band'), title: sc.objects.some(o => o.name === 'title'),
        box: !!g('zzsb') && g('zzsb').name === 'head box', pic: !!g('zzsp') && g('zzsp').name === 'logo', sec: !!g(sec.id) && g(sec.id).name === String(sec.title || '').trim().toLowerCase() };
      return { pass: Object.values(R).every(Boolean), got: Object.assign(R, { names: sc.objects.map(o => o.name || '').filter(Boolean) }) };
    });
  }
};
