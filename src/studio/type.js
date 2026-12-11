/* (round2 fonts — item 4) The chrome's one type scale, set once: every panel, card, bar, popup, window, menu and the
   selection bar takes its sizes and weights from here (studio.css carries the same as --st-fs-* / --st-fw-*).
     title  13 / 600   a card's or window's title, a popup's heading
     label  11 / 400   a field's label, a section's caption (grey), small chips and counts
     value  12.5 / 400 values, input and select text, list rows, the bottom bars
     button 12.5 / 500 a button's words
     big    24 / 600   the Summary card's big number
   No other size or weight in the chrome (REG-round2-fonts scans it). Canvas text — Konva, plan labels, edit boxes sized to
   the plan, the PDF, the elevation drawings — is CAD text (CLAUDE.md Rule 8) and does not come from here. */
export const T_FS = { title: 13, label: 11, value: 12.5, button: 12.5, big: 24 }
export const T_FW = { title: 600, label: 400, value: 400, button: 500, big: 600 }
/** the allowed (size, weight) pairs, as "size/weight" */
export const T_PAIRS = ['13/600', '11/400', '12.5/400', '12.5/500', '24/600']
