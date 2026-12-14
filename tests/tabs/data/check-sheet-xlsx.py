"""Checks that a recording sheet's .xlsx (item 80, phase 3) is a well-formed workbook, with the Python standard library only (zipfile and
xml.etree; no spreadsheet program on the test machine). Used by check-sheets2.js; also by hand: python3 -I check-sheet-xlsx.py <file.xlsx>.

It checks: the zip reads and every entry's CRC matches; the parts a minimal SpreadsheetML workbook needs are there ([Content_Types].xml,
_rels/.rels, xl/workbook.xml, its relationships, the worksheet, the styles) and no other; every XML part parses and holds no DOCTYPE or ENTITY;
the content types name each part (an Override for the workbook, worksheet and styles, a Default for rels and xml); _rels/.rels leads to the
workbook and the workbook's relationship to a worksheet that exists; the sheet's name is a legal Excel name; rows are numbered upward and each
cell's reference is in its row, its columns upward; a number cell holds a number, a text cell an inline string, a style index exists, the
styles' counts match their lists. Prints JSON: {ok, problems, sheet, rows (the cells as text, row by row)}.
"""
import json, re, sys, zipfile
import xml.etree.ElementTree as ET

M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
PR = '{http://schemas.openxmlformats.org/package/2006/relationships}'
CT = '{http://schemas.openxmlformats.org/package/2006/content-types}'
RID = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
WANT = {'[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/worksheets/sheet1.xml', 'xl/styles.xml'}
problems = []


def bad(t):
    problems.append(t)


def col_n(s):
    n = 0
    for ch in s: n = n * 26 + ord(ch) - 64
    return n


path = sys.argv[1]
out = {'ok': False, 'problems': problems, 'sheet': '', 'rows': []}
try:
    z = zipfile.ZipFile(path)
    if z.testzip() is not None: bad('a zip entry fails its CRC')
    names = set(z.namelist())
    if names != WANT: bad('parts: ' + ', '.join(sorted(names ^ WANT)))
    X = {}
    for n in names & WANT:
        raw = z.read(n).decode('utf-8')
        if re.search(r'<!DOCTYPE|<!ENTITY', raw, re.I): bad(n + ' has a DOCTYPE or ENTITY')
        if not raw.startswith('<?xml version="1.0" encoding="UTF-8"'): bad(n + ' has no XML declaration')
        try: X[n] = ET.fromstring(raw)
        except ET.ParseError as e: bad(n + ' does not parse: ' + str(e))
    ct = X.get('[Content_Types].xml')
    if ct is not None:
        dflt = {e.get('Extension'): e.get('ContentType') for e in ct.findall(CT + 'Default')}
        over = {e.get('PartName'): e.get('ContentType') for e in ct.findall(CT + 'Override')}
        if dflt.get('rels') != 'application/vnd.openxmlformats-package.relationships+xml': bad('no content type for rels')
        for part, t in [('/xl/workbook.xml', 'sheet.main+xml'), ('/xl/worksheets/sheet1.xml', 'worksheet+xml'), ('/xl/styles.xml', 'styles+xml')]:
            if not (over.get(part) or '').endswith(t): bad('content type of ' + part + ': ' + str(over.get(part)))
        for part in over:
            if part.lstrip('/') not in names: bad('content type for a part that is not there: ' + part)
    r0 = X.get('_rels/.rels')
    if r0 is not None:
        tg = [e.get('Target') for e in r0.findall(PR + 'Relationship') if e.get('Type', '').endswith('/officeDocument')]
        if tg != ['xl/workbook.xml']: bad('_rels/.rels does not lead to the workbook: ' + str(tg))
    wb, wr = X.get('xl/workbook.xml'), X.get('xl/_rels/workbook.xml.rels')
    if wb is not None and wr is not None:
        rels = {e.get('Id'): (e.get('Type'), e.get('Target')) for e in wr.findall(PR + 'Relationship')}
        sh = wb.findall(M + 'sheets/' + M + 'sheet')
        if len(sh) != 1: bad('sheets: ' + str(len(sh)))
        for s in sh:
            nm = s.get('name') or ''; out['sheet'] = nm
            if not (1 <= len(nm) <= 31) or re.search(r'[\[\]:*?/\\]', nm): bad('not a legal sheet name: ' + nm)
            t = rels.get(s.get(RID))
            if not t or not t[0].endswith('/worksheet') or 'xl/' + t[1] not in names: bad('the sheet’s relationship does not lead to a worksheet: ' + str(t))
        if not any(t.endswith('/styles') and 'xl/' + g in names for t, g in rels.values()): bad('no styles relationship')
    st = X.get('xl/styles.xml'); nxf = 0
    if st is not None:
        for tag, kid in [('fonts', 'font'), ('fills', 'fill'), ('borders', 'border'), ('cellStyleXfs', 'xf'), ('cellXfs', 'xf'), ('cellStyles', 'cellStyle')]:
            e = st.find(M + tag)
            if e is None or int(e.get('count', '-1')) != len(e.findall(M + kid)): bad('styles: the count of ' + tag + ' does not match')
        e = st.find(M + 'cellXfs'); nxf = len(e.findall(M + 'xf')) if e is not None else 0
    ws = X.get('xl/worksheets/sheet1.xml')
    if ws is not None:
        last = 0
        for row in ws.findall(M + 'sheetData/' + M + 'row'):
            r = int(row.get('r', '0'))
            if r <= last: bad('row numbers not upward at ' + str(r))
            while last < r - 1: out['rows'].append([]); last += 1
            last = r; cells = []; lastc = 0
            for c in row.findall(M + 'c'):
                m = re.fullmatch(r'([A-Z]{1,3})(\d+)', c.get('r') or '')
                if not m or int(m.group(2)) != r: bad('cell reference ' + str(c.get('r')) + ' not in row ' + str(r)); continue
                cn = col_n(m.group(1))
                if cn <= lastc: bad('cells not in column order in row ' + str(r))
                while len(cells) < cn - 1: cells.append('')
                lastc = cn
                if c.get('s') is not None and not (0 <= int(c.get('s')) < nxf): bad('style index ' + c.get('s') + ' does not exist')
                if c.find(M + 'f') is not None: bad('a formula at ' + c.get('r'))   # (bug round 10) never: text such as =1+2 is an inline string
                if c.get('t') == 'inlineStr':
                    tt = c.find(M + 'is/' + M + 't')
                    if tt is None: bad('an inline string without text at ' + c.get('r')); cells.append(''); continue
                    cells.append(tt.text or '')
                elif c.get('t') is None:
                    v = c.find(M + 'v')
                    try: float(v.text)
                    except Exception: bad('a number cell that is no number at ' + c.get('r'))
                    cells.append(v.text if v is not None else '')
                else: bad('unexpected cell type ' + c.get('t') + ' at ' + c.get('r'))
            out['rows'].append(cells)
except Exception as e:
    bad('the file does not read: ' + str(e))
out['ok'] = not problems
print(json.dumps(out, ensure_ascii=False))
