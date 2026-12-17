// Plot colors and look where people look for them (round plotstyle, item 126, 2026-12-15). A step file for the checks' runner (shot.js or shot-fx.js),
// at the tester's screen size, on a fresh figures folder (it writes its own made-up files first):
//   rm -rf <scratch>/workspace; NOTAB=1 W=1366 H=768 ... box.sh workspace node tabs-tools/shot.js workspace ../release/tests/tabs/data/check-plotstyle.js
// All data is made up (groups Control, Treatment A; Site 1 to Site 5). Real clicks and keys. What each step proves:
// - the guided view's Plot panel: one new row (Colors: a round swatch per group, in plot order, named by the group, and a Palette select) and three
//   fewer buttons (Rename, Duplicate, Delete under one More button, which Escape closes); no Look section there
// - a swatch is a button reached by Tab; Enter opens the editor's color field in a small dialog named after the group; Escape closes it and puts the
//   focus back on the swatch; a color picked there changes the preview at once and is kept as the plot's own `colors` line
// - Put in carries the colors; a later update from here that does not touch colors keeps a color set in the figure; a color changed here reaches the
//   placed plot for that group only, and a look value set in the figure stays
// - All options: Rename, Duplicate and Delete as before; a Look section under the Colors row, closed at first and remembered open; a text size set
//   there reaches the placed plot
// - Palette Okabe–Ito on a 5-group plot writes 5 lines; Default takes them away; "Use for every plot in this file" sets the figure's series colors
// - the editor's side panel of a data plot: Colors first, then Data, Statistics, Look, with Look's rows under fixed headings in one order for dot, bar,
//   box, line, survival, heat map and counts plots; every row the kind uses is still there under its own field and label; the typed colors at the end
//   of Look as "colors as text"; colors the program made (a volcano's classes, anomalies above and below a base) show as swatches and change there
// - a figure saved before this round draws byte for byte the same SVG as the program before it drew (ref-plotstyle-old.json, made by
//   make-ref-plotstyle.js on that program, per browser engine), and opening and saving it rewrites no field
// - (v2, 2026-12-15) a placement made before this round (no record of what was sent) keeps every color set in the figure through a kind change, an
//   error-bar change and "Show the participants instead"; a new placement whose color was changed in the figure keeps it when another group's color is
//   changed here; a group added to the data later leaves the colors of the others alone on both sides; "use for chart series" writes nothing into data
//   plots (they draw in the palette); group names with a line break, ':' or '|', a trailing space or no name at all: one rule for writing and matching
// Returns {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('plotstyle-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async f => { await page.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1`, { waitUntil: 'load' }); await ready(f); await wait(900); };
  const openTab = async k => { await ev(k => SiliCoDrawTabs.show(k), k); await until(k => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === k) && document.querySelector('.sdt[data-tab="' + k + '"]').isConnected, k, 20000); await wait(600); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const W = () => ev(() => { const w = window.__sdtWorkspace; return w && w.A() ? { plots: w.plots(), sel: w.plotSel(), placed: w.A().placed || [] } : null; });
  const openSet = async n => { await ev(n => sessionStorage.setItem('fig.tab.workspace.want', n), n); await openTab('workspace'); await ev(n => window.__sdtWorkspace.open(n), n); await page.waitForSelector('.dw[data-set="' + n + '"]', { timeout: 15000 }); await wait(900); };
  const obj = id => ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? JSON.parse(JSON.stringify(o)) : null; }, id);
  const cmap = t => { const M = {}; String(t || '').split('\n').forEach(l => { const m = /^(.*?)\s*[:|]\s*(#[0-9a-f]{3,8})\s*$/i.exec(l.trim()); if (m) M[m[1].trim()] = m[2].toLowerCase(); }); return M; };
  const active = () => ev(() => { const a = document.activeElement; return a ? { tag: a.tagName, sw: a.dataset.dpSw || '', where: (a.closest('.dpcolors') || { dataset: {} }).dataset.dpWhere || '', pop: !!a.closest('#dpcpop'), dodo: a.dataset.do || '', label: a.getAttribute('aria-label') || '' } : null; });
  const popOpen = () => ev(() => { const p = document.getElementById('dpcpop'); return p ? p.getAttribute('aria-label') : ''; });
  const prevHas = hex => ev(h => { const p = document.querySelector('.sdt[data-tab="workspace"] [data-pan="plot"] .dw-prev'); if (!p) return false; const s = (p.shadowRoot ? p.shadowRoot.innerHTML : p.innerHTML).toLowerCase(); return s.includes(h) || s.includes(encodeURIComponent(h).toLowerCase()); }, hex);
  // a palette color of the picker other than the ones given
  const pickOther = async not => { const hs = await ev(() => [...document.querySelectorAll('#dpcpop .fsw button')].map(b => b.title.toLowerCase())); const h = hs.find(x => !not.includes(x)); await page.click('#dpcpop .fsw button[title="' + h + '"]'); return h; };
  page.setDefaultTimeout(15000);
  const TWO = 'ps-two-made-up.csv', FIVE = 'ps-five-made-up.csv', FIG = 'ps-fig.json', KINDS = 'ps-kinds.json', OLD = 'ps-old.json', REP = 'ps-rep-made-up.csv', NAMES = 'ps-names-made-up.csv';
  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('plotstyle-error-end').catch(() => {}); }
  S.push({ name: 'no uncaught error in the page', pass: !perr.length, got: perr.slice(0, 4) });
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
    const two = ['group,value'], five = ['group,yield'];
    [5.1, 5.6, 4.9, 5.3, 5.8, 5.0].forEach(v => two.push('Control,' + v)); [6.4, 6.9, 7.1, 6.2, 6.8, 7.4].forEach(v => two.push('Treatment A,' + v));
    for (let s = 1; s <= 5; s++) [0, 1, 2, 3].forEach(k => five.push('Site ' + s + ',' + (10 + s * 1.5 + k * 0.4).toFixed(1)));
    fs.writeFileSync(path.join(DATA, 'data', TWO), two.join('\n') + '\n'); fs.writeFileSync(path.join(DATA, 'data', FIVE), five.join('\n') + '\n');
    const rep = ['participant,group,value']; for (let i = 1; i <= 8; i++) for (let k = 0; k < 3; k++) rep.push('P' + i + ',' + (i <= 4 ? 'Control' : 'Treatment A') + ',' + (5 + (i % 4) * 0.7 + k * 0.4 + (i > 4 ? 2 : 0)).toFixed(1));
    fs.writeFileSync(path.join(DATA, 'data', REP), rep.join('\n') + '\n');
    const nm = ['group,value']; for (const [g, v] of [['"Site\nNorth"', 5], ['"Plot A: B"', 6], ['"Trailing "', 7]]) for (let k = 0; k < 3; k++) nm.push(g + ',' + (v + k * 0.3).toFixed(1));
    fs.writeFileSync(path.join(DATA, 'data', NAMES), nm.join('\n') + '\n');
    const blank = n => fs.writeFileSync(path.join(DATA, n), JSON.stringify({ version: 4, w: 1600, h: 900, bg: '#ffffff', objects: [{ id: 'made-up-title', type: 'text', x: 800, y: 60, text: 'Made-up figure', size: 36 }] }));
    blank(FIG); blank(KINDS);
    fs.copyFileSync(path.join(__dirname, 'fixture-plotstyle-old.json'), path.join(DATA, OLD));
    await page.setViewportSize({ width: 1366, height: 768 });
    await go(FIG);
    await ev(() => { try { localStorage.removeItem('fig.tab.workspace.view'); localStorage.removeItem('fig.tab.workspace.look'); } catch (e) { /* none */ } });
    await openSet(TWO);

    // ---------- 1. the guided view: one row more, three buttons fewer ----------
    await step('guided view: the Plot panel has one Colors row under the preview (a swatch per group in plot order, named Control and Treatment A, and a Palette select) and no Look section', async () => {
      const R = await ev(() => { const p = document.querySelector('.sdt[data-tab="workspace"] [data-pan="plot"]'), r = p && p.querySelectorAll('.dpcolors[data-dp-where="data"]'), pv = p && p.querySelector('.dw-prev');
        return { rows: r ? r.length : -1, sw: r && r[0] ? [...r[0].querySelectorAll('.dpsw')].map(b => b.getAttribute('aria-label') + '|' + b.title) : [], pal: !!(r && r[0] && r[0].querySelector('select[aria-label="Palette"]')), under: !!(pv && r && r[0] && pv.nextElementSibling === r[0]), look: p ? p.querySelectorAll('[data-other="look"]').length : -1 }; });
      await q('[data-pan="plot"]').scrollIntoViewIfNeeded(); await t.shot('plotstyle-guided');
      return { pass: R.rows === 1 && R.sw.join() === 'Control|Control,Treatment A|Treatment A' && R.pal && R.under && R.look === 0, got: R };
    });
    await step('…and three fewer buttons: New plot, Add the plots that fit and More are the plot list\'s buttons; Rename, Duplicate and Delete are not shown until More is pressed', async () => {
      const vis = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] .dw-plots > .dw-row button')].filter(b => b.offsetParent !== null).map(b => b.dataset.do));
      return { pass: vis.join() === 'plot-new,plots-fit,plot-more', got: vis };
    });
    await step('More shows Rename, Duplicate and Delete (the focus on Rename); Escape folds them away and puts the focus back on More', async () => {
      await q('button[data-do="plot-more"]').click(); await wait(200);
      const a = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] .dw-more-m button')].filter(b => b.offsetParent !== null).map(b => b.dataset.do)), f1 = await active(), ex = await q('button[data-do="plot-more"]').getAttribute('aria-expanded');
      await page.keyboard.press('Escape'); await wait(200);
      const b = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] .dw-more-m button')].filter(b => b.offsetParent !== null).length), f2 = await active();
      return { pass: a.join() === 'plot-rename,plot-dup,plot-delete' && f1.dodo === 'plot-rename' && ex === 'true' && b === 0 && f2.dodo === 'plot-more', got: { a, f1, ex, b, f2 } };
    });
    // ---------- 2. the keyboard and the picker ----------
    await step('the swatches are buttons reached by Tab, each named by its group; Enter opens the color dialog named “Color of Control” with the focus in it; Escape closes it and the focus is on the swatch again', async () => {
      await q('.dpcolors[data-dp-where="data"] [data-dp-sw="0"]').focus(); await page.keyboard.press('Tab'); const f1 = await active();
      await page.keyboard.press('Shift+Tab'); const f0 = await active();
      await page.keyboard.press('Enter'); await wait(300); const dlg = await popOpen(), f2 = await active();
      await page.keyboard.press('Escape'); await wait(300); const gone = !(await popOpen()), f3 = await active(), still = await ev(() => !!document.querySelector('.sdt[data-tab="workspace"] [data-pan="plot"]'));
      return { pass: f1.sw === '1' && f1.label === 'Treatment A' && f0.sw === '0' && dlg === 'Color of Control' && f2.pop && gone && f3.sw === '0' && f3.where === 'data' && still, got: { f1, f0, dlg, f2, gone, f3 } };
    });
    let c1 = '';
    await step('a click on the Control swatch and a color in its dialog: the preview changes at once and the plot keeps “Control: <color>” as its own colors line', async () => {
      const was = await q('.dpcolors[data-dp-where="data"] [data-dp-sw="0"]').evaluate(b => getComputedStyle(b).getPropertyValue('--c').trim().toLowerCase());
      await q('.dpcolors[data-dp-where="data"] [data-dp-sw="0"]').click(); await wait(250); await t.shot('plotstyle-picker');
      c1 = await pickOther([was]); await wait(900);
      const w = await W(), M = cmap(w.plots[0].colors), sw = await q('.dpcolors[data-dp-where="data"] [data-dp-sw="0"]').evaluate(b => getComputedStyle(b).getPropertyValue('--c').trim().toLowerCase());
      return { pass: !!c1 && M.Control === c1 && Object.keys(M).length === 1 && sw === c1 && await prevHas(c1) && !(await popOpen()), got: { was, c1, colors: w.plots[0].colors, sw } };
    });
    // ---------- 3. into the figure, and the two directions of an update ----------
    let el = '';
    await step('Put in places a plot with that color (its colors line for Control)', async () => {
      await q('button[data-do="plot"]').click(); await until(() => (window.__sdtWorkspace.A().placed || []).length === 1); await wait(900);
      el = (await W()).placed[0].element; const o = await obj(el);
      return { pass: !!o && cmap(o.colors).Control === c1, got: o && o.colors };
    });
    await step('a color and a y max set in the figure stay when the plot is updated from here without touching colors (error bars to SEM): the update itself arrives', async () => {
      await ev(id => fig.update(id, { colors: 'Control: #123456\nTreatment A: #654321', ymax: '20' }), el); await wait(500);
      await q('select[aria-label="Error bars"]').selectOption('sem'); await wait(1500);
      const o = await obj(el);
      return { pass: o.err === 'sem' && o.colors === 'Control: #123456\nTreatment A: #654321' && o.ymax === '20', got: { err: o.err, colors: o.colors, ymax: o.ymax } };
    });
    let c2 = '';
    await step('a color changed here after placing (Treatment A): the placed plot takes it for Treatment A only; Control keeps the figure\'s color and y max stays', async () => {
      const was = await q('.dpcolors[data-dp-where="data"] [data-dp-sw="1"]').evaluate(b => getComputedStyle(b).getPropertyValue('--c').trim().toLowerCase());
      await q('.dpcolors[data-dp-where="data"] [data-dp-sw="1"]').click(); await wait(250); c2 = await pickOther([was, '#654321']); await wait(1500);
      const o = await obj(el), M = cmap(o.colors);
      return { pass: M['Treatment A'] === c2 && M.Control === '#123456' && o.ymax === '20' && o.err === 'sem', got: { colors: o.colors, ymax: o.ymax } };
    });
    // ---------- 4. All options: the three buttons as before, and Look ----------
    await step('All options: Rename, Duplicate and Delete shown as before (no More); a Look section under the Colors row, closed at first', async () => {
      await q('button[data-do="view-all"]').first().click(); await wait(1200);
      const R = await ev(() => { const p = document.querySelector('.sdt[data-tab="workspace"] [data-pan="plot"]'), c = p.querySelector('.dpcolors'), l = p.querySelector('details[data-other="look"]');
        return { btns: [...p.querySelectorAll('.dw-plots > .dw-row button')].filter(b => b.offsetParent !== null).map(b => b.dataset.do), look: !!l, open: l ? l.open : null, after: !!(c && l && c.nextElementSibling === l) }; });
      return { pass: R.btns.join() === 'plot-new,plots-fit,plot-rename,plot-dup,plot-delete' && R.look && R.open === false && R.after, got: R };
    });
    await step('Look opened: y range and scale, text sizes, line width, point radius, legend and group order (for a dot plot: no legend); a label size typed there reaches the placed plot; y max set in the figure stays; Look stays open after a redraw', async () => {
      await q('details[data-other="look"] > summary').click(); await wait(300);
      const have = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] details[data-other="look"] [data-look]')].map(n => n.dataset.look));
      await q('details[data-other="look"] input[aria-label="label size"]').fill('15'); await q('details[data-other="look"] input[aria-label="label size"]').press('Enter'); await q('details[data-other="look"] input[aria-label="label size"]').dispatchEvent('change'); await wait(1500);
      await q('details[data-other="look"]').scrollIntoViewIfNeeded(); await t.shot('plotstyle-look');
      const o = await obj(el), w = await W(), open = await ev(() => { const l = document.querySelector('.sdt[data-tab="workspace"] details[data-other="look"]'); return !!(l && l.open); });
      return { pass: have.join() === 'ymin,ymax,yscale,labelSize,tickSize,lineW,pointR,order' && o.labelSize === 15 && o.ymax === '20' && w.plots[0].look && w.plots[0].look.labelSize === 15 && open, got: { have, labelSize: o.labelSize, ymax: o.ymax, look: w.plots[0].look, open } };
    });
    await step('(v2) a group added to the data after placing (a corrected file with Treatment B): Control and Treatment A keep their colors in the figure (the figure\'s and the one chosen here) and here; Treatment B gets a color of its own', async () => {
      const o0 = await obj(el), d0 = (await W()).plots[0].colors;
      const corr = ['group,value']; [5.1, 5.6, 4.9, 5.3, 5.8, 5.0].forEach(v => corr.push('Control,' + v)); [6.4, 6.9, 7.1, 6.2, 6.8, 7.4].forEach(v => corr.push('Treatment A,' + v)); [8.1, 8.4, 7.9].forEach(v => corr.push('Treatment B,' + v));
      const cp = path.join(DATA, 'ps-two-corrected-made-up.csv'); fs.writeFileSync(cp, corr.join('\n') + '\n');
      await q('input[aria-label="A corrected file"]').setInputFiles(cp); await page.waitForSelector('.dw [data-form="import"]');
      await q('input[aria-label="Reason for the new version"]').fill('made-up: a third group'); await q('button[data-do="import-ok"]').click();
      await until(() => window.__sdtWorkspace.A().versions.length === 2); await until(id => { const o = fig.get().objects.find(x => x.id === id); return o && /Treatment B/.test(o.table); }, el); await wait(1200);
      const o = await obj(el), d = (await W()).plots[0], M = cmap(o.colors), sw = await q('.dpcolors[data-dp-where="data"] .dpsw').evaluateAll(b => b.map(x => x.getAttribute('aria-label') + '=' + getComputedStyle(x).getPropertyValue('--c').trim().toLowerCase()));
      return { pass: /Treatment B/.test(o.table) && o.colors === o0.colors && M.Control === '#123456' && M['Treatment A'] === c2 && d.colors === d0 && sw.length === 3 && sw[0] === 'Control=' + c1 && sw[1] === 'Treatment A=' + c2 && /^Treatment B=#/.test(sw[2]) && ![c1, c2].includes(sw[2].split('=')[1]), got: { colors: o.colors, was: o0.colors, tab: d.colors, sw } };
    });
    // ---------- 5. palettes ----------
    await openSet(FIVE);
    await step('a 5-group plot: Palette Okabe–Ito writes 5 colors lines, one per site in plot order, in the palette\'s order', async () => {
      await q('.dpcolors[data-dp-where="data"] select[aria-label="Palette"]').selectOption('okabe'); await wait(1200);
      const w = await W(), d = w.plots[0], L = String(d.colors || '').split('\n'), sw = await q('.dpcolors[data-dp-where="data"] .dpsw').evaluateAll(b => b.map(x => getComputedStyle(x).getPropertyValue('--c').trim().toLowerCase()));
      return { pass: L.length === 5 && L.join('|') === 'Site 1: #0072b2|Site 2: #e69f00|Site 3: #009e73|Site 4: #cc79a7|Site 5: #56b4e9' && sw.join() === '#0072b2,#e69f00,#009e73,#cc79a7,#56b4e9', got: { colors: d.colors, sw } };
    });
    await step('…Default takes them away (the plot has no colors of its own again)', async () => {
      await q('.dpcolors[data-dp-where="data"] select[aria-label="Palette"]').selectOption('-default'); await wait(1200);
      const d = (await W()).plots[0];
      return { pass: !d.colors && !d.color, got: d };
    });
    await step('…Paul Tol bright, then “Use for every plot in this file”: the open figure\'s series colors are the five swatches\' colors', async () => {
      await q('.dpcolors[data-dp-where="data"] select[aria-label="Palette"]').selectOption('tolb'); await wait(1200);
      const sw = await q('.dpcolors[data-dp-where="data"] .dpsw').evaluateAll(b => b.map(x => getComputedStyle(x).getPropertyValue('--c').trim().toLowerCase()));
      await q('.dpcolors[data-dp-where="data"] select[aria-label="Palette"]').selectOption('-file'); await wait(1200);
      const sp = await ev(() => fig.get().seriesPal || null);
      return { pass: Array.isArray(sp) && sp.join() === sw.join() && sw.join() === '#4477aa,#ee6677,#228833,#ccbb44,#66ccee', got: { sw, sp } };
    });
    await step('(v2) a new placement: a color changed in the figure (Site 1), then another group\'s color changed here (Site 2): only Site 2 changes in the figure; Site 1 keeps the figure\'s color, Sites 3 to 5 keep theirs', async () => {
      await q('button[data-do="plot"]').click(); await until(() => (window.__sdtWorkspace.A().placed || []).length === 1); await wait(900);
      const id = (await W()).placed[0].element; await ev(id => { const o = fig.get().objects.find(x => x.id === id); fig.update(id, { colors: dpColorsSet(o.colors, [['Site 1', '#101010']]) }); }, id); await wait(500);
      const o0 = await obj(id); await q('.dpcolors[data-dp-where="data"] [data-dp-sw="1"]').click(); await wait(250); const h = await pickOther(['#ee6677', '#101010']); await wait(1500);
      const o = await obj(id), M = cmap(o.colors), M0 = cmap(o0.colors);
      return { pass: M['Site 1'] === '#101010' && M['Site 2'] === h && ['Site 3', 'Site 4', 'Site 5'].every(k => M[k] === M0[k]) && Object.keys(M).length === 5, got: { before: o0.colors, after: o.colors, h } };
    });
    await ev(() => fig.home(false)); await wait(1200);

    // ---------- 6. the editor's side panel ----------
    await go(KINDS);
    const ORDER = ['cmap', 'zmin', 'zmax', 'zlabel', 'mzShade', 'kind', 'colXErr', 'colYErr', 'colGrad', 'mirror', 'layout', 'clust', 'clLink', 'clDist', 'zrow', 'showN', 'nLabel', 'atRisk', 'hrText', 'lim', 'model', 'bwRule',
      'center', 'err', 'whisk', 'points', 'meanLine', 'fit', 'band', 'marks', 'medLine', 'lineW', 'pointR', 'xlabel', 'ylabel', 'ymin', 'ymax', 'yscale', 'xrev', 'htrans', 'yrel', 'y2label', 'facets', 'areaMode', 'xbands', 'refLines', 'vmarks',
      'labelSize', 'tickSize', 'peakProm', 'labN', 'pctLab', 'estLab', 'legend', 'order', 'likSort', 'endLabels', 'sortBy', 'w', 'h', 'color', 'colors'];
    const panelOf = id => ev(([id, ORDER]) => { fig.select([id]); const P = document.querySelector('#props'), o = fig.get().objects.find(x => x.id === id);
      const secs = [...P.querySelectorAll('details.dpsec')].map(d => d.dataset.dpSec), looks = [...P.querySelectorAll('details.dpsec[data-dp-sec="look"] h4')].map(h => h.dataset.dpLook);
      const keys = [...P.querySelectorAll('details.dpsec .row [data-k]')].map(n => n.dataset.k).filter(k => ORDER.includes(k)), want = SCHEMA.dplot.map(s => s[0]).filter(k => !dpOff(o, k));
      const lookRows = [...P.querySelectorAll('details.dpsec[data-dp-sec="look"] .row')], last = lookRows[lookRows.length - 1], firstSec = P.querySelector('details.dpsec'), nameRow = P.querySelector('.row [data-k="name"]');
      const stray = [...P.querySelectorAll('.row [data-k]')].filter(n => ORDER.includes(n.dataset.k) && !n.closest('details.dpsec')).map(n => n.dataset.k);
      return { secs, looks, keys, want, open: [...P.querySelectorAll('details.dpsec')].map(d => d.open), stray, firstAfterName: !!(nameRow && firstSec && nameRow.closest('.row').nextElementSibling && nameRow.closest('.row').nextElementSibling.contains(firstSec)),
        colorsRow: !!P.querySelector('details.dpsec[data-dp-sec="colors"] .dpcolors[data-dp-where="panel"]'), sw: [...P.querySelectorAll('.dpcolors[data-dp-where="panel"] .dpsw')].map(b => b.getAttribute('aria-label') + '=' + getComputedStyle(b).getPropertyValue('--c').trim().toLowerCase()),
        last: last ? (last.querySelector('[data-k]') || {}).dataset.k + '|' + (last.querySelector('span') || {}).textContent : '', dataFirst: ((P.querySelector('details.dpsec[data-dp-sec="data"] .row [data-k]') || {}).dataset || {}).k };
    }, [id, ORDER]);
    const ids = await ev(() => {
      const G = 'group\tvalue\nControl\t5\nControl\t6\nControl\t5.5\nTreatment A\t7\nTreatment A\t7.5\nTreatment A\t8\nTreatment B\t6\nTreatment B\t6.5\nTreatment B\t7';
      const out = {}; const add = (k, p) => { out[k] = fig.add('dplot', Object.assign({ x: 300 + Object.keys(out).length * 150, y: 450, w: 160, h: 120 }, p)); };
      add('dot', { kind: 'dot', table: G, colX: 'group', colY: 'value' }); add('bar', { kind: 'bar', table: G, colX: 'group', colY: 'value' }); add('box', { kind: 'box', table: G, colX: 'group', colY: 'value' });
      add('line', { kind: 'line', table: 'day\tvalue\tgroup\n1\t2\tControl\n2\t3\tControl\n3\t4\tControl\n1\t2.5\tTreatment A\n2\t3.5\tTreatment A\n3\t5\tTreatment A', colX: 'day', colY: 'value', colGroup: 'group' });
      add('km', { kind: 'km', table: DP_EXAMPLE_KM, colX: 'day', colY: 'died', colGroup: 'group', kmTable: 'rows' });
      add('heat', { kind: 'heat', table: 'sample\tA\tB\tC\nSite 1\t1\t2\t3\nSite 2\t4\t5\t6\nSite 3\t2\t1\t0', colX: 'sample' });
      add('stack', { kind: 'stack', table: DP_EXAMPLE_STACK, colX: 'group', colY: 'n', colGroup: 'outcome' });
      return out; });
    const P = {}; for (const k of Object.keys(ids)) { P[k] = await panelOf(ids[k]); await wait(150); if (k === 'dot' || k === 'heat') await t.shot('plotstyle-panel-' + k); }
    await step('the side panel of a data plot: Colors first (right under the layer name), then Data, Statistics and Look, all open; the same for dot, bar, box, line, survival, heat map and counts plots', async () => {
      const bad = Object.entries(P).filter(([k, R]) => R.secs.join() !== 'colors,data,stats,look' || !R.firstAfterName || !R.colorsRow || R.open.some(x => !x)).map(([k, R]) => [k, R.secs, R.firstAfterName, R.colorsRow, R.open]);
      return { pass: !bad.length, got: bad.length ? bad : Object.fromEntries(Object.entries(P).map(([k, R]) => [k, R.secs.join()])) };
    });
    await step('…Look\'s rows under fixed headings in one order (points, lines and error bars; axes; text; legend and order; size), the kind first in Data, the rows in one order for every kind, none outside the sections', async () => {
      const LK = ['pts', 'axes', 'text', 'legend', 'size'], bad = [];
      for (const [k, R] of Object.entries(P)) { const ix = R.looks.map(x => LK.indexOf(x)), ord = R.keys.map(x => ORDER.indexOf(x));
        if (ix.some((v, i) => v < 0 || (i && v <= ix[i - 1])) || ord.some((v, i) => i && v <= ord[i - 1]) || R.dataFirst !== 'kind' || R.stray.length) bad.push([k, R.looks, R.keys, R.dataFirst, R.stray]); }
      return { pass: !bad.length, got: bad.length ? bad : Object.fromEntries(Object.entries(P).map(([k, R]) => [k, R.looks.join()])) };
    });
    await step('…every row the kind uses is still there under its own field (rows a kind does not use are absent), and the typed colors are the last row of Look, as “colors as text”', async () => {
      const bad = [];
      for (const [k, R] of Object.entries(P)) { const miss = R.want.filter(x => ORDER.includes(x) && !R.keys.includes(x)), extra = R.keys.filter(x => !R.want.includes(x));
        if (miss.length || extra.length || (R.want.includes('colors') && !/^colors\|colors as text \(group: #hex, one per line\)$/.test(R.last))) bad.push([k, miss, extra, R.last]); }
      return { pass: !bad.length, got: bad.length ? bad : Object.fromEntries(Object.entries(P).map(([k, R]) => [k, R.keys.length + ' rows, last ' + R.last])) };
    });
    await step('…the swatches follow each kind\'s own groups: three groups for dot, bar and box, the lines\' groups, the survival curves\' groups, the outcomes of a counts plot, none for a heat map (its color map is in Colors)', async () => {
      const n = k => P[k].sw.length, heatCmap = P.heat.keys.includes('cmap') && P.heat.keys.indexOf('cmap') < P.heat.keys.indexOf('kind');
      const R = { dot: P.dot.sw, line: P.line.sw, km: P.km.sw, stack: P.stack.sw, heat: P.heat.sw };
      return { pass: n('dot') === 3 && n('bar') === 3 && n('box') === 3 && /^Control=/.test(P.dot.sw[0]) && n('line') === 2 && n('km') >= 2 && P.stack.sw.map(s => s.split('=')[0]).join() === 'dead,alive' && n('heat') === 0 && heatCmap, got: R };
    });
    await step('colors the program made (a volcano\'s classes up, down, not significant): one swatch each with that color; one changed in the side panel rewrites only its line; Escape closes the dialog and the plot stays selected', async () => {
      const R = await ev(async () => {
        const id = fig.add('dplot', { kind: 'scatter', x: 1300, y: 300, w: 160, h: 120, table: 'log2 fold change\t-log10 p\tclass\n2\t5\tup\n2.5\t6\tup\n-2\t4\tdown\n-1.5\t5\tdown\n0.1\t0.2\tns\n-0.2\t0.4\tns', colX: 'log2 fold change', colY: '-log10 p', colGroup: 'class', order: 'up\ndown\nns', fit: false, band: false, colors: 'up: #d55e00\ndown: #0072b2\nns: #bdbdbd' });
        fig.select([id]); await new Promise(r => setTimeout(r, 300));
        const sw = () => [...document.querySelectorAll('#props .dpcolors[data-dp-where="panel"] .dpsw')].map(b => b.getAttribute('aria-label') + '=' + getComputedStyle(b).getPropertyValue('--c').trim().toLowerCase());
        const s0 = sw(); document.querySelector('#props .dpcolors [data-dp-sw="1"]').click(); await new Promise(r => setTimeout(r, 300));
        const dlg = (document.getElementById('dpcpop') || { getAttribute: () => '' }).getAttribute('aria-label'), b = [...document.querySelectorAll('#dpcpop .fsw button')].find(x => x.title.toLowerCase() !== '#0072b2'), h = b.title.toLowerCase(); b.click(); await new Promise(r => setTimeout(r, 300));
        const o = fig.get().objects.find(x => x.id === id), s1 = sw();
        document.querySelector('#props .dpcolors [data-dp-sw="0"]').click(); await new Promise(r => setTimeout(r, 300));
        return { id, s0, dlg, h, colors: o.colors, s1 };
      });
      await page.keyboard.press('Escape'); await wait(300);
      const after = await ev(id => ({ pop: !!document.getElementById('dpcpop'), sel: fig.selected ? fig.selected() : null, focus: (document.activeElement || {}).dataset ? document.activeElement.dataset.dpSw : null }), R.id);
      return { pass: R.s0.join() === 'up=#d55e00,down=#0072b2,ns=#bdbdbd' && R.dlg === 'Color of down' && R.colors === 'up: #d55e00\ndown: ' + R.h + '\nns: #bdbdbd' && R.s1[1] === 'down=' + R.h && !after.pop && Array.isArray(after.sel) && after.sel.includes(R.id) && after.focus === '0', got: { R, after } };
    });
    await step('anomalies (24 bars in two colors, above and below a base): two swatches, one per color, each naming its bars; a palette gives all 24 bars two new colors', async () => {
      const R = await ev(async () => {
        const rows = ['year\tanomaly'], cols = []; for (let y = 2000; y < 2024; y++) { const v = ((y * 7) % 11 - 5) / 10 || 0.1; rows.push(y + '\t' + v); cols.push(y + ': ' + (v >= 0 ? '#b2182b' : '#2166ac')); }
        const id = fig.add('dplot', { kind: 'bar', x: 1300, y: 600, w: 300, h: 120, table: rows.join('\n'), colX: 'year', colY: 'anomaly', colors: cols.join('\n'), err: 'none', points: false, showN: false, legend: false });
        fig.select([id]); await new Promise(r => setTimeout(r, 300));
        const sw = [...document.querySelectorAll('#props .dpcolors[data-dp-where="panel"] .dpsw')].map(b => b.getAttribute('aria-label') + '=' + getComputedStyle(b).getPropertyValue('--c').trim().toLowerCase());
        const s = document.querySelector('#props .dpcolors select[aria-label="Palette"]'); s.value = 'okabe'; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 300));
        const o = fig.get().objects.find(x => x.id === id), M = {}; String(o.colors).split('\n').forEach(l => { const c = l.split(': ')[1]; M[c] = (M[c] || 0) + 1; });
        return { sw, M, n: String(o.colors).split('\n').length };
      });
      return { pass: R.sw.length === 2 && R.sw.every(s => /^\d+ groups \(\d{4}, \d{4}, \d{4}, …\)=#/.test(s)) && R.n === 24 && Object.keys(R.M).sort().join() === '#0072b2,#e69f00', got: R };
    });
    await step('(v2) Edit palette… → “Use for chart series” with two data plots in the default color: their stored color and colors are unchanged (nothing written into them), and they draw in the palette', async () => {
      const R = await ev(async () => {
        const G = 'group\tvalue\nControl\t5\nControl\t6\nTreatment A\t7\nTreatment A\t7.5\nTreatment B\t6\nTreatment B\t6.5';
        const a = fig.add('dplot', { kind: 'dot', x: 200, y: 700, w: 160, h: 120, table: G, colX: 'group', colY: 'value' }), b = fig.add('dplot', { kind: 'bar', x: 400, y: 700, w: 160, h: 120, table: G, colX: 'group', colY: 'value' });
        const pick = id => { const o = fig.get().objects.find(x => x.id === id); return JSON.stringify([o.color, o.colors == null ? null : o.colors]); }, before = [pick(a), pick(b)];
        editPalette(); await new Promise(r => setTimeout(r, 200)); const m = document.querySelector('#modalBox') || document;
        const pre = m.querySelector('#plPre'); pre.value = 'tolb'; pre.dispatchEvent(new Event('change')); m.querySelector('#plSer').checked = true; m.querySelector('#plOk').click(); await new Promise(r => setTimeout(r, 300));
        const sp = fig.get().seriesPal || [], svg = drawDplot(JSON.parse(JSON.stringify(fig.get().objects.find(x => x.id === a)))).toLowerCase();
        return { before, after: [pick(a), pick(b)], sp, inPal: sp.slice(0, 2).filter(c => svg.includes(String(c).toLowerCase())) };
      });
      return { pass: R.before.join() === R.after.join() && R.sp.length >= 3 && R.inPal.length >= 1, got: R };
    });
    // ---------- 7. a file of before ----------
    await go(OLD);
    await step('a figure saved before this round draws byte for byte the same SVG as the program before it (each of its data plots, with its colors lines, its first color and the file\'s series colors)', async () => {
      const ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-plotstyle-old.json'), 'utf8')), eng = await ev(() => /Firefox\//.test(navigator.userAgent) ? 'firefox' : 'chromium');
      const got = await ev(() => { const out = {}; for (const o of fig.get().objects) if (o.type === 'dplot') { const s = drawDplot(JSON.parse(JSON.stringify(o))); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; out[o.id] = s.length + ':' + h; } return out; });
      const R = ref[eng] || {};
      return { pass: Object.keys(R).length >= 5 && Object.keys(R).every(k => R[k] === got[k]) && Object.keys(got).length === Object.keys(R).length, got: { eng, got, ref: R } };
    });
    await step('…and opening it, selecting each plot (its side panel) and saving rewrites no field of the file', async () => {
      const before = JSON.parse(fs.readFileSync(path.join(DATA, OLD), 'utf8'));
      await ev(async () => { for (const o of fig.get().objects) if (o.type === 'dplot') { fig.select([o.id]); await new Promise(r => setTimeout(r, 120)); } fig.select([]); });
      await ev(() => { try { commit(); } catch (e) { /* none */ } }); await wait(1500);
      const after = JSON.parse(fs.readFileSync(path.join(DATA, OLD), 'utf8')), strip = s => JSON.stringify((s.objects || []).filter(o => o.type === 'dplot')) + JSON.stringify(s.seriesPal || null);
      return { pass: strip(before) === strip(after), got: strip(before) === strip(after) ? 'same' : { before: strip(before).slice(0, 400), after: strip(after).slice(0, 400) } };
    });

    // ---------- 8. (v2) group names: one rule for writing a colors line and for matching a group to it ----------
    await go(FIG); await openSet(NAMES);
    const nameSw = () => q('.dpcolors[data-dp-where="data"] .dpsw').evaluateAll(b => b.map(x => x.getAttribute('aria-label') + '=' + getComputedStyle(x).getPropertyValue('--c').trim().toLowerCase()));
    let picked = {};
    await step('(v2) names from a file with a line break, a ":" and a trailing space (“Site⏎North”, “Plot A: B”, “Trailing ”): each swatch takes a color here, the plot keeps one line per group, and Put in carries them', async () => {
      const s0 = await nameSw(), taken = [];
      for (let i = 0; i < s0.length; i++) { await q('.dpcolors[data-dp-where="data"] [data-dp-sw="' + i + '"]').click(); await wait(250); const h = await pickOther(taken.concat(s0.map(x => x.split('=')[1]))); taken.push(h); picked[s0[i].split('=')[0]] = h; await wait(900); }
      await q('button[data-do="plot"]').click(); await until(n => (window.__sdtWorkspace.A().placed || []).some(p => true), NAMES); await wait(1200);
      const d = (await W()).plots[0], M = cmap(d.colors), pl = (await W()).placed.slice(-1)[0], o = await obj(pl.element), MO = cmap(o.colors);
      return { pass: s0.length === 3 && Object.keys(picked).every(k => M[k.replace(/\s+/g, ' ').trim()] === picked[k] && MO[k.replace(/\s+/g, ' ').trim()] === picked[k]) && !/\n\s*\n/.test(d.colors) && String(d.colors).split('\n').length === 3, got: { s0, picked, tab: d.colors, fig: o.colors } };
    });
    await step('(v2) …reloaded: the swatches here and the placed plot\'s swatches in the side panel show the same color for each of those groups', async () => {
      const id = (await W()).placed.slice(-1)[0].element;
      await go(FIG); await openSet(NAMES); const s1 = await nameSw();
      const s2 = await ev(id => { const o = fig.get().objects.find(x => x.id === id); return dpSwatches(o).map(s => s.name.replace(/\s+/g, ' ').trim() + '=' + String(s.color).toLowerCase()); }, id);
      const want = Object.entries(picked).map(([k, h]) => k.replace(/\s+/g, ' ').trim() + '=' + h);
      return { pass: s1.length === 3 && want.every(x => s1.map(y => y.replace(/\s+/g, ' ')).includes(x)) && want.every(x => s2.includes(x)), got: { s1, s2, want } };
    });
    await step('(v2) in the editor: a name with a line break, one with "|", one with ":" and one with a trailing space are written as one clean line each and matched back; a group without a name gets no line; all of it saved and reloaded', async () => {
      const N = ['Site\nNorth', 'C|D', 'E: F', 'Trailing ', ''], H = ['#111111', '#222222', '#333333', '#444444', '#555555'];
      const id = await ev(([N, H]) => { const t = dpColorsSet('', N.map((n, i) => [n, H[i]])); return fig.add('dplot', { kind: 'dot', x: 900, y: 700, w: 160, h: 120, table: 'group\tvalue\nC|D\t5\nC|D\t6\nE: F\t7\nE: F\t8', colX: 'group', colY: 'value', colors: t }); }, [N, H]);
      await ev(() => { try { commit(); } catch (e) { /* none */ } }); await wait(1500); await go(FIG);
      const R = await ev(([id, N]) => { const o = fig.get().objects.find(x => x.id === id); return { colors: o.colors, cols: dpCols(o, N.map(name => ({ name }))), sw: dpSwatches(o).map(s => s.name + '=' + String(s.color).toLowerCase()) }; }, [id, N]);
      return { pass: R.colors === 'Site North: #111111\nC|D: #222222\nE: F: #333333\nTrailing: #444444' && R.cols.slice(0, 4).join() === H.slice(0, 4).join() && R.cols[4] !== '#555555' && R.sw.join() === 'C|D=#222222,E: F=#333333', got: R };
    });
    await step('(v2) a group without a name: its swatch says why it cannot be colored (disabled, with the reason as its name and tooltip) and a click opens no dead dialog', async () => {
      const R = await ev(async () => {
        const keep = drawDplot; let r = null;
        try {
          drawDplot = o => { dpCols(o, [{ name: '' }, { name: 'Control' }]); return ''; };   // (a drawing with a nameless group: no table makes one, so the drawing is stood in for)
          const row = dpColorRow({ type: 'dplot', kind: 'dot', colors: '', color: '#0072b2' }, { where: 'panel', apply: () => { r = 'applied'; } }); document.body.appendChild(row);
          const b = row.querySelector('[data-dp-sw="0"]'), c = row.querySelector('[data-dp-sw="1"]'); b.click(); await new Promise(x => setTimeout(x, 200));
          const out = { dis: b.getAttribute('aria-disabled'), label: b.getAttribute('aria-label'), title: b.title, pop: !!document.getElementById('dpcpop'), toast: (document.getElementById('toast') || {}).textContent || '', other: c.getAttribute('aria-disabled'), applied: r };
          dpPopClose(); row.remove(); return out;
        } finally { drawDplot = keep; }
      });
      return { pass: R.dis === 'true' && /without a name/.test(R.label) && R.title === R.label && !R.pop && /without a name/.test(R.toast) && R.other === null && R.applied === null, got: R };
    });

    // ---------- 9. (v2) placements whose figure colors must survive what is done here ----------
    await openSet(REP);
    await step('(v2) a placement with no record of what was sent (as one placed before this round): its figure colors and first color stay when “Show the participants instead” is chosen here', async () => {
      await q('select[aria-label="Subject column"]').selectOption(''); await wait(600);
      await q('select[aria-label="Plot kind"]').selectOption('dot'); await wait(600);
      const n0 = (await W()).placed.length; await q('button[data-do="plot"]').click(); await until(n => window.__sdtWorkspace.A().placed.length > n, n0); await wait(900);
      const id = (await W()).placed.slice(-1)[0].element;
      await ev(() => { const p = window.__sdtWorkspace.A().placed.slice(-1)[0]; delete p.lk; });
      await ev(id => fig.update(id, { colors: 'Control: #111111\nTreatment A: #222222', color: '#444444' }), id); await wait(600);
      await q('select[aria-label="Subject column"]').selectOption('participant'); await wait(1500);
      await q('.dw-placed li[data-el="' + id + '"] button[data-do="placed-units"]').click(); await wait(1500);
      const o = await obj(id);
      return { pass: o.colSubject === 'participant' && o.colors === 'Control: #111111\nTreatment A: #222222' && o.color === '#444444', got: { subj: o.colSubject, colors: o.colors, color: o.color, nLabel: o.nLabel } };
    });
    // the analyses of before (fixture-old-plots, made by the program before plot lists): placements without any record of colors
    const FX = path.join(__dirname, 'fixture-old-plots'), OLDF = 'old-plots.json', OLDEL = 'ou9okiz4euf';
    for (const f of fs.readdirSync(FX)) {
      if (f === OLDF) fs.copyFileSync(path.join(FX, f), path.join(DATA, f));
      else if (f === 'tabs__links.json') { const L = require('../kept.js')(DATA).links(); fs.mkdirSync(path.dirname(L), { recursive: true }); fs.copyFileSync(path.join(FX, f), L); }
      else if (f === 'tabs__index.json') fs.copyFileSync(path.join(FX, f), path.join(DATA, 'assets', f));
      else fs.copyFileSync(path.join(FX, f), path.join(DATA, 'data', f));
    }
    await go(OLDF);
    const FIGC = 'control: #111111\ndrug-a: #222222\ndrug-b: #333333';
    await ev(([id, c]) => fig.update(id, { colors: c, color: '#444444' }), [OLDEL, FIGC]); await wait(800);
    await openSet('old-dots-made-up.csv');
    await step('(v2) a placement of before (no record): error bars changed here to SEM: the update arrives, and every color set in the figure stays (colors lines and first color)', async () => {
      const lk0 = await ev(() => (window.__sdtWorkspace.A().placed || []).map(p => p.lk === undefined));
      await q('select[aria-label="Error bars"]').selectOption('sem'); await wait(1500);
      const o = await obj(OLDEL);
      return { pass: lk0.every(Boolean) && o.err === 'sem' && o.colors === FIGC && o.color === '#444444', got: { lk0, err: o.err, colors: o.colors, color: o.color } };
    });
    await step('(v2) …and a kind change here (dot to box) on a placement with no record: the plot becomes a box plot and every color set in the figure stays', async () => {
      await ev(() => { for (const p of window.__sdtWorkspace.A().placed || []) delete p.lk; });
      await q('select[aria-label="Plot kind"]').selectOption('box'); await wait(1500);
      const o = await obj(OLDEL);
      return { pass: o.kind === 'box' && o.colors === FIGC && o.color === '#444444', got: { kind: o.kind, colors: o.colors, color: o.color } };
    });
  }
};
