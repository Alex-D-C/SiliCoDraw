# Checks of the Posters tab (item 38; first version, 2026-11-29)

A poster is a figure file of poster size with the `poster` field; it is edited in the figure editor itself. Everything here is made up
(fictional titles, authors, institutes and numbers).

| File | What it is |
|---|---|
| `poster-field-cases.json` | Made-up cases for the `poster` field's strict reader (`posterRead` in `figure-editor.html`): each input as a file may hold it, what the reader keeps (or `null`: refused, the field goes) and how many lines it adds to the read report; plus one crafted field (markup, huge and negative numbers, an unknown choice and an unknown part) and what is left of it. Written by hand from the reader's rules. |
| `check-smart.js` | The smart layout (item 56, first version): a step file for the same runner (Chromium, 1366 × 768, then dark and 390 × 800), on a fresh, empty figures folder (29 steps, below). |
| `fill-reference.js` | A brute-force reference for the smart layout's balanced column fill (`pstBreaks`): it tries every way to cut the sections, in their order, into the columns. `check-smart.js` compares the editor with it in the page; `node fill-reference.js <figure-editor.html> [cases]` compares the editor's own function with it on made-up cases (exit 0 = all equal). |
| `check-things.js` | The "My things" pane beside a poster (item 60): a step file for the same runner (Chromium, 1366 × 768, then dark and 390 × 800), on a fresh, empty figures folder; it writes its own made-up files (20 steps, below). |
| `check-figures.js` | Figures placed live in a poster (item 83, first version: they follow their file and are not edited in place): a step file for the same runner (Chromium, 1366 × 768), on a fresh, empty figures folder; it writes its own made-up figures (25 steps, below; 15 before the follow-up of 2026-12-05). |
| `check-boxes.js` | Adding, removing, moving and duplicating the boxes of a poster in smart layout (item 63): a step file for the same runner (Chromium, 1366 × 768, then dark), on a fresh, empty figures folder; it writes its own made-up files (21 steps, below). |
| `check-flow.js` | A box's own text and the things placed in it as one flow (item 71), and a box's header typed in place (item 72): a step file for the same runner (Chromium, 1366 × 768), on a fresh, empty figures folder; it writes its own made-up files and needs the Data workspace tab (26 steps, below). |
| `make-flow-fixture.js`, `flow-overlap-poster.json` | A made-up smart poster with plots placed in its boxes, as the editor saved it before item 71 (its Take-home sentence drawn over a plot); the step file made it with that editor (it is generated, never written by hand) and `check-flow.js` opens it. |
| `check-posters.js` | A step file for the checks' runner (`shot.js`; Chromium through Playwright, 1366 × 768, then 390 × 800 and dark): it clicks and types through the tab and the editor as a person would, on a fresh, empty figures folder (26 steps, below). |

The tab's own `selfTest` (in `lib/silicodraw/tab-posters.js`) is what the shared check page `release/tests/tabs-check.html?tab=posters`
runs in any browser: the sizes are the editor's poster presets; every size, orientation, column count and start gives a page of the sheet's
shape, a field that reads back clean, section boxes on the page and apart, and text at 24 pt or more; the reader against
`poster-field-cases.json` (through `api.testRef`), also through the editor's read of a whole crafted file; a figure without the field is
unchanged; the wall lists a figure with the field and not one without it; the My things part loads and builds its search box and one
group per kind whose tab is here.

What `check-posters.js` proves, in order: the empty wall says what a poster is and offers New poster; New poster A0 portrait with the
3-column template writes a file with a valid field (no report row), the A0 portrait print size, the typed title and 8 sections in 3 columns;
the Poster panel shows the size, the check list, the rule-of-thumb line, the fonts line, Export for print and Name this version; the check
list finds a deliberately tiny text and a box off the page, and Show it selects each (also `fig.posterCheck()`); a Data
workspace plot placed on the poster carries a recorded link token; Export for print opens the Export dialog with PDF chosen and the PDF's MediaBox
is 841 × 1189 mm; Name this version names the printed poster; the sources change while the poster is closed, the poster follows them when it
opens, and the named version stands still; Home's Figures list leaves poster files out (item 81) and lists other figures without a "Poster" tag; New poster A1 landscape
with 4 columns (the template is not offered, plain columns are) gives the sheet's shape and a clean field, and its panel says A1 landscape;
the wall tags each card with its size and draws A1 half as tall as A0 portrait, beside a person; Rename (the named version's working figure
follows), Duplicate, Move to trash, In the trash and Put back, Open; a crafted poster file (markup in its title, a negative page width, a
huge print width, a huge column count, an unknown style and parts) is listed with its markup as text and nothing run, and opened with its
field cleaned and the repairs named; the wall and the wizard fit 1366 dark, 390 and 390 dark; no uncaught error. Screenshots
`posters-*.png` go to the run's folder.

What `check-smart.js` proves, in order: New poster (A0, the template; Smart is the offered layout) opens laid out, its sections holding their plots,
icons and QR code (pinned to its corner), and the Poster panel says Smart and lists the 8 sections; the layout is balanced (laying it out again changes
nothing, a column's last box reaches the zone's bottom when that stretches it by at most 15 % of the column's height and is as tall as its content
otherwise, the order runs down the columns); typing a long paragraph into Introduction (in place, with the keyboard)
grows the box and pushes the sections below it by as much while no section changes column, with the text's size and drawn font size unchanged; when
the typing ends the columns are balanced again and a section has moved on; References dragged to the top of the Sections list rearranges the poster at
once, the list's order is the page's order read from upper left to lower right, and one Ctrl+Z restores every position; Alt+↓ twice on Methods moves it two
places with the focus on it, and one Ctrl+Z undoes only the last move; a plot added inside a section joins it, takes the inner width and keeps its shape
and its text size; words added to Results until the column is too tall give the overflow row with the amount in mm the layout measures (the box runs past
the bottom, nothing is cut, the text keeps its size), and its action "Make plots and pictures in this column 80 % wide" works in one step and makes the
overflow smaller, Ctrl+Z gives the widths back; the A0 template made a poster with Poster tools… is manual, Smart shows the preview (numbered sections,
the order, what joins, what is pinned) without changing anything, Apply keeps every element (count and ids), Manual moves nothing, and two Ctrl+Z give
the start back; a crafted `poster.smart` (wrong types, 5,000 sections, Infinity and text for sizes, unknown keys, markup) is cleaned and the poster opens
with its panel, nothing run; a file of a newer SiliCoDraw (rev 3) with an unknown smart part is held and not saved over; every smart part of this
version survives an edit and a save; the balanced fill equals the brute-force reference on 1,500 made-up cases and a worked example; the reflow
time on a made-up A0 with 20 sections and 6 data plots (the numbers are in the step's `got`); citations on a copy of the smart poster (item 55):
a reference list placed in References joins that section, a citation added gives the list its entry and the section grows in the same undo step (one
Ctrl+Z takes all of it back), and a reference made longer grows the section in the step that rewrote the list (the layout runs after the citations in
`commit()`); a named version never reflows; a poster made before stays
manual; a saved smart poster is a fixed point of the layout: reopened it writes nothing and a dry layout changes nothing, and at another zoom a
text's color changed and one character typed in place and deleted move no section box and no item (every position exactly as the file had it), nor
does reopening it again; a made-up A0 with a short last section (Contact) in a column with much room keeps that box as tall as its content while a column
within 15 % of the bottom ends at the bottom, and that file opened again writes and moves nothing; the panel fits at 1366 dark and 390; no uncaught error.

What `check-things.js` proves, in order (it first writes a plain figure and an icon of My icons, a data set opened in the
Data workspace (so it has an analysis)): on a plain figure the Add and Layers sidebar is pinned and there is no pane; a new poster opens
with that sidebar tucked into its tab and the My things pane beside the canvas, and the browser's sidebar setting (`fig.panels`) is not written; every
kind lists its thing, with a picture where one is cheap, the reference list says how to get one, Figures lists the plain figure (never the poster
itself) and the pane says a placed figure follows its file; the search narrows every kind at once and says when nothing matches; a click on the plot, Enter on the table and a drag of the schedule
picture place them, each with its link fields and a link token recorded for the poster (the same element the tab's own "put in the figure" makes);
the drop onto Results joins that section in the same undo step and one Ctrl+Z takes it out again; a table dropped onto Methods joins it, no wider than
the column and on a row of its own; after a citation the reference list is offered and placed; an icon of My icons is placed with its drawing kept in
the figure; the data set and the table file change and the poster, opened again, follows both; hiding the pane and pinning the sidebar are kept over a
reload for this window, and so is the way back; a plain figure in the same window keeps the sidebar pinned; one scroll at 1366 × 768, light and dark,
nothing wider than the pane; no pane on a phone; a copy without one of the other tabs (its loader told so, as a public cut is) offers no kind for it; no
uncaught error. The drags are the browser's drag events dispatched in the page (dragstart on the entry, then dragover and drop on the canvas at the
point). Screenshots `things-*.png` go to the run's folder.

What `check-figures.js` proves, in order (it first writes two plain figures A and B and a presentation, makes a new A0 poster in smart layout and a copy of
it on disk as a second poster): My things' Figures lists A and B with a picture each and neither poster nor the presentation, and the pane says a placed
figure follows its file; the search finds A by its name; a click places A: a drawing whose `source` is A's file, made from it (its text and its color, no
picture, script or handler in the drawing, its version mark), with a link token recorded for the poster; its panel says it follows its file, is not edited
here, and offers Open the figure; a drag of B onto Results joins that section in one undo step and takes the section's inner width, its shape kept; A saved
in a second window of the editor redraws the placement at once, with the lasting note; A changed on disk while the poster is closed is drawn anew when the
poster opens, and the note says so; the SVG export holds A's text and color, the PNG and the TIFF have A's color where it sits, the PDF's page fills with
A's color as a vector operation, the PowerPoint file has it as a picture (an SVG with A's color), and Home's thumbnail (`sceneSvg`) draws it; a double-click opens A itself and the poster file on disk holds the placement
(saved first); a made-up figure C that holds the poster is listed but placing it is refused with a word about a loop; B turned into a loop (it now holds the
poster) makes the poster open at once with B drawn as the plain placeholder and the panel saying why; A renamed on disk leaves the last drawing, a note
that it was not found and a plain line in the panel; a copy of the poster made on disk asks before following ("figure “figs-a”" in the line) and keeps its
drawing; "Update from my files" gives it its own token and it follows. The follow-up of 2026-12-05: A renamed in a second window (File, Rename) is
followed at once by the open poster (its `source` the new name, still followed, one undo step, a note, nothing asked); B renamed while the poster is
closed is followed when it opens again; A renamed on disk outside SiliCoDraw: the note says to choose its file, the panel offers "Choose its file…", its
list offers plain figures only and refuses C (a loop) with nothing changed; choosing the renamed file shows it and follows it (a fresh token, one undo
step; a save in another window redraws it); small text inside a placed figure that fills its column gets a Poster check row naming the figure, saying
the column sets its width and offering Open the figure (not Raise all); figure E (print size 600 mm) placed by hand at a third of that gets "Keep its
print size", which makes it 600 mm wide in one undo step; a presentation has My things too (hidden at first, its tab shows it; its icons not tucked), Figures lists plain figures only;
a click places D on the slide (80 % of the slide) and the line offers "Keep its print size" (its own size, as far as the slide allows: 90 %); B2 on
slide 2 follows a save while slide 1 is shown; a rename of D is followed on a slide that is not shown; no uncaught error. Screenshots `figures-*.png`
go to the run's folder.

What `check-boxes.js` proves, in order (it first writes an icon of My icons and a data set opened in the Data workspace (so it
has an analysis), then makes a new A0 poster in smart layout): there is a "+" in every gap between two boxes, at the top of the
first column and at the end of every column, none shows until the pointer comes near it and then that one does; no "+", grip or "x" covers what the
poster shows (the text of a box, an element in it, a free element), with a box selected, at the fitted zoom and zoomed out further; a "+" clicked with the
mouse opens the menu of six kinds, and a text section comes between the two boxes in the order and on the page, in the look of the box above, in one undo
step; one Ctrl+Z gives back exactly the file's poster field and elements, Ctrl+Y adds it again; a "+" reached with the keyboard (Enter, ↓, Enter) adds a
box for a figure, My things shows with its search focused and the box shows it waits, and a click on the plot in My things
puts the linked plot (its token recorded) into that box in one step; after a citation, "+ Add box…" in the Poster panel adds
References at the end of the order, holding the list of what the poster cites, kept by SiliCoDraw (`auto: "refs"`, its `autoSum` the sum of the list it
wrote); sponsors at the top of the first column, a QR code (the editor's QR element) between two boxes, an empty box at the end of a column, each its role
at its place; the empty box goes with Delete without a question and comes back exactly with Ctrl+Z; a box that holds text asks before its "x" removes it,
"Keep it" changes nothing, "Remove" is one step and Ctrl+Z gives the file back exactly; the box holding the live plot is
removed while the data set, its analysis and the record of placements stay byte for byte as they were, and Ctrl+Z brings the plot back still
followed; a box dragged by its grip to a gap shows the drop line there and moves there, one Ctrl+Z gives it back; Alt+↓ and Alt+↑ on
a selected box move it one place each (one step each) and Alt+→ takes it to the next column, the canvas keeping the focus; Ctrl+D on a box copies it with
its text and what it holds (the plot placed again as the same linked plot), as a new
section right after it, one Ctrl+Z takes it away; Duplicate in the right-click menu does the same; Backspace while typing in a box deletes a letter, never
the box; the icon dropped from My things in the gap between two boxes shows the drop line there and gets a new box at that place, one step; a click in My
things puts the thing into the section with the most room (measured from the drawing); in manual layout there is no "+", grip, "x" or "+ Add box…" and
Delete is the editor's own, and back in smart layout every element and section is still there; an older poster file whose section has `sum` (the name
before item 63) opens with it read as `autoSum` and is saved with `autoSum` only; the buttons are drawn in the theme at 1366 × 768, light and dark, and the
page itself does not scroll; no uncaught error. The drags from My things are the browser's drag events dispatched in the page, as in `check-things.js`;
the grip is dragged with the mouse. Screenshots `boxes-*.png` go to the run's folder.

What `check-flow.js` proves, in order (it first writes a data set opened in the Data workspace, then makes a new A0 poster in smart layout): a plot of My things
dropped into the Take-home message box (its sentence centered) lies below the sentence, not over it, in one undo step, and the box is as tall as its flow
(header, text, the things one padding apart, a padding; within 2 px, before the column's last box is stretched); the same with two and with four plots, two
Ctrl+Z take the last two out; a plot dropped into Introduction, References and Contact lies below each box's text; a plot placed with a click in My things
too; with ragged column bottoms the QR code pinned to Contact's bottom corner sits below the plot, not over it; more text typed in place into the Take-home
message box moves its plots down while typing, nothing lies over it, a click away ends it as one undo step and one Ctrl+Z gives back the text and every
position; typing in place in that box with the page zoomed in (2×) and scrolled down to it keeps the field open, one undo step; a text
element placed low in the lowest section joins it as an item, and typing into it in place at 2×, scrolled down past the range the stage has while the layout
measures the page at 1× (`pstAt1`, which clamps the stage's scroll and puts it back at each key), keeps the field open, the typed words land in the item, one
undo step (this step fails with the stage's scroll hush, `stageHush`, taken out: the field closes after the first key); a short text moves the plots up; Manual moves nothing and nothing lies over a text, nor after Ctrl+Z back to Smart; after a reload nothing lies over
a text and opening wrote nothing; `flow-overlap-poster.json` opens with nothing over its texts, no repair row, and opening writes nothing; the same file in
manual layout keeps every element where the file has it; a duplicated Take-home box has nothing over its text; a box for a figure with a sentence typed in
while it waits draws its waiting frame below the sentence and the plot placed into it below the header and the sentence; the Poster check names a placed
plot whose text prints under 24 pt, with the box it is in; a double-click on a box's header types the title in place (the header's colors, the caret where it
was clicked, no "+", grip or "x" while typing), the side panel's header field follows, Enter ends it as one undo step, Ctrl+Z gives it back; F2 on a
selected box types its title with all of it selected and Esc leaves it as it was with no undo step; a click away keeps what was typed; Enter on a selected
box still types its text, a double-click on its text too, a double-click on a placed plot does what it did before, and the poster's main title (a text
element) is typed in place as before; no uncaught error. "Lies over" compares the drawn text and header with each thing's bounds, in page units, with a
tolerance of 1 px. Screenshots `flow-*.png` go to the run's folder.

## Run (with the runner's sandbox, a fresh figures folder)

```sh
rm -rf <scratch>/posters; NOTAB=1 W=1366 H=768 PORT=8940 node shot.js posters tests/tabs/posters/check-posters.js   # "script": {"pass": true, "passed": 26, "of": 26}
rm -rf <scratch>/smart; NOTAB=1 W=1366 H=768 PORT=8941 node shot.js smart tests/tabs/posters/check-smart.js       # "script": {"pass": true, "passed": 29, "of": 29}
rm -rf <scratch>/things; NOTAB=1 W=1366 H=768 PORT=8942 node shot.js things tests/tabs/posters/check-things.js     # "script": {"pass": true, "passed": 20, "of": 20}
rm -rf <scratch>/figures; NOTAB=1 W=1366 H=768 PORT=8946 node shot.js figures tests/tabs/posters/check-figures.js   # "script": {"pass": true, "passed": 25, "of": 25}
rm -rf <scratch>/boxes; NOTAB=1 W=1366 H=768 PORT=8943 node shot.js boxes tests/tabs/posters/check-boxes.js       # "script": {"pass": true, "passed": 21, "of": 21}
rm -rf <scratch>/flow; NOTAB=1 W=1366 H=768 PORT=8945 node shot.js flow tests/tabs/posters/check-flow.js           # "script": {"pass": true, "passed": 25, "of": 25}
node tests/tabs/posters/fill-reference.js figure-editor.html 3000                                                   # {"cases": 3000, "differ": 0}
tabs-check.html?tab=posters in Chromium and in Firefox                                                            # 17 steps (exit 0 = passed)
```
