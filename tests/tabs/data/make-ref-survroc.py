"""Reference values for survival analysis and ROC curves in the Data workspace (round survroc, 2026-12-09). Made-up data only.

It writes ref-survroc.json with these made-up tables (the check writes them into the figures folder) and their reference numbers:
- text: patient_id, arm (control, treated), time_months (whole months: tied times), status ("died" / "censored", words, not 0 and 1).
- dates: id, group (placebo, low, high), enrollment_date and last_contact_date (ISO dates), died ("yes" / "no"): the time is the days
  between the two dates; three groups (the log-rank test on 2 df, two hazard ratios against placebo).
- censyes: worm, strain (N2, mutant), weeks, censored ("yes" / "no"): yes is censored here, so the event is "no".
- nodeath: a group without deaths: no hazard ratio (the likelihood has no maximum).
- roc: id, diagnosis (case, control), marker_a (one decimal: ties), marker_b (two decimals, 6 missing): each AUC with DeLong's interval, Youden's
  threshold, and the two compared on the rows that have both (DeLong's test for two correlated AUCs).
- gehan: the classic 6-MP / placebo remission times (Freireich et al. 1963, as in Gehan 1965; public since 1963), used here only to check that
  this script's own routes give the values printed in textbooks and R's documentation (coef 1.572, se 0.412, LR 16.35, log-rank 16.79).

Run with the reference Python (SciPy 1.18.1, NumPy, statsmodels 0.15), outside any sandbox:
  ~/.local/share/refstats-venv/bin/python -I make-ref-survroc.py <folder of this file>
Routes, said plainly (none is the tab's code):
- Kaplan-Meier median and its 95 % interval: scipy.stats.ecdf(CensoredData).sf, confidence_interval(0.95, method='log-log'), the first time at
  which the estimate (the lower, the upper limit) is 0.5 or below (a limit that is NaN where the estimate is 0 counts as 0), as
  make-ref-effects.py does.
- log-rank, two groups: scipy.stats.logrank (chi-square = its statistic squared). Three groups: statsmodels.duration.survfunc.survdiff
  (chi-square, df = k - 1, p), cross-checked with the k-group statistic written out in NumPy (O - E and its covariance, k - 1 groups).
- Cox model, Efron's ties: statsmodels.duration.hazard_regression.PHReg(ties='efron') (params, bse; Wald interval exp(b +- 1.959964 se), p from
  the normal; the likelihood-ratio test 2 (llf - llf at 0)), cross-checked with an Efron partial likelihood written out in NumPy and maximized
  with scipy.optimize.minimize (BFGS), its SE from a finite-difference Hessian.
- AUC: scipy.stats.mannwhitneyu(cases, controls).statistic / (n1 n0) (ties one half). DeLong's variance: every pair written out (the kernel
  psi = 1, 1/2, 0), V10 and V01 as the row means, var = var(V10)/n1 + var(V01)/n0 (ddof 1); the interval +- 1.959964 SE cut to [0, 1].
  Two scores: the 2 x 2 covariance of the placements (numpy.cov) over the cases and over the controls, var(diff) = c11 + c22 - 2 c12, z, two-sided
  normal p (scipy.stats.norm.sf), the difference's interval +- 1.959964 SE. Youden: every distinct score as the threshold (case when >=), the
  largest sensitivity + specificity - 1, the highest threshold first on a tie.
- days: Python's datetime.date subtraction.
"""
import json, os, sys, datetime
import numpy as np
from scipy import stats, optimize
from statsmodels.duration.hazard_regression import PHReg
from statsmodels.duration.survfunc import survdiff

here = sys.argv[1]
rng = np.random.default_rng(1209)
Z = 1.959963984540054
f = lambda v: None if v is None or not np.isfinite(v) else float(v)
csv = lambda head, rows: '\n'.join([','.join(head)] + [','.join(str(x) for x in r) for r in rows]) + '\n'


def cens(t, e):
    t = np.asarray(t, float); e = np.asarray(e)
    return stats.CensoredData(uncensored=t[e == 1], right=t[e == 0])


def km(t, e):
    sf = stats.ecdf(cens(t, e)).sf; q = sf.quantiles; p = sf.probabilities; ci = sf.confidence_interval(0.95, method='log-log')
    lo, hi = ci.low.probabilities, ci.high.probabilities
    first = lambda arr: next((float(q[i]) for i in range(len(q)) if np.isfinite(arr[i]) and arr[i] <= 0.5 + 1e-12), None)
    return {'n': int(len(t)), 'deaths': int(np.sum(e)), 'censored': int(len(e) - np.sum(e)), 'median': first(p),
            'lo': first(np.where(np.isnan(lo) & (p == 0), 0.0, lo)), 'hi': first(np.where(np.isnan(hi) & (p == 0), 0.0, hi))}


def logrank_k(t, e, g):   # the k-group log-rank statistic written out: (O - E)' V^-1 (O - E) on the first k - 1 groups
    t = np.asarray(t, float); e = np.asarray(e); levels = list(dict.fromkeys(g)); g = np.asarray(g); k = len(levels)
    O = np.zeros(k); E = np.zeros(k); V = np.zeros((k, k))
    for s in np.unique(t[e == 1]):
        n = np.array([np.sum((t >= s) & (g == L)) for L in levels], float); d = np.array([np.sum((t == s) & (e == 1) & (g == L)) for L in levels], float)
        N, D = n.sum(), d.sum(); O += d; E += D * n / N
        if N > 1: V += D * (N - D) / (N - 1) * (np.diag(n / N) - np.outer(n / N, n / N))
    x = (O - E)[:-1]; X2 = float(x @ np.linalg.solve(V[:-1, :-1], x))
    return X2, k - 1, float(stats.chi2.sf(X2, k - 1))


def efron_ll(b, t, e, X):
    t = np.asarray(t, float); e = np.asarray(e); eta = X @ b; w = np.exp(eta); ll = 0.0
    for s in np.unique(t[e == 1]):
        R = t >= s; D = (t == s) & (e == 1); d = D.sum(); S0 = w[R].sum(); E0 = w[D].sum(); ll += eta[D].sum()
        for r in range(d): ll -= np.log(S0 - r / d * E0)
    return ll


def cox(t, e, g, ref):
    levels = [L for L in dict.fromkeys(g) if L != ref]; g = np.asarray(g)
    X = np.column_stack([(g == L).astype(float) for L in levels])
    m = PHReg(np.asarray(t, float), X, status=np.asarray(e, float), ties='efron').fit(method='newton', maxiter=200)
    b, se = np.asarray(m.params), np.asarray(m.bse)
    ll0 = efron_ll(np.zeros(len(levels)), t, e, X); llf = float(m.llf)
    # the NumPy route: BFGS on the Efron partial likelihood, the SE from a finite-difference Hessian
    o = optimize.minimize(lambda v: -efron_ll(v, t, e, X), np.zeros(len(levels)), method='BFGS', options={'gtol': 1e-10})
    h = 1e-4; p = len(levels); H = np.zeros((p, p))
    for i in range(p):
        for j in range(p):
            ei = np.eye(p)[i] * h; ej = np.eye(p)[j] * h
            H[i, j] = (efron_ll(o.x + ei + ej, t, e, X) - efron_ll(o.x + ei - ej, t, e, X) - efron_ll(o.x - ei + ej, t, e, X) + efron_ll(o.x - ei - ej, t, e, X)) / (4 * h * h)
    se2 = np.sqrt(np.diag(np.linalg.inv(-H)))
    assert np.allclose(o.x, b, atol=1e-5), (o.x, b); assert np.allclose(se2, se, rtol=1e-4), (se2, se)
    assert abs(efron_ll(b, t, e, X) - llf) < 1e-8, (efron_ll(b, t, e, X), llf)
    lr = 2 * (llf - ll0)
    return {'ref': ref, 'rows': [{'name': L, 'beta': f(b[k]), 'se': f(se[k]), 'hr': f(np.exp(b[k])), 'lo': f(np.exp(b[k] - Z * se[k])), 'hi': f(np.exp(b[k] + Z * se[k])),
            'p': f(2 * stats.norm.sf(abs(b[k] / se[k])))} for k, L in enumerate(levels)], 'lr': {'stat': f(lr), 'df': len(levels), 'p': f(stats.chi2.sf(lr, len(levels)))}}


def surv_ref(t, e, g):
    levels = list(dict.fromkeys(g)); g = np.asarray(g); t = np.asarray(t, float); e = np.asarray(e)
    out = {'order': levels, 'km': [km(t[g == L], e[g == L]) for L in levels]}
    if len(levels) == 2:
        r = stats.logrank(cens(t[g == levels[0]], e[g == levels[0]]), cens(t[g == levels[1]], e[g == levels[1]]))
        out['logrank'] = {'chi2': f(r.statistic ** 2), 'p': f(r.pvalue)}
        X2, df, p = logrank_k(t, e, g); assert abs(X2 - r.statistic ** 2) < 1e-9, (X2, r.statistic ** 2)
    else:
        X2s, ps = survdiff(t, e, g); X2, df, p = logrank_k(t, e, g); assert abs(X2 - X2s) < 1e-9 and abs(p - ps) < 1e-12, (X2, X2s)
        out['overall'] = {'chi2': f(X2), 'df': df, 'p': f(p)}
        out['pairs'] = []
        for i in range(len(levels)):
            for j in range(i + 1, len(levels)):
                a, b = levels[i], levels[j]; r = stats.logrank(cens(t[g == a], e[g == a]), cens(t[g == b], e[g == b]))
                out['pairs'].append({'a': a, 'b': b, 'chi2': f(r.statistic ** 2), 'p': f(r.pvalue)})
    out['cox'] = cox(t, e, list(g), levels[0])
    return out


ref = {'note': 'made-up tables; reference numbers from SciPy 1.18.1, statsmodels 0.15 and NumPy (make-ref-survroc.py)'}

# ---- the anchor: Gehan's 6-MP data (public since 1963): this script's routes against the printed values ----
mp = [(6, 1), (6, 1), (6, 1), (7, 1), (10, 1), (13, 1), (16, 1), (22, 1), (23, 1), (6, 0), (9, 0), (10, 0), (11, 0), (17, 0), (19, 0), (20, 0), (25, 0), (32, 0), (32, 0), (34, 0), (35, 0)]
pl = [1, 1, 2, 2, 3, 4, 4, 5, 5, 8, 8, 8, 8, 11, 11, 12, 12, 15, 17, 22, 23]
gt = [x[0] for x in mp] + pl; ge = [x[1] for x in mp] + [1] * len(pl); gg = ['6-MP'] * len(mp) + ['placebo'] * len(pl)
G = surv_ref(gt, ge, gg)
assert abs(G['cox']['rows'][0]['beta'] - 1.5721) < 5e-4 and abs(G['cox']['rows'][0]['se'] - 0.4124) < 5e-4 and abs(G['cox']['lr']['stat'] - 16.35) < 0.01, G['cox']
assert abs(G['logrank']['chi2'] - 16.79) < 0.01 and G['km'][0]['median'] == 23 and G['km'][1]['median'] == 8, G
ref['gehan'] = {'csv': csv(['weeks', 'relapse', 'treatment'], [[t, e, g] for t, e, g in zip(gt, ge, gg)]), **G}

# ---- text: status written as words ----
rows = []; T = []
for arm, scale in [('control', 14.0), ('treated', 26.0)]:
    for i in range(22):
        t = int(min(36, 1 + np.floor(rng.exponential(scale)))); c = rng.random() < 0.22 or t >= 36
        rows.append(['P%02d' % (len(rows) + 1), arm, t, 'censored' if c else 'died']); T.append((t, 0 if c else 1, arm))
ref['text'] = {'csv': csv(['patient_id', 'arm', 'time_months', 'status'], rows), **surv_ref([x[0] for x in T], [x[1] for x in T], [x[2] for x in T])}

# ---- dates: enrollment and last contact, died yes / no, three groups ----
rows = []; T = []; d0 = datetime.date(2023, 1, 9)
for grp, scale in [('placebo', 260.0), ('low', 380.0), ('high', 520.0)]:
    for i in range(15):
        start = d0 + datetime.timedelta(days=int(rng.integers(0, 400)))
        days = int(1 + np.floor(rng.exponential(scale))); days = min(days, 900); c = rng.random() < 0.2 or days >= 900
        if i in (3, 4) and grp == 'low': days = 120   # tied days
        end = start + datetime.timedelta(days=days)
        rows.append(['S%02d' % (len(rows) + 1), grp, start.isoformat(), end.isoformat(), 'no' if c else 'yes']); T.append(((end - start).days, 0 if c else 1, grp))
ref['dates'] = {'csv': csv(['id', 'group', 'enrollment_date', 'last_contact_date', 'died'], rows), 'days': [x[0] for x in T], **surv_ref([x[0] for x in T], [x[1] for x in T], [x[2] for x in T])}

# ---- censyes: "censored" yes / no (yes = censored) ----
rows = []; T = []
for strain, scale in [('N2', 3.0), ('mutant', 5.5)]:
    for i in range(12):
        t = int(1 + np.floor(rng.exponential(scale))); c = rng.random() < 0.25
        rows.append(['w%02d' % (len(rows) + 1), strain, t, 'yes' if c else 'no']); T.append((t, 0 if c else 1, strain))
ref['censyes'] = {'csv': csv(['worm', 'strain', 'weeks', 'censored'], rows), **surv_ref([x[0] for x in T], [x[1] for x in T], [x[2] for x in T])}

# ---- nodeath: one group without deaths ----
rows = [['m%02d' % (i + 1), 'control', t, e] for i, (t, e) in enumerate([(3, 1), (5, 1), (6, 0), (8, 1), (9, 1), (12, 0)])] + [['m%02d' % (i + 7), 'drug', t, 0] for i, t in enumerate([4, 7, 10, 12, 12, 12])]
ref['nodeath'] = {'csv': csv(['mouse', 'group', 'days', 'dead'], rows)}

# ---- days between dates (the formula), direct cases ----
ref['days'] = [['2024-02-28', '2024-03-01', 2], ['2023-02-28', '2023-03-01', 1], ['2023-12-31', '2024-01-01', 1], ['2024-03-30', '2024-03-31', 1],
               ['2024-01-01 06:00', '2024-01-02 18:00', 1.5], ['2025-06-01', '2024-06-01', -365]]
for a, b, d in ref['days']:
    pa = datetime.datetime.fromisoformat(a); pb = datetime.datetime.fromisoformat(b); assert (pb - pa).total_seconds() / 86400 == d, (a, b, d)

# ---- roc: two markers of one diagnosis ----
rows = []; Y = []; A = []; B = []
for i in range(72):
    case = i % 3 == 0 or i % 7 == 0; y = 1 if case else 0
    a = round(float(rng.normal(5.6 if case else 4.6, 1.1)), 1); b = round(float(1 / (1 + np.exp(-(rng.normal(0.9 if case else -0.4, 1.0))))), 2)
    bm = '' if i in (5, 17, 29, 41, 53, 66) else b
    rows.append(['r%02d' % (i + 1), 'case' if case else 'control', a, bm]); Y.append(y); A.append(a); B.append(np.nan if bm == '' else b)
Y = np.array(Y); A = np.array(A); B = np.array(B)


def auc_u(s, y):
    return float(stats.mannwhitneyu(s[y == 1], s[y == 0]).statistic / ((y == 1).sum() * (y == 0).sum()))


def placements(s, y):
    P, N = s[y == 1], s[y == 0]; psi = (P[:, None] > N[None, :]) + 0.5 * (P[:, None] == N[None, :])
    return psi.mean(axis=1), psi.mean(axis=0)


def delong(s, y):
    V10, V01 = placements(s, y); a = V10.mean(); se = np.sqrt(V10.var(ddof=1) / len(V10) + V01.var(ddof=1) / len(V01))
    return {'auc': f(a), 'se': f(se), 'lo': f(max(0, a - Z * se)), 'hi': f(min(1, a + Z * se)), 'n1': int(len(V10)), 'n0': int(len(V01))}


def youden(s, y):
    best = None
    for t in sorted(set(s.tolist()), reverse=True):
        se_ = float(np.mean(s[y == 1] >= t)); sp_ = float(np.mean(s[y == 0] < t)); J = se_ + sp_ - 1
        if best is None or J > best['J'] + 1e-15: best = {'J': J, 't': t, 'sens': se_, 'spec': sp_}
    return best


okB = np.isfinite(B)
V10a, V01a = placements(A[okB], Y[okB]); V10b, V01b = placements(B[okB], Y[okB])
S10 = np.cov(np.vstack([V10a, V10b])); S01 = np.cov(np.vstack([V01a, V01b])); n1, n0 = len(V10a), len(V01a)
S = S10 / n1 + S01 / n0; vd = S[0, 0] + S[1, 1] - 2 * S[0, 1]; d = V10a.mean() - V10b.mean(); se = np.sqrt(vd); z = d / se
ref['roc'] = {'csv': csv(['id', 'diagnosis', 'marker_a', 'marker_b'], rows),
              'a': {'auc': auc_u(A, Y), 'delong': delong(A, Y), 'youden': youden(A, Y)},
              'b': {'auc': auc_u(B[okB], Y[okB]), 'delong': delong(B[okB], Y[okB]), 'youden': youden(B[okB], Y[okB])},
              'cmp': {'auc1': f(V10a.mean()), 'auc2': f(V10b.mean()), 'diff': f(d), 'se': f(se), 'z': f(z), 'p': f(2 * stats.norm.sf(abs(z))), 'lo': f(d - Z * se), 'hi': f(d + Z * se),
                      'r': f(S[0, 1] / np.sqrt(S[0, 0] * S[1, 1])), 'n1': int(n1), 'n0': int(n0), 'n': int(okB.sum())}}
assert abs(ref['roc']['a']['auc'] - ref['roc']['a']['delong']['auc']) < 1e-12

json.dump(ref, open(os.path.join(here, 'ref-survroc.json'), 'w'), indent=1)
print('wrote ref-survroc.json:', {k: (v['cox']['rows'] if isinstance(v, dict) and 'cox' in v else '') for k, v in ref.items()})
