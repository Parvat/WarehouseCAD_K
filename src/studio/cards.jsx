import { namesFor } from '../utils/rackTypes'
import { useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { useBayLedger } from '../components/RightPanel/useBayLedger'
import { getLayoutCapacity, getRackCapacity } from '../utils/capacity'
import { useColumnCheck } from '../generate/useColumnCheck'
import { usableCapacity, rackPositionsLost } from '../generate/usableCapacity'
import { levelsResolver, typeById } from '../utils/elevations'
import { selectionCells, cellTypes } from '../utils/elevSelection'
import { setRackDepths } from '../utils/rackDepthAction'
import { withAnchoredPosition } from '../utils/bayAnchor'
import { pxToFtInCard as pxToFtIn } from '../utils/units'   // (units) the project's units, as a card shows them (mm in metric)
import { zoneSized } from '../utils/floorClamp'
import { ZONE_KINDS } from '../utils/zones'   // (zones-fix) the zone kinds are back
import { parseFeet } from '../components/RightPanel/panels/RackingAreaPanel'
import { BeamSelect, changeBayUpdate } from '../components/RightPanel/panels/RackRowPanelCore'
import { BEAM_PRESETS_IN } from '../utils/bayBeam'
import { RulesSwitch } from './RulesSwitch'   // (rules E) Rules: <set> ▾
import { useLayoutCheck, goToIssue, issueKey, remindersLabel, shownCheck, markCheckItem } from '../utils/layoutCheck'
import { getCanvasContainerSize } from '../utils/canvasContainer'
import { openSetup, nameOf } from '../utils/project'
import { RowGroupNote } from '../canvas2/RowGroupBar'
import { useLocked } from './useLocked'
import { CardLock } from './CardLock'
import { Head, BigFigure, Sec, Grid2, Field, InlineField, TextInput, NumInput, SelectField, Row, ToggleRow, Totals, Hint,
  Tag, CountChip, IconBtn, C, MONO, LEVEL, LockedFields } from './cardParts'
import { isDefaultUnits, fmtLength, unitsNow } from '../utils/units'   // (units) the project's units
import { isDeep, deepOf, deepGapOf, acrossIn as deepAcrossIn } from '../utils/deep'   // (r2-double-deep)
import { slideOffColumn } from '../utils/slideOffColumn'   // (fill-columns-e)
import { doFix } from '../utils/checkWords'   // (bom-setups B2) Check's Fix button
import { useRowGroup } from '../utils/rowGroupTool'
import { T_FS, T_FW } from './type.js'
import { C as SX, LINE_W, STATE } from '../theme/style.js'
import { setGroupBays, rowBays } from '../utils/groupBays'   // (dealer-fixes-a 1)
import { useSettledStore, useSettledObjects } from '../canvas2/settled'   // (drag-perf-bar) held still during a drag

/* The right card's blocks for the states drawn in the mockups (design/studio/Studio.dc.html): nothing selected (C7),
   a rack (C1), a zone (C6) and Check layout (C5). Every other section uses the same parts (cardParts.jsx). */

const RACK_NAME = namesFor('card')   // utils/rackTypes.js (R1)
const isFp = (o) => typeof o?.type === 'string' && o.type.startsWith('fp_')
const n = (v) => (v ?? 0).toLocaleString('en-US')
/** feet and inches as the mockup writes them: 8′ 0″, 42″ */
export const ftIn = (inches) => {
  if (!isDefaultUnits()) return fmtLength(inches, 'card', 'space')   // (units) the card in the project's units
  const ft = Math.floor(Math.abs(inches) / 12), inc = Math.round((Math.abs(inches) % 12) * 10) / 10
  if (inc === 12) return `${ft + 1}′ 0″`
  return ft === 0 ? `${inc}″` : `${ft}′ ${inc}″`
}

/** The layout's figures: gross positions, usable (after column and narrow-aisle losses), racks, the building. */
export function useLayoutFigures() {
  const { objects, gridSize, elevations } = useSettledStore((s => ({ objects: s.objects, gridSize: s.gridSize || 40, elevations: s.elevations })))
  const ledger = useBayLedger(objects, gridSize)
  const { result, profile } = useColumnCheck()
  return useMemo(() => {
    const gross = getLayoutCapacity(objects, undefined, ledger, levelsResolver(elevations)).total   // (lane-positions: a lane rack's levels)
    // held to the project forklift, as the X marks are (canvas2/Overlays.jsx) and the layout summary (utils/summary.js)
    const { usable } = usableCapacity(objects, { profile, check: result, ledger, gridSize, elevations })
    const racks = objects.filter(o => RACK_NAME[o.type]).length
    const fp = objects.find(isFp)
    return { gross, usable, racks, building: fp ? (isDefaultUnits() ? `${Math.round(fp.width / gridSize)}′ × ${Math.round(fp.height / gridSize)}′` : `${pxToFtIn(fp.width, gridSize)} × ${pxToFtIn(fp.height, gridSize)}`) : null }
  }, [objects, ledger, result, profile, gridSize, elevations])
}

/* (the Layout block it fed — positions · usable · racks — is the layout summary now: studio/summaryCards.jsx) */

/** C7: nothing selected. */
export function NothingSelected() {
  return (
    <Head last={false}>
      <span style={{ color: C.strong }}>Nothing selected</span>
      <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>Click a rack, zone or wall to edit it.</span>
    </Head>
  )
}

/** The selection's elevation as the C1 chip: its colour and name (read-only — elevations are set in the Elevations tab). */
function ElevationChip() {
  const { objects, T, selectedIds, activeBaySelection } = useSettledStore((s => ({ objects: s.objects, T: s.elevations, selectedIds: s.selectedIds, activeBaySelection: s.activeBaySelection })))
  const types = useMemo(() => (T ? cellTypes(objects, T, selectionCells({ objects, selectedIds, activeBaySelection })) : []), [objects, T, selectedIds, activeBaySelection])
  if (!types.length) return null
  const t = types.length === 1 ? typeById(T, types[0].id) : null
  return (
    <Row label="Elevation" title="Set elevations in the Elevations tab">
      <span aria-label="Elevation" style={{ display: 'flex', alignItems: 'center', gap: 6, height: 26, padding: '0 8px', borderRadius: 6, background: C.inset, fontSize: T_FS.value, fontWeight: T_FW.value, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
        {t && <span style={{ width: 8, height: 8, borderRadius: 2, background: t.color, flexShrink: 0 }} />}
        {t ? nameOf(T, t) : `mixed — ${types.map(x => { const y = typeById(T, x.id); return `${y ? nameOf(T, y) : '—'} (${x.bays})` }).join(', ')}`}
      </span>
    </Row>
  )
}

/** The rack's four fields — Bays · Beam · Depth · Flue (or Upright) — one undo step each; `group`: the C8 order (Bays ·
 *  Depth · Beam · Flue). The card's own writes, shared by C1 and the Row group's C8. */
export function RackFields({ obj, newBeam, setNewBeam, group = false, rows = null }) {
  const locked = useLocked(obj)
  const { commitObjectUpdate, gridSize } = useCanvasStore(useShallow(s => ({ commitObjectUpdate: s.commitObjectUpdate, gridSize: s.gridSize || 40 })))
  const beams = obj.beams || [96], upIn = obj.uprightWidth || 3
  const activeBay = obj.activeBayIdx ?? null
  const beamShown = activeBay !== null ? beams[activeBay] : newBeam
  /* Bays: a count — bays added (the next new bay's beam) or taken off the far end, one undo step, the start held */
  const setBays = (count) => {
    // (dealer-fixes-a 1) a Row group's: exactly that many bays in every row of it, one undo step
    if (rows) { setGroupBays(useCanvasStore, rows, obj, count, newBeam); return }
    const c = Math.max(1, Math.min(200, Math.round(count)))
    if (c === beams.length) return
    const nb = c > beams.length ? [...beams, ...Array(c - beams.length).fill(newBeam)] : beams.slice(0, c)
    const w = ((upIn * (nb.length + 1) + nb.reduce((s, b) => s + b, 0)) / 12) * gridSize
    commitObjectUpdate(obj.id, withAnchoredPosition(obj, { beams: nb, width: w }))
  }
  const ownRow = rows && rows.find(r => r.ids.includes(obj.id))
  const baysShown = ownRow && ownRow.ids.length > 1 ? rowBays(useCanvasStore.getState().objects, ownRow.ids, gridSize) : beams.length
  const flue = obj.flueSpaceIn || 9
  const setFlue = (f) => {
    const oldFlueH = (flue / 12) * gridSize, rowH = (obj.height - oldFlueH) / 2, newH = rowH * 2 + (f / 12) * gridSize
    commitObjectUpdate(obj.id, withAnchoredPosition(obj, { flueSpaceIn: f, flueBaseIn: f, height: newH }))
  }
  const f = {
    bays: (
          <Field label="Bays"><NumInput aria="Bays" value={baysShown} min={1} onCommit={setBays} /></Field>
    ),
    beam: (
          <Field label={activeBay !== null ? `Bay ${activeBay + 1} beam` : 'Beam'}>
            <SelectField aria={activeBay !== null ? `Bay ${activeBay + 1} beam` : 'New bay beam'} value={BEAM_PRESETS_IN.includes(beamShown) ? String(beamShown) : 'other'}
              onChange={e => { const v = Number(e.target.value); if (!Number.isFinite(v)) return; activeBay !== null ? commitObjectUpdate(obj.id, changeBayUpdate(obj, activeBay, v, gridSize)) : setNewBeam(v) }}>
              {!BEAM_PRESETS_IN.includes(beamShown) && <option value="other">{ftIn(beamShown)}</option>}
              {BEAM_PRESETS_IN.map(b => <option key={b} value={String(b)}>{ftIn(b)}</option>)}
            </SelectField>
          </Field>
    ),
    depth: (
          <Field label="Depth" title="This rack only — against a wall it keeps its wall clearance and grows away from the wall; otherwise about its centre">
            <TextInput aria="Rack depth" value={`${obj.depthIn ?? 42}″`} onCommit={t => { const v = parseFloat(String(t).replace(/[″"s]|in/g, '')); if (Number.isFinite(v) && v > 0 && v !== (obj.depthIn ?? 42)) setRackDepths(useCanvasStore, [obj.id], v) }} />
          </Field>
    ),
    flue: (
          obj.type === 'rack_double_row'
            ? <Field label="Flue"><SelectField aria="Flue" value={String(flue)} onChange={e => setFlue(Number(e.target.value))}>
                {[6, 9, 12].map(f => <option key={f} value={String(f)}>{f}″</option>)}
                {![6, 9, 12].includes(flue) && <option value={String(flue)}>{flue}″</option>}
              </SelectField></Field>
            : <Field label="Upright"><SelectField aria="Upright" value={String(upIn)} onChange={e => {
                const u = Number(e.target.value), w = ((u * (beams.length + 1) + beams.reduce((s, b) => s + b, 0)) / 12) * gridSize
                commitObjectUpdate(obj.id, withAnchoredPosition(obj, { uprightWidth: u, width: w }))
              }}>{[3, 4].map(u => <option key={u} value={String(u)}>{u}″</option>)}</SelectField></Field>
    ),
  }
  return (
    <Sec aria-label="Rack fields">
      <LockedFields locked={locked}>
        <Grid2>
          {group ? <>{f.bays}{f.depth}{f.beam}{f.flue}</> : <>{f.bays}{f.beam}{f.depth}{f.flue}</>}
        </Grid2>
        {!group && isDeep(obj) && <DeepFields obj={obj} />}
      </LockedFields>
    </Sec>
  )
}

/** (r2-double-deep) A double-deep rack's own fields: Levels (its elevation's), Number deep (2 …), Deep spacing (in) and
 *  Back-to-back — each one undo step; the rack re-sized across about its centre (utils/deep.js acrossIn). */
export function DeepFields({ obj, showLevels = true }) {
  const { commitObjectUpdate, gridSize, elevations } = useCanvasStore(useShallow(s => ({ commitObjectUpdate: s.commitObjectUpdate, gridSize: s.gridSize || 40, elevations: s.elevations })))
  const lv = levelsResolver(elevations), levels = lv ? lv(obj, 0, 0) : (obj.levels || 1)
  const apply = (patch) => {
    const next = { ...obj, ...patch }, H = (deepAcrossIn(next) / 12) * gridSize
    commitObjectUpdate(obj.id, { ...patch, height: H, y: obj.y + (obj.height - H) / 2 })
  }
  const b2b = obj.type === 'rack_double_row'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
      <Grid2>
        {showLevels && <Field label="Levels" title="Set by its elevation (Elevations tab)"><span aria-label="Levels" style={{ fontFamily: 'var(--font-mono)', fontSize: T_FS.value, fontWeight: T_FW.value, padding: '6px 0' }}>{levels}</span></Field>}
        <Field label="Number deep"><NumInput aria="Number deep" value={deepOf(obj)} min={2} step={1} onCommit={v => { const n = Math.max(2, Math.min(6, Math.round(v))); if (n !== deepOf(obj)) apply({ deep: n }) }} /></Field>
        <Field label="Deep spacing (in)"><NumInput aria="Deep spacing (in)" value={deepGapOf(obj)} min={0} step={1} onCommit={v => { if (v >= 0 && v !== deepGapOf(obj)) apply({ deepGapIn: v }) }} /></Field>
      </Grid2>
      <ToggleRow label="Back-to-back" aria="Back-to-back" title={b2b ? 'Two double-deep faces back to back across a flue' : 'One double-deep face'} on={b2b}
        onClick={() => apply(b2b ? { type: 'rack_row' } : { type: 'rack_double_row', flueSpaceIn: obj.flueSpaceIn || 9 })} />
    </div>
  )
}

/** C1: a beam rack row — its name, positions and usable, Bays · Beam · Depth · Flue, the elevation, the column
 *  check's two switches. `beam` is the rack panel's beam state (the picked bay's, else the next new bay's). */
export function RackMain({ obj, newBeam, setNewBeam }) {
  const { objects, gridSize, elevations } = useSettledStore((s => ({ objects: s.objects, gridSize: s.gridSize || 40, elevations: s.elevations })))
  const ledger = useBayLedger(objects, gridSize)
  const { result, profile, showMarks, setShowMarks, pickBothSides, setPickBothSides } = useColumnCheck()
  const entry = ledger.racks.get(obj.id)
  const full = getRackCapacity(obj, undefined, levelsResolver(elevations))
  const total = full && entry && entry.uncounted ? entry.positions : (full?.total || 0)
  const lost = useMemo(() => rackPositionsLost(obj.id, objects, { profile, check: result, ledger, gridSize, elevations }), [obj.id, objects, result, profile, ledger, gridSize, elevations])
  const usable = Math.max(0, total - lost)
  const row = obj.rowIndex != null ? ` · row ${obj.rowIndex}` : ''
  return (
    <>
      <Head caption={`${isDeep(obj) ? 'Double-deep' : RACK_NAME[obj.type] || 'Rack'}${row}`} right={<CardLock obj={obj} />}>
        <BigFigure value={n(total)} unit="positions" right={`${n(usable)} usable`} />
      </Head>
      <RackFields obj={obj} newBeam={newBeam} setNewBeam={setNewBeam} />
      <Sec aria-label="Rack checks">
        <ElevationChip />
        <ToggleRow label="Require pick both sides" aria="Require pick from both sides" title="A column with clear space on only one side is accessible by default (drivable + pickable from the far side). Turn this on to flag those too." on={pickBothSides} onClick={() => setPickBothSides(!pickBothSides)} />
        <ToggleRow label="Show markings" on={showMarks} onClick={() => setShowMarks(!showMarks)} />
      </Sec>
    </>
  )
}

/** C8: a Row group's row being edited — "Editing row 14 · changes go to all 6", the group's positions, the rack's fields
 *  (Bays · Depth · Beam · Flue), the pending edit's note (canvas2/RowGroupBar.jsx RowGroupNote). An edit here goes to
 *  every row of the group as the Row group says (Ask / Auto apply — utils/rowGroupTool.js). */
export function RowGroupMain({ obj, newBeam, setNewBeam, rows }) {
  const { objects, gridSize, elevations } = useSettledStore((s => ({ objects: s.objects, gridSize: s.gridSize || 40, elevations: s.elevations })))
  const ledger = useBayLedger(objects, gridSize)
  const total = useMemo(() => {
    let t = 0
    for (const r of rows) for (const id of r.ids) {
      const o = objects.find(x => x.id === id), e = ledger.racks.get(id), full = o && getRackCapacity(o, undefined, levelsResolver(elevations))
      t += full && e && e.uncounted ? e.positions : (full?.total || 0)
    }
    return t
  }, [rows, objects, ledger, elevations])
  const name = obj.rowIndex != null ? `row ${obj.rowIndex}` : 'this row'
  return (
    <>
      <div aria-label="Row group edit" style={{ padding: '8px 16px 12px', display: 'flex', flexDirection: 'column', gap: 4, borderBottom: `${LINE_W.line}px solid ${C.divider}` }}>
        <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>Editing {name} · changes go to all {rows.length}</span>
        <BigFigure value={n(total)} unit="positions in group" />
      </div>
      <RackFields obj={obj} newBeam={newBeam} setNewBeam={setNewBeam} group rows={rows} />
      <RowGroupNote />
    </>
  )
}

/** C6: a zone — its kind, its name, an exact width and length (one undo step; the edge against a wall stays). */
export function ZoneMain({ obj }) {
  const locked = useLocked(obj)
  const commitObjectUpdate = useCanvasStore(s => s.commitObjectUpdate)
  const gridSize = useCanvasStore(s => s.gridSize) || 40
  const kind = ZONE_KINDS.find(z => z.type === obj.type)?.label || 'Zone'
  /* typed as the field shows it (40′ 0″) or plainly (40, 40' 6") */
  const size = (key) => (text) => {
    const ft = parseFeet(String(text).replace(/′/g, "'").replace(/″/g, '"'))
    if (ft == null) return
    const st = useCanvasStore.getState(), cur = st.objects.find(o => o.id === obj.id)
    if (!cur || Math.abs(ft * gridSize - cur[key]) < 1e-6) return
    commitObjectUpdate(obj.id, zoneSized(st.objects, cur, { [key]: ft * gridSize }, { gridSize }))
  }
  return (
    <div aria-label="Zone settings" style={{ padding: '8px 16px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 28 }}><span style={{ flex: 1, color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>Zone · {kind}</span><CardLock obj={obj} /></div>
      <LockedFields locked={locked}>
        <InlineField label="Name"><TextInput words aria="Zone name" value={obj.label || ''} onCommit={t => commitObjectUpdate(obj.id, { label: t })} /></InlineField>
        <Grid2>
          <Field label="Width"><TextInput aria="Zone width" value={ftIn(obj.width / gridSize * 12)} onCommit={size('width')} /></Field>
          <Field label="Length"><TextInput aria="Zone length" value={ftIn(obj.height / gridSize * 12)} onCommit={size('height')} /></Field>
        </Grid2>
      </LockedFields>
      <Hint>No racking is placed inside a zone. Its edges count as walls.</Hint>
    </div>
  )
}

/* an item's title and its detail: the text before " — " is the title, the rest the detail */
const split = (text) => { const i = text.indexOf(' — '); return i > 0 ? [text.slice(0, i), text.slice(i + 3)] : [text, null] }

/** C5: Check layout — the counts, every item with its level tag (a click zooms to it and stays highlighted), the
 *  usable / total figures. Reminders are the Note level and open Project settings. Each item has Mark as OK: a marked
 *  item stays in the list, greyed, at the bottom, with Undo mark — it no longer counts (utils/layoutCheck.js). */
export function CheckCard() {
  const T = useCanvasStore(s => s.elevations)
  const result = shownCheck(useLayoutCheck(s => s.result), T)
  const close = useLayoutCheck(s => s.close)
  const hiKey = useLayoutCheck(s => s.highlight?.key)
  const f = useLayoutFigures()
  // (fill-columns-e) Slide off column: what a click that could not slide said, per item
  const [slideSaid, setSlideSaid] = useState({})
  if (!result) return null
  const items = [
    ...result.errors.map(it => ({ it, level: 'error' })),
    ...result.warnings.map(it => ({ it, level: 'warning' })),
    ...(result.reminders || []).map(it => ({ it, level: 'note', reminder: true })),
    ...result.marked.map(it => ({ it, level: it.level, marked: true })),
  ]
  const counts = { error: result.errors.length, warning: result.warnings.length, note: (result.reminders || []).length }
  return (
    <div aria-label="Layout check" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px 10px', flexShrink: 0 }}>
        <span style={{ fontSize: T_FS.title, fontWeight: T_FW.title, color: C.strong }}>Check layout</span>
        {['error', 'warning', 'note'].map(l => counts[l] > 0 && <CountChip key={l} level={l} n={counts[l]} />)}
        <span style={{ marginLeft: 'auto' }}><IconBtn name="Close" label="Close layout check" onClick={close} size={26} color={C.muted} /></span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', padding: '0 16px 8px', flexShrink: 0 }}><RulesSwitch /></div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '0 8px 8px', overflowY: 'auto', minHeight: 0 }}>
        {!items.length && <span style={{ padding: '0 8px 8px', color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>{remindersLabel(result) || 'No issues found.'}</span>}
        {items.map(({ it, level, reminder, marked }, i) => {
          const [t, d] = split(it.text)
          const on = !reminder && hiKey === issueKey(it)
          return (
            <div key={it.kind + i} data-check-item={reminder ? undefined : issueKey(it)} data-check-marked={marked ? 'true' : undefined} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 4, borderRadius: 8, background: on ? C.inset : 'transparent', opacity: marked ? STATE.disabledOpacity : 1 }}>
              <button type="button" className="st-hov" aria-label={it.text} title={reminder ? 'Open Project settings' : 'Show it on the drawing'}
                onClick={() => (reminder ? openSetup('settings') : goToIssue(useCanvasStore, it, getCanvasContainerSize()))}
                style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, padding: 10, border: 0, borderRadius: 8, background: 'transparent', textAlign: 'left', color: C.text, cursor: 'pointer' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Tag level={level} /><span style={{ fontSize: T_FS.value, fontWeight: T_FW.value, color: C.strong }}>{t}</span>{marked && <span style={{ fontSize: T_FS.label, fontWeight: T_FW.label, color: C.muted }}>Marked as OK</span>}</span>
                {d && <span style={{ fontSize: T_FS.value, fontWeight: T_FW.value, lineHeight: 1.45, color: C.muted }}>{d}</span>}
              </button>
              {/* (bom-setups B2) a fix that is one move (a rack moved by the stated distance, a drive-in's entry flipped): Fix does
                  exactly that — one undo; more than one way: the text alone */}
              {!reminder && !marked && it.fixAction && (
                <span style={{ order: 3, flexBasis: '100%', display: 'flex', padding: '0 10px 8px' }}>
                  <button type="button" className="st-hov" aria-label={`Fix: ${it.fix}`} data-fix={issueKey(it)} title={`${it.fix.charAt(0).toUpperCase() + it.fix.slice(1)} — Ctrl+Z puts it back`}
                    onClick={() => doFix(useCanvasStore, it.fixAction)}
                    style={{ height: 24, padding: '0 10px', border: 0, borderRadius: 6, background: C.accentBg, color: C.onAccent, fontSize: T_FS.label, fontWeight: T_FW.label, whiteSpace: 'nowrap', cursor: 'pointer', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    Fix</button>
                </span>
              )}
              {/* (fill-columns-e) a column on an upright frame: slide the row (its Row group with it) off the column — one undo */}
              {!reminder && !marked && it.kind === 'upright' && it.ids?.[0] && (
                <span style={{ order: 3, flexBasis: '100%', display: 'flex', padding: '0 10px 8px' }}>
                <button type="button" className="st-hov" aria-label="Slide off column" data-slide-off={it.ids[0]}
                  title={slideSaid[issueKey(it)] || 'Slide this row along its run, the least that clears the column (its Row group slides with it) — Ctrl+Z puts it back'}
                  onClick={() => { const p = slideOffColumn(useCanvasStore, it.ids[0], useRowGroup.getState().keys); if (!p.ok) setSlideSaid(s => ({ ...s, [issueKey(it)]: p.reason })) }}
                  style={{ height: 24, padding: '0 8px', border: 0, borderRadius: 6, background: C.inset, color: slideSaid[issueKey(it)] ? C.muted : C.accent, fontSize: T_FS.label, fontWeight: T_FW.label, whiteSpace: 'nowrap', cursor: 'pointer', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {slideSaid[issueKey(it)] || 'Slide off column'}</button>
                </span>
              )}
              {!reminder && (
                <button type="button" className="st-hov" aria-label={marked ? 'Undo mark' : 'Mark as OK'} title={marked ? 'Count it again' : 'Accept it: it stays listed, greyed, and no longer counts'}
                  onClick={() => markCheckItem(useCanvasStore, it, !marked)}
                  style={{ flexShrink: 0, margin: '8px 6px 0 0', height: 24, padding: '0 8px', border: 0, borderRadius: 6, background: C.inset, color: marked ? C.accent : C.muted, fontSize: T_FS.label, fontWeight: T_FW.label, whiteSpace: 'nowrap', cursor: 'pointer' }}>{marked ? 'Undo mark' : 'Mark as OK'}</button>
              )}
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', padding: '10px 16px', borderTop: `${LINE_W.line}px solid ${C.divider}`, color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, flexShrink: 0 }}>
        Click an item to zoom to it<span style={{ marginLeft: 'auto', fontFamily: MONO, color: C.text }}>{n(f.usable)} / {n(f.gross)}</span>
      </div>
    </div>
  )
}
