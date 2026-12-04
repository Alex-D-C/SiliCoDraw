"""Reference values for the Data workspace tab (item 27, first version, 2026-11-26). Made-up data only (fixture-made-up.csv).

Run with the reference Python (SciPy 1.18.1, NumPy), outside any sandbox:
  ~/.local/share/refstats-venv/bin/python -I make-ref.py fixture-made-up.csv ref.json
It writes ref.json: for each case (an exclusion rule and hand exclusions), the rows excluded, the descriptives per group
(all data and with the exclusions in force) and the test results, plus the SHA-256 of the file and of the values' canonical text.
The check (check.js) compares the tab's own numbers with these. Routes, said plainly:
- descriptives: numpy (mean, std ddof=1, percentile 'linear' = R type 7, median), sem = sd / sqrt(n), the 95 % CI with scipy.stats.t.ppf
- Tukey's fences: numpy.percentile 'linear'; modified z-score: scipy.stats.median_abs_deviation (scale=1)
- tests: scipy.stats.ttest_ind (equal_var False / True), mannwhitneyu (method='exact': the fixture has no ties), f_oneway, tukey_hsd,
  kruskal; Holm's adjustment written out here (step-down with the running maximum), Benjamini-Hochberg = scipy.stats.false_discovery_control
- fingerprints: hashlib.sha256
"""
import csv, hashlib, io, json, math, sys
import numpy as np
from scipy import stats

src, out = sys.argv[1], sys.argv[2]
raw = open(src, 'rb').read()
text = raw.decode('utf-8')
rows = list(csv.reader(io.StringIO(text)))
head, body = rows[0], rows[1:]
MISS = {'', 'na', 'n/a', '#n/a', 'nan', '-', 'null'}

def num(s):
    s = s.strip()
    if s.lower() in MISS: return None
    try: return float(s)
    except ValueError: return None

def js_num(x):   # ECMAScript's String(number) for the values in this fixture (no exponents)
    r = repr(float(x))
    return r[:-2] if r.endswith('.0') else r

# the canonical text of the values (design 3.3): headers, then n:/t:/m: cells joined by tab, rows by line feed
kinds = []
for j in range(len(head)):
    col = [r[j].strip() for r in body]
    nums = [num(v) for v in col if v.lower() not in MISS]
    kinds.append('number' if nums and all(v is not None for v in nums) else 'text')
lines = ['\t'.join(h.strip() for h in head)]
for r in body:
    cells = []
    for j, v in enumerate(r):
        v = v.strip()
        if v.lower() in MISS: cells.append('m:')
        elif kinds[j] == 'number': cells.append('n:' + js_num(float(v)))
        else: cells.append('t:' + v)
    lines.append('\t'.join(cells))
canon = '\n'.join(lines)

G, V = head.index('group'), head.index('value')
valid = [(i + 1, r[G].strip(), num(r[V])) for i, r in enumerate(body) if r[G].strip().lower() not in MISS and num(r[V]) is not None]
order = []
for _, g, _ in valid:
    if g not in order: order.append(g)

def rule_out(rule):
    out = set()
    if not rule: return out
    if rule['kind'] == 'criterion':
        c = head.index(rule['col'])
        for i, r in enumerate(body):
            if r[c].strip() == rule['value']: out.add(i + 1)
        return out
    if rule['kind'] == 'cut':
        for n, g, v in valid:
            if rule['op'] == '>' and v > rule['value']: out.add(n)
        return out
    for g in order:
        rs = [(n, v) for n, gg, v in valid if gg == g]
        x = np.array([v for _, v in rs])
        if rule['kind'] == 'tukey':
            q1, q3 = np.percentile(x, 25), np.percentile(x, 75); k = rule['k']; lo, hi = q1 - k * (q3 - q1), q3 + k * (q3 - q1)
            out |= {n for n, v in rs if v < lo or v > hi}
        elif rule['kind'] == 'mad':
            med = np.median(x); mad = stats.median_abs_deviation(x, scale=1.0)
            if mad > 0: out |= {n for n, v in rs if abs(0.6745 * (v - med) / mad) > 3.5}
    return out

def describe(x):
    x = np.array(x); n = len(x); m = float(np.mean(x)); sd = float(np.std(x, ddof=1)); sem = sd / math.sqrt(n); tq = float(stats.t.ppf(0.975, n - 1))
    return {'n': n, 'mean': m, 'sd': sd, 'sem': sem, 'ci': [m - tq * sem, m + tq * sem], 'median': float(np.median(x)),
            'q1': float(np.percentile(x, 25)), 'q3': float(np.percentile(x, 75)), 'min': float(x.min()), 'max': float(x.max())}

def holm(ps):
    m = len(ps); o = sorted(range(m), key=lambda i: ps[i]); out = [0.0] * m; run = 0.0
    for r, i in enumerate(o):
        run = max(run, min(1.0, (m - r) * ps[i])); out[i] = run
    return out

def tests(groups, test, correct):
    pairs = [(i, j) for i in range(len(groups)) for j in range(i + 1, len(groups))]
    res = {'pairs': []}
    if test in ('welch', 'student', 'mannwhitney'):
        ps = []
        for a, b in pairs:
            if test == 'mannwhitney': r = stats.mannwhitneyu(groups[a], groups[b], alternative='two-sided', method='exact'); st = float(r.statistic)
            else: r = stats.ttest_ind(groups[a], groups[b], equal_var=(test == 'student')); st = float(r.statistic)
            ps.append(float(r.pvalue)); res['pairs'].append({'a': a, 'b': b, 'stat': st, 'p': float(r.pvalue)})
        adj = holm(ps) if correct == 'holm' else [float(v) for v in stats.false_discovery_control(ps)] if correct == 'bh' else ps
        for q, v in zip(res['pairs'], adj): q['padj'] = v
    elif test == 'anova':
        r = stats.f_oneway(*groups); res['overall'] = {'stat': float(r.statistic), 'p': float(r.pvalue)}
        t = stats.tukey_hsd(*groups)
        for a, b in pairs: res['pairs'].append({'a': a, 'b': b, 'p': float(t.pvalue[a][b]), 'padj': float(t.pvalue[a][b])})
    elif test == 'kruskal':
        r = stats.kruskal(*groups); res['overall'] = {'stat': float(r.statistic), 'p': float(r.pvalue)}
    return res

CASES = [
    {'id': 'none', 'rule': None, 'hand': [], 'tests': [['welch', 'holm'], ['student', 'bh'], ['mannwhitney', 'holm'], ['anova', 'none'], ['kruskal', 'holm']]},
    {'id': 'tukey15', 'rule': {'kind': 'tukey', 'k': 1.5}, 'hand': [], 'tests': [['welch', 'holm'], ['anova', 'none']]},
    {'id': 'tukey3', 'rule': {'kind': 'tukey', 'k': 3}, 'hand': [], 'tests': [['welch', 'holm']]},
    {'id': 'mad', 'rule': {'kind': 'mad'}, 'hand': [], 'tests': [['welch', 'holm'], ['kruskal', 'holm']]},
    {'id': 'criterion', 'rule': {'kind': 'criterion', 'col': 'contaminated', 'op': '==', 'value': 'yes'}, 'hand': [], 'tests': [['welch', 'holm']]},
    {'id': 'cut', 'rule': {'kind': 'cut', 'op': '>', 'value': 30}, 'hand': [13], 'tests': [['welch', 'holm'], ['mannwhitney', 'holm']]},
    {'id': 'hand', 'rule': None, 'hand': [9, 13], 'tests': [['welch', 'holm'], ['anova', 'none']]},
]
ref = {'about': 'Made-up data (fixture-made-up.csv). Reference values from make-ref.py; SciPy ' + __import__('scipy').__version__ + ', NumPy ' + np.__version__ + '.',
       'sha256File': hashlib.sha256(raw).hexdigest(), 'canon': canon, 'sha256Values': hashlib.sha256(canon.encode('utf-8')).hexdigest(),
       'order': order, 'cases': []}
for c in CASES:
    ex = rule_out(c['rule']) | set(c['hand'])
    allg = [[v for _, gg, v in valid if gg == g] for g in order]
    keep = [[v for n, gg, v in valid if gg == g and n not in ex] for g in order]
    ref['cases'].append({**c, 'excluded': sorted(ex), 'ruleExcluded': sorted(rule_out(c['rule'])),
                         'describeAll': [describe(x) for x in allg], 'describeKept': [describe(x) for x in keep],
                         'results': [{'test': t, 'correct': k, 'all': tests(allg, t, k), 'kept': tests(keep, t, k)} for t, k in c['tests']]})
json.dump(ref, open(out, 'w'), indent=1)
print('wrote', out, len(ref['cases']), 'cases; excluded:', {c['id']: c['excluded'] for c in ref['cases']})
