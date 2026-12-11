import { memo, useMemo } from 'react'
import { Path, Text } from 'react-konva'
import { useCanvasStore } from '../store/useCanvasStore'
import { rackDrawOps, PORTED_RACK_TYPES } from '../render/rackOps'
import { columnGridOps } from '../render/columnDraw'
import { isDrawn } from '../render/drawnShapes'
import { isDoor } from '../utils/doorTool'
import { doorClearRects } from '../utils/doorClear'
import { doorDrawing } from '../render/doorAnnot'
import { isBuilding } from '../utils/buildings'
import { rackNumbersNow } from '../utils/rackLines'
import { lineNamer } from '../utils/lineNames'
import { textLz, useTextSizes } from '../utils/textSizes'
import { RackShape, ZoneShape, FloorPlanShape, FallbackShape, DrawnShape, DoorClearShape } from './shapes'
import { SectionShape } from './SectionShape'
import { DoorDrawing } from './DoorAnnot'
import { AisleLabelItem } from './DimensionLabels'
import { placeRowLabels, rowLabelFs } from './rowLabelPlace'
import { aisleLabelBoxes } from '../render/labelOps'
import { PLAN_KEPT } from '../theme/style'   // (style-pass) theme/style.js tokens

/** (dealer-fixes-a, round 2, item 3) What is being placed, all of it, as the plan will draw it: walls, sections, zones, doors,
 *  racks, columns, drawn shapes, texts, the aisle widths and the row numbers. Drawn once where it was copied from — the ghost's
 *  group is moved and made faint (CopyChange.jsx), so a frame redraws nothing here. */
export const GhostItems = memo(function GhostItems({ items, gridSize }) {
  const sizes = useTextSizes(s => s.sizes)
  const G = useMemo(() => {
    const st = useCanvasStore.getState(), by = new Map(items.map(o => [o.id, o])), floors = items.filter(isBuilding)
    const doors = items.filter(isDoor), lz = textLz('doorValue', gridSize, null, sizes), badgeU = 1 / textLz('doorBadge', gridSize, null, sizes)
    let door = null, clear = [], rows = []
    // a door copied without its wall has no chain: the door alone
    try { if (doors.length && floors.length) { door = doorDrawing(items, gridSize, lz, { badgeU }); clear = doorClearRects(items, gridSize) } } catch { door = null }
    /* the numbers the racks will have: counted after the plan's own */
    if (floors.length) try {
      const all = [...st.objects, ...items], lines = rackNumbersNow(all, gridSize).filter(l => l.ids.every(id => by.has(id)))
      rows = placeRowLabels(lines, rowLabelFs(textLz('row', gridSize, null, sizes)), aisleLabelBoxes(items, gridSize), lineNamer(all, st.elevations, gridSize), items, gridSize)
    } catch { rows = [] }
    return { by, floors, door, clear, rows, sections: items.filter(o => o.type === 'section_area'), columns: items.filter(o => o.type === 'column_grid').map(o => ({ id: o.id, g: columnGridOps(o, gridSize, floors.length ? items : null) })).filter(c => c.g) }
  }, [items, gridSize, sizes])
  const fs = rowLabelFs(textLz('row', gridSize, null, sizes))
  const rest = items.filter(o => !isBuilding(o) && !['column_grid', 'section_area', 'aisle', 'racking_area', 'elevation_types'].includes(o.type) && !(G.door && isDoor(o)))
  return (
    <>
      {G.floors.map(o => <FloorPlanShape key={o.id} obj={o} gridSize={gridSize} />)}
      {G.sections.map(o => <SectionShape key={o.id} obj={o} selected={false} doors={[]} gridSize={gridSize} />)}
      {G.clear.map((c, i) => <DoorClearShape key={'dc' + i} rect={c} color={G.by.get(c.doorId)?.stroke} />)}
      {rest.map(o => {
        if (PORTED_RACK_TYPES.has(o.type)) return <RackShape key={o.id} obj={o} ops={rackDrawOps(o, { gridSize })} gridSize={gridSize} listening={false} activeBaySelection={null} />
        if (typeof o.type === 'string' && o.type.startsWith('zone_')) return <ZoneShape key={o.id} obj={o} gridSize={gridSize} listening={false} ghost />
        if (isDrawn(o)) return <DrawnShape key={o.id} obj={o} />
        return <FallbackShape key={o.id} obj={o} />
      })}
      {G.floors.length > 0 && items.filter(o => o.type === 'aisle' && G.by.has(o.row1Id) && G.by.has(o.row2Id)).map(a => <AisleLabelItem key={a.id} aisle={a} row1={G.by.get(a.row1Id)} row2={G.by.get(a.row2Id)} lz={textLz('aisle', gridSize, a.labelSizeIn, sizes)} gridSize={gridSize} />)}
      {G.rows.map(p => <Text key={'r' + p.key} text={p.text} x={p.x} y={p.y} width={p.w} height={p.h} align={p.align} verticalAlign="middle" fontSize={fs} fontFamily="'Plus Jakarta Sans', system-ui, sans-serif" fill={PLAN_KEPT.color.ghostInk} listening={false} />)}
      {G.door && <DoorDrawing D={G.door} />}
      {G.columns.map(c => <Path key={c.id} name="ghost-columns" data={c.g.body} fill={c.g.color} listening={false} perfectDrawEnabled={false} />)}
    </>
  )
})
