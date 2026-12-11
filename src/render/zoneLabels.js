// zoneLabels.js — (round2, item 7; design/round2-final.png frame 6) what a zone shows on the plan: its name in the middle,
// its width as a dimension above it and its length as a dimension at its right side (40′-0″ above, 30′-0″ at the side).
// CAD dimensions in the zone's own colour: a thin line with a tick at each end; the width's value on its line with the
// line broken behind it, the length's beside its line. Real text heights (CLAUDE.md Rule 8): the name at the zone names'
// height (its own `labelSizeIn` if set), the sizes at the shape sizes' — fixed in drawing units, the same at every zoom.
// Pure: the plan (canvas2/shapes.jsx ZoneShape), the PDF (export/pdfExport.js zoneSVG) and the double-click that edits a
// label in place (canvas2/ZoneLabelEdit.jsx) all read this one layout.
// (zones-fix) zones have their types again (utils/zones.js): an unnamed zone shows its type's name (Office, Washroom …); the
// sizes are plan dimensions in the dimension blue, at the Text popup's Shape sizes height (18″ by default).

import { textHeight, getTextSizes } from '../utils/textSizes'
import { editLength } from '../utils/units'
import { makeMeasure, fontSpec } from '../utils/textLayout'
import { zoneKind } from '../utils/zones'

export const ZONE_FONT = "'Plus Jakarta Sans', sans-serif"
const measure = (text, fs, bold) => makeMeasure(fontSpec({ fontSize: fs, bold, fontFamily: ZONE_FONT }), fs)(text)

/** The zone's labels → { color, name: { text, x, y (middle), fs, box }, width: { text, fs, line: [x1, y1, x2, y2],
 *  ticks: [[x1, y1, x2, y2] ×2], gap: [a, b] (the line broken there, along x), tx, ty (text middle), box }, length: { …
 *  the same, the text left-aligned at tx } } — boxes { x, y, w, h } in world px. Null for a zone with no size. */
export function zoneLabels(z, gridSize = 40, sizes = getTextSizes()) {
  if (!z || !(z.width > 0) || !(z.height > 0)) return null
  const color = /^#[0-9a-f]{6}$/i.test(z.stroke || '') ? z.stroke : '#64748b'
  const fsN = textHeight('names', gridSize, z.labelSizeIn, sizes)
  const fsD = textHeight('shape', gridSize, null, sizes)
  const cx = z.x + z.width / 2, cy = z.y + z.height / 2
  const nameText = (z.label && String(z.label).trim()) || zoneKind(z)?.label || 'Zone'
  const nw = measure(nameText, fsN, true)
  const name = { text: nameText, x: cx, y: cy, fs: fsN, box: { x: cx - nw / 2, y: cy - fsN * 0.65, w: nw, h: fsN * 1.3 } }
  const off = fsD * 1.1, tick = fsD * 0.45
  // the width: above the zone
  const wText = editLength(z.width / gridSize), ww = measure(wText, fsD, false)
  const ly = z.y - off, pad = fsD * 0.35
  const width = {
    text: wText, fs: fsD, line: [z.x, ly, z.x + z.width, ly], ticks: [[z.x, ly - tick, z.x, ly + tick], [z.x + z.width, ly - tick, z.x + z.width, ly + tick]],
    gap: ww + 2 * pad < z.width ? [cx - ww / 2 - pad, cx + ww / 2 + pad] : null,
    tx: cx, ty: ly, box: { x: cx - ww / 2 - pad, y: ly - fsD * 0.65, w: ww + 2 * pad, h: fsD * 1.3 },
  }
  // the length: at the right side, its value beside the line
  const lText = editLength(z.height / gridSize), lw = measure(lText, fsD, false)
  const lx = z.x + z.width + off
  const length = {
    text: lText, fs: fsD, line: [lx, z.y, lx, z.y + z.height], ticks: [[lx - tick, z.y, lx + tick, z.y], [lx - tick, z.y + z.height, lx + tick, z.y + z.height]],
    gap: null, tx: lx + fsD * 0.5, ty: cy, box: { x: lx + fsD * 0.5 - pad, y: cy - fsD * 0.65, w: lw + 2 * pad, h: fsD * 1.3 },
  }
  return { color, name, width, length }
}

/** The line of a dimension as its pieces (the gap left out): [[x1, y1, x2, y2] …]. */
export function dimPieces(d) {
  const [x1, y1, x2, y2] = d.line
  if (!d.gap) return [d.line]
  return [[x1, y1, d.gap[0], y2], [d.gap[1], y1, x2, y2]]
}

const inBox = (b, x, y, pad = 0) => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad
/** The zone label under world point (x, y): { id, part: 'name' | 'width' | 'length', box } or null — the topmost zone's.
 *  `pad`: world px of slack round each label. `shown(o)`: the zones that count (visible ones). */
export function zoneLabelAt(objects, x, y, gridSize = 40, pad = 0, shown = () => true) {
  const zones = (objects || []).filter(o => typeof o?.type === 'string' && o.type.startsWith('zone_') && shown(o))
  for (let i = zones.length - 1; i >= 0; i--) {
    const L = zoneLabels(zones[i], gridSize)
    if (!L) continue
    for (const part of ['width', 'length', 'name']) if (inBox(L[part].box, x, y, pad)) return { id: zones[i].id, part, box: L[part].box }
  }
  return null
}
