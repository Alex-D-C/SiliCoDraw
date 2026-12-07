"""Reference values for the Data workspace's new table shapes (item 87, round 5; 2026-12-05).

Writes ref-shapes.json into the folder given (default: this script's folder). It holds the made-up tables themselves (as CSV text: check-shapes.js
writes them into its own fresh figures folder) and what NumPy / SciPy compute on them:
  outcomes   one row per mouse (id, diet, weight_g, glucose_mmol, insulin_ng_ml), two diets of 10: every outcome compared between the diets with
             scipy.stats.ttest_ind(equal_var=False) (Welch), the three p values corrected by Holm's method (its definition in NumPy)
  growth     time_h (0 to 12 h every 0.5 h) and one OD600 column per well (W01 to W06; W06 does not grow). Per well, on the points with OD above 0
             in time order: the steepest straight line through ln(OD) over 5 consecutive points (numpy.polyfit of degree 1 on every window; the first
             window wins a tie): its slope is the maximum specific growth rate mu (per h), the doubling time ln 2 / mu, the lag the time where that
             line reaches ln of the first OD ((ln OD_first - intercept) / mu, 0 when below 0); the maximum OD and its time; the area under the
             curve by the trapezoid rule (numpy.trapezoid). This is the "easy linear" method of Hall et al. 2014 without its widening step.
  plate      a 96-well plate (rows A to H, columns 1 to 12) of absorbances; the layout: columns 1 to 6 "control", 7 to 12 "drug". The list of wells
             (well, group, value, row, column) as CSV text, and Welch's t test of drug against control on the 48 + 48 wells
  nested     8 sites with 6 patients each, the group assigned per site: Welch's t test on the 8 site means (4 against 4)
Every value is made up (fixed seeds). SciPy 1.18.1 / NumPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-shapes.py
"""
import json, math, os, platform, sys
import numpy as np
import scipy
from scipy import stats

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8705)
f = lambda v: None if v is None or not np.isfinite(v) else float(v)
ref = {'about': 'Made by make-ref-shapes.py (NumPy, SciPy); made-up data; do not edit by hand.', 'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__}}

def holm(p):
    p = np.asarray(p, float); m = len(p); o = np.argsort(p, kind='stable'); adj = np.empty(m); run = 0.0
    for k, i in enumerate(o): run = max(run, min(1.0, (m - k) * p[i])); adj[i] = run
    return adj

def welch(a, b):
    r = stats.ttest_ind(a, b, equal_var=False); return {'t': f(r.statistic), 'df': f(r.df), 'p': f(r.pvalue)}

# several outcomes per mouse
rows = ['id,diet,weight_g,glucose_mmol,insulin_ng_ml']; data = {'chow': [], 'high_fat': []}
for d, sh in [('chow', 0), ('high_fat', 1)]:
    for i in range(10):
        v = [round(float(25 + 4 * sh + rng.normal(0, 2)), 1), round(float(6 + 0.6 * sh + rng.normal(0, 0.8)), 2), round(float(0.5 + 0.05 * sh + rng.normal(0, 0.15)), 3)]
        data[d].append(v); rows.append('m' + str(len(rows)).zfill(2) + ',' + d + ',' + ','.join(str(x) for x in v))
O = ['weight_g', 'glucose_mmol', 'insulin_ng_ml']; res = {}
for j, o in enumerate(O):
    a = [r[j] for r in data['chow']]; b = [r[j] for r in data['high_fat']]
    res[o] = dict(welch(a, b), means={'chow': f(np.mean(a)), 'high_fat': f(np.mean(b))})
adj = holm([res[o]['p'] for o in O])
for o, q in zip(O, adj): res[o]['pHolm'] = f(q)
ref['outcomes'] = {'csv': '\n'.join(rows) + '\n', 'outcomes': O, 'res': res}

# growth curves, one column per well
t = np.round(np.arange(0, 12.25, 0.5), 2)
def logistic(t, n0, K, mu, lag): return n0 + (K - n0) / (1 + np.exp(4 * mu * (lag - t) / (K - n0) + 2))
W = {}
for k, (K, mu, lag) in enumerate([(1.2, 0.35, 3.0), (1.1, 0.30, 3.5), (0.9, 0.25, 4.0), (1.3, 0.40, 2.5), (1.0, 0.33, 3.2)]):
    W['W0' + str(k + 1)] = [round(float(v * (1 + rng.normal(0, 0.015))), 4) for v in logistic(t, 0.05, K, mu, lag)]
W['W06'] = [round(float(0.05 + rng.normal(0, 0.002)), 4) for _ in t]
rows = ['time_h,' + ','.join(W)] + [str(float(t[i])) + ',' + ','.join(str(W[w][i]) for w in W) for i in range(len(t))]
G = {}
for w, y in W.items():
    y = np.array(y); keep = y > 0; tt, yy = t[keep], y[keep]; ly = np.log(yy); best = None
    for i in range(len(tt) - 4):
        s, a = np.polyfit(tt[i:i + 5], ly[i:i + 5], 1)
        if best is None or s > best[0]: best = (s, a, i)
    s, a, i = best; lag = (math.log(yy[0]) - a) / s if s > 0 else None
    G[w] = {'mu': f(s), 'doubling': f(math.log(2) / s) if s > 0 else None, 'lag': f(max(0.0, lag)) if lag is not None else None, 'from': f(tt[i]), 'to': f(tt[i + 4]),
            'max': f(yy.max()), 'tmax': f(tt[int(np.argmax(yy))]), 'auc': f(np.trapezoid(yy, tt)), 'fold': f(yy.max() / yy[0])}
ref['growth'] = {'csv': '\n'.join(rows) + '\n', 'wells': G}

# a 96-well plate, the layout by column
vals = [[round(float(0.2 + (0.15 if c >= 6 else 0) + rng.normal(0, 0.04)), 3) for c in range(12)] for r in range(8)]
rows = ['row,' + ','.join(str(c + 1) for c in range(12))] + [chr(65 + r) + ',' + ','.join(str(v) for v in vals[r]) for r in range(8)]
lst = ['well,group,value,row,column']
for r in range(8):
    for c in range(12): lst.append(chr(65 + r) + str(c + 1) + ',' + ('control' if c < 6 else 'drug') + ',' + str(vals[r][c]) + ',' + chr(65 + r) + ',' + str(c + 1))
ctl = [vals[r][c] for r in range(8) for c in range(6)]; drg = [vals[r][c] for r in range(8) for c in range(6, 12)]
ref['plate'] = {'csv': '\n'.join(rows) + '\n', 'wells': '\n'.join(lst) + '\n', 'welch': welch(ctl, drg), 'means': {'control': f(np.mean(ctl)), 'drug': f(np.mean(drg))}}

# patients nested in sites, the group assigned per site
rows = ['site,patient,group,score']; means = {'usual care': [], 'intervention': []}
for s in range(8):
    g = 'intervention' if s % 2 else 'usual care'; e = rng.normal(0, 3); v = []
    for p in range(6):
        x = round(float(70 + (4 if g == 'intervention' else 0) + e + rng.normal(0, 5)), 1); v.append(x); rows.append('site' + str(s + 1) + ',pt' + str(s * 6 + p + 1).zfill(2) + ',' + g + ',' + str(x))
    means[g].append(float(np.mean(v)))
ref['nested'] = {'csv': '\n'.join(rows) + '\n', 'welch': welch(means['usual care'], means['intervention']), 'siteMeans': {k: [f(x) for x in v] for k, v in means.items()}}

with open(os.path.join(out, 'ref-shapes.json'), 'w', encoding='utf-8', newline='\n') as fh:
    json.dump(ref, fh, indent=1); fh.write('\n')
print('wrote', os.path.join(out, 'ref-shapes.json'))
