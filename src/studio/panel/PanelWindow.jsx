import { useEffect } from 'react'
import { usePanel, closeWindow } from './panelState'
import { BomTab } from '../BomTab'
import { ElevationsTab } from '../../components/Elevations/ElevationsTab'
import { P, FONT } from './parts'
import { Icon } from '../Icon'
import { useCanvasStore } from '../../store/useCanvasStore'
import { LaneCard } from '../LaneCard'
import { usePbElev, closePbElevation } from '../PushbackElevation'

/* (panels-simple) BOM and Elevation open as a window over the plan, to the left of the right panel (its right edge 8 px
   before the panel's left edge, its top at the panel's), never over the panel; ✕ or Esc closes it. Neither opening nor
   closing it touches the selection or the view (no panel button may lose the selection). */
const PANEL_RIGHT = 16 + 240 + 8
const TITLE = { bom: 'BOM', elevation: 'Elevations', details: 'Details' }
export function PanelWindow() {
  const raw = usePanel(s => s.win)
  const win = raw && typeof raw === 'object' ? raw.kind : raw
  const detailObj = useCanvasStore(s => (raw && raw.kind === 'details' ? s.objects.find(o => o.id === raw.id) : null))
  // the push-back's wide elevation (studio/PushbackElevation.jsx) takes the same place: one of the two at a time — the
  // newer one closes the other (a Details window's Elevation, the Elevations window's Side by side)
  const pbId = usePbElev(s => s.id)
  useEffect(() => { if (pbId) closeWindow() }, [pbId])
  useEffect(() => { if (win) closePbElevation() }, [win, raw])
  useEffect(() => {
    if (!win) return
    // Esc closes it — taken before the canvas's keys, not while a field in it is being typed in or a list is open
    const key = (e) => {
      if (e.key !== 'Escape') return
      const a = document.activeElement
      if (a && a.closest?.('[data-panel-window]') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return
      if (document.querySelector('[data-size-list], [data-popover]')) return
      // a dialog opened over it (Manage setups, a confirm) takes its own Esc
      if ([...document.querySelectorAll('[role=dialog]')].some(d => !d.closest('[data-panel-window]'))) return
      e.stopImmediatePropagation(); closeWindow()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [win])
  if (!win || (win === 'details' && !detailObj)) return null
  const wide = win === 'elevation'
  return (
    <div className="st-island" role="dialog" aria-label={`${TITLE[win]} window`} data-panel-window={win} data-card-dark
      style={{ right: PANEL_RIGHT, top: 76, width: wide ? 'min(720px, calc(100vw - 360px))' : 'min(460px, calc(100vw - 360px))', height: wide ? 'calc(100vh - 152px)' : undefined,
        maxHeight: 'calc(100vh - 152px)', flexDirection: 'column', alignItems: 'stretch', overflow: 'hidden', borderRadius: 12, zIndex: 150 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 10px 6px 14px', flexShrink: 0 }}>
        <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: P.strong, fontFamily: FONT }}>{TITLE[win]}</span>
        <button type="button" aria-label={`Close ${TITLE[win]}`} title="Close (Esc)" onClick={closeWindow} className="st-hov"
          style={{ width: 28, height: 28, border: 0, borderRadius: 6, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <Icon name="Close" size={16} color={P.muted} />
        </button>
      </div>
      <div style={{ flex: wide ? 1 : '0 1 auto', minHeight: 0, overflowY: wide ? 'hidden' : 'auto', display: 'flex', flexDirection: 'column' }}>
        {win === 'details' ? <div data-details-window={detailObj.id} style={{ padding: '0 0 8px' }}><LaneCard obj={detailObj} /></div> : win === 'bom' ? <BomTab /> : <div role="tabpanel" aria-label="Elevations" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}><ElevationsTab /></div>}
      </div>
    </div>
  )
}
