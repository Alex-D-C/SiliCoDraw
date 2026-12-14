"""Reference values for the Data workspace's tidy copy of a file with extras around the table (item 87, round 6; 2026-12-06).

Writes ref-tidy.json into the folder given (default: this script's folder): made-up export files as a real instrument or spreadsheet might hand
them over, the tidy copy each should give (as CSV text, byte for byte: a column that needed no change keeps its cells as written), and Welch's t test (scipy.stats.ttest_ind, equal_var=False) on the copy's
two groups, the values a careful person would keep:
  export   two title lines, a blank line, the header, a row of units, the data, a blank line and summary rows (Mean, SD, n)
  euro     semicolons, decimal commas and points between thousands (a German Excel export)
  limits   percent signs on every value and two values below a limit ("<5"): read as numbers without the %, which goes into the column name (viability (%)), the two left empty
  blocks   the group named only on the first row of its block, and comment lines (#)
  plain    a clean table: no offer at all
Every value is made up (fixed seed). SciPy 1.18.1 / NumPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-tidy.py
"""
import json, os, platform, sys
import numpy as np
import scipy
from scipy import stats

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8706)
ref = {'about': 'Made by make-ref-tidy.py (SciPy); made-up data; do not edit by hand.', 'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__}}

def js(v):   # a number as JavaScript's String(v) writes it (the shortest form that reads back; no ".0")
    r = repr(float(v)); return r[:-2] if r.endswith('.0') else r

def vals(m, sd, n, nd=1):
    return [round(float(x), nd) for x in rng.normal(m, sd, n)]

def welch(a, b):
    r = stats.ttest_ind(a, b, equal_var=False); return {'t': float(r.statistic), 'p': float(r.pvalue)}

def tidy(head, rows):
    return ','.join(head) + '\n' + '\n'.join(','.join(r) for r in rows) + '\n'

# title lines, units row, summary rows
a, b = vals(20, 3, 8), vals(25, 3, 8)
f = 'Experiment 7: body weight\nExported 2026-11-03\n\nmouse,group,weight_g\n,,g\n' + '\n'.join('m' + str(i + 1) + ',' + g + ',' + str(v) for i, (g, v) in enumerate([('control', x) for x in a] + [('treated', x) for x in b])) + \
    '\n\nMean,,' + str(round(float(np.mean(a + b)), 2)) + '\nSD,,' + str(round(float(np.std(a + b, ddof=1)), 2)) + '\nn,,16\n'
t = tidy(['mouse', 'group', 'weight_g'], [['m' + str(i + 1), g, str(v)] for i, (g, v) in enumerate([('control', x) for x in a] + [('treated', x) for x in b])])
ref['export'] = {'csv': f, 'tidy': t, 'welch': welch(a, b), 'notes': ['title', 'units', 'footer']}

# a German Excel export
a, b = vals(1800, 250, 9), vals(2300, 250, 9)
de = lambda v: '{:,.1f}'.format(v).replace(',', 'X').replace('.', ',').replace('X', '.')
f = 'Gruppe;Gewicht_mg\n' + '\n'.join(g + ';' + de(v) for g, v in [('Kontrolle', x) for x in a] + [('Behandelt', x) for x in b]) + '\n'
t = tidy(['Gruppe', 'Gewicht_mg'], [[g, js(v)] for g, v in [('Kontrolle', x) for x in a] + [('Behandelt', x) for x in b]])
ref['euro'] = {'csv': f, 'tidy': t, 'welch': welch(a, b), 'notes': ['numbers']}

# percent signs and values below a limit
a, b = vals(60, 8, 10), vals(48, 8, 10)
cells = [('control', str(v) + '%') for v in a[:9]] + [('control', '<5')] + [('drug', str(v) + '%') for v in b[:9]] + [('drug', '<5')]
f = 'group,viability\n' + '\n'.join(g + ',' + c for g, c in cells) + '\n'
t = tidy(['group', 'viability (%)'], [[g, '' if c == '<5' else js(float(c[:-1]))] for g, c in cells])   # (econ19: the % kept in the column's name)
ref['limits'] = {'csv': f, 'tidy': t, 'welch': welch(a[:9], b[:9]), 'notes': ['numbers', 'stray']}

# labels only on the first row of each block, and comment lines
a, b = vals(5.2, 0.6, 7, 2), vals(6.1, 0.6, 7, 2)
f = '# made-up assay, plate 2\nstrain,length_mm\n' + '\n'.join(('N2' if i == 0 else '') + ',' + str(v) for i, v in enumerate(a)) + '\n# second strain\n' + '\n'.join(('daf-2' if i == 0 else '') + ',' + str(v) for i, v in enumerate(b)) + '\n'
t = tidy(['strain', 'length_mm'], [['N2', str(v)] for v in a] + [['daf-2', str(v)] for v in b])
ref['blocks'] = {'csv': f, 'tidy': t, 'welch': welch(a, b), 'notes': ['comments', 'filled']}

# a clean table
a, b = vals(20, 3, 8), vals(23, 3, 8)
ref['plain'] = {'csv': 'group,weight_g\n' + '\n'.join(g + ',' + str(v) for g, v in [('control', x) for x in a] + [('treated', x) for x in b]) + '\n'}

with open(os.path.join(out, 'ref-tidy.json'), 'w', encoding='utf-8', newline='\n') as fh:
    json.dump(ref, fh, indent=1); fh.write('\n')
print('wrote', os.path.join(out, 'ref-tidy.json'))
