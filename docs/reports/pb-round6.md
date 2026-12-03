# pb-round6: push-back, round 6

Branch `pb-round6` from `master` (91501d4). Run unattended.

## 1. Old push-backs rebuild their chain

- A push-back saved before the depth chain now rebuilds its chain when Deep or the pallet depth changes, with "Chain rebuilt for 5 deep." and one undo.
- Its depth becomes Deep × the pallet depth. Any other edit keeps its saved frames and size.

## 2. A pallet that does not fit is drawn whole

- **Plan:** the slot keeps its real depth (48 in) and its place from the front, hanging past the back line, with a full red X. The note "overhangs 6"" sits beside it, clear of the other labels.
- **Side view:** the same pallet whole, outlined red, with the same note.
- The rack's outline, posts and dimensions stay at the chain's depth.
- The overhang is in the selection box, the handles, the hover outline, the click and the box select. A rack that really stands there is picked first.
- One note per rack: how far its last pallet hangs over.
- The overhang does not count in the aisle widths, the overlap check or the wall check (see the question).
- Marking Check's chain warning as OK hides the note; the X stays.

## 3. One usable number

- The card head and the plan badge now take off every position the layout total takes off (`generate/usableCapacity.js` `rackPositionsLost`): the chain, a zone, an overlap, a short face aisle, a column.

## 4. Max deep

- Max deep (6) is beside Frame depth and Max spacer, and is saved with Use as default. It can be 2 to 20.
- More typed in Deep: "Push-back is set to max 8 deep (change in Max deep)." The rack goes to the max.
- Max deep set below a rack's Deep: the rack keeps its Deep until Deep is changed, and the note shows.

## Rule 7: master compared with pb-round6, the demo file and all 15 fixtures

No differences in Check, chips, marks, capacity, usable, rack sizes, BOM, pallet slots, elevations, card heads or badges. No push-back there has lost positions (lane-push P1 and P2 36 PAL each, walls-racks P1 40 PAL), so there is none to list.

## Tests

- New: `PB6_pushbackRound6.test.js`; click tests REG-pb6-old, REG-pb6-overhang, REG-pb6-usable, REG-pb6-maxdeep.
- Expectations moved to the new rules (no test removed): PB2, PB5, PC, PF, REG-r4-push-back, REG-pb-elevation, REG-pb5-deep.
- Full suite: 4,950 tests, 4,948 passed. The 2 failures were REG-r4-push-back (both orientations) expecting a saved rack's old depth; moved to the new rule, and it passes with the other push-back click tests (62 of 62). The app code did not change after the full run.

## Question for PP

1. Should the overhang count when the app measures the aisle or the wall behind the rack?
