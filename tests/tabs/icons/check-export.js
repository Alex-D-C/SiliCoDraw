// Icon studio: export an icon as a file (item 57). A steps file for shot.js, at the tester's screen size, on a fresh figures folder:
//   rm -rf iconstudio/data; W=1366 H=768 node shot.js iconstudio tests/tabs/icons/check-export.js
// Real mouse and keys; the files are the browser's real downloads. A made-up two-color icon (a body and a cap), a part parked outside the box and a
// made-up picture to trace; then an icon started from a library icon of an icon pack shipped with SiliCoDraw (WMO WorldWeatherSymbols), whose license
// and credit must be the pack's own words (its pack.json, read here from disk). Each step fails without the export. Made-up names only.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, tools) => {
  const R = [];
  try { await run(page, ctx, tools, R); } catch (e) { R.push({ name: 'the driver ran to its end', pass: false, got: String(e && e.stack || e).slice(0, 600) }); }
  return { pass: R.every(x => x.pass), passed: R.filter(x => x.pass).length, of: R.length, failed: R.filter(x => !x.pass).map(x => x.name), steps: R };
};
async function run(page, ctx, { shot, OUT }, R) {
  const ok = (name, pass, got) => { R.push({ name, pass: !!pass, got }); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = ms => page.waitForTimeout(ms);
  const vb = () => ev(() => document.querySelector('svg.ics-art').getAttribute('viewBox').split(' ').map(Number));
  async function xy(u, v) {
    await ev(() => { const a = document.querySelector('svg.ics-art'), r = a.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) a.closest('.ics-board').scrollIntoView({ block: 'start' }); });
    const b = await page.locator('svg.ics-art').boundingBox(), V = await vb(); return [b.x + (u - V[0]) / V[2] * b.width, b.y + (v - V[1]) / V[3] * b.height];
  }
  const click = async (u, v) => { const p = await xy(u, v); await page.mouse.click(p[0], p[1]); await wait(60); };
  const drag = async (a, b) => { const p = await xy(a[0], a[1]), q = await xy(b[0], b[1]); await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(q[0], q[1], { steps: 6 }); await page.mouse.up(); await wait(120); };
  const tool = async k => { await page.click(`.ics-tools button[data-tool="${k}"]`); await wait(40); };
  const draft = () => ev(async () => { const id = localStorage.getItem('fig.tab.iconstudio.last'); return id ? SiliCoDrawTabs.store.read('assets/icon-draft-' + id + '.json', { as: 'json' }) : null; });
  const X = k => page.locator('#modalBox [data-icx="' + k + '"]');
  const openDlg = async () => { await page.locator('.ics-save button[data-act="export"]').focus(); await page.keyboard.press('Enter'); await page.waitForSelector('#modalBox [data-icx="go"]', { timeout: 5000 }); await wait(150); };
  const closeDlg = async () => { if (await ev(() => !document.getElementById('modal').hidden)) { await page.keyboard.press('Escape'); await wait(200); } };
  const grab = async () => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), X('go').click()]); const p = await dl.path(); return { name: dl.suggestedFilename(), buf: fs.readFileSync(p), said: await X('said').textContent() }; };
  const pngSize = b => b.slice(1, 4).toString() === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null;
  // in the page: an image (an SVG text or PNG bytes) drawn at z px on a transparent canvas -> its RGBA pixels
  const pixels = (src, z) => ev(async ([s, z]) => {
    const url = s.png ? 'data:image/png;base64,' + s.png : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.svg);
    const im = new Image(); await new Promise((res, rej) => { im.onload = res; im.onerror = () => rej(new Error('not drawn')); im.src = url; });
    const c = document.createElement('canvas'); c.width = c.height = z; const g = c.getContext('2d'); g.drawImage(im, 0, 0, z, z); return Array.from(g.getImageData(0, 0, z, z).data);
  }, [src, z]);
  const meanDiff = (a, b) => { if (!a || !b || a.length !== b.length) return 255; let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
  const countNear = (px, hex, tol) => { const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] === 255 && Math.abs(px[i] - r) <= tol && Math.abs(px[i + 1] - g) <= tol && Math.abs(px[i + 2] - b) <= tol) n++; return n; };
  const parse = txt => ev(t => { const d = new DOMParser().parseFromString(t, 'image/svg+xml'), r = d.documentElement, all = [r, ...r.querySelectorAll('*')];
    return { ok: !d.getElementsByTagName('parsererror').length && r.localName === 'svg', viewBox: r.getAttribute('viewBox'), title: (r.querySelector('title') || {}).textContent, desc: r.querySelector('desc') ? r.querySelector('desc').textContent : null,
      shapes: r.querySelectorAll('rect,ellipse,path,circle,polygon,polyline,line').length, images: r.querySelectorAll('image,use,foreignObject,script,style').length, fills: [...new Set(all.map(n => n.getAttribute('fill')).filter(Boolean))],
      attrs: [...new Set(all.flatMap(n => [...n.attributes].map(a => a.name)))], ext: all.some(n => [...n.attributes].some(a => a.name !== 'xmlns' && (/href$/i.test(a.name) || /url\(|https?:|data:|\/\//i.test(a.value)))) }; }, txt);
  const P = JSON.parse(fs.readFileSync(path.join(process.env.TREE, 'icon-expansions', 'wmo-weather', 'pack.json'), 'utf8'));   // the pack's own data

  await page.waitForSelector('svg.ics-art');
  await ev(() => { try { localStorage.removeItem('fig.tab.iconstudio.smart'); localStorage.setItem('fig.tab.iconstudio.smart', 'off'); } catch (e) { /* none */ } });
  // (studio round 2026-12-09) Icon studio is marked tested since 2026-12-08 (no "(experimental)" notice, as check-ux's I-5): an absent notice passes; a notice, if any, must not say it
  ok('the notice no longer says there are no icon files to share', await ev(() => { const n = document.querySelector('.sdt[data-tab="iconstudio"] .sdt-exp') || document.querySelector('.sdt-exp'), tested = !!((SiliCoDrawTabs.tabs ? SiliCoDrawTabs.tabs() : []).find(t => t.key === 'iconstudio') || {}).tested; return n ? !/no icon files to share/.test(n.textContent) : tested; }), await ev(() => (document.querySelector('.sdt-exp') || {}).textContent || 'no notice (the tab is marked tested)'));
  await page.click('button:has-text("New blank")'); await wait(400);
  ok('an empty box: Export… says there is nothing to export (no dialog)', await (async () => { await page.locator('.ics-save button[data-act="export"]').click(); await wait(200); return ev(() => document.getElementById('modal').hidden && /nothing in the box to export/.test(document.querySelector('.ics-msg').textContent)); })());

  // ---- the made-up icon: a body (main) and a cap (accent) with the pen, a part parked outside the box, a picture to trace ----
  if (!(await page.isHidden('.ics-start'))) await page.click('.ics-top button[aria-controls="ics-start"]');
  await tool('shape');
  await click(-30, -25); await click(30, -25); await click(30, 40); await click(-30, 40); await click(-30, -25);
  await click(-15, -45); await click(15, -45); await click(15, -25); await click(-15, -25); await click(-15, -45);
  await tool('select'); await click(0, -36); await wait(150);
  await page.locator('.ics-side .ics-sw').first().getByRole('button', { name: 'Accent', exact: true }).click(); await wait(300);
  await tool('rect'); await drag([52.5, 52.5], [60, 60]); await tool('select');
  const sketch = Buffer.from((await ev(() => { const c = document.createElement('canvas'); c.width = 120; c.height = 120; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 120, 120); x.strokeStyle = '#000'; x.lineWidth = 6; x.beginPath(); x.arc(60, 60, 40, 0, 7); x.stroke(); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  await page.click('.ics-top button[aria-controls="ics-start"]'); await page.click('.ics-start [role=tab]:has-text("A picture to trace")');
  await page.setInputFiles('.ics-start input[type=file]', { name: 'made-up-sketch.png', mimeType: 'image/png', buffer: sketch }); await wait(800);
  const NAME = 'Made-up <img src=x onerror=alert(1)> vial/..\\a:"b"|c*?';
  await page.locator('.ics-save input[aria-label="Name"]').fill(NAME); await wait(900);
  let d = await draft();
  ok('the made-up icon: two shapes in the box (main and accent), one parked outside, a picture to trace', d && d.parts.length === 3 && d.parts.some(p => p.fill === 'c2') && d.parts.some(p => p.fill === 'c1') && !!d.trace, d && { parts: d.parts.map(p => p.k + ':' + p.fill), trace: !!(d && d.trace) });

  // ---- the dialog: keyboard and focus ----
  await openDlg();
  const f0 = await ev(() => ({ inBox: document.getElementById('modalBox').contains(document.activeElement), role: document.getElementById('modalBox').getAttribute('role'), label: (document.getElementById(document.getElementById('modalBox').getAttribute('aria-labelledby') || 'x') || {}).textContent }));
  ok('Export… (Enter on the button) opens a dialog named "Export the icon" with the focus inside it', f0.inBox && f0.role === 'dialog' && /Export the icon/.test(f0.label || ''), f0);
  let inside = true; for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); inside = inside && await ev(() => document.getElementById('modalBox').contains(document.activeElement)); }
  ok('Tab stays inside the dialog', inside);
  await page.keyboard.press('Escape'); await wait(250);
  const f1 = await ev(() => ({ hidden: document.getElementById('modal').hidden, back: document.activeElement && document.activeElement.getAttribute('data-act'), home: document.documentElement.classList.contains('home-on') }));
  ok('Esc closes it and the focus goes back to Export…, the studio still open', f1.hidden && f1.back === 'export' && f1.home, f1);

  // ---- SVG ----
  await openDlg();
  const lic0 = await X('lic').textContent(), cr0 = await X('crrow').isVisible(), file0 = await X('file').textContent();
  ok('a drawing from a blank box: the dialog says it is yours, names no license and offers no credit; it says the traced picture may be someone else\'s work', /^You drew this icon yourself: it is yours to use as you like\./.test(lic0) && /You traced a picture/.test(lic0) && !cr0 && !(await X('credit').isVisible()), lic0);
  ok('the file name shown is safe and ends in .svg', /\.svg$/.test(file0) && !/[\\/:*?"<>|]/.test(file0), file0);
  const svg1 = await grab(), t1 = svg1.buf.toString('utf8'), s1 = await parse(t1);
  ok('SVG downloaded through the page with the safe name shown, said in the dialog', svg1.name === file0 && /Downloaded “.+\.svg”: made in this page, nothing was sent anywhere\./.test(svg1.said), [svg1.name, svg1.said]);
  ok('the SVG parses, viewBox -50 -50 100 100, the name as its <title> exactly (markup escaped, not run)', s1.ok && s1.viewBox === '-50 -50 100 100' && s1.title === NAME && /&lt;img src=x onerror=alert\(1\)&gt;/.test(t1) && !/<img/.test(t1), { title: s1.title, head: t1.slice(0, 260) });
  ok('no <script>, no on…= attribute, no link to anything (no href, url(), data:), no data- or id attribute, no picture: not the traced one', !/<script/i.test(t1) && !s1.attrs.some(a => /^on/i.test(a) || /^data-/.test(a) || a === 'id' || /href/i.test(a)) && !s1.ext && s1.images === 0, s1.attrs);
  ok('exactly the two shapes in the box: the parked part is not there; colors as plain fills (main and accent)', s1.shapes === 2 && s1.fills.includes(d.c1) && s1.fills.includes(d.c2) && s1.fills.every(f => /^(#[0-9a-f]{6}|none)$/.test(f)), { shapes: s1.shapes, fills: s1.fills, c: [d.c1, d.c2] });
  ok('no credit in a drawing of your own (no <desc>)', s1.desc === null, s1.desc);
  // drawn at 64 px it is the studio's own 64 px preview (the tab's tolerance: a mean difference under 0.5 of 255)
  await closeDlg();
  const prev64 = await ev(() => { const f = [...document.querySelectorAll('.ics-prev .ics-page.light figure')].find(x => /^64 px$/.test(x.querySelector('figcaption').textContent)); const s = f.querySelector('svg').cloneNode(true); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); return new XMLSerializer().serializeToString(s); });
  const pa = await pixels({ svg: t1 }, 64), pb = await pixels({ svg: prev64 }, 64), md = meanDiff(pa, pb);
  ok('drawn at 64 px, the SVG matches the studio\'s own 64 px preview (mean difference under 0.5 of 255)', md < 0.5 && countNear(pa, d.c2, 3) > 20, { meanDiff: md, accentPx: countNear(pa, d.c2, 3) });

  // ---- PNG 256 and a custom size ----
  await openDlg();
  await X('fmt').selectOption('png'); await wait(100);
  ok('PNG: the size row shows 256 × 256 px chosen, 64 to 1,024 and Other size offered', await X('size').isVisible() && (await X('size').inputValue()) === '256' && (await ev(() => [...document.querySelectorAll('#modalBox [data-icx="size"] option')].map(o => o.value).join(','))) === '64,128,256,512,1024,custom');
  const png1 = await grab(), sz1 = pngSize(png1.buf);
  const pp = await pixels({ png: png1.buf.toString('base64') }, 256), ps = await pixels({ svg: t1 }, 256), md2 = meanDiff(pp, ps);
  ok('PNG at 256: a PNG file of 256 × 256 named …-256px.png', sz1 && sz1[0] === 256 && sz1[1] === 256 && /-256px\.png$/.test(png1.name) && !/[\\/:*?"<>|]/.test(png1.name), [png1.name, sz1]);
  ok('PNG at 256: transparent corners, main and accent inside, and the same pixels as the SVG drawn at 256 (mean difference under 0.5)', pp[3] === 0 && pp[255 * 4 + 3] === 0 && pp[(256 * 255) * 4 + 3] === 0 && countNear(pp, d.c1, 3) > 500 && countNear(pp, d.c2, 3) > 200 && md2 < 0.5, { corner: pp.slice(0, 4), main: countNear(pp, d.c1, 3), accent: countNear(pp, d.c2, 3), meanDiff: md2 });
  await X('size').selectOption('custom'); await wait(100);
  ok('Other size… shows a number field and takes the focus', await X('custom').isVisible() && await ev(() => document.activeElement && document.activeElement.getAttribute('data-icx') === 'custom'));
  await X('custom').fill('5000'); await X('go').click(); await wait(300);
  ok('a size over 4,096 px is refused in words, nothing downloaded', /Choose a size from 16 to 4,096 px\./.test(await X('said').textContent()), await X('said').textContent());
  await X('custom').fill('300'); await wait(80);
  const png2 = await grab(), sz2 = pngSize(png2.buf);
  ok('a custom size: 300 × 300 px, named …-300px.png', sz2 && sz2[0] === 300 && sz2[1] === 300 && /-300px\.png$/.test(png2.name), [png2.name, sz2]);
  await page.setViewportSize({ width: 390, height: 844 }); await ev(() => fig.prefs({ theme: 'dark' })); await wait(500);
  const ph = await ev(() => { const b = document.getElementById('modalBox'), r = b.getBoundingClientRect(); return { fits: r.left >= -1 && r.right <= innerWidth + 1, noSide: b.scrollWidth <= b.clientWidth + 1, bg: getComputedStyle(b).backgroundColor, ink: getComputedStyle(b).color }; });
  await shot('export-dialog-phone-dark');
  ok('at 390 px and in dark mode the dialog fits the width with no sideways scroll, dark background and light text', ph.fits && ph.noSide && /rgb\((\d+), (\d+), (\d+)\)/.test(ph.bg) && ph.bg.match(/\d+/g).slice(0, 3).reduce((a, b) => a + +b, 0) < 200 && ph.ink.match(/\d+/g).slice(0, 3).reduce((a, b) => a + +b, 0) > 450, ph);
  await page.setViewportSize({ width: 1366, height: 768 }); await ev(() => fig.prefs({ theme: 'light' })); await wait(400);
  await shot('export-dialog');
  await closeDlg();

  // ---- an icon started from a library icon of a pack: the license and credit are the pack's own words ----
  await ev(async () => { await fig.importIconPack('wmo-weather', { accept: true }); });
  const lib = await ev(() => { const I = SiliCoDrawTabs.editor.icons.ICONS; const k = Object.keys(I).find(x => /^wmo-weather:/.test(x) && I[x].def && typeof I[x].d === 'function' && !I[x].stub); return k ? { k, n: I[k].n } : null; });
  ok('a pack icon is in the library after importing the pack', !!lib, lib);
  if (lib) {
    if (await page.isHidden('.ics-start')) await page.click('.ics-top button[aria-controls="ics-start"]');
    await page.click('.ics-start [role=tab]:has-text("The library")'); await wait(150);
    await page.fill('.ics-start input[type=search]', lib.n); await wait(600);
    await page.locator('.ics-found button.ics-ic[title="' + lib.n.replace(/"/g, '\\"') + '"]').first().click(); await wait(200);
    await page.click('.ics-start button:has-text("Start from it, as parts")'); await wait(1200);
    d = await draft();
    if (!d.parts.length) { await tool('rect'); await drag([-20, -20], [20, 20]); await tool('select'); await wait(900); d = await draft(); }   // (an icon that could not be taken apart is shown faded: a part of our own over it)
    ok('the draft records the library icon it started from', d && d.origin === lib.k && d.parts.length > 0, d && { origin: d.origin, parts: d.parts.length });
    await openDlg();
    const lic1 = await X('lic').textContent(), cr1 = await X('credit').textContent(), want = P.credit + (P.licenseUrl ? ' (' + P.licenseUrl + ')' : '');
    ok('the dialog names the icon, its pack and the license from the pack\'s own data, and that they stay with the icon', lic1 === 'It started from “' + lib.n + '” of ' + P.name + ', under ' + P.license + '. That license and its credit stay with your icon.', [lic1, P.name, P.license]);
    ok('the credit line shown is the pack\'s own credit line and license link', cr1 === 'Credit: ' + want && await X('crrow').isVisible() && await page.locator('#modalBox [data-icx="cr"]').isChecked(), [cr1, want]);
    const sv2 = await grab(), s2 = await parse(sv2.buf.toString('utf8'));
    ok('with the box ticked (the default) the SVG carries the credit in its <desc>', s2.ok && s2.desc === 'Credit: ' + want, s2.desc);
    await page.locator('#modalBox [data-icx="cr"]').uncheck();
    const sv3 = await grab(), s3 = await parse(sv3.buf.toString('utf8'));
    ok('unticked, the SVG has no credit', s3.ok && s3.desc === null && !sv3.buf.toString('utf8').includes(P.credit), s3.desc);
    await X('fmt').selectOption('png'); await wait(100);
    ok('for a PNG the dialog says a PNG carries no text, so the credit goes where it is used', await X('pngnote').isVisible() && !(await X('crrow').isVisible()));
    await shot('export-dialog-library');
    await closeDlg();

    // ---- saved to My icons, its draft removed, opened again from My icons: the icon itself carries where it started and the pack's credit ----
    await page.locator('.ics-save button.primary', { hasText: 'Save to My icons' }).click(); await wait(1200);
    const sk = (await draft() || {}).savedKey || '';
    const saved = await ev(([k, lk]) => { const u = SiliCoDrawTabs.editor.icons.USER[k]; return u ? { from: u.from, att: u.att ? Object.keys(u.att) : [], pack: u.att && u.att[lk] ? u.att[lk].pack : '' } : null; }, [sk, lib.k]);
    ok('saved to My icons, the icon records the library icon it started from (from) and that icon\'s credit (att, the pack\'s)', !!saved && saved.from === lib.k && saved.att.length === 1 && saved.att[0] === lib.k && saved.pack === 'wmo-weather', { key: sk, saved });
    await page.locator('.ics-top button', { hasText: 'Remove draft…' }).click(); await page.waitForSelector('#akOk', { timeout: 5000 }); await page.click('#akOk'); await wait(1200);
    if (await page.isHidden('.ics-start')) await page.click('.ics-top button[aria-controls="ics-start"]');
    await page.click('.ics-start [role=tab]:has-text("My icons")'); await wait(300);
    await page.locator('.ics-mi', { hasText: lib.n + ' (my version)' }).first().getByRole('button', { name: 'Open in studio' }).click(); await wait(1200);
    d = await draft();
    ok('opened again from My icons without its draft: a new draft of that icon, with no origin of its own', !!d && d.savedKey === sk && !d.origin, d && { savedKey: d.savedKey, origin: d.origin });
    await openDlg();
    const lic4 = await X('lic').textContent(), cr4 = await X('credit').textContent();
    ok('Export… of it still gives the pack\'s credit line (not only the general license sentence)', cr4 === 'Credit: ' + P.credit &&await X('crrow').isVisible() && /licenses and credits stay with it/.test(lic4), [lic4, cr4]);
    await closeDlg();
  }
  await ev(() => fig.home(false)).catch(() => {});
}
