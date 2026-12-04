// buildings.js — two buildings or more on one plan (dealer-fixes-a 4): which racks are in which, and each one's pallet
// positions, so two layouts can be compared side by side. With one building nothing here applies: the layout's own totals
// are its totals.
//
// A rack is in the building it belongs to (its parentId, kept by every move: useCanvasInteraction reparentMoved); one with no
// building on it, in the building its centre stands in; else in none — "Outside". Pure.

import { rackFootprint } from '../generate/rackFootprint'
import { bayLedger } from './bayLedger'
import { getRackCapacity } from './capacity'
import { levelsResolver } from './elevations'

export const isBuilding = (o) => typeof o?.type === 'string' && o.type.startsWith('fp_')
const isRack = (o) => typeof o?.type === 'string' && o.type.startsWith('rack_')
export const OUTSIDE = 'outside'

const inside = (fp, x, y) => {
  const v = Array.isArray(fp.fpVerts) && fp.fpVerts.length > 2 ? fp.fpVerts : [{ x: fp.x, y: fp.y }, { x: fp.x + fp.width, y: fp.y }, { x: fp.x + fp.width, y: fp.y + fp.height }, { x: fp.x, y: fp.y + fp.height }]
  let on = false
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) if ((v[i].y > y) !== (v[j].y > y) && x < ((v[j].x - v[i].x) * (y - v[i].y)) / (v[j].y - v[i].y) + v[i].x) on = !on
  return on
}

/** The plan's buildings — [] with fewer than two: [{ id, name ('Building 1'), fp, rackIds: Set, dir: 'horizontal' |
 *  'vertical' | 'mixed' | null (its rows) }], then one for racks in no building (id OUTSIDE), when there are any. */
export function buildingsOf(objects) {
  const fps = (objects || []).filter(isBuilding)
  if (fps.length < 2) return []
  const ids = new Set(fps.map(f => f.id)), at = new Map(fps.map(f => [f.id, { racks: new Set(), h: 0, v: 0 }]))
  at.set(OUTSIDE, { racks: new Set(), h: 0, v: 0 })
  for (const o of objects) {
    if (!isRack(o)) continue
    const f = rackFootprint(o)
    const home = ids.has(o.parentId) ? o.parentId : ([...fps].reverse().find(q => inside(q, f.x + f.w / 2, f.y + f.h / 2))?.id ?? OUTSIDE)
    const b = at.get(home)
    b.racks.add(o.id)
    if (f.rotated) b.v++; else b.h++
  }
  const out = fps.map((fp, i) => ({ id: fp.id, name: `Building ${i + 1}`, fp }))
  if (at.get(OUTSIDE).racks.size) out.push({ id: OUTSIDE, name: 'Outside', fp: null })
  return out.map(b => { const t = at.get(b.id); return { ...b, rackIds: t.racks, dir: t.h && t.v ? 'mixed' : t.v ? 'vertical' : t.h ? 'horizontal' : null } })
}
/** "Building 1 · vertical" */
export const buildingTitle = (b) => (b.dir && b.dir !== 'mixed' ? `${b.name} · ${b.dir}` : b.name)

/** Each building's pallet positions, as the layout's total counts them: [{ id, title, positions }] ([] with one building). */
export function buildingPositions(objects, T, { gridSize = 40, ledger = null } = {}) {
  const list = buildingsOf(objects)
  if (!list.length) return []
  const L = ledger || bayLedger(objects, gridSize, T), lv = levelsResolver(T), byId = new Map(objects.map(o => [o.id, o]))
  return list.map(b => {
    let positions = 0
    for (const id of b.rackIds) { const e = L.racks.get(id); positions += e ? e.positions : (getRackCapacity(byId.get(id), undefined, lv)?.total || 0) }
    return { id: b.id, title: buildingTitle(b), positions }
  })
}
/** "Building 1 · vertical 2,038 · Building 2 · horizontal 2,164 · Total 4,202" — '' with one building. */
export function buildingsLine(list) {
  if (!list.length) return ''
  const n = (v) => v.toLocaleString('en-US')
  return [...list.map(b => `${b.title} ${n(b.positions)}`), `Total ${n(list.reduce((t, b) => t + b.positions, 0))}`].join(' · ')
}
