// ColumnChainEdit.jsx — a value of a column grid's dimension chain typed (col-bubbles round; STUDIO.md §7 Column grid), as
// a building's size labels are (FpDimEdit.jsx): a click on a value of the chain (top or left, shown while the grid is
// selected — ColumnGridAnnot.jsx) opens a box over it with that bay's length; Enter or leaving writes it, Esc drops it,
// one undo step. A bay typed moves the gridline at its far end and every line beyond it (their bays kept; the last bay to
// the far wall takes the difference); the last bay typed moves the last line (utils/columnGrid.js chainEdit). A value that
// puts a line past a wall or makes a bay zero or less is refused, with a notice — nothing changed.

import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { useCanvasStore } from '../store/useCanvasStore'
import { DIM_INK } from '../render/buildingDims'
import { useView } from './live'
import { chainSpot } from './ColumnGridAnnot'
import { chainEdit, gridBuilding, gridLines, lineName } from '../utils/columnGrid'
import { feetOf } from '../components/RightPanel/panels/ColumnGridPanel'
import { editLength } from '../utils/units'
import { notify } from '../utils/notice'
import { columnMoveMode } from '../utils/columnMove'
import { useSelectOnOpen } from '../utils/fieldFocus'   // (PP) opened: all selected

/** The value being typed: { gridId, axis, lo, hi } (world px — the segment as it was clicked) or null. */
export const useChainEdit = create(() => ({ edit: null }))
export const closeChainEdit = () => { if (useChainEdit.getState().edit) useChainEdit.setState({ edit: null }) }

/** Apply a typed length (ft) to the segment `e` of its grid — one undo step; refused with a notice. → true when written. */
export function applyChainEdit(store, e, ft) {
  const st = store.getState(), gs = st.gridSize || 40, g = st.objects.find(o => o.id === e.gridId)
  if (!g || ft == null) return false
  if (Math.abs(ft * gs - (e.hi - e.lo)) < 0.01) return false
  const mode = columnMoveMode(), fp = gridBuilding(st.objects, g)
  const r = chainEdit(g, fp, e.axis, e.lo, e.hi, ft * gs, gs, mode)
  if (r.error) { notify(r.error); return false }
  st.commitObjectUpdate(g.id, r.patch)
  // (dealer-fixes-a, round 3, item 4) All after, no line after the one that moved: it moved alone, as This line would
  if (mode === 'after' && JSON.stringify(chainEdit(g, fp, e.axis, e.lo, e.hi, ft * gs, gs, 'line').patch) === JSON.stringify(r.patch)) {
    const was = e.axis === 'x' ? gridLines(g).xs : gridLines(g).ys, now = e.axis === 'x' ? gridLines({ ...g, ...r.patch }).xs : gridLines({ ...g, ...r.patch }).ys
    const k = was.findIndex((v, i) => Math.abs(v - now[i]) > 0.01)
    if (k >= 0) notify(`All after: no line after ${lineName(k, e.axis)} to move`, `line ${lineName(k, e.axis)} moved alone`)
  }
  return true
}

export function ColumnChainEdit() {
  const edit = useChainEdit(s => s.edit)
  const view = useView(), gs = useCanvasStore(s => s.gridSize) || 40
  const spot = edit ? chainSpot(edit.gridId, edit.axis, edit.lo) : null
  const [text, setText] = useState('')
  const ref = useRef(null), seed = useRef('')
  useEffect(() => {
    if (!edit) return
    // (round 7, item 3) in the project's format (was: decimal feet, 20.71)
    seed.current = editLength((edit.hi - edit.lo) / gs)
    setText(seed.current)
  }, [edit?.gridId, edit?.axis, edit?.lo])   // eslint-disable-line react-hooks/exhaustive-deps
  useSelectOnOpen(ref, edit ? [edit.gridId, edit.axis, edit.lo].join('|') : null, () => seed.current)
  if (!edit || !spot) return null
  const done = (save) => {
    const e = useChainEdit.getState().edit
    useChainEdit.setState({ edit: null })
    if (save && e && text.trim() !== seed.current) applyChainEdit(useCanvasStore, e, feetOf(text))   // (unchanged: the rounded text never moves it)
  }
  const px = Math.max(12, spot.fs * view.zoom), w = Math.max(72, spot.tw * view.zoom + 24), h = px * 1.4 + 6
  const cx = (spot.x + spot.w / 2) * view.zoom + view.panX, cy = (spot.y + spot.h / 2) * view.zoom + view.panY
  return (
    <input ref={ref} aria-label="Column bay length (ft)" value={text} onChange={e => setText(e.target.value)} autoFocus
      onBlur={() => done(true)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false) }}
      style={{ position: 'absolute', zIndex: 145, left: cx - w / 2, top: cy - h / 2, width: w, height: h, boxSizing: 'border-box', padding: '0 4px',
        border: '1px solid ' + DIM_INK, borderRadius: 3, outline: 'none', background: '#FFFFFF', color: DIM_INK, textAlign: 'center',
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 600, fontSize: px }} />
  )
}
