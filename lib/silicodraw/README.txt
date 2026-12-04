anim-worker.js is SiliCoDraw's own code (MIT License, as the editor: see LICENSE in the main folder), not a third-party library.
It is the GIF side of exporting a whole slide as an animated GIF (Export dialog; makeAnim in figure-editor.html): the rectangle that changed
in each frame, each pixel's palette index, smooth shading, and the calls to the GIF encoder library in lib/gifenc/. It lives in lib/ because
the editor's pages may start a worker only from a file of their own server (worker-src 'self'), and lib/ is copied as it is into the
desktop release and the website (kept for offline use there).

The editor starts it only after checking this file against its pin (a worker takes no integrity attribute), the SHA-384 in LIB_ANIM in
figure-editor.html; on a page opened from disk, where no worker starts, it is loaded as a script with that hash instead. A change to this
file means a new hash there (the browser test "libraries" checks that they agree).

mol-frame.html and mol-frame.js (item 14) are SiliCoDraw's own code too (MIT): the sealed frame the 3D viewer (lib/molstar/, Mol*) runs in. The
editor opens mol-frame.html in an <iframe sandbox="allow-scripts">; the server sends that page its own policy (FRAME_CSP in serve.py: no network,
'unsafe-eval' for Mol* here only, sandboxed also when opened on its own), and the page repeats it as a <meta> (all but sandbox and
frame-ancestors, which a <meta> cannot carry), a second seal should a server or host send no policy. mol-frame.js builds the structure's look and camera with Mol*'s plugin,
renders stills (PNG) and the live view, and talks only to the editor that holds the frame, by messages it checks (numbers, short words, PNG bytes
out; the structure file's bytes and the element's fields in). Its "probe" message tries every way out of the frame (the browser tests ask for it;
each must fail). On the desktop these files are served to the frame only at a secret folder made for each user of the computer (see SECURITY.md).
Before Mol* builds a model of an mmCIF or BinaryCIF file, the frame counts the atom rows the file declares (500,000 at most).
The slideshow (item 14, phase 3) opens one more such frame for the structure of the slide shown and plays its 3D steps there: "move" (to a
view, or a turn about an axis of the screen), "spin" and "focus" (the view that frames a part) are frame-by-frame camera moves done here;
in the show the frame sends the keys pressed in it to the editor as key names ("key"), and Mol*'s own keys get none of them.
mol-frame.html pins molstar.js and mol-frame.js by their SHA-384 (integrity attributes), and the editor pins mol-frame.html (LIB_MOLH) and
mol-frame.js (LIB_MOLF): a change to mol-frame.js means a new hash in mol-frame.html, then new LIB_MOLF and LIB_MOLH in figure-editor.html.
tabs.js and tab-*.js (item 36, the Home tabs; experimental) are SiliCoDraw's own code too (MIT). tabs.js is the loader: it adds one Home
section per tab and loads a tab's file, tab-<key>.js (and its extra parts, tab-<key>-<part>.js), only when that tab is first opened, with
integrity. The editor pins tabs.js (LIB_TABS) and every tab-*.js (TAB_PINS) by their SHA-384: a changed file is refused until
its pin in the editor is changed too (the smoke test checks every pin).
