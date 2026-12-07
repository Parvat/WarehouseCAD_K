# dealer-fixes-a, round 4: every column is part of the grid (design/columns.png)

## A. Answers and leftovers
- **A1 and A2** were already done in round 3b (a90780c, merged). Single columns are deleted with their building. Delete or Cut on a building takes everything in it, and one Ctrl+Z brings it all back.
- **A3** was done in d2586f8. The old "Column / Pillar" is gone from the library, and a saved one loads as a Column. No new red marks on the demo file or any fixture, because none of them has a pillar.

## B. Every column is part of the grid (`utils/gridJoin.js`)
- **Placing:** a column placed by hand joins the grid of the building it stands in. This covers the Column tool, its Row, a paste, Repeat, and a column dragged on its own.
  - If it lines up with a line (within the 12 px snap), it joins that line.
  - If not, it starts a new line in its place in the order, lettered or numbered, with its bubble and its dimension. The other spots on a new line are marked as not columns (`removedCols`).
  - A building with no grid gets one.
  - New lines land on whole inches.
  - With Alt held, the column stays exactly at the pointer.
- **Moving or deleting:** a column can be moved or deleted on its own. Deleting the last column of a line removes the line, its bubble and its dimension, and the lines re-letter in order. Deleting the last column of all removes the grid.
- **On load:** saved single columns and old pillars join their building's grid (within 3 inches). The demo file and the 15 fixtures have none, so none of them changes.
- **Readings to note:**
  - A pillar of another size takes the grid's column size when it joins.
  - A column outside every building stays a column of its own.
  - The card's "Deleted columns · Restore" also counts the empty spots on a new line. Restore would fill them.

## C. Placing a column: one clean guide (panel 1)
- One thin dashed green line to the column it lines up with, and ONE distance, to that column. Example: C to the new one, 12′-0″.
- The wall distance shows only when nothing lines up.
- The distance is a thin line with plain blue text on white.
- A new line's bubble (D) shows faintly at its place before the drop.
- This replaces round 3's four distances.
- A Row shows one spacing dimension.

## D. Choose what to select (panel 2)
- **The bar:** a click on a column shows Select · Column | Row ↔ | Line ↕ | Whole grid, with Column chosen first. A row or a line is outlined by one box.
- **Acting on the choice:**
  - Delete, Copy, Cut and Repeat act on what is chosen.
  - Whole grid is the grid itself, so Delete takes the grid.
  - The Move switch shows for Row, Line and Whole grid.
- **Esc:** steps back from Whole grid to Line, Row, Column, then nothing.
- **Tab:** to a column under a rack, Tab now picks that column, never the whole grid.
- **Rule change (CLAUDE.md rule 10):** a column dragged with Column chosen moves on its own. A line moves when Row or Line is chosen, or when its bubble is dragged, following This line | All after. Before, a column drag always moved its line. Tests that dragged a column to move its line now choose Line or Row first.

## E. Repeat (panel 3)
- **The bar (column, row or line):** Repeat, then ↓ ↑ ← →, Spacing and Count.
  - Spacing starts at the grid's gap in that direction, else 25 ft.
  - Count starts at 1.
- **While editing:** faint copies show where they will land, with one spacing dimension.
- **Placing:** Enter or Done places them with one undo, and they join the grid. Esc cancels.
- **Outside the building:** if any copy would land outside, the copies are refused. They show red and the notice gives the reason.

## PP's answers (round 4b)
1. A single column drags on its own, and a line moves only with Row or Line chosen. Kept as built.
2. The spots on a line started by a placed column are no longer Deleted columns. They are `emptyCols`: never counted, never restored. Only columns really deleted (`removedCols`) count and come back with Restore. Tests: REG-df4-restore, and OF (a placed column's line).
3. An old pillar keeps its own size when it joins the grid. A column can have a size of its own (`colSizes`), drawn, checked and kept through line edits. A column from the Column tool takes the grid's size. Test: OF (a 2 × 1 ft pillar is a 2 × 1 ft column, saved and loaded again).

## Rule 7
| File | Hand-placed or pillar columns | Grid after load | Positions, BOM |
|---|---|---|---|
| demo and all 15 fixtures | 0 | identical | unchanged (OF_oldFiles) |

## Tests
- **New:** REG-df4-join, -select, -repeat and -move-alone, on two fixtures each.
- **Updated for the new rules (kept):**
  - REG-7a-column, REG-column-pick, REG-colgrid-annot and -nobar: Esc steps back a level.
  - REG-column-lines, REG-colgrid-bubble and -rules, REG-df2-column-move and REG-df3-move-switch: they choose Line or Row before dragging.
  - REG-df2-column, REG-df3-column-guides, REG-df3-column-row and REG-df-pillar: a placed column joins the grid.
  - REG-basics (Structural, Column): the grid is what the Column tool makes.
  - OF_oldFiles: pillars join the grid.
