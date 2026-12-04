"""Reference values for the Data workspace's effect sizes, assumption checks, Friedman's test and survival rows (2026-11-30). Made-up data only.

It writes five made-up tables and their reference numbers:
- fixture-effects-two-made-up.csv: strain (N2, daf-2) and lifespan_days, 9 + 8 worms, one row each (the name ends in a time word: it must be
  read as the value, not as a time).
- fixture-effects-four-made-up.csv: treatment (control, drug-a, drug-b, drug-c) and body_length_um, 6 + 7 + 6 + 8 rows.
- fixture-effects-paired-made-up.csv: 12 mice (m01..m12), each weighed before and after (weight_g): units crossed with 2 conditions.
- fixture-effects-friedman-made-up.csv: 10 mice, each measured under 4 conditions (baseline, low, high, washout; weight_g), no ties.
- fixture-effects-survival-made-up.csv: worm_id, condition (N2, drug), plate (3 plates per condition), day, dead (1 = died, 0 = censored).
- ref-effects.json: for each table the numbers the workspace shows, and direct cases for the Shapiro-Wilk test, the Brown-Forsythe test and
  Friedman's test (with ties).

Run with the reference Python (SciPy 1.18.1, NumPy), outside any sandbox:
  ~/.local/share/refstats-venv/bin/python -I make-ref-effects.py <folder of this file>
Routes, said plainly (NumPy / SciPy, not the tab's code):
- Welch's and Student's t: scipy.stats.ttest_ind(equal_var=False / True): statistic, df, pvalue, confidence_interval(0.95) (the difference
  is mean A minus mean B). Hedges' g: (mean A - mean B) / pooled SD (ddof=1) times J = exp(gammaln(m/2) - gammaln((m-1)/2)) / sqrt(m/2),
  m = nA + nB - 2 (scipy.special.gammaln), the exact correction of Hedges (1981).
- Mann-Whitney: scipy.stats.mannwhitneyu(A, B, method='exact') (no ties in these tables); its statistic is U of A; rank-biserial
  r = 2 U / (nA nB) - 1.
- one-way ANOVA: scipy.stats.f_oneway; eta squared from its F: F df1 / (F df1 + df2) (the same as SSbetween / SStotal, but from SciPy's F).
  Tukey's HSD: scipy.stats.tukey_hsd (difference A - B, p, confidence_interval(0.95)).
- Shapiro-Wilk: scipy.stats.shapiro (statistic W, pvalue). Brown-Forsythe: scipy.stats.levene(..., center='median').
- paired: scipy.stats.ttest_rel(before, after) with confidence_interval(0.95); Cohen's d_z = mean(d) / std(d, ddof=1);
  scipy.stats.wilcoxon(before, after, method='exact') (no ties, no zero differences); the matched-pairs rank-biserial
  r = (W+ - W-) / (W+ + W-) with W+ and W- summed from scipy.stats.rankdata(|d|).
- Friedman: scipy.stats.friedmanchisquare (statistic, pvalue); Kendall's W = statistic / (n (k - 1)). The pairs: scipy.stats.wilcoxon
  (method='exact'), Holm's adjustment written out in NumPy (sorted p times (m - rank), running maximum, capped at 1).
- survival: scipy.stats.logrank(x, y) on scipy.stats.CensoredData (the chi-square is its statistic squared); median survival and its
  95 % interval: scipy.stats.ecdf(...).sf, its confidence_interval(0.95, method='log-log'), the first time at which the estimate (the lower,
  the upper limit) is 0.5 or below (a limit that is NaN where the estimate is 0 counts as 0), as release/tests/stats-ref.json does.
"""
import csv, json, os, sys
import numpy as np
from scipy import stats, special

here = sys.argv[1]
rng = np.random.default_rng(1130)
f = lambda v: None if v is None or not np.isfinite(v) else float(v)


def write(name, head, rows):
    with open(os.path.join(here, name), 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n'); w.writerow(head); w.writerows(rows)


def hedges(a, b):
    a, b = np.asarray(a, float), np.asarray(b, float); m = len(a) + len(b) - 2
    sp = np.sqrt(((len(a) - 1) * a.var(ddof=1) + (len(b) - 1) * b.var(ddof=1)) / m)
    J = np.exp(special.gammaln(m / 2) - special.gammaln((m - 1) / 2)) / np.sqrt(m / 2)
    return J * (a.mean() - b.mean()) / sp


def two(a, b):
    out = {}
    for k, eq in [('student', True), ('welch', False)]:
        r = stats.ttest_ind(a, b, equal_var=eq); ci = r.confidence_interval(0.95)
        out[k] = {'stat': f(r.statistic), 'df': f(r.df), 'p': f(r.pvalue), 'diff': f(np.mean(a) - np.mean(b)), 'ci': [f(ci.low), f(ci.high)], 'g': f(hedges(a, b))}
    m = stats.mannwhitneyu(a, b, method='exact', alternative='two-sided')
    out['mannwhitney'] = {'U': f(m.statistic), 'p': f(m.pvalue), 'r': f(2 * m.statistic / (len(a) * len(b)) - 1)}
    return out


def shap(x):
    r = stats.shapiro(x); return {'n': len(x), 'W': f(r.statistic), 'p': f(r.pvalue)}


def bf(groups):
    r = stats.levene(*groups, center='median'); return {'stat': f(r.statistic), 'p': f(r.pvalue)}


def rb_paired(d):
    d = np.asarray(d, float); d = d[d != 0]; r = stats.rankdata(np.abs(d)); wp, wm = r[d > 0].sum(), r[d < 0].sum()
    return (wp - wm) / (wp + wm)


def holm(ps):
    ps = np.asarray(ps, float); m = len(ps); o = np.argsort(ps, kind='stable'); out = np.empty(m); run = 0.0
    for r, i in enumerate(o): run = max(run, min(1.0, (m - r) * ps[i])); out[i] = run
    return out


ref = {'about': 'made by make-ref-effects.py (SciPy %s, NumPy %s); made-up data' % (__import__('scipy').__version__, np.__version__), 'sets': {}}

# ---- two groups (lifespan_days: the value, not a time) ----
while True:   # (drawn again until no two values are equal: the Mann-Whitney test is then exact)
    A = np.round(rng.normal(18, 2.2, 9), 1); B = np.round(rng.normal(25, 3.5, 8), 1)
    if len(set(np.concatenate([A, B]))) == 17: break
write('fixture-effects-two-made-up.csv', ['strain', 'lifespan_days'], [['N2', v] for v in A] + [['daf-2', v] for v in B])
ref['sets']['fixture-effects-two-made-up.csv'] = {'groups': ['N2', 'daf-2'], 'tests': two(A, B), 'shapiro': [shap(A), shap(B)], 'bf': bf([A, B])}

# ---- four groups ----
G = [np.round(rng.normal(m, s, n)) for m, s, n in [(1050, 35, 6), (1010, 45, 7), (975, 30, 6), (1060, 60, 8)]]
names = ['control', 'drug-a', 'drug-b', 'drug-c']
write('fixture-effects-four-made-up.csv', ['treatment', 'body_length_um'], [[names[i], int(v)] for i, g in enumerate(G) for v in g])
fo = stats.f_oneway(*G); df1, df2 = len(G) - 1, sum(len(g) for g in G) - len(G); tk = stats.tukey_hsd(*G); tci = tk.confidence_interval(0.95)
pairs = []
for i in range(len(G)):
    for j in range(i + 1, len(G)):
        pairs.append({'a': i, 'b': j, 'diff': f(G[i].mean() - G[j].mean()), 'p': f(tk.pvalue[i, j]), 'ci': [f(tci.low[i, j]), f(tci.high[i, j])],
                      'welch': two(G[i], G[j])['welch']})
ref['sets']['fixture-effects-four-made-up.csv'] = {'groups': names, 'anova': {'F': f(fo.statistic), 'df': [df1, df2], 'p': f(fo.pvalue), 'eta2': f(fo.statistic * df1 / (fo.statistic * df1 + df2))},
                                                   'tukey': pairs, 'shapiro': [shap(g) for g in G], 'bf': bf(G)}

# ---- paired: 12 mice before and after ----
while True:   # (no zero difference and no two equal sizes of difference: the signed-rank test is then exact)
    before = np.round(rng.normal(25, 2, 12), 2); after = np.round(before + rng.normal(0.8, 0.9, 12), 2); d = before - after
    if np.all(np.round(d, 9) != 0) and len(set(np.round(np.abs(d), 9))) == 12: break
write('fixture-effects-paired-made-up.csv', ['mouse', 'condition', 'weight_g'], [['m%02d' % (i + 1), c, v] for i in range(12) for c, v in [('before', before[i]), ('after', after[i])]])
tr = stats.ttest_rel(before, after); trc = tr.confidence_interval(0.95); wx = stats.wilcoxon(before, after, method='exact')
ref['sets']['fixture-effects-paired-made-up.csv'] = {'groups': ['before', 'after'], 'paired': {'stat': f(tr.statistic), 'df': f(tr.df), 'p': f(tr.pvalue), 'diff': f(d.mean()), 'ci': [f(trc.low), f(trc.high)], 'dz': f(d.mean() / d.std(ddof=1))},
                                                     'wilcoxon': {'p': f(wx.pvalue), 'r': f(rb_paired(d))}, 'shapiroDiff': shap(d)}

# ---- Friedman: 10 mice under 4 conditions ----
conds = ['baseline', 'low', 'high', 'washout']
def clean(M):
    for i in range(4):
        for j in range(i + 1, 4):
            dd = np.round(M[:, i] - M[:, j], 9)
            if not (np.all(dd != 0) and len(set(np.abs(dd))) == 10): return False
    return True
while True:   # (no zero difference and no equal sizes within a pair: each pair's signed-rank test is exact)
    base = rng.normal(25, 2, 10)
    M = np.round(np.column_stack([base, base + rng.normal(0.3, 0.6, 10), base + rng.normal(1.2, 0.7, 10), base + rng.normal(0.2, 0.6, 10)]), 2)
    if clean(M): break
write('fixture-effects-friedman-made-up.csv', ['mouse', 'condition', 'weight_g'], [['m%02d' % (i + 1), conds[j], M[i, j]] for i in range(10) for j in range(4)])
fr = stats.friedmanchisquare(*[M[:, j] for j in range(4)])
pp = []
for i in range(4):
    for j in range(i + 1, 4):
        w = stats.wilcoxon(M[:, i], M[:, j], method='exact'); pp.append({'a': i, 'b': j, 'p': f(w.pvalue), 'r': f(rb_paired(M[:, i] - M[:, j]))})
for x, h in zip(pp, holm([x['p'] for x in pp])): x['holm'] = f(h)
ref['sets']['fixture-effects-friedman-made-up.csv'] = {'groups': conds, 'friedman': {'stat': f(fr.statistic), 'df': 3, 'p': f(fr.pvalue), 'W': f(fr.statistic / (10 * 3))}, 'pairs': pp}

# ---- survival rows: 2 conditions x 3 plates x 12 worms ----
rows = []; T = {'N2': [], 'drug': []}
for c, scale in [('N2', 14.0), ('drug', 19.0)]:
    for pl in range(3):
        for k in range(12):
            t = int(min(40, 1 + np.floor(rng.exponential(scale)))); e = 0 if (t >= 40 or rng.random() < 0.12) else 1
            pid = ('A' if c == 'N2' else 'B') + str(pl + 1)
            rows.append(['w%03d' % (len(rows) + 1), c, pid, t, e]); T[c].append((t, e))
write('fixture-effects-survival-made-up.csv', ['worm_id', 'condition', 'plate', 'day', 'dead'], rows)


def cens(L):
    t = np.array([x[0] for x in L], float); e = np.array([x[1] for x in L])
    return stats.CensoredData(uncensored=t[e == 1], right=t[e == 0])


lr = stats.logrank(cens(T['N2']), cens(T['drug']))


def median(L):
    sf = stats.ecdf(cens(L)).sf; q = sf.quantiles; p = sf.probabilities; ci = sf.confidence_interval(0.95, method='log-log')
    lo, hi = ci.low.probabilities, ci.high.probabilities
    first = lambda arr: next((float(q[i]) for i in range(len(q)) if np.isfinite(arr[i]) and arr[i] <= 0.5 + 1e-12), None)
    return {'n': len(L), 'deaths': int(sum(x[1] for x in L)), 'censored': int(sum(1 - x[1] for x in L)), 'median': first(p),
            'lo': first(np.where(np.isnan(lo) & (p == 0), 0.0, lo)), 'hi': first(np.where(np.isnan(hi) & (p == 0), 0.0, hi))}


ref['sets']['fixture-effects-survival-made-up.csv'] = {'groups': ['N2', 'drug'], 'logrank': {'chi2': f(lr.statistic ** 2), 'p': f(lr.pvalue)}, 'km': [median(T['N2']), median(T['drug'])], 'plates': 6}

# ---- direct cases ----
sh = []
for n in [3, 4, 5, 6, 7, 8, 11, 12, 13, 20, 50, 200]:
    x = np.round(rng.normal(10, 2, n), 3); sh.append({'x': [float(v) for v in x], **shap(x)})
x = np.round(rng.exponential(3, 15), 3); sh.append({'x': [float(v) for v in x], **shap(x)})
x = np.round(rng.normal(5, 1, 25), 0); sh.append({'x': [float(v) for v in x], **shap(x)})   # (ties)
x = np.round(rng.lognormal(0, 1, 9), 3); sh.append({'x': [float(v) for v in x], **shap(x)})
ref['shapiro'] = sh
ref['brownForsythe'] = []
for k, ns in [(2, [5, 9]), (3, [4, 6, 8]), (4, [10, 10, 10, 10])]:
    gs = [np.round(rng.normal(0, 1 + i, n), 2) for i, n in enumerate(ns)]; ref['brownForsythe'].append({'groups': [[float(v) for v in g] for g in gs], **bf(gs)})
blocks = [[3, 1, 2, 2], [4, 4, 4, 1], [1, 2, 3, 4], [2.5, 2.5, 1, 3], [5, 3, 4, 1], [2, 1, 3, 3]]   # ties within blocks
fr2 = stats.friedmanchisquare(*[[b[j] for b in blocks] for j in range(4)])
ref['friedmanTies'] = {'blocks': blocks, 'stat': f(fr2.statistic), 'p': f(fr2.pvalue)}
with open(os.path.join(here, 'ref-effects.json'), 'w') as fh: json.dump(ref, fh, indent=1)
print('wrote ref-effects.json and 5 fixtures')
