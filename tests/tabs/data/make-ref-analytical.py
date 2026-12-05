"""Made-up traces for the Data workspace's reading of a signal over an axis (item 78) and their reference peaks.

Writes into the folder given (default: this script's folder):
  fixture-chromatogram-made-up.csv  retention_time_min 0 to 15 min (1,501 rows), sample_a, sample_b, sample_c (Gaussian peaks on a small
                                    drifting baseline with seeded noise) and B_pct (a gradient 5 % to 95 % B and back): one column per sample
  fixture-ftir-made-up.csv          wavenumber_cm-1 from 4000 down to 400 (901 rows), sample_1 and sample_2 (absorbance bands)
  fixture-trace-long-made-up.csv    the long form: time_s, intensity, run (2 runs of 300 rows each)
  ref-analytical.json               the peaks of every sample: scipy.signal.find_peaks(y, prominence=p) on the values exactly as written
                                    in the CSV (read back with float()), with the x, the height and peak_prominences' prominence of each;
                                    and direct cases (plateaus, edges, ties) with several prominences

Every value is made up. The routes: the CSV text is written first, then read back and the reference is computed on what was read, so the
workspace and SciPy see the same numbers. SciPy 1.18.1 / NumPy, reference only.
"""
import csv, json, os, sys
import numpy as np
from scipy.signal import find_peaks

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(78)


def gauss(x, mu, sd, h):
    return h * np.exp(-0.5 * ((x - mu) / sd) ** 2)


def write(name, head, cols):
    p = os.path.join(out, name)
    with open(p, 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n')
        w.writerow(head)
        for row in zip(*cols):
            w.writerow(row)
    with open(p, newline='') as fh:
        r = list(csv.reader(fh))
    return r[0], r[1:]


# a chromatogram: three samples, a gradient
rt = np.round(np.arange(0, 1501) * 0.01, 2)
peaks = [(1.8, 0.05, 420), (3.25, 0.06, 900), (5.1, 0.08, 260), (7.4, 0.07, 1300), (9.95, 0.09, 610), (12.3, 0.1, 380)]
cols = []
for k, scale in enumerate([1.0, 0.7, 1.25]):
    y = 15 + 2 * rt + rng.normal(0, 1.5, rt.size)
    for j, (mu, sd, h) in enumerate(peaks):
        y = y + gauss(rt, mu + 0.01 * k, sd, h * scale * (1 if j != 3 or k != 1 else 0.2))
    cols.append(['%.2f' % v for v in y])
grad = np.interp(rt, [0, 1, 12, 13, 13.5, 15], [5, 5, 95, 95, 5, 5])
head, rows = write('fixture-chromatogram-made-up.csv', ['retention_time_min', 'sample_a', 'sample_b', 'sample_c', 'B_pct'],
                   [['%.2f' % v for v in rt]] + cols + [['%.1f' % v for v in grad]])
chrom = {'set': 'fixture-chromatogram-made-up.csv', 'x': head[0], 'prominence': 50.0, 'samples': {}}
X = np.array([float(r[0]) for r in rows])
for c in range(1, 4):
    Y = np.array([float(r[c]) for r in rows])
    i, pr = find_peaks(Y, prominence=50.0)
    chrom['samples'][head[c]] = [{'i': int(a), 'x': float(X[a]), 'height': float(Y[a]), 'prom': float(b)} for a, b in zip(i, pr['prominences'])]

# an FTIR-like trace: wavenumbers falling
wn = np.arange(4000, 399, -4).astype(float)
bands = [(3350, 120, 0.42), (2925, 18, 0.31), (2855, 14, 0.2), (1740, 16, 0.65), (1460, 20, 0.18), (1160, 30, 0.38), (720, 10, 0.12)]
fcols = []
for k in range(2):
    a = 0.02 + rng.normal(0, 0.003, wn.size)
    for j, (mu, sd, h) in enumerate(bands):
        a = a + gauss(wn, mu, sd, h * (1 if k == 0 or j != 3 else 0.4))
    fcols.append(['%.4f' % v for v in a])
head, rows = write('fixture-ftir-made-up.csv', ['wavenumber_cm-1', 'sample_1', 'sample_2'], [['%d' % v for v in wn]] + fcols)
ftir = {'set': 'fixture-ftir-made-up.csv', 'x': head[0], 'prominence': 0.05, 'samples': {}}
X = np.array([float(r[0]) for r in rows])
for c in range(1, 3):
    Y = np.array([float(r[c]) for r in rows])
    i, pr = find_peaks(Y, prominence=0.05)
    ftir['samples'][head[c]] = [{'i': int(a), 'x': float(X[a]), 'height': float(Y[a]), 'prom': float(b)} for a, b in zip(i, pr['prominences'])]

# the long form: two runs
t = np.arange(300) * 0.5
lc = [[], [], []]
for run, sh in (('run_1', 0.0), ('run_2', 3.0)):
    y = 5 + rng.normal(0, 0.4, t.size) + gauss(t, 40 + sh, 3, 60) + gauss(t, 95 + sh, 4, 35)
    lc[0] += ['%.1f' % v for v in t]; lc[1] += ['%.2f' % v for v in y]; lc[2] += [run] * t.size
head, rows = write('fixture-trace-long-made-up.csv', ['time_s', 'intensity', 'run'], lc)
long_ = {'set': 'fixture-trace-long-made-up.csv', 'x': 'time_s', 'prominence': 10.0, 'samples': {}}
for run in ('run_1', 'run_2'):
    R = [r for r in rows if r[2] == run]
    X = np.array([float(r[0]) for r in R]); Y = np.array([float(r[1]) for r in R])
    i, pr = find_peaks(Y, prominence=10.0)
    long_['samples'][run] = [{'i': int(a), 'x': float(X[a]), 'height': float(Y[a]), 'prom': float(b)} for a, b in zip(i, pr['prominences'])]

# direct cases: plateaus (the middle sample, rounded down), edges (never a peak), ties of the bases
direct = []
for y in ([0, 1, 1, 1, 0, 2, 2, 0, 3, 1, 3, 3, 0], [5, 4, 3, 4, 5], [1, 2, 2, 3, 2, 2, 1], [0, 3, 1, 3, 0, 3, 0], [2, 1, 4, 1, 4, 1, 2, 9, 0, 9],
          [0.5, 0.7, 0.6, 0.65, 0.6, 1.2, -0.1, 0.3, 0.3, 0.2]):
    for p in (0.0, 0.1, 1.0, 2.5):
        i, pr = find_peaks(np.array(y, float), prominence=p)
        direct.append({'y': y, 'prominence': p, 'i': [int(a) for a in i], 'prom': [float(b) for b in pr['prominences']]})

ref = {'scipy': __import__('scipy').__version__, 'numpy': np.__version__, 'rule': 'scipy.signal.find_peaks(y, prominence=p): peaks with prominence >= p',
       'tolerance': {'index': 0, 'x': 0, 'height': 0, 'prominence': 1e-12}, 'chromatogram': chrom, 'ftir': ftir, 'long': long_, 'direct': direct}
with open(os.path.join(out, 'ref-analytical.json'), 'w') as fh:
    json.dump(ref, fh, indent=1)
print('peaks:', {k: len(v) for k, v in chrom['samples'].items()}, {k: len(v) for k, v in ftir['samples'].items()}, {k: len(v) for k, v in long_['samples'].items()}, 'direct', len(direct))
