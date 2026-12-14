/* SiliCoDraw's own code (MIT License, as the editor). The loader of the new Home tabs (item 36, first step; first version, 2026-11-26).
   In short:
   - figure-editor.html loads this file once, after its own big script (one <script src> line). It shares that script's global names
     (HOME_SECTIONS, esc, toast, STATS, ...): a classic script sees the top-level const / let / function of the scripts before it.
   - This file adds one Home section per tab (TABS below). A tab's own code, lib/silicodraw/tab-<key>.js, is fetched only when its tab is
     first opened (a <script> element, same origin, allowed by the page's policy: script-src 'self'). No eval, no blob:, no inline script.
   - The part calls SiliCoDrawTabs.register({key, title, notYet, mount(root, api), unmount()}). mount gets the tab's own element and the api.
     Optional unsaved() -> {title, msg, ok, discard} or null (item 108): work the part cannot save by itself; Home asks before it leaves the section.
   - A part that is missing, fails to load or throws says so in plain words; Home and the editor keep working.
   Pinning (done at assembly, 2026-11-27): the editor carries LIB_TABS and TAB_PINS (written by tools/apply-hook.py) and loads this file
   with its pin; PINS below is filled from TAB_PINS, and each part loads with integrity. Rerun apply-hook.py after any change here. */
(function () {
  'use strict';
  if (typeof HOME_SECTIONS === 'undefined' || !Array.isArray(HOME_SECTIONS)) { console.warn('SiliCoDraw tabs: no Home in this page; the tabs are not added'); return; }
  // ?tabdev, or #tabdev (2026-11-30: a host that redirects the page's address loses a query, never the "#" part), remembered for this window
  // (sessionStorage), because the editor rewrites the "#" part when a figure opens
  const DEV = (function () {
    let on = /[?&]tabdev(=|&|$)/.test(location.search) || /(^#|&)tabdev(=|&|$)/.test(location.hash);
    try { if (on) sessionStorage.setItem('fig.tabdev', '1'); else on = sessionStorage.getItem('fig.tabdev') === '1'; } catch (e) {}
    return on;
  })();   // ?tabdev: also the example tab (for builders and the checks), never needed by users
  const ON_WEB = typeof WEB !== 'undefined' && !!WEB;
  // (item 66) a website build made for trying the tabs (make-site.ps1 -Staging -Tabs) carries <meta name="silicodraw-tabs" content="on">: there the tabs
  // show without a switch in the address (the example tab still needs ?tabdev). The build adds it; a build for silicodraw.com stops if it finds it
  const MARK = ON_WEB && !!document.querySelector('meta[name="silicodraw-tabs"][content="on"]');
  // (item 40 phase 4) WEB_TABS: the tabs the website shows without a switch = the tabs a public copy was published with (TAB_PUBLISHED, written by publish.ps1
  // from $tabsPublished). A copy without that list (this private folder, or the everything preview) shows its tabs on the website only with the switch or the mark
  const WEB_TABS = (function () { try { return ON_WEB && typeof TAB_PUBLISHED !== 'undefined' && Array.isArray(TAB_PUBLISHED) && TAB_PUBLISHED.length ? TAB_PUBLISHED.filter(k => typeof k === 'string') : null; } catch (e) { return null; } })();
  if (ON_WEB && !DEV && !MARK && !WEB_TABS) return;   // the website without a published list: no section and no tab file; with ?tabdev (item 40 phase 2) they show, over the storage script's answers (silicodraw-web.js)
  const ICON = {   // 24 x 24, stroked (Home's own nav style)
    workspace: '<path d="M4 5h16v14H4z"/><path d="M4 10h16M10 10v9"/>',
    tables: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/>',
    plan: '<path d="M9 4h6v3H9z"/><path d="M7 5.5H5v15h14v-15h-2"/><path d="M8.5 12l2 2 4-4M8.5 17h7"/>',
    schedule: '<rect x="3.5" y="5" width="17" height="15" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h3"/>',
    notebook: '<path d="M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6z"/><path d="M6 3v18M9.5 8h5M9.5 12h5"/>',
    labtools: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/><path d="M7.5 15h9"/>',
    references: '<path d="M5 4h4v16H5zM10 4h4v16h-4z"/><path d="M15.5 5.2l3.6-1 3.9 15.3-3.6 1z"/>',
    documents: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    iconstudio: '<circle cx="12" cy="12" r="8"/><path d="M8.5 13.5a3.5 3.5 0 0 0 7 0"/><circle cx="9.5" cy="9.5" r=".8"/><circle cx="14.5" cy="9.5" r=".8"/>',
    posters: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M8 6.5h8M8 10h3.5v7H8zM13.5 10H16M13.5 13H16M13.5 16H16"/>',
    presentations: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8.5 20h7M10 7.5v5l4-2.5z"/>',
    example: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>'
  };
  // Which tabs this copy has (release of 2026-11-30, the per-tab switch): the private copy lists every tab (no TAB_PUBLISHED); a public copy made by
  // publish.ps1 with $tabsPublished carries TAB_PUBLISHED = [keys] beside TAB_PINS, and only those tabs are listed, pinned and loaded. Every way from one
  // tab to another, or from the editor to a tab, asks has(key) first (api.has, SiliCoDrawTabs.has): a tab that is not here is never offered.
  let ONLY = null;
  try { if (typeof TAB_PUBLISHED !== 'undefined' && Array.isArray(TAB_PUBLISHED)) ONLY = new Set(TAB_PUBLISHED.filter(k => typeof k === 'string')); } catch (e) { ONLY = null; }
  // The tabs, in Home's order after its own sections. key = the file lib/silicodraw/tab-<key>.js and the Home section id 'tab-<key>'.
  // released: true = the tab is in a public release (publish.ps1's $tabsPublished; publish.ps1 refuses a cut where the two differ): its notice starts
  // "Experimental." instead of "Very experimental and untested." (2026-12-10, the owner). tested: true = no "(experimental)" mark and no notice at all.
  const TABS = [
    { key: 'workspace', title: 'Data workspace', item: 27, released: true },
    { key: 'tables', title: 'Tables', item: 35, follows: ['data/'] },   // (onFile: the path prefixes a tab's files may follow: data sets and sheets)
    { key: 'plan', title: 'Plan', item: 28 },
    { key: 'schedule', title: 'Schedule', item: 29 },
    { key: 'notebook', title: 'Protocols and notebook', item: 30 },
    { key: 'labtools', title: 'Lab tools', item: 31 },
    { key: 'references', title: 'References', item: 32, released: true },
    { key: 'documents', title: 'Documents', item: 33 },
    { key: 'iconstudio', title: 'Icon studio', item: 34, tested: true, released: true },   // (2026-12-08, the owner: "take it off Icon studio, keep for others") no "(experimental)" mark and no notice
    { key: 'posters', title: 'Posters', item: 38, released: true },
    { key: 'presentations', title: 'Presentations', item: 53, tested: true, released: true }   // (2026-12-06, the owner) tested: no "(experimental)" mark and no "very experimental" notice; its "Not here yet" line stays, plain
  ].filter(t => !ONLY || ONLY.has(t.key)).concat(DEV ? [{ key: 'example', title: 'Example tab', item: 36 }] : []);
  // Pins: the editor carries TAB_PINS = [{local:'lib/silicodraw/tab-<key>.js',sri:'sha384-<base64>'}, ...] (the form its smoke
  // test reads for every script in lib/); a file with a pin loads only when its bytes match. Without TAB_PINS: plain same-origin loads.
  const PINS = {};
  try { if (typeof TAB_PINS !== 'undefined' && Array.isArray(TAB_PINS)) for (const x of TAB_PINS) { const m = /^lib\/silicodraw\/tab-([a-z]+(?:-[a-z0-9\-]+)?)\.js$/.exec(x && x.local || ''); if (m && /^sha384-/.test(x.sri)) PINS[m[1]] = x.sri; } } catch (e) { /* none */ }
  const LOAD_MS = 30000;

  const log = [];   // what the loader did, for the checks: {t (ms since the page started), what, key}
  const say = (what, key, more) => { log.push(Object.assign({ t: Math.round(performance.now()), what, key }, more || {})); };
  const csp = [];   // every content-security-policy violation of this page since this file ran (the checks read it)
  document.addEventListener('securitypolicyviolation', e => { csp.push({ directive: e.violatedDirective, blocked: String(e.blockedURI || ''), source: String(e.sourceFile || ''), line: e.lineNumber }); });

  /* ---------- small DOM helpers: text is always text (textContent), never markup ---------- */
  function el(tag, attrs, kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = String(v);
      else if (k === 'class') n.className = String(v);
      else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
      else if (/^on[a-z]+$/.test(k) && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (/^on/i.test(k)) throw new Error('el(): handlers are functions, never text: ' + k);
      else n.setAttribute(k, v === true ? '' : String(v));
    }
    for (const c of [].concat(kids == null ? [] : kids)) if (c != null && c !== false) n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    return n;
  }
  const svgIcon = body => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = body; return s; };   // (our own constant drawings only)

  const STYLE = `
.sdt{display:flex;flex-direction:column;min-height:100%;gap:12px;padding:16px 4px 40px;color:var(--ink)}
.sdt-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.sdt-head h1{margin:0;font-size:20px;font-weight:650;color:var(--ink)}
.sdt-head .sdt-exp{flex:1 1 440px;min-width:0}
.sdt-exp{display:flex;flex-direction:column;gap:2px;box-sizing:border-box;max-width:100%;padding:4px 6px 4px 10px;border:1px solid var(--note-card-line);border-radius:12px;background:var(--note-card);color:var(--note-btn-ink);font-size:12px;line-height:1.4}
.sdt-exp b{font-weight:650}
.sdt-nl{display:flex;align-items:baseline;gap:4px 8px;flex-wrap:wrap;min-width:0}
.sdt-nl .sdt-nt{flex:1 1 320px;min-width:0}
.sdt-exp a{color:inherit;font-weight:650;text-decoration:underline;text-underline-offset:2px;white-space:nowrap}
.sdt-exp a:focus-visible,.sdt-exp button:focus-visible{outline:2px solid var(--focus,var(--accent));outline-offset:2px}
.sdt-exp button.sdt-nfold{flex:none;height:20px;min-height:0;padding:0 8px;border:1px solid var(--note-card-line);border-radius:10px;background:transparent;color:inherit;font:inherit;font-size:11.5px;cursor:pointer}
.sdt-exp .sdt-ny{min-width:0}
.sdt-head .sdt-nyplain{flex:1 1 440px;min-width:0;margin:0;color:var(--muted);font-size:12.5px}
.sdt-exp.sdt-folded .sdt-nmore,.sdt-exp.sdt-folded .sdt-ny{display:none}
.sdt-exp.sdt-folded .sdt-nl{flex-wrap:nowrap}
.sdt-exp.sdt-folded .sdt-nl .sdt-nt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* item 46 (2026-11-28): one scroll. A tab's page scrolls as one (Home's own #hmMain), or, for a tab with panes, it fills the window and its
   panes (.sdt-pane) scroll on their own: never both. Panes fill only on a window wide and tall enough; on a phone or a short window they stack and
   the page scrolls as one, with no inner scroll box. */
#hmMain.sdt-hm-fill{overflow:hidden;padding-bottom:0}
.sdt.sdt-fill{height:100%;min-height:0;box-sizing:border-box;padding-bottom:10px;overflow:hidden}
.sdt.sdt-fill>.sdt-body{display:flex;flex-direction:column;flex:1 1 0;min-height:0}
.sdt.sdt-fill>.sdt-body>*{flex:1 1 auto;min-height:0}
.sdt.sdt-fill>.sdt-body>.sdt-msg,.sdt.sdt-fill>.sdt-body>.sdt-loading{flex:none}
.sdt-fill .sdt-pane{overflow-y:auto;overscroll-behavior:contain;min-height:0}
.sdt:not(.sdt-fill) .sdt-pane{max-height:none!important;overflow-y:visible!important}
/* item 75 (2026-12-02): on a phone Home's main area never scrolls sideways (a sideways shift left the view stuck off to the left): what is
   wider than the screen wraps or scrolls inside its own box (a wide table), and the tab clips the rest a few px past the page's margin. The
   check (cross/check-redraw.js) still finds anything wider than the tab, so nothing is hidden by this without a failing step. */
html.phone .sdt{overflow-x:clip;overflow-clip-margin:8px;max-width:100%}
/* phone round (2026-12-09): a finger, not a mouse. On a phone every button of a tab is at least 40 px tall, as the editor's own bars, sheets and
   Home are (a tab's 30 px buttons were hard to hit); a disclosure line too, and a slider gets a 32 px band to press (the 16 px track took only
   the thumb). Smaller by design: a link-styled button in a line of text, the notice's Fold (32) and a few a tab sets itself. Measured by
   cross/check-phone.js at 390 x 844 and 360 x 740. */
html.phone .sdt button{min-height:40px}
html.phone .sdt summary{min-height:40px;box-sizing:border-box;padding-top:10px;padding-bottom:10px}
html.phone .sdt input[type=range]{height:32px}
html.phone .sdt-exp button.sdt-nfold{height:32px;padding:0 12px;border-radius:16px}
html.phone .sdt-exp .sdt-nl>a{display:inline-flex;align-items:center;min-height:32px}
.sdt-stats{padding:6px 10px;border-left:3px solid var(--note);background:var(--note-card);color:var(--note-btn-ink);font-size:12px}
.sdt-body{flex:1;min-height:0}
.sdt-msg{max-width:640px;margin:40px auto;padding:20px 22px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--ink-2);font-size:14px;line-height:1.5}
.sdt-msg h2{margin:0 0 6px;font-size:16px;color:var(--ink)}
.sdt-msg .sdt-why{color:var(--muted);font-size:12.5px;word-break:break-word}
.sdt-loading{display:flex;align-items:center;gap:10px;margin:48px auto;color:var(--muted);font-size:14px;justify-content:center}
.sdt-loading:before{content:"";width:14px;height:14px;border:2px solid var(--line-strong);border-top-color:var(--accent);border-radius:50%;animation:sdtspin .8s linear infinite}
@keyframes sdtspin{to{transform:rotate(360deg)}}
html.motion-reduced .sdt-loading:before{animation:none}
/* amber = play: a test copy, where values may be changed (the honest-practice rule: a real data set changes only by a new import) */
.sdt-play{outline:2px solid var(--note);outline-offset:-2px;background:var(--note-card)}
.sdt-playtag{display:inline-block;padding:1px 8px;border-radius:999px;background:var(--note);color:#3b2a00;font-size:11.5px;font-weight:650}
`;
  // Home's list of sections: a tab's label wraps to a second line instead of being cut ("Protocols and noteb…", request notebook 4); phones keep their row of tabs
  // (item 50) each tab's name is preceded by "(experimental)": a small muted line above the name in the side list, a small prefix in a phone's row of tabs;
  // real text (homeNav's `pre`), so screen readers read it as part of the name
  document.head.appendChild(el('style', { 'data-sdt': 'nav', text: 'html:not(.phone) #hmNav button[data-sec^="tab-"]{height:auto;min-height:36px;padding-top:6px;padding-bottom:6px}html:not(.phone) #hmNav button[data-sec^="tab-"] .hml{white-space:normal;line-height:1.25;overflow-wrap:anywhere}' +
    '#hmNav .hmpre{color:var(--muted);font-size:10.5px;font-weight:400;letter-spacing:.01em}html:not(.phone) #hmNav .hmpre{display:block;line-height:1.2}html.phone #hmNav .hmpre{font-size:11px;margin-right:4px}#hmNav button[aria-current=page] .hmpre{color:inherit}' }));
  let styled = false;
  const addStyle = () => { if (styled) return; styled = true; document.head.appendChild(el('style', { 'data-sdt': 'loader', text: STYLE })); };

  /* ---------- the message bus (the ground for live links): in this page, and to the other SiliCoDraw tabs of this browser ---------- */
  const subs = new Map();
  let chan = null;
  try { chan = new BroadcastChannel('silicodraw-tabs'); chan.onmessage = e => { const m = e.data; if (m && typeof m.topic === 'string') deliver(m.topic, m.data, true); }; } catch (e) { chan = null; }
  function deliver(topic, data, remote) {
    for (const [t, set] of subs) if (t === topic || t === '*' || (t.endsWith(':*') && topic.startsWith(t.slice(0, -1))))
      for (const fn of [...set]) { try { fn(data, { topic, remote: !!remote }); } catch (e) { console.warn('SiliCoDraw tabs: a listener of ' + topic + ' failed', e); } }
  }
  const bus = {
    on(topic, fn) { if (!subs.has(topic)) subs.set(topic, new Set()); subs.get(topic).add(fn); return () => { const s = subs.get(topic); if (s) s.delete(fn); }; },
    emit(topic, data) { deliver(topic, data, false); if (chan) try { chan.postMessage({ topic, data }); } catch (e) { console.warn('SiliCoDraw tabs: not sent to other windows (not cloneable)', topic); } }
  };

  /* ---------- SHA-256: crypto.subtle where the page is a secure context (http://localhost, 127.0.0.1, [::1], https), else this own copy ---------- */
  const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const toBytes = d => d instanceof Uint8Array ? d : d instanceof ArrayBuffer ? new Uint8Array(d) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new TextEncoder().encode(String(d));
  const hex = u8 => Array.from(u8, b => b.toString(16).padStart(2, '0')).join('');
  function sha256Sync(data) {   // -> Uint8Array(32). FIPS 180-4; checked against Python's hashlib
    const m = toBytes(data), l = m.length, n = ((l + 9 + 63) >> 6) << 6, b = new Uint8Array(n);
    b.set(m); b[l] = 0x80;
    const dv = new DataView(b.buffer);
    dv.setUint32(n - 8, Math.floor(l / 0x20000000)); dv.setUint32(n - 4, (l << 3) >>> 0);
    const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]), w = new Uint32Array(64);
    const r = (x, k) => (x >>> k) | (x << (32 - k));
    for (let i = 0; i < n; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + 4 * t);
      for (let t = 16; t < 64; t++) { const a = w[t - 15], c = w[t - 2]; w[t] = (w[t - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[t - 7] + (r(c, 17) ^ r(c, 19) ^ (c >>> 10))) | 0; }
      let A = H[0], B = H[1], C = H[2], D = H[3], E = H[4], F = H[5], G = H[6], Hh = H[7];
      for (let t = 0; t < 64; t++) {
        const t1 = (Hh + (r(E, 6) ^ r(E, 11) ^ r(E, 25)) + ((E & F) ^ (~E & G)) + K[t] + w[t]) | 0, t2 = ((r(A, 2) ^ r(A, 13) ^ r(A, 22)) + ((A & B) ^ (A & C) ^ (B & C))) | 0;
        Hh = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
      }
      H[0] += A; H[1] += B; H[2] += C; H[3] += D; H[4] += E; H[5] += F; H[6] += G; H[7] += Hh;
    }
    const out = new Uint8Array(32), ov = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) ov.setUint32(4 * i, H[i]);
    return out;
  }
  async function sha256(data) {   // -> hex string (64 digits)
    const u8 = toBytes(data);
    if (window.isSecureContext && window.crypto && crypto.subtle) { try { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', u8))); } catch (e) { /* falls through */ } }
    return hex(sha256Sync(u8));
  }

  /* ---------- the seeded generator shared by Plan and Lab tools: xoshiro128** 1.1 (Blackman & Vigna), 128 bits of state ----------
     Seeded from the first 16 bytes of SHA-256(UTF-8 of the seed text), read as four little-endian uint32 (an all-zero state, which cannot
     happen in practice, becomes [1,2,3,4]). Not for secrets. A Python copy kept with my development tools (rng_ref.py) is the same; the check compares them. */
  const RNG_NAME = 'xoshiro128** 1.1, state = first 16 bytes of SHA-256(seed as UTF-8), little-endian';
  function rng(seed) {
    seed = String(seed == null ? '' : seed);
    const d = new DataView(sha256Sync(seed).buffer), s = new Uint32Array([d.getUint32(0, true), d.getUint32(4, true), d.getUint32(8, true), d.getUint32(12, true)]);
    if (!(s[0] | s[1] | s[2] | s[3])) s.set([1, 2, 3, 4]);
    const rotl = (x, k) => (x << k) | (x >>> (32 - k));
    function next32() {
      const res = Math.imul(rotl(Math.imul(s[1], 5), 7), 9) >>> 0, t = s[1] << 9;
      s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]; s[2] ^= t; s[3] = rotl(s[3], 11);
      return res;
    }
    function int(n) {   // unbiased integer 0 <= x < n, 1 <= n <= 2^32 (rejection sampling)
      n = Math.floor(n);
      if (!(n >= 1 && n <= 4294967296)) throw new Error('rng.int(n): n from 1 to 2^32');
      const lim = 4294967296 - (4294967296 % n);
      for (;;) { const x = next32(); if (x < lim) return x % n; }
    }
    return {
      algorithm: RNG_NAME, seed,
      next32,
      int,
      range: (a, b) => a + int(b - a + 1),   // a..b inclusive (integers)
      float: () => { const a = next32() >>> 5, b = next32() >>> 6; return (a * 67108864 + b) / 9007199254740992; },   // [0, 1), 53 bits
      shuffle(arr) { const a = Array.from(arr); for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; },   // a new array; Fisher-Yates from the end
      pick: arr => arr[int(arr.length)],
      state: () => Array.from(s)
    };
  }
  const randomSeed = () => { const u = new Uint8Array(16); crypto.getRandomValues(u); return hex(u); };   // 128 random bits as 32 hex digits: record it with the result
  // a link token (the trust rule, 2026-11-27): 16 characters of A-Z, a-z, 0-9 from crypto.getRandomValues (about 95 bits; bytes of 248 and above are
  // thrown away, so each character is uniform). One per placement: it goes on the element (its `link` field) and into the user's record of placements
  const B62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', TOK_RE = /^[A-Za-z0-9]{16}$/;
  function linkToken() { let s = ''; while (s.length < 16) { const u = new Uint8Array(24); crypto.getRandomValues(u); for (const b of u) if (b < 248 && s.length < 16) s += B62[b % 62]; } return s; }

  /* ---------- the file store (see the contract, "The store"): final paths -> what the servers accept today ---------- */
  const SEG = /^[A-Za-z0-9][A-Za-z0-9.\-]*$/;
  const DS_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.\-]{0,99}\.csv$/;   // the editor's DS_RE (a data set's file name)
  const SRV_EXT = /\.(png|svg|jpg|jpeg|gif|webp|pdf|json)$/i;   // types the servers accept in assets/ (FILE_RE; the video and 3D types left out on purpose)
  const ROOTS = ['lab', 'tables', 'documents', 'data', 'assets'];
  const EDITOR_OWNS = /^assets\/(my-icons|icon-packs)\.json$/i;   // written by the editor itself only (My icons, the imported packs)
  const MAP_PREFIX = 'assets/tabs__', INDEX = 'assets/tabs__index.json', LINKS_NAME = 'assets/tabs__links.json';   // (the record of placements: the trust rule below; the servers never list, move or delete it)
  function checkPath(p) {
    if (typeof p !== 'string') throw new Error('store: a path is text');
    const segs = p.split('/');
    if (segs.length < 2 || !ROOTS.includes(segs[0])) throw new Error('store: the path must start with ' + ROOTS.join('/, ') + '/ (' + p + ')');
    if (segs[0] === 'data' && segs.length === 2 && DS_NAME.test(segs[1]) && !segs[1].includes('..')) return segs;   // a data set: every name Home → Data allows (DS_RE: '_' and up to 100 characters too; assembly fix)
    for (const s of segs.slice(1)) if (!SEG.test(s) || s.includes('..') || s.length > 80) throw new Error('store: each part of a path is ASCII letters, digits, . and - (starting with a letter or digit, no ".."): ' + p);
    if (/\.raw\.json$/i.test(p)) throw new Error('store: names ending in .raw.json are reserved (' + p + ')');
    if (EDITOR_OWNS.test(p)) throw new Error('store: ' + p + ' belongs to the editor: use api.editor.icons');
    if (segs[0] === 'assets' && segs.length !== 2) throw new Error('store: assets/ holds files, no folders (' + p + ')');
    if (segs[0] === 'assets' && /^tabs__/i.test(segs[1])) throw new Error('store: names starting with tabs__ in assets/ are the store\'s own (' + p + ')');   // (its index, the record of placements, the flat files)
    return segs;
  }
  // the store path whose flat file is this url ('assets/tabs__lab__x.json' -> 'lab/x.json'), or '' when no valid store path gives exactly that url
  // (the backup import takes an assets/tabs__*.json only when it is such a name: never the index, the record of placements or anything made up)
  function pathOf(url) {
    const m = /^assets\/tabs__(.+?)(\.raw\.json)?$/.exec(String(url || '')); if (!m || url.length > 200) return '';
    const p = m[1].split('__').join('/');
    try { const w = where(p); return !w.direct && (w.flat || w.url) === url ? p : ''; } catch (e) { return ''; }   // (step 5: w.flat, the old flat name, when the file now lies at its own path)
  }
  // where a final path is kept tonight: data/<name>.csv and assets/<name>.<type the server takes> at their own path (the real files);
  // everything else as one flat file in assets/: tabs__ + the parts joined by __ (+ .raw.json when its type is none the server takes)
  function where(p) {
    const segs = checkPath(p);
    if (segs[0] === 'data' && segs.length === 2 && DS_NAME.test(segs[1])) return { url: p, direct: 'dataset' };
    if (segs[0] === 'assets' && SRV_EXT.test(p)) return { url: p, direct: 'asset' };
    const flat = MAP_PREFIX + segs.join('__') + (SRV_EXT.test(p) ? '' : '.raw.json');
    if (srvTabs && finalOk(p) && !stuck.has(p)) return { url: p, direct: '', flat, path: p };   // (step 5) at its own path, where the server keeps it
    if (flat.length > 200) throw new Error('store: the path is too long (' + p + ')');
    return { url: flat, direct: '' };
  }
  /* ---------- (step 5) the servers keep these files at their final paths ----------
     A server that says so (api/storage: tabFiles) takes lab/, tables/, documents/ and data/'s extra files at their own paths: SRV_TAB is its rule
     (serve.py TAB_RE, serve.ps1 $tabRe, silicodraw-web.js TAB_RE on the website; keep the four the same: dev/tabs-tools/rule-copies.py). Before the first call of a page the store asks the server once; with one that
     says so, it moves the files it kept flat before (assets/tabs__*) to their final paths, once (moveOnce). An older server keeps the flat names. */
  const T_SEG = '(?![A-Za-z0-9.\\-]*\\.(?:json|txt|png|jpg|jpeg|gif|webp|svg|pdf|csv|kept)/)[A-Za-z0-9](?:[A-Za-z0-9.\\-]*[A-Za-z0-9\\-])?', T_NAME = '[A-Za-z0-9][A-Za-z0-9.\\-]*';
  const SRV_TAB = new RegExp('^(?!.*\\.\\.)(?:lab/(?:' + T_SEG + '/){0,2}' + T_NAME + '\\.(?:json|txt|png|jpg|jpeg|gif|webp)|lab/trash/' + T_SEG + '/' + T_NAME + '\\.(?:svg|pdf|csv|kept)' +
    '|tables/' + T_NAME + '\\.json|documents/(?:' + T_SEG + '/)?' + T_NAME + '\\.json|data/' + T_NAME + '\\.(?:analysis\\.json|labels\\.json|test\\.json|test-[0-9]{1,6}\\.json|import-[0-9]{1,6}\\.kept))$');
  const WIN_DEV = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i;
  const finalOk = p => typeof p === 'string' && p.length <= 200 && SRV_TAB.test(p) && p.split('/').every(s => s.length <= 80 && !WIN_DEV.test(s));
  let srvTabs = false, readyP = null;   // srvTabs: this page's server keeps the final paths
  const stuck = new Set();   // final paths whose file is still at its flat name this page (its move failed, or the server refused the final path)
  const sameBytes = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  function unflat(u) {   // assets/tabs__lab__x.json -> lab/x.json; null for a name where() never gives
    let s = u.slice(MAP_PREFIX.length); if (/\.raw\.json$/.test(s)) s = s.slice(0, -9);
    const p = s.split('__').join('/');
    try { const segs = checkPath(p); if ((segs[0] === 'data' && segs.length === 2 && DS_NAME.test(segs[1])) || (segs[0] === 'assets' && SRV_EXT.test(p))) return null; return MAP_PREFIX + segs.join('__') + (SRV_EXT.test(p) ? '' : '.raw.json') === u ? p : null; } catch (e) { return null; }
  }
  async function listTabs() { const r = await fetch('api/files?scope=tabs&t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('store: the list of files failed (' + r.status + ')'); const j = await r.json(); return Array.isArray(j) ? j.filter(e => e && typeof e.name === 'string') : []; }
  // a write at w.url; a final path the server does not take (404, 405: a server of before, or one whose rule differs) goes to its flat name instead, never lost
  async function put(w, body) {
    const r = await send(w.url, body); if (r.ok) return;
    if (r.status === 507) throw fullErr();
    if (w.flat && (r.status === 404 || r.status === 405)) { stuck.add(w.path); console.warn('SiliCoDraw tabs: the server did not take ' + w.url + ' (' + r.status + '); kept as ' + w.flat); return post(w.flat, body); }
    throw new Error('store: the server did not keep ' + w.url + ' (' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 120) + ')');
  }
  // a file of the store gone: deleted at the server where it can (the final paths, the old flat names), else emptied as before (an older server; the user's own assets/ files)
  async function drop(url) {
    if (srvTabs && (finalOk(url) || (url.startsWith(MAP_PREFIX) && url.toLowerCase() !== INDEX && url.toLowerCase() !== LINKS_NAME))) {
      const r = await fetch('api/delete?scope=tabs&file=' + encodeURIComponent(url), { method: 'POST' });
      if (r.ok) return;
      if (r.status !== 409) throw new Error('store: the server did not delete ' + url + ' (' + r.status + ')');
      const t = await getRaw(url); if (!t || !(await t.arrayBuffer()).byteLength) return;   // (409: nothing there)
    }
    await post(url, '');
  }
  async function keepBoth(p, b) {   // the flat file's bytes beside a different file at p: p with -old-<n> before its first dot (lab/x.plan.json -> lab/x-old-1.plan.json)
    const segs = p.split('/'), last = segs.pop(), i = last.indexOf('.');
    for (let n = 1; n < 100; n++) {
      const c = segs.concat(last.slice(0, i) + '-old-' + n + last.slice(i)).join('/');
      checkPath(c); if (!finalOk(c)) throw new Error('no free name beside ' + p);
      const t = await getRaw(c);
      if (t) { if (sameBytes(new Uint8Array(await t.arrayBuffer()), b)) return c; continue; }   // (kept already by a move that was cut off)
      await post(c, b); const back = await getRaw(c); if (!back || !sameBytes(new Uint8Array(await back.arrayBuffer()), b)) throw new Error('the copy ' + c + ' reads back different');
      return c;
    }
    throw new Error('no free name beside ' + p);
  }
  // the one-time move, safe to cut off and to run again: each flat file is written at its final path and read back, and only then is the flat name
  // deleted; a file already at the final path is never written over (the same bytes: only the old name goes; other bytes: both kept, and said)
  async function moveOnce() {
    let L; try { L = await listTabs(); } catch (e) { console.warn('SiliCoDraw tabs: the one-time move of the store\'s files did not start: ' + e.message); return; }
    const res = { moved: [], same: [], both: [], emptied: [], failed: [], stay: [] }, kept = [];
    for (const e of L) {
      if (!e.name.startsWith(MAP_PREFIX) || e.name.toLowerCase() === INDEX || e.name.toLowerCase() === LINKS_NAME) continue;   // (the index and the record of placements stay where they are)
      const p = unflat(e.name);
      if (!p || !finalOk(p)) { res.stay.push(e.name); continue; }   // no name of the store's, or a type the servers keep only flat (assets/<name>.txt): stays where it is
      let there = false;
      try {
        const r = await getRaw(e.name); if (!r) continue;   // gone meanwhile (another window moved it)
        const b = new Uint8Array(await r.arrayBuffer());
        if (!b.length) res.emptied.push(p);   // emptied before (to the store's trash, or for good): nothing to move
        else {
          const t = await getRaw(p);
          if (!t) { await post(p, b); const back = await getRaw(p); if (!back || !sameBytes(new Uint8Array(await back.arrayBuffer()), b)) throw new Error('it reads back different at ' + p); there = true; res.moved.push(p); }
          else if (sameBytes(new Uint8Array(await t.arrayBuffer()), b)) { there = true; res.same.push(p); }   // moved before, only the old name was left
          else { there = true; const c = await keepBoth(p, b); kept.push([c, b.length]); res.both.push({ path: p, copy: c }); }
        }
        await drop(e.name);
      } catch (err) { if (!there) stuck.add(p); res.failed.push({ path: p, from: e.name, why: String((err && err.message) || err) }); }
    }
    if (kept.length) await ixChange(ix => { for (const [c, n] of kept) if (!c.startsWith('lab/trash/') && !ix.files[c]) ix.files[c] = { size: n, at: new Date().toISOString(), by: 'store-move' }; }, ix => kept.every(([c]) => c.startsWith('lab/trash/') || !!ix.files[c]));
    say('store-move', '', res);
    const n = res.moved.length + res.same.length + res.both.length + res.emptied.length;
    if (n || res.failed.length) console.info('SiliCoDraw tabs: the store\'s files moved to their own folders', res);
    const msg = (res.moved.length ? 'Moved ' + res.moved.length + ' file' + (res.moved.length > 1 ? 's' : '') + ' of the Home tabs to their own folders (lab/, tables/, documents/, data/).' : '') +
      (res.both.length ? ' Kept both of ' + res.both.map(x => x.path + ' (the older one is ' + x.copy + ')').join(', ') + '.' : '') +
      (res.failed.length ? ' Not moved, still at the old name: ' + res.failed.map(x => x.path + ' (' + x.why + ')').join(', ') + '.' : '');
    if (msg) try { toast(msg.trim()); } catch (x) { /* no toast in this page */ }
  }
  function ready() {   // before the store's first call of a page: what the server takes, then the one-time move
    if (readyP) return readyP;
    if (!serverOk()) return Promise.resolve();
    return (readyP = (async () => {
      let j = null;
      try { const r = await fetch('api/storage?brief=1&t=' + Date.now(), { cache: 'no-store' }); j = r.ok ? await r.json() : null; } catch (e) { readyP = null; return; }   // (asked again at the next call; meanwhile the flat names)
      srvTabs = !!(j && j.tabFiles >= 1);
      if (srvTabs) try { await serial(moveOnce); } catch (e) { console.warn('SiliCoDraw tabs: the one-time move of the store\'s files stopped: ' + e.message); }   // (never stops the store: what did not move is read at its old name)
    })());
  }
  // (item 40 phase 2) on the website the storage script answers the server's calls in the page (silicodraw-web.js, this browser's database)
  const webStore = () => ON_WEB && !!(window.SiliCoDrawWeb && window.SiliCoDrawWeb.storage && window.SiliCoDrawWeb.tabFiles);
  const serverOk = () => typeof FILE_SYNC !== 'undefined' && FILE_SYNC && (!ON_WEB || webStore());
  const need = () => { if (!serverOk()) throw new Error(ON_WEB ? 'The website version cannot keep these files yet (first version: desktop only).' : 'These files need SiliCoDraw\'s server (start SiliCoDraw, then open this page from it).'); };
  // a write the place has no room for (the website's storage answers 507): said once in plain words, and the tab's own message carries them
  let fullSaid = 0;
  const FULL = 'This browser has no room left for SiliCoDraw\'s files, so this change is not saved. Save a copy of everything with Save all figures to a folder… in the File menu, then delete some files here; on Chrome or Edge you can also keep them in a folder on this computer (Where figures are kept…).';
  function fullErr() { if (Date.now() - fullSaid > 30000) { fullSaid = Date.now(); try { toast(FULL); } catch (e) { /* no toast in this page */ } } return new Error(FULL); }
  let queue = Promise.resolve();   // one write after the other in this page (the index is read, changed and written back)
  const serial = fn => (queue = queue.then(fn, fn));
  async function getRaw(url) { const r = await fetch(url + '?t=' + Date.now(), { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw new Error('store: reading ' + url + ' failed (' + r.status + ')'); return r; }
  async function readIndex() { const r = await getRaw(INDEX); let j = null, t = ''; if (r) try { t = await r.text(); j = JSON.parse(t); } catch (e) { j = null; } if (!j || typeof j !== 'object' || !j.files || typeof j.files !== 'object') { if (t.trim()) await ixKeep(t); j = { v: 1, files: {}, trash: [] }; } if (!Array.isArray(j.trash)) j.trash = []; return j; }
  // (round corrupt, 2026-12-09) the store's own list (assets/tabs__index.json) could not be read: a new one is started at the next write, as before, but the text it had
  // (every file's line and every trash entry) is kept first in lab/trash/, once per text, and a lasting note names where. The kept copies it listed stay in lab/trash/
  const ixKept = new Set();
  async function ixKeep(t) {
    const h = hashOf(t); if (ixKept.has(h)) return; ixKept.add(h);
    const keep = 'lab/trash/' + new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '') + '-' + randomSeed().slice(0, 6) + '/assets--tabs-index.json';
    try { await put(where(keep), t); } catch (e) { console.warn('SiliCoDraw tabs: the store\'s list of files could not be read, and its text could not be kept either', e); return; }
    const msg = 'The Home tabs\' list of files (assets/tabs__index.json) could not be read (' + (jsonCut(t) ? 'it is cut off' : 'it is not valid JSON') + '), so a new list was started. Its text is kept as ' + keep + ' in your figures folder: the files themselves are not touched, but the trash may look empty until it is mended.';
    console.warn('SiliCoDraw tabs: ' + msg); say('store-index-unreadable', '', { kept: keep }); try { catchUp(msg); } catch (x) { /* no note in this page */ }
  }
  // keepalive for small bodies (assembly fix): a save started while the page closes (pagehide, beforeunload) can still finish. The browser
  // allows about 64 KB of keepalive bodies in flight; when it refuses (a TypeError before anything is sent), the write goes again without it.
  // (on the website the write says it is the store's: its storage script keeps a picture in assets/ only then, never the editor's own)
  const WEB_HDR = ON_WEB ? { headers: { 'X-SiliCoDraw-Store': 'tabs' } } : {};
  async function send(url, body) { if (sizeOf(body) < 48000) { try { return await fetch(url, Object.assign({ method: 'POST', body, keepalive: true }, WEB_HDR)); } catch (e) { /* refused: again, plainly */ } } return fetch(url, Object.assign({ method: 'POST', body }, WEB_HDR)); }
  async function post(url, body) { const r = await send(url, body); if (r.status === 507) throw fullErr(); if (!r.ok) throw new Error('store: the server did not keep ' + url + ' (' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 120) + ')'); }
  // the index changed by fn, then read back: when another window wrote it at the same moment and this change is not in it, it is made again on
  // what that window wrote (at most 3 times; requests notebook 7). Two windows can still race, but a lost line now needs three losses in a row.
  async function ixChange(fn, holds) { for (let i = 0; i < 3; i++) { const ix = await readIndex(); fn(ix); await post(INDEX, JSON.stringify(ix, null, 1)); if (holds(await readIndex())) return; await new Promise(r => setTimeout(r, 40 + 80 * i)); } console.warn('SiliCoDraw tabs: the store index was changed by another window at the same moment; the file is written, its index line may be missing'); }
  function followsOf(list) {   // a clean list of store paths (at most 200, each one the store keeps), or []
    if (!Array.isArray(list)) return [];
    const out = []; for (const x of list.slice(0, 400)) { if (typeof x !== 'string' || x.length > 200 || out.includes(x)) continue; try { where(x); } catch (e) { continue; } out.push(x); if (out.length >= 200) break; }
    return out;
  }
  // (bug round xsave) what this page last read or wrote at each store path: a short hash of the text ('' = nothing there). A write over a
  // version this page never saw (another window wrote it and this one did not take it in, another program or the linked folder changed it)
  // still goes through, so nobody is locked out, but the version it replaces is kept first in the store's trash and a lasting note says so,
  // with a button that puts it back as a copy beside the file. Text files only, and only while the page is shown: a page that is closing
  // writes at once (its keepalive write cannot wait for a read). read(p, {peek: true}) looks without taking the text in (no record).
  const pageSaw = new Map();
  const hashOf = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return s.length + ':' + (h >>> 0).toString(36); };
  let leaving = 0;
  addEventListener('beforeunload', () => { leaving = Date.now(); }, true); addEventListener('pagehide', () => { leaving = Date.now(); }, true);
  const goingAway = () => document.visibilityState === 'hidden' || Date.now() - leaving < 5000;
  /* (round corrupt, 2026-12-09) the same read before a text write to a .json file, for every tab (also the user's files in assets/, which keepOther
     leaves out, and files this page never read): (1) a file there that is not JSON (cut off by a sync or a save that did not finish, broken by a
     hand edit) is never written over unkept: its text goes to the store's trash first (why 'unreadable') and the lasting note says so, with Put it
     back as a copy. (2) A JSON file whose own format number (format, version or v at its top) is higher than the one this write carries was made by
     a newer SiliCoDraw: the write is refused with a plain sentence (the tab's own "Not saved" says it, and a lasting note once per file), so it is
     never downgraded unseen; the file stays as it is and can be read. Only while the page is shown (a closing page writes at once). */
  const FMT_KEYS = ['format', 'version', 'v'];
  const fmtOf = j => { const o = {}; if (j && typeof j === 'object' && !Array.isArray(j)) for (const k of FMT_KEYS) if (typeof j[k] === 'number' && isFinite(j[k])) o[k] = j[k]; return o; };
  function jsonCut(t) { let d = 0, q = false, e = false; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); if (q) { if (e) e = false; else if (c === 92) e = true; else if (c === 34) q = false; continue; } if (c === 34) q = true; else if (c === 123 || c === 91) d++; else if (c === 125 || c === 93) d--; } return q || d > 0; }
  const newerSaid = new Set();
  function newerErr(p, k, was, now) {
    const name = p.split('/').pop(), msg = '“' + name + '” was made by a newer SiliCoDraw (its ' + k + ' is ' + was + '; this version writes ' + now + '), so this version does not write over it. Update SiliCoDraw to change it here; the file is left as it is.';
    if (!newerSaid.has(p)) { newerSaid.add(p); console.warn('SiliCoDraw tabs: ' + msg); say('store-newer', '', { path: p, was, now }); try { catchUp(msg); } catch (x) { /* no note in this page */ } }
    return new Error(msg);
  }
  async function keepTrash(p, bytes, why) {   // the bytes now at p, kept in the store's trash -> its trash entry
    const id = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '') + '-' + randomSeed().slice(0, 6), keep = 'lab/trash/' + id + '/' + p.split('/').join('--');
    await put(where(keep), bytes);
    const entry = { id, path: p, at: new Date().toISOString(), size: bytes.length, kept: keep, by: 'store', why };
    await ixChange(x => { if (!x.trash.some(t => t && t.id === id)) x.trash.push(entry); }, x => x.trash.some(t => t && t.id === id));
    return entry;
  }
  async function keepOther(p, w, body) {   // -> the trash entry of the version this write replaces when this page never saw it (or could not read it), else null; throws for a newer file
    const json = /\.json$/i.test(p) && typeof body === 'string', xs = !w.direct && pageSaw.has(p);
    if (!json && !xs) return null;
    const r = await getRaw(w.url).catch(() => null); if (!r) return null;
    const bytes = new Uint8Array(await r.arrayBuffer()); if (!bytes.length) return null;
    const text = new TextDecoder().decode(bytes);
    if (json && text.trim()) {
      let cur, ok = true; try { cur = JSON.parse(text); } catch (e) { ok = false; }
      if (!ok) { const e = await keepTrash(p, bytes, 'unreadable'); e.cut = jsonCut(text); return e; }
      const was = fmtOf(cur); let nb = null; try { nb = fmtOf(JSON.parse(body)); } catch (e) { nb = {}; }
      for (const k of FMT_KEYS) if (k in was && k in nb && was[k] > nb[k]) throw newerErr(p, k, was[k], nb[k]);
    }
    if (!xs) return null;
    const h = hashOf(text);
    if (h === pageSaw.get(p) || h === hashOf(body)) return null;
    const id = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '') + '-' + randomSeed().slice(0, 6), keep = 'lab/trash/' + id + '/' + p.split('/').join('--');
    await put(where(keep), bytes);
    const entry = { id, path: p, at: new Date().toISOString(), size: bytes.length, kept: keep, by: 'store', why: 'overwritten' };
    await ixChange(x => { if (!x.trash.some(t => t && t.id === id)) x.trash.push(entry); }, x => x.trash.some(t => t && t.id === id));
    return entry;
  }
  function toldOther(e) {   // the lasting note of keepOther (the loader's catch-up note: it stays, and its button puts the other version back as a copy)
    if (e.why === 'unreadable') {   // (round corrupt) a file that could not be read was written over: its text is in the trash
      console.warn('SiliCoDraw tabs: ' + e.path + ' could not be read and was written over; its text is kept at ' + e.kept);
      say('store-kept-unreadable', '', { path: e.path, kept: e.kept, id: e.id });
      const m = '“' + e.path.split('/').pop() + '” could not be read (' + (e.cut ? 'it is cut off: it ends in the middle' : 'it is not valid JSON') + '), so its text was kept in the trash before this window saved over it.';
      try { catchUp(m, 'Put it back as a copy', async () => { try { const q = await store.restore(e.id, { by: 'store' }); toast('The text that could not be read is back, as ' + q + ' (open it in a text editor to mend it)'); } catch (er) { toast('Not put back: ' + er.message); } }); } catch (x) { /* no note in this page */ }
      return;
    }
    console.warn('SiliCoDraw tabs: ' + e.path + ' was written over a version this window had not read; that version is kept at ' + e.kept);
    say('store-kept-other', '', { path: e.path, kept: e.kept, id: e.id });
    const msg = '“' + e.path.split('/').pop() + '” had been changed in another window or by another program since this window read it. This window’s version is saved; the other version is kept in the trash.';
    try { catchUp(msg, 'Put it back as a copy', async () => { try { const q = await store.restore(e.id, { by: 'store' }); toast('The other version is back, as ' + q); } catch (er) { toast('Not put back: ' + er.message); } }); } catch (x) { /* no note in this page */ }
  }
  const bodyOf = d => typeof d === 'string' || d instanceof Blob || d instanceof ArrayBuffer || ArrayBuffer.isView(d) ? d : JSON.stringify(d, null, 1);
  const sizeOf = b => typeof b === 'string' ? new TextEncoder().encode(b).length : b instanceof Blob ? b.size : b.byteLength;
  const store = {
    where: p => where(p).url,   // where the file lies tonight (for messages and the checks)
    async read(p, opt) {
      need(); const w = where(p), as = (opt && opt.as) || 'text', r = await getRaw(w.url), mark = !w.direct && !(opt && opt.peek);
      if (!r) { if (mark) pageSaw.set(p, ''); return null; }
      if (as === 'blob') { const b = await r.blob(); return b.size || w.direct ? b : null; }
      if (as === 'bytes') { const u = new Uint8Array(await r.arrayBuffer()); return u.length || w.direct ? u : null; }
      const t = await r.text();
      if (mark) pageSaw.set(p, t.length ? hashOf(t) : '');   // (bug round xsave) the version this page has seen
      if (!t.length && !w.direct) return null;   // emptied = moved to the trash
      return as === 'json' ? JSON.parse(t) : t;
    },
    write(p, data, opt) {
      return serial(async () => {
        need(); const w = where(p), body = bodyOf(data);
        if (w.direct === 'dataset') {   // a real data set: new values only by a new import (opt.replace says it is one)
          const L = (typeof dsList === 'function' && await dsList()) || [];
          if (L.some(x => x.name.toLowerCase() === p.slice(5).toLowerCase()) && !(opt && opt.replace)) throw new Error('store: ' + p + ' is a data set already; its values change only by a new import (write it with {replace: true}, or choose a free name with api.editor.data.dsFree)');
        }
        let other = null;
        if (w.direct !== 'dataset' && typeof body === 'string' && !goingAway()) other = await keepOther(p, w, body);   // (bug round xsave) a version this page never saw is kept first; (round corrupt) so is a .json file that is not JSON, and a newer one is refused
        if (w.direct === 'dataset' && typeof body === 'string' && typeof dsWrite === 'function') await dsWrite(p.slice(5), body);   // the editor's own write (it also notes the new version for the plots made from it)
        else await put(w, body);
        if (!w.direct && typeof body === 'string') pageSaw.set(p, hashOf(body));
        if (other) toldOther(other);
        const line = { size: sizeOf(body), at: new Date().toISOString(), by: (opt && opt.by) || '' }, fl = followsOf(opt && opt.follows); if (fl.length) line.follows = fl;
        await ixChange(ix => { ix.files[p] = line; }, ix => !!ix.files[p] && ix.files[p].at === line.at);
        bus.emit('file:changed', { path: p, kind: 'write', by: (opt && opt.by) || '' });
        return { path: p, url: w.url };
      });
    },
    async list(prefix) {
      need(); prefix = String(prefix || '');
      const ix = await readIndex();
      let out = Object.keys(ix.files).filter(k => k.startsWith(prefix)).map(k => Object.assign({ path: k }, ix.files[k]));
      if (srvTabs) {   // (step 5) what is on disk, from the server's list (also a file another program wrote), with the index's by and at; the user's own assets/ files from the index
        const seen = new Set(); out = [];
        for (const e of await listTabs()) {
          let k = e.name;
          if (k.startsWith(MAP_PREFIX)) { k = unflat(k); if (!k || !e.size) continue; try { if (where(k).url !== e.name) continue; } catch (x) { continue; } }   // a flat name only where the store keeps it (a move that failed, a type kept flat)
          if (k.startsWith('lab/trash/') || !k.startsWith(prefix) || seen.has(k)) continue;
          seen.add(k); const l = ix.files[k] || {};
          const o = { path: k, size: e.size, at: l.at || String(e.modified || '').replace(' ', 'T'), by: l.by || '' }, fl = followsOf(l.follows); if (fl.length) o.follows = fl;   // (review A5: what the file follows, for the tab that decides)
          out.push(o);
        }
        for (const k of Object.keys(ix.files)) { let d = ''; try { d = where(k).direct; } catch (x) { d = ''; } if (d && !seen.has(k) && k.startsWith(prefix)) out.push(Object.assign({ path: k }, ix.files[k])); }
      }
      if ('data/'.startsWith(prefix) || prefix.startsWith('data/')) for (const d of ((typeof dsList === 'function' && await dsList()) || [])) { const k = 'data/' + d.name; if (k.startsWith(prefix) && !ix.files[k]) out.push({ path: k, size: d.size, at: d.modified || '', dataset: true }); }
      return out.sort((a, b) => a.path < b.path ? -1 : 1);
    },
    remove(p, opt) {   // to the store's trash: the content is copied there, the file emptied (data sets: deleted with the editor's own dsDelete after the copy)
      return serial(async () => {
        need(); const w = where(p), r = await getRaw(w.url);
        if (!r) return false;
        const bytes = new Uint8Array(await r.arrayBuffer()), ix = await readIndex(), seen = ix.files[p] ? ix.files[p].at : null;
        if (!w.direct && !bytes.length && !ix.files[p]) return false;   // already in the trash
        const id = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '') + '-' + randomSeed().slice(0, 6), keep = 'lab/trash/' + id + '/' + p.split('/').join('--');
        await put(where(keep), bytes);
        if (w.direct === 'dataset') { if (!(await dsDelete(p.slice(5)))) throw new Error('store: the data set could not be deleted'); } else { await drop(w.url); pageSaw.set(p, ''); }
        const entry = { id, path: p, at: new Date().toISOString(), size: bytes.length, kept: keep, by: (opt && opt.by) || '' };
        // (read back and merged, as write does: a line another window wrote meanwhile stays; this file's line goes only if it is still the one seen)
        await ixChange(x => { if (!x.files[p] || x.files[p].at === seen) delete x.files[p]; if (!x.trash.some(t => t.id === id)) x.trash.push(entry); }, x => x.trash.some(t => t.id === id) && !(x.files[p] && x.files[p].at === seen && seen !== null));
        bus.emit('file:changed', { path: p, kind: 'delete', by: (opt && opt.by) || '' });
        return { id, kept: keep };
      });
    },
    move(from, to, opt) {   // a rename or move of a tab's file (requests documents 4): the bytes go to the new path, the old one is emptied, no trash entry
      return serial(async () => {
        need(); const wf = where(from), wt = where(to);
        if (wf.direct === 'dataset' || wt.direct === 'dataset') throw new Error('store: a data set is renamed in Home → Data, not here');
        if (from === to) return { path: to, url: wt.url };
        const r = await getRaw(wf.url); if (!r) throw new Error('store: nothing at ' + from);
        const bytes = new Uint8Array(await r.arrayBuffer()), ix = await readIndex();
        if (!wf.direct && !bytes.length) throw new Error('store: nothing at ' + from + ' (it is in the trash)');
        if (!(opt && opt.replace)) { const t = await getRaw(wt.url); if (ix.files[to] || (t && (await t.arrayBuffer()).byteLength)) throw new Error('store: ' + to + ' exists already (move it with {replace: true} to write over it)'); }
        await put(wt, bytes); await drop(wf.url);
        pageSaw.set(from, ''); pageSaw.set(to, hashOf(new TextDecoder().decode(bytes)));   // (bug round xsave)
        const e = ix.files[from] || {}, seen = ix.files[from] ? ix.files[from].at : null, line = { size: bytes.length, at: new Date().toISOString(), by: (opt && opt.by) || e.by || '' }; if (followsOf(e.follows).length) line.follows = followsOf(e.follows);
        await ixChange(x => { if (!x.files[from] || x.files[from].at === seen) delete x.files[from]; x.files[to] = line; }, x => !!x.files[to] && x.files[to].at === line.at && !(seen !== null && x.files[from] && x.files[from].at === seen));
        bus.emit('file:changed', { path: from, kind: 'move', to, by: (opt && opt.by) || '' });
        bus.emit('file:changed', { path: to, kind: 'write', from, by: (opt && opt.by) || '' });
        return { path: to, url: wt.url };
      });
    },
    // for good, after the part asked the person (requests labtools 3, notebook 2). x = a path (the live file: no trash copy is kept) or a
    // trash id (that kept copy). Without a server delete for assets/ (step 5 of the ground work) the file is emptied, never removed: its
    // name stays in assets/ with no content. A data set is deleted with the editor's own dsDelete. The index line goes first (read back and
    // merged), then the bytes: no other window finds a line for a file that is already emptied (a trash entry it could restore as nothing)
    purge(x, opt) { return serial(() => purgeNow(x, opt)); },
    async emptyTrash(prefix, opt) {   // every trash entry whose path starts with prefix ('' = all of them), for good -> the number emptied (one index write)
      return serial(async () => {
        need(); prefix = String(prefix || '');
        const E = (await readIndex()).trash.filter(t => t && typeof t.path === 'string' && t.path.startsWith(prefix) && typeof t.id === 'string'), ids = new Set(E.map(t => t.id));
        if (!E.length) return 0;
        await ixChange(ix => { ix.trash = ix.trash.filter(t => !ids.has(t && t.id)); }, ix => !ix.trash.some(t => ids.has(t && t.id)));
        let n = 0;
        for (const e of E) { try { await drop(where(e.kept).url); n++; } catch (er) { console.warn('SiliCoDraw tabs: a kept copy was not emptied', er); } bus.emit('file:changed', { path: e.path, kind: 'purge', trash: e.id, by: (opt && opt.by) || '' }); }
        return n;
      });
    },
    async trash() { need(); return (await readIndex()).trash.slice(); },
    // what a tab's file follows (usability round 2026-11-27, onFile): the store paths its content is drawn from (a data set, a sheet). Kept on the
    // file's index line (write's opt.follows sets it too); only for a file the index has, last written by that same tab. -> true when kept
    follow(p, list, opt) {
      return serial(async () => {
        need(); where(p); const L = followsOf(list), by = (opt && opt.by) || '', ix = await readIndex(), cur = ix.files[p], same = x => JSON.stringify(followsOf(x && x.follows)) === JSON.stringify(L);
        if (!cur || cur.by !== by) return false;
        if (same(cur)) return true;
        await ixChange(x => { const c = x.files[p]; if (!c || c.by !== by) return; if (L.length) c.follows = L; else delete c.follows; }, x => !x.files[p] || x.files[p].by !== by || same(x.files[p]));
        return true;
      });
    },
    // back from the trash. The entry's path is checked as every store path is (an index can be edited by hand or come from a backup), and the
    // file there is never written over: when that path holds something again, the kept copy comes back under a free name (name-2.json, ...);
    // a data set or one of the user's own assets/ files that exists again is refused with a message. -> the path it was restored to
    restore(id, opt) {
      return serial(async () => {
        need(); const ix = await readIndex(), e = ix.trash.find(x => x && x.id === id);
        if (!e) throw new Error('store: nothing with that id in the trash');
        let p = e.path, w; try { w = where(p); } catch (er) { throw new Error('store: that trash entry names a path the store does not keep (' + String(p).slice(0, 80) + '); it is not restored'); }
        let kw; try { kw = where(e.kept); } catch (er) { kw = null; }
        if (!kw || !/^lab\/trash\//.test(e.kept)) throw new Error('store: that trash entry\'s kept copy is not in the store\'s trash; it is not restored');
        const r = await getRaw(kw.url); if (!r) throw new Error('store: the kept copy is missing');
        const bytes = new Uint8Array(await r.arrayBuffer());
        if (!bytes.length) throw new Error('store: the kept copy is empty (emptied for good)');
        const taken = async (q, wq) => { if (ix.files[q]) return true; const t = await getRaw(wq.url); return !!t && (await t.arrayBuffer()).byteLength > 0; };
        if (w.direct === 'dataset') { const L = (await dsList()) || []; if (L.some(x => x.name.toLowerCase() === p.slice(5).toLowerCase())) throw new Error('store: a data set of that name exists again: ' + p); }
        else if (await taken(p, w)) {
          if (w.direct && !(e.by === 'store' && e.why === 'unreadable')) throw new Error('store: ' + p + ' exists again; the kept copy is not written over it');   // (round corrupt) a kept text that could not be read comes back beside it, under a free name
          // (bug round xsave) the number goes before a two-part ending too (x.plan.json -> x-2.plan.json, not x.plan-2.json), so the tab that
          // lists that kind of file still finds the copy
          const m = /^(.*?)((?:\.[A-Za-z]+(?:-\d+)?)?\.[A-Za-z0-9]+)?$/.exec(p); let q = '', wq = null;
          for (let i = 2; i < 100 && !q; i++) { const c = m[1] + '-' + i + (m[2] || ''); try { const wc = where(c); if (!(await taken(c, wc))) { q = c; wq = wc; } } catch (er) { break; } }
          if (!q) throw new Error('store: ' + p + ' exists again and no free name was found; not restored');
          p = q; w = wq;
        }
        await put(w, bytes); if (!w.direct) pageSaw.set(p, hashOf(new TextDecoder().decode(bytes)));
        const line = { size: bytes.length, at: new Date().toISOString(), by: (opt && opt.by) || '' };
        await ixChange(x => { x.files[p] = line; x.trash = x.trash.filter(t => !(t && t.id === id)); }, x => !!x.files[p] && x.files[p].at === line.at && !x.trash.some(t => t && t.id === id));
        await drop(kw.url);   // (the kept copy goes: deleted where the server can, else emptied)
        bus.emit('file:changed', { path: p, kind: 'restore', by: (opt && opt.by) || '' });
        return p;
      });
    },
    pathOf
  };
  async function purgeNow(x, opt) {
    need(); const ix = await readIndex();
    if (typeof x === 'string' && !x.includes('/')) {
      const e = ix.trash.find(t => t && t.id === x); if (!e) return false;
      await ixChange(i2 => { i2.trash = i2.trash.filter(t => !(t && t.id === x)); }, i2 => !i2.trash.some(t => t && t.id === x));
      try { await drop(where(e.kept).url); } catch (er) { console.warn('SiliCoDraw tabs: a kept copy was not emptied', er); }
      bus.emit('file:changed', { path: e.path, kind: 'purge', trash: x, by: (opt && opt.by) || '' });
      return { id: x, path: e.path };
    }
    const w = where(x), r = await getRaw(w.url); if (!r) return false;
    if (w.direct === 'asset') throw new Error('store: ' + x + ' is one of your own files in assets/; it is not deleted from here');
    if (!w.direct && !(await r.arrayBuffer()).byteLength && !ix.files[x]) return false;
    const seen = ix.files[x] ? ix.files[x].at : null;
    await ixChange(i2 => { if (!i2.files[x] || i2.files[x].at === seen) delete i2.files[x]; }, i2 => !(seen !== null && i2.files[x] && i2.files[x].at === seen));
    if (w.direct === 'dataset') { if (!(await dsDelete(x.slice(5)))) throw new Error('store: the data set could not be deleted'); }
    else await drop(w.url);
    bus.emit('file:changed', { path: x, kind: 'purge', by: (opt && opt.by) || '' });
    return { path: x };
  }
  // (step 5) every call waits for the page's first look at the server and the one-time move (ready); the calls themselves are unchanged
  for (const k of ['read', 'write', 'list', 'remove', 'move', 'purge', 'emptyTrash', 'trash', 'restore']) { const f = store[k]; store[k] = function () { const a = arguments; return ready().then(() => f.apply(store, a)); }; }
  store.ready = () => ready();   // (for the editor's backup: where() gives the final paths once this has resolved)
  // (item 40) an address to show a file of the store in the page (<img src>, a link to open it): the path itself on the desktop (its server is this
  // computer), on the website a blob: address made from the bytes kept in this browser, so no element ever asks the host for a store path.
  // -> Promise: the address, or null when there is no such file. A tab's addresses are let go when it unmounts, and one whose file changes at once.
  const URLS = new Map();   // owner (a tab's key, '' for SiliCoDrawTabs.store) -> Map(path -> blob: address)
  async function storeUrl(own, p) {
    await ready(); const w = where(p);
    if (!ON_WEB) return w.url;
    let m = URLS.get(own); if (!m) URLS.set(own, m = new Map());
    if (m.has(p)) return m.get(p);
    const b = await store.read(p, { as: 'blob' }); if (!b || !b.size) return null;
    if (m.has(p)) return m.get(p);
    const u = URL.createObjectURL(b); m.set(p, u); return u;
  }
  function urlsDrop(own, p) { for (const [o, m] of URLS) { if (own != null && o !== own) continue; for (const [q, u] of m) if (p == null || q === p) { try { URL.revokeObjectURL(u); } catch (e) { /* gone */ } m.delete(q); } } }
  store.url = p => storeUrl('', p);
  bus.on('file:changed', m => { if (m && typeof m.path === 'string') { urlsDrop(null, m.path); if (typeof m.to === 'string') urlsDrop(null, m.to); } });
  store.fromFlat = u => pathOf(String(u || ''));   // (step 5) assets/tabs__lab__x.json -> lab/x.json, '' for no name of the store's (the editor's import of an older backup)

  /* ---------- the editor's own functions, in one place, by their real names (a name missing from this build is listed in editor.missing) ---------- */
  const missing = [];
  const pick = (o, getters) => { for (const k of Object.keys(getters)) { try { const v = getters[k](); if (v === undefined) missing.push(k); else Object.defineProperty(o, k, { value: v, enumerable: true }); } catch (e) { missing.push(k); } } return o; };
  const live = (o, getters) => { for (const k of Object.keys(getters)) { try { getters[k](); Object.defineProperty(o, k, { get: getters[k], enumerable: true }); } catch (e) { missing.push(k); } } return o; };
  function saveAsIcon(name, svg, opt) {   // the steps of the editor's Save as icon (fuseSel), for a drawing that is no selection: My icons, assets/my-icons.json
    opt = opt || {};
    const nm = String(name || '').trim() || 'My icon', base = nm.toLowerCase().replace(/[^a-z0-9]+/g, '').replace(/\d+$/, '').slice(0, 60) || 'icon';
    const key = ICONS[base] || USER[base] || !iconKeyOk(base) ? nextIconKey(base) : base, clean = svgScrub(String(svg || '')), k = opt.colors || dominantColours(clean);
    const def = { n: nm, t: [nm.toLowerCase(), opt.tags || '', 'custom my icon'].filter(Boolean).join(' '), svg: clean, k, c: k, from: base };
    const v = iconRead(def, key, null, true); if (!v) throw new Error('This drawing cannot be kept as an icon');
    USER[key] = v; const saved = saveUserIcons(); registerIcon(key, v); refreshUserPalette();
    bus.emit('file:changed', { path: 'assets/my-icons.json', kind: 'write', by: opt.by || '' });
    return { key, saved };
  }
  const editor = { missing };
  editor.fig = window.fig;
  editor.data = pick({}, { dsList: () => dsList, dsRead: () => dsRead, dsWrite: () => dsWrite, dsDelete: () => dsDelete, dsFree: () => dsFree, dsName: () => dsName, dsUses: () => dsUses, dsAddFiles: () => dsAddFiles, dtReadFile: () => dtReadFile, dtSaid: () => dtSaid, DS_RE: () => DS_RE, DS_HASH: () => DS_HASH, dtParse: () => dtParse, dtDecode: () => dtDecode, dtTable: () => dtTable, dtTsv: () => dtTsv, dtCsv: () => dtCsv, dtSafe: () => dtSafe, dtMarkRows: () => dtMarkRows, dtMarkText: () => dtMarkText, dtAboutText: () => dtAboutText, dsLabGet: () => dsLabGet, dsLabPut: () => dsLabPut, dsLabRead: () => dsLabRead, dsLabJson: () => dsLabJson, dsLabPaths: () => dsLabPaths, dtGuess: () => dtGuess, dpRowsOf: () => dpRowsOf, xlsxRead: () => xlsxRead, DT_CAP: () => DT_CAP, figData: () => figData, figStats: () => figStats, hmData: () => hmData,
    dsShowTable: () => dsShowTable, dsAskDelete: () => dsAskDelete, dsPlotFrom: () => dsPlotFrom, dsCountSet: () => dsCountSet });   // (item 68) Home → Data's steps, for the workspace's list of data sets (the one Data entry)
  editor.stats = pick({}, { STATS: () => STATS, STATS_NOTE: () => STATS_NOTE });
  editor.refs = pick({}, { refParse: () => refParse, refClean: () => refClean, refSame: () => refSame, refKey: () => refKey, refLookup: () => refLookup, refsRis: () => refsRis, refsBib: () => refsBib, refsOf: () => refsOf, citeText: () => citeText, citeShort: () => citeShort, citeAY: () => citeAY, citeLetters: () => citeLetters, citeVanc: () => citeVanc, citeApa: () => citeApa, refForm: () => refForm, refServiceSay: () => refServiceSay, citeDefs: () => citeDefs, citeCopy: () => citeCopy, refUpdate: () => refUpdate, refSig: () => refSig });
  editor.icons = live(pick({ saveAsIcon }, { ICONS: () => ICONS, ICON_GROUPS: () => ICON_GROUPS, findIcon: () => findIcon, palRank: () => palRank, registerIcon: () => registerIcon, saveUserIcons: () => saveUserIcons, loadUserIcons: () => loadUserIcons, userAdd: () => userAdd, iconBody: () => iconBody, svgScrub: () => svgScrub, svgPicClean: () => svgPicClean, USER_FILE: () => USER_FILE, iconRead: () => iconRead, nextIconKey: () => nextIconKey, dominantColours: () => dominantColours, refreshUserPalette: () => refreshUserPalette }), { USER: () => USER });
  editor.figures = live(pick({}, { listFiles: () => listFiles, hmReadFig: () => hmReadFig, sceneSvg: () => sceneSvg, hmFit: () => hmFit, hmThumbPaint: () => hmThumbPaint, isFig: () => isFig, readStrictFig: () => readStrictFig, isDeck: () => isDeck, slidesOf: () => slidesOf, openFile: () => openFile, commit: () => commit, render: () => render, FILE: () => FILE }), { scene: () => scene, BASE: () => BASE });
  editor.zip = pick({}, { unzip: () => unzip, zipPack: () => zipPack, zipStore: () => zipStore, zipBlob: () => zipBlob, crc32: () => crc32 });
  editor.tex = pick({}, { typesetTex: () => typesetTex, loadMathJax: () => loadMathJax });
  editor.text = pick({}, { esc: () => esc, plainText: () => plainText, richRuns: () => richRuns, richRunsOf: () => richRunsOf });
  // (item 44) the unit control: box(input) returns the wrapper to place; normalize(text) for a unit read from a file; suggest(text) -> a proper spelling or null
  editor.units = pick({}, { box: () => unitField, normalize: () => unitNorm, suggest: () => unitSuggest });
  editor.ui = pick({}, { toast: () => toast, toastAct: () => toastAct, modal: () => modal, closeModal: () => closeModal, askText: () => askText, askYes: () => askYes, srSay: () => srSay, download: () => download });
  editor.pics = pick({}, { picSafe: () => picSafe, picKind: () => picKind, tiffDecode: () => tiffDecode });
  editor.env = pick({}, { WEB: () => WEB, FILE_SYNC: () => FILE_SYNC, sriOf: () => sriOf, fetchTxt: () => fetchTxt, FETCH_MS: () => FETCH_MS, homeShow: () => homeShow, homeGo: () => homeGo, homeClose: () => homeClose });
  // theme: the CSS variables on <html> (light and dark both set them); use var(--name) in styles, or theme.get('--accent')
  editor.theme = { names: ['--bg', '--panel', '--elev', '--btn', '--field', '--ink', '--ink-2', '--muted', '--faint', '--line', '--line-strong', '--hover', '--hover-2', '--accent', '--accent-soft', '--accent-line', '--on-accent', '--focus', '--note', '--note-card', '--note-card-line', '--note-btn-ink', '--ok', '--danger', '--danger-soft', '--danger-ink', '--r'],
    get: n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), dark: () => document.documentElement.classList.contains('dark') };

  /* ---------- shared UI pieces ---------- */
  /* (item 50, 2026-11-28) ONE notice at the top of every new tab: very experimental and untested, made available early for feedback,
     with a link to the public repository's issues page (opens outside the program; sends nothing by itself). The tab's own "Experimental: first
     version. Not here yet: …" line is its second line, in the same box (not two yellow boxes). It folds to one line, remembered per browser (a
     convenience only: localStorage, wrapped), and is never gone. */
  const ISSUES = 'https://github.com/Alex-D-C/SiliCoDraw/issues';
  const NOTICE_HEAD = 'Very experimental and untested.';
  const NOTICE_HEAD_OUT = 'Experimental.';   // (2026-12-10, the owner: "experimental instead of very experimental for the ones that have been released") a released tab's head
  const NOTICE_MORE = 'I am making these tabs available early to hear what needs to be improved and what you would like added. Please do not rely on them for important work yet.';
  const FOLD_KEY = 'fig.tabs.noticeFolded';
  // (round fumisc, digest question 11) on a phone the notice starts folded to its one line ("More" shows the rest): unfolded, Data's took about
  // 380 px before any content. A choice made with Fold or More is remembered and wins, on a phone too.
  const folded = () => { let v = null; try { v = localStorage.getItem(FOLD_KEY); } catch (e) { v = null; } return v === '1' || v !== '0' && document.documentElement.classList.contains('phone'); };
  // (2026-12-06, the owner) the tab's own "Not there yet" line shows in the private copy only: the editor says which copy it is (TABS_NOTYET, true
  // inside a PRIVATE block that publish.ps1 cuts); this file stays the same in both copies, as its pin requires
  const SHOW_NY = (() => { try { return typeof TABS_NOTYET !== 'undefined' && TABS_NOTYET === true; } catch (e) { return false; } })();
  function notice(notYet, released) {
    const box = el('div', { class: 'sdt-exp' + (folded() ? ' sdt-folded' : ''), role: 'note', 'aria-label': 'Experimental' });
    const fold = el('button', { type: 'button', class: 'sdt-nfold', 'data-sdt-fold': '' });
    const set = f => { box.classList.toggle('sdt-folded', f); fold.textContent = f ? 'More' : 'Fold'; fold.setAttribute('aria-expanded', String(!f)); fold.title = f ? 'Show the whole notice' : 'Fold this notice to one line (it stays folded in this browser)'; };
    fold.addEventListener('click', () => {
      const f = !box.classList.contains('sdt-folded');
      try { localStorage.setItem(FOLD_KEY, f ? '1' : '0'); } catch (e) { /* this browser keeps nothing: folded for this page only */ }
      for (const b of document.querySelectorAll('.sdt-exp')) if (b !== box && b._sdtSet) b._sdtSet(f);   // (every tab's notice of this page follows)
      set(f);
    });
    box._sdtSet = set;
    box.append(
      el('div', { class: 'sdt-nl' }, [el('span', { class: 'sdt-nt' }, [el('b', { text: released ? NOTICE_HEAD_OUT : NOTICE_HEAD }), ' ', el('span', { class: 'sdt-nmore', text: NOTICE_MORE })]),
        el('a', { href: ISSUES, target: '_blank', rel: 'noopener noreferrer', 'data-sdt-issues': '', title: 'The issues page of SiliCoDraw on GitHub (opens in a new tab; nothing is sent by itself)', text: 'Tell me on GitHub' }), fold]),
      el('div', { class: 'sdt-ny' }, [el('b', { text: 'Experimental: first version.' })].concat(SHOW_NY ? [' ', String(notYet || 'Not everything of its design is here yet.')] : [])));
    set(box.classList.contains('sdt-folded'));
    return box;
  }
  /* (item 46) a wheel over a focused number, date or time field never changes its value (Chromium steps a focused number field): the wheel scrolls
     what is around it instead, as it would over any other text */
  const WHEEL_FIELD = 'input[type=number],input[type=date],input[type=time],input[type=datetime-local],input[type=month],input[type=week],input[type=range]';
  function wheelGuard(e) {
    const t = e.target; if (!t || !t.matches || !t.matches(WHEEL_FIELD) || e.ctrlKey) return;
    if (document.activeElement !== t && t.type !== 'range') return;
    e.preventDefault();
    let s = t.parentElement;
    for (; s && s !== document.body; s = s.parentElement) { const o = getComputedStyle(s).overflowY; if ((o === 'auto' || o === 'scroll') && s.scrollHeight > s.clientHeight + 1) break; }
    if (!s || s === document.body) s = document.getElementById('hmMain');
    if (s) s.scrollBy({ top: e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? s.clientHeight : 1), left: e.deltaX * (e.deltaMode === 1 ? 16 : 1) });
  }
  /* (item 75) a redraw in place never moves the page: ui.redraw(root, fn, {top}) runs fn (which empties root and builds it again, sync or
     returning a promise) and keeps, around it: the scroll of every scrolling box around root (Home's #hmMain, a pane, the document) and of
     every scrolled box inside root (found again by its id, else its tag and class path with the tab's own data-* marks), root's height (so
     nothing above collapses while root is empty), and the focused control (with a text field's selection). {top: true} (a redraw that
     means to go elsewhere) just runs fn. A redraw that turns out to have gone elsewhere is let go too: when the tab's place (api.place:
     its view and item) differs afterwards, or o.view() (the tab's own word for what shows) does. Nested calls run fn alone (the outer one keeps); a throw still releases; a root that left the page
     is let go. Returns what fn returns. */
  let redrawDepth = 0;
  const RD_SIG = x => x.tagName + '.' + (x.getAttribute('class') || '');
  function rdData(x) { for (const a of x.attributes) if (a.name.startsWith('data-') && a.value.length < 120) return a.name + '=' + a.value; return ''; }
  function rdPath(e, root) {   // [{sig, data, i}] from root (or from the nearest id inside root) down to e, or null
    const parts = [];
    for (let x = e; x && x !== root; x = x.parentElement) {
      if (!x.parentElement) return null;
      if (x.id && x !== e) { parts.unshift({ id: x.id }); return parts; }
      if (x.id) return [{ id: x.id }];
      const s = RD_SIG(x); let i = 0; for (let y = x.previousElementSibling; y; y = y.previousElementSibling) if (RD_SIG(y) === s) i++;
      parts.unshift({ sig: s, data: rdData(x), i });
    }
    return parts;
  }
  function rdFind(parts, root) {
    let at = root;
    for (const p of parts) {
      if (p.id) { const n = document.getElementById(p.id); if (!n || !root.contains(n)) return null; at = n; continue; }
      const c = []; for (const y of at.children) if (RD_SIG(y) === p.sig) c.push(y);
      at = (p.data && c.find(y => rdData(y) === p.data)) || c[p.i] || null;
      if (!at) return null;
    }
    return at === root ? null : at;
  }
  // a control's own name: what the workspace's keepFocus compared (tag, aria-label, data-*, name, a button's text)
  const rdName = a => [a.tagName, a.getAttribute('aria-label') || '', a.getAttribute('name') || '', a.getAttribute('placeholder') || '', rdData(a),
    (a.closest('[data-row]') || { getAttribute: () => '' }).getAttribute('data-row') || '', a.tagName === 'BUTTON' ? a.textContent.slice(0, 80) : ''].join('\u0001');
  const RD_FOCUS = 'select,button,input,textarea,a[href],[tabindex],[contenteditable="true"]';
  // (a11y2) a control that can take the keyboard: not turned off, on the screen (a closed details or a hidden part has no boxes); seen: only the boxes asked
  const rdSeen = x => { try { if (typeof x.checkVisibility === 'function') return x.checkVisibility({ checkVisibilityCSS: true }); } catch (e) { /* older browsers */ } return x.getClientRects().length > 0; };   // (a closed details keeps its boxes in Chromium)
  const rdAble = (x, seen) => !!x && rdSeen(x) && (seen || (!x.disabled && x.tabIndex > -1 && !x.closest('[inert]')));
  function rdNear(t, root) {
    for (let box = t.parentElement; box && root.contains(box); box = box.parentElement) {
      const L = [...box.querySelectorAll(RD_FOCUS)].filter(x => x !== t && rdAble(x)); if (!L.length) continue;
      const before = L.filter(x => x.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING); return before.length ? before[before.length - 1] : L[0];
    }
    return null;
  }
  function redraw(root, fn, o) {
    if (typeof fn !== 'function') return undefined;
    if ((o && o.top) || redrawDepth > 0 || !root || !root.isConnected) return fn();
    const se = document.scrollingElement || document.documentElement, outer = [], inner = [];
    for (let x = root.parentElement; x; x = x.parentElement) if (x.scrollTop || x.scrollLeft) outer.push({ x, t: x.scrollTop, l: x.scrollLeft });
    if (se && !outer.some(s => s.x === se) && (se.scrollTop || se.scrollLeft)) outer.push({ x: se, t: se.scrollTop, l: se.scrollLeft });
    for (const x of root.querySelectorAll('*')) if (x.scrollTop || x.scrollLeft) { const p = rdPath(x, root); if (p) inner.push({ p, t: x.scrollTop, l: x.scrollLeft }); }
    const a = document.activeElement, fa = a && a !== root && root.contains(a) ? a : null;
    const focus = fa ? { name: rdName(fa), p: rdPath(fa, root), s: (() => { try { return typeof fa.selectionStart === 'number' ? [fa.selectionStart, fa.selectionEnd, fa.selectionDirection] : null; } catch (e) { return null; } })() } : null;
    const holder = root.closest('.sdt'), where = () => { let w = ''; try { const p = holder && JSON.parse(holder.getAttribute('data-place') || 'null'); w = p ? p.view + '\u0001' + p.item : ''; } catch (e) { w = ''; } try { if (o && typeof o.view === 'function') w += '\u0002' + String(o.view()); } catch (e) { /* none */ } return w; };
    const was = where();
    const held = root.style.minHeight, h = root.offsetHeight;
    if (h) root.style.minHeight = h + 'px';
    let user = false; const touched = () => { user = true; }, EVS = ['wheel', 'touchmove', 'keydown', 'pointerdown'];
    const restore = later => {
      if (!root.isConnected) return [];
      const short = [];
      const put = (x, t, l, keepMoved) => {
        if (keepMoved && !later && (x.scrollTop > t + 1 || x.scrollLeft > l + 1)) return;   // fn itself brought something further down into view: kept
        if (Math.abs(x.scrollTop - t) > 1) x.scrollTop = t;
        if (Math.abs(x.scrollLeft - l) > 1) x.scrollLeft = l;
        if (x.scrollTop < t - 1 || x.scrollLeft < l - 1) short.push({ x, t, l, at: [x.scrollTop, x.scrollLeft] });
      };
      if (!(later && user)) for (const s of outer) if (s.x.isConnected) put(s.x, s.t, s.l, true);
      for (const s of inner) { const x = rdFind(s.p, root); if (x) put(x, s.t, s.l, false); }
      return short;
    };
    const refocus = () => {
      if (!focus || !root.isConnected) return;
      const now = document.activeElement;
      if (now && now !== document.body && now !== document.documentElement && now !== root) return;   // still focused, or fn focused something on purpose
      let t = null; const same = [];
      for (const x of root.querySelectorAll(RD_FOCUS)) if (rdName(x) === focus.name && rdAble(x, true)) same.push(x);   // (a11y2) one out of sight (a closed list) cannot take the keyboard
      if (same.length === 1) t = same[0];
      else { const byPath = focus.p && rdFind(focus.p, root); t = byPath && (!same.length || same.includes(byPath)) ? byPath : same[0] || byPath || null; }
      // (a11y2) the control turned itself off (↑ at the top of a list) or is gone (a to-do ticked off into a closed list): the keyboard stays near where it was,
      // on the nearest control before it in its row (else after it), else in the nearest part of the path that is still there; never on the page itself
      const t0 = t, tries = t0 ? [t0, () => rdNear(t0, root)] : [];
      if (focus.p) for (let n = focus.p.length - 1; n > 0; n--) tries.push(() => { const at = rdFind(focus.p.slice(0, n), root); const L = at ? [...at.querySelectorAll(RD_FOCUS)].filter(x => rdAble(x)) : []; return L[L.length - 1] || null; });
      t = null;
      for (const f of tries) { const x = typeof f === 'function' ? f() : f; if (!x || x.disabled || !(f === t0 ? rdSeen(x) : rdAble(x))) continue;   /* (the same control as before may be one the tab focuses by script: tabindex -1) */ try { x.focus({ preventScroll: true }); } catch (e) { /* none */ } if (document.activeElement === x) { t = x; break; } }
      if (!t) return;
      if (focus.s && document.activeElement === t) try { t.setSelectionRange(focus.s[0], focus.s[1], focus.s[2] || 'none'); } catch (e) { /* not a text field now */ }
    };
    const finish = later => {
      if (where() !== was) { root.style.minHeight = held; return; }   // it went elsewhere: the new view starts where it starts
      const short = restore(later);
      root.style.minHeight = held;
      refocus();
      if (short.length) requestAnimationFrame(() => { for (const s of short) if (s.x.isConnected && s.x.scrollTop === s.at[0] && s.x.scrollLeft === s.at[1] && !user) { s.x.scrollTop = s.t; s.x.scrollLeft = s.l; } });
    };
    let r, async = false;
    redrawDepth++;
    try {
      r = fn();
      if (r && typeof r.then === 'function') {
        async = true;
        for (const e of EVS) window.addEventListener(e, touched, { capture: true, passive: true });
        const done = () => { for (const e of EVS) window.removeEventListener(e, touched, { capture: true }); try { finish(true); } catch (e) { root.style.minHeight = held; } };
        r.then(done, done);
      }
    } finally {
      redrawDepth--;
      if (!async) { try { finish(false); } catch (e) { root.style.minHeight = held; } }
    }
    return r;
  }
  const ui = {
    redraw: (root, fn, o) => redraw(root, fn, o),   // (item 75) a redraw in place keeps every scroll, the root's height and the focus
    el,
    experimental: notYet => notice(notYet),
    statsNote: () => el('div', { class: 'sdt-stats', role: 'note', text: typeof STATS_NOTE === 'string' ? STATS_NOTE : 'Experimental statistics: not peer-reviewed yet.' }),
    playTag: (text) => el('span', { class: 'sdt-playtag', text: text || 'Test copy: values here are for playing' }),
    playClass: 'sdt-play',
    style(key, css) { const id = 'sdt-style-' + String(key).replace(/[^a-z0-9\-]/gi, ''); if (document.getElementById(id)) return; document.head.appendChild(el('style', { id, text: String(css) })); },
    wall: o => wall(o),
    figureFiles: o => figureFiles(o),   // (item 53) figure files that pass a test, read as Home reads them: the list the tabs of figure files share
    figureWall: o => figureWall(o)      // (item 53) a wall of figure files on ui.wall, with the editor's own figure functions (the tabs of figure files)
  };

  /* ---------- (item 48) the wall: a tab's files as cards, in the style of Home's own figure cards ----------
     ui.wall({key, noun, nouns, empty: {title, text}, news: [{label, title, act, run}], list, open, rename, duplicate, trash, trashList, restore, tools, top, more})
     -> {el, refresh({fresh, focus}), back(fn), here(id), was(), destroy()}
     list() -> [{id, name, at (ms or ISO time), tag, tagTitle, no: ['duplicate', ...] (actions this item lacks), attrs: {'data-…': …} (the tab's own marks), preview(box, el)}]: preview draws the file's own content into the card's picture box
     with text nodes and drawings made by code, and is called only when the card comes near the window (a wall of 200 files draws at once).
     open(item), rename(item), duplicate(item), trash(item) are the tab's own functions (a menu shows only the ones given); they return a
     promise and call refresh() themselves when they stay on the wall. trashList() -> [{id, name, at}] and restore(entry) give "In the trash (n)…".
     more: [{label, run(item), when(item)}] (item 53): further lines of the card's menu, after Open (when, if given, says whether an item has it).
     The wall is part of the page (no scroll box of its own: item 46). sessionStorage remembers, per browser tab, whether a file or the wall was
     open, so a reload stays where it was (here(id) / was()). */
  const WALL_CSS = `
.sdw{display:flex;flex-direction:column;gap:12px;min-width:0}
.sdw-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.sdw-bar .sdw-sp{flex:1}
.sdw-bar button.sdw-tr{background:transparent;border-color:transparent;color:var(--accent);padding:0 6px}
.sdw-bar button.sdw-tr:hover{background:var(--hover);border-color:var(--line)}
.sdw-cnt{color:var(--muted);font-size:12px}
.sdw .hmc .hmth.sdw-pv{position:relative;display:flex;flex-direction:column;gap:2px;padding:8px 10px;box-sizing:border-box;background:var(--hover);color:var(--ink-2);font-size:10.5px;line-height:1.35;text-align:left;overflow:hidden}
.sdw .hmc .hmth.sdw-pv>*{min-width:0;max-width:100%}
.sdw-pv .sdw-l{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sdw-pv .sdw-big{color:var(--ink);font-size:12.5px;font-weight:650;line-height:1.25}
.sdw-pv .sdw-l.sdw-big{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;flex:none}
html.phone .sdw-bar>.sdw-sp,html.phone .sdw-bar>.sdw-cnt{display:none}
html.phone #hmMain .sdw-bar .hmq{flex:1 1 100%;max-width:none}
.sdw-pv .sdw-mut{color:var(--muted)}
.sdw-pv table{border-collapse:collapse;font-size:9.5px;line-height:1.2;table-layout:fixed;width:100%}
.sdw-pv td,.sdw-pv th{padding:1px 4px;border-bottom:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left;font-weight:400}
.sdw-pv th{color:var(--ink);font-weight:650}
.sdw-pv ol{margin:0;padding-left:16px}
.sdw-pv ol li{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sdw-pv.sdw-none{align-items:center;justify-content:center;color:var(--faint)}
.sdw .hmc .hmtag.sdw-k{margin:0 6px 0 0}
.sdw-trash[hidden],.sdw-top:empty{display:none}
.sdw-trash{border:1px solid var(--line);border-radius:var(--r-lg,10px);background:var(--panel);padding:10px 12px;display:flex;flex-direction:column;gap:6px}
.sdw-trash h2{margin:0;font-size:14px}
.sdw-trash .sdw-te{display:flex;align-items:center;gap:8px;flex-wrap:wrap;border-top:1px solid var(--line);padding-top:6px}
.sdw-trash .sdw-te b{flex:1 1 200px;min-width:0;overflow-wrap:anywhere;font-weight:600}
button.sdw-back{align-self:flex-start;background:transparent;border-color:transparent;color:var(--accent);padding:0 6px}
button.sdw-back:hover{background:var(--hover);border-color:var(--line)}
`;
  const WALL_DOTS = '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>';
  const WALL_NEW = '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M12 9v6M9 12h6"/>';
  const wallWords = q => String(q || '').toLowerCase().split(/[\s._-]+/).filter(Boolean);
  function wallMatch(name, qw) {   // as Home's search: the words as a phrase anywhere, or several words each the start of a word, in any order
    if (!qw.length) return true;
    const b = String(name || '').toLowerCase().replace(/[._-]+/g, ' ');
    if (b.includes(qw.join(' '))) return true;
    if (qw.length < 2) return false;
    const ws = b.split(/\s+/);
    return qw.every(w => ws.some(x => x.startsWith(w)));
  }
  const wallTime = at => { const t = typeof at === 'number' ? at : Date.parse(String(at || '').replace(' ', 'T')); return Number.isFinite(t) ? t : 0; };
  function wallDate(t) {
    if (!t) return '';
    const d = new Date(t), p2 = n => String(n).padStart(2, '0'), iso = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes());
    try { if (typeof hmDate === 'function') return hmDate(iso); } catch (e) { /* the editor's words are missing: below */ }
    return d.toLocaleDateString();
  }
  // (item 48) a tab's own data-* attributes on a card or a New card (item.attrs, news[i].attrs), so its own checks and code can find them; nothing else is taken
  function wallData(a) {
    const r = {};
    if (a && typeof a === 'object') for (const k of Object.keys(a)) if (/^data-[a-z0-9-]+$/.test(k) && !/^data-wall/.test(k) && a[k] != null && a[k] !== false) r[k] = a[k] === true ? '' : String(a[k]);
    return r;
  }
  function wall(o) {
    o = o || {};
    if (!document.getElementById('sdt-style-wall')) document.head.appendChild(el('style', { id: 'sdt-style-wall', text: WALL_CSS }));
    const key = String(o.key || 'tab'), noun = String(o.noun || 'file'), nouns = String(o.nouns || noun + 's');
    const SORT = 'fig.tab.' + key + '.wallSort', AT = 'fig.tab.' + key + '.at';
    const st = { q: '', items: [], shown: [], focus: null, fresh: new Set(), freshTm: 0, trashOpen: false, trashN: 0, sort: 'date', gen: 0, gone: false };
    try { st.sort = localStorage.getItem(SORT) === 'name' ? 'name' : 'date'; } catch (e) { /* a convenience only */ }
    const acts = { rename: typeof o.rename === 'function', duplicate: typeof o.duplicate === 'function', trash: typeof o.trash === 'function' };
    const more = Array.isArray(o.more) ? o.more.filter(m => m && typeof m.run === 'function' && m.label) : [];   // (item 53) the tab's own lines of the card's menu
    const hasMenu = acts.rename || acts.duplicate || acts.trash || more.length > 0;
    const q = el('input', { class: 'hmq', type: 'search', placeholder: 'Search by name', 'aria-label': 'Search ' + nouns + ' by name', autocomplete: 'off', spellcheck: 'false', 'data-wall-search': '' });
    const sort = el('select', { class: 'hmsort', 'aria-label': 'Sort by', title: 'Sort by', 'data-wall-sort': '' }, [el('option', { value: 'date', text: 'Last changed' }), el('option', { value: 'name', text: 'Name' })]);
    sort.value = st.sort;
    const trBtn = el('button', { type: 'button', class: 'sdw-tr', 'data-wall-trash': '', hidden: typeof o.trashList !== 'function' });
    const cnt = el('span', { class: 'sdw-cnt', 'aria-live': 'polite' });
    const grid = el('div', { class: 'hmgrid', role: 'listbox', 'aria-label': (o.title || nouns) + ': Enter opens, the arrow keys move' + (hasMenu ? ', the menu key shows more' : ''), 'data-wall': key });
    const none = el('div', { class: 'hmempty', hidden: true, 'data-wall-empty': '' });
    const trBox = el('div', { class: 'sdw-trash', hidden: true, 'data-wall-trashbox': '' });
    const top = el('div', { class: 'sdw-top' });
    const box = el('div', { class: 'sdw', 'data-wall-of': key }, [el('div', { class: 'sdw-bar' }, [q].concat(o.tools ? [].concat(o.tools) : []).concat([el('span', { class: 'sdw-sp' }), cnt, trBtn, sort])), top, trBox, grid, none]);
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); paint(e.target); } }, { rootMargin: '300px 0px' }) : null;
    const byId = new Map();
    const say = t => { try { if (typeof srSay === 'function') srSay(t); } catch (e) { /* none */ } };
    const cards = () => [...grid.querySelectorAll('.hmc')];
    async function paint(c) {
      const it = byId.get(c.dataset.wallId), pv = c.querySelector('.sdw-pv');
      if (!it || !pv || pv.dataset.drawn) return;
      pv.dataset.drawn = '1';
      try { if (typeof it.preview === 'function') await it.preview(pv, el); } catch (e) { pv.textContent = ''; }
      if (!pv.firstChild) { pv.classList.add('sdw-none'); pv.textContent = 'No preview'; }
    }
    function card(it) {
      const pv = el('span', { class: 'hmth sdw-pv', 'aria-hidden': 'true', 'data-wall-preview': '' });
      const t = wallTime(it.at), dt = el('span', { class: 'hmdt' }, [it.tag ? el('span', { class: 'hmtag sdw-k', title: it.tagTitle || null, text: it.tag }) : null, el('span', { class: 'hmd', title: t ? 'Last changed ' + new Date(t).toLocaleString() : null, text: wallDate(t) })]);
      const kids = [pv, el('span', { class: 'hmtx' }, [el('span', { class: 'hmnm', title: it.name, text: it.name }), dt])];
      if (hasMenu) { const mb = el('button', { type: 'button', class: 'ib hmmore', tabindex: '-1', title: 'More', 'aria-label': 'More for ' + it.name, 'aria-haspopup': 'menu', 'data-wall-more': '' }); mb.appendChild(svgIcon(WALL_DOTS)); kids.push(mb); }
      return el('div', Object.assign(wallData(it.attrs), { class: 'hmc' + (st.fresh.has(it.id) ? ' fresh' : ''), role: 'option', tabindex: '-1', 'aria-label': it.name, 'data-wall-id': it.id }), kids);
    }
    function newCard(n, i) {
      const c = el('div', Object.assign(wallData(n.attrs), { class: 'hmc hmnew', role: 'option', tabindex: '-1', 'data-wall-new': String(i), 'data-act': n.act || null, title: n.title || n.label, 'aria-label': n.label }));
      c.append(svgIcon(WALL_NEW), el('span', { text: n.label }));
      return c;
    }
    const sorted = L => L.slice().sort(st.sort === 'name' ? (a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: 'base' }) || String(a.id).localeCompare(String(b.id))
      : (a, b) => wallTime(b.at) - wallTime(a.at) || String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: 'base' }));
    function rove(c, foc) {
      const cs = cards(); if (!cs.length) return;
      c = c && c.isConnected ? c : cs.find(x => st.focus != null && x.dataset.wallId === st.focus) || cs.find(x => x.dataset.wallId) || cs[0];
      cs.forEach(x => { x.tabIndex = x === c ? 0 : -1; });
      st.focus = c.dataset.wallId || null;
      if (foc) { c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'nearest' }); }
    }
    function emptyState(qt) {
      none.textContent = '';
      const ic = svgIcon(qt ? '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>' : (o.icon || ICON[key] || WALL_NEW));
      none.appendChild(ic);
      if (qt) {
        none.append(el('p', { class: 'hmet', text: 'No ' + noun + ' with “' + qt + '” in its name' }), el('p', { text: 'The search looks at the names of the ' + nouns + ' here.' }),
          el('div', { class: 'btns' }, [el('button', { type: 'button', 'data-wall-clear': '', text: 'Clear search', onclick: () => { q.value = ''; st.q = ''; draw(); q.focus(); } })]));
        return;
      }
      const E = o.empty || {};
      none.append(el('p', { class: 'hmet', text: E.title || 'No ' + nouns + ' yet' }), E.text ? el('p', { text: E.text }) : null,
        el('div', { class: 'btns' }, (o.news || []).map((n, i) => el('button', Object.assign(wallData(n.attrs), { type: 'button', class: i ? null : 'primary', 'data-wall-newb': String(i), 'data-act': n.act || null, title: n.title || null, text: n.label, onclick: () => run(n) })))));
    }
    function draw() { return redraw(box, drawInPlace); }   // (item 75) a search, a sort or a refresh keeps every scroll and the focus
    function drawInPlace() {
      const qw = wallWords(st.q), had = grid.contains(document.activeElement);
      st.shown = sorted(st.items.filter(it => wallMatch(it.name, qw)));
      if (io) io.disconnect();
      grid.textContent = '';
      const news = !qw.length && st.items.length ? (o.news || []).map(newCard) : [];
      const frag = document.createDocumentFragment();
      for (const n of news) frag.appendChild(n);
      for (const it of st.shown) frag.appendChild(card(it));
      grid.appendChild(frag);
      const empty = !st.shown.length;
      grid.hidden = empty && !news.length;
      none.hidden = !empty;
      if (empty) emptyState(qw.length ? st.q.trim() : '');
      cnt.textContent = st.items.length ? (qw.length ? st.shown.length + ' of ' + st.items.length : st.items.length + ' ' + (st.items.length === 1 ? noun : nouns)) : '';
      for (const c of grid.querySelectorAll('.hmc[data-wall-id]')) { if (io) io.observe(c); else paint(c); }
      rove(null, had);
    }
    async function run(n) { try { await n.run(); } catch (e) { try { toast(String(e && e.message || e)); } catch (x) { console.warn(e); } } }
    const call = (f, it) => Promise.resolve().then(() => f(it)).catch(e => { try { toast(String(e && e.message || e)); } catch (x) { console.warn(e); } });
    const can = (it, a) => acts[a] && !(Array.isArray(it.no) && it.no.includes(a));   // an item may lack an action the others have (it.no)
    function menu(it, x, y, kbd) {
      const items = [{ t: 'Open', f: () => call(o.open, it) }];
      for (const m of more) { let on = true; try { on = typeof m.when !== 'function' || !!m.when(it); } catch (e) { on = false; } if (on) items.push({ t: String(m.label), f: () => call(m.run, it) }); }
      if (can(it, 'rename') || can(it, 'duplicate')) items.push('-');
      if (can(it, 'rename')) items.push({ t: 'Rename…', f: () => call(o.rename, it) });
      if (can(it, 'duplicate')) items.push({ t: 'Duplicate', f: () => call(o.duplicate, it) });
      if (can(it, 'trash')) items.push('-', { t: 'Move to trash', f: () => call(o.trash, it) });
      if (typeof showMenu !== 'function') { call(o.open, it); return; }
      showMenu(items, x, y);
      if (kbd) try { if (typeof popStep === 'function') popStep(document.getElementById('ctxMenu'), 'home'); } catch (e) { /* none */ }
    }
    q.addEventListener('input', () => { st.q = q.value; draw(); clearTimeout(q.tm); q.tm = setTimeout(() => { if (q.isConnected) say(st.q.trim() ? st.shown.length + ' ' + (st.shown.length === 1 ? noun : nouns) + ' found' : st.items.length + ' ' + (st.items.length === 1 ? noun : nouns)); }, 500); });
    q.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); rove(cards().find(c => c.dataset.wallId) || cards()[0] || null, true); }
      else if (e.key === 'Escape' && q.value) { e.preventDefault(); e.stopPropagation(); q.value = ''; st.q = ''; draw(); }
    });
    sort.addEventListener('change', () => { st.sort = sort.value === 'name' ? 'name' : 'date'; try { localStorage.setItem(SORT, st.sort); } catch (e) { /* a convenience only */ } draw(); });
    grid.addEventListener('click', e => {
      const c = e.target.closest('.hmc'); if (!c || !grid.contains(c)) return;
      rove(c);
      if (c.dataset.wallNew !== undefined) { const n = (o.news || [])[+c.dataset.wallNew]; if (n) run(n); return; }
      const it = byId.get(c.dataset.wallId); if (!it) return;
      const mb = e.target.closest('.hmmore');
      if (mb) { const r = mb.getBoundingClientRect(); menu(it, r.left, r.bottom + 4); return; }
      call(o.open, it);
    });
    grid.addEventListener('contextmenu', e => {
      const c = e.target.closest('.hmc[data-wall-id]'); if (!c || !hasMenu) return;
      e.preventDefault();
      try { if (typeof kbdMenuAt !== 'undefined' && Date.now() - kbdMenuAt < 1500) return; } catch (x) { /* none */ }
      rove(c); menu(byId.get(c.dataset.wallId), e.clientX, e.clientY);
    });
    grid.addEventListener('keydown', e => {
      const c = e.target.closest('.hmc'); if (!c || e.target !== c || e.altKey) return;
      const cs = cards(), i = cs.indexOf(c), k = e.key, mod = e.ctrlKey || e.metaKey, done = () => { e.preventDefault(); e.stopPropagation(); };
      const cols = Math.max(1, cs.filter(x => x.offsetTop === cs[0].offsetTop).length);
      const j = mod ? -1 : k === 'ArrowRight' ? i + 1 : k === 'ArrowLeft' ? i - 1 : k === 'ArrowDown' ? i + cols : k === 'ArrowUp' ? i - cols : k === 'Home' ? 0 : k === 'End' ? cs.length - 1 : -1;
      if (j >= 0 || /^Arrow/.test(k) && !mod) { done(); const t = cs[Math.max(0, Math.min(cs.length - 1, j))]; if (t && t !== c) rove(t, true); return; }
      const it = byId.get(c.dataset.wallId);
      if ((k === 'Enter' || k === ' ') && !mod) { done(); c.click(); return; }
      if (!it) return;
      if ((k === 'ContextMenu' || e.shiftKey && k === 'F10') && hasMenu) { done(); try { kbdMenuAt = Date.now(); } catch (x) { /* none */ } const r = c.getBoundingClientRect(); menu(it, r.left + 24, r.top + 24, true); }
      else if (k === 'F2' && can(it, 'rename')) { done(); call(o.rename, it); }
      else if (k === 'Delete' && !mod && can(it, 'trash')) { done(); const n = cs[i + 1] || cs[i - 1]; st.focus = n && n.dataset.wallId || null; call(o.trash, it); }
    });
    async function trashDraw() {
      trBox.textContent = '';
      let L = [];
      try { L = (await o.trashList()) || []; } catch (e) { trBox.append(el('p', { text: 'The trash could not be read: ' + (e && e.message || e) })); return; }
      trBox.append(el('div', { class: 'sdw-bar' }, [el('h2', { text: 'In the trash' }), el('span', { class: 'sdw-sp' }), el('button', { type: 'button', text: 'Close', 'data-wall-trashclose': '', onclick: () => { st.trashOpen = false; trBox.hidden = true; trBtn.focus(); } })]));
      if (!L.length) trBox.append(el('p', { class: 'sdw-cnt', text: 'The trash is empty. ' + nouns.charAt(0).toUpperCase() + nouns.slice(1) + ' you move to the trash wait here until you put them back.' }));
      for (const x of L) {
        const t = wallTime(x.at);
        trBox.append(el('div', { class: 'sdw-te', 'data-wall-trashed': x.id }, [el('b', { text: x.name }), el('span', { class: 'sdw-cnt', text: t ? 'moved ' + wallDate(t) : '' }),
          el('button', { type: 'button', text: 'Put back', onclick: async () => { try { const r = await o.restore(x); await refresh({ fresh: r ? [r] : [], focus: r || null }); if (st.trashOpen) await trashDraw(); } catch (e) { try { toast('Not put back: ' + (e && e.message || e)); } catch (y) { console.warn(e); } } } })]));
      }
    }
    // (polish7) Esc in the trash list closes the list (focus back on its button); it closed all of Home and left the focus on the canvas
    trBox.addEventListener('keydown', e => { if (e.key !== 'Escape' || trBox.hidden || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); st.trashOpen = false; trBox.hidden = true; trBtn.focus(); });
    trBtn.addEventListener('click', async () => { st.trashOpen = !st.trashOpen; trBox.hidden = !st.trashOpen; if (st.trashOpen) { await trashDraw(); const b = trBox.querySelector('button'); if (b) b.focus({ preventScroll: true }); } });
    async function refresh(opt) {
      opt = opt || {};
      const g = ++st.gen;
      let L = [];
      try { L = (await o.list()) || []; } catch (e) { L = []; if (!st.gone) try { toast('The ' + nouns + ' could not be read: ' + (e && e.message || e)); } catch (x) { console.warn(e); } }
      if (g !== st.gen || st.gone) return;
      st.items = L.filter(x => x && x.id != null).map(x => Object.assign({}, x, { id: String(x.id), name: String(x.name == null ? x.id : x.name) }));
      byId.clear(); for (const it of st.items) byId.set(it.id, it);
      if (opt.fresh && opt.fresh.length) { st.fresh = new Set(opt.fresh.map(String)); clearTimeout(st.freshTm); st.freshTm = setTimeout(() => { st.fresh.clear(); cards().forEach(c => c.classList.remove('fresh')); }, 2800); }
      if (opt.focus != null) st.focus = String(opt.focus);
      if (typeof o.trashList === 'function') { try { st.trashN = ((await o.trashList()) || []).length; } catch (e) { st.trashN = 0; } trBtn.textContent = 'In the trash (' + st.trashN + ')…'; }
      if (st.trashOpen) await trashDraw();
      if (o.top) { top.textContent = ''; try { const t = await o.top(); if (t) top.appendChild(t); } catch (e) { /* none */ } }
      draw();
      if (opt.focus != null) { const c = cards().find(x => x.dataset.wallId === st.focus); if (c) { rove(c, opt.keyboard !== false); c.scrollIntoView({ block: 'nearest' }); } }
    }
    return {
      el: box, refresh, search: q,
      back(fn) { return el('button', { type: 'button', class: 'sdw-back', 'data-wall-back': key, text: '← All ' + nouns, title: 'Back to all ' + nouns, onclick: fn }); },
      // (item 54) the tab's place in this window: the item open ('' = the wall), in the tab's own view word when it has one (else open / wall);
      // the wall's own per-window key (fig.tab.<key>.at) is written beside it as before and read first (a page of an older copy, the checks)
      here(id) { const item = id == null ? '' : String(id), c = PLACE.mine.tabs[key]; try { sessionStorage.setItem(AT, item); } catch (e) { /* a convenience only */ } placePut(key, { view: c && !/^(open|wall)$/.test(c.view) ? c.view : item ? 'open' : 'wall', item, sub: c && c.item === item ? c.sub : {} }); },
      was() { let a = null; try { a = sessionStorage.getItem(AT); } catch (e) { a = null; } if (a != null) return a; const c = placeGet(key); return c ? c.item : null; },
      destroy() { st.gone = true; st.gen++; if (io) io.disconnect(); clearTimeout(st.freshTm); }
    };
  }

  /* ---------- (item 53) figure files on a wall: the list and the actions the tabs of figure files share ----------
     figureFiles({test: text => bool, read: scene => info | null}) -> {scan(scope), forget(path)}: scan('' | 'trash') lists the figure files of
     that folder whose text passes test (a file that does not is never parsed), each read strictly as Home reads its thumbnails, and keeps those
     read() gives an info for: [{f: {name, modified, size}, info}]. Four files are read at a time; what was read is kept by modified time and size.
     figureWall({key, noun, nouns, title, empty, news, tools, top, more, files | test + read, card: (info, f) => {tag, tagTitle, no, preview}})
     -> ui.wall's object (plus scan): Open, Rename, Duplicate, Move to trash and its trash are the editor's own figure functions (the open figure
     is renamed the File menu's way; a rename carries the figure's links, named versions and "last opened" along). */
  const figBase = n => String(n).replace(/\.json$/, '');
  function figureFiles(o) {
    o = o || {};
    const test = typeof o.test === 'function' ? o.test : () => true, read = typeof o.read === 'function' ? o.read : sc => sc;
    const cache = new Map();   // path -> {key: modified|size, info} (info null: not one of these)
    async function readOne(path) {   // -> the figure, read as Home reads its thumbnails, or null; a file whose text fails the test is not parsed
      let r = null; try { r = await fetch(path.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store' }); } catch (e) { return null; }
      if (!r || !r.ok) return null; const t = await r.text();
      let pass = false; try { pass = t.length <= 8e7 && !!test(t); } catch (e) { pass = false; }
      if (!pass) return null;
      let s = null; try { s = JSON.parse(t); } catch (e) { return null; }
      return isFig(s) ? readStrictFig(s) : null;
    }
    async function scan(scope) {
      const L = (await listFiles(scope)) || [], out = [], dir = scope ? scope + '/' : '';
      let i = 0; const next = async () => { while (i < L.length) { const f = L[i++], k = dir + f.name, key = f.modified + '|' + f.size; let c = cache.get(k);
        if (!c || c.key !== key) { let info = null; try { const sc = await readOne(dir + f.name); info = sc ? read(sc) : null; } catch (e) { info = null; } c = { key, info: info || null }; cache.set(k, c); }
        if (c.info) out.push({ f, info: c.info }); } };
      await Promise.all([next(), next(), next(), next()]);
      return out;
    }
    return { scan, forget: k => cache.delete(String(k)), clear: () => cache.clear() };
  }
  function figureWall(o) {
    o = o || {};
    const F = o.files && typeof o.files.scan === 'function' ? o.files : figureFiles({ test: o.test, read: o.read }), noun = String(o.noun || 'figure');
    let W = null;
    const item = x => Object.assign({ id: x.f.name, name: figBase(x.f.name), at: String(x.f.modified || '').replace(' ', 'T') }, (typeof o.card === 'function' ? o.card(x.info, x.f) : null) || {});
    // (polish7) Home's counts (Figures, Trash in the navigation) and its Trash section follow a rename, copy, move to the trash or put back made on this
    // wall (they kept the old numbers, and Home → Trash said it was empty, until a reload): Home's lists are read again (only the navigation is redrawn)
    const navCounts = () => { try { if (typeof homeLoad === 'function') homeLoad().catch(() => {}); } catch (e) { /* Home's numbers wait for the next read */ } };
    async function openIt(it) { if (it.id === FILE && !fileGone) { fig.home(false); return; } openFile(it.id); }
    async function renameIt(it) {
      const n = it.id;
      if (n === FILE && !fileGone) { homeCarry(true); await menuActs.rename(); if (!fileGone) homeCarry(false); return; }   // the open figure: the File menu's own way, as Home does
      const nn = await askNewName('Rename “' + figBase(n) + '” to:', figBase(n), n); if (!nn) return;
      await tellMoving([n]);
      const r = await fetch('api/rename?from=' + encodeURIComponent(n) + '&to=' + encodeURIComponent(nn), { method: 'POST' }).catch(() => null);
      if (!r || !r.ok) { alert('Could not rename the ' + noun + ': ' + STILL_UP); return; }
      forgetLocal(n); if (fileBC) fileBC.postMessage({ gone: n, to: 'rename:' + nn });
      await tabsRenamed(n, nn); await nvRenamed(n, nn);
      try { if (localStorage.getItem(lastKey()) === n) localStorage.setItem(lastKey(), nn); } catch (e) { /* a convenience only */ }
      F.forget(n); toast('Renamed to ' + figBase(nn)); navCounts();
      if (W) await W.refresh({ fresh: [nn], focus: nn });
    }
    async function dupIt(it) {
      const res = await hmDup([it.id]);
      toast(res.ok.length ? 'Copy saved as “' + figBase(res.ok[0]) + '”' : 'The ' + noun + ' could not be copied'); if (res.ok.length) navCounts();
      if (W && res.ok.length) await W.refresh({ fresh: res.ok, focus: res.ok[0] });
    }
    async function trashIt(it) {
      const open = it.id === FILE && !fileGone;
      if (!(await askYes('Move to trash', 'Move “' + figBase(it.id) + '” to the trash?' + (open ? ' It is the ' + noun + ' open in this tab.' : '') + ' You can put it back from the trash.', 'Move to trash', true))) return;
      const res = await hmMove([it.id], 'active', 'trash'), m = res.ok.length ? '“' + figBase(it.id) + '” moved to the trash' : 'The ' + noun + ' could not be moved to the trash';
      if (res.open) { toastNext(m); homeCarry(true); setTimeout(openNext, 700); return; }
      toast(m); F.forget(it.id); if (res.ok.length) navCounts();
      if (W) await W.refresh();
    }
    async function trashList() { return (await F.scan('trash')).map(x => ({ id: x.f.name, name: figBase(x.f.name), at: String(x.f.modified || '').replace(' ', 'T') })); }
    async function restoreIt(x) {
      const res = await hmMove([x.id], 'trash', 'active');
      if (!res.ok.length) throw new Error('a ' + noun + ' named ' + figBase(x.id) + ' is active already, or the server did not answer');   // (polish7: the wall's own noun, as in its other messages; it said figure for a poster)
      F.forget('trash/' + x.id); navCounts(); return x.id;
    }
    W = wall({ key: o.key, noun, nouns: o.nouns, title: o.title, icon: o.icon, empty: o.empty, news: o.news, tools: o.tools, top: o.top, more: o.more,
      list: async () => (await F.scan('')).map(item), open: typeof o.open === 'function' ? o.open : openIt, rename: renameIt, duplicate: dupIt, trash: trashIt, trashList, restore: restoreIt });
    W.scan = F.scan; W.files = F;
    return W;
  }

  /* (round integ, 2026-12-09) the open file's elements on EVERY slide (a presentation; a plain figure is its one slide), for a tab whose placements
     follow their sources: one placed on slide 3 followed only while slide 3 was shown, and nothing caught it up later (Tables fixed this for its own
     drawings in round 10 with putOn; this is the same rule for the others). objects() -> a copy of every slide's elements, in slide order (with
     their slide: si, -1 for a plain figure); put(id, props, label) changes one: through fig.update on the slide shown, in place on another slide
     inside fig.batch (one step, saved and undone like any other). A tab never gets the live scene itself. */
  const SLIDES = Object.freeze({
    objects() {
      let g = null; try { g = window.fig.get({ slides: true }); } catch (e) { return []; }
      if (!g) return []; if (!Array.isArray(g.slides)) return (g.objects || []).map(o => Object.assign(o, { si: -1 }));
      return g.slides.flatMap((sl, si) => ((sl && sl.objects) || []).map(o => Object.assign(o, { si })));
    },
    put(id, props, label) {
      const f = window.fig; let shown = false; try { shown = ((f.get() || {}).objects || []).some(o => o && o.id === id); } catch (e) { shown = false; }
      const deck = typeof scene !== 'undefined' && scene && Array.isArray(scene.slides);
      if (shown || !deck) { f.update(id, props); return; }
      let t = null; for (const sl of scene.slides) { t = ((sl && sl.objects) || []).find(o => o && o.id === id) || null; if (t) break; }
      if (!t) { f.update(id, props); return; }   // (not a top-level element of another slide: as before)
      const go = () => { Object.assign(t, JSON.parse(JSON.stringify(props))); };
      if (typeof f.batch === 'function') f.batch(go, label || ''); else go();
    }
  });

  /* ---------- where a placed thing lands (usability round 2026-11-27): never stacked on the middle ----------
     freeSpot(w, h) -> {x, y}: the top left of a free place for a w x h box in the open figure, in the figure's own units (the slide shown, in
     a file with slides). It scans a coarse grid left to right, top to bottom, inside the page margins, for the first place whose box (with a
     small gap) overlaps no element's bounding box (fig.list; comments, hidden elements and elements wholly off the page left out). When none
     is free, it cascades by 24 units from the most recently added element on the page. The box is always kept on the page (a box larger than the page starts at its top left corner). */
  function freeSpot(w, h) {
    w = Math.max(1, +w || 1); h = Math.max(1, +h || 1);
    let S = {}; try { S = window.fig ? window.fig.get() || {} : {}; } catch (e) { S = {}; }
    const W = +S.w > 0 ? +S.w : 1600, H = +S.h > 0 ? +S.h : 900, m = Math.min(24, Math.floor(Math.min(W, H) * 0.05)), gap = 8;
    const ids = new Set((Array.isArray(S.objects) ? S.objects : []).filter(o => o && o.type !== 'comment' && !o.hidden).map(o => o.id));
    let rows = []; try { rows = window.fig.list().filter(r => r && ids.has(r.id) && Array.isArray(r.bbox) && r.bbox.every(Number.isFinite)); } catch (e) { rows = []; }
    rows = rows.filter(r => r.bbox[0] < W && r.bbox[1] < H && r.bbox[0] + r.bbox[2] > 0 && r.bbox[1] + r.bbox[3] > 0);   // (an element wholly off the page takes no room on it: e.g. one just added there to be measured)
    const B = rows.map(r => r.bbox), clampX = x => Math.round(Math.max(0, Math.min(x, W - w))), clampY = y => Math.round(Math.max(0, Math.min(y, H - h)));
    const free = (x, y) => B.every(b => x + w + gap <= b[0] || b[0] + b[2] + gap <= x || y + h + gap <= b[1] || b[1] + b[3] + gap <= y);
    const step = Math.max(8, Math.round(Math.min(W, H) / 40));
    if (w <= W - 2 * m && h <= H - 2 * m) for (let y = m; y + h <= H - m + 0.5; y += step) for (let x = m; x + w <= W - m + 0.5; x += step) if (free(x, y)) return { x: Math.round(x), y: Math.round(y) };
    if (!B.length) return { x: clampX(m), y: clampY(m) };
    const last = B[B.length - 1];   // (fig.list follows the file's order: the last element is the one added last)
    return { x: clampX(last[0] + 24), y: clampY(last[1] + 24) };
  }

  /* ---------- the "brought up to date" note with Undo (usability round 2026-11-27, finding 18) ----------
     catchUp(msg, label, fn): after a figure caught up with its sources. The editor's one #toast is shared, so the next message (another tab's,
     a save) replaced this one within seconds. This note has its own element in the toast's style, just above it: it stays at least 10 seconds
     (longer for a long text), is held while the pointer or the keyboard focus is on it, closes with x or Esc, and blocks nothing around it
     (only the note itself takes the pointer). Several catch-ups at once stack as lines of one note, each with its own button. -> close() */
  const CATCH = { box: null, tm: 0, lines: [] };
  const CATCH_CSS = '.sdt-catch{position:fixed;left:50%;bottom:calc(var(--fh,0px) + 64px);transform:translateX(-50%);z-index:121;display:flex;flex-direction:column;gap:6px;max-width:min(680px,calc(100vw - 32px));box-sizing:border-box;padding:8px 10px 8px 15px;border-radius:var(--r-lg,10px);background:var(--toast-bg,#111827);color:var(--toast-ink,#fff);box-shadow:var(--shadow-toast,0 8px 24px rgba(0,0,0,.25));font-size:12.5px;line-height:1.4}html.dark .sdt-catch{border:1px solid var(--line-strong)}html.phone .sdt-catch{bottom:calc(var(--ph-bot,0px) + var(--ph-sheet,0px) + 60px);font-size:14px}.sdt-catch-l{display:flex;align-items:center;gap:8px}.sdt-catch-l span{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}.sdt-catch button{flex:none;height:22px;padding:0 9px;font:inherit;font-weight:600;color:inherit;background:transparent;border:1px solid currentColor;border-radius:var(--r-xs,4px);cursor:pointer}.sdt-catch button.sdt-catch-x{border-color:transparent;padding:0 6px;font-weight:400}html.phone .sdt-catch button{height:36px;padding:0 14px}.sdt-catch button:focus-visible{outline:2px solid currentColor;outline-offset:2px}';
  function catchUp(msg, label, fn) {
    if (!document.querySelector('style[data-sdt="catch"]')) document.head.appendChild(el('style', { 'data-sdt': 'catch', text: CATCH_CSS }));
    const text = String(msg || '').slice(0, 400), ms = Math.max(10000, 70 * text.length + 3000);
    if (!CATCH.box || !CATCH.box.isConnected) {
      const box = CATCH.box = el('div', { class: 'sdt-catch', role: 'status', 'aria-live': 'polite', 'data-sdt-catch': '' }); CATCH.lines = [];
      const hold = () => { clearTimeout(CATCH.tm); CATCH.tm = 0; }, go = () => { if (CATCH.box === box && !box.matches(':hover') && !box.contains(document.activeElement)) { clearTimeout(CATCH.tm); CATCH.tm = setTimeout(close, 2500); } };
      box.addEventListener('mouseenter', hold); box.addEventListener('mouseleave', go); box.addEventListener('focusin', hold); box.addEventListener('focusout', () => setTimeout(go, 0));
      box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
      document.body.appendChild(box);
    }
    const box = CATCH.box; viewWatch();
    function close() { clearTimeout(CATCH.tm); CATCH.tm = 0; if (CATCH.box === box) { CATCH.box = null; CATCH.lines = []; } const had = box.contains(document.activeElement); box.remove(); if (had) try { const s = document.getElementById('stage'); if (s) s.focus({ preventScroll: true }); } catch (e) { /* none */ } }
    const line = el('div', { class: 'sdt-catch-l' }, [el('span', { text }),
      typeof fn === 'function' ? el('button', { type: 'button', text: String(label || 'Undo').slice(0, 40), onclick: () => { line.remove(); CATCH.lines = CATCH.lines.filter(x => x !== line); if (!CATCH.lines.length) close(); try { fn(); } catch (e) { console.warn('SiliCoDraw tabs: the note\'s button failed', e); } } }) : null,
      el('button', { type: 'button', class: 'sdt-catch-x', text: '×', 'aria-label': 'Close this note', title: 'Close (Esc)', onclick: () => { line.remove(); CATCH.lines = CATCH.lines.filter(x => x !== line); if (!CATCH.lines.length) close(); } })]);
    CATCH.lines.push(line); box.appendChild(line);
    while (CATCH.lines.length > 4) CATCH.lines.shift().remove();   // (at most four lines: the oldest go first)
    CATCH.close = close; CATCH.ms = ms; catchView();
    if (!box.matches(':hover') && !box.contains(document.activeElement) && !modalUp()) { clearTimeout(CATCH.tm); CATCH.tm = setTimeout(close, ms); }
    return close;
  }
  function catchView() {   // (finding 6) behind a dialog or the Quit page the note is hidden and its time stands still; it comes back for its full time
    const box = CATCH.box; if (!box || !box.isConnected) return;
    const up = modalUp(); box.style.visibility = up ? 'hidden' : ''; box.setAttribute('aria-hidden', up ? 'true' : 'false');
    if (up) { clearTimeout(CATCH.tm); CATCH.tm = 0; } else if (!CATCH.tm && !box.matches(':hover') && !box.contains(document.activeElement) && CATCH.close) CATCH.tm = setTimeout(CATCH.close, Math.max(10000, CATCH.ms || 10000));
  }

  /* ---------- (item 54) where each window is: a reload brings it back to the same tab, file and view ----------
     A tab says where it is with api.place({view, item, sub}) whenever that changes, and reads api.placeWas() when it is mounted (its place in
     this window, else, in a window opened anew, the place of the window used last). view is a word the tab chooses (wall, open, week, …), item
     a file or entry of the tab (or ''), sub a few small values (at most 20 keys; numbers, booleans and strings up to 200 characters; 1 KB).
     Kept per window in sessionStorage fig.place:<editor folder> and, for a window opened anew, in localStorage fig.lastPlace:<editor folder>;
     both carry a fingerprint of the figures folder (12 hex digits of SHA-256 of its path), and a record of another folder is never used: it is
     removed, with the tabs' older "last file" keys. Every access is wrapped: a browser that keeps nothing only loses the place.
     The record says where, never what: a tab opens what it names through its own strict reading, as a click would; nothing is sent anywhere.
     api.placeAnchor(selector, attribute): the element of that kind at the top of the tab's view is kept too (spot) and scrolled to again.
     api.placeGone(item, label): the remembered item is no longer there: one plain line, and the place goes one level up (the wall). */
  const PLACE_DIR = location.pathname.replace(/[^/]*$/, '');
  const PLACE_S = 'fig.place:' + PLACE_DIR, PLACE_L = 'fig.lastPlace:' + PLACE_DIR, PLACE_F = 'fig.placeFolder:' + PLACE_DIR;
  const PLACE_OLD = ['fig.tab.workspace.last', 'fig.tab.labtools.where', 'fig.tab.documents.last', 'fig.tab.iconstudio.last'];   // the "last file of any window" keys these tabs kept before
  const PLACE_VIEW = /^[a-z][a-z0-9-]{0,23}$/, PLACE_ITEM = /^[A-Za-z0-9_][A-Za-z0-9_.\/ :@+()\-]{0,239}$/, PLACE_KEY = /^[A-Za-z][A-Za-z0-9_]{0,23}$/;
  const placeItemOk = s => typeof s === 'string' && PLACE_ITEM.test(s) && !/(^|\/)\.\.?(\/|$)|\/\//.test(s);
  const PLACE = { folder: null, loaded: false, fresh: true, mine: { tab: '', tabs: {} }, last: null, spot: {} };
  function placeSub(x) {   // -> a clean copy of sub, or {} when it is anything else
    if (x == null) return {};
    if (typeof x !== 'object' || Array.isArray(x)) return {};
    const ks = Object.keys(x); if (ks.length > 20) return {};
    const out = {};
    for (const k of ks) {
      const v = x[k]; if (!PLACE_KEY.test(k)) return {};
      if (typeof v === 'number') { if (!Number.isFinite(v)) return {}; out[k] = v; } else if (typeof v === 'boolean') out[k] = v;
      else if (typeof v === 'string') { if (v.length > 200) return {}; out[k] = v; } else return {};
    }
    return JSON.stringify(out).length > 1024 ? {} : out;
  }
  function placeClean(x) {   // -> {view, item, sub[, spot]} or null: strictly read (a record in storage may be anything)
    if (!x || typeof x !== 'object' || Array.isArray(x) || typeof x.view !== 'string' || !PLACE_VIEW.test(x.view)) return null;
    const item = x.item == null || x.item === '' ? '' : placeItemOk(x.item) ? x.item : null;
    if (item == null) return null;
    const c = { view: x.view, item, sub: placeSub(x.sub) };
    if (typeof x.spot === 'string' && x.spot.length <= 120 && placeItemOk(x.spot)) c.spot = x.spot;
    return c;
  }
  function placeRec(store, name) {   // -> {folder, tab, tabs} or null
    let j = null; try { const t = store.getItem(name); if (!t || t.length > 40000) return null; j = JSON.parse(t); } catch (e) { return null; }
    if (!j || typeof j !== 'object' || j.v !== 1 || !j.tabs || typeof j.tabs !== 'object' || Array.isArray(j.tabs)) return null;
    const tabs = {};
    for (const k of Object.keys(j.tabs).slice(0, 40)) { if (!parts.has(k)) continue; const c = placeClean(j.tabs[k]); if (c) tabs[k] = c; }
    return { folder: typeof j.folder === 'string' && /^[0-9a-f]{12}$/.test(j.folder) ? j.folder : '', tab: typeof j.tab === 'string' && parts.has(j.tab) ? j.tab : '', tabs };
  }
  const placeDrop = (store, name) => { try { if (store) store.removeItem(name); } catch (e) { /* this browser keeps nothing */ } };
  // the figures folder's fingerprint (the desktop server's folder; the website's storage place), then the records are read once
  const placeKnown = (async () => {
    await null;   // (after this file's first run: the parts are listed by then)
    let id = '';
    try {
      if (ON_WEB) { const c = window.SiliCoDrawWeb && window.SiliCoDrawWeb.storage && window.SiliCoDrawWeb.storage.current(); id = c ? 'web:' + String(c.kind || '') + ':' + String(c.name || '') : ''; }
      else if (typeof FILE_SYNC !== 'undefined' && FILE_SYNC) { const r = await Promise.race([fetch('api/storage?brief=1', { cache: 'no-store' }), new Promise(res => setTimeout(() => res(null), 3000))]); const j = r && r.ok ? await r.json() : null; id = j && typeof j.dir === 'string' ? j.dir : ''; }
    } catch (e) { id = ''; }
    try { PLACE.folder = id ? (await sha256(id)).slice(0, 12) : ''; } catch (e) { PLACE.folder = ''; }
    placeLoad();
  })().catch(() => { PLACE.folder = ''; placeLoad(); });
  function placeLoad() {
    if (PLACE.loaded) return; PLACE.loaded = true;
    const F = PLACE.folder;
    if (F) {   // another figures folder than the last time: what the old records name belongs to that folder
      let was = null; try { was = localStorage.getItem(PLACE_F); } catch (e) { was = null; }
      if (was !== F) { if (was) { placeDrop(localStorage_(), PLACE_L); for (const k of PLACE_OLD) placeDrop(localStorage_(), k); } try { localStorage.setItem(PLACE_F, F); } catch (e) { /* none */ } }
    }
    let s = placeRec(sessionStorage_(), PLACE_S);
    if (s && s.folder && F && s.folder !== F) { placeDrop(sessionStorage_(), PLACE_S); s = null; }
    let l = placeRec(localStorage_(), PLACE_L);
    if (l && (!F || l.folder !== F)) { if (F && l.folder && l.folder !== F) placeDrop(localStorage_(), PLACE_L); l = null; }
    PLACE.fresh = !s; PLACE.last = l;
    if (s) { for (const k of Object.keys(PLACE.mine.tabs)) s.tabs[k] = PLACE.mine.tabs[k]; PLACE.mine = { tab: PLACE.mine.tab || s.tab, tabs: s.tabs }; }
    say('place-read', '', { window: !!s, last: !!l, folder: !!F });
  }
  function sessionStorage_() { try { return window.sessionStorage || null; } catch (e) { return null; } }   // (reading the property itself throws where storage is blocked)
  function localStorage_() { try { return window.localStorage || null; } catch (e) { return null; } }
  function placeSave() {
    let t = ''; try { t = JSON.stringify({ v: 1, at: Date.now(), folder: PLACE.folder || '', tab: PLACE.mine.tab, tabs: PLACE.mine.tabs }); } catch (e) { return; }
    try { sessionStorage.setItem(PLACE_S, t); } catch (e) { /* a convenience only */ }
    try { localStorage.setItem(PLACE_L, t); } catch (e) { /* a convenience only */ }
  }
  // (fresh: this window had no record when it loaded; each of its tabs then starts where the window used last left it)
  const placeGet = k => { const c = PLACE.mine.tabs[k] || (PLACE.fresh && PLACE.last ? PLACE.last.tabs[k] : null); return c ? JSON.parse(JSON.stringify(c)) : null; };
  function placeShow(k) { const p = parts.get(k), c = PLACE.mine.tabs[k]; if (p && p.holder && c) p.holder.setAttribute('data-place', JSON.stringify({ view: c.view, item: c.item, sub: c.sub })); }
  function placePut(k, o) {   // -> whether it was taken
    const c = placeClean(o); if (!c) { say('place-refused', k); return false; }
    const old = PLACE.mine.tabs[k];
    if (old && old.view === c.view && old.item === c.item && old.spot && !c.spot) c.spot = old.spot;   // (the spot of the same view and item stays)
    const same = old && JSON.stringify(old) === JSON.stringify(c) && PLACE.mine.tab === k;
    PLACE.mine.tabs[k] = c; PLACE.mine.tab = k;
    placeShow(k);
    if (!same) placeSave();
    placeSpotGo(k);
    return true;
  }
  function placeGone(k, item, label) {
    const nm = String(label || String(item || '').split('/').pop().replace(/\.plan\.json$|\.json$/i, '') || 'That file').slice(0, 80);
    try { toast('“' + nm + '” is no longer here: renamed, moved to the trash or deleted'); } catch (e) { /* no toast in this page */ }
    say('place-gone', k, { item: String(item || '').slice(0, 80) });
    const c = PLACE.mine.tabs[k];
    try { sessionStorage.setItem('fig.tab.' + k + '.at', ''); } catch (e) { /* the wall's own key (see here()) */ }
    placePut(k, { view: c && !/^(open|wall)$/.test(c.view) ? c.view : 'wall', item: '', sub: {} });
  }
  // the spot: the element of the tab's kind (placeAnchor) at the top of what shows, kept when the page goes or the tab is left, scrolled to again
  function placeSpotNow(k) {
    const p = parts.get(k), a = p && p.anchor, c = PLACE.mine.tabs[k];
    if (!a || !c || !p.holder || !p.holder.isConnected || !p.mounted) return;
    let v = '', top = null;
    try {
      for (const e of p.body.querySelectorAll(a.sel)) {
        const r = e.getBoundingClientRect(); if (!r.height) continue;
        if (top == null) {   // the top of the box that scrolls these elements (a pane of the tab, else Home's page)
          let q = e.parentElement; while (q && q !== p.body.parentElement) { const o = getComputedStyle(q).overflowY; if ((o === 'auto' || o === 'scroll') && q.scrollHeight > q.clientHeight) break; q = q.parentElement; }
          const m = q && q !== p.body.parentElement ? q : document.getElementById('hmMain'); top = Math.max(0, m ? m.getBoundingClientRect().top : 0);
        }
        if (r.bottom > top + 8 && e.getAttribute(a.attr)) { v = String(e.getAttribute(a.attr)); break; }
      }
    } catch (e) { v = ''; }
    if (v && v.length <= 120 && placeItemOk(v)) c.spot = v; else delete c.spot;
    placeShow(k); placeSave();
  }
  function placeSpotGo(k) {   // once per page and tab: when the tab is back at the view and item that had a spot, that element is scrolled to the top
    const p = parts.get(k), w = PLACE.spot[k];
    if (!p || !p.anchor || !w || w.done || w.timer) return;
    const c = PLACE.mine.tabs[k]; if (!c || c.view !== w.view || c.item !== w.item) return;
    const t0 = Date.now();
    const stop = () => { w.done = true; clearInterval(w.timer); w.timer = 0; if (p.holder) for (const ev of ['wheel', 'pointerdown', 'keydown']) p.holder.removeEventListener(ev, stop, true); };
    for (const ev of ['wheel', 'pointerdown', 'keydown']) p.holder.addEventListener(ev, stop, true);   // the user moves first: nothing is scrolled under their hand
    w.timer = setInterval(() => {
      const now = PLACE.mine.tabs[k];
      if (!p.mounted || !now || now.view !== w.view || now.item !== w.item || Date.now() - t0 > 8000) return stop();
      let e = null; try { e = p.body.querySelector(p.anchor.sel.split(',').map(s => s.trim() + '[' + p.anchor.attr + '="' + CSS.escape(w.spot) + '"]').join(',')); } catch (x) { e = null; }
      if (!e || !e.getBoundingClientRect().height) return;
      try { e.scrollIntoView({ block: 'start' }); } catch (x) { /* none */ }
      say('place-spot', k, { spot: w.spot }); stop();
    }, 200);
  }
  addEventListener('pagehide', () => { for (const k of parts.keys()) placeSpotNow(k); });

  /* ---------- the parts ---------- */
  const parts = new Map();   // key -> {tab, state: idle|loading|ready|failed, def, holder, body, mounted, why, script}
  TABS.forEach(t => parts.set(t.key, { tab: t, state: 'idle', def: null, holder: null, body: null, mounted: false, why: '', script: null }));
  function apiFor(p) {
    const key = p.tab.key;
    return {
      key, title: p.tab.title, root: p.body,
      store: { where: store.where, url: a => storeUrl(key, a), read: store.read, list: store.list, trash: store.trash, write: (a, b, o) => store.write(a, b, Object.assign({ by: key }, o)), remove: (a, o) => store.remove(a, Object.assign({ by: key }, o)), restore: (a, o) => store.restore(a, Object.assign({ by: key }, o)),
        move: (a, b, o) => store.move(a, b, Object.assign({ by: key }, o)), purge: (a, o) => store.purge(a, Object.assign({ by: key }, o)), emptyTrash: (a, o) => store.emptyTrash(a, Object.assign({ by: key }, o)), follow: (a, l) => store.follow(a, l, { by: key }) },
      bus, editor, ui, sha256, sha256Sync: d => hex(sha256Sync(d)), rng, randomSeed, RNG_NAME, freeSpot, catchUp, testRef, slides: SLIDES,
      loadScript(name) {   // another file of this part: lib/silicodraw/tab-<key>-<name>.js (same rules as the part itself)
        if (!/^[a-z0-9\-]{1,40}$/.test(String(name))) return Promise.reject(new Error('loadScript: a name of a-z, 0-9 and -'));
        return addScript('lib/silicodraw/tab-' + key + '-' + name + '.js', PINS[key + '-' + name]);
      },
      has: k => parts.has(String(k)),   // (release of 2026-11-30) whether this copy has that tab: ask before offering a way to it
      // (item 54) where this tab is in this window: place({view, item, sub}) whenever that changes; placeWas() -> the place to come back to, or null
      place: o => placePut(key, o), placeWas: () => placeGet(key), placeGone: (item, label) => placeGone(key, item, label),
      placeAnchor(sel, attr) { if (typeof sel === 'string' && sel.length < 200 && /^[a-z][a-z0-9-]{0,40}$/.test(String(attr))) p.anchor = { sel, attr: String(attr) }; },
      show: k => showTab(k),   // open another tab -> a promise that resolves (true) once it is mounted, rejects when it cannot be opened
      use: k => useTab(k),   // another tab's own functions (its register's provides), its file loaded without its view when needed -> {name(...args)} or null (9.6)
      // the trust rule: what a tab placed in a figure is followed only where the user's record of placements says it was placed
      linkToken,
      // (item 46) this tab's view has panes that scroll on their own (true) or is one page (false); -> whether the panes fill the window now
      panes(on) { if (on !== undefined) { p.panes = !!on; layoutNow(p); } return !!(p.holder && p.holder.classList.contains('sdt-fill')); },
      links: {
        token: linkToken,
        state: (o, src) => linkState(o, key, src),   // 'ok' | 'copy' (recorded under another figure's name) | 'unknown' | 'none' (no token) | 'frozen'
        ok: (o, src) => linkState(o, key, src) === 'ok',
        record: (element, src, token) => recAdd([{ t: token, tab: key, src, el: element }]),   // after fig.add(..., {link: token}) of a placement
        ask: item => askAdd(key, item),   // {element, src, label}: one thing of the open figure that is not followed until the user says yes
        recorded: o => { const r = o && typeof o.link === 'string' && TOK_RE.test(o.link) ? REC.by.get(o.link) : null; return r && r.tab === key && r.file === curFile() && !frozenNow() ? r.src : ''; },   // (item 83 follow-up) the source the record holds for this element's token (this tab, this figure), '' if none: a source renamed inside SiliCoDraw shows here first
        where: src => recRead().then(R => R.list.filter(x => x.tab === key && x.src === src).map(x => ({ file: x.file, el: x.el }))),   // (2026-12-01) where this tab's placements from src are recorded: [{file, el}] (read only)
        renamedTo: name => renamedTo(name)   // (bug round bugdoc) the name a figure renamed inside SiliCoDraw in this browser has now, '' if none is known
      }
    };
  }
  /* the checks' reference files (made-up fixtures and reference values) lie in release/tests/tabs/ in the source folder and in tests/tabs/ in a
     release: a selfTest names one by its path under tabs/ and gets the one that is served. A file served in neither place is an error that names
     both (a selfTest reports it as a failed step, never as a skip). Only a server started with --test serves them. */
  const TEST_DIRS = ['release/tests/tabs/', 'tests/tabs/'];
  let testDir = '';
  async function testRef(rel, as) {   // -> the file's text, its parsed JSON (as 'json'), its bytes (as 'bytes') or {url} (as 'url')
    rel = String(rel || '');
    if (!/^[A-Za-z0-9_][A-Za-z0-9_.\-\/]{0,160}$/.test(rel) || /(^|\/)\.\.?(\/|$)|\/\//.test(rel)) throw new Error('testRef: a path under tests/tabs/, such as plan/plan-ref.json');
    const tried = [];
    for (const d of testDir ? [testDir].concat(TEST_DIRS.filter(x => x !== testDir)) : TEST_DIRS) {
      let r = null; try { r = await fetch(d + rel, { cache: 'no-store' }); } catch (e) { r = null; }
      tried.push(d + rel + (r ? ' (HTTP ' + r.status + ')' : ' (no answer)'));
      if (r && r.ok) { testDir = d; return as === 'json' ? r.json() : as === 'bytes' ? new Uint8Array(await r.arrayBuffer()) : as === 'url' ? { url: d + rel } : r.text(); }
    }
    throw new Error('the reference file tabs/' + rel + ' is not served here: ' + tried.join(', ') + '. The checks need a server started with --test.');
  }
  function addScript(src, pin) {
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.async = true;
      if (pin && /^https?:/.test(location.protocol)) { s.integrity = pin; s.crossOrigin = 'anonymous'; }
      s.onload = () => res(s); s.onerror = () => { s.remove(); rej(new Error('the file ' + src + ' could not be loaded (missing, or not the file pinned)')); };
      document.head.appendChild(s);
    });
  }
  function frame(p) {   // the tab's own element: kept while the page is open, put into Home's main area whenever the tab shows
    if (p.holder) return p.holder;
    addStyle();
    p.body = el('div', { class: 'sdt-body' });
    p.holder = el('section', { class: 'sdt', 'data-tab': p.tab.key }, [el('div', { class: 'sdt-head' }, [el('h1', { text: p.tab.title }), p.expEl = headNote(p, '')]), p.body]);
    p.holder.addEventListener('wheel', wheelGuard, { passive: false });
    return p.holder;
  }
  /* (item 46) panes: a tab says whether it has panes that scroll on their own (register's layout: 'panes', or api.ui.panes(on) when its view changes).
     They fill the window only when it is wide and tall enough; else they stack and the page scrolls as one. */
  const FILL_Q = '(min-width: 901px) and (min-height: 560px)';
  let fillMq = null; try { fillMq = matchMedia(FILL_Q); } catch (e) { fillMq = null; }
  const fillOk = () => !document.documentElement.classList.contains('phone') && (fillMq ? fillMq.matches : innerWidth > 900 && innerHeight >= 560);
  function layoutNow(p) {
    if (!p || !p.holder) return;
    const on = !!p.panes && fillOk() && p.holder.isConnected, m = document.getElementById('hmMain');
    if (p.holder.classList.contains('sdt-fill') !== on) { p.holder.classList.toggle('sdt-fill', on); say('layout', p.tab.key, { fill: on }); }
    if (m && p.holder.parentNode === m) { m.classList.toggle('sdt-hm-fill', on); if (on) m.scrollTop = 0; }
  }
  const layoutAll = () => { for (const p of parts.values()) if (p.holder && p.holder.isConnected) layoutNow(p); };
  try { if (fillMq && fillMq.addEventListener) fillMq.addEventListener('change', layoutAll); else addEventListener('resize', layoutAll); } catch (e) { addEventListener('resize', layoutAll); }
  try { new MutationObserver(layoutAll).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* none */ }
  // a tested tab (TABS' tested: true) has no notice: its "Not here yet" line, when it has one, is a plain muted line in the same place; a released one says "Experimental."
  function headNote(p, text) { return p.tab.tested ? el('p', { class: 'sdt-nyplain', 'data-sdt-notyet': '', hidden: !text || !SHOW_NY, text: String(text || '') }) : notice(text, !!p.tab.released); }
  function setNotYet(p, text) { frame(p); p.expEl.replaceWith(p.expEl = headNote(p, text)); }
  function showMsg(p, title, why, retry) {
    p.body.textContent = '';
    p.body.appendChild(el('div', { class: 'sdt-msg', role: 'alert' }, [el('h2', { text: title }), el('p', { text: 'Home, your figures and the other tabs work as before.' }), why ? el('p', { class: 'sdt-why', text: why }) : null,
      retry ? el('button', { type: 'button', text: 'Try again', onclick: () => { p.state = 'idle'; p.why = ''; open(p); } }) : null]));
  }
  function load(p) {
    p.state = 'loading'; say('load-start', p.tab.key);
    p.body.textContent = ''; p.body.appendChild(el('div', { class: 'sdt-loading', role: 'status', text: 'Loading…' }));
    const file = 'lib/silicodraw/tab-' + p.tab.key + '.js';
    const src = file + (p.tries ? '?t=' + p.tries : '');   // (item 66: t=<digits>, the one query the website's guard and worker let through for a program file; r= was refused there)
    p.tries = (p.tries || 0) + 1;
    const tm = setTimeout(() => { if (p.state === 'loading') fail(p, 'It took longer than ' + LOAD_MS / 1000 + ' seconds.'); }, LOAD_MS);
    addScript(src, PINS[p.tab.key]).then(s => {
      clearTimeout(tm); p.script = s;
      if (p.state !== 'loading') return;
      if (!p.def) return fail(p, 'Its file loaded but did not register the tab (an error in it? see the browser console).');
    }, e => { clearTimeout(tm); if (p.state !== 'loading') return; partStale(file, PINS[p.tab.key]).then(st => { if (p.state === 'loading') { if (st === 'offline') failOffline(p); else if (st) failStale(p, st); else fail(p, e.message); } }); });
  }
  /* (item 66) a part refused by its pin while the server has it: the server holds another version of SiliCoDraw than this page (a page left open
     over an update or an upload, or one opened from an older copy). Its bytes are fetched once more (a program file by its own address, nothing
     else in the request) and their SHA-384 compared with the pin: other bytes = another version, and only a reload brings the page and its parts
     together again; the tab says so with one Reload button instead of a "Try again" that can never work. No answer, or the pinned bytes: as before.
     A redirect instead of the file ('moved'): a sign-in in front of the site ran out (the test sites), and only a reload passes it again. */
  async function partStale(file, pin) {
    if (!pin || !/^sha384-/.test(pin) || !(window.crypto && crypto.subtle) || !/^https?:/.test(location.protocol)) return false;
    try {
      const r = await fetch(file, { cache: 'no-store', credentials: 'same-origin', redirect: 'manual' });
      if (r.type === 'opaqueredirect') return 'moved';
      if (!r.ok || r.redirected) return false;
      const d = new Uint8Array(await crypto.subtle.digest('SHA-384', await r.arrayBuffer()));
      let b = ''; for (let i = 0; i < d.length; i++) b += String.fromCharCode(d[i]);
      return 'sha384-' + btoa(b) !== pin ? 'stale' : false;
    } catch (e) { return ON_WEB && e && e.name === 'TypeError' ? 'offline' : false; }   // (item 40 phase 4) the website with no connection: the file was never kept (failOffline)
  }
  /* (item 40 phase 4) the website offline: a tab's code is kept by the offline copy only once the tab has been opened online (it is not fetched at the first
     visit, item 36), and again after an update that changed it. A tab never opened says so plainly, with Try again for when the connection is back. */
  function failOffline(p) {
    const why = 'SiliCoDraw keeps a tab for use without internet once it has been opened with a connection (and again after an update). Connect to the internet, then try again.';
    settle(p, 'mountWait', false, why); settle(p, 'regWait', false, why); p.state = 'failed'; p.why = why; p.offline = true; say('failed', p.tab.key, { why, offline: true });
    showMsg(p, 'The ' + p.tab.title + ' tab needs a connection the first time it is opened', why, true);
    const m = p.body.querySelector('.sdt-msg'); if (m) m.classList.add('sdt-offline');
  }
  function failStale(p, kind) {
    const moved = kind === 'moved';
    const why = moved ? 'The website answered with another address instead of the file of this tab, as a sign-in in front of the site does once it has run out.'
      : 'This page was opened before SiliCoDraw was updated, so the file of this tab no longer fits it.';
    settle(p, 'mountWait', false, why); settle(p, 'regWait', false, why); p.state = 'failed'; p.why = why; p.stale = true; say('failed', p.tab.key, { why, stale: true });
    console.warn('SiliCoDraw tabs: ' + p.tab.title + ': ' + (moved ? 'its file was answered with a redirect' : 'another version of the program is on the server than this page') + ' (' + why + ')');
    p.body.textContent = '';
    p.body.appendChild(el('div', { class: 'sdt-msg sdt-stale', role: 'alert' }, [el('h2', { text: moved ? 'The ' + p.tab.title + ' tab could not be opened' : 'A new version of SiliCoDraw is ready' }),
      el('p', { text: why + (moved ? ' Reload the page to sign in again.' : ' Reload the page to use the new version.') + ' Your figures and files are not changed.' }),
      el('button', { type: 'button', text: 'Reload', onclick: () => location.reload() })]));
  }
  // waiting for a part to be mounted (api.show) or registered (a load without a view, for a figure that holds something of the tab)
  function settle(p, list, ok, why) { const w = p[list]; p[list] = null; if (w) for (const x of w) { clearTimeout(x.tm); ok ? x.res(true) : x.rej(new Error(why || 'the tab could not be opened')); } }
  function waitFor(p, list, done) { return new Promise((res, rej) => { if (done()) return res(true); const x = { res, rej }; x.tm = setTimeout(() => { p[list] = (p[list] || []).filter(y => y !== x); rej(new Error('The ' + p.tab.title + ' tab did not open within ' + (LOAD_MS / 1000 + 5) + ' seconds')); }, LOAD_MS + 5000); (p[list] || (p[list] = [])).push(x); }); }
  function showTab(k) { const p = parts.get(k); if (!p) return Promise.reject(new Error('no tab with the key ' + k)); const w = waitFor(p, 'mountWait', () => p.mounted); homeShow('tab-' + k); return w; }
  function fail(p, why) { settle(p, 'mountWait', false, why); settle(p, 'regWait', false, why); p.state = 'failed'; p.why = why; say('failed', p.tab.key, { why }); console.warn('SiliCoDraw tabs: ' + p.tab.title + ': ' + why); showMsg(p, 'The ' + p.tab.title + ' tab could not be opened.', why, true); }
  function mount(p) {
    if (p.mounted) return;
    if (!PLACE.loaded) { if (!p.placeWait) { p.placeWait = true; placeKnown.then(() => { p.placeWait = false; if (p.holder && p.holder.isConnected && HOME.on && HOME.sec === 'tab-' + p.tab.key) open(p); }); } return; }   // (item 54) the place records are read first (at most 3 s)
    { const w = placeGet(p.tab.key); if (w && w.spot && !PLACE.spot[p.tab.key]) PLACE.spot[p.tab.key] = { view: w.view, item: w.item, spot: w.spot }; }
    p.body.textContent = '';
    try { p.def.mount(p.body, apiFor(p)); p.mounted = true; say('mounted', p.tab.key); settle(p, 'mountWait', true); placeShow(p.tab.key); placeSpotGo(p.tab.key); }
    catch (e) { console.error('SiliCoDraw tabs: ' + p.tab.title + ' failed to start', e); p.state = 'failed'; p.why = String(e && e.message || e); showMsg(p, 'The ' + p.tab.title + ' tab ran into a problem.', p.why, true); p.mounted = false; settle(p, 'mountWait', false, p.why); }
  }
  // (item 40 phases 2 and 3) the website: where the tabs' files are, said in the tab's heading (a linked folder holds them; a cloud service does not)
  function placeNote(p) {
    if (!ON_WEB || !p.holder) return;
    let c = null, pl = null; try { c = window.SiliCoDrawWeb.storage.current(); pl = window.SiliCoDrawWeb.tabFiles.place ? window.SiliCoDrawWeb.tabFiles.place() : null; } catch (e) { c = null; }
    // (phase 3) the storage script says where they are now: a linked folder holds them (or cannot be reached), a cloud service does not
    const want = pl ? String(pl.note || '') : c && c.kind && c.kind !== 'browser' ? 'Kept in this browser only: ' + (c.name || 'the place you chose') + ' holds the figures, not the files of these tabs.' : '';
    let n = p.holder.querySelector('.sdt-place');
    firstNote(p, !want && (!pl || pl.kind === 'browser') && !(c && c.kind && c.kind !== 'browser'));
    if (!want) { if (n) n.remove(); return; }
    if (!n) { n = el('div', { class: 'sdt-stats sdt-place', role: 'note' }); p.holder.querySelector('.sdt-head').after(n); }
    n.textContent = want;
  }
  /* (item 40 phase 4) the website, files in this browser: one line on the first tab opened, until it is dismissed (once for every tab, remembered in this
     browser): where the files are and that clearing the site's data removes them. A folder or a cloud service has its own line above (placeNote). */
  const FIRST_KEY = 'fig.tabs.webKept';
  let firstGone = false;
  const FIRST_TEXT = 'The files of this tab are kept in this browser only and are never sent to the website. Clearing this site\'s data in your browser deletes them, so now and then save a copy with Save all figures to a folder… in the File menu (it takes these files too).';
  function firstNote(p, want) {
    let gone = firstGone; try { gone = gone || localStorage.getItem(FIRST_KEY) === '1'; } catch (e) { /* no storage: dismissed for this page only */ }
    let n = p.holder.querySelector('.sdt-first');
    if (!want || gone) { if (n) n.remove(); return; }
    if (n) return;
    n = el('div', { class: 'sdt-stats sdt-first', role: 'note', style: { display: 'flex', gap: '10px', alignItems: 'baseline', flexWrap: 'wrap' } }, [el('span', { text: FIRST_TEXT, style: { flex: '1 1 320px', minWidth: '0' } }),
      el('button', { type: 'button', 'data-act': 'first-ok', text: 'Got it', onclick: () => { firstGone = true; try { localStorage.setItem(FIRST_KEY, '1'); } catch (e) { /* this page only */ } for (const x of document.querySelectorAll('.sdt-first')) x.remove(); say('first-note-gone', p.tab.key); } })]);
    p.holder.querySelector('.sdt-head').after(n); say('first-note', p.tab.key);
  }
  function open(p) {
    frame(p); placeNote(p);
    if (p.state === 'idle') load(p);
    else if (p.state === 'ready') { mount(p); if (p.mounted && typeof p.def.show === 'function') try { p.def.show(); } catch (e) { console.warn(e); } }
    else if (p.state === 'failed' && !p.body.firstChild) showMsg(p, 'The ' + p.tab.title + ' tab could not be opened.', p.why, true);
  }
  function register(def) {
    if (!def || typeof def !== 'object') throw new Error('register({key, title, notYet, mount, unmount})');
    const p = parts.get(def.key);
    if (!p) throw new Error('register: no tab with the key ' + def.key + ' (the loader lists them: TABS)');
    if (typeof def.mount !== 'function') throw new Error('register: mount(root, api) is missing');
    if (p.def && p.state === 'ready') { console.warn('SiliCoDraw tabs: ' + def.key + ' registered twice; the second is ignored'); return; }
    p.def = def; p.state = 'ready'; say('registered', def.key); settle(p, 'regWait', true);
    if (p.panes === undefined) p.panes = def.layout === 'panes';
    frame(p); setNotYet(p, def.notYet); layoutNow(p);
    if (HOME.on && HOME.sec === 'tab-' + def.key && p.holder.isConnected) open(p);
  }
  function unmount(p) {
    if (!p.mounted) return;
    p.mounted = false;
    try { if (typeof p.def.unmount === 'function') p.def.unmount(); } catch (e) { console.warn('SiliCoDraw tabs: unmount of ' + p.tab.key, e); }
    p.body.textContent = ''; urlsDrop(p.tab.key); say('unmounted', p.tab.key);
  }

  for (const t of TABS) {
    const p = parts.get(t.key);
    HOME_SECTIONS.push({
      id: 'tab-' + t.key, label: t.nav || t.title, pre: t.tested ? '' : '(experimental)', icon: ICON[t.key], tab: true,
      render(main) {   // Home's frame calls this each time it draws the section; the tab's element is kept, so the part keeps its state
        main.appendChild(frame(p)); layoutNow(p); open(p);
        return () => { placeSpotNow(t.key); main.classList.remove('sdt-hm-fill'); if (p.holder && p.holder.parentNode) p.holder.remove(); if (p.holder) p.holder.classList.remove('sdt-fill'); if (p.mounted && typeof p.def.hide === 'function') try { p.def.hide(); } catch (e) { console.warn(e); } };
      },
      key(e, ctx, typing) {   // the part's key handler: onKey(e, typing) (assembly fix: `key` is the tab's key text; a part that put a function there still works)
        if (!p.mounted || !p.def) return false;
        const h = typeof p.def.onKey === 'function' ? p.def.onKey : typeof p.def.key === 'function' ? p.def.key : null;
        if (h && h.call(p.def, e, typing)) return true;
        // escCloses: 'twice' (requests iconstudio 4): in a tab that draws, the first Esc that the tab did not use only says so; the second within 2 s closes Home
        if (e.key === 'Escape' && !typing && p.def.escCloses === 'twice' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const now = Date.now(); if (now - (p.escAt || 0) > 2000) { p.escAt = now; try { toast('Press Esc again to close Home'); } catch (x) { /* none */ } return true; }
          p.escAt = 0;
        }
        return false;
      },
      reset() { unmount(p); },   // Home closes: the part saves what it holds and lets go (it is mounted again the next time)
      // (item 108) work the part cannot save by itself (its register's unsaved() -> {title, msg, ok, discard} or null): Home asks before it leaves the section (homeLeaveOk)
      unsaved() { if (!p.mounted || !p.def || typeof p.def.unsaved !== 'function') return null; try { return p.def.unsaved() || null; } catch (e) { return null; } }
    });
  }
  try { if (typeof HOME !== 'undefined' && HOME.on) homeNav(); } catch (e) { /* Home not drawn yet */ }
  // (item 54) a reload on a tab: the editor's start kept the tab's section (HOME.secWant), which was not listed yet when Home was set up; it is
  // shown now. A tab this copy does not have leaves Home where it is (Figures).
  try {
    const w = typeof HOME !== 'undefined' && typeof HOME.secWant === 'string' ? HOME.secWant : '';
    if (w) { HOME.secWant = ''; if (parts.has(w.slice(4))) { say('place-section', w.slice(4)); if (HOME.on) homeGo(w); else HOME.sec = w; } }
  } catch (e) { console.warn('SiliCoDraw tabs: the tab shown before the reload could not be shown again', e); }

  /* ---------- figures: a hook so that what a tab placed in a figure follows in every figure, also one opened without the tab ----------
     The editor calls figureEvent('opened' | 'changed' | 'saved', {file, kind, ids}) (tabsFig in figure-editor.html): 'opened' once the open figure is read,
     'changed' after an edit from outside was taken in (kind 'file') or a gantt bar was dragged (kind 'gantt-moved', ids), 'saved' after each save.
     Item 36's rule holds: a tab's file is fetched for this only when the figure holds something of that tab, decided here from the elements'
     link fields (LINKS: no tab file is read to decide); a figure with nothing of theirs fetches nothing. A tab's register() may give
     onFigure(api, {what, file, kind, ids}): it is called for 'opened' and 'changed' without mounting the tab (no view; the tab keeps its own
     state for it), after the bus message. Bus topics: figure:opened {file}, figure:changed {file, kind, ids}, figure:gantt-moved {file, ids}. */
  const PATH_OK = v => typeof v === 'string' && v.length <= 200 && !v.includes('..');
  const LINKS = {
    workspace: o => o.type === 'dplot' && typeof o.dataPlot === 'string' && o.dataPlot !== '' && typeof o.dataSet === 'string' && o.dataSet !== '',   // a plot placed from the Data workspace
    tables: o => o.type === 'custom' && (PATH_OK(o.source) && /^tables\//.test(o.source) || typeof o.svg === 'string' && o.svg.includes('SiliCoDraw table file: tables/')),   // a placed table (the drawing's own mark for those placed before source)
    labtools: o => o.type === 'custom' && PATH_OK(o.source) && /^lab\/layouts\//.test(o.source),   // a plate layout
    schedule: o => o.type === 'gantt' && typeof o.schedule === 'string' && /^lab\//.test(o.schedule),   // a linked schedule chart
    posters: o => o.type === 'custom' && figSrc(o) !== ''   // (item 83) a figure placed live from another figure file (its source: that file's name, at the folder's top level)
  };
  function figSrc(o) { try { return typeof figLinkOk === 'function' && figLinkOk(o.source) ? o.source : ''; } catch (e) { return ''; } }
  const figObjs = () => { try { return typeof objsAll === 'function' && typeof scene !== 'undefined' ? objsAll(scene) : []; } catch (e) { return []; } };
  function linked() { const m = new Map(); for (const o of figObjs()) for (const k of Object.keys(LINKS)) { let hit = false; try { hit = parts.has(k) && LINKS[k](o); } catch (e) { hit = false; } if (hit) { if (!m.has(k)) m.set(k, []); m.get(k).push(o.id); } } return m; }
  // (usability check 2, 2026-11-28) a tab's own functions for another tab: register({provides: {name(api, ...args)}}); api.use(key) loads that tab's
  // file without its view only when asked (log load-for-use) and gives each function with the tab's own api first. Used for the Data workspace's kept rows
  // (one definition: a table from a data set leaves out what the analysis excludes). -> a frozen {name(...args)}, or null (no such tab, not loaded, nothing given)
  async function useTab(k) {
    const p = parts.get(String(k)); if (!p) return null;
    if (!(await loadQuiet(p, 'load-for-use'))) return null;
    const s = p.def && p.def.provides; if (!s || typeof s !== 'object') return null;
    const A = apiFor(p), out = {};
    for (const [n, f] of Object.entries(s)) if (typeof f === 'function') out[n] = (...x) => f.apply(p.def, [A].concat(x));
    return Object.freeze(out);
  }
  function loadQuiet(p, why) {   // the part's file, without its view (it is not mounted)
    if (p.state === 'ready') return Promise.resolve(true);
    if (p.state === 'failed') return Promise.resolve(false);
    const w = waitFor(p, 'regWait', () => p.state === 'ready');
    if (p.state === 'idle') { frame(p); load(p); say(why || 'load-for-figure', p.tab.key); }
    return w.catch(() => false);
  }
  let opened = null;
  const curFile = () => { try { return typeof FILE === 'string' ? FILE : ''; } catch (e) { return ''; } };
  const frozenNow = () => { try { return typeof figFrozen === 'function' && !!figFrozen(); } catch (e) { return false; } };

  /* ---------- the trust rule (2026-11-27 evening) ----------
     Nothing of the user's own files flows into a figure unless the user's side holds a record that this thing was placed in this figure, or the
     user says yes. A figure file is untrusted input: its fields can claim anything (a data set's name, a table's path, an element id). So each
     placement carries a random token (the element's `link` field, linkToken) and the record of placements, assets/tabs__links.json, kept by this
     loader only (no tab and no backup writes it: the store refuses assets/tabs__*), lists for each token the tab, the source, the figure's file
     name and the element. A tab follows an element of the open figure only when linkState says 'ok': its token is recorded, for that tab and
     source, under this figure's name. A Save-as copy ('copy'), a figure from someone else or from before the rule ('unknown', 'none') is asked
     about: one quiet line per figure open for all tabs (askShow), "Update from my files" gives each of those elements a fresh token, records it
     under this figure's name and lets the tabs bring them up to date as one step with Undo; "Not now" holds until the figure is opened again.
     A figure frozen as submitted (figFrozen) is never asked about or updated. A rename the editor performs moves the records along (figureRenamed). */
  const LINKS_FILE = LINKS_NAME, REC_CAP = 20000;
  const REC = { list: [], by: new Map(), at: 0 };
  const recOk = x => !!x && typeof x === 'object' && typeof x.t === 'string' && TOK_RE.test(x.t) && typeof x.tab === 'string' && parts.has(x.tab) && typeof x.src === 'string' && x.src.length > 0 && x.src.length <= 600 && typeof x.file === 'string' && x.file.length > 0 && x.file.length <= 300 && typeof x.el === 'string' && x.el.length <= 80;
  const recLine = x => ({ t: x.t, tab: x.tab, src: x.src, file: x.file, el: x.el, at: typeof x.at === 'string' ? x.at.slice(0, 40) : '' });
  function recSet(list) { REC.list = list; REC.by = new Map(); for (const x of list) REC.by.set(x.t, x); REC.at = Date.now(); }
  async function recFetch() {
    const r = await getRaw(LINKS_FILE); let j = null, t = '';
    if (r) { t = await r.text(); if (t.length > 8e6) throw new Error('the record of placements is too big to read'); try { j = JSON.parse(t); } catch (e) { j = null; } }
    const L = j && Array.isArray(j.links) ? j.links.slice(-REC_CAP).filter(recOk).map(recLine) : [];
    if (t.trim() && !(j && typeof j === 'object' && !Array.isArray(j) && Array.isArray(j.links))) L.bad = t;   // (fuposter) a record that cannot be read: recChange keeps its text first
    return L;
  }
  /* (fuposter, 2026-12-10; the owner's answer to the digest's question 3) a record of placements that cannot be read is still replaced at the next change (it gives
     no trust: every placement is asked about again), but its text is first kept as a DEAD copy in lab/trash/ of the figures folder, as the store's own list is
     (ixKeep), once per text, and a lasting note names where. Dead: no trash entry names it, so nothing in SiliCoDraw puts it back, and trust is never read from
     it (only LINKS_FILE is read); it is there for the user's own look, and it goes into backups like the rest of lab/trash/. */
  const recKept = new Set();
  async function recKeep(t) {
    const h = hashOf(t); if (recKept.has(h)) return; recKept.add(h);
    const keep = 'lab/trash/' + new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '') + '-' + randomSeed().slice(0, 6) + '/assets--tabs-links.json';
    try { await put(where(keep), t); } catch (e) { console.warn('SiliCoDraw tabs: the record of placements could not be read, and its text could not be kept either', e); return; }
    const msg = 'The record of where the Home tabs placed things in figures could not be read (' + (jsonCut(t) ? 'it is cut off' : 'it is not valid JSON') + '), so a new record was started. Its text is kept as ' + keep + ' in your figures folder, for your own look only: SiliCoDraw never takes trust from it, so figures with things placed from the tabs ask once more before they follow your files.';
    console.warn('SiliCoDraw tabs: ' + msg); say('links-unreadable', '', { kept: keep }); try { catchUp(msg); } catch (x) { /* no note in this page */ }
  }
  async function recRead() { if (!serverOk()) { recSet([]); return REC; } try { recSet(await recFetch()); } catch (e) { console.warn('SiliCoDraw tabs: the record of placements was not read', e); } return REC; }
  let recQ = Promise.resolve();
  // the record changed by fn, then read back (as the store index: a line another window wrote meanwhile is kept, this change made again on it; 3 tries)
  function recChange(fn, holds) {
    return (recQ = recQ.then(async () => {
      for (let i = 0; i < 3; i++) {
        const L = await recFetch(); if (L.bad) await recKeep(L.bad); fn(L); const keep = L.slice(-REC_CAP);
        await post(LINKS_FILE, JSON.stringify({ v: 1, about: 'Where the Home tabs placed things in figures (the trust rule): kept by SiliCoDraw, do not edit', links: keep }, null, 0));
        const back = await recFetch(); recSet(back); if (holds(back)) return true;
        await new Promise(r => setTimeout(r, 40 + 80 * i));
      }
      console.warn('SiliCoDraw tabs: the record of placements was changed by another window at the same moment; a placement may be asked about again');
      return false;
    }).catch(e => { console.warn('SiliCoDraw tabs: the record of placements was not written', e); return false; }));
  }
  function recAdd(items) {
    const F = curFile(), now = new Date().toISOString();
    const L = items.map(x => recLine(Object.assign({ file: F, at: now }, x))).filter(recOk);
    if (!L.length) return Promise.resolve(false);
    if (!serverOk()) return Promise.resolve(false);
    for (const x of L) REC.by.set(x.t, x);   // (known at once in this page; the file follows)
    return recChange(list => { for (const x of L) if (!list.some(y => y.t === x.t)) list.push(x); }, list => L.every(x => list.some(y => y.t === x.t && y.file === x.file)));
  }
  function linkState(o, tab, src) {
    if (frozenNow()) return 'frozen';
    if (!o || typeof o.link !== 'string' || !TOK_RE.test(o.link)) return 'none';
    const r = REC.by.get(o.link);
    if (!r || r.tab !== tab || r.src !== String(src)) return 'unknown';
    return r.file === curFile() ? 'ok' : 'copy';
  }
  // a rename the editor performs itself (the open figure, or one in Home's list): the records of that figure follow it. A copy adds nothing.
  // (item 83 follow-up, 2026-12-05) A figure file is also a SOURCE: a figure placed live (tab FIG_SRC_TABS: Posters' part, also in a presentation) is
  // recorded with src = that figure's file. Those records are re-pointed to the new name here (the token stays), and figure:renamed is sent; the placement
  // in the poster still names the old file until the poster is open: its tab then sees the record name the new one (links.recorded) and re-points the
  // element in one undo step. Only renames done inside SiliCoDraw are known; a file renamed in the folder shows as missing ("Choose its file…").
  const FIG_SRC_TABS = new Set(['posters']);
  /* (bug round bugdoc) a figure placed in a DOCUMENT is named by its file in the document's own file (no token, no record), and a document is read
     only when it is opened, long after the rename (a File-menu rename even loads the page anew). So each rename done inside SiliCoDraw is also kept
     in this browser (localStorage fig.renamed:<editor folder>, the last 200, each with the figures folder's fingerprint): renamedTo(name) gives the
     name a figure has now, following renames made one after another, or '' when none is known for this folder. A convenience only (another computer,
     a rename in the file browser and a browser that keeps nothing are not known: the document then says the figure is missing, with Choose its file…). */
  const REN_L = 'fig.renamed:' + PLACE_DIR, REN_CAP = 200, REN_NAME = /^[^\/\u0000-\u001f]{1,300}$/;
  function renRead() { let L = null; try { L = JSON.parse(localStorage.getItem(REN_L) || 'null'); } catch (e) { L = null; } return Array.isArray(L) ? L.filter(x => x && typeof x.f === 'string' && typeof x.from === 'string' && typeof x.to === 'string' && REN_NAME.test(x.from) && REN_NAME.test(x.to)).slice(-REN_CAP) : []; }
  function renKeep(from, to) { if (!PLACE.folder || !REN_NAME.test(from) || !REN_NAME.test(to)) return; const L = renRead(); L.push({ f: PLACE.folder, from, to, at: new Date().toISOString().slice(0, 19) }); try { localStorage.setItem(REN_L, JSON.stringify(L.slice(-REN_CAP))); } catch (e) { /* a convenience only */ } }
  function renamedTo(name) {
    let n = String(name || ''); if (!n || !PLACE.folder) return '';
    const L = renRead().filter(x => x.f === PLACE.folder), seen = new Set([n]);
    for (let i = 0; i < 20; i++) { let nx = ''; for (const x of L) if (x.from === n) nx = x.to; if (!nx || seen.has(nx)) break; seen.add(nx); n = nx; }   // the last rename of each name wins; a loop stops
    return n === String(name) ? '' : n;
  }
  function figureRenamed(from, to) {
    from = String(from || ''); to = String(to || '');
    if (from && to && from !== to) renKeep(from, to);
    if (!from || !to || from === to || !serverOk()) return Promise.resolve(false);
    const t = new Promise(r => setTimeout(() => r(false), 4000));   // (the rename never waits longer than this for the record)
    const src = x => FIG_SRC_TABS.has(x.tab) && x.src === from;
    const w = recChange(list => { for (const x of list) { if (x.file === from) x.file = to; if (src(x)) x.src = to; } }, list => !list.some(x => x.file === from || src(x)));
    w.then(ok => { if (ok) bus.emit('figure:renamed', { from, to }); }).catch(() => { /* said by recChange */ });
    return Promise.race([w, t]);
  }

  // the one quiet line: "This figure has 3 things linked to your files (...). They were not placed in this file on this computer."
  const ASK = { file: '', items: [], no: new Set(), bar: null, wait: false };
  function askAdd(tab, item) {
    if (!item || typeof item.element !== 'string' || frozenNow()) return;
    const F = curFile(); if (ASK.file !== F) { ASK.file = F; ASK.items = []; }
    if (ASK.items.some(x => x.tab === tab && x.element === item.element)) return;
    ASK.items.push({ tab, element: item.element.slice(0, 80), src: String(item.src || '').slice(0, 600), label: String(item.label || 'a thing of ' + tab).slice(0, 160) });
  }
  const ASK_CSS = '.sdt-askmark{display:inline-block;width:7px;height:7px;margin-left:6px;border-radius:50%;background:var(--accent);vertical-align:middle;flex:none}.sdt-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.sdt-ask{position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:9000;display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;max-width:min(760px,calc(100vw - 32px));box-sizing:border-box;padding:8px 12px;border:1px solid var(--line-strong);border-radius:10px;background:var(--panel);color:var(--ink);font-size:13px;line-height:1.4;box-shadow:0 4px 18px rgba(0,0,0,.18)}.sdt-ask span{flex:1 1 260px;min-width:0;overflow-wrap:anywhere}.sdt-ask button{font:inherit;padding:4px 10px;border-radius:6px;border:1px solid var(--line-strong);background:var(--btn);color:var(--ink);cursor:pointer}.sdt-ask button.sdt-yes{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}';
  function askHide() { if (ASK.bar) { ASK.bar.remove(); ASK.bar = null; } }
  /* (usability check 2, finding 6, 2026-11-28) the line belongs to the figure: while Home, a dialog (Home's or the editor's) or the Quit page is in front,
     it waits (it covered Tables' Add column and stayed sharp over the Quit dialog); a small mark on "Back to <figure>" says something waits there, and the
     line shows as soon as the figure is in view again. The catch-up note (catchUp) waits behind a dialog the same way (it stays over Home: it tells what a
     tab there just did to the figure). */
  const modalUp = () => !!document.querySelector('#modal:not([hidden]), #quitPage:not([hidden])');
  const figHidden = () => document.documentElement.classList.contains('home-on') || modalUp();
  const askPending = () => ASK.file === curFile() && ASK.items.length > 0 && !ASK.no.has(ASK.file) && !frozenNow();
  function askMark() {   // the mark on Home's "Back to <figure>" while the line waits
    const b = document.getElementById('hmBack'); if (!b) return;
    let m = b.querySelector('.sdt-askmark'); const on = ASK.wait && askPending();
    if (on && !m) { askStyle(); b.appendChild(m = el('span', { class: 'sdt-askmark', 'data-sdt-askmark': '' }, [el('span', { class: 'sdt-vh', text: ' (a question about things linked to your files waits in the figure)' })])); }
    else if (!on && m) m.remove();
    if (m) m.title = 'This figure has ' + ASK.items.length + (ASK.items.length === 1 ? ' thing' : ' things') + ' linked to your files: back in the figure, a line asks whether to update ' + (ASK.items.length === 1 ? 'it' : 'them');
  }
  const askStyle = () => { if (!document.querySelector('style[data-sdt="ask"]')) document.head.appendChild(el('style', { 'data-sdt': 'ask', text: ASK_CSS })); };
  let viewObs = null;
  function viewWatch() {   // Home opening and closing (html.home-on), a dialog (#modal's hidden) and the Quit page coming and going
    if (viewObs || typeof MutationObserver !== 'function') return;
    viewObs = new MutationObserver(() => { try { viewChanged(); } catch (e) { console.warn('SiliCoDraw tabs: view', e); } });
    viewObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    if (document.body) viewObs.observe(document.body, { childList: true });
    const m = document.getElementById('modal'); if (m) viewObs.observe(m, { attributes: true, attributeFilter: ['hidden'] });
  }
  let viewWas = '';
  function viewChanged() {
    const now = (figHidden() ? 'h' : 'f') + (modalUp() ? 'm' : ''), q = document.getElementById('quitPage'); if (q && !q.dataset.sdtSeen) { q.dataset.sdtSeen = '1'; viewObs.observe(q, { attributes: true, attributeFilter: ['hidden'] }); }
    if (now === viewWas) return; viewWas = now;
    if (ASK.bar && figHidden()) { askHide(); ASK.wait = true; }
    else if (ASK.wait && !figHidden()) { ASK.wait = false; askShow(); }
    askMark(); catchView();
  }
  function askShow() {
    const F = curFile();
    if (ASK.file !== F || !ASK.items.length || ASK.no.has(F) || frozenNow()) { askHide(); ASK.wait = false; askMark(); return; }
    viewWatch();
    if (figHidden()) { askHide(); ASK.wait = true; askMark(); say('ask-waits', '', { n: ASK.items.length }); return; }   // (finding 6: shown when the figure is in view again)
    ASK.wait = false; askMark();
    askStyle();
    const n = ASK.items.length, labels = [...new Set(ASK.items.map(x => x.label))], shown = labels.slice(0, 4).join(', ') + (labels.length > 4 ? ', and ' + (labels.length - 4) + ' more' : '');
    const text = 'This figure has ' + n + (n === 1 ? ' thing' : ' things') + ' linked to your files (' + shown + '). ' + (n === 1 ? 'It was' : 'They were') + ' not placed in this file ' + (ON_WEB ? 'here' : 'on this computer') + '.';   // (item 40 phase 4, design 4.1: on the website the record of placements is this browser's, so "here")
    askHide();
    ASK.bar = el('div', { class: 'sdt-ask', role: 'status', 'data-sdt-ask': String(n) }, [el('span', { text }),   // (text only: the names come from the figure)
      el('button', { type: 'button', class: 'sdt-yes', 'data-ask': 'yes', text: 'Update from my files', onclick: () => askAccept().catch(e => console.warn('SiliCoDraw tabs: not updated', e)) }),
      el('button', { type: 'button', 'data-ask': 'no', text: 'Not now', onclick: () => { ASK.no.add(F); ASK.items = []; askHide(); askMark(); say('ask-not-now', '', { n }); } })]);
    document.body.appendChild(ASK.bar); say('ask', '', { n });
  }
  async function askAccept() {
    const F = curFile(), items = ASK.file === F ? ASK.items.splice(0) : []; askHide(); ASK.wait = false; askMark();
    if (!items.length || frozenNow() || !window.fig) return;
    const f = window.fig, now = new Date().toISOString(), recs = [], still = () => curFile() === F && !frozenNow();   // (review A7: the figure asked about, still open and not frozen)
    const run = async () => {
      for (const it of items) { const t = linkToken(); try { f.update(it.element, { link: t }); recs.push({ t, tab: it.tab, src: it.src, el: it.element, file: F, at: now }); } catch (e) { /* gone meanwhile */ } }
      if (recs.length) await recAdd(recs);
      for (const k of new Set(recs.map(x => x.tab))) {
        const p = parts.get(k); if (!p || !(await loadQuiet(p)) || typeof p.def.onFigure !== 'function') continue;
        if (!still()) { say('figure-event-dropped', k, { file: F, event: 'confirmed' }); return; }
        try { await p.def.onFigure(apiFor(p), { what: 'confirmed', file: F, ids: recs.filter(x => x.tab === k).map(x => x.el) }); say('on-figure', k, { event: 'confirmed' }); } catch (e) { console.warn('SiliCoDraw tabs: ' + p.tab.title + ' could not bring the figure up to date', e); }
      }
    };
    if (typeof f.batch === 'function') await f.batch(run, 'Updated from your files'); else await run();
    say('ask-yes', '', { n: recs.length });
    const msg = recs.length + (recs.length === 1 ? ' thing' : ' things') + ' in this figure now follow your files';
    try { if (typeof undo === 'function') catchUp(msg, 'Undo', () => undo()); else toast(msg); } catch (e) { /* none */ }   // (the lasting note: the next message no longer pushes it away)
  }

  let figQ = Promise.resolve();
  function figureEvent(what, info) { return (figQ = figQ.then(() => figureEventNow(what, info)).catch(e => console.warn('SiliCoDraw tabs: figure event', e))); }
  async function figureEventNow(what, info) {
    info = Object.assign({}, info || {}); const file = String(info.file || curFile());
    // (review A7) an event runs from a queue: it is judged for the figure it is about (info.file), and dropped when that is no longer the open figure
    const here = () => file === curFile();
    if (!here()) { say('figure-event-dropped', '', { file, event: what }); return; }
    if (what === 'opened') { if (opened === file) return; opened = file; ASK.no.delete(file); }
    const msg = { file }; if (info.kind) msg.kind = String(info.kind); if (Array.isArray(info.ids)) msg.ids = info.ids.map(String).slice(0, 200);
    bus.emit(what === 'opened' ? 'figure:opened' : 'figure:changed', msg);
    if (msg.kind === 'gantt-moved') bus.emit('figure:gantt-moved', msg);
    if (what === 'saved') return;
    const L = linked(); say('figure-' + what, '', { file, linked: [...L.keys()] });
    if (frozenNow()) { askHide(); say('figure-frozen', '', { file }); return; }   // a figure frozen as submitted keeps what it shows: no tab is asked to follow
    if (L.size) await recRead();
    if (ASK.file !== file) { ASK.file = file; ASK.items = []; }
    for (const p of parts.values()) {
      const k = p.tab.key, mine = L.get(k);
      if (!mine && !(p.state === 'ready' && p.mounted)) continue;   // nothing of this tab in the figure, and not open: its file is never fetched for it
      if (!(await loadQuiet(p))) continue;
      if (typeof p.def.onFigure !== 'function') continue;
      if (!here() || frozenNow()) { say('figure-event-dropped', k, { file, event: what }); return; }   // (review A7: the figure changed while the tab's file loaded)
      try { await p.def.onFigure(apiFor(p), Object.assign({ what, ids: mine || [] }, msg)); say('on-figure', k, { event: what }); } catch (e) { console.warn('SiliCoDraw tabs: ' + p.tab.title + ' could not bring the figure up to date', e); }
    }
    askShow();
  }

  /* ---------- files: a tab's file that follows another file, also while that tab is not open (usability round 2026-11-27, onFile) ----------
     A tab keeps on a file's index line what that file is drawn from (store.write's opt.follows, or api.store.follow). When a file changes in this
     window, every tab with a file that follows it and that is not mounted here is loaded without its view and given onFile(api, {path, kind}),
     so its files are up to date at once (a document showing a table reads the table's file). Decided from the index alone: a tab with no file
     that follows the changed one is never fetched. A change in another window is that window's to follow (its own loader does). */
  let fileQ = Promise.resolve();
  function fileEvent(m, info) {
    if (!m || typeof m.path !== 'string' || !/^(write|restore|move)$/.test(m.kind)) return;
    const path = m.path, kind = m.kind, remote = !!(info && info.remote);
    fileQ = fileQ.then(() => remote ? null : fileEventNow(path, kind)).then(() => placedEventNow(path, kind)).catch(e => console.warn('SiliCoDraw tabs: file event', e));
  }
  /* (usability check 2, finding 2, 2026-11-28) a file that a placement in the OPEN figure is drawn from changed, in this window or another: the
     tab that placed it follows at once, also while it is not open here (before, only its file followed and the open figure showed the old drawing
     until it was opened again). Decided from the figure's own link fields (PLACED_SRC: no tab file is read to decide; a figure that holds nothing
     drawn from that file fetches nothing). The tab is given onFile(api, {path, kind, placed: [element ids]}); it still redraws only what the record
     of placements trusts (9.4: linkState 'ok'); a named version (frozen) follows nothing. An open tab follows by itself (its own bus listener). */
  const PLACED_SRC = { posters: o => figSrc(o), tables: o => typeof o.source === 'string' && /^tables\//.test(o.source) ? o.source : ((/SiliCoDraw table file: (tables\/[A-Za-z0-9\-]+\.json)/.exec(typeof o.svg === 'string' ? o.svg : '') || [])[1] || '') };
  async function placedEventNow(path, kind) {
    if (frozenNow() || !serverOk()) return;
    for (const [k, srcOf] of Object.entries(PLACED_SRC)) {
      const p = parts.get(k); if (!p || (p.state === 'ready' && p.mounted)) continue;
      const ids = figObjs().filter(o => { try { return LINKS[k](o) && srcOf(o) === path; } catch (e) { return false; } }).map(o => o.id);
      if (!ids.length) continue;
      if (!(await loadQuiet(p, 'load-for-file'))) continue;
      if (typeof p.def.onFile !== 'function' || p.mounted || frozenNow()) continue;
      try { await p.def.onFile(apiFor(p), { path, kind, placed: ids }); say('on-file', k, { path, placed: ids.length }); } catch (e) { console.warn('SiliCoDraw tabs: ' + p.tab.title + ' could not follow ' + path, e); }
    }
  }
  async function fileEventNow(path, kind) {
    if (!serverOk()) return;
    const may = TABS.filter(t => Array.isArray(t.follows) && t.follows.some(pre => path.startsWith(pre))).map(t => t.key);
    if (!may.length) return;   // (a path no tab follows: not even the index is read)
    const ix = await readIndex(), want = new Set();
    for (const [f, line] of Object.entries(ix.files)) if (f !== path && line && may.includes(line.by) && followsOf(line.follows).includes(path)) want.add(line.by);
    for (const k of want) {
      const p = parts.get(k); if (!p || (p.state === 'ready' && p.mounted)) continue;   // an open tab follows by itself (its own bus listener)
      if (!(await loadQuiet(p, 'load-for-file'))) continue;
      if (typeof p.def.onFile !== 'function' || p.mounted) continue;
      try { await p.def.onFile(apiFor(p), { path, kind }); say('on-file', k, { path }); } catch (e) { console.warn('SiliCoDraw tabs: ' + p.tab.title + ' could not follow ' + path, e); }
    }
  }
  bus.on('file:changed', fileEvent);
  /* (item 83) a figure saved in another window (its editor sends figure:changed on the bus after each save) that a placement in the open figure is drawn
     from: the tab that placed it follows at once, as for a tab file above (placedEventNow; decided from the link fields, the record still decides). A
     figure file is no store path, so the store's file:changed never names one. */
  bus.on('figure:changed', (m, info) => {
    if (!m || typeof m.file !== 'string' || !(info && info.remote) || m.file === curFile()) return;
    const path = m.file; fileQ = fileQ.then(() => placedEventNow(path, 'figure')).catch(e => console.warn('SiliCoDraw tabs: figure event', e));
  });
  // (item 83 follow-up) a figure renamed inside SiliCoDraw (this window or another): placements of it in the open figure are re-pointed by the tab that
  // placed them (it reads the record again first when the rename was made in another window). path = the OLD name, which the elements still hold.
  bus.on('figure:renamed', (m, info) => {
    if (!m || typeof m.from !== 'string' || typeof m.to !== 'string' || m.from === curFile()) return;
    const path = m.from; fileQ = fileQ.then(() => (info && info.remote ? recRead() : null)).then(() => placedEventNow(path, 'figure-renamed')).catch(e => console.warn('SiliCoDraw tabs: figure event', e));
  });

  /* (round 10, integration) a figure placed live in the open file (a poster's or a presentation's placed figure, item 83) that was changed OUTSIDE
     SiliCoDraw (by hand, or by an assistant writing the file) follows too, not only when it is saved in another window: while the open file holds such
     placements, their files are read in the editor's own rhythm (2 s, 6 s with the page hidden) with the version each was last seen at (If-None-Match:
     an unchanged file costs a 304 and no body), and a new version goes through placedEventNow as a save in another window does (to the Posters tab
     itself when it is mounted here; the record of
     placements still decides what is redrawn; a named version follows nothing). The desktop servers only: on the website no other program writes. */
  const PF_SEEN = new Map(); let pfTimer = 0;
  function placedPoll() { clearTimeout(pfTimer); pfTimer = setTimeout(placedPollNow, document.hidden ? 6000 : 2000); }
  async function placedPollNow() {
    try {
      if (ON_WEB || !serverOk() || frozenNow()) return;
      const here = curFile(), srcs = new Set();
      for (const o of figObjs()) { try { if (LINKS.posters(o)) { const s = figSrc(o); if (s && s !== here) srcs.add(s); } } catch (e) { /* not one */ } }
      for (const k of [...PF_SEEN.keys()]) if (!srcs.has(k)) PF_SEEN.delete(k);
      for (const s of [...srcs].slice(0, 60)) {
        const was = PF_SEEN.get(s); let r = null;
        try { r = await fetch(encodeURIComponent(s), { cache: 'no-store', headers: was ? { 'If-None-Match': was } : {} }); } catch (e) { continue; }
        if (r.status === 304) continue;
        const tag = r.ok ? r.headers.get('ETag') : ''; try { await r.arrayBuffer(); } catch (e) { /* read to its end */ }
        if (!tag) continue; PF_SEEN.set(s, tag);
        if (was && was !== tag) fileQ = fileQ.then(() => { const p = parts.get('posters');   // the Posters tab mounted in this page follows by its own listener, which hears only other windows: it is given the file here
          if (p && p.state === 'ready' && p.mounted) return frozenNow() || typeof p.def.onFile !== 'function' ? null : p.def.onFile(apiFor(p), { path: s, kind: 'figure' });
          return placedEventNow(s, 'figure'); }).catch(e => console.warn('SiliCoDraw tabs: placed figure poll', e));
      }
    } catch (e) { /* the next round tries again */ } finally { placedPoll(); }
  }
  placedPoll();

  window.SiliCoDrawTabs = Object.freeze({
    register,
    tabs: () => TABS.map(t => ({ key: t.key, title: t.title, item: t.item, tested: !!t.tested, released: !!t.released, state: parts.get(t.key).state, why: parts.get(t.key).why, pinned: !!PINS[t.key] })),
    state: k => (parts.get(k) || {}).state,
    has: k => parts.has(String(k)),   // (release of 2026-11-30) whether this copy has that tab (a public copy may have some of them)
    published: ONLY ? Object.freeze([...ONLY]) : null,   // the keys a public copy was published with (TAB_PUBLISHED), null = every tab (the private copy, or the everything preview; a publish of every tab lists them all since item 40 phase 4)
    webTabs: WEB_TABS ? Object.freeze(WEB_TABS.slice()) : null,   // (item 40 phase 4) on the website: the tabs it shows without a switch (TAB_PUBLISHED), null = only with the switch or the mark
    open: k => homeShow('tab-' + k),
    async selfTest(k) { const p = parts.get(k); if (!p || p.state !== 'ready') throw new Error('the tab ' + k + ' is not loaded'); return typeof p.def.selfTest === 'function' ? await p.def.selfTest(apiFor(p)) : null; },
    show: showTab, figureEvent, figureRenamed, linked: () => Object.fromEntries(linked()), linkToken,
    use: k => useTab(k),   // (item 60) a tab's own functions for the editor (its register's provides; the tab's file loaded without its view): a poster's My things pane
    links: { state: (o, tab, src) => linkState(o, tab, src), read: () => recRead().then(R => R.list.map(x => Object.assign({}, x))), file: LINKS_FILE, renamedTo: name => renamedTo(name) },   // (round integ: renamedTo for the editor, a layout cell's Update from file)   // (for the checks: what the record holds)
    log, csp, bus, store, rng, sha256, sha256Sync: d => hex(sha256Sync(d)), editor, ui, freeSpot, catchUp,
    place: k => (k ? placeGet(String(k)) : JSON.parse(JSON.stringify({ folder: PLACE.folder, loaded: PLACE.loaded, fresh: PLACE.fresh, tab: PLACE.mine.tab, tabs: PLACE.mine.tabs })))   // (item 54, for the checks) what this window's place record holds
  });
  say('ready', '', { tabs: TABS.length, missing: missing.slice() });
  if (missing.length) console.warn('SiliCoDraw tabs: editor names not found in this build: ' + missing.join(', '));
  // the figure may have been read before this file ran (it loads after the editor's script): then 'opened' is sent from here, once
  try { if (typeof fileReady !== 'undefined' && fileReady) setTimeout(() => figureEvent('opened', {}), 0); } catch (e) { /* none */ }
  // ?tab=<key> in the address: Home opens on that tab once the editor has started (the checks use it; users never need it)
  const want = (/[?&]tab=([a-z]+)/.exec(location.search) || [])[1];
  if (want === 'data' || (want === 'workspace' && !parts.has(want))) { const go = () => { try { homeShow('data'); } catch (e) { console.warn(e); } }; if (document.readyState === 'complete') setTimeout(go, 300); else addEventListener('load', () => setTimeout(go, 300)); }   // (item 68) both name the one Data entry
  else if (want && parts.has(want)) { const go = () => { try { homeShow('tab-' + want); } catch (e) { console.warn(e); } }; if (document.readyState === 'complete') setTimeout(go, 300); else addEventListener('load', () => setTimeout(go, 300)); }
})();
