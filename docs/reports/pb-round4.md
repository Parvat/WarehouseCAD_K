# pb-round4: push-back, round 4 (the depth chain)

Branch `pb-round4` from `pb-round3`. Run unattended.

**Mockups:** `design/pb-depth-layout.png` and `design/pb-plan-chain.png` were in `design/studio/png/`, not `design/`. They are copied
to `design/` and force-added, next to `design/pb-elevation-install.png`.

## 1. Fit message and side view

- **Check, per level pair, in plain inches:** "P1 level 1 to 2: 56 in clear (60 in gap minus 4 in beam), needs 58 in (54 in
  pallet + 4 in lift) — Fix: raise level 2 to 70 in."
- **Its Fix button** raises that level, and the levels above with it, keeping their gaps, to the next hole that fits.
  It is one undo.
- **Lift clearance** is 4 in, fixed (not a card field).
- **Side view ceiling:** the dashed ceiling line and the max load line are drawn over the rack at the real ceiling height,
  in both views; the band sits under the rack. They used to be hidden behind the pallets.
- **Red outlines:** pallets above the ceiling are outlined red in the side view too. A level that doesn't fit is red on
  that level only.
- **Problem text:** it is in Check, and in one line above the drawing (smaller when it won't fit across), never on the
  pallets — for example "Above the ceiling · Levels 1 to 2, 2 to 3 don't fit".

## 2. The depth chain (`racks/depthChain.js`, shared)

The chain engine knows no rack type. Drive-in, drive-through, pallet flow and carton flow can take it up later; they are
not switched over.

- **Parts:** frame (depth), spacer (length), mono-post (one upright; it stands at the end of its spacer, no depth of its
  own).
- **Rules:**
  - the front is a frame; the chain ends on a frame or a mono-post;
  - two uprights are joined by a spacer, so a mono-post has a spacer on each side except at the back;
  - at most one spacer is auto.
- **Breaking a rule:** a chain that breaks one stays on the card as a draft with the rule said under it ("Not applied",
  Discard). The rack does not change.
- **Auto spacer:** it fills to the target (deep × pallet depth). Editing a frame refills it (first frame 48 → 42: the
  spacer 48 → 54). Typing into the auto spacer turns its auto off and keeps the number.
- **Warnings (card and Check):**
  - "Spacer 54 in is longer than the 48 in max. Fix: use 48 in frames, or add a mono-post or a frame."
  - "Chain is 138 in, needs 144 in for 3 pallets. Fix: lengthen the last spacer to 54 in, or rebuild the chain."
  - Check lists only a chain that is too short (or a spacer over the max). A chain longer than its pallets is said on the
    card only, so saved layouts get no new Check items.
- **Default chain** (frame 48, max spacer 48):
  - 3 deep: Frame 48 – Spacer 48 (auto) – Frame 48;
  - 4 deep: Frame 48 – Spacer 48 – Frame 48 – Spacer 48 (auto) – Mono-post.
- **The card, DEPTH LAYOUT · FRONT → BACK** (as the mockup):
  - chips "Frame 48″ / A–B", "Spacer 48″ / auto";
  - a click on a chip opens its box: size, Frame | Mono-post, Auto, Delete;
  - drag a chip onto another to reorder;
  - + Frame, + Spacer, + Mono-post at the back. A frame or mono-post added after an upright comes with its joining
    spacer, and the auto stays on the last spacer;
  - then Total depth ✓, Longest spacer and max ✓, Beams at (A ✓ B ✓ …), Rise per ft · hole pitch;
  - then the dealer's Frame depth and Max spacer, and "Use as default for new push-backs".
- **Deep or pallet depth changed:** the chain is rebuilt only while the dealer has not edited it. Edited: the chain is
  kept and the card says "Chain is 144 in, needs 192 in" with a **Rebuild chain** button.
- **Use as default** saves the frame depth, max spacer and the chain pattern in this browser and in the layout file
  (`pbDefaults`), like setups. The next push-back is built from the pattern with its auto spacer refilled.
- **Letters:** uprights are A, B, C … from the front, mono-posts included.
- **Side view:** each part's depth under the drawing is typed by a click, like the heights. Every edit is one undo, and the
  plan, elevation, install table and BOM follow.
- **The card's order** is now the size fields (Lanes, Deep, Levels, Pallet size), then the chain, then the heights. Max
  pallets per frame, Longer frame at and Row spacer length are gone; the chain replaces them.

**Saved push-backs** read the chain they have today: their frames (pallets × the depth station) joined by their row spacer
length. Same total depth, same footprint, nothing written on load. My reading: a saved rack keeps deriving its chain that way
when Deep changes (as before), and the card shows "Chain is …, needs …" with Rebuild chain. Only a rack with its own chain
(new, or rebuilt, or edited) rebuilds by itself.

## 3. First drop

- **Placing:** Push-back from the library: the ghost follows with snap (Alt: none), the bar says "Placing push-back", one
  click places it, back to Select.
- **The new rack:** 3 lanes × 3 deep × 3 levels, the project pallet (48 × 40 × 48 unless set), the default chain (or the
  dealer's), hole pitch 2 in, rise 1/2 in per ft, the default setup.
- **The card opens** with the head "P1 · 3 lanes × 3 deep × 3 levels · 27 PAL", the size fields and the chain on screen.
  Setup is below the chain now (reached by scrolling the card).
- **The hint, the first time ever:** "Using 48 in frames and 48 in max spacer. Change and click Use as default." It shows
  on that first rack's card only, never as a popup.

## 4. The plan

- **Posts** are drawn at every upright line on every post line.
- **Frames** are the thick line between their two posts.
- **Spacers** are a thin line.
- **A mono-post** is a single post.
- **No letters.** The pallet slots (spread over the depth), the LOAD · PICK face, arrows, P number and colour are as
  before.

## 5. Side view, beams and install heights per upright line

- **The side view** draws the chain:
  - frames with light bracing;
  - spacers as amber ties between the levels;
  - mono-posts as single posts;
  - the letters under the floor line.
- **Beam lines:** every upright line carries a beam at each level. Each can be switched off on the card (Beams at: A ✓ B ✓
  …), one undo.
- **Beam height** at a line = front height + rise × its distance from A (post centre to post centre), rounded to the hole
  pitch. The mockup's numbers come out exactly (8 10 12 14 / 68 70 72 74 / 128 130 132 134).
- **The install table:** one column per line with beams, rows from the top, cells typed over (bold with ×), the mockup's
  note "A = front post. Each column is one upright line …". A cell typed before as "front"/"rear" reads as the first/last
  line.
- **The PDF installer sheet** uses the same views and table.

## 6. BOM (Standard)

P = lanes + 1 post lines across; F frames, M mono-posts, S spacers in the chain; J spacers per joint; U = 2F + M upright
lines; B = the lines with beams (U unless switched off); L lanes, V levels, D deep.

| Line | Formula | Size |
|---|---|---|
| Upright frame | P per frame | height × frame depth |
| Mono-post | P × M | height |
| Row spacer | P × J per spacer | its length |
| Beam | L × V × B | lane width |
| Rail set | L × V | D deep |
| Cart | (D − 1) × L × V | |
| Entry guide | 2 × L | |
| Anchor | 2 × P × U (2 per upright foot) | |

**On a saved push-back the Standard BOM is the same as before except the beams:** before L × V × (frames + 1) (front, each
joint, rear), now L × V × (2 × frames) (every upright line). One frame: unchanged. Two frames: 3 lines → 4.

## Rule 7: pb-round3 compared with pb-round4, demo file and all 15 fixtures

Nothing moved: rack positions and sizes (footprints), counts, positions, usable, Check items, plan chips and marks are the
same on every file. The push-back BOM is the only change, and only its Beam line:

| File | Push-back BOM line | Before | After |
|---|---|---|---|
| lane-push (P1, P2: 2 frames each) | Beam 46 in | 54 | 72 |
| walls-racks (2 frames, 5 deep) | Beam 46 in | 24 | 32 |
| demo, 13 other fixtures | — | no push-back | no push-back |

Every other push-back line is the same: Upright frame, Row spacer, Rail set, Cart, Entry guide, Anchor. walls-racks lists its
two frame sizes front first now (12 ft, then 8 ft), with the same quantities.

## Tests

- **New unit tests, `PB4_pushbackRound4.test.js` (29):**
  - chain rules;
  - letters;
  - default chains for 3 and 4 deep (and 96 … 288);
  - the auto spacer refilling;
  - typing the auto spacer;
  - the max spacer warning;
  - the target mismatch;
  - Deep and pallet depth rebuilding an unedited chain and keeping an edited one until Rebuild chain;
  - the depth handle;
  - frame → mono-post;
  - adding parts;
  - saved patterns;
  - saved racks' chains;
  - first drop defaults (and the project pallet / dealer defaults);
  - the Check fit message and its Fix to the next hole (3 in pitch → 72);
  - the side view ceiling at 156 in in both views;
  - red outlines per level;
  - the message in one line;
  - plan posts at the chain positions (and a mono-post);
  - one column per upright line (the mockup's numbers);
  - a beam line switched off;
  - side view letters and part dims typed;
  - the BOM from the chain and the Standard setup matching it.
- **New click tests:**
  - **REG-pb4-first-drop:** ghost, defaults, head, chain on screen, the hint once, Use as default carried to the next rack
    and the file.
  - **REG-pb4-fit:** the Check words, Fix to 70, one undo, the message in one line.
  - **REG-pb4-side:** letters, a frame's depth typed in the side view, the A–D table, Beams at B off.
  - **REG-pb4-plan:** posts, bars and spacers; 4 deep with a mono-post.
- **Kept tests, expectations moved to the chain:**
  - REG-pushback-frames and REG-pushback-config (the frame split → the chain; same ids);
  - REG-pb-card (the new card order; the chain on screen instead of Setup);
  - REG-r4-push-back (3 × 3 × 3, 144 in);
  - REG-pb-elevation (letters, the saved rack's chain, Rebuild chain);
  - REG-pb3-install (A–D);
  - REG-lane-fixes-bom (beams 72);
  - REG-pb-setup and REG-pb2-setups (Setup scrolled into view first);
  - LF, PC, PF, PB, PB2, PB3 unit tests (beams per upright line, letter columns, the side view's dims; the old rounds'
    "new rack" helpers are now a rack saved before the chain).

## Questions for PP

1. A saved push-back keeps its old frames (pallets × 52 in stations) until Rebuild chain is clicked, and its card says
   "Chain is 214 in, needs 192 in for 4 pallets". Should a saved rack instead switch to the new 48 in chain on its own the
   first time Deep is changed?
2. Beams now go at every upright line (both posts of every frame), so a two-frame push-back gets 4 beam lines instead of 3.
   Is that right for every dealer, or should a frame's back post and the next frame's front post share one beam line when the
   spacer is short?
3. The target is pallets × pallet depth exactly (no clearance per pallet). Should it add a few inches per pallet?
