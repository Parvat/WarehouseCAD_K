// ColumnGridAnnot.jsx — a column grid's gridlines, bubbles (A, B, C … across; 1, 2, 3 … down) and dimension chains on the
// plan, while that grid is selected (a column picked in it too) — render/columnAnnot.js lays them out; the PDF always
// draws them. Pure paint, drawn from the live layout so it follows a drag.

import { useMemo } from 'react'
import { Group, Line, Circle, Text, Rect } from 'react-konva'
import { DimLine, DimTick, DimBacking, dirOf } from './dimDraw'   // (style-pass; STYLE.md §4)
import { DIM, PLAN, PLAN_TEXT_MIN, PLAN_KEPT } from '../theme/style'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { columnAnnot, ANNOT } from '../render/columnAnnot'
import { labelScale } from '../render/labelSize'
import { useLabelPrefs } from './labelPrefs'
import { useLiveObjects, useView } from './live'
import { layerShown } from '../utils/layers'
import { gridBuilding } from '../utils/columnGrid'
import { rackNumbersNow as rackLinesNow } from '../utils/rackLines'   // (rack-followup 5) every rack's number, the beam lines first
import { placeRowLabels, rowLabelFs, rowReach } from './RackLineLabels'
import { aisleLabelBoxes } from '../render/labelOps'
import { lineNamer } from '../utils/lineNames'
import { useViewPrefs } from '../studio/viewPrefs'
import { useTextSizes, textLz } from '../utils/textSizes'
import { usePlacement, SNAP_PX } from '../utils/placement'
import { useColumnRepeat, repeatPlan } from '../utils/columnRepeat'
import { absorbSingles } from '../utils/gridJoin'
import { isOneColumn, oneColumn } from '../utils/oneColumn'
import { gridLines } from '../utils/columnGrid'
import { useColumnLine } from './columnLines'
import { expandColumnGrid } from '../generate/columnCheck'
import { fmtLength } from '../utils/units'
import { SELECT_BLUE } from '../theme/tokens'

/** (dealer-fixes-a, round 7, item 1) While columns are placed (the Column tool, its Row, a paste, Repeat) or a column selection is
 *  dragged: the layout as it will be when they drop — each joined to its building's grid (utils/gridJoin.js, the drop's own rule
 *  and snap) — so the grid's full chains and bubbles draw live, every bay changing as they move, a new line in the chain with
 *  its bubble faint, a line left with no column gone (the moving columns are already off it). → { objects, ids (the grids
 *  shown), before (each grid's lines now: { xs, ys } by id) } or null. */
function previewOf(objects, active, rep, gs, zoom) {
  let singles = null, tol = 0.5
  if (active && active.items?.length && active.items.every(isOneColumn)) {
    singles = active.items.map(o => ({ ...o, x: o.x + (active.dx || 0), y: o.y + (active.dy || 0) }))
    tol = active.noSnap ? 0.5 : Math.min(SNAP_PX / (active.lastZoom || zoom || 1), gs)
  } else if (rep && rep.on) {
    const plan = repeatPlan(useCanvasStore.getState(), rep), g = plan && objects.find(o => o.id === plan.gridId)
    if (plan && !plan.out && g) singles = plan.copies.map((c, k) => ({ id: 'preview-rep-' + k, ...oneColumn(c.x, c.y, c.w, c.h, { fill: g.fill, stroke: g.stroke }) }))
  }
  if (!singles || !singles.length) return null
  const ids = new Set(singles.map(o => o.id))
  const r = absorbSingles([...objects.filter(o => !ids.has(o.id)), ...singles], { tol, gridSize: gs, ids })
  const shown = new Set(r.joined.map(j => j.gridId))
  if (!shown.size) return null
  const before = {}
  for (const id of shown) { const g0 = objects.find(o => o.id === id); before[id] = g0 ? gridLines(g0) : { xs: [], ys: [] } }
  return { objects: r.objects, ids: shown, before }
}

const FONT = "'Plus Jakarta Sans', system-ui, sans-serif"

/** How far the row numbers (RackLineLabels — the same places) reach past grid `g`'s building's top and left walls. */
function rowClear(g, objects, places) {
  const fp = gridBuilding(objects, g)
  if (!fp || !places.length) return null
  const r = rowReach(fp, places)
  return { top: r.top, left: r.left }
}

/* (col-bubbles round) The bubbles as last drawn — { gridId, axis, i, x, y, r } (world px) — so a press or a hover on one
   finds the gridline it names (canvas2/useCanvasInteraction.js: a bubble dragged moves its line, as the line itself). */
let SPOTS = []
/* ...and the dimension chain's values as last drawn — { gridId, axis, lo, hi, x, y, w, h, fs } (the value's box, world px):
   a click on one types it (ColumnChainEdit.jsx) */
let CHAIN = []
/* ...and the gridlines as last drawn — { gridId, axis, i, x1, y1, x2, y2 }: a press on one drags it (col-bubbles fix) */
let LINES = []
/** The gridline under world point `p` (within 4 screen px of it), or null. */
export function gridLineAt(p, zoom = 1) {
  const pad = 4 / (zoom || 1)
  for (const l of LINES) {
    if (l.axis === 'x' ? (Math.abs(p.x - l.x1) <= pad && p.y >= Math.min(l.y1, l.y2) && p.y <= Math.max(l.y1, l.y2)) : (Math.abs(p.y - l.y1) <= pad && p.x >= Math.min(l.x1, l.x2) && p.x <= Math.max(l.x1, l.x2))) return l
  }
  return null
}
/** The chain value under world point `p` (its box, plus 3 screen px), or null. */
export function chainAt(p, zoom = 1) {
  const pad = 3 / (zoom || 1)
  for (const c of CHAIN) if (c.text && p.x >= c.x - pad && p.x <= c.x + c.w + pad && p.y >= c.y - pad && p.y <= c.y + c.h + pad) return c
  return null
}
/** The chain value drawn for grid `gridId` along `axis` from `lo` (the one being typed), or null. */
export const chainSpot = (gridId, axis, lo) => CHAIN.find(c => c.gridId === gridId && c.axis === axis && Math.abs(c.lo - lo) < 0.5) || null
/** The bubble under world point `p` (its circle as drawn, plus 3 screen px), or null. */
export function bubbleAt(p, zoom = 1) {
  const pad = 3 / (zoom || 1)
  for (const b of SPOTS) if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + pad) return b
  return null
}
/** A bubble's drawn radius (world px): its real size, at any zoom. */
export const bubbleRadius = (b) => b.r

/* ── (dealer-fixes-a, round 8, item 2 — design/grid-drag.png) the grid while things move ──
   Every gridline stays drawn, dashed, across the building and out to its bubble. What moves is a solid blue line end to end
   with its bubble in blue — a row moving up or down, a lettered line left or right, both on a diagonal; a new line placed is
   blue with its bubble faint. Where it was: faint grey columns and a faint dashed line. The chain values that change sit in
   blue boxes (the top chain for a move left or right, the left chain for up or down), and a note at the end of each moving
   line gives the move so far (↓ 3′ 0″). */
const near = (a, b) => Math.abs(a - b) < 0.5
const has = (arr, v) => arr.some(w => near(w, v))
const uniq = (vs) => vs.filter((v, i) => !vs.slice(0, i).some(w => near(w, v)))

/** What is moving in grid `g` (as drawn now) → { g0 (the grid as it was, or null), objs0 (the layout with it), blue: { xs, ys }
 *  (the moving lines' positions now), moved: { x: d, y: d } per line position (the move so far, world px — the notes),
 *  axes (the chains whose changed values are boxed), old: { cols, xs, ys } (where it was), faintNew } or null (nothing moves). */
function motionOf(g, pv, preview, objects, active, cl, gs) {
  const L1 = gridLines(g)
  const swap = (g0) => (objects.some(o => o.id === g0.id) ? objects.map(o => (o.id === g0.id ? g0 : o)) : [...objects, g0])
  const colsOf = (g0) => expandColumnGrid(g0, gs, swap(g0), true)
  if (pv) {
    const moving = active && active.items?.some(o => String(o.id).startsWith(g.id + ':moving'))
    const g0 = moving && cl.free && cl.free.g0 && cl.free.g0.id === g.id ? cl.free.g0 : null
    if (g0) {
      // a free move: the columns carried off their grid and joined again where they drop
      const dx = active.dx || 0, dy = active.dy || 0
      const its = active.items.filter(o => String(o.id).startsWith(g.id + ':moving'))
      // the line each lands on: within half a column (the join rounds it, or catches a line within its snap)
      const on = (v, k, sz) => its.some(o => Math.abs(o[k] + (k === 'x' ? dx : dy) - v) <= Math.max(0.5, (o[sz] || 40) / 2))
      const mx = Math.abs(dx) > 0.5, my = Math.abs(dy) > 0.5
      const blue = { xs: mx ? L1.xs.filter(x => on(x, 'x', 'columnW')) : [], ys: my ? L1.ys.filter(y => on(y, 'y', 'columnH')) : [] }
      return {
        g0, objs0: swap(g0), blue, d: { x: dx, y: dy }, axes: [mx && 'x', my && 'y'].filter(Boolean),
        old: { cols: its.map(o => ({ x: o.x - (o.columnW || 40) / 2, y: o.y - (o.columnH || 40) / 2, w: o.columnW || 40, h: o.columnH || 40 })), xs: mx ? uniq(its.map(o => o.x)) : [], ys: my ? uniq(its.map(o => o.y)) : [] },
        faintNew: false,
      }
    }
    // placing new columns (the Column tool, its Row, a paste, Repeat): a new line blue, its bubble faint
    const B0 = preview.before[g.id] || { xs: [], ys: [] }
    const blue = { xs: L1.xs.filter(x => !has(B0.xs, x)), ys: L1.ys.filter(y => !has(B0.ys, y)) }
    return { g0: objects.find(o => o.id === g.id) || null, objs0: objects, blue, d: null, axes: ['x', 'y'], old: null, faintNew: true }
  }
  if (cl.live && cl.live.gridId === g.id && cl.live.g0) {
    // a line dragged (its bubble, or a row or a line selected): the lines that moved, each by its own amount
    const g0 = cl.live.g0, ax = cl.live.axis, L0 = gridLines(g0), was = ax === 'x' ? L0.xs : L0.ys, now = ax === 'x' ? L1.xs : L1.ys
    const pairs = now.map((v, i) => [was[i], v]).filter(([a, b]) => a != null && !near(a, b))
    const blue = { xs: ax === 'x' ? pairs.map(p => p[1]) : [], ys: ax === 'y' ? pairs.map(p => p[1]) : [] }
    const oldPos = pairs.map(p => p[0]), k = ax === 'x' ? 'x' : 'y', sz = ax === 'x' ? 'w' : 'h'
    return {
      g0, objs0: swap(g0), blue, d: null, per: new Map(pairs.map(([a, b]) => [ax + ':' + b, b - a])), axes: [ax],
      // (a column on a wall line sits inside the wall, its centre off the line: within its size)
      old: { cols: colsOf(g0).filter(c => oldPos.some(v => Math.abs(c[k] + c[sz] / 2 - v) <= Math.max(0.5, c[sz]))), xs: ax === 'x' ? oldPos : [], ys: ax === 'y' ? oldPos : [] },
      faintNew: false,
    }
  }
  if (cl.grid === g.id && cl.grid0 && cl.grid0.id === g.id) {
    // the whole grid dragged: every line moves with it
    const g0 = cl.grid0, dx = g.x - g0.x, dy = g.y - g0.y, mx = Math.abs(dx) > 0.5, my = Math.abs(dy) > 0.5
    if (!mx && !my) return null
    const L0 = gridLines(g0)
    return {
      g0, objs0: swap(g0), blue: { xs: mx ? L1.xs : [], ys: my ? L1.ys : [] }, d: { x: dx, y: dy }, axes: [mx && 'x', my && 'y'].filter(Boolean),
      old: { cols: colsOf(g0), xs: mx ? L0.xs : [], ys: my ? L0.ys : [] }, faintNew: false,
    }
  }
  return null
}

/** The chain values of `a` (as drawn now) that differ from `a0` (as it was) along `axes`: a set of indexes into a.chain. Matched by
 *  place in the chain while the bays count the same (a whole grid moved: only the end bays change), else by their ends. */
function changedChain(a, a0, axes) {
  const out = new Set()
  if (!a0) return out
  for (const ax of axes) {
    const now = a.chain.map((c, i) => [c, i]).filter(([c]) => c.axis === ax), was = a0.chain.filter(c => c.axis === ax)
    for (const [c, i] of now) {
      const j = now.findIndex(q => q[1] === i), same = now.length === was.length ? near(c.hi - c.lo, was[j].hi - was[j].lo)
        : was.some(b => near(b.lo, c.lo) && near(b.hi, c.hi))
      if (!same) out.add(i)
    }
  }
  return out
}

/** "↓ 3′ 0″": a move of `d` world px along `axis`, in the project's units. */
const moveWords = (d, axis, gs) => `${axis === 'x' ? (d > 0 ? '→' : '←') : (d > 0 ? '↓' : '↑')} ${fmtLength(Math.abs(d) / gs * 12, 'plan', 'space')}`

export function ColumnGridAnnot() {
  const objects = useLiveObjects()
  const active = usePlacement(s => s.active)
  const rep = useColumnRepeat(useShallow(s => s))
  const cl = useColumnLine(useShallow(s => ({ live: s.live, grid: s.grid, grid0: s.grid0, free: s.free })))
  const zoom = useCanvasStore(s => s.zoom)
  const { selectedIds, gs, layers, T } = useCanvasStore(useShallow(s => ({ selectedIds: s.selectedIds, gs: s.gridSize || 40, layers: s.layers, T: s.elevations })))
  const labelSize = useLabelPrefs(s => s.labelSize)
  const rowsShown = useViewPrefs(s => s.rowLabels || s.bomFull)
  // (CLAUDE.md Rule 8 — the CAD text model) the chain's values and the bubbles at their real text height ('column', a grid's
  // own Text size if set); the row numbers it keeps clear of at theirs (utils/textSizes.js)
  const sizes = useTextSizes(s => s.sizes)
  const lzOf = (g) => textLz('column', gs, g.labelSizeIn, sizes), rowFs = rowLabelFs(textLz('row', gs, null, sizes))
  const preview = useMemo(() => (layerShown(layers, 'columns') ? previewOf(objects, active, rep, gs, zoom) : null), [objects, active, rep, gs, zoom, layers])
  // the grids drawn: the selected ones — and, while columns are placed or moved, the grid they will join, as it will be
  const selGrids = layerShown(layers, 'columns') ? objects.filter(o => o.type === 'column_grid' && !o.single && o.showGrid !== false && selectedIds.includes(o.id) && !(preview && preview.ids.has(o.id))) : []
  const grids = [...selGrids, ...(preview ? preview.objects.filter(o => preview.ids.has(o.id) && o.type === 'column_grid' && o.showGrid !== false) : [])]
  // the row numbers where they are drawn (only worked out while a grid is selected)
  const places = useMemo(() => {
    if (!grids.length || !rowsShown || !layerShown(layers, 'racking')) return []
    const lines = rackLinesNow(objects, gs)
    return lines.length ? placeRowLabels(lines, rowFs, aisleLabelBoxes(objects, gs, labelSize), lineNamer(objects, T, gs), objects, gs) : []
  }, [grids.length, rowsShown, layers, objects, gs, rowFs, labelSize, T, sizes])
  if (!grids.length) { SPOTS = []; CHAIN = []; LINES = []; return null }
  const spots = []
  SPOTS = spots   // (filled as the grids below draw)
  const chainSpots = []
  CHAIN = chainSpots
  const lineSpots = []
  LINES = lineSpots
  return (
    <Group name="column-annot" listening={false}>
      {grids.map(g => {
        const pv = !!(preview && preview.ids.has(g.id)), objs = pv ? preview.objects : objects
        const a = columnAnnot(g, objs, gs, lzOf(g), rowClear(g, objs, places))
        if (!a) return null
        const m = motionOf(g, pv, preview, objects, active, cl, gs)
        const a0 = m && m.g0 ? columnAnnot(m.g0, m.objs0, gs, lzOf(m.g0), rowClear(m.g0, m.objs0, places)) : null
        const boxed = m ? changedChain(a, a0, m.axes) : new Set()
        const isBlue = (axis, v) => !!m && has(axis === 'x' ? m.blue.xs : m.blue.ys, v)
        const L1 = gridLines(g), at = (axis, i) => (axis === 'x' ? L1.xs : L1.ys)[i]
        // (round 7) a line that is not there yet, placed: its bubble faint
        const isNew = (b) => !!m && m.faintNew && isBlue(b.axis, at(b.axis, b.i))
        if (!pv) {
          for (const l of a.lines) lineSpots.push({ gridId: g.id, axis: l.axis, i: l.i, x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2 })
          for (const b of a.bubbles) spots.push({ gridId: g.id, axis: b.axis, i: b.i, x: b.x, y: b.y, r: b.r, fs: b.fs })
          for (const c of a.chain) { const w = c.tw + a.fs * 0.4, h = a.fs * 1.3; chainSpots.push({ gridId: g.id, axis: c.axis, lo: c.lo, hi: c.hi, x: c.tx - w / 2, y: c.ty - h / 2, w, h, fs: a.fs, tw: c.tw, text: c.text }) }
        }
        // where it was: its lines as they were drawn (the span of a line now), its columns
        const lineAt = (axis, v) => { const l = a.lines.find(q => q.axis === axis); return !l ? null : axis === 'x' ? [v, l.y1, v, l.y2] : [l.x1, v, l.x2, v] }
        const oldLines = m && m.old ? [...m.old.xs.filter(x => !has(L1.xs, x)).map(x => lineAt('x', x)), ...m.old.ys.filter(y => !has(L1.ys, y)).map(y => lineAt('y', y))].filter(Boolean) : []
        // the move so far, at the end of each moving line
        const notes = []
        if (m && !m.faintNew) for (const l of a.lines) {
          const v = l.axis === 'x' ? l.x1 : l.y1
          if (!isBlue(l.axis, v)) continue
          const d = m.per ? m.per.get(l.axis + ':' + v) : (l.axis === 'x' ? m.d.x : m.d.y)
          if (d == null || Math.abs(d) < 0.5) continue
          notes.push(l.axis === 'x' ? { text: moveWords(d, 'x', gs), x: l.x2, y: l.y2 + a.fs * 0.9, align: 'center' } : { text: moveWords(d, 'y', gs), x: l.x2 + a.fs * 0.6, y: l.y2, align: 'left' })
        }
        return (
          <Group key={(pv ? 'pv' : '') + g.id} name={(pv ? 'column-annot-preview:' : 'column-annot:') + g.id} listening={false}>
            {m && m.old && m.old.cols.map((c, i) => <Rect key={'oc' + i} name="column-old" x={c.x} y={c.y} width={c.w} height={c.h} fill={ANNOT.line} opacity={0.3} listening={false} perfectDrawEnabled={false} />)}
            {oldLines.map((p, i) => <Line key={'ol' + i} name="column-old-line" points={p} stroke={ANNOT.line} opacity={0.45} strokeWidth={PLAN_KEPT.lw.w1} dash={[4, 4]} strokeScaleEnabled={false} listening={false} perfectDrawEnabled={false} />)}
            {a.lines.map((l, i) => isBlue(l.axis, l.axis === 'x' ? l.x1 : l.y1)
              ? <Line key={'l' + i} name="column-moving-line" points={[l.x1, l.y1, l.x2, l.y2]} stroke={SELECT_BLUE} strokeWidth={PLAN_KEPT.lw.w1_5} strokeScaleEnabled={false} listening={false} perfectDrawEnabled={false} />
              : <Line key={'l' + i} name="column-gridline" points={[l.x1, l.y1, l.x2, l.y2]} stroke={ANNOT.line} strokeWidth={PLAN_KEPT.lw.w1} dash={[4, 4]} strokeScaleEnabled={false} listening={false} perfectDrawEnabled={false} />)}
            {a.chain.map((c, i) => {
              /* (style-pass; STYLE.md §4) a value that changes while the grid moves: its line 1.5 px, its number semibold, in the
                 dimension blue — no box (was: a blue box round it); the box's place is still marked (column-chain-changed) */
              const box = boxed.has(i) && c.text, w = c.tw + a.fs * 0.8, h = a.fs * 1.5
              const len = c.axis === 'x' ? c.hi - c.lo : c.hi - c.lo
              return (
                <Group key={'c' + i} listening={false}>
                  {c.segs.map((l, k) => <DimLine key={k} points={l} stroke={ANNOT.ink} bold={!!box} />)}
                  {c.ticks.map((l, k) => <DimTick key={'t' + k} x={(l[0] + l[2]) / 2} y={(l[1] + l[3]) / 2} dir={c.axis === 'x' ? [1, 0] : [0, 1]} stroke={ANNOT.ink} />)}
                  {box && <Rect name="column-chain-changed" x={c.tx - w / 2} y={c.ty - h / 2} width={w} height={h} fill={PLAN_KEPT.none} listening={false} perfectDrawEnabled={false} />}
                  {/* (Rule 8) at its real size, never under 12 px on screen (STYLE.md §5), on a white backing */}
                  {c.text ? (
                    <Group listening={false} minLabel={{ fs: a.fs, at: { x: c.tx, y: c.ty }, box: { w: c.tw + a.fs * 0.4, h: a.fs * 1.3 }, floor: PLAN_TEXT_MIN.dimension, ...(c.out ? null : { onLine: { alongX: c.axis === 'x', len } }) }}>
                      <DimBacking cx={c.tx} cy={c.ty} tw={c.tw} fs={a.fs} />
                      <Text name="column-chain-text label-pill" text={c.text} x={c.tx} y={c.ty} width={c.tw + a.fs * 0.4} align="center" wrap="none" offsetX={(c.tw + a.fs * 0.4) / 2} offsetY={a.fs / 2}
                        fontSize={a.fs} fontStyle={String(box ? DIM.drag.weight : DIM.text.weight)} fontFamily={FONT} fill={ANNOT.ink} listening={false} />
                    </Group>
                  ) : null}
                </Group>
              )
            })}
            {a.bubbles.map((b, i) => {
              const blue = isBlue(b.axis, at(b.axis, b.i)), faint = isNew(b), ink = blue ? SELECT_BLUE : ANNOT.bubble
              return (
                <Group key={'b' + i} name={faint ? 'column-new-bubble' : blue ? 'column-moving-bubble label-pill' : 'column-bubble label-pill'} opacity={faint ? 0.4 : 1} listening={false} minLabel={pv ? undefined : { fs: b.fs, at: { x: b.x, y: b.y }, box: { w: b.r * 2, h: b.r * 2 } }}>
                  <Circle x={b.x} y={b.y} radius={b.r} fill={ANNOT.bubbleFill} stroke={ink} strokeWidth={blue ? PLAN_KEPT.lw.w1_5 : PLAN_KEPT.lw.w1} strokeScaleEnabled={false} listening={false} />
                  <Text name={faint ? 'column-new-bubble-text' : 'column-bubble-text'} text={b.text} x={b.x - b.r} y={b.y - b.r} width={b.r * 2} height={b.r * 2} align="center" verticalAlign="middle" fontSize={b.fs} fontStyle={PLAN_KEPT.weight.semibold} fontFamily={FONT} fill={ink} listening={false} />
                </Group>
              )
            })}
            {notes.map((n, i) => {
              const w = n.text.length * a.fs * 0.62
              return <Text key={'n' + i} name="column-move-note" text={n.text} x={n.align === 'center' ? n.x - w / 2 : n.x} y={n.y - a.fs / 2} width={w} align={n.align} wrap="none"
                fontSize={a.fs} fontStyle={PLAN_KEPT.weight.semibold} fontFamily={FONT} fill={SELECT_BLUE} listening={false} />
            })}
          </Group>
        )
      })}
    </Group>
  )
}
