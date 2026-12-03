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

// (pb-round4) a push-back as one was saved before the depth chain: pb-round3's new rack (3 lanes × 4 deep, two frames of
// 2 × the 52 in station joined by a 6 in spacer — 214 in deep), its chain read from its frames
const pre4 = () => { const { depthChain, frameDIn, maxSpacerIn, holePitchIn, risePerFtIn, palletHIn, ...o } = laneNew('rack_pushback', GS); return { ...o, palletDeep: 4, height: ((4 * 52 + 6) / 12) * GS } }
const pb = (over = {}) => ({ id: 'pb1', type: 'rack_pushback', x: 0, y: 0, rotation: 0, ...pre4(), ...over })
const building = () => ({ id: 'fp', type: 'fp_rect', x: -200 * GS, y: -200 * GS, width: 400 * GS, height: 400 * GS, wallThicknessFt: 0.25, rotation: 0, fpVerts: [] })
const draw = (o, building = null) => pbElevationLayout(o, { gridSize: GS, levels: laneSpec(o, GS).levels, box: { w: 1000, h: 500 }, building })
const texts = (d) => d.items.filter(i => i.t === 'text').map(i => i.s)
const tagged = (d, tag) => d.items.filter(i => i.tag === tag)

describe('(pb-round2 2) the building on the push-back elevation, as on the beam racks\'', () => {
  it('an assumed ceiling: the dashed ceiling "(assumed)", the max load line and band — no red against it', () => {
    const d = draw(pb(), { clearHeightIn: 288, sprinklerIn: null, assumed: true })
    expect([tagged(d, 'clear').length, tagged(d, 'max-load').length, tagged(d, 'band').length]).toEqual([2, 2, 2])   // both views
    // (pb-round7 2) the beam racks' own label in both views (was: in the caption)
    expect([texts(d).filter(t => t === 'Ceiling 24 ft (assumed)').length, texts(d).some(t => /- - - ceiling/.test(t))]).toEqual([2, false])
    expect(d.topIssue).toBe(null)
  })
  it('the top load above the clear height: its pallets red, "Above the ceiling"; within the sprinkler clearance: "Within 18″ of sprinklers"', () => {
    const o = pb()   // 3 levels: top beam 128 in at the front, 136 at the rear (pb-round3): top of load 184 in
    const a = draw(o, { clearHeightIn: 168, sprinklerIn: null })
    expect([a.topIssue, texts(a).includes('Above the ceiling'), texts(a).includes('Ceiling 14′-0″')]).toEqual(['clear', true, true])
    expect(texts(a).filter(t => t === 'Above the ceiling').length).toBe(2)   // (pb-round7 2) on the top pallets of each view, as the beam racks' (was: once above the drawing)
    const red = tagged(a, 'pb-front-pallet').filter(r => r.stroke === ELEV_PALETTE.red && r.fill === ELEV_PALETTE.misfit)   // (pb-round3) a red outline on pink, as the mockup
    expect(red.length).toBe(3)                                            // the top level's three lanes
    const b = draw(o, { clearHeightIn: 300, sprinklerIn: 190 })
    expect([b.topIssue, texts(b).includes('Within 18″ of sprinklers')]).toEqual(['sprinkler', true])
    expect(pbTopIssue(laneSpec(o, GS), 3, { clearHeightIn: 300, sprinklerIn: 210 })).toBe(null)
  })
  it('a pallet change redraws it: 42 × 42 × 60 — the drawn pallets that wide and tall, the top of load 16′-2″ (the rear beam)', () => {
    const o = pb(), o2 = { ...o, ...laneChange(o, { palletWIn: 42, palletDIn: 42, palletHIn: 60 }, GS) }
    const d0 = draw(o), d = draw(o2)
    const fp = tagged(d, 'pb-front-pallet')[0], sp = tagged(d, 'pb-side-pallet')[0]
    expect([Math.round(fp.w / d.s), Math.round(fp.h / d.s), Math.round(sp.w / d.s)]).toEqual([42, 60, 42])
    expect([texts(d0).includes('Top of load 15′-4″'), texts(d).includes('Top of load 16′-2″')]).toEqual([true, true])   // (pb-round6 1) the pallet depth rebuilds the chain: 168 in deep, the rear beam a hole lower (was 16′-4″)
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
    // (pb-round4 1) said in one line above the drawing; in Check per level pair, in plain inches, with a Fix button
    expect([d.fit.map(f => f.k), texts(d).filter(t => /^Levels 1 to 2, 2 to 3 don't fit$/.test(t)).length]).toEqual([[0, 1], 1])
    const w = checkLayout([building(), o], { gridSize: GS, profile: MHE_PROFILES.reach }).warnings.filter(x => x.kind === 'pb-fit')
    expect(w.map(x => x.text)).toEqual([expect.stringMatching(/ level 1 to 2: 56 in clear \(60 in gap minus 4 in beam\), needs 58 in \(54 in pallet \+ 4 in lift\) — Fix: raise level 2 to 70 in\.$/), expect.stringMatching(/ level 2 to 3: 56 in clear/)])
    expect(w[0].fixAction.type).toBe('patch')
    expect(checkLayout([building(), pb({ parentId: 'fp' })], { gridSize: GS, profile: MHE_PROFILES.reach }).warnings.filter(x => x.kind === 'pb-fit')).toEqual([])
  })
})
