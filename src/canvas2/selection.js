// canvas2/selection.js
// ─────────────────────────────────────────────────────────────────────────────
// What a press means, as pure functions.
//
// Gesture OWNERSHIP (pan vs select vs marquee) is now decided by Konva itself —
// each object node carries its own onMouseDown/draggable, and the Stage only
// sees a press when Konva reports e.target === stage. What is left here is what
// a press or a marquee SHOULD select, and the geometry a drag needs — logic
// that has nothing to do with who owns the gesture.
//
// No React, no Konva, no store writes. Given a selection and a press, these say
// what the next selection SHOULD be; the caller performs it through the store's
// own actions.
// ─────────────────────────────────────────────────────────────────────────────

import { BEAM_TYPES } from '../utils/rackTypes'
import { getObjectBounds } from '../utils/canvas'
import { worldBoundsOf } from './hitTest'
import { worldWithOverhang } from '../racks/pbOverhang'

/** The selection a press on `id` should produce.
 *
 *  Mirrors CanvasArea rule for rule so an object behaves the same in either
 *  canvas:
 *    • a grouped object selects its whole group — the group is the unit;
 *    • shift toggles the object in and out of the selection;
 *    • an object ALREADY selected keeps the selection intact, which is what
 *      makes dragging a multi-selection possible at all (re-selecting on every
 *      press would collapse it to one first);
 *    • anything else replaces the selection.
 *
 *  Returns { ids, replaced } — `replaced` false means the caller should leave
 *  the selection alone entirely. */
export function nextSelection({ selectedIds = [], groups = [], id, shiftKey = false }) {
  if (!id) return { ids: [], replaced: true }

  const group = (groups || []).find(g => g.ids && g.ids.includes(id))
  if (group) return { ids: [...group.ids], replaced: true }

  if (shiftKey) {
    return selectedIds.includes(id)
      ? { ids: selectedIds.filter(x => x !== id), replaced: true }
      : { ids: [...selectedIds, id], replaced: true }
  }

  if (selectedIds.includes(id)) return { ids: selectedIds, replaced: false }
  return { ids: [id], replaced: true }
}

/** Two corners → a positive rectangle, whichever way the drag went. */
export function normalizeRect(a, b) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  }
}

export function rectsOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x &&
         a.y < b.y + b.height && a.y + a.height > b.y
}

/** Everything the marquee touches.
 *
 *  Touch, not containment: on a 1,080ft building a rack is longer than the
 *  screen at any readable zoom, so requiring full enclosure would make marquee
 *  selection useless exactly where it is needed most.
 *
 *  Floor plans (BUG 26) and column grids (BUG 28) are both excluded
 *  unconditionally. CanvasArea's own marquee-mouseup filter only excludes
 *  `FP_SET` by name (`if (FP_SET.has(obj.type)) return false`) — it does
 *  NOT name column_grid, so this is a deliberate improvement over a literal
 *  port, not a port of an existing exclusion; the reasoning is identical
 *  either way, and the user's own instruction was explicit about wanting
 *  it regardless. A generated column grid carries real width/height
 *  spanning the whole building (`sizingLayout.js`'s own column_grid object:
 *  `width: nx*gridXFt*GS + colPx`, same idea as a floor plan) — a marquee
 *  drawn over or starting inside a building is reaching for its CONTENTS
 *  (racks), not the structural grid underneath them, which — like the
 *  floor plan — fills most of the visible canvas and would otherwise
 *  always be caught by any rubber-band touching it. This is baked into the
 *  function itself rather than left to callers to opt into (an
 *  `isVisible` filter) — there is exactly one call site today and the
 *  exclusion is a correctness rule, not a situational one. */
/* Aisles too: an aisle has nothing visible of its own except its labels
   (and is picked by those alone — hitTest's aisleLabelHit), so a marquee
   dragged across rows used to catch every aisle whose invisible gap it
   crossed, mixing aisles into what should be a rack selection. A marquee
   selects the racks and bays it visibly touches. */
/* A racking area too: it is the frame round its racks, and a marquee over them
   selects the racks. It is picked by its outline (hitTest). */
const NON_MARQUEEABLE = new Set(['column_grid', 'aisle', 'racking_area'])

/** Shared by objectsInMarquee (what a NEW marquee catches) and
 *  useCanvasInteraction's own marquee mouseup (what survives from a
 *  SELECTION the gesture started with, per BUG 27 — selectMultiple only
 *  ever adds, so excluding these types from the catch alone isn't enough;
 *  anything already selected before the drag began has to be stripped
 *  too, or it "survives" a marquee that never itself selected it). One
 *  predicate so the two can never drift on what "the marquee excludes"
 *  actually means. */
export const isMarqueeExcluded = obj => isFloorPlan(obj) || (!!obj && NON_MARQUEEABLE.has(obj.type) && !obj.single)   // (a single column is caught)

export function objectsInMarquee(objects = [], rect, { isVisible } = {}) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return []
  const out = []
  for (const o of objects) {
    if (!o) continue
    if (isMarqueeExcluded(o)) continue
    if (isVisible && !isVisible(o)) continue
    const b = worldWithOverhang(o, worldBoundsOf(o, objects))   // (pb-round6 2) a push-back's overhanging pallets too; rotation-aware: a 90° rack is tested as drawn, not by its stored box
    if (!b || !(b.width >= 0) || !(b.height >= 0)) continue
    /* A zero-thickness object — a horizontal line — would never overlap on that
       axis. Give it a hair of width so it can still be caught. */
    const box = {
      x: b.x, y: b.y,
      width: Math.max(b.width, 0.001),
      height: Math.max(b.height, 0.001),
    }
    if (rectsOverlap(rect, box)) out.push(o.id)
  }
  return out
}

/** A drag has to travel before it counts as one, so a shaky click does not
 *  begin a one-pixel marquee or nudge the view. Screen px. */
export const DRAG_THRESHOLD = 3
/** A press on an object moves it only after this much travel (screen px); under it the press is a click
 *  (STUDIO.md §7a Moving). The pan and the box keep DRAG_THRESHOLD. */
export const MOVE_THRESHOLD = 5      // past 4 px it moves (dealer-fixes-a, round 2 — was 6)

export function movedEnough(a, b, threshold = DRAG_THRESHOLD) {
  return Math.hypot(b.x - a.x, b.y - a.y) >= threshold
}

/* Floor-plan types, for the cascade below. */
const FP_TYPES = new Set(['fp_rect', 'fp_l', 'fp_l_mirror', 'fp_t', 'fp_u', 'fp_cross'])

/** Everything a move of `ids` will ACTUALLY shift.
 *
 *  The store cascades a floor-plan move to its parentId children, so dragging
 *  the building carries its racks. The preview has to move the same set or the
 *  drag lands somewhere other than where it looked — which is the bug that made
 *  the building appear to slide out from under its own contents.
 *
 *  Mirrors the store's rule rather than reimplementing it: children of a moved
 *  floor plan, and nothing else. */
export function movedIdsFor(objects = [], ids = []) {
  const set = new Set(ids)
  const movedFps = new Set()
  for (const o of objects) {
    if (o && set.has(o.id) && FP_TYPES.has(o.type)) movedFps.add(o.id)
  }
  if (movedFps.size) {
    for (const o of objects) {
      if (o && o.parentId && movedFps.has(o.parentId)) set.add(o.id)
    }
  }
  return set
}

/** An object's centre, whatever geometry class it belongs to.
 *  Used to decide which building an object sits in after a move. */
export function objectCentre(obj) {
  if (!obj) return null
  if (Number.isFinite(obj.cx) && Number.isFinite(obj.cy)) return { x: obj.cx, y: obj.cy }
  if (Number.isFinite(obj.x1)) return { x: (obj.x1 + obj.x2) / 2, y: (obj.y1 + obj.y2) / 2 }
  if (obj.single) return { x: obj.x, y: obj.y }                     // a single column's x, y are its centre (utils/oneColumn.js)
  if (Number.isFinite(obj.x)) {
    return { x: obj.x + (obj.width || 0) / 2, y: obj.y + (obj.height || 0) / 2 }
  }
  return null
}

export const isFloorPlan = obj => !!obj && FP_TYPES.has(obj.type)

/* Rack types the SVG engine's own marquee-mouseup bay-intersection checks —
   CanvasArea.jsx's own BAY_ROW_TYPES, verbatim. Note this is broader than
   what actually ever produces an entry: only types that carry a `.beams`
   array (rack_row, rack_double_row in practice) pass the `!obj.beams` guard
   below — cantilever/pushback/pallet_flow/drive_through are listed here
   too, matching the reference exactly, even though their own geometry
   (towers/lanes, not a beam-width array) means this specific algorithm
   never actually walks their bays. Ported as-is rather than narrowed: the
   task is to port the intersection math, not to second-guess which of the
   reference's own listed types can really reach it. */
const BAY_ROW_TYPES = new Set([
  'rack_row', 'rack_double_row', 'rack_cantilever',
  'rack_pushback', 'rack_pallet_flow', 'rack_drive_through',
])

/** Cross-row bay marquee — CanvasArea.jsx's own marquee-mouseup
 *  bay-intersection block, ported verbatim (same cursor walk: start at
 *  `obj.x + upW`, one bay per `beams` entry, step past its own upright to
 *  the next). Returns every {objId, bayIdx} whose bay column overlaps
 *  `rect`, across every eligible row in `objects` — not just one rack, so
 *  a single rubber-band drag can span multiple rows at once, which is the
 *  whole point of this over the plain per-bay click (hitTestBay). */
export function bayEntriesInMarquee(objects = [], rect, gridSize = 40) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return []
  const bayEntries = []
  objects.forEach(obj => {
    if (!obj || !BAY_ROW_TYPES.has(obj.type) || !obj.beams) return
    const b = getObjectBounds(obj)
    /* Bays run along the rack's own LOCAL x. For a turned rack (a vertical
       layout's 90° rows) carry the marquee into that local frame first —
       rotate its corners back about the rack's centre, the same pivot
       spin() draws with — then run the walk below unchanged. At 0° this is
       the identity, so horizontal layouts behave exactly as before. */
    const rot = ((((obj.rotation || 0) % 360) + 360) % 360)
    let minX = rect.x, maxX = rect.x + rect.width
    let minY = rect.y, maxY = rect.y + rect.height
    if (rot) {
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2
      const t = -rot * Math.PI / 180, c = Math.cos(t), s = Math.sin(t)
      const pts = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]]
        .map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c])
      minX = Math.min(...pts.map(p => p[0])); maxX = Math.max(...pts.map(p => p[0]))
      minY = Math.min(...pts.map(p => p[1])); maxY = Math.max(...pts.map(p => p[1]))
    }
    if (b.y > maxY || b.y + b.height < minY) return   // row not in Y range
    /* a pair: a marquee across only one half (its local top band — face 0 — or its bottom, face 1) picks the bays
       on that side only (utils/baySides.js); across the flue, both */
    let side = null
    if (obj.type === 'rack_double_row') {
      const flue = ((obj.flueSpaceIn ?? 9) / 12) * gridSize, rowH = (obj.height - flue) / 2
      const top = minY < obj.y + rowH && maxY > obj.y, bottom = maxY > obj.y + obj.height - rowH && minY < obj.y + obj.height
      if (top && !bottom) side = 0
      else if (bottom && !top) side = 1
    }
    const upW = ((obj.uprightWidth || 3) / 12) * gridSize
    let cursor = obj.x + upW
    obj.beams.forEach((beamIn, i) => {
      const beamPx = (beamIn / 12) * gridSize
      const bayX0 = cursor, bayX1 = cursor + beamPx
      if (bayX0 < maxX && bayX1 > minX) bayEntries.push({ objId: obj.id, bayIdx: i, ...(side != null ? { side } : {}) })
      cursor = bayX1 + upW
    })
  })
  return bayEntries
}

/* ── Shift+click on a bay: toggle it in the bay selection ────────────────────
   A bay selection (a bay marquee's activeBaySelection, or a single clicked
   bay's activeBayIdx) is edited one bay at a time: Shift+click a selected
   bay removes it, Shift+click an unselected bay adds it — on top of a
   marquee, and across racks. Outside that "bay mode" Shift+click still
   toggles whole objects (nextSelection), so extending a plain object
   multi-selection works exactly as before. */
const BAY_PICK_TYPES = BEAM_TYPES   // the beam racks (utils/rackTypes.js — R1)
/** Is a bay selection active — marquee bays, or a selected rack's single
 *  clicked bay? */
export function inBayMode({ activeBaySelection = [], selectedIds = [], objects = [] }) {
  if (activeBaySelection.length) return true
  return objects.some(o => o && selectedIds.includes(o.id) && BAY_PICK_TYPES.has(o.type) && o.activeBayIdx != null)
}

/** The bay selection after Shift+clicking bay `bayIdx` of rack `objId`.
 *  A single clicked bay (activeBayIdx) is folded in first, so Shift+clicking
 *  a second bay gives both. Selected racks follow their bays: a rack with a
 *  selected bay is selected, a rack whose last selected bay was toggled off
 *  drops out; other selected objects are left alone. Returns
 *  { entries, selectedIds }. */
export function toggleBaySelection({ activeBaySelection = [], selectedIds = [], objects = [] }, objId, bayIdx, side = null) {
  const entries = activeBaySelection.map(e => ({ ...e }))
  if (!entries.length) {
    for (const o of objects) {
      if (o && selectedIds.includes(o.id) && BAY_PICK_TYPES.has(o.type) && o.activeBayIdx != null) {
        entries.push({ objId: o.id, bayIdx: o.activeBayIdx, ...(o.activeBaySide === 0 || o.activeBaySide === 1 ? { side: o.activeBaySide } : {}) })
      }
    }
  }
  // a pair's bay is picked per side (utils/baySides.js): the same bay on the other side is another entry
  const sd = side === 0 || side === 1 ? side : null
  const at = entries.findIndex(e => e.objId === objId && e.bayIdx === bayIdx && (e.side ?? null) === sd)
  if (at >= 0) entries.splice(at, 1)
  else entries.push({ objId, bayIdx, ...(sd != null ? { side: sd } : {}) })
  const withBays = new Set(entries.map(e => e.objId))
  const isBayRack = (id) => BAY_PICK_TYPES.has(objects.find(o => o && o.id === id)?.type)
  const ids = selectedIds.filter(id => !isBayRack(id) || withBays.has(id))
  for (const id of withBays) if (!ids.includes(id)) ids.push(id)
  return { entries, selectedIds: ids }
}

/* Bay mode is sticky across Shift+clicks: toggling the LAST selected bay off
   empties activeBaySelection, and without this the next Shift+click would
   fall back to a whole-object toggle instead of adding a bay back. Set by a
   bay marquee or a bay toggle; cleared by a plain (non-Shift) click or a
   marquee that catches no bays. Presentation state only — never the store. */
let stickyBayMode = false
export const setStickyBayMode = (on) => { stickyBayMode = !!on }
export const isStickyBayMode = () => stickyBayMode

/** The bay a plain click on rack `obj` picks, or null for the whole row (useCanvasInteraction.js selectFromHit):
 *  the first click on a rack selects the row — no bay; a second click on the same row (already the one selected)
 *  drills into the bay under it; Shift and the bay-by-bay mode pick bays as before. A pair's flue follows the same
 *  rule: the first click the pair, a second the two facing bays (one each side — the caller picks both halves when
 *  the press is in the flue). `bayAt` → the bay under the press (hitTestBay). */
export function bayForClick({ obj, hitId, prevSelectedIds = [], shiftKey = false, sticky = false, bayAt }) {
  if (!obj) return null
  const drilling = shiftKey || sticky || (prevSelectedIds.length === 1 && prevSelectedIds[0] === hitId)
  if (!drilling) return null
  return bayAt()
}
