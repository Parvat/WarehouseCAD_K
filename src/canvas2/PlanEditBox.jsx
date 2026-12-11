// PlanEditBox.jsx — (round2 8) the edit-in-place box (planEdit.js): over the label being edited, at its size on screen, its
// value all selected so typing replaces it. Enter applies (the provider's commit — one undo), Esc cancels, a click elsewhere
// cancels; refused: the box stays, the reason under it. A 'length' reads any length form (utils/units.js parseLength).
import { useEffect, useRef, useState } from 'react'
import { usePlanEdit, closePlanEdit } from './planEdit'
import { useView } from './live'
import { parseLength, useUnits } from '../utils/units'
import { DIM_BLUE, DIM_RED } from '../render/labelOps'
import { T_FS, T_FW } from '../studio/type.js'

const FONT = "'Plus Jakarta Sans', system-ui, sans-serif"

export function PlanEditBox() {
  const edit = usePlanEdit(s => s.edit)
  const view = useView(), U = useUnits()
  const [text, setText] = useState(''), [err, setErr] = useState(null)
  const ref = useRef(null), pick = useRef(false)
  useEffect(() => { if (!edit) return; setText(String(edit.value ?? '')); setErr(null); pick.current = true }, [edit?.key])   // eslint-disable-line react-hooks/exhaustive-deps
  // opened: all of its value selected once it is in the box (typing replaces it)
  useEffect(() => {
    if (!edit || !pick.current || !ref.current || text !== String(edit.value ?? '')) return
    pick.current = false
    ref.current.focus(); ref.current.select()
  }, [edit?.key, text])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!edit || !edit.box) return null
  const apply = () => {
    const t = text.trim()
    if (t === String(edit.value ?? '').trim()) return true                       // unchanged: nothing
    let v = t
    if (edit.kind === 'length') { v = parseLength(t, U); if (v == null || !(v > 0)) { setErr('Not a length'); return false } }
    else if (!t && !edit.allowEmpty) { setErr('Type a name'); return false }
    const r = edit.commit ? edit.commit(v) : true
    if (typeof r === 'string') { setErr(r); return false }
    return r !== false
  }
  const onKey = (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') { e.preventDefault(); if (apply()) closePlanEdit() }
    else if (e.key === 'Escape') { e.preventDefault(); closePlanEdit() }
  }
  const b = edit.box, z = view.zoom || 1
  const px = Math.max(12, (edit.fontPx ? edit.fontPx * z : b.h * z * 0.7))
  const w = Math.max(84, b.w * z + 16, text.length * px * 0.62 + 24), h = px * 1.4 + 6
  const cx = (b.x + b.w / 2) * z + view.panX, cy = (b.y + b.h / 2) * z + view.panY
  return (
    <div data-plan-edit={edit.key} style={{ position: 'absolute', zIndex: 146, left: cx - w / 2, top: cy - h / 2, width: w }}>
      <input ref={ref} aria-label={edit.aria || 'Label'} value={text} onChange={e => { setText(e.target.value); setErr(null) }} onKeyDown={onKey}
        onMouseDown={e => e.stopPropagation()} onBlur={() => closePlanEdit()}
        style={{ width: w, height: h, boxSizing: 'border-box', padding: '0 6px', border: '1px solid ' + (err ? DIM_RED : DIM_BLUE), borderRadius: 4, outline: 'none',
          background: '#FFFFFF', color: '#1B1F1C', textAlign: 'center', fontFamily: FONT, fontSize: px }} />
      {err && <div role="alert" data-plan-edit-error style={{ marginTop: 4, padding: '3px 8px', borderRadius: 6, background: '#FFFFFF', border: '1px solid ' + DIM_RED, color: DIM_RED, fontSize: T_FS.value, fontWeight: T_FW.value, whiteSpace: 'nowrap', width: 'max-content' }}>{err}</div>}
    </div>
  )
}
