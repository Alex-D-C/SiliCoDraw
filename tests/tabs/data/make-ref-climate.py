"""Reference values for climate and seasonal time series in the Data workspace, round climate (2026-12-09).

Writes ref-climate.json into the folder given (default: this script's folder): made-up series as stations, gauges and offices hand them
over, and what NumPy / SciPy / pandas / statsmodels compute on them, the values a climate or environmental scientist would check:
  monthly  a station's monthly mean temperature (date as 2001-03, 1981-01 to 2022-12, 4 months missing, one of them a December):
           the climatology of each calendar month over the full record and over 1991-2020 (mean, SD, n, min, max), every month's anomaly
           against 1991-2020, the seasonal means (DJF with December counted to the next winter: pandas resample 'QS-DEC'), the annual means of
           complete years and their anomalies (the anomaly bars), the trend of the annual means (OLS with scipy.stats.linregress; the
           Mann-Kendall test by its definition; Sen's slope and its interval by scipy.stats.theilslopes; the lag-1 autocorrelation of the
           residuals, checked against statsmodels' acf; the interval widened for it, Santer et al. 2000), the 12-month running mean (pandas
           rolling, centered, on the months reindexed to a full grid)
  daily    two stations, daily maximum temperature, dates written 15/01/2016 (day/month/year), 2016-2021, gaps in each: the monthly means
           of the months that pass the 3/5 rule (no more than 5 days missing in all and no more than 3 in a row), the climatology per station,
           the annual means of complete years, the gaps as said, the 30-day running mean
  annual   one value per year (1900-2023): anomalies against 1961-1990, the bars of the last 60 years, the 10-year running mean, the trend
  pheno    the day of first flowering each year (whole days, so ties), one year missing: Mann-Kendall with the tie correction, Sen's slope,
           the lag-1 autocorrelation over consecutive years only
  rain     year and month name in two columns (1991-2020): the copy with one date column (byte for byte), totals per season and year
  mwide    a year per row and a column per month (Year, Jan ... Dec, Annual; *** missing): the copy with one row per month (byte for byte)
  sales    monthly sales with months written as Jan 2019: totals per year
  formats  one small table per way of writing a date: each cell's date as ISO 8601
The Mann-Kendall test is written here from its definition (Mann 1945, Kendall 1975: S, its variance with the tie correction, Z with the
continuity correction, the two-sided normal p), because pymannkendall is not installed; S is checked against scipy.stats.kendalltau.
Every value is made up (fixed seed). Reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-climate.py
"""
import calendar, json, math, os, platform, sys
import numpy as np
import pandas as pd
import scipy
from scipy import stats
import statsmodels
from statsmodels.tsa.stattools import acf

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(20261209)
ref = {'about': 'Made by make-ref-climate.py (NumPy, SciPy, pandas, statsmodels); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'numpy': np.__version__, 'scipy': scipy.__version__, 'pandas': pd.__version__, 'statsmodels': statsmodels.__version__}}
MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']


def fl(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else float(v)


def q(v):   # a CSV cell as the workspace's saveDerived writes it
    x = '' if v is None else str(v)
    return '"' + x.replace('"', '""') + '"' if any(c in x for c in '",\n\r') else x


def csv(head, rows):
    return '\n'.join(','.join(q(c) for c in r) for r in [head] + rows) + '\n'


def js(v):   # a number as JavaScript's String(v) writes it
    r = repr(float(v)); return r[:-2] if r.endswith('.0') else r


def ar1(n, phi, sd):
    e = rng.normal(0, sd, n); x = np.zeros(n)
    for i in range(n):
        x[i] = (phi * x[i - 1] if i else 0) + e[i]
    return x


def mann_kendall(x):   # by its definition (x in time order)
    x = np.asarray(x, float); n = len(x)
    s = 0
    for i in range(n - 1):
        s += int(np.sum(np.sign(x[i + 1:] - x[i])))
    _, cnt = np.unique(x, return_counts=True)
    var = (n * (n - 1) * (2 * n + 5) - float(np.sum(cnt * (cnt - 1) * (2 * cnt + 5)))) / 18.0
    z = (s - 1) / math.sqrt(var) if s > 0 else (s + 1) / math.sqrt(var) if s < 0 else 0.0
    p = 2 * stats.norm.sf(abs(z))
    return {'S': s, 'var': var, 'Z': z, 'p': float(p), 'tau': s / (n * (n - 1) / 2), 'n': n}


def trend(years, vals):
    t = np.asarray(years, float); y = np.asarray(vals, float); n = len(y)
    lr = stats.linregress(t, y)
    tq = stats.t.ppf(0.975, n - 2)
    res = y - (lr.intercept + lr.slope * t)
    # the lag-1 autocorrelation of the residuals: over pairs of consecutive years only
    num = sum(res[i] * res[i + 1] for i in range(n - 1) if t[i + 1] - t[i] == 1)
    r1 = num / float(np.sum(res ** 2))
    if all(t[i + 1] - t[i] == 1 for i in range(n - 1)):   # no gap: the same as statsmodels' acf (the residuals have mean 0)
        a = acf(res, nlags=1, adjusted=False, fft=False)[1]
        assert abs(a - r1) < 1e-12, (a, r1)
    neff = n * (1 - r1) / (1 + r1) if r1 > 0 else float(n)
    adj = None
    if neff > 3:
        se2 = lr.stderr * math.sqrt((n - 2) / (neff - 2))
        tq2 = stats.t.ppf(0.975, neff - 2)
        adj = {'se': se2, 'lo': lr.slope - tq2 * se2, 'hi': lr.slope + tq2 * se2, 'p': float(2 * stats.t.sf(abs(lr.slope / se2), neff - 2)), 'df': neff - 2}
    mk = mann_kendall(y)
    kt = stats.kendalltau(t, y)   # S cross-checked (no ties in time): S = tau_b * sqrt(n0 (n0 - n2)), n2 = the pairs tied in y
    n0 = n * (n - 1) / 2; _, cnt = np.unique(y, return_counts=True); n2 = float(np.sum(cnt * (cnt - 1) / 2))
    assert abs(kt.statistic * math.sqrt(n0 * (n0 - n2)) - mk['S']) < 1e-6, (kt.statistic, mk['S'])
    ts = stats.theilslopes(y, t, 0.95)
    sl = [(y[j] - y[i]) / (t[j] - t[i]) for i in range(n) for j in range(i + 1, n)]
    assert abs(float(np.median(sl)) - ts.slope) < 1e-12
    return {'n': n, 'from': int(t[0]), 'to': int(t[-1]),
            'ols': {'slope': lr.slope, 'se': lr.stderr, 'lo': lr.slope - tq * lr.stderr, 'hi': lr.slope + tq * lr.stderr, 'p': float(lr.pvalue), 'intercept': lr.intercept, 'r2': lr.rvalue ** 2},
            'r1': r1, 'neff': neff, 'adj': adj, 'mk': mk, 'sen': {'slope': ts.slope, 'lo': ts.low_slope, 'hi': ts.high_slope}}


def months_grid(y0, m0, y1, m1):
    out_ = []; y, m = y0, m0
    while (y, m) <= (y1, m1):
        out_.append((y, m)); m += 1
        if m > 12: y, m = y + 1, 1
    return out_


def clim(mv, base):   # mv: {(y, m): value}; base (y0, y1) -> per month {mean, sd, n, min, max}
    o = {}
    for m in range(1, 13):
        v = np.array([x for (y, mm), x in mv.items() if mm == m and base[0] <= y <= base[1]])
        o[m] = {'mean': float(v.mean()) if len(v) else None, 'sd': float(v.std(ddof=1)) if len(v) > 1 else None, 'n': int(len(v)),
                'min': float(v.min()) if len(v) else None, 'max': float(v.max()) if len(v) else None}
    return o


def seasons(mv, agg):   # {(y, m): v} -> {year: {DJF, MAM, JJA, SON}} with all 3 months present; December counted to the next winter
    s = pd.Series({pd.Timestamp(y, m, 1): v for (y, m), v in mv.items()}).sort_index()
    full = s.reindex(pd.date_range(s.index[0], s.index[-1], freq='MS'))
    r = full.resample('QS-DEC')
    v = r.sum(min_count=3) if agg == 'sum' else r.mean()
    c = r.count()
    o = {}
    for ts_, val in v.items():
        if c[ts_] != 3:
            continue
        name = {12: 'DJF', 3: 'MAM', 6: 'JJA', 9: 'SON'}[ts_.month]
        yr = ts_.year + 1 if ts_.month == 12 else ts_.year
        o.setdefault(str(yr), {})[name] = float(val)
    # the same by hand
    for yr, d in o.items():
        for nm, mm in (('DJF', ((int(yr) - 1, 12), (int(yr), 1), (int(yr), 2))), ('MAM', ((int(yr), 3), (int(yr), 4), (int(yr), 5))), ('JJA', ((int(yr), 6), (int(yr), 7), (int(yr), 8))), ('SON', ((int(yr), 9), (int(yr), 10), (int(yr), 11)))):
            if nm in d:
                xs = [mv[k] for k in mm]; h = sum(xs) if agg == 'sum' else sum(xs) / 3
                assert abs(h - d[nm]) < 1e-9, (yr, nm)
    return o


def annual(mv, agg):   # complete calendar years only
    o = {}
    for y in sorted({y for y, _ in mv}):
        xs = [mv.get((y, m)) for m in range(1, 13)]
        if all(x is not None for x in xs):
            o[y] = float(np.sum(xs)) if agg == 'sum' else float(np.mean(xs))
    return o


def running(series_by_slot, slots, k):   # pandas rolling, centered, on a full grid: a value only where the whole window is present
    s = pd.Series([series_by_slot.get(sl, np.nan) for sl in slots], dtype=float)
    r = s.rolling(k, center=True, min_periods=k).mean()
    # the window by its definition: from i - floor(k/2) to i + ceil(k/2) - 1
    for i in range(len(slots)):
        a, b = i - k // 2, i - k // 2 + k - 1
        if a < 0 or b >= len(slots) or s[a:b + 1].isna().any():
            assert math.isnan(r[i]); continue
        assert abs(float(s[a:b + 1].mean()) - r[i]) < 1e-9
    return {slots[i]: float(r[i]) for i in range(len(slots)) if not math.isnan(r[i]) and slots[i] in series_by_slot}


def mkey(y, m):
    return '%d-%02d' % (y, m)


# ---------- monthly: a station's monthly mean temperature ----------
grid = months_grid(1981, 1, 2022, 12)
noise = ar1(len(grid), 0.5, 0.8)
mv = {}
for k, (y, m) in enumerate(grid):
    mv[(y, m)] = round(9 + 8 * math.sin(2 * math.pi * (m - 4) / 12) + 0.025 * (y - 1981 + (m - 1) / 12) + noise[k], 2)
for gone in [(1998, 3), (2005, 7), (2005, 8), (2012, 12)]:
    del mv[gone]
rows = [[mkey(y, m), '%.2f' % mv[(y, m)]] for (y, m) in grid if (y, m) in mv]
M = {'csv': csv(['date', 'temperature_c'], rows), 'n': len(mv), 'missing': ['1998-03', '2005-07', '2005-08', '2012-12']}
M['climFull'] = {str(m): v for m, v in clim(mv, (1981, 2022)).items()}
c91 = clim(mv, (1991, 2020))
M['clim9120'] = {str(m): v for m, v in c91.items()}
M['anom9120'] = {mkey(y, m): mv[(y, m)] - c91[m]['mean'] for (y, m) in mv}
M['seasons'] = seasons(mv, 'mean')
an = annual(mv, 'mean')
M['annual'] = {str(y): v for y, v in an.items()}
anA = {y: float(np.mean([mv[(y, m)] - c91[m]['mean'] for m in range(1, 13)])) for y in an}
M['annualAnom9120'] = {str(y): v for y, v in anA.items()}
cF = clim(mv, (1981, 2022))
M['annualAnomFull'] = {str(y): float(np.mean([mv[(y, m)] - cF[m]['mean'] for m in range(1, 13)])) for y in an}
M['trend'] = trend(list(an.keys()), list(an.values()))
M['run12'] = {mkey(*sl): v for sl, v in running(mv, grid, 12).items()}
# the same trend on the anomalies: the slope is the same (each year moves by a constant)
assert abs(trend(list(anA.keys()), list(anA.values()))['ols']['slope'] - M['trend']['ols']['slope']) < 1e-12
ref['monthly'] = M

# ---------- daily: two stations, dates written day/month/year ----------
days = pd.date_range('2016-01-01', '2021-12-31', freq='D')
gaps = {'Hilltop': ['2017-03-10', '2017-03-11', '2017-03-12', '2017-03-13', '2019-07-01', '2019-07-15', '2019-07-20'],
        'Valley': ['2018-11-05', '2018-11-06', '2018-11-12', '2018-11-18', '2018-11-24', '2018-11-29']}
D = {'stations': ['Hilltop', 'Valley'], 'st': {}}
drows = []
for si, stn in enumerate(D['stations']):
    nz = ar1(len(days), 0.7, 1.6)
    vals = {}
    for k, d in enumerate(days):
        doy = d.day_of_year
        v = round(14 - 3 * si + 9 * math.sin(2 * math.pi * (doy - 105) / 365.25) + 0.04 * (d.year - 2016) + nz[k], 1)
        vals[d.strftime('%Y-%m-%d')] = v
    for g in gaps[stn]:
        del vals[g]
    for d in days:
        iso = d.strftime('%Y-%m-%d')
        if iso in vals:
            drows.append([stn, d.strftime('%d/%m/%Y'), '%.1f' % vals[iso]])
    # monthly means of the months that pass the 3/5 rule
    mm, why = {}, {}
    for y in range(2016, 2022):
        for m in range(1, 13):
            nd = calendar.monthrange(y, m)[1]
            have = [vals.get('%d-%02d-%02d' % (y, m, dd)) for dd in range(1, nd + 1)]
            miss = sum(1 for x in have if x is None); run = best = 0
            for x in have:
                run = run + 1 if x is None else 0; best = max(best, run)
            if miss > 5 or best > 3:
                why[mkey(y, m)] = {'missing': miss, 'run': best}; continue
            mm[(y, m)] = float(np.mean([x for x in have if x is not None]))
    cf = clim(mm, (2016, 2021))
    an_d = annual(mm, 'mean')
    s = pd.Series(vals); s.index = pd.to_datetime(s.index); full = s.reindex(days)
    r30 = full.rolling(30, center=True, min_periods=30).mean()
    D['st'][stn] = {'n': len(vals), 'missingDays': len(gaps[stn]), 'gaps': None, 'months': {mkey(*k): v for k, v in mm.items()}, 'failed': why,
                    'clim': {str(m): v for m, v in cf.items()}, 'annual': {str(y): v for y, v in an_d.items()},
                    'anom': {d: vals[d] - cf[int(d[5:7])]['mean'] for d in sorted(vals)},
                    'run30': {d.strftime('%Y-%m-%d'): float(r30[d]) for d in days if not math.isnan(r30[d]) and d.strftime('%Y-%m-%d') in vals}}
    runs = []; cur = None
    for d in days:
        iso = d.strftime('%Y-%m-%d')
        if iso not in vals:
            if cur and (d - pd.Timestamp(cur[1])).days == 1: cur[1] = iso
            else:
                cur = [iso, iso]; runs.append(cur)
    D['st'][stn]['gaps'] = runs
D['csv'] = csv(['station', 'date', 'temp_c'], drows)
ref['daily'] = D

# ---------- annual: one value per year ----------
yrs = list(range(1900, 2024))
nz = ar1(len(yrs), 0.4, 0.12)
av = {y: round(13.6 + 0.0004 * (y - 1900) ** 2 / 10 + 0.003 * (y - 1900) + nz[k], 2) for k, y in enumerate(yrs)}
A = {'csv': csv(['year', 'temperature_c'], [[str(y), '%.2f' % av[y]] for y in yrs])}
b = float(np.mean([av[y] for y in range(1961, 1991)]))
A['base6190'] = b
A['baseFull'] = float(np.mean(list(av.values())))
A['anom6190'] = {str(y): av[y] - b for y in yrs}
A['bars'] = [str(y) for y in yrs[-60:]]
A['run10'] = {str(sl): v for sl, v in running(av, yrs, 10).items()}
A['trend'] = trend(yrs, [av[y] for y in yrs])
ref['annual'] = A

# ---------- pheno: day of first flowering, whole days ----------
py = [y for y in range(1985, 2023) if y != 2003]
nz = ar1(len(py), 0.3, 4.0)
pv = {y: int(round(120 - 0.22 * (y - 1985) + nz[k])) for k, y in enumerate(py)}
P = {'csv': csv(['year', 'first_flowering_doy'], [[str(y), str(pv[y])] for y in py]), 'trend': trend(py, [pv[y] for y in py])}
_, cnt = np.unique(list(pv.values()), return_counts=True); P['ties'] = int(np.sum(cnt > 1))
ref['pheno'] = P

# ---------- rain: year and month in two columns ----------
rv = {}
for y in range(1991, 2021):
    for m in range(1, 13):
        rv[(y, m)] = round(float(max(0.0, 60 + 35 * math.cos(2 * math.pi * (m - 1) / 12) + rng.gamma(2.0, 12.0) - 24)), 1)
R = {'csv': csv(['year', 'month', 'rainfall_mm'], [[str(y), MON[m - 1], '%.1f' % rv[(y, m)]] for y in range(1991, 2021) for m in range(1, 13)])}
R['copy'] = csv(['date', 'rainfall_mm'], [[mkey(y, m), '%.1f' % rv[(y, m)]] for y in range(1991, 2021) for m in range(1, 13)])
R['seasons'] = seasons(rv, 'sum')
R['annual'] = {str(y): v for y, v in annual(rv, 'sum').items()}
R['clim'] = {str(m): v for m, v in clim(rv, (1991, 2020)).items()}
ref['rain'] = R

# ---------- mwide: a row per year, a column per month ----------
wv = {}
for y in range(1961, 2001):
    for m in range(1, 13):
        wv[(y, m)] = round(9.5 + 6 * math.sin(2 * math.pi * (m - 4) / 12) + 0.02 * (y - 1961) + float(rng.normal(0, 0.9)), 1)
miss = {(1970, 2), (1988, 11)}
head = ['Year'] + MON + ['Annual']
rows = []
for y in range(1961, 2001):
    cells = [str(y)] + ['***' if (y, m) in miss else '%.1f' % wv[(y, m)] for m in range(1, 13)]
    have = [wv[(y, m)] for m in range(1, 13) if (y, m) not in miss]
    rows.append(cells + ['***' if len(have) < 12 else '%.2f' % (sum(have) / 12)])
W = {'csv': csv(head, rows)}
W['copy'] = csv(['date', 'value'], [[mkey(y, m), '%.1f' % wv[(y, m)]] for y in range(1961, 2001) for m in range(1, 13) if (y, m) not in miss])
long_ = pd.DataFrame(rows, columns=head).melt(id_vars=['Year'], value_vars=MON, var_name='mon', value_name='v')
long_ = long_[long_['v'] != '***']
assert len(long_) == 40 * 12 - 2
ref['mwide'] = W

# ---------- sales: months written as Jan 2019 ----------
sv = {}
for y in range(2016, 2024):
    for m in range(1, 13):
        sv[(y, m)] = int(round(1000 + 300 * math.sin(2 * math.pi * (m - 9) / 12) + 25 * (y - 2016) + float(rng.normal(0, 60))))
ref['sales'] = {'csv': csv(['month', 'sales_usd'], [['%s %d' % (MON[m - 1], y), str(sv[(y, m)])] for y in range(2016, 2024) for m in range(1, 13)]),
                'annual': {str(y): float(sum(sv[(y, m)] for m in range(1, 13))) for y in range(2016, 2024)}}

# ---------- formats: one table per way of writing a date ----------
F = {}
d0 = pd.date_range('2020-01-27', periods=12, freq='D')   # crosses into February: a day above 12 in every table
def fmt_table(fn, name='date'):
    return {'csv': csv([name, 'value'], [[fn(d), str(10 + k)] for k, d in enumerate(d0)]), 'iso': [d.strftime('%Y-%m-%d') for d in d0]}
F['dmy'] = fmt_table(lambda d: d.strftime('%d/%m/%Y'))
F['mdy'] = fmt_table(lambda d: d.strftime('%m/%d/%Y'))
F['ymd'] = fmt_table(lambda d: d.strftime('%Y/%m/%d'))
F['dot'] = fmt_table(lambda d: d.strftime('%d.%m.%Y'))
F['dmon'] = fmt_table(lambda d: d.strftime('%d-%b-%Y'))
F['mony'] = fmt_table(lambda d: '%s %d, %d' % (d.strftime('%b'), d.day, d.year))
F['long'] = fmt_table(lambda d: '%d %s %d' % (d.day, d.strftime('%B'), d.year))
F['nopad'] = fmt_table(lambda d: '%d/%d/%d' % (d.day, d.month, d.year))
F['isoT'] = fmt_table(lambda d: d.strftime('%Y-%m-%dT06:00:00Z'))
F['ymdnum'] = fmt_table(lambda d: d.strftime('%Y%m%d'))
ms = months_grid(2019, 1, 2020, 6)
# the first of each month written 01/MM/YYYY: no part above 12 and both readings run forward; only day/month gives regular steps (a calendar month
# each), month/day gives 12 daily steps and then a jump, so it is read as day/month
F['dm1'] = {'csv': csv(['date', 'value'], [['01/%02d/%d' % (m, y), str(k)] for k, (y, m) in enumerate(ms)]), 'iso': ['%d-%02d-01' % (y, m) for y, m in ms]}
F['my'] = {'csv': csv(['date', 'value'], [['%02d/%d' % (m, y), str(k)] for k, (y, m) in enumerate(ms)]), 'iso': [mkey(y, m) for y, m in ms]}
ref['formats'] = F
# a tie: 02/03/2020 … 06/03/2020 runs forward and in regular steps both ways (daily as day/month, monthly as month/day): not read as dates here;
# the reading's own rule for text dates says so and does not use the column as the time
ref['tie'] = {'csv': csv(['date', 'value'], [['%02d/03/2020' % d, str(d)] for d in range(2, 7)])}

with open(os.path.join(out, 'ref-climate.json'), 'w', encoding='utf-8') as f:
    json.dump(ref, f, indent=0, sort_keys=True, ensure_ascii=False, default=lambda o: int(o) if isinstance(o, np.integer) else float(o))
    f.write('\n')
print('ref-climate.json:', sum(1 for _ in json.dumps(ref, default=float)), 'characters')
