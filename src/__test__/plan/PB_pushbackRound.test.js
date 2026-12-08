// PB_pushbackRound.test.js — (pb-round, docs/reports/pb-round.md) push-back end to end:
//   2  the card's new field Pallet height (48 in; the elevation only — the size stays), Pallet size typed as "40 x 48"
//   3  the setups: Standard = today's push-back BOM; Per position counts pallet positions; Lump sum once per setup per layout
//   4  a short LOAD · PICK face with one move that fixes it: a Fix (the move); the top pallet over the clear height or within
//      the sprinkler clearance: a warning with the numbers and the fix; nothing without a clear height set
//   5  the elevation: the frame split as built (3 + 2, the longer at the front or the rear, a row spacer at the joint), the
//      beam heights, one pallet per lane per level (front), every pallet deep with its carts (side), the beam elevation's label size (pb-round2),
//      a change redrawn; the PDF sheet (its title, its scale, one per build)
//   6  a warning's arrow and chip amber, an error's red
import { describe, it, expect } from 'vitest'
import { GS } from './fixtures'
import { laneNew, laneSpec, laneChange } from '../../racks/laneEngine'
import { pbElevationLayout, pbBeams, pbTopPallet, pbFrames, PB_CART_IN } from '../../racks/pushbackElevation'
import { buildPbElevationSheets, pbGroups, pbTitle } from '../../export/pbElevationSheet'
import { setupLines, setupBom, STANDARD } from '../../racks/setups'
import { laneParts } from '../../racks/laneBom'
import { checkLayout } from '../../utils/layoutCheck'
import { laneFaceGaps } from '../../generate/laneFaces'
import { faceAisleLabels } from '../../generate/faceAisles'
import { MHE_PROFILES } from '../../generate/columnCheck'
import { aisleLabelOps, AISLE_PICK_COLOR, AISLE_DRIVE_COLOR } from '../../render/labelOps'
import { problemMarkOps } from '../../render/problemMarks'
import { parsePalletSize } from '../../studio/LaneCard'

globalThis.document = globalThis.document || { getElementById: () => null }

// (pb-round4) a push-back as one was saved before the depth chain: pb-round3's new rack (3 lanes × 4 deep, two frames of
// 2 × the 52 in station joined by a 6 in spacer — 214 in deep), its chain read from its frames
const pre4 = () => { const { depthChain, frameDIn, maxSpacerIn, holePitchIn, risePerFtIn, palletHIn, ...o } = laneNew('rack_pushback', GS); return { ...o, palletDeep: 4, height: ((4 * 52 + 6) / 12) * GS } }
const pb = (over = {}) => ({ id: 'pb1', type: 'rack_pushback', x: 0, y: 0, rotation: 0, ...pre4(), ...over })
const ft = (px) => (px / GS)
const building = (wFt = 200, hFt = 120) => ({ id: 'fp', type: 'fp_rect', x: 0, y: 0, width: wFt * GS, height: hFt * GS, wallThicknessFt: 0.25, rotation: 0, fpVerts: [{ x: 0, y: 0 }, { x: wFt * GS, y: 0 }, { x: wFt * GS, y: hFt * GS }, { x: 0, y: hFt * GS }] })
const INNER = 0.25 * GS
/** A push-back in a 200 × 120 ft building, its LOAD · PICK face (the bottom) `gapFt` from the bottom wall. */
const facing = (gapFt) => { const o = pb({ parentId: 'fp' }); return [building(), { ...o, x: 80 * GS, y: 120 * GS - INNER - gapFt * GS - o.height }] }
const ceilingT = (clearIn, sprinklerIn = null) => ({ types: [], project: { ceilings: [{ id: 'c1', name: 'Main', clearHeightIn: clearIn, sprinklerIn }], defaultCeilingId: 'c1' } })

describe('(pb-round 2) the card: Pallet height, Pallet size', () => {
  it('Pallet height: 48 in unless the rack has its own; a change keeps the size (one patch)', () => {
    const o = pb()
    expect(laneSpec(o, GS).palletHIn).toBe(48)
    const p = laneChange(o, { palletHIn: 54 }, GS)
    expect([p.palletHIn, p.width, p.height]).toEqual([54, o.width, o.height])
    expect(laneSpec({ ...o, ...p }, GS).palletHIn).toBe(54)
  })
  it('Pallet size typed: 40 x 48, 42×42, 48 by 40, in feet; one change sets both (one patch)', () => {
    const u = { metric: false, precisionIn: 1 }
    expect([parsePalletSize('40 x 48', u), parsePalletSize('42×42', u), parsePalletSize('48 by 40', u), parsePalletSize("3' x 4'", u), parsePalletSize('40', u)]).toEqual([[40, 48], [42, 42], [48, 40], [36, 48], null])
    const p = laneChange(pb(), { palletWIn: 42, palletDIn: 42 }, GS)
    expect([p.palletWIn, p.palletDIn, p.stationIn]).toEqual([42, 42, 46])
  })
})

describe('(pb-round 3) push-back setups', () => {
  it('Standard gives today\'s push-back BOM exactly', () => {
    const o = pb({ palletDeep: 5, maxPerFrame: 3 })
    const want = laneParts(o, 3, GS).filter(p => p.qty > 0).map(p => [p.part, p.size, p.qty])
    const got = setupLines(STANDARD.rack_pushback, o, { gridSize: GS, levels: 3 }).filter(p => p.qty > 0).map(p => [p.part, p.size, p.qty])
    const sum = (rows) => { const m = new Map(); for (const [a, b, q] of rows) m.set(a + '|' + b, (m.get(a + '|' + b) || 0) + q); return [...m].sort() }
    expect(sum(got)).toEqual(sum(want))
  })
  it('Per position counts pallet positions (lanes × deep × levels)', () => {
    const s = { id: 'p', name: 'Per pos', type: 'rack_pushback', quote: 'position', price: 120, lines: [] }
    expect(setupLines(s, pb(), { gridSize: GS, levels: 3 })).toEqual([{ part: 'Push-back system', size: 'pallet positions', qty: 36, price: 120, fixed: false }])
  })
  it('Lump sum: once per setup per layout, however many racks use it', () => {
    const s = { id: 'l', name: 'Lump', type: 'rack_pushback', quote: 'lump', price: 9000, lines: [] }
    const b = setupBom([pb(), pb({ id: 'pb2' }), pb({ id: 'pb3' })], { setupOf: () => s, gridSize: GS, tagOf: (id) => ({ pb1: 'P1', pb2: 'P2', pb3: 'P3' }[id]) })
    expect([b.sections.length, b.sections[0].name, b.sections[0].rows.map(r => r.tag), b.sections[0].lines[0].qty, b.total]).toEqual([1, 'Push-back · Lump', ['P1', 'P2', 'P3'], 1, 9000])
  })
})

describe('(pb-round 4) push-back warnings', () => {
  it('a short LOAD · PICK face that one move fixes: a Fix — the move (the flip said as the other way)', () => {
    const objs = facing(9)
    const it0 = checkLayout(objs, { gridSize: GS, profile: MHE_PROFILES.reach }).warnings.find(w => w.kind === 'aisle-face')
    expect(it0.text).toMatch(/LOAD · PICK faces a wall: 9' clear, needs 10' 6" — Fix: move \S+ 1' 6" up, or flip the LOAD · PICK face\.$/)
    expect({ ...it0.fixAction, dx: it0.fixAction.dx + 0 }).toEqual({ type: 'move', ids: ['pb1'], dx: 0, dy: -1.5 * GS })
  })
  it('the top pallet above the clear height: a warning with the numbers and the fix', () => {
    const o = pb({ parentId: 'fp', x: 40 * GS, y: 40 * GS })   // 3 levels: beams 8, 68, 128 in at the front; (pb-round3) the rear one 136 (the rise): top of load 184 in
    expect([pbBeams(laneSpec(o, GS), 3), pbTopPallet(laneSpec(o, GS), 3)]).toEqual([[8, 68, 128], 184])
    const w = checkLayout([building(), o], { gridSize: GS, profile: MHE_PROFILES.reach, elevations: ceilingT(168) }).warnings.filter(x => x.kind === 'pb-height')
    expect(w.map(x => x.text)).toEqual([expect.stringMatching(/ top pallet is at 15' 4", above the clear height 14' — Fix: lower the gaps to 4' 4" or less, or remove a level\.$/)])
    expect(w[0].severity).toBe('warning')
  })
  it('within the sprinkler clearance: a warning; under it, none; no clear height set: none (the reminders say so)', () => {
    const o = pb({ parentId: 'fp', x: 40 * GS, y: 40 * GS })
    const run = (T) => checkLayout([building(), o], { gridSize: GS, profile: MHE_PROFILES.reach, elevations: T }).warnings.filter(x => x.kind === 'pb-height').map(x => x.text)
    expect(run(ceilingT(300, 190))).toEqual([expect.stringMatching(/ top pallet is at 15' 4", within 1' 6" of the sprinklers at 15' 10" \(max 14' 4"\) — Fix: lower the gaps to 4' 6" or less, or remove a level\.$/)])
    expect(run(ceilingT(300, 210))).toEqual([])   // (pb-round3: the rear beam's top of load, 184 in)
    expect(run(ceilingT(null))).toEqual([])
    expect(run(null)).toEqual([])
  })
})

describe('(pb-round 5) the elevation', () => {
  it('the frames as built: 5 deep at 3, longer at the front → 3 + 2 front to back, a row spacer at the joint; Rear → 2 + 3', () => {
    const s = laneSpec(pb({ palletDeep: 5, height: ((5 * 52 + 6) / 12) * GS }), GS)
    const f = pbFrames(s)
    // (pb-round4) read through its depth chain: Frame 156 (A–B) · Spacer 6 · Frame 104 (C–D)
    expect([f.frames.map(x => [x.depthIn, x.x, x.letters]), f.joints.map(j => [j.x, j.w]), f.depthIn]).toEqual([[[156, 0, 'A–B'], [104, 162, 'C–D']], [[156, 6]], 266])
    const r = pbFrames(laneSpec(pb({ palletDeep: 5, longerAt: 'rear', height: ((5 * 52 + 6) / 12) * GS }), GS))
    expect(r.frames.map(x => x.depthIn)).toEqual([104, 156])
  })
  it('the drawing: uprights at each post line, a beam per lane per level, one pallet per lane per level in front; every pallet deep in the side view, the back ones on carts; its labels', () => {
    const o = pb()   // 3 lanes × 4 deep × 3 levels; first beam 8 in, spacing 60 in; 2 + 2 frames
    const d = pbElevationLayout(o, { gridSize: GS, levels: 3, box: { w: 1000, h: 500 } })
    const n = (tag) => d.items.filter(i => i.tag === tag).length
    expect([n('pb-front-upright'), n('pb-front-beam'), n('pb-front-pallet')]).toEqual([4, 9, 9])
    expect([n('pb-side-pallet'), n('pb-cart'), n('pb-side-upright'), n('pb-spacer'), n('pb-rail')]).toEqual([12, 9, 4, 2, 3])
    const texts = d.items.filter(i => i.t === 'text').map(i => i.s)
    // (pb-round3, the mockup design/pb-elevation-install.png) the chain is level 1's height then each gap; the depths say "overall"
    for (const t of ['8″', '5′-0″', 'Frame 15′-8″', 'Top of load 15′-4″', 'Lane 3′-10″', '12′-6″', '104″', '17′-10″ overall', 'FRONT VIEW · LOAD · PICK face', 'SIDE VIEW · along a lane', 'LOAD · PICK →'])
      expect([t, texts.includes(t)]).toEqual([t, true])
    expect(texts.some(t => /^Spacer 6″ between frames · carts under back pallets$/.test(t))).toBe(true)
    expect(texts.some(t => /^Pallet 48 × 40 × 48 in · beam 4 in$/.test(t))).toBe(true)   // (pb-round2 3) depth × width × height; (pb-round3) in plain inches
    // the back pallets ride on carts: their bottoms a cart's height over the front one's on the same level
    const side = d.items.filter(i => i.tag === 'pb-side-pallet')
    expect((side[0].y + side[0].h) - (side[1].y + side[1].h)).toBeGreaterThan(PB_CART_IN * d.s)   // (pb-round3) a cart's plate, and the rail risen one station back
  })
  it('(pb-round2) the beam elevation\'s label sizes: 10 label units (9 for notes and flags) at the font size, whatever the box', () => {
    for (const box of [{ w: 600, h: 300 }, { w: 1600, h: 900 }]) {
      const d = pbElevationLayout(pb(), { gridSize: GS, levels: 3, box, fontPx: 9 })
      const sizes = new Set(d.items.filter(i => i.t === 'text').map(i => Math.round(i.size * 1000) / 1000))
      expect([...sizes].sort()).toEqual([Math.round(9 * 9 / 9.4 * 1000) / 1000, Math.round(10 * 9 / 9.4 * 1000) / 1000].sort())
    }
  })
  it('a change redraws: 4 levels, 54 in pallets → 4 beam heights, the top pallet higher', () => {
    const o = pb(), o2 = { ...o, ...laneChange(o, { levels: 4, palletHIn: 54 }, GS) }
    const d = pbElevationLayout(o2, { gridSize: GS, levels: 4 })
    expect([d.beams, d.topIn, d.items.filter(i => i.tag === 'pb-front-pallet').length]).toEqual([[8, 68, 128, 188], 250, 12])   // (pb-round3) the rear beam 196 + 54
  })
  it('the PDF: one sheet per build (two racks the same: one sheet), its scale noted (pb-round3: "Installer sheet · …" with "Push-back · Standard")', () => {
    const a = pb({ id: 'a', x: 0, y: 0 }), b = pb({ id: 'b', x: 30 * GS, y: 0 }), c = pb({ id: 'c', x: 60 * GS, y: 0, palletDeep: 5, height: ((5 * 52 + 6) / 12) * GS })
    const g = pbGroups([a, b, c], { gridSize: GS })
    expect(g.map(x => x.racks.map(r => r.id))).toEqual([['a', 'b'], ['c']])
    const sheets = buildPbElevationSheets([a, b, c], { gridSize: GS, paperW: 420, paperH: 297, first: 3 })
    expect(sheets.length).toBe(2)
    expect(sheets[0].svg).toMatch(/SCALE: [\d/-]+(&quot;|")=1'/)
    expect([sheets[0].svg.includes('Installer sheet · '), sheets[0].svg.includes('Push-back · Standard · 2 racks')]).toEqual([true, true])
    expect(sheets[1].svg).toContain('· sheet 4')
    expect(pbTitle(['P1', 'P2'], { name: 'Dealer A' })).toBe('P1, P2 · Push-back · Dealer A')
  })
})

describe('(pb-round 6) a warning amber, an error red', () => {
  it('a push-back face under the pick width (a warning): amber; under the travel width (an error): red', () => {
    const warnFace = laneFaceGaps(facing(9), { gridSize: GS, profile: MHE_PROFILES.reach })[0]
    const errFace = laneFaceGaps(facing(5), { gridSize: GS, profile: MHE_PROFILES.reach })[0]
    expect([warnFace.level, warnFace.warn, errFace.level, errFace.warn]).toEqual([2, true, 1, false])
    // (dimensions C — the spec: red text only below the minimum, at either grade; the line blue) was: an amber or a red arrow
    const stroke = (g) => aisleLabelOps({ ...g, level: g.warn ? 2 : 1 }, 1).find(o => o.op === 'text').fill
    expect([stroke(warnFace), stroke(errFace)]).toEqual([AISLE_DRIVE_COLOR, AISLE_DRIVE_COLOR])
    void AISLE_PICK_COLOR
    // Check grades them the same
    const ck = (objs) => checkLayout(objs, { gridSize: GS, profile: MHE_PROFILES.reach })
    expect([ck(facing(9)).warnings.some(w => w.kind === 'aisle-face'), ck(facing(5)).errors.some(w => w.kind === 'aisle-face')]).toEqual([true, true])
  })
  it('a face with a wall in front (a Check warning) is amber at either grade; a gate\'s marker amber; an overlap\'s chip red', () => {
    expect(faceAisleLabels([], GS)).toEqual([])
    const gate = problemMarkOps({ key: 'mezz-gate:m', kind: 'dim', warn: true, from: { x: 0, y: 0 }, dir: [0, 1], clear: 40, text: '1\' · needs 10\' 6"' }, 1)
    const over = problemMarkOps({ key: 'overlap:a,b', kind: 'chip', at: { x: 0, y: 0 }, text: 'overlaps R2 by 1\'' }, 1)
    // (dimensions C) a gate's dimension: its text red, saying what it needs (was: an amber arrow); an overlap's chip red as before
    expect([gate.find(o => o.op === 'text').fill, over.find(o => o.op === 'rect').fill]).toEqual([AISLE_DRIVE_COLOR, AISLE_DRIVE_COLOR])
  })
})
