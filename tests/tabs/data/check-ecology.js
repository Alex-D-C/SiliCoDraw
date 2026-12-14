// The Data workspace on community tables (round ecology, 2026-12-09): three layouts, ordination, rarefaction, species accumulation, beta diversity and
// PERMANOVA. A step file for the checks' Playwright runner (shot.js), at the tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh
// browser. The tables are made up: ref-ecology.json holds them (written into data/ here) and what NumPy, SciPy and exact rationals give on them
// (make-ref-ecology.py). Real clicks where a person would click.
// What each step proves:
// - species counted at sites (species as columns): read as a community table, the stacked shares first, no test on the counts; Species per site gains
//   rarefaction (every site cut to the smallest site's individuals; Hurlbert's E and Heck's SE = exact rationals) and the exact species accumulation
//   (mean and exact SD over all sets of sites = the formula in exact rationals); a Between sites panel: PCoA of Bray–Curtis first (axes' percents = eigh; the negative
//   eigenvalues said), PCA of the Hellinger-transformed counts on request (= NumPy SVD), the mean Bray–Curtis within and between habitats (= pdist);
//   PERMANOVA only on a click (pseudo-F, R² and the 999-permutation p from the fixed seed = the same seeded shuffles in Python), logged once
// - the plots go into the figure as the editor's own kinds (scatter, line, scatter with error bars), their tables the numbers above; point labels
// - a site excluded by hand is left out of all of it (and logged as usual)
// - the same counts with the species as rows, and as a long table (site, habitat, species, count; one cell written as two rows): the same reading
//   and the same numbers (no Likert, no questions, a bar per site); without a group column, no PERMANOVA
// - presence / absence: the species found, no rarefaction (said why), accumulation and PCoA (Bray–Curtis = Sørensen) = the reference, PERMANOVA by zone
// - species counted over years, and species traits in whole numbers, are not community tables
// - Replay of the logs: the PERMANOVA comes out the same; the data files never change
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-ecology.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel, abs) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(abs || 1e-12, rel * Math.abs(b)));
  const f4 = v => { v = +v; return !isFinite(v) ? '' : Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(3) : String(+v.toPrecision(4)); };   // (the page's number format, dpNum)
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { abund: 'made-up-beetles.csv', trans: 'made-up-beetles-by-species.csv', long: 'made-up-beetles-long.csv', pa: 'made-up-plants.csv', years: 'made-up-years.csv', traits: 'made-up-traits.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  const fileBytes = {}; for (const k of Object.keys(SETS)) fileBytes[k] = fs.readFileSync(path.join(DATA, 'data', SETS[k]), 'utf8');
  page.setDefaultTimeout(10000);
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(600); };
  const txt = async s => (await q(s).first().textContent().catch(() => '')) || '';
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), O = X.testOffer(st, C), P = X.plotSuggest(st, C);
    return { st: { shape: st.shape || '', group: st.group, value: st.value }, offer: { main: O.main, kind: O.kind, missing: O.missing || '' }, plots: P.best.map(b => b.k), reading: X.readingText(st, C), cm: X.communityOf(T),
      pans: [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-pan]')].map(p => p.getAttribute('data-pan')) }; });
  const eco = (ex) => ev(ex => { const X = window.__sdtWorkspace, T = X.W().set.T, cm = X.communityOf(T), R = X.ecoRun(T, cm, ex ? new Set(ex) : null);
    return { sites: R.sites, species: R.M.species, D: X.diversityOf(T, cm, ex ? new Set(ex) : null), pcoa: R.pcoa, pca: R.pca, acc: R.acc, rare: R.rare && { nmin: R.rare.nmin, minSite: R.rare.minSite, rows: R.rare.rows, curves: R.rare.curves }, beta: R.beta, left: R.left, empty: R.empty }; }, ex || null);
  const props = kind => ev(k => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st); return X.plotProps(st, C, k); }, kind);
  const tsv = t => { const L = String(t || '').trim().split('\n').map(l => l.split('\t')); return { h: L[0], r: L.slice(1) }; };
  const logs = kind => ev(k => window.__sdtWorkspace.A().log.filter(e => e.kind === k).length, kind);
  const placedN = () => ev(() => (window.__sdtWorkspace.A().placed || []).length);
  const placedObj = i => ev(i => { const A = window.__sdtWorkspace.A(), p = A.placed[i]; return p ? fig.get().objects.find(x => x.id === p.element) || null : null; }, i);
  const put = async kind => { const n0 = await placedN(); await q('button[data-do="plot-' + kind + '"]').click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 8000 }).catch(() => {}); await settle(400); return n0; };
  const pctOf = s => { const m = /\(([\d.]+)%\)$/.exec(String(s || '')); return m ? +m[1] : NaN; };
  // the same numbers as the reference (sites in the reference's order; the species of a long table in their own order)
  const sameEco = (E, G, A, spOrder) => {
    const bad = [];
    E.div.forEach((w, i) => { const d = G.D[i] || {}; if (d.site !== w.site || d.S !== w.S || d.N !== w.N || (w.H !== null && !near(d.H, w.H, 1e-12)) || (w.Si !== null && !near(d.Si, w.Si, 1e-12)) || (w.J !== null && !near(d.J, w.J, 1e-12))) bad.push(['div', w.site]); });
    if (G.sites.join() !== A.sites.join()) bad.push(['sites', G.sites]);
    A.pcoa.eig.forEach((v, i) => { if (!near(G.pcoa.eig[i], v, 1e-9, 1e-14)) bad.push(['pcoa eig', i]); }); A.pcoa.scores.forEach((r, i) => [0, 1].forEach(c => { if (!near(G.pcoa.scores[i][c], r[c], 1e-8, 1e-10)) bad.push(['pcoa score', i, c]); }));
    A.hel.eig.forEach((v, i) => { if (!near(G.pca.eig[i], v, 1e-9)) bad.push(['pca eig', i]); }); A.hel.scores.forEach((r, i) => [0, 1].forEach(c => { if (!near(G.pca.scores[i][c], r[c], 1e-8, 1e-10)) bad.push(['pca score', i, c]); }));
    if (spOrder) A.hel.loadings.forEach((r, j) => { const k = G.species.indexOf(spOrder[j]); if (!near(G.pca.loadings[k][0], r[0], 1e-8, 1e-10)) bad.push(['pca loading', spOrder[j]]); });
    A.acc.mean.forEach((v, i) => { if (!near(G.acc.mean[i], v, 1e-10) || !near(G.acc.sd[i], A.acc.sd[i], 1e-8, 1e-10)) bad.push(['acc', i]); });
    if (A.rare) { if (!G.rare || G.rare.nmin !== A.rare.nmin) bad.push(['rare nmin']); else A.rare.sites.forEach((w, i) => { const c = G.rare.curves[i]; if (c.map(p => p[0]).join() !== w.n.join() || c.some((p, k) => !near(p[1], w.E[k], 1e-10, 1e-12)) || !near(G.rare.rows[i].at.E, w.atMin.E, 1e-10) || !near(G.rare.rows[i].at.se, w.atMin.se, 1e-7, 1e-9)) bad.push(['rare', w.site]); }); }
    return bad;
  };
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.ecoRun === 'function', null, { timeout: 15000 });
    const A = R.abund;

    // ---------- species as columns ----------
    await open(SETS.abund);
    { const I = await info();
      ok('species counted at sites: a community table (12 sites × 10 species), habitat groups them; the stacked shares first; no test on the counts; Species per site and Between sites shown',
        I.cm && I.cm.form === 'wide' && /^A community table: 12 sites \(site\) × 10 species/.test(I.reading) && I.st.group === 'habitat' && I.plots[0] === 'stack' && I.offer.kind === 'community' && !I.offer.main.length && /Between sites shows how they differ/.test(I.offer.missing) && I.pans.includes('community') && I.pans.includes('ecology') && !I.pans.includes('guide'), I); }
    { const G = await eco(), bad = sameEco(A, G, A);
      ok('…every number = the reference: diversity, PCoA of Bray–Curtis, PCA of Hellinger, accumulation (mean and SD), rarefaction curves and the rarefied richness', !bad.length, bad.slice(0, 8)); }
    { const t = await txt('[data-eco="rare-read"]'), rows = await q('[data-eco="rare-table"] tbody tr').evaluateAll(T => T.map(r => [...r.children].map(c => c.textContent)));
      ok('…rarefaction said in words (rarefied to n = ' + A.rare.nmin + ', the smallest site), its table one row per site: individuals, species found, expected species and SE to 2 decimals',
        t.includes('Rarefied to n = ' + A.rare.nmin + ' (the smallest site, ' + A.rare.sites[A.rare.sites.findIndex(s => s.N === A.rare.nmin)].site + ')') && rows.length === 12 && rows.every((r, i) => { const w = A.rare.sites[i]; return r[0] === w.site && r[1] === A.groups[i] && r[2] === String(w.N) && r[3] === String(A.div[i].S) && r[4] === w.atMin.E.toFixed(2) && r[5] === w.atMin.se.toFixed(2); }), { t, rows: rows.slice(0, 3) }); }
    { const t = await txt('[data-eco="acc-read"]'), rows = await q('[data-eco="acc-table"] tbody tr').count(), h90 = A.acc.mean.findIndex(m => m >= 0.9 * A.acc.species) + 1;
      ok('…species accumulation said in words (' + A.acc.species + ' species in 12 sites, ' + A.acc.mean[0].toFixed(1) + ' in one, ' + h90 + ' sites hold 90%), a row per number of sites', t.startsWith('Species accumulation: ' + A.acc.species + ' species in all 12 sites; one site holds ' + A.acc.mean[0].toFixed(1) + ' on average, and ' + h90 + ' sites hold 90% of them') && rows === 12, t); }
    { const t = await txt('[data-eco="ord-read"]'), ng = await txt('[data-eco="neg"]');
      ok('…Between sites: PCoA of Bray–Curtis first, axis 1 and 2 percents = eigh (' + f4(100 * A.pcoa.share[0]) + '%, ' + f4(100 * A.pcoa.share[1]) + '%); ' + A.pcoa.neg.n + ' negative eigenvalues said, not corrected',
        t.startsWith('Principal coordinates (PCoA) of the Bray–Curtis dissimilarities') && t.includes('axis 1 explains ' + f4(100 * A.pcoa.share[0]) + '% and axis 2 ' + f4(100 * A.pcoa.share[1]) + '%') && ng.startsWith(A.pcoa.neg.n + ' negative eigenvalues') && /not corrected/.test(ng), { t, ng }); }
    { const rows = await q('[data-eco="beta"] tbody tr').evaluateAll(T => T.map(r => [r.dataset.beta, ...[...r.children].map(c => c.textContent)])), B = A.beta;
      const want = B.within.map(w => ['within', 'within ' + w.g, String(w.pairs), w.mean.toFixed(3)]).concat(B.between.map(w => ['between', w.a + ' and ' + w.b, String(w.pairs), w.mean.toFixed(3)]), [['all', 'all sites', String(B.pairs), B.all.toFixed(3)]]);
      ok('…the mean Bray–Curtis within each habitat, between each pair and over all 66 pairs = pdist', JSON.stringify(rows) === JSON.stringify(want), { rows, want }); }
    await q('[data-pan="community"]').scrollIntoViewIfNeeded(); await q('[data-eco="rare-read"]').scrollIntoViewIfNeeded(); await shot('ecology-species');
    await q('[data-relplot="accum"]').scrollIntoViewIfNeeded(); await shot('ecology-accumulation');
    ok('…PERMANOVA waits for a click: nothing logged, no result', (await logs('permanova')) === 0 && (await q('[data-eco="perm"]').count()) === 0 && (await q('[data-do="permanova-show"]').count()) === 1, null);
    await q('[data-do="permanova-show"]').click(); await settle(1500);
    { const t = await txt('[data-eco="perm"]'), P = A.perm, m = await txt('[data-methods="permanova"]');
      ok('…clicked: pseudo-F(' + P.df.join(', ') + ') = ' + f4(P.F) + ', R² = ' + f4(P.R2) + ', p = ' + P.p + ' (' + P.ge + ' of 999 permutations) = the same seeded shuffles in Python; the dispersion caveat; the method names the seed',
        t === 'PERMANOVA of the Bray–Curtis dissimilarities by habitat: pseudo-F(' + P.df.join(', ') + ') = ' + f4(P.F) + ', R² = ' + f4(P.R2) + ', p = ' + P.p.toPrecision(2) + ' (' + P.ge + ' of 999 permutations at least as large; p = (1 + that) / (1 + 999)' + (P.ge ? '' : ', the smallest p 999 permutations can give') + ').' && /sensitive to a difference in spread/.test(await txt('[data-eco="perm-note"]')) && m.includes('seed “SiliCoDraw PERMANOVA”') && m.includes('meadow 4, forest 4, edge 4'), { t, m }); }
    { const e = (await ev(() => window.__sdtWorkspace.A().log)).filter(x => x.kind === 'permanova');
      ok('…written into the log once, with the result with and without exclusions; the button is then done', e.length === 1 && near(e[0].result.kept.F, A.perm.F, 1e-10) && e[0].result.kept.p === A.perm.p && e[0].result.all.p === A.perm.p && (await q('[data-do="permanova-show"]').isDisabled()), e); }
    await q('[data-eco="perm"]').scrollIntoViewIfNeeded(); await shot('ecology-between');
    // the plots, placed
    { const n0 = await put('ordin'), o = await placedObj(n0), T = o && tsv(o.table);
      ok('the ordination into the figure: the editor’s scatter, PCoA 1 against PCoA 2 colored by habitat, axis titles with the percents, every site at its coordinates, no fitted line',
        !!o && o.kind === 'scatter' && o.colX === 'PCoA 1' && o.colY === 'PCoA 2' && o.colGroup === 'habitat' && o.fit === false && near(pctOf(o.xlabel), 100 * A.pcoa.share[0], 0, 0.006) && near(pctOf(o.ylabel), 100 * A.pcoa.share[1], 0, 0.006) && T.r.length === 12 && T.r.every((r, i) => near(+r[0], A.pcoa.scores[i][0], 1e-9, 1e-12) && near(+r[1], A.pcoa.scores[i][1], 1e-9, 1e-12) && r[2] === A.groups[i]), o && { kind: o.kind, colX: o.colX, xlabel: o.xlabel, ylabel: o.ylabel, h: T && T.h }); }
    { const n0 = await put('rarefy'), o = await placedObj(n0), T = o && tsv(o.table), W = A.rare.sites.reduce((s, x) => s + x.n.length, 0);
      ok('the rarefaction curves into the figure: the editor’s line kind, a line per site named at its end, no band; ' + W + ' points = Hurlbert’s E at each sample size',
        !!o && o.kind === 'line' && o.colX === 'individuals' && o.colY === 'expected species' && o.colGroup === 'site' && o.err === 'none' && o.endLabels === 'end' && T.r.length === W && A.rare.sites.every(w => w.n.every((m, k) => T.r.some(r => r[2] === w.site && +r[0] === m && near(+r[1], w.E[k], 1e-9, 1e-12)))), o && { kind: o.kind, err: o.err, n: T && T.r.length }); }
    { const n0 = await put('accum'), o = await placedObj(n0), T = o && tsv(o.table);
      ok('the accumulation curve into the figure: the editor’s scatter with error bars of ± 1.96 SD, no fitted line; 12 points = the exact mean',
        !!o && o.kind === 'scatter' && o.colYErr === '1.96 SD' && o.fit === false && T.r.length === 12 && T.r.every((r, i) => +r[0] === i + 1 && near(+r[1], A.acc.mean[i], 1e-9, 1e-12) && near(+r[2], 1.96 * A.acc.sd[i], 1e-9, 1e-12)), o && { kind: o.kind, colYErr: o.colYErr }); }
    { const svg = await ev(() => document.querySelector('#stage') ? document.querySelector('#stage').innerHTML : ''), u = await logs('used');
      ok('…the three are drawn on the page (error bars on the accumulation) and each placement is logged', /data-errbars="12"/.test(svg) && u >= 3, { u }); }
    // PCA of Hellinger on request; labels; the placed ordination follows
    await q('[data-pan="ecology"] select').first().selectOption('pca'); await settle(900);
    { const t = await txt('[data-eco="ord-read"]'), p = await props('ordin'), c = await txt('[data-caption="ordin"]');
      ok('…PCA of the Hellinger-transformed counts on request: said as such, axis 1 and 2 percents = NumPy SVD (' + f4(100 * A.hel.share[0]) + '%, ' + f4(100 * A.hel.share[1]) + '%); the legend text names the transformation',
        t.startsWith('PCA of the Hellinger-transformed counts') && t.includes('axis 1 explains ' + f4(100 * A.hel.share[0]) + '% and axis 2 ' + f4(100 * A.hel.share[1]) + '%') && p.colX === 'PC1' && near(pctOf(p.xlabel), 100 * A.hel.share[0], 0, 0.006) && /Hellinger/.test(c) && /Legendre & Gallagher 2001/.test(c), { t, x: p.xlabel, c }); }
    await page.waitForFunction(() => { const A = window.__sdtWorkspace.A(), p = (A.placed || []).find(x => x.kind === 'ordin'), o = p && fig.get().objects.find(x => x.id === p.element); return !!o && o.colX === 'PC1'; }, null, { timeout: 8000 }).catch(() => {});
    { const o = await ev(() => { const A = window.__sdtWorkspace.A(), p = (A.placed || []).find(x => x.kind === 'ordin'); return p ? fig.get().objects.find(x => x.id === p.element) : null; });
      ok('…the ordination already in the figure follows: PC1 against PC2 now', !!o && o.colX === 'PC1' && o.colY === 'PC2' && near(pctOf(o.xlabel), 100 * A.hel.share[0], 0, 0.006), o && { colX: o.colX, xlabel: o.xlabel }); }
    await q('input[data-eco="labels"]').check(); await settle(800);
    { const p = await props('ordin'), T = tsv(p.table); ok('…label the points: each point named with its site', p.colLabel === 'site' && T.r.every((r, i) => r[3] === A.sites[i]), { colLabel: p.colLabel, h: T.h }); }

    // ---------- a site excluded by hand ----------
    await view('all'); await open(SETS.abund);
    await q('tr[data-row="4"] button[data-do="exclude"]').click(); await q('.dw-form input').fill('made-up: the trap was flooded'); await q('button[data-do="exclude-ok"]').click(); await settle(1200);
    { const G = await eco([4]), rows = await q('[data-community="table"] tbody tr').count(), t = await txt('[data-eco="ord-read"]');
      ok('a site excluded by hand (S04): left out of the diversity table, the rarefaction (its smallest site now ' + G.rare.nmin + '), the accumulation and the ordination (11 sites)', rows === 11 && G.sites.length === 11 && !G.sites.includes('S04') && G.acc.k.length === 11 && / 11 sites; axis 1/.test(t) && /Excluded rows are left out/.test(await txt('[data-community="how"]')), { rows, t }); }
    await q('[data-do="undo"]').click(); await settle(1000);
    ok('…undone: all 12 sites again', (await q('[data-community="table"] tbody tr').count()) === 12, null);
    await q('[data-do="replay"]').click(); await settle(2500);
    { const rows = await q('[data-replay] tbody tr').evaluateAll(t => t.map(r => [r.dataset.status, r.children[1].textContent]));
      ok('Replay of the log: the PERMANOVA comes out the same (same seed, same p)', rows.some(r => /PERMANOVA/.test(r[1])) && rows.every(r => r[0] === 'same'), rows); }
    await view(null);

    // ---------- species as rows ----------
    await open(SETS.trans);
    { const I = await info(), p = await props('stack'), T = tsv(p.table);
      ok('the same counts with the species as rows: read as a community table (12 site columns × 10 species named in species); stacked shares first with a bar per site; no Likert, no questions',
        I.cm && I.cm.form === 'trans' && /^A community table with the species as rows: 12 sites \(the columns S01, S02, S03, …\) × 10 species \(named in species\)/.test(I.reading) && I.plots[0] === 'stack' && !I.plots.includes('likert') && !I.pans.includes('guide') && I.offer.kind === 'community' && p.colX === 'site' && p.colGroup === 'species' && new Set(T.r.map(r => r[0])).size === 12, { I, colX: p.colX }); }
    { const G = await eco(), bad = sameEco(R.trans, G, R.trans);
      ok('…the same numbers as with the species as columns (diversity, PCoA, PCA, accumulation, rarefaction)', !bad.length && JSON.stringify(R.trans.pcoa.scores) === JSON.stringify(R.trans.pcoa.scores) && R.trans.pcoa.scores.every((r, i) => near(r[0], A.pcoa.scores[i][0], 1e-12, 1e-14)), bad.slice(0, 8)); }
    { const p = await props('ordin'); ok('…no group column: no PERMANOVA and no within / between table; the ordination is there, its points named (nothing to color by)', (await q('[data-do="permanova-show"]').count()) === 0 && (await q('[data-eco="beta"]').count()) === 0 && (await q('[data-relplot="ordin"]').count()) === 1 && p.colLabel === 'site' && p.colGroup === '', { colLabel: p.colLabel }); }
    await q('[data-pan="ecology"]').scrollIntoViewIfNeeded(); await shot('ecology-species-as-rows');

    // ---------- a long table ----------
    await open(SETS.long);
    { const I = await info();
      ok('the same counts as site, habitat, species, count (' + R.long.rows + ' rows): read as a community table in long form; absent species read as 0, the repeated cell said and added up; habitat groups the sites',
        I.cm && I.cm.form === 'long' && I.cm.count === 'count' && I.st.group === 'habitat' && I.st.value === 'count' && /^A community table in long form: 12 sites \(site\) × 10 species \(species\), the individuals counted in count; habitat groups the sites \(3 values\)\. A species not listed at a site is read as absent \(0\); 1 row repeats a site and species already listed and is added to it\.$/.test(I.reading) && I.plots[0] === 'stack' && I.offer.kind === 'community' && !I.offer.main.length, I); }
    { const G = await eco(), bad = sameEco(A, G, A, A.species);
      ok('…the same numbers as with the species as columns', !bad.length, bad.slice(0, 8)); }
    await q('[data-do="permanova-show"]').click(); await settle(1500);
    { const t = await txt('[data-eco="perm"]'); ok('…PERMANOVA by habitat: the same pseudo-F and p as the table with the species as columns', t.includes('pseudo-F(' + A.perm.df.join(', ') + ') = ' + f4(A.perm.F)) && t.includes('p = ' + A.perm.p.toPrecision(2)) && (await logs('permanova')) === 1, t); }

    // ---------- presence / absence ----------
    await open(SETS.pa);
    { const I = await info(), G = await eco(), P = R.pa, h = await txt('[data-community="table"] thead'), bad = sameEco(P, G, P);
      ok('presence / absence (10 plots × 12 plants, zone): the species found only, no rarefaction (said why); accumulation, PCoA (Bray–Curtis = Sørensen) and PCA = the reference',
        I.cm && I.cm.pa && !/Shannon/.test(h) && (await q('[data-eco="rare-none"]').count()) === 1 && (await q('[data-relplot="rarefy"]').count()) === 0 && (await q('[data-relplot="accum"]').count()) === 1 && !bad.length, { bad: bad.slice(0, 6), h }); }
    await q('[data-do="permanova-show"]').click(); await settle(1500);
    { const t = await txt('[data-eco="perm"]'), P = R.pa.perm; ok('…PERMANOVA by zone: pseudo-F = ' + f4(P.F) + ', p = ' + P.p + ' = the seeded shuffles in Python', t.includes('by zone: pseudo-F(' + P.df.join(', ') + ') = ' + f4(P.F) + ', R² = ' + f4(P.R2) + ', p = ' + P.p.toPrecision(2) + ' (' + P.ge + ' of 999'), t); }

    // ---------- not a community table ----------
    await open(SETS.years);
    { const I = await info(); ok('species counted over four years (years as columns): not read as a community table', !I.cm && I.offer.kind !== 'community' && !I.pans.includes('ecology'), I); }
    await open(SETS.traits);
    { const I = await info(); ok('species with body mass, clutch size and lifespan in whole numbers: traits, not a community table', !I.cm && I.offer.kind !== 'community' && !I.pans.includes('ecology'), I); }
    ok('the data files never change', Object.keys(SETS).every(k => fs.readFileSync(path.join(DATA, 'data', SETS[k]), 'utf8') === fileBytes[k]), null);
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 25, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
