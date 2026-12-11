import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TextSizePanel } from './textSizeCard'
import { POP_GAP } from './Popover'
import { useCanvasStore } from '../store/useCanvasStore'
import { generateBlocked } from '../utils/sectionEdit'
import { regenBuilding } from '../generate/regenerate'
import { useShallow } from 'zustand/react/shallow'
import { useLayoutCheck, runLayoutCheck, checkLabel, exportWithCheck, shownCheck } from '../utils/layoutCheck'
import { ExportCheckDialog } from '../components/RightPanel/LayoutCheckPanel'
import { RulesPanel } from '../components/Rules/RulesPanel'
import { LayoutMenu, doZoom } from '../components/Toolbar/TopBar'
import { GeneratePanel } from '../components/Generate/GeneratePanel'
import { useColumnCheck } from '../generate/useColumnCheck'
import { useElevView, setShowColors } from '../utils/elevationDraw'
import { useViewPrefs, fitRef, CARD_W } from './viewPrefs'
import { TallyHost } from './TallyDrawer'
import { SetupsEditorHost } from './SetupsEditor'   // (bom-setups)
import { useShownTallyH, TALLY_BOTTOM, TALLY_ISLAND_GAP, ISLAND_H, TALLY_CARD_GAP } from './tally'
import { Icon } from './Icon'
import { SummaryCard, Dots, useLiveProblems, ChecksPopup } from './panel/SummaryCard'
import { PropsCard } from './panel/PropsCard'
import { PanelWindow } from './panel/PanelWindow'
import { openList, usePanel, closeList } from './panel/panelState'
import { Toggle } from './cardParts'
import { lineNumbering, setLineNumbering } from '../utils/lineNames'
import { LayerBody } from '../components/RightPanel/LayerPanel'
import { useHelp, toggleHelp, closeHelp, HelpBody } from './HelpCard'
import { useClearanceView, setShowClearances } from '../canvas2/clearanceView'
import { T_FS, T_FW } from './type.js'
import { PushbackElevationPanel } from './PushbackElevation'   // (pb-round 5)

/* The Studio frame (STUDIO.md §1; every value from design/studio/Studio.dc.html, screen C1; round2: design/round2-final.png):
   the canvas fills the window and these islands float on it — top-left (logo, project name ▾, Auto-saved), the left
   bar's foot (Generate / Regenerate, Export — round2: was the top-right bar, gone), the right panel (240 wide, from the
   top down to just above the bottom-right bar, then it scrolls inside; Summary and Properties, or Generate), bottom-left
   (Hub, zoom, then Undo and Redo) and bottom-right (exactly the panel's width, its right edge on the panel's: View, Text,
   Layers as icons, Check with its dots, ?). The rail, its flyout and the tool pill (with Fit after Sections) are the
   library's (components/LeftPanel/FloatingToolbar.jsx, studio mode). */

const RACK = /^rack_/

/* a transparent island button: 32 (top bar) or 30 (bottom bars) square or padded, radius 6 */
const ghost = (extra) => ({ border: 0, borderRadius: 6, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', ...extra })

function TopLeft({ onHub }) {
  const name = useCanvasStore(s => s.currentFilename)
  const [menu, setMenu] = useState(false)
  const rules = useViewPrefs(s => s.rulesOpen), setRules = useViewPrefs.getState().setRulesOpen
  const wrap = useRef(null), menuBtn = useRef(null)
  useEffect(() => {
    if (!menu) return
    const down = (e) => { if (!wrap.current?.contains(e.target)) setMenu(false) }
    const key = (e) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [menu])
  const menuAt = (el) => { const r = el?.getBoundingClientRect(); return r ? { left: r.left, top: r.bottom + POP_GAP } : { left: 120, top: 66 } }
  return (
    <div ref={wrap}>
      <div className="st-island" data-island="top-left" style={{ left: 16, top: 16, height: 44, gap: 10, padding: '0 12px 0 14px' }}>
        <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 0l6 6-6 6-6-6z" fill="#7BD3A4" /></svg>
        <span style={{ fontWeight: T_FW.title, fontSize: T_FS.title }}>Trace</span>
        <span style={{ width: 1, height: 18, background: '#3A403C' }} />
        <button ref={menuBtn} type="button" aria-haspopup="menu" aria-expanded={menu} aria-label="Layout menu" onClick={() => setMenu(m => !m)}
          style={ghost({ height: 30, gap: 6, padding: '0 8px', fontSize: T_FS.value, fontWeight: T_FW.value, color: '#E8EAE6' })}>
          {name || 'Untitled layout'}<Icon name="Chevron" size={12} color="#9AA29C" />
        </button>
        <span style={{ height: 22, padding: '0 8px', display: 'flex', alignItems: 'center', borderRadius: 6, background: '#2A2F2C', color: '#9AA29C', fontSize: T_FS.value, fontWeight: T_FW.value }}>Auto-saved</span>
      </div>
      {/* (d1-bar, Rule 9) attached to its button: directly below it, left-aligned with it */}
      {menu && <LayoutMenu style={menuAt(menuBtn.current)} onClose={() => setMenu(false)} onRules={() => setRules(true)} onHub={onHub} />}
      {rules && <RulesPanel onClose={() => setRules(false)} />}
    </div>
  )
}

/* (panels-simple) Check's dots: the whole layout's errors, warnings and notes, as the Summary card shows them (always the
   whole layout); a dot opens the list of its colour */
function CheckDots({ onDot }) {
  const p = useLiveProblems()
  if (!p) return null
  const all = { errors: p.errors || [], warnings: p.warnings || [], notes: p.reminders || [] }
  if (!all.errors.length && !all.warnings.length && !all.notes.length) return null
  return <span data-check-dots style={{ display: 'flex', alignItems: 'center', gap: 4, paddingRight: 4 }}><Dots p={all} onDot={onDot} /></span>
}

/* (round2 — move only) Generate / Regenerate and Export: the foot of the left bar — the rail's column, just above the
   bottom-left bar (was the top-right bar, removed). Their own icon, text, colour and size, as they were. */
function LeftActions() {
  const { exportAsPDF, hasRacks } = useCanvasStore(useShallow(s => ({ exportAsPDF: s.exportAsPDF, hasRacks: s.objects.some(o => RACK.test(o.type || '')) })))
  // 2 or more sections in the building: Generate is off — each section is filled with Fill racking (STUDIO.md §7a Sections)
  const blocked = useCanvasStore(s => generateBlocked(s.objects, regenBuilding(s.objects, s.selectedIds)))
  const card = useViewPrefs(s => s.card)
  /* STUDIO.md §7: "Generate" on an empty plan, "Regenerate" when racks exist */
  const genLabel = hasRacks ? 'Regenerate' : 'Generate'
  return (
    <div className="st-island" data-island="left-actions" style={{ left: 16, bottom: 'calc(68px + var(--tally-lift, 0px))', flexDirection: 'column', alignItems: 'stretch', gap: 4, padding: 6 }}>
      <button type="button" aria-label={genLabel} aria-pressed={card === 'generate'} disabled={!!blocked} title={blocked || undefined} onClick={() => useViewPrefs.getState().setCard(card === 'generate' ? 'tabs' : 'generate')}
        style={ghost({ height: 32, padding: '0 10px', fontSize: T_FS.value, fontWeight: T_FW.value, color: '#E8EAE6', gap: 6 })}>
        <Icon name="Generate" active />{genLabel}
      </button>
      <ExportCheckDialog onExport={exportAsPDF} />
      <button type="button" className="st-primary" title="Export PDF" onClick={() => exportWithCheck(useCanvasStore, exportAsPDF)}
        style={{ height: 32, padding: '0 14px', border: 0, borderRadius: 6, background: '#7BD3A4', color: '#0F2A1F', fontSize: T_FS.button, fontWeight: T_FW.button }}>Export</button>
    </div>
  )
}

/* (panels-simple) The right panel: 240 wide — the Summary card always, the Properties card under it while something is
   selected (studio/panel — design/full.png, checks.png); no tabs (BOM and Elevation open as a window over the plan:
   studio/panel/PanelWindow.jsx). Generate replaces both while it is open. (round2) From the top (16) down to just above
   the bottom-right bar (8 px over it; the Tally drawer open: 12 px over the bar standing on it), then it scrolls inside. */
export const PANEL_W = 240
export const PANEL_TOP = 16
function RightCard() {
  const card = useViewPrefs(s => s.card)
  const tallyH = useShownTallyH()
  const maxHeight = tallyH ? `calc(100vh - ${PANEL_TOP + TALLY_BOTTOM + tallyH + TALLY_ISLAND_GAP + ISLAND_H + TALLY_CARD_GAP}px)` : 'calc(100vh - 84px)'
  if (card === 'generate') return (
    <div className="st-island" aria-label="Right panel" data-island="right-card" style={{ right: 16, top: PANEL_TOP, width: CARD_W, maxHeight, flexDirection: 'column', alignItems: 'stretch', overflow: 'hidden' }}>
      <div data-card-dark style={{ flex: '0 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {/* C4: its X and Cancel go back to the panel */}
        <GeneratePanel embedded onClose={() => useViewPrefs.getState().setCard('tabs')} />
      </div>
    </div>
  )
  return (
    <div aria-label="Right panel" data-island="right-card" data-card-dark className="st-panel-col"
      style={{ position: 'absolute', right: 16, top: PANEL_TOP, width: PANEL_W, maxHeight, zIndex: 20, display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', overflowX: 'hidden', pointerEvents: 'auto' }}>
      <SummaryCard />
      <PropsCard />
    </div>
  )
}


function BottomLeft({ onHub }) {
  const zoom = useCanvasStore(s => s.zoom)
  const { undo, redo } = useCanvasStore(useShallow(s => ({ undo: s.undo, redo: s.redo })))
  return (
    <div className="st-island" data-island="bottom-left" style={{ left: 16, bottom: 'calc(20px + var(--tally-lift, 0px))', height: 40, gap: 2, padding: '0 4px' }}>
      <button type="button" title="Back to hub" onClick={onHub} style={ghost({ height: 30, padding: '0 10px', fontSize: T_FS.value, fontWeight: T_FW.value, color: '#C9CEC9' })}>Hub</button>
      <span style={{ width: 1, height: 18, background: '#3A403C' }} />
      <button type="button" aria-label="Zoom out" onClick={() => doZoom(0.85)} style={ghost({ width: 30, height: 30, color: '#C9CEC9', fontSize: T_FS.value, fontWeight: T_FW.value })}>−</button>
      <span aria-label="Zoom" style={{ width: 44, textAlign: 'center', fontFamily: "'JetBrains Mono', monospace", fontSize: T_FS.value, fontWeight: T_FW.value, color: '#E8EAE6' }}>{Math.round(zoom * 100)}%</span>
      <button type="button" aria-label="Zoom in" onClick={() => doZoom(1.18)} style={ghost({ width: 30, height: 30, color: '#C9CEC9', fontSize: T_FS.value, fontWeight: T_FW.value })}>+</button>
      {/* (round2 — move only) Undo and Redo, after the zoom with a thin divider (were in the top-right bar) */}
      <span style={{ width: 1, height: 18, background: '#3A403C', margin: '0 4px' }} />
      <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" onClick={undo} style={ghost({ width: 32, height: 32 })}><Icon name="Undo" /></button>
      <button type="button" aria-label="Redo" title="Redo (Ctrl+Y)" onClick={redo} style={ghost({ width: 32, height: 32 })}><Icon name="Redo" /></button>
    </div>
  )
}

/* A small card over the bottom-right island (Layers, the shortcut sheet): closed by a click outside it and its button
   (`wrap`), or Esc — Esc is the card's alone while it is open (taken before the canvas's keys). */
function useCloses(open, close, wrap, keep = '') {
  useEffect(() => {
    if (!open) return
    // (d1-bar) a press in a list or popover its fields opened (portalled over the canvas — studio/Popover.jsx) is not outside
    const down = (e) => { if (!wrap.current?.contains(e.target) && !e.target.closest?.('[data-size-list], [data-popover]' + keep)) close() }
    // (Esc with a Text size list or a popover open — the Checks popup's Rules list — closes the list only)
    const key = (e) => { if (e.key === 'Escape') { if (document.querySelector('[data-size-list], [data-popover]')) return; e.stopImmediatePropagation(); close() } }
    document.addEventListener('mousedown', down); window.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('mousedown', down); window.removeEventListener('keydown', key, true) }
  }, [open]) // eslint-disable-line
}
/* the cards above the bottom-right island: dark island style, radius 10, right-aligned with it (the shortcut sheet) */
const overIsland = (extra) => ({ right: 16, bottom: 'calc(68px + var(--tally-island-lift, 0px))', flexDirection: 'column', alignItems: 'stretch', borderRadius: 10, ...extra })
/* (round2 — design/round2-final.png frames 1–3; was labels-cad's "always to the left") The View, Text, Layers and Check
   popups: their bottom edge 8 px above the bottom bars; straight UP over the bottom-right bar, right edges aligned, when
   the space between the right panel's bottom and the bar is empty enough to hold them (a short panel, nothing selected);
   otherwise to the LEFT of the right panel, their right edge 8 px before its left edge — never over the panel or the
   centre tool bar. Placed from the panel and the bar as drawn now, and again as they change (a selection grows the panel). */
const BAR_GAP = 8
export function barPopupPlace(bar, card, h, vw) {
  const shown = card && card.width > 0 && card.height > 0
  const up = !shown || bar.top - BAR_GAP - h >= card.bottom + BAR_GAP
  const right = Math.round(up ? Math.max(16, vw - bar.right) : Math.max(16, vw - card.left + BAR_GAP))
  return { up, right }
}
function BarPopup({ label, width, children, style }) {
  const ref = useRef(null)
  const [at, setAt] = useState(null)
  useLayoutEffect(() => {
    let raf = 0
    const place = () => {
      const el = ref.current, bar = document.querySelector('[data-island="bottom-right"]')
      if (el && bar) {
        const card = document.querySelector('[data-island="right-card"]')
        const c = card && card.getClientRects().length ? card.getBoundingClientRect() : null
        const p = barPopupPlace(bar.getBoundingClientRect(), c, el.offsetHeight, window.innerWidth)
        setAt(a => (a && a.up === p.up && a.right === p.right ? a : p))
      }
      raf = requestAnimationFrame(place)
    }
    place()
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div ref={ref} className="st-island" role="dialog" aria-label={label} data-card-dark data-bar-popup={at ? (at.up ? 'up' : 'left') : undefined}
      style={overIsland({ right: at ? at.right : 16, width, padding: 8, gap: 2, maxHeight: 'calc(100vh - 84px - var(--tally-island-lift, 0px))', overflowY: 'auto', visibility: at ? 'visible' : 'hidden', ...style })}>
      {children}
    </div>
  )
}

/* The bottom-right bar (round2 — design/round2-final.png frame 1): exactly the right panel's width, its right edge on the
   panel's — View · Text · Layers as icons (the name on hover), Check (its check mark and the whole layout's dots), ?.
   (Fit moved to the tool pill, after Sections.) Text opens the Text panel — one text size per label type, with Reset
   (studio/textSizeCard.jsx); View the display switches — Automatic and Your dimensions, Flue dimensions, Column
   clearances, Checks, Elevation colours, Section names, Row numbers (each remembered as before); Layers each layer's show
   toggle and padlock; Check the Checks popup (panel/SummaryCard.jsx ChecksPopup — the only place for checks). The same
   icon again, a click outside or Esc closes each (BarPopup places them). While the Tally drawer is open the bar stands 12px
   above the drawer's top edge (--tally-island-lift: TallyDrawer.jsx), its popups with it. */
function BottomRight() {
  const showAisles = useCanvasStore(s => s.showAisles ?? true)
  const toggleAisles = useCanvasStore(s => s.toggleAisles)
  const { showMarks, setShowMarks } = useColumnCheck()
  const showColors = useElevView(s => s.showColors)
  const colClear = useClearanceView(s => s.show)
  const { userDims, setUserDims, flueDims, setFlueDims } = useViewPrefs(useShallow(s => ({ userDims: s.userDims, setUserDims: s.setUserDims, flueDims: s.flueDims, setFlueDims: s.setFlueDims })))   // (dimensions C; PP: flues)
  const { sectionNames, setSectionNames, rowLabels, setRowLabels } = useViewPrefs(useShallow(s => ({ sectionNames: s.sectionNames, setSectionNames: s.setSectionNames, rowLabels: s.rowLabels, setRowLabels: s.setRowLabels })))
  const [view, setView] = useState(false), [layers, setLayers] = useState(false), [text, setText] = useState(false)
  const numbering = useCanvasStore(s => lineNumbering(s.elevations))
  const help = useHelp(s => s.open)
  /* Check: the Checks popup (the whole layout's list; a dot, the list of its colour); again, or a click outside, or Esc
     folds it (closeList: the view goes back to where it was) */
  const T = useCanvasStore(s => s.elevations)
  const result = shownCheck(useLayoutCheck(s => s.result), T)
  const checks = usePanel(s => s.open)
  const check = (filter = null) => {
    const p = usePanel.getState()
    if (p.open && (filter == null || filter === p.filter)) { closeList(useCanvasStore); return }
    openList(useCanvasStore, p.open && !p.all ? { filter, scope: p.scope } : { all: true, filter })
  }
  const viewWrap = useRef(null), layersWrap = useRef(null), helpWrap = useRef(null), textWrap = useRef(null), checkWrap = useRef(null)
  useCloses(view, () => setView(false), viewWrap)
  useCloses(text, () => setText(false), textWrap)
  useCloses(layers, () => setLayers(false), layersWrap)
  // (the Summary card's "Back to …" — the double-clicked problem's way back — is part of the list: it keeps it open)
  useCloses(checks, () => closeList(useCanvasStore), checkWrap, ', [data-panel-back]')
  useCloses(help, closeHelp, helpWrap)
  const tog = (on) => ({ height: 30, padding: '0 10px', border: 0, borderRadius: 6, background: on ? '#2E4A3C' : 'transparent', color: on ? '#7BD3A4' : '#C9CEC9', fontSize: T_FS.value, fontWeight: T_FW.value })
  const ico = (on) => ({ ...tog(on), width: 28, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 })
  const sw = (label, on, onClick, title) => (
    <div key={label} title={title} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, height: 30, padding: '0 6px', fontSize: T_FS.value, fontWeight: T_FW.value, color: '#E8EAE6' }}>
      <span>{label}</span><Toggle on={on} onClick={onClick} label={label} />
    </div>
  )
  return (
    <div className="st-island" data-island="bottom-right" style={{ right: 16, bottom: 'calc(20px + var(--tally-island-lift, 0px))', width: PANEL_W, height: 40, gap: 2, padding: '0 4px', justifyContent: 'space-between' }}>
      {/* View: the display switches (STUDIO.md §1) */}
      <span ref={viewWrap} style={{ display: 'flex' }}>
        <button type="button" aria-label="View" title="View" aria-haspopup="dialog" aria-expanded={view} aria-pressed={view} onClick={() => setView(o => !o)} style={ico(view)}><Icon name="View" kind="extra" active={view} /></button>
        {view && (
          <BarPopup label="View card" width={232}>
            {/* (dimensions C) every automatic dimension — aisles, walls to rows, flues, cross-aisles (was: Aisle labels) */}
            {sw('Automatic dimensions', showAisles, toggleAisles, 'The gaps between rows, from the walls, the flues and the cross-aisles')}
            {sw('Your dimensions', userDims, () => setUserDims(!userDims), 'The dimensions placed with the Dimension tool')}
            {sw('Flue dimensions', flueDims, () => setFlueDims(!flueDims), 'Every flue between back-to-back rows (off: only a flue below its minimum, or the selected row’s)')}
            {sw('Column clearances', colClear, () => setShowClearances(!colClear), "Every column's clear distance from its faces to the nearest rack")}
            {sw('Checks', showMarks, () => setShowMarks(!showMarks))}
            {sw('Elevation colours', showColors, () => setShowColors(!showColors))}
            {sw('Section names', sectionNames, () => setSectionNames(!sectionNames), "The sections' legend — each section's colour and name, outside the building at its bottom-left")}
            {sw('Row numbers', rowLabels, () => setRowLabels(!rowLabels), 'The row numbers R1, R2 … at the row starts')}
            {/* the rack lines' numbering (utils/lineNames.js), saved with the layout — greyed while Row numbers is off
                (legend round: moved here from the BOM tab) */}
            <div data-view-numbering aria-disabled={!rowLabels} title={rowLabels ? 'Continuous: R1 … across the layout · Per section: each section from R1' : 'Turn Row numbers on to choose'}
              style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', height: 30, padding: '0 6px 0 30px', fontSize: T_FS.value, fontWeight: T_FW.value, whiteSpace: 'nowrap', opacity: rowLabels ? 1 : 0.4, pointerEvents: rowLabels ? 'auto' : 'none' }}>
              {/* a sub-row of Row numbers (legend polish): a tree branch — 1px, the dividers' grey — drops from under its label and
                  turns right into this row (1.5px, a little lighter than the text, its corner rounded); the choices 8px after its end,
                  at the row labels' size, the one in force in the green accent, a dot between */}
              <svg aria-hidden data-numbering-branch width={12} height={22} viewBox="0 0 12 22" style={{ position: 'absolute', left: 10, top: -7, overflow: 'visible' }}>
                <path d="M0.75 0 V15.25 A6 6 0 0 0 6.75 21.25 H12" fill="none" stroke="#6E756F" strokeWidth={1.5} strokeLinecap="round" />
              </svg>
              <span role="group" aria-label="Line numbering" style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                {[['continuous', 'Continuous'], ['section', 'Per section']].map(([v, label], i) => (
                  <span key={v} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {i > 0 && <span aria-hidden style={{ width: 3, height: 3, borderRadius: 2, background: '#4A514D' }} />}
                    <button type="button" aria-label={label} aria-pressed={numbering === v} disabled={!rowLabels} onClick={() => setLineNumbering(useCanvasStore, v)}
                      style={{ padding: 0, border: 0, background: 'transparent', cursor: 'pointer', whiteSpace: 'nowrap', fontSize: T_FS.value, fontWeight: T_FW.value, color: numbering === v ? '#7BD3A4' : '#9AA29C' }}>{label}</button>
                  </span>
                ))}
              </span>
            </div>
          </BarPopup>
        )}
      </span>
      {/* Text: the label types' text sizes (CLAUDE.md Rule 8 — the CAD text model; studio/textSizeCard.jsx) */}
      <span ref={textWrap} style={{ display: 'flex' }}>
        <button type="button" aria-label="Text" title="Text" aria-haspopup="dialog" aria-expanded={text} aria-pressed={text} onClick={() => setText(o => !o)} style={ico(text)}><Icon name="Text" kind="object" active={text} /></button>
        {text && <BarPopup label="Text card" width={248}><TextSizePanel /></BarPopup>}
      </span>
      {/* Layers: each layer's show toggle and padlock (STUDIO.md §1) */}
      <span ref={layersWrap} style={{ display: 'flex' }}>
        <button type="button" aria-label="Layers" title="Layers" aria-haspopup="dialog" aria-expanded={layers} aria-pressed={layers} onClick={() => setLayers(o => !o)} style={ico(layers)}><Icon name="Layers" kind="extra" active={layers} /></button>
        {layers && <BarPopup label="Layers card" width={232} style={{ gap: 0 }}><LayerBody /></BarPopup>}
      </span>
      {/* Check: its check mark and the whole layout's dots (a dot opens the list of its colour) — one pressed pill */}
      <span ref={checkWrap} style={{ display: 'flex' }}>
        <span data-check-btn style={{ display: 'flex', alignItems: 'center', height: 30, borderRadius: 6, background: checks ? '#2E4A3C' : 'transparent' }}>
          <button type="button" aria-label={checkLabel(result)} title="Check — every problem in the layout; nothing is changed" aria-haspopup="dialog" aria-expanded={checks} aria-pressed={checks} onClick={() => check()}
            style={{ ...ico(false), background: 'transparent' }}><Icon name="Check" active={checks} /></button>
          <CheckDots onDot={(f) => check(f)} />
        </span>
        {checks && <BarPopup label="Checks" width={280} style={{ padding: 12 }}><ChecksPopup /></BarPopup>}
      </span>
      {/* ?: every mouse and key action (studio/HelpCard.jsx); the ? key the same */}
      <span ref={helpWrap} style={{ display: 'flex' }}>
        <button type="button" aria-label="Shortcuts" title="Shortcuts (?)" aria-haspopup="dialog" aria-expanded={help} aria-pressed={help} onClick={toggleHelp} style={ico(help)}>?</button>
        {help && (
          <div className="st-island" data-card-dark style={overIsland({ width: 420, maxHeight: 'calc(100vh - 160px)', overflow: 'hidden' })}>
            <HelpBody />
          </div>
        )}
      </span>
    </div>
  )
}

export function StudioFrame({ onHub }) {
  return (
    <>
      <TopLeft onHub={onHub} />
      <LeftActions />
      <RightCard />
      <PanelWindow />
      <BottomLeft onHub={onHub} />
      <BottomRight />
      <TallyHost />
      <SetupsEditorHost />
      <PushbackElevationPanel />
    </>
  )
}
