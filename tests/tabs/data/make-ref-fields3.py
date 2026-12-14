"""Reference values for check-fields3.js (item 87, round 12, 2026-12-08): made-up tables from more fields and what SciPy, statsmodels, NumPy and pandas
compute on them. Every table here is made up (a seeded random generator); nothing comes from real measurements.

- kin: enzyme kinetics (substrate_uM, replicate, rate_umol_min): Michaelis-Menten v = Vmax S / (Km + S) by scipy.optimize.curve_fit (least squares on the
  rates, absolute_sigma off): Vmax, Km, their standard errors and 95% intervals with t(n - 2)
- kin2: two conditions (none, inhibitor; S_mM, v0): the same per condition, each fitted on its own
- phys: a length and a squared period, each with its uncertainty column (length_err, period_sq_err): the straight line minimizing
  chi2 = sum (y - a - b x)^2 / (sy^2 + b^2 sx^2) (scipy.optimize.minimize_scalar on b, a in closed form), the covariance (J'J)^-1 of the normalized
  residuals, chi2 / nu and its p (chi2.sf); cross-checked against scipy.odr (unilinear, cov_beta) to 1e-5
- res: a temperature and a resistance with u_R (no x uncertainty): weighted least squares by statsmodels WLS (weights 1/u^2) with the scale fixed at 1
  (cov_type='fixed scale'): slope, intercept, their standard errors; chi2 = the weighted residual sum of squares
- pm: a voltage and a current written "2.10 +/- 0.12" in one cell: the values and uncertainties of the tidy copy (plain float parsing)
- qpcr: Ct per sample, gene and technical replicate (one Undetermined well): pandas means per sample and gene, dCt to GAPDH, ddCt to the control group's
  mean dCt, per group the mean and SD (n - 1) of ddCt and 2^-mean, Welch's t on dCt (scipy.stats.ttest_ind, equal_var=False)
- expr: 120 genes x 6 samples: the 50 rows of largest variance (ddof 1), in table order
- growth: OD600 over time per strain and replicate: the value is OD600, never the replicate number
Run: ~/.local/share/refstats-venv/bin/python -I -B make-ref-fields3.py <this folder>   (writes ref-fields3.json)
"""
import json, sys, os, warnings
import numpy as np, pandas as pd
from scipy import optimize, stats
import statsmodels.api as sm

rng = np.random.default_rng(1212)
out = {}

def mm_fit(S, v):
    f = lambda s, V, K: V * s / (K + s)
    p, cov = optimize.curve_fit(f, S, v, p0=[max(v), np.median(S)], maxfev=20000, xtol=1e-15, ftol=1e-15, gtol=1e-15)
    n = len(S); se = np.sqrt(np.diag(cov)); tq = stats.t.ppf(0.975, n - 2)
    res = v - f(S, *p); ss = float(res @ res); syy = float(((v - v.mean()) ** 2).sum())
    return {'n': n, 'vmax': p[0], 'km': p[1], 'seV': se[0], 'seK': se[1], 'ciV': [p[0] - tq * se[0], p[0] + tq * se[0]], 'ciK': [p[1] - tq * se[1], p[1] + tq * se[1]], 'r2': 1 - ss / syy}

# kinetics, one curve with triplicates
S = np.array([0.5, 1, 2, 4, 8, 16, 32, 64.0])
rows = [(s, r + 1, round(12.0 * s / (6.0 + s) * (1 + rng.normal(0, 0.05)), 4)) for s in S for r in range(3)]
kin = pd.DataFrame(rows, columns=['substrate_uM', 'replicate', 'rate_umol_min'])
out['kin'] = {'csv': kin.to_csv(index=False), 'fit': mm_fit(kin.substrate_uM.values, kin.rate_umol_min.values)}
# two conditions
rows = []
for c, a in [('none', 1.0), ('inhibitor', 3.0)]:
    for s in [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64]:
        rows.append((c, s, round(10.0 * s / (4.0 * a + s) * (1 + rng.normal(0, 0.04)), 4)))
kin2 = pd.DataFrame(rows, columns=['condition', 'S_mM', 'v0'])
out['kin2'] = {'csv': kin2.to_csv(index=False), 'fits': {c: mm_fit(g.S_mM.values, g.v0.values) for c, g in kin2.groupby('condition', sort=False)}, 'order': ['none', 'inhibitor']}

# physics: x and y with uncertainties
x = np.round(np.arange(0.1, 0.85, 0.1), 2); sx = np.full(len(x), 0.01); sy = np.round(0.02 + 0.03 * x, 3)
y = np.round(4.02 * x + 0.03 + rng.normal(0, 1, len(x)) * sy, 4)
phys = pd.DataFrame({'length_m': x, 'length_err': sx, 'period_sq_s2': y, 'period_sq_err': sy})
def eff(b):
    w = 1 / (sy ** 2 + b * b * sx ** 2); a = np.sum(w * (y - b * x)) / np.sum(w); return float(np.sum(w * (y - a - b * x) ** 2)), a
b0 = np.polyfit(x, y, 1, w=1 / sy)[0]
r = optimize.minimize_scalar(lambda b: eff(b)[0], bracket=(b0 - 0.5, b0, b0 + 0.5), tol=1e-15)
b = r.x; c2, a = eff(b); s2 = sy ** 2 + b * b * sx ** 2; s = np.sqrt(s2); e = y - a - b * x
J = np.c_[-1 / s, -x / s - e * b * sx ** 2 / (s2 * s)]; cov = np.linalg.inv(J.T @ J); n = len(x)
with warnings.catch_warnings():
    warnings.simplefilter('ignore')
    from scipy import odr
    o = odr.ODR(odr.RealData(x, y, sx=sx, sy=sy), odr.unilinear, beta0=[b, a]); o.set_job(fit_type=0); od = o.run()
assert abs(od.beta[0] - b) < 1e-6 * abs(b) and abs(od.cov_beta[0, 0] - cov[1, 1]) < 1e-4 * cov[1, 1], (od.beta, b, od.cov_beta, cov)
out['phys'] = {'csv': phys.to_csv(index=False), 'slope': b, 'intercept': a, 'seSlope': float(np.sqrt(cov[1, 1])), 'seIntercept': float(np.sqrt(cov[0, 0])), 'chi2': c2, 'df': n - 2, 'p': float(stats.chi2.sf(c2, n - 2)),
               'odr': {'slope': float(od.beta[0]), 'intercept': float(od.beta[1])}, 'pearson': float(stats.pearsonr(x, y)[0])}
# resistance against temperature, u_R only
T = np.array([280, 290, 300, 310, 320, 330.0]); u = np.array([0.3, 0.3, 0.4, 0.4, 0.5, 0.5])
R = np.round(100 * (1 + 0.0039 * (T - 273)) + rng.normal(0, 1, 6) * u, 3)
res = pd.DataFrame({'T_K': T, 'R_ohm': R, 'u_R': u})
w = sm.WLS(R, sm.add_constant(T), weights=1 / u ** 2).fit(cov_type='fixed scale')
chi = float(np.sum((R - w.fittedvalues) ** 2 / u ** 2))
out['res'] = {'csv': res.to_csv(index=False), 'slope': float(w.params[1]), 'intercept': float(w.params[0]), 'seSlope': float(w.bse[1]), 'seIntercept': float(w.bse[0]), 'chi2': chi, 'df': 4, 'p': float(stats.chi2.sf(chi, 4))}
# value +/- uncertainty in one cell
V = np.arange(1, 9); I = np.round(2.1 * V + rng.normal(0, 0.1, 8), 2); dI = np.round(0.1 + 0.02 * V, 2)
pm = 'voltage (V),current (mA)\n' + ''.join(f'{v:.2f} ± 0.05,{i:.2f} ± {d:.2f}\n' for v, i, d in zip(V, I, dI))
out['pm'] = {'csv': pm, 'head': ['voltage (V)', 'voltage (V) uncertainty', 'current (mA)', 'current (mA) uncertainty'], 'I': I.tolist(), 'dI': dI.tolist()}

# qPCR
rows = []
for grp, d6, dt in [('control', 0, 0), ('treated', 2.5, -1.2)]:
    for k in range(4):
        base = 18 + rng.normal(0, 0.4)
        for gene in ['GAPDH', 'IL6', 'TNF']:
            mu = base + {'GAPDH': 0, 'IL6': 10 - d6, 'TNF': 8 - dt}[gene] + (rng.normal(0, 0.3) if gene != 'GAPDH' else 0)
            for rep in range(3):
                rows.append([grp[:3] + str(k + 1), grp, gene, rep + 1, f'{mu + rng.normal(0, 0.12):.2f}'])
rows[13][4] = 'Undetermined'   # (con2, GAPDH? no: a TNF/IL6 well) one well with no Ct
q = pd.DataFrame(rows, columns=['sample', 'group', 'target', 'replicate', 'Ct'])
qn = q.assign(ct=pd.to_numeric(q.Ct, errors='coerce'))
m = qn.groupby(['sample', 'target'], sort=False).ct.mean().unstack()
grp = qn.groupby('sample', sort=False).group.first()
qo = {'csv': q.to_csv(index=False), 'und': int(qn.ct.isna().sum()), 'genes': {}}
for g in ['IL6', 'TNF']:
    d = (m[g] - m['GAPDH']); cm = d[grp == 'control'].mean(); dd = d - cm
    gs = {}
    for gp in ['control', 'treated']:
        x = dd[grp == gp]; gs[gp] = {'n': int(len(x)), 'mean': float(x.mean()), 'sd': float(x.std(ddof=1)), 'fold': float(2 ** -x.mean())}
    t = stats.ttest_ind(d[grp == 'treated'], d[grp == 'control'], equal_var=False)
    gs['treated']['t'] = float(t.statistic); gs['treated']['p'] = float(t.pvalue)
    qo['genes'][g] = {'ctrlMean': float(cm), 'dct': {s: float(v) for s, v in d.items()}, 'groups': gs}
out['qpcr'] = qo

# expression matrix
genes = [f'G{i:03d}' for i in range(1, 121)]; cols = ['ctrl_1', 'ctrl_2', 'ctrl_3', 'trt_1', 'trt_2', 'trt_3']
M = rng.normal(8, 1.5, (120, 1)) + rng.normal(0, 0.4, (120, 6)); M[:15, 3:] += 2.0; M[15:25, 3:] -= 1.5
ex = pd.DataFrame(np.round(M, 3), columns=cols); ex.insert(0, 'gene', genes)
v = ex[cols].var(axis=1, ddof=1).values; top = sorted(sorted(range(120), key=lambda i: (-v[i], i))[:50])
out['expr'] = {'csv': ex.to_csv(index=False), 'top': [genes[i] for i in top]}

# growth, long
t = np.arange(0, 24.5, 1.0); rows = []
for st_, K, r_ in [('WT', 1.3, 0.7), ('dX', 0.9, 0.45)]:
    for rep in (1, 2, 3):
        for tt in t: rows.append((tt, st_, rep, round(0.04 + (K - 0.04) / (1 + np.exp(-r_ * (tt - 9))) + rng.normal(0, 0.01), 4)))
out['growth'] = {'csv': pd.DataFrame(rows, columns=['time_h', 'strain', 'replicate', 'OD600']).to_csv(index=False)}

def clean(o):
    if isinstance(o, dict): return {k: clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)): return [clean(v) for v in o]
    if isinstance(o, (np.floating,)): return float(o)
    if isinstance(o, (np.integer,)): return int(o)
    return o
json.dump(clean(out), open(os.path.join(sys.argv[1], 'ref-fields3.json'), 'w'), indent=1)
print('ok')
