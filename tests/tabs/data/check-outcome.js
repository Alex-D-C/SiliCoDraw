// What the Data workspace reads as a data set's outcome (item 70, 2026-12-01). A step file for the checks' Playwright runner (shot.js), at the
// tester's screen size (W=1366 H=768), on a fresh figures folder: it writes its own made-up data sets into data/ first. All data is made up.
// Real clicks. Every number shown is compared with ref-outcome.json (SciPy 1.18.1 / NumPy, made by make-ref-outcome.py), as the workspace
// prints it (4 significant digits; p to 2). What each step proves, per shape:
// - counts per day and design (signups out of sessions, a derived rate, revenue): the outcome is a share from counts, said with why; the rows
//   are not the units, so no test on them is offered (only under Other tests, labeled); Counts shows the pooled table (chi-square, Fisher, the
//   shares, the risk difference, the relative risk, the odds ratio) and says that pooling ignores the days; the time course is suggested;
//   "Compare … in pairs" sets the date as the unit and the paired t test on the 40 day pairs = SciPy
// - randomized by clinic with baseline and follow-up: "The clinics, not the patients, were assigned: 5 clinics per arm"; patient-level tests
//   are pseudo-replication; "Add the change … and compare it" makes the computed column and Welch on the clinic means of the change = SciPy
// - answers on a 1–5 scale in 3 areas and 4 age bands: the group asked between two columns; ordinal (rank tests first), several outcomes
//   (Holm), Cronbach's alpha = NumPy; the share of each answer per area in Counts, answers 1 to 5 in order; Kruskal–Wallis = SciPy
// - time to event with age and stage: the time is followup_months, not the age; age and stage named as properties the log-rank test does
//   not adjust for; the log-rank p = SciPy; "Survival curves by stage" groups by stage
// - the weekly shape (participants over 12 weeks): the reading as before, with the outcome and why
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const A = () => ev(() => window.__sdtWorkspace.A());
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-outcome.json'), 'utf8'));
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const SETS = { trials: 'made-up-trials.csv', cluster: 'made-up-cluster.csv', likert: 'made-up-likert.csv', tte: 'made-up-tte.csv', weekly: 'made-up-weekly.csv' };
  const SRC = { trials: 'fixture-trials-made-up.csv', cluster: 'fixture-cluster-made-up.csv', likert: 'fixture-likert-made-up.csv', tte: 'fixture-tte-made-up.csv', weekly: 'fixture-weekly-made-up.csv' };
  for (const k of Object.keys(SETS)) fs.copyFileSync(path.join(__dirname, SRC[k]), path.join(DATA, 'data', SETS[k]));
  const N = v => Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : String(+v.toPrecision(4));
  const P = p => p < 1e-4 ? 'p < 0.0001' : 'p = ' + (p >= 0.9995 ? '1.0' : p.toPrecision(2)), Pc = p => P(p).replace(/^p (= )?/, '');
  const PCT = v => (Math.round(v * 1000) / 10).toFixed(1) + '%', CI = c => ' (95% CI ' + N(c[0]) + ' to ' + N(c[1]) + ')';
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const txt = async s => (await q(s).count()) ? (await q(s).first().textContent()) : '';
  const note = k => txt('[data-pan="groups"] [data-outcome-note="' + k + '"]');
  const show = async test => { await q('[data-pan="tests"] select[aria-label="Test"]').selectOption(test); await settle(300); await q('[data-pan="tests"] button[data-do="show"]').click(); await page.waitForSelector('.dw [data-res]'); await settle(400); };
  const pCell = async () => (await q('[data-pan="tests"] [data-res] tbody tr').first().locator('td').allTextContents())[2];
  const resRow = async stat => (await q('[data-counts-res] tr[data-stat="' + stat + '"] td').allTextContents());
  try {
    await page.evaluate(() => { try { localStorage.setItem('fig.tab.workspace.view', 'all'); } catch (e) { /* none */ } });   // (item 87, round 3) these steps are on All options; check-calm.js covers the guided view
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- counts per day and design ----------
    const E = REF.trials;
    await open(SETS.trials);
    ok('counts per day and design: the outcome is the share of sessions with signups, and the reading says why', (await txt('[data-pan="groups"] [data-outcome-text]')) === 'Outcome: the share of sessions with signups (signups out of sessions, in each design), because signups is never more than sessions on any row and signup_rate is signups / sessions on every row (a rate worked out from them).', await txt('[data-pan="groups"] [data-outcome-text]'));
    ok('…the rows are not the units; first the pooled table, which ignores the days; the days pair the designs (40 pairs); revenue_eur a second outcome',
      /^Each row is one day of one design: the rows are not the units\. First: the pooled table under Counts .*Pooling adds up the 40 days, so it ignores how much the rate varies from day to day\.$/.test(await note('pooled')) && /comparing the signup_rate in pairs \(paired t or Wilcoxon test on the 40 days\) is the alternative/.test(await note('pairs')) && /^revenue_eur is a second outcome/.test(await note('second')), [await note('pooled'), await note('pairs'), await note('second')]);
    const opts = await q('[data-pan="tests"] select[aria-label="Test"] option').allTextContents();
    ok('no test on the rows is offered as if each row were one unit: the list is empty and says why; they wait under Other tests, labeled', opts.join('|') === 'choose a test…' && /^Each row is one day of one design, so a test here would count every row as one independent unit\./.test(await txt('[data-pan="tests"] [data-why="missing-test"]')) && (await txt('[data-pan="tests"] [data-other="tests"] summary')) === 'Other tests (treat each of the 80 rows as one independent unit)', { opts, other: await txt('[data-pan="tests"] [data-other="tests"] summary') });
    ok('the rate over date per design (time course) is the suggested plot', /Suggested: time course/.test(await q('[data-pan="plot"]').innerText()));
    ok('Counts reads signups out of sessions and says that pooling ignores the days', (await txt('[data-counts-read]')) === 'Read as counts: design with signups out of sessions on every row, added up within each design.' && /^The counts of 40 values of date are added up within each design: pooling ignores how much the rate varies from one day to the next\./.test(await txt('[data-warn="counts-days"]')), [await txt('[data-counts-read]'), await txt('[data-warn="counts-days"]')]);
    const tb = await q('[data-xt] tbody tr[data-g="new"] td').allTextContents(), tn = E.table[1], sn = tn[0] + tn[1];
    ok('…the pooled table: signups and sessions without signups per design (new: ' + tn.join(', ') + ')', tb.join('|') === ['new', tn[0].toLocaleString('en-US') + ' (' + PCT(tn[0] / sn) + ')', tn[1].toLocaleString('en-US') + ' (' + PCT(tn[1] / sn) + ')', sn.toLocaleString('en-US')].join('|'), tb);
    await q('button[data-do="counts-show"]').click(); await page.waitForSelector('.dw [data-counts-res]'); await settle(300);
    const chi = await resRow('chi-square'), fi = await resRow('fisher’s'), sh = await resRow('share'), rd = await resRow('risk'), rr = await resRow('relative'), orr = await resRow('odds');
    ok('…chi-square (no Yates), Fisher, the shares, the risk difference, the relative risk and the odds ratio with their intervals = SciPy',
      chi[1] === 'χ²(1) = ' + N(E.chi2) + ', ' + P(E.chi2p) && fi[1] === P(E.fisher) && sh[1] === PCT(E.risk[0]) + ' → ' + PCT(E.risk[1]) && rd[1] === '+' + N(E.rd * 100) + ' percentage points' && rr[1] === N(E.rr[0]) + CI(E.rr.slice(1)) && orr[1] === N(E.or[0]) + CI(E.or.slice(1)), { chi, fi, sh, rd, rr, orr });
    await q('[data-pan="groups"] button[data-do="outcome-pairs"]').click(); await settle(800);
    const st1 = (await A()).state;
    ok('“Compare the signup_rate in pairs, by date”: the date is the unit, the paired tests come first', st1.subject === 'date' && st1.value === 'signup_rate' && (await q('[data-pan="tests"] select[aria-label="Test"] option').nth(1).getAttribute('value')) === 'paired' && /^40 days, each measured old and new; 80 rows\.$/.test(await txt('[data-pan="groups"] .dw-read-s')), { s: st1.subject, v: st1.value, read: await txt('[data-pan="groups"] .dw-read-s') });
    await show('paired');
    ok('…the paired t test on the 40 day pairs = scipy.stats.ttest_rel (' + P(E.paired_p) + ')', (await pCell()) === Pc(E.paired_p), await pCell());
    ok('…the reading says what is compared now, and offers the way back', /^Compared here: the rate of each design on the same day, in pairs \(n = 40 days\)\./.test(await note('paired')) && (await q('[data-pan="groups"] button[data-do="outcome-pooled"]').count()) === 1, await note('paired'));
    await shot('outcome-trials');

    // ---------- randomized by clinic ----------
    const K = REF.cluster;
    await open(SETS.cluster);
    ok('randomized by clinic: “The clinics, not the patients, were assigned: 5 clinics per arm”; the first test is on the clinic means; mixed models are not in SiliCoDraw', /^The clinics, not the patients, were assigned: 5 clinics per arm \(randomized by clinic\), so n is the number of clinics\. First: compare the clinic means \(the tests under Tests, n = 10 clinics\)\. A test on the 114 patients \(Other tests\) treats them as independent: pseudo-replication, with p values that are too small\. Mixed models are not in SiliCoDraw\.$/.test(await note('cluster')), await note('cluster'));
    ok('…the outcome is the follow-up adjusted for the baseline, or the change; missing follow-ups per arm said to differ', /^Outcome: score_followup, measured after score_baseline: the change \(score_followup − score_baseline\) per patient, then per clinic, or score_followup adjusted for score_baseline, because/.test(await txt('[data-pan="groups"] [data-outcome-text]')) && /5 of 60 in control, 1 of 60 in intervention: not the same share in each group/.test(await note('dropout')) && (await note('ancova')) === 'Adjusting for the baseline (ANCOVA) is not in SiliCoDraw; the change is.', [await txt('[data-pan="groups"] [data-outcome-text]'), await note('dropout')]);
    ok('…a test on the patients waits under Other tests, called pseudo-replication', /pseudo-replication\)$/.test(await txt('[data-pan="tests"] [data-other="tests"] summary')), await txt('[data-pan="tests"] [data-other="tests"] summary'));
    await q('[data-pan="groups"] button[data-do="outcome-change"]').click(); await settle(900);
    const st2 = (await A()).state;
    ok('“Add the change … and compare it”: a computed column change = score_followup - score_baseline, now the value', (st2.cols || []).some(c => c.name === 'change' && c.formula === 'score_followup - score_baseline') && st2.value === 'change' && /Compared now: the change, change\.$/.test(await txt('[data-pan="groups"] [data-outcome-text]')), { cols: st2.cols, v: st2.value });
    await show('welch');
    ok('…Welch’s t test on each clinic’s mean change = scipy.stats.ttest_ind(equal_var=False) on the clinic means (' + P(K.welchChange.p) + ')', (await pCell()) === Pc(K.welchChange.p) && /on each clinic’s mean/.test(await txt('[data-pan="tests"] [data-res] caption')), [await pCell(), await txt('[data-pan="tests"] [data-res] caption')]);

    // ---------- answers on a 1–5 scale ----------
    const L = REF.likert;
    await open(SETS.likert);
    ok('answers on a scale: the group is asked between area and age_band', /Is area or age_band the group\?/.test(await txt('[data-pan="groups"] [data-ask="group"]')), await txt('[data-pan="groups"] [data-ask="group"]'));
    ok('…4 ordinal answers, several outcomes (Holm), age_band a property; Cronbach’s alpha = NumPy (' + N(L.alpha) + '), with the experimental note',
      /^Outcome: 4 answers on a 1–5 scale \(i1_clarity, i2_speed, i3_price and i4_trust\), because these columns hold whole numbers from 1 to 5 only\./.test(await txt('[data-pan="groups"] [data-outcome-text]')) && /Kruskal–Wallis with Dunn’s test and Holm/.test(await note('ordinal')) && /4 tests: correct across them \(Holm\)/.test(await note('several')) && (await note('alpha')) === 'Cronbach’s alpha of the 4 answers: ' + N(L.alpha) + ' (150 rows with every answer): how consistently they measure one thing.' && /^age_band is a property of each person/.test(await note('props')) && (await q('[data-pan="groups"] [data-outcome] .sdt-stats').count()) === 1,
      [await note('alpha'), await note('props')]);
    ok('…the rank test is listed first, and why', (await q('[data-pan="tests"] select[aria-label="Test"] option').nth(1).getAttribute('value')) === 'kruskal' && /holds answers on a 1–5 scale \(ordinal\)/.test(await txt('[data-pan="tests"] [data-why="ordinal"]')));
    await show('kruskal');
    ok('…Kruskal–Wallis on i1_clarity by area = scipy.stats.kruskal (' + P(L.kruskal_i1_area.p) + ')', (await txt('[data-pan="tests"] [data-overall]')).includes(P(L.kruskal_i1_area.p)), await txt('[data-pan="tests"] [data-overall]'));
    await q('[data-pan="groups"] button[data-do="outcome-share"]').click(); await settle(800);
    ok('“Share of each answer …”: Counts shows each answer per area, 1 to 5 in order (the stacked bars below)', (await q('[data-xt] thead th').allTextContents()).join('|') === 'area|1|2|3|4|5|total' && (await q('[data-relplot="stack"]').count()) === 1, await q('[data-xt] thead th').allTextContents());

    // ---------- time to event ----------
    const S = REF.tte;
    await open(SETS.tte);
    ok('time to event: the time is followup_months, not age_years', /^120 survival times \(followup_months\) in 2 groups/.test(await txt('[data-pan="groups"] .dw-read-s')), await txt('[data-pan="groups"] .dw-read-s'));
    ok('…age_years and stage are properties the log-rank test does not adjust for', (await note('props')) === 'age_years and stage are properties of each case: the log-rank test does not adjust for them. A stratified log-rank test and a Cox model that adjusts for them are not in SiliCoDraw.', await note('props'));
    await show('logrank');
    ok('…the log-rank test by arm = scipy.stats.logrank (' + P(S.logrank_p) + ')', (await q('[data-pan="tests"] [data-res]').innerText()).includes(Pc(S.logrank_p)), await q('[data-pan="tests"] [data-res]').innerText());
    await q('[data-pan="groups"] button[data-do="outcome-by-stage"]').click(); await settle(800);
    ok('“Survival curves by stage”: grouped by stage (4 groups), still survival curves', (await A()).state.group === 'stage' && /^120 survival times \(followup_months\) in 4 groups/.test(await txt('[data-pan="groups"] .dw-read-s')) && /Suggested: survival curves/.test(await q('[data-pan="plot"]').innerText()), await txt('[data-pan="groups"] .dw-read-s'));

    // ---------- the weekly shape ----------
    await open(SETS.weekly);
    ok('the weekly shape: the reading as before, with the outcome and why; age a property of each participant', (await txt('[data-pan="groups"] .dw-read-s')) === '12 weekly measurements (week 1–12) of 120 participants in 2 groups (control 60, treated 60); 1,440 rows; age is a property of each participant; date is kept as a calendar date.' && (await txt('[data-pan="groups"] [data-outcome-text]')) === 'Outcome: outcome_score, because it is the column of numbers that changes within each participant.' && /^age is a property of each participant/.test(await note('props')), [await txt('[data-pan="groups"] .dw-read-s'), await txt('[data-pan="groups"] [data-outcome-text]')]);
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 22, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
