// wallStyle.js — (round2, item 6) how a building's wall is drawn: its style, its colour. Pure; the plan
// (canvas2/shapes.jsx FloorPlanShape) and the PDF (export/pdfExport.js floorPlanSVG) both draw from it.
//   style   'solid' (the band filled — the look before), 'hollow' (the band's two faces, a thin line each), 'hatch' (the two
//           faces and 45° hatching inside the band), 'line' (one thin line down the middle of the band). Saved on the
//           building as `wallStyle`; none saved: Solid.
//   colour  `wallColor` — one of the shared 10 colours (studio/panel/parts.jsx COLOURS); none saved: navy. A building
//           saved before with its own wall colour (a `stroke` other than the store's old default #333333) keeps it.
// The thickness stays `wallThicknessFt` (the band the walls are measured from — every snap and clearance reads it);
// only how the band is painted changes.

import { C, PLAN } from '../theme/style'
export const NAVY = C.rack                     // (style-pass; STYLE.md §1 racks, walls default)
/* saved data, compared — not a colour drawn: a building saved with the store's old default stroke reads as navy */
export const OLD_DEFAULT_STROKE = '#333333'    // token-scan: allow (legacy saved value)
const OLD_DEFAULT_STROKE_2 = '#4a5568'          // token-scan: allow (legacy saved value)
export const WALL_STYLES = [
  { id: 'solid', label: 'Solid' },
  { id: 'hollow', label: 'Hollow' },
  { id: 'hatch', label: 'Hatch' },
  { id: 'line', label: 'Line' },
]
const IDS = new Set(WALL_STYLES.map(s => s.id))

/** The wall's style: its own, else Solid. */
export const wallStyleOf = (o) => (IDS.has(o?.wallStyle) ? o.wallStyle : 'solid')
/** The wall's colour: its own, else a colour saved before as its stroke (not the old default), else navy. */
export function wallColorOf(o) {
  if (typeof o?.wallColor === 'string' && o.wallColor) return o.wallColor
  const s = typeof o?.stroke === 'string' ? o.stroke : ''
  return s && s.toLowerCase() !== OLD_DEFAULT_STROKE && s.toLowerCase() !== OLD_DEFAULT_STROKE_2 ? s : NAVY
}

/** The outline of Hollow and Hatch, in world px: 1.5 screen px at `scale` (world → screen), never past the band (STYLE.md §6). */
export const thinLine = (scale, wt) => Math.min(Math.max(wt * 0.9, 0.01), PLAN.wall.hollow / (scale || 1))
/** (style-pass; STYLE.md §6) Line: one 3 screen px line down the middle of the band. */
export const lineWidth = (scale) => PLAN.wall.line / (scale || 1)
/** (style-pass; STYLE.md §6) Hatch: its 45° lines 1.2 screen px wide, every 5 screen px. */
export const hatchLineWidth = (scale) => PLAN.wall.hatchLine / (scale || 1)
export const hatchEvery = (scale) => PLAN.wall.hatchEvery / (scale || 1)

/** The middle line of the band: the outline inset by half the thickness — `inset(verts, wt / 2)`. */
export const midLine = (verts, wt, inset) => inset(verts, wt / 2)

/** Hatch lines (45°) over the box of `verts`, `gap` world px apart: [[x1, y1, x2, y2] …] — clipped by the caller to the
 *  band (evenodd of the outline and its inset). */
export function wallHatch(verts, gap) {
  const xs = verts.map(v => v.x), ys = verts.map(v => v.y)
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0
  const out = []
  if (!(gap > 0) || !(w > 0) || !(h > 0)) return out
  for (let k = -h; k < w + gap; k += gap) out.push([x0 + k, y0 + h, x0 + k + h, y0])
  return out
}
/** The hatch's spacing for a band `wt` thick: a little more than its thickness (a 6″ wall: about every 8″). */
export const hatchGap = (wt) => Math.max(wt * 1.4, 0.5)
