// SiliCoDraw browser tests: the editor opened from disk (a file: address) gives itself a Content-Security-Policy (security round 4,
// E5; FILE_CSP in figure-editor.html). tests/browser.sh copies the editor into its temporary folder, puts this script in twice
// (data-at="start" right after <title>, before the editor's own scripts, and data-at="end" before </body>), opens the copy from
// disk in a headless Chrome with --dump-dom and reads the line this writes into the page (<pre id="fileProbe">).
// Checked: the editor started; the policy is in; the editor itself caused no violation; a script of the page's own folder (lib/)
// runs; an inline handler, an inline script, a javascript: link and a script from another site made after the start are refused.
// Not a test of the served page: there the servers' header is the policy, and the editor adds none (editor-tests.js checks that).
(function () {
  'use strict';
  var me = document.currentScript, at = me && me.dataset.at;
  if (at === 'start') {
    window.__fileProbe = { v: [] };
    document.addEventListener('securitypolicyviolation', function (e) {
      window.__fileProbe.v.push((e.violatedDirective || e.effectiveDirective) + ' ' + (e.blockedURI || 'inline') + (e.sample ? ' "' + e.sample.slice(0, 40) + '"' : ''));
    });
    return;
  }
  var P = window.__fileProbe || { v: [] }, out = [], h = document.documentElement.dataset;
  function done() {
    var mine = P.v.slice(0, P.own), theirs = P.v.slice(P.own);
    out.push('editor=' + (typeof window.fig === 'object' && !!document.querySelector('#svg') ? 'started' : 'not started'));
    var m = document.getElementById('fileCsp');
    var scriptSrc = m ? (m.content.split(';').filter(function (d) { return /^\s*script-src\s/.test(d); })[0] || '') : '';
    out.push('policy=' + (m && m.httpEquiv === 'Content-Security-Policy' && typeof FILE_CSP === 'string' && m.content === FILE_CSP && /'self'/.test(scriptSrc) && !/unsafe|sha256|nonce/.test(scriptSrc) ? 'in' : 'missing'));
    out.push('editorViolations=' + mine.length + (mine.length ? ' (' + mine.join(' | ') + ')' : ''));
    out.push('ownFolderScript=' + (typeof window.qrcode === 'function' ? 'ran' : 'did not run'));
    out.push('inlineHandler=' + (h.zzH1 ? 'ran' : 'refused'));
    out.push('inlineScript=' + (h.zzH2 ? 'ran' : 'refused'));
    out.push('javascriptLink=' + (h.zzH3 ? 'ran' : 'refused'));
    out.push('otherSiteScript=' + (theirs.some(function (x) { return /example\.invalid/.test(x); }) ? 'refused' : 'not refused'));
    out.push('refusedSaid=' + theirs.length);
    var pre = document.createElement('pre'); pre.id = 'fileProbe'; pre.textContent = 'FILEPROBE ' + out.join(' ; ') + ' END'; document.body.appendChild(pre);
  }
  // the editor's start is over (its figure is read from this browser): what it caused so far is its own
  setTimeout(function () {
    P.own = P.v.length;
    var img = document.createElement('img'); img.setAttribute('onerror', "document.documentElement.dataset.zzH1='1'"); img.src = 'data:,'; document.body.appendChild(img);
    var s = document.createElement('script'); s.textContent = "document.documentElement.dataset.zzH2='1'"; document.body.appendChild(s);
    var a = document.createElement('a'); a.href = "javascript:document.documentElement.dataset.zzH3='1'"; document.body.appendChild(a); try { a.click(); } catch (e) {}
    var r = document.createElement('script'); r.src = 'https://example.invalid/zz.js'; document.body.appendChild(r);
    var q = document.createElement('script'); q.src = 'lib/qrcode-generator/qrcode.min.js'; q.onload = q.onerror = function () { setTimeout(done, 300); }; document.body.appendChild(q);
  }, 2500);
})();
