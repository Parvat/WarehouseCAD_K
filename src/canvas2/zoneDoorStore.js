// zoneDoorStore.js — (zones-fix 1d; design/zone2.png frame 2) a zone's doors, edited on the plan:
//   + Door (the zone's selection bar) → the add mode: the door follows the pointer along the zone's nearest edge, a click
//     on an edge places a 3′ opening with its swing (one undo step) and picks it; Esc ends the mode, a click off the edges
//     does nothing.
//   a click on a door (its opening or its swing) picks it — the zone stays the selection; a drag slides it along its edge
//     (live; one undo step on release, whole inches; Alt: no rounding);
//   Delete (or Backspace) with a door picked deletes that door only (one undo step); Esc lets the door go;
//   a double-click on its width or its offset from the corner types it (planEdit.js's edit box — Canvas2 → doorEditAt).
// The doors themselves are the zone's (`zone.doors` — render/zoneDoors.js); here only what is being done to them.

import { create } from 'zustand'
import { doorsOf, doorGeom, edgeAt, newDoor, doorAt, edgeLen, doorLabelAt } from '../render/zoneDoors'
import { isLockedIn, isShown } from '../utils/layers'
import { editLength } from '../utils/units'
import { getTextSizes } from '../utils/textSizes'
import { notify } from '../utils/notice'

/** adding: the zone + Door was pressed for (or null); hover: { zoneId, side, s } where the door would go; pick: { zoneId,
 *  doorId } the door picked; drag: { zoneId, doorId, at } a door being slid (its live offset). */
export const useZoneDoors = create(() => ({ adding: null, hover: null, pick: null, drag: null }))

const isZone = (o) => typeof o?.type === 'string' && o.type.startsWith('zone_')
const zoneOf = (st, id) => st.objects.find(o => o.id === id && isZone(o)) || null
const locked = (st, z) => !!(z && (z.locked || isLockedIn(st.layers, z)))

/** + Door: the add mode for zone `zoneId`. */
export function startAddDoor(store, zoneId) {
  const st = store.getState(), z = zoneOf(st, zoneId)
  if (!z) return false
  if (locked(st, z)) { notify('Locked', 'unlock the zone to add a door'); return false }
  useZoneDoors.setState({ adding: zoneId, hover: null, pick: null, drag: null })
  notify('Add a door', 'click an edge of the zone · Esc cancels')
  return true
}
/** The add mode ended (Esc, a placed door, another tool). → true when it was on. */
export function cancelAddDoor() {
  if (!useZoneDoors.getState().adding) return false
  useZoneDoors.setState({ adding: null, hover: null })
  return true
}
/** The pointer at world `w` in the add mode: where the door would go (the edge within 10 screen px), or none. */
export function hoverAddDoor(store, w, zoom = 1) {
  const s = useZoneDoors.getState()
  if (!s.adding) return
  const z = zoneOf(store.getState(), s.adding)
  const e = z && edgeAt(z, w, 10 / (zoom || 1))
  const next = e ? { zoneId: z.id, side: e.side, s: e.s } : null
  if (JSON.stringify(next) !== JSON.stringify(s.hover)) useZoneDoors.setState({ hover: next })
}
/** The door the add mode would place now (its hover), as a door object — or null. */
export function addPreview(store) {
  const { adding, hover } = useZoneDoors.getState()
  if (!adding || !hover) return null
  const st = store.getState(), z = zoneOf(st, adding)
  return z ? { zone: z, door: newDoor(z, hover.side, hover.s, st.gridSize || 40, 'preview') } : null
}
/** A click at world `w` in the add mode: on the zone's edge a door is placed there (one undo step), picked, the mode ends.
 *  → true when the click was the mode's (always, while it is on). */
export function clickAddDoor(store, w, zoom = 1) {
  const s = useZoneDoors.getState()
  if (!s.adding) return false
  const st = store.getState(), z = zoneOf(st, s.adding), gs = st.gridSize || 40
  if (!z) { cancelAddDoor(); return true }
  const e = edgeAt(z, w, 10 / (zoom || 1))
  if (!e) return true                                   // off its edges: nothing, the mode stays (Esc ends it)
  const d = newDoor(z, e.side, e.s, gs)
  st.commitObjectUpdate(z.id, { doors: [...doorsOf(z), d] })
  if (!store.getState().selectedIds.includes(z.id)) store.getState().selectObject(z.id, false)
  useZoneDoors.setState({ adding: null, hover: null, pick: { zoneId: z.id, doorId: d.id }, drag: null })
  notify(null)
  return true
}

/** The door under world `w` (a shown zone's; the selected zone's first): { zone, door } or null. */
export function zoneDoorAt(st, w, zoom = 1) {
  const tol = 5 / (zoom || 1)
  const zones = st.objects.filter(o => isZone(o) && doorsOf(o).length && isShown(st.layers, o))
  const sel = new Set(st.selectedIds)
  for (const z of [...zones.filter(o => sel.has(o.id)), ...[...zones].reverse().filter(o => !sel.has(o.id))]) {
    const d = doorAt(z, w, tol)
    if (d) return { zone: z, door: d }
  }
  return null
}
/** A press at world `w` (Select): on a door it is picked (its zone selected) and its slide starts → { zone, door, at0, locked }
 *  for the caller's move and release; else the pick lets go → null. */
export function pressDoor(store, w, zoom = 1) {
  const st = store.getState(), hit = zoneDoorAt(st, w, zoom)
  if (!hit) { if (useZoneDoors.getState().pick) useZoneDoors.setState({ pick: null }); return null }
  if (!(st.selectedIds.length === 1 && st.selectedIds[0] === hit.zone.id)) st.selectObject(hit.zone.id, false)
  useZoneDoors.setState({ pick: { zoneId: hit.zone.id, doorId: hit.door.id }, drag: null, adding: null, hover: null })
  return { zone: hit.zone, door: hit.door, at0: doorGeom(hit.zone, hit.door).at, from: w, locked: locked(st, hit.zone) }
}
/** The pointer moved to world `w` with door press `p` held: the door slid along its edge (live). */
export function slideDoor(store, p, w, { alt = false } = {}) {
  if (!p || p.locked) return
  const gs = store.getState().gridSize || 40, g = doorGeom(p.zone, p.door)
  const along = (w.x - p.from.x) * g.u.x + (w.y - p.from.y) * g.u.y
  let at = Math.max(0, Math.min(edgeLen(p.zone, p.door.side) - g.width, p.at0 + along))
  if (!alt) at = Math.max(0, Math.min(edgeLen(p.zone, p.door.side) - g.width, Math.round(at / (gs / 12)) * (gs / 12)))
  useZoneDoors.setState({ drag: { zoneId: p.zone.id, doorId: p.door.id, at } })
}
/** The release: a door slid is written (one undo step); a click is only the pick. */
export function releaseDoor(store) {
  const d = useZoneDoors.getState().drag
  useZoneDoors.setState({ drag: null })
  if (!d) return false
  const st = store.getState(), z = zoneOf(st, d.zoneId)
  if (!z) return false
  const was = doorsOf(z).find(x => x.id === d.doorId)
  if (!was || Math.abs(was.at - d.at) < 1e-6) return false
  st.commitObjectUpdate(z.id, { doors: doorsOf(z).map(x => (x.id === d.doorId ? { ...x, at: d.at } : x)) })
  return true
}
/** Delete with a door picked: that door goes (one undo step). → true when one did. */
export function deletePickedDoor(store) {
  const p = useZoneDoors.getState().pick
  if (!p) return false
  const st = store.getState(), z = zoneOf(st, p.zoneId)
  useZoneDoors.setState({ pick: null, drag: null })
  if (!z || !doorsOf(z).some(d => d.id === p.doorId)) return false
  if (locked(st, z)) { notify('Locked', 'unlock the zone to delete its door'); return true }
  st.commitObjectUpdate(z.id, { doors: doorsOf(z).filter(d => d.id !== p.doorId) })
  return true
}

/** A door's width or offset typed (feet) → true, or the reason it is refused (the box stays). One undo step. */
export function typeDoor(store, zoneId, doorId, kind, ft) {
  const st = store.getState(), z = zoneOf(st, zoneId), gs = st.gridSize || 40
  const d = z && doorsOf(z).find(x => x.id === doorId)
  if (!d) return 'Not there any more'
  if (locked(st, z)) return 'Locked'
  const L = edgeLen(z, d.side), g = doorGeom(z, d), v = ft * gs
  let next
  if (kind === 'width') {
    if (v > L + 1e-6) return `Wider than its edge (${editLength(L / gs)})`
    next = { ...d, width: v, at: Math.min(g.at, L - v) }
  } else {
    if (v + g.width > L + 1e-6) return `Past the corner — at most ${editLength((L - g.width) / gs)}`
    next = { ...d, at: v, width: g.width }
  }
  st.commitObjectUpdate(z.id, { doors: doorsOf(z).map(x => (x.id === doorId ? next : x)) })
  return true
}

/** A double-click at world `w`: a door's width or offset label there → the edit box's spec (planEdit.js), or null. */
export function doorEditAt(store, w, zoom = 1) {
  const st = store.getState(), gs = st.gridSize || 40
  const zones = st.objects.filter(o => isZone(o) && doorsOf(o).length && isShown(st.layers, o) && !locked(st, o))
  const hit = doorLabelAt(zones, w, gs, 3 / (zoom || 1), getTextSizes())
  if (!hit) return null
  const { zone, door, kind, dim } = hit
  return {
    key: `zone-door:${zone.id}:${door.id}:${kind}`, box: dim.box, fontPx: dim.fs, kind: 'length', value: dim.text,
    aria: kind === 'width' ? 'Door width' : 'Door offset',
    pick: () => { if (!st.selectedIds.includes(zone.id)) store.getState().selectObject(zone.id, false); useZoneDoors.setState({ pick: { zoneId: zone.id, doorId: door.id } }) },
    commit: (ft) => typeDoor(store, zone.id, door.id, kind, ft),
  }
}
