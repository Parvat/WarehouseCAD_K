// rowFields.js — the fields several selected rows share (dealer-fixes-a, round 2, item 1): Bays, Levels, Beam length, Frame
// depth, Elevation. Read as one value when every row has it, null when they differ (the card shows Mixed); a typed value is set
// on every row in ONE undo step. A row is a section (canvas2/sections.js): its pieces are one object. Locked rows stay.

import { sectionsOf } from '../canvas2/sections'
import { geom, withRun, uprightsOf } from './rowGroup'
import { planGroupBays, rowBays } from './groupBays'
import { skipNextAction } from './rowGroupTool'
import { setRackDepths } from './rackDepthAction'
import { assignCells, typeMap, sidesOf, reconcileElevations, syncAllLevels, typeById, isBeamRack } from './elevations'
import { pickableIn } from './layers'

const reversed = (o) => { const t = ((((o.rotation || 0) % 360) + 360) % 360); return t === 180 || t === 270 }
const one = (list) => { const s = [...new Set(list)]; return s.length === 1 ? s[0] : null }

/** The rows of racks `ids`: [{ ids }]. */
export const rowsOfIds = (objects, ids, gs = 40) => sectionsOf(objects, ids, gs).map(list => ({ ids: list }))

/** What the rows have: { bays, levels, beamIn, depthIn, typeId } — null where they differ. */
export function rowValues(objects, T, ids, gs = 40) {
  const rows = rowsOfIds(objects, ids, gs), want = new Set(rows.flatMap(r => r.ids)), racks = objects.filter(o => want.has(o.id) && isBeamRack(o))
  const types = T ? [...new Set(racks.flatMap(o => typeMap(o, T).flat()))] : []
  const levels = types.length ? types.map(id => typeById(T, id)?.levels?.length ?? null) : racks.map(o => o.levels || 1)
  return {
    rows,
    bays: one(rows.map(r => rowBays(objects, r.ids, gs))),
    levels: one(levels),
    beamIn: one(racks.flatMap(o => o.beams)),
    depthIn: one(racks.map(o => o.depthIn ?? 42)),
    typeId: types.length === 1 ? types[0] : null,
  }
}

/** Every bay of the rows `beamIn` long: each row keeps its start, the bays after it slide (pieces of one row with it). */
export function planBeams(objects, rows, beamIn, gs = 40) {
  const next = new Map()
  for (const row of rows) {
    const racks = objects.filter(o => row.ids.includes(o.id) && isBeamRack(o))
    if (!racks.length) continue
    const keepLo = !reversed(racks[0]), bays = []
    const parts = racks.map(o => { const g = geom(o), up = ((o.uprightWidth || 3) / 12) * gs; return { o, g, up, u: uprightsOf(g.r0, g.beams, up, gs) } })
    for (const p of parts) p.g.beams.forEach((b, i) => { const lo = p.u[i]; if (!bays.some(q => Math.abs(q.lo - lo) < gs / 2)) bays.push({ lo, d: ((beamIn - b) / 12) * gs }) })
    for (const p of parts) {
      // what the bays before this piece grew by (seen from the end that stays)
      const before = bays.filter(q => (keepLo ? q.lo < p.g.r0 - gs / 4 : q.lo >= p.g.r1 - gs / 2)).reduce((t, q) => t + q.d, 0)
      const own = p.g.beams.reduce((t, b) => t + ((beamIn - b) / 12) * gs, 0)
      next.set(p.o.id, { ...withRun(p.o, keepLo ? p.g.r0 + before : p.g.r0 - before - own, p.g.beams.map(() => beamIn), gs), activeBayIdx: p.o.activeBayIdx ?? null })
    }
  }
  return objects.map(o => next.get(o.id) || o)
}

/** One field set on every row of `ids` — `k`: 'bays' | 'levels' | 'beamIn' | 'depthIn' | 'typeId' — one undo step. */
export function setRowField(store, ids, k, v) {
  const st = store.getState(), gs = st.gridSize || 40, ok = pickableIn(st.layers), T = st.elevations
  const rows = rowsOfIds(st.objects, ids, gs).filter(r => r.ids.every(id => ok(st.objects.find(o => o.id === id))))
  const racks = st.objects.filter(o => isBeamRack(o) && rows.some(r => r.ids.includes(o.id)))
  if (!racks.length) return false
  skipNextAction()                                     // on every row already: nothing for a Row group to repeat
  if (k === 'depthIn') return setRackDepths(store, racks.map(o => o.id), v) > 0
  let objects = st.objects, table = T
  if (k === 'bays') objects = planGroupBays(objects, rows, racks[0], Math.max(1, Math.min(200, Math.round(v))), one(racks.flatMap(o => o.beams)) ?? racks[0].beams[racks[0].beams.length - 1], gs)
  else if (k === 'beamIn') objects = planBeams(objects, rows, v, gs)
  else if (k === 'typeId') objects = assignCells(objects, T, new Map(racks.map(o => [o.id, Array.from({ length: sidesOf(o) }, (_, s) => o.beams.map((_, b) => [s, b])).flat()])), v)
  else if (k === 'levels') {
    /* the elevation with that many levels (made from the rack's own when there is none — elevations.js reconcileElevations);
       the stored level counts brought up to date first, or the first edit after Generate reads as no edit */
    const n = Math.max(1, Math.min(20, Math.round(v))), mine = new Set(racks.map(o => o.id)), base = syncAllLevels(objects, T)
    const r = reconcileElevations({ prevObjects: base, objects: base.map(o => (mine.has(o.id) ? { ...o, levels: n } : o)), table: T })
    objects = r.objects; table = r.table
  }
  if (objects === st.objects && table === T) return false
  const keep = new Set(objects.map(o => o.id))
  if (st.selectedIds.some(id => !keep.has(id))) store.setState({ selectedIds: st.selectedIds.filter(id => keep.has(id)) })
  store.getState().commitElevations(table, objects)
  return true
}
