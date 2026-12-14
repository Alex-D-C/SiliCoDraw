"""Reference values for the Data workspace on surveys and economics, round 10 (item 87, round 10; 2026-12-08).

Writes ref-social2.json into the folder given (default: this script's folder): made-up tables (as CSV text: check-social2.js writes them into its
own fresh figures folder) and what pandas / NumPy / SciPy compute on them:
  likert    respondent, arm, a survey weight (named weight), five statements answered "Strongly disagree" ... "Strongly agree": per arm and
            statement the count of each answer, unweighted and weighted (the sum of the weights), each as percent of that statement's answers in
            that arm, and the order of the statements by the weighted share above the middle (Agree + Strongly agree), largest first, pooled over
            the arms (the editor's likert kind); Mann-Whitney U on the first statement between the arms (scipy.stats.mannwhitneyu, unweighted)
  wcross    respondent, region, employment, a survey weight (wt): the counts, chi-square (scipy.stats.chi2_contingency, correction=False, on
            the counts), the percent of each row, each column and the total, unweighted and weighted (pandas.crosstab with normalize)
  wincome   household, region, a survey weight (pweight), income: per region the weighted mean (numpy.average), the plain mean and Kish's
            effective n (sum w)^2 / sum w^2
  panel     a long panel: country, year, gdp_per_capita (10 countries, 2000-2020; one missing): an index with 2005 = 100 and the percent change on
            the year before (pandas pct_change on the years present one year apart), per country
  panelind  country, indicator (two), year, value: the rows of the second indicator
  quarters  quarter (2015Q1 ...), GDP written with thousands separators, unemployment with a percent sign: the tidy copy's values and the percent
            change on a year earlier (four quarters before) of the GDP
  fiscal    fiscal year (2010/11 ...), revenue and balance written with a currency sign, negatives in parentheses, '..' missing: the tidy copy's values
  coded     a Stata-style export: a row of value labels under the header (1=male 2=female ...), -9 and -99 for missing answers, NA and - : the tidy
            copy's cells, worked out from the generator's own truth (labels in place of the codes, missing codes empty)
  monthly   a monthly series of five years (2015-01 ... 2019-12, ISO months): the decimal years the plot's x axis takes (the first day of each month)
Every value is made up (fixed seed). pandas / NumPy / SciPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-social2.py
"""
import datetime, json, os, platform, sys, warnings
import numpy as np
import pandas as pd
import scipy
from scipy import stats

warnings.filterwarnings('ignore')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8710)
f = lambda v: None if v is None or not np.isfinite(v) else float(v)
ref = {'about': 'Made by make-ref-social2.py (pandas, NumPy, SciPy); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__, 'pandas': pd.__version__}}
csv = lambda head, rows: ','.join(head) + '\n' + '\n'.join(','.join(str(x) for x in r) for r in rows) + '\n'

# ---------- likert ----------
AG = ['Strongly disagree', 'Disagree', 'Neither agree nor disagree', 'Agree', 'Strongly agree']
ST = ['trust_local_news', 'trust_scientists', 'trust_parliament', 'trust_neighbors', 'trust_social_media']
MU = [2.9, 3.7, 2.3, 3.4, 1.8]
rows = []
for i in range(150):
    arm = ['control', 'program'][i % 2]; w = round(float(rng.uniform(0.3, 2.6)), 3)
    ans = [int(np.clip(np.round(rng.normal(MU[j] + (0.35 if arm == 'program' else 0), 1.05)), 1, 5)) for j in range(5)]
    if i in (7, 40): ans[2] = 0   # two blank answers
    rows.append([f'P{i + 1:03d}', arm, w] + ans)
d = pd.DataFrame(rows, columns=['respondent', 'arm', 'weight'] + ST)
L = {'csv': csv(list(d.columns), [[r[0], r[1], r[2]] + ['' if a == 0 else AG[a - 1] for a in r[3:]] for r in rows]), 'levels': AG, 'statements': ST, 'arms': ['control', 'program'], 'n': {}, 'w': {}, 'pctW': {}, 'pctN': {}}
for arm in ['control', 'program']:
    s = d[d.arm == arm]
    for j, q in enumerate(ST):
        k = s[s[q] > 0]; n = [int((k[q] == v).sum()) for v in range(1, 6)]; w = [float(k.loc[k[q] == v, 'weight'].sum()) for v in range(1, 6)]
        L['n'][arm + '|' + q] = n; L['w'][arm + '|' + q] = w
        L['pctW'][arm + '|' + q] = [100 * x / sum(w) for x in w]; L['pctN'][arm + '|' + q] = [100 * x / sum(n) for x in n]
agreeW = {q: sum(L['w'][a + '|' + q][3] + L['w'][a + '|' + q][4] for a in L['arms']) / sum(sum(L['w'][a + '|' + q]) for a in L['arms']) for q in ST}
agreeN = {q: sum(L['n'][a + '|' + q][3] + L['n'][a + '|' + q][4] for a in L['arms']) / sum(sum(L['n'][a + '|' + q]) for a in L['arms']) for q in ST}
L['orderW'] = sorted(ST, key=lambda q: (-agreeW[q], ST.index(q))); L['orderN'] = sorted(ST, key=lambda q: (-agreeN[q], ST.index(q)))
r = stats.mannwhitneyu(d.loc[d.arm == 'control', ST[0]], d.loc[d.arm == 'program', ST[0]], alternative='two-sided')
L['mw'] = {'U': f(r.statistic), 'p': f(r.pvalue)}
s = d['weight']; L['kish'] = float(s.sum() ** 2 / (s ** 2).sum())
ref['likert'] = L

# ---------- wcross ----------
RG = ['North', 'South', 'East', 'West']; EM = ['Employed', 'Unemployed', 'Not in labor force']
rows = []
for i in range(240):
    rg = RG[int(rng.integers(0, 4))]; p = {'North': [.62, .08, .30], 'South': [.5, .14, .36], 'East': [.58, .1, .32], 'West': [.45, .12, .43]}[rg]
    rows.append([f'R{i + 1:03d}', rg, EM[int(rng.choice(3, p=p))], round(float(rng.uniform(0.4, 2.2)), 3)])
d = pd.DataFrame(rows, columns=['respondent', 'region', 'employment', 'wt'])
order_r = list(dict.fromkeys(d.region)); order_e = list(dict.fromkeys(d.employment))
tab = pd.crosstab(d.region, d.employment).loc[order_r, order_e]
r = stats.chi2_contingency(tab.values, correction=False)
X = {'csv': csv(list(d.columns), rows), 'rows': order_r, 'cols': order_e, 'counts': tab.values.tolist(), 'chi2': f(r.statistic), 'p': f(r.pvalue), 'df': int(r.dof)}
for nm, wts in [('N', None), ('W', d.wt)]:
    for k, norm in [('row', 'index'), ('col', 'columns'), ('all', 'all')]:
        t = pd.crosstab(d.region, d.employment, values=wts, aggfunc='sum' if wts is not None else None, normalize=norm).loc[order_r, order_e] * 100
        X['pct' + nm + '_' + k] = t.values.tolist()
ref['wcross'] = X

# ---------- wincome ----------
rows = []
for i in range(200):
    rg = RG[i % 4]; w = round(float(rng.uniform(0.2, 3.0) * (1.6 if rg == 'West' else 1)), 3); inc = round(float(np.exp(rng.normal({'North': 10.5, 'South': 10.2, 'East': 10.4, 'West': 10.1}[rg] + 0.15 * (w - 1.5), 0.5))), -1)
    rows.append([f'H{i + 1:04d}', rg, w, '%.0f' % inc])
d = pd.DataFrame(rows, columns=['household', 'region', 'pweight', 'income']); d['income'] = d['income'].astype(float)
ref['wincome'] = {'csv': csv(list(d.columns), rows), 'groups': {g: {'n': int(len(s)), 'wmean': float(np.average(s.income, weights=s.pweight)), 'mean': float(s.income.mean()), 'kish': float(s.pweight.sum() ** 2 / (s.pweight ** 2).sum())} for g, s in d.groupby('region', sort=False)}}

# ---------- panel ----------
C10 = ['Aland', 'Borduria', 'Carpania', 'Dovania', 'Estoria', 'Freedonia', 'Gondal', 'Hyrcania', 'Ilyria', 'Jotunheim']
rows = []
for k, cn in enumerate(C10):
    v = float(rng.uniform(3000, 45000))
    for y in range(2000, 2021):
        v *= 1 + float(rng.normal(0.025, 0.02))
        if cn == 'Dovania' and y == 2010: continue   # one year missing
        rows.append([cn, y, round(v, 1)])
d = pd.DataFrame(rows, columns=['country', 'year', 'gdp_per_capita'])
P = {'csv': csv(list(d.columns), rows), 'countries': C10, 'index2005': {}, 'pct': {}}
for cn, s in d.groupby('country', sort=False):
    s = s.set_index('year')['gdp_per_capita']; P['index2005'][cn] = {str(y): float(v / s[2005] * 100) for y, v in s.items()}
    full = s.reindex(range(2000, 2021)); ch = (full / full.shift(1) - 1) * 100; P['pct'][cn] = {str(y): float(v) for y, v in ch.items() if np.isfinite(v)}
ref['panel'] = P
rows = []
for cn in C10[:4]:
    for ind, b in [('GDP growth (annual %)', 2.0), ('Inflation, consumer prices (annual %)', 3.0)]:
        for y in range(2010, 2021): rows.append(['"' + cn + '"', '"' + ind + '"', y, round(float(rng.normal(b, 1.5)), 2)])
ref['panelind'] = {'csv': csv(['country', 'indicator', 'year', 'value'], rows), 'inds': ['GDP growth (annual %)', 'Inflation, consumer prices (annual %)'],
                   'second': {r[0].strip('"') + '|' + str(r[2]): r[3] for r in rows if r[1].strip('"').startswith('Inflation')}}

# ---------- quarters ----------
rows, gdp, un, qs = [], 12000.0, 5.0, []
for y in range(2015, 2021):
    for q in range(1, 5):
        gdp *= 1 + float(rng.normal(0.006, 0.004)); un = float(np.clip(un + rng.normal(0, 0.3), 3, 9)); g = round(gdp, 1); u = round(un, 1)
        rows.append([f'{y}Q{q}', '"{:,.1f}"'.format(g), f'{u}%']); qs.append((f'{y}Q{q}', g, u))
gd = pd.Series([x[1] for x in qs]); yoy = (gd / gd.shift(4) - 1) * 100
ref['quarters'] = {'csv': csv(['quarter', 'gdp_musd', 'unemployment'], rows), 'tidy': [[a, b, c] for a, b, c in qs], 'dec': {a: int(a[:4]) + (int(a[-1]) - 1) / 4 for a, _, _ in qs},
                   'yoy': {qs[i][0]: float(yoy[i]) for i in range(len(qs)) if np.isfinite(yoy[i])}}

# ---------- fiscal ----------
rows, tidy = [], []
for y in range(2010, 2022):
    rev = int(rng.integers(9000, 20000)); bal = int(rng.integers(-3000, 2500)); key = f'{y}/{(y + 1) % 100:02d}'
    if y == 2012: rows.append([key, '..', '"($1,250)"']); tidy.append([key, None, -1250]); continue
    rows.append([key, '"${:,}"'.format(rev), ('"(${:,})"'.format(-bal) if bal < 0 else '"${:,}"'.format(bal))]); tidy.append([key, rev, bal])
ref['fiscal'] = {'csv': csv(['fiscal_year', 'revenue', 'balance'], rows), 'tidy': tidy}

# ---------- coded ----------
SEX = {1: 'male', 2: 'female'}; EDU = {1: 'primary', 2: 'secondary', 3: 'tertiary'}
rows, tidy = [], []
for i in range(60):
    sx = int(rng.integers(1, 3)); ed = int(rng.choice([1, 2, 3, -9], p=[.3, .4, .2, .1])); inc = ['NA', '-', str(int(rng.integers(800, 5000)))][int(rng.choice(3, p=[.15, .1, .75]))]
    sat = int(rng.choice([1, 2, 3, 4, 5, -99], p=[.1, .15, .3, .25, .12, .08]))
    rows.append([i + 1, sx, ed, inc, sat])
    tidy.append([str(i + 1), SEX[sx], EDU.get(ed, ''), inc, '' if sat < 0 else str(sat)])
book = ['""', '"1=male 2=female"', '"1=primary 2=secondary 3=tertiary"', '"monthly, EUR"', '"1=very dissatisfied ... 5=very satisfied"']
ref['coded'] = {'csv': ','.join(['id', 'sex', 'educ', 'income', 'satisfied']) + '\n' + ','.join(book) + '\n' + '\n'.join(','.join(str(x) for x in r) for r in rows) + '\n', 'tidy': tidy,
                'nMissEduc': sum(1 for r in rows if r[2] < 0), 'nMissSat': sum(1 for r in rows if r[4] < 0)}

# ---------- monthly ----------
rows, v = [], 100.0
for y in range(2015, 2020):
    for m in range(1, 13): v *= 1 + float(rng.normal(0.002, 0.003)); rows.append([f'{y}-{m:02d}', round(v, 2)])
dec = lambda y, m: y + (datetime.date(y, m, 1) - datetime.date(y, 1, 1)).days / (datetime.date(y + 1, 1, 1) - datetime.date(y, 1, 1)).days
ref['monthly'] = {'csv': csv(['month', 'price_index'], rows), 'dec': {r[0]: dec(int(r[0][:4]), int(r[0][5:])) for r in rows}}

with open(os.path.join(out, 'ref-social2.json'), 'w', encoding='utf-8', newline='\n') as fh:
    json.dump(ref, fh, indent=1); fh.write('\n')
print('wrote', os.path.join(out, 'ref-social2.json'))
