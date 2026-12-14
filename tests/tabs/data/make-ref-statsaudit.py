"""Reference values for the audit of the Data tab's statistics at the edges (statsaudit, 2026-12-09). Made-up data only.

The editor's STATS block and the workspace's own statistics were already checked against SciPy on ordinary data (dev/stats-ref/make-refs.py and
the other make-ref-*.py here). This file adds the edges: n = 2, ties, missing values, unequal sizes, huge and tiny numbers, constant groups, all
values equal, zero cells, studies with intervals of width 0, perfect fits. It writes ref-statsaudit.json with three parts:
- cases: the call (a STATS function, or a workspace function through the dev hook), its arguments, and the numbers it must give.
- undefined: data on which a test is not defined, and the reason the result must give instead of a p value (no number is invented for them).
- ui: the made-up tables of check-statsaudit.js (as CSV text) and what the editor and the workspace must show on them.

Run with the reference Python (SciPy 1.18.1, NumPy 2.5.5, statsmodels 0.15.0), outside any sandbox:
  ~/.local/share/refstats-venv/bin/python -I make-ref-statsaudit.py <folder of this file>

Routes, said plainly (none of them is the tab's code):
- t tests: scipy.stats.ttest_ind (equal_var True / False), ttest_rel, ttest_1samp, with .confidence_interval(0.95); missing values left out first.
  Values near 1e8 or 1e12 with small differences: SciPy's float route loses the 7th digit there (its mean of 1e8 + 0.11 ... is 1.6e-8 off), so
  the reference is exact rational arithmetic (fractions.Fraction on the doubles as stored): the means, variances, t and Welch's df exactly, the
  p from scipy.stats.t.sf of that t. SciPy's own value is kept beside it as 'scipy' for the record.
- Mann-Whitney: scipy.stats.mannwhitneyu, method 'exact' without ties (both n below 50, the editor's rule), else 'asymptotic' with the
  continuity correction. Wilcoxon signed-rank: scipy.stats.wilcoxon on the differences rounded to 12 significant digits (as the editor rounds
  them), zero_method 'wilcox', method 'exact' without ties or zeros (n below 50), else 'asymptotic' with correction; W+ = the sum of the
  positive ranks (scipy.stats.rankdata).
- One-way ANOVA: scipy.stats.f_oneway; Welch's ANOVA: f_oneway(equal_var=False); Tukey and Games-Howell: scipy.stats.tukey_hsd (equal_var
  True / False) with .confidence_interval(0.95); Kruskal-Wallis: scipy.stats.kruskal; Dunn: z = (mean rank i - mean rank j) /
  sqrt(S2 (1/n_i + 1/n_j)), S2 = N(N+1)/12 - sum(t^3 - t) / (12 (N - 1)), p = 2 norm.sf(|z|) (Dunn 1964; SciPy has none).
- Correlations and the line: scipy.stats.pearsonr (with its Fisher-z interval), spearmanr, linregress.
- Corrections: statsmodels.stats.multitest.multipletests ('holm', 'bonferroni', 'fdr_bh').
- Shapiro-Wilk: scipy.stats.shapiro; Brown-Forsythe: scipy.stats.levene(center='median'); Friedman: scipy.stats.friedmanchisquare.
- Hedges' g: (mean A - mean B) / pooled SD times J = Gamma(m/2) / (sqrt(m/2) Gamma((m-1)/2)), m = nA + nB - 2 (Hedges 1981), scipy.special.gammaln.
- Chi-square: scipy.stats.chi2_contingency(correction=False) and contingency.association(method='cramer'); Fisher: scipy.stats.fisher_exact;
  odds ratio: contingency.odds_ratio(kind='sample') (Woolf's interval); relative risk: contingency.relative_risk (Katz's interval).
- Meta-analysis: the inverse-variance (common) estimate and DerSimonian-Laird random effects in NumPy by their definitions: tau^2 =
  max(0, (Q - df) / (sum w - sum w^2 / sum w)) (DerSimonian & Laird 1986), I^2 = max(0, (Q - df) / Q) (Higgins & Thompson 2002). Where tau^2 > 0
  the script asserts equality with statsmodels' combine_effects(method_re='dl'); where Q < df statsmodels keeps a negative tau^2 and an I^2 of
  -inf (no truncation), which the definitions above do not, so it is not used there.
- Cronbach's alpha: k / (k - 1) (1 - sum of the items' variances / variance of the totals), ddof 1, in NumPy (SciPy has none).
- Log-rank: statsmodels.duration.survfunc.survdiff; Kaplan-Meier: scipy.stats.ecdf on CensoredData.
- Michaelis-Menten and the four-parameter logistic: scipy.optimize.curve_fit (tolerances 1e-15) for the estimates; the standard errors from
  the analytic Jacobian at that optimum, s^2 (J'J)^-1 with s^2 = SS / (n - p) (what curve_fit's covariance approximates by differences).
- Two-way ANOVA, ANCOVA, regression: statsmodels ols with sum-to-zero coding and anova_lm (typ 2 / 3).
- Binomial test, Poisson interval, rate ratio: scipy.stats.binomtest, chi2.ppf, statsmodels test_poisson_2indep('exact-cond') /
  confint_poisson_2indep('wald-log').
- Undefined: R's t.test stops with "data are essentially constant" when the standard error is at or below 10 machine epsilons times |mean|
  (R 4.x, stats/R/t.test.R); the editor follows that rule for every t test and the F tests, and gives a reason for rank tests on all-equal
  values and correlations on a column without spread. SciPy gives inf, 0 or NaN there (its value is kept as 'scipy' for the record).
"""
import json
import math
import os
import platform
import sys
import warnings
from fractions import Fraction as Fr

import numpy as np
import scipy
import statsmodels
from scipy import stats as st
from scipy.optimize import curve_fit
from scipy.special import gammaln

warnings.simplefilter('ignore')
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'


def f(v):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    if math.isnan(v):
        return 'nan'
    if math.isinf(v):
        return 'inf' if v > 0 else '-inf'
    return v


def clean(o):
    if isinstance(o, float) and math.isnan(o):
        return None
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items()}
    return o


CASES, UNDEF = [], []


def case(id_, fn, args, want, src, tol=1e-9):
    CASES.append({'id': id_, 'fn': fn, 'args': args, 'want': want, 'src': src, 'tol': tol})


def undef(id_, fn, args, why, scipy_says, src):
    UNDEF.append({'id': id_, 'fn': fn, 'args': args, 'why': why, 'scipy': scipy_says, 'src': src})


def drop(a):
    return [v for v in a if v is not None and not (isinstance(v, float) and math.isnan(v))]


def ci_of(r):
    try:
        c = r.confidence_interval(0.95)
        return [f(c.low), f(c.high)]
    except Exception:
        return None


# ---------- two groups ----------
two = [
    ('n 2 and 2', [1.2, 3.4], [2.2, 5.1]),
    ('n 2 and 10', [4.1, 4.9], [3.0, 3.3, 2.8, 3.9, 3.1, 2.5, 3.6, 3.2, 2.9, 3.4]),
    ('n 15 and 3', [10.2, 11.5, 9.8, 10.9, 12.1, 10.4, 11.0, 9.5, 10.7, 11.8, 10.1, 9.9, 11.3, 10.6, 10.8], [13.1, 12.4, 14.0]),
    ('tiny numbers (1e-12)', [1.1e-12, 1.5e-12, 1.3e-12, 1.2e-12], [2.1e-12, 1.9e-12, 2.4e-12]),
    ('millions, both signs', [-1e6, 2e6, 5e5, -3e5], [4e6, 3.5e6, 6e6]),
    ('one group constant', [5, 5, 5, 5], [1, 2, 3, 4.5]),
    ('ties', [1, 2, 2, 3, 3, 3], [2, 3, 3, 4, 4, 5, 5]),
    ('missing values', [0.5, None, 0.7, 0.6, None], [0.9, 1.1, None, 1.0]),
]
for name, x0, y0 in two:
    x, y = drop(x0), drop(y0)
    for key, eq in [('student', True), ('welch', False)]:
        r = st.ttest_ind(x, y, equal_var=eq)
        case(name + ': ' + key, 'STATS.' + key, [x0, y0], {'stat': f(r.statistic), 'df': f(r.df), 'p': f(r.pvalue), 'ci': ci_of(r), 'diff': f(np.mean(x) - np.mean(y))},
             'scipy.stats.ttest_ind(equal_var=%s)' % eq)
    ties = len(set(x + y)) < len(x + y)
    meth = 'asymptotic' if ties else 'exact'
    r = st.mannwhitneyu(x, y, method=meth)
    case(name + ': Mann-Whitney', 'STATS.mannWhitney', [x0, y0], {'stat': f(r.statistic), 'p': f(r.pvalue), 'method': 'normal' if ties else 'exact'}, 'scipy.stats.mannwhitneyu(method=%r)' % meth)


def exact_two(x, y):
    X, Y = [Fr(v) for v in x], [Fr(v) for v in y]
    n1, n2 = len(X), len(Y)
    mx, my = sum(X) / n1, sum(Y) / n2
    vx = sum((v - mx) ** 2 for v in X) / (n1 - 1)
    vy = sum((v - my) ** 2 for v in Y) / (n2 - 1)
    sp = ((n1 - 1) * vx + (n2 - 1) * vy) / (n1 + n2 - 2)
    ts = float(mx - my) / math.sqrt(float(sp * (Fr(1, n1) + Fr(1, n2))))
    a, b = vx / n1, vy / n2
    tw = float(mx - my) / math.sqrt(float(a + b))
    dfw = float((a + b) ** 2 / (a ** 2 / (n1 - 1) + b ** 2 / (n2 - 1)))
    return float(mx - my), ts, n1 + n2 - 2, tw, dfw


for name, x, y in [('values near 1e8, differences of 0.1', [1e8 + 0.11, 1e8 + 0.17, 1e8 + 0.13, 1e8 + 0.19], [1e8 + 0.21, 1e8 + 0.26, 1e8 + 0.24, 1e8 + 0.29, 1e8 + 0.23]),
                   ('values near 1e12, differences of 1', [1e12 + 1, 1e12 + 3, 1e12 + 2], [1e12 + 5, 1e12 + 4, 1e12 + 7])]:
    d, ts, dfs, tw, dfw = exact_two(x, y)
    rs, rw = st.ttest_ind(x, y), st.ttest_ind(x, y, equal_var=False)
    case(name + ': student', 'STATS.student', [x, y], {'stat': ts, 'df': dfs, 'p': f(2 * st.t.sf(abs(ts), dfs)), 'diff': d},
         'exact rational arithmetic (fractions) on the stored doubles, p = 2 scipy.stats.t.sf(|t|, df); SciPy ttest_ind gives t = %r' % float(rs.statistic), tol=5e-8)
    case(name + ': welch', 'STATS.welch', [x, y], {'stat': tw, 'df': dfw, 'p': f(2 * st.t.sf(abs(tw), dfw)), 'diff': d},
         'exact rational arithmetic (fractions) on the stored doubles, p = 2 scipy.stats.t.sf(|t|, df); SciPy ttest_ind gives t = %r' % float(rw.statistic), tol=5e-8)

# paired and Wilcoxon
pa = [
    ('2 pairs', [1.0, 2.0], [1.5, 2.9]),
    ('a zero difference', [1.0, 2.0, 3.0, 4.0, 5.0], [1.0, 2.5, 2.0, 5.5, 3.5]),
    ('tied differences', [1, 2, 3, 4, 5, 6], [2, 3, 4, 6, 7, 8]),
    ('missing values (pairs with a blank left out)', [1.0, None, 3.0, 4.0, 5.5], [1.2, 2.0, None, 4.4, 5.0]),
]
for name, x0, y0 in pa:
    X = np.array([np.nan if v is None else v for v in x0], float); Y = np.array([np.nan if v is None else v for v in y0], float)
    m = ~(np.isnan(X) | np.isnan(Y)); X, Y = X[m], Y[m]
    r = st.ttest_rel(X, Y)
    case(name + ': paired', 'STATS.paired', [x0, y0], {'stat': f(r.statistic), 'df': f(r.df), 'p': f(r.pvalue), 'ci': ci_of(r)}, 'scipy.stats.ttest_rel')
    d = np.array([float('%.12g' % v) for v in X - Y]); nz = d[d != 0]
    ties = len(set(np.abs(nz))) < len(nz); zeros = int((d == 0).sum())
    meth = 'exact' if not ties and not zeros and len(nz) < 50 else 'asymptotic'
    r = st.wilcoxon(d, method=meth, correction=(meth == 'asymptotic'), zero_method='wilcox')
    rk = st.rankdata(np.abs(nz))
    case(name + ': Wilcoxon', 'STATS.wilcoxon', [x0, y0], {'stat': f(rk[nz > 0].sum()), 'p': f(r.pvalue), 'zeros': zeros}, 'scipy.stats.wilcoxon(method=%r, zero_method="wilcox")' % meth)

# one group against a value
for name, x0, mu in [('2 values', [1.2, 1.9], 1.0), ('values near 1e10', [1e10 + 1, 1e10 + 2, 1e10 + 4], 1e10), ('missing values', [1.0, None, 2.0, 2.5], 0.0)]:
    x = drop(x0)
    if name.startswith('values near'):
        X = [Fr(v) for v in x]; mx = sum(X) / len(X); v = sum((a - mx) ** 2 for a in X) / (len(X) - 1)
        t = float(mx - Fr(mu)) / math.sqrt(float(v / len(X)))
        case('one sample, ' + name, 'STATS.oneSample', [x0, mu], {'stat': t, 'df': len(x) - 1, 'p': f(2 * st.t.sf(abs(t), len(x) - 1))}, 'exact rational arithmetic, p = 2 scipy.stats.t.sf(|t|, n - 1)', tol=5e-8)
    else:
        r = st.ttest_1samp(x, mu)
        case('one sample, ' + name, 'STATS.oneSample', [x0, mu], {'stat': f(r.statistic), 'df': f(r.df), 'p': f(r.pvalue), 'ci': ci_of(r)}, 'scipy.stats.ttest_1samp')

# ---------- several groups ----------


def dunn(groups):
    allv = np.concatenate([np.array(g, float) for g in groups]); N = len(allv); r = st.rankdata(allv); _, c = np.unique(allv, return_counts=True)
    S2 = N * (N + 1) / 12 - ((c ** 3 - c).sum()) / (12 * (N - 1)); mr, at = [], 0
    for g in groups:
        mr.append(r[at:at + len(g)].mean()); at += len(g)
    return [{'a': i, 'b': j, 'stat': f((mr[i] - mr[j]) / np.sqrt(S2 * (1 / len(groups[i]) + 1 / len(groups[j])))),
             'p': f(min(1.0, 2 * st.norm.sf(abs((mr[i] - mr[j]) / np.sqrt(S2 * (1 / len(groups[i]) + 1 / len(groups[j]))))))) }
            for i in range(len(groups)) for j in range(i + 1, len(groups))]


ks = [
    ('three groups of 2', [[1.1, 1.9], [2.5, 3.0], [5.2, 4.6]]),
    ('sizes 2, 8 and 3', [[10.1, 9.8], [11.2, 10.9, 11.5, 10.4, 11.8, 10.2, 11.1, 10.7], [12.4, 12.9, 13.1]]),
    ('ties (scores)', [[1, 1, 2, 2, 3], [2, 2, 3, 3, 3, 4], [3, 4, 4, 5]]),
    ('values near 1e9', [[1e9 + 1, 1e9 + 2, 1e9 + 3], [1e9 + 2, 1e9 + 3, 1e9 + 5], [1e9 + 4, 1e9 + 6, 1e9 + 5]]),
    ('tiny numbers (1e-9)', [[1e-9, 2e-9, 1.5e-9], [3e-9, 2.5e-9, 3.5e-9], [1.2e-9, 1.8e-9, 1.1e-9]]),
    ('one group constant', [[5, 5, 5], [1, 2, 3], [2, 4, 6]]),
    ('equal means', [[1, 2, 3], [3, 2, 1], [2, 1, 3]]),
    ('missing values', [[1.0, None, 2.0, 3.0], [2.5, 3.5, None, 4.5], [5.0, 6.0, 7.0]]),
]
def exact_f(G):   # one-way ANOVA's F and Welch's F with its df, in exact rational arithmetic on the stored doubles (both are rational in the data)
    G = [[Fr(v) for v in g] for g in G]; k = len(G); N = sum(len(g) for g in G); m = [sum(g) / len(g) for g in G]; gm = sum(sum(g) for g in G) / N
    ssb = sum(len(g) * (mi - gm) ** 2 for g, mi in zip(G, m)); ssw = sum(sum((v - mi) ** 2 for v in g) for g, mi in zip(G, m))
    F = (ssb / (k - 1)) / (ssw / (N - k))
    var = [sum((v - mi) ** 2 for v in g) / (len(g) - 1) for g, mi in zip(G, m)]; w = [len(g) / vi for g, vi in zip(G, var)]; W = sum(w); mw = sum(wi * mi for wi, mi in zip(w, m)) / W
    A = sum(wi * (mi - mw) ** 2 for wi, mi in zip(w, m)); B = sum((1 - wi / W) ** 2 / (len(g) - 1) for wi, g in zip(w, G))
    Fw = (A / (k - 1)) / (1 + Fr(2 * (k - 2), k * k - 1) * B); dfw = Fr(k * k - 1) / (3 * B)
    return float(F), k - 1, N - k, float(Fw), float(dfw)


for name, G0 in ks:
    G = [drop(g) for g in G0]
    if name == 'values near 1e9':   # SciPy's float route loses digits there; the exact F is the reference (SciPy's kept in src)
        F, d1, d2, Fw, dfw = exact_f(G)
        case(name + ': ANOVA', 'STATS.anova', [G0], {'stat': F, 'p': f(st.f.sf(F, d1, d2))}, 'exact rational arithmetic, p = scipy.stats.f.sf; SciPy f_oneway gives F = %r' % float(st.f_oneway(*G).statistic), tol=1e-12)
        case(name + ": Welch's ANOVA", 'STATS.welchAnova', [G0], {'stat': Fw, 'df': [d1, dfw], 'p': f(st.f.sf(Fw, d1, dfw))}, 'exact rational arithmetic, p = scipy.stats.f.sf; SciPy f_oneway(equal_var=False) gives F = %r' % float(st.f_oneway(*G, equal_var=False).statistic), tol=1e-12)
    else:
        r = st.f_oneway(*G); case(name + ': ANOVA', 'STATS.anova', [G0], {'stat': f(r.statistic), 'p': f(r.pvalue)}, 'scipy.stats.f_oneway')
    r = st.kruskal(*G); case(name + ': Kruskal-Wallis', 'STATS.kruskal', [G0], {'stat': f(r.statistic), 'p': f(r.pvalue)}, 'scipy.stats.kruskal')
    case(name + ': Dunn', 'STATS.dunn', [G0], {'pairs': dunn(G)}, "Dunn's z by its definition (ranks from scipy.stats.rankdata)")
    r = st.tukey_hsd(*G); c = r.confidence_interval(0.95)
    case(name + ': Tukey', 'STATS.tukey', [G0, False], {'pairs': [{'diff': f(r.statistic[i, j]), 'p': f(r.pvalue[i, j]), 'ci': [f(c.low[i, j]), f(c.high[i, j])]}
                                                                 for i in range(len(G)) for j in range(i + 1, len(G))]}, 'scipy.stats.tukey_hsd', tol=1e-7)
    if name not in ('one group constant', 'values near 1e9'):
        r = st.f_oneway(*G, equal_var=False); case(name + ": Welch's ANOVA", 'STATS.welchAnova', [G0], {'stat': f(r.statistic), 'p': f(r.pvalue)}, 'scipy.stats.f_oneway(equal_var=False)')
    if min(len(g) for g in G) >= 3:
        r = st.tukey_hsd(*G, equal_var=False); c = r.confidence_interval(0.95)
        case(name + ': Games-Howell', 'STATS.tukey', [G0, True], {'pairs': [{'diff': f(r.statistic[i, j]), 'p': f(r.pvalue[i, j]), 'ci': [f(c.low[i, j]), f(c.high[i, j])]}
                                                                          for i in range(len(G)) for j in range(i + 1, len(G))]}, 'scipy.stats.tukey_hsd(equal_var=False)', tol=1e-7)

# ---------- two numbers per row ----------
cs = [
    ('3 points', [1.0, 2.0, 3.5], [2.1, 2.9, 4.4]),
    ('a perfect line', [1, 2, 3, 4, 5], [2, 4, 6, 8, 10]),
    ('a perfect falling line', [1, 2, 3, 4], [8, 6, 4, 2]),
    ('ties', [1, 1, 2, 2, 3, 3, 4], [2, 1, 2, 3, 3, 5, 4]),
    ('x near 1e9, y near 1e-9', [1e9 + 1, 1e9 + 2, 1e9 + 3, 1e9 + 5, 1e9 + 4], [2e-9, 4.1e-9, 5.9e-9, 10.2e-9, 7.8e-9]),
    ('missing values', [1.0, 2.0, None, 4.0, 5.0, 6.0], [1.5, None, 3.1, 3.9, 5.5, 5.8]),
]
for name, x0, y0 in cs:
    keep = [a is not None and b is not None for a, b in zip(x0, y0)]
    x = [a for a, k in zip(x0, keep) if k]; y = [b for b, k in zip(y0, keep) if k]
    r = st.pearsonr(x, y); case(name + ': Pearson', 'STATS.pearson', [x0, y0], {'stat': f(r.statistic), 'p': f(r.pvalue), 'ci': ci_of(r)}, 'scipy.stats.pearsonr')
    r = st.spearmanr(x, y); case(name + ': Spearman', 'STATS.spearman', [x0, y0], {'stat': f(r.statistic), 'p': f(r.pvalue)}, 'scipy.stats.spearmanr')
    r = st.linregress(x, y)
    case(name + ': line', 'STATS.linreg', [x0, y0], {'slope': f(r.slope), 'intercept': f(r.intercept), 'r': f(r.rvalue), 'p': f(r.pvalue), 'seSlope': f(r.stderr), 'seIntercept': f(r.intercept_stderr)},
         'scipy.stats.linregress', tol=1e-8)

# ---------- corrections ----------
from statsmodels.stats.multitest import multipletests  # noqa: E402
for i, p in enumerate([[0.01, 0.01, 0.03], [1.0, 1.0], [0.0, 0.5], [0.04, 0.02, 0.03, 0.01, 0.05], [0.2]]):
    for how, sm in [('holm', 'holm'), ('bonferroni', 'bonferroni'), ('bh', 'fdr_bh')]:
        case('corrections %d: %s' % (i + 1, how), 'STATS.adjust', [p, how], {'all': [f(v) for v in multipletests(p, method=sm)[1]]}, 'statsmodels multipletests(method=%r)' % sm, tol=1e-12)

# ---------- the workspace's own: Shapiro-Wilk, Brown-Forsythe, Friedman, Hedges' g, counts ----------
rng = np.random.default_rng(20261209)
for name, x in [('n 3', [1.0, 2.0, 3.0]), ('n 3, skewed', [1.0, 1.1, 5.0]), ('n 4 with a tie', [1.0, 1.0, 2.0, 3.0]), ('n 5 with a tie', [2.1, 2.2, 2.2, 2.9, 4.0]),
                ('n 7, an outlier', [1, 2, 2, 2, 3, 3, 9.5]), ('n 11', [float(v) for v in np.round(rng.normal(0, 1, 11), 2)]), ('n 12, exponential', [float(v) for v in np.round(rng.exponential(1, 12), 2)]),
                ('values near 1e9', [1e9 + v for v in [1.0, 2.5, 2.0, 4.0, 3.1, 2.2]]), ('tiny numbers', [v * 1e-10 for v in [1.0, 2.5, 2.0, 4.0, 3.1, 2.2]]),
                ('nine equal and one other', [5, 5, 5, 5, 5, 5, 5, 5, 5, 6]), ('n 100', [float(v) for v in np.round(rng.normal(5, 2, 100), 3)])]:
    r = st.shapiro(x); case('Shapiro-Wilk, ' + name, 'ws.shapiroWilk', [x], {'W': f(r.statistic), 'p': f(r.pvalue)}, 'scipy.stats.shapiro', tol=1e-8)
for name, G in [('two groups', [[1, 2, 3], [2, 4, 9]]), ('a constant group', [[5, 5, 5], [1, 2, 4]]), ('groups of 2', [[1, 2], [3, 7], [1, 1.5]]), ('ties', [[1, 1, 2, 2], [1, 3, 3, 5], [2, 2, 2, 8]])]:
    r = st.levene(*G, center='median')
    if name == 'groups of 2':   # the distances from the median are equal within each group of 2: the F test divides by 0 (SciPy: F = inf, p = 0); not shown
        case('Brown-Forsythe, ' + name, 'ws.brownForsythe', [G], 'absent', "not shown: scipy.stats.levene(center='median') gives F = %s, p = %s (no spread within the groups)" % (f(r.statistic), f(r.pvalue)))
        continue
    case('Brown-Forsythe, ' + name, 'ws.brownForsythe', [G], {'stat': f(r.statistic), 'p': f(r.pvalue)}, "scipy.stats.levene(center='median')")
for name, B in [('2 units', [[1, 2, 3], [2, 1, 3]]), ('ties within units', [[1, 1, 2], [2, 3, 3], [1, 2, 2], [5, 5, 5.5], [3, 1, 2]]), ('4 conditions', [[1, 2, 3, 4], [2, 1, 4, 3], [1, 3, 2, 4], [1, 2, 4, 3]])]:
    r = st.friedmanchisquare(*[list(c) for c in zip(*B)]); case('Friedman, ' + name, 'ws.friedman', [B], {'stat': f(r.statistic), 'p': f(r.pvalue)}, 'scipy.stats.friedmanchisquare')
for name, x, y in [('n 2 and 2', [1.0, 2.0], [2.5, 4.0]), ('n 8 and 3', [1, 2, 3, 4, 5, 6, 7, 8.5], [3, 5, 4.2]), ('values near 1e9', [1e9 + 1, 1e9 + 2, 1e9 + 4], [1e9 + 3, 1e9 + 5, 1e9 + 6])]:
    n1, n2 = len(x), len(y); m = n1 + n2 - 2
    if name == 'values near 1e9':   # exact means and SDs: the float route loses digits there
        X, Y = [Fr(v) for v in x], [Fr(v) for v in y]; mx, my = sum(X) / n1, sum(Y) / n2
        sp = math.sqrt(float(((n1 - 1) * sum((v - mx) ** 2 for v in X) / (n1 - 1) + (n2 - 1) * sum((v - my) ** 2 for v in Y) / (n2 - 1)) / m)); dm = float(mx - my)
    else:
        sp = np.sqrt(((n1 - 1) * np.var(x, ddof=1) + (n2 - 1) * np.var(y, ddof=1)) / m); dm = np.mean(x) - np.mean(y)
    J = np.exp(gammaln(m / 2) - gammaln((m - 1) / 2)) / np.sqrt(m / 2)
    case("Hedges' g, " + name, 'ws.hedgesG', [x, y], {'value': f(J * dm / sp)}, "Hedges' g by its definition (Hedges 1981), scipy.special.gammaln", tol=1e-8)
from scipy.stats import contingency  # noqa: E402
for name, t in [('2 x 2', [[3, 7], [8, 2]]), ('2 x 2 with a zero cell', [[0, 10], [6, 4]]), ('2 x 3', [[5, 3, 2], [1, 6, 8]]), ('3 x 2, small expected counts', [[1, 2], [0, 3], [4, 1]]), ('2 x 2, large counts', [[1200, 800], [1100, 950]])]:
    r = st.chi2_contingency(t, correction=False)
    case('chi-square, ' + name, 'ws.chiSquare', [t], {'stat': f(r.statistic), 'p': f(r.pvalue), 'df': r.dof, 'V': f(contingency.association(np.array(t), method='cramer', correction=False)),
                                                    'low': int((r.expected_freq < 5).sum())}, 'scipy.stats.chi2_contingency(correction=False), contingency.association')
    if len(t) == 2 and len(t[0]) == 2:
        r = st.fisher_exact(t); case('Fisher, ' + name, 'ws.fisher2', [t], {'p': f(r.pvalue), 'or': f(r.statistic)}, 'scipy.stats.fisher_exact')
# the 2 x 2 table read as control (first row) and exposed: the odds ratio and the relative risk are left out where a count is 0
for name, t in [('no zero cell', [[12, 18], [20, 10]]), ('no event among the controls', [[0, 15], [6, 9]])]:
    ev, c0, c1 = 0, t[0], t[1]
    T2 = np.array([[c1[0], c1[1]], [c0[0], c0[1]]])
    want = {'fisher': {'p': f(st.fisher_exact(T2).pvalue)}, 'risk': [c0[0] / sum(c0), c1[0] / sum(c1)]}
    if (T2 > 0).all():
        o = contingency.odds_ratio(T2, kind='sample'); oc = o.confidence_interval(0.95)
        rr = contingency.relative_risk(c1[0], sum(c1), c0[0], sum(c0)); rc = rr.confidence_interval(0.95)
        want['or'] = {'v': f(o.statistic), 'ci': [f(oc.low), f(oc.high)]}; want['rr'] = {'v': f(rr.relative_risk), 'ci': [f(rc.low), f(rc.high)]}
    else:
        want['or'] = 'absent'; want['rr'] = 'absent'
    case('2 x 2 ratios, ' + name, 'ws.xt2', [t, ev], want, 'scipy.stats.contingency.odds_ratio(kind="sample"), relative_risk, fisher_exact')

# ---------- meta-analysis (DerSimonian-Laird), through the workspace's metaOf on a made-up table ----------
from statsmodels.stats.meta_analysis import combine_effects  # noqa: E402


def dl(y, se):
    y, se = np.array(y, float), np.array(se, float); w = 1 / se ** 2; sw = w.sum(); fe = (w * y).sum() / sw
    Q = (w * (y - fe) ** 2).sum(); df = len(y) - 1; tau2 = max(0.0, (Q - df) / (sw - (w ** 2).sum() / sw)); I2 = max(0.0, (Q - df) / Q) if Q > 0 else 0.0
    wr = 1 / (se ** 2 + tau2); swr = wr.sum(); re = (wr * y).sum() / swr
    out = {'fixed': {'y': f(fe), 'se': f(math.sqrt(1 / sw))}, 'random': {'y': f(re), 'se': f(math.sqrt(1 / swr))}, 'Q': f(Q), 'df': df, 'p': f(st.chi2.sf(Q, df)), 'I2': f(I2), 'tau2': f(tau2)}
    if tau2 > 0:
        r = combine_effects(y, se ** 2, method_re='dl')
        assert abs(r.tau2 - tau2) < 1e-12 and abs(r.mean_effect_re - re) < 1e-12 and abs(r.q - Q) < 1e-9, 'DL route disagrees with statsmodels'
    return out


def csv(head, cols):
    out = [','.join(head)]
    for i in range(len(cols[0])):
        out.append(','.join('' if c[i] is None else (repr(float(c[i])) if isinstance(c[i], float) else str(c[i])) for c in cols))
    return '\n'.join(out) + '\n'


z95 = float(st.norm.ppf(0.975))
FOREST_LEFT = None
for name, rows, ratio in [
        ('three studies', [('Study A', 0.2, 0.1), ('Study B', 0.5, 0.15), ('Study C', 0.35, 0.12)], False),
        ('four studies, heterogeneous', [('Study A', -0.5, 0.1), ('Study B', 0.1, 0.12), ('Study C', 0.9, 0.1), ('Study D', 1.4, 0.2)], False),
        ('three equal estimates (Q = 0: tau2 and I2 kept at 0)', [('Study A', 0.3, 0.1), ('Study B', 0.3, 0.2), ('Study C', 0.3, 0.15)], False),
        ('hazard ratios', [('Trial 1', 0.8, 0.12), ('Trial 2', 0.65, 0.2), ('Trial 3', 0.95, 0.09), ('Trial 4', 0.7, 0.25)], True),
        ('a study with an interval of width 0 (left out)', [('Study A', 0.2, 0.1), ('Study B', 0.5, 0.15), ('Study C', 0.4, 0.0), ('Study D', 0.35, 0.12)], False)]:
    est, lo, hi = [], [], []
    for _, e, s in rows:   # the interval written to 6 decimals, the standard error read back from that written interval (as the tab does)
        if ratio:
            L = math.log(e); est.append(e); lo.append(round(math.exp(L - z95 * s), 6)); hi.append(round(math.exp(L + z95 * s), 6))
        else:
            est.append(e); lo.append(round(e - z95 * s, 6)); hi.append(round(e + z95 * s, 6))
    use = [i for i in range(len(rows)) if hi[i] > lo[i]]
    g = (lambda v: math.log(v)) if ratio else (lambda v: v)
    y = [g(est[i]) for i in use]; se = [(g(hi[i]) - g(lo[i])) / (2 * z95) for i in use]
    want = dl(y, se); want['k'] = len(use); want['ratio'] = ratio
    table = csv(['study', 'hr' if ratio else 'estimate', 'lower', 'upper'], [[r[0] for r in rows], est, lo, hi])
    if len(use) < len(rows):
        FOREST_LEFT = table
    case('meta-analysis, ' + name, 'ws.metaOf', [table], want,
         'inverse variance and DerSimonian-Laird by their definitions (NumPy; statsmodels combine_effects asserted equal where tau2 > 0)', tol=1e-10)

# Cronbach's alpha on a made-up table (rows with a blank left out; an item that never varies still counts)
for name, items in [('4 items', [[3, 4, 3, 5, 2, 4], [2, 4, 3, 5, 3, 4], [3, 5, 4, 4, 2, 5], [2, 3, 3, 5, 2, 4]]),
                    ('a blank and a constant item', [[3, 4, None, 5, 2, 4, 3], [2, 4, 3, 5, 3, 4, 2], [3, 3, 3, 3, 3, 3, 3]])]:
    M = np.array([[np.nan if v is None else v for v in c] for c in items], float).T; M = M[~np.isnan(M).any(axis=1)]; k = M.shape[1]
    a = k / (k - 1) * (1 - M.var(axis=0, ddof=1).sum() / M.sum(axis=1).var(ddof=1))
    case("Cronbach's alpha, " + name, 'ws.cronbach', [csv(['q%d' % (j + 1) for j in range(len(items))], items), ['q%d' % (j + 1) for j in range(len(items))]], {'alpha': f(a), 'n': int(M.shape[0]), 'k': k}, "Cronbach's alpha by its definition (NumPy, ddof 1)", tol=1e-12)

# ---------- survival ----------
from statsmodels.duration.survfunc import survdiff  # noqa: E402
for name, G in [('one group all censored', [[[5, 0], [6, 0], [7, 0]], [[2, 1], [4, 1], [8, 0]]]), ('all on one day', [[[3, 1], [3, 1], [3, 1]], [[3, 1], [3, 1], [4, 1]]]),
                ('n 2 per group', [[[2, 1], [5, 1]], [[3, 1], [9, 0]]]), ('three groups, one without deaths', [[[4, 0], [5, 0]], [[1, 1], [2, 1], [3, 1]], [[2, 1], [6, 1], [7, 1]]]),
                ('times near 1e6', [[[1e6, 1], [2e6, 1], [3e6, 0]], [[1.5e6, 1], [2.5e6, 1], [4e6, 1]]])]:
    t = np.concatenate([[r[0] for r in g] for g in G]); e = np.concatenate([[r[1] for r in g] for g in G]); gr = np.concatenate([[i] * len(g) for i, g in enumerate(G)])
    X, p = survdiff(t, e, gr)
    case('log-rank, ' + name, 'STATS.logrank', [[[{'t': r[0], 'e': r[1]} for r in g] for g in G]], {'stat': f(X), 'p': f(p)}, 'statsmodels survdiff')
for name, g in [('every death on one day', [[4, 1], [4, 1], [4, 1], [6, 0]]), ('median not reached', [[2, 1], [5, 0], [6, 0], [8, 0]])]:
    cd = st.CensoredData(uncensored=[a for a, b in g if b], right=[a for a, b in g if not b]); sf = st.ecdf(cd).sf
    med = next((float(q) for q, v in zip(sf.quantiles, sf.probabilities) if v <= 0.5 + 1e-12), None)
    case('Kaplan-Meier, ' + name, 'STATS.kmCurve', [[{'t': a, 'e': b} for a, b in g]], {'s': [f(v) for v in sf.probabilities], 't': [f(v) for v in sf.quantiles], 'median': f(med) if med is not None else 'nan'},
         'scipy.stats.ecdf(CensoredData).sf; the median = the first time S <= 0.5')

# ---------- fits ----------


def mm_se(S, v, p):
    S, v = np.array(S, float), np.array(v, float); V, K = p
    J = np.column_stack([S / (K + S), -V * S / (K + S) ** 2]); res = v - V * S / (K + S); s2 = (res ** 2).sum() / (len(S) - 2)
    return np.sqrt(np.diag(s2 * np.linalg.inv(J.T @ J)))


for name, S, v in [('3 points', [0.5, 2.0, 8.0], [1.1, 2.6, 3.5]), ('6 points', [0.25, 0.5, 1, 2, 4, 8], [0.9, 1.6, 2.4, 3.3, 3.9, 4.3])]:
    p, _ = curve_fit(lambda s, V, K: V * s / (K + s), S, v, p0=[max(v), float(np.median(S))], ftol=1e-15, xtol=1e-15, gtol=1e-15, maxfev=100000)
    se = mm_se(S, v, p)
    case('Michaelis-Menten, ' + name, 'STATS.fitMM', [S, v], {'vmax': f(p[0]), 'km': f(p[1]), 'se': {'vmax': f(se[0]), 'km': f(se[1])}},
         'scipy.optimize.curve_fit (tolerances 1e-15); standard errors s^2 (J\'J)^-1 from the analytic Jacobian', tol=1e-7)


def L4(x, b, t, le, h):
    return b + (t - b) / (1 + 10 ** ((le - x) * h))


for name, X, Y in [('5 doses (1 df left)', [-3, -2, -1, 0, 1], [2.0, 5.0, 30.0, 80.0, 95.0]), ('8 doses, falling', [-4, -3.5, -3, -2.5, -2, -1.5, -1, -0.5], [98, 96, 88, 70, 45, 22, 9, 5])]:
    p, _ = curve_fit(L4, X, Y, p0=[min(Y), max(Y), float(np.mean(X)), 1 if Y[-1] > Y[0] else -1], ftol=1e-15, xtol=1e-15, gtol=1e-15, maxfev=200000)
    b, t, le, h = p
    if b > t:
        b, t, h = t, b, -h
    x = np.array(X, float); y = np.array(Y, float); s = 1 / (1 + 10 ** ((le - x) * h)); L = math.log(10)
    J = np.column_stack([1 - s, s, -(t - b) * s * (1 - s) * L * h, -(t - b) * s * (1 - s) * L * (le - x)])
    res = y - (b + (t - b) * s); s2 = (res ** 2).sum() / (len(X) - 4); se = np.sqrt(np.diag(s2 * np.linalg.inv(J.T @ J)))
    case('four-parameter logistic, ' + name, 'STATS.fit4pl', [X, Y], {'bottom': f(b), 'top': f(t), 'logEC50': f(le), 'hill': f(h), 'se': {'bottom': f(se[0]), 'top': f(se[1]), 'logEC50': f(se[2]), 'hill': f(se[3])}},
         'scipy.optimize.curve_fit (tolerances 1e-15); standard errors s^2 (J\'J)^-1 from the analytic Jacobian', tol=1e-6)

# ---------- linear models ----------
import pandas as pd  # noqa: E402
import statsmodels.api as sm  # noqa: E402
import statsmodels.formula.api as smf  # noqa: E402
A = ['a1'] * 5 + ['a2'] * 4 + ['a1'] * 1 + ['a2'] * 3; B = ['b1'] * 9 + ['b2'] * 4
y = [5.1, 4.8, 5.6, 5.0, 5.3, 6.2, 6.0, 6.8, 6.4, 7.9, 8.1, 8.8, 8.3]
d = pd.DataFrame({'y': y, 'A': A, 'B': B})
for ss, typ in [('III', 3), ('II', 2)]:
    m = smf.ols('y ~ C(A, Sum) * C(B, Sum)', d).fit(); t = sm.stats.anova_lm(m, typ=typ); ix = [1, 2, 3] if typ == 3 else [0, 1, 2]
    case('two-way ANOVA, unbalanced with a cell of one value, type ' + ss, 'STATS.anova2', [y, A, B, {'ss': ss}], {'rows': [{'ss': f(t['sum_sq'].iloc[i]), 'F': f(t['F'].iloc[i]), 'p': f(t['PR(>F)'].iloc[i])} for i in ix]},
         'statsmodels ols (sum-to-zero) + anova_lm(typ=%d)' % typ)
A = ['t1', 't2', 't3'] * 4; B = sum([[b] * 3 for b in ['k1', 'k2', 'k3', 'k4']], []); y = [10.2, 11.5, 12.1, 9.8, 11.1, 12.6, 10.5, 11.9, 12.0, 10.1, 10.9, 13.2]
t = sm.stats.anova_lm(smf.ols('y ~ C(A) + C(B)', pd.DataFrame({'y': y, 'A': A, 'B': B})).fit(), typ=2)
case('two-way ANOVA without interaction, one value per cell (blocks)', 'STATS.anova2', [y, A, B, {'add': True}], {'rows': [{'ss': f(t['sum_sq'].iloc[i]), 'F': f(t['F'].iloc[i]), 'p': f(t['PR(>F)'].iloc[i])} for i in [0, 1]]},
     'statsmodels ols + anova_lm(typ=2)')
g = ['c'] * 4 + ['t'] * 6 + ['u'] * 3; x = [1.0, 2.1, 3.0, 4.2, 1.5, 2.2, 2.9, 3.8, 5.0, 6.1, 2.0, 3.3, 4.1]; y = [2.0, 3.1, 3.9, 5.2, 3.1, 3.8, 4.9, 5.5, 7.2, 8.0, 5.0, 6.2, 7.4]
m = smf.ols('y ~ C(g, Sum) + x', pd.DataFrame({'y': y, 'g': g, 'x': x})).fit(); t = sm.stats.anova_lm(m, typ=3)
case('ANCOVA, groups of 4, 6 and 3', 'STATS.ancova', [y, g, x], {'group': {'F': f(t['F'].iloc[1]), 'p': f(t['PR(>F)'].iloc[1])}, 'cov': {'F': f(t['F'].iloc[2]), 'p': f(t['PR(>F)'].iloc[2])}, 'slope': f(m.params['x'])},
     'statsmodels ols (sum-to-zero) + anova_lm(typ=3)')
x1 = [1.0, 2, 3, 4, 5, 6, 7, 8, 9, 10]; c = ['p', 'q', 'r', 'p', 'q', 'r', 'p', 'q', 'r', 'p']; y = [2.1, 3.9, 8.5, 6.2, 9.8, 19.0, 12.5, 16.9, 33.0, 20.1]
m = smf.ols('y ~ x1 + C(c)', pd.DataFrame({'y': np.log(y), 'x1': x1, 'c': c})).fit()
case('regression on the logarithm, a number and a category of 3', 'STATS.ols', [y, [{'name': 'x1', 'kind': 'num', 'v': x1}, {'name': 'c', 'kind': 'cat', 'v': c}], {'log': True}],
     {'coefs': [{'b': f(m.params.iloc[i]), 'se': f(m.bse.iloc[i]), 'p': f(m.pvalues.iloc[i])} for i in [0, 3, 1, 2]], 'r2': f(m.rsquared), 'F': f(m.fvalue), 'pF': f(m.f_pvalue)}, 'statsmodels ols')

# ---------- counts: binomial test, Poisson interval, rate ratio at 0 ----------
from statsmodels.stats.rates import confint_poisson_2indep, test_poisson_2indep  # noqa: E402
for k, n, p0 in [(0, 12, 0.3), (12, 12, 0.3), (1, 1, 0.5)]:
    case('binomial test, %d of %d against %g' % (k, n, p0), 'STATS.binomTest', [k, n, p0], {'p': f(st.binomtest(k, n, p0).pvalue)}, 'scipy.stats.binomtest')
for x in [0, 1]:
    case('Poisson interval, %d events' % x, 'STATS.poissonCi', [x], {'all': [f(st.chi2.ppf(0.025, 2 * x) / 2) if x else 0.0, f(st.chi2.ppf(0.975, 2 * x + 2) / 2)]}, 'scipy.stats.chi2.ppf (Garwood)')
for x1_, t1, x0_, t0 in [(0, 120.0, 7, 100.0), (5, 80.0, 0, 90.0), (3, 50.0, 9, 75.5)]:
    p = test_poisson_2indep(x1_, t1, x0_, t0, method='exact-cond').pvalue
    want = {'p': f(p)}
    if x1_ and x0_:
        lo, hi = confint_poisson_2indep(x1_, t1, x0_, t0, method='wald-log'); want['rr'] = f((x1_ / t1) / (x0_ / t0)); want['ci'] = [f(lo), f(hi)]
    elif x0_:
        want['rr'] = 0.0; want['ci'] = ['nan', 'nan']
    else:
        want['rr'] = 'nan'; want['ci'] = ['nan', 'nan']
    case('rate ratio, %d / %g against %d / %g' % (x1_, t1, x0_, t0), 'STATS.rateRatio', [x1_, t1, x0_, t0], want, "statsmodels test_poisson_2indep('exact-cond'), confint_poisson_2indep('wald-log')")

# ---------- data on which a test is not defined: the reason, never a p ----------
R_T = "R's t.test: 'data are essentially constant' (standard error <= 10 eps |mean|)"
for nm, x, y, why in [('two constant groups', [5, 5, 5], [3, 3, 3], 'no spread'), ('all values the same', [4, 4, 4], [4, 4], 'all values are the same')]:
    for key, eq in [('student', True), ('welch', False)]:
        r = st.ttest_ind(x, y, equal_var=eq)
        undef(nm + ': ' + key, 'STATS.' + key, [x, y], why, {'stat': f(r.statistic), 'p': f(r.pvalue)}, R_T)
undef('all values the same: Mann-Whitney', 'STATS.mannWhitney', [[3, 3, 3], [3, 3, 3, 3]], 'nothing to rank', {'p': f(st.mannwhitneyu([3, 3, 3], [3, 3, 3, 3]).pvalue)}, 'all values tied: the normal approximation divides by 0')
undef('the same difference in every pair: paired', 'STATS.paired', [[1, 2, 3, 4], [2, 3, 4, 5]], 'no spread', {'p': f(st.ttest_rel([1, 2, 3, 4], [2, 3, 4, 5]).pvalue)}, R_T)
undef('the same difference to the last digit: paired', 'STATS.paired', [[1.1, 2.1, 3.3, 4.7], [0.1, 1.1, 2.3, 3.7]], 'no spread', {'p': f(st.ttest_rel([1.1, 2.1, 3.3, 4.7], [0.1, 1.1, 2.3, 3.7]).pvalue)}, R_T + ' (the differences differ only in the last bit)')
undef('every difference 0: paired', 'STATS.paired', [[1, 2, 3], [1, 2, 3]], 'every difference is 0', {'p': f(st.ttest_rel([1, 2, 3], [1, 2, 3]).pvalue)}, R_T)
undef('every difference 0: Wilcoxon', 'STATS.wilcoxon', [[1, 2, 3], [1, 2, 3]], 'every difference is 0', {'p': 'error'}, 'no difference left after the zeros are dropped (SciPy raises)')
undef('constant values: one sample', 'STATS.oneSample', [[3, 3, 3], 2], 'no spread', {'p': f(st.ttest_1samp([3, 3, 3], 2).pvalue)}, R_T)
undef('every value the value compared with: one-sample Wilcoxon', 'STATS.oneWilcoxon', [[2, 2, 2], 2], 'every value equals', {'p': 'error'}, 'no difference left after the zeros are dropped')
undef('constant groups: ANOVA', 'STATS.anova', [[[5, 5, 5], [3, 3, 3], [4, 4, 4]]], 'no spread within the groups', {'p': f(st.f_oneway([5, 5, 5], [3, 3, 3], [4, 4, 4]).pvalue)}, R_T + ', applied to the root mean square error')
undef('all values the same: ANOVA', 'STATS.anova', [[[2, 2], [2, 2, 2], [2, 2]]], 'all values are the same', {'p': f(st.f_oneway([2, 2], [2, 2, 2], [2, 2]).pvalue)}, '0 / 0')
undef("a constant group: Welch's ANOVA", 'STATS.welchAnova', [[[5, 5, 5], [1, 2, 3], [2, 4, 6]]], 'a group has no spread', {'p': f(st.f_oneway([5, 5, 5], [1, 2, 3], [2, 4, 6], equal_var=False).pvalue)}, "the weight n / variance is n / 0 (R's oneway.test gives NaN)")
undef('constant groups: Tukey', 'STATS.tukey', [[[5, 5, 5], [3, 3, 3], [4, 4, 4]], False], 'no spread within the groups', {'p': f(st.tukey_hsd([5, 5, 5], [3, 3, 3], [4, 4, 4]).pvalue[0, 1])}, R_T + ', applied to the pair')
undef('all values the same: Kruskal-Wallis', 'STATS.kruskal', [[[2, 2], [2, 2, 2], [2, 2]]], 'nothing to rank', {'p': f(st.kruskal([2, 2], [2, 2, 2], [2, 2]).pvalue)}, 'all values tied: H = 0 / 0')
undef('all values the same: Dunn', 'STATS.dunn', [[[2, 2], [2, 2, 2], [2, 2]]], 'nothing to rank', {'p': 'nan'}, 'all values tied: S2 = 0')
undef('x constant: Pearson', 'STATS.pearson', [[3, 3, 3, 3], [1, 2, 3, 4]], 'the x values are all the same', {'p': f(st.pearsonr([3, 3, 3, 3], [1, 2, 3, 4]).pvalue)}, "R's cor: 'the standard deviation is zero'")
undef('x the same to the last digit: Pearson', 'STATS.pearson', [[0.1 + 0.2, 0.3, 0.30000000000000004, 0.3], [1, 2, 3, 4]], 'the x values are all the same',
      {'stat': f(st.pearsonr([0.1 + 0.2, 0.3, 0.30000000000000004, 0.3], [1, 2, 3, 4]).statistic)}, 'the x values differ only in the last bit (SciPy warns "nearly constant" and gives an r from that noise)')
undef('y constant: Spearman', 'STATS.spearman', [[1, 2, 3, 4], [7, 7, 7, 7]], 'the y values are all the same', {'p': f(st.spearmanr([1, 2, 3, 4], [7, 7, 7, 7]).pvalue)}, 'ranks without spread')
undef('x constant: line', 'STATS.linreg', [[2, 2, 2, 2], [1, 2, 3, 5]], 'the x values are all the same', {'p': 'error'}, 'SciPy raises: all x values are identical')
undef('y constant: line', 'STATS.linreg', [[1, 2, 3, 4], [5, 5, 5, 5]], 'the y values are all the same', {'p': f(st.linregress([1, 2, 3, 4], [5, 5, 5, 5]).pvalue)}, 'a flat line with no scatter: slope / its standard error = 0 / 0')

# ---------- the made-up tables of check-statsaudit.js ----------
UI = {
    'flat': 'strain,length_um\n' + '\n'.join(['N2,812'] * 4 + ['daf-2,790'] * 4) + '\n',
    'same': 'strain,length_um\n' + '\n'.join(['N2,800'] * 3 + ['daf-2,800'] * 3 + ['daf-16,800'] * 3) + '\n',
    'friedman': 'mouse,condition,score\n' + '\n'.join('m%d,%s,%d' % (m, c, 3 + m) for m in range(1, 5) for c in ['baseline', 'drug', 'washout']) + '\n',
    'xyflat': 'worm,dose_um,length_um\n' + '\n'.join('w%d,10,%s' % (i + 1, v) for i, v in enumerate([801, 795, 812, 790, 808, 799])) + '\n',
    'forest': FOREST_LEFT,
}
ref = {'about': 'Reference values for the audit of the Data tab statistics at the edges (made-up data). Made by make-ref-statsaudit.py; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__, 'statsmodels': statsmodels.__version__},
       'cases': CASES, 'undefined': UNDEF, 'ui': UI}
with open(os.path.join(OUT, 'ref-statsaudit.json'), 'w', encoding='utf-8') as fh:
    json.dump(clean(ref), fh, allow_nan=False, indent=0, ensure_ascii=False)
    fh.write('\n')
print('ref-statsaudit.json: %d cases, %d undefined' % (len(CASES), len(UNDEF)))
