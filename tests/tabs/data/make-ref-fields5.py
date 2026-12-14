"""Reference values for check-fields5.js (round datalab11, 2026-12-11): survey and economics layouts, each offered with one button.

Usage: python -I make-ref-fields5.py > ref-fields5.json   (NumPy; no network). Every table is made up here, from fixed seeds.
For each table: its CSV text, and what NumPy computes on it (weighted counts and shares, the weighted n, Kish's effective n, the shares a
report gives, the flows of a matrix without its margins, the means of scale items without the answers off the scale).
"""
import csv, io, json
import numpy as np


def text(header, rows):
    f = io.StringIO(); w = csv.writer(f, lineterminator="\n"); w.writerow(header)
    for r in rows:
        w.writerow(r)
    return f.getvalue().rstrip("\n")


def g(x, nd=4):
    s = repr(round(float(x), nd))
    return s[:-2] if s.endswith(".0") else s


R = {}
AGREE = ["Strongly agree", "Agree", "Neither agree nor disagree", "Disagree", "Strongly disagree"]

# ---- a poll with an id column, an answer and a weight named Weight (offered: wt) ----
r = np.random.default_rng(51101); n = 160
reg = r.choice(["North", "South", "East", "West"], n); resp = r.choice(["Support", "Oppose", "Not sure"], n, p=[.45, .38, .17])
w = np.exp(r.normal(0, .35, n)); w = w / w.mean(); ws = [g(x) for x in w]; wn = np.array([float(x) for x in ws])
R["poll"] = {"csv": text(["ID", "Response", "Region", "Weight"], [[i + 1, resp[i], reg[i], ws[i]] for i in range(n)])}
regs = list(dict.fromkeys(reg)); ans = list(dict.fromkeys(resp))
M = {a: {b: float(wn[(reg == a) & (resp == b)].sum()) for b in ans} for a in regs}
R["poll"].update(weighted_count=M, weighted_share={a: {b: M[a][b] / sum(M[a].values()) for b in ans} for a in regs},
                 rows={a: int((reg == a).sum()) for a in regs}, weighted_n=float(wn.sum()), kish=float(wn.sum() ** 2 / (wn ** 2).sum()), n=n)

# ---- answers on a scale with a weight named Gewicht (offered: wt) ----
r = np.random.default_rng(51102); n = 150
grp = r.choice(["Group A", "Group B", "Group C"], n); tr = r.choice(AGREE, n, p=[.2, .3, .2, .2, .1])
w = np.exp(r.normal(0, .3, n)); w = w / w.mean(); ws = [g(x) for x in w]; wn = np.array([float(x) for x in ws])
R["gewicht"] = {"csv": text(["resp", "group", "trust_in_science", "Gewicht"], [[i + 1, grp[i], tr[i], ws[i]] for i in range(n)])}
lev = AGREE[::-1]  # the scale's order, lowest first
R["gewicht"].update(weighted_n=float(wn.sum()), kish=float(wn.sum() ** 2 / (wn ** 2).sum()), n=n)
sc = np.array([lev.index(x) + 1 for x in tr], float)  # the scale read as 1 (Strongly disagree) to 5 (Strongly agree)
R["gewicht"].update(by_group={a: {"n": int((grp == a).sum()), "mean": float(sc[grp == a].mean()), "wmean": float((wn[grp == a] * sc[grp == a]).sum() / wn[grp == a].sum()),
                                  "kish": float(wn[grp == a].sum() ** 2 / (wn[grp == a] ** 2).sum())} for a in sorted(set(grp))})

# ---- a survey tool's cross-tab report (offered: xtab) ----
cols = ["Total", "Men", "Women", "18-34", "35-54", "55+"]
r = np.random.default_rng(51103)
opts = AGREE + ["Don't know"]
P = np.array([r.dirichlet(np.ones(len(opts)) * 3) for _ in cols]).T
pc = np.round(100 * P).astype(int)
for j in range(len(cols)):  # rounded shares that add up to 100 as reports print them
    pc[np.argmax(pc[:, j]), j] += 100 - pc[:, j].sum()
rows = [["Base", 1012, 498, 514, 301, 362, 349], ["Unweighted base", 1000, 476, 524, 280, 370, 350]]
rows += [[o] + [str(pc[i, j]) + "%" for j in range(len(cols))] for i, o in enumerate(opts)]
rows += [["Net: agree"] + [str(pc[0, j] + pc[1, j]) + "%" for j in range(len(cols))], ["Net: disagree"] + [str(pc[3, j] + pc[4, j]) + "%" for j in range(len(cols))]]
R["report"] = {"csv": text(["", *cols], rows), "answers": opts, "groups": cols[1:], "total": "Total", "shares": {c: [int(pc[i, j]) for i in range(len(opts))] for j, c in enumerate(cols)},
               "base": ["Base", "Unweighted base"], "net": ["Net: agree", "Net: disagree"]}

# ---- movers between regions: '-' diagonal, a Total row and column (offered: od) ----
r = np.random.default_rng(51104); Pl = ["North", "South", "East", "West", "Central"]
Mf = r.integers(50, 900, (5, 5)); np.fill_diagonal(Mf, 0)
rows = [[Pl[i]] + ["-" if i == j else int(Mf[i, j]) for j in range(5)] + [int(Mf[i].sum())] for i in range(5)]
rows.append(["Total"] + [int(Mf[:, j].sum()) for j in range(5)] + [int(Mf.sum())])
fl = sorted([(int(Mf[i, j]), Pl[i], Pl[j]) for i in range(5) for j in range(5) if i != j], key=lambda t: -t[0])
R["flows"] = {"csv": text(["Origin \\ Destination", *Pl, "Total"], rows), "places": Pl, "matrix": [[None if i == j else int(Mf[i, j]) for j in range(5)] for i in range(5)],
              "top3": [[a, b, v] for v, a, b in fl[:3]], "flows": len(fl)}

# ---- scale items with codes 98 and 99 (offered: offsc) ----
r = np.random.default_rng(51105); n = 140
items = {k: r.choice([1, 2, 3, 4, 5, 98, 99], n, p=[.12, .2, .3, .2, .1, .05, .03]) for k in ["trust_1", "trust_2", "trust_3"]}
grp = np.array(["A", "B"] * (n // 2))
R["codes"] = {"csv": text(["id", "group", *items], [[i + 1, grp[i], *[int(items[k][i]) for k in items]] for i in range(n)])}
R["codes"].update(mean_kept={k: float(v[v < 90].mean()) for k, v in items.items()}, mean_all={k: float(v.mean()) for k, v in items.items()},
                  kept={k: int((v < 90).sum()) for k, v in items.items()}, codes={k: {"98": int((v == 98).sum()), "99": int((v == 99).sum())} for k, v in items.items()},
                  mean_kept_by_group={k: {a: float(v[(v < 90) & (grp == a)].mean()) for a in ["A", "B"]} for k, v in items.items()})

# ---- agree items with Don't know and Prefer not to say (offered: offsc) ----
r = np.random.default_rng(51106); n = 120
off = ["Don't know", "Prefer not to say"]
its = {k: r.choice(AGREE + off, n, p=[.17, .3, .2, .13, .1, .07, .03]) for k in ["q1", "q2"]}
R["words"] = {"csv": text(["respondent", *its], [[i + 1, *[its[k][i] for k in its]] for i in range(n)])}
R["words"].update(off={k: {o: int((v == o).sum()) for o in off if (v == o).sum()} for k, v in its.items()}, answered={k: int(len(v)) for k, v in its.items()},
                  scale_counts={k: {L: int((v == L).sum()) for L in AGREE} for k, v in its.items()})

# ---- look-alikes that must get no offer (a mass named Gewicht beside a treatment; a correlation matrix; a composition without signs) ----
r = np.random.default_rng(51107)
R["lab_weight"] = {"csv": text(["id", "treatment", "response", "Gewicht"], [[i + 1, ["control", "treated"][i % 2], ["yes", "no"][int(r.integers(0, 2))], g(r.normal(1.0, .12), 3)] for i in range(40)])}
A = r.normal(0, 1, (40, 5)); Cm = np.corrcoef(A.T); V = ["height", "mass", "age", "income", "score"]
R["corr"] = {"csv": text(["variable", *V], [[V[a]] + [g(Cm[a, b], 3) for b in range(5)] for a in range(5)])}
R["composition"] = {"csv": text(["fraction", "Sample 1", "Sample 2", "Sample 3"], [["sand", 40, 35, 52], ["silt", 38, 41, 30], ["clay", 22, 24, 18]])}
# ---- round 11b (2026-12-11) ----
# a 5-point agree scale (its own midpoint) with Not sure and No opinion: offered as off the scale
r = np.random.default_rng(51108); n = 160; mid = ["Not sure", "No opinion"]
its = {k: r.choice(AGREE + mid, n, p=[.15, .25, .2, .15, .1, .09, .06]) for k in ["q1", "q2"]}
R["notsure"] = {"csv": text(["respondent", "group", *its], [[i + 1, ["A", "B"][i % 2], *[its[k][i] for k in its]] for i in range(n)])}
R["notsure"].update(off={k: {o: int((v == o).sum()) for o in mid if (v == o).sum()} for k, v in its.items()}, answered={k: int(len(v)) for k, v in its.items()},
                    scale_counts={k: {L: int((v == L).sum()) for L in AGREE} for k, v in its.items()})
# satisfaction with N/A answers: the count said in a note
r = np.random.default_rng(51109); n = 150; SAT = ["Very satisfied", "Satisfied", "Neutral", "Dissatisfied", "Very dissatisfied"]
sat = r.choice(SAT + ["N/A"], n, p=[.2, .3, .2, .1, .1, .1])
R["na"] = {"csv": text(["patient", "clinic", "satisfaction"], [[i + 1, ["Clinic A", "Clinic B"][i % 2], sat[i]] for i in range(n)]), "na": int((sat == "N/A").sum()), "answered": n}
# a centered scale (-3 to +3): no offer (its negative half is the scale's own)
r = np.random.default_rng(51110); n = 120
R["centered"] = {"csv": text(["id", "group", "q1", "q2"], [[i + 1, ["A", "B"][i % 2], int(r.integers(-3, 4)), int(r.integers(-3, 4))] for i in range(n)])}
# a confusion matrix with a first column named cell type: the neutral square table, its largest cells off the diagonal
P = ["T cell", "B cell", "NK cell", "Monocyte"]; r = np.random.default_rng(51111); M = r.integers(0, 12, (4, 4)) + np.diag(r.integers(40, 120, 4))
cells = sorted([(int(M[i, j]), P[i], P[j]) for i in range(4) for j in range(4) if i != j], key=lambda t: -t[0])
R["confusion"] = {"csv": text(["cell type", *P], [[P[i]] + [int(x) for x in M[i]] for i in range(4)]), "names": P, "top3": [[a, b, v] for v, a, b in cells[:3]], "cells": len(cells)}
# relative abundance in % (parts of a whole, no survey sign): offered in neutral words
r = np.random.default_rng(51112); taxa = ["Bacteroides", "Prevotella", "Faecalibacterium", "Ruminococcus", "Other"]
Mc = np.array([r.dirichlet(np.ones(5) * 2) for _ in range(3)]).T; pc = np.round(100 * Mc).astype(int)
for j in range(3):
    pc[np.argmax(pc[:, j]), j] += 100 - pc[:, j].sum()
R["composition_pct"] = {"csv": text(["Taxon", "Sample 1", "Sample 2", "Sample 3"], [[t] + [str(pc[i, j]) + "%" for j in range(3)] for i, t in enumerate(taxa)]),
                        "parts": taxa, "samples": ["Sample 1", "Sample 2", "Sample 3"], "shares": {f"Sample {j + 1}": [int(pc[i, j]) for i in range(5)] for j in range(3)}}
# ---- round 11c (2026-12-11) ----
# a cross-tab report with one decimal (8.4%): the stacked bars hold the shares as the file gives them
cols = ["Total", "Urban", "Rural"]; r = np.random.default_rng(51113); opts = ["Very likely", "Likely", "Unlikely", "Very unlikely", "Don't know"]
P = np.array([r.dirichlet(np.ones(len(opts)) * 3) for _ in cols]).T; pt = np.round(1000 * P).astype(int)
for j in range(len(cols)):  # shares in tenths that add up to 100.0
    pt[np.argmax(pt[:, j]), j] += 1000 - pt[:, j].sum()
dec = lambda t: f"{t // 10}.{t % 10}"
rows = [["Base", 1200, 640, 560]] + [[o] + [dec(int(pt[i, j])) + "%" for j in range(len(cols))] for i, o in enumerate(opts)]
R["report_dec"] = {"csv": text(["", *cols], rows), "answers": opts, "groups": cols[1:], "shares": {c: [float(dec(int(pt[i, j]))) for i in range(len(opts))] for j, c in enumerate(cols)}}
# ---- round 11d (2026-12-11) ----
# flows rounded to hundreds, the totals rounded by themselves (official style): the Total row and column are set apart, the largest flows from the cells
r = np.random.default_rng(51121); Pl = ["North", "South", "East", "West", "Central", "Coast"]
Mx = r.uniform(0, 90000, (6, 6)); np.fill_diagonal(Mx, 0); Mr = (np.round(Mx / 100) * 100).astype(int)
rows = [[Pl[i]] + ["-" if i == j else int(Mr[i, j]) for j in range(6)] + [int(round(Mx[i].sum() / 100) * 100)] for i in range(6)]
rows.append(["Total"] + [int(round(Mx[:, j].sum() / 100) * 100) for j in range(6)] + [int(round(Mx.sum() / 100) * 100)])
fl = sorted([(int(Mr[i, j]), Pl[i], Pl[j]) for i in range(6) for j in range(6) if i != j], key=lambda t: -t[0])
R["flows_rounded"] = {"csv": text(["Origin", *Pl, "Total"], rows), "places": Pl, "top3": [[a, b, v] for v, a, b in fl[:3]], "flows": len(fl),
                      "exact": all(rows[i][-1] == sum(Mr[i]) for i in range(6))}
# ---- round 11e (2026-12-12) ----
# a place named World among the places (its row and column near nothing like the sums) beside a real Total row and column: World stays a place, Total is set apart
r = np.random.default_rng(51131); Pw = ["North", "South", "East", "West", "World"]
Mw = r.integers(200, 9000, (5, 5)); np.fill_diagonal(Mw, 0)
rows = [[Pw[i]] + ["-" if i == j else int(Mw[i, j]) for j in range(5)] + [int(Mw[i].sum())] for i in range(5)]
rows.append(["Total"] + [int(Mw[:, j].sum()) for j in range(5)] + [int(Mw.sum())])
fw = sorted([(int(Mw[i, j]), Pw[i], Pw[j]) for i in range(5) for j in range(5) if i != j], key=lambda t: -t[0])
R["flows_world"] = {"csv": text(["Origin", *Pw, "Total"], rows), "places": Pw, "top3": [[a, b, v] for v, a, b in fw[:3]], "flows": len(fw)}
# flows rounded to thousands with margins named Gesamt, rounded by themselves: Gesamt set apart (the unit read from the margins' own numbers)
r = np.random.default_rng(51132); Pg = ["Nord", "Süd", "Ost", "West", "Mitte"]
Xg = r.uniform(0, 400000, (5, 5)); np.fill_diagonal(Xg, 0); Mg = (np.round(Xg / 1000) * 1000).astype(int)
rows = [[Pg[i]] + ["-" if i == j else int(Mg[i, j]) for j in range(5)] + [int(round(Xg[i].sum() / 1000) * 1000)] for i in range(5)]
rows.append(["Gesamt"] + [int(round(Xg[:, j].sum() / 1000) * 1000) for j in range(5)] + [int(round(Xg.sum() / 1000) * 1000)])
fg = sorted([(int(Mg[i, j]), Pg[i], Pg[j]) for i in range(5) for j in range(5) if i != j], key=lambda t: -t[0])
R["flows_gesamt"] = {"csv": text(["Herkunft", *Pg, "Gesamt"], rows), "places": Pg, "top3": [[a, b, v] for v, a, b in fg[:3]], "flows": len(fg),
                     "exact": all(rows[i][-1] == sum(Mg[i]) for i in range(5))}
# ---- round 11f (2026-12-12) ----
# a poll weighted by expansion weights (each respondent stands for 300 to 3,000 people) named expansion_factor, beside an id and a yes/no answer:
# offered at any size (a name that can only mean a survey weight); pressed, the shares of smoker are weighted by it
r = np.random.default_rng(51141); n = 240
reg = r.choice(["North", "South", "East"], n); sm = r.choice(["yes", "no"], n, p=[.3, .7])
w = np.exp(r.normal(0, .5, n)); w = np.round(w / w.mean() * 1400, 1); ws = [g(x, 1) for x in w]; wn = np.array([float(x) for x in ws])
R["poll_expansion"] = {"csv": text(["id", "region", "smoker", "expansion_factor"], [[i + 1, reg[i], sm[i], ws[i]] for i in range(n)])}
regs = list(dict.fromkeys(reg)); ans = list(dict.fromkeys(sm))
M = {a: {b: float(wn[(reg == a) & (sm == b)].sum()) for b in ans} for a in regs}
R["poll_expansion"].update(weighted_count=M, weighted_share={a: {b: M[a][b] / sum(M[a].values()) for b in ans} for a in regs},
                           weighted_n=float(wn.sum()), kish=float(wn.sum() ** 2 / (wn ** 2).sum()), n=n, cv=float(wn.std(ddof=1) / wn.mean()))
# a yes/no column merely NAMED respondent (a responder flag) beside a final weight in kilograms: no respondent column, nothing applied or offered
r = np.random.default_rng(51142); n = 150
R["resp_flag"] = {"csv": text(["patient_id", "respondent", "final weight"], [[i + 1, ["yes", "no"][int(r.integers(0, 2))], g(abs(r.normal(72, 12)), 1)] for i in range(n)])}
# flows with a Total row holding one wrong cell beside a Total column that adds up: Total is set apart on both sides, the note gives the size
r = np.random.default_rng(51143); Pt = ["Lund", "Oslo", "Riga", "Kiel"]
Mt = r.integers(5, 90, (4, 4)); np.fill_diagonal(Mt, 0); cs = [int(Mt[:, j].sum()) for j in range(4)]; wrong = 2; cs_bad = list(cs); cs_bad[wrong] = cs[wrong] + 45
rows = [[Pt[i]] + ["-" if i == j else int(Mt[i, j]) for j in range(4)] + [int(Mt[i].sum())] for i in range(4)]
rows.append(["Total"] + cs_bad + [int(Mt.sum())])
ft = sorted([(int(Mt[i, j]), Pt[i], Pt[j]) for i in range(4) for j in range(4) if i != j], key=lambda t: -t[0])
R["flows_typo"] = {"csv": text(["Origin", *Pt, "Total"], rows), "places": Pt, "top3": [[a, b, v] for v, a, b in ft[:3]], "flows": len(ft), "off": {"in": Pt[wrong], "by": 45}}
# a count table with its own n column beside a survey weight: the counts come from n, no weight applied or offered, one plain line says so
r = np.random.default_rng(51144); n = 120
rows = [[i + 1, ["North", "South", "East"][int(r.integers(0, 3))], ["Party A", "Party B", "Party C"][int(r.integers(0, 3))], int(r.integers(1, 4)), g(r.uniform(.6, 1.6), 3)] for i in range(n)]
cnt = {}
for r0 in rows:
    cnt[r0[1] + "|" + r0[2]] = cnt.get(r0[1] + "|" + r0[2], 0) + r0[3]
R["ncount"] = {"csv": text(["id", "region", "vote", "n", "survey_weight"], rows), "counts": cnt}
# ---- round 11h (2026-12-12) ----
# a poll beside a respondent column: region, satisfied (Very / Somewhat / Not) and a final weight of expansion values with a low coefficient of
# variation (not applied by itself): offered; pressed, the shares of satisfied in each region are weighted by it
r = np.random.default_rng(51151); n = 220
reg = r.choice(["North", "South", "East", "West"], n); sa = r.choice(["Very", "Somewhat", "Not"], n, p=[.35, .45, .2])
w = 1500 * np.exp(r.normal(0, .2, n)); ws = [g(x, 2) for x in w]; wn = np.array([float(x) for x in ws])
R["satisfied_poll"] = {"csv": text(["respondent", "region", "satisfied", "final weight"], [[3001 + i, reg[i], sa[i], ws[i]] for i in range(n)])}
regs = list(dict.fromkeys(reg)); ans = list(dict.fromkeys(sa))
M = {a: {b: float(wn[(reg == a) & (sa == b)].sum()) for b in ans} for a in regs}
R["satisfied_poll"].update(weighted_count=M, weighted_share={a: {b: M[a][b] / sum(M[a].values()) for b in ans} for a in regs},
                           weighted_n=float(wn.sum()), kish=float(wn.sum() ** 2 / (wn ** 2).sum()), n=n, cv=float(wn.std(ddof=1) / wn.mean()))
print(json.dumps(R, indent=1))
