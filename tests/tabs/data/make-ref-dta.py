"""Reference files for the Stata .dta reader (round dta, 2026-12-09).

Writes into the folder given (default: this script's folder) the subfolder dta/ with made-up .dta files written by pandas, a few hostile
files made from them, and ref-dta.json: for each good file the table SiliCoDraw must read from it, cell by cell, and for each hostile file
what it is (the reader must refuse it, quickly, with a plain sentence).

Good files (every value made up; fixed seed):
  survey-118.dta   format 118, little-endian (LSF): a respondent id (long), age (byte) with Stata's missing values . .a .b, sex and agree
                   (byte / int) with value labels (agree has one code, 9, without a label), a weight (float), a score (double) with . and
                   .c, a city (str#) in Unicode (Zürich, São Paulo, 東京), a note (strL, one longer than 1,000 characters), dates in %td
                   (one missing), %tc, %tm, %tq; a data set label and variable labels in Unicode. The extended missing values (.a .b .c .z)
                   are written into pandas' file by changing the cells' bytes (pandas writes only "."); pandas reads them back as such.
  survey-118-msf.dta  the same table written big-endian (MSF).
  panel-117.dta    format 117 (Stata 13): ASCII and Latin-1 text (café, Müller), a strL column, %td and %tw, %th, %ty, value labels.
  wide-119.dta     format 119 (Stata 15+, written by pandas for any number of variables): 40 variables (double, int, str#, strL).
  old-114.dta      format 114 (Stata 10, binary header), big-endian: value labels, %td dates, missing values, Latin-1 text.
  old-115.dta      old-114.dta with its first byte set to 115 (Stata 12's format has the same layout).
  bytes-118.dta    two byte columns, three rows (the check grows it past the cap of 1,000,000 cells in memory).
  tiny-118.dta     three rows with a value label, a double with . and .a, a %td date, Unicode text and a strL: the editor suite carries it.
Hostile files (each must be refused):
  cut-118.dta      survey-118.dta cut in the middle of its data.
  bign-118.dta     survey-118.dta with N (the number of rows) set to 2^40.
  bigk-118.dta     survey-118.dta with K (the number of variables) set to 60,000.
  badtag-118.dta   survey-118.dta with its <data> tag misspelled.
  gso-118.dta      survey-118.dta with a strL's declared length set to 4 GB.
  lbl-118.dta      survey-118.dta with a value-label table's declared length set to 2 GB.
  old-113.dta      a Stata 8-9 header (format 113): refused with a sentence that names Stata 10.
  new-121.dta      a Stata 18 header (format 121, alias variables): refused with a sentence that names the format.
  junk.dta         "<stata_dta>" and then random bytes.
pandas only (never shipped). Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-dta.py
"""
import datetime, json, os, platform, struct, sys, warnings
import numpy as np
import pandas as pd

warnings.filterwarnings('ignore')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
D = os.path.join(out, 'dta')
os.makedirs(D, exist_ok=True)
rng = np.random.default_rng(20261209)
STAMP = datetime.datetime(2026, 12, 9, 10, 30)
ref = {'about': 'Made by make-ref-dta.py (pandas); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'numpy': np.__version__, 'pandas': pd.__version__}, 'files': {}, 'hostile': {}}


def path(n):
    return os.path.join(D, n)


# ---------- the survey table ----------
n = 14
survey = pd.DataFrame({
    'id': np.arange(1001, 1001 + n, dtype=np.int32),
    'age': np.array([34, 51, 27, 45, 62, 38, 29, 55, 41, 33, 48, 70, 22, 36], dtype=np.int8),
    'sex': np.array([1, 2, 2, 1, 1, 2, 1, 2, 2, 1, 1, 2, 1, 2], dtype=np.int8),
    'agree': np.array([1, 2, 3, 4, 5, 9, 2, 3, 4, 5, 1, 3, 4, 2], dtype=np.int16),
    'weight': rng.uniform(0.5, 2.0, n).round(3).astype(np.float32),
    'score': rng.normal(50, 10, n).round(4),
    'city': ['Zürich', 'São Paulo', '東京', 'Lyon', 'Zürich', 'Lyon', '東京', 'São Paulo', 'Lyon', 'Oslo', 'Oslo', 'Zürich', 'Lyon', ''],
    'note': ['ok', 'Antwort: „gut“ – très bien', '', 'x' * 1200, 'line one; line two', 'ok', 'ok', 'naïve', '', 'ok', 'ok', 'ok', 'Ende', 'ok'],
    'visit': pd.to_datetime(['2024-01-15', '2024-02-29', '1959-12-31', '2024-03-01', None, '2023-12-31', '2000-01-01', '1960-01-01', '2024-07-04',
                             '2024-11-30', '2025-01-01', '1999-12-31', '2024-05-05', '2024-06-06']),
    'stamp': pd.to_datetime(['2024-01-15 08:30:00', '2024-02-29 23:59:59', '2024-03-01 00:00:00.250', '2024-03-02 12:00:00', '2024-03-03 06:07:08',
                             '2024-03-04 09:10:11', '2024-03-05 13:14:15', '2024-03-06 16:17:18', '2024-03-07 19:20:21', '2024-03-08 22:23:24',
                             '1960-01-01 00:00:00', '1959-12-31 23:59:59', '2024-03-09 01:02:03', '2024-03-10 04:05:06'], format='ISO8601'),
    'month': pd.to_datetime(['2024-01-01', '2024-02-01', '2024-03-01', '2023-12-01', '1960-01-01', '1959-12-01', '2024-04-01', '2024-05-01',
                             '2024-06-01', '2024-07-01', '2024-08-01', '2024-09-01', '2024-10-01', '2024-11-01']),
    'quarter': pd.to_datetime(['2024-01-01', '2024-04-01', '2024-07-01', '2024-10-01', '1960-01-01', '1959-10-01', '2023-01-01', '2023-04-01',
                               '2023-07-01', '2023-10-01', '2022-01-01', '2022-04-01', '2022-07-01', '2022-10-01']),
})
survey.loc[[2, 9], 'score'] = np.nan
SURVEY_VL = {'sex': {1: 'female', 2: 'male'}, 'agree': {1: 'strongly disagree', 2: 'disagree', 3: 'neither', 4: 'agree', 5: 'strongly agree'}}
SURVEY_VARL = {'id': 'Respondent', 'age': 'Age in years', 'sex': 'Sex of the respondent', 'agree': 'I like my work (1-5)', 'weight': 'Survey weight',
               'score': 'Test score', 'city': 'City (Ort)', 'note': 'Free text: Anmerkung', 'visit': 'Date of the visit', 'stamp': 'When the form was sent',
               'month': 'Month of the interview', 'quarter': 'Quarter'}
SURVEY_DATES = {'visit': 'td', 'stamp': 'tc', 'month': 'tm', 'quarter': 'tq'}
SURVEY_LABEL = 'Made-up survey, 14 people (Umfrage)'


def write(df, name, version, vl=None, varl=None, dates=None, label='', strl=None, byteorder=None):
    kw = dict(write_index=False, version=version, time_stamp=STAMP, data_label=label or None, variable_labels=varl or None, convert_dates=dates or None)
    if vl:
        kw['value_labels'] = vl
    if strl and version >= 117:
        kw['convert_strl'] = strl
    if byteorder:
        kw['byteorder'] = byteorder
    df.to_stata(path(name), **kw)


# ---------- extended missing values: written into the file's cells (pandas writes only ".") ----------
TYPE_W = {65530: 1, 65529: 2, 65528: 4, 65527: 4, 65526: 8, 32768: 8}


def new_layout(b):
    """for a 117-119 file: (offset of the data, row length, [column offsets], [types], byte order)"""
    ver = int(b[28:31])
    le = b[b.index(b'<byteorder>') + 11:][:3] == b'LSF'
    o = '<' if le else '>'
    k_at = b.index(b'<K>') + 3
    K = struct.unpack(o + ('I' if ver == 119 else 'H'), b[k_at:k_at + (4 if ver == 119 else 2)])[0]
    t_at = b.index(b'<variable_types>') + 16
    types = list(struct.unpack(o + 'H' * K, b[t_at:t_at + 2 * K]))
    w = [TYPE_W.get(t, t) for t in types]
    offs = list(np.cumsum([0] + w[:-1]))
    return b.index(b'<data>') + 6, sum(w), offs, types, o


def set_missing(name, cells):
    """cells: [(row, column index, letter)]: the cell's bytes become Stata's extended missing value .<letter>"""
    b = bytearray(open(path(name), 'rb').read())
    data, rowlen, offs, types, o = new_layout(bytes(b))
    for r, j, letter in cells:
        k = ord(letter) - 96
        at = data + r * rowlen + offs[j]
        t = types[j]
        if t == 65530:
            b[at:at + 1] = struct.pack(o + 'b', 101 + k)
        elif t == 65529:
            b[at:at + 2] = struct.pack(o + 'h', 32741 + k)
        elif t == 65528:
            b[at:at + 4] = struct.pack(o + 'i', 2147483621 + k)
        elif t == 65527:
            b[at:at + 4] = struct.pack(o + 'I', 0x7f000000 + k * 0x800)
        elif t == 65526:
            b[at:at + 8] = struct.pack(o + 'Q', 0x7fe0000000000000 + k * 0x10000000000)
    open(path(name), 'wb').write(bytes(b))


# ---------- what SiliCoDraw must read: from pandas' own reading ----------
def f32(x):
    return float(str(np.float32(x)))


def fmt_date(kind, ts):
    if kind == 'td':
        return ts.strftime('%Y-%m-%d')
    if kind == 'tc':
        s = ts.strftime('%Y-%m-%d %H:%M:%S')
        ms = ts.microsecond // 1000
        return s + ('.%03d' % ms if ms else '')
    if kind == 'tm':
        return ts.strftime('%Y-%m')
    if kind == 'tq':
        return '%d Q%d' % (ts.year, (ts.month - 1) // 3 + 1)
    if kind == 'th':
        return '%d H%d' % (ts.year, 1 if ts.month <= 6 else 2)
    if kind == 'tw':
        return '%d week %d' % (ts.year, (ts.dayofyear - 1) // 7 + 1)
    if kind == 'ty':
        return '%d' % ts.year
    raise ValueError(kind)


def expected(name):
    """the table as SiliCoDraw writes it (labels applied, and with the codes kept), from pandas' readings of the file"""
    fn = path(name)
    with pd.io.stata.StataReader(fn) as R:
        raw = R.read(convert_dates=False, convert_categoricals=False, convert_missing=True)
        ver = R._format_version
        vlab_names = list(R._lbllist)
        fmts = list(R._fmtlist)
        typl = list(R._typlist)
        varl = R.variable_labels()
        vls = R.value_labels()
        dlabel = R.data_label
    dated = pd.read_stata(fn, convert_dates=True, convert_categoricals=False)
    cols = list(raw.columns)
    rows, codes, miss = [cols], [cols], {}
    for i in range(len(raw)):
        r, c = [], []
        for j, col in enumerate(cols):
            v = raw.iloc[i, j]
            fm = fmts[j].lstrip('%').lstrip('-')
            kind = next((k for k in ('td', 'tc', 'tm', 'tq', 'th', 'tw', 'ty') if fm.startswith(k)), 'td' if fm.startswith('d') else '')
            if isinstance(v, pd.io.stata.StataMissingValue):
                miss[v.string] = miss.get(v.string, 0) + 1
                r.append('')
                c.append('')
                continue
            if isinstance(v, (str, bytes)):
                s = v if isinstance(v, str) else v.decode('latin-1')
                s = s.strip()[:1000]
                r.append(s)
                c.append(s)
                continue
            if isinstance(v, float) and np.isnan(v):
                miss['.'] = miss.get('.', 0) + 1
                r.append('')
                c.append('')
                continue
            if kind:
                ts = dated.iloc[i, j]
                s = fmt_date(kind, pd.Timestamp(ts)) if kind != 'ty' else '%d' % int(v)
                r.append(s)
                c.append(s)
                continue
            t = typl[j]
            num = f32(v) if t == 'f' else float(v)
            s = ('%d' % num) if float(num).is_integer() and abs(num) < 1e15 else repr(num)
            lab = vls.get(vlab_names[j], {}) if vlab_names[j] else {}
            if float(num).is_integer() and int(num) in lab:
                r.append(lab[int(num)])
            else:
                r.append(s)
            c.append(s)
        rows.append(r)
        codes.append(c)
    return {'format': ver, 'label': dlabel, 'n': len(raw), 'vars': [{'name': c, 'label': varl.get(c, ''), 'fmt': fmts[j], 'vlab': vlab_names[j]} for j, c in enumerate(cols)],
            'values': {k: {str(a): b for a, b in v.items()} for k, v in vls.items()}, 'rows': rows, 'codes': codes, 'missing': miss}


# survey 118, LSF and MSF
for name, bo in (('survey-118.dta', '<'), ('survey-118-msf.dta', '>')):
    write(survey, name, 118, SURVEY_VL, SURVEY_VARL, SURVEY_DATES, SURVEY_LABEL, strl=['note'], byteorder=bo)
    set_missing(name, [(2, 1, 'a'), (6, 1, 'b'), (4, 5, 'c'), (7, 4, 'z')])

# panel 117
m = 10
panel = pd.DataFrame({
    'firm': np.arange(1, m + 1, dtype=np.int16),
    'owner': ['Müller', 'café Rose', 'Smith', 'Nuñez', 'Ødegaard', 'Lee', 'Brown', 'Dubois', 'Weiß', 'Kim'],
    'memo': ['first', 'second', '', 'fourth entry', 'fifth', 'sixth', 'seventh', '', 'ninth', 'tenth'],
    'sector': np.array([1, 2, 3, 1, 2, 3, 1, 2, 3, 1], dtype=np.int8),
    'sales': rng.normal(1000, 200, m).round(2),
    'founded': pd.to_datetime(['1990-05-01', '1985-01-01', '2001-09-11', '1970-06-15', '1960-01-01', '1955-03-03', '2010-10-10', '2020-02-02', '1999-09-09', '2005-05-05']),
    'week': pd.to_datetime(['2024-01-01', '2024-01-08', '2024-01-15', '2024-12-23', '1960-01-01', '2023-12-30', '2024-02-05', '2024-03-04', '2024-04-01', '2024-05-06']),
    'half': pd.to_datetime(['2024-01-01', '2024-07-01', '2023-01-01', '2023-07-01', '1960-01-01', '1959-07-01', '2022-01-01', '2022-07-01', '2021-01-01', '2021-07-01']),
    'year': pd.to_datetime(['2024-01-01', '2023-01-01', '2022-01-01', '2021-01-01', '1960-01-01', '1959-01-01', '2000-01-01', '1999-01-01', '1990-01-01', '2030-01-01']),
})
panel.loc[3, 'sales'] = np.nan
write(panel, 'panel-117.dta', 117, {'sector': {1: 'farming', 2: 'industry', 3: 'services'}},
      {'firm': 'Firm number', 'owner': 'Owner (Inhaber)', 'memo': 'Memo', 'sector': 'Sector', 'sales': 'Sales in 1,000', 'founded': 'Founded',
       'week': 'Week', 'half': 'Half-year', 'year': 'Year'},
      {'founded': 'td', 'week': 'tw', 'half': 'th', 'year': 'ty'}, 'Made-up firms (117)', strl=['memo'])

# wide 119: 40 variables
w = {}
for j in range(40):
    kind = j % 4
    if kind == 0:
        w['d%02d' % j] = rng.normal(0, 1, 6).round(6)
    elif kind == 1:
        w['i%02d' % j] = rng.integers(-30000, 30000, 6).astype(np.int16)
    elif kind == 2:
        w['s%02d' % j] = ['a%d' % (j + r) for r in range(6)]
    else:
        w['l%02d' % j] = ['long text %d — Ünïcode %d' % (j, r) for r in range(6)]
wide = pd.DataFrame(w)
write(wide, 'wide-119.dta', 119, None, {c: 'Variable ' + c for c in wide.columns}, None, 'Wide (119)', strl=[c for c in wide.columns if c.startswith('l')])

# old 114, big-endian
o = 8
old = pd.DataFrame({
    'plot': np.arange(1, o + 1, dtype=np.int16),
    'treat': np.array([0, 1, 0, 1, 0, 1, 0, 1], dtype=np.int8),
    'yield_t': rng.normal(5, 1, o).round(3),
    'sown': pd.to_datetime(['2010-04-01', '2010-04-02', '2010-04-03', None, '2010-04-05', '2010-04-06', '2010-04-07', '2010-04-08']),
    'farm': ['Gruyère', 'Hof Weiß', 'Ferme', 'Hof', 'Gård Ås', 'Farm', 'Mas', 'Hoeve'],
})
old.loc[5, 'yield_t'] = np.nan
write(old, 'old-114.dta', 114, {'treat': {0: 'control', 1: 'fertilized'}}, {'plot': 'Plot', 'treat': 'Treatment', 'yield_t': 'Yield (t/ha)', 'sown': 'Sowing date', 'farm': 'Farm'},
      {'sown': 'td'}, 'Made-up field trial (114)', byteorder='>')
b = bytearray(open(path('old-114.dta'), 'rb').read())
b[0] = 115
open(path('old-115.dta'), 'wb').write(bytes(b))

# bytes 118 (the check grows it)
write(pd.DataFrame({'a': np.array([1, 2, 3], dtype=np.int8), 'b': np.array([4, 5, 6], dtype=np.int8)}), 'bytes-118.dta', 118)

# tiny 118: the editor suite carries it as base64 (editor-tests.js, "Stata .dta files"), so it runs in every build
tiny = pd.DataFrame({'id': np.array([1, 2, 3], dtype=np.int8), 'sex': np.array([2, 1, 2], dtype=np.int8), 'score': [1.5, np.nan, -2.25],
                     'visit': pd.to_datetime(['2024-02-29', '1959-12-31', None]), 'name': ['Zoë', 'Åsa', ''], 'note': ['a', '', 'ü long']})
write(tiny, 'tiny-118.dta', 118, {'sex': {1: 'female', 2: 'male'}}, {'id': 'Person', 'sex': 'Sex'}, {'visit': 'td'}, 'Tiny', strl=['note'])
set_missing('tiny-118.dta', [(2, 2, 'a')])

for name in ('survey-118.dta', 'survey-118-msf.dta', 'panel-117.dta', 'wide-119.dta', 'old-114.dta', 'old-115.dta', 'bytes-118.dta', 'tiny-118.dta'):
    E = expected(name)
    if name == 'old-115.dta':
        E['format'] = 115   # (pandas reads it as 114's layout; it is the same)
    E['bytes'] = os.path.getsize(path(name))
    ref['files'][name] = E

# ---------- hostile files ----------
good = open(path('survey-118.dta'), 'rb').read()
data, rowlen, offs, types, bo = new_layout(good)


def hostile(name, blob, why):
    open(path(name), 'wb').write(blob)
    ref['hostile'][name] = why


hostile('cut-118.dta', good[:data + rowlen * 5 + 3], 'cut short in the middle of its data')
nat = good.index(b'<N>') + 3
hostile('bign-118.dta', good[:nat] + struct.pack('<Q', 2 ** 40) + good[nat + 8:], 'declares 2^40 rows')
kat = good.index(b'<K>') + 3
hostile('bigk-118.dta', good[:kat] + struct.pack('<H', 60000) + good[kat + 2:], 'declares 60,000 variables')
hostile('badtag-118.dta', good.replace(b'<data>', b'<dava>', 1), 'a misspelled <data> tag')
g = good.index(b'GSO')
# GSO v(4) o(8) t(1) len(4)
hostile('gso-118.dta', good[:g + 3 + 12 + 1] + struct.pack('<I', 0xFFFFFFF0) + good[g + 3 + 12 + 1 + 4:], 'a strL that declares 4 GB')
la = good.index(b'<lbl>') + 5
hostile('lbl-118.dta', good[:la] + struct.pack('<I', 0x7FFFFFF0) + good[la + 4:], 'a value-label table that declares 2 GB')
hostile('old-113.dta', bytes([113, 2, 1, 0]) + struct.pack('<H', 2) + struct.pack('<I', 3) + b'\0' * 200, 'Stata 8-9 (format 113)')
hostile('new-121.dta', b'<stata_dta><header><release>121</release><byteorder>LSF</byteorder>' + b'\0' * 200, 'Stata 18 with alias variables (format 121)')
hostile('junk.dta', b'<stata_dta>' + bytes(rng.integers(0, 256, 3000, dtype=np.uint8)), 'random bytes after the first tag')

json.dump(ref, open(os.path.join(out, 'ref-dta.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('wrote', len(ref['files']), 'files,', len(ref['hostile']), 'hostile files, and ref-dta.json into', out)
