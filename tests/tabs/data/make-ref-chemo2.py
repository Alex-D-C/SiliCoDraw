"""Reference values for the Data workspace's analytical chemistry, part 3 (item 78; 2026-12-07).

Writes ref-chemo2.json into the folder given (default: this script's folder): made-up tables (as CSV text: check-chemo2.js writes them into its own
fresh figures folder, and the tab's selfTest reads them from this file) and what NumPy / SciPy compute on them:
  hclust    a matrix of 18 made-up compounds (rows, one with a missing cell) x 10 named samples (columns): hierarchical clustering of the 17 complete
            rows by scipy.cluster.hierarchy.linkage on scipy.spatial.distance.pdist (Euclidean or 'correlation' = 1 - Pearson r), average,
            complete and Ward linkage; the merges (ids, heights, sizes) and scipy.cluster.hierarchy.leaves_list, for the rows and the columns;
            with the rows z-scored first (mean subtracted, divided by the SD with n - 1) where the setting says so.
  roc       a made-up test (score with ties, true class): the AUC as Mann-Whitney U / (n1 n0) (scipy.stats.mannwhitneyu), and DeLong's variance
            by the DIRECT formula (every positive against every negative: psi = 1, 1/2 or 0; V10, V01, their variances with n - 1), not by midranks
            as the workspace does; the 95% interval AUC +- 1.959963984540054 SE cut to [0, 1]. Also a table where the classes separate perfectly.
  volcano   200 made-up features (name, log2 fold change, p): Benjamini-Hochberg adjusted p (scipy.stats.false_discovery_control), up / down at
            |log2 FC| >= 1 and adjusted p < 0.05; where the horizontal cutoff line goes (-log10 of the largest p that passes, as the adjusted p
            follows the order of p) and -log10 0.05 for unadjusted p; the 10 features labeled (the significant ones by adjusted p, then p, then
            |log2 FC|, then table order).
  pcalab    10 made-up samples with names, four variables: the names the score plot labels.
  pls       40 made-up oils (20 authentic, 20 adulterated), 12 variables of which 4 differ: PLS-DA (PLS1 by NIPALS on autoscaled X, y = 1 for
            adulterated, centered), 2 components: scores, weights, y loadings, VIP, R2Y; the coefficients checked against an independent route
            (the least-squares solution restricted to the Krylov space of X'X and X'y, which PLS1 with k components equals); 5-part stratified
            interleaved cross-validation (each part's centering and scaling from the other parts): predictions, accuracy, balanced accuracy,
            sensitivity, specificity, Q2; the permutation test (200 shuffles of the labels by the tabs' seeded generator, xoshiro128** with the
            seed below, a Python copy of it here): every shuffled accuracy and p = (1 + count >= real) / 201.
  noise     24 made-up samples (12 control, 12 treated) x 150 random variables, no difference: the same PLS-DA; the fitted scores separate the
            classes (R2Y high) while the cross-validated accuracy is near chance and the permutation p is large.
  qc        40 made-up runs of a control: the baseline = the first 20 runs; Westgard's rules (1-2s, 1-3s, 2-2s, R-4s, 4-1s, 10x) by their definitions,
            "beyond k SD" = |value - mean| > k SD.
Every value is made up (fixed seed). NumPy / SciPy, reference only (never shipped). scikit-learn is not installed here: PLS-DA is checked against this
NumPy implementation of the textbook NIPALS algorithm and the Krylov-space identity, not against a third-party PLS.
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-chemo2.py
"""
import hashlib, json, os, platform, struct, sys, warnings
import numpy as np
import scipy
from scipy import stats
from scipy.cluster.hierarchy import linkage, leaves_list
from scipy.spatial.distance import pdist

warnings.filterwarnings('ignore')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(7803)
ref = {'about': 'Made by make-ref-chemo2.py (NumPy, SciPy); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__}}
csv = lambda head, rows: ','.join(head) + '\n' + '\n'.join(','.join(str(x) for x in r) for r in rows) + '\n'
r4 = lambda v: float(f'{v:.4g}')

# ---------- hclust ----------
samples = ['S%02d' % (i + 1) for i in range(10)]
comp = ['compound_%02d' % (i + 1) for i in range(18)]
base = np.vstack([np.r_[rng.normal(5, .4, 5), rng.normal(8, .4, 5)] for _ in range(6)] + [np.r_[rng.normal(7, .4, 5), rng.normal(3, .4, 5)] for _ in range(6)] + [rng.normal(4, 1.2, 10) for _ in range(6)])
order_r = rng.permutation(18); base = base[order_r]; order_c = rng.permutation(10); base = base[:, order_c]
M = np.round(base * rng.uniform(.5, 3, (18, 1)), 3)
miss_row = 7
rows = []
for i in range(18):
    rows.append([comp[i]] + [('NA' if (i == miss_row and j == 4) else repr(float(M[i, j]))) for j in range(10)])
keep = [i for i in range(18) if i != miss_row]
X = M[keep]
names_kept = [comp[i] for i in keep]
hc = {'csv': csv(['compound'] + samples, rows), 'rowsKept': names_kept, 'left': comp[miss_row], 'cases': {}}
def zrows(A):
    return (A - A.mean(axis=1, keepdims=True)) / A.std(axis=1, ddof=1, keepdims=True)
for name, (link, dist, z) in {'avg-euclid': ('average', 'euclidean', False), 'avg-euclid-z': ('average', 'euclidean', True), 'complete-corr': ('complete', 'correlation', False),
                               'ward-euclid': ('ward', 'euclidean', False), 'complete-euclid-z': ('complete', 'euclidean', True)}.items():
    A = zrows(X) if z else X
    Zr = linkage(pdist(A, dist), link); Zc = linkage(pdist(A.T, dist), link)
    hc['cases'][name] = {'link': link, 'dist': 'corr' if dist == 'correlation' else 'euclid', 'zrow': z,
                         'rows': {'Z': Zr.tolist(), 'leaves': [int(v) for v in leaves_list(Zr)], 'names': [names_kept[i] for i in leaves_list(Zr)]},
                         'cols': {'Z': Zc.tolist(), 'leaves': [int(v) for v in leaves_list(Zc)], 'names': [samples[i] for i in leaves_list(Zc)]},
                         'zmin': float(A.min()), 'zmax': float(A.max())}
ref['hclust'] = hc

# ---------- ROC: DeLong ----------
def delong_direct(pos, neg):
    pos = np.asarray(pos, float); neg = np.asarray(neg, float); m, n = len(pos), len(neg)
    psi = (pos[:, None] > neg[None, :]).astype(float) + .5 * (pos[:, None] == neg[None, :])
    auc = psi.mean(); V10 = psi.mean(axis=1); V01 = psi.mean(axis=0)
    var = V10.var(ddof=1) / m + V01.var(ddof=1) / n; se = np.sqrt(var); z = 1.959963984540054
    return {'auc': float(auc), 'se': float(se), 'lo': float(max(0, auc - z * se)), 'hi': float(min(1, auc + z * se)), 'n1': m, 'n0': n}
pos = np.round(rng.normal(1.0, 1, 30), 1); neg = np.round(rng.normal(0, 1, 40), 1)
lab = ['case'] * 30 + ['control'] * 40; sc = list(pos) + list(neg); perm = rng.permutation(70)
roc_rows = [['P%02d' % (k + 1), lab[i], repr(float(sc[i]))] for k, i in enumerate(perm)]
U = stats.mannwhitneyu(pos, neg, alternative='two-sided').statistic
ref['roc'] = {'csv': csv(['patient', 'diagnosis', 'risk_score'], roc_rows), 'pos': 'case', 'aucU': float(U / (30 * 40)), 'delong': delong_direct(pos, neg)}
pp = [.9, .8, .85, .7]; nn = [.1, .2, .3, .15, .25]
ref['rocPerfect'] = {'csv': csv(['true_class', 'score'], [['disease', v] for v in pp] + [['healthy', v] for v in nn]), 'delong': delong_direct(pp, nn)}

# ---------- volcano: lines and labels ----------
nf = 200
lfc = rng.normal(0, .8, nf); sig = rng.choice(nf, 24, replace=False); lfc[sig[:14]] += 2.2; lfc[sig[14:]] -= 2.0
pv = rng.uniform(0, 1, nf); pv[sig] = 10 ** rng.uniform(-7, -2.2, 24)
lfc = np.round(lfc, 4); pv = np.array([float('%.4g' % v) for v in pv])
fnames = ['feat_%03d' % (i + 1) for i in range(nf)]
padj = stats.false_discovery_control(pv, method='bh')
y = -np.log10(pv)
cls = ['up' if (padj[i] < .05 and lfc[i] >= 1) else 'down' if (padj[i] < .05 and lfc[i] <= -1) else 'not significant' for i in range(nf)]
passing = padj < .05
line_bh = float(y[passing].min()) if passing.any() else None
assert y[passing].min() > y[~passing].max()   # (BH keeps the order of p: one line separates them)
sigi = [i for i in range(nf) if cls[i] != 'not significant']
top = sorted(sigi, key=lambda i: (padj[i], pv[i], -abs(lfc[i]), i))[:10]
ref['volcano'] = {'csv': csv(['feature', 'log2FC', 'pvalue'], [[fnames[i], repr(float(lfc[i])), repr(float(pv[i]))] for i in range(nf)]),
                  'up': cls.count('up'), 'down': cls.count('down'), 'lineBH': line_bh, 'pmaxBH': float(pv[passing].max()), 'lineRaw': float(-np.log10(.05)),
                  'top10': [fnames[i] for i in top], 'padj': [float(v) for v in padj]}

# ---------- PCA point labels ----------
pn = ['oil_' + c for c in 'ABCDEFGHIJ']
pc_rows = [[pn[i], 'north' if i % 2 else 'south'] + [repr(float(v)) for v in np.round(rng.normal([10, 4, 30, 1], [2, 1, 5, .3]), 3)] for i in range(10)]
ref['pcalab'] = {'csv': csv(['sample', 'region', 'oleic', 'linoleic', 'palmitic', 'stearic'], pc_rows), 'names': pn}

# ---------- PLS-DA ----------
class Rng:   # the tabs' seeded generator (lib/silicodraw/tabs.js, api.rng): xoshiro128** 1.1, state = the first 16 bytes of SHA-256(seed), little-endian
    M = 0xFFFFFFFF
    def __init__(self, seed):
        s = list(struct.unpack('<4I', hashlib.sha256(str(seed).encode('utf-8')).digest()[:16]))
        self.s = s if any(s) else [1, 2, 3, 4]
    def next32(self):
        s, M = self.s, Rng.M
        rot = lambda x, k: ((x << k) | (x >> (32 - k))) & M
        res = (rot((s[1] * 5) & M, 7) * 9) & M; t = (s[1] << 9) & M
        s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]; s[2] ^= t; s[3] = rot(s[3], 11)
        return res
    def int(self, n):
        lim = 2 ** 32 - (2 ** 32 % n)
        while True:
            x = self.next32()
            if x < lim: return x % n
    def shuffle(self, arr):
        a = list(arr)
        for i in range(len(a) - 1, 0, -1):
            j = self.int(i + 1); a[i], a[j] = a[j], a[i]
        return a

def pre(X, scale):
    mean = X.mean(axis=0); sd = X.std(axis=0, ddof=1)
    sc = np.where(sd > 0, sd, 1.0) if scale == 'auto' else np.where(sd > 0, np.sqrt(sd), 1.0) if scale == 'pareto' else np.ones(X.shape[1])
    return mean, sc

def nipals(X, y, k, scale):
    """PLS1 by NIPALS (the textbook algorithm): w = E'f / |E'f|, t = E w, p = E't / t't, q = f't / t't, deflate. -> dict"""
    X = np.asarray(X, float); y = np.asarray(y, float); n, p = X.shape
    mean, sc = pre(X, scale); E = (X - mean) / sc; ym = y.mean(); f = y - ym; ss0 = f @ f
    W, P, T, q = [], [], [], []
    for _ in range(k):
        w = E.T @ f; w = w / np.linalg.norm(w); t = E @ w; tt = t @ t
        pl = E.T @ t / tt; qa = f @ t / tt
        E = E - np.outer(t, pl); f = f - qa * t
        W.append(w); P.append(pl); T.append(t); q.append(qa)
    W = np.array(W).T; P = np.array(P).T; T = np.array(T).T; q = np.array(q)
    B = W @ np.linalg.solve(P.T @ W, q)
    ssa = q ** 2 * (T ** 2).sum(axis=0)
    vip = np.sqrt(p * ((W ** 2) * ssa).sum(axis=1) / ssa.sum())
    return {'mean': mean, 'sc': sc, 'ym': ym, 'W': W, 'P': P, 'T': T, 'q': q, 'B': B, 'vip': vip, 'r2y': float(ssa.sum() / ss0)}

def krylov_B(X, y, k, scale):
    """The independent route: PLS1's coefficients with k components = argmin |Xb - y| over b in span{s, S s, ..., S^(k-1) s}, S = X'X, s = X'y."""
    mean, sc = pre(X, scale); Xc = (X - mean) / sc; yc = y - y.mean(); S = Xc.T @ Xc; s = Xc.T @ yc
    K = np.column_stack([np.linalg.matrix_power(S, j) @ s for j in range(k)]); K, _ = np.linalg.qr(K)
    c = np.linalg.solve(K.T @ S @ K, K.T @ s); return K @ c

def predict(F, X):
    return F['ym'] + ((X - F['mean']) / F['sc']) @ F['B']

def folds_of(y, folds):
    c = [0, 0]; f = []
    for v in y: f.append(c[v] % folds); c[v] += 1
    return f

def cv(X, y, k, scale, folds):
    y = list(y); n = len(y); fo = folds_of(y, folds); pred = np.zeros(n)
    for g in range(folds):
        tr = [i for i in range(n) if fo[i] != g]; te = [i for i in range(n) if fo[i] == g]
        if not te: continue
        F = nipals(X[tr], np.array([y[i] for i in tr]), k, scale); pred[te] = predict(F, X[te])
    c = (pred >= .5).astype(int); ya = np.array(y)
    tp = int(((c == 1) & (ya == 1)).sum()); fn = int(((c == 0) & (ya == 1)).sum()); tn = int(((c == 0) & (ya == 0)).sum()); fp = int(((c == 1) & (ya == 0)).sum())
    sens = tp / (tp + fn); spec = tn / (tn + fp)
    return {'pred': pred.tolist(), 'acc': (tp + tn) / n, 'bal': (sens + spec) / 2, 'sens': sens, 'spec': spec, 'q2': float(1 - ((ya - pred) ** 2).sum() / ((ya - ya.mean()) ** 2).sum()),
            'tp': tp, 'fp': fp, 'tn': tn, 'fn': fn}

SEED = 'SiliCoDraw PLS-DA permutations'
def perm_test(X, y, k, scale, folds, perms):
    real = cv(X, y, k, scale, folds)['acc']; r = Rng(SEED); acc = []
    for _ in range(perms):
        ys = r.shuffle(y); acc.append(cv(X, np.array(ys), k, scale, folds)['acc'])
    ge = sum(1 for a in acc if a >= real - 1e-12)
    return {'acc': acc, 'ge': ge, 'p': (1 + ge) / (1 + perms), 'real': real}

def pls_case(X, y, k, scale):
    F = nipals(X, y, k, scale); Bk = krylov_B(X, y.astype(float), k, scale)
    assert np.allclose(F['B'], Bk, rtol=1e-8, atol=1e-10), (F['B'], Bk)
    n1 = int(y.sum()); n0 = len(y) - n1; folds = max(2, min(5, n1, n0))
    C = cv(X, y, k, scale, folds); P = perm_test(X, list(y), k, scale, folds, 200)
    return {'k': k, 'scale': scale, 'folds': folds, 'T': F['T'].tolist(), 'W': F['W'].T.tolist(), 'q': F['q'].tolist(), 'B': F['B'].tolist(), 'Bkrylov': Bk.tolist(), 'vip': F['vip'].tolist(),
            'r2y': F['r2y'], 'cv': C, 'perm': P}

vn = ['oleic', 'linoleic', 'palmitic', 'stearic', 'squalene', 'tocopherol', 'chlorophyll', 'campesterol', 'stigmasterol', 'beta_sitosterol', 'erythrodiol', 'peroxide']
n_oil = 40; ycls = np.array([0, 1] * 20)   # authentic, adulterated, in turn
mu = np.array([72, 10, 13, 3, 400, 200, 10, 3, 1, 90, 2, 8.0]); sdv = mu * .08
Xo = rng.normal(mu, sdv, (n_oil, 12)); Xo[ycls == 1, 1] += 2.5; Xo[ycls == 1, 0] -= 3.0; Xo[ycls == 1, 4] -= 40; Xo[ycls == 1, 8] += .25
Xo = np.round(Xo, 3)
oil_rows = [['oil_%02d' % (i + 1), 'adulterated' if ycls[i] else 'authentic'] + [repr(float(v)) for v in Xo[i]] for i in range(n_oil)]
oil_rows[5][4 + 2] = ''   # one sample with a missing value (oil_06, palmitic): left out
keep = [i for i in range(n_oil) if i != 5]
ref['pls'] = dict(pls_case(Xo[keep], ycls[keep], 2, 'auto'), csv=csv(['sample', 'authenticity'] + vn, oil_rows), pos='adulterated', samples=['oil_%02d' % (i + 1) for i in keep], vars=vn, left='oil_06')
ref['pls']['k1'] = pls_case(Xo[keep], ycls[keep], 1, 'auto')
ref['pls']['center'] = pls_case(Xo[keep], ycls[keep], 2, 'center')
Xn = np.round(rng.normal(0, 1, (24, 150)), 4); yn = np.array([0, 1] * 12)
nn_rows = [['mouse_%02d' % (i + 1), 'treated' if yn[i] else 'control'] + [repr(float(v)) for v in Xn[i]] for i in range(24)]
ref['noise'] = dict(pls_case(Xn, yn, 2, 'auto'), csv=csv(['mouse', 'group'] + ['m%03d' % (j + 1) for j in range(150)], nn_rows), pos='treated')

# ---------- QC: Westgard ----------
qc = list(np.round(rng.normal(50, 1, 20), 3))
qc += [52.5, 52.7, 50.2, 47.4, 52.6, 50.1, 51.3, 51.4, 51.2, 51.6, 50.3, 50.6, 50.4, 50.2, 50.8, 50.5, 50.9, 50.3, 54.0, 49.0]
v = np.array(qc, float); b = v[:20]; m = b.mean(); s = b.std(ddof=1); d = v - m
def runs(k, f):
    return [i + 1 for i in range(len(d)) if i >= k - 1 and all(f(d[j]) for j in range(i - k + 1, i + 1))]
wg = {'r12s': [i + 1 for i in range(40) if abs(d[i]) > 2 * s], 'r13s': [i + 1 for i in range(40) if abs(d[i]) > 3 * s],
      'r22s': sorted(set(runs(2, lambda x: x > 2 * s)) | set(runs(2, lambda x: x < -2 * s))),
      'rR4s': [i + 1 for i in range(1, 40) if (d[i] > 2 * s and d[i - 1] < -2 * s) or (d[i] < -2 * s and d[i - 1] > 2 * s)],
      'r41s': sorted(set(runs(4, lambda x: x > s)) | set(runs(4, lambda x: x < -s))), 'r10x': sorted(set(runs(10, lambda x: x > 0)) | set(runs(10, lambda x: x < 0)))}
ref['qc'] = {'csv': csv(['run', 'check_standard_mg_per_l'], [[i + 1, repr(float(x))] for i, x in enumerate(qc)]), 'mean': float(m), 'sd': float(s), 'westgard': wg}
assert all(wg[k] for k in wg), wg

with open(os.path.join(out, 'ref-chemo2.json'), 'w', encoding='utf-8') as fh:
    json.dump(ref, fh, ensure_ascii=False, indent=0, allow_nan=False)
print('ref-chemo2.json:', {k: (ref['pls'][k] if k in ('r2y',) else None) for k in ['r2y']}, 'pls cv', ref['pls']['cv']['acc'], 'p', ref['pls']['perm']['p'],
      'noise r2y', round(ref['noise']['r2y'], 3), 'cv', ref['noise']['cv']['acc'], 'p', ref['noise']['perm']['p'], 'westgard', wg, 'volcano', ref['volcano']['up'], ref['volcano']['down'])
