// oneColumn.js — a single column (dealer-fixes-a, round 2, item 4): placed on its own with the Column tool, or copied out of a
// grid. It is a column grid of one column (`single`, its centre x, y, no spacings), so everything that reads columns — the
// column check, Fill, the flue, the plan, the PDF — sees it as it sees any other; but it is an object of its own: selected,
// dragged, copied and deleted like one, and never touched when a grid or its lines are edited, or the building is resized.

import { layerForType } from './layers'
import { gridLines } from './columnGrid'
import { innerOutline } from './floorGeom'

export const isOneColumn = (o) => !!o && o.type === 'column_grid' && !!o.single
/** A new single column (no id), its centre at (x, y), `w` × `h` world px. */
export const oneColumn = (x, y, w, h, look = {}) => ({
  type: 'column_grid', single: true, label: 'Column', x, y, spacingX: [], spacingY: [], columnW: w, columnH: h, width: w, height: h,
  showGrid: true, fill: '#6366f122', stroke: '#6366f1', strokeWidth: 1.5, opacity: 1, rotation: 0, noFill: false, layerId: layerForType('column_grid'), ...look,
})
/** (dealer-fixes-a) The old library's "Column / Pillar" (struct_column) as a single column: the same id, place, size, layer, group
 *  and lock, now checked against racks like any column. One turned a quarter keeps its turned size; any other angle, the box
 *  around it (columns stand square). Any other object: unchanged. */
export function pillarToColumn(o, gridSize = 40) {
  if (o?.type !== 'struct_column') return o
  const { snapType, aisleMin, clearance, uprightWidth, ...keep } = o   // the library's own fields, nothing a column has
  const w = o.width || gridSize, h = o.height || gridSize, a = ((o.rotation || 0) * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a))
  const r = (v) => Math.round(v * 1000) / 1000
  const look = { label: !o.label || o.label === 'Column / Pillar' ? 'Column' : o.label }
  for (const k of ['fill', 'stroke', 'strokeWidth', 'opacity', 'noFill', 'layerId']) if (o[k] != null) look[k] = o[k]
  return { ...keep, ...oneColumn(o.x + w / 2, o.y + h / 2, r(w * c + h * s), r(w * s + h * c), look) }
}
/** Its box (world px). */
export const oneColumnBox = (o) => { const w = o.columnW || 40, h = o.columnH || 40; return { x: o.x - w / 2, y: o.y - h / 2, width: w, height: h } }

/** Columns picked out of a grid (canvas2/columnPick.js: their squares) as single columns, for the clipboard. */
export const columnsAsObjects = (picks, objects) => picks.map((c, i) => {
  const g = objects.find(o => o.id === c.gridId)
  return { id: `${c.gridId}:column:${i}`, ...oneColumn(c.x + c.w / 2, c.y + c.h / 2, c.w, c.h, { fill: g?.fill, stroke: g?.stroke }), ...(g?.parentId ? { parentId: g.parentId } : {}) }
})

/** Where column `o` goes with the pointer at `world`: its centre on a gridline or another single column's line, or its face on
 *  a wall, each way within 12 screen px (a foot at most 4 — Alt held: none). → { x, y, snapped: { run, cross } } */
export function snapOneColumn(o, objects, world, gridSize = 40, zoom = 1, noSnap = false) {
  if (noSnap) return { x: world.x, y: world.y, snapped: { run: null, cross: null } }
  const R = Math.min(12 / (zoom || 1), 4 * gridSize), w = o.columnW || gridSize, h = o.columnH || gridSize
  const X = [], Y = []
  for (const g of objects) {
    if (g.type === 'column_grid' && g.id !== o.id && g.showGrid !== false) {
      const l = gridLines(g)
      X.push(...l.xs.map(at => ({ at, why: 'a gridline' }))); Y.push(...l.ys.map(at => ({ at, why: 'a gridline' })))
    } else if (/^fp_/.test(g.type || '')) {
      const P = innerOutline(g, gridSize), xs = P.map(p => p.x), ys = P.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
      if (world.x < x0 - R || world.x > x1 + R || world.y < y0 - R || world.y > y1 + R) continue
      for (const v of new Set(xs)) X.push({ at: v + (v <= (x0 + x1) / 2 ? w / 2 : -w / 2), why: 'a wall' })
      for (const v of new Set(ys)) Y.push({ at: v + (v <= (y0 + y1) / 2 ? h / 2 : -h / 2), why: 'a wall' })
    }
  }
  const pick = (list, v) => list.map(c => ({ ...c, d: Math.abs(c.at - v) })).filter(c => c.d <= R).sort((a, b) => a.d - b.d)[0] || null
  const px = pick(X, world.x), py = pick(Y, world.y)
  return { x: px ? px.at : world.x, y: py ? py.at : world.y, snapped: { run: px?.why || null, cross: py?.why || null } }
}
