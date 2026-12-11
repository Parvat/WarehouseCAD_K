import { useMemo, memo } from 'react'
import { Group, Rect, Line, Text } from 'react-konva'
import { equipmentResolver } from '../utils/equipment'
import { getFpWallSegments, getObjectBounds } from '../utils/canvas'
import { pxToFtIn, useUnits } from '../utils/units'   // (units) the project's units
import { spin } from './shapes'
import { buildingDims, DIM_INK } from '../render/buildingDims'
import { aisleLabelLayout, gapShown } from './hitTest'
import { polygonOf } from '../utils/sectionAreas'
import { rackFootprint } from '../generate/columnCheck'
import { getRackCapacity } from '../utils/capacity'
import { levelsResolver } from '../utils/elevations'
import { useCanvasStore } from '../store/useCanvasStore'
import { useColumnCheck } from '../generate/useColumnCheck'
import { useDragPreview } from './dragPreview'
import { useSmartGuides } from './SmartGuideLines'   // (drag-clean) the live gaps keep off the snap guide
import { clearanceSource } from './clearanceSource'
import { LabelOps } from './LabelOps'
import { floorUnit } from './minText'
import { useRowPlaces } from './RackLineLabels'
import { aisleLabelOps, clearanceOpsAll, clearanceSolids, chipSolids } from '../render/labelOps'
import { crossAisleLabels } from './crossAisles'
import { gapDims, dragGaps, flueMinIn, flueShown, outsideFloors } from '../render/gapDims'   // (dimensions B, D)
import { useViewPrefs } from '../studio/viewPrefs'   // (PP) Flue dimensions
import { isDoor } from '../utils/doorTool'
import { crossAisleAt } from '../utils/crossAisleTool'
import { setGapSpots, setUserDimLines, gapSpotsAll, useGapSpotsVersion } from './gapSpots'   // (dimensions D) what a click types
import { isUserDim, layoutUserDims, objectLabelBoxes, useDimTool as useDimToolState, endBox as endBoxOf, axisOf as axisOfEnds } from '../utils/userDims'   // (dimensions E)
import { DIM_BLUE, userDimOps, selectedDim, slideToFree } from '../render/labelOps'
import { AISLE_LABEL_FONT_PX } from './hitTest'
import { useEffect } from 'react'
import { faceAisleLabels } from '../generate/faceAisles'
import { isEmptySide } from '../utils/bayEmpty'
import { useFlued } from './dragPreview'   // (gen-lock)
import { faceWordsReach } from '../render/rackOps'   // (rack-design)
import { shelvingLabel, shelvingTag } from '../utils/shelving'   // (rack-round3 6)
import { cantSpec } from '../racks/cantilever'   // (r6-cantilever)
import { laneEngineOn } from '../racks/laneEngine'   // (r3-drive-in)
import { pbOverhangPx } from '../racks/pbOverhang'   // (pb-round6 2)
import { useRackLost } from '../studio/useRackLost'   // (pb-round6 3)
import { palWords } from '../utils/palWords'
import { DIM, C, PLAN, PLAN_TEXT_MIN, PLAN_KEPT, FONT } from '../theme/style'   // (style-pass)
import { DimLine, DimTick, DimExt } from './dimDraw'

/* ── Dimension labels — ported from the SVG engine, render-only ──────────────
   CanvasUI.jsx's RackLabels/FpSegmentDimLabels and CanvasOverlays.jsx's live
   AisleLabel, redrawn with Konva primitives instead of SVG ones. The number
   formulas (font size, padding, per-bay minimum width, label-count-by-length)
   are ported VERBATIM — this file decides nothing about layout that the SVG
   engine doesn't already decide, it only repaints the same numbers with
   Rect/Line/Text instead of rect/line/text/polygon.

   Column-check conflict marks are explicitly out of scope here (a separate
   overlay, BlockedFaceMarks.jsx — canvas2's own, ported from the SVG
   engine's ColumnCheckOverlay.jsx — not part of CanvasUI's dimension
   labels).

   No input: these are listening={false} decoration, exactly like
   SelectionOutline and ResizeHandlesOverlay.

   Bounds come from getObjectBounds(obj) — the SAME function
   handleGeometry.js's computeHandleLayout calls for the resize handles and
   rotate stalk — not a second, ad-hoc obj.x/y/width/height read. BUG 11
   (see CANVAS2_BUGLOG.md) was exactly this file inlining its own bounds
   instead of sharing computeHandleLayout's; for a plain rect rack the two
   were numerically identical, so it read fine here, but a rack type whose
   bounds ever needed deriving (the way floor plans derive theirs from
   fpVerts) would have silently drifted the two apart. One shared source
   means that can't happen again for any future chrome added here.

   Live-drag tracking: useCanvasInteraction's collectDragNodes moves this
   file's Konva groups ('racklabels:'+id, 'fpdim:'+id) by the same delta it
   moves the object body and its selection outline by, so a rack dragged
   across the sheet keeps its labels attached instead of leaving them at the
   pre-drag position until mouseup's store commit repaints them (BUG 11). A
   resize's live preview writes the store every frame regardless (BUG 9), so
   labels on a RESIZING rack were always correct — this only ever affected a
   plain drag. */

const RACK_LABEL_TYPES = new Set([
  'rack_row', 'rack_double_row', 'rack_cantilever',
  'rack_pushback', 'rack_pallet_flow', 'rack_drive_in', 'rack_drive_through', 'rack_shelving',
])
const LANE_RACK_TYPES = new Set(['rack_drive_in', 'rack_drive_through', 'rack_pushback', 'rack_pallet_flow'])

export function rackLabelsEligible(type) {
  return RACK_LABEL_TYPES.has(type)
}

/** One centred pill: a background Rect sized to the text, and a Text node
 *  centred inside it via an explicit width/height box (Konva's align/
 *  verticalAlign are no-ops without one — same fix BUG 10 needed for the
 *  rotate handle's glyph). (cx, cy) is the pill's own centre, matching every
 *  call site's own dmx/dmy-style centre math. */
export function LabelPill({ cx, cy, text, fontSize, zoom, color = PLAN_KEPT.color.oldBlue, bg: bg0 = PLAN_KEPT.color.night,
  padX = 4 / zoom, heightScale = 1.5, rx = 2 / zoom, stroke, strokeWidth, opacity: op0 = 0.85, plain = false }) {
  // (PP) `plain`: dimension text in the CAD style — no badge (the box kept, unfilled: what other labels keep off)
  const bg = plain ? PLAN_KEPT.none : bg0, opacity = plain ? 1 : op0
  const w = text.length * fontSize * 0.62 + padX * 2
  const h = fontSize * heightScale
  return (
    <Group listening={false}>
      <Rect name="label-pill" x={cx - w / 2} y={cy - h / 2} width={w} height={h}
        fill={bg} stroke={stroke} strokeWidth={strokeWidth} opacity={opacity} cornerRadius={rx}
        perfectDrawEnabled={false} shadowForStrokeEnabled={false} listening={false} />
      <Text x={cx - w / 2} y={cy - h / 2} width={w} height={h}
        text={text} align="center" verticalAlign="middle"
        fontSize={fontSize} fontFamily={plain ? FONT : PLAN_KEPT.monoFont} fill={color}
        listening={false} />
    </Group>
  )
}

/** (pb-round6 3) A push-back's size label: with lost positions "3L × 3D × 3 · 18 of 27 PAL usable" — the card head's number. */
function PushbackBadge({ id, words, cap, ...pill }) {
  return <LabelPill text={words + palWords(cap, useRackLost(id))} {...pill} />
}

/** (PP) A row's bay lengths as labels: every bay the same — one, "13 bays × 96″", over the middle of its bays; else that one
 *  over the longest run of the most common length, and each bay that differs its own length over it (a bay too short for its
 *  words: left out). `beams`: inches per bay, null for a bay not to count (an empty side). → [{ key, cx, text }] (local px). */
export function bayLabels(beams, bx, upW, gridSize, fs, zoom) {
  const at = [], out = []
  let cursor = bx + upW
  beams.forEach((b, i) => { const w = ((b ?? beams.find(v => v != null) ?? 96) / 12) * gridSize; at.push({ b, cx: cursor + w / 2, w }); cursor += w + upW })
  const real = at.filter(q => q.b != null)
  if (!real.length) return out
  const count = new Map(); for (const q of real) count.set(q.b, (count.get(q.b) || 0) + 1)
  const mode = [...count.entries()].sort((a, c) => c[1] - a[1] || c[0] - a[0])[0][0]
  const fits = (q, text) => q.w > text.length * fs * 0.62 + (4 / zoom) * 2
  // the longest run of bays of the common length: where its one label goes
  let best = null, run = null
  at.forEach((q, i) => { if (q.b === mode) { run = run ? { ...run, i1: i } : { i0: i, i1: i }; if (!best || run.i1 - run.i0 > best.i1 - best.i0) best = { ...run } } else run = null })
  const n = count.get(mode), text = n > 1 ? `${n} bays × ${mode}"` : `${mode}"`
  out.push({ key: 'bays', cx: (at[best.i0].cx - at[best.i0].w / 2 + at[best.i1].cx + at[best.i1].w / 2) / 2, text })
  at.forEach((q, i) => { if (q.b != null && q.b !== mode && fits(q, `${q.b}"`)) out.push({ key: 'b' + i, cx: q.cx, text: `${q.b}"` }) })
  return out
}

/* ── Rack dimension labels — beam/bay lengths, total length, depth, arm/lane
   specs. Shown only while the rack is selected (or printing, which canvas2
   has no equivalent of yet — the caller gates this on `selected`). */
export function RackLabels({ obj: stored, zoom, gridSize }) {
  const obj = useFlued(stored)   // (gen-lock) the pair dragged with its live flue: as drawn now
  // (Rule 8 — never over each other) the row numbers as drawn now: an end label (a depth, an arm) keeps off them
  const chips = useRowPlaces(true)
  // (drag-clean, PP) hidden while it is dragged (its bays, length, depth) — back on the drop
  const moving = useDragPreview(s => !!(s.ids && s.ids.has(stored.id)) || !!(s.flue && s.flue.id === stored.id))
  if (!RACK_LABEL_TYPES.has(obj.type)) return null

  const b = getObjectBounds(obj)
  const bx = b.x, by = b.y, bw = b.width, bh = b.height
  const fs = 11 / zoom
  const clr = DIM_BLUE   // (PP) the dimensions' blue, plain text (was: a dark badge)
  const fmtIn = (px) => pxToFtIn(px, gridSize)
  const nodes = []
  /* An END label (a depth at the rack's end, a double row's front / back, a cantilever's arm): at its end unless that is
     over a row number (or another end label) as drawn — at its drawing size (labels-final: never grown) — then at the rack's
     other end; both taken: left out (CLAUDE.md Rule 8: labels never overlap). Boxes in world px, the rack's turn in them. */
  const sp = spin(obj, gridSize), t = ((obj.rotation || 0) * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t)
  const toW = (x, y) => ({ x: sp.x + (x - sp.offsetX) * cs - (y - sp.offsetY) * sn, y: sp.y + (x - sp.offsetX) * sn + (y - sp.offsetY) * cs })
  const drawnBox = (cx, cy, text) => {
    const w = text.length * fs * 0.62 + (4 / zoom) * 2, h = fs * 1.5
    const ps = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, c]) => toW(cx + (a * w) / 2, cy + (c * h) / 2))
    const x0 = Math.min(...ps.map(p => p.x)), y0 = Math.min(...ps.map(p => p.y))
    return { x: x0, y: y0, w: Math.max(...ps.map(p => p.x)) - x0, h: Math.max(...ps.map(p => p.y)) - y0 }
  }
  const meets = (a, c) => a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h
  const ends = []
  const endPill = (key, cx, cy, text, alt) => {
    for (const x of [cx, alt]) {
      const bb = drawnBox(x, cy, text)
      if (chips.some(c => meets(c, bb)) || ends.some(e => meets(e, bb))) continue
      ends.push(bb)
      nodes.push(<LabelPill plain key={key} cx={x} cy={cy} text={text} fontSize={fs} zoom={zoom} color={clr} />)
      return
    }
  }
  const mirror = (cx, mid) => 2 * mid - cx

  if (obj.type === 'rack_row') {
    const beams = obj.beams || [96]
    const upW = ((obj.uprightWidth || 3) / 12) * gridSize
    for (const q of bayLabels(beams, bx, upW, gridSize, fs, zoom)) nodes.push(<LabelPill plain key={q.key} cx={q.cx} cy={by + bh / 2} text={q.text} fontSize={fs} zoom={zoom} color={clr} />)
    const totY = by + bh + 14 / zoom
    nodes.push(<LabelPill plain key="total" cx={bx + bw / 2} cy={totY} text={fmtIn(bw)} fontSize={fs} zoom={zoom} color={clr} />)
    const dx = bx + bw + 6 / zoom + (fmtIn(bh).length * fs * 0.62 + (4 / zoom) * 2) / 2
    endPill('depth', dx, by + bh / 2, fmtIn(bh), mirror(dx, bx + bw / 2))
  }

  if (obj.type === 'rack_double_row') {
    const beams = obj.beams || [96]
    const upW = ((obj.uprightWidth || 3) / 12) * gridSize
    const flueH = ((obj.flueSpaceIn || 9) / 12) * gridSize
    const rowH = (bh - flueH) / 2
    // (PP) one label for the pair's bays (its front row); a bay that differs, its own (an empty bay side has no beam to
    // measure — utils/bayEmpty.js: left out of the count)
    const sides = [0, 1].map(k => beams.map((b, i) => (isEmptySide(obj, i, k) ? null : b)))
    for (const q of bayLabels(sides[0], bx, upW, gridSize, fs, zoom)) nodes.push(<LabelPill plain key={q.key} cx={q.cx} cy={by + rowH / 2} text={q.text} fontSize={fs} zoom={zoom} color={clr} />)
    // the back row: only where it differs from the front (an empty side, or a bay of its own)
    if (sides[1].some((b, i) => b !== sides[0][i])) for (const q of bayLabels(sides[1], bx, upW, gridSize, fs, zoom)) nodes.push(<LabelPill plain key={'k' + q.key} cx={q.cx} cy={by + rowH + flueH + rowH / 2} text={q.text} fontSize={fs} zoom={zoom} color={clr} />)
    const totY = by + bh + 14 / zoom
    nodes.push(<LabelPill plain key="total" cx={bx + bw / 2} cy={totY} text={fmtIn(bw)} fontSize={fs} zoom={zoom} color={clr} />)
    const frontTxt = fmtIn(rowH), frontTw = frontTxt.length * fs * 0.62 + (4 / zoom) * 2
    const fx = bx - 6 / zoom - frontTw / 2
    endPill('front', fx, by + rowH / 2, frontTxt, mirror(fx, bx + bw / 2))
    const backTxt = fmtIn(rowH), backTw = backTxt.length * fs * 0.62 + (4 / zoom) * 2
    const backRowMidY = by + rowH + flueH + rowH / 2
    const kx = bx + bw + 6 / zoom + backTw / 2
    endPill('back', kx, backRowMidY, backTxt, mirror(kx, bx + bw / 2))
    // (PP) its flue: the flue's own dimension, shown while the pair is selected (render/gapDims.js) — was a grey "9" flue" badge
  }

  if (obj.type === 'rack_cantilever') {
    const towers = obj.towers || [36]
    const armIn = towers[0] || 36
    const armTxt = `${armIn}" arm`, armTw = armTxt.length * fs * 0.62 + (4 / zoom) * 2
    const ax = bx + bw + 6 / zoom + armTw / 2
    endPill('arm', ax, by + bh / 2, armTxt, mirror(ax, bx + bw / 2))
    // (r6-cantilever) its own column spacing (a saved one: its width over its bays — 48 in on every one saved so far)
    const spIn = Math.round(cantSpec(obj, gridSize).spacingIn * 100) / 100
    const spTxt = `${spIn}" spacing`, spTw = spTxt.length * fs * 0.62 + (4 / zoom) * 2
    const tSpPx = (spIn / 12) * gridSize
    if (tSpPx > spTw && bw > tSpPx) {
      nodes.push(<LabelPill plain key="spacing" cx={bx + tSpPx / 2} cy={by - 14 / zoom} text={spTxt} fontSize={fs} zoom={zoom} color={clr} />)
    }
    const totY = by + bh + 14 / zoom
    nodes.push(<LabelPill plain key="total" cx={bx + bw / 2} cy={totY} text={fmtIn(bw)} fontSize={fs} zoom={zoom} color={clr} />)
  }

  /* (rack-round3 6) a shelving unit selected: its size label under it (as the other racks' sizes; the rotate handle is over it) — "S1 · 4 units · 48×24 · 5 shelves" */
  if (obj.type === 'rack_shelving') {
    const st = useCanvasStore.getState()
    nodes.push(<LabelPill plain key="shelving" cx={bx + bw / 2} cy={by + bh + 14 / zoom} text={shelvingLabel(obj, gridSize, shelvingTag(st.objects, obj, gridSize, st.elevations))} fontSize={fs} zoom={zoom} color={clr} />)
  }

  if (LANE_RACK_TYPES.has(obj.type)) {
    const lanes = obj.lanes || 2
    const palletDeep = obj.palletDeep || 5
    const upW = ((obj.uprightWidth || 4) / 12) * gridSize
    const ledgePx = (2 / 12) * gridSize
    const clearPx = (1 / 12) * gridSize
    const palletWPx = ((obj.palletWIn || 40) / 12) * gridSize
    const laneWPx = ledgePx * 2 + clearPx * 2 + palletWPx
    // (r3-drive-in) a rack the lane engine sized: its own width (its clearance and post may be anything)
    const derivedW = laneEngineOn(obj) ? bw : (lanes + 1) * upW + lanes * laneWPx

    // (rack-design) past the face's words (ENTRY, LOAD, PICK), never over them
    const wY = by + bh + faceWordsReach(obj, 'bottom', gridSize) + 14 / zoom
    nodes.push(<LabelPill plain key="width" cx={bx + derivedW / 2} cy={wY} text={fmtIn(derivedW)} fontSize={fs} zoom={zoom} color={clr} />)
    const dTxt = fmtIn(bh), dTw = dTxt.length * fs * 0.62 + (4 / zoom) * 2
    const lx = bx + derivedW + 6 / zoom + dTw / 2
    endPill('depth', lx, by + bh / 2, dTxt, mirror(lx, bx + derivedW / 2))
    // (lane-positions) lanes × deep × levels (utils/capacity.js), its levels from its elevation type
    const capR = getRackCapacity(obj, undefined, levelsResolver(useCanvasStore.getState().elevations)), cap = capR?.total ?? lanes * palletDeep
    const lTxt = `${lanes}L × ${palletDeep}D × ${capR?.levels ?? 1} · `
    // (pb-round6 2) past a push-back's overhanging pallets
    const pill = { cx: bx + derivedW / 2, cy: by - pbOverhangPx(obj, gridSize) - faceWordsReach(obj, 'top', gridSize) - 14 / zoom, fontSize: fs, zoom, color: clr }
    nodes.push(obj.type === 'rack_pushback' ? <PushbackBadge plain key="lanes" id={obj.id} words={lTxt} cap={cap} {...pill} /> : <LabelPill plain key="lanes" text={`${lTxt}${cap} PAL`} {...pill} />)
  }

  if (!nodes.length) return null
  return <Group name={'racklabels:' + obj.id} listening={false} visible={!moving} {...spin(obj, gridSize)}>{nodes}</Group>
}

/* ── Floor plan per-wall dimension labels — always on while the shape is
   selected. Ported from CanvasUI.jsx's FpSegmentDimLabels: a tick-mark
   dimension line, offset outward along each wall's outward normal, plus a
   centred length pill, every one in the blue building dimension style.
   `activeWallIdx` — the one wall selected (a click on it): the wall line itself is lit in the selection green
   #2E7D5B, 3 screen px over the wall (`wall-select`); its dimension stays blue like the other sides (was: gold). */
/* (col-grid round: dimension lines — render/buildingDims.js: a thin blue line outside the wall, end ticks, dashed
   extension lines from the corners, the length in bold in a break; a rectangle's bottom and right only, an L's or a
   custom shape's every wall. `zoom` is the label scale.) */
export function FpDimLabels({ obj, zoom, gridSize, activeWallIdx = null }) {
  const walls = getFpWallSegments(obj, gridSize)
  if (!walls || !walls.length) return null
  const dims = buildingDims(obj, gridSize, zoom)
  const act = activeWallIdx != null ? walls[activeWallIdx] : null
  return (
    <Group name={'fpdim:' + obj.id} listening={false} {...spin(obj, gridSize)}>
      {act && <Line name="wall-select" points={[act.a.x, act.a.y, act.b.x, act.b.y]} stroke={WALL_SELECT} strokeWidth={PLAN_KEPT.lw.w3} strokeScaleEnabled={false} lineCap="butt" listening={false} perfectDrawEnabled={false} />}
      {dims.map(d => (
        <Group key={d.wallIdx} name="fp-dim-line" listening={false}>
          {d.line.map((l, k) => <DimLine key={'l' + k} points={l} stroke={DIM_INK} />)}
          {/* (style-pass §4) 45° ticks; extension lines 2 px off the corner to 4 px past the line */}
          {d.ends.map((p, k) => <DimTick key={'t' + k} x={p[0]} y={p[1]} dir={d.dir} stroke={DIM_INK} />)}
          {d.corners.map((p, k) => <DimExt key={'e' + k} from={p} to={d.ends[k]} stroke={DIM_INK} />)}
          <Text name="fp-dim-value label-pill" text={d.text} x={d.tx} y={d.ty} width={d.tw + d.fs} offsetX={(d.tw + d.fs) / 2} offsetY={d.fs / 2} align="center" rotation={d.angle}
            fontSize={d.fs} fontStyle={String(DIM.text.weight)} fontFamily={FONT} fill={DIM_INK} listening={false} />
        </Group>
      ))}
    </Group>
  )
}

/* A section's sizes (labels-sections, STUDIO.md §7a Sections): its width and length along its edges — every edge's
   length, a custom shape's too — in the building dimension style (FpDimLabels: the line off the edge, its ticks and
   arrowheads, the length in a pill), outside the section. Shown while it is selected, or for every section with the
   View card's Section sizes on. World px; drawn from the live layout (canvas2/live.js via Overlays' previewed
   objects), so it follows a drag. */
export function SectionDimLabels({ obj, zoom, gridSize }) {
  const p = polygonOf(obj)
  if (!p || p.length < 3) return null
  const walls = p.map(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return { a: { x: ax, y: ay }, b: { x: bx, y: by }, lenPx: Math.hypot(bx - ax, by - ay) } })
  return <Group name={'secdim:' + obj.id} listening={false}><EdgeDims walls={walls} zoom={zoom} gridSize={gridSize} /></Group>
}

/* The building dimension style along a closed outline's edges (`walls`: [{ a, b, lenPx }]), each dimension outside it. */
const WALL_SELECT = PLAN_KEPT.color.pine
function EdgeDims({ walls, zoom, gridSize, activeWallIdx = null }) {

  let signedArea = 0
  for (let i = 0; i < walls.length; i++) {
    const j = (i + 1) % walls.length
    signedArea += walls[i].a.x * walls[j].a.y - walls[j].a.x * walls[i].a.y
  }
  const ws = signedArea >= 0 ? 1 : -1
  const fs = 11 / zoom
  const off = 22 / zoom
  const lw = 1 / zoom

  const nodes = walls.map((seg, i) => {
    const ax = seg.a.x, ay = seg.a.y
    const bx = seg.b.x, by = seg.b.y
    const isActive = activeWallIdx === i
    const clr = PLAN_KEPT.color.oldBlue
    const edx = bx - ax, edy = by - ay
    const elen = Math.hypot(edx, edy) || 1
    const nx = ws * edy / elen
    const ny = ws * -edx / elen
    const d1x = ax + nx * off, d1y = ay + ny * off
    const d2x = bx + nx * off, d2y = by + ny * off
    const dmx = (ax + bx) / 2 + nx * off, dmy = (ay + by) / 2 + ny * off
    const label = pxToFtIn(seg.lenPx, gridSize)
    const ux = edx / elen, uy = edy / elen

    return (
      <Group key={i} listening={false}>
        {isActive && <Line name="wall-select" points={[ax, ay, bx, by]} stroke={WALL_SELECT} strokeWidth={PLAN_KEPT.lw.w3} strokeScaleEnabled={false} lineCap="butt" listening={false} perfectDrawEnabled={false} />}
        <Line points={[d1x, d1y, d2x, d2y]} stroke={clr} strokeWidth={lw} opacity={0.8} listening={false} />
        <Line points={[ax + nx * 4 / zoom, ay + ny * 4 / zoom, d1x, d1y]} stroke={clr} strokeWidth={lw} opacity={0.5} listening={false} />
        <Line points={[bx + nx * 4 / zoom, by + ny * 4 / zoom, d2x, d2y]} stroke={clr} strokeWidth={lw} opacity={0.5} listening={false} />
        <Line closed fill={clr} opacity={0.8} listening={false}
          points={[d1x, d1y, d1x + ux * 6 / zoom + ny * 3 / zoom, d1y + uy * 6 / zoom - nx * 3 / zoom, d1x + ux * 6 / zoom - ny * 3 / zoom, d1y + uy * 6 / zoom + nx * 3 / zoom]} />
        <Line closed fill={clr} opacity={0.8} listening={false}
          points={[d2x, d2y, d2x - ux * 6 / zoom + ny * 3 / zoom, d2y - uy * 6 / zoom - nx * 3 / zoom, d2x - ux * 6 / zoom - ny * 3 / zoom, d2y - uy * 6 / zoom + nx * 3 / zoom]} />
        <LabelPill cx={dmx} cy={dmy} text={label} fontSize={fs} zoom={zoom} color={clr} bg={PLAN_KEPT.color.night} heightScale={1.5} opacity={0.92} />
      </Group>
    )
  })

  return <>{nodes}</>
}

/* ── Aisle label — always visible (gated only by the store's showAisles
   toggle, applied by the caller), computed live from the two rows it
   references. Ported from CanvasOverlays.jsx's AisleLabel — canvas2's
   version drops the moveDelta/getEffectiveDelta live-drag tracking:
   render-only scope, and it reads exactly what RackShape itself reads (the
   rows' current store positions), so it lags a plain drag by the same one
   frame the rack body already does (BUG 6 only special-cased the selection
   outline and resize handles, not every derived overlay). */
/* An aisle's label depends on the aisle and its two rows only, so it is a
   memoised item fed exactly those: a drag redraws only the labels of aisles
   beside a moved rack, a selection change redraws none. */
export const AisleLabelItem = memo(function AisleLabelItem({ aisle, row1, row2, lz, gridSize, profile = null, columns = EMPTY, marks = null, selected = false }) {
  useUnits()   // (units) redrawn in the new units when the project's change
  return <AisleLabel aisle={aisle} objects={[row1, row2].filter(Boolean)} lz={lz} gridSize={gridSize} profile={profile} columns={columns} marks={marks} selected={selected} />
})

/* Drawing size: `lz` is the Label size scale (render/labelSize.js), never
   the view zoom — a label is a fixed size in feet, like CAD text. */
export function AisleLabel({ aisle, objects, lz, gridSize, profile = null, columns, marks = null, selected = false }) {
  /* Geometry from aisleLabelLayout (hitTest.js) — the same stations the pick
     tests against, so a label is exactly as clickable as it is visible.
     rackFootprint-based (BUG 45) through aisleRect, so a 90°-rotated pair
     measures its true gap. */
  /* `profile`: the forklift to grade the aisle against (the warning colours), null when they are off */
  /* `columns`: the layout's column squares — the label slides along the aisle off any column (hitTest.js
     aisleLabelStation), at the size it is drawn */
  const L = aisleLabelLayout(aisle, objects, gridSize, { profile, columns, lz, marks })
  // (rack-round2 8) the chip keeps off its two rows and the columns (a chip that does not fit its aisle goes past one end)
  const solids = useMemo(() => [...clearanceSolids(objects, gridSize), ...(columns || []).map(c => ({ x: c.x, y: c.y, w: c.w ?? c.width, h: c.h ?? c.height }))], [objects, gridSize, columns])
  // (dimensions D) its value clickable to type (GapEdit.jsx) — where it is drawn
  useEffect(() => {
    if (!L) { setGapSpots('aisle:' + aisle.id, null); return }
    const box = aisleLabelOps(L, lz, { solids: solids ? solids.slice() : null }).find(o => o.op === 'rect')
    setGapSpots('aisle:' + aisle.id, box ? [{ key: 'aisle:' + aisle.id, kind: 'aisle', aisleId: aisle.id, rowIds: [aisle.row1Id, aisle.row2Id], isHoriz: L.isHoriz, gapLo: L.gapLo, gapHi: L.gapHi, runLo: L.runLo, runLen: L.runLen, box: { x: box.x, y: box.y, w: box.w, h: box.h } }] : null)
    return () => setGapSpots('aisle:' + aisle.id, null)
  }, [L, lz, solids, aisle.id, aisle.row1Id, aisle.row2Id])
  if (!L) return null
  return <AisleLabelView L={L} name={'aisle:' + aisle.id} lz={lz} solids={solids} selected={selected} />
}

/* A width label drawn from a layout ({ isHoriz, gapLo, gapHi, labelMid,
   positions, text }): an arrow across the gap at each station with the width
   in a pill. Aisle labels and cross-aisle labels both draw through this, so
   they look the same. */
export function AisleLabelView({ L, name, lz, solids = null, selected = false, reject = null }) {
  // (rack-round2 8) `solids`: what the chip keeps off (labelOps chipSolids) — a copy, so each chip is laid out on its own
  // (PP) selected: its line slightly thicker, in the same blue — nothing else
  const ops = useMemo(() => selectedDim(aisleLabelOps(L, lz, { solids: solids ? solids.slice() : null, reject }), selected), [L, lz, solids, selected, reject])
  // (Rule 8) a width shows only when it fits its gap at 11 px or more, off the racks and columns (labels-final)
  return <LabelOps ops={ops} name={name} cover />
}

/* (dimensions, section B) the walls to the first and last rows, and the double rows' flues (render/gapDims.js), drawn as the
   aisles are; laid out after everything else, clear of the racks, walls, columns, zones (chipSolids), the aisle and
   cross-aisle values and the row numbers (`avoid`) and of one another — a value that does not fit its gap sits past it on a
   short leader. */
/* (dimensions D; panel 2) while rows are dragged: the gap on each side of them, live, as plain numbers; a faint outline where
   they were (`before`: the layout as the drag began) */
export const DragGapDims = memo(function DragGapDims({ objects, before, ids, lz, gridSize = 40 }) {
  const guides = useSmartGuides(s => s.guides), v = useGapSpotsVersion(s => s.v)
  const ops = useMemo(() => {
    if (!ids || !ids.size) return []
    const solids = chipSolids(objects, gridSize)
    // (drag-clean, PP) off the other dimensions' line and off a snap guide: the nearest station along the run with a fixed gap
    // (1 ft) clear of every other value and every guide drawn — never on top of one
    const others = gapSpotsAll().filter(q => q.kind !== 'user' && !(q.rowIds || []).some(id => ids.has(id)) && !ids.has(q.rackId))
    // (both gaps on one line: the station worked out for the two together)
    const Ls = dragGaps(objects, ids, gridSize)
    if (!Ls.length) return []
    const both = { ...Ls[0], gapLo: Math.min(...Ls.map(L => L.gapLo)), gapHi: Math.max(...Ls.map(L => L.gapHi)), text: Ls.map(L => String(L.text)).sort((a, b) => b.length - a.length)[0] }
    const at = dragStation(both, lz, gridSize, others, guides).positions
    // (style-pass; STYLE.md §4) changing while dragged: its line 1.5 px, its value semibold
    return Ls.flatMap(L => aisleLabelOps({ ...L, positions: at }, lz, { solids })).map(o => (o.dim && o.name !== 'dim-tick' ? { ...o, drag: true } : o))
  }, [objects, ids, gridSize, lz, guides, v])
  const was = useMemo(() => (ids && before ? before.filter(o => ids.has(o.id) && /^rack_/.test(o.type || '')).map(o => rackFootprint(o)) : []), [ids, before])
  if (!ids || !ids.size) return null
  return (
    <Group name="drag-gap-dims" listening={false}>
      {was.map((f, i) => <Rect key={i} name="drag-was" x={f.x} y={f.y} width={f.w} height={f.h} stroke={DIM.color} strokeWidth={DIM.line} dash={DIM.drag.oldDash} opacity={DIM.drag.oldOpacity} strokeScaleEnabled={false} listening={false} />)}
      <LabelOps ops={ops} name="drag-gaps" cover />
    </Group>
  )
})

/* (dimensions E; panels 5 and 7) your own dimensions: each measured live between its two ends (utils/userDims.js), drawn as the
   automatic ones are, with short extension lines to its ends; selected — a thicker line under it. Its value clickable to type
   (GapEdit.jsx), its line to pick and drag to a new offset. */
/* (PP) clear of the other labels and of one another, not only of the racks: `labels` — the aisle, cross-aisle and gap values,
   the problem chips (Overlays.jsx), with the row numbers, the doors and their chain and text on the plan added here */
export function useUserDimAvoid(objects, lz, labels = EMPTY) {
  const rows = useRowPlaces(true)
  // every automatic value exactly where it is drawn (gapSpots.js — the aisles', the gaps'), not your own
  const v = useGapSpotsVersion(s => s.v)
  const drawnKey = useMemo(() => JSON.stringify(gapSpotsAll().filter(q => q.kind !== 'user').map(q => q.box)), [v])   // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => [...JSON.parse(drawnKey), ...(labels || []), ...rows.map(p => ({ x: p.x, y: p.y, w: p.w, h: p.h })), ...objectLabelBoxes(objects, AISLE_LABEL_FONT_PX / lz, isDoor)], [drawnKey, labels, rows, objects, lz])
}
export const UserDims = memo(function UserDims({ objects, lz, gridSize = 40, selectedIds = EMPTY, labels = EMPTY }) {
  useUnits()
  const avoid = useUserDimAvoid(objects, lz, labels)
  const drawn = useMemo(() => layoutUserDims(objects.filter(isUserDim), objects, gridSize, AISLE_LABEL_FONT_PX / lz, avoid).map(({ d, g }) => {
    if (!g) return null
    return { d, g, ops: userDimOps(g, lz) }
  }).filter(Boolean), [objects, gridSize, lz, avoid])
  useEffect(() => {
    setGapSpots('user', drawn.map(({ d, g, ops }) => { const b = ops.find(o => o.op === 'rect'); return b ? { key: 'user:' + d.id, kind: 'user', dimId: d.id, isHoriz: g.L.isHoriz, gapLo: g.lo, gapHi: g.hi, box: { x: b.x, y: b.y, w: b.w, h: b.h } } : null }).filter(Boolean))
    setUserDimLines(drawn.map(({ d, g }) => ({ id: d.id, axis: d.axis === 'y' ? 'y' : 'x', lo: g.lo, hi: g.hi, at: g.at })))
    return () => { setGapSpots('user', null); setUserDimLines([]) }
  }, [drawn])
  const sel = new Set(selectedIds)
  return drawn.map(({ d, g, ops }) => (
    <Group key={d.id} name={'user-dim:' + d.id} listening={false}>
      <LabelOps ops={selectedDim(ops, sel.has(d.id))} name={sel.has(d.id) ? 'user-dim user-dim-selected' : 'user-dim'} cover />
    </Group>
  ))
})

export const GapDims = memo(function GapDims({ objects, lz, gridSize = 40, avoid = EMPTY, skip = null, marks = EMPTY, flueAvoid = EMPTY }) {
  useUnits()
  const rows = useRowPlaces(true)
  // (PP) a flue: only below its minimum, with the View card's Flue dimensions on, or its row selected
  const flueDims = useViewPrefs(s => s.flueDims), selKey = useCanvasStore(s => s.selectedIds.join('|')), T = useCanvasStore(s => s.elevations)
  const ops = useMemo(() => {
    // (a flue shows for its pair selected alone — several rows selected show no per-row tags)
    const selected = new Set(selKey && !selKey.includes('|') ? [selKey] : [])
    /* (dimensions C) clear of every other label too: the problem chips (`marks`), the doors and their chain along their walls,
       and off the cross-aisles (a press there is the cross-aisle's); no free spot — the value is left off, never drawn over one */
    const fsW = AISLE_LABEL_FONT_PX / lz, doors = objects.filter(isDoor)
    const doorBoxes = doors.map(d => ({ x: d.x - fsW * 4, y: d.y - fsW * 4, w: (d.width || 0) + fsW * 8, h: (d.height || 0) + fsW * 8 }))
    const solids = [...chipSolids(objects, gridSize), ...(avoid || []), ...rows.map(p => ({ x: p.x, y: p.y, w: p.w, h: p.h })), ...(marks || []), ...doorBoxes]
    // (PP) never outside the building, nor on its edge (the walls are in chipSolids)
    const out = outsideFloors(objects, gridSize)
    const reject = (b) => out(b) || [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h], [b.x + b.w / 2, b.y + b.h / 2]].some(([x, y]) => crossAisleAt(objects, { x, y }))
    const spots = [], all = []
    for (const L0 of gapDims(objects, gridSize, { flueMin: flueMinIn(T) })) {
      if (!flueShown(L0, { flueDims, selected })) continue
      // (PP) on something: slid along its run to the nearest free spot (its line with it), before going past an end
      // (PP) a flue's value may sit over its own pair, beside the flue: a flue has no room of its own and its ends are rows
      let sol = solids
      if (L0.kind === 'flue') {
        const own = objects.filter(q => q.id === L0.rackId || (L0.rowIds || []).includes(q.id)).map(rackFootprint).filter(Boolean)
        const same = (s, f) => Math.abs(s.x - f.x) < 0.5 && Math.abs(s.y - f.y) < 0.5 && Math.abs(s.w - f.w) < 0.5 && Math.abs(s.h - f.h) < 0.5
        // (drag-clean 2) …but never under one of its red X marks or upright flags: it slides aside like every other label
        sol = [...solids.filter(s => !own.some(f => same(s, f))), ...(flueAvoid || [])]
      }
      const L = slideToFree(L0, lz, sol, reject)
      if (skip && (skip.has(L.rackId) || (L.rackIds || []).some(id => skip.has(id)))) continue   // (a moving row: its gaps are the drag's, DragGapDims)
      const o = aisleLabelOps(L, lz, { solids: sol, reject, dropIfNone: true }), box = o.find(q => q.op === 'rect')
      if (sol !== solids && box) solids.push({ x: box.x, y: box.y, w: box.w, h: box.h })
      all.push(...o)
      if (box) spots.push({ key: L.key, kind: L.kind, rackId: L.rackId, rowIds: L.rowIds, isHoriz: L.isHoriz, gapLo: L.gapLo, gapHi: L.gapHi, runLo: L.runLo, runLen: L.runLen, box: { x: box.x, y: box.y, w: box.w, h: box.h } })
    }
    return { all, spots }
  }, [objects, gridSize, lz, avoid, rows, skip, marks, flueAvoid, flueDims, selKey, T])
  // (dimensions D) each value clickable to type (GapEdit.jsx)
  useEffect(() => { setGapSpots('gaps', ops.spots); return () => setGapSpots('gaps', null) }, [ops])
  return <LabelOps ops={ops.all} name="gap-dims" cover />
})

/* One width label per cross-aisle (crossAisles.js), in the aisle-label style.
   There are only a few, so they are simply derived from the (previewed)
   objects they are given. */
export const CrossAisleLabels = memo(function CrossAisleLabels({ objects, lz, gridSize = 40, profile = null, marks = null }) {
  // `profile`: grade them as Check layout does (red over a listed cross-aisle), null when the colours are off
  // `lz`: the Label size — a label must sit on clear floor at the size it is drawn
  const list = useMemo(() => crossAisleLabels(objects, gridSize, { profile, lz, marks }), [objects, gridSize, profile, lz, marks])
  return <>{list.map(L => <AisleLabelView key={L.key} L={L} name={'cross-aisle:' + L.key} lz={lz} />)}</>
})

/* The width label of an aisle in front of a face with a zone or a wall across it (generate/faceAisles.js):
   only the failing ones exist, so they draw only with the warning colours on (`profile`), amber / red as
   Check layout lists them. */
export const FaceAisleLabels = memo(function FaceAisleLabels({ objects, lz, gridSize = 40, profile = null, marks = null }) {
  // each face held to its rack's equipment (utils/equipment.js), as Check layout lists it
  const list = useMemo(() => {
    if (!profile) return []
    const R = equipmentResolver(objects, profile)
    const all = R.single ? faceAisleLabels(objects, gridSize, { profile, marks }) : R.inUse.flatMap(p => faceAisleLabels(objects, gridSize, { profile: p, marks }).filter(L => R.of(L.rackId).key === p.key))
    // a rack and a wall or zone: never across a section edge, never open floor (hitTest.js gapShown)
    return all.filter(L => gapShown(L, objects, gridSize, R.of(L.rackId), false))
  }, [objects, gridSize, profile, marks])
  const solids = useMemo(() => chipSolids(objects, gridSize), [objects, gridSize])   // (rack-round2 8)
  const reject = useMemo(() => outsideFloors(objects, gridSize), [objects, gridSize])   // (PP) never outside the building
  return <>{list.map((L, i) => <AisleLabelView key={L.rackId + ':' + i} L={L} name={'face-aisle:' + L.rackId + ':' + i} lz={lz} solids={solids} reject={reject} />)}</>
})

const EMPTY = []

/* ── Column clearance labels + red aisle warning ─────────────────────────────
   For every column standing in a travel aisle: an arrow on EACH side, from
   the column's edge to the rack face on that side, labelled with the clear
   space. Built orientation-free in aisleMarks.js, so a vertical layout looks
   exactly like a horizontal one turned 90° — same arrows, same pills (it was
   a single fixed-length arrow toward the clearer side only).

   When NEITHER side reaches the forklift's travelFt (`pinched`, the same
   condition as accessibility level 1) the aisle stretch around the column is
   shaded red and both labels turn red. Visual only: capacity and levels are
   not touched. A generated layout never has one (E-no-block); it appears
   when a dealer moves or places racks by hand.

   Live while dragging: a plain drag doesn't write the store until mouseup.
   A drag that carries every rack and column (a building drag) moves the
   held warnings with it, unchanged; any other drag re-runs just the cheap
   aisle part of the column check on the previewed layout
   (clearanceSource.js). Otherwise it draws the full check's own aisleBlocks. */
export function ColumnClearanceLabels({ aisleBlocks, columns, objects, lz: lzSize, gridSize = 40, showLabels = true, avoid = EMPTY, warnings = true, only = null }) {
  // (Rule 8, labels-final) the numbers laid out at their drawing size (the Label size); under 11 px on screen, or not fitting
  // their gap, they are left out
  const lz = 1 / floorUnit(lzSize)
  const ids = useDragPreview(s => s.ids), dx = useDragPreview(s => s.dx), dy = useDragPreview(s => s.dy)
  const { profile, pickBothSides } = useColumnCheck()
  /* clearanceSource.js: a drag carrying every rack and column (a building
     drag) holds the last result and moves it — the warnings cannot change
     mid-drag; any other drag re-runs the cheap aisle part on the preview */
  const src = useMemo(() => clearanceSource({ aisleBlocks, columns, objects, preview: { ids, dx, dy }, gridSize, profile, pickBothSides }),
    [aisleBlocks, columns, objects, ids, dx, dy, gridSize, profile, pickBothSides])
  /* `avoid`: the aisle width labels' boxes as drawn (Overlays.jsx); this group sits at (src.x, src.y), so
     they come into its frame */
  const local = useMemo(() => (src.x || src.y) ? avoid.map(r => ({ ...r, x: r.x - (src.x || 0), y: r.y - (src.y || 0) })) : avoid, [avoid, src.x, src.y])
  // the racks and columns a number may never sit on, in this group's frame
  const solids = useMemo(() => clearanceSolids(objects, gridSize).map(r => ({ ...r, x: r.x - (src.x || 0), y: r.y - (src.y || 0) })), [objects, gridSize, src.x, src.y])
  /* `only`: one column's (a column picked — canvas2/columnPick.js), its square in world px */
  const mine = (a) => { const c = src.cols?.[a.columnIndex]; return !only || (c && Math.abs(c.x + (src.x || 0) - only.x) < 1e-3 && Math.abs(c.y + (src.y || 0) - only.y) < 1e-3) }
  // (doors-edit fixes, Rule 8) every column's numbers laid out in one pass: none lands on another column's
  const all = useMemo(() => {
    // (bom-setups B1) an under-travel side reads "<actual> · needs <the travel width>" — the truck's travel width on each block
    const bs = (src.blocks || []).filter(mine).map(b => ({ ...b, travelFt: profile?.travelFt ?? 8 }))
    // (PP) never outside the building (this group's frame is offset by the drag)
    const out = outsideFloors(objects, gridSize), ox = src.x || 0, oy = src.y || 0, reject = (b) => out({ ...b, x: b.x + ox, y: b.y + oy })
    return src.cols?.length ? clearanceOpsAll(bs, (a) => src.cols[a.columnIndex], lz, gridSize, showLabels, local, { warnings, solids, reject }) : []
  }, [src, lz, gridSize, showLabels, local, warnings, solids, only, objects])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!src.blocks?.length || !src.cols?.length) return null
  return (
    <Group name="column-clearance-labels" listening={false} x={src.x} y={src.y}>
      {all.map((ops, i) => <LabelOps key={i} ops={ops} name={'aisle-column:' + i} fit={false} />)}
    </Group>
  )
}

/* (dimensions E; panel 5) the Dimension tool at work: the ends picked so far outlined, and once both are, the dimension where
   the pointer would put its line */
export function DimToolPreview({ objects, lz, gridSize = 40, labels = EMPTY }) {
  const t = useDimToolState()
  const ends = [t.a, t.b].filter(Boolean).map(e => endBoxOf(objects, e, gridSize)).filter(Boolean)
  const avoid = useUserDimAvoid(objects, lz, labels)
  const ops = useMemo(() => {
    if (!t.a || !t.b || !t.hover) return []
    const d = { id: 'preview', type: 'annot_dim', a: t.a, b: t.b, axis: axisOfEnds(objects, t.a, t.b, gridSize), x: t.hover.x, y: t.hover.y }
    // where it will be drawn: after the ones already there (layoutUserDims — it is laid out last)
    const g = layoutUserDims([...objects.filter(isUserDim), d], objects, gridSize, AISLE_LABEL_FONT_PX / lz, avoid).pop().g
    if (!g) return []
    return userDimOps(g, lz)
  }, [t.a, t.b, t.hover, objects, gridSize, lz, avoid])
  if (!t.a) return null
  const r = 4 / lz
  return (
    <Group name="dim-tool-preview" listening={false}>
      {ends.map((b, i) => (b.w || b.h
        ? <Rect key={i} name="dim-end" x={b.x} y={b.y} width={b.w} height={b.h} stroke={DIM_BLUE} strokeWidth={PLAN_KEPT.lw.w2} dash={[6, 4]} strokeScaleEnabled={false} listening={false} />
        : <Rect key={i} name="dim-end" x={b.x - r} y={b.y - r} width={r * 2} height={r * 2} fill={DIM_BLUE} listening={false} />))}
      {ops.length ? <LabelOps ops={ops} name="dim-tool-line" cover /> : null}
    </Group>
  )
}

/** (drag-clean) A live drag gap `L` moved along its run (its value and line with it) to the station nearest the middle whose value,
 *  with a fixed gap (`gs`: 1 ft) each side, keeps off every other dimension's value (`others`: gap spots) and every snap guide
 *  across the run. None free: where it was. */
export function dragStation(L, lz, gs, others = [], guides = []) {
  const fs = AISLE_LABEL_FONT_PX / lz, pw = String(L.text).length * fs * 0.62 + (7 / lz), ph = fs * 1.5
  const half = (L.isHoriz ? pw : ph) / 2, gap = gs, lo = L.runLo + half, hi = L.runLo + L.runLen - half
  const taken = [
    // (the values on its line: of its direction, across within 20 ft of its gaps)
    ...others.filter(q => q.box && q.isHoriz === L.isHoriz && (L.isHoriz ? q.box.y + q.box.h > L.gapLo - 20 * gs && q.box.y < L.gapHi + 20 * gs : q.box.x + q.box.w > L.gapLo - 20 * gs && q.box.x < L.gapHi + 20 * gs)).map(q => (L.isHoriz ? [q.box.x, q.box.x + q.box.w] : [q.box.y, q.box.y + q.box.h])),
    ...(guides || []).filter(g => g && g.axis === (L.isHoriz ? 'x' : 'y')).map(g => [g.val, g.val]),
  ]
  const free = (c) => !taken.some(([a, b]) => c + half + gap > a && c - half - gap < b)
  const c0 = L.positions[0], step = Math.max(gs / 4, 1)
  if (!(hi >= lo)) return L
  for (let k = 0; k * step <= L.runLen; k++) for (const c of k ? [c0 - k * step, c0 + k * step] : [c0]) {
    if (c < lo || c > hi) continue
    if (free(c)) return c === c0 ? L : { ...L, positions: [c] }
  }
  return L
}
