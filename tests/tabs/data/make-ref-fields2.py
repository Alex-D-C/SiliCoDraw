"""Reference values for the Data workspace's reading of tables from more fields, part 2 (item 87, round 11; 2026-12-08).

Writes ref-fields2.json into the folder given (default: this script's folder): made-up tables (as CSV text: check-fields2.js writes them into its
own fresh figures folder) and what SciPy, statsmodels, pandas and NumPy compute on them:
  subgroups  a trial's hazard ratios by subgroup (subgroup, level, n, hr, lower, upper) with an overall row: the rows as read (headings, labels), a ratio
  meta       six studies' odds ratios with 95% intervals: each study's log OR and its SE from the interval (width / (2 z)); the common-effect
             (inverse-variance) and DerSimonian-Laird random-effects pooled OR with their intervals and p, Cochran's Q, its p, I^2 and tau^2
             (statsmodels.stats.meta_analysis.combine_effects, method_re='dl'); the random-effects weights in percent
  md         five studies' mean differences (estimate, ci_low, ci_high): the same, on the linear scale
  rates      cases and population per region and year: each region's rate per 100,000 person-years (cases / summed population) with the exact
             Poisson interval (scipy.stats.chi2.ppf), and each row's rate per 100,000 (the lines drawn)
  weeks      cases and population per region and ISO week (2023-W01 ...): read as week numbers 1 to 26, rates per 100,000 person-weeks
  rt         reaction times: 18 participants x 2 conditions x 40 trials, correct 1 / 0: per participant and condition the median and mean of the
             correct trials' times, their count and the share correct (pandas); the paired t test on the medians (scipy.stats.ttest_rel)
  table1     patients by arm with a skewed CRP: CRP as median [Q1-Q3] per arm and overall (pandas quantile, linear), age as mean (SD)
  community  six plots x six species: Shannon's H' (scipy.stats.entropy) and Simpson's 1 - sum p^2 per plot
  air        a daily series (PM2.5 in ug/m3 and temperature in C) over two years with a 15-day gap and missing days: each column its own panel
Every value is made up (fixed seed). SciPy / statsmodels / pandas / NumPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-fields2.py
"""
import datetime, json, os, platform, sys, warnings
import numpy as np
import pandas as pd
import scipy
from scipy import stats
import statsmodels
from statsmodels.stats.meta_analysis import combine_effects

warnings.filterwarnings('ignore')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8711)
ref = {'about': 'Made by make-ref-fields2.py (SciPy, statsmodels, pandas); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__, 'pandas': pd.__version__, 'statsmodels': statsmodels.__version__}}
csv = lambda head, rows: ','.join(head) + '\n' + '\n'.join(','.join(str(x) for x in r) for r in rows) + '\n'
f = lambda v: None if v is None or not np.isfinite(v) else float(v)
Z = float(stats.norm.ppf(0.975))

# a subgroup forest table
sub = [['Overall', 'All patients', 1480, 0.81, 0.70, 0.94], ['Age', 'under 65', 790, 0.76, 0.62, 0.93], ['Age', '65 or older', 690, 0.87, 0.70, 1.08],
       ['Sex', 'female', 610, 0.73, 0.57, 0.94], ['Sex', 'male', 870, 0.86, 0.71, 1.04], ['Diabetes', 'yes', 420, 0.95, 0.72, 1.25], ['Diabetes', 'no', 1060, 0.76, 0.64, 0.90]]
ref['subgroups'] = {'csv': csv(['subgroup', 'level', 'n', 'hr', 'lower', 'upper'], sub),
                    'rows': ['Overall', 'Age', 'under 65', '65 or older', 'Sex', 'female', 'male', 'Diabetes', 'yes', 'no'], 'heads': ['Age', 'Sex', 'Diabetes'], 'pool': ['Overall']}

def meta(est, lo, hi, ratio):
    y = np.log(est) if ratio else np.array(est, float); se = ((np.log(hi) - np.log(lo)) if ratio else (np.array(hi) - np.array(lo))) / (2 * Z)
    r = combine_effects(y, se ** 2, method_re='dl', use_t=False); sf = r.summary_frame()
    back = (lambda v: float(np.exp(v))) if ratio else (lambda v: float(v))
    fe, re = sf.loc['fixed effect'], sf.loc['random effect']
    pz = lambda m, s: float(2 * stats.norm.sf(abs(m / s)))
    return {'fixed': {'est': back(fe['eff']), 'lo': back(fe['ci_low']), 'hi': back(fe['ci_upp']), 'p': pz(fe['eff'], fe['sd_eff'])},
            'random': {'est': back(re['eff']), 'lo': back(re['ci_low']), 'hi': back(re['ci_upp']), 'p': pz(re['eff'], re['sd_eff'])},
            'Q': float(r.q), 'df': len(est) - 1, 'pQ': float(stats.chi2.sf(r.q, len(est) - 1)), 'I2': float(r.i2), 'tau2': float(r.tau2),
            'wRandom': [float(x) * 100 for x in sf['w_re'].iloc[:len(est)]]}
studies = ['Abara 2014', 'Brandt 2016', 'Castro 2017', 'Dubois 2019', 'Eriksen 2021', 'Fujita 2022']
orr = [0.62, 0.91, 0.55, 1.08, 0.74, 0.69]; ol = [0.41, 0.66, 0.33, 0.71, 0.58, 0.47]; oh = [0.94, 1.25, 0.92, 1.64, 0.94, 1.01]
ref['meta'] = dict(csv=csv(['study', 'or', 'lower_95', 'upper_95'], [[s, a, b, c] for s, a, b, c in zip(studies, orr, ol, oh)]), studies=studies, **meta(orr, ol, oh, True))
md = [-0.32, -0.10, -0.45, 0.05, -0.28]; ml = [-0.61, -0.42, -0.70, -0.30, -0.50]; mh = [-0.03, 0.22, -0.20, 0.40, -0.06]
ref['md'] = dict(csv=csv(['study', 'estimate', 'ci_low', 'ci_high'], [[s, a, b, c] for s, a, b, c in zip(studies[:5], md, ml, mh)]), **meta(md, ml, mh, False))

# rates per 100,000 over years
rows, by = [], {}
for reg, pop, lam in (('North', 1250000, 30), ('South', 830000, 45), ('East', 410000, 22), ('West', 2100000, 38)):
    for y in range(2014, 2024):
        p = pop + 4000 * (y - 2014); c = int(rng.poisson(lam * p / 1e5 * (1 + 0.03 * (y - 2014)))); rows.append([reg, y, c, p])
        b = by.setdefault(reg, {'cases': 0, 'pt': 0, 'rows': []}); b['cases'] += c; b['pt'] += p; b['rows'].append(c / p * 1e5)
for reg, b in by.items():
    b['rate'] = b['cases'] / b['pt'] * 1e5; b['ci'] = [float(stats.chi2.ppf(0.025, 2 * b['cases']) / 2 / b['pt'] * 1e5), float(stats.chi2.ppf(0.975, 2 * b['cases'] + 2) / 2 / b['pt'] * 1e5)]
ref['rates'] = {'csv': csv(['region', 'year', 'cases', 'population'], rows), 'groups': by}

# ISO weeks
rows, by = [], {}
for reg, pop in (('A', 250000), ('B', 90000)):
    for wk in range(1, 27):
        c = int(rng.poisson(4 + 30 * np.exp(-((wk - 12) / 4) ** 2) * pop / 1e5)); rows.append([reg, f'2023-W{wk:02d}', c, pop])
        b = by.setdefault(reg, {'cases': 0, 'pt': 0}); b['cases'] += c; b['pt'] += pop
for reg, b in by.items():
    b['rate'] = b['cases'] / b['pt'] * 1e5; b['ci'] = [float(stats.chi2.ppf(0.025, 2 * b['cases']) / 2 / b['pt'] * 1e5), float(stats.chi2.ppf(0.975, 2 * b['cases'] + 2) / 2 / b['pt'] * 1e5)]
ref['weeks'] = {'csv': csv(['region', 'week', 'cases', 'population'], rows), 'groups': by}

# reaction times
rows = []
for p in range(1, 19):
    base = rng.normal(6.35, 0.15)
    for t in range(1, 41):
        for cnd, d in (('congruent', 0.0), ('incongruent', 0.07)):
            rt = round(float(np.exp(base + d + rng.normal(0, 0.3))), 1); ok = int(rng.random() > (0.04 if cnd == 'congruent' else 0.08))
            rows.append([f'S{p:02d}', cnd, t, rt, ok])
df = pd.DataFrame(rows, columns=['subject', 'condition', 'trial', 'rt_ms', 'correct'])
g = df.groupby(['subject', 'condition'], sort=False)
cells = []
for (s, c), d in g:
    ok = d[d.correct == 1].rt_ms
    cells.append({'subject': s, 'condition': c, 'med': float(ok.median()), 'mean': float(ok.mean()), 'n': int(len(ok)), 'acc': float(d.correct.mean())})
cdf = pd.DataFrame(cells)
wide = cdf.pivot(index='subject', columns='condition', values='med')
t = stats.ttest_rel(wide['congruent'], wide['incongruent'])
acc = cdf.pivot(index='subject', columns='condition', values='acc')
ref['rt'] = {'csv': csv(list(df.columns), rows), 'cells': cells, 'paired': {'t': float(t.statistic), 'p': float(t.pvalue), 'df': int(len(wide) - 1)},
             'bycond': {c: {'med': float(wide[c].mean()), 'acc': float(acc[c].mean())} for c in ['congruent', 'incongruent']}, 'errors': int((df.correct == 0).sum())}

# Table 1 with a skewed number
rows = []
for i in range(140):
    arm = 'treatment' if i % 2 else 'control'
    rows.append([i + 1, arm, int(round(rng.normal(61, 9))), str(rng.choice(['female', 'male'])), round(float(rng.lognormal(1.3, 0.85)), 1), round(float(rng.normal(27.5, 4)), 1), str(rng.choice(['never', 'former', 'current']))])
t1 = pd.DataFrame(rows, columns=['id', 'arm', 'age', 'sex', 'crp_mg_l', 'bmi', 'smoking'])
q = lambda x: [float(x.quantile(.5)), float(x.quantile(.25)), float(x.quantile(.75))]
ref['table1'] = {'csv': csv(list(t1.columns), rows), 'levels': ['control', 'treatment'],
                 'crp': [q(t1[t1.arm == 'control'].crp_mg_l), q(t1[t1.arm == 'treatment'].crp_mg_l), q(t1.crp_mg_l)],
                 'age': [[float(t1[t1.arm == a].age.mean()), float(t1[t1.arm == a].age.std(ddof=1))] for a in ['control', 'treatment']] + [[float(t1.age.mean()), float(t1.age.std(ddof=1))]]}

# a community table: Simpson
SP = ['Bombus terrestris', 'Bombus lapidarius', 'Apis mellifera', 'Osmia bicornis', 'Andrena flavipes', 'Lasioglossum calceatum']
rows, div = [], []
for k in range(6):
    hab = ['orchard', 'meadow'][k % 2]; lam = [6, 3, 12, 2, 4, 5] if hab == 'orchard' else [3, 6, 4, 5, 7, 6]
    c = [int(rng.poisson(l)) for l in lam]; rows.append([f'plot{k + 1}', hab] + c)
    x = np.array(c, float); p = x[x > 0] / x.sum()
    div.append({'site': f'plot{k + 1}', 'H': float(stats.entropy(x[x > 0])), 'Si': float(1 - (p ** 2).sum())})
ref['community'] = {'csv': csv(['plot', 'habitat'] + SP, rows), 'div': div}

# a daily series with gaps, in two units
rows = []; d0 = datetime.date(2021, 1, 1); gaps = 0
for i in range(730):
    d = d0 + datetime.timedelta(days=i)
    if 200 <= i < 215 or i in (400, 401, 555): continue
    s = np.sin(2 * np.pi * (i - 20) / 365.25)
    rows.append([d.isoformat(), round(max(1, 18 - 8 * s + rng.normal(0, 4)), 1), round(10 + 9 * s + rng.normal(0, 2), 1)])
ref['air'] = {'csv': csv(['date', 'pm25_ug_m3', 'temp_c'], rows), 'runs': 4, 'labels': ['PM2.5 (µg/m³)', 'temp (°C)']}

json.dump(ref, open(os.path.join(out, 'ref-fields2.json'), 'w'), indent=1, ensure_ascii=False)
print('wrote', os.path.join(out, 'ref-fields2.json'))
