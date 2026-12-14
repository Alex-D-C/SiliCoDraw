// The starting decks of presentations (round slidetmpl, 2026-12-10). Run with the checks' runner (shot.js), on a fresh figures folder:
//   rm -rf <scratch>/presentations; NOTAB=1 W=1366 H=768 PORT=8941 node shot.js presentations tests/tabs/presentations/check-decks.js
// What it proves (README.md beside it lists each step): the list of decks is pinned (keys, names, slide counts, order) and New presentation stays
// the first choice; each deck reads strictly with nothing to report, is made of the editor's own elements and built-in icons only, has a name and
// one line of speaker notes on every slide, text no smaller than the rule (30 px on a 1600 x 900 slide, points 40 px, titles 56 px) and general
// wording; the Presentations tab's Starting decks… shows a card per deck with its most telling slide drawn; each card makes the deck through the
// editor's New presentation dialog (name only), and every deck opens with no warning, every element inside its slide, no text over other text
// (fig.check over all slides) and no text out of its box; the presenter view shows a deck's notes; one deck exports to PowerPoint (slides and
// notes) and to PDF; New figure and Home's templates list the decks after the basics; the view fits at 390 px and in dark. Every slide of every
// deck is drawn to PNG (decks/<key>-NN.png in the run's folder) with a contact sheet per deck (decks/sheet-<key>.png). The result: {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, S = [], perr = [], cerr = [];
  page.on('pageerror', e => perr.push(String(e.stack || e.message).slice(0, 600)));
  const f404 = [];
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) cerr.push(m.text().slice(0, 300)); });
  page.on('response', r => { if (r.status() >= 400) f404.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  const step = async (name, fn) => { try { const g = await fn(); S.push({ name, pass: g !== false && !(g && g.pass === false), got: g && g.got !== undefined ? g.got : g }); } catch (e) { S.push({ name, pass: false, error: String(e && e.message || e).slice(0, 600) }); await t.shot('decks-error-' + S.length).catch(() => {}); } };
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const W = (p, d) => fs.writeFileSync(path.join(DATA, p), typeof d === 'string' ? d : JSON.stringify(d));
  const RT = p => fs.readFileSync(path.join(DATA, p), 'utf8'), EX = p => fs.existsSync(path.join(DATA, p));
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  const go = async (f, q) => { await page.goto(`http://localhost:${t.PORT}/?file=${f}&tabdev=1${q || ''}`, { waitUntil: 'load' }); await ready(f); await wait(500); };
  const P = '.sdt[data-tab="presentations"]';
  const openTab = async () => { await ev(() => SiliCoDrawTabs.show('presentations')); await until(() => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === 'presentations') && document.querySelector('.sdt[data-tab="presentations"]').isConnected, null, 20000); await page.waitForSelector(P + ' [data-wall-of="presentations"]'); await wait(700); };
  const size = async (w, h, dark) => { await page.setViewportSize({ width: w, height: h }); await page.waitForFunction(p => document.documentElement.classList.contains('phone') === p, w < 700, { timeout: 5000 }).catch(() => {}); await ev(d => fig.prefs({ theme: d ? 'dark' : 'light' }), !!dark); await wait(500); };
  const OUTD = path.join(t.OUT, 'decks'); fs.mkdirSync(OUTD, { recursive: true });
  const exportsNow = () => new Set(fs.existsSync(path.join(DATA, 'exports')) ? fs.readdirSync(path.join(DATA, 'exports')) : []);
  const newExport = async (before, re) => { let f = null; for (let i = 0; i < 240 && !f; i++) { await wait(500); f = [...exportsNow()].find(n => re.test(n) && !before.has(n)); } await wait(800); return f; };
  page.setDefaultTimeout(12000);

  // the pinned list: key, name, slides, file name the dialog suggests (change it here and in PRES_DECKS together)
  const PV = { deckConf: 4, deckLightning: 3, deckLab: 2, deckJournal: 3, deckDefense: 5, deckProposal: 6, deckLecture: 6, deckOneSlide: 1, deckProgress: 3, deckOutreach: 6 };   // the slide each picker card shows
  const DECKS = [['deckConf', 'Conference talk', 10, 'conference-talk'], ['deckLightning', 'Lightning talk', 5, 'lightning-talk'], ['deckLab', 'Lab or group meeting update', 6, 'group-meeting-update'],
    ['deckJournal', 'Journal club', 8, 'journal-club'], ['deckDefense', 'Thesis or dissertation defense', 18, 'thesis-defense'], ['deckProposal', 'Research proposal or grant pitch', 9, 'research-proposal'],
    ['deckLecture', 'Lecture or class session', 10, 'lecture'], ['deckOneSlide', 'One-slide overview', 1, 'one-slide-overview'], ['deckProgress', 'Progress report to a panel or funder', 8, 'progress-report'],
    ['deckOutreach', 'Public talk', 9, 'public-talk']];
  const MIN_TEXT = 30, MIN_TITLE = 56, MIN_BODY = 40, MIN_COVER = 64;   // the rule for a 1600 x 900 slide (the editor has none of its own for slides): nothing under 30 px (about 18 pt on a 13.33 in slide), points and body 40 px (24 pt), slide titles 56 px, the title slide's title 64 px or more
  // words that belong to one field: placeholder text must leave them out (the owner: examples general, so no field feels left out)
  const FIELD_WORDS = /\b(cells?|genes?|proteins?|mice|mouse|rats?|drugs?|patients?|clinical|tumou?rs?|neurons?|bacteria|DNA|RNA|enzymes?|reagents?|assays?|PCR|molecules?|galax(y|ies)|soils?|sediments?|alloys?|circuits?|voters?|catalysts?|spectra|reactors?)\b/i;

  try { await flow(); } catch (e) { S.push({ name: 'the check ran to its end', pass: false, error: String(e && e.stack || e).slice(0, 900) }); await t.shot('decks-error-end').catch(() => {}); }
  const passed = S.filter(x => x.pass).length;
  return { pass: passed === S.length && S.length > 0, passed, of: S.length, steps: S };

  async function flow() {
    if (!EX('zz-presentations.json')) W('zz-presentations.json', '{"version":4,"w":1600,"h":900,"bg":"#ffffff","objects":[]}\n');
    await size(1366, 768);
    await go('zz-presentations.json');
    // ---------- 1. the list ----------
    await step('the starting decks are pinned: keys, names, slide counts and file names in this order; each has a length and a one-line description', async () => {
      const got = await ev(() => PRES_DECKS.map(d => [d[0], d[1], deckTemplate(d[0]).slides.length, d[5], d[2], d[3], d[6]]));
      const ok = got.length === DECKS.length && DECKS.every((d, i) => got[i][6] === PV[d[0]] && got[i][0] === d[0] && got[i][1] === d[1] && got[i][2] === d[2] && got[i][3] === d[3] && /\d.*min/.test(got[i][4]) && got[i][5].length > 20 && got[i][5].length < 140);
      return { pass: ok, got };
    });
    await step('New figure\'s list keeps Blank canvas first and Presentation second; the decks follow the basics as the group "Presentations (starting decks)"', async () => {
      const L = await ev(() => NEW_TPLS.map(x => [x[0], x[1], x[2]]));
      const firstDeck = L.findIndex(x => x[2] === 'Presentations (starting decks)'), grp = L.filter(x => x[2] === 'Presentations (starting decks)');
      const ok = L[0][0] === 'blank' && L[1][0] === 'slides' && L[2][0] === 'sketch' && L[3][0] === 'workflow' && firstDeck === 4 && grp.length === DECKS.length && grp.every((x, i) => x[0] === DECKS[i][0] && x[1] === `${DECKS[i][1]} (${DECKS[i][2]} slide${DECKS[i][2] === 1 ? '' : 's'}, ${x[1].replace(/^.*, /, '').replace(/\)$/, '')})`) && L[firstDeck + DECKS.length][0] === 'posterA0p';
      return { pass: ok, got: L.slice(0, 16).map(x => x[0] + ' | ' + x[1] + ' | ' + x[2]) };
    });
    // ---------- 2. each deck as a file ----------
    await step('each deck reads strictly with nothing to report: a presentation of 16 : 9, 1600 × 900, its slides with ids, names and one line of speaker notes', async () => {
      const R = await ev(keys => keys.map(k => { const T = newTemplate(k), r = readFig(JSON.stringify(T), 'strict'), sc = r.scene; return { k, rows: r.report.rows.length, deck: isDeck(sc), w: sc.w, h: sc.h, n: sc.slides.length,
        names: sc.slides.every(s => typeof s.name === 'string' && s.name.trim()), notes: sc.slides.every(s => typeof s.notes === 'string' && s.notes.trim() && !/\n/.test(s.notes) && s.notes.length <= 200), ids: new Set(sc.slides.map(s => s.id)).size === sc.slides.length }; }), DECKS.map(d => d[0]));
      return { pass: R.every(x => !x.rows && x.deck && x.w === 1600 && x.h === 900 && x.names && x.notes && x.ids), got: R.filter(x => x.rows || !x.deck || !x.names || !x.notes || !x.ids) };
    });
    await step('each deck uses only the editor\'s own elements (text, box, chip, arrow, shape, built-in icon, QR code), and every icon is a built-in one', async () => {
      const R = await ev(keys => keys.map(k => { const sc = newTemplate(k), O = sc.slides.flatMap(s => s.objects), types = [...new Set(O.map(o => o.type))], bad = O.filter(o => o.type === 'icon' && !(ICONS[o.kind] && !String(o.kind).startsWith('u_'))).map(o => o.kind);
        return { k, types, bad, icons: O.filter(o => o.type === 'icon').length }; }), DECKS.map(d => d[0]));
      const ok = R.every(x => x.types.every(y => ['text', 'box', 'chip', 'arrow', 'shape', 'icon', 'qr'].includes(y)) && !x.bad.length);
      return { pass: ok, got: R };
    });
    await step(`text sizes on a 1600 × 900 slide: nothing under ${MIN_TEXT} px, points and card text ${MIN_BODY} px, slide titles ${MIN_TITLE} px, the title slide's title ${MIN_COVER} px or more`, async () => {
      const R = await ev(([keys, a, b, c, d]) => { const out = []; for (const k of keys) newTemplate(k).slides.forEach((s, i) => s.objects.forEach(o => {
        const t = o.type === 'text' || o.type === 'chip' ? o.text : o.type === 'box' ? o.text : '', z = +o.size || 0;
        if ((t && String(t).trim() && z < a) || (o.type === 'box' && o.title && (+o.titleSize || 0) < a) || (o.type === 'icon' && o.label && (+o.labelSize || 0) < a)) out.push([k, i + 1, o.id, z, String(t || o.title || o.label).slice(0, 30)]);
        if (o.name === 'title' && z < (s.name === 'Title' ? c : b)) out.push([k, i + 1, o.id, 'title', z]);
        if (o.name === 'points' && z < d) out.push([k, i + 1, o.id, 'points', z]);
        if (o.type === 'box' && o.title && o.text && (+o.size || 0) < d) out.push([k, i + 1, o.id, 'card text', o.size]); })); return out; }, [DECKS.map(d => d[0]), MIN_TEXT, MIN_TITLE, MIN_COVER, MIN_BODY]);
      return { pass: !R.length, got: R };
    });
    await step('general wording: no word of one field in any deck\'s text or notes', async () => {
      const R = await ev(keys => keys.map(k => { const sc = newTemplate(k); return [k, sc.slides.flatMap(s => [s.name, s.notes].concat(s.objects.flatMap(o => [o.text, o.title, o.label, o.name]))).filter(x => typeof x === 'string').join('\n')]; }), DECKS.map(d => d[0]));
      const bad = R.map(([k, txt]) => [k, (txt.match(FIELD_WORDS) || [])[0]]).filter(x => x[1]);
      return { pass: !bad.length, got: bad };
    });
    // ---------- 3. the tab ----------
    await step('Presentations: New presentation stays the first New card; Starting decks… comes second', async () => {
      await openTab();
      const L = await ev(s => [...document.querySelectorAll(s + ' [data-wall-newb], ' + s + ' .hmgrid .hmc.hmnew')].filter(b => b.offsetParent).map(b => b.textContent.trim()), P);
      await t.shot('decks-wall-1366');
      return { pass: /New presentation/.test(L[0] || '') && /Starting decks…/.test(L[1] || ''), got: L };
    });
    await step('Starting decks…: a card for Title and content, then one per deck in the pinned order, each with its most telling slide drawn (the pinned one, found by its heading), "N slides · length" and a description', async () => {
      const b = page.locator(P + ' [data-wall-newb="1"]:visible, ' + P + ' .hmc.hmnew:visible').filter({ hasText: 'Starting decks…' }).first();
      await b.click(); await page.waitForSelector(P + ' [data-prs-view="decks"] .hmc[data-prs-deck]'); await wait(800);
      const C = await ev(s => [...document.querySelectorAll(s + ' [data-prs-view="decks"] .hmc[data-prs-deck]')].map(c => ({ k: c.dataset.prsDeck, nm: c.querySelector('.hmnm').textContent, dt: c.querySelector('.hmdt').textContent, dsc: c.querySelector('.prs-dsc').textContent, drawn: !!c.querySelector('[data-prs-sheet][data-drawn="1"]'), svg: ((c.querySelector('[data-prs-sheet]') || {}).shadowRoot || { innerHTML: '' }).innerHTML })), P);
      const heads = await ev(pv => PRES_DECKS.map(d => { const s = newTemplate(d[0]).slides[pv[d[0]] - 1], t = s.objects.find(o => o.type === 'text'); return t ? t.text : ''; }), PV);
      const esc = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      await t.shot('decks-picker-1366');
      const ok = C.length === DECKS.length + 1 && C[0].k === 'slides' && C[0].dt === '2 slides' && DECKS.every((d, i) => C[i + 1].k === d[0] && C[i + 1].nm === d[1] && C[i + 1].dt.startsWith(d[2] + (d[2] === 1 ? ' slide · ' : ' slides · ')) && C[i + 1].dsc.length > 20) && C.every(c => c.drawn) && DECKS.every((d, i) => C[i + 1].svg.includes(esc(heads[i])));
      return { pass: ok, got: C.map((c, i) => c.k + ' | ' + c.nm + ' | ' + c.dt + ' | ' + c.drawn + ' | ' + (i ? heads[i - 1] + ' ' + c.svg.includes(esc(heads[i - 1])) : '')) };
    });
    // ---------- 4. every deck: made through the card, opened, measured, drawn ----------
    const made = {};
    for (const [k, nm, n, stem] of DECKS) {
      await step(`${nm}: its card asks for the name only (suggested "${stem}") and says what it holds; Create writes ${n} slide${n === 1 ? '' : 's'} and opens it with no warning`, async () => {
        await go('zz-presentations.json'); await openTab();
        await page.locator(P + ' [data-wall-newb="1"]:visible, ' + P + ' .hmc.hmnew:visible').filter({ hasText: 'Starting decks…' }).first().click();
        await page.waitForSelector(P + ` .hmc[data-prs-deck="${k}"]`); await page.click(P + ` .hmc[data-prs-deck="${k}"]`); await page.waitForSelector('#nfName');
        const d = await ev(() => ({ h: document.querySelector('#modal h2').textContent, name: document.querySelector('#nfName').value, pres: (document.querySelector('#nfPres') || {}).textContent || '', tplHidden: getComputedStyle(document.querySelector('#nfTpl').closest('.row')).display === 'none' }));
        if (k === 'deckConf') await t.shot('decks-new-dialog-1366');
        perr.length = 0; cerr.length = 0; f404.length = 0;
        await Promise.all([page.waitForURL(u => String(u).includes('file=' + d.name + '.json'), { timeout: 30000 }), page.click('#nfGo')]);
        await ready(d.name + '.json'); await ev(() => fig.iconsReady && fig.iconsReady()); await wait(700);
        const F = JSON.parse(RT(d.name + '.json')); made[k] = d.name + '.json';
        const open = await ev(() => ({ toast: (document.querySelector('#toast.show') || {}).textContent || '', note: !!document.querySelector('.readnote:not([hidden]), #readNote:not([hidden])'), held: typeof badNewer !== 'undefined' && !!badNewer }));
        return { pass: d.h === 'New presentation' && d.name === stem && d.tplHidden && d.pres.startsWith(nm + ':') && new RegExp(n + ' slides? \\(16 : 9\\)').test(d.pres) && F.slides.length === n && !open.note && !open.held && !perr.length && !cerr.length, got: { d, n: F.slides.length, open, perr, cerr, f404 } };
      });
      await step(`${nm}: every element inside its slide, no text over other text, no text out of its box, nothing for fig.check to warn about`, async () => {
        const R = await ev(async () => {
          // a QR code is encoded when its slide is first drawn (the editor's own QR library): wait for each before the check reads its drawing
          for (let i = 1; i <= fig.slides().length; i++) { fig.slide(i); for (let w = 0; w < 60 && scene.objects.some(o => o.type === 'qr' && o.encodedUrl !== o.url); w++) await new Promise(r => setTimeout(r, 100)); }
          const rows = fig.check({ slides: true }).filter(r => r.level !== 'info'), out = [], N = fig.slides().length;
          for (let i = 1; i <= N; i++) { fig.slide(i);
            for (const o of scene.objects) { const b = bbox(o.id); if (!b) continue; if (b.x < -1 || b.y < -1 || b.x + b.w > scene.w + 1 || b.y + b.h > scene.h + 1) out.push({ slide: i, id: o.id, type: o.type, b: [b.x, b.y, b.w, b.h].map(Math.round) });
              if (o.type === 'box' && (o.text || o.title)) { const g = document.querySelector('#content [data-id="' + o.id + '"]'), r = g && g.querySelector('rect'); if (g && r) { const G = g.getBBox(), Rb = r.getBBox(); if (G.height > Rb.height + 3 || G.width > Rb.width + 3) out.push({ slide: i, id: o.id, out: 'text out of its box', G: [G.width, G.height].map(Math.round), R: [Rb.width, Rb.height].map(Math.round) }); } } } }
          fig.slide(1); return { rows: rows.map(r => ({ slide: r.slide, id: r.id, msg: r.msg })), out };
        });
        return { pass: !R.rows.length && !R.out.length, got: R };
      });
      await step(`${nm}: every slide drawn to PNG, and a contact sheet`, async () => {
        const R = await ev(async key => {
          const N = fig.slides().length, cols = N <= 4 ? N : N <= 9 ? 3 : 4, tw = 480, th = 270, pad = 16, lab = 30, rows = Math.ceil(N / cols);
          const sheet = document.createElement('canvas'); sheet.width = cols * (tw + pad) + pad; sheet.height = rows * (th + pad + lab) + pad + 50; const x = sheet.getContext('2d');
          x.fillStyle = '#e9ecf2'; x.fillRect(0, 0, sheet.width, sheet.height); x.fillStyle = '#1f2937'; x.font = 'bold 22px sans-serif'; x.fillText(PRES_DECKS.find(d => d[0] === key)[1] + ' · ' + N + (N === 1 ? ' slide' : ' slides'), pad, 34);
          const files = [];
          for (let i = 0; i < N; i++) { fig.slide(i + 1); await new Promise(r => setTimeout(r, 60)); const p = await makePng(1600, 96); let s = ''; for (let j = 0; j < p.bytes.length; j += 32768) s += String.fromCharCode.apply(null, p.bytes.subarray(j, j + 32768)); files.push(btoa(s));
            const img = new Image(); img.src = 'data:image/png;base64,' + files[i]; await img.decode(); const cx = pad + (i % cols) * (tw + pad), cy = 50 + pad + Math.floor(i / cols) * (th + pad + lab);
            x.drawImage(img, cx, cy, tw, th); x.strokeStyle = '#a3acbd'; x.strokeRect(cx + .5, cy + .5, tw - 1, th - 1); x.fillStyle = '#374151'; x.font = '16px sans-serif'; x.fillText((i + 1) + '. ' + (scene.slides[i].name || ''), cx, cy + th + 21); }
          fig.slide(1); return { files, sheet: sheet.toDataURL('image/png').split(',')[1] };
        }, k);
        R.files.forEach((b, i) => fs.writeFileSync(path.join(OUTD, k + '-' + String(i + 1).padStart(2, '0') + '.png'), Buffer.from(b, 'base64')));
        fs.writeFileSync(path.join(OUTD, 'sheet-' + k + '.png'), Buffer.from(R.sheet, 'base64'));
        return { pass: R.files.length === n && R.files.every(b => b.length > 2000), got: R.files.length };
      });
    }
    // ---------- 5. presenter view shows the notes ----------
    await step('the presenter view of a deck shows its slide\'s speaker notes', async () => {
      await go(made.deckConf); const note = await ev(() => scene.slides[0].notes);
      const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null), ev(() => showStart({ view: true }).catch(e => String(e)))]);
      const on = await until(() => { const p = fig.presenting(); return p && p.ready; }, null, 15000);
      let txt = ''; if (pop) { await pop.waitForLoadState().catch(() => {}); await wait(800); txt = await pop.evaluate(() => document.body.innerText).catch(() => ''); }
      if (pop) await pop.screenshot({ path: path.join(t.OUT, 'decks-presenter.png') }).catch(() => {});
      await ev(() => fig.present(false)); await wait(600);
      return { pass: !!pop && on && txt.includes(note), got: { pop: !!pop, on, note, txt: txt.slice(0, 300) } };
    });
    // ---------- 6. export (one deck): PowerPoint with notes, PDF ----------
    await step('Conference talk exports to PowerPoint: 10 slides, with the speaker notes', async () => {
      await go(made.deckConf); const before = exportsNow();
      await ev(() => presExport()); await page.waitForSelector('#exFmt', { timeout: 8000 }); await wait(400);
      await page.click('#exGo'); const f = await newExport(before, /\.pptx$/); await ev(() => { try { closeModal(); } catch (e) { /* none */ } });
      const z = f ? fs.readFileSync(path.join(DATA, 'exports', f)).toString('latin1') : '', n = new Set((z.match(/ppt\/slides\/slide\d+\.xml/g) || [])).size, nn = new Set((z.match(/ppt\/notesSlides\/notesSlide\d+\.xml/g) || [])).size;
      return { pass: !!f && n === 10 && nn >= 10, got: { f, n, nn } };
    });
    await step('Conference talk exports to PDF: one page per slide', async () => {
      await go(made.deckConf); const before = exportsNow();
      await ev(() => presExport()); await page.waitForSelector('#exFmt', { timeout: 8000 }); await wait(300);
      await page.selectOption('#exFmt', 'pdf'); await wait(300); await page.selectOption('#exSl', 'all').catch(() => {}); await wait(300);
      await page.click('#exGo'); const f = await newExport(before, /\.pdf$/); await ev(() => { try { closeModal(); } catch (e) { /* none */ } });
      const z = f ? fs.readFileSync(path.join(DATA, 'exports', f)).toString('latin1') : '', n = (z.match(/\/Type\s*\/Page[^s]/g) || []).length;
      return { pass: !!f && n === 10, got: { f, n } };
    });
    // ---------- 7. New figure and Home's templates ----------
    await step('File ▾ → New figure: Start from has the group "Presentations (starting decks)" after the basics, and a deck chosen there makes the deck', async () => {
      await go('zz-presentations.json'); await ev(() => menuActs.new()); await page.waitForSelector('#nfTpl');
      const g = await ev(() => { const s = document.querySelector('#nfTpl'), og = [...s.querySelectorAll('optgroup')].map(x => x.label), d = s.querySelector('optgroup[label="Presentations (starting decks)"]'); return { first: s.options[0].value, og, n: d ? d.querySelectorAll('option').length : 0, pres: !!document.querySelector('#nfPres') }; });
      await page.selectOption('#nfTpl', 'deckLecture'); await page.fill('#nfName', 'made-up-lecture');
      await Promise.all([page.waitForURL(u => String(u).includes('file=made-up-lecture.json'), { timeout: 30000 }), page.click('#nfGo')]); await ready('made-up-lecture.json');
      const F = JSON.parse(RT('made-up-lecture.json'));
      return { pass: g.first === 'blank' && g.og[0] === 'Presentations (starting decks)' && g.n === DECKS.length && !g.pres && F.slides.length === 10, got: { g, n: F.slides.length } };
    });
    await step('Home → Templates shows the decks as their own group after Basics, each card drawn', async () => {
      await ev(() => fig.home(true)); await wait(400);
      await ev(() => { const b = document.querySelector('#hmNav button[data-sec="templates"]'); if (b) b.click(); }); await page.waitForSelector('.hmtpl'); await wait(1500);
      const H = await ev(() => ({ heads: [...document.querySelectorAll('#home h3.hmh')].map(h => h.firstChild.textContent), decks: [...document.querySelectorAll('.hmtpl')].filter(c => /^deck/.test(c.dataset.v)).map(c => c.dataset.v) }));
      await t.shot('decks-home-templates-1366');
      return { pass: H.heads[0] === 'Basics' && H.heads[1] === 'Presentations' && H.decks.length === DECKS.length, got: H };
    });
    // ---------- 8. phone and dark ----------
    await step('Starting decks at 390 px (light and dark) and at 1366 dark: the view fits the width', async () => {
      const out = [];
      for (const [w, h, dark] of [[390, 800, false], [390, 800, true], [1366, 768, true]]) {
        await size(w, h, dark); await go('zz-presentations.json'); await openTab();
        await page.locator(P + ' [data-wall-newb="1"]:visible, ' + P + ' .hmc.hmnew:visible').filter({ hasText: 'Starting decks…' }).first().click(); await page.waitForSelector(P + ' [data-prs-view="decks"]'); await wait(700);
        const m = await ev(s => { const v = document.querySelector(s + ' [data-prs-view="decks"]'); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, vw: Math.round(v.getBoundingClientRect().right) }; }, P);
        await t.shot('decks-picker-' + w + (dark ? '-dark' : '')); out.push(m);
      }
      await size(1366, 768, false);
      return { pass: out.every(m => m.sw <= m.cw + 1 && m.vw <= m.cw + 1), got: out };
    });
    await step('no uncaught error', async () => ({ pass: !perr.length, got: perr }));
  }
};
