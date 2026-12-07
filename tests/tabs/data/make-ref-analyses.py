"""Reference values for the Data workspace's one-sample tests and dose-response curve (item 87, round 4; 2026-12-05).

Writes ref-analyses.json into the folder given (default: this script's folder). It holds the made-up tables themselves (as CSV text: check-analyses.js
writes them into its own fresh figures folder) and what SciPy computes on them:
  fold         one column of fold changes (8 values): scipy.stats.ttest_1samp against 1 (t, df, p, the 95 % CI of the mean), Cohen's d = (mean - 1) / SD,
               and scipy.stats.wilcoxon of the values minus 1 (exact, two-sided)
  folds3       three groups of fold changes (6 each), each against 1 with ttest_1samp, the p values corrected by Holm's method (its definition in NumPy)
  dose         dose_uM (0 for 3 controls, then 8 doses from 0.01 to 30, 3 replicates each) and response: the four-parameter logistic
               y = bottom + (top - bottom) / (1 + 10^((logEC50 - x) hill)), x = log10(dose), fitted with scipy.optimize.curve_fit (method 'lm',
               tolerances 1e-15) from the editor's 12 starts on the 24 rows above dose 0; SEs = sqrt(diag(pcov)); 95 % CIs with t(n - 4); the EC50's
               interval = 10^ of logEC50's. Cross-checked: scipy.optimize.least_squares ('trf') must reach the same sum of squares.
  inhib        conc_nM over 7 concentrations (2 replicates), a response that falls: the same fit; bottom <= top, a negative Hill slope (an IC50)
Every value is made up (fixed seeds). SciPy 1.18.1 / NumPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-analyses.py
"""
import json, os, platform, sys
import numpy as np
import scipy
from scipy import stats
from scipy.optimize import curve_fit, least_squares
from scipy.special import expit

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8704)
f = lambda v: None if v is None or not np.isfinite(v) else float(v)
ref = {'about': 'Made by make-ref-analyses.py (SciPy); made-up data; do not edit by hand.', 'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__}}

def one(x, mu):
    r = stats.ttest_1samp(x, mu); ci = r.confidence_interval(0.95); X = np.array(x)
    return {'t': f(r.statistic), 'df': f(r.df), 'p': f(r.pvalue), 'ci': [f(ci.low), f(ci.high)], 'd': f((X.mean() - mu) / X.std(ddof=1)), 'mean': f(X.mean()), 'diffCi': [f(ci.low - mu), f(ci.high - mu)]}

# one column of fold changes against 1
fold = [round(float(v), 2) for v in rng.normal(1.35, 0.3, 8)]
r = one(fold, 1.0); w = stats.wilcoxon(np.array(fold) - 1.0, method='exact')
ref['fold'] = {'csv': 'fold_change\n' + '\n'.join(str(v) for v in fold) + '\n', 'mu': 1.0, 't': r, 'wilcoxon': {'p': f(w.pvalue)}}

# three groups against 1, Holm
G = {'control': rng.normal(1.0, 0.15, 6), 'drug_a': rng.normal(1.6, 0.3, 6), 'drug_b': rng.normal(1.1, 0.25, 6)}
rows = ['sample,treatment,fold_change']; res = {}
for g, v in G.items():
    v = [round(float(x), 2) for x in v]; G[g] = v
    for i, x in enumerate(v): rows.append(g + '-' + str(i + 1) + ',' + g + ',' + str(x))
    res[g] = one(v, 1.0)
ps = np.array([res[g]['p'] for g in G]); o = np.argsort(ps, kind='stable'); m = len(ps); holm = np.empty(m); run = 0
for k, i in enumerate(o): run = max(run, min(1, (m - k) * ps[i])); holm[i] = run
for g, h in zip(G, holm): res[g]['padj'] = f(h)
ref['folds3'] = {'csv': '\n'.join(rows) + '\n', 'mu': 1.0, 'groups': list(G), 'res': res}

# the four-parameter logistic
def m4(x, b, t, le, h): return b + (t - b) * expit(-(le - x) * h * np.log(10))
def starts(x, y):
    lo, hi = x.min(), x.max(); sgn = -1.0 if ((x - x.mean()) * (y - y.mean())).sum() < 0 else 1.0; mid = x[np.argmin(np.abs(y - (y.min() + y.max()) / 2))]
    return [[y.min(), y.max(), le, sgn * h] for le in [mid, lo + (hi - lo) / 4, (lo + hi) / 2, lo + 3 * (hi - lo) / 4] for h in [1, 0.5, 2.5]]
def fit(dose, y):
    D = np.array(dose); Y = np.array(y); k = D > 0; x = np.log10(D[k]); Y = Y[k]; best = None
    for p0 in starts(x, Y):
        try: p, cov = curve_fit(m4, x, Y, p0=p0, method='lm', ftol=1e-15, xtol=1e-15, gtol=1e-15, maxfev=200000)
        except RuntimeError: continue
        ss = float(((Y - m4(x, *p)) ** 2).sum())
        if best is None or ss < best[0]: best = (ss, p, cov)
    ss, p, cov = best; b, t, le, h = p; se = np.sqrt(np.diag(cov))
    if b > t: b, t, h = t, b, -h; se = [se[1], se[0], se[2], se[3]]
    alt = least_squares(lambda q: Y - m4(x, *q), [b, t, le, h], method='trf', xtol=1e-15, ftol=1e-15, gtol=1e-15)
    assert abs(2 * alt.cost - ss) <= 1e-9 * ss, 'least_squares disagrees with curve_fit'
    n = len(Y); tq = stats.t.ppf(0.975, n - 4)
    return {'n': n, 'k': int(len(set(D[k]))), 'zero': int((D == 0).sum()), 'bottom': f(b), 'top': f(t), 'logEC50': f(le), 'hill': f(h), 'ec50': f(10 ** le),
            'ec50ci': [f(10 ** (le - tq * se[2])), f(10 ** (le + tq * se[2]))], 'hillci': [f(h - tq * se[3]), f(h + tq * se[3])], 'r2': f(1 - ss / ((Y - Y.mean()) ** 2).sum()), 'ss': f(ss)}
dose, y = [0.0] * 3, [round(float(v), 1) for v in rng.normal(3, 1.5, 3)]
for d in [0.01, 0.03, 0.1, 0.3, 1, 3, 10, 30]:
    for _ in range(3): dose.append(d); y.append(round(float(m4(np.log10(d), 4, 96, -0.1, 1.1) + rng.normal(0, 3)), 1))
ref['dose'] = {'csv': 'dose_uM,response\n' + '\n'.join(str(a) + ',' + str(b) for a, b in zip(dose, y)) + '\n', 'fit': fit(dose, y)}
dose, y = [], []
for d in [1, 3, 10, 30, 100, 300, 1000]:
    for _ in range(2): dose.append(float(d)); y.append(round(float(m4(np.log10(d), 8, 100, 1.6, -1.4) + rng.normal(0, 3)), 1))
ref['inhib'] = {'csv': 'conc_nM,viability_pct\n' + '\n'.join(str(a) + ',' + str(b) for a, b in zip(dose, y)) + '\n', 'fit': fit(dose, y)}

with open(os.path.join(out, 'ref-analyses.json'), 'w', encoding='utf-8', newline='\n') as fh:
    json.dump(ref, fh, indent=1); fh.write('\n')
print('wrote', os.path.join(out, 'ref-analyses.json'))
