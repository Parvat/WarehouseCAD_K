// ST_setups.test.js — (bom-setups, Part C) DEALER SETUPS FOR THE BOM (racks/setups.js, racks/setupStore.js):
//   every per type and height band; Per position and Lump sum; Standard == today's BOM for push-back, cantilever and
//   shelving (and the drafts for drive-in, drive-through, pallet flow, carton flow); the worked cantilever example; save and
//   reload keep setups; a file opened in a fresh browser brings its setups; the name-clash rule; a setup in use can't be
//   deleted; exports (CSV, xlsx, PDF) carry setups and prices.
import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { laneNew, laneChange } from '../../racks/laneEngine'
import { cantNew, cantChange } from '../../racks/cantilever'
import { shelfNew, backToBackChange } from '../../racks/shelving'
import { cartonNew } from '../../racks/cartonFlow'
import { laneParts } from '../../racks/laneBom'
import { laneLevels } from '../../utils/capacity'
import { levelsResolver } from '../../utils/elevations'
import { STANDARD, SETUP_TYPES, COUNTS, setupLines, rackGeometry, bandNum, setupBom, money, sameBody } from '../../racks/setups'
import { useSetups, saveSetup, deleteSetup, importSetups, setupFor, setDefault, setupsForFile, loadFileSetups, exportSetupsJson, importSetupsJson, racksUsing, LS_KEY } from '../../racks/setupStore'
import { computeBom, bomCsv } from '../../utils/bom'
import { bomXlsxSheet } from '../../export/bomXlsx'
import { buildBomSheets } from '../../export/bomSheet'
import { serializeScene, deserializeScene } from '../../utils/saveLoad'

// node has no browser storage: a plain one (the store reads and writes it at call time)
if (typeof globalThis.localStorage === 'undefined') {
  const m = new Map()
  globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}
const GS = 40, ft = (v) => v * GS
const dir = new URL('./handCheck/', import.meta.url)
const FILES = [
  ['demo', readFileSync(new URL('../../../docs/demo/demo-warehouse.wcad', import.meta.url), 'utf8')],
  ...readdirSync(dir).filter(f => f.endsWith('.wcad')).map(f => [f.replace(/\.wcad$/, ''), readFileSync(new URL(f, dir), 'utf8')]),
]
const lane = (type, over = {}) => ({ id: 'L' + type, type, x: 0, y: 0, rotation: 0, ...laneNew(type, GS), ...over })
const cant = (over = {}) => ({ id: 'C1', type: 'rack_cantilever', x: 0, y: 0, rotation: 0, ...cantNew(GS), ...over })
const shelf = (over = {}) => ({ id: 'S1', type: 'rack_shelving', x: 0, y: 0, rotation: 0, ...shelfNew(GS), ...over })
const triples = (rows) => rows.filter(p => p.qty > 0).map(p => [p.part, p.size, p.qty])
/** Today's BOM rows of one rack, merged by part and size as the section merges them. */
const merged = (rows) => { const m = new Map(); for (const [p, s, q] of rows) m.set(p + '|' + s, (m.get(p + '|' + s) || 0) + q); return [...m].map(([k, q]) => [...k.split('|'), q]) }

const fresh = () => { try { localStorage.removeItem(LS_KEY) } catch { /* none */ } useSetups.setState({ mine: [], defaults: {}, layout: {} }) }
beforeEach(fresh)

describe('Standard setups give exactly today\'s BOM', () => {
  it('every setup-type rack in the demo file and every fixture: Standard lines == the formulas (laneParts)', () => {
    let n = 0
    for (const [name, json] of FILES) {
      const d = JSON.parse(json), lv = levelsResolver(d.elevations)
      for (const o of d.objects.filter(x => SETUP_TYPES.includes(x.type) && x.type !== 'rack_mezzanine' && x.width > 0 && x.height > 0)) {
        const levels = laneLevels(o, lv)
        const today = laneParts(o, levels, d.gridSize || GS)
        expect([name, o.id, merged(triples(setupLines(STANDARD[o.type], o, { gridSize: d.gridSize || GS, levels })))]).toEqual([name, o.id, merged(triples(today))])
        n++
      }
    }
    expect(n).toBeGreaterThan(10)
  })
  it('assorted racks: push-back 2–6 deep at max 2, 3 and 6, Front and Rear, spacers per joint; cantilever single and double, inclined, typed base; shelving back-to-back', () => {
    const racks = []
    for (const deep of [2, 3, 4, 5, 6]) for (const maxPerFrame of [2, 3, 6]) for (const longerAt of ['front', 'rear']) {
      const o = lane('rack_pushback'); racks.push({ ...o, ...laneChange(o, { deep, maxPerFrame, longerAt, spacersPerJoint: deep % 3 + 1 }, GS) })
    }
    for (const t of ['rack_drive_in', 'rack_drive_through', 'rack_pallet_flow']) for (const deep of [1, 3, 6]) { const o = lane(t); racks.push({ ...o, ...laneChange(o, { deep, lanes: 5, floorGuides: deep !== 3 }, GS) }) }
    for (const p of [{}, { doubleSided: true }, { armType: 'inclined', columns: 6 }, { baseIn: 70, columnHeightIn: 200 }]) { const o = cant(); racks.push({ ...o, ...cantChange(o, p, GS) }) }
    { const o = shelf(); racks.push(o, { ...o, ...backToBackChange(o, true, GS), shelves: 7, heightIn: 96 }) }
    { racks.push({ id: 'K', type: 'rack_carton_flow', x: 0, y: 0, ...cartonNew(GS) }) }
    for (const o of racks) for (const levels of [1, 3, 5]) {
      expect([o.type, merged(triples(setupLines(STANDARD[o.type], o, { gridSize: GS, levels })))]).toEqual([o.type, merged(triples(laneParts(o, levels, GS)))])
    }
  })
  it('the BOM sections of the lane-push fixture: the same lines, counts and racks as before, named "Push-back · Standard"', () => {
    const d = JSON.parse(FILES.find(f => f[0] === 'lane-push')[1]), b = computeBom(d.objects, d.elevations, { gridSize: GS })
    const pb = b.types.find(t => t.type === 'rack_pushback')
    expect(pb.name).toBe('Push-back · Standard')
    const order = ['Upright frame', 'Row spacer', 'Beam', 'Rail set', 'Cart', 'Entry guide', 'Anchor']
    const parts = [...new Set(pb.lines.map(l => l.part))]
    expect(parts).toEqual(order.filter(p => parts.includes(p)))
    // the section's totals: each rack's formulas summed
    const lv = levelsResolver(d.elevations), sum = new Map()
    for (const o of d.objects.filter(x => x.type === 'rack_pushback')) for (const p of laneParts(o, laneLevels(o, lv), GS)) if (p.qty > 0) sum.set(p.part + '|' + p.size, (sum.get(p.part + '|' + p.size) || 0) + p.qty)
    expect(Object.fromEntries(pb.lines.map(l => [l.part + '|' + l.size, l.qty]))).toEqual(Object.fromEntries(sum))
  })
  it('mezzanine on Standard: no lines — under "not in this BOM"', () => {
    const d = JSON.parse(FILES.find(f => f[0] === 'mezzanine')[1]), b = computeBom(d.objects, d.elevations, { gridSize: GS })
    expect(b.types.some(t => t.type === 'rack_mezzanine')).toBe(false)
    expect(b.flags.find(f => f.key === 'other').ids).toContain('mezz-1')
  })
  it('drive-in, drive-through, pallet flow and carton flow now have their Standard (draft) sections', () => {
    const names = new Set()
    for (const n of ['lane-drive', 'lane-flow', 'carton-flow']) { const d = JSON.parse(FILES.find(f => f[0] === n)[1]); for (const t of computeBom(d.objects, d.elevations, { gridSize: GS }).types) names.add(t.name) }
    for (const n of ['Drive-in · Standard', 'Drive-through · Standard', 'Pallet flow · Standard', 'Carton flow · Standard']) expect(names.has(n)).toBe(true)
  })
})

describe('the worked example (cantilever 4 columns, 3 bays, 3 levels, 12 ft columns)', () => {
  const dealer = {
    id: 'dealer', name: 'Dealer A', type: 'rack_cantilever', quote: 'itemized', lines: [
      { part: 'Column', size: 'height', num: 1, per: 'column', bands: [], price: 310 },
      { part: 'Arm', size: 'lengthType', num: 1, per: 'arm', bands: [], price: 64 },
      { part: 'Base', size: 'baseLength', num: 1, per: 'column', bands: [], price: 180 },
      { part: 'X-brace', size: 'spacing', num: 2, per: 'bay', bands: [{ overIn: 144, num: 3 }], price: 42 },
      { part: 'Straight brace', size: 'spacing', num: 1, per: 'bay', bands: [], price: 28 },
      { part: 'Anchor', size: 'none', num: 6, per: 'base', bands: [], price: 3.5 },
    ],
  }
  const C = cant({ columnHeightIn: 144 })
  it('Column 4, Arm 12, Base 4, X-brace 6, Straight brace 3, Anchor 24 — total $3,148.00', () => {
    const rows = setupLines(dealer, C, { gridSize: GS })
    expect(rows.map(r => [r.part, r.qty])).toEqual([['Column', 4], ['Arm', 12], ['Base', 4], ['X-brace', 6], ['Straight brace', 3], ['Anchor', 24]])
    const b = setupBom([C], { setupOf: () => dealer, gridSize: GS })
    expect(money(b.total)).toBe('$3,148.00')
    expect(b.sections[0].total).toBe(3148)
  })
  it('at 16 ft columns X-brace becomes 9 (over 12 ft: 3 per bay); exactly 12 ft is not over', () => {
    expect(setupLines(dealer, { ...C, columnHeightIn: 192 }, { gridSize: GS }).find(r => r.part === 'X-brace').qty).toBe(9)
    expect(bandNum(dealer.lines[3], 144)).toBe(2)
  })
})

describe('every per type, height bands, quote styles', () => {
  it('each type lists only its counts, each count is a number for its rack, and a line with it counts num × it', () => {
    const racks = { rack_drive_in: lane('rack_drive_in'), rack_drive_through: lane('rack_drive_through'), rack_pushback: lane('rack_pushback', { palletDeep: 5, height: ft(22.5) }), rack_pallet_flow: lane('rack_pallet_flow'), rack_carton_flow: { id: 'K', type: 'rack_carton_flow', x: 0, y: 0, ...cartonNew(GS) }, rack_cantilever: cant(), rack_shelving: shelf(), rack_mezzanine: { id: 'M', type: 'rack_mezzanine', x: 0, y: 0, width: ft(30), height: ft(20) } }
    for (const t of SETUP_TYPES) {
      const g = rackGeometry(racks[t], { gridSize: GS })
      for (const per of COUNTS[t]) {
        expect([t, per, Number.isFinite(g.counts[per])]).toEqual([t, per, true])
        const s = { id: 'x', name: 'x', type: t, quote: 'itemized', lines: [{ part: 'P', size: 'none', num: 3, per, bands: [] }] }
        expect([t, per, setupLines(s, racks[t], { gridSize: GS })[0].qty]).toEqual([t, per, Math.round(3 * g.counts[per] * 100) / 100])
      }
    }
    // a few by hand: a drive-in 4 lanes × 5 deep × 4 levels; a mezzanine 30 × 20 ft
    const di = rackGeometry(racks.rack_drive_in, { gridSize: GS, levels: 4 }).counts
    expect([di.rack, di.lane, di.level, di.laneLevel, di.post, di.postLine, di.position]).toEqual([1, 4, 4, 16, 30, 5, 80])
    const mz = rackGeometry(racks.rack_mezzanine, { gridSize: GS }).counts
    expect([mz.sqft, mz.stair, mz.gate, mz.column]).toEqual([600, 1, 1, 6])
    expect(mz.openEdgeFt).toBeCloseTo(100 - 4 - 5, 5)   // the perimeter less one stair (4 ft) and one gate (5 ft)
  })
  it('a fixed total counts once per BOM section, not per rack', () => {
    const s = { id: 'f', name: 'F', type: 'rack_cantilever', quote: 'itemized', lines: [{ part: 'Drawings', size: 'none', num: 2, per: 'fixed', bands: [] }, { part: 'Column', size: 'height', num: 1, per: 'column', bands: [] }] }
    const b = setupBom([cant({ id: 'a' }), cant({ id: 'b' })], { setupOf: () => s, gridSize: GS })
    expect(b.sections[0].lines.map(l => [l.part, l.qty])).toEqual([['Drawings', 2], ['Column', 8]])
  })
  it('height bands: the highest band the rack is over wins', () => {
    const line = { num: 1, bands: [{ overIn: 120, num: 2 }, { overIn: 192, num: 4 }, { overIn: 144, num: 3 }] }
    expect([96, 120, 121, 150, 192, 200].map(h => bandNum(line, h))).toEqual([1, 1, 2, 3, 3, 4])
  })
  it('Per position: one line, N positions × the price; Lump sum: one line, 1 × the price ONCE per setup per layout (pb-round 3, PP — was per rack); part lines ignored', () => {
    const di = lane('rack_drive_in')
    const pp = { id: 'p', name: 'Per pos', type: 'rack_drive_in', quote: 'position', price: 85, lines: STANDARD.rack_drive_in.lines }
    expect(setupLines(pp, di, { gridSize: GS, levels: 4 })).toEqual([{ part: 'Drive-in system', size: 'pallet positions', qty: 80, price: 85, fixed: false }])
    const ls = { ...pp, quote: 'lump', price: 12000 }
    expect(setupLines(ls, di, { gridSize: GS })).toEqual([{ part: 'Drive-in system', size: '', qty: 1, price: 12000, fixed: true }])
    const b = setupBom([di, { ...di, id: 'd2' }], { setupOf: () => ls, gridSize: GS, levelsOf: () => 4 })
    expect([b.sections[0].lines[0].qty, b.total]).toEqual([1, 12000])   // (pb-round 3) two racks on it: still once
  })
  it('a custom size, None, and a 0 quantity hidden in the BOM', () => {
    const s = { id: 'c', name: 'C', type: 'rack_shelving', quote: 'itemized', lines: [{ part: 'Label kit', size: { custom: 'Blue' }, num: 1, per: 'rack', bands: [] }, { part: 'Nothing', size: 'none', num: 0, per: 'unit', bands: [] }] }
    const b = setupBom([shelf()], { setupOf: () => s, gridSize: GS })
    expect(b.sections[0].lines.map(l => [l.part, l.size, l.qty])).toEqual([['Label kit', 'Blue', 1]])
  })
})

describe('My setups: storage, files, the clash rule, deleting', () => {
  const mine = (over = {}) => ({ id: 'my-1', name: 'Dealer A', type: 'rack_cantilever', quote: 'itemized', lines: [{ part: 'Column', size: 'height', num: 1, per: 'column', bands: [], price: 310 }], ...over })
  it('saved setups go to localStorage; a rack with a setupId uses it, without one the default', () => {
    const id = saveSetup(mine())
    expect(JSON.parse(localStorage.getItem(LS_KEY)).mine.map(s => s.id)).toEqual([id])
    expect(setupFor(cant({ setupId: id })).name).toBe('Dealer A')
    expect(setupFor(cant()).id).toBe('std:rack_cantilever')
    setDefault('rack_cantilever', id)
    expect(setupFor(cant()).id).toBe(id)
    expect(setupFor(lane('rack_pushback', { setupId: id })).id).toBe('std:rack_pushback')   // another type's setup: the type's default
  })
  it('save and reload keep the setups; a file opened in a fresh browser brings them in (and the same BOM)', () => {
    const id = saveSetup(mine())
    const objects = [cant({ id: 'c1', setupId: id }), cant({ id: 'c2', x: ft(30) })]
    setDefault('rack_cantilever', id)
    const before = computeBom(objects, null, { gridSize: GS })
    const json = serializeScene({ objects, layers: [], groups: [], gridSize: GS })
    expect(JSON.parse(json).setups.list.map(s => s.name)).toEqual(['Dealer A'])
    fresh()   // a fresh browser: nothing stored
    const s = { objects: [], layers: [], groups: [], gridSize: GS }
    deserializeScene(json, s)
    expect(useSetups.getState().mine.map(x => x.name)).toEqual(['Dealer A'])
    const after = computeBom(s.objects, null, { gridSize: GS })
    expect(after.types.map(t => [t.name, t.lines.map(l => l.part + '|' + l.qty + '|' + l.price)])).toEqual(before.types.map(t => [t.name, t.lines.map(l => l.part + '|' + l.qty + '|' + l.price)]))
    expect(after.types[0].rows.length).toBe(2)   // c2 had no setupId: the file's default
    // opened again: not duplicated
    deserializeScene(json, { objects: [], layers: [], groups: [], gridSize: GS })
    expect(useSetups.getState().mine.length).toBe(1)
  })
  it('the name clash: the same name and lines are not duplicated; the same name with other lines comes in "(imported)", its racks re-pointed', () => {
    saveSetup(mine())
    expect(importSetups([mine({ id: 'other-id' })])).toEqual({ 'other-id': 'my-1' })
    expect(useSetups.getState().mine.length).toBe(1)
    const m = importSetups([mine({ id: 'my-1', lines: [{ part: 'Column', size: 'height', num: 2, per: 'column', bands: [], price: 300 }] })])
    const got = useSetups.getState().mine.find(s => s.id === m['my-1'])
    expect([got.name, got.id !== 'my-1', useSetups.getState().mine.length]).toEqual(['Dealer A (imported)', true, 2])
    const objs = loadFileSetups({ list: [mine({ id: 'my-1', lines: [{ part: 'Column', size: 'height', num: 2, per: 'column', bands: [], price: 300 }] })], defaults: {} }, [cant({ setupId: 'my-1' })])
    expect(objs[0].setupId).toBe(got.id)   // the same renamed one, not a third
    expect(useSetups.getState().mine.length).toBe(2)
  })
  it('a setup in use by racks in the open layout cannot be deleted: the racks to switch are listed', () => {
    const id = saveSetup(mine())
    const objects = [cant({ id: 'c1', setupId: id })]
    expect(racksUsing(id, objects).map(o => o.id)).toEqual(['c1'])
    expect(deleteSetup(id, objects)).toEqual({ ok: false, racks: [objects[0]] })
    expect(deleteSetup(id, [])).toEqual({ ok: true, racks: [] })
    expect(useSetups.getState().mine).toEqual([])
    expect(deleteSetup('std:rack_cantilever', []).ok).toBe(false)
  })
  it('Export / Import: a .json of the setups, read back with the same rule', () => {
    const id = saveSetup(mine())
    const json = exportSetupsJson([id, 'std:rack_cantilever'])
    expect(JSON.parse(json).setups.map(s => s.name)).toEqual(['Dealer A'])
    fresh()
    expect(Object.values(importSetupsJson(json)).length).toBe(1)
    expect(sameBody(useSetups.getState().mine[0], mine())).toBe(true)
    expect(importSetupsJson('not json')).toBe(null)
  })
  it('storage refused: the app still works with Standard and the file\'s setups', () => {
    const orig = globalThis.localStorage
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('denied') } })
    try {
      expect(saveSetup(mine())).toBe('my-1')
      expect(setupFor(cant({ setupId: 'my-1' })).name).toBe('Dealer A')
    } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: orig, writable: true }) }
  })
  it('a file carries only the setups its racks use (Standard is the app\'s)', () => {
    saveSetup(mine()); saveSetup(mine({ id: 'my-2', name: 'Unused' }))
    expect(setupsForFile([cant({ setupId: 'my-1' }), shelf()]).list.map(s => s.id)).toEqual(['my-1'])
  })
})

describe('exports carry the setups and prices', () => {
  const priced = { id: 'pr', name: 'Priced', type: 'rack_cantilever', quote: 'itemized', lines: [{ part: 'Column', size: 'height', num: 1, per: 'column', bands: [], price: 310 }, { part: 'Anchor', size: 'none', num: 6, per: 'base', bands: [], price: 3.5 }] }
  it('CSV: the section, Price and Total columns, the section and layout totals', () => {
    saveSetup(priced)
    const b = computeBom([cant({ setupId: 'pr' })], null, { gridSize: GS })
    const csv = bomCsv(b)
    expect(csv).toMatch(/^Section,Rows,Part,Size,Qty,Pairs,Price,Total\r\n/m)
    expect(csv).toMatch(/Cantilever · Priced,C1,Column,12 ft,4,,310\.00,1240\.00/)
    expect(csv).toMatch(/Cantilever · Priced,C1,Anchor,,24,,3\.50,84\.00/)
    expect(csv).toMatch(/Layout total,,,,,,,1324\.00/)
  })
  it('a layout with no price: the CSV header as before', () => {
    const b = computeBom([cant()], null, { gridSize: GS })
    expect(bomCsv(b)).toMatch(/^Section,Rows,Part,Size,Qty,Pairs\r\n/m)
    expect(bomCsv(b)).toMatch(/Cantilever · Standard,C1,Column,12 ft,4,/)
  })
  it('xlsx and the PDF sheet: the section, its prices and totals', () => {
    saveSetup(priced)
    const b = computeBom([cant({ setupId: 'pr' })], null, { gridSize: GS })
    const rows = bomXlsxSheet(b).rows
    expect(rows.some(r => r[0] === 'Cantilever · Priced · C1')).toBe(true)
    expect(rows.find(r => r[0] === 'Column')).toEqual(['Column', '12 ft', 4, 4, 310, 1240])
    expect(rows.find(r => r[0] === 'Layout total')).toEqual(['Layout total', 1324])
    const svg = buildBomSheets(b, { title: 't' }).map(p => p.svg).join('')
    expect(svg).toMatch(/Cantilever · Priced/)
    expect(svg).toMatch(/\$1,240\.00/)
    expect(svg).toMatch(/Layout total/)
  })
})
