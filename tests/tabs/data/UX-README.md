# Data workspace: the usability round's check (2026-11-27 evening)

`check-ux.js` is a steps file for `shot.js`, run at the tester's screen size on a fresh figures folder (from the run's folder, the
one that holds `tools/` and `tree/`; in the private copy the same tools are in `dev/tabs-tools/`):

```sh
rm -rf workspace/data && sh tests/tabs/data/seed.sh
W=1366 H=768 node shot.js workspace tests/tabs/data/check-ux.js
```

It prints `"script": {"pass": true, "passed": n, "of": n, "failed": []}`. Real clicks and keys; made-up values only. One job, as a
scientist would do it, with the findings of my usability notes (not published) checked on the way:

- **Paste a table** (new: "Paste a table…" in the list of data sets): kept as a data set by the editor's own Home → Data steps and opened.
- **Finding 17:** the Groups panel lists the groups found with their n (and "n kept" after an exclusion); the section buttons stay on
  screen after a jump (sticky) and mark the panel shown.
- **Exclude a point with a reason** (Enter confirms), **choose a test, read the result** (with the statistics label).
- **Finding 14:** log times are local times, never "11:56Z"; the Put button says Put in “zz-workspace”; the placed list names the plot
  by what it is ("dot plot of lifespan by strain in “zz-workspace”"), never by its element id.
- **Findings 8 and 13:** two plots put in one after the other land apart from each other and from what was there, inside the page (the
  loader's freeSpot; added off the page, measured, moved: one undo step); the toast says what was placed and where, with Show it.
- **Change a value** (a corrected file, the one way a real data set changes) and see the placed plot follow; **export the log**.
- **Finding 18 (catch-up note):** a figure that catches up with the analysis while the tab is closed shows the loader's note
  (`SiliCoDrawTabs.catchUp`): another message does not replace it, it is still there after 9.5 s, hovering holds it, its Undo puts
  the plot back and closes it.
