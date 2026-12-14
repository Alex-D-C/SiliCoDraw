# Reference values for check-plots2.js (round plots2, 2026-12-09): the made-up tables of the four new plot kinds (slope chart, dumbbell plot, stacked
# area, ridgeline) and what SciPy's gaussian_kde gives for the ridgeline's densities. Every table is made up here from a seeded integer generator (no
# owner's data). Run: ~/.local/share/refstats-venv/bin/python -I make-ref-plots2.py  (writes ref-plots2.json beside it; SciPy 1.18.1, NumPy)
# What the editor's ridgeline must match (rgData in figure-editor.html): for each group, the bandwidth h = sqrt(gaussian_kde(values, bw_method).covariance)
# for bw_method 'scott' and 'silverman' (h = s * n^(-1/5) and s * (3n/4)^(-1/5), s = the standard deviation with n - 1), and the density on 96 points
# from min - 3h to max + 3h (numpy.linspace); the median (numpy.median).
import json, os, sys
import numpy as np
from scipy import stats

HERE = os.path.dirname(os.path.abspath(__file__))

class Gen:   # a linear congruential generator on whole numbers (the same in every run and on every machine)
    def __init__(self, seed): self.x = seed & 0xffffffff
    def int(self, n):
        self.x = (1664525 * self.x + 1013904223) & 0xffffffff
        return (self.x >> 8) % n

def dec(v, d):   # a whole number of 10^-d as a decimal string
    s = '-' if v < 0 else ''
    v = abs(v)
    return s + str(v // 10 ** d) + ('.' + str(v % 10 ** d).zfill(d) if d else '')

def csv(rows): return '\n'.join(','.join(r) for r in rows) + '\n'

out = {'scipy': __import__('scipy').__version__, 'numpy': np.__version__}

# 1. the ridgeline: lifespans (days, 0.1 resolution) of five made-up strains, of different sizes and shapes (one skewed, one with two peaks)
g = Gen(90201)
strains = [('N2', 12, 180, 30), ('daf-2(e1370)', 25, 260, 45), ('daf-16(mu86)', 40, 140, 25), ('eat-2(ad1116)', 60, 220, 35), ('glp-1(e2141)', 80, 240, 40)]
rows = [['strain', 'lifespan']]
vals = {}
for name, n, mid, spread in strains:
    vals[name] = []
    for k in range(n):
        if name == 'eat-2(ad1116)' and k % 3 == 0: base = mid + 70    # two peaks
        else: base = mid
        v = base * 10 + sum(g.int(2 * spread + 1) - spread for _ in range(3)) * 10 // 3
        if name == 'glp-1(e2141)' and k % 5 == 0: v += g.int(900)    # a long right tail
        vals[name].append(v)
        rows.append([name, dec(v, 1)])
out['ridge'] = {'csv': csv(rows), 'groups': []}
for name, *_ in strains:
    x = np.array([v / 10 for v in vals[name]], dtype=float)
    G = {'name': name, 'n': int(x.size), 'median': float(np.median(x))}
    for rule in ('scott', 'silverman'):
        kde = stats.gaussian_kde(x, bw_method=rule)
        h = float(np.sqrt(kde.covariance[0, 0]))
        grid = np.linspace(x.min() - 3 * h, x.max() + 3 * h, 96)
        G[rule] = {'h': h, 'factor': float(kde.factor), 'a': float(grid[0]), 'z': float(grid[-1]), 'dens': [float(v) for v in kde(grid)]}
    out['ridge']['groups'].append(G)

# 2. a table whose groups are too small for a density (6 values each): the ridgeline is offered under Other kinds only
g = Gen(90202)
rows = [['dose', 'weight']] + [[d, dec(200 + g.int(80), 1)] for d in ('0 mg', '5 mg', '10 mg') for _ in range(6)]
out['ridgeSmall'] = {'csv': csv(rows)}

# 3. two values per item, in the long layout: made-up life expectancies of 12 made-up regions in 1990 and 2020
g = Gen(90203)
regions = ['Aldmark', 'Brevia', 'Corsund', 'Dalvik', 'Esterholm', 'Faroden', 'Galmor', 'Hestria', 'Islen', 'Jorvale', 'Kelmar', 'Lunoria']
rows = [['region', 'year', 'life']]
pairs = []
for r in regions:
    a = 650 + g.int(150); b = a + g.int(90) - 25
    if r == 'Dalvik': b = a - 60
    if r == 'Galmor': b = a
    pairs.append((r, a, b))
    rows.append([r, '1990', dec(a, 1)]); rows.append([r, '2020', dec(b, 1)])
out['slopeLong'] = {'csv': csv(rows), 'items': [{'name': r, 'a': a / 10, 'b': b / 10} for r, a, b in pairs]}

# 4. two values per item, wide: made-up salaries (thousands) of 8 made-up jobs for women and men
g = Gen(90204)
jobs = ['Archivist', 'Baker', 'Chemist', 'Dentist', 'Engineer', 'Florist', 'Geologist', 'Hydrologist']
rows = [['job', 'women', 'men']]
dbi = []
for j in jobs:
    a = 300 + g.int(300); b = a + g.int(120) - 20
    dbi.append((j, a, b)); rows.append([j, dec(a, 1), dec(b, 1)])
out['dbWide'] = {'csv': csv(rows), 'items': [{'name': j, 'a': a / 10, 'b': b / 10} for j, a, b in dbi]}

# 5. pairs whose items are numbers (worm 1, 2, ...): slope chart and dumbbell under Other kinds only
g = Gen(90205)
rows = [['worm', 'before', 'after']] + [[str(i + 1), dec(100 + g.int(40), 1), dec(110 + g.int(40), 1)] for i in range(10)]
out['pairsNum'] = {'csv': csv(rows)}

# 6. a series over time by category: made-up sales of four made-up regions, 2012 to 2023 (one row per year and region)
g = Gen(90206)
cats = ['North', 'South', 'East', 'West']
rows = [['year', 'region', 'sales']]
tot = {}
for y in range(2012, 2024):
    for k, c in enumerate(cats):
        v = 100 + k * 40 + (y - 2012) * (5 + 3 * k) + g.int(30)
        rows.append([str(y), c, str(v)]); tot[y] = tot.get(y, 0) + v
out['area'] = {'csv': csv(rows), 'totals': [tot[y] for y in range(2012, 2024)], 'years': list(range(2012, 2024)), 'cats': cats}

json.dump(out, open(os.path.join(HERE, 'ref-plots2.json'), 'w'), indent=1)
print('wrote ref-plots2.json:', len(out['ridge']['groups']), 'ridgeline groups;', 'SciPy', out['scipy'])
