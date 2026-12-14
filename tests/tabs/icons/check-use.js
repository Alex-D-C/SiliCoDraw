// Icon studio as a person uses it (studio round, 2026-12-09): one step per bug or friction found and fixed in that round. A steps file for shot.js,
// on a fresh figures folder, at the tester's screen size:
//   rm -rf iconstudio/data; W=1366 H=768 node shot.js iconstudio tests/tabs/icons/check-use.js
// Real mouse and keys, made-up names only. Each step fails on the program from before the round (steps 8 and 9: round fumisc, 2026-12-10).
module.exports = async (page, ctx, { shot }) => {
  const R = [], ok = (name, pass, got) => { R.push({ name, pass: !!pass, got }); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = ms => page.waitForTimeout(ms);
  const vb = pg => pg.evaluate(() => document.querySelector('svg.ics-art').getAttribute('viewBox').split(' ').map(Number));
  const toScreen = async (u, v, pg) => { pg = pg || page; const b = await pg.locator('svg.ics-art').boundingBox(), V = await vb(pg); return [b.x + (u - V[0]) / V[2] * b.width, b.y + (v - V[1]) / V[3] * b.height]; };
  const drag = async (a, b, pg) => { pg = pg || page; const p = await toScreen(a[0], a[1], pg), q = await toScreen(b[0], b[1], pg); await pg.mouse.move(p[0], p[1]); await pg.mouse.down(); await pg.mouse.move((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); await pg.mouse.move(q[0], q[1]); await pg.mouse.up(); await pg.waitForTimeout(100); };
  const tool = async (k, pg) => { await (pg || page).click(`.ics-tools button[data-tool="${k}"]`); await wait(40); };
  const artIntoView = pg => (pg || page).evaluate(() => document.querySelector('svg.ics-art').scrollIntoView({ block: 'center' }));
  const top = pg => (pg || page).evaluate(() => ({ name: document.querySelector('.ics-name').textContent, status: document.querySelector('.ics-status').textContent, msg: document.querySelector('.ics-msg').textContent, step: [...document.querySelectorAll('.ics-step[aria-current]')].map(b => b.textContent).join() }));
  const saveBtns = () => ev(() => [...document.querySelectorAll('.ics-save button')].map(b => b.textContent + (b.disabled ? ' (off)' : '')));
  const files = () => ev(async () => (await SiliCoDrawTabs.store.list('assets/')).filter(x => /^assets\/icon-draft-/.test(x.path)).length);
  const fills = () => ev(() => [...document.querySelectorAll('.ics-art [data-id]')].map(n => n.getAttribute('fill')));
  try {
    await page.waitForSelector('svg.ics-art');
    await ev(() => { try { localStorage.setItem('fig.tab.iconstudio.smart', 'off'); } catch (e) { /* none */ } });

    // 1. Remove draft… on an empty draft that was never kept
    await page.click('button:has-text("New blank")'); await wait(300);
    const n0 = await files();
    await page.click('button:has-text("Remove draft…")'); await wait(300);
    const asked = await ev(() => { const m = document.getElementById('modal'); return !!m && !m.hidden; });
    if (asked) { await page.keyboard.press('Escape'); await wait(200); }
    const t1 = await top();
    ok('Remove draft… on an empty draft never kept: no question, and it says there is nothing to remove (it said "moved to the trash")', !asked && /nothing to remove/.test(t1.msg) && !/trash/.test(t1.msg) && (await files()) === n0, { asked, msg: t1.msg });

    // 2. the main color follows the picker while it moves (input), and the pick is one undo step (change)
    await artIntoView(); await tool('rect'); await drag([-30, -30], [25, 25]); await wait(900);
    const f0 = await fills();
    await ev(() => { const i = document.querySelector('.ics-side input[aria-label="Main color"]'); i.value = '#ff8800'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(150);
    const fLive = await fills();
    await ev(() => { const i = document.querySelector('.ics-side input[aria-label="Main color"]'); i.value = '#ff6600'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(300);
    const fDone = await fills();
    await page.locator('svg.ics-art').focus(); await page.keyboard.press('Control+z'); await wait(300);
    const fUndo = await fills();
    ok('the main color: the drawing follows the color picker as it moves; one Ctrl+Z after the pick goes back to the color before it', fLive[0] === '#ff8800' && fDone[0] === '#ff6600' && fUndo[0] === f0[0], { f0, fLive, fDone, fUndo });
    await page.keyboard.press('Control+y'); await wait(300);

    // 3. after Save, the five steps are on step 5 at once (they stayed on 3 until the next change)
    await page.fill('.ics-save input[aria-label="Name"]', 'made-up use box');
    await page.locator('.ics-save button.primary').click(); await wait(900);
    const t3 = await top();
    ok('after Save to My icons the five steps are on "5 Check and save" at once', /^5 /.test(t3.step), t3.step);

    // 4. Esc after a button of the selection's cards: the keyboard goes back to the drawing area (it landed on a far control:
    //    the Pencil slider, where the next Esc closed Home); a second Esc asks again instead of closing Home
    await artIntoView(); await tool('select');
    { const p = await toScreen(0, 0); await page.mouse.click(p[0], p[1]); await wait(200); }
    await page.locator('.ics-side .ics-chips button', { hasText: 'Mirror left-right' }).click(); await wait(200);
    await page.keyboard.press('Escape'); await wait(200);
    const f4 = await ev(() => { const a = document.activeElement; return { art: a && a.classList.contains('ics-art'), what: a ? a.tagName + ' ' + (a.getAttribute('aria-label') || a.textContent || '').slice(0, 40) : '' }; });
    await page.keyboard.press('Escape'); await wait(200);
    const still = await ev(() => !!document.querySelector('.ics-board') && !!document.querySelector('.ics-board').offsetParent);
    ok('Esc after a click on a selection button (Mirror left-right) deselects and gives the keyboard to the drawing area; a second Esc keeps Home open and says a further Esc closes it', f4.art && still && /Esc again/.test((await top()).msg), { f4, still });
    // and Esc on a slider is the studio's too (one Esc there closed Home); after the 1.5 s in which a second Esc closes Home
    await wait(1700);
    await page.locator('.ics-side input[aria-label="Pencil: smoother or more detail"]').focus(); await page.keyboard.press('Escape'); await wait(200);
    const still2 = await ev(() => !!document.querySelector('.ics-board') && !!document.querySelector('.ics-board').offsetParent);
    ok('Esc on the Pencil slider does not close Home at once (the studio asks for a second Esc)', still2 && /Esc again/.test((await top()).msg), (await top()).msg);
    // Delete from a selection button: the keyboard goes back to the drawing area too
    await page.click('.ics-top button:has-text("New blank")'); await wait(300);
    await artIntoView(); await tool('rect'); await drag([-20, -20], [20, 20]); await tool('select');
    { const p = await toScreen(0, 0); await page.mouse.click(p[0], p[1]); await wait(200); }
    await page.locator('.ics-side button', { hasText: 'Duplicate' }).click(); await wait(200);
    await page.locator('.ics-side button', { hasText: /^Delete$/ }).click(); await wait(300);
    const f5 = await ev(() => { const a = document.activeElement; return { art: a && a.classList.contains('ics-art'), what: a ? a.tagName + ' ' + (a.getAttribute('aria-label') || a.textContent || '').slice(0, 40) : '' }; });
    ok('Delete (the button) removes the selection and gives the keyboard to the drawing area, not a far button', f5.art, f5);
    // Join, then Unjoin (its button goes away): the Delete key removes the two parts (it was typed into the Line width field, where the focus landed)
    await artIntoView(); await tool('ellipse'); await drag([-30, -15], [5, 15]); await tool('ellipse'); await drag([-5, -15], [30, 15]); await tool('select');
    await page.locator('svg.ics-art').focus(); await page.keyboard.press('Control+a'); await wait(150);
    await page.locator('.ics-side button', { hasText: /^Join$/ }).click(); await wait(200);
    await page.locator('.ics-side button', { hasText: 'Unjoin' }).click(); await wait(200);
    const f6 = await ev(() => { const a = document.activeElement; return a ? a.tagName + ' ' + (a.getAttribute('aria-label') || a.textContent || '').slice(0, 40) : ''; });
    await page.keyboard.press('Control+a'); await page.keyboard.press('Delete'); await wait(300);
    const n6 = await ev(() => document.querySelectorAll('.ics-art [data-id]').length);
    ok('after Unjoin (its button is gone) Ctrl+A and Delete remove every part: the keys reach the drawing, not the Line width field', n6 === 0 && /drawing area/.test(f6), { focus: f6, parts: n6 });

    // 5. the open draft moved to the trash on All my icons: back on the drawing, the top bar does not say "Draft kept" of the new blank draft
    await page.fill('.ics-save input[aria-label="Name"]', 'made-up use doomed'); await wait(900);
    await page.click('[data-act="all-icons"]'); await wait(800);
    await page.locator('.hmc[data-wall-id]', { hasText: 'made-up use doomed' }).locator('[data-wall-more]').click(); await wait(250);
    await page.locator('#ctxMenu button', { hasText: 'Move to trash' }).click(); await wait(300);
    await page.locator('#modal button:has-text("Move to trash")').click(); await wait(900);
    await page.click('[data-wall-back="iconstudio"]'); await wait(700);
    const t5 = await top();
    ok('the open draft moved to the trash on All my icons: the drawing shows a new untitled draft that is not called kept, and says where the old one went', t5.name === 'Untitled draft' && !/kept ·/.test(t5.status) && /trash/.test(t5.msg), t5);

    // 6. an icon removed from My icons (the Add panel's Remove) while its draft is open: no "Save over the icon I saved", and a save is called a save
    await page.click('.ics-start [role=tab]:has-text("My icons")').catch(() => {}); await wait(200);
    if (!(await page.locator('.ics-mi').count())) { await page.click('.ics-top button[aria-controls="ics-start"]'); await wait(200); await page.click('.ics-start [role=tab]:has-text("My icons")'); await wait(200); }
    await page.locator('.ics-mi', { hasText: 'made-up use box' }).locator('button', { hasText: 'Open in studio' }).click(); await wait(900);
    const b6a = await saveBtns();
    const k = await ev(() => Object.keys(SiliCoDrawTabs.editor.icons.USER).find(x => SiliCoDrawTabs.editor.icons.USER[x].n === 'made-up use box'));
    await ev(() => SiliCoDrawTabs.editor.env.homeShow(false)); await wait(300);
    await ev(key => removeUserIcon(key), k); await wait(400);   // eslint-disable-line no-undef
    await ev(() => SiliCoDrawTabs.open('iconstudio')); await page.waitForSelector('svg.ics-art'); await wait(700);
    const b6 = await saveBtns(), sum6 = await ev(() => document.querySelector('.ics-sum').textContent), t6 = await top();
    ok('an icon removed from My icons while its draft is open: the save card offers Save to My icons (not Save over), says the icon is no longer there, Place is off, the steps go back from 5', b6a.some(b => /Save over/.test(b)) && !b6.some(b => /Save over/.test(b)) && b6.includes('Save to My icons') && b6.includes('Place it in the open figure (off)') && /no longer in My icons/.test(sum6) && !/^5 /.test(t6.step), { before: b6a, after: b6, sum6, step: t6.step });
    { const over = page.locator('.ics-save button', { hasText: 'Save over' }); await (await over.count() ? over : page.locator('.ics-save button.primary')).first().click(); await wait(900); }   // (before the round: Save over, the button a person would take)
    const said6 = await ev(() => (document.querySelector('.ics-save .ics-said') || {}).textContent || '');
    ok('… and saving it again says "Saved", not "Saved over", and it is in My icons again', /^Saved “/.test(said6) && await ev(() => Object.values(SiliCoDrawTabs.editor.icons.USER).some(u => u.n === 'made-up use box')), said6);

    // 7. two windows change one draft at once: the conflict message names All my icons… (it named "Drafts", a list removed on 2026-12-05), and the
    //    save card's Name field shows the new name "… (this window)"
    await page.fill('.ics-save input[aria-label="Name"]', 'made-up use shared'); await wait(1000);
    const p2 = await ctx.newPage();
    await p2.goto(page.url(), { waitUntil: 'load' }); await p2.waitForFunction(() => window.SiliCoDrawTabs && window.fig); await p2.waitForTimeout(800);
    if (!(await p2.evaluate(() => !!document.querySelector('svg.ics-art')))) { await p2.evaluate(() => SiliCoDrawTabs.open('iconstudio')); await p2.waitForSelector('svg.ics-art'); }
    await p2.waitForTimeout(700);
    await artIntoView(); await artIntoView(p2);
    await tool('ellipse'); await drag([-45, 30], [-35, 40]);
    await tool('ellipse', p2); await drag([30, -45], [40, -35], p2);
    await wait(2500);
    const w = [await top(), await top(p2)].find(t => /this window/.test(t.name)) || null;
    const pg = w && (await top(p2)).name === w.name ? p2 : page;
    const nf = await pg.evaluate(() => document.querySelector('.ics-save input[aria-label="Name"]').value);
    ok('two windows, one draft, both changed: nothing lost, the message names All my icons… (not "Drafts"), and the Name field shows "… (this window)"', !!w && /All my icons/.test(w.msg) && !/Drafts/.test(w.msg) && nf === w.name, { w, nf });
    await p2.close();

    // (round fumisc, digest question 12) 8. once saved, "Save over" is the blue (primary) button; Enter in the Name field saves: as a new icon the
    //    first time, then over the icon saved (a quick click on the blue button made a second icon; Enter did nothing)
    const mineN = nm => ev(n => Object.values(SiliCoDrawTabs.editor.icons.USER).filter(u => u.n === n).length, nm);
    const said = () => ev(() => (document.querySelector('.ics-save .ics-said') || {}).textContent || '');
    await page.click('.ics-top button:has-text("New blank")'); await wait(300);
    await artIntoView(); await tool('rect'); await drag([-30, -30], [20, 20]); await wait(300);
    const nameF = page.locator('.ics-save input[aria-label="Name"]'); await nameF.fill('made-up enter icon'); await nameF.press('Enter'); await wait(1000);
    const s8a = await said(), n8a = await mineN('made-up enter icon');
    const prim = await ev(() => [...document.querySelectorAll('.ics-save button.primary')].map(b => b.textContent)), plain = await saveBtns();
    ok('Enter in the Name field of a new drawing saves it to My icons; then the blue button is "Save over the icon I saved" and "Save as a new icon" is the plain one',
      n8a === 1 && /^Saved “/.test(s8a) && prim.length === 1 && prim[0] === 'Save over the icon I saved' && plain.includes('Save as a new icon'), { said: s8a, n: n8a, primary: prim, buttons: plain });
    await artIntoView(); await tool('ellipse'); await drag([-10, -10], [30, 30]); await wait(300);
    await nameF.focus(); await nameF.press('Enter'); await wait(1000);
    const s8b = await said(), n8b = await mineN('made-up enter icon');
    ok('… and after a change, Enter in the Name field saves over that icon (no second icon of that name in My icons)', n8b === 1 && /^Saved over/.test(s8b), { said: s8b, n: n8b });
    await page.locator('.ics-save button.primary').click(); await wait(1000);
    ok('… and a click on the blue button saves over it too', (await mineN('made-up enter icon')) === 1 && /^Saved over/.test(await said()), await said());

    // (round fumisc, digest question 60) 9. "Remove picture" (the picture to trace) is one undo step: Ctrl+Z brings it back, Ctrl+Y takes it away
    //    again; the undo of a drawing step never takes the picture with it
    await page.click('.ics-top button:has-text("New blank")'); await wait(300);
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
    if (!(await page.locator('.ics-start [role=tab]').count())) { await page.click('.ics-top button[aria-controls="ics-start"]'); await wait(250); }
    await page.click('.ics-start [role=tab]:has-text("A picture to trace")'); await wait(250);
    await page.locator('.ics-start input[type=file]').first().setInputFiles({ name: 'made-up-trace.png', mimeType: 'image/png', buffer: PNG }); await wait(900);
    const pic = () => ev(() => ({ img: document.querySelectorAll('svg.ics-art image').length, btn: [...document.querySelectorAll('.ics-board button')].some(b => b.textContent === 'Remove picture') }));
    const p9a = await pic();
    await page.locator('.ics-board button', { hasText: 'Remove picture' }).click(); await wait(300);
    const p9b = await pic(), m9 = (await top()).msg;
    await page.locator('svg.ics-art').focus(); await page.keyboard.press('Control+z'); await wait(300);
    const p9c = await pic();
    await page.keyboard.press('Control+y'); await wait(300);
    const p9d = await pic();
    await page.keyboard.press('Control+z'); await wait(300);
    await artIntoView(); await tool('rect'); await drag([-20, -20], [10, 10]); await wait(200);
    await page.locator('svg.ics-art').focus(); await page.keyboard.press('Control+z'); await wait(300);
    const p9e = await pic();
    ok('Remove picture: Ctrl+Z brings the picture to trace back, Ctrl+Y removes it again, and the message says so; undoing a later drawing step keeps the picture',
      p9a.img === 1 && p9a.btn && p9b.img === 0 && !p9b.btn && /Ctrl\+Z brings it back/.test(m9) && p9c.img === 1 && p9c.btn && p9d.img === 0 && p9e.img === 1, { before: p9a, removed: p9b, msg: m9, undo: p9c, redo: p9d, afterDrawUndo: p9e });
    await shot('use-end');
  } catch (e) { R.push({ name: 'the driver ran to its end', pass: false, got: String(e && e.stack || e).slice(0, 600) }); }
  return { pass: R.every(x => x.pass), passed: R.filter(x => x.pass).length, of: R.length, failed: R.filter(x => !x.pass).map(x => x.name), steps: R };
};
