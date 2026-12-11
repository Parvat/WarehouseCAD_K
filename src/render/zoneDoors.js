// zoneDoors.js — (zones-fix 1d; design/zone2.png frame 2, right) a zone's doors: openings in its edge with a door swing.
// A door is saved on its zone (`zone.doors`), so it moves, copies, deletes and undoes with it:
//   { id, side: 'top' | 'bottom' | 'left' | 'right', at, width }
//   `at`: world px from the edge's first corner (the left end of the top and bottom edges, the top end of the sides) to the
//   opening's start; `width`: the opening, world px (3 ft when placed). A door hanging past a shrunk zone is drawn pulled
//   back onto its edge (doorGeom clamps; the saved values stay).
// Drawn (the plan — canvas2/shapes.jsx ZoneShape — and the PDF — export/pdfExport.js zoneSVG): the edge broken at the
// opening, the leaf standing into the zone from the opening's first end (its hinge), a dashed quarter circle from the
// leaf's tip to the opening's other end; outside the edge two dimensions at the shape sizes' real text height (Rule 8):
// the offset from the corner (dotted, grey) and the opening (blue). A double-click on either types it (Canvas2 →
// zoneDoorLabelAt, the shared edit box planEdit.js). Pure.

import { textHeight, getTextSizes } from '../utils/textSizes'
import { editLength } from '../utils/units'
import { makeMeasure, fontSpec } from '../utils/textLayout'

export const ZONE_DOOR_FT = 3
import { DIM, FONT } from '../theme/style'
export const DOOR_DIM_BLUE = DIM.color          // (style-pass; STYLE.md §4 — was #2F6FD6)
export const DOOR_OFFSET_GREY = DIM.color       // (style-pass: a dimension, so the dimension blue — was grey #5B615D; dotted kept)
const measure = (text, fs) => makeMeasure(fontSpec({ fontSize: fs, bold: false, fontFamily: FONT }), fs)(text)

export const SIDES = ['top', 'right', 'bottom', 'left']
const horiz = (side) => side === 'top' || side === 'bottom'
/** The length of a zone's edge `side`, world px. */
export const edgeLen = (z, side) => (horiz(side) ? z.width : z.height)
/** A zone's doors, the well-formed ones only. */
export const doorsOf = (z) => (Array.isArray(z?.doors) ? z.doors.filter(d => d && SIDES.includes(d.side) && d.width > 0 && Number.isFinite(d.at)) : [])

/** Where door `d` is on zone `z`: { side, at, width (clamped to the edge), a, b (the opening's ends), n (into the zone),
 *  hinge (= a), tip (the leaf's end), arc: [x, y …] (the swing, tip → b) }. */
export function doorGeom(z, d) {
  const L = edgeLen(z, d.side), width = Math.min(d.width, L), at = Math.max(0, Math.min(d.at, L - width))
  let a, b, n
  if (d.side === 'top') { a = { x: z.x + at, y: z.y }; b = { x: z.x + at + width, y: z.y }; n = { x: 0, y: 1 } }
  else if (d.side === 'bottom') { a = { x: z.x + at, y: z.y + z.height }; b = { x: z.x + at + width, y: z.y + z.height }; n = { x: 0, y: -1 } }
  else if (d.side === 'left') { a = { x: z.x, y: z.y + at }; b = { x: z.x, y: z.y + at + width }; n = { x: 1, y: 0 } }
  else { a = { x: z.x + z.width, y: z.y + at }; b = { x: z.x + z.width, y: z.y + at + width }; n = { x: -1, y: 0 } }
  const tip = { x: a.x + n.x * width, y: a.y + n.y * width }
  const u = { x: (b.x - a.x) / (width || 1), y: (b.y - a.y) / (width || 1) }
  const arc = []
  for (let i = 0; i <= 16; i++) { const t = (i / 16) * (Math.PI / 2), c = Math.cos(t), s = Math.sin(t); arc.push(a.x + width * (n.x * c + u.x * s), a.y + width * (n.y * c + u.y * s)) }
  return { side: d.side, at, width, a, b, n, u, hinge: a, tip, arc }
}

/** The zone's outline as line pieces, broken at its doors: [[x1, y1, x2, y2] …] (all four edges). */
export function zoneEdgePieces(z, doors = doorsOf(z)) {
  const out = []
  const corners = { top: [z.x, z.y, 1, 0], bottom: [z.x, z.y + z.height, 1, 0], left: [z.x, z.y, 0, 1], right: [z.x + z.width, z.y, 0, 1] }
  for (const side of SIDES) {
    const [x0, y0, ux, uy] = corners[side], L = edgeLen(z, side)
    const gaps = doors.filter(d => d.side === side).map(d => { const g = doorGeom(z, d); return [g.at, g.at + g.width] }).sort((p, q) => p[0] - q[0])
    let s = 0
    for (const [g0, g1] of gaps) { if (g0 > s) out.push([x0 + ux * s, y0 + uy * s, x0 + ux * g0, y0 + uy * g0]); s = Math.max(s, g1) }
    if (s < L) out.push([x0 + ux * s, y0 + uy * s, x0 + ux * L, y0 + uy * L])
  }
  return out
}

/** A door's two dimensions, outside its edge → { offset, width } — each { kind, text, fs, line: [x1, y1, x2, y2], ticks,
 *  tx, ty, align ('center' | 'left' | 'right'), box, dotted } (offset null when the door starts at the corner). On the top
 *  and right edges they sit past the zone's own width and length dimensions (render/zoneLabels.js). */
export function doorDims(z, d, gridSize = 40, sizes = getTextSizes()) {
  const g = doorGeom(z, d), fs = textHeight('shape', gridSize, null, sizes), tick = fs * 0.4
  const lenText = editLength(z.height / gridSize)
  // how far out: past the zone's own dimension on the top (its width) and the right (its length, its value beside it)
  const off = d.side === 'top' ? fs * 2.9 : d.side === 'right' ? fs * 1.1 + fs * 0.5 + measure(lenText, fs) + fs * 1.4 : fs * 1.1
  const out = { x: -g.n.x, y: -g.n.y }   // away from the zone
  const P = (s) => ({ x: (horiz(d.side) ? z.x + s : g.a.x) + out.x * off, y: (horiz(d.side) ? g.a.y : z.y + s) + out.y * off })
  const one = (kind, s0, s1, text) => {
    const p = P(s0), q = P(s1), w = measure(text, fs), pad = fs * 0.3
    const ticks = horiz(d.side) ? [[p.x, p.y - tick, p.x, p.y + tick], [q.x, q.y - tick, q.x, q.y + tick]] : [[p.x - tick, p.y, p.x + tick, p.y], [q.x - tick, q.y, q.x + tick, q.y]]
    let tx, ty, align, box
    if (horiz(d.side)) {
      tx = (p.x + q.x) / 2; ty = p.y + out.y * fs * 0.85; align = 'center'
      box = { x: tx - w / 2 - pad, y: ty - fs * 0.65, w: w + 2 * pad, h: fs * 1.3 }
    } else {
      ty = (p.y + q.y) / 2
      if (out.x > 0) { tx = p.x + fs * 0.45; align = 'left'; box = { x: tx - pad, y: ty - fs * 0.65, w: w + 2 * pad, h: fs * 1.3 } }
      else { tx = p.x - fs * 0.45; align = 'right'; box = { x: tx - w - pad, y: ty - fs * 0.65, w: w + 2 * pad, h: fs * 1.3 } }
    }
    return { kind, text, fs, line: [p.x, p.y, q.x, q.y], ticks, tx, ty, align, box, dotted: kind === 'offset', color: kind === 'offset' ? DOOR_OFFSET_GREY : DOOR_DIM_BLUE }
  }
  return {
    offset: g.at > 1e-6 ? one('offset', 0, g.at, editLength(g.at / gridSize)) : null,
    width: one('width', g.at, g.at + g.width, editLength(g.width / gridSize)),
  }
}

const inBox = (b, p, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad

/** The door under world point `p` on zone `z` (its opening, `tol` world px either side, or its swing): the door, or null. */
export function doorAt(z, p, tol = 4) {
  for (const d of [...doorsOf(z)].reverse()) {
    const g = doorGeom(z, d)
    const along = (p.x - g.a.x) * g.u.x + (p.y - g.a.y) * g.u.y, across = (p.x - g.a.x) * g.n.x + (p.y - g.a.y) * g.n.y
    if (along >= -tol && along <= g.width + tol && across >= -tol && across <= tol) return d
    if (across >= 0 && along >= 0 && Math.hypot(along, across) <= g.width) return d
  }
  return null
}

/** The edge of zone `z` nearest world point `p`, within `tol` world px: { side, s (px along it from its first corner) } or null. */
export function edgeAt(z, p, tol = 6) {
  const inX = p.x >= z.x - tol && p.x <= z.x + z.width + tol, inY = p.y >= z.y - tol && p.y <= z.y + z.height + tol
  const c = [
    { side: 'top', d: Math.abs(p.y - z.y), ok: inX, s: p.x - z.x },
    { side: 'bottom', d: Math.abs(p.y - (z.y + z.height)), ok: inX, s: p.x - z.x },
    { side: 'left', d: Math.abs(p.x - z.x), ok: inY, s: p.y - z.y },
    { side: 'right', d: Math.abs(p.x - (z.x + z.width)), ok: inY, s: p.y - z.y },
  ].filter(e => e.ok && e.d <= tol).sort((a, b) => a.d - b.d)[0]
  return c ? { side: c.side, s: c.s } : null
}

/** A new door on edge `side` of `z` centred at `s` px along it: 3 ft (the edge's length when shorter), held on the edge. */
export function newDoor(z, side, s, gridSize = 40, id = 'zd' + Math.random().toString(36).slice(2, 9)) {
  const L = edgeLen(z, side), width = Math.min(ZONE_DOOR_FT * gridSize, L)
  const at = Math.max(0, Math.min(L - width, Math.round((s - width / 2) / (gridSize / 12)) * (gridSize / 12)))
  return { id, side, at, width }
}

/** The door label (its offset or width dimension) under world point `p`, over every zone in `zones`: { zone, door, kind,
 *  dim } or null. */
export function doorLabelAt(zones, p, gridSize = 40, pad = 0, sizes = getTextSizes()) {
  for (const z of [...zones].reverse()) {
    for (const d of doorsOf(z)) {
      const D = doorDims(z, d, gridSize, sizes)
      for (const kind of ['width', 'offset']) if (D[kind] && inBox(D[kind].box, p, pad)) return { zone: z, door: d, kind, dim: D[kind] }
    }
  }
  return null
}
