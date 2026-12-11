import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../../studio/Icon'   // the Studio icon set (STUDIO.md §9)
import { C } from '../../studio/cardParts'
import { textOwnsKey } from '../../utils/typing'
import { elevationLayout, ftInDash, parseFtIn, sheetScale, CARD_FONT_PX } from '../../utils/elevationDrawing'
import { useElevEditor, setPane, moveBeam, addLevelAt, addTopLevel, removeLevel, setUpright, setDimension, paneFontPx } from '../../utils/elevEditor'
import { C as SX, CX, LINE_W, DIM, ICON, STATE } from '../../theme/style.js'
import { T_FS, T_FW, T_FONT } from '../../studio/type.js'

/* ── The elevation drawing, interactive — the Elevations tab (ElevationsTab.jsx) ─────────────────────────────────────
   Drag a beam up or down (snapping to the type's hole pitch, its elevation live); drag it off the ends of the bay, or
   click it and press Delete, to remove its level; click an empty upright to add a level there; drag the top of the
   upright to change its height; double-click a dimension to type it exactly. Each gesture hands the edited type to
   `onCommit` once (the section saves it for the selection — ONE undo step). Only the vertical design changes.
   ONE drawing (utils/elevationDrawing.js): the card's sheet, in its own paper palette (STUDIO.md §2) — full screen
   is that sheet scaled up, the PDF that sheet on paper. One label set, no detail switch.
   Crisp on screen: the SVG sits on the device-pixel grid (a half-pixel offset from the panel's 0.5 px rules blurred
   every line on a scaled display), straight lines and rects draw with crisp edges, labels with geometric precision. */

/** The drawing of type `t` at `entry` (beam length, depth, pair, flue, pallet width); `onCommit(nextType)` per gesture.
 *  `view`: 'both' | 'front' | 'side' (one view, fitted alone); `height`: a fixed height (px) — else it follows the width;
 *  `fill`: the height its container gives it. Zoom: the wheel or a pinch around the cursor, a drag on empty space pans
 *  (a beam still drags), Fit or a double-click on empty space fits, labels keep their screen size; ⤢ opens it full
 *  screen (Esc closes). */
export function ElevationDrawing(props) {
  const [full, setFull] = useState(false)
  /* full screen draws the card's own sheet (job 2c: one drawing, scaled up from the card's composition) on the same
     white, gridded sheet */
  const [host, setHost] = useState(null)
  useEffect(() => { setHost(document.querySelector('[data-theme]') || document.body) }, [])
  // the tab's own ⤢ (its toolbar): a new signal opens full screen
  useEffect(() => { if (props.fullSignal) setFull(true) }, [props.fullSignal])
  /* Esc, while full screen is open, is its own — taken first, and never also by the card behind it: the typed value's
     box keeps its own Esc; a picked beam is un-picked; editing on the sheet, Esc cancels the edit (C21); else it closes */
  const sheetEdit = !!props.sheetEdit, onCancel = props.onCancel
  useEffect(() => {
    if (!full) return
    const k = (e) => {
      if (e.key !== 'Escape') return
      if (e.target instanceof Element && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return
      e.stopPropagation(); e.stopImmediatePropagation()
      if (useElevEditor.getState().sel != null) { setPane({ sel: null }); return }
      if (sheetEdit && onCancel) { onCancel(); return }
      setFull(false)
    }
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true)
  }, [full, sheetEdit, onCancel])
  /* Front | Depth: the card's own view (`view` / `onView` — utils/elevTab.js), so switching here shows the same in the
     card and back. D toggles it while full screen is open — never while typing (STUDIO.md §5 keys while typing). */
  const side = props.view === 'side', onView = props.onView
  useEffect(() => {
    if (!full || !onView) return
    const k = (e) => {
      if (e.key !== 'd' && e.key !== 'D') return
      if (e.ctrlKey || e.metaKey || e.altKey || textOwnsKey(e)) return
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation()
      onView(side ? 'front' : 'side')
    }
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true)
  }, [full, side, onView])
  const hdrBtn = (on) => ({ padding: '3px 10px', fontSize: T_FS.label, fontWeight: T_FW.label, borderRadius: 2, border: 'none', cursor: 'pointer', background: on ? "var(--accent-solid)" : 'transparent', color: on ? "var(--accent-fg)" : 'var(--text2)' })
  return <>
    <DrawingCore {...props} onFull={() => setFull(true)} />
    {full && host && createPortal(
      <div role="dialog" aria-label="Elevation full screen" data-elev-full data-pane="open" style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'var(--surface)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderBottom: `${LINE_W.line}px solid var(--border)` }}>
          <span style={{ fontSize: T_FS.title, fontWeight: T_FW.title, color: 'var(--text)' }}>{props.title || props.t?.name}</span>
          <span style={{ fontSize: T_FS.label, fontWeight: T_FW.label, color: 'var(--text3)' }}>{sheetEdit ? 'Drag a beam to move it. Click a blue value to type it. Esc cancels.' : 'Esc closes'}</span>
          {/* edit on the sheet here too (C21): the pencil; while editing, ✕ Cancel and Save — the card's own actions */}
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
            {/* edit on the sheet is the front view's: in Depth the pencil is disabled (STUDIO.md §5: 45%, not-allowed) */}
            {props.onEdit && !sheetEdit && <button type="button" aria-label="Edit on the sheet" title={side ? 'Edit in Front view' : 'Edit on sheet'} disabled={side} onClick={side ? undefined : props.onEdit} style={{ background: 'none', border: 'none', cursor: side ? 'default' : 'pointer', opacity: side ? STATE.disabledOpacity : 1, color: 'var(--text2)', display: 'flex', padding: 2 }}><Icon size={ICON.card} name="Edit" color="currentColor" /></button>}
            {sheetEdit && <>
              <button type="button" aria-label="Cancel" title="Cancel (Esc)" onClick={onCancel} style={hdrBtn(false)}>✕ Cancel</button>
              <button type="button" onClick={props.onSave} style={hdrBtn(true)}>Save</button>
            </>}
            {/* Front | Depth — the neutral segmented control (STUDIO.md §5: inset track, active = separator fill + strong text), 28 high */}
            {onView && <div role="group" aria-label="Elevation view" title="Front or Depth (D)" style={{ display: 'flex', height: 28, boxSizing: 'border-box', padding: 2, gap: 2, borderRadius: 6, background: C.inset }}>
              {[['front', 'Front'], ['side', 'Depth']].map(([v, label]) => {
                const on = (props.view === 'side' ? 'side' : 'front') === v
                return <button key={v} type="button" aria-pressed={on} onClick={() => onView(v)} style={{ height: 24, padding: '0 12px', border: 0, borderRadius: 4, background: on ? C.separator : 'transparent', color: on ? C.strong : C.muted, fontSize: T_FS.value, fontWeight: on ? 500 : 400, fontFamily: 'var(--font-ui)', cursor: 'pointer' }}>{label}</button>
              })}
            </div>}
            <button type="button" aria-label="Close full screen" onClick={() => setFull(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text2)', display: 'flex', marginLeft: 6 }}><Icon size={ICON.card} name="Close" color="currentColor" /></button>
          </span>
        </div>
        <div data-sheet="full" style={{ flex: 1, minHeight: 0, ...SHEET_BG }}>
          {/* in Depth nothing on the drawing edits (edit on the sheet is the front view's); Save and Cancel stay */}
          <DrawingCore {...props} sheetEdit={sheetEdit && !side} readOnly={props.readOnly || (sheetEdit && side)} fill height={null} controls fitSignal={0} scaleUp />
        </div>
      </div>, host)}
  </>
}
/** Whether the elevation's full screen is open — the card's own Esc (C21, C3) leaves it to full screen then. */
export const elevFullOpen = () => typeof document !== 'undefined' && !!document.querySelector?.('[data-elev-full]')
/* the elevation sheet (STUDIO.md §2): white, the #EFEEE9 grid every 14px — the card's, and full screen's */
const SHEET_BG = { backgroundColor: SX.white, backgroundImage: `linear-gradient(${CX.sheetGrid} 1px, transparent 1px), linear-gradient(90deg, ${CX.sheetGrid} 1px, transparent 1px)`, backgroundSize: '14px 14px' }

/* the drawing itself is transparent: it sits on its sheet — the card's (ElevationsTab.jsx) or full screen's (SHEET_BG),
   white with the 14px grid; its labels keep a white halo */
function DrawingCore({ t, entry, building, sel, sprClr, onCommit, view = 'both', height = null, fill = false, onFull = null, readOnly = false, controls = true, fitSignal = 0, sheetEdit = false, holePitchIn = null, onValue = null, scaleUp = false }) {
  /* sheetEdit (C21, the card's sheet in edit mode): handles on the beams, a drag snaps to `holePitchIn` (Project settings →
     Uprights), a click on a blue value types it in place (the pallet's own values go to `onValue`), + Add level, − */
  // controls false: Fit and ⤢ are the host's (the Elevations tab's toolbar — `fitSignal`)
  // readOnly (the list's drawing — choosing and assigning only): zoom, pan and Fit, no beam, upright or dimension edit
  const commit = (fn) => { if (readOnly) return; const next = fn(t); if (next && JSON.stringify(next) !== JSON.stringify(t)) onCommit(next) }
  const host = useRef(null)
  const [box, setBox] = useState({ w: 454, h: 431 })
  const [snap, setSnap] = useState({ x: 0, y: 0 })
  const stacked = box.w < 400
  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    // the height follows the width: side by side when there is room, the side view under the front view when narrow
    const read = () => {
      const w = el.clientWidth
      setBox(b => { const n = fill ? { w, h: Math.max(200, el.parentElement?.clientHeight || el.clientHeight || 400) } : height ? { w, h: Math.round(height) } : w < 400 ? { w, h: Math.round(Math.min(900, Math.max(480, w * 1.7))) } : { w, h: Math.round(Math.min(640, Math.max(340, w * 0.95))) }; return n.w === b.w && n.h === b.h ? b : n })
      // onto the device-pixel grid: the host can sit at a fraction of a pixel (the panel's 0.5 px rules, a scaled display)
      const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1
      const fx = (Math.round(r.left * dpr) - r.left * dpr) / dpr, fy = (Math.round(r.top * dpr) - r.top * dpr) / dpr
      setSnap(o => (Math.abs(o.x - fx) < 1e-3 && Math.abs(o.y - fy) < 1e-3 ? o : { x: fx, y: fy }))
    }
    read()
    window.addEventListener('scroll', read, true); window.addEventListener('resize', read)
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read)
    ro?.observe(el)
    // filling: the container's height is the one that changes (the chips' + Add form opening below it) — the host's own
    // size is fixed by the last read, so it alone never notices
    if (fill && el.parentElement) ro?.observe(el.parentElement)
    return () => { ro?.disconnect(); window.removeEventListener('scroll', read, true); window.removeEventListener('resize', read) }
  }, [height, fill])
  /* zoom about the cursor, pan by dragging empty space — the layout is redrawn at the zoomed scale, so the labels keep
     their screen size and every gesture keeps working at any zoom */
  const [zv, setZv] = useState({ zoom: 1, pan: { x: 0, y: 0 } })
  useEffect(() => { setZv({ zoom: 1, pan: { x: 0, y: 0 } }) }, [t?.id, view, entry?.beamIn])
  const zvRef = useRef(zv); zvRef.current = zv
  const fit = () => setZv({ zoom: 1, pan: { x: 0, y: 0 } })
  useEffect(() => { if (fitSignal) fit() }, [fitSignal])
  const [draft, setDraft] = useState(null)          // { type, active, removing } while dragging
  const [editing, setEditing] = useState(null)      // a dimension being typed: { id, k, x, y, value }
  const shown = draft ? draft.type : t
  // centred and fitted to the pane (elevationLayout centres it in the box), labels in proportion with a readable minimum;
  // full screen (scaleUp): the card's sheet scaled up — its 9px labels times how many times the card's sheet fits (sheetScale)
  const fontPx = scaleUp ? CARD_FONT_PX * sheetScale(box) : paneFontPx(box)
  const kIn = scaleUp ? fontPx / CARD_FONT_PX : 1   // the typed value's box, at the drawing's scale
  const d = useMemo(() => elevationLayout(shown, entry.beamIn, box, { palletWIn: entry.palletWIn, palletDIn: entry.palletDIn, depthIn: entry.depthIn, pair: entry.pair, flueIn: entry.flueIn, building, fontPx, stacked, sprinklerClearanceIn: sprClr, view, zoom: zv.zoom, pan: zv.pan, active: draft?.active || (sheetEdit && editing?.id === 'elev' ? 'beam:' + editing.k : null) || (sel != null ? 'beam:' + sel : null), removing: draft?.removing ?? null, edit: sheetEdit ? { hint: (draft?.active || sel != null || editing?.id === 'elev') && holePitchIn > 0 ? `${holePitchIn}″` : null } : null }), [shown, entry, box, building, fontPx, draft, sel, stacked, sprClr, view, zv, sheetEdit, holePitchIn, editing])

  const at = (ev) => { const r = host.current.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top } }
  useEffect(() => {
    const el = host.current
    if (!el) return
    const onWheel = (e) => {
      e.preventDefault()
      const r = el.getBoundingClientRect(), q = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }
      const { zoom, pan } = zvRef.current, z2 = Math.min(16, Math.max(0.5, zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))))
      // the point under the cursor stays under it
      setZv({ zoom: z2, pan: { x: q.x - (q.x - pan.x) * (z2 / zoom), y: q.y - (q.y - pan.y) * (z2 / zoom) } })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])
  /* a press on empty space (not a beam, the upright top, an upright or a dimension) pans */
  const empty = (e) => { const tg = e.target; return tg === e.currentTarget || (tg instanceof Element && !tg.getAttribute('data-role') && !tg.getAttribute('data-grab')) }
  const startPan = (e) => {
    if (e.button !== 0 || !empty(e)) return
    const x0 = e.clientX, y0 = e.clientY, p0 = zvRef.current.pan
    const move = (ev) => setZv(v => ({ ...v, pan: { x: p0.x + ev.clientX - x0, y: p0.y + ev.clientY - y0 } }))
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const zAt = (p) => (d.floor - p.y) / d.scale

  /* a drag on a beam or on the top of the upright: the type follows live; the release writes it once */
  const startDrag = (ev, role) => {
    ev.preventDefault(); ev.stopPropagation()
    host.current.focus({ preventScroll: true })   // (a plain focus scrolls the panel to show the whole drawing — under the pointer mid-drag)
    const p0 = at(ev)
    let moved = false, last = null
    const move = (e) => {
      const p = at(e)
      if (Math.hypot(p.x - p0.x, p.y - p0.y) > 3) moved = true
      if (!moved) return
      if (role.kind === 'beam') {
        const off = p.x < d.Xf(0) - fontPx * 1.5 || p.x > d.Xf(d.frontW) + fontPx * 1.5      // dragged past the end of the bay
        last = off ? { type: t, active: null, removing: role.k } : { type: moveBeam(t, role.k, zAt(p), { pitch: sheetEdit ? holePitchIn : null }), active: 'dim:elev', removing: null, k: role.k }
        if (!off) last.active = 'beam:' + role.k
      } else last = { type: setUpright(t, zAt(p)), active: 'top:' }
      setDraft(last)
    }
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
      setDraft(null)
      if (!moved) { if (role.kind === 'beam') setPane({ sel: role.k }); return }
      if (!last) return
      if (last.removing != null) { commit(x => removeLevel(x, last.removing)); setPane({ sel: null }) }
      else commit(() => last.type)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const onUprightClick = (ev) => {
    const z = zAt(at(ev))
    const next = addLevelAt(t, z)
    if (next) commit(() => next)
  }
  /* a picked beam: Delete / Backspace removes its level even when the focus has left the pane for the page itself
     (taken before the canvas's own Delete, which would delete the selected racks) */
  useEffect(() => {
    if (sel == null) return
    const onWin = (e) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      if (textOwnsKey(e)) return                                              // typing in a field: the text's
      const a = document.activeElement
      if (a && a !== document.body && !a.closest?.('[data-pane="open"]')) return
      e.preventDefault(); e.stopImmediatePropagation()
      commit(x => removeLevel(x, sel)); setPane({ sel: null })
    }
    // a press anywhere outside the editor un-picks the beam, so a Delete meant for the canvas reaches it
    const onDown = (e) => { if (!(e.target instanceof Element && e.target.closest('[data-pane="open"]'))) setPane({ sel: null }) }
    window.addEventListener('keydown', onWin, true)
    window.addEventListener('pointerdown', onDown, true)
    return () => { window.removeEventListener('keydown', onWin, true); window.removeEventListener('pointerdown', onDown, true) }
  }, [sel, t, onCommit])
  const onKey = (e) => {
    if (textOwnsKey(e)) return                                                // typing in a field: the text's
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel != null) { e.preventDefault(); e.stopPropagation(); commit(x => removeLevel(x, sel)); setPane({ sel: null }) }
    if (e.key === 'Escape' && sel != null) { e.stopPropagation(); setPane({ sel: null }) }
  }
  const startTyping = (ev, role) => {
    ev.stopPropagation()
    // on the sheet: the box sits on the value itself — the label's own box (its SVG extent), the text selected
    let p = at(ev)
    if (sheetEdit && ev.currentTarget?.getBBox) { try { const b = ev.currentTarget.getBBox(); p = { x: b.x + snap.x, y: b.y + b.height / 2 + snap.y } } catch { /* not laid out */ } }
    setEditing({ id: role.id, k: role.k, x: p.x, y: p.y, text: (role.id === 'palletH' || role.id === 'palletW') ? `${Math.round(role.value)}″` : sheetEdit ? ftInDash(role.value).replace(/'/g, '′').replace(/"/g, '″') : ftInDash(role.value) })
  }
  const commitTyping = () => {
    const e = editing; setEditing(null)
    if (!e) return
    const v = parseFtIn(e.text)
    if (!Number.isFinite(v)) return
    if ((e.id === 'palletH' || e.id === 'palletW') && onValue) { if (v > 0 && !readOnly) onValue(e.id, v); return }
    commit(x => setDimension(x, e.id, e.k, v))
  }

  const render = (i, n) => {
    const r = i.role
    const handlers = {}
    if (!readOnly && (r?.kind === 'beam' || r?.kind === 'top')) handlers.onPointerDown = (e) => startDrag(e, r)
    if (!readOnly && r?.kind === 'upright') handlers.onClick = onUprightClick
    if (!readOnly && r?.kind === 'dim') { if (sheetEdit) handlers.onClick = (e) => startTyping(e, r); else handlers.onDoubleClick = (e) => startTyping(e, r); handlers.style = { cursor: 'text' } }
    if (!readOnly && sheetEdit && r?.kind === 'add') { handlers.onClick = (e) => { e.stopPropagation(); commit(x => addTopLevel(x, holePitchIn)) }; handlers.style = { cursor: 'pointer' } }
    if (!readOnly && sheetEdit && r?.kind === 'remove') { handlers.onClick = (e) => { e.stopPropagation(); commit(x => removeLevel(x, r.k)); setPane({ sel: null }) }; handlers.style = { cursor: 'pointer' } }
    const role = r ? (r.kind + ':' + (r.id ?? '') + ':' + (r.k ?? '')) : undefined
    if (i.t === 'rect') return <rect key={n} data-role={role} data-tag={i.tag} shapeRendering={i.rx ? undefined : 'crispEdges'} x={i.x} y={i.y} width={Math.max(0, i.w)} height={Math.max(0, i.h)} rx={i.rx} fill={i.fill || 'none'} fillOpacity={i.fillOpacity} stroke={i.stroke} strokeWidth={i.sw} strokeDasharray={i.dash} opacity={i.opacity} style={{ cursor: readOnly ? undefined : i.cursor || (r?.kind === 'upright' ? 'copy' : undefined) }} {...handlers} />
    if (i.t === 'line') return <line key={n} shapeRendering={i.x1 === i.x2 || i.y1 === i.y2 ? 'crispEdges' : undefined} x1={i.x1} y1={i.y1} x2={i.x2} y2={i.y2} stroke={i.stroke} strokeWidth={i.sw} strokeDasharray={i.dash} opacity={i.opacity} pointerEvents="none" />
    if (i.t === 'path') return <path key={n} d={i.d} fill="none" stroke={i.stroke} strokeWidth={i.sw} opacity={i.opacity} pointerEvents="none" />
    if (i.t === 'polygon') return <polygon key={n} points={i.points.map(q => q.join(',')).join(' ')} fill={i.fill} pointerEvents="none" />
    if (i.t === 'circle') return <circle key={n} cx={i.cx} cy={i.cy} r={i.r} fill={i.fill} stroke={i.stroke} strokeWidth={i.sw} pointerEvents="none" />
    if (i.t === 'poly') return <polyline key={n} points={i.points.map(q => q.join(',')).join(' ')} fill="none" stroke={i.stroke} strokeWidth={i.sw} pointerEvents="none" />
    if (i.t === 'text') return <text key={n} data-role={role} textRendering="geometricPrecision" x={i.x} y={i.y} fontSize={i.size} fontFamily={i.font || 'Arial, sans-serif'} textAnchor={i.anchor} fill={i.fill} fontWeight={i.weight} transform={i.rot ? `rotate(${i.rot} ${i.x} ${i.y})` : undefined} data-tag={i.tag} pointerEvents={r ? undefined : 'none'} style={{ userSelect: 'none', ...(i.halo ? { stroke: i.haloColor || 'var(--surface)', strokeWidth: i.halo, paintOrder: 'stroke', strokeLinejoin: 'round' } : {}), ...(handlers.style || {}) }} onDoubleClick={handlers.onDoubleClick} onClick={handlers.onClick}>{i.runs ? i.runs.map((r, k) => <tspan key={k} fill={r.fill} fontWeight={r.weight}>{r.s}</tspan>) : i.s}</text>
    return null
  }
  return (
    <div ref={host} tabIndex={0} onKeyDown={onKey} aria-label="Elevation drawing" data-readonly={readOnly ? 'true' : undefined} data-zoom={Math.round(zv.zoom * 100) / 100} style={{ height: box.h, flexShrink: 0, position: 'relative', outline: 'none', overflow: 'hidden', background: 'transparent', cursor: 'grab' }}>
      <svg width={box.w} height={box.h} style={{ display: 'block', position: 'relative', left: snap.x, top: snap.y }}
        onPointerDown={(e) => { host.current.focus({ preventScroll: true }); startPan(e) }} onDoubleClick={(e) => { if (empty(e)) fit() }}>
        {d.items.map(render)}
        {/* the beams and the upright tops grabbed first: a transparent strip over each, drawn last, so a label lying on a
            beam at a small scale never takes its drag */}
        {!readOnly && d.items.filter(i => i.t === 'rect' && (i.role?.kind === 'beam' || i.role?.kind === 'top')).map((i, n) => {
          const h = Math.max(8, i.h), y = i.y + i.h / 2 - h / 2
          return <rect key={'grab' + n} data-grab={i.role.kind + ':' + (i.role.k ?? '')} x={i.x} y={y} width={i.w} height={h} fill="transparent" style={{ cursor: 'ns-resize' }} onPointerDown={(e) => startDrag(e, i.role)} />
        })}
      </svg>
      {/* Fit, and full screen */}
      {controls && <div style={{ position: 'absolute', top: 6, right: 6, display: 'flex', gap: 4, zIndex: 2 }}>
        <button type="button" onClick={fit} title="Fit (double-click empty space)" style={{ padding: '3px 9px', fontSize: T_FS.label, fontWeight: T_FW.label, borderRadius: 5, border: `${LINE_W.line}px solid var(--border)`, background: 'var(--surface)', color: 'var(--text2)', cursor: 'pointer' }}>Fit</button>
        {onFull && <button type="button" aria-label="Full screen" onClick={onFull} title="Full screen (Esc closes)" style={{ padding: '3px 6px', borderRadius: 5, border: `${LINE_W.line}px solid var(--border)`, background: 'var(--surface)', color: 'var(--text2)', cursor: 'pointer', display: 'flex' }}><Icon size={ICON.card} name="Full screen" color="currentColor" /></button>}
      </div>}
      {editing && (
        <input autoFocus onFocus={e => e.target.select()} aria-label="Dimension" value={editing.text} onChange={e => setEditing({ ...editing, text: e.target.value })}
          onBlur={commitTyping} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') commitTyping(); if (e.key === 'Escape') setEditing(null) }}
          style={sheetEdit
            ? { position: 'absolute', left: Math.max(2, Math.min(editing.x - 3.5 * kIn, (box.w || 999) - 50 * kIn)), top: Math.max(2, editing.y - 8 * kIn), width: 46 * kIn, height: 16 * kIn, boxSizing: 'border-box', fontSize: 10 * kIn, fontWeight: T_FW.value, fontFamily: T_FONT, color: SX.editText, background: SX.white, padding: `0 ${4 * kIn}px`, border: `${DIM.edit.border}px solid ${DIM.edit.color}`, borderRadius: DIM.edit.radius, outline: 'none', zIndex: 3 }
            : { position: 'absolute', left: Math.max(4, editing.x - 34), top: Math.max(4, editing.y - 11), width: 68, fontSize: T_FS.value, fontWeight: T_FW.value, fontFamily: 'var(--font-mono)', padding: '2px 4px', border: `${LINE_W.line}px solid var(--accent)`, borderRadius: 3, zIndex: 3 }} />
      )}
    </div>
  )
}
