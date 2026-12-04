// DF_dealerFixesA.test.js — (dealer-fixes-a, docs/reports/dealer-fixes-a.md) what a dealer hit on selective racking:
//   1  a Row group's Bays sets exactly that many bays in every row of it
//   2  a building copied with what is in it; a building dragged beside another snaps to its walls
//   3  one column deleted, and it stays deleted when the gridlines are edited
//   4  each building's own pallet positions (the card, the BOM, the PDF)
//   5  an aisle label stays in its aisle at any text size; every row number stays
// The same by real clicks: REG-df-* (REG_handCheck.test.js).
import { describe, it, expect } from 'vitest'
import { fixture, FIXTURES } from './handCheck/browser'
import { planGroupBays, rowBays } from '../../utils/groupBays'
import { classifyEdit, rowsOf, geom } from '../../utils/rowGroup'
import { planPaste } from '../../utils/pasteAt'
import { computeSmartGuides } from '../../canvas2/smartGuides'
import { fpWallHitTest, heldBuilding, aisleLabelLayout } from '../../canvas2/hitTest'
import { expandColumnGrid } from '../../generate/columnCheck'
import { rowValues, planBeams } from '../../utils/rowFields'
import { oneColumn, snapOneColumn } from '../../utils/oneColumn'
import { isPickable } from '../../utils/layers'
import { dragChain, chainEdit, setWallLines, respaceAxis, growGrid, gridBuilding } from '../../utils/columnGrid'
import { trimColumnGrid } from '../../utils/buildingResize'
import { buildingsOf, buildingPositions, buildingsLine, buildingNames, copyName, nextSelectAll } from '../../utils/buildings'
import { computeBom, bomGroups, bomCsv } from '../../utils/bom'
import { bomXlsxSheet } from '../../export/bomXlsx'
import { buildBomSheets } from '../../export/bomSheet'
import { getLayoutCapacity } from '../../utils/capacity'
import { levelsResolver } from '../../utils/elevations'
import { areaEdits } from '../../generate/rackingArea'
import { regenBuilding } from '../../generate/regenerate'
import { aisleLabelOps } from '../../render/labelOps'
import { rowLabelPlaces } from '../../canvas2/rowLabelPlace'
import { numberLines } from '../../utils/rackLines'
import { textLz } from '../../utils/textSizes'
import { rackFootprint } from '../../generate/rackFootprint'

globalThis.document = globalThis.document || { getElementById: () => null }
const GS = 40
const load = (n) => { const j = JSON.parse(fixture(n)); return { objects: j.objects, T: j.elevations || null } }
const isFp = (o) => /^fp_/.test(o.type || '')
/** The layout with its building copied beside it, `gap` px past its right wall. */
function twice(objects, gap = 400) {
  const fp = objects.find(isFp), clip = objects.filter(o => o.id === fp.id || o.parentId === fp.id)
  let k = 0
  const c = { x: fp.x + fp.width / 2, y: fp.y + fp.height / 2 }
  // the clipboard's centre is its box's: placed from there, then read back
  const r = planPaste({ objects, groups: [], clipboard: clip, zoom: 1 }, 'inPlace', null, () => 'new' + k++)
  const ids = new Set(r.selectedIds), d = fp.width + gap
  const was = r.objects.filter(o => ids.has(o.id))
  return { c, fp, ids, was, objects: r.objects.map(o => (ids.has(o.id) ? { ...o, ...(Number.isFinite(o.x) ? { x: o.x + d } : {}), ...(o.fpVerts ? { fpVerts: o.fpVerts.map(v => ({ ...v, x: v.x + d })) } : {}) } : o)) }
}

describe.each(FIXTURES)('(dealer-fixes-a 1) Bays on a Row group — %s', (name) => {
  const { objects, T } = load(name)
  const rows = [...rowsOf(objects, GS).values()].filter(r => r.ids.length === 1 && objects.find(o => o.id === r.ids[0]).beams.length > 3).slice(0, 3)
  const src = objects.find(o => o.id === rows[0].ids[0])
  it('3 rows set to 1 bay: each has exactly 1, the same end kept; every other row untouched; the positions drop with them', () => {
    const out = planGroupBays(objects, rows, src, 1, 96, GS)
    for (const r of rows) {
      expect(rowBays(out, r.ids, GS)).toBe(1)
      const a = geom(objects.find(o => o.id === r.ids[0])), b = geom(out.find(o => o.id === r.ids[0]))
      const keepLo = ![180, 270].includes(((src.rotation || 0) % 360 + 360) % 360)
      expect(keepLo ? b.r0 : b.r1).toBeCloseTo(keepLo ? a.r0 : a.r1, 6)
      expect([b.s0, b.s1].map(v => Math.round(v))).toEqual([a.s0, a.s1].map(v => Math.round(v)))
    }
    const mine = new Set(rows.flatMap(r => r.ids))
    expect(out.filter(o => !mine.has(o.id))).toEqual(objects.filter(o => !mine.has(o.id)))
    const cap = (os) => getLayoutCapacity(os, undefined, undefined, levelsResolver(T)).total
    expect(cap(out)).toBeLessThan(cap(objects))
  })
  it('rows of different lengths all come to the typed number, longer and shorter', () => {
    const one = planGroupBays(objects, rows.slice(0, 1), src, 2, 96, GS), out = planGroupBays(one, rows, src, 3, 96, GS)
    expect(rows.map(r => rowBays(out, r.ids, GS))).toEqual([3, 3, 3])
    expect(planGroupBays(out, rows, src, 3, 96, GS)).toBe(out)
  })
})
it('(dealer-fixes-a 1) the first edit after Generate: every rack\'s level count catching up with its elevation is not an edit of its row', () => {
  const { objects } = load('older-vertical')
  const T = { version: 1, defaultId: 'a', types: [{ id: 'a', name: 'A', levels: Array.from({ length: 6 }, () => ({ beamIn: 60 })) }] }
  const keys = [...rowsOf(objects, GS).values()].slice(2, 5).map(r => r.key), id = rowsOf(objects, GS).get(keys[0]).ids[0]
  const before = objects.map(o => (Array.isArray(o.beams) ? { ...o, levels: 4 } : o))
  const after = before.map(o => (Array.isArray(o.beams) ? { ...o, levels: 6, ...(o.id === id ? { depthIn: (o.depthIn ?? 42) + 2 } : {}) } : o))
  expect(classifyEdit(before, after, keys, GS, T).kind).toBe('multi')                       // the bug: "changed in different ways"
  expect(classifyEdit(before.map(o => (Array.isArray(o.beams) ? { ...o, levels: 6 } : o)), after, keys, GS, T).kind).toBe('depth')
})

describe('(dealer-fixes-a 2) a second building', () => {
  it.each(FIXTURES)('copied with what is in it: its aisles between its own racks, its rows still rows, nothing read as edited by hand — %s', (name) => {
    const { objects } = load(name), t = twice(objects)
    const copy = t.objects.filter(o => t.ids.has(o.id)), ids = new Set(copy.map(o => o.id))
    const aisles = copy.filter(o => o.type === 'aisle')
    expect(aisles.length).toBe(objects.filter(o => o.type === 'aisle').length)
    expect(aisles.every(a => ids.has(a.row1Id) && ids.has(a.row2Id))).toBe(true)
    expect(numberLines(t.objects, GS).length).toBe(2 * numberLines(objects, GS).length)
    for (const a of t.was.filter(o => o.type === 'racking_area')) expect(areaEdits(t.was, a).count).toBe(0)
  })
  const A = { id: 'A', type: 'fp_rect', x: 0, y: 0, width: 4000, height: 3000, fpVerts: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }], wallThicknessFt: 0.25 }
  const B = { ...A, id: 'B', x: 5000, fpVerts: A.fpVerts.map(v => ({ ...v, x: v.x + 5000 })) }
  const st = (selectedIds, objects = [A, B]) => ({ objects, selectedIds, layers: [], zoom: 0.1, gridSize: GS })
  it('the selected building is held by its floor; not selected, locked, or alone on the plan: the floor is as before', () => {
    expect(heldBuilding(st(['B']), 7000, 1500)?.id).toBe('B')
    expect(heldBuilding(st(['B']), 2000, 1500)).toBe(null)
    expect(heldBuilding(st([]), 7000, 1500)).toBe(null)
    expect(heldBuilding(st(['B'], [A, { ...B, locked: true }]), 7000, 1500)).toBe(null)
    expect(heldBuilding(st(['A'], [A]), 2000, 1500)).toBe(null)
  })
  it('dragged near the other building its wall lands on the other\'s wall, and its top in line', () => {
    const g = computeSmartGuides(['B'], [A, B], GS, 0.1, -960, 60)
    expect([g.snapDx, g.snapDy]).toEqual([-1000, 0])
    const far = computeSmartGuides(['B'], [A, B], GS, 0.1, 900, 700)
    expect([far.snapDx, far.snapDy]).toEqual([null, null])
  })
  it('two walls side by side: the selected building\'s is taken, else the nearest', () => {
    const C = { ...B, x: 4000, fpVerts: A.fpVerts.map(v => ({ ...v, x: v.x + 4000 })) }
    expect(fpWallHitTest([A, C], [], 4000, 1500, 0.1, GS, null, ['A']).objId).toBe('A')
    expect(fpWallHitTest([A, C], [], 4000, 1500, 0.1, GS, null, ['B']).objId).toBe('B')
  })
  it('Regenerate works on the selected building of several', () => {
    const G = { ...A, generated: true }
    expect([regenBuilding([G, B], ['B']).id, regenBuilding([G, B], []).id, regenBuilding([G], ['B']).id]).toEqual(['B', 'A', 'A'])
  })
})

describe('(dealer-fixes-a 3) a deleted column', () => {
  const fp = { id: 'A', type: 'fp_rect', x: 0, y: 0, width: 8000, height: 6000, fpVerts: [{ x: 0, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 6000 }, { x: 0, y: 6000 }], wallThicknessFt: 0.25 }
  const g = { id: 'g', type: 'column_grid', parentId: 'A', x: 2000, y: 2000, spacingX: [2000, 2000], spacingY: [2000], columnW: 40, columnH: 40, removedCols: ['1,0'] }
  const at = (cg, w = [fp]) => expandColumnGrid(cg, GS, [...w, cg]).map(c => [c.x + 20, c.y + 20].join()).sort()
  it('only it is gone; its gridlines and every other column stay', () => {
    expect(at(g)).toEqual(['2000,2000', '2000,4000', '4000,4000', '6000,2000', '6000,4000'])
    expect(expandColumnGrid({ ...g, removedCols: undefined }, GS, [fp]).length).toBe(6)
  })
  it('stays deleted when the gridlines are edited: a bay typed, the wall lines added and taken away, a spacing typed, the building grown and cut back', () => {
    const has = (cg) => { const all = expandColumnGrid({ ...cg, removedCols: [] }, GS, [fp], true), now = expandColumnGrid(cg, GS, [fp], true); return all.length - now.length }
    const typed = { ...g, ...chainEdit(g, gridBuilding([fp, g], g), 'x', 2000, 4000, 2400, GS).patch }
    expect([has(typed), at(typed).includes('4400,2000')]).toEqual([1, false])
    const on = { ...g, ...setWallLines(g, fp, true, GS) }
    expect([on.removedCols, has(on), at(on).includes('4000,2000')]).toEqual([['2,1'], 1, false])
    const off = { ...on, ...setWallLines(on, fp, false, GS) }
    expect([off.removedCols, has(off)]).toEqual([['1,0'], 1])
    expect(has({ ...g, ...respaceAxis(g, fp, 'x', 1800, false, GS) })).toBe(1)
    const wider = { ...fp, x: -2000, width: 10000, fpVerts: fp.fpVerts.map(v => ({ ...v, x: v.x ? v.x : -2000 })) }
    const grown = { ...g, ...growGrid(g, fp, wider, GS) }
    expect([grown.removedCols, at(grown, [wider]).includes('4000,2000')]).toEqual([['3,0'], false])
    const P = (x0) => [{ x: x0, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 6000 }, { x: x0, y: 6000 }]
    const cut = trimColumnGrid(g, P(0), P(3000), GS).grid
    expect([cut.spacingX.length, cut.removedCols]).toEqual([1, ['0,0']])
  })
})

describe('(dealer-fixes-a 4) pallet positions per building', () => {
  it.each(FIXTURES)('each building has its own count and they add up to the layout\'s; one building: nothing new — %s', (name) => {
    const { objects, T } = load(name), t = twice(objects)
    const total = (os) => getLayoutCapacity(os, undefined, undefined, levelsResolver(T)).total
    expect([buildingsOf(objects), buildingPositions(objects, T), computeBom(objects, T, { gridSize: GS }).buildingPositions]).toEqual([[], [], []])
    const list = buildingPositions(t.objects, T)
    expect(list.map(b => b.positions)).toEqual([total(objects), total(objects)])
    expect(total(t.objects)).toBe(2 * total(objects))
    const dir = name.endsWith('vertical') ? 'vertical' : 'horizontal'
    expect(list[0].title).toBe(`Building 1 · ${dir}`)
  })
  it('the BOM, its CSV and xlsx and the PDF sheet say the same; each building\'s parts are half the total', () => {
    const { objects, T } = load('older-horizontal'), t = twice(objects)
    const bom = computeBom(t.objects, T, { gridSize: GS }), line = buildingsLine(bom.buildingPositions)
    expect(line).toMatch(/^Building 1 · horizontal ([0-9,]+) · Building 2 · horizontal \1 · Total [0-9,]+$/)
    const g = bomGroups(bom), beams = (x) => x.lines.filter(l => l.part === 'Beam').reduce((s, l) => s + l.qty, 0)
    expect(g.map(x => x.name)).toEqual(['Building 1 · horizontal', 'Building 2 · horizontal', 'Total'])
    expect([beams(g[0]), beams(g[1])]).toEqual([beams(g[2]) / 2, beams(g[2]) / 2])
    expect(bomCsv(bom)).toContain('# Pallet positions: ' + line)
    expect(bomXlsxSheet(bom).rows.some(r => r[0] === 'Building 2 · horizontal' && r[1] === bom.buildingPositions[1].positions)).toBe(true)
    expect(buildBomSheets(bom)[0].svg).toContain('Pallet positions: ' + line)
    expect(buildBomSheets(computeBom(objects, T, { gridSize: GS }))[0].svg).not.toContain('Pallet positions')
  })
})

describe('(dealer-fixes-a 5) labels at a bigger size', () => {
  it.each(FIXTURES.flatMap(n => [18, 24, 36, 48, 72].map(s => [n, s])))('every aisle label is centred in its aisle, inside the building — %s at %s in', (name, size) => {
    const { objects } = load(name), fp = objects.find(isFp), lz = textLz('aisle', GS, null, { aisle: size })
    const aisles = objects.filter(o => o.type === 'aisle')
    expect(aisles.length).toBeGreaterThan(3)
    for (const a of aisles) {
      const L = aisleLabelLayout(a, objects, GS, { lz })
      if (!L || L.gapHi - L.gapLo < 4 * GS) continue                                        // racks a few inches apart: no room at any size
      const r = aisleLabelOps(L, lz).find(o => o.op === 'rect'), mid = L.isHoriz ? r.y + r.h / 2 : r.x + r.w / 2
      expect(mid).toBeCloseTo((L.gapLo + L.gapHi) / 2, 4)
      const run = L.isHoriz ? r.x + r.w / 2 : r.y + r.h / 2
      expect(run >= L.runLo && run <= L.runLo + L.runLen).toBe(true)
      expect([r.x >= fp.x, r.y >= fp.y, r.x + r.w <= fp.x + fp.width, r.y + r.h <= fp.y + fp.height]).toEqual([true, true, true, true])
      if (size <= 72 && L.gapHi - L.gapLo > 10 * GS) expect((L.isHoriz ? r.h : r.w) <= L.gapHi - L.gapLo + 1e-6).toBe(true)   // never over a rack
    }
  })
  it.each(FIXTURES)('every row number is there at 18 and at 48 in, none over another — %s', (name) => {
    const { objects } = load(name), lines = numberLines(objects, GS)
    const n = (inches) => rowLabelPlaces(lines, (inches / 12) * GS)
    for (const list of [n(18), n(48)]) {
      expect(list.flatMap(p => p.nos).sort((a, b) => a - b)).toEqual(lines.map(l => l.no).sort((a, b) => a - b))
      for (const p of list) for (const q of list) if (p !== q) expect(p.x < q.x + q.w - 1e-6 && q.x < p.x + p.w - 1e-6 && p.y < q.y + q.h - 1e-6 && q.y < p.y + p.h - 1e-6).toBe(false)
    }
  })
  void rackFootprint
})

/* ── round 2 (PP's second list; the clicks: REG-df2-*) ── */
describe('(dealer-fixes-a, round 2)', () => {
  const fp = { id: 'A', type: 'fp_rect', x: 0, y: 0, width: 8000, height: 6000, fpVerts: [{ x: 0, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 6000 }, { x: 0, y: 6000 }], wallThicknessFt: 0.25 }
  const g = { id: 'g', type: 'column_grid', parentId: 'A', x: 1000, y: 1000, spacingX: [2000, 2000, 2000], spacingY: [2000], columnW: 40, columnH: 40 }
  const xs = (p) => { const c = { ...g, ...p }, v = [c.x]; for (const s of c.spacingX) v.push(v[v.length - 1] + s); return v }
  it('item 1: the rows\' shared values, null where they differ; Beam length on rows of one and several pieces', () => {
    const { objects, T } = load('older-horizontal'), ids = objects.filter(o => o.type === 'rack_double_row').slice(0, 3).map(o => o.id)
    const v = rowValues(objects, T, ids, GS)
    expect([v.beamIn, v.depthIn, v.rows.length]).toEqual([96, objects.find(o => o.id === ids[0]).depthIn ?? 42, 3])
    const out = planBeams(objects, v.rows, 120, GS)
    for (const id of ids) { const a = geom(objects.find(o => o.id === id)), b = geom(out.find(o => o.id === id)); expect([b.beams.every(x => x === 120), b.beams.length, Math.round(b.r0)]).toEqual([true, a.beams.length, Math.round(a.r0)]) }
    const mixed = planBeams(objects, v.rows.slice(0, 1), 120, GS)
    expect(rowValues(mixed, T, ids, GS).beamIn).toBe(null)
  })
  it('item 4: This line — only that line moves, dragged or typed; All after — every line past it too', () => {
    expect(xs(dragChain(g, fp, 'x', 1, 3400, GS, 'line'))).toEqual([1000, 3400, 5000, 7000])
    expect(xs(dragChain(g, fp, 'x', 1, 3400, GS, 'after'))).toEqual([1000, 3400, 5400, 7400])
    expect(xs(dragChain(g, fp, 'x', 1, 9000, GS, 'line'))).toEqual([1000, 4960, 5000, 7000])     // stopped a column short of the next
    expect(xs(chainEdit(g, fp, 'x', 1000, 3000, 2400, GS, 'line').patch)).toEqual([1000, 3400, 5000, 7000])
    expect(xs(chainEdit(g, fp, 'x', 7000, 8000, 600, GS, 'line').patch)).toEqual([1000, 3000, 5000, 7400])   // the last bay: the line at its near end
    expect(chainEdit(g, fp, 'x', 1000, 3000, 4200, GS, 'line').error).toBeTruthy()
  })
  it('item 4: a single column is a column like any other to the checks; it is not touched by the building\'s resize, and snaps to gridlines and walls', () => {
    const c = { id: 'c', ...oneColumn(2500, 2500, 40, 40), parentId: 'A' }
    expect(expandColumnGrid(c, GS, [fp, g, c])).toEqual([{ x: 2480, y: 2480, w: 40, h: 40 }])
    expect(snapOneColumn(c, [fp, g], { x: 3030, y: 2200 }, GS, 0.1)).toMatchObject({ x: 3000, y: 2200 })
    expect(snapOneColumn(c, [fp, g], { x: 3030, y: 2200 }, GS, 0.1, true)).toMatchObject({ x: 3030, y: 2200 })
    expect(snapOneColumn(c, [fp], { x: 60, y: 2200 }, GS, 0.1).x).toBeCloseTo(0.25 * GS + 20, 6)   // its face on the wall's inner face
    expect(isPickable([{ id: 'columns', visible: true, locked: true }], { ...c, layerId: 'columns' })).toBe(true)
    expect(isPickable([{ id: 'columns', visible: true, locked: true, lockedByHand: true }], { ...c, layerId: 'columns' })).toBe(false)
  })
  it('items 5, 6: Ctrl+A in one building, then the layout; names', () => {
    const { objects } = load('older-horizontal'), t = twice(objects), st = (selectedIds) => ({ objects: t.objects, layers: [], selectedIds })
    const b = t.objects.filter(isFp)[1], rack = t.objects.find(o => o.parentId === b.id && /^rack_/.test(o.type))
    const one = nextSelectAll(st([rack.id]))
    expect([one.name, one.ids.includes(b.id), one.ids.every(id => t.ids.has(id))]).toEqual(['Building 2', true, true])
    expect(nextSelectAll(st(one.ids)).name).toBe(null)
    expect(nextSelectAll(st(one.ids)).ids.length).toBeGreaterThan(one.ids.length)
    expect([nextSelectAll(st([])).name, nextSelectAll({ objects, layers: [], selectedIds: [objects.find(o => /^rack_/.test(o.type)).id] }).name]).toEqual([null, null])
    const F = (id, label) => ({ id, type: 'fp_rect', label })
    expect([...buildingNames([F('a', ''), F('b', 'Building 1'), F('c', 'Dock')]).values()]).toEqual(['Building 2', 'Building 1', 'Dock'])
    expect([copyName([F('a', '')], F('a', '')), copyName([F('a', ''), F('c', 'Dock')], F('c', 'Dock')), copyName([F('c', 'Dock'), F('d', 'Dock (copy)')], F('d', 'Dock (copy)'))]).toEqual(['Building 2', 'Dock (copy)', 'Dock (copy 2)'])
  })
})
