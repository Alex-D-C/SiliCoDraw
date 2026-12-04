// The References tab's usability check (usability round 2026-11-27): one step per fix, each written to fail without it, through clicks and
// keys at 1366x768, as a first-time user would. Made-up references only; nothing leaves the machine (no look-up is pressed).
//   W=1366 H=768 node shot.js references tests/tabs/refs/check-ux.js   (fresh: rm -rf references/data)
// Returns {pass, passed, of, steps}.
module.exports = async (page, ctx, tools) => {
  const steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got }); return !!pass; };
  const wait = ms => page.waitForTimeout(ms), ev = (f, a) => page.evaluate(f, a);
  const row = () => page.locator('.rl-row', { hasText: 'made-up paper about worms' }).first();
  try {
    await page.waitForSelector('.rl-bar button');
    ok('the intro names no internal file path', !/assets\//.test(await page.locator('.rl-intro').innerText()), await page.locator('.rl-intro').innerText());
    await page.locator('.rl-bar button', { hasText: 'Add references' }).click(); await wait(200);
    await page.fill('.rl-paste', 'Quillfeather A, Brandt M. A made-up paper about worms. Fictional Journal of Tests. 2020;1:1-2.');
    await page.locator('.rl-pv button', { hasText: 'Read them' }).click(); await wait(400);
    await page.locator('.rl-pv button', { hasText: 'Add to my library' }).click(); await wait(800);
    if (!(await row().locator('.rl-acts').count())) await row().click();
    await wait(300);

    // 1. Edit reference: Save is in view at 1366x768 without scrolling the dialog
    await row().locator('.rl-acts button', { hasText: 'Edit…' }).click(); await page.waitForSelector('#rfOk'); await wait(300);
    const pos = await ev(() => { const b = document.querySelector('#rfOk').getBoundingClientRect(), m = document.querySelector('#modal .box').getBoundingClientRect(); return { okBottom: Math.round(b.bottom), boxBottom: Math.round(m.bottom), vh: innerHeight }; });
    ok('Edit reference: Save is inside the dialog’s visible part (no scrolling)', pos.okBottom <= pos.boxBottom && pos.okBottom <= pos.vh, pos);
    await page.fill('#rfYear', '2021'); await page.click('#rfOk'); await wait(500);
    ok('…and Save works from there (the entry shows 2021)', /2021/.test(await row().innerText()), (await row().innerText()).slice(0, 80));

    // 2. Cite in the open figure: the citation is placed already, and the toast says where, with Show it, fully on screen
    await ev(() => fig.add('box', { x: 0, y: fig.get().h - 120, w: 700, h: 120 }));   // something already sits at the bottom left
    await wait(200);
    await row().locator('.rl-acts button[data-fk="cite"]').click(); await wait(700);
    const t = await page.locator('#toast').innerText(), tb = await ev(() => { const r = document.querySelector('#toast').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), innerWidth]; });
    ok('the toast says the citation was placed and where (not “Back to the figure to place it”), with Show it', /^Placed a citation of 1 reference in “zz-references”, at the /.test(t) && !/Back to the figure/.test(t) && !/\.json/.test(t) && /Show it/.test(t), t);
    ok('the toast is fully on screen', tb[0] >= 0 && tb[1] <= tb[2], tb);
    const L = await ev(() => fig.list().map(o => ({ id: o.id, type: o.type, b: o.bbox })));
    const cite = L.find(o => o.type === 'text'), rect = L.find(o => o.type === 'box');
    const over = cite && rect && cite.b[0] < rect.b[0] + rect.b[2] && cite.b[0] + cite.b[2] > rect.b[0] && cite.b[1] < rect.b[1] + rect.b[3] && cite.b[1] + cite.b[3] > rect.b[1];
    ok('a citation does not land on top of what is already at the bottom left', cite && rect && !over, L);
    await page.locator('#toast button', { hasText: 'Show it' }).click(); await wait(500);
    const sh = await ev(() => ({ home: fig.home(), sel: fig.selected() }));
    ok('Show it closes Home and selects the citation', sh.home === false && sh.sel.length === 1 && sh.sel[0] === cite.id, sh);
    await ev(() => fig.home(true)); await wait(500);

    // 3. the entry shows no internal id
    await ev(() => SiliCoDrawTabs.editor.env.homeGo('tab-references')); await wait(800);
    if (!(await row().locator('.rl-acts').count())) await row().click();
    await wait(300);
    const txt = await row().innerText();
    ok('an entry shows no internal id (“id XAzHnA3x”)', !/· id [A-Za-z0-9]{8}/.test(txt), txt.slice(-120));
    // 4. (usability check 2, finding 7, 2026-11-28) the banner says what is true now: named versions exist and stand still (it said "cannot be marked yet")
    const ban = await page.locator('.sdt[data-tab="references"] .sdt-exp').innerText();
    ok('the banner says a named version stands still, not that a frozen figure “cannot be marked yet”', !/cannot be marked yet/.test(ban) && /named version/i.test(ban) && /stands still/.test(ban), ban.slice(0, 400));
  } catch (e) { steps.push({ name: 'the check ran to its end', pass: false, got: String(e && e.stack || e).slice(0, 600) }); }
  const passed = steps.filter(s => s.pass).length;
  return { pass: passed === steps.length, passed, of: steps.length, steps };
};
