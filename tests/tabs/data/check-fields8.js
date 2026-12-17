// The Data workspace on tables from many fields (round datalab14, 2026-12-15; rule: fewer offers, all true). A step file for the checks'
// Playwright runner (shot.js), at W=1366 H=768, on a fresh figures folder. Every table is made up and written into data/ here. Each step opens
// the data set as a person would (the list's Open button) and reads what the tab shows; an offer is pressed with its own button.
// What each step proves (each fails on the program before this round, except the ones marked "kept", which guard what must not change):
// - a stacked area is a sum: never of rates per 100,000, of prices (Open, High, Low, Close) or of a quarterly column blank in two months of
//   three; the reason is said under "not offered"; shares that make up 100 every year are still stacked (kept)
// - survey answers coded 98 and 99 on a rating nobody answered below 2: "answers off the scale set apart" offered, and pressed sets them apart
// - a check-all question written "Question - Option" in the headers (0 and 1): read as one question, each option by its own name
// - items marked "(R)" are read as reversed: alpha is worked out with them flipped (as items ending in _r already were)
// - a prevalence with LCL and UCL columns: estimates with their intervals (the forest plot)
// - counts by grade (A to F) and class: never one subject measured under each class; four sensors every ten minutes: the clock times are no
//   subjects
// - replicates in columns (Condition, rep1 … rep4; Concentration, Absorbance rep 1 … rep 3): never read as groups; a long copy offered, and
//   pressed it writes a new data set (Condition, value, replicate) that opens and reads Condition as the groups; this file does not change
// - colony counts in colonies_rep1 … rep3 are no answers on a scale (no Likert bars)
// - weighted counts (the Total's header says weighted), each cell and the Total rounded: "a count table with its margins" offered, the gap said
//   with its cause; the same counts 1 off with no word of weights: none (kept, datalab13's K2)
// - subjects measured on Day 1, Day 2, Day 3: still one subject under each condition (kept)
// Version 2 (the same day, after the review; the steps marked "v2" fail on version 1, the ones marked "control" guard a true reading):
// - parts named with parentheses (Revenue (Europe) …), tickets Open and Closed, patients by risk Low, Medium, High: the stacked area offered
//   (controls); a stacked area picked by hand where it is not suggested is drawn, its reason shown on the panel and in the caption (v2)
// - Control_rep1 … beside Treated_rep1 …: groups with replicates, the long copy with a group column (v2); Trial1 … Trial3 of a material (v2);
//   3,000 rows of replicates read like a small table (v2)
// - one-hot dummies (Sex - Male, Sex - Female): one question with one answer per row, not a check-all question (v2)
// - Class, Pre, Post with one row per classroom: still paired (control; v1 kept it too)
// - rates by region with their intervals: N rows, never "studies" pooled (v2); a Total row that is the sum of the others: no repeated measures,
//   said, and left out on request (v2); weighted counts: the test said approximate (v2); "Q6(R)" without a space read as reversed (v2);
//   counts 1 off under a note on weighted mean scores: no weighted allowance (v2)
// Version 3 (the same day, after the review of version 2; "v3" steps fail on version 2):
// - Wind (N), Wind (S), Wind (W): single letters are names of parts, not units: the stacked area offered (v3)
// - Date, Bid, Ask and Date, Open, Close, Volume: two ends of one quote, or a price beside its volume: never stacked (v3)
// - Control_rep1 … Control_mean, Treated_rep1 … Treated_mean: the means are summaries, left out of the keys and the long copy, and said (v3)
// - Mouse ID with Trial 1 … Trial 3 (one row per mouse): each mouse measured in three trials (paired), no replicates (v3); Trial1 … of a
//   material with two specimens each (the name repeats): still replicates
// - Category by Q1 … Q4: sales per category over the year, never one category measured under four conditions (v3)
// - a Total row named All that equals the other rows within rounding, beside a first row also named All: said "within rounding", and Leave
//   All out leaves out that one row only (v3); weighted counts: the test said approximate in plain words (v3)
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : got }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  fs.mkdirSync(path.join(DATA, 'data'), { recursive: true });
  const yrs = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const L = {
    rates: 'Year,"Women (per 100,000)","Men (per 100,000)"\n' + yrs(2008, 2023).map((y, i) => y + ',' + (40 + (i * 7) % 9 * 0.8).toFixed(1) + ',' + (52 + (i * 5) % 7 * 0.9).toFixed(1)).join('\n'),
    prices: 'Date,Open,High,Low,Close\n' + Array.from({ length: 20 }, (_, i) => { const o = 50 + (i * 13) % 7, c = 50 + ((i + 1) * 13) % 7; return '2024-03-' + String(i + 1).padStart(2, '0') + ',' + o.toFixed(2) + ',' + (Math.max(o, c) + 0.8).toFixed(2) + ',' + (Math.min(o, c) - 0.6).toFixed(2) + ',' + c.toFixed(2); }).join('\n'),
    mixed: 'month,orders (units),gdp_quarterly ($bn)\n' + Array.from({ length: 24 }, (_, i) => (2021 + Math.floor(i / 12)) + '-' + String(i % 12 + 1).padStart(2, '0') + ',' + (300 + i * 4 + (i * 7) % 11) + ',' + ((i % 12 + 1) % 3 === 0 ? (520 + i * 2).toFixed(1) : '')).join('\n'),
    shares: 'Year,Online (%),Stores (%),Wholesale (%)\n' + yrs(2012, 2023).map((y, i) => { const a = 20 + i * 1.5, b = 50 - i; return y + ',' + a.toFixed(1) + ',' + b.toFixed(1) + ',' + (100 - a - b).toFixed(1); }).join('\n'),
    codes: 'respondent,group,q12_rating\n' + Array.from({ length: 120 }, (_, i) => (i + 1) + ',' + (i % 2 ? 'A' : 'B') + ',' + (i % 17 === 5 ? 98 : i % 23 === 7 ? 99 : 2 + (i * 7) % 9)).join('\n'),
    multi: 'ResponseId,gender,Where do you get news? - Newspaper,Where do you get news? - Radio,Where do you get news? - Television,Where do you get news? - Podcasts\n' + Array.from({ length: 60 }, (_, i) => 'R_' + (500 + i) + ',' + ['Woman', 'Man', 'Other'][i % 3] + ',' + [i % 2, (i >> 1) % 2, (i % 3 === 0) ? 1 : 0, (i % 5 === 0) ? 1 : 0].join(',')).join('\n'),
    rev: 'id,' + ['Q1', 'Q2', 'Q3 (R)', 'Q4', 'Q5', 'Q6(R)'].join(',') + '\n' + Array.from({ length: 80 }, (_, i) => { const t = 1 + (i * 7) % 5, j = k => Math.max(1, Math.min(5, t + ((i * (k + 3)) % 3) - 1)); return (i + 1) + ',' + [j(0), j(1), 6 - j(2), j(3), j(4), 6 - j(5)].join(','); }).join('\n'),
    forest: 'Subgroup,n,Prevalence (%),LCL,UCL\nOverall,1800,12.4,10.9,13.9\nWomen,950,11.2,9.3,13.1\nMen,850,13.7,11.4,16.0\nAge under 50,1000,9.8,8.0,11.6\nAge 50 and over,800,15.6,13.1,18.1',
    grades: 'Grade,Class A,Class B,Class C,Class D\nA,0,7,2,11\nB,5,0,0,4\nC,9,6,8,3\nD,4,10,5,2\nF,1,2,3,0',
    sensors: 'time,T1 (degC),T2 (degC),T3 (degC),T4 (degC)\n' + Array.from({ length: 36 }, (_, i) => { const h = 8 + Math.floor(i / 6), m = (i % 6) * 10, b = 20 + 5 * Math.sin(i / 8); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ',' + [0, 0.5, 1, 1.5].map(k => (b + k + ((i * (k * 2 + 3)) % 5) * 0.05).toFixed(1)).join(','); }).join('\n'),
    reps: 'Condition,rep1,rep2,rep3,rep4\nControl,10.21,9.87,10.54,10.02\nDrug A,13.12,12.76,13.48,12.95\nDrug B,15.96,16.31,15.48,16.07',
    calib: 'Load (N),Strain gauge (mV) rep 1,Strain gauge (mV) rep 2,Strain gauge (mV) rep 3\n' + [0, 1, 2, 5, 10, 20, 50].map((c, i) => c + ',' + [0, 1, 2].map(k => (0.02 + 0.8 * c + ((i + k) % 3 - 1) * 0.03).toFixed(3)).join(',')).join('\n'),
    colonies: 'subject,colonies_rep1,colonies_rep2,colonies_rep3\n' + Array.from({ length: 30 }, (_, i) => (i + 1) + ',' + [1 + (i * 3) % 7, 1 + (i * 5) % 6, 1 + (i * 2) % 5].join(',')).join('\n'),
    wtd: 'Answer,Urban,Rural,Remote,Total (weighted)\nYes,194,212,348,754\nNo,113,229,359,701\nNot sure,88,304,202,594\nTotal,396,745,909,2049',
    off1: 'Answer,18-34,35-54,55+,Total\nYes,120,98,143,361\nNo,88,130,77,295\nNot sure,40,51,62,153\nTotal,249,279,282,810',
    region: 'Year,Revenue (Europe),Revenue (Asia),Revenue (Americas)\n' + yrs(2010, 2021).map((y, i) => y + ',' + (100 + i * 5) + ',' + (80 + i * 7) + ',' + (120 + i * 3)).join('\n'),
    tickets: 'Month,Open,Closed\n' + Array.from({ length: 12 }, (_, i) => '2024-' + String(i + 1).padStart(2, '0') + ',' + (10 + i) + ',' + (30 + 2 * i)).join('\n'),
    risk: 'Year,Low,Medium,High\n' + yrs(2012, 2023).map((y, i) => y + ',' + (50 + i) + ',' + (30 + i % 3) + ',' + (10 + i % 4)).join('\n'),
    twostem: 'Gene,Control_rep1,Control_rep2,Control_rep3,Treated_rep1,Treated_rep2,Treated_rep3\n' + Array.from({ length: 8 }, (_, i) => 'gene' + (i + 1) + ',' + [0, 1, 2].map(k => (5 + i + k * 0.1).toFixed(2)).join(',') + ',' + [0, 1, 2].map(k => (7 + i + k * 0.1).toFixed(2)).join(',')).join('\n'),
    trials: 'Material,Trial1,Trial2,Trial3\nSteel,251.2,249.8,250.6\nSteel,248.9,250.3,249.5\nAluminum,180.4,182.1,181.0\nAluminum,181.7,180.9,182.4\nBrass,210.7,209.9,211.3\nBrass,209.2,211.0,210.1',
    big: 'Sample,rep1,rep2,rep3\n' + Array.from({ length: 3000 }, (_, i) => 'S' + (i + 1) + ',' + [1, 2, 3].map(k => (10 + ((i * 7 + k * 13) % 100) / 100).toFixed(3)).join(',')).join('\n'),
    onehot: 'id,Sex - Male,Sex - Female,Satisfaction\n' + Array.from({ length: 60 }, (_, i) => (i + 1) + ',' + (i % 2) + ',' + (1 - i % 2) + ',' + (1 + i % 5)).join('\n'),
    classpp: 'Class,Pre,Post\n' + 'ABCDEFGHIJ'.split('').map((c, i) => '7' + c + ',' + (60 + (i * 3) % 10).toFixed(1) + ',' + (66 + (i * 7) % 10).toFixed(1)).join('\n'),
    wmean: 'Answer,Urban,Rural,Remote,Total\nYes,194,212,348,754\nNo,113,229,359,701\nNot sure,88,304,202,594\nTotal,396,745,909,2049\nNote: weighted mean scores are in the appendix,,,,',
    forreg: 'Region,"Rate per 100,000",Lower 95% CI,Upper 95% CI\nNorth,41.2,38.0,44.6\nSouth,52.3,48.1,56.7\nEast,37.9,34.2,41.8\nWest,45.0,41.3,48.9',
    segtot: 'Segment,Q1,Q2,Q3,Q4\nRetail,120,130,125,140\nWholesale,80,85,90,95\nOnline,40,55,70,90\nTotal,240,270,285,325',
    wind: 'Year,Wind (N),Wind (S),Wind (W)\n' + yrs(2010, 2021).map((y, i) => y + ',' + (60 + i) + ',' + (40 + (i * 3) % 7) + ',' + (25 + i % 4)).join('\n'),
    bidask: 'Date,Bid,Ask\n' + Array.from({ length: 15 }, (_, i) => '2024-05-' + String(i + 1).padStart(2, '0') + ',' + (101 + i * 0.3).toFixed(2) + ',' + (101.2 + i * 0.3).toFixed(2)).join('\n'),
    ocv: 'Date,Open,Close,Volume\n' + Array.from({ length: 15 }, (_, i) => '2024-05-' + String(i + 1).padStart(2, '0') + ',' + (50 + i % 4).toFixed(2) + ',' + (50.5 + (i + 1) % 4).toFixed(2) + ',' + (12000 + i * 350)).join('\n'),
    gmeans: 'Gene,Control_rep1,Control_rep2,Control_rep3,Control_mean,Treated_rep1,Treated_rep2,Treated_rep3,Treated_mean\n' + Array.from({ length: 8 }, (_, i) => { const c = [0, 1, 2].map(k => 5 + i + k * 0.1), t = [0, 1, 2].map(k => 7 + i + k * 0.2), m = a => (a.reduce((x, y) => x + y, 0) / 3).toFixed(2); return 'gene' + (i + 1) + ',' + c.map(x => x.toFixed(2)).join(',') + ',' + m(c) + ',' + t.map(x => x.toFixed(2)).join(',') + ',' + m(t); }).join('\n'),
    mouse: 'Mouse ID,Trial 1,Trial 2,Trial 3\n' + Array.from({ length: 12 }, (_, i) => 'M' + String(i + 1).padStart(2, '0') + ',' + [0, 1, 2].map(k => (40 - 6 * k + (i * (k + 5)) % 7).toFixed(1)).join(',')).join('\n'),
    catq: 'Category,Q1,Q2,Q3,Q4\nBooks,210,190,240,320\nMusic,120,135,128,160\nGames,300,280,310,450\nToys,90,85,110,260\nGarden,60,140,150,70',
    segall: 'Segment,Q1,Q2\nAll,1.2,2.3\nRetail,4.6,5.1\nOnline,3.3,1.8\nOther,0.9,2.4\nAll,10.1,11.5',
    days: 'subject,Day 1,Day 2,Day 3\n' + Array.from({ length: 16 }, (_, i) => 'S' + String(i + 1).padStart(2, '0') + ',' + [0, 3, 6].map(k => (50 + k + (i * (k + 7)) % 9).toFixed(1)).join(',')).join('\n')
  };
  const SETS = {}; for (const k of Object.keys(L)) { SETS[k] = 'made-up-f8-' + k + '.csv'; fs.writeFileSync(path.join(DATA, 'data', SETS[k]), L[k] + '\n'); }
  page.setDefaultTimeout(10000);
  const open = async name => { await ev(() => window.__sdtWorkspace.list()); await settle(500); await q('[data-n="' + name + '"] button[data-do="open"]').click(); await page.waitForSelector('.dw[data-set="' + name + '"]', { timeout: 10000 }); await settle(500); };
  const view = v => ev(v => { try { if (v) localStorage.setItem('fig.tab.workspace.view', v); else localStorage.removeItem('fig.tab.workspace.view'); } catch (e) { /* none */ } }, v);
  const info = () => ev(() => { const X = window.__sdtWorkspace, st = X.A().state, T = X.W().set.T, C = X.compute(T, st), P = X.plotSuggest(st, C);
    let rd = ''; try { rd = X.readingText(st, C); } catch (e) { rd = ''; }
    return { st: { shape: st.shape || '', group: st.group, value: st.value, subject: st.subject || '' }, plots: P.best.map(b => b.k), other: (P.other || []).map(b => b.k + ': ' + b.why), n: T.n, name: X.W().name, reading: String(rd || '') }; });
  const shown = () => ev(() => [...document.querySelectorAll('.sdt[data-tab="workspace"] [data-ask="dl"] [data-dl]')].map(e => e.getAttribute('data-dl') + (e.getAttribute('data-dl-on') === '1' ? ':on' : '')));
  const press = async (k, on = true) => { const B = q('[data-do="' + (on ? 'dl-on-' : 'dl-off-') + k + '"]'); if (!await B.count()) return; await B.first().click(); await settle(700); };   // no button: the step after says so
  const text = sel => ev(sel => { const e = document.querySelector('.sdt[data-tab="workspace"] ' + sel); return e ? e.textContent : ''; }, sel);
  const noArea = (I, re) => !I.plots.includes('area') && I.other.some(x => /^area: not stacked: /.test(x) && re.test(x));
  try {
    await view(null);
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    { await open(SETS.rates); const I = await info(); ok('incidence per 100,000 of women and men by year: lines; the stacked area not offered, said: rates do not add up', I.st.shape === 'series' && I.plots[0] === 'line' && noArea(I, /Women \(per 100,000\) and Men \(per 100,000\) are rates, percents, indexes or levels, which do not add up/), I); }
    { await open(SETS.prices); const I = await info(); ok('daily Open, High, Low, Close: never a stacked area (prices are levels), said', noArea(I, /levels, which do not add up/), I); }
    { await open(SETS.mixed); const I = await info(); ok('a monthly series beside a quarterly one blank in two months of three: never a stacked area, said', noArea(I, /blank at some times/), I); }
    { await open(SETS.shares); const I = await info(); ok('(kept) shares in % that make up 100 every year: the stacked area still offered', I.plots.includes('area'), I); }

    { await open(SETS.codes); const S0 = await shown(); ok('a 0-10 rating (q12_rating) nobody answered below 2, with 98 and 99: "answers off the scale set apart" offered', S0.join() === 'offsc', S0);
      await press('offsc'); const S = await shown(), dl = await ev(() => Object.keys(window.__sdtWorkspace.A().state.dl || {}).join()); ok('…pressed: a logged reading, 98 and 99 set apart', S.join() === 'offsc:on' && dl === 'offsc', { S, dl }); await press('offsc', false); }

    { await open(SETS.multi); const I = await info(), M = await ev(() => { const X = window.__sdtWorkspace; return X.svyChecks(X.W().set.T).map(o => o.q + ': ' + o.opts.join('|')); });
      ok('a check-all question written "Where do you get news? - Newspaper" … (0 and 1): read as one question, each option by its own name', I.st.shape === 'multi' && M.length === 1 && M[0] === 'Where do you get news?: Newspaper|Radio|Television|Podcasts', { I: I.st, M }); }

    { await open(SETS.rev); const R = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, OI = X.ordinalItems(T), V = X.svyRev(T, OI, X.A().state); return V ? { named: V.items.filter(x => x.named).map(x => x.name), alpha: V.alpha, flag: V.flag.map(x => x.name) } : null; });
      ok('items marked "Q3 (R)" and "Q6(R)" (v2: no space): read as reversed (flipped for alpha, not flagged as running against the others)', R && R.named.join() === 'Q3 (R),Q6(R)' && !R.flag.length && R.alpha > 0.5, R); }

    { await open(SETS.forest); const I = await info(); ok('a prevalence (%) with LCL and UCL columns: estimates with their intervals (the forest plot)', I.st.shape === 'forest' && I.plots[0] === 'forest', I); }

    { await open(SETS.grades); const I = await info(); ok('students by grade (A to F) and class: counts by grade (stacked bars), never one subject measured under each class', I.st.shape !== 'paired' && I.st.group === 'Grade' && I.plots[0] === 'stack', I); }
    { await open(SETS.sensors); const I = await info(); ok('four sensors every ten minutes: each row read as one time (named by its clock time, a label, not a group or a subject); no repeated-measures reading', I.st.shape !== 'paired' && !I.st.subject && /one per time/.test(I.reading) && /a label, not a group/.test(I.reading), I); }

    { await open(SETS.reps); const I = await info(), box = await text('[data-reps="what"]');
      ok('Condition with rep1 … rep4: never read as groups; the box says they look like replicates, one row per Condition, and offers a long copy', I.st.shape !== 'wide' && /^rep1, rep2, rep3 and rep4 look like replicates of one measurement, as their names say; one row per Condition\. If they are, they are not groups to compare/.test(box) && await q('[data-do="reps-long"]').count() === 1, { I: I.st, box });
      const n0 = await ev(() => window.__sdtWorkspace.W().name); if (await q('[data-do="reps-long"]').count()) await q('[data-do="reps-long"]').first().click(); await page.waitForFunction(n => window.__sdtWorkspace.W() && window.__sdtWorkspace.W().name !== n, n0, { timeout: 4000 }).catch(() => {}); await settle(800);
      const J = await info(), head = await ev(() => window.__sdtWorkspace.W().set.T.cols.map(c => c.name).join('|')), csv = (() => { try { return fs.readFileSync(path.join(DATA, 'data', 'made-up-f8-reps-long.csv'), 'utf8'); } catch (e) { return ''; } })();
      ok('…pressed: a new data set (made-up-f8-reps-long.csv: Condition, value, replicate; 12 rows) opens and reads Condition as the groups; this file is unchanged', J.name === 'made-up-f8-reps-long.csv' && head === 'Condition|value|replicate' && J.n === 12 && J.st.group === 'Condition' && J.st.value === 'value' && csv.split('\n')[1] === 'Control,10.21,1' && fs.readFileSync(path.join(DATA, 'data', SETS.reps), 'utf8') === L.reps + '\n', { J, head, first: csv.split('\n').slice(0, 2) }); }
    { await open(SETS.calib); const I = await info(), box = await text('[data-reps="what"]'); ok('Load (N) with Strain gauge (mV) rep 1 … rep 3: never read as four groups (Load among them); the long copy offered', I.st.shape !== 'wide' && /one row per Load \(N\)/.test(box), { I: I.st, box }); }
    { await open(SETS.colonies); const I = await info(), box = await text('[data-reps="what"]'); ok('colony counts in colonies_rep1 … rep3: read as replicates of one count per subject (the long copy offered), no Likert bars, never groups', /^colonies_rep1, colonies_rep2 and colonies_rep3 look like replicates of one measurement, as their names say; one row per subject\./.test(box) && !I.plots.includes('likert') && I.st.shape !== 'wide', { I, box }); }

    { await open(SETS.wtd); const S0 = await shown(), ask = await text('[data-ask="dl"]'); ok('weighted counts (the Total\'s header says weighted), each rounded: "a count table with its margins" offered, the gap said with its cause', S0.join() === 'cmarg' && /\(weighted counts, each rounded to a whole number: off by up to 1\)/.test(ask), { S0, ask: ask.slice(0, 400) });
      ok('v3: …and the offer says, in plain words, that a test on weighted counts is only approximate', /A test on weighted counts is only approximate: the survey’s own analysis, which knows the weights and how the sample was drawn, gives the right one\./.test(ask), ask.slice(0, 600));
      await press('cmarg'); const all = await text('.dw'); ok('…pressed: set apart, and the note says the gap and its cause', /\(checked; weighted counts, each rounded to a whole number: off by up to 1\)/.test(all), all.slice(0, 300)); await press('cmarg', false); }
    { await open(SETS.off1); const S = await shown(); ok('(kept) the same kind of counts with the Total 1 off and no word of weights: no reading of margins', !S.some(x => /^cmarg/.test(x)), S); }
    { await open(SETS.region); const I = await info(); ok('(control) Revenue (Europe), (Asia), (Americas) by year: parts that add up, the stacked area offered', I.plots.includes('area'), I); }
    { await open(SETS.tickets); const I = await info(); ok('(control) tickets Open and Closed per month: counts that add up, the stacked area offered', I.plots.includes('area'), I); }
    { await open(SETS.risk); const I = await info(); ok('(control) patients by risk Low, Medium, High per year: the stacked area offered', I.plots.includes('area'), I); }
    { await open(SETS.rates); await ev(() => { const b = document.querySelector('.sdt[data-tab="workspace"] [data-do="kind-area"]'); if (b && !b.disabled) b.click(); }); await settle(900);
      const flag = await text('[data-area="no"]'), cap = await text('[data-caption]'); ok('v2: rates per 100,000, Stacked area picked by hand (Other kinds): drawn, with the reason on the panel and in the caption', /^Not suggested, picked by hand: Women \(per 100,000\) and Men \(per 100,000\) are rates/.test(flag) && /Stacked area: .*Not suggested, picked by hand: /.test(cap), { flag, cap }); }
    { await open(SETS.twostem); const box = await text('[data-reps="what"]'); ok('v2: Control_rep1 … beside Treated_rep1 …: replicates in 2 groups, one row per Gene', /in 2 groups \(Control and Treated\), as their names say; one row per Gene\./.test(box), box);
      if (await q('[data-do="reps-long"]').count()) await q('[data-do="reps-long"]').first().click(); await page.waitForFunction(() => window.__sdtWorkspace.W() && /twostem-long/.test(window.__sdtWorkspace.W().name), null, { timeout: 4000 }).catch(() => {}); await settle(800);
      const head = await ev(() => window.__sdtWorkspace.W().set.T.cols.map(c => c.name).join('|')), n = await ev(() => window.__sdtWorkspace.W().set.T.n); ok('v2: …pressed: the long copy holds Gene, group, value, replicate (48 rows)', head === 'Gene|group|value|replicate' && n === 48, { head, n }); }
    { await open(SETS.trials); const I = await info(), box = await text('[data-reps="what"]'); ok('v2: Trial1, Trial2, Trial3 of each Material (two specimens each, v3): replicates, never one material measured under three conditions', /^Trial1, Trial2 and Trial3 look like replicates/.test(box) && I.st.shape !== 'paired' && I.st.shape !== 'wide', { I: I.st, box }); }
    { await open(SETS.big); const I = await info(), box = await text('[data-reps="what"]'); ok('v2: 3,000 rows of rep1 … rep3: read like a small table (the long copy offered, never groups)', /^rep1, rep2 and rep3 look like replicates/.test(box) && I.st.shape !== 'wide' && I.n === 3000, { I: I.st, n: I.n, box }); }
    { await open(SETS.onehot); const hot = await text('[data-svy="onehot"]'), K = await ev(() => { const X = window.__sdtWorkspace; return X.svyChecks(X.W().set.T).length; }); ok('v2: Sex - Male, Sex - Female (0/1, exactly one per row): one question with one answer each, not a check-all question, and why', K === 0 && /one question \(Sex\) with one answer per row, not a check-all question: each row has exactly one of these \(Male and Female\)/.test(hot), { K, hot }); }
    { await open(SETS.classpp); const I = await info(); ok('(control) Class, Pre, Post, one row per classroom: each classroom measured before and after (paired)', I.st.shape === 'paired', I); }
    { await open(SETS.wmean); const S = await shown(); ok('v2: counts 1 off with a note on weighted mean scores: the counts are not said to be weighted, so no reading of margins', !S.some(x => /^cmarg/.test(x)), S); }
    { await open(SETS.forreg); const I = await info(), M = await ev(() => { const X = window.__sdtWorkspace, T = X.W().set.T, F = X.forestOf(T); return F ? !!X.metaOf(T, F) : null; }); ok('v2: rates by Region with their 95% intervals: 4 rows (Region), each an estimate with its interval; never studies pooled', I.st.shape === 'forest' && M === false && /^A table of results: 4 rows \(Region\), each an estimate/.test(I.reading) && !/studies|pooled/.test(I.reading), { I, M }); }
    { await open(SETS.segtot); const I = await info(), t = await text('[data-tot="what"]'); ok('v2: Segment by Q1 … Q4 with a Total row: no repeated-measures reading, and the Total said', I.st.shape !== 'paired' && /^Total \(row 4\) is the sum of the other rows in every column \(Q1, Q2, Q3 and Q4\): a total, not one more Segment/.test(t), { I, t });
      if (await q('[data-do="tot-out"]').count()) await q('[data-do="tot-out"]').first().click(); await settle(900); const ex = await ev(() => { const X = window.__sdtWorkspace; return [...(X.compute(X.W().set.T, X.A().state).excluded || [])]; }), t2 = await text('[data-tot="what"]');
      ok('v2: …Leave Total out pressed: row 4 left out of the plots and tests, and said', ex.join() === '4' && /It is left out of the plots and tests\./.test(t2), { ex, t2 }); }
    { await open(SETS.wind); const I = await info(); ok('v3: Wind (N), Wind (S), Wind (W) by year: single letters name the parts, not units: the stacked area offered', I.plots.includes('area'), I); }
    { await open(SETS.bidask); const I = await info(); await open(SETS.ocv); const J = await info(); ok('v3: Date, Bid, Ask and Date, Open, Close, Volume: prices of one thing, never a stacked area, said', noArea(I, /levels, which do not add up/) && noArea(J, /levels, which do not add up/), { I, J }); }
    { await open(SETS.gmeans); const box = await text('[data-reps="what"]'); ok('v3: Control_rep1 … Control_mean, Treated_rep1 … Treated_mean: replicates in 2 groups, one row per Gene; the means said and left out', /in 2 groups \(Control and Treated\), as their names say; one row per Gene\..* Control_mean and Treated_mean summarize them and are left out of a copy\./.test(box), box);
      if (await q('[data-do="reps-long"]').count()) await q('[data-do="reps-long"]').first().click(); await page.waitForFunction(() => window.__sdtWorkspace.W() && /gmeans-long/.test(window.__sdtWorkspace.W().name), null, { timeout: 4000 }).catch(() => {}); await settle(800);
      const head = await ev(() => window.__sdtWorkspace.W().set.T.cols.map(c => c.name).join('|')), n = await ev(() => window.__sdtWorkspace.W().set.T.n); ok('v3: …pressed: the long copy holds Gene, group, value, replicate (48 rows), no mean column', head === 'Gene|group|value|replicate' && n === 48, { head, n }); }
    { await open(SETS.mouse); const I = await info(); ok('v3: Mouse ID with Trial 1 … Trial 3, one row per mouse: each mouse measured in three trials (paired), no replicates box', I.st.shape === 'paired' && await q('[data-reps="offer"]').count() === 0, I); }
    { await open(SETS.catq); const I = await info(); ok('v3: Category by Q1 … Q4: a category over the year, never one category measured under four conditions', I.st.shape !== 'paired' && !I.st.subject, I); }
    { await open(SETS.segall); const t = await text('[data-tot="what"]'); ok('v3: a last row All equal to the other rows within rounding: said "within rounding"', /^All \(row 5\) is the sum of the other rows in every column, within rounding \(Q1 and Q2\): a total, not one more Segment/.test(t), t);
      if (await q('[data-do="tot-out"]').count()) await q('[data-do="tot-out"]').first().click(); await settle(900); const ex = await ev(() => { const X = window.__sdtWorkspace; return [...(X.compute(X.W().set.T, X.A().state).excluded || [])]; });
      ok('v3: …Leave All out pressed: row 5 only, not row 1 (also named All)', ex.join() === '5', ex); }
    { await open(SETS.days); const I = await info(); ok('(kept) subjects measured on Day 1, Day 2, Day 3: one subject under each condition, no long copy offered', I.st.shape === 'paired' && await q('[data-reps="offer"]').count() === 0, I); }
    await shot('fields8');
  } catch (e) { ok('the run itself', false, String(e && e.stack || e).slice(0, 600)); }
  const failed = steps.filter(s => !s.pass);
  return { pass: !failed.length && steps.length >= 42, passed: steps.length - failed.length, of: steps.length, failed, steps: steps.length };
};
