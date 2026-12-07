"""Reference values for the Data workspace's two-way ANOVA and ANCOVA (item 87, round 7; 2026-12-06).

Writes ref-lm.json into the folder given (default: this script's folder): made-up tables (as CSV text: check-lm.js writes them into its own fresh
figures folder) and what statsmodels computes on them:
  twoway   mouse, genotype (WT, KO), treatment (saline, drug, drug+), weight_g; unequal numbers per combination: two-way ANOVA with the
           interaction, ols('y ~ C(genotype, Sum) * C(treatment, Sum)') and anova_lm typ=3 (type III) and typ=2 (type II); the means per combination
  ancova   subject, group (control, treated), baseline, outcome: ols('outcome ~ C(group, Sum) + baseline'), anova_lm typ=2; the adjusted means
           (get_prediction at the mean baseline, with the 95 % interval); the common slope; equal slopes: anova_lm(common, with the interaction)
  slopes   as ancova, the two groups with clearly different slopes: the equal-slopes F test
  plain    two groups and a value only: nothing of this offered
The levels keep the order they first appear in. Every value is made up (fixed seed). statsmodels / SciPy / NumPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-lm.py
"""
import json, os, platform, sys, warnings
import numpy as np
import pandas as pd
import scipy
import statsmodels
import statsmodels.formula.api as smf
from statsmodels.stats.anova import anova_lm

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8707)
f = lambda v: None if v is None or not np.isfinite(v) else float(v)
ref = {'about': 'Made by make-ref-lm.py (statsmodels); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__, 'statsmodels': statsmodels.__version__}}
cat = lambda v: pd.Categorical(v, categories=list(dict.fromkeys(v)))

# two factors, unequal numbers per combination
G, Tr, ns = ['WT', 'KO'], ['saline', 'drug', 'drug+'], [[6, 7, 5], [8, 6, 6]]
rows, a, b, y = ['mouse,genotype,treatment,weight_g'], [], [], []
for i, g in enumerate(G):
    for j, t in enumerate(Tr):
        for _ in range(ns[i][j]):
            v = round(float(25 + 3 * i + 2 * j + 2.5 * i * j + rng.normal(0, 2)), 1); a.append(g); b.append(t); y.append(v)
            rows.append('m' + str(len(rows)).zfill(2) + ',' + g + ',' + t + ',' + str(v))
d = pd.DataFrame({'y': y, 'a': cat(a), 'b': cat(b)}); m = smf.ols('y ~ C(a, Sum) * C(b, Sum)', d).fit(); T = {}
for typ in (3, 2):
    t = anova_lm(m, typ=typ)
    T['III' if typ == 3 else 'II'] = [{'F': f(t.loc[k, 'F']), 'df': f(t.loc[k, 'df']), 'p': f(t.loc[k, 'PR(>F)']), 'ss': f(t.loc[k, 'sum_sq'])} for k in ['C(a, Sum)', 'C(b, Sum)', 'C(a, Sum):C(b, Sum)']]
    T['resid'] = {'ss': f(t.loc['Residual', 'sum_sq']), 'df': f(t.loc['Residual', 'df'])}
T['cells'] = [{'a': g, 'b': t, 'n': int(((d.a == g) & (d.b == t)).sum()), 'mean': f(d.y[(d.a == g) & (d.b == t)].mean())} for g in G for t in Tr]
ref['twoway'] = dict(T, csv='\n'.join(rows) + '\n')

def anc(sh, slopes, n, name):
    rows, g, x, y = ['subject,group,baseline,outcome'], [], [], []
    for i, l in enumerate(['control', 'treated']):
        for _ in range(n):
            bl = round(float(rng.normal(50 + 4 * i, 8)), 1); v = round(float(8 + slopes[i] * bl + sh[i] + rng.normal(0, 2.5)), 2)
            g.append(l); x.append(bl); y.append(v); rows.append('s' + str(len(rows)).zfill(2) + ',' + l + ',' + str(bl) + ',' + str(v))
    d = pd.DataFrame({'y': y, 'g': cat(g), 'x': x}); m = smf.ols('y ~ C(g, Sum) + x', d).fit(); t = anova_lm(m, typ=2)
    pr = m.get_prediction(pd.DataFrame({'g': cat(['control', 'treated']), 'x': [float(np.mean(x))] * 2})).summary_frame(alpha=0.05)
    c = anova_lm(m, smf.ols('y ~ C(g, Sum) * x', d).fit())
    ref[name] = {'csv': '\n'.join(rows) + '\n', 'group': {'F': f(t.loc['C(g, Sum)', 'F']), 'p': f(t.loc['C(g, Sum)', 'PR(>F)'])}, 'cov': {'F': f(t.loc['x', 'F']), 'p': f(t.loc['x', 'PR(>F)'])},
                 'resid': {'df': f(t.loc['Residual', 'df'])}, 'slope': f(m.params['x']), 'xMean': f(np.mean(x)),
                 'adj': [{'adj': f(r['mean']), 'ci': [f(r['mean_ci_lower']), f(r['mean_ci_upper'])]} for _, r in pr.iterrows()],
                 'slopes': {'F': f(c['F'].iloc[1]), 'p': f(c['Pr(>F)'].iloc[1])}}
anc([0, 5], [0.7, 0.7], 14, 'ancova')
anc([0, 0], [0.2, 1.3], 14, 'slopes')
ref['plain'] = {'csv': 'group,weight_g\n' + '\n'.join(g + ',' + str(round(float(rng.normal(20 + 3 * (g == 'treated'), 3)), 1)) for g in ['control'] * 8 + ['treated'] * 8) + '\n'}

with open(os.path.join(out, 'ref-lm.json'), 'w', encoding='utf-8', newline='\n') as fh:
    json.dump(ref, fh, indent=1); fh.write('\n')
print('wrote', os.path.join(out, 'ref-lm.json'))
