"""Reference values for the recording sheets' phase 3 (item 80): a lifespan scoring count table read as survival, and a standard
curve's unknowns read off the line. Made-up data only.

Writes into the folder given (default: this script's folder):
  fixture-scoring-counts-made-up.csv  a count table as a daily scoring sheet writes it (day, date, plate, condition, dead, censored,
                                      censored_bagged, censored_lost, censored_end): 2 conditions (control, treated) x 3 plates x 25 animals,
                                      the animals' days drawn at random, then counted per plate and day. censored is the sum of its parts
                                      (bagged, lost, and the animals still alive at the last day scored, censored_end), as such a sheet writes it.
  fixture-stdcurve-made-up.csv        a standard curve sheet filled in: sample_id, conc_ng_ml (0, 0.5, 1, 2, 5, 10, two replicates each; the
                                      unknowns U01-U06 left blank), peak_area, note.
  ref-sheets.json                     for the count table: each condition's animals (n, deaths, censored), median survival with its 95 %
                                      interval, and the log-rank test of the two conditions; for the standard curve: the line, LOD and LOQ and
                                      each unknown's concentration read off the line.

Run with the reference Python (SciPy 1.18.1, NumPy, statsmodels 0.15), outside any sandbox:
  ~/.local/share/refstats-venv/bin/python -I make-ref-sheets.py <folder of this file>
Routes, said plainly (NumPy / SciPy / statsmodels, not the tab's code; lifelines is not installed):
- The count table is expanded to one row per animal here in NumPy, independently of the workspace (dead: an event on that day; censored: a
  censoring on that day; the parts of censored are never counted again).
- Kaplan-Meier median and its 95 % interval: scipy.stats.ecdf(CensoredData).sf, confidence_interval(0.95, method='log-log'), the first time at
  which the estimate (the lower, the upper limit) is 0.5 or below, as make-ref-effects.py does. statsmodels.duration.survfunc.SurvfuncRight
  gives the same median (checked here, asserted).
- Log-rank: scipy.stats.logrank (chi-square = statistic squared, p); statsmodels.duration.survfunc.survdiff gives the same (asserted).
- Unknowns: numpy.polyfit(x, y, 1) on the standards; concentration = (signal - intercept) / slope; the residual SD sqrt(SS / (n - 2)); LOD =
  3.3 sigma / slope, LOQ = 10 sigma / slope (ICH Q2(R2) 3.2.3.3), as make-ref-calibration.py.
"""
import csv, json, os, sys
import numpy as np
from scipy import stats
from statsmodels.duration.survfunc import SurvfuncRight, survdiff

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8003)
f = lambda v: None if v is None or not np.isfinite(v) else float(v)


def write(name, head, rows):
    with open(os.path.join(out, name), 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n'); w.writerow(head); w.writerows(rows)


# ---- the scoring count table: 2 conditions x 3 plates x 25 animals, scored every other day from day 4 to day 30 ----
DAYS = list(range(4, 31, 2))
animals = {'control': [], 'treated': []}
rows = []
for cond, scale in [('control', 13.0), ('treated', 17.0)]:
    for p in range(3):
        plate = ('C' if cond == 'control' else 'M') + str(p + 1)
        cells = {}
        for k in range(25):
            t = 4 + 2 * int(np.floor(rng.exponential(scale) / 2))
            why = ''
            if t > DAYS[-1]:
                t, why = DAYS[-1], 'end'                          # still alive at the last day scored: censored_end
            elif rng.random() < 0.08:
                why = 'bagged' if rng.random() < 0.6 else 'lost'  # censored that day
            c = cells.setdefault(t, {'dead': 0, 'bagged': 0, 'lost': 0, 'end': 0})
            if why: c[why] += 1
            else: c['dead'] += 1
            animals[cond].append((t, 0 if why else 1))
        for t in sorted(cells):
            c = cells[t]; cens = c['bagged'] + c['lost'] + c['end']
            rows.append([t, '2026-11-%02d' % (t - 3), plate, cond, c['dead'], cens, c['bagged'], c['lost'], c['end']])
rows.sort(key=lambda r: (r[0], r[2]))
write('fixture-scoring-counts-made-up.csv', ['day', 'date', 'plate', 'condition', 'dead', 'censored', 'censored_bagged', 'censored_lost', 'censored_end'], rows)

# expanded independently from the written table (not from `animals`): each count is that many animals
exp = {'control': [], 'treated': []}
with open(os.path.join(out, 'fixture-scoring-counts-made-up.csv'), newline='') as fh:
    for r in csv.DictReader(fh):
        exp[r['condition']] += [(int(r['day']), 1)] * int(r['dead']) + [(int(r['day']), 0)] * int(r['censored'])
for k in exp: assert sorted(exp[k]) == sorted(animals[k]), k


def cens(L):
    t = np.array([x[0] for x in L], float); e = np.array([x[1] for x in L])
    return stats.CensoredData(uncensored=t[e == 1], right=t[e == 0])


def median(L):
    sf = stats.ecdf(cens(L)).sf; q = sf.quantiles; p = sf.probabilities; ci = sf.confidence_interval(0.95, method='log-log')
    lo, hi = ci.low.probabilities, ci.high.probabilities
    first = lambda arr: next((float(q[i]) for i in range(len(q)) if np.isfinite(arr[i]) and arr[i] <= 0.5 + 1e-12), None)
    m = first(p)
    sm = SurvfuncRight(np.array([x[0] for x in L], float), np.array([x[1] for x in L], float))
    assert abs(sm.quantile(0.5) - m) < 1e-9, (sm.quantile(0.5), m)
    return {'n': len(L), 'deaths': int(sum(x[1] for x in L)), 'censored': int(sum(1 - x[1] for x in L)), 'median': m,
            'lo': first(np.where(np.isnan(lo) & (p == 0), 0.0, lo)), 'hi': first(np.where(np.isnan(hi) & (p == 0), 0.0, hi))}


lr = stats.logrank(cens(exp['control']), cens(exp['treated']))
tt = np.array([x[0] for k in ['control', 'treated'] for x in exp[k]], float); ee = np.array([x[1] for k in ['control', 'treated'] for x in exp[k]], float)
gg = np.array([k for k in ['control', 'treated'] for _ in exp[k]])
chi2_sm, p_sm = survdiff(tt, ee, gg)
assert abs(chi2_sm - lr.statistic ** 2) < 1e-8 and abs(p_sm - lr.pvalue) < 1e-10, (chi2_sm, lr.statistic ** 2, p_sm, lr.pvalue)
J = {'scipy': __import__('scipy').__version__, 'numpy': np.__version__, 'statsmodels': __import__('statsmodels').__version__, 'counts': {
    'file': 'fixture-scoring-counts-made-up.csv', 'rows': len(rows), 'plates': 6, 'groups': ['control', 'treated'],
    'animals': sum(len(v) for v in exp.values()), 'deaths': int(sum(x[1] for v in exp.values() for x in v)),
    'km': [median(exp['control']), median(exp['treated'])], 'logrank': {'chi2': f(lr.statistic ** 2), 'p': f(lr.pvalue)}}}

# ---- the standard curve with unknowns ----
L = [0, 0.5, 1, 2, 5, 10]; srows = []; xs = []; ys = []; i = 0
for c in L:
    for k in range(2):
        i += 1; y = round(42.0 + 118.0 * c + rng.normal(0, 9), 1); xs.append(c); ys.append(y)
        srows.append(['STD%02d' % i, c, y, 're-injected' if i == 7 else ''])
unk = [round(v, 1) for v in [60.0 + 118.0 * 0.12, 42.0 + 118.0 * 0.9, 42.0 + 118.0 * 3.3, 42.0 + 118.0 * 7.7, 42.0 + 118.0 * 13.0, 44.0]]
for k, y in enumerate(unk): srows.append(['U%02d' % (k + 1), '', y, 'diluted 1:2' if k == 2 else ''])
write('fixture-stdcurve-made-up.csv', ['sample_id', 'conc_ng_ml', 'peak_area', 'note'], srows)
x = np.array(xs, float); y = np.array(ys, float); b, a = np.polyfit(x, y, 1); res = y - (a + b * x); s = float(np.sqrt(np.sum(res ** 2) / (len(x) - 2)))
lod, loq = 3.3 * s / b, 10 * s / b
U = []
for k, yy in enumerate(unk):
    c = (yy - a) / b
    U.append({'id': 'U%02d' % (k + 1), 'signal': yy, 'conc': f(c), 'flag': 'outside' if c < min(xs) or c > max(xs) else 'lod' if c < lod else 'loq' if c < loq else ''})
J['stdcurve'] = {'file': 'fixture-stdcurve-made-up.csv', 'slope': f(b), 'intercept': f(a), 'sres': s, 'lod': f(lod), 'loq': f(loq), 'n': len(xs), 'unknowns': U}
with open(os.path.join(out, 'ref-sheets.json'), 'w') as fh:
    json.dump(J, fh, indent=1)
print(json.dumps(J, indent=1))
