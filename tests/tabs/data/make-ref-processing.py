"""Reference values for the Data workspace's processing steps on a trace (item 78, slice 3, point 4).

Reads fixture-chromatogram-made-up.csv (made up; written by make-ref-analytical.py) from the folder given (default: this script's folder) and
writes ref-processing.json there: for sample_a and for each step alone and for chains of steps, the processed x and y, and the peaks of the
processed trace (scipy.signal.find_peaks with a prominence). The steps, in the words the workspace uses:
  crop      keep the points with lo <= x <= hi (both ends included)
  max       divide every value by the largest value (when it is above 0)
  area      divide every value by the absolute area under the trace, the trapezoid rule over x (numpy.trapezoid(y, x))
  ma w      moving average: the mean of the w samples centered on each point (w odd); at the ends the window holds the samples there are
            (no padding). NumPy route: numpy.convolve(y, ones(w), 'same') / numpy.convolve(ones(n), ones(w), 'same')
  sg w p    Savitzky-Golay: scipy.signal.savgol_filter(y, w, p) with its defaults (mode 'interp', deriv 0, delta 1): the x spacing must be even
Tolerance: 1e-9 relative (1e-12 absolute). SciPy 1.18.1 / NumPy, reference only (never shipped).
"""
import csv, json, os, sys
import numpy as np
from scipy.signal import savgol_filter, find_peaks

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(out, 'fixture-chromatogram-made-up.csv'), newline='') as fh:
    r = list(csv.reader(fh))
head = r[0]; X = np.array([float(row[head.index('retention_time_min')]) for row in r[1:]]); Y = np.array([float(row[head.index('sample_a')]) for row in r[1:]])


def step(x, y, s):
    op = s['op']
    if op == 'crop':
        lo, hi = sorted([s['lo'], s['hi']]); k = (x >= lo) & (x <= hi); return x[k], y[k]
    if op == 'max':
        m = np.max(y); return x, (y / m if m > 0 else y)
    if op == 'area':
        a = abs(float(np.trapezoid(y, x))); return x, (y / a if a > 0 else y)
    if op == 'ma':
        w = s['w']; n = y.size; return x, np.convolve(y, np.ones(w), 'same') / np.convolve(np.ones(n), np.ones(w), 'same')
    if op == 'sg':
        return x, savgol_filter(y, s['w'], s['p'])
    raise ValueError(op)


CASES = [('crop 2 to 12', [{'op': 'crop', 'lo': 2, 'hi': 12}], 50), ('crop given high to low', [{'op': 'crop', 'lo': 9.5, 'hi': 3.25}], 50),
         ('normalize to max', [{'op': 'max'}], 0.05), ('normalize to area', [{'op': 'area'}], 0.5),
         ('moving average 5', [{'op': 'ma', 'w': 5}], 50), ('moving average 21', [{'op': 'ma', 'w': 21}], 50),
         ('Savitzky-Golay 11, 3', [{'op': 'sg', 'w': 11, 'p': 3}], 50), ('Savitzky-Golay 31, 2', [{'op': 'sg', 'w': 31, 'p': 2}], 50),
         ('crop, Savitzky-Golay 15 2, normalize to max', [{'op': 'crop', 'lo': 1, 'hi': 14}, {'op': 'sg', 'w': 15, 'p': 2}, {'op': 'max'}], 0.05),
         ('moving average 7, normalize to area', [{'op': 'ma', 'w': 7}, {'op': 'area'}], 0.5)]
res = []
for name, steps, prom in CASES:
    x, y = X.copy(), Y.copy()
    for s in steps:
        x, y = step(x, y, s)
    pk, pr = find_peaks(y, prominence=prom)
    res.append({'name': name, 'steps': steps, 'prominence': prom, 'x': x.tolist(), 'y': y.tolist(), 'peaks': [{'i': int(i), 'x': float(x[i]), 'height': float(y[i]), 'prom': float(p)} for i, p in zip(pk, pr['prominences'])]})
direct = []
for name, y, steps in [('a line through moving average 3', [1, 2, 3, 4, 5], [{'op': 'ma', 'w': 3}]), ('Savitzky-Golay of a cubic is the cubic', [float(t ** 3 - 2 * t) for t in range(-4, 5)], [{'op': 'sg', 'w': 5, 'p': 3}]),
                       ('all zero: normalize to max leaves it', [0, 0, 0], [{'op': 'max'}])]:
    x = np.arange(len(y), dtype=float); yy = np.array(y, float)
    for s in steps:
        x, yy = step(x, yy, s)
    direct.append({'name': name, 'y': y, 'steps': steps, 'out': yy.tolist()})
with open(os.path.join(out, 'ref-processing.json'), 'w') as fh:
    json.dump({'about': 'make-ref-processing.py (NumPy ' + np.__version__ + ', scipy.signal.savgol_filter, find_peaks)', 'set': 'fixture-chromatogram-made-up.csv', 'x': 'retention_time_min', 'sample': 'sample_a', 'cases': res, 'direct': direct}, fh)
print('wrote', os.path.join(out, 'ref-processing.json'))
