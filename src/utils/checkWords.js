// checkWords.js — (bom-setups B2) the words and the one-move fixes of Check layout's rack items: every rack warning and
// error says WHAT is wrong, WHERE (the rack as the plan names it — R3, R3–R4, D1, M1; a column by its grid bubbles — C4)
// and the FIX, with the actual distances. Where the fix is a single move (a rack moved by the stated distance, a drive-in's
// entry flipped) the item carries it as `fixAction`, and Check's Fix button does exactly that, one undo.
//
// Lengths read as everywhere in the app (utils/copyChange.js fmtLen — 9' 2", or metric); a short width rounded DOWN, a
// needed one as it is, a move rounded UP to the inch so it always clears. Pure.
import { rackNumbersNow } from './rackLines'
import { lineNamer } from './lineNames'
import { rackFootprint } from '../generate/columnCheck'
import { layoutColumns } from '../generate/usableCapacity'
import { gridLines, lineName } from './columnGrid'
import { innerOutline, boxOnFloor } from './floorGeom'
import { rowsOf, rowOfRack } from './rowGroup'
import { doorNumbers } from './doorWall'
import { doorClearRects } from './doorClear'

const isRack = (o) => typeof o?.type === 'string' && o.type.startsWith('rack_') && o.width > 0 && o.height > 0
const isZone = (o) => typeof o?.type === 'string' && o.type.startsWith('zone_') && o.width > 0 && o.height > 0
const isFp = (o) => typeof o?.type === 'string' && o.type.startsWith('fp_')
const MEZZ = 'rack_mezzanine'
const overlaps = (a, b, e = 0.01) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > e && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > e

/** A move as a word: 'down' | 'up' | 'left' | 'right' (the larger component). */
export const dirWord = (dx, dy) => (Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : (dy >= 0 ? 'down' : 'up'))
/** `px` world px rounded UP to the inch (a move that always clears). */
export const upInch = (px, gridSize = 40) => (Math.ceil((px / gridSize) * 12 - 1e-6) / 12) * gridSize

/** The layout's names: { rack(id) → 'R3' | 'R3–R4' (a pair: both its lines) | 'D1'; face(id, wx, wy) → the one line
 *  of rack `id` nearest world point (wx, wy) — a pair's side facing an aisle; column(rect) → 'C4' (its grid's bubbles:
 *  A, B … across, 1, 2 … down); door(id) → '3' (its number) }. */
export function checkNames(objects, T = null, gridSize = 40) {
  let lines = [], name = (no) => 'R' + no
  try { lines = rackNumbersNow(objects, gridSize); name = lineNamer(objects, T, gridSize) } catch { /* no numbering: plain */ }
  const of = new Map()
  for (const l of lines) for (const id of l.ids) { if (!of.has(id)) of.set(id, []); of.get(id).push(l) }
  const join = (nos) => {
    const s = [...new Set(nos)].sort((a, b) => a - b)
    if (s.length === 2 && s[1] === s[0] + 1) return `${name(s[0])}–${name(s[1])}`
    return s.map(name).join(', ')
  }
  const racks = objects.filter(isRack)
  const fallback = (id) => { const o = racks.find(r => r.id === id); const same = racks.filter(r => o && r.type === o.type); return `Rack ${same.indexOf(o) + 1}` }
  const grids = objects.filter(o => o.type === 'column_grid' && !o.single).map(g => ({ g, ...gridLines(g) }))
  let doors = null
  return {
    rack: (id) => (of.get(id)?.length ? join(of.get(id).map(l => l.no)) : fallback(id)),
    face: (id, wx, wy) => {
      const ls = of.get(id) || []
      if (!ls.length) return fallback(id)
      if (ls.length === 1) return name(ls[0].no)
      const d = (l) => Math.abs((l.vert ? wx : wy) - (l.s0 + l.s1) / 2)   // this side's own band (a pair's two halves)
      return name(ls.slice().sort((a, b) => d(a) - d(b))[0].no)
    },
    column: (c) => {
      const cx = c.x + c.w / 2, cy = c.y + c.h / 2
      let best = null
      for (const { xs, ys } of grids) {
        if (!xs.length || !ys.length) continue
        const ix = xs.reduce((k, v, i) => (Math.abs(v - cx) < Math.abs(xs[k] - cx) ? i : k), 0)
        const iy = ys.reduce((k, v, i) => (Math.abs(v - cy) < Math.abs(ys[k] - cy) ? i : k), 0)
        const d = Math.abs(xs[ix] - cx) + Math.abs(ys[iy] - cy)
        if (!best || d < best.d) best = { d, text: lineName(ix, 'x') + lineName(iy, 'y') }
      }
      return best ? best.text : 'a column'
    },
    door: (id) => { if (!doors) { try { doors = doorNumbers(objects, gridSize) } catch { doors = new Map() } } return doors.get(id) || '' },
  }
}

/** Rack names in plan order: 'R2–R3, R4–R5, R10' (by their first number). */
export const tagOrder = (tags) => [...new Set(tags)].sort((a, b) => { const n = (t) => Number((t.match(/d+/) || [0])[0]); return (a.replace(/d.*/, '').localeCompare(b.replace(/d.*/, ''))) || n(a) - n(b) })
/** Every rack that moves with rack `id`: its whole row (each piece of its rack line — utils/rowGroup.js), else itself. */
export function rowIds(objects, id, gridSize = 40) {
  try { const rows = rowsOf(objects, gridSize), k = rowOfRack(rows, id); if (k) return rows.get(k).ids.slice() } catch { /* itself */ }
  return [id]
}

/** Do racks `ids` fit moved by (dx, dy)? On their building's floor, on no rack (a mezzanine — a platform — never counts),
 *  zone or door clear space they don't move with, and onto no column they did not already stand over (a column in a beam
 *  rack's flue is how racks are laid — only a NEW one counts). `ignore`: ids not counted as obstacles. */
export function moveFits(objects, ids, dx, dy, gridSize = 40, ignore = []) {
  const moving = new Set(ids), skip = new Set([...ids, ...ignore])
  const list = objects.filter(o => moving.has(o.id))
  if (!list.length) return false
  const obstacles = [
    ...objects.filter(o => isRack(o) && o.type !== MEZZ && !skip.has(o.id)).map(o => { const f = rackFootprint(o); return { x: f.x, y: f.y, w: f.w, h: f.h } }),
    ...objects.filter(o => isZone(o) && !skip.has(o.id)).map(o => ({ x: o.x, y: o.y, w: o.width, h: o.height })),
    ...doorClearRects(objects, gridSize).filter(d => !skip.has(d.doorId)).map(d => ({ x: d.x, y: d.y, w: d.w, h: d.h })),
  ]
  const cols = layoutColumns(objects, gridSize).map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h }))
  const floors = new Map(objects.filter(isFp).map(f => [f.id, f]))
  for (const o of list) {
    const f = rackFootprint(o), was = { x: f.x, y: f.y, w: f.w, h: f.h }, b = { x: f.x + dx, y: f.y + dy, w: f.w, h: f.h }
    if (o.type !== MEZZ && obstacles.some(q => overlaps(b, q))) return false
    if (o.type !== MEZZ && cols.some(q => overlaps(b, q) && !overlaps(was, q))) return false
    const fp = floors.get(o.parentId) || (floors.size === 1 ? [...floors.values()][0] : null)
    if (fp) { let poly = null; try { poly = innerOutline(fp, gridSize) } catch { /* none */ } if (poly && !boxOnFloor(poly, { x: b.x + 0.5, y: b.y + 0.5, w: b.w - 1, h: b.h - 1 })) return false }
  }
  return true
}

/** The first of moves `cands` ([{ dx, dy }]) racks `ids` fit at, or null. */
export const firstFit = (objects, ids, cands, gridSize = 40, ignore = []) => cands.find(c => moveFits(objects, ids, c.dx, c.dy, gridSize, ignore)) || null

/** A Fix action, done: { type: 'move', ids, dx, dy } — the store's moveObjects (one undo); { type: 'flip', id } — the rack
 *  turned half round about its centre (one undo). → true when done. */
export function doFix(store, action) {
  const st = store.getState()
  if (!action) return false
  if (action.type === 'move') { st.moveObjects(action.ids, action.dx, action.dy); return true }
  // (pb-round4 1) a rack's fields changed (a push-back's level raised to the next hole that fits): one undo
  if (action.type === 'patch') { if (!st.objects.some(q => q.id === action.id)) return false; st.commitObjectUpdate(action.id, action.patch); return true }
  if (action.type === 'flip') {
    const o = st.objects.find(q => q.id === action.id)
    if (!o) return false
    st.commitObjectUpdate(o.id, { rotation: (((o.rotation || 0) + 180) % 360 + 360) % 360 })
    return true
  }
  return false
}

/** (bom-setups B2) A door's clear space `c` and a rack's footprint `f` in it: the side of `c` its door `d` is on — the
 *  way into the floor `dir` ([ux, uy]), the needed clear `need` (the space's depth that way), the clear the rack leaves
 *  `clear`, and `from` (the door's edge, at the middle of the rack's span over it) → { dir, need, clear, from }. */
export function doorClearSide(c, d, f) {
  const dc = d ? { x: d.x + (d.width || 0) / 2, y: d.y + (d.height || 0) / 2 } : { x: c.x + c.w / 2, y: c.y + c.h / 2 }
  const sides = [['top', Math.abs(dc.y - c.y)], ['bottom', Math.abs(dc.y - (c.y + c.h))], ['left', Math.abs(dc.x - c.x)], ['right', Math.abs(dc.x - (c.x + c.w))]].sort((p, q) => p[1] - q[1])
  const at = sides[0][0], inY = at === 'top' || at === 'bottom', into = at === 'top' || at === 'left' ? 1 : -1
  const need = inY ? c.h : c.w
  const clear = Math.max(0, at === 'top' ? f.y - c.y : at === 'bottom' ? c.y + c.h - (f.y + f.h) : at === 'left' ? f.x - c.x : c.x + c.w - (f.x + f.w))
  const s0 = inY ? Math.max(f.x, c.x) : Math.max(f.y, c.y), s1 = inY ? Math.min(f.x + f.w, c.x + c.w) : Math.min(f.y + f.h, c.y + c.h), sm = (s0 + s1) / 2
  const edge = at === 'top' ? c.y : at === 'bottom' ? c.y + c.h : at === 'left' ? c.x : c.x + c.w
  return { dir: inY ? [0, into] : [into, 0], need, clear, from: inY ? { x: sm, y: edge } : { x: edge, y: sm } }
}
