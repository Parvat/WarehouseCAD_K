// gapSpots.js — (dimensions, section D) every automatic dimension as last drawn, that a click types (GapEdit.jsx): its value's
// box and the gap it measures. Filled by the drawings themselves (DimensionLabels.jsx AisleLabel, GapDims), so a click finds
// exactly what is on the screen.
//   spot: { key, kind: 'aisle' | 'wall-lo' | 'wall-hi' | 'flue', aisleId?, rowIds?, rackId?, isHoriz, gapLo, gapHi, runLo,
//           runLen, box: { x, y, w, h } (world px) }
import { create } from 'zustand'
const GROUPS = new Map()
/* (PP) a counter bumped whenever what is drawn changes: your own dimensions keep clear of the values drawn (DimensionLabels.jsx) */
export const useGapSpotsVersion = create(() => ({ v: 0 }))
let pending = false
const bump = () => { if (pending) return; pending = true; queueMicrotask(() => { pending = false; useGapSpotsVersion.setState(s => ({ v: s.v + 1 })) }) }

/** The spots drawn under `group` now (replacing what it drew before); [] or null clears it. */
export function setGapSpots(group, list) {
  const had = GROUPS.get(group) || null
  if (!list || !list.length) GROUPS.delete(group); else GROUPS.set(group, list)
  if (group !== 'user' && JSON.stringify(had) !== JSON.stringify(list && list.length ? list : null)) bump()
}
/** Every spot, in reading order (top to bottom, left to right) — Tab's order. */
export function gapSpotsAll() {
  return [...GROUPS.values()].flat().sort((a, b) => (Math.abs(a.box.y - b.box.y) > 1 ? a.box.y - b.box.y : a.box.x - b.box.x))
}
/** The spot whose value holds world point `p` (3 screen px of slack), or null. */
export function gapSpotAt(p, zoom = 1) {
  const pad = 3 / (zoom || 1)
  for (const s of gapSpotsAll()) {
    const b = s.box
    if (p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad) return s
  }
  return null
}
/** The spot measuring the same gap as `s` now (after the layout moved under it), or null. */
export function gapSpotLike(s) {
  return s ? gapSpotsAll().find(q => q.key === s.key) || null : null
}

/* (dimensions E) your own dimensions' lines as last drawn — { id, axis, lo, hi, at } — so a press on one picks it and drags it
   to a new offset (useCanvasInteraction.js) */
let DIM_LINES = []
export const setUserDimLines = (list) => { DIM_LINES = list || [] }
/** The dimension whose line (or a few screen px round it) holds world point `p`, or null. */
export function userDimAt(p, zoom = 1) {
  const pad = 5 / (zoom || 1)
  for (const l of DIM_LINES) {
    const along = l.axis === 'y' ? p.y : p.x, across = l.axis === 'y' ? p.x : p.y
    if (along >= l.lo - pad && along <= l.hi + pad && Math.abs(across - l.at) <= pad) return l
  }
  return null
}
/** Your dimensions' lines as last drawn (the tests read them). */
export const userDimLinesNow = () => DIM_LINES.slice()
