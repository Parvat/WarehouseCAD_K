import { Group, Rect, Line } from 'react-konva'
import { useZoneTool, zoneBox } from './zoneTool'
import { ZONE_DEFAULT, zonePaint } from '../utils/zones'

/** (round2, item 7) The Zone tool's box while it is dragged (zoneTool.js): the zone's own look, dashed, and the snap's
 *  guides. Pure paint, never listening. */
export function ZoneDraft() {
  const drag = useZoneTool(s => s.drag), guides = useZoneTool(s => s.guides) || []
  if (!drag) return null
  const b = zoneBox(drag), p = zonePaint(ZONE_DEFAULT.c)
  return (
    <Group name="zone-draft" listening={false}>
      <Rect x={b.x} y={b.y} width={b.w} height={b.h} fill={p.fill} stroke={p.stroke} strokeWidth={1.5} dash={[6, 4]} strokeScaleEnabled={false} listening={false} />
      {guides.map((g, i) => <Line key={i} name="zone-snap-guide" points={g.axis === 'x' ? [g.val, g.from, g.val, g.to] : [g.from, g.val, g.to, g.val]} stroke="#22c55e" strokeWidth={1} dash={[6, 3]} opacity={0.9} strokeScaleEnabled={false} listening={false} />)}
    </Group>
  )
}
