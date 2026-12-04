// groupBays.js — the Row group card's Bays (dealer-fixes-a 1): a typed count is set on EVERY row of the group at once, as
// the card says ("changes go to all 3") — exactly that many bays in each row, the extra ones removed, in one undo step.
//
// A replay of the edited row's change (utils/rowGroup.js) could not do it: rows of another length, or with uprights that do
// not line up, kept bays of their own.
//
// A row's bays are counted along its run: the bays of two racks standing side by side (a pair's carried-on single) are one.
// The end that stays is the one the edited rack holds (its first bay). Pure, except setGroupBays.

import { geom, withRun, uprightsOf } from './rowGroup'
import { carryElev, withElev } from './elevations'
import { skipNextAction } from './rowGroupTool'
import { pickableIn } from './layers'

const reversed = (o) => { const t = ((((o.rotation || 0) % 360) + 360) % 360); return t === 180 || t === 270 }
const upPx = (o, gs) => ((o.uprightWidth || 3) / 12) * gs

/** The row's bays along its run, from the end that stays: [{ lo, hi }] (world px). */
function stations(racks, keepLo, gs) {
  const bays = racks.flatMap(o => { const g = geom(o), u = uprightsOf(g.r0, g.beams, upPx(o, gs), gs); return g.beams.map((_, i) => ({ lo: u[i], hi: u[i + 1] })) })
  bays.sort((a, b) => (keepLo ? a.lo - b.lo : b.hi - a.hi))
  const out = []
  for (const b of bays) {
    const s = out[out.length - 1], mid = (b.lo + b.hi) / 2
    if (s && mid > s.lo && mid < s.hi) continue
    out.push(b)
  }
  return out
}
/** How many bays long the row `ids` is. */
export const rowBays = (objects, ids, gs = 40) => stations(objects.filter(o => ids.includes(o.id)), true, gs).length

/** `objects` with every row of `rows` ({ ids }) exactly `count` bays long; a row that is shorter gets bays of `beamIn` at
 *  its far end. `src`: the edited rack. → the new objects (the same array when nothing changed). */
export function planGroupBays(objects, rows, src, count, beamIn = 96, gs = 40) {
  const keepLo = !reversed(src), next = new Map(), gone = new Set()
  const write = (o, r0, idx, beams) => next.set(o.id, { ...withElev(withRun(o, r0, beams, gs), carryElev(o, reversed(o) ? [...idx].reverse() : idx)), activeBayIdx: o.activeBayIdx != null ? Math.min(o.activeBayIdx, beams.length - 1) : null })
  for (const row of rows) {
    const racks = objects.filter(o => row.ids.includes(o.id)), st = stations(racks, keepLo, gs)
    if (!st.length || st.length === count) continue
    const own = (o, i) => (reversed(o) ? o.beams.length - 1 - i : i)
    if (st.length > count) {
      const last = st[count - 1]
      for (const o of racks) {
        const g = geom(o), u = uprightsOf(g.r0, g.beams, upPx(o, gs), gs)
        const keep = g.beams.map((_, i) => i).filter(i => { const mid = (u[i] + u[i + 1]) / 2; return keepLo ? mid < last.hi : mid > last.lo })
        if (!keep.length) gone.add(o.id)
        else if (keep.length < g.beams.length) write(o, u[keep[0]], keep.map(i => own(o, i)), keep.map(i => g.beams[i]))
      }
    } else {
      const far = keepLo ? Math.max(...racks.map(o => geom(o).r1)) : Math.min(...racks.map(o => geom(o).r0))
      const add = Array(count - st.length).fill(beamIn)
      for (const o of racks) {
        const g = geom(o)
        if (Math.abs((keepLo ? g.r1 : g.r0) - far) > gs / 2) continue
        const all = g.beams.map((_, i) => own(o, i)), none = add.map(() => null)
        const grown = add.reduce((s, b) => s + upPx(o, gs) + (b / 12) * gs, 0)
        if (keepLo) write(o, g.r0, [...all, ...none], [...g.beams, ...add])
        else write(o, g.r0 - grown, [...none, ...all], [...add, ...g.beams])
      }
    }
  }
  if (!next.size && !gone.size) return objects
  return objects.filter(o => !gone.has(o.id)).map(o => next.get(o.id) || o)
}

/** The Bays field's write: one undo step; a locked rack's row stays as it is. */
export function setGroupBays(store, rows, src, count, beamIn) {
  const st = store.getState(), ok = pickableIn(st.layers), gs = st.gridSize || 40
  const free = rows.filter(r => r.ids.every(id => ok(st.objects.find(o => o.id === id))))
  const c = Math.max(1, Math.min(200, Math.round(count)))
  if (!Number.isFinite(c)) return false
  const objects = planGroupBays(st.objects, free, src, c, beamIn, gs)
  if (objects === st.objects) return false
  const anchor = objects.some(o => o.id === src.id) ? src.id : objects[0].id
  skipNextAction()                                     // set on every row already: nothing for the Row group to replay
  store.setState({ objects, ...(anchor === src.id ? {} : { selectedIds: [] }), activeBaySelection: (st.activeBaySelection || []).filter(e => { const o = objects.find(x => x.id === e.objId); return o && e.bayIdx < (o.beams?.length || 0) }) })
  store.getState().commitObjectUpdate(anchor, {})
  return true
}
