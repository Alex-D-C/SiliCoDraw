# Checks of the Presentations tab (item 53; first version, 2026-11-30)

A presentation is a figure file with slides; it is edited in the figure editor itself. Everything here is made up (fictional titles and
numbers). The step file writes its own made-up decks, so it needs no fixtures.

| File | What it is |
|---|---|
| `check-presentations.js` | A step file for the checks' runner (`shot.js`; Chromium through Playwright, 1366 × 768, then dark and 390 × 800): it clicks and types through the tab and the editor as a person would, on a fresh, empty figures folder (26 steps, below). |

The tab's own `selfTest` (in `lib/silicodraw/tab-presentations.js`) is what the shared check page `release/tests/tabs-check.html?tab=presentations`
runs in any browser: a file with three slides is a presentation of 3 slides, and one with one slide counts too; a figure without slides is
none, and reading it adds nothing; New presentation's template (the editor's own) has 2 slides at 16 : 9; a card's tooltip counts the slides
with animations and with speaker notes; only the first slide is kept for the card's picture; the wall lists made-up decks of 3 and 1 slides and
not a plain figure or a poster; a file without "slides" in its text is never parsed to be listed; the card's picture is the first slide, with
markup in it kept as text; the card's menu has Present from the beginning, Presenter view, Export… and the reference slide's switch (one line, by the deck's refSlide; item 55). Round slidetmpl added three steps: the ten starting decks in their pinned order with their slide counts; each
reads strictly with nothing to report (16 : 9, a name and one line of notes on every slide, the editor's own elements and built-in icons, no text
under 30 px); a starting deck's card counts its slides and keeps its most telling slide for the picture (pinned per deck).

What `check-presentations.js` proves, in order: the tab's file is not fetched before the tab is opened; the empty wall says what a presentation
is and offers New presentation, and Home lists the tab without "(experimental)" and the tab has no notice (tested, 2026-12-06); New presentation opens the editor's own dialog (name only) and
writes a file with 2 slides at 1600 × 900, opened in the editor; made-up decks of 1, 5 and 40 slides (and the new one) give four cards after the
New card, with "1 slide", "5 slides", "40 slides", "2 slides", and the plain figure is not on the wall; each card draws its deck's first slide
(each slide has a background of its own, so the picture tells which slide was drawn) and its tooltip counts the speaker notes; a click on a
card opens the deck on slide 1; the card's menu lists Open, Present from the beginning, Presenter view, Export…, Turn off the reference slide (item 55), Rename…, Duplicate, Move to
trash; a page that has just loaded is refused full screen without a click (measured, so the next steps follow from it); Present from the
beginning on a card opens the deck with one bar that asks for the browser's click, starts nothing by itself, and its button starts the show on
slide 1, after which the file is byte for byte as it was; Not now closes the bar; Presenter view does the same and its button opens the
presenter view's window; Export… opens the deck with the Export dialog on PowerPoint and all 5 slides, and the .pptx written holds 5 slides;
Present on the card of the deck that is open starts the show at once, with no page change; Rename, Duplicate, Move to trash, In the trash (1)…
and Put back; a crafted deck (500 slides, markup in its texts, slide names and notes, a first slide holding a picture of about 9 MB) is listed
within seconds as "500 slides", its card says the first slide is too large to draw, nothing is made from its markup and nothing runs, and it
opens and edits normally in the editor; with 30 decks, the cards far below the window are drawn only when they come near it; Home's Figures
list leaves decks out (item 81) and, in the Archive, tags them "Presentation" before "N slides" while a figure without slides has neither; the wall at 1366 dark, 390 and 390 dark, and the bar
at 390, fit the width; no uncaught error. Screenshots `presentations-*.png` go to the run's folder.

What a headless test browser cannot show: whether the slideshow really fills a real screen, and how a real pop-up blocker treats the presenter
view's window (the test browser may let pop-ups through; the step reports it rather than judging it).

## The starting decks (`check-decks.js`, round slidetmpl, 2026-12-10)

`check-decks.js` pins the editor's starting decks (`PRES_DECKS` and `deckTemplate` in figure-editor.html): the ten keys, names, slide counts
and suggested file names in their order, and New presentation as the first choice (Blank canvas and Presentation stay first in New figure).
Each deck reads strictly with nothing to report, uses only the editor's own elements and built-in icons, has a name and one line of speaker
notes on every slide, no text under 30 px, points and card text 40 px, slide titles 56 px and the title slide's title 64 px on its 1600 × 900 slides, and no word of one field (a list in the check). In the tab,
Starting decks… comes after New presentation and shows a card per deck (Title and content first) with its most telling slide drawn (pinned per deck); each card makes
its deck through the editor's New presentation dialog (name only), and each deck opens with no warning, every element inside its slide, no
text over other text (`fig.check({slides: true})`) and no text out of its box. Every slide is drawn to PNG (`decks/` in the run's folder,
with a contact sheet per deck). Then: the presenter view shows a deck's notes; the Conference talk exports to PowerPoint (10 slides with
notes) and PDF (10 pages); New figure's Start from and Home's templates list the decks after the basics; the view fits at 390 px and dark.

## Run (with the runner's sandbox, a fresh figures folder)

```sh
rm -rf <scratch>/presentations; NOTAB=1 W=1366 H=768 PORT=8941 node shot.js presentations tests/tabs/presentations/check-presentations.js   # "script": {"pass": true, "passed": 26, "of": 26}
tabs-check.html?tab=presentations in Chromium and in Firefox                                                                               # 19 steps (exit 0 = passed)
rm -rf <scratch>/presentations; NOTAB=1 W=1366 H=768 PORT=8941 node shot.js presentations tests/tabs/presentations/check-decks.js           # "script": {"pass": true, "passed": 45, "of": 45}
```

The steps open a plain figure without slides, `zz-presentations.json`. The runner writes `zz-<key>.json`, so under another key (say `pres`)
the check writes that figure itself before its first step (before 2026-12-10 it did not, and a step on Home waited for a card that was never there).
