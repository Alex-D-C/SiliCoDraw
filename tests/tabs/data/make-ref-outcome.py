"""Reference values for what the Data workspace reads as a data set's outcome, and made-up tables for its "Things to check" list (item 70,
2026-12-01). Made-up data only: every table below is drawn from a seeded random generator here, with names of its own.

It writes six made-up tables and their reference numbers:
- fixture-trials-made-up.csv: date (40 days), design (old, new: each date has each design once), sessions, signups, signup_rate
  (signups / sessions to 4 decimals) and revenue_eur: counts per day and design, a derived rate and a second outcome.
- fixture-cluster-made-up.csv: clinic_id (10 clinics, 5 per arm: each clinic has one arm), arm (control, intervention), patient_code (once
  each), score_baseline and score_followup with 6 follow-ups missing (5 in control, 1 in intervention): randomized by clinic.
- fixture-likert-made-up.csv: person_id (once each), area (3 levels), age_band (4 levels) and 4 answers on a 1-5 scale (i1_clarity,
  i2_speed, i3_price, i4_trust).
- fixture-tte-made-up.csv: case_id (once each), arm (standard, new), age_years, stage (I to IV), followup_months and died (1 = died,
  0 = censored).
- fixture-slips-made-up.csv: a small table with planted slips, one of each kind the list looks for (the rows are named in ref-outcome.json):
  a duplicated id, a category spelled three ways, a value 10 times its column, a percent over 100, a negative count, a negative time, an
  event that is 2, an answer of 6 on a scale declared 1-5 in the header, a -999 among weights (and an NA and an empty cell), numbers written
  with a comma or a stray letter and a "?" in a column of numbers, a derived fraction that disagrees with its parts, a row entered twice.
- fixture-clean-made-up.csv: a table with nothing to check (no empty cell, no slip).
- ref-outcome.json: the numbers the workspace shows for these tables.

Run with the reference Python (SciPy 1.18.1, NumPy), outside any sandbox:
  ~/.local/share/refstats-venv/bin/python -I make-ref-outcome.py <folder of this file>
Routes, said plainly (NumPy / SciPy, not the tab's code):
- Pooled 2 x 2 table of the trials table: per design the sum of signups and the sum of sessions minus signups (numpy.sum), the design that
  appears first (old) as the control. scipy.stats.chi2_contingency(table, correction=False) (statistic, pvalue, dof);
  scipy.stats.fisher_exact on [[new signups, new rest], [old signups, old rest]]; scipy.stats.contingency.relative_risk(new signups, new
  sessions, old signups, old sessions) with .confidence_interval(0.95) (Katz); scipy.stats.contingency.odds_ratio(kind='sample') with
  .confidence_interval(0.95) (Woolf); the risk difference = new share minus old share (plain arithmetic).
- The daily rates in pairs: scipy.stats.ttest_rel(new signup_rate, old signup_rate) on the 40 day pairs (the rates as written in the file);
  scipy.stats.wilcoxon(new, old, method='exact') (the seed gives no tie and no zero difference).
- The cluster table: change = score_followup - score_baseline per patient (missing where the follow-up is missing); each clinic's mean of
  the changes it has and of the follow-ups it has (numpy.mean); scipy.stats.ttest_ind(equal_var=False) on the clinic means (Welch, n =
  clinics): statistic, df, pvalue. The follow-ups missing per arm are counted.
- Cronbach's alpha of the Likert items (SciPy has no function for it, so this is an independent NumPy computation): on the complete rows,
  alpha = k / (k - 1) * (1 - sum of the items' variances / variance of the row totals), variances with ddof=1 (numpy.var); also checked
  here against the same formula written as k * mean covariance / (mean variance + (k - 1) * mean covariance) from numpy.cov, to 1e-12.
- The Likert items by area: scipy.stats.kruskal on i1_clarity (the test the workspace suggests first for ordinal answers in 3 groups).
- The survival table: scipy.stats.logrank(x, y) on scipy.stats.CensoredData.right_censored (arm new against standard): its pvalue.
"""
import csv, json, os, sys
import numpy as np
from scipy import stats
from scipy.stats.contingency import odds_ratio, relative_risk

here = sys.argv[1]
rng = np.random.default_rng(70)
ref = {}


def write(name, head, rows):
    with open(os.path.join(here, name), 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n')
        w.writerow(head)
        for r in rows: w.writerow(r)


# ---------- counts per day and design ----------
while True:
    rows, old_r, new_r, S = [], [], [], {'old': [0, 0], 'new': [0, 0]}
    for d in range(40):
        day = np.datetime64('2026-03-02') + np.timedelta64(d, 'D')
        for g, p in (('old', 0.061), ('new', 0.071)):
            n = int(rng.poisson(520)); s = int(rng.binomial(n, p)); rate = round(s / n, 4)
            rev = round(float(s * rng.gamma(4.0, 9.5)), 2)
            rows.append([str(day), g, n, s, '%.4f' % rate, '%.2f' % rev])
            (old_r if g == 'old' else new_r).append(rate); S[g][0] += s; S[g][1] += n
    diff = np.array(new_r) - np.array(old_r)
    if np.all(diff != 0) and len(set(np.round(np.abs(diff), 10))) == len(diff): break
write('fixture-trials-made-up.csv', ['date', 'design', 'sessions', 'signups', 'signup_rate', 'revenue_eur'], rows)
tab = np.array([[S['old'][0], S['old'][1] - S['old'][0]], [S['new'][0], S['new'][1] - S['new'][0]]])
chi = stats.chi2_contingency(tab, correction=False)
T2 = [[S['new'][0], S['new'][1] - S['new'][0]], [S['old'][0], S['old'][1] - S['old'][0]]]
rr = relative_risk(S['new'][0], S['new'][1], S['old'][0], S['old'][1]); rrci = rr.confidence_interval(0.95)
orr = odds_ratio(T2, kind='sample'); orci = orr.confidence_interval(0.95)
pt = stats.ttest_rel(new_r, old_r); wx = stats.wilcoxon(new_r, old_r, method='exact')
ref['trials'] = {'set': 'fixture-trials-made-up.csv', 'groups': ['old', 'new'], 'table': tab.tolist(), 'n': int(tab.sum()),
                 'chi2': float(chi.statistic), 'df': int(chi.dof), 'chi2p': float(chi.pvalue), 'fisher': float(stats.fisher_exact(T2).pvalue),
                 'risk': [S['old'][0] / S['old'][1], S['new'][0] / S['new'][1]], 'rd': S['new'][0] / S['new'][1] - S['old'][0] / S['old'][1],
                 'rr': [float(rr.relative_risk), float(rrci.low), float(rrci.high)], 'or': [float(orr.statistic), float(orci.low), float(orci.high)],
                 'paired_t': float(abs(pt.statistic)), 'paired_p': float(pt.pvalue), 'wilcoxon_p': float(wx.pvalue), 'pairs': 40}

# ---------- randomized by clinic, baseline and follow-up ----------
rows, miss = [], {'control': [2, 9, 15, 33, 47], 'intervention': [71]}
k = 0
for c in range(10):
    arm = 'control' if c < 5 else 'intervention'; shift = rng.normal(0, 2.0)
    for p in range(12):
        k += 1; b = round(float(rng.normal(52, 7) + shift), 1); f = round(float(b - (2.0 if arm == 'control' else 4.5) + rng.normal(0, 3) + shift / 2), 1)
        rows.append(['C%02d' % (c + 1), arm, 'C%02d-%02d' % (c + 1, p + 1), '%.1f' % b, '' if k in miss[arm] else '%.1f' % f])
write('fixture-cluster-made-up.csv', ['clinic_id', 'arm', 'patient_code', 'score_baseline', 'score_followup'], rows)
by = {}
for r in rows:
    d = by.setdefault(r[0], {'arm': r[1], 'ch': [], 'fu': []})
    if r[4] != '': d['ch'].append(float(r[4]) - float(r[3])); d['fu'].append(float(r[4]))
ch = {a: [float(np.mean(d['ch'])) for d in by.values() if d['arm'] == a] for a in ('control', 'intervention')}
fu = {a: [float(np.mean(d['fu'])) for d in by.values() if d['arm'] == a] for a in ('control', 'intervention')}
wch = stats.ttest_ind(ch['control'], ch['intervention'], equal_var=False); wfu = stats.ttest_ind(fu['control'], fu['intervention'], equal_var=False)
ref['cluster'] = {'set': 'fixture-cluster-made-up.csv', 'clinics': 10, 'perArm': 5, 'patients': 120, 'missing': {'control': 5, 'intervention': 1},
                  'changeMeans': ch, 'welchChange': {'t': float(wch.statistic), 'df': float(wch.df), 'p': float(wch.pvalue)},
                  'followMeans': fu, 'welchFollow': {'t': float(wfu.statistic), 'df': float(wfu.df), 'p': float(wfu.pvalue)}}

# ---------- Likert answers ----------
rows, items = [], []
areas, bands = ['coast', 'inland', 'city'], ['18-34', '35-49', '50-64', '65+']
for i in range(150):
    a = areas[int(rng.integers(0, 3))]; b = bands[int(rng.integers(0, 4))]; lat = rng.normal(0.25 * areas.index(a), 1.0)
    ans = [int(min(5, max(1, round(3 + lat + rng.normal(0, 0.8))))) for _ in range(4)]
    rows.append(['P%03d' % (i + 1), a, b] + ans); items.append(ans)
write('fixture-likert-made-up.csv', ['person_id', 'area', 'age_band', 'i1_clarity', 'i2_speed', 'i3_price', 'i4_trust'], rows)
X = np.array(items, dtype=float); kq = X.shape[1]
alpha = kq / (kq - 1) * (1 - X.var(axis=0, ddof=1).sum() / X.sum(axis=1).var(ddof=1))
Cv = np.cov(X, rowvar=False); mv = np.mean(np.diag(Cv)); mc = (Cv.sum() - np.trace(Cv)) / (kq * (kq - 1))
assert abs(alpha - kq * mc / (mv + (kq - 1) * mc)) < 1e-12
kw = stats.kruskal(*[[r[3] for r in rows if r[1] == a] for a in areas])
ref['likert'] = {'set': 'fixture-likert-made-up.csv', 'items': ['i1_clarity', 'i2_speed', 'i3_price', 'i4_trust'], 'alpha': float(alpha), 'rows': 150,
                 'kruskal_i1_area': {'H': float(kw.statistic), 'p': float(kw.pvalue)}}

# ---------- time to event ----------
rows = []
for i in range(120):
    arm = 'standard' if i < 60 else 'new'; age = int(rng.integers(35, 80)); st = ['I', 'II', 'III', 'IV'][int(rng.integers(0, 4))]
    t = float(rng.exponential(14 if arm == 'standard' else 20) * (1.3 - 0.15 * ['I', 'II', 'III', 'IV'].index(st)))
    c = float(rng.uniform(6, 30)); died = 1 if t <= c else 0
    rows.append(['K%03d' % (i + 1), arm, age, st, '%.2f' % min(t, c), died])
write('fixture-tte-made-up.csv', ['case_id', 'arm', 'age_years', 'stage', 'followup_months', 'died'], rows)
cd = lambda a: stats.CensoredData.right_censored([float(r[4]) for r in rows if r[1] == a], [r[5] == 0 for r in rows if r[1] == a])
lr = stats.logrank(cd('new'), cd('standard'))
ref['tte'] = {'set': 'fixture-tte-made-up.csv', 'logrank_p': float(lr.pvalue), 'deaths': sum(r[5] for r in rows), 'n': 120}

# ---------- planted slips ----------
head = ['sample_id', 'group', 'dose_mg', 'viability_pct', 'cells', 'time_h', 'dead', 'score_1to5', 'weight_g', 'length_mm', 'live', 'total', 'live_fraction']
rows = []
for i in range(40):
    g = 'control' if i < 20 else 'treated'; tot = int(rng.integers(80, 120)); live = int(rng.integers(50, tot))
    rows.append(['S%02d' % (i + 1), g, '%.1f' % rng.uniform(2.0, 4.0), '%.0f' % rng.uniform(60, 98), int(rng.integers(150, 400)), [24, 48, 72][i % 3],
                 int(rng.integers(0, 2)), int(rng.integers(1, 6)), '%.1f' % rng.uniform(18, 30), '%.1f' % rng.uniform(5, 12), live, tot, '%.3f' % (live / tot)])
plant = {}
def put(row, col, val, kind):
    rows[row - 1][head.index(col)] = val; plant.setdefault(kind, []).append({'row': row, 'col': col, 'value': str(val)})
put(18, 'sample_id', 'S17', 'dup-id')
put(5, 'group', 'Control ', 'spelling'); put(9, 'group', 'contol', 'spelling')
put(12, 'dose_mg', '31.0', 'tenfold')
put(21, 'viability_pct', '104', 'range')
put(25, 'cells', -3, 'negative')
put(27, 'time_h', -24, 'negative-time')
put(30, 'dead', 2, 'event')
put(33, 'score_1to5', 6, 'scale')
put(36, 'weight_g', '-999', 'sentinel'); put(3, 'weight_g', 'NA', 'standin'); put(4, 'weight_g', '', 'empty')
put(14, 'length_mm', '12,4', 'comma'); put(15, 'length_mm', '8.1a', 'stray'); put(16, 'length_mm', '?', 'standin-text')
put(38, 'live_fraction', '%.3f' % (rows[37][10] / rows[37][11] + 0.2), 'derived')
rows[39] = list(rows[38]); plant['dup-row'] = [{'row': 39}, {'row': 40}]
write('fixture-slips-made-up.csv', head, rows)
ref['slips'] = {'set': 'fixture-slips-made-up.csv', 'planted': plant}

# ---------- nothing to check ----------
rows = [['M%02d' % (i + 1), 'wild type' if i < 12 else 'mutant', '%.2f' % rng.normal(10 if i < 12 else 12, 1.2), int(rng.integers(3, 9))] for i in range(24)]
write('fixture-clean-made-up.csv', ['mouse_id', 'genotype', 'body_mass_g', 'litter_size'], rows)
ref['clean'] = {'set': 'fixture-clean-made-up.csv', 'rows': 24}

with open(os.path.join(here, 'ref-outcome.json'), 'w') as fh: json.dump(ref, fh, indent=1)
print(json.dumps({k: (v if k != 'slips' else 'planted') for k, v in ref.items()})[:1500])
