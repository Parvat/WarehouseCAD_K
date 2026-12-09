// gapDims.js — (dimensions, section B) the automatic dimensions the aisle objects do not cover: a wall to the first and the
// last row, and the flue of a back-to-back (double) row. Each is laid out in the aisle label's shape (hitTest.js
// aisleLabelLayout: { isHoriz, gapLo, gapHi, labelMid, positions, runLo, runLen, text, level }) and drawn by the same
// dimension ops (render/labelOps.js aisleLabelOps), so every automatic dimension looks the same. Pure: the canvas
// (DimensionLabels.jsx GapDims) and the PDF both draw from it.
//
//   - a wall gap: from a row's face to the inner face of the wall across from it, over the row's run, where nothing stands
//     between them (another rack, a zone); none when the row touches the wall;
//   - a flue: the gap between the two halves of a double row, along its run.
// Rows square to the building (0, 90, 180, 270°) — as the aisle pairing; an angled row has none yet.
import { rackFootprint } from '../generate/rackFootprint'
import { innerOutline } from '../utils/floorGeom'
import { fmtPx } from '../utils/units'
import { ruleIn, levelOf, atStandard } from '../rules/checkRules'   // (rules) the Flue between back-to-back rows

const FP = /^fp_/, RACK = /^rack_/
const square = (r) => (((r.rotation || 0) % 90) + 90) % 90 === 0
const inside = (p, b) => p.x >= b.x0 - 0.5 && p.x <= b.x1 + 0.5 && p.y >= b.y0 - 0.5 && p.y <= b.y1 + 0.5

/** The inner box of building `fp` (the floor inside its walls, world px). */
function innerBox(fp, gs) {
  const p = innerOutline(fp, gs)
  const xs = p.map(q => q.x), ys = p.map(q => q.y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

/** (PP) The smallest flue the project allows (Project settings → Advanced → Flue, inches; 6 by default) from the elevations
 *  table `T`. */
export const flueMinIn = (T) => { const v = T?.project?.advanced?.flueIn; return ruleIn('flue', Number.isFinite(v) && v > 0 ? v : 6, T) }
/** (PP) Whether flue dimension `L` is drawn: below its minimum always; else only with the View card's Flue dimensions on, or
 *  its row selected (`selected`: a Set of ids). Every other dimension: always. */
export const flueShown = (L, { flueDims = false, selected = null } = {}) => L.kind !== 'flue' || flueDims || L.level < 3 || !!(selected && selected.has(L.rackId))

/** Every wall gap and flue in `objects` → layouts (aisleLabelOps' shape) with a `key` and the rack they measure (`rackId`).
 *  `flueMin`: the smallest flue, inches (flueMinIn) — a flue under it graded a warning, saying what it needs. */
export function gapDims(objects, gs = 40, { flueMin = 6 } = {}) {
  const out = []
  const all = objects || []
  for (const fp of all.filter(o => o && FP.test(o.type || ''))) {
    const B = innerBox(fp, gs)
    const racks = all.filter(o => o && RACK.test(o.type || '') && square(o)).map(r => ({ r, f: rackFootprint(r) }))
      .filter(({ f }) => inside({ x: f.x + f.w / 2, y: f.y + f.h / 2 }, B))
    // what can stand between a row and a wall: the other racks and the zones
    // the pairs an aisle object already measures (DimensionLabels.jsx AisleLabel)
    const paired = new Set(all.filter(o => o && o.type === 'aisle').flatMap(a => [a.row1Id + '|' + a.row2Id, a.row2Id + '|' + a.row1Id]))
    const blocks = [...racks.map(q => ({ id: q.r.id, x: q.f.x, y: q.f.y, w: q.f.w, h: q.f.h })),
      ...all.filter(o => o && /^zone_/.test(o.type || '') && o.width > 0 && o.height > 0).map(z => ({ id: z.id, x: z.x, y: z.y, w: z.width, h: z.height }))]
    for (const { r, f } of racks) {
      const horiz = !f.rotated                                 // at 0 or 180°: the run along x, its gaps across, in y
      const runLo = horiz ? f.x : f.y, runLen = horiz ? f.w : f.h, runHi = runLo + runLen
      const lo = horiz ? f.y : f.x, hi = horiz ? f.y + f.h : f.x + f.w
      const wallLo = horiz ? B.y0 : B.x0, wallHi = horiz ? B.y1 : B.x1
      const overlapsRun = (b) => Math.min(runHi, horiz ? b.x + b.w : b.y + b.h) - Math.max(runLo, horiz ? b.x : b.y) > 1
      const across = (b) => (horiz ? [b.y, b.y + b.h] : [b.x, b.x + b.w])
      const add = (kind, gLo, gHi) => {
        if (gHi - gLo <= 0.5) return
        out.push({ key: kind + ':' + r.id, kind, rackId: r.id, isHoriz: horiz, gapLo: gLo, gapHi: gHi, labelMid: (gLo + gHi) / 2,
          positions: [runLo + runLen / 2], runLo, runLen, text: fmtPx(gHi - gLo, gs, 'plan', 'plain'), level: 3 })
      }
      // the wall before it, and after it: only with nothing between
      if (!blocks.some(b => b.id !== r.id && overlapsRun(b) && across(b)[1] <= lo + 0.5 && across(b)[1] > wallLo - 0.5)) add('wall-lo', wallLo, lo)
      if (!blocks.some(b => b.id !== r.id && overlapsRun(b) && across(b)[0] >= hi - 0.5 && across(b)[0] < wallHi + 0.5)) add('wall-hi', hi, wallHi)
      // (spec B) the next row across, of any type, where no aisle covers the pair (a rack placed by hand, a drive-in …):
      // measured where the two overlap, with nothing between
      const next = racks.filter(q => q.r.id !== r.id && (!q.f.rotated) === horiz && overlapsRun({ x: q.f.x, y: q.f.y, w: q.f.w, h: q.f.h }) && across(q.f)[0] >= hi - 0.5)
        .sort((p, q) => across(p.f)[0] - across(q.f)[0])[0]
      if (next && !paired.has(r.id + '|' + next.r.id) && !blocks.some(b => b.id !== r.id && b.id !== next.r.id && overlapsRun(b) && across(b)[0] >= hi - 0.5 && across(b)[1] <= across(next.f)[0] + 0.5)) {
        const gLo = hi, gHi = across(next.f)[0]
        if (gHi - gLo > 0.5) {
          const o0 = Math.max(runLo, horiz ? next.f.x : next.f.y), o1 = Math.min(runHi, horiz ? next.f.x + next.f.w : next.f.y + next.f.h)
          out.push({ key: 'rows:' + r.id + ':' + next.r.id, kind: 'rows', rackId: r.id, rackIds: [r.id, next.r.id], rowIds: [r.id, next.r.id], isHoriz: horiz, gapLo: gLo, gapHi: gHi,
            labelMid: (gLo + gHi) / 2, positions: [(o0 + o1) / 2], runLo: o0, runLen: o1 - o0, text: fmtPx(gHi - gLo, gs, 'plan', 'plain'), level: 3 })
        }
      }
      // a double row's flue
      if (r.type === 'rack_double_row') {
        const flue = ((r.flueSpaceIn ?? 9) / 12) * gs, half = (hi - lo - flue) / 2
        if (flue > 0.5 && half > 0) {
          add('flue', lo + half, lo + half + flue)
          // (PP) at the pair's end frame, not across its middle bay — a click on a bay still picks the bay
          out[out.length - 1].positions = [runLo + ((r.uprightWidth || 3) / 12) * gs / 2]
          const need = (flueMin / 12) * gs
          // (rules) its level: Off — not graded; Error — red; Warning (its Standard) — amber, as always
          const lv = levelOf('flue')
          if (flue < need - 0.5 && lv !== 'off') Object.assign(out[out.length - 1], { level: atStandard('flue') || lv === 'warning' ? 2 : 1, warn: lv !== 'error', text: fmtPx(flue, gs, 'plan', 'plain') + ' · needs ' + fmtPx(need, gs, 'plan', 'plain') })
        }
      }
    }
  }
  return out
}

/** (dimensions D; design/dimensions.png panel 2) While rows are dragged: the gap on each side of them, live — from the moving
 *  rows' outer box (several rows: the outer gaps) across to the nearest face that overlaps their run (another rack, a
 *  zone), else the wall. `ids`: the moving racks; `objects`: the layout as it is drawn now (the drag applied). → layouts. */
export function dragGaps(objects, ids, gs = 40) {
  const all = objects || [], moving = all.filter(o => o && RACK.test(o.type || '') && ids.has(o.id))
  if (!moving.length) return []
  const fs = moving.map(rackFootprint), horiz = !fs[0].rotated
  const x0 = Math.min(...fs.map(f => f.x)), y0 = Math.min(...fs.map(f => f.y)), x1 = Math.max(...fs.map(f => f.x + f.w)), y1 = Math.max(...fs.map(f => f.y + f.h))
  const runLo = horiz ? x0 : y0, runHi = horiz ? x1 : y1, lo = horiz ? y0 : x0, hi = horiz ? y1 : x1
  const fp = all.filter(o => o && FP.test(o.type || '')).map(f => ({ f, B: innerBox(f, gs) })).find(({ B }) => inside({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, B))
  const others = [...all.filter(o => o && RACK.test(o.type || '') && !ids.has(o.id)).map(rackFootprint),
    ...all.filter(o => o && /^zone_/.test(o.type || '') && o.width > 0 && o.height > 0).map(z => ({ x: z.x, y: z.y, w: z.width, h: z.height }))]
    .filter(b => Math.min(runHi, horiz ? b.x + b.w : b.y + b.h) - Math.max(runLo, horiz ? b.x : b.y) > 1)
  const a0 = (b) => (horiz ? b.y : b.x), a1 = (b) => (horiz ? b.y + b.h : b.x + b.w)
  let before = fp ? (horiz ? fp.B.y0 : fp.B.x0) : null, after = fp ? (horiz ? fp.B.y1 : fp.B.x1) : null
  for (const b of others) {
    if (a1(b) <= lo + 0.5 && (before == null || a1(b) > before)) before = a1(b)
    if (a0(b) >= hi - 0.5 && (after == null || a0(b) < after)) after = a0(b)
  }
  const out = [], mk = (key, gLo, gHi) => {
    if (gLo == null || gHi == null || gHi - gLo <= 0.5) return
    out.push({ key, kind: 'drag', isHoriz: horiz, gapLo: gLo, gapHi: gHi, labelMid: (gLo + gHi) / 2, positions: [(runLo + runHi) / 2], runLo, runLen: runHi - runLo, text: fmtPx(gHi - gLo, gs, 'plan', 'plain'), level: 3 })
  }
  mk('drag-before', before, lo); mk('drag-after', hi, after)
  return out
}

/** (PP) A dimension's value never outside the building, nor on its edge: → reject(box) — true for a box (world px) not wholly
 *  on some building's floor (inside its walls). With no building: nothing rejected. */
export function outsideFloors(objects, gs = 40) {
  const polys = (objects || []).filter(o => o && FP.test(o.type || '')).map(fp => innerOutline(fp, gs)).filter(p => p && p.length >= 3)
  if (!polys.length) return () => false
  const inPoly = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c } return c }
  return (b) => !polys.some(p => [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].every(([x, y]) => inPoly(p, x, y)))
}
