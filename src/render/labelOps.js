// render/labelOps.js — every label and mark on the drawing as a renderer-
// neutral op list, in WORLD units: aisle and cross-aisle width labels, column
// clearance arrows / labels and the red aisle shade, X marks on blocked pallet
// positions, orange upright flags, oversized-bay crosses. The canvas paints
// these ops with Konva (canvas2/LabelOps.jsx) and the PDF export writes the
// same ops as SVG (export/pdfExport.js), so a label is the same on screen and
// on paper — the rackDrawOps pattern, for labels.
//
// Sizes are drawing sizes (render/labelSize.js): `lz` is the label scale for
// the chosen Label size, used where the old designs divided by the view zoom.
// Nothing here knows the view zoom. Pure — no React, no Konva.
//
// Ops:
//   { op: 'line',  points, stroke, strokeWidth, dash?, opacity? }
//   { op: 'poly',  points, fill?, stroke?, strokeWidth? , opacity? }   (closed)
//   { op: 'rect',  x, y, w, h, fill?, stroke?, strokeWidth?, dash?, cornerRadius?, opacity?, name? }
//   { op: 'text',  x, y, w, h, text, fontSize, fill, fontFamily }      (centred in the box)
import { aisleChip, AISLE_LABEL_FONT_PX, AISLE_LABEL_PADX_PX, aisleLabelLayout, aisleGapShown, gapBase } from '../canvas2/hitTest'
import { equipmentResolver } from '../utils/equipment'
import { crossAisleLabels } from '../canvas2/crossAisles'
import { labelScale, aisleLabelScale } from './labelSize'
import { visibleClearanceMarks, aisleWarningRect, SHORT_COLOR } from '../canvas2/aisleMarks'
import { positionRectForIndex, bayRectForIndex } from './bayGeom'
import { uprightFramesLocal, rackFootprint, expandColumnGrid } from '../generate/columnCheck'
import { oversizedBayIndices } from '../utils/capacity'
import { isEmptySide } from '../utils/bayEmpty'
import { textLz } from '../utils/textSizes'
import { DIM, PLAN_KEPT, FONT, C } from '../theme/style'
import { problemFill } from './problemColor'

export const LABEL_FONT = 'JetBrains Mono, monospace'
const RED = C.error          // (style-pass; STYLE.md §6 problems — was #C0392B)
const ORANGE = C.warn        // (style-pass — was #E67E22)
const MIN_MARK_PX = 6

/** A text pill: rounded box + centred text (the old LabelPill). */
export function pillOps(cx, cy, text, fontSize, lz, { color = PLAN_KEPT.color.oldBlue, bg = PLAN_KEPT.color.night, padX = 4 / lz, heightScale = 1.5, rx = 2 / lz, stroke, strokeWidth, opacity = 0.85, turned = false } = {}) {
  const w = text.length * fontSize * 0.62 + padX * 2
  const h = fontSize * heightScale
  /* (dealer-fixes-a 5) `turned`: read from the bottom up (along an aisle running up the page) — its box as drawn */
  if (turned) return [
    { op: 'rect', x: cx - h / 2, y: cy - w / 2, w: h, h: w, fill: bg, stroke, strokeWidth, cornerRadius: rx, opacity },
    { op: 'text', x: cx - h / 2, y: cy - w / 2, w: h, h: w, text, fontSize, fill: color, fontFamily: LABEL_FONT, turned: true },
  ]
  return [
    { op: 'rect', x: cx - w / 2, y: cy - h / 2, w, h, fill: bg, stroke, strokeWidth, cornerRadius: rx, opacity },
    { op: 'text', x: cx - w / 2, y: cy - h / 2, w, h, text, fontSize, fill: color, fontFamily: LABEL_FONT },
  ]
}

/** An aisle / cross-aisle width label from its layout ({ isHoriz, gapLo,
 *  gapHi, labelMid, positions, text }): an arrow across the gap at each
 *  station, the width in a pill. */
/** An aisle width label's look by its grade (L.level, rowAisleLevel): 3 — the usual amber-on-cream; 2 — under
 *  the pick width, a filled amber pill in Check layout's amber; 1 — under the drive width, a filled red pill
 *  in Check layout's red (the "under travel" clearance labels' style). A cross-aisle label is 1 or 3 only
 *  (crossAisleLabels: red over a cross-aisle Check layout lists as an error). */
export const AISLE_PICK_COLOR = C.warn, AISLE_DRIVE_COLOR = C.error   // (style-pass — were #B87309, #C0392B)
/* (pb-round 6, PP: the old behaviour back) a WARNING's arrow and chip are amber, an ERROR's red — the chip still says what
   it needs ("9' 6" · needs 10' 6""). Under the pick width (level 2, Check's warning) amber; under the travel width red; a
   chip whose Check item is a warning (`L.warn`: a face with a wall or zone in front, a drive-through open at one end, a
   mezzanine's gate or landing …) amber at either grade. (bom-setups B1 had them all red.) */
/* (dimensions, section C — design/dimensions.png) every automatic gap is a CAD dimension: a thin line across the gap with a
   tick at each end, the value centred on it with the line broken behind the text — no badge, no box, no arrowheads. Blue;
   below the minimum the text is red and says what it needs (9′ 2″ · needs 10′ 6″). The value's box is kept, unfilled and
   unstroked: it is what keeps other labels clear of it (aisleLabelBoxes) and where the line breaks. */
/* (style-pass; STYLE.md §4) the dimension blue #3A6EA5 (was #2F6FD6); an error — the WHOLE dimension, line, ticks and value —
   #D64545, a warning #C98A12 (was: only the text red or amber). theme/style.js DIM. */
export const DIM_BLUE = DIM.color, DIM_RED = DIM.error
const DIM_LOOK = { clr: DIM_BLUE, text: DIM_BLUE, bg: PLAN_KEPT.none, stroke: undefined, sw: PLAN_KEPT.lw.w0 }
const DIM_LOOK_SHORT = { clr: DIM_RED, text: DIM_RED, bg: PLAN_KEPT.none, stroke: undefined, sw: PLAN_KEPT.lw.w0 }
/* (dimensions, PP) a WARNING gap — under the pick width (level 2), or a chip whose Check item is a warning (`L.warn`) — keeps
   amber text, as before (pb-round 6); red only below the minimum (level 1). Check lists it under Warnings; the PDF draws the same. */
export const DIM_AMBER = DIM.warn
const DIM_LOOK_WARN = { clr: DIM_AMBER, text: DIM_AMBER, bg: PLAN_KEPT.none, stroke: undefined, sw: PLAN_KEPT.lw.w0 }
const dimLook = L => !(L.level < 3) ? DIM_LOOK : (L.level === 2 || L.warn) ? DIM_LOOK_WARN : DIM_LOOK_SHORT
/** `line` [x1, y1, x2, y2] (level, or upright) with the stretch under `box` cut out: 0, 1 or 2 pieces. */
export function breakLine(p, box) {
  const [x1, y1, x2, y2] = p, horiz = Math.abs(y1 - y2) < 1e-6
  const lo = horiz ? Math.min(x1, x2) : Math.min(y1, y2), hi = horiz ? Math.max(x1, x2) : Math.max(y1, y2), at = horiz ? y1 : x1
  const across = horiz ? [box.y, box.y + box.h] : [box.x, box.x + box.w], along = horiz ? [box.x, box.x + box.w] : [box.y, box.y + box.h]
  if (at < across[0] || at > across[1] || along[1] <= lo || along[0] >= hi) return [p]
  const out = []
  if (along[0] > lo) out.push(horiz ? [lo, at, along[0], at] : [at, lo, at, along[0]])
  if (along[1] < hi) out.push(horiz ? [along[1], at, hi, at] : [at, along[1], at, hi])
  return out
}
/** (style-pass) a dimension's end tick: a 45° slash through (x, y), `half` long each side, leaning off the line's `dir`. */
export function dimTickOp(x, y, dir, half, stroke, strokeWidth) {
  const a = Math.atan2(dir[1], dir[0]) - (DIM.tick.angle * Math.PI) / 180, ux = Math.cos(a) * half, uy = Math.sin(a) * half
  return { op: 'line', name: 'dim-tick', dim: true, dir, points: [x - ux, y - uy, x + ux, y + uy], stroke, strokeWidth }
}
/** (style-pass) a dimension's value ops (its pill box and text) marked as one: `onLine` — centred on its line (`isHoriz`: the
 *  line upright; `len` its length), so the canvas moves it above the line when, at the size drawn, it does not fit. */
export function dimValue(ops, onLine, isHoriz, len) {
  return ops.map(o => (o.op === 'text' ? { ...o, dim: true, fontFamily: FONT, fontStyle: String(DIM.text.weight), ...(onLine ? { onLine: { alongX: !isHoriz, len } } : null) } : { ...o, dim: true }))
}
export function aisleLabelOps(L, lz, { solids = null, reject = null, dropIfNone = false } = {}) {
  const ops = aisleLabelOpsRaw(L, lz, { solids, reject, dropIfNone })
  // the line broken behind each value it carries (the value's box over it)
  const boxes = ops.filter(o => o.op === 'rect')
  const out = []
  for (const o of ops) {
    if (o.op !== 'line' || o.name) { out.push(o); continue }
    let pieces = [o.points]
    for (const b of boxes) pieces = pieces.flatMap(p => breakLine(p, { x: b.x, y: b.y, w: b.w, h: b.h }))
    for (const p of pieces) out.push({ ...o, points: p })
  }
  return out
}
/* `reject(box)`: a spot the value may not take besides `solids` (a cross-aisle); `dropIfNone`: no free spot — the value is left
   off (the line and its ticks stay) rather than drawn over something (dimensions C: never over another label) */
function aisleLabelOpsRaw(L, lz, { solids = null, reject = null, dropIfNone = false } = {}) {
  const { isHoriz, gapLo, gapHi, labelMid, positions } = L
  const look = dimLook(L)
  const fs = AISLE_LABEL_FONT_PX / lz, aw = 5 / lz, sw = 1 / lz, clr = look.clr
  // its words, and whether it sits centred in its aisle — turned along it when it is too long to lie across (hitTest.js aisleChip)
  const { text, turned, centred } = aisleChip(L, lz)
  const out = []
  for (const pos of positions) {
    const lx = isHoriz ? pos : labelMid, ly = isHoriz ? labelMid : pos
    // (dimensions C) the line from face to face, a tick at each end (was: arrowheads 3 px inside the faces)
    // (where the value goes is worked out from 3 px inside each face, as always — so every label stays where it was)
    const pad2 = 3 / lz, a1 = gapLo + pad2, a2 = gapHi - pad2, tk = aw * 0.7, f1 = gapLo, f2 = gapHi
    // (style-pass; STYLE.md §4) each tick a 45° slash through the face point (was: square across the line); the canvas
    // draws the line, the ticks and the value at their screen sizes (canvas2/dimDraw.jsx), the PDF at these drawing sizes
    if (isHoriz) {
      out.push({ op: 'line', dim: true, points: [lx, f1, lx, f2], stroke: clr, strokeWidth: sw },
        dimTickOp(lx, f1, [0, 1], tk, clr, sw), dimTickOp(lx, f2, [0, 1], tk, clr, sw))
    } else {
      out.push({ op: 'line', dim: true, points: [f1, ly, f2, ly], stroke: clr, strokeWidth: sw },
        dimTickOp(f1, ly, [1, 0], tk, clr, sw), dimTickOp(f2, ly, [1, 0], tk, clr, sw))
    }
    // (CLAUDE.md Rule 8 — the CAD text model) a pill longer than the gap it measures sits just past the arrow's end, on a
    // short leader — laid out once in drawing units, the same at every zoom
    const padX = AISLE_LABEL_PADX_PX / lz, along = isHoriz ? fs * 1.5 : text.length * fs * 0.62 + padX * 2, off = 4 / lz
    let px = lx, py = ly
    const fits = centred || !(along > a2 - a1 + 1e-6)
    if (centred && turned) {
      out.push(...dimValue(pillOps(lx, ly, text, fs, lz, { color: look.text, bg: look.bg, padX, heightScale: 1.5, rx: 2 / lz, stroke: look.stroke, strokeWidth: look.sw / lz, opacity: 0.95, turned }), false, isHoriz, f2 - f1))
      continue
    }
    if (solids && !centred) {
      /* (rack-round2 8) where the chip goes: centred between the arrow ends when it fits; else just past one end of the
         aisle on the side with free space — past either arrow end on a short leader, else beyond either end of the
         aisle along its run — the arrows always spanning the whole aisle. A spot on a rack, a column, a wall, a zone (or
         another chip: `solids` grows as they are laid out) is not taken. None free: as before (past the far end). */
      const pw = text.length * fs * 0.62 + padX * 2, ph = fs * 1.5, half = isHoriz ? ph / 2 : pw / 2, runHalf = isHoriz ? pw / 2 : ph / 2
      const boxAt = (cx, cy) => ({ x: cx - pw / 2, y: cy - ph / 2, w: pw, h: ph })
      const free = (b) => !solids.some(q => Math.min(b.x + b.w, q.x + q.w) - Math.max(b.x, q.x) > 0.5 && Math.min(b.y + b.h, q.y + q.h) - Math.max(b.y, q.y) > 0.5) && !(reject && reject(b))
      const at = (u, v) => (isHoriz ? [u, v] : [v, u])                 // (along the run, across the gap) → world
      const cands = []
      if (fits) cands.push({ p: at(pos, labelMid), lead: null })
      cands.push({ p: at(pos, a2 + off + half), lead: isHoriz ? [lx, a2, lx, a2 + off] : [a2, ly, a2 + off, ly] })
      cands.push({ p: at(pos, a1 - off - half), lead: isHoriz ? [lx, a1, lx, a1 - off] : [a1, ly, a1 - off, ly] })
      if (Number.isFinite(L.runLo) && Number.isFinite(L.runLen)) {
        // beyond either end along the run: in line with the aisle, else just to either side of it (a face on a wall: the
        // chip beside the rack's end, on the floor)
        const r0 = L.runLo - off * 3 - runHalf, r1 = L.runLo + L.runLen + off * 3 + runHalf   // clear of the rack's outline at any zoom
        for (const v of [labelMid, a2 + off + half, a1 - off - half]) {
          cands.push({ p: at(r0, v), lead: null }, { p: at(r1, v), lead: null })
        }
        // (bom-setups B1) a longer chip ("0" · needs 10' 6"") with a neighbour at either end: further along the run, a chip
        // length at a time, beside the rack on the floor
        for (let k = 1; k <= 4; k++) for (const v of [a2 + off + half, a1 - off - half, labelMid]) {
          const step = k * (runHalf * 2 + off)
          cands.push({ p: at(r0 - step, v), lead: null }, { p: at(r1 + step, v), lead: null })
        }
      }
      const pick = cands.find(c => free(boxAt(c.p[0], c.p[1])))
      if (pick) {
        ;[px, py] = pick.p
        if (pick.lead) out.push({ op: 'line', name: 'aisle-leader', points: pick.lead, stroke: clr, strokeWidth: sw })
        solids.push(boxAt(px, py))
        out.push(...dimValue(pillOps(px, py, text, fs, lz, { color: look.text, bg: look.bg, padX, heightScale: 1.5, rx: 2 / lz, stroke: look.stroke, strokeWidth: look.sw / lz, opacity: 0.95 }), px === lx && py === ly, isHoriz, f2 - f1))
        continue
      }
      if (dropIfNone) continue
    }
    if (!fits) {
      /* (style-pass) the layout's place is kept (positions do not change in this pass): past its end on a short leader. STYLE.md
         §4's "above the line, never at its end" applies at draw time to a value grown to its minimum (canvas2/minText.js
         onLine); moving the laid-out place too is a question for PP (it moves click targets — REG-basics). */
      const c = a2 + off + along / 2
      if (isHoriz) py = c; else px = c
      out.push({ op: 'line', name: 'aisle-leader', points: isHoriz ? [lx, a2, lx, a2 + off] : [a2, ly, a2 + off, ly], stroke: clr, strokeWidth: sw })
    }
    out.push(...dimValue(pillOps(px, py, text, fs, lz, { color: look.text, bg: look.bg, padX, heightScale: 1.5, rx: 2 / lz, stroke: look.stroke, strokeWidth: look.sw / lz, opacity: 0.95 }), px === lx && py === ly, isHoriz, f2 - f1))
  }
  return out
}

/** The pill boxes of the aisle width labels (`aisles`: each aisle object's label, at its own Label size)
 *  and the cross-aisle width labels (`cross`: the layout's cross-aisles), as `aisleLabelOps` draws them —
 *  read off its own rect ops, so they are exactly what is on the drawing. A column clearance label keeps
 *  clear of these (clearanceOps' `avoid`): the aisle width label has priority. */
export function aisleLabelBoxes(objects, gridSize = 40, labelSize, { aisles = true, cross = true, profile = null, whole = false } = {}) {
  /* `whole`: one box per label round all it draws — its arrow across the gap too (a section's tag keeps off it) */
  const out = [], take = (ops) => {
    if (!whole) { for (const o of ops) if (o.op === 'rect') out.push({ x: o.x, y: o.y, w: o.w, h: o.h }); return }
    const xs = [], ys = []
    for (const o of ops) {
      if (o.op === 'rect') { xs.push(o.x, o.x + o.w); ys.push(o.y, o.y + o.h) }
      else if (Array.isArray(o.points)) for (let i = 0; i + 1 < o.points.length; i += 2) { xs.push(o.points[i]); ys.push(o.points[i + 1]) }
    }
    if (xs.length) { const x0 = Math.min(...xs), y0 = Math.min(...ys); out.push({ x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 }) }
  }
  const gapR = aisles ? equipmentResolver(objects, gapBase()) : null
  if (aisles) for (const a of objects) {
    if (!a || a.type !== 'aisle') continue
    if (!aisleGapShown(a, objects, gridSize, gapR.pair(a.row1Id, a.row2Id))) continue      // not drawn (hitTest.js gapShown)
    const lz = textLz('aisle', gridSize, a.labelSizeIn)
    const L = aisleLabelLayout(a, objects, gridSize, { profile, lz })
    if (L) take(aisleLabelOps(L, lz))
  }
  if (cross) { const lz = textLz('aisle', gridSize); for (const L of crossAisleLabels(objects, gridSize, { profile, lz })) take(aisleLabelOps(L, lz)) }
  return out
}

/** One column standing in an aisle: the red aisle shade when pinched (with `warnings` — the Checks layer
 *  shown), and the clearance arrows + distance pills on BOTH sides, always (only the red "under travel"
 *  ones when the Column labels switch is off). */
export function clearanceOps(block, col, lz, gridSize = 40, showLabels = true, avoid = [], { warnings = true, solids = [], reject = null } = {}) {
  if (!col || !block.axis) return []
  /* only the aisle labels a pill could reach (the PDF hands every label on the sheet) */
  if (avoid.length) {
    const R = (Math.max(Math.abs(block.nearClearFt || 0), Math.abs(block.farClearFt || 0)) + 1) * gridSize + 160 / lz
    const x0 = col.x - R, x1 = col.x + col.w + R, y0 = col.y - R, y1 = col.y + col.h + R
    avoid = avoid.filter(r => r.x < x1 && r.x + r.w > x0 && r.y < y1 && r.y + r.h > y0)
  }
  /* `solids`: the racks and columns ({ x, y, w, h }) — a number is never drawn on one (STUDIO.md §7) */
  { const R = 4 * gridSize + 120 / lz, x0 = col.x - R, x1 = col.x + col.w + R, y0 = col.y - R, y1 = col.y + col.h + R
    solids = solids.filter(r => r.x < x1 && r.x + r.w > x0 && r.y < y1 && r.y + r.h > y0) }
  const cfs = 9.5 / lz                                // the number: 9.5 at the label size (C18)
  const out = []
  const warn = warnings ? aisleWarningRect(block, col) : null
  // (bom-setups B1, PP: no dashed box or fill on a problem) the red arrows and "<actual> · needs <required>" say it — was: the
  // aisle stretch shaded red in a dashed box (`aisle-warning`)
  void warn
  const vertArrow = block.axis === 'y'                // the gap runs along y: the arrow is vertical, a pill steps off it in x
  const marks = visibleClearanceMarks(block, col, lz, gridSize, showLabels).map(m => {
    /* A gap shorter than its own label can't hold it: slide the pill off to
       the side of the arrow instead of over the column and rack (text is
       always horizontal, so the pill's extent along the arrow differs by
       orientation). */
    const pillW = m.label.text.length * cfs * 0.56, pillH = cfs * 1.25
    const across = vertArrow ? pillW : pillH
    const step = across / 2 + 6 / lz                  // a number touching a face: beside the column, this far off the line
    const off = m.stub ? step : 0
    const lx = m.label.x + (vertArrow ? off : 0), ly = m.label.y - (vertArrow ? 0 : off)
    return { m, lx, ly, step, w: pillW, h: pillH, pill: { x: lx - pillW / 2, y: ly - pillH / 2, w: pillW, h: pillH } }
  })
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  const onSolid = (p) => solids.some(r => hit(p, r))
  // (PP) a number never outside the building, nor on its edge (`reject`)
  const outside = (p) => !!(reject && reject(p))
  const clashes = (p) => avoid.some(r => hit(p, r)) || onSolid(p) || outside(p)
  const rectAt = (k, x, y) => ({ x: x - k.w / 2, y: y - k.h / 2, w: k.w, h: k.h })
  const place = (k, lx, ly) => { k.lx = lx; k.ly = ly; k.pill = rectAt(k, lx, ly) }
  /* Where each label may go, nearest its own place first: along its arrow (column edge to what stands on that
     side — its own place, the arrow's ends, just past each aisle label) and, at each, on the arrow or stepped
     off it to either side (one or two pill-widths). The aisle width labels have priority and the column's two
     labels may not overlap each other: the pair nearest home that meets both is drawn; with none, the pair
     that breaks the fewest. Never hidden — a column always shows its clear distance on both sides. */
  const u = vertArrow ? 'y' : 'x', len = u === 'y' ? 'h' : 'w'
  const spots = (k) => {
    const ends = [k.m.shaft[0][u], k.m.arrowhead[0][u]], lo = Math.min(...ends), hi = Math.max(...ends)
    const half = k[len] / 2, eps = 0.5 / lz, c0 = u === 'x' ? k.lx : k.ly
    // a number in its gap stays wholly in it: its centre at least half its length from either end
    const lo2 = k.m.stub ? lo : lo + half + 2 / lz, hi2 = k.m.stub ? hi : hi - half - 2 / lz
    const along = [c0, lo2, hi2]
    for (const r of avoid) along.push(r[u] - half - eps, r[u] + r[len] + half + eps)
    const line = vertArrow ? k.m.label.x : k.m.label.y
    const v = vertArrow ? 'x' : 'y', vlen = v === 'x' ? 'w' : 'h', vhalf = k[vlen] / 2
    // across the arrow: on it, one or two steps either side, and just past any aisle label within four steps
    // a number in its line's break stays on the line; one touching a face may step either side
    const offs = k.m.stub ? [0, k.step, -k.step, 2 * k.step, -2 * k.step] : [0]
    if (k.m.stub) for (const r of avoid) for (const e of [r[v] - vhalf - eps, r[v] + r[vlen] + vhalf + eps]) {
      const o = vertArrow ? e - line : line - e
      if (Math.abs(o) <= 4 * k.step) offs.push(o)
    }
    const out = []
    for (const c of along) {
      if (c !== c0 && (c < lo2 - 1e-9 || c > hi2 + 1e-9)) continue
      for (const o of offs) {
        const x = vertArrow ? line + o : c, y = vertArrow ? c : line - o
        const r = rectAt(k, x, y)
        out.push({ x, y, r, d: Math.hypot(x - k.lx, y - k.ly), bad: clashes(r) ? 1 : 0 })
      }
    }
    return out.sort((p, q) => p.d - q.d).slice(0, 60)          // the nearest few dozen are plenty
  }
  if (marks.length === 1) {
    const k = marks[0]
    if (clashes(k.pill)) { const ok = spots(k).find(p => !p.bad); if (ok) place(k, ok.x, ok.y) }
  } else if (marks.length === 2) {
    const [p, q] = marks
    if (clashes(p.pill) || clashes(q.pill) || hit(p.pill, q.pill)) {
      const sp = spots(p), sq = spots(q)
      let best = null
      for (const a of sp) for (const b of sq) {
        const bad = (hit(a.r, b.r) ? 10 : 0) + a.bad + b.bad, d = a.d + b.d
        if (!best || bad < best.bad || (bad === best.bad && d < best.d)) best = { a, b, bad, d }
      }
      place(p, best.a.x, best.a.y); place(q, best.b.x, best.b.y)
    }
  }
  /* The look (STUDIO.md §2, PlanDetail C18): a thin dotted #9AA29C line from the column to the face, no arrowheads,
     the number (ft-in, #767C74, Plus Jakarta Sans 600) in a break in the line; under travel in red. Touching a face:
     the number only, beside the column. (doors-edit fixes, CLAUDE.md Rule 8 — was: a number whose gap is shorter than
     the number itself was not drawn) A number too long for its gap — or with no room on its line clear of a rack, a
     column or an aisle label — moves OUTSIDE its gap: stepped off the line onto the aisle floor beside it (along the
     aisle), with a short leader back to the middle of the line; never hidden, never on a rack or a column while there is
     a spot clear of them. Its box is kept (an invisible rect before the text, as a pill) so the selection bar keeps off it. */
  const outSpot = (k) => {
    const line = vertArrow ? k.m.label.x : k.m.label.y, c = vertArrow ? k.m.label.y : k.m.label.x
    const others = marks.filter(q => q !== k && (q.inGap || q.placedOut)).map(q => q.pill)
    // off the line (one to six steps either side), and slid along it (up to three of its own lengths) — nearest first
    const len = vertArrow ? k.h : k.w, cands = []
    // (PP) within its own aisle only (block.gapStart … gapEnd along the line): never slid into the next aisle; wider than the
    // aisle — centred in it, under the column
    const A0 = Number.isFinite(block.gapStart) ? block.gapStart : -Infinity, A1 = Number.isFinite(block.gapEnd) ? block.gapEnd : Infinity
    const inAisle = (cc) => (A1 - A0 >= len ? cc - len / 2 >= A0 - 1e-6 && cc + len / 2 <= A1 + 1e-6 : Math.abs(cc - (A0 + A1) / 2) < 1e-6)
    const centres = []
    for (let sl = -6; sl <= 6; sl++) centres.push(c + sl * len)
    // (a number not well inside its aisle — its text far larger than the aisle it measures: placed as before, nearest first)
    const wide = !(A1 - A0 >= len * 2)
    if (!wide && Number.isFinite(A0) && Number.isFinite(A1)) centres.push((A0 + A1) / 2, A0 + len / 2, A1 - len / 2)
    // (every spot in its own aisle on another label — the text far larger than the aisle: as before, anywhere near inside)
    const spots = (own) => {
      const cs = []
      for (let n = -10; n <= 10; n++) for (const cc of centres) {
        if (!n && cc === c) continue
        if (own && !inAisle(cc)) continue
        const o = n * k.step, d = cc - c, x = vertArrow ? line + o : cc, y = vertArrow ? cc : line - o
        cs.push({ x, y, d: Math.hypot(o, d), on: !n })
      }
      // (PP) slid along its own line first, nearest its own place; then off it — never outside the building or on its edge
      // (the wider search: nearest first, as before)
      return own ? cs.sort((p, q) => (p.on === q.on ? p.d - q.d : p.on ? -1 : 1)) : cs.sort((p, q) => p.d - q.d)
    }
    if (!wide) cands.push(...spots(true))
    let best = null
    const all = wide ? spots(false) : [...cands, null, ...spots(false)]
    for (const q of all) {
      // (its own aisle had a spot off every label: kept — a number wider than its aisle (text far larger than drawn): as before)
      if (q === null) { if (best && best.bad < 4) break; continue }
      // over a label (an aisle label, the other number) is worse than over a rack or column (CLAUDE.md Rule 8: labels never
      // overlap); with no spot clear of all of them, the number still shows — at the least bad spot, never hidden
      const r = rectAt(k, q.x, q.y), bad = (avoid.some(p => hit(p, r)) ? 4 : 0) + (others.some(p => hit(p, r)) ? 4 : 0) + (outside(r) ? 8 : 0) + (onSolid(r) ? 1 : 0)
      if (!best || bad < best.bad) best = { x: q.x, y: q.y, bad }
      if (!bad) break
    }
    return best
  }
  // (PP) its line broken behind a label in its way (an aisle value, another number)
  const behind = (ls) => ls.flatMap(o => { let ps = [o.points]; for (const r of avoid) ps = ps.flatMap(p => breakLine(p, r)); return ps.map(p => ({ ...o, points: p })) })
  for (const k of marks) {
    const { m } = k
    const a = m.stub ? null : { x0: m.shaft[0].x, y0: m.shaft[0].y, x1: m.arrowhead[0].x, y1: m.arrowhead[0].y }
    const gapLen = a ? Math.hypot(a.x1 - a.x0, a.y1 - a.y0) : 0
    const tw = m.label.text.length * cfs * 0.56, th = cfs * 1.25, along = vertArrow ? th : tw
    k.inGap = m.stub || (gapLen >= along + 4 / lz && !clashes(k.pill))
  }
  for (const k of marks) {
    const { m } = k
    const a = m.stub ? null : { x0: m.shaft[0].x, y0: m.shaft[0].y, x1: m.arrowhead[0].x, y1: m.arrowhead[0].y }
    const tw = m.label.text.length * cfs * 0.56, th = cfs * 1.25, along = vertArrow ? th : tw
    // touching a face: beside the column, hidden only when no spot there is clear of a rack or column (as before)
    if (m.stub && clashes(k.pill)) continue
    const fits = k.inGap
    let leader = null
    if (!fits) {
      // (CLAUDE.md Rule 8 — the CAD text model) too long for its gap at its real size: just outside it, on a short leader
      // from the line's middle — laid out once in drawing units, the same at every zoom
      const s = outSpot(k), mx = m.label.x, my = m.label.y
      // no spot near clear of every other label (an aisle label, another number): left out — labels never overlap
      if (s.bad >= 4) continue
      place(k, s.x, s.y); k.placedOut = true
      leader = vertArrow ? [mx, my, s.x - Math.sign(s.x - mx) * tw / 2, my] : [mx, my, mx, s.y - Math.sign(s.y - my) * th / 2]
    }
    const { lx, ly } = k
    const line = m.short ? SHORT_COLOR : CLEAR_LINE, ink = m.short ? SHORT_COLOR : CLEAR_INK
    if (a) {
      if (fits) {
        // the line, broken round the number (where it was placed along the line)
        const c = vertArrow ? ly : lx, lo = Math.min(vertArrow ? a.y0 : a.x0, vertArrow ? a.y1 : a.x1), hi = Math.max(vertArrow ? a.y0 : a.x0, vertArrow ? a.y1 : a.x1)
        const b0 = Math.max(lo, c - along / 2 - 2 / lz), b1 = Math.min(hi, c + along / 2 + 2 / lz)
        const seg = (p, q) => (q - p > 1e-6 ? behind([{ op: 'line', points: vertArrow ? [a.x0, p, a.x0, q] : [p, a.y0, q, a.y0], stroke: line, strokeWidth: PLAN_KEPT.lw.w1 / lz, dash: [2 / lz, 2 / lz] }]) : [])
        out.push(...seg(lo, b0), ...seg(b1, hi))
      } else {
        out.push(...behind([{ op: 'line', points: [a.x0, a.y0, a.x1, a.y1], stroke: line, strokeWidth: PLAN_KEPT.lw.w1 / lz, dash: [2 / lz, 2 / lz] }]))
      }
    }
    if (leader) out.push({ op: 'line', name: 'clearance-leader', points: leader, stroke: line, strokeWidth: PLAN_KEPT.lw.w0_8 / lz })
    out.push({ op: 'rect', x: lx - tw / 2, y: ly - th / 2, w: tw, h: th, fill: PLAN_KEPT.none, opacity: 0 },
      { op: 'text', x: lx - tw / 2, y: ly - th / 2, w: tw, h: th, text: m.label.text, fontSize: cfs, fill: ink, fontFamily: CLEAR_FONT, fontStyle: PLAN_KEPT.weight.semibold })
  }
  return out
}
/** Every block's clearance ops, laid out in one pass: each number keeps clear of the aisle labels (`avoid`) and of every
 *  number placed before it — two columns' numbers never land on each other (CLAUDE.md Rule 8). `colOf(b)`: its column. */
export function clearanceOpsAll(blocks, colOf, lz, gridSize = 40, showLabels = true, avoid = [], opts = {}) {
  const out = [], placed = [...avoid]
  for (const b of blocks) {
    const ops = clearanceOps(b, colOf(b), lz, gridSize, showLabels, placed, opts)
    for (const o of ops) if (o.op === 'text') placed.push({ x: o.x, y: o.y, w: o.w, h: o.h })
    out.push(ops)
  }
  return out
}
/** What a clearance number may never sit on: every rack's footprint and every column ({ x, y, w, h }, world px). */
/** (rack-round2 8) What an aisle chip may never sit on: every rack and column (clearanceSolids), every zone, and each
 *  building's walls (a band each side, its wall's thickness, on both faces). World px boxes. */
export function chipSolids(objects, gridSize = 40) {
  const out = clearanceSolids(objects, gridSize)
  for (const o of objects || []) {
    if (typeof o?.type !== 'string') continue
    if (o.type.startsWith('zone_') && o.width > 0 && o.height > 0) out.push({ x: o.x, y: o.y, w: o.width, h: o.height })
    if (!o.type.startsWith('fp_')) continue
    const P = Array.isArray(o.fpVerts) && o.fpVerts.length >= 3 ? o.fpVerts : [{ x: o.x, y: o.y }, { x: o.x + o.width, y: o.y }, { x: o.x + o.width, y: o.y + o.height }, { x: o.x, y: o.y + o.height }]
    const t = (o.wallThicknessFt || 0.25) * gridSize
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; out.push({ x: Math.min(a.x, b.x) - t, y: Math.min(a.y, b.y) - t, w: Math.abs(b.x - a.x) + 2 * t, h: Math.abs(b.y - a.y) + 2 * t }) }
  }
  return out
}
export function clearanceSolids(objects, gridSize = 40) {
  const out = []
  for (const o of objects || []) {
    if (!o) continue
    if (typeof o.type === 'string' && o.type.startsWith('rack_')) { const f = rackFootprint(o); if (f && f.w > 0) out.push({ x: f.x, y: f.y, w: f.w, h: f.h }) }
    else if (o.type === 'column_grid' && o.showGrid !== false) for (const c of expandColumnGrid(o, gridSize, objects)) out.push({ x: c.x, y: c.y, w: c.w, h: c.h })
  }
  return out
}
const CLEAR_LINE = PLAN_KEPT.color.gridline, CLEAR_INK = PLAN_KEPT.color.steel, CLEAR_FONT = "'Plus Jakarta Sans', system-ui, sans-serif"

/* ── marks on a rack, drawn in its local frame and turned with it ─────────── */
const grow = (r, lz) => {
  const min = MIN_MARK_PX / lz
  const width = Math.max(r.width, min), height = Math.max(r.height, min)
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2
  return { x: cx - width / 2, y: cy - height / 2, width, height }
}
/** local (unrotated) point -> world, turning about the rack's centre (spin()'s pivot). */
const turner = (obj) => {
  const a = ((obj.rotation || 0) * Math.PI) / 180
  if (!a) return (x, y) => [x, y]
  const cx = obj.x + obj.width / 2, cy = obj.y + obj.height / 2, c = Math.cos(a), s = Math.sin(a)
  return (x, y) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]
}
const crossOps = (r, T, color, sw) => [
  { op: 'line', points: [...T(r.x, r.y), ...T(r.x + r.width, r.y + r.height)], stroke: color, strokeWidth: sw },
  { op: 'line', points: [...T(r.x + r.width, r.y), ...T(r.x, r.y + r.height)], stroke: color, strokeWidth: sw },
]

/** The pallet positions a column blocks, in the rack's own (unrotated) frame
 *  — one rect per position and face. The X marks below and Check layout's
 *  highlight both come from this, so they always mark the same spots. */
export function blockedPositionRects(c, obj, gridSize) {
  if (c.bayIndex == null || !obj) return []
  const out = []
  for (const f of c.faces || [0]) for (const p of c.positionIndices || []) {
    if (isEmptySide(obj, c.bayIndex, f)) continue   // an empty bay side holds nothing to block (utils/bayEmpty.js)
    const raw = positionRectForIndex(obj, gridSize, c.bayIndex, p, f)
    if (raw && raw.width > 0) out.push(raw)
  }
  return out
}

/** The red X on each pallet position a column blocks (in-rack or pick zone). */
export function blockedFaceOps(c, obj, gridSize, lz) {
  const T = turner(obj), sw = 2 / lz, out = []
  for (const raw of blockedPositionRects(c, obj, gridSize)) out.push(...crossOps(grow(raw, lz), T, RED, sw))
  return out
}

/** (drag-clean 2) the boxes a set of mark ops covers (each X line, each flag polygon) — what a flue value slides off. */
export function markOpBoxes(ops) {
  const out = []
  for (const q of ops || []) {
    const p = q && q.points
    if (!p || p.length < 4) continue
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = 0; i + 1 < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]) }
    out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
  }
  return out
}

/** The orange flag on an upright frame a column overlaps. */
export function uprightOps(h, obj, gridSize, lz) {
  if (!obj) return []
  const T = turner(obj), sw = 2 / lz
  return uprightFramesLocal(obj, gridSize).filter(f => f.upright === h.upright && h.faces.includes(f.face)).map(f => {
    const r = grow({ x: f.x, y: f.y, width: f.w, height: f.h }, lz)
    return { op: 'poly', points: [...T(r.x, r.y), ...T(r.x + r.width, r.y), ...T(r.x + r.width, r.y + r.height), ...T(r.x, r.y + r.height)],
      fill: problemFill(ORANGE), stroke: ORANGE, strokeWidth: sw }   // (style-pass; STYLE.md §6: 14 % fill)
  })
}

/** The red cross over a bay that holds no pallet position at all. */
export function oversizedOps(obj, gridSize, lz) {
  const bad = oversizedBayIndices(obj.beams, obj.palletWIn || 40)
  if (!bad.length) return []
  const T = turner(obj), out = []
  for (const b of bad) for (const [s, raw] of bayRectForIndex(obj, gridSize, b).entries()) if (!isEmptySide(obj, b, s)) out.push(...crossOps(grow(raw, lz), T, RED, 2 / lz))
  return out
}

/** (dimensions E; PP) your own dimension laid out (utils/userDims.js userDimGeom → g) as drawing ops: drawn as the automatic
 *  ones are, its line broken behind any label it crosses (g.cuts — never over a label), short extension lines to its ends. The
 *  screen (DimensionLabels.jsx) and the PDF draw it the same. */
export function userDimOps(g, lz) {
  const ops = aisleLabelOps(g.L, lz), out = []
  for (const o of ops) {
    if (o.op !== 'line' || o.name || !(g.cuts && g.cuts.length)) { out.push(o); continue }
    let pieces = [o.points]
    for (const b of g.cuts) pieces = pieces.flatMap(p => breakLine(p, b))
    for (const p of pieces) out.push({ ...o, points: p })
  }
  // (style-pass) an extension line: `from` the object, `to` the dimension line — the canvas draws it 2 px off the object to
  // 4 px past the line (STYLE.md §4); the PDF the drawing-size line
  const X = g.L && !g.L.isHoriz
  for (const e of g.ext) out.push({ op: 'line', name: 'dim-ext', dim: true, from: [e[0], e[1]], to: X ? [e[0], g.at] : [g.at, e[1]], points: e, stroke: DIM_BLUE, strokeWidth: PLAN_KEPT.lw.w1 / lz })
  return out
}

/** (PP) A selected dimension: its line (and ticks) slightly thicker, in the same blue — no box, nothing else. Names the line
 *  `dim-selected`. */
export function selectedDim(ops, on) {
  if (!on) return ops
  return ops.map(o => (o.op === 'line' && (!o.name || o.name === 'dim-tick') ? { ...o, strokeWidth: (o.strokeWidth || 1) * 2, bold: true, name: o.name || 'dim-selected' } : o))
}

/** (PP) A dimension whose value would land on something (`solids`, `reject`): its station slid along the run — the value
 *  and its line with it — to the nearest free spot, as near its own place as can be, inside the run. A value that does not
 *  fit its gap, or with no free spot on the run: `L` as it was (aisleLabelOps then places it past an end). */
export function slideToFree(L, lz, solids = [], reject = null) {
  const pos = L.positions && L.positions[0]
  if (!Number.isFinite(pos) || !Number.isFinite(L.runLo) || !Number.isFinite(L.runLen)) return L
  const { text, turned, centred } = aisleChip(L, lz)
  if (turned) return L
  const fs = AISLE_LABEL_FONT_PX / lz, padX = AISLE_LABEL_PADX_PX / lz, pw = text.length * fs * 0.62 + padX * 2, ph = fs * 1.5
  const along = L.isHoriz ? ph : pw
  const runHalf = L.isHoriz ? pw / 2 : ph / 2, lo = L.runLo + runHalf + 2 / lz, hi = L.runLo + L.runLen - runHalf - 2 / lz
  // (PP) a value too wide for its gap (a flue): its station kept far enough in from the run's ends for the value to sit on the run
  if (!centred && along > L.gapHi - L.gapLo - 6 / lz + 1e-6) return lo <= hi && (pos < lo || pos > hi) ? { ...L, positions: [Math.min(hi, Math.max(lo, pos))] } : L
  const boxAt = (p) => (L.isHoriz ? { x: p - pw / 2, y: L.labelMid - ph / 2, w: pw, h: ph } : { x: L.labelMid - pw / 2, y: p - ph / 2, w: pw, h: ph })
  const free = (b) => !(solids || []).some(q => Math.min(b.x + b.w, q.x + q.w) - Math.max(b.x, q.x) > 0.5 && Math.min(b.y + b.h, q.y + q.h) - Math.max(b.y, q.y) > 0.5) && !(reject && reject(b))
  if (free(boxAt(pos))) return L
  const step = Math.max(runHalf / 2, 1 / lz)
  for (let k = 1; k * step <= L.runLen; k++) for (const p of [pos - k * step, pos + k * step]) {
    if (p < lo - 1e-9 || p > hi + 1e-9) continue
    if (free(boxAt(p))) return { ...L, positions: [p] }
  }
  return L
}
