// The Data workspace on survey tables of one answer, a site as the group of a poll, a pending weight question and answers on a scale (round
// datalab12, 2026-12-12; decision 16: OFFER, not takeover). A step file for the checks' Playwright runner (shot.js), at W=1366 H=768, on a fresh
// figures folder. The tables are made up: ref-fields6.json holds them (written into data/ here) and what NumPy computes on them
// (make-ref-fields6.py); ref-fields5.json gives the weighted scale (Gewicht). Each step opens the data set as a person would (the list's Open
// button) and presses the offer's own button in "What SiliCoDraw read".
// What each step proves:
// - one answer beside a respondent column: "the counts and shares of one answer" offered; pressed, a logged step; the panel's count and percent of
//   each answer = NumPy, blanks said; the bars' table and a placed plot hold the shares (2 decimals); Read it as before gives the first reading;
//   pressed again, reopening the data set keeps it
// - one answer beside a voter id and a weight (one weight missing): both offers; the weight pressed, the weighted count and share of each answer,
//   the weighted n and Kish's n = NumPy (on screen as printed), the weight line says the shares are weighted and the tests unweighted, the axis
//   says weighted, a placed plot holds the weighted shares; taken back, no weight and the first reading
// - a clinic as the group of a poll (respondent, clinic, improved, final weight): offered, the paired first reading kept until pressed; pressed,
//   the answers counted by clinic, the weighted counts = NumPy; taken back
// - a weight question pending (respondent, region, vote, weight): the first reading counts vote by region, unweighted (= NumPy), the weight
//   offered; pressed, the weighted counts (= NumPy); taken back, the first reading again
// - one answer on a word scale by group, drawn as dots first: "read as answers on a scale" offered; pressed, stacked bars of each answer in the
//   scale's order, counts = NumPy; taken back, the dots again
// - answers on a scale with a weight (Gewicht, pressed): the guided view shows the weighted means (= NumPy), the weight line says what is weighted
//   and that the plot counts each row once; four items rated 1 to 5 with a weight, pressed: the Likert shares said weighted, the item analysis (All options)
//   says it is unweighted
// - (round 12b) one answer weighted: no table of means; scale words counted by a clinic (weighted shares = NumPy, no second offer); one answer on
//   a scale read as answers with a weight in force: the same weighted shares in the panel and placed, said; an id read as the value: nothing weighted
// - honest look-alikes (an animal's id beside survived; a lab's ID beside a site and a result): none of this round's offers
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-fields6.json'), 'utf8')), R5 = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-fields5.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = {};
  for (const k of Object.keys(R)) { SETS[k] = 'made-up-' + k.replace(/_/g, '-') + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv); }
  SETS.gewicht = 'made-up-gewicht.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS.gewicht), R5.gewicht.csv);
  const LOOK = { animal: 'animal,survived\n' + Array.from({ length: 40 }, (_, i) => 'A' + (i + 1) + ',' + (i % 3 ? 'yes' : 'no')).join('\n'),
    lab: 'ID,site,result\n' + Array.from({ length: 36 }, (_, i) => (i + 1) + ',Site ' + (i % 3 + 1) + ',' + (i % 4 ? 'positive' : 'negative')).join('\n') };
  for (const k of Object.keys(LOOK)) { SETS[k] = 'made-up-look-' + k + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), LOOK[k]); }
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), P = X.plotSuggest(st, C);
    return { st: { shape: st.shape || '', group: st.group, value: st.value, subject: st.subject || '' }, one: !!(st.multi && st.multi.one), plots: P.best.map(b => b.k), wt: (X.weightOf(T) || {}).col || '' }; });
  const props = kind => ev(kind => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st); return Object.assign({}, DEF.dplot, X.plotProps(st, C, kind)); }, kind);
  const shown = () => ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ask="dl"] [data-dl]')].map(e => e.getAttribute('data-dl') + (e.getAttribute('data-dl-on') === '1' ? ':on' : '')));
  const press = async (k, on = true) => { await q('[data-do="' + (on ? 'dl-on-' : 'dl-off-') + k + '"]').first().click(); await settle(700); };
  const last = () => ev(() => { const W = window.__sdtWorkspace.W(); const u = W.undo[W.undo.length - 1]; return u ? u.label : ''; });
  const dlOf = () => ev(() => Object.keys(window.__sdtWorkspace.A().state.dl || {}).sort().join(','));
  const tsv = o => String(o.table || '').split('\n').map(l => l.split('\t'));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const text = sel => ev(sel => { const e = document.querySelector('.sdt[data-tab="workspace"] ' + sel); return e ? e.textContent : ''; }, sel);
  const rowsOf = sel => ev(sel => [...document.querySelectorAll('.sdt[data-tab="workspace"] ' + sel + ' tr')].map(tr => [...tr.children].map(td => td.textContent)), sel);
  const pct1 = (x, t) => (Math.round(1000 * x / t) / 10).toFixed(1) + '%';
  // a number as printed agrees with NumPy's to the digits it shows (half a unit of its last digit)
  const shows = (s, v) => { const t = String(s || '').replace(/,/g, '').trim(), d = (t.split('.')[1] || '').length; return /^-?\d+(\.\d+)?$/.test(t) && Math.abs(+t - v) <= 0.5 * Math.pow(10, -d) + 1e-9; };
  const place = async () => { const n0 = await ev(() => (window.__sdtWorkspace.A().placed || []).length);
    await q('[data-pan="plot"] button[data-do="plot"]').first().click(); await page.waitForFunction(n => (window.__sdtWorkspace.A().placed || []).length === n + 1, n0, { timeout: 10000 }).catch(() => {}); await settle(900);
    const id = await ev(() => ((window.__sdtWorkspace.A().placed || []).slice(-1)[0] || {}).element || null);
    return ev(id => { const o = fig.get().objects.find(x => x.id === id); return o ? { kind: o.kind, table: o.table, ylabel: o.ylabel || '' } : null; }, id); };
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- one answer beside a respondent column ----------
    { const Q = R.one_plain; await open(SETS.one_plain); const I0 = await info(), S0 = await shown();
      ok('one answer (respondent, approve): the first reading is the one before; "the counts and shares of one answer" offered, one button', !I0.one && S0.join() === 'one' && await q('[data-do="dl-on-one"]').count() === 1, { I0, S0 });
      await press('one'); const I = await info(), L = await last(), S = await shown(), T = await rowsOf('[data-one="table"]'), rd = await text('[data-one="read"]');
      const body = T.filter(r => r.length === 3 && r[0] !== 'answer' && r[0] !== 'all answers');
      const tOk = body.length === Q.labels.length && body.every(([a, n, p]) => Q.n[a] !== undefined && +n === Q.n[a] && p === pct1(Q.n[a], Q.N)) && T.some(r => r[0] === 'all answers' && +r[1] === Q.N);
      ok('…pressed: a logged step, the reading is the shares of approve; the panel’s count and percent of each answer = NumPy, the 3 blanks said', I.one && /^reading: /.test(L) && S.join() === 'one:on' && tOk && new RegExp(Q.N + ' answered \\(' + Q.miss + ' blank or missing, left out\\)').test(rd), { I, L, S, T, rd });
      const o = await props('bar'), rows = tsv(o).slice(1), P = await place();
      const bOk = rows.length === Q.labels.length && rows.every(([a, v]) => +v === Math.round(1e4 * Q.share[a]) / 100);
      ok('…the bars’ table holds each answer’s percent (= NumPy, 2 decimals), the axis says Percent of answers; a placed plot holds the same table', bOk && o.ylabel === 'Percent of answers' && P && P.table === o.table && P.ylabel === 'Percent of answers', { rows, yl: o.ylabel, P });
      await press('one', false); const B = await info(), db = await dlOf();
      ok('…Read it as before gives the first reading again, nothing accepted', same(B.st, I0.st) && !B.one && db === '', { B: B.st, I0: I0.st, db });
      await press('one'); await open(SETS.animal); await open(SETS.one_plain); const O = await info(), dO = await dlOf();
      ok('…pressed again, reopening the data set keeps the reading', O.one && dO === 'one', { O, dO });
      await shot('fields6-one'); }

    // ---------- one answer beside a voter id and a weight ----------
    { const Q = R.one_weight; await open(SETS.one_weight); const I0 = await info(), S0 = await shown();
      ok('one answer with a weight (voter_id, party, weight): the first reading is the one before (no weight); both offers shown', !I0.one && !I0.wt && S0.join() === 'one,wt', { I0, S0 });
      await press('wt'); const I = await info(), T = await rowsOf('[data-one="table"]'), say = await text('[data-wt-say]'), kish = await text('[data-one="kish"]'), rd = await text('[data-one="read"]');
      const body = T.filter(r => r.length === 5 && r[0] !== 'answer' && r[0] !== 'all answers');
      const tOk = body.length === Q.labels.length && body.every(([a, n, p, w, wp]) => +n === Q.n[a] && p === pct1(Q.n[a], Q.N) && shows(w, Q.w[a]) && wp === pct1(Q.w[a], Q.WN));
      ok('…the weight pressed: the shares of party weighted; each answer’s count, percent, weighted n and weighted percent = NumPy as printed; Kish’s n = NumPy; the row without a weight and the blank said', I.one && I.wt === 'weight' && tOk && shows((kish.match(/: ([\d.,]+) \(\(Σw\)² \/ Σw²\)/) || [])[1], Q.kish) && /1 blank or missing, left out\); 1 without a usable weight, left out/.test(rd), { I, T, kish, rd });
      ok('…the weight line says exactly what is weighted (the shares of party, the table and the bars), the weighted n and Kish’s n, and that tests use the rows unweighted', /^weight is read as a survey weight: the shares of party are weighted \(the table and the bars\) \(weighted n [\d.,]+, Kish’s effective n [\d.,]+ of \d+ rows\); tests use the rows unweighted\./.test(say) && shows((say.match(/\(weighted n ([\d.,]+),/) || [])[1], Q.col_weighted_n) && shows((say.match(/Kish’s effective n ([\d.,]+) of/) || [])[1], Q.col_kish) && say.includes(' of ' + Q.col_rows + ' rows'), say);   // (the line speaks of the weight: every row with a usable weight)
      const o = await props('bar'), rows = tsv(o).slice(1), P = await place();
      ok('…the bars’ table holds the weighted shares (= NumPy, 2 decimals), the axis says weighted; a placed plot holds the same', rows.length === Q.labels.length && rows.every(([a, v]) => +v === Math.round(1e4 * Q.wshare[a]) / 100) && o.ylabel === 'Percent of answers (weighted)' && P && P.table === o.table, { rows, yl: o.ylabel, P });
      await press('wt', false); const B = await info();
      ok('…taken back: no weight, the first reading again', !B.wt && same(B.st, I0.st) && !B.one, { B, I0 }); }

    // ---------- a clinic as the group of a poll ----------
    { const Q = R.clinic; await open(SETS.clinic); const I0 = await info(), S0 = await shown();
      ok('a poll with a clinic (respondent, clinic, improved, final weight): the first reading is the one before; "a site or clinic as the group" offered', I0.st.group !== 'clinic' && S0.includes('grp'), { I0, S0 });
      await press('grp'); const I = await info(), o = await props('stack'), rows = tsv(o).slice(1);
      const wOk = rows.length === 8 && rows.every(([g, k, v]) => near(+v, Q.weighted[g][k], 1e-9));
      ok('…pressed: improved counted by clinic, stacked bars first; the weighted counts (final weight) = NumPy (1e-9)', I.st.group === 'clinic' && I.st.value === 'improved' && I.plots[0] === 'stack' && I.wt === 'final weight' && wOk, { I, rows: rows.slice(0, 3) });
      await press('grp', false); const B = await info();
      ok('…taken back: the first reading again', same(B.st, I0.st), { B, I0 }); }

    // ---------- a weight question pending ----------
    { const Q = R.pending; await open(SETS.pending); const I0 = await info(), S0 = await shown(), o = await props('stack'), rows = tsv(o).slice(1);
      const cOk = rows.length === 12 && rows.every(([g, k, v]) => +v === Q.count[g][k]);
      ok('a weight question pending (respondent, region, vote, weight): the first reading counts vote by region, unweighted (= NumPy); the weight offered', I0.st.group === 'region' && I0.st.value === 'vote' && !I0.wt && S0.join() === 'wt' && cOk, { I0, S0, rows: rows.slice(0, 3) });
      await press('wt'); const I = await info(), o2 = await props('stack'), r2 = tsv(o2).slice(1);
      ok('…pressed: the same reading weighted; the weighted counts = NumPy (1e-9)', I.wt === 'weight' && I.st.group === 'region' && I.st.value === 'vote' && r2.length === 12 && r2.every(([g, k, v]) => near(+v, Q.weighted[g][k], 1e-9)), { I, r2: r2.slice(0, 3) });
      await press('wt', false); const B = await info();
      ok('…taken back: the unweighted first reading again', !B.wt && same(B.st, I0.st), { B, I0 }); }

    // ---------- one answer on a word scale by group ----------
    { const Q = R.scale_one; await open(SETS.scale_one); const I0 = await info(), S0 = await shown();
      ok('one answer on a scale by group, drawn as dots: the first reading is the one before; "read as answers on a scale" offered', I0.plots[0] !== 'stack' && S0.includes('lik') && await q('[data-do="dl-on-lik"]').count() === 1, { I0, S0 });
      await press('lik'); const I = await info(), o = await props('stack'), rows = tsv(o).slice(1);
      const order = [...new Set(rows.map(r => r[1]))], cOk = rows.every(([g, k, v]) => +v === Q.count[g][k]) && same(order, Q.scale.filter(k => order.includes(k)));
      ok('…pressed: stacked bars of each answer first, in the scale’s order; the counts by group = NumPy', I.plots[0] === 'stack' && I.st.value === 'agreement' && cOk, { I, order, rows: rows.slice(0, 3) });
      await press('lik', false); const B = await info();
      ok('…taken back: the dots again', same(B.st, I0.st) && B.plots[0] === I0.plots[0], { B, I0 }); }

    // ---------- answers on a scale with a weight: what is weighted, said ----------
    { const G = R5.gewicht; await open(SETS.gewicht); await press('wt');
      const say = await text('[data-wt-say]'), what = await ev(() => { const e = document.querySelector('.sdt[data-tab="workspace"] [data-wt-say]'); return e ? e.getAttribute('data-wt-what') : ''; }), M = await rowsOf('[data-wt="means"]');
      const body = M.filter(r => G.by_group[r[0]]);
      const mOk = body.length === 3 && body.every(r => +r[1] === G.by_group[r[0]].n && shows(r[2], G.by_group[r[0]].wmean) && shows(r[3], G.by_group[r[0]].mean) && shows(r[4], G.by_group[r[0]].kish));
      ok('a scale with Gewicht, pressed: the guided view shows the table of weighted means (= NumPy, as printed); the weight line says the means are weighted, that the plot counts each row once and that tests use the rows unweighted', /^Gewicht is read as a survey weight: the means of trust_in_science per group are weighted/.test(say) && /the plot counts each row once \(unweighted\); tests use the rows unweighted\./.test(say) && what === 'means' && mOk, { say, what, M });
      await view('all'); await open(SETS.scale_items); await press('wt'); const sc = await text('[data-scale-wt="unweighted"]'), s2 = await text('[data-wt-say]'), I = await info(); await view(null);
      ok('four items rated 1 to 5 beside a respondent column and a weight, pressed: the weight line says the Likert shares are weighted; All options: the item analysis says it is unweighted', I.wt === 'weight' && /^weight is read as a survey weight: the shares are weighted \(the Likert percents and bars\)/.test(s2) && /^The item analysis is unweighted: weight/.test(sc), { sc, s2, I }); }

    // ---------- (12b) the checker's blockers ----------
    { await open(SETS.one_weight); await press('wt'); const g = await q('[data-wt="means"]').count(); await view('all'); await open(SETS.one_weight); const a = await q('[data-wt="means"]').count(), I = await info(); await view(null);
      ok('(12b, B1) one answer weighted: no table of means beside the shares, in the guided view nor under All options', I.one && I.wt === 'weight' && g === 0 && a === 0, { g, a, I });
      await press('wt', false); }
    { const Q = R.clinic_words; await open(SETS.clinic_words); const S0 = await shown(), ask = await text('[data-ask="dl"] [data-dl="grp"]');
      await press('grp'); const I = await info(), o = await props('stack'), rows = tsv(o).slice(1), S = await shown(), say = await text('[data-wt-say]');
      const wOk = rows.length === 15 && rows.every(([g, k, v]) => near(+v, Q.weighted[g][k], 1e-9));
      ok('(12b, B2) answers in words on a scale by clinic: the offer says counted; pressed, the stacked shares of each answer by clinic first, weighted (= NumPy, 1e-9), the weight line names the shares, and no second offer of the same reading', S0.includes('grp') && /counted/.test(ask) && I.st.group === 'clinic' && I.st.value === 'vote' && I.plots[0] === 'stack' && wOk && /the shares are weighted/.test(say) && !S.some(x => /^lik/.test(x)), { S0, ask: ask.slice(0, 200), I, rows: rows.slice(0, 3), S, say: say.slice(0, 160) });
      await press('grp', false); }
    { const Q = R.lik_weight; await open(SETS.lik_weight); await press('lik'); const o = await props('stack'), rows = tsv(o).slice(1), say = await text('[data-wt-say]'), cap = await text('[data-caption="stack"]'), P = await place(), m = await q('[data-wt="means"]').count();
      const wOk = rows.length === 15 && rows.every(([g, k, v]) => near(+v, Q.weighted[g][k], 1e-9));
      ok('(12b, B3) one answer on a scale read as answers with survey_weight in force: the stacked bars weighted (= NumPy, 1e-9) in the panel, the same table placed, the weight line names the weighted shares, no table of means', wOk && o.nLabel === 'weighted' && P && P.table === o.table && /^survey_weight is read as a survey weight: the shares are weighted \(the counts’ percents and the stacked bars\)/.test(say) && m === 0, { rows: rows.slice(0, 3), nl: o.nLabel, P, say: say.slice(0, 200), cap: cap.slice(0, 160), m });
      await press('lik', false); }
    { await open(SETS.id_value); const I = await info(), say = await text('[data-wt-say]'), m = await q('[data-wt="means"]').count();
      ok('(12b) a respondent number read by region beside a pweight: no table of means, the line says nothing on screen is weighted', I.st.value !== 'respondent' || (m === 0 && /respondent, an id column, as the measurement, so nothing on screen is weighted/.test(say)), { I, say, m }); }

    // ---------- (12c) scale words by site with the respondent ids in order: the first reading draws a trace ----------
    { const Q = R.site_sorted; await open(SETS.site_sorted); const I0 = await info();
      await press('grp'); const I = await info(), o = await props('stack'), rows = tsv(o).slice(1), say = await text('[data-wt-say]'), m = await q('[data-wt="means"]').count(), rd = await text('.dw-read-s'), P = await place();
      await open(SETS.one_plain); await open(SETS.site_sorted); const O = await info(), sayO = await text('[data-wt-say]'), mO = await q('[data-wt="means"]').count();
      const wOk = rows.length === 15 && rows.every(([g, k, v]) => near(+v, Q.weighted[g][k], 1e-9));
      ok('(12c) scale words by site, ids in order (first drawn as a trace): pressed, the stacked shares first and no trace (also reopened), weighted (= NumPy, 1e-9), the same table placed; the weight line names the shares and no means; no table of means; the sentence says the answers are counted', I0.plots[0] === 'trace' && I.st.group === 'site' && I.st.value === 'q5' && I.plots[0] === 'stack' && !I.plots.includes('trace') && wOk && P && P.kind === 'stack' && P.table === o.table && /^final weight is read as a survey weight: the shares are weighted \(the counts’ percents and the stacked bars\)/.test(say) && !/means/.test(say) && m === 0 && /each answer counted in each site/.test(rd) && !/read in that order as 1 to/.test(rd) && O.plots[0] === 'stack' && sayO === say && mO === 0, { I0: I0.plots, I, rows: rows.slice(0, 3), P: P && { kind: P.kind, same: P.table === o.table }, say: say.slice(0, 200), m, rd: rd.slice(-200), O: O.plots, mO });
      await press('grp', false); }

    // ---------- honest look-alikes ----------
    for (const k of ['animal', 'lab']) { await open(SETS[k]); const S = await shown(); ok('a look-alike (' + k + '): none of this round’s offers', !S.some(x => /^(one|grp|lik)/.test(x)), S); }
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 28, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
