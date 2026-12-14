"""Reference values for the Data workspace's ecology (round ecology, 2026-12-09): community tables in three layouts, ordination, rarefaction,
species accumulation, diversity, beta diversity and PERMANOVA.

Writes ref-ecology.json into the folder given (default: this script's folder): made-up tables (as CSV text: check-ecology.js writes them into its
own fresh figures folder, and the tab's selfTest reads them) and what NumPy, SciPy and exact integer arithmetic give on them. scikit-bio and vegan
are not installed here, so every method is written from its published formula (named below) and computed independently of the page's code:
  abund   12 sites x 10 beetle species (site, habitat, one column per species), counts
  trans   the same counts with the species as rows and the sites as columns (species, S01 ... S12): the same results, without the habitat
  long    the same counts as site, habitat, species, count (only the cells above 0, the species of each site in a shuffled order, one cell written
          as two rows that add up): the same results
  pa      10 plots x 12 plant species, present (1) or absent (0), in two zones
  years   species counted in four years (species, 2019 ... 2022): NOT a community table (the columns are years)
  traits  species with body mass, clutch size and lifespan in whole numbers: NOT a community table (traits, no zeros)
Per community table:
  div     per site: species found (count > 0), individuals, Shannon's H' = scipy.stats.entropy (natural log), Pielou's J' = H' / ln S,
          Simpson's 1 - sum p^2 (Gini-Simpson)
  hel     PCA of the Hellinger-transformed counts (Legendre & Gallagher 2001: sqrt(count / site total)), centered, not scaled: NumPy SVD;
          eigenvalue = s^2 / (n - 1), share = eigenvalue / sum; loadings = right singular vectors; on each component the species with the largest
          absolute loading (the first on a tie) is made positive and the scores follow (scores = centered data x loadings)
  pcoa    principal coordinates of the Bray-Curtis dissimilarities (scipy.spatial.distance.pdist 'braycurtis'; Gower 1966): A = -D^2 / 2, G = J A J
          (J = I - 11'/n), numpy.linalg.eigh; axes = the eigenvalues above 1e-9 x the largest, coordinates = eigenvector x sqrt(eigenvalue); share =
          eigenvalue / the sum of the positive eigenvalues; the negative eigenvalues (below -1e-9 x the largest) counted and summed; on each axis the
          site with the largest absolute coordinate (the first on a tie) is made positive
  bc      the Bray-Curtis matrix; the mean dissimilarity within each group, between each pair of groups (over all pairs of sites), and overall
  perm    PERMANOVA of the Bray-Curtis dissimilarities by the group (Anderson 2001; one factor, as vegan's adonis2): SS_T = sum_{i<j} d^2 / N, SS_W =
          sum over groups of sum_{i<j in g} d^2 / n_g, pseudo-F = (SS_A / (a - 1)) / (SS_W / (N - a)), R^2 = SS_A / SS_T; p = (1 + the permutations
          whose F >= F_obs - 1e-9 |F_obs|) / (1 + 999), each permutation a shuffle of the original group labels by the tabs' seeded generator
          (api.rng, xoshiro128** 1.1; a copy below) with the seed 'SiliCoDraw PERMANOVA', so the page gets the same p every time
  rare    rarefaction per site (Hurlbert 1971: E[S_n] = sum_i 1 - C(N - N_i, n) / C(N, n)) and its standard error (Heck, van Belle & Simberloff 1975:
          Var = [sum_i C(N-N_i, n)(1 - C(N-N_i, n)/C(N, n)) + 2 sum_{i<j} (C(N-N_i-N_j, n) - C(N-N_i, n) C(N-N_j, n) / C(N, n))] / C(N, n)), in exact
          integer and rational arithmetic (math.comb, fractions), at the sample sizes n = 1 and floor(N k / 20 + 1/2), k = 1 ... 20 (each once), and at
          the smallest site total (every site rarefied to it)
  acc     species accumulation over sites, the exact mean of all orders (Kindt's exact method, vegan's specaccum(method = 'exact')): E[S_k] = sum_i
          1 - C(M - f_i, k) / C(M, k), f_i the number of sites where species i is found, in exact rationals; and its exact SD over every set of k
          of these sites: Var_k = sum_i q_i (1 - q_i) + 2 sum_{i<j} (q_ij - q_i q_j), q_i = C(M - f_i, k) / C(M, k), q_ij = C(M - f_i - f_j + f_ij, k)
          / C(M, k) (both species missing from the set; f_ij the sites holding both), in exact rationals. Not vegan's 'conditioned' SD (Kindt et al.
          2006 approximate the covariance by r_ij sqrt(V_i V_j)), which is smaller here; kindtSd keeps that approximation for comparison only.
Brute force (asserted, not stored): the accumulation's mean and SD over every subset of the sites of each table, and the rarefied mean and variance
over every subset of the individuals of the smallest site, equal the formulas exactly.
Every value is made up (fixed seed). NumPy / SciPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-ecology.py
"""
import hashlib, itertools, json, math, os, platform, struct, sys
from fractions import Fraction
import numpy as np
import scipy
from scipy import stats
from scipy.spatial.distance import pdist, squareform

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8790)
ref = {'about': 'Made by make-ref-ecology.py (NumPy, SciPy, exact rationals); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__}}
csv = lambda head, rows: ','.join(head) + '\n' + '\n'.join(','.join(str(x) for x in r) for r in rows) + '\n'
fl = lambda v: [float(x) for x in v]
PERMS, SEED = 999, 'SiliCoDraw PERMANOVA'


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


def diversity(X, sites, groups, pa):
    out = []
    for i, r in enumerate(X):
        r = np.asarray(r, float); N = float(r.sum()); S = int((r > 0).sum())
        H = J = Si = None
        if not pa and N > 0:
            H = float(stats.entropy(r[r > 0]))
            p = r / N; Si = float(1 - (p * p).sum())
            J = float(H / math.log(S)) if S >= 2 else None
        out.append({'site': sites[i], 'group': groups[i] if groups else '', 'S': S, 'N': N, 'H': H, 'J': J, 'Si': Si})
    return out


def pca_center(Z0):
    n, p = Z0.shape
    Z = Z0 - Z0.mean(axis=0)
    U, s, Vt = np.linalg.svd(Z, full_matrices=False)
    eig = s ** 2 / (n - 1); total = float((Z * Z).sum() / (n - 1))
    k = 0
    while k < min(len(eig), n - 1) and eig[k] / total >= 1e-8: k += 1
    L = Vt[:k].T.copy()
    for c in range(k):
        j = int(np.argmax(np.abs(L[:, c])))   # the first on a tie
        if L[j, c] < 0: L[:, c] = -L[:, c]
    S = Z @ L
    return {'k': k, 'n': n, 'p': p, 'eig': fl(eig[:k]), 'share': fl(eig[:k] / total), 'total': total, 'scores': [fl(r) for r in S], 'loadings': [fl(r) for r in L]}


def pcoa(D):
    n = D.shape[0]
    A = -0.5 * D ** 2
    J = np.eye(n) - np.ones((n, n)) / n
    G = J @ A @ J
    w, V = np.linalg.eigh(G)
    o = np.argsort(-w, kind='stable'); w = w[o]; V = V[:, o]
    big = w[0]
    pos = [i for i in range(n) if w[i] > 1e-9 * big][:n - 1]
    neg = [float(x) for x in w if x < -1e-9 * big]
    sp = float(sum(w[i] for i in pos))
    X = np.column_stack([V[:, i] * math.sqrt(w[i]) for i in pos])
    for c in range(X.shape[1]):
        j = int(np.argmax(np.abs(X[:, c])))
        if X[j, c] < 0: X[:, c] = -X[:, c]
    return {'k': len(pos), 'eig': [float(w[i]) for i in pos], 'share': [float(w[i] / sp) for i in pos], 'scores': [fl(r) for r in X], 'neg': {'n': len(neg), 'sum': float(sum(neg))}}


def beta(D, groups):
    n = D.shape[0]; G = list(dict.fromkeys(groups))
    pairs = lambda f: [D[i, j] for i in range(n) for j in range(i + 1, n) if f(i, j)]
    within = []
    for g in G:
        v = pairs(lambda i, j: groups[i] == g and groups[j] == g)
        within.append({'g': g, 'pairs': len(v), 'mean': float(np.mean(v)) if v else None})
    between = []
    for a in range(len(G)):
        for b in range(a + 1, len(G)):
            v = pairs(lambda i, j: {groups[i], groups[j]} == {G[a], G[b]})
            between.append({'a': G[a], 'b': G[b], 'pairs': len(v), 'mean': float(np.mean(v))})
    allv = pairs(lambda i, j: True)
    return {'within': within, 'between': between, 'all': float(np.mean(allv)), 'pairs': len(allv)}


def pseudo_f(D2, labels):
    N = len(labels); G = list(dict.fromkeys(labels)); a = len(G)
    iu = np.triu_indices(N, 1)
    sst = D2[iu].sum() / N
    ssw = 0.0
    for g in G:
        idx = [i for i in range(N) if labels[i] == g]
        sub = D2[np.ix_(idx, idx)]
        ssw += sub[np.triu_indices(len(idx), 1)].sum() / len(idx)
    ssa = sst - ssw
    return (ssa / (a - 1)) / (ssw / (N - a)), ssa, ssw, sst


def permanova(D, labels):
    D2 = D ** 2
    F, ssa, ssw, sst = pseudo_f(D2, labels)
    R = Rng(SEED); ge = 0; Fs = []
    for _ in range(PERMS):
        Fp = pseudo_f(D2, R.shuffle(labels))[0]; Fs.append(float(Fp))
        if Fp >= F - 1e-9 * abs(F): ge += 1
    N = len(labels); a = len(set(labels))
    return {'F': float(F), 'R2': float(ssa / sst), 'ssa': float(ssa), 'ssw': float(ssw), 'sst': float(sst), 'df': [a - 1, N - a], 'ge': ge, 'perms': PERMS,
            'p': (1 + ge) / (1 + PERMS), 'seed': SEED, 'first': Fs[:20]}


def grid(N):
    s = {1}
    for k in range(1, 21):
        s.add(max(1, (N * k + 10) // 20))   # floor(N k / 20 + 1/2), in integers
    return sorted(s)


def rarefy_exact(counts, n):
    counts = [int(c) for c in counts if c > 0]; N = sum(counts)
    if n > N: return None
    CN = math.comb(N, n)
    q = [Fraction(math.comb(N - c, n), CN) for c in counts]
    E = sum(1 - x for x in q)
    V = sum(Fraction(math.comb(N - c, n)) * (1 - x) for c, x in zip(counts, q))
    for i in range(len(counts)):
        for j in range(i + 1, len(counts)):
            V += 2 * (Fraction(math.comb(N - counts[i] - counts[j], n)) - Fraction(math.comb(N - counts[i], n) * math.comb(N - counts[j], n), CN))
    V = V / CN
    return float(E), math.sqrt(float(V)) if V > 0 else 0.0


def rare(X, sites):
    tot = [int(sum(r)) for r in X]; nmin = min(tot); out = []
    for i, r in enumerate(X):
        g = grid(tot[i]); pts = [rarefy_exact(r, n) for n in g]
        at = rarefy_exact(r, nmin)
        out.append({'site': sites[i], 'N': tot[i], 'n': g, 'E': [p[0] for p in pts], 'se': [p[1] for p in pts], 'atMin': {'E': at[0], 'se': at[1]}})
    return {'nmin': nmin, 'sites': out}


def accum(X):
    P = (np.asarray(X) > 0).astype(int)
    P = P[:, P.sum(axis=0) > 0]
    M, S = P.shape; f = [int(v) for v in P.sum(axis=0)]
    co = [[int((P[:, i] & P[:, j]).sum()) for j in range(S)] for i in range(S)]
    with np.errstate(invalid='ignore', divide='ignore'):
        R = np.corrcoef(P, rowvar=False)
    R = np.nan_to_num(R, nan=0.0)
    mean, sd, kindt = [], [], []
    for k in range(1, M + 1):
        C = math.comb(M, k)
        q = [Fraction(math.comb(M - fi, k), C) for fi in f]
        E = sum(1 - x for x in q); V = sum(x * (1 - x) for x in q)
        for i in range(S):
            for j in range(i + 1, S):
                V += 2 * (Fraction(math.comb(M - f[i] - f[j] + co[i][j], k), C) - q[i] * q[j])
        rich = [int(P[list(c)].any(axis=0).sum()) for c in itertools.combinations(range(M), k)]   # brute force: every set of k sites
        assert Fraction(sum(rich), len(rich)) == E and Fraction(sum(r * r for r in rich), len(rich)) - E * E == V
        mean.append(float(E)); sd.append(math.sqrt(float(V)) if V > 0 else 0.0)
        qf = np.array([float(x) for x in q]); Vk = qf * (1 - qf); cv = 0.0
        for i in range(S):
            for j in range(i + 1, S):
                cv += 2 * R[i, j] * math.sqrt(Vk[i] * Vk[j])
        kindt.append(math.sqrt(max(0.0, float(Vk.sum() + cv))))
    return {'k': list(range(1, M + 1)), 'mean': mean, 'sd': sd, 'species': int(S), 'kindtSd': kindt}


def brute_rarefy(counts):   # every subset of n individuals of a small site: the mean and variance of the species found = Hurlbert and Heck
    ind = [s for s, c in enumerate(counts) for _ in range(int(c))]; N = len(ind)
    for n in range(1, N + 1):
        rich = [len(set(ind[i] for i in c)) for c in itertools.combinations(range(N), n)]
        E = Fraction(sum(rich), len(rich)); V = Fraction(sum(r * r for r in rich), len(rich)) - E * E
        e, se = rarefy_exact(counts, n)
        assert abs(e - float(E)) < 1e-12 and abs(se - math.sqrt(float(V))) < 1e-9, (n, e, float(E), se, math.sqrt(float(V)))


def analyze(X, sites, groups, pa, perm=True):
    X = np.asarray(X, float)
    r = {'sites': sites, 'groups': groups, 'div': diversity(X, sites, groups, pa)}
    H = np.sqrt(X / X.sum(axis=1, keepdims=True))
    r['hel'] = pca_center(H)
    D = squareform(pdist(X, 'braycurtis'))
    r['bc'] = [fl(row) for row in D]
    r['pcoa'] = pcoa(D)
    if groups:
        r['beta'] = beta(D, groups)
        if perm: r['perm'] = permanova(D, groups)
    if not pa: r['rare'] = rare(X, sites)
    r['acc'] = accum(X)
    return r


# ---------- 12 sites x 10 beetle species, three habitats, unequal effort ----------
SP = ['Carabus nemoralis', 'Pterostichus niger', 'Abax parallelepipedus', 'Nebria brevicollis', 'Poecilus cupreus', 'Harpalus rufipes',
      'Amara aenea', 'Calathus fuscipes', 'Bembidion lampros', 'Loricera pilicornis']
LAM = {'meadow': [1, .5, .2, 3, 9, 7, 5, 2, 4, .3], 'forest': [7, 9, 8, 4, .5, .3, .2, 2, .4, 1.5], 'edge': [4, 4, 3, 4, 4, 3, 2, 3, 2, 1]}
sites = ['S%02d' % (i + 1) for i in range(12)]
habs = [['meadow', 'forest', 'edge'][i % 3] for i in range(12)]
X = []
for i in range(12):
    eff = rng.uniform(.4, 2.2)
    row = [int(rng.poisson(l * eff * rng.uniform(.6, 1.4))) for l in LAM[habs[i]]]
    if sum(1 for v in row if v > 0) < 2: row[0] += 1; row[3] += 1
    X.append(row)
assert all(sum(c) > 0 for c in zip(*X))
brute_rarefy(X[int(np.argmin([sum(r) for r in X]))])   # the smallest site (14 individuals): 16,383 subsets
ref['abund'] = {'csv': csv(['site', 'habitat'] + SP, [[sites[i], habs[i]] + X[i] for i in range(12)]), 'species': SP}
ref['abund'].update(analyze(X, sites, habs, False))
ref['trans'] = {'csv': csv(['species'] + sites, [[SP[j]] + [X[i][j] for i in range(12)] for j in range(10)])}
ref['trans'].update(analyze(X, sites, [], False))
long_rows = []
for i in range(12):
    js = [j for j in range(10) if X[i][j] > 0]
    for j in rng.permutation(js):
        long_rows.append([sites[i], habs[i], SP[j], X[i][j]])
k = next(t for t, r in enumerate(long_rows) if r[3] >= 4)   # one cell written as two rows (3 + the rest): they are added up
long_rows[k:k + 1] = [long_rows[k][:3] + [3], long_rows[k][:3] + [long_rows[k][3] - 3]]
ref['long'] = {'csv': csv(['site', 'habitat', 'species', 'count'], long_rows), 'rows': len(long_rows), 'split': long_rows[k][:3],
               'speciesOrder': list(dict.fromkeys(r[2] for r in long_rows))}

# ---------- 10 plots x 12 plants, present or absent, two zones ----------
PL = ['Achillea millefolium', 'Bellis perennis', 'Centaurea jacea', 'Dactylis glomerata', 'Festuca rubra', 'Galium verum', 'Holcus lanatus',
      'Lotus corniculatus', 'Plantago lanceolata', 'Trifolium pratense', 'Juncus effusus', 'Carex nigra']
PP = {'dry': [.8, .6, .7, .9, .8, .7, .3, .7, .8, .6, .05, .1], 'wet': [.3, .4, .2, .5, .6, .1, .8, .2, .4, .3, .9, .8]}
plots = ['P%02d' % (i + 1) for i in range(10)]
zones = ['dry' if i < 5 else 'wet' for i in range(10)]
PA = [[int(rng.uniform() < p) for p in PP[zones[i]]] for i in range(10)]
for i in range(10):
    if sum(PA[i]) < 2: PA[i][3] = PA[i][4] = 1
for j in range(12):
    if not any(PA[i][j] for i in range(10)): PA[j % 10][j] = 1
ref['pa'] = {'csv': csv(['plot', 'zone'] + PL, [[plots[i], zones[i]] + PA[i] for i in range(10)]), 'species': PL}
ref['pa'].update(analyze(PA, plots, zones, True))

# ---------- not community tables: species traits in whole numbers; species counted over years ----------
ref['traits'] = {'csv': csv(['species', 'body_mass_g', 'clutch_size', 'lifespan_years'], [[SP[j], int(rng.integers(20, 400)), int(rng.integers(2, 9)), int(rng.integers(1, 6))] for j in range(8)])}
ref['years'] = {'csv': csv(['species', '2019', '2020', '2021', '2022'], [[SP[j]] + [int(rng.poisson(5 + j)) for _ in range(4)] for j in range(6)])}

with open(os.path.join(out, 'ref-ecology.json'), 'w') as f:
    json.dump(ref, f, indent=1)
print('ref-ecology.json:', ', '.join(k for k in ref if k not in ('about', 'software')))
