// canvas2/columnLines.js — a column grid's lines (STUDIO.md §7a Column). A column grid is its first column's centre
// (x, y) and the gaps between its lines (spacingX, spacingY — expandColumnGrid). A drag (a line, its bubble or a column)
// follows column grid rule 3, the same rule as a bay typed on the chain (utils/columnGrid.js dragChain / chainEdit): the
// line moves and every line beyond it with it, their bays kept, a line on the far wall held, the last bay absorbing; it
// stops at the limit (a line at the wall, a bay a column wide). Only on an unlocked Columns layer (isPickable).
//
//   - a drag on a column: the axis is decided by the first 6 px (sideways: its vertical line; up or down: its
//     horizontal line), the distances to the neighbouring lines shown live (useColumnLine → ColumnLineLabels), one undo;
//   - the card's fields (the picked column): the distance to the previous and next line in each direction, typed.

import { create } from 'zustand'
import { useColumnPick } from './columnPick'
import { dragChain, gridBuilding, lineName } from '../utils/columnGrid'
import { notify } from '../utils/notice'
import { columnMoveMode } from '../utils/columnMove'   // (dealer-fixes-a, round 2) This line | All after

const sum = (a) => a.reduce((t, v) => t + v, 0)

/** The grid's line positions (world px): { xs, ys } — vertical lines at xs, horizontal at ys. */
export function linesOf(g) {
  const xs = [g.x]; for (const s of g.spacingX || []) xs.push(xs[xs.length - 1] + s)
  const ys = [g.y]; for (const s of g.spacingY || []) ys.push(ys[ys.length - 1] + s)
  return { xs, ys }
}

/** The index of the line through column `col` ({ x, y, w, h }) on `axis` ('x': its vertical line, 'y': horizontal). */
export function lineIndexOf(g, col, axis) {
  const at = axis === 'x' ? col.x + col.w / 2 : col.y + col.h / 2
  const ls = axis === 'x' ? linesOf(g).xs : linesOf(g).ys
  let best = 0
  ls.forEach((v, i) => { if (Math.abs(v - at) < Math.abs(ls[best] - at)) best = i })
  return best
}

/** The gaps from line `i` on `axis` to the line before and after it (world px; null at the grid's edge). */
export function gapsOf(g, axis, i) {
  const ls = axis === 'x' ? linesOf(g).xs : linesOf(g).ys
  return { prev: i > 0 ? ls[i] - ls[i - 1] : null, next: i < ls.length - 1 ? ls[i + 1] - ls[i] : null }
}

/** The patch that puts line `i` on `axis` at `pos` (world px): the gaps either side of it change, the other lines stay.
 *  Kept a column's width clear of its neighbours, and on whole inches from the line it came from. */
export function moveLine(g, axis, i, pos, gridSize = 40) {
  const X = axis === 'x', key = X ? 'spacingX' : 'spacingY', o = X ? 'x' : 'y', size = X ? 'width' : 'height'
  const ls = X ? linesOf(g).xs : linesOf(g).ys
  const inch = gridSize / 12, room = (X ? g.columnW : g.columnH) || gridSize
  let p = ls[i] + Math.round((pos - ls[i]) / inch) * inch
  if (i > 0) p = Math.max(p, ls[i - 1] + room)
  if (i < ls.length - 1) p = Math.min(p, ls[i + 1] - room)
  const sp = [...(g[key] || [])]
  if (i > 0) sp[i - 1] = p - ls[i - 1]
  if (i < ls.length - 1) sp[i] = ls[i + 1] - p
  const patch = { [key]: sp }
  if (i === 0) patch[o] = p
  if (typeof g[size] === 'number') patch[size] = g[size] + (sum(sp) - sum(g[key] || []))
  return patch
}

/** The live line drag, for the distance labels: { gridId, axis, i, g0 (the grid as the drag found it) } or null; `grid` / `grid0`:
 *  the whole grid dragged (its id, and as the drag found it); `free`: { g0 } — the grid a free move took its columns from, as
 *  it was (round 8, item 2: the grid's lines while things move — ColumnGridAnnot.jsx draws the old position and what changed). */
export const useColumnLine = create(() => ({ live: null, grid: null, grid0: null, free: null }))

/** The picked column follows its line, wherever that line went (columnPick.js keeps its square). */
function followPick(g, patch, axis) {
  // (round 4) the picked squares follow their grid by their line numbers (columnPick.js — the grid changed)
  if (useColumnPick.getState().anchor) return
  const p = useColumnPick.getState().pick
  if (!p || p.gridId !== g.id) return
  const k = axis === 'x' ? 'x' : 'y', size = axis === 'x' ? 'w' : 'h', at = p[k] + p[size] / 2
  const was = axis === 'x' ? linesOf(g).xs : linesOf(g).ys, now = axis === 'x' ? linesOf({ ...g, ...patch }).xs : linesOf({ ...g, ...patch }).ys
  const j = was.findIndex(v => Math.abs(v - at) < 1e-6)
  if (j >= 0 && now[j] != null && now[j] !== was[j]) useColumnPick.setState({ pick: { ...p, [k]: p[k] + (now[j] - was[j]) }, extra: [] })
}

/** A drag frame: line `i` of grid `g0` (the grid as the drag found it) moved by `d` world px, the lines beyond with it
 *  (column grid rule 3) — written live, no history. */
let told = null   // the drag the All after notice was weighed for
export function dragLine(store, g0, axis, i, d, { noSnap = false, zoom = 1 } = {}) {
  const ls = axis === 'x' ? linesOf(g0).xs : linesOf(g0).ys, st = store.getState()
  /* (round 5, item 2) snap: the gap to the line before it onto whole feet within 6 screen px (Alt: none — whole inches) */
  if (!noSnap && i > 0) { const gs0 = st.gridSize || 40, gap = ls[i] + d - ls[i - 1], ft = Math.round(gap / gs0) * gs0; if (Math.abs(gap - ft) <= 6 / (zoom || 1)) d = ls[i - 1] + ft - ls[i] }
  const fp = gridBuilding(st.objects, g0), mode = columnMoveMode()
  const patch = dragChain(g0, fp, axis, i, ls[i] + d, st.gridSize || 40, mode)
  /* (dealer-fixes-a, round 3, item 4) All after with no line after this one (the last line, or only the far wall's line, which
     stays): it moves alone, exactly as This line — said once, as the drag starts, so the two never look the same unexplained */
  const key = g0.id + ':' + axis + ':' + i
  if (mode === 'after' && told !== key && Math.abs(d) >= (st.gridSize || 40) / 12) {
    told = key
    const alone = dragChain(g0, fp, axis, i, ls[i] + d, st.gridSize || 40, 'line')
    if (JSON.stringify(alone) === JSON.stringify(patch)) notify(`All after: no line after ${lineName(i, axis)} to move`, `line ${lineName(i, axis)} moves alone`)
  }
  const now = st.objects.find(o => o.id === g0.id)
  if (now) followPick(now, patch, axis)
  store.getState().updateObject(g0.id, patch)
  useColumnLine.setState({ live: { gridId: g0.id, axis, i, g0 } })
}

/** The drag's end: one undo step when the line moved. */
export function endLineDrag(store, g0) {
  told = null
  useColumnLine.setState({ live: null })
  const g = store.getState().objects.find(o => o.id === g0.id)
  if (g && JSON.stringify(g) !== JSON.stringify(g0)) store.getState().commitObjectUpdate(g.id, g)
}

/** (round 6, item 2) The line drag left for a free move: the grid put back as the drag found it, nothing written. */
export function abandonLineDrag(store, g0) {
  told = null
  useColumnLine.setState({ live: null })
  const st = store.getState()
  if (st.objects.some(o => o.id === g0.id)) store.setState({ objects: st.objects.map(o => (o.id === g0.id ? g0 : o)) })
}

/** A typed gap (the card): line `i` on `axis` moved so its gap to the previous (`side` 'prev') or next line is `px` —
 *  one undo step. */
export function setLineGap(store, gridId, axis, i, side, px) {
  const g = store.getState().objects.find(o => o.id === gridId)
  if (!g || !(px > 0)) return
  const ls = axis === 'x' ? linesOf(g).xs : linesOf(g).ys
  const pos = side === 'prev' ? ls[i - 1] + px : ls[i + 1] - px
  if (!Number.isFinite(pos)) return
  const patch = moveLine(g, axis, i, pos, store.getState().gridSize || 40)
  followPick(g, patch, axis)
  store.getState().commitObjectUpdate(gridId, patch)
}
