# bom-setups — Part C: dealer setups for the BOM

Branch `bom-setups-c`, from `bom-setups` (6be4b4b, the same as two-day-run). Parts A and B are on `bom-setups` itself.

**The mockup:** `design/setups-mock.png` is not in the repo or anywhere on this computer. Part C is built from the brief's
words. Nothing was force-added for it. When the mockup comes, the editor's layout may need a pass against it.

## What a setup is

`src/racks/setups.js` (pure) and `src/racks/setupStore.js` (My setups).

A **setup** has:
- a name and a rack type;
- a quote style: **Itemized**, **Per position** or **Lump sum**;
- lines.

A **line** has:
- **Part:** free text.
- **Size:** one of the type's measures, from a list, or None, or Custom text. The measures per type:
  - Lane racks: height, depth, lane width, frame depth (height × depth).
    - Push-back adds a row spacer length and pallets deep.
  - Carton flow: height, frame depth, depth, bay width.
  - Cantilever: height, arm length + type, arm length, base length, column spacing.
  - Shelving: height, unit width, depth, width × depth.
  - Mezzanine: width × depth, deck height, column spacing.
- **Count:** a number × a per.
  - The list shows only the counts that apply to the type.
  - It includes the brief's per rack … per ft of open edge, and a fixed total.
- **Height bands:** "over 12 ft use 3 instead".
  - A band applies when the rack is strictly over its height. The highest band that applies wins.
  - The height checked is the rack's own:
    - lane racks: overall height;
    - cantilever: column height;
    - shelving: height;
    - carton flow: frame height;
    - mezzanine: deck height.
- **Price each:** optional.

**Per position:** one line, "<Type> system", N positions × the price. **Lump sum:** one line, "<Type> system", 1 × the price
for each rack. Part lines are kept in the setup but not used.

**One calculation:** the BOM and the editor's Preview both use `setupLines(setup, rack, ctx)`.

## The Standard setups

Every type has one: id `std:<type>`, read-only, Duplicate to change it. Each Standard setup is today's formulas written as
lines.

| Type | Standard lines |
|---|---|
| Push-back | Upright frame (frame depth, 1 per frame — one row per frame depth) · Row spacer (length, 1 per row spacer) · Beam (lane width, 1 per lane per level per beam line) · Rail set (pallets deep, 1 per lane per level) · Cart (1 per cart) · Entry guide (2 per lane) · Anchor (2 per post) |
| Drive-in | Upright (height, 1 per post) · Rail arm (2 per lane per level per post station) · Rail (depth, 2 per lane per level) · Top tie (lane width, 1 per lane per post station) · Back tie (lane width, 1 per lane per level) · Floor guide (depth, 2 per lane with floor guides) |
| Drive-through | The same, without the Back tie |
| Pallet flow | Upright frame (frame depth, 1 per frame) · Beam (1 per lane per level per beam line) · Roller track (depth, 2 per lane per level) · Speed controller (2 per lane per level per 2 pallets deep) · Pallet stop (1 per lane per level) · Entry guide (2 per lane per level) |
| Carton flow | Upright frame (frame depth, 1 per frame) · Carton lane (depth, 1 per carton lane) · Shelf beam (bay width, 2 per bay per level) |
| Cantilever | Column (height, 1 per column) · Arm (length + type, 1 per arm) · Base (base length, 1 per base) · Brace (column spacing, 1 per bay) · Anchor (2 per base) |
| Shelving | Post (height, 1 per post) · Long beam (unit width, 2 per shelf) · Short beam (depth, 1 per post line per shelf) · Deck (width × depth, 1 per shelf) |
| Mezzanine | no lines (listed under "not in this BOM", as before) |

**Counts the brief did not list.** Some formulas needed counts that are not in the brief's list. They are added and named
in words:
- per row spacer
- per lane per level per beam line
- per lane per post station
- per lane per level per post station
- per cart
- per lane with floor guides
- per lane per level per 2 pallets deep
- per post line per shelf
- per bay per level

Each one is a count the engines already knew; none is a new formula.

**The tests prove Standard gives exactly today's BOM** (ST_setups) for every setup-type rack in the demo file and every
fixture. They also cover assorted racks:
- push-back 2 to 6 deep at max 2, 3 and 6 per frame, Front and Rear, 1 to 3 spacers a joint;
- drive-in, drive-through and pallet flow at 1, 3 and 6 deep, with and without floor guides;
- cantilever single, double, inclined, with a typed base;
- shelving single and back-to-back;
- carton flow.

The old formulas (`racks/laneBom.js laneParts`) are kept as the reference those tests compare against.

**The lane-BOM switch is gone.** `LANE_BOMS_PENDING_ON`, `LANE_BOM_PENDING`, `laneBomTypes` and `laneBom()` are removed.
All 8 types come into the BOM through their setup.

## Storage

**My setups** live in the browser:
- localStorage `trace.setups.v1` holds My setups and the per-type defaults;
- every read and write is in try/catch;
- if storage is refused, the app still works with Standard and the file's setups (tested).

**Every layout file saves `setups: { list, defaults }`:**
- `list` is a copy of each non-Standard setup its racks use;
- `defaults` is the setup each type's racks without their own `setupId` use.

**Opening a file adds its setups to My setups** by the clash rule. The same rule runs on Import:
- The same name and the same lines are not duplicated: the racks use the one already there.
- The same name with different lines comes in as "<name> (imported)", and that file's racks are re-pointed to it.

**Racks and undo:**
- A rack's `setupId` is part of the drawing: switching it is one undo.
- A new rack gets the type's default setup written on it when it is placed.
- A saved rack without `setupId` uses its file's default, then this browser's default, then Standard.

**Setup edits are settings, not undo.** Save applies at once to every rack using the setup.

**Delete is refused while racks in the open layout use the setup.** The editor lists them ("In use by C1 — switch it to
another setup first").

## The editor (`studio/SetupsEditor.jsx`)

**It opens from:**
- the BOM tab's Manage setups;
- a rack card's Setup list → Edit setups…, which opens on that rack's setup.

**It is a 900 px modal.**
- **Left:** My setups, grouped by type with the family colour dot, the Default tag, search, + New setup, and a check box per
  setup to pick it for Export.
- **Right:**
  - Name, Rack type, Quote as (and its price for Per position or Lump sum).
  - The lines table: Part, Size, Count, per, Price each, ×.
  - Height bands under their line.
  - + Add line, + Height band (on the selected line), Reset from Standard.
  - Preview: the selected rack of that type, else the first one in the layout, else a sample. It shows each line's quantity
    and price, and the total.
- **Footer:** Set as default for <type>, Duplicate, Export (.json), Import, Delete · Cancel, Save.

**Rule 9:**
- Tab order follows the fields; Enter moves to the next field.
- The lists are the fields' own selects; the card's Setup list is a Popover attached to its field.
- The I-beam and pointer cursors come from studio.css.
- Lengths go through the units parser. Height bands read in feet, and "12 ft", "144 in" and "3.6 m" all read.
- Counts and prices must be 0 or more. A bad one gets an inline error, and Save does not save.
- Esc or Cancel with changes shows an inline "Discard changes?" bar (Discard / Keep editing). There is no browser dialog.
- Rack type is locked while racks use the setup, and on Standard.

## The rack card

**Every rack of the 8 types has a BOM block with a Setup list:**
- LaneCard, CantileverCard, CartonFlowCard and MezzanineCard: a BOM block at the end of the card.
- Shelving: inside its fields.

The list shows the type's setups (Standard first, the default marked), then Edit setups…. Picking one is one undo. There are
no per-rack overrides.

## The BOM tab and the exports

**The BOM tab:**
- The beam racks' cards come first, unchanged.
- Then one card per setup in use: "<Type> · <Setup>", and a tag with its racks and quote style ("C1 · itemized").
- Then its lines: Part Size … Qty, or Qty × Price and Total when the setup has prices.
- A priced section has a Section total, and the tab ends with a Layout total.
- 0-quantity lines are hidden.
- A rack whose setup gives no line goes under "not in this BOM".

**The same in the exports:**
- **CSV:** with any price, Price and Total columns, each section's total and a Layout total row. With no price, the header is
  as before.
- **xlsx:** each section with its quote style; a priced one adds Price and Amount and a Section total; then the Layout total.
- **Tally:** the same tables, with Price and Amount.
- **PDF BOM sheet:** the setup sections after the beam lines, with prices and totals.
  - Before this, it printed beam lines only.
  - There is no BOM print switch in the code: the PDF always prints its BOM sheet, so the sections always print.

## Rule 7 — bom-setups (6be4b4b) / bom-setups-c

The demo file and every fixture. The beam BOM was compared as its lines, sections, By row table, CSV rows, xlsx rows and
PDF sheet.

| File | Beam BOM | Setup sections (identical lines, counts, racks) | New sections (Standard drafts) | "not in this BOM" racks | PDF BOM pages |
|---|---|---|---|---|---|
| demo | identical | — | — | 0 → 0 | 1 → 1 |
| cantilever | identical | Cantilever | — | 0 → 0 | 0 → 1 |
| carton-flow | identical¹ | — | Carton flow (K1 K2: 3 lines) | 2 → 0 | 0 → 1 |
| crossaisle-drivein | identical¹ | — | Drive-in (D1: 6 lines) | 1 → 0 | 1 → 1 |
| crowded-horizontal | identical | — | — | 0 → 0 | 1 → 1 |
| crowded-vertical | identical | — | — | 0 → 0 | 1 → 1 |
| lane-drive | identical¹ | — | Drive-in (D1: 6 lines); Drive-through (T1: 5 lines) | 2 → 0 | 0 → 1 |
| lane-flow | identical¹ | — | Pallet flow (F1 F2: 6 lines) | 2 → 0 | 0 → 1 |
| lane-push | identical | Push-back | — | 0 → 0 | 0 → 1 |
| lanes-horizontal | identical¹ | — | Drive-in (D1: 6 lines); Drive-through (T1: 5 lines) | 2 → 0 | 0 → 1 |
| mezzanine | identical | — (mezzanine stays under "not in this BOM") | — | 1 → 1 | 1 → 1 |
| older-horizontal | identical | — | — | 0 → 0 | 1 → 1 |
| older-vertical | identical | — | — | 0 → 0 | 1 → 1 |
| shelving | identical | Shelving | — | 0 → 0 | 0 → 1 |
| walls-racks | identical¹ | Push-back, Cantilever, Shelving | Drive-in (D1: 6 lines) | 1 → 0 | 0 → 1 |
| zone-lane | identical¹ | — | Drive-in (D1: 6 lines) | 1 → 0 | 0 → 1 |

¹ **Every beam row is identical.** The only change is the warning line "N racks of another kind not in this BOM" (a CSV
comment and a PDF warning line). It is gone because those racks now have their own sections.

**Section names changed from "<Type> racking" to "<Type> · Standard".** On a sheet with no prices, the line keys are as
before.

**The PDF:** a layout with setup racks now prints a BOM page even with no beam racks.

**Nothing else changed:** no counts, positions, usable figures or geometry. New racks carry `setupId`.

## Tests

**`ST_setups.test.js` (22 unit tests):**
- Standard == today: every fixture and the demo, assorted racks, the lane-push section's totals.
- Mezzanine under "not in this BOM"; the four new draft sections.
- The worked example exactly:
  - Column 4, Arm 12, Base 4, X-brace 6, Straight brace 3, Anchor 24, $3,148.00;
  - at 16 ft columns X-brace is 9; exactly 12 ft is not "over 12 ft".
- Every count of every type.
- A fixed total counts once per section.
- Height bands: the highest that applies wins.
- Per position and Lump sum; a custom size; 0 quantities hidden.
- Storage and defaults; save and reload; a fresh browser opening a file (the same BOM, not duplicated when opened again).
- The name-clash rule, including the re-pointed racks.
- A setup in use can't be deleted.
- Export and Import JSON; storage refused.
- The file carries only the setups in use.
- CSV, xlsx and the PDF sheet carry the prices and totals.

**REG (real clicks):**
- **REG-setups-card:**
  - the list is attached and shows the type's setups;
  - picking one is one undo;
  - the BOM tab section is right with the worked example's $3,148.00, after the beam cards;
  - Edit setups… opens the editor;
  - save, then the file opened in a fresh browser brings Dealer A and the same BOM.
- **REG-setups-editor:**
  - the editor is 900 px wide; Standard is read-only; its Preview is the selected C1;
  - Duplicate makes an editable copy;
  - the cursors are right;
  - Tab goes Name → Rack type → Quote as, and Enter moves to the next field;
  - a count of -2 shows an inline error and is not saved;
  - a height band updates the Preview;
  - Esc shows the Discard bar, and Keep editing keeps the editor open;
  - Save writes the setup, and Discard closes the editor;
  - a setup in use can't be deleted: the racks are listed.
- **REG-basics (click) — BOM setups** (hard fails, older-horizontal and crowded-vertical):
  - a cantilever placed from the library gets its default setup;
  - the card list: pointer, attached, Esc closes it (the selection is kept);
  - a pick: one undo, one redo;
  - the editor: click selects, Tab, Enter, I-beam, pointer, an inline error, the Esc bar, Discard;
  - save and reload;
  - the PDF section.

**Updated expectations (tests kept):**
- LF_laneFixes (lane-fixes 0, 4): the setting is gone; the sections are there; the xlsx section name.
- LN_laneEngine: the drive-in, drive-through, push-back and pallet-flow sections.
- CF_cartonFlow: its draft through Standard.
- PF_pushbackFrames: the section through `setupSections`.
- REG-r3-drive-in: the drive-in's Standard section; its Floor guide line goes when the switch is off; nothing flagged.
- REG-r5-pallet-flow: its section with roller tracks, speed controllers, pallet stops and entry guides.
- REG-lane-fixes-bom: lane-drive's two sections; crossaisle-drivein's CSV has the drive-in section; the Tally and the xlsx
  name "Push-back · Standard".
- REG-r8-carton-flow: its draft section; nothing flagged.
- REG-r4-push-back: the card title "Push-back · Standard P1, P2 · itemized".
- A Standard section keeps the id it had (the type, `data-bom-card="rack_pushback"`); a dealer's section is
  `<type>|<setup id>`.

**The full suite** (bom-setups-c): 127 files, 4,791 of 4,792 passed.
- The one failure: SBR-contents (the selection bar) hit its 20 s timeout under the full run's load.
- It passes 3 of 3 on its own (14/14 each time) and does not touch Part C's code.
- The first run's 16 failures were the kept REG tests listed above, now updated, and they pass.

## Screenshots (`bom-setups/`)

- `editor.png`: Dealer A (the worked example) — its lines, the X-brace band "over 12 ft use 3", and the Preview of C1 with
  prices and totals.
- `editor-discard.png`: a count of -6 with its inline error, and Esc's Discard bar.
- `card-setup-list.png`: C1's card with the Setup list open, attached to its field (above it — no room below).
- `bom-tab.png`: the BOM tab with Cantilever · Standard (C2) and Cantilever · Dealer A (C1), prices, Section total and Layout
  total.

## Questions for PP

1. **The mockup** (`design/setups-mock.png`) was not on disk. Please send it; the editor is built from the brief's words.
2. **Per position for types that are not pallet racks:**
   - cantilever: load spots;
   - shelving: shelves;
   - carton flow: carton lanes;
   - mezzanine: sq ft.

   Is that the unit your dealers quote by?
3. **Lump sum** is 1 × the price per rack (two racks on the setup give 2). Or should it be once per layout?
4. **The extra counts** the Standard formulas need (per lane per post station, per cart, per bay per level …) show in the per
   list for their type. Keep them visible, or hide them behind "more"?
5. **A drive-in switched to drive-through** (or back) loses its setup if the setup is the other type's. It falls back to the
   type's default. Right?

## Hand-check (Part C)

1. Open `cantilever.wcad`, click C1, and scroll its card to BOM → Setup. The list opens attached to the field: Standard
   (Default) and Edit setups….
2. Edit setups… → Duplicate. "Standard copy" is selected and editable.
3. Rename it Dealer A and set the lines and prices:
   - Column 1 per column $310
   - Arm 1 per arm $64
   - Base 1 per column $180
   - Change Brace to X-brace 2 per bay $42. Click its row, then + Height band: over 12 ft use 3.
   - + Add line: Straight brace, Column spacing, 1 per bay, $28.
   - Anchor 6 per base $3.50
4. Save. The Preview shows C1 at $3,148.00.
5. Type -1 in a count: an inline error, and Save does nothing. Press Esc: the Discard bar. Keep editing, then fix it.
6. Close the editor and pick Dealer A in C1's Setup list. Ctrl+Z goes back to Standard; Ctrl+Y returns Dealer A.
7. Open the BOM tab: Cantilever · Standard (C2), then Cantilever · Dealer A (C1) with its prices, Section total and Layout
   total. Download the CSV, the xlsx and the PDF: the same sections and totals.
8. Set C1's column height to 16 ft. X-brace becomes 9.
9. Save the file. Open it in a private window (a fresh browser): Dealer A is in Manage setups and the BOM is the same.
10. In the editor, try to Delete Dealer A while C1 uses it. It is refused with "In use by C1".
11. Open `lane-drive.wcad`: the BOM tab has Drive-in · Standard and Drive-through · Standard, and nothing under "not in this
    BOM". Open `mezzanine.wcad`: the mezzanine is still under "not in this BOM".
