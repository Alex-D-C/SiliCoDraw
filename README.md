<h1><picture><source media="(prefers-color-scheme: dark)" srcset="brand/lockup-dark.svg"><img src="brand/lockup.svg" alt="SiliCoDraw" height="64"></picture></h1>

**Draw scientific figures in silico, together with your AI assistant.**

A small, local, open editor for scientific figures: poster figures, graphical abstracts, pathway
diagrams, workflow figures, timelines, plots from your data, posters, slides and teaching material. One HTML file plus a tiny server. Your
figures are plain JSON files in this folder, so an AI coding assistant can draw and revise them with
you, and you can drag things around by hand. Your figures, and everything in them, stay on your computer; the few
requests that are sent outside your computer are listed under [Privacy and network](#privacy-and-network).

About 2,600 icons are built in, and about 13,400 more come from 16 open libraries (Servier Medical Art,
PhyloPic, the IAN Symbol Library, NIH BioArt Source, Reactome, Health Icons, Bioicons, SciDraw and others) that you import with
one click; for those that ask to be credited, SiliCoDraw writes the credit line on the page.

![The SiliCoDraw editor: the Add panel with the icon library on the left, a figure in the middle and the properties of the selected element on the right](docs/editor.jpg)

## See it in action

Short recordings of the program as it is, played a little faster than real time; where the program waited (a file opening, a show starting, 3D drawn on a computer without a graphics card), the loop plays the wait faster or skips it. The files are made up, except the protein in the first two loops: human deoxyhemoglobin from the Protein Data Bank, entry 4HHB (Fermi, Perutz, Shaanan and Fourme, J. Mol. Biol. 175, 159, 1984, [doi:10.1016/0022-2836(84)90472-8](https://doi.org/10.1016/0022-2836(84)90472-8)). With reduced motion turned on in your system, you see the last frame instead.

**A talk with live 3D.** The slide's steps in the Animations sidebar, then the show: the structure loads live and turns, the next click zooms to a heme group, and the clicks after it bring in a label and a plot.

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/demo-slides.png"><img src="docs/demo-slides.webp" width="960" alt="The editor with a slide of human deoxyhemoglobin (PDB 4HHB) and its steps in the Animations sidebar; Present, From the beginning starts the show: the structure, colored by chain with its heme groups as spheres and one helix of chain A in cyan, loads as live 3D and turns; the next click zooms to the heme group of chain A, the next draws an arrow and the label Heme group, chain A, and the last brings in a bar chart of made-up numbers"></picture>

**3D with Live 3D on.** One click turns Live 3D on; a click and a Shift+click pick part of a helix, Label labels it and Color… colors it; a drag turns the structure and the wheel zooms it, with no double-click.

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/demo-live3d.png"><img src="docs/demo-live3d.webp" width="960" alt="Human deoxyhemoglobin (PDB 4HHB) in a figure: a click selects it and the Turn on button of its hint turns Live 3D on; a click and a Shift+click pick residues 61 to 73 of chain B, which show in magenta; Label adds the label B:61–73, Color… names the region Helix in chain B and makes it blue; then a drag turns the structure and the mouse wheel zooms in"></picture>

**From a table to a plot (Data tab, experimental).** Paste a table, see the plot and its statistics, pick a palette and put the plot into the figure. Then exclude a typo by hand, with a reason: the figure follows by itself and keeps the point visible, drawn hollow.

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/demo-data.png"><img src="docs/demo-data.webp" width="960" alt="Home, then the Data tab: a made-up table of leaf area under low, medium and high light is pasted and kept as a data set, and the tab shows a dot plot with means and SD; Paul Tol bright is picked under Colors and Put in places the plot in the figure; Open its data set, All options…, and row 18 (31.5 under high light) is excluded by hand with the reason typo; back in the figure that point stays visible, drawn hollow, high light shows n = 5, and a note says the plot was updated"></picture>

**A poster with a smart layout (Posters tab, experimental).** A new poster from the editor's A0 template, then a plot and a figure dragged in from My things: each lands in a box and the layout fits the page again.

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/demo-poster.png"><img src="docs/demo-poster.webp" width="960" alt="Home, Posters, New poster: the form is set to A0 landscape with four columns and a smart layout, and a title and two authors are typed in; Create poster opens the poster from the editor's template with My things beside it; the dot plot of a made-up leaf-area data set is dragged into Results (continued) and a made-up study-design figure into Methods, the columns fit again, and the loop ends on the whole poster"></picture>

**A figure from the icon library.** Search, drag three icons in, line them up, connect them with arrows that follow them, and label them.

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/demo-icons.png"><img src="docs/demo-icons.webp" width="960" alt="The editor: plant is typed into the icon search, three icons (a plant, a growth chamber, a plant cell) are dragged onto the page, selected, lined up with Middle and connected with Connect, then labeled Seedlings, Treatment A and Imaging"></picture>

## What you can make

<table>
<tr>
<td width="50%"><img src="docs/example-pathway.png" alt="A receptor signaling pathway with activation and inhibition arrows"><br><sub><b>Pathway figures</b> from the icon library and the new arrows: activation, inhibition ⊣, dashed feedback, elbow connectors, labels on arrows.</sub></td>
<td width="50%"><img src="docs/example-gantt.png" alt="A project Gantt chart"><br><sub><b>Gantt charts</b> as one editable element: drag a bar sideways to shift it, up or down to change its row, drag its ends to resize; milestones stay attached.</sub></td>
</tr>
<tr>
<td><img src="docs/example-signalling.png" alt="A ligand drawn from SMILES binding a GPCR in a bendable lipid bilayer, a kinase cascade and a bar chart"><br><sub><b>Signaling at a membrane</b>: the ligand is drawn from its SMILES, the bilayer bends and stretches with draggable points, the receptor and cascade are library icons, the chart is typed values.</sub></td>
<td><img src="docs/example-immunology.png" alt="Adaptive immune response from vaccine antigen to antibodies, with labeled arrows"><br><sub><b>Immunology schematics</b>: immune-cell icons, antigen presentation, cytokine labels on arrows, an inhibition arrow for neutralization, a legend.</sub></td>
</tr>
<tr>
<td><img src="docs/example-chemistry.png" alt="Drug structures laid out from SMILES and a Fischer esterification scheme"><br><sub><b>Chemistry</b>: structures typed as SMILES and laid out automatically, a reaction scheme with a labeled arrow, a periodic-table tile.</sub></td>
<td><img src="docs/example-maths.png" alt="Function plots, a triangle with live angles, a vector, a unit circle and typeset formulas"><br><sub><b>Working mathematics</b>: typed functions are plotted, shapes report their angles and lengths while you drag their corners, formulas are typeset from LaTeX.</sub></td>
</tr>
<tr>
<td><img src="docs/example-data.png" alt="Bar, box, line, scatter and pie charts drawn from typed values"><br><sub><b>Charts from typed values</b>: bars with error bars, box plots from raw numbers, lines, scatter, pie; plus a periodic-table tile and a scale bar.</sub></td>
<td><img src="docs/example-workflow.png" alt="A three-step workflow figure with numbered panels and arrows"><br><sub><b>Workflow figures</b>: numbered panels, library icons and arrows, made from the built-in parts in a few minutes (`examples/workflow.json`).</sub></td>
</tr>
<tr>
<td><img src="docs/example-environmental-microbiology.png" alt="A four-panel graphical abstract on methane in a peat bog: sampling, community, process, finding"><br><sub><b>Graphical abstracts for environmental microbiology</b>: habitats, microbes, element cycles and field methods from the icon library, with a chart from typed values (`examples/environmental-microbiology.json`).</sub></td>
<td><img src="docs/example-one-health.png" alt="A four-panel One Health figure on Nipah virus: fruit bat reservoir, spillover through date palm sap and pigs, disease in brain and lungs, surveillance and care"><br><sub><b>Icons from eight open libraries in one figure</b>: PhyloPic, NIH BioArt, Arcadia, Servier Medical Art, Reactome, Health Icons, Bioicons and OCHA, with the credit line SiliCoDraw wrote at the bottom (`examples/one-health.json`).</sub></td>
</tr>
</table>

![72 of the ~2,600 built-in icons](docs/example-icons.png)

All of these are in `examples/` and open from **File ▾ → New figure → Example: …**, so you can take
them apart.

## Install and start

SiliCoDraw runs on your own computer and opens in your web browser. It is free, and it does not need
an account.

**Official downloads come only from [github.com/Alex-D-C/SiliCoDraw](https://github.com/Alex-D-C/SiliCoDraw). I never send
executables by email or chat; do not run one that claims to be SiliCoDraw.** See [SECURITY.md](SECURITY.md).

### Mac

**The easy way: one line in Terminal (about one minute).**

1. Open **Terminal**: press **⌘ Command + Space**, type `Terminal` and press **Return**.
2. Copy this line, paste it into the Terminal window (**⌘ V**) and press **Return**:

   ```bash
   curl --proto '=https' --proto-redir '=https' -fsSL https://raw.githubusercontent.com/Alex-D-C/SiliCoDraw/main/install.sh | sh
   ```

3. SiliCoDraw is downloaded into a folder called **SiliCoDraw** in your home folder, and the editor
   opens in your browser. That folder is also where your figures are saved.
4. Leave the Terminal window open while you work (you can minimize it). To quit SiliCoDraw, choose
   **File ▾ → Quit SiliCoDraw** in the editor, or close the Terminal window (if macOS asks whether to
   terminate the running process, click **Terminate**).

**Next time**, start it like any app: press **⌘ Command + Space**, type `SiliCoDraw` and press
**Return**. You can also double-click **Start SiliCoDraw.command** in the SiliCoDraw folder.

**If Terminal says that SiliCoDraw needs Python 3**, a window also asks to install the "command line
developer tools". Click **Install**, wait until it says the software was installed (5 to 20 minutes),
then paste the same line into Terminal again. If no such window appears, install Python 3 from
[python.org/downloads](https://www.python.org/downloads/) and paste the line again.

**If a window asks whether Terminal may access a folder**, click **Allow**.

<details>
<summary><b>Plan B for a Mac: download the ZIP instead</b></summary>

1. On this page, click the green **Code** button, then **Download ZIP**. Safari unzips it into a folder
   called **SiliCoDraw-main** in your Downloads folder (otherwise double-click the ZIP file).
2. Open **Terminal** (**⌘ Command + Space**, type `Terminal`, press **Return**).
3. Type `sh` followed by a space. Do not press Return yet.
4. Drag the file **start.sh** from the SiliCoDraw-main folder into the Terminal window, then press
   **Return**. If macOS asks whether Terminal may access your Downloads folder, click **Allow**.
5. SiliCoDraw offers to move its folder out of Downloads into your home folder, where it is safe from
   clean-ups. Press **Return** to accept.

After that, start it with **⌘ Command + Space**, `SiliCoDraw`, **Return**, as above.

Why not just double-click a file in the ZIP? macOS blocks programs from the internet that are not from
the App Store, with a message such as *"Apple could not verify…"* or *"could not be executed because you
do not have appropriate access privileges"*. Starting SiliCoDraw once from Terminal as above removes
that block for this folder. If you already double-clicked and saw such a message, click **Done** or
**OK** (not *Move to Trash*) and continue with step 2.
</details>

### Windows

1. On this page, click the green **Code** button, then **Download ZIP**.
2. Open your Downloads folder, right-click the ZIP file and choose **Extract All…**, then **Extract**.
   SiliCoDraw does not run from inside the ZIP file. You can move the extracted folder to Documents.
3. Open the extracted folder (if it only contains another **SiliCoDraw-main** folder, open that one too)
   and double-click **Start SiliCoDraw.bat**.
4. If Windows shows *"Windows protected your PC"*, click **More info**, then **Run anyway**. Windows
   shows this once for files downloaded from the internet.
5. The editor opens as a tab in your browser as soon as SiliCoDraw is ready. Its server runs in a minimized
   window, **SiliCoDraw server** in the taskbar; leave it running while you work. To quit SiliCoDraw, choose
   **File ▾ → Quit SiliCoDraw** in the editor (it saves first), or close that window.

Python is not needed on Windows: the start file uses Python if it is installed and Windows' own
PowerShell otherwise.

**A Start-menu shortcut with the SiliCoDraw icon:** double-click **Add SiliCoDraw to the Start menu.bat** in the
SiliCoDraw folder (only for you, no administrator rights needed). It asks once whether you also want one on the
Desktop. After that, press the Windows key, type `SiliCoDraw` and press Enter. Double-click the same file again to
update the shortcut or to remove it. If you move the SiliCoDraw folder, start it once from its new place with
**Start SiliCoDraw.bat**: the shortcut then follows it.

If your workplace PC does not let SiliCoDraw start (IT policy), the start file says so: use
[silicodraw.com](https://silicodraw.com) in the browser instead (once opened there, the editor also works offline).

### Linux

The Mac line works on Linux too, or download the folder and run `sh start.sh`. It needs Python 3.7 or
newer (`sudo apt install python3` on Ubuntu). On a desktop, `start.sh` also adds **SiliCoDraw** with its icon
to your applications menu (`~/.local/share/applications/SiliCoDraw.desktop`). File ▾ → Quit SiliCoDraw stops it.

### Good to know

The editor lives at <http://localhost:8770/> while SiliCoDraw runs; bookmark it if you like. That address
opens where you left off: the figure you were working on, or **Home**, the page of all your figures, if that
was showing (see [Managing figures](#managing-figures-active-archived-trash));
`http://localhost:8770/?file=<name>.json` opens one figure directly. It works
in any current browser (Chrome, Edge, Firefox, Safari). On a Mac the shortcuts use ⌘ where this
README says Ctrl and ⌥ Option where it says Alt (Redo is ⌘⇧Z or ⌘Y). Tablets work too: one finger moves, two fingers zoom and pan, tap a text twice
to edit it, press and hold for the menu.

Phones get a layout of their own (in windows under 700 px wide, and on a phone held sideways): the
canvas fills the screen, a toolbar at the bottom holds Add, Layers, Select several, Sketch and Page
(with something selected: Edit, Style, Duplicate, Arrange, Lock, Delete), and the panels open as
sheets. Buttons are finger-sized (40 px), in the Home tabs too. A tap selects, a drag on a selected element moves it, a drag anywhere else pans (a flick goes
on for a moment), two fingers zoom, press and hold for the menu; a stylus works as a finger does, and
draws in Sketch. At a phone's opening zoom a small element simply moves when dragged (zoom in for its
ends and points). Export makes a PNG and **Share…** sends it to Photos, Files or a message; several
figures go into one .zip. A link opened inside an app (LinkedIn, Facebook…) lands in that app's built-in
browser, where exports may not save and figures may not last: the editor says so, and the page is better
opened in Safari or Chrome. **⋯ → Help** lists the gestures; **Appearance → Phone layout** turns it on or off (Off still keeps it
under 560 px wide, where the side panels would leave no canvas; `?phone=1` / `?phone=0` in the address
force it for one visit).

<details>
<summary><b>Something did not work?</b></summary>

| What you see | What to do |
|---|---|
| The page says **Server offline** | The Terminal window (Mac) or the **SiliCoDraw server** window (Windows) was closed. Start SiliCoDraw again; your work was saved. |
| The page says **SiliCoDraw has stopped** | Someone chose File ▾ → Quit SiliCoDraw (in this tab or another one). Close the tab. Starting SiliCoDraw again opens the editor in a new tab. |
| Windows: *"Your IT policy blocks the local SiliCoDraw server"* | The PC only runs approved programs and scripts. Use [silicodraw.com](https://silicodraw.com) instead (in Chrome or Edge it can keep your figures in a folder). |
| Mac: *"Apple could not verify…"*, *"cannot be opened"* or *"could not be executed because you do not have appropriate access privileges"* | Click **Done** or **OK**, then use Plan B above (steps 2 to 4). |
| Mac: *"Operation not permitted"* | Click **Allow** when macOS asks about folder access, or move the SiliCoDraw folder into your home folder and start it again. |
| Mac: Command + Space does not find SiliCoDraw | Start it once with the Terminal line or Plan B; that creates the app. Spotlight can take a minute to find a new app. |
| Mac: *SiliCoDraw cannot find its folder* | The folder was moved or renamed. Start it once from its new place with Plan B steps 2 to 4; that repairs the app. |
| Windows: *"cannot run from inside the ZIP file"* | Extract the ZIP first (step 2), then start SiliCoDraw from the extracted folder. |
| *"Could not start on port 8770"* | Another program uses that port. Restart the computer and start SiliCoDraw again. Or use another port. On a Mac, run `sh ~/SiliCoDraw/start.sh --port 8771` in Terminal. On Windows, open the SiliCoDraw folder, type `powershell -ExecutionPolicy Bypass -File serve.ps1 -port 8771` in the address bar of the folder window and press Enter. Then open <http://localhost:8771/>. |

Still stuck? Open an issue on the [issues page](https://github.com/Alex-D-C/SiliCoDraw/issues) and
say what you did and what you saw.
</details>

## Keeping it up to date

**Please read first: the updater is new and has not been tested by its author yet.** Before you
update, save your work, close SiliCoDraw, and copy your figures (the `.json` files in the SiliCoDraw
folder, and the `assets` folder) to a separate place, such as another folder or a USB stick. After
updating, please report how it went on the [issues page](https://github.com/Alex-D-C/SiliCoDraw/issues),
whether it worked or not. The updater prints a link that fills in the report for you; it leaves out file paths,
your user name and your home folder, so it should hold no personal information (look at it before you send it),
and you need a free GitHub account to send it.

To update, open the SiliCoDraw folder and:

- **Mac**: double-click **Update SiliCoDraw.command** (a Terminal window opens).
- **Windows**: double-click **Update SiliCoDraw.bat**.
- **Linux**: run `sh update.sh`.

The updater first downloads the newest version and checks that the download is complete. It then shows the notice
above, says how many files it will change, add and remove (and names the ones it removes), and changes nothing until
you type **Y** and press Return. Then it:

1. saves a copy of your figures in `updates/figures-backup-<date>.zip` (the `.json` files, `assets/` and
   `archive/`; of the figures folder you chose in the editor, when it is somewhere else, only its figures
   and those in its `archive/`: the pictures in its `assets/` are not in the copy, since they can be large
   or kept online only by a sync app, and the updater says so),
2. replaces only the software files (the editor, servers, launchers, docs and examples), keeping the
   previous version of each in `updates/backup-<date>/` (the newest 5 are kept),
3. removes the program files that an earlier update (or the one-line installer) installed and that are no longer
   part of SiliCoDraw: only files on its list `updates/installed-files.txt`, and only when you did not change them
   since (a changed one stays, and the updater names it); a copy of each goes to `updates/backup-<date>/`, and
   folders left empty go too,
4. keeps the newest 5 copies of your figures in `updates/` and removes older ones,
5. puts every file back as it was if anything goes wrong in the middle (removed files included).

The download comes from GitHub over HTTPS, and the updater checks that it is complete (each file against the
checksum the archive gives it). It is not signed: that it is the real SiliCoDraw rests on the HTTPS connection to GitHub.
A file that a newer version no longer has is removed only when an earlier update (or the one-line installer) installed
it and you did not change it since; with a copy from a ZIP, the first update removes nothing and writes the list.

Your figures, `history/`, `exports/`, `assets/`, `archive/` and `trash/` are never touched. Start
SiliCoDraw again afterwards and reload the browser page. If you cloned the folder with git, use
`git pull` instead: the updater does not run in a git clone, in a folder inside one, or in a folder
that is not a SiliCoDraw folder. It also stops, before changing anything, if your figures folder is
inside one of SiliCoDraw's own folders (such as `notices/`), where the update would overwrite it:
choose another figures folder first (File > Where figures are kept…).

## Quickest start: hand the link to your AI

If you use an AI coding assistant that can run commands (Claude Code, Codex, Cursor or Copilot in
agent mode), paste this and you are done:

> Set up https://github.com/Alex-D-C/SiliCoDraw for me: clone it (or
> download and unzip the ZIP from the Code button), open the folder, read AGENTS.md, start the figure
> editor and open it in my browser.

Chat-only assistants cannot run anything on your computer; download the ZIP yourself and open the
folder in a coding assistant.

## Use it with an AI assistant

Open this folder in **Claude Code**, **Cursor**, **Codex**, **Copilot** or any assistant that reads
`AGENTS.md` / `CLAUDE.md`, and say, for example:

> Start the figure editor and build a graphical abstract of my paper: four steps, portrait format.

> Make a Gantt chart of my thesis plan: seven tasks from November to May, milestones at the end of
> each phase, a contingency strip underneath. Export it 16 cm wide at 300 dpi.

> Address the comments in `abstract.json`.

The assistant reads the figure files, edits them (the open editor updates live; when you are editing at
the same moment, its changes and yours are merged element by element; what it added or changed is
outlined for a moment, and one Ctrl+Z takes it back), replies on your comments, and exports
PNG/PDF/TIFF/SVG/PPTX into `exports/`. Figure files are written one element per line, so the assistant
can read and edit one element at a time; if it ever writes a broken file, the status line says
"File has an error" and the canvas keeps the last good version. `AGENTS.md` tells it everything about the file
format, every element type and the review loop.

## Features

**A library that covers most fields.** About 2,600 flat, recolorable built-in icons in 31 groups (and many more to import, below): cells &
tissues (organelles, cell types, bacteria, viruses, cell processes such as phagocytosis, endocytosis,
differentiation, migration, angiogenesis and metastasis, the cell cycle and spindle), molecules &
genetics (receptors, kinases, DNA replication, repair and transcription factors, CRISPR, RNAi,
vectors, small molecules), aging & hallmarks (plus sarcopenia, osteoporosis, healthspan, senolytics,
reprogramming, parabiosis), immunology & infection (immune cells, antibodies, antigen presentation,
complement, pathogens from coronavirus to helminths, antibiotics and resistance), anatomy (organs and
their functional units: alveoli, nephron, villi, islets, blood–brain barrier, retina, cochlea…),
organisms (from nematode and killifish to naked mole-rat, bat, whale and Arabidopsis), chemistry
(benzene, amino acid, polymer, titration, distillation, electrolysis…), analytical chemistry
(sample preparation, chromatography, mass spectrometry and ion mobility, spectroscopy, sensors, food
matrices and chemometrics), lab equipment, techniques &
assays (western blot, ELISA, qPCR, patch clamp, optogenetics, nanopore, single-cell droplets,
behavioral mazes, organ-on-a-chip, xenografts, cohorts and randomization…), medicine & clinical
(imaging, vaccines, devices, risk factors, informed consent, placebo, case report forms), mind & behavior, statistics & data (volcano, Manhattan,
UMAP, ROC, forest and epidemic curves), AI & computing (transformer attention, GPU, qubit, confusion
matrix…), mathematics, physics (particles, projectile, double slit, fission…), engineering &
materials (graphene, nanotube, lattice, gears, robot arm…), energy & electronics (with circuit symbols such as resistor,
capacitor, diode and transistor), transport &
aerospace, earth & climate (geology, carbon and water cycles, oceans, hurricane, global warming…), astronomy & space (planets, telescopes, moon phases…), ecology &
agriculture, environmental microbiology (microbes and their communities, habitats from soil profile to
hot spring, the nitrogen, sulfur, phosphorus and iron cycles, wastewater treatment, corers, filters,
microcosms, 16S amplicons and metagenomes), society & economics (scientist, doctor, family, poster, peer review, open access,
interview, focus group, supply and demand, inflation…), research & teaching, business & management,
geography & cities, food, sport & nutrition, history & humanities, arts & language, symbols. Every icon has a main and an accent color you
can change. Search all items (about 2,600 built in, over 12,000 with every library imported) by name or keyword (British or American spelling, plurals, common
synonyms and abbreviations such as *cardiac* or *ab*, and small typos all find it), jump to a group with the
chips, collapse groups, star favorites, and the things you used recently stay at the top. Missing something? Ask your assistant to draw it;
an icon is ten lines of SVG and `AGENTS.md` explains the format.

**Elements that do work, not just pictures.**
- **Rich text anywhere**: select part of a text and press the bar (or Ctrl+B / I / U) for **bold**,
  *italic*, underline, strikethrough, superscript and subscript (`x^2`, `Ca^{2+}`, `H_2O`, `CO_{2}`; letters need braces: `x^{n}`) or a
  colored run (`{#d64545|text}`). The same marks work in chips, arrow labels and legends, lone
  significance stars and sample names such as `rep_1` are left alone (type `\*` for a literal star), species names are italicized
  automatically, and every run survives the PowerPoint export as real formatting. With texts selected on the canvas (not typing),
  Ctrl+B / Ctrl+I make the whole texts bold or italic.
- **Symbols and typography**: the **Ω** button on the formatting bar (and beside label fields) types µ, Greek letters, ±, °, ≤,
  arrows and more; or type a LaTeX name and a space (`\alpha `, `\mu `, `\pm `, `\deg `). Icon, chip and arrow labels take a
  second line (Enter in the field), icon labels have their own color, texts and section boxes a line spacing, and the font list
  includes Verdana and Courier (monospace, for sequences). Long gene lists, links and DOIs wrap inside their box.
- **Find and replace** (Ctrl+F, or right-click empty canvas): renames "Drug A" to "Rapamycin" in every text, chip, label,
  chart, legend and Gantt list at once, on every slide of a presentation (match case, whole word), selects every element that
  has a word, and undoes in one step.
- **Formulas**: a LaTeX element with a builder (Greek letters, operators, fractions, roots, matrices,
  ready-made equations, live preview), typeset into real vector paths that export cleanly.
- **Data plots with statistics**: paste cells from Excel, Sheets or LibreOffice, or drop a CSV, TSV, `.xlsx` or Stata
  `.dta` file (its value labels are kept), and get a plot of every value: dots, bars with points, boxes, a scatter with
  its fitted line and band, or a time course, with named error bars (SD, SEM, 95 % CI) and colorblind-safe colors.
  New plots start with text you can read at print size (6 pt ticks, 7 pt axis titles). Pick a test (Welch's or Student's
  t, Mann–Whitney, paired t, Wilcoxon, one-way ANOVA with Tukey, Welch's ANOVA with Games–Howell, Kruskal–Wallis with
  Dunn, Pearson, Spearman; Holm, Bonferroni or Benjamini–Hochberg for several comparisons): the editor suggests one
  from the design of your experiment, never from the values, and the plot gets brackets with exact p or stars, a
  results table and a methods sentence to copy. With a column of subjects (plates, mice), the tests run on their means.
  Where a test is not defined (no spread within the groups, every value the same), it gives no p value and says why.
  **Kaplan–Meier** survival plots take one row per animal (time, 1 = died, 0 = censored) or a count table (day, number
  dead, number censored): steps, censor marks, a 95 % band, the number at risk, median survival with its interval and
  the log-rank test (overall and between pairs, with the corrections), and hazard ratios from a Cox model, which can be
  written above the curves. A chart of typed values (box, line, scatter) can be turned into a data plot with *Convert to
  data plot*.
  **More kinds**: a histogram from a table of bins, a slope chart and a dumbbell plot (two values per item), stacked
  areas, ridgelines (a density curve per group), stacked shares and a mosaic of counts, a forest plot (pooled rows as
  diamonds), diverging bars of Likert answers, a dose–response curve (four-parameter logistic, or Michaelis–Menten),
  traces, a calibration line, a stick spectrum and a heat map. A scatter plot takes reference lines (`x = 1` or `y = 2`,
  with a label) and point labels that never overlap; a line plot takes shaded periods, each line's name at its end, and
  small multiples; a paired plot can join the group means with a thick line; a heat map can cluster its rows and columns,
  with dendrograms. In a line plot, lines after the sixth are dashed, so they stay apart in print. The histogram, slope, dumbbell,
  stacked area, ridgeline, mosaic, forest and Likert kinds, and the new parts (reference lines, point labels, end labels,
  small multiples, shaded periods, clustering, the means line), need this version of SiliCoDraw: older versions do not
  show them.
  **Experimental statistics: not peer-reviewed yet. Do not use them for publications.** (The editor says so wherever it
  shows or copies a result.) Home → **Data** keeps tables as CSV files in `data/`
  beside your figures; a plot keeps its own copy and asks before it takes a changed file. Nothing is uploaded.
- **Charts from typed values**: type values in the side panel and get bars with error bars, box plots
  computed from raw numbers, lines, scatter or a pie.
- **Function plots**: `sin(x)`, `a*exp(-b*x)`, `1/x`… with parameters, auto-ranged axes and gaps at
  poles. **Geometry** whose angles, side lengths and area update as you drag the corners, a
  **vector** with live components, a **unit circle** with sin/cos/tan, a coordinate grid and a number
  line.
- **Network medicine diagrams**: disease modules inside an interaction network, STRING-style.
  Choose how many modules, how many dots each has (with optional gene names), how many dots are not
  associated, how many are shared between modules, and how likely links are inside versus between
  modules; add drugs linked to their targets, with sliders for the number of targets, how spread out they are, and how close they lie to each module (the panel and the statistics show the resulting average distances). Drag single dots (Shift + drag moves a whole module) and
  the links and module areas follow; click two dots to add or remove the link between them. *Scatter randomly* spreads all dots at random so the modules are no longer clustered (the links stay), and *Gather into modules* brings them back, both as a short animation. Show or
  hide links, module areas (a smooth outline or a shape that hugs the dots), names, a legend, and
  module statistics including the network separation s(A,B). Presets are under *Diagrams* in the Add
  panel.
- **Gantt charts**: tasks, phases, milestones and dependencies as short lists; bars are dragged in
  time and across rows, resized at the ends, and milestones can be attached to a bar's start or end.
- **Bendable membranes and filaments**: a lipid bilayer drawn along a curve with draggable points.
  Drag an end to make it longer (lipids are added by themselves), drag a middle point to bend it, add
  points for more bends, or close the loop for a vesicle or a cell outline with a filled inside. The
  same element draws monolayers, bead filaments (actin-like) and tubes (microtubule-like).
- **Chemical structures**: a skeletal-formula editor. Type a SMILES string (`CCCC(=O)O`, `c1ccccc1`,
  caffeine, glucose…) and it is laid out: rings as regular polygons, fused rings, zigzag chains,
  substituents pointing outwards, heteroatoms labeled with their hydrogens, charges, double and
  triple bonds. Then build by hand: click an atom and blue dots show where a bond can go, click one
  to grow a carbon, type a letter to change the element (C N O S P F B I, L = Cl, R = Br), 1/2/3 for
  the bond order, W and D for wedge and hashed bonds, + and − for charges, Del to remove. Drag atoms
  to tidy (they snap to 30° and the bond length). Templates for common molecules are in the panel.
- A periodic-table tile, a microscopy scale bar, a funnel diagram, a Kaplan–Meier-style sketch, a QR
  code, legends, label chips.
- **Editable icons**: right-click an icon → *Convert to editable parts* turns it into plain shapes you
  can recolor, move, resize or delete. Select them and choose *Save as icon…* when you are done:
  you name it, the parts become one light element again, and it joins the Add panel under
  **My icons** (the built-in icon is untouched; ✕ on an item removes it). The same works for a
  **group of icons**: select several (or group them with Ctrl+G or the *Group* button in the side
  panel) and choose *Save as icon…*; the elements stay in the figure as they are. Your icons are kept in
  `assets/my-icons.json`, which updates never touch, and are embedded in the figures that use them. An own icon
  named like an icon the library gets later keeps its drawing (it moves to `lake2` beside the built-in `lake`).
  The icons a figure brings along (one made on another computer, or a pasted copy) stay with that figure: they show,
  export and can be duplicated there, but go into My icons only when you click *Add to My icons* in the side panel
  (one icon, or *Add all* for every such icon of the figure).
- **More icons from open libraries**: *Import more icons* at the top of the Add panel lists 16 icon packs, about
  13,400 icons converted from open repositories: Servier Medical Art (3,193 shaded medical drawings), PhyloPic (3,178
  organism silhouettes), the IAN Symbol Library (2,729 ecology, ocean and environment symbols), NIH BioArt Source (752), Reactome (645), Health Icons (640), Bioicons (454), SciDraw (367),
  WMO weather symbols (355), OCHA humanitarian icons (283), Open Crop Icons (221), electric circuit symbols (204),
  BioDraws (160), Arcadia Science's organisms (144), SBOL Visual glyphs for genetic designs (63) and Expression Atlas
  anatomograms (28). Their licenses and how each wants to be credited are in
  [Third-party icon packs](#third-party-icon-packs). The list has a search (name, subject, license) and chips by field
  (biology, medicine, ecology, earth, engineering, imported). A pack opens with its license and how its makers ask to be
  credited; you tick a box and import it. A **library list** under the search then picks which libraries are shown:
  tick any of them (SiliCoDraw's own icons, My icons, each pack), with *Select all* and *Clear selection*; its button says
  what is shown ("All libraries", one library, or "2 of 3 libraries"). With several libraries shown, the chips are shared categories
  (Cells, Molecules, Anatomy, Medicine, Lab, Microbes, Animals, Plants, Immunology…) that gather the matching groups
  of those libraries, so a yeast is under Microbes whichever library drew it; with one library ticked they are its own groups.
  Search ranks the icons of every library together, with the ten best in a *Most relevant* block (a built-in icon that
  matches as well as a pack's comes first; a closer name still wins); it looks in the libraries ticked. Pack icons carry a small mark and a tooltip with source, creator and license; the small **i** in a tile's corner (also on keyboard focus, the right-click menu's *About this icon…*, or a long press) opens a card with the icon's creators, license and a link to its page in its repository (the same link is in a placed icon's side panel); they are recolorable by
  **Colors in this icon** (one swatch per group of similar colors, largest first; a new color keeps the shading, *One
  color* tints the whole drawing; a drawing its library had in several colors is one icon whose other colors are
  **colorways**, one click each). A figure carries the drawings it uses, so it opens anywhere, also where the pack
  was never imported. Where a license asks for attribution, SiliCoDraw adds a small
  **credit line** to the page when you place such an icon and keeps it up to date (move, edit or delete it; the
  Export dialog reminds you if it is gone, on any slide). With more than three icons that are credited one by one the
  line names only the repository: Page → *Copy full icon credits* gives every creator, DOI and license link as text
  for the legend or the acknowledgments.
  Crediting correctly stays your responsibility, and CC BY-SA can extend to the figure you build: check your
  journal's terms. See "Third-party icon packs" below.

**3D structures.** Drop a structure file (PDB or mmCIF, AlphaFold's files too, also as `.gz`) on the page, or use Add
panel → Molecules → 3D structure, where you can also type a PDB id (`1CRN`), a UniProt accession (`P69905`, an isoform as `Q9BXM7-2`) or an AlphaFold DB id
(`AF-Q9BXM7-2-F1`) and press **Look up** (the file comes from RCSB PDB or the AlphaFold Protein Structure Database; see "Privacy and network"; a looked-up
AlphaFold DB model gets a credit line on the page, CC BY 4.0; for an AlphaFold DB file you dropped, add the credit yourself): it becomes a **3D structure**, a crisp picture of the view you choose. Double-click it
(or press **Turn in 3D**) and it turns in 3D right there: drag to turn, Shift+drag to move, the wheel to zoom, a click names the
atom; Done keeps the view. Looks: cartoon, cartoon and ligands, surface, surface over cartoon, sticks, spheres; colorings:
by chain, AlphaFold confidence (pLDDT, AlphaFold DB's four bands), secondary structure, rainbow, element, hydrophobicity,
B-factor or one color; **parts** paint or hide a chain, a residue range, a residue name or the ligands (`A:45-60 | sticks |
#e11d48`, `HEM | spheres`, `B | hide`); **labels** name residues in 3D ("Tyr 72", at print size), or say your own words
(`A:45 | catalytic Lys`); **regions** give a set of parts a name, a color and a look, and *Add a legend* lists them beside the
structure; saved views; a background or none. Select parts with a click (Ctrl+click adds one, Shift+click the stretch between
two, a double-click a chain), by typing (`A:10-40, B, HEM`, or `within 5 of HEM`), with **Find** (a residue by name or number)
or with **Around: within N Å**; then **Label** or **Color…** them in one step. AlphaFold models come in colored by their
confidence (pLDDT). A structure is never mirrored: Flip leaves it as it is and says why (turn it in 3D instead).
**Live 3D** (Shift+L, the right-click menu, or the switch under a structure; off by default, not on phones) keeps up to three
structures turnable on the canvas while you edit the rest: drag a structure to turn it, drag its edge to move it, and
Alt+wheel zooms it. PNG, TIFF, PDF and SVG exports get the view rendered at the export's own resolution (print
quality: soft shadows and outlines); PowerPoint gets a picture of it. **In the slideshow** a structure is live and plays its
**3D steps** on your clicks (turn, spin, zoom to a part or a region in one smooth move, as close as you choose, go to a saved
view, back to the first view, set in the Animations sidebar; *Show part*,
*Hide part*, *Highlight part* and *End highlight* are left out of the menus for now, and figures that have them still play them); you can also turn it by hand with a drag, and R puts it back. For a step that needs a part, *Pick on the structure* turns it live in place: click a residue, Shift+click a second one for the stretch between, double-click for its chain. Where 3D cannot run (no WebGL, the website offline,
the presenter view) the show uses a still picture of each step, made where 3D runs. In PowerPoint each 3D step becomes a
picture of where it ends, faded in on its click, so the clicks count the same (a spin stays still there). In a slide exported
as a video or GIF the structure turns: one slow turn, or as its spin step turns it.
Over 200,000 atoms a structure is shown in a simple look (no surface, less detail) so it stays fast; `fig.check` and Help say so. The viewer is [Mol\*](https://molstar.org/) (MIT), the one behind RCSB PDB and AlphaFold DB, run sealed
off from your figures with no network (see SECURITY.md). Files up to 100 MB (50 MB on the website; *Allow files over the
size limits* lifts it) and 500,000 atoms. Without WebGL, and offline on the website, a structure stays a still picture.

![A protein structure with three colored regions, residue labels and a legend beside it](docs/feature-3d-regions.png)

**Arrows for pathways.** Arrow, open, inhibitor ⊣, circle and diamond ends at either end, straight,
curved or elbow routing (the automatic elbow bends up to twice, for side-to-side steps and loops back),
solid, dashed or dotted, and a label you can slide along the line, on a backdrop in the page color.
*Reverse direction* (side panel or right-click) turns an arrow round without moving it.
**Connectors**: drag an arrow end onto an element (or select elements and choose *Connect*: a chain,
one to many, or many into one) and the arrow stays attached: it follows when the element is moved,
turned, resized or aligned, elbows re-route, several arrows on one side spread out, and the
PowerPoint export keeps them as connectors glued to the shapes.

**Colors everyone can read.** About 1 in 12 men cannot tell red from green, and many journals ask
for colorblind-safe figures. Page panel → **Preview colors as** shows the canvas as seen with
deuteranopia, protanopia or tritanopia, or in grayscale (only on your screen: never saved or
exported). **Edit palette…** has colorblind-safe presets (Okabe–Ito, Paul Tol's bright, muted and
high-contrast sets, viridis, cividis, grayscale) with a preview of each set per vision type and the
closest pair named; it can recolor the whole figure in one step (undo takes it back) and give chart
series, survival lines and network modules these colors. **Check colors** (and the Export dialog)
lists text with too little contrast against what it sits on and chart colors that look alike for
colorblind readers. On a dark page, charts draw their labels and axes in light gray by themselves.

**Editing that stays out of the way.** Smart alignment guides and snapping, groups, align and
distribute, layers with lock and hide, right-click menu, in-place text editing, text boxes that
re-wrap when resized, a figure-wide color palette (its swatches under every color field) with "replace a color everywhere", templates,
resizable side panels, keyboard shortcuts (`?` shows them), **Copy style** and **Paste style**, **Go to…** (`Ctrl+K`) to
jump anywhere, undo of the last 300 steps, automatic version history,
archive and trash for finished or abandoned figures. A light and a dark theme, four interface styles
and three panel layouts let you make the editor your own.
**Keyboard and screen readers**: F6 moves between the toolbar, the panels and the canvas; on the canvas
Tab selects the next element and the arrow keys move it; dialogs keep the keyboard inside them; screen readers hear what
is selected, toggle states, messages and results; Home's list of sections is one Tab stop (the arrow keys move in it);
fewer animations, set by the system or in Appearance, are respected; the toolbar wraps onto a second row at high browser zoom; the High contrast style is
picked automatically when the system asks for more contrast, and Windows contrast themes leave the figure's
own colors alone.

**Built for the review loop with an AI.** Pin a **comment** on any element (it moves with that
element); the assistant (or a colleague) replies on it, and the Comments list shows when you edited a
comment after the reply. **Sketch mode**: draw a rough idea with a pen, add text notes, press
*Build it with my AI*, and paste the generated request into your assistant, which turns the sketch
into a real figure. A small page API (`window.fig`) lets the assistant read and change the figure
while you watch.

**Export for journals, print and slides.** A vector **PDF** whose text stays text, at the widths it has on
the canvas, with Greek letters and math signs: Arial/Helvetica, Times and Courier are embedded (as subsets of
Liberation Sans, Serif and Mono, which have their widths), so the text can be copied and searched; any other
font is set in the reader's Helvetica, Times or Courier and not embedded (the dialog says so; for a submission system that
requires embedded fonts, use one of those three or tick "rasterize"), with icons, formulas and charts as vector paths and inserted pictures at their own
resolution; a **TIFF** (LZW-compressed or uncompressed, with its dpi) for journals that ask for one;
PNG at any physical width and dpi (tagged so Word and PowerPoint place it at the right size); all
optionally transparent; SVG (it carries the print size in mm); and a PowerPoint slide in which text, shapes, chips, arrows, funnels and
legends stay native editable objects (Google Slides opens the same file, equally editable). **Journal
sizes**: pick Nature, Cell Press, Science, PNAS, PLOS or eLife column widths (or an A0/A1 poster) and
the dialog sets the print width and a suitable resolution (600 dpi for line art, 300 with photos) and
checks the smallest text, the thinnest line and the pictures' print resolution (ppi) at that size.
**Text sizes**: set the print size once in the Page panel and every font size field shows its printed
pt; *Text sizes…* lists all sizes in the figure and raises everything below, say, 6 pt in one step.
**Posters**: File ▾ → New figure has A0 portrait (3 columns) and A0 landscape (4 columns) posters with
the print size already set (title band with authors and affiliations, logo spots, section boxes,
take-home message, references, a contact QR code), plus graphical abstracts in the common shapes
(landscape 2.5 : 1 as Elsevier asks, square as Cell Press, a 3.25 × 1.75 in table-of-contents graphic
as ACS; check your journal's guide). The print size list also has US poster boards (36 × 48, 48 × 36,
44 × 44, 72 × 36 in). When the page has another shape than the poster sheet, the Page panel says how
much of the sheet would stay empty and *Give the page the sheet's shape* fixes it (the Export dialog has the same button for a sheet picked there). With a poster print
size the PowerPoint slide is the printed size, so its font sizes are the printed ones, and new elements
start large enough to read (body text about 28 pt). A **Section box** (Add panel) holds its own
wrapped text with an optional header: widen it with its side handles and the text re-wraps, type more and it grows downward.
**Several figures at once**: tick them in
a list with thumbnails and get one file each, one PDF with a page per figure, or one PowerPoint deck
with a slide per figure. **Only the selection**: with elements selected, the Export dialog (or right-click →
*Export selection…*) exports just them as PNG, PDF, TIFF or SVG, at the width and dpi you choose (also in pixels).
Tick labels use a true minus sign. **Publishing**: each Export dialog has a short note: SiliCoDraw puts no license or
condition on your figure, and its built-in icons need no credit; icons under a share-alike license (CC BY-SA) are
named, with what that means.

## Working in the editor

- **Add** panel: type to search all items, or pick a group with the chips at the top (with icon packs imported:
  the libraries to show in the list under the search, and a category with the chips); click a group title to collapse it; items you used recently and favorites (☆ on an item, or F) stay at the top. Click
  or drag items onto the page, or press ↓ in the search field, walk the results with the arrow keys and
  press Enter (Shift+Enter also moves to the new element's fields).
  Drop or paste image files to insert them. A picture is never stretched: width and height set a frame
  it fills (*Fill the frame*), "part shown" picks what is visible; *Stretch* shows the whole picture at its own
  proportions. TIFF files (from a microscope, or the editor's own TIFF export) are stored as PNG, so they
  show in every browser, PowerPoint and PDF: uncompressed, LZW, PackBits or Deflate, 8/16/32-bit gray, RGB
  or RGBA, the first page of a stack; 16- and 32-bit pictures get their brightness stretched from the
  darkest to the brightest value, as ImageJ shows them. An iPhone HEIC photo is stored as JPEG where the
  browser can open it (Safari); in Chrome or Firefox export it as JPEG first (Photos or Preview).
  **Replace picture…** (right-click, or the side panel) swaps in another image and keeps the old picture's place, size,
  crop, rotation, border and animations, in one undo step.
- **Crop** (side panel, right-click, Shift+X) shows only a part of any element (pictures, icons, charts, shapes, fused
  elements): drag the handles on the frame inward, Enter applies, Esc cancels, **Remove crop** brings everything back; it is in every export,
  and the part cropped away from a picture is cut out of the exported file (see *What exported files carry*).
- **Flip** (side panel, right-click, `Shift+H` / `Shift+V`) mirrors the selection left to right or top to
  bottom as one piece (texts in it stay readable), and **Rotate 90°** turns it a quarter. To rotate freely,
  drag the round ↻ button above a selected element (`Shift`: 15° steps).
- **Copy to other apps**: `Ctrl+Shift+C` (or right-click → *Copy as* → *Copy as picture (PNG)*) copies the selection
  as a crisp picture for Keynote, PowerPoint, Google Slides, Word or Slack; *Copy as SVG* gives
  Illustrator or Inkscape the vector drawing. `Ctrl+C` copies elements for pasting into another figure, also in another
  tab or window of the same browser while one is open (the browser keeps the copy for the session; pasted in another
  browser or after a restart, a picture comes without its file).
  Right-click → *Paste from clipboard* takes a picture or text copied in another app (the browser may
  ask once whether the page may read the clipboard).
- **Multi-panel figures**: start one from *New figure → Multi-panel figure* (or *Page → Multi-panel layout…*): pick the
  journal's width and a grid (2 × 2, 2 × 3, one large panel with two small ones…) and drop plots, pictures or whole
  other figures into the cells. Panels fit their cells, plots keep their text size in pt and their axes line up across
  panels, row heights follow the content (or all equal), a panel may span cells, and the gaps are dragged or typed in
  mm. Drag a panel onto another cell and the others move along (Shift swaps); the letters a, b, c… follow the reading
  order by themselves. The checks say when the figure is taller than the journal allows. Figures arranged by hand:
  select the panels and press *Make a layout from these panels*; or use *Label panels*, *Grid…* and *Re-letter* as before.
- Double-click text (or a section box) to edit it in place; double-click a formula for the builder. Right-click for the
  menu: Cut, Copy, Paste, Duplicate and Delete come first, the rest is grouped in submenus (Copy as, Combine or convert,
  Connect, Panels, Flip and rotate, Order) that the arrow keys open. Right-click the gray area around the page for the
  page's menu, or a row in Layers for that element's menu. `?` opens Help with every shortcut; the field at its top filters
  the rows (zoom, crop, slide…).
- **Copy style** and **Paste style** (right-click, or `Ctrl+Alt+C` and `Ctrl+Alt+V`) copy the fill, outline, corners, font
  and arrow look of one element to the others selected, in one undo step (an icon's own colors are not copied). When a
  selection mixes kinds of elements, *All selected* in the side panel has one color row that sets each element's main color.
- **Go to…** (`Ctrl+K`, ⌘K on a Mac, or Home's menu): type a few letters to jump to a section of Home, a figure, a
  command of the File menu or a setting. Appearance ends with "Settings kept elsewhere", which says where the others are.
- Text boxes: drag the side handles to set the width; the text re-wraps, the font size stays.
- `Ctrl+G` groups, `Ctrl+D` duplicates, `Ctrl+S` saves now (it also saves automatically),
  `Space`+drag pans, `Ctrl`+wheel / pinch zooms (also over the side panels: it zooms the figure, never the whole page),
  `Ctrl+0` sets 100 %, `Shift+1` fits the page. After a reload, or Back and Forward in the browser, the editor comes back
  at the same zoom, place, slide and sidebar tab.
- A figure open in two windows or tabs, or edited by your assistant while you work, stays in one piece:
  changes made elsewhere are merged into yours element by element. Where both changed the same property,
  your window keeps its value (*Details* in the message lists them), and `Ctrl+Z` undoes the merge. A
  window closed before its last change could be merged leaves that change in the version history.
- Drag the edge of either side panel to make it wider or narrower (double-click the edge to reset).
- **Appearance** (the gear button, or **File ▾ → Appearance…**): a light or dark theme (or follow your
  computer), four interface styles (Classic, Soft, Flat, High contrast), five accent colors, three panel
  layouts (standard, swapped, or both panels on the right), larger text, compact spacing, words under
  the toolbar icons, fewer animations, and **Sidebars in windows**: a button on each sidebar that opens it in a
  window of its own, for a second monitor (close that window to bring it back). `Ctrl+\` hides both side panels (focus mode). These settings
  change only the editor and are saved in your browser: figures and exports always look the same.
  The same gear is at the top of Home.
- **File ▾**: new figure (from templates, the examples, or a copy), duplicate, rename, version
  history, export several figures, a .json copy. The archive-box and trash icons next to the figure
  switcher hold the archive (keeps the figure list short) and the trash (restorable; delete permanently
  from the trash).
- **Sketch mode** (pencil button, or File ▾ → New figure → "Sketch my idea first"): draw a rough idea
  with a pen and place text notes, then press **Build it with my AI**.
- **Export**: PNG, PDF or TIFF with print width + dpi (optionally transparent; **Size** offers journal
  columns and poster sheets and warns when text gets too small to print), SVG, or a PowerPoint `.pptx`,
  all written to `exports/`. For a PDF that looks exactly like the canvas in every detail, tick
  *rasterize*: the page is then one high-resolution picture. **File ▾ → Export several figures…** (or
  "Several figures…" in the Export dialog) exports a selection of figures in one go, as one PDF with a
  page per figure, or as one PowerPoint with a slide per figure.
- **Slides**: one figure file can hold a whole presentation. **New presentation** on Home (or *Presentation* in
  **File ▾ → New figure**) starts one in 16 : 9 with a title slide and a content slide. Slides and animations belong to
  presentations: a figure or a poster does not show them. In a figure, **File ▾ → Make a presentation from this figure** turns it into a presentation of one slide (and
  **File ▾ → Turn this presentation back into a figure** turns a presentation of one slide back), and in a presentation
  **File ▾ → Add a slide** adds one; a strip of thumbnails beside the canvas switches between slides, and adds,
  duplicates, renames, deletes and reorders them (drag a thumbnail; PageUp / PageDown switch; on a phone: the
  Slides button). **File ▾ → Add slides from figures…** brings existing figure files in as slides. Each slide has
  a name and speaker notes (Page panel); the page size, background and palette are the file's. Undo covers all
  slides. In the Export dialog choose **All slides** or only the one shown: PowerPoint gets a slide for each (with
  the speaker notes, and slide numbers if you tick them), PDF a page for each, PNG / TIFF / SVG a file per slide; the
  smallest-text and thinnest-line checks then cover every slide. One slide alone gets its number in the file name, so it
  never replaces another slide's export.
- **Presenting**: the **Present** button (`F5`; `Shift+F5` from the slide shown) plays the slides full screen: click, `Space`,
  `→` or the mouse wheel for the next animation step or slide, `←` (or the wheel up) back, a number and `Enter` to jump, `B` / `W` for a black or white
  screen, `Esc` to end (on a touch screen: tap the right or left half, and the bottom edge for the controls). **Presenter view** opens a second window with the current slide, the next one, your speaker notes,
  a timer for the whole show and one for the slide shown, and a clock. **All slides** (`G`) shows every slide as a small
  picture: click one, or type its number and press `Enter`, to go there. With a 3D structure on the slide, **Turn 3D** (`T`)
  lets you turn the audience's structure by hand, and the next turn step goes on from there. **Boards** (Add panel → Shapes & arrows: Whiteboard, Blackboard, Chalkboard, Grid board, Clear board) are areas you
  draw on during the show with the mouse, a pen or a finger, from the projected screen or the presenter view; outside a board a click goes on as
  usual. The show's bar has three colors, a thick line, an eraser, undo, clear, a pen for the whole slide (`Ctrl+P`) and a laser pointer (`Ctrl+L`).
  What you draw stays on the board, in the figure and in every export (PowerPoint gets each stroke as an editable line), until you clear it: this
  is the one change a slideshow makes to the figure, and `Ctrl+Z` after the show takes it back. In the Page panel each slide can have a **transition** (Fade or Push, with direction, duration and
  an optional advance time; they go into the PowerPoint export as PowerPoint's own) and, with **Different background
  color for this slide**, a background of its own.
- **Citations**: **Add citation…** (the quotation-mark button in the top bar, `Shift+C`, or *Citation* in the Add panel) turns a reference from Zotero, EndNote,
  Mendeley or PubMed into a citation on the slide: paste the export (RIS, BibTeX, .enw, XML, CSL JSON, .nbib) or drop
  the file, paste a formatted reference, or type a DOI, PMID or arXiv id and press **Look up**. Pick a style (short for
  slides such as "Carlsson et al., *Nat Med* 2025", author–year, numbered, or the full reference) and it lands at the
  bottom left as ordinary text that follows its reference; the file keeps its references, and **Insert reference
  list…** writes them out, numbered like the citations. Author–year citations that would look the same get letters
  (2020a, 2020b), in the text and in the list. A citation copied into another figure brings its reference along.
- **Animations**: in a presentation, the **Animations** button in the top bar (`Shift+A`) opens a sidebar with everything for them.
  Select an element or a group and pick an effect: entrances and exits (Appear, Fade, Fly, Float, Split, Wipe,
  Shape, Wheel) and motion paths (a line, a smooth curve whose points you drag or draw on the canvas, or **Back to
  original position**, a straight line from where the element's earlier path left it back to its place), each
  starting on click, with or after the one before, with a duration and delay. Copied, pasted and duplicated elements
  keep their animations. The animation pane lists the
  slide's animations in the order they play, with a timing bar each: click a row to select its element, drag rows
  to reorder, `Del` removes them (not the element). **Play slide** shows them on the canvas (`Esc` stops). In a narrow
  window the sidebar lies over the properties panel (**Show properties** closes it). In a figure without slides the first animation
  makes it a file with one slide. The PowerPoint export carries them as PowerPoint's own animations, editable there. Google Slides,
  opening that file, keeps Appear, Fade and Fly; it replaces other effects (usually with a fade) or leaves them
  out, and has no motion paths.
- New figures start with a small gray "Made with SiliCoDraw.com" line in the bottom-left corner. It is an
  ordinary text element: move it, edit it, or delete it.

## Home tabs

Home has more sections, one per tab, between Figures and the line above Archive, Trash and Templates.
**Most of these tabs are experimental**: each says "Experimental." at its top, and Home's list puts "(experimental)"
before its name. I am making them available early to hear what needs to be improved and what you would like added:
please tell me at https://github.com/Alex-D-C/SiliCoDraw/issues. Do not rely on them for real work yet, and keep your own
copy of anything you make with them. A tab that is not released yet is very experimental and untested, and says so at its
top. Icon studio is no longer marked experimental. Presentations has no such mark either.

- **Data workspace**: Home → Data opens it on your list of data sets (one entry, Data); open a data set and work on it there (exclusions, computed columns, groups, plots).
  It also makes blank recording sheets to fill in at the bench (see below).
- **References**: one library of the references you import into SiliCoDraw; *Cite in…* cites one in the open figure, and the
  citations follow the library when an entry changes.
- **Icon studio**: draw your own icons (or start from any icon, or trace a picture), save them to My icons, or export one as
  an SVG or PNG file to use anywhere. After a save, *Save over* is the main button, and Enter saves.
- **Posters**: the posters in your figures folder, each drawn at its true size, and a new poster from a size, columns, title and authors, or from a
  PowerPoint poster template (.pptx or .potx: a one-slide template becomes a smart poster that keeps its page, colors,
  unequal columns, header look, logos and placeholder text; a report says what became what before the poster is made).
  A poster is an ordinary figure: its Page panel gathers the print checks in one list. A **smart layout** fits and stretches
  the boxes to their content; boxes can be added, removed, moved and duplicated; a **My things** pane beside the poster lists
  your plots, the poster's reference list, My icons and your other figures to drop in. A placed figure is live: it shows
  its own file and follows it each time that file changes, also when it is changed outside SiliCoDraw (on a poster or a
  slide; double-click it to open the figure, which then shows "Opened from <poster>" with a Back button; it is not edited in
  the poster). Double-click a box's header to edit it in place. *Give the page the sheet's shape* keeps the title strip at
  the top, and a new print size no longer moves the sections.
- **Presentations**: the presentations in your figures folder (every figure with slides), each shown by its first slide, and a new one with a
  title slide and a content slide. Each card can open the deck, start the slideshow or the presenter view (with its timers
  and All slides), and export it to PowerPoint.

<table>
<tr>
<td width="50%"><img src="docs/tab-data.png" alt="The Data tab with a data set open: a box plot of plant height for four fertilizers and the test that fits it"><br><sub><b>Data</b>: a data set read, plotted and tested, with the reasons in plain words.</sub></td>
<td width="50%"><img src="docs/tab-posters.png" alt="A smart-layout poster open in the editor, with a figure and a box plot placed from their files and the Poster panel listing its sections"><br><sub><b>Posters</b>: a smart layout that fits the boxes, your figures and plots placed from their files, or a poster from a PowerPoint template.</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/tab-presentations.png" alt="The Presentations tab with a card for each slide deck, shown by its first slide"><br><sub><b>Presentations</b>: every file with slides, ready to open, present or export.</sub></td>
<td width="50%"><img src="docs/tab-references.png" alt="The References tab with a library of references and the button that cites one"><br><sub><b>References</b>: one library to cite from in any figure, poster or slide.</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/tab-iconstudio.png" alt="Icon studio with an icon being drawn and its colors at the side"><br><sub><b>Icon studio</b>: draw an icon, save it to My icons, or export it as SVG or PNG.</sub></td>
</tr>
</table>

What else the Data workspace does (experimental):

- **Recording sheets…** (on the list of data sets) makes blank sheets to fill in at the bench, in ten layouts: groups, before
  and after, time course, survival, counts, two measurements, a well plate, replicates, dose–response and a standard curve.
  Each comes as CSV, `.xlsx` or a printable PDF, and a filled-in copy is read back with no questions. *Edit the sheet
  first…* opens a sheet as a figure. A **blinded** sheet has codes in place of the groups and a separate key; *Unblind with
  the key…* writes a new data set and logs the key's fingerprint, and the blinded data set stays as it was.
- **More analyses**: PCA and PLS-DA, ROC curves with the AUC and its interval (and two scores compared), a confusion matrix,
  quality-control charts with Westgard rules, volcano plots, and clustered heat maps with dendrograms.
- **Panels for many fields**: omics (differential-expression tables from DESeq2, limma, edgeR or Seurat get volcano, MA and
  p-value histogram plots; count matrices are drawn as log2); ecology (diversity, rarefaction and accumulation curves,
  ordination, PERMANOVA); epidemiology and trials (rates, a Table 1, odds ratios, field-trial block designs, a forest plot with
  a meta-analysis); psychology (repeated-measures and mixed ANOVA, effect-size intervals, rater agreement (ICC), item
  analysis, subscales with reverse-scored items); survival (Cox hazard ratios, event words such as died or censored, days
  counted from dates, and a count table of deaths and censored per day); surveys (Likert diverging bars, weights, export
  headers of two or three rows, check-all-that-apply questions also written "Question - Option", items marked (R), codes such as
  98 and 99 set apart on a named rating, weighted counts with their margins, scale scores); economics (index and year-on-year views, wide
  statistics-office tables saved as long ones, real terms, CAGR, panel data with fixed effects and
  difference-in-differences); lab assays (enzyme kinetics, a weighted fit with error bars, qPCR ΔΔCt, flow cytometry gates,
  unknowns read off a standard curve, replicates in columns such as rep1, rep2, also in two
  or more groups, saved as a long copy); counts (phi, residuals, Cochran's rule, a mosaic plot, ordered categories with a
  trend test); and climate and seasons (dates in many formats, base periods, anomalies, seasons, trend tests).
  A stacked area is suggested only for parts that add up: not for rates, percents, prices or levels, columns in different
  units, or a column blank at some times; the list of plots not suggested says why, and one picked by hand is drawn with that
  reason beside it. A Total row that is the sum of the other rows is said, and left out with one click.
- **Reading files**: a Stata `.dta` file opens with its value labels, which are kept beside the CSV as
  `data/<name>.labels.json`; an SPSS `.sav` file gets a plain message. A "What was read" report says what the reader did with
  European numbers, mixed encodings, every sheet of a workbook, merged headers, an unclosed quote or a cut-off `.zip`.
  50,000 rows open in a few seconds (about 1.5 s on a fast PC). A placed plot's n row uses the word of the id column ("18 participants").

Experimental statistics: not peer-reviewed yet. Do not use them for publications. The statistics in the Data workspace
are the editor's own experimental version, as everywhere else in SiliCoDraw. The Data workspace reads how a data set is built: which column
is the participant, animal or sample that repeats, the group, the time and the measured value. It says so in one
sentence ("12 weekly measurements of 120 participants in 2 groups"), and you can change each part. Then n counts the
participants, not the rows; for measurements over time it asks which summary per participant to test (the mean, the
slope, the last value or the change), and it suggests the plots that fit, such as a time course with one line per
participant. Tests that count every row as independent stay available under "Other tests", with a warning, because
those rows are not independent and such a test can show a difference that is not there.

Analytical data (experimental): a table read as a trace (a chromatogram or a spectrum) is drawn as lines, with peak
labels, markers and processing steps (crop, normalize, moving average, Savitzky-Golay). Any two measurements can be used
as a calibration curve, with LOD and LOQ by ICH Q2(R2) as estimates to be confirmed by experiment. A column named m/z is
read as a mass spectrum (sticks, or a mirror plot of two spectra), and a table with numbers as column headers is read as
a matrix and drawn as a heat map (viridis, cividis or gray).

What a tab places in a figure stays linked to its file and is brought up to date when the figure opens, with Undo.
A figure that someone else made is never updated from your files without asking you first.

The tabs keep their files in your figures folder, beside your figures (each tab in a folder of its own, and some
files in `data/` and `assets/`). Like your figures, these never leave your computer, the updater never
touches them, and Save all figures carries them. On silicodraw.com the tabs of this release show too: there their files
stay in your browser (or in the folder you linked in Where figures are kept…) and are never sent to the website.

## Managing figures: active, archived, trash

![Home: a card with a small picture for each figure, the search box and the notice board above them](docs/home.png)

**Home** shows all your figures with a small picture of each: the house button (or the logo) at the top
left, **File ▾ → Home**, or Ctrl+O. SiliCoDraw starts where you left off, on Home or in your last figure
(Appearance → **At start** can make it always one of the two). Click a figure to open it. **New figure**,
**New presentation** and **Import…** (.json figures, a folder of figures or a .zip; dropping them on Home does the same) are at the top. To tidy up, tick several (or Ctrl / Shift + click, Ctrl+A)
and choose **Archive**, **Move to trash**, **Duplicate** or **Export…** in the bar that appears; the
**Archive** and **Trash** sections make figures active again, restore them or delete them for good, and
**Templates** begins a new figure from a poster, a graphical abstract, an example or a schematic (its Analytical
chemistry group has GC-IMS, LC-MS/MS, data fusion and non-targeted screening), one of 10 starting decks for a talk, or one of 32
figure templates by field (study design, social science, computing, physical sciences, earth, medicine, life sciences, teaching), each at a journal's column width. A search box, sorting by date or name and a list view
help with many figures; **⋯** on a card (or a right-click) has Open in a new tab, Rename… and the rest.
Figures you ticked stay ticked while you search for more (the bar then says how many are not shown); the search treats spaces like - and _ and finds several words in any order, so “poster 2025” finds lab-poster-final-2025. The message after Archive, Move to trash, Restore or Make active has **Undo** (or Ctrl+Z), and Duplicate selects the copies.
A notice board in the bar shows a tip or something new every few seconds, always in full (click it to try the feature; **What’s new** lists the latest update, every tip, and the earlier updates under their release; **✕** folds it into a **Tips** button).
Delete moves the card with the focus to the trash; the figure you have open asks first.
Esc goes back to the figure you were on. `Ctrl+K` (**Go to…**) jumps to any section or figure, the browser tab names the
section shown, and Back returns to the section you came from.

Every figure is one `.json` file. The editor sorts them into three places:

| Where | What it means | How to get there |
|---|---|---|
| **Active** (the folder itself) | figures you are working on; these appear in the figure switcher in the toolbar | **File ▾ → New figure**, or bring one back from the archive or trash |
| **Archived** (`archive/`) | finished figures you want to keep but not see every day | the **archive-box icon** next to the figure switcher: *Archive “…”* at the bottom moves the open figure there; clicking an archived figure opens it (it becomes active again) |
| **Trash** (`trash/`) | figures you no longer want; still restorable | the **trash icon**: *Move “…” to trash* at the bottom; each trashed figure has **Restore** and **✕** (delete permanently) |

Nothing is deleted directly: a figure first goes to the trash, and only **✕** in the trash (or *Empty
trash*) removes it for good, together with its version history, after a confirmation. The pictures and videos in
`assets/` that no other figure uses (checked against every other figure, the archive, the trash, their version history
and My icons; when in doubt a file stays) and its exports in `exports/` (the files named after it) go with it: the
question says how many and how large, and lists the names on request. Everything is a
plain file move, so you can also do it in your file manager while the editor is closed.

**A figure file from someone else:** **File ▾ → Load from a .json file…**, or drop the `.json` on the
canvas. It opens as a new figure under its own name (`pathway.json` becomes "pathway", or "pathway-2"
when that name is taken), or, if you choose, replaces the open figure (Ctrl+Z brings that one back).
Several `.json` files, a folder or a `.zip` dropped on the canvas all come in beside the figures you have
(see [Moving all your figures to another device by hand](#moving-all-your-figures-to-another-device-by-hand)).
A copy of an example (`name-example.json`, as the website's example links make) has **File ▾ → Start the
example over…** to get the original back.

**A damaged figure file** that this browser has no good copy of gets a plain reason and a choice: **Save over it** (the old
text is kept in its version history), **Move to trash** (while nothing was made yet), or **Show its text**. A file written by a newer SiliCoDraw is never written over: *Save a copy…* is
offered instead. When a Home tab saves over a file that another window changed meanwhile, or one it cannot read, the
other version goes to the trash, with *Put it back as a copy*.

## Keeping figures in Dropbox, OneDrive, Google Drive, iCloud Drive or Box

**File ▾ → Where figures are kept…** chooses the place. Figures are plain `.json` files in every case, and the
same folder layout (`archive/`, `trash/`, `history/`, `assets/`) is used everywhere.

| Where you work | What you can do | Services |
|---|---|---|
| **Run from your computer** (`serve.py` / `serve.ps1`) | Pick a folder that the service's app keeps in sync. Figures, their history and exports live there; the program stays where it is. SiliCoDraw asks you to confirm the new folder in a small window of its own, which no web page can answer for | all of them, or any other folder |
| **Website, Chrome or Edge on a computer** | Link a folder that the service's app keeps in sync: every change is saved there. The browser asks for permission again when it restarts | all of them, or any other folder |
| **Website, any browser, phones too** | Sign in to the service, and every change is saved in a folder of SiliCoDraw's own there (when the site offers that service) | Dropbox, Google Drive, OneDrive |
| **Anywhere, by hand** | **Save all figures to a folder…** and **Open a folder of figures…** move every figure at once (see below); **Save a copy (.json)…** and **Load from a .json file…** move one. On a phone they open the share sheet and the Files app | whichever services' apps you have, iCloud Drive and Box too |

iCloud Drive and Box have no sign-in a browser can use on its own, so they work through their app's folder or by hand.
Figures go directly between your browser or computer and the service: SiliCoDraw has no server in between, and the
sign-in reaches only SiliCoDraw's own folder there, not the rest of your account. You can start from a folder with
`python3 serve.py --data <folder>` (Windows: `serve.ps1 -data <folder>`) for one run, without changing the choice.

### Moving all your figures to another device by hand

**File ▾ → Save all figures to a folder…** saves every figure as its own `.json` file, laid out like SiliCoDraw's own
folder: archived figures in `archive/`, your own icons and the pictures the figures use in `assets/`. The trash is left out.
**File ▾ → Open a folder of figures…** brings such a folder in on any device: the website on a phone or a computer, or
a copy run from your computer. A figure already there unchanged is skipped, and a different figure with the same name
comes in beside it as `name-restored.json`, so nothing is replaced.

| Where you are | Save all figures to a folder… | Open a folder of figures… |
|---|---|---|
| Chrome or Edge on a computer | into any folder you choose (a file already there that differs is replaced only if you say so), or one `.zip` | a folder, `.json` files or a `.zip` |
| Firefox or Safari on a computer | one `.zip`; unpacked, it is the folder (Safari unpacks it by itself) | a folder, `.json` files or a `.zip` |
| iPhone, iPad, Android | **Share the .json files…** → Save to Files puts them in a folder you pick (iCloud Drive, Google Drive, Dropbox…), or one `.zip` with everything | `.json` files (in Files, **Select** picks several) or a `.zip` |

Dropping a folder, a `.zip` or several `.json` files on the canvas does the same as Open a folder of figures….

Two people, or two devices, working on one figure at the same moment: sync services keep their own conflict
copies, and the editor merges what it sees change while it is open. Sync apps can take a moment to bring a change over,
so give it time before opening the figure on another device.

If the folder or service cannot be reached (a drive unplugged, a sync app stopped, no internet, a sign-in run out), the status
line says **Not saved**, your changes wait in the browser, and nothing is written anywhere else; saving goes on by itself when it is
back. A sign-in to Google Drive lasts an hour and one to OneDrive a day; after that the status line asks for one click.

## Files

```
figure-editor.html   the editor
serve.py / serve.ps1 the server (same API; PowerShell one needs no Python on Windows)
update.py / update.ps1   the updater (see "Keeping it up to date")
install.sh           the one-line installer for macOS and Linux
Start SiliCoDraw.bat / .command, start.sh, Update SiliCoDraw.bat / .command, update.sh   launchers
updates/             figure backups (the newest 5), previous software versions and the list of installed program files, made by the updater
figure.json, *.json  your figures (one file each)
examples/            example figures: signalling, immunology, chemistry, pathway, gantt, maths, data, icons, icon-library, workflow, environmental-microbiology, one-health
docs/                the pictures in this README
brand/               the app icon: SVG, PNG sizes, icon.ico (Windows), SiliCoDraw.icns (macOS), lockup, social preview
lib/                 MathJax (formulas), qrcode-generator (QR codes), PptxGenJS (PowerPoint), gifenc (GIF), Mol* (3D structures), so they work offline; the Liberation fonts the PDF export embeds
Add SiliCoDraw to the Start menu.bat, shortcut.ps1   Windows: the Start-menu (and Desktop) shortcut
SECURITY.md          how to report a security problem, and where official downloads come from
icon-expansions/     16 icon packs from open repositories (about 13,400 icons: servier, phylopic, ian, nih-bioart, reactome, healthicons, bioicons, scidraw, wmo-weather, ocha, opencrop, electric, biodraws, arcadia, sbol, anatomogram), each under its own license (LICENSE.txt and ATTRIBUTION.md per pack)
tests/               automatic tests (server, installer, and the editor in a headless browser; see tests/README.md)
history/             automatic snapshots      exports/   PNG, PDF, TIFF, SVG, PPTX      assets/   inserted images, videos and 3D structure files + my-icons.json (your own icons) + icon-packs.json (the packs you imported)
data/                your data sets (Home → Data), as CSV files
lab/ and others      the files of the Home tabs (experimental), each tab in a folder of its own
```

## Privacy and network

The server listens on `localhost` only. `python3 serve.py --host 0.0.0.0` makes it reachable from
other devices on your network (e.g. a tablet) — there is no password, so do that only on a network
you trust. Writes (saving figures, exports, file operations, Quit) are accepted only from the editor itself
(the exact address `http://localhost:8770`, or `http://127.0.0.1:8770` and `http://[::1]:8770`, this port) and from tools that send no browser
origin (scripts, curl, AI assistants); a web page on another site, or on another port of your computer (a dev
server, another app's local page), cannot make your browser write into the figure folder, because the server
refuses those requests. Those tools must be on your computer: with `--host`, a tool on another device of your
network can read your figures but is refused when it tries to change, delete or stop anything. The editor
opened on such a device works in full, so anyone on that network can still read your figures, and change or
delete them through the editor (the server says so when it starts). Another device gets only the names of the figures
folder and the program folder from the server, never their whole paths or your sync folders. With `--host` the server
also keeps `localhost` for itself: it does not start when another program already holds that port at `127.0.0.1` or
`[::1]`.

Pages of other sites, and other local pages, cannot read anything from the server, not even as a picture. A picture or
export that another page shows straight from SiliCoDraw (an `<img>` pointing at `http://localhost:8770/exports/figure.png`
in a lab wiki, a Jupyter notebook on `localhost:8888`, a Markdown preview) is refused, so copy the exported file there
instead. Only the editor itself opens from such a link. A page can still tell that some program answers on the port,
but not which one or what it holds. The 3D viewer's sealed frame (see SECURITY.md) reads its files from an address with a
secret part made for your user account on this computer (from its private server id, the same in every SiliCoDraw folder of
yours; deleting that file gives a new one), which only the editor's own page learns; at every other address they are refused
like everything else, so the viewer gives other sites no way to tell that SiliCoDraw runs. The 3D viewer makes no network
request at all.

On a computer that several people use with their own accounts, another account can reach a running SiliCoDraw
on `localhost` too: there is no password. Quit SiliCoDraw when you leave such a computer.

**Look up** is the one place where the editor asks a web service about your content, and only when you press it. In
Add citation…, the DOI, PMID or arXiv id you typed goes to Crossref, DataCite, PubMed or arXiv. When you add a 3D
structure, a PDB id goes to RCSB PDB (`files.rcsb.org`, which sends the entry's mmCIF file), and a UniProt accession (or an AlphaFold DB id, as
its accession) to the AlphaFold Protein Structure Database (`alphafold.ebi.ac.uk`, whose answer names its model's file; the editor then fetches
that file, only from that site). Nothing of your figure goes with it, no cookie and no page address, but your browser names
the site the request comes from, as it does for every such request (`localhost:8770` for the desktop editor,
`silicodraw.com` on the website), with your IP address and the browser's name. A looked-up file is kept beside the figure
like one you dropped, with where it came from (the service, the id, the version and the date) in the structure's source
line. An AlphaFold DB model is under CC BY 4.0, and a looked-up one gets a credit line on the page (a file you dropped does not:
credit it yourself); a PDB entry is CC0 and needs none, but
please cite the paper that describes the structure.

Two more requests can happen without a click. If the editor's own copy of a library in `lib/` is missing or damaged,
it loads the same version from jsDelivr or cdnjs the first time it needs it (a formula, a QR code, a PowerPoint
export); those sites see your IP address and that a SiliCoDraw page asked, nothing of your figure. On the website
([silicodraw.com](https://silicodraw.com)), the open editor asks the site about once an hour, and when the connection
comes back, whether there is a new version. Links to other sites and these requests carry no `Referer`.

**What exported files carry.** A 3D structure's exports hold a picture of its view, never its structure file, which stays
as it came (a PDB or mmCIF header can name authors and dates) and goes only into your own backups (Save all figures, the
.zip). A data plot's exports (SVG, PDF, PNG, TIFF, PowerPoint) hold only what is drawn, never its table or the columns it does not show; but every point drawn is a value, which anyone can read back from its position. The figure file itself holds the plot's whole table (as do copies of the plot, Save all figures and the backup .zip). Pictures lose what cameras and programs write beside the pixels when you insert them,
when you bring them in with Import (a .zip or a folder), and again when you export. A JPEG keeps only its image, its color
profile and its orientation: no Exif (GPS position, camera, owner, date, the camera's own thumbnail), no XMP, IPTC, C2PA
Content Credentials or comments, nothing after the picture's end. A PNG keeps only the parts that draw it (pixels,
palette, transparency, color and gamma, resolution, animation), so text, time, Exif and Content Credentials go. A WebP
keeps only its image, transparency, animation and color profile. The pixels stay the same bytes; a JPEG, PNG or WebP
whose structure SiliCoDraw cannot take apart is drawn once and saved again instead (a JPEG at 95 % quality, the others
as PNG). TIFF, HEIC, BMP and AVIF are redrawn as PNG or JPEG when you insert them. An SVG picture loses its comments,
its `<metadata>`, what Inkscape and similar programs add (the file name it was exported to, which holds a whole path,
the document name, layer names) and anything that would load from elsewhere; an SVG that repeats its shapes too many
times to draw safely is refused. A GIF keeps only its frames, colors, timing, loop setting and color profile: comments,
text blocks, XMP and other programs' blocks go, and so does anything after its end. An animated picture (GIF, animated
PNG or WebP) that SiliCoDraw cannot take apart is refused, never kept as it came. A video (MP4 or WebM) loses the
place a phone filmed it, the camera, the program and other notes (an MP4's `udta`, `meta`, XMP and `©` boxes; a WebM's
tags, attachments and title) when you insert or import it, in Save all figures and in a PowerPoint export; the frames stay the
same bytes, and a video SiliCoDraw cannot take apart is refused (in PowerPoint it then goes in as its poster picture). Still
exports show a video's poster frame, never the video; a PowerPoint file holds the video itself. A slide exported as a video
(Export → Video (MP4)) holds only its frames: no date, no name, no place, no program notes (a WebM names SiliCoDraw as the
program that wrote it, as the format asks); one exported as an animated GIF holds its frames, its colors, its timing and the
loop setting, nothing else. Drawings in a figure (fused elements,
your own icons, formulas) never name an address on the internet, so an exported SVG fetches nothing when it is opened. PNG and TIFF exports hold only the
picture and its print resolution. A PDF has the figure's file name as its title. A PowerPoint file has your speaker notes.
An SVG names each element by its id in the figure: new elements get random ids, which hold no time (ids made by older versions held the time and keep it). The part of a picture you cropped away (Crop, or a
picture that fills a narrower frame) is not in SVG, vector PDF, *Copy as SVG* or PowerPoint exports: the picture is cut
to what is seen, at its own pixels, and saved as PNG (a JPEG is not compressed again, so the file can grow). Not cut: an SVG
drawing inserted as a picture, and in PowerPoint an animated picture or a video (they keep PowerPoint's own crop over the
whole picture; still exports show their still or poster frame, which is cut). For PowerPoint, Export → *Cut pictures to
their crop* (on by default) can be turned off to keep the whole picture, so the crop can still be changed in PowerPoint.
The figure file itself keeps everything, comments, hidden elements, whole pictures (so a crop can be changed later) and your
pictures' original file names included. `Ctrl+C` puts the copied elements on the system clipboard as tagged text, with
the links to their pictures in `assets/` (which hold the pictures' file names, after a random prefix, never the time they were
inserted; a name that holds a date, as a camera's does, becomes just "picture"), so a paste in another browser or after a
restart brings them whole; this browser keeps its own copy for the session only (the open SiliCoDraw tabs and windows).
On the website the page's address names the open figure after a `#` (`editor.html#file=<name>`), a part browsers never
send, so the name stays out of the web host's records (an older `?file=` link is turned into that form when it opens; its
one request has carried the name).

## Status and contributing

Early but used daily by its author for real poster and thesis work; expect rough edges. It was built
together with an AI coding assistant, and that is also the intended way to extend it: open the folder
in your assistant and ask for the element or feature you need (`AGENTS.md` explains the structure).
Bug reports, new icons and example figures are welcome as issues or pull requests. Before sending a
change to the editor, run the browser tests (`sh tests/browser.sh`, or `tests\browser.ps1` on Windows;
add `--browser firefox` / `-Browser firefox` for Firefox, `--browser safari` on a Mac; see `tests/README.md`);
they also run on GitHub for every push, in Chrome, Edge, Firefox and Safari.

## Acknowledgements

All code, the built-in icons and the example figures in this repository were written for it. Two folders
hold other people's work: `icon-expansions/` (see "Third-party icon packs" below) and `lib/`, unchanged
copies of five libraries and one font family, each with its license in its folder, so these features work without internet:
[MathJax](https://www.mathjax.org/) 3.2.2 (Apache 2.0) in `lib/mathjax/`, which typesets formulas,
[qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 (MIT, Kazuhiko Arase) in
`lib/qrcode-generator/` for QR codes, and [PptxGenJS](https://github.com/gitbrent/PptxGenJS) 3.12.0
(MIT, Brent Ely; it includes JSZip, used under its MIT option, pako and four small MIT helpers, listed in
`lib/pptxgenjs/THIRD-PARTY-NOTICES.txt`) in `lib/pptxgenjs/` for the
PowerPoint export, and [gifenc](https://github.com/mattdesl/gifenc) 1.0.3 (MIT, Matt DesLauriers) in `lib/gifenc/`
for the animated GIF export, and [Mol\*](https://molstar.org/) 5.13.1 (MIT, Mol\* contributors; it bundles React and
Immutable, MIT, and other MIT, BSD 3-Clause, 0BSD and Apache-2.0 code, listed in `lib/molstar/README.txt`) in `lib/molstar/`, the 3D viewer, and the [Liberation](https://github.com/liberationfonts/liberation-fonts) fonts 2.1.5 (SIL Open Font
License 1.1, Red Hat and Google; Sans, Serif and Mono, regular, bold, italic and bold italic) in `lib/fonts/liberation/`, which the PDF
export embeds, cut to the letters used, for text in Arial/Helvetica, Times and Courier (the license does not cover the PDFs you make with
them; without that folder the PDF uses the reader's own fonts, as before). Without `lib/` the editor fetches the first three libraries from a CDN, pinned by their
hashes (`integrity`), so a changed file there is refused (gifenc has no CDN copy: without it there is no GIF export).
`lib/silicodraw/` is SiliCoDraw's own code (the GIF export's worker, the 3D viewer's sealed frame and the Home tabs; Mol\* has no CDN
copy either: it runs only from SiliCoDraw's own server or website). A typeset formula is stored as paths in your
figure, so it renders anywhere afterwards.

## Using the built-in icons

Figures you make with SiliCoDraw are yours. The built-in icons (the ones that come with SiliCoDraw, not the imported
libraries below) may be used in any figure, poster, slide or publication, for any purpose, also a commercial one, with no
credit required. This permission is permanent for every version of SiliCoDraw it was published with: I cannot take it back
for those. The MIT license (see `LICENSE`) covers the software itself, and it also covers passing on the icon set as a set,
for example inside another program.

## Third-party icon packs

The icon packs in `icon-expansions/` are other people's art under **their own licenses, not SiliCoDraw's MIT license**.
SiliCoDraw converted them (fitted into a 100 × 100 box, made recolorable; details in each folder's `ATTRIBUTION.md`)
and uses none of them until you import a pack in the Add panel:

| Pack | From | License | Credit |
|---|---|---|---|
| `scidraw/` | [SciDraw](https://scidraw.io), drawings by the authors named per icon | CC BY 4.0 or CC0 1.0, per drawing | authors and DOI per CC BY drawing, SciDraw, the license and "adapted" |
| `biodraws/` | [BioDraws](https://biodraws.com) | CC BY-SA 4.0 (share-alike) | "Images are obtained from BioDraws.com", with the license and "adapted" |
| `nih-bioart/` | [NIH BioArt Source](https://bioart.niaid.nih.gov) (NIAID, U.S. National Institutes of Health), one icon per drawing of the entries it labels "Public Domain" | public domain, under the site's terms | not required; appreciated |
| `arcadia/` | [Arcadia Science](https://arcadia-science.github.io/organism-illustration-library/), Free organism illustration library: model and non-model organisms, each as a three-color drawing and as a silhouette | CC0 1.0 | not required; a citation of the library is appreciated |
| `reactome/` | [Reactome Icon Library](https://reactome.org/icon-lib) (Reactome), drawings by the designers named per icon: cell elements, cell types, human tissues, receptors, transporters | CC BY 4.0 | name and designer per icon, the Reactome Icon Library, the license and "adapted" |
| `bioicons/` | [Bioicons](https://bioicons.com), a community library, icons by the creators named per icon: lab apparatus, cells, plants, animals, molecular biology, safety pictograms, charts | CC0 1.0, CC BY 4.0, CC BY-SA 4.0 (share-alike) or MIT, per icon | name, creator and license per icon (all but CC0), Bioicons and "adapted" |
| `phylopic/` | [PhyloPic](https://www.phylopic.org), organism silhouettes across the tree of life (fossils included) by the creators named per image, one per taxon and genus | Public Domain Mark, CC0 1.0, CC BY 3.0 or CC BY 4.0, per icon | taxon, creator and license per CC BY icon, PhyloPic and "adapted"; public domain and CC0 need none |
| `healthicons/` | [Health Icons](https://healthicons.org) (Resolve to Save Lives and volunteer contributors), flat one-color pictograms for public and global health: body, conditions, devices, diagnostics, people, PPE, specialties, zoonoses | CC0 1.0 | not required |
| `ocha/` | [OCHA Humanitarian Icons](https://un-ocha.github.io/humanitarian-icons/) (UN Office for the Coordination of Humanitarian Affairs), flat one-color pictograms: natural hazards, health, water and sanitation, food and agriculture, people, shelter, infrastructure, data | public domain (CC0 1.0) | not required; OCHA appreciates a credit where feasible |
| `electric/` | [Inkscape Electric Symbols](https://github.com/upb-lea/Inkscape_electric_Symbols) (Power Electronics and Electrical Drives group, LEA, Paderborn University), line drawings: IEC and US circuit symbols, semiconductors, sources and meters, converter and control blocks, logic, instruments, energy | public domain (CC0 1.0) | not required |
| `wmo-weather/` | [WMO WorldWeatherSymbols](https://github.com/OGCMetOceanDWG/WorldWeatherSymbols) (OGC Meteorology and Oceanography Domain Working Group, after the WMO's symbol tables), weather symbols for synoptic charts: present and past weather, clouds and cloud cover, fronts, pressure, wind arrows and swell, state of the ground, aviation significant weather | CC BY 4.0 | one line for the pack: "WorldWeatherSymbols, OGC MetOcean DWG and WMO (github.com/OGCMetOceanDWG/WorldWeatherSymbols), CC BY 4.0, adapted" |
| `sbol/` | [SBOL Visual](https://github.com/SynBioDex/SBOL-visual) (the SBOL developers), the glyphs of the Synthetic Biology Open Language's visual standard for genetic designs: sequence features (promoter, CDS, RBS, terminator, origins, sites), molecular species and interactions; from its GitHub repository, not from sbolstandard.org | CC0 1.0 (the glyphs; the rest of that repository is CC BY 4.0) | not required |
| `opencrop/` | [Open Crop Icons](https://github.com/openfarmcc/open-crop-icons) (OpenFarm contributors), flat drawings of cultivated plants, one per crop: grains and field crops, vegetables, peppers and chilies, fruits and nuts, herbs and medicinal plants, mushrooms | public domain (CC0 1.0) | not required; a credit is welcome |
| `anatomogram/` | [Expression Atlas anatomograms](https://github.com/ebi-gene-expression-group/anatomogram) (EMBL-EBI), body, organ and plant maps whose tissues are separate shapes: human and mouse bodies and brains, the rat, farm and model animals, Arabidopsis, cereal and tomato plants and their flower parts; the tissues filled in one color under the outline | CC BY 4.0 (the outline of the male body: public domain, from Wikimedia Commons) | one line for the pack, citing the article EMBL-EBI asks for: "Anatomograms from Expression Atlas, EMBL-EBI (Expression Atlas in 2026, Nucleic Acids Research, doi:10.1093/nar/gkaf1238), CC BY 4.0, adapted" |
| `ian/` | [IAN Symbol Library](https://ian.umces.edu/media-library/symbols/) (Integration and Application Network, University of Maryland Center for Environmental Science, with symbols contributed by its partners), symbols by the authors named per icon: animals, plants and seagrasses, habitats and landscapes, maps without labels, processes, farming and fishing, buildings and transport, science and recreation | CC BY-SA 4.0 (share-alike) | each symbol's authors and organization as the library writes them, "(ian.umces.edu/media-library)", the license and "adapted"; with more than three: "Symbols: IAN Symbol Library, Integration and Application Network, University of Maryland Center for Environmental Science (ian.umces.edu/media-library), CC BY-SA 4.0, adapted" |
| `servier/` | [Servier Medical Art](https://smart.servier.com), converted from its PowerPoint kits | CC BY 4.0 | "Images adapted from Servier Medical Art (https://smart.servier.com/), licensed under CC BY 4.0", with the license link |

Each folder has the full license text or terms as retrieved (`LICENSE.txt`) and how its makers ask to be credited, in
their own words (`ATTRIBUTION.md`, with creator, DOI and page per icon where the repository names them). SiliCoDraw is
not affiliated with or endorsed by these repositories or by NIH, Arcadia Science, Servier, Reactome, Resolve to Save Lives, OCHA or the United Nations, Paderborn University, the WMO, ICAO or the OGC, the SBOL developers, OpenFarm, EMBL-EBI, the IAN Symbol Library and its partners, or the creators of Bioicons, PhyloPic, Health Icons and Open Crop Icons. The repositories' own logos and drawings of
identifiable real people are not in the packs. If you pass SiliCoDraw on, keep these files with the packs. The converter that made them is kept with the project's development files.

## License

MIT — see `LICENSE` (the software, the built-in icons and the examples; the icon packs in `icon-expansions/` keep
their own licenses, above).
