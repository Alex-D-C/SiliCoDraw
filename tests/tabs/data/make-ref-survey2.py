"""Reference values for the Data workspace on survey exports, round 18 (item 87, round 18; 2026-12-08).

Writes ref-survey2.json into the folder given (default: this script's folder): made-up survey exports (as CSV text: check-survey2.js writes them
into its own fresh figures folder) and what pandas / NumPy / SciPy compute on them:
  qualtrics  a survey tool's export with three header rows: the question codes (StartDate ... ResponseId, Q1, Q2_1 ... Q2_6, Q3, Q4_1 ... Q4_5,
             Q5, Q6), the full question texts, and a row of import codes ({"ImportId":"QID2_1"}); eleven columns of response metadata (dates,
             an IP-like address in a documentation range, progress, duration, a response ID ...). Q1 the team (3), Q2_1 ... Q2_6 six statements on
             a 1-5 agreement scale, Q2_4 worded the other way (not named so); Q3 a check-all question written as one cell ("Email,Phone");
             Q4_1 ... Q4_5 a check-all question as one column per option (1 or blank); Q5 years worked; Q6 open text.
             Computed: Cronbach's alpha of Q2 as written and with Q2_4 flipped (6 - x), each item's correlation with the sum of the others
             (corrected item-total), the mean of the six items (Q2_4 flipped) per respondent, Kruskal-Wallis on Q2_1 by team; the share of
             respondents who chose each option of Q3 and of Q4 (of those who chose at least one), and the open text's word counts.
  monkey     another tool's export with two header rows: the questions on the first (a check-all question named once above its four option
             columns), the options and "Response" / "Open-Ended Response" on the second; metadata (Respondent ID, Collector ID, dates, IP
             Address). Check-all cells hold the option's text or nothing; satisfaction is written in words; an open-text column.
             Computed: the share choosing each option (of those who chose at least one), the counts of the satisfaction answers.
  forms      a form tool's export with one header row of full question texts: Timestamp, a role, a check-all question written "R, Python"
             (comma and space), a grid of four statements named "... [Statistics]" answered in agreement words, an open-text column mostly
             blank. Computed: the share choosing each tool; Kruskal-Wallis on the first grid statement (as ranks 1-5) by role; alpha of the grid.
  scale8     respondent, mode (online / in person), Q5_1 ... Q5_8 on a 1-7 scale, Q5_3 and Q5_6 worded the other way (not named so).
             Computed: alpha as written, each item's corrected item-total correlation, alpha with Q5_3 and Q5_6 flipped (8 - x), the scale
             score (mean of the items, those two flipped) per respondent, Mann-Whitney U and Welch's t on the score by mode.
  boxes01    id, age_group, uses_email ... uses_video (0 / 1 per option, a few blank rows): the share choosing each (of the rows that answered).
Every value is made up (fixed seed). pandas / NumPy / SciPy, reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-survey2.py
"""
import csv as csvmod, datetime, io, json, os, platform, sys, warnings
import numpy as np
import pandas as pd
import scipy
from scipy import stats

warnings.filterwarnings('ignore')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(8718)
ref = {'about': 'Made by make-ref-survey2.py (pandas, NumPy, SciPy); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'scipy': scipy.__version__, 'numpy': np.__version__, 'pandas': pd.__version__}}


def csv(rows):
    b = io.StringIO(); w = csvmod.writer(b, lineterminator='\n'); w.writerows(rows); return b.getvalue()


def alpha(X):
    X = np.asarray(X, float); k = X.shape[1]
    return float(k / (k - 1) * (1 - X.var(axis=0, ddof=1).sum() / X.sum(axis=1).var(ddof=1)))


def item_rest(X):
    X = np.asarray(X, float); tot = X.sum(axis=1)
    return [float(np.corrcoef(X[:, j], tot - X[:, j])[0, 1]) for j in range(X.shape[1])]


def shares(sets, opts):
    ans = [s for s in sets if s]
    return {o: 100 * sum(o in s for s in ans) / len(ans) for o in opts}, len(ans), {o: sum(o in s for s in ans) for o in opts}


def likert(n, k, rev, top, rng, shift=None):
    f = rng.normal(0, 1, n); out = []
    for i in range(n):
        row = []
        for j in range(k):
            m = (top + 1) / 2 + (0 if shift is None else shift[i]) + (-1 if j in rev else 1) * 0.95 * f[i] + rng.normal(0, 0.75)
            row.append(int(np.clip(np.round(m), 1, top)))
        out.append(row)
    return out


WORDS = ['quick', 'support', 'team', 'meeting', 'tools', 'schedule', 'office', 'training', 'clear', 'more', 'time', 'better', 'the', 'and', 'a',
         'remote', 'feedback', 'managers', 'listen', 'pay', 'parking', 'coffee', 'help', 'process', 'slow', 'new', 'system', 'works', 'well', 'too']


def sentence(rng, lo, hi):
    return ' '.join(rng.choice(WORDS, int(rng.integers(lo, hi + 1)))).capitalize() + '.'


# ---------- qualtrics ----------
N = 80
TEAMS = ['Sales', 'Research', 'Support']
team = [TEAMS[int(x)] for x in rng.choice(3, N, p=[0.35, 0.35, 0.30])]
shift = [{'Sales': 0.0, 'Research': 0.45, 'Support': -0.35}[t] for t in team]
Q2 = likert(N, 6, {3}, 5, rng, shift)
for i in (11, 52): Q2[i][2] = 0   # two blank answers
CH = ['Email', 'Phone', 'Chat', 'Video call']
q3 = []
for i in range(N):
    s = [o for o, p in zip(CH, [0.8, 0.5, 0.45, 0.2]) if rng.random() < p]
    q3.append(s if i not in (5, 30, 61) else [])
BEN = ['Gym', 'Childcare', 'Bike scheme', 'Language classes', 'Counseling']
q4 = []
for i in range(N):
    s = [o for o, p in zip(BEN, [0.55, 0.25, 0.4, 0.15, 0.3]) if rng.random() < p]
    if not s and rng.random() < 0.5: s = ['Gym']
    q4.append(s)
years = [int(x) for x in rng.integers(0, 25, N)]
q6 = [sentence(rng, 4, 22) if rng.random() < 0.7 else '' for _ in range(N)]
codes = ['StartDate', 'EndDate', 'Status', 'IPAddress', 'Progress', 'Duration (in seconds)', 'Finished', 'RecordedDate', 'ResponseId', 'DistributionChannel', 'UserLanguage',
         'Q1'] + ['Q2_%d' % (j + 1) for j in range(6)] + ['Q3'] + ['Q4_%d' % (j + 1) for j in range(5)] + ['Q5', 'Q6']
STMT = ['My work is meaningful', 'I have the tools I need', 'My manager listens to me', 'I often think about quitting', 'I would recommend this place to a friend', 'I feel proud of what we make']
texts = ['Start Date', 'End Date', 'Response Type', 'IP Address', 'Progress', 'Duration (in seconds)', 'Finished', 'Recorded Date', 'Response ID', 'Distribution Channel', 'User Language',
         'Which team do you work in?'] + ['How much do you agree with each statement? - ' + s for s in STMT] + ['Which channels do you use to reach customers? Select all that apply.'] + \
        ['Which of these benefits do you use? - ' + b for b in BEN] + ['How many years have you worked here?', 'Is there anything else you would like to tell us?']
imp = ['{"ImportId":"startDate","timeZone":"America/Denver"}', '{"ImportId":"endDate","timeZone":"America/Denver"}', '{"ImportId":"status"}', '{"ImportId":"ipAddress"}', '{"ImportId":"progress"}',
       '{"ImportId":"duration"}', '{"ImportId":"finished"}', '{"ImportId":"recordedDate","timeZone":"America/Denver"}', '{"ImportId":"_recordId"}', '{"ImportId":"distributionChannel"}', '{"ImportId":"userLanguage"}',
       '{"ImportId":"QID1"}'] + ['{"ImportId":"QID2_%d"}' % (j + 1) for j in range(6)] + ['{"ImportId":"QID3"}'] + ['{"ImportId":"QID4_%d"}' % (j + 1) for j in range(5)] + ['{"ImportId":"QID5_TEXT"}', '{"ImportId":"QID6_TEXT"}']
rows = [codes, texts, imp]
for i in range(N):
    d0 = '2026-03-%02d %02d:%02d:%02d' % (1 + i % 27, 8 + i % 10, (i * 7) % 60, (i * 13) % 60); dur = int(rng.integers(140, 1900))
    rows.append([d0, (datetime.datetime.strptime(d0, '%Y-%m-%d %H:%M:%S') + datetime.timedelta(seconds=dur)).strftime('%Y-%m-%d %H:%M:%S'), 'IP Address', '192.0.2.%d' % (10 + i), '100', str(dur), 'True', d0, 'R_%s' % ''.join(rng.choice(list('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'), 15)),
                 'anonymous', 'EN', team[i]] + ['' if a == 0 else str(a) for a in Q2[i]] + [','.join(q3[i])] + ['1' if b in q4[i] else '' for b in BEN] + [str(years[i]), q6[i]])
X = np.array([r for r in Q2 if 0 not in r], float); Xf = X.copy(); Xf[:, 3] = 6 - Xf[:, 3]
score = [float(np.mean([6 - a if j == 3 else a for j, a in enumerate(r)])) if 0 not in r else None for r in Q2]
kw = stats.kruskal(*[[Q2[i][0] for i in range(N) if team[i] == t] for t in TEAMS])
s3, n3, k3 = shares([set(s) for s in q3], CH); s4, n4, k4 = shares([set(s) for s in q4], BEN)
wc = [len(t.split()) for t in q6 if t]
ref['qualtrics'] = {'csv': csv(rows), 'codes': codes, 'texts': texts, 'meta': codes[:11], 'items': ['Q2_%d' % (j + 1) for j in range(6)], 'rev': ['Q2_4'],
                    'alphaRaw': alpha(X), 'alphaFlip': alpha(Xf), 'itemRest': item_rest(X), 'itemRestFlip': item_rest(Xf), 'nComplete': int(len(X)), 'score': score,
                    'kruskal': {'stat': float(kw.statistic), 'p': float(kw.pvalue)}, 'teams': TEAMS,
                    'q3': {'opts': CH, 'pct': s3, 'n': n3, 'k': k3}, 'q4': {'opts': BEN, 'pct': s4, 'n': n4, 'k': k4},
                    'q6': {'answered': len(wc), 'medianWords': float(np.median(wc)), 'maxWords': int(max(wc))}}

# ---------- monkey ----------
N = 60
HEAR = ['Friend or colleague', 'Web search', 'Social media', 'Other (please specify)']
SAT = ['Very dissatisfied', 'Dissatisfied', 'Neither satisfied nor dissatisfied', 'Satisfied', 'Very satisfied']
OTHER = ['A poster at work', 'Newsletter', 'My supervisor', 'A conference talk']
r1 = ['Respondent ID', 'Collector ID', 'Start Date', 'End Date', 'IP Address', 'How did you hear about this course? (select all that apply)', '', '', '', 'Overall, how satisfied are you with the course?', 'What would you change?']
r2 = ['', '', '', '', '', HEAR[0], HEAR[1], HEAR[2], HEAR[3], 'Response', 'Open-Ended Response']
rows = [r1, r2]; hs = []; sat = []
for i in range(N):
    s = [o for o, p in zip(HEAR[:3], [0.5, 0.45, 0.35]) if rng.random() < p]
    oth = OTHER[int(rng.integers(0, 4))] if rng.random() < 0.15 else ''
    if oth: s.append(HEAR[3])
    if i in (3, 17): s, oth = [], ''
    hs.append(s); a = int(np.clip(np.round(rng.normal(3.6, 1.0)), 1, 5)); sat.append(a)
    rows.append([str(11850000000 + 17 * i), '405123987', '03/%02d/2026 9:%02d:11 AM' % (1 + i % 28, i % 60), '03/%02d/2026 9:%02d:52 AM' % (1 + i % 28, (i + 6) % 60), '198.51.100.%d' % (5 + i)]
                + [o if o in s else '' for o in HEAR[:3]] + [oth, SAT[a - 1], sentence(rng, 3, 15) if rng.random() < 0.6 else ''])
sm, nm, km = shares([set(s) for s in hs], HEAR)
ref['monkey'] = {'csv': csv(rows), 'q': r1[5], 'opts': HEAR, 'pct': sm, 'n': nm, 'k': km, 'sat': [sat.count(v) for v in range(1, 6)], 'satLevels': SAT,
                 'meta': ['Respondent ID', 'Collector ID', 'Start Date', 'End Date', 'IP Address']}

# ---------- forms ----------
N = 45
ROLES = ['Student', 'Researcher', 'Technician']
TOOLS = ['R', 'Python', 'Excel', 'SPSS']
AGW = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree']
GRID = ['Statistics', 'Programming', 'Writing', 'Plotting']
role = [ROLES[int(x)] for x in rng.choice(3, N, p=[0.45, 0.4, 0.15])]
G = likert(N, 4, set(), 5, rng, [0.5 if r == 'Researcher' else 0 for r in role])
tools = []
for i in range(N):
    s = [o for o, p in zip(TOOLS, [0.55, 0.5, 0.7, 0.2]) if rng.random() < p]
    tools.append(s if s else ['Excel'])
head = ['Timestamp', 'What is your role?', 'Which software do you use for analysis? (check all that apply)'] + ['How confident do you feel? [%s]' % g for g in GRID] + ['Any other comments?']
rows = [head]
for i in range(N):
    rows.append(['2026/02/%02d 10:%02d:%02d AM GMT+1' % (1 + i % 27, i % 60, (i * 7) % 60), role[i], ', '.join(tools[i])] + [AGW[a - 1] for a in G[i]] + [sentence(rng, 5, 18) if i % 4 == 0 else ''])
sf, nf_, kf = shares([set(s) for s in tools], TOOLS)
kwf = stats.kruskal(*[[G[i][0] for i in range(N) if role[i] == r] for r in ROLES])
ref['forms'] = {'csv': csv(rows), 'opts': TOOLS, 'pct': sf, 'n': nf_, 'k': kf, 'grid': head[3:7], 'short': GRID, 'q': 'How confident do you feel?', 'kruskal': {'stat': float(kwf.statistic), 'p': float(kwf.pvalue)}, 'roles': ROLES,
                'alpha': alpha(np.array(G, float))}

# ---------- scale8 ----------
N = 120
mode = ['online' if i % 2 else 'in person' for i in range(N)]
S8 = likert(N, 8, {2, 5}, 7, rng, [0.4 if m == 'online' else 0 for m in mode])
rows = [['respondent', 'mode'] + ['Q5_%d' % (j + 1) for j in range(8)]]
for i in range(N): rows.append(['S%03d' % (i + 1), mode[i]] + [str(a) for a in S8[i]])
X = np.array(S8, float); Xf = X.copy(); Xf[:, [2, 5]] = 8 - Xf[:, [2, 5]]
sc = Xf.mean(axis=1)
mw = stats.mannwhitneyu(sc[[m == 'in person' for m in mode]], sc[[m == 'online' for m in mode]], alternative='two-sided')
wt = stats.ttest_ind(sc[[m == 'in person' for m in mode]], sc[[m == 'online' for m in mode]], equal_var=False)
ref['scale8'] = {'welch': {'stat': float(wt.statistic), 'p': float(wt.pvalue)}, 'csv': csv(rows), 'items': ['Q5_%d' % (j + 1) for j in range(8)], 'rev': ['Q5_3', 'Q5_6'], 'alphaRaw': alpha(X), 'alphaFlip': alpha(Xf),
                 'itemRest': item_rest(X), 'itemRestFlip': item_rest(Xf), 'score': [float(x) for x in sc], 'mw': {'stat': float(mw.statistic), 'p': float(mw.pvalue)}}

# ---------- boxes01 ----------
N = 70
OPT = ['uses_email', 'uses_phone', 'uses_chat', 'uses_video']
AGE = ['18-34', '35-54', '55+']
rows = [['id', 'age_group'] + OPT]; sets = []
for i in range(N):
    s = [o for o, p in zip(OPT, [0.75, 0.6, 0.3, 0.25]) if rng.random() < p]
    blank = i in (9, 44)
    sets.append(None if blank else set(s))
    rows.append([str(i + 1), AGE[i % 3]] + ([''] * 4 if blank else ['1' if o in s else '0' for o in OPT]))
ans = [s for s in sets if s is not None]
ref['boxes01'] = {'csv': csv(rows), 'opts': OPT, 'pct': {o: 100 * sum(o in s for s in ans) / len(ans) for o in OPT}, 'n': len(ans)}

with open(os.path.join(out, 'ref-survey2.json'), 'w', encoding='utf-8') as fh: json.dump(ref, fh, indent=1, ensure_ascii=False)
print('wrote', os.path.join(out, 'ref-survey2.json'))
