// zoneTool.js — (round2, item 7) the Zone tool: the Sections tool's dropdown (the tool pill) → Zone, then drag a box — the
// zone is placed (one undo step: the store's addObject, the zone's cut landed with it by the area keeper —
// utils/rackingAreaTool.js) and the tool ends: back to Select with the new zone selected. Its corners snap onto walls,
// section and zone edges and rack ends within 8 screen px, as a section's do (utils/sectionSnap.js); Alt: none. Esc drops a
// box being drawn; a box under 4 screen px either way places nothing. Presentation state here, never the canvas store.

import { create } from 'zustand'
import { TOOLS } from '../constants'
import { sectionSnapLines, snapSectionEdges, SECTION_SNAP_PX } from '../utils/sectionSnap'
import { newZone } from '../utils/zones'
import { buildingOf } from '../utils/panelScope'

export const ZONE_TOOL = 'zone_rect'
export const isZoneTool = (t) => t === ZONE_TOOL

/** drag: { from, to, lines } (world) while a box is drawn; guides: the snap's dashed guides */
export const useZoneTool = create(() => ({ drag: null, guides: [] }))

/** Drops a box being drawn → true when there was one. */
export function cancelZone() {
  if (!useZoneTool.getState().drag) return false
  useZoneTool.setState({ drag: null, guides: [] })
  return true
}

const snapPoint = (w, snap, lines) => {
  if (!snap || snap.alt || !lines) return { w, guides: [] }
  const r = snapSectionEdges({ x: [w.x], y: [w.y] }, lines, SECTION_SNAP_PX / (snap.zoom || 1))
  return { w: { x: w.x + r.dx, y: w.y + r.dy }, guides: r.guides }
}
/** The press: the box starts at world `w` (snapped). `snap`: { objects, zoom, gridSize, alt }. */
export function startZone(w, snap = null) {
  const lines = snap ? sectionSnapLines(snap.objects, new Set(), snap.gridSize || 40) : null
  const c = snapPoint(w, snap, lines)
  useZoneTool.setState({ drag: { from: c.w, to: c.w, lines, fromGuides: c.guides }, guides: c.guides })
}
/** The pointer moved to world `w` with the button down. */
export function moveZone(w, snap = null) {
  const d = useZoneTool.getState().drag
  if (!d) return
  const c = snapPoint(w, snap, d.lines)
  useZoneTool.setState({ drag: { ...d, to: c.w }, guides: [...(d.fromGuides || []), ...c.guides] })
}
/** The box being drawn (world px) → { x, y, w, h } or null. */
export function zoneBox(d = useZoneTool.getState().drag) {
  if (!d) return null
  const x = Math.min(d.from.x, d.to.x), y = Math.min(d.from.y, d.to.y)
  return { x, y, w: Math.abs(d.to.x - d.from.x), h: Math.abs(d.to.y - d.from.y) }
}
/** The release: a box 4 screen px or more each way becomes a zone (in the building under its middle); the tool ends either
 *  way (Select). → the new zone, or null. */
export function commitZone(store, zoom = 1) {
  const b = zoneBox()
  useZoneTool.setState({ drag: null, guides: [] })
  const st = store.getState()
  st.setActiveTool(TOOLS.SELECT)
  const min = 4 / (zoom || 1)
  if (!b || b.w < min || b.h < min) return null
  const fp = buildingOf(st.objects, { x: b.x, y: b.y, width: b.w, height: b.h })
  st.addObject(newZone(st.objects, b, { parentId: fp?.id || null }))   // one undo step (the store's addObject)
  const made = store.getState().objects[store.getState().objects.length - 1]
  if (made) store.getState().selectObject(made.id, false)
  return made || null
}
