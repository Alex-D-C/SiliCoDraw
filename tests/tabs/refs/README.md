# Checks of the References tab (item 32; first slice 2026-11-26, day build 2026-11-27)

The tab is `lib/silicodraw/tab-references.js` (the loader's key is `references`). Everything here is made up: no real papers, people or figures.

- `fixtures/`: two made-up figures (`fig-alpha.json`, `fig-beta.json`), one archived (`archive/fig-gamma.json`), and two made-up
  library files (`made-up-library.ris`, `made-up-library.bib`). Together they hold 5 copies of 3 references, with one differing
  volume, plus 3 more references to import.
- `ui-check.js`: a Playwright driver (Chromium) that copies the fixtures into the run's figures folder and clicks through the main
  flows: gather (the question, the preview, add), the library file, search, sort, cited in, tag, note, cite in the open figure, edit with
  the editor's own form (the open figure's matching copy follows at once; a copy with its own changes gets the offer), import RIS and BibTeX, the tag filter, export RIS and BibTeX
  (read back with `fig.parseRefs`), remove and restore, a second window, and a "cited in" link. Then the repairs after the first version's
  check: a note typed just before Home closes or the page reloads is saved, a change kept in the browser's journal is put back, two
  windows saving at the same moment both reach the file, keyboard focus stays in place after a redraw, citing twice asks first, pasted
  plain text is flagged, removed references sit under `removedRefs`, and long titles wrap at 1400 px and 390 px. 50 checks; it returns
  `{pass, steps}`.
- `ui-check-2.js` (day build): the flows that make the tab usable for real work. Add references… with DOIs (the panel says what is
  sent; Cancel at the question sends nothing; one found, one unknown said in plain words), Fill one in by hand (the editor's `refForm`;
  the same again opens the one there), Look up on one reference (fills in, lists a differing value, never overwrites; Ctrl+Z undoes it),
  the open figure's line (a copy that differs: Update with Undo; a reference the library lacks: Add), possible duplicates (the reason,
  Merge with a pick per field, Ctrl+Z splits, Not the same, a preprint and its published version linked), Shift-click, Ctrl+A and Esc,
  CSL JSON export read back by `fig.parseRefs`, Delete for good (asked; still gone after a reload), Undo of an import, and the identifier
  panel at 390 px. 35 checks. **No network:** the look-ups run through the editor's own `refLookup`, and Playwright answers its requests
  to Crossref and DataCite with made-up records (`page.route`), so the real code path runs and nothing leaves the machine.
- `check-cite.js` (item 55, 14 steps, 1366x768, a fresh empty folder, `NOTAB=1`): **Cite in…** names its target and places the citation there: a
  presentation's shown slide (the reference slide made in the same undo step), a figure that is not open (opened, then cited once it is read), a poster, a
  plain figure, a document at its cursor (Undo), a document not open (its file, at the saved cursor), a document open in another window (that window places
  it, this one writes nothing), a figure gone since (said, dropped from the menu), a named version (the button says it stands still and makes a working copy,
  where the citation lands; the version is unchanged); the record of where you worked is never in a file.
- `check-refslide.js` (item 55, 14 steps, 1366x768, a fresh empty folder, `NOTAB=1`): the reference slide kept at the end of a deck: made by the first
  citation, numbered as the slides, a library change reaches it when the deck opens again (with `libch` and the panel's "volume 1 → 7"; Undo keeps the deck's
  own), a hand edit then a new citation asks Update it · Keep mine, the switch off (right-click a slide) keeps the slide, undo and redo, continuation slides
  at the base size, the slideshow writes nothing, the PowerPoint export read back (the slides as text), every citation removed takes it away, and the
  presentation card's switch.
- `shots.js`: screenshots with the library the UI checks left (light, dark, phone), plus the identifier panel and the duplicates list.
- The tab's own `selfTest` (run by `release/tests/tabs-check.html`, in Chromium and Firefox): 35 checks of the same logic on
  made-up references in memory, a read (only) of the library file, the file layout, the two-window merge rule, a cite in the open figure
  (the matching copy follows an edit, Undo puts it back, a copy with its own change is offered instead), the look-up run against a stub
  (found, unknown, a service that is down stops the rest), pasted identifiers, CSL JSON read back, duplicates, merge and its undo, preprint
  pairs, Not the same, and Delete for good against a second window. It writes nothing to the store and shows no toast while it runs
  (a write left a trash copy in the folder on every run), and puts the figure, the library in memory and the undo list back.
  Bug round bugdoc (2026-12-09) added four (48 in the check page, in Chromium and Firefox): a RIS file saved as UTF-16 or Windows-1252 read
  with its accents; a DOI keeps a closing parenthesis that belongs to it; a BibTeX paper takes its proceedings' title, year and publisher
  through `crossref` (never their DOI); EndNote XML with only the type number, or a date without a year element.

Run (from the run's folder `N`; each run starts its own server in a sandbox with no network):

```sh
node shot.js references tests/tabs/refs/ui-check.js     # the UI check, Chromium
node shot.js references tests/tabs/refs/ui-check-2.js   # the day build's flows, Chromium
rm -rf references; NOTAB=1 W=1366 H=768 node shot.js references tests/tabs/refs/check-cite.js      # item 55: 14 of 14
rm -rf references; NOTAB=1 W=1366 H=768 node shot.js references tests/tabs/refs/check-refslide.js   # item 55: 14 of 14
W=1366 H=768 node shot.js references tests/tabs/refs/shots.js
DARK=1 node shot.js references tests/tabs/refs/shots.js
PHONE=1 node shot.js references tests/tabs/refs/shots.js
rm -f references/data/exports/tabcheck-*      # tab-check.sh names its report by a process id that repeats: clear the old one first
tabs-check.html?tab=references in chromium
tabs-check.html?tab=references in firefox
```

There are no statistics in this tab, so there are no reference values from SciPy. The expected counts come from how the fixtures
were built (which copies share a DOI, a PMID, or a title, year and first author), not from a second program.

## The library file, for other tabs (`assets/my-references.json`)

```
{"version": 1,
 "refs": [            <- live references only, one per line
  {"lid": "8 letters or digits", "v": 3, "added": "YYYY-MM-DD", "changed": "ISO time", "tags": ["..."], "note": "...",
   ...the reference's fields as the editor's refClean keeps them (type, authors, etal, year, title, container, short, volume,
   issue, pages, publisher, doi, url, pmid)..., "diffs": [{"field", "value", "from"}] (only when copies differ),
   "pair": "lid" (its preprint or published version, both ways), "distinct": ["lid", ...] (marked "not the same")}
 ],
 "removedRefs": [ ...removed references, the same lines plus "removed": "ISO time", and "mergedInto": "lid" for one merged away... ],
 "tags": [{"name", "color"}], "merged": {},
 "deleted": {"lid": "ISO time"}}     <- deleted for good: a window that still holds one of these does not write it back
```

A reader that only wants the library takes `refs`: removed and merged references are never in it. A merge keeps the other copy as a
removed line with `mergedInto` (not in `merged`), so Undo or Restore can split them again; a reader following an old `lid` looks there. `v` goes up by one with every change; two
windows merge by `lid`, and the higher `v` wins. The tab sends `references:changed {path, count}` on the bus after each save.

## Saving

Each change goes into a small journal in this browser (`localStorage`, `fig.tab.references.pending`) the moment it is made, and to the
file at once (a note: 400 ms after the last keystroke, or when the note box loses focus). Home closing, the page being hidden or
reloaded save at once too. The journal is emptied when the file holds the change; anything it still holds on the next start is put back
(a toast says so). A private window without storage has no journal, so a reload in the middle of a save can still lose that one change.

## Looking up, and what never happens by itself

Only the editor's own `refLookup` sends anything, only after a question that uses the editor's own sentence of what is sent
(`refServiceSay`), only the identifier, one request at a time, at most 100 in one go; a service that cannot be reached stops the run.
Nothing that comes back is added before the preview, and a look-up on a reference fills in what it lacks and lists what differs. Nothing
is merged, overwritten or deleted without a click; every change except Delete for good has Undo (the toast, or Ctrl+Z while not typing).
