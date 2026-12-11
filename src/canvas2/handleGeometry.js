// canvas2/handleGeometry.js
// ─────────────────────────────────────────────────────────────────────────────
// Resize/rotate handle geometry, ported from CanvasUI.jsx's ResizeHandles —
// NOT reinvented. Pure functions: no React, no Konva, no DOM, so the same
// numbers that decide what gets PAINTED (ResizeHandlesOverlay.jsx) also decide
// what a click HITS (useCanvasInteraction.js's onStageMouseDown) — one set of
// formulas, not two that could drift.
//
// CanvasUI.jsx never needs to un-rotate a click: its handles are DOM elements
// inside a `<g transform="rotate(...)">` ancestor, so the browser's own hit
// testing does that job for free. canvas2 has no such ancestor doing picking
// for it (CANVAS2.md rule 4 — geometry decides, not the renderer's scene
// graph), so `handleHitTest` below does explicitly what the SVG gets for
// free: un-rotate the world point around the object's own bounds centre
// before comparing it to the same UNROTATED positions CanvasUI computes.
// ─────────────────────────────────────────────────────────────────────────────

import { PLAN } from '../theme/style'   // (style-pass)
import { SELECT_BLUE } from '../theme/tokens'
import { getObjectBounds, getHandlePositions, HANDLES } from '../utils/canvas'
import { endHandlePts } from '../render/drawnShapes'
import { faceWordsReach } from '../render/rackOps'   // (rack-followup 7)
import { textLz, useTextSizes } from '../utils/textSizes'
import { withOverhang } from '../racks/pbOverhang'   // (pb-round6 2)

/* Handle sizes, in SCREEN px at every zoom (divided by the zoom for world
   units). Drawn small — the handles are chrome, not content — but hit in a
   comfortable 14–16 px area. One set for every handle: the resize squares,
   and the rotate grip of a rack, a selection group and a building. */
export const HANDLE_PX = PLAN.handle.size   // a resize square, drawn (style-pass; STYLE.md §6 — 7 px, was 6)
export const HANDLE_HIT_PX = 14     // a resize square, hit
export const GRIP_PX = 10           // the rotate grip, drawn (diameter)
export const GRIP_HIT_PX = 16       // the rotate grip, hit (diameter)
export const GRIP_STEM_PX = 12      // the grip's stem, from the handle gap to the grip
export const HANDLE_FILL = PLAN.handle.fill
export const HANDLE_ACCENT = SELECT_BLUE

/* CanvasUI.jsx's own per-type suppression, verbatim:
     - beam racks (bays/towers only stretch along their length) -> ml/mr only
     - lane racks (drive-in/through, pushback, pallet-flow) -> suppress tc
     - aisle -> nothing at all */
const ML_MR_ONLY = new Set(['rack_row', 'rack_double_row', 'rack_cantilever', 'rack_carton_flow'])   // (r8-carton-flow) its end sides: whole bays
const SUPPRESS_TC = new Set(['rack_drive_in', 'rack_drive_through', 'rack_pushback', 'rack_pallet_flow'])

/* A racking area resizes by its four edges only (generate/rackingArea.js); a
   zone is a plain rectangle — all eight. Neither rotates. */
const EDGE_ONLY = new Set(['racking_area'])
const isZoneType = (type) => typeof type === 'string' && type.startsWith('zone_')
/* a door (doors-edit round): its two ends along its wall resize its width — no other handle, no rotate grip */
const DOOR_TYPES = new Set(['struct_egress', 'struct_loading_dock', 'struct_drive_in'])

/** Does a single selection of this type get resize handles in canvas2? */
/* (D1) the drawn shapes and a text resize as any box (a line by its two ends, a text by its height — utils/drawTool.js) */
const DRAWN_RESIZE = new Set(['line', 'rect', 'circle', 'polyline', 'polygon', 'text', 'elbow', 'block_arrow'])
export function hasResizeHandles(type, rackTypes) {
  return (rackTypes && rackTypes.has(type)) || DRAWN_RESIZE.has(type) || EDGE_ONLY.has(type) || isZoneType(type) || type === 'section_area' || DOOR_TYPES.has(type)
}
/** Does this object get them? A section drawn as a custom shape gets point handles instead (SectionShape.jsx). */
export const objHasResizeHandles = (o, rackTypes) => !!o && hasResizeHandles(o.type, rackTypes) && !(o.type === 'section_area' && o.shape === 'poly')

export function enabledHandlesFor(type) {
  if (type === 'aisle') return []
  if (type === 'text') return ['tl', 'tr', 'bl', 'br', 'ml', 'mr']   // (D1) a text scales by its corners; (d1-final) its side dots set its wrap width
  if (type === 'line' || type === 'elbow' || type === 'block_arrow') return ['ml', 'mr']   // (D1) a line: its two ends (handlePositions); (d2-arrows) an elbow's, a block arrow's tail and head
  // (d1-bar, design/selbar.png) a shape shows only its own handles: a circle its 4 radius handles ON the circle, a
  // polyline none here — its corner squares and side dots (DrawBar.jsx ShapePointHandles); no box scaling
  if (type === 'circle') return ['tc', 'ml', 'mr', 'bc']
  if (type === 'polyline' || type === 'polygon') return []
  if (EDGE_ONLY.has(type)) return ['tc', 'bc', 'ml', 'mr']
  if (ML_MR_ONLY.has(type) || DOOR_TYPES.has(type)) return ['ml', 'mr']
  if (SUPPRESS_TC.has(type)) return HANDLES.filter(h => h !== 'tc')
  return HANDLES.slice()
}

export function rotateEnabledFor(type) {
  return type !== 'aisle' && !DRAWN_RESIZE.has(type) && !EDGE_ONLY.has(type) && !isZoneType(type) && type !== 'section_area' && !DOOR_TYPES.has(type)
}

/** World point -> local (pre-rotation) point around the object's own bounds
 *  centre. Same un-rotate CanvasArea's hitTestBay port already does in
 *  hitTest.js — kept as its own small copy here rather than imported,
 *  because that one is scoped to bay picking on RACK_BAY_TYPES and this one
 *  runs for every rack regardless of whether it answers a bay pick at all. */
function toLocal(bounds, rotation, wx, wy) {
  const rot = ((rotation || 0) % 360 + 360) % 360
  if (rot === 0) return { x: wx, y: wy }
  const cx = bounds.x + bounds.width / 2
  const cy = bounds.y + bounds.height / 2
  const rad = -(rot * Math.PI) / 180
  const dx = wx - cx, dy = wy - cy
  return {
    x: cx + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: cy + dx * Math.sin(rad) + dy * Math.cos(rad),
  }
}

/** The rotate handle's LOCAL (pre-rotation) position — CanvasUI.jsx's own
 *  `rx = bounds.x + bounds.width/2, ry = bounds.y - 70/zoom`. Exported so the
 *  painter and the hit-test can never disagree on where it sits. */
export function rotateHandlePos(bounds, zoom, obj = null) {
  return { x: bounds.x + bounds.width / 2, y: bounds.y - topLift(obj) - topPill(obj) - (6 + GRIP_STEM_PX + GRIP_PX / 2) / zoom }
}
/** (rack-followup 7) The selected rack's own size label above it (canvas2/DimensionLabels.jsx RackLabels: a lane rack's
 *  "2L × 5D × 4 · 40 PAL", a cantilever's "48 in spacing" — drawn at the aisle text's real size, lz = textLz('aisle', …,
 *  11): its centre 14 / lz above the face words, half its pill (11 × 1.5 / lz) above that): how far it reaches up, WORLD
 *  px — the handle goes past it too. 0 for a rack without one. */
const TOP_PILL = new Set(['rack_drive_in', 'rack_drive_through', 'rack_pushback', 'rack_pallet_flow', 'rack_cantilever'])
export const topPill = (obj) => {
  if (!obj || !TOP_PILL.has(obj.type)) return 0
  let sizes
  try { sizes = useTextSizes.getState().sizes } catch { sizes = undefined }
  return (14 + (11 * 1.5) / 2) / textLz('aisle', 40, null, sizes, 11)
}
/** (rack-followup 7) How far a rack's top face word (ENTRY / LOAD — render/rackOps.js faceWordsReach) reaches above its
 *  outline, world px: the rotate handle and its stem start past it, at the same fixed screen gap, so the handle never
 *  covers the word at any zoom. 0 for anything without one. (The app's grid is 40 px a foot — the store's gridSize.) */
export const topLift = (obj) => (obj ? faceWordsReach(obj, 'top', 40) : 0)

/** getHandlePositions' own pad, screen-constant like everything else here.
 *  CanvasUI.jsx calls getHandlePositions(bounds) with no override, taking
 *  the default pad=6 — a fixed 6 SVG-user-units gap that shrinks right along
 *  with the view at low zoom, same as any other unscaled SVG length. That is
 *  harmless there: the handle SQUARE itself (hs=6/zoom) is drawn ON TOP of
 *  the object at 7% zoom regardless, and a real click still resolves through
 *  the DOM's own top-most-element-wins stacking, never through a world-space
 *  distance check. canvas2 has no such free ride (rule 4 — geometry decides,
 *  not the renderer) — handleHitTest below compares WORLD distances, so a
 *  tiny fixed pad paired with a screen-constant hs would make the hit box's
 *  INNER edge reach deep into the object at low zoom (confirmed: at 7% zoom
 *  a pad of the literal default 6 put the 'ml' hit box's inner edge over
 *  100 world px inside a beam rack's own body, swallowing a click meant to
 *  clear its active bay). Scaling the pad by the SAME 1/zoom as hs keeps the
 *  hit box's inner edge flush with the object's true edge at every zoom,
 *  matching what a real screen-space "handle sits just outside the object"
 *  is actually supposed to mean. */
export function handlePad(zoom) {
  return 6 / zoom
}

/** CanvasUI.jsx's cursorMap, verbatim: each handle's resize cursor rotates
 *  through the 8 compass directions in 45° steps as the object itself
 *  rotates, so a handle that reads "stretch this edge" keeps pointing the
 *  same way visually even once the object is turned. 'rotate' always shows
 *  CanvasUI's own 'alias' cursor regardless of rotation. */
const COMPASS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
const HANDLE_DIR_INDEX = { tl: 7, tc: 0, tr: 1, ml: 6, mr: 2, bl: 5, bc: 4, br: 3 }

export function cursorForHandle(handle, rotation) {
  if (handle === 'rotate') return 'alias'
  const base = HANDLE_DIR_INDEX[handle]
  if (base === undefined) return 'default'
  const steps = Math.round((rotation || 0) / 45) % 8
  const i = (base + steps + 8) % 8
  return COMPASS[i] + '-resize'
}

/** Every number ResizeHandlesOverlay needs to PAINT the handles, computed
 *  once so the painter (a React render) and the imperative live-tracking
 *  sync (useCanvasInteraction's resize/rotate mousemove — see BUG 6's
 *  collectDragNodes for the same idea applied to plain object drag) can
 *  never disagree on where a handle belongs mid-gesture, before React's
 *  own re-render has caught up. */
/** (D1) Where the handles are: a box's around it (getHandlePositions); a line's ON its two ends — ml the first end (x1),
 *  mr the second, the ends utils/canvas.js applyResize moves for them. */
export function handlePositions(obj, bounds, pad) {
  // (d1-polish) an end with an arrowhead: its handle just behind the tip, the head left in view (render/drawnShapes.js endHandlePts)
  if (obj && (obj.type === 'line' || obj.type === 'elbow' || obj.type === 'block_arrow') && Number.isFinite(obj.x1)) { const h = endHandlePts(obj); return { ml: h.a, mr: h.b } }
  // (d1-bar) a drawn rectangle's 8 and a circle's 4 sit ON its own edge — no gap, no second rectangle round it
  if (obj && (obj.type === 'rect' || obj.type === 'circle')) return getHandlePositions(bounds, 0)
  return getHandlePositions(bounds, pad)
}

export function computeHandleLayout(obj, zoom) {
  const bounds = getObjectBounds(obj)
  const enabled = enabledHandlesFor(obj.type)
  const canRotate = rotateEnabledFor(obj.type)
  const box = withOverhang(obj, bounds)   // (pb-round6 2) round a push-back's overhanging pallets too
  const positions = handlePositions(obj, box, handlePad(zoom))
  const hs = HANDLE_PX / 2 / zoom
  let rotateHandle = null
  if (canRotate) {
    const { x: rx, y: ry } = rotateHandlePos(box, zoom, obj)
    rotateHandle = { rx, ry, lineY: box.y - topLift(obj) - topPill(obj) - 6 / zoom, r: GRIP_PX / 2 / zoom }
  }
  return { bounds, enabled, positions, hs, canRotate, rotateHandle }
}

/** Which handle (a HANDLES entry, or 'rotate') a world point falls on, or
 *  null. The hit areas are bigger than the drawn handles (HANDLE_HIT_PX,
 *  GRIP_HIT_PX), both screen-constant via /zoom (a screen-space target size
 *  needs a WORLD size that shrinks as the view zooms in). */
export function handleHitTest(obj, worldX, worldY, zoom) {
  const bounds = getObjectBounds(obj)
  const local = toLocal(bounds, obj.rotation, worldX, worldY), box = withOverhang(obj, bounds)
  const hs = HANDLE_HIT_PX / 2 / zoom

  if (rotateEnabledFor(obj.type)) {
    const { x: rx, y: ry } = rotateHandlePos(box, zoom, obj)
    const r = GRIP_HIT_PX / 2 / zoom
    if (Math.hypot(local.x - rx, local.y - ry) <= r) return 'rotate'
  }

  const enabled = enabledHandlesFor(obj.type)
  if (!enabled.length) return null
  const positions = handlePositions(obj, box, handlePad(zoom))
  for (const h of enabled) {
    const hp = positions[h]
    if (!hp) continue
    if (local.x >= hp.x - hs && local.x <= hp.x + hs &&
        local.y >= hp.y - hs && local.y <= hp.y + hs) return h
  }
  return null
}
