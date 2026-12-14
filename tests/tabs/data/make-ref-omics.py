"""Reference values for the Data workspace's omics tables (round "omics", 2026-12-09).

Writes ref-omics.json into the folder given (default: this script's folder): made-up tables (as CSV text, except the two big ones) and what
NumPy / SciPy / statsmodels compute on them. check-omics.js writes the tables into its own fresh figures folder.
  deseq     a made-up differential expression result in DESeq2's shape (an unnamed first column of Ensembl gene ids, gene symbols, baseMean,
            log2FoldChange, lfcSE, pvalue, padj; 400 genes, three with p = 0, some with NA as DESeq2 writes them): up / down / not significant at
            |log2 FC| >= 1 and the given padj < 0.05 (and at 1.5 / 0.01); where the horizontal cutoff line goes (-log10 of the least significant gene
            that passes); the 10 genes labeled (by padj, then p, then |log2 FC|, then table order); the y at which genes with p = 0 are drawn;
            the MA plot's x (log10 baseMean) with the same classes; the p-value histogram (20 bins of 0.05, numpy.histogram: the last bin holds 1);
            Storey's pi0 at lambda = 0.5 (the share of p above 0.5, over 0.5, at most 1).
  limma     a made-up limma topTable (ID, logFC, AveExpr, t, P.Value, adj.P.Val, B; 120 probes): Benjamini-Hochberg of P.Value
            (statsmodels.stats.multitest.multipletests 'fdr_bh' and scipy.stats.false_discovery_control agree) against the given adj.P.Val; the
            MA plot's x = AveExpr as given (already log2).
  seurat, edger, prot   small tables in Seurat's, edgeR's and a proteomics tool's shape (detection only: which columns are read).
  counts    a made-up count matrix (Ensembl gene ids, 8 samples, 300 genes, whole numbers): log2(count + 1); the 50 rows with the largest variance
            (n - 1); each row z-scored (SD n - 1); scipy.cluster.hierarchy.linkage (average, Euclidean; complete, correlation) and leaves_list for
            the rows and the columns; the merges (heights, sizes).
  symbols   a normalized matrix whose first column has no telling name but holds gene symbols (60 rows, 10 samples, log2 values): read by content.
  big       the 20,000-gene DESeq2-shaped table, made by the integer generator below (check-omics.js has a JavaScript copy and checks the CSV's
            SHA-256 against the one here before it uses the numbers): the counts up / down, the cutoff line, the 10 labels, the histogram.
  bigcounts the 20,000-gene x 12-sample count matrix, made the same way: the 50 most variable rows after log2(count + 1) and their clustered order.
Every value is made up. The generator is a 32-bit linear congruential generator (Numerical Recipes' constants), whole numbers only, and every
number is written from whole numbers, so the JavaScript copy writes the same bytes; the adjusted p of the big table is written with 4 significant
digits by '%.3e' (the JavaScript copy pads toExponential(3)'s exponent).
NumPy / SciPy / statsmodels, reference only (never shipped). Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-omics.py
With --csv <name> <file> it writes one table's CSV only (plain Python, no NumPy needed).
"""
import hashlib, json, math, os, sys

M = 0xFFFFFFFF


class Gen:
    """x <- 1664525 x + 1013904223 (mod 2^32); int(n) = (x >> 8) mod n."""
    def __init__(self, seed):
        self.x = seed & M

    def int(self, n):
        self.x = (1664525 * self.x + 1013904223) & M
        return (self.x >> 8) % n


LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'


def sym(i):   # a made-up gene symbol, unique for i < 17576 * 9
    k = (i * 7919) % 17576
    return LET[k // 676] + LET[(k // 26) % 26] + LET[k % 26] + str(i // 17576 + 1)


def dec(v, d):   # whole number v / 10^d as text (v may be negative)
    s = '-' if v < 0 else ''
    v = abs(v)
    return s + str(v // 10 ** d) + ('.' + str(v % 10 ** d).zfill(d) if d else '')


def e3(x):   # 4 significant digits, exponent of at least two digits (as the JavaScript copy writes it)
    return '%.3e' % x


def bh_text(ps):   # Benjamini-Hochberg in plain float steps (the same steps as the JavaScript copy): p * m / rank, the running minimum from the top
    idx = [i for i, p in enumerate(ps) if p is not None]
    idx.sort(key=lambda i: (ps[i], i))
    m = len(idx)
    out = {}
    run = 1.0
    for r in range(m, 0, -1):
        i = idx[r - 1]
        v = ps[i] * m / r
        if v < run:
            run = v
        out[i] = run
    return out


def de_table(n, seed, blank_head=False, zero_p=150):
    """A DESeq2-shaped result: id, symbol, baseMean, log2FoldChange, lfcSE, pvalue, padj."""
    g = Gen(seed)
    rows, ps, ptxt = [], [], []
    for i in range(n):
        gid = 'ENSG' + str(100000 + i * 7 + g.int(7)).zfill(11)
        r = g.int(1000)
        kind = 'up' if r < 60 else 'down' if r < 120 else 'zero' if r >= 995 else 'out' if r >= 990 else 'null'
        if kind == 'zero':   # every count 0: DESeq2 writes baseMean 0 and NA for the rest
            rows.append([gid, sym(i), '0', 'NA', 'NA', 'NA', None]); ps.append(None); continue
        k = g.int(5) if kind in ('null', 'out') else 1 + g.int(4)
        bm = (100 + g.int(900)) * 10 ** k
        if kind == 'up':
            lfc = 800 + g.int(5200)
        elif kind == 'down':
            lfc = -(800 + g.int(5200))
        else:
            lfc = g.int(1601) - 800
            if g.int(10) == 0:
                lfc = g.int(4001) - 2000
        se = 50 + g.int(950)
        if kind == 'out':   # a Cook's distance outlier: p and padj NA
            p, pt = None, 'NA'
        elif kind in ('up', 'down'):
            if g.int(zero_p) == 0:
                p, pt = 0.0, '0'
            else:
                a, e = 1000 + g.int(9000), 2 + g.int(28)
                pt = str(a // 1000) + '.' + str(a % 1000).zfill(3) + 'e-' + str(e).zfill(2)
                p = float(pt)
        else:
            q = 1 + g.int(10000)
            pt = '1' if q == 10000 else '0.' + str(q).zfill(4)
            p = float(pt)
        filt = kind == 'null' and k == 0 and g.int(3) == 0   # independent filtering: p kept, padj NA
        rows.append([gid, sym(i), dec(bm, 2), dec(lfc, 3), dec(se, 3), pt, 'filtered' if filt else None])
        ps.append(None if (p is None or filt) else p)
    adj = bh_text(ps)
    head = ['' if blank_head else 'gene_id', 'gene_name', 'baseMean', 'log2FoldChange', 'lfcSE', 'pvalue', 'padj']
    out = [','.join(head)]
    for i, r in enumerate(rows):
        r[6] = e3(adj[i]) if i in adj else 'NA'
        out.append(','.join(r))
    return '\n'.join(out) + '\n'


def count_table(n, ns, seed):
    """Raw counts: gene_id + ns samples (half control, half treated); 8 % of genes 4x up or down in the treated half."""
    g = Gen(seed)
    half = ns // 2
    head = ['gene_id'] + ['ctrl_' + str(j + 1) for j in range(half)] + ['trt_' + str(j + 1) for j in range(ns - half)]
    out = [','.join(head)]
    for i in range(n):
        gid = 'ENSG' + str(200000 + i * 5 + g.int(5)).zfill(11)
        mu = [1, 10, 100, 1000][g.int(4)] * (1 + g.int(9))
        r = g.int(100)
        f = 4 if r < 4 else -4 if r < 8 else 1
        vals = []
        for j in range(ns):
            m = mu if j < half or f == 1 else mu * 4 if f == 4 else mu // 4
            sd = 1 + m // 5
            vals.append(str(max(0, m + g.int(2 * sd + 1) - sd)))
        out.append(','.join([gid] + vals))
    return '\n'.join(out) + '\n'


TABLES = {
    'deseq': lambda: de_table(400, 87001, blank_head=True, zero_p=12),
    'big': lambda: de_table(20000, 87002),
    'counts': lambda: count_table(300, 8, 87003),
    'bigcounts': lambda: count_table(20000, 12, 87004),
}


def limma_table():
    g = Gen(87005)
    out = ['ID,logFC,AveExpr,t,P.Value,adj.P.Val,B']
    ps, rows = [], []
    for i in range(120):
        de = i < 14
        lfc = (1 if g.int(2) else -1) * ((900 + g.int(3000)) if de else g.int(900))
        ave = 300 + g.int(1100)   # log2 expression 3.00 .. 14.00
        t = (1 if lfc >= 0 else -1) * ((400 + g.int(1200)) if de else g.int(300))
        if de:
            a, e = 1000 + g.int(9000), 3 + g.int(9)
            pt = str(a // 1000) + '.' + str(a % 1000).zfill(3) + 'e-' + str(e).zfill(2)
        else:
            q = 1 + g.int(9999)
            pt = '0.' + str(q).zfill(4)
        ps.append(float(pt))
        rows.append(['ILMN_' + str(1000000 + i * 13), dec(lfc, 3), dec(ave, 2), dec(t, 2), pt, None, dec(g.int(1200) - 400, 2)])
    adj = bh_text(ps)
    for i, r in enumerate(rows):
        r[5] = e3(adj[i])
        out.append(','.join(r))
    return '\n'.join(out) + '\n'


def seurat_table():
    g = Gen(87006)
    out = ['gene,p_val,avg_log2FC,pct.1,pct.2,p_val_adj']
    for i in range(40):
        a, e = 1000 + g.int(9000), 1 + g.int(20)
        p = str(a // 1000) + '.' + str(a % 1000).zfill(3) + 'e-' + str(e).zfill(2)
        out.append(','.join([sym(i + 500), p, dec(g.int(4001) - 2000, 3), dec(g.int(1000), 3), dec(g.int(1000), 3), e3(min(1.0, float(p) * 18000))]))
    return '\n'.join(out) + '\n'


def edger_table():
    g = Gen(87007)
    out = ['genes,logFC,logCPM,F,PValue,FDR']
    ps, rows = [], []
    for i in range(30):
        q = 1 + g.int(9999)
        pt = '0.' + str(q).zfill(4) if i >= 5 else '1.' + str(q % 1000).zfill(3) + 'e-0' + str(4 + i)
        ps.append(float(pt))
        rows.append(['WBGene' + str(10000 + i * 3).zfill(8), dec(g.int(6001) - 3000, 3), dec(g.int(1200), 2), dec(g.int(5000), 2), pt, None])
    adj = bh_text(ps)
    for i, r in enumerate(rows):
        r[5] = e3(adj[i]); out.append(','.join(r))
    return '\n'.join(out) + '\n'


def prot_table():
    g = Gen(87008)
    acc = ['P04637', 'Q9Y6K9', 'O15530', 'P68871', 'Q8N726', 'A0A024RBG1', 'P31749', 'Q13315', 'O43521', 'P42345']
    out = ['Protein,Gene,Log2 fold change,p-value,q-value']
    for i in range(30):
        a = acc[i % 10] if i < 10 else ['P', 'Q', 'O'][i % 3] + str(10000 + i * 37)[:5]
        q = 1 + g.int(9999)
        out.append(','.join([a, sym(i + 900), dec(g.int(4001) - 2000, 3), '0.' + str(q).zfill(4), '0.' + str(min(9999, q + 300)).zfill(4)]))
    return '\n'.join(out) + '\n'


def symbols_table():
    g = Gen(87009)
    out = ['', ]
    head = ['probe'] + ['S' + str(j + 1) for j in range(10)]
    head[0] = 'X'
    out = [','.join(head)]
    for i in range(60):
        base = 400 + g.int(900)
        shift = (150 if i % 3 == 0 else -150 if i % 3 == 1 else 0)
        vals = [dec(base + (shift if j >= 5 else 0) + g.int(61) - 30, 2) for j in range(10)]
        out.append(','.join([sym(i + 3000)] + vals))
    return '\n'.join(out) + '\n'


TABLES.update({'limma': limma_table, 'seurat': seurat_table, 'edger': edger_table, 'prot': prot_table, 'symbols': symbols_table})


def sha(s):
    return hashlib.sha256(s.encode('utf-8')).hexdigest()


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == '--csv':
    open(sys.argv[3], 'w', encoding='utf-8', newline='').write(TABLES[sys.argv[2]]())
    sys.exit(0)

# ---------------------------------------------------------------- the reference (NumPy / SciPy / statsmodels)
import platform, warnings
import numpy as np
import scipy
from scipy import stats
from scipy.cluster.hierarchy import linkage, leaves_list
from scipy.spatial.distance import pdist
import statsmodels
from statsmodels.stats.multitest import multipletests

warnings.filterwarnings('ignore')
out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))


def read_csv(text):
    L = [l.split(',') for l in text.strip('\n').split('\n')]
    return L[0], L[1:]


def num(s):
    s = s.strip()
    if s in ('', 'NA', 'NaN', 'nan'):
        return float('nan')
    try:
        return float(s)
    except ValueError:
        return float('nan')


def volcano(text, fc_col, p_col, q_col, name_col, fcT=1.0, pT=0.05, use='given', mean_col=None, mean_log=False, labN=10):
    head, rows = read_csv(text)
    ix = {h: i for i, h in enumerate(head)}
    F = np.array([num(r[ix[fc_col]]) for r in rows])
    P = np.array([num(r[ix[p_col]]) for r in rows]) if p_col else np.full(len(rows), np.nan)
    Q = np.array([num(r[ix[q_col]]) for r in rows]) if q_col else np.full(len(rows), np.nan)
    need = Q if use == 'given' else P
    keep = np.isfinite(F) & np.isfinite(need) & (need >= 0) & (need <= 1)
    idx = np.nonzero(keep)[0]
    if use == 'bh':
        A = stats.false_discovery_control(P[idx], method='bh')
        A2 = multipletests(P[idx], method='fdr_bh')[1]
        assert np.allclose(A, A2, rtol=1e-12, atol=0)
    else:
        A = need[idx]
    lfc = F[idx]
    p_for_y = np.where(np.isfinite(P[idx]), P[idx], Q[idx]) if use == 'given' else P[idx]
    with np.errstate(divide='ignore'):
        y = -np.log10(p_for_y)
    cls = np.where((A < pT) & (lfc >= fcT), 'up', np.where((A < pT) & (lfc <= -fcT), 'down', 'not significant'))
    fin = np.isfinite(y)
    ymax = float(np.max(y[fin])) if fin.any() else 0.0
    # the line across: the least significant feature that passes (the adjusted p keeps the order of p)
    pas = (A < pT) & fin
    if use == 'raw':
        line = -math.log10(pT)
    elif pas.any() and np.min(y[pas]) > (np.max(y[~pas & fin]) if (~pas & fin).any() else -np.inf):
        line = float(np.min(y[pas]))
    else:
        line = None
    names = [rows[i][ix[name_col]] for i in idx]
    sig = [k for k in range(len(idx)) if cls[k] != 'not significant' and not np.isnan(y[k])]   # (p = 0: -log10 p infinite, the most significant: labeled first)
    sig.sort(key=lambda k: (A[k], -y[k], -abs(lfc[k]), k))
    top = [names[k] for k in sig[:labN]]
    res = {'n': int(len(idx)), 'left': int(len(rows) - len(idx)), 'up': int(np.sum(cls == 'up')), 'down': int(np.sum(cls == 'down')),
           'ns': int(np.sum(cls == 'not significant')), 'zero': int(np.sum(~fin)), 'ymax': ymax, 'line': line, 'top': top,
           'adj': [float(a) for a in A], 'rows': [int(i) + 1 for i in idx]}
    # p = 0: drawn at the top, 5 % of the drawn range above the largest finite -log10 p (the panel and the caption say so)
    res['yzero'] = ymax * 1.05 if ymax > 0 else 1.0
    if mean_col:
        Mv = np.array([num(rows[i][ix[mean_col]]) for i in idx])
        okm = np.isfinite(Mv) & ((Mv > 0) | mean_log)
        x = Mv if mean_log else np.where(okm, np.log10(np.where(okm, Mv, 1)), np.nan)
        res['ma'] = {'n': int(np.sum(okm)), 'left': int(np.sum(~okm)), 'up': int(np.sum((cls == 'up') & okm)), 'down': int(np.sum((cls == 'down') & okm)),
                     'xmin': float(np.nanmin(x[okm])), 'xmax': float(np.nanmax(x[okm])), 'x10': [float(v) for v in x[:10]]}
    # the p-value histogram: every finite p in [0, 1] of the rows read (numpy.histogram's last bin includes 1)
    pp = P[idx] if p_col else Q[idx]
    pp = pp[np.isfinite(pp)]
    h, edges = np.histogram(pp, bins=20, range=(0, 1))
    res['hist'] = {'n': int(len(pp)), 'counts': [int(c) for c in h], 'pi0': float(min(1.0, np.mean(pp > 0.5) / 0.5))}
    return res


def cluster(mat, method, metric):
    Z = linkage(pdist(mat, metric=metric), method=method)
    return {'order': [int(i) for i in leaves_list(Z)], 'heights': [float(h) for h in Z[:, 2]], 'sizes': [int(s) for s in Z[:, 3]]}


def counts_ref(text, top=50):
    head, rows = read_csv(text)
    X = np.array([[float(v) for v in r[1:]] for r in rows])
    L = np.log2(X + 1)
    var = L.var(axis=1, ddof=1)
    order = np.argsort(-var, kind='stable')[:top]
    order = np.sort(order)                                    # the rows kept, in the table's order
    S = L[order]
    Z = (S - S.mean(axis=1, keepdims=True)) / S.std(axis=1, ddof=1, keepdims=True)
    return {'kept': [rows[i][0] for i in order], 'var': [float(var[i]) for i in order], 'samples': head[1:],
            'avg_euclid': {'rows': cluster(Z, 'average', 'euclidean'), 'cols': cluster(Z.T, 'average', 'euclidean')},
            'complete_corr': {'rows': cluster(Z, 'complete', 'correlation'), 'cols': cluster(Z.T, 'complete', 'correlation')},
            'z00': float(Z[0, 0]), 'zlast': float(Z[-1, -1])}


def symbols_ref(text):
    head, rows = read_csv(text)
    X = np.array([[float(v) for v in r[1:]] for r in rows])
    Z = (X - X.mean(axis=1, keepdims=True)) / X.std(axis=1, ddof=1, keepdims=True)
    return {'rows': len(rows), 'avg_euclid': {'rows': cluster(Z, 'average', 'euclidean'), 'cols': cluster(Z.T, 'average', 'euclidean')}}


T = {k: f() for k, f in TABLES.items()}
R = {'_': {'made_by': 'make-ref-omics.py', 'python': platform.python_version(), 'numpy': np.__version__, 'scipy': scipy.__version__,
           'statsmodels': statsmodels.__version__, 'note': 'every table made up'}}
for k in ('deseq', 'limma', 'seurat', 'edger', 'prot', 'counts', 'symbols'):
    R[k] = {'csv': T[k]}
for k in ('big', 'bigcounts'):
    R[k] = {'sha256': sha(T[k]), 'bytes': len(T[k].encode('utf-8'))}

R['deseq'].update(volcano(T['deseq'], 'log2FoldChange', 'pvalue', 'padj', 'gene_name', mean_col='baseMean'))
R['deseq']['strict'] = volcano(T['deseq'], 'log2FoldChange', 'pvalue', 'padj', 'gene_name', fcT=1.5, pT=0.01)
R['deseq']['bh'] = volcano(T['deseq'], 'log2FoldChange', 'pvalue', 'padj', 'gene_name', use='bh')
R['limma'].update(volcano(T['limma'], 'logFC', 'P.Value', 'adj.P.Val', 'ID', mean_col='AveExpr', mean_log=True))
lim_bh = stats.false_discovery_control(np.array([num(r[4]) for r in read_csv(T['limma'])[1]]), method='bh')
R['limma']['bh_vs_given_maxrel'] = float(np.max(np.abs(lim_bh - np.array([num(r[5]) for r in read_csv(T['limma'])[1]])) / lim_bh))
R['big'].update({k: v for k, v in volcano(T['big'], 'log2FoldChange', 'pvalue', 'padj', 'gene_name', mean_col='baseMean').items() if k not in ('adj', 'rows')})
R['counts'].update(counts_ref(T['counts']))
R['bigcounts'].update({k: v for k, v in counts_ref(T['bigcounts']).items() if k in ('kept', 'avg_euclid')})
R['symbols'].update(symbols_ref(T['symbols']))

with open(os.path.join(out_dir, 'ref-omics.json'), 'w', encoding='utf-8') as fh:
    json.dump(R, fh, indent=1, ensure_ascii=False)
    fh.write('\n')
print('ref-omics.json:', {k: (v.get('up'), v.get('down')) for k, v in R.items() if isinstance(v, dict) and 'up' in v})
