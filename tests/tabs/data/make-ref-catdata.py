"""Reference values for the Data workspace on tables of counts (round catdata, 2026-12-09).

Writes ref-catdata.json into the folder given (default: this script's folder): made-up tables (as CSV text: check-catdata.js writes them into
its own fresh figures folder) and what SciPy / statsmodels / NumPy compute on them. Every value is made up (fixed seed).
  transport  one row per respondent: region (North, South, East, West) x mode (car, bus, bike), rows shuffled: nominal, no trend.
  smoking    one row per person: age_band (18-29, 30-44, 45-64, 65+, rows shuffled, so the bands first appear out of order) x smoker (yes, no):
             the bands are ordered, the outcome has two values: the Cochran-Armitage test for trend.
  pain       a ready cross table: pain_level (none, mild, moderate, severe) on the rows, improved, no_change, worse as columns of counts: both
             ordered: the linear-by-linear association test.
  likert     one row per respondent: age_group (18-34, 35-54, 55+) and satisfaction in words (Very dissatisfied ... Very satisfied): counted
             through "Share of each answer", both ordered.
  sparse2    one row per animal: treatment (control, drug) x tumor (yes, no) with small counts: expected counts under 5, Cochran's rule not met,
             Fisher's exact test reported.
  sparse3    one row per plant: population (A, B, C) x genotype (AA, AB, BB) with small counts: the rule not met and no exact test for 3 x 3.
  cohort     a ready 2 x 2 table: exposure (exposed, unexposed) with disease and no_disease as columns of counts.
The order of the categories: as they first appear in the file, except that categories read as ordered (age bands, a scale's words, severity,
a change) that do not already appear in their order (rising or falling) are put in rising order. The 2 x 2 tables put the reference group
(control, unexposed) first; the event is the first outcome unless named (yes, dead ...), as the workspace reads it.
Routes:
- chi-square test of independence: scipy.stats.chi2_contingency(t, correction=False): statistic, pvalue, dof, expected_freq.
- Cramer's V: scipy.stats.contingency.association(t, method='cramer') (the usual form, not bias corrected).
- phi (2 x 2, signed): numpy.corrcoef of the two 0/1 indicators of every counted row (the second group = 1, the event = 1); its size equals
  association(t, method='cramer'), asserted.
- adjusted (standardized) residuals: statsmodels Table(t, shift_zeros=False).standardized_resids (its default adds 0.5 to every cell of a table with a 0), (O - E) / sqrt(E (1 - row share) (1 - column share)); asserted
  equal to that formula in NumPy. A cell is flagged when |r| > 2.
- Cochran's rule of thumb: no expected count under 1 and no more than 20 % of them under 5 (plain arithmetic on expected_freq).
- Fisher's exact test (2 x 2): scipy.stats.fisher_exact(t) (two-sided). Odds ratio and relative risk with 95 % intervals: statsmodels
  Table2x2 on [[second group: event, other], [first group: event, other]]: oddsratio, oddsratio_confint() (Woolf), riskratio,
  riskratio_confint() (Katz, on the log scale); asserted equal to scipy.stats.contingency.odds_ratio(kind='sample') and relative_risk.
- trend: statsmodels Table(t, shift_zeros=False).test_ordinal_association() with equally spaced scores in the order shown (the linear-by-linear association test;
  for a table with two outcomes or two groups this is the Cochran-Armitage test in its permutation form): zscore, pvalue; M2 = z ** 2 asserted
  equal to (N - 1) r ** 2 from numpy.corrcoef of the scores of every counted row.
- mosaic: each group's width = its total / N, each tile's height = its count / the group's total (plain arithmetic).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-catdata.py
"""
import io, csv as csvmod, json, os, platform, sys, warnings
import numpy as np
import scipy
import statsmodels
from scipy import stats
from scipy.stats import contingency
from statsmodels.stats.contingency_tables import Table, Table2x2

warnings.filterwarnings('ignore')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(20261209)
ref = {'about': 'Made by make-ref-catdata.py (SciPy, statsmodels, NumPy); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__, 'statsmodels': statsmodels.__version__},
       'sets': {}, 'direct': []}


def csv(rows):
    b = io.StringIO(); w = csvmod.writer(b, lineterminator='\n')
    for r in rows: w.writerow(r)
    return b.getvalue()


def close(a, b, tol=1e-10):
    return abs(a - b) <= tol * max(1.0, abs(a), abs(b))


def resid(t):
    t = np.asarray(t, float); n = t.sum(); r = t.sum(1, keepdims=True); c = t.sum(0, keepdims=True); E = r * c / n
    return (t - E) / np.sqrt(E * (1 - r / n) * (1 - c / n))


def trend(t):
    t = np.asarray(t, int); o = Table(t, shift_zeros=False).test_ordinal_association()
    rows, cols = [], []
    for i in range(t.shape[0]):
        for j in range(t.shape[1]): rows += [i] * t[i, j]; cols += [j] * t[i, j]
    r = np.corrcoef(rows, cols)[0, 1]; m2 = (t.sum() - 1) * r * r
    assert close(m2, o.zscore ** 2, 1e-9), (m2, o.zscore)
    return {'z': float(o.zscore), 'm2': float(o.zscore ** 2), 'p': float(o.pvalue), 'r': float(r)}


def analyze(t, trend_kind=None, ev=0):
    """t in the order shown (rows = groups, columns = outcomes). trend_kind: None, 'row' / 'col' (one ordered, the other with 2), 'both'."""
    t = np.asarray(t, int)
    chi = stats.chi2_contingency(t, correction=False)
    E = chi.expected_freq; R = resid(t); Rs = np.asarray(Table(t, shift_zeros=False).standardized_resids)
    assert np.allclose(R, Rs, rtol=1e-12, atol=1e-12)
    low = int((E < 5).sum()); cells = E.size
    o = {'table': t.tolist(), 'n': int(t.sum()), 'chi2': {'stat': float(chi.statistic), 'p': float(chi.pvalue), 'df': int(chi.dof), 'expected': E.tolist()},
         'cramerV': float(contingency.association(t, method='cramer')), 'resid': Rs.tolist(),
         'flag': [[(1 if v > 2 else -1 if v < -2 else 0) for v in row] for row in Rs.tolist()],
         'low': low, 'under1': int((E < 1).sum()), 'cochran': bool((E >= 1).all() and low <= 0.2 * cells),
         'mosaic': {'widths': (t.sum(1) / t.sum()).tolist(), 'heights': (t / t.sum(1, keepdims=True)).tolist()}}
    if t.shape[1] == 2: o['event'] = ev   # (the outcome counted as the event: its column)
    if t.shape == (2, 2):
        o2 = 1 - ev; c0, c1 = t[0], t[1]; T2 = np.array([[c1[ev], c1[o2]], [c0[ev], c0[o2]]])
        f = stats.fisher_exact(t); o['fisher'] = float(f.pvalue)
        x = Table2x2(T2)
        g, e = [], []
        for i, row in enumerate(t):
            for j, v in enumerate(row): g += [i] * v; e += [1 if j == ev else 0] * v
        phi = float(np.corrcoef(g, e)[0, 1]); assert close(abs(phi), o['cramerV'], 1e-12); o['phi'] = phi
        if (T2 > 0).all():
            ci = x.oddsratio_confint(); o['oddsRatio'] = {'v': float(x.oddsratio), 'ci': [float(ci[0]), float(ci[1])]}
            so = contingency.odds_ratio(T2, kind='sample'); sc = so.confidence_interval(0.95); assert close(so.statistic, x.oddsratio) and close(sc.low, ci[0]) and close(sc.high, ci[1])
        if c1[ev] > 0 and c0[ev] > 0:
            ci = x.riskratio_confint(); o['relativeRisk'] = {'v': float(x.riskratio), 'ci': [float(ci[0]), float(ci[1])]}
            rr = contingency.relative_risk(int(c1[ev]), int(c1.sum()), int(c0[ev]), int(c0.sum())); rc = rr.confidence_interval(0.95); assert close(rr.relative_risk, x.riskratio) and close(rc.low, ci[0]) and close(rc.high, ci[1])
    if trend_kind: o['trend'] = dict(trend(t), kind=trend_kind)
    return o


def rows_of(spec, rowname, colname, idname=None, idbase=1):
    """spec: [(row label, col label, count)] -> shuffled rows of one counted thing each"""
    L = []
    for r, c, k in spec: L += [(r, c)] * k
    L = [L[i] for i in rng.permutation(len(L))]
    head = ([idname] if idname else []) + [rowname, colname]
    return [head] + [([str(idbase + i)] if idname else []) + [r, c] for i, (r, c) in enumerate(L)]


def appear(rows, k):
    seen = []
    for r in rows[1:]:
        if r[k] not in seen: seen.append(r[k])
    return seen


def table_of(rows, rk, ck, R, K):
    t = np.zeros((len(R), len(K)), int)
    for r in rows[1:]: t[R.index(r[rk]), K.index(r[ck])] += 1
    return t


S = ref['sets']
# 1. transport: nominal 4 x 3
spec = [('North', 'car', 30), ('North', 'bus', 10), ('North', 'bike', 10), ('South', 'car', 20), ('South', 'bus', 25), ('South', 'bike', 5),
        ('East', 'car', 15), ('East', 'bus', 15), ('East', 'bike', 20), ('West', 'car', 25), ('West', 'bus', 12), ('West', 'bike', 8)]
rows = rows_of(spec, 'region', 'mode', 'respondent_id'); R, K = appear(rows, 1), appear(rows, 2)
S['transport'] = dict(file='made-up-catdata-transport.csv', csv=csv(rows), row='region', col='mode', rows=R, cols=K, **analyze(table_of(rows, 1, 2, R, K)))
# 2. smoking: ordered age bands x yes / no (shuffled: the bands first appear out of order, so they are put in order)
spec = [('18-29', 'yes', 12), ('18-29', 'no', 48), ('30-44', 'yes', 18), ('30-44', 'no', 42), ('45-64', 'yes', 24), ('45-64', 'no', 36), ('65+', 'yes', 27), ('65+', 'no', 23)]
rows = rows_of(spec, 'age_band', 'smoker', 'person_id'); R0, K = appear(rows, 1), appear(rows, 2)
R = ['18-29', '30-44', '45-64', '65+']; assert R0 != R and R0 != R[::-1], R0   # (the seed gives an order that must be sorted)
ev = K.index('yes')
S['smoking'] = dict(file='made-up-catdata-smoking.csv', csv=csv(rows), row='age_band', col='smoker', rows=R, cols=K, appear=R0, **analyze(table_of(rows, 1, 2, R, K), 'row', ev))
# 3. pain: a ready cross table, both ordered (rows none ... severe as written; columns improved, no_change, worse as written: falling, kept)
t = [[30, 12, 3], [25, 15, 6], [15, 18, 10], [8, 14, 16]]; R, K = ['none', 'mild', 'moderate', 'severe'], ['improved', 'no_change', 'worse']
S['pain'] = dict(file='made-up-catdata-pain.csv', csv=csv([['pain_level'] + K] + [[r] + [str(v) for v in t[i]] for i, r in enumerate(R)]), row='pain_level', col='', wcols=K, rows=R, cols=K, **analyze(t, 'both'))
# 4. likert: age_group x satisfaction words, both ordered (the answers put in the scale's order)
lv = ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied']
cnt = {'18-34': [4, 8, 10, 14, 9], '35-54': [6, 9, 12, 10, 6], '55+': [11, 12, 9, 6, 3]}
spec = [(g, lv[j], c[j]) for g, c in cnt.items() for j in range(5)]
rows = rows_of(spec, 'age_group', 'satisfaction', 'respondent'); R0, K0 = appear(rows, 1), appear(rows, 2)
R = ['18-34', '35-54', '55+'] if (R0 != ['18-34', '35-54', '55+'] and R0 != ['55+', '35-54', '18-34']) else R0
S['likert'] = dict(file='made-up-catdata-likert.csv', csv=csv(rows), row='age_group', col='satisfaction', rows=R, cols=lv, appear=R0, appearCols=K0, **analyze(table_of(rows, 1, 2, R, lv), 'both'))
# 5. sparse2: small counts, 2 x 2 (control is the reference group, yes the event)
spec = [('drug', 'yes', 6), ('drug', 'no', 6), ('control', 'yes', 1), ('control', 'no', 11)]
rows = rows_of(spec, 'treatment', 'tumor', 'animal'); K = appear(rows, 2); R = ['control', 'drug']
S['sparse2'] = dict(file='made-up-catdata-sparse2.csv', csv=csv(rows), row='treatment', col='tumor', rows=R, cols=K, **analyze(table_of(rows, 1, 2, R, K), None, K.index('yes')))
# 6. sparse3: small counts, 3 x 3 (nominal)
spec = [('A', 'AA', 8), ('A', 'AB', 3), ('A', 'BB', 1), ('B', 'AA', 6), ('B', 'AB', 5), ('B', 'BB', 2), ('C', 'AA', 2), ('C', 'AB', 4), ('C', 'BB', 5)]
rows = rows_of(spec, 'population', 'genotype', 'plant_id'); R, K = appear(rows, 1), appear(rows, 2)
S['sparse3'] = dict(file='made-up-catdata-sparse3.csv', csv=csv(rows), row='population', col='genotype', rows=R, cols=K, **analyze(table_of(rows, 1, 2, R, K)))
# 7. cohort: a ready 2 x 2 (unexposed first: the reference; the event: disease, the first outcome)
t = [[10, 90], [30, 70]]; R, K = ['unexposed', 'exposed'], ['disease', 'no_disease']
S['cohort'] = dict(file='made-up-catdata-cohort.csv', csv=csv([['exposure', 'disease', 'no_disease'], ['exposed', '30', '70'], ['unexposed', '10', '90']]), row='exposure', col='', wcols=K, rows=R, cols=K, **analyze(t, None, 0))
assert not S['sparse2']['cochran'] and not S['sparse3']['cochran'] and S['transport']['cochran'] and S['pain']['cochran']
assert any(abs(v) > 2 for row in S['transport']['resid'] for v in row)

# direct cases: residuals and the trend on tables in the order given (equally spaced scores), a zero cell included
for shape in [(2, 5), (5, 2), (3, 4), (4, 4), (3, 3), (2, 3)]:
    for k in range(2):
        t = rng.integers(0, 30, size=shape); t[0, 0] = 0 if k else t[0, 0]
        if (t.sum(0) == 0).any() or (t.sum(1) == 0).any(): t += 1
        Rs = np.asarray(Table(t, shift_zeros=False).standardized_resids)
        ref['direct'].append({'t': t.tolist(), 'resid': Rs.tolist(), 'trend': trend(t), 'cramerV': float(contingency.association(t, method='cramer'))})

with open(os.path.join(out, 'ref-catdata.json'), 'w', encoding='utf-8') as fh: json.dump(ref, fh, indent=1, ensure_ascii=False)
print('ref-catdata.json:', len(S), 'sets,', len(ref['direct']), 'direct cases')
