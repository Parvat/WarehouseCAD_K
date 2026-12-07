// columnRepeat.js — Repeat (dealer-fixes-a, round 4, item E; design/columns.png panel 3): with a column, a row or a line picked,
// the bar's Repeat — a direction (↓ ↑ ← →), Spacing (the grid's spacing that way from the selection, else 25 ft) and Count (1).
// Faint copies show where they will land, with one spacing dimension, while the values are edited (ColumnTool.jsx); Enter or Done
// places them — one undo — and they join the grid (utils/gridJoin.js); Esc cancels. A copy that would land outside the building:
// the copies are refused, shown red with the reason. Each copy stands at the picked column's gridlines moved by the spacing, so a
// column on a wall line repeats from the line, not from where it is drawn.

import { create } from 'zustand'
import { gridLines } from './columnGrid'
import { buildingUnder } from './columnTool'
import { oneColumn } from './oneColumn'
import { absorbSingles } from './gridJoin'
import { pickedColumns, pickJoined } from '../canvas2/columnPick'
import { notify } from './notice'

export const DIRS = { down: { axis: 'y', sign: 1, label: '↓', name: 'Down' }, up: { axis: 'y', sign: -1, label: '↑', name: 'Up' }, left: { axis: 'x', sign: -1, label: '←', name: 'Left' }, right: { axis: 'x', sign: 1, label: '→', name: 'Right' } }

/** { on, dir, spacingFt (null: the grid's own that way), count } */
export const useColumnRepeat = create(() => ({ on: false, dir: 'down', spacingFt: null, count: 1 }))
export const openRepeat = () => useColumnRepeat.setState({ on: true, spacingFt: null, count: 1 })
export const closeRepeat = () => { if (useColumnRepeat.getState().on) useColumnRepeat.setState({ on: false }); return true }

/** The picked columns as their gridlines: [{ gridId, i, j, x, y (the lines' world px), w, h }]. */
function pickedLines(st) {
  const cols = pickedColumns(st), g = cols.length && st.objects.find(o => o.id === cols[0].gridId)
  if (!g) return { g: null, list: [] }
  const L = gridLines(g)
  return { g, list: cols.filter(c => c.key).map(c => { const [i, j] = c.key.split(',').map(Number); return { gridId: g.id, i, j, x: L.xs[i], y: L.ys[j], w: c.w, h: c.h } }) }
}

/** The spacing (world px) Repeat starts from going `dir` from the picked columns: the gap to the next line that way, else the
 *  gap the other way, else 25 ft. */
export function gridSpacing(st, dir) {
  const { g, list } = pickedLines(st), gs = st.gridSize || 40, d = DIRS[dir]
  if (!g || !list.length) return 25 * gs
  const ls = d.axis === 'x' ? gridLines(g).xs : gridLines(g).ys, k = d.axis === 'x' ? list[0].i : list[0].j
  const ahead = ls[k + d.sign], back = ls[k - d.sign]
  if (ahead != null) return Math.abs(ahead - ls[k])
  if (back != null) return Math.abs(ls[k] - back)
  return 25 * gs
}

/** Where the copies land now: { from: [{ x, y, w, h }] (the picked, at their lines), copies: [{ x, y, w, h, out }], spacing,
 *  axis, sign, out (how many land outside the building) } — or null (nothing picked, Repeat off). */
export function repeatPlan(st, rep = useColumnRepeat.getState()) {
  if (!rep.on) return null
  const { g, list } = pickedLines(st), gs = st.gridSize || 40
  if (!g || !list.length) return null
  const d = DIRS[rep.dir] || DIRS.down, sp = rep.spacingFt > 0 ? rep.spacingFt * gs : gridSpacing(st, rep.dir), n = Math.max(1, Math.min(200, Math.floor(rep.count) || 1))
  const fp = buildingUnder(st.objects, list[0].x, list[0].y) || buildingUnder(st.objects, list[0].x + list[0].w / 2, list[0].y + list[0].h / 2)
  const copies = []
  for (const c of list) for (let k = 1; k <= n; k++) {
    const x = c.x + (d.axis === 'x' ? d.sign * k * sp : 0), y = c.y + (d.axis === 'y' ? d.sign * k * sp : 0)
    copies.push({ x, y, w: c.w, h: c.h, out: !fp || buildingUnder(st.objects, x, y)?.id !== fp.id })
  }
  return { gridId: g.id, from: list, copies, spacing: sp, axis: d.axis, sign: d.sign, out: copies.filter(c => c.out).length }
}

/** Place the copies — one undo — and pick them; refused (a notice) when one would land outside the building. → true when placed. */
export function applyRepeat(store) {
  const st = store.getState(), plan = repeatPlan(st)
  if (!plan) return false
  if (plan.out) { notify(`Repeat refused — ${plan.out === 1 ? 'a copy lands' : plan.out + ' copies land'} outside the building`, 'a smaller Count or Spacing'); return false }
  const gs = st.gridSize || 40, g = st.objects.find(o => o.id === plan.gridId)
  const singles = plan.copies.map((c, k) => ({ id: 'rep-' + k + '-' + Date.now().toString(36), ...oneColumn(c.x, c.y, c.w, c.h, { fill: g?.fill, stroke: g?.stroke }) }))
  const r = absorbSingles([...st.objects, ...singles], { tol: 0.5, gridSize: gs, ids: new Set(singles.map(o => o.id)) })
  closeRepeat()
  store.setState({ objects: r.objects })
  store.getState().commitObjectUpdate(plan.gridId, {})                      // the one undo step
  pickJoined(store, r.joined)
  return true
}

/* the pick gone (Esc, another selection, an undo): Repeat closes, nothing placed */
import { useColumnPick } from '../canvas2/columnPick'
useColumnPick.subscribe((s) => { if (!s.pick && useColumnRepeat.getState().on) closeRepeat() })
