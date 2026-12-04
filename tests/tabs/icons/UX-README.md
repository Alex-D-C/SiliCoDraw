# Icon studio: the usability check (2026-11-27 evening)

`check-ux.js` is a steps file for `shot.js`, run at the tester's screen size on a fresh figures folder (from the folder that holds
the checks' runner `shot.js`):

```sh
rm -rf iconstudio/data; W=1366 H=768 node shot.js iconstudio tests/tabs/icons/check-ux.js
```

It prints `"script": {"pass": true, "passed": n, "of": n, "failed": []}`. Real mouse and keys; made-up names only. One job from a blank
box, with the findings of my usability notes (not published) checked on the way:

- **Finding 18:** every icon chip of "Start from" stays inside its card and the window (they wrap to rows).
- **Finding 18:** with the page at its top (the box's foot below a 768 px window), choosing the Pencil and drawing a first stroke move
  nothing: the tool no longer scrolls a mostly visible box, the starting points stay open rather than pull the box up, and the message
  line keeps its place.
- **Two parts with the pen**, one in the accent color; the checks' fixes.
- **Finding 9:** Save shows a confirmation beside the button, in view, and a toast; Place says what was placed and where (no `.json`,
  no element id) and offers Show it.
- **Finding 8:** the icon lands at a free place (the loader's freeSpot), a second one beside it.
- **Finding 18 (colors):** Save over with a new color pair: the copy placed in the open figure takes the new colors; a copy recolored in
  the figure keeps its own; one Ctrl+Z in the figure takes them back. Only the icon with the matching id follows (the trust rule): the
  figure's own copy is checked by its id before anything is changed.
- **An icon you start from fits the box:** the check measures the library's icons (their parts, outline widths included) and takes the
  tallest, the widest and the largest, plus three ordinary ones. After "Start from it, as parts" every part lies inside the box, nothing
  is parked, the whole drawing area is shown (also after zooming in), and the message says when the icon was fitted. The saved icon
  draws like the library's own icon fitted the same way (95 units across, centered) at 64 px, within the take-apart check's tolerance;
  an icon whose take-apart already differs from the library before any fit is compared with its own parts fitted the same way, and the
  step says so. One Ctrl+Z goes back to the icon as it came, as with Fit to box. "Draw over it" fits the faded original the same way,
  and Open in studio fits an icon of My icons that is larger than the box.
