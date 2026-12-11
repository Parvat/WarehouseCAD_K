// zoneLabelStore.js — (round2, items 7 and 8) a zone's name or size typed right there on the plan: a double-click on its
// name, its width or its length (render/zoneLabels.js) opens a box over that label (canvas2/ZoneLabelEdit.jsx). Enter
// applies (one undo step), Esc cancels, leaving it applies. A size typed resizes the zone — the edge against a wall stays
// (utils/floorClamp.js zoneSized, the zone's old card's write). Presentation state here; the zone itself is the store's.

import { create } from 'zustand'
import { zoneLabelAt } from '../render/zoneLabels'
import { isShown, isLockedIn } from '../utils/layers'
import { zoneSized } from '../utils/floorClamp'
import { parseLength } from '../utils/units'

/** The label being typed: { id (the zone), part: 'name' | 'width' | 'length' } or nulls. */
export const useZoneLabelEdit = create(() => ({ id: null, part: null }))
export const closeZoneLabel = () => useZoneLabelEdit.setState({ id: null, part: null })

/** A double-click at world (x, y): on a zone's name or size (a shown, unlocked zone) its box opens → true; else false. */
export function zoneLabelDblClick(store, x, y, zoom = 1) {
  const st = store.getState()
  const hit = zoneLabelAt(st.objects, x, y, st.gridSize || 40, 3 / (zoom || 1), (o) => isShown(st.layers, o))
  if (!hit) return false
  const z = st.objects.find(o => o.id === hit.id)
  if (!z || isLockedIn(st.layers, z)) return false
  const open = () => {
    const now = store.getState()
    if (!(now.selectedIds.length === 1 && now.selectedIds[0] === z.id)) now.selectObject(z.id, false)
    useZoneLabelEdit.setState({ id: z.id, part: hit.part })
  }
  open()
  setTimeout(open, 0)   // the press that ends the double-click can still pick what is under it — the zone stays the selection
  return true
}

/** Apply `text` typed for the open label → { ok, error? }. A name: trimmed, not empty. A size: any length the project
 *  reads (40, 40′, 40' 6", 12.2 m); the zone resized, one undo step. Unchanged: nothing. */
export function applyZoneLabel(store, id, part, text) {
  const st = store.getState(), z = st.objects.find(o => o.id === id)
  if (!z) return { ok: false }
  const t = String(text ?? '').trim()
  if (part === 'name') {
    if (!t) return { ok: false, error: 'A zone needs a name' }
    if (t !== z.label) st.commitObjectUpdate(id, { label: t })
    return { ok: true }
  }
  const ft = parseLength(t)
  if (ft == null || !(ft > 0)) return { ok: false, error: 'Not a length' }
  const gs = st.gridSize || 40, px = ft * gs, key = part === 'width' ? 'width' : 'height'
  if (Math.abs(px - z[key]) < 1e-6) return { ok: true }
  st.commitObjectUpdate(id, zoneSized(st.objects, z, { [key]: px }, { gridSize: gs }))
  return { ok: true }
}
