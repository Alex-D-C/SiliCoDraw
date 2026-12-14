// The Data workspace on survey and economics layouts (round datalab11, 2026-12-11; decision 16: OFFER, not takeover). A step file for the checks'
// Playwright runner (shot.js), at W=1366 H=768, on a fresh figures folder. The tables are made up: ref-fields5.json holds them (written into data/
// here) and what NumPy computes on them (make-ref-fields5.py). Each step opens the data set as a person would (the list's Open button) and reads
// the page's state. Every reading of this round is OFFERED in "What SiliCoDraw read" ([data-ask="dl"] [data-dl=kind], one button); the first
// reading is the one the program gave before; a press is a logged setup step (Undo, Redo, reopening keep it) and "Read it as before" takes it back.
// What each step proves:
// - a poll with an id column and a weight named Weight: offered; pressed, the answers counted by region, weighted shares = NumPy, the weighted n,
//   the rows and Kish's effective n said; Undo, Redo, reopening; Read it as before
// - answers on a scale with a weight named Gewicht: offered; pressed, the weighted mean of the scale per group and Kish's n = NumPy, no trace
// - a survey tool's cross-tab report (% signs, Base, Unweighted base, Net rows, a Total column): offered; pressed, the stacked bars hold the shares
//   as the file gives them, a bar per group (Total not one), Base and Net rows never an answer, no test; Undo back to the first reading
// - movers between regions ('-' diagonal, Total row and column): offered; pressed, a heat map of the places only, the largest flows = NumPy, no test
// - scale items with codes 98 and 99: offered; pressed, the items' means leave the codes out (= NumPy; before: the codes were in the means), said,
//   the Likert plot first; the log records the accepted reading with the first result; after Read it as before, replay gives that result again (with its own reading)
// - agree items with Don't know and Prefer not to say: offered; pressed, the Likert counts = NumPy, the answers off the scale counted and said
// - (round 11b) Not sure and No opinion beside a scale with its own midpoint: offered, counted and said; N/A answers counted in a note; a centered
//   scale (-3 to +3): no offer; a confusion matrix: only the neutral square table, its largest cells off the diagonal; relative abundance in %:
//   shares of a whole in neutral words, the parts as the file gives them
// - (round 11c) after the weight is pressed, the stacked bars (panel and placed) hold the weighted counts and are drawn as the weighted shares, no
//   test; Unweighted and Weighted switch both; after Read it as before the placed plot keeps what it showed, flagged; a report's shares with a
//   decimal go in as the file writes them
// - (round 11d) flows with totals rounded by themselves: the Total row and column set apart, the largest flows = NumPy; occupations under a column
//   named trade: no word of places or flows; Gewicht beside a respondent column offered at 85 rows; a lab's masses (250 rows) neither applied nor
//   offered; wt beside an id column offered, no longer applied by itself, and applied once pressed; codes 98/99 at 20% offered; survey_weight
//   applied without a press, the offer left saying it only counts the answers; whole-number weights: the placed mosaic unshaded and "weighted";
//   Unweighted clears the placed plot's word; an analysis made when wt was applied by itself (fixture-old-weight) reopens with the same weight,
//   saying once that an earlier version applied it and that Unweighted switches it off; (last edit B) a weight about 1 beside a yes/no column
//   named smoker offered and pressed (smoker counted), a mass there not offered
// - (round 11e) final weight without a survey's context offered in neutral words, beside a treatment or as a body weight not; a bare weight of
//   mean 1.4 without a respondent column nothing, of mean 1.6 beside one offered without "around 1"; poll-weight-23 and panelist/vote/weight offered;
//   flows with a place named World beside a real Total, and with Gesamt margins rounded to thousands: the margins set apart, the largest flows = NumPy
// - (round 11e) a figure with several plots placed when wt was applied by itself (fixture-old-weight2), reopened through open() and through show():
//   the old stacked bars brought up to date with the usual note, and they follow Unweighted and Undo
// - (round 11f) expansion weights named expansion_factor offered at any size and pressed (weighted shares and Kish's n = NumPy); a yes/no column
//   named respondent beside a final weight in kg: nothing; a Total row off by 45 beside a Total column that adds up: Total apart on both sides,
//   the size said; a count column n beside survey_weight: no weight, one plain line
// - look-alikes: a mass named Gewicht beside an id, a treatment and a response; a correlation matrix; a composition without signs: no offer
// - the offers at a phone's width (390 px) without a sideways scroll
// - (round datalab12) four expectations follow that round's offers: Gewicht and the N/A answers also offered as answers on a scale, poll23 also offered
//   as one answer's counts and shares, and its weight pressed gives the weighted shares of each answer (check-fields6.js checks their numbers)
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot, PORT }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-fields5.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const KEYS = ['poll', 'gewicht', 'report', 'flows', 'codes', 'words', 'lab_weight', 'corr', 'composition', 'notsure', 'na', 'centered', 'confusion', 'composition_pct', 'report_dec', 'flows_rounded', 'flows_world', 'flows_gesamt', 'poll_expansion', 'resp_flag', 'flows_typo', 'ncount', 'satisfied_poll'], SETS = {};
  for (const k of KEYS) { SETS[k] = 'made-up-' + k.replace(/_/g, '-') + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv); }
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), O = X.testOffer(st, C), P = X.plotSuggest(st, C);
    return { st: { shape: st.shape || '', group: st.group, value: st.value, subject: st.subject, mat: st.mat || null }, offer: { main: O.main, kind: O.kind || '' }, plots: P.best.map(b => b.k), wt: (X.weightOf(T) || {}).col || '',
      notes: X.fieldNotes(T, st).map(n => n.k + ': ' + n.text), reading: X.readingText(st, C) }; });
  const props = kind => ev(kind => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st); return Object.assign({}, DEF.dplot, X.plotProps(st, C, kind)); }, kind);
  const shown = () => ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ask="dl"] [data-dl]')].map(e => e.getAttribute('data-dl') + (e.getAttribute('data-dl-on') === '1' ? ':on' : '')));
  const press = async (k, on = true) => { await q('[data-do="' + (on ? 'dl-on-' : 'dl-off-') + k + '"]').first().click(); await settle(700); };
  const last = () => ev(() => { const W = window.__sdtWorkspace.W(); const u = W.undo[W.undo.length - 1]; return u ? u.label : ''; });
  const dlOf = () => ev(() => Object.keys(window.__sdtWorkspace.A().state.dl || {}).sort().join(','));
  const tsv = o => String(o.table || '').split('\n').map(l => l.split('\t'));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- a poll: an id column, an answer, a weight named Weight ----------
    const P = R.poll; let P0;
    await open(SETS.poll);
    { const I = await info(), S = await shown(); P0 = I.st;
      ok('a poll (ID, Response, Region, Weight): the first reading is the one before (Weight no survey weight); Weight offered as a survey weight, one button', !I.wt && S.join() === 'wt' && await q('[data-do="dl-on-wt"]').count() === 1 && /beside an id column/.test(await q('[data-dl="wt"]').first().textContent()), { I, S }); }
    await press('wt');
    { const I = await info(), L = await last(), S = await shown(), W = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, x = X.xtOf(T, st), K = X.xtStats(T, x, null), w = X.weightOf(T); return { R: K.X.R, K: K.X.K, M: X.xtWeighted(T, x, null, w.col, K.X), row: x.row, col: x.col, w }; }), say = (await q('[data-wt-say]').first().textContent().catch(() => '')) || '';
      ok('…pressed: a logged setup step; Weight is a survey weight (never the value), Response counted by Region; Read it as before is there', I.wt === 'Weight' && I.st.value === 'Response' && I.st.group === 'Region' && W.row === 'Region' && W.col === 'Response' && /^reading: Weight used as a survey weight/.test(L) && S.join() === 'wt:on' && await q('[data-do="dl-off-wt"]').count() === 1, { I, L, S, W: { row: W.row, col: W.col } });
      const shOk = W.R.every((r, i) => { const tot = W.M[i].reduce((a, b) => a + b, 0); return W.K.every((k, j) => near(W.M[i][j], P.weighted_count[r][k], 1e-9) && near(W.M[i][j] / tot, P.weighted_share[r][k], 1e-9)); });
      ok('…the weighted count and share of each answer in each region = NumPy (1e-9); the weighted n, the rows and Kish’s effective n = NumPy and said', shOk && near(W.w.sum, P.weighted_n, 1e-9) && near(W.w.kish, P.kish, 1e-9) && W.w.n === P.n && /weighted n [\d.,]+, Kish’s effective n [\d.,]+ of 160 rows/.test(say), { W, say, P: { n: P.weighted_n, kish: P.kish } }); }
    { await q('[data-do="undo"]').first().click(); await settle(700); const U = await info(), du = await dlOf();
      await q('[data-do="redo"]').first().click(); await settle(700); const D = await info(), dd = await dlOf();
      await open(SETS.flows); await open(SETS.poll); const O = await info(), dO = await dlOf();
      ok('…Undo takes it back (the first reading), Redo puts it again, and reopening the data set keeps it', !U.wt && same(U.st, P0) && du === '' && D.wt === 'Weight' && dd === 'wt' && O.wt === 'Weight' && O.st.value === 'Response' && dO === 'wt', { U: U.st, D: D.st, O: O.st, du, dd, dO }); }
    // (round 11c) the stacked bars: the weighted counts (= NumPy, 1e-9) in the panel's plot and in a placed plot, drawn as the weighted shares, "weighted"
    // beside n, no test (said); Unweighted and Weighted switch both; after Read it as before the first reading draws no stacked bars, and the placed
    // plot keeps what it showed, flagged as not fitting the reading now
    const po = id => ev(id => { const o = fig.get().objects.find(x => x.id === id); if (!o) return null; const D = dpData(o), svg = drawDplot(o), S = fig.stats(id);
      return { kind: o.kind, table: o.table, nLabel: o.nLabel, wt: !!D.wt, shares: D.groups.map(g => [g.name, Object.fromEntries(D.cats.map(k => [k, (g.cnt.get(k) || 0) / g.total]))]), weighted: />[^<]*\bweighted\b[^<]*</.test(svg), test: S.test, why: S.why || '',
        check: fig.check([id]).filter(r => /does not fit the reading/.test(r.msg)).length }; }, id);
    const pShares = Q => Q && Q.shares.length === 4 && Q.shares.every(([g, m]) => Object.keys(m).length === 3 && Object.entries(m).every(([k, v]) => near(v, P.weighted_share[g][k], 1e-9)));
    let pid = null;
    { const o = await props('stack'), rows = tsv(o).slice(1), wOk = rows.length === 12 && rows.every(([g, k, v]) => near(+v, P.weighted_count[g][k], 1e-9)), cap = (await q('[data-caption="stack"]').first().textContent().catch(() => '')) || '';
      const n0 = await ev(() => (window.__sdtWorkspace.A().placed || []).length);
      await q('[data-pan="plot"] button[data-do="plot"]').first().click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 10000 }).catch(() => {}); await settle(900);
      pid = await ev(() => ((window.__sdtWorkspace.A().placed || []).slice(-1)[0] || {}).element || null); const Q = await po(pid);
      ok('(11c) …the stacked bars hold the weighted counts (= NumPy, 1e-9), the caption says weighted; placed, the plot holds the same table, is drawn as the weighted shares (1e-9) with "weighted" beside n, and shows no test, saying why',
        wOk && o.nLabel === 'weighted' && /weighted by Weight/.test(cap) && Q && Q.kind === 'stack' && Q.table === o.table && Q.wt && Q.weighted && pShares(Q) && Q.test == null && /^no test: counts with decimals/.test(Q.why), { rows: rows.slice(0, 3), nl: o.nLabel, cap, Q: Q && { kind: Q.kind, same: Q.table === o.table, wt: Q.wt, w: Q.weighted, why: Q.why } }); }
    { await q('[data-do="wt-off"]').first().click(); await settle(1200); const o = await props('stack'), rows = tsv(o).slice(1), Q = await po(pid);
      const cnt = rows.every(r => /^\d+$/.test(r[2])) && P.rows && Object.entries(P.rows).every(([g, n]) => rows.filter(r => r[0] === g).reduce((a, r) => a + +r[2], 0) === n);
      await q('[data-do="wt-on"]').first().click(); await settle(1200); const o2 = await props('stack'), Q2 = await po(pid);
      ok('(11c, 11d) …Unweighted: the bars and the placed plot count every row once (whole numbers, the rows of each region), the placed plot’s n row no longer says weighted; Weighted again: the weighted counts and the word again, placed too',
        cnt && o.nLabel === '' && Q && Q.table === o.table && !Q.wt && Q.nLabel === '' && o2.nLabel === 'weighted' && Q2 && Q2.table === o2.table && Q2.wt && Q2.nLabel === 'weighted' && pShares(Q2), { rows: rows.slice(0, 3), Q: Q && [Q.table.slice(0, 60), Q.nLabel], Q2: Q2 && [Q2.wt, Q2.nLabel] }); }
    await press('wt', false);
    { const I = await info(), S = await shown(); ok('…Read it as before: the first reading again, the offer again', !I.wt && same(I.st, P0) && S.join() === 'wt', { I: I.st, P0, S }); }
    { const I = await info(), Q = await po(pid);
      ok('(11c) …after Read it as before no stacked bars are drawn for the first reading; the placed plot keeps what it showed (the weighted shares), flagged as not fitting the reading now', !I.plots.includes('stack') && Q && Q.kind === 'stack' && Q.wt && pShares(Q) && Q.check === 1, { plots: I.plots, Q: Q && { kind: Q.kind, wt: Q.wt, check: Q.check } }); }

    // ---------- answers on a scale with a weight named Gewicht ----------
    const G = R.gewicht;
    await open(SETS.gewicht);
    { const I = await info(), S = await shown(); ok('answers on a scale beside a weight named Gewicht: no weight read at first; offered, one button (datalab12: and, drawn as dots, read as answers on a scale)', !I.wt && S.join() === 'lik,wt', { I, S }); }
    await press('wt');
    { const I = await info(), M = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T; return X.wtMeans(T, st, X.compute(T, st)); }), say = (await q('[data-wt-say]').first().textContent().catch(() => '')) || '';
      const good = M && M.length === 3 && M.every(m => { const g = G.by_group[m.group]; return g && m.n === g.n && near(m.mean, g.mean, 1e-12) && near(m.wmean, g.wmean, 1e-9) && near(m.kish, g.kish, 1e-9); });
      ok('…pressed: Gewicht is a survey weight (never the value); the weighted mean of the scale per group and Kish’s effective n = NumPy (1e-9), said; no trace over the respondents', I.wt === 'Gewicht' && I.st.value === 'trust_in_science' && I.st.group === 'group' && good && /^Gewicht is read as a survey weight/.test(say) && !I.plots.includes('trace'), { I, M, say }); }
    await press('wt', false);
    { const I = await info(); ok('…Read it as before: no weight again', !I.wt, I); }

    // ---------- a survey tool's cross-tab report ----------
    const B = R.report; let B0;
    await open(SETS.report);
    { const I = await info(), S = await shown(); B0 = I.st;
      ok('a cross-tab report (% signs, Base rows, Net rows, a Total column): the first reading as before; offered as a report of shares, one button', S.join() === 'xtab' && await q('[data-do="dl-on-xtab"]').count() === 1, { I, S }); }
    await press('xtab');
    { const I = await info(), L = await last(), o = await props('stack'), rows = tsv(o).slice(1), bars = [...new Set(rows.map(r => r[0]))], ans = [...new Set(rows.map(r => r[1]))];
      const sh = B.groups.every(g => B.answers.every((a, i) => { const r = rows.find(x => x[0] === g && x[1] === a); return r && +r[2] === B.shares[g][i]; }));
      ok('…pressed: a logged step; the stacked bars hold the shares as the file gives them: a bar per group (Total is not one), the 6 answers (Base and Net rows never an answer); no test, said', /^reading: read as a report of shares/.test(L) && I.plots[0] === 'stack' && !I.offer.main.length && I.offer.kind === 'shares' && same(bars, B.groups) && same(ans.slice().sort(), B.answers.slice().sort()) && sh, { I, L, bars, ans, rows: rows.slice(0, 8) }); }
    { await q('[data-do="undo"]').first().click(); await settle(700); const U = await info(), du = await dlOf();
      await q('[data-do="redo"]').first().click(); await settle(700); const D = await info();
      ok('…Undo: the first reading again; Redo: the report of shares again', same(U.st, B0) && du === '' && D.offer.kind === 'shares' && await dlOf() === 'xtab', { U: U.st, B0, du, D: D.st }); }
    { await view('all'); await open(SETS.flows); await open(SETS.report);
      const T = await ev(() => { const t = document.querySelector('.sdt[data-tab="workspace"] [data-xtab="table"]'); if (!t) return null; return { head: [...t.querySelectorAll('thead th')].map(e => e.textContent), rows: [...t.querySelectorAll('tbody tr')].map(r => [r.getAttribute('data-xtab-row'), ...[...r.children].map(c => c.textContent)]) }; });
      const nt = (await q('[data-xtab="no-test"]').count()) === 1, ap = await ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-xtab="apart"]')].map(e => e.textContent));
      const good = T && same(T.head.slice(1), ['Total'].concat(B.groups)) && T.rows.filter(r => r[0] === 'answer').length === 6 && T.rows.filter(r => r[0] === 'net').map(r => r[1]).join() === B.net.join() && T.rows.filter(r => r[0] === 'base').map(r => r[1]).join() === B.base.join()
        && T.rows.filter(r => r[0] === 'answer').every((r, i) => r.slice(2).every((c, j) => c === (j ? B.shares[B.groups[j - 1]][i] : B.shares.Total[i]) + '%'));
      ok('…All options: the Shares panel lists the shares as the file writes them (Total first), the Net and Base rows apart and why, and why no test', good && nt && ap.length === 3 && /Total is the whole sample/.test(ap[0]), { T, nt, ap }); }
    await view(null); await open(SETS.flows); await open(SETS.report);
    { await press('xtab', false); const U = await info(), S = await shown(); ok('…Read it as before: the first reading again, the offer again', same(U.st, B0) && await dlOf() === '' && S.join() === 'xtab', { U: U.st, B0, S }); }
    // (round 11c) a report with one decimal (8.4%): the stacked bars hold the shares as the file gives them, and the editor draws exactly those shares
    { const Q = R.report_dec; await open(SETS.report_dec); await press('xtab'); const o = await props('stack'), rows = tsv(o).slice(1);
      const same1 = Q.groups.every(g => Q.answers.every((a, i) => { const x = rows.find(r => r[0] === g && r[1] === a); return x && x[2] === String(Q.shares[g][i]); }));
      const D = await ev(o => { const D = dpData(o); return { wt: !!D.wt, g: D.groups.map(g => [g.name, Object.fromEntries(D.cats.map(k => [k, g.cnt.get(k) / g.total]))]) }; }, o);
      const drawn = D.g.length === Q.groups.length && D.g.every(([g, m]) => Q.answers.every((a, i) => near(m[a], Q.shares[g][i] / Q.shares[g].reduce((p, v) => p + v, 0), 1e-12)));
      ok('(11c) a report with one decimal (24.4%): the stacked bars hold the shares as the file writes them (no scaling), drawn as exactly those shares; no n', same1 && drawn && o.colY === 'percent' && o.showN === false, { rows: rows.slice(0, 4), y: o.colY, D: D.g.slice(0, 1) });
      await press('xtab', false); }

    // ---------- movers between regions ----------
    const F = R.flows; let F0;
    await open(SETS.flows);
    { const I = await info(), S = await shown(); F0 = I.st; ok('movers between regions (a "-" diagonal, Total row and column): the first reading as before; offered as flows, one button', S.join() === 'od' && /Total apart/.test(await q('[data-dl="od"]').first().textContent()), { I, S }); }
    await press('od');
    { const I = await info(), L = await last(), o = await props('heat'), rows = tsv(o), body = rows.slice(1);
      const mOk = same(rows[0].slice(1), F.places) && body.length === 5 && body.every((r, i) => r[0] === F.places[i] && r.slice(1).every((c, j) => F.matrix[i][j] === null ? c === '-' : +c === F.matrix[i][j]));
      const top = (I.notes.find(n => n.startsWith('od: ')) || ''), want = 'od: The largest flows: ' + F.top3.map(([a, b, v]) => a + ' → ' + b + ' ' + v).join(', ') + ' (of ' + F.flows + ' flows between 5 places)';
      ok('…pressed: a logged step; a heat map of the 5 places only (Total row and column left out, the diagonal left blank), every cell = the file; the largest flows = NumPy, said; no test', /^reading: read as flows between places/.test(L) && I.plots[0] === 'heat' && o.kind === 'heat' && mOk && top === want && !I.offer.main.length, { I, L, head: rows[0], body: body.slice(0, 2), top, want }); }
    await press('od', false);
    { const I = await info(); ok('…Read it as before: the first reading again', same(I.st, F0), { I: I.st, F0 }); }

    // ---------- scale items with codes 98 and 99 ----------
    const K = R.codes;
    await open(SETS.codes);
    const meanOf = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), o = {}; for (const n of ['trust_1', 'trust_2', 'trust_3']) { const c = C.T.cols.find(x => x.name === n), v = c.num.filter(isFinite); o[n] = { m: v.reduce((a, b) => a + b, 0) / v.length, n: v.length }; } return o; });
    { const I = await info(), S = await shown(), M = await meanOf();
      ok('scale items with codes 98 and 99: as before the codes are in the items’ means (= NumPy on every value); offered, one button that names the codes', S.join() === 'offsc' && Object.keys(K.mean_all).every(k => near(M[k].m, K.mean_all[k], 1e-12)) && /the codes 98, 99/.test(await q('[data-dl="offsc"]').first().textContent()), { S, M }); }
    await press('offsc');
    { const I = await info(), M = await meanOf(), L = await last(), note = I.notes.find(n => n.startsWith('offsc: ')) || '';
      const said = Object.keys(K.codes).every(k => note.includes(k + ': ') && Object.entries(K.codes[k]).filter(([, v]) => v).every(([c, v]) => note.includes(v + ' coded ' + c)));
      ok('…pressed: a logged step; the means leave the codes out (= NumPy, 1e-12), the codes counted and said; the Likert plot first', /^reading: answers off the scale set apart/.test(L) && Object.keys(K.mean_kept).every(k => near(M[k].m, K.mean_kept[k], 1e-12) && M[k].n === K.kept[k]) && said && I.plots[0] === 'likert', { M, L, note, plots: I.plots }); }
    { await q('[data-do="calm-run"]').first().click().catch(() => {}); await settle(900);
      const Lg = await ev(() => (window.__sdtWorkspace.A().log || []).map(e => e.body || '').filter(t => /readings accepted/.test(t)));
      ok('…the accepted reading is part of the setup: shown with the first result, the log says so', Lg.some(t => /readings accepted: answers off the scale set apart/.test(t)), Lg); }
    await press('offsc', false);
    { const M = await meanOf(); ok('…Read it as before: the codes are in the means again', Object.keys(K.mean_all).every(k => near(M[k].m, K.mean_all[k], 1e-12)), M); }
    { const Rp = await ev(() => { const X = window.__sdtWorkspace, W = X.W(), A = X.A(); return { dl: Object.keys(W.set.T.dl || {}).join(','), kinds: A.log.map(e => e.n + ':' + e.kind + ':' + String(e.body || '').slice(0, 80)), n: A.log.filter(e => e.kind === 'test').length, R: X.replayEntries(A.log, h => (h === W.set.values ? W.set.T : null)).map(r => ({ n: r.n, status: r.status, text: String(r.text || '').slice(0, 160) })) }; });
      ok('…replay after Read it as before (the table read with the codes in again): the result logged with the codes apart comes out the same, with its own reading', Rp.dl === '' && Rp.n >= 1 && Rp.R.length === Rp.n && Rp.R.every(r => r.status === 'same'), Rp); }

    // ---------- agree items with Don't know and Prefer not to say ----------
    const Wd = R.words;
    await open(SETS.words);
    { const I = await info(), S = await shown(); ok('agree items with Don’t know and Prefer not to say: offered, one button', S.join() === 'offsc', { I, S }); }
    await press('offsc');
    { const I = await info(), o = await props('likert'), rows = tsv(o).slice(1), note = I.notes.find(n => n.startsWith('offsc: ')) || '';
      const cnt = Object.keys(Wd.scale_counts).every(k => Object.entries(Wd.scale_counts[k]).every(([a, v]) => { const r = rows.find(x => x[0] === k && x[1] === a); return r && +r[2] === v; }));
      const said = Object.keys(Wd.off).every(k => Object.entries(Wd.off[k]).every(([w, v]) => note.includes(v + ' ' + w + ' (' + (Math.round(1000 * v / Wd.answered[k]) / 10).toFixed(1) + '%)')));
      ok('…pressed: the Likert plot counts only the answers on the scale (= NumPy), the answers off the scale counted with their share of all answers and said', o.kind === 'likert' && I.plots[0] === 'likert' && cnt && said, { rows: rows.slice(0, 6), note }); }
    await press('offsc', false);

    // ---------- (round 11b) Not sure beside a full midpoint; N/A said; a centered scale; a confusion matrix; parts of a whole ----------
    const Q = R.notsure;
    await open(SETS.notsure);
    { const S = await shown(); ok('(11b) an agree scale with its own midpoint and Not sure, No opinion: offered as answers off the scale, one button', S.join() === 'offsc' && /Not sure/.test(await q('[data-dl="offsc"]').first().textContent()), S); }
    await press('offsc');
    { const I = await info(), note = I.notes.find(n => n.startsWith('offsc: ')) || '';
      const said = Object.keys(Q.off).every(k => Object.entries(Q.off[k]).every(([w, v]) => note.includes(v + ' ' + w + ' (' + (Math.round(1000 * v / Q.answered[k]) / 10).toFixed(1) + '%)')));
      ok('…pressed: Not sure and No opinion counted and said (= NumPy), out of the scale', said, note); }
    await press('offsc', false);
    await open(SETS.na);
    { const I = await info(), S = await shown(), note = I.notes.find(n => n.startsWith('na: ')) || '';
      ok('(11b) satisfaction with N/A answers: the count said in a note (' + R.na.na + ' of ' + R.na.answered + '), no offer but (datalab12) answers on a scale, drawn as a trace', note.includes('satisfaction ' + R.na.na + ' of ' + R.na.answered + ' (' + (Math.round(1000 * R.na.na / R.na.answered) / 10).toFixed(1) + '%)') && S.join() === 'lik', { note, S }); }
    await open(SETS.centered);
    { const S = await shown(); ok('(11b) a centered scale (-3 to +3): no offer (its negative half is the scale’s own, never codes)', !S.length, S); }
    const Cf = R.confusion;
    await open(SETS.confusion);
    { const S = await shown(), t = (await q('[data-dl="od"]').first().textContent().catch(() => '')) || '';
      ok('(11b) a confusion matrix whose first column is named cell type: at most the neutral square table, never places or flows', S.join() === 'od' && /same 4 names/.test(t) && /square table/.test(t) && !/place|flow|mover|trade|trip/i.test(t), { S, t }); }
    await press('od');
    { const I = await info(), note = I.notes.find(n => n.startsWith('od: ')) || '', want = 'od: The largest cells off the diagonal: ' + Cf.top3.map(([a, b, v]) => a + ' × ' + b + ' ' + v).join(', ') + ' (of ' + Cf.cells + ' cells off the diagonal, 4 names)';
      ok('…pressed: a heat map, the largest cells off the diagonal (= NumPy), no word of places or flows', I.plots[0] === 'heat' && note === want && !/place|flow/i.test(I.reading + (await ev(() => { const X = window.__sdtWorkspace, st = X.A().state; return X.testOffer(st, X.compute(X.W().set.T, st)).missing || ''; }))), { note, want, plots: I.plots }); }
    await press('od', false);
    const Cp = R.composition_pct;
    await open(SETS.composition_pct);
    { const S = await shown(), t = (await q('[data-dl="xtab"]').first().textContent().catch(() => '')) || '';
      ok('(11b) relative abundance in %: offered as shares of a whole, in neutral words (parts, never answers or persons)', S.join() === 'xtab' && /parts of a whole/.test(t) && !/answer|person|respondent/i.test(t), { S, t }); }
    await press('xtab');
    { const I = await info(), o = await props('stack'), rows = tsv(o).slice(1), sh = Cp.samples.every(g => Cp.parts.every((a, i) => { const r = rows.find(x => x[0] === g && x[1] === a); return r && +r[2] === Cp.shares[g][i]; }));
      ok('…pressed: a bar per sample with the parts as the file gives them; no test; no word of answers or persons', I.plots[0] === 'stack' && sh && !I.offer.main.length && !/answer|person|respondent/i.test(I.reading + I.offer.kind), { rows: rows.slice(0, 6), reading: I.reading }); }
    await press('xtab', false);

    // ---------- (round 11d) margins rounded by themselves; words with other meanings; the weight applied only on a clear sign; codes 98/99 at 20% ----------
    const mk = (h, n, f) => [h.join(',')].concat(Array.from({ length: n }, (_, i) => f(i).join(','))).join('\n') + '\n';
    let sd = 1131; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const D11 = { trade: 'trade,Carpenter,Plumber,Electrician,Mason\nCarpenter,40,3,5,2\nPlumber,4,35,6,1\nElectrician,2,7,50,3\nMason,5,1,2,30\n',
      gewicht: mk(['respondent', 'Region', 'Antwort', 'Gewicht'], 85, i => [i + 1, ['N', 'S', 'E'][i % 3], ['ja', 'nein'][i % 2], (0.4 + 1.2 * rnd()).toFixed(3)]),
      labmass: mk(['ID', 'Group', 'Response', 'Weight'], 250, i => [i + 1, ['A', 'B'][i % 2], ['CR', 'PR', 'SD'][i % 3], (2 + rnd()).toFixed(3)]),
      barewt: mk(['id', 'region', 'answer', 'wt'], 120, i => [i + 1, ['North', 'South', 'East'][i % 3], rnd() < 0.5 ? 'yes' : 'no', (0.5 + rnd()).toFixed(3)]),
      smoker: mk(['id', 'group', 'smoker', 'weight'], 120, i => [i + 1, ['A', 'B'][i % 2], rnd() < 0.5 ? 'yes' : 'no', (0.5 + rnd()).toFixed(3)]),
      smokermass: mk(['id', 'group', 'smoker', 'weight'], 120, i => [i + 1, ['A', 'B'][i % 2], rnd() < 0.5 ? 'yes' : 'no', (2 + rnd()).toFixed(3)]),
      codes: mk(['respondent', 'group', 'q1', 'q2'], 120, i => [i + 1, ['A', 'B'][i % 2], i % 5 === 0 ? 99 : 1 + (i % 5), i % 5 === 1 ? 98 : 1 + ((i + 2) % 5)]),
      clearwt: mk(['respondent', 'region', 'answer', 'survey_weight'], 90, i => [i + 1, ['N', 'S', 'E'][i % 3], rnd() < 0.5 ? 'yes' : 'no', (0.5 + rnd()).toFixed(3)]),
      wholewt: mk(['region', 'answer', 'survey_weight'], 120, i => [['N', 'S', 'E'][i % 3], ['yes', 'no', 'unsure'][Math.floor(rnd() * 3)], 1 + Math.floor(rnd() * 4)]) };
    for (const k of Object.keys(D11)) fs.writeFileSync(path.join(DATA, 'data', 'made-up-11d-' + k + '.csv'), D11[k]);
    const Fr = R.flows_rounded;
    await open(SETS.flows_rounded);
    { const S = await shown(), t = (await q('[data-dl="od"]').first().textContent().catch(() => '')) || '';
      ok('(11d) flows rounded to hundreds with a Total row and column rounded by themselves (not the exact sums): offered as flows, with Total apart', S.join() === 'od' && /places/.test(t) && /Total apart/.test(t), { S, t }); }
    await press('od');
    { const I = await info(), note = I.notes.find(n => n.startsWith('od: ')) || '', want = 'od: The largest flows: ' + Fr.top3.map(([a, b, v]) => a + ' → ' + b + ' ' + v).join(', ') + ' (of ' + Fr.flows + ' flows between 6 places)', H = tsv(await props('heat'));
      ok('…pressed: a heat map of the six places only (the Total row and column left out of it); the largest flows = NumPy (from the cells, never a total)', I.plots[0] === 'heat' && note === want && !H.some(r => r.includes('Total')) && H.length === 7, { note, want, heat: H.map(r => r[0]) }); }
    await press('od', false);
    await open('made-up-11d-trade.csv');
    { const S = await shown(), t = (await q('[data-dl="od"]').first().textContent().catch(() => '')) || '';
      ok('(11d) occupations under a first column named trade: at most the neutral square table, no word of places or flows (trade alone is no sign)', S.join() === 'od' && /square table/.test(t) && !/place|flow|mover|trip/i.test(t), { S, t }); }
    await open('made-up-11d-gewicht.csv');
    { const S = await shown(), I = await info(); ok('(11d) Gewicht beside a respondent column, 85 rows: offered as a survey weight (a survey’s context), not applied before the press', S.join() === 'wt' && !I.wt, { S, wt: I.wt }); }
    await open('made-up-11d-labmass.csv');
    { const S = await shown(), I = await info(); ok('(11d) a lab’s masses named Weight (mean about 2.5) beside ID, Group and Response, 250 rows: no offer, no weight', !S.length && !I.wt, { S, wt: I.wt }); }
    await open('made-up-11d-barewt.csv');
    { const S = await shown(), I = await info(), t = (await q('[data-dl="wt"]').first().textContent().catch(() => '')) || '', say = await ev(() => document.querySelectorAll('.sdt[data-tab="workspace"] [data-wt-say]').length);
      ok('(11d) a column named wt beside an id column and yes/no answers (applied by itself before): no longer applied without a question; the page says once that it was found and offers it (one button)', S.join() === 'wt' && !I.wt && /\bwt\b/.test(t) && /survey weight/.test(t) && !say && I.plots[0] !== 'stack', { S, wt: I.wt, t, say, plots: I.plots }); }
    await press('wt');
    { const I = await info(), L = await last(); ok('…pressed: a logged step; the shares weighted by wt, the stacked bars first', I.wt === 'wt' && /wt used as a survey weight/.test(L) && I.plots[0] === 'stack', { wt: I.wt, L, plots: I.plots }); }
    await press('wt', false);
    { const I = await info(); ok('…Read it as before: no weight again', !I.wt, I.wt); }
    await open('made-up-11d-smoker.csv');
    { const S = await shown(), I = await info(); ok('(11d, last edit B) a weight averaging about 1 beside a yes/no column named smoker (no answer-named column, no respondent column): offered, not applied', S.join() === 'wt' && !I.wt, { S, wt: I.wt }); }
    await press('wt');
    { const I = await info(); ok('…pressed: smoker is what is counted, by group, weighted by weight (the stacked bars first)', I.wt === 'weight' && I.st.value === 'smoker' && I.st.group === 'group' && I.plots[0] === 'stack', { wt: I.wt, st: I.st, plots: I.plots }); }
    await press('wt', false);
    await open('made-up-11d-smokermass.csv');
    { const S = await shown(), I = await info(); ok('(11d, last edit B) the same with a mass (mean about 2.5, every value different): no offer, no weight', !S.length && !I.wt, { S, wt: I.wt }); }
    await open('made-up-11d-codes.csv');
    { const S = await shown(); ok('(11d) codes 98 and 99 at 20% of the answers: still offered as answers off the scale (the rarity rule is the negative codes’ only)', S.join() === 'offsc', S); }
    await open('made-up-11d-clearwt.csv');
    { const S = await shown(), I0 = await info();
      ok('(11d; 11e last edits) survey_weight (a clear name) beside a respondent column and an answer: applied without a press, and the answers counted by region at once (the respondent column is never the outcome once a weight is applied), so nothing is left to offer', I0.wt === 'survey_weight' && I0.st.value === 'answer' && I0.st.group === 'region' && I0.plots[0] === 'stack' && !S.length, { wt: I0.wt, st: I0.st, plots: I0.plots, S }); }
    await open('made-up-11d-wholewt.csv');
    const S0w = await shown(); if (S0w.join() === 'wt') await press('wt');   // (round 11e) a clear name without a survey's context (no respondent column, a mean of 2.5): offered, pressed here
    { const I = await info(), n0 = await ev(() => (window.__sdtWorkspace.A().placed || []).length);
      if (!(await q('select[aria-label="Plot of the counts"]').count())) { await q('button[data-do="counts-show"]').first().click().catch(() => {}); await settle(800); }
      await q('select[aria-label="Plot of the counts"]').selectOption('mosaic'); await settle(600);
      await q('button[data-do="plot-mosaic"]').first().click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 10000 }).catch(() => {}); await settle(900);
      const id = await ev(() => ((window.__sdtWorkspace.A().placed || []).slice(-1)[0] || {}).element || null);
      const M = await ev(id => { const o = fig.get().objects.find(x => x.id === id); if (!o) return null; const D = dpData(o), svg = drawDplot(o); return { kind: o.kind, nLabel: o.nLabel, mz: o.mzShade || '', wt: !!D.wt, resid: /adjusted residual/.test(svg), whole: String(o.table).split('\n').slice(1).every(l => /^\d+$/.test(l.split('\t')[2])) }; }, id);
      await ev(id => { const o = fig.get().objects.find(x => x.id === id); if (o) fig.update(id, { mzShade: 'resid' }); }, id).catch(() => {}); await settle(300);
      await q('[data-do="wt-off"]').first().click(); await settle(1000); await q('[data-do="wt-on"]').first().click(); await settle(1200);
      const M2 = await ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? { mz: o.mzShade || '', nLabel: o.nLabel } : null; }, id);
      ok('(11d) whole-number weights (survey_weight 1 to 4, 120 rows; since round 11e offered, as a clear name without a survey’s context beside an answer in 100 rows or more, and pressed; the answers counted by region): the placed mosaic holds whole weighted counts the editor cannot tell from counts, so the workspace sets its shading off; n says weighted; shading set by hand is taken off again while weighted',
        S0w.join() === 'wt' && I.wt === 'survey_weight' && M && M.kind === 'mosaic' && M.whole && !M.wt && M.mz === '' && !M.resid && M.nLabel === 'weighted' && M2 && M2.mz === '' && M2.nLabel === 'weighted', { S0w, wt: I.wt, M, M2 }); }

    // ---------- (round 11e) a name alone never applies a weight; "around 1" only when it is; flows margins named in other languages, and a place named World ----------
    { const mk = (h, n, f) => [h.join(',')].concat(Array.from({ length: n }, (_, i) => f(i).join(','))).join('\n') + '\n';
    let sd = 1141; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const near1 = () => (0.55 + 0.9 * rnd()).toFixed(3);
    const D11e = {
      finalwt: mk(['sample', 'site', 'answer', 'final weight'], 120, i => ['S' + (i + 1), ['upper', 'lower'][i % 2], ['yes', 'no', 'unsure'][Math.floor(rnd() * 3)], (18 + 14 * rnd()).toFixed(1)]),
      finalwtx: mk(['sample', 'treatment', 'answer', 'final weight'], 60, i => ['S' + (i + 1), ['control', 'drug'][i % 2], ['yes', 'no', 'unsure'][Math.floor(rnd() * 3)], (18 + 14 * rnd()).toFixed(1)]),
      finalbody: mk(['id', 'group', 'answer', 'final body weight'], 60, i => [i + 1, ['A', 'B'][i % 2], ['yes', 'no', 'unsure'][Math.floor(rnd() * 3)], (0.6 + 0.8 * rnd()).toFixed(3)]),
      bare14: mk(['id', 'group', 'answer', 'weight'], 120, i => [i + 1, ['A', 'B', 'C'][i % 3], rnd() < 0.5 ? 'yes' : 'no', (0.8 + 1.2 * rnd()).toFixed(3)]),
      bare16r: mk(['respondent', 'region', 'vote', 'weight'], 150, i => [i + 1, ['North', 'South', 'East'][i % 3], ['Party A', 'Party B', 'Party C'][Math.floor(rnd() * 3)], (0.8 + 1.6 * rnd()).toFixed(3)]),
      poll23: mk(['id', 'answer', 'weight'], 90, i => [i + 1, ['Approve', 'Disapprove', 'Unsure'][Math.floor(rnd() * 3)], near1()]),
      panelist: mk(['panelist', 'region', 'vote', 'weight'], 842, i => [i + 1, ['North', 'South', 'East', 'West'][i % 4], ['Party A', 'Party B', 'Party C'][Math.floor(rnd() * 3)], near1()]),
    };
    for (const k of Object.keys(D11e)) fs.writeFileSync(path.join(DATA, 'data', 'made-up-11e-' + k + '.csv'), D11e[k]);
    const wtText = async () => (await q('[data-dl="wt"]').first().textContent().catch(() => '')) || '';
    await open('made-up-11e-finalwt.csv');
    { const S = await shown(), I = await info(), t = await wtText();
      ok('(11e) a column named final weight (a survey weight’s own name; values about 25) beside an answer, 120 rows (last edits: an answer-named column and 100 rows are the offer’s sign), without a survey’s context or an experiment factor: offered in neutral words (a survey weight, or a measurement such as a body mass), never applied without a press, and never called around 1', S.join() === 'wt' && !I.wt && /^A column named final weight was found: is it a survey weight \(each row counts as that many people/.test(t) && /or a measurement such as a body mass\?/.test(t) && !/around 1/.test(t), { S, wt: I.wt, t }); }
    { const r = []; for (const k of ['finalwtx', 'finalbody']) { await open('made-up-11e-' + k + '.csv'); const S = await shown(), I = await info(); r.push([k, S, I.wt]); }
      ok('(11e) the same name beside a column named treatment, and final body weight (a word of a mass in the name): no offer, no weight, as for any measurement', r.every(x => !x[1].length && !x[2]), r); }
    { const r = []; for (const k of ['bare14', 'bare16r']) { await open('made-up-11e-' + k + '.csv'); r.push([k, await shown(), (await info()).wt, await wtText()]); }
      ok('(11e) a bare name, weight, averaging 1.4 beside an id column and yes/no answers: nothing (outside 0.9 to 1.1 without a respondent column); averaging 1.6 beside a respondent column and a vote: offered, without the words around 1', !r[0][1].length && !r[0][2] && r[1][1].join() === 'wt' && !r[1][2] && /survey weight/.test(r[1][3]) && !/around 1/.test(r[1][3]), r); }
    await open('made-up-11e-poll23.csv');
    { const S = await shown(), I = await info(), t = await wtText();
      ok('(11e) id, an answer (Approve, Disapprove, Unsure) and weight averaging 1, 90 rows (applied by datalab10, neither applied nor offered in round 11d): offered, its values said to be around 1 (datalab12: with the counts and shares of one answer)', S.join() === 'one,wt' && !I.wt && /its values are around 1/.test(t), { S, wt: I.wt, t }); }
    await press('wt');
    { const I = await info(); ok('…pressed: answer counted, weighted by weight (datalab12: as the weighted shares of each answer)', I.wt === 'weight' && I.st.shape === 'multi' && I.st.group === 'answer' && I.st.value === 'percent', { wt: I.wt, st: I.st }); }
    await press('wt', false);
    await open('made-up-11e-panelist.csv');
    { const S = await shown(), I = await info(); ok('(11e) panelist, region, vote and weight averaging 1, 842 rows (nothing in round 11d): offered (a vote counts as an answer)', S.join() === 'wt' && !I.wt, { S, wt: I.wt }); }
    for (const [k, mg] of [['flows_world', 'Total'], ['flows_gesamt', 'Gesamt']]) {
      const F = R[k]; await open(SETS[k]);
      const S = await shown(); if (S.join() === 'od') await press('od');
      const I = await info(), note = I.notes.find(n => n.startsWith('od: ')) || '', want = F.top3.map(([a, b, v]) => a + ' → ' + b + ' ' + v).join(', ') + ' (of ' + F.flows + ' flows between ' + F.places.length + ' places)', H = tsv(await props('heat'));
      const got = note.replace(/^od: The largest flows: /, '');   // (11e last edits: whole flows in plain digits, 373000, never 3.730e+5)
      ok(k === 'flows_world' ? '(11e) flows among five places, one named World (its row near nothing like the sums), with a real Total row and column: offered; pressed, World is a place in the heat map and Total is set apart; the largest flows = NumPy' : '(11e) flows rounded to thousands with a Gesamt row and column rounded by themselves (the unit read from the margins’ own numbers): offered; pressed, Gesamt set apart; the largest flows = NumPy',
        S.join() === 'od' && I.plots[0] === 'heat' && /^od: The largest flows: /.test(note) && got === want && !H.some(r => r.includes(mg)) && H.length === F.places.length + 1 && F.places.every(p => H.some(r => r[0] === p)), { S, note, want, heat: H.map(r => r[0]) });
      if (S.join() === 'od') await press('od', false);
    }
    }

    // ---------- (round 11f) a survey-only name at any size, pressed (NumPy); a respondent column needs ids; a margin off on one side; a count column ----------
    { const E = R.poll_expansion; await open(SETS.poll_expansion);
      const S = await shown(), I0 = await info(), t = (await q('[data-dl="wt"]').first().textContent().catch(() => '')) || '';
      ok('(11f) a poll with expansion weights (each respondent stands for 300 to 3,000 people) named expansion_factor beside an id and a yes/no answer: offered (a name that can only mean a survey weight), in neutral words, never called around 1, not applied without a press', S.join() === 'wt' && !I0.wt && /^A column named expansion_factor was found: is it a survey weight/.test(t) && !/around 1/.test(t), { S, wt: I0.wt, t });
      await press('wt');
      const I = await info(), W = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, x = X.xtOf(T, st), K = x && X.xtStats(T, x, null), w = X.weightOf(T); return x && K && w ? { R: K.X.R, K: K.X.K, M: X.xtWeighted(T, x, null, w.col, K.X), row: x.row, col: x.col, w } : { w }; }), say = (await q('[data-wt-say]').first().textContent().catch(() => '')) || '';
      const shOk = !!W.M && W.R.every((r, i) => { const tot = W.M[i].reduce((a, b) => a + b, 0); return W.K.every((k, j) => near(W.M[i][j], E.weighted_count[r][k], 1e-9) && near(W.M[i][j] / tot, E.weighted_share[r][k], 1e-9)); });
      ok('…pressed: smoker counted by region, weighted by expansion_factor; the weighted count and share of each answer in each region = NumPy (1e-9); the weighted n and Kish’s effective n = NumPy and said', I.wt === 'expansion_factor' && I.st.value === 'smoker' && W.row === 'region' && W.col === 'smoker' && shOk && near(W.w.sum, E.weighted_n, 1e-9) && near(W.w.kish, E.kish, 1e-9) && /Kish’s effective n [\d.,]+ of 240 rows/.test(say), { wt: I.wt, st: I.st, W: { row: W.row, col: W.col, w: W.w }, say, E: { n: E.weighted_n, kish: E.kish } });
      const wn = Number(Math.round(E.weighted_n * 10) / 10).toLocaleString('en-US');
      ok('(11g) …the weighted n of hundreds of thousands said in plain digits as the panel prints a large n (' + wn + '), never in exponent form', say.indexOf('(weighted n ' + wn + ', ') >= 0 && !/\de[+-]\d/.test(say), { say, wn });
      await press('wt', false); }
    await open(SETS.resp_flag);
    { const S = await shown(), I = await info(); ok('(11f) a yes/no column merely named respondent (a responder flag) beside a final weight in kilograms: no respondent column (its values are no ids), so nothing applied and nothing offered', !S.length && !I.wt, { S, wt: I.wt }); }
    { const F = R.flows_typo; await open(SETS.flows_typo); const S = await shown(), a = (await q('[data-dl="od"]').first().textContent().catch(() => '')) || '', off = 'off by ' + F.off.by + ' in ' + F.off.in;
      if (S.join() === 'od') await press('od');
      const I = await info(), note = I.notes.find(n => n.startsWith('od: The largest flows: ')) || '', on = I.notes.find(n => n.startsWith('od: The Total row')) || '', H = tsv(await props('heat'));
      const want = F.top3.map(([x, y, v]) => x + ' → ' + y + ' ' + v).join(', ') + ' (of ' + F.flows + ' flows between ' + F.places.length + ' places)';
      ok('(11f) flows with a Total row off by 45 in one cell beside a Total column that adds up: offered with Total apart, the question saying so with the size; pressed, Total is set apart on both sides (never a place in the heat map), the note says plainly “The Total row does not add up to the columns: off by 45 in ' + F.off.in + '”, the largest flows = NumPy',
        S.join() === 'od' && a.indexOf('with Total apart') >= 0 && a.indexOf(off) >= 0 && on.indexOf('od: The Total row does not add up to the columns: ' + off) === 0 && note.replace(/^od: The largest flows: /, '') === want && !H.some(r => r.includes('Total')) && H.length === F.places.length + 1, { S, a, note, on, want, heat: H.map(r => r[0]) });
      if (S.join() === 'od') await press('od', false); }
    await open(SETS.ncount);
    { const S = await shown(), I = await info(), all = I.notes.join(' ') + ' ' + I.reading, say = (await q('[data-wt-say]').first().textContent().catch(() => '')) || '';
      ok('(11f) one row per respondent with its own count column n beside survey_weight: the counts come from n, so no weight is applied or offered, nothing says weighted, and one plain line says the weight is not used with a count column', !S.length && !I.wt && !/weighted/i.test(all + say) && I.notes.includes('weight: survey_weight is not used as a weight: the counts come from n, and a weight is not used with a count column'), { S, wt: I.wt, notes: I.notes, say }); }

    { const E = R.satisfied_poll; await open(SETS.satisfied_poll);
      const S0 = await shown(), I0 = await info(), t = (await q('[data-dl="wt"]').first().textContent().catch(() => '')) || '';
      if (S0.includes('wt')) await press('wt');
      const I = await info(), W = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), x = X.xtOf(T, st), K = x && X.xtStats(T, x, null), w = X.weightOf(T);        return x && K && w ? { R: K.X.R, K: K.X.K, M: X.xtWeighted(T, x, null, w.col, K.X), row: x.row, col: x.col, w } : { w }; }), say = (await q('[data-wt-say]').first().textContent().catch(() => '')) || '';
      const shOk = !!W.M && W.R.length === Object.keys(E.weighted_share).length && W.R.every((r, i) => { const tot = W.M[i].reduce((a, b) => a + b, 0); return W.K.every((k, j) => near(W.M[i][j], E.weighted_count[r][k], 1e-9) && near(W.M[i][j] / tot, E.weighted_share[r][k], 1e-9)); });
      const o = await props('stack'), rows = tsv(o).slice(1).filter(r => r.length >= 3), cap = (await q('[data-caption="stack"]').first().textContent().catch(() => '')) || '';
      const stOk = rows.length === 12 && rows.every(([g, k, v]) => near(+v, E.weighted_count[g][k], 1e-9)) && /weighted by final weight/.test(cap);   // the stacked bars hold the weighted counts, the caption says so
      const wn = Number(Math.round(E.weighted_n * 10) / 10).toLocaleString('en-US');
      if (S0.includes('wt')) await press('wt', false); const I2 = await info();
      ok('(11h) a poll beside a respondent column with satisfied (Very / Somewhat / Not) by region and a final weight of expansion values with a low spread: not applied by itself but offered; pressed, stacked bars of satisfied by region holding the weighted counts, weighted by final weight (the weighted count and share of each answer in each region = NumPy, 1e-9) with the weight line; taken back, unweighted again',
        S0.join() === 'wt' && !I0.wt && /^A column named final weight was found/.test(t) && I.wt === 'final weight' && I.st.value === 'satisfied' && I.st.group === 'region' && I.plots[0] === 'stack' && W.row === 'region' && W.col === 'satisfied' && shOk && stOk && say.indexOf('final weight is read as a survey weight') === 0 && say.indexOf('(weighted n ' + wn + ', ') >= 0 && !I2.wt && I2.st.value === I0.st.value && I2.st.group === I0.st.group,
        { S0, t: t.slice(0, 160), I0: { wt: I0.wt, st: I0.st }, I: { wt: I.wt, st: I.st, plots: I.plots }, W: { row: W.row, col: W.col }, shOk, stOk, rows: rows.slice(0, 3), cap: cap.slice(0, 200), say: say.slice(0, 200), I2: { wt: I2.wt, st: I2.st } }); }
    // ---------- (round 11d) an analysis made when a weight-named column was applied by itself (fixture-old-weight, made on that program) ----------
    { const FX = path.join(__dirname, 'fixture-old-weight'), OLD = 'old-weight.json', IX = path.join(DATA, 'assets', 'tabs__index.json');
      for (const f of fs.readdirSync(FX)) {
        if (f === OLD) fs.copyFileSync(path.join(FX, f), path.join(DATA, f));
        else if (f === 'tabs__links.json') { const L = require('../kept.js')(DATA).links(); let H = { v: 1, links: [] }; try { H = JSON.parse(fs.readFileSync(L, 'utf8')); } catch (e) { /* none yet */ } H.links = (H.links || []).concat(JSON.parse(fs.readFileSync(path.join(FX, f), 'utf8')).links); fs.mkdirSync(path.dirname(L), { recursive: true }); fs.writeFileSync(L, JSON.stringify(H)); }
        else if (f === 'tabs__index.json') { let I = { v: 1, files: {}, trash: [] }; try { I = JSON.parse(fs.readFileSync(IX, 'utf8')); } catch (e) { /* none yet */ } Object.assign(I.files, JSON.parse(fs.readFileSync(path.join(FX, f), 'utf8')).files); fs.mkdirSync(path.dirname(IX), { recursive: true }); fs.writeFileSync(IX, JSON.stringify(I, null, 1)); }
        else fs.copyFileSync(path.join(FX, f), path.join(DATA, 'data', f));
      }
      const fig0 = JSON.parse(fs.readFileSync(path.join(FX, OLD), 'utf8')).objects.filter(o => o.type === 'dplot');
      await page.goto('http://localhost:' + PORT + '/?file=' + OLD + '&tabdev=1', { waitUntil: 'load' });
      await page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f, OLD, { timeout: 30000 }); await settle(900);
      await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 }); await settle(800);
      if (!(await q('.dw[data-set="old-wt-made-up.csv"]').count())) await open('old-wt-made-up.csv'); await settle(1200);
      const I = await info(), S = await shown(), say = await ev(() => { const e = document.querySelector('.sdt[data-tab="workspace"] [data-wt-say]'); return e ? e.textContent : ''; });
      const now = await ev(() => fig.get().objects.filter(o => o.type === 'dplot').map(o => ({ kind: o.kind, table: o.table, nLabel: o.nLabel || '' })));
      const Rp = await ev(() => { const X = window.__sdtWorkspace, W = X.W(), A = X.A(); return X.replayEntries(A.log, h => (h === W.set.values ? W.set.T : null)).map(r => r.status); }), St = await props('stack');
      ok('(11d) an analysis made when wt was applied by itself (the fixture, made on that program): it reopens with the same weight and the same Kish’s n (105.2 of 120 rows, as that program said), says once in plain words that an earlier version applied it and that Unweighted switches it off (last edit A), and offers nothing; its placed plot stays the stacked bars, holding the weighted counts its reading gives since round 11c (that program placed whole counts beside weighted shares) and saying weighted (the analysis holds no logged result to replay: that reading offers no test)',
        I.wt === 'wt' && /Kish’s effective n 105\.2 of 120 rows/.test(say) && /An earlier version of SiliCoDraw applied this weight by itself, because of the column’s name; if wt is not a survey weight, switch it off here \(Unweighted\)\./.test(say) && (say.match(/earlier version/g) || []).length === 1 && (await q('[data-do="wt-off"]').count()) === 1 && !S.includes('wt') && now.length === 1 && now[0].kind === 'stack' && now[0].table === St.table && now[0].nLabel === 'weighted' && fig0.length === 1 && fig0[0].nLabel === '' && Rp.length === 0, { wt: I.wt, say, S, now: now.map(o => [o.kind, o.nLabel, String(o.table).slice(0, 80)]), was: fig0.map(o => [o.kind, o.nLabel, String(o.table).slice(0, 80)]), Rp }); }

    // ---------- (round 11e) a figure with several plots placed when wt was applied by itself (fixture-old-weight2, made on that program) ----------
    // The record of placements is kept by the server in this user's settings folder (kept.links()); a figures folder's own assets/tabs__links.json is
    // never read by a server started on a folder (item 42), so a plot placed there without a record is not followed (the trust rule) until the user says yes.
    { const FX = path.join(__dirname, 'fixture-old-weight2'), OLD = 'old-weight2.json', IX = path.join(DATA, 'assets', 'tabs__index.json');
      const seed = () => { for (const f of fs.readdirSync(FX)) {
        if (f === OLD) fs.copyFileSync(path.join(FX, f), path.join(DATA, f));
        else if (f === 'tabs__links.json') { const L = require('../kept.js')(DATA).links(); let H = { v: 1, links: [] }; try { H = JSON.parse(fs.readFileSync(L, 'utf8')); } catch (e) { /* none yet */ } const add = JSON.parse(fs.readFileSync(path.join(FX, f), 'utf8')).links.filter(x => !(H.links || []).some(y => y.t === x.t)); H.links = (H.links || []).concat(add); fs.mkdirSync(path.dirname(L), { recursive: true }); fs.writeFileSync(L, JSON.stringify(H)); }
        else if (f === 'tabs__index.json') { let I = { v: 1, files: {}, trash: [] }; try { I = JSON.parse(fs.readFileSync(IX, 'utf8')); } catch (e) { /* none yet */ } Object.assign(I.files, JSON.parse(fs.readFileSync(path.join(FX, f), 'utf8')).files); fs.mkdirSync(path.dirname(IX), { recursive: true }); fs.writeFileSync(IX, JSON.stringify(I, null, 1)); }
        else fs.copyFileSync(path.join(FX, f), path.join(DATA, 'data', f));
      } };
      const fig0 = JSON.parse(fs.readFileSync(path.join(FX, OLD), 'utf8')).objects.filter(o => o.type === 'dplot').map(o => ({ set: o.dataSet, kind: o.kind, nl: o.nLabel || '', table: String(o.table || '') }));
      const dp = () => ev(() => fig.get().objects.filter(o => o.type === 'dplot').map(o => ({ set: o.dataSet, kind: o.kind, nl: o.nLabel || '', table: String(o.table || '') })));
      const wtd = (P, set) => P.filter(o => o.set === set).every((o, i) => o.nl === 'weighted' && o.table !== fig0.filter(x => x.set === set)[i].table && /\t\d+\.\d/.test(o.table));
      const asBefore = (P, set) => P.filter(o => o.set === set).every((o, i) => o.nl === '' && o.table === fig0.filter(x => x.set === set)[i].table);
      for (const [how, set, other] of [['open', 'old2-poll.csv', 'old2-panel.csv'], ['show', 'old2-panel.csv', 'old2-poll.csv']]) {
        seed();
        await page.goto('http://localhost:' + PORT + '/?file=' + OLD + '&tabdev=1', { waitUntil: 'load' });
        await page.waitForFunction(f => window.fig && window.SiliCoDrawTabs && FILE === f, OLD, { timeout: 30000 }); await settle(3000);
        const note = await ev(() => { const e = document.querySelector('[data-sdt-catch]'); return e ? e.textContent : ''; }), ask = await ev(() => !!document.querySelector('[data-ask="yes"]')), P0 = await dp();
        await ev(h => SiliCoDrawTabs[h]('workspace'), how); await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 }); await settle(800);
        if (!(await q('.dw[data-set="' + set + '"]').count())) await open(set); await settle(1200);
        await q('button[data-do="wt-off"]').first().click(); await settle(1800); const P1 = await dp();
        await q('button[data-do="undo"]').first().click(); await settle(1800); const P2 = await dp();
        const dot = P => P.filter(o => o.kind === 'dot').every(o => fig0.some(x => x.kind === 'dot' && x.table === o.table && x.nl === o.nl));
        ok('(11e) a figure with four plots placed when wt was applied by itself (fixture-old-weight2: two stacked bars of one poll, one of a panel, the dots of a table without a weight), reopened through ' + how + '(): each stacked bar is brought up to date at once (the weighted counts, n says weighted) with the usual note naming its data set, nothing is asked about, the dots stay as they were; in the workspace Unweighted puts ' + set + '’s placed bars back to the whole counts the old program placed (the other data set’s stay weighted) and Undo weights them again',
          fig0.length === 4 && !ask && /2 plots in .*updated from old2-poll\.csv/.test(note) && /1 plot in .*updated from old2-panel\.csv/.test(note) && wtd(P0, 'old2-poll.csv') && wtd(P0, 'old2-panel.csv') && dot(P0)
          && asBefore(P1, set) && wtd(P1, other) && dot(P1) && JSON.stringify(P2) === JSON.stringify(P0), { note, ask, fig0, P0, P1, P2 });
      }
    }

    // ---------- look-alikes: no offer ----------
    for (const k of ['lab_weight', 'corr', 'composition']) { await open(SETS[k]); const S = await shown(), I = await info(); ok('a look-alike (' + k.replace(/_/g, ' ') + '): no offer, no weight', !S.length && !I.wt, { S, I }); }

    // ---------- the offers at a phone's width ----------
    await open(SETS.report);
    { await page.setViewportSize({ width: 390, height: 740 }); await settle(800);
      const Ph = await ev(() => { const b = document.querySelector('.sdt[data-tab="workspace"] [data-ask="dl"]'), r = b && b.getBoundingClientRect(); return { box: !!b, right: r ? r.right : 0, vw: document.documentElement.clientWidth, sw: document.scrollingElement.scrollWidth, btns: [...(b ? b.querySelectorAll('button') : [])].map(x => { const q = x.getBoundingClientRect(); return [q.left, q.right, q.height]; }) }; });
      await page.setViewportSize({ width: 1366, height: 768 }); await settle(500);
      ok('…at a phone’s width (390 px): the offer fits, its button inside the screen, no sideways scroll', Ph.box && Ph.right <= Ph.vw + 0.5 && Ph.sw <= Ph.vw + 1 && Ph.btns.every(b => b[0] >= 0 && b[1] <= Ph.vw + 0.5 && b[2] >= 32), Ph); }
    await shot('fields5-report');
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 69, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
