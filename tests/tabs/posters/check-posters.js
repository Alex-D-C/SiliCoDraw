// The Posters tab's click-through check (item 38, phase 1). Run with the checks' runner (shot.js), on a fresh, empty figures folder:
//   rm -rf <scratch>/posters; NOTAB=1 W=1366 H=768 PORT=8940 node shot.js posters tests/tabs/posters/check-posters.js
// What it does, as a person would (README.md beside it lists each step): the empty wall; New poster A0 portrait with the 3-column template
// and A1 landscape with 4 plain columns; the files carry a valid `poster` field; the Poster panel shows, and its check list finds a
// deliberately tiny text and a box off the page, Show it selects each; a workspace plot and a Tables table placed on the poster follow
// their changed sources, while a named version of the poster stands still; the PDF export is the poster's page size (its MediaBox);
// Home's Figures list tags posters; the wall draws posters at their relative sizes; Rename, Duplicate, Move to trash and Put back from the
// wall; a crafted poster file (markup in its title, huge and negative sizes, an unknown choice) is cleaned and injects nothing; screenshots
// at 1366 x 768 and 390 x 800, light and dark. Every file is made up. The result: {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, TREE = process.env.TREE, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('posters-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const W = (p, d) => { fs.mkdirSync(path.dirname(path.join(DATA, p)), { recursive: true }); fs.writeFileSync(path.join(DATA, p), typeof d === 'string' ? d : JSON.stringify(d, null, 1)); };
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8'), EX = p => fs.existsSync(path.join(DATA, p));
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async f => { await page.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1`, { waitUntil: 'load' }); await ready(f); await wait(500); };
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  const tab = k => page.locator(`.sdt[data-tab="${k}"]`);
  const allOptions = async () => {   // the Data workspace's toolbar button, as a user reaches the rules; the choice is remembered in this browser
    const b = tab('workspace').locator('button[data-do="view"]'); await b.waitFor({ timeout: 10000 });
    if (/All options/.test(await b.textContent())) await b.click();
    await tab('workspace').locator('select[aria-label="Kind of rule"]').waitFor({ timeout: 10000 });
  };
  const P = '.sdt[data-tab="posters"]';
  const wall = async () => { await openTab('posters'); if (await page.locator(P + ' [data-wall-back]').count()) await page.click(P + ' [data-wall-back]'); await page.waitForSelector(P + ' [data-wall-of="posters"]'); await wait(900); };
  const cards = () => page.$$eval(P + ' .hmgrid .hmc[data-wall-id]', cs => cs.map(c => ({ id: c.dataset.wallId, name: c.querySelector('.hmnm').textContent, tag: (c.querySelector('.sdw-k') || {}).textContent || '', fresh: c.classList.contains('fresh') })));
  const size = async (w, h, dark) => { await page.setViewportSize({ width: w, height: h }); await page.waitForFunction(p => document.documentElement.classList.contains('phone') === p, w < 700, { timeout: 5000 }).catch(() => {}); await ev(d => fig.prefs({ theme: d ? 'dark' : 'light' }), !!dark); await wait(500); };
  const pageOnly = () => ev(() => { fig.select([]); });
  // the wizard: a size by the start of its name, an orientation, columns, a start, the texts, a file name; Create opens the new poster
  async function newPoster(o) {
    await page.waitForSelector('[data-pw="size"]');
    const v = await ev(s => { const op = [...document.querySelectorAll('[data-pw="size"] option')].find(x => x.textContent.startsWith(s)); return op && op.value; }, o.size);
    await page.selectOption('[data-pw="size"]', v); await wait(150);
    await page.locator('[data-pw="orient"] label', { hasText: o.orient }).first().click(); await wait(100);
    await page.selectOption('[data-pw="cols"]', String(o.cols)); await wait(100);
    if (o.start) await page.locator('[data-pw="start"] input[value="' + o.start + '"]').check().catch(() => {});
    await page.fill('[data-pw="title"]', o.title); await page.fill('[data-pw="authors"]', o.authors || ''); await page.fill('[data-pw="affil"]', o.affil || ''); await page.fill('[data-pw="name"]', o.name);
    if (o.shot) await t.shot(o.shot);
    const sum = await page.locator('[data-pw="summary"]').innerText();
    await Promise.all([page.waitForURL(u => String(u).includes('file=' + o.name + '.json'), { timeout: 30000 }), page.click('[data-pw="create"]')]);
    await ready(o.name + '.json'); await wait(1500);
    return sum;
  }
  page.setDefaultTimeout(12000);

  // ---------- made-up sources: a data set (the workspace's fixture) and a table ----------
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'data/posters-made-up.csv'), "group,value,plate,contaminated\ncontrol,18.2,P1,no\ncontrol,19.5,P2,no\ncontrol,17.9,P3,no\ncontrol,20.1,P1,yes\ncontrol,18.8,P2,no\ncontrol,19,P3,no\ncontrol,21.3,P1,no\ncontrol,17.4,P2,no\ncontrol,35,P3,no\ncontrol,NA,P1,no\ndrug-x,22.4,P1,no\ndrug-x,23.1,P2,no\ndrug-x,21.7,P3,no\ndrug-x,24,P1,no\ndrug-x,22.9,P2,no\ndrug-x,23.6,P3,no\ndrug-x,20.8,P1,yes\ndrug-x,25.2,P2,no\ndrug-x,22.1,P3,no\ndrug-y,19.9,P1,no\ndrug-y,20.6,P2,no\ndrug-y,21.2,P3,no\ndrug-y,18.7,P1,no\ndrug-y,20.3,P2,no\ndrug-y,22,P3,no\ndrug-y,19.4,P1,no\ndrug-y,20.9,P2,no\n");   // (a copy of the workspace check's made-up fixture, kept here so this folder stands alone)
  const TBL = v => ({ format: 1, id: 'e'.repeat(32), title: 'Made-up poster counts', cols: [{ align: 'l' }, { align: 'r' }], head: 1, rows: [{ kind: 'body', cells: [{ t: 'Group' }, { t: 'Worms' }] }, { kind: 'body', cells: [{ t: 'Control' }, { t: String(v) }] }] });

  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('posters-error-end').catch(() => {}); }
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    await size(1366, 768);
    await go('zz-posters.json');
    // ---------- 1. the empty wall ----------
    await step('the empty wall says what a poster is here and offers New poster', async () => {
      await wall(); const E = await ev(s => { const e = document.querySelector(s + ' [data-wall-empty]'); return { shown: !!e && !e.hidden, text: e ? e.innerText : '', newb: !!document.querySelector(s + ' [data-wall-empty] [data-wall-newb="0"]') }; }, P);
      await t.shot('posters-wall-empty-1366');
      return { pass: E.shown && /No posters yet/.test(E.text) && /figure of poster size/.test(E.text) && E.newb && !(await cards()).length, got: E };
    });
    // ---------- 2. New poster: A0 portrait, the 3-column template ----------
    let sumA0 = '';
    await step('New poster: A0 portrait, 3 columns, the editor\'s template, the title, authors and affiliations typed; Create writes the file and opens it', async () => {
      await page.click(P + ' [data-wall-empty] [data-wall-newb="0"]');
      sumA0 = await newPoster({ size: 'A0', orient: 'Portrait', cols: 3, start: 'template', title: 'Made-up worms live longer on a made-up drug', authors: 'Ann Made-Up^{1}, Bob Fictional^{2}', affil: '^{1}Made-up Institute   ^{2}Fictional University', name: 'made-up-a0', shot: 'posters-wizard-1366' });
      return { pass: EX('made-up-a0.json') && /A0 portrait: prints 841 × 1189 mm/.test(sumA0), got: sumA0 };
    });
    await step('the A0 file carries a valid poster field (read back with no report row), the A0 portrait print size, the typed texts and 8 sections in 3 columns', async () => {
      const F = JSON.parse(RT('made-up-a0.json')), R = await ev(f => { const r = readFig(f, 'strict'); return { rows: r.report.rows.filter(x => x.field === 'poster').length, same: JSON.stringify(r.scene.poster) === JSON.stringify(JSON.parse(f).poster) }; }, RT('made-up-a0.json'));
      const title = (F.objects.find(o => o.name === 'title') || {}).text, p = F.poster || {};
      return { pass: R.rows === 0 && R.same && p.v === 1 && p.cols === 3 && p.style === 'boxes' && (p.sections || []).length === 8 && p.sections.every(s => s.col >= 0 && s.col < 3) && F.exportSize === '7.0' && title === 'Made-up worms live longer on a made-up drug', got: { R, p, exportSize: F.exportSize, title } };
    });
    // ---------- 3. the Poster panel ----------
    await step('the Poster panel shows on the Page panel: A0 portrait, 841 × 1189 mm, 3 columns, the check list, the rule-of-thumb line, the fonts line, Export for print and Name this version', async () => {
      await pageOnly(); await page.waitForSelector('#posterSec'); await until(() => !/Checking/.test((document.querySelector('#pstSum') || {}).textContent || ''), null, 8000);
      const T = await ev(() => ({ size: document.querySelector('#pstSize').textContent, all: document.querySelector('#props').innerText }));
      await t.shot('posters-panel-1366');
      return { pass: /A0 portrait, prints 841 × 1189 mm · 3 columns/.test(T.size) && /Poster check/.test(T.all) && /rule of thumb/.test(T.all) && /no source is recorded/.test(T.all) && /The PDF embeds Arial \/ Helvetica, Times and Courier/.test(T.all) && /Export for print \(PDF\)…/.test(T.all) && /Name this version…/.test(T.all), got: T.size };
    });
    let tiny = '', off = '';
    await step('the check list finds a deliberately tiny text (8 px: under 24 pt) and a box off the page; Show it selects each', async () => {
      [tiny, off] = await ev(() => fig.batch(() => [fig.add('text', { x: 300, y: 1000, text: 'Made-up tiny footnote', size: 8 }), fig.add('box', { x: -900, y: -900, w: 120, h: 80 })]));
      await pageOnly(); await page.waitForSelector('#pstAgain'); await page.click('#pstAgain'); await wait(600);
      const rows = await page.$$eval('#pstList .pst-row', rs => rs.map(r => ({ kind: r.dataset.pstKind, id: r.dataset.pstId || '', text: r.innerText })));
      const rt = rows.find(r => r.id === tiny && r.kind === 'text'), ro = rows.find(r => r.id === off && r.kind === 'offpage');
      await page.click(`#pstList .pst-row[data-pst-id="${tiny}"][data-pst-kind="text"] [data-pst-show]`); await wait(300); const s1 = await ev(() => fig.selected());
      await pageOnly(); await page.waitForSelector('#pstList'); await wait(300);
      await page.click(`#pstList .pst-row[data-pst-id="${off}"][data-pst-kind="offpage"] [data-pst-show]`); await wait(300); const s2 = await ev(() => fig.selected());
      const api = await ev(() => fig.posterCheck().map(r => r.kind + ':' + (r.id || '')));
      await ev(ids => fig.remove(ids), [tiny, off]); await pageOnly();
      return { pass: !!rt && /under 24 pt/.test(rt.text) && /Made-up tiny footnote/.test(rt.text) && !!ro && JSON.stringify(s1) === JSON.stringify([tiny]) && JSON.stringify(s2) === JSON.stringify([off]) && api.includes('text:' + tiny) && api.includes('offpage:' + off), got: { rows: rows.slice(0, 12), s1, s2 } };
    });
    // ---------- 4. live: a workspace plot and a Tables table placed on the poster ----------
    let plotId = '', tblId = '', rows0 = 0;
    const live = () => ev(([p, tb]) => { const g = fig.get(), o = g.objects.find(x => x.id === p), b = g.objects.find(x => x.id === tb); return { rows: o ? o.table.trim().split('\n').length - 1 : -1, table: b ? (/73/.test(b.svg) ? 73 : /51/.test(b.svg) ? 51 : 0) : -1 }; }, [plotId, tblId]);
    await step('a workspace plot and a Tables table are placed on the poster (their link tokens recorded under the poster\'s name)', async () => {
      await ev(() => sessionStorage.setItem('fig.tab.workspace.want', 'posters-made-up.csv')); await openTab('workspace');
      await page.waitForSelector('.dw[data-set="posters-made-up.csv"]'); await tab('workspace').locator('button[data-do="plot"]').click(); await wait(1500);
      const o = await ev(() => fig.get().objects.find(x => x.type === 'dplot')); plotId = o && o.id; rows0 = o ? o.table.trim().split('\n').length - 1 : 0;
      await ev(async t => { await SiliCoDrawTabs.store.write('tables/posters-t.json', t); sessionStorage.setItem('fig.tab.tables.open', JSON.stringify({ path: 'tables/posters-t.json' })); }, TBL(51));
      await openTab('tables'); await tab('tables').locator('button[data-act="put"]').click(); await wait(1200);
      const b = await ev(() => fig.get().objects.find(x => x.type === 'custom' && x.source === 'tables/posters-t.json')); tblId = b && b.id;
      await ev(() => fig.home(false)); await wait(1200); await ev(() => flushSave()); await wait(600);
      const st = await ev(([p, tb]) => { const g = fig.get(); return [SiliCoDrawTabs.links.state(g.objects.find(x => x.id === p), 'workspace', 'data/posters-made-up.csv'), SiliCoDrawTabs.links.state(g.objects.find(x => x.id === tb), 'tables', 'tables/posters-t.json')]; }, [plotId, tblId]);
      return { pass: !!plotId && !!tblId && rows0 > 3 && st.join() === 'ok,ok' && (await live()).table === 51, got: { plotId, tblId, rows0, st } };
    });
    // ---------- 5. the print export ----------
    await step('Export for print (PDF)… opens the Export dialog with PDF chosen; the PDF written is the poster\'s page size (MediaBox 841 × 1189 mm)', async () => {
      await pageOnly(); const before = new Set((fs.existsSync(path.join(DATA, 'exports')) ? fs.readdirSync(path.join(DATA, 'exports')) : []));
      await page.locator('#props button', { hasText: 'Export for print (PDF)…' }).click(); await page.waitForSelector('#exFmt');
      const fmt = await ev(() => document.querySelector('#exFmt').value);
      await page.click('#exGo');
      let f = null; for (let i = 0; i < 240 && !f; i++) { await wait(500); f = (fs.existsSync(path.join(DATA, 'exports')) ? fs.readdirSync(path.join(DATA, 'exports')) : []).find(n => /\.pdf$/.test(n) && !before.has(n)); }
      await wait(800); await ev(() => { try { closeModal(); } catch (e) { /* none */ } });
      const b = f ? fs.readFileSync(path.join(DATA, 'exports', f)).toString('latin1') : '', m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(b);
      const w = m ? +m[1] / 72 * 25.4 : 0, h = m ? +m[2] / 72 * 25.4 : 0;
      return { pass: fmt === 'pdf' && !!f && Math.abs(w - 841) < 1 && Math.abs(h - 1189) < 1, got: { fmt, f, mediaBox: m && m.slice(1), mm: [w.toFixed(1), h.toFixed(1)] } };
    });
    // ---------- 6. Name this version (the printed one) ----------
    let vf = '', T0 = '';
    await step('Name this version… on the Poster panel names the printed poster: a version file of its own, with the poster field and the mark', async () => {
      await pageOnly(); await page.locator('#props button', { hasText: 'Name this version…' }).click(); await page.waitForSelector('#nvIn');
      const pre = await page.inputValue('#nvIn'); await page.fill('#nvIn', 'Printed for the made-up meeting'); await page.click('#nvGo'); await wait(1500);
      const L = await ev(() => fig.namedVersions()); vf = (L || [])[0] ? L[0].file : ''; T0 = vf ? RT(vf) : ''; const V = T0 ? JSON.parse(T0) : {};
      return { pass: /^Printed, /.test(pre) && !!vf && !!V.frozen && V.poster && V.poster.v === 1 && V.exportSize === '7.0', got: { pre, vf, mark: V.frozen && V.frozen.name } };
    });
    await t.shot('posters-finished-a0').catch(() => {});
    // ---------- 7. the sources change: the poster follows, the named version stands still ----------
    await go('zz-posters.json');
    await step('the sources change while the poster is closed: the analysis excludes a row (a rule), the table file gets another number', async () => {
      await ev(() => sessionStorage.setItem('fig.tab.workspace.want', 'posters-made-up.csv')); await openTab('workspace'); await page.waitForSelector('.dw[data-set="posters-made-up.csv"]');
      await allOptions();   // the rules sit under All options (the guided view is the default since item 87, round 3)
      await tab('workspace').locator('select[aria-label="Kind of rule"]').selectOption('tukey'); await tab('workspace').locator('button[data-do="rule-apply"]').click(); await wait(1500);
      await ev(async t => { await SiliCoDrawTabs.store.write('tables/posters-t.json', t); }, TBL(73)); await ev(() => fig.home(false)); await wait(800);
      return { pass: RT(vf) === T0, got: 'the named version unchanged on disk: ' + (RT(vf) === T0) };
    });
    await go('made-up-a0.json');
    await step('the poster opened again: its workspace plot and its table follow their sources (the trust rule as for any figure)', async () => {
      const okk = await until(([p, n, tb]) => { const g = fig.get(), o = g.objects.find(x => x.id === p), b = g.objects.find(x => x.id === tb); return o && o.table.trim().split('\n').length - 1 === n - 1 && b && /73/.test(b.svg); }, [plotId, rows0, tblId], 20000);
      return { pass: okk, got: Object.assign(await live(), { rows0 }) };
    });
    await t.shot('posters-finished-a0-followed').catch(() => {});
    await ev(() => flushSave()); await wait(600);
    await go(vf);
    await wait(4000);
    await step('the named version opened: it stands still (the plot and the table as printed, its file unchanged), and it is still a poster', async () => {
      const s = await live(), pv = await ev(() => !!posterOf(scene));
      return { pass: s.rows === rows0 && s.table === 51 && RT(vf) === T0 && pv, got: { s, rows0, same: RT(vf) === T0, pv } };
    });
    // ---------- 8. Home's Figures list ----------
    await go('zz-posters.json');
    await step('(item 81) Home\'s Figures list leaves the poster files out (Posters lists them); a figure without the field is listed, with no "Poster" tag', async () => {
      await ev(() => fig.home('figures')); await page.waitForSelector('.hmc[data-n="zz-posters.json"]');
      const gone = await until(() => !document.querySelector('#hmMain .hmc[data-n="made-up-a0.json"]'), null, 15000);
      const z = await until(() => { const c = document.querySelector('.hmc[data-n="zz-posters.json"]'); return !!c && !!c.querySelector('[data-done]'); }, null, 15000) && await ev(() => document.querySelector('.hmc[data-n="zz-posters.json"] .hmsl').textContent);
      return { pass: gone && typeof z === 'string' && !/Poster/.test(z), got: { gone, zz: z } };
    });
    await ev(() => fig.home(false)); await wait(300);
    // ---------- 9. another preset: A1 landscape, 4 plain columns ----------
    await step('New poster from the wall\'s New card: A1 landscape, 4 columns: the template is not offered (it is made for A0), plain columns are; the file is valid, the page has the sheet\'s shape', async () => {
      await wall(); await page.click(P + ' .hmgrid [data-wall-new="0"]'); await page.waitForSelector('[data-pw="size"]');
      const sum = await newPoster({ size: 'A1', orient: 'Landscape', cols: 4, title: 'A made-up landscape poster', name: 'made-up-a1', shot: 'posters-wizard-a1-1366' });
      const F = JSON.parse(RT('made-up-a1.json')), g = await ev(() => ({ gap: sheetGap(), poster: fig.get().poster, size: posterSize().name, rows: readFig(JSON.stringify(fig.get()), 'strict').report.rows.filter(x => x.field === 'poster').length }));
      return { pass: /The template is made for A0/.test(sum) && F.exportSize === '7.3' && F.poster.cols === 4 && F.poster.sections.length >= 8 && !g.gap && g.size === 'A1 landscape' && g.rows === 0 && F.objects.some(o => o.name === 'title' && o.text === 'A made-up landscape poster'), got: { sum, exportSize: F.exportSize, cols: F.poster.cols, n: F.poster.sections.length, g } };
    });
    await step('the A1 poster\'s panel says A1 landscape, 841 × 594 mm, 4 columns', async () => {
      await pageOnly(); await page.waitForSelector('#pstSize'); const s = await page.locator('#pstSize').innerText();
      await t.shot('posters-panel-a1-1366');
      return { pass: /A1 landscape, prints 841 × 594 mm · 4 columns/.test(s), got: s };
    });
    // ---------- 10. the wall: relative true sizes, actions ----------
    await step('the wall lists the two posters and the named version, tagged with their size; the cards show each poster at its true size relative to the others (A1 half as tall as A0 portrait) beside a person', async () => {
      await wall(); const C = await cards();
      await ev(s => { for (const c of document.querySelectorAll(s + ' .hmc[data-wall-id]')) c.scrollIntoView({ block: 'nearest' }); }, P); await wait(800);
      const R = await ev(s => { const r = id => { const e = document.querySelector(s + ' .hmc[data-wall-id="' + id + '"] [data-pst-sheet]'); return e ? { h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width, mm: e.dataset.mm } : null; }; return { a0: r('made-up-a0.json'), a1: r('made-up-a1.json'), man: document.querySelectorAll(s + ' .pst-man').length }; }, P);
      await t.shot('posters-wall-1366');
      const tag = id => (C.find(c => c.id === id) || {}).tag;
      return { pass: C.length === 3 && tag('made-up-a0.json') === 'A0 portrait' && tag('made-up-a1.json') === 'A1 landscape' && tag(vf) === 'Named version' && R.a0 && R.a1 && Math.abs(R.a1.h / R.a0.h - 594 / 1189) < .06 && Math.abs(R.a1.w / R.a0.w - 841 / 841) < .08 && R.man >= 2, got: { C, R } };
    });
    const menuPick = async (id, label) => { await page.locator(P + ' .hmc[data-wall-id="' + id + '"]').click({ button: 'right' }); await page.waitForSelector('#ctxMenu.open'); const items = await page.$$eval('#ctxMenu.open button', bs => bs.map(b => b.textContent)); await page.locator('#ctxMenu.open button', { hasText: label }).first().click(); await wait(300); return items; };
    await step('Rename from the wall (the editor\'s rename: the file, the card, the named version\'s working figure follow)', async () => {
      const items = await menuPick('made-up-a0.json', 'Rename'); await page.waitForSelector('#akIn'); await page.fill('#akIn', 'made-up-a0-renamed'); await page.keyboard.press('Enter'); await wait(1200);
      const C = await cards(), of = JSON.parse(RT(vf)).frozen.of;
      return { pass: JSON.stringify(items) === JSON.stringify(['Open', 'Save layout as a template…', 'Rename…', 'Duplicate', 'Move to trash'])   /* (item 108: Save layout as a template… after Open) */ && EX('made-up-a0-renamed.json') && !EX('made-up-a0.json') && C.some(c => c.id === 'made-up-a0-renamed.json' && c.fresh) && of === 'made-up-a0-renamed.json', got: { items, C, of } };
    });
    await step('Duplicate from the wall makes a copy (the editor\'s Duplicate), shown for a moment', async () => {
      await menuPick('made-up-a0-renamed.json', 'Duplicate'); await wait(1200); const C = await cards();
      return { pass: EX('made-up-a0-renamed-copy.json') && C.some(c => c.id === 'made-up-a0-renamed-copy.json' && c.fresh) && JSON.parse(RT('made-up-a0-renamed-copy.json')).poster.v === 1, got: C };
    });
    await step('Move to trash from the wall (asked first), In the trash (1)…, Put back', async () => {
      await menuPick('made-up-a0-renamed-copy.json', 'Move to trash'); await page.waitForSelector('#akOk'); await page.click('#akOk'); await wait(1200);
      const C = await cards(), tl = await page.locator(P + ' [data-wall-trash]').innerText(), gone = !EX('made-up-a0-renamed-copy.json') && EX('trash/made-up-a0-renamed-copy.json');
      await page.click(P + ' [data-wall-trash]'); await wait(800); const tb = await page.locator(P + ' [data-wall-trashbox]').innerText();
      await page.locator(P + ' [data-wall-trashbox] .sdw-te', { hasText: 'made-up-a0-renamed-copy' }).locator('button', { hasText: 'Put back' }).click(); await wait(1200);
      const C2 = await cards(); await page.click(P + ' [data-wall-trashclose]').catch(() => {});
      return { pass: gone && !C.some(c => c.id === 'made-up-a0-renamed-copy.json') && /In the trash \(1\)…/.test(tl) && /made-up-a0-renamed-copy/.test(tb) && C2.some(c => c.id === 'made-up-a0-renamed-copy.json') && EX('made-up-a0-renamed-copy.json'), got: { tl, tb: tb.slice(0, 200), n: C2.length } };
    });
    await step('Open from the wall opens that poster in the editor', async () => {
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-a0-renamed.json'), { timeout: 30000 }), page.locator(P + ' .hmc[data-wall-id="made-up-a0-renamed.json"]').click()]);
      await ready('made-up-a0-renamed.json'); return { pass: await ev(() => !fig.home() && !!posterOf(scene)) };
    });
    // ---------- 11. a crafted poster file ----------
    const MARK = '<img src=x onerror="window.__pmark=1"><b>bold</b>';
    W('zz-crafted-poster.json', { version: 4, w: -5, h: 3370, bg: '#ffffff', exportSize: '7.0', exportMm: 1e12,
      poster: { v: 1, cols: 1e9, style: '<script>window.__pmark=2</script>', gapMm: -5, marginMm: 'wide', sections: [{ id: 'x', role: 'intro', el: '"><img src=x onerror=1>' }, { id: '<b>', role: 'zzz' }], checks: { off: ['<i>'] }, extra: MARK },
      objects: [{ id: 't1', type: 'text', name: 'title', x: 800, y: 200, text: MARK, size: 88 }] });
    await step('a crafted poster file on the wall: its markup stays text, nothing is made from it or run; it is listed (its field was cleaned, not trusted)', async () => {
      await go('zz-posters.json'); await ev(() => { window.__pmark = 0; }); await wall();
      await ev(s => { for (const c of document.querySelectorAll(s + ' .hmc[data-wall-id]')) c.scrollIntoView({ block: 'nearest' }); }, P); await wait(800);
      const X = await ev(s => { const c = document.querySelector(s + ' .hmc[data-wall-id="zz-crafted-poster.json"]'), w = document.querySelector(s + ' [data-wall-of]'); return { card: !!c, made: w.querySelectorAll('img, script, b, i').length, mark: window.__pmark }; }, P);
      return { pass: X.card && X.made === 0 && X.mark === 0, got: X };
    });
    await step('the crafted poster opened: the field is cleaned (cols 3, style boxes, gap 15, no margin, no sections but none bad, no unknown part), fig.check names the repairs, the panel shows text only, nothing ran', async () => {
      await go('zz-crafted-poster.json'); await ev(() => { window.__pmark = 0; }); await pageOnly(); await page.waitForSelector('#posterSec'); await wait(800);
      const g = await ev(() => ({ poster: fig.get().poster, w: fig.get().w, mm: fig.get().exportMm, rows: fig.check().filter(r => /poster/.test(r.msg)).length, made: document.querySelectorAll('#props img, #props script').length, said: (document.querySelector('#posterSec') || {}).textContent || '', mark: window.__pmark }));
      const p = g.poster || {};
      return { pass: p.v === 1 && p.cols === 3 && p.style === 'boxes' && p.gapMm === 15 && p.marginMm === 20 && Array.isArray(p.sections) && p.sections.length === 0 && !('checks' in p) && !('extra' in p) && g.w > 0 && g.mm <= 5000 && g.rows >= 1 && g.mark === 0, got: g };
    });
    // ---------- 12. phone and dark ----------
    await go('zz-posters.json');
    for (const z of [{ w: 1366, h: 768, dark: true }, { w: 390, h: 800 }, { w: 390, h: 800, dark: true }]) {
      const tg = z.w + (z.dark ? '-dark' : '');
      await step('wall and wizard at ' + tg + ': the cards and the wizard fit the width (no sideways scroll), screenshots', async () => {
        await size(z.w, z.h, z.dark); await wall(); await wait(600);
        const a = await ev(() => ({ doc: document.scrollingElement.scrollWidth <= innerWidth + 1, main: (() => { const m = document.getElementById('hmMain'); return !m || m.scrollWidth <= m.clientWidth + 1; })() }));
        await t.shot('posters-wall-' + tg);
        await page.click(P + ' .hmgrid [data-wall-new="0"]'); await page.waitForSelector('[data-pw="size"]'); await wait(400);
        const b = await ev(() => { const m = document.getElementById('hmMain'); const btn = document.querySelector('[data-pw="create"]').getBoundingClientRect(); return { main: !m || m.scrollWidth <= m.clientWidth + 1, btn: btn.width > 0 && btn.right <= innerWidth + 1 }; });
        await t.shot('posters-wizard-' + tg);
        await page.click(P + ' [data-wall-back]'); await wait(300);
        return { pass: a.doc && a.main && b.main && b.btn, got: { a, b } };
      });
    }
    await step('the panel in dark mode (screenshot)', async () => {
      await size(1366, 768, true); await go('made-up-a1.json'); await pageOnly(); await page.waitForSelector('#posterSec'); await wait(900); await t.shot('posters-panel-1366-dark');
      return { pass: true };
    });
    await size(1366, 768, false);
    await step('no uncaught error in the page', async () => ({ pass: !perr.length, got: perr }));
  }
};
