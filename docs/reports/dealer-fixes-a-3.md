# dealer-fixes-a, round 3: PP's four column items

## 1. Deleting a building deletes its column grid
- **What happened:** Delete on a building took the building only (STUDIO.md's old rule: "contents stay"). Its column grid stayed, with its dashed lines and bubbles. A column picked before the delete stayed picked. Cut, and Ctrl+A then Delete, already took the grid.
- **Fixed:**
  - Delete and Cut now take the building's column grids and single columns with it, with one undo. A grid or column whose Columns layer was locked by hand stays.
  - The column pick is cleared.
  - Racks, zones and doors still stay. The notice reads "Building deleted · with its columns · racks and zones kept".
  - Shift+click never adds a second building, because a building is selected alone. Deleting several at once is Ctrl+A, then Delete.
- **On load:** a column grid standing in no building is removed (`orphanGrids`). The demo file and the 15 fixtures have none, so nothing was removed from them.
- **Decided without asking:** single columns standing in the building also go with it, because they are building structure.

## 2. Column guides, and the Column tool's Row
- **Guides:** while a column follows the mouse (the Column tool or a paste), or while one is dragged, the canvas shows:
  - a green dashed line through the gridline or columns it lines up with;
  - blue distance chips to the nearest wall and the nearest column, across and down.
- **How distances are measured:** to the wall's line, the same reference the grid chain uses; and centre to centre between columns. So a number reads the same before and after the click.
- **Drag snap:** a dragged single column now snaps onto gridlines and walls, as it does while placing.
- **The Column tool's bar:** Add column, then Single | Row.
  - Row has Spacing, then Count or Fill to wall.
  - The first click starts the row. The whole row then follows the mouse, across or down, with a spacing chip between each two columns.
  - The second click places them all: single columns, one undo, then the tool goes back to Select.
  - A Count that runs past the wall is refused: the columns outside are outlined red and the bar gives the reason.
  - Esc cancels. A double-click on the tool keeps it on.
  - The settings are remembered in the browser.

## 3. Grid dimension chains further from the wall
- **Order going out from the wall:** wall, gap, chain, gap, bubbles.
- **Spacing, in text heights (so the same in drawing units at every zoom, per Rule 8):**
  - The chain line sits 2¼ text heights off the wall. On the left chain, whose values stand upright, the distance also adds half a value's width.
  - The bubbles sit 1½ text heights past the chain's values and leaders.
- Only the top and the left carry a chain.

## 4. Move: This line | All after "does nothing"
- **Not a code bug:** a drag, and a bay typed in the chain, both follow the switch. This was checked in the browser on a generated layout and on a hand-drawn building with a placed grid.
- **Why PP saw no difference:** PP's chain reads 15′ · 25′ · 25′-7″ · 14′-5″, so they moved line C. C is the last line, so All after has nothing after it to move.
- **Added:** when that happens, a notice says "All after: no line after C to move · line C moves alone".
- **Tests:** both settings, by drag and by a typed bay; the lock; the switch remembered.

## Rule 7
- On the demo file and all 15 fixtures, these are unchanged: objects, pallet positions and BOM lines. No grid without a building was found.
- Labels moved (item 3), the same in every file:

| Label | Old distance from wall | New |
|---|---|---|
| Top chain | 2.00 ft | 3.38 ft |
| Top bubbles | 5.71 ft | 7.97 ft |
| Left chain | 2.00 ft | 3.98 ft |
| Left bubbles | 5.71 ft | 9.17 ft |

## Tests
- **New:** REG-df3-delete-building, -column-guides, -column-row, -chain-out and -move-switch, on two fixtures each.
- **Updated to the new rule (kept):** REG-delete-building (unit and click), and REG-7a-wall.
- **Full suite:** 5,047 passed and 4 failed, all 4 being REG-7a-wall in the four layouts. I updated it, and it then passed in all four layouts. The full suite was not run again after that.

## Hand-check (run in the browser, all passed)
Screenshots: 1-all-after, 2-this-line, 3-guides, 4-row-ghost, 5-chain, 6-deleted.
