"""Reference values for the Data workspace's calibration curve with LOD and LOQ (item 78, slice 2).

Writes into the folder given (default: this script's folder):
  fixture-calibration-made-up.csv   conc_ng_ml (0, 0.5, 1, 2, 5, 10; three replicates each, three blanks at 0) and peak_area: a straight line
                                    with seeded noise. Every value is made up.
  fixture-calibration-norris-nist.csv  NIST's StRD data set "Norris" (36 rows, x and y), copied from
                                    https://www.itl.nist.gov/div898/strd/lls/data/LINKS/DATA/Norris.dat (NIST/ITL Statistical Reference Datasets,
                                    Norris, J., NIST, "Calibration of Ozone Monitors"; a work of the US government). Its certified values are
                                    below (CERTIFIED), copied from the same file.
  ref-calibration.json              for each table and each σ: scipy.stats.linregress (slope, intercept, their standard errors, r), the residual
                                    standard deviation sqrt(sum(residual^2) / (n - 2)) from numpy.polyfit's line, the standard deviation (ddof 1)
                                    of the responses at x = 0, LOD = 3.3 σ / S and LOQ = 10 σ / S (ICH Q2(R2), 3.2.3.3); NIST's certified values;
                                    direct cases (a line through every point, a falling line, too few points, one blank)

The rule (ICH Q2(R2), adopted 1 November 2023, section 3.2.3.3, https://database.ich.org/sites/default/files/ICH_Q2%28R2%29_Guideline_2023_1130.pdf):
DL = 3.3 σ / S, QL = 10 σ / S, S = the slope of the calibration curve, σ = the standard deviation of the response: "The residual standard
deviation of a regression line (i.e., root mean square error/deviation) or the standard deviation of y-intercepts of the regression lines can be
used", or the standard deviation of blank responses. The SD of y-intercepts is not built. SciPy 1.18.1 / NumPy, reference only (never shipped).
"""
import csv, json, os, sys
import numpy as np
from scipy import stats

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(7802)

CERTIFIED = {'source': 'NIST/ITL StRD, Norris (Norris.dat), certified regression statistics', 'url': 'https://www.itl.nist.gov/div898/strd/lls/data/LINKS/DATA/Norris.dat',
             'B0': -0.262323073774029, 'sdB0': 0.232818234301152, 'B1': 1.00211681802045, 'sdB1': 0.429796848199937E-03,
             'residualSD': 0.884796396144373, 'R2': 0.999993745883712}
NORRIS = [(0.1, 0.2), (338.8, 337.4), (118.1, 118.2), (888.0, 884.6), (9.2, 10.1), (228.1, 226.5), (668.5, 666.3), (998.5, 996.3), (449.1, 448.6),
          (778.9, 777.0), (559.2, 558.2), (0.3, 0.4), (0.1, 0.6), (778.1, 775.5), (668.8, 666.9), (339.3, 338.0), (448.9, 447.5), (10.8, 11.6),
          (557.7, 556.0), (228.3, 228.1), (998.0, 995.8), (888.8, 887.6), (119.6, 120.2), (0.3, 0.3), (0.6, 0.3), (557.6, 556.8), (339.3, 339.1),
          (888.0, 887.2), (998.5, 999.0), (778.9, 779.0), (10.2, 11.1), (117.6, 118.3), (228.9, 229.2), (668.4, 669.1), (449.2, 448.9), (0.2, 0.5)]   # (y, x) as in the file


def write(name, head, rows):
    p = os.path.join(out, name)
    with open(p, 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n'); w.writerow(head); w.writerows(rows)
    with open(p, newline='') as fh:
        r = list(csv.reader(fh))
    return r[0], [[float(v) for v in row] for row in r[1:]]


def ref(x, y, sig):
    x = np.asarray(x, float); y = np.asarray(y, float); n = x.size
    lr = stats.linregress(x, y)
    b, a = np.polyfit(x, y, 1)
    res = y - (a + b * x)
    sres = float(np.sqrt(np.sum(res ** 2) / (n - 2)))
    blank = y[x == 0]
    sdb = float(np.std(blank, ddof=1)) if blank.size >= 2 else None
    if sres <= 1e-12 * float(np.max(np.abs(y))):   # rounding noise of a line through every point: read as 0 (the editor's calFit does the same)
        sres = 0.0
    sigma = sres if sig == 'resid' else sdb
    o = {'n': int(n), 'k': int(np.unique(x).size), 'nBlank': int(blank.size), 'slope': float(lr.slope), 'intercept': float(lr.intercept),
         'seSlope': float(lr.stderr), 'seIntercept': float(lr.intercept_stderr), 'r2': float(lr.rvalue ** 2), 'sres': sres, 'sdBlank': sdb,
         'polyfitSlope': float(b), 'polyfitIntercept': float(a), 'sig': sig}
    if sigma is not None and sigma > 0 and lr.slope > 0:
        o['lod'] = 3.3 * sigma / float(lr.slope); o['loq'] = 10 * sigma / float(lr.slope)
    else:
        o['lod'] = None; o['loq'] = None
    return o


levels = [0, 0.5, 1, 2, 5, 10]
rows = []
for c in levels:
    for rep in range(3):
        rows.append(['%g' % c, '%.1f' % (120.0 + 845.0 * c + rng.normal(0, 60.0))])
head, made = write('fixture-calibration-made-up.csv', ['conc_ng_ml', 'peak_area'], rows)
X = [r[0] for r in made]; Y = [r[1] for r in made]
head2, nor = write('fixture-calibration-norris-nist.csv', ['x', 'y'], [['%g' % xv, '%g' % yv] for (yv, xv) in NORRIS])
X2 = [r[0] for r in nor]; Y2 = [r[1] for r in nor]

direct = []
for name, x, y, sig in [('exact line (residual SD 0)', [0, 1, 2, 3], [1, 3, 5, 7], 'resid'),
                        ('falling line', [0, 1, 2, 3, 4], [10.2, 8.1, 5.9, 4.2, 1.8], 'resid'),
                        ('two points', [0, 1], [0.1, 2.0], 'resid'),
                        ('one blank only, sigma from blanks', [0, 1, 2, 4], [0.3, 2.1, 3.8, 8.3], 'blank'),
                        ('four levels with two blanks', [0, 0, 1, 2, 4, 4], [0.2, 0.5, 2.0, 4.1, 8.2, 7.7], 'blank'),
                        ('four levels with two blanks, residual SD', [0, 0, 1, 2, 4, 4], [0.2, 0.5, 2.0, 4.1, 8.2, 7.7], 'resid')]:
    if len(x) < 3:
        direct.append({'name': name, 'x': x, 'y': y, 'sig': sig, 'lod': None, 'loq': None, 'slope': None}); continue
    r = ref(x, y, sig); r.update({'name': name, 'x': x, 'y': y}); direct.append(r)

J = {'rule': 'ICH Q2(R2) 3.2.3.3: DL = 3.3 sigma / S, QL = 10 sigma / S', 'scipy': __import__('scipy').__version__, 'numpy': np.__version__,
     'madeUp': {'set': 'fixture-calibration-made-up.csv', 'x': head[0], 'y': head[1], 'resid': ref(X, Y, 'resid'), 'blank': ref(X, Y, 'blank')},
     'norris': {'set': 'fixture-calibration-norris-nist.csv', 'x': head2[0], 'y': head2[1], 'resid': ref(X2, Y2, 'resid'), 'certified': CERTIFIED},
     'direct': direct}
with open(os.path.join(out, 'ref-calibration.json'), 'w') as fh:
    json.dump(J, fh, indent=1)
c, m = J['norris']['certified'], J['norris']['resid']
print('Norris: slope %.15g (certified %.15g), intercept %.15g (%.15g), residual SD %.15g (%.15g), R2 %.15g (%.15g), seB1 %.6g (%.6g), seB0 %.6g (%.6g)' % (
    m['slope'], c['B1'], m['intercept'], c['B0'], m['sres'], c['residualSD'], m['r2'], c['R2'], m['seSlope'], c['sdB1'], m['seIntercept'], c['sdB0']))
print('made up:', {k: J['madeUp']['resid'][k] for k in ('slope', 'intercept', 'sres', 'lod', 'loq')}, 'blank:', {k: J['madeUp']['blank'][k] for k in ('sdBlank', 'lod', 'loq')})
