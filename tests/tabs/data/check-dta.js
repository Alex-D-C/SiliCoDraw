// Stata .dta files through the real import paths (round dta, 2026-12-09). A step file for the checks' Playwright runner (shot.js), at the tester's
// screen size (W=1366 H=900), on a fresh figures folder. The .dta files are made up and were written by pandas (make-ref-dta.py, beside this file,
// writes them into dta/ with ref-dta.json: what pandas reads from each, cell by cell); this check reads them from there.
// What each step proves:
// - a .dta dropped on Home becomes a data set: its cells = pandas' reading (value labels in place of their codes, missing values . and .a-.z
//   empty, %td %tc %tm %tq as readable dates, strL, Unicode), and the reading is said (labels, missing values, descriptions, dates, a cut cell)
// - (fudata, 2026-12-10) the stored CSV is a plain table (its header first, no "# " line), and the file's label, the variables' labels and the value labels
//   are in a sidecar beside it, data/<name>.labels.json (made for that data set, read strictly)
// - "Keep the codes instead" writes the codes (1, 2 …) and "Use the value labels again" the labels; the sidecar says which
// - a data set made by round dta (the "# " lines above the header) still opens: its table, and its descriptions in Show and in the workspace
// - a sidecar that is not right for its data set (another set's name, a wrong type) is not used; deleting a data set deletes its sidecar; a data set added
//   under a name whose sidecar was left behind does not take it
// - Home → Data's Show and the workspace show the descriptions: under the column names, in the column titles and in "What SiliCoDraw read"
// - formats 117, 118 big-endian, 119, 114 and 115 through the workspace's "Add a data file…" = pandas' reading, cell by cell
// - the plot's Data… dialog reads a .dta, and a data set kept from it keeps the labels in its sidecar
// - hostile files (cut short, 2^40 rows, 60,000 variables, a wrong tag, a 4 GB strL, a 2 GB label table, Stata 9, Stata 18, junk) and an SPSS .sav
//   are refused with a plain sentence, quickly, and nothing is kept
// Returns {pass, passed, of, failed, steps}.
const fs = require('fs'), path = require('path');
module.exports = async (page, ctx, { shot }) => {
  const DATA = process.env.DATA, steps = [], ok = (name, pass, got) => { steps.push({ name, pass: !!pass, got: pass ? undefined : (typeof got === 'string' ? got : JSON.stringify(got)).slice(0, 900) }); };
  const q = s => page.locator('.sdt[data-tab="workspace"] ' + s);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const settle = (ms = 400) => page.waitForTimeout(ms);
  const dialogs = [], errs = [];
  page.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  page.on('pageerror', e => errs.push(String(e && (e.stack || e.message) || e).slice(0, 700)));
  page.setDefaultTimeout(15000);
  const HERE = __dirname, REF = JSON.parse(fs.readFileSync(path.join(HERE, 'ref-dta.json'), 'utf8')), file = n => fs.readFileSync(path.join(HERE, 'dta', n));
  const setPath = n => path.join(DATA, 'data', n), has = n => fs.existsSync(setPath(n)), read = n => has(n) ? fs.readFileSync(setPath(n), 'utf8') : null;
  const labN = n => n.replace(/\.csv$/, '').replace(/_/g, '--') + '.labels.json', lab = n => { const t = read(labN(n)); try { return t == null ? null : JSON.parse(t); } catch (e) { return 'not JSON'; } };   // (fudata) the sidecar beside a data set
  const sets = () => fs.existsSync(path.join(DATA, 'data')) ? fs.readdirSync(path.join(DATA, 'data')).filter(n => /\.csv$/.test(n)).sort() : [];
  const waitFile = async (n, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (has(n)) { await settle(300); return true; } await settle(150); } return false; };
  const modalText = () => ev(() => { const b = document.querySelector('#modal:not([hidden]) #modalBox [data-dsread]'); return b ? b.textContent.replace(/\s+/g, ' ') : ''; });
  const kinds = () => ev(() => [...document.querySelectorAll('#modal:not([hidden]) #modalBox [data-dsread] [data-k]')].map(e => e.dataset.k));
  const closeModal = () => ev(() => { const b = document.querySelector('#modal:not([hidden]) #dsReadOk') || document.querySelector('#modal:not([hidden]) #dsOk'); if (b) b.click(); });
  const toList = async () => { await ev(() => window.__sdtWorkspace.list()); await settle(400); };
  const pick = async files => { await toList(); await q('.dw-bar input[type=file][accept^=".csv,.tsv,.txt,.xlsx"]').setInputFiles(files.map(([name, buf]) => ({ name, mimeType: 'application/x-stata-dta', buffer: buf }))); };
  // a drop on Home, as the browser makes it (DataTransfer with files; a .dta has no media type most of the time)
  const drop = async files => {
    await ev(() => fig.home('data')); await settle(500);
    return ev(F => { const dt = new DataTransfer(); for (const [n, b64] of F) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); dt.items.add(new File([u], n, { type: '' })); }
      const H = document.querySelector('#home'), t = H.querySelector('.sdt[data-tab="workspace"] .dw-list') || H.querySelector('#hmMain') || H;
      t.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); t.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); return true; }, files.map(([n, b]) => [n, b.toString('base64')]));
  };
  // a stored data set read by the page's own reader, against pandas' table (numbers compared as numbers)
  const same = (x, y) => x === y || (x !== '' && y !== '' && isFinite(+x) && isFinite(+y) && +x === +y);
  const cmp = async (n, X) => { const t = read(n); if (t == null) return ['missing ' + n]; const rows = await ev(t => dtParse(t).rows, t), bad = [];
    if (rows.length !== X.length) bad.push(['rows', rows.length, X.length]);
    for (let i = 0; i < Math.min(rows.length, X.length); i++) for (let j = 0; j < X[i].length; j++) { const a = rows[i][j] == null ? '' : String(rows[i][j]).trim(); if (!same(a, X[i][j])) bad.push([i, j, a, X[i][j]]); }
    return bad; };

  await page.waitForFunction(() => window.fig && window.SiliCoDrawTabs && SiliCoDrawTabs.has && SiliCoDrawTabs.has('workspace'), null, { timeout: 30000 });
  await ev(() => fig.home('data')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw-bar, .sdt[data-tab="workspace"] [data-empty="data"]', { timeout: 30000 }); await settle(600);
  ok('a fresh folder: no data sets yet', sets().length === 0, sets());

  // 1. survey-118.dta dropped on Home
  { const E = REF.files['survey-118.dta'], t0 = Date.now(); await drop([['survey-118.dta', file('survey-118.dta')]]);
    const got = await waitFile('survey-118.csv'); await settle(600); const k = await kinds(), mt = await modalText();
    ok('survey-118.dta dropped on Home: kept as the data set survey-118.csv, and “What was read” opens (one note cut a long cell) in ' + (Date.now() - t0) + ' ms', got && k.includes('dta') && k.includes('cut-cells'), { got, k, dialogs });
    ok('…it says what the reading did: the format and label, value labels in place of codes (and the code without one), the missing values by kind, the descriptions, the dates',
      ['dta', 'dta-labels', 'dta-nolab', 'dta-miss', 'dta-varlab', 'dta-dates'].every(x => k.includes(x)) && /format 118/.test(mt) && /Made-up survey, 14 people \(Umfrage\)/.test(mt) && /\.a 1/.test(mt) && /\.z 1/.test(mt) && /agree: 1 cell holds a code without a value label \(9\)/.test(mt) && /visit \(%td\), stamp \(%tc\), month \(%tm\), quarter \(%tq\)/.test(mt), { k, mt: mt.slice(0, 900) });
    const bad = await cmp('survey-118.csv', E.rows);
    ok('…its cells = pandas’ reading, cell by cell (' + E.rows.length * E.rows[0].length + ' cells): labels for sex and agree, 9 kept, . and .a .b .c .z empty, dates readable, Zürich São Paulo 東京, a strL, a long text cut at 1,000', !bad.length, bad.slice(0, 6));
    const csv0 = read('survey-118.csv') || '', L0 = lab('survey-118.csv');
    ok('…the stored CSV is a plain table, its header first and no “# ” line (fudata); the file, its label, each variable’s label and the value labels are in data/survey-118.labels.json beside it', csv0.startsWith(E.rows[0].join(',') + '\r\n') && !/(^|\n)"?#/.test(csv0) && !!L0 && L0.v === 1 && L0.set === 'survey-118.csv' && L0.src === 'survey-118.dta' && L0.format === 118 && L0.label === 'Made-up survey, 14 people (Umfrage)' && L0.cols.age === 'Age in years' && L0.cols.city === 'City (Ort)' && L0.values.sex === '1 = female; 2 = male' && L0.codes === false, { csv: csv0.slice(0, 120), L0 });
    // the codes, and back
    const cb = page.locator('#modal:not([hidden]) [data-do="ds-codes"]'); const hasB = await cb.count();
    if (hasB) { await cb.click(); await settle(900); }
    const bc = await cmp('survey-118.csv', E.codes), t1 = read('survey-118.csv') || '', L1 = lab('survey-118.csv');
    ok('…“Keep the codes instead (1, 2 …)” writes the codes (sex 1 / 2, agree 1-5), the rest the same; the CSV stays plain and the sidecar says the codes were kept, the value labels still listed', hasB && !bc.length && !/(^|\n)"?#/.test(t1) && !!L1 && L1.codes === true && L1.values.sex === '1 = female; 2 = male', { hasB, bc: bc.slice(0, 4), L1 });
    if (hasB) { await cb.click(); await settle(900); }
    const bl = await cmp('survey-118.csv', E.rows), lt = await ev(() => (document.querySelector('#modal:not([hidden]) [data-do="ds-codes"]') || {}).textContent || '');
    ok('…and “Use the value labels again” writes the labels back (the sidecar: codes false)', hasB && !bl.length && (lab('survey-118.csv') || {}).codes === false && /Keep the codes instead/.test(lt), { bl: bl.slice(0, 4), lt });
    await closeModal(); await settle(300); }

  // 2. Home → Data's Show: the descriptions under the column names
  { await toList(); const b = q('[data-n="survey-118.csv"] button[data-do="show"]'); const n = await b.count(); if (n) { await b.click(); await settle(700); }
    const r = await ev(() => { const m = document.querySelector('#modal:not([hidden]) #modalBox'); if (!m) return null; const th = [...m.querySelectorAll('thead th')]; return { sub: (m.querySelector('p.muted') || {}).textContent || '', desc: th.map(t => (t.querySelector('[data-ds-desc]') || {}).textContent || ''), title: th.map(t => t.title || ''), cell: (m.querySelector('tbody tr td:nth-child(3)') || {}).textContent }; });
    ok('Show (Home → Data): the data set’s label from the file, each column’s description under its name, the value labels in its title, the labels in the cells', !!r && /from the Stata file survey-118\.dta: “Made-up survey, 14 people \(Umfrage\)”/.test(r.sub) && r.desc[1] === 'Age in years' && r.desc[2] === 'Sex of the respondent' && /1 = female; 2 = male/.test(r.title[2]) && r.cell === 'female', r);
    await closeModal(); await settle(300); }

  // 3. the workspace: what SiliCoDraw read, the descriptions, the column titles
  { await toList(); await q('[data-n="survey-118.csv"] button[data-do="open"]').click(); const opened = await page.waitForSelector('.dw[data-set="survey-118.csv"]', { timeout: 60000 }).then(() => true, () => false); await settle(900);
    const r = await ev(() => { const W = document.querySelector('.sdt[data-tab="workspace"]'), box = W && W.querySelector('[data-dta="box"]'); return { from: box && (box.querySelector('[data-dta="from"]') || {}).textContent, items: box ? [...box.querySelectorAll('[data-dta="list"] li')].map(l => l.textContent) : [], th: W ? [...W.querySelectorAll('[data-calm="table"] thead th')].map(t => [t.textContent, t.title]) : [] }; });
    ok('the workspace opens the data set; “What SiliCoDraw read” names the Stata file and its label and says how many columns have a description', opened && /^From the Stata file survey-118\.dta: “Made-up survey, 14 people \(Umfrage\)”\. 12 columns have a description/.test(r.from || ''), r.from);
    ok('…its list of descriptions has every column, with the value labels (sex: “Sex of the respondent · labels: 1 = female; 2 = male”)', r.items.length === 12 && r.items.includes('sex: Sex of the respondent · labels: 1 = female; 2 = male') && r.items.includes('visit: Date of the visit'), r.items);
    ok('…and a column’s title in the table gives its description (age: “Age in years”)', r.th.some(([h, t]) => h === 'age' && t === 'Age in years') && r.th.some(([h, t]) => h === 'sex' && /^Sex of the respondent · labels: 1 = female/.test(t)), r.th);
    await shot('dta-workspace'); }

  // 4. the other formats through the workspace's "Add a data file…"
  { const L = ['panel-117.dta', 'survey-118-msf.dta', 'wide-119.dta', 'old-114.dta', 'old-115.dta'], d0 = dialogs.length;
    for (const f of L) { await pick([[f, file(f)]]); await waitFile(f.replace(/\.dta$/, '.csv')); await closeModal(); await settle(300); }
    const res = []; for (const f of L) { const E = REF.files[f], bad = await cmp(f.replace(/\.dta$/, '.csv'), E.rows); res.push([f, E.rows.length * E.rows[0].length, bad.slice(0, 3)]); }
    ok('formats 117 (Latin-1 text, %tw %th %ty), 118 big-endian, 119 (40 variables, strL), 114 (big-endian) and 115 added through “Add a data file…”: each = pandas’ reading, cell by cell (' + res.map(r => r[0] + ' ' + r[1]).join(', ') + ')', res.every(r => !r[2].length) && dialogs.length === d0, { res, dialogs: dialogs.slice(d0) });
    const h = (read('old-114.csv') || '').split('\r\n')[0], L4 = lab('old-114.csv'); ok('…an old file keeps its label too, in its sidecar (old-114.labels.json: format 114, “Made-up field trial (114)”), its CSV plain', h === REF.files['old-114.dta'].rows[0].join(',') && !!L4 && L4.format === 114 && L4.label === 'Made-up field trial (114)', { h, L4 }); }

  // 5. the plot's Data… dialog
  { const r = await ev(async b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); fig.home(false); await new Promise(r => setTimeout(r, 300)); dpDataDialog(null, { file: new File([u], 'panel-117.dta') }); await new Promise(r => setTimeout(r, 1200));
      const m = document.querySelector('#modal:not([hidden]) #modalBox'); return m ? { notes: (m.querySelector('#dpNotes') || {}).textContent || '', cols: m.querySelectorAll('#dpPrev th').length, cell: [...m.querySelectorAll('#dpPrev td')].map(t => t.textContent).slice(0, 12), keep: !!(m.querySelector('#dpKeep') || {}).checked } : null; }, file('panel-117.dta').toString('base64'));
    ok('the plot’s Data… dialog reads a .dta: its table (9 columns, Müller, farming) and the reading’s notes (“read from a Stata file”)', !!r && /read from a Stata file \(format 117/.test(r.notes) && r.cols >= 9 && r.cell.includes('Müller') && r.cell.includes('farming'), r);
    let kept = false; if (r) { await ev(() => { const n = document.querySelector('#modal:not([hidden]) #dpName'); if (n) n.value = 'from-dialog'; }); await ev(() => document.querySelector('#modal:not([hidden]) #dpGo').click()); kept = await waitFile('from-dialog.csv', 8000); }
    const LD = lab('from-dialog.csv'); ok('…a data set kept from it (Keep as a data set) is a plain CSV with the file’s labels in its sidecar (from-dialog.labels.json: panel-117.dta, “Made-up firms (117)”)', kept && !/(^|\n)"?#/.test(read('from-dialog.csv') || '') && !!LD && LD.set === 'from-dialog.csv' && LD.src === 'panel-117.dta' && LD.format === 117 && LD.label === 'Made-up firms (117)', { csv: (read('from-dialog.csv') || '').slice(0, 120), LD });
    await ev(() => { if (!document.querySelector('#modal').hidden) closeModal(); }); await settle(300); }

  // 5b. (fudata) a data set made by round dta (its labels as "# " lines above the header, as dtAboutText wrote them then) still opens; a sidecar that is not
  // right is not used; deleting a data set deletes its sidecar; a sidecar left behind is not taken by a new data set of that name
  { const E = REF.files['survey-118.dta'];
    const old = await ev(async b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const S = (await dtReadFile('survey-118.dta', u)).sets[0]; return dtAboutText(S.about) + dtCsv(S.rows); }, file('survey-118.dta').toString('base64'));
    fs.writeFileSync(setPath('round-dta.csv'), old);
    await ev(() => fig.home('data')); await page.waitForSelector('.sdt[data-tab="workspace"] .dw', { timeout: 15000 }).catch(() => {}); await settle(500);   // (the Data… dialog left the workspace)
    await toList(); const b = q('[data-n="round-dta.csv"] button[data-do="show"]'); const n = await b.count(); if (n) { await b.click(); await settle(700); }
    const r = await ev(() => { const m = document.querySelector('#modal:not([hidden]) #modalBox'); if (!m) return null; const th = [...m.querySelectorAll('thead th')]; return { sub: (m.querySelector('p.muted') || {}).textContent || '', head: th.map(t => t.firstChild ? t.firstChild.textContent : ''), desc: th.map(t => (t.querySelector('[data-ds-desc]') || {}).textContent || '') }; });
    await closeModal(); await settle(300);
    const bad = await cmp('round-dta.csv', E.rows);
    ok('a data set made by round dta (its labels as “# ” lines above the header) still reads as its table, cell by cell, and Show gives its label and descriptions', /^# SiliCoDraw data from a Stata file: survey-118\.dta/.test(old) && !bad.length && !!r && /from the Stata file survey-118\.dta: “Made-up survey, 14 people \(Umfrage\)”/.test(r.sub) && r.head[0] === E.rows[0][0] && r.desc[1] === 'Age in years', { bad: bad.slice(0, 3), r });
    await toList(); await q('[data-n="round-dta.csv"] button[data-do="open"]').click(); const opened = await page.waitForSelector('.dw[data-set="round-dta.csv"]', { timeout: 60000 }).then(() => true, () => false); await settle(900);
    const from = await ev(() => { const b = document.querySelector('.sdt[data-tab="workspace"] [data-dta="from"]'); return b ? b.textContent : ''; });
    ok('…and the workspace opens it with “From the Stata file survey-118.dta …” and its descriptions; nothing was written beside it', opened && /^From the Stata file survey-118\.dta: “Made-up survey, 14 people \(Umfrage\)”\. 12 columns have a description/.test(from) && lab('round-dta.csv') === null && read('round-dta.csv') === old, from);
    // a sidecar that is not right: another set's name in it, then a description that is no text
    const good = read(labN('wide-119.csv'));
    const showSub = async nm => { await toList(); const bb = q('[data-n="' + nm + '"] button[data-do="show"]'); if (await bb.count()) { await bb.click(); await settle(700); } const t = await ev(() => { const m = document.querySelector('#modal:not([hidden]) #modalBox'); return m ? { sub: (m.querySelector('p.muted') || {}).textContent || '', desc: m.querySelectorAll('[data-ds-desc]').length } : null; }); await closeModal(); await settle(300); return t; };
    const J = JSON.parse(good), seen = [];
    fs.writeFileSync(setPath(labN('wide-119.csv')), JSON.stringify(Object.assign({}, J, { set: 'other.csv' }))); seen.push(await showSub('wide-119.csv'));
    fs.writeFileSync(setPath(labN('wide-119.csv')), JSON.stringify(Object.assign({}, J, { cols: Object.assign({}, J.cols, { [Object.keys(J.cols)[0]]: 7 }) }))); seen.push(await showSub('wide-119.csv'));
    fs.writeFileSync(setPath(labN('wide-119.csv')), good); seen.push(await showSub('wide-119.csv'));
    ok('a sidecar naming another data set, or with a description that is no text, is not used (the table still shows, without descriptions); put right, it is used again', seen.length === 3 && seen[0] && !/Stata file/.test(seen[0].sub) && seen[0].desc === 0 && seen[1] && !/Stata file/.test(seen[1].sub) && seen[1].desc === 0 && seen[2] && /Stata file wide-119\.dta/.test(seen[2].sub) && seen[2].desc > 0, seen);
    // deleting a data set deletes its sidecar; a sidecar left behind (the CSV deleted outside SiliCoDraw) is not taken by a new data set of that name
    const del = await ev(async () => await dsDelete('survey-118-msf.csv'));
    ok('deleting a data set (survey-118-msf.csv) deletes its sidecar too', del === true && !has('survey-118-msf.csv') && !has(labN('survey-118-msf.csv')), { del, csv: has('survey-118-msf.csv'), side: has(labN('survey-118-msf.csv')) });
    fs.writeFileSync(setPath(labN('plain-made-up.csv')), JSON.stringify({ v: 1, set: 'plain-made-up.csv', src: 'gone.dta', format: 118, label: 'Left behind', cols: { a: 'stale words' }, values: {}, codes: false }));
    await pick([['plain-made-up.csv', Buffer.from('a,b\n1,2\n3,4\n')]]); await waitFile('plain-made-up.csv'); await closeModal(); await settle(600);
    const sh = await showSub('plain-made-up.csv');
    ok('a sidecar left behind under a name is removed when a new data set (a plain CSV) takes that name, and its words are not shown', has('plain-made-up.csv') && !has(labN('plain-made-up.csv')) && !!sh && !/Stata file|Left behind/.test(sh.sub) && sh.desc === 0, { side: has(labN('plain-made-up.csv')), sh }); }

  // 6. hostile files and an SPSS file: refused, quickly, plainly; nothing kept
  { const before = sets(), L = Object.keys(REF.hostile), res = [];
    for (const f of L.concat(['spss.sav'])) { const d0 = dialogs.length, t0 = Date.now(), b = f === 'spss.sav' ? Buffer.concat([Buffer.from('$FL2@(#) made-up'), Buffer.alloc(300)]) : file(f);
      await drop([[f, b]]); let w = 0; while (dialogs.length === d0 && w < 40) { await settle(100); w++; } res.push([f, Date.now() - t0, dialogs.slice(d0).join(' | ')]); }
    const after = sets();
    ok('hostile .dta files and an SPSS .sav dropped on Home: each refused with a plain sentence (“Could not add …: it …”) in under 3 s, nothing kept', res.every(([f, ms, m]) => ms < 3000 && /^Could not add \S+: (it |the file )/.test(m)) && after.join() === before.join(), { res, added: after.filter(n => !before.includes(n)) });
    ok('…the SPSS file is named as such (save it as .csv, .xlsx or Stata .dta), Stata 9 names Stata 10, Stata 18 names the format', /SPSS file.*\.csv, \.xlsx or Stata \.dta/.test(res[res.length - 1][2]) && /Stata 9 or older \(format 113\).*Stata 10/.test((res.find(r => r[0] === 'old-113.dta') || [])[2] || '') && /format 121/.test((res.find(r => r[0] === 'new-121.dta') || [])[2] || ''), res.map(r => r[2].slice(0, 160))); }

  ok('no page errors', !errs.length, errs);
  const passed = steps.filter(s => s.pass).length;
  return { pass: passed === steps.length, passed, of: steps.length, failed: steps.filter(s => !s.pass), steps };
};
