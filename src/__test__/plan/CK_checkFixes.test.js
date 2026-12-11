// CK_checkFixes.test.js — (bom-setups, docs/reports/bom-setups.md) Part A3 and Part B:
//   A3  a mezzanine's pallet gate needs the FULL truck aisle in front, graded exactly as a rack face (aisleLevel)
//   B1  every rack problem on the plan while it exists: a red dimension arrow with "<actual> · needs <required>" (an aisle,
//       a lane face, a gate, a stair landing, a door's clear space), one red chip on an overlap, a column on an upright, a
//       rack in a zone — a problem marked as OK in Check: no marker
//   B2  every rack message in three parts — what, where (the plan's names), the fix — with the actual distances; a fix that
//       is one move carries it (Fix: exactly that move, one undo); a click selects the object itself (the rack, not its
//       row; the gate, not its mezzanine)
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { GS } from './fixtures'

globalThis.document = globalThis.document || { getElementById: () => null }

async function fresh() {
  vi.resetModules()
  const { useCanvasStore } = await import('../../store/useCanvasStore')
  const LC = await import('../../utils/layoutCheck')
  const CW = await import('../../utils/checkWords')
  const PM = await import('../../render/problemMarks')
  const MZ = await import('../../racks/mezzCheck')
  const MP = await import('../../racks/mezzPart')
  const CC = await import('../../generate/columnCheck')
  const HT = await import('../../canvas2/hitTest')
  const LF = await import('../../generate/laneFaces')
  const UC = await import('../../generate/usableCapacity')
  const LE = await import('../../racks/laneEngine')
  return { useCanvasStore, LC, CW, PM, MZ, MP, CC, HT, LF, UC, LE }
}

const W = ((3 * 4 + 3 * 96) / 12) * GS, H = ((42 * 2 + 9) / 12) * GS, AISLE = 11 * GS
const pair = (id, x, y, extra = {}) => ({ id, type: 'rack_double_row', x, y, width: W, height: H, rotation: 0, beams: [96, 96, 96], uprightWidth: 3, depthIn: 42, flueSpaceIn: 9, palletWIn: 40, levels: 4, parentId: 'fp', ...extra })
const building = (wFt = 400, hFt = 400) => ({ id: 'fp', type: 'fp_rect', x: 0, y: 0, width: wFt * GS, height: hFt * GS, wallThicknessFt: 0.25, rotation: 0, fpVerts: [{ x: 0, y: 0 }, { x: wFt * GS, y: 0 }, { x: wFt * GS, y: hFt * GS }, { x: 0, y: hFt * GS }] })
const INNER = 0.25 * GS   // the wall's inner face

let m
beforeEach(async () => { m = await fresh() })

describe('(bom-setups A3) a pallet gate needs the full truck aisle — graded as a rack face', () => {
  const mezz = (gapFt) => ({ id: 'mz', type: 'rack_mezzanine', x: 100 * GS, y: INNER + gapFt * GS, width: 30 * GS, height: 20 * GS, rotation: 0, parentId: 'fp', stairs: [{ edge: 'bottom', at: 0.5 }], gates: [{ edge: 'top', at: 0.5 }] })
  const gate = (gapFt) => m.MZ.mezzWarnings([building(), mezz(gapFt)], GS, m.CC.MHE_PROFILES.reach).filter(w => w.kind === 'gate')
  it('the wall 9 ft in front (under the reach truck\'s 10′ 6″ aisle, over its 8′ travel): flagged, as a rack face would be', () => {
    const w = gate(9)
    expect(w.length).toBe(1)
    expect([Math.round(w[0].clear / GS * 12), Math.round(w[0].need / GS * 12), w[0].by]).toEqual([108, 126, 'wall'])
    expect(m.CC.aisleLevel(w[0].clear, m.CC.MHE_PROFILES.reach, GS)).toBe(2)
  })
  it('10 ft 6 in clear: nothing; 10 ft 5 in: flagged', () => {
    expect(gate(10.5)).toEqual([])
    expect(gate(10.5 - 1 / 12).length).toBe(1)
  })
  it('a smaller truck aisle (the plan\'s truck): its own aisle is the minimum', () => {
    const p = { ...m.CC.MHE_PROFILES.reach, aisleFt: 8.5 }
    expect(m.MZ.mezzWarnings([building(), mezz(9)], GS, p).filter(w => w.kind === 'gate')).toEqual([])
  })
})

describe('(bom-setups B2) every rack message: what, where, the fix', () => {
  const RACK_KINDS = new Set(['aisle-drive', 'aisle-face', 'cross-aisle', 'no-way-in', 'overlap', 'door', 'outside', 'upright', 'unreachable', 'aisle-pick', 'zone-face', 'wall-face', 'columns-lost', 'oversized', 'deep-reach', 'angled', 'section-aisle', 'max-run', 'mezz-landing', 'mezz-gate', 'zone'])
  const dir = new URL('./handCheck/', import.meta.url)
  const files = { demo: readFileSync(new URL('../../../docs/demo/demo-warehouse.wcad', import.meta.url), 'utf8') }
  for (const f of readdirSync(dir).filter(f => f.endsWith('.wcad'))) files[f] = readFileSync(new URL(f, dir), 'utf8')
  it('the demo file and every fixture: each rack item has its three parts, the fix last ("— Fix: …."), the place in the sentence', () => {
    let n = 0
    for (const [name, json] of Object.entries(files)) {
      const d = JSON.parse(json), r = m.LC.checkLayout(d.objects, { gridSize: d.gridSize || 40, elevations: d.elevations })
      for (const i of [...r.errors, ...r.warnings].filter(x => RACK_KINDS.has(x.kind))) {
        n++
        expect([name, typeof i.what, typeof i.where, typeof i.fix]).toEqual([name, 'string', 'string', 'string'])
        expect(i.what.includes(i.where), `${name}: ${i.text}`).toBe(true)
        expect(i.text).toBe(`${i.what} — Fix: ${i.fix}.`)
        expect(i.text).not.toMatch(/Double row|Drive-in rack|Mezzanine —|section run/)   // the plan's names, never the old ones
      }
    }
    expect(n).toBeGreaterThan(20)
  })
  it('the brief\'s examples, word for word in shape', () => {
    const objs = [building(), pair('a', 1000, 1000), pair('b', 1000, 1000 + H + 9 * GS + 2 * GS / 12)]
    const [e] = m.LC.checkLayout(objs, { gridSize: GS }).warnings.filter(x => x.kind === 'aisle-pick')
    // "R3–R4 aisle is too narrow: 9 ft 2 in, needs 10 ft 6 in. Fix: move R4 1 ft 4 in down." (the app's own lengths)
    expect(e.text).toBe(`R2–R3 aisle is too narrow to pick: 9' 2", needs 10' 6" (48 pallet positions lost) — Fix: move R3–R4 1' 4" down.`)
    expect(e.fixAction).toEqual({ type: 'move', ids: ['b'], dx: 0, dy: (16 / 12) * GS })
  })
  it('a fix with more than one way (a drive-in\'s entry: flip it, or move it) is the text only — no Fix action', () => {
    const z = JSON.parse(files['zone-lane.wcad'])
    const it2 = m.LC.checkLayout(z.objects, { gridSize: 40 }).errors.find(x => x.kind === 'aisle-face')
    expect(it2.text).toBe(`D1 ENTRY faces a zone: 0" clear, needs 10' 6" — Fix: flip the entry, or move D1 10' 6" up.`)
    expect(it2.fixAction).toBe(null)
  })
  it('a drive-in 2 ft off the wall with open floor behind it: both ways fix it (flip the entry, or move it back) — the text only, no Fix action', () => {
    const di = { id: 'd', type: 'rack_drive_in', x: 1000, y: INNER + 2 * GS, rotation: 180, parentId: 'fp', ...m.LE.laneNew('rack_drive_in', GS) }
    // rotation 180: its ENTRY (local bottom) faces up — the wall 2 ft away; behind it (down) the open floor
    const e = m.LC.checkLayout([building(), { ...di, y: INNER + 2 * GS }], { gridSize: GS }).errors.find(x => x.kind === 'aisle-face')
    expect(e.text).toBe(`D1 ENTRY faces a wall: 2' clear, needs 10' 6" — Fix: flip the entry, or move D1 8' 6" down.`)
    expect(e.fixAction).toBe(null)
  })
})

describe('(bom-setups B2) the Fix: exactly the stated move, one undo; a click selects the object itself', () => {
  const s = () => m.useCanvasStore.getState()
  const setup = (objs) => { m.useCanvasStore.setState({ objects: objs, history: [JSON.stringify({ objects: objs, groups: [], layers: s().layers, elevations: null })], historyIndex: 0, selectedIds: [] }) }
  it('a narrow aisle: Fix moves the second rack by the shortfall (rounded up to the inch) — one undo, and Ctrl+Z puts it back', () => {
    setup([building(), pair('a', 1000, 1000), pair('b', 1000, 1000 + H + 7 * GS)])
    const it2 = m.LC.checkLayout(s().objects, { gridSize: GS }).errors.find(x => x.kind === 'aisle-drive')
    expect(it2.fix).toBe(`move R3–R4 1' down`)
    const h = s().historyIndex, y0 = s().objects.find(o => o.id === 'b').y
    expect(m.CW.doFix(m.useCanvasStore, it2.fixAction)).toBe(true)
    expect([s().objects.find(o => o.id === 'b').y - y0, s().historyIndex - h]).toEqual([GS, 1])
    expect(m.LC.checkLayout(s().objects, { gridSize: GS }).errors.filter(x => x.kind === 'aisle-drive')).toEqual([])
    s().undo()
    expect(s().objects.find(o => o.id === 'b').y).toBe(y0)
  })
  it('an overlap: Fix moves the other rack off it by the overlap; a rack in a zone: out of it', () => {
    setup([building(), pair('a', 1000, 1000), pair('b', 1000, 1000 + H - GS)])
    const ov = m.LC.checkLayout(s().objects, { gridSize: GS }).errors.find(x => x.kind === 'overlap')
    expect([ov.fix, ov.fixAction]).toEqual([`move R3–R4 1' down`, { type: 'move', ids: ['b'], dx: 0, dy: GS }])
    m.CW.doFix(m.useCanvasStore, ov.fixAction)
    expect(m.LC.checkLayout(s().objects, { gridSize: GS }).errors.filter(x => x.kind === 'overlap')).toEqual([])
    setup([building(), pair('a', 1000, 1000), { id: 'z', type: 'zone_office', x: 1000 + W - 2 * GS, y: 900, width: 20 * GS, height: 20 * GS, label: 'Office', parentId: 'fp' }])
    const z = m.LC.checkLayout(s().objects, { gridSize: GS }).errors.find(x => x.kind === 'zone')
    expect(z.text).toBe(`R1–R2 is inside the Office by 2' — Fix: move R1–R2 2' left.`)
    m.CW.doFix(m.useCanvasStore, z.fixAction)
    expect(m.LC.checkLayout(s().objects, { gridSize: GS }).errors.filter(x => x.kind === 'zone')).toEqual([])
  })
  it('a flip Fix turns the rack half round, one undo', () => {
    const di = { id: 'd', type: 'rack_drive_in', x: 1000, y: INNER + 2 * GS, rotation: 180, parentId: 'fp', ...m.LE.laneNew('rack_drive_in', GS) }
    setup([building(), di])
    const h = s().historyIndex
    m.CW.doFix(m.useCanvasStore, { type: 'flip', id: 'd' })
    expect([s().objects.find(o => o.id === 'd').rotation, s().historyIndex - h]).toEqual([0, 1])
    s().undo()
    expect(s().objects.find(o => o.id === 'd').rotation).toBe(180)
  })
  it('a click: the rack its fix moves alone; a gate: its mezzanine selected with that gate picked out (racks/mezzPart.js)', () => {
    setup([building(), pair('a', 1000, 1000), pair('b', 1000, 1000 + H + 7 * GS)])
    const it2 = m.LC.checkLayout(s().objects, { gridSize: GS }).errors.find(x => x.kind === 'aisle-drive')
    m.LC.goToIssue(m.useCanvasStore, it2, { w: 1200, h: 800 })
    expect(s().selectedIds).toEqual(['b'])
    expect(m.LC.useLayoutCheck.getState().highlight.once).toBe(true)                                // its arrow pulses once
    const mz = JSON.parse(readFileSync(new URL('./handCheck/mezzanine.wcad', import.meta.url), 'utf8'))
    setup(mz.objects)
    const g = m.LC.checkLayout(s().objects, { gridSize: 40 }).warnings.find(x => x.kind === 'mezz-gate')
    m.LC.goToIssue(m.useCanvasStore, g, { w: 1200, h: 800 })
    expect([s().selectedIds, m.MP.useMezzPart.getState().part]).toEqual([['mezz-1'], { id: 'mezz-1', kind: 'gate', i: 0 }])
    const st = m.LC.checkLayout(s().objects, { gridSize: 40 }).warnings.find(x => x.kind === 'mezz-landing')
    m.LC.goToIssue(m.useCanvasStore, st, { w: 1200, h: 800 })
    expect(m.MP.useMezzPart.getState().part).toEqual({ id: 'mezz-1', kind: 'stair', i: 0 })
    expect(m.MP.mezzPartBox(s().objects.find(o => o.id === 'mezz-1'), m.MP.useMezzPart.getState().part, 40)).toBeTruthy()
  })
})

describe('(bom-setups B1) every warning type draws its marker; Mark as OK hides it', () => {
  const s = () => m.useCanvasStore.getState()
  const markers = (objs, extra = {}) => m.PM.problemMarkers(objs, { gridSize: GS, ...extra })
  it('a beam aisle under the drive / pick width: its width chip reads "<actual> · needs <required>" (pb-round 6: a warning amber, an error red — was red at either grade); marked as OK: the plain label', () => {
    const objs = [pair('a', 1000, 1000), pair('b', 1000, 1000 + H + 9 * GS)], aisle = { id: 'ai', type: 'aisle', row1Id: 'a', row2Id: 'b' }
    const L = m.HT.aisleLabelLayout(aisle, objs, GS, { profile: m.CC.MHE_PROFILES.reach })
    expect([L.level, L.text]).toEqual([2, `9' · needs 10' 6"`])
    const M = m.HT.aisleLabelLayout(aisle, objs, GS, { profile: m.CC.MHE_PROFILES.reach, marks: new Set(['aisle-pick:a,b']) })
    expect([M.level, M.text]).toEqual([3, m.HT.aisleLabelLayout(aisle, objs, GS).text])   // the plain label, as with the colours off
  })
  it('a lane rack\'s short face: its chip "9\' 9" · needs 10\' 6"", keyed as its Check item', () => {
    const cf = JSON.parse(readFileSync(new URL('./handCheck/carton-flow.wcad', import.meta.url), 'utf8'))
    const g = m.LF.laneFaceGaps(cf.objects, { gridSize: 40, profile: m.CC.MHE_PROFILES.reach })
    expect(g.map(x => [x.text, x.key])).toEqual([[`9' 9" · needs 10' 6"`, 'aisle-face:carton-1'], [`9' 9" · needs 10' 6"`, 'aisle-face:carton-2']])
  })
  it('a gate and a stair landing: a dimension arrow from it to what blocks it, with "<actual> · needs <required>"', () => {
    const mz = JSON.parse(readFileSync(new URL('./handCheck/mezzanine.wcad', import.meta.url), 'utf8'))
    const ms = m.PM.problemMarkers(mz.objects, { gridSize: 40 })
    expect(ms.map(x => [x.key, x.kind, x.text])).toEqual([['mezz-landing:mezz-1', 'dim', `6" · needs 3'`], ['mezz-gate:mezz-1', 'dim', `0" · needs 10' 6"`]])
    const ops = m.PM.problemMarkOps(ms[0], 1)
    expect(ops.some(o => o.op === 'line')).toBe(true)                                              // the arrow
    expect(ops.find(o => o.op === 'text').text).toBe(`6" · needs 3'`)                               // the chip
    expect([ops.find(o => o.op === 'line').stroke, ops.find(o => o.op === 'text').fill]).toEqual(['#C98A12', '#C98A12'])   // (style-pass, STYLE.md §4 — was ['#2F6FD6', '#B87309']: the line blue, the text amber) a warning colours the whole dimension amber
  })
  it('a rack in a door\'s clear space: an arrow from the door with the clear and the depth it needs', async () => {
    const { doorAt, doorObject, doorTypes } = await import('../../utils/doorTool')
    const fp = building(100, 60), spec = doorTypes().find(t => t.id === 'struct_loading_dock')
    const at = doorAt([fp], { x: 50 * GS, y: 0 }, spec, GS, 0), door = { ...doorObject(at, spec, () => 'door1'), parentId: 'fp' }
    const clear = (await import('../../utils/doorClear')).doorClearRects([fp, door], GS)[0]
    const r = pair('r', clear.x - 100, clear.y + clear.h - 2 * GS)
    const ms = markers([fp, door, r]).filter(x => x.key.startsWith('door:'))
    expect(ms.length).toBe(1)
    expect(ms[0].text).toMatch(/^.+ · needs .+$/)
    const e = m.LC.checkLayout([fp, door, r], { gridSize: GS }).errors.find(x => x.kind === 'door')
    expect(e.text).toMatch(/^R1–R2 is in the dock door( \d+)?'s clear space: .+ clear, needs .+ — Fix: move R1–R2 .+ down\.$/)
    expect(e.marker.text).toBe(ms[0].text)
  })
  it('an overlap, a column on an upright, a rack in a zone: one chip each, with Check\'s own words', () => {
    const objs = [building(), pair('a', 1000, 1000), pair('b', 1000, 1000 + H - GS), { id: 'z', type: 'zone_office', x: 3000, y: 3000, width: 800, height: 800, label: 'Office', parentId: 'fp' }, pair('c', 2900, 3100)]
    const ms = markers(objs)
    expect(ms.map(x => [x.key, x.kind, x.text]).sort()).toEqual([['overlap:a,b', 'chip', "overlaps R3–R4 by 1'"], ['zone:c,z', 'chip', expect.stringMatching(/^inside the Office by /)]].sort())
    const col = { id: 'cg', type: 'column_grid', x: 1000 + (1.5 / 12) * GS, y: 1000 + (21 / 12) * GS, spacingX: [100000], spacingY: [100000], columnW: GS, columnH: GS, colSizeIn: 12, parentId: 'fp' }
    const withCol = [building(), pair('a', 1000, 1000), col]
    const res = m.UC.runColumnCheck(withCol, { gridSize: GS })
    expect(markers(withCol, { uprightHits: res.uprightHits }).map(x => [x.key, x.text])).toEqual([['upright:a', 'hits column A1']])
  })
  it('Mark as OK: the item\'s marker goes (problemMarkers with Check\'s marks)', () => {
    const objs = [building(), pair('a', 1000, 1000), pair('b', 1000, 1000 + H - GS)]
    m.useCanvasStore.setState({ objects: objs, history: [JSON.stringify({ objects: objs, groups: [], layers: s().layers, elevations: null })], historyIndex: 0 })
    const ov = m.LC.checkLayout(s().objects, { gridSize: GS }).errors.find(x => x.kind === 'overlap')
    expect(markers(objs, { marks: m.LC.checkMarks(s().elevations) }).length).toBe(1)
    m.LC.markCheckItem(m.useCanvasStore, ov, true)
    expect(markers(objs, { marks: m.LC.checkMarks(s().elevations) })).toEqual([])
    m.LC.markCheckItem(m.useCanvasStore, ov, false)
    expect(markers(objs, { marks: m.LC.checkMarks(s().elevations) }).length).toBe(1)
  })
})
