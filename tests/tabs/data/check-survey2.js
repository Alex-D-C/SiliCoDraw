// The Data workspace on survey tools' exports, round 18 (item 87, round 18; 2026-12-08). A step file for the checks' Playwright runner (shot.js),
// at the tester's screen size (W=1366 H=768), on a fresh figures folder and a fresh browser. The tables are made up: ref-survey2.json holds them
// (written into data/ here) and what pandas, NumPy and SciPy compute on them (make-ref-survey2.py). Real clicks where a person would click.
// What each step proves:
// - an export with three header rows (question codes, question texts, import codes) and eleven metadata columns: read with the codes as column
//   names and 80 answer rows; each question's text kept as its label; the header rows and the metadata said in plain lines; no tidy copy offered;
//   the metadata never a group or a value (the team is the group, the first statement the value); the statements on one scale are the first plot,
//   labeled by their own words; Kruskal–Wallis on the first statement by team = SciPy
// - its check-all questions: one written in one cell with commas, one written one column per option (1 or blank): the options and the count of
//   each = counted by the generator; "Plot the share choosing each": a bar per option, the percent of the respondents who answered = pandas, no
//   error bars or points, the counts in the legend text; "Back to the answers" restores the reading
// - its open-ended answers: said (answered, median words = Python), never a group or a category
// - its scale: Cronbach's alpha as written = NumPy; the item worded the other way flagged with its corrected item-total correlation = NumPy and
//   NOT flipped; "Flip it for the scale" (a logged step): alpha = NumPy with it flipped; "Add the scale score": each respondent's mean = NumPy
// - an export with two header rows (questions above, options and "Response" below, metadata blank there): named by option or question; the
//   check-all question's four columns kept together (the "Other (please specify)" column counts typed text as chosen) and plotted first,
//   the shares = pandas; a satisfaction scale in words read in its order; the open text said
// - a form export with full questions as names: the check-all question with comma-separated answers = counted; the grid "… [Statistics]" a Likert
//   battery labeled Statistics, Programming …; Kruskal–Wallis by role = SciPy; alpha = NumPy; the mostly empty comments column is open text, never
//   filled down by the tidy copy
// - eight items Q5_1 … Q5_8 on a 1–7 scale (one nobody answered 1 to): all eight read as items; two worded the other way flagged (= NumPy) and
//   flipped on request; alpha before and after = NumPy; the score = NumPy; Welch's t on the score by mode = SciPy
// - 0/1 columns uses_email … uses_video: a check-all question, the shares = pandas
// - tables that are not survey exports keep their reading: a lab table with status and duration columns, a plain table of question codes
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-survey2.json'), 'utf8'));
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const near = (a, b, rel) => a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, rel * Math.abs(b)));
  const r2 = x => Math.round(x * 100) / 100;
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { qualtrics: 'made-up-svq.csv', monkey: 'made-up-svm.csv', forms: 'made-up-svf.csv', scale8: 'made-up-sv8.csv', boxes01: 'made-up-svb.csv' };
  for (const k of Object.keys(SETS)) fs.writeFileSync(path.join(DATA, 'data', SETS[k]), R[k].csv);
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(600); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const props = kind => ev(kind => { const X = window.__sdtWorkspace, st = X.A().state, C = X.compute(X.W().set.T, st); return Object.assign({}, DEF.dplot, X.plotProps(st, C, kind || 'bar')); }, kind);
  const svy = k => q('[data-svy="' + k + '"]').first().textContent().catch(() => '');
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), O = X.testOffer(st, C), P = X.plotSuggest(st, C), a = C.results && C.results.all;
    return { st: JSON.parse(JSON.stringify({ shape: st.shape || '', group: st.group, value: st.value, multi: st.multi || null, roles: st.roles || null, svy: st.svy || null })), head: T.head, n: T.n, survey: T.survey ? JSON.parse(JSON.stringify(T.survey)) : null,
      offer: { main: O.main, kind: O.kind }, plots: P.best.map(b => b.k || b[0]), order: C.order, describe: (C.describe || []).map(d => d.mean), rows: a ? a.rows.map(r => ({ p: r.p })) : null, overall: a && a.overall ? { p: a.overall.p } : null,
      ana: C.T.head, anaRows: Array.from({ length: Math.min(C.T.n, 40) }, (_, i) => C.T.cols.map(c => c.raw[i])), tidy: !!document.querySelector('.sdt[data-tab="workspace"] [data-tidy]'),
      checks: JSON.parse(JSON.stringify(X.svyChecks(T))), meta: X.svyMeta(T), open: JSON.parse(JSON.stringify(X.svyOpen(T))), ord: JSON.parse(JSON.stringify(X.ordinalItems(T))), rd: (R => ({ meta: R.meta || [], open: R.open || [], checks: R.checks || [] }))(X.readRoles(T)) }; });
  const share = I => { const out = {}; const a = I.ana.indexOf('answer'), v = I.ana.findIndex(h => /respondents/.test(h)); for (const r of I.anaRows) out[r[a]] = +r[v]; return out; };
  const draw = o => ev(o => drawDplot(Object.assign({ id: 'chk', type: 'dplot', x: 0, y: 0, s: 1, r: 0 }, o)), o);
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- an export with three header rows ----------
    const Q = R.qualtrics;
    await open(SETS.qualtrics);
    { const I = await info(), head = await svy('head'), meta = await svy('meta');
      ok('three header rows (codes, texts, import codes): the codes are the columns, 80 answer rows, each text kept as its label; said in one line, no tidy copy offered', I.n === 80 && I.head.join() === Q.codes.join() && I.survey && I.survey.mode === 'codes' && I.survey.drop === 2 && Q.codes.every((c, j) => Q.texts[j] === c || I.survey.labels[c] === Q.texts[j]) && /row 1 holds the question codes .* row 2 each question’s full text \(kept as its label\), row 3 the tool’s import codes\. Neither row is an answer: the answers start on row 4\./.test(head) && !I.tidy, { n: I.n, head: I.head.slice(0, 4), survey: I.survey && I.survey.mode, said: head, tidy: I.tidy });
      ok('…the 11 metadata columns (dates, IP-like addresses, duration, response ID …): said, never a group or a value; the team (Q1) is the group, the first statement (Q2_1) the value', I.meta.join() === Q.meta.join() && /^11 columns describe each response, not its answers/.test(meta) && I.st.group === 'Q1' && I.st.value === 'Q2_1' && Q.meta.every(m => I.rd.meta.includes(m)) && I.st.roles.onePer === 'ResponseId', { meta: I.meta, said: meta, st: { g: I.st.group, v: I.st.value, onePer: I.st.roles.onePer } });
      ok('…the six statements are the first plot (diverging bars); the rank test is offered first (Kruskal–Wallis, 3 teams)', I.plots[0] === 'likert' && I.offer.main[0] === 'kruskal', { plots: I.plots, offer: I.offer });
      const o = await props('likert'), labs = [...new Set(o.table.split('\n').slice(1).map(l => l.split('\t')[0]))], want = Q.texts.slice(12, 18).map(t => t.split(' - ')[1]);
      ok('…the Likert plot names each statement by its own words (“My work is meaningful” …), not Q2_1 …', labs.length === 6 && want.every(w => labs.includes(w)) && /data-lk-bars="6x3"/.test(await draw(o)), { labs, want }); }
    await q('[data-do="calm-run"]').click(); await settle(700);
    { const I = await info(); ok('…Kruskal–Wallis on Q2_1 by team: p = SciPy', I.overall && near(I.overall.p, Q.kruskal.p, 1e-9), { got: I.overall, want: Q.kruskal }); }
    await shot('survey2-qualtrics');
    { const I = await info(), c3 = I.checks.find(c => c.id === 'Q3'), c4 = I.checks.find(c => c.id === 'Q4_1'), say3 = await q('[data-svy="check"][data-q="Q3"]').textContent(), say4 = await q('[data-svy="check"][data-q="Q4_1"]').textContent();
      ok('check-all in one cell (Q3, commas): its 4 options and how many chose each = counted; 74 of 80 answered; said with its question', c3 && c3.n === Q.q3.n && Q.q3.opts.every(o => (c3.opts.find(x => x.name === o) || {}).k === Q.q3.k[o]) && /^Q3 \(Which channels do you use to reach customers\? Select all that apply\.\): a check-all question \(4 options, in one cell; 74 of 80 respondents answered it\)\./.test(say3), { c3, say3 });
      ok('check-all one column per option (Q4_1 … Q4_5, 1 or blank): named by the labels’ options (Gym …), the counts = counted, 77 answered', c4 && c4.kind === 'mark' && c4.opts.join() === Q.q4.opts.join() && c4.k.join() === Q.q4.opts.map(o => Q.q4.k[o]).join() && c4.n === Q.q4.n && /^Q4 \(Which of these benefits do you use\?\): a check-all question \(5 options, one column each; 77 of 80/.test(say4), { c4, say4 }); }
    await q('[data-svy="check"][data-q="Q4_1"] [data-do="svy-multi"]').click(); await settle(800);
    { const I = await info(), got = share(I), o = await props('bar'), cap = (await q('[data-cap], .dw-cap').first().textContent().catch(() => '')) || '';
      ok('“Plot the share choosing each”: a bar per option, the percent of the 77 who answered = pandas (2 decimals), largest first; no test (said why)', I.st.shape === 'multi' && Q.q4.opts.every(k => near(got[k], r2(Q.q4.pct[k]), 1e-12)) && I.order[0] === 'Gym' && I.plots[0] === 'bar' && !I.offer.main.length, { got, want: Q.q4.pct, order: I.order, plots: I.plots });
      ok('…drawn without error bars, points or n under the bars; its legend text gives how many chose each', o.kind === 'bar' && o.err === 'none' && o.points === false && o.showN === false && o.ylabel === '% of respondents who chose it' && (await ev(() => { const X = window.__sdtWorkspace; return document.querySelector('.sdt[data-tab="workspace"]').innerText; })).includes('Chose it: Gym 54, Bike scheme 37, Counseling 19, Language classes 16, Childcare 14.'), { o: { kind: o.kind, err: o.err, points: o.points, showN: o.showN, ylabel: o.ylabel }, cap }); }
    await shot('survey2-checkall');
    await q('[data-do="svy-back"]').click(); await settle(800);
    { const I = await info(); ok('…“Back to the answers”: the reading before (Q1 and Q2_1, the Likert plot first) again', !I.st.shape && I.st.group === 'Q1' && I.st.value === 'Q2_1' && I.plots[0] === 'likert', I.st); }
    { const I = await info(), o6 = I.open.find(x => x.col === 'Q6'), say = await svy('open');
      ok('open-ended answers (Q6): answered and the median of words = Python; said, left out of plots and tests; never a group', o6 && o6.answered === Q.q6.answered && o6.medianWords === Q.q6.medianWords && o6.maxWords === Q.q6.maxWords && /^Q6 \(Is there anything else you would like to tell us\?\): open-ended answers \(55 of 80 answered; a median of 13 words, at most 22\): left out of plots and tests/.test(say) && I.rd.open.includes('Q6') && I.st.group !== 'Q6', { o6, say, rd: I.rd }); }
    { const say = await svy('scale'), a = +(await q('[data-svy="scale"]').getAttribute('data-alpha')), rv = await svy('rev'), r = Q.itemRest[3];
      ok('the scale Q2_1 … Q2_6: Cronbach’s alpha as written = NumPy, said with two decimals', near(a, Q.alphaRaw, 1e-12) && say.includes('Cronbach’s alpha ' + Q.alphaRaw.toFixed(2) + ' as written (78 rows with every answer)'), { a, want: Q.alphaRaw, say });
      ok('…Q2_4 runs against the others: flagged with its corrected item–total correlation (= NumPy), not flipped', rv.startsWith('Q2_4 runs against the other items (corrected item–total correlation −' + Math.abs(r).toFixed(2) + ')') && /Not flipped/.test(rv), { rv, r }); }
    await q('[data-do="svy-flip"]').click(); await settle(800);
    { const a = +(await q('[data-svy="scale"]').getAttribute('data-alpha')), I = await info(), R2 = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T; return X.svyRev(T, X.ordinalItems(T), X.A().state).items.map(x => x.r); }), log = await ev(() => window.__sdtWorkspace.logText());
      ok('“Flip it for the scale”: a setup step (s.svy.rev); alpha with Q2_4 flipped (6 − the answer) = NumPy, each item’s correlation = NumPy; the flag gone', near(a, Q.alphaFlip, 1e-12) && (I.st.svy.rev || []).join() === 'Q2_4' && R2.every((x, j) => near(x, Q.itemRestFlip[j], 1e-9)) && !(await q('[data-svy="rev"]').count()) && /Q2_4 flipped \(6 − the answer\), as you chose/.test(await svy('scale')), { a, want: Q.alphaFlip, R2, svy: I.st.svy, log: log.length }); }
    await q('[data-do="svy-score"]').click(); await settle(900);
    { const sc = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), c = C.T.cols.find(x => x.name === st.value); return { v: st.value, cols: st.cols, num: c ? c.num.map(v => isFinite(v) ? v : null) : [] }; });
      ok('“Add the scale score”: q2_score, the mean of the six items with Q2_4 flipped, per respondent = NumPy (blank where an answer is blank), then compared', sc.v === 'q2_score' && sc.num.length === 80 && sc.num.every((v, i) => Q.score[i] == null ? v == null : near(v, Q.score[i], 1e-12)), { v: sc.v, cols: sc.cols, first: sc.num.slice(0, 4), want: Q.score.slice(0, 4) }); }

    // ---------- an export with two header rows ----------
    const M = R.monkey;
    await open(SETS.monkey);
    { const I = await info(), c = I.checks[0], sat = await ev(() => ((window.__sdtWorkspace.W().set.T.cols.find(c => /satisfied/.test(c.name)) || {}).scale || []).join('|'));
      ok('two header rows (questions above, options below): 60 answer rows, columns named by option or question, said; no tidy copy offered', I.n === 60 && I.survey && I.survey.mode === 'two' && I.head.slice(5).join() === M.opts.concat(['Overall, how satisfied are you with the course?', 'What would you change?']).join() && /row 1 holds the questions, row 2 their options/.test(await svy('head')) && !I.tidy, { n: I.n, head: I.head, survey: I.survey && I.survey.mode, tidy: I.tidy });
      ok('…the check-all question’s four columns kept together (typed “Other” text counts as chosen) and shown first: the shares of the 45 who answered = pandas', c && c.cols.join() === M.opts.join() && c.n === M.n && I.st.shape === 'multi' && M.opts.every(k => near(share(I)[k], r2(M.pct[k]), 1e-12)), { c, got: share(I), want: M.pct });
      ok('…the metadata said (5 columns); the satisfaction answers read in their order (the words given); the open text said', I.meta.join() === M.meta.join() && I.open.map(o => o.col).join() === 'What would you change?' && /^5 columns describe each response/.test(await svy('meta')) && sat === M.satLevels.filter((l, j) => M.sat[j] > 0).join('|'), { meta: I.meta, open: I.open, sat }); }

    // ---------- a form export: full questions as names ----------
    const F = R.forms;
    await open(SETS.forms);
    { const I = await info(), c = I.checks.find(x => x.col), o = await props('likert'), labs = [...new Set(o.table.split('\n').slice(1).map(l => l.split('\t')[0]))];
      ok('a form export: the check-all question written “R, Python” = counted (45 answered), the Timestamp metadata, the comments open text (never filled down: no tidy copy)', c && c.n === F.n && F.opts.every(k => (c.opts.find(x => x.name === k) || {}).k === F.k[k]) && I.meta.join() === 'Timestamp' && I.open.length === 1 && !I.tidy, { c, meta: I.meta, open: I.open, tidy: I.tidy });
      ok('…the grid “How confident do you feel? [Statistics]” … is the Likert battery, labeled Statistics, Programming, Writing, Plotting; role the group', I.plots[0] === 'likert' && labs.length === 4 && F.short.every(s => labs.includes(s)) && I.st.group === 'What is your role?', { labs, plots: I.plots, g: I.st.group });
      const say = await svy('scale'), a = +(await q('[data-svy="scale"]').getAttribute('data-alpha'));
      ok('…its alpha (the answers as ranks 1–5) = NumPy, said with the question and the short labels', near(a, F.alpha, 1e-12) && say.startsWith('“How confident do you feel?” (Statistics, Programming, Writing, Plotting) (4 items on a 1–5 scale)'), { a, want: F.alpha, say }); }
    await q('[data-do="calm-run"]').click(); await settle(700);
    { const I = await info(); ok('…Kruskal–Wallis on [Statistics] by role: p = SciPy', I.offer.main[0] === 'kruskal' && I.overall && near(I.overall.p, F.kruskal.p, 1e-9), { got: I.overall, want: F.kruskal, offer: I.offer }); }
    { await ev(() => window.__sdtWorkspace.list()); await settle(400); await q('[data-n="' + SETS.forms + '"] button[data-do="open"]').click(); await settle(500);
      await q('[data-svy="check"] [data-do="svy-multi"]').first().click(); await settle(800);
      const I = await info(); ok('…“Plot the share choosing each” on the form’s check-all question: the shares = pandas', I.st.shape === 'multi' && F.opts.every(k => near(share(I)[k], r2(F.pct[k]), 1e-12)), { got: share(I), want: F.pct }); }

    // ---------- eight numbered items, two worded the other way ----------
    const S = R.scale8;
    await open(SETS.scale8);
    { const I = await info(), rv = await svy('rev'), a = +(await q('[data-svy="scale"]').getAttribute('data-alpha'));
      ok('Q5_1 … Q5_8 on a 1–7 scale: all eight are items (Q5_5, which nobody answered 1 to, too); alpha as written = NumPy', I.ord && I.ord.items.join() === S.items.join() && I.ord.lo === 1 && I.ord.hi === 7 && near(a, S.alphaRaw, 1e-12), { ord: I.ord, a, want: S.alphaRaw });
      ok('…Q5_3 and Q5_6 flagged (their corrected item–total correlations = NumPy), not flipped', rv.startsWith('Q5_3, Q5_6 run against the other items (corrected item–total correlation −' + Math.abs(S.itemRest[2]).toFixed(2) + ', −' + Math.abs(S.itemRest[5]).toFixed(2) + ')') && !I.st.svy, { rv }); }
    await q('[data-do="svy-flip"]').click(); await settle(800);
    { const a = +(await q('[data-svy="scale"]').getAttribute('data-alpha')), say = await svy('scale');
      ok('…flipped on request (8 − the answer): alpha = NumPy, said as chosen', near(a, S.alphaFlip, 1e-12) && /with Q5_3, Q5_6 flipped \(8 − the answer\), as you chose/.test(say), { a, want: S.alphaFlip, say }); }
    await q('[data-do="svy-score"]').click(); await settle(900);
    { const sc = await ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), c = C.T.cols.find(x => x.name === st.value); return { v: st.value, f: (st.cols || []).map(c => c.formula), num: c ? c.num : [] }; });
      ok('…“Add the scale score”: q5_score = (Q5_1 + Q5_2 + (8 - Q5_3) + … ) / 8 per respondent = NumPy', sc.v === 'q5_score' && sc.f[0] === '(Q5_1 + Q5_2 + (8 - Q5_3) + Q5_4 + Q5_5 + (8 - Q5_6) + Q5_7 + Q5_8) / 8' && sc.num.every((v, i) => near(v, S.score[i], 1e-12)), { sc: { v: sc.v, f: sc.f } }); }
    await q('[data-do="calm-run"]').click(); await settle(700);
    { const I = await info(); ok('…the score compared by mode: the test offered first runs, p = SciPy (Welch’s t on the score)', I.offer.main[0] === 'welch' && I.rows && near(I.rows[0].p, S.welch.p, 1e-9), { offer: I.offer, got: I.rows, want: S.welch }); }
    await q('[data-do="svy-unflip"]').click(); await settle(800);
    { const a = +(await q('[data-svy="scale"]').getAttribute('data-alpha')); ok('…“Use the answers as written” brings back alpha as written and the flag', near(a, S.alphaRaw, 1e-12) && (await q('[data-svy="rev"]').count()) === 1, { a }); }

    // ---------- 0/1 per option ----------
    const B = R.boxes01;
    await open(SETS.boxes01);
    { const I = await info(), c = I.checks[0], say = await q('[data-svy="check"]').first().textContent();
      ok('uses_email … uses_video (0 / 1): a check-all question, read first; the shares of the 68 who answered = pandas; options named email, phone, chat, video', c && c.kind === '01' && c.n === B.n && c.opts.join() === 'email,phone,chat,video' && I.st.shape === 'multi' && B.opts.map((o, j) => near(share(I)[c.opts[j]], r2(B.pct[o]), 1e-12)).every(Boolean) && /^uses_email … uses_video: a check-all question/.test(say), { c, got: share(I), say }); }

    // ---------- not a survey export ----------
    { const X = await ev(() => { const S = window.__sdtWorkspace, D = { dtParse };
        const lab = 'animal,status,duration,group\n' + Array.from({ length: 12 }, (_, i) => 'm' + i + ',' + (i % 2) + ',' + (10 + i) + ',' + (i % 3 ? 'a' : 'b')).join('\n') + '\n';
        const qs = 'Q1,Q2,Q3,Q4\n' + Array.from({ length: 10 }, (_, i) => [1 + i % 5, 1 + (i * 3) % 5, 1 + (i * 2) % 5, 1 + (i + 2) % 5].join(',')).join('\n') + '\n';
        const P1 = D.dtParse(lab), T1 = S.tableOf(P1), P2 = D.dtParse(qs), T2 = S.tableOf(P2);
        return { meta1: S.svyMeta(T1), head1: !!S.svyHead(P1.rows), n2: T2.n, head2: !!S.svyHead(P2.rows), ord2: (S.ordinalItems(T2) || {}).items }; });
      ok('not survey exports: a lab table’s status and duration are not metadata; a table of Q1 … Q4 answers keeps its first row of answers', X.meta1.length === 0 && !X.head1 && X.n2 === 10 && !X.head2 && (X.ord2 || []).length === 4, X); }
  } catch (e) { ok('the run', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.map(s => s.name) };
};
