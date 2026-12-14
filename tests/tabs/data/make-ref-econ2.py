"""Reference values for the Data workspace on economic tables, round econ19 (2026-12-09).

Writes ref-econ2.json into the folder given (default: this script's folder): made-up tables as statistics offices, databases and accounts hand
them over, and what pandas / NumPy compute on them, the values a careful person would keep:
  wdi       a statistics office's CSV export: two lines of metadata above the header, one column per year (2000 ... 2015), '..' for a missing
            value, an empty last column, two note lines below the table. The tidy copy (byte for byte), then a line per country over the years:
            the long table (pandas melt, the code kept), the compound annual growth rate of each country (first to last value, NumPy)
  databank  a database export: Country Name, Country Code, Series Name, Series Code, 2010 [YR2010] ...: two indicators (GDP and population),
            '..' missing, notes below. GDP per person (GDP / population of the same country and year) and its CAGR (NumPy)
  qwide     one column per quarter (2019Q1 ... 2021Q4), 'n/a' missing: the decimal years of the quarters, the change on a year earlier
            (four quarters before; pandas) and the CAGR over 2.75 years
  periods   a time written nine ways (2020-Q1, Q1 2020, 1Q2020, 2020:Q3, 2020M03, 2020-M03, FY2021, 2019/20, 2020H1): their decimal years
  money     currency signs, accounts' parentheses, percent signs, scale words that change within a column ($1.2bn beside $850m), and a column
            that mixes two currencies: the tidy copy (byte for byte), units and scale kept in the column names
  euro      a German export: 1.234,5 € and 12,5 %: the tidy copy
  macro     a yearly table: nominal GDP, a CPI (100 in 2010), population and a 0/1 recession column: per person, in real terms (2010 prices,
            then 2019 prices), both, their CAGR, the shaded periods (runs of 1)
  rec       a quarterly table with a 0/1 recession column: the shaded period in decimal years
  panel     a long panel (country, year, GDP, population, CPI = 100 in 2015 in every country): real GDP per person in 2015 prices, each
            country's own index
Every value is made up (fixed seed). pandas / NumPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-econ2.py
"""
import json, os, platform, sys
import numpy as np
import pandas as pd

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(1919)
ref = {'about': 'Made by make-ref-econ2.py (pandas, NumPy); made-up data; do not edit by hand.', 'software': {'python': platform.python_version(), 'pandas': pd.__version__, 'numpy': np.__version__}}

def js(v):   # a number as JavaScript's String(v) writes it
    r = repr(float(v)); return r[:-2] if r.endswith('.0') else r

def q(v):   # a CSV cell as the workspace's saveDerived writes it
    x = '' if v is None else str(v)
    return '"' + x.replace('"', '""') + '"' if any(c in x for c in '",\n\r') else x

def csv(head, rows):
    return '\n'.join(','.join(q(c) for c in r) for r in [head] + rows) + '\n'

def cagr(v0, v1, years):
    return float((v1 / v0) ** (1 / years) - 1)

# ---------- wdi: a statistics office's CSV export ----------
C6 = [('Arvenia', 'ARV', 520.0), ('Belmora', 'BLM', 2400.0), ('Corvast', 'CRV', 7800.0), ('Dunholt', 'DNH', 15500.0), ('Eskaria', 'ESK', 31000.0), ('Fennory', 'FNR', 61000.0)]
Y = list(range(2000, 2016))
cells = {}
for k, (n, c, base) in enumerate(C6):
    g = 0.02 + 0.006 * k
    for j, y in enumerate(Y):
        v = round(base * (1 + g) ** j * (1 + rng.normal(0, 0.01)), 1)
        miss = (k == 2 and j < 2) or (k == 4 and j == 7)
        cells[(n, y)] = None if miss else v
head = ['Country Name', 'Country Code', 'Indicator Name', 'Indicator Code'] + [str(y) for y in Y]
rows = [[n, c, 'GDP per capita (current US$)', 'NY.GDP.PCAP.CD'] + ['..' if cells[(n, y)] is None else ('%.1f' % cells[(n, y)]) for y in Y] for n, c, _ in C6]
raw = '"Data Source","World Development Indicators",\n\n"Last Updated Date","2026-11-01",\n\n' + ','.join('"' + h + '"' for h in head) + ',\n' + \
    '\n'.join(','.join('"' + x + '"' for x in r) + ',' for r in rows) + '\n\n"Source: made up for a test of SiliCoDraw."\n"Note: .. means not available."\n'
tidy = csv(head, rows)
w = pd.DataFrame(rows, columns=head).replace('..', np.nan)
lg = w.melt(id_vars=head[:4], value_vars=[str(y) for y in Y], var_name='year', value_name='v').dropna(subset=['v'])
lg['order'] = lg['Country Name'].map({n: i for i, (n, _, _) in enumerate(C6)}); lg = lg.sort_values(['order', 'year'], kind='stable')
long_csv = csv(['Country Name', 'Country Code', 'year', 'GDP per capita (current US$)'], [[r['Country Name'], r['Country Code'], r['year'], js(float(r['v']))] for _, r in lg.iterrows()])
gr = {}
for n, _, _ in C6:
    s = [(y, cells[(n, y)]) for y in Y if cells[(n, y)] is not None]
    gr[n] = {'from': str(s[0][0]), 'to': str(s[-1][0]), 'cagr': cagr(s[0][1], s[-1][1], s[-1][0] - s[0][0]), 'total': float(s[-1][1] / s[0][1] - 1)}
vals = {n + '|' + str(y): cells[(n, y)] for n, _, _ in C6 for y in Y if cells[(n, y)] is not None}
ref['wdi'] = {'csv': raw, 'tidy': tidy, 'long': long_csv, 'countries': [n for n, _, _ in C6], 'values': vals, 'growth': gr, 'label': 'GDP per capita (current US$)'}

# ---------- databank: two indicators ----------
C4 = [('Arvenia', 'ARV'), ('Belmora', 'BLM'), ('Corvast', 'CRV'), ('Dunholt', 'DNH')]
Y2 = list(range(2010, 2020))
gdp, pop = {}, {}
for k, (n, c) in enumerate(C4):
    for j, y in enumerate(Y2):
        gdp[(n, y)] = None if (k == 1 and j == 3) else float(round(4e9 * (k + 1) * (1.03 + 0.01 * k) ** j * (1 + rng.normal(0, 0.01))))
        pop[(n, y)] = None if (k == 3 and j == 9) else float(round(2.5e6 * (k + 1.5) * (1.008 + 0.002 * k) ** j))
hd = ['Country Name', 'Country Code', 'Series Name', 'Series Code'] + ['%d [YR%d]' % (y, y) for y in Y2]
rows = []
for n, c in C4:
    rows.append([n, c, 'GDP (current US$)', 'NY.GDP.MKTP.CD'] + ['..' if gdp[(n, y)] is None else js(gdp[(n, y)]) for y in Y2])
    rows.append([n, c, 'Population, total', 'SP.POP.TOTL'] + ['..' if pop[(n, y)] is None else js(pop[(n, y)]) for y in Y2])
raw = csv(hd, rows) + '\nData from database: Made-up Indicators\nLast Updated: 11/01/2026\n'
pc = {n + '|' + str(y): gdp[(n, y)] / pop[(n, y)] for n, _ in C4 for y in Y2 if gdp[(n, y)] is not None and pop[(n, y)] is not None}
pcg = {}
for n, _ in C4:
    s = [(y, pc[n + '|' + str(y)]) for y in Y2 if n + '|' + str(y) in pc]
    pcg[n] = cagr(s[0][1], s[-1][1], s[-1][0] - s[0][0])
ref['databank'] = {'csv': raw, 'countries': [n for n, _ in C4], 'inds': ['GDP (current US$)', 'Population, total'], 'pc': pc, 'pcCagr': pcg,
                   'pop': {n + '|' + str(y): pop[(n, y)] for n, _ in C4 for y in Y2 if pop[(n, y)] is not None}}

# ---------- qwide: one column per quarter ----------
Q = ['%dQ%d' % (y, k) for y in (2019, 2020, 2021) for k in (1, 2, 3, 4)]
dec = {lab: int(lab[:4]) + (int(lab[-1]) - 1) / 4 for lab in Q}
R5 = ['North', 'South', 'East', 'West', 'Centre']
qv = {}
for k, r in enumerate(R5):
    for j, lab in enumerate(Q):
        qv[(r, lab)] = None if (k == 3 and j == 6) else round(100 + 8 * k + 1.2 * j + (-6 if lab in ('2020Q2',) else 0) + rng.normal(0, 0.4), 1)
rows = [[r] + ['n/a' if qv[(r, lab)] is None else '%.1f' % qv[(r, lab)] for lab in Q] for r in R5]
raw = csv(['region'] + Q, rows)
df = pd.DataFrame({lab: [qv[(r, lab)] for r in R5] for lab in Q}, index=R5, dtype=float)
yoy = {}
for r in R5:
    for j, lab in enumerate(Q):
        if j >= 4 and not np.isnan(df.loc[r, lab]) and not np.isnan(df.loc[r, Q[j - 4]]):
            yoy[r + '|' + lab] = float((df.loc[r, lab] / df.loc[r, Q[j - 4]] - 1) * 100)
qg = {}
for r in R5:
    s = [(dec[lab], qv[(r, lab)]) for lab in Q if qv[(r, lab)] is not None]
    qg[r] = cagr(s[0][1], s[-1][1], s[-1][0] - s[0][0])
ref['qwide'] = {'csv': raw, 'regions': R5, 'dec': dec, 'yoy': yoy, 'cagr': qg}

# ---------- periods written nine ways ----------
def qlab(fmt, y, k): return fmt.format(y=y, k=k)
P = {}
for key, fmt, per in [('q1', '{y}-Q{k}', 'quarter'), ('q2', 'Q{k} {y}', 'quarter'), ('q3', '{k}Q{y}', 'quarter'), ('q4', '{y}:Q{k}', 'quarter')]:
    labs = [(qlab(fmt, 2020 + i // 4, i % 4 + 1), 2020 + i // 4 + (i % 4) / 4) for i in range(8)]
    P[key] = {'per': per, 'labs': labs}
P['m1'] = {'per': 'month', 'labs': [('2020M%02d' % (i + 1), 2020 + i / 12) for i in range(8)]}
P['m2'] = {'per': 'month', 'labs': [('2020-M%02d' % (i + 1), 2020 + i / 12) for i in range(8)]}
P['f1'] = {'per': 'fiscal', 'labs': [('FY%d' % (2014 + i), 2014 + i) for i in range(8)]}
P['f2'] = {'per': 'fiscal', 'labs': [('%d/%02d' % (2012 + i, (2013 + i) % 100), 2012 + i) for i in range(8)]}
P['h1'] = {'per': 'half', 'labs': [('%dH%d' % (2018 + i // 2, i % 2 + 1), 2018 + i // 2 + (i % 2) / 2) for i in range(8)]}
for k, v in P.items():
    v['csv'] = csv(['period', 'output'], [[lab, js(50 + 2.5 * i)] for i, (lab, _) in enumerate(v['labs'])])
ref['periods'] = P

# ---------- money ----------
yrs = list(range(2012, 2022))
mrows, trows = [], []
for i, y in enumerate(yrs):
    rev = round(1234.5 * (i + 1), 1); prof = -1200 if i % 3 else 3400; marg = round(12.3 + 0.7 * i, 1)
    cap = ('$%sbn' % js(round(1.2 + 0.1 * i, 1))) if i < 6 else ('$%dm' % (850 + 10 * i)); capv = round(1.2 + 0.1 * i, 1) if i < 6 else (850 + 10 * i) / 1000
    cost = ('$%s' % format(1000 + 10 * i, ',')) if i % 2 == 0 else ('€%d' % (900 + 10 * i))
    mrows.append([str(y), '$' + format(rev, ',.1f'), ('(1,200)' if prof < 0 else '3,400'), js(marg) + '%', cap, cost])
    trows.append([str(y), js(rev), js(prof), js(marg), js(capv), cost])
ref['money'] = {'csv': csv(['year', 'revenue', 'profit', 'margin', 'capex', 'cost'], mrows), 'tidy': csv(['year', 'revenue ($)', 'profit', 'margin (%)', 'capex ($ billions)', 'cost'], trows)}

# ---------- euro ----------
de = lambda v: '{:,.1f}'.format(v).replace(',', 'X').replace('.', ',').replace('X', '.')
erows, etrows = [], []
for i in range(8):
    u = round(1234.5 + 101.3 * i, 1); a = round(10.5 + i, 1)
    erows.append([str(2015 + i), de(u) + ' €', de(a) + ' %']); etrows.append([str(2015 + i), js(u), js(a)])
ref['euro'] = {'csv': '\n'.join(';'.join(r) for r in [['jahr', 'umsatz', 'anteil']] + erows) + '\n', 'tidy': csv(['jahr', 'umsatz (€)', 'anteil (%)'], etrows)}

# ---------- macro: per person, real terms, shaded periods ----------
Ym = list(range(2000, 2020))
cpi = {y: round(100 * 1.021 ** (y - 2010), 2) for y in Ym}
gm = {y: round(950 * 1.052 ** (y - 2000) * (0.96 if y in (2001, 2008, 2009) else 1), 1) for y in Ym}
pm = {y: round(4.8e6 * 1.009 ** (y - 2000)) for y in Ym}
rc = {y: 1 if y in (2001, 2008, 2009) else 0 for y in Ym}
mraw = csv(['year', 'nominal_gdp', 'cpi', 'population', 'recession'], [[str(y), js(gm[y]), js(cpi[y]), js(pm[y]), str(rc[y])] for y in Ym])
pcv = {str(y): gm[y] / pm[y] for y in Ym}
real10 = {str(y): gm[y] * cpi[2010] / cpi[y] for y in Ym}
rp10 = {str(y): (gm[y] / pm[y]) * cpi[2010] / cpi[y] for y in Ym}
rp19 = {str(y): (gm[y] / pm[y]) * cpi[2019] / cpi[y] for y in Ym}
real19 = {str(y): gm[y] * cpi[2019] / cpi[y] for y in Ym}
ref['macro'] = {'csv': mraw, 'pc': pcv, 'real10': real10, 'rp10': rp10, 'rp19': rp19, 'real19': real19, 'cagrRp10': cagr(rp10['2000'], rp10['2019'], 19),
                'cagrNominal': cagr(gm[2000], gm[2019], 19), 'bands': [[2001, 2002], [2008, 2010]]}

# ---------- rec: quarterly, one run ----------
qq = ['%dQ%d' % (2018 + i // 4, i % 4 + 1) for i in range(16)]
rr = [1 if 8 <= i <= 10 else 0 for i in range(16)]
ref['rec'] = {'csv': csv(['quarter', 'gdp', 'recession'], [[qq[i], js(500 + 4 * i - (30 if rr[i] else 0)), str(rr[i])] for i in range(16)]), 'band': [2020.0, 2020.75]}

# ---------- panel: real GDP per person, each country's own index ----------
C3 = ['Arvenia', 'Belmora', 'Corvast']
Yp = list(range(2010, 2020))
prow, rpp = [], {}
for k, n in enumerate(C3):
    for y in Yp:
        g = round(20000 * (k + 1) * 1.04 ** (y - 2010), 1); p = round(3e6 * (k + 1) * 1.01 ** (y - 2010)); c = round(100 * (1.015 + 0.01 * k) ** (y - 2015), 2)
        prow.append([n, str(y), js(g), js(p), js(c)])
cp = {(r[0], int(r[1])): float(r[4]) for r in prow}
for r in prow:
    n, y = r[0], int(r[1]); rpp[n + '|' + r[1]] = (float(r[2]) / float(r[3])) * cp[(n, 2015)] / cp[(n, y)]
ref['panel'] = {'csv': csv(['country', 'year', 'gdp_musd', 'population', 'cpi'], prow), 'rpp': rpp, 'countries': C3}

with open(os.path.join(out, 'ref-econ2.json'), 'w', encoding='utf8') as f:
    json.dump(ref, f, ensure_ascii=False, indent=1)
print('wrote', os.path.join(out, 'ref-econ2.json'))
