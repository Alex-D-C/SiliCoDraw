"""Reference values for check-fields6.js and node-sweep.js NUMS6 (round datalab12, 2026-12-12): the counts and shares of one answer, a site
as the group of a poll, the first reading while a weight question is pending, answers on a scale read as answers.

Usage: python -I make-ref-fields6.py > ref-fields6.json   (NumPy; no network). Every table is made up here, from fixed seeds.
For each table: its CSV text, and what NumPy computes on it (the count and share of each answer; with a weight the weighted count and share,
the weighted n and Kish's effective n (sum w)^2 / sum w^2; rows with a blank answer or without a usable weight left out; counts by group).
"""
import csv, io, json
import numpy as np


def text(header, rows):
    f = io.StringIO(); w = csv.writer(f, lineterminator="\n"); w.writerow(header)
    for r in rows:
        w.writerow(r)
    return f.getvalue().rstrip("\n")


def g(x, nd=3):
    s = repr(round(float(x), nd))
    return s[:-2] if s.endswith(".0") else s


def wts(r, n):
    w = np.exp(r.normal(0, .35, n)); w = w / w.mean(); return [g(x) for x in w]


def one(ans, ws=None):
    """count and share of each answer (in order of first appearance; the program's order is checked by label), weighted when ws is given"""
    keep = [i for i, a in enumerate(ans) if a != "" and (ws is None or (ws[i] != "" and float(ws[i]) > 0))]
    a = np.array([ans[i] for i in keep]); w = np.array([float(ws[i]) for i in keep]) if ws is not None else np.ones(len(keep))
    L = list(dict.fromkeys(a.tolist()))
    out = {"labels": L, "n": {k: int((a == k).sum()) for k in L}, "N": int(len(a)), "share": {k: float((a == k).sum() / len(a)) for k in L},
           "miss": int(sum(1 for x in ans if x == "")), "noW": int(sum(1 for i, x in enumerate(ans) if x != "" and ws is not None and (ws[i] == "" or float(ws[i]) <= 0)))}
    if ws is not None:
        out.update(w={k: float(w[a == k].sum()) for k in L}, wshare={k: float(w[a == k].sum() / w.sum()) for k in L}, WN=float(w.sum()), kish=float(w.sum() ** 2 / (w ** 2).sum()))
    return out


def xt(rows_, cols_, ws=None):
    R_ = list(dict.fromkeys(rows_)); K_ = list(dict.fromkeys(cols_)); rr = np.array(rows_); cc = np.array(cols_)
    w = np.array([float(x) for x in ws]) if ws is not None else np.ones(len(rr))
    return {"count": {a: {b: int(((rr == a) & (cc == b)).sum()) for b in K_} for a in R_},
            "weighted": {a: {b: float(w[(rr == a) & (cc == b)].sum()) for b in K_} for a in R_}}


R = {}
AGREE = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"]

# ---- one answer beside a respondent column, a few blank (offered: one) ----
r = np.random.default_rng(61201); n = 72
ap = r.choice(["Approve", "Disapprove", "Unsure"], n, p=[.48, .37, .15]).tolist()
for i in (5, 17, 40):
    ap[i] = ""
R["one_plain"] = {"csv": text(["respondent", "approve"], [["R%d" % (i + 1), ap[i]] for i in range(n)])}
R["one_plain"].update(one(ap))

# ---- one answer beside a voter id and a weight, one weight missing (offered: one, wt) ----
r = np.random.default_rng(61202); n = 120
pa = r.choice(["Party A", "Party B", "Party C", "Party D"], n, p=[.34, .29, .22, .15]).tolist(); ws = wts(r, n)
ws[11] = ""; pa[30] = ""
R["one_weight"] = {"csv": text(["voter_id", "party", "weight"], [["V%03d" % (i + 1), pa[i], ws[i]] for i in range(n)])}
R["one_weight"].update(one(pa, ws))
wk = [float(x) for x in ws if x != ""]   # (the weight line counts every row with a usable weight, answered or not)
R["one_weight"].update(col_weighted_n=float(sum(wk)), col_kish=float(sum(wk) ** 2 / sum(x * x for x in wk)), col_rows=len(wk))

# ---- a clinic as the group of a poll, with a final weight (offered: grp) ----
r = np.random.default_rng(61203); n = 140
cl = r.choice(["Clinic A", "Clinic B", "Clinic C", "Clinic D"], n).tolist(); im = r.choice(["yes", "no"], n, p=[.6, .4]).tolist(); ws = wts(r, n)
R["clinic"] = {"csv": text(["respondent", "clinic", "improved", "final weight"], [["R%d" % (i + 1), cl[i], im[i], ws[i]] for i in range(n)])}
R["clinic"].update(xt(cl, im, ws), weighted_n=float(sum(float(x) for x in ws)))

# ---- a weight question pending: region and vote beside a respondent column and a weight (the first reading counts vote by region, unweighted;
#      pressed, weighted) ----
r = np.random.default_rng(61204); n = 150
rg = r.choice(["North", "East", "South", "West"], n).tolist(); vo = r.choice(["Party A", "Party B", "Party C"], n).tolist(); ws = wts(r, n)
R["pending"] = {"csv": text(["respondent", "region", "vote", "weight"], [["R%d" % (i + 1), rg[i], vo[i], ws[i]] for i in range(n)])}
R["pending"].update(xt(rg, vo, ws), weighted_n=float(sum(float(x) for x in ws)), kish=float(sum(float(x) for x in ws) ** 2 / sum(float(x) ** 2 for x in ws)))

# ---- one answer on a word scale by group, respondent ids in order (offered: lik; the first reading draws it as dots) ----
r = np.random.default_rng(61205); n = 60
gr = ["Group A" if i < n // 2 else "Group B" for i in range(n)]; ag = r.choice(AGREE, n, p=[.1, .2, .25, .3, .15]).tolist()
R["scale_one"] = {"csv": text(["respondent", "group", "agreement"], [["R%02d" % (i + 1), gr[i], ag[i]] for i in range(n)])}
R["scale_one"].update(xt(gr, ag), scale=AGREE)

# ---- four items rated 1 to 5 beside a respondent column and a weight (offered: wt; pressed, the Likert shares weighted, the item analysis unweighted) ----
r = np.random.default_rng(61206); n = 90
rg = r.choice(["North", "South", "East"], n).tolist(); ws = wts(r, n); its = [[int(x) for x in r.integers(1, 6, n)] for _ in range(4)]
R["scale_items"] = {"csv": text(["respondent", "region", "q1", "q2", "q3", "q4", "weight"], [["R%d" % (i + 1), rg[i]] + [its[k][i] for k in range(4)] + [ws[i]] for i in range(n)])}

# ---- (12b) answers in words on a scale beside a respondent column, a clinic and a weight (offered: grp; pressed, the answers COUNTED by clinic,
#      weighted: the shares of each answer by clinic) ----
SAT = ["Very dissatisfied", "Dissatisfied", "Neither", "Satisfied", "Very satisfied"]
r = np.random.default_rng(61207); n = 130
cl = r.choice(["C1", "C2", "C3"], n).tolist(); vo = r.choice(SAT, n).tolist(); ws = wts(r, n)
R["clinic_words"] = {"csv": text(["respondent", "clinic", "vote", "weight"], [["R%04d" % (i + 1), cl[i], vo[i], ws[i]] for i in range(n)])}
R["clinic_words"].update(xt(cl, vo, ws), scale=SAT)

# ---- (12b) one answer in words on a scale by store beside an id and a survey_weight (applied as before; offered: lik; pressed, the stacked
#      shares weighted the same in the panel and in a placed plot) ----
r = np.random.default_rng(61208); n = 240
st_ = r.choice(["S1", "S2", "S3"], n).tolist(); q1 = r.choice(SAT, n).tolist(); ws = wts(r, n)
R["lik_weight"] = {"csv": text(["resp_id", "store", "q1", "survey_weight"], [[1000 + i, st_[i], q1[i], ws[i]] for i in range(n)])}
R["lik_weight"].update(xt(st_, q1, ws), scale=SAT)

# ---- (12c) answers in words on a scale by site, two rows per site in turn and respondent ids in order (the first reading draws them as a trace
#      over the ids), a final weight (offered: grp; pressed, the shares of each answer by site as stacked bars, weighted, whatever the first plot was) ----
r = np.random.default_rng(61210); n = 150
si = [["Site A", "Site B", "Site C"][(i // 2) % 3] for i in range(n)]; q5 = r.choice(AGREE, n).tolist(); ws = wts(r, n)
R["site_sorted"] = {"csv": text(["respondent_id", "site", "q5", "final weight"], [[2000 + i, si[i], q5[i], ws[i]] for i in range(n)])}
R["site_sorted"].update(xt(si, q5, ws), scale=AGREE)

# ---- (12b) a respondent number read by region beside a pweight: nothing on screen is weighted ----
r = np.random.default_rng(61209); n = 80
R["id_value"] = {"csv": text(["respondent", "region", "pweight"], [[i + 1, ["North", "South"][int(r.integers(0, 2))], g(r.lognormal(0, .3))] for i in range(n)])}

print(json.dumps(R, indent=1))
