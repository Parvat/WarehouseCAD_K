// blockedBays.js — (panels-simple) Block this bay: a beam rack's bays kept out of use (`blockedBays`, bay indexes — both
// faces of a pair). A blocked bay counts 0 usable positions (its whole bay lost, reason 'blocked'; nothing else counted on
// it again), is drawn with the same red X on each position as a column's loss, in the PDF too; the BOM is unchanged (the
// bay is still built). Saved with the rack; one undo per change.
import { positionsPerBeam } from './palletFit'
import { bayPositionsAt } from './bayLedger'
import { deepOf } from './deep'

export const blockedOf = (r) => (Array.isArray(r?.blockedBays) ? r.blockedBays : [])
export const isBlocked = (r, b) => blockedOf(r).includes(b)
/** `${rackId}|${bay}` of every blocked bay. */
export function blockedKeySet(objects) {
  const out = new Set()
  for (const o of objects || []) for (const b of blockedOf(o)) out.add(o.id + '|' + b)
  return out
}
/** The X marks of every blocked bay: { rackId, bayIndex, faces, positionIndices, positionsLost, blocked: true }. */
export function blockedMarks(objects) {
  const out = []
  for (const r of objects || []) {
    if (!Array.isArray(r?.beams)) continue
    for (const b of blockedOf(r)) {
      if (r.beams[b] == null) continue
      const per = positionsPerBeam(r.beams[b], r.palletWIn || 40) * deepOf(r)
      out.push({ rackId: r.id, bayIndex: b, faces: r.type === 'rack_double_row' ? [0, 1] : [0], positionIndices: Array.from({ length: per }, (_, i) => i), blocked: true })
    }
  }
  return out
}
/** The positions each counted blocked bay takes off: [{ rackId, bayIndex, faces: [], n }]; `counted(rackId, b)` the ledger's. */
export function blockedLost(objects, elevations = null, counted = () => true) {
  const out = []
  for (const r of objects || []) {
    if (!Array.isArray(r?.beams)) continue
    for (const b of blockedOf(r)) { if (r.beams[b] == null || !counted(r.id, b)) continue; const n = bayPositionsAt(r, b, elevations); if (n > 0) out.push({ rackId: r.id, bayIndex: b, faces: [], n }) }
  }
  return out
}
/** Block (`on`) or unblock bays `entries` ([{ objId, bayIdx }]) — one undo step. → changed */
export function setBlocked(store, entries, on) {
  const by = new Map()
  for (const e of entries || []) { if (!by.has(e.objId)) by.set(e.objId, new Set()); by.get(e.objId).add(e.bayIdx) }
  let first = null
  const objects = store.getState().objects.map(o => {
    const set = by.get(o.id)
    if (!set || !Array.isArray(o.beams)) return o
    const cur = new Set(blockedOf(o))
    for (const b of set) on ? cur.add(b) : cur.delete(b)
    const next = [...cur].filter(b => b >= 0 && b < o.beams.length).sort((a, c) => a - c)
    if (next.length === blockedOf(o).length && next.every((b, i) => b === blockedOf(o)[i])) return o
    first = first || o.id
    if (!next.length) { const { blockedBays, ...rest } = o; void blockedBays; return rest }
    return { ...o, blockedBays: next }
  })
  if (!first) return false
  store.setState({ objects })
  store.getState().commitObjectUpdate(first, {})
  return true
}
