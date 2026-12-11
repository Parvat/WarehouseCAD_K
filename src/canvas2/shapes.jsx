import { SELECT_BLUE, selectTint, textFace } from '../theme/tokens'
import { C, DIM, PLAN, PLAN_TEXT_MIN, PLAN_KEPT, planTint } from '../theme/style'   // (style-pass)
import { useTextSizes, textHeight } from '../utils/textSizes'
import { useCallback, useMemo, memo } from 'react'
import { Group, Rect, Path, Shape, Circle, Ellipse, Line, Text } from 'react-konva'
import { drawnGeom, dashOf, textGeom, fillPaint, hatchSegments, drawnBox, rectLabel, textBox, isDrawn, shapePoints, isPointShape, drawnPaths, tracePath, cornerR, blockText, pathD, endHandlePts, dimLabels, dimWidth } from '../render/drawnShapes'
import { useCanvasStore } from '../store/useCanvasStore'
import { getObjectBounds, insetPolygon } from '../utils/canvas'
import { wallStyleOf, wallColorOf, thinLine, wallHatch, lineWidth, hatchLineWidth, hatchEvery } from '../render/wallStyle'   // (round2, item 6)
import { zoneLabels, dimPieces, ZONE_FONT, zoneShades } from '../render/zoneLabels'
import { DimLine, DimTick, DimBacking } from './dimDraw'   // (style-pass)   // (round2, item 7)
import { useZoneLabelEdit } from './zoneLabelStore'
import { doorsOf, doorGeom, doorDims, zoneEdgePieces } from '../render/zoneDoors'   // (zones-fix 1d)
import { useZoneDoors } from './zoneDoorStore'
import { DIM_BLUE } from '../render/labelOps'
import { useUnits } from '../utils/units'
import { expandColumnGrid } from '../generate/columnCheck'
import { uprightXs, cantileverGeom, uprightDrawRects, arrowGeom, rackDrawOps } from '../render/rackOps'
import { RACK_SELECT, RACK_SELECT_GAP_PX, RACK_SELECT_PX, RACK_HANDLE_PX } from '../render/rackFamily'
import { columnGridOps } from '../render/columnDraw'
import { useLiveObjects, useView } from './live'
import { gridBuilding } from '../utils/columnGrid'
import { isAxisAligned, deviceScale, minDevicePx, snapBorderRects, snapFillRect } from '../render/pixelSnap'
import { paintHairlines } from '../render/hairlines'   // (rack-design)
import { labelScale } from '../render/labelSize'
import { isDoor } from '../utils/doorTool'

const DEFAULT_LZ = labelScale()
import { bayRectForIndex, positionRectForIndex } from '../render/bayGeom'
import { useFlueHover } from '../utils/baySides'
import { bandRects, ELEV_FILL_OPACITY } from '../utils/elevationDraw'
export { bayRectForIndex, positionRectForIndex }
import { aisleRect } from './hitTest'
import { withOverhang } from '../racks/pbOverhang'
import { useFlued } from './dragPreview'   // (gen-lock)

/** Min/max extent of a vertex list, in the same absolute world coords the
 *  verts are already drawn in. Shared by FloorPlanShape's own selfRect and
 *  outlineBounds's floor-plan branch below, so a building's selection outline
 *  cannot drift from what it actually draws. */
function vertsBounds(verts) {
  if (!verts || verts.length < 3) return null
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const v of verts) {
    if (v.x < minX) minX = v.x
    if (v.y < minY) minY = v.y
    if (v.x > maxX) maxX = v.x
    if (v.y > maxY) maxY = v.y
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/* ── STEP 2 · the painters ───────────────────────────────────────────────────
   Every object on the sheet is drawn by one of four painters. They read the
   store's objects and the frozen draw-op data and produce Konva nodes; they
   decide nothing about geometry, which lives in render/rackOps.js and is shared
   with the PDF path.

   Three rules carried over from the old attempt, learned the hard way:

     • ONE naming scheme. Every object's node is named `obj:<id>`, whatever
       painted it. The old canvas named racks and floor plans differently, and
       anything resolving a node from an id silently failed for exactly one
       kind of object.
     • Rotation pivots on the object's CENTRE. Ops are absolute world
       coordinates, so a group left at the origin swings across the sheet
       instead of turning on the spot. Position at the centre, pull the same
       amount back with offset: identity transform, correct pivot.
     • A sceneFunc Shape must state its own bounds. Konva reports a 1px
       self-rect otherwise, and everything that measures the node — a handle
       box, a fit, a hit test — gets a dot.

   Strokes are SCREEN px with strokeScaleEnabled off, so a hairline stays a
   hairline at 400% and does not vanish at 7%. */

export const nodeName = id => 'obj:' + id
export const idFromNode = n => {
  const nm = (n && n.name && n.name()) || ''
  return nm.startsWith('obj:') ? nm.slice(4) : null
}

const STRUCT_BLUE = PLAN_KEPT.color.structBlue   // the building grid, and nothing else

/* How far outside its own outline an object can still be grabbed, in SCREEN px.
   Measured against the real problem: at the whole-building zoom a selective
   rack is about 9px deep sitting in a 28px aisle, so it is a smaller target
   than the gap around it and you miss more often than you hit. 8px roughly
   doubles the target without closing the aisle — two neighbours pad 8px each
   into 28px and still leave clear space to start a pan between them. Larger
   would make the gap unpannable at low zoom; smaller leaves the rack fiddly. */
const HIT_PAD_PX = 8
/* The short-axis pad. Small enough that it cannot bridge a realistic gap
   between stacked rows (measured: failure starts under ~4 screen px total gap
   with the old symmetric 8px pad; a 2px pad here needs a gap under ~4px on
   its OWN to reach a neighbor's centre, which no real aisle or structural
   clearance produces — while still rounding off the exact edge for a click a
   pixel or two outside the rack's true footprint). */
const HIT_PAD_SHORT_PX = 2

/** Centre-origin transform props, shared by every painter so rotation behaves
 *  identically no matter which one drew the object. */
export function spin(obj, gridSize = 40) {
  const b = outlineBounds(obj, gridSize) || getObjectBounds(obj)
  const cx = b.x + b.width / 2
  const cy = b.y + b.height / 2
  return { x: cx, y: cy, offsetX: cx, offsetY: cy, rotation: obj.rotation || 0 }
}

/* ── Draw-op painter ─────────────────────────────────────────────────────── */

/** Paints a renderer-neutral op list from render/rackOps.js.
 *  Knows nothing about racks: add a type there and this paints it. */
/* `lz`: the Label size scale (render/labelSize.js) — the travel arrows are
   drawing size and take it; nothing here reads the view zoom. */
/* Rack lines — body outlines and upright frames — are drawn at their ACTUAL
   size but never thinner than 1 screen px, every edge on a whole device
   pixel (render/pixelSnap.js), so bay lines and outlines stay visible and
   crisp at every zoom. Painted in device space from the canvas's own live
   transform (pan, zoom, the rack's rotation, pixel ratio), so nothing here
   reads the zoom and nothing re-renders on zoom. A rack turned off the 90°
   grid cannot land on pixels: it is drawn in world space with the floor. */
const pixelRatioOf = (ctx) => (ctx.canvas && ctx.canvas.getPixelRatio ? ctx.canvas.getPixelRatio() : 1)
function paintSnapped(ctx, fill, snapped, fallback) {
  const c = ctx._context, t = c.getTransform()
  const m = { a: t.a, b: t.b, c: t.c, d: t.d, e: t.e, f: t.f }
  const minPx = minDevicePx(pixelRatioOf(ctx))
  c.fillStyle = fill
  if (!isAxisAligned(m)) { fallback(c, minPx / deviceScale(m)); return }
  c.setTransform(1, 0, 0, 1, 0, 0)
  const rs = snapped(m, minPx)
  for (let i = 0; i < rs.length; i++) c.fillRect(rs[i].x, rs[i].y, rs[i].w, rs[i].h)
  c.setTransform(t)
}

const RACK_FONT = "'Plus Jakarta Sans', system-ui, sans-serif"

export function Ops({ ops, opacity = 1, listening = false, lz = DEFAULT_LZ }) {
  void lz   // (rack-design) nothing a rack draws follows the Label size now: its arrows and words are real sizes
  if (!ops || !ops.length) return null
  return (
    <>
      {ops.map((o, i) => {
        /* A rack body: the fill at its actual size, then the outline as
           snapped device-pixel strips (actual width, 1 px floor). */
        if (o.op === 'rect' && o.border) {
          /* One node: the fill in world space, then the outline in device
             space. The hit area is the plain rect (hitFunc), and the node
             states its own bounds, as a sceneFunc Shape must. */
          return (
            <Shape key={i} name="rack-border" fill={o.fill} listening={listening} perfectDrawEnabled={false}
              opacity={(o.opacity ?? 1) * opacity}
              ref={(n) => { if (n) n.getSelfRect = () => ({ x: o.x, y: o.y, width: o.w, height: o.h }) }}
              sceneFunc={(ctx) => {
                const c = ctx._context
                if (o.fill) { c.fillStyle = o.fill; c.fillRect(o.x, o.y, o.w, o.h) }
                if (!o.stroke) return
                /* (rack-design) the outline is a SCREEN width (RACK_LINE.edge), on whole device pixels */
                const pr = pixelRatioOf(ctx)
                paintSnapped(ctx, o.stroke,
                  (m, minPx) => snapBorderRects(m, o, (o.strokeWidth * pr) / (deviceScale(m) || 1), minPx),
                  (c2, floor) => { c2.strokeStyle = o.stroke; c2.lineWidth = Math.max(o.strokeWidth * floor, floor); c2.strokeRect(o.x, o.y, o.w, o.h) })
              }}
              hitFunc={(ctx, shape) => { ctx.beginPath(); ctx.rect(o.x, o.y, o.w, o.h); ctx.closePath(); ctx.fillShape(shape) }} />
          )
        }
        if (o.op === 'rect') {
          return (
            <Rect key={i} x={o.x} y={o.y} width={o.w} height={o.h}
              fill={o.fill} stroke={o.stroke} strokeWidth={o.strokeWidth}
              opacity={(o.opacity ?? 1) * opacity}
              strokeScaleEnabled={false} perfectDrawEnabled={false}
              shadowForStrokeEnabled={false} listening={listening} />
          )
        }
        if (o.op === 'path') {
          return (
            <Path key={i} data={o.d}
              fill={o.fill} stroke={o.stroke} strokeWidth={o.strokeWidth}
              dash={o.dash} opacity={(o.opacity ?? 1) * opacity}
              strokeScaleEnabled={false} perfectDrawEnabled={false}
              shadowForStrokeEnabled={false} listening={listening} />
          )
        }
        /* Upright frames at their REAL width (uprightDrawRects), 1 px floor,
           snapped to whole pixels. */
        if (o.op === 'uprights') {
          return (
            <Shape key={i} name="rack-uprights" listening={false} perfectDrawEnabled={false}
              opacity={(o.opacity ?? 1) * opacity}
              sceneFunc={(ctx) => paintSnapped(ctx, o.fill,
                (m, minPx) => uprightDrawRects(o).map(r => snapFillRect(m, r, minPx)),
                (c, floor) => {
                  for (const r of uprightDrawRects(o)) {
                    const w = Math.max(r.w, floor), h = Math.max(r.h, floor)
                    c.fillRect(r.x + (r.w - w) / 2, r.y + (r.h - h) / 2, w, h)
                  }
                })} />
          )
        }
        /* (rack-design) hairlines and dashed pallet slots: a fixed SCREEN width, each straight line on the half pixel
           (an odd device width) or the whole pixel (even), so a 1 px line is one sharp pixel at every zoom. */
        if (o.op === 'lines' || o.op === 'slots') {
          return (
            <Shape key={i} name={o.name || (o.op === 'slots' ? 'rack-slots' : 'rack-lines')} listening={false} perfectDrawEnabled={false}
              opacity={(o.opacity ?? 1) * opacity}
              sceneFunc={(ctx) => paintHairlines(ctx, o)} />
          )
        }
        /* posts (a mezzanine's): round, at their real size, never under 1.5 screen px */
        if (o.op === 'dots') {
          return (
            <Shape key={i} name="rack-dots" listening={false} perfectDrawEnabled={false} opacity={(o.opacity ?? 1) * opacity}
              sceneFunc={(ctx) => {
                const c = ctx._context, t = c.getTransform(), s = Math.hypot(t.a, t.b) || 1, pr = pixelRatioOf(ctx)
                const r = Math.max(o.r, (1.5 * pr) / s)
                c.fillStyle = o.fill; c.beginPath()
                for (let k = 0; k < o.pts.length; k += 2) { c.moveTo(o.pts[k] + r, o.pts[k + 1]); c.arc(o.pts[k], o.pts[k + 1], r, 0, Math.PI * 2) }
                c.fill()
              }} />
          )
        }
        /* words at a real height (ENTRY, LOAD, PICK, a shelving unit's shelves, MEZZANINE): drawn like geometry */
        if (o.op === 'text') {
          const w = Math.max(o.size * o.text.length * 0.8, o.size * 2)
          return (
            <Text key={i} name="rack-text" x={o.x - w / 2} y={o.y} width={w} align="center" text={o.text}
              fontSize={o.size} fontFamily={RACK_FONT} fontStyle={o.bold ? PLAN_KEPT.weight.bold : PLAN_KEPT.weight.semibold} fill={o.color}
              {...(o.halo ? { stroke: C.white, strokeWidth: o.size * 0.35, fillAfterStrokeEnabled: true, lineJoin: 'round' } : null)}
              opacity={(o.opacity ?? 1) * opacity} listening={false} perfectDrawEnabled={false} />
          )
        }
        /* travel arrows (rack-design): in WORLD size, inside the lane's front pallet (arrowGeom, as the PDF prints
           them); the shaft a screen width */
        if (o.op === 'arrows') {
          return (
            <Shape key={i} name="rack-arrows" listening={false} perfectDrawEnabled={false} opacity={(o.opacity ?? 1) * opacity}
              sceneFunc={(ctx) => {
                // (rack-fixes 2) a REAL width (world px, ARROW_STROKE_IN): it scales with the drawing, no screen floor
                const c = ctx._context
                c.strokeStyle = o.color; c.fillStyle = o.color
                c.lineWidth = o.strokeWidth
                for (const a of arrowGeom(o)) {
                  c.beginPath(); c.moveTo(a.shaft[0], a.shaft[1]); c.lineTo(a.shaft[2], a.shaft[3]); c.stroke()
                  c.beginPath(); c.moveTo(a.head[0], a.head[1]); c.lineTo(a.head[2], a.head[3]); c.lineTo(a.head[4], a.head[5])
                  c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke()   // (rack-design-match) an open head, as the mockup
                }
              }} />
          )
        }
        return null
      })}
    </>
  )
}

/** An invisible, screen-padded hit area over an object's bounds.
 *
 *  The draw-ops already produce real Konva nodes with real hit areas, so this
 *  is not about being hittable at all — it is about being hittable COMFORTABLY.
 *  A selective rack is 42in deep, which at the whole-building zoom is about ten
 *  screen pixels: a target you have to aim at. This pads the body by a few
 *  SCREEN px so the whole rack, plus a margin, is grabbable at any zoom.
 *
 *  It draws nothing — an empty sceneFunc — and exists only in the hit graph.
 *  The pad is read from the live stage scale inside the hit pass, so it stays a
 *  constant screen distance without threading zoom in as a prop.
 *
 *  The pad is NOT symmetric, and that asymmetry is load-bearing. A rack is
 *  wide and short — at the whole-building zoom a rack_row is ~10 screen px
 *  tall — so a uniform pad on all four sides reaches through a tight VERTICAL
 *  gap between stacked rows far enough to cover a neighbor's own centre.
 *  Konva resolves the overlap by z-order (topmost/last-drawn wins), so
 *  whichever rack happens to be drawn later silently steals every click meant
 *  for the row above or below it — reproduced at a 2 screen-px gap between
 *  two racks, where the later one's pad ate the earlier one's centre and every
 *  click on the "dead" rack actually selected its neighbor instead. This is
 *  the real mechanism behind "specific racks are consistently unclickable,
 *  neighbors are fine": it depends on how tightly THAT rack happens to be
 *  stacked against its neighbors, which varies rack to rack.
 *
 *  Padding generously along the rack's own LENGTH (the horizontal axis, in
 *  local — pre-rotation — coordinates) stays safe: two racks rarely sit that
 *  close end to end, and when they do it reads as one continuous run anyway.
 *  Padding is kept minimal on the SHORT axis, where rows actually stack close
 *  together, so it can no longer bridge a realistic gap. */
/** The pad margins HitPad actually uses, in WORLD units, given the object's
 *  own drawn bounds and the live stage scale.
 *
 *  Exported and called from BOTH the real hitFunc below and the click
 *  diagnostics, so the two can never drift apart. A diagnostic that
 *  re-derives this math independently is a diagnostic that can lie about
 *  what Konva is actually testing against the moment either one changes. */
export function hitPadMargins(b, scale, padLong = HIT_PAD_PX, padShort = HIT_PAD_SHORT_PX) {
  const s = scale || 1
  /* "Long" and "short" are the object's own axes, not screen axes — a rack
     drawn taller than it is wide (unusual, but the fallback box case can be
     square or portrait) pads its actual short side regardless of orientation. */
  const wide = b.width >= b.height
  return {
    mx: (wide ? padLong : padShort) / s,
    my: (wide ? padShort : padLong) / s,
  }
}

function HitPad({ obj, gridSize, listening }) {
  if (!listening) return null
  const b = withOverhang(obj, outlineBounds(obj, gridSize), gridSize)   // (pb-round6 2)
  if (!b) return null
  return (
    <Shape
      listening
      perfectDrawEnabled={false}
      fill={PLAN_KEPT.color.black}
      sceneFunc={() => {}}
      hitFunc={(ctx, shape) => {
        const { mx, my } = hitPadMargins(b, shape.getStage()?.scaleX())
        ctx.beginPath()
        ctx.rect(b.x - mx, b.y - my, b.width + mx * 2, b.height + my * 2)
        ctx.closePath()
        ctx.fillStrokeShape(shape)
      }}
    />
  )
}


/** The active bay/tower's outline rect(s) — obj.activeBayIdx/activeTowerIdx,
 *  the single per-bay click pick (hitTestBay). Limited to the three types
 *  the SVG canvas itself visually highlights (rack_row, rack_double_row,
 *  rack_cantilever) — hitTestBay answers for a broader RACK_BAY_TYPES set
 *  (lanes too), but CanvasArea/ShapeGeometry only ever paints a highlight
 *  for these three, so matching that is "mirror the SVG" rather than
 *  inventing a new visual for types that have none there. */
function activeBayRects(obj, gridSize) {
  const i = obj.type === 'rack_cantilever' ? obj.activeTowerIdx : obj.activeBayIdx
  return sideOf(obj, bayRectForIndex(obj, gridSize, i), obj.activeBaySide)
}
/** A pair's bay picked on one side (utils/baySides.js): only that half's band (0 the local top, 1 the bottom). */
const sideOf = (obj, rects, side) => (obj.type === 'rack_double_row' && (side === 0 || side === 1) && rects.length === 2 ? [rects[side]] : rects)

/** Every bay/tower this object has entries for in the store's
 *  activeBaySelection — the cross-row MARQUEE selection (BUG 29), not the
 *  single per-bay click above. Same three types/geometry, kept as its own
 *  function rather than folded into activeBayRects: CanvasUI paints this
 *  amber and the single-active pick blue, two visually and semantically
 *  distinct things (a marquee selection vs. "the one bay you clicked
 *  into") that ShapeGeometry.jsx itself never merges into one code path
 *  either. */
function multiBaySelectionRects(obj, gridSize, activeBaySelection) {
  if (!activeBaySelection || !activeBaySelection.length) return []
  const out = []
  activeBaySelection.forEach(e => {
    if (e.objId !== obj.id) return
    out.push(...sideOf(obj, bayRectForIndex(obj, gridSize, e.bayIdx), e.side))
  })
  return out
}

/** A rack, from its draw-ops. */
function RackShapeView({ obj: stored, ops: storedOps, gridSize, listening = false, bind, activeBaySelection, lz = DEFAULT_LZ, elev = null }) {
  // (gen-lock) the pair being dragged with its live flue: drawn from the drag preview (dragPreview.js useFlued)
  const obj = useFlued(stored)
  const ops = useMemo(() => (obj === stored ? storedOps : rackDrawOps(obj, { gridSize })), [obj, stored, storedOps, gridSize])
  const msRects = multiBaySelectionRects(obj, gridSize, activeBaySelection)
  // the pointer over this pair's flue: that bay on both halves (utils/baySides.js) — a click there picks both
  const flueBay = useFlueHover(h => (h.objId === obj.id ? h.bayIdx : null))
  const flueRects = flueBay != null && obj.type === 'rack_double_row' ? bayRectForIndex(obj, gridSize, flueBay) : []
  return (
    <Group name={nodeName(obj.id)} listening={listening}
      opacity={obj.opacity ?? 1} {...spin(obj, gridSize)} {...(bind ? bind(obj) : null)}>
      <HitPad obj={obj} gridSize={gridSize} listening={listening} />
      <Ops ops={ops} listening={listening} lz={lz} />
      {/* each bay band in its elevation type's colour, each side of a pair on its own (utils/elevationDraw.js) */}
      {elev && bandRects(obj, elev, gridSize).map((r, i) => (
        <Rect key={'ev' + i} x={r.x} y={r.y} width={r.width} height={r.height} fill={r.color} opacity={ELEV_FILL_OPACITY}
          perfectDrawEnabled={false} listening={false} />
      ))}
      {flueRects.map((r, i) => (
        <Rect key={'fh' + i} {...r} fill={selectTint(0.14)} stroke={SELECT_BLUE} strokeWidth={PLAN_KEPT.lw.w1}
          dash={[2, 3]} strokeScaleEnabled={false} perfectDrawEnabled={false}
          shadowForStrokeEnabled={false} listening={false} />
      ))}
      {/* a picked bay (one, or several — STUDIO.md §7): the bay filled in the selection blue, a solid edge; its row is
          outlined thin and dashed (SelectionOutline `dashed`) */}
      {[...activeBayRects(obj, gridSize), ...msRects].map((r, i) => (
        <Rect key={'bay' + i} {...r} name="bay-pick" fill={selectTint(0.32)} stroke={SELECT_BLUE} strokeWidth={PLAN_KEPT.lw.w1_5}
          strokeScaleEnabled={false} perfectDrawEnabled={false}
          shadowForStrokeEnabled={false} listening={false} />
      ))}
    </Group>
  )
}

/* ── Floor plan ──────────────────────────────────────────────────────────── */

/** The building: interior fill, then an exact wall-thickness ring.
 *
 *  The ring is the outer polygon plus the inward-offset inner one, filled
 *  evenodd — so the wall measures exactly `wallThicknessFt` rather than a
 *  centred stroke straddling the boundary. insetPolygon is the shared helper
 *  the SVG uses, so the two cannot drift. */
function FloorPlanShapeView({ obj, gridSize, listening = false, bind }) {
  const verts = obj.fpVerts

  /* Real outline bounds. Without this Konva reports a 1px self-rect for a
     sceneFunc shape and every measurement of the building collapses to a dot. */
  const selfRect = useMemo(() => vertsBounds(verts), [verts])

  const attach = useCallback((node) => {
    if (node && selfRect) node.getSelfRect = () => selfRect
  }, [selfRect])

  if (!verts || verts.length < 3) return null

  const wt = obj.wallThicknessFt ? obj.wallThicknessFt * gridSize : (obj.strokeWidth || 10)
  // (round2, item 6) its wall style and colour (render/wallStyle.js): Solid (the band filled), Hollow, Hatch, Line
  const wall = wallColorOf(obj), style = wallStyleOf(obj)
  const floor = obj.noFill ? null : (obj.fill ?? planTint(PLAN_KEPT.color.tooltipBg, 0.88))
  const inner = insetPolygon(verts, wt)

  return (
    <Group name={nodeName(obj.id)} listening={listening} opacity={obj.opacity ?? 1}
      {...(bind ? bind(obj) : null)}>
      <Shape
        ref={attach}
        name={'fp-wall fp-wall-' + style}   /* (round2) its style read by the tests; wallColor the colour drawn */
        wallColor={wall}
        listening={listening}
        perfectDrawEnabled={false}
        /* A sceneFunc that paints with raw canvas colours cannot be hit-tested:
           Konva's hit canvas works by drawing each shape in a unique colour key
           and reading the pixel back, and literal fills overwrite that. So the
           hit area is stated separately.

           It is the WALL BAND, not the footprint. Making the interior grabbable
           would swallow every pan started inside the building — and on this
           canvas an empty-space drag IS the pan. The band widens to ~24 screen
           px because a real wall is often 3in, about one pixel at the zoom this
           is used at, and nobody can hit one pixel. The stage scale is read
           inside the hit pass, so no zoom has to be threaded in as a prop and
           nothing re-renders when it changes. */
        stroke={wall}
        hitFunc={(ctx, shape) => {
          const s = shape.getStage()?.scaleX() || 1
          shape.strokeWidth(Math.max(wt, 24 / s))
          ctx.beginPath()
          verts.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)))
          ctx.closePath()
          ctx.strokeShape(shape)
        }}
        sceneFunc={(ctx, shape) => {
          const c = ctx._context
          const trace = (pts) => {
            pts.forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y)))
            c.closePath()
          }
          if (floor) { c.beginPath(); trace(inner); c.fillStyle = floor; c.fill() }
          if (style === 'solid') {
            c.beginPath()
            trace(verts)
            trace([...inner].reverse())
            c.fillStyle = wall
            c.fill('evenodd')
            return
          }
          // the thin lines: 1.5 screen px at the zoom drawn
          // (style-pass; STYLE.md §6) Hollow 1.5 px, Hatch 1.5 px + 45° lines 1.2 px every 5 px, Line one 3 px line — screen px
          const sc = shape?.getStage?.()?.scaleX?.() || 1
          const lw = thinLine(sc, wt)
          c.strokeStyle = wall
          c.lineWidth = lw
          c.lineJoin = 'miter'
          if (style === 'line') { c.lineWidth = lineWidth(sc); c.beginPath(); trace(insetPolygon(verts, wt / 2)); c.stroke(); return }
          if (style === 'hatch') {
            c.save()
            c.beginPath(); trace(verts); trace([...inner].reverse()); c.clip('evenodd')
            c.beginPath()
            for (const [x1, y1, x2, y2] of wallHatch(verts, hatchEvery(sc))) { c.moveTo(x1, y1); c.lineTo(x2, y2) }
            c.lineWidth = hatchLineWidth(sc)
            c.stroke()
            c.restore()
            c.lineWidth = lw
          }
          // the band's two faces (Hollow; Hatch's edges), drawn inside the band so the outline stays exact
          c.beginPath(); trace(insetPolygon(verts, lw / 2)); c.stroke()
          c.beginPath(); trace(insetPolygon(verts, Math.max(lw / 2, wt - lw / 2))); c.stroke()
        }}
      />
    </Group>
  )
}

/* ── Column grid ─────────────────────────────────────────────────────────── */


/** The building's structural columns — the actual squares, not a box, at
 *  their REAL size at every zoom (render/columnDraw.js): no minimum on-screen
 *  size, no enlarged marker. The SVG engine's look — a solid body at 0.85, the
 *  I-beam web and flanges — with a thin outline in DRAWING units (it scales
 *  with the zoom), inset so the drawn column is exactly the real column.
 *
 *  Drawn from the same expandColumnGrid the conflict check measures, so a red
 *  mark always lands on the column it refers to. All columns ride in ONE path:
 *  a 50ft grid over a 1,080ft building is hundreds of squares. */
function ColumnGridShapeView({ obj, gridSize, listening = false, bind }) {
  // (its building: a column outside its outline — an L's open corner — is not drawn; col-grid round)
  const fp = gridBuilding(useLiveObjects(), obj)
  const g = useMemo(() => columnGridOps(obj, gridSize, fp ? [fp] : null), [obj, gridSize, fp])
  if (!g) return null
  return (
    <Group name={nodeName(obj.id)} listening={listening} opacity={obj.opacity ?? 1}
      {...(bind ? bind(obj) : null)}>
      <Path name="column-body" data={g.body} fill={g.color} opacity={g.opacity.body} perfectDrawEnabled={false} listening={listening} />
      <Path name="column-web" data={g.web} fill={g.color} opacity={g.opacity.web} perfectDrawEnabled={false} listening={false} />
      <Path name="column-flanges" data={g.flanges} fill={g.color} opacity={g.opacity.flanges} perfectDrawEnabled={false} listening={false} />
      <Path name="column-outline" data={g.outline} stroke={g.color} strokeWidth={g.outlineWidth} perfectDrawEnabled={false} listening={false} />
    </Group>
  )
}

/* ── Fallback ────────────────────────────────────────────────────────────── */

const LINE_TYPES = new Set(['line', 'arc', 'arrow', 'annot_dimension',
  'annot_arrow_line', 'annot_double_arrow', 'annot_curve_arrow', 'annot_draw_line',
  'annot_solid_line', 'annot_dotted_line', 'annot_dashed_line', 'annot_dashdot_line'])

const labelFor = t => String(t || '')
  .replace(/^(mhe|util|safety|struct|annot|fp|rack)_/, '').replace(/_/g, ' ')

/** Everything with no symbol of its own yet — dock doors, the mhe / safety /
 *  util families, annotations, plain shapes.
 *
 *  Drawn from what every object does have: bounds, fill, stroke. Position,
 *  size, colour and rotation are all correct; only the bespoke glyph is
 *  missing, and a type label stands in so nothing is anonymous.
 *
 *  A MIGRATION SURFACE, not a destination — each type given a real symbol drops
 *  out of here automatically, because Scene only routes what nothing claimed. */
function FallbackShapeView({ obj, listening = false, bind }) {
  if (obj.type === 'annot_dim') return null   // (dimensions E) your own dimension draws itself (DimensionLabels.jsx UserDims)
  const stroke = obj.stroke || PLAN_KEPT.color.grey500
  const fill = obj.noFill ? undefined : obj.fill
  const opacity = obj.opacity ?? 1
  const common = {
    stroke, strokeWidth: obj.strokeWidth || PLAN_KEPT.lw.w1_5,
    strokeScaleEnabled: false, perfectDrawEnabled: false,
    shadowForStrokeEnabled: false, listening,
  }

  if (obj.type === 'text') {
    /* (D1) the text's box as getObjectBounds measures it — obj.x the anchor of its alignment, obj.y the first line's
       baseline — its lines one under the other (render/drawnShapes.js textGeom; the PDF draws the same) */
    const T = textGeom(obj), fs = T.fontSize, bx = textBox(obj)
    return (
      <Group name={nodeName(obj.id)} listening={listening} opacity={opacity} {...spin(obj)} {...(bind ? bind(obj) : null)}>
        {/* (d1-final) its Box: a frame round its words, filled or not */}
        {bx && <Rect name="text-box" x={bx.x} y={bx.y} width={bx.width} height={bx.height} fill={obj.boxFill || undefined} stroke={obj.boxStroke || obj.fill || stroke} strokeWidth={fs * 0.06} listening={listening} />}
        {/* its lines as laid out (a wrap width breaks them — d1-final) */}
        <Text name="drawn-text" x={T.box.x} y={obj.y - fs} width={Math.max(T.box.width, 1)} text={T.lines.join(String.fromCharCode(10))} wrap="none"
          align={obj.align === 'center' ? 'center' : obj.align === 'right' ? 'right' : 'left'} lineHeight={obj.lineHeight ?? 1.25}
          fontStyle={`${obj.italic ? 'italic ' : ''}${obj.bold ? 'bold' : 'normal'}`.trim()}
          fontSize={fs} fontFamily={textFace(obj.fontFamily)}
          fill={obj.fill || stroke} listening={listening} />
      </Group>
    )
  }

  if (obj.type === 'freehand' && Array.isArray(obj.points)) {
    return (
      <Group name={nodeName(obj.id)} listening={listening} opacity={opacity} {...(bind ? bind(obj) : null)}>
        <Line points={obj.points.flatMap(p => [p.x, p.y])} {...common} />
      </Group>
    )
  }

  if (LINE_TYPES.has(obj.type) && Number.isFinite(obj.x1)) {
    return (
      <Group name={nodeName(obj.id)} listening={listening} opacity={opacity} {...(bind ? bind(obj) : null)}>
        <Line points={[obj.x1, obj.y1, obj.x2, obj.y2]} {...common} hitStrokeWidth={12} />
      </Group>
    )
  }

  if (obj.type === 'circle') {
    return (
      <Group name={nodeName(obj.id)} listening={listening} opacity={opacity} {...(bind ? bind(obj) : null)}>
        <Circle x={obj.cx} y={obj.cy} radius={obj.r || 10} fill={fill} {...common} />
      </Group>
    )
  }

  const b = getObjectBounds(obj)
  if (!(b.width > 0) || !(b.height > 0)) return null
  // (doors5) a door is drawn as a thin bar on its wall (DoorAnnot.jsx) — no filled box: its footprint stays, unpainted, as
  // the object's own node (the pick and the selection outline still use it)
  if (isDoor(obj)) return <Group name={nodeName(obj.id)} listening={listening} {...spin(obj)} {...(bind ? bind(obj) : null)}><Rect x={b.x} y={b.y} width={b.width} height={b.height} fill={PLAN_KEPT.none} listening={listening} perfectDrawEnabled={false} /></Group>

  return (
    <Group name={nodeName(obj.id)} listening={listening} opacity={opacity} {...spin(obj)}
      {...(bind ? bind(obj) : null)}>
      <Rect x={b.x} y={b.y} width={b.width} height={b.height} fill={fill} {...common} />
      {/* (doors-edit round) a door carries its number in its tag instead (DoorAnnot.jsx) */}
      {!isDoor(obj) && b.width > 24 && b.height > 12 && (
        <Text x={b.x} y={b.y + b.height / 2 - 5} width={b.width} align="center"
          text={labelFor(obj.type)} fontSize={Math.min(11, b.height * 0.5)} minFit={{ w: b.width, h: b.height }}
          fontFamily="sans-serif" fill={stroke} opacity={0.75} listening={false} />
      )}
    </Group>
  )
}

/* ── Drawn shapes (D1 — utils/drawTool.js, render/drawnShapes.js) ─────────── */

/** A drawn Line, Rectangle, Circle, Polyline or Polygon: its own stroke (screen px, as every drawn line), Solid or
 *  Dashed, its fill when closed and filled — the outline render/drawnShapes.js gives the PDF and the pick too. */
function DrawnShapeView({ obj, listening = false, bind }) {
  const gs = useCanvasStore(s => s.gridSize) || 40, sizes = useTextSizes(t => t.sizes)
  return (
    <Group name={nodeName(obj.id)} listening={listening} opacity={obj.opacity ?? 1} {...(bind ? bind(obj) : null)}>
      <DrawnBody obj={obj} gs={gs} sizes={sizes} listening={listening} />
    </Group>
  )
}
/** A drawn shape's own marks (its painter's body — also the Draw tool's live preview, DrawBar.jsx): the fill (tinted,
 *  hatched, or a block arrow's solid), the stroke (corners rounded, ends pulled back under its arrowheads — d2-arrows),
 *  the arrowheads in the stroke colour, a named rectangle's label, a block arrow's words. */
export function DrawnBody({ obj, gs = 40, sizes, listening = false }) {
  const g = drawnGeom(obj), fp = fillPaint(obj), dp = drawnPaths(obj, gs)
  const plain = !dp.heads.length && !(cornerR(obj, gs) > 0)
  const ink = obj.stroke || C.panel
  const common = { stroke: ink, strokeWidth: obj.strokeWidth || PLAN_KEPT.lw.w2, dash: dashOf(obj) || undefined, lineJoin: dp.join, lineCap: dp.cap,
    strokeScaleEnabled: false, perfectDrawEnabled: false, shadowForStrokeEnabled: false, listening }
  /* (d1-final, the Rectangle mockup) the inside: tinted (its fill colour, light) or hatched (45° lines, clipped to it) */
  const outline = (ctx) => { if (g.kind === 'ellipse') { ctx.beginPath(); ctx.ellipse(g.cx, g.cy, Math.max(g.rx, 0), Math.max(g.ry, 0), 0, 0, Math.PI * 2); ctx.closePath() } else tracePath(ctx, dp.fillCmds || dp.cmds) }
  // (a Path, not a custom Shape: Konva measures a Path's box — the zoom check, the marquee — and never a sceneFunc's)
  const lab = rectLabel(obj, gs, sizes)
  if (obj.type === 'block_arrow') {
    const t = blockText(obj, gs), tw = t ? t.text.length * t.fs * 0.72 + t.fs : 0
    return (
      <>
        <Line name="drawn-shape" points={g.pts.flat()} closed fill={fp.color} listening={listening} perfectDrawEnabled={false} />
        {t && <Text name="block-text" x={t.x} y={t.y} offsetX={tw / 2} offsetY={t.fs * 0.55} width={tw} align="center" rotation={t.rot} text={t.text}
          fontSize={t.fs} fontStyle={PLAN_KEPT.weight.boldWord} fontFamily="'Plus Jakarta Sans', sans-serif" fill={C.white} listening={false} />}
      </>
    )
  }
  return (
    <>
      {fp.kind === 'tint' && (g.kind === 'ellipse'
        ? <Ellipse name="drawn-fill" x={g.cx} y={g.cy} radiusX={g.rx} radiusY={g.ry} fill={fp.color} opacity={fp.alpha} listening={false} />
        : plain ? <Line name="drawn-fill" points={g.pts.flat()} closed fill={fp.color} opacity={fp.alpha} listening={false} />
          : <Path name="drawn-fill" data={pathD(dp.fillCmds)} fill={fp.color} opacity={fp.alpha} listening={false} />)}
      {fp.kind === 'hatch' && (
        <Group name="drawn-hatch" clipFunc={outline} listening={false}>
          {hatchSegments(drawnBox(obj), gs).map((s, i) => <Line key={i} points={s} stroke={fp.color} opacity={fp.alpha} strokeWidth={PLAN_KEPT.lw.w1} strokeScaleEnabled={false} listening={false} />)}
        </Group>
      )}
      {g.kind === 'ellipse'
        ? <Ellipse name="drawn-shape" x={g.cx} y={g.cy} radiusX={g.rx} radiusY={g.ry} {...common} />
        : plain ? <Line name="drawn-shape" points={g.pts.flat()} closed={g.closed} {...common} />
          : <Path name="drawn-shape" data={pathD(dp.cmds)} {...common} />}
      {/* (d2-arrows) its arrowheads: filled triangles in its stroke colour, real size */}
      {dp.heads.map((h, i) => <Line key={'h' + i} name="drawn-head" points={h.flat()} closed fill={ink} listening={false} perfectDrawEnabled={false} />)}
      {/* a named rectangle: its name over its size and area, in its stroke colour (inside; above its top edge if it does not fit) */}
      {/* (shape-dims) its dimensions — the ruler toggle (render/drawnShapes.js dimLabels): real size, live while dragged */}
      {dimLabels(obj, gs, sizes).map(l => { const w = dimWidth(l); return (
        <Text key={'dim-' + l.key} name={'shape-dim shape-dim-' + l.key} x={l.x} y={l.y} offsetX={l.anchor === 'left' ? 0 : w / 2} offsetY={l.fs * 0.6} width={w + 1} rotation={l.rot}
          text={l.text} fontSize={l.fs} fontFamily="'Plus Jakarta Sans', sans-serif" fill={l.color} listening={false} />) })}
      {lab && lab.lines.map((l, i) => (
        <Text key={i} name={'rect-label' + (i ? '-size' : '')} x={l.x - lab.width / 2 - l.fs} y={l.y} width={lab.width + 2 * l.fs} align="center" text={l.text}
          fontSize={l.fs} fontStyle={l.bold ? PLAN_KEPT.weight.semibold : 'normal'} fontFamily="'Plus Jakarta Sans', sans-serif" fill={ink} listening={false} />
      ))}
    </>
  )
}
export const DrawnShape = memo(DrawnShapeView)

/* ── Aisle ────────────────────────────────────────────────────────────────── */

/** An aisle — a placeable rack-row gap indicator, carrying NO x/y/width/height
 *  of its own; its geometry is entirely derived, live, from the two rows it
 *  references (row1Id/row2Id), via the shared aisleRect (hitTest.js — same
 *  function the pick and DimensionLabels' AisleLabel both use).
 *
 *  Ported from ShapeGeometry.jsx's 'aisle' case, ONE difference on purpose:
 *  the SVG bakes its own selected-state fill/stroke into this same rect
 *  (`fill={selected?'#f0b42915':'transparent'}`), because that is the only
 *  paint it has. canvas2 already has a dedicated selection layer
 *  (Overlays.jsx's SelectionOutline/AisleLabel highlight) that every other
 *  object type's selection state goes through — so this shape stays fully
 *  transparent always, matching the SVG's own UNSELECTED look exactly (which
 *  is `transparent` too), and lets Overlays own "selected" the same way it
 *  already owns it for a rack or a floor plan, rather than teaching one more
 *  shape to read selection state that the render/rackOps.js op list and
 *  every other painter here deliberately don't. */
function AisleShapeView({ obj, objects, row1, row2, listening = false, bind }) {
  /* Fed its two rows (Scene) rather than the whole objects array, so an edit
     elsewhere doesn't redraw it; aisleRect only ever looks those two up. */
  const rect = aisleRect(obj, objects || [row1, row2].filter(Boolean))
  if (!rect) return null
  return (
    <Group name={nodeName(obj.id)} listening={listening} {...(bind ? bind(obj) : null)}>
      {/* Paints nothing (matches the SVG's own unselected "transparent" rect)
          but still registers a Konva hit region, the same sceneFunc-empty /
          hitFunc-real split HitPad above uses — consistent with every other
          selectable shape here, even though the selection DECISION itself
          comes from hitTest.js's own aisleRect check, not from Konva's hit
          graph (CANVAS2.md rule 4). */}
      <Shape
        listening={listening}
        perfectDrawEnabled={false}
        fill={PLAN_KEPT.color.black}
        sceneFunc={() => {}}
        hitFunc={(ctx, shape) => {
          ctx.beginPath()
          ctx.rect(rect.x, rect.y, rect.width, rect.height)
          ctx.closePath()
          ctx.fillStrokeShape(shape)
        }}
      />
    </Group>
  )
}

/** Bounds to outline — for EVERY selectable object, not just the ones
 *  getObjectBounds happens to measure.
 *
 *  Three real gaps it has to cover, each found by selecting every type in turn:
 *    • a column grid has no width/height at all; its extent is the columns,
 *      which only expandColumnGrid knows;
 *    • getObjectBounds reads rx/ry for a circle, so one created with a plain
 *      r measures NaN;
 *    • anything degenerate measures zero.
 *
 *  A selected object with no visible marker is worse than a slightly wrong
 *  marker: you cannot tell whether the click registered. So the last resort is
 *  a small square at the object's own position rather than nothing. */
export function outlineBounds(obj, gridSize = 40, objects = []) {
  if (!obj) return null

  /* An aisle has no x/y/width/height of its own — see AisleShape above — so
     it needs `objects` (to look up its two rows) rather than anything
     getObjectBounds could ever measure from the object alone. Every other
     branch below never reaches this for an aisle (none of their type checks
     match), so passing objects=[] (every OTHER caller's default) is a
     harmless no-op for them, not a silent aisle bug. */
  if (obj.type === 'aisle') {
    return aisleRect(obj, objects)
  }

  if (obj.type === 'column_grid') {
    const cols = expandColumnGrid(obj, gridSize)
    if (cols.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
      for (const c of cols) {
        if (c.x < minX) minX = c.x
        if (c.y < minY) minY = c.y
        if (c.x + c.w > maxX) maxX = c.x + c.w
        if (c.y + c.h > maxY) maxY = c.y + c.h
      }
      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
    }
  }

  if (obj.type === 'circle') {
    const rx = Number.isFinite(obj.rx) ? obj.rx : obj.r
    const ry = Number.isFinite(obj.ry) ? obj.ry : obj.r
    if (Number.isFinite(rx) && Number.isFinite(ry) && Number.isFinite(obj.cx)) {
      return { x: obj.cx - rx, y: obj.cy - ry, width: rx * 2, height: ry * 2 }
    }
  }

  /* Floor plans draw from fpVerts directly, not from obj.x/y/width/height —
     those stored fields can disagree with the actual polygon (they did: a
     constant offset put the outline off the building's real drawn edges).
     Measuring the same verts FloorPlanShape draws keeps the two in lockstep. */
  if (obj.fpVerts) {
    const vb = vertsBounds(obj.fpVerts)
    if (vb) return vb
  }

  const b = getObjectBounds(obj)
  if (b && Number.isFinite(b.x) && Number.isFinite(b.y) &&
      b.width > 0 && b.height > 0) return b

  /* Last resort: mark where it is, so selection is never invisible. */
  const x = Number.isFinite(obj.x) ? obj.x : (Number.isFinite(obj.cx) ? obj.cx : obj.x1)
  const y = Number.isFinite(obj.y) ? obj.y : (Number.isFinite(obj.cy) ? obj.cy : obj.y1)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  const m = gridSize / 2
  return { x: x - m / 2, y: y - m / 2, width: m, height: m }
}

/* ── Selection outline ───────────────────────────────────────────────────────
   A minimal marker so selection is visible before the Transformer lands. Its
   node is named `sel:<id>` so a drag can offset it alongside the object it
   frames — otherwise the outline would stay behind while the object moved.

   strokeScaleEnabled={false} is what makes it visible at 7%: the stroke is a
   SCREEN width, unaffected by the stage scale, so a 2px outline is 2px whether
   the building fills the view or a single bay does. Dividing by zoom by hand
   would do the same thing, less reliably, and would need the zoom threaded in.

   Zero padding on purpose: at 7% a rack is ten pixels tall, and an inset or
   outset frame would read as a second object rather than as its outline.

   `objects` is only ever read for an aisle (outlineBounds's own aisleRect
   branch) — every other type ignores it, so callers that never select an
   aisle can omit it exactly as before. */
export function SelectionOutline({ obj: stored, gridSize = 40, objects = [], dashed = false }) {
  const obj = useFlued(stored)   // (gen-lock) the pair dragged with its live flue: as drawn now
  const zoom = useView().zoom || 1
  if (stored && stored.type === 'annot_dim') return null   // (dimensions E) a dimension shows its selection itself (a thicker line — UserDims)
  /* a row whose bays are picked: thin and dashed (STUDIO.md §7); a selected row: the 2px solid outline */
  // (style-pass; STYLE.md §6) selected: a 2 px outline in the selection blue
  const line = dashed ? { strokeWidth: PLAN_KEPT.lw.w1, dash: PLAN_KEPT.bayPickDash } : { strokeWidth: PLAN.selectLine }
  /* (rack-design) a selected rack keeps its own family lines: the selection is a 2 px outline 4 px outside it, and a
     square white handle edged in the selection blue at each corner (design/rack-plan-colour.png R1) */
  if (typeof obj.type === 'string' && obj.type.startsWith('rack_')) {
    const b = withOverhang(obj, outlineBounds(obj, gridSize, objects), gridSize)   // (pb-round6 2) its overhanging pallets too
    if (!b) return null
    const g = dashed ? 0 : RACK_SELECT_GAP_PX / zoom, x0 = b.x - g, y0 = b.y - g, x1 = b.x + b.width + g, y1 = b.y + b.height + g
    const hs = RACK_HANDLE_PX / zoom
    return (
      <Group name={'sel:' + obj.id} listening={false} {...spin(obj)}>
        <Rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} stroke={RACK_SELECT} {...(dashed ? line : { strokeWidth: RACK_SELECT_PX })}
          strokeScaleEnabled={false} perfectDrawEnabled={false} shadowForStrokeEnabled={false} listening={false} />
        {!dashed && [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y], i) => (
          <Rect key={i} name="sel-corner" x={x - hs / 2} y={y - hs / 2} width={hs} height={hs} fill={PLAN.handle.fill} stroke={RACK_SELECT} strokeWidth={PLAN.handle.line}
            strokeScaleEnabled={false} perfectDrawEnabled={false} shadowForStrokeEnabled={false} listening={false} />
        ))}
      </Group>
    )
  }
  /* (d1-bar, design/selbar.png) a drawn line, rectangle, circle or polyline selected: only its own handles — no outer
     box, no second rectangle, the shape in its own colour (ResizeHandlesOverlay; DrawBar.jsx ShapePointHandles) */
  if (isDrawn(obj)) return <DrawnMarks obj={obj} />
  /* A floor plan traces its OWN fpVerts directly — always the true,
     exact polygon, tight at any orientation — rather than an
     outlineBounds Rect wrapped in spin(). A building's rotation is baked
     straight into fpVerts (FloorPlanShape paints no separate rotation
     transform at all — see fpRotate.js's own header), so a Rect+spin()
     box here would be exactly BUG 20's mistake again: an axis-aligned
     bounding box of already-rotated content, ballooning past 45° instead
     of hugging the walls. Tracing fpVerts sidesteps the whole class of
     bug — there is no bounding box to keep in sync, just the same points
     FloorPlanShape itself draws from, this render and every one after. */
  if (obj.fpVerts && obj.fpVerts.length >= 3) {
    const pts = obj.fpVerts.flatMap(v => [v.x, v.y])
    return (
      <Line name={'sel:' + obj.id}
        points={pts} closed
        stroke={SELECT_BLUE} strokeWidth={PLAN.selectLine}
        strokeScaleEnabled={false} perfectDrawEnabled={false}
        shadowForStrokeEnabled={false} listening={false}
      />
    )
  }
  const b = outlineBounds(obj, gridSize, objects)
  if (!b) return null
  return (
    <Group name={'sel:' + obj.id} listening={false} {...spin(obj)}>
      <Rect
        x={b.x} y={b.y} width={b.width} height={b.height}
        stroke={SELECT_BLUE} {...line}
        strokeScaleEnabled={false} perfectDrawEnabled={false}
        shadowForStrokeEnabled={false} listening={false}
      />
    </Group>
  )
}

/** (d1-bar) A selected drawn shape's own marks — where its handles are, nothing else: a line's two ends, a rectangle's
 *  8 on its edges, a circle's 4 on the circle, a polyline's corners. Drawn for every one selected (several, or locked:
 *  no live handles), white squares edged in the selection blue at screen size; the live handles draw over them. */
function DrawnMarks({ obj }) {
  const z = useView().zoom || 1, s = PLAN.handle.size / z   // (style-pass: 7 px, was 6)
  let P
  if (obj.type === 'line' || obj.type === 'elbow' || obj.type === 'block_arrow') { const h = endHandlePts(obj); P = [[h.a.x, h.a.y], [h.b.x, h.b.y]] }   // (d1-polish: behind an arrowhead's tip)
  else if (isPointShape(obj)) P = shapePoints(obj)
  else {
    const b = getObjectBounds(obj)
    if (!b) return null
    const l = b.x, r = b.x + b.width, t = b.y, btm = b.y + b.height, cx = (l + r) / 2, cy = (t + btm) / 2
    P = obj.type === 'circle' ? [[cx, t], [l, cy], [r, cy], [cx, btm]] : [[l, t], [cx, t], [r, t], [l, cy], [r, cy], [l, btm], [cx, btm], [r, btm]]
  }
  return (
    <Group name={'sel:' + obj.id} listening={false}>
      {P.map(([x, y], i) => <Rect key={i} name="sel-mark" x={x - s / 2} y={y - s / 2} width={s} height={s} fill={PLAN.handle.fill} stroke={SELECT_BLUE} strokeWidth={PLAN.handle.line} strokeScaleEnabled={false} listening={false} />)}
    </Group>
  )
}

export const RackShape = memo(RackShapeView)

export const FloorPlanShape = memo(FloorPlanShapeView)

export const ColumnGridShape = memo(ColumnGridShapeView)

export const AisleShape = memo(AisleShapeView)

export const FallbackShape = memo(FallbackShapeView)

/* ── Racking area and zones (generate/rackingArea.js) ───────────────────── */

/** A racking area, drawn faintly as the Fill racking box is in the mockup (design/studio/Studio.dc.html, panel
 *  "fill"): fill #7BD3A4 at 6%, edge #2E7D5B 1.5px dashed 6 4 — only while Fill racking is on, or while the area is
 *  hovered or selected (Scene.jsx, areaHover.js; STUDIO.md §7); otherwise nothing is drawn. The racks it placed are drawn over it by their own painters. The tint never takes a press: the
 *  area is picked on its edge (hitTest.js). Edge and dash are screen pixels (strokeScaleEnabled off). */
function RackingAreaShapeView({ obj, listening = false, bind }) {
  if (!(obj.width > 0) || !(obj.height > 0)) return null
  return (
    <Group name={nodeName(obj.id)} listening={listening} {...(bind ? bind(obj) : null)}>
      <Rect x={obj.x} y={obj.y} width={obj.width} height={obj.height} fill={PLAN_KEPT.color.mint} opacity={0.06} perfectDrawEnabled={false} listening={false} />
      <Rect x={obj.x} y={obj.y} width={obj.width} height={obj.height} stroke={PLAN_KEPT.color.pine} strokeWidth={PLAN_KEPT.lw.w1_5}
        dash={[6, 4]} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={listening} />
    </Group>
  )
}

/** A zone: a tinted rectangle with its name in the middle — at the zone names' real text height (CLAUDE.md Rule 8, the
 *  CAD text model: utils/textSizes.js 'names', 2 ft; the zone's own Text size if set), scaling with the drawing. */
function ZoneShapeView({ obj, gridSize = 40, listening = false, bind, ghost = false }) {
  const sizes = useTextSizes(s => s.sizes)
  useUnits()
  const editing = useZoneLabelEdit(s => (s.id === obj.id ? s.part : null))   // the label being typed: its box is over it
  // (zones-fix 1d) its doors: the one picked drawn blue, the one being slid where it is now
  const pick = useZoneDoors(s => (s.pick && s.pick.zoneId === obj.id ? s.pick.doorId : null))
  const slide = useZoneDoors(s => (s.drag && s.drag.zoneId === obj.id ? s.drag : null))
  if (!(obj.width > 0) || !(obj.height > 0)) return null
  const stroke = obj.stroke || PLAN_KEPT.zoneDefault
  // (style-pass; STYLE.md §6) its outline 1.5 px and its name 13 px in the darker shades of its fill's hue
  const shade = zoneShades(obj)
  // (round2, item 7) its name in the middle, its width above and its length at its right side (render/zoneLabels.js);
  // (zones-fix 1b) the sizes are plan dimensions — the dimension blue, the shape sizes' height; the name never clipped
  const L = zoneLabels(obj, gridSize, sizes)
  const hide = (part) => editing === part
  const doors = doorsOf(obj).map(d => (slide && slide.doorId === d.id ? { ...d, at: slide.at } : d))
  /* (the selection bar keeps off them: label-pill — studio/SelectionBar.jsx labelRectsOnScreen) */
  /* (style-pass; STYLE.md §4) its sizes are dimensions: 1 px line, 45° ticks 8 px, the value 12 px at least on a white backing */
  const tickOf = (l) => <DimTick key={'t' + l.join()} x={(l[0] + l[2]) / 2} y={(l[1] + l[3]) / 2} dir={Math.abs(l[0] - l[2]) < 1e-9 ? [1, 0] : [0, 1]} stroke={DIM_BLUE} />
  const dimText = (d, name, x, W, align, color, key) => {
    const tw = d.box.w - d.fs * 0.7, cx = align === 'center' ? x + W / 2 : align === 'left' ? x + tw / 2 : x + W - tw / 2
    const onLine = align === 'center' ? { alongX: true, len: Math.abs(d.line[2] - d.line[0]) } : null
    // beside an upright line (left- or right-aligned): grown, it stays 4 px off the line
    const side = align === 'left' ? 1 : align === 'right' ? -1 : 0
    const pin = side ? { x: d.line[0], y: d.ty, dx: side, dy: 0, half: tw / 2, gapPx: DIM.ext.past } : undefined
    return (
      <Group key={key} listening={false} minLabel={{ fs: d.fs, at: { x: cx, y: d.ty }, box: { w: d.box.w, h: d.box.h }, floor: PLAN_TEXT_MIN.size, ...(onLine ? { onLine } : null), ...(pin ? { pin } : null) }}>
        <DimBacking cx={cx} cy={d.ty} tw={tw} fs={d.fs} />
        <Text name={name} text={d.text} x={x} y={d.ty - d.fs / 2} width={W} align={align}
          wrap="none" fontSize={d.fs} fontFamily={ZONE_FONT} fontStyle={String(DIM.text.weight)} fill={color} listening={false} />
      </Group>
    )
  }
  const dim = (d, part) => {
    const W = Math.max(d.box.w * 2, d.fs * 8)
    return (
      <Group key={part} name={'zone-dim zone-dim-' + part} listening={false}>
        {dimPieces(d).map((l, i) => <DimLine key={i} points={l} stroke={DIM_BLUE} />)}
        {d.ticks.map(tickOf)}
        {!hide(part) && dimText(d, 'zone-dim-text zone-' + part + '-text label-pill', part === 'width' ? d.tx - W / 2 : d.tx, W, part === 'width' ? 'center' : 'left', DIM_BLUE, 'v')}
      </Group>
    )
  }
  const nameW = Math.max(obj.width, L.name.box.w * 1.6)
  const doorDim = (d, D, k) => {
    const W = Math.max(D.box.w * 2, D.fs * 8), x = D.align === 'center' ? D.tx - W / 2 : D.align === 'left' ? D.tx : D.tx - W
    return (
      <Group key={d.id + k} name={'zone-door-dim zone-door-' + k} listening={false}>
        <DimLine points={D.line} stroke={D.color} dash={D.dotted ? PLAN_KEPT.doorOffsetDash : undefined} />
        {D.ticks.map(tickOf)}
        {dimText(D, 'zone-door-text zone-door-' + k + '-text label-pill', x, W, D.align, D.color, 'v')}
      </Group>
    )
  }
  return (
    <Group name={nodeName(obj.id)} listening={listening} opacity={obj.opacity ?? 1} {...(bind ? bind(obj) : null)}>
      <Rect x={obj.x} y={obj.y} width={obj.width} height={obj.height} fill={obj.fill || stroke + PLAN_KEPT.zoneTintAlpha} stroke={doors.length ? undefined : shade.line} dash={ghost ? PLAN_KEPT.ghostDash : undefined}
        strokeWidth={PLAN.zone.line} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={listening} />
      {doors.length > 0 && zoneEdgePieces(obj, doors).map((l, i) => <Line key={'e' + i} name="zone-edge" points={l} stroke={shade.line} strokeWidth={PLAN.zone.line} dash={ghost ? PLAN_KEPT.ghostDash : undefined} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />)}
      {doors.map(d => {
        // (style-pass; STYLE.md §6) the leaf 1.5 px #1F2321, the swing 1 px dashed 3/2; picked: the selection blue, 2 px
        const g = doorGeom(obj, d), on = d.id === pick, c = on ? SELECT_BLUE : C.doorLeaf
        return (
          <Group key={d.id} name={'zone-door' + (on ? ' zone-door-picked' : '')} doorId={d.id} listening={false}>
            <Line points={[g.hinge.x, g.hinge.y, g.tip.x, g.tip.y]} stroke={c} strokeWidth={on ? PLAN.selectLine : PLAN.door.leaf} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />
            <Line points={g.arc} stroke={c} strokeWidth={PLAN.door.arc} dash={PLAN.door.arcDash} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />
          </Group>
        )
      })}
      {!hide('name') && <Text name="zone-name label-pill" x={obj.x + obj.width / 2 - nameW / 2} y={obj.y + obj.height / 2 - L.name.fs / 2} width={nameW} align="center" text={L.name.text} wrap="none"
        minPx={PLAN_TEXT_MIN.zoneName} fontSize={L.name.fs} fontStyle={String(PLAN_KEPT.zoneNameWeight)} fontFamily={ZONE_FONT} fill={shade.name} listening={false} />}
      {!ghost && dim(L.width, 'width')}
      {!ghost && dim(L.length, 'length')}
      {!ghost && doors.map(d => { const D = doorDims(obj, d, gridSize, sizes); return [D.offset && doorDim(d, D.offset, 'offset'), doorDim(d, D.width, 'width')] })}
    </Group>
  )
}

/** A door's clear space (fill-doors round, utils/doorClear.js): its outline dashed in the door's own colour, no fill,
 *  screen-px edge — the plan only, never the PDF; never takes a press. */
function DoorClearShapeView({ rect, color = PLAN_KEPT.color.slate }) {
  if (!(rect.w > 0) || !(rect.h > 0)) return null
  return <Rect name="door-clear" x={rect.x} y={rect.y} width={rect.w} height={rect.h} stroke={color} strokeWidth={PLAN_KEPT.lw.w1}
    dash={[6, 4]} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />
}

export const RackingAreaShape = memo(RackingAreaShapeView)
export const ZoneShape = memo(ZoneShapeView)
export const DoorClearShape = memo(DoorClearShapeView)
