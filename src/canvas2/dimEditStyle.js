// dimEditStyle.js — (style-pass; design/STYLE.md §4) every on-plan edit box (a dimension's value double-clicked or clicked to
// type: a gap, your own dimension, a column chain value, a door gap, a building wall, a zone's size or name, any plan label):
// a white box 24 px high, a 1.5 px border in the dimension blue (the error red while what is typed is refused), radius 3,
// its text 12.5 px #1F2321, all of it selected when it opens (utils/fieldFocus.js, each box's own focus). theme/style.js DIM.
import { DIM, C, TYPE, FONT } from '../theme/style'

/** The box's height, px. */
export const DIM_EDIT_H = DIM.edit.height
/** Its text size, px (a box's width is measured with it). */
export const DIM_EDIT_PX = DIM.edit.textSize
/** The box's look: `bad` — what is typed is refused (its border red). */
export const dimEditBox = (bad = false) => ({
  height: DIM.edit.height, boxSizing: 'border-box', padding: '0 6px', outline: 'none',
  border: `${DIM.edit.border}px solid ${bad ? DIM.error : DIM.edit.color}`, borderRadius: DIM.edit.radius,
  background: C.white, color: DIM.edit.textColor, textAlign: 'center', fontFamily: FONT, fontSize: DIM.edit.textSize, fontWeight: TYPE.value.weight,
})
