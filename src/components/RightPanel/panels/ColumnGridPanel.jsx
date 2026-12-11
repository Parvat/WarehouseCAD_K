import { useEffect, useState } from 'react'
import { parseLength } from '../../../utils/units'   // (units)
import { useCanvasStore } from '../../../store/useCanvasStore'
import { useShallow } from 'zustand/react/shallow'
import { C, fieldBox, Grid2, Note, Sec, Caption, LockedFields, IconBtn, Seg, Btn } from '../../../studio/cardParts'
import { useColumnPick, clearColumnPick } from '../../../canvas2/columnPick'   // (dealer-fixes-a 3)
import { notify } from '../../../utils/notice'
import { toggleLock } from '../../../utils/layers'
import { gridBuilding, gridParams, gridResult, sizeGrid, onWalls, unevenAxis, setWallLines, respaceAxis } from '../../../utils/columnGrid'
import { expandColumnGrid } from '../../../generate/columnCheck'
import { ftIn } from '../../../utils/bom'
import { T_FS, T_FW } from '../../../studio/type.js'

// ── Column Grid card (col-grid round; STUDIO.md §7a Columns) ──────────────────────────────────────────────────────
// As the colgrid mockup draws it: the head (Column grid, what it is), then SPACING (X, Y — Varies once a line has been
// moved by hand; a spacing typed makes that axis even again), Columns on the walls Yes / No (col-bubbles round, in place
// of the offsets: Yes — a line on all four walls; No — none on a wall; switching only adds or takes away the wall lines,
// the inside lines never moved; read from the saved lines, so a grid loads as it was), COLUMN (Width, Depth — the lines stay), values in feet-inches (50′, 12″); then
// RESULT: Columns 4 × 3 = 12, Gridlines A–D · 1–3, Last bay X / Y. Typing redraws the grid live; leaving a field (Enter)
// is one undo step; Esc puts it back. Lines are laid again only when a spacing or Yes / No changes.

/** Feet from typed text — 25, 25', 25 ft, 24' 9", 24′-9″, 9" — 0 allowed (an offset of 0: on the wall); null when not
 *  a length. */
export const feetOf = (t) => {
  const u = parseLength(t); if (u != null) return u   // (units) one parser for every length (utils/units.js)
  const s = String(t ?? '').trim().replace(/′/g, "'").replace(/″/g, '"').replace(/\s*ft\b\.?/gi, "'").replace(/\s*in\b\.?/gi, '"')
  let m = s.match(/^(\d+(?:\.\d+)?)\s*'\s*-?\s*(?:(\d+(?:\.\d+)?)\s*"?)?$/)
  if (m) return Number(m[1]) + (m[2] ? Number(m[2]) / 12 : 0)
  m = s.match(/^(\d+(?:\.\d+)?)\s*"$/)
  if (m) return Number(m[1]) / 12
  m = s.match(/^(\d+(?:\.\d+)?)$/)
  return m ? Number(m[1]) : null
}
export const inchesOf = (t) => { const s = String(t).trim(); if (/['′"″]|ft|in/.test(s)) { const f = feetOf(s); return f == null ? null : f * 12 } const v = Number(s); return Number.isFinite(v) ? v : null }
const words = (ft) => ftIn(ft * 12)

/** One typed field: `show` the value; `parse` text → number or null; `min` the smallest it takes. */
function GridField({ aria, label, show, parse, min, onLive, onDone, onCancel }) {
  const [text, setText] = useState(show)
  const [editing, setEditing] = useState(false)
  useEffect(() => { if (!editing) setText(show) }, [show, editing])
  const ok = (t) => { const v = parse(t); return v != null && v >= min ? v : null }
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>{label}</span>
      <input type="text" aria-label={aria} value={text} className="st-field" style={fieldBox(true)}
        onFocus={e => { setEditing(true); e.target.select() }}
        onChange={e => { setText(e.target.value); const v = ok(e.target.value); if (v != null) onLive(v) }}
        onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { onCancel(); setEditing(false); setText(show); e.currentTarget.blur() } }}
        onBlur={() => { setEditing(false); onDone() }} />
    </label>
  )
}

/** The card's head (colgrid mockup): the title with the Columns layer's padlock at its right (icon only — col-card round),
 *  and what the grid is. */
export function ColumnGridHead() {
  const colsLocked = useCanvasStore(s => !!s.layers.find(l => l.id === 'columns')?.locked)
  const tip = colsLocked ? 'Columns layer locked — Unlock (Ctrl+L)' : 'Lock the Columns layer (Ctrl+L)'
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span data-column-title style={{ flex: 1, color: C.strong, fontSize: T_FS.title, fontWeight: T_FW.title }}>Column grid</span>
        <IconBtn name="Lock" label={colsLocked ? 'Unlock' : 'Lock'} title={tip} active={colsLocked} onClick={() => toggleLock(useCanvasStore)} />
      </div>
      <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, lineHeight: 1.45 }}>Fixed structure. Resizing the building adds or removes columns, never re-spaces them.</span>
    </>
  )
}

/** The card's blocks after the head: Spacing, Columns on the walls, Column, Result. */
export function ColumnGridPanel({ obj, locked = false }) {
  const { objects, gridSize: gsRaw } = useCanvasStore(useShallow(s => ({ objects: s.objects, gridSize: s.gridSize })))
  const gs = gsRaw || 40
  const fp = gridBuilding(objects, obj)
  const p = gridParams(obj, fp, gs)
  const res = gridResult(obj, objects, gs, expandColumnGrid)
  // live: the store written as typed (no undo step); the field left: one undo step, or none when nothing changed
  const [start, setStart] = useState(null)
  const walls = onWalls(obj, fp)
  /* the patch for field `k` typed as `v`: a spacing lays that axis again (the other kept exactly), a column size leaves
     every line where it is */
  const patchFor = (cur, k, v) => {
    const f = gridBuilding(useCanvasStore.getState().objects, cur), q = { ...gridParams(cur, f, gs), [k]: v }
    if (k === 'wIn' || k === 'dIn') return sizeGrid(cur, q.wIn, q.dIn, gs)
    // (col-bubbles fix: Yes — wall to wall, a line on both; No — from the first line, never centred)
    return respaceAxis(start || cur, f, k === 'spX' ? 'x' : 'y', v * gs, onWalls(start || cur, f), gs)
  }
  const live = (k) => (v) => {
    const st = useCanvasStore.getState(), cur = st.objects.find(o => o.id === obj.id)
    if (!cur) return
    if (!start) setStart(cur)
    st.updateObject(obj.id, patchFor(start || cur, k, v))
  }
  /* Columns on the walls, Yes / No (col-bubbles fix): only the wall lines and their columns added or taken away — every
     inside line stays where it is, never centred — one undo step */
  const setWalls = (on) => {
    const st = useCanvasStore.getState(), cur = st.objects.find(o => o.id === obj.id), f = cur && gridBuilding(st.objects, cur)
    if (!cur || !f || on === onWalls(cur, f)) return
    st.commitObjectUpdate(obj.id, setWallLines(cur, f, on, gs))
  }
  const done = () => {
    const st = useCanvasStore.getState(), cur = st.objects.find(o => o.id === obj.id)
    if (start && cur && JSON.stringify(start) !== JSON.stringify(cur)) st.commitObjectUpdate(obj.id, {})
    setStart(null)
  }
  const cancel = () => { if (start) useCanvasStore.getState().updateObject(obj.id, start); setStart(null) }
  const ft = (k, label, aria, min, uneven) => <GridField key={k} aria={aria} label={label} show={uneven ? 'Varies' : words(p[k])} parse={feetOf} min={min} onLive={live(k)} onDone={done} onCancel={cancel} />
  const inch = (k, label, aria) => <GridField key={k} aria={aria} label={label} show={`${Math.round(p[k] * 100) / 100}″`} parse={inchesOf} min={1} onLive={live(k)} onDone={done} onCancel={cancel} />
  const removed = obj.removedCols?.length || 0
  const pick = useColumnPick(s => s.pick), extra = useColumnPick(s => s.extra), picked = pick && pick.gridId === obj.id ? 1 + extra.length : 0
  const deleteGrid = () => { clearColumnPick(); const st = useCanvasStore.getState(); st.selectObject(obj.id, false); st.deleteSelected(); notify('Column grid deleted', null, { undo: true }) }
  const pair = (a, b) => <LockedFields locked={locked}><Grid2>{a}{b}</Grid2></LockedFields>
  const row = (label, value, data) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
      <span style={{ color: C.icon, fontSize: T_FS.value, fontWeight: T_FW.value }}>{label}</span>
      <span {...{ [data]: '' }} style={{ color: C.strong, fontSize: T_FS.button, fontWeight: T_FW.button, whiteSpace: 'nowrap', textAlign: 'right', marginLeft: 'auto' }}>{value}</span>
    </div>
  )
  return (
    <>
      <Sec label={<Caption>Spacing</Caption>}>{pair(ft('spX', 'X spacing', 'Column X spacing', 1, unevenAxis(obj, fp, 'x')), ft('spY', 'Y spacing', 'Column Y spacing', 1, unevenAxis(obj, fp, 'y')))}</Sec>
      <Sec gap={8}>
        <LockedFields locked={locked}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1, color: C.text, fontSize: T_FS.value, fontWeight: T_FW.value }}>Columns on the walls</span>
            <div style={{ width: 88 }}>
              <Seg aria="Columns on the walls" value={walls} onChange={setWalls} options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]} />
            </div>
          </div>
        </LockedFields>
        <span data-walls-note style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, lineHeight: 1.45 }}>{walls ? 'Wall columns sit fully inside, face against the wall.' : 'No columns on the walls.'}</span>
      </Sec>
      <Sec label={<Caption>Column</Caption>}>{pair(inch('wIn', 'Width', 'Column width'), inch('dIn', 'Depth', 'Column depth'))}</Sec>
      <Sec data-column-result gap={6} label={<Caption>Result</Caption>}>
        {row('Columns', res.nx * res.ny === res.count ? `${res.nx} × ${res.ny} = ${res.count}` : String(res.count), 'data-column-count')}
        {row('Gridlines', res.range, 'data-column-range')}
        {/* the last bay each way, its own row (col-card round: one row overflowed) */}
        {res.lastX != null && row('Last bay X', words(res.lastX), 'data-column-last-x')}
        {res.lastY != null && row('Last bay Y', words(res.lastY), 'data-column-last-y')}
        {removed > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1, color: C.icon, fontSize: T_FS.value, fontWeight: T_FW.value }}>Deleted columns</span>
            <span data-column-removed style={{ color: C.strong, fontSize: T_FS.button, fontWeight: T_FW.button }}>{removed}</span>
            <LockedFields locked={locked}><button type="button" className="st-hov" aria-label="Restore deleted columns" title="Put the deleted columns back"
              onClick={() => useCanvasStore.getState().commitObjectUpdate(obj.id, { removedCols: [] })}
              style={{ height: 24, padding: '0 8px', border: 0, borderRadius: 6, background: C.inset, color: C.accent, fontSize: T_FS.label, fontWeight: T_FW.label, cursor: 'pointer' }}>Restore</button></LockedFields>
          </div>
        )}
        {res.none && <Note level="warning" role="alert" data-column-warning>No column inside the building at this spacing — check the values.</Note>}
      </Sec>
      {/* (dealer-fixes-a 3) a column picked: Delete takes only it; the whole grid goes from here */}
      <Sec gap={8}>
        {picked > 0 && <span data-columns-picked style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, lineHeight: 1.45 }}>{picked === 1 ? '1 column selected' : `${picked} columns selected`} · the Delete key deletes only {picked === 1 ? 'it' : 'them'}.</span>}
        <LockedFields locked={locked}><Btn kind="danger" aria-label="Delete column grid" onClick={deleteGrid} style={{ width: '100%' }}>Delete column grid</Btn></LockedFields>
      </Sec>
    </>
  )
}
