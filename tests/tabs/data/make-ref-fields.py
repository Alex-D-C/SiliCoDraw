"""Reference values for the Data workspace's reading of tables from more fields (item 87, round 9; 2026-12-07).

Writes ref-fields.json into the folder given (default: this script's folder): made-up tables (as CSV text: check-fields.js writes them into its
own fresh figures folder) and what SciPy and statsmodels compute on them:
  abundance  ground beetles: counts of eight species (binomial names) at twelve sites in three habitats: per site the species found, the individuals,
             Shannon's H' (scipy.stats.entropy, natural log) and Pielou's evenness H' / ln(species found)
  presence   presence (1) / absence (0) of ten plants in ten plots: species found per plot
  incidence  cases and person-years per region, vaccinated or not: each group's rate (cases / person-years, summed over its rows) with the exact
             Poisson interval (scipy.stats.chi2.ppf), the rate ratio vaccinated / unvaccinated with its Wald interval on the log scale
             (statsmodels confint_poisson_2indep, 'wald-log') and the exact conditional p (statsmodels test_poisson_2indep, 'exact-cond')
  baseline   a trial's patients (age, sex, BMI, smoking, systolic pressure) by arm: mean and SD (n - 1) per arm and overall, n and % per level
  casectl    60 cases and 60 controls, exposed or not: the odds ratio ((a d) / (b c), arithmetic), its p (scipy.stats.fisher_exact)
  cohort     smokers and COPD, one row per participant: the risk of each group, the risk ratio smoker / non-smoker (arithmetic), chi-square (SciPy)
  freq       a 2 x 2 table written as four rows with a count column n: chi-square (scipy.stats.chi2_contingency, correction=False)
  rcbd       four varieties in five blocks, one plot each: the two-way ANOVA without interaction y ~ variety + block (statsmodels ols, anova_lm typ 2)
  split      a split plot: irrigation on main plots in four blocks, three varieties on the subplots: the paired t test of irrigation on the block means
             (scipy.stats.ttest_rel)
  quadrats   five quadrats in eight sites, grazing set per site: Welch's t on the site means (scipy.stats.ttest_ind, equal_var=False)
  prepost    pre- and post-test of 40 students with the class on each row: the paired t test (scipy.stats.ttest_rel)
  quest      eight 1-5 items in two subscales (anx, dep), two reverse-scored (_r): Cronbach's alpha of each subscale with the reversed items flipped
             (6 - x) and each person's subscale score (the mean of its items), arithmetic with NumPy
  stress     stress against strain (a tensile test): two columns, read as x and y
  runs       one quantity measured 15 times, numbered runs: the one-sample summary (mean, SD)
  log        an instrument log: a timestamp every 10 s and three sensors: a series per sensor
  sessions   twelve athletes in eight sessions: Friedman's test (scipy.stats.friedmanchisquare)
Every value is made up (fixed seed). SciPy / statsmodels / NumPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-fields.py
"""
import datetime, json, os, platform, sys, warnings
import numpy as np
import pandas as pd
import scipy
from scipy import stats
import statsmodels
import statsmodels.formula.api as smf
from statsmodels.stats.anova import anova_lm
from statsmodels.stats.rates import test_poisson_2indep, confint_poisson_2indep

warnings.filterwarnings('ignore')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8709)
f = lambda v: None if v is None or not np.isfinite(v) else float(v)
ref = {'about': 'Made by make-ref-fields.py (SciPy, statsmodels); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__, 'statsmodels': statsmodels.__version__}}
csv = lambda head, rows: ','.join(head) + '\n' + '\n'.join(','.join(str(x) for x in r) for r in rows) + '\n'

# ecology
SPECIES = ['Carabus nemoralis', 'Pterostichus niger', 'Abax parallelepipedus', 'Nebria brevicollis', 'Harpalus rufipes', 'Poecilus cupreus', 'Amara aenea', 'Calathus fuscipes']
rows, div = [], []
for s in range(12):
    hab = ['meadow', 'forest', 'edge'][s % 3]
    lam = {'meadow': [2, 1, 0.3, 6, 14, 9, 7, 4], 'forest': [9, 12, 10, 5, 1, 0.5, 0.3, 2], 'edge': [5, 6, 4, 6, 6, 4, 3, 3]}[hab]
    c = [int(rng.poisson(l * rng.uniform(0.6, 1.4))) for l in lam]
    rows.append([f'S{s + 1:02d}', hab] + c)
    x = np.array(c, float); k = int((x > 0).sum()); H = float(stats.entropy(x[x > 0]))
    div.append({'site': f'S{s + 1:02d}', 'group': hab, 'S': k, 'N': int(x.sum()), 'H': H, 'J': H / np.log(k) if k >= 2 else None})
ref['abundance'] = {'csv': csv(['site', 'habitat'] + SPECIES, rows), 'div': div, 'species': SPECIES}

PLANTS = ['Achillea', 'Bellis', 'Centaurea', 'Dactylis', 'Festuca', 'Galium', 'Holcus', 'Lotus', 'Plantago', 'Trifolium']
rows, rich = [], []
for s in range(10):
    tr = 'grazed' if s % 2 else 'ungrazed'; p = [int(rng.random() < (0.75 if tr == 'grazed' else 0.45)) for _ in PLANTS]
    rows.append([f'plot{s + 1}', tr] + p); rich.append(int(sum(p)))
ref['presence'] = {'csv': csv(['plot', 'treatment'] + PLANTS, rows), 'S': rich}

# epidemiology and clinical
rows, sums = [], {'vaccinated': [0, 0.0], 'unvaccinated': [0, 0.0]}
for reg in ['North', 'South', 'East', 'West', 'Central']:
    for grp, rate in [('vaccinated', 2.1), ('unvaccinated', 5.4)]:
        py = round(float(rng.uniform(800, 3000)), 1); x = int(rng.poisson(rate * py / 1000)); rows.append([reg, grp, x, py]); sums[grp][0] += x; sums[grp][1] += py
gr = {}
for g_, (x, t) in sums.items():
    gr[g_] = {'cases': x, 'time': t, 'rate': x / t, 'ci': [f(stats.chi2.ppf(0.025, 2 * x) / 2 / t) if x else 0.0, f(stats.chi2.ppf(0.975, 2 * x + 2) / 2 / t)]}
(x1, t1), (x0, t0) = sums['vaccinated'], sums['unvaccinated']
ci = confint_poisson_2indep(x1, t1, x0, t0, method='wald-log', compare='ratio')
ref['incidence'] = {'csv': csv(['region', 'group', 'cases', 'person_years'], rows), 'groups': gr, 'rr': (x1 / t1) / (x0 / t0), 'ci': [f(ci[0]), f(ci[1])],
                    'p': f(test_poisson_2indep(x1, t1, x0, t0, method='exact-cond').pvalue)}

rows = []
for i in range(80):
    arm = 'placebo' if i % 2 else 'drug'
    rows.append([f'P{i + 1:03d}', arm, int(rng.integers(35, 76)), 'F' if rng.random() < 0.48 else 'M', round(float(rng.normal(27, 4)), 1), 'yes' if rng.random() < 0.25 else 'no', int(rng.normal(138, 14))])
d = pd.DataFrame(rows, columns=['patient_id', 'arm', 'age_years', 'sex', 'bmi', 'smoker', 'sbp_mmhg'])
bl = {'levels': ['drug', 'placebo'], 'n': [int((d.arm == 'drug').sum()), int((d.arm == 'placebo').sum()), len(d)], 'num': {}, 'cat': {}}
parts = [d[d.arm == 'drug'], d[d.arm == 'placebo'], d]
for v in ['age_years', 'bmi', 'sbp_mmhg']:
    bl['num'][v] = [[float(p[v].mean()), float(p[v].std(ddof=1))] for p in parts]
for v in ['sex', 'smoker']:
    bl['cat'][v] = {lv: [[int((p[v] == lv).sum()), float((p[v] == lv).mean())] for p in parts] for lv in d[v].unique()}
ref['baseline'] = {'csv': csv(list(d.columns), rows), **bl}

rows, t = [], [[0, 0], [0, 0]]
for i in range(120):
    s_ = 'case' if i < 60 else 'control'; ex = rng.random() < (0.55 if s_ == 'case' else 0.35)
    rows.append([f'K{i + 1:03d}', s_, 'exposed' if ex else 'unexposed']); t[0 if s_ == 'control' else 1][0 if ex else 1] += 1
rows = [rows[i] for i in rng.permutation(len(rows))]
(a, b), (c, d_) = t[1], t[0]   # cases: exposed, unexposed; controls: exposed, unexposed
ref['casectl'] = {'csv': csv(['subject', 'status', 'exposure'], rows), 'table': t, 'or': (a * d_) / (b * c), 'fisherP': f(stats.fisher_exact([[a, b], [c, d_]]).pvalue)}

rows, t = [], [[0, 0], [0, 0]]
for i in range(300):
    sm = rng.random() < 0.35; dz = rng.random() < (0.22 if sm else 0.08)
    rows.append([f'C{i + 1:03d}', 'yes' if sm else 'no', 'yes' if dz else 'no']); t[1 if sm else 0][0 if dz else 1] += 1
r = stats.chi2_contingency(np.array(t), correction=False)
ref['cohort'] = {'csv': csv(['participant', 'smoker', 'copd'], rows), 'risk': [t[0][0] / sum(t[0]), t[1][0] / sum(t[1])], 'rr': (t[1][0] / sum(t[1])) / (t[0][0] / sum(t[0])), 'chi2': f(r.statistic), 'p': f(r.pvalue)}

r = stats.chi2_contingency(np.array([[42, 158], [21, 279]]), correction=False)
ref['freq'] = {'csv': csv(['exposure', 'disease', 'n'], [['exposed', 'yes', 42], ['exposed', 'no', 158], ['unexposed', 'yes', 21], ['unexposed', 'no', 279]]), 'chi2': f(r.statistic), 'p': f(r.pvalue), 'df': int(r.dof)}

# field trials
rows = []
for b_ in range(5):
    be = rng.normal(0, 0.4)
    for v, mu in [('Alpha', 6.1), ('Beta', 6.6), ('Gamma', 5.8), ('Delta', 7.0)]:
        rows.append([f'block {b_ + 1}', v, round(float(mu + be + rng.normal(0, 0.25)), 2)])
rows = [rows[i] for i in rng.permutation(len(rows))]
d = pd.DataFrame(rows, columns=['block', 'variety', 'yield_t_ha'])
m = smf.ols('yield_t_ha ~ C(variety) + C(block)', d).fit(); A = anova_lm(m, typ=2)
ref['rcbd'] = {'csv': csv(list(d.columns), rows), 'F': f(A.loc['C(variety)', 'F']), 'p': f(A.loc['C(variety)', 'PR(>F)']), 'df': [int(A.loc['C(variety)', 'df']), int(A.loc['Residual', 'df'])],
               'Fblock': f(A.loc['C(block)', 'F']), 'pblock': f(A.loc['C(block)', 'PR(>F)'])}

rows = []
for b_ in range(4):
    be = rng.normal(0, 0.3)
    for irr in ['dry', 'irrigated']:
        me = rng.normal(0, 0.25)
        for v, mu in [('V1', 5.2), ('V2', 5.8), ('V3', 5.5)]:
            rows.append([f'B{b_ + 1}', irr, v, round(float(mu + (1.1 if irr == 'irrigated' else 0) + be + me + rng.normal(0, 0.2)), 2)])
d = pd.DataFrame(rows, columns=['block', 'irrigation', 'variety', 'yield_t_ha']); M = d.groupby(['block', 'irrigation']).yield_t_ha.mean().unstack()
r = stats.ttest_rel(M['dry'], M['irrigated'])
ref['split'] = {'csv': csv(list(d.columns), rows), 't': f(r.statistic), 'p': f(r.pvalue)}

rows, means = [], {'grazed': [], 'ungrazed': []}
for s in range(8):
    tr = 'grazed' if s % 2 else 'ungrazed'; se = rng.normal(0, 6); vals = []
    for q_ in range(5):
        v = round(float(np.clip(55 + (-12 if tr == 'grazed' else 0) + se + rng.normal(0, 7), 0, 100)), 1); rows.append([f'site{s + 1}', f'Q{q_ + 1}', tr, v]); vals.append(v)
    means[tr].append(float(np.mean(vals)))
r = stats.ttest_ind(means['ungrazed'], means['grazed'], equal_var=False)
ref['quadrats'] = {'csv': csv(['site', 'quadrat', 'grazing', 'plant_cover_pct'], rows), 'p': f(r.pvalue), 't': f(r.statistic)}

# education and psychology
pre = np.array([round(float(x), 1) for x in rng.normal(58, 12, 40)]); post = np.array([round(float(x), 1) for x in pre + rng.normal(7, 6, 40)])
r = stats.ttest_rel(post, pre)
ref['prepost'] = {'csv': csv(['student', 'class', 'pre_test', 'post_test'], [[f's{i + 1:02d}', f'class {chr(65 + i // 10)}', pre[i], post[i]] for i in range(40)]), 'p': f(r.pvalue), 't': f(r.statistic)}

rows = []
for gi, gn in enumerate(['waitlist', 'therapy']):
    for p_ in range(30):
        anx, dep = rng.normal(3.4 - 0.6 * gi, 0.7), rng.normal(3.1 - 0.4 * gi, 0.7)
        it = [int(np.clip(np.round(anx + rng.normal(0, 0.6)), 1, 5)) for _ in range(4)] + [int(np.clip(np.round(dep + rng.normal(0, 0.6)), 1, 5)) for _ in range(4)]
        it[2] = 6 - it[2]; it[5] = 6 - it[5]
        rows.append([f'id{gi * 30 + p_ + 1:02d}', gn] + it)
X = np.array([r_[2:] for r_ in rows], float); X[:, 2] = 6 - X[:, 2]; X[:, 5] = 6 - X[:, 5]
def alpha(M):
    k = M.shape[1]; return k / (k - 1) * (1 - M.var(axis=0, ddof=1).sum() / M.sum(axis=1).var(ddof=1))
ref['quest'] = {'csv': csv(['id', 'group', 'anx1', 'anx2', 'anx3_r', 'anx4', 'dep1', 'dep2_r', 'dep3', 'dep4'], rows),
                'alpha': {'anx': f(alpha(X[:, :4])), 'dep': f(alpha(X[:, 4:]))}, 'score': {'anx': [float(x) for x in X[:, :4].mean(axis=1)], 'dep': [float(x) for x in X[:, 4:].mean(axis=1)]}}

# physical sciences, sports
strain = np.round(np.linspace(0, 6, 61), 2)
stress = [round(float(min(200 * e, 300 + 25 * (e - 1.5)) if e > 0 else 0.0), 1) for e in strain]
stress = [round(s + float(rng.normal(0, 2)), 1) if s else 0.0 for s in stress]
ref['stress'] = {'csv': csv(['strain_pct', 'stress_mpa'], [[strain[i], stress[i]] for i in range(len(strain))])}

g_ = [round(float(rng.normal(9.807, 0.012)), 4) for _ in range(15)]
ref['runs'] = {'csv': csv(['run', 'g_m_s2'], [[i + 1, g_[i]] for i in range(15)]), 'mean': float(np.mean(g_)), 'sd': float(np.std(g_, ddof=1))}

t0 = datetime.datetime(2026, 3, 1, 9, 0, 0); rows = []; ta, tb, pr = 21.0, 20.5, 101.3
for k in range(180):
    ta += rng.normal(0, 0.05) + (0.02 if 60 <= k < 120 else 0); tb += rng.normal(0, 0.05); pr += rng.normal(0, 0.02)
    rows.append([(t0 + datetime.timedelta(seconds=10 * k)).strftime('%Y-%m-%d %H:%M:%S'), round(ta, 2), round(tb, 2), round(pr, 2)])
ref['log'] = {'csv': csv(['timestamp', 'temp_inlet_c', 'temp_outlet_c', 'pressure_kpa'], rows), 'cols': ['temp_inlet_c', 'temp_outlet_c', 'pressure_kpa'], 'n': 180}

rows = []
for a_ in range(12):
    base = rng.normal(4.4, 0.15)
    for s in range(8):
        rows.append([f'athlete {a_ + 1:02d}', s + 1, round(float(base - 0.012 * s + rng.normal(0, 0.04)), 3)])
r = stats.friedmanchisquare(*[[rows[a_ * 8 + s][2] for a_ in range(12)] for s in range(8)])
ref['sessions'] = {'csv': csv(['athlete', 'session', 'sprint_30m_s'], rows), 'Q': f(r.statistic), 'p': f(r.pvalue)}

with open(os.path.join(out, 'ref-fields.json'), 'w') as fh:
    json.dump(ref, fh, indent=1)
print('wrote', os.path.join(out, 'ref-fields.json'))
