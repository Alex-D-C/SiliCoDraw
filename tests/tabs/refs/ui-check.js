// The References tab's UI check (Chromium, Playwright), run through the checks' runner:
//   node shot.js references tests/tabs/refs/ui-check.js
// It copies the made-up fixtures (fixtures/) into the run's figures folder, reloads, and clicks through the main flows, asserting each.
// Screenshots go to $OUT (the run's references/ folder). Returns {pass, steps: [{name, pass, got}]}. shots.js takes the theme and phone screenshots.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, tools) => { const S = []; try { return await run(page, ctx, tools, S); } catch (e) { S.push({ name: 'no driver error', pass: false, got: String(e && e.message || e).slice(0, 600) }); return { pass: false, passed: S.filter(s => s.pass).length, of: S.length, steps: S }; } };
async function run(page, ctx, { OUT, PORT, shot }, S) {
  const DATA = process.env.DATA, FX = path.join(__dirname, 'fixtures');
  const ok = (name, pass, got) => { S.push({ name, pass: !!pass, got }); };
  const libFile = () => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'assets/my-references.json'), 'utf8')); } catch (e) { return null; } };
  const rows = () => page.locator('.rl-row').count();
  const wait = ms => page.waitForTimeout(ms);
  const openTab = async () => {
    await page.goto(`http://localhost:${PORT}/?file=zz-references.json&tabdev=1&tab=references`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.SiliCoDrawTabs && SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === 'references'), null, { timeout: 30000 });
    await page.waitForFunction(() => !/cited in …/.test(document.querySelector('.rl-status') && document.querySelector('.rl-status').textContent || '…') && /“cited in” from|in your library/.test(document.querySelector('.rl-status').textContent), null, { timeout: 15000 }).catch(() => {});
    await wait(400);
  };
  // fixtures in, library out (a fresh start)
  for (const f of ['fig-alpha.json', 'fig-beta.json']) fs.copyFileSync(path.join(FX, f), path.join(DATA, f));
  fs.mkdirSync(path.join(DATA, 'archive'), { recursive: true }); fs.copyFileSync(path.join(FX, 'archive/fig-gamma.json'), path.join(DATA, 'archive/fig-gamma.json'));
  try { fs.unlinkSync(path.join(DATA, 'assets/my-references.json')); } catch (e) { /* none yet */ }
  fs.writeFileSync(path.join(DATA, 'zz-references.json'), '{"version":4,"w":1600,"h":900,"bg":"#ffffff","objects":[]}\n');
  await page.evaluate(() => { try { localStorage.removeItem('fig.tab.references.asked'); } catch (e) {} });
  await openTab();
  ok('empty library: the question to gather shows', await page.locator('.rl-empty', { hasText: 'Gather the references of your figures' }).count() === 1);
  await shot('refs-1-empty');

  // 1. gather: ask first, show what was found, then add
  await page.locator('.rl-bar button', { hasText: 'Gather from my figures' }).first().click();
  await page.waitForSelector('#akOk', { timeout: 5000 });
  ok('gather asks first', /3 figures and 1 archived figure/.test(await page.locator('#modal').innerText()), await page.locator('#modal').innerText());
  await page.click('#akOk');
  await page.waitForSelector('.rl-pv h3:has-text("What I found")', { timeout: 15000 });
  const pv = await page.locator('.rl-pv').innerText();
  ok('gather preview: 5 references in 3 figures, 3 different, 1 with differences', /Found 5 references in 3 figures/.test(pv) && /3 different references/.test(pv) && /1 with differences/.test(pv), pv.slice(0, 500));
  await shot('refs-2-gather-preview');
  ok('nothing written before Add', libFile() === null);
  await page.locator('.rl-pv button', { hasText: 'Add to my library' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.rl-row').length === 3, null, { timeout: 8000 }).catch(() => {});
  ok('3 references listed', await rows() === 3, await rows());
  await wait(800);
  let L = libFile();
  ok('library file written, one reference per line', L && L.refs.length === 3 && fs.readFileSync(path.join(DATA, 'assets/my-references.json'), 'utf8').trim().split('\n').length === 5, L && L.refs.length);
  const w1 = L && L.refs.find(r => r.doi === '10.5555/madeup.001');
  ok('the fullest copy kept, the difference listed', w1 && w1.volume === '6' && w1.issue === '2' && w1.diffs && w1.diffs[0].field === 'volume' && w1.diffs[0].value === '5', w1);
  await shot('refs-3-list');

  // 2. search and sort
  await page.fill('.rl-bar input[type=search]', 'pretend biology');
  await wait(200); ok('search: "pretend biology" finds 1', await rows() === 1, await rows());
  await page.fill('.rl-bar input[type=search]', '');
  await page.selectOption('select[aria-label="Sort"]', 'year'); await wait(200);
  const first = await page.locator('.rl-row .rl-who').first().innerText();
  ok('sort by year: 2024 first', /2024/.test(first), first);

  // 3. one reference: cited in, tag, note
  const row = () => page.locator('.rl-row', { hasText: 'Made-up worms' });
  await row().locator('.rl-main').click(); await wait(300);
  const det = await row().innerText();
  ok('cited in: both figures, cited', /fig-alpha · cited/.test(det) && /fig-beta · cited/.test(det), det.slice(0, 900));
  ok('the difference is shown with both values', /volume: library has “6”, fig-alpha has “5”/.test(det), '');
  await shot('refs-4-detail');
  await row().locator('.rl-tagadd').fill('aging'); await row().locator('.rl-tagadd').press('Enter'); await wait(300);
  await row().locator('.rl-note').fill('Made-up note: used for the pretend Fig. 2 claim'); await wait(1600);
  L = libFile(); const w2 = L.refs.find(r => r.doi === '10.5555/madeup.001');
  ok('tag and note kept in the file', w2.tags.includes('aging') && /pretend Fig\. 2/.test(w2.note), { tags: w2.tags, note: w2.note });

  // 4. cite in the open figure (the editor's own fig.addRef + fig.cite)
  await row().locator('.rl-acts button[data-fk="cite"]').click(); await wait(500);
  const fr = await page.evaluate(() => ({ refs: fig.refs(), cites: fig.get().objects.filter(o => o.cite).map(o => ({ cite: o.cite, text: o.text })) }));
  ok('cite: the open figure holds the reference and a citation', fr.refs.length === 1 && fr.cites.length === 1 && /Example et al\./.test(fr.cites[0].text) && !('note' in fr.refs[0]) && !('tags' in fr.refs[0]), fr);

  // 5. edit with the editor's own form. The open figure's copy matched the library, so it follows the edit at once (integration, day build
  //    2026-11-27), with Undo; a figure copy that has its own changes is not touched, but offered an update.
  await row().locator('.rl-acts button', { hasText: 'Edit…' }).click();
  await page.waitForSelector('#rfVolume', { timeout: 5000 });
  await page.fill('#rfVolume', '8'); await wait(500); await shot('refs-5-edit-form'); await page.click('#rfOk'); await wait(500);
  ok('edit: the open figure\'s copy (it matched the library) follows at once', (await page.evaluate(() => fig.refs()[0].volume)) === '8', await page.evaluate(() => fig.refs()[0]));
  ok('edit: the toast says so, with Undo', /updated in “zz-references”/.test(await page.locator('#toast').innerText()) && await page.locator('#toast button', { hasText: 'Undo' }).count() === 1, await page.locator('#toast').innerText());
  await wait(2500);
  let disk = null; try { disk = JSON.parse(fs.readFileSync(path.join(DATA, 'zz-references.json'), 'utf8')); } catch (e) { /* */ }
  ok('edit: saved to the figure file', disk && disk.refs && disk.refs[0].volume === '8', disk && disk.refs);
  L = libFile(); ok('edit: library entry v raised, volume 8, difference gone only if equal', L.refs.find(r => r.doi === '10.5555/madeup.001').volume === '8' && L.refs.find(r => r.doi === '10.5555/madeup.001').v > 1);
  // the figure gets its own change (as an edit in its In this file tab would), then the library is edited: an offer, not a change
  await page.evaluate(() => { const r = fig.refs()[0]; fig.updateRef(r.id, { pages: '10–20' }); });
  await row().locator('.rl-acts button', { hasText: 'Edit…' }).click();
  await page.waitForSelector('#rfVolume', { timeout: 5000 }); await page.fill('#rfVolume', '9'); await page.click('#rfOk'); await wait(500);
  ok('edit: a figure copy with its own changes gets the offer', await page.locator('.rl-offer').count() === 1, await page.locator('.rl-detail').first().innerText().catch(() => ''));
  ok('edit: that figure copy is not changed by itself', (await page.evaluate(() => fig.refs()[0].volume)) === '8');
  await shot('refs-6-offer');
  await page.locator('.rl-offer button', { hasText: 'Update the copy' }).click(); await wait(2500);
  ok('update: the open figure\'s copy now has volume 9', (await page.evaluate(() => fig.refs()[0].volume)) === '9');
  try { disk = JSON.parse(fs.readFileSync(path.join(DATA, 'zz-references.json'), 'utf8')); } catch (e) { /* */ }
  ok('update: saved to the figure file', disk && disk.refs && disk.refs[0].volume === '9', disk && disk.refs);

  // 6. import RIS and BibTeX files (the editor's refParse)
  await page.setInputFiles('.rl input[type=file]', path.join(FX, 'made-up-library.ris'));
  await page.waitForSelector('.rl-pv h3:has-text("made-up-library.ris")', { timeout: 5000 });
  const ip = await page.locator('.rl-pv').innerText();
  ok('import RIS preview: 3 read, 2 new, 1 already there with a difference', /Read 3 references/.test(ip) && /2 new/.test(ip) && /1 already there/.test(ip) && /1 with differences/.test(ip), ip.slice(0, 500));
  await shot('refs-7-import-preview');
  await page.locator('.rl-pv button', { hasText: 'Add to my library' }).click(); await wait(600);
  await page.setInputFiles('.rl input[type=file]', path.join(FX, 'made-up-library.bib'));
  await page.waitForSelector('.rl-pv h3:has-text("made-up-library.bib")', { timeout: 5000 });
  ok('import BibTeX preview: 1 new, 1 already there', /1 new/.test(await page.locator('.rl-pv').innerText()) && /1 already there/.test(await page.locator('.rl-pv').innerText()));
  await page.locator('.rl-pv button', { hasText: 'Add to my library' }).click(); await wait(800);
  ok('6 references after both imports', await rows() === 6, await rows());
  L = libFile(); ok('import tag on the imported ones', L.refs.filter(r => r.tags.some(t => /^from made-up-library/.test(t))).length === 4, L.refs.map(r => r.tags));

  // 7. tag filter
  await page.locator('.rl-chips button.rl-chip', { hasText: 'aging' }).click(); await wait(200);
  ok('tag filter "aging": 1 row', await rows() === 1, await rows());
  await page.locator('.rl-chips button.rl-chip', { hasText: 'aging' }).click(); await wait(200);

  // 8. export (the editor's refsRis / refsBib), all shown
  const dl = async fmt => { await page.selectOption('select[aria-label="Export format"]', fmt); const [d] = await Promise.all([page.waitForEvent('download'), page.locator('.rl-bar button', { hasText: 'Save…' }).click()]); const p = path.join(OUT, 'export.' + fmt); await d.saveAs(p); return fs.readFileSync(p, 'utf8'); };
  const ris = await dl('ris'), bib = await dl('bib');
  ok('export RIS: 6 records', (ris.match(/^TY {2}- /gm) || []).length === 6, (ris.match(/^TY {2}- /gm) || []).length);
  ok('export BibTeX: 6 entries', (bib.match(/^@\w+\{/gm) || []).length === 6, (bib.match(/^@\w+\{/gm) || []).length);
  ok('export RIS reads back through refParse: 6', (await page.evaluate(t => fig.parseRefs(t).length, ris)) === 6);
  ok('notes stay out unless ticked', !/Made-up note/.test(ris));

  // 9. remove, undo through the Removed filter
  const hb = () => page.locator('.rl-row', { hasText: 'handbook of imaginary methods' });
  await hb().locator('.rl-main').click(); await wait(200);
  await hb().locator('.rl-acts button', { hasText: 'Remove' }).click(); await wait(600);
  ok('remove: 5 rows left', await rows() === 5, await rows());
  L = libFile(); ok('file: the removed one is under removedRefs, not refs (Documents reads refs)', L && L.refs.length === 5 && (L.removedRefs || []).length === 1 && !L.refs.some(r => r.removed), L && { refs: L.refs.length, removed: (L.removedRefs || []).length });
  await page.selectOption('select[aria-label="Show"]', 'removed'); await wait(200);
  ok('Removed filter: 1', await rows() === 1);
  if ((await hb().locator('.rl-main').getAttribute('aria-expanded')) !== 'true') { await hb().locator('.rl-main').click(); await wait(200); }
  await hb().locator('button', { hasText: 'Restore' }).click(); await wait(500);
  await page.selectOption('select[aria-label="Show"]', 'all'); await wait(300);
  ok('restore: 6 rows', await rows() === 6, await rows());

  // 10. a second window: a change in one reaches the other (the store's file:changed, BroadcastChannel)
  const p2 = await ctx.newPage();
  await p2.goto(`http://localhost:${PORT}/?file=zz-references.json&tabdev=1&tab=references`, { waitUntil: 'load' });
  await p2.waitForFunction(() => document.querySelectorAll('.rl-row').length === 6, null, { timeout: 20000 }).catch(() => {});
  const atlas = pg => pg.locator('.rl-row', { hasText: 'fictional atlas' });
  await atlas(page).locator('.rl-main').click(); await wait(200);
  await atlas(page).locator('.rl-tagadd').fill('second-window-test'); await atlas(page).locator('.rl-tagadd').press('Enter');
  await p2.waitForFunction(() => /second-window-test/.test(document.querySelector('.rl-list').textContent), null, { timeout: 8000 }).catch(() => {});
  ok('a second window shows the new tag without a reload', /second-window-test/.test(await p2.locator('.rl-list').innerText()));
  await p2.close();

  // 10b. repaired defects (an independent checker's findings)
  const toy = pg => pg.locator('.rl-row', { hasText: 'toy model' });
  const expand = async (r) => { if ((await r.locator('.rl-main').getAttribute('aria-expanded')) !== 'true') { await r.locator('.rl-main').click(); await wait(250); } };
  const noteOf = re => ((libFile() || { refs: [] }).refs.find(e => re.test(e.title)) || {}).note;
  // a note typed just before Home closes is saved (the queued save keeps its own api)
  await expand(toy(page)); await toy(page).locator('.rl-note').fill('QUICKNOTE typed just before leaving'); await page.click('#hmBack'); await wait(1500);
  ok('note typed, then Home closed at once: in the file', noteOf(/toy model/) === 'QUICKNOTE typed just before leaving', noteOf(/toy model/));
  // a note typed just before a reload is saved (pagehide, or put back from the browser's journal on the next start)
  await openTab(); await expand(toy(page)); await toy(page).locator('.rl-note').fill('RELOADNOTE'); await openTab(); await wait(1200);
  ok('note typed, then reload at once: in the file', noteOf(/toy model/) === 'RELOADNOTE', noteOf(/toy model/));
  // a change the browser cut off before it reached the file (kept in this browser's journal) is put back on the next start
  { const L0 = libFile(), e0 = L0.refs.find(e => /toy model/.test(e.title));
    await page.evaluate(j => localStorage.setItem('fig.tab.references.pending', JSON.stringify(j)), { at: new Date().toISOString(), refs: [Object.assign({}, e0, { v: e0.v + 1, note: 'JOURNALNOTE', changed: new Date().toISOString() })], merged: {} });
    await openTab(); await wait(1200);
    ok('journal: an unsaved change is put back from this browser on the next start', noteOf(/toy model/) === 'JOURNALNOTE' && (await page.evaluate(() => localStorage.getItem('fig.tab.references.pending'))) === null, noteOf(/toy model/));
    await expand(toy(page)); await toy(page).locator('.rl-note').fill('RELOADNOTE'); await wait(1200); }
  ok('the note shows after the reload', (await (async () => { await expand(toy(page)); return toy(page).locator('.rl-note').inputValue(); })()) === 'RELOADNOTE');
  // two windows saving at the same moment: both edits reach the file
  { const p3 = await ctx.newPage();
    await p3.goto(`http://localhost:${PORT}/?file=zz-references.json&tabdev=1&tab=references`, { waitUntil: 'load' });
    await p3.waitForFunction(() => document.querySelectorAll('.rl-row').length >= 6, null, { timeout: 20000 }).catch(() => {}); await p3.waitForTimeout(400);
    const a = atlas(page), b = toy(p3); await expand(a); await expand(b);
    await a.locator('.rl-tagadd').fill('raceA'); await b.locator('.rl-tagadd').fill('raceB');
    await Promise.all([a.locator('.rl-tagadd').press('Enter'), b.locator('.rl-tagadd').press('Enter')]); await wait(3000);
    const tg = re => ((libFile() || { refs: [] }).refs.find(e => re.test(e.title)) || {}).tags || [];
    ok('two windows at the same moment: both tags in the file', tg(/fictional atlas/).includes('raceA') && tg(/toy model/).includes('raceB'), { atlas: tg(/fictional atlas/), toy: tg(/toy model/) });
    await p3.close(); await wait(500);
    ok('and still both after the second window closed', tg(/fictional atlas/).includes('raceA') && tg(/toy model/).includes('raceB'));
  }
  // keyboard focus stays in place after a redraw
  await openTab();
  await toy(page).locator('.rl-main').focus(); await page.keyboard.press('Enter'); await wait(250);
  const fk = () => page.evaluate(() => { const a = document.activeElement; const r = a && a.closest('[data-lid]'); return a.tagName + ':' + (a.dataset.fk || '') + ':' + (r ? r.textContent.slice(0, 60) : ''); });
  let f = await fk(); ok('keyboard: Enter on a row keeps focus on it', /^BUTTON:main:.*toy model/.test(f), f);
  await toy(page).locator('.rl-x').first().focus(); await page.keyboard.press('Enter'); await wait(250);
  f = await fk(); ok('keyboard: removing a tag keeps focus in the row', /toy model/.test(f) && !/^BODY/.test(f), f);
  const worms = () => page.locator('.rl-row', { hasText: 'Made-up worms' }); await expand(worms());
  if (await worms().locator('button', { hasText: 'Dismiss' }).count()) { await worms().locator('button', { hasText: 'Dismiss' }).first().focus(); await page.keyboard.press('Enter'); await wait(250); f = await fk(); ok('keyboard: Dismiss keeps focus in the row', /Made-up worms/.test(f) && !/^BODY/.test(f), f); }
  else ok('keyboard: Dismiss keeps focus in the row (a difference to dismiss)', false, 'no Dismiss button');
  // citing a reference that is already cited asks first (warns, does not block)
  { const n0 = await page.evaluate(() => fig.get().objects.filter(o => o.cite).length);
    await worms().locator('.rl-acts button[data-fk="cite"]').click();
    const asked = await page.waitForSelector('#akOk', { timeout: 4000 }).then(() => page.locator('#modal').innerText()).catch(() => '');
    ok('cite twice: it asks first ("already cited")', /already cited/.test(asked) && /Cite again/.test(asked), asked.slice(0, 200));
    if (asked) await page.click('#akNo'); await wait(300);
    ok('cite twice, Cancel: no second citation', (await page.evaluate(() => fig.get().objects.filter(o => o.cite).length)) === n0); }
  // pasted text that is no reference: the preview says so
  await page.locator('.rl-bar button', { hasText: 'Add references' }).click(); await wait(200);
  await page.fill('.rl-paste', 'hello world, this is not a reference'); await page.locator('.rl-pv button', { hasText: 'Read them' }).click(); await wait(300);
  { const t = await page.locator('.rl-pv').innerText(); ok('paste plain text: a warning that it may not be a reference', /may not be a reference/.test(t) && /Any line of text becomes a reference/.test(t), t.slice(0, 300)); }
  await page.locator('.rl-pv button', { hasText: 'Cancel' }).click(); await wait(200);
  // long titles wrap (desktop and phone), and the "cited in" column does not run over the authors
  { const long = 'A deliberately very long made-up title about imaginary worms and pretend diets that goes on and on so that it cannot fit on one line of the list';
    const ris = 'TY  - JOUR\nAU  - Extraordinarilylongsurnamewithoutanybreaksatallwhatsoever, Quinn\nTI  - ' + long + '\nT2  - Journal of Made-up Results\nPY  - 2020\nDO  - 10.5555/madeup.long\nER  - \n';
    await page.locator('.rl-bar button', { hasText: 'Add references' }).click(); await wait(200);
    await page.fill('.rl-paste', ris); await page.locator('.rl-pv button', { hasText: 'Read them' }).click(); await wait(300);
    await page.locator('.rl-pv button', { hasText: 'Add to my library' }).click(); await wait(800);
    const meas = () => page.evaluate(() => { const r = [...document.querySelectorAll('.rl-row')].find(x => /deliberately very long/.test(x.textContent)); if (!r) return null; const t = r.querySelector('.rl-title'), m = r.querySelector('.rl-main'), sd = r.querySelector('.rl-side'), lst = document.querySelector('.rl-list'); const mr = m.getBoundingClientRect(), sr = sd.getBoundingClientRect(), lr = lst.getBoundingClientRect();
      return { ws: getComputedStyle(t).whiteSpace, clipped: t.scrollWidth > t.clientWidth + 1, overRight: mr.right > lr.right + 1, overlap: sr.top < mr.bottom - 1 && sr.left < mr.right - 1, lines: Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight)) }; });
    let m = await meas(); ok('long title at 1400 px: wraps, not clipped, no overlap', m && m.ws !== 'nowrap' && !m.clipped && !m.overRight && !m.overlap && m.lines >= 2, m);
    await page.setViewportSize({ width: 390, height: 844 }); await openTab();
    m = await meas(); ok('long title at 390 px: wraps, not clipped', m && m.ws !== 'nowrap' && !m.clipped && !m.overRight, m);
    await shot('refs-9-long-title-phone');
    await page.setViewportSize({ width: 1400, height: 900 }); await openTab(); }
  await shot('refs-8-after');

  // 11. "cited in" link opens the figure
  await expand(atlas(page)); await atlas(page).locator('.rl-cites button.rl-link', { hasText: 'fig-alpha' }).click();
  await page.waitForURL(/file=fig-alpha\.json/, { timeout: 10000 }).catch(() => {});
  ok('cited in: the link opens fig-alpha.json', /file=fig-alpha\.json/.test(page.url()), page.url());
  return { pass: S.every(s => s.pass), passed: S.filter(s => s.pass).length, of: S.length, steps: S };
}
