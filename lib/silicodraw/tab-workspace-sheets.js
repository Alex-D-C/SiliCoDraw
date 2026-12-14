/* SiliCoDraw's own code (MIT License). The Data workspace's recording sheets (item 80, phases 1 to 3, 2026-12-07; dev design
   design-80-recording-sheets.md, decisions D31-D39): empty tables for the bench, in the column layouts the workspace reads with no question.
   Eight sheets (groups, before and after, a time course per animal, survival per animal, counts in categories, two measurements, a plate with
   one value per well, technical replicates); phase 3 adds a dose–response and a standard curve (standards and unknowns, the unknowns read off the
   line) and the .xlsx download (a minimal workbook on the editor's own zip writer: the marker lines as its top rows, which the reader skips). Phase 2: the CSV starts with marker lines (# SiliCoDraw recording sheet: …, the date, experimenter,
   protocol, units, blinded or not) that the editor's reader skips (dtParse: notes.marks) and the workspace copies into the log; a time course is
   wide on paper (a column per time) and long in the CSV (D32); a plate prints as a well map, then its long table; a blinded form writes codes
   (blind_group) in place of the groups, with the key (code → condition) as its own CSV and page, kept apart. One plan gives both forms: a CSV to
   type into (the editor's dtCsv, with its guard against formulas) and a printed page (the editor's own PDF export, pdfOfScenes: one page per
   chunk of rows, the header row on every page, laid out in the area A4 and US Letter share so either paper fits). "Edit the sheet first"
   writes the pages as a new figure file and opens it; otherwise no figure is kept. Missing is blank, never 0; every animal keeps its row; a
   note column on every sheet. The page checks its own plan: a made-up filled copy is read by the workspace's reading (core.read) and the page
   says whether a question would be asked. Loaded by tab-workspace.js (api.loadScript('sheets')): sdtPart.mount(box, core). Text from the user
   is data: built with api.ui.el (textContent), and escaped in the drawing. */
(function () {
  'use strict';
  const CSS = `
.dw-sheets .dw-kinds{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}
.dw-sheets .dw-kind{display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-align:left;height:auto;padding:9px 11px;border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--ink);white-space:normal;line-height:1.35}
.dw-sheets .dw-kind b{font-weight:650}.dw-sheets .dw-kind span{color:var(--muted);font-size:12px}
.dw-sheets .dw-kind[aria-pressed="true"]{border-color:var(--accent);background:var(--accent-soft);box-shadow:inset 0 0 0 1px var(--accent)}
.dw-sheets .dw-form2{display:grid;grid-template-columns:minmax(0,1fr);gap:4px 14px}
@container (min-width:760px){.dw-sheets .dw-form2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
.dw-sheets .dw-form2 label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--ink-2);min-width:0}
.dw-sheets .dw-form2 input,.dw-sheets .dw-form2 select{height:28px;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--ink);padding:0 6px;font:inherit;font-size:13px;min-width:0;max-width:100%;box-sizing:border-box}
.dw-sheets .dw-two-in{display:flex;gap:6px}.dw-sheets .dw-two-in input{flex:1}.dw-sheets .dw-two-in select{flex:0 0 auto;width:7.5em}
.dw-sheets .dw-cols{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;overflow-wrap:anywhere}
.dw-sheets .dw-instr{margin:0;padding-left:18px;font-size:12.5px;line-height:1.5}
.dw-sheets .dw-pv th small{display:block;font-weight:400;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px}
.dw-sheets .dw-ok{color:var(--ink-2)}
.dw-sheets .dw-chk{flex-direction:row!important;align-items:center;gap:6px!important;font-size:13px!important;color:var(--ink)!important}
.dw-sheets .dw-chk input{height:auto!important;width:auto}
`;
  const PAPER = { a4: { mm: 210, w: 2100, h: 2970, label: 'A4 (210 × 297 mm)', word: 'A4' }, letter: { mm: 215.9, w: 2159, h: 2794, label: 'US Letter (8.5 × 11 in)', word: 'US Letter' } };   // in tenths of a mm
  const AREA = { w: 1846, h: 2540 };   // the printable area A4 and US Letter share with 12.7 mm margins (design 6): a sheet made for one fits the other
  const IDS = ['animal_id', 'sample_id', 'mouse_id', 'worm_id', 'patient_id'];   // (D39) any of them reads the same (the workspace's unit words)
  const UNITS = [['', 'no unit'], ['um', 'µm'], ['nm', 'nm'], ['mm', 'mm'], ['cm', 'cm'], ['ug', 'µg'], ['mg', 'mg'], ['g', 'g'], ['kg', 'kg'], ['ul', 'µL'], ['ml', 'mL'],
    ['s', 's'], ['min', 'min'], ['h', 'h'], ['days', 'days'], ['pct', '%'], ['au', 'a.u.'], ['rfu', 'RFU'], ['degc', '°C'], ['bpm', 'bpm'], ['mmhg', 'mmHg']];
  const ROW_H = 80, HEAD_H = 120, FIRST_ROWS = 22, NEXT_ROWS = 28, FOOT = 60;   // rows 8 mm high for handwriting (design 6)
  const SHEETS = [
    { k: 'groups', name: 'Groups', sub: 'One value per animal or sample, in two or more groups.', offers: 'Dot, box or bar plot. Two groups: Welch’s or Student’s t test, or Mann–Whitney. Three or more: ANOVA with Tukey, or Kruskal–Wallis.' },
    { k: 'paired', name: 'Before and after', sub: 'The same animals measured in each condition: one row per animal and condition.', offers: 'Paired plot (a line per animal). Two conditions: paired t test or Wilcoxon signed-rank. Three or more: Friedman’s test.' },
    { k: 'survival', name: 'Survival (time to event)', sub: 'One row per animal: the day it died or was censored.', offers: 'Survival curves (Kaplan–Meier), the log-rank test and median survival. The plates are pooled within each condition, and the methods say so.' },
    { k: 'counts', name: 'Counts in categories', sub: 'An outcome per animal (normal, abnormal …), or counts per plate (alive, dead).', offers: 'Stacked bars of the shares; chi-square and Cramér’s V; for a 2 × 2 table also Fisher’s exact test, the risk difference, the relative risk and the odds ratio.' },
    { k: 'xy', name: 'Two measurements', sub: 'Two values per animal, to see how they go together.', offers: 'Scatter plot with the line and its band; Pearson’s and Spearman’s correlation and the least-squares line.' }];
  SHEETS.splice(2, 0, { k: 'time', name: 'Time course', sub: 'The same animals measured at several times: on paper a row per animal, in the CSV a row per animal and time.', offers: 'A line plot of each animal over time, and a summary per animal (its mean, slope, last value or last minus first) that the group test is then run on.' });
  SHEETS.push({ k: 'plate', name: 'Plate: one value per well', sub: 'A 96- or 384-well plate: a well map to print, and one row per well in the CSV.', offers: 'As for groups: dot, box or bar plot and the group tests. A plate that holds several conditions is read as a batch; with one condition per plate (three plates or more), the plate is the unit and n counts plates.' },
    { k: 'reps', name: 'Technical replicates', sub: 'Several readings of each sample: one row per reading.', offers: 'Each sample is the unit that repeats: a summary per sample (its mean), then the group test on the samples, so n counts samples, not readings.' });
  // (phase 3) the two analyses that came after phase 1: a dose–response (item 87, round 4: the four-parameter logistic) and a standard curve (item 78: the calibration line)
  SHEETS.push({ k: 'dose', name: 'Dose–response', sub: 'A response at each dose: one row per well or sample, the doses filled in.', offers: 'Under Two measurements: a dose–response curve (the four-parameter logistic: its EC50 or IC50, Hill slope, top and bottom), offered when 5 or more doses above 0 span 10-fold or more. Dose 0 (the controls) stays on the sheet; the curve’s log axis leaves it out and says so.' },
    { k: 'calib', name: 'Standard curve', sub: 'Standards of known concentration and unknown samples: the unknowns are read off the line.', offers: 'Under Two measurements: a calibration line (least squares) with LOD and LOQ (ICH Q2(R2)); each unknown (its concentration left blank) read off the line, saying when it lies outside the standards or below the LOQ.' });
  const NOT_YET = 'Not here yet: a sheet for a questionnaire (its items are named per study).';
  // (phase 3) the units of a dose and of a concentration, as column names the workspace labels (dose_uM: “dose (µM)”, conc_ng_ml: “conc (ng/mL)”)
  const DOSE_U = [['nM', 'nM'], ['uM', 'µM'], ['mM', 'mM'], ['ng_ml', 'ng/mL'], ['ug_ml', 'µg/mL'], ['mg_l', 'mg/L'], ['mg_kg', 'mg/kg'], ['pct', '%'], ['', 'no unit']];
  const CONC_U = [['ng_ml', 'ng/mL'], ['pg_ml', 'pg/mL'], ['ug_ml', 'µg/mL'], ['mg_l', 'mg/L'], ['nM', 'nM'], ['uM', 'µM'], ['mM', 'mM'], ['pct', '%'], ['', 'no unit']];
  const numList = s => String(s || '').split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
  const NUM_OK = /^\d{1,9}(\.\d{1,9})?$|^\d(\.\d{1,9})?e-?\d{1,2}$/i;
  const BLINDABLE = new Set(['groups', 'time', 'survival', 'counts', 'plate', 'reps']);   // (design 5.5) a sheet with groups between animals; before and after and two measurements have none to hide
  const TIME_W = [['day', 'day'], ['week', 'week'], ['hour', 'hour'], ['visit', 'visit']];
  const FORMATS = { 96: { r: 8, c: 12 }, 384: { r: 16, c: 24 } };
  const KEY_AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // a key id's letters: no 0/O or 1/I (as Lab tools' codes)
  const rndInt = n => { const u = new Uint32Array(1); crypto.getRandomValues(u); return u[0] % n; };
  // the marker lines carry no separator or quote (a spreadsheet would split them into cells); the reader joins cells again anyway
  const markSafe = t => String(t == null ? '' : t).replace(/\s*[,;\t]\s*/g, ' / ').replace(/"/g, "'").replace(/[\r\n]+/g, ' ').trim();
  const PREFIX = { animal: 'A', sample: 'S', mouse: 'M', worm: 'W', patient: 'P' };
  const lsGet = k => { try { return localStorage.getItem('fig.tab.workspace.' + k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem('fig.tab.workspace.' + k, v); } catch (e) { /* a convenience only */ } };
  const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/µ/g, 'u').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40).replace(/_+$/, '');
  const fileWord = s => String(s || '').replace(/_/g, '-').replace(/[^A-Za-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const list = s => { const out = []; for (const x of String(s || '').split(/[,;\n]/)) { const t = x.trim().slice(0, 40); if (t && !out.some(y => y.toLowerCase() === t.toLowerCase())) out.push(t); } return out; };
  const cap = s => String(s || '').replace(/^./, c => c.toUpperCase());
  // the paper by the browser's language (D36): US Letter for en-US, A4 otherwise; a choice made here is kept in this browser
  const paperDefault = () => { const k = lsGet('sheetPaper'); if (k === 'a4' || k === 'letter') return k; return String(navigator.language || '').toLowerCase() === 'en-us' ? 'letter' : 'a4'; };

  document.currentScript.sdtPart = {
    mount(box, core) {
      const { api, el, btn, say, ED } = core;
      api.ui.style('workspace-sheets', CSS);
      const S = { k: lsGet('sheetKind') || 'groups', idw: 'animal_id', idr: 'sample_id', m1: 'body length', u1: 'um', m2: 'weight', u2: 'mg', groups: 'control, treated', conds: 'before, after', outcomes: 'normal, abnormal', layout: 'animal', per: 10, plates: 2, perPlate: 15, paper: paperDefault(), title: '',
        tw: 'day', times: '0, 7, 14, 21', fmt: '96', arr: 'cols', nplates: 1, long: true, reps: 3, blind: false, key: null,
        idd: 'sample_id', du: 'uM', doses: '0, 0.01, 0.1, 1, 10, 100', drep: 3, rm: 'viability', ru: 'pct', cu: 'ng_ml', levels: '0, 0.5, 1, 2, 5, 10', crep: 2, nunk: 8, sg: 'peak area', su: '' };
      // (design 5.5) the blinding key: a code (A, B, C …) for each condition in a random order, and an id that the sheet and the key both print. Kept in
      // this page only; remade when the conditions change or on "New codes"
      const keyFor = G => {
        const of = G.join('\u001f'); if (S.key && S.key.of === of) return S.key;
        const codes = G.map((g, i) => String.fromCharCode(65 + i)), order = G.slice();
        for (let i = order.length - 1; i > 0; i--) { const j = rndInt(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
        let id = 'K-'; for (let i = 0; i < 4; i++) id += KEY_AB[rndInt(KEY_AB.length)];
        const code = Object.create(null); order.forEach((g, i) => { code[g] = codes[i]; });
        return (S.key = { of, id, code, made: new Date().toISOString().slice(0, 16) + 'Z' });
      };
      if (!SHEETS.some(x => x.k === S.k)) S.k = 'groups';
      box.classList.add('dw-sheets');
      const word = () => S.idw.replace(/_id$/, '');
      const words = () => { const w = word(); return w === 'mouse' ? 'mice' : w + 's'; };
      const measure = (m, u) => { const b = slug(m) || 'value'; return u && !new RegExp('_' + u + '$').test(b) ? b + '_' + u : b; };

      /* ---------- the plan: columns, the rows written in, what is wrong ---------- */
      function plan() {
        const def = SHEETS.find(x => x.k === S.k), P = { def, cols: [], rows: [], errs: [], notes: [], say: [], one: '', units: [], extra: [], gi: -1 };
        const rep_ = S.k === 'reps', id = rep_ ? S.idr : S.k === 'dose' ? S.idd : S.k === 'calib' ? 'sample_id' : S.idw, w = id.replace(/_id$/, ''), wds = w === 'mouse' ? 'mice' : w + 's', G0 = list(S.groups), per = Math.floor(+S.per), col = (name, label, wd, kind) => P.cols.push({ name, label, w: wd, kind: kind || 'text' });
        const code = (i, n) => (PREFIX[w] || 'A') + String(i).padStart(Math.max(2, String(n).length), '0');
        // (design 5.5) the blinded form: the groups become codes (blind_group), in the order of their codes, so the order gives nothing away
        P.blind = BLINDABLE.has(S.k) && !!S.blind && G0.length >= 2;
        const K = P.blind ? keyFor(G0) : null, G = P.blind ? G0.map(g => K.code[g]).sort() : G0, gname = d => P.blind ? 'blind_group' : d, glabel = d => P.blind ? 'Blind group (code)' : d;
        if (P.blind) { P.key = K; P.keyRows = G0.map(g => [K.code[g], g]).sort((a, b) => a[0] < b[0] ? -1 : 1); }
        if (!(per >= 1 && per <= 500) && S.k !== 'survival' && S.k !== 'plate' && S.k !== 'dose' && S.k !== 'calib') P.errs.push('Give a number from 1 to 500 for ' + (S.k === 'counts' && S.layout === 'plate' ? 'the plates per group.' : S.k === 'paired' || S.k === 'xy' ? 'the ' + wds + '.' : 'the ' + wds + ' per group.'));
        const m1 = measure(S.m1, S.u1), m2 = measure(S.m2, S.u2), mLabel = n => cap(core.axisLabel(n));
        if (S.k === 'groups') {
          if (G0.length < 2) P.errs.push('Name at least two groups, separated by commas.');
          col(id, cap(w), 260); col(gname('group'), glabel('Group'), 330); col(m1, mLabel(m1), 380, 'num'); col('note', 'Note', 0); P.gi = 1;
          let i = 0; const n = G.length * Math.max(0, per); for (const g of G) for (let k = 0; k < per; k++) P.rows.push([code(++i, n), g, '', '']);
          P.one = 'One row is one ' + w + '.'; if (S.u1) P.units.push(core.axisLabel(m1));
        } else if (S.k === 'paired') {
          const C = list(S.conds); if (C.length < 2) P.errs.push('Name at least two conditions, separated by commas (before, after).');
          col(id, cap(w), 260); col('condition', 'Condition', 330); col(m1, mLabel(m1), 380, 'num'); col('note', 'Note', 0);
          for (let k = 1; k <= per; k++) for (const c of C) P.rows.push([code(k, per), c, '', '']);
          P.one = 'One row is one ' + w + ' in one condition: each ' + w + ' has a row for every condition.'; if (S.u1) P.units.push(core.axisLabel(m1));
        } else if (S.k === 'time') {
          // (D32) long in the CSV (a row per animal and time: what the workspace reads), wide on paper (a row per animal, a column per time): one plan
          if (G0.length < 2) P.errs.push('Name at least two groups, separated by commas.');
          const T = list(S.times), tw = TIME_W.some(x => x[0] === S.tw) ? S.tw : 'day';
          if (T.length < 2) P.errs.push('Name at least two times, separated by commas (0, 7, 14).');
          if (T.length > 12) P.errs.push('Twelve times at most on one sheet.');
          if (T.some(t => !/^\d{1,4}(\.\d{1,3})?$/.test(t))) P.errs.push('Give each time as a number (' + tw + 's since the start: 0, 7, 14).');
          col(id, cap(w), 240); col(gname('group'), glabel('Group'), 300); col(tw, cap(tw), 200, 'num'); col(m1, mLabel(m1), 380, 'num'); col('note', 'Note', 0); P.gi = 1;
          let i = 0; const n = G.length * Math.max(0, per), ids = [];
          for (const g of G) for (let k = 0; k < per; k++) { const a = code(++i, n); ids.push([a, g]); for (const t of T) P.rows.push([a, g, t, '', '']); }
          const nt = Math.max(1, T.length), tcw = Math.max(110, Math.floor((AREA.w - 220 - 260 - 320) / nt));
          P.print = { cols: [{ name: id, label: cap(w), w: 220 }, { name: gname('group'), label: glabel('Group'), w: 260 }].concat(T.map(t => ({ name: tw + ' = ' + t, label: cap(tw) + ' ' + t, w: tcw, kind: 'num' })), [{ name: 'note', label: 'Note', w: 0 }]), rows: ids.map(([a, g]) => [a, g].concat(T.map(() => ''), ['']) ) };
          P.one = 'One row is one ' + w + ' at one ' + tw + '. On paper a row per ' + w + ' and a column per ' + tw + '; in the CSV each value is its own row (' + id + ' / ' + gname('group') + ' / ' + tw + ' / ' + m1 + ').';
          P.say.push('On paper: one row per ' + w + ', with a column for each ' + tw + ' (easier at the bench). In the CSV: one row per ' + w + ' and ' + tw + ', which is what SiliCoDraw reads. Both come from this one plan.');
          if (S.u1) P.units.push(core.axisLabel(m1)); P.extra.push('Day 0 (started)');
        } else if (S.k === 'survival') {
          if (!G0.length) P.errs.push('Name at least one condition (two or more to compare them).');
          const pl = Math.floor(+S.plates), pp = Math.floor(+S.perPlate);
          if (!(pl >= 1 && pl <= 50)) P.errs.push('Give a number from 1 to 50 for the plates per condition.');
          if (!(pp >= 1 && pp <= 200)) P.errs.push('Give a number from 1 to 200 for the ' + wds + ' per plate.');
          col(id, cap(w), 240); col(gname('condition'), glabel('Condition'), 300); col('plate', 'Plate', 200); col('day', 'Day of death or censoring', 300, 'num'); col('dead', 'Died (1) or censored (0)', 300, 'num'); col('note', 'Note (censored: why)', 0); P.gi = 1;
          if (pl >= 1 && pp >= 1) { let i = 0, p = 0; const n = G.length * pl * pp, np = G.length * pl; for (const g of G) for (let a = 0; a < pl; a++) { const pc = 'P' + String(++p).padStart(Math.max(2, String(np).length), '0'); for (let b = 0; b < pp; b++) P.rows.push([code(++i, n), g, pc, '', '', '']); } }
          P.one = 'One row is one ' + w + '. Day: days since day 0, the day it died or was censored. Died: 1; censored (lost, bagged, still alive at the end): 0, with the reason in the note.';
          P.extra.push('Day 0 (started)');
        } else if (S.k === 'counts') {
          if (G0.length < 2) P.errs.push('Name at least two groups, separated by commas.');
          const O = list(S.outcomes); if (O.length < 2) P.errs.push('Name at least two outcomes, separated by commas.');
          if (O.length > 12) P.errs.push('Twelve outcomes at most.');
          let lay = S.layout;
          if (lay === 'plate') {
            const known = o => { const w = slug(o).split('_'); return core.XT_OUT.has(w[w.length - 1]) || core.XT_OUT.has(w.join('')); }, unknown = O.filter(o => !known(o));   // (as the workspace's xtCols reads an outcome column's name)
            if (unknown.length) { P.notes.push('Counts per plate are read by their column names, and SiliCoDraw knows outcome words such as alive, dead, moving, paralyzed, male, female, normal, abnormal: ' + unknown.map(x => '“' + x + '”').join(', ') + (unknown.length === 1 ? ' is' : ' are') + ' not one, so this sheet has one row per ' + w + ' instead.'); lay = 'animal'; }
          }
          P.layout = lay;
          if (lay === 'plate') {
            const ow = Math.max(110, Math.min(240, Math.floor((AREA.w - 330 - 230 - 320) / Math.max(1, O.length))));
            col(gname('condition'), glabel('Condition'), 330); col('plate', 'Plate', 230); for (const o of O) col(slug(o), cap(o), ow, 'num'); col('note', 'Note', 0); P.gi = 0;
            let p = 0; const n = G.length * Math.max(0, per); for (const g of G) for (let k = 0; k < per; k++) P.rows.push([g, 'P' + String(++p).padStart(Math.max(2, String(n).length), '0')].concat(O.map(() => ''), ['']));
            P.one = 'One row is one plate: the number of ' + wds + ' in each outcome.';
          } else {
            col(id, cap(w), 260); col(gname('group'), glabel('Group'), 330); col('outcome', 'Outcome', 400); col('note', 'Note', 0); P.gi = 1;
            let i = 0; const n = G.length * Math.max(0, per); for (const g of G) for (let k = 0; k < per; k++) P.rows.push([code(++i, n), g, '', '']);
            P.one = 'One row is one ' + w + '. Outcome: one of ' + O.join(', ') + '.';
          }
          P.outcomes = O;
        } else if (S.k === 'plate') {
          // (design 4.7) one row per well, every well listed (an empty one keeps its row, its value blank); the well named with its plate (P01-A1), so a well
          // is never taken for the same well of another plate. Conditions in blocks of columns on each plate, or one condition per plate
          const F = FORMATS[S.fmt] || FORMATS[96], np = Math.floor(+S.nplates), byPlate = S.arr === 'plate';
          if (G0.length < (byPlate ? 1 : 1)) P.errs.push('Name at least one condition (two or more to compare them).');
          if (!(np >= 1 && np <= 20)) P.errs.push('Give a number from 1 to 20 for ' + (byPlate ? 'the plates per condition.' : 'the plates.'));
          if (!byPlate && G.length > F.c) P.errs.push('At most ' + F.c + ' conditions on a ' + S.fmt + '-well plate in blocks of columns: choose one condition per plate.');
          col('plate', 'Plate', 200); col('well', 'Well', 230); col(gname('condition'), glabel('Condition'), 330); col(m1, mLabel(m1), 380, 'num'); col('note', 'Note', 0); P.gi = 2;
          const rowL = r => String.fromCharCode(65 + r), plates = [];
          if (np >= 1 && np <= 20 && G.length && (byPlate || G.length <= F.c)) {
            const total = byPlate ? G.length * np : np, pad = Math.max(2, String(total).length); let p = 0;
            const one = gOf => { const name = 'P' + String(++p).padStart(pad, '0'), wells = []; for (let r = 0; r < F.r; r++) for (let c = 0; c < F.c; c++) { const g = gOf(c); wells.push({ r, c, g }); P.rows.push([name, name + '-' + rowL(r) + (c + 1), g, '', '']); } plates.push({ name, wells }); };
            if (byPlate) { for (const g of G) for (let k = 0; k < np; k++) one(() => g); }
            else for (let k = 0; k < np; k++) one(c => G[Math.floor(c * G.length / F.c)]);
          }
          P.map = { F, plates, rowL };
          P.one = 'One row is one well of one plate (' + S.fmt + ' wells: rows A–' + rowL(F.r - 1) + ' × columns 1–' + F.c + '). An empty well keeps its row with the value blank.';
          if (byPlate && np < 3) P.say.push('One condition per plate with fewer than three plates per condition: the wells are then counted as the n, though wells on one plate are not independent. Three or more plates per condition make the plate the unit.');
          if (!byPlate && np >= 3) P.say.push('Each plate holds several conditions, so SiliCoDraw reads the plate as a batch (said in the reading); the wells are the n.');
          P.say.push('Printed: a well map for each plate' + (S.long ? ', then the long table (the CSV’s rows) to write the values in.' : '. The long table (the CSV’s rows) is in the CSV; tick “Print the long table too” to print it as well.'));
          if (S.u1) P.units.push(core.axisLabel(m1));
        } else if (S.k === 'reps') {
          // (design 4.8) one row per technical replicate: the sample repeats, so the workspace reads it as the unit and summarizes per sample before a test
          if (G0.length < 2) P.errs.push('Name at least two groups, separated by commas.');
          const R = Math.floor(+S.reps); if (!(R >= 2 && R <= 10)) P.errs.push('Give a number from 2 to 10 for the replicates per ' + w + '.');
          col(id, cap(w), 240); col(gname('group'), glabel('Group'), 300); col('replicate', 'Replicate', 200, 'num'); col(m1, mLabel(m1), 380, 'num'); col('note', 'Note', 0); P.gi = 1;
          if (R >= 2 && R <= 10) { let i = 0; const n = G.length * Math.max(0, per); for (const g of G) for (let k = 0; k < per; k++) { const a = code(++i, n); for (let r = 1; r <= R; r++) P.rows.push([a, g, String(r), '', '']); } }
          P.one = 'One row is one reading (technical replicate) of one ' + w + ': each ' + w + ' has a row for every replicate.'; if (S.u1) P.units.push(core.axisLabel(m1));
        } else if (S.k === 'dose') {
          // (phase 3) one row per well or sample: its dose filled in, the response blank. The dose column is named dose_<unit>, so the workspace reads the
          // dose as x and offers the dose–response curve under Two measurements (never automatic)
          const D = numList(S.doses), R = Math.floor(+S.drep), dn = 'dose' + (S.du ? '_' + S.du : ''), rn = measure(S.rm, S.ru);
          if (D.some(d => !NUM_OK.test(d))) P.errs.push('Give each dose as a number of 0 or more (0, 0.01, 0.1, 1, 10).');
          else if (new Set(D.map(Number)).size !== D.length) P.errs.push('Each dose once: the replicates are their own rows.');
          if (D.length < 2) P.errs.push('Name at least two doses, separated by commas.');
          if (D.length > 24) P.errs.push('24 doses at most on one sheet.');
          if (!(R >= 1 && R <= 12)) P.errs.push('Give a number from 1 to 12 for the replicates per dose.');
          col(id, cap(w), 260); col(dn, cap(core.axisLabel(dn)), 300, 'num'); col(rn, mLabel(rn), 420, 'num'); col('note', 'Note', 0);
          if (R >= 1 && R <= 12) { const n = D.length * R; let i = 0; for (const d of D) for (let k = 0; k < R; k++) P.rows.push([code(++i, n), d, '', '']); }
          const pos = D.map(Number).filter(d => d > 0);
          if (!P.errs.length && (pos.length < 5 || Math.max(...pos) / Math.min(...pos) < 10)) P.notes.push('SiliCoDraw offers the dose–response curve when 5 or more doses above 0 span 10-fold or more; with these doses it reads the sheet as two measurements only (a correlation).');
          if (D.some(d => +d === 0)) P.say.push('Dose 0 (the controls) is kept on the sheet: the curve is drawn on a log axis, which leaves dose 0 out, and the workspace says how many rows that is.');
          P.one = 'One row is one ' + w + ' (a well or a tube) at one dose: the dose is filled in, write the response.'; P.dose = dn; P.resp = rn;
          P.units.push(core.axisLabel(dn)); if (S.ru) P.units.push(core.axisLabel(rn));
        } else if (S.k === 'calib') {
          // (phase 3) the standards (their known concentration filled in, replicates as their own rows) and the unknowns (the concentration left blank:
          // the workspace reads it off the line). Named conc_<unit> and a signal word (peak area, absorbance …), so the calibration is offered
          const L = numList(S.levels), R = Math.floor(+S.crep), U = Math.floor(+S.nunk), xn = S.cu ? 'conc_' + S.cu : 'concentration', yn = measure(S.sg, S.su);
          if (L.some(d => !NUM_OK.test(d))) P.errs.push('Give each standard’s concentration as a number of 0 or more (0, 0.5, 1, 2, 5).');
          else if (new Set(L.map(Number)).size !== L.length) P.errs.push('Each concentration once: the replicates are their own rows.');
          if (L.length < 2) P.errs.push('Name at least two standards (concentrations), separated by commas.');
          if (L.length > 24) P.errs.push('24 standards at most on one sheet.');
          if (!(R >= 1 && R <= 10)) P.errs.push('Give a number from 1 to 10 for the replicates per standard.');
          if (!(U >= 0 && U <= 500)) P.errs.push('Give a number from 0 to 500 for the unknowns.');
          col(id, 'Sample', 260); col(xn, cap(core.axisLabel(xn)), 340, 'num'); col(yn, mLabel(yn), 420, 'num'); col('note', 'Note', 0);
          if (R >= 1 && R <= 10 && U >= 0 && U <= 500) { const ns = L.length * R, pad = n => Math.max(2, String(n).length); let i = 0; for (const c of L) for (let k = 0; k < R; k++) P.rows.push(['STD' + String(++i).padStart(pad(ns), '0'), c, '', '']); for (let k = 1; k <= U; k++) P.rows.push(['U' + String(k).padStart(pad(U), '0'), '', '', '']); }
          if (!P.errs.length && L.length < 5) P.notes.push('ICH Q2(R2) recommends five concentrations or more for a calibration line; SiliCoDraw says so with the results.');
          if (L.some(d => +d === 0)) P.say.push('Concentration 0 is a blank: its signal is a point of the line, and the LOD and LOQ can be based on the spread of the blanks instead of the line’s.');
          P.say.push('The unknowns (U…) have their concentration left blank on purpose: SiliCoDraw reads each one off the line. Write only their signal.');
          P.one = 'One row is one standard (STD…: its known concentration filled in) or one unknown sample (U…: leave the concentration empty, it is read off the line).'; P.conc = xn; P.sig = yn;
          P.units.push(core.axisLabel(xn)); if (S.su) P.units.push(core.axisLabel(yn));
        } else {   // xy
          col(id, cap(w), 260); col(m1, mLabel(m1), 420, 'num'); col(m2, mLabel(m2), 420, 'num'); col('note', 'Note', 0);
          for (let k = 1; k <= per; k++) P.rows.push([code(k, per), '', '', '']);
          P.one = 'One row is one ' + w + ' with both measurements.'; if (S.u1) P.units.push(core.axisLabel(m1)); if (S.u2) P.units.push(core.axisLabel(m2));
        }
        { const seen = new Set(); for (const c of P.cols) { if (seen.has(c.name)) P.errs.push('Two columns would be named “' + c.name + '”: give the ' + (S.k === 'counts' ? 'outcome' : 'measure') + ' another name.'); seen.add(c.name); } }
        if (P.rows.length > 3000) P.errs.push('That makes ' + P.rows.length.toLocaleString('en-US') + ' rows: 3,000 at most on one sheet.');
        const widths = L => { const used = L.slice(0, -1).reduce((a, c) => a + c.w, 0); L[L.length - 1].w = Math.max(300, AREA.w - used); const tw = L.reduce((a, c) => a + c.w, 0); if (tw > AREA.w) { const k = AREA.w / tw; L.forEach(c => { c.w = Math.floor(c.w * k); }); } };
        widths(P.cols); if (P.print) widths(P.print.cols);
        P.head = P.cols.map(c => c.name);
        const tm = S.k === 'dose' ? P.resp : S.k === 'calib' ? P.sig : m1;   // (phase 3) the measure a sheet is named by
        P.title = S.title.trim() || (def.name + (S.k === 'groups' || S.k === 'paired' || S.k === 'time' || S.k === 'plate' || S.k === 'reps' || S.k === 'dose' || S.k === 'calib' ? ': ' + core.axisLabel(tm || m1) : S.k === 'xy' ? ': ' + core.axisLabel(m1) + ' and ' + core.axisLabel(m2) : '')) + (P.blind ? ' (blinded)' : '');
        P.base = 'sheet-' + S.k + (S.k === 'groups' || S.k === 'paired' || S.k === 'time' || S.k === 'plate' || S.k === 'reps' || S.k === 'dose' || S.k === 'calib' ? '-' + fileWord(tm || m1) : S.k === 'xy' ? '-' + fileWord(m1) + '-' + fileWord(m2) : '') + (P.blind ? '-blinded' : '');
        if (P.blind) P.extra.push('Key: ' + K.id);
        return P;
      }
      // (phase 2, design 5.1 and 5.3) the marker lines in front of the CSV's column names: what the sheet is, the fields to fill in (a value typed after the
      // colon, or in the next cell), the units, blinded or not, and the two rules. The editor's reader skips them; the workspace copies them into the log
      function marks(P) {
        const L = ['SiliCoDraw recording sheet: ' + P.def.k + ' (version 1)', 'Title: ' + P.title, 'One row: ' + P.one, 'Date:', 'Experimenter:', 'Protocol or notebook:'];
        if (P.extra.includes('Day 0 (started)')) L.push('Day 0 (started):');
        if (P.units.length) L.push('Units: ' + P.units.join(' / '));
        L.push(P.blind ? 'Blinded: yes. The groups are codes in blind_group; the key ' + P.key.id + ' is kept apart' : 'Blinded: no');
        if (P.blind) L.push('Key: ' + P.key.id);
        L.push('Leave a cell empty when there is no value. Never write 0 for a missing value.', 'Keep every row. Give the reason in note and exclude it later in SiliCoDraw.');
        return L.map(markSafe);
      }
      const markText = L => L.map(m => '# ' + m + '\r\n').join('');
      // the key (code → condition) as its own CSV, with its own marker lines (the first names it, so the reader skips them too)
      const keyCsv = P => markText(['SiliCoDraw recording sheet: blinding key (keep apart from the sheet)', 'Key: ' + P.key.id, 'For the sheet: ' + P.title, 'Made: ' + P.key.made].map(markSafe)) + ED().data.dtCsv([['blind_group', 'condition']].concat(P.keyRows));
      const csvOf = P => markText(marks(P)) + ED().data.dtCsv([P.head].concat(P.rows));
      // (phase 3, design-80 question 5) the sheet as .xlsx: a minimal SpreadsheetML workbook (one sheet), packed by the editor's own zip writer. Its top
      // rows are the marker lines, one in column A each (the reader skips them as it does in a CSV: dtMarkRows), then the header (bold) and the rows.
      // The cells are the CSV's own cells as the editor's reader reads them back (dtParse of csvOf; since bug round 10 the read takes the CSV's formula mark off again, and an inline string is never a formula), so the workbook and the
      // CSV give the workspace the same table (numbers as Data stores an added CSV: dpRowsOf). Numbers are number cells, every other cell an inline string
      // (never a formula); empty cells are left out.
      const XNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', XML0 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
      const xEsc = t => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const xCol = j => { let t = ''; for (let n = j + 1; n > 0; n = Math.floor((n - 1) / 26)) t = String.fromCharCode(65 + (n - 1) % 26) + t; return t; };
      function xlsxParts(P) {
        const D = ED().data, R = D.dtParse(csvOf(P)), M = (R.notes && R.notes.marks) || [], rows = [], T = D.dtTable(R.rows, R.dec), C = D.dpRowsOf(T);   // (the rows as Data stores an added CSV: numbers written plainly, 10.00 as 10)
        // (bug round 11) a column the reader takes for text (IDs such as 007, ZIP codes, a well name mixed with numbers) is text in every cell: as a
        // number cell 007 showed as 7 in Excel, where the CSV keeps 007. A number column keeps number cells (the reader made 007 there 7 already).
        const txt = T.cols.map(c => c.kind === 'text' || c.kind === 'date');
        const cell = (r, j, v, st) => { v = String(v == null ? '' : v); if (v === '') return ''; const ref = xCol(j) + r, sa = st ? ' s="' + st + '"' : ''; return /^-?\d{1,15}(\.\d{1,15})?(e[+-]?\d{1,3})?$/i.test(v) && !st && !txt[j] ? '<c r="' + ref + '"><v>' + v + '</v></c>' : '<c r="' + ref + '"' + sa + ' t="inlineStr"><is><t xml:space="preserve">' + xEsc(v) + '</t></is></c>'; };
        let r = 0;
        for (const m of M) { r++; rows.push('<row r="' + r + '">' + cell(r, 0, '# ' + m, 2) + '</row>'); }
        C.forEach((row, i) => { r++; rows.push('<row r="' + r + '">' + row.map((v, j) => cell(r, j, v, i === 0 ? 1 : 0)).join('') + '</row>'); });
        const widths = P.head.map((h, j) => Math.min(40, Math.max(10, h.length + 2, ...P.rows.slice(0, 200).map(x => String(x[j] == null ? '' : x[j]).length + 2))));
        const sheet = XML0 + '<worksheet xmlns="' + XNS + '" xmlns:r="' + RNS + '"><cols>' + widths.map((w, j) => '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' + rows.join('') + '</sheetData></worksheet>';
        const styles = XML0 + '<styleSheet xmlns="' + XNS + '"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><i/><sz val="11"/><color rgb="FF555555"/><name val="Calibri"/></font></fonts>' +
          '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
          '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
        const name = 'Recording sheet';
        return [
          { name: '[Content_Types].xml', data: XML0 + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
          { name: '_rels/.rels', data: XML0 + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + RNS + '/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
          { name: 'xl/workbook.xml', data: XML0 + '<workbook xmlns="' + XNS + '" xmlns:r="' + RNS + '"><sheets><sheet name="' + name + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
          { name: 'xl/_rels/workbook.xml.rels', data: XML0 + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + RNS + '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' + RNS + '/styles" Target="styles.xml"/></Relationships>' },
          { name: 'xl/worksheets/sheet1.xml', data: sheet },
          { name: 'xl/styles.xml', data: styles }];
      }
      const xlsxOf = P => ED().zip.zipPack(xlsxParts(P));
      // the instructions (design 5.1): on the page here and on the printed sheet
      function instructions(P) {
        if (P.instr) return P.instr;
        const w = S.k === 'reps' ? S.idr.replace(/_id$/, '') : S.k === 'plate' ? 'well' : S.k === 'dose' ? S.idd.replace(/_id$/, '') : S.k === 'calib' ? 'sample' : word(), L = [P.one, 'Leave a cell empty when there is no value. Never write 0 for a missing value.',
          'Keep every ' + w + '’s row, also one that is lost or excluded: say why in the note, and exclude it later in SiliCoDraw, where the reason is logged.'];
        if (P.units.length) L.push('Units: ' + P.units.join('; ') + '.');
        if (P.blind) L.push('Blinded: the groups are codes (' + P.keyRows.map(r => r[0]).join(', ') + '). The key ' + P.key.id + ' is kept apart: do not write conditions on this sheet.');
        else if (BLINDABLE.has(P.def.k)) L.push('Blinded study? Use the blinded form of this sheet: codes in place of the groups, and the key on its own page, kept apart.');
        L.push('Type the values into the CSV of this sheet (the same columns), then add it in Data or drop it on Home. A photo or scan of this page is not read.');
        return L;
      }
      // (design 9) a made-up filled copy of the plan: the reading the workspace would make of it (no question asked?) and the first test offered
      function filled(P, seed) {
        let s = seed || 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
        const notes = ['', 'looked thin', '', 'cage 2', '', 'weighed twice', 'late by 1 h', '', 'lost on day 3', 'small', '', 'checked again'];
        const gk = r => P.gi < 0 ? '' : r[P.gi], gi = new Map(); P.rows.forEach(r => { const g = gk(r); if (!gi.has(g)) gi.set(g, gi.size); });
        const ti = P.cols.findIndex(c => TIME_W.some(x => x[0] === c.name)), base = new Map();
        return P.rows.map((r, i) => {
          const g = gi.get(gk(r)) || 0, o = r.slice(); let x = 10 + 4 * rnd();
          if (P.def.k === 'reps') { if (!base.has(r[0])) base.set(r[0], 10 + 4 * rnd()); x = base.get(r[0]) + 0.3 * rnd(); }
          if (P.def.k === 'time' && ti >= 0) x = x + 0.15 * (+r[ti] || 0) * (1 + g);
          if (P.def.k === 'dose') { const D = P.rows.map(q => +q[1]).filter(d => d > 0), mid = D.length ? Math.sqrt(Math.min(...D) * Math.max(...D)) : 1, d = +r[1]; x = 8 + 90 / (1 + Math.pow(d > 0 ? d / mid : 0, 1.3)) + 4 * rnd(); }
          if (P.def.k === 'calib') x = /^U/.test(r[0]) ? 120 + 400 * rnd() : 100 + 50 * (+r[1] || 0) + 6 * rnd();
          P.cols.forEach((c, j) => {
            if (o[j] !== '') return;
            if (P.def.k === 'calib' && c.name === P.conc) return;   // (an unknown's concentration stays blank: read off the line)
            if ((P.def.k === 'dose' && c.name === P.resp) || (P.def.k === 'calib' && c.name === P.sig)) { o[j] = x.toFixed(2); return; }
            if (c.name === 'note') o[j] = notes[i % notes.length];
            else if (c.name === 'day') o[j] = String(Math.round(8 + 3 * g + 10 * rnd()));
            else if (c.name === 'dead' && P.def.k === 'survival') o[j] = rnd() < 0.85 ? '1' : '0';
            else if (c.name === 'outcome') o[j] = P.outcomes[rnd() < 0.3 + 0.3 * g ? 1 : 0] || P.outcomes[0];
            else if (c.kind === 'num' && P.def.k === 'counts') o[j] = String(Math.round(3 + 20 * rnd()));
            else if (c.kind === 'num') o[j] = (P.def.k === 'xy' && j === 2 ? x * 2 + 3 * rnd() : P.def.k === 'paired' ? x + (P.rows[i][1] === P.rows[0][1] ? 0 : 1.5) : x + g).toFixed(2);
          });
          return o;
        });
      }

      /* ---------- the printed pages: one scene per page, the table in the shared area ---------- */
      // the pages a plan prints: (a plate) a well map per plate, then (if chosen) the long table; otherwise the table in chunks of rows. The printed
      // table is P.print when the paper differs from the CSV (a time course: wide), else the CSV's own columns and rows
      function layoutOf(P) {
        const PC = P.print ? P.print.cols : P.cols, PR = P.print ? P.print.rows : P.rows, L = [];
        if (P.map) P.map.plates.forEach((pl, i) => L.push({ map: pl, first: i === 0 }));
        if (!P.map || S.long) { const n = PR.length, first = !L.length; let i = 0; L.push({ rows: PR.slice(0, first ? FIRST_ROWS : NEXT_ROWS), first }); i = first ? FIRST_ROWS : NEXT_ROWS; while (i < n) { L.push({ rows: PR.slice(i, i + NEXT_ROWS), first: false }); i += NEXT_ROWS; } }
        return { PC, L };
      }
      function pages(P) {
        const pp = PAPER[S.paper] || PAPER.a4, ox = (pp.w - AREA.w) / 2, oy = (pp.h - AREA.h) / 2, esc = ED().text.esc, out = [];
        const LO = layoutOf(P), PC = LO.PC, chunks = LO.L;
        const font = 'Helvetica, Arial, sans-serif', ink = '#111111', fit = (t, wd, size) => { const max = Math.max(1, Math.floor((wd - 24) / (size * 0.56))); t = String(t); return t.length > max ? t.slice(0, Math.max(1, max - 1)) + '…' : t; };
        const text = (id, x, y, t, size, o) => Object.assign({ id, type: 'text', x: +x.toFixed(1), y: +y.toFixed(1), s: 1, r: 0, text: String(t), size, weight: '400', italic: false, color: ink, anchor: 'start', font: 'Helvetica, Arial, sans-serif', boxW: 0 }, o || {});
        const drawing = (id, x, y, wd, ht, body, name) => ({ id, type: 'custom', x: +(x + wd / 2).toFixed(1), y: +(y + ht / 2).toFixed(1), s: 1, r: 0, w: wd, h: ht, name, svg: ED().icons.svgScrub('<g transform="translate(' + (-wd / 2).toFixed(1) + ',' + (-ht / 2).toFixed(1) + ')">' + body + '</g>') });
        const wrap = (t, size, wd) => { const max = Math.max(1, Math.floor((wd - 4) / (size * 0.56))), L = []; let cur = ''; for (const x of String(t).split(/\s+/)) { if (cur && (cur + ' ' + x).length > max) { L.push(cur); cur = x; } else cur = cur ? cur + ' ' + x : x; } if (cur) L.push(cur); return L; };
        const tw = PC.reduce((a, c) => a + c.w, 0), colX = [0]; PC.forEach((c, i) => colX.push(colX[i] + c.w));
        const fields = ['Date', 'Experimenter', 'Protocol or notebook'].concat(P.extra), FW = AREA.w / 3, FH = 60;   // fields to write in above the table (design 5.3): a label and a line each, three to a row
        chunks.forEach((ch, pi) => {
          const O = [], k = 'sh' + (pi + 1), first = ch.first, rows = ch.rows || [];
          let y = oy;
          O.push(text(k + 'title', ox, y + 50, fit(P.title + (ch.map ? ': plate ' + ch.map.name : '') + (first || ch.map ? '' : ' (continued)'), AREA.w, 48), 48, { weight: '700', name: 'sheet title' }));
          y += 70;
          if (first) {
            O.push(text(k + 'sub', ox, y + 34, fit(P.def.sub, AREA.w, 30), 30, { color: '#444444', name: 'what the sheet is' })); y += 56;
            { const nr = Math.ceil(fields.length / 3), fh = nr * FH; let fb = '';
              fields.forEach((f, i) => { const x = (i % 3) * FW, yb = Math.floor(i / 3) * FH + 42, given = /: \S/.test(f), lw = (f.length + 1) * 30 * 0.56; fb += '<text x="' + x.toFixed(1) + '" y="' + yb + '" font-family="' + font + '" font-size="30"' + (given ? ' font-weight="700"' : '') + ' fill="' + ink + '">' + esc(given ? f : f + ':') + '</text>' + (given ? '' : '<line x1="' + (x + lw + 8).toFixed(1) + '" y1="' + (yb + 4) + '" x2="' + (x + FW - 40).toFixed(1) + '" y2="' + (yb + 4) + '" stroke="' + ink + '" stroke-width="2"/>'); });   // (a field with its value given, such as the key's id, is printed, not left to fill in)
              O.push(drawing(k + 'fields', ox, y, AREA.w, fh, fb, 'fields to fill in')); y += fh; }
            y += 10;
            const L = instructions(P).flatMap(t => wrap('• ' + t, 26, AREA.w - 60)), bh = 30 + L.length * 36;
            O.push(drawing(k + 'ibox', ox, y, AREA.w, bh, '<rect x="1.5" y="1.5" width="' + (AREA.w - 3) + '" height="' + (bh - 3) + '" fill="none" stroke="#444444" stroke-width="3" rx="8"/>', 'instructions box'));
            L.forEach((ln, i) => O.push(text(k + 'in' + i, ox + 30, y + 44 + i * 36, ln, 26, { name: 'instructions' })));
            y += bh + 30;
          } else y += 20;
          if (ch.map) {   // (design 4.7) the well map: rows A… and columns 1…, the condition (or code) small in each well and room to write its value
            const F = P.map.F, lw = 60, hh = 50, cw = (AREA.w - lw) / F.c, room = oy + AREA.h - 90 - y - hh, chh = Math.min(cw, Math.floor(room / F.r)), gh = hh + chh * F.r, fs = F.c > 12 ? 17 : 24;
            let b = '';
            for (let c = 0; c < F.c; c++) b += '<text x="' + (lw + c * cw + cw / 2).toFixed(1) + '" y="36" text-anchor="middle" font-family="' + font + '" font-size="' + (F.c > 12 ? 22 : 28) + '" font-weight="700" fill="' + ink + '">' + (c + 1) + '</text>';
            for (let r = 0; r < F.r; r++) b += '<text x="' + (lw / 2) + '" y="' + (hh + r * chh + chh / 2 + 10).toFixed(1) + '" text-anchor="middle" font-family="' + font + '" font-size="' + (F.c > 12 ? 22 : 28) + '" font-weight="700" fill="' + ink + '">' + P.map.rowL(r) + '</text>';
            for (const wl of ch.map.wells) {
              const x = lw + wl.c * cw, yy = hh + wl.r * chh;
              if ((wl.r + wl.c) % 2 === 1) b += '<rect x="' + x.toFixed(1) + '" y="' + yy.toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + chh.toFixed(1) + '" fill="#f2f2f2"/>';
              b += '<text x="' + (x + 6).toFixed(1) + '" y="' + (yy + fs + 2).toFixed(1) + '" font-family="' + font + '" font-size="' + fs + '" fill="#333333">' + esc(fit(wl.g, cw + 12, fs)) + '</text>';
            }
            for (let c = 0; c <= F.c; c++) b += '<line x1="' + (lw + c * cw).toFixed(1) + '" y1="' + hh + '" x2="' + (lw + c * cw).toFixed(1) + '" y2="' + gh.toFixed(1) + '" stroke="' + ink + '" stroke-width="' + (c === 0 || c === F.c ? 4 : 2) + '"/>';
            for (let r = 0; r <= F.r; r++) b += '<line x1="' + lw + '" y1="' + (hh + r * chh).toFixed(1) + '" x2="' + AREA.w + '" y2="' + (hh + r * chh).toFixed(1) + '" stroke="' + ink + '" stroke-width="' + (r === 0 || r === F.r ? 4 : 2) + '"/>';
            O.push(drawing(k + 'map', ox, y, AREA.w, gh, b, 'well map'));
            O.push(text(k + 'maplegend', ox, y + gh + 40, fit('Plate ' + ch.map.name + ': in each well its ' + (P.blind ? 'code' : 'condition') + '; write the value below it. In the CSV each well is a row: ' + ch.map.name + '-A1 … ' + ch.map.name + '-' + P.map.rowL(F.r - 1) + F.c + '.', AREA.w, 24), 24, { color: '#444444', name: 'map legend' }));
            const fy = oy + AREA.h - 14;
            O.push(text(k + 'foot', ox, fy, fit(P.title + ' · SiliCoDraw recording sheet · CSV columns: ' + P.head.join(', '), AREA.w - 300, 22), 22, { color: '#555555', name: 'foot' }));
            O.push(text(k + 'page', ox + AREA.w, fy, 'Page ' + (pi + 1) + ' of ' + chunks.length, 22, { color: '#555555', anchor: 'end', name: 'page number' }));
            out.push({ version: core.SCENE_VERSION, w: pp.w, h: pp.h, bg: '#ffffff', exportMm: pp.mm, objects: O });
            return;
          }
          // the table: the header row (the label as the axis will read, and the CSV name small under it), then the rows; a light band on every second row
          const th = HEAD_H + rows.length * ROW_H; let b = '';
          rows.forEach((r, i) => { if (i % 2 === 1) b += '<rect x="0" y="' + (HEAD_H + i * ROW_H) + '" width="' + tw + '" height="' + ROW_H + '" fill="#eeeeee"/>'; });
          PC.forEach((c, j) => {
            const x0 = colX[j] + 12, sz = 25, L = wrap(c.label, sz, c.w - 24).slice(0, 2);
            L.forEach((ln, i) => { b += '<text x="' + x0 + '" y="' + (L.length === 2 ? 34 + i * 30 : 48) + '" font-family="' + font + '" font-size="' + sz + '" font-weight="700" fill="' + ink + '">' + esc(fit(ln, c.w, sz)) + '</text>'; });
            b += '<text x="' + x0 + '" y="104" font-family="' + font + '" font-size="19" fill="#555555">' + esc(fit(c.name, c.w, 19)) + '</text>';
            rows.forEach((r, i) => { if (r[j] !== '') b += '<text x="' + x0 + '" y="' + (HEAD_H + i * ROW_H + 52) + '" font-family="' + font + '" font-size="28" fill="' + ink + '">' + esc(fit(r[j], c.w, 28)) + '</text>'; });
          });
          for (let i = 1; i <= rows.length; i++) b += '<line x1="0" y1="' + (HEAD_H + i * ROW_H) + '" x2="' + tw + '" y2="' + (HEAD_H + i * ROW_H) + '" stroke="' + ink + '" stroke-width="2"/>';
          for (let j = 1; j < PC.length; j++) b += '<line x1="' + colX[j] + '" y1="0" x2="' + colX[j] + '" y2="' + th + '" stroke="' + ink + '" stroke-width="2"/>';
          b += '<line x1="0" y1="' + HEAD_H + '" x2="' + tw + '" y2="' + HEAD_H + '" stroke="' + ink + '" stroke-width="5"/><rect x="2" y="2" width="' + (tw - 4) + '" height="' + (th - 4) + '" fill="none" stroke="' + ink + '" stroke-width="4"/>';
          O.push(drawing(k + 'table', ox, y, tw, th, b, 'table'));
          // the foot: the sheet's name and its columns, and the page number
          const fy = oy + AREA.h - 14;
          O.push(text(k + 'foot', ox, fy, fit(P.title + ' · SiliCoDraw recording sheet · CSV columns: ' + P.head.join(', '), AREA.w - 300, 22), 22, { color: '#555555', name: 'foot' }));
          O.push(text(k + 'page', ox + AREA.w, fy, 'Page ' + (pi + 1) + ' of ' + chunks.length, 22, { color: '#555555', anchor: 'end', name: 'page number' }));
          out.push({ version: core.SCENE_VERSION, w: pp.w, h: pp.h, bg: '#ffffff', exportMm: pp.mm, objects: O });
        });
        return out;
      }
      // (design 5.5) the key page: "Blinding key: keep apart", its id, the sheet it belongs to, and code → condition
      function keyPlan(P) {
        const cols = [{ name: 'blind_group', label: 'Blind group (code)', w: 520 }, { name: 'condition', label: 'Condition', w: AREA.w - 520 }];
        return { def: { k: 'key', sub: 'Keep this page and its file apart from the sheet and from whoever scores or measures.' }, title: 'Blinding key ' + P.key.id + ': keep apart', cols, rows: P.keyRows.map(r => r.slice()), head: ['blind_group', 'condition'], extra: ['Made by'],
          instr: ['This key belongs to the sheet “' + P.title + '” (key ' + P.key.id + ', made ' + P.key.made + ').', 'Keep it apart until the analysis by code is done. Then unblind in SiliCoDraw with the key’s CSV: the log records when and with which key.', 'Unblinding makes a new data set with the conditions; the analysis by code stays as it was.'] };
      }

      /* ---------- the page ---------- */
      let csvMsg = null, pdfMsg = null;
      function draw() {
        const keepF = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute('data-f') : '';
        box.textContent = '';
        box.appendChild(el('div', { class: 'dw-bar' }, [btn('← Data sets', core.back, { 'data-do': 'sheets-back' }), el('h2', { text: 'Recording sheets' })]));
        box.appendChild(el('p', { class: 'muted', 'data-note': 'sheets-what', text: 'Empty tables to print for the bench or to type into, in the column layouts SiliCoDraw reads with no questions. When a sheet is filled in, type it into its CSV (or save it as .xlsx with the data on the first sheet), then add it under Data sets or drop it on Home: SiliCoDraw reads it, offers the plot and the test that fit, and asks nothing about its columns. A photo or scan of a page is not read.' }));
        box.appendChild(el('p', { class: 'dpnote', role: 'note', text: 'Experimental: the data plots and their statistics are not peer-reviewed yet. A sheet does not make a test validated.' }));
        // 1. which sheet
        box.appendChild(el('section', { class: 'dw-pan', 'data-pan': 'sheet-kind' }, [el('h3', { text: '1. The sheet' }),
          el('div', { class: 'dw-kinds', role: 'group', 'aria-label': 'Which sheet' }, SHEETS.map(d => btn('', () => { S.k = d.k; lsSet('sheetKind', d.k); csvMsg = pdfMsg = null; draw(); }, { class: 'dw-kind', 'data-sheet': d.k, 'aria-pressed': String(S.k === d.k) }))),
          el('p', { class: 'muted', 'data-note': 'sheets-not-yet', text: NOT_YET })]));
        box.querySelectorAll('.dw-kind').forEach(b => { const d = SHEETS.find(x => x.k === b.dataset.sheet); b.append(el('b', { text: d.name }), el('span', { text: d.sub })); });
        // 2. what it holds
        const P = plan();
        const inp = (f, label, type, extra) => { const i = el('input', Object.assign({ type: type || 'text', value: String(S[f]), 'data-f': f, 'aria-label': label }, extra || {})); i.addEventListener('change', () => { S[f] = type === 'number' ? i.value : i.value; csvMsg = pdfMsg = null; draw(); }); return el('label', null, [label, i]); };
        const sel = (f, label, opts, cb) => { const s = el('select', { 'data-f': f, 'aria-label': label }, opts.map(([v, t]) => el('option', { value: v, text: t }))); s.value = String(S[f]); s.addEventListener('change', () => { S[f] = s.value; if (cb) cb(s.value); csvMsg = pdfMsg = null; draw(); }); return s; };
        const meas = (fm, fu, label) => el('label', null, [label, el('div', { class: 'dw-two-in' }, [(() => { const i = el('input', { type: 'text', value: S[fm], 'data-f': fm, 'aria-label': label, maxlength: 40 }); i.addEventListener('change', () => { S[fm] = i.value; csvMsg = pdfMsg = null; draw(); }); return i; })(), sel(fu, label + ': unit', UNITS)])]);
        const chk = (f, label, title) => { const i = el('input', { type: 'checkbox', 'data-f': f, 'aria-label': label }); i.checked = !!S[f]; i.addEventListener('change', () => { S[f] = i.checked; csvMsg = pdfMsg = null; draw(); }); return el('label', { class: 'dw-chk', title: title || '' }, [i, ' ' + label]); };
        const F = [], rw = S.k === 'reps' ? S.idr.replace(/_id$/, '') : word(), rws = rw === 'mouse' ? 'mice' : rw + 's';
        if (S.k === 'counts') F.push(el('label', null, ['Layout', sel('layout', 'Layout', [['animal', 'One row per ' + word() + ': its outcome'], ['plate', 'One row per plate: counts per outcome']])]));
        if (S.k === 'plate') { F.push(el('label', null, ['Plate', sel('fmt', 'Plate', [['96', '96 wells (8 × 12)'], ['384', '384 wells (16 × 24)']], v => { S.long = v !== '384'; })])); F.push(el('label', null, ['Conditions on the plates', sel('arr', 'Conditions on the plates', [['cols', 'Several on each plate, in blocks of columns'], ['plate', 'One condition per plate']])])); }
        if (S.k === 'reps') F.push(el('label', null, ['The id column', sel('idr', 'The id column', ['sample_id'].concat(IDS.filter(x => x !== 'sample_id')).map(x => [x, x]))]));
        else if (S.k === 'dose') F.push(el('label', null, ['The id column', sel('idd', 'The id column', ['sample_id'].concat(IDS.filter(x => x !== 'sample_id')).map(x => [x, x]))]));
        else if (S.k !== 'plate' && S.k !== 'calib' && !(S.k === 'counts' && P.layout === 'plate' && S.layout === 'plate')) F.push(el('label', null, ['The id column', sel('idw', 'The id column', IDS.map(x => [x, x]))]));
        if (['groups', 'paired', 'xy', 'time', 'plate', 'reps'].includes(S.k)) F.push(meas('m1', 'u1', S.k === 'xy' ? 'First measure (x)' : 'The measure'));
        if (S.k === 'xy') F.push(meas('m2', 'u2', 'Second measure (y)'));
        if (S.k === 'dose') { F.push(el('label', null, ['Dose unit', sel('du', 'Dose unit', DOSE_U)])); F.push(inp('doses', 'Doses (numbers, separated by commas)', 'text', { maxlength: 300 })); F.push(inp('drep', 'Replicates per dose', 'number', { min: 1, max: 12 })); F.push(meas('rm', 'ru', 'The response')); }
        if (S.k === 'calib') { F.push(el('label', null, ['Concentration unit', sel('cu', 'Concentration unit', CONC_U)])); F.push(inp('levels', 'Standards: their concentrations (separated by commas)', 'text', { maxlength: 300 })); F.push(inp('crep', 'Replicates per standard', 'number', { min: 1, max: 10 })); F.push(inp('nunk', 'Unknown samples', 'number', { min: 0, max: 500 })); F.push(meas('sg', 'su', 'The signal')); }
        if (['groups', 'counts', 'survival', 'time', 'plate', 'reps'].includes(S.k)) F.push(inp('groups', S.k === 'survival' || S.k === 'plate' ? 'Conditions (separated by commas)' : 'Groups (separated by commas)', 'text', { maxlength: 400 }));
        if (S.k === 'paired') F.push(inp('conds', 'Conditions (separated by commas)', 'text', { maxlength: 400 }));
        if (S.k === 'counts') F.push(inp('outcomes', 'Outcomes (separated by commas)', 'text', { maxlength: 400 }));
        if (S.k === 'time') { F.push(el('label', null, ['The time column', sel('tw', 'The time column', TIME_W)])); F.push(inp('times', 'Times (numbers, separated by commas)', 'text', { maxlength: 200 })); }
        if (S.k === 'survival') { F.push(inp('plates', 'Plates per condition', 'number', { min: 1, max: 50 })); F.push(inp('perPlate', cap(words()) + ' per plate', 'number', { min: 1, max: 200 })); }
        else if (S.k === 'plate') F.push(inp('nplates', S.arr === 'plate' ? 'Plates per condition' : 'Plates', 'number', { min: 1, max: 20 }));
        else if (S.k !== 'dose' && S.k !== 'calib') F.push(inp('per', S.k === 'counts' && S.layout === 'plate' ? 'Plates per group' : S.k === 'paired' || S.k === 'xy' ? cap(rws) : cap(rws) + ' per group', 'number', { min: 1, max: 500 }));
        if (S.k === 'reps') F.push(inp('reps', 'Replicates per ' + rw, 'number', { min: 2, max: 10 }));
        F.push(inp('title', 'Title on the sheet (optional)', 'text', { maxlength: 90, placeholder: P.title }));
        if (S.k === 'plate') F.push(chk('long', 'Print the long table too', 'After the well maps, the CSV’s rows as a table to write in'));
        if (BLINDABLE.has(S.k)) F.push(chk('blind', 'Blinded form: codes in place of the groups, the key kept apart', 'The sheet shows codes (A, B, C) in blind_group; the key (code to condition) is its own CSV and page'));
        const hold = el('section', { class: 'dw-pan', 'data-pan': 'sheet-form' }, [el('h3', { text: '2. What it holds' }), el('div', { class: 'dw-form2' }, F)]);
        for (const n of P.notes) hold.appendChild(el('p', { class: 'dw-flag', 'data-sheet-note': '', text: n }));
        for (const n of P.say) hold.appendChild(el('p', { class: 'muted', 'data-sheet-say': '', text: n }));
        if (P.blind) hold.appendChild(el('div', { class: 'dw-row', 'data-sheet-key': P.key.id }, [el('span', { text: 'Key ' + P.key.id + ': the codes are drawn at random in this page. Download the key and keep it apart; the sheet never shows it.' }), btn('New codes', () => { S.key = null; csvMsg = pdfMsg = null; draw(); }, { 'data-do': 'sheet-newkey', title: 'Draw the codes again (before anything is printed)' })]));
        for (const e of P.errs) hold.appendChild(el('p', { class: 'dw-warn', 'data-sheet-err': '', text: e }));
        box.appendChild(hold);
        // 3. the sheet: its columns, the first rows, what SiliCoDraw does with it, the instructions; the downloads
        const kids = [];
        kids.push(el('p', null, [el('span', { class: 'muted', text: 'CSV columns: ' }), el('span', { class: 'dw-cols', 'data-sheet-cols': '', text: P.head.join(', ') })]));
        const pv = P.rows.slice(0, S.k === 'plate' ? 3 : 5);
        kids.push(el('div', { class: 'dw-tw' }, [el('table', { class: 'dw-t dw-pv', 'data-sheet-preview': '' }, [el('thead', null, [el('tr', null, P.cols.map(c => el('th', null, [c.label, el('small', { text: c.name })])))]),
          el('tbody', null, pv.map(r => el('tr', null, r.map(v => el('td', { text: v })))))])]));
        const pp = PAPER[S.paper] || PAPER.a4, np = layoutOf(P).L.length;
        kids.push(el('p', { class: 'muted', 'data-sheet-size': '', text: P.rows.length.toLocaleString('en-US') + ' rows' + (P.rows.length > pv.length ? ' (the first ' + pv.length + ' shown)' : '') + '; printed: ' + np + (np === 1 ? ' page' : ' pages') + ' on ' + pp.word + ', rows 8 mm high.' }));
        kids.push(el('p', { 'data-sheet-offers': '', text: 'What SiliCoDraw offers for it: ' + P.def.offers }));
        if (!P.errs.length) {
          let R = null; try { R = core.read(ED().data.dtCsv([P.head].concat(filled(P)))); } catch (e) { R = { err: e.message }; }
          if (R && R.err) kids.push(el('p', { class: 'dw-warn', 'data-sheet-check': 'error', text: 'The check of this layout did not run: ' + R.err }));
          else if (R && R.asks) kids.push(el('p', { class: 'dw-flag', 'data-sheet-check': 'asks', text: 'Checked with made-up values: SiliCoDraw would ask how to read this sheet (' + R.reading + '). A name of the measure may read as something else: try another name.' }));
          else if (R) kids.push(el('p', { class: 'dw-ok', 'data-sheet-check': 'ok', 'data-sheet-offer': R.offer || '', text: 'Checked with made-up values: read with no question as “' + R.reading + '”' + (R.offer === 'dose' ? ' Under Two measurements it offers the dose–response curve (' + R.x + ' against ' + R.y + ': EC50, Hill slope).' : R.offer === 'cal' ? ' Under Two measurements it offers the calibration line with LOD and LOQ (' + R.y + ' against ' + R.x + ')' + (R.unknowns ? ', and reads the ' + R.unknowns + ' unknowns off the line.' : '.') : R.test ? ' The test offered first: ' + R.test + '.' : '') }));
          // (phase 3) a dose or standard-curve sheet whose made-up copy would not be offered its analysis says so (a name may read as something else)
          if (R && !R.err && ((S.k === 'dose' && R.offer !== 'dose') || (S.k === 'calib' && R.offer !== 'cal'))) kids.push(el('p', { class: 'dw-flag', 'data-sheet-check': 'no-offer', text: S.k === 'dose' ? 'With these doses or names, the dose–response curve would not be offered by itself (it can still be chosen under Two measurements).' : 'With these names the calibration line would not be offered by itself: name the signal like one (signal, peak area, absorbance, fluorescence, intensity, OD) or choose “Use as a calibration curve” under Two measurements.' }));
        }
        kids.push(el('h3', { text: 'Instructions on the sheet' }), el('ul', { class: 'dw-instr', 'data-sheet-instr': '' }, instructions(P).map(t => el('li', { text: t }))));
        kids.push(el('div', { class: 'dw-row' }, [el('label', null, ['Paper', sel('paper', 'Paper', Object.keys(PAPER).map(k => [k, PAPER[k].label]), v => lsSet('sheetPaper', v))]),
          el('span', { class: 'muted', text: 'The table fits the area A4 and US Letter share, so it prints on either.' })]));
        const off = !!P.errs.length;
        kids.push(el('div', { class: 'dw-row' }, [btn('Download the CSV', () => getCsv(), { class: 'primary', 'data-do': 'sheet-csv', disabled: off }), btn('Download as .xlsx', () => getXlsx(), { 'data-do': 'sheet-xlsx', disabled: off, title: 'The same table as a workbook for a spreadsheet program: the sheet’s lines at the top, then the columns' }), btn('Download the printable PDF', () => getPdf(), { 'data-do': 'sheet-pdf', disabled: off }),
          btn('Edit the sheet first…', () => editFirst(), { 'data-do': 'sheet-edit', disabled: off, title: 'The printed pages as a new figure file, opened in the editor: change it there and export it as PDF' })]));
        if (P.blind && !off) kids.push(el('div', { class: 'dw-row', 'data-sheet-keyrow': '' }, [el('b', { text: 'The key ' + P.key.id + ' (keep apart):' }), btn('Download the key (CSV)', () => getKey(), { 'data-do': 'sheet-key-csv' }), btn('Download the key page (PDF)', () => getKeyPdf(), { 'data-do': 'sheet-key-pdf' })]));
        if (csvMsg) kids.push(el('p', { class: 'muted', 'data-sheet-msg': 'csv', text: csvMsg }));
        if (pdfMsg) kids.push(el('p', { class: pdfMsg.bad ? 'dw-warn' : 'muted', 'data-sheet-msg': 'pdf', text: pdfMsg.text }));
        box.appendChild(el('section', { class: 'dw-pan', 'data-pan': 'sheet-out' }, [el('h3', { text: '3. The sheet' })].concat(kids)));
        if (keepF) { const f = box.querySelector('[data-f="' + keepF + '"]'); if (f) f.focus(); }

        function getCsv() {
          const name = P.base + '.csv';
          ED().ui.download(name, new Blob([csvOf(P)], { type: 'text/csv' }));
          csvMsg = 'Downloaded ' + name + ': ' + P.rows.length.toLocaleString('en-US') + ' rows to fill in. Leave empty what has no value.'; draw(); say('Downloaded ' + name);
        }
        async function getXlsx() {   // (phase 3) the same table as a workbook
          const name = P.base + '.xlsx';
          try {
            const b = await xlsxOf(P);
            ED().ui.download(name, new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
            csvMsg = 'Downloaded ' + name + ': ' + P.rows.length.toLocaleString('en-US') + ' rows to fill in, the sheet’s lines at the top. Keep the data on the first sheet; leave empty what has no value.'; say('Downloaded ' + name);
          } catch (e) { csvMsg = 'The workbook was not made: ' + (e && e.message || e); }
          if (box.isConnected) draw();
        }
        function getKey() {
          const name = P.base + '-KEY-' + P.key.id + '.csv';
          ED().ui.download(name, new Blob([keyCsv(P)], { type: 'text/csv' }));
          csvMsg = 'Downloaded the key ' + name + ': keep it apart from the sheet until the analysis by code is done.'; draw(); say('Downloaded ' + name);
        }
        async function getKeyPdf() {
          if (typeof pdfOfScenes !== 'function') { pdfMsg = { bad: true, text: 'This editor has no PDF export for pages: update SiliCoDraw.' }; draw(); return; }
          try {
            const K = keyPlan(P), r = await pdfOfScenes(pages(K), { mm: pp.mm, title: K.title }), name = P.base + '-KEY-' + P.key.id + '-' + (S.paper === 'letter' ? 'letter' : 'a4') + '.pdf';
            ED().ui.download(name, r.blob);
            pdfMsg = { text: 'Downloaded the key page ' + name + ': ' + r.pages + (r.pages === 1 ? ' page' : ' pages') + ' on ' + pp.word + '. Keep it apart from the sheet.' }; say('Downloaded ' + name);
          } catch (e) { pdfMsg = { bad: true, text: 'The key page was not made: ' + (e && e.message || e) }; }
          if (box.isConnected) draw();
        }
        async function getPdf() {
          if (typeof pdfOfScenes !== 'function') { pdfMsg = { bad: true, text: 'This editor has no PDF export for pages: update SiliCoDraw.' }; draw(); return; }
          const b = box.querySelector('[data-do="sheet-pdf"]'); if (b) { b.disabled = true; b.textContent = 'Making the PDF…'; }
          try {
            const L = pages(P), r = await pdfOfScenes(L, { mm: pp.mm, title: P.title }), name = P.base + '-' + (S.paper === 'letter' ? 'letter' : 'a4') + '.pdf';
            ED().ui.download(name, r.blob);
            pdfMsg = { text: 'Downloaded ' + name + ': ' + r.pages + (r.pages === 1 ? ' page' : ' pages') + ' on ' + pp.word + '. No figure was kept.' }; say('Downloaded ' + name);
          } catch (e) { pdfMsg = { bad: true, text: 'The PDF was not made: ' + (e && e.message || e) }; }
          if (box.isConnected) draw();
        }
        async function editFirst() {
          const L = pages(P), sv = core.SCENE_VERSION, ED_ = ED(), rid = () => 's' + Math.random().toString(36).slice(2, 8);
          const ids = new Set(), sc = L.length === 1 ? L[0] : { version: sv, w: L[0].w, h: L[0].h, bg: '#ffffff', exportMm: L[0].exportMm, slides: L.map(p => { let id; do id = rid(); while (id.length < 4 || ids.has(id)); ids.add(id); return { id, objects: p.objects }; }) };
          let taken = new Set();
          try { for (const where of ['', 'archive', 'trash']) ((await ED_.figures.listFiles(where)) || []).forEach(x => taken.add(String(x.name).toLowerCase())); } catch (e) { taken = new Set(); }
          let n = P.base + '.json'; for (let i = 2; taken.has(n.toLowerCase()); i++) n = P.base + '-' + i + '.json';
          const body = JSON.stringify(ED_.figures.readStrictFig ? ED_.figures.readStrictFig(sc) : sc);
          const r = await fetch(encodeURIComponent(n), { method: 'POST', body }).catch(() => null);
          if (!r || !r.ok) { pdfMsg = { bad: true, text: 'The figure was not made: the editor server did not take ' + n + '.' }; draw(); return; }
          say('Made the figure ' + n.replace(/\.json$/, '') + ': change it, then export it as PDF');
          ED_.figures.openFile(n);
        }
      }
      draw();
      return { plan, pages, csvOf, filled, marks, keyCsv, keyPlan, layoutOf, xlsxParts, xlsxOf, state: S, draw };
    }
  };
})();
