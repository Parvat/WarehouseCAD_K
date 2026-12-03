# pb-round5: push-back, round 5

Branch `pb-round5` from `pb-round4`. Run unattended.

## 1. Pallets keep their real size

**The plan:**
- A push-back with its own depth chain is drawn at the chain's real depth, as before.
- Its pallet slots are now always the real pallet depth, placed from the front (the LOAD · PICK face). Before, they were
  spread or squeezed over the chain, so 6 pallets in a 138 in chain were drawn about 23 in deep each.
- A slot past the chain's back gets the red X (1.5 px, inside the slot, as for an overlap or a short face) and comes off
  usable.
- Only its part inside the rack is drawn. A slot wholly past the back is not drawn at all; it is still counted as lost.

**Usable:**
- The lost positions are lanes × levels × the pallets deep that don't fit.
- They come off the layout's usable figure (`generate/coverLost.js`, reason "chain", shown under "Other" in the summary's
  "Lost to").
- The card head shows the usable count: "P1 · 3 lanes × 3 deep × 3 levels · 18 of 27 PAL usable".
- The plan's badge on the selected rack shows the same: "3L × 3D × 3 · 18 of 27 PAL usable".
- A rack whose pallets all fit reads "27 PAL" as before.

**The side view:**
- Each pallet is its real depth from the front.
- One past the chain's back is outlined red, cut at the back.

**Not changed:** a push-back saved before the chain is drawn as before. Its derived chain is its pallets' depth stations, so
its pallets always fit.

## 2. Changing Deep rebuilds the chain

- When Deep or the pallet depth changes, a rack's own chain is rebuilt at once from its Frame depth and Max spacer, even if
  it was edited. The rule that kept an edited chain is removed.
- The note "Chain rebuilt for 6 deep." appears under the chips. It clears on the next edit of the rack.
- One Ctrl+Z brings back the old chain and the old Deep together, because the change is one action.
- Rebuild chain stays, for a chain that does not add up for any other reason.
- **My reading:** a push-back saved before the chain keeps deriving its frames on a Deep change, as before, until Rebuild
  chain is clicked. The brief says "rebuild the chain", but doing it on saved racks would also change their size rule and
  11 kept tests of that rule (PF, PC, PB2). See the question for PP.

## 3. Max deep

- Deep stays 2 to 6.
- More than 6 typed: the note "Push-back goes up to 6 deep." shows under the field, and the rack goes to 6.
- The note goes on the next Deep within 2 to 6.

## Rule 7: pb-round4 compared with pb-round5, demo file and all 15 fixtures

| What was compared | Differences |
|---|---|
| Check items, chips, marks, capacity, usable (gross, usable, lost), rack positions and sizes, BOM, push-back BOM | none |
| Push-back pallet slots (every rect), the new X marks, beams, the elevation | none |

No push-back in the demo or the fixtures has a chain shorter than its pallets. Their push-backs (lane-push P1 and P2,
walls-racks) were saved before the chain, so none is listed.

## Tests

- **New unit tests, `PB5_pushbackRound5.test.js` (9):**
  - a 138 in chain with 3 pallets of 48 in: 2 good slots and 1 X per lane, the slots 48 in from the front, the short slot
    cut at the back;
  - 9 off usable, "18 of 27 PAL usable";
  - 6 pallets in 138 in: never squeezed, 36 lost;
  - a chain that fits and a saved rack: no X;
  - the side view's red outline;
  - Deep 6 rebuilds an edited chain to 288 in with the note;
  - the pallet depth rebuilds it too, and the note clears on the next edit;
  - a saved rack keeps its frames;
  - Rebuild chain gives no note.
- **New click tests:**
  - **REG-pb5-short:** the spacer's Auto off and the first frame 42 in their chip boxes; 138 in, 6 good slots and 3 short
    ones, 6 X lines on the canvas, "18 of 27 PAL usable", the side view's red outlines; one undo back to 27 PAL.
  - **REG-pb5-deep:** an edited chain, then Deep 6 gives 288 in and "Chain rebuilt for 6 deep." (one undo step); Ctrl+Z
    brings back Deep 3 and the old chain; the next edit clears the note; Deep 7 shows "Push-back goes up to 6 deep." and
    the rack is 6 deep.
- **Kept tests, expectations moved to the new rule:**
  - REG-pushback-config: Deep 6 after an edit is rebuilt at once, with the note (was: kept with Rebuild chain);
  - PB4 "Deep changed": an edited chain is rebuilt too.

## Hand-check (done in the browser, new empty layout, screenshots in `docs/reports/pb-round5/`)

| Step | Result |
|---|---|
| 1. 138 in chain | PASS: "18 of 27 PAL usable", 3 X marks on the back slots |
| 2. Side view | PASS: the back pallet outlined red on each level |
| 3. Deep 6, then Ctrl+Z | PASS: 288 in with "Chain rebuilt for 6 deep."; Ctrl+Z gives 3 deep and the 138 in chain |
| 4. Deep 7 | PASS: "Push-back goes up to 6 deep.", the rack 6 deep |

## Question for PP

1. A push-back saved before the chain still keeps its old frames when Deep changes, until Rebuild chain is clicked. New
   racks always rebuild. Should saved racks rebuild on a Deep change too? It would change their depth rule (stations of
   pallet + 4 in → the 48 in chain).
2. In the side view, a pallet that does not fit is cut at the rack's back, as on the plan. Should it be drawn whole, hanging
   past the back?

## Known limit

The "usable" count on the card head and the plan badge takes off only the pallets that don't fit the chain. Positions lost to
a zone, an overlap or a short aisle come off the layout's usable figure, not off this count.

## Full suite

`npm test`: 133 files, 4,931 tests, all passed.
