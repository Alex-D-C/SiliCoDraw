"""Reference values for the Data workspace's psychology and education designs (round psych, 2026-12-09).

Writes ref-psych.json into the folder given (default: this script's folder): made-up tables (as CSV text: check-psych.js writes them into its own
fresh figures folder, and the tab's selfTest reads them from this file) and what NumPy, SciPy and statsmodels compute on them:
  rmwide     18 participants, reaction time at three loads, one column per load: repeated-measures ANOVA (statsmodels AnovaRM; sums of squares by
             their definitions), Mauchly's test and the Greenhouse-Geisser and Huynh-Feldt epsilons (from the eigenvalues of the double-centered
             covariance matrix: a route of its own), the corrected p values (scipy.stats.f.sf on the scaled degrees of freedom), partial and generalized
             eta squared (Olejnik and Algina 2003), Friedman's test, the paired t tests of each pair (scipy.stats.ttest_rel, Holm by hand), Cohen's d_z
             with its exact 95% interval (the noncentral t: scipy.stats.nct, brentq) and d_av (mean difference / mean of the two SDs)
  rmlong     16 subjects, words recalled under four sounds, one row per subject and sound: the same numbers
  mixedlong  20 participants in two groups (control, training), a score at three times written as words (pre, post, follow-up), one row each:
             mixed ANOVA (between x within): the between term by scipy.stats.f_oneway on each participant's mean; the within terms by comparing least-
             squares fits (numpy.linalg.lstsq: subject columns, sum-to-zero coded time and group x time; the residual sums of squares with and without
             each term: type III); Mauchly and the epsilons from the pooled within-group covariance (Huynh-Feldt with Lecoutre's correction)
  mixedwide  a lecture and a flipped class (12 and 9 students), a test at pre, mid and post, one column each: the same, with unequal groups
  ratings    15 videos scored by three raters (one column per rater) and the same scores written long (video, rater, rating): the intraclass
             correlations of Shrout and Fleiss (1979) ICC(1,1), ICC(2,1), ICC(3,1) and their averages ICC(1,k), ICC(2,k), ICC(3,k): mean squares by
             definition (checked against statsmodels anova_lm), F tests and 95% intervals (McGraw and Wong 1996; scipy.stats.f.ppf)
  scale      40 respondents, eight 1-5 items (anx1 ... anx4 and dep1 ... dep4, dep2_r reverse-scored): per subscale and for all items Cronbach's
             alpha, alpha if each item is deleted, the corrected item-total correlation (numpy.corrcoef) and the split-half reliability (odd items
             against even items, numpy.corrcoef) with the Spearman-Brown step-up 2r / (1 + r)
  prepost    two groups (waitlist, therapy), a pre and a post score each: ANCOVA of post adjusted for pre (statsmodels ols, anova_lm typ 2) and Welch's
             t on the change post - pre (scipy.stats.ttest_ind, equal_var=False)
  twogroups  two independent groups: Hedges' g with its exact 95% interval (the noncentral t, the d limits times the small-sample factor J)
  weeks      12 participants in two groups at weeks 0, 4 and 8 (a number): repeated over time; the mixed ANOVA on the three weeks = mixedlong's route
Every value is made up (fixed seed). NumPy / SciPy / statsmodels, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-psych.py
"""
import json, os, platform, sys, warnings
import numpy as np
import pandas as pd
import scipy
from scipy import stats, optimize
import statsmodels
import statsmodels.formula.api as smf
from statsmodels.stats.anova import anova_lm, AnovaRM

warnings.filterwarnings('ignore')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(4207)
f = lambda v: None if v is None or not np.isfinite(v) else float(v)
ref = {'about': 'Made by make-ref-psych.py (NumPy, SciPy, statsmodels); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__, 'statsmodels': statsmodels.__version__, 'pandas': pd.__version__}}
csv = lambda head, rows: ','.join(head) + '\n' + '\n'.join(','.join(str(x) for x in r) for r in rows) + '\n'


def holm(p):
    p = np.asarray(p, float); m = len(p); o = np.argsort(p); adj = np.empty(m); run = 0.0
    for i, j in enumerate(o):
        run = max(run, min(1.0, (m - i) * p[j])); adj[j] = run
    return adj


def nc_ci(t, df, level=0.95):
    """the noncentrality parameters whose noncentral t puts t at the upper and lower 2.5 % points (scipy.stats.nct, brentq)"""
    a = (1 - level) / 2
    g = lambda d, q: stats.nct.cdf(t, df, d) - q

    def root(q):   # the cdf falls as the noncentrality rises: a bracket grown step by step around t (scipy's nct gives NaN far out)
        lo, hi = t - 1, t + 1
        while g(lo, q) < 0: lo -= 1
        while g(hi, q) > 0: hi += 1
        return optimize.brentq(g, lo, hi, args=(q,), xtol=1e-14, rtol=1e-14, maxiter=500)
    return root(1 - a), root(a)


def sphericity(S, dfe):
    """Mauchly's W, its chi-square, df and p, the Greenhouse-Geisser and Huynh-Feldt (Lecoutre) epsilons, from a k x k covariance matrix S on dfe
    degrees of freedom: the nonzero eigenvalues of the double-centered matrix (I - J/k) S (I - J/k) (a route of its own; the program uses
    orthonormal contrasts and a determinant)"""
    k = S.shape[0]; p = k - 1
    Cm = np.eye(k) - np.ones((k, k)) / k
    lam = np.sort(np.linalg.eigvalsh(Cm @ S @ Cm))[::-1][:p]
    gg = lam.sum() ** 2 / (p * (lam ** 2).sum())
    out = {'gg': gg}
    if p >= 2:
        W = np.prod(lam) / lam.mean() ** p
        d = 1 - (2 * p * p + p + 2) / (6 * p * dfe)
        chi = -dfe * d * np.log(W); dfm = p * (p + 1) / 2 - 1
        out.update({'W': W, 'chi2': chi, 'df': dfm, 'p': stats.chi2.sf(chi, dfm)})
    return out, lam


def rm_oneway(Y, names):
    """one-way repeated-measures ANOVA on the complete n x k matrix Y, by definition; F and p also from statsmodels AnovaRM"""
    n, k = Y.shape; M = Y.mean()
    ss_c = n * ((Y.mean(0) - M) ** 2).sum(); ss_s = k * ((Y.mean(1) - M) ** 2).sum(); ss_t = ((Y - M) ** 2).sum(); ss_e = ss_t - ss_c - ss_s
    df1, df2 = k - 1, (k - 1) * (n - 1); F = (ss_c / df1) / (ss_e / df2)
    long = pd.DataFrame([{'s': i, 'c': names[j], 'y': Y[i, j]} for i in range(n) for j in range(k)])
    am = AnovaRM(long, 'y', 's', within=['c']).fit().anova_table
    assert abs(am['F Value'].iloc[0] - F) <= 1e-9 * F, (am, F)
    sp, lam = sphericity(np.cov(Y, rowvar=False, ddof=1), n - 1)
    gg = sp['gg']; p = k - 1
    hf = min(1.0, (n * p * gg - 2) / (p * (n - 1 - p * gg)))
    r = {'n': n, 'k': k, 'ss': {'cond': ss_c, 'subj': ss_s, 'err': ss_e}, 'df': [df1, df2], 'F': F, 'p': stats.f.sf(F, df1, df2), 'pStatsmodels': float(am['Pr > F'].iloc[0]),
         'gg': gg, 'hf': hf, 'pGG': stats.f.sf(F, df1 * gg, df2 * gg), 'pHF': stats.f.sf(F, df1 * hf, df2 * hf),
         'eta2p': ss_c / (ss_c + ss_e), 'eta2g': ss_c / (ss_c + ss_s + ss_e), 'means': Y.mean(0).tolist()}
    if 'W' in sp: r['mauchly'] = {'W': sp['W'], 'chi2': sp['chi2'], 'df': sp['df'], 'p': sp['p']}
    fr = stats.friedmanchisquare(*[Y[:, j] for j in range(k)])
    r['friedman'] = {'stat': float(fr.statistic), 'p': float(fr.pvalue)}
    pairs = []
    for a in range(k):
        for b in range(a + 1, k):
            x, y = Y[:, a], Y[:, b]; tt = stats.ttest_rel(x, y); d = x - y
            dz = d.mean() / d.std(ddof=1); lo, hi = nc_ci(float(tt.statistic), n - 1)
            pairs.append({'a': a, 'b': b, 't': float(tt.statistic), 'df': n - 1, 'p': float(tt.pvalue), 'diff': float(d.mean()), 'dz': dz,
                          'dzCi': [lo / np.sqrt(n), hi / np.sqrt(n)], 'dav': d.mean() / ((x.std(ddof=1) + y.std(ddof=1)) / 2)})
    for q, pa in zip(pairs, holm([q['p'] for q in pairs])): q['padj'] = pa
    r['pairs'] = pairs
    return r


def mixed(Y, g):
    """mixed ANOVA (between x within) on the complete N x k matrix Y with group labels g: the between term from scipy's one-way ANOVA on each
    subject's mean; the within terms by least-squares model comparison (type III, sum-to-zero coding); sphericity from the pooled covariance"""
    N, k = Y.shape; G = list(dict.fromkeys(g)); ng = np.array([sum(1 for x in g if x == h) for h in G]); gi = np.array([G.index(x) for x in g])
    m = Y.mean(1); fa = stats.f_oneway(*[m[gi == j] for j in range(len(G))])
    ss_a = k * sum(ng[j] * (m[gi == j].mean() - m.mean()) ** 2 for j in range(len(G))); ss_sa = k * sum(((m[gi == j] - m[gi == j].mean()) ** 2).sum() for j in range(len(G)))
    dfa, dfsa = len(G) - 1, N - len(G); Fa = (ss_a / dfa) / (ss_sa / dfsa)
    assert abs(Fa - fa.statistic) <= 1e-9 * Fa, (Fa, fa)
    # long rows and the design: a column per subject, time sum-to-zero (k - 1), group sum-to-zero x time sum-to-zero ((G - 1)(k - 1))
    y = Y.reshape(-1); subj = np.repeat(np.arange(N), k); tim = np.tile(np.arange(k), N)
    Xs = np.eye(N)[subj]
    tc = lambda t: np.array([1.0 if t == j else (-1.0 if t == k - 1 else 0.0) for j in range(k - 1)])
    gc = lambda h: np.array([1.0 if h == j else (-1.0 if h == len(G) - 1 else 0.0) for j in range(len(G) - 1)])
    Xt = np.array([tc(t) for t in tim]); Xi = np.array([np.kron(gc(gi[s]), tc(t)) for s, t in zip(subj, tim)])
    rss = lambda X: float(((y - X @ np.linalg.lstsq(X, y, rcond=None)[0]) ** 2).sum())
    full = rss(np.hstack([Xs, Xt, Xi])); ss_b = rss(np.hstack([Xs, Xi])) - full; ss_ab = rss(np.hstack([Xs, Xt])) - full; ss_e = full
    dfb, dfab, dfe = k - 1, (len(G) - 1) * (k - 1), (N - len(G)) * (k - 1)
    Fb, Fab = (ss_b / dfb) / (ss_e / dfe), (ss_ab / dfab) / (ss_e / dfe)
    # pooled within-group covariance on N - G degrees of freedom
    S = sum((Y[gi == j] - Y[gi == j].mean(0)).T @ (Y[gi == j] - Y[gi == j].mean(0)) for j in range(len(G))) / dfsa
    sp, lam = sphericity(S, dfsa); gg = sp['gg']; p = k - 1
    hf = min(1.0, ((N - len(G) + 1) * p * gg - 2) / (p * (N - len(G) - p * gg)))
    den = ss_sa + ss_e
    row = lambda ss, df, F, dfden, corr: dict({'ss': ss, 'df': [df, dfden], 'F': F, 'p': stats.f.sf(F, df, dfden), 'eta2p': ss / (ss + (ss_sa if not corr else ss_e)), 'eta2g': ss / (ss + den)},
                                              **({'pGG': stats.f.sf(F, df * gg, dfden * gg), 'pHF': stats.f.sf(F, df * hf, dfden * hf)} if corr else {}))
    r = {'N': N, 'k': k, 'groups': G, 'n': ng.tolist(), 'between': row(ss_a, dfa, Fa, dfsa, False), 'within': row(ss_b, dfb, Fb, dfe, True), 'inter': row(ss_ab, dfab, Fab, dfe, True),
         'ss': {'subjA': ss_sa, 'err': ss_e}, 'gg': gg, 'hf': hf, 'cells': [[float(Y[gi == j, t].mean()) for t in range(k)] for j in range(len(G))]}
    if 'W' in sp: r['mauchly'] = {'W': sp['W'], 'chi2': sp['chi2'], 'df': sp['df'], 'p': sp['p']}
    if len(set(ng)) == 1:   # balanced: the classic formulas give the same sums of squares
        M = Y.mean(); ssb2 = N * ((Y.mean(0) - M) ** 2).sum(); cm = np.array([Y[gi == j].mean(0) for j in range(len(G))])
        ssab2 = ng[0] * ((cm - cm.mean(1, keepdims=True) - Y.mean(0) + M) ** 2).sum()
        assert abs(ssb2 - ss_b) <= 1e-9 * ss_b and abs(ssab2 - ss_ab) <= 1e-9 * max(ss_ab, 1e-12), (ssb2, ss_b, ssab2, ss_ab)
    return r


def icc(Y):
    """Shrout and Fleiss's six intraclass correlations of the n x k matrix Y (targets x raters), with F tests and 95% intervals (McGraw and Wong 1996)"""
    n, k = Y.shape; M = Y.mean()
    ssr = k * ((Y.mean(1) - M) ** 2).sum(); ssc = n * ((Y.mean(0) - M) ** 2).sum(); sst = ((Y - M) ** 2).sum(); sse = sst - ssr - ssc
    msr, msc, mse, msw = ssr / (n - 1), ssc / (k - 1), sse / ((n - 1) * (k - 1)), (ssc + sse) / (n * (k - 1))
    long = pd.DataFrame([{'t': f't{i}', 'r': f'r{j}', 'y': Y[i, j]} for i in range(n) for j in range(k)])
    al = anova_lm(smf.ols('y ~ C(t) + C(r)', long).fit(), typ=2)
    assert abs(al.loc['C(t)', 'sum_sq'] - ssr) <= 1e-9 * ssr and abs(al.loc['Residual', 'sum_sq'] - sse) <= 1e-9 * sse
    a = 0.05; F1, F3 = msr / msw, msr / mse
    df1, df1w, df2 = n - 1, n * (k - 1), (n - 1) * (k - 1)
    F1L, F1U = F1 / stats.f.ppf(1 - a / 2, df1, df1w), F1 * stats.f.ppf(1 - a / 2, df1w, df1)
    F3L, F3U = F3 / stats.f.ppf(1 - a / 2, df1, df2), F3 * stats.f.ppf(1 - a / 2, df2, df1)
    i1 = (msr - msw) / (msr + (k - 1) * msw); i2 = (msr - mse) / (msr + (k - 1) * mse + k * (msc - mse) / n); i3 = (msr - mse) / (msr + (k - 1) * mse)
    A = k * i2 / (n * (1 - i2)); B = 1 + k * i2 * (n - 1) / (n * (1 - i2)); v = (A * msc + B * mse) ** 2 / ((A * msc) ** 2 / (k - 1) + (B * mse) ** 2 / df2)
    fc, fd = stats.f.ppf(1 - a / 2, n - 1, v), stats.f.ppf(1 - a / 2, v, n - 1)
    l2 = n * (msr - fc * mse) / (fc * (k * msc + (k * n - k - n) * mse) + n * msr); u2 = n * (fd * msr - mse) / (k * msc + (k * n - k - n) * mse + n * fd * msr)
    up = lambda r: r * k / (1 + r * (k - 1))
    return {'n': n, 'k': k, 'ms': {'rows': msr, 'cols': msc, 'err': mse, 'within': msw},
            'icc1': {'v': i1, 'F': F1, 'df': [df1, df1w], 'p': stats.f.sf(F1, df1, df1w), 'ci': [(F1L - 1) / (F1L + k - 1), (F1U - 1) / (F1U + k - 1)]},
            'icc2': {'v': i2, 'F': F3, 'df': [df1, df2], 'p': stats.f.sf(F3, df1, df2), 'ci': [l2, u2], 'v2': v},
            'icc3': {'v': i3, 'F': F3, 'df': [df1, df2], 'p': stats.f.sf(F3, df1, df2), 'ci': [(F3L - 1) / (F3L + k - 1), (F3U - 1) / (F3U + k - 1)]},
            'icc1k': {'v': (msr - msw) / msr, 'ci': [1 - 1 / F1L, 1 - 1 / F1U]},
            'icc2k': {'v': (msr - mse) / (msr + (msc - mse) / n), 'ci': [up(l2), up(u2)]},
            'icc3k': {'v': (msr - mse) / msr, 'ci': [1 - 1 / F3L, 1 - 1 / F3U]}}


def items(X, names):
    """Cronbach's alpha, alpha if each item is deleted, the corrected item-total correlation, the split-half (odd against even items) and Spearman-Brown"""
    alpha = lambda Z: Z.shape[1] / (Z.shape[1] - 1) * (1 - Z.var(0, ddof=1).sum() / Z.sum(1).var(ddof=1))
    k = X.shape[1]; odd, even = X[:, 0::2].sum(1), X[:, 1::2].sum(1); r = float(np.corrcoef(odd, even)[0, 1])
    return {'items': names, 'n': X.shape[0], 'alpha': alpha(X), 'ifDeleted': [alpha(np.delete(X, j, 1)) if k > 2 else None for j in range(k)],
            'itemRest': [float(np.corrcoef(X[:, j], X.sum(1) - X[:, j])[0, 1]) for j in range(k)], 'mean': X.mean(0).tolist(), 'sd': X.std(0, ddof=1).tolist(),
            'split': {'r': r, 'sb': 2 * r / (1 + r)}}


# ---------------- rmwide: one column per load (participant, low_load, medium_load, high_load) ----------------
n = 18; base = rng.normal(600, 60, n)
Y = np.column_stack([base + rng.normal(0, 14, n), base + 32 + rng.normal(0, 26, n), base + 74 + rng.normal(0, 52, n)]).round(0)
names = ['low_load', 'medium_load', 'high_load']
ref['rmwide'] = {'csv': csv(['participant'] + names, [[f'p{i + 1:02d}'] + [int(v) for v in Y[i]] for i in range(n)]), 'conds': names, 'rm': rm_oneway(Y, names)}

# ---------------- rmlong: one row per subject and sound ----------------
conds = ['silence', 'music', 'noise', 'speech']; n = 16; b = rng.normal(18, 3, n)
Y = np.column_stack([b + d + rng.normal(0, s, n) for d, s in zip([0, -1.6, -3.1, -2.4], [1.2, 1.6, 2.4, 2.0])]).round(1)
rows = [[f's{i + 1:02d}', conds[j], Y[i, j]] for i in range(n) for j in range(4)]
ref['rmlong'] = {'csv': csv(['subject', 'sound', 'recall'], rows), 'conds': conds, 'rm': rm_oneway(Y, conds)}

# ---------------- mixedlong: participant, group, time (words), score ----------------
times = ['pre', 'post', 'follow-up']; rows = []; Y = []; g = []
for gi, gname in enumerate(['control', 'training']):
    for i in range(10):
        b0 = rng.normal(50, 8); v = [round(float(b0 + j * 4.5 * gi + j * 0.8 + rng.normal(0, 3 + j)), 1) for j in range(3)]
        Y.append(v); g.append(gname); rows += [[f'{gname[0]}{i + 1:02d}', gname, times[j], v[j]] for j in range(3)]
ref['mixedlong'] = {'csv': csv(['participant', 'group', 'time', 'score'], rows), 'times': times, 'mixed': mixed(np.array(Y), g)}

# ---------------- mixedwide: student, method, pre, mid, post (unequal groups) ----------------
rows = []; Y = []; g = []
for gi, (gname, ng_) in enumerate([('lecture', 12), ('flipped', 9)]):
    for i in range(ng_):
        b0 = rng.normal(60, 9); v = [int(round(b0 + j * (2.5 + 3.5 * gi) + rng.normal(0, 4 + 1.5 * j))) for j in range(3)]
        Y.append(v); g.append(gname); rows.append([f'st{len(rows) + 1:02d}', gname] + v)
ref['mixedwide'] = {'csv': csv(['student', 'method', 'pre', 'mid', 'post'], rows), 'times': ['pre', 'mid', 'post'], 'mixed': mixed(np.array(Y, float), g)}

# ---------------- ratings: three raters, wide and long ----------------
n = 15; t = rng.normal(5, 1.4, n)
Y = np.column_stack([t + bias + rng.normal(0, 0.55, n) for bias in (0, 0.45, -0.2)]).round(1)
ref['ratings'] = {'csv': csv(['video', 'rater_a', 'rater_b', 'rater_c'], [[f'v{i + 1:02d}'] + Y[i].tolist() for i in range(n)]),
                  'csvLong': csv(['video', 'rater', 'rating'], [[f'v{i + 1:02d}', r, Y[i, j]] for i in range(n) for j, r in enumerate(['A', 'B', 'C'])]),
                  'raters': ['rater_a', 'rater_b', 'rater_c'], 'icc': icc(Y)}

# ---------------- scale: eight items in two subscales, one reverse-scored ----------------
n = 40; anx, dep = rng.normal(0, 1, n), rng.normal(0, 1, n)
lik = lambda z: np.clip(np.round(3 + 1.1 * z + rng.normal(0, 0.75, n)), 1, 5).astype(int)
cols = {'anx1': lik(anx), 'anx2': lik(anx), 'anx3': lik(anx), 'anx4': lik(anx), 'dep1': lik(dep), 'dep2_r': 6 - lik(dep), 'dep3': lik(dep), 'dep4': lik(dep)}
gender = ['f' if i % 2 else 'm' for i in range(n)]
names = list(cols); X = np.column_stack([cols[c] for c in names]).astype(float)
Xf = X.copy(); Xf[:, names.index('dep2_r')] = 6 - Xf[:, names.index('dep2_r')]
ref['scale'] = {'csv': csv(['respondent', 'gender'] + names, [[f'r{i + 1:02d}', gender[i]] + [int(v) for v in X[i]] for i in range(n)]),
                'anx': items(Xf[:, 0:4], names[0:4]), 'dep': items(Xf[:, 4:8], names[4:8]), 'all': items(Xf, names)}

# ---------------- prepost: two groups, pre and post ----------------
rows = []; D = []
for gname, eff in [('waitlist', 0.5), ('therapy', 6.0)]:
    for i in range(14):
        pre = rng.normal(30, 6); post = 0.7 * pre + 9 + eff + rng.normal(0, 3.5)
        rows.append([f'{gname[0]}{i + 1:02d}', gname, round(pre, 1), round(post, 1)]); D.append({'g': gname, 'pre': round(pre, 1), 'post': round(post, 1)})
df = pd.DataFrame(D); al = anova_lm(smf.ols('post ~ C(g) + pre', df).fit(), typ=2)
ch = {h: (df[df.g == h].post - df[df.g == h].pre).values for h in ['waitlist', 'therapy']}; wt = stats.ttest_ind(ch['waitlist'], ch['therapy'], equal_var=False)
ref['prepost'] = {'csv': csv(['id', 'group', 'pre', 'post'], rows), 'ancova': {'F': float(al.loc['C(g)', 'F']), 'p': float(al.loc['C(g)', 'PR(>F)']), 'df': [1, int(al.loc['Residual', 'df'])]},
                  'change': {'t': float(wt.statistic), 'p': float(wt.pvalue), 'means': [float(ch['waitlist'].mean()), float(ch['therapy'].mean())]}}

# ---------------- twogroups: Hedges' g with its interval ----------------
x = rng.normal(24, 5, 15).round(1); y = rng.normal(19, 5, 13).round(1)
n1, n2 = len(x), len(y); sp = np.sqrt(((n1 - 1) * x.var(ddof=1) + (n2 - 1) * y.var(ddof=1)) / (n1 + n2 - 2)); d = (x.mean() - y.mean()) / sp
mdf = n1 + n2 - 2; J = np.exp(scipy.special.gammaln(mdf / 2) - scipy.special.gammaln((mdf - 1) / 2)) / np.sqrt(mdf / 2)
tS = stats.ttest_ind(x, y).statistic; lo, hi = nc_ci(float(tS), mdf); sc = np.sqrt(1 / n1 + 1 / n2)
ref['twogroups'] = {'csv': csv(['group', 'score'], [['a', v] for v in x] + [['b', v] for v in y]), 'g': J * d, 'gCi': [J * lo * sc, J * hi * sc], 'd': d, 'J': J, 't': float(tS)}

# ---------------- weeks: repeated over a numbered time, two groups ----------------
rows = []; Y = []; g = []
for gname, sl in [('placebo', 0.2), ('drug', 1.3)]:
    for i in range(6):
        b0 = rng.normal(20, 3); v = [round(float(b0 + sl * j + rng.normal(0, 1.2)), 1) for j in range(3)]
        Y.append(v); g.append(gname); rows += [[f'{gname[0]}{i + 1}', gname, wk, v[j]] for j, wk in enumerate([0, 4, 8])]
ref['weeks'] = {'csv': csv(['participant', 'group', 'week', 'score'], rows), 'mixed': mixed(np.array(Y), g)}

# ---------------- the noncentral t itself, at a few points (the program's own nctCdf) ----------------
ref['nct'] = [{'t': t_, 'df': df_, 'nc': nc_, 'cdf': float(stats.nct.cdf(t_, df_, nc_))} for t_, df_, nc_ in
              [(2.1, 9, 1.0), (-1.5, 4, 0.5), (0.0, 30, -2.0), (5.5, 17, 4.0), (3.0, 2, 6.0), (-4.0, 25, -3.5), (12.0, 40, 10.0), (1.0, 1, 0.3)]]
ref['fppf'] = [{'q': q_, 'd1': a_, 'd2': b_, 'x': float(stats.f.ppf(q_, a_, b_))} for q_, a_, b_ in [(0.975, 14, 28), (0.975, 28, 14), (0.975, 14, 3.7), (0.025, 2, 30), (0.5, 1, 1)]]

with open(os.path.join(out, 'ref-psych.json'), 'w') as fh:
    json.dump(ref, fh, indent=1, default=lambda o: o.item() if hasattr(o, 'item') else o)
print('ref-psych.json written:', ', '.join(k for k in ref if k not in ('about', 'software')))
