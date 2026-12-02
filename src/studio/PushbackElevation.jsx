// PushbackElevation.jsx — (pb-round 5; pb-round2 2) a push-back's ELEVATION, in two places, ONE drawing
// (export/pbElevationSheet.js pbDrawing → racks/pushbackElevation.js, the beam racks' elevation style):
//   - the card's Elevation panel: front and side views side by side, floating left of the right card — its right edge 8 px
//     before the card's left edge, its top at the card's, never over it — so the card's fields stay in reach; it follows
//     the selection while a single push-back is selected; "Print in PDF" (the Elevations switch, off by default); ✕ or Esc
//     closes it;
//   - the Elevations tab while a push-back is selected (`PushbackSheet`): the tab's own white gridded sheet, the side view
//     under the front view.
// Both read the rack from the store: any card change redraws them at once.
import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { C, Toggle, IconBtn } from './cardParts'
import { itemSVG } from '../utils/elevationDrawing'
import { useUnits } from '../utils/units'
import { useSetups, setupFor } from '../racks/setupStore'
import { checkNames } from '../utils/checkWords'
import { usePbPrint, setPbPrint, pbTitle, pbDrawing } from '../export/pbElevationSheet'

export const usePbElev = create(() => ({ id: null }))
export const openPbElevation = (id) => usePbElev.setState({ id })
export const closePbElevation = () => usePbElev.setState({ id: null })

const GAP = 8, PANEL_H = 470, HEAD_H = 44
const svgOf = (d) => `<svg xmlns="http://www.w3.org/2000/svg" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}">${d.items.map(itemSVG).join('')}</svg>`

/** "P1 · Push-back · Standard". */
function useTitle(o) {
  const { objects, T, gridSize } = useCanvasStore(useShallow(s => ({ objects: s.objects, T: s.elevations, gridSize: s.gridSize || 40 })))
  const st = useSetups()
  return o ? pbTitle(checkNames(objects, T, gridSize).rack(o.id), setupFor(o, st)) : ''
}

export function PushbackElevationPanel() {
  const id = usePbElev(s => s.id)
  const { objects, selectedIds, T, gridSize } = useCanvasStore(useShallow(s => ({ objects: s.objects, selectedIds: s.selectedIds, T: s.elevations, gridSize: s.gridSize || 40 })))
  const u = useUnits()
  const print = usePbPrint(s => s.on)
  const [at, setAt] = useState(null)
  const o = id ? objects.find(x => x.id === id) : null
  const title = useTitle(o)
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
  const d = useMemo(() => (o && at ? pbDrawing(o, { objects, T, gridSize, box: { w: at.w - 16, h: at.h - HEAD_H - 16 } }) : null), [o, at, objects, T, gridSize, u])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!o || o.type !== 'rack_pushback' || !at || !d) return null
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
        dangerouslySetInnerHTML={{ __html: svgOf(d) }} />
    </div>
  )
}

/** The Elevations tab while push-back `obj` is selected: its title, the drawing on the tab's sheet (the side view under the
 *  front view), Print in PDF, and the card's Elevation panel for the two side by side. */
export function PushbackSheet({ obj }) {
  const { objects, T, gridSize } = useCanvasStore(useShallow(s => ({ objects: s.objects, T: s.elevations, gridSize: s.gridSize || 40 })))
  const u = useUnits()
  const print = usePbPrint(s => s.on)
  const title = useTitle(obj)
  const box = useRef(null)
  const [size, setSize] = useState({ w: 276, h: 420 })
  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => { const r = el.getBoundingClientRect(); if (r.width > 0) setSize({ w: Math.round(r.width), h: Math.round(Math.max(300, window.innerHeight - r.top - 150)) }) }
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [])
  const d = useMemo(() => pbDrawing(obj, { objects, T, gridSize, box: size, stacked: true }), [obj, objects, T, gridSize, size, u])   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div aria-label="Elevations" data-pb-tab={obj.id} style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
      <div style={{ margin: '0 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span data-pb-elevation-title style={{ flex: 1, minWidth: 0, color: C.strong, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
      </div>
      <div ref={box} data-pb-tab-sheet data-sheet style={{ margin: '0 12px', height: size.h, borderRadius: 8, overflow: 'hidden', backgroundColor: '#FFFFFF', backgroundImage: 'linear-gradient(#EFEEE9 1px, transparent 1px), linear-gradient(90deg, #EFEEE9 1px, transparent 1px)', backgroundSize: '14px 14px' }}
        dangerouslySetInnerHTML={{ __html: svgOf(d) }} />
      <div style={{ margin: '0 12px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <label style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, color: C.muted, fontSize: 12, cursor: 'pointer' }}>
          Print in PDF <Toggle on={print} label="Print elevations in the PDF" onClick={() => setPbPrint(!print)} />
        </label>
        <button type="button" className="st-hov" onClick={() => openPbElevation(obj.id)} style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 6, background: C.inset, color: C.text, fontSize: 12, cursor: 'pointer' }}>Side by side</button>
      </div>
    </div>
  )
}
