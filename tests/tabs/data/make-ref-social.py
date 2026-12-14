"""Reference values for the Data workspace's reading of social-science and economics tables (item 87, round 8; 2026-12-07).

Writes ref-social.json into the folder given (default: this script's folder): made-up tables (as CSV text: check-social.js writes them into its
own fresh figures folder) and what SciPy and statsmodels compute on them:
  agree     respondent, condition, four statements answered "Strongly disagree" ... "Strongly agree": the answers as ranks 1-5;
            Mann-Whitney U on the first statement (scipy.stats.mannwhitneyu, two-sided)
  yesno     respondent, region, voted (Yes / No): chi-square of region x answer (scipy.stats.chi2_contingency, correction=False)
  counts    a table of counts: education by answer, the counts in the cells: chi-square as above
  waves     the same respondents in 2022 and 2023 on a 1-7 scale: Wilcoxon signed-rank (the normal approximation with continuity correction,
            as the workspace: scipy.stats.wilcoxon(method='asymptotic', correction=True))
  income    household incomes (skewed) in four regions: Kruskal-Wallis (scipy.stats.kruskal)
  wages     hourly wage, years of education, years of experience, a 0/1 column and a sector of three levels: ordinary least squares on the
            wage and on its natural logarithm (statsmodels ols; the sector as indicators against its first level, in the order the levels first
            appear): coefficients, standard errors, t, p, 95 % intervals, R2, adjusted R2, F and its p
  monthly   a monthly series (2015-01 ... 2019-12) of two columns: read as two lines over the months, no test
  years     World Bank style: one row per country, one column per year, '..' for missing: read as a line per country over the years
  multi     a multiple-choice question (answers separated by ;): the share of respondents who chose each answer
  shares    one number per category (budget shares): a bar each, no test
Every value is made up (fixed seed). SciPy / statsmodels / NumPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-social.py
"""
import json, os, platform, sys, warnings
import numpy as np
import pandas as pd
import scipy
from scipy import stats
import statsmodels
import statsmodels.formula.api as smf

warnings.filterwarnings('ignore')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8708)
f = lambda v: None if v is None or not np.isfinite(v) else float(v)
ref = {'about': 'Made by make-ref-social.py (SciPy, statsmodels); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__, 'statsmodels': statsmodels.__version__}}
csv = lambda head, rows: ','.join(head) + '\n' + '\n'.join(','.join(str(x) for x in r) for r in rows) + '\n'

AGREE = ['Strongly disagree', 'Disagree', 'Neither agree nor disagree', 'Agree', 'Strongly agree']
rows, q1 = [], [[], []]
for gi, gn in enumerate(['control', 'intervention']):
    for p in range(30):
        a = [int(np.clip(np.round(rng.normal(3 + 0.8 * gi + 0.1 * q, 1.0)), 1, 5)) for q in range(4)]
        rows.append([f'R{gi * 30 + p + 1:03d}', gn] + [AGREE[x - 1] for x in a]); q1[gi].append(a[0])
rows = [rows[i] for i in rng.permutation(len(rows))]
r = stats.mannwhitneyu(q1[0], q1[1], alternative='two-sided')
ref['agree'] = {'csv': csv(['respondent', 'condition', 'q1_trust', 'q2_fair', 'q3_useful', 'q4_recommend'], rows), 'U': f(r.statistic), 'p': f(r.pvalue),
                'n': [len(q1[0]), len(q1[1])]}

rows, tab = [], []
for rg, pr in zip(['North', 'South', 'East', 'West'], [0.64, 0.46, 0.55, 0.38]):
    n = int(rng.integers(45, 70)); yes = rng.random(n) < pr; tab.append([int(yes.sum()), int((~yes).sum())]); rows += [[rg, 'Yes' if y else 'No'] for y in yes]
rows = [rows[i] for i in rng.permutation(len(rows))]
r = stats.chi2_contingency(np.array(tab), correction=False)
ref['yesno'] = {'csv': csv(['respondent', 'region', 'voted'], [[f'P{i + 1:03d}'] + x for i, x in enumerate(rows)]), 'chi2': f(r.statistic), 'p': f(r.pvalue), 'df': int(r.dof)}

EDU = ['High school', 'Bachelor', 'Master', 'Doctorate']
tab = [[int(rng.integers(8, 40)) for _ in AGREE] for _ in EDU]
r = stats.chi2_contingency(np.array(tab), correction=False)
ref['counts'] = {'csv': csv(['education'] + AGREE, [[e] + t for e, t in zip(EDU, tab)]), 'chi2': f(r.statistic), 'p': f(r.pvalue), 'df': int(r.dof)}

rows, w1, w2 = [], [], []
for i in range(40):
    a = int(np.clip(np.round(rng.normal(4, 1.2)), 1, 7)); b = int(np.clip(a + np.round(rng.normal(0.5, 0.9)), 1, 7))
    rows += [[f'ID{i + 1:03d}', 2022, a], [f'ID{i + 1:03d}', 2023, b]]; w1.append(a); w2.append(b)
r = stats.wilcoxon(w1, w2, method='asymptotic', correction=True, zero_method='wilcox')
ref['waves'] = {'csv': csv(['respondent', 'wave', 'trust_1to7'], rows), 'p': f(r.pvalue), 'W': f(r.statistic)}

rows, inc = [], {}
for rg, mu in [('Urban', 10.9), ('Suburban', 11.0), ('Rural', 10.6), ('Remote', 10.4)]:
    for i in range(int(rng.integers(35, 60))):
        v = float(np.round(np.exp(rng.normal(mu, 0.8)), -1)); rows.append([rg, v]); inc.setdefault(rg, []).append(v)
rows = [rows[i] for i in rng.permutation(len(rows))]
r = stats.kruskal(*inc.values())
ref['income'] = {'csv': csv(['household', 'region', 'income_usd'], [[f'H{i + 1:04d}', a, ('%.0f' % b)] for i, (a, b) in enumerate(rows)]), 'H': f(r.statistic), 'p': f(r.pvalue)}

rows = []
for i in range(160):
    ed = int(np.clip(np.round(rng.normal(13, 2.5)), 8, 21)); ex = int(rng.integers(0, 40)); fe = int(rng.random() < 0.5); se = ['retail', 'industry', 'services'][int(rng.integers(0, 3))]
    w = np.exp(1.6 + 0.08 * ed + 0.02 * ex - 0.12 * fe + {'retail': 0, 'industry': 0.15, 'services': 0.08}[se] + rng.normal(0, 0.35))
    rows.append([f'w{i + 1:03d}', round(float(w), 2), ed, ex, fe, se])
d = pd.DataFrame(rows, columns=['person', 'hourly_wage_usd', 'education_years', 'experience_years', 'female', 'sector'])
d['sector'] = pd.Categorical(d['sector'], categories=list(dict.fromkeys(d['sector'])))
W = {'csv': csv(list(d.columns), rows), 'levels': list(d['sector'].cat.categories)}
for k, form in [('raw', 'hourly_wage_usd'), ('log', 'np.log(hourly_wage_usd)')]:
    m = smf.ols(form + ' ~ education_years + experience_years + female + C(sector)', d).fit(); ci = m.conf_int()
    W[k] = {'coef': [{'term': (lambda t: '(intercept)' if t == 'Intercept' else t.replace('C(sector)[T.', 'sector: ').rstrip(']'))(m.params.index[j]), 'b': f(m.params.iloc[j]), 'se': f(m.bse.iloc[j]), 't': f(m.tvalues.iloc[j]), 'p': f(m.pvalues.iloc[j]), 'ci': [f(ci.iloc[j, 0]), f(ci.iloc[j, 1])]} for j in range(len(m.params))],
            'r2': f(m.rsquared), 'adjR2': f(m.rsquared_adj), 'F': f(m.fvalue), 'pF': f(m.f_pvalue), 'dfR': f(m.df_resid), 'n': int(m.nobs)}
W['skew'] = f(stats.skew(d['hourly_wage_usd']))
ref['wages'] = W

rows, cpi, un = [], 100.0, 5.0
for y in range(2015, 2020):
    for mth in range(1, 13):
        cpi *= 1 + rng.normal(0.002, 0.002); un = float(np.clip(un + rng.normal(0, 0.15), 3, 15)); rows.append([f'{y}-{mth:02d}', round(cpi, 2), round(un, 1)])
ref['monthly'] = {'csv': csv(['month', 'cpi_index', 'unemployment_rate'], rows), 'n': len(rows), 'cols': ['cpi_index', 'unemployment_rate']}

C6 = ['Aland', 'Borduria', 'Carpania', 'Dovania', 'Estoria', 'Freedonia']
years = list(range(2000, 2016)); rows = []; pts = 0
for k, cn in enumerate(C6):
    lvl = rng.uniform(2000, 40000); cells = []
    for j, y in enumerate(years):
        if k in (3, 5) and j < 2: cells.append('..')
        else: cells.append('%.1f' % (lvl * np.exp(0.025 * j + rng.normal(0, 0.02)))); pts += 1
    rows.append(['"' + cn + '"', cn[:3].upper(), '"GDP per capita (current US$)"', 'NY.GDP.PCAP.CD'] + cells)
ref['years'] = {'csv': csv(['Country Name', 'Country Code', 'Indicator Name', 'Indicator Code'] + [str(y) for y in years], rows), 'countries': C6, 'points': pts, 'label': 'GDP per capita (current US$)'}

SRC = ['TV', 'Newspaper', 'Social media', 'Radio', 'Friends and family']
rows, cnt = [], {s: 0 for s in SRC}
for i in range(80):
    pick = [s for s, pr in zip(SRC, [0.5, 0.25, 0.6, 0.2, 0.45]) if rng.random() < pr] or ['TV']
    for s in pick: cnt[s] += 1
    rows.append([f'R{i + 1:03d}', ['18-34', '35-54', '55+'][int(rng.integers(0, 3))], '"' + '; '.join(pick) + '"'])
ref['multi'] = {'csv': csv(['respondent', 'age_group', 'news_sources'], rows), 'n': 80, 'pct': {s: round(1e4 * c / 80) / 100 for s, c in cnt.items()}}

ref['shares'] = {'csv': csv(['category', 'share_pct'], [['Housing', 32.5], ['Food', 14.1], ['Transport', 16.8], ['Health', 8.2], ['Education', 3.1], ['Leisure', 9.6], ['Other', 15.7]])}

with open(os.path.join(out, 'ref-social.json'), 'w', encoding='utf-8', newline='\n') as fh:
    json.dump(ref, fh, indent=1); fh.write('\n')
print('wrote', os.path.join(out, 'ref-social.json'))
