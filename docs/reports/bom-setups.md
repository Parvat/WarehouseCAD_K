# bom-setups — every rack warning on the plan with its fix, dealer setups for the BOM

Branch `bom-setups`, from two-day-run (6be4b4b — not merged yet). PP away; unattended. Parts A, B, C all done; nothing parked.

## Part A — small fixes (PP's answers): done

1. **Push-back, new racks: Max pallets per frame 3, Longer frame at Front.**
   - 3 deep is 1 frame, 5 deep is 3 + 2, 6 deep is 3 + 3 (front first, as the card reads them).
   - Saved push-backs are unchanged: they already read 3 / Front.
   - A new push-back from the library is still 4 deep with 2 frames (2 + 2), so its size didn't change either.
   - Engine: `racks/laneEngine.js`, the push-back defaults.
2. **The mezzanine handrail sits on the edge**, no longer 6 in inside (`render/rackOps.js`).
3. **The pallet gate needs the full truck aisle in front.** It is now graded by the same function as a rack face:
   - `columnCheck.js aisleLevel`, against the gate's own equipment (its section's, else the plan's truck).
   - The reach truck needs 10′ 6″: 10′ 6″ is clear, 10′ 5″ is flagged.
   - A smaller truck aisle is that truck's own minimum.
   - It stays a warning (r9 brief: warnings, never errors).

## Part B — every rack warning on the plan, with its fix in Check: done

### B1 — on the plan, while the problem exists

**A short aisle or clearance** reads `<actual> · needs <required>` in red, on a dimension arrow from the face to what blocks
it. Each marker is laid out once at a real size (Rule 8) and placed clear of the other labels.
- **Beam aisles** (under the drive or the pick width), the faces with a wall or a zone in front, the lane racks' faces
  (ENTRY, LOAD, PICK, the cantilever arm side, the shelving pick side) and failing cross-aisles:
  - these already had a width chip with an arrow across the gap;
  - that chip now says what it needs, e.g. `9' 6" · needs 10' 6"`;
  - it is red at either grade (the under-pick amber is gone, PP: "only problems turn red").
- **A column in an aisle:** its red clearance numbers say `7′-9″ · needs 8′-0″`.
- **The dashed red box and fill are gone** (the column's pinched aisle shade, `aisle-warning`).
- **A pallet gate, a stair landing, a rack in a door's clear space:** these are new markers (`render/problemMarks.js`):
  - the arrow from the gate, the stair's foot or the door to the blocker;
  - the chip, e.g. `0" · needs 10' 6"` or `6" · needs 3'`.

- **Too narrow for the chip:** where the full chip does not fit across its gap but the width alone does (an aisle running up the
  page), the chip shows the width alone, red; Check says what it needs (canvas, PDF and the row numbers' room agree).

**Overlaps and column hits:** the red X marks stay. One new red chip is added at the spot:
- `overlaps R4–R5 by 1'`
- `hits column A1` (past two columns: `hits 5 columns`, and Check lists them all)
- `inside the Staging by 3' 10"`

These chips use the clearances' 9 in text height. Each sits on the spot when it is clear, else just beside it, off racks,
columns, walls, zones and other chips.

**What stays as it was:**
- Aisle chips that are OK.
- Positions, usable figures and the BOM: no change (Rule 7 below).

**Mark as OK hides the item's marker.** For an aisle, the plain width label comes back. The X marks stay, because they
are lost positions, not a marker.

### B2 — Check layout messages

Every rack item now reads **what is wrong, where (the plan's own names), and the fix**, with the actual distances. On the
card, the title is the what, and the detail line is the fix:
- `R2–R3 aisle is too narrow to pick: 9' 2", needs 10' 6" (48 pallet positions lost) — Fix: move R3–R4 1' 4" down.`
- `R6–R7 hits columns A3 and B3 — Fix: slide R6–R7 1' right, or remove bay 3.`
- `D1 ENTRY faces a zone: 0" clear, needs 10' 6" — Fix: flip the entry, or move D1 10' 6" up.`
- `Pallet gate on M1 is too close to column D2: 0" clear, needs 10' 6" — Fix: drag the gate to another edge, or move M1 10' 6" down.`
- `T1 works as drive-in only: its top ENTRY has 9' 9" clear — Fix: move T1 9" down to use both ends.`

The names:
- Racks are called by their line numbers (`R3`; a back-to-back pair is `R3–R4`) and letter tags (`D1`, `T1`, `K1`, `C2`, `M1`).
- An aisle is called by the two lines facing it.
- A column is called by its grid bubbles (`C4`).
- A door is called by its number.

**The Fix button** appears when the fix is a single move:
- a rack (with its whole row) moved by the stated distance, rounded up to the inch so it always clears;
- or a drive-in's entry flipped.

The move must land clear of racks, zones, door clear spaces and new columns, on the floor. A lane rack's move must also
leave no face short. When there are two ways, or no clean move, the card shows the text only. Fix is one undo
(`utils/checkWords.js doFix`). The live re-check then drops the item and its marker.

**A click on an item:**
- It selects the object itself: the rack the fix moves, alone, not its row.
- For a pallet gate or a stair, the mezzanine is selected with that part outlined (`racks/mezzPart.js`), not the whole deck.
- The view pans as before, and the marker's arrow or chip pulses once.

Mark as OK works as before, and also hides the marker.

### B3 — also

- **The pallet gate** is a 4 px bar in the mezzanine colour, with `GATE` beside it inside the deck. Each stair has
  `STAIR` beside it. Both are 9 in real text (Rule 8), and both are still dragged along the edges with one undo (r9).
- **The cross lines leave a gap** behind `MEZZANINE` and its size line.
- **The PDF prints the markers** when the Checks layer is shown on export (`labelsSVG` `showMarks`).
  - The code has no separate "Check print switch"; the Checks layer is the existing switch.
  - Items marked as OK are not printed.

### B4 — Rule 7 for Part B

**No rack moved, no usable figure or position changed, the beam BOM is identical** on the demo file and every fixture. Only
the messages and markers changed. Compared to two-day-run (6be4b4b) on the final branch: the plan's chips and marks as
drawn, Check's items, the card's figures, the BOM.

| File | Racks moved | Usable / positions | BOM (beam / lane) | Check items (before → after) | New plan markers |
|---|---|---|---|---|---|
| demo | none | same | same / same | 2 → 2, same kinds | — |
| cantilever | none | same | same / changed | 1 → 1, same kinds | lane-face "9' 9" · needs 10' 6"" |
| carton-flow | none | same | same / changed | 2 → 2, same kinds | lane-face "9' 9" · needs 10' 6""; lane-face "9' 9" · needs 10' 6"" |
| crossaisle-drivein | none | same | same / changed | 6 → 6, same kinds | problem-mark "hits 5 columns"; problem-mark "hits 5 columns"; problem-mark "hits 5 columns" |
| crowded-horizontal | none | same | same / same | 5 → 5, same kinds | problem-mark "hits 4 columns"; problem-mark "hits 5 columns"; problem-mark "hits 5 columns" |
| crowded-vertical | none | same | same / same | 3 → 3, same kinds | problem-mark "hits column A1" |
| lane-drive | none | same | same / changed | 1 → 1, same kinds | lane-face "9' 9" · needs 10' 6"" |
| lane-flow | none | same | same / changed | 0 → 0, same kinds | — |
| lane-push | none | same | same / changed | 0 → 0, same kinds | — |
| lanes-horizontal | none | same | same / changed | 1 → 1, same kinds | lane-face "0" · needs 10' 6"" |
| mezzanine | none | same | same / same | 2 → 2, same kinds | problem-mark "0" · needs 10' 6""; problem-mark "6" · needs 3'" |
| older-horizontal | none | same | same / same | 5 → 5, same kinds | problem-mark "hits 5 columns"; problem-mark "hits 5 columns"; problem-mark "hits 5 columns" |
| older-vertical | none | same | same / same | 2 → 2, same kinds | problem-mark "hits column A1" |
| shelving | none | same | same / changed | 0 → 0, same kinds | — |
| walls-racks | none | same | same / changed | 0 → 0, same kinds | — |
| zone-lane | none | same | same / changed | 2 → 2, same kinds | lane-face "0" · needs 10' 6""; problem-mark "inside the Staging by 3' 10"" |

**Every rewritten message, file by file** (was → now; **[Fix button]** marks a one-move fix):

**demo**
- was: Section 2: columns block 36 pallet positions on 4 rows
  now: Columns block 36 pallet positions on R2–R3, R4–R5, R6–R7, R8–R9 (Section 2) — Fix: slide the rows clear of the columns, or Mark as OK to accept the loss.
- was: Section 1: columns block 80 pallet positions on 4 rows
  now: Columns block 80 pallet positions on R13–R14, R15–R16, R17–R18, R19–R20 (Section 1) — Fix: slide the rows clear of the columns, or Mark as OK to accept the loss.
**cantilever**
- was: Cantilever rack 2: arm side has 9' 9" in front (a column) — needs 10' 6"
  now: C2 arm side faces a column: 9' 9" clear, needs 10' 6" — Fix: move C2 9" down (it needs the room clear first).
- chips: was lane-face "9' 9"" — now lane-face "9' 9" · needs 10' 6""
- lane BOM: ["Cantilever racking:Column[12 ft]=9,Arm[4 ft · Straight]=42,Base[4 ft 6 in]=4,Base[9 ft]=5,Brace[8 ft]=7,Anchor[]=18"] → ["Cantilever · Standard:Column[12 ft]=9,Arm[4 ft · Straight]=42,Base[4 ft 6 in]=4,Base[9 ft]=5,Brace[8 ft]=7,Anchor[]=18"]
**carton-flow**
- was: Carton flow rack 1: LOAD face has 9' 9" in front (a column) — needs 10' 6"
  now: K1 LOAD faces a column: 9' 9" clear, needs 10' 6" — Fix: move K1 9" down. **[Fix button]**
- was: Carton flow rack 2: LOAD face has 9' 9" in front (a column) — needs 10' 6"
  now: K2 LOAD faces a column: 9' 9" clear, needs 10' 6" — Fix: move K2 9" down. **[Fix button]**
- chips: was lane-face "9' 9""; lane-face "9' 9"" — now lane-face "9' 9" · needs 10' 6""; lane-face "9' 9" · needs 10' 6""
- lane BOM: [] → ["Carton flow · Standard:Upright frame[7 ft × 8 ft]=7,Carton lane[8 ft]=132,Shelf beam[8 ft]=44"]
**crossaisle-drivein**
- was: Aisles beside R1 have no way in. Add a cross aisle.
  now: Aisles beside R1 have no way in — Fix: add a cross aisle with the Cross aisle tool.
- was: Row 1, section 1: 5 columns stand on upright frames — a wall column: re-run Fill or Generate on this area to fix it
  now: R1 hits columns A1, B1, C1, D1 and E1 — Fix: re-run Fill or Generate on this area (a wall column), or slide R1 2' 3" right.
- was: Row 4, section 1: 5 columns stand on upright frames — a wall column: re-run Fill or Generate on this area to fix it
  now: R6–R7 hits columns A3, B3, C3, D3 and E3 — Fix: re-run Fill or Generate on this area (a wall column), or slide R6–R7 1' right.
- was: Row 7, section 1: 5 columns stand on upright frames — a wall column: re-run Fill or Generate on this area to fix it
  now: R11 hits columns A5, B5, C5, D5 and E5 — Fix: re-run Fill or Generate on this area (a wall column), or slide R11 2' 3" right.
- was: Section 1: columns block 148 pallet positions on 6 rows — a wall column: re-run Fill or Generate on this area to fix it
  now: Columns block 148 pallet positions on 6 rows (Section 1) — Fix: re-run Fill or Generate on this area (a wall column), or slide the rows clear of the columns, or Mark as OK to accept the loss.
- was: Section 2: columns block 80 pallet positions on 4 rows
  now: Columns block 80 pallet positions on R2–R3, R4–R5, R6–R7, R8–R9 (Section 2) — Fix: slide the rows clear of the columns, or Mark as OK to accept the loss.
- chips: now problem-mark "hits 5 columns"; problem-mark "hits 5 columns"; problem-mark "hits 5 columns"
- marks: {"blocked-face":57,"upright-conflict":15} → {"blocked-face":57,"upright-conflict":15,"problem-mark":3}
- lane BOM: [] → ["Drive-in · Standard:Upright[5 ft 8 in]=6,Rail arm[]=32,Rail[7 ft 9 in]=16,Top tie[46 in]=4,Back tie[46 in]=8,Floor guide[7 ft 9 in]=4"]
**crowded-horizontal**
- was: Row 1, section 1: 4 columns stand on upright frames — a wall column: re-run Fill or Generate on this area to fix it
  now: R1 hits columns A1, B1, C1 and D1 — Fix: re-run Fill or Generate on this area (a wall column), or slide R1 2' 6" right.
- was: Row 4, section 1: 5 columns stand on upright frames — a wall column: re-run Fill or Generate on this area to fix it
  now: R6–R7 hits columns A3, B3, C3, D3 and E3 — Fix: re-run Fill or Generate on this area (a wall column), or slide R6–R7 1' right.
- was: Row 7, section 1: 5 columns stand on upright frames — a wall column: re-run Fill or Generate on this area to fix it
  now: R11 hits columns A5, B5, C5, D5 and E5 — Fix: re-run Fill or Generate on this area (a wall column), or slide R11 2' 3" right.
- was: Section 1: columns block 148 pallet positions on 6 rows — a wall column: re-run Fill or Generate on this area to fix it
  now: Columns block 148 pallet positions on 6 rows (Section 1) — Fix: re-run Fill or Generate on this area (a wall column), or slide the rows clear of the columns, or Mark as OK to accept the loss.
- was: Section 2: columns block 80 pallet positions on 4 rows
  now: Columns block 80 pallet positions on R2–R3, R4–R5, R6–R7, R8–R9 (Section 2) — Fix: slide the rows clear of the columns, or Mark as OK to accept the loss.
- chips: now problem-mark "hits 4 columns"; problem-mark "hits 5 columns"; problem-mark "hits 5 columns"
- marks: {"blocked-face":57,"upright-conflict":14} → {"blocked-face":57,"upright-conflict":14,"problem-mark":3}
**crowded-vertical**
- was: Row 1, section 1: a column stands on an upright frame — a wall column: re-run Fill or Generate on this area to fix it
  now: R1 hits column A1 — Fix: re-run Fill or Generate on this area (a wall column), or slide R1 9" down, or remove bay 1.
- was: Aisle between rows 7 and 8, section 1: 9' 6", needs 10' 6" to pick — 176 pallet positions lost
  now: R13–R14 aisle is too narrow to pick: 9' 6", needs 10' 6" (176 pallet positions lost) — Fix: move R14–R15 1' right. **[Fix button]**
- was: Section 1: columns block 208 pallet positions on 10 rows — a wall column: re-run Fill or Generate on this area to fix it
  now: Columns block 208 pallet positions on 10 rows (Section 1) — Fix: re-run Fill or Generate on this area (a wall column), or slide the rows clear of the columns, or Mark as OK to accept the loss.
- chips: now problem-mark "hits column A1"
- marks: {"blocked-face":78,"upright-conflict":1} → {"blocked-face":78,"upright-conflict":1,"problem-mark":1}
**lane-drive**
- was: Drive-through rack 1: ENTRY face has 9' 9" in front (a column) — needs 10' 6"; works as drive-in only
  now: T1 works as drive-in only: its top ENTRY has 9' 9" clear — Fix: move T1 9" down to use both ends. **[Fix button]**
- chips: was lane-face "9' 9"" — now lane-face "9' 9" · needs 10' 6""
- lane BOM: [] → ["Drive-in · Standard:Upright[20 ft 8 in]=30,Rail arm[]=192,Rail[21 ft 8 in]=32,Top tie[46 in]=24,Back tie[46 in]=16,Floor guide[21 ft 8 in]=8","Drive-through · Standard:Upright[20 ft 8 in]=30,Rail arm[]=192,Rail[21 ft 8 in]=32,Top tie[46 in]=24,Floor guide[21 ft 8 in]=8"]
**lane-flow**
- lane BOM: [] → ["Pallet flow · Standard:Upright frame[15 ft × 17 ft 4 in]=24,Beam[46 in]=54,Roller track[17 ft 4 in]=36,Speed controller[]=72,Pallet stop[]=18,Entry guide[]=36"]
**lane-push**
- lane BOM: ["Push-back racking:Upright frame[15 ft × 8 ft 8 in]=16,Row spacer[0 in]=16,Beam[46 in]=54,Rail set[4 deep]=18,Cart[]=54,Entry guide[]=12,Anchor[]=64"] → ["Push-back · Standard:Upright frame[15 ft × 8 ft 8 in]=16,Row spacer[0 in]=16,Beam[46 in]=54,Rail set[4 deep]=18,Cart[]=54,Entry guide[]=12,Anchor[]=64"]
**lanes-horizontal**
- was: Drive-through rack 1: ENTRY face has 0" in front (the wall) — needs 10' 6"; works as drive-in only
  now: T1 works as drive-in only: its bottom ENTRY has 0" clear — Fix: make 10' 6" of room at its bottom end to use both ends.
- chips: was lane-face "0"" — now lane-face "0" · needs 10' 6""
- lane BOM: [] → ["Drive-in · Standard:Upright[5 ft 8 in]=18,Rail arm[]=96,Rail[20 ft]=16,Top tie[46 in]=12,Back tie[46 in]=8,Floor guide[20 ft]=4","Drive-through · Standard:Upright[5 ft 8 in]=18,Rail arm[]=96,Rail[20 ft]=16,Top tie[46 in]=12,Floor guide[20 ft]=4"]
**mezzanine**
- was: Mezzanine — Stair 1: needs a 3 ft clear landing at its foot (a rack is there)
  now: Stair on M1 is too close to R2: 6" clear, needs 3' — Fix: drag the stair to another edge, or move R2 2' 6" away.
- was: Mezzanine — Pallet gate 1: its face aisle is 0" (column) — the truck needs 10.5 ft
  now: Pallet gate on M1 is too close to column D2: 0" clear, needs 10' 6" — Fix: drag the gate to another edge, or move M1 10' 6" down.
- chips: now problem-mark "0" · needs 10' 6""; problem-mark "6" · needs 3'"
- marks: {} → {"problem-mark":2}
**older-horizontal**
- was: Row 1, section 1: 5 columns stand on upright frames — a wall column: re-run Fill or Generate on this area to fix it
  now: R1 hits columns A1, B1, C1, D1 and E1 — Fix: re-run Fill or Generate on this area (a wall column), or slide R1 2' 3" right.
- was: Row 4, section 1: 5 columns stand on upright frames — a wall column: re-run Fill or Generate on this area to fix it
  now: R6–R7 hits columns A3, B3, C3, D3 and E3 — Fix: re-run Fill or Generate on this area (a wall column), or slide R6–R7 1' right.
- was: Row 7, section 1: 5 columns stand on upright frames — a wall column: re-run Fill or Generate on this area to fix it
  now: R11 hits columns A5, B5, C5, D5 and E5 — Fix: re-run Fill or Generate on this area (a wall column), or slide R11 2' 3" right.
- was: Section 1: columns block 148 pallet positions on 6 rows — a wall column: re-run Fill or Generate on this area to fix it
  now: Columns block 148 pallet positions on 6 rows (Section 1) — Fix: re-run Fill or Generate on this area (a wall column), or slide the rows clear of the columns, or Mark as OK to accept the loss.
- was: Section 2: columns block 80 pallet positions on 4 rows
  now: Columns block 80 pallet positions on R2–R3, R4–R5, R6–R7, R8–R9 (Section 2) — Fix: slide the rows clear of the columns, or Mark as OK to accept the loss.
- chips: now problem-mark "hits 5 columns"; problem-mark "hits 5 columns"; problem-mark "hits 5 columns"
- marks: {"blocked-face":57,"upright-conflict":15} → {"blocked-face":57,"upright-conflict":15,"problem-mark":3}
**older-vertical**
- was: Row 1, section 1: a column stands on an upright frame — a wall column: re-run Fill or Generate on this area to fix it
  now: R1 hits column A1 — Fix: re-run Fill or Generate on this area (a wall column), or slide R1 9" down, or remove bay 1.
- was: Section 1: columns block 208 pallet positions on 10 rows — a wall column: re-run Fill or Generate on this area to fix it
  now: Columns block 208 pallet positions on 10 rows (Section 1) — Fix: re-run Fill or Generate on this area (a wall column), or slide the rows clear of the columns, or Mark as OK to accept the loss.
- chips: now problem-mark "hits column A1"
- marks: {"blocked-face":52,"upright-conflict":1} → {"blocked-face":52,"upright-conflict":1,"problem-mark":1}
**shelving**
- lane BOM: ["Shelving racking:Post[7 ft]=30,Long beam[48 in]=120,Short beam[24 in]=75,Deck[48 × 24 in]=60"] → ["Shelving · Standard:Post[7 ft]=30,Long beam[48 in]=120,Short beam[24 in]=75,Deck[48 × 24 in]=60"]
**walls-racks**
- lane BOM: ["Push-back racking:Upright frame[5 ft × 8 ft]=3,Upright frame[5 ft × 12 ft]=3,Row spacer[0 in]=6,Beam[46 in]=24,Rail set[5 deep]=8,Cart[]=32,Entry guide[]=4,Anchor[]=24","Cantilever racking:Column[12 ft]=4,Arm[3 ft · Straight]=24,Base[7 ft]=4,Brace[4 ft]=3,Anchor[]=8","Shelving racking:Post[7 ft]=10,Long beam[48 in]=40,Short beam[24 in]=25,Deck[48 × 24 in]=20"] → ["Drive-in · Standard:Upright[5 ft 8 in]=18,Rail arm[]=96,Rail[20 ft]=16,Top tie[46 in]=12,Back tie[46 in]=8,Floor guide[20 ft]=4","Push-back · Standard:Upright frame[5 ft × 8 ft]=3,Upright frame[5 ft × 12 ft]=3,Row spacer[0 in]=6,Beam[46 in]=24,Rail set[5 deep]=8,Cart[]=32,Entry guide[]=4,Anchor[]=24","Cantilever · Standard:Column[12 ft]=4,Arm[3 ft · Straight]=24,Base[7 ft]=4,Brace[4 ft]=3,Anchor[]=8","Shelving · Standard:Post[7 ft]=10,Long beam[48 in]=40,Short beam[24 in]=25,Deck[48 × 24 in]=20"]
**zone-lane**
- was: Drive-in rack 1: inside the Staging by 3' 10"
  now: D1 is inside the Staging by 3' 10" — Fix: move D1 3' 10" left. **[Fix button]**
- was: Drive-in rack 1: ENTRY face has 0" in front (a zone) — needs 10' 6"
  now: D1 ENTRY faces a zone: 0" clear, needs 10' 6" — Fix: flip the entry, or move D1 10' 6" up.
- chips: was lane-face "0"" — now lane-face "0" · needs 10' 6""; problem-mark "inside the Staging by 3' 10""
- marks: {"rack-overlap":1,"lane-faces":1} → {"rack-overlap":1,"lane-faces":1,"problem-mark":1}
- lane BOM: [] → ["Drive-in · Standard:Upright[5 ft 8 in]=30,Rail arm[]=192,Rail[20 ft]=32,Top tie[48 in]=24,Back tie[48 in]=16,Floor guide[20 ft]=8"]


### Tests (Parts A and B)

**`CK_checkFixes.test.js` (17 unit tests):**
- **A3:** the gate's full aisle — 9 ft flagged, 10′ 6″ clear, 10′ 5″ flagged, a smaller truck aisle its own.
- **What, where and fix** on every rack item of the demo and every fixture.
- **The brief's examples in shape.**
- **Two ways means the text only.**
- **Fix:** exactly the stated move with one undo — a narrow aisle, an overlap, a rack in a zone, a flip — and undo.
- **A click** selects the rack its fix moves; a gate or a stair selects its mezzanine with that part picked, and its pulse
  beats once.
- **Every warning type draws its marker:** an aisle chip with what it needs, a lane face, a gate, a stair landing, a door
  clear space, an overlap, a column hit, a rack in a zone.
- **Mark as OK hides the marker** (and Undo mark brings it back).

**Kept tests, their expectations updated** (rules changed: message wording, red at either grade, no dashed box):
- Unit: PC, PF_pushbackFrames, rackOpsDeck, LC, NA, ZF, RL, AW, AA, RG, CX, AX, RW, CA, R3, LB, LZ.
- REG: pushback-config, pushback-frames, double-deep, equip-column-marks, equip-vna-exact, section-check, xaisle-check,
  xaisle-way-in, wall-columns, r2-face-aisle, r3-drive-in-only, r9-mezzanine, rack-types-same (its snapshot's Check lines
  only).

**New REG tests (real clicks):**
- **REG-bom-setups-check-fix:** a drive-in in a staging zone.
  - The chips are on the plan.
  - Check shows a Fix on the zone item and the text only on the entry item.
  - A click selects D1.
  - Fix moves it exactly 3′ 10″, one undo, Ctrl+Z / Ctrl+Y.
  - Mark as OK hides the entry chip.
- **REG-bom-setups-gate:**
  - GATE and STAIR, the 4 px bar, the handrail on the edge, the gapped cross;
  - the gate and landing markers;
  - the click picks the gate, then the stair;
  - the PDF prints the markers;
  - Mark as OK.
- **REG-bom-setups-messages:** five fixtures' Check items all read what / where / fix; the narrow aisle's Fix.
- **REG-basics-check-fix** (in REG-basics, hard fails on both REG-basics fixtures): the pointer, the click does the stated
  move, one undo, redo, the item leaves the list, Tab + Enter.

### Full suite

`npm test` on bom-setups (A + B + C merged): **128 files, 4,819 / 4,819 passed.**

### Screenshots (`bom-setups/`)

- `b-zone-drivein-check.png`: the zone chip and the ENTRY chip; Check with its Fix button.
- `b-mezzanine-plan.png`: the gate and landing arrows, GATE, STAIR, the handrail, the gapped cross.
- `b-mezzanine-gate-picked.png`: the gate's Check item clicked, the mezzanine selected with its gate picked.
- `b-narrow-aisle-check.png`: crowded-vertical's narrow aisle; Check with its Fix.
- `b-column-hits-check.png`: "hits 5 columns" chips beside the rows; Check's column items.
- `b-carton-face-check.png`: the carton flow LOAD chips; Check with the Fix.

---

## Part C — dealer setups for the BOM: done

Built on branch `bom-setups-c` (merged into bom-setups).

**The mockup:** `design/setups-mock.png` is not in the repo or anywhere on this computer. Part C is built from the brief's
words. Nothing was force-added for it. When the mockup comes, the editor's layout may need a pass against it.

### What a setup is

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

### The Standard setups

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

### Storage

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

### The editor (`studio/SetupsEditor.jsx`)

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

### The rack card

**Every rack of the 8 types has a BOM block with a Setup list:**
- LaneCard, CantileverCard, CartonFlowCard and MezzanineCard: a BOM block at the end of the card.
- Shelving: inside its fields.

The list shows the type's setups (Standard first, the default marked), then Edit setups…. Picking one is one undo. There are
no per-rack overrides.

### The BOM tab and the exports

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

### Rule 7 — bom-setups (6be4b4b) / bom-setups-c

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

### Tests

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

### Screenshots (`bom-setups/`)

- `editor.png`: Dealer A (the worked example) — its lines, the X-brace band "over 12 ft use 3", and the Preview of C1 with
  prices and totals.
- `editor-discard.png`: a count of -6 with its inline error, and Esc's Discard bar.
- `card-setup-list.png`: C1's card with the Setup list open, attached to its field (above it — no room below).
- `bom-tab.png`: the BOM tab with Cantilever · Standard (C2) and Cantilever · Dealer A (C1), prices, Section total and Layout
  total.

## Questions for PP

**Part C:**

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

**Parts A and B:**

6. **Lengths in messages and chips** use the app's own format (9' 2", or metric), not the brief's spelled "9 ft 2 in" — so
   the Check list reads the same as every other label. Keep it, or spell them out?
7. **A chip too long for its gap** (an aisle running up the page, its chip laid across it) shows the width alone, red, as
   before; Check says what it needs. Acceptable, or should it go on two lines?
8. **Under-pick aisles turned red** (were amber), per "only problems turn red". Keep the amber for lost-positions-only?
9. **Fix only when one way works:** a drive-in 2 ft off a wall with open floor behind it can be flipped or moved, so it gets
   the text only. Would you rather the button pick one (the flip)?
10. **The column-hit chip** reads "hits 5 columns" past two (Check lists them). Fine?
11. **The PDF prints the markers with the Checks layer** (there is no separate Check print switch in the code). Right?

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
