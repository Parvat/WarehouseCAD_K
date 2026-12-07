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
import { selectAllIds } from './layers'

export const isBuilding = (o) => typeof o?.type === 'string' && o.type.startsWith('fp_')
const isRack = (o) => typeof o?.type === 'string' && o.type.startsWith('rack_')
export const OUTSIDE = 'outside'

const inside = (fp, x, y) => {
  const v = Array.isArray(fp.fpVerts) && fp.fpVerts.length > 2 ? fp.fpVerts : [{ x: fp.x, y: fp.y }, { x: fp.x + fp.width, y: fp.y }, { x: fp.x + fp.width, y: fp.y + fp.height }, { x: fp.x, y: fp.y + fp.height }]
  let on = false
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) if ((v[i].y > y) !== (v[j].y > y) && x < ((v[j].x - v[i].x) * (y - v[i].y)) / (v[j].y - v[i].y) + v[i].x) on = !on
  return on
}

/* ── names (dealer-fixes-a, round 2, item 6) ── a building's name is its `label` (its card's Name); one without: the first free
   "Building N". A copy never has its source's: "Building 2" → the next free number, "Dock hall" → "Dock hall (copy)", "(copy 2)" … */
const AUTO = /^Building [0-9]+$/
const given = (o) => String(o?.label || '').trim()
/** Every building's name: Map(id → name). */
export function buildingNames(objects) {
  const fps = (objects || []).filter(isBuilding), used = new Set(fps.map(given).filter(Boolean)), out = new Map()
  let n = 1
  for (const f of fps) {
    if (given(f)) { out.set(f.id, given(f)); continue }
    while (used.has(`Building ${n}`)) n++
    used.add(`Building ${n}`); out.set(f.id, `Building ${n}`)
  }
  return out
}
export const buildingName = (objects, id) => buildingNames(objects).get(id) || 'Building'
/** The name a copy of building `src` takes beside the buildings of `objects`. */
export function copyName(objects, src) {
  const used = new Set(buildingNames(objects).values()), own = given(src)
  if (!own || AUTO.test(own)) { let n = 1; while (used.has(`Building ${n}`)) n++; return `Building ${n}` }
  const base = own.replace(/ \(copy(?: [0-9]+)?\)$/, '')
  for (let n = 1; ; n++) { const t = `${base} (copy${n > 1 ? ' ' + n : ''})`; if (!used.has(t)) return t }
}

/* ── what is in one (round 2, item 5) ── */
/** Everything in building `fp` that a select-all takes, the building itself first: what belongs to it, and what stands in it. */
export function inBuilding(objects, layers, fp) {
  const all = new Set(selectAllIds(objects, layers)), fps = new Set(objects.filter(isBuilding).map(o => o.id))
  return objects.filter(o => all.has(o.id) && (o.id === fp.id || (!isBuilding(o) && homeOf(objects, o, fps) === fp.id))).map(o => o.id)
}
function homeOf(objects, o, fps) {
  if (fps.has(o.parentId)) return o.parentId
  const x = o.cx ?? (o.x1 != null ? (o.x1 + o.x2) / 2 : o.x + (o.width || 0) / 2), y = o.cy ?? (o.y1 != null ? (o.y1 + o.y2) / 2 : o.y + (o.height || 0) / 2)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return [...objects].reverse().find(f => fps.has(f.id) && inside(f, x, y))?.id ?? null
}
/* ── its columns (dealer-fixes-a, round 3, item 1) ── */
/** The column grids and single columns of buildings `fpIds` (ids): the building's structure, gone with it — its own (parentId),
 *  or one standing in it with no building of its own. → ids */
export function columnsOfBuildings(objects, fpIds) {
  const want = new Set(fpIds), fps = new Set((objects || []).filter(isBuilding).map(o => o.id))
  return (objects || []).filter(o => o?.type === 'column_grid' && want.has(homeOf(objects, o.single ? { ...o, width: 0, height: 0 } : o, fps))).map(o => o.id)
}
/** Column grids (not single columns) standing in no building — left by a building deleted before its grid went with it.
 *  → ids */
export function orphanGrids(objects) {
  const fps = new Set((objects || []).filter(isBuilding).map(o => o.id))
  return (objects || []).filter(o => o?.type === 'column_grid' && !o.single && !homeOf(objects, o, fps)).map(o => o.id)
}

/** Ctrl+A's next selection: with several buildings, and the whole selection in one of them — that building and all in it; that
 *  already selected, or nothing selected, or one building: the whole layout. → { ids, name (the building's, or null) } */
export function nextSelectAll(st) {
  const all = selectAllIds(st.objects, st.layers), fps = st.objects.filter(isBuilding), sel = st.objects.filter(o => (st.selectedIds || []).includes(o.id))
  if (fps.length < 2 || !sel.length) return { ids: all, name: null }
  const ids = new Set(fps.map(f => f.id)), homes = new Set(sel.map(o => (isBuilding(o) ? o.id : homeOf(st.objects, o, ids))))
  const fp = homes.size === 1 && fps.find(f => homes.has(f.id))
  if (!fp) return { ids: all, name: null }
  const mine = inBuilding(st.objects, st.layers, fp), have = new Set(sel.map(o => o.id))
  if (have.size === mine.length && mine.every(id => have.has(id))) return { ids: all, name: null }
  return { ids: mine, name: buildingName(st.objects, fp.id) }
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
  const names = buildingNames(objects)
  const out = fps.map(fp => ({ id: fp.id, name: names.get(fp.id), fp }))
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
