# dealer-fixes-a: what a dealer hit on selective racking

Branch `dealer-fixes-a` from master (8297656). Run unattended. Each bug was reproduced in a real browser first.

## 1. Bays on several rows

- **Seen:** 3 rows, Row group, Bays 1 (horizontal and vertical layouts): only the edited row went to 1 bay. The app said "These 3 rows were changed in different ways".
- **Cause:** the first edit after Generate also brings every rack's level count up to its elevation's, so every row read as changed.
- **Now:** Bays typed on a Row group sets exactly that many bays in every row of it, longer or shorter, in one undo step. The Row group's other edits are no longer blocked by the level count either.
- Fill's area dragged smaller was checked too: it already removed the extra rows and bays.

## 2. A second building

- **Seen:** the copied building selected, its floor dragged: the canvas moved (floor was only for panning or a box).
- **Now:** with two buildings or more, a selected, unlocked building is dragged by its floor as by its walls, with Pan and with Select. A cross-aisle in it too; a click there still picks the cross-aisle.
- It snaps onto the other building's outer walls, side by side or in line. Alt turns that off. One undo.
- With one building on the plan, its floor works as before.
- A copied building keeps its aisle labels, its rows and its Fill areas. Before, its aisle labels were missing and it had more rack lines than the original.
- Regenerate works on the selected building, and says which one.

## 3. One column

- **Seen:** a second click on a column selected the whole grid, and Delete took every column. After one click Delete refused. With the Pan tool one click already took the whole grid.
- **Now:** a click is always that column. Delete deletes only it, in one undo step, and its red marks go. Shift+click adds columns; a box on the floor that touches only columns selects them.
- A deleted column stays deleted when the gridlines are edited or the building is resized. The card has Restore.
- The whole grid: Delete column grid in its card, or Esc, then Delete.
- Columns that Generate locked can be deleted this way. A lock set by hand still holds.

## 4. Pallet positions per building

- Nothing selected: each building's positions and usable, and the total. A click on one selects it.
- A building selected: its own positions, usable and lost.
- The BOM tab, CSV, xlsx and the PDF's BOM sheet list each building's positions and its parts.
- One building: everything as before.

## 5. Labels at a bigger size

- **Seen:** at 48 in the aisle widths of a vertical layout jumped above the building; at 72 in a horizontal one's went off its left side.
- **Now:** a width stays centred in its aisle at any size. Too long to lie across, it is turned along the aisle. The PDF is the same.
- Row numbers were already 18 in and already followed the Text panel, but at 48 in every second number was left out. Now all are there: the ones without room stand a step further out.

## Rule 7: master compared with dealer-fixes-a

| What was compared (the demo file and all 15 fixtures) | Differences |
|---|---|
| Positions, usable, lost | none |
| Check items, marks, aisle labels' words | none |
| Rack positions and sizes | none |
| BOM | none |

With two buildings the totals are shown per building (item 4). The layout total itself is unchanged.

## Tests

- New: `DF_dealerFixesA.test.js` (48) and the click tests REG-df-bays, REG-df-building, REG-df-column, REG-df-positions, REG-df-labels.
- Expectations moved to the new rules (no test removed): REG-7a-column, REG-column-pick (a column can be deleted), CX-one, CX-clear (a width stays at its centre).
- Full suite: 136 files, 5,021 tests. One failed (a check on the order of lines in the source); the line was reordered and it passes, with the click tests for this round run again.

## Hand-check (new empty layout, screenshots in `docs/reports/dealer-fixes-a/`)

All 6 steps passed: 3 rows to 1 bay and back, one column deleted, aisle widths at 72 in, a copied building dragged by its floor, the copy regenerated vertical (4,272 and 4,104, total 8,376), each building's own count and the BOM.

## How unclear points were read

- "The column grid's own controls": the new button in its card, and Esc then Delete as before.
- With Pan, dragging the floor of a building that is not selected still pans.
