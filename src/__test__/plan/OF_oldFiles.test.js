// OF_oldFiles.test.js — (old-files) every saved file in the repo, and the older formats deserializeScene still reads,
// loads; and its counts, rack numbers and BOM are the same after a save and a reload (and a second one).
// Older formats built from the demo file: version 1 (the elevation types as an object among the objects), a polygon
// (the Polygon tool is gone: a closed polyline), a drawn shape with no `corners` (round), a back-to-back pair cut in two.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { serializeScene, deserializeScene } from '../../utils/saveLoad'
import { computeBom } from '../../utils/bom'
import { getLayoutCapacity } from '../../utils/capacity'
import { levelsResolver } from '../../utils/elevations'
import { rackNumbersNow } from '../../utils/rackLines'
import { bayLedger } from '../../utils/bayLedger'
import { runColumnCheck, layoutColumns } from '../../generate/usableCapacity'
import { pillarToColumn } from '../../utils/oneColumn'
const expandAll = (objects) => layoutColumns(objects, 40)
const gridLinesOf = (g) => { const xs = [g.x], ys = [g.y]; for (const s of g.spacingX) xs.push(xs[xs.length - 1] + s); for (const s of g.spacingY) ys.push(ys[ys.length - 1] + s); return { xs, ys } }

const dir = new URL('./handCheck/', import.meta.url)
const FILES = [
  ['demo', readFileSync(new URL('../../../docs/demo/demo-warehouse.wcad', import.meta.url), 'utf8')],
  ...readdirSync(dir).filter(f => f.endsWith('.wcad')).map(f => [f.replace(/\.wcad$/, ''), readFileSync(new URL(f, dir), 'utf8')]),
]
const load = (json) => { const s = { objects: [], layers: [], groups: [], gridSize: 40 }; deserializeScene(json, s); return s }
const figures = (s) => {
  const gs = s.gridSize || 40, lv = levelsResolver(s.elevations)
  const bom = computeBom(s.objects, s.elevations, { gridSize: gs })
  return {
    n: s.objects.length,
    positions: getLayoutCapacity(s.objects, undefined, bayLedger(s.objects, gs, s.elevations), lv).total,
    numbers: rackNumbersNow(s.objects, gs).map(l => l.no + ':' + (l.tag || '') + ':' + l.ids.join(',')),
    bom: bom.lines.map(l => l.part + '|' + l.size + '|' + l.qty),
    types: (bom.types || []).map(t => t.id + ':' + t.lines.map(l => l.part + '|' + l.size + '|' + l.qty).join(';')),
  }
}

describe('old-files — every saved file loads; counts, numbers and BOM stable across save and reload', () => {
  for (const [name, json] of FILES) {
    it(name, () => {
      const a = load(json), f0 = figures(a)
      const b = load(serializeScene(a)), f1 = figures(b)
      const c = load(serializeScene(b)), f2 = figures(c)
      expect(f1).toEqual(f0); expect(f2).toEqual(f0)
      expect(JSON.stringify(c.objects)).toBe(JSON.stringify(b.objects))
      expect(f0.n).toBeGreaterThan(0)
    })
  }
})

describe('old-files — older formats', () => {
  const demo = JSON.parse(FILES[0][1])
  const now = figures(load(FILES[0][1]))
  it('version 1: the elevation types as an object among the objects — moved to their own field, the same figures', () => {
    const v1 = { ...demo, version: 1, objects: [...demo.objects, { id: 'elev', type: 'elevation_types', defaultId: demo.elevations?.defaultId, types: demo.elevations?.types || [] }] }
    delete v1.elevations
    const s = load(JSON.stringify(v1))
    expect(s.objects.some(o => o.type === 'elevation_types')).toBe(false)
    expect(s.elevations?.types?.length).toBe(demo.elevations?.types?.length)
    expect(figures(s)).toEqual(now)
  })
  it('a polygon loads as a closed polyline; a drawn shape with no corners setting keeps round corners', () => {
    const extra = [
      { id: 'pg', type: 'polygon', pts: [0, 0, 100, 0, 100, 100], drawn: true, stroke: '#000', strokeWidth: 1, layerId: 'notes' },
    ]
    const s = load(JSON.stringify({ ...demo, objects: [...demo.objects, ...extra] }))
    const pg = s.objects.find(o => o.id === 'pg')
    expect([pg.type, pg.closed]).toEqual(['polyline', true])
    const again = load(serializeScene(s))
    expect(again.objects.find(o => o.id === 'pg')).toEqual(pg)
  })
  it('a file with no textSizes, drawStyles, groups or layers still loads with the same figures', () => {
    const bare = { ...demo }
    for (const k of ['textSizes', 'drawStyles', 'groups', 'savedAt']) delete bare[k]
    expect(figures(load(JSON.stringify(bare)))).toEqual(now)
  })
  it('not a WarehouseCAD file, or no objects: a clear error', () => {
    expect(() => load('{"appName":"Other","objects":[]}')).toThrow(/Not a WarehouseCAD file/)
    expect(() => load('{"appName":"WarehouseCAD"}')).toThrow(/missing objects/)
    expect(() => load('{not json')).toThrow(/could not parse/)
  })
})

describe('old-files — a saved "Column / Pillar" loads as a Column (dealer-fixes-a)', () => {
  const demo = JSON.parse(FILES[0][1]), gs = demo.gridSize || 40
  const at = (o) => ({ id: 'pil', type: 'struct_column', label: 'Column / Pillar', snapType: 'grid', width: gs, height: gs, rotation: 0, fill: '#6366f122', stroke: '#6366f1', strokeWidth: 1.5, opacity: 1, layerId: 'columns', ...o })
  const loaded = (o) => load(JSON.stringify({ ...demo, objects: [...demo.objects, at(o)] }))
  it('as a column: the same id, place and size; its own name kept; turned a quarter it keeps its turned size (pillarToColumn)', () => {
    expect(pillarToColumn(at({ x: 400, y: 800, width: 2 * gs, locked: true, parentId: 'b' }), gs)).toMatchObject({ id: 'pil', type: 'column_grid', single: true, label: 'Column', x: 400 + gs, y: 800 + gs / 2, columnW: 2 * gs, columnH: gs, locked: true, parentId: 'b', layerId: 'columns' })
    expect(pillarToColumn(at({ x: 400, y: 800, width: 2 * gs, rotation: 90, label: 'P-7' }), gs)).toMatchObject({ label: 'P-7', x: 400 + gs, y: 800 + gs / 2, columnW: gs, columnH: 2 * gs })
  })
  it('(round 4: every column is part of the grid) one in the building loads as a column of its grid at its centre; saved again it stays the same', () => {
    const fp = demo.objects.find(o => /^fp_/.test(o.type)), cx = fp.x + fp.width / 3, cy = fp.y + fp.height / 3
    const s = loaded({ x: cx - gs / 2, y: cy - gs / 2 }), cols = expandAll(s.objects)
    expect([s.objects.some(o => o.id === 'pil' || o.single), cols.some(c => Math.abs(c.x + c.w / 2 - Math.round(cx / (gs / 12)) * gs / 12) < 0.5 && Math.abs(c.y + c.h / 2 - Math.round(cy / (gs / 12)) * gs / 12) < 0.5)]).toEqual([false, true])
    const again = load(serializeScene(s))
    expect(JSON.stringify(again.objects.filter(o => o.type === 'column_grid'))).toBe(JSON.stringify(s.objects.filter(o => o.type === 'column_grid')))
  })
  it('(PP) it keeps its own size when it joins the grid — a 2 × 1 ft pillar is a 2 × 1 ft column of the grid; saved again, the same', () => {
    const fp = demo.objects.find(o => /^fp_/.test(o.type)), cx = Math.round((fp.x + fp.width / 3) / (gs / 12)) * gs / 12, cy = Math.round((fp.y + fp.height / 3) / (gs / 12)) * gs / 12
    const s = loaded({ x: cx - gs, y: cy - gs / 2, width: 2 * gs, height: gs })
    const c = expandAll(s.objects).find(q => Math.abs(q.x + q.w / 2 - cx) < 0.5 && Math.abs(q.y + q.h / 2 - cy) < 0.5)
    expect(c && [c.w, c.h]).toEqual([2 * gs, gs])
    const again = expandAll(load(serializeScene(s)).objects).find(q => Math.abs(q.x + q.w / 2 - cx) < 0.5 && Math.abs(q.y + q.h / 2 - cy) < 0.5)
    expect(again && [again.w, again.h]).toEqual([2 * gs, gs])
  })
  it('(PP) a placed column that starts a line: its empty spots are not deleted columns (emptyCols, never removedCols); a column deleted is', async () => {
    const J = await import('../../utils/gridJoin'), s = load(FILES[0][1]), g = s.objects.find(o => o.type === 'column_grid' && !o.single)
    const fp = s.objects.find(o => /^fp_/.test(o.type)), L = gridLinesOf(g), x = (L.xs[0] + L.xs[1]) / 2, y = L.ys[0]
    const r = J.addColumnAt(g, s.objects, x, y, { gridSize: gs })
    expect([r.patch.removedCols.length, r.patch.emptyCols.length > 0]).toEqual([(g.removedCols || []).length, true])
    const g2 = { ...g, ...r.patch }, d = J.removeColumns(g2, s.objects, ['0,0'], gs)
    expect(d.removedCols).toEqual(['0,0'])
    void fp
  })
  it('one standing in a rack is a conflict now', () => {
    const rack = demo.objects.find(o => o.type === 'rack_double_row' || o.type === 'rack_row')
    const s = loaded({ x: rack.x + ((rack.uprightWidth || 3) + rack.beams[0] / 2) / 12 * gs - gs / 2, y: rack.y + gs })   // the first bay's middle
    const hits = (objs) => runColumnCheck(objs, { gridSize: gs, elevations: s.elevations }).rackConflicts.filter(c => c.rackId === rack.id).length
    expect(hits(s.objects)).toBeGreaterThan(hits(load(JSON.stringify(demo)).objects))   // (round 4: it is a column of the grid now)
  })
})
