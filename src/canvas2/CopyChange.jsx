import { Group, Rect, Line, Text } from 'react-konva'
import { rackFootprint } from '../generate/columnCheck'
import { GhostItems } from './PasteGhost'
import { isBuilding } from '../utils/buildings'
import { usePlacement, placementDistances } from '../utils/placement'
import { LabelPill } from './DimensionLabels'
import { useCanvasStore } from '../store/useCanvasStore'
import { pxToFtIn } from '../utils/units'   // (units) the project's units
import { editLength } from '../utils/units'
import { C, PLAN_KEPT } from '../theme/style'   // (style-pass) theme/style.js tokens

/** (zones-fix 1a; design/zone2.png frame 1) Under a zone being placed: its size, then what to do — "40′ × 30′ · click to place ·
 *  Esc cancels" — screen-size UI text (12 px), centred under the box. */
const ftShort = (px, gs) => { const f = px / gs; return Math.abs(f - Math.round(f)) < 1e-6 ? `${Math.round(f)}′` : editLength(f) }
export function ZonePlaceHint({ box, gridSize, zoom }) {
  const fs = 12 / zoom, W = 600 / zoom
  return <Text name="zone-place-hint" text={`${ftShort(box.w, gridSize)} × ${ftShort(box.h, gridSize)} · click to place · Esc cancels`} x={box.x + box.w / 2 - W / 2} y={box.y + box.h + 8 / zoom} width={W} align="center" wrap="none"
    fontSize={fs} fontFamily="'Plus Jakarta Sans', system-ui, sans-serif" fill={PLAN_KEPT.color.darkGrey} listening={false} />
}

/* ── A row (or a zone) being placed, on the canvas ─────────────────────────────
   PlacementGhost: it follows the mouse, faded; its outline turns red where it cannot go, orange in a
   cross-aisle (placed, with a warning — utils/placement.js). A measuring placement (the Split tool's
   piece) also draws live distances (placementDistances): a dimension line from each face to the nearest
   rack or wall ahead, and the gap to the rack it was cut from in amber — at SCREEN size (divided by the
   view zoom), like the measure tool, so they read the same at any zoom. Pure paint; the bar is DOM
   (RowGroupBar.jsx). The Row group's own preview is RowGroupPreview.jsx. */

const PREVIEW = PLAN_KEPT.color.accentBlue
const BLOCKED = C.error
const WARNED = PLAN_KEPT.color.orange

const GAP = PLAN_KEPT.color.amber600
const TICK_PX = 5, FONT_PX = 11, NEAR_PX = 70

/** One live distance: a line from the face to what it reaches, a tick at each end, a pill with the length —
 *  at the middle of the line, but never more than NEAR_PX (on screen) from the face, so a long one stays in view. */
export function Distance({ d, zoom, gridSize }) {
  const c = d.kind === 'from' ? GAP : PREVIEW, t = TICK_PX / zoom
  const P = (u, v) => (d.axis === 'x' ? [u, v] : [v, u])
  const len = Math.abs(d.b - d.a), m = d.a + Math.sign(d.b - d.a) * Math.min(len / 2, NEAR_PX / zoom)
  return (
    <Group listening={false}>
      {d.b !== d.a && <Line points={[...P(d.a, d.at), ...P(d.b, d.at)]} stroke={c} strokeWidth={PLAN_KEPT.lw.w1} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />}
      {[d.a, d.b].map((u, i) => <Line key={i} points={[...P(u, d.at - t), ...P(u, d.at + t)]} stroke={c} strokeWidth={PLAN_KEPT.lw.w1} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />)}
      <LabelPill cx={d.axis === 'x' ? m : d.at} cy={d.axis === 'x' ? d.at : m} text={pxToFtIn(len, gridSize)} fontSize={FONT_PX / zoom} zoom={zoom} color={d.kind === 'from' ? PLAN_KEPT.color.amber400 : PLAN_KEPT.color.oldBlue} />
    </Group>
  )
}

const outline = (f, color, key, dash = [6, 4], fill = 'transparent') => (
  <Rect key={key} x={f.x} y={f.y} width={f.w} height={f.h} stroke={color} strokeWidth={PLAN_KEPT.lw.w1_5} dash={dash} fill={fill}
    strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />
)

export function PlacementGhost({ gridSize }) {
  const a = usePlacement(s => s.active)
  const objects = useCanvasStore(s => s.objects)
  const zoom = useCanvasStore(s => s.zoom) || 1
  if (!a) return null
  const distances = placementDistances(a, objects, gridSize)
  const color = a.blocked ? BLOCKED : a.crossAisle ? WARNED : PREVIEW
  return (
    <Group name="paste-ghost" listening={false}>
    <Group x={a.dx} y={a.dy} listening={false}>
      <Group opacity={0.45} listening={false}>
        {/* (dealer-fixes-a, round 2) everything it will place, as the plan draws it (PasteGhost.jsx) */}
        <GhostItems items={a.items} gridSize={gridSize} />
      </Group>
      {!a.items.some(isBuilding) && a.items.filter(o => typeof o.type === 'string' && o.type.startsWith('rack_')).map(o => outline(rackFootprint(o), color, 'g' + o.id, a.blocked ? [] : [6, 4]))}
    </Group>
    {/* (zones-fix 1a) a zone being placed: its size and the hint under it (was: its size on it — ZoneEdit.jsx ZoneSizeLabel) */}
    {!a.items.some(isBuilding) && a.items.filter(o => typeof o.type === 'string' && o.type.startsWith('zone_')).map(o => <ZonePlaceHint key={'zs' + o.id} box={{ x: o.x + a.dx, y: o.y + a.dy, w: o.width, h: o.height }} gridSize={gridSize} zoom={zoom} />)}
    {/* measured where the rack is now (placementDistances already moved it), so outside the moved group */}
    {distances.map((d, i) => <Distance key={d.axis + i} d={d} zoom={zoom} gridSize={gridSize} />)}
    </Group>
  )
}
