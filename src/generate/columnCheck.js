// columnCheck.js
// ─────────────────────────────────────────────────────────────────────────────
// Pure column-grid + forklift interference logic. No React, no store, no
// rendering — it takes placed racks + column footprints + a forklift profile
// and returns conflicts plus red-mark geometry for a renderer to draw.
//
// This is the "brain" of the grid check. The recalc-on-activate wiring and the
// red markings on the canvas are wired in the live app (see the Claude Code
// brief); this module is what they call.
// ─────────────────────────────────────────────────────────────────────────────

import { BEAM_TYPES } from '../utils/rackTypes'
import { isOff } from '../rules/checkRules'   // (rules) a rule Off: not graded
import { bayAtPoint, uprightXs } from '../render/rackOps'
import { positionsPerBeam, blockedPositionIndices, positionFootprintIn } from '../utils/capacity'
import { rackFootprint } from './rackFootprint'
import { gridBuilding, inOutline } from '../utils/columnGrid'
import { buildingOutline } from '../utils/floorGeom'
import { isEmptySide } from '../utils/bayEmpty'
// the rows' pairing lives in rowAisles.js (one pairing for the aisle labels, Check layout, this check and Generate)
import { groupBySegment, rowGaps, rowAisleGaps } from './rowAisles'
export { rackFootprint, groupBySegment, rowGaps }

const GS = 40 // px per foot (v16b convention)

/* travelFt: the truck's physical drive-through minimum (not pick) — the
 * true-block floor in checkColumns's 3-level accessibility test (BUG 39)
 * and the absorb-into-aisle floor in the placement walk
 * (GENERATOR_SPEC_V10.md). Default 8ft, capped at the truck's own aisleFt
 * for narrow-aisle trucks — a truck can never need MORE room to drive
 * through than it needs to work in, so VNA's 6ft aisle (narrower than the
 * 8ft default) caps its own travelFt at 6, not 8. Computed from aisleFt
 * rather than hand-copied so the two can't drift out of the min() relation
 * if aisleFt is ever retuned. */
const TRAVEL_FT_DEFAULT = 8
const travelFtFor = (aisleFt) => Math.min(TRAVEL_FT_DEFAULT, aisleFt)

/** THE aisle-width rule, for a clear width in px: 1 — under the truck's
 *  travel width, it can't drive through; 2 — it can drive, but it's under the
 *  forklift aisle, so it can't pick; 3 — fine. `slackPx` forgives a hair
 *  (rounding) on the pick test. A width equal to a limit to within float
 *  noise (FLOAT_PX, a hundred-millionth of an inch) meets it: an aisle laid
 *  out at exactly 10' 6" from edges that are not whole feet can land 1e-10 px
 *  short. The column check, the copy warnings and Check layout all ask this
 *  one function. */
const FLOAT_PX = 1e-6
/** The travel width is met to within this (ft): the tolerance the way-in lane check uses (aisleAccess.js) —
 *  a column 8.000' from a rack face, built from edges that aren't whole feet, can measure 7.9996'. */
export const TRAVEL_TOL_FT = 0.001
/** Under the travel width, to within TRAVEL_TOL_FT. */
export const underTravel = (clearPx, travelPx, gridSize = GS) => clearPx + TRAVEL_TOL_FT * gridSize < travelPx
export function aisleLevelRaw(clearPx, profile, gridSize = GS, slackPx = 0) {
  if (underTravel(clearPx, (profile.travelFt ?? TRAVEL_FT_DEFAULT) * gridSize, gridSize)) return 1
  if (clearPx + slackPx + FLOAT_PX < profile.aisleFt * gridSize) return 2
  return 3
}
/** (rules) aisleLevelRaw through the layout's rules: the Forklift aisle minimum Off — no red (amber if the Pick aisle minimum is
 *  on); the Pick aisle minimum Off — no amber. Both on (Standard): as always. */
export function aisleLevel(clearPx, profile, gridSize = GS, slackPx = 0) {
  const l = aisleLevelRaw(clearPx, profile, gridSize, slackPx)
  if (l === 1 && !isOff('forkliftAisle')) return 1
  if (l <= 2 && !isOff('pickAisle')) return 2
  return 3
}

/** Narrower than this (ft) between facing rows is racks set back to back, not an aisle. */
export const AISLE_MIN_FT = 2
/** THE grade of the aisle between two facing rows, from its clear width in px: aisleLevel, except a gap of
 *  AISLE_MIN_FT or less is racks set back to back — not an aisle, so 3. Check layout's aisle items and the
 *  aisle width label's colour both ask this, so the label and the listed item can never disagree. */
export function rowAisleLevel(gapPx, profile, gridSize = GS) {
  if (gapPx <= AISLE_MIN_FT * gridSize) return 3
  return aisleLevel(gapPx, profile, gridSize)
}

// The selectable forklift input. Aisle widths are typical; tune per real MHE.
export const MHE_PROFILES = {
  reach:          { key: 'reach',          label: 'Reach truck',   aisleFt: 10.5, minAisleFt: 10.0, retrievalFt: 6, travelFt: travelFtFor(10.5) },
  vna:            { key: 'vna',            label: 'VNA / turret',  aisleFt: 7.0,  minAisleFt: 5.5,  retrievalFt: 4, travelFt: 6.0 },
  counterbalance: { key: 'counterbalance', label: 'Counterbalance', aisleFt: 12.5, minAisleFt: 12.0, retrievalFt: 7, travelFt: travelFtFor(12.5) },
  pallet_jack:    { key: 'pallet_jack',    label: 'Pallet jack',    aisleFt: 7.0,  minAisleFt: 6.5,  retrievalFt: 4, travelFt: 5.0 },
  walkie_stacker: { key: 'walkie_stacker', label: 'Walkie stacker', aisleFt: 8.5,  minAisleFt: 8.0,  retrievalFt: 5, travelFt: travelFtFor(8.5) },
  // (r2-double-deep) a reach truck with a pantograph that reaches the second pallet back — the double-deep rack's truck
  deep_reach:     { key: 'deep_reach',     label: 'Deep reach truck', aisleFt: 10.5, minAisleFt: 10.0, retrievalFt: 6, travelFt: travelFtFor(10.5) },
}

/* Overlapping by more than float noise (FLOAT_PX) on both axes: rects that only TOUCH never overlap. A rack's edges
   come from inch sums (a 40" depth is 133.33… px), so a 12" column exactly filling a 12" flue, its faces on the
   uprights, landed 1e-13 px inside a frame and read as standing on it (col-grid round, item 4); any real overlap — a
   hundred-millionth of an inch and up — still counts. */
const overlaps = (a, b) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > FLOAT_PX && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > FLOAT_PX

/* Speed, not behaviour: the checks below test many small rects (pick zones,
   upright frames) against every column. Anything that overlaps one of those
   rects also overlaps their bounding box, so pre-filtering the columns to the
   box — keeping their original order and indices — gives exactly the same
   hits in the same order, at a fraction of the work. */
const boxOf = (rects) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const q of rects) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h) }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}
/** [[column, index], ...] for the columns touching the box, in index order. */
const columnsNear = (columns, box) => {
  const out = []
  if (box) columns.forEach((c, ci) => { if (overlaps(c, box)) out.push([c, ci]) })
  return out
}



/* Expand a v16b column_grid object into individual column footprints (px).
 * A grid LINE is a column's centreline, not a corner — standard structural
 * drafting convention, and the only reading under which "a column sits AT
 * the flue line" is a physical statement at all. cg.x/cg.y and the
 * cumulative spacingX/spacingY walk mark those centrelines, so each square
 * is centred on its own line here rather than cornered on it. This is the
 * one place that math happens — ColumnGridShape draws these same rects, so
 * fixing it here also fixes what's actually drawn on screen. */
/* (col-grid round: with `objects`, a column whose centre is outside its building's outline — an L's open corner — is
   skipped; its gridline stays. One on the wall line is inside.) */
/* (dealer-fixes-a 3) a column deleted on its own (`removedCols`: 'i,j' — its gridlines' numbers, across and down) is not there:
   not drawn, not checked, not printed; its gridlines stay. `keyed`: each square with its own key. */
export function expandColumnGrid(cg, gridSize = GS, objects = null, keyed = false) {
  if (!cg || !cg.spacingX || !cg.spacingY) return []
  const fp = objects && !cg.single ? gridBuilding(objects, cg) : null, poly = fp ? buildingOutline(fp) : null
  const w = cg.columnW || gridSize   // 12" default
  const h = cg.columnH || gridSize
  const xs = [cg.x]; let ax = cg.x; for (const s of cg.spacingX) { ax += s; xs.push(ax) }
  const ys = [cg.y]; let ay = cg.y; for (const s of cg.spacingY) { ay += s; ys.push(ay) }
  const cols = []
  /* (dealer-fixes-a, round 4 — PP) `emptyCols`: the spots of a line a placed column started that were never columns (not deleted:
     never counted or restored as such); `colSizes`: a column of its own size ('i,j' → [w, h] — an old pillar keeps its size) */
  const gone = (cg.removedCols && cg.removedCols.length) || (cg.emptyCols && cg.emptyCols.length) ? new Set([...(cg.removedCols || []), ...(cg.emptyCols || [])]) : null
  const own = cg.colSizes || null
  xs.forEach((cx, i) => ys.forEach((cy, j) => {
    const k = i + ',' + j
    if ((gone && gone.has(k)) || (poly && !inOutline(poly, cx, cy, 1))) return
    const s = own && own[k], cw = s ? s[0] : w, ch = s ? s[1] : h
    cols.push(keyed ? { x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch, key: k } : { x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch })
  }))
  /* (wall-columns round) A column whose gridline lies on a wall stands fully inside the building: its outer face against
     the wall's inner face, moved in by the wall's thickness and half its own size — a corner column on both walls. The
     gridline stays on the wall. Marked `wall` (Check's message, Fill's and Generate's column face). */
  if (poly) {
    const wt = fp.wallThicknessFt ? fp.wallThicknessFt * gridSize : (fp.strokeWidth || 10)
    for (const c of cols) {
      const cx = c.x + c.w / 2, cy = c.y + c.h / 2
      let mx = 0, my = 0
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length]
        if (!mx && Math.abs(a.x - b.x) < 0.5 && Math.abs(cx - a.x) < 0.5 && cy >= Math.min(a.y, b.y) - 0.5 && cy <= Math.max(a.y, b.y) + 0.5)
          mx = (inOutline(poly, a.x + 1, (a.y + b.y) / 2, 0) ? 1 : -1) * (wt + c.w / 2)   // inward, judged at the wall's middle
        if (!my && Math.abs(a.y - b.y) < 0.5 && Math.abs(cy - a.y) < 0.5 && cx >= Math.min(a.x, b.x) - 0.5 && cx <= Math.max(a.x, b.x) + 0.5)
          my = (inOutline(poly, (a.x + b.x) / 2, a.y + 1, 0) ? 1 : -1) * (wt + c.h / 2)
      }
      if (mx || my) { c.x += mx; c.y += my; c.wall = true }
    }
  }
  return cols
}

// ── Pick zones ───────────────────────────────────────────────────────────────
/* A column standing in the AISLE can cost a pallet position even though it
 * never touches the rack: the forklift needs a clear rectangle straight out
 * from the pick face — as wide as that position's own footprint (the same
 * `positionFootprintIn` slot capacity and the in-rack check use) and as deep
 * as the truck's pick aisle (profile.aisleFt). Any overlap with a column
 * means the position can't be picked from that side.
 *
 * Pick sides: a double row's face is picked only from its own outer side.
 * A single row is picked from every side whose zone is genuinely open aisle
 * — no other rack inside it and, when a floor plan is given, wholly inside
 * the building (a single against a wall has one pick side). A position is
 * lost only when EVERY pick side it has is blocked.
 *
 * Built in the rack's own LOCAL (pre-rotation) frame — beams along local X,
 * depth along local Y, face 0 on the obj.y side — then carried to world by
 * rotating about the rack's centre, the same in-place spin canvas2 draws
 * with. Exact for any multiple of 90°; other angles are skipped rather than
 * approximated, since a wrong red X is worse than none. */

const PICK_TYPES = BEAM_TYPES   // the beam racks (utils/rackTypes.js — R1)
export function localRectToWorld(obj, rect) {
  const rot = (((obj.rotation || 0) % 360) + 360) % 360
  if (rot === 0) return { ...rect }
  const cx = obj.x + obj.width / 2, cy = obj.y + obj.height / 2
  const t = rot * Math.PI / 180, c = Math.round(Math.cos(t)), s = Math.round(Math.sin(t))
  const pts = [[rect.x, rect.y], [rect.x + rect.w, rect.y + rect.h]].map(([x, y]) => [
    cx + (x - cx) * c - (y - cy) * s,
    cy + (x - cx) * s + (y - cy) * c,
  ])
  const x0 = Math.min(pts[0][0], pts[1][0]), y0 = Math.min(pts[0][1], pts[1][1])
  return { x: x0, y: y0, w: Math.abs(pts[1][0] - pts[0][0]), h: Math.abs(pts[1][1] - pts[0][1]) }
}

/** World rect of one position's pick zone. side: 'near' (local obj.y side,
 *  face 0's) or 'far' (face 1's). null if the position doesn't exist. */
export function pickZoneRect(obj, gridSize, bayIndex, positionIndex, side, aislePx) {
  const { xs, upW, beams } = uprightXs(obj, gridSize)
  if (!(bayIndex >= 0 && bayIndex < beams.length)) return null
  const fp = positionFootprintIn(beams[bayIndex], obj.palletWIn || 40, positionIndex)
  if (!fp) return null
  const toPx = (inches) => (inches / 12) * gridSize
  const x = xs[bayIndex] + upW + toPx(fp.startIn)
  const w = toPx(fp.endIn - fp.startIn)
  const local = side === 'near'
    ? { x, y: obj.y - aislePx, w, h: aislePx }
    : { x, y: obj.y + obj.height, w, h: aislePx }
  return localRectToWorld(obj, local)
}

function pointInPolygon(px, py, verts) {
  let inside = false
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const a = verts[i], b = verts[j]
    if ((a.y > py) !== (b.y > py) && px < (b.x - a.x) * (py - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/* Does a wall segment pass through the rect's open interior? Liang–Barsky
 * clip against the rect shrunk by a hair, so a wall lying exactly ON the
 * zone's edge (a row set flush to it) doesn't count as crossing it. */
function segmentCrossesRect(a, b, r) {
  const e = 1e-6
  const xmin = r.x + e, xmax = r.x + r.w - e, ymin = r.y + e, ymax = r.y + r.h - e
  if (xmax <= xmin || ymax <= ymin) return false
  const dx = b.x - a.x, dy = b.y - a.y
  let t0 = 0, t1 = 1
  for (const [p, q] of [[-dx, a.x - xmin], [dx, xmax - a.x], [-dy, a.y - ymin], [dy, ymax - a.y]]) {
    if (p === 0) { if (q < 0) return false; continue }
    const t = q / p
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t }
    else { if (t < t0) return false; if (t < t1) t1 = t }
  }
  return t0 <= t1
}

function insideAnyFloor(rect, floors) {
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2
  return floors.some(verts => {
    if (!verts || verts.length < 3) return false
    if (!pointInPolygon(cx, cy, verts)) return false
    for (let i = 0; i < verts.length; i++) {
      if (segmentCrossesRect(verts[i], verts[(i + 1) % verts.length], rect)) return false
    }
    return true
  })
}

/** Positions lost to aisle columns. `alreadyBlocked` is a Set of
 *  `rackId:bay:face:pos` keys the in-rack check already charged — those are
 *  never counted twice. `floors`: world-space polygons ([{x,y}, ...]) of the
 *  building; empty means no walls are known. */
/* Per-rack results, reused across calls. A rack's pick zones are fixed by the
   rack itself; whether one is blocked also depends on the racks near those
   zones, on the rack's own in-rack blocked positions and on the columns,
   floors, truck profile and grid. Each rack's answer is kept under a key made
   of all of that (the rack's full content, not its identity — an object
   changed in place is still re-checked), so after an edit only the touched
   rack and its neighbours are worked out again. Columns / floors / profile /
   grid are compared by identity and clear everything when they change. */
let pickCache = null

/* Is a pick zone an aisle a truck can stand in: no other rack in it, and
   inside the building (when its walls are known)? The pick-zone check and
   Check layout's "nobody can reach it" both ask this. */
function zoneIsOpen(zone, rackId, feet, floors) {
  return !feet.some(o => o.id !== rackId && overlaps(zone, o.f)) && (!floors.length || insideAnyFloor(zone, floors))
}

/** Can a truck reach rack `r` at all: is the pick zone (`depthPx` deep —
 *  the travel width) of ANY of its positions, on any pick side, an open
 *  aisle? Racks at other than 0/90/180/270° aren't judged (true). */
export function rackReachable(r, racks, { gridSize = GS, floors = [], depthPx } = {}) {
  if (!PICK_TYPES.has(r.type) || ((r.rotation || 0) % 90) !== 0) return true
  const feet = racks.map(o => ({ id: o.id, f: rackFootprint(o) }))
  const { beams } = uprightXs(r, gridSize)
  const palletWIn = r.palletWIn || 40
  for (let bayIndex = 0; bayIndex < beams.length; bayIndex++) {
    const n = positionsPerBeam(beams[bayIndex], palletWIn)
    for (let p = 0; p < n; p++) for (const side of ['near', 'far']) {
      const z = pickZoneRect(r, gridSize, bayIndex, p, side, depthPx)
      if (z && zoneIsOpen(z, r.id, feet, floors)) return true
    }
  }
  return false
}

export function pickZoneBlocks({ racks = [], columns = [], profile = MHE_PROFILES.reach, gridSize = GS, floors = [], alreadyBlocked = new Set(), levelsAt = null }) {
  const aislePx = profile.aisleFt * gridSize
  const out = []
  if (!columns.length || !(aislePx > 0)) return out
  if (!pickCache || pickCache.columns !== columns || pickCache.profile !== profile || pickCache.floors !== floors || pickCache.gridSize !== gridSize) {
    pickCache = { columns, profile, floors, gridSize, zones: new Map(), blocks: new Map() }
  }
  const rackFeet = racks.map(r => ({ id: r.id, f: rackFootprint(r) }))
  const blockedBy = new Map()
  for (const k of alreadyBlocked) { const id = k.slice(0, k.indexOf(':')); blockedBy.set(id, (blockedBy.get(id) || '') + k + ',') }

  for (const r of racks) {
    if (!PICK_TYPES.has(r.type)) continue
    if (((r.rotation || 0) % 90) !== 0) continue
    const isDouble = r.type === 'rack_double_row'
    const levels = r.levels || 1
    const content = JSON.stringify(r)

    // every zone this rack has (by bay, position and side), and their bounding box
    let zi = pickCache.zones.get(r.id)
    if (!zi || zi.content !== content) {
      const { beams } = uprightXs(r, gridSize)
      const palletWIn = r.palletWIn || 40
      const at = new Map(), list = []
      beams.forEach((beamIn, bayIndex) => {
        const n = positionsPerBeam(beamIn, palletWIn)
        for (let p = 0; p < n; p++) for (const side of ['near', 'far']) {
          const z = pickZoneRect(r, gridSize, bayIndex, p, side, aislePx)
          at.set(bayIndex + ':' + p + ':' + side, z)
          if (z) list.push(z)
        }
      })
      zi = { content, beams, palletWIn, at, near: boxOf(list) }
      pickCache.zones.set(r.id, zi)
    }
    const { beams, palletWIn, at, near } = zi
    const nearFeet = near ? rackFeet.filter(o => overlaps(near, o.f)) : []
    const lvKey = levelsAt ? '|' + zi.beams.map((_, b) => levelsAt(r, b, 0) + '/' + levelsAt(r, b, 1)).join(',') : ''
    const key = content + lvKey + '|' + nearFeet.map(o => o.id + ':' + o.f.x + ',' + o.f.y + ',' + o.f.w + ',' + o.f.h).join(';') + '|' + (String(r.id).includes(':') ? [...alreadyBlocked].filter(k => k.startsWith(r.id + ':')).join(',') : (blockedBy.get(r.id) || ''))
    const hit = pickCache.blocks.get(r.id)
    if (hit && hit.key === key) { out.push(...hit.blocks); continue }

    const nearCols = columnsNear(columns, near)
    // is this zone an aisle a single can be picked from?
    const isOpenAisle = (zone) => zoneIsOpen(zone, r.id, nearFeet, floors)

    const start = out.length
    beams.forEach((beamIn, bayIndex) => {
      const n = positionsPerBeam(beamIn, palletWIn)
      const faceSides = isDouble ? [[0, ['near']], [1, ['far']]] : [[0, ['near', 'far']]]
      for (const [face, sides] of faceSides) {
        const lost = []
        const cols = new Set()
        for (let p = 0; p < n; p++) {
          if (alreadyBlocked.has(`${r.id}:${bayIndex}:${face}:${p}`)) continue
          let pickSides = 0, blockedSides = 0
          const hitting = []
          for (const side of sides) {
            const zone = at.get(bayIndex + ':' + p + ':' + side)
            if (!zone) continue
            if (!isDouble && !isOpenAisle(zone)) continue
            pickSides++
            const hits = nearCols.filter(([c]) => overlaps(c, zone)).map(([, ci]) => ci)
            if (hits.length) { blockedSides++; hitting.push(...hits) }
          }
          if (pickSides > 0 && blockedSides === pickSides) {
            lost.push(p)
            hitting.forEach(ci => cols.add(ci))
          }
        }
        if (lost.length && !isEmptySide(r, bayIndex, face)) {
          out.push({
            rackId: r.id, bayIndex, faces: [face], positionIndices: lost,
            columnIndices: [...cols], positionsLost: lost.length * (levelsAt ? levelsAt(r, bayIndex, face) : levels), kind: 'pick-zone',
          })
        }
      }
    })
    pickCache.blocks.set(r.id, { key, blocks: out.slice(start) })
  }
  return out
}

// ── Columns on upright frames ────────────────────────────────────────────────
/* A column can't be installed through an upright frame, so any column whose
 * footprint overlaps one is flagged — never moved; the dealer resolves it.
 * Frames are the rack's own `uprightXs` (both ends and every interior one,
 * `uprightWidth` wide), one per band: a double row has two frame lines, one
 * per face, and none across the flue. Local frame -> world exactly as the
 * pick zones do; racks at other than 0/90/180/270° are skipped. */

/** Upright frames of one rack in its LOCAL frame: { upright, face, x, y, w, h }. */
export function uprightFramesLocal(r, gridSize = GS) {
  if (!PICK_TYPES.has(r.type)) return []
  const { xs, upW } = uprightXs(r, gridSize)
  let bands = [{ y: r.y, h: r.height }]
  if (r.type === 'rack_double_row') {
    const flueH = ((r.flueSpaceIn || 9) / 12) * gridSize
    const rowH = Math.max(0, (r.height - flueH) / 2)
    if (rowH > 0) bands = [{ y: r.y, h: rowH }, { y: r.y + rowH + flueH, h: rowH }]
  }
  const out = []
  xs.forEach((x, upright) => bands.forEach((b, face) => out.push({ upright, face, x, y: b.y, w: upW, h: b.h })))
  return out
}

/** Every column overlapping an upright frame, one entry per (rack, column,
 *  upright): which faces it hits and the bay(s) that frame sits between. */
export function columnsOnUprights({ racks = [], columns = [], gridSize = GS }) {
  const hits = []
  for (const r of racks) {
    if (!PICK_TYPES.has(r.type) || ((r.rotation || 0) % 90) !== 0) continue
    const nBays = uprightXs(r, gridSize).beams.length
    const frames = uprightFramesLocal(r, gridSize).map(f => ({ ...f, world: localRectToWorld(r, f) }))
    for (const [col, columnIndex] of columnsNear(columns, boxOf(frames.map(f => f.world)))) {
      const byUpright = new Map()
      for (const f of frames) {
        if (!overlaps(col, f.world)) continue
        if (!byUpright.has(f.upright)) byUpright.set(f.upright, [])
        byUpright.get(f.upright).push(f.face)
      }
      for (const [upright, faces] of byUpright) {
        hits.push({
          rackId: r.id, columnIndex, upright, faces,
          bays: [upright - 1, upright].filter(b => b >= 0 && b < nBays),
        })
      }
    }
  }
  return hits
}

/** Columns standing in a travel aisle — one entry per (aisle, column), with
 *  the clear space on BOTH sides. Split out of checkColumns (which calls it)
 *  so the canvas can re-run just this cheap part every frame of a drag,
 *  without the pick-zone and in-rack work.
 *
 *  Aisles are gaps WITHIN one run of facing rows, measured along whichever
 *  axis those rows are actually STACKED on — Y for horizontal (rows run
 *  along X), X for vertical (GENERATOR_SPEC_V10; rows run along Y). Group
 *  racks into runs FIRST (by shared cross-axis range), then look for
 *  along-axis gaps inside each run on its own. Sorting every rack globally
 *  by one fixed axis and pairing consecutive entries silently found nothing
 *  the moment a building had a cross-aisle (BUG 33).
 *
 *  `pinched` — neither side reaches travelFt, so a forklift can't pass on
 *  either side (the same condition as accessibility level 1). The drawing
 *  shades that aisle red; levels and capacity are untouched. */

export function aisleColumnBlocks({ racks = [], columns = [], profile = MHE_PROFILES.reach, gridSize = GS, pickBothSides = false }) {
  const travelPx = (profile.travelFt ?? 8) * gridSize
  const aisleBlocks = []
  const redMarks = []
  // every aisle between facing rows, paired as the aisle labels pair them (rowAisleGaps — BUG 75)
  for (const g of rowAisleGaps(racks)) {
    {
      const top = { r: g.top }, bot = { r: g.bot }, stacked = g.stacked
      const { gapStart, gapLen, crossStart, crossEnd } = g, aisleBox = g.box
      columns.forEach((col, ci) => {
        if (!overlaps(col, aisleBox)) return
        // Widest clear pass on either side of the column within the aisle,
        // measured along the same axis the aisle's own gap runs.
        const colNear = stacked ? col.x : col.y
        const colFar  = stacked ? (col.x + col.w) : (col.y + col.h)
        const nearClear = colNear - gapStart
        const farClear  = (gapStart + gapLen) - colFar
        const clearPx   = Math.max(nearClear, farClear)
        const clearSide = nearClear >= farClear ? 'top' : 'bot'   // which row the column is clear TOWARD
        const level    = aisleLevel(clearPx, profile, gridSize)
        const blocked  = level === 1 || (level === 2 && pickBothSides)
        aisleBlocks.push({
          betweenRows: [top.r.id, bot.r.id], columnIndex: ci,
          aisleFt: +(gapLen / gridSize).toFixed(1),
          clearFt: +(clearPx / gridSize).toFixed(1),
          clearSide, level, blocked,
          /* Both sides, for the drawing: the clear space from the column to
             the rack on each side (near = the `top` row's side), the axis
             the aisle's gap runs along, and the aisle box itself (px). */
          nearClearFt: +(nearClear / gridSize).toFixed(1),
          farClearFt: +(farClear / gridSize).toFixed(1),
          nearShort: underTravel(nearClear, travelPx, gridSize), farShort: underTravel(farClear, travelPx, gridSize),
          pinched: underTravel(clearPx, travelPx, gridSize),
          axis: stacked ? 'x' : 'y',
          gapStart, gapEnd: gapStart + gapLen, crossStart, crossEnd,
        })
        if (blocked) redMarks.push(stacked
          ? { x: gapStart, y: col.y, w: gapLen, h: col.h, kind: 'aisle-blocked' }
          : { x: col.x, y: gapStart, w: col.w, h: gapLen, kind: 'aisle-blocked' })
      })
    }
  }
  return { aisleBlocks, redMarks }
}

// ── The check ────────────────────────────────────────────────────────────────
// racks:   [{ id, x, y, width, height, type, beams, levels, palletWIn,
//             depthIn, flueSpaceIn }]  (px, depthIn/flueSpaceIn in inches)
// columns: [{ x, y, w, h }]  (px)  — use expandColumnGrid() to build these
// profile: one of MHE_PROFILES
// floors: world polygons ([{x,y},...]) of the building, for pick-zone walls.
// pickBothSides: false (default) — a column with clear space on only ONE
//   side is accessible (GENERATOR_SPEC_V10.md's 3-level rule below); true —
//   the customer wants both faces pickable, so level 2 also gets flagged.
export function checkColumns({ racks = [], columns = [], profile = MHE_PROFILES.reach, gridSize = GS, pickBothSides = false, floors = [], levelsAt = null }) {
  /* Accessibility is 3 levels, not binary (GENERATOR_SPEC_V10.md, replacing
     the earlier "clear < minAisleFt = blocked" test — that flagged an 8ft-
     clear aisle on a reach truck (needs 10ft to PICK) as blocked, when the
     truck can still drive it and pick from the far side just fine):
       1. BLOCKED    — clear < travelFt: can't even drive through. Real fail.
       2. ONE-SIDE   — travelFt <= clear < aisleFt: drivable, and pickable
          from the side away from the column, not the column's own side.
          Accessible by default (buys more rows) — only a problem if the
          customer specifically wants both faces pickable (pickBothSides).
       3. FULL PICK  — clear >= aisleFt: ideal, both sides pickable.
     Only level 1 is ever a true block; level 2 is "flagged" (the field the
     UI/summary act on) only when pickBothSides is on. */
  const rackConflicts = []
  const flueSeated = []
  const aisleBlocks = []
  const redMarks = []
  let positionsLostIfAbsorb = 0
  let sectionsLostIfRemove = 0

  /* 1) Column inside a rack's overall bbox is NOT automatically a conflict — a
     double row's bbox spans front face + flue + back face, and a column
     SEATED ON THE FLUE LINE is free even if its own footprint spills past the
     flue's edges into a face (COLUMN_GENERATOR_SPEC_V6.md Step 2 correction:
     a real column is typically wider than a 6" flue, so "fits entirely
     inside the flue" never fires for any realistically-sized column — the
     test that matters is where the column is CENTRED, not whether its whole
     footprint clears the flue's edges). A centre inside the flue band seats
     it there for free; a centre inside a face means the column is genuinely
     in that pick face, not just brushing it. */
  const feet = racks.map(rackFootprint)
  columns.forEach((col, ci) => {
    for (let k = 0; k < racks.length; k++) {
      const r = racks[k], rb = feet[k]
      if (!overlaps(col, rb)) continue

      const beams     = r.beams || [96]
      const levels    = r.levels || 1
      const palletWIn = r.palletWIn || 40   // the loading FACE, across the beam — see utils/capacity.js
      const isDouble  = r.type === 'rack_double_row'
      /* The rack's own DEPTH axis — Y for horizontal (unrotated), X for a
         90°-rotated (vertical) rack, since rotation swaps which stored
         dimension ends up running which way in the world. The flue/face
         split always happens along THIS axis, never hardcoded to Y. */
      const depthAxisIsY = !rb.rotated
      const colCenterAlongDepth = depthAxisIsY ? (col.y + col.h / 2) : (col.x + col.w / 2)
      const rbDepthStart = depthAxisIsY ? rb.y : rb.x

      let facesHit
      let isNearFace = null   // world-space: is the blocked face the one adjacent to rbDepthStart?
      if (r.depthIn == null) {
        // No stored front/flue/back split (a rack predating this field) —
        // fall back to the old, conservative "any overlap costs every face"
        // reading rather than guessing where an unknown flue might be.
        facesHit = isDouble ? 2 : 1
      } else if (!isDouble) {
        // No flue exists on a single-depth row — any overlap is a face hit.
        facesHit = 1
      } else {
        const depthPx    = (r.depthIn / 12) * gridSize
        const fluePx     = (r.flueSpaceIn ?? 9) / 12 * gridSize
        /* Half the flue's own depth as slack on each side — the column grid
           and the row grid are independent inputs (a gridYFt pitch has no
           reason to land exactly on a row's own flue centre), so a column a
           few inches off still reads as "on the flue line" the way a person
           looking at the drawing would call it, rather than only the exact
           centre pixel. */
        const tolerancePx = fluePx / 2
        const flueStart  = rbDepthStart + depthPx - tolerancePx
        const flueEnd    = rbDepthStart + depthPx + fluePx + tolerancePx
        const seatedInFlue = colCenterAlongDepth >= flueStart && colCenterAlongDepth < flueEnd
        facesHit = seatedInFlue ? 0 : 1   // centred in front OR back face — never both at once
        if (!seatedInFlue) isNearFace = colCenterAlongDepth < flueStart
      }

      const box = {
        x: Math.max(col.x, rb.x),
        y: Math.max(col.y, rb.y),
        w: Math.min(col.x + col.w, rb.x + rb.w) - Math.max(col.x, rb.x),
        h: Math.min(col.y + col.h, rb.y + rb.h) - Math.max(col.y, rb.y),
      }

      if (facesHit === 0) {
        // Entirely inside the flue gap between the two faces — free.
        flueSeated.push({ rackId: r.id, columnIndex: ci, overlap: box })
        continue
      }

      /* BUG 61 — a renderer marking "which pick position is blocked" needs
         the BAY's own geometry, not the column's — `overlap` above is sized
         to the COLUMN (often much smaller than a bay, sometimes just the
         sliver where it clips the rack edge). `bayAtPoint` answers in the
         rack's own LOCAL frame (pre-rotation: beams along local X, depth
         along local Y — the same convention `rackFootprint` documents), so
         the column's WORLD run-axis position is converted to that frame
         first. This conversion is exact for both 0° and 90° racks with no
         separate rotated-vs-not branch: `rackFootprint`'s 90° case rotates
         IN PLACE around the object's own centre, which (worked through the
         corner mapping by hand) leaves the run axis's own coordinate
         unreversed — only the DEPTH axis flips direction under rotation,
         which is exactly why `isNearFace` (a WORLD-space "which side of the
         flue" read) needs its own local-index flip below, but the run-axis
         conversion does not. */
      const runAxisIsY  = rb.rotated
      const runStart    = depthAxisIsY ? rb.x : rb.y
      const colRunPos   = runAxisIsY ? (col.y + col.h / 2) : (col.x + col.w / 2)
      const colRunHalf  = (runAxisIsY ? col.h : col.w) / 2
      const localRunX   = r.x + (colRunPos - runStart)
      const bayIndex    = bayAtPoint(r, localRunX, gridSize)
      /* Local face index, in the SAME order `bayRectForIndex` (canvas2/
         shapes.jsx) returns for a rack_double_row: [0]=local-near (drawn
         first, ly close to r.y), [1]=local-far. Rotation reverses which
         WORLD side that local-near face actually sits on (see the corner-
         mapping note above), so `isNearFace` (world) needs the flip only
         when `rb.rotated`. A single row has exactly one face — index 0 —
         and the legacy no-depthIn fallback marks both, matching the
         existing conservative "any overlap costs every face" cost read. */
      const faces0 = !isDouble ? [0]
        : isNearFace == null ? [0, 1]
        : [rb.rotated ? (isNearFace ? 1 : 0) : (isNearFace ? 0 : 1)]
      // a pair's empty bay side holds nothing for a column to cost (utils/bayEmpty.js)
      const faces = bayIndex != null ? faces0.filter(f => !isEmptySide(r, bayIndex, f)) : faces0
      if (!faces.length) continue
      if (faces.length < faces0.length) facesHit = Math.min(facesHit, faces.length)

      /* BUG 62 — exactly which pallet position(s) the column's own footprint
         touches on THIS bay's own beam, not a coarse ceil(columnWidth /
         palletWidth) estimate: `uprightXs` gives the beam's own LOCAL start
         (the near upright's far edge — the same geometry `bayRectForIndex`
         draws from), the column's local run-axis extent (centre ± half its
         own run-axis width) is converted to inches relative to that start,
         and `blockedPositionIndices` (utils/capacity.js — the SAME
         GMA-standard slot math `positionsPerBeam` counts with) resolves
         which slot(s), if any, it actually reaches. A column sitting in the
         unusable slack past the last full position (a beam length is
         rarely an exact multiple of the slot width) costs nothing — there
         was never a sellable position there — where the old ceil-estimate
         always charged at least one. */
      let positionIndices = []
      let positionsPerThisBay = 0
      if (bayIndex != null) {
        const { xs, upW } = uprightXs(r, gridSize)
        const beamStartPx = xs[bayIndex] + upW
        const beamLenIn   = beams[bayIndex] ?? beams[0] ?? 96
        const loIn = ((localRunX - colRunHalf - beamStartPx) / gridSize) * 12
        const hiIn = ((localRunX + colRunHalf - beamStartPx) / gridSize) * 12
        positionIndices     = blockedPositionIndices(beamLenIn, palletWIn, loIn, hiIn)
        positionsPerThisBay = positionsPerBeam(beamLenIn, palletWIn)
      }

      // Absorb: only the pallet position(s) the column actually reaches, the
      // faces it hits, all levels. Remove: drop the whole bay it lands in.
      // each face's levels from its elevation type (utils/elevations.js), else the rack's
      const lvFaces = levelsAt && bayIndex != null ? faces.reduce((t, f) => t + levelsAt(r, bayIndex, f), 0) / faces.length : levels
      const positionsLost = positionIndices.length * lvFaces * facesHit
      const sectionsLost  = positionsPerThisBay * lvFaces * facesHit

      positionsLostIfAbsorb += positionsLost
      sectionsLostIfRemove  += sectionsLost

      rackConflicts.push({ rackId: r.id, columnIndex: ci, overlap: box, positionsLost, sectionsLost, bayIndex, faces, positionIndices })
      redMarks.push({ ...box, kind: 'rack-column' })
    }
  })

  /* 1b) Column in a position's pick zone (see pickZoneBlocks). Positions the
     in-rack pass above already charged are passed in so they count once. */
  const alreadyBlocked = new Set()
  for (const c of rackConflicts) {
    if (c.bayIndex == null) continue
    for (const f of c.faces || [0]) for (const p of c.positionIndices || []) alreadyBlocked.add(`${c.rackId}:${c.bayIndex}:${f}:${p}`)
  }
  const pickBlocks = pickZoneBlocks({ racks, columns, profile, gridSize, floors, alreadyBlocked, levelsAt })
  const uprightHits = columnsOnUprights({ racks, columns, gridSize })
  const positionsLostToPickZone = pickBlocks.reduce((s, b) => s + b.positionsLost, 0)
  positionsLostIfAbsorb += positionsLostToPickZone

  /* 2) Column in a travel aisle → blocked if the clear side is under the min.
     Aisles are gaps WITHIN one run of facing rows, measured along whichever
     axis those rows are actually STACKED on — Y for horizontal (rows run
     along X), X for vertical (GENERATOR_SPEC_V10; rows run along Y). Group
     racks into runs FIRST (by shared cross-axis range), then look for
     along-axis gaps inside each run on its own. Sorting every rack
     globally by one fixed axis and pairing consecutive entries (the old
     approach, and still wrong if it assumed Y unconditionally) silently
     found nothing the moment a building had a cross-aisle: every band puts
     two racks (one per segment) at the same stacking-axis position, so a
     global sort never puts two same-run rows next to each other — the
     "next" entry after one run's row is always the OTHER run's row from
     the same band (zero cross-axis overlap, skipped) or the next band's
     row from the other run (also zero overlap, skipped). aisleBlocks came
     back empty for every standard generate as a result (BUG 33). */
  const aisle = aisleColumnBlocks({ racks, columns, profile, gridSize, pickBothSides })
  aisleBlocks.push(...aisle.aisleBlocks)
  redMarks.push(...aisle.redMarks)

  return {
    rackConflicts,   // bay-columns only — accessible, kept, flagged red
    flueSeated,      // flue-columns — free, blue, not a conflict at all
    pickBlocks,      // positions lost to a column in the aisle, every pick side blocked
    uprightHits,     // columns overlapping an upright frame — can't be installed; flagged, never moved
    aisleBlocks,     // Step 3 territory, unchanged
    redMarks,
    summary: {
      profile: profile.label,
      rackConflicts: rackConflicts.length,
      flueSeated: flueSeated.length,
      blockedAisles: aisleBlocks.filter(a => a.blocked).length,
      positionsLostIfAbsorb,   // customer keeps the rack, loses these positions (in-rack + pick zone)
      positionsLostToPickZone, // the pick-zone share of the above
      columnsOnUprights: new Set(uprightHits.map(h => h.columnIndex)).size,
      sectionsLostIfRemove,    // vs deleting whole bays — always worse
    },
  }
}
