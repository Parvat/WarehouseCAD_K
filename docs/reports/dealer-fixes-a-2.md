# dealer-fixes-a, round 2: PP's six items

Same branch, `dealer-fixes-a`. Run unattended. Each item was reproduced in a real browser first.

## 1. Several rows selected show the row fields

- **Seen:** 3 rows selected with a box: the card had only Frame depth.
- **Now:** Bays, Levels, Beam length, Frame depth and Elevation are at the top, for a box, Shift+click or a Row group.
- Different values read Mixed. A value typed is set on every row, one undo step each.
- Rows with other objects: as before.

## 2. Paste ends in Select, a click selects

- **Seen:** while the pasted building was over a rack, clicks did nothing and the app stayed placing it, with Select showing.
- **Now:** one click places a pasted building anywhere, then the tool is Select. Esc cancels with nothing placed.
- A pasted building is selected as one object, not as its 34 parts.
- A press moves an object only past 4 px (it was 6).
- A pasted row is still refused on top of another rack, with the red outline and the reason.

## 3. The ghost

- **Seen:** only the racks were drawn. The pointer was also off the building's centre.
- **Now:** walls, columns, doors, zones, racks, aisle widths and row numbers, faint and at the right size, centred on the pointer.

## 4. Columns

- **Column tool:** Structural, Column (under Column Grid). It snaps to gridlines and walls; Alt turns that off; then Select.
- **Copy one:** Ctrl+C on a column copies that column only.
- A single column stays where it is when the grid is edited, and is dragged on its own even while Generate's lock is on.
- **Move switch** on a column's bar: This line (default) or All after, remembered in the browser.
- CLAUDE.md (rule 10), STUDIO.md and FEATURES.md are updated.

## 5. Ctrl+A

- With several buildings and something in one selected: that building and all in it. Again: the whole layout. The bar says which.

## 6. Building names

- A copy is Building 2, Building 3 …, or "Dock hall (copy)", "(copy 2)". Name is in the building's card; the counts, BOM and PDF use it.
- The card's old Label field was not drawn anywhere. It is the Name now.

## Rule 7: before and after this round

| What was compared (the demo file and all 15 fixtures) | Differences |
|---|---|
| Positions, usable, lost, BOM | none |
| Check items, marks, labels' words | none |
| Column moves (item 4): fixtures with hand-edited grids | none has one |
| Names of copied buildings (item 6) | no fixture has a second building |

## Tests

- New click tests: REG-df2-rows, -paste, -column, -column-move, -select-all, -names. New unit tests in `DF_dealerFixesA.test.js`.
- Expectations moved to the new rules (no test removed): a column has a bar now (REG-column-pick, REG-colgrid-nobar, SBR-contents). The rule 3 tests now run with All after.
- Full suite: 136 files, 5,037 tests. One test failed, in all four layouts: it expected a pasted section to land without a click. Updated to the new paste flow, it passes, run again with this branch's new click tests.

## Hand-check (new layout, screenshots in `docs/reports/dealer-fixes-a-2/`)

All 7 steps passed.
