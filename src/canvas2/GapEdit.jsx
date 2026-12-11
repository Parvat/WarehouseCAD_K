// GapEdit.jsx — (dimensions, section D; design/dimensions.png panel 4) an automatic dimension typed: a click on its value
// opens a box over it with the gap as it is (the project's format); any length form is read (utils/units.js parseLength).
// While typing, the rows that will move show blue with an arrow and their names (GapEditMarks — Overlays.jsx), and the
// bar under the box switches Move: All after (the default) | This row. Enter applies — one undo (the store's moveObjects,
// as Check's Fix); Esc cancels; Tab applies and goes to the next dimension. Refused, inline: 0 or less, through a wall
// (the most that fits), a locked row (named) — utils/gapType.js.
import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { Group, Rect, Line, Text } from 'react-konva'
import { useCanvasStore } from '../store/useCanvasStore'
import { useView, useLiveObjects } from './live'
import { parseLength, editLength, useUnits } from '../utils/units'
import { planGapType, useGapMove, setGapMove } from '../utils/gapType'
import { planUserDim } from '../utils/userDims'   // (dimensions E)
import { gapSpotsAll, gapSpotLike } from './gapSpots'
import { rackFootprint } from '../generate/rackFootprint'
import { rackName } from '../utils/gapType'
import { DIM_BLUE, DIM_RED } from '../render/labelOps'
import { T_FS, T_FW } from '../studio/type.js'
import { C, PLAN_KEPT } from '../theme/style'   // (style-pass) theme/style.js tokens
import { dimEditBox, DIM_EDIT_H, DIM_EDIT_PX } from './dimEditStyle'   // (style-pass; STYLE.md §4)

/** The gap being typed: a spot (gapSpots.js) or null; `plan`: what Enter would do now (planGapType), for the marks. */
export const useGapEdit = create(() => ({ edit: null, plan: null }))
export const closeGapEdit = () => { if (useGapEdit.getState().edit) useGapEdit.setState({ edit: null, plan: null }) }

const FONT = "'Plus Jakarta Sans', system-ui, sans-serif"

export function GapEdit() {
  const edit = useGapEdit(s => s.edit)
  const view = useView(), U = useUnits(), mode = useGapMove(s => s.mode)
  const objects = useLiveObjects(), gs = useCanvasStore(s => s.gridSize) || 40, layers = useCanvasStore(s => s.layers), T = useCanvasStore(s => s.elevations)
  const [text, setText] = useState('')
  const seed = useRef(''), ref = useRef(null), pick = useRef(false)
  const ft = edit ? (edit.gapHi - edit.gapLo) / gs : 0
  useEffect(() => {
    if (!edit) return
    seed.current = editLength((edit.gapHi - edit.gapLo) / gs)
    setText(seed.current)
    pick.current = true
  }, [edit?.key])   // eslint-disable-line react-hooks/exhaustive-deps
  // (PP) opened: its value all selected, so typing replaces it — once the value is in the box (was: selected before it was)
  useEffect(() => {
    if (!edit || !pick.current || text !== seed.current || !ref.current) return
    pick.current = false
    ref.current.focus(); ref.current.select()
  }, [edit?.key, text])   // eslint-disable-line react-hooks/exhaustive-deps
  const plan = useMemo(() => {
    if (!edit) return null
    const t = text.trim()
    if (t === seed.current) return null
    const v = parseLength(t, U)
    if (v == null) return t ? { ok: false, error: 'Not a length' } : null
    if (edit.kind === 'user') { const d = objects.find(o => o.id === edit.dimId); return d ? planUserDim(d, objects, gs, v, layers) : { ok: false, error: 'That dimension is gone' } }
    return planGapType(objects, gs, edit, v, mode, { layers, T })
  }, [edit, text, objects, gs, mode, layers, T, U])
  useEffect(() => { useGapEdit.setState({ plan }) }, [plan])
  if (!edit) return null
  const apply = () => {
    if (!plan) return true                                     // unchanged: nothing
    if (!plan.ok) return false                                 // refused: the box stays, the reason under it
    const st = useCanvasStore.getState()
    if (plan.dimPatch) st.commitObjectUpdate(edit.dimId, plan.dimPatch)   // (dimensions E) its own point moved
    else if (plan.patch) st.commitObjectUpdate(plan.rackId, plan.patch)
    else if (plan.ids.length && (plan.dx || plan.dy)) st.moveObjects(plan.ids, plan.dx, plan.dy)
    return true
  }
  const next = () => {
    const all = gapSpotsAll(), i = all.findIndex(s => s.key === edit.key)
    return all.length ? all[(i + 1) % all.length] : null
  }
  const onKey = (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') { e.preventDefault(); if (apply()) closeGapEdit() }
    else if (e.key === 'Escape') { e.preventDefault(); closeGapEdit() }
    else if (e.key === 'Tab') {
      e.preventDefault()
      const n = next()
      if (!apply()) return
      // the layout may have moved under it: the next one as drawn now
      requestAnimationFrame(() => useGapEdit.setState({ edit: gapSpotLike(n) || n, plan: null }))
    }
  }
  const b = edit.box, px = Math.max(12, b.h * view.zoom * 0.62)
  const w = Math.max(96, text.length * DIM_EDIT_PX * 0.62 + 24), h = DIM_EDIT_H
  const cx = (b.x + b.w / 2) * view.zoom + view.panX, cy = (b.y + b.h / 2) * view.zoom + view.panY
  const bad = plan && !plan.ok
  const seg = (m, label) => (
    <button type="button" aria-pressed={mode === m} onMouseDown={e => e.preventDefault()} onClick={() => setGapMove(m)}
      style={{ height: 24, padding: '0 10px', border: 0, borderRadius: 6, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer', background: mode === m ? PLAN_KEPT.color.editOn : 'transparent', color: mode === m ? PLAN_KEPT.color.editOnBg : PLAN_KEPT.color.editBorder }}>{label}</button>
  )
  return (
    <div data-gap-edit style={{ position: 'absolute', zIndex: 146, left: cx - w / 2, top: cy - h / 2, width: w }}>
      <input ref={ref} aria-label="Gap (ft)" value={text} onChange={e => setText(e.target.value)} onKeyDown={onKey}
        onBlur={(e) => { if (e.relatedTarget && e.currentTarget.parentElement.contains(e.relatedTarget)) return; closeGapEdit() }}
        data-dim-edit="" style={{ width: w, height: h, ...dimEditBox(bad) }} />
      {bad && <div role="alert" data-gap-error style={{ marginTop: 4, padding: '3px 8px', borderRadius: 6, background: C.white, border: '1px solid ' + DIM_RED, color: DIM_RED, fontSize: T_FS.value, fontWeight: T_FW.value, whiteSpace: 'nowrap', width: 'max-content' }}>{plan.error}</div>}
      {edit.kind !== 'flue' && edit.kind !== 'wall-hi' && edit.kind !== 'user' && (
        <div role="group" aria-label="Move rows" data-gap-move style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 2, padding: 3, borderRadius: 8, background: PLAN_KEPT.color.editBg, width: 'max-content' }}>
          <span style={{ padding: '0 8px', fontSize: T_FS.value, fontWeight: T_FW.value, color: PLAN_KEPT.color.editMuted }}>Move</span>
          {seg('after', 'All after')}{seg('row', 'This row')}
        </div>
      )}
      <span hidden>{ft}</span>
    </div>
  )
}

/** (dimensions D) On the plan while a gap is typed: the rows that will move, blue, an arrow the way they go and their names
 *  ("R2, R3 move") — panel 4. */
export function GapEditMarks() {
  const plan = useGapEdit(s => s.plan), edit = useGapEdit(s => s.edit)
  const objects = useLiveObjects(), gs = useCanvasStore(s => s.gridSize) || 40, T = useCanvasStore(s => s.elevations)
  if (!edit || !plan || !plan.ids || !plan.ids.length) return null
  const fs = Math.max(edit.box.h * 0.66, 1)
  const fps = plan.ids.map(id => objects.find(o => o.id === id)).filter(Boolean).map(rackFootprint)
  if (!fps.length) return null
  const x0 = Math.min(...fps.map(f => f.x)), y0 = Math.min(...fps.map(f => f.y)), x1 = Math.max(...fps.map(f => f.x + f.w)), y1 = Math.max(...fps.map(f => f.y + f.h))
  const d = plan.d || (plan.dx || plan.dy), ok = plan.ok
  const clr = ok ? DIM_BLUE : DIM_RED
  // the arrow under the rows (or beside them, for rows running up the page), the way they go
  const L = fs * 4, horiz = edit.isHoriz
  const ax = horiz ? x0 - fs * 3 : (x0 + x1) / 2 - L / 2, ay = horiz ? (y0 + y1) / 2 - L / 2 : y1 + fs * 2
  const pts = horiz ? (d > 0 ? [ax, ay, ax, ay + L] : [ax, ay + L, ax, ay]) : (d > 0 ? [ax, ay, ax + L, ay] : [ax + L, ay, ax, ay])
  const names = plan.ids.map(id => rackName(objects, id, gs, T)).filter((v, i, a) => a.indexOf(v) === i)
  return (
    <Group name="gap-edit-marks" listening={false}>
      {fps.map((f, i) => <Rect key={i} name="gap-move-outline" x={f.x} y={f.y} width={f.w} height={f.h} stroke={clr} strokeWidth={PLAN_KEPT.lw.w2} strokeScaleEnabled={false} listening={false} />)}
      <Line name="gap-move-arrow" points={pts} stroke={clr} strokeWidth={PLAN_KEPT.lw.w1_5} strokeScaleEnabled={false} listening={false} />
      <Line points={horiz ? [pts[2] - fs * 0.5, pts[3] - Math.sign(pts[3] - pts[1]) * fs * 0.8, pts[2], pts[3], pts[2] + fs * 0.5, pts[3] - Math.sign(pts[3] - pts[1]) * fs * 0.8]
        : [pts[2] - Math.sign(pts[2] - pts[0]) * fs * 0.8, pts[3] - fs * 0.5, pts[2], pts[3], pts[2] - Math.sign(pts[2] - pts[0]) * fs * 0.8, pts[3] + fs * 0.5]}
        stroke={clr} strokeWidth={PLAN_KEPT.lw.w1_5} strokeScaleEnabled={false} listening={false} />
      <Text name="gap-move-note" text={`${names.join(', ')} ${ok ? 'move' : '— can\'t move'}`} x={horiz ? ax + fs * 0.8 : ax + L + fs} y={horiz ? ay + L / 2 - fs / 2 : ay - fs / 2}
        fontSize={fs} fontFamily={FONT} fill={clr} listening={false} />
    </Group>
  )
}
