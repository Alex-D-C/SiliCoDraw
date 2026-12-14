// Odd but realistic data files through the real import paths (round bugdata, 2026-12-09). A step file for the checks' Playwright runner (shot.js), at the
// tester's screen size (W=1366 H=900), on a fresh figures folder. Every file is made up here; nothing is read from disk but what the steps wrote.
// Paths used: the workspace's "Add a data file…" (file pick), a drop on Home → Data, the workspace's "Paste a table", the plot's Data… dialog.
// What each step proves (each would-be bug first failed here, then was fixed):
// - rows longer than the header row: every column is kept (named “column 3” …) and said; before, the cells past the header were dropped
// - Excel's "sep=;" first line: the separator it names is used and the line is not the header; before, the header was "sep=" and columns were lost
// - European numbers: 12.000 (a point between thousands) beside decimal commas reads as 12000; before, the decimal commas were not taken (the
//   thousands point looked like a decimal point), 12.000 became 12 and 3,25 became text, kept so in the data set
// - a semicolon file whose only numbers are 1.234-shaped: read as written, said as uncertain, and one click reads them as thousands
// - a workbook with a cover sheet and two sheets of tables: each table becomes its own data set (the cover sheet is named as left out); before,
//   only the cover sheet was added
// - merged header cells (two header rows) are joined into one name per column, and a group label merged down a column fills its rows; before, the
//   tidy copy took the first data row as the header
// - durations and times of day in .xlsx ([h]:mm:ss, mm:ss.0, h:mm) read as hours:minutes:seconds; before, they became dates in 1899 and 1900
// - a file mostly UTF-8 with a few Windows-1252 bytes: both kinds of letters read right and the mix is said; before, every ü became Ã¼
// - an .xlsx saved under a .csv name is read as a workbook; an old .xls (binary) is refused plainly and nothing is kept; before, garbage was kept
// - 200,000 rows by 6 columns: cut at a whole row at the cell cap, said with the number of rows read; opening it does not throw; before, the last
//   row was half kept and opening it threw "Maximum call stack size exceeded" (the workspace never opened)
// - 300,000 rows by 2 columns: all read, and the workspace opens it
// - a quote never closed, added through the file pick: said (before, only the plot's Data… dialog said it)
// - empty rows and an empty unnamed column (trailing separators): left out and said; before, each empty row was a row of missing values
// - a table pasted as text aligned with spaces: read as columns; before, one column of text
// - a minus sign U+2212 and decimal commas with an exponent read as numbers
// - guards: one European table in UTF-8 with and without a BOM, UTF-16 LE and BE with and without a BOM, Windows-1252: the same data set; CR-only
//   line ends; quoted line breaks; NA, N/A, -, . as missing; text dates whose order cannot be told are said
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : (typeof got === 'string' ? got : JSON.stringify(got)).slice(0, 900) }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const dialogs = [], errs = [];
  page.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  page.on('pageerror', e => errs.push(String(e && (e.stack || e.message) || e).slice(0, 700)));
  page.setDefaultTimeout(15000);
  const setPath = n => path.join(DATA, 'data', n), has = n => fs.existsSync(setPath(n)), read = n => has(n) ? fs.readFileSync(setPath(n), 'utf8') : null;
  const lines = n => (read(n) || '').split(/\r\n/).filter(l => l !== '');
  const waitFile = async (n, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (has(n)) { await settle(250); return true; } await settle(150); } return false; };
  // the notice: a dialog (something was not read, or is uncertain) or a toast with a Details button (what was tidied); both list lines with data-k
  const modalText = () => ev(() => { const b = document.querySelector('#modal:not([hidden]) #modalBox [data-dsread]'); return b ? b.textContent.replace(/\s+/g, ' ') : ''; });
  const kinds = () => ev(() => [...document.querySelectorAll('#modal:not([hidden]) #modalBox [data-dsread] [data-k]')].map(e => e.dataset.k));
  const closeModal = () => ev(() => { const b = document.querySelector('#modal:not([hidden]) #dsReadOk'); if (b) b.click(); });
  const toastT = () => ev(() => (document.querySelector('#toast') || {}).textContent || '');
  const details = async () => { const b = page.locator('#toast.show button.tact'); if (!(await b.count())) return false; await b.click(); await settle(300); return true; };
  // the workspace's own file pick (Add a data file…)
  const toList = async () => { await ev(() => window.__sdtWorkspace.list()); await settle(400); };
  const pick = async files => { await toList(); await q('.dw-bar input[type=file][accept^=".csv,.tsv,.txt,.xlsx"]').setInputFiles(files.map(([name, buf]) => ({ name, mimeType: /\.xlsx$/.test(name) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv', buffer: buf }))); };
  // a drop on Home → Data, as the browser makes it (DataTransfer with files)
  const drop = async files => {
    await ev(() => fig.home('data')); await settle(500);
    return ev(F => { const dt = new DataTransfer(); for (const [n, b64] of F) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); dt.items.add(new File([u], n, { type: 'text/csv' })); }
      const H = document.querySelector('#home'), t = H.querySelector('.sdt[data-tab="workspace"] .dw-list') || H.querySelector('#hmMain') || H;
      t.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); t.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); return true; }, files.map(([n, b]) => [n, b.toString('base64')]));
  };
  const openSet = async (n, ms = 60000) => { await toList(); await q('[data-n="' + n + '"] button[data-do="open"]').click(); return page.waitForSelector('.dw[data-set="' + n + '"]', { timeout: ms }).then(() => true, () => false); };
  // ---------- made-up files ----------
  const u8 = s => Buffer.from(s, 'utf8'), l1 = s => Buffer.from(s, 'latin1');
  const u16le = (s, bom) => Buffer.concat([bom ? Buffer.from([0xff, 0xfe]) : Buffer.alloc(0), Buffer.from(s, 'utf16le')]);
  const u16be = (s, bom) => { const b = Buffer.from(s, 'utf16le'); for (let i = 0; i < b.length; i += 2) { const x = b[i]; b[i] = b[i + 1]; b[i + 1] = x; } return Buffer.concat([bom ? Buffer.from([0xfe, 0xff]) : Buffer.alloc(0), b]); };
  const EU = 'Probe;Gruppe;Temp °C;Masse µg\r\n' + Array.from({ length: 12 }, (_, i) => 'ø' + (i + 1) + ';' + (i % 2 ? 'Kontrolle' : 'Behandlung') + ';' + (20 + i * 0.5).toFixed(1).replace('.', ',') + ';' + (3 + i * 0.37).toFixed(2).replace('.', ',')).join('\r\n') + '\r\n';
  const EU_STORED = ['Probe,Gruppe,Temp °C,Masse µg'].concat(Array.from({ length: 12 }, (_, i) => 'ø' + (i + 1) + ',' + (i % 2 ? 'Kontrolle' : 'Behandlung') + ',' + String(+(20 + i * 0.5).toFixed(1)) + ',' + String(+(3 + i * 0.37).toFixed(2))));
  // a small .xlsx (stored zip, no compression) with shared strings, styles, merges and several sheets
  const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })();
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const zip = files => { const parts = [], cen = []; let off = 0;
    for (const [name, text] of files) { const nb = Buffer.from(name), d = Buffer.from(text, 'utf8'), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt32LE(crc(d), 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(nb.length, 26);
      const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt32LE(crc(d), 16); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42);
      parts.push(h, nb, d); cen.push(c, nb); off += 30 + nb.length + d.length; }
    const cb = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cb.length, 12); e.writeUInt32LE(off, 16); return Buffer.concat(parts.concat([cb, e])); };
  const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colL = j => { let s = ''; j++; while (j) { const r = (j - 1) % 26; s = String.fromCharCode(65 + r) + s; j = Math.floor((j - 1) / 26); } return s; };
  // sheets: [{name, rows: [[cell]], merges: ['A1:A2']}]; a cell: a string (shared), a number, {n, s} (a number with style s), null
  const xlsx = (sheets, o = {}) => { const ss = [], si = new Map(), S = t => { if (!si.has(t)) { si.set(t, ss.length); ss.push(t); } return si.get(t); };
    const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', RN = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', files = [];
    files.push(['[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>']);
    files.push(['xl/workbook.xml', '<?xml version="1.0"?><workbook xmlns="' + NS + '" xmlns:r="' + RN + '">' + (o.d1904 ? '<workbookPr date1904="1"/>' : '') + '<sheets>' + sheets.map((s, i) => '<sheet name="' + xe(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>']);
    files.push(['xl/_rels/workbook.xml.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + RN + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '</Relationships>']);
    sheets.forEach((s, i) => { const rows = s.rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((c, j) => { const ref = colL(j) + (ri + 1); if (c == null || c === '') return ''; if (typeof c === 'string') return '<c r="' + ref + '" t="s"><v>' + S(c) + '</v></c>'; if (typeof c === 'number') return '<c r="' + ref + '"><v>' + c + '</v></c>'; return '<c r="' + ref + '" s="' + c.s + '"><v>' + c.n + '</v></c>'; }).join('') + '</row>').join('');
      files.push(['xl/worksheets/sheet' + (i + 1) + '.xml', '<?xml version="1.0"?><worksheet xmlns="' + NS + '"><sheetData>' + rows + '</sheetData>' + (s.merges ? '<mergeCells count="' + s.merges.length + '">' + s.merges.map(m => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>' : '') + '</worksheet>']); });
    files.push(['xl/sharedStrings.xml', '<?xml version="1.0"?><sst xmlns="' + NS + '">' + ss.map(t => '<si><t xml:space="preserve">' + xe(t) + '</t></si>').join('') + '</sst>']);
    const fmts = o.fmts || {}, xfs = o.xfs || [0];
    files.push(['xl/styles.xml', '<?xml version="1.0"?><styleSheet xmlns="' + NS + '"><numFmts count="' + Object.keys(fmts).length + '">' + Object.entries(fmts).map(([k, v]) => '<numFmt numFmtId="' + k + '" formatCode="' + xe(v) + '"/>').join('') + '</numFmts><cellXfs count="' + xfs.length + '">' + xfs.map(x => '<xf numFmtId="' + x + '"/>').join('') + '</cellXfs></styleSheet>']);
    return zip(files); };
  const G = ['control', 'treated'];
  const WORKBOOK = xlsx([{ name: 'About', rows: [['Made-up data for a test'], ['Version 2']] },
    { name: 'Weights', rows: [['mouse', 'group', 'weight_g']].concat(Array.from({ length: 10 }, (_, i) => ['m' + i, G[i % 2], 20 + i * 0.5])) },
    { name: 'Lengths', rows: [['worm', 'group', 'length_um']].concat(Array.from({ length: 10 }, (_, i) => ['w' + i, G[i % 2], 900 + i * 7])) }]);
  const MERGED = xlsx([{ name: 'Sheet1', rows: [['group', 'animal', 'weight (g)', null, 'length (mm)', null], [null, null, 'day 1', 'day 7', 'day 1', 'day 7']].concat(Array.from({ length: 8 }, (_, i) => [i % 4 ? null : G[i / 4], 'm' + (i + 1), 20 + i, 22 + i, 50 + i, 55 + i])),
    merges: ['A1:A2', 'B1:B2', 'C1:D1', 'E1:F1', 'A3:A6', 'A7:A10'] }]);
  // styles: 0 general, 1 a date (14), 2 [h]:mm:ss, 3 mm:ss.0, 4 dd/mm/yyyy hh:mm, 5 h:mm
  const TIMES = xlsx([{ name: 'Log', rows: [['date', 'elapsed', 'lap', 'stamp', 'clock', 'value']].concat([0, 1, 2].map(i => [{ n: 44197 + i, s: 1 }, { n: [0.5, 1.75, 0.0625][i], s: 2 }, { n: [0.0034, 0.0007, 0.01][i], s: 3 }, { n: 44197.25 + i, s: 4 }, { n: [0.25, 0.75, 1.5][i], s: 5 }, i])) }],
    { fmts: { 164: '[h]:mm:ss', 165: 'mm:ss.0', 166: 'dd/mm/yyyy hh:mm', 167: 'h:mm' }, xfs: [0, 14, 164, 165, 166, 167] });
  const D1904 = xlsx([{ name: 'D', rows: [['date', 'value']].concat([0, 1, 2].map(i => [{ n: 43000 + i, s: 1 }, i])) }], { d1904: true, xfs: [0, 14] });
  try {
    await ev(() => SiliCoDrawTabs.open('workspace')); await page.waitForFunction(() => window.__sdtWorkspace && typeof window.__sdtWorkspace.list === 'function', null, { timeout: 15000 });

    // ---------- 1. rows longer than the header (file pick) ----------
    await pick([['short-header.csv', u8('group,value\n' + Array.from({ length: 8 }, (_, i) => G[i % 2] + ',' + (i + 1) + ',' + i * 3 + ',' + (i % 3 ? 'x' : 'y')).join('\n') + '\n')]]);
    await waitFile('short-header.csv');
    ok('rows longer than the header row: every column is kept, the ones without a name named “column 3”, “column 4” (before: dropped)', lines('short-header.csv')[0] === 'group,value,column 3,column 4' && lines('short-header.csv')[2] === 'treated,2,3,x', lines('short-header.csv').slice(0, 3));
    ok('…and said (a toast with Details: “2 columns without a name in the header row”)', /column/i.test(await toastT()) && await details() && (await kinds()).includes('unnamed') && /column 3/.test(await modalText()), [await toastT(), await modalText()]);
    await closeModal();

    // ---------- 2. Excel's sep=; line (a drop on Home) ----------
    await drop([['excel-sep.csv', u8('sep=;\r\n' + EU)]]); await waitFile('excel-sep.csv');
    ok('Excel’s “sep=;” first line: the separator it names is used, the line is not the header, the decimal commas are read', JSON.stringify(lines('excel-sep.csv')) === JSON.stringify(EU_STORED), lines('excel-sep.csv').slice(0, 3));
    await closeModal();
    await ev(() => SiliCoDrawTabs.open('workspace')); await settle(500);

    // ---------- 3. European thousands points beside decimal commas ----------
    const EUC = 'Probe;Gruppe;Zellen/ml;Gewicht\n' + Array.from({ length: 10 }, (_, i) => 'p' + i + ';' + (i % 2 ? 'A' : 'B') + ';' + (12000 + i * 1500).toLocaleString('de-DE') + ';' + (3 + i * 0.25).toFixed(2).replace('.', ',')).join('\n') + '\n';
    await pick([['eu-cells.csv', u8(EUC)]]); await waitFile('eu-cells.csv');
    ok('12.000 beside 3,25 (European Excel): read as 12000 and 3.25 (before: 12 and the text “3,25”, kept so)', lines('eu-cells.csv')[1] === 'p0,B,12000,3' && lines('eu-cells.csv')[2] === 'p1,A,13500,3.25', lines('eu-cells.csv').slice(0, 3));
    ok('…and nothing called uncertain', !(await kinds()).includes('dec-amb'), await modalText());
    await closeModal();

    // ---------- 4. only 1.234-shaped numbers in a semicolon file: uncertain, said, one click reads them as thousands ----------
    await pick([['eu-only.csv', u8('id;group;count\n' + Array.from({ length: 10 }, (_, i) => 's' + i + ';' + (i % 2 ? 'a' : 'b') + ';' + (1000 + i * 1111).toLocaleString('de-DE')).join('\n') + '\n')]]);
    await waitFile('eu-only.csv'); await settle(300);
    ok('1.000, 2.111 … in a semicolon file: read as written (1, 2.111) and said as uncertain in a dialog', lines('eu-only.csv')[2] === 's1,a,2.111' && (await kinds()).includes('dec-amb') && /1\.234|thousands/.test(await modalText()), [lines('eu-only.csv').slice(0, 3), await modalText()]);
    { const b = page.locator('#modal:not([hidden]) [data-do="ds-thousands"]'); if (await b.count()) { await b.click(); await settle(800); } }
    ok('…“Read them as thousands” writes the data set again with 1000, 2111 …', lines('eu-only.csv')[1] === 's0,b,1000' && lines('eu-only.csv')[2] === 's1,a,2111', lines('eu-only.csv').slice(0, 3));
    await closeModal();

    // ---------- 5. a workbook with a cover sheet and two sheets of tables ----------
    await pick([['workbook.xlsx', WORKBOOK]]); await waitFile('workbook-Lengths.csv');
    ok('a workbook of three sheets: Weights and Lengths each a data set, the cover sheet not (before: only the cover sheet, two lines of text)', has('workbook-Weights.csv') && has('workbook-Lengths.csv') && !has('workbook.csv') && lines('workbook-Weights.csv')[1] === 'm0,control,20' && lines('workbook-Lengths.csv')[10] === 'w9,treated,963', [has('workbook-Weights.csv'), has('workbook-Lengths.csv'), has('workbook.csv'), lines('workbook-Weights.csv').slice(0, 2)]);
    ok('…said: 2 data sets, and that About holds no table', /Added 2 data sets/.test(await toastT()) && await details() && /About/.test(await modalText()), [await toastT(), await modalText()]);
    await closeModal();

    // ---------- 6. merged header cells and a group label merged down its rows (a drop on Home) ----------
    await drop([['merged.xlsx', MERGED]]); await waitFile('merged.csv');
    ok('two header rows with merged cells joined into one name per column', lines('merged.csv')[0] === 'group,animal,weight (g) day 1,weight (g) day 7,length (mm) day 1,length (mm) day 7', lines('merged.csv').slice(0, 2));
    ok('…a group label merged down four rows fills each of them; 8 rows of values', lines('merged.csv').length === 9 && lines('merged.csv')[1] === 'control,m1,20,22,50,55' && lines('merged.csv')[4] === 'control,m4,23,25,53,58' && lines('merged.csv')[5] === 'treated,m5,24,26,54,59', lines('merged.csv'));
    await closeModal();
    await ev(() => SiliCoDrawTabs.open('workspace')); await settle(500);

    // ---------- 7. times and durations in .xlsx; 1900 and 1904 dates ----------
    await pick([['times.xlsx', TIMES], ['d1904.xlsx', D1904]]); await waitFile('times.csv'); await waitFile('d1904.csv');
    ok('[h]:mm:ss, mm:ss.0 and h:mm read as hours:minutes:seconds; dates and a date with a time as before (before: 1899-12-31 12:00 …)', JSON.stringify(lines('times.csv')) === JSON.stringify(['date,elapsed,lap,stamp,clock,value', '2021-01-01,12:00:00,0:04:53.8,2021-01-01 06:00,6:00,0', '2021-01-02,42:00:00,0:01:00.5,2021-01-02 06:00,18:00,1', '2021-01-03,1:30:00,0:14:24.0,2021-01-03 06:00,12:00,2']), lines('times.csv'));
    ok('a 1904 workbook’s dates (day 43000 is 2021-09-23)', JSON.stringify(lines('d1904.csv')) === JSON.stringify(['date,value', '2021-09-23,0', '2021-09-24,1', '2021-09-25,2']), lines('d1904.csv'));
    await closeModal();

    // ---------- 8. UTF-8 with a few Windows-1252 bytes ----------
    await pick([['mixed.csv', Buffer.concat([u8('name,group,value\nMüller,a,1\nSøren,b,2\n'), l1('Jürg,a,3\n'), u8('Zoë,b,4\nAndré,a,5\n')])]]); await waitFile('mixed.csv'); await settle(300);
    ok('a file mostly UTF-8 with one Windows-1252 line: Müller, Søren, Jürg, Zoë, André all read right (before: MÃ¼ller …)', lines('mixed.csv').map(l => l.split(',')[0]).slice(1).join(' ') === 'Müller Søren Jürg Zoë André', lines('mixed.csv'));
    ok('…and the mix is said', (await kinds()).includes('mixed-enc'), await modalText());
    await closeModal();

    // ---------- 9. a workbook under a .csv name; an old .xls ----------
    dialogs.length = 0;
    await pick([['renamed.csv', WORKBOOK], ['old.csv', Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(600, 0), u8('Workbook')])]]); await waitFile('renamed-Lengths.csv'); await settle(600);
    ok('an .xlsx saved under a .csv name is read as a workbook (before: its zip bytes kept as text)', has('renamed-Weights.csv') && has('renamed-Lengths.csv') && !has('renamed.csv'), fs.readdirSync(path.join(DATA, 'data')));
    ok('an old .xls (binary) is refused plainly, nothing kept', !has('old.csv') && dialogs.some(m => /old Excel|\.xls/.test(m)), dialogs);
    await closeModal();

    // ---------- 10. 200,000 rows by 6 columns: cut at a whole row, said; opening does not throw ----------
    const LONG = 'id,group,value,weight,day,plate\n' + Array.from({ length: 200000 }, (_, i) => i + ',' + (i % 3 ? 'a' : 'b') + ',' + (i % 97) / 10 + ',' + (i % 13) + ',' + (i % 7) + ',p' + (i % 4)).join('\n') + '\n';
    await pick([['long.csv', u8(LONG)]]); await waitFile('long.csv', 60000); await settle(800);
    { const L = lines('long.csv'), last = (L[L.length - 1] || '').split(','); ok('200,000 rows by 6 columns: cut at the cell cap at a whole row (before: the last row half kept)', L.length === 166666 && last.length === 6 && last[5] === 'p' + ((L.length - 2) % 4), [L.length, L[L.length - 1]]); }
    ok('…said in a dialog: how many rows were read and that the rest was left out', (await kinds()).includes('cut') && /166,665/.test(await modalText()), await modalText());
    await closeModal();
    errs.length = 0;
    ok('…and the workspace opens it without an error (before: “Maximum call stack size exceeded”, never opened)', await openSet('long.csv', 90000) && !errs.length, errs);

    // ---------- 11. 300,000 rows by 2 columns ----------
    await pick([['tall.csv', u8('group,value\n' + Array.from({ length: 300000 }, (_, i) => (i % 2 ? 'a' : 'b') + ',' + (i % 101) / 4).join('\n') + '\n')]]); await waitFile('tall.csv', 60000); await settle(800);
    ok('300,000 rows by 2 columns: all read', lines('tall.csv').length === 300001, lines('tall.csv').length);
    await closeModal(); errs.length = 0;
    ok('…and the workspace opens it without an error', await openSet('tall.csv', 90000) && !errs.length, errs);

    // ---------- 12. a quote never closed, through the file pick ----------
    await pick([['quote.csv', u8('group,value\na,1\n"b,2\nc,3\nd,4\n')]]); await waitFile('quote.csv'); await settle(300);
    ok('a quote never closed: said in a dialog with its row (before: only the plot’s Data… dialog said it)', (await kinds()).includes('open-quote') && /row 3/.test(await modalText()), await modalText());
    await closeModal();

    // ---------- 13. empty rows and an empty unnamed column (trailing separators) ----------
    await pick([['blank.csv', u8('group,value,\r\n' + Array.from({ length: 10 }, (_, i) => G[i % 2] + ',' + (i + 1) + ',').join('\r\n') + '\r\n,,\r\n,,\r\n,,\r\n')]]); await waitFile('blank.csv');
    ok('empty rows and an empty column without a name are left out (before: 3 rows of missing values and “column 3”)', JSON.stringify(lines('blank.csv')) === JSON.stringify(['group,value'].concat(Array.from({ length: 10 }, (_, i) => G[i % 2] + ',' + (i + 1)))), lines('blank.csv'));
    ok('…and said', await details() && (await kinds()).includes('empty') && /3 empty rows/.test(await modalText()), [await toastT(), await modalText()]);
    await closeModal();

    // ---------- 14. a table pasted as text aligned with spaces ----------
    await toList(); await q('.dw-bar button[data-do="paste"]').click(); await settle(300);
    await q('[data-form="paste"] textarea').fill('group   value   weight\n' + Array.from({ length: 10 }, (_, i) => (i % 2 ? 'ctrl' : 'drug') + '    ' + (1 + i * 0.3).toFixed(2) + '    ' + (20 + i)).join('\n') + '\n');
    await q('[data-form="paste"] input[type=text]').fill('aligned'); await q('[data-do="paste-ok"]').click(); await waitFile('aligned.csv');
    ok('a table aligned with spaces, pasted: three columns (before: one column of text)', lines('aligned.csv')[0] === 'group,value,weight' && lines('aligned.csv')[2] === 'ctrl,1.3,21', lines('aligned.csv').slice(0, 3));
    await closeModal();

    // ---------- 15. a minus sign U+2212; decimal commas with an exponent ----------
    await pick([['signs.csv', u8('g;v;w\n' + Array.from({ length: 8 }, (_, i) => (i % 2 ? 'a' : 'b') + ';−' + (1.5 + i).toFixed(1).replace('.', ',') + ';' + (1.5 + i).toFixed(1).replace('.', ',') + 'E-3').join('\n') + '\n')]]); await waitFile('signs.csv');
    ok('−1,5 (a minus sign U+2212) and 1,5E-3 read as numbers', lines('signs.csv')[1] === 'b,-1.5,0.0015' && lines('signs.csv')[2] === 'a,-2.5,0.0025', lines('signs.csv').slice(0, 3));
    await closeModal();

    // ---------- 16. guards: encodings (a drop on Home) ----------
    const ENC = { 'enc-utf8bom.csv': Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), u8(EU)]), 'enc-utf8.csv': u8(EU), 'enc-1252.csv': l1(EU), 'enc-16le.csv': u16le(EU, 1), 'enc-16le-nobom.csv': u16le(EU, 0), 'enc-16be.csv': u16be(EU, 1), 'enc-16be-nobom.csv': u16be(EU, 0), 'enc-16le-tab.csv': u16le(EU.replace(/;/g, '\t'), 1) };
    await drop(Object.entries(ENC)); for (const n of Object.keys(ENC)) await waitFile(n);
    { const bad = Object.keys(ENC).filter(n => JSON.stringify(lines(n)) !== JSON.stringify(EU_STORED)); ok('one European table (ä ø µ °, decimal commas) in UTF-8 with and without a BOM, Windows-1252, UTF-16 LE and BE with and without a BOM, tabs: the same data set', !bad.length, bad.map(n => n + ': ' + lines(n).slice(0, 2).join(' | '))); }
    await closeModal();
    await ev(() => SiliCoDrawTabs.open('workspace')); await settle(500);

    // ---------- 17. guards: line ends, quoted line breaks, missing values, text dates ----------
    await pick([['cr.csv', u8('a,b\r1,2\r3,4\r')], ['quoted.csv', u8('id,note,value\r\n1,"two\r\nlines, and a comma",0.5\r\n2,"say ""hi""",1.5\r\n')], ['missing.csv', u8('group,value\na,1\na,NA\nb,N/A\nb,-\nc,.\nc,8\n')], ['dates.csv', u8('date,value\n03/04/2021,1\n04/04/2021,2\n05/04/2021,3\n06/04/2021,4\n07/04/2021,5\n')]]);
    await waitFile('dates.csv');
    ok('CR-only line ends', JSON.stringify(lines('cr.csv')) === '["a,b","1,2","3,4"]', lines('cr.csv'));
    ok('quoted line breaks, commas and quotes kept in their cell', /^1,"two\r\nlines, and a comma",0\.5/.test(read('quoted.csv').split('\r\n').slice(1).join('\r\n')) && /"say ""hi"""/.test(read('quoted.csv')), read('quoted.csv'));
    { const T = await ev(t => { const P = dtParse(t), X = dtTable(P.rows, P.dec); return { miss: X.cols[1].missing, n: X.n }; }, read('missing.csv')); ok('NA, N/A, -, . read as missing, never 0', T.miss === 4 && T.n === 6, T); }
    await closeModal();
    ok('text dates whose day and month cannot be told apart: said when the set is opened', await openSet('dates.csv') && /day or the month comes first cannot be told/.test(await q('.dw').first().innerText()), (await q('.dw').first().innerText()).slice(0, 600));

    // ---------- 18. the plot's Data… dialog reads with the same reader ----------
    await ev(() => { try { homeShow(false); } catch (e) { /* none */ } SiliCoDrawTabs.close && SiliCoDrawTabs.close(); }); await settle(400);
    await ev(() => dpDataDialog(null, {})); await page.waitForSelector('#dpFile');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#dpFile')]);
    await chooser.setFiles({ name: 'short2.csv', mimeType: 'text/csv', buffer: u8('group,value\n' + Array.from({ length: 6 }, (_, i) => G[i % 2] + ',' + (i + 1) + ',' + i * 3).join('\n') + '\n') }); await settle(600);
    ok('the plot’s Data… dialog: the column past the header is shown and named', (await page.locator('#dpPrev th').count()) === 3 && /column 3/.test(await page.locator('#dpPrev').innerText()) && /column/.test(await page.locator('#dpNotes').innerText()), [await page.locator('#dpPrev th').count(), await page.locator('#dpNotes').innerText()]);
    await ev(() => closeModal());
    await shot('oddfiles-end');
  } catch (e) { ok('the check ran to the end', false, String(e && e.stack || e).slice(0, 900)); }
  const passed = steps.filter(s => s.pass).length;
  return { pass: passed === steps.length && steps.length > 0, passed, of: steps.length, failed: steps.filter(s => !s.pass), steps };
};
