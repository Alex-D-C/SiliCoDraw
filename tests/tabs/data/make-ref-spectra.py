"""Reference values for the Data workspace's stick mass spectrum, mirror plot and heat map of a matrix (item 78, slice 3).

Writes into the folder given (default: this script's folder):
  fixture-ms-made-up.csv        a made-up peak list, one column per spectrum: mz, measured, library (a blank cell = no peak there in that
                                spectrum). Every value is made up: no real compound's spectrum.
  fixture-ms-long-made-up.csv   made-up peak lists in the long form: m/z, intensity, spectrum (sample_1, sample_2, reference)
  fixture-gcims-made-up.csv     a made-up matrix in the shape of a GC-IMS export: the first column retention_time_s (40 rows, 100 to 295 s),
                                then one column per drift time (60 columns, headers 7.00 to 9.95, ms), the cells an intensity: a ridge at
                                one drift time (a made-up reactant ion peak), four made-up blobs and seeded noise; 7 cells missing (6 blank, 1 NA)
  ref-spectra.json              the reference numbers, below

Stick spectra (the editor's stData / stLayout): rows without a number in m/z or in the intensity are left out, and so are intensities below 0
(counted); within each spectrum the base peak is the largest intensity, the relative intensity is intensity * 100 / base peak (NumPy, float64,
the same operations in the same order); the N labeled peaks are the N largest intensities, ties in the order of the file
(numpy.lexsort on (row, -intensity)).

Heat map (the editor's hmData): the cell values as written (missing = NaN); the color scale from the smallest to the largest finite value
(numpy.nanmin / nanmax) or from limits the user gives; the position t = (value - min) / (max - min) (matplotlib.colors.Normalize); the color
index by the rule of matplotlib.colors.Colormap.__call__ for a ListedColormap of N = 256 colors: x = t * N, x == N read as N - 1, x < 0 the
first color, x >= N the last, else int(x) (written out in NumPy below; matplotlib itself is not installed here); min == max gives t = 0 (as
Normalize does). The color tables viridis and cividis are matplotlib's 256-entry lists (lib/matplotlib/_cm_listed.py of matplotlib 3.9.2,
https://raw.githubusercontent.com/matplotlib/matplotlib/v3.9.2/lib/matplotlib/_cm_listed.py; viridis and cividis are released under CC0),
read as data (ast.literal_eval, never run) and turned into #rrggbb by round(v * 255), as matplotlib.colors.to_hex does. The gray map
(white = low) is 255 - index in each channel, the same as matplotlib's gray_r at N = 256. Cell edges on a numeric axis: halfway between
neighboring headers, the outer edges half a step beyond the first and last.

Run (reference only; never shipped): ~/.local/share/refstats-venv/bin/python -I make-ref-spectra.py <out folder> <path to _cm_listed.py>
Without the second argument the color tables are taken from the ref-spectra.json already in the folder.
"""
import ast, csv, json, math, os, sys
import numpy as np

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
cm_path = sys.argv[2] if len(sys.argv) > 2 else None
rng = np.random.default_rng(7803)
N = 256


def write(name, head, rows):
    p = os.path.join(out, name)
    with open(p, 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n'); w.writerow(head); w.writerows(rows)
    with open(p, newline='') as fh:
        r = list(csv.reader(fh))
    return r[0], r[1:]


def num(s):   # the editor's dtNum with dec '.', and DT_MISS
    s = s.strip()
    if s.lower() in ('', 'na', 'n/a', '#n/a', 'nan', '-', 'null'):
        return math.nan
    try:
        v = float(s)
    except ValueError:
        return math.nan
    return v if math.isfinite(v) else math.nan


def stick(mz, y, n_labels):
    """mz, y as read; -> the kept peaks, base peak, relative intensities and the labeled peaks"""
    keep = [(i, a, b) for i, (a, b) in enumerate(zip(mz, y)) if math.isfinite(a) and math.isfinite(b) and b >= 0]
    neg = sum(1 for a, b in zip(mz, y) if math.isfinite(a) and math.isfinite(b) and b < 0)
    x = np.array([k[1] for k in keep], float); v = np.array([k[2] for k in keep], float)
    o = {'mz': x.tolist(), 'intensity': v.tolist(), 'negative': neg}
    if v.size:
        base = float(np.max(v)); o['base'] = base
        o['relative'] = (v * 100.0 / base).tolist() if base > 0 else None
        order = np.lexsort((np.arange(v.size), -v))   # largest first, ties in file order
        o['labels'] = {str(k): x[order[:k]].tolist() for k in n_labels}
        o['labelIdx'] = {str(k): order[:k].tolist() for k in n_labels}
    return o


def edges(a):
    a = np.asarray(a, float)
    if a.size == 1:
        return [a[0] - 0.5, a[0] + 0.5]
    mid = (a[:-1] + a[1:]) / 2
    return [float(a[0] - (a[1] - a[0]) / 2)] + mid.tolist() + [float(a[-1] + (a[-1] - a[-2]) / 2)]


def cmap_index(t):   # matplotlib.colors.Colormap.__call__ for floats, N = 256 (lib/matplotlib/colors.py, 3.9)
    xa = np.array(t, float) * N
    xa[xa == N] = N - 1
    under = xa < 0; over = xa >= N; bad = np.isnan(xa)
    with np.errstate(invalid='ignore'):
        xi = xa.astype(int)
    xi[under] = 0; xi[over] = N - 1; xi[bad] = -1
    return xi


def heat(Z, zmin=None, zmax=None):
    Z = np.asarray(Z, float)
    lo = float(np.nanmin(Z)) if zmin is None else zmin
    hi = float(np.nanmax(Z)) if zmax is None else zmax
    t = np.zeros_like(Z) if hi == lo else (Z - lo) / (hi - lo)
    t[np.isnan(Z)] = np.nan
    idx = cmap_index(t)
    fin = ~np.isnan(Z)
    return {'zmin': lo, 'zmax': hi, 'missing': int(np.sum(~fin)), 'below': int(np.sum(fin & (Z < lo))), 'above': int(np.sum(fin & (Z > hi))),
            'idx': idx.tolist()}


# ---------- the made-up spectra ----------
MZ = ['39.0230', '41.0386', '43.0178', '51.0230', '55.0542', '57.0699', '65.0386', '77.0386', '78.0464', '79.0542', '91.0542', '92.0620',
      '103.0542', '105.0335', '105.0700', '115.0542', '119.0491', '120.0808', '133.0648', '134.0726', '147.0804', '148.0883', '162.1039', '163.1072']
MEAS = [4.1, 6.3, 12.8, 3.2, 8.9, 15.4, 7.7, 22.5, 9.1, 11.0, 100.0, 9.8, 6.4, 38.2, 14.6, 5.3, 61.7, 7.9, 22.5, 3.1, 44.0, 4.6, 18.3, 1.9]
LIB = ['', 5.0, 11.0, '', 7.5, 13.0, 9.0, 25.0, 8.0, 10.0, 100.0, 8.5, 5.5, 35.0, '', 6.0, 58.0, '', 20.0, '', 47.0, 5.0, 16.0, '']
head_ms, rows_ms = write('fixture-ms-made-up.csv', ['mz', 'measured', 'library'], [[m, a, b] for m, a, b in zip(MZ, MEAS, LIB)])

long_rows = []
for name, scale, shift in [('sample_1', 1.0, 0), ('sample_2', 0.6, 1), ('reference', 1.0, 2)]:
    for k in range(12):
        mz = 50 + 7 * k + shift
        inten = round(float(scale * (100 if k == 5 else 5 + ((k * 37 + shift * 11) % 60))), 1)
        long_rows.append([str(mz), inten, name])
head_ml, rows_ml = write('fixture-ms-long-made-up.csv', ['m/z', 'intensity', 'spectrum'], long_rows)

LBL = [3, 5, 10, 50]
ms = {'set': 'fixture-ms-made-up.csv', 'x': 'mz', 'spectra': {}}
for j, nm in enumerate(head_ms[1:], 1):
    ms['spectra'][nm] = stick([num(r[0]) for r in rows_ms], [num(r[j]) for r in rows_ms], LBL)
ml = {'set': 'fixture-ms-long-made-up.csv', 'x': 'm/z', 'spectra': {}}
for nm in ['sample_1', 'sample_2', 'reference']:
    R = [r for r in rows_ml if r[2] == nm]
    ml['spectra'][nm] = stick([num(r[0]) for r in R], [num(r[1]) for r in R], LBL)
direct_stick = []
for name, x, y in [('ties', [10, 20, 30, 40, 50], [5, 9, 9, 2, 9]), ('a negative and a missing value', [1, 2, 3, 4, 5], [3, -1, math.nan, 7, 7]),
                   ('all zero', [100, 101, 102], [0, 0, 0]), ('one peak', [250.5], [12.5]), ('unsorted m/z', [300, 100, 200, 150], [4, 8, 8, 1])]:
    o = stick(x, y, [1, 2, 3, 10]); o['name'] = name; o['x'] = [v if math.isfinite(v) else None for v in x]; o['y'] = [v if math.isfinite(v) else None for v in y]
    direct_stick.append(o)

# ---------- the made-up GC-IMS-shaped matrix ----------
rt = [100 + 5 * i for i in range(40)]
dt = [round(7.0 + 0.05 * j, 2) for j in range(60)]
RT, DT = np.meshgrid(np.array(rt, float), np.array(dt, float), indexing='ij')
Z = 40 * np.exp(-((DT - 8.0) / 0.06) ** 2)   # the made-up ridge
for (r0, d0, a, sr, sd) in [(150, 8.6, 30, 12, 0.07), (190, 8.9, 18, 10, 0.06), (230, 9.3, 25, 15, 0.08), (260, 8.45, 12, 8, 0.05)]:
    Z += a * np.exp(-((RT - r0) / sr) ** 2 - ((DT - d0) / sd) ** 2)
Z += rng.normal(0, 0.4, Z.shape)
Zs = [[f'{round(float(v), 1) + 0.0:.1f}' for v in row] for row in Z]   # (+ 0.0: no "-0.0")
for (i, j) in [(3, 7), (3, 8), (17, 40), (22, 0), (39, 59), (30, 33)]:
    Zs[i][j] = ''
Zs[11][25] = 'NA'
head_g, rows_g = write('fixture-gcims-made-up.csv', ['retention_time_s'] + [f'{d:.2f}' for d in dt], [[str(r)] + row for r, row in zip(rt, Zs)])
Zr = np.array([[num(c) for c in r[1:]] for r in rows_g], float)
gc = {'set': 'fixture-gcims-made-up.csv', 'rowsName': 'retention_time_s', 'rows': len(rows_g), 'cols': len(head_g) - 1,
      'rowEdges': edges([num(r[0]) for r in rows_g]), 'colEdges': edges([num(h) for h in head_g[1:]]),
      'auto': heat(Zr), 'limits': dict(heat(Zr, 0.0, 30.0), given=[0.0, 30.0])}
direct_heat = []
for name, M, lim in [('all equal', [[2, 2], [2, 2]], None), ('one missing', [[0, 1], [math.nan, 4]], None), ('the top value exactly', [[0, 0.5, 1]], None),
                     ('limits inside the range', [[-5, 0, 5, 10, 15]], (0.0, 10.0)), ('just below the top', [[0, 255 / 256 - 1e-12, 1 - 1e-15, 1]], None)]:
    h = heat(M, *(lim or (None, None))); h['name'] = name; h['z'] = [[v if math.isfinite(v) else None for v in r] for r in M]; h['given'] = list(lim) if lim else None
    direct_heat.append(h)
cat_edges = {'numeric': edges([1.0, 2.0, 4.0, 8.0]), 'one': edges([5.0]), 'falling': edges([9.0, 6.0, 3.0])}

# ---------- the color tables ----------
maps = None
if cm_path:
    src = open(cm_path, encoding='utf-8').read()
    def lst(name):
        a = src.index(name + ' = ['); b = src.index(']]', a) + 2
        return ast.literal_eval(src[a + len(name) + 3:b])
    maps = {}
    for key, var in [('viridis', '_viridis_data'), ('cividis', '_cividis_data')]:
        L = lst(var); assert len(L) == N, (key, len(L))
        maps[key] = ''.join(''.join(format(round(v * 255), '02x') for v in c) for c in L)
    maps['source'] = 'matplotlib 3.9.2, lib/matplotlib/_cm_listed.py (_viridis_data, _cividis_data), each value round(v * 255) as matplotlib.colors.to_hex'
else:
    with open(os.path.join(out, 'ref-spectra.json')) as fh:
        maps = json.load(fh)['maps']
maps['grayr'] = ''.join(format(255 - i, '02x') * 3 for i in range(N))

with open(os.path.join(out, 'ref-spectra.json'), 'w') as fh:
    json.dump({'about': 'make-ref-spectra.py (NumPy ' + np.__version__ + '): stick spectra (relative intensity, the N most intense peaks), heat map colors (matplotlib Colormap rule, written out), cell edges', 'labels': LBL,
               'msWide': ms, 'msLong': ml, 'directStick': direct_stick, 'gcims': gc, 'directHeat': direct_heat, 'edges': cat_edges, 'maps': maps}, fh, indent=1)
print('wrote', out)
