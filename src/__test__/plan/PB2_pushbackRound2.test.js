// PB2_pushbackRound2.test.js — (pb-round2, docs/reports/pb-round2.md)
//   2  the push-back elevation drawn as the beam racks' is: its building (the ceiling, the max load line and band), the
//      top load "Above the ceiling" / "Within 18″ of sprinklers" (red), never against an assumed ceiling; a pallet change
//      redraws its pallets and its top of load
//   3  the pallet size read and shown depth × width (48 × 40); the rack keeps its real width and depth
//   4  Beam height: 4 in unless set; the beams drawn that deep; a pallet taller than its opening (spacing less the beam):
//      "Doesn't fit" on the drawing and a Check warning with the fix
import { describe, it, expect } from 'vitest'
import { GS } from './fixtures'
import { laneNew, laneSpec, laneChange, BEAM_H_IN } from '../../racks/laneEngine'
import { pbElevationLayout, pbFits, pbTopIssue } from '../../racks/pushbackElevation'
import { pbDrawing } from '../../export/pbElevationSheet'
import { checkLayout } from '../../utils/layoutCheck'
import { MHE_PROFILES } from '../../generate/columnCheck'
import { ELEV_PALETTE } from '../../utils/elevationDrawing'
import { parsePalletSize } from '../../studio/LaneCard'

globalThis.document = globalThis.document || { getElementById: () => null }

const pb = (over = {}) => ({ id: 'pb1', type: 'rack_pushback', x: 0, y: 0, rotation: 0, ...laneNew('rack_pushback', GS), ...over })
const building = () => ({ id: 'fp', type: 'fp_rect', x: -200 * GS, y: -200 * GS, width: 400 * GS, height: 400 * GS, wallThicknessFt: 0.25, rotation: 0, fpVerts: [] })
const draw = (o, building = null) => pbElevationLayout(o, { gridSize: GS, levels: laneSpec(o, GS).levels, box: { w: 1000, h: 500 }, building })
const texts = (d) => d.items.filter(i => i.t === 'text').map(i => i.s)
const tagged = (d, tag) => d.items.filter(i => i.tag === tag)

describe('(pb-round2 2) the building on the push-back elevation, as on the beam racks\'', () => {
  it('an assumed ceiling: the dashed ceiling "(assumed)", the max load line and band — no red against it', () => {
    const d = draw(pb(), { clearHeightIn: 288, sprinklerIn: null, assumed: true })
    expect([tagged(d, 'clear').length, tagged(d, 'max-load').length, tagged(d, 'band').length]).toEqual([2, 2, 2])   // both views
    // (pb-round3) said in the caption under the view, not on the drawing
    expect(texts(d).some(t => /· - - - ceiling 24 ft \(assumed\)$/.test(t))).toBe(true)   // (the mockup's caption)
    expect(d.topIssue).toBe(null)
  })
  it('the top load above the clear height: its pallets red, "Above the ceiling"; within the sprinkler clearance: "Within 18″ of sprinklers"', () => {
    const o = pb()   // 3 levels: top beam 128 in at the front, 136 at the rear (pb-round3): top of load 184 in
    const a = draw(o, { clearHeightIn: 168, sprinklerIn: null })
    expect([a.topIssue, texts(a).includes('Above the ceiling'), texts(a).some(t => /- - - ceiling 14′-0″$/.test(t))]).toEqual(['clear', true, true])
    expect(texts(a).filter(t => t === 'Above the ceiling').length).toBe(1)   // (pb-round3) said once, above the drawing
    const red = tagged(a, 'pb-front-pallet').filter(r => r.stroke === ELEV_PALETTE.red && r.fill === ELEV_PALETTE.misfit)   // (pb-round3) a red outline on pink, as the mockup
    expect(red.length).toBe(3)                                            // the top level's three lanes
    const b = draw(o, { clearHeightIn: 300, sprinklerIn: 190 })
    expect([b.topIssue, texts(b).includes('Within 18″ of sprinklers')]).toEqual(['sprinkler', true])
    expect(pbTopIssue(laneSpec(o, GS), 3, { clearHeightIn: 300, sprinklerIn: 210 })).toBe(null)
  })
  it('a pallet change redraws it: 42 × 42 × 60 — the drawn pallets that wide and tall, the top of load 16′-4″ (the rear beam)', () => {
    const o = pb(), o2 = { ...o, ...laneChange(o, { palletWIn: 42, palletDIn: 42, palletHIn: 60 }, GS) }
    const d0 = draw(o), d = draw(o2)
    const fp = tagged(d, 'pb-front-pallet')[0], sp = tagged(d, 'pb-side-pallet')[0]
    expect([Math.round(fp.w / d.s), Math.round(fp.h / d.s), Math.round(sp.w / d.s)]).toEqual([42, 60, 42])
    expect([texts(d0).includes('Top of load 15′-4″'), texts(d).includes('Top of load 16′-4″')]).toEqual([true, true])
    expect(texts(d).some(t => /^Pallet 42 × 42 × 60 in · beam 4 in/.test(t))).toBe(true)
  })
  it('the same drawing wherever it is shown: the tab\'s Front and Side views together draw what the wide panel draws (pb-round3)', () => {
    const o = pb()
    const f = pbDrawing(o, { objects: [o], box: { w: 276, h: 600 }, view: 'front' }), sd = pbDrawing(o, { objects: [o], box: { w: 276, h: 600 }, view: 'side' }), b = pbDrawing(o, { objects: [o], box: { w: 800, h: 410 } })
    const parts = (d) => ['pb-front-upright', 'pb-front-beam', 'pb-front-pallet', 'pb-side-pallet', 'pb-cart', 'pb-rail'].map(t => tagged(d, t).length)
    expect(parts(f).map((n, i) => n + parts(sd)[i])).toEqual(parts(b))
  })
})

describe('(pb-round2 3) pallet size depth × width', () => {
  it('typed 48 x 40: depth 48, width 40 — the rack keeps its real width and depth', () => {
    const u = { metric: false, precisionIn: 1 }
    expect(parsePalletSize('48 x 40', u)).toEqual([48, 40])                 // [depth, width]
    const o = pb(), s = laneSpec(o, GS)
    expect([s.palletDIn, s.palletWIn]).toEqual([48, 40])                    // a new push-back: 48 × 40 (was shown 40 × 48)
  })
})

describe('(pb-round2 4) Beam height', () => {
  it('4 in unless set; a change keeps the size; the beams drawn that deep', () => {
    const o = pb()
    expect([laneSpec(o, GS).beamHIn, BEAM_H_IN]).toEqual([4, 4])
    const p = laneChange(o, { beamHIn: 6 }, GS)
    expect([p.beamHIn, p.width, p.height]).toEqual([6, o.width, o.height])
    const d = draw({ ...o, ...p })
    expect(Math.round(tagged(d, 'pb-front-beam')[0].h / d.s)).toBe(6)
    expect(Math.round(tagged(d, 'pb-cart')[0].h / d.s)).toBe(2)              // carts stay a fixed size (pb-round3: a thin plate)
  })
  it('(pb-round3 4) a pallet taller than its opening (the gap less the beam) plus the 4 in lift, at any frame line: said once above the drawing, red, and a Check warning per level with the fix', () => {
    const o = pb({ parentId: 'fp', palletHIn: 54 })   // 60 gap − 4 beam = 56 open < 54 + 4
    expect(pbFits(laneSpec(o, GS))).toBe(false)
    const d = draw(o)
    expect([d.fit.map(f => f.k), texts(d).filter(t => /^Level 1 pallets don't fit/.test(t)).length]).toEqual([[0, 1], 1])
    const w = checkLayout([building(), o], { gridSize: GS, profile: MHE_PROFILES.reach }).warnings.filter(x => x.kind === 'pb-fit')
    expect(w.map(x => x.text)).toEqual([expect.stringMatching(/ level 1 pallets don't fit at the (front|joint|rear): 4' 8" open \(5' gap less the 4" beam\), needs 4' 10" \(the 4' 6" pallet \+ 4" lift\) — Fix: raise the gap to level 2 by 2", or lower the pallet height to 4' 4"\.$/), expect.stringMatching(/ level 2 pallets don't fit/)])
    expect(checkLayout([building(), pb({ parentId: 'fp' })], { gridSize: GS, profile: MHE_PROFILES.reach }).warnings.filter(x => x.kind === 'pb-fit')).toEqual([])
  })
})
