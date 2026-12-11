import { useEffect, useState } from 'react'
import { Group, Rect } from 'react-konva'
import { create } from 'zustand'
import { useCanvasStore } from '../store/useCanvasStore'
import { zonePreview } from '../utils/rackingAreaTool'
import { LabelPill } from './DimensionLabels'
import { pxToFtIn } from '../utils/units'   // (units) the project's units
import { selectedZones } from './zoneSelection'
import { useLiveObjects, useView } from './live'
import { C, PLAN_KEPT, planTint } from '../theme/style'   // (style-pass) theme/style.js tokens

/* A zone being resized or placed, on the canvas — pure paint, never listening:
     - while an edge is dragged, the bays (per row) the release will remove, in red: the keeper's own
       landing (utils/rackingAreaTool.js zonePreview → landZones), so the preview is exactly what mouse-up
       does. Nothing is removed until then. Recomputed a moment after the edge stops (a big layout's
       refit is not a per-frame job);
     - its size, "40' × 30'", on the zone while it is selected, resized or placed (ZoneSizeLabel). */
export const REMOVED = C.error
const FONT_PX = 11

/** The zone being resized: { zoneId, was (the zone as it was when the drag began) } or nulls. */
export const useZoneEdit = create(() => ({ zoneId: null, was: null }))

/** "40' × 30'" just inside the top edge of a zone box (world px), clear of the zone's own name. */
export function ZoneSizeLabel({ box, gridSize, zoom }) {
  return <LabelPill cx={box.x + box.w / 2} cy={box.y + (FONT_PX * 1.4) / zoom} text={`${pxToFtIn(box.w, gridSize)} × ${pxToFtIn(box.h, gridSize)}`} fontSize={FONT_PX / zoom} zoom={zoom} color={PLAN_KEPT.color.violet200} />
}

export function ZoneEditPreview({ gridSize }) {
  const { zoneId, was } = useZoneEdit()
  const objects = useCanvasStore(s => s.objects)
  const zoom = useCanvasStore(s => s.zoom) || 1
  const zone = zoneId ? objects.find(o => o.id === zoneId) : null
  const [boxes, setBoxes] = useState([])
  useEffect(() => {
    if (!zoneId) { setBoxes([]); return undefined }
    /* (rack-round2 5) a zone no longer removes the racks under it on release: the covered racks show red (Overlays.jsx,
       the overlap marks) and its bar asks — no "removed" preview */
    void zonePreview
    setBoxes([])
    return undefined
  }, [zoneId, was, objects, gridSize])
  if (!zone) return null
  return (
    <Group listening={false}>
      {boxes.map((b, i) => <Rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill={planTint(C.error, 0.35)} stroke={REMOVED} strokeWidth={PLAN_KEPT.lw.w1_5}
        strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} name="zone-removed-bay" />)}
      <ZoneSizeLabel box={{ x: zone.x, y: zone.y, w: zone.width, h: zone.height }} gridSize={gridSize} zoom={zoom} />
    </Group>
  )
}

/** The size label on every selected zone (one being resized draws its own, with the preview). */
export function SelectedZoneSizes({ gridSize }) {
  const selectedIds = useCanvasStore(s => s.selectedIds)
  const objects = useLiveObjects()                         // where the zones are drawn now (live.js)
  const zoom = useView().zoom || 1
  const editing = useZoneEdit(s => s.zoneId)
  if (!selectedIds || !selectedIds.length) return null
  const zones = selectedZones(objects, selectedIds, editing)
  if (!zones.length) return null
  return <Group listening={false}>{zones.map(z => <ZoneSizeLabel key={z.id} box={{ x: z.x, y: z.y, w: z.width, h: z.height }} gridSize={gridSize} zoom={zoom} />)}</Group>
}
