"""Reference values for the Data workspace's counts (contingency tables), its two measurements (correlation and regression) and the band of a
time course over unit means (2026-12-01). Made-up data only.

It writes seven made-up tables and their reference numbers:
- fixture-counts-rows-made-up.csv: worm_id (once each), strain (N2, daf-2, daf-16) and phenotype (normal, dumpy, roller): one row per worm,
  a 3 x 3 table with small expected counts.
- fixture-counts-dead-made-up.csv: worm_id, condition (control, drug), plate (3 plates per condition) and dead (1 = dead, 0 = alive) at one
  time point: one row per worm, a 2 x 2 table whose worms sit on plates.
- fixture-counts-wide-made-up.csv: condition (control, drug), plate, alive, dead: the number alive and dead on each plate (wide counts).
- fixture-counts-long-made-up.csv: genotype (wild type, mutant), phenotype (normal, defect), count: one row per cell (long counts), an
  expected count under 5.
- fixture-xy-units-made-up.csv: animal_id (20 animals, 3 rows each), body_length_um and speed_um_s: two measurements, units that repeat.
- fixture-xy-plain-made-up.csv: strain (N2, daf-2) with body_length_um and pumping_per_min, one row per worm.
- fixture-timecourse-dup-made-up.csv: mouse (8, in 2 groups), week (0 to 3), weight_g, two rows per mouse and week.
- ref-relations.json: for each table the numbers the workspace shows, and direct cases for Fisher's exact test and the chi-square test.

Run with the reference Python (SciPy 1.18.1, NumPy), outside any sandbox:
  ~/.local/share/refstats-venv/bin/python -I make-ref-relations.py <folder of this file>
Routes, said plainly (NumPy / SciPy, not the tab's code):
- The table of counts: numpy (rows in the order they first appear, columns too; a 0/1 column as 0 then 1 in order of appearance).
- Chi-square test of independence: scipy.stats.chi2_contingency(table, correction=False): statistic, pvalue, dof, expected_freq (no Yates
  correction, also for 2 x 2; Fisher's exact test is the 2 x 2 test that needs no large counts). Cramer's V:
  scipy.stats.contingency.association(table, method='cramer').
- Fisher's exact test (2 x 2 only): scipy.stats.fisher_exact(table) (two-sided: the sum of the probabilities of every table with the same
  margins that is as likely as the one observed or less, SciPy's definition), its statistic = the sample odds ratio.
- Odds ratio and its 95 % CI: scipy.stats.contingency.odds_ratio(table, kind='sample') and .confidence_interval(0.95) (the log odds ratio
  +- 1.96 standard errors, Woolf). Relative risk: scipy.stats.contingency.relative_risk(exposed_cases, exposed_total, control_cases,
  control_total) with .confidence_interval(0.95) (Katz's log method). The first group is the control, the second the exposed one; the table
  for the odds ratio is [[exposed event, exposed other], [control event, control other]]. Risk difference: the exposed group's share minus
  the control's, plain arithmetic (no interval: SciPy has none to check it against).
- Two measurements: scipy.stats.pearsonr (statistic, pvalue, confidence_interval(0.95)), scipy.stats.spearmanr (statistic, pvalue),
  scipy.stats.linregress (slope, intercept, rvalue, pvalue, stderr, intercept_stderr); the slope's 95 % CI = slope +- t.ppf(0.975, n - 2)
  stderr. With a unit column: one point per unit, the mean of its x and the mean of its y (numpy.mean).
  The 95 % confidence band of the fitted line, by another route than the editor's: X = [1, x], cov = s^2 (X'X)^-1 (numpy.linalg.inv),
  the fit's standard error at x0 = sqrt([1, x0] cov [1, x0]'), band = fit +- t.ppf(0.975, n - 2) times it.
- The time course over unit means: per group and week, each mouse's mean of its rows first, then numpy.mean, std(ddof=1), SEM = SD / sqrt(n)
  and the 95 % CI half-width t.ppf(0.975, n - 1) SEM.
"""
import csv, json, os, sys
import numpy as np
from scipy import stats
from scipy.stats.contingency import association, odds_ratio, relative_risk

here = sys.argv[1]
rng = np.random.default_rng(1201)
f = lambda v: None if v is None or not np.isfinite(v) else float(v)


def write(name, head, rows):
    with open(os.path.join(here, name), 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n')
        w.writerow(head)
        for r in rows: w.writerow(r)


def order(vals):
    out = []
    for v in vals:
        if v not in out: out.append(v)
    return out


def counts_of(rows, ri, ci, ki=None):   # rows: list of lists; ri, ci: column indexes; ki: a count column (else each row counts 1)
    R, C = order([r[ri] for r in rows]), order([r[ci] for r in rows])
    t = np.zeros((len(R), len(C)), dtype=np.int64)
    for r in rows: t[R.index(r[ri]), C.index(r[ci])] += int(r[ki]) if ki is not None else 1
    return R, C, t


def xt_ref(R, C, t, event=None):
    res = stats.chi2_contingency(t, correction=False)
    out = {'rows': R, 'cols': C, 'table': t.tolist(), 'n': int(t.sum()),
           'chi2': {'stat': f(res.statistic), 'df': int(res.dof), 'p': f(res.pvalue), 'expected': [[f(v) for v in r] for r in res.expected_freq]},
           'cramerV': f(association(t, method='cramer'))}
    if t.shape == (2, 2):
        e = C.index(event) if event is not None else 0
        o = 1 - e
        ctl, exp = t[0], t[1]   # the first group is the control
        T2 = np.array([[exp[e], exp[o]], [ctl[e], ctl[o]]])
        fe = stats.fisher_exact(T2)
        out['event'] = C[e]
        out['fisher'] = {'p': f(fe.pvalue), 'or': f(fe.statistic)}
        if (T2 > 0).all():
            orr = odds_ratio(T2, kind='sample'); ci = orr.confidence_interval(0.95)
            out['oddsRatio'] = {'v': f(orr.statistic), 'ci': [f(ci.low), f(ci.high)]}
        if exp[e] > 0 and ctl[e] > 0:
            rr = relative_risk(int(exp[e]), int(exp.sum()), int(ctl[e]), int(ctl.sum())); ci = rr.confidence_interval(0.95)
            out['relativeRisk'] = {'v': f(rr.relative_risk), 'ci': [f(ci.low), f(ci.high)]}
        out['riskDiff'] = f(exp[e] / exp.sum() - ctl[e] / ctl.sum())
        out['risk'] = [f(ctl[e] / ctl.sum()), f(exp[e] / exp.sum())]
    return out


ref = {'scipy': __import__('scipy').__version__, 'numpy': np.__version__, 'sets': {}}

# 1. one row per worm, 3 x 3
cells = {('N2', 'normal'): 30, ('N2', 'dumpy'): 4, ('N2', 'roller'): 2, ('daf-2', 'normal'): 18, ('daf-2', 'dumpy'): 12, ('daf-2', 'roller'): 5,
         ('daf-16', 'normal'): 22, ('daf-16', 'dumpy'): 3, ('daf-16', 'roller'): 9}
rows = [[s, p] for (s, p), k in cells.items() for _ in range(k)]
rows = [rows[i] for i in rng.permutation(len(rows))]
rows.sort(key=lambda r: ['N2', 'daf-2', 'daf-16'].index(r[0]))   # strains in this order, phenotypes mixed within
rows = [['w%03d' % (i + 1)] + r for i, r in enumerate(rows)]
write('fixture-counts-rows-made-up.csv', ['worm_id', 'strain', 'phenotype'], rows)
R, C, t = counts_of(rows, 1, 2)
ref['sets']['fixture-counts-rows-made-up.csv'] = xt_ref(R, C, t)

# 2. dead (0/1) per worm at one time point, worms on 3 plates per condition
rows = []
for cond, plates, dead in [('control', ['c1', 'c2', 'c3'], [2, 4, 3]), ('drug', ['d1', 'd2', 'd3'], [6, 8, 7])]:
    for p, k in zip(plates, dead):
        v = [1] * k + [0] * (14 - k)
        v = [v[i] for i in rng.permutation(len(v))]
        rows += [[cond, p, x] for x in v]
rows = [['w%03d' % (i + 1)] + r for i, r in enumerate(rows)]
write('fixture-counts-dead-made-up.csv', ['worm_id', 'condition', 'plate', 'dead'], rows)
R, C, t = counts_of([[r[1], str(r[3])] for r in rows], 0, 1)
ref['sets']['fixture-counts-dead-made-up.csv'] = xt_ref(R, C, t, event='1')
# the same counts per plate (each plate's share dead), the numbers a reader of the plates would use
ref['sets']['fixture-counts-dead-made-up.csv']['plates'] = {p: sum(1 for r in rows if r[2] == p and r[3] == 1) for p in order([r[2] for r in rows])}

# 3. wide counts: alive and dead per plate
rows = [['control', 'c1', 18, 2], ['control', 'c2', 16, 4], ['control', 'c3', 17, 3], ['drug', 'd1', 11, 9], ['drug', 'd2', 13, 7], ['drug', 'd3', 9, 11]]
write('fixture-counts-wide-made-up.csv', ['condition', 'plate', 'alive', 'dead'], rows)
long = [[r[0], 'alive', r[2]] for r in rows] + [[r[0], 'dead', r[3]] for r in rows]
R, C, t = counts_of(long, 0, 1, 2)
ref['sets']['fixture-counts-wide-made-up.csv'] = xt_ref(R, C, t, event='dead')

# 4. long counts with an expected count under 5
rows = [['wild type', 'normal', 18], ['wild type', 'defect', 2], ['mutant', 'normal', 7], ['mutant', 'defect', 9]]
write('fixture-counts-long-made-up.csv', ['genotype', 'phenotype', 'count'], rows)
R, C, t = counts_of(rows, 0, 1, 2)
ref['sets']['fixture-counts-long-made-up.csv'] = xt_ref(R, C, t, event='defect')


def xy_ref(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float)
    n = len(x)
    pr = stats.pearsonr(x, y); ci = pr.confidence_interval(0.95)
    sp = stats.spearmanr(x, y)
    lr = stats.linregress(x, y)
    tq = stats.t.ppf(0.975, n - 2)
    X = np.column_stack([np.ones(n), x]); beta = np.linalg.lstsq(X, y, rcond=None)[0]
    s2 = ((y - X @ beta) ** 2).sum() / (n - 2); cov = s2 * np.linalg.inv(X.T @ X)
    at = [float(v) for v in np.linspace(x.min(), x.max(), 5)]
    band = []
    for x0 in at:
        v = np.array([1, x0]); fit = v @ beta; se = np.sqrt(v @ cov @ v)
        band.append([f(fit - tq * se), f(fit + tq * se)])
    return {'n': n, 'pearson': {'r': f(pr.statistic), 'p': f(pr.pvalue), 'ci': [f(ci.low), f(ci.high)]},
            'spearman': {'rho': f(sp.statistic), 'p': f(sp.pvalue)},
            'linreg': {'slope': f(lr.slope), 'intercept': f(lr.intercept), 'seSlope': f(lr.stderr), 'seIntercept': f(lr.intercept_stderr),
                       'r2': f(lr.rvalue ** 2), 'p': f(lr.pvalue), 'slopeCi': [f(lr.slope - tq * lr.stderr), f(lr.slope + tq * lr.stderr)]},
            'bandAt': at, 'band': band}


# 5. two measurements of 20 animals, 3 rows each
rows = []
for a in range(20):
    L = 900 + rng.normal(0, 80)
    for k in range(3):
        bl = round(L + rng.normal(0, 25), 1)
        sp = round(0.12 * bl + 40 + rng.normal(0, 18), 1)
        rows.append(['a%02d' % (a + 1), bl, sp])
rows = [rows[i] for i in rng.permutation(len(rows))]
write('fixture-xy-units-made-up.csv', ['animal_id', 'body_length_um', 'speed_um_s'], rows)
ids = order([r[0] for r in rows])
mx = [float(np.mean([r[1] for r in rows if r[0] == a])) for a in ids]
my = [float(np.mean([r[2] for r in rows if r[0] == a])) for a in ids]
ref['sets']['fixture-xy-units-made-up.csv'] = {'units': xy_ref(mx, my), 'rows': xy_ref([r[1] for r in rows], [r[2] for r in rows]), 'unitIds': ids}

# 6. one row per worm, with a strain column
rows = []
for s, n0, base in [('N2', 16, 1050), ('daf-2', 14, 980)]:
    for _ in range(n0):
        bl = round(base + rng.normal(0, 60), 1)
        rows.append([s, bl, round(250 - 0.08 * bl + rng.normal(0, 9), 1)])
write('fixture-xy-plain-made-up.csv', ['strain', 'body_length_um', 'pumping_per_min'], rows)
ref['sets']['fixture-xy-plain-made-up.csv'] = {'all': xy_ref([r[1] for r in rows], [r[2] for r in rows]),
                                                'N2': xy_ref([r[1] for r in rows if r[0] == 'N2'], [r[2] for r in rows if r[0] == 'N2'])}

# 7. a time course with two rows per mouse and week: the band over the mice's means
rows = []
for m in range(8):
    g = 'control' if m < 4 else 'diet'
    w0 = 20 + rng.normal(0, 1.5)
    for wk in range(4):
        for rep in range(2):
            rows.append(['m%d' % (m + 1), g, wk, round(w0 + wk * (0.6 if g == 'control' else 1.2) + rng.normal(0, 0.4), 2)])
write('fixture-timecourse-dup-made-up.csv', ['mouse', 'group', 'week', 'weight_g'], rows)
tc = {}
for g in ['control', 'diet']:
    tc[g] = []
    for wk in range(4):
        ms = order([r[0] for r in rows if r[1] == g])
        u = np.array([np.mean([r[3] for r in rows if r[0] == m and r[2] == wk]) for m in ms])
        n = len(u); sd = u.std(ddof=1); sem = sd / np.sqrt(n)
        tc[g].append({'week': wk, 'n': n, 'mean': f(u.mean()), 'sd': f(sd), 'sem': f(sem), 'ci': f(stats.t.ppf(0.975, n - 1) * sem),
                      'rowMean': f(np.mean([r[3] for r in rows if r[1] == g and r[2] == wk])), 'rowSd': f(np.std([r[3] for r in rows if r[1] == g and r[2] == wk], ddof=1))})
ref['sets']['fixture-timecourse-dup-made-up.csv'] = tc

# direct cases: Fisher's exact test on 2 x 2 tables (symmetric ones, zeros, large counts) and chi-square on R x C tables
F = [[[8, 2], [1, 5]], [[3, 3], [3, 3]], [[5, 0], [0, 5]], [[0, 7], [4, 3]], [[1, 9], [11, 3]], [[10, 10], [10, 11]], [[2, 7], [8, 2]],
     [[20, 30], [35, 15]], [[120, 80], [95, 105]], [[1, 1], [1, 1]], [[6, 1], [1, 6]], [[0, 1], [1, 0]], [[4, 4], [4, 5]], [[7, 12], [3, 21]],
     [[50, 3], [40, 9]], [[13, 5], [5, 13]], [[2, 0], [0, 2]], [[9, 0], [3, 4]], [[15, 15], [5, 25]], [[300, 200], [250, 260]]]
ref['fisher'] = [{'t': t, 'p': f(stats.fisher_exact(t).pvalue), 'or': f(stats.fisher_exact(t).statistic) if np.isfinite(stats.fisher_exact(t).statistic) else ('inf' if stats.fisher_exact(t).statistic == np.inf else None)} for t in F]
X = [[[10, 20, 30], [6, 9, 17]], [[5, 5], [5, 5], [5, 6]], [[1, 2, 3, 4], [4, 3, 2, 1], [2, 2, 2, 2]], [[100, 50], [80, 70]], [[3, 0], [0, 3], [2, 2]]]
ref['chi2'] = []
for t in X:
    r = stats.chi2_contingency(np.array(t), correction=False)
    ref['chi2'].append({'t': t, 'stat': f(r.statistic), 'df': int(r.dof), 'p': f(r.pvalue), 'cramerV': f(association(np.array(t), method='cramer'))})

with open(os.path.join(here, 'ref-relations.json'), 'w') as fh: json.dump(ref, fh, indent=1)
print('wrote ref-relations.json:', len(ref['sets']), 'tables,', len(ref['fisher']), 'Fisher cases,', len(ref['chi2']), 'chi-square cases')
