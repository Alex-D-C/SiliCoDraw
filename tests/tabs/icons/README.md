# Icon studio tab: checks (item 34; first version, 2026-11-26, day build 2026-11-27)

Three checks, all on made-up data only. Each runs on a fresh figures folder (the two step files save icons into My icons and
count them). From the day folder (`D=<run folder>`;
the checks' runner, see ../README.md):

```sh
cd $D && python3 -I tools/apply-hook.py tree/figure-editor.html tree        # after any change of a tab file (the pins)
rm -rf $D/iconstudio/data
W=1366 H=900 node shot.js iconstudio tests/tabs/icons/check-icons.js
rm -rf $D/iconstudio/data
W=1366 H=900 node shot.js iconstudio tests/tabs/icons/check-studio.js
rm -rf $D/iconstudio/data
tabs-check.html?tab=iconstudio in chromium
tabs-check.html?tab=iconstudio in firefox
```
`$D/runall.sh` (outside the tree) does all four and prints one line per check and every failed step.

1. **The first flows** (`check-icons.js`, Chromium, real mouse, 46 steps). It draws a rectangle, an ellipse, a line, a point shape
   (with a smooth point, closed by clicking the first point) and a pencil circle; moves (snapped to the grid), resizes, undoes, redoes,
   duplicates, deletes, and puts parts in front or behind; recolors by role; uses the presets and Apply house style; fixes a check;
   saves to My icons (then checks the Add panel, the search, `assets/my-icons.json` on disk and the editor's own recoloring); places the
   icon in the open figure (then checks the figure file on disk); saves over; starts from a built-in icon as parts and as an underlay;
   compares 66 built-in icons taken apart with the originals, pixel by pixel at 96 px; reopens the draft after a reload; opens a hostile
   draft file; a reload right after an edit loses nothing; two windows on one draft; Save over updates the open figure's own copy;
   Remove draft and All my icons… → "In the trash (n)…" (since D1 of 2026-12-05 the other drafts and the trash are only on that wall; the two
   dropdowns at the top are gone); the keyboard alone adds, selects and moves a part; at 390 px the top card's buttons stay inside it.
   Since the day build it turns the smart guides off first (they would pull its grid-placed parts to other parts' edges; the choice is
   kept in this browser, so its second window has them off too) and opens the folded starting points before using them.
2. **The drawing tools of the day build** (`check-studio.js`, Chromium, real mouse and keyboard, 43 steps). Three jobs from a blank box:
   - *a leaf with the pen*: click, press-and-drag, click, click the first point gives a closed shape whose middle point is smooth with
     handles; a chosen point shows its handles; dragging one turns the other with it (same line, length kept); Alt+drag breaks the pair;
     double-click on the outline adds a point without moving the outline (within 0.05); the side panel makes a point a corner; arrow
     keys move the chosen point; Delete removes the point, not the part; the toolbar's Undo and Redo; live symmetry (Mirror left-right)
     draws a copy that follows every change and is saved as real outlines in `assets/my-icons.json`;
   - *zoom and pan*: + zooms to 150%, Ctrl+wheel zooms at the pointer (the point under it stays put), Space+drag pans and draws nothing,
     Fit; zoomed in 4 times or more, points snap to the 0.5 grid;
   - *a dish*: double-click a rectangle turns it into a point shape drawn exactly the same; the round handle turns a part (Shift: 15°);
     Turn right keeps a rectangle a rectangle; smart guides snap a dragged edge to another part's edge off the grid, with a guide line;
     Join draws two parts outlined first and then again without outline (the library's `iNoStroke`), Unjoin; Make a hole gives one
     even-odd shape of two outlines whose middle is see-through, Split outlines; Ctrl+C / Ctrl+V; the parts list hides a part (not drawn,
     not saved, said in the save card) and locks one (a click passes through);
   - *the checks*: a thin, small, off-center rectangle is named; Why shows the library's numbers; Fix all fixes them in one undo step;
     the quiet line under the drawing; step 4 of the five steps takes you to the main color;
   - *an icon of My icons made elsewhere*: listed under Start from an icon… → My icons, Open in studio gives its parts, Save over writes
     the change into that same icon;
   - *a picture to trace* (made up in the test: a drawn circle): shown faded and locked under the drawing, kept in the draft, never in
     the icon; Remove picture;
   - pictures in light and dark, and at 390 px (no sideways scroll, the drawing area fills the width). Pictures: `$D/iconstudio/studio-*.png`.
3. **The self-test, in Chromium and Firefox** (the contract's check page, `release/tests/tabs-check.html`; exit 0 = passed). The tab's
   `selfTest` (in `lib/silicodraw/tab-iconstudio.js`) checks the color formula against the editor's own `shade` and `mix` (300 seeded
   cases each), the take-apart of the mitochondrion, a save to My icons (taken out again), the editor's recoloring, a hostile draft, the
   pixels of 12 icons taken apart; since the day build also: Edit points on every part of 8 icons draws the same (pixel mean difference
   under 0.5 of 255), a point added on an outline keeps it in place, four quarter turns give the same points and handles back, a quarter
   turn keeps a rectangle a rectangle, joined parts are drawn the library's way, a hole is one even-odd path that survives a draft read,
   live symmetry is saved as real outlines that pass `svgScrub` untouched, and the pen by pointer events (a corner and a smooth point with
   handles); then the drawing flow by pointer events (rectangle, pencil, move, undo, redo, house style, recolor) on a draft it removes.

4. **Export as a file** (`check-export.js`, item 57, Chromium, real mouse and keyboard, the browser's real downloads, 1366 x 768, a fresh
   figures folder: `rm -rf iconstudio/data; W=1366 H=768 node shot.js iconstudio tests/tabs/icons/check-export.js`; 31 steps). A made-up
   two-color icon drawn with the pen, a part parked outside the box and a made-up picture to trace, named with markup and path characters:
   Export… on an empty box says there is nothing to export; Enter on Export… opens the dialog with the focus inside, Tab stays inside, Esc
   closes it and gives the focus back to Export…; the SVG parses, has the box as its viewBox and the name as its `<title>` (escaped), no
   script, `on…` attribute, link, `data-` or id attribute, no picture and not the parked part, plain fills of main and accent, and drawn at
   64 px it equals the studio's own 64 px preview (mean difference under 0.5 of 255); the PNG at 256 is 256 x 256, transparent at its corners,
   main and accent inside, the same pixels as the SVG drawn at 256; a size over 4,096 px is refused, a custom 300 px works; the file names are
   safe; at 390 px and in dark mode the dialog fits. Then an icon started from a library icon of the WMO WorldWeatherSymbols pack (imported
   in the test): the draft records it, the dialog names the license and the credit line exactly as the pack's own `pack.json` gives them, the
   SVG carries the credit in `<desc>` when the box is ticked (the default) and not when unticked, and for a PNG the dialog says the credit goes
   where the picture is used. Saved to My icons, the icon itself records the library icon it started from (`from`) and the pack's credit (`att`,
   the form the editor's Save as icon writes); with its draft removed and the icon opened again from My icons, Export… still gives the pack's
   credit line. The check page's self-test has six export steps too (the SVG's markup, `svgScrub`, the PNG's pixels, file names,
   what the dialog says), so the PNG drawing is also checked in Firefox. On the website build the editor suite's "tabs on the website" test
   exports an icon named with the marker as SVG and PNG (blob: links, nothing refused by the guard, the marker in no request).

5. **All my icons…** (item 48, 2026-11-30): the button in the top bar opens a wall of the drafts as cards (the loader's `ui.wall`, as the
   other tabs' walls), and "← Drawing" goes back to the draft that was open. It is checked with the other tabs' walls in the cross-tab
   checks (`check-walls.js`, `check-place.js`): the wall's own steps (empty state, New icon, cards drawn in each icon's colors, search, sort, open, Rename,
   Duplicate, Move to trash and Put back, markup as text, 200 drafts) and a reload on the wall or on a draft opened from it.

No statistics are shown by this tab, so no reference values from the reference Python are needed. The color numbers are checked against
the editor's own functions, the take-apart and Edit points against the editor's own drawing of each icon.
