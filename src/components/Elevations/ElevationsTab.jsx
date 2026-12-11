import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../../studio/Icon'   // the Studio icon set (STUDIO.md §9); no Lucide in the card
import { C, MONO, fieldBox, InlineField, Note, Btn, IconBtn } from '../../studio/cardParts'
import { textOwnsKey } from '../../utils/typing'
import { layoutSpec } from '../../generate/sizingLayout'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../../store/useCanvasStore'
import { typeById, typeIdAt, legendCounts, sprinklerClearance, isBeamRack, beamFace, sidesOf, frameDepthNote, frameNeededFor } from '../../utils/elevations'
import { lengthsByType, ftInDash, parseFtIn } from '../../utils/elevationDrawing'
import { useUnits, parseLengthAs } from '../../utils/units'   // (units-2)
import { tint } from '../../utils/elevationDraw'
import { useElevEditor } from '../../utils/elevEditor'
import { useRules } from '../../rules/useRules'
import { useElevTab, nameOf, assignSelected, recolorElevation, duplicateElevation, deleteElevation, defaultElevation, removeUnused, rowSideCells, startNew, startEdit, editDraft, cancelEdit, saveEdit, draftTable, sameElevation, frameDepthFor, deepenRows, startSheet, startFull, sheetValue, typePallet, typeCeiling, saveTyped, useElevSplit, setElevSplit, resetElevSplit, SPLIT_MIN, SPLIT_MAX } from '../../utils/elevTab'
import { projectOf, ceilingFor, palletFor, openSetup, previewName, advancedOf, ASSUMED_CLEAR_IN } from '../../utils/project'
import { bayLedger } from '../../utils/bayLedger'
import { ElevationDrawing, elevFullOpen } from './ElevationDrawing'
import { useShownTallyH, TALLY_BOTTOM, TALLY_ISLAND_GAP, ISLAND_H, TALLY_CARD_GAP } from '../../studio/tally'
import { T_FS, T_FW, T_HEADING } from '../../studio/type.js'
import { C as SX, SHADOW, CX, LINE_W, ICON, STATE, SPACE } from '../../theme/style.js'
import { PushbackSheet, StyleRows, StyleView, rackStyles, usePbPick } from '../../studio/PushbackElevation'   // (pb-round2 2; pb-round3 5)

/* ── The Elevations tab (STUDIO.md §5, §7; design/studio/Studio.dc.html panels "elev" C2 and "edit" C3) ─────────────
   In the 300 wide right card, under its Properties | Elevations segment:
   1. The SHEET — white, a 14px #EFEEE9 grid, radius 8 — with the drawing on it and nothing else (no buttons on
      the drawing, except in edit on the sheet, C21). The list's drawing is read-only; beams drag only in the editor, into its draft — an elevation used by
      325 bays changes only through Save. Its height: the mockup's (420 under the list, 290 over the editor), shortened
      so the list or the form below still fits a short window; once the grab handle under it is dragged, the user's
      share of the card (utils/elevTab.js), double-click back to the mockup's.
   2. Below it, swapped in place:
      A) the LIST (C2): "In this layout" with Depth and Full screen (inset 28h) on the right; a 48h row per elevation —
         colour, name, a sub line (ceiling · beam if not the default · bays), DEFAULT, the pencil (24×24) and More (Full
         edit, colour, duplicate, set as default, remove unused, delete); a click picks it for the drawing (active fill).
         Apply to N selected rows (primary; "Select rows to apply", dimmed, with none) and New (ghost).
      B) EDIT ON THE SHEET (C21, the pencil): the list collapses to that row (✕ Cancel, a 24h Save, the hint), the sheet
         grows (560 at 900 tall); beams drag (snapping to Project settings → Uprights → Hole pitch), a click on a blue
         value types it, + Add level, −. Save is one undo step; Esc cancels.
      C) the EDITOR (C3, New or More → Full edit): every value typed — Name, Ceiling, the Pallet box (Depth · Width ·
         Height · Weight) and the Rack box (Frame depth and Beam length from the rows, read-only; Beam size), the frame
         warning inside the Rack box with its Set to N″. A typed ceiling or pallet takes the project's entry with those
         values, else Save adds one. Only this form scrolls; the footer is pinned: Cancel and Save elevation — ONE save,
         one undo step. The sheet above follows the draft as it is edited.
   One drawing everywhere (no Simple | Detailed); Fit is a double-click on empty sheet. */

const store = useCanvasStore
const HANDLE = 12                 // the grab handle under the sheet (px)
const SHEET_LIST = 420, SHEET_EDIT = 290   // the mockup's sheet heights (C2, C3)
const LIST_MIN = 252              // under the sheet in the list: caption 34 + three 48h rows (gap 4) + footer 44 + padding
const EDIT_MIN = 220              // under the sheet in the editor: the header, Name and Ceiling at least, and the footer
const SHEET_MIN = 120
const SHEET_EDITING = 560        // C21: the sheet grown while its elevation is edited on it (at 900 tall)
const ROW_MIN = 110               // under it: the row (48), the hint and the paddings
const ASSUMED_FT = Math.round(ASSUMED_CLEAR_IN / 12)
const caption = { ...T_HEADING }
const link = { background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', textDecoration: 'underline', fontSize: 'inherit', fontFamily: 'inherit' }
const inset28 = (on) => ({ height: 28, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 6, border: 0, borderRadius: 6, background: on ? C.active : C.inset, color: on ? C.accent : C.text, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer', flexShrink: 0 })
/* the mockup's plain glyphs (a chevron, an arrow, a plus — STUDIO.md §9 draws no box icon for these) */
const Arrow = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
/* Back: §9's Chevron, turned to point back */
const Back = () => <Icon name="Chevron" size={14} color="currentColor" style={{ transform: 'rotate(90deg)' }} />
const Plus = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>

/** The beam length an elevation is drawn at (read-only) → { entry, from }: the selected row's own (its most common
 *  bay), else the most common length among the elevation's bays, else 8'. */
function beamEntry(objects, T, t, selectedIds) {
  const r0 = objects.find(isBeamRack)
  const base = { beamIn: 96, depthIn: r0?.depthIn ?? 42, pair: r0?.type === 'rack_double_row', flueIn: r0?.flueSpaceIn ?? 9, palletWIn: r0?.palletWIn ?? 40, parentId: r0?.parentId ?? null }
  const sel = objects.find(o => o.id === selectedIds?.[0] && isBeamRack(o))
  if (sel?.beams?.length) {
    const n = new Map(); for (const b of sel.beams) n.set(b, (n.get(b) || 0) + 1)
    const beamIn = [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
    return { entry: { beamIn, depthIn: sel.depthIn ?? 42, pair: sel.type === 'rack_double_row', flueIn: sel.flueSpaceIn ?? 9, palletWIn: sel.palletWIn ?? 40, parentId: sel.parentId ?? null }, from: 'the selected row' }
  }
  const used = t ? lengthsByType(objects, T, typeIdAt).get(t.id) || [] : []
  return used[0] ? { entry: used[0], from: 'the most common among its bays' } : { entry: base, from: null }
}
/** The racks carrying elevation `id` somewhere. */
const racksUsing = (objects, T, id) => objects.filter(r => isBeamRack(r) && Array.from({ length: sidesOf(r) }, (_, s) => s).some(s => r.beams.some((_, b) => typeIdAt(r, b, s, T) === id)))

/** Depth (the side view — the drawing's own Front | Side) and Full screen: the list's caption row, the editor's header. */
function SheetButtons({ view, onFull }) {
  const side = view === 'side'
  return (
    <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
      <button type="button" className={side ? undefined : 'st-hov'} aria-pressed={side} title={side ? 'Back to the front view' : 'The side view: the depth of the frame'} onClick={() => useElevTab.setState({ view: side ? 'front' : 'side' })} style={inset28(side)}>Depth<Arrow /></button>
      <button type="button" className="st-hov" aria-label="Full screen" title="Full screen (Esc closes)" onClick={onFull} style={{ ...inset28(false), width: 28, padding: 0, justifyContent: 'center' }}><Icon size={ICON.card} name="Full screen" color="currentColor" /></button>
    </span>
  )
}

/** A row's menu: Full edit (C3 on this elevation), colour, duplicate, set as default, remove unused, delete. Portalled to the themed
 *  root at the top z-index and placed from the row's screen rect — over the drawing and everything else, never
 *  clipped; below the row, flipped above it near the bottom of the window. The layout menu's look (C14). */
const MENU_W = 240, MENU_H = 250
const menuRow = { height: 34, display: 'flex', alignItems: 'center', gap: 10, padding: '0 10px', border: 0, borderRadius: 6, background: 'transparent', fontSize: T_FS.value, fontWeight: T_FW.value, color: C.text, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', width: '100%' }
const menuLine = <span style={{ height: 1, background: C.divider, margin: '4px 6px' }} />
function RowMenu({ t, T, anchor, onClose, onDelete }) {
  const ref = useRef(null)
  const host = document.querySelector('[data-theme]') || document.body
  const r = anchor.getBoundingClientRect()
  const left = Math.max(8, Math.min(r.right - MENU_W, window.innerWidth - MENU_W - 8))
  const pos = r.bottom + 6 + MENU_H > window.innerHeight - 8 ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }
  useEffect(() => {
    // a press outside closes it (the row's More toggles it); so do a scroll or a resize (it would float off its row)
    const d = (e) => { if (ref.current && !ref.current.contains(e.target) && !anchor.contains(e.target)) onClose() }
    const away = (e) => { if (!(e.target instanceof Node && ref.current?.contains(e.target))) onClose() }
    window.addEventListener('pointerdown', d, true); window.addEventListener('scroll', away, true); window.addEventListener('resize', onClose)
    return () => { window.removeEventListener('pointerdown', d, true); window.removeEventListener('scroll', away, true); window.removeEventListener('resize', onClose) }
  }, [onClose, anchor])
  const isDefault = t.id === T.defaultId, last = T.types.length <= 1
  const item = (label, fn, { disabled = false, danger = false } = {}) => (
    <button type="button" role="menuitem" className="st-hov" disabled={disabled} onClick={() => { fn(); onClose() }}
      style={{ ...menuRow, color: danger ? C.danger : C.text, opacity: disabled ? STATE.disabledOpacity : 1, cursor: disabled ? 'default' : 'pointer' }}><span style={{ flex: 1 }}>{label}</span></button>
  )
  return createPortal(
    <div ref={ref} role="menu" aria-label={`${nameOf(T, t)} menu`} data-card-dark style={{ position: 'fixed', left, ...pos, zIndex: 500, width: MENU_W, padding: SPACE.popupPad, borderRadius: SPACE.popupRadius, background: C.island, border: `${LINE_W.line}px solid ${SX.divider}`, boxShadow: SHADOW.float, display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-ui)' }}>
      {item('Full edit', () => startFull(store, t.id))}
      <label style={{ ...menuRow, cursor: 'default' }}><span style={{ flex: 1 }}>Colour</span><input aria-label="Elevation colour" type="color" value={tint(t.color)} onChange={e => recolorElevation(store, t.id, e.target.value)} style={{ width: 28, height: 22, padding: 0, border: 0, background: 'transparent', cursor: 'pointer' }} /></label>
      {item('Duplicate', () => duplicateElevation(store, t.id))}
      {item('Set as default', () => defaultElevation(store, t.id), { disabled: isDefault })}
      {menuLine}
      {item('Remove unused elevations', () => removeUnused(store))}
      {item('Delete', () => onDelete(t.id), { disabled: last, danger: true })}
    </div>,
    host,
  )
}

/* (pb-round2 2) The tab shows the elevation of the SELECTED rack's type: a single push-back selected — its own front and
   side views (studio/PushbackElevation.jsx PushbackSheet); nothing selected, a beam rack, anything else — the beam racks'
   elevations exactly as before. (Was: the beam racks' default elevation, whatever was selected.) */
export function ElevationsTab() {
  const pb = useCanvasStore(s => (s.selectedIds?.length === 1 ? s.objects.find(o => o.id === s.selectedIds[0] && o.type === 'rack_pushback') || null : null))
  return pb ? <PushbackSheet obj={pb} /> : <BeamElevationsTab />
}

function BeamElevationsTab() {
  const { objects, T, gridSize, selectedIds, activeBaySelection } = useCanvasStore(useShallow(s => ({ objects: s.objects, T: s.elevations, gridSize: s.gridSize || 40, selectedIds: s.selectedIds, activeBaySelection: s.activeBaySelection })))
  const { activeId, view, editing: e, made } = useElevTab()
  const { sel } = useElevEditor()
  const counts = useMemo(() => { if (!T) return new Map(); const L = bayLedger(objects, gridSize, T); return new Map(legendCounts(objects, T, (r) => L.racks.get(r.id)?.counted || null).map(x => [x.type.id, x.bays])) }, [objects, gridSize, T])
  const active = T?.types?.length ? typeById(T, activeId) || typeById(T, T.defaultId) || T.types[0] : null
  // what the drawing shows: the editor's draft (with its new ceiling / pallet), else the picked elevation
  const dT = useMemo(() => (e ? draftTable(T, e) : T), [T, e])
  const editingType = e?.id ? typeById(T, e.id) : null
  const shown = e ? { ...e.draft, id: e.id || 'draft' } : active
  const { entry } = useMemo(() => beamEntry(objects, T, e ? (editingType || e.draft) : active, selectedIds), [objects, T, e, editingType, active, selectedIds])
  const building = useMemo(() => (shown ? ceilingFor(dT, shown, objects, entry.parentId) : null), [dT, shown, objects, entry])
  const pal = shown ? palletFor(dT, shown) : null
  const shownEntry = useMemo(() => ({ ...entry, ...(pal?.faceIn ? { palletWIn: pal.faceIn } : {}), palletDIn: pal?.depthIn ?? null }), [entry, pal])
  const rowsSelected = useMemo(() => rowSideCells({ objects, selectedIds, activeBaySelection }).size, [objects, selectedIds, activeBaySelection])
  /* (pb-round3 5) the layout's other rack styles (push-backs, cantilevers …) listed under the beam rows; a click shows that
     style. With nothing picked yet and nothing selected, an elevation no rack uses gives way to the first push-back. */
  const styles = useMemo(() => rackStyles(objects, T, gridSize), [objects, T, gridSize])
  const pickKey = usePbPick(s => s.key)
  const picked = e ? null : styles.find(st => st.key === pickKey) || (pickKey == null && !selectedIds.length && !(active && counts.get(active.id) > 0) ? styles.find(st => st.kind === 'pushback') : null) || null
  const { rules } = useRules()
  const frameDepths = rules?.selective?.frameDepthsIn
  const [fullSignal, setFull] = useState(0)
  const onFull = () => setFull(n => n + 1)
  // the sheet: the mockup's height for the state, unless the user dragged the handle (their share of the card)
  const split = useElevSplit(s => s.split)
  // the room under the tabs: down to the card's limit, 76px above the window's bottom (STUDIO.md §1) — the card is as
  // tall as its content, so the room is read from the window, not from the card
  const body = useRef(null)
  const [bodyH, setBodyH] = useState(700)
  // (the Tally drawer open: the card ends above it — StudioFrame RightCard; fixes-x: the sheet sized for the room left, so
  // the list and the editor stay in the card)
  const tallyH = useShownTallyH()
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    const below = tallyH ? TALLY_BOTTOM + tallyH + TALLY_ISLAND_GAP + ISLAND_H + TALLY_CARD_GAP : 76
    const read = () => setBodyH(Math.max(200, Math.round(window.innerHeight - below - el.getBoundingClientRect().top)))
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [tallyH])
  const room = bodyH - HANDLE
  const onSheet = !!e?.sheet, full = !!e && !onSheet   // C21 (the pencil) · the C3 editor (New, Full edit)
  // C3: the form's own height, measured — the sheet gives up what the form needs to show whole (down to 200)
  const [formNeed, setFormNeed] = useState(EDIT_MIN)
  const sheetH = Math.max(SHEET_MIN, onSheet ? Math.min(SHEET_EDITING, room - ROW_MIN) : split != null ? Math.round(room * split) : full ? Math.max(Math.min(200, SHEET_EDIT), Math.min(SHEET_EDIT, room - formNeed)) : Math.min(SHEET_LIST, room - LIST_MIN))
  const holePitchIn = advancedOf(projectOf(T)).holePitchIn
  const startSplit = (ev) => {
    if (ev.button !== 0) return
    ev.preventDefault()
    const r = body.current.getBoundingClientRect()
    let raf = 0, last = null
    const move = (m) => { last = (m.clientY - r.top - HANDLE / 2) / Math.max(1, r.height - HANDLE); if (!raf) raf = requestAnimationFrame(() => { raf = 0; setElevSplit(last, { save: false }) }) }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); cancelAnimationFrame(raf); if (last != null) setElevSplit(last) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  return (
    <div ref={body} aria-label="Elevations" data-mode={full ? 'editor' : onSheet ? 'sheet' : 'list'} data-pane="open" style={{ display: 'flex', flexDirection: 'column', maxHeight: bodyH, minHeight: 0 }}>
      {/* 1. the sheet: white, 14px grid, radius 8 in every state (the list, C21, C3) — the drawing, and in edit on the sheet its handles */}
      {picked ? <StyleView style={picked} height={sheetH} /> : <div data-drawing-box data-sheet style={{ margin: '0 12px', height: sheetH, flexShrink: 0, display: 'flex', flexDirection: 'column', borderRadius: 8, overflow: 'hidden', backgroundColor: SX.white, backgroundImage: `linear-gradient(${CX.sheetGrid} 1px, transparent 1px), linear-gradient(90deg, ${CX.sheetGrid} 1px, transparent 1px)`, backgroundSize: '14px 14px' }}>
        {shown
          ? <ElevationDrawing t={shown} title={e ? previewName(dT, e.draft, e.id) : nameOf(T, shown)} entry={shownEntry} building={building} sel={e ? sel : null} sprClr={sprinklerClearance(T)} view={view} height={sheetH} controls={false} fullSignal={fullSignal}
              readOnly={!e} onCommit={e ? (next) => editDraft(store, { ...next, id: e.draft.id }, { fromDrawing: true }) : () => {}}
              sheetEdit={onSheet} holePitchIn={holePitchIn} onValue={(id, v) => sheetValue(store, id, v)}
              onEdit={!e && active ? () => startSheet(store, active.id) : null} onSave={() => saveTyped(store)} onCancel={cancelEdit}
              onView={(v) => useElevTab.setState({ view: v })} />
          : <div style={{ padding: 12, color: SX.planText, fontSize: T_FS.value, fontWeight: T_FW.value }}>No elevation yet — New below.</div>}
      </div>}

      {/* the grab handle: drag the sheet's share (30–80%), double-click back to the mockup's height */}
      <div role="separator" aria-orientation="horizontal" aria-label="Resize drawing" aria-valuemin={SPLIT_MIN * 100} aria-valuemax={SPLIT_MAX * 100} aria-valuenow={Math.round((sheetH / Math.max(1, room)) * 100)} title="Drag to resize · double-click to reset"
        onPointerDown={startSplit} onDoubleClick={resetElevSplit}
        style={{ height: HANDLE, flexShrink: 0, cursor: 'row-resize', display: 'flex', alignItems: 'center', justifyContent: 'center', touchAction: 'none' }}>
        <span aria-hidden style={{ width: 32, height: 3, borderRadius: 2, background: C.separator }} />
      </div>

      {/* 2. the list or the editor, in place */}
      <div style={{ flex: '0 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {full
          ? <Editor e={e} T={T} dT={dT} objects={objects} selectedIds={selectedIds} activeBaySelection={activeBaySelection} bays={e.id ? counts.get(e.id) || 0 : 0} building={building} sel={sel} frameDepths={frameDepths} view={view} onFull={onFull} rules={rules} onNeed={setFormNeed} />
          : onSheet
          ? <SheetRow e={e} T={T} bays={counts.get(e.id) || 0} />
          : <List T={T} active={picked ? null : active} counts={counts} made={made} rowsSelected={rowsSelected} view={view} onFull={onFull} styles={styles} pickedKey={picked?.key ?? null} />}
      </div>
    </div>
  )
}

/** "Set to 54″": the rows too shallow for the pallet deepened — on this click only, one undo step; the note then goes
 *  (the rows are deep enough). The warning box's action (STUDIO.md §2). */
function FixButton({ rows, to, label }) {
  if (!rows.length || !(to > 0)) return null
  return (
    <button type="button" aria-label={label} title={`${rows.length} row${rows.length === 1 ? '' : 's'} — one undo step`} onClick={() => deepenRows(store, rows.map(r => r.id), to)}
      style={{ height: 26, padding: '0 10px', border: 0, borderRadius: 6, background: SX.warnDotText, color: SX.warnDotBg, fontSize: T_FS.button, fontWeight: T_FW.button, cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit' }}>
      Set to {to}″
    </button>
  )
}

/* ── A) the list: choosing and assigning (C2) ────────────────────────────────────────────────────────────────────── */
function List({ T, active, counts, made, rowsSelected, view, onFull, styles = [], pickedKey = null }) {
  const [menu, setMenu] = useState(null)              // { id, el (the row) } — its menu open
  const closeMenu = useCallback(() => setMenu(null), [])
  /* (round2 9c) Delete on an elevation racks use: asked first, naming how many racks and what they take instead (the default
     — the first left when the default itself goes); one undo brings it back. Unused: deleted at once, as before. */
  const objects = useCanvasStore(s => s.objects)
  const [ask, setAsk] = useState(null)                // { id, n, name, to } — the delete being asked
  const askDelete = (id) => {
    const t = typeById(T, id); if (!t) return
    const n = racksUsing(objects, T, id).length
    if (!n) { deleteElevation(store, id); return }
    const rest = T.types.filter(x => x.id !== id), to = id === T.defaultId ? rest[0] : typeById(T, T.defaultId)
    setAsk({ id, n, name: nameOf(T, t), to: to ? nameOf(T, to) : '' })
  }
  const pr = projectOf(T), faceDefault = advancedOf(pr).beamFaceIn
  const [flash, setFlash] = useState(false)
  useEffect(() => { if (!made?.id) return; setFlash(true); const k = setTimeout(() => setFlash(false), 1600); return () => clearTimeout(k) }, [made])
  const canApply = !!rowsSelected && !!active
  const madeType = made?.id ? typeById(T, made.id) : null
  return (
    <div aria-label="Elevation list section" style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: '0 1 auto', padding: '4px 12px 12px', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', padding: '2px 0 6px 4px', flexShrink: 0 }}>
        <span style={caption}>In this layout</span>
        <SheetButtons view={view} onFull={onFull} />
      </div>
      <div role="list" aria-label="Elevation list" style={{ flex: '0 1 auto', minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {(T?.types || []).map(t => {
          const on = active && t.id === active.id, lit = made?.id === t.id
          const ceil = ceilingFor(T, t), face = beamFace(t), name = nameOf(T, t)
          // the row's title: an auto name without its ceiling — the sub line says it (C2); the full name in the tooltip
          const title = !t.named && ceil?.name ? name.replace(` · ${ceil.name}`, '') : name
          return (
            <div key={t.id} role="listitem" className="st-hov" data-on={on || undefined} data-type-id={t.id} aria-selected={!!on} data-highlight={lit && flash ? 'flash' : lit ? 'made' : undefined}
              onClick={() => { useElevTab.setState({ activeId: t.id }); usePbPick.setState({ key: 'beam' }) }}
              style={{ height: 48, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px 0 10px', borderRadius: 8, cursor: 'pointer', background: on ? C.active : 'transparent', boxShadow: lit ? `0 0 0 ${flash ? 3 : 2}px ${C.select}` : 'none', transition: 'box-shadow .25s ease' }}>
              <span aria-hidden style={{ width: 10, height: 10, flexShrink: 0, borderRadius: 2, background: tint(t.color) }} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span aria-label="Elevation name" title={name} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: C.strong }}>{title}</span>
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>
                  {ceil?.name ? `${ceil.name} · ` : ''}{face !== faceDefault ? `${face}″ beam · ` : ''}<span style={{ fontFamily: MONO }}>{counts.get(t.id) || 0}</span> bays
                </span>
              </span>
              {t.id === T.defaultId && <span aria-label="default" style={{ height: 18, padding: '0 6px', display: 'flex', alignItems: 'center', borderRadius: 4, background: C.island, color: C.accent, fontSize: T_FS.label, fontWeight: T_FW.label, letterSpacing: '.06em', flexShrink: 0 }}>DEFAULT</span>}
              {/* the pencil (24×24): edit this elevation on the sheet (C21) */}
              <button type="button" className="st-hov" aria-label={`Edit ${name} on the sheet`} title="Edit on sheet" onClick={(ev) => { ev.stopPropagation(); startSheet(store, t.id) }}
                style={{ width: 24, height: 24, flexShrink: 0, padding: 0, border: 0, borderRadius: 6, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icon size={ICON.card} name="Edit" /></button>
              <span onClick={(ev) => { ev.stopPropagation(); const el = ev.currentTarget.closest('[role="listitem"]'); setMenu(m => (m?.id === t.id ? null : { id: t.id, el })) }} style={{ display: 'flex' }}>
                <IconBtn name="More" label={`${name} menu`} title="More" />
              </span>
              {menu?.id === t.id && <RowMenu t={t} T={T} anchor={menu.el} onClose={closeMenu} onDelete={askDelete} />}
            </div>
          )
        })}
        <StyleRows styles={styles} pickedKey={pickedKey} />
      </div>
      {ask && (
        <div role="alertdialog" aria-label="Delete elevation?" data-elev-delete-ask={ask.id} style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderRadius: 8, background: SX.warnDotBg, color: SX.warnDotText, fontSize: T_FS.value, fontWeight: T_FW.value, lineHeight: 1.45, flexShrink: 0 }}>
          <span>Delete <strong>{ask.name}</strong>? {ask.n} rack{ask.n === 1 ? ' uses' : 's use'} it — {ask.n === 1 ? 'it takes' : 'they take'} <strong>{ask.to}</strong>{ask.id === T.defaultId ? ' (the new default)' : ' (the default)'}.</span>
          <span style={{ display: 'flex', gap: 8 }}>
            <Btn kind="danger" onClick={() => { const id = ask.id; setAsk(null); deleteElevation(store, id) }} style={{ flex: 1 }}>Delete</Btn>
            <Btn kind="ghost" autoFocus onClick={() => setAsk(null)} style={{ flex: 1 }}>Cancel</Btn>
          </span>
        </div>
      )}
      <div style={{ marginTop: 8, display: 'flex', gap: 8, flexShrink: 0 }}>
        <Btn kind="primary" disabled={!canApply} title={canApply ? undefined : 'Select rows on the plan, pick an elevation, then apply'} onClick={() => active && assignSelected(store, active.id) && useElevTab.setState({ made: null })}
          style={{ flex: 1, opacity: canApply ? 1 : STATE.disabledOpacity, cursor: canApply ? 'pointer' : 'default' }}>
          {rowsSelected ? `Apply to ${rowsSelected} selected row${rowsSelected === 1 ? '' : 's'}` : 'Select rows to apply'}
        </Btn>
        <Btn kind="ghost" disabled={!pr} onClick={() => startNew(store)} style={{ padding: '0 12px 0 10px', gap: 6, opacity: pr ? 1 : STATE.disabledOpacity }}><Plus />New</Btn>
      </div>
      {/* what Save / Create just did — until the next assignment or save (the row it names is ringed too) */}
      {made && madeType && (
        <Note level="note" role="note" aria-label="Elevation saved" style={{ marginTop: 4, flexShrink: 0 }}>
          <strong>{made.kind === 'exists' ? 'Already exists' : made.kind === 'saved' ? 'Saved' : 'Created'}: {nameOf(T, madeType)}.</strong>
        </Note>
      )}
    </div>
  )
}

/* ── C21: the row of the elevation being edited on the sheet — ✕ Cancel and a 24h Save; the hint under it ──────────── */
function SheetRow({ e, T, bays }) {
  const t = typeById(T, e.id), name = t ? nameOf(T, t) : previewName(T, e.draft, e.id), ceil = t ? ceilingFor(T, t) : null
  const title = t && !t.named && ceil?.name ? name.replace(` · ${ceil.name}`, '') : name
  // Esc cancels (a field being typed, or a beam picked on the drawing, takes Esc first)
  useEffect(() => {
    // (taken in the capture phase and stopped there: the Esc that ends the edit never also clears the plan's selection)
    const k = (ev) => { if (ev.key !== 'Escape' || textOwnsKey(ev) || useElevEditor.getState().sel != null || elevFullOpen()) return; if (ev.target instanceof Element && /^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)) return; ev.stopPropagation(); cancelEdit() }
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true)
  }, [])
  return (
    <div aria-label="Editing on the sheet" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '4px 12px 12px' }}>
      <div data-sheet-row style={{ height: 48, display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 0 10px', borderRadius: 8, background: C.active }}>
        <span aria-hidden style={{ width: 10, height: 10, flexShrink: 0, borderRadius: 2, background: tint(e.draft.color || t?.color) }} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span title={name} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: C.strong }}>{title}</span>
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: C.accent, fontSize: T_FS.value, fontWeight: T_FW.value }}>Editing · <span style={{ fontFamily: MONO }}>{bays}</span> bays</span>
        </span>
        <button type="button" className="st-hov" aria-label="Cancel" title="Cancel (Esc)" onClick={cancelEdit} style={{ width: 24, height: 24, flexShrink: 0, padding: 0, border: 0, borderRadius: 6, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <Icon size={ICON.card} name="Close" />
        </button>
        <button type="button" onClick={() => saveTyped(store)} style={{ height: 24, padding: '0 10px', flexShrink: 0, border: 0, borderRadius: 6, background: C.accentBg, color: C.onAccent, fontSize: T_FS.button, fontWeight: T_FW.button, cursor: 'pointer', fontFamily: 'inherit' }}>Save</button>
      </div>
      <div style={{ padding: '0 4px', color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label, lineHeight: '16px' }}>Drag a beam to move it. Click a blue value to type it. Esc cancels.</div>
    </div>
  )
}

/* the editor's small fields (C3 boxes): 11px label over a 26h mono field */
const small = { ...fieldBox(), height: 26, padding: '0 8px' }
function SmallField({ label, children }) {
  return <label style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}><span style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{label}</span>{children}</label>
}
/** A typed value (C3): shown formatted (30′-0″, 60″, 2,500), all of it selected on focus; Enter or leaving commits a
 *  value that parses, anything else goes back. `kind`: 'ftin' (feet-inches), 'in' (inches), 'lb' (thousands). */
function Typed({ value, kind = 'in', aria, onCommit, style, readOnly = false }) {
  const U = useUnits()   // (units-2) heights in the project's units: mm in Metric (an inches value too); any form typed
  const shown = !(value > 0) ? '' : kind === 'ftin' ? primes(ftInDash(value)) : kind === 'lb' ? Math.round(value).toLocaleString('en-US') : U.metric ? `${Math.round((value * 25.4) / (U.precisionMm || 1)) * (U.precisionMm || 1)} mm` : `${Math.round(value * 100) / 100}″`
  const [text, setText] = useState(shown)
  useEffect(() => setText(shown), [shown])
  const done = () => {
    const raw = String(text).replace(/,/g, '').trim(), v = kind === 'ftin' ? parseFtIn(raw) : kind === 'in' ? (parseLengthAs(raw, 'in', U) ?? NaN) : Number(raw.replace(/[″"in\s]/g, ''))
    if (raw && Number.isFinite(v) && v > 0 && v !== value) onCommit(v); else setText(shown)
  }
  if (readOnly) return <span aria-label={aria} style={{ ...small, color: C.muted, ...style }}>{shown}</span>
  return <input type="text" aria-label={aria} className="st-field" value={text} style={{ ...small, ...style }}
    onFocus={ev => { const el = ev.currentTarget; requestAnimationFrame(() => el.select()) }} onChange={ev => setText(ev.target.value)}
    onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur(); if (ev.key === 'Escape') { setText(shown); ev.currentTarget.blur() } }} onBlur={done} />
}
const primes = (s) => String(s).replace(/'/g, '′').replace(/"/g, '″')
/** The most common of `xs` (the smaller on a tie). */
const mostCommon = (xs) => { const n = new Map(); for (const x of xs) n.set(x, (n.get(x) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] }

/* ── B) the editor: making and changing one elevation (C3 — New, and More → Full edit) ───────────────────────────── */
function Editor({ e, T, dT, objects, selectedIds, activeBaySelection, bays, building, sel, frameDepths, view, onFull, rules, onNeed }) {
  const d = e.draft
  // its natural height (the form unscrolled + the footer), told to the tab so the sheet can make room for it
  const formRef = useRef(null), footRef = useRef(null)
  useLayoutEffect(() => {
    const read = () => { const f = formRef.current, t = footRef.current; if (f && t && onNeed) onNeed(f.scrollHeight + t.offsetHeight) }
    read()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read)
    if (formRef.current) { ro?.observe(formRef.current); for (const c of formRef.current.children) ro?.observe(c) }
    return () => ro?.disconnect()
  })
  const [name, setName] = useState(d.named ? d.name : '')
  const auto = previewName(dT, d, e.id)
  // the draft the same as an existing elevation in every way: say so, and offer that one
  const same = sameElevation(dT, d, e.id)
  const useSame = () => { cancelEdit(); useElevTab.setState({ activeId: same.id, made: null }) }
  useEffect(() => { const k = (ev) => { if (ev.key === 'Escape' && !sel && !elevFullOpen() && !(ev.target instanceof Element && /^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName))) { ev.stopPropagation(); cancelEdit() } }; window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true) }, [sel])
  const save = () => saveTyped(store, { name })
  // the pallet's depth against the frames it would go on: the selected rows', else (editing) the rows using it
  const pallet = palletFor(dT, d)
  const selRacks = useMemo(() => [...rowSideCells({ objects, selectedIds, activeBaySelection }).keys()].map(id => objects.find(o => o.id === id)).filter(Boolean), [objects, selectedIds, activeBaySelection])
  const rows = selRacks.length ? selRacks : e.id ? racksUsing(objects, T, e.id) : []
  const depthNote = pallet?.depthIn ? frameDepthNote(pallet.depthIn, rows.map(r => r.depthIn ?? 42), selRacks.length ? 'Selected rows' : 'Rows using it') : null
  const need = pallet?.depthIn ? frameNeededFor(pallet.depthIn) : 0
  const short = [...new Set(rows.map(r => r.depthIn ?? 42).filter(x => x < need - 1e-6))].sort((a, b) => a - b)
  // Frame depth and Beam length: the rows' (the selected rows first, else those using it; none: the project's defaults)
  const spec = useMemo(() => layoutSpec({}, rules || undefined), [rules])
  const frameDepth = rows.length ? mostCommon(rows.map(r => r.depthIn ?? 42)) : spec.depthIn
  const beamLength = rows.length ? mostCommon(rows.flatMap(r => r.beams || [])) ?? spec.beamIn : spec.beamIn
  const ceilIn = building?.clearHeightIn ?? null
  const box = { display: 'flex', flexDirection: 'column', gap: 8, padding: 8, borderRadius: 8, border: `${LINE_W.line}px solid ${SX.divider}` }

  return (
    <div aria-label="Elevation editor" style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: '0 1 auto' }}>
      {/* the form — the only part that scrolls */}
      <div ref={formRef} role="group" aria-label="Elevation settings" style={{ flex: '0 1 auto', minHeight: 0, overflowY: 'auto', padding: '4px 12px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button type="button" className="st-hov" aria-label="Back" title="Back to the list (Esc)" onClick={cancelEdit} style={{ width: 26, height: 26, border: 0, borderRadius: 6, background: 'transparent', color: C.icon, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><Back /></button>
          <span style={{ fontSize: T_FS.title, fontWeight: T_FW.title, color: C.strong, whiteSpace: 'nowrap' }}>{e.id ? <>Edit elevation <span style={{ color: C.muted, fontWeight: T_FW.value }}>· <span style={{ fontFamily: MONO }}>{bays}</span> bays</span></> : 'New elevation'}</span>
          <SheetButtons view={view} onFull={onFull} />
        </div>
        <InlineField label="Name">
          <input aria-label="Elevation name" className="st-field" value={name} placeholder={auto} style={fieldBox(true)} onChange={ev => setName(ev.target.value)} />
        </InlineField>
        {same && (
          <Note level="note" role="note" aria-label="Same as an existing elevation">
            Same as <strong>{nameOf(T, same)}</strong> — <button type="button" onClick={useSame} style={link}>use that one instead?</button>
          </Note>
        )}
        <InlineField label="Ceiling">
          <Typed kind="ftin" aria="Elevation ceiling" value={building?.assumed ? null : ceilIn} onCommit={v => typeCeiling(store, v)} style={{ height: 30, padding: '0 10px' }} />
        </InlineField>
        {building?.assumed && (
          <Note level="note" role="note" aria-label="Clear height not set">
            Clear height not set — elevations assume {ASSUMED_FT}'. Set it in <button type="button" style={link} onClick={() => openSetup('settings')}>Project settings</button>.
          </Note>
        )}

        <div role="group" aria-label="Pallet" style={box}>
          <span style={caption}>Pallet</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
            {[['depthIn', 'Depth', 'in'], ['faceIn', 'Width', 'in'], ['heightIn', 'Height', 'in'], ['weightLb', 'Weight', 'lb']].map(([k, label, kind]) => (
              <SmallField key={k} label={label}><Typed kind={kind} aria={`Pallet ${label.toLowerCase()} (${kind === 'lb' ? 'lb' : 'in'})`} value={pallet?.[k]} onCommit={v => typePallet(store, k, v)} /></SmallField>
            ))}
          </div>
        </div>

        <div role="group" aria-label="Rack" style={box}>
          <span style={caption}>Rack</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
            <SmallField label="Frame depth"><Typed readOnly aria="Frame depth (in)" value={frameDepth} /></SmallField>
            <SmallField label="Beam size"><Typed aria="Beam size (in)" value={beamFace(d)} onCommit={v => editDraft(store, { beamFaceIn: v })} /></SmallField>
            <SmallField label="Beam length"><Typed readOnly aria="Beam length (in)" value={beamLength} /></SmallField>
          </div>
          <span style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>From the rows. Change in rack Properties.</span>
          {depthNote && (
            <div role="note" aria-label="Pallet depth" title={depthNote} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 6, background: SX.warnDotBg, color: SX.warnDotText, fontSize: T_FS.value, fontWeight: T_FW.value, lineHeight: 1.45 }}>
              <span style={{ flex: 1 }}>{pallet.depthIn}″ pallet needs about {need}″ frames. Rows are {short.map(x => `${x}″`).join(', ')}.</span>
              <FixButton rows={rows.filter(r => (r.depthIn ?? 42) < need - 1e-6)} to={frameDepthFor(pallet.depthIn, frameDepths)} label="Set the rows in the pallet note" />
            </div>
          )}
        </div>
      </div>

      {/* the footer — pinned; the ONE save */}
      <div ref={footRef} style={{ display: 'flex', gap: 8, padding: 12, borderTop: `${LINE_W.line}px solid ${C.divider}`, flexShrink: 0 }}>
        <Btn kind="ghost" onClick={cancelEdit}>Cancel</Btn>
        <Btn kind="primary" onClick={save} style={{ flex: 1 }}>Save elevation</Btn>
      </div>
    </div>
  )
}
