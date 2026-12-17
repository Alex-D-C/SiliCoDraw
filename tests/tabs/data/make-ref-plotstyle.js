// make-ref-plotstyle.js (round plotstyle, 2026-12-15): the reference drawing of a figure saved before that round, for check-plotstyle.js. Run it on the
// program of BEFORE the round (its tree with this file and fixture-plotstyle-old.json copied in), once with shot.js (Chromium) and once with shot-fx.js
// (Firefox), on a fresh figures folder:  NOTAB=1 W=1366 H=768 ... box.sh workspace node tools/shot.js workspace <this file>
// It opens the fixture and returns, per data plot, the length and a 32-bit hash of drawDplot's SVG ("script": {engine, svg}); merge both engines'
// results into ref-plotstyle-old.json as {chromium: {...}, firefox: {...}}. The numbers depend on this PC's fonts (DejaVu, box.sh without BOX_FONTS).
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, t) => {
  const DATA = process.env.DATA, OLD = 'ps-old.json';
  fs.copyFileSync(path.join(__dirname, 'fixture-plotstyle-old.json'), path.join(DATA, OLD));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`http://localhost:${t.PORT}/?file=${OLD}&tabdev=1`, { waitUntil: 'load' });
  await page.waitForFunction(f => window.fig && FILE === f, OLD, { timeout: 30000 }); await page.waitForTimeout(1200);
  return page.evaluate(() => { const out = {}; for (const o of fig.get().objects) if (o.type === 'dplot') { const s = drawDplot(JSON.parse(JSON.stringify(o))); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; out[o.id] = s.length + ':' + h; } return { engine: /Firefox\//.test(navigator.userAgent) ? 'firefox' : 'chromium', svg: out }; });
};
