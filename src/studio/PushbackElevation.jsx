// PushbackElevation.jsx — (pb-round 5) a push-back's ELEVATION panel: its front view and side view side by side
// (racks/pushbackElevation.js — the same drawing the PDF prints), opened from its card's Elevation. It floats over the
// canvas to the left of the right card — its right edge 8 px before the card's left edge, its top at the card's, never
// over it — so the card's fields stay in reach: a change to any field redraws it at once (it reads the rack from the
// store). It follows the selection while a single push-back is selected. The title "P1 · Push-back · <setup>"; "Print in
// PDF" — the Elevations switch, off by default (export/pbElevationSheet.js); ✕ or Esc closes it.
import { useEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { C, Toggle, IconBtn } from './cardParts'
import { pbElevationLayout } from '../racks/pushbackElevation'
import { itemSVG } from '../utils/elevationDrawing'
import { useTextSizes, textInches } from '../utils/textSizes'
import { useUnits } from '../utils/units'
import { useSetups, setupFor } from '../racks/setupStore'
import { checkNames } from '../utils/checkWords'
import { usePbPrint, setPbPrint, pbLevels, pbTitle } from '../export/pbElevationSheet'

export const usePbElev = create(() => ({ id: null }))
export const openPbElevation = (id) => usePbElev.setState({ id })
export const closePbElevation = () => usePbElev.setState({ id: null })

const GAP = 8, PANEL_H = 470, HEAD_H = 44

export function PushbackElevationPanel() {
  const id = usePbElev(s => s.id)
  const { objects, selectedIds, T, gridSize } = useCanvasStore(useShallow(s => ({ objects: s.objects, selectedIds: s.selectedIds, T: s.elevations, gridSize: s.gridSize || 40 })))
  const sizes = useTextSizes(s => s.sizes)
  const u = useUnits()
  const st = useSetups()
  const print = usePbPrint(s => s.on)
  const [at, setAt] = useState(null)
  const o = id ? objects.find(x => x.id === id) : null
  // a single push-back selected: the panel follows it
  useEffect(() => {
    if (!id || selectedIds.length !== 1 || selectedIds[0] === id) return
    const q = objects.find(x => x.id === selectedIds[0])
    if (q?.type === 'rack_pushback') openPbElevation(q.id)
  }, [id, selectedIds, objects])
  // gone (deleted, undone): closed
  useEffect(() => { if (id && !o) closePbElevation() }, [id, o])
  // its place: left of the right card, its top at the card's
  useEffect(() => {
    if (!id) return
    const place = () => {
      const r = document.querySelector('[data-island="right-card"]')?.getBoundingClientRect()
      const rail = document.querySelector('[data-island="rail"]')?.getBoundingClientRect()
      const right = r ? r.left - GAP : window.innerWidth - GAP, left0 = (rail ? rail.right : 0) + GAP
      const w = Math.max(320, Math.min(820, right - left0))
      setAt({ left: right - w, top: r ? r.top : 76, w, h: Math.min(PANEL_H, window.innerHeight - (r ? r.top : 76) - 90) })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [id])
  useEffect(() => {
    if (!id) return
    const esc = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) closePbElevation() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [id])
  const levels = o ? pbLevels(o, T) : 0
  const textIn = textInches('elevation', null, sizes)
  const d = useMemo(() => (o && at ? pbElevationLayout(o, { gridSize, levels, textIn, box: { w: at.w - 16, h: at.h - HEAD_H - 16 } }) : null), [o, at, gridSize, levels, textIn, u])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!o || o.type !== 'rack_pushback' || !at || !d) return null
  const title = pbTitle(checkNames(objects, T, gridSize).rack(o.id), setupFor(o, st))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}">${d.items.map(itemSVG).join('')}</svg>`
  return (
    <div role="dialog" aria-label="Push-back elevation" data-pb-elevation={o.id} data-card-dark
      style={{ position: 'fixed', left: at.left, top: at.top, width: at.w, height: at.h, zIndex: 150, background: C.island, borderRadius: 12,
        boxShadow: '0 10px 30px rgba(0,0,0,.30)', display: 'flex', flexDirection: 'column', overflow: 'hidden', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <div style={{ height: HEAD_H, display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 0 16px', flexShrink: 0 }}>
        <span data-pb-elevation-title style={{ flex: 1, minWidth: 0, color: C.strong, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: C.muted, fontSize: 12, cursor: 'pointer' }}>
          Print in PDF <Toggle on={print} label="Print elevations in the PDF" onClick={() => setPbPrint(!print)} />
        </label>
        <IconBtn name="Close" label="Close elevation" onClick={closePbElevation} />
      </div>
      <div data-pb-elevation-sheet style={{ margin: '0 8px 8px', flex: 1, minHeight: 0, background: '#FFFFFF', borderRadius: 8, overflow: 'hidden' }}
        dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  )
}
