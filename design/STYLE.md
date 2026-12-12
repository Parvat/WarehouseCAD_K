# Trace CAD — STYLE.md

The one source for how things look. Every screen, panel and plan drawing follows these numbers.
Reference image: design/style.png. If code and this file disagree, this file wins.
Sizes are screen pixels unless marked "real" (drawing units that scale with zoom).

## 1. Colours
| Use | Value |
|---|---|
| Panels, bars, popups | #1F2321 |
| Fields | #2A2F2C |
| Borders / dividers in panels | #3A403D / #323835 |
| Text on dark | #E8EAE6 · secondary #A9B0AA · labels #8A928C · section headings #7E867F |
| Pressed / on | bg #2F4F3E · text #BDF2CF |
| Accent (Export, switches on) | #3FA66B · All clear text #7FD49B |
| Canvas background | #F2F1EC with #D8D6CF 1 px dots every 14 px |
| Plan text grey | #55605A |
| Selection, dimensions | #3A6EA5 |
| Racks, walls default | #2B3A67 |
| Beams (elevation) | #E07B2A |
| Error | #D64545 on plan · dot bg #4A2326 text #FF8A8A |
| Warning | #C98A12 on plan · dot bg #4A3A1C text #F2B84B |
| Info | dot bg #1F2F4A text #8DB4FF |

Line colour list (10): navy #2B3A67, blue #3A6EA5, teal #2E7D7A, green #3FA66B, orange #E07B2A, red #D64545, purple #7B4FD6, brown #8A5A08, grey #6B746E, black #1F2321.
Fill colour list (10): #DCE9F7, #FDE8C8, #DFF3E4, #F6DADA, #E9E1F7, #E8E8E8, #FFF6C2, #D6F0F2, #F2E2D2, #FFFFFF.
Warnings are never red. Errors are never amber.

## 2. Type scale (panels, cards, bars, popups, windows)
| Role | Size / weight |
|---|---|
| Title | 13 semibold |
| Label | 11 regular #8A928C |
| Value, input text | 12.5 regular |
| Button | 12.5 medium |
| Section heading | 10.5 semibold, caps, letter-spacing .06em, #7E867F |
| Big number | 24 semibold |
No other sizes or weights. Font: Inter.

## 3. Spacing and shapes
Right panel width 240 · card padding 12 · gap between cards 8 · card radius 12 · field and button height 30, radius 7 · grid gap 8 · section heading: 12 above, 1 px #323835 line, 9 below.
Floating bars: height 40, radius 10, buttons 30. Popups: radius 12, padding 10.
Bottom-right bar exactly 240 wide, right edge aligned with the panel.

## 4. Plan: dimensions (same screen size at every zoom)
- Line 1 px #3A6EA5.
- End ticks: 1.5 px, 45 degrees, 8 px long.
- Extension lines: 1 px, start 2 px away from the object, run 4 px past the dimension line.
- Number: 12 px regular #3A6EA5, centred on the line, white (or canvas-colour) backing 4 px each side. Never jumps to the end of the line.
- Editing (double-click): white box 24 px high, 1.5 px #3A6EA5 border, radius 3, text 12.5 px #1F2321, all text selected.
- Changing while dragging: line 1.5 px, number semibold. Old position: dashed 4/3 at 50% opacity.
- Error: whole dimension #D64545. Warning: #C98A12.
- Plain numbers only: no badges, no plus/minus signs, no boxes around a selected dimension.

## 5. Plan text
- Real size from the Text popup when zoomed in; never smaller than these minimums on screen when zoomed out:
  zone names 13 · sizes and dimensions 12 · row numbers 11 · door numbers 11 · other labels 11.
- PDF always prints real size.
- If labels at their minimum would overlap: show first, last and every 5th; all return when zoomed in.
- Row numbers: along the row (turned for vertical rows), one line, 6 px past the row end, #55605A regular.

## 6. Plan objects
- Racks: outline 1.2 px #2B3A67 or the rack type colour.
- Selection: outline 2 px #3A6EA5. Handles 7 px squares, white fill, 1 px #3A6EA5.
- Problem on an object: outline #D64545 (error) or #C98A12 (warning) plus 14% fill of the same colour.
- Walls at real thickness. Solid = filled. Hollow = 1.5 px outline. Hatch = 1.5 px outline + 45 degree lines 1.2 px every 5 px. Line = single 3 px line. Colour from WALL colour.
- Zone: fill = chosen fill colour; outline 1.5 px in a darker shade of the same hue; name 13 px in the darker shade, centred. Size dimensions use section 4.
- Zone door: gap in the outline, leaf 1.5 px #1F2321, swing arc 1 px dashed 3/2.

## 7. Process rule (every UI change)
Before reporting: open the same scene in the app at the mockup's zoom, screenshot it, place it next to the mockup, fix differences, and attach both images (side by side) to the final reply. Any value not in this file: ask, do not invent.

## 8. States, motion and finish (SaaS-level polish)
Every interactive element has all of these states, designed, not left to browser defaults:
- Hover: fields and buttons lighten bg by one step (#2A2F2C -> #323835); icon buttons get #2A2F2C bg. Cursor pointer on anything clickable.
- Focus (keyboard): 2 px #3A6EA5 ring, 2 px offset. Never remove focus rings.
- Pressed / on: #2F4F3E bg, #BDF2CF text.
- Disabled: 40% opacity, no hover, cursor default, tooltip says why.
- Error in a field: 1.5 px #D64545 outline, old value kept, short message under the field in 11 px #FF8A8A.
- Loading over 300 ms: thin progress bar or spinner in place; never a frozen screen.
- Empty states: one plain sentence telling the dealer what to do next (e.g. Nothing selected. Click a rack to edit it.).
Motion: popups, windows and cards open/close with 150 ms ease-out fade + 4 px slide; hover changes 100 ms; nothing bounces; respect reduced-motion.
Shadows: floating bars and popups 0 6 20 rgba(0,0,0,.25); cards in the panel none.
Icons: one set only (design/studio/Icons.dc.html), 18 px in bars, 16 px in cards, 1.8 px stroke, idle #C9CFCA, on #BDF2CF. Every icon-only button has a tooltip.
Tooltips: dark #1F2321, 12 px, radius 6, padding 6x8, appear after 400 ms.
Contrast: all text on dark at least 4.5:1, labels included.
Alignment: everything on a 4 px grid; fields in one row share the same top and bottom; numbers in tables right-aligned with tabular figures.
