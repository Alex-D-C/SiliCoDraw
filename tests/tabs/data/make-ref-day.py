"""Reference values for the Data workspace's day build (2026-11-27): computed columns, a test on a computed column, and a table read as
one column per group. Made-up data only (fixture-made-up.csv, fixture-wide-made-up.csv).

Run with the reference Python (SciPy 1.18.1, NumPy), outside any sandbox:
  ~/.local/share/refstats-venv/bin/python -I make-ref-day.py fixture-made-up.csv fixture-wide-made-up.csv ref-day.json
Routes, said plainly (each is NumPy / SciPy / the standard library, not the tab's code):
- functions: numpy.log10, numpy.log, numpy.log2, numpy.sqrt, numpy.exp, abs
- aggregates within each group: numpy.mean, numpy.median, numpy.std(ddof=1), len, sum; missing values left out
- round(x, d): decimal.Decimal(repr(x)).quantize(..., ROUND_HALF_UP), i.e. half away from zero on the number as written
- a missing input, division by zero, a log of a value <= 0: missing (None)
- tests: scipy.stats.ttest_ind(equal_var=False) with Holm written out (as make-ref.py), scipy.stats.kruskal
- descriptives as make-ref.py: numpy mean, std ddof=1, percentile 'linear', median; CI with scipy.stats.t.ppf
"""
import csv, io, json, math, sys
from decimal import Decimal, ROUND_HALF_UP
import numpy as np
from scipy import stats

long_src, wide_src, out = sys.argv[1], sys.argv[2], sys.argv[3]
MISS = {'', 'na', 'n/a', '#n/a', 'nan', '-', 'null'}

def num(s):
    s = s.strip()
    if s.lower() in MISS: return None
    try: return float(s)
    except ValueError: return None

rows = list(csv.reader(io.StringIO(open(long_src, encoding='utf-8').read())))
head, body = rows[0], rows[1:]
G, V = head.index('group'), head.index('value')
grp = [r[G].strip() for r in body]
val = [num(r[V]) for r in body]
order = []
for g, v in zip(grp, val):
    if v is not None and g not in order: order.append(g)

def within(fn):   # an aggregate of value within each row's group (missing values left out)
    by = {g: [v for gg, v in zip(grp, val) if gg == g and v is not None] for g in set(grp)}
    return [fn(by[g]) if by[g] else None for g in grp]

def rnd(x, d):
    q = Decimal(1).scaleb(-d)
    return float(Decimal(repr(x)).quantize(q, rounding=ROUND_HALF_UP))

def m(f):   # apply f to each value; None stays None
    return [None if v is None else f(v) for v in val]

mean_g = within(lambda x: float(np.mean(x)))
sd_g = within(lambda x: float(np.std(x, ddof=1)) if len(x) > 1 else None)
med_g = within(lambda x: float(np.median(x)))
n_g = within(len)
ctrl = [v for g, v in zip(grp, val) if g == 'control' and v is not None]
mean_ctrl = float(np.mean(ctrl))
mean_all = float(np.mean([v for v in val if v is not None]))

def safe_log(f):
    return lambda v: None if v <= 0 else float(f(v))

FORMULAS = [
    ['log10(value)', m(safe_log(np.log10))],
    ['ln(value)', m(safe_log(np.log))],
    ['log2(value)', m(safe_log(np.log2))],
    ['sqrt(value)', m(lambda v: float(np.sqrt(v)))],
    ['exp(value / 10)', m(lambda v: float(np.exp(v / 10)))],
    ['abs(value - 20)', m(lambda v: abs(v - 20))],
    ['100 * value / mean(value, group == "control")', m(lambda v: 100 * v / mean_ctrl)],
    ['(value - mean(value)) / sd(value)', [None if v is None or sd is None else (v - mu) / sd for v, mu, sd in zip(val, mean_g, sd_g)]],
    ['value - median(value)', [None if v is None else v - md for v, md in zip(val, med_g)]],
    ['n(value)', [float(n) for n in n_g]],   # the group's count, also on a row whose own value is missing (it does not read that value)
    ['value - mean(value, all)', m(lambda v: v - mean_all)],
    ['round(value, 0)', m(lambda v: rnd(v, 0))],
    ['round(value / 3, 2)', m(lambda v: rnd(v / 3, 2))],
    ['round(value * 10, -1)', m(lambda v: rnd(v * 10, -1))],
    ['if(value > 20, 1, 0)', m(lambda v: 1.0 if v > 20 else 0.0)],
    ['if(contaminated == "yes", value, value * 2)', [None if v is None else (v if c.strip() == 'yes' else v * 2) for v, c in zip(val, [r[head.index('contaminated')] for r in body])]],
    ['ln(value - 20)', m(lambda v: None if v - 20 <= 0 else float(np.log(v - 20)))],
    ['value / (value - value)', m(lambda v: None)],
    ['2 ^ 3 + -value', m(lambda v: 8 - v)],
    ['isna(value)', [1.0 if v is None else 0.0 for v in val]],
]

def holm(ps):
    k = len(ps); o = sorted(range(k), key=lambda i: ps[i]); res = [0.0] * k; run = 0.0
    for r, i in enumerate(o):
        run = max(run, min(1.0, (k - r) * ps[i])); res[i] = run
    return res

def welch_pairs(groups):
    pairs = [(i, j) for i in range(len(groups)) for j in range(i + 1, len(groups))]
    ps, outp = [], []
    for a, b in pairs:
        r = stats.ttest_ind(groups[a], groups[b], equal_var=False); ps.append(float(r.pvalue)); outp.append({'a': a, 'b': b, 'stat': float(r.statistic), 'p': float(r.pvalue)})
    for q, v in zip(outp, holm(ps)): q['padj'] = v
    return outp

def describe(x):
    x = np.array(x); n = len(x); mu = float(np.mean(x)); sd = float(np.std(x, ddof=1)); sem = sd / math.sqrt(n); tq = float(stats.t.ppf(0.975, n - 1))
    return {'n': n, 'mean': mu, 'sd': sd, 'sem': sem, 'ci': [mu - tq * sem, mu + tq * sem], 'median': float(np.median(x)),
            'q1': float(np.percentile(x, 25)), 'q3': float(np.percentile(x, 75)), 'min': float(x.min()), 'max': float(x.max())}

lv = FORMULAS[0][1]
lgroups = [[x for g, x in zip(grp, lv) if g == gg and x is not None] for gg in order]

# the wide fixture: one column per group
wrows = list(csv.reader(io.StringIO(open(wide_src, encoding='utf-8').read())))
whead, wbody = [h.strip() for h in wrows[0]], wrows[1:]
wgroups = [[num(r[j]) for r in wbody if j < len(r) and num(r[j]) is not None] for j in range(len(whead))]
kw = stats.kruskal(*wgroups)

ref = {'about': 'Made-up data. Reference values from make-ref-day.py; SciPy ' + __import__('scipy').__version__ + ', NumPy ' + np.__version__ + '.',
       'order': order,
       'formulas': [{'formula': f, 'values': v} for f, v in FORMULAS],
       'welchOnLog10': welch_pairs(lgroups),
       'wide': {'groups': whead, 'describe': [describe(x) for x in wgroups], 'kruskal': {'stat': float(kw.statistic), 'p': float(kw.pvalue)}, 'welch': welch_pairs(wgroups)}}
json.dump(ref, open(out, 'w'), indent=1)
print('wrote', out, len(FORMULAS), 'formulas; wide groups', whead, 'kruskal p', kw.pvalue)
