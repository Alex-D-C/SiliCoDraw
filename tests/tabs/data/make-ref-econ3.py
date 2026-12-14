"""Reference values for panel data in the Data workspace, round econ3 (2026-12-09).

Writes ref-econ3.json into the folder given (default: this script's folder): made-up long panels (one row per unit and time) and what
statsmodels / NumPy compute on them:
  fe        12 countries x 2008-2021, unbalanced (9 rows missing): GDP growth explained by investment and trade, with an oil price that is the
            same for every country in a year and a 0/1 column that never changes within a country (landlocked). Within (country fixed
            effects) estimate of gdp_growth_pct on investment_pct_gdp, trade_pct_gdp and oil_price_usd; then with year fixed effects too, where
            the oil price is left out (the year effects absorb it). Each: coefficient, cluster-robust SE, t, p, 95% CI, within R², n, units,
            periods
  firm      20 firms (a numeric firm_id) x 12 quarters (2019Q1 ... 2021Q4), balanced: log_sales on rd_spend_musd and employees, firm fixed
            effects, then firm and quarter fixed effects
  did       18 states x 2011-2020, unbalanced (3 rows missing), a 0/1 treated column and no before/after column: the start (2016) is chosen
            by the user. The 2 x 2 difference-in-differences: the four cell means, the interaction coefficient of
            y ~ treated + post + treated:post with SEs clustered by state, the means of each group before the start and their gap, the slope
            of the gap over the years before (least squares)
  didpost   15 counties x 2014-2021, balanced, treated and post (0/1) columns: the same
  didforce  14 regions x 2010-2019, a 0/1 policy column that is 1 from 2015 on in the treated regions (in force): the same with start 2015
  didevent  16 schools x 2012-2021, a reform_year column (2017 in the treated schools, blank in the others): the same with start 2017
  stagger   a policy column that starts in different years (2014 for some, 2017 for others): staggered, no 2 x 2 estimate
How the numbers are made:
  - The fixed effects estimate is the least-squares dummy-variable regression: statsmodels ols('y ~ x1 + x2 + C(unit)' [+ ' + C(time)']).
  - Standard errors: statsmodels cov_type='cluster' with the units as groups (CR1: the sandwich times G/(G-1) x (N-1)/(N-K), K counting
    every coefficient of that regression, the dummies included) and use_t=True: t tests and intervals on G - 1 degrees of freedom (as Stata;
    statsmodels' default use_t=False would use the normal distribution, too optimistic with few clusters).
  - Within R²: 1 - (sum of squared residuals) / (sum of squares of y around each unit's own mean), from the same residuals (NumPy).
  - The 2 x 2 DiD: statsmodels ols('y ~ treated * post') clustered by unit, use_t=True (K = 4); the cell means by pandas groupby; the gap
    slope by numpy.polyfit (degree 1) of (treated mean - control mean) on the time.
Every value is made up (fixed seed). statsmodels / pandas / NumPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-econ3.py
"""
import json, os, platform, sys
import numpy as np
import pandas as pd
import statsmodels
import statsmodels.formula.api as smf

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(3303)
ref = {'about': 'Made by make-ref-econ3.py (statsmodels, pandas, NumPy); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'statsmodels': statsmodels.__version__, 'pandas': pd.__version__, 'numpy': np.__version__}}


def q(v):
    x = '' if v is None else str(v)
    return '"' + x.replace('"', '""') + '"' if any(c in x for c in '",\n\r') else x


def csv(head, rows):
    return '\n'.join(','.join(q(c) for c in r) for r in [head] + rows) + '\n'


def fl(v):
    return float(v)


def fe_fit(d, y, xs, unit, time=None):
    """The fixed effects regression as statsmodels gives it (dummies), clustered by unit, t on G - 1 df."""
    d = d.dropna(subset=[y] + xs + [unit, time] if time else [y] + xs + [unit]).copy()
    d['_u'] = d[unit].astype(str)
    f = y + ' ~ ' + ' + '.join(xs) + ' + C(_u)'
    if time:
        d['_t'] = d[time].astype(str)
        f += ' + C(_t)'
    g = pd.factorize(d['_u'])[0]
    m = smf.ols(f, d).fit(cov_type='cluster', cov_kwds={'groups': g}, use_t=True)
    ci = m.conf_int()
    within = d[y] - d.groupby('_u')[y].transform('mean')
    G = int(len(set(g)))
    per = d.groupby('_u').size()
    out = {'y': y, 'x': xs, 'n': int(len(d)), 'units': G, 'periods': int(d[time or 'year'].nunique()) if (time or 'year') in d else None,
           'K': int(len(m.params)), 'df': int(m.df_resid_inference), 'r2w': fl(1 - (m.resid ** 2).sum() / (within ** 2).sum()),
           'minT': int(per.min()), 'maxT': int(per.max()),
           'coefs': [{'term': x, 'b': fl(m.params[x]), 'se': fl(m.bse[x]), 't': fl(m.tvalues[x]), 'p': fl(m.pvalues[x]),
                      'ci': [fl(ci.loc[x, 0]), fl(ci.loc[x, 1])]} for x in xs]}
    assert out['df'] == G - 1
    return out


def did_fit(d, y, unit, time, treat, start):
    """The 2 x 2 difference-in-differences: the regression with the interaction, clustered by unit; the cell means; the years before."""
    d = d.dropna(subset=[y]).copy()
    d['_D'] = d[treat].astype(int)
    d['_P'] = (d[time] >= start).astype(int)
    g = pd.factorize(d[unit])[0]
    m = smf.ols(y + ' ~ _D * _P', d).fit(cov_type='cluster', cov_kwds={'groups': g}, use_t=True)
    ci = m.conf_int()
    cell = d.groupby(['_D', '_P'])[y].agg(['mean', 'size'])
    cells = {('treated' if D else 'control') + '_' + ('after' if P else 'before'): {'mean': fl(cell.loc[(D, P), 'mean']), 'n': int(cell.loc[(D, P), 'size'])}
             for D in (0, 1) for P in (0, 1)}
    diff = (cells['treated_after']['mean'] - cells['treated_before']['mean']) - (cells['control_after']['mean'] - cells['control_before']['mean'])
    k = '_D:_P'
    assert abs(diff - m.params[k]) < 1e-9 * max(1, abs(diff))
    pre = d[d['_P'] == 0].groupby([time, '_D'])[y].mean().unstack()
    pre_rows = [{'t': fl(t), 'treated': fl(r[1]), 'control': fl(r[0]), 'gap': fl(r[1] - r[0])} for t, r in pre.iterrows()]
    slope = fl(np.polyfit([r['t'] for r in pre_rows], [r['gap'] for r in pre_rows], 1)[0]) if len(pre_rows) >= 2 else None
    G = int(len(set(g)))
    return {'y': y, 'start': fl(start), 'n': int(len(d)), 'units': G, 'treatedUnits': int(d.loc[d['_D'] == 1, unit].nunique()),
            'cells': cells, 'did': fl(m.params[k]), 'se': fl(m.bse[k]), 't': fl(m.tvalues[k]), 'p': fl(m.pvalues[k]),
            'ci': [fl(ci.loc[k, 0]), fl(ci.loc[k, 1])], 'df': int(m.df_resid_inference), 'pre': pre_rows, 'gapSlope': slope,
            'b': {'treated': fl(m.params['_D']), 'post': fl(m.params['_P']), 'const': fl(m.params['Intercept'])}}


# ---------- fe: countries x years, unbalanced ----------
NAMES = ['Arvenia', 'Belmora', 'Corvast', 'Dunholt', 'Eskaria', 'Fennory', 'Galdera', 'Harrowmere', 'Istrand', 'Jorvale', 'Kesmark', 'Lunavia']
YRS = list(range(2008, 2022))
oil = {y: round(60 + 25 * np.sin((y - 2008) / 2.2) + rng.normal(0, 4), 1) for y in YRS}
rows = []
for k, c in enumerate(NAMES):
    a = rng.normal(0, 1.5)
    land = 1 if k % 4 == 1 else 0
    for y in YRS:
        inv = 18 + 2.5 * a + rng.normal(0, 3)
        tr = 55 + 12 * a + rng.normal(0, 9)
        gr = 0.8 + 1.2 * a - 0.6 * land + 0.14 * inv + 0.025 * tr + 0.012 * oil[y] + 0.4 * np.sin(y) + rng.normal(0, 0.9)
        rows.append([c, y, round(gr, 2), round(inv, 2), round(tr, 1), oil[y], land])
drop = sorted(rng.choice(len(rows), 9, replace=False).tolist())
rows = [r for i, r in enumerate(rows) if i not in drop]
head = ['country', 'year', 'gdp_growth_pct', 'investment_pct_gdp', 'trade_pct_gdp', 'oil_price_usd', 'landlocked']
d = pd.DataFrame(rows, columns=head)
ref['fe'] = {'csv': csv(head, rows), 'units': len(NAMES), 'periods': len(YRS), 'balanced': False,
             'one': fe_fit(d, 'gdp_growth_pct', ['investment_pct_gdp', 'trade_pct_gdp', 'oil_price_usd'], 'country'),
             'two': fe_fit(d, 'gdp_growth_pct', ['investment_pct_gdp', 'trade_pct_gdp'], 'country', 'year'),
             'oneTwoX': fe_fit(d, 'gdp_growth_pct', ['investment_pct_gdp'], 'country')}

# ---------- firm: numeric ids x quarters, balanced ----------
QS = [f'{y}Q{k}' for y in (2019, 2020, 2021) for k in (1, 2, 3, 4)]
rows = []
for f in range(1, 21):
    a = rng.normal(0, 1)
    for j, qq in enumerate(QS):
        rd = 4 + 1.5 * a + rng.normal(0, 0.8)
        emp = round(200 + 80 * a + rng.normal(0, 25))
        ls = 9 + 0.8 * a + 0.22 * rd + 0.002 * emp + 0.03 * j - (0.25 if qq.startswith('2020Q2') else 0) + rng.normal(0, 0.15)
        rows.append([f, qq, round(ls, 4), round(rd, 3), emp])
head = ['firm_id', 'quarter', 'log_sales', 'rd_spend_musd', 'employees']
d = pd.DataFrame(rows, columns=head)
ref['firm'] = {'csv': csv(head, rows), 'units': 20, 'periods': 12, 'balanced': True,
               'one': fe_fit(d, 'log_sales', ['rd_spend_musd', 'employees'], 'firm_id'),
               'two': fe_fit(d.assign(year=d['quarter']), 'log_sales', ['rd_spend_musd', 'employees'], 'firm_id', 'quarter')}
ref['firm']['one']['periods'] = 12
ref['firm']['two']['periods'] = 12


def did_table(n_units, years, n_treated, start, prefix, eff, rng, drop=0):
    rows = []
    for i in range(n_units):
        tr = 1 if i < n_treated else 0
        a = rng.normal(0, 2)
        for y in years:
            v = 60 + a + 0.35 * (y - years[0]) + 1.2 * tr + 0.05 * tr * (y - years[0]) + eff * tr * (y >= start) + rng.normal(0, 0.8)
            rows.append([f'{prefix} {i + 1:02d}', y, tr, round(v, 2)])
    if drop:
        dd = sorted(rng.choice(len(rows), drop, replace=False).tolist())
        rows = [r for k, r in enumerate(rows) if k not in dd]
    return rows


# ---------- did: treated, no before/after column (the start is chosen) ----------
YD = list(range(2011, 2021))
rows = did_table(18, YD, 7, 2016, 'State', 2.4, rng, drop=3)
head = ['state', 'year', 'treated', 'employment_rate']
d = pd.DataFrame(rows, columns=head)
ref['did'] = {'csv': csv(head, rows), 'res': did_fit(d, 'employment_rate', 'state', 'year', 'treated', 2016),
              'res2014': did_fit(d, 'employment_rate', 'state', 'year', 'treated', 2014)}

# ---------- didpost: treated and post columns ----------
YP = list(range(2014, 2022))
rows = did_table(15, YP, 6, 2018, 'County', -1.7, rng)
rows = [r[:3] + [1 if r[1] >= 2018 else 0] + r[3:] for r in rows]
head = ['county', 'year', 'treated', 'post', 'poverty_rate']
d = pd.DataFrame(rows, columns=head)
ref['didpost'] = {'csv': csv(head, rows), 'res': did_fit(d, 'poverty_rate', 'county', 'year', 'treated', 2018)}

# ---------- didforce: a policy in force (1 from 2015 in the treated regions) ----------
YF = list(range(2010, 2020))
rows = did_table(14, YF, 6, 2015, 'Region', 3.1, rng)
rows = [[r[0], r[1], 1 if (r[2] == 1 and r[1] >= 2015) else 0, r[3]] for r in rows]
head = ['region', 'year', 'policy', 'enrollment_pct']
d = pd.DataFrame(rows, columns=head)
d['ever'] = d.groupby('region')['policy'].transform('max')
ref['didforce'] = {'csv': csv(head, rows), 'res': did_fit(d, 'enrollment_pct', 'region', 'year', 'ever', 2015)}

# ---------- didevent: a reform year column (blank in the schools never reformed) ----------
YE = list(range(2012, 2022))
rows = did_table(16, YE, 7, 2017, 'School', 4.0, rng)
rows = [[r[0], r[1], 2017 if r[2] == 1 else '', r[3]] for r in rows]
head = ['school', 'year', 'reform_year', 'test_score']
d = pd.DataFrame(rows, columns=head)
d['tr'] = (d['reform_year'] != '').astype(int)
ref['didevent'] = {'csv': csv(head, rows), 'res': did_fit(d, 'test_score', 'school', 'year', 'tr', 2017)}

# ---------- stagger: the policy starts in different years ----------
rows = []
for i in range(10):
    st = 2014 if i < 3 else 2017 if i < 6 else None
    a = rng.normal(0, 1)
    for y in range(2011, 2021):
        rows.append([f'District {i + 1:02d}', y, 1 if st and y >= st else 0, round(50 + a + 0.3 * (y - 2011) + (2 if st and y >= st else 0) + rng.normal(0, 0.7), 2)])
head = ['district', 'year', 'policy', 'turnout_pct']
ref['stagger'] = {'csv': csv(head, rows), 'starts': {'2014': 3, '2017': 3}}

with open(os.path.join(out, 'ref-econ3.json'), 'w') as f:
    json.dump(ref, f, indent=1)
    f.write('\n')
print('wrote', os.path.join(out, 'ref-econ3.json'))
