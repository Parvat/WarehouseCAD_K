import { useState } from 'react'
import { Group, Line, Rect } from 'react-konva'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { usePlacement, cancelPlacement, refreshPlacement, backToSelect } from '../utils/placement'
import { useColumnTool, setColumnTool, guidedColumns, buildingUnder, inBuildingAt } from '../utils/columnTool'
import { useDragPreview } from './dragPreview'
import { useColumnPick } from './columnPick'
import { useColumnRepeat, repeatPlan } from '../utils/columnRepeat'
import { layoutColumns } from '../generate/usableCapacity'
import { B, MONO, modePill, Sep, Seg, CloseBtn, barBtn, btnClass } from '../studio/barParts'
import { parseLengthAs, barLength, useUnits } from '../utils/units'
import { T_FS, T_FW } from '../studio/type.js'
import { C, PLAN_KEPT, planTint } from '../theme/style'   // (style-pass) theme/style.js tokens

/* The Column tool (dealer-fixes-a, round 3, item 2; utils/columnTool.js): its mode bar — "Add column", Single | Row; Row: Spacing
   and Count or Fill to wall — the hint below it, and the guides a column shows while it follows the mouse or is dragged. */
const word = { color: B.muted, fontSize: T_FS.value, fontWeight: T_FW.value }
const HINT = PLAN_KEPT.color.steel
const valueBox = { height: 26, width: 52, padding: '0 8px', borderRadius: 6, background: B.inset, fontFamily: MONO, fontSize: T_FS.value, fontWeight: T_FW.value, color: B.strong, border: 0, boxSizing: 'border-box' }

export function ColumnBar() {
  const on = usePlacement(s => !!s.active?.columnTool)
  const a = usePlacement(useShallow(s => ({ rowStart: s.active?.rowStart || null, row: s.active?.row || null, snapped: s.active?.snapped || null, blocked: s.active?.blocked || null })))
  const t = useColumnTool(useShallow(s => s))
  const [spText, setSpText] = useState(null), [nText, setNText] = useState(null)
  const U = useUnits()   // (round 8, item 3) the spacing in the project's format (3′ 6″), no "ft" word
  if (!on) return null
  const set = (patch, reset = false) => { setColumnTool(patch); refreshPlacement(useCanvasStore, reset ? { rowStart: null } : null) }
  const commitSp = () => { if (spText == null || spText.trim() === barLength(t.spacingFt, U)) { setSpText(null); return }   // unchanged: nothing
    const v = parseLengthAs(spText ?? '', 'ft'); setSpText(null); if (v != null && v > 0) set({ spacingFt: v }) }
  const commitN = () => { const v = Math.floor(Number(String(nText ?? '').trim())); setNText(null); if (v >= 1 && v <= 500) set({ count: v, fill: false }) }
  const keys = (reset) => (e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { reset(null); e.currentTarget.blur() } }
  const done = () => { cancelPlacement(); backToSelect(useCanvasStore) }
  const row = t.mode === 'row'
  const snap = a.snapped && (a.snapped.run || a.snapped.cross) ? ` · snapped to ${[a.snapped.cross, a.snapped.run].filter(Boolean).join(', ')}` : ''
  const hint = !row ? `Click to place one column${snap} · Esc cancels`
    : !a.rowStart ? `Click where the row starts${snap} · Esc cancels`
    : a.blocked ? `Can't place here — ${a.blocked} · a smaller Count, or Fill to wall · Esc cancels`
    : `${a.row?.n || 1} column${(a.row?.n || 1) === 1 ? '' : 's'} · move the mouse along the row's direction · click to place them all · Esc cancels`
  return (
    <div role="toolbar" aria-label="Add column" data-mode-bar="column" className="st-pill" style={modePill}>
      <span style={{ fontSize: T_FS.title, fontWeight: T_FW.title, color: B.strong }}>Add column</span>
      <Sep />
      <Seg aria="Column mode" options={[
        { value: 'single', label: 'Single', on: !row, title: 'One column', onClick: () => set({ mode: 'single' }, true) },
        { value: 'row', label: 'Row', on: row, title: 'A row of columns at a spacing', onClick: () => set({ mode: 'row' }, true) },
      ]} />
      {row && (
        <span data-row-fields style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 8, borderLeft: `1px solid ${PLAN_KEPT.color.barBorder}`, animation: 'st-slide-in .16s ease-out' }}>
          <span style={word}>Spacing</span>
          <input aria-label="Column spacing (ft)" className="st-field" style={{ ...valueBox, width: 72 }} value={spText ?? barLength(t.spacingFt, U)}
            onChange={e => setSpText(e.target.value)} onBlur={commitSp} onKeyDown={keys(setSpText)} />
          <Seg aria="Column row length" options={[
            { value: 'count', label: 'Count', on: !t.fill, title: 'A number of columns', onClick: () => set({ fill: false }) },
            { value: 'fill', label: 'Fill to wall', on: !!t.fill, title: 'As many as fit to the wall ahead', onClick: () => set({ fill: true }) },
          ]} />
          {!t.fill && <input aria-label="Column count" className="st-field" style={{ ...valueBox, width: 48 }} value={nText ?? String(t.count || 1)}
            onChange={e => setNText(e.target.value)} onBlur={commitN} onKeyDown={keys(setNText)} />}
        </span>
      )}
      <Sep />
      <button type="button" aria-label="Done" title="Done (Esc)" onClick={done} className={btnClass(true)} style={barBtn(true)}>Done</button>
      <CloseBtn label="Close Add column" title="Cancel (Esc)" onClick={done} />
      <div data-mode-hint aria-live="polite" style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 6, textAlign: 'center', fontSize: T_FS.value, fontWeight: T_FW.value, color: HINT, pointerEvents: 'none' }}>{hint}</div>
    </div>
  )
}

const GUIDE = PLAN_KEPT.color.okGreen          // the snap line (design/columns.png panel 1: thin, dashed, green)

const Guide = ({ axis, val, from, to }) => <Line name="column-snap-guide" points={axis === 'x' ? [val, from, val, to] : [from, val, to, val]} stroke={GUIDE} strokeWidth={PLAN_KEPT.lw.w1} dash={[5, 4]} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />

/** (round 7, item 1) Inside the building only the thin dashed snap line: for the column(s) `movers` ([{ x, y }], centres), each way
 *  the one that lines up with a column (of `others`) — a dashed line from the nearest such column to it. The distances are the
 *  grid's own chains outside the building, live (ColumnGridAnnot.jsx — the grid as it will be). */
function snapGuides(others, movers, gridSize) {
  const cols = layoutColumns(others, gridSize).map(r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 }))
  const out = []
  for (const ax of ['x', 'y']) {
    const o = ax === 'x' ? 'y' : 'x'
    let best = null
    for (const m of movers) for (const q of cols) {
      if (Math.abs(q[o] - m[o]) >= 0.5 || Math.abs(q[ax] - m[ax]) <= 0.5) continue
      const d = Math.abs(q[ax] - m[ax])
      if (!best || d < best.d) best = { d, q, m }
    }
    if (best) out.push(<Guide key={'g' + ax} axis={o} val={best.m[o]} from={best.q[ax]} to={best.m[ax]} />)
  }
  return out
}

/** The guides (Konva, world px; design/columns.png): while a column follows the mouse (the Column tool, a paste, a column dragged)
 *  or columns move together — the thin dashed snap line to the column it lines up with; the Column tool's Row: a column past the
 *  wall red; Repeat: its faint copies (red past the wall, utils/columnRepeat.js). Every distance — and a new line's faint bubble —
 *  is the grid's chain and bubbles outside the building, live (ColumnGridAnnot.jsx). */
export function ColumnGuides({ gridSize }) {
  const a = usePlacement(s => s.active)
  const drag = useDragPreview(useShallow(s => ({ ids: s.ids, dx: s.dx, dy: s.dy })))
  const objects = useCanvasStore(s => s.objects)
  const rep = useColumnRepeat(useShallow(s => s))
  useColumnPick(s => s.pick); useColumnPick(s => s.extra)
  const plan = rep.on ? repeatPlan(useCanvasStore.getState(), rep) : null
  if (plan) {
    return (
      <Group name="column-repeat" listening={false}>
        {plan.copies.map((c, i) => <Rect key={i} name={c.out ? 'column-repeat-out' : 'column-repeat-ghost'} x={c.x - c.w / 2} y={c.y - c.h / 2} width={c.w} height={c.h} fill={c.out ? planTint(C.error, 0.25) : planTint(PLAN_KEPT.color.columnGhost, 0.45)} stroke={c.out ? C.error : undefined} strokeWidth={c.out ? PLAN_KEPT.lw.w2 : PLAN_KEPT.lw.w0} strokeScaleEnabled={false} listening={false} />)}
        {snapGuides(objects, plan.copies, gridSize)}
      </Group>
    )
  }
  const cols = guidedColumns(a, objects, drag.ids ? drag : null)
  if (!cols.length) return null
  const skip = new Set(cols.map(c => c.id)), others = objects.filter(q => !skip.has(q.id))
  const fp = a?.row?.out ? buildingUnder(objects, cols[0].x, cols[0].y) : null, past = fp ? cols.filter(c => !inBuildingAt(fp, c.x, c.y)) : []
  return (
    <Group name="column-guides" listening={false}>
      {past.map(c => <Rect key={'x' + c.id} name="column-past-wall" x={c.x - c.w / 2} y={c.y - c.h / 2} width={c.w} height={c.h} stroke={C.error} strokeWidth={PLAN_KEPT.lw.w2} strokeScaleEnabled={false} listening={false} />)}
      {snapGuides(others, cols, gridSize)}
    </Group>
  )
}
