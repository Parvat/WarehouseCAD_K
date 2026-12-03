# pb-round7: push-back, round 7

Branch `pb-round7` from `pb-round6` (a13b352). Run unattended.

## 1. The install table fits the narrow panel

- **Narrow panel (Elevations tab, Side):** one row per upright line (A, B, C …), one column per level (L3, L2, L1). It never scrolls sideways.
- The sheet now scrolls down inside the card, and the header row stays in view. Before, the card cut off whatever did not fit.
- **Side by side:** as before (rows = levels, columns = upright lines).
- **PDF installer sheet:** as before. A table wider than the sheet goes on in a second block under the first, with the Level column repeated.
- Typing over a cell, the bold changed state and the reset × are the same code in both layouts.

## 2. The ceiling, as on the selective elevation

- The selective elevation's own ceiling drawing was moved into one shared piece (`utils/elevationDrawing.js` `ceilingKit`), and the push-back's front and side views now use it: the Ceiling label and dashed line, the max load height with its band and label, the free height.
- The top of load moved to the far left under the free height, as on selective (it was on the right of the front view). The side view has it too.
- The ceiling is drawn behind the rack, as on selective (it was over it).
- The caption text about the ceiling is gone.
- A top load that is too high: red pallets with "Above the ceiling" (or "Within 18″ of sprinklers") on them, and the red "over" height. Before, the words were above the drawing. "Level 1 to 2 doesn't fit" stays above the drawing.

## Rule 7: pb-round6 compared with pb-round7, the demo file and all 15 fixtures

No differences: Check, chips, marks, capacity, usable, rack sizes, BOM, and the selective elevation's drawing (exact markup). The selective drawing was also compared item by item with the old code over many types, ceilings, views and sizes: identical.

## Tests

- New: `PB7_pushbackRound7.test.js`; click test REG-pb7-table.
- Expectations moved to the new rules (no test removed): PB2, PB3, PB4, REG-pb-elevation, REG-pb2-tab, REG-pb3-views, REG-pb3-install, REG-pb4-side.
- Full suite: 135 files, 4,963 tests, all passed.
