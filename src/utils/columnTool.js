// columnTool.js — the Column tool (dealer-fixes-a, round 3, item 2): Single | Row, and the guides a column shows while it follows
// the mouse.
//
//   Single — one column follows the mouse (snapped onto gridlines, other columns' lines and walls — utils/oneColumn.js), a click
//            places it.
//   Row    — like Door row: the first click puts the row's first column (snapped as one); then the whole row follows the mouse
//            from it, along the direction of the mouse (across or down), at Spacing (centre to centre), either Count columns or
//            as many as fit to the wall ahead (Fill to wall). The second click places them all — one undo. Each is a single
//            column of its own (moved or deleted on its own).
//   One use, then Select; a double-click on the tool keeps it on (FloatingToolbar keepItem); Esc cancels.
//
// The guides (columnGuides): a dashed line through the gridlines and the other columns it lines up with, and live distances
// — to the nearest wall and the nearest column, across and down — at the chips' style (CopyChange.jsx Distance). The wall is
// measured from its line, as the grid's dimension chain is (render/columnAnnot.js), so a number reads the same before and
// after the click; a column centre to centre, as a grid's bays are.

import { create } from 'zustand'
import { nanoid } from 'nanoid'
import { oneColumnBox, isOneColumn } from './oneColumn'
import { layoutColumns } from '../generate/usableCapacity'
import { gridLines, inOutline } from './columnGrid'
import { buildingOutline, innerOutline } from './floorGeom'

const KEY = 'trace.columnTool.v1'
const read = () => { try { return { mode: 'single', spacingFt: 25, count: 4, fill: false, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return { mode: 'single', spacingFt: 25, count: 4, fill: false } } }
/** The tool's settings, the browser's (kept until changed): { mode: 'single' | 'row', spacingFt, count, fill }. */
export const useColumnTool = create(() => read())
export function setColumnTool(patch) {
  useColumnTool.setState(patch)
  const { mode, spacingFt, count, fill } = useColumnTool.getState()
  try { localStorage.setItem(KEY, JSON.stringify({ mode, spacingFt, count, fill })) } catch { /* a private window */ }
}

const FP = /^fp_/
const inPoly = (P, x, y) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < ((P[j].x - P[i].x) * (y - P[i].y)) / (P[j].y - P[i].y) + P[i].x) on = !on; return on }
/** The building (x, y) stands in, or null. */
export const buildingUnder = (objects, x, y) => [...(objects || [])].reverse().find(f => FP.test(f.type || '') && inOutline(buildingOutline(f), x, y, 1)) || null   // (on a wall line: in it)

/** How far from (x, y) the wall straight ahead is, along `axis` ('x' | 'y') in direction `sign` (±1): its edges in outline `P`
 *  → px, or null (none). */
export function wallAhead(P, x, y, axis, sign) {
  let best = null
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length]
    if (axis === 'x' ? Math.abs(a.x - b.x) > 0.5 : Math.abs(a.y - b.y) > 0.5) continue                 // a wall across the way
    const [lo, hi] = axis === 'x' ? [Math.min(a.y, b.y), Math.max(a.y, b.y)] : [Math.min(a.x, b.x), Math.max(a.x, b.x)]
    const across = axis === 'x' ? y : x
    if (across < lo - 0.5 || across > hi + 0.5) continue
    const d = ((axis === 'x' ? a.x : a.y) - (axis === 'x' ? x : y)) * sign
    if (d > 0.5 && (best == null || d < best)) best = d
  }
  return best
}

/** The row's column centres from `start`, along `axis` in direction `sign`, `spacing` px apart: `count` of them, or (`fill`) as
 *  many as fit before the wall ahead (each column's face inside its inner face; the first always). → [{ x, y }] */
export function rowCentres(objects, start, axis, sign, { spacing, count = 1, fill = false, w = 40, h = 40, gridSize = 40 }) {
  let n = Math.max(1, Math.floor(count) || 1)
  if (fill && spacing > 0) {
    const fp = buildingUnder(objects, start.x, start.y), reach = fp ? wallAhead(innerOutline(fp, gridSize), start.x, start.y, axis, sign) : null
    n = reach == null ? 1 : Math.max(1, Math.floor((reach - (axis === 'x' ? w : h) / 2 + 0.5) / spacing) + 1)
  }
  n = Math.min(n, 500)
  return Array.from({ length: n }, (_, k) => (axis === 'x' ? { x: start.x + sign * k * spacing, y: start.y } : { x: start.x, y: start.y + sign * k * spacing }))
}

/** The placement options for the Column tool (utils/placement.js startPlacement): it composes what follows the mouse (one
 *  column, or the row once its first click is in) and takes the Row's first click. */
export function columnToolOpts() {
  const ids = []
  return {
    columnTool: true,
    compose(a, world, st, base) {
      const t = useColumnTool.getState()
      if (t.mode !== 'row' || !a.rowStart) return { items: [a.base] }
      const gs = st.gridSize || 40, s = a.rowStart, dx = world.x - s.x, dy = world.y - s.y
      const axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y', sign = (axis === 'x' ? dx : dy) < 0 ? -1 : 1
      const c = rowCentres(st.objects, s, axis, sign, { spacing: (t.spacingFt || 0) * gs, count: t.count, fill: t.fill, w: a.base.columnW, h: a.base.columnH, gridSize: gs })
      while (ids.length < c.length) ids.push(nanoid())
      // a column past the wall (a Count longer than the room ahead): shown red, the click refused
      const fp = buildingUnder(st.objects, s.x, s.y), out = fp ? c.filter(p => !inPoly(buildingOutline(fp), p.x, p.y)).length : 0
      return { items: c.map((p, k) => ({ ...base, id: k ? ids[k] : a.base.id, x: p.x, y: p.y })), fixed: true, row: { axis, sign, n: c.length, out }, blocked: out ? `${out === 1 ? 'a column' : out + ' columns'} past the wall` : null }
    },
    /** The Row's first click: the row starts there (nothing placed yet). → true when the click was taken. */
    click(a) {
      if (useColumnTool.getState().mode !== 'row' || a.rowStart) return false
      return { rowStart: { x: a.base.x + a.dx, y: a.base.y + a.dy } }
    },
  }
}

/** Is a placed column (its centre) in building `fp`? */
export const inBuildingAt = (fp, x, y) => !!fp && inPoly(buildingOutline(fp), x, y)

/** The guides of a column centred at `c` ({ x, y, w, h }) among `objects` (ids in `skip` left out): { lines: [{ axis, val, from,
 *  to }] (a vertical line at x = val for axis 'x'), dims: [{ kind: 'wall' | 'column', axis, a, b, at }] (as CopyChange's
 *  Distance draws them) }. */
export function columnGuides(objects, c, { skip = new Set(), gridSize = 40, zoom = 1 } = {}) {
  const others = (objects || []).filter(o => !skip.has(o.id))
  const cols = layoutColumns(others, gridSize).map(r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 }))
  const lines = [], dims = [], E = 0.5
  for (const axis of ['x', 'y']) {
    const v = c[axis], o = axis === 'x' ? 'y' : 'x'
    // the gridlines and the columns it lines up with: one line through all of them and it
    const on = cols.filter(q => Math.abs(q[axis] - v) < E).map(q => q[o])
    for (const g of others) {
      if (g.type !== 'column_grid' || g.single || g.showGrid === false) continue
      const L = gridLines(g)
      if ((axis === 'x' ? L.xs : L.ys).some(q => Math.abs(q - v) < E)) { const span = axis === 'x' ? L.ys : L.xs; on.push(span[0], span[span.length - 1]) }
    }
    if (on.length) lines.push({ axis, val: v, from: Math.min(c[o], ...on), to: Math.max(c[o], ...on) })
  }
  // the distances: the nearest wall (its line, as the chain) and the nearest column, across and down
  const fp = buildingUnder(others, c.x, c.y), P = fp ? buildingOutline(fp) : null
  for (const axis of ['x', 'y']) {
    // the wall's and the column's lines either side of the column, their chips clear of each other (a chip is wide across a
    // vertical line, low across a horizontal one)
    const o = axis === 'x' ? 'y' : 'x', off = (axis === 'x' ? 14 : 36) / (zoom || 1)
    if (P) {
      const l = wallAhead(P, c.x, c.y, axis, -1), r = wallAhead(P, c.x, c.y, axis, 1)
      const pick = l == null ? (r == null ? null : 1) : r == null ? -1 : l <= r ? -1 : 1
      if (pick) dims.push({ kind: 'wall', axis, a: c[axis], b: c[axis] + pick * (pick < 0 ? l : r), at: c[o] + off })
    }
    const near = cols.filter(q => Math.abs(q[axis] - c[axis]) > E && Math.abs(q[o] - c[o]) <= Math.abs(q[axis] - c[axis])).sort((p, q) => Math.abs(p[axis] - c[axis]) - Math.abs(q[axis] - c[axis]))[0]
    if (near) dims.push({ kind: 'column', axis, a: c[axis], b: near[axis], at: c[o] - off })
  }
  return { lines, dims }
}

/** The column(s) a placement or a drag shows guides for → [{ x, y, w, h, id }]: a placement of single columns (the Column
 *  tool, a paste); a drag of one single column (`drag`: { ids, dx, dy }). */
export function guidedColumns(active, objects, drag) {
  if (active && active.items?.length && active.items.every(isOneColumn)) return active.items.map(o => ({ id: o.id, x: o.x + active.dx, y: o.y + active.dy, w: o.columnW || 40, h: o.columnH || 40 }))
  if (drag && drag.ids && drag.ids.size === 1) {
    const o = (objects || []).find(q => drag.ids.has(q.id))
    if (isOneColumn(o)) { const b = oneColumnBox(o); return [{ id: o.id, x: b.x + b.width / 2 + (drag.dx || 0), y: b.y + b.height / 2 + (drag.dy || 0), w: b.width, h: b.height }] }
  }
  return []
}
