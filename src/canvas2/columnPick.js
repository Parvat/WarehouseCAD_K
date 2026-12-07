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
import { removeColumns } from '../utils/gridJoin'

/** { gridId, x, y, w, h } — the column's square (world px) — and `show`: its clearances on the plan. */
/* (dealer-fixes-a, round 4, item D) `level`: what the click chose — 'column' (the one clicked, and any added with Shift or a box),
   'row' (every column of its row ↔), 'line' (of its line ↕) or 'grid' (the whole grid: the grid selected, no column picked);
   `anchor`: the column clicked ({ gridId, key 'i,j' }), kept while its grid is the selection, so Esc can step back. */
export const useColumnPick = create(() => ({ pick: null, extra: [], show: true, level: 'column', anchor: null }))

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
export const clearColumnPick = () => { const s = useColumnPick.getState(); if (s.pick || s.anchor) useColumnPick.setState({ pick: null, extra: [], show: true, level: 'column', anchor: null }) }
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
/** Delete the picked columns — only those; every other column stays, and (dealer-fixes-a, round 4, item B) a line whose last
 *  column went goes with it, the lines lettered again in order (utils/gridJoin.js removeColumns); the last column of all takes
 *  the grid. One undo step. → how many. */
export function deleteColumns(store) {
  const st = store.getState(), cols = pickedColumns(st), g = cols.length && st.objects.find(o => o.id === cols[0].gridId)
  if (!g || !columnsDeletable(st, g)) return 0
  const all = expandColumnGrid(g, st.gridSize || 40, st.objects, true)
  const keys = all.filter(c => cols.some(p => Math.abs(p.x - c.x) < 0.5 && Math.abs(p.y - c.y) < 0.5)).map(c => c.key)
  if (!keys.length) return 0
  clearColumnPick()
  st.clearSelection()                                  // never the grid left selected: a second Delete would take it whole
  const patch = removeColumns(g, st.objects, keys, st.gridSize || 40)
  if (patch) store.getState().commitObjectUpdate(g.id, patch)
  else { store.getState().selectObject(g.id, false); store.getState().deleteSelected() }   // the last column: the grid (one undo)
  return keys.length
}

/* ── the levels (dealer-fixes-a, round 4, item D) ── */
/** The columns of grid `g` a level takes from the column `key` ('i,j'): keyed squares. */
export function columnsOfLevel(g, objects, key, level, gridSize = 40) {
  const all = expandColumnGrid(g, gridSize, objects, true), [i, j] = key.split(',').map(Number)
  if (level === 'row') return all.filter(c => +c.key.split(',')[1] === j)
  if (level === 'line') return all.filter(c => +c.key.split(',')[0] === i)
  if (level === 'grid') return all
  return all.filter(c => c.key === key)
}
/** Choose what the clicked column selects: 'column' | 'row' | 'line' | 'grid' (the grid itself, no column picked). */
export function selectLevel(store, level) {
  const st = store.getState(), s = useColumnPick.getState(), a = s.anchor || (s.pick && s.pick.key ? { gridId: s.pick.gridId, key: s.pick.key } : null)
  const g = a && st.objects.find(o => o.id === a.gridId)
  if (!g) return
  if (level === 'grid') { store.setState({ selectedIds: [g.id] }); useColumnPick.setState({ pick: null, extra: [], level: 'grid', anchor: a }); return }
  const cols = columnsOfLevel(g, st.objects, a.key, level, st.gridSize || 40)
  const first = cols.find(c => c.key === a.key) || cols[0]
  if (!first) return
  store.setState({ selectedIds: [g.id] })
  useColumnPick.setState({ pick: asPick({ gridId: g.id, ...first }), extra: cols.filter(c => c !== first).map(c => asPick({ gridId: g.id, ...c })), level, anchor: a })
}
/** The level now: a column picked — its level; the grid alone selected — 'grid'; else null. */
export function columnLevel(st = useCanvasStore.getState()) {
  if (pickedColumn(st)) return useColumnPick.getState().level || 'column'
  const s = useColumnPick.getState()
  return s.anchor && (st.selectedIds || []).length === 1 && st.selectedIds[0] === s.anchor.gridId ? 'grid' : null
}
/** Esc on a column selection: a level back — the whole grid to its line, the line to its row, the row to its column; the column:
 *  nothing selected. → true when it took the Esc. */
export function stepBackLevel(store) {
  const lv = columnLevel(store.getState())
  if (!lv) return false
  if (lv === 'grid') selectLevel(store, 'line')
  else if (lv === 'line') selectLevel(store, 'row')
  else if (lv === 'row') selectLevel(store, 'column')
  else { clearColumnPick(); store.getState().clearSelection() }
  return true
}
/** Pick the columns placed (utils/gridJoin.js absorbSingles: [{ gridId, i, j }]) — the column level, the first the anchor. */
export function pickJoined(store, joined) {
  const st = store.getState(), list = (joined || []).filter(p => p.gridId === joined[0]?.gridId)
  const g = list.length && st.objects.find(o => o.id === list[0].gridId)
  if (!g) return
  const all = expandColumnGrid(g, st.gridSize || 40, st.objects, true)
  const cols = list.map(p => all.find(c => c.key === p.i + ',' + p.j)).filter(Boolean)
  if (!cols.length) return
  store.setState({ selectedIds: [g.id], activeBaySelection: [] })
  useColumnPick.setState({ pick: asPick({ gridId: g.id, ...cols[0] }), extra: cols.slice(1).map(c => asPick({ gridId: g.id, ...c })), show: true, level: 'column', anchor: { gridId: g.id, key: cols[0].key } })
}
export function pickColumns(store, cols) {
  const col = cols[0]
  const st = store.getState()
  const objects = st.objects.some(o => o.activeBayIdx != null || o.activeTowerIdx != null)
    ? st.objects.map(o => (o.activeBayIdx != null || o.activeTowerIdx != null ? { ...o, activeBayIdx: null, activeBaySide: null, activeTowerIdx: null } : o))
    : st.objects
  store.setState({ selectedIds: [col.gridId], activeBaySelection: [], objects })
  st.setActiveWall?.(null)
  useColumnPick.setState({ pick: asPick(col), extra: cols.slice(1).map(asPick), show: true, level: 'column', anchor: col.key ? { gridId: col.gridId, key: col.key } : null })
}

/* the selection moved off the grid: the pick is over */
useCanvasStore.subscribe((s, prev) => {
  if (s.selectedIds === prev.selectedIds) return
  const p = useColumnPick.getState().pick, a = useColumnPick.getState().anchor, id = p ? p.gridId : a ? a.gridId : null
  if (id && !(s.selectedIds.length === 1 && s.selectedIds[0] === id)) clearColumnPick()
})
/* (round 4) the grid changed (a line moved, a column joined, undo): the picked squares follow — by their line numbers, at the level
   chosen; a column no longer there ends the pick */
useCanvasStore.subscribe((s, prev) => {
  if (s.objects === prev.objects) return
  const c = useColumnPick.getState()
  if (!c.pick || !c.anchor) return
  const g = s.objects.find(o => o.id === c.anchor.gridId), g0 = prev.objects.find(o => o.id === c.anchor.gridId)
  if (g === g0) return
  if (!g) { clearColumnPick(); return }
  const all = expandColumnGrid(g, s.gridSize || 40, s.objects, true), keys = [c.pick, ...c.extra].map(q => q.key)
  const now = keys.map(k => all.find(q => q.key === k)).filter(Boolean)
  if (!now.length) { clearColumnPick(); return }
  useColumnPick.setState({ pick: asPick({ gridId: g.id, ...now[0] }), extra: now.slice(1).map(q => asPick({ gridId: g.id, ...q })) })
})
