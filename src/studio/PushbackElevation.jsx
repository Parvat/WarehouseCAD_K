// PushbackElevation.jsx — (pb-round 5; pb-round2 2; pb-round3 1–3) a push-back's ELEVATION, ONE drawing
// (export/pbElevationSheet.js pbDrawing → racks/pushbackElevation.js, the beam racks' elevation style), in two places:
//   - the Elevations tab (narrow, `PushbackSheet`): a Front | Side switch shows one view at a time across the full width
//     (it remembers the last choice); the INSTALL HEIGHTS table under the Side view only; "Side by side" opens —
//   - the wide panel (the card's Elevation, or Side by side): both views and the table together, floating left of the right
//     card (its right edge 8 px before the card, its top at the card's, never over it) so the card stays in reach; it follows
//     the selection while a single push-back is selected; "Print in PDF" (the Elevations switch, off); ✕ or Esc closes it.
// HEIGHTS ARE TYPED IN THE DRAWING: a click on a beam height (either view) or the frame height opens a box on it — typed in
// any length form the project's units read, snapped to the hole pitch; Enter applies (one undo), Esc cancels. Any install
// height cell typed over likewise, shown bold with its reset ×. Both places read the rack from the store: any change redraws.
import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { C, Toggle, IconBtn } from './cardParts'
import { itemSVG, ftInDash } from '../utils/elevationDrawing'
import { useUnits, parseLengthAs } from '../utils/units'
import { useSetups, setupFor } from '../racks/setupStore'
import { checkNames } from '../utils/checkWords'
import { paneFontPx } from '../utils/elevEditor'   // (pb-round7 2) the ceiling's labels at the beam elevation's size
import { laneChange } from '../racks/laneEngine'
import { pbEditPatch, pbInstallNote, pbInch } from '../racks/pushbackElevation'
import { usePbPrint, setPbPrint, pbTitle, pbDrawing } from '../export/pbElevationSheet'

export const usePbElev = create(() => ({ id: null }))
export const openPbElevation = (id) => usePbElev.setState({ id })
export const closePbElevation = () => usePbElev.setState({ id: null })

/* the narrow view's Front | Side choice, remembered (per browser) */
const VIEW_LS = 'trace.pbElevView.v1'
const readView = () => { try { return localStorage.getItem(VIEW_LS) === 'side' ? 'side' : 'front' } catch { return 'front' } }
export const usePbView = create(() => ({ view: readView() }))
export function setPbView(v) { usePbView.setState({ view: v }); try { localStorage.setItem(VIEW_LS, v) } catch { /* private window */ } }

const GAP = 8, HEAD_H = 44
const pr = (v) => String(ftInDash(v)).replace(/'/g, '′').replace(/"/g, '″')
const svgOf = (d) => `<svg xmlns="http://www.w3.org/2000/svg" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}">${d.items.map(itemSVG).join('')}</svg>`

/** A height edit → the rack's patch, committed (one undo). */
function commitEdit(o, edit, v, gridSize) {
  const p = pbEditPatch(o, edit, v, gridSize)
  if (!p) return false
  useCanvasStore.getState().commitObjectUpdate(o.id, laneChange(o, p, gridSize))
  return true
}

/** "P1 · Push-back · Standard". */
function useTitle(o) {
  const { objects, T, gridSize } = useCanvasStore(useShallow(s => ({ objects: s.objects, T: s.elevations, gridSize: s.gridSize || 40 })))
  const st = useSetups()
  return o ? pbTitle(checkNames(objects, T, gridSize).rack(o.id), setupFor(o, st)) : ''
}

/** A box typed over a value: Enter → onDone(text), Esc → onCancel. */
function TypeBox({ x, y, w, h, value, aria, onDone, onCancel }) {
  const [t, setT] = useState(value)
  const ref = useRef(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [])
  return (
    <input ref={ref} aria-label={aria} value={t} onChange={e => setT(e.target.value)} className="st-field"
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onDone(t) } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.nativeEvent?.stopImmediatePropagation?.(); onCancel() } }}
      onBlur={onCancel}
      style={{ position: 'absolute', left: x, top: y, width: w, height: h, zIndex: 2, padding: '0 4px', border: `${DIM.edit.border}px solid ${DIM.edit.color}`, borderRadius: DIM.edit.radius, background: SX.white, color: DIM.edit.textColor, fontFamily: 'var(--font-ui)', fontSize: DIM.edit.textSize, fontWeight: T_FW.value }} />
  )
}

/** The drawing with its typed-over heights: each label carrying `edit` gets a click target over it. */
export function ElevationSvg({ d, obj }) {
  const gridSize = useCanvasStore(s => s.gridSize || 40)
  const u = useUnits()
  const [ed, setEd] = useState(null)
  const targets = d.items.filter(i => i.t === 'text' && i.edit).map((i, n) => {
    const w = String(i.s).length * i.size * 0.56 + 6, h = i.size * 1.4
    const box = i.rot ? { x: i.x - h / 2 - h * 0.25, y: i.y - w / 2, w: h, h: w } : { x: (i.anchor === 'end' ? i.x - w : i.anchor === 'middle' ? i.x - w / 2 : i.x) - 2, y: i.y - i.size * 1.05, w: w + 4, h }
    return { n, i, box }
  })
  return (
    <div style={{ position: 'relative', width: d.w, height: Math.min(d.h, Math.ceil(d.bottom) + 6), overflow: 'hidden' }} data-pb-svg>   {/* no blank paper under the drawing */}
      <div style={{ position: 'absolute', inset: 0 }} dangerouslySetInnerHTML={{ __html: svgOf(d) }} />
      {targets.map(({ n, i, box }) => (
        <button key={n} type="button" data-pb-edit={i.edit.kind === 'frame' ? 'frame' : i.edit.kind + ':' + (i.edit.k ?? i.edit.i)} aria-label={`Type ${i.edit.kind === 'level' ? 'level 1 height' : i.edit.kind === 'gap' ? `the gap to level ${i.edit.k + 1}` : i.edit.kind === 'part' ? `part ${i.edit.i + 1} of the depth layout` : 'frame height'} (${i.s})`} title={i.edit.kind === 'part' ? 'Click to type a new depth' : 'Click to type a new height'}
          onClick={() => setEd({ edit: i.edit, box, value: String(i.s).replace(/^Frame /, '') })}
          style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, padding: 0, border: 0, background: 'transparent', cursor: 'text' }} />
      ))}
      {ed && <TypeBox x={Math.max(0, ed.box.x - 4)} y={ed.box.y} w={Math.max(70, ed.box.w + 8)} h={Math.max(22, Math.min(ed.box.h, 24))} value={ed.value} aria={ed.edit.kind === 'level' ? 'Level 1 height' : ed.edit.kind === 'gap' ? `Gap to level ${ed.edit.k + 1}` : ed.edit.kind === 'part' ? 'Depth layout part' : 'Frame height'}
        onCancel={() => setEd(null)}
        onDone={(t) => { const v = parseLengthAs(t.replace(/[′]/g, "'").replace(/[″]/g, '"'), 'in', u); if (v != null && commitEdit(obj, ed.edit, v, gridSize)) setEd(null); else setEd(null) }} />}
    </div>
  )
}

/** INSTALL HEIGHTS · top of beam from floor (design/pb-elevation-install.png), on the white sheet under the side view, in
 *  plain inches; a cell click types over it (snapped to the hole pitch, one undo), a typed cell bold with its reset ×; the note
 *  under it. Wide (Side by side): a row per level from the top down, a column per upright line. (pb-round7 1) `narrow` (the
 *  Elevations tab): a row per upright line (A, B, C …), a column per level (L3, L2, L1), so it fits however deep the rack is;
 *  its header stays in view while the panel scrolls. */
export function InstallTable({ d, obj, narrow = false, w = 276 }) {
  const gridSize = useCanvasStore(s => s.gridSize || 40)
  const u = useUnits()
  const [ed, setEd] = useState(null)
  const ins = d.install, fg = SX.panel, muted = SX.planText, rule = `${LINE_W.line}px solid ${CX.sheetRule}`
  const levels = [...ins.rows].reverse()
  // narrow: equal columns; many levels: smaller text (never under 8 px), the reset × in the cell's corner
  const colW = (w - 20 - 34) / Math.max(1, levels.length), longest = Math.max(3, ...ins.rows.flatMap(r => r.cells.map(c => pbInch(c.value).length)))
  const tight = narrow && colW < longest * 7 + 24, fs = narrow ? Math.max(8, Math.min(12, (colW - 6) / (longest * 0.58))) : 12
  const cell = { padding: narrow ? `6px ${tight ? 2 : 4}px` : '6px 4px', textAlign: 'right', fontSize: fs, whiteSpace: 'nowrap', borderBottom: rule, ...(narrow ? { position: 'relative' } : {}) }
  const head = { ...cell, color: muted, fontWeight: T_FW.value, ...(narrow ? { position: 'sticky', top: 0, zIndex: 1, background: SX.white } : {}) }
  const Cell = (r, c) => {
    const on = ed && ed.k === r.k && ed.col === c.key
    return (
      <td key={r.k + ':' + c.key} data-install-cell={`${r.k}:${c.key}`} data-typed={c.typed || undefined} style={{ ...cell, fontWeight: c.typed ? T_FW.button : T_FW.value }}>
        {on
          ? <input autoFocus aria-label={`Level ${r.k + 1} ${c.key} install height`} defaultValue={pbInch(c.value)} className="st-field"
              onFocus={e => e.target.select()} onBlur={() => setEd(null)}
              onKeyDown={e => {
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.nativeEvent?.stopImmediatePropagation?.(); setEd(null) }
                if (e.key === 'Enter') { e.preventDefault(); const v = parseLengthAs(e.target.value.replace(/[′]/g, "'").replace(/[″]/g, '"'), 'in', u); if (v != null) commitEdit(obj, { kind: 'cell', k: r.k, col: c.key }, v, gridSize); setEd(null) }
              }}
              style={{ width: narrow ? Math.min(60, colW - 4) : 60, height: 22, padding: tight ? 0 : '0 4px', border: `${DIM.edit.border}px solid ${DIM.edit.color}`, borderRadius: DIM.edit.radius, background: SX.white, color: fg, fontFamily: 'var(--font-ui)', fontSize: fs, textAlign: 'right' }} />
          : <button type="button" aria-label={`Level ${r.k + 1} ${c.label} ${pbInch(c.value)}`} onClick={() => setEd({ k: r.k, col: c.key })}
              style={{ border: 0, padding: 0, background: 'transparent', color: 'inherit', font: 'inherit', fontWeight: 'inherit', cursor: 'text' }}>{pbInch(c.value)}</button>}
        {c.typed && !on && <button type="button" aria-label={`Reset level ${r.k + 1} ${c.label}`} title="Back to the worked height" data-install-reset
          onClick={() => commitEdit(obj, { kind: 'cell', k: r.k, col: c.key }, null, gridSize)}
          style={{ ...(tight ? { position: 'absolute', right: 0, top: -2 } : { marginLeft: 3 }), width: 14, height: 14, padding: 0, border: 0, borderRadius: 3, background: 'transparent', color: muted, cursor: 'pointer', fontSize: T_FS.label, fontWeight: T_FW.label, lineHeight: '14px' }}>×</button>}
      </td>
    )
  }
  return (
    <div data-pb-install={narrow ? 'narrow' : 'wide'} style={{ display: 'flex', flexDirection: 'column', gap: 6, color: fg, fontSize: T_FS.value, fontWeight: T_FW.value, padding: '4px 10px 10px', fontFamily: 'var(--font-ui)' }}>
      <span style={{ fontWeight: T_FW.button, fontSize: T_FS.button, color: fg }}>INSTALL HEIGHTS · top of beam from floor</span>
      {narrow ? (
        <table role="table" aria-label="Install heights" style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%', tableLayout: 'fixed' }}>
          <thead><tr><th style={{ ...head, textAlign: 'left', width: 34, fontSize: T_FS.value, fontWeight: T_FW.value }}>Line</th>{levels.map(r => <th key={r.k} style={head}>{`L${r.k + 1}`}</th>)}</tr></thead>
          <tbody>
            {ins.cols.map((c, n) => (
              <tr key={c.key} data-install-line={c.key}>
                <td style={{ ...cell, textAlign: 'left', fontSize: T_FS.value, fontWeight: T_FW.value }}>{c.label}</td>
                {levels.map(r => Cell(r, { ...r.cells[n], label: c.label }))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table role="table" aria-label="Install heights" style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead><tr><th style={{ ...head, textAlign: 'left' }}>Level</th>{ins.cols.map(c => <th key={c.key} style={head}>{c.label}</th>)}</tr></thead>
          <tbody>
            {levels.map(r => (
              <tr key={r.k} data-install-row={r.k + 1}>
                <td style={{ ...cell, textAlign: 'left' }}>{r.k + 1}</td>
                {r.cells.map((c, n) => Cell(r, { ...c, label: ins.cols[n].label }))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <span data-install-legend style={{ color: muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{`A = front post. Each ${narrow ? 'row' : 'column'} is one upright line; the installer hangs that level's beam in that hole. Any cell can be typed over.`}</span>
      <span data-install-note style={{ color: muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{pbInstallNote(ins)}</span>
    </div>
  )
}

/** The narrow view: the Front | Side switch (remembered), one view across the full width `w`, the table under Side. */
export function PushbackNarrow({ obj, w, h }) {
  const { objects, T, gridSize } = useCanvasStore(useShallow(s => ({ objects: s.objects, T: s.elevations, gridSize: s.gridSize || 40 })))
  const u = useUnits()
  const view = usePbView(s => s.view)
  const tableH = view === 'side' ? 96 + 22 * Math.max(1, obj.levels || 3) : 0
  const d = useMemo(() => pbDrawing(obj, { objects, T, gridSize, view, box: { w, h: Math.max(220, h - 40 - tableH) }, fontPx: 10, ceilFontPx: paneFontPx({ w, h }) }), [obj, objects, T, gridSize, view, w, h, tableH, u])   // eslint-disable-line react-hooks/exhaustive-deps
  const seg = (v, label) => (
    <button type="button" role="tab" aria-selected={view === v} data-pb-view={v} onClick={() => setPbView(v)}
      style={{ flex: 1, height: 26, border: 0, borderRadius: 6, background: view === v ? C.active : 'transparent', color: view === v ? C.strong : C.muted, fontSize: T_FS.button, fontWeight: T_FW.button, cursor: 'pointer' }}>{label}</button>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div role="tablist" aria-label="Elevation view" style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 8, background: C.inset }}>{seg('front', 'Front')}{seg('side', 'Side')}</div>
      <div data-pb-tab-sheet style={{ borderRadius: 8, overflow: 'clip', backgroundColor: SX.white, backgroundImage: `linear-gradient(${CX.sheetGrid} 1px, transparent 1px), linear-gradient(90deg, ${CX.sheetGrid} 1px, transparent 1px)`, backgroundSize: '14px 14px' }}>
        <ElevationSvg d={d} obj={obj} />
        {view === 'side' && <InstallTable d={d} obj={obj} narrow w={w} />}
      </div>
    </div>
  )
}

export function PushbackElevationPanel() {
  const id = usePbElev(s => s.id)
  const { objects, selectedIds, T, gridSize } = useCanvasStore(useShallow(s => ({ objects: s.objects, selectedIds: s.selectedIds, T: s.elevations, gridSize: s.gridSize || 40 })))
  const u = useUnits()
  const print = usePbPrint(s => s.on)
  const [at, setAt] = useState(null)
  const o = id ? objects.find(x => x.id === id) : null
  const title = useTitle(o)
  useEffect(() => {
    if (!id || selectedIds.length !== 1 || selectedIds[0] === id) return
    const q = objects.find(x => x.id === selectedIds[0])
    if (q?.type === 'rack_pushback') openPbElevation(q.id)
  }, [id, selectedIds, objects])
  useEffect(() => { if (id && !o) closePbElevation() }, [id, o])
  useEffect(() => {
    if (!id) return
    const place = () => {
      const r = document.querySelector('[data-island="right-card"]')?.getBoundingClientRect()
      const rail = document.querySelector('[data-island="rail"]')?.getBoundingClientRect()
      const right = r ? r.left - GAP : window.innerWidth - GAP, left0 = (rail ? rail.right : 0) + GAP, top = r ? r.top : 76
      const w = Math.max(320, Math.min(900, right - left0))
      setAt({ left: right - w, top, w, h: Math.max(360, window.innerHeight - top - 76) })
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
  const levels = o?.levels || 3
  const tableH = 74 + 22 * levels
  const d = useMemo(() => (o && at ? pbDrawing(o, { objects, T, gridSize, view: 'both', box: { w: at.w - 16, h: at.h - HEAD_H - 24 - tableH } }) : null), [o, at, objects, T, gridSize, tableH, u])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!o || o.type !== 'rack_pushback' || !at || !d) return null
  return (
    <div role="dialog" aria-label="Push-back elevation" data-pb-elevation={o.id} data-card-dark
      style={{ position: 'fixed', left: at.left, top: at.top, width: at.w, height: at.h, zIndex: 150, background: C.island, borderRadius: 12,
        boxShadow: SHADOW.float, display: 'flex', flexDirection: 'column', overflow: 'hidden', fontFamily: 'var(--font-ui)' }}>
      <div style={{ height: HEAD_H, display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 0 16px', flexShrink: 0 }}>
        <span data-pb-elevation-title style={{ flex: 1, minWidth: 0, color: C.strong, fontSize: T_FS.title, fontWeight: T_FW.title, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer' }}>
          Print in PDF <Toggle on={print} label="Print elevations in the PDF" onClick={() => setPbPrint(!print)} />
        </label>
        <IconBtn name="Close" label="Close elevation" onClick={closePbElevation} />
      </div>
      <div data-pb-elevation-sheet style={{ margin: '0 8px 8px', flex: 1, minHeight: 0, background: SX.white, borderRadius: 8, overflow: 'auto' }}>
        <ElevationSvg d={d} obj={o} />
        <div style={{ maxWidth: 520 }}><InstallTable d={d} obj={o} /></div>
      </div>
    </div>
  )
}

/** The Elevations tab while push-back `obj` is selected (or its row is picked): its title, the narrow view, Print in PDF,
 *  Side by side. */
export function PushbackSheet({ obj, height = null }) {
  const print = usePbPrint(s => s.on)
  const title = useTitle(obj)
  const box = useRef(null)
  const [size, setSize] = useState({ w: 276, h: 480 })
  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => { const r = el.getBoundingClientRect(); if (r.width > 0) setSize({ w: Math.round(r.width), h: height ?? Math.round(Math.max(320, window.innerHeight - r.top - 110)) }) }
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [height])
  return (
    <div aria-label="Elevations" data-pb-tab={obj.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0, containerType: 'inline-size' }}>
      <span data-pb-elevation-title style={{ margin: '0 12px', flexShrink: 0, color: C.strong, fontSize: T_FS.title, fontWeight: T_FW.title, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
      {/* (pb-round7 1) the sheet scrolls in the card (a deep rack's table is long), its scrollbar in the card's right margin */}
      <div data-pb-scroll style={{ marginLeft: 12, flex: '0 1 auto', minHeight: 0, overflowX: 'hidden', overflowY: 'auto' }}>
        <div ref={box} style={{ width: 'calc(100cqw - 24px)' }}><PushbackNarrow obj={obj} w={size.w} h={size.h} /></div>
      </div>
      <div style={{ margin: '0 12px 12px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
        <label style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer' }}>
          Print in PDF <Toggle on={print} label="Print elevations in the PDF" onClick={() => setPbPrint(!print)} />
        </label>
        <button type="button" className="st-hov" onClick={() => openPbElevation(obj.id)} style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 6, background: C.inset, color: C.text, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer' }}>Side by side</button>
      </div>
    </div>
  )
}

/* ── (pb-round3 5) THE ELEVATIONS TAB'S RACK STYLES: one row per rack style in the layout that is not a beam rack — each
   push-back build ("Push-back P1, P3"), each other type ("Cantilever C1, C2") — under the beam racks' rows, which are
   kept as they are. A click shows that style's elevation in the tab (a beam row: the beam racks' again). ── */
import { pbGroups, pbLevels } from '../export/pbElevationSheet'
import { TYPE_NAMES } from '../racks/setups'
import { laneSpec } from '../racks/laneEngine'
import { rackColors } from '../render/rackFamily'
import { BEAM_TYPES as BEAM_RACKS } from '../utils/rackTypes'
import { T_FS, T_FW } from './type.js'
import { C as SX, SHADOW, CX, LINE_W, DIM } from '../theme/style.js'
/** The picked row: a style's key, 'beam' (a beam row was clicked), or null (none yet: the tab may show the first push-back). */
export const usePbPick = create(() => ({ key: null }))
/** The layout's rack styles that are not beam racks: [{ key, kind: 'pushback' | 'other', type, label, sub, rack }]. */
export function rackStyles(objects, T, gridSize = 40) {
  const out = []
  for (const g of pbGroups(objects, { gridSize, elevations: T })) {
    const s = laneSpec(g.racks[0], gridSize), V = pbLevels(g.racks[0], T)
    out.push({ key: 'pb:' + g.racks[0].id, kind: 'pushback', type: 'rack_pushback', label: `Push-back ${g.tags.join(', ')}`, sub: `${s.lanes} lanes × ${s.deep} deep × ${V} levels`, rack: g.racks[0] })
  }
  const N = checkNames(objects, T, gridSize), by = new Map()
  for (const o of objects) {
    if (typeof o?.type !== 'string' || !o.type.startsWith('rack_') || BEAM_RACKS.has(o.type) || o.type === 'rack_pushback' || !(o.width > 0)) continue
    if (!by.has(o.type)) by.set(o.type, [])
    by.get(o.type).push(o)
  }
  for (const [t, rs] of by) out.push({ key: 'type:' + t, kind: 'other', type: t, label: `${TYPE_NAMES[t] || t.replace('rack_', '')} ${[...new Set(rs.map(r => N.rack(r.id)))].join(', ')}`, sub: 'Its elevation is not drawn yet', rack: rs[0] })
  return out
}
/** The style rows (inside the tab's list, after the beam rows). */
export function StyleRows({ styles, pickedKey }) {
  return styles.map(st => {
    const on = st.key === pickedKey
    return (
      <div key={st.key} role="listitem" className="st-hov" data-style-row={st.key} aria-selected={on} data-on={on || undefined} onClick={() => usePbPick.setState({ key: st.key })}
        style={{ height: 48, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px 0 10px', borderRadius: 8, cursor: 'pointer', background: on ? C.active : 'transparent' }}>
        <span aria-hidden style={{ width: 10, height: 10, flexShrink: 0, borderRadius: 2, background: rackColors(st.type)?.icon || C.muted }} />
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: C.strong }}>{st.label}</span>
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>{st.sub}</span>
        </span>
      </div>
    )
  })
}
/** A picked style's elevation in the tab: a push-back's narrow view, another type's note. */
export function StyleView({ style, height }) {
  const objects = useCanvasStore(s => s.objects)
  const o = objects.find(x => x.id === style.rack.id) || style.rack
  if (style.kind === 'pushback') return <div data-style-view={style.key} style={{ marginLeft: 12, flexShrink: 0, maxHeight: height, overflowX: 'hidden', overflowY: 'auto' }}><div style={{ width: 276 }}><PushbackNarrow obj={o} w={276} h={height} /></div></div>
  return <div data-style-view={style.key} style={{ margin: '0 12px', height: 120, borderRadius: 8, background: SX.white, color: SX.planText, fontSize: T_FS.value, fontWeight: T_FW.value, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, textAlign: 'center' }}>{style.label}: its elevation is not drawn yet.</div>
}
