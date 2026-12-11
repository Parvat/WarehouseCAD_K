import { useEffect, useRef, useState } from 'react'
import { useCanvasStore } from '../store/useCanvasStore'
import { useLiveObjects, useView } from './live'
import { zoneLabels, ZONE_FONT } from '../render/zoneLabels'
import { useZoneLabelEdit, closeZoneLabel, applyZoneLabel } from './zoneLabelStore'
import { useTextSizes } from '../utils/textSizes'
import { useUnits } from '../utils/units'

/* (round2, items 7 and 8 — design/round2-final.png frame 6) The box a zone's name or size is typed in, right over the label
   on the plan (zoneLabelStore.js): opened by a double-click on it, all of its text selected so typing replaces it; Enter
   applies, Esc cancels, leaving it applies. A value that does not read keeps the box open with its border red. A thin
   1 px border in the zone's colour, white behind, the label's own size at the zoom. Typing stays the box's (an input owns
   its keys — utils/typing.js). */
export function ZoneLabelEdit() {
  const { id, part } = useZoneLabelEdit()
  const objects = useLiveObjects(), view = useView()
  const sizes = useTextSizes(s => s.sizes)
  const gs = useCanvasStore(s => s.gridSize) || 40
  useUnits()
  const z = id ? objects.find(o => o.id === id) || null : null
  const L = z ? zoneLabels(z, gs, sizes) : null
  const shown = L && part ? L[part].text : ''
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  const ref = useRef(null), done = useRef(false)
  useEffect(() => { setText(shown); setBad(false); done.current = false; const sel = () => { ref.current?.focus(); ref.current?.select() }; requestAnimationFrame(sel); setTimeout(sel, 60) }, [id, part])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (id && !z) closeZoneLabel() }, [id, z])
  if (!z || !L || !part) return null
  const finish = (save) => {
    if (done.current) return
    if (!save || text.trim() === shown) { done.current = true; closeZoneLabel(); return }
    const r = applyZoneLabel(useCanvasStore, z.id, part, text)
    if (!r.ok) { setBad(true); requestAnimationFrame(() => ref.current?.focus()); return }
    done.current = true
    closeZoneLabel()
  }
  const lab = L[part], b = lab.box, zm = view.zoom || 1
  const fs = Math.max(11, lab.fs * zm)
  const w = Math.max(64, b.w * zm + 20), h = fs * 1.35 + 6
  const cx = part === 'length' ? b.x * zm + view.panX + w / 2 - 4 : (b.x + b.w / 2) * zm + view.panX
  const cy = (b.y + b.h / 2) * zm + view.panY
  return (
    <input ref={ref} aria-label={part === 'name' ? 'Zone name' : part === 'width' ? 'Zone width' : 'Zone length'} data-zone-label-edit={part}
      value={text} onChange={e => { setText(e.target.value); setBad(false) }}
      onBlur={() => finish(true)}
      onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); finish(true) } else if (e.key === 'Escape') { e.preventDefault(); finish(false) } }}
      onMouseDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}
      style={{ position: 'absolute', zIndex: 145, left: cx - w / 2, top: cy - h / 2, width: w, height: h, boxSizing: 'border-box', padding: '0 6px',
        border: `1px solid ${bad ? '#E5484D' : L.color}`, borderRadius: 4, outline: 'none', background: '#FFFFFF', color: part === 'name' ? L.color : '#1F2321',
        fontFamily: ZONE_FONT, fontSize: fs, fontWeight: part === 'name' ? 600 : 400, textAlign: 'center', cursor: 'text' }} />
  )
}
