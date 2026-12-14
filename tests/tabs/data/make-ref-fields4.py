"""Reference values for check-fields4.js (round datalab10, 2026-12-10): tables from more fields (a poll with a survey weight, election
results, a benchmark of methods on data sets, training curves, a confusion matrix written as counts, weather stations with coordinates, a light
curve in magnitudes, production batches, a cohort retention table, daily prices with the volume, word frequencies with their rank, population
counts by age and sex, deaths and population by age, reaction times per item, an A/B test, sales by month, a latitudinal gradient of species richness). Every value is made up.

Run: ~/.local/share/refstats-venv/bin/python -I make-ref-fields4.py > ref-fields4-output.txt   (writes ref-fields4.json beside this file;
NumPy, SciPy 1.18.1, pandas, statsmodels 0.15.0; no network). The same input gives the same file byte for byte.
"""
import csv, io, json, os, datetime
import numpy as np, pandas as pd
from scipy import stats

OUT = {}


def cell(v):
    if v is None:
        return ""
    if isinstance(v, (float, np.floating)):
        s = repr(round(float(v), 4))
        return s[:-2] if s.endswith(".0") else s
    return v


def table(header, rows):
    f = io.StringIO(); w = csv.writer(f, lineterminator="\n"); w.writerow(header)
    for r in rows: w.writerow([cell(v) for v in r])
    return f.getvalue()


def frame(csv_text):
    return pd.read_csv(io.StringIO(csv_text))


# 1. a poll: region, age group, a survey weight, the party each respondent would vote for
g = np.random.default_rng(91001); rows = []
for rg, pa in [("North", 0.42), ("South", 0.30), ("East", 0.36), ("West", 0.25)]:
    for i in range(int(g.integers(40, 60))):
        u = g.random(); v = "Party A" if u < pa else ("Party B" if u < pa + 0.33 else ("Party C" if u < pa + 0.5 else "Undecided"))
        rows.append([None, rg, ["18-34", "35-54", "55+"][int(g.integers(0, 3))], int(g.integers(18, 81)), round(float(g.uniform(0.4, 2.2)), 3), v])
order = g.permutation(len(rows)); rows = [rows[i] for i in order]
for i, r in enumerate(rows): r[0] = f"R{i+1:04d}"
c = table(["respondent", "region", "age_group", "age", "weight", "vote_intention"], rows); d = frame(c)   # (review 3) age: another measurement, so the weight is not the only one
w = d.groupby(["region", "vote_intention"], sort=False)["weight"].sum().unstack(fill_value=0)
wsh = (w.T / w.sum(axis=1)).T
cnt = pd.crosstab(d["region"], d["vote_intention"]); chi = stats.chi2_contingency(cnt.values, correction=False)
OUT["poll"] = {"csv": c, "weighted_share": {r: {k: float(wsh.loc[r, k]) for k in wsh.columns} for r in wsh.index},
               "chi2_unweighted": {"stat": float(chi.statistic), "p": float(chi.pvalue), "df": int(chi.dof)},
               "how": "pandas groupby sum of weight per region and answer / the region's total weight; scipy.stats.chi2_contingency(unweighted counts, correction=False)"}

# 2. election results: votes per party in districts
g = np.random.default_rng(91002); rows = []
for k in range(6):
    tot = int(g.integers(20000, 60000)); sh = g.dirichlet([4, 3, 1.5, 1])
    for party, s_ in zip(["Party A", "Party B", "Party C", "Party D"], sh): rows.append([f"District {k+1}", party, int(tot * s_)])
c = table(["district", "party", "votes"], rows); d = frame(c)
t = d.pivot(index="district", columns="party", values="votes"); sh = (t.T / t.sum(axis=1)).T
chi = stats.chi2_contingency(t.values, correction=False)
OUT["election"] = {"csv": c, "share": {r: {k: float(sh.loc[r, k]) for k in sh.columns} for r in sh.index}, "chi2": {"stat": float(chi.statistic), "p": float(chi.pvalue), "df": int(chi.dof)},
                   "how": "pandas pivot (district x party) and row shares; scipy.stats.chi2_contingency(correction=False)"}

# 3. a benchmark: four methods on six data sets, four runs each; the data sets differ in size
g = np.random.default_rng(91003); rows = []
for ds, sc in [("small", 0.5), ("medium", 2), ("large", 9), ("sparse", 3), ("dense", 6), ("text", 4)]:
    for m, f in [("baseline", 1.0), ("method_a", 0.9), ("method_b", 0.85), ("method_c", 0.95)]:   # (close methods: the ranks disagree between data sets, so Friedman's Q is not its maximum)
        for rep in range(4): rows.append([m, ds, rep + 1, round(float(sc * f * g.lognormal(0, 0.12)), 3)])
c = table(["method", "dataset", "run", "time_s"], rows); d = frame(c)
mm = d.groupby(["dataset", "method"], sort=False)["time_s"].mean().unstack()
fr = stats.friedmanchisquare(*[mm[m].values for m in ["baseline", "method_a", "method_b", "method_c"]])
from statsmodels.stats.anova import AnovaRM
long = mm.reset_index().melt(id_vars="dataset", var_name="method", value_name="t")
a = AnovaRM(long, "t", "dataset", within=["method"]).fit().anova_table
# the Greenhouse-Geisser epsilon from the eigenvalues of the covariance of the methods' means, projected on orthonormal contrasts (the
# workspace's repeated-measures ANOVA reports the corrected p; statsmodels' AnovaRM gives F and the uncorrected p)
Y = mm[["baseline", "method_a", "method_b", "method_c"]].values; kk = Y.shape[1]; nn = Y.shape[0]
Cm = np.linalg.qr(np.vstack([np.ones(kk), np.eye(kk)[:-1] - np.eye(kk)[1:]]).T)[0][:, 1:]
lam = np.linalg.eigvalsh(Cm.T @ np.cov(Y, rowvar=False) @ Cm); eps = lam.sum() ** 2 / ((kk - 1) * (lam ** 2).sum())
Fv = float(a["F Value"].iloc[0])
OUT["benchmark"] = {"csv": c, "friedman": {"stat": float(fr.statistic), "p": float(fr.pvalue)}, "rmanova": {"F": Fv, "p": float(a["Pr > F"].iloc[0]), "gg": float(eps), "p_gg": float(stats.f.sf(Fv, eps * (kk - 1), eps * (kk - 1) * (nn - 1)))},
                    "how": "the mean time of each method on each data set (pandas); scipy.stats.friedmanchisquare; statsmodels AnovaRM on the same means (F, uncorrected p); the Greenhouse-Geisser epsilon (NumPy eigenvalues) and its p (scipy.stats.f.sf)"}

# 4. training curves: validation accuracy per epoch, three runs (seeds)
g = np.random.default_rng(91004)
OUT["training"] = {"csv": table(["run", "epoch", "val_accuracy"], [[f"seed {r+1}", ep, round(float(0.92 - 0.5 * np.exp(-ep / 6) + g.normal(0, 0.008)), 4)] for r in range(3) for ep in range(1, 21)])}

# 5. a confusion matrix written as counts
CLS = ["cat", "dog", "bird", "fish"]; M = np.array([[82, 9, 6, 3], [11, 77, 8, 4], [5, 7, 85, 3], [2, 3, 4, 91]])
c = table(["actual"] + CLS, [[CLS[i]] + [int(x) for x in M[i]] for i in range(4)])
truth = np.repeat(np.arange(4), M.sum(axis=1)); pred = np.concatenate([np.repeat(np.arange(4), M[i]) for i in range(4)])
cm = pd.crosstab(pd.Series(truth, name="t"), pd.Series(pred, name="p")).values
OUT["confusion"] = {"csv": c, "n": int(cm.sum()), "acc": float((truth == pred).mean()),
                    "recall": [float(((truth == k) & (pred == k)).sum() / (truth == k).sum()) for k in range(4)],
                    "precision": [float(((truth == k) & (pred == k)).sum() / (pred == k).sum()) for k in range(4)],
                    "how": "the matrix expanded to one (true, predicted) pair per case; accuracy = share of pairs that agree, recall and precision per class (NumPy); pandas.crosstab gives the matrix back: " + str(bool((cm == M).all()))}

# 6. weather stations with coordinates
g = np.random.default_rng(91006); rows = []
for s in range(25):
    lat = round(float(g.uniform(44.0, 49.5)), 4); lon = round(float(g.uniform(5.5, 15.5)), 4); el = int(g.uniform(100, 2400))
    rows.append([f"ST{s+1:03d}", lat, lon, el, round(float(600 + 0.55 * el + g.normal(0, 120)), 1)])
c = table(["station", "latitude", "longitude", "elevation_m", "rainfall_mm"], rows); d = frame(c)
pr = stats.pearsonr(d["elevation_m"], d["rainfall_mm"])
OUT["stations"] = {"csv": c, "pearson": {"r": float(pr.statistic), "p": float(pr.pvalue)}, "how": "scipy.stats.pearsonr(elevation_m, rainfall_mm): the two measurements left once latitude and longitude are coordinates"}

# 7. a light curve in magnitudes
g = np.random.default_rng(91007); tt = np.sort(g.uniform(60000, 60060, 80))
OUT["lightcurve"] = {"csv": table(["mjd", "mag_v", "mag_v_err"], [[round(float(tt[i]), 4), round(float(12.4 + 0.35 * np.sin(2 * np.pi * (tt[i] - 60000) / 5.37) + g.normal(0, 0.03)), 3), round(float(g.uniform(0.02, 0.05)), 3)] for i in range(80)])}

# 8. production batches
g = np.random.default_rng(91008)
OUT["batches"] = {"csv": table(["batch", "sample", "diameter_mm"], [[b + 1, s + 1, round(float(10 + (0.03 if b >= 15 else 0) + g.normal(0, 0.02)), 3)] for b in range(20) for s in range(5)])}

# 9. a cohort retention table (a triangle with blanks)
g = np.random.default_rng(91009); rows = []
for k in range(6):
    r_ = [100.0]
    for j in range(1, 6 - k): r_.append(round(r_[-1] * g.uniform(0.6, 0.85), 1))
    rows.append([f"2026-{k+1:02d}", int(g.integers(400, 1200))] + r_ + [None] * k)
OUT["retention"] = {"csv": table(["cohort", "users"] + [f"month_{j}" for j in range(6)], rows), "points": int(sum(6 - k for k in range(6)))}

# 10. daily prices with the volume
g = np.random.default_rng(91010); rows = []; px = 50.0; d0 = datetime.date(2026, 1, 5); k = 0
while len(rows) < 40:
    day = d0 + datetime.timedelta(days=k); k += 1
    if day.weekday() >= 5: continue
    o = px * (1 + g.normal(0, 0.004)); cl = o * (1 + g.normal(0.0005, 0.015)); h = max(o, cl) * 1.004; lo = min(o, cl) * 0.996
    rows.append([day.isoformat(), round(o, 2), round(h, 2), round(lo, 2), round(cl, 2), int(g.integers(80000, 400000))]); px = cl
OUT["prices"] = {"csv": table(["date", "open", "high", "low", "close", "volume"], rows)}

# 11. word frequencies with their rank
WORDS = ["the", "of", "and", "to", "in", "a", "is", "that", "for", "it", "as", "was", "with", "be", "by", "on", "not", "this", "are", "or"]
g = np.random.default_rng(91011); fr_ = sorted({int(60000 / (k + 1) ** 1.05 * g.uniform(0.95, 1.05)) for k in range(len(WORDS))}, reverse=True)
OUT["words"] = {"csv": table(["rank", "word", "frequency"], [[k + 1, WORDS[k], fr_[k]] for k in range(len(fr_))])}

# 12. population counts by age band and sex
AGES = ["0-14", "15-24", "25-34", "35-44", "45-54", "55-64", "65-74", "75-84", "85+"]
g = np.random.default_rng(91012); rows = [[a, int(g.integers(9000, 15000) * (1.0 if i < 6 else 0.75 ** (i - 5))), int(g.integers(9000, 15000) * (1.0 if i < 6 else 0.8 ** (i - 5)))] for i, a in enumerate(AGES)]
chi = stats.chi2_contingency(np.array([r[1:] for r in rows]), correction=False)
OUT["agesex"] = {"csv": table(["age_group", "male", "female"], rows), "chi2": {"stat": float(chi.statistic), "p": float(chi.pvalue), "df": int(chi.dof)}, "how": "scipy.stats.chi2_contingency(age x sex, correction=False)"}

# 13. deaths and population by region and age band
g = np.random.default_rng(91013); rows = []
for reg, sc in [("Region A", 1.0), ("Region B", 1.15)]:
    for i, a in enumerate(AGES):
        pop = int(g.integers(20000, 60000)); rows.append([reg, a, int(g.poisson(0.0004 * np.exp(0.45 * i) * sc * pop)), pop])
c = table(["region", "age_group", "deaths", "population"], rows); d = frame(c)
OUT["deaths"] = {"csv": c, "rate": [float(x) for x in d["deaths"] / d["population"] * 100000], "how": "pandas: deaths / population * 100000 per row"}

# 14. reaction times per item and participant
g = np.random.default_rng(91014); rows = []
for p in range(12):
    base = g.normal(610, 55)
    for it in range(16):
        cnd = "related" if (it + p) % 2 == 0 else "unrelated"
        rows.append([f"P{p+1:02d}", f"item{it+1:02d}", cnd, float(np.round(base + (0 if cnd == "related" else 38) + g.normal(0, 25) + g.lognormal(3.3, 0.5)))])
c = table(["participant", "item", "prime", "rt_ms"], rows); d = frame(c)
pm = d.groupby(["participant", "prime"])["rt_ms"].mean().unstack()
tr = stats.ttest_rel(pm["related"], pm["unrelated"])
OUT["rtitems"] = {"csv": c, "paired": {"stat": float(tr.statistic), "p": float(tr.pvalue)}, "how": "pandas mean per participant and prime; scipy.stats.ttest_rel(related, unrelated)"}

# 15. an A/B test
g = np.random.default_rng(91015); rows = []
for dev in ["desktop", "mobile", "tablet"]:
    for v, p in [("A", 0.041), ("B", 0.049)]:
        n = int(g.integers(3000, 9000)); rows.append([v, dev, n, int(g.binomial(n, p))])
c = table(["variant", "device", "visitors", "conversions"], rows); d = frame(c)
s_ = d.groupby("variant")[["conversions", "visitors"]].sum()
OUT["abtest"] = {"csv": c, "rate": {k: float(s_.loc[k, "conversions"] / s_.loc[k, "visitors"]) for k in s_.index}, "how": "pandas: pooled conversions / visitors per variant"}

# 16. sales by month and product (long)
g = np.random.default_rng(91016); rows = []
for m in range(1, 13):
    for pr_, base in [("Basic", 400), ("Plus", 220), ("Pro", 90)]: rows.append([f"2025-{m:02d}", pr_, int(base * (1 + 0.15 * np.sin(2 * np.pi * m / 12)) * g.uniform(0.9, 1.1))])
OUT["sales"] = {"csv": table(["month", "product", "units_sold"], rows)}

# 17. a latitudinal gradient: species richness per site against latitude (the only other number besides the coordinates)
g = np.random.default_rng(91017); rows = []
for s_ in range(28):
    lat = round(float(g.uniform(-10.0, 60.0)), 3); lon = round(float(g.uniform(-80.0, 30.0)), 3)
    rows.append([f"Site {s_+1}", lat, lon, int(max(3, round(120 - 1.4 * abs(lat) + g.normal(0, 9))))])
c = table(["site", "latitude", "longitude", "species_richness"], rows); d = frame(c)
pr = stats.pearsonr(d["latitude"], d["species_richness"]); lr = stats.linregress(d["latitude"], d["species_richness"])
OUT["gradient"] = {"csv": c, "pearson": {"r": float(pr.statistic), "p": float(pr.pvalue)}, "lin": {"slope": float(lr.slope), "intercept": float(lr.intercept), "p": float(lr.pvalue)},
                   "how": "scipy.stats.pearsonr and scipy.stats.linregress(latitude, species_richness): the classic latitudinal gradient"}

p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref-fields4.json")
with open(p, "w", encoding="utf-8") as f:
    json.dump(OUT, f, indent=1, sort_keys=True); f.write("\n")
for k, v in OUT.items():
    print(k, json.dumps({kk: vv for kk, vv in v.items() if kk != "csv"}, sort_keys=True))
