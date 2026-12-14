# Security

## Official downloads

SiliCoDraw is published **only** at [github.com/Alex-D-C/SiliCoDraw](https://github.com/Alex-D-C/SiliCoDraw)
(the source, the ZIP behind the green **Code** button, the one-line installer `install.sh` and the updater
`update.ps1` / `update.py`, which fetch from there) and runs as a website at [silicodraw.com](https://silicodraw.com).

**I never send executables (.exe, .msi, .dmg, .app, installers or ZIPs of them) by email or chat**, and there
is no SiliCoDraw desktop app to download. If someone sends you a program that claims to be SiliCoDraw, or a
"desktop version" of it, do not open it; please tell me (see below). SiliCoDraw itself is plain text you can
read: an HTML file, two small servers (`serve.py`, `serve.ps1`), start scripts, and libraries in `lib/` with
their licenses.

## What SiliCoDraw protects against

Five rounds of security reviews went into these:

- **A hostile figure file, picture or pasted copy.** A figure is data and never runs code: every drawing it
  carries is rebuilt from a list of allowed SVG parts, so no script, link or handler gets through, and no drawing
  can make an exported file fetch something from the internet. An item dragged in from another page or window is checked
  exactly like a pasted copy. A drawing that repeats its shapes millions of times,
  which would hang the editor, loses those repeats, and an SVG picture like that is refused when you insert or import
  it. An animated picture (GIF, animated PNG or WebP) whose size or number of frames would be too much to show safely
  is refused before anything decodes it, and so is a video over 4K or 30 minutes, or one whose structure SiliCoDraw
  cannot walk. Pictures, GIFs included, and videos lose their camera, place and program metadata when they come in and
  when you export, a PowerPoint file included (README, "What exported files carry"); SiliCoDraw only walks a video's
  structure, the browser decodes it. A slide exported as a video or a GIF is made in the browser and holds no metadata;
  its moving pictures are read with the same size and frame limits as when they come in. The GIF encoder (gifenc,
  `lib/gifenc/`) runs in a worker started only after its file and the worker's own file matched their pinned hashes.
- **A hostile structure file, and the 3D viewer itself.** A 3D structure (PDB or mmCIF) is shown by a large
  third-party viewer, Mol\* (`lib/molstar/`), which runs only inside a sealed frame (`lib/silicodraw/mol-frame.html`): a
  sandboxed frame with an origin of its own, so it has no storage, no cookies and no way into the editor's page, your
  figures or the server's API, and a policy of its own that forbids every network request (fetch, XMLHttpRequest,
  WebSocket, pictures and scripts from anywhere else), workers, frames, pop-ups and forms. The viewer needs to turn text
  into code when it starts (`'unsafe-eval'`, for a movie encoder it bundles and SiliCoDraw never uses); it is allowed
  inside that frame only, never in the editor's own page, so even a flaw in the viewer or a file crafted against its
  parser stays in a box that holds nothing and can send nothing. What comes out is numbers, short words and pictures
  (also each step's picture for PowerPoint and each frame of a slide's video), which the editor checks again: the size it
  asked for, no more bytes than such a picture can take, and only the parts a picture needs are kept (a viewer taken over by a
  hostile file could still hide a little data in the pixels themselves, which no cleaning removes). In the slideshow a second such frame, made the same way, holds the structure of the
  slide shown; the keys pressed inside it reach the show only as key names, and a residue clicked in a live view comes out only as its chain, number and name, which the editor checks again. A figure's 3D steps (which part to show or
  hide, which saved view, how far to turn) are checked as data when the figure is read, like every other field. Before anything parses a structure file, SiliCoDraw checks its size, unpacks a `.gz`
  only up to that size, counts its atoms (at most 500,000) and its longest line; the viewer is restarted after any
  failure. The browser tests try every way out of the frame and fail if one works. Because the frame has no origin of its
  own, it reads its two scripts the way another site would, without cookies: on the website those two public program files
  (and no other file) are served with `Access-Control-Allow-Origin: *`, and behind a sign-in page in front of a site the
  viewer cannot start (the structures then show their stored pictures and say why). On the desktop the frame's files are
  served only at an address with a secret part, made for each user of this computer from that user's private server id
  (never the id itself; the same in every SiliCoDraw folder of that user, and it stays the same until the server id file is
  deleted, which gives a new one) and handed only to the editor's own page: another site's page cannot guess it, so it cannot use those files
  to tell that SiliCoDraw runs on your computer, and every other address of them answers it exactly as any refused
  read does. With `serve.py --host` the devices on your network get that address with the editor, as they get your
  figures. The structure file itself stays as it came (it may name its authors): it goes only into your own backups,
  never into an export, which holds pictures of the view. **Look up** (a PDB id or a UniProt accession, only when you press
  it) fetches a file from RCSB PDB (`files.rcsb.org`) or the AlphaFold Protein Structure Database (`alphafold.ebi.ac.uk`),
  from the editor's own page, never from the sealed frame; the page's policy lets it talk to those two hosts and no other
  new one. What comes back is untrusted exactly like a dropped file (the same size limit, read no further than it, and the
  same checks), and AlphaFold DB's answer names a file that is fetched only when its address is `https` on
  `alphafold.ebi.ac.uk` under `/files/`. Only the id is sent (README, "Privacy and network").
- **A hostile table.** A table you paste or a CSV, TSV or Excel file you open is data: SiliCoDraw's own reader takes
  its cells as text and numbers, with limits on size, columns and cells; no cell is run or read as markup, an Excel
  formula is never evaluated (only the value Excel saved is read), and an Excel file with a DOCTYPE or entity
  declaration is refused. When you copy a results table, a text cell that starts with `=`, `+`, `-` or `@` gets a `'` in
  front, so a crafted group name cannot run as a formula in your spreadsheet. Data sets in `data/` are served like
  every other file of the figures folder. Experimental statistics: not peer-reviewed yet. Do not use them for publications.
- **A web page open in the same browser.** The editor's page runs only its own scripts (a Content-Security-Policy, on
  the desktop and on the website). Another site's page, or another local page such as a dev server, cannot save,
  change or delete your figures, cannot read them, and cannot tell which figures, pictures, videos or exports you have.
  The servers send a video in parts (HTTP `Range`) only from the figures folder's `assets/`, one part of at most 4 MB per
  request, with the same protections as every other file there.
- **A crafted address.** The servers read and write only the program's own files and the figures folder. An address that
  names a file in any but the plain way (a `..` or `.` part, an empty part, a backslash, or a name ending in a dot or a space)
  is refused before it becomes a file name. The Windows server judges the address as it was sent, and also refuses an encoded
  slash, backslash or dot (`%2f`, `%5c`, `%2e`) there, because Windows itself tidies such an address into another file name
  first. Both servers refuse a new file named like a Windows device (`con`, `nul`, `com1`…, also with a type such as `con.json`),
  on every system, and any address that only looks like the server's own record of placements (Unicode look-alike letters).
- **Other devices on your network.** The desktop version listens only to this computer, unless you start it with
  `serve.py --host` on purpose (README, "Privacy and network").
- **A download changed on its way to you.** The installer and the updater fetch only over HTTPS from GitHub, and the
  updater checks that the download is complete and puts everything back if an update fails part-way.

## What it does not protect against

- **Another program or another user account on the same computer.** See the next section.
- **Someone who can push to the public repository.** Updates are not signed yet: the updater trusts what GitHub
  serves over HTTPS.
- **The cropped part of a picture, in a few cases.** SVG, vector PDF, Copy as SVG and PowerPoint exports cut a picture to
  what is seen. An SVG drawing inserted as a picture, and in PowerPoint an animated picture, a video, or any picture when
  *Cut pictures to their crop* is off, still hold the whole picture. The figure file always does.
- **That SiliCoDraw (some program) listens on its port.** A web page can still tell that a program answers on the
  port, as before; with the secret address it cannot tell that the program is SiliCoDraw. A page that learned the
  address (a device of your network with `--host`, or a program on this computer) can load the viewer's files, which are
  public on GitHub anyway; nothing else of yours is served there.
- **The 3D viewer on the website offline.** A sandboxed frame never reaches the website's offline copy, so offline the
  website shows structures as still pictures.

## What "this computer only" means

The desktop version listens only to the computer it runs on and has no password. On a computer that several people use
with their own accounts, another account can therefore reach a running SiliCoDraw and read or change its figures: quit
SiliCoDraw when you leave such a computer. `serve.py --host` opens it to your network on purpose (README, "Privacy and
network").

## Open it with its server

Most protections above come from the server (or the website). If you open `figure-editor.html` directly as a file
(an address starting with `file:`), the page gives itself the same content security policy as soon as it starts,
before it reads any figure: only its own scripts run, inline code that a figure might smuggle in does not, and nothing
is sent anywhere but the look-up services (references, 3D structures). What it lacks there: the server's other protections (the checks
on who may read and write, the headers on your own files), the policy's protection against being shown inside another
page, and saving to your figures folder (a page opened from disk keeps your changes in the browser). Always start
SiliCoDraw with its launcher or `serve.py` / `serve.ps1`, or use [silicodraw.com](https://silicodraw.com).

## Reporting a problem privately

If you find a security problem (for example a way for a web page or a crafted figure file to read or change files,
or a problem in the updater or installer), please report it privately, not in a public issue. Problems with
[silicodraw.com](https://silicodraw.com) are welcome too.

- Preferred: GitHub's private vulnerability reporting, the **Report a vulnerability** button under the repository's
  [Security tab](https://github.com/Alex-D-C/SiliCoDraw/security). Only I see the report.

Please include what you did, what happened, and which version you have (the commit, or the date you downloaded,
installed or last updated it).
You will get an answer as soon as I can; but this is a one-person project, can take some time.
