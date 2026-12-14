"""Reference values for check-fields7.js and node-sweep.js NUMS7 (round datalab13, 2026-12-12): hierarchies with subtotals, index series and
percent changes, count tables with a Total row and a Total column outside elections.

Usage: python -I make-ref-fields7.py > ref-fields7.json   (NumPy and SciPy; no network). Every table is made up here, from fixed seeds.
For each table: its CSV text, and what NumPy computes on it:
  hierarchies: for each total, the largest difference total - sum of its parts over the periods (and where), and that difference as a share of
    the total there; the shares of the parts in the total of the newest period; the values of the parts drawn (the level offered);
  index series: each index rebased to another period (value / value there x 100); a percent change that is the change of a level beside it;
  count tables: the inner counts (the Total row and column left out), each row's shares, and the chi-square test of independence on the inner
    cells (scipy.stats.chi2_contingency, no Yates correction), Cramer's V.
"""
import csv, io, json
import numpy as np
from scipy import stats


def text(header, rows):
    f = io.StringIO(); w = csv.writer(f, lineterminator="\n"); w.writerow(header)
    for r in rows:
        w.writerow(r)
    return f.getvalue().rstrip("\n")


def g(x, nd=1):
    s = repr(round(float(x), nd))
    return s[:-2] if s.endswith(".0") else s


def fit(M, parent, parts, cols):
    """the largest |total - sum of parts| over the columns: [diff, column, diff / total there]"""
    d = M[parent] - M[parts].sum(axis=0); j = int(np.argmax(np.abs(d)))
    return {"diff": float(d[j]), "at": cols[j], "share": float(d[j] / M[parent][j]), "exact": bool(np.all(np.abs(d) <= 1e-9 * np.maximum(1, np.abs(M[parent]))))}


out = {}
r = np.random.default_rng(1307)

# ---- 1. a budget with codes over five years: Revenue (1) = Taxes (1.1) + Fees (1.2) + Grants (1.3); Taxes = Income + Sales + Property.
# One cell off: Taxes in 2022 is 2.4 more than its parts (a residual), so Revenue's own sum is still exact in every year.
yrs = ["2019", "2020", "2021", "2022", "2023"]
inc = np.round(r.uniform(300, 360, 5), 1); sal = np.round(r.uniform(200, 240, 5), 1); prop = np.round(r.uniform(60, 80, 5), 1)
fees = np.round(r.uniform(40, 55, 5), 1); grants = np.round(r.uniform(20, 35, 5), 1)
tax = np.round(inc + sal + prop, 1); tax[3] = round(tax[3] + 2.4, 1); rev = np.round(tax + fees + grants, 1)
names = ["Revenue", "Taxes", "Income tax", "Sales tax", "Property tax", "Fees", "Grants"]
codes = ["1", "1.1", "1.1.1", "1.1.2", "1.1.3", "1.2", "1.3"]
M = np.array([rev, tax, inc, sal, prop, fees, grants])
csvt = text(["Code", "Item"] + yrs, [[codes[i], names[i]] + [g(x) for x in M[i]] for i in range(7)])
Mr = np.array([[float(g(x)) for x in row] for row in M])
out["hier_codes"] = {"csv": csvt, "level": ["Taxes", "Fees", "Grants"], "root": "Revenue", "apart": ["Revenue", "Income tax", "Sales tax", "Property tax"],
                     "fit": {"Revenue": fit(Mr, 0, [1, 5, 6], yrs), "Taxes": fit(Mr, 1, [2, 3, 4], yrs)},
                     "values": {names[i]: {y: float(Mr[i][j]) for j, y in enumerate(yrs)} for i in (1, 5, 6)}}

# ---- 2. one year of spending by indentation-free names: a total first, its parts, the shares of the parts in the total (one amount column)
parts = ["Health", "Education", "Defense", "Transport", "Housing"]
v = np.round(r.uniform(20, 90, 5), 1); tot = round(float(v.sum()), 1)
csvt = text(["Department", "Spending (million)"], [["Total spending", g(tot)]] + [[p, g(x)] for p, x in zip(parts, v)])
vr = np.array([float(g(x)) for x in v])
out["hier_shares"] = {"csv": csvt, "level": parts, "root": "Total spending", "total": tot, "shares": {p: float(x / tot) for p, x in zip(parts, vr)},
                      "values": {p: float(x) for p, x in zip(parts, vr)}}

# ---- 3. years as rows with a Total column (the sum of the others, exact): the total set apart, the parts drawn
yy = list(range(2014, 2024)); hh = np.round(r.uniform(500, 700, 10), 1); gv = np.round(r.uniform(180, 240, 10), 1); iv = np.round(r.uniform(150, 220, 10), 1)
tt = np.round(hh + gv + iv, 1)
csvt = text(["Year", "Households", "Government", "Investment", "Total"], [[str(y), g(a), g(b), g(c), g(d)] for y, a, b, c, d in zip(yy, hh, gv, iv, tt)])
out["hier_cols"] = {"csv": csvt, "root": "Total", "level": ["Households", "Government", "Investment"],
                    "values": {n: {str(y): float(g(x)) for y, x in zip(yy, col)} for n, col in (("Households", hh), ("Government", gv), ("Investment", iv))},
                    "total": {str(y): float(g(x)) for y, x in zip(yy, tt)}}

# ---- 4. two price indexes with base 2015 = 100, rebased to 2020 (value / value in 2020 x 100)
yy = list(range(2012, 2025)); k = yy.index(2015)
a = np.cumprod(1 + r.normal(0.02, 0.01, 13)); a = a / a[k] * 100; b = np.cumprod(1 + r.normal(0.03, 0.015, 13)); b = b / b[k] * 100
A = np.array([float(g(x)) for x in a]); B = np.array([float(g(x)) for x in b]); A[k] = 100.0; B[k] = 100.0
csvt = text(["Year", "Consumer prices (2015=100)", "Producer prices (2015=100)"], [[str(y), g(x), g(z)] for y, x, z in zip(yy, A, B)])
j = yy.index(2020)
out["idx_rebase"] = {"csv": csvt, "base": "2015", "rebase": "2020", "cols": ["Consumer prices (2015=100)", "Producer prices (2015=100)"],
                     "rebased": {"Consumer prices (2015=100)": {str(y): float(x / A[j] * 100) for y, x in zip(yy, A)},
                                 "Producer prices (2015=100)": {str(y): float(x / B[j] * 100) for y, x in zip(yy, B)}}}

# ---- 5. a level and its percent change on the quarter before (rounded to one decimal, as published)
qs = [f"{y} Q{q}" for y in range(2019, 2024) for q in range(1, 5)]
lv = np.round(1000 * np.cumprod(1 + r.normal(0.005, 0.008, len(qs))), 1)
pc = [""] + [g(100 * (lv[i] / lv[i - 1] - 1)) for i in range(1, len(qs))]
csvt = text(["quarter", "GDP (million)", "GDP growth (% q/q)"], [[q, g(x), p] for q, x, p in zip(qs, lv, pc)])
chk = [abs(100 * (float(g(lv[i])) / float(g(lv[i - 1])) - 1) - float(pc[i])) for i in range(1, len(qs))]
out["idx_pctof"] = {"csv": csvt, "pct": "GDP growth (% q/q)", "of": "GDP (million)", "maxdiff": float(max(chk)),
                    "values": {q: float(p) for q, p in zip(qs[1:], pc[1:])}}

# ---- 6. a census table: region by age band, a Total column and a Total row (exact sums)
regs = ["North", "South", "East", "West", "Central"]; ages = ["0-14", "15-29", "30-44", "45-64", "65+"]
C = r.integers(40, 90, (5, 5))
rows = [[reg] + [str(int(x)) for x in C[i]] + [str(int(C[i].sum()))] for i, reg in enumerate(regs)]
rows.append(["Total"] + [str(int(x)) for x in C.sum(axis=0)] + [str(int(C.sum()))])
csvt = text(["Region"] + ages + ["Total"], rows)
chi = stats.chi2_contingency(C, correction=False)
out["cmarg_wide"] = {"csv": csvt, "rows": regs, "cols": ages, "R": ["Total"], "K": ["Total"], "counts": C.tolist(),
                     "shares": {reg: {a: float(C[i][j] / C[i].sum()) for j, a in enumerate(ages)} for i, reg in enumerate(regs)},
                     "chi2": float(chi.statistic), "df": int(chi.dof), "p": float(chi.pvalue), "V": float(np.sqrt(chi.statistic / (C.sum() * (min(C.shape) - 1)))), "n": int(C.sum())}

# ---- 7. the same in long form with an "All ages" level and a "Both sexes" level (sex by age; margins on both sides)
sx = ["Men", "Women"]; ag = ["Under 30", "30 to 59", "60 and over"]
D = r.integers(60, 140, (2, 3))
rows = []
for i, s in enumerate(sx):
    for j, a in enumerate(ag):
        rows.append([s, a, str(int(D[i][j]))])
    rows.append([s, "All ages", str(int(D[i].sum()))])
for j, a in enumerate(ag):
    rows.append(["Both sexes", a, str(int(D[:, j].sum()))])
rows.append(["Both sexes", "All ages", str(int(D.sum()))])
csvt = text(["Sex", "Age group", "Persons"], rows)
chi = stats.chi2_contingency(D, correction=False)
out["cmarg_long"] = {"csv": csvt, "rows": sx, "cols": ag, "counts": D.tolist(), "chi2": float(chi.statistic), "df": int(chi.dof), "p": float(chi.pvalue), "n": int(D.sum())}

print(json.dumps(out, indent=1))
