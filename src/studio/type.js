/* (round2 fonts — item 4) The chrome's one type scale, set once: every panel, card, bar, popup, window, menu and the
   selection bar takes its sizes and weights from here (studio.css carries the same as --sx-fs-* / --sx-fw-*).
   (style-pass) The values are design/STYLE.md §2's, from src/theme/style.js TYPE:
     title   13 / 600   a card's or window's title, a popup's heading
     label   11 / 400   a field's label, small chips and counts (#8A928C)
     value   12.5 / 400 values, input and select text, list rows, the bottom bars
     button  12.5 / 500 a button's words
     heading 10.5 / 600 a section heading: caps, letter-spacing .06em, #7E867F (LOOK, SHOW, RULES)
     big     24 / 600   the Summary card's big number
   No other size or weight in the chrome (REG-round2-fonts scans it). Canvas text — Konva, plan labels, edit boxes sized to
   the plan, the PDF, the elevation drawings — is CAD text (CLAUDE.md Rule 8) and does not come from here. */
import { TYPE, TYPE_PAIRS, FONT } from '../theme/style.js'

const ROLES = ['title', 'label', 'value', 'button', 'heading', 'big']
export const T_FS = Object.fromEntries(ROLES.map(k => [k, TYPE[k].size]))
export const T_FW = Object.fromEntries(ROLES.map(k => [k, TYPE[k].weight]))
/** the allowed (size, weight) pairs, as "size/weight" */
export const T_PAIRS = TYPE_PAIRS
/** the chrome's face (STYLE.md §2: Inter) */
export const T_FONT = FONT
/** a section heading's whole look (STYLE.md §2) */
export const T_HEADING = { fontSize: TYPE.heading.size, fontWeight: TYPE.heading.weight, letterSpacing: TYPE.heading.letterSpacing, textTransform: 'uppercase', color: TYPE.heading.color }
