gifenc 1.0.3 by Matt DesLauriers (https://github.com/mattdesl/gifenc), MIT License (see LICENSE.md in this folder: Copyright (c) 2017 Matt DesLauriers).
gifenc.js is an unchanged copy of dist/gifenc.js from the npm package https://registry.npmjs.org/gifenc/-/gifenc-1.0.3.tgz
(the package's own integrity, as the npm registry records it: sha512-xdr6AdrfGBcfzncONUOlXMBuc5wJDtOueE3c5rdG0oNgtINLD+f2iFZltrBRZYzACRbKr+mSVU/x98zv2u3jmw==,
sha1 3a1a97fa5ab70ebefd000350b9aac8313b30b3aa). It is the package's CommonJS build (readable, 22,617 bytes; SHA-256
ab1ff6a05a05ddb85f642ae4c3f96d9e69e56fcfc472982172b088344e0fdb59). Its last line names a source map (gifenc.js.map), which is not shipped:
a browser's developer tools may say it is missing, nothing else reads it. The minified ES module build and the .map files are not shipped.

SiliCoDraw uses it to write the animated GIF of a whole slide (Export → Animated GIF). The GIF export's worker, lib/silicodraw/anim-worker.js,
defines `exports` and loads this file with importScripts (on a page opened from disk, where no worker starts, the editor loads it as a script
in the same way). There is no CDN fallback: a worker loads only from SiliCoDraw's own server, so without this folder there is no GIF export.

The editor pins this file by its SHA-384 (GIF_LIB in figure-editor.html) and checks it before starting the worker:
sha384-CT1rGeHrFNG4dYBSbg/wiVYX5dqAkEqWoYdnPV/26ebbgHr0M3KCicevDOVUiwag
A new version: replace the file, and the hash in GIF_LIB (the browser test "libraries" and the smoke tests check that they agree), and check
the worker's calls to it (gifStart in lib/silicodraw/anim-worker.js).
