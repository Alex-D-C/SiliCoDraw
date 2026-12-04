MathJax 3.2.2 (https://www.mathjax.org/), Apache License 2.0 (see LICENSE in this folder).
Unchanged copies of es5/tex-svg.js and es5/input/tex/extensions/*.js from the npm package mathjax@3.2.2
(https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/). SiliCoDraw loads this copy first, so formulas can be typeset
without internet, and falls back to that CDN address when the folder is missing. Keep the version the same as the
CDN address in figure-editor.html (loadMathJax).
The CDN copy is pinned by the SHA-384 of this same tex-svg.js (MJ_SRI in figure-editor.html):
sha384-KKWa9jJ1MZvssLeOoXG6FiOAZfAgmzsIIfw8BXwI9+kYm0lPCbC6yTQPBC00F1/L
The same hash pins this copy too (on a page from a server). The TeX extensions MathJax loads later (mhchem for \ce and the
others in input/tex/extensions/) go through the editor's loader hook (mjRequire): only the files listed in MJ_EXT in
figure-editor.html, each pinned by its SHA-384, here and on the CDN. A changed or new extension file needs its new hash
there; the browser suite and the smoke test check every file here against that table.
