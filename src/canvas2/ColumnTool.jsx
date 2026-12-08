import { useState } from 'react'
import { Group, Line, Rect, Text, Circle } from 'react-konva'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { usePlacement, cancelPlacement, refreshPlacement, backToSelect } from '../utils/placement'
import { useColumnTool, setColumnTool, guidedColumns, buildingUnder, inBuildingAt, wallAhead } from '../utils/columnTool'
import { useDragPreview } from './dragPreview'
import { useColumnPick } from './columnPick'
import { useColumnLine } from './columnLines'
import { gridBuilding } from '../utils/columnGrid'
import { buildingOutline, innerOutline } from '../utils/floorGeom'
import { worldBoundsOf, aisleLabelLayout, aisleChip, AISLE_LABEL_FONT_PX, AISLE_LABEL_PADX_PX } from './hitTest'
import { useColumnRepeat, repeatPlan } from '../utils/columnRepeat'
import { gridOfBuilding, addColumnAt } from '../utils/gridJoin'
import { gridLines } from '../utils/columnGrid'
import { expandColumnGrid } from '../generate/columnCheck'
import { columnAnnot } from '../render/columnAnnot'
import { textLz, useTextSizes } from '../utils/textSizes'
import { layoutColumns } from '../generate/usableCapacity'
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

const GUIDE = '#22A35A'          // the snap line (design/columns.png panel 1: thin, dashed, green)
const DIM = '#2F6FD6'            // the dimension: a thin line and plain blue text on white
const fmtFt = (px, gs) => { const t = Math.round((Math.abs(px) / gs) * 12), f = Math.floor(t / 12); return `${f}′-${t - f * 12}″` }

/** One dimension (design/columns.png): a thin line from a to b along `axis`, at `at` (across), ticks at both ends, the length in
 *  plain blue text on white — screen size, as a guide is. */
function Dim({ axis, a, b, at, zoom, gridSize, name = 'column-distance', textSide = -1 }) {
  const t = 5 / zoom, fs = 12 / zoom, P = (u, v) => (axis === 'x' ? [u, v] : [v, u])
  const m = (a + b) / 2, text = fmtFt(b - a, gridSize), tw = text.length * fs * 0.62 + fs * 0.6, th = fs * 1.3
  const [tx, ty] = axis === 'x' ? [m - tw / 2, at + textSide * (th / 2 + 2 / zoom) - th / 2] : [at + textSide * (tw / 2 + 4 / zoom) - tw / 2, m - th / 2]
  return (
    <Group name={name} listening={false}>
      <Line points={[...P(a, at), ...P(b, at)]} stroke={DIM} strokeWidth={1} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />
      {[a, b].map((u, i) => <Line key={i} points={[...P(u, at - t), ...P(u, at + t)]} stroke={DIM} strokeWidth={1} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />)}
      <Rect x={tx} y={ty} width={tw} height={th} fill="#FFFFFF" listening={false} />
      <Text name="column-distance-text" x={tx} y={ty} width={tw} height={th} align="center" verticalAlign="middle" wrap="none" text={text} fontSize={fs} fontStyle="600" fill={DIM} fontFamily="'Plus Jakarta Sans', sans-serif" listening={false} />
    </Group>
  )
}
const Guide = ({ axis, val, from, to }) => <Line name="column-snap-guide" points={axis === 'x' ? [val, from, val, to] : [from, val, to, val]} stroke={GUIDE} strokeWidth={1} dash={[5, 4]} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />

/** (round 6, item 1) A distance that touches what it measures (CAD style): a thin line on the column's own centre line `at`, from
 *  `a` (the wall's inner face, or the face of the column it measures to) to `b` (this column's face), a tick at each end, the
 *  length in plain blue text on white — centred just above a horizontal line, just beside a vertical one. `off`: the line moved
 *  across by that much (something lay on the centre line), with short extension lines from the faces out to it. Screen size. */
function FaceDim({ axis, a, b, at, off = 0, zoom, gridSize, name = 'column-distance' }) {
  const t = 5 / zoom, fs = 12 / zoom, P = (u, v) => (axis === 'x' ? [u, v] : [v, u]), at2 = at + off
  const m = (a + b) / 2, text = fmtFt(b - a, gridSize), tw = text.length * fs * 0.62 + fs * 0.6, th = fs * 1.3, gap = 3 / zoom
  const [tx, ty] = axis === 'x' ? [m - tw / 2, at2 - gap - th] : [at2 + gap + 2 / zoom, m - th / 2]
  const over = Math.sign(off) * 3 / zoom
  const ln = { stroke: DIM, strokeWidth: 1, strokeScaleEnabled: false, perfectDrawEnabled: false, listening: false }
  return (
    <Group name={name} listening={false}>
      <Line points={[...P(a, at2), ...P(b, at2)]} {...ln} />
      {[a, b].map((u, i) => <Line key={i} points={[...P(u, at2 - t), ...P(u, at2 + t)]} {...ln} />)}
      {off !== 0 && [a, b].map((u, i) => <Line key={'e' + i} name="column-distance-ext" points={[...P(u, at), ...P(u, at2 + over)]} {...ln} />)}
      <Rect x={tx} y={ty} width={tw} height={th} fill="#FFFFFF" listening={false} />
      <Text name="column-distance-text" x={tx} y={ty} width={tw} height={th} align="center" verticalAlign="middle" wrap="none" text={text} fontSize={fs} fontStyle="600" fill={DIM} fontFamily="'Plus Jakarta Sans', sans-serif" listening={false} />
    </Group>
  )
}

/** What a distance's line may not run over (boxes, world px): the objects that do not hold the column — a rack, equipment, a text,
 *  a label — and an aisle's width label (its chip, at its real size). A building, a zone, an aisle's floor, the grid — what the
 *  column stands in — never. */
function solidsAround(others, c, gridSize = 40, sizes) {
  const out = []
  for (const o of others) {
    if (o && o.type === 'aisle') {
      try {
        const lz = textLz('aisle', gridSize, o.labelSizeIn, sizes), L = aisleLabelLayout(o, others, gridSize, { lz }), ch = L && aisleChip(L, lz)
        if (!L || !ch) continue
        const f = AISLE_LABEL_FONT_PX / lz, pw = ch.text.length * f * 0.62 + (AISLE_LABEL_PADX_PX / lz) * 2, ph = f * 1.5, at = L.positions[0]
        const [w, h] = L.isHoriz ? [pw, ph] : ch.turned ? [ph, pw] : [pw, ph], [cx, cy] = L.isHoriz ? [at, L.labelMid] : [L.labelMid, at]
        out.push({ x: cx - w / 2, y: cy - h / 2, w, h })
      } catch { /* an aisle whose rows are gone: no label */ }
      continue
    }
    if (!o || typeof o.type !== 'string' || /^fp_/.test(o.type) || o.type === 'column_grid') continue
    const b = worldBoundsOf(o, others)
    if (!b || !(b.width > 0 || b.height > 0)) continue
    if (c.x >= b.x && c.x <= b.x + b.width && c.y >= b.y && c.y <= b.y + b.height) continue   // it stands in it: an area
    out.push({ x: b.x, y: b.y, w: b.width, h: b.height })
  }
  return out
}
const boxOf = (q) => ({ x: q.x - q.w / 2, y: q.y - q.h / 2, w: q.w, h: q.h })

/** (round 5, item 1; round 6, item 1) One distance in each direction for the column(s) `movers` ([{ x, y, w, h }], centres): across —
 *  to the column it lines up with in its row, else to the nearest wall that way; down — to the column it lines up with in its
 *  line, else the nearest wall. Never two the same way: of several columns moving together, the one nearest what it measures to.
 *  Each runs on that column's centre line, face to face (FaceDim); something on that line: moved off it by a small fixed gap.
 *  `only`: 'x' | 'y' — that direction alone. */
function axisGuides(objects, others, movers, { gridSize, zoom, only = null, sizes }) {
  const cols = layoutColumns(others, gridSize).map(r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, h: r.h }))
  const out = [], size = (q, ax) => (ax === 'x' ? q.w : q.h), rank = (c) => (c.kind === 'column' ? 0 : 1)
  for (const ax of ['x', 'y']) {
    if (only && ax !== only) continue
    const o = ax === 'x' ? 'y' : 'x'
    let best = null
    for (const m of movers) {
      // the column it lines up with, the nearest either way
      let cand = null
      for (const q of cols) {
        if (Math.abs(q[o] - m[o]) >= 0.5 || Math.abs(q[ax] - m[ax]) <= 0.5) continue
        const s = Math.sign(q[ax] - m[ax]), A = q[ax] - s * size(q, ax) / 2, B = m[ax] + s * size(m, ax) / 2, d = (A - B) * s
        if (d > 0 && (!cand || d < cand.d)) cand = { kind: 'column', A, B, d, q }
      }
      // else the nearest wall's inner face
      if (!cand) {
        const fp = buildingUnder(objects, m.x, m.y)
        if (fp) {
          const P = innerOutline(fp, gridSize)
          for (const s of [-1, 1]) {
            const r = wallAhead(P, m.x, m.y, ax, s)
            if (r == null) continue
            const A = m[ax] + s * r, B = m[ax] + s * size(m, ax) / 2, d = (A - B) * s
            if (d > 0 && (!cand || d < cand.d)) cand = { kind: 'wall', A, B, d }
          }
        }
      }
      if (cand && (!best || rank(cand) < rank(best) || (rank(cand) === rank(best) && cand.d < best.d))) best = { ...cand, m }
    }
    if (!best) continue
    const { A, B, m } = best, lo = Math.min(A, B) + 0.5, hi = Math.max(A, B) - 0.5
    // something on the centre line between the two faces: the line moved off it, extension lines out to it
    const blocks = [...solidsAround(others, m, gridSize, sizes), ...cols.filter(q => q !== best.q).map(boxOf), ...movers.filter(q => q !== m).map(boxOf)]
    const hits = (v) => blocks.some(r => { const [r0, r1] = ax === 'x' ? [r.x, r.x + r.w] : [r.y, r.y + r.h], [s0, s1] = ax === 'x' ? [r.y, r.y + r.h] : [r.x, r.x + r.w]; return r1 > lo && r0 < hi && v >= s0 - 0.5 && v <= s1 + 0.5 })
    let off = 0
    if (hits(m[o])) { const g = size(m, o) / 2 + 14 / zoom; off = !hits(m[o] - g) ? -g : !hits(m[o] + g) ? g : -g }
    if (best.kind === 'column') out.push(<Guide key={'g' + ax} axis={o} val={m[o]} from={best.q[ax]} to={m[ax]} />)
    out.push(<FaceDim key={'d' + ax} axis={ax} a={A} b={B} at={m[o]} off={off} zoom={zoom} gridSize={gridSize} />)
  }
  return out
}

/** The faint bubble of the new line a column at `c` starts (design/columns.png panel 1: "D" before the drop) → [{ x, y, r, fs, text }]. */
function newBubbles(objects, c, gridSize, sizes) {
  const fp = buildingUnder(objects, c.x, c.y), g = fp && gridOfBuilding(objects, fp)
  if (!g) return []
  const r = addColumnAt(g, objects, c.x, c.y, { tol: 0.5, gridSize }), L0 = gridLines(g), g2 = { ...g, ...r.patch }, L1 = gridLines(g2)
  const ann = columnAnnot(g2, [...objects.filter(o => o.id !== g.id), g2], gridSize, textLz('column', gridSize, g.labelSizeIn, sizes))
  if (!ann) return []
  return ann.bubbles.filter(b => (b.axis === 'x' ? L1.xs.length > L0.xs.length && b.i === r.i : L1.ys.length > L0.ys.length && b.i === r.j))
}

/** The guides (Konva, world px; design/columns.png panel 1 — they replace the earlier guides): while a column follows the mouse
 *  (the Column tool, a paste, a column dragged on its own) — one thin dashed line to the column it lines up with and ONE distance,
 *  to that column; the wall's only when nothing lines up; the bubble of a new line, faint, where it will be. A row: one spacing.
 *  Repeat: its faint copies (red past the wall) and one spacing dimension (utils/columnRepeat.js). */
export function ColumnGuides({ gridSize }) {
  const a = usePlacement(s => s.active)
  const drag = useDragPreview(useShallow(s => ({ ids: s.ids, dx: s.dx, dy: s.dy })))
  const objects = useCanvasStore(s => s.objects)
  const zoom = useCanvasStore(s => s.zoom) || 1
  const sizes = useTextSizes(s => s.sizes)
  const rep = useColumnRepeat(useShallow(s => s))
  const live = useColumnLine(s => s.live)
  const gridMove = useColumnLine(s => s.grid)
  const pick = useColumnPick(s => s.pick)
  useColumnPick(s => s.pick); useColumnPick(s => s.extra)
  const plan = rep.on ? repeatPlan(useCanvasStore.getState(), rep) : null
  /* (round 5, item 2) a row or a line being moved: its live distance to the line on each side (the wall where there is none) */
  if (live) {
    const g = objects.find(o => o.id === live.gridId)
    if (g) {
      const X = live.axis === 'x', ls = X ? gridLines(g).xs : gridLines(g).ys, v = ls[live.i], fp = gridBuilding(objects, g)
      const P = fp ? buildingOutline(fp) : null, lo = P ? Math.min(...P.map(q => (X ? q.x : q.y))) : null, hi = P ? Math.max(...P.map(q => (X ? q.x : q.y))) : null
      const prev = ls[live.i - 1] ?? lo, next = ls[live.i + 1] ?? hi
      const across = pick && pick.gridId === g.id ? (X ? pick.y + pick.h / 2 : pick.x + pick.w / 2) : (X ? gridLines(g).ys[0] : gridLines(g).xs[0])
      const at = across + 30 / zoom
      return (
        <Group name="column-line-gaps" listening={false}>
          {prev != null && Math.abs(v - prev) > 0.5 && <Dim axis={live.axis} a={prev} b={v} at={at} zoom={zoom} gridSize={gridSize} name="column-line-gap" textSide={-1} />}
          {next != null && Math.abs(next - v) > 0.5 && <Dim axis={live.axis} a={v} b={next} at={at} zoom={zoom} gridSize={gridSize} name="column-line-gap" textSide={-1} />}
        </Group>
      )
    }
  }
  /* (round 6, item 2) the whole grid being moved: one distance each way — from its column nearest a wall, to that wall */
  if (gridMove) {
    const g = objects.find(o => o.id === gridMove)
    if (g) {
      const movers = expandColumnGrid(g, gridSize, objects, true).map(q => ({ x: q.x + q.w / 2, y: q.y + q.h / 2, w: q.w, h: q.h }))
      return <Group name="column-guides" listening={false}>{axisGuides(objects, objects.filter(o => o.id !== g.id), movers, { gridSize, zoom, sizes })}</Group>
    }
  }
  if (plan) {
    const f = plan.from[0], c1 = plan.copies[0], o = plan.axis === 'x' ? 'y' : 'x'
    return (
      <Group name="column-repeat" listening={false}>
        {plan.copies.map((c, i) => <Rect key={i} name={c.out ? 'column-repeat-out' : 'column-repeat-ghost'} x={c.x - c.w / 2} y={c.y - c.h / 2} width={c.w} height={c.h} fill={c.out ? 'rgba(192,57,43,.25)' : 'rgba(110,116,112,.45)'} stroke={c.out ? '#C0392B' : undefined} strokeWidth={c.out ? 2 : 0} strokeScaleEnabled={false} listening={false} />)}
        <Dim axis={plan.axis} a={f[plan.axis]} b={c1[plan.axis]} at={f[o] + (plan.axis === 'x' ? 1 : 1) * (Math.max(f.w, f.h) / 2 + 22 / zoom)} zoom={zoom} gridSize={gridSize} name="column-repeat-distance" textSide={1} />
        {/* (round 5, item 1) the first copy's distance the other way: to the column it lines up with, else the wall */}
        {axisGuides(objects, objects, [c1], { gridSize, zoom, only: o, sizes })}
      </Group>
    )
  }
  const cols = guidedColumns(a, objects, drag.ids ? drag : null)
  if (!cols.length) return null
  const skip = new Set(cols.map(c => c.id)), others = objects.filter(q => !skip.has(q.id))
  if (cols.length > 1) {
    // (round 6, item 2) several columns moved together (a row, a line, a box of columns): one distance each way, from the one
    // nearest what it measures to
    if (!a?.row) return <Group name="column-guides" listening={false}>{axisGuides(objects, others, cols, { gridSize, zoom, sizes })}</Group>
    const ax = a.row.axis, o = ax === 'x' ? 'y' : 'x'
    const fp = a.row.out ? buildingUnder(objects, cols[0].x, cols[0].y) : null, past = fp ? cols.filter(c => !inBuildingAt(fp, c.x, c.y)) : []
    return (
      <Group name="column-guides" listening={false}>
        {past.map(c => <Rect key={'x' + c.id} name="column-past-wall" x={c.x - c.w / 2} y={c.y - c.h / 2} width={c.w} height={c.h} stroke="#C0392B" strokeWidth={2} strokeScaleEnabled={false} listening={false} />)}
        <Dim axis={ax} a={cols[0][ax]} b={cols[1][ax]} at={cols[0][o] + cols[0].h / 2 + 22 / zoom} zoom={zoom} gridSize={gridSize} textSide={1} />
      </Group>
    )
  }
  const c = cols[0]
  const body = axisGuides(objects, others, [c], { gridSize, zoom, sizes })
  const bub = newBubbles(others, c, gridSize, sizes)
  return (
    <Group name="column-guides" listening={false}>
      {body}
      {bub.map((b, i) => (
        <Group key={'b' + i} name="column-new-bubble" opacity={0.4} listening={false}>
          <Circle x={b.x} y={b.y} radius={b.r} fill="#FFFFFF" stroke="#2B2F2C" strokeWidth={1} strokeScaleEnabled={false} listening={false} />
          <Text name="column-new-bubble-text" text={b.text} x={b.x - b.r} y={b.y - b.r} width={b.r * 2} height={b.r * 2} align="center" verticalAlign="middle" fontSize={b.fs} fontStyle="600" fill="#2B2F2C" listening={false} />
        </Group>
      ))}
    </Group>
  )
}
