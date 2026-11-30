# pb-round — push-back end to end (round 1)

Branch `pb-round` from master (d9e710b). Unattended. Only push-back was changed, plus item 6, which applies to every rack type.

## 1. Checked in a real browser first

On a new empty layout, I drew a building and placed a push-back from the Racking library. The Setup field was **below the
card's fold** (its bottom at y 890, the card's at 823), so a user had to scroll to reach it. Fixed by item 2. Setup now
ends at y 679 with nothing to scroll (`pb-round/card.png`).

## 2. The card

- **Field order:** every field sits in one block in the brief's order: Lanes, Deep, Levels, Pallet size, Lane clearance,
  First beam height, Level spacing, Pallet height, Max pallets per frame, Longer frame at, Row spacer length, Spacers per
  joint. The frame-split line follows them, then Setup.
- **Head:** it reads `P1 · 3 lanes × 4 deep × 3 levels · 36 PAL`, with an **Elevation** button beside the lock.
- **Pallet size:** one field, width × depth (`40 × 48`). Its list (40 × 48, 42 × 42, 48 × 40, 48 × 48, Custom) opens
  attached to the field. It can be typed as `40 x 48`, `40×48`, `40 by 48`, or `3' x 4'` (any length the project's units
  read).
- **Pallet height (new):** 48 in by default, with a list of 36 to 72. It feeds the elevation and the height check and
  never changes the rack's size.
- **Every field:** one undo, the I-beam cursor, the units parser.
- **Kept but not in the brief's list:** Post size, Overall height and the lane-size line now sit in a closed fold, "Posts
  and overall height", under Setup. Nothing was removed.
- **Renamed:** "First beam (in)" is now "First beam height (in)".

## 3. Setup and BOM

- **Setup list:** Standard, then the push-back setups, with Edit setups… last (unchanged).
- **Standard:** gives today's push-back BOM exactly (tested line by line).
- **Per position:** pallet positions × the price. A new line in a push-back setup now starts at "per pallet position" (my
  reading of "Per unit works with pallet position as the default").
- **Lump sum:** it now counts **once per setup per layout**, however many racks use it. It was once per rack. This is a
  setup rule, so it holds for every type's lump-sum setups.
- **BOM tab:** shows `Push-back · <setup>` with the racks it covers, for example `P1, P2`.

## 4. Warnings

- **Short LOAD · PICK face:** it has its arrow and chip, and Check reads, for example, "P1 LOAD · PICK faces a wall: 9'
  clear, needs 10' 6" — Fix: move P1 1' 6" up, or flip the LOAD · PICK face."
  - When a single move fixes it, the item has a **Fix** button, which makes the move with one undo. It used to show text
    only whenever a flip would also work.
- **Height:** the top pallet is the top beam plus the pallet height. Check warns, with the numbers and the fix, when the
  top pallet is above the project's clear height or within the sprinkler clearance (18″) of the sprinkler heads. For
  example:
  - "P1 top pallet is at 14' 8", above the clear height 14' — Fix: lower the level spacing to 4' 8" or less, or remove a
    level."
  - When no spacing would fit: "remove 2 levels".
  - With no clear height set there is no check; the existing reminders still show.

## 5. The elevation

- **Opening it:** the card's **Elevation** button opens a panel to the left of the right card. Its right edge sits 8 px
  before the card, so it never covers it. The panel holds two views side by side, in the beam racks' elevation palette,
  line weights and drawing items.
  - **Front view** (the LOAD · PICK face):
    - the uprights and the beams at each level;
    - one pallet per lane per level;
    - dimensions for the clearance, lane width and overall width;
    - every beam height, the frame height, and the top of the pallets.
  - **Side view** (along a lane):
    - the frames as built, for example 3 + 2 with the longer frame at the front or rear, joined by row spacers;
    - rails at each level sloping up toward the back (about 1/2″ per ft, shown as a note);
    - the front pallet on the rails, and the back pallets on carts;
    - every pallet deep;
    - dimensions for frame depths, spacer length, overall depth, beam heights and overall height.
- **Title:** `P1 · Push-back · <setup>`.
- **Live:** any change to a card field redraws the elevation at once. It follows the selection while a single push-back
  is selected, and ✕ or Esc closes it.
- **Text (Rule 8):** every label has a real height in drawing inches and scales with the drawing. That height is a new
  Text panel row, **Elevation labels** (9″).
- **Units:** lengths follow Imperial or Metric.
- **PDF:** no elevation switch existed, so the panel has a new **Print in PDF** switch (the Elevations switch), off by
  default and remembered by the browser.
  - When on, each push-back gets its own sheet after the beam elevation sheets, in the beam sheets' title block, with
    `PUSH-BACK ELEVATION` and `SCALE: 1/2"=1'` (the largest architectural scale that fits).
  - Racks built the same with the same setup share one sheet (`P1, P3 · Push-back · Standard`).

## 6. Warnings amber again

Each chip and its arrow now take the colour of its Check item's grade: **amber for a warning, red for an error**. Which
items are warnings and which are errors is unchanged. Amber again:
- aisles under the pick width;
- faces with a wall or zone in front;
- a drive-through short at one end only;
- a lane face under the truck aisle but over the travel width;
- a mezzanine's gate and stair landing.

Still red:
- under the travel width;
- overlaps, column hits, a rack in a zone or a door space;
- cross-aisles.

The lost positions keep their red X.

## Rule 7: before (master d9e710b) and after (pb-round), demo file and every fixture

On all 16 files these are identical: rack positions and sizes, positions, usable, the BOM (beam and setup sections), and
Check's items (kinds, grades and text). Only item 6's colours changed.

| File | Chips recoloured red → amber (item 6) |
|---|---|
| demo, crossaisle-drivein, crowded-horizontal, older-horizontal, older-vertical, lane-flow, lane-push, shelving, walls-racks, zone-lane | none |
| cantilever | arm side `9' 9" · needs 10' 6"` |
| carton-flow | 2 LOAD chips `9' 9" · needs 10' 6"` |
| crowded-vertical | aisle `9' 6"` (an aisle-pick warning) |
| lane-drive | ENTRY `9' 9" · needs 10' 6"` |
| lanes-horizontal | ENTRY `0" · needs 10' 6"` (drive-through open at the other end: a warning) |
| mezzanine | gate `0" · needs 10' 6"`, landing `6" · needs 3'` |

## Tests

- **New unit tests, `PB_pushbackRound.test.js` (15):** pallet height and size; Standard = today's BOM; per position; lump
  sum once; the face Fix; height over the clear height and within the sprinkler clearance; the frame split front to back
  and rear; the drawing's parts and labels; text at its real size; a change redrawn; PDF sheets per build; amber and red.
- **New click tests:**
  - **REG-pb-card:** the field order, Setup on screen, pallet size from its list and typed, pallet height, undo, I-beam.
  - **REG-pb-setup:** the list; per position and lump sum in the BOM tab; a new line counts per pallet position.
  - **REG-pb-check:** the amber chip, Fix with one undo, the height warning.
  - **REG-pb-elevation:** the panel's position and title; it redraws on Levels and Deep; the 3 + 2 and Rear splits; the
    Text panel size; the PDF sheet on and off; Esc.
  - **REG-pb-amber:** the mezzanine gate and landing are amber; a zone and a 0″ ENTRY are red.
- **Kept tests with updated expectations:**
  - AW (the pick chip is amber);
  - CK (the wording, plus a check that a warning is amber);
  - FU (the new text type);
  - ST (lump sum once);
  - REG-r4-push-back and REG-lane-fixes-pushback-first (the field name);
  - REG equip-vna (the pick chip is amber).

## Questions for PP

1. Pallet size is width × depth (`40 × 48`). Is that the order dealers say it in? The new-project dialog says depth ×
   width.
2. Lump sum is now once per setup per layout for every rack type's setups, not only push-back. Is that right?
3. The elevation draws beams with a 4″ face and carts 5″ high. Should either be a dealer setting?
