# References: usability check (2026-11-27 evening)

`check-ux.js` walks the tab at 1366x768 with clicks and keys on one made-up reference, one fix per step. Each step failed on the files from
before the round. Nothing leaves the machine (no look-up is pressed).

```sh
rm -rf references/data; W=1366 H=768 node shot.js references tests/tabs/refs/check-ux.js   # 8 of 8
```

| step | the fix |
|---|---|
| 1 | The intro names no internal file path (the path is in a tooltip) |
| 2-3 | Edit reference: Save and Cancel stay in view (a sticky footer for the editor's reference form), and Save works there |
| 4-5 | Cite in the open figure: the toast says the citation is placed and where (not "Back to the figure to place it"), with Show it, fully on screen |
| 6 | A citation never lands on top of what already sits at the bottom left (the shared free-place rule) |
| 7 | Show it closes Home and selects the citation |
| 8 | An entry shows no internal id (it is in a tooltip) |
| 9 | (usability check 2, finding 7, 2026-11-28) The banner says a named version stands still; it no longer says a frozen figure “cannot be marked yet” |
