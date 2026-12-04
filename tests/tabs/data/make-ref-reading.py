"""Reference values for the Data workspace's reading of repeated measures (item 43, phase 1, 2026-11-30). Made-up data only.

It writes two made-up tables and their reference numbers:
- fixture-weekly-made-up.csv: 120 participants (P001..P120) in 2 groups (control, treated; 60 each), each measured in weeks 1 to 12
  (1,440 rows), with a calendar date per row (ISO, YYYY-MM-DD), a score and an age that is the same in every row of a participant.
- fixture-weekly-missing-made-up.csv: the same design with weeks missing at random (week 1 always kept; 6 participants have week 1 only).
- fixture-paired-made-up.csv: 12 mice (m01..m12), each weighed before and after (24 rows): units crossed with the conditions.
- ref-reading.json: per table, the participants and rows per group; per participant the four summaries (mean of its scores, least-squares
  slope of its scores over week, its last score, its last minus its first score); Welch's and Student's t tests and the Mann-Whitney U test
  (normal approximation with tie and continuity correction) on each summary, and Welch's t test on all rows (as if independent); the
  descriptives of each summary per group.

Run with the reference Python (SciPy 1.18.1, NumPy), outside any sandbox:
  ~/.local/share/refstats-venv/bin/python -I make-ref-reading.py <folder of this file>
Routes, said plainly (NumPy / SciPy, not the tab's code):
- mean: numpy.mean; slope: numpy.polyfit(week, score, 1)[0] (needs 2 or more weeks); last: the score at the largest week; change: the
  score at the largest week minus the score at the smallest (needs 2 or more weeks). A participant without a summary is left out.
- tests: scipy.stats.ttest_ind(equal_var=False) and (equal_var=True); scipy.stats.mannwhitneyu(alternative='two-sided',
  use_continuity=True, method='asymptotic'); all two-sided.
- descriptives: numpy mean, std(ddof=1), median, len.
- the paired table: scipy.stats.ttest_rel(before, after), two-sided.
"""
import csv, json, os, sys
import numpy as np
from scipy import stats

here = sys.argv[1]
rng = np.random.default_rng(43)

def make(missing):
    rows = []
    for i in range(120):
        p, g = 'P%03d' % (i + 1), 'control' if i < 60 else 'treated'
        level, slope, age = rng.normal(50, 6), rng.normal(0.3 if g == 'treated' else 0.0, 0.4), int(rng.integers(25, 70))
        start = np.datetime64('2026-01-05') + np.timedelta64(int(rng.integers(0, 28)), 'D')
        weeks = list(range(1, 13))
        if missing:
            if i % 20 == 7: weeks = [1]
            else: weeks = [1] + [w for w in range(2, 13) if rng.random() > 0.2]
        for w in weeks:
            score = round(float(level + slope * w + rng.normal(0, 3)), 2)
            rows.append([p, g, str(w), str(start + np.timedelta64(7 * (w - 1), 'D')), '%.2f' % score, str(age)])
    return rows

def summaries(rows):
    by = {}
    for p, g, w, d, s, a in rows: by.setdefault((g, p), []).append((float(w), float(s)))
    out = {'mean': {}, 'slope': {}, 'last': {}, 'change': {}}
    for (g, p), pts in by.items():
        t = np.array([x[0] for x in pts]); y = np.array([x[1] for x in pts])
        out['mean'][p] = float(np.mean(y))
        out['last'][p] = float(y[np.argmax(t)])
        if len(set(t)) >= 2:
            out['slope'][p] = float(np.polyfit(t, y, 1)[0])
            out['change'][p] = float(y[np.argmax(t)] - y[np.argmin(t)])
    return by, out

def tests(a, b):
    w = stats.ttest_ind(a, b, equal_var=False); s = stats.ttest_ind(a, b, equal_var=True)
    m = stats.mannwhitneyu(a, b, alternative='two-sided', use_continuity=True, method='asymptotic')
    return {'welch': float(w.pvalue), 'student': float(s.pvalue), 'mannwhitney': float(m.pvalue), 'n': [len(a), len(b)]}

def desc(x):
    x = np.array(x)
    return {'n': int(len(x)), 'mean': float(np.mean(x)), 'sd': float(np.std(x, ddof=1)), 'median': float(np.median(x))}

ref = {'made': 'make-ref-reading.py (SciPy %s, NumPy %s)' % (__import__('scipy').__version__, np.__version__), 'sets': {}}
for name, missing in [('fixture-weekly-made-up.csv', False), ('fixture-weekly-missing-made-up.csv', True)]:
    rows = make(missing)
    with open(os.path.join(here, name), 'w', newline='', encoding='utf-8') as f:
        wr = csv.writer(f, lineterminator='\n'); wr.writerow(['participant_id', 'group', 'week', 'date', 'outcome_score', 'age']); wr.writerows(rows)
    by, S = summaries(rows)
    grp = {p: g for (g, p) in by}
    R = {'rows': len(rows), 'units': {g: sum(1 for (gg, p) in by if gg == g) for g in ('control', 'treated')},
         'rowsPer': {g: sum(1 for r in rows if r[1] == g) for g in ('control', 'treated')},
         'perUnit': {'lo': min(len(set(x[0] for x in v)) for v in by.values()), 'hi': max(len(set(x[0] for x in v)) for v in by.values())},
         'missing': 120 * 12 - len(rows), 'summaries': {}, 'tests': {}, 'desc': {}}
    for k, d in S.items():
        R['summaries'][k] = d
        a = [v for p, v in d.items() if grp[p] == 'control']; b = [v for p, v in d.items() if grp[p] == 'treated']
        R['tests'][k] = tests(a, b); R['desc'][k] = [desc(a), desc(b)]
    ra = [float(r[4]) for r in rows if r[1] == 'control']; rb = [float(r[4]) for r in rows if r[1] == 'treated']
    R['tests']['rows'] = tests(ra, rb)
    ref['sets'][name] = R
# crossed: 12 mice, each weighed before and after (fixture-paired-made-up.csv): the paired t test on the pairs (scipy.stats.ttest_rel)
prow = []
for i in range(12):
    base = rng.normal(25, 2)
    for c, shift in (('before', 0.0), ('after', 0.6)): prow.append(['m%02d' % (i + 1), c, '%.2f' % (base + shift + rng.normal(0, 0.5))])
with open(os.path.join(here, 'fixture-paired-made-up.csv'), 'w', newline='', encoding='utf-8') as f:
    wr = csv.writer(f, lineterminator='\n'); wr.writerow(['mouse', 'condition', 'weight']); wr.writerows(prow)
bef = [float(r[2]) for r in prow if r[1] == 'before']; aft = [float(r[2]) for r in prow if r[1] == 'after']
ref['paired'] = {'set': 'fixture-paired-made-up.csv', 'paired': float(stats.ttest_rel(bef, aft).pvalue), 'n': 12}
with open(os.path.join(here, 'ref-reading.json'), 'w', encoding='utf-8') as f: json.dump(ref, f, indent=1)
print('wrote', ', '.join(ref['sets']), 'and ref-reading.json')
