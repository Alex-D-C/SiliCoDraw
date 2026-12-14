// Where the store keeps a file on disk, for the click-through checks that read or seed a tab's file directly (item 36, step 5, 2026-11-27).
// With a server that has step 5 the file lies at its own path (lab/x.json, data/s.analysis.json); with a server of before, or for a type the
// servers keep only flat, at its old flat name in assets/ (assets/tabs__lab__x.json, ... .raw.json). This does not repeat the servers' rule:
// it looks where the file is (its own path first, then the flat name) and, for a file that is not there yet, names its own path.
//   const kept = require('../kept.js')(DATA);  kept(p) -> the full path;  kept.rel(p) -> relative to DATA;  kept.write(p, data);  kept.list('lab/', /\.schedule\.json$/) -> store paths
//   kept.links() -> the full path of the record of placements of DATA (item 42: see there)
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const flatName = p => 'tabs__' + p.split('/').join('__') + (/\.(png|svg|jpg|jpeg|gif|webp|pdf|json)$/i.test(p) ? '' : '.raw.json');
module.exports = DATA => {
  const own = p => path.join(DATA, ...p.split('/')), flat = p => path.join(DATA, 'assets', flatName(p));
  const at = p => fs.existsSync(own(p)) ? own(p) : fs.existsSync(flat(p)) ? flat(p) : own(p);
  at.rel = p => path.relative(DATA, at(p)).split(path.sep).join('/');
  // (item 42) the record of placements (assets/tabs__links.json to the editor) is kept by the server in this user's settings folder, beside its server id
  // (%LOCALAPPDATA%\SiliCoDraw on Windows, else $XDG_CONFIG_HOME or ~/.config, /SiliCoDraw), at placements/<sha256 of DATA's real path>.json (on Windows
  // in lower case): serve.py folder_key. A server of before kept it in the folder: that file when it is there and the settings folder has none
  at.links = () => {
    let real = DATA; try { real = fs.realpathSync(DATA); } catch (e) { /* not there yet */ }
    if (process.platform === 'win32') real = real.replace(/\//g, '\\').toLowerCase();
    const base = process.platform === 'win32' ? process.env.LOCALAPPDATA : (process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'));
    const mine = base ? path.join(base, 'SiliCoDraw', 'placements', crypto.createHash('sha256').update(real, 'utf8').digest('hex') + '.json') : '';
    const inFolder = path.join(DATA, 'assets', 'tabs__links.json');
    return mine && (fs.existsSync(mine) || !fs.existsSync(inFolder)) ? mine : inFolder;
  };
  at.write = (p, d) => { const f = at(p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, d); return f; };   // (seed a file where the store reads it)
  // the store paths under dir (e.g. 'lab/') whose file is there and not empty, at their own paths or flat; never the store's trash
  at.list = (dir, re) => {
    const out = new Set(), walk = (rel, d) => { let L = []; try { L = fs.readdirSync(path.join(DATA, ...rel.split('/').filter(Boolean)), { withFileTypes: true }); } catch (e) { return; }
      for (const e of L) { const r = rel + e.name; if (e.isDirectory()) { if (d < 4 && r !== 'lab/trash') walk(r + '/', d + 1); } else if (e.isFile() && (!re || re.test(r)) && fs.statSync(own(r)).size > 0) out.add(r); } };
    walk(dir, 1);
    let A = []; try { A = fs.readdirSync(path.join(DATA, 'assets')); } catch (e) { /* none */ }
    for (const f of A) { if (!f.startsWith('tabs__') || /^tabs__(index|links)\.json$/i.test(f)) continue; const p = f.slice(6).replace(/\.raw\.json$/, '').split('__').join('/');
      if (p.startsWith(dir) && !p.startsWith('lab/trash/') && (!re || re.test(p)) && fs.statSync(path.join(DATA, 'assets', f)).size > 0) out.add(p); }
    return [...out].sort();
  };
  return at;
};
