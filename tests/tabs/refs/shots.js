// Screenshots of the References tab with the library the UI check left (run ui-check.js first):
//   [DARK=1] [PHONE=1] node shot.js references tests/tabs/refs/shots.js
module.exports = async (page, ctx, { PORT, shot }) => {
  await page.goto(`http://localhost:${PORT}/?file=zz-references.json&tabdev=1&tab=references`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.SiliCoDrawTabs && SiliCoDrawTabs.log.some(x => x.what === 'mounted' && x.key === 'references'), null, { timeout: 30000 });
  await page.waitForFunction(() => /“cited in” from/.test((document.querySelector('.rl-status') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
  if (process.env.DARK) await page.evaluate(() => fig.prefs({ theme: 'dark' }));
  await page.waitForTimeout(500);
  const tag = (process.env.PHONE ? 'phone' : 'desk') + (process.env.DARK ? '-dark' : '');
  await shot('refs-' + tag);
  await page.locator('.rl-row', { hasText: 'Made-up worms' }).locator('.rl-main').click(); await page.waitForTimeout(300);
  await page.locator('.rl-row', { hasText: 'Made-up worms' }).scrollIntoViewIfNeeded();
  await shot('refs-' + tag + '-open');
  // the day build's panels: Add references, possible duplicates (whatever the library holds)
  await page.locator('.rl-bar button', { hasText: 'Add references' }).click(); await page.waitForTimeout(200);
  await page.fill('.rl-paste', '10.5555/madeup.lookup1\n10.5555/madeup.lookup2'); await page.keyboard.press('Control+Enter'); await page.waitForTimeout(300);
  await page.evaluate(() => scrollTo(0, 0)); await shot('refs-' + tag + '-ids');
  await page.keyboard.press('Escape'); await page.selectOption('select[aria-label="Show"]', 'dups'); await page.waitForTimeout(300);
  await shot('refs-' + tag + '-dups');
  return { overflowX: await page.evaluate(() => document.scrollingElement.scrollWidth > innerWidth || [...document.querySelectorAll('.rl *')].some(n => n.getBoundingClientRect().right > innerWidth + 1)) };
};
