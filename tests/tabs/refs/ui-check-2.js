// The References tab's second UI check (Chromium, Playwright): the day build of 2026-11-27, toward a usable prototype.
//   node shot.js references tests/tabs/refs/ui-check-2.js
// Everything is made up. There is no network in the sandbox: the look-ups go through the editor's own refLookup, and Playwright answers
// its requests to Crossref and DataCite with made-up records (page.route), so the real code path runs and nothing leaves the machine.
// Flows: Add references… with identifiers (asks first; Cancel sends nothing; found, unknown), Fill one in by hand (the editor's refForm),
// Look up on one reference (fills in, lists a difference, never overwrites), the open figure's line (differs: Update with Undo; missing:
// Add), possible duplicates (Merge, Ctrl+Z splits, a preprint pair), Delete for good (stays gone after a reload), Shift-click, Ctrl+A and Esc,
// CSL JSON export read back, Undo of an import. Returns {pass, passed, of, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, tools) => { const S = []; try { return await run(page, ctx, tools, S); } catch (e) { S.push({ name: 'no driver error', pass: false, got: String(e && e.stack || e).slice(0, 800) }); return { pass: false, passed: S.filter(s => s.pass).length, of: S.length, steps: S }; } };
async function run(page, ctx, { OUT, PORT, shot }, S) {
  const DATA = process.env.DATA, FX = path.join(__dirname, 'fixtures');
  const ok = (name, pass, got) => { S.push({ name, pass: !!pass, got }); };
  const libFile = () => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'assets/my-references.json'), 'utf8')); } catch (e) { return null; } };
  const rows = () => page.locator('.rl-row').count();
  const wait = ms => page.waitForTimeout(ms);
  const toastText = () => page.locator('#toast').innerText().catch(() => '');
  const openTab = async () => {
    await page.goto(`http://localhost:${PORT}/?file=zz-references.json&tabdev=1&tab=references`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.SiliCoDrawTabs && SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === 'references'), null, { timeout: 30000 });
    await page.waitForFunction(() => /“cited in” from/.test((document.querySelector('.rl-status') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
    await wait(400);
  };
  const row = t => page.locator('.rl-row', { hasText: t });
  const expand = async r => { if ((await r.locator('.rl-main').getAttribute('aria-expanded')) !== 'true') { await r.locator('.rl-main').click(); await wait(250); } };
  // made-up answers for the editor's own look-up (Crossref: {message: CSL}; an unknown DOI: 404 at Crossref and at DataCite)
  const asked = [];
  const REC = {
    '10.5555/madeup.lookup1': { DOI: '10.5555/madeup.lookup1', type: 'journal-article', title: ['A made-up record that a stub returned'], author: [{ family: 'Lookupson', given: 'Ada' }, { family: 'Stubbs', given: 'Bo' }], 'container-title': ['Journal of Made-up Results'], issued: { 'date-parts': [[2021]] }, volume: '7', page: '1-9' },
    '10.5555/madeup.001': { DOI: '10.5555/madeup.001', type: 'journal-article', title: ['Made-up worms live longer on imaginary diets'], author: [{ family: 'Example', given: 'Ada' }, { family: 'Sample', given: 'Bo' }, { family: 'Testcase', given: 'Cy' }], 'container-title': ['Journal of Made-up Results'], issued: { 'date-parts': [[2024]] }, volume: '7', issue: '2', page: '10-19', publisher: 'Made-up Press' }
  };
  await page.route('https://api.crossref.org/**', r => { const id = decodeURIComponent(r.request().url().split('/works/')[1] || ''); asked.push(id); const m = REC[id]; return m ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok', message: m }) }) : r.fulfill({ status: 404, body: 'Resource not found.' }); });
  await page.route('https://api.datacite.org/**', r => { asked.push('datacite'); return r.fulfill({ status: 404, body: '{}' }); });

  // a fresh start: fixtures, gather
  for (const f of ['fig-alpha.json', 'fig-beta.json']) fs.copyFileSync(path.join(FX, f), path.join(DATA, f));
  fs.mkdirSync(path.join(DATA, 'archive'), { recursive: true }); fs.copyFileSync(path.join(FX, 'archive/fig-gamma.json'), path.join(DATA, 'archive/fig-gamma.json'));
  try { fs.unlinkSync(path.join(DATA, 'assets/my-references.json')); } catch (e) { /* none yet */ }
  fs.writeFileSync(path.join(DATA, 'zz-references.json'), '{"version":4,"w":1600,"h":900,"bg":"#ffffff","objects":[]}\n');
  await openTab();
  await page.evaluate(() => { try { localStorage.removeItem('fig.tab.references.pending'); } catch (e) {} });
  await page.locator('.rl-bar button', { hasText: 'Gather from my figures' }).first().click(); await page.click('#akOk');
  await page.waitForSelector('.rl-pv button:has-text("Add to my library")', { timeout: 15000 }); await page.locator('.rl-pv button', { hasText: 'Add to my library' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.rl-row').length === 3, null, { timeout: 8000 }).catch(() => {});
  ok('start: 3 references gathered', await rows() === 3, await rows());

  // 1. Add references… with identifiers: the panel says what is sent; Cancel at the question sends nothing
  await page.locator('.rl-bar button', { hasText: 'Add references' }).click(); await wait(200);
  ok('Add references: the text box has the focus', await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('rl-paste')));
  await page.fill('.rl-paste', '10.5555/madeup.lookup1\n10.5555/madeup.unknown');
  await page.keyboard.press('Control+Enter'); await wait(300);
  const idp = await page.locator('.rl-pv').innerText();
  ok('identifiers: listed, with what is sent, before anything is sent', /2 identifiers to look up/.test(idp) && /Sends only/.test(idp) && /Crossref/.test(idp) && asked.length === 0, idp.slice(0, 400));
  await shot('refs2-1-ids');
  await page.locator('.rl-pv button', { hasText: 'Look up all 2' }).click(); await page.waitForSelector('#akOk', { timeout: 4000 });
  await page.click('#akNo'); await wait(300);
  ok('Cancel at the question: nothing sent', asked.length === 0, asked);
  await page.locator('.rl-pv button', { hasText: 'Look up all 2' }).click(); await page.waitForSelector('#akOk', { timeout: 4000 }); await page.click('#akOk');
  await page.waitForSelector('.rl-pv h3:has-text("What came back")', { timeout: 15000 }).catch(() => {});
  const back = await page.locator('.rl-pv').innerText();
  ok('look-up: one came back, the unknown one is said in plain words', /What came back/.test(back) && /1 new/.test(back) && /1 identifier could not be looked up/.test(back) && /10\.5555\/madeup\.unknown: Crossref and DataCite do not know/.test(back), back.slice(0, 600));
  ok('look-up: only the identifiers were sent (Crossref, then DataCite for the unknown one)', asked.join() === '10.5555/madeup.lookup1,10.5555/madeup.unknown,datacite', asked);
  await shot('refs2-2-came-back');
  await page.locator('.rl-pv button', { hasText: 'Add to my library' }).click(); await wait(800);
  let L = libFile();
  ok('look-up: added, with the record\'s fields', await rows() === 4 && L && L.refs.some(r => r.doi === '10.5555/madeup.lookup1' && r.volume === '7' && r.authors[0].family === 'Lookupson'), L && L.refs.map(r => r.doi));
  ok('one new reference: it is opened at once', (await row('stub returned').locator('.rl-main').getAttribute('aria-expanded')) === 'true');

  // 2. Fill one in by hand (the editor's own form)
  await page.locator('.rl-bar button', { hasText: 'Add references' }).click(); await wait(200);
  await page.locator('.rl-pv button', { hasText: 'Fill one in by hand' }).click(); await page.waitForSelector('#rfAuthors', { timeout: 4000 });
  await page.fill('#rfAuthors', 'Handmade, Hal\nExample, Ada'); await page.fill('#rfYear', '2018'); await page.fill('#rfTitle', 'A reference typed in by hand, made up');
  await page.fill('#rfContainer', 'Pretend Biology'); await page.click('#rfOk'); await wait(800);
  L = libFile();
  ok('by hand: added and opened, the toast offers Undo', await rows() === 5 && L.refs.some(r => /typed in by hand/.test(r.title)) && (await row('typed in by hand').locator('.rl-main').getAttribute('aria-expanded')) === 'true' && /Undo/.test(await toastText()), { rows: await rows(), toast: await toastText() });
  // the same one again: no second copy, it opens the one there
  await page.locator('.rl-bar button', { hasText: 'Add references' }).click(); await wait(200);
  await page.locator('.rl-pv button', { hasText: 'Fill one in by hand' }).click(); await page.waitForSelector('#rfAuthors', { timeout: 4000 });
  await page.fill('#rfAuthors', 'Handmade, Hal\nExample, Ada'); await page.fill('#rfYear', '2018'); await page.fill('#rfTitle', 'A reference typed in by hand, made up'); await page.click('#rfOk'); await wait(500);
  ok('by hand, the same again: "already in your library", no second copy', await rows() === 5 && /Already in your library/.test(await toastText()), await toastText());

  // 3. Look up on one reference: fills in what it lacks (publisher), lists the differing volume, never overwrites it
  const worms = () => row('Made-up worms');
  await expand(worms());
  await worms().locator('.rl-acts button', { hasText: 'Look up' }).click(); await page.waitForSelector('#akOk', { timeout: 4000 });
  ok('Look up asks first, and says only the identifier is sent', /Sends only/.test(await page.locator('#modal').innerText()), await page.locator('#modal').innerText());
  await page.click('#akOk'); await wait(1200);
  L = libFile(); let w = L.refs.find(r => r.doi === '10.5555/madeup.001');
  ok('Look up: the missing publisher filled in, the volume kept, the other volume listed as a difference', w.publisher === 'Made-up Press' && w.volume === '6' && (w.diffs || []).some(d => d.field === 'volume' && d.value === '7' && /Crossref/.test(d.from)), w);
  await shot('refs2-3-looked-up');
  await page.keyboard.press('Control+z'); await wait(800);
  L = libFile(); w = L.refs.find(r => r.doi === '10.5555/madeup.001');
  ok('Ctrl+Z (not typing): the look-up is undone', !w.publisher && !(w.diffs || []).some(d => d.value === '7'), w);

  // 4. The open figure: a copy that differs gets a line with Update (and Undo); a reference the library lacks gets Add
  await page.evaluate(() => { const ids = fig.addRef([{ type: 'article', authors: [{ family: 'Sample', given: 'Bo' }], year: 2023, title: 'A fictional atlas of pretend cells', container: 'Pretend Biology', pmid: '99000001', volume: '99' }, { type: 'article', authors: [{ family: 'Onlyinfig', given: 'Olu' }], year: 2017, title: 'A made-up paper only the open figure holds', container: 'Pretend Biology' }]); fig.cite(ids, { style: 'short' }); });
  await wait(2500); await openTab();
  const fl = await page.locator('.rl-fig').innerText().catch(() => '');
  // (ground work 2026-11-27) what enters a figure enters the library by itself (the editor: request 4), so the second paper is there already and
  // the line has no "Add" any more; the copy that differs is listed in the entry's diffs, not written over it
  ok('the open figure: one copy differs; the reference only the figure held entered the library by itself', /has its own copies of 1 reference that differ/.test(fl) && !/not in your library yet/.test(fl) && (libFile().refs || []).some(r => /only the open figure holds/.test(r.title)), fl);
  await shot('refs2-4-figure-line');
  await page.locator('.rl-fig button', { hasText: 'Update it in the figure' }).click(); await wait(400);
  const atlasVol = () => page.evaluate(() => (fig.refs().find(r => r.pmid === '99000001') || {}).volume);
  ok('Update it in the figure: the figure\'s copy now matches the library', (await atlasVol()) === '12', await atlasVol());
  await page.locator('#toast button', { hasText: 'Undo' }).click(); await wait(300);
  ok('Undo puts the figure\'s copy back', (await atlasVol()) === '99', await atlasVol());
  ok('the differing volume is listed in the library entry, never written over it', (libFile().refs || []).some(r => r.pmid === '99000001' && r.volume === '12' && (r.diffs || []).some(d => d.field === 'volume' && d.value === '99')), (libFile().refs || []).find(r => r.pmid === '99000001'));
  await page.locator('.rl-fig .rl-figx').click(); await wait(200);
  ok('Not now hides the line', await page.locator('.rl-fig').count() === 0);

  // 5. Possible duplicates: the same title with another year, and a preprint; Merge, Ctrl+Z splits; link the preprint
  const dupRis = 'TY  - JOUR\nAU  - Placeholder, Cleo\nAU  - Example, Ada\nTI  - A toy model of nothing in particular\nT2  - Pretend Biology\nPY  - 2023\nVL  - 2\nER  - \n\n' +
    'TY  - UNPB\nAU  - Fakename, Dee\nTI  - A made-up paper about duplicated pretend findings\nT2  - madeupRxiv\nPY  - 2019\nDO  - 10.5555/madeup.pre\nER  - \n';
  await page.locator('.rl-bar button', { hasText: 'Add references' }).click(); await wait(200);
  await page.fill('.rl-paste', dupRis); await page.locator('.rl-pv button', { hasText: 'Read them' }).click(); await wait(300);
  await page.locator('.rl-pv button', { hasText: 'Add to my library' }).click(); await wait(800);
  ok('the status line counts a possible duplicate', /1 possible duplicate/.test(await page.locator('.rl-status').innerText()), await page.locator('.rl-status').innerText());
  await page.selectOption('select[aria-label="Show"]', 'dups'); await wait(300);
  const dp = await page.locator('.rl-list').innerText();
  ok('Possible duplicates: the pair, with the reason', await page.locator('.rl-dup').count() === 1 && /Same title(, years 2022 and 2023|, years 2023 and 2022|: a preprint and its published version\?)/.test(dp), dp.slice(0, 500));
  await shot('refs2-5-dups');
  await page.locator('.rl-dup button', { hasText: 'Merge…' }).click(); await wait(300);
  ok('Merge: a pick per differing field', /Merge two references/.test(await page.locator('.rl-pv').innerText()) && await page.locator('.rl-pv input[type=radio]').count() >= 4, await page.locator('.rl-pv').innerText());
  await shot('refs2-6-merge');
  const nLive = (libFile().refs || []).length;
  await page.locator('.rl-pv button', { hasText: /^Merge$/ }).click(); await wait(800);
  L = libFile();
  ok('merged: one fewer live reference, the other under removedRefs as merged', L.refs.length === nLive - 1 && (L.removedRefs || []).some(r => r.mergedInto && /toy model/.test(r.title)), { live: L.refs.length, removed: (L.removedRefs || []).map(r => r.mergedInto) });
  await page.locator('.rl-list').click({ position: { x: 5, y: 5 } }).catch(() => {}); await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Control+z'); await wait(800);
  L = libFile();
  ok('Ctrl+Z splits them again', L.refs.length === nLive && !(L.removedRefs || []).some(r => r.mergedInto), { live: L.refs.length });
  await page.locator('.rl-dup button', { hasText: 'Not the same' }).click(); await wait(500);
  ok('Not the same: the pair leaves the list', await page.locator('.rl-dup').count() === 0, await page.locator('.rl-list').innerText());
  // a preprint and its published version: a pair of its own (same title, one a preprint)
  const pub = 'TY  - JOUR\nAU  - Fakename, Dee\nTI  - A made-up paper about duplicated pretend findings\nT2  - Journal of Made-up Results\nPY  - 2020\nDO  - 10.5555/madeup.pub\nER  - \n';
  await page.locator('.rl-bar button', { hasText: 'Add references' }).click(); await wait(200);
  await page.fill('.rl-paste', pub); await page.locator('.rl-pv button', { hasText: 'Read them' }).click(); await wait(300);
  await page.locator('.rl-pv button', { hasText: 'Add to my library' }).click(); await wait(800);
  await page.selectOption('select[aria-label="Show"]', 'dups'); await wait(300);
  const pp = await page.locator('.rl-list').innerText();
  const isPreprintRead = (libFile().refs.find(r => r.doi === '10.5555/madeup.pre') || {}).type === 'preprint';
  if (isPreprintRead) {
    ok('a preprint and its published version are offered as a pair', /preprint and its published version/.test(pp), pp.slice(0, 400));
    await page.locator('.rl-dup button', { hasText: 'A preprint and its published version' }).click(); await wait(600);
    L = libFile(); const a = L.refs.find(r => r.doi === '10.5555/madeup.pre'), b = L.refs.find(r => r.doi === '10.5555/madeup.pub');
    ok('linked as a pair (kept apart: both stay live)', a && b && a.pair === b.lid && b.pair === a.lid, { a: a && a.pair, b: b && b.pair });
  } else ok('a preprint and its published version are offered as a pair (RIS TY UNPB read as a preprint)', false, 'refParse did not read UNPB as a preprint: ' + JSON.stringify(libFile().refs.find(r => r.doi === '10.5555/madeup.pre')));
  await page.selectOption('select[aria-label="Show"]', 'all'); await wait(300);

  // 6. Selection: Shift-click a range, Ctrl+A, Esc
  const cbs = page.locator('.rl-row input[type=checkbox]');
  await cbs.nth(0).click(); await cbs.nth(3).click({ modifiers: ['Shift'] }); await wait(200);
  ok('Shift-click selects the range', /4 selected/.test(await page.locator('.rl-selbar').innerText()), await page.locator('.rl-selbar').innerText());
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Control+a'); await wait(200);
  const nRows = await rows();
  ok('Ctrl+A selects all shown', new RegExp('^' + nRows + ' selected').test(await page.locator('.rl-selbar').innerText()), { rows: nRows, bar: await page.locator('.rl-selbar').innerText() });
  // 7. CSL JSON export of the selection, read back by the editor's own reader
  await page.selectOption('select[aria-label="Export format"]', 'csl');
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('.rl-bar button', { hasText: 'Save…' }).click()]);
  const cp = path.join(OUT, 'export.csl.json'); await d.saveAs(cp); const csl = fs.readFileSync(cp, 'utf8');
  let cj = null; try { cj = JSON.parse(csl); } catch (e) { /* */ }
  ok('CSL JSON: one item per selected reference, read back by refParse', cj && cj.length === nRows && (await page.evaluate(t => fig.parseRefs(t).length, csl)) === nRows, cj && cj.length);
  await page.keyboard.press('Escape'); await wait(200);
  ok('Esc clears the selection (Home stays open)', await page.locator('.rl-selbar').isHidden() && await page.locator('.rl').count() === 1);

  // 8. Remove, then Delete for good: asked, gone from the file, and still gone after a reload
  const hand = () => row('typed in by hand');
  await expand(hand()); await hand().locator('.rl-acts button', { hasText: 'Remove' }).click(); await wait(600);
  await page.selectOption('select[aria-label="Show"]', 'removed'); await wait(300);
  await expand(hand()); await hand().locator('button', { hasText: 'Delete for good' }).click(); await page.waitForSelector('#akOk', { timeout: 4000 });
  ok('Delete for good asks, and says it cannot be undone', /cannot be undone/.test(await page.locator('#modal').innerText()));
  await page.click('#akOk'); await wait(800);
  L = libFile();
  ok('deleted for good: not in refs nor removedRefs, its id kept under "deleted"', !L.refs.concat(L.removedRefs || []).some(r => /typed in by hand/.test(r.title)) && Object.keys(L.deleted || {}).length === 1, { deleted: L.deleted });
  await openTab(); await page.selectOption('select[aria-label="Show"]', 'removed'); await wait(300);
  ok('after a reload it is still gone', await row('typed in by hand').count() === 0);
  await page.selectOption('select[aria-label="Show"]', 'all'); await wait(300);

  // 9. Undo of an import: what it added goes again
  const before = await rows();
  await page.setInputFiles('.rl-bar input[type=file]', path.join(FX, 'made-up-library.bib'));
  await page.waitForSelector('.rl-pv button:has-text("Add to my library")', { timeout: 5000 }); await page.locator('.rl-pv button', { hasText: 'Add to my library' }).click(); await wait(700);
  const mid = await rows();
  await page.locator('#toast button', { hasText: 'Undo' }).click(); await wait(800);
  ok('Undo of an import: the added references go again', mid > before && await rows() === before && !(libFile().refs || []).some(r => r.doi === '10.5555/madeup.005'), { before, mid, after: await rows() });

  // 10. 390 px: the new panels fit
  await page.setViewportSize({ width: 390, height: 844 }); await openTab();
  await page.locator('.rl-bar button', { hasText: 'Add references' }).click(); await wait(200);
  await page.fill('.rl-paste', '10.5555/madeup.lookup1'); await page.keyboard.press('Control+Enter'); await wait(300);
  const over = await page.evaluate(() => [...document.querySelectorAll('.rl *')].filter(n => n.getBoundingClientRect().right > innerWidth + 1).map(n => n.className || n.tagName).slice(0, 5));
  ok('390 px: nothing runs past the right edge', !over.length, over);
  await shot('refs2-7-phone-ids');
  await page.setViewportSize({ width: 1400, height: 900 });
  return { pass: S.every(s => s.pass), passed: S.filter(s => s.pass).length, of: S.length, steps: S };
}
