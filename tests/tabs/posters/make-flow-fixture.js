// Makes flow-overlap-poster.json beside this file: a made-up A0 poster in smart layout with plots placed in its boxes, as the editor saved it before
// a box's own text and the things placed in it were laid out as one flow (item 71). Run it with the editor of that time (the fixture is what such a
// file looks like, generated, never written by hand), through the checks' runner:
//   rm -rf <scratch>/flowfix; NOTAB=1 W=1366 H=768 PORT=8944 node shot.js flowfix tests/tabs/posters/make-flow-fixture.js
// then copy <scratch>/flowfix/data/flow-made.json to flow-overlap-poster.json here. The result says what it made and whether a box's text was drawn
// over a thing placed in it ({overlap: [...]}): with the editor of that time it was, in the Take-home message box.
module.exports = async (page, ctx, t) => {
  const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
  const until = (fn, a, ms) => page.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
  const ready = f => page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f && SiliCoDrawTabs.log.some(x => x.what === 'figure-opened' && x.file === f), f, { timeout: 30000 });
  await page.goto(`http://localhost:${t.PORT}/?file=zz-flowfix.json&tabdev=1`, { waitUntil: 'load' }); await ready('zz-flowfix.json'); await wait(700);
  await ev(() => SiliCoDrawTabs.show('posters')); await until(() => SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === 'posters'), null, 20000); await wait(600);
  await page.click('.sdt[data-tab="posters"] [data-wall-empty] [data-wall-newb="0"]');
  await page.waitForSelector('[data-pw="size"]'); await page.fill('[data-pw="title"]', 'A made-up poster with plots in its boxes'); await page.fill('[data-pw="name"]', 'flow-made');
  await Promise.all([page.waitForURL(u => String(u).includes('file=flow-made.json'), { timeout: 30000 }), page.click('[data-pw="create"]')]);
  await ready('flow-made.json'); await wait(1500);
  // two plots in the Take-home message box, one in Introduction, one in Contact: each added inside its box (it joins that section)
  const add = (role, k, i) => ev(([role, k, i]) => { const x = posterOf(scene).sections.find(s => s.role === role), o = get(x.el), H = boxH(o), top = o.y - (+o.h || 0) / 2;
    return fig.add('plot', { x: o.x, y: top + H * (k === 2 ? .45 + .3 * i : .7), kind: i ? 'line' : 'bar', data: i ? 'Week 1: 2\nWeek 2: 3\nWeek 3: 5' : 'Control: 3.2\nTreated: 5.1', w: 300, h: 200, labelSize: 12, name: 'made-up plot ' + role + ' ' + (i + 1) }); }, [role, k, i]);
  await add('take-home', 2, 0); await wait(500); await add('take-home', 2, 1); await wait(500); await add('intro', 1, 0); await wait(500); await add('contact', 1, 0); await wait(1500);
  await ev(() => { fig.select([]); }); await wait(500);
  const out = await ev(() => { const p = posterOf(scene), M = svg.getScreenCTM().inverse(), R = el => { const r = el.getBoundingClientRect(), a = new DOMPoint(r.left, r.top).matrixTransform(M), b = new DOMPoint(r.right, r.bottom).matrixTransform(M); return { x: a.x, y: a.y, r: b.x, b: b.y }; };
    const overlap = []; for (const x of p.sections) { const g = document.querySelector(`#content > g[data-id="${x.el}"]`), tx = g && g.querySelector('text.boxtxt'); if (!tx) continue; const T = R(tx);
      for (const it of x.items || []) { const q = document.querySelector(`#content > g[data-id="${it.el}"]`); if (!q) continue; const B = R(q); if (B.x < T.r - 1 && B.r > T.x + 1 && B.y < T.b - 1 && B.b > T.y + 1) overlap.push(x.id + ':' + it.el); } }
    return { items: p.sections.map(x => [x.id, (x.items || []).length]), overlap }; });
  await wait(2500);   // (the save)
  return out;
};
