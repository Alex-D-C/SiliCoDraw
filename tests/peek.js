// SiliCoDraw browser tests: the editor's top-level let / const bindings (scene, sel, fileReady, ...) by name, for the test page
// (run.html) and for the editor frames the tests open. Those bindings are no window properties, and the editor's
// Content-Security-Policy has no 'unsafe-eval', so the tests cannot read them with w.eval(). A classic <script src> shares the
// page's top-level scope, so a function defined here sees them. Only the names the tests use are listed.
//   w.__peek('scene')            the value (a function such as get comes back callable: w.__peek('get')('id'))
//   w.__poke('serverOk', false)  sets one of the names that the tests change
// Served only by a server started with --test (serve.py) or -test (serve.ps1), like everything in tests/.
(function () {
  'use strict';
  window.__peek = function (n) {
    switch (n) {
      case 'fileReady': try { return typeof fileReady !== 'undefined' && fileReady; } catch (e) { return false; }   // (not set yet while the page starts)
      case 'scene': return scene; case 'sel': return sel; case 'zoom': return zoom; case 'drag': return drag; case 'editor': return editor;
      case 'get': return get; case 'hist': return hist; case 'snap': return snap; case 'guides': return guides; case 'placing': return placing;
      case 'touches': return touches; case 'pinch': return pinch; case 'linkNode': return linkNode; case 'sk': return sk; case 'chemActive': return chemActive;
      case 'PH': return PH; case 'PHONE': return PHONE; case 'phTouch': return phTouch; case 'phInApp': return phInApp; case 'phSay': return phSay; case 'pngLess': return pngLess;
      case 'serverOk': return serverOk; case 'fileSame': return fileSame; case 'baseState': return baseState; case 'lastSaved': return lastSaved; case 'backupSt': return backupSt;
      case 'flushSave': return flushSave; case 'storeClear': return storeClear; case 'openFile': return openFile; case 'FILE': return FILE; case 'DIR': return DIR; case 'EX_ID': return EX_ID;
      case 'WEB': return WEB; case 'webWhere': return webWhere; case 'HOME': return HOME; case 'NB': return NB; case 'nbHere': return nbHere; case 'ICONS': return ICONS; case 'newHeld': return newHeld;
    }
    throw new Error('peek.js: ' + n + ' is not in its list');
  };
  window.__poke = function (n, v) {
    switch (n) {
      case 'sel': sel = v; return; case 'snap': snap = v; return; case 'guides': guides = v; return; case 'serverOk': serverOk = v; return;
    }
    throw new Error('peek.js: ' + n + ' cannot be set');
  };
})();
