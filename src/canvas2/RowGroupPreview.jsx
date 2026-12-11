import { SELECT_BLUE } from '../theme/tokens'
import { Group, Rect } from 'react-konva'
import { useCanvasStore } from '../store/useCanvasStore'
import { rackFootprint } from '../generate/columnCheck'
import { rowsOf, previewRects } from '../utils/rowGroup'
import { useRowGroup, ROW_GROUP_TOOL } from '../utils/rowGroupTool'
import { useLiveObjects } from './live'
import { PLAN_KEPT, planTint } from '../theme/style'   // (style-pass) theme/style.js tokens

/* The Row group on the canvas (utils/rowGroupTool.js) — pure paint, never listening:
     - the Row group tool's box while it is dragged;
     - every rack of the group's rows outlined (until Esc or ✕);
     - while an apply is pending (the bar asks): where each target would end up (dashed; a target that will
       have warnings in orange, long dashes) and the rows it SKIPS (amber, outlined over the row where
       it is). */

export const GROUP = SELECT_BLUE   // the group's rows are a selection
export const SKIPPED = PLAN_KEPT.color.orange
export const WARNED = PLAN_KEPT.color.orangeDark

const rect = (f, key, stroke, { dash = [], fill = 'transparent', width = 1.5 } = {}) => (
  <Rect key={key} x={f.x} y={f.y} width={f.w} height={f.h} stroke={stroke} strokeWidth={width} dash={dash} fill={fill}
    strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />
)

export function RowGroupPreview() {
  const keys = useRowGroup(s => s.keys)
  const pending = useRowGroup(s => s.pending)
  const drag = useRowGroup(s => s.drag)
  const objects = useLiveObjects()                         // where the rows are drawn now (live.js)
  const gridSize = useCanvasStore(s => s.gridSize) || 40
  // the purple outline is the Row group tool's: only while it is on (utils/toolSwitch.js ends the group with it)
  const on = useCanvasStore(s => s.activeTool === ROW_GROUP_TOOL)
  if (!on || (!keys.length && !pending && !drag)) return null
  const rows = rowsOf(objects, gridSize), byId = new Map(objects.map(o => [o.id, o]))
  const outlined = []
  for (const k of keys) { const r = rows.get(k) || [...rows.values()].find(x => k.startsWith('h|') && x.roots && k.slice(2).split(',').some(id => x.roots.includes(id))); for (const id of r ? r.ids : []) if (byId.has(id)) outlined.push(rect(rackFootprint(byId.get(id)), 'g' + id, GROUP, { width: 2 })) }
  const paint = pending ? previewRects(objects, pending.plan, gridSize).map(p => (p.kind === 'target' ? rect(p.f, p.key, GROUP, { dash: [6, 4], fill: planTint(PLAN_KEPT.color.accentBlue, 0.08) })
    : p.kind === 'warned' ? rect(p.f, p.key, WARNED, { dash: [10, 3], fill: planTint(PLAN_KEPT.color.orangeDark, 0.12), width: 2.5 })
      : rect(p.f, p.key, SKIPPED, { dash: [3, 3], fill: planTint(PLAN_KEPT.color.orange, 0.1), width: 2 }))) : []
  // the Row group tool's box while it is dragged
  const box = drag && rect({ x: Math.min(drag.from.x, drag.to.x), y: Math.min(drag.from.y, drag.to.y), w: Math.abs(drag.to.x - drag.from.x), h: Math.abs(drag.to.y - drag.from.y) }, 'box', GROUP, { dash: [6, 4], fill: planTint(PLAN_KEPT.color.accentBlue, 0.06) })
  return <Group name="row-group-outline" listening={false}>{outlined}{paint}{box}</Group>
}
