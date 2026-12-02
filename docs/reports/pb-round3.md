# pb-round3: push-back, round 3

Branch `pb-round3` from `pb-round2`. It was run unattended.

**The mockup `design/pb-elevation-install.png`** came after the first pass. It is now in the repo (force-added) and the drawing
was given a pass against it:
- **Front view:**
  - on the left, the frame height and a chain of level 1's height, then each gap (8″ · 5′-0″ · 4′), all turned along
    their lines; each is clickable to type;
  - the top of load on the right, red when it tops the ceiling;
  - "Lane" and the overall width below;
  - the caption "Pallet 48 × 40 × 54 in · beam 4 in · - - - ceiling 13′-0″".
- **Pallets above the ceiling:** pink with a red outline.
- **Side view:**
  - "LOAD · PICK →" over the front;
  - the frame height on the left;
  - "13′-0″ · 3 deep", "8′-8″ · 2 deep" and "22′-2″ overall" below;
  - the caption "Spacer 6″ between frames · carts under back pallets";
  - thick rails through the beam squares.
- **The install table** sits on the white sheet in plain inches (128″ …), titled "INSTALL HEIGHTS · top of beam from
  floor", with the note "Rounded to the 2″ hole pitch · rise 12″ over 22′-2″ (about ½″ per ft)".
- **Kept from the brief, where the mockup differs:** the Front | Side switch in the narrow panel (the mockup stacks both
  views). Long problem messages are shortened ("Level 2 pallets don't fit"; Check gives the numbers) and go one per line
  when they don't fit across.

Hand-check screenshots are in `pb-round3/`.

## 1. The elevation, redrawn

- **Labels stay off the drawing.** No label sits on a post, beam, pallet or another label; a test checks every view.
  - Left: each beam's height from the floor, and the frame height.
  - Right: the top of load.
  - Below: widths and depths, each with a gap from the rack.
- **The ceiling:** the dashed line, the max load line and the yellow band are drawn. They are explained in the caption
  under each view, for example "Ceiling 13′-0″ · max load 11′-6″". They are never a label on the drawing.
- **A problem is said once, above the drawing:** "Above the ceiling", "Within 18″ of sprinklers" or "Level 1 pallets
  don't fit …". Its pallets get a red outline.
- **The side view, as built from the install heights:**
  - frames as two posts with light bracing, and the row spacer gap at each joint;
  - beams seen end-on as small dark squares at every post, at every level;
  - one rail per level, rising to the back;
  - pallets on the rail, and the carts as thin grey plates under every pallet except the front one;
  - a LOAD · PICK arrow at the front;
  - frame depths with how many pallets deep each frame is, and the overall depth.
- **The Elevations tab:**
  - a Front | Side switch shows one view across the panel's full width, with 10 px labels;
  - the install heights table shows under Side only;
  - the switch remembers the last choice (per browser);
  - "Side by side" opens the wide panel with both views and the table.
- **The PDF:** each push-back sheet is now "Installer sheet · P1", with both views, the install table and the scale.

## 2. Heights edited in the drawing

- **In the drawing:** click any beam height in either view, or the frame height, and type over it (any length form).
  Enter applies with one undo; Esc cancels.
- **On the card:** "Level 1 height", then "Gap to level 2", "Gap to level 3" … replace First beam height and Level spacing.
  A rack saved with one level spacing reads equal gaps, so its beam heights are unchanged.
- **Gaps:** changing a level's height or a gap moves every level above it, and each keeps its own gap (the column grid's
  rule). The total height changes.
- **Hole pitch (new card field, 2 in):** every height typed snaps to it.

## 3. Rise and install heights

- **Rise per ft (new card field, 1/2 in):** each beam's height at each frame line (the front, each joint, the rear) is the
  front height plus the rise times its distance from the front, rounded to the nearest hole.
- **The INSTALL HEIGHTS table** (top of beam from the floor): one row per level from the top down, with Front, Joint …,
  Rear columns, and the note "rounded to the 2″ hole pitch · rise 12″ over 22′-2″ (about 9/16″ per ft)".
- **Typed cells:** any cell can be typed over and is snapped. It shows bold with a small reset ×, and stays until reset.
  Each is one undo.
- **The side view's rails** are drawn from exactly these heights.

## 4. Checks

- **Pallet fit:** at every frame line, the gap less the beam must be at least the pallet height plus 4 in of lift. If it
  isn't, there is a warning per level, for example: "P1 level 1 pallets don't fit at the front: 4' 8" open (5' gap less
  the 4" beam), needs 4' 10" (the 4' 6" pallet + 4" lift) — Fix: raise the gap to level 2 by 2", or lower the pallet height
  to 4' 4"."
- **Top of load:** it uses the rear, highest beam. The height warning's fix allows for that rise: "lower the gaps to … or
  less, or remove a level".

## 5. The Elevations tab with nothing selected

- **Rack-style rows:** under the beam rows, one row per rack style in the layout that isn't a beam rack:
  - "Push-back P1, P2" (racks built the same share a row);
  - "Cantilever C1, C2" and the other types.
- **Clicking a row** shows that style's elevation. Only push-back has a drawing; the other types say "its elevation is not
  drawn yet".
- **Beam rows are unchanged,** including their pencil, menu, Apply and New. Clicking one shows the beam drawing as
  before.
- **When nothing has been picked yet:** if the beam elevation shown isn't used by any rack, the first push-back shows
  instead of it.
- **My reading:** I kept the beam rows' own titles ("5 levels · 48×40 · Main · N bays") rather than renaming them "Beam ·
  3 levels · 48 x 40 (R1–R4)", so they work exactly as today.

## Rule 7: pb-round2 compared with pb-round3, demo file and all 15 fixtures

| | demo | 15 fixtures |
|---|---|---|
| Rack positions and sizes, positions, usable | same | same |
| BOM | same | same |
| Check items | same | same |
| Plan chips and marks | same | same |
| Saved push-backs' beam heights and frame height | — | same (lane-push 0 / 60 / 120, frame 180; walls-racks 0, frame 60) |
| Elevations tab, nothing selected | same | same, except lane-push and walls-racks: their beam elevation is used by no rack, so the push-back shows (item 5) |

## Tests

- **New unit tests, `PB3_pushbackRound3.test.js` (16):**
  - no label on the drawing, in Front, Side and both;
  - the ceiling caption;
  - "Above the ceiling" said once, with red outlines;
  - Front and Side alone, and the side view's parts;
  - saved racks read equal gaps;
  - a typed level moves the levels above it;
  - the hole pitch snap;
  - adding a level;
  - install heights for 3 + 2 frames with a 1/2 in rise;
  - a typed cell and its reset, and the rails following it;
  - the PDF installer sheet;
  - fit with lift;
  - top of load from the rear;
  - rack styles.
- **New click tests:**
  - **REG-pb3-views:** the Front | Side switch, the table under Side, the switch remembered, Side by side.
  - **REG-pb3-edit:** a height typed in the drawing, Esc cancels, one undo, gaps on the card, the hole pitch.
  - **REG-pb3-install:** the table; a typed cell bold with its reset; the PDF installer sheet.
  - **REG-pb3-styles:** the rows, a beam row, a cantilever row.
- **Kept tests with updated expectations:** REG-r4-push-back and REG-lane-fixes-pushback-first (Level 1 height),
  REG-pb-card (the field order), REG-pb-check (the rear top of load and the gaps wording), REG-pb-elevation (the installer
  sheet title), REG-pb2-tab (Front | Side), PB and PB2 (the rear top of load, thin carts, captions, the fit rule).

## Questions for PP

1. The mockup stacks the front and side views in the narrow panel, but the brief asked for a Front | Side switch. I kept the
   switch. Do you want them stacked instead?
2. The Joint column is at the middle of the row spacer. Should it instead be one column for each of the joint's two post
   lines?
3. Only push-back draws an elevation. Which rack type should come next?
