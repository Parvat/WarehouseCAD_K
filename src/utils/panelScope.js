// panelScope.js — (panels-simple) what the right panel's Summary card counts for the selection now: its title and grey
// subtitle, the racks it counts, the line under the big number, and the problems that are its own. Pure: the layout in,
// the scope out. Every figure is one the app already counts (utils/summary.js — the bay ledger's positions, usable's
// losses); nothing is recounted another way.
//   nothing selected   Layout · "2 buildings" — every rack; one line per building; Racks · bays · levels
//   rack rows          R2–R3 · "2 rows" — those racks
//   one side of a pair Row 3 · "front side" (every bay of one side picked)
//   bays               Bay 29 · "Row 3" / 3 bays · "Row 3" — those bays
//   a lane rack        P1 · "push-back" — "10 lanes × 4 deep × 4 levels"
//   anything else      the building that holds it (door, zone, column, aisle, dimension, text, the building itself)
//   a mix              Selection · "4 items" — its racks
import { scopeFigures, bayFigures, layoutScope, floorArea } from './summary'
import { buildingsOf, buildingName, isBuilding } from './buildings'
import { rackFootprint } from '../generate/columnCheck'
import { rackNumbersNow } from './rackLines'
import { lineNamer } from './lineNames'
import { pickedBays } from '../canvas2/selectionLevel'
import { laneSpec, isLaneEngine } from '../racks/laneEngine'
import { LANE_NAMES } from '../racks/laneEngine'

export const isRackObj = (o) => typeof o?.type === 'string' && o.type.startsWith('rack_')
const n = (v) => (v ?? 0).toLocaleString('en-US')
const plural = (k, w) => `${n(k)} ${w}${k === 1 ? '' : 's'}`

/** The world box of object `o` (its footprint for a rack; a line's two ends; a circle's box). */
export function boxOf(o) {
  if (!o) return null
  if (isRackObj(o)) { const f = rackFootprint(o); return { x: f.x, y: f.y, w: f.w, h: f.h } }
  if (Number.isFinite(o.x1) && Number.isFinite(o.x2)) return { x: Math.min(o.x1, o.x2), y: Math.min(o.y1, o.y2), w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) }
  if (Number.isFinite(o.cx) && Number.isFinite(o.rx)) return { x: o.cx - o.rx, y: o.cy - (o.ry ?? o.rx), w: o.rx * 2, h: (o.ry ?? o.rx) * 2 }
  if (Number.isFinite(o.x) && Number.isFinite(o.y)) return { x: o.x, y: o.y, w: o.width || 0, h: o.height || 0 }
  return null
}
const inPoly = (fp, x, y) => {
  const v = Array.isArray(fp.fpVerts) && fp.fpVerts.length > 2 ? fp.fpVerts : [{ x: fp.x, y: fp.y }, { x: fp.x + fp.width, y: fp.y }, { x: fp.x + fp.width, y: fp.y + fp.height }, { x: fp.x, y: fp.y + fp.height }]
  let on = false
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) if ((v[i].y > y) !== (v[j].y > y) && x < ((v[j].x - v[i].x) * (y - v[i].y)) / (v[j].y - v[i].y) + v[i].x) on = !on
  return on
}
/** The building object `o` stands in (itself for a building; its parent; else the one under its centre), or null. */
export function buildingOf(objects, o) {
  if (!o) return null
  if (isBuilding(o)) return o
  const fps = objects.filter(isBuilding)
  const p = fps.find(f => f.id === o.parentId)
  if (p) return p
  const b = boxOf(o)
  if (!b) return fps.length === 1 ? fps[0] : null
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2
  return [...fps].reverse().find(f => inPoly(f, cx, cy)) || (fps.length === 1 ? fps[0] : null)
}
/** Every object that stands in building `fp` (its own id too). */
export function idsInBuilding(objects, fp) {
  const out = new Set([fp.id])
  for (const o of objects) if (o !== fp && !isBuilding(o) && buildingOf(objects, o)?.id === fp.id) out.add(o.id)
  return out
}
/** A building's racks' run: 'vertical' | 'horizontal' | null (mixed or none). */
export function runOf(objects, fp) {
  let h = 0, v = 0
  for (const o of objects) if (isRackObj(o) && buildingOf(objects, o)?.id === fp.id) { if (rackFootprint(o).rotated) v++; else h++ }
  return h && v ? null : v ? 'vertical' : h ? 'horizontal' : null
}

/** The names of rack lines: "R2–R3" (two in a row), "R2, R5", "R2–R5" (a run of more). */
export function lineNames(objects, T, gridSize, rackIds) {
  let lines = [], name = (no) => 'R' + no
  try { lines = rackNumbersNow(objects, gridSize); name = lineNamer(objects, T, gridSize) } catch { /* plain */ }
  const nos = [...new Set(lines.filter(l => l.ids.some(id => rackIds.has(id))).map(l => l.no))].sort((a, b) => a - b)
  if (!nos.length) return { text: '', count: 0 }
  const run = nos.every((v, i) => i === 0 || v === nos[i - 1] + 1)
  const text = nos.length === 1 ? name(nos[0]) : run ? `${name(nos[0])}–${name(nos[nos.length - 1])}` : nos.map(name).join(', ')
  return { text, count: nos.length, nos }
}

/** "of 580 · 30 lost to columns" — the line under the big number. */
export function lostLine(f) {
  if (!f.lost) return `of ${n(f.positions)} · none lost`
  const reasons = Object.entries(f.lostBy || {}).filter(([, v]) => v > 0)
  const word = { column: 'lost to columns', narrow: 'lost to narrow aisles', zone: 'lost to zones', blocked: 'blocked', other: 'lost' }
  return `of ${n(f.positions)} · ${n(f.lost)} ${reasons.length === 1 ? word[reasons[0][0]] : 'lost'}`
}

/**
 * The Summary card's scope for store state `st` and summary base `D` (summary.js summaryBase).
 * → { kind, title, sub, big (usable positions), line (the grey line), buildings: [{ name, n }] | null, totals: string | null,
 *     ids: Set | null (the objects whose problems count; null: every one), bay: { rackId, b, side, box } | null }
 */
export function panelScope(st, D) {
  const objects = st.objects || [], gs = st.gridSize || 40, T = st.elevations
  const byId = new Map(objects.map(o => [o.id, o]))
  const sel = (st.selectedIds || []).map(id => byId.get(id)).filter(Boolean)
  const bays = pickedBays(st)

  const whole = () => {
    const f = scopeFigures(D, layoutScope(D))
    const list = buildingsOf(objects)
    const blds = list.length ? list.map(b => ({ name: b.name, n: scopeFigures(D, { rackIds: b.rackIds }).usable })) : null
    const lv = f.levels ? (f.levels[0] === f.levels[1] ? String(f.levels[1]) : `${f.levels[0]}–${f.levels[1]}`) : '0'
    const racks = objects.filter(isRackObj).length
    const fps = objects.filter(isBuilding).length
    return { kind: 'layout', title: 'Layout', sub: fps > 1 ? plural(fps, 'building') : fps === 1 ? runOf(objects, objects.find(isBuilding)) || '' : '', big: f.usable, line: lostLine(f), buildings: blds,
      totals: { label: 'Racks · bays · levels', value: `${n(racks)} · ${n(f.bays)} · ${lv}` }, ids: null, bay: null, figures: f }
  }
  const building = (fp, extra = {}) => {
    const ids = idsInBuilding(objects, fp)
    const rackIds = new Set([...ids].filter(id => isRackObj(byId.get(id))))
    const f = scopeFigures(D, { rackIds, area: floorArea(fp) })
    return { kind: 'building', title: buildingName(objects, fp.id), sub: runOf(objects, fp) || '', big: f.usable, line: lostLine(f), buildings: null, totals: null, ids, bay: null, figures: f, buildingId: fp.id, ...extra }
  }

  if (!sel.length) return whole()

  // bays picked: one bay, several bays, or every bay of one side of a pair (its side)
  if (bays.length) {
    const owners = [...new Set(bays.map(e => e.objId))]
    const r = byId.get(owners[0])
    const names = lineNames(objects, T, gs, new Set(owners))
    let positions = 0, lost = 0, lv = [], per = []
    for (const e of bays) { const q = bayFigures(D, e.objId, e.bayIdx, e.side); positions += q.positions; lost += q.lost; if (q.levels) { lv.push(q.levels[0], q.levels[1]); if (q.sides) per.push(q.positions / (q.levels[1] * q.sides)) } }
    const levels = lv.length ? Math.max(...lv) : 0
    const perLevel = per.length && per.every(v => v === per[0]) ? per[0] : null
    const sideOnly = owners.length === 1 && r?.type === 'rack_double_row' && bays.every(e => e.side === bays[0].side) && bays[0].side != null && bays.length === (r.beams || []).length
    const usable = Math.max(0, positions - lost)
    const line = Number.isFinite(perLevel) && levels ? `${n(perLevel)} per level × ${plural(levels, 'level')}` : `of ${n(positions)}`
    const ids = new Set(owners)
    const box = bays.length === 1 && r ? bayBox(r, bays[0].bayIdx, gs) : null
    if (sideOnly) {
      const side = bays[0].side, rowName = sideName(objects, T, gs, r, side)
      const f = { positions, lost }
      return { kind: 'side', title: rowName, sub: side === 0 ? 'front side' : 'back side', big: usable, line: lostLine({ ...f, lostBy: { column: lost } }), ids, bay: null, figures: f, side, rackId: r.id }
    }
    if (bays.length === 1) return { kind: 'bay', title: `Bay ${bays[0].bayIdx + 1}`, sub: rowWord(names.text), big: usable, line, ids, bay: { rackId: r?.id, b: bays[0].bayIdx, side: bays[0].side, box }, figures: { positions, lost } }
    return { kind: 'bays', title: plural(bays.length, 'bay'), sub: owners.length === 1 ? rowWord(names.text) : plural(names.count, 'row'), big: usable, line, ids, bay: null, figures: { positions, lost } }
  }

  const racks = sel.filter(isRackObj)
  if (racks.length === sel.length) {
    const rackIds = new Set(racks.map(o => o.id))
    const f = scopeFigures(D, { rackIds })
    if (racks.length === 1 && isLaneEngine(racks[0])) {
      const o = racks[0], s = laneSpec(o, gs), names = lineNames(objects, T, gs, rackIds)
      return { kind: 'lane', title: names.text || 'Rack', sub: (LANE_NAMES[o.type] || '').toLowerCase(), big: f.usable, line: `${plural(s.lanes, 'lane')} × ${s.deep} deep × ${plural(s.levels, 'level')}`, ids: rackIds, bay: null, figures: f }
    }
    const names = lineNames(objects, T, gs, rackIds)
    return { kind: 'rows', title: names.text || plural(racks.length, 'rack'), sub: names.count ? plural(names.count, 'row') : '', big: f.usable, line: lostLine(f), ids: rackIds, bay: null, figures: f }
  }
  // one kind that is not racks, or one object: the building that holds it
  const kinds = new Set(sel.map(o => (isRackObj(o) ? 'rack' : o.type)))
  if (sel.length === 1 || (kinds.size === 1 && !kinds.has('rack'))) {
    const fp = buildingOf(objects, sel[0])
    if (fp) return building(fp, { of: sel[0].id })
    return whole()
  }
  // a mix: its racks
  const rackIds = new Set(racks.map(o => o.id))
  const f = scopeFigures(D, { rackIds })
  return { kind: 'mixed', title: 'Selection', sub: plural(sel.length, 'item'), big: f.usable, line: lostLine(f), ids: new Set(sel.map(o => o.id)), bay: null, figures: f }
}
const rowWord = (t) => (t ? t.replace(/^R(\d+)$/, 'Row $1') : '')
function sideName(objects, T, gs, r, side) {
  let lines = [], name = (no) => 'R' + no
  try { lines = rackNumbersNow(objects, gs); name = lineNamer(objects, T, gs) } catch { /* plain */ }
  const mine = lines.filter(l => l.ids.includes(r.id)).sort((a, b) => a.no - b.no)
  const l = mine[side === 1 ? mine.length - 1 : 0]
  return l ? rowWord(name(l.no)) : 'Row'
}
/** Bay `b`'s world box on rack `r` (its run across the rack's depth). */
export function bayBox(r, b, gs = 40) {
  const f = rackFootprint(r), up = ((r.uprightWidth || 3) / 12) * gs
  const beams = r.beams || []
  let at = up
  for (let i = 0; i < b; i++) at += (beams[i] / 12) * gs + up
  const len = ((beams[b] || 0) / 12) * gs
  return f.rotated ? { x: f.x, y: f.y + at, w: f.w, h: len } : { x: f.x + at, y: f.y, w: len, h: f.h }
}
const overlap = (a, b) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** The problems of check result `res` (shownCheck's) that are scope `sc`'s own → { errors, warnings, notes } (lists). */
export function scopeProblems(res, sc) {
  if (!res) return { errors: [], warnings: [], notes: [] }
  const mine = (it) => {
    if (!sc || !sc.ids) return true
    const ids = it.ids || []
    if (!ids.some(id => sc.ids.has(id))) return false
    if (sc.bay?.box && it.box) return overlap(sc.bay.box, it.box)
    return true
  }
  return { errors: res.errors.filter(mine), warnings: res.warnings.filter(mine), notes: (res.reminders || []).filter(it => !sc?.ids || (it.ids || []).some(id => sc.ids.has(id))) }
}
