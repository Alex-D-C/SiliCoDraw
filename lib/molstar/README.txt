Mol* (molstar) 5.13.1, the 3D viewer of SiliCoDraw's 3D structures (item 14). MIT License (see LICENSE in this folder: Copyright (c) 2017 - now,
Mol* contributors). https://molstar.org/ , https://github.com/molstar/molstar

molstar.js is an unchanged copy of build/viewer/molstar.js from the npm package https://registry.npmjs.org/molstar/-/molstar-5.13.1.tgz
(the package's sha1 as the npm registry records it: d19b9ceef8cef63d83adf61091d2a3eab5feafa4; downloaded and checked on 2026-11-26).
  molstar.js   5,268,685 bytes   SHA-256 4fc6493c2471db8834dcc391151b344d7017e4eb8a4eb76c152be5f9dbd23874
                                  SHA-384 9+z+aIrxLisNnfRcDEuprDk53CvigVeZ0Mj/Ox2zvqpDv/rMAQ7p6sKB6X2Rco9l (base64)
  LICENSE      1,088 bytes       SHA-256 aa42900c6ea7bfcf22d25a4c369025e01a526c66501fd9193f9a8aecee7a0753 (package/LICENSE, unchanged)
Its last line names a source map (molstar.js.map, 19 MB), which is not shipped: a browser's developer tools may say it is missing.

Why this build: the package has only two browser builds, build/viewer/molstar.js (the whole viewer app, with everything SiliCoDraw needs under
molstar.lib: the plugin, the structure model, the state transforms) and build/mvs-stories/mvs-stories.js (a story player). Its lib/ folder is
about 6,500 ES modules that need a bundler (SiliCoDraw has no build step). molstar.css, the themes, images/ and the HTML pages are not needed
(the viewer runs without its own user interface) and not shipped.

How it runs: only inside SiliCoDraw's sealed frame, lib/silicodraw/mol-frame.html (see lib/silicodraw/README.txt and SECURITY.md): an
<iframe sandbox="allow-scripts"> (an opaque origin: no storage, no cookies, no access to the editor's page or the figures) whose policy the
server sends (FRAME_CSP in serve.py, $frameCsp in serve.ps1, the website's _headers): no network at all, pictures only from data: addresses,
and 'unsafe-eval', which this bundle needs when it is evaluated (the H.264 encoder it bundles for Mol*'s movie export calls new Function;
SiliCoDraw never uses that export). The editor's own page never loads this file and never gets 'unsafe-eval'.
It is pinned twice: the frame page loads it with integrity="sha384-..." (and crossorigin, so the server answers that read with CORS), and the
editor checks the frame page against its own pin (LIB_MOLH in figure-editor.html) before it opens it; the editor also pins this file (LIB_MOL),
and the browser test "libraries" and a smoke test check that every pin names the file as it is. On the desktop the frame and this file are
served only at a secret folder of each installation (see SECURITY.md); the offline copy of the website never keeps this file.

A new version: replace molstar.js and LICENSE, then the hashes here, in LIB_MOL (figure-editor.html) and in lib/silicodraw/mol-frame.html (its
integrity attribute; then LIB_MOLH, as that file's hash changes), and run the trial's checks again (dev/queue/item-14-phase-0-report.md): Mol*'s
plugin API that lib/silicodraw/mol-frame.js uses (builders, state transforms, the camera) is internal and changed between major versions, and a
new bundle may need more than 'unsafe-eval'.

Third-party code inside molstar.js (it is Mol* with the npm packages it depends on, bundled; SiliCoDraw ships the file unchanged, so every notice
in it is kept). What could be established from the file itself (its license comments and names) on 2026-11-26, with no network:
  - Named with their license in the bundle's own "Bundled license information" comment at its end: React, react-jsx-runtime, scheduler and
    React DOM (MIT, Copyright (c) Facebook, Inc. and its affiliates) and Immutable (MIT, Copyright (c) 2014-present, Lee Byron and other
    contributors; the comment holds the whole MIT text).
  - Code adapted inside Mol*'s own shaders, each with its notice in place: glsl-float-to-rgba (MIT, Copyright (c) 2020 Equinor),
    glsl-rgba-to-float (BSD 3-Clause, Copyright (c) 2019, Institute for Health Metrics and Evaluation; the comment holds its conditions),
    webgl2examples (MIT, Copyright 2017 Tarek Sherif, Shuai Shao), niagara (MIT, Copyright (c) 2018 Arseny Kapoulkine), a Shadertoy cylinder
    impostor (MIT, Copyright 2016 Inigo Quilez) and Rendu (MIT, Copyright (c) 2017 Simon Rodriguez).
  - h264-mp4-encoder (MIT): bundled (its H264MP4Encoder and an embedded WebAssembly module are in the file), without a license comment.
    Its notice (1.0.12, Copyright (c) 2020 Trevor Sundberg) is in THIRD-PARTY-NOTICES.txt in this folder (added 2026-12-04).
  - rxjs (Apache-2.0): very likely bundled (Mol* is built on it; its class names are minified, so the file does not show it for certain).
    Apache-2.0 asks that its text go with the code: LICENSE-Apache-2.0.txt in this folder (the same text as lib/mathjax/LICENSE).
    Its copyright and license notice (7.8.2, the only version Mol*'s range ^7.8.2 allows) is in THIRD-PARTY-NOTICES.txt.
  - The other runtime dependencies Mol* declares (all MIT or 0BSD by the npm registry: io-ts, mutative, react-markdown, remark-gfm, tslib, ...)
    could not be told apart in the minified file; their licenses ask for the notice that Mol*'s LICENSE gives for the whole. Not established:
    whether each of them is in the bundle, and their exact copyright lines (no network here: to check against the packages before publishing).
  - Development-only dependencies (express, compression, cors, argparse, swagger-ui-dist, @types/...) are not in this browser build.
