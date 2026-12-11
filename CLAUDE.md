# Warehouse CAD — Working Guidance

**Companion doc:** `CODEBASE.md` (architecture, file map, data shapes, store API).
This file holds the rules; `CODEBASE.md` holds the map.

**Style (PP, style-pass):** every UI or drawing change follows `design/STYLE.md` (reference `design/style.png`); its values
live in one place in code, `src/theme/style.js` — no other hard-coded colour, size, weight or line width. Values not in
STYLE.md: ask, never invent. Before reporting any UI change, screenshot the same scene in the app next to its mockup, fix
the differences, and attach both images (side by side) in the final reply.

---

## Critical Rules

1. **Visual changes only** — CSS variables, inline style values, JSX wrapper markup.
   Never alter logic, store calls, event handlers, or prop names.
2. **Never touch:** `store/useCanvasStore.js`, `utils/canvas.js`, `utils/warehouseSnap.js`,
   `utils/geometricSnap.js`, the `Canvas/*.jsx` logic files, `constants/`.
3. Every existing feature must keep working exactly as-is.
4. If a change *requires* editing a protected file, **stop and report the file + exact change** —
   do not edit it silently. Wait for explicit approval.
5. Verify visual work in the running app, not by reading CSS. Token edits are routinely defeated
   by hardcoded component colors — only pixels prove it.
6. **Every hand-check bug the user reports becomes a test in `src/__test__/plan/REG_handCheck.test.js`
   that drives a real click** (Chromium via `handCheck/browser.js`: real mouse and keys on the canvas),
   never a direct function call. REG_handCheck runs on the saved fixtures in `src/__test__/plan/handCheck/`:
   an older layout (`older-*.wcad`, saved by 86b4db1's Generate) and a crowded one (`crowded-*.wcad`: a rack
   along a wall, a rack beside a column, labels near the selection bar), both orientations each.
   **Never delete a REG test.** When the user changes a rule, update the expectation and keep the test.
   (STUDIO.md §8.)
   During a fix, run REG tests by name: `npm run test:reg -- "<name pattern>"` (the browser tests run in up to 12
   parallel workers, one Chromium each — `src/__test__/plan/handCheck/shard.js`; `REG_SHARDS=n` to change).
   **Which tests when (round 8):** during work, run `npm run test:quick` (the unit tests + the REG-basics core) plus the
   area's tests — `npm run test:quick -- columns` (a tag: columns, doors, fill, aisles, labels, select, bars, units,
   basics), or a name pattern or a path (`scripts/test-run.mjs`). Run `npm run test:full` (everything) **once at the end of
   each branch**, before reporting it ready to merge; fix anything it finds, then report it green. When the user says
   "ready to merge <branch>": run test:full on that branch, fix anything it finds, then report it green. A click test gets
   one retry on a fresh page (a few stalled under the full run's load, different each run); a test that passes only on its
   retry is named in the report.
7. **Impact check before any layout-rule change** (placement, cutting, splitting, minimums, clearances): first apply it to
   the 4 fixtures plus a small building, a short-row case and an L-shaped building, in both orientations, and report a
   before/after table (racks, bays, positions removed or moved per case). Build it only after the user approves the table.
8. **The CAD text model (labels-cad; style-pass — design/STYLE.md §5 replaces "no 11 px floor").** Every canvas label has a
   **real-world text height in drawing units** and a **position fixed in drawing units**. Zoomed in it is drawn at that real
   size; zoomed out it never goes below its **on-screen minimum** — zone names 13 px, sizes and dimensions 12 px, row numbers
   11 px, door numbers 11 px, other labels 11 px (`theme/style.js` PLAN_TEXT_MIN): on screen max(real × zoom, minimum),
   grown about its place (a row number keeps its near end 6 px past the row end). No maximum yet (a question for PP). A
   dimension value too long for its line at the size drawn sits above the line, never at its end. The PDF always prints the
   real size. No range grouping; the one hiding is the row-number thinning below. One height per label type (`utils/textSizes.js` — the project's, saved with it):
   aisle widths 1′-6″, row numbers 1′-6″, door chain values 1′, door badges 1′, column chain and bubbles 1′-6″, building
   size 2′, zone and section names 2′, clearances 9″. Each layout runs ONCE at those real sizes so nothing overlaps; a value
   that does not fit its segment sits just outside it at a fixed drawing offset (a short leader in drawing units), the same
   at every zoom. **Text size**: a plain number, like a word processor's font size — the text height in INCHES (18 =
   1′-6″), the app's own dropdown of 6 8 9 10 12 14 18 24 36 48 72 (click to pick, Esc closes), any number typed. The **Text** panel (the bottom-right bar:
   View · Text · Layers · Check · ?, icons — round2) sets each type's size, with Reset (it replaced Label size and PDF label size); an
   object's card has its own Text size field (an aisle, a building, a column grid, a zone, a door's badge — `labelSizeIn`,
   inches, saved and undoable). **Bar popups (round2):** the View, Text, Layers and Check
   popups of the bottom-right bar open with their bottom edge 8 px above the bottom bars — straight up, right edges aligned
   with the bar, when the space between the right panel's bottom and the bar holds them (a short panel, nothing selected);
   otherwise to the LEFT of the right panel, their right edge 8 px before its left edge — never over the right panel or the
   centre tool bar (`StudioFrame.jsx` BarPopup). The same icon again, Esc or a click outside closes each. Row numbers keep only the back-to-back pair label R2–R3 (one object), no ranges.
   **Row numbers (round2, PP — frame 5 B/C; the one exception to "no hiding"):** #55605A regular, a row's label runs along the row — turned
   90° for rows running up and down (reading upward, its start next to the row) — one line at its real size, never staggered
   into a second line (`canvas2/rowLabelPlace.js`). Where even the turned labels would touch on screen (closer than 2 px —
   zoomed far out at their minimum, or over each other at their real size), each run of touching labels shows its first, its last and every
   5th; zoomed in, they all come back (`thinRowLabels`). A shown label never moves with the zoom. The PDF prints every one, turned.
   A door's own Number (its card's Number, `meta.doorNo`) is the number in its badge on the plan and the PDF, in full.
   The door chain shows on every wall with doors. The PDF uses the same real sizes at the print scale.
   `canvas2/minText.js` grows a label to its minimum at draw time (its `minLabel` group's `floor`, a text's `minPx`) and
   measures (`_mtPx`, `_mtRect` as drawn, `_mtRect0` at real size) for the tests. Objects are
   always drawn at true size; UI only (selection handles, the rotate handle, cursors) stays screen-size.
   REG-canvas-text-cad (replaces REG-canvas-text-min): on the 4 fixtures with a wall of eleven docks, every label's world
   size and position at real size are identical at 10%, 50% and 200%, its size on screen is max(real × zoom, minimum)
   (REG-style-plan too), no two labels overlap at real size, and every object's drawn size scales with the zoom — a row number may be left out at a lower zoom (the round2 exception above) but never moves, and
   every one is there at 200% (REG-r2-row-turned, REG-r2-row-thin).
9. **The Basics contract.** A round is not reported done until every object type and every tool it touches passes it:
   - **Select:** a click on the object (or inside a closed one) selects it, and the most specific object under the click
     wins; box select; Shift adds to the selection; **Tab** cycles through the objects stacked under the pointer.
   - **Tool flow:** one use, then back to Select; Esc cancels; a double-click on a tool keeps it on. The one exception:
     Esc on a polyline with 2 or more points keeps them as an open polyline.
   - **Edit:** move, resize, corner and side editing where they apply, and typed exact values.
   - **Copy, paste, duplicate, delete.** **One undo per action**, and redo.
   - **Lock.** **Snap** to walls, edges, endpoints and the grid; Alt turns snapping off.
   - **Save and reload** unchanged. **PDF export.** The same at every zoom.
   - **Dropdowns and popovers** (lists, colours, menus) open attached to their own field: directly below it, left-aligned
     with it, or directly above it when there is no room below — never elsewhere on screen — floating over the canvas so
     no card or bar clips them (`studio/Popover.jsx`). REG-dropdown-attached checks that every one touches its field.
     The one exception: the View, Text, Layers and Check popups of the bottom-right bar keep their own position (Rule 8 —
     straight up over the bar when the space above it is empty, else to the left of the right panel, never over it).
   - **Cursors:** every text and number field, textarea and editable label shows the I-beam — over the field and over all
     of its box (a narrow input in a wide field box, the Generate card's 240′: a press anywhere on the box puts the caret
     in, `utils/fieldFocus.js`); every button, select and clickable chip shows the pointer. Set once for the whole app in
     `studio/studio.css` — never per field. REG-cursors checks the Generate card, the cards, the bars and the dialogs.
   REG-basics runs every object type in the library and every draw tool through the contract with real clicks on two
   fixtures (older-horizontal and crowded-vertical). Before every report, also do a 10-minute dealer walkthrough of what
   changed.

10. **Column grid rule 3 — moving a column line (PP's decision; replaces "the line and every line beyond it").** A row or a
   line selected (item 12) and dragged straight (a row up or down, a line left or right — round 6: a drag that goes sideways moves
   its columns freely, item 12), a gridline's bubble dragged, and a bay width typed, follow the **Move** switch in the
   column's selection bar: **This line** (the default) — only that line moves, the two bays beside it change, every other line
   stays; **All after** — that line and every line past it move, keeping their spacing. One undo per move. The choice is remembered
   in the browser (`utils/columnMove.js`). All after on a line with no line after it (the last, or the one before the far wall's,
   which stays) moves it alone and a notice says so. (Round 4: a column with **Column** chosen and dragged moves on its own — was:
   its line.) The other column grid rules: STUDIO.md.
11. **The Column tool (dealer-fixes-a, round 3).** Its bar: **Single | Row** (like Door row). Row: Spacing, then Count or Fill to
   wall; the first click starts the row, the whole row follows the mouse along its direction with one spacing dimension, the second
   click places them all (one undo); a Count past the wall is refused. Deleting a building (Delete or Cut) deletes everything in
   it — racks, zones, doors, equipment, shapes, labels, its column grid — one undo brings it all back (PP; STUDIO.md, Wall).
12. **Every column is part of the grid (dealer-fixes-a, round 4; design/columns.png — 1:1).** No column stands on its own: one
   placed by hand (the Column tool, its Row, a paste, Repeat, a column dragged on its own) joins its building's grid — the line it
   lines up with (within the snap), else a new line in its place in the order, lettered / numbered with its bubble and dimension
   (`utils/gridJoin.js`; a building with no grid gets one). Deleting a line's last column takes the line, its bubble and its
   dimension; the lines are lettered again in order. Saved single columns join on load, an old pillar keeping its own size
   (`colSizes`; PP). A new line's other spots were never columns (`emptyCols`): not Deleted columns, never restored — only
   columns really deleted count and come back with Restore (PP). **Placing** (panel 1; round 7 — PP; was: two small distances
   inside the building, rounds 5–6): while columns are placed (the Column tool, its Row, a paste, Repeat) or any column selection
   is dragged, the grid's **full chains and bubbles** outside the building, as a selected grid shows them (wall, gap, chain, gap,
   bubbles; Rule 8 sizes), drawn for the grid as it will be when they drop and updating live — every bay changes as they move, a
   new line in the chain with its bubble faint, a line that will go gone (`ColumnGridAnnot.jsx` previewOf). Inside the building only
   the thin dashed snap line to the column it lines up with. **The grid stays visible while it moves** (round 8;
   design/grid-drag.png): every gridline dashed across the building out to its bubble; what moves — a row up or down, a lettered
   line left or right, both on a diagonal, every line for the whole grid — a solid blue line end to end with its bubble blue (a
   new line placed: blue, its bubble faint); where it was: faint grey columns and a faint dashed line; the chain values that
   change in blue boxes (the top chain for left or right, the left chain for up or down); a note at the end of each moving line
   with the move so far (↓ 3′ 0″) (`ColumnGridAnnot.jsx` motionOf). Tool bar length fields (Column spacing, Door width, Row gap,
   Max rack run, Cross aisle and Tunnel width, Repeat spacing) show the project's format (3′ 6″, mm in Metric — `utils/units.js`
   barLength), read any format, and Enter unchanged changes nothing. Every column dimension is **centre to centre** (column centre lines;
   wall to the column centre — the chain's own measure). **Edit boxes** (round 7): every on-plan dimension edit box (a chain
   value, the bay box while dragging, a wall length, a door gap) shows the project's format — feet and inches at its precision
   (20′-8½″), metres in Metric (`utils/units.js` editLength) — reads any format, and Enter on the value unchanged changes nothing. **Selecting** (panel 2): a click on a column — its bar
   Select · Column | Row ↔ | Line ↕ | Whole grid (Column first); Delete, Copy, Cut, Move and Repeat act on what is chosen; **Moving** (round 6; was: a row only up or
   down): every selection moves freely, any way, from a column or anywhere inside it — Column, Row ↔, Line ↕, a box or Shift set
   of columns (carried off the grid and joined again where they land: the line they land on, else a new line; a line left with no
   column goes, the lines lettered again; the chains live while moving; snap onto lines and walls, Alt none), Whole grid
   (moved as one), Ctrl+A (a press on a selected building's floor moves them all; a box drag on an unselected floor still starts
   a new selection — PP). A row or a line dragged straight moves its line (the Move switch; the chain live; snap: whole-foot gaps,
   Alt none); once the drag goes sideways (more than 8 px and a third of its way) it moves freely (PP: keep). A click with no drag off the columns: what
   is under it. One undo each. Esc
   steps back Whole grid → Line → Row → Column → nothing. **Repeat** (panel 3): a column, a row or a line — ↓ ↑ ← →, Spacing (the
   grid's that way, else 25 ft), Count (1); faint copies and the grid's chains as it will be (round 7 — was: one spacing dimension); Enter or Done places them (one undo, they
   join the grid), Esc cancels; copies outside the building refused, red, with the reason (`utils/columnRepeat.js`).

13. **Dimensions (branch dimensions; design/dimensions.png, 7 panels).** Every gap on the plan is a CAD dimension — a thin
   line with a tick at each end, the value on it with the line broken behind it, blue; below the minimum the text is red with
   what it needs (9′ 2″ · needs 10′ 6″); a warning (under the pick width, or a face Check lists as a warning) amber, as before
   (PP) — the same in Check and the PDF; no pills, no arrowheads (render/labelOps.js aisleLabelOps). **Automatic**: the aisles
   (aisle objects, as before — every label where it was), a wall to the first and last rows, the flues, the next row across of
   any type where no aisle pairs them, measured where they overlap (render/gapDims.js), the cross-aisles. **Typed**: a click on
   any value opens one box (GapEdit.jsx; the project's format, any form read): Move All after (default) | This row — the row
   past the gap and every row after it in its run, or that row; the rows that will move blue with an arrow before Enter; one
   undo; through a wall refused with the most that fits, a locked row named, 0 refused (utils/gapType.js). **Live**: dragging
   rows (a double row's flue drag too) — both gaps live, a faint outline where they were; placing / pasting racks — the gaps to
   the nearest row and the wall; Esc during a drag puts everything back; arrow nudge 1″, Shift 1′. **Your own** (the Dimension
   tool in the pill; `annot_dim`, utils/userDims.js): two ends (a rack, door, zone, equipment's faces; a wall; a column's
   centre; a point), then where its line goes; attached and live; moved aside off any rack it would cross (its value kept),
   its value off every other label and its line off your other dimensions, with short extension lines, its line broken behind
   a label it crosses (PP), the same at every zoom; typed — the second end moves (a wall or column refused); selected, dragged to a new offset, deleted, copied (and with a
   building or rows); its end's object gone — it goes too, folded into that action (one undo brings both back), with a note.
   View: Automatic dimensions, Your dimensions. The PDF prints both. Parked (PP): angled rows (no automatic dimensions), with
   aligned and chain dimensions (docs/FEATURES.md).
   **Round 7 (PP):** the **flues** are hidden by default — one shows only below its minimum (Project settings → Advanced → Flue,
   6″ default; amber with what it needs), while its pair is selected, or with the View card's **Flue dimensions** (off by
   default); it sits at the pair's end frame, its value over its own pair. A **selected dimension**: no box over the aisle — its
   line a little thicker in the same blue, and its edit box when clicked. **Every gap** between neighbouring rows (and wall to
   row) has its dimension at the normal size, however wide. A value on a column line or another label **slides along its own
   line** to the nearest free spot — never outside the building or on its edge (the column clearances too, within their own
   aisle); none free: its line broken behind the label in the way. **Edit boxes**: a thin 1 px border in the dimension blue;
   opened or clicked into, all of its text selected so typing replaces it — every edit box in the app
   (utils/fieldFocus.js). A **selected row**: no dark badges — its bays as plain blue dimension text, one label for the row
   (13 bays × 96″) when every bay is the same, a bay that differs its own (DimensionLabels.jsx bayLabels).
   Tests: REG-dim-flue, -select, -wide, -inside, REG-edit-selectall, REG-row-bays.
   **While dragging (drag-clean):** dragging a rack, a row or rows, placing, pasting or duplicating shows only the gap to the
   nearest neighbour each side (row, wall or object), offset a fixed 1 ft off the static dimensions and any snap line; the other
   automatic dimensions stay where they sit. Snap lines: at most one per direction, only while snapping, short (the moving object
   to what it lines up with), thin, one colour (SmartGuideLines.jsx SNAP_GUIDE; smartGuides.js shownGuides). The moving row's own
   labels (bays, length, row numbers) hide during the drag and come back on release; a pasted ghost of rows shows no aisle values.
   A flue value never sits under its pair's red X marks or orange upright flags — it slides aside. Tests: REG-drag-clean,
   REG-drag-clean-place, REG-flue-marks.
14. **Rules (branch rules).** Every check is a rule (`rules/checkRules.js` RULES — 13 named plus 14 other checks found):
   a value (project units; blank = today's source: the truck, the door, the elevation, the project), and Error | Warning | Off.
   **Sets:** Draw freely (the default for new projects — every rule Off except Rack on a column and Rack overlap, both Error,
   and every automatic adjustment off), Standard (today exactly; a file without rules opens with it — Rule 7 table: identical
   on the 4 fixtures and 5 more), My rules (Duplicate, then edit; named; one can be the default; browser `trace.rulesets.v1`,
   copied into each file and imported by the clash rule, like BOM setups). Built-in sets are read-only; a change on a job is
   its own override (a changed dot and a reset ×), saved with the file. **Custom rules:** Minimum distance from [type] to
   [type] (`rules/customRules.js`), checked like a built-in one (Check with the fix, a dimension marker "12' · needs 15'",
   the PDF); Not used yet when an end is missing. **What follows them:** Check (`applyRuleLevels`), the markers
   (`markerByRule`), the aisle colours (`gradeByRule`), usable (Off: its losses back, except Rack on a column), the X marks,
   Generate and Fill (a value typed for a rule that is on; Off: today's). **Automatic adjustments** (`autoOn`, off in Draw
   freely and where the rule is Off): the aisle-width snap when placing, refusing a placement (overlap, outside, cross-aisle),
   the drop settling off a rack in its line, the live flue widening over a column, Fill keeping door clear spaces.
   **Where:** Project settings → Rules tab (the set, the rows, + Add rule); the Check card's "Rules: <set> ▾" (re-runs Check,
   one undo). **PP (round 2):** every rule value (built-in and custom) shows and reads the project's format — feet and inches
   (8′-0″) in Imperial, metres in Metric, any form read (utils/units.js editLength / parseLength), never inches alone; a column
   seated in the flue of a back-to-back pair is left out of Column clearance (rules/customRules.js inFlue — Rack on a column still
   catches one in a face); Fill in Draw freely still drops pick faces with no aisle (kept).
   Tests: RU_rules, REG-rules-new, -column-clear, -off, -switch-undo, -free-keeps-red, -custom, -override, -format, -file.

---

## Open blocker — needs approval to touch a protected file

`Canvas/CanvasObjectCore.jsx` renders the live drag preview. Its switch calls nine path helpers —
`arcPath, arrowPath, trianglePath, diamondPath, starPath, crossPath, lShapePath, tShapePath,
uShapePath` — and its import block (lines 3–6) imports **none** of them. All nine are exported
from `utils/canvas.js`, and `ShapeGeometry.jsx:4` imports its own set correctly.

Result: starting a drag with Arrow, Arc, Triangle, Diamond, Star or Cross throws
`arrowPath is not defined` and white-screens the app. It is a runtime-only failure — the build
passes and the tools are otherwise wired correctly.

The fix is one line in a protected file: add those nine names to the existing
`from '../../utils/canvas'` import. Until that is approved, Arrow and Arc are held out of the
floating toolbar and Triangle/Diamond/Star/Cross are held out of the rail's Draw flyout (was Blocks); both lists carry a
comment saying to restore them the moment the import lands.

---

## Studio (current rebuild — STUDIO.md and design/studio/ are the source of truth)

The app chrome is being rebuilt to the Studio design one step per prompt. **STUDIO.md replaces THEME.md for chrome;
the mockup .dc.html files win over STUDIO.md; never invent a value — ask.** Step 1 (the frame) is done:
- The canvas fills the window (ground `#F4F3EF`, 20px dot grid following the pan — `Canvas2.jsx` DotGround). The old
  top bar, left library panel and right panel frame are gone; dark islands float on the canvas:
  `src/studio/StudioFrame.jsx` (top-left, right card, bottom-left — Hub, zoom, then Undo and Redo — and bottom-right) and
  `src/studio/StudioTools.jsx` (rail, flyout, tool pill), the latter rendered by the library,
  `components/LeftPanel/FloatingToolbar.jsx` in `studio` mode, which still owns sections, placement and tools.
  **The left tool bar (the rail; zones-fix):** the library sections, then **Sections** — one tool with a list
  (`SectionsFlyout`): **Section** first (the Section tool's rectangle, R; its Custom shape beside it on that row, P), then
  the zone types (`utils/zones.js` `ZONE_PLACE_ITEMS`, placed by `startZonePlace`) — a divider, Project settings, a divider,
  then **Generate / Regenerate** (its green icon, 36 square, its name in the hover hint) and **Export** (the mint button,
  44 wide) at its foot (`studio/RailActions.jsx`; was a floating `left-actions` island). The centre tool pill has no
  Section or Zone: Select · Pan · Fit | Fill racking … Tests open the list with `sectionsList(L)`.
- Icons: **only** `src/studio/iconData.js`, generated by `node scripts/studio-icons.mjs` from
  design/studio/Icons.dc.html — never hand-drawn, never Lucide. `<Icon name kind active />` (src/studio/Icon.jsx).
  Re-run the script whenever the icon file changes.
- Scrollbars are set once in `src/studio/studio.css`. The layout menu (project name ▾) is `TopBar.jsx` `LayoutMenu`.
- Step 2a (the card): every card section is built from `src/studio/cardParts.jsx` (Head, Sec, Field, NumInput /
  TextInput / SelectField, Grid2, Toggle, Seg, Btn, IconBtn, Totals, Tag, CountChip, Note, Fold). The states drawn in
  the mockups are `src/studio/cards.jsx` (nothing selected C7, rack C1, zone C6, Check layout C5 — its own card
  state); everything else sits in Properties' one collapsed **More** fold. No light tokens and no Lucide in the card.
- **The right panel (panels-simple; design/full.png, checks.png, checks-open.png — 1:1) replaces the card's tabs and More:**
  240 wide (`PANEL_W`), `src/studio/panel/` — the Summary card always (`SummaryCard.jsx`: usable, per building, CHECKS dots
  scoped to the selection, the problem list opening in place — `panelState.js`), the Properties card only with a selection
  (`PropsCard.jsx`, one card per type, parts from `panel/parts.jsx`), BOM / Elevation / Details as windows over the plan
  (`PanelWindow.jsx`). Generate keeps its 300 card. Tests REG-panel-*.
- Later steps restyle the flyout rows, the selection bar, mode bars, notices and modals — the
  sections below still describe the pre-Studio panels those steps replace.

---

## Design System

**One theme: Trace (THEME.md).** Every token is in ONE block in `src/index.css` (`:root, [data-theme]`) —
THEME.md's names (`--pine`, `--ink`, `--steel`, `--line`, `--bg2`, `--blue`, `--amber`, `--flag`, the
`--error-*` / `--warn-*` / `--note-*` box triplets, `--overlay`) and the app's working names mapped onto them.
Obsidian, blueprint and studio are gone (theme-pine); a dark set would be a second block redefining the same names.
`data-theme` stays on the root div because the portals look it up. Panel selection = pine (`--accent`); `--blue`
is dimensions / focus / links only. Canvas selection and handles = `--select-blue` = `theme/tokens.js` SELECT_BLUE.
Type: `--font-ui` Plus Jakarta Sans, `--font-display` Oswald, `--font-mono` JetBrains Mono — nothing else is
loaded (index.html). Text objects pick from `TEXT_FONTS`; a retired saved face draws via `textFace()`.
Floating panels sit at z 150 (under every modal, 200+) and are placed by `utils/floatPlace.js`: inside the
viewport and off anything marked `data-float-avoid` (the top bar, the Hub button).

> The sections below still describe the earlier studio palette in places; where they disagree, THEME.md wins.

---

## Trace Design Standard (current)

### Light theme = white + ink (monochrome)

```
--bg #F7F8FA · --surface #FFFFFF · --surface2 #F1F3F6 · --border #E6E9EF
--text #0B101D (near-black ink) · --text2 #3A4152 · --text3 #6B7280
```

Accent = **INK** (`#0B101D`), not a color. Active/selected chrome = **solid ink fill + white
text/icon**, so "active" reads clearly without a color accent. Light (`studio`) is the default theme.

Implemented via per-theme `--accent-solid` / `--accent-fg`, so obsidian and blueprint keep their
own tinted-active treatment.

Monochrome applies to **chrome** — surfaces, borders, labels, headers, controls. The one place
color is allowed is the left panel's *item icons*, which carry their category hue (see Icons).

### Left-panel surface family

The library panel runs slightly **warmer** than the app's cool greys, so it reads as its own
plane against the canvas. These are separate tokens, not overrides of `--surface`:

```
--panel-bg #FBFAF8 · --panel-hover #F1F0EB · --panel-border #ECEAE5
--panel-text2 #3A3833 · --panel-text3 #6B675F · --panel-text4 #9A968C
--tile-bg #F4F4F2 · --tile-hover #ECECE9    (neutral, NOT warm cream)
--pin-accent #378ADD · --tool-muted #8A8578
```

**Studio only.** Obsidian and blueprint alias the whole family back to their own surfaces
(`--panel-bg: var(--surface)` and so on), so neither dark theme is touched by the warm tint.
Add any new panel token to all three blocks or the dark themes render it as nothing.

### Chrome uses tokens, never hardcoded hex

Every UI background / border / text = a CSS variable, so all three themes stay consistent.
**Hardcoded hex in chrome is a bug** — it is what caused theme leakage in `TopBar` and
`FloatingToolbar` (a light-grey bar and an indigo accent that never changed with the theme).

### Never theme these — leave hardcoded, intentional

- Canvas object drawing colors (`ShapeGeometry.jsx`, `CanvasUI.jsx`)
- Per-object category identity colors
- The Dark / Light / Blueprint preview swatches
- The pickable color-palette grid

A token accidentally applied to an object color is a bug: `var(--green)` concatenated with an
alpha suffix (`+'22'`) produces invalid CSS.

### Icons — Lucide, one consistent set

Lucide only. One size per context, stroke **~1.5** with `absoluteStrokeWidth` so the rendered
line stays constant across sizes.

**Item icons carry their category color** — 21px, identical treatment in list rows and grid
tiles, so an object looks the same however you browse it:

```
sub-item   racking #165c45 · ops #f59e0b · structural #6366f1 · safety #ef4444 · utilities #3b82f6 · zones #7c3aed
section    racking #0E4433 · ops #B87309 · structural #4547C4 · safety #C42B2B · zones #5b21b6 · neutral #6B675F
```

A **section header runs one shade deeper than its own children**, so the hierarchy reads as
"the header is the deepest thing in its group". The collapsed rail uses the header shade, since
a rail icon *is* the section. Both are 22px.

**Shapes and Floor plans stay neutral** — #8A8578 for items, #6B675F for their headers. They are
drawing primitives, not domain categories, so they get a grey rather than a hue. Chrome around
the icons (labels, search, chevrons) is still ink and grey; colour lives on the glyph alone.

This reverses the earlier monochrome-panel rule. Category colors were always in the data driving
the *placed object*; they now also tint the icon that places it.

No hand-drawn or mixed icons. Custom warehouse icons, where genuinely needed, are SVGs matched
to Lucide spec: 24×24, stroke 2, `currentColor`, minimal.

Verify a Lucide export exists before importing it — a wrong name renders `undefined` and fails
at runtime, not at build (`conveyor-belt` and `stairs` do not exist in 0.400).

### Left panel pattern

`LeftPanel/FloatingToolbar.jsx` **is** the left panel. (`LeftPanel/index.jsx` exists but is not
rendered by `App.jsx`.) Docked in both states — the canvas starts at the panel's right edge.

| | |
|---|---|
| **Collapsed** | 50px icon rail — logo, pin, tools, search, then one bare icon per section. Clicking a section icon expands the panel and opens that section. |
| **Expanded** | Drag-resizable 150–420px column, 240px on first run. Seven sections (Floor Plans, Racking, Ops, Structural, Safety, Zones, Blocks) expand **inline**, accordion-style. |

**No flyouts.** That interaction is deleted — it put the primary browse action outside the panel
and needed a second render path that drifted out of sync with the first. Exactly **two** things
float over the canvas, the pinned tray and the drawing toolbar, and both are the same component
(see Floating panels).

**Sections own their items directly** — no intermediate category row. An earlier structure gave
"Racking → Racking → items", which read as duplicated labelling.

**One `ViewToggle`, one `ItemBody`.** Section bodies, search results and the pinned tray all
render through the same body component, so a single global toggle governs list vs grid. The
previous flyout hardcoded tiles and silently ignored the toggle — if you add a surface that
shows items, route it through `ItemBody` rather than writing a third path.

- Section header = category icon (22px, category colour, the **same glyph the collapsed rail
  shows** so the two states stay in sync) + tracked-caps label + chevron on the **right**. No
  count badges.
- **List rows are indented under their header and connected by tree lines.** This reverses the
  earlier "no tree or guide lines anywhere" rule — it is intent, not drift. Grid mode has none.
  The geometry is exact, so build it rather than eyeballing it:
  - rows indent **15px** from the section header, measured header-glyph to row-glyph. The header
    sits flush at the body's left edge with no `padX`, so the row's left padding is `INDENT`
    alone — adding `padX` on top indents by 21px and looks arbitrary.
  - one **1px** vertical spine, `--panel-branch`, running from the first row to the **centre of
    the last row** and stopping there: `(n-1) * (ROW_H + ROW_GAP) + ROW_H/2`.
  - per row, one **1px × 11px** horizontal connector at the row's vertical centre, spanning from
    the spine to the row's left edge. The spine therefore sits `INDENT - CONNECTOR` = 4px in.
  - **straight lines only** — no curves, no rounded elbows, `border-radius: 0`. No connector on
    the section header itself.
  - branches are opt-in (`<ItemBody branches/>`): section bodies get them, search results and
    the pinned tray do not, because neither has a parent header to branch from.
- Tiles are borderless, ~9px radius, `--tile-bg`. Grid columns are
  `repeat(auto-fill, minmax(62px, 1fr))` — **never a hardcoded column count**, so the count
  falls out of whatever width the drag handle left behind and there are no breakpoints to drift.
- Tile labels stay **visible**, not hover-only: hover does not exist on touch. They drop the
  redundant "Rack" (Selective, Cantilever, Drive-In, Drive-Thru, Pushback, Pallet Flow,
  Shelving) and truncate with an ellipsis; the `title` always carries the full name. "Rack Row"
  keeps its noun — cutting to "Row" collides with "Double Row". Ellipsis needs `minWidth:0` on
  the tile *and* the label, or the track sizes to the longest word instead.
- Pin affordance appears on **hover only** (`#B4B0A4` outline). Already-pinned items keep theirs
  visible — otherwise nothing signals what is pinned.
- Drawing tools (Select, Pan, Line, Arrow, Arc, Dimension, Freehand, Text, and Fill racking — drag a box, it becomes the racking area) live in the **floating toolbar**, not
  in the panel — they are actions. Placeable shape *objects* stay in Blocks. The panel's top-row
  button toggles that toolbar; it is labelled "Drawing tools" with `aria-pressed`, because the
  toolbar's own close button already owns the name "Hide drawing tools".
- The footer is **Project Settings** and **Project Properties**, 12px `--panel-muted` labels over
  a 0.5px `--panel-border` rule. Undo/Redo used to live here and were removed — the top bar
  already owns history, and a third copy read as clutter. `FOOTER_H` must track the footer's real
  height or the last row hides underneath it.
- Section order is **Floor Plans first**, then Racking, Ops, Structural, Safety, Zones, Blocks.
- **Zones** (Office, Staging, Washroom, Custom area) are a local list (`ZONE_KINDS` in
  `generate/rackingArea.js`), not `constants/`. They sit on their own Zones layer, and no racking
  is placed inside one; their edges count as walls.
- Panel preferences — collapsed, **width**, view mode, pinned, usage, **toolbar open/orientation/
  position, tray position** — are presentation state: component state + `localStorage` under
  `trace.leftpanel.v1`, never the canvas store.
- Width has **two writers**, the collapse toggle and the drag handle, sharing **one** stored
  value. Collapsing goes to 50px without overwriting it, so expanding restores the last dragged
  width rather than snapping back to 240.
- The resize handle is a 3px pill you can see inside a 24px strip you can hit, `col-resize`,
  hidden until hover. Drag writes are rAF-coalesced (`useRafWriter`) exactly like the canvas pan
  fix, and `transition` is switched to `none` while dragging or every absolutely-positioned
  control lags a third of a second behind the edge.
- Resizing the panel writes **nothing** to the store — there is no `ResizeObserver` anywhere and
  `panX/panY` are untouched, so world coordinates hold by construction. Verify by measuring a
  placed object's rect against `#canvas-container`'s origin before and after a drag; it must not
  move.

### Floating toolbar palette

The toolbar is the **same surface family as the panel**, not its own shade: `--panel-bg`,
0.5px `--panel-border`, 11px radius, glyphs `--panel-text2`. Active is a soft `--panel-hover`
pill with a `--text` glyph — **not** the solid ink fill used elsewhere for active chrome, which
at toolbar size reads as a heavy black block. Cells are 21px glyph + 8px padding = 37px.

The grip is a 2×3 dot grid (Lucide's `Grip*` glyphs are literally that) spanning the full
cross-axis with a 24px hit area — the touch-target floor — and `grab`/`grabbing` cursors.

### Floating panels

`FloatingPanel` is the **one** drag implementation — grip handle, pointer capture, rAF-throttled
moves, viewport clamping, remembered position. Both the drawing toolbar and the pinned tray use
it. Do not write a second one.

It portals to `document.querySelector('[data-theme]')`, **not `document.body`**. Every colour in
it is a CSS variable and those variables are scoped to the themed div — portalling to body
resolves them all to nothing and the panel renders fully transparent. The portal target must be
read in an effect, not during render: on first mount the div is not committed yet.

Defaults are computed from the live panel width (`W + 24` / `W + 96`) so neither float opens
underneath the panel, and they are offset from each other so opening both does not stack them.

**Expand/collapse is a real animation, not a layout swap.** Logo, pin, tool and chevron are
absolutely positioned and transition `top`/`left`; the search + sections block transitions its
own `top` to close the gap the pin and tool leave behind. `width .32s cubic-bezier(.4,0,.2,1)`
on the panel, labels fade `opacity .18s ease .1s`. Verify by sampling mid-flight — the panel
should measure *between* 50 and 240 partway through, with the pin between its two anchors.

**Layout traps in this file, all silent — no error, just wrong pixels:**
- `box-sizing: border-box` is global, so a fixed grid width must add its own padding back or
  tiles stop fitting and the row collapses to one column. (CSS grid `auto-fill` sidesteps this
  entirely, which is why the tile grid now uses it.)
- A section header and its category row can end up with the same accessible name; keep them
  distinct (`"<name> section"`).
