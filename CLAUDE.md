# SiliCoDraw — guide for AI assistants

You are working in SiliCoDraw, a self-contained scientific figure editor (poster figures, graphical
abstracts, workflow diagrams) made for co-designing figures with an AI assistant. Everything lives in this folder; there is no build step and no dependencies.

## Start it

```bash
python3 serve.py            # macOS / Linux / Windows with Python  → http://localhost:8770/
```
Windows without Python: `powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1`
(or the user double-clicks `Start SiliCoDraw.bat`; macOS: `sh start.sh` or `Start SiliCoDraw.command`). The servers need Python 3.7 or newer, 3.8 on Windows (`serve.ps1` needs none).
Mac users usually install with the one-line installer (README, "Install and start"): it puts the folder in `~/SiliCoDraw`
and creates `~/Applications/SiliCoDraw.app`, so they start it with Command+Space, "SiliCoDraw".
`Start SiliCoDraw.bat` starts the server in a minimized window ("SiliCoDraw server"), waits until `api/storage?brief=1` answers with this
user's proof (below; at most ~30 s; it says why when not: another program on the port or a SiliCoDraw from before an update, IT policy, no answer) and then opens the editor as an ordinary
tab in the default browser (no app window). **Start-menu shortcut (Windows):** `Add SiliCoDraw to the Start menu.bat` (it runs
`shortcut.ps1`; `-Desktop`, `-Remove`, `-Update`, `-Yes`) makes a per-user `SiliCoDraw.lnk` with `brand\icon.ico` that opens
`Start SiliCoDraw.bat` (no admin rights); the launcher and the updaters repoint it when the folder it named is gone. Linux:
`start.sh` writes `~/.local/share/applications/SiliCoDraw.desktop` on a desktop session. `serve.ps1` on a PC whose IT policy
restricts PowerShell (not FullLanguage) says so and points to silicodraw.com.
**Quit:** File ▾ → Quit SiliCoDraw (phones: ⋯ → Quit SiliCoDraw; on Home the menu ☰ beside the gear; not on the website) saves the figure, lets the other tabs
save, then POSTs `api/quit` (both servers; it stops after answering 204) and leaves "SiliCoDraw has stopped; you can close this
tab" (`quitApp()`, `quitPage()`; a tab whose figure was moved away or is broken asks "Quit anyway"). There is no idle timeout. Do not call `api/quit` unless the user asks you to stop SiliCoDraw.
**Before editing figures, check which folder the running server serves:** `GET http://localhost:8770/api/storage` returns
`dir`; edit figures there. If a server is already running, starting `serve.py` / `serve.ps1` again does nothing (it says
"already running" and exits 0), so files edited in another folder (another checkout) never appear in the user's editor.
Both servers listen on this computer only, at 127.0.0.1 and `[::1]` (a browser asks `localhost` at either; `serve.ps1` refuses a request
from another address with 403), and "already running" counts only when the server there proves to be this user's SiliCoDraw: asked
`api/storage?brief=1&nonce=<16–64 hex digits>`, it adds `proof` = HMAC-SHA256 of `SiliCoDraw <nonce> <127.0.0.1 or ::1> <port>` with the id in
`%LOCALAPPDATA%\SiliCoDraw\server-id` (Windows) or `~/.config/SiliCoDraw/server-id` (made at the first start, readable by this user only).
Another program on the port (also on `[::1]` alone) is never taken for SiliCoDraw: "Could not start", exit 1.
**Writes** (every POST: figures, `exports/`, `assets/`, `data/`, `api/move`, `api/delete`, `api/delete-plan`, `api/rename`, `api/storage`, `api/quit`) are
accepted from a browser page only when its `Origin` is the server's own exact address (`http://localhost:<this port>`; another
port of this computer is refused, and so is `Sec-Fetch-Site` other than `same-origin`), and from tools that send no `Origin`
(curl, scripts, you) as before; a foreign `Host` is refused; PUT / DELETE answer 405. Under `serve.ps1` a POST needs a
`Content-Length` (http.sys answers 411 without one): send a body even when none is needed (`curl -X POST -d '' …`). Under both, a
figure, `assets/` or `exports/` upload needs one (411 without, also for a chunked upload; 400 when it is no number or the body is
shorter; 413 over 2 GB), and a connection silent for 30 s is dropped. **Reads** from another site's page (a GET or HEAD whose `Sec-Fetch-Site` is
`cross-site` or `same-site`, such as a picture or a prefetch another page asks for) get the same 403 for every address, so no page can test which
figures, pictures or exports exist (it can still tell that some program listens on the port: the connection itself says so, not which program);
this also means that an export or picture shown in another page, such as a lab wiki or a Jupyter notebook on another port, gets 403; opening the editor itself in a tab from a link stays (`http://localhost:8770/?file=<name>.json`), and tools that
send no such header (curl, scripts, you) read as before. Every answer carries `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy:
same-origin`, `Referrer-Policy: same-origin` (no Referer to other sites) and `Cross-Origin-Opener-Policy: same-origin` (a site that opened the editor
keeps no handle on its window); `serve.py`'s own error answers too (plain text; an unknown method is 405, as in `serve.ps1`). A figure's name ends its stem in a letter, digit, `_` or `-`
(`a..json` is no figure). An address with a backslash, a part that is empty, `.` or `..` (also sent as `%2f`, `%2e`), a part ending in a dot
or a space, a `~` or `:` in a part, a control character, or a letter outside ASCII in the first part before a `/` names no file: 404.
Files of the figures folder (figures, `archive/`, `trash/`, `history/`, `assets/`, `exports/`, `data/`) are served with
`Content-Security-Policy: sandbox; …` and `X-Content-Type-Options: nosniff` (a PDF without the sandbox; a `.js`, `.mjs` or `.css` as plain text, so no page can use it as a script or style), so an SVG or HTML
that came in with a .zip or a sync folder never runs as the editor's page (`USER_CSP` / `$userCsp`, identical in both servers); a file of the figures
folder's `assets/` (a video) is also sent in parts: `Range: bytes=a-b`, `bytes=a-` or `bytes=-n` gets 206 with `Content-Range` and at most 4 MB per answer
(the browser asks again for the rest), one past the end and several ranges at once get 416, anything else in that header is ignored (the whole file), and
every answer from `assets/` says `Accept-Ranges: bytes`; nowhere else (a figure, the editor, `lib/`: the whole file, no `Accept-Ranges`; `byte_range` /
`Get-ByteRange`, the same rules in both servers);
judged by the address (in any letter case) and by where the file lies (by the folder itself, not by how its name is spelled). A file that lies under
the figures folder is never served as a program file, whatever the address, also when that folder is inside the program folder: from it only a
figure at its top or a file in those folders is served (else 404). When the figures folder is the program folder (the default), everything there but
the figures and those folders is the program's; when the program folder lies inside the figures folder, the program's files stay the program's.
`serve.py --host` accepts only an IP address, localhost or the computer's own name in `Host` (no DNS rebinding); it also listens on every
loopback address the chosen one does not cover (`--host 0.0.0.0` holds `[::1]` too, a LAN address both 127.0.0.1 and `[::1]`, `::` both through
one dual-stack socket) and does not start when another program holds one of them, so `localhost` stays this server's; `serve.ps1` has no `--host`. It opens the server to
every device on the network, with no password (it says so when it starts; `api/storage` gives another device the folders' names only, no whole
paths and no sync folders): every device there can read, the editor's page opened there can
write, and a tool that sends no `Origin` can write only from this computer itself (from another device: 403).
**The editor's pages carry a Content-Security-Policy** (both servers, `$pageCsp` / `PAGE_CSP`; the website build gives a narrower one as a `<meta>`, with
the cloud services added: no directive says `'self'`, each names only the program's own folders and files by their full address, `default-src 'none'`): only the page's own scripts run (its inline scripts by their SHA-256, worked out from the file as it is served, and
`lib/`, and the CDN fallbacks by their exact files: `…/pptxgenjs@3.12.0/dist/pptxgen.bundle.js`, `…/qrcode-generator/1.4.4/qrcode.min.js`, MathJax's
`tex-svg.js` and its `input/tex/extensions/` folder, never the whole CDN host), so no handler attribute or `javascript:` link that a figure smuggled in
can run; no text runs as code (no `'unsafe-eval'`: `eval`, `Function` and a string `setTimeout` are refused; neither the editor nor its libraries need
them); the page talks only to its own server and the look-up services (references; 3D structures: `https://files.rcsb.org`, `https://alphafold.ebi.ac.uk`) (no fetch goes to a CDN), makes no frame or worker from a `blob:`,
and no form goes anywhere (`form-action 'none'`). **The 3D viewer's sealed frame** (item 14): `lib/silicodraw/mol-frame.html` gets its own policy wherever it is asked for (`FRAME_CSP` / `$frameCsp`, and the
website's `_headers`; the page repeats it as a `<meta>`, but `sandbox` and `frame-ancestors`): `default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'none'; img-src data:; connect-src 'none'; worker-src 'none'; frame-src 'none';
object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts`, so Mol\* (which needs `'unsafe-eval'` when its bundle is
evaluated) has it there only, with no network, inside an `<iframe sandbox="allow-scripts">` the editor opens (an opaque origin). Its requests come from that opaque
origin (`Sec-Fetch-Site: cross-site`), which every address refuses; on the desktop the frame's three files (`silicodraw/mol-frame.html`, `silicodraw/mol-frame.js`,
`molstar/molstar.js` of `lib/`) are served to it only at `/mol-<secret>/<file>`, the secret 32 hex digits made from this user's server id by an HMAC (never the id
itself; the same in every SiliCoDraw folder of this user until the id file is deleted; random for the run without one), with `Cross-Origin-Resource-Policy: cross-origin` (and CORS for the two scripts, which the page loads by their SHA-384).
`api/storage` names it (`mol`), which only the editor's own pages can read (with `--host`, another device's editor too). Every other address of those files and a
wrong secret get the same 403 as any read from another site (`mol_rel` / `Get-MolRel`, compared in constant time). A new inline
`<script>` is fine (its hash follows; it must come before the script that adds `FILE_CSP`, which a page opened from disk refuses afterwards); a new host the page calls must be added to `connect-src` in both servers, in `dev/make-web.ps1` and in `FILE_CSP`.
The TeX extensions MathJax loads by itself (`\ce`, `\cancel`, `\require{…}`) come only through `mjRequire`: the 34 files of `MJ_EXT`, each pinned by
its SHA-384 (the files in `lib/mathjax/input/tex/extensions/`), from the folder MathJax came from; `\require` and autoload take only those names
(`MJ_ALLOW`, never `html`). The copies in `lib/` are loaded with their hash too (on a page from a server), so a `lib/` file that is not the pinned one
is refused and the CDN's pinned copy is used. A new version of a library means new hashes in the editor (see each folder's `README.txt`).
Opened from disk (`file:`), the page puts the same policy in itself as a `<meta>` (`FILE_CSP`: without the inline hashes, which have run by then, and `frame-ancestors`) before any figure is read; served, it adds none (a test compares `FILE_CSP` with the servers' policy, and `browser.sh` opens a copy from disk in Chrome). The browser suite fails a test in which the policy blocked something (`securitypolicyviolation`; a test that feeds attacks on purpose calls
`allowCsp()`). **What a page is never given** though it lies in the program folder: anything under a name starting with a dot (`.git`,
`.silicodraw-folder`), `dev/` (but `dev/web/`), `outreach/` and `updates/` (the updater's figure backups), and a program path with a letter outside ASCII (no program file has one; a disk that folds case could read a look-alike as `tests`): 404, judged on the path as
resolved; and nothing reached through a symbolic link or junction that leads elsewhere. No write goes through one either (a figure, `assets/`, `exports/`, and a save, move, rename or delete in `history/<name>/`, `archive/` or `trash/`: 403; a path part ending in a dot or space is refused too, as Windows would drop it), so with `assets/` a junction an import never overwrites the pictures where it leads. A save goes through a new temporary file of its own name, swapped in (so do snapshots and a closed window's change): a link someone put at the name is replaced, never written through; deleting a figure's history removes a link in it, never what it leads to.

Open `http://localhost:8770/?file=<name>.json` for a figure in this folder (`?file=figure.json` for the default one). A name
that does not exist yet starts a blank figure, which is written only at its first change or save (opening the address writes
nothing; a file a tool writes under that name meanwhile shows in the open tab). On the website the address
names the figure after a `#` instead (`editor.html#file=<name>.json`, never sent to the web host; an older `?file=` link is turned
into that form when it opens).
**The plain address `http://localhost:8770/` is for the user: it opens where this browser left off** (Appearance → At start,
"Where I left off", the default): Home (the page of all figures, see "Home" below) when Home was showing when SiliCoDraw was
last used, over the figure last worked on; otherwise that figure, directly (the address goes on to `?file=<name>.json`), or
Home when that figure is no longer among the active ones (archived, trashed, renamed). Nothing remembered (the first start
in this browser): Home when there are two or more figures, else the figure (on the website always Home, its front page, and also when the figure last shown was a blank one never saved). The browser remembers it in `localStorage`
(`fig.lastView:<folder path>` = `home` / `figure`, written by `noteFront()` whenever Home shows or closes, a figure is opened
and a tab is used again, so with several tabs the one used last wins; `fig.lastFile:<folder path>` = the figure); a tab on
the plain address that is loaded again shows what that tab showed (`sessionStorage` `fig.here:<folder path>`), and so does
Back or Forward to the plain address (`history.state.here`; a step through the history never goes on to another figure).
Any page that showed Home and is loaded again (reload, Back, restored tabs) shows Home again (`sessionStorage`
`fig.homeRe`, written at `pagehide`). At start = "Home page": Home whenever there is a figure to choose but the one open,
over the figure last worked on; "The last figure": the figure last worked on, never Home. `?phone=1` / `?phone=0` on the
plain address goes along to the figure it leads to. Without a remembered figure the plain address is `figure.json`, and if there is none (on the website: or it is still
blank) the most recently changed figure that is not a `*-example.json` copy, else a blank `figure.json`. The lists are read
first, under a plain cover (`html.home-boot`), so neither the editor, another figure nor a Home that goes again flashes by
(for 5 s at most: a list that takes longer leaves the page on the address's own figure, without touching what is remembered);
Home shows once the address is known to stay, so on a phone Back leaves the editor. **`?file=<name>.json` opens the
figure directly, without Home: use it** (tests and assistants do; `?home=0` on the plain address does the same for `figure.json`,
`?home` asks for Home, also beside `?file=`); `fig.home(false)` closes Home, and `window.fig` works under it anyway.
**While Home shows, the address names no figure** (item 41): it is Home's own, `?home` with the rest of the query (`?tab=`, and on
the desktop `data=` / `doc=`), and on the website nothing after `#` (its other parts there, such as `data=` / `doc=`, are kept in the
entry's state too, `hmHash`, read by `tabAddr()`, and come back with the figure's address). The figure under Home is kept in that history entry's state
(`history.state.hmFile`, read back at the start as `HM_FILE`; `hmAddrSet()`), so a reload on Home and Back or Forward to it show Home
over the same figure again, and "Back to <figure>" (or Esc) gives the entry the figure's own address again; no history entry is added.
A link or bookmark made on Home (no state) opens Home over what the plain address opens. So do not read the open figure from
the address while Home shows: `fig.home()` says whether it shows, and `?file=<name>.json` still opens a figure directly.

## Files

| Path | What it is |
|---|---|
| `figure-editor.html` | the whole editor (vanilla JS, single file) |
| `serve.py` / `serve.ps1` | tiny file server with the save / history / export API (identical behavior) |
| `update.py` / `update.ps1` | public release only: fetches the current version from GitHub and replaces the software files; never figures, `history/`, `exports/`, `assets/`, `archive/`, `trash/`, `data/` or a name starting with a dot (`.silicodraw-folder`), and only names of plain ASCII letters, digits and `._ +-` (none ending in a dot or space, no `~`: what Windows would write elsewhere) (launchers `Update SiliCoDraw.bat` / `.command`, `update.sh`). It shows a notice and asks first (`--yes` / `-Yes` skips the question, `--check` / `-Check` only lists the changes), zips the figures into `updates/figures-backup-<date>.zip` (this folder's figures, `assets/`, `archive/` and `data/`; of the figures folder chosen in the editor, when it is elsewhere, its figures, `archive/*.json` and `data/*.csv` under `figures-folder/`, not the pictures in its `assets/`, which may be large or kept online only by a sync app, and it says so with the number of figures copied; no link or junction is followed, and a figures folder it cannot read is said, never fatal); it keeps the newest 5 of those. It removes program files that left the release: only those on its list `updates/installed-files.txt` (written at each update and by `install.sh`: `<sha256>  <path>` per file), only when unchanged since (a changed one stays and is named), with a copy in `updates/backup-<date>/` and put back by the journal (`removed`) on failure; no list (a ZIP install) = nothing removed. It downloads first, so the notice before the question says how many files change, are added and are removed, and names the first ten removed (`--check` / `-Check` lists all), and puts everything back if it fails part-way (`updates/in-progress.json`; a journal it did not write is left alone and stops it). It refuses to run outside a SiliCoDraw folder, in a git clone or worktree or a folder inside one (`git pull` there; `--force` / `-Force` for CI), and when the figures folder lies inside a software folder it would write (a figures folder that holds the SiliCoDraw folder, such as Documents, is fine). `.silicodraw-folder` is read as the servers read it (a relative path from the current folder, which the launchers make the SiliCoDraw folder). Downloads only over https (redirects too), at most 512 MB; the test hook `SILICODRAW_ZIP_URL` takes only `https://` or `file://` and is shown as the source. |
| `install.sh` | public release only: the macOS / Linux one-line installer (`curl --proto '=https' --proto-redir '=https' -fsSL https://raw.githubusercontent.com/Alex-D-C/SiliCoDraw/main/install.sh \| sh`) |
| `tests/` | public release only: `smoke.sh` / `smoke.ps1` (server, installer, updater) and the browser suite: `run.html` loads the editor in a frame and runs `editor-tests.js` in it (every element type, icon and example with SVG/PNG/PDF/PPTX export, undo/redo, connectors, off-page, rich text, citations, Home, the app icon, save → reload); `browser.sh` / `browser.ps1` run it in headless Chrome/Edge (`--browser firefox` / `-Browser firefox`: headless Firefox; `--browser safari`: Safari through safaridriver on macOS), exit code 0/1; CI: `.github/workflows/test.yml`; see `tests/README.md`. The servers serve `tests/` only when started with `--test` / `-test` (the runners do; else 404): its page runs the whole suite against the figures folder served. Run the browser suite after changing the editor. |
| `*.json` (root) | one figure per file; `figure.json` is the default |
| `history/<name>/` | automatic snapshots of a figure (at most one per 5 min, newest 60); a named version is a figure file of its own instead (`<name>--<version>.json`, see "Named versions"), never removed by these limits |
| `exports/` | PNG / PDF / TIFF / SVG / PPTX exports written by the editor |
| `data/` | the user's data sets (Home → Data): tables as `<name>.csv` (ASCII letters, digits, `_ . -`), written as `POST data/<name>.csv`, listed by `api/files?scope=data`, deleted for good by `POST api/delete?scope=data&file=<name>.csv`; served like every file of the figures folder (sandboxed, never run); see "Data plots" |
| `assets/` | images, videos and 3D structure files (`.cif`, `.pdb`, `.bcif`) the user inserted (referenced as `assets/<file>` from the figure; a new file is named `<8 random letters or digits>-<its original name>`, or only its kind (`picture`, `video`, `poster`) when that name holds a time or a date, as a camera's or a screenshot's does: never the time it was inserted; files named earlier keep their `<time>-<name>`), the user's own icons (`my-icons.json`) and which icon packs were imported (`icon-packs.json`) |
| `icon-expansions/` | icon packs converted from open repositories (`scidraw/`, `biodraws/`, `nih-bioart/`, `arcadia/`, `reactome/`, `bioicons/`, `phylopic/`, `healthicons/`, `ocha/`, `electric/`, `wmo-weather/`, `sbol/`, `opencrop/`, `anatomogram/`, `ian/`, `servier/`), each under its own license, with `index.json`; see "Icon expansions" |
| `examples/` | example figures to copy from (signalling, immunology, chemistry, pathway, gantt, maths, data, icons, icon-library, workflow, environmental-microbiology, one-health: built only from icons of eight imported packs, which it embeds with their credits, so it opens without importing them); they appear in File ▾ → New figure; `api/files?scope=examples` lists them |
| `notices/` | the notice board on Home: `notices.json` (tips and what is new) and the small pictures it names; software, replaced by updates (see "Home") |
| `lib/` | unchanged third-party libraries, each with its license in its folder, loaded first so these features work without internet: `lib/mathjax/` MathJax 3.2.2 (Apache 2.0, formulas), `lib/qrcode-generator/` qrcode-generator 1.4.4 (MIT, QR codes), `lib/pptxgenjs/` PptxGenJS 3.12.0 (MIT; bundles JSZip, MIT option, and pako, MIT; PowerPoint export), `lib/gifenc/` gifenc 1.0.3 (MIT, Matt DesLauriers; the GIF export: its CommonJS build `gifenc.js`, unchanged, pinned by `GIF_LIB`; no CDN copy, as a worker loads only from this server, so without the folder there is no GIF export), `lib/molstar/` Mol\* 5.13.1 (MIT; the 3D viewer of 3D structures: `molstar.js`, its browser build, unchanged, 5.3 MB, pinned by `LIB_MOL` and by the frame page's integrity attributes; it bundles React and Immutable (MIT) and other MIT, BSD 3-Clause, 0BSD and Apache-2.0 code, listed in its `README.txt`; no CDN copy, and the website's offline copy never keeps it). Without a copy the editor loads the same version from its CDN pinned by `integrity` (SHA-384 of the same bytes: `LIB_QR`, `LIB_PPTX`, `MJ_SRI`; `libLoad()`); a new version means a new copy here and new hashes there (see each folder's `README.txt`). One folder holds SiliCoDraw's own code: `lib/silicodraw/mol-frame.html` and `mol-frame.js`, the 3D viewer's sealed frame (pinned by `LIB_MOLH` and `LIB_MOLF`; see "3D structures" in the table of types), and `lib/silicodraw/anim-worker.js`, the worker of the GIF export (its own part: the rectangle that changed in each frame, palette indexes, smooth shading, and its calls to gifenc), kept in `lib/` because a page may start a worker only from its own server; the editor starts it only after checking it and `lib/gifenc/gifenc.js` against their SHA-384 (`LIB_ANIM`, `GIF_LIB`; a worker takes no `integrity`), and on a page opened from disk loads both as scripts. The Home tabs' loader `lib/silicodraw/tabs.js` and each tab's `lib/silicodraw/tab-*.js` are SiliCoDraw's own code too (see "Home tabs"). Every script in `lib/` is pinned (the browser test "libraries" and a smoke test check the files against the editor's hashes) |
| `Add SiliCoDraw to the Start menu.bat` / `shortcut.ps1` | Windows: the per-user Start-menu (and Desktop) shortcut, see "Start it" |
| `SECURITY.md` | what SiliCoDraw protects against and what not, what "this computer only" means, why to open it with its server (a `file:` page gives itself the servers' policy as a `<meta>`, `FILE_CSP`, but lacks the servers' other protections), how to report a security problem privately; official downloads only from github.com/Alex-D-C/SiliCoDraw, never executables by email or chat |
| `brand/` | the app icon (software, published and updated like the editor; never user data): `icon.svg` (master, the cell of silicon), `icon-small.svg` (16–64 px, the Co mark alone), `icon-macos.svg`, `mark.svg` / `mark-dark.svg`, `lockup.svg` / `lockup-dark.svg` (tile + wordmark), PNGs 16–1024 (`icon-180.png` = apple-touch-icon), `icon.ico` (Windows), `SiliCoDraw.icns` (the Mac app made by `start.sh`), `social-preview.png`; see `brand/README.md`. Outlines only (no text, masks or external references). The editor carries `icon-small.svg` inline (top-bar logo, Home, the `rel="icon"` data URI, also in the presenter window), so it runs without these files|
| (website) | silicodraw.com runs this same editor with a storage script (`window.SiliCoDrawWeb`): figures live in the browser (IndexedDB), exports are downloaded. It also works offline: the storage script registers a service worker (`sw.js` next to the page, scope its folder; `SiliCoDrawWeb.offline`) that keeps the editor's own files (the page, the script, `lib/`, `notices/`, `icon-expansions/index.json` at the first visit; icon pack parts as they are first fetched, and every part of the packs the user imported, `packOffline()` → `SiliCoDrawWeb.offline.keep(urls)`, except a pack over 20 MB; Remove from library forgets a pack's copies, `offline.forget(id)`), network-first, never another host or a request with credentials; it keeps and serves only a release's own bytes: a copy is kept, reused for a new release and answers only when the SHA-256 of its body is the one `sw.js` lists for that path (32 hex digits; the label a copy carries is not trusted, since Cache Storage belongs to the whole site); only at the editor's own address (`…/editor.html` or its folder; the site's front page needs a connection, as Home → Desktop & AI says, `webOffSec()`); offline the status line adds "· Offline" (phones: a hollow dot and one toast; `netOff()`, `netNote()`, the tooltip by where figures are kept, `netOffTip()`) and Look up, cloud storage and Import more icons say they need a connection (`packOffNote()`; a pack part that cannot load says so once, `packMiss()`); a newer release taking over a page opened offline shows "A new version of SiliCoDraw is ready" with Reload. Not an installable app (no manifest). Shown in a frame of another site's page, the storage script hides the editor and offers a link to open it in its own tab (`SiliCoDrawFramed`; the site's own pages may frame it); pictures load only from the figure itself (`data:`, `blob:`), never from the site, so a figure made on the desktop that names `assets/<file>` shows it as missing rather than sending that name to the host (`picLocal()`; on the desktop also files under the figures folder's `assets/`, resolved as the server reads them: never a figure, a listing, `history/`, `archive/`, `trash/`, `my-icons.json`, `icon-packs.json`, an address with `?` or encoded dots and slashes, never another host; the PowerPoint and SVG exports copy a picture only through `picEmbed()`, which also wants the bytes of a PNG, JPEG, GIF, WebP or SVG drawing); its policy lists a cloud service's hosts only when `CLOUD_IDS` has that service's id; a Dropbox sign-in given up (another place chosen) is ended at Dropbox too, not only forgotten here (a Google one is only forgotten: revoking it there would end SiliCoDraw's access on every device of the user, and it lasts an hour). The desktop editor never registers a worker (no storage script)|

## How to change a figure

Two ways; both are picked up by an open editor within ~1.5 s (it polls the file; a tab in the background every 6 s
and at once when it is shown again).

1. **Edit the JSON file** (`figure.json` etc.) and save it. Keep `id`s stable (merging matches elements by
   id). If the user has an unsaved change at that moment, the editor merges your edit with it element by
   element and field by field (both kept; for a field you both changed, the user's value wins and the
   message's Details lists it) and saves the result; while they drag or type, your edit waits until they
   are done. The same happens between two tabs on one figure. The servers send a figure with an `ETag` (a
   hash of its content); a POST of the figure with `If-Match: <that ETag>` is refused with 409 and the
   current text when the file changed since, so a tool can merge instead of overwriting (no `If-Match`, or
   `If-Match: *`, writes without a check). A GET with `If-None-Match: <that ETag>` gets 304 (no body) while
   the file is unchanged.
   The editor writes figure files one element per line (`{"version":…,"objects":[` then one `{…}` per line), so you
   can search a file, read a range and edit one element; a file in another layout loads the same and is rewritten only
   at the next change. When the file you wrote is not valid JSON (a trailing comma) or has no `objects` list, the
   editor keeps showing the last good version, says so on the status line ("File has an error", with the parser's
   message) and in the console, and the user's next change saves over your file (closing or reloading the tab without a change does not; when the browser has no earlier version of the figure the canvas stays empty and nothing goes over the file until the user confirms on the status line; what the user makes meanwhile is kept in this browser, also across a reload, and is merged with the file once it is fixed): fix it right away. A valid edit taken
   in while the user has nothing unsaved is outlined on the canvas for a moment (green = added, amber = changed) with a
   toast ("Updated from the figure file: 2 added, 1 changed", Select, Ctrl+Z undoes it), and what looks wrong in the
   elements you added or changed (see `fig.check`) goes to the console.
2. **In the browser page**, a global `window.fig` exists:
   `fig.get()`, `fig.set(scene)`, `fig.add(type, props)`, `fig.update(id, props)`, `fig.remove(id or [ids])`,
   `fig.connect(a, b, props)` (an arrow attached to elements `a` and `b`, ids or `{id, side}`),
   `fig.connectMany(ids, {mode, ...props})` (mode `chain` / `star` = the first to each other / `fan` = each to the last; one step; returns the new ids), `fig.selected()`,
   `fig.refs()`, `fig.addRef(text)`, `fig.cite(ids, {style})`, `fig.refList()` (references and citations: see "Citations"),
   `fig.comments()`, `fig.reply(id, text, resolve)`, `fig.template()` (returns the poster template scene, 2400 × 1700;
   `fig.set(fig.template())` loads it)
   (`fig.add` and `fig.connect` return the new element's id; each call is one undo step and is saved; an unknown id in
   `fig.update` / `fig.remove` throws, and nothing is removed then).
   **One step for many changes:** `fig.batch(() => { fig.add(…); fig.update(…); … }, label)` makes everything inside
   one undo step and one save (async functions too), with a toast "Assistant: N changes · Ctrl+Z undoes them"; it
   returns what the function returns; if the function throws, what it did so far is kept as that one step and the error
   is thrown on. The user's own input (a click or key), Undo/Redo or 60 s end a batch early: what it does after that is ordinary steps, so keep a batch short and do not wait inside it for the user. Use it whenever you build or change more than a couple of elements, so the user can undo your work
   with one Ctrl+Z (each separate call is its own step, and 300 steps push out the user's own history).
   **Checks:** `fig.check(ids?)` returns `[{id, level, msg}]` (level `error` / `warn` / `info`, errors first) for the
   whole figure or the given ids: unknown types, fields (with "did you mean", e.g. `colour` → `color`) and icon kinds
   (with suggestions), values not among a field's choices (arrow `head: 'triangle'`), values that are no number,
   elements entirely off the page (left out of exports), text over text (an overlap of the drawn text of more than 3 px across and, up and down, more than 3 px and a quarter of the smaller of the two texts' heights), text that runs more than 4 px past the edge of the filled rectangle or section box it sits on (its anchor point inside it; the shape at least one line of the text high and wide, so a thin bar or an unfilled frame does not count), a color mark that is not one (`{##hex|…}`: drawn as typed), text printed below the size journals ask for
   (with a print size set), formula errors, missing pictures, a `frame` past an animated picture's last frame (or on one that does not move), 3D structures (a missing file, one that cannot be shown and why, parts or labels lines it cannot read, `plddt` on a file whose B-factors are not 0 to 100, 3D steps that do nothing (a view name it has not saved, a show or hide without its part, a chain its file does not have), info rows: its picture is made where 3D runs, steps without a still yet, the simple look over 200,000 atoms, exports get a picture), videos (a missing file, one this browser cannot play, `t1` not after `t0`, a video in a plain figure or without a Play row, which then shows only its poster; info rows: PowerPoint gets the video itself while Google Slides shows only its poster, PowerPoint may not play a WebM, and on the website with a cloud service a video or a large GIF is kept in this browser only), icons from a repository that ask for attribution, or a looked-up AlphaFold DB model, on a slide without a credit line (see "Icon expansions" and `structure`), and colors (`colorCheck()` → `{text, alike}`: text below
   4.5:1 contrast against what it sits on, 3:1 for large text = 18 pt or 14 pt bold; text on pictures is not checked;
   colors inside one chart, legend, network or Gantt chart closer than ΔE 10 in normal vision, deuteranopia or protanopia).
   Rows quote the words as drawn (marks such as `**` and `{#hex|…}` taken out). `fig.check({tight: true})` (also `{slides: true, tight: true}`,
   or `fig.check(ids, {tight: true})`) adds info rows for elements less than 12 px apart that neither touch nor nest (arrows, comments and
   boards left out): an option for a careful layout pass, never a default row.
   The user sees the same in Page → **Check colors** and the Export dialog. **Colors:** `cvdPreview('deutan' |
   'protan' | 'tritan' | 'gray' | '')` shows the canvas as seen with that color-vision type (this tab only: never saved
   or exported; `cvdPreview()` returns the mode); `recolorFig({'#old': '#new', …})` swaps colors everywhere at once
   (then `commit()`); `PAL_PRESETS` holds the colorblind-safe palettes of Edit palette… (Okabe–Ito, Paul Tol, viridis, cividis). `fig.add` and `fig.update` check what they were given
   and `console.warn` it; `fig.update` returns that list (`[]` = fine).
   **Finding things:** `fig.list()` (one row per element: `{id, type, name, text, kind, bbox: [x, y, w, h], group,
   hidden, locked}`, comments also `status` and `on`), `fig.findIcon(word, n = 8, {packs})` (icon keys for a word, ranked exactly like the
   Add panel's search (`palRank`, the first ten with variety by `palTop`; its first icon is the panel's first icon under All libraries, and the icons of the panel's "Most relevant" block are among its first ones: the panel also ranks items that are no icons, such as Text or the DNA helix): `fig.findIcon('mitochondria')` → `mito` first, also with every pack imported; icons of imported icon packs ticked in the Add panel's library list come too, see "Icon expansions"), `fig.iconLibrary(id?)` (the Add panel's libraries: no argument → `{shown, ticked, group, libraries: [{id, name, count, shown, hidden}]}`; `'all'` ticks every library, `'builtin'`, `'my'` or a pack id only that one, an array of ids those, `[]` none; see "Libraries"), `fig.schema(type)` (`{defaults, fields: [{key,
   kind, label, options}], common}`), `fig.select(ids)` (selects them and scrolls them into view, e.g. to show the user
   something or before align / group, which act on the selection; returns the selected ids).
   Multi-panel figures: `fig.labelPanels(ids, {style, size})` puts a bold letter above each panel's top-left corner in
   reading order (a group counts once; style `a`/`A`/`(a)`/`A.`, default the figure's own; 8 pt at the print size, else
   40 px; letters are text named `panel letter` with `panel` = the panel's id or `g:<group>`; running it again renumbers
   and re-places them), `fig.reletterPanels()` (a, b, c… again in reading order of where the letters are),
   `fig.arrange(ids, {cols, gap, gapMm, sameHeight})` (a grid in reading order, rows top-aligned, columns left-aligned,
   `gap` px or `gapMm` printed; letters move with their panels and a row with letters keeps at least their height from
   the row above; returns `{cols, rows, gap}`; these three are one-shot tools: for a grid that stays, with letters that
   follow the reading order by themselves, use a multi-panel layout, `fig.multi`, see "Multi-panel layouts"),
   `fig.printSize(size, mm)` (no argument: `{size, mm, ptPerPx}`; `size` = an `EXPORT_SIZES` key such as `"1.2"` for
   Nature double column, or `""` with `mm`), `fig.raiseText(pt)` (every text printed below `pt` raised to it, one step),
   `fig.posterCheck()` (a poster's check list, the Poster panel's: `[{kind, level, msg, id, name}]`, `[]` for a figure that is no poster; see `poster` under "Figure file format").
   Helpers you may call: `bbox(id)` (rendered bounds: of rich text, the words drawn, not the marks), `render()`, `commit()` (push to undo + save).
   `fig.prefs()` returns the editor's Appearance settings and `fig.prefs({theme: 'dark'})` changes them (theme
   light/dark/system, style classic/soft/flat/contrast, accent, layout std/swap/right, text, density, labels, motion,
   phone auto/on/off, start last/home/figure = what the plain address opens: where the user left off / Home / the last figure, pwin off/on = Sidebars in windows, below). They live in the browser only, never in the figure, and never change exports.
   Home has the editor's gear too (`#hmPrefs`, beside Back, on phones in Home's header): it opens the same Appearance dialog over Home (Esc closes the dialog first; Focus mode is not offered there).
   **Sidebars pinned or not** (GitHub issue #2, then my design): the pin at the top right of each sidebar (Add and Layers, Properties, Animations) toggles it. Pinned, it stays and the canvas makes room. Unpinned, it tucks into a labeled tab on a rail at its side of the canvas (the tabs of one side stack: Add and Layers, Properties, Animations); hovering a tab (a mouse) shows the sidebar over the canvas, beside the rail, while the pointer is on the tab or the sidebar; a click, Enter or Space keeps it open until a press elsewhere, Esc, F6 out of it or the tab again; only the tabs open a sidebar, never the bare edge. Focus mode (Ctrl+\) hides all of it, and F6 lands on a tab where its sidebar is unpinned; not on phones (sheets there). Kept in this browser (`localStorage` `fig.panels`, true = unpinned; the widths dragged at a sidebar's edge in `fig.lw` / `fig.rw`), never in a figure; the other open tabs follow a pin or a width at once. `fig.panels()` → `{left, right, animations}` (pinned or not); `fig.panels({left: false})` unpins the Add and Layers sidebar, `{right: true}` pins the properties.
   **Sidebars in windows** (for a second monitor; Appearance → Sidebars in windows, `pwin`, off by default; not on phones or touch-only tablets): a button on each sidebar's header moves that sidebar, the same live panel, into a window of its own, which the page writes itself as it writes the presenter view (a name of its own with random letters; a window that is not the page's is said and left alone; nothing loads from the network). The canvas takes its room and the sidebar's rail tab says "· window" (a click brings that window to the front). In the window everything works as in the editor: edits, the keys of that sidebar (typing in a field never reaches the canvas; Ctrl+Z, Ctrl+S, Delete, F5 do), its menus open there, F6 steps between the sidebar and the window's **Back in the editor** bar (in the editor F6 skips it), and theme, style, text size and density follow at once. A blocked pop-up is said and the sidebar stays. Closing that window, Back in the editor, turning the setting off, closing the Animations sidebar, or the editor page going away (reload, close, another figure) brings the sidebar back as it was, pinned or not; after a reload a bar offers **Open it again** (one window per click). Size and place are remembered in this browser (`localStorage` `fig.panelWin`); which sidebars are out is this tab's only. Dialogs open in the editor window (the sidebar's window says so). `fig.panels()` adds `out: {left, right, animations}` while a sidebar is out; `fig.panels({out: {right: true}})` opens one (a browser allows that only right after a click or key).
   **Phones**: under 700 px wide (or a short touch screen, a phone held sideways) the editor uses its phone layout
   (`html.phone`, `html.ph-land` sideways; `PHONE()` in the page): a bottom toolbar, the side panels as sheets,
   full-screen dialogs, Share… after an export; a structure's selected atom or bond gets buttons on top of its properties
   sheet (what a keyboard types), a network a Drag whole modules toggle; what is small on screen moves as a whole (its
   handles sit beside it or wait for zooming in), and an arrow's bend handle sits beside its line. `phone: 'off'` still keeps it under 560 px wide
   (no room for the side panels). `?phone=1` / `?phone=0` in the address force it on / off for that page
   without saving anything (`&file=` still picks the figure); the figure file and the API are the same.

Exports: in the page, `await svgString({transparent})` returns a standalone SVG,
`await makePng(W, dpi, {transparent})` returns `{bytes}` (W px wide, tagged with its dpi),
`await makePdf({mm, dpi, transparent, raster})` returns `{blob, notes}` (`notes` is plain data a script can read or `JSON.stringify`: `emb` the embedded faces, e.g. `["LiberationSans"]`, `fonts` `{family: standard PDF font}` for families that were not embedded, `chars` the characters placed as pictures) (a vector PDF page `mm` wide: text stays text in
embedded subsets of Liberation Sans/Serif/Mono for Arial/Helvetica, Times and Courier (with copy-able text), any other family in the standard PDF fonts Helvetica/Times/Courier (not embedded), at the widths it has on the canvas; math signs Liberation lacks in Symbol;
characters no PDF font has (CJK, emoji) and filters or patterns become pictures of 600 dpi (the export's dpi when higher; one over 6000 px is made smaller, and `pdfSay(r)` says the resolution and anything that could not be placed); `raster: true` = the whole
page as one picture at `dpi`), `await makeTiff(W, dpi, {transparent, lzw})` returns `{blob}` (RGB, RGBA when
transparent, LZW unless `lzw: false`), and `await exportPptx()` returns `{blob, print}` for a PowerPoint slide with editable
objects (Google Slides opens the same `.pptx`). **A slide as a video or a GIF:** Export → **Video (MP4)** or **Animated GIF**, or `await makeAnim({format: 'video' | 'gif', width, fps, seconds, smooth})` in the page, returns `{blob, ext, codec, W, H, fps, frames, ms, moving, notes}`: the slide shown, with its GIFs, animated pictures and videos playing, its 3D structures turning (where 3D runs: each frame drawn by the sealed frame at the export's own pixels; about the screen's vertical axis, one whole turn over the clip (12 s, `MOL_TURN_S`, when it sets the clip's length), or as the structure's first spin step turns it; where 3D cannot run it stays still and `notes` says why) and everything else as the PNG export draws it (`width` px, the longer side at most 1920, default 1080; `fps` 10 / 15 / 20 / 25, default 20; `seconds` 0 = one loop of the longest moving element, at most 60; every moving element loops). It is made frame by frame in the browser (`animPlan`, `axDraw`: still elements drawn once, each moving one from its own frames, placed, clipped and faded as its still) and encoded with WebCodecs' `VideoEncoder`: H.264 in an MP4 where the browser can (`mp4Mux`), else VP9 or VP8 in a WebM (`webmMux`; Firefox on Linux, for one); `webm: true` asks for a WebM. The H.264 settings the browser's encoder hands back are checked against the frames first (`avcFix`): settings that describe another size or are malformed (seen in Firefox on Windows) are made again from the first frame, and when that cannot be done, or the encoder fails although it said it could (a very small video on Windows), the video is made as a WebM and `notes` says why. A browser without `VideoEncoder` cannot make one (it says so). The file holds no metadata (no date, name or place; a WebM names SiliCoDraw as its muxing application, as the format asks). Over the size limit for videos (`SIZE_CAP.video`; the switch Allow files over the size limits lifts it) it stops and saves nothing, and so does Cancel (`signal: {aborted: true}`; the encoder, the worker and the videos it read are let go). The slide's own animations (entrances, motion paths) are not in it. The file goes to `exports/` (website: a download) as `<name>-<width>px.mp4` (or `.webm`, `.gif`). **The GIF** is written by gifenc (`lib/gifenc/`) in a worker (`lib/silicodraw/anim-worker.js`; on a page opened from disk, on the page between pauses): one palette of 255 colors for all frames, made from 8 sample frames (no flicker), plus a transparent index; each frame after the first only the rectangle that changed since the one before, with its unchanged pixels transparent (the still parts cost once); a frame that did not change adds its delay to the one before (delays in 1/100 s, rounded as they add up: 15 per second gives 7, 7, 6); it loops (`NETSCAPE2.0`) and holds no comment or other block (it passes `gifClean` unchanged); `smooth: true` (Colors: smooth shading in the dialog) dithers (smoother gradients, a larger file); no transparency (the page color). Over the size limit for GIFs (`SIZE_CAP.gif`, 50 MB; the switch lifts it) it stops and saves nothing; one whose frames would hold more than `ANIM_MAX` allows (2 billion pixels: 1920 × 1080 at 25 per second for 60 s is more) is refused before anything is drawn. Without `lib/gifenc/` the dialog offers no GIF and `makeAnim` refuses one. `copySelPng()` / `copySelSvg()` put the selection on the system clipboard as a PNG (2×, long side at most 4000 px, transparent) / SVG (right-click menu, Ctrl+Shift+C). The Export dialog (Ctrl+E) writes PNG/PDF/TIFF/SVG/PPTX into
`exports/`; its **Size** list (`EXPORT_SIZES`: journal columns such as Nature 89/120/183 mm, Cell Press 85/114/174,
Science 55/120/183, PNAS 87/114/178, PLOS 132/190, eLife 100/200, A0/A1 and US 36 × 48, 48 × 36, 44 × 44, 72 × 36 in posters) sets the print width and dpi and
checks the smallest text in pt (the built-in credit line "Made with SiliCoDraw.com", id or name `credit`, is left out of it and of `fig.check`'s size rows; Text sizes still lists it), the thinnest line (`exportCheck()`; exporting all slides: of every slide, naming it, `exportCheckAll()`) and pictures under 300 ppi at that width
(`picPpi(scene, mm)`; 150 for posters); the width is typed in mm, cm or inches (the unit is remembered in this browser, `fig.exportUnit`; Enter exports); the figure keeps the last choice as `exportMm` (to 0.1 mm), `exportDpi`, `exportSize`, which
is also its **print size** (Page panel: font size fields then show their printed pt; **Text sizes…** lists every printed
size and raises everything below a size in one step; a poster or full-page sheet on a page of another shape says how much of the sheet stays empty, `sheetGap()`, and **Give the page the sheet's shape** fixes it, `sheetPage()`; the Export dialog offers it too for a sheet picked there, `sheetPage(sizeKey, dpi)`, which also makes that the print size). A poster print size (or a custom one of 300 mm or more) also sets the PowerPoint slide to the printed size (`pptxMm(scene)`, `pptxSetup(PptxGenJS, W, H, mm)`), so font sizes there are the printed ones; journal sizes keep 96 px = 1 in. An SVG file written by Export (the page, the selection, each slide, Export several figures) carries the figure's print size as its `width`/`height` in mm (`svgString({mm})`; the selection: its share of that width), so Illustrator, Inkscape and slide software open it at its printed size and font sizes; the `viewBox` stays the page's px, and a figure with no print size keeps px. On a page wider than 2000 px, or with a poster print size, elements added from the Add panel start scaled (`addScale()`: body text about 28 pt at a poster size); `fig.add`, paste and files keep their sizes. You can POST bytes to `exports/<name>.png|svg|pdf|tif|pptx` yourself (a server
started before PDF/TIFF existed refuses those two: restart it).
Several figures at once: File ▾ → "Export several figures…" (`batchExportDialog()`): PNG/PDF/TIFF/SVG per
figure, one PDF with a page per figure (`pdfStart` + `pdfAddPage` per rendered scene + `pdfFinish`), or one `.pptx`
with a slide per figure (`pptxSetup` + `pptxAddScene` per rendered scene).
**Only the selection** (item 86): with elements selected, the Export dialog's row "Export: The whole page / Only the selection" (also
right-click → Export selection…) exports just them (their boxes plus 8 px; hidden elements and comments left out) as PNG, PDF, TIFF or SVG, at
a width in mm, cm, inches or pixels; the files are named `<name>-selection-…`, and the figure's print size and last export stay as they were.
Every Export dialog has a short **Publishing:** note (SiliCoDraw puts no license or condition on the figure; share-alike icons in it, CC BY-SA,
are named), and the PDF option has a note that text in any other font family is not embedded. **Copy style / Paste style** (right-click, Ctrl+Alt+C /
Ctrl+Alt+V; kept in this window's `sessionStorage` `fig.style`, never in a file) copy a look by what it means across kinds (fill, line color and
width, dash, corners, opacity, font, size, weight, arrow ends) onto the selection, one undo step; locked elements, comments and an icon's own
colors are left alone. **Replace picture…** (an image's right-click menu or side panel) gives an `image` a new `src` and keeps its place, size,
crop, rotation, border and animations, one undo step.

## Figure file format

```json
{ "version": 4, "w": 1600, "h": 900, "bg": "#ffffff", "palette": ["#6f86c8", "..."],
  "objects": [ { "id": "o1", "type": "text", "x": 100, "y": 80, "s": 1, "r": 0, "text": "Title", "size": 24 } ] }
```
Optional `refs` (the file's references) and `text` elements with `cite` (citations) or `refList`: see "Citations" below.
Optional `poster` (item 38): the file is a **poster** (a figure of poster size, edited in the editor as any figure): `{"v": 1, "cols": 3, "style": "boxes", "gapMm": 17.5,
"marginMm": 21, "sections": [{"id": "intro", "role": "intro", "el": "o7", "col": 0}, …], "checks": {"off": []}, "made": "2026-11-29"}` (every part but `v` optional;
`cols` 1–8, `style` `boxes` / `columns`, `gapMm` 0–200, `marginMm` 0–300, at most 60 `sections` whose `role` is one of title, authors, affil, intro, methods,
results, discussion, concl, take-home, refs, ack, funding, contact, other, logos, qr and `el` the id of the section box that holds it; `checks.off` names kinds of the
poster's checks that are not shown: text, offpage, ppi, sheet, colors, credits, overlap, lines, fonts, other, flow). **The smart layout's parts** (item 56): `"smart": {"on": true,
"plan": "classic", "flow": "balanced", "fill": "last", "logoMm": 25, "sideMm": 0, "headMm": 203.2, "footMm": 31.5}` (`plan` classic / side / logos-left / banner / open-foot,
`flow` balanced / strict, `fill` last / spread / none, `logoMm` 5–200, `sideMm` 0–600, `headMm` / `footMm` 0–3000 = the room kept above and below the main columns, in mm;
a poster made from a template may also keep `colW` = the columns' own widths, as many numbers 0.01–1000 as `cols`, only their shares count (left out: columns of one width),
`headFont` = the section headers' font, one of the editor's fonts, `headLine` 0–60 = a line of that many pt under each header, `headLineC` its #rrggbb color),
`"refs": {"auto": false}`, and in a section `zone` (head / main / foot), `items` (at most 40 per section: `{"el": "o12"}` = another element that belongs to the
section, top to bottom, with `w` 0.25–1 = its width as a share of the box's inner width, or `pin` tl / tr / bl / br with `dx`, `dy` in mm = kept at that offset from
that corner of the box), `span` 1–8, `brk` true / false, `auto` refs / mine, `sum` (6–16 lowercase letters or digits). The order of `sections` is the poster's reading
order (upper left first). An item whose element is not in the figure is removed when the file is read, and an element named twice stays where it is named first.
It is read strictly: a part that is not exactly this is repaired or removed and named (`fig.check`), a value that is no such object, of another `v`, or in a file with
slides drops the field; nothing of it is ever shown as markup. A file of a newer SiliCoDraw (a higher `rev`) whose poster field has parts this version does not know is
held (nothing made here is saved over it), as for any setting a newer version adds. Home → Posters' New poster writes it (also its From a PowerPoint template…, which turns a one-slide .pptx or .potx poster template into a poster, and its From my template…, which starts one from the user's own poster template), and so does **Poster tools…** on the Page panel of a figure with a poster print size. A user's poster template (item 108) is a file `lab/poster-layouts/<name>.json` of the figures folder, `{"silicodraw": "poster-template", "format": 1, "name", "made", "from", "scene"}`, whose `scene` is a poster figure with its content taken out (section boxes with short prompts and no `items`, the title, authors and affiliations as prompts, the bands and logos; never body text, plots, tables, placed figures or citations); the Posters wall's **Save layout as a template…** writes one, the templates' **New template…** and **Edit layout…** open a builder (page, columns, sections, bands, type and color, with a live preview laid out by the smart layout), and every read of one cuts it to that again. Change a template through the Posters tab, not by writing the file. A
figure without it is no poster and nothing changes for it. A poster's Page panel has a **Poster** section: its size, the **Poster check** (one list gathered
from the editor's own checks: text under the Poster group's 24 pt, which is the editor's rule of thumb with no source recorded; elements off the page;
pictures under 150 ppi at the print size; the page not the sheet's shape; contrast and look-alike colors; a missing icon credit line; text over text; a line
under 0.25 pt; which fonts the PDF prints as Helvetica, Times or Courier; each row with **Show it**), **Export for print (PDF)…** (the Export dialog with PDF
chosen) and **Name this version…**. The PDF embeds only Arial/Helvetica, Times and Courier (as Liberation): a poster set in another font prints in the nearest standard PDF font
at the same widths, not embedded (a known limit; say so). **Smart layout** (item 56, first version; the Poster section's **Layout: Smart · Manual**): the main sections are boxes in
`cols` columns, in the order of `sections`; each box is as tall as its content at the sizes it has (its text wraps at the box's width; its `items` stack under it one
padding apart: a plot or picture takes the column's width times `w` and keeps its shape, a text with a wrap width wraps at the column, anything else keeps its size;
items side by side move as one row; pinned items keep their corner); the breaks between the columns are chosen so the tallest column is as low as it can be (exact),
and the last box of each column reaches the bottom when that stretches it by at most 15 % of the column's height (`fill: last`; a column with more room than that ends
where its content ends, as with `none`, instead of in a tall, mostly empty box). Text is never made smaller: a column too tall gets a Poster check row (kind `flow`, with its size in
mm, and actions). The head and the strip at the bottom stay where they are (`headMm`, `footMm`); elements in no section never move. The **Sections** list reorders
(drag a row, or Alt+↑ / Alt+↓, Alt+Home / Alt+End): the poster is laid out again in one undo step. While a text is typed in place, the columns stay and only the
sections below it move; they are balanced again when the typing ends. An element added that lies at least 80 % inside a section's box joins it. **Manual** keeps every
position and stops the layout (one undo step); **Smart** first shows the order it read from the positions (columns left to right, each top to bottom), which elements
join a section, which are pinned and which stay free, and changes nothing until Apply (one undo step; nothing is deleted). New poster offers Smart (the default) or
Manual; a poster made before stays manual until switched. A named version never reflows. For assistants: in a poster with `smart.on`, the layout rewrites the
positions and heights of section boxes and their items at the next change, so change their content, `sections`' order or `items`, not their coordinates; set
`smart.on` to false to place them by hand. **My things** (item 60): while a poster is open (not a named version, not on a phone) the Add and
Layers sidebar starts tucked into its tab, for that window only (`sessionStorage` `fig.pstPanes`; the browser's `fig.panels` is not written; its tab and
pin bring it back), and a pane beside the canvas lists the user's own things by kind: plots, tables and schedule pictures from the Home tabs that are
there, the poster's reference list and My icons, with a search box. A click places one at the first free place, a drag where it is dropped (with
smart layout, into the section under the pointer, in the same undo step); each is the same linked element its tab's own "put in the figure" makes. **Figures** (item 83, first version) lists the user's other plain figure files (not posters or presentations, never the open poster) with a picture: a placed figure is a `custom` drawing with `source: "<figure>.json"` (the file's name at the figures folder's top level) and `link` (a token the user's record of placements lists for this poster, as for a placed table), drawn from that file as vectors at the element's `s` (with smart layout it takes the section's width, its shape kept). It follows its file: it is drawn again when the poster opens, when that figure is saved in another window, and within a few seconds when its file is changed outside SiliCoDraw (by hand or by an assistant). It is not edited in the poster: a double-click, Enter or right-click → Open the figure it shows opens that figure (the poster is saved first). A figure that contains the poster, directly or through figures placed in it, is refused (at most 4 levels of figures in figures); one that became a loop is drawn as a plain placeholder. When the file is missing (renamed, moved, deleted) or cannot be read, the poster keeps the drawing it last had and says so (a note as it opens, a line in the element's panel, and **Choose its file…** there, which lets the user pick the figure it shows from now on). A figure renamed inside SiliCoDraw is followed: the placement's `source` is changed to the new name when the poster is open (one undo step). **Keep its print size** (the element's panel; the Poster check's row about small text inside a placed figure) shows it as wide as it prints by itself (its own `exportMm`; without one, its own page size), as far as the page or its smart-layout column allows. A presentation has the same pane (hidden at first: its tab at the canvas edge shows it) and the same Figures choice (on the slide shown; followed on every slide). For assistants: writing such an element into a file does not make it follow (the trust rule asks first), and editing its `svg` is overwritten at the next update: change the figure file it names instead. Removing the field leaves a working figure.
Optional `seriesPal` (`["#0072b2", …]`, set by Edit palette… → "use for chart series"): data series, curves, survival
lines and network modules without a color of their own take these colors in order (after the chart's own
`color`/`color2`; a plot, function plot or survival chart still in its default colors, or added afterwards from the Add
panel or with `fig.add`, gets `color`/`color2` = the first two); without it they use each type's built-in cycle.
Objects are drawn in array order (last = in front). Common fields on every object except arrows
(which use `x1,y1,x2,y2`):
`x, y` (anchor = element center; text anchor = baseline-left/center/right per `anchor`), `s` scale,
`r` rotation (deg), `flip`. On every object, arrows included: `op` opacity, `locked`, `hidden`, `name`
(layer name), `group` (shared id of the outermost group) and `pg` (nested groups: the ids of the groups
inside it that the element also belongs to, innermost first; Ungroup takes off one level). A click selects a group's shown members; whatever is then done to the whole group (moving, nudging, resizing, aligning, changing the order, copying, deleting) its hidden members undergo too (`withHidden`), while a locked member stays put.
**Flip**: `flip: true` mirrors an element left to right about its anchor. There is no field for a vertical flip: it is `flip` plus a half turn (`flip` toggled and `r` = 180 − `r`), so `fig.update(id, {flip: true, r: 180})` flips an upright element top to bottom, and every export keeps both (PowerPoint `flipH` and its rotation). Users: Flip horizontally, Flip vertically and Rotate 90° in the side panel (under rotate), in the right-click menu and on phones on top of the element's sheet; Shift+H / Shift+V. The selection or a group flips as one piece about the middle of its box, one undo step (`flipSel('h' | 'v')`, `turnSel(90)`): a text among several keeps reading (its start / end swap; a text alone is mirrored, as its tick box does), an arrow's ends, curve and label side mirror, an end attached to an element flipped with it stays on the same part of that element (its side mirrors with it), and the motion paths of what is flipped are mirrored too. The rotate handle is a round button with a circular arrow (↻) above the selection; while it is dragged an arc around the pivot shows the turn.
**Crop** (every element but arrows, comments and boards): `"crop": {"l": 0.1, "t": 0, "r": 0.25, "b": 0}` = the fractions (0 to below 1;
`l` + `r` < 1, `t` + `b` < 1) cut from the left / top / right / bottom of the element's own drawn bounds, in its own frame (before
rotation and flip: a turned element is cropped along its own sides, a flipped one has its own left on the right). No crop = no
field; one that is no such thing (no numbers, out of range, percent instead of fractions, on an arrow) is dropped when the file
is read (the console says what was wrong with it), and `fig.update` / `fig.crop` name it. `x, y` stay where they are, so what is left stays exactly where it was. A side
with 0 is not clipped at all (an outline or label past the bounds stays whole there). Everything that works with an element's
bounds uses the cropped ones: selection, `bbox(id)`, `fig.list()`, align, guides, connector ends (they meet the cropped outline),
pinned comments, `fig.arrange`, animations, the off-page check; a press on the cropped-away part goes to what is under it. A
picture keeps `fit` / `fx` / `fy` as they are (its panel calls them Fill the frame / Stretch), with `crop` on top of its frame. Drawn as a clip (`cropWrap`: an unseen
`.cropframe` rect, a `clipPath`, the drawing in `g.cropped`), so SVG, PNG and TIFF have it, the PDF as a real clip (text stays
text); PowerPoint gets any other cropped element as a picture of what is seen of it (not editable there; `exportPptx()` counts them as
`cropped`; animations and groups stay). **What is cropped away from a picture is not in the exports:** the SVG (`svgString({cut: true})`,
what Export writes), the vector PDF, Copy as SVG and PowerPoint hold each picture cut to what is seen of it (its crop and Fill the
frame), at its own pixels as PNG, placed exactly where it was (`picSeen`, `picCutPx`, `picCutAll`, `pptxCut`); the figure keeps the
whole picture. Not cut: an SVG picture, and in PowerPoint an animated picture or a video (PowerPoint's own crop, `srcRect`, over the
whole picture). Export's **Cut pictures to their crop** (on by default; `exportPptx(say, {cut: false})`) off gives PowerPoint the whole
picture with its own crop (`srcRect`, fit and crop together), which can be changed there; `exportPptx()` counts the cut ones as `cut`.
Users: **Crop** in the side panel, the right-click menu or Shift+X (phones: on top of the element's sheet; an element smaller than 140 px on screen is zoomed to first) shows the whole
element with the rest dimmed and handles on the frame's sides and corners (dark; white on a dark page); drag them (inside the frame: move it), arrow
keys move the side last touched, Shift on a corner keeps the proportions, the panel has the sides in percent, proportions
(Free, 1 : 1, 4 : 3, 16 : 9, Original) and Reset crop; Enter, Done, a press outside or changing slides applies (one undo step; a frame left as it was changes nothing, so a crop that came from the file meanwhile stays), Esc cancels (an open menu closes first); zooming, Fit, Help and Appearance keep crop mode; the right-click menu then has Apply crop and Cancel crop;
**Remove crop** takes it off. Several selected (a group): Crop says to select one element, or to fuse them first (the fused
element is cropped as a whole). Convert to editable parts gives each part the crop as its own (parts outside it are left out),
Fuse and Save as icon keep it inside the new element. `fig.crop(id)` → the crop or `null`, `fig.crop(id, {l, t, r, b})` sets it
(sides left out = 0; throws on a bad one), `fig.crop(id, null)` or `fig.update(id, {crop: null})` removes it; in the page
`cropStart(id)` / `cropEnd(apply)` enter and leave crop mode, `cropFrame(o)` = the cropped bounds in the element's own frame.
Defaults for every type are in `DEF` in figure-editor.html; the editable fields in `SCHEMA`.

**How a file is read.** The editor reads every figure by its field table (`FIELDS`: the fields `DEF` and `SCHEMA` give each type, plus the
editor's own such as `group`, `from`, `crop`): each element is rebuilt from the fields its type has, each value checked by its kind (a number,
a color, a list of points, an id…).
- **An invalid value of a known field is replaced and named:** not a number, not a color, a color that would load something (`url(…)`),
  markup in a drawing, an id that is no id… becomes the type's default (or goes, or gets a new id that what pointed to it follows), and the
  console and `fig.check` name it ("schema read (read of x.json): bg = …: repaired: not a color, #ffffff").
- **What this version does not know is kept unchanged in this figure, dropped when copied elsewhere:** a field it does not have (a typo such as
  `colour`, a setting a newer SiliCoDraw added) on an element, a slide or the file; an element of a type it does not have; and a clean value of
  a known field that is not one of its own (an option such as arrow `head: "triangle"`, a number past its range, a print size, a citation
  style). Such a thing does nothing here (an unknown type draws nothing, an unknown option draws as the default meanwhile), is written back into
  the file exactly as it came, under its own name, as long as that field is not changed here (a change made here wins), and `fig.check` names
  it ("unknown field “colour” for text: kept unchanged in this figure (dropped when copied elsewhere), does nothing (did you mean “color”?)").
  `fig.get()` and `fig.comments()` show it under its own name, as the file has it; `fig.update(id, {name: null})` removes it. Elsewhere means
  a copy: copy and paste, Duplicate, Alt-drag, Add slides from figures…, Save as icon, thumbnails; Convert to editable parts, Fuse and the
  second column of a reference list make new elements without it. The first paste of a cut made in the same figure is a move and keeps it;
  `fig.set` keeps it, and `fig.addSlide` keeps the unknown fields of the slide and its elements and names those of the slide.
- **Names starting with `_` are reserved** for the editor: such a field in a file, or given to `fig.add`, `fig.update`, `fig.connect`,
  `fig.connectMany` or `fig.addSlide` (the slide or its elements), is dropped (and named); `_x` given to those calls too. Only `_x` inside a
  file, or in a whole figure given to `fig.set` (read as a file is), is read as data kept aside: the fields it names are read and checked like
  any other field, so never write one (the editor never does).
- **`rev`**: the editor writes `"rev"` (the revision of its field table) right after `version` at every save; leave it. A file with a higher
  `rev` was written by a newer SiliCoDraw: what this version does not know of it is kept as above, and a toast says so once. Only when its
  read would lose settings inside structures this version knows (an animation's new effect or kind, a new part of an atom, a bond or a sketch
  stroke) is the file held: nothing made here is saved over it, the status line offers Save a copy… and Edit anyway (asked first), and
  changes made meanwhile stay in this browser and come back at the next start in this browser, merged with the file (and held again while
  that version is there).
- **A file that cannot be read at all** (not JSON, cut off): the editor says why in plain words and offers **Save over it** (the old text is
  kept in the version history), **Move to trash** or **Show its text**; a file of a newer SiliCoDraw is never written over (Save a copy…).
  Fields of revision 4 (the data plots' new kinds and fields, a structure's `regions`) are not drawn by an older SiliCoDraw.

| type | key props |
|---|---|
| `text` | `text` (`\n` = line break; inline formatting in any text: `**bold**`, `*italic*`, `__underline__`, `~~strike~~`, `x^2` / `x^{2+}` superscript, `H_2O` / `CO_{2}` subscript (without braces only digits and signs: `x^{n}`, `x_{i}`), `{#hex\|colored}`; bold may hold italic and the reverse, `***x***` = both; `\*` `\_` `\~` `\^` `\{` type the mark itself; lone `*`, significance stars (`*p<0.05`, `***`) and snake_case are left alone, and so are sample names: a bare `_digits` after a word ending in two lowercase letters, or followed by `_`, stays as typed, e.g. `rep_1`, `ctrl_2`, `day_7_treated` (`log_2`, `t_0`, `C_6H_12O_6`, `x_1x_2` are subscripts; `rep_{1}` makes one)), `size`, `weight` 300–700, `italic`, `color`, `anchor` start/middle/end, `font` (a CSS font list; the panel offers Helvetica/Arial, Arial, Calibri, Segoe UI, Verdana, Georgia, Times, Courier monospace and lists any other font set in the file), `boxW` (wrap width, 0 = none; a word wider than it, such as a gene list, link or DOI, breaks after / - _ . , ; = & ? or else between characters (a link starts on a line of its own); species names never break; Chinese and Japanese text breaks between characters and Thai between words, never before a closing sign such as 。 、 ） 」 or after an opening one such as （ 「), `lh` (line spacing × size, blank = 1.25) |
| `chip` | pill label: `text` (`\n` = a second line; the pill grows), `size`, `fill`, `color`, `font` (as a text's; none = the default font; PowerPoint gets the same typeface as a text with that font) |
| `shape` | `kind` ellipse/circle/rect/triangle/diamond/hexagon/line, `w`, `h`, `fill`, `stroke`, `sw`, `rx`, `dash` |
| `box` | rounded panel: `w`, `h`, `rx`, `fill`, `stroke`, `sw`, `dash`. A **section box** also holds its own text: `text` (rich text, wraps to `w` minus `pad` on both sides and re-wraps when the width changes; the font size stays), `size`, `weight`, `anchor`, `valign` top/middle, `color`, `font`, `lh` (line spacing, blank = 1.25), `pad` (inner margin px, 16), `grow` (true: drawn as tall as its text needs, never shorter than `h`, growing downward: the top stays at `y` − `h`/2; `h` itself is not changed), and an optional header strip `title`, `titleSize`, `titleFill`, `titleColor`. Double-click (Enter / F2) edits the text in place; the side handles of a selected box (not turned) change `w`. PowerPoint gets one native shape holding the text (the header as a second shape with rounded top corners, and the outline as a third on top, grouped with it). A box without `text` and `title` draws as before. |
| `arrow` | `x1,y1,x2,y2` (absolute), `route` line/elbow/elbowH/elbowV, `bend` (line only), `head` and `tail` markers: arrow/open/bar (inhibition ⊣)/circle/diamond/none, `style` solid/dashed/dotted, `color`, `width`, `label` (`\n` = line break), `labelSize`, `labelPos` (0–1 along the drawn line; blank = the middle, on an elbow the middle of its longest leg), `labelOff` (px beside the line, + = left of the direction it runs), `labelBg` auto (the page color)/none/a color. `route: "elbow"` bends up to twice: ends on sides facing each other make a Z (`mid` = where the middle leg is, 0–1 of the way, default 0.5), sides facing the same way a loop (U, `loop` = px beyond the farther end, default 24; its own field, so a Z's `mid` never moves a loop; the legs at the ends are never drawn shorter than a marker, 6 + 3 × `width` px, so a `mid` of 0 or 1 or a `loop` of 0 still enters the side straight on), a target behind its side an S; one side across and one up/down an L; free ends face each other. The editor writes `dirs` (the two ends' sides, e.g. `"ew"`) for attached ends; leave it. `elbowH`/`elbowV` = one bend (across first / up/down first). Older `head: end/both` + `dash` still load. **Connectors:** `from` / `to` attach the start / end to an element so it follows it (moved, turned, resized, aligned, undone, edited in the file): `{"id": "o12"}` = auto (the side facing the other end; elbow routes pick matching sides, and elements side by side or one above the other get a straight line), or with `"side"`: `"n"`/`"e"`/`"s"`/`"w"` (that side's middle) or a number 0–1 (a point of the outline, clockwise from the top middle: 0.25 = right middle, 0.5 = bottom). The editor keeps that end's coordinates on the element's visible outline, `gap` px (default 4) outside it; leave them as they are when you edit the file (the file keeps the old coordinates until the next change made in the editor; `fig.get()` has the current ones). Both ends on the same element: only the start stays attached; an elbowH/elbowV whose fixed side it cannot meet at a right angle switches to the other one, or to `elbow` (right side → left side, loops). Several ends in the middle of one side of an element are spread along it in the order of their other ends (a straight connection through a stretch two elements share keeps its point; `spread: false` on an arrow keeps it at the middle). `fig.update` with `x1`/`y1` (or `x2`/`y2`) frees that end; an end whose element is deleted stays where it is, free. Users attach by dragging an end onto an element or with **Connect** (two or more selected: a chain; also "1 → each" and "each → last"; new arrows take the look of the arrow last selected). **Reverse direction** (an arrow's side panel, right-click) swaps its start and end with what they are attached to and keeps the drawn path: `bend` and `labelOff` change sign, `mid` and `labelPos` become 1 − the value, `dirs` is swapped and `elbowH` ↔ `elbowV`. Changing `route` (panel or `fig.update`) to an `elbowH` / `elbowV` that cannot meet a fixed side at a right angle takes the other one, or `elbow`, as dropping an end does. PowerPoint export: connectors glued to the shapes (`elbow` Z/U as bentConnector3, its label a separate text box). |
| `fplot` | function plot: `fns` (one expression of x per line, e.g. `sin(x)`, `a*exp(-b*x)`, `f(x) = x^2 - 2`; `#hex` sets the color), `params` (`a=1, b=0.5`), `xmin`, `xmax`, `ymin`/`ymax` (blank = auto), `w`, `h`, `axes` origin/box/none, `grid`, `legend`, `xlabel`, `ylabel`, `labelSize`, `sw`, `color`, `color2`. Parser: + − × ÷ ^, implicit multiplication, pi, e, sin cos tan asin acos atan sinh cosh tanh exp ln log log10 log2 sqrt cbrt abs floor ceil round sign min max pow atan2. |
| `geom` | live geometry: `kind` polygon/path/angle (an angle is its first 3 points; the panel trims the others when the kind becomes angle), `pts` `[[x,y],…]` in element coordinates (dragged by handles), `showAngles` (arcs + degrees, right-angle marker), `showSides` (lengths), `showArea`, `unit` (px per unit), `suffix` (a unit such as `cm` is written after a space: "3.2 cm"), `decimals`, `fill`, `stroke`, `sw`, `labelSize`, `color` |
| `vec` | vector from the origin: `vx`, `vy` (units), `unit` (px per unit), `label`, `showComp`, `showAxes`, `showValues` (components, magnitude, angle), `decimals`, `color` |
| `ucircle` | unit circle: `theta` (°), `rad` (radius px), `showSin`, `showCos`, `showTan`, `decimals`, `color` |
| `mgrid`, `numline` | coordinate grid (`w`, `h`, `step`, `axes`, `labels`); number line (`min`, `max`, `step`, `len`, `marks` lines `name: value`) |
| `gantt` | a whole Gantt chart; origin = top-left. `title`, `titleSize`, `titleStyle` bold/normal/italic, `cols` (`Nov\|Dec\|Jan…`), `colW`, `halves` (half-column dividers), `snap` (drag step in column units), `labelW` (label column), `rowH`, `barH`, `rx`, `labelSize`, `labelPos`, `colLabelSize`, `msSize`, `legend`, `legendSize`, `zebra`, `color`, `lineColor`, `today` (column units, red dashed line). Lists, one entry per line: `tasks` = `label\|start\|end\|phase[\|opacity]` (times in column units: 0 = start of first column, 1 = its end, 0.5 = half); `phases` = `key\|#fill\|legend label[\|flags[\|#stroke]]` (flags: `dashed`, `hidden` = not in the legend); `milestones` = `at\|row\|label` (row 1-based; `at` = a time, or `start`/`end` = attached to that row's bar so it moves with it); `deps` = `fromRow>toRow`. `labelPos` left/before/after/bar decides where task labels sit (before/after/bar travel with the bar). Users drag bars/ends/milestones on the canvas; you just edit the lists. |
| `icon` | `kind`: one of ~2600 flat icons in `ICONS` (cells & tissues, molecules & genetics, aging & hallmarks, immunology & infection, anatomy, organisms, chemistry, analytical chemistry, lab, techniques & assays, medicine, mind & behavior, statistics, AI & computing, mathematics, physics, engineering, energy & electronics, transport, earth & climate, astronomy & space, ecology & agriculture, environmental microbiology, society & economics, research & teaching, business & management, geography & cities, food & sport, history & humanities, arts & language, symbols; grouped in `ICON_GROUPS`; `Object.keys(ICONS)` lists them, e.g. cell, neuron, mito, receptor, gpcr, kinase, antibody, tcell, macrophage, bacterium, phage, virus, lungs, liver, colon, mouse, nematode, killifish, fly, yeast, molecule, atom, beaker, flask, pipette, microscope, westernblot, elisa, patchclamp, stethoscope, elder, rapamycin, metformin, mtor, sirtuin, sabgal, centenarian, gompertz, methanogen, biofilm, soilprofile, nitrogencycle, wwtp, sedimentcorer, metagenome, scatter, boxplot, heatmap, neuralnet, robot, sigma, matrix, magnet, bulb, wrench, car, satellite, volcano, wheat, solarpanel, survey, coin, headmind, apple, galaxy, scroll, target, warning), `size`, `c1` (main color), `c2` (accent), `label` (`\n` = line break), `labelColor` (blank = #374151), `grp` (icons of a repository and the user's own: colored by groups of similar colors, see "Color groups" under "Icon expansions"; a built-in icon keeps its two colors). New icon: add `ICONS.key={n,t,c:[c1,c2],d:(a,b,o)=>svg}` drawn in a 100×100 box centered on 0 and list the key in `ICON_GROUPS`. |
| `formula` | a LaTeX formula typeset to vector paths: `tex` (LaTeX, e.g. `\frac{dN}{dt} = rN`), `size` (font size px), `color`, `display` (true = large Σ ∫). The editor typesets it with MathJax (`lib/mathjax/`, else a CDN) and stores the paths in `paths`/`vb`; just set `tex` and let the page render. Users edit it with the formula builder (double-click). MathJax's `\href`, `\class`, `\cssId`, `\style` and `\data` are switched off (its html extension never loads, not even through `\require`), and the typeset result passes `svgScrub`: a formula is drawing, never a link. |
| `plot` | a small chart from typed values: `kind` bar/line/scatter/box/pie, `data` (one line per item: bars `label: value ± err`, box `label: raw values`, line/scatter `name: x,y x,y …` or `name: y y y`, pie `label: value`; `#hex` at the end sets the color), `w`, `h` (plot area), `color`, `color2`, `xlabel`, `ylabel`, `labelSize`, `ymin`/`ymax` (blank = auto), `axes`, `legend` (a key of the named series: line and scatter only; a bar or box label wider than its slot wraps at spaces) |
| `dplot` | a **data plot** from a table, with statistics (see "Data plots" below): `kind` dot/bar/box/scatter/line/km (Kaplan–Meier)/paired (each subject's mean per condition joined by a line; needs `colSubject`)/stack (counts: see below)/mosaic (counts as a mosaic: see below)/trace (a signal over an axis: see below)/calib (a calibration line with LOD and LOQ: see below)/stick (a mass spectrum)/heat (a matrix; both: see "Analytical plots" below)/slope (a slope chart: two values per item joined by a line, each end named with its value; `colX` the column of the two values, e.g. year, `colSubject` the item, `colY` the value)/dumbbell (the same columns, a row per item with a dot at each value; `sortBy` blank = by the difference, `a`, `b` or `table`)/area (stacked amounts over `colX` by the category `colGroup`; `areaMode` blank = amounts, `pct` = percent of each total)/ridge (a density curve per group of `colX`, values in `colY`; `bwRule` blank = Scott's rule, `silverman`)/hist (a histogram from a table of bins: `colLo` the bin's start, `colHi` its end, `colY` the count; `ymax`, `refLines`)/forest (a forest plot: `colX` the label, `colY` the estimate, `colLo` / `colHi` the interval's ends, `colGroup` headings, `colN` a number column at the right that sizes the squares; a row whose label starts Overall, Pooled, Total, All, Summary, Combined or Random-, Fixed- or Common-effect(s) is drawn as a diamond; the dashed line marks no effect: 1 with `yscale` log10 or log2, else 0; `estLab` blank = each estimate and interval written at the right, `none`)/likert (diverging bars of answers on a scale: `colX` the statement, `colGroup` the answer, `colY` the count, `order` the answers from one end of the scale to the other, `colFacet` a panel per value; `likSort` blank = most agreement at the top, `table`; `pctLab` blank = percents in each part, `none`)/dose (a dose–response curve: `colX` the dose on a log axis, `colY` the response, `model` blank = the four-parameter logistic with EC50, `mm` = Michaelis–Menten (`colX` the substrate concentration, `colY` the rate, `colGroup` a curve each; Km, Vmax), `lb` = Michaelis–Menten drawn as Lineweaver–Burk), `table` (the table as TSV text, first line the headers, one row per line), `colX`, `colY`, `colGroup`, `colSubject` (column names), `subjMeans`, `center` mean/median, `err` sd/sem/ci95/none, `whisk` tukey/minmax, `points`, `fit`, `band`, `test`, `compare` control/all, `correct` holm/bonferroni/bh/none, `show` p/stars/none, `ns`, `showN`, `nLabel`, `w`, `h` (plot area), `xlabel`, `ylabel`, `ymin`/`ymax` (blank = auto), `yscale` linear/log10/log2, `exTable` (excluded values, the same columns: drawn hollow, never tested), `meanLine` (paired: the means joined by a thick line), `labelSize`, `tickSize`, `lineW`, `pointR`, `color`, `colors` (lines `group: #hex`), `order` (group names, one per line), `legend`, `dataSet`, `dataHash`, `dataKeep`; survival (`km`): `kmTable` rows/counts, `colCens` (the number censored in a count table), `band` (the 95 % interval), `marks` (censor marks), `atRisk` (the number at risk under the plot), `medLine` (median survival lines), `hrText` (off by default: “HR (95% CI)” of each group against the first above the curves, with `test: 'logrank'`); scatter (`scatter`): `refLines` (one per line, `x = 1` or `y = 2`, optionally `: label`; at most 20; also on `hist`), `colLabel` (a column whose text labels each point, in the table's order: labels never overlap one another, one with no clear place is left out and the side panel says how many, one set off its point gets a thin leader line), `colXErr` / `colYErr` (± uncertainty columns drawn as error bars; with `colYErr` the line is weighted by it); line (`line`): `endLabels` blank = a key, `end` = each line named at its end, `facets` blank = one plot, `same` = small multiples on the same axes (the other lines thin and gray behind each), `free` = small multiples each with its own y axis, `xbands` (shaded periods, one per line `from to: label` in the x axis' numbers, at most 40); after the sixth line the lines are dashed; heat map (`heat`): `clust` none/rows/cols/both (clustered with dendrograms, at most 2,500 rows or columns), `clLink` average/complete/ward, `clDist` euclid/corr (1 − r), `zrow` (each row as z-scores); traces (`trace`): `layout` overlay/stack, `peakProm`, `vmarks`, `colGrad`, `y2label`, `xrev`; calibration (`calib`): `lim` resid/blank/none; mosaic (`mosaic`): `mzShade` blank = a color per outcome, `resid` = shaded by the adjusted residual |
| `elem` | periodic-table tile: `symbol`, `number`, `mass`, `name`, `size`, `fill`, `stroke`, `color` |
| `membrane` | a bendable, extendable lipid bilayer (or monolayer, beads, tube): `pts` `[[x,y],…]` in element coordinates define a curve (Catmull-Rom through the points; `smooth:false` = straight stretches); `kind` open/closed (closed = vesicle or cell outline, filled with `fill` at `fillOp`); `style` bilayer/monolayer/beads/tube; `spacing` (px between lipids; the count follows the length automatically), `head` (radius), `tail` (length), `c1` head color, `c2` tail color, `sw`. Users drag the points: an end point extends it, a middle point bends it; panel buttons Add point / Remove point / Extend / Make circle / Straighten / Flip sides. |
| `chem` | a structural (skeletal) formula. Easiest: set `smiles` (e.g. `CCCC(=O)O`, `c1ccccc1`, `Cn1cnc2c1c(=O)n(C)c(=O)n2C`); the editor parses it (organic subset, bracket atoms with charge/H, ring closures, branches, aromatic atoms kekulized, `.` fragments) and lays it out (rings as regular polygons, fused rings, zigzag chains, substituents outward). Explicit model: `atoms` `[{x, y, el, q, h}]` in element coordinates, `bonds` `[{a, b, o:1|2|3, st:''|'wedge'|'hash'}]`; `applied` = the SMILES the atoms came from (set `applied:''` to force a re-layout). Also `bondLen` (40), `labelSize`, `sw`, `color`, `showC` (label carbons), `showH` (implicit H on heteroatoms). Users grow and edit structures on the canvas: click an atom → blue dots mark free bonds, type an element letter, 1/2/3 bond order, W/D wedge/hash, +/− charge, Del. Bridged ring systems are laid out approximately. What a SMILES has that cannot be read (a ring number or branch left open, an unknown element or character, an element outside the organic subset without brackets: write `[Na+]`) is named under the field and by `fig.check` (`smilesParse(s).warn` in the page). An atom label is centered on its element; a heteroatom between two bonds gets its H above or below it. |
| `netmed` | network-medicine diagram (STRING-like): `modules` lines `name\|dots\|#color\|gene,names` (one module per line, max 12), `bg` unassociated dots, `overlap` dots shared by neighboring modules, `pIn`/`pOut`/`pMB`/`pBB` link chances (inside a module / between modules / module dot to unassociated dot / among unassociated dots; a degree-corrected stochastic block model with a fixed random number per pair, so settings changes keep existing links), `hubs` 0–1 (heavy-tailed dot weights: a few hubs), `spacing` (module spacing in a fresh layout), `connect` (keep modules connected), `hideIsolated`, `drugs` lines `name\|targets\|#color\|spread\|A=0.9;B=0.2` (targets = number of target dots; spread 0–1 = targets close together vs spread across the network; per-module proximity 0–1 by module name or letter: 1 = targets inside the module, 0 = as far as the network allows, a module left out has no say; targets are picked by shortest-path distance to the modules; older `name\|module\|targets\|#color` lines still load; the panel has sliders per drug; `showStats` lists each drug's average target distance to every module (Guney 2016 "closest" proximity)), `seed`, `w`, `h` (layout area), display options (`showEdges`, `edgeFilter` all/within/between, `edgeColorMode`, `edgeColor`, `edgeW`, `edgeOp`, `curved`, `bridgeHi`, `bridgeColor`, `showBlobs`, `blobShape` hull/bubble, `blobStyle` fill/outline/dashed, `blobOp`, `blobPad`, `nodeR`, `sizeByDegree`, `nodeStyle` flat/ring/string, `bgColor`, `nodeStroke`, `nodeSW`, `showLabels`, `labelSize`, `showNodeLabels`, `nodeLabelSize`, `focus` (module names/letters to highlight), `showLegend`, `showStats` (largest connected piece per module and the network separation s(A,B))). State: `pos` `{dotKey:[x,y]}` (keys `m<id>:3` = dot 4 of the module with stable id `<id>` from `mids` (ids follow the module lines by name, also `dids` for drugs), `o<idA>-<idB>:1` shared, `b:7` unassociated, `d<id>` drug; delete `pos` to re-layout), `addE`/`delE` hand-edited links as `"key~key"`. Users drag dots on the canvas (Shift = whole module) and click two dots to add/remove the link. Panel **Scatter randomly** puts every dot at a random spot (links stay; `scattered: true`, the clustered positions kept in `posClustered`) and **Gather into modules** animates them back (page functions `nmScatter(o)` / `nmGather(o)`). |
| `scalebar` | microscopy scale bar: `len` (px), `label` (e.g. `50 µm`), `thick`, `size`, `color`, `pos` above/below |
| `image` | `src` (`assets/...` or data URL), `w`, `h`, `fit` crop/stretch, `fx`, `fy`, `rounded`, `border`. `fit: "crop"` (new pictures): `w` × `h` is a frame the picture fills without distortion, `fx`/`fy` 0–1 pick the part shown (0.5 = centered); `"stretch"` = drawn at exactly `w` × `h` (a file without `fit` loads as stretch, so older figures look the same; the panel keeps a stretched picture's proportions and has Original proportions). Same width/height/size scale a picture with `s`. PowerPoint gets the whole picture with its own crop. Pictures the user inserts in other formats (TIFF, HEIC, BMP, AVIF) are stored as PNG (HEIC as JPEG) first (`imgConvert`, TIFF through `tiffDecode`), so `src` is always PNG, JPEG, GIF, WebP or SVG. A JPEG, PNG or WebP loses its metadata at insert (also through Import of a .zip or a folder) and again in every export that copies its bytes (SVG, vector PDF, PowerPoint, Copy as SVG, Save all figures): a JPEG keeps only its image segments, JFIF, Adobe's segment, the ICC profile and the orientation (as a minimal Exif), so Exif (GPS, camera, thumbnail), XMP, IPTC, C2PA, comments, stray bytes between segments and what follows the picture's end go; a PNG keeps only `IHDR PLTE IDAT IEND tRNS gAMA cHRM sRGB iCCP sBIT pHYs bKGD cICP mDCv cLLi acTL fcTL fdAT` (and the orientation); a WebP only `VP8 VP8L VP8X ALPH ANIM ANMF ICCP` (and the orientation), with its VP8X flags fixed. The pixel data is the same bytes (`picClean`, `picCleanUrl`); one whose structure cannot be taken apart is drawn once and encoded again (JPEG at 0.95, the others as PNG; `picSafe`, `picRecode`), never kept as it came. An SVG picture is cleaned by svgScrub's rules plus no comments, `<metadata>`, `inkscape:` / `sodipodi:` parts or `data-` attributes, and one with a `<use>` bomb is refused (`svgPicClean`). A GIF keeps only its header, screen, color tables, frame control blocks, frames, the loop block (`NETSCAPE2.0`) and its ICC profile, so comments, plain-text blocks, XMP, every other application block and what follows its end go (`gifClean`); one that does not parse is refused. **Animated pictures** (GIF, animated PNG, animated WebP) stay `image` elements: at insert at most 50 MB each (`SIZE_CAP`; File ▾ → Where figures are kept… → Allow files over the size limits lifts it, per browser) and never over 8,000 px on a side, 2,000 frames or 2 billion pixels in all frames (`ANIM_MAX`, always: read from the file's structure before anything decodes it, `animInfo`); never reduced to 2400 px or drawn again as one frame (`picRecode` refuses them); on the website one over 1 MB is kept beside the figure (`SiliCoDrawWeb.media`: this browser, or a linked folder's `assets/`; named `assets/<name>` in the figure), one of 1 MB or less in the figure. They play on the canvas (a pause button on a selected one, this window only; Appearance → Animations: Fewer stops them all) and in the slideshow; still exports show one frame. Optional `frame` (0 = the first, the default) is the frame that PNG, TIFF, PDF, SVG, Copy as PNG / SVG and thumbnails show (the side panel's "frame in still exports", a slider with a preview); `poster` is a PNG of that frame the editor stores when it is picked there (`assets/`, or on the website in the figure or beside it), used only where the browser cannot pick the frame itself: when you set `frame` by hand, leave `poster` out. PowerPoint and the slideshow get the animated picture (one with rounded corners, or a crop with a border, becomes its still in PowerPoint), and so does Export → Video (MP4) or Animated GIF, where it plays from its first frame (see "Exports"). `fig.check` warns when `frame` is past the last frame or the picture does not move. |
| `video` | a video (MP4, M4V or WebM): `src` (`assets/<name>.mp4`, `.m4v` or `.webm`: never in the figure file), `poster` (a JPEG of the frame at `pt` seconds, in `assets/`, on the website in the figure when 1 MB or less, else beside it), `w`, `h`, `fit`, `fx`, `fy`, `rounded`, `border`, `crop` (as `image`), `loop`, `muted` (default true: sound off), `t0` / `t1` (start and end in seconds; `t1` 0 = to the end), `vol` (0–1), `pt` (the poster's time). The user inserts it with Add panel → Image / plot… (also drop and paste; a `.mov` only when this browser plays it, else the message says to save it as MP4): it is stored as a file (desktop `assets/`, the server answers `Range` there; website `SiliCoDrawWeb.media`: this browser, or a linked folder's `assets/`; with a cloud service it stays in this browser and the figure says so), at most 500 MB on the desktop and 200 MB on the website (`SIZE_CAP.video`; File ▾ → Where figures are kept… → Allow files over the size limits lifts it; 2 GB per upload stays), never over 4K (3840 × 2160) or 30 minutes (`VID_MAX`, always). It loses its metadata at insert, at Import and in Save all figures / the .zip (`vidClean`: an MP4's `udta`, `meta`, `uuid` (XMP) and `©` boxes become `free` boxes of the same size, a WebM's Tags, Attachments and Title become Void elements of the same size; the frames stay the same bytes; one whose structure cannot be walked is refused). The canvas, thumbnails and every still export (PNG, TIFF, PDF, SVG, Copy as PNG / SVG) show the poster (the canvas adds a play mark, never exported); **PowerPoint gets the video itself** (`pptxVideo`, `pptxVidPut`): its cleaned bytes (stored, not compressed) with the poster as the picture shown before it plays, its crop (one `srcRect`: the part `fit` / `fx` / `fy` show, then `crop`), rounded corners, border and turn, `t0` / `t1` as PowerPoint's trim (`p14:trim`: `st` = ms cut from the start, `end` = ms cut from the end), its Play row as PowerPoint's own Play (a `mediacall` effect, `playFrom`, in the slide's timing) and loop and sound on its media node (`p:cMediaNode`: `repeatCount`, `mute`, `vol`); it is never put in a PowerPoint group. A video whose file is missing or does not parse goes in as its poster picture (the Export dialog says so). The Export dialog warns when the videos are over 200 MB together (the browser holds the whole file in memory while writing it: when it runs out it says so and writes nothing) and refuses over 3.5 GB (the zip it writes ends at 4 GB). PowerPoint may not play WebM; Google Slides does not play a video stored in a .pptx (put the video in Google Drive and insert it there). **It plays in the slideshow through an animation row** of kind `media`, fx `play` (below; the pane shows "Media · Play"): `fig.animate(id, {kind: 'media', start})` (on the video itself, also in a group; a plain figure becomes a file with slides), or Start in its side panel (in a presentation): On click, With the slide (the first row, `start: 'with'`), After the previous step, Not played. There it plays from `t0` to `t1` (then it stops on that frame, or starts again at `t0` with `loop`), muted unless `muted: false`; its Play row lasts the clip (`t0` to `t1`, or to the end; one pass when it loops), so a row that starts After previous begins when the video ends, in the show and in PowerPoint alike; going back a step shows the poster again; the presenter view shows the poster and "Video 0:12 of 0:30" and plays no second copy. The side panel also has Loop, Sound and volume, Start at, End at (over a strip of 8 frames of the video, drawn in this tab and never saved), Poster frame (stores a new `poster`) and Preview (plays it in place). `fig.add('video', {src, w, h, loop, muted, t0, t1})`: `src` must be a file already in `assets/` (an assistant cannot hand over a video's bytes; without `src` an empty video); without `poster` the editor makes one from frame `pt` for the canvas and exports (not saved). Save videos as MP4 (H.264): every browser plays it; WebM does not play in every Safari. Export → Video (MP4) or Animated GIF plays it from `t0` to `t1`, looping, without sound (see "Exports"). |
| `structure` | a **3D structure** (item 14; UI "3D structure"): `src` (`assets/<name>.cif`, `.pdb` or `.bcif`: never in the figure file, kept beside it as a video is; on the website `SiliCoDrawWeb.media`), `look` cartoon+ligands (default)/cartoon/surface/surface+cartoon/sticks/spheres, `color` chain (default; a model of AlphaFold DB added by drop or Look up starts with `plddt`)/plddt (AlphaFold DB's four bands, read from the B-factor column)/ss/rainbow/element/hydro/bfactor/one (with `c1`), `parts` (lines `selection \| look \| color`: look cartoon/sticks/spheres/surface/hide, color one of the colorings or `#rrggbb`; sticks and spheres default to element colors), `labels` (lines `selection \| text`: drawn by the viewer in 3D, at the middle of the part; a blank text names each residue of the part, "Tyr 72" (a ligand by its name, "ATP"; with several chains of protein or nucleic acid "Tyr 72 (A)"; a part of more than 25 residues gets the viewer's own label on each), a text of your own is written as it is, at most 60 characters; every label is drawn at the figure's text size (the size a new data plot's axis titles get at the print size; so a smaller print or a smaller structure makes them a larger share of the picture, at most 15 %), the same size in the picture near or far, in front of the atoms, and where two would overlap the later one moves beside or above its part, placed again for each view a still, an export or a step ends on and when a hand's turn stops), `regions` (item 90, **colored regions**: lines `name \| selection \| color \| look`, the first line on top where regions overlap; a name of letters, digits, spaces and `- _ . ( ) ' + /` (at most 40 characters, unique in the structure), a selection, a color `#rrggbb` (blank: its own colors), a look blank (as it is)/cartoon/sticks/spheres/surface/hide; a color paints the region on every representation of the look, a look adds that representation of it (a cartoon where the look draws one already is not drawn twice), hide takes it out, and a region with a look shows atoms a region below it hid; at most 50; a line with neither color nor look is a name only, for steps), selections in our small words: `all`, `protein`, `nucleic`, `ligands`, `water`, a chain `A` (one or two characters, or `chain ABC`), a residue `A:45`, a range `A:45-60`, a residue name `HEM` (three to five characters, or `res ATP`), (item 90) several of them joined by commas (`A:10-40, B, HEM`, at most 50) and, in `parts`, `labels` and a 3D step's `sel` (not inside `regions`), a region by its name (`region Active site`, any letter case; a step's `sel` keeps at most 60 characters); `view` = the camera `{q: [x, y, z, w], c: [x, y, z], d}` (a unit quaternion, the point looked at and the distance in Å; null = the whole molecule, which the editor then fills in), `views` = saved views `[{name, q, c, d}]`, `bg` '' (none: the page shows through) or a color, `quality` print (soft shadows and outlines)/fast, `model` (an NMR ensemble's model, from 1), `source` (where it came from, text), `w`, `h`, `rounded`, `border`, `crop` (no `flip`: a mirrored structure would be another molecule, so Flip leaves it as it is and says why (turn it in 3D instead), and a `flip` in a file is not drawn); `poster` (a PNG of the view in `assets/`, on the website in the figure when small) and `pkey` (what it was made from) are written by the editor: leave them out. The canvas shows the poster with a small cube mark (never exported); with Live 3D off, **double-click** (Enter, **Turn in 3D** in its panel or the right-click menu, a double tap) lays the live viewer over it (upright, the size on screen): drag turns, Shift+drag moves, the wheel zooms, a click names the atom; Done, Esc or a press outside keeps the view (one undo step). **Live 3D** (Shift+L, the right-click menu, the ⋯ menu or the switch under a structure; off by default; not on phones) is a setting of this browser (`localStorage` `fig.keep3d`), never a field: it keeps up to 3 structures of the canvas live while the user edits the rest, and each live one IS that live view, all the time, with no double-click (livesel): drag turns, a right drag (or Ctrl+drag) moves the view, the wheel zooms the structure in use (over another live structure it scrolls the page, as a touchpad's two-finger scroll must; Ctrl+wheel, a pinch, and Shift+wheel stay the canvas's; Alt+wheel zooms any), a click names the atom and selects a part with the keys below, and the same press selects the element and makes it the structure in use: its bar (Color…, Label, Reset view, Save view…, Animate this…; no Done), its panel and the Animations sidebar act on it at once; its 10 px edge moves it, its handles resize and rotate it, Delete, copy and the arrows act on the element; selecting anything else, the page or Esc ends it (its frame stays live); double-click, Enter and Turn in 3D only select it; one over the cap shows its picture tagged "Live 3D paused" and goes live (and in use) when clicked; a hand's turn or zoom is one undo step that writes `view` as above. (item 74) Its bar's **Animate this…** adds a 3D step for the part clicked last (Highlight, Zoom to, Show only = Hide all then Show the part with it, Hide; held steps are not offered). (item 90) A click there selects a part: Ctrl or Cmd+click adds one (again: takes it out), Shift+click makes the part clicked before the stretch to this one, a double-click its chain, a click on nothing empties the selection; it is shown in magenta and in the side panel's **Selection**, where parts can also be typed (`A:10-40, HEM`; `within 5 of HEM` there becomes the residues around it, in these words) or added with the buttons of the file's chains and ligands; a line says what is selected (how many residues and ligands, by name, and atoms: where 3D runs), **Find** lists the file's residues by name (`Tyr`), letter and number (`Y72`), number, chain or stretch (`A:70-80`) to click into the selection (Add all), **Around: within N Å** adds the residues within that distance of the selection (of the ligands when nothing is selected; whole residues, no water), and **Label** (also on the live view's bar) adds a label line per selected part in one undo step (a residue, a residue name and `ligands` with a blank text, a stretch its words `A:10–40`, a chain `Chain A`; none twice; when every selected part has one it reads **Remove labels**). **Color…** (the bar or the panel) opens a dialog: the parts, a name, a color (the figure's palette, a few strong colors, any color, or its own colors) and a look; OK adds the region on top of the list, one undo step. The panel lists the regions: the swatch opens the same dialog to change one, the name is renamed in place (the slide's steps naming it follow), the look is a menu, ↑ / ↓ change which wins where they overlap, ✕ removes it, each one undo step; **Add a legend** puts a normal `legend` element (a dot in each region's color, its name) beside the structure. In the Animations sidebar a step with a part also has **or a region** (a menu of the structure's regions). In the Animations sidebar a step with a part has **Pick on the structure** (the live view over the element, showing the state before that step: a click puts the residue `A:45` into the step's part, Shift+click a second residue of the chain the stretch `A:45-60`, a second click on the same residue within 450 ms its chain; the part is highlighted there; Done, Esc or a press outside the pane ends it and the element keeps its own view), and Go to view has **Set from the structure…** (turn it, **Use this view**: saved by name, the step goes to it); neither is offered without WebGL or on a phone, where the text box stays the way in. The frame says the residue clicked as plain fields (chain, number, name), which the editor checks again (`molPickAt`). Still exports (PNG, TIFF, PDF, SVG) get the view rendered at the export's own pixels (at most 8,000 px a side), PowerPoint a picture of it (with 3D steps: a picture per step, see "Animations"); still exports and thumbnails show the first view, before any 3D step. **In the slideshow** it is live (where 3D runs) and plays its **3D steps**, animation rows of kind `mol` (see "Animations"): turn, spin, zoom, go to a saved view, show or hide a part, highlight a part; a drag in the show turns it by hand and R puts back the view of the step it is at; a click or key elsewhere goes on as always. `stills` (`[{k, src}]`, a PNG per state the steps reach, `k` = what the state is made of) are written by the editor where 3D runs, like the poster: leave them out; where 3D cannot run (no WebGL, the website offline, the presenter view) the show shows the still of each step. In a slide's video or GIF (`makeAnim`) it turns (see "Exports"). Over 200,000 atoms (`MOL_SIMPLE`) it is shown in a simple look everywhere (no surface, less detail; `fig.check` and Help say so). Add panel → Image / plot…, drop and paste take `.pdb`, `.ent`, `.cif`, `.mmcif`, `.bcif` and their `.gz` (stored unpacked, `.ent` as `.pdb`), or **Look up** (Add panel → 3D structure, or the panel of a structure without a file: a PDB id such as `1CRN`, or a UniProt accession such as `P69905` (6 to 10 letters and digits with a digit) or an AlphaFold DB id `AF-P69905-F1`; nothing is sent for anything else, and the longer `pdb_…` ids are not taken yet): only on that click, from the editor's page (never the sealed frame), only the id is sent (with what a browser adds to every request: the site's name as `Origin`, the IP address; no cookies, no referrer), one try each, offline it says so: a PDB id to RCSB PDB (`https://files.rcsb.org/download/<ID>.cif`), a UniProt accession to the AlphaFold Protein Structure Database (`https://alphafold.ebi.ac.uk/api/prediction/<accession>`, whose answer names the model's mmCIF file, `cifUrl`, which is fetched only when it is `https` on `alphafold.ebi.ac.uk` under `/files/`). The file is checked as a dropped one (read no further than the size limit) and stored the same way, with `source` = `PDB 1CRN, RCSB PDB (files.rcsb.org), mmCIF, fetched 2026-11-26` or `AlphaFold DB AF-P69905-F1 v6, AlphaFold Protein Structure Database (alphafold.ebi.ac.uk), UniProt P69905, fetched 2026-11-26` (the request itself is never stored). **Credits:** a structure whose `source` starts `AlphaFold DB AF-…` (CC BY 4.0; Look up writes it, a dropped file has none, so tell the user to credit a dropped AlphaFold DB file) is credited by the slide's credit line, the one icons that ask for attribution get ("Structure AF-P69905-F1: AlphaFold Protein Structure Database, CC BY 4.0; for the papers to cite see alphafold.ebi.ac.uk"): kept up to date, never forced back once deleted, and `fig.check`, the Page panel and the Export dialog say when it is missing (`fig.iconCredits({add: true})` puts it back); a PDB entry (`source` starting `PDB 1CRN`) is CC0 and needs none: its panel offers Copy credit line ("Structure: PDB entry 1CRN, from the Protein Data Bank (RCSB PDB). Please cite the paper that describes this structure."). In the page: `molIdKind(text)`, `await molLookup(text)` → `{bytes, name, source, kind, entry}` (fetches, adds nothing), `await molLookupAdd(text, intoElement)` → the element; ask the user before calling either, as they send the id out. At most 100 MB on the desktop and 50 MB on the website (`SIZE_CAP.structure`; the switch lifts it) and always at most 500,000 atoms (`MOL_MAX`, counted from the text before anything parses it; the viewer counts again) and lines of at most 100,000 characters. The file stays as it came (its header may name authors): Save all figures and the .zip carry it, exports never. `fig.add('structure', {src, look, color, parts, labels, view, w, h})` (`src` must be a file already in `assets/`); `await fig.structure(id)` → `{atoms, residues, chains, ligands, models, view, views, source}` (or `{error}` where no 3D runs); `await fig.structureView(id, {view: name or {q, c, d}})` / `{reset: true}`; `await fig.saveView(id, name)`; `await fig.structuresReady()` (true once every structure of the slide has the poster of its fields and, in a file with slides, the stills of its 3D steps). Without WebGL, offline on the website, opened from disk or with a server from before item 14, it stays its stored picture (a gray box with its name when it has none yet) and the panel says why. The viewer (Mol\*, `lib/molstar/`) runs only in a sealed frame: see the servers' rules above and SECURITY.md. |
| `path` | one editable shape: `d` (SVG path data in element coordinates), `ox`/`oy` (offset so the anchor is the shape's center), `fill`, `stroke`, `sw`, `dash`. Right-click an icon (or any composite element) → **Convert to editable parts** turns it into independent `path`/`text` elements (not grouped, so each part is selected and moved on its own); the user then recolors, moves or deletes them and box-selects them to fuse. |
| `custom` | one element holding raw SVG: `svg` (fragment in element coordinates), `w`, `h`. Right-click several selected elements → Combine or convert → **Fuse into one element** produces it (keeps figures fast); **Convert to editable parts** splits it again. Exports as a picture in PPTX. |
| user icons | **Save as icon…** (right-click → Combine or convert, or the button in the side panel when several elements are selected) stores the selection as a new icon in the user's own library under a name the user types; the key is made from that name (`ICONS[key].user === true`; built-in icons are untouched). A selected group of ordinary elements stays in the figure; parts made with Convert to editable parts are replaced by the new icon. Definitions `{n, t, svg, k, c, from}` live in `assets/my-icons.json` (never replaced by the updater; written through `POST assets/my-icons.json`) and are embedded as `scene.icons` in every figure that uses them, so a figure renders anywhere. They appear under "My icons" in the Add panel; ✕ on an item removes it from the library (figures that still use it keep their copy). A built-in icon always keeps its key: an own icon whose key a built-in icon has (a "Lake" saved before the library had `lake`) is moved to a free key (`lake2`) when the library or a figure carrying it is read, and that figure's elements and `scene.icons` follow (`userKey`, `builtinIcon`). The icons a figure carries that are not in My icons (made elsewhere, or brought by a paste) are registered for that figure only: they draw, export and can be duplicated there, and go into My icons only through the side panel's **Add to My icons** (or **Add all N**, every such icon of the figure; `userAdd`). |
| `legend` | `items` lines `kind|color|label` (kind circle/up/down/line/check/cross), `dir` v/h, `size` (of the text; the markers grow with it: 16 = circles of 18 px), `gap` (between items when horizontal) |
| `funnel` | `stages` lines `label|count|color|height`, `wTop`, `wBottom`, `band`, `gap`, `size` (label size), `countSize`, `textColor` (label color), `labelDy`, `countAt` band/after, `topCount` |
| `qr` | `url` (QR is regenerated when it changes), `size`, `fg` (dark color), `bg` (background) |
| `survival` | Kaplan-Meier-style sketch: `w`, `h`, `color`, `doses`, `effect`, `series` lines `name` or `name:#hex` (first = control, drawn gray; a treated line without a color takes `color`, the next ones the figure's series palette `seriesPal` or else Okabe–Ito colors, so every line differs), `legend` + `legendA`/`legendB` (only without `series`), `seriesKey` (with `series`: the line names at the right; `false` hides them, e.g. when the figure has a legend of its own; `legend: false` does not hide them, it is what the editor writes on every survival element), `xlabel`, `ylabel` |
| `gradbar` | gradient arrow: `w`, `h`, `c1` (left color), `c2` (right color), `labelL`, `labelM`, `labelR`, `labelSize` |
| `capsule` | pill: `w`, `h`, `parts` 2/3, `cl`, `cm`, `cr` (left / middle / right colors) |
| `worm` | C. elegans: `len`, `width`, `amp` (wiggle), `waves`, `phase`, `color`, `stroke`, `details` |
| `dna` | DNA helix: `len`, `width`, `turns`, `c1`, `c2` (strand colors) |
| `plate` | petri dish: `seed`, `worms` (count), `agar` (color), `ringOn`, `ring` (color), `status` none/pass/fail, `label` |
| `badge`, `sketch` | check/cross badge (`kind` check/cross, `size`); the user's pen sketch (`strokes`, see Sketch → figure) |
| `board` | an area the presenter draws on during the slideshow (see "Presenting"): `w`, `h`, `rx`, `style` white/black/green/clear (clear = see-through: no fill, to annotate what is under it), `pattern` none/grid/lines/dots, `step` (px between pattern lines), `stroke`, `sw` (the frame), `ink` = what was drawn on it, strokes as a sketch has them (`[{c, w, p: [[x, y], …]}]`, in the board's own frame: its middle is 0, 0; read with the same caps as a sketch's strokes: at most 5,000 strokes and 200,000 points, colors checked; ink outside the board is cut off when drawn and exported). A board is never turned or flipped (`r` and `flip` are set back to 0) and not cropped. Several per slide are allowed; it can be animated like any element (an entrance shows it with its ink). Exports draw the ink as vector lines; PowerPoint gets the board as a native shape, its pattern as one free-form shape and each stroke as an editable free-form line, grouped. `fig.boardInk(id)` → its ink; `fig.boardInk(id, [])` clears it (one undo step). Users: Add panel → Shapes & arrows → Whiteboard, Blackboard, Chalkboard, Grid board, Clear board; the side panel's **Clear the drawing**. |
| `comment` | a review note: `text`, `reply`, `resolved`, `collapsed` (bubble closed with its ✕; selecting it opens it again), `x, y` where it points, `on` `{id, fx, fy}` = the element it is pinned to (the pin as fractions of that element's drawn bounds; it moves with the element; set `on: "<id>"` and the editor pins it there, on the element's top-right corner when the pin is not over it; a pin moved itself is pinned to what lies under it; when the element is deleted `on` goes and the pin stays), `replyTo` (the comment text your reply answered: `fig.reply` sets it; when you write a `reply` into the file, set `replyTo` to the comment's `text` or leave it out and the editor fills it in). `fig.comments()` adds `n` (pin number), `on`, `onName` and `status`: `new` (no reply), `answered`, `edited` (the text changed since your reply), `resolved`. A comment left without text and reply is removed by the editor. **Never exported.** |

## Data plots and data sets (item 17; the statistics are experimental)

**The statistics are an experimental version that has not been peer-reviewed: do not use them for publications yet.** The editor says
so wherever a p value or a test result is shown or copied (`STATS_NOTE` in the page: the plot's side panel, the copied results table and
methods sentence, Add to figure, `fig.stats(id).note`, `fig.check`, Help); the label cannot be turned off. Tell the user the same when you
report a result.

- **A data plot** (`dplot`) draws every value of a table: dots placed by a deterministic beeswarm (the same figure every time it opens),
  bars of the mean with the points over them, boxes (median, quartiles, whiskers at 1.5 × IQR or min to max) with points, a scatter with
  its least-squares line and 95 % band, or a time course (mean per x per group with an error band; with a subject column each subject's line is drawn thin behind the means, at most 200 per group, a fixed sample beyond, and the number of subjects at each x is written under the axis), or a paired plot (each subject's mean in each condition, joined by a line; `meanLine` joins the condition means with a thick line; with a group column `colGroup`, a factor between the subjects, each subject's line and dot take its group's color and each group's mean and error bar are drawn, joined across the conditions when `meanLine` is on: the interaction plot of a mixed design, with a key). Error bars are named (SD, SEM, 95 %
  CI). `w` × `h` is the plot area, centered on the anchor, as for `plot`; `plotInsets(o)` in the page gives the space the labels, ticks,
  n and brackets take outside it (`{l, r, t, b}` in element px), for aligning plot areas. With a subject column (`colSubject`: a plate,
  mouse or experiment) the small points are the rows and the large points the subjects' means, and the tests run on those means
  (`subjMeans`, on by default: technical replicates are not n), and the n row counts the subjects (the rows beside it), also before a test is chosen. Sizes are px like every element; Style for print (side panel) sets
  labels 7 pt, ticks 6 pt, lines 0.75 pt and points 3 pt across at the print size. Negative tick labels are set with the true minus sign (U+2212, `dpMinus`), on the canvas and so in every export; the table, `fig.data`, CSV and copied numbers keep the hyphen-minus. A plot made in the editor or put in from the Data workspace starts with
  ticks of 6 pt and axis titles of 7 pt at the figure's print size (a page with no print size is read as 174 mm wide; posters and PLOS more; never below
  12 / 10 px; `dpTextNew(scene)`); `fig.add('dplot', …)` keeps the sizes it is given (default 12 / 10 px), and a plot already in a file keeps its own.
  **Colors and the rest of the look (where the controls are):** a selected data plot's side panel starts with **Colors**: a round swatch per group or
  series in plot order (a click opens the color field; colors the program made, such as a volcano's classes, show and change the same way) and a
  **Palette** select (Okabe–Ito, Paul Tol, viridis, cividis, grayscale: written as this plot's `colors` lines; **Default** empties `colors` and sets
  `color` back; **Use for every plot in this file** sets `seriesPal`). Then **Data**, **Statistics** and **Look** (Style for print; Points, lines and
  error bars; Axes; Text; Legend and order; Size), each section folding, every row under its usual label; the typed field is the last row of Look,
  "colors as text". The fields are unchanged: write `colors` (`group: #hex`, one per line) and `color` (the first color; a plot of one group) as before.
  A line names its group with line breaks and tabs read as one space and the ends trimmed (`Site North: #hex` also colors a group whose name is written over two lines);
  a group without a name cannot be given a color of its own.
- **Analytical plots** (experimental): `kind` `stick` draws a mass spectrum as vertical sticks from a peak list (`colX` the m/z,
  `colY` the intensity, `colGroup` the spectrum in the long form): `yrel` `rel` (each spectrum over its base peak = 100; also when blank)
  or `abs`; `labN` labels the N most intense peaks with their m/z as written in the table (blank = none, at most 50; ties in table order);
  `mirror` draws the second spectrum of `order` below the same m/z axis (a measured spectrum against a library one). No match score is
  computed. `kind` `heat` draws a matrix as a heat map: `colX` the column of row headers (the first column when blank), every other column
  one column of the matrix; headers that are all numbers and run one way sit on a true axis (each cell reaching halfway to its neighbors),
  others are evenly spaced in table order; `cmap` `viridis` (also when blank) or `cividis` (colorblind-safe, matplotlib's 256-color
  tables) or `grayr` (white = low), `zmin`/`zmax` (blank = the data's range; values outside are drawn in the end colors and counted),
  `zlabel` (the color bar's label), `htrans` (rows along x), `clust`, `clLink`, `clDist`, `zrow` (clustering with dendrograms: see the `dplot` row). Missing cells are crossed out and counted beside the color bar, never 0;
  intensities below 0 and rows without numbers are left out and said in the plot's notes.
- **The table** is data, never code: `table` holds it as tab-separated text (only the columns the plot maps are kept when it is made);
  it is read by the editor's own parser (`dtParse`, `dtTable`), and nothing in it is run or treated as markup. Blank, `NA`, `N/A`, `#N/A`,
  `NaN`, `-` and `null` are missing values, left out and counted, never 0. Users paste cells from a spreadsheet (two or more lines with
  the same number of tabs: a toast offers **Make a plot**; a selected data plot takes them as its new table), drop or choose a `.csv`,
  `.tsv`, `.txt`, `.xlsx` or Stata `.dta` file, pick a data set, or use File ▾ → New data plot… or the Add panel (Statistics & data): each opens the
  data dialog (separator and decimal mark detected and shown, a preview with each column's kind, wide tables with one column per group
  turned into long ones, the columns to map). An `.xlsx` is read by the editor's own reader (`xlsxRead`, on `unzip`): only a formula's
  saved value is read, never the formula; a part with a DOCTYPE or ENTITY is refused; old `.xls`, `.ods` and `.numbers` are not read.
  A Stata `.dta` (formats 114, 115, 117, 118, 119) is read by the editor's own reader (`dtaRead`): value labels in place of their codes
  (the codes kept on request), missing values `.` and `.a`–`.z` empty and counted, `%td`, `%tc`, `%tm`, `%tq` dates as readable dates; a
  data set made from one is a plain CSV, and the file's label, its variables' descriptions and value labels are kept beside it in
  `data/<name>.labels.json` (a data set made before 2026-12-10 has them as `# ` lines above the header instead, which every reader skips)
  (`dtAboutCut`). SPSS `.sav` files are not read.
  A plot keeps at most 2 MB or 200,000 cells of table (the switch that lifts size limits lifts this too); a file is read up to 50 MB,
  1,000 columns and 1,000,000 cells; a cell over 1,000 characters is cut and counted.
- **Tests** (`test`, the user's choice; the panel suggests one from the design of the experiment, never from the values: two
  independent groups → Welch's t test, the same subjects in both → paired t test, more groups → one-way ANOVA with Tukey, a scatter →
  Pearson, each with its rank-based alternative): `welch`, `student`, `mannwhitney` (exact without ties up to 49 per group, else the
  normal approximation with tie and continuity correction, and it says which), `paired` and `wilcoxon` (pairs matched by the subject
  column), `anova` (+ Tukey–Kramer), `welchanova` (+ Games–Howell, 3 or more per group), `kruskal` (+ Dunn), `pearson`, `spearman`.
  Two-sided. `compare` `control` (each group with the first) or `all`; `correct` Holm, Bonferroni, Benjamini–Hochberg or none (Tukey and
  Games–Howell adjust by themselves). No test below n = 2 per group; with tiny n the smallest reachable p is said. Where a test is not
  defined (no spread within the groups, all values the same, every difference 0, a column that never varies) it gives no p and says why
  (`why` of the comparison, or a warning for the overall test). Brackets show exact p
  (`p = 0.003`, two significant digits, `p < 0.0001` below that, never `p = 0`) or stars with their thresholds written under the plot.
  Results are never stored in the file: they are worked out from the table each time (`STATS` in the page: our own code, checked by the
  browser suite against SciPy reference values made by a script kept in the private development copy).
- **For assistants:** `fig.add('dplot', {kind: 'dot', table: 'group\tvalue\nControl\t4.1\n…', colX: 'group', colY: 'value', test:
  'welch'})`; `fig.data(id)` → `{columns: [{name, kind, missing}], rows, missing, groups: {name: n}, notes}`; `fig.data(id, text)` gives the
  plot a new table (TSV or CSV); `fig.stats(id)` → `{test, name, note, overall, comparisons: [{a, b, n, stat, statName, df, p, padj, diff,
  ci, why}], warnings, methods}` (no test chosen: `{test: null, note, suggest}`); `fig.check` names unmapped or missing columns, a y
  column of text, n below 3, missing error bars, hidden brackets, a changed data set and the label. Results copied for the user are
  prefixed with the label; a text cell starting with `=`, `+`, `-` or `@` that is no number gets a `'` in front (CSV injection).
- **Kaplan–Meier** (`kind: 'km'`): `colX` = the time, `colY` = the event (1 = died, 0 = censored) with `kmTable: 'rows'` (one row per
  animal), or the number dead with `kmTable: 'counts'` and `colCens` = the number censored (a count table, expanded into animals; at most
  200,000); `colGroup` = the curves. Steps, censor marks, the pointwise 95 % interval (Greenwood's variance on the log(−log) scale, as
  SciPy's "log-log"), the number at risk under the x ticks, median survival (the first time a curve reaches 50 % or below) with its 95 %
  interval (where the interval's limits reach 50 %; "not reached" otherwise). `test: 'logrank'` (the only test offered for survival;
  more than two groups: the overall test plus the pairs of `compare`, corrected by `correct`); curves that cross get one quiet line.
  `fig.stats(id).survival` → `[{group, n, deaths, censored, median, ci}]`; `fig.stats(id).hazardRatios` → `{against, ties: 'Efron', groups:
  [{group, hr, ci, p}], lrTest}`: each group against the first, from a Cox proportional hazards model with the group as its only term (Wald
  95 % intervals; `{against, why}` when a group has no deaths). A time, event or count that cannot be read is left out and
  counted (a blank count is missing, never 0). The `survival` element (a sketch) is unchanged.
- **Stacked shares** (`kind: 'stack'`, made from counts of a data set): `colX` = the groups, `colY` = the counts (whole numbers of
  0 or more), `colGroup` = the outcomes; each bar is one group's total as 100 %, its outcomes stacked in the order they first appear, n (the
  total) under each bar, a key of the outcomes at the right. No test is drawn on it.
- **Mosaic** (`kind: 'mosaic'`, the same columns as the stacked shares): each group is a column as wide as its share of all counted, each
  outcome a tile as tall as its share within the group (the first outcome at the bottom), the percent axis at the left, n under each column
  while it fits. `mzShade: 'resid'` shades each tile by its adjusted residual ((O − E) / √(E (1 − row share) (1 − column share)), as
  statsmodels' `Table.standardized_resids`): blue above what independence expects, red below, light beyond ±2, dark beyond ±4, white within
  ±2, with a key. No test is drawn on it; the Data workspace's Counts panel places it and shows the tests.
- **Traces** (`kind: 'trace'`, a chromatogram or a spectrum): `colX` = the axis (a retention time, a wavenumber), `colY` = the signal,
  `colGroup` = the sample, one line each without markers (at most 30 traces and 200,000 points; what is left out is named in a note). No test.
  `layout: 'stack'` offsets each trace by a fixed step (a waterfall; default overlaid); `peakProm` labels the x of each local maximum whose
  prominence is at least that value (the rule of SciPy's `find_peaks` with `prominence`; blank = no labels); `vmarks` = markers, one
  `x: label` per line (a decimal comma is read); `colGrad` = a second y axis drawn as a thin dashed line (a gradient), labeled `y2label`;
  `xrev` draws the x axis from high to low (wavenumbers, chemical shifts).
- **Calibration line** (`kind: 'calib'`): `colX` = the concentration of each standard, `colY` = its signal, every row a point (replicates
  included); the least-squares line over the standards' range and, as dashed vertical lines with their values, LOD = 3.3 σ / S and
  LOQ = 10 σ / S (ICH Q2(R2) 3.2.3.3; S = the slope). `lim: 'resid'` (also when missing) takes σ = the residual SD of the line (n − 2),
  `'blank'` the SD (n − 1) of the responses at concentration 0, `'none'` draws no limits. No limits when the slope is not above 0, σ is 0,
  or there are fewer than 2 blanks; the plot says why. The side panel lists n, the slope and the intercept with their SEs, R², the residual SD,
  the limits and the methods sentence. The limits are estimates from the line, to be confirmed by experiment: say so. `fig.stats(id)` has no
  test for it.
- **Convert to data plot**: a `plot` of kind box, line or scatter becomes a `dplot` with the same id (its typed values become the table;
  `fig.convertPlot(id)`); a bar or pie chart is not converted (it holds typed means and errors or shares, not the values behind them; it
  says so). The data dialog's **keep all columns in the plot** keeps every column of the table (off: only the mapped ones). **Save as
  icon** asks first when the selection holds a data plot: the icon keeps the drawing, never the table, but every point drawn is a value.
- **Data sets** (Home → **Data**): tables kept as `data/<name>.csv` beside the figures (desktop: the figures folder's `data/`; website:
  this browser, or a linked folder's `data/`; with a cloud service they stay in this browser). Home lists them (size, date, the figures
  that use them) with **New plot from it**, **Show** and **Delete…** (for good, after a question: plots keep their own copy), and
  **Add a data file…** (CSV, TSV, a Stata `.dta`, or each sheet of an `.xlsx` that holds a table, `<file>-<sheet>` when there are several, written as CSV; never over a data set of that name; what the reading left out, tidied or is unsure of, such as `1.234` in a semicolon file, is said). A plot made from
  one keeps its own copy of the values plus `dataSet` (the name) and `dataHash` (the version it took); when the file changes the plot is
  never redrawn behind the user's back: the side panel says so with **Update** (take the new values) and **Keep** (`dataKeep`: do not ask
  again for this version), and `fig.check` says it too. Save all figures and the backup `.zip` carry `data/`; Open a folder of figures…
  brings it back (the same one is skipped, a different one of that name comes in as `<name>-restored.csv`); Delete for good of a figure
  never removes a data set; the updaters never touch `data/` and put it in their figures backup. Nothing is uploaded anywhere.
  With the Data workspace in this copy, Home → Data is one entry with it: the workspace's list of data sets, with every step named here (see "Home tabs").

## Multi-panel layouts (item 18)

A page (a plain figure, or one slide) may hold a **layout**: a grid of cells for the panels of a paper figure. The panels stay ordinary
elements and groups, each with `cell` = the id of its cell; an element without `cell` is free (a title, an arrow across panels).
`"layout": {"mm": 183, "cols": [1, 1, 1], "rows": ["auto", "auto"], "gapMm": 3, "marginMm": 1, "cells": [{"id": "c1", "r": 0, "c": 0, "cs": 2},
{"id": "c2", "r": 0, "c": 2}, …], "order": ["c1", "c2", …], "align": "plot", "equal": false, "letters": {"on": true, "style": "a", "pt": 8, "pos": "out", "bold": true}}`
(top level in a plain figure; on a slide, before its `objects`; at most 26 × 26 cells). `cols` / `rows` are shares or fixed widths
(`"40mm"`); a row in `"auto"` is as tall as its tallest content at the width its cell gives it. `cs` / `rs` = columns / rows a cell spans.
`order` = the reading order (letters follow it). The layout spans the page's width, which prints at the print size (`exportMm`; `mm` notes
it); a plain figure's page takes the layout's height. Fitting: plots (`dplot`, `plot`, `fplot`, `survival`, and `netmed`, `mgrid`) change
`w` / `h`, so their text keeps its printed pt; pictures keep their shape; anything else (a group) is scaled as a whole (its text changes
size). `align: "plot"`: plot areas share their left and right edges down a column and their top and bottom edges across a row (from
`plotInsets` or what the plot draws); `"box"`: outer boxes only. `equal`: every auto row as tall as the tallest. A cell may also hold
`fig` / `at` (the figure it was copied from, and when), `lt` (the letter the layout last wrote) and `hand` (the user typed their own letter:
it became plain text and the layout leaves that cell's letter alone). Letters are text named `panel letter` with `panel` = `cell:<id>`,
written again on every change. Every change of the page re-fits the panels; a panel dragged onto another cell moves there and the others
move along the reading order (Shift: the two swap); Ctrl+Alt+arrows move the selected panel one cell. The cell outlines, the "+" in an empty
cell and the gap handles are drawn on the canvas only (never exported). `fig.check` adds: taller than the journal allows (Nature 170 mm,
PLOS 222 mm: `EXPORT_SIZES`), taller than the slide, letters of other sizes or fonts, a letter twice or missing, a free element over a
panel, a panel copied from another figure (info). Users: New figure → Multi-panel figure (the journal's width, a grid, letters), Page panel →
Multi-panel layout (rows, columns, gap, letters, line up, row heights, Same y range, One legend per row, One style, Remove the layout),
a panel's side panel → Panel in the layout (earlier / later, take out, merge right / below, split, Another figure here…, Update from file),
several selected → Make a layout from these panels (from where they are; nothing moves until OK).
`fig.multi({size: '1.2', rows: 2, cols: 3, gapMm: 3, letters: {style: 'a'}})` (or `preset: '2x3' | 'L2' | 'T2'`, or `cols`, `rows`, `cells`)
makes one (`size` sets the print size); `fig.layout()` reads it, `fig.layout({cols: 3, gapMm: 4, equal: true})` changes it (numbers for
`rows` / `cols` re-grid: cells that no longer fit go, their panels become free), `fig.layout(null)` removes it (the panels stay; their letters
become ordinary panel letters); `fig.place(id, cellId)` puts an element with its group into a cell (what was there becomes free);
`fig.movePanel(cellId, toIndex | cellId, {swap})`; `fig.cells()` → `[{id, r, c, cs, rs, letter, panel: [ids], bbox, mm: {x, y, w, h}, fig, at}]`;
`fig.layoutFrom(ids, {preview})` = Make a layout from these panels; `await fig.panelFrom(cellId, 'other.json')` copies another figure's first
page into the cell as one group (its references, icon credits and data come along; again = Update from file, the cell and its size
stay); `fig.sameY()`, `fig.oneLegend()`, `fig.oneStyle()` (on the plots selected, else all of the layout). Each is one undo step.

## Slides (several pages in one figure file)

A file may hold several slides: `{"version": 4, "w": 1600, "h": 900, "bg": "#ffffff", "palette": [...], "slides": [{"id": "s1", "name": "Title", "notes": "speaker notes", "objects": [...]}, ...]}`
and then no top-level `objects`. The page size, background, palette, print size and own icons are the file's; each slide has
its elements (ids unique within a slide; two slides may reuse an id), an optional `name` and `notes`, and optionally a background color and a transition of its own (`bg`, `trans`, below). A file without `slides`
is a plain figure, exactly as before; a file with both gets its top-level elements as the first slide. The editor writes each
slide on its own line (`{"id":…,"name":…,"objects":[`) and its elements one per line after it. Keep slide ids stable: file
edits are merged slide by slide (added, removed and reordered slides included), and each slide's elements as usual.
In the editor a strip of thumbnails beside the canvas (a file with more than one slide; phones: the Slides dialog) switches,
adds, duplicates, renames, deletes and reorders (drag); PageUp / PageDown switch. **Slides and presenting belong to presentations** (item 116): a file with slides
is a presentation whatever else it holds (a poster with slides too) and offers all of it; in a regular figure or a poster the Animations and Present buttons, File ▾'s
slide entries, the Page panel's Slides section, a video's Start and a structure's Animate this… are absent (F5 still shows the page full screen). File ▾ → Add a slide
adds a slide to a presentation; in a regular figure the way in is File ▾ → Make a presentation from this figure (the figure
becomes a presentation of one slide; one undo takes it back), and a poster gets none. File ▾ → Add slides from figures… (a presentation's) brings
other figure files in as slides. A file with slides stays a presentation: deleting down to one slide, or removing its last animation or transition,
leaves a presentation of one slide; File ▾ → Turn this presentation back into a figure (also a Go to row), offered for a presentation of exactly one slide and no
other (never in a named version), makes it a figure again, or a poster if it is one: what a figure cannot hold (animation steps, a transition, the slide's name) is named in one
question first, one undo takes it back. A presentation keeps at least one slide of its own: the References slide is never left alone. Undo/redo cover all slides and show the slide that changed. Which slide a tab shows is the
tab's own (never saved). Home → Presentations lists every file with slides and starts, presents and exports them (see "Home tabs").
Starting decks (`PRES_DECKS`, `deckTemplate`): File ▾ → New figure → Start from (the group "Presentations (starting decks)") and Home's templates, and Presentations → Starting decks…, offer ten decks for common talks: conference talk, lightning talk, lab or group meeting update, journal club, thesis or dissertation defense, research proposal or grant pitch, lecture, one-slide summary, progress report and public talk. Each is an ordinary file with slides, made of text, boxes, chips, arrows, built-in icons and a QR code, with general placeholder text that says what goes where and one line of speaker notes per slide (what to say and about how long); it is edited like any other deck.
`window.fig`: every existing call acts on the slide shown (`fig.get()` is that slide as a plain figure, `fig.get({slides: true})`
the whole file; `fig.set(plain figure)` replaces the slide shown, `fig.set(file with slides)` everything).
`fig.slides()` → `[{n, id, name, notes, elements, comments, current, bg, trans}]`, `fig.slide(n or id)` shows a slide (numbers count from 1),
`fig.addSlide({name, notes, bg, trans, anims, objects}, position)` → id (it is shown; read as a file's slide is: a `bg`, `trans` or animation it cannot take is named in the console), `fig.duplicateSlide(n or id)`, `fig.removeSlide(n or id)`
(the last one stays, and so does the last slide of its own beside the References slide: an error says why; down to one slide the file stays a presentation), `fig.moveSlide(n or id, position)`, `fig.updateSlide(n or id, {name, notes, bg, trans})`,
`fig.comments({slides: true})` and `fig.check({slides: true})` (all slides, rows carry `slide`). To answer a comment on another
slide: `fig.slide(n)` first.
Exports: the Export dialog has Slides: all / only this one (one file named with the slide's number, `name-03-…`, so it never overwrites another slide's export). `exportPptx(say, {current, numbers})` gives one PowerPoint slide per
slide with its speaker notes (`numbers`: slide numbers), `makePdf({…, current})` one page per slide; `svgString`, `makePng`,
`makeTiff` are the slide shown (`slideEach([0, 1, …], async i => …)` draws each slide in turn). Export several figures… takes
every slide of a file with slides.

**Animations** (only in a file with slides): a slide may hold `anims`, the list of its animations in the order they play, as
PowerPoint's animation pane has it: `{"id": "a1", "on": "o12", "kind": "in", "fx": "fly", "dir": "l", "start": "click", "dur": 0.5, "delay": 0}`.
`on` = an element's id, or `"g:<group>"` for a whole group (an element of a group always stands for its group); `kind` `in`
(entrance) / `out` (exit) / `path` (motion path) / `media` (a video starts, fx `play`, on the video's own id; see `video`) / `mol` (a 3D step of a 3D structure, on the structure's own id, also in a group: fx `turn` with `axis` `x` / `y` / `z` (of the screen: across, up, toward you) and `deg` (default 90; + about y brings the front to the right; 360 is a whole turn), `spin` (keeps turning about `axis`, `deg` per second, until that structure's next 3D step or the next slide), `zoom` (to a part, `sel` in the structure's selection words, or by a factor, `by`: 2 = twice as close), `view` (to a saved view, `view` = its name), `home` (**Back to first view**: back to the view the structure had before its first 3D step), `live` (**Load as live 3D**: from this step on, the structure's moves play in the live 3D viewer in the slideshow; the viewer loads in the background as soon as the slide shows and the structure keeps obeying its own entrance, exit and emphasis steps, so before a later Appear it is unseen; a camera step that comes before the viewer is ready waits for it, at most 10 seconds, then plays as pictures) and `unlive` (**Stop live 3D**: from this step on, a still picture of the view it is at, taken without a jump, and pictures for the later moves); both take no time and change no view; adding the first 3D step of a structure on a slide in the editor also adds a `live` step at the top, `start: "after"` (fig.animate does not), and a slide made before them, with 3D steps and no `live`, plays as it did (the first structure with steps goes live once its viewer is ready) and its pane offers to add one; one structure per slide plays live in the slideshow: the first one on the page with a `live` step, else the first with 3D steps (so the first 3D step of a second structure adds no `live` step, and a `live` step added by hand to a second structure takes the live view from the first, said with Undo); while a step waits for the viewer, a small "Loading 3D…" shows at the structure (in the slideshow only); Play in the editor, the presenter view and every export use pictures, so there both do nothing; a `zoom` to a part also takes `close` (`little` or `very`; blank = close: the part fills about 45 %, 80 % or 125 % of the picture's shorter side) and is one smooth move that ends on a clear view of the part, `show` / `hide` (a part, `sel`; item 74: the steps' hides and shows apply in their order after the element's own `hide` parts, a later one over an earlier one, so `hide all` then `show A` leaves chain A; a small part shown that no earlier step or own part hid by the same words, a residue, a residue name, a stretch of at most 12 residues, `ligands` or `water`, is also drawn as sticks), `highlight` (item 74, **Highlight part**: `sel`; `mark` `color` (default: the part painted in `color`, default `#ff00ff`, on every representation of the look) or `dim` (everything else pale, the part in its own colors); a small part is also drawn as thick sticks; `label` `true` (its name: a residue's own "LYS 45", any other part its words) or own words (at most 60 characters), drawn above the part; `zoom: true` also moves the camera to the part over the step's duration; highlights add up and last until an `unhighlight` step (**End highlight**, every highlight of the structure ends) or the slide's end, `until: "next"` = only until that structure's next 3D step); new steps' parts start as `ligands` when the file has ligands, else its last chain, else the first 20 residues of its one chain (`molSelDefault`); Show part, Hide part, Highlight part and End highlight are held from the menus (`MOL_HELD`) until tried on a real screen: files and `fig.animate` take them; each value is checked when a file is read; going back a step shows the state before at once; reduced motion: steps jump and a spin stays still; the presenter view shows the still of each step and says what the structure does; PowerPoint gets the structure as a picture per view state, stacked in place (made at the size the slide needs, `molPptxPx`: the slide 2,560 px wide, at least twice the page, at most 3,000 px a side, where 3D runs; else the stored `stills`): on each step's click the picture of the state it reaches fades in over the step's duration (a show or hide in 0.3 s) and the one before fades out, so the clicks count as in the show; a turn or zoom shows where it ends; a step that leaves the picture as it is (a spin, which keeps the state, or a state with no picture here) keeps its click and time as a motion path that stays in place; the structure's own entrance and exit act on the picture of the state it is in then, a motion path on all of them; these pictures are never put in a PowerPoint group (`molPptxPlan`); a highlight is a picture of its state like the others (a highlight without its zoom, a show, a hide and End highlight fade in 0.3 s), and a slide's video or GIF plays no animation step, so neither a highlight); `fx` for in/out: `appear`, `fade`, `fly` (`dir` `b`/`l`/`r`/`t` = from, or to,
that side), `float` (`u` up / `d` down), `split` (`vo`/`vi`/`ho`/`hi` = vertical or horizontal, out or in), `wipe`
(`b`/`l`/`r`/`t`), `shape` (`ci`/`co` circle, `bi`/`bo` box, `di`/`do` diamond, in or out), `wheel` (`dir` = spokes
`1`/`2`/`3`/`4`/`8`); for a path: `line` or `custom` with `path` = `[[dx, dy], …]` in page px from where the element is (a custom path is
travelled as a smooth curve through its points at an even speed; `"smooth": false`, written before `path`, = straight from point to point),
or `back` = **Back to original position**: `{"id": "a3", "on": "o12", "kind": "path", "fx": "back", "start": "click", "dur": 2, "delay": 0}`, no `path`
(one written there is dropped): a straight line from where the element's earlier motion path on that slide left it, back to where the
element is. Every path is travelled from the element's own place (PowerPoint's too), so that start is the end of the last path
animation of the same element (or group) before it in the list; it is worked out whenever the slide is drawn, played, presented or
exported (`animLive(list)` in the page), so it follows that path, the order of the list and the element. With no path before it, or
after another `back`, it does nothing: the animation pane (a hollow bar, "does nothing yet") and `fig.check` (an info row) say so; it still takes its click and its time, and PowerPoint gets it as a path that stays in place (`M 0 0 L 0 0 E`), so the clicks count the same there;
`start` `click` / `with` (with the one before) / `after` (after it); `dur`, `delay` in seconds. Put `anims` before `objects` in
the slide. An animation whose element is deleted goes with it. An animation of something hidden is not played: the slideshow and the PowerPoint export leave it out (a click it starts on goes to the next animation, so the clicks stay those of the pane), the pane marks its row (a hollow bar, "hidden") and `fig.check` has an info row. Ungrouping a group that has animations (or deleting all but one of its elements) hands them to what its members are now: a copy for each element (or group inside it), the first as it was, the others With previous, so the slide plays as before (`animRegroup`, from `commit()`; the toast says so). **Copies keep their animations**: copy or cut and paste (the same
slide, another slide, another file with slides; also through the system clipboard), Duplicate (Ctrl+D) and Alt-drag give the
copies copies of the animations (new ids, `on` = the copy, a group's `g:<group>` = the copy's group), added after the slide's own
in the order they had; a row that started `with` / `after` keeps that only when the copied row before it was in the same click
step, else it starts on `click` (so does the first copied row). It is one undo step with the paste, with a toast ("Pasted with 2
animations"; an Alt-drag says it when the drag ends, an Alt+click without a drag makes no copy and says nothing). A plain figure or a poster takes
the elements without them, from anywhere, and the toast says so (a paste never makes a figure a presentation). The clipboard copy
carries them as `animRefs` on the first element of each target, with `animFrom` = the figure it was made in (`animCarry`, `animPaste`, `ANIM_HOME`; never fields of a figure). Users do everything in the
**animation sidebar** (a presentation's: the Animations button in the top bar, Shift+A; phones: ⋯ → Animations, a sheet; in a figure or poster Shift+A only says
where animations are; open or closed is the
browser's, never the figure's): playback on top (Play slide, From selected, Stop, "Play when I change something" = a changed
animation plays once, without its delay; a press on the canvas ends that preview and acts as usual, while during Play it only
stops), **Add animation** (a gallery of effects for the selection under Entrance / Exit / Motion path: Line, Custom path,
Draw…, Back to original position; its heading folds it away; it always adds, and says so when the element already has an entrance or exit), the
**animation pane** (the slide's animations in play order, grouped by click step, each row with its kind in words
("Entrance · Fade"), and a bar for its delay and duration within its step; a row selects what it animates and a selected
element its rows, Ctrl / Shift for several; drag rows or Alt+Up / Alt+Down to reorder, Delete removes, ⋯ or right-click:
start, play from here, move, remove) and the options of the chosen animation, pinned to the bottom (effect, direction as
pictures, start, duration, delay; a path: Draw it…, Straight line, Add / Remove point, Smooth curve; its points are dragged on
the canvas; Back to original position: one line saying what it does, no points, its way back drawn dashed on the canvas). The sidebar scrolls as one. Keys pressed in it never reach the canvas shortcuts: Delete removes the chosen
animations (not the element), the arrows go through the tabs and effects. The properties of a selection and the Page panel
only point there ("Animations…"). In a window too narrow for it beside the properties it lies over them (`html.anim-over`) and
says so, with Show properties; on phones the canvas gives up the room under the sheet, so the slide is fitted above it
(sideways: beside it), and it takes the place of an open Add, Layers, Style or Page sheet (opening one of those closes it), and Back closes it. Focus mode hides it (it counts as closed there; opening it leaves focus mode). In a plain figure the
first animation (`fig.animate`) makes the figure a file with one slide, a presentation, and it stays one when its last animation is removed. Small numbered tags on the canvas show the click step
(several of one element in a row to its left, read left to right in play order; green entrance, red exit, blue path; never exported).
`fig.anims()` → `[{n, id, on, kind, fx, dir, start, dur, delay, path, step, name}]` of the slide shown (a `back` row: `from` = `[dx, dy]`
where it starts, worked out now, and `path` = `[[0, 0]]`),
`fig.animate(id or [ids], {kind, fx, dir, start, dur, delay, path, smooth})` → new ids (several targets: the first as given, the others
with it; `{kind: 'path', fx: 'back'}` = Back to original position), `fig.updateAnim(id, props)`, `fig.removeAnim(id or [ids])`, `fig.moveAnim(id, position)`, `await fig.playAnims(ids?)`
(plays them on the canvas; changes nothing: the animated elements play as copies on layers over the page, on one clock, with
PowerPoint's easing, and Escape, a press on the canvas or any change stops it; `animStop()` too; `animStats` = the last run's frame
times), `fig.animPane(show?)` (the sidebar: `true` / `false` shows / hides it, no argument: whether it is open). The PowerPoint export writes them as PowerPoint's own animations (`pptxTiming`; a Play row as PowerPoint's Play of the video;
a grouped or multi-shape element is animated as its group; a smooth custom path as the same Bézier curves the canvas plays; Back to original
position as an ordinary straight motion path from its offset to the shape's place, `path="M 0.125 0.3 L 0 0 E"`, which PowerPoint shows and edits as a line path); PNG, PDF, TIFF and SVG show the slide as it is on the canvas.
Google Slides, opening that `.pptx`, has Appear, Fade and Fly; other effects are replaced (usually by a fade) or left out,
and motion paths and delays are not kept there.

**A slide's own background and transition** (only in a file with slides; put both before `anims` and `objects`): `"bg": "#0f172a"` on a
slide overrides the file's `bg` for that slide (same rules as the file's: no quotes, `<`, `>`, `&`); everything that draws or judges
the slide uses it (`pageBg()` in the page: canvas, thumbnails, every export, the light/dark choice for labels, `labelBg: "auto"`,
`fig.check` / `colorCheck`, the slideshow). `"trans": {"fx": "fade" | "push" | "none", "dir": "u" | "d" | "l" | "r", "dur": 0.7, "advance": 5}`
is the transition played when the show arrives at the slide (PowerPoint's meaning): `dir` (push only) is the way the slides move,
`"u"` = PowerPoint's From Bottom (the default), `"r"` From Left, `"l"` From Right, `"d"` From Top; `dur` in seconds (default: fade 0.7,
push 1, as PowerPoint); `advance` (optional) = the show moves on by itself that many seconds after the slide, or one of its animation
steps, has appeared (`"fx": "none"` with `advance` = no transition, only the timing). No `trans` = a cut. An unknown `fx` or `dir`
written into the file is kept, plays as none (or from the bottom) and is named by `fig.check`. Users set both in the Page panel
(nothing selected): the tick box **Different background color for this slide** with a color field and **Use for all slides**
(`bgAll(i)`: the file's `bg` becomes that color, no slide keeps its own), and **Transition to this slide** (None / Fade / Push, direction,
duration, advance after, **Preview** = `transPreview(i)`, the two slides as the show has them then: the one before after its animations, this one before them, `transScene(j, leaving)`, **Apply to all slides** = `transAll(i)`); a slide with a transition has a small
mark on its thumbnail. `fig.updateSlide(n or id, {bg, trans})` sets them (`null` removes; an unknown `fx` / `dir`, or a `bg` that is not text or holds quotes, `<`, `>` or `&`, throws; a `bg` equal to the file's is kept as the slide's own),
`fig.slides()` rows carry `bg` (the slide's own color or `null`) and `trans`. `fig.get()` hands the slide out with the background it shows;
`fig.set(plain figure)` on a slide makes a `bg` other than the file's that slide's own (the file's color and the other slides stay), and
one equal to the file's removes the slide's own. A figure brought in with Add slides from figures… keeps another background as its
slide's own; `recolorFig` recolors slide backgrounds too; the last slide left stays a slide with its own `bg` and `trans` (a file with slides
stays a presentation). PowerPoint export: the slide's background, and the transition as PowerPoint's own
(`pptxTrans`: `<p:fade/>` / `<p:push dir>` with `spd`, `p14:dur` and `advTm`); PNG, PDF, TIFF and SVG have the background and no transitions.

## Presenting

The **Present** button in the top bar (a presentation's; menu: From the beginning / From this slide / Presenter view), **F5** (from the beginning) and
**Shift+F5** (from this slide) show the slides as a slideshow in this window: full screen when the browser allows it, black around
the slide, the slide a vector drawing scaled to fit, without comments, handles, animation tags or anything off the page. A figure
or a poster has no Present button: F5 (phones: ⋯ → Show full screen) shows its page full screen as one slide. The editor takes F5 only while it has the keyboard (a dialog open counts: the show closes it) (the browser's reload stays on Ctrl+R / Cmd+R).
Keys in the show: click, Space, Enter, →, ↓, PageDown, N, the mouse wheel down = the next animation step (a slide's animations play by click step, exactly
as `fig.playAnims` plays them), then the next slide with its transition; ←, ↑, PageUp, Backspace, P, the wheel up = back one step (the state
before, shown at once); Home / End; a number then Enter = that slide; B or . = black screen, W or , = white; F = full screen;
V = presenter view; Esc ends (the editor is then on the slide last shown; a typed number is taken back first). Touch: tap the right / left half, swipe; every touch shows the bar for 4 s, and a tap on the bottom edge while it is hidden only shows it. A small bar
(back, slide n / N, next, presenter view, full screen, end) shows while the mouse moves; the cursor hides after 2 s. A click on a button of the bar or the presenter view leaves the keyboard with the show (Space still goes on); Ctrl+V pastes nothing during a show. After the
last slide: "End of slideshow, click to exit". The **presenter view** is a second window (written by the show window itself, so it
needs no extra file and works on the website too): the slide showing in its animation state, what the next click brings, the
slide's `notes` (A− / A+), a timer of the whole show and one of the slide showing (Pause, Reset act on both), a clock, Back / Next /
All slides (G: every slide as a small picture as the show arrives at it; a click, or Enter, goes to it; the arrow keys move, Esc closes) /
End show; its keys and buttons drive the show, and a slide number typed there is shown there, not to the audience. With a 3D structure
live on the slide, its **Turn 3D** toggle (T; off at the start of every show; the audience's window has no button) lets the presenter turn the
audience's structure with a drag (the wheel zooms, Shift+arrow keys turn by 15°, + / − zoom, R or ↺ puts back the step's view); the next turn
step goes on from the view left by hand. Presenting still never changes the figure's `view`. A show
started with the presenter view stays in its window until F is pressed (a browser gives one click either a new window or full
screen; F in the presenter view may be refused by the browser, which is then said there: use the full screen button of the show's bar); a blocked
pop-up is said in the show, which then stays in its window (full screen would hide the address bar where pop-ups are allowed). Presenting never changes or saves the figure and adds no undo step, **except for
what is drawn on boards** (below); the figure file is not read while a show runs (an edit from outside is merged when it ends).
**Drawing in the show** (`board` elements, item 22): inside a board that is shown at this step the pointer draws (a mouse, a pen, or a
finger until a pen has drawn in that show; with a pen down, touches are ignored; two fingers never draw); a tap on a board is a dot and a
swipe on it draws, neither changes the slide; outside every board a click, tap or swipe works as above, and the keys always do. A stroke
that leaves its board goes on until the button is let go and is cut at the board's edge. The bar (and, always, a row under "Now showing"
in the presenter view, where one can draw too, live in both windows) has: the pen for the whole slide (Ctrl+P: clicks then draw
anywhere and never go on; Esc or Ctrl+A goes back to the arrow), the laser pointer (Ctrl+L: a red dot with a short fading tail in both
windows, never kept; reduced motion: the dot only), and while the slide has a board or the pen is on: three colors (black, blue and red
marker on white and see-through boards over a light page; white, yellow and pink chalk on black and green ones), a thick line, the eraser
(E; whole strokes), undo and redo (Ctrl+Z / Ctrl+Y or Ctrl+Shift+Z, per slide, for the show's changes), and Clear (every board of the
slide and its pen ink; C clears the board under the pointer). Esc first leaves the eraser, the laser or the pen, then ends the show. Pen
pressure sets a stroke's width (its average) when the browser reports more than one pressure value. **What is drawn is kept until it is
cleared:** the eraser and Clear also take ink kept from an earlier show (Undo in the show brings it back). Each finished stroke is
written at once to this browser's storage (`localStorage` `fig.showInk:<path>:<file>`, the boards' ink as it now stands); when the show
ends, the ink goes onto the boards' `ink` as one ordinary change (one undo step: Ctrl+Z after the show takes the whole show's drawing back;
a toast says so), saved and merged with outside edits like any change (a file edit that waited is taken in first). Ink drawn with the
pen for the whole slide goes onto that slide's see-through board named `show ink` (locked, the size of the slide, on top), which the first
such drawing makes. A show cut off (a crash, a closed tab) leaves its ink in this browser, and the next start of that figure in this
browser puts it on its boards, as one undo step, with a toast. To clear a board yourself: `fig.boardInk(id, [])`.

`await fig.present({from, view, fullscreen})` starts (`from`: `"current"`, a slide number from 1 or an id, default the first;
`view: true` = with the presenter view; `fullscreen: false` = stay in the window) and resolves to `fig.presenting()`;
`fig.present(false)` ends; `fig.presenting()` → `{slide, step, slides, steps, end, blank, view, ink}` or `null` (`ink`: `{boards, strokes, pen, laser, eraser}` = the boards this show changed, the strokes they hold now, and the tools on). In the page: `showNext()`,
`showPrev()`, `showJump(n)`, `showBlank('b' | 'w')`, `showView(true | false)`, `showEnd()`.

## Citations (references kept in the file, citations as text that follows them)

A file may hold its references: `"refs": [{"id": "r1", "type": "article", "authors": [{"family": "Carlsson", "given": "Alexander D."}, {"literal": "Aging Atlas Consortium"}], "year": 2025, "title": "…", "container": "Nature Medicine", "short": "Nat Med", "volume": "5", "issue": "3", "pages": "123–130", "publisher": "…", "doi": "10.1038/…", "url": "https://…", "pmid": "…"}]`
(file level, shared by all slides, written one per line; `type` article / preprint / book / chapter / conference / thesis / report / web / other; an author may carry
`suffix` ("Jr"); `"etal": true` after `authors` = the source named only the first authors ("et al.", BibTeX "and others"): every style then writes "et al." after them; `container` = the journal, book, proceedings or website, `short` = the journal's abbreviation; plain strings and numbers only: the editor drops anything
else, clips long values and gives a missing or repeated id a new one). Keep ids stable: edits are merged by id (a reference added in two windows under one id is kept twice,
and the other window's citations follow its new id; a reference removed in one window while the other went on citing it is kept, and the merge message lists it).
A **citation** is an ordinary `text` element that also has `cite: ["r1", "r3"]` and `citeStyle`: `short` (the default; Add citation on a poster starts with `num`, or with the style its citations already use) "Carlsson et al., *Nat Med* 2025" (two authors
joined by "&", "et al." from three, the journal abbreviated when the reference has `short`, else its full name, in italics; a book shows its title), `authoryear`
"(Carlsson et al., 2025)", `num` "[1]" / "[1, 3–5]", `sup` (the numbers as a superscript), `vancouver` and `apa` (the whole reference; an unknown `citeStyle` is a warning of `fig.update` / `fig.check` and draws as the default meanwhile; like any value this version does not know it is kept unchanged in this figure, dropped when copied elsewhere, see "How a file is read"). `citeDoi` and `citeTitle` (true / false)
add or drop the DOI and the title (default: both in the full styles, neither in `short`; the numbered styles and `authoryear` have none). Several references are joined with
"; ". **Year letters:** where two works would show the same author–year citation (`authoryear` and `apa`: the same author list and year, or
for three authors or more the same first author and year), each year gets a letter in the reference list's order ("2020a", "2020b"), in the
citations, the reference list and every export; numbered styles get none. The editor works the letters out each time: they are no field. **The editor writes the element's `text`** from the references, on every change and when it reads the file (the file keeps the old words until the next change made in
the editor, as with connector ends): to change a citation, edit the reference, `cite` or `citeStyle`, not `text`; `text` may be `""` when you add one in the file. Titles and
names are escaped for the rich-text marks, so `p_53`, `H_2O` or `*` in a title stay as written. Numbers follow the first appearance over the whole file (slide by slide, on a
slide from the top, then from the left; a hidden citation counts after all the others, and a reference only it cites is in no list of the cited ones) and are renumbered when a slide or a citation moves. A `text` changed by hand (typed on the canvas or in the panel, Find and replace,
`fig.update(id, {text})`) makes the element plain text: `cite` goes, the words stay, a message says so, and Undo links it again (no question is asked, so typing is never
interrupted; `cite: null` does the same on purpose). An id in `cite` that the file does not have is drawn as "?" and is an error in `fig.check`; a reference without authors
or year is an info row there.
A **reference list** is a text element with `refList: true` (`citeStyle` `vancouver` or `apa`; `refAll: true` = every reference of the file, else the cited ones; `citeDoi`):
numbered in the citations' order when any citation is numbered, else alphabetical, and rewritten like a citation. `refCols` / `refCol` (2, and 1 or 2) make two such
elements the two columns of one list: style, DOI, `refAll`, size, font and color are shared (taken from the column that is selected, else the first; the panel says "column 1 of
2"), a column whose partner was deleted shows the whole list again, and a list that got too short for its second column becomes one element.
**The clipboard:** Ctrl+C puts `silicodraw-elements:` + the copied elements' JSON on the system clipboard, with what a paste needs: a picture's or video's `src` into `assets/` (which holds its original file name) and its `name` stay, so a paste in another browser or after a restart brings the picture whole; the name of the figure the copy was made in is left out (`animFrom` there is a short hash). This browser keeps its own copy for the session only (sessionStorage `fig.clip`, handed to its open SiliCoDraw tabs; never localStorage), and a paste of that same text takes it.
**Copies:** a copied citation carries its references (`citeRefs` on the clipboard copy, never in a figure): pasted into another figure they are found again there or added, and
the citation follows the ids they have there (every file numbers its references r1, r2…, so the same id is another paper elsewhere); a pasted citation without them keeps its
words as plain text. `fig.set(plain figure)` on a slide of a file with slides never replaces the file's references: the given `refs` are merged into them in the same way.
Users: **Add citation…** (the **Cite** button with the quotation marks in the top bar, `#bCite`; Add panel → Text → Citation, File ▾, Shift+C; phones: ⋯ → Add citation…; `citeDialog()`) has a paste box that detects the format by itself: RIS (Zotero, EndNote,
Mendeley, Papers, journal sites), BibTeX / BibLaTeX, EndNote tagged `.enw` and EndNote XML, CSL JSON, PubMed `.nbib`, DOIs, DOI links, PMIDs or arXiv ids (one per line, or separated by commas, semicolons or spaces), or a formatted
reference (APA, Vancouver / AMA (books and chapters too) and Nature patterns: a best effort, to be checked with Edit; an identifier on a line of its own belongs to the formatted reference right above it when that one has none, as APA puts its DOI link last, and is a reference of its own otherwise). Many references at once are the normal case (several items exported or copied together, several files): each gets a tick box. Also: Choose files…, files dropped on the dialog or on the canvas (`.ris`,
`.bib`, `.enw`, `.nbib`, `.xml`, a CSL `.json`), and an export pasted on the canvas. Several references come with tick boxes (**Tick all** / **Untick all** from four on); **Edit** opens a form for every field (an emptied field is removed; a last author line
"et al." sets `etal`). A text longer than 200,000 characters is read whole while the box shows only its beginning (read-only, with **Clear**). An
identifier is filled in only when the user presses **Look up**: only the identifier is sent, a DOI to Crossref (`api.crossref.org`), or to DataCite (`api.datacite.org`) when
Crossref does not have it, a PMID to PubMed (`eutils.ncbi.nlm.nih.gov`), an arXiv id to arXiv (`export.arxiv.org`), or as arXiv's DOI to DataCite when arXiv does not answer;
no key, no cookies, nothing of the figure, one request per service and no retry; offline it says so and the form takes over. The tab **In this file** lists the file's
references (search, Edit, Remove with a warning when cited, Copy all as RIS / as BibTeX). The style is chosen from cards with a live preview of the ticked references. The
citation lands at the bottom left of the slide in a small muted size (16 px × `addScale()`, never below the smallest text the print size asks for, light on a dark slide),
above a text already there, or below the selected element, left-aligned with it, while there is room for it on the page (never below a selected citation or reference list:
one citation after another is stacked at the bottom left); it is dragged like any text. **Insert reference list…** offers, in a file with slides, a new
last slide named "References"; a list taller than the page is set in two columns, and then in a smaller size (never below the smallest readable one). The side panel of a
citation lists its references (Add reference…, take out, reorder, Edit), the style, Title / DOI and **Make plain text**. Slides brought in with Add slides from figures… bring
their references. There is no "Pick in Zotero": Zotero's local server (`localhost:23119`) does not answer requests from a web page.
`fig.refs()` → the list; `fig.parseRefs(text)` → what a text holds, nothing added (an identifier gives a reference that holds only the identifier: nothing is fetched);
`fig.addRef(text, an object or a list)` → `[ids]` (the existing id for a reference the file already has: the same DOI or PMID, or the same first author, year and title; what
that one lacks is filled in; `{authors: ["Family, Given"], year, title, container, …}` or a CSL object); `fig.updateRef(id, props)`; `fig.removeRef(id)` (its citations lose
it, a citation of nothing else is removed); `fig.cite(id or [ids], {style, doi, title, x, y, on})` → the citation's element id (`x, y` = the left end of its first line, `on`
= an element to put it under, while it fits on the page below it, else at the bottom); `fig.refList({style, cited: false, doi, slide: true})` → the list's element id. Each is one undo step. In the page: `refParse(text)` →
`{format, refs, ids}`, `await refLookup({kind: "doi" | "pmid" | "arxiv", id})`, `refsRis(refs)`, `refsBib(refs)`, `citeSync()` (writes every citation again; `commit()` calls it).
**Live citations, plain text per file, the reference slide** (item 55). A citation under the pointer or selected shows a small link mark, and under the
pointer a card with its full references and where each comes from ("From your library" / "In this file only"); when an update from the user's library
changed a reference, the reference keeps the old values of the fields it changed as `libch` (`{"at": "<UTC time>", "from": "library", "f": {"volume": "5"}}`, read
strictly, only with `lib`, at most 30 known fields), the card and the citation's panel say "Updated from your library on Dec 2: volume 5 → 6" with **Keep this
figure's** (the old values back, kept as the figure's own in `libkeep`) and **Dismiss**, a small dot marks the citation until it is looked at, and Add citation…'s
In this file tab can show only those. The mark, the dot and the card are never exported; a copy (`citeRefs`) leaves `libch` out. **File ▾ → Citations** switches a
file to plain text: `"citeMode": "text"` (absent = live; any other value is dropped): nothing that already has words is written again from the references and the
library leaves them alone; every citation keeps its `cite`, so making it live again writes them all again in one step (Undo); one typed over meanwhile stays plain.
`fig.citeMode()` → `'live'` / `'text'`, `fig.citeMode('text' | 'live')`. **A file with slides keeps a reference slide** (on unless `"refSlide": false`): the first
citation placed on a slide (Add citation…, `fig.cite`, a paste) in a file with two or more slides adds a last slide named "References" in the same undo step,
marked `"auto": "refs"` with `"autoSum"` (a hash of the text SiliCoDraw last wrote on it); its list is an ordinary reference list (Vancouver, or APA when set on
the slide), numbered as the citations are, written again in the same step as every change. Too long for one column it takes two; still too long, the rest goes on
"References (continued)" slides (`"part": 2`…, the list elements' `refFrom` / `refTo` = their share of the entries), never smaller than the base size. Removing the
last citation removes it. A hand edit of its text (also in the file while it was closed: the text no longer matches `autoSum`) makes it `"auto": "mine"`:
nothing is written there again, and once the citations change, the deck's Page panel and the citation's panel ask **Update it** (written again, the typed
changes go) · **Keep mine** (SiliCoDraw stops keeping it: `refSlide` false). The switch: right-click a slide → Keep a reference slide, the deck's Page panel,
Add citation… (turning it off asks: keep the slide as it is, or remove it). Opening an older deck changes nothing; a slide named "References" that holds a
reference list is asked about once, at the next citation. Never during a show, in a named version or in a plain-text file. PowerPoint and the show have it
as the ordinary text slide it is. `fig.refSlide()` → `{deck, on, off, slides, mine, ask}`, `await fig.refSlide(false, {how: 'keep' | 'remove'})`,
`await fig.refSlide(true)`, `fig.refSlideAnswer('update' | 'keep')`. Each is one undo step.

## Icon expansions (more icons from open repositories)

`icon-expansions/` holds **icon packs** converted from open repositories; `index.json` lists them. Shipped: `scidraw`
(SciDraw, 367 icons, CC BY 4.0 or CC0 per drawing, credited per icon with its authors and DOI), `biodraws` (BioDraws, 160,
CC BY-SA 4.0, one sentence of credit, share-alike), `nih-bioart` (NIH BioArt Source, 752, one icon per drawing,
the entries labeled Public Domain, no credit required), `arcadia` (Arcadia Science's Free organism illustration library,
144: 72 organisms, each as its three-color drawing and as its silhouette, CC0, no credit required, a citation of the library
appreciated; ten drawings adapted from PhyloPic name the PhyloPic uploader in their credits), `reactome` (Reactome Icon Library, 645: cell elements,
cell types, human tissues, receptors, transporters and drawn proteins and compounds, CC BY 4.0, credited per icon with its designer;
the library's label badges, names written into a pill or hexagon, and pure color variants left out; a drawing whose color or detail is what it
is stays an icon of its own: the sugars arabinose, lyxose and fructose, the generic nucleotides, sugars and damaged bases, the T cell stages and
subtypes, the regulatory B cell, CTLA4 beside CD28, COPI and COPII vesicles, preNOTCH, uridylated mRNA), `bioicons` (Bioicons, 454: lab apparatus,
cells, plants, animals, molecular biology, safety pictograms, charts; per icon CC0 (266), CC BY 4.0 (127), CC BY-SA 4.0 (26, share-alike) or MIT (36),
by the folder it is filed in, credited per icon with its creator; logos, brands and the libraries it re-hosts left out), `phylopic` (PhyloPic, 3,178 organism
silhouettes across the tree of life, fossils included, one per taxon and genus: per icon Public Domain Mark (283), CC0 (2,220), CC BY 3.0 (219)
or CC BY 4.0 (456) as the image's record states it, credited per icon with the attribution PhyloPic gives; NonCommercial and ShareAlike images,
human figures and public-domain tracings of another person's recent work left out; lazy parts), `healthicons` (Health Icons, 640 flat one-color
pictograms for public and global health: body, conditions, devices, diagnostics such as malaria rapid tests, people, PPE, specialties, zoonoses;
the 48 px filled style only, CC0, no credit required; letters, digits, plain shapes, logos and trademarks, user-interface symbols and a military
vehicle left out), `ocha` (OCHA Humanitarian Icons of the UN Office for the Coordination of Humanitarian Affairs, 283 flat
one-color pictograms for natural hazards, health, water and sanitation, food, people, shelter, infrastructure and data; public domain
(CC0), no credit required (OCHA appreciates one where feasible); user-interface symbols, lettering, conflict, violence and the military,
religious buildings and the icons with UN lettering left out; no UN emblem, and no wording that suggests UN endorsement), `electric` (Inkscape Electric Symbols of the Power
Electronics and Electrical Drives group (LEA) of Paderborn University, 204 line drawings taken out of its one Inkscape sheet: IEC and US circuit
symbols, semiconductors, sources and meters, grounds and connectors, converter and machine blocks, transformer vector groups, control blocks,
logic gates, ladder logic, instruments, electronic parts, energy and buildings, toroids and waveforms; CC0, no credit required; arrowheads drawn
as shapes and letters as MathJax outlines (`dev/icon-import/sheet.ps1`); repeats in other sizes, turns and framed copies and the USB trident logo
left out), `wmo-weather` (WMO WorldWeatherSymbols of the OGC Meteorology and Oceanography Domain Working Group, 355 WMO weather
symbols for synoptic charts: present and past weather (ww, wawa, w1w1, W1W2), clouds and cloud cover, fronts, pressure tendency and centers,
wind arrows and swell, state of the ground, and ICAO significant-weather symbols; CC BY 4.0, one sentence of credit for the pack (the repository
gives no wording: "WorldWeatherSymbols, OGC MetOcean DWG and WMO (github.com/OGCMetOceanDWG/WorldWeatherSymbols), CC BY 4.0, adapted");
named by WMO code and description (`fig.findIcon('ww 95')`); arrowheads drawn as shapes (convert option `markers`), stray dots of the drawing program taken out and a symbol that runs off its page shown whole (`dropSpecks`, `unclip`); a symbol repeated (or drawn again with a hair of difference) in another
code table kept once, Southern Hemisphere mirror images, symbols whose meaning is a digit written as text and plain lines left out), `sbol` (SBOL Visual, the
glyphs of the Synthetic Biology Open Language's visual standard from its GitHub repository (never from sbolstandard.org, whose content is CC BY-NC-ND), 63 line glyphs for genetic designs: sequence features (promoter, CDS, RBS,
terminator, operator, origins, recombination, restriction and cleavage sites, stem-top sites), molecular species and interactions; CC0 (the exception for the glyphs in the repository's
otherwise CC BY 4.0 LICENSE.html), no credit required; the characters some glyphs are made of (?, AAA, asterisk) set as MathJax outlines (convert option `textOutlines`); specification and example drawings, the Deprecated
folder and glyphs repeated in another glyph set left out), `opencrop` (Open Crop Icons, an icon set of the OpenFarm project, from its GitHub repository at a pinned commit, 221 flat drawings of cultivated plants: grains and field crops, peppers and chilies, fruiting, leaf and stem and root vegetables, beans, fruits and nuts, herbs and medicinal plants, mushrooms; one drawing per crop, CC0, no credit required (a credit "would be in good spirit", in their words); misspelled folder names corrected in the names (Artichoke, Brussels Sprout, Yukon Gold Potato), the same drawing in other colors of one crop kept once (its other names find it: `fig.findIcon('purple carrot')`), while another ripeness or species is an icon of its own (the green, red, orange and yellow bell peppers, the oyster mushrooms, the nectarine beside the peach), the cannabis plant and the psilocybin mushroom left out), `anatomogram` (Expression Atlas anatomograms of EMBL-EBI, from the GitHub repository ebi-gene-expression-group/anatomogram at a pinned commit, 28 body, organ and plant maps whose tissues are separate shapes: human male, female and brain, mouse male, female and brain, rat, cattle, chicken, macaque, baboon, opossum, anole, Xenopus, pufferfish; Arabidopsis, the whole plant and the flower or fruit parts of maize, rice, wheat, barley and tomato, the sorghum plant and the Brachypodium flower parts; CC BY 4.0 (the README; the Expression Atlas licence page names "the species anatomograms"), one sentence of credit citing the article EMBL-EBI asks for: "Anatomograms from Expression Atlas, EMBL-EBI (Expression Atlas in 2026, Nucleic Acids Research, doi:10.1093/nar/gkaf1238), CC BY 4.0, adapted"; the male body's outline is a public-domain drawing from Wikimedia Commons (by Vsion, SVG by Sjef, text by tsaitgaist, named in its `by`; its file records CC0 1.0, its Commons page a public-domain release); the EBI attribution logo taken out, the tissues (invisible in the files: the Atlas web page colors them) filled with one light red under the outline, tissues spread over the whole body (skin, muscle, fat, bone, vessels, nerves) left unfilled; the tissue names are search words; drawings up to 700 KB (fine line work), the three larger ones (potato, the whole Brachypodium plant, sorghum flower parts) left out), `ian` (IAN Symbol Library of the Integration and Application Network, University of Maryland Center for Environmental Science, from the library's own export (its metadata file and the ZIP of its SVG files), 2,729 symbols for ecology, oceans and the environment: birds, fish, mammals, reptiles and amphibians, invertebrates, microbes and plankton, seagrass and seaweed, mangroves and marsh plants, trees and plants, landscapes and habitats, maps (only those without a scale bar, compass, inset or place labels), processes, weather, farming and fishing, buildings, industry and transport, science and research, recreation and culture, impacts and management; CC BY-SA 4.0 (share-alike), used with the library's agreement, credited per icon with the export's attribution verbatim ("<authors>, <company> (ian.umces.edu/media-library)", partner symbols such as Marine Botany UQ's the same way); more than three on a page: the library's own line "Symbols: IAN Symbol Library, Integration and Application Network, University of Maryland Center for Environmental Science (ian.umces.edu/media-library), CC BY-SA 4.0, adapted"; each icon's `src` is its page in the library (`page_url`), which its "About this icon" card links; drawings with words, formulas, numbers or labels drawn in, the red cross emblem and the symbols without an author company in the export left out; lazy parts), `servier` (Servier Medical Art, 3,193 drawings converted from its 49 PowerPoint kits, CC BY 4.0,
one sentence of credit in Servier's own wording: "Images adapted from Servier Medical Art (https://smart.servier.com/),
licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)"; shaded drawings, one part per kit (a big kit in two parts of about 2.5 MB). They are third-party art under their own licenses (never SiliCoDraw's MIT): every pack
folder has `LICENSE.txt` (license, the repository's terms as retrieved, legal text) and `ATTRIBUTION.md` (who made it,
how they ask to be credited in their own words, what was changed, credits per icon). The folder is software: the servers
serve it from the program folder, the updater replaces it, `dev/make-web.ps1` and `publish.ps1` copy it.
**Colorways.** Drawings of one pack that are the same shapes in other colors (a library's mice in six colors, an outline in
six skin tones, a database drawn light blue and white) are one icon whose other colors are **colorways**: named presets of its color
groups, one click away in the side panel (see "Color groups" below). Merged so far: 11 drawings of NIH BioArt Source into 4 icons, 1 of Bioicons into 1, 2 of BioDraws into 2, 1 of Open Crop Icons into 1, 235 of Servier Medical Art into 109 (`dev/icon-import/colorways.js`, its README section "Colorways"). The kept icon carries
`cw: [{n: name, grp: a grp value, v: the merged drawing's own name}]` (in its part and in `names.json`) and `cwn` (the name of its
own colors, "as made"); the merged drawings' names and search words are its search words ("blue mouse" finds it), and a merged drawing's
own name counts as a name of the icon (`cwAlt`: a match on it 0.1 under the same match on a name, at most 9.4, so "Receptors (3) (blue)" finds the icon it became first); `names.json` has `"alias": {"<id>:<old key>": ["<id>:<kept key>", "<colorway>"]}`. A drawing became a colorway only
when the kept icon drawn with that preset through the editor's own coloring matched it at 96 px (mean ΔE under 1, under 0.5 % of
the pixels over ΔE 10) and again at 256 px (mean ΔE under 1, under 3 % of the pixels over ΔE 10, no solid patch of difference
and no line that only one of them has: a bleed, the surface of a liquid, highlights, an edge in another place); its name is what the
library's names say sets it apart, else the colors where it differs ("Red", "Red and gray"), and a color in the kept icon's name
goes ("as made" names it); drawings that differ in shape (another pose, crop, label or detail), in their credits, or that the
coloring cannot reproduce stay icons of their own. **A state is never a colorway:** drawings that show another state or meaning of a thing (empty vs filled,
a screen on vs off, a lamp lit, another allele, nucleotide, sugar or damaged base, labeled vs unlabeled, stained vs unstained, with vs without a lab coat,
another cell subtype, receptor or vesicle type, another ripeness or species, a fluorescent label whose color is the label) are separate icons even when
the coloring draws the one as the other; the pixels cannot tell a state from a color, so such pairs are listed by hand (`cwApart` in
`dev/icon-import/packs/<id>.json`: `cwDetect` never proposes them, `cwBuild` never merges them, and the converter never folds the one into the other
as a color variant); `sameAs` there is only for another color of the same thing or a drawing uploaded again. The name of a colorway, or "as made", can be given there
too (`cwNames`: the outlines' "Type I" / "Type II", as their colorways are "Type III" and on).

**Pack format** (`icon-expansions/<id>/`): `pack.json` = `{id, name, by, url, site, mark, license, licenseUrl, attribution:
"required" | "none" | "mixed" (per icon, by its lic), mixedShare (mixed: how many of its icons ask for credit, in words for the import pop-up; default "most of them"), shareAlike, perIcon, credit (the line printed on the page), plain,
ask, askFrom, how, shareAlikeText, changes, each (a full-credit line per icon with `{by}`, `{n}`, `{doi}`, `{page}` and
an optional `({y}).`), retrieved, version, count, bytes, names, fields (the subjects it serves, one to three of `life`, `medicine`,
`ecology`, `earth`, `engineering`: the Import more icons list filters by them; written in `packs/<id>.json`), preview, chunks: [{file, cat, count, bytes}]}`;
`names.json` = `{"<id>:<key>": {n, t, c, f (index of its part), by?, src?, doi?, lic?, cat?, title?, y?, cw?, cwn?}, "alias"?: {"<id>:<old key>": ["<id>:<kept key>", "<colorway>"]}}`;
`icons-<category>.json` (a second part of the same category `icons-<category>-2.json`) = `{"<id>:<key>": {n, t, svg, k, c, b, by?, src?, doi?, lic?, cat?, title?, y?, kt?, fixed?, cw?, cwn?}}` (`cw`, `cwn`: colorways, above), the format of
the user's own icons (`svg` drawn in the 100 × 100 box around 0, `k` = the two colors the editor swaps for `c1` / `c2`,
`c` = their defaults) plus `b` = `[width, height]` of what is seen (the icon is measured by it: shapes cut off by a clip
path may reach further) and the credits the repository gives: `by` = every author it names, joined with ", "; `title` =
the name as the repository has it where the library name `n` got a number to tell two "Mouse" apart (credits print the
title); `y` = a year of publication, only when the repository states one (none of the shipped packs does). `kt` = the
shades of a shaded drawing (Servier): `[[shades of k[0]], [shades of k[1]]]`, at most 256 per key; when `c1` / `c2` differs
from its default (any CSS color: `#2a4` and `red` are read as `#rrggbb` first, `hex6`), each shade is recolored as it
stood to its key (`toneOf`: the hue turns with it, lightness and saturation scale toward white or black), so the shading
stays, and the defaults draw it exactly as made. Outline inks (near-black, dark gray) and near-white highlights are never
keys of a shaded drawing; `fixed: true` = no color key (a white animal drawn in outline: `c1` / `c2` alone change
nothing). This is how an element without `grp` is colored; the side panel colors pack icons by their groups instead
(see "Color groups" below), which works for `fixed` icons too. In the Add panel a pack drawing over 8 KB is shown as a small cached picture once it
is drawn (`thumbPut`, `thumbRaster`), so thousands of thumbnails keep a few KB each in the page. `preview.json` = a few icons for the animated preview. Parts stay under a few MB, load only when needed and
are kept by the browser's cache (`cache: "no-cache"`: only asked whether they changed). An import fetches the names and
every part (a missing file shows at once), except for a pack over 20 MB (`PACK_EAGER`: the IAN Symbol Library, Servier): its names and first
part only, the other parts when their icons are shown or placed. Left out on purpose: the repositories' own logos and
drawings of identifiable real people (a license covers the drawing, not that person's rights).


**In the editor.** Nothing of a pack is used before the user imported it: **Import more icons** at the top of the Add
panel (`#packBtn`, `packMenu()`) lists the packs with license badge, count, size, "Imported ✓" and a looping preview
(a cross-fade through `preview.json` about every 1.2 s; four still icons with reduced motion). From six packs on
(`PACK_MANY`) the list has, on top and staying there while it scrolls, a search field (`#pkFind`: name, maker, license, field
and the pack's own categories, so "mushroom" finds Open Crop Icons; ↓ goes into the rows shown, ↑ from the first back, Esc empties it
first) and one sideways-scrolling row of field chips with counts (All, Biology, Medicine, Ecology, Earth, Engineering, from
`fields` of `pack.json`, `PACK_FIELDS`; and Imported), each row names its fields, and "No pack matches" offers Show all packs; the
filter (`packFind`) stays while the list is drawn again and for the page. Open, the list takes the panel's height (the icons below
keep a strip), so a laptop shows several packs; a long license badge wraps. A pack opens a pop-up
(`packDialog(id)`): who makes it, the license in plain words with links, whether and how to credit (their own wording),
share-alike consequences, what was changed, count and size, and a box that must be ticked before **Import** works ("I
take full responsibility for correctly attributing this repository"; "I have read these terms" when none is required);
imported packs have **Remove from library** there. The list closes with a press outside it, a click elsewhere in the
Add panel, typing in the search field or Esc; on a phone held sideways it takes the sheet while it is open. What was
imported (date, version, what was accepted) is kept with the figures in `assets/icon-packs.json` (website: the same path in its storage),
so it holds for every browser of that installation; an import accepted while the pack asked for no credit (`accepted:
"terms read"`) no longer counts once an update makes the pack ask for some (`packStale`): its row says "Terms changed:
review", its pop-up says why and asks for the box again, and its icons are not offered (nor taken by `fig.add`) until it
is imported again; the file is read again before it is written (only this tab's own
import or removal is changed, `packSaveState(id)`), and other tabs follow (`{packs}` on the `silicodraw-files` channel,
and when the window gets the focus back: `packRefresh()`). A search that finds nothing in the libraries ticked says
how many matches the others have, with **Search every library** (see "Search").
Imported icons are ordinary `icon` elements with `kind: "<id>:<key>"`; in the Add panel they have their own groups
("SciDraw · Mouse") gathered under the shared categories (below; never a chip per pack), a small mark (`mark`) and a tooltip (name, from, creator, license; also the
item's title). **About this icon:** every icon tile (pack, built-in, My icons) gets a small "i" button in its lower right corner on hover and keyboard focus (`#icInfo`, one button put right after the tile, never inside it, so a click on the tile still places the icon; Tab reaches it from the tile); it, the tile's right-click menu (*About this icon…*, `icMenu`) and a long press on touch open a card that stays until a click elsewhere or Esc (`icCard`, `icAboutInfo`): name, creators as the credit prints them, the license with its link, "adapted" for CC BY licenses, and "Open its page on <host> ↗" (new tab, `rel="noopener noreferrer"`) from the icon's `src` only when `icPageUrl` accepts it (http or https, a named host, no IP address, port, user name or password, no spaces, quotes or angle brackets, at most 500 characters) and no other icon of the pack has the same address (one sheet for all, as Inkscape Electric Symbols, is no icon's page); on the website an address the page guard's `mayOpen` refuses is shown to copy instead. Built-in icons and My icons: what is known, no link. A placed icon's side panel has the same link and an About this icon… button (`icAboutRow`); the address comes from the credit the figure carries (`src`), so no new file field. The Add panel makes the buttons of its first 400 items at once (`PAL_BUILD`) and every later group as an empty
block of the height its items will take, filled when it comes within 900 px of the view or the keyboard reaches it (`palGIO`,
`palGridFill(grid)`, `palFillAll()`): with every pack imported the list is ~13,280 items, and drawing it took ~250 ms and 69,000
elements, now ~20 ms and ~6,000.
**Libraries** (`palLibs()`: SiliCoDraw = the built-in items, My icons, then each imported pack A to Z by name, with its
mark and count). One control picks which of them the Add panel lists and searches: the list under the search (`#palLib`, shown once
there are two libraries). Its button says what is shown: **All libraries** and the count, one library's mark, name and count, or
"2 of 3 libraries" and the count of what is listed, or "No library selected"; its tooltip and its name for screen readers give the
whole choice ("Shown: SiliCoDraw, SBOL Visual", "Shown: every library but PhyloPic"). It opens a list (`palLibMenu(on)`) with
**Select all** and **Clear selection** on top (they stay in sight while it scrolls) and a row per library with a tick box, its mark
(one width, so the names line up), name and count; any number can be ticked, a click or Space ticks or unticks a row and the list stays
open; ↑ / ↓, Home / End, PageUp / PageDown move, Ctrl+A ticks every library, letters typed quickly go to the library starting with
them ("sc" → SciDraw; one letter again: the next one), ↑ on the first row goes to the two buttons and ↓ back; Enter, Esc, a press
outside, Tab out of it or the button close it. It is a listbox with several picked (`aria-multiselectable`, each row `aria-selected`),
and what the list holds is read out after each change ("SBOL Visual unticked. 2 of 3 libraries, 1,730 items"). The choice is this
browser's (`palSel`, `localStorage` `fig.iconLibs` = `{off: [the libraries not ticked]}`, so a pack just imported starts ticked);
it was made once from the two keys of earlier versions (`fig.palLib`, a library picked in the old one-library list, wins over
`fig.iconShow`, the boxes of the old "Show icons from" row), which are no longer read. A pack imported joins the libraries ticked
(the toast offers **Show only** it); a pack removed leaves them, and when it was the only one ticked every library is shown again.
**One library ticked** works as one library: the chips are its groups (a pack's without the pack's name: "Mouse", not "SciDraw ·
Mouse"; **All groups** = every group of it), the search looks in it, and a group picked there stays while it is the one shown
(`palCatOk`). **Several ticked**: the list shows those libraries (with Text and Shapes & arrows, which belong to everyone,
`PAL_ALWAYS`; SiliCoDraw's other items go with it when it is unticked), and the chips are the shared categories when a pack is
among them. **None ticked**: the list and the search say so plainly, with **Select all libraries**. No chip names a pack: the list is
the only place where libraries are picked. **Shared categories:** while several libraries are ticked and a pack is
among them (`palMulti()`), the chips are categories that gather the groups of every library ticked (`PAL_CATS`, the most used first since the
folded row shows the first ones: Text & shapes, Cells, Molecules, Anatomy, Medicine, Lab, Microbes, Animals, Plants, Immunology, Ecology,
Earth, Food, People, Chemistry, Engineering, Charts, Other; short words on the chips, the full name ("Lab equipment & techniques") in the
tooltip and for screen readers, always starting with the chip's words so a voice command can say what it sees). `PAL_CAT_SRC` maps every built-in group and every shipped pack's group (`<pack id>:<group>`, `<pack id>:*` = the
whole pack) to one category; a group that mixes things goes item by item (`PAL_CAT_PICK`: `{group: {category: the icon keys (built-in) or
a RegExp on the item's name (a pack)}}`, the rest of the group by the table; e.g. the built-in Organisms (arabidopsis to Plants, Human to People),
Bacterium and Virus of Cells & tissues and Immunology to Microbes, the glassware of Chemistry to Lab, the farming of Ecology & agriculture to
Food, sport and exercise to Medicine, the species of Aging & hallmarks to Animals, SciDraw's Other (organisms, networks, lab items), Health
Icons' Symbols); then one rule for every library (`PAL_CAT_ONECELL`): a single-celled organism (yeasts, microalgae, protists) filed under animals,
plants or cells goes to Microbes, so a yeast is in one category whichever library has it (mushrooms, molds and seaweeds stay in Plants & fungi).
My icons go by the words of their names; a group no table names (a pack added later) by the words of its name
(`PAL_CAT_WORDS`), else the pack's first field, else Other: add a new pack's groups to `PAL_CAT_SRC` (and to `PAL_CAT_PICK` when one mixes
things; a test checks that every shipped group is there, that no entry names a group that is gone, and items of several split groups). A category lists its groups (`palCatSecs()`) built-in first, then
My icons, then the packs in the list's order, each header with the library's mark (and its name for screen readers) and the
group's own name ("Mammals", tooltip "PhyloPic · Mammals"); no icon is lost or counted twice in a category (an icon in two built-in
groups of two categories is in both). Without a pack shown the chips are All and the built-in groups, as before. The first chip is
named "All categories" for screen readers; inside one library it reads **All groups**. The
chosen chip is `palState.cat` (`cat:<id>` for a category) and is remembered (`localStorage` `fig.palCat`; written also when the chip is reset,
e.g. its library unticked or its pack removed, so a reload never brings back a chip the user left). Picking a chip says what is listed now
("Animals, 3,182 items from 15 libraries", `palChipSay`). The chips wrap: at
most three lines (two on a phone), then **More (n)** (`palCatsFit`: measured once, laid out by arithmetic; the chips shown are a run from the
start and the chip pressed, when further on, right before More, so none seems missing in the middle), which unfolds them all and becomes **Fewer** (`localStorage` `fig.palCatsOpen`); one Tab stop, ← / → between the chips shown
and More, Home / End. With several libraries, a line beside the list's button names the library the
list has scrolled to ("in PhyloPic", `palHereSet`, read by screen readers); the group headers stay on top while their group
scrolls, so the place is always in sight. `palView()` = what is shown (`lib`: `'all'` for every library or several, the id of the one ticked, `'none'`) and its chip,
worked out each time (a group of a pack whose names have not come yet waits). A group of another library picked elsewhere (the notice
board's `envmicro` and `analytical`, `fig.iconCategory`) ticks only its library when the group is not shown otherwise (`palCatGo`).
`fig.iconLibrary(id?)` reads or sets the ticks, the same ones as `fig.showIconPacks` (no argument → `shown`: `'all'`, the id of the one
library ticked, `'some'` or `'none'`; `ticked`: their ids; `group`: the chip, `All`, a group's name or `cat:<id>`; `libraries`: each with
`shown` and, for older scripts, `hidden`; `'all'` ticks every library, one id only that library, an array of ids those, `[]` none; an
unknown id throws and changes nothing; picking resets the chip to All, as picking a library did); **`fig.iconCategory(id?)`**
reads or sets the chip: no argument → `{shown, library, shared, categories: [{id, name, count}]}` (`shared`: the shared categories,
ids such as `cells`; else the groups of the library shown, by name); `'all'`, a category id (with one library ticked, or several without a pack, it ticks every library first; with no pack imported it throws and changes nothing) or a
group's name (inside a pack's library also as its chip shows it: `'Mouse'` for "SciDraw · Mouse") shows it and empties the search (`fig.iconCategory('animals')` = every library's animals). The list's button, the list and the search's blocks follow Appearance → Text size.
**Search** looks in the libraries ticked (one library: only it, `palLibRows`; several: `palSelRows`): the result line says "… in SciDraw"
or "in the 2 libraries ticked", the list's button keeps naming it, and changing the ticks keeps the words; nothing found there says how
many the other libraries have, with **Search every library** (it ticks every library and keeps the words). The chips
are hidden while searching (the search looks in every group of the library picked, whatever the category; emptied, the category
is back; a category picked meanwhile, `fig.iconCategory`, empties the words). A **Most relevant** block with the 10 best matches (`palTop`), then **More results · N** (a
level-3 heading like Most relevant; its libraries are level 4): the rest by library (the library with the best of them first),
each with its mark and count and folding on its own (`palState.rclosed`, `localStorage` `fig.palResClosed`); an item in several
groups is listed once, and a result keeps the group it comes from (`data-sec`). The ranking is one pure function,
`palRank(query, rows, {order})` → `{hits: [{r, s, i}], fuzzy}` over rows `{n, t, ty, src, k}` (the same for `fig.findIcon`; an
icon's search words are `palIconTags(kind)`: its tags, key and group, a pack icon's pack name and category): exact name 10 > the
name without what is in brackets or a trailing ", silhouette" ("Mouse (Mus musculus)", "Mouse (gray)") 9.5 > the name in
another spelling or plural (`grey`/gray, `colour`/color, `haemoglobin`/hemoglobin, `mice`/mouse, `kidneys`/kidney) 9 > the name
starts with the word 8.05 > a whole word of the name 7.65 > the word only starts the name's first word ("rain" → Rainbow) 7.5
> a synonym that is the whole name ("corn" → Maize, "cardiac" → Heart) 7.1 > every word starts a word of the name, or starts the
first word with four or more letters of it left ("rain" → Raincloud plot, "corn" → Cornufer), 7 > the name holds it 6 > a synonym
(`SYN_GROUPS`) 5 > a tag 4 > a chance hit inside a word 3.8 (none for a word under 5 letters: "nk" in Y-Link, "mast" in
amastigote, "axon" in taxon; after a combining form it still counts, "film" in Biofilm) > a typo forgiven (only when the words
as typed find fewer than five): the whole name 1.9, its first word 1.7, another word 1.5, a tag 1. Several words must all
match, the phrase first; written together they may be one word of the name ("b cell" → BCell, "zebra fish" → Zebrafish); every
word a whole word of the name 7.65 ("Plasma B Cell"); a typed phrase finds the other terms of its synonym group (`SYNP`: "b cell"
→ B lymphocyte, "flow cytometry" → FACS); a one-letter word counts only as a whole word of the name or tags, or as the initial
of the name's word before the next typed word ("e coli" → Escherichia coli, 3.9). Nothing found: the small words that join a phrase (`PAL_STOP`: a, the, of, and, for, in…) are dropped and the rest searched again ("mortar and pestle" → Mortar & pestle, "area under the curve" → Area under curve). Head words (`PAL_HEAD`): a built-in icon may name one to three words that it wins, as the whole query, as if they were its name (9.6: "plate" → Well plate, "worm" → Nematode, "time" → Clock); an exact name still comes first, and a longer phrase ranks as before. The key typed exactly first; SiliCoDraw's
own items and My icons get `srcBonus`; ties: built-in, My icons, packs, then the shorter name without its brackets (where the
name matched; always among pack icons), then the packs in the list's order. `palTop(hits, 10)` picks the ten one by one, each
pick lowering others with the same base name (`palBase`: without numbers, counts such as x14, colors and parts in brackets)
from the same source by 1, from another source by 0.15, and a fourth and later pick from one source by 0.2, so ten copies of
one drawing from one pack give way; only the first of these may let a lower kind of match (`PAL_TIER`: whole name, whole word,
start of a word, the name holds it, tag…) jump ahead, so "rain" keeps the WMO symbols named Rain before Rainbow (the best match
always stays first; Enter adds it). A typo is looked for only among the rows holding a word close to it (`palNear`: every
row's words listed once), a word that finds nothing is kept per word (`palMiss`), and `fig.findIcon` keeps its rows per set
of packs, so a word with no icon ("salmonella") no longer scans every row twice per keystroke. With every pack imported a
keystroke rebuilds the results in ~15–40 ms (the ranking ~5–20 ms of it: each item's words are also kept as one string,
`x.H`, and an item holding none of a typed word's forms skips the full checks, `palMay`; the search words are made in idle
time after an import, `palWarm`), typing is debounced by 80 ms, and a search makes fewer buttons and thumbnails at once (160 and 60). Pack icons are
recolored with `c1` / `c2` like any icon; a shaded pack icon (`kt`) recolors its shades with them; `fig.add('icon', {kind})` keeps a pack icon's own colors unless `c1` / `c2` are
given. A figure embeds the pack icons it uses in `scene.icons` **with their credits** (`pack`, `packName`, `packSite`,
`packCredit`, `packLicUrl`, `perIcon`, `by`, `src`, `doi`, `lic`, `title`, `req` = attribution asked), so it draws,
recolors and can be credited where the pack is not imported (there the icon is registered from the figure, never added
to My icons or the Add panel). Where the pack **is** imported, the library entry is always the pack's own: a copy that
a figure carries (opened, pasted, or drawn as a Home thumbnail) never takes its place, and the icon's license, creator
and whether it asks for credit are read from the pack, not from the figure (`packLib(key)`; `ICONS[key].lib`).
Parts made with Convert to editable parts keep `from: "<id>:<key>"`, a fused element and an own icon made of them keep
`att: ["<id>:<key>", …]`; their credits travel in the file as `iconAtt: {"<id>:<key>": {pack, packName, n, by, …, req}}`,
on the clipboard with the copied elements (`attRefs`, never kept in a figure), with slides brought in from other
figures, and with `fig.set(plain figure)` on a slide (added to the file's, never replacing them).
An icon's drawing arrives with its part: until then (after a reload) it is a dashed circle. The export functions wait
for it; **`await fig.iconsReady()`** does the same for you (→ the kinds that could not be loaded, `[]` = fine): call it
after `fig.add` of pack icons and before `bbox`, `fig.check` or closing the page. Ids inside an icon (gradients, clip
paths, masks, the filters of a drop shadow or glow) get an ending of their own wherever it is drawn (`iconIds`: the element's id on the canvas, a counter in
thumbnails), so two drawings of one icon never share an id. **A drawing from a file is data, never code:** `svgScrub` (every
`custom` element, formula `paths` (also freshly typeset ones), icon a figure carries, My icons, thumbnail and notice picture passes it)
parses the markup in an inert document and rebuilds it from an allowed list: SVG drawing elements only (no `<script>`, `<style>`,
`<foreignObject>`, animation, HTML, or `<a>`, whose drawing stays and whose link goes; a `<title>` / `<desc>` keeps its words), no
`on…` attribute however it is written, an `href` only into the drawing (`#id`) or, for a picture, a file of this folder
(`assets/…`) or an embedded picture, `url(…)` only into the drawing, no CSS function that loads an address from a plain string (`image-set()`,
`-webkit-image-set()`, `cross-fade()`, `image()`, `element()`, `paint()`, `src()`, `@import`, in a style or an attribute; a formula's `\bbox`, `\color`
and `\unicode` styles included, so an exported SVG fetches nothing when it is opened), no backslash in a value (a CSS escape can hide a `url(`), and
no attribute of another program's namespace (`inkscape:…`, `sodipodi:…`); `<use>` elements that would draw more than 50,000 shapes, or nest more than 8
deep (a few hundred bytes of nested `<use>` hung the tab), all go (`svgUseBomb`, `svgUseCap`; the console says so); `svgScrub.cut` counts what it took
out (0 = nothing). Ids inside a `custom` element's drawing and a formula's paths are renamed as icons' are (`sdx-<element id>-<id>`, with their `#id`
and `url(#id)` references), so they never shadow the editor's own ids or become `window.*` names. The
parts of the icon packs this editor ships (`icon-expansions/<id>/`) are taken as they are (`registerIcon(key, def, shipped)`; the
tests check them). Until 2026-11-17 a quick check let harmless-looking markup through unchanged, and `<svg/onload=…>` or a
`javascript&#58;` link looked harmless to it (reported privately); the tests "security: …" try every way found.

**The credit line.** When an icon whose license asks for attribution is put on a slide (Add panel, `fig.add`, paste, a
file edit followed by any change) and the slide has no line that covered that repository before, the editor adds one: an
ordinary text element named `icon credits` with `iconCredit: true`, in the look of the "Made with SiliCoDraw" line (never below the smallest text the print size asks for) and
stacked above it (and above a citation) at the bottom left; movable, editable, removable. While `iconCredit` is true its
text is written again at every change (`iconCredSync`, like citations): a repository with one sentence for all prints
that sentence (`credit`, e.g. "Images are obtained from BioDraws.com (CC BY-SA 4.0), adapted"), a repository credited
per icon prints "Icons: Zebrafish by A. Name (doi:10.5281/zenodo.…), scidraw.io, CC BY 4.0, adapted" ("adapted": CC BY
asks to say that a work was changed) and, with more than three such icons, only the repository ("Icons: SciDraw
(scidraw.io), CC BY 4.0, adapted"): the Page panel, the Export dialog and an info row of `fig.check()` then say that
each creator and DOI still needs credit in the legend or the acknowledgments (never "credited by the line on the
page"). Several repositories are joined with " · "; icons that need no credit (CC0, public domain) are left out. The
line never runs off the page: when its text gets longer it is wrapped to the page (`boxW`) and grows upward
(`iconCredFit`; on a slide that is not shown its place and wrap are estimated from the text, `iconCredEst`, so it does
not land on the "Made with SiliCoDraw" line there); `fig.check()` warns when a credit line reaches outside the page. A
text changed by hand becomes plain text (the flag goes, a toast says so, Undo brings it back) and is no longer
rewritten. The elements a line has covered are marked `cred: 1`, so a line the user **deleted** is not put back for
those repositories; `fig.check()` ("uses icons from … that ask for attribution; no credit line on the page"; with
`{slides: true}` for every slide, rows carry `slide`), the Page panel and the Export dialog (Slides: all → every slide,
"Slide 2 uses icons from … and has no credit line") remind instead, and only an icon from a repository new to the slide
brings a line back. The line goes by itself when nothing on the slide asks for credit any more (the icons were deleted
or hidden); the marks go with it then, so an icon shown again gets its line again. In a file with slides every slide
has its own line. Exports contain it like any text. Page panel (nothing selected) and the Export dialog: **Copy full
icon credits** (every icon with its authors, title, DOI or page and license, one per line, the license with its link,
also the icons that need no credit) and, when the line is missing, **Add the credit line**. When you edit a figure
file yourself: do not write the line; add the icon elements and it appears at the user's next change (or call
`fig.iconCredits({add: true})` in the page).

**Color groups** (icons of a pack and the user's own icons; `grpOf(kind)` in the page). The editor finds the colors a
drawing paints (fill, stroke, gradient stops, style properties; not the contents of a mask, clip path or filter, nor a
gradient only those use: `grpHide`) and how much of the icon each covers, by painting the drawing once on a 96 × 96
offscreen canvas (`grpPaint`: canvas paths, no layout; every visible pixel counts for the nearest color of the drawing; a
gradient in user space is painted as one, so its stops share what it covers; a `<use>` leading back round a circle is not
followed, and past 50,000 elements it gives up), then clusters them in OKLab (`grpCluster`, thresholds in `GRP_K`):
shades of one material (a red organ from dark red to pale pink) are one group, other hues are not, a clear color is never
merged into a gray group, a group under about 2 % of the icon joins its nearest neighbor of its kind, near-black outline
ink and near-white highlights are groups of their own, listed after the others (a dark gray right beside a color of the
drawing belongs to that material, so a black mouse's fur stays one group; a dark gray group under a quarter of the icon
counts as outline). Each group has a main color (its largest member) and its shades (`shades`, dark to light). Computed
only for an icon that is selected or drawn with `grp`, kept for the last 300 kinds (`GRP_MEMO`); about 1 ms for a typical
Servier drawing, ~10 ms for the largest. **The field:** an icon element with `grp` (an object, `{}` too) is colored by
groups: `grp` = `{"<a color of the drawing>": "#rrggbb", "=<a color of the drawing>": "#rrggbb"}`. A plain key names the
group that color is in (the editor writes each group's main color as the drawing has it, and always the two largest
groups), and that group follows it: the key color becomes the new color and every other color of the group keeps its
difference to it in OKLCH (`grpShift`: lightness scaled toward white or black so the order of the shades never flips,
chroma by the same ratio (by the same difference for a pale or gray main, blended smoothly between the two, so a faint
pink with red shading does not turn glaring), hue by the same offset (a gray main has no hue to keep an offset from: its
members take the new hue); a gray new color keeps the lightness steps; out of the sRGB gamut chroma gives way, never
lightness). A key `"=#color"` sets that one color exactly: the editor writes these when an icon recolored with `c1` /
`c2` starts to be colored by groups, so it looks exactly as before; a change to that group drops them. `c1` / `c2` in
group mode repeat the colors of the two largest groups (so the fields and `recolorFig` keep working); a `c1` / `c2` that
is no value of `grp` and not the library's own color (set on its own in the file, or in the fields of a mixed
selection) colors the largest / second group, and `fig.update` with `c1` / `c2` sets those groups. The groups are found
by the colors `grp` names, not by their rank, so two groups of nearly the same size that rank the other way in another
browser change nothing. The drawing itself is never changed, and a group at its own color is not touched, so the
defaults draw it exactly as made. **Without `grp`** an icon draws exactly as before: `c1` / `c2` through the color keys
`k` and their shades `kt`; older files are unchanged. The editor adds `grp` at the first change in the side panel's
**Colors in this icon** (the look stays as it was) and takes it off again when every group is back at its own color
(Reset colors). `grp` given by `fig.add` or `fig.update` to an icon without it starts from the icon's look too (then
takes the entries); `fig.update(id, {grp: null})` puts `c1` / `c2` back to the library's. A `grp` written into a file
next to the library's `c1` / `c2` draws as made except for its entries. `grp` is written one per element like any
field, merged as one field, checked when a file is read (a key that is no `#rrggbb` or `=#rrggbb`, a value that is no
color, more than 256 entries: dropped with a console note; `null` takes it off) and by `fig.check` / `fig.update` (a key
that is no color of the icon, with the nearest group as "did you mean"). Copies carry it (with the drawing in `iconDef`
/ `scene.icons`, so a figure where the pack is not imported draws the same), and so do every export, thumbnails, the
slideshow, Convert to editable parts, Fuse and Save as icon (the parts keep the new colors). Another kind (`fig.update`
with `kind`, or a built-in kind from the panel's list; `fig.update` needs both drawings loaded, `await fig.iconsReady()`
first, else it throws and changes nothing): the two largest groups (`c1`, `c2`) keep the colors they had unless those
were their own, the rest starts as made (a kind with one group leaves `c2` as it was, unused). `recolorFig` changes
`c1`, `c2` and the values of `grp`; the color check names two groups of a recolored icon that look alike now (normal
vision, deuteranopia, protanopia) while they were told apart as made (not for a colorway: its library drew it so).
**Panel:** one swatch per group, largest first (up to six of those covering at least about 2 % of the icon; **More**
for the rest, tiny highlights or outline included), each with a strip of its shades and a name ("Color 1: #c0392b,
46 % of the icon, 4 shades"; Outline, Highlights); a click opens its color below (the color field, the recent colors
(`localStorage` `fig.recentColors`) and the figure's palette, **Reset this color**; Esc closes it, back on its swatch);
← → move between the swatches; under the pointer, with the keyboard focus, and for 2.5 s after a click or tap a swatch
shows its group on the canvas, the rest of the icon dimmed toward the page (`ICON_HL`, never saved, exported or in a
thumbnail); **One color** = the whole icon in shades of one color (each group's main at its own lightness, the same hue;
outline ink and white highlights stay as made); **Reset colors**. What is open is kept while the same selection is drawn
again, not for the next selection. Several icons of one kind selected: the row sets all of them; icons of different
kinds: c1 / c2 as before (they set the two largest groups of an icon in group mode). Phones: the same row in the
properties sheet, larger swatches; the sheet's quick color row is Color 1 of the row. Icons marked `fixed` (no color key)
are recolored by their groups too. A built-in icon shows no row: it draws from two colors only, which its main and
accent fields already are. **Colorways** (an icon with `cw`): above the swatches a row "Colorways" (`.cwrow`, a group named for
screen readers): **As made** first (dashed; its tooltip names the icon's own colors, `cwn`), then one small swatch per colorway
showing the colors it changes (its groups, largest first, then the single colors it sets), so two colorways never look alike; its name in the tooltip and as its label ("Colorway White"), pressed when the icon shows
it (`cwNow`: its `grp` is that preset); the row's line names the colorway shown, or the one under the pointer or the focus (`.cwnow`: a touch screen
has no tooltip); a click or tap sets `grp` to the preset and `c1` / `c2` to its two largest groups (`cwApply`,
one undo step; As made takes `grp` off; when the drawing has not come yet `c1` / `c2` are set when it arrives, `cwSync`), the focus stays on it; the row is one Tab
stop (the colorway shown), ← → Home End move along it; phones: larger swatches. In Windows high contrast the pressed swatch has an outline. Any change to a
group afterwards is an ordinary `grp` (no colorway pressed). Added from the Add panel's search whose words name a colorway ("white
mouse", or the merged drawing's own name: `cwQuery`), the icon comes in that colorway, by a click or a drag (the result shows it in
that colorway, its name after the icon's, and the tooltip says so).
**Old keys** of drawings merged as colorways (`PACKS.alias`, from `names.json` `alias`, where the pack is imported): `fig.add('icon',
{kind: oldKey})` and `fig.update(id, {kind: oldKey})` give the kept icon with that colorway (unless `grp`, `c1` or `c2` are given);
a pasted element of an old key in its drawing's own colors becomes the kept icon with the colorway (one recolored by hand keeps its
old drawing, which it carries; Duplicate and Alt-drag copy an element of an old key exactly); a file naming an old key without embedding its drawing does too when it is opened or the pack's
names arrive (`cwHealScene`); a figure that embeds the old drawing in `scene.icons` draws from it, unchanged.
`fig.iconColors(id)` → `{mode: 'groups' | 'c1/c2', groups: [{n, main, color, kind: color | ink | white, share, shades,
field: c1 | c2 | grp}]}` (`null` for a built-in icon); `fig.iconColors(id, {"#main" or group number: "#new" (null = as
made)})`, `fig.iconColors(id, "#hex")` (One color) and `fig.iconColors(id, null)` (Reset colors) change them (one undo
step each). An icon with colorways also gets `colorways: [{n: 'as made' | name, name? (the drawing's own name), colors: [the two
largest groups], grp?}]` and `colorway` (its name, `'as made'`, or `null` for colors of its own); `fig.iconColors(id, {colorway:
'White'})` applies one (any letter case; `null` or `'as made'`: as made; an unknown name throws and lists them). Development: `dev/icon-import/color-groups.js` (`grpHarness()`) groups a sample of every pack and draws
contact sheets (as made, then the largest group in blue, green, orange and gray) into `exports/`.


`window.fig`: `fig.iconPacks()` → `[{id, name, license, count, imported, shown, attribution, shareAlike, perIcon, credit,
how, url, bytes, fields, stale?}]` (`stale: true`: imported once, but its terms changed since, see `packStale`; `fig.add` of its icons then says so); `await fig.importIconPack(id, {accept: true})` (throws without `accept: true`, which says the terms
were read and the responsibility for attribution taken: only pass it when the user agreed) → `{id, name, count}`;
`await fig.removeIconPack(id)`; `fig.showIconPacks({builtin, my, <id>: bool})` ticks (`true`) or unticks (`false`) those libraries in the Add panel's list (the same ticks as `fig.iconLibrary`) → what is shown; `fig.findIcon(word, n,
{packs})` (`packs`: left out = the imported packs ticked in the Add panel's list (SiliCoDraw's own icons and My icons always), `true` = every imported pack, `false` = none, `[ids]`;
ranking across packs, the same in the Add panel's search: SiliCoDraw's own items and My icons get `srcBonus` (+1 when the name is
the word or the word in another spelling, so the built-in Mitochondrion comes before a pack's "Mitochondria"; +0.04 for the other
good matches, a tie-break smaller than the smallest step between two ranks, so a closer name still wins: a pack's "Rain (ICAO)"
before the built-in Raincloud plot); items that rank alike: the shorter name first (where the name matched; always among pack icons), then among pack icons the packs in the list's order,
never the order they were imported in; the first ten with variety, `palTop`, as the panel's "Most relevant" block under All libraries (whose ten can also hold items that are no icons): see "Search" above;
returns `[{kind, name, group}]`); `fig.iconLibrary(id?)` (the libraries the Add panel shows, see "Libraries" above); `fig.iconCategory(id?)` (its chip: a shared category such as `animals`, or a group);
`fig.add('icon', {kind: 'scidraw:…'})` works when the pack is imported or the figure already embeds that icon, else it
throws and says how to import (also after an import that was canceled or failed: nothing of it stays registered);
`await fig.iconsReady()` (above); `fig.iconCredits()` → the line's text for the slide shown, `fig.iconCredits({full: true})`
→ the complete credits, `fig.iconCredits({add: true})` puts a deleted line back. In the page: `packInit()` (a promise:
the packs are known), `packSource(folder)` (a pack folder elsewhere on this server, for trying a converted pack and for
the tests), `iconCreditText(attList(scene.objects), full)`, `iconCredMissing(objects)`, `iconCredShort(objects)` (the
repositories whose line names only the repository), `await packSettle()` (what `fig.iconsReady` waits for).

## Home (the page of all figures)

Home is an overlay inside the editor (`#home`, never a second page, never saved in a figure, never exported): a navigation
column of sections and a main area. It opens with the house button or the logo at the top left, File ▾ → Home, Ctrl/⌘+O,
`?home` in the address (also beside `?file=`), and at the start of the plain address (see "Start it"); Esc or
"Back to <figure>" closes it. The figure underneath stays loaded, so `window.fig` keeps working while Home shows.
Home's top right holds, in this order, the menu button (☰, `#hmFile`, item 41), the gear (Appearance) and "Back to <figure>". The menu
(`#hmFileMenu`, a menu with menu items: Enter or a click opens it, the arrow keys, Home and End move, Esc closes it with the keyboard back on the
button; a sheet on a phone, which Back closes) holds what is about SiliCoDraw and the figures folder rather than the open figure, the same
commands as File ▾ with its words and tooltips (the editor's File menu keeps them all): New figure…, Open a folder of figures…, Save all
figures to a folder…, Export several figures…, Where figures are kept… (with the folder in use under it: the server's `dir`, on the
website this browser, a folder or a service), Go to… (Ctrl/⌘+K), Help and shortcuts, and Quit SiliCoDraw (the desktop only, `quitApp()`). Nothing that needs one
figure is there (Save a copy, Load from a .json file, Duplicate, Rename, Version history, slides, the example poster).
`fig.home()` → whether it shows, `fig.home(true)` / `fig.home(false)` shows / hides it, `fig.home('archive')` shows a section
(`figures`, `data`, `archive`, `trash`, `templates`; on the website also `desktop`).
The menu, top to bottom (item 68): Figures, Data, a line, Archive, Trash, Templates, and on the website Desktop & AI; the website's links stay below
them. `HOME_ORDER` in figure-editor.html is the one list of the order: every section takes its place from it, a section that is not in the copy
leaves no gap, one it does not name goes last above the line, and the arrow keys follow the menu (on a phone the row of tabs has the same order).

- **Figures / Archive / Trash**: one card per figure (thumbnail drawn from its JSON with `sceneSvg`, lazily, at most four
  files read at a time, in a 16 : 9 frame: the whole page when it is square or wider, up to 3 : 1, else the top 4 : 3 of a
  portrait page and the left part of a wider one, `hmFit`; name, date as "Today 17:31" / "Yesterday 09:05" / "Nov 3" /
  "Nov 3, 2025" (`hmDate`, the full date in the tooltip), "Presentation" on a file with slides (while Home has the Presentations tab), "N slides", "Open" on the figure of this tab, which is the first
  card when sorted by date), a search box (`-` `_` `.` and spaces count alike; what is typed is found anywhere in the name as a phrase, "lab poster" in `lab-poster-2025.json`, "chart" in `ganttchart.json`, and several words also in any order, each starting a word of the name, "2025 poster" in `lab-poster-final-2025.json`: `hmWords`, `hmMatch`), sort (last changed / name) and grid / list (kept in `localStorage` `fig.home`).
  Figures has three buttons in its bar: **New figure** (opens File ▾ → New figure), **New presentation** (the same dialog asking
  only for a name, `menuActs.new('slides', true)`: a 16 : 9 file with slides, 1600 × 900, a title slide and a title + content
  slide, opened on slide 1 with the slide strip showing; `newTemplate('slides')`, also "Presentation" under Basics in New figure
  and on Templates) and **Import…** (`openFolderDialog('Import figures')`, what File ▾ → Open a folder of figures… opens: .json
  figures, a folder, a .zip), and a + card for each of the first two. Figure files (.json, one or several), a folder or a .zip
  dropped anywhere on Home come in the same way (`webRestore`); after an import the Figures list is read again and shows the
  figures that came in selected, the first one in sight with the keyboard focus on it, and a toast says how many were added, were
  already there or were skipped (`imported(names)` of the Figures section; a figure that was already there is selected too, and a
  single one is named: "“name” is already here", with "(in the archive)" / "(in the trash)" when it is there). The three buttons
  always show their words (in a narrow window the bar wraps them onto a row of their own). On a phone they are a row of their own
  under the search, and the two + cards are left out. An empty list says so in the
  middle of the page (`hmEmpty`): no figures yet (with New figure, New presentation, Import… and Browse templates), nothing archived, the trash empty,
  or no figure with the searched words in its name (with Clear search). A click or Enter opens (Archive: makes it active first; Trash: a click
  only selects). Several are selected with the boxes, Ctrl/⌘+click, Shift+click (range), Ctrl+A (all shown); with a selection
  a plain click selects too; Esc clears the selection first, then closes Home. The selection outlasts a search (the bar then
  says "3 selected (2 not shown)" and an action takes those too) and is forgotten, with the search, when Home closes. The bar
  of the selection: Figures → Archive,
  Move to trash, Duplicate, Export… (opens Export several figures with them ticked); Archive → Make active, Move to trash;
  Trash → Restore, Delete permanently… (always asks, naming the figures), and Empty trash…. Moving to the archive or trash asks nothing and says
  how many moved, with **Undo** (also Ctrl/⌘+Z while the message shows; moves them back and selects them there, `undoMove`; only the figure open in this tab asks before it goes to the trash, as the toolbar does, and
  its message, without Undo, is shown by the page the tab goes on to: `toastNext`, also after the toolbar's Archive and Move to trash); what could not be
  moved is named. Duplicate selects the copies (not the originals). From eight figures on the bar counts while it works ("Archiving… 12 of 40"; the Empty trash button when
  nothing is selected). Delete (Mac: ⌘+Backspace) on a card moves it to the trash, F2 renames. Each card has a ⋯ menu (also
  right-click, menu key): in Figures Open (Back to this figure for the one that is open), Open in a new tab, Rename…,
  Duplicate…, Export…, Archive, Move to trash; in Archive Open (makes it active), Make active, Move to trash; in Trash Restore,
  Restore and open, Delete permanently… (rename, duplicate and export only for active figures). A file whose name the editor
  cannot open (a space…, made outside it) shows as a card that cannot be opened or selected ("rename this file in the folder").
  Everything goes through `api/files`, `api/move`, `api/delete`,
  `api/rename` and the figure files (`archive/<name>` and `trash/<name>` are read for thumbnails), so the website works the same.
  Thumbnails draw files nobody opened: `sceneSvg` escapes what it writes into attributes and passes the result through
  `svgScrub`. `api/delete` keeps the version history when an active or archived figure has the trashed one's name. **Delete for good** (Delete permanently…, Empty trash…, the trash menu's ✕) also removes the pictures and videos in `assets/` that no other figure names (every other figure, the archive, the trash, the history snapshots that stay, `assets/*.json` such as `my-icons.json`, `exports/*.json`; names searched in the text with JSON's `\uXXXX` escapes undone, so a file that is not valid JSON still keeps what it mentions) and its exports (`exports/<name>.*` and `<name>-*`, unless a longer figure name owns the file or an active or archived figure has the same name); a text that cannot be read as UTF-8 or a folder that cannot be listed removes nothing extra (`doubt`). `POST api/delete-plan?file=a&file=b` → `{assets: [[name, bytes]], exports: [[name, bytes]], doubt: [why]}` (nothing changed; the question shows it, names on request: `delAsk`), `POST api/delete?file=x&with=leftovers` removes them too → `{assets, exports, bytes, doubt}` (without `with` as before: 204). The same in both servers (`leftovers` / `Get-Leftovers`); the website's storage does it for its media (a linked folder's `assets/`, or this browser's when no cloud service can be used), and keeps no exports.
- **Templates** ("Start from a template"): the choices of File ▾ → New figure (`NEW_TPLS`) as cards with a thumbnail,
  grouped as that dialog groups them (Basics, Presentations (starting decks), Posters, Graphical abstracts, Multi-panel figures, Analytical chemistry, and eight groups of figure templates by field: study design, social science & economics, computing & data, physical sciences & engineering, earth & environment, medicine & public health, life sciences, teaching & outreach), then the examples; a starting deck opens with its name only, as the Presentations picker does; a card opens that dialog
  with the choice made, for the name; the arrow keys move between the cards (`hmTplKey`), Home / End.
- **The notice board** (Figures only, in its bar between the search box and the sort list; `nbMount` from that section's
  render, so a redraw keeps its place): one item at a time, a tip or a "New" item of the latest big update with a small
  picture, changing every 9 s (`NB_EVERY`) with a soft fade; ‹ › step (← / → inside it), it pauses while the pointer is
  over it or the keyboard focus is in it (`:focus-visible`: a button clicked or tapped keeps the focus without stopping it), and with reduced motion (the system's, or Appearance → motion Fewer) it neither
  fades nor moves on by itself. The rotating words are not announced (`aria-live="off"`); a step the user takes is said
  once. ✕ folds it into a small **Tips** button; **What's new** lists every news item with its picture, the ones not seen
  yet first with a "New" mark (opening it marks them seen; the board is drawn again when it closes), and under **All tips**
  every tip; the item's whole words are its tooltip. Kept in this browser only (`localStorage` `fig.notices`:
  `folded`, `at` = the item shown last, so the next visit goes on from there, `seen` = news ids), never in a figure; a write
  keeps what another tab wrote meanwhile (`nbSave(own)`: seen ids are joined) and other tabs follow a change (`storage`
  event). Every item is shown whole, never with an ellipsis or clipped: its words wrap (a news title on its own line, its
  words under it), and all items are drawn on top of each other in one grid cell (`.nbstack`, only `.nbit.cur` visible), so
  the board is as tall as the tallest item at the current width (72 px at least; 64 with compact spacing, 80 with large
  text) and keeps that height while the items turn, and already while they load (`NB_FALLBACK` laid out hidden under "Loading tips…"), so the cards below never move. It sits in the bar beside its controls
  only when the inside of #hmMain (without its 24 px padding) is 1900 px or wider (a window of about 2165 px), where its words need two or three lines; narrower, it
  has a row of its own under the bar's controls (with the buttons kept at the right when it reaches its widest); under
  620 px of main area the Tip / New mark and the What's new label give their room to the words, and (without the phone layout) the picture goes, a news title runs on in its words and the four buttons sit two by two at its right, as on a phone, in 12.5 px text. Phones: a strip under the
  three buttons without picture or mark, its Back, Next, What's new and Hide buttons two by two at its right (sideways: in
  a row, without Back), growing a line where the words need it (12 px text on a 320 px phone, 12.5 px otherwise). Tips with `"desk": true` (they name
  keys or right-click) are left out on a phone or a touch screen (`nbTouch()`). Archive, Trash and Templates do not show it (tidying up and picking a template
  are tasks of their own; the board is for the page people start from).
  **Content:** `notices/notices.json` (a software file in its own folder, since every `.json` in the root is a figure;
  read with no-cache; replaced by updates; `NB_FALLBACK` in the page is the same content, used when the file is missing
  or holds nothing usable, and a test keeps the two equal): `{"version": 1, "tips": [{"id", "text", "icon"?, "action"?, "desk"?, "where"?}],
  "news": [{"id", "title", "text", "picture"?, "icon"?, "action"?, "since"?, "where"?}]}` (`where`: `"desktop"` or `"web"` = shown only in the desktop editor or only on the website, `nbHere`). Text takes `**bold**`, `*italic*`,
  `` `key` `` and `{mod}` / `{alt}` (Ctrl / Alt, ⌘ / ⌥ Option on a Mac); it is escaped first (`nbRich`). `icon` = a glyph
  of `NB_GLYPH` (cite, copy, home, anim, present, chem, picture, eye, export, parts, star, connect, crop, search, text,
  zoom, hand, comment, panels, history, gear, keyboard, sketch, bulb, sparkle) or an icon key of `ICONS` (drawn by
  `iconBody`). `picture` = a path inside `notices/` or `brand/` (svg, png, jpg, webp, gif) or an inline `<svg>` that
  `svgScrub` leaves unchanged and that refers to nothing; it is drawn as an `<img>` (a picture that does not load shows
  the glyph). `action` = one name of `NB_ACTS`: `cite`, `anims` (the animation sidebar), `iconPacks` (Import more icons),
  `envmicro`, `analytical` (that icon group in the Add panel), `addPanel` (the Add panel), `newFigure`, `newPresentation`, `import`, `templates`, `prefs`
  (Appearance), `whatsnew`, `home:posters` / `home:presentations` / `home:data` / `home:references` / `home:iconstudio` (that section of
  Home, where this copy has it), `help:home` / `help:present` / `help:anim` / `help:crop` / `help:cite` / `help:colors` (Help scrolled to that
  row, `helpRow`); a feature of the editor closes Home first. A news item may carry `since` (the release it came with, `YYYY-MM` or
  `YYYY-MM-DD`: What's new lists the latest release's news first, then All tips, then the earlier news under "Added in the
  release of …") and `tab` (a Home tab's key: the item shows only where that tab is). Anything else in the file (unknown fields, actions, code,
  addresses, pictures from elsewhere) is dropped (`nbClean`); a news item without an action opens What's new at it. To
  add a tip: one line in `tips` with a new id, then copy the lists into `NB_FALLBACK`.
  **Providers:** the board's items come from `NB_PROVIDERS` (async functions returning `{tips, news}`, cleaned the same
  way); the built-in one reads `notices/notices.json`. The website could add one later (for example for ads); ads would
  first need a privacy policy and a consent banner, and there is no ad code, tracking or request to another host now.
  `fig.notices()` → `{items: [{kind, id, title, text, action, icon, picture, seen}], current, item, folded, shown,
  rotating, still, paused, every}`; `fig.notices('next' | 'prev' | 'fold' | 'unfold' | 'whatsnew')` (an unknown word
  throws). In the page: `nbLoad(force)`, `nbStep(±1, user)`, `nbTick(ms)` (the clock, called every 500 ms; tests call it
  with a whole turn), `nbFold(on)`, `nbWhatsNew(id?)`.
- **The website only** (`WEB`; nothing of it in the desktop editor): a welcome strip on Figures between the bar and the cards (`webStrip`: "Drawing with an AI assistant?", what the desktop version is, the GitHub link shown with **Copy instruction** = a
  ready-to-paste instruction for a coding agent (`webAgent()`: clone the repository, follow its README, read AGENTS.md, start the editor), **Desktop version** (GitHub,
  new tab), **More…**, and ✕, which folds it away in this browser (`localStorage` `fig.webHome`, `webFold`; other tabs follow); phones get a short version without the link
  and the instruction), a section **Desktop & AI** (`id: 'desktop'`, `hmDesktop`: why the desktop version, install as README "Install and start" says it with the Mac
  line to copy, the link and the instruction for a coding agent, Save all figures to a folder… here and Open a folder of figures… there, links: GitHub, README, License, Report a
  problem = `issues/new/choose`, About, Privacy), and links under the sections (`webNavFoot`: GitHub, About SiliCoDraw, Privacy, MIT license; phones: at the end of the row of tabs). The
  editor knows only the GitHub repository (`WEB_LINKS`); the site's own pages come from the storage script: `window.SiliCoDrawWeb.links = {about: 'https://silicodraw.com/about', privacy: 'https://silicodraw.com/privacy'}`
  (https:// or a path from the site's root; `github` there replaces the repository; an item without its link is left out), so the local website build
  (`dev/web/editor.html`) works as the site does. While the figure under Home is a blank one never saved (a first visit), Home's top-right button reads
  **Start a blank figure** instead of "Back to figure" (`homeBackLabel`).
- **A new feature on Home = one more entry in `HOME_SECTIONS`** (figure-editor.html; the frame `homeShow` / `homeDraw` /
  `homeNav` / `homeKey` assumes nothing about files): `{id, label, icon (the inside of a 24 × 24 stroked SVG), count?(ctx) →
  number | null, render(main, ctx) → optional clean-up function, key?(e, ctx, typing) → true when it used the key,
  lists?: true, reset?()}`;
  `ctx` = `{lists: {active, archive, trash}, reload(), go(id), close(), say(text)}`. `HOME_SECTIONS.push({…})` at run time
  works too (`fig.home('<id>')` then shows it). `lists: true` = the section shows `ctx.lists` (the three file sections): it
  is drawn again whenever the lists changed (read again when the window gets the focus back), and Home does not open on it
  when the figures cannot be listed or, at the start, when there is nothing to choose. A section without it is drawn when
  it is opened and after `ctx.reload()` only, so a form or typed text in it stays while files change (only the numbers in
  the navigation follow). `reset()` is called when Home closes (the file sections forget search and selection). Home loaded
  anew (the open figure moved or renamed) comes back on the section it showed.
- Moving the figure that is open in this tab from Home takes the same path as Archive / Move to trash in the toolbar
  (`flushSave(true)`, `moveAway`), then the tab goes on to another active figure with Home showing again; for every other
  figure moved or renamed, tabs that have it open are told (`{moving}`, `{gone}` on the `silicodraw-files` channel) and stop
  saving it. Before the move they write a change not saved yet: `tellMoving(names)` posts `{moving}` and waits for their
  `{held, pending}` / `{flushed}` answers (120 ms, at most 1.5 s), in the toolbar's Archive, Move to trash and Rename too.

## Home tabs

**Most tabs are an experimental first version** ("Experimental: first version" on each). Tell the user so when you use one. Each such tab says
so at its top, and Home's list puts "(experimental)" before its name. Icon studio has no such mark and no notice (it is tested by real use). Presentations has no such mark and no notice either. A tab in a public release says "Experimental. I am making these tabs
available early to hear what needs to be improved and what you would like added. Please do not rely on them for important work yet." A tab not
released yet starts with "Very experimental and untested." instead (it is not yet tested by real use). Both have a link, Tell me on GitHub, to
https://github.com/Alex-D-C/SiliCoDraw/issues. On the website (silicodraw.com) the tabs of this release
show too: their files stay in that browser (or in the folder linked under Where figures are kept…) and are never sent to the site; Save all figures and
the backup `.zip` carry them, and Import brings them back. Offline, a tab works there once it has been opened with a connection.

Home lists one more section for each tab of this copy, in the order of `HOME_ORDER`: Figures, Posters, Presentations, Data, References, Icon studio, then a line and Archive, Trash, Templates. Each tab's code is its own file, `lib/silicodraw/tab-<key>.js` (some with extra
parts, `tab-<key>-<part>.js`), loaded only when the tab is first opened, by the loader `lib/silicodraw/tabs.js`; the editor pins the loader and every
tab file by its SHA-384 (`LIB_TABS`, `TAB_PINS`), so a file that is not the pinned one is refused and its tab says it could not be opened (the editor
keeps working). In the page: `SiliCoDrawTabs.open(key)` opens a tab, `SiliCoDrawTabs.tabs()` lists them, `SiliCoDrawTabs.state(key)` says whether it
is loaded, `SiliCoDrawTabs.has(key)` whether this copy has it (a copy may have only some of the tabs: then nothing in the editor or in another tab
offers a way to one it does not have, and a figure holding something placed by such a tab opens as it is and keeps it unchanged); `?tab=<key>` in the
address opens Home on that tab. A tab with files of the same kind opens on a wall of cards in the style of Home's figure cards: one card per file with a
small preview of its content, search by name, sort, a menu on each card (Rename, Duplicate where the tab has it, Move to trash) and the tab's trash
("In the trash (n)…"); a link at the top ("← All …") comes back to it from an open file, and a reload keeps an open file open.
**The tabs** (key, label: its files and what it places in figures):
- `workspace`, Data workspace: data sets `data/<name>.csv` (Home → Data's own), test copies `data/<name>.test-<k>.json` and analysis logs
  `data/<name>.analysis.json`. **Home → Data and this tab are one entry, Data** (item 68): with the workspace in the copy, Data opens the workspace's
  list of data sets, which also does all the plain Data section does (where the tables are kept, Add a data file…, a file dropped on it, the number in
  the menu, the figures that use each, **New plot from it**, **Show**, **Delete…**, the experimental note); `fig.home('data')`, `fig.home('tab-workspace')`,
  `?tab=data`, `?tab=workspace` and a remembered section of either name all open it. Without the workspace the Data section stays as it is. A `dplot` placed from it carries `dataSet` (the data set), `dataPlot` (the plot definition's id in its analysis file),
  `dataRev` (the analysis head it last drew). Such a plot follows the workspace's analysis (exclusions, computed columns, groups); it is never offered
  the data set's Update · Keep (its panel says "Follows the Data workspace" and has **Open its data set**). `table` stays as the copy that opens anywhere.
  Its Plot panel has the same **Colors** row under the preview (All options adds a folded **Look**: y range and scale, text sizes, line width, point
  radius, legend): they go with the plot into the figure as `colors`, `color` and those fields, and a later update sends only what was changed in the
  workspace since the last send, so a color or size set in the figure is never reset by it.
  Its statistics are the editor's own, with the same label (`STATS_NOTE`: an experimental version, not peer-reviewed): say so when you report a result.
  **It reads the table's structure** when a data set is first opened: the unit that repeats (a column named like an id, `participant_id`, `mouse`,
  `sample_no`, with 3 or more values and two rows or more each on average; a `plate` or `well` only when each sits in one group, else it is a batch;
  text codes without such a name are used and asked), the group, the time (a `YYYY-MM-DD` date column or a name such as `week`, `day`, `visit`; dates
  written in other ways, `15/01/2020`, `15-Jan-2020`, `20200115` in a column named as a date (months such as `Jan 2019` are read as periods, as before), become a date column in place when
  the order of day and month can be told: a part above 12, else the order that runs forward in the file, else regular steps; a tie stays text and
  is said), properties of each unit (`age`) and the value, never a row number (an `id` with every
  value once). It says so in one sentence at the head of the Groups, Tests and Plot panels ("12 weekly measurements (week 1–12) of 120 participants in
  2 groups (control 60, treated 60); 1,440 rows; …"); each role is a choice under Groups (Unit "none" = each row is independent). The reading is the
  `roles` step of the analysis file (`state.roles`: `unit`, `group`, `time`, `value`, `covariates`, `by` reading / plan / user, `asked`, `summary`;
  the unit is also `state.subject`), logged with the first result that reads it, and a change after a result was shown at once. A linked plan's
  unit and measure seed it. **n counts units** in the group chips, the descriptives (one number per unit: its mean, or for repeated measures over
  time the summary chosen for the tests), the results and a placed plot's n row (`nLabel` "participants"; rows as extra). For repeated measures
  over time the Tests panel first asks which summary per unit to test (mean over time, slope over time, last value, change from the first time
  point; none chosen for you; logged as `summary`) and runs the existing tests on one number per unit ("Welch's t test on each participant's
  mean"); tests that count every row stay under **Other tests**, labeled, and **Run it anyway** is logged (`ack: 'rows as independent'`) and said in
  the methods sentence. Paired tests are offered only when the same units are in both conditions. The Plot panel suggests the kinds that fit,
  best first, each with one line why (the time course: `kind: 'line'` with `colSubject`, each unit's line behind the group means and n per time
  point; the paired kind for units in two conditions), and lists the others under Other kinds. A data set holds several named plots (`state.plots`
  in its analysis file: each with its own kind, error bars, labels and legend text; **New plot**, **Add the plots that fit**, Rename, Duplicate and
  Delete at the head of the Plot panel; logged as `plot-new`, `plot-rename`, `plot-delete`). A placed plot's `dataPlot` names its own plot, so two
  plots of one data set can sit in one figure and each follows by itself; one whose plot was deleted keeps what it showed. A plot placed before the unit was set, which counts
  rows, is never changed by the reading: the Plot panel and `fig.check` flag it, with **Show the participants instead** and **Keep, and say so**
  (`nLabel` "rows (not independent)"). When no unit is set and a column named like an id repeats, the notice of before shows above Tests and Plot
  (logged once as `notice-repeated`) and a plot placed then says "rows" on its n row. Tell the user the same.
  **Recording sheets** (item 80; **Recording sheets…** on the list of data sets): blank sheets in ten layouts as CSV, `.xlsx` or a printable PDF.
  A sheet's CSV starts with marker lines (`# SiliCoDraw recording sheet: <layout> (version 1)`, then `# Title:`, `# Units:`, `# Blinded:` and
  others), which every reader skips, a data set written again keeps, and the log copies as a `sheet` entry (shown as written, not checked). A
  blinded sheet has `blind_group` codes in place of the groups and a `# Key: K-XXXX` line; its key is a separate `…-KEY-K-XXXX.csv`: don't open a
  key unless the user asks to unblind. **Unblind with the key…** writes a NEW data set `<name>-unblinded.csv` (`blind_group` becomes
  `condition`, a marker line names the key and its SHA-256) and logs an `unblind` entry in the blinded set's log; the blinded set is not changed.
  **The n row's word:** a placed plot's n row takes the word of the id column ("18 participants"); a plot placed before 2026-12-10 keeps its old
  word until the user changes that plot, and its placement record in the analysis file then gets `uw: 1`. A survival plot placed with its
  Hazard ratio choice on ("HR (95% CI) above the curves") carries `hrText: true`.
  **Analytical chemistry** (item 78): a table of a signal over an axis (one column per sample, or a long form with a sample column) is read as
  traces, said in the reading sentence, and plotted as `kind: 'trace'` (layout, peak labels, markers, a second axis; whole samples only while
  they fit one plot). A table of numbers with a column named as a concentration and one named as a signal is read as two measurements, and
  **Use as a calibration curve** (any other two measurements: a quiet **Use as a calibration curve (LOD, LOQ)**; never automatic) opens the
  Calibration panel: the σ choice, results with and without exclusions, warnings (fewer than 5 concentrations, an LOQ below the lowest standard
  above 0, fewer than 3 blanks), the residuals, the methods sentence and the plot (`kind: 'calib'`); Show results is logged once (`calib`).
- `references`, References: the reference library `assets/my-references.json`. A figure's reference carries `lib` (8 letters or digits: its entry in
  the library), `libv` (the library version it has seen) and `libkeep` (the fields it keeps as its own). Only a reference with `lib` follows the
  library: a figure that opens takes a differing linked entry, with Undo (which keeps the fields that differed as the figure's; later library changes
  reach only its other fields). A reference without `lib` that merely looks like an entry is never rewritten. What the user adds (Add citation…,
  `fig.addRef`) enters the library (a new entry, or what the entry lacks filled in); the user's own Edit reference is written through to its linked
  entry; anything else (`fig.updateRef`, a paste, Add slides from figures) is at most listed in the entry's `diffs`, never written over it. Add
  citation… opens on **Your library** when it holds references. Its **Cite in…** button names where the citation goes: the figure, poster or presentation
  (its slide shown) or document (at its cursor) worked in last in this window (`sessionStorage` `fig.cite.recent`, never in a file or sent); its ▾ menu lists the
  others (a figure not open is opened and the citation is placed once it is read; a document gets its own citation at its cursor, written by the window that holds it open, if one does);
  a named version is never cited in: the button offers a working copy instead.
- `iconstudio`, Icon studio: drafts as `assets/icon-draft-<id>.json`; a finished icon goes to My icons (`assets/my-icons.json`) through the editor's
  own Save as icon.
- `posters`, Posters: a poster is a figure file of poster size with the `poster` field (see "Figure file format"), opened in the
  figure editor itself; there is no second editor. The tab is the wall of the folder's posters (every figure file with the field; each card drawn
  at its true size beside a person 1.7 m tall, tagged with its size; Open, Rename, Duplicate, Move to trash and Put back are the editor's own figure
  functions) and **New poster**: a size among the editor's poster presets (A0, A1, US 36 × 48 in, each portrait or landscape, US 44 × 44 in square,
  US 72 × 36 in wide: presets, not a standard; tell the user to check the conference's instructions), 2 to 5 columns, the title, authors (affiliation
  numbers as `^{1}`) and affiliations; it starts from the editor's A0 template (3 columns portrait, 4 landscape) or from plain columns of section boxes
  (1 px of the page prints as 1 pt), writes `<name>.json` and opens it. Home's Figures list still shows every poster, with a small "Poster" tag. A
  named version of a poster stands still as any figure's does. New poster lays the poster out in smart layout unless Manual is chosen (see `poster` under "Figure file format").
  Not built yet: the head and a foot strip laid out for you (logos, sponsors, QR code) and the named layouts, sections that span columns, dragging sections on the
  poster itself, a reference box kept for you, a poster from a document,
  a placed figure edited in place (it opens in its own file), bleed and crop marks, an A4 proof, a flash talk and a handout.
  A figure placed from My things → Figures is a `custom` with `source: "<figure>.json"` and `link` (see **My things** under `poster`); it is
  drawn from that file, follows it, and is never written back to it.
- `presentations`, Presentations: a presentation is a figure file with slides (see "Slides"; no other field marks it, and a file with one slide
  counts too), opened in the figure editor itself; there is no second editor. The tab is the wall of the folder's decks (every figure file with
  `slides`; each card the first slide as its picture, "N slides" with the slides with animations, the videos and the speaker notes counted in its
  tooltip, and the date; Open, Rename, Duplicate, Move to trash and Put back are the editor's own figure functions, shared with Posters) and **New
  presentation** (the editor's own: a title slide and a content slide, 16 : 9, asked for its name only; New figure and Home → Figures keep theirs),
  then **Starting decks…** (the starting decks of "Slides" as cards: the most telling slide, name, slides and length, a one-line description; a card asks
  for the name only, and the first card is the same as New presentation).
  Each card's menu also has **Present from the beginning**, **Presenter view** and **Export…**: a browser goes full screen or opens the presenter
  view's window only right after a click, and opening a deck changes the page, so a deck that is not the open one opens with one bar whose button
  starts the show (the open deck starts at once); Export… opens the Export dialog with PowerPoint and every slide chosen. Home's Figures list still
  shows every deck, with a small "Presentation" tag. Not built yet: a presentation made from chosen figures, 4 : 3 slides, the References slide at
  the end of a deck, opening PowerPoint files.

**Where the tabs keep their files** (in the figures folder, beside the figures; the same rules as every file there: served sandboxed,
never run). A tab names each file by its final path, and the files are kept there: `lab/`, and the extra `data/` files
are folders of the figures folder (e.g. `lab/notebook/2026/2026-11-27.json`), each with an exact name rule in both servers (ASCII letters,
digits, `.` and `-`; the types each folder takes; no `..`, no name starting with a dot). Files the tabs kept before this as
`assets/tabs__<path with each / as __>` (plus `.raw.json`) are moved to their own paths the first time a tab is used (a file already there is
never written over: both are kept, the older as `<name>-old-<n>.<type>`); a type the servers do not take at its own path (`documents/<name>.md`)
stays at that flat name. The index `assets/tabs__index.json` says which tab wrote a file. A removed file goes to `lab/trash/` (its content kept,
the file deleted). A tab's "delete for good" (`purge`) deletes a file or a trash copy; a rename (`move`) leaves no trash copy. Save all figures and the backup `.zip` carry `assets/my-references.json`, the index and these files; Import / Open a folder of
figures brings them back (the library merged by `lid`, never replaced; a tab file that differs from the one here is left as it is; pictures, text
and kept copies too, each checked and capped; a backup made before this brings its flat files in at their own paths; never the record of placements).

**Live placements: the link fields** (known fields, checked like every other: a malformed value is removed and named; each tab's are under "The tabs"
above). What a tab puts in a figure stays the same live thing in every figure, also one opened later without the tab: when a figure opens (or an
outside edit is taken in), the loader looks at these fields, loads only the tabs whose things the figure holds (no tab file for a figure with nothing
of theirs) and lets each bring its things up to date, with a short message and Undo (Undo holds that thing as it was).

**The trust rule**: a figure file can claim anything, so nothing of the user's own files (what a tab placed, a library, My icons) goes into a figure
unless the user's side records that it was placed in that figure, or the user says yes. Each placement carries a random token, `link` (16 letters and
digits, on the placed element), which the loader records with the figure's file name in `assets/tabs__links.json` (on this computer only: not in a
backup; on the desktop the server keeps it in the user's settings folder, one per figures folder, never in the figures folder; never write it yourself). A figure whose linked things are not recorded under its name (someone else's figure, a copy made with Save as or
outside SiliCoDraw, one from before 2026-11-27) is not updated, recorded or logged: one quiet line says how many things are linked to the user's files
and names them, with **Update from my files** (updates them as one step with Undo and records the figure) and **Not now** (until the figure is opened
again). A rename SiliCoDraw performs keeps the records; a named version (see "Named versions") is never asked or updated. To make a placement follow,
place it with the tab (or let the user say yes): copying the link fields into a figure by hand does not.
- An icon of My icons carries an id (`lid`, given when it is saved there); a figure's copy with the same id follows My icons' drawing when the
  figure opens, with Undo (which keeps the old drawing as that figure's own icon under a new key). An icon of the same key with no id or
  another id (someone else's) is never swapped; figures made before 2026-11-27 keep their copy.
- None of this changes a named version (it stands still: see "Named versions") or an export.

**Messages between tabs** (`SiliCoDrawTabs.bus`, also to the other SiliCoDraw windows of this browser): `file:changed`
`{path, kind: 'write' | 'delete' | 'restore' | 'move' | 'purge', by}` for every file a tab writes, `figure:opened {file}` when a figure has
been read, `figure:changed {file, kind}` after each save (`saved`) or an outside edit (`file`), `figure:gantt-moved {file, ids}`, and each tab's own
topics, named `<key>:<what>` (`workspace:testcopy`) (`references:changed`) (`iconstudio:saved`) (`posters:made {file}`).
A tab that shows another's file reads it again when its `file:changed` comes. A file you change from outside sends no message: the tab sees the change
when it reads the file again (a figure's placements: when the figure is opened).


## Comments = the review loop

Users leave comments with the **+ Comment** button. When asked to "address the comments":
1. read them (`fig.comments()` or the `comment` objects in the file); `on` / `onName` say which element a comment is
   pinned to, `status` which ones still need you (`new`, or `edited` after your reply),
2. make the change,
3. write a short `reply` on the comment saying what you did (`fig.reply(id, text)`), leave `resolved`
   for the user to tick. A pinned comment moves with its element by itself; move the `x, y` of one without `on`
   if the thing it refers to moved (or set `on` to that element's id).

In a file with slides, `fig.reply` answers a comment of the slide shown (for one on another slide it throws and names that
slide); the user's Page panel lists the slide's comments and, under them, the slides that hold other open ones. Replies you
write into the file are announced to the user as "N comments answered".

## Sketch → figure

A figure may contain a `sketch` element (`strokes: [{c, w, p: [[x, y], ...]}]`, the user's rough pen
drawing) plus text elements named `sketch note` (their labels), usually with a snapshot at
`exports/<name>-sketch.png`. The user made these with the editor's Sketch mode and expects you to
turn them into a real figure (in a file with slides the request names the slide that holds the sketch, and the picture
is that slide). When asked: look at the picture, read the notes and their positions,
recreate the layout with proper elements on the same canvas, keep the user's wording, then set
`hidden: true` on the sketch (or remove it) and delete the notes. Leave a `comment` wherever you had
to guess.
The `ink` of a `board` is not a sketch: it is what the presenter drew in a slideshow, and it stays as it is. Turn it into elements, or
clear it (`fig.boardInk(id, [])`), only when the user asks.

## Files: active, archived, trash

Figures in the root are active. `archive/` holds finished ones, `trash/` deleted ones (restorable);
the editor moves files between them (`api/move`, `api/delete`). Do not edit files in `trash/`.

The **figures folder** may be elsewhere: File ▾ → Where figures are kept… (`api/storage`; the choice is in `.silicodraw-folder` beside the
servers; `--data <folder>` / `-data <folder>` for one run; **a change asked for by the editor's page is confirmed by the person at the
computer in a window of the server itself**, Yes / No with No first: Windows a message box, macOS a dialog, Linux zenity or kdialog, else
refused with a word about `--data` (`Confirm-Folder` / `confirm_folder`; code smuggled into a page could otherwise point the figures folder
at any folder and read it; a tool sending no `Origin` is not asked, and the browser suite's servers run with `--test` / `-test` and `SILICODRAW_NO_CONFIRM`, which alone switches nothing off) keeps figures, `archive/`, `trash/`, `history/`, `assets/` and `exports/` in any folder (but one inside the program's own folders, such as `brand/`, `notices/` or `icon-expansions/`, where updates replace files: refused with a word why, also as `--data`), such as
one a sync app keeps; the program's files stay here. `GET api/storage` says where (`dir`). The website (`window.SiliCoDrawWeb.storage`) keeps them in the
browser, a linked folder (Chrome and Edge) or Dropbox, Google Drive or OneDrive, called directly from the browser, in the same layout. **By hand, on every platform:** File ▾ → Save all figures to a folder… (`saveAllDialog()`: a folder chosen in Chrome/Edge (`wsToFolder`), the share sheet on phones, or one .zip (`webBackup`; its text files deflated, `zipPack`)) writes every figure as `name.json` in that layout (`archive/`, `assets/my-icons.json` and the pictures in `assets/` the figures name; the trash is left out), and File ▾ → Open a folder of figures… (`openFolderDialog()`, `webRestore(files)`; a folder, .json files or a .zip, also dropped on the canvas) adds them: the same figure is skipped, a different one of that name comes in as `name-restored.json`; pictures go to `assets/` (on the website into the figure). On the website the reminders to back up (every 14 days, Safari 3) and the words about the browser clearing the figures come only while they are kept in the browser itself (`webOwn()`), not in a linked folder or a cloud service; switching places with a copy counts the files in the dialog while it copies.

## Named versions (a figure that stands still)

**File ▾ → Name this version…** (also in File ▾ → Version history…) keeps the figure as it is now as a version of its own, under a name
the user gives ("Submitted to <journal>, 2026-11-27"). The version is a figure file beside the working one, `<figure>--<name>.json`
(the name made into a file name; `-2`, `-3` when taken), so Save all figures, the backup `.zip`, Open a folder of figures…, the updaters'
figures backup, a sync folder and the website keep it as they keep every figure, and no history limit removes it (it is no snapshot in
`history/`). The working figure is **not** frozen: the user goes on working there.
- **The mark**: the version's file has `"frozen": {"name", "at", "of", "sum", "sumv", "heads", "log"}`: the name (1 to 120 letters, digits, spaces and
  `. , : ; ( ) ' ’ & / + _ # – —` and `-`, starting with a letter or digit, no double spaces), when it was named (`at`, UTC, ISO), the working
  figure (`of`), a sum of its content as the editor reads it (`sum`) and which rule made that sum (`sumv`, a whole number; a mark without it, or
  made by another rule, comes from an older SiliCoDraw: the bar and `fig.check` then say SiliCoDraw cannot tell whether it was changed after it was
  named, never that it was), what each link in it showed then (`heads`: `[{k, el, src, v}]`, `k` one of
  `data`, `table`, `layout`, `document`, `source`, `schedule`, `ref`, `icon`, `panel`; `v` the source's revision where the figure keeps one, else
  a sum of what it draws) and its own log (`log`: `[{at, what: "named" | "renamed" | "deleted", name, to, why}]`). It is read strictly: a mark that
  is not exactly this shape is dropped, and `fig.check` names it. Never write or change one yourself; use `fig.nameVersion`.
- **Opened**, a named version shows a bar "Named version “…”, named …. It stands still" with **Make a working copy** (a new figure from it,
  without the mark) and **Compare with now** (a plain list of what is different in the working figure: each link whose source moved, and the
  elements changed, added and removed). Nothing linked in it is updated from its source, asked about or offered there (a data set's Update, a
  layout cell's Update from file). It is never locked: it can be edited, and then the bar and `fig.check` say it was changed after it was named.
  The mark changes nothing else: every check, warning and repair of a file works the same in a named version. A figure event a Home tab has
  queued runs only for the figure it is about (`info.file`) and is dropped when that is no longer the open figure.
- **The working figure** keeps a log of its named versions (`namedLog`: `[{at, what, name, to, file, why}]`, written by the editor). Version
  history lists them (Open, Rename…, Delete…); a file that says it is a named version of this figure (its name and `of`) but that this log
  does not name (it came with a .zip, a sync folder or a copy from elsewhere) is listed apart, under "Found in this folder, not in this figure's
  record", with the same actions; renaming asks for the new name, deleting asks first (with an optional reason) and moves the
  version to the trash; both are logged in the version and in the working figure. Renaming the working figure (File ▾ → Rename…, Home's
  Rename) gives the named versions its log names its new name as `of` (nothing else of them changes; a found one keeps its `of`), so Version
  history and Compare with now still find them. `namedLog`, `lastExport` and `frozen` are a record about the file, not part of the drawing: Undo and
  Redo leave them as they are now. A version file is written only over the version just read (`If-Match`) and never over a file made under its name
  meanwhile (the next free name is taken).
  Duplicate as… of a named version, Home's Duplicate of it and New figure → Copy of it while it is open make a working copy (no mark). On Home
  the card of a named version says "Named version of <figure>" under its date.
- **The last export**: each export from the Export dialog records what it showed in the figure (`lastExport`: `{at, kind, file, sum, pg, rf, ic,
  els, heads}`, written by the editor: when, the format, the file name, sums of the page, the references, the icons and each element, and the
  heads). When the figure changes afterwards, `fig.check` (an info row) and the Export dialog say "changed since the PNG export of <date>
  (<file>)" and what changed. The exported file itself never changes. Export several figures… records nothing yet.
- `await fig.nameVersion(name)` → the new file's name (one step of the user's: ask first); `await fig.namedVersions()` → `[{file, name, at, own}]` (`own`: named in this figure's log)
  of the open figure; `fig.frozen()` → the open figure's mark or `null`; `await fig.compareVersion()` → the lines of Compare with now (in a
  named version).
- With the Home tabs: in a named version no tab follows or asks about its placements (whatever a tab placed: plots, tables, layouts, charts),
  and icons do not follow My icons, nor references the reference library; the working figure follows them all as before. A working copy is
  a copy: its placements are asked about once (the trust rule).

## Conventions

- Species names are italicized automatically by the renderer (common binomials such as *Caenorhabditis elegans* or *Drosophila melanogaster*, genus names on their own, and abbreviated forms such as *C. elegans*, *E. coli*, *S. cerevisiae*); type them plainly.
- A source is cited with `fig.addRef(…)` + `fig.cite(…)` (or `refs` and `cite` in the file), not typed as loose text: the citation then follows its reference, is numbered, and appears in the reference list.
- Keep text as real `text` objects (never bake text into images); keep colors from `palette`. For data with several
  series prefer a colorblind-safe palette (Okabe–Ito: `#0072b2 #e69f00 #009e73 #cc79a7 #56b4e9 #d55e00`); the default
  blue `#6f86c8` and purple `#b07cc6` look the same to protanopes.
- Charts, legends, icon labels and networks draw their own labels and axes light gray on a dark page or on a dark box
  or shape under them (and keep the old dark gray on light ones); text and arrows added there start light too (also with
  `fig.add`, unless the call sets `color`; geometry also gets a dark fill so its angle labels stay readable; a vector or unit circle in its default color starts in a lighter shade of it). Labels drawn in a color of their own (a unit circle's sin / cos / tan values, a gradient bar's end labels, a vector's labels, number line marks, funnel counts, network module and drug names) take a darker shade of it on a light backdrop, a lighter one on a dark backdrop, until they read at 4.5 : 1 (`inkRead`).
- Check your layout: load the page and run `fig.check()` after building (unknown fields and icons, off-page
  elements, text over text, small printed text, low contrast, look-alike chart colors); `bbox(id)` / `fig.list()` give the rendered bounds.
- Do not touch `history/`; the editor manages it. Exports go to `exports/`.
- Figures contain the user's research; do not publish or upload their contents anywhere.
