# pb-round2: push-back, round 2

Branch `pb-round2` from `pb-round`. It was run unattended.

## 2. The push-back elevation was wrong

**Before the fix.** I checked a new layout in the browser: a building, a push-back, and its Pallet height changed to 60.
- **The card's Elevation button:** it opened the push-back's own panel, with its front and side views, and the 60″ pallets
  showed. But the panel had no ceiling, sprinkler or max load lines and no "Above the ceiling" flag. Its labels also
  followed the canvas text model, not the beam elevation's label sizes.
- **The Elevations tab, with the push-back selected:** it showed the beam racks' default elevation ("5 levels · 48×40",
  one 96″ bay, 2 pallets, Main · 0 bays). It ignores the selection, so no push-back change ever showed there. **This is
  what PP saw.**
- Screenshots: `before-card-elevation.png` and `before-elevations-tab.png`.

**After the fix.**
- **One drawing in both places** (`racks/pushbackElevation.js`).
  - The Elevations tab, while a single push-back is selected, shows it on the tab's own sheet, with the side view under
    the front view, titled `P1 · Push-back · <setup>`. It also has "Print in PDF" and a "Side by side" button that opens
    the card's panel.
  - With nothing selected, a beam rack selected or anything else, the tab is exactly as before.
- **Style:** the beam elevation's palette, line weights and label sizes (10 label units at the card's 9 px; full screen
  and the PDF scale it up).
- **The building, as the beam elevation draws it:** the dashed ceiling ("assumed" when not set), and the max load line
  and band. When the top load is above the ceiling or within 18″ of the sprinklers, it turns red with "Above the ceiling"
  or "Within 18″ of sprinklers". It is never checked against an assumed ceiling.
- **Top of load:** a dimension on the left, as on the beam elevation.
- **Live:** every card change redraws both places at once.
- **PDF:** the sheet is unchanged, with its scale, when Print in PDF is on.
- **The Text panel row "Elevation labels" is removed.** The labels now use the beam elevation's sizes, as asked.
- Screenshots: `after-card-elevation.png`, `after-elevations-tab.png`, `hc-*.png`.

## 1. The setups editor opens on the right type

- **From a rack card (Edit setups…):** the rack's own setup is selected.
- **From the BOM tab (Manage setups):** the editor opens on the first rack type in the BOM's order that has a rack in the
  layout, with that rack's setup selected.
- **The left list:** only the rack types in this layout, then a closed **Other types** group holding the rest. It opens
  by itself when the setup shown or a search needs it.
- **+ New setup and Duplicate:** they make a setup of the type that is open, never another. It is saved at once,
  selected, scrolled into view, and its Name is focused and selected. New setup used to make an unsaved draft.

## 3. Pallet size reads depth × width

- **Where:** `48 × 40` on the card field, its list (48 × 40, 42 × 42, 40 × 48, 48 × 48), what you type, and the
  elevation's pallet line.
- **Saved racks:** they keep their real width and depth; only the order shown changed.
- **BOM:** the push-back BOM shows no pallet size, so nothing changed there.

## 4. Beam height

- **The field:** "Beam height (in)" on the card after Pallet height, 4 in by default, with a list of 3 to 6. It is one
  undo and never changes the rack's size.
- **Elevations:** the beams are drawn that deep. The carts keep a fixed 5″.
- **Check:** the beam's own height doesn't move the top of load, because beam heights are to the top of the beam as on
  the beam racks. So it feeds Check through the **opening** (my reading of "the clear height check"). When the level
  spacing less the beam is shorter than the pallet, Check warns, for example: "P1 pallets don't fit between its levels:
  4' 8" open (5' spacing less the 4" beam), needs 4' 10" — Fix: raise the level spacing to 5' 2" or more, or lower the
  pallet height to 4' 8"."
- The drawing marks those levels "Doesn't fit". The top-of-load check against the clear height and sprinklers is as
  before.

## Rule 7: pb-round compared with pb-round2, demo file and every fixture

| | demo | 15 fixtures |
|---|---|---|
| Rack positions and sizes, positions, usable | same | same |
| BOM (beam and setup sections) | same | same |
| Check items (kinds, grades, text) | same | same (no default push-back trips the new opening check) |
| Plan chips and marks | same | same |
| Beam racks' Elevations tab drawing (nothing selected) | identical SVG | identical SVG |

## Tests

- **New unit tests, `PB2_pushbackRound2.test.js` (8):**
  - the building lines;
  - "Above the ceiling" and the sprinklers;
  - a pallet change redraws the pallets and the top of load;
  - the tab and the panel draw the same parts;
  - depth × width;
  - Beam height, and the opening warning.
- **New click tests:**
  - **REG-pb2-tab:** the tab shows the push-back. Pallet size 48 × 42 and Pallet height 54 change the drawn pallets and
    the top of load, in the tab and the panel. With nothing selected, the beam tab returns.
  - **REG-pb2-beam-tab:** a beam rack selected shows the beam tab.
  - **REG-pb2-setups:** the card opens the editor on its setup; layout types only, with Other types closed; New setup and
    Duplicate; the BOM tab on a mezzanine layout.
- **Kept tests with updated expectations:**
  - REG-pb-card (Beam height in the order; 48 × 40);
  - REG-pb-elevation (the beam label sizes in place of the Text panel row);
  - PB (Top of load; depth × width; label sizes);
  - FU (the text types back to before).

## Questions for PP

1. Beam height feeds Check through the opening (a pallet too tall for its level). Did you instead mean that beam heights
   are measured to the beam's underside, so the beam adds to the top of load?
2. The Elevations tab shows the side view under the front view because the card is narrow. "Side by side" opens the
   wider panel. Is that enough?
