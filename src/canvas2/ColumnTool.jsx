import { useState } from 'react'
import { Group, Line, Rect } from 'react-konva'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { usePlacement, cancelPlacement, refreshPlacement, backToSelect } from '../utils/placement'
import { useColumnTool, setColumnTool, columnGuides, guidedColumns, buildingUnder, inBuildingAt } from '../utils/columnTool'
import { useDragPreview } from './dragPreview'
import { Distance } from './CopyChange'
import { B, MONO, modePill, Sep, Seg, CloseBtn, barBtn, btnClass } from '../studio/barParts'
import { parseLengthAs, showLengthAs, useUnits, isDefaultUnits } from '../utils/units'

/* The Column tool (dealer-fixes-a, round 3, item 2; utils/columnTool.js): its mode bar — "Add column", Single | Row; Row: Spacing
   and Count or Fill to wall — the hint below it, and the guides a column shows while it follows the mouse or is dragged. */
const word = { color: B.muted, fontSize: 12 }
const HINT = '#767C74'
const valueBox = { height: 26, width: 52, padding: '0 8px', borderRadius: 6, background: B.inset, fontFamily: MONO, fontSize: 12, color: B.strong, border: 0, boxSizing: 'border-box' }

export function ColumnBar() {
  const on = usePlacement(s => !!s.active?.columnTool)
  const a = usePlacement(useShallow(s => ({ rowStart: s.active?.rowStart || null, row: s.active?.row || null, snapped: s.active?.snapped || null, blocked: s.active?.blocked || null })))
  const t = useColumnTool(useShallow(s => s))
  const [spText, setSpText] = useState(null), [nText, setNText] = useState(null)
  const U = useUnits(), ftWord = U.metric || !isDefaultUnits(U) ? '' : 'ft'
  if (!on) return null
  const set = (patch, reset = false) => { setColumnTool(patch); refreshPlacement(useCanvasStore, reset ? { rowStart: null } : null) }
  const commitSp = () => { const v = parseLengthAs(spText ?? '', 'ft'); setSpText(null); if (v != null && v > 0) set({ spacingFt: v }) }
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
      <span style={{ fontWeight: 600, color: B.strong }}>Add column</span>
      <Sep />
      <Seg aria="Column mode" options={[
        { value: 'single', label: 'Single', on: !row, title: 'One column', onClick: () => set({ mode: 'single' }, true) },
        { value: 'row', label: 'Row', on: row, title: 'A row of columns at a spacing', onClick: () => set({ mode: 'row' }, true) },
      ]} />
      {row && (
        <span data-row-fields style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 8, borderLeft: '1px solid #3A403C', animation: 'st-slide-in .16s ease-out' }}>
          <span style={word}>Spacing</span>
          <input aria-label="Column spacing (ft)" className="st-field" style={{ ...valueBox, ...(ftWord ? null : { width: 72 }) }} value={spText ?? showLengthAs(t.spacingFt, 'ft', U)}
            onChange={e => setSpText(e.target.value)} onBlur={commitSp} onKeyDown={keys(setSpText)} />
          {ftWord && <span style={word}>{ftWord}</span>}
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
      <div data-mode-hint aria-live="polite" style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 6, textAlign: 'center', fontSize: 12, color: HINT, pointerEvents: 'none' }}>{hint}</div>
    </div>
  )
}

const GUIDE = '#22C55E'

/** The guides (Konva, world px): while single columns follow the mouse (the Column tool, a paste) or one is dragged — a dashed
 *  line through what it lines up with and the distances to the nearest wall and column; a row: its spacings, and the last
 *  column's distance to the wall ahead. */
export function ColumnGuides({ gridSize }) {
  const a = usePlacement(s => s.active)
  const drag = useDragPreview(useShallow(s => ({ ids: s.ids, dx: s.dx, dy: s.dy })))
  const objects = useCanvasStore(s => s.objects)
  const zoom = useCanvasStore(s => s.zoom) || 1
  const cols = guidedColumns(a, objects, drag.ids ? drag : null)
  if (!cols.length) return null
  const skip = new Set(cols.map(c => c.id))
  let lines = [], dims = []
  if (cols.length === 1) ({ lines, dims } = columnGuides(objects, cols[0], { skip, gridSize, zoom }))
  else if (a?.row) {
    const ax = a.row.axis, o = ax === 'x' ? 'y' : 'x'
    for (let k = 1; k < cols.length; k++) dims.push({ kind: 'column', axis: ax, a: cols[k - 1][ax], b: cols[k][ax], at: cols[k][o] - 14 / zoom })
    const g = columnGuides(objects, cols[0], { skip, gridSize, zoom }), last = columnGuides(objects, cols[cols.length - 1], { skip, gridSize, zoom })
    lines = g.lines
    dims.push(...last.dims.filter(d => d.kind === 'wall' && d.axis === ax && Math.sign(d.b - d.a) === a.row.sign))
  } else return null
  // a row's columns past the wall: outlined red (the click is refused)
  const fp = a?.row?.out ? buildingUnder(objects, cols[0].x, cols[0].y) : null, past = fp ? cols.filter(c => !inBuildingAt(fp, c.x, c.y)) : []
  return (
    <Group name="column-guides" listening={false}>
      {lines.map((l, i) => <Line key={'l' + i} name="column-snap-guide" points={l.axis === 'x' ? [l.val, l.from, l.val, l.to] : [l.from, l.val, l.to, l.val]}
        stroke={GUIDE} strokeWidth={1} dash={[5, 4]} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />)}
      {past.map(c => <Rect key={'x' + c.id} name="column-past-wall" x={c.x - c.w / 2} y={c.y - c.h / 2} width={c.w} height={c.h} stroke="#C0392B" strokeWidth={2} strokeScaleEnabled={false} listening={false} />)}
      {dims.map((d, i) => <Group key={'d' + i} name={'column-distance:' + d.kind + ':' + d.axis}><Distance d={d} zoom={zoom} gridSize={gridSize} /></Group>)}
    </Group>
  )
}
