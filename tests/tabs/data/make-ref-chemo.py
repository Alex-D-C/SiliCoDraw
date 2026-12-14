"""Reference values for the Data workspace's chemometrics and classifier analyses (item 78, part 2; 2026-12-07).

Writes ref-chemo.json into the folder given (default: this script's folder): made-up tables (as CSV text: check-chemo.js writes them into its own
fresh figures folder, and the tab's selfTest reads them from this file) and what NumPy / SciPy / statsmodels compute on them:
  pca       30 made-up food samples (rows) of three origins, six measured variables of different units, one sample with a missing value:
            PCA of the 29 complete samples, each variable centered, (a) scaled to unit variance (SD with n - 1), (b) not scaled, (c) Pareto
            (divided by the square root of its SD). By numpy.linalg.svd of the preprocessed matrix X = U S V^T, checked against numpy.linalg.eigh
            of the covariance matrix X^T X / (n - 1): eigenvalues (variances of the components) S^2 / (n - 1), the share of the total variance of
            each, the scores U S and the loadings V (unit length). Components that explain less than 1e-8 of the total variance are left out; 'sep' lists the components whose eigenvalue differs from both
            neighbors by more than 1e-3 (relative), whose direction is well defined. Sign rule: on each component the variable with the largest absolute loading
            gets a positive loading (the first such variable on a tie), and its scores follow.
  pcaspec   12 made-up spectra as COLUMNS (wavenumber, then one column per sample; 240 points each): PCA with the samples as the columns, centered
            only. More variables than samples: the same SVD, checked against eigh of the n x n Gram matrix X X^T.
  roc       a made-up test: true class (healthy / disease), a score with ties (two decimals), a predicted class. ROC points for the rule
            "positive when score >= t" over every distinct score (and t above the largest: (0, 0)); AUC by the trapezoid rule on those points
            (numpy.trapezoid) and as Mann-Whitney U / (n1 n0) (scipy.stats.mannwhitneyu, U of the positives); Youden's J and its threshold (the
            highest threshold on a tie); the confusion matrix at t = 0.5 and from the predicted column, with sensitivity, specificity, accuracy,
            precision, NPV and F1 (counted with NumPy).
  multi     three classes (true, predicted): the confusion matrix (rows true, columns predicted, classes in order of first appearance in the true
            column), accuracy, recall and precision per class.
  qc        a made-up control sample measured in 40 runs: the baseline = the first 20 runs; mean and SD (n - 1); warning limits mean +- 2 SD,
            action limits mean +- 3 SD; the runs beyond each (all 40 runs).
  volcano   300 made-up features with log2 fold change and p value: Benjamini-Hochberg adjusted p (statsmodels multipletests 'fdr_bh'),
            -log10 p, up / down / not significant at |log2 FC| >= 1 and adjusted p < 0.05.
Every value is made up (fixed seed). NumPy / SciPy / statsmodels, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-chemo.py
"""
import json, os, platform, sys, warnings
import numpy as np
import scipy
from scipy import stats
import statsmodels
from statsmodels.stats.multitest import multipletests

warnings.filterwarnings('ignore')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(7802)
fl = lambda v: None if v is None or not np.isfinite(v) else float(v)
L = lambda a: [fl(v) for v in np.asarray(a, dtype=float).ravel()]
ref = {'about': 'Made by make-ref-chemo.py (NumPy, SciPy, statsmodels); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__, 'statsmodels': statsmodels.__version__}}
csv = lambda head, rows: ','.join(head) + '\n' + '\n'.join(','.join(str(x) for x in r) for r in rows) + '\n'


def pca(X, scale):
    """X: samples x variables (floats). -> eigenvalues (all with a share above 1e-12), shares, scores, loadings, with the sign rule."""
    X = np.asarray(X, dtype=float); n = X.shape[0]
    Xc = X - X.mean(axis=0)
    sd = X.std(axis=0, ddof=1)
    if scale == 'auto': Xc = Xc / sd
    elif scale == 'pareto': Xc = Xc / np.sqrt(sd)
    U, S, Vt = np.linalg.svd(Xc, full_matrices=False)
    ev = S ** 2 / (n - 1); tot = (Xc ** 2).sum() / (n - 1)
    k = int(np.sum(ev / tot >= 1e-8)); k = min(k, n - 1)   # (as the workspace: components that explain less than 1e-8 of the total are left out)
    V = Vt[:k].T.copy(); T = (U[:, :k] * S[:k]).copy()
    for j in range(k):
        i = int(np.argmax(np.abs(V[:, j])))   # (numpy: the first index of the largest)
        if V[i, j] < 0: V[:, j] *= -1; T[:, j] *= -1
    # independent route: eigh of the covariance (p <= n) or of the Gram matrix (p > n)
    if Xc.shape[1] <= n:
        w, Q = np.linalg.eigh(Xc.T @ Xc / (n - 1)); w = w[::-1][:k]
    else:
        w, Q = np.linalg.eigh(Xc @ Xc.T / (n - 1)); w = w[::-1][:k]
    assert np.allclose(w, ev[:k], rtol=1e-10, atol=1e-12 * tot), (w, ev[:k])
    assert np.allclose(np.abs(Xc @ V), np.abs(T), rtol=1e-9, atol=1e-10)
    # the components whose eigenvalue stands apart from its neighbors by more than 1e-3 (relative): their direction is well defined, so their
    # loadings and scores can be compared; a component in a near-tie (noise) is compared by its eigenvalue only
    sep = [j for j in range(k) if all(abs(ev[j] - ev[i]) > 1e-3 * ev[j] for i in (j - 1, j + 1) if 0 <= i < len(ev))]
    return {'sep': sep, 'k': k, 'n': int(n), 'p': int(X.shape[1]), 'eig': L(ev[:k]), 'share': L(ev[:k] / tot), 'total': fl(tot), 'scores': [L(r) for r in T], 'loadings': [L(r) for r in V]}


# ---------- pca: samples as rows ----------
ORIG = ['Andes', 'Baltic', 'Cyprus']
VARS = ['pH', 'moisture_pct', 'fat_pct', 'protein_pct', 'ash_pct', 'sugar_g_per_l']
mu = {'Andes': [5.2, 11.0, 30.0, 14.0, 3.1, 22.0], 'Baltic': [5.6, 9.5, 34.0, 12.5, 2.6, 18.0], 'Cyprus': [5.0, 12.5, 27.0, 15.5, 3.6, 26.0]}
sd0 = [0.15, 0.8, 1.6, 0.9, 0.25, 2.2]
rows, X = [], []
for i in range(30):
    o = ORIG[i % 3]; v = [mu[o][j] + rng.normal(0, sd0[j]) for j in range(6)]
    v[2] += 0.8 * (v[1] - mu[o][1]); v[5] -= 1.1 * (v[0] - mu[o][0]) * 5   # (some correlation between variables)
    txt = ['%.2f' % v[0], '%.2f' % v[1], '%.2f' % v[2], '%.2f' % v[3], '%.3f' % v[4], '%.1f' % v[5]]
    if i == 13: txt[3] = 'NA'
    rows.append([f'S{i + 1:02d}', o] + txt)
    if i != 13: X.append([float(t) for t in txt])
ref['pca'] = {'csv': csv(['sample', 'origin'] + VARS, rows), 'vars': VARS, 'left': ['S14'], 'samples': [r[0] for r in rows if r[0] != 'S14'],
              'groups': [r[1] for r in rows if r[0] != 'S14'],
              'auto': pca(X, 'auto'), 'center': pca(X, 'center'), 'pareto': pca(X, 'pareto')}

# ---------- pcaspec: spectra as columns ----------
wn = np.round(np.linspace(1800, 600, 240), 1)
def band(c, w, h): return h * np.exp(-0.5 * ((wn - c) / w) ** 2)
cols, S = [], []
for s in range(12):
    a = 1.0 + 0.25 * (s % 4) + rng.normal(0, 0.03); b = 0.6 + 0.15 * (s // 4) + rng.normal(0, 0.03)
    y = band(1650, 25, a) + band(1450, 30, b) + band(1050, 40, 0.8 + 0.1 * rng.normal()) + 0.02 + rng.normal(0, 0.004, wn.size)
    S.append(['%.5f' % v for v in y]); cols.append(f'sample_{s + 1:02d}')
rows = [['%.1f' % wn[i]] + [S[s][i] for s in range(12)] for i in range(wn.size)]
Xs = np.array([[float(v) for v in S[s]] for s in range(12)])   # samples x variables
ref['pcaspec'] = {'csv': csv(['wavenumber_cm-1'] + cols, rows), 'samples': cols, 'x': L([float('%.1f' % v) for v in wn]), 'center': pca(Xs, 'center')}

# ---------- roc and the confusion matrix ----------
n1, n0 = 34, 46
pos = np.clip(np.round(rng.normal(0.66, 0.17, n1), 2), 0, 1); neg = np.clip(np.round(rng.normal(0.42, 0.17, n0), 2), 0, 1)
lab = ['disease'] * n1 + ['healthy'] * n0; sc = np.concatenate([pos, neg])
order = rng.permutation(n1 + n0); lab = [lab[i] for i in order]; sc = sc[order]
pred = ['disease' if (s + rng.normal(0, 0.08)) >= 0.5 else 'healthy' for s in sc]
rows = [[f'P{i + 1:03d}', lab[i], '%.2f' % sc[i], pred[i]] for i in range(n1 + n0)]
sc = np.array([float('%.2f' % v) for v in sc]); y = np.array([1 if l == 'disease' else 0 for l in lab])
th = np.unique(sc)[::-1]
tpr = [0.0] + [float(np.sum((sc >= t) & (y == 1)) / n1) for t in th]; fpr = [0.0] + [float(np.sum((sc >= t) & (y == 0)) / n0) for t in th]
auc_tr = float(np.trapezoid(tpr, fpr)); U = stats.mannwhitneyu(sc[y == 1], sc[y == 0], alternative='two-sided').statistic
J = [tpr[i] - fpr[i] for i in range(1, len(tpr))]; jb = int(np.argmax(J))
def conf2(p):
    tp = int(np.sum((p == 1) & (y == 1))); fp = int(np.sum((p == 1) & (y == 0))); tn = int(np.sum((p == 0) & (y == 0))); fn = int(np.sum((p == 0) & (y == 1)))
    se = tp / (tp + fn); spc = tn / (tn + fp); pr = tp / (tp + fp) if tp + fp else None; npv = tn / (tn + fn) if tn + fn else None
    return {'tp': tp, 'fp': fp, 'tn': tn, 'fn': fn, 'sens': se, 'spec': spc, 'acc': (tp + tn) / len(y), 'prec': pr, 'npv': npv, 'f1': 2 * tp / (2 * tp + fp + fn)}
ref['roc'] = {'csv': csv(['patient', 'true_class', 'score', 'predicted_class'], rows), 'pos': 'disease', 'n1': n1, 'n0': n0,
              'fpr': fpr, 'tpr': tpr, 'thresholds': L(th), 'aucTrapz': auc_tr, 'aucU': fl(U / (n1 * n0)), 'U': fl(U),
              'youden': {'J': J[jb], 't': fl(th[jb]), 'sens': tpr[jb + 1], 'spec': 1 - fpr[jb + 1]},
              'at05': conf2((sc >= 0.5).astype(int)), 'pred': conf2(np.array([1 if p == 'disease' else 0 for p in pred]))}
assert abs(auc_tr - U / (n1 * n0)) < 1e-12

# ---------- multi-class confusion matrix ----------
K = ['arabica', 'robusta', 'blend']; tr, pr_ = [], []
for i in range(60):
    t = K[int(rng.integers(0, 3))]; p = t if rng.random() < 0.75 else K[int(rng.integers(0, 3))]; tr.append(t); pr_.append(p)
seen = list(dict.fromkeys(tr)); M = [[sum(1 for a, b in zip(tr, pr_) if a == r and b == c) for c in seen] for r in seen]
Mn = np.array(M)
ref['multi'] = {'csv': csv(['bean', 'true_species', 'predicted_species'], [[f'B{i + 1:02d}', tr[i], pr_[i]] for i in range(60)]), 'classes': seen, 'matrix': M,
                'acc': float(np.trace(Mn) / Mn.sum()), 'recall': L(np.diag(Mn) / Mn.sum(axis=1)), 'precision': L(np.diag(Mn) / Mn.sum(axis=0))}

# ---------- QC control chart ----------
v = list(np.round(rng.normal(50.0, 1.2, 40), 2)); v[27] = 54.6; v[33] = 46.9; v[36] = 53.0
v = [float('%.2f' % x) for x in v]
b = np.array(v[:20]); m = float(b.mean()); s = float(b.std(ddof=1)); va = np.array(v)
ref['qc'] = {'csv': csv(['run', 'date', 'caffeine_mg_per_l'], [[i + 1, f'2026-{(i // 28) + 10:02d}-{(i % 28) + 1:02d}', '%.2f' % v[i]] for i in range(40)]),
             'value': 'caffeine_mg_per_l', 'base': 20, 'mean': m, 'sd': s, 'warn': [m - 2 * s, m + 2 * s], 'action': [m - 3 * s, m + 3 * s],
             'beyondWarn': [i + 1 for i in range(40) if abs(va[i] - m) > 2 * s], 'beyondAction': [i + 1 for i in range(40) if abs(va[i] - m) > 3 * s]}

# ---------- volcano ----------
nF = 300; fc = rng.normal(0, 0.7, nF); pv = rng.uniform(0, 1, nF)
up = rng.choice(nF, 18, replace=False)
for i in up: fc[i] = (1 if rng.random() < 0.6 else -1) * rng.uniform(1.1, 3.5); pv[i] = 10 ** -rng.uniform(3, 9)
rows = [[f'm{i + 1:03d}', '%.4f' % fc[i], '%.4e' % pv[i]] for i in range(nF)]
fc = np.array([float('%.4f' % x) for x in fc]); pv = np.array([float('%.4e' % x) for x in pv])
adj = multipletests(pv, method='fdr_bh')[1]
cls = ['up' if (a < 0.05 and f >= 1) else 'down' if (a < 0.05 and f <= -1) else 'not significant' for f, a in zip(fc, adj)]
ref['volcano'] = {'csv': csv(['feature', 'log2_fold_change', 'p_value'], rows), 'padj': L(adj), 'mlog10p': L(-np.log10(pv)), 'cls': cls,
                  'up': cls.count('up'), 'down': cls.count('down')}

with open(os.path.join(out, 'ref-chemo.json'), 'w', encoding='utf-8', newline='\n') as fh:
    json.dump(ref, fh, indent=1); fh.write('\n')
print('wrote', os.path.join(out, 'ref-chemo.json'))
