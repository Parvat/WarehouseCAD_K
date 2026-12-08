// ColumnGridAnnot.jsx — a column grid's gridlines, bubbles (A, B, C … across; 1, 2, 3 … down) and dimension chains on the
// plan, while that grid is selected (a column picked in it too) — render/columnAnnot.js lays them out; the PDF always
// draws them. Pure paint, drawn from the live layout so it follows a drag.

import { useMemo } from 'react'
import { Group, Line, Circle, Text } from 'react-konva'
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

export function ColumnGridAnnot() {
  const objects = useLiveObjects()
  const active = usePlacement(s => s.active)
  const rep = useColumnRepeat(useShallow(s => s))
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
        const pv = preview && preview.ids.has(g.id), objs = pv ? preview.objects : objects
        const a = columnAnnot(g, objs, gs, lzOf(g), rowClear(g, objs, places))
        // (round 7) a line that is not there yet: its bubble faint
        const L1 = pv ? gridLines(g) : null, B0 = pv ? preview.before[g.id] : null
        const isNew = (b) => pv && !(b.axis === 'x' ? B0.xs : B0.ys).some(v => Math.abs(v - (b.axis === 'x' ? L1.xs : L1.ys)[b.i]) < 0.5)
        if (pv) {
          if (!a) return null
          return (
            <Group key={'pv' + g.id} name={'column-annot-preview:' + g.id} listening={false}>
              {a.chain.map((c, i) => (
                <Group key={'c' + i} listening={false}>
                  {[...c.segs, ...c.ticks].map((l, k) => <Line key={k} points={l} stroke={ANNOT.ink} strokeWidth={1} strokeScaleEnabled={false} listening={false} perfectDrawEnabled={false} />)}
                  <Text name="column-chain-text label-pill" text={c.text} x={c.tx} y={c.ty} width={c.tw + a.fs * 0.4} align="center" wrap="none" offsetX={(c.tw + a.fs * 0.4) / 2} offsetY={a.fs / 2}
                    fontSize={a.fs} fontStyle="600" fontFamily={FONT} fill={ANNOT.ink} listening={false} />
                </Group>
              ))}
              {a.bubbles.map((b, i) => (
                <Group key={'b' + i} name={isNew(b) ? 'column-new-bubble' : 'column-bubble label-pill'} opacity={isNew(b) ? 0.4 : 1} listening={false}>
                  <Circle x={b.x} y={b.y} radius={b.r} fill={ANNOT.bubbleFill} stroke={ANNOT.bubble} strokeWidth={1} strokeScaleEnabled={false} listening={false} />
                  <Text name={isNew(b) ? 'column-new-bubble-text' : 'column-bubble-text'} text={b.text} x={b.x - b.r} y={b.y - b.r} width={b.r * 2} height={b.r * 2} align="center" verticalAlign="middle" fontSize={b.fs} fontStyle="600" fontFamily={FONT} fill={ANNOT.bubble} listening={false} />
                </Group>
              ))}
            </Group>
          )
        }
        if (a) for (const l of a.lines) lineSpots.push({ gridId: g.id, axis: l.axis, i: l.i, x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2 })
        if (a) for (const b of a.bubbles) spots.push({ gridId: g.id, axis: b.axis, i: b.i, x: b.x, y: b.y, r: b.r, fs: b.fs })
        if (a) for (const c of a.chain) { const w = c.tw + a.fs * 0.4, h = a.fs * 1.3; chainSpots.push({ gridId: g.id, axis: c.axis, lo: c.lo, hi: c.hi, x: c.tx - w / 2, y: c.ty - h / 2, w, h, fs: a.fs, tw: c.tw, text: c.text }) }
        if (!a) return null
        return (
          <Group key={g.id} name={'column-annot:' + g.id} listening={false}>
            {a.lines.map((l, i) => <Line key={'l' + i} name="column-gridline" points={[l.x1, l.y1, l.x2, l.y2]} stroke={ANNOT.line} strokeWidth={1} dash={[4, 4]} strokeScaleEnabled={false} listening={false} perfectDrawEnabled={false} />)}
            {a.chain.map((c, i) => (
              <Group key={'c' + i} listening={false}>
                {[...c.segs, ...c.ticks].map((l, k) => <Line key={k} points={l} stroke={ANNOT.ink} strokeWidth={1} strokeScaleEnabled={false} listening={false} perfectDrawEnabled={false} />)}
                {/* (Rule 8, labels-final) at its drawing size: under 11 px hidden (minText); too long for its bay: left out (render/dimChain.js) */}
                <Text name="column-chain-text label-pill" text={c.text} x={c.tx} y={c.ty} width={c.tw + a.fs * 0.4} align="center" wrap="none" offsetX={(c.tw + a.fs * 0.4) / 2} offsetY={a.fs / 2}
                  fontSize={a.fs} fontStyle="600" fontFamily={FONT} fill={ANNOT.ink} listening={false} />
              </Group>
            ))}
            {a.bubbles.map((b, i) => (
              // (Rule 8) a bubble is a label: under 11 px its circle and letter hide together
              <Group key={'b' + i} name="column-bubble label-pill" listening={false} minLabel={{ fs: b.fs, at: { x: b.x, y: b.y }, box: { w: b.r * 2, h: b.r * 2 } }}>
                <Circle x={b.x} y={b.y} radius={b.r} fill={ANNOT.bubbleFill} stroke={ANNOT.bubble} strokeWidth={1} strokeScaleEnabled={false} listening={false} />
                <Text name="column-bubble-text" text={b.text} x={b.x - b.r} y={b.y - b.r} width={b.r * 2} height={b.r * 2} align="center" verticalAlign="middle" fontSize={b.fs} fontStyle="600" fontFamily={FONT} fill={ANNOT.bubble} listening={false} />
              </Group>
            ))}
          </Group>
        )
      })}
    </Group>
  )
}
