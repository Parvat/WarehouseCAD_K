// canvas2/columnPick.js — one column picked out of its column grid (STUDIO.md §7), the way a bay is picked out of its
// row: a click on a column selects that column — even with the Columns layer locked (locked: it cannot be moved, not
// that it cannot be clicked); Esc steps up to the whole grid. (dealer-fixes-a 3) A second click keeps the column — it used to
// take the whole grid, and Delete then took every column; Shift+click and a box on the floor pick several (`extra`), and
// Delete deletes just those (deleteColumns). The store holds the
// grid as the selection (selectedIds [gridId]); which of its columns is picked — and whether its bar's Show clearances
// is on — is presentation state here, never the store. A selection that is no longer that grid alone ends the pick.
// Ctrl+A still skips locked layers (utils/layers.js selectAllIds).

import { create } from 'zustand'
import { useCanvasStore } from '../store/useCanvasStore'
import { expandColumnGrid } from '../generate/columnCheck'
import { isShown, layerOf } from '../utils/layers'

/** { gridId, x, y, w, h } — the column's square (world px) — and `show`: its clearances on the plan. */
export const useColumnPick = create(() => ({ pick: null, extra: [], show: true }))

/** The column under world (wx, wy), on any shown column grid (locked or not): { gridId, x, y, w, h } or null. */
export function columnAt(objects, layers, wx, wy, zoom = 1, gridSize = 40) {
  const pad = 4 / zoom
  for (const g of objects || []) {
    if (!g || g.type !== 'column_grid' || g.single || g.showGrid === false || !isShown(layers, g)) continue   // (a single column is an object of its own)
    for (const c of expandColumnGrid(g, gridSize, objects, true)) {
      if (wx >= c.x - pad && wx <= c.x + c.w + pad && wy >= c.y - pad && wy <= c.y + c.h + pad) return { gridId: g.id, x: c.x, y: c.y, w: c.w, h: c.h, key: c.key }
    }
  }
  return null
}

const same = (a, b) => !!a && !!b && a.gridId === b.gridId && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6
/** The column picked, while its grid alone is the selection; else null. */
export function pickedColumn(st = useCanvasStore.getState()) {
  const p = useColumnPick.getState().pick
  if (!p || (st.selectedIds || []).length !== 1 || st.selectedIds[0] !== p.gridId) return null
  return (st.objects || []).some(o => o.id === p.gridId) ? p : null
}
/** Every column picked (the first, then the ones added with Shift or a box): [] when none. */
export const pickedColumns = (st = useCanvasStore.getState()) => { const p = pickedColumn(st); return p ? [p, ...useColumnPick.getState().extra] : [] }
export const clearColumnPick = () => { if (useColumnPick.getState().pick) useColumnPick.setState({ pick: null, extra: [], show: true }) }
export const setColumnClearances = (on) => useColumnPick.setState({ show: !!on })

const asPick = (c) => ({ gridId: c.gridId, x: c.x, y: c.y, w: c.w, h: c.h, ...(c.key ? { key: c.key } : {}) })
/** A plain click on column `col` (columnAt): that column — the grid is the selection, nothing else (no bay). */
export function clickColumn(store, col) { pickColumns(store, [col]) }
/** Shift+click on column `col`: added to the columns picked (of the same grid), or taken out. */
export function toggleColumn(store, col) {
  const now = pickedColumns(store.getState())
  if (!now.length || now[0].gridId !== col.gridId) { pickColumns(store, [col]); return }
  const rest = now.filter(c => !same(c, col))
  if (rest.length === now.length) pickColumns(store, [...now, col])
  else if (rest.length) pickColumns(store, rest)
  else store.getState().clearSelection()
}
/** The columns a box (world { x, y, w, h }) touches, of the one grid it touches most: [] when none. */
export function columnsInBox(objects, layers, b, gridSize = 40) {
  let best = []
  for (const g of objects || []) {
    if (!g || g.type !== 'column_grid' || g.single || g.showGrid === false || !isShown(layers, g)) continue
    const cols = expandColumnGrid(g, gridSize, objects, true).filter(c => c.x < b.x + b.w && c.x + c.w > b.x && c.y < b.y + b.h && c.y + c.h > b.y)
    if (cols.length > best.length) best = cols.map(c => ({ gridId: g.id, ...c }))
  }
  return best
}
/** May grid `g`'s columns be deleted? Not when the user locked it: the grid itself, or its layer's padlock by hand. The lock
 *  Generate sets is there so a drag never moves the columns. */
export const columnsDeletable = (st, g) => { const l = (st.layers || []).find(x => x.id === layerOf(g, st.layers)); return !!g && !g.locked && !(l && l.locked && l.lockedByHand) }
/** Delete the picked columns — only those; their gridlines and every other column stay. One undo step. → how many. */
export function deleteColumns(store) {
  const st = store.getState(), cols = pickedColumns(st), g = cols.length && st.objects.find(o => o.id === cols[0].gridId)
  if (!g || !columnsDeletable(st, g)) return 0
  const all = expandColumnGrid(g, st.gridSize || 40, st.objects, true)
  const keys = all.filter(c => cols.some(p => Math.abs(p.x - c.x) < 0.5 && Math.abs(p.y - c.y) < 0.5)).map(c => c.key)
  if (!keys.length) return 0
  clearColumnPick()
  st.clearSelection()                                  // never the grid left selected: a second Delete would take it whole
  store.getState().commitObjectUpdate(g.id, { removedCols: [...new Set([...(g.removedCols || []), ...keys])] })
  return keys.length
}
export function pickColumns(store, cols) {
  const col = cols[0]
  const st = store.getState()
  const objects = st.objects.some(o => o.activeBayIdx != null || o.activeTowerIdx != null)
    ? st.objects.map(o => (o.activeBayIdx != null || o.activeTowerIdx != null ? { ...o, activeBayIdx: null, activeBaySide: null, activeTowerIdx: null } : o))
    : st.objects
  store.setState({ selectedIds: [col.gridId], activeBaySelection: [], objects })
  st.setActiveWall?.(null)
  useColumnPick.setState({ pick: asPick(col), extra: cols.slice(1).map(asPick), show: true })
}

/* the selection moved off the grid: the pick is over */
useCanvasStore.subscribe((s, prev) => {
  if (s.selectedIds === prev.selectedIds) return
  const p = useColumnPick.getState().pick
  if (p && !(s.selectedIds.length === 1 && s.selectedIds[0] === p.gridId)) clearColumnPick()
})
