// gridJoin.js — every column is part of its building's grid (dealer-fixes-a, round 4, item B).
//
// A column placed by hand (the Column tool, its Row, a paste, Repeat, a column dragged on its own) joins the grid of the building
// it stands in: on each axis it takes the gridline it lines up with (within the snap), else it starts a new gridline there — the
// lines are lettered and numbered in order of position (utils/columnGrid.js lineName), so a new one takes its place in the order
// and gets its bubble and its dimension, and the other intersections on a new line are not columns (`removedCols`). A building
// with no grid gets one, of this one column. A column deleted is taken off its intersection; the last column of a line takes the
// line with it — its bubble and its dimension — and the lines are lettered again in order. Single columns saved before (`single`)
// join on load by the same rule. Pure: grids in, patches out.

import { gridLines } from './columnGrid'
import { expandColumnGrid } from '../generate/columnCheck'
import { columnsOfBuildings } from './buildings'
import { buildingUnder } from './columnTool'
import { layerForType } from './layers'

const key = (i, j) => i + ',' + j
const parse = (k) => k.split(',').map(Number)

/** The grid fields of lines `xs`, `ys` with the intersections `gone` not columns. */
function fieldsOf(g, xs, ys, gone, gs) {
  const w = g.columnW || gs, h = g.columnH || gs
  const spacingX = xs.slice(1).map((v, i) => v - xs[i]), spacingY = ys.slice(1).map((v, i) => v - ys[i])
  return { x: xs[0], y: ys[0], spacingX, spacingY, width: spacingX.reduce((t, s) => t + s, 0) + w, height: spacingY.reduce((t, s) => t + s, 0) + h, removedCols: [...gone].sort() }
}

/** Where each line's columns stand drawn (a line on a wall: its columns moved in off the wall) → { xs: [[x …] per line], ys }. */
function drawnAt(g, objects, gs) {
  const all = expandColumnGrid({ ...g, removedCols: [] }, gs, objects, true), L = gridLines(g)
  const xs = L.xs.map(v => new Set([v])), ys = L.ys.map(v => new Set([v]))
  for (const c of all) { const [i, j] = parse(c.key); xs[i]?.add(c.x + c.w / 2); ys[j]?.add(c.y + c.h / 2) }
  return { xs: xs.map(s => [...s]), ys: ys.map(s => [...s]) }
}

/** Grid `g` with a column at (x, y): on each axis the line within `tol` (world px) of it — its line, or where its columns are
 *  drawn — else a new line at it. → { patch, i, j } (the column's line numbers after). */
export function addColumnAt(g, objects, x, y, { tol = 0.5, gridSize = 40 } = {}) {
  const L = gridLines(g), at = drawnAt(g, objects, gridSize), gone = new Set(g.removedCols || [])
  const find = (cands, v) => { let best = -1, d = Infinity; cands.forEach((list, i) => { for (const q of list) if (Math.abs(q - v) <= tol && Math.abs(q - v) < d) { d = Math.abs(q - v); best = i } }); return best }
  let xs = [...L.xs], ys = [...L.ys], i = find(at.xs, x), j = find(at.ys, y)
  // a new line on whole inches
  const inch = gridSize / 12
  x = Math.round(x / inch) * inch; y = Math.round(y / inch) * inch
  // a new vertical line: put in its place; the lines past it renumbered; on it, only this column
  if (i < 0) {
    i = xs.filter(v => v < x).length
    xs.splice(i, 0, x)
    const next = new Set(); for (const k of gone) { const [a, b] = parse(k); next.add(key(a >= i ? a + 1 : a, b)) }
    gone.clear(); for (const k of next) gone.add(k)
    ys.forEach((_, b) => gone.add(key(i, b)))
  }
  if (j < 0) {
    j = ys.filter(v => v < y).length
    ys.splice(j, 0, y)
    const next = new Set(); for (const k of gone) { const [a, b] = parse(k); next.add(key(a, b >= j ? b + 1 : b)) }
    gone.clear(); for (const k of next) gone.add(k)
    xs.forEach((_, a) => gone.add(key(a, j)))
  }
  gone.delete(key(i, j))
  return { patch: fieldsOf(g, xs, ys, gone, gridSize), i, j }
}

/** Grid `g` without its columns `keys` ('i,j'): a line none of whose columns is left goes, the lines lettered again in order.
 *  → the patch, or null when no column is left (the grid goes). */
export function removeColumns(g, objects, keys, gridSize = 40) {
  const L = gridLines(g), gone = new Set([...(g.removedCols || []), ...keys])
  const shown = new Set(expandColumnGrid({ ...g, removedCols: [...gone] }, gridSize, objects, true).map(c => c.key))
  if (!shown.size) return null
  const keepX = L.xs.map((_, i) => L.ys.some((_, j) => shown.has(key(i, j)))), keepY = L.ys.map((_, j) => L.xs.some((_, i) => shown.has(key(i, j))))
  const mapX = [], mapY = []; let n = 0; keepX.forEach((k, i) => { mapX[i] = k ? n++ : -1 }); n = 0; keepY.forEach((k, j) => { mapY[j] = k ? n++ : -1 })
  const next = new Set()
  for (const k of gone) { const [a, b] = parse(k); if (mapX[a] >= 0 && mapY[b] >= 0) next.add(key(mapX[a], mapY[b])) }
  return fieldsOf(g, L.xs.filter((_, i) => keepX[i]), L.ys.filter((_, j) => keepY[j]), next, gridSize)
}

/** The grid of building `fp` among `objects` (its own, or one standing in it), or null. */
export const gridOfBuilding = (objects, fp) => {
  const ids = new Set(columnsOfBuildings(objects, [fp.id]))
  return objects.find(o => ids.has(o.id) && o.type === 'column_grid' && !o.single) || null
}
/** A new grid for building `fp`: one column at (x, y), `w` × `h` world px, the look of `look`. */
function newGrid(fp, x, y, w, h, gridSize, look = {}) {
  return {
    id: 'grid-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: 'column_grid', label: 'Column Grid', x, y, spacingX: [], spacingY: [], columnW: w, columnH: h,
    colSizeIn: Math.round((w / gridSize) * 12), width: w, height: h, showGrid: true, wallAttached: false, fill: look.fill || '#6366f122', stroke: look.stroke || '#6366f1',
    strokeWidth: 1.5, opacity: 1, rotation: 0, noFill: false, layerId: layerForType('column_grid'), parentId: fp.id,
  }
}

/** `objects` with every single column standing in a building joined to that building's grid (`tol`: the snap, world px). A
 *  single column in no building stays one. → { objects, joined: [{ gridId, i, j }] (each one's place, in order) } */
export function absorbSingles(objects, { tol = 0.5, gridSize = 40, ids = null } = {}) {
  let out = objects
  const joined = []
  for (const s of objects.filter(o => o?.type === 'column_grid' && o.single && (!ids || ids.has(o.id)))) {
    const fp = buildingUnder(out, s.x, s.y)
    if (!fp) continue
    let g = gridOfBuilding(out, fp)
    if (!g) {
      g = newGrid(fp, s.x, s.y, s.columnW || gridSize, s.columnH || gridSize, gridSize, s)
      out = out.filter(o => o.id !== s.id).concat(g)
      joined.push({ gridId: g.id, i: 0, j: 0 })
      continue
    }
    const r = addColumnAt(g, out, s.x, s.y, { tol, gridSize })
    // the indices of the columns joined before: a line put in before them shifts them
    for (const p of joined) if (p.gridId === g.id) {
      const L0 = gridLines(g), L1 = gridLines({ ...g, ...r.patch })
      p.i = L1.xs.findIndex(v => Math.abs(v - L0.xs[p.i]) < 1e-6); p.j = L1.ys.findIndex(v => Math.abs(v - L0.ys[p.j]) < 1e-6)
    }
    const g2 = { ...g, ...r.patch }
    out = out.filter(o => o.id !== s.id).map(o => (o.id === g.id ? g2 : o))
    joined.push({ gridId: g.id, i: r.i, j: r.j })
  }
  return { objects: out, joined }
}
