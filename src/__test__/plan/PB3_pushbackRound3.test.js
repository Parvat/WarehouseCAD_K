// PB3_pushbackRound3.test.js — (pb-round3, docs/reports/pb-round3.md)
//   1  the elevation redrawn: no label on a post, a beam, a pallet or another label; the ceiling said in the caption; a problem
//      said once above the drawing, its pallets outlined red; Front / Side views alone; the side view as built
//   2  heights edited: per-level gaps (a saved rack: equal gaps, the same beam heights); a level typed moves the levels above
//      it, each keeping its gap; every height typed snaps to the hole pitch
//   3  install heights: front + rise × distance, rounded to the hole; 3 + 2 frames with a 1/2 in rise; a typed cell wins
//      until reset; the PDF installer sheet with both views and the table
//   4  a pallet fits at every frame line with 4 in lift; the top of load from the rear beam
//   5  the Elevations tab's rack styles
import { describe, it, expect } from 'vitest'
import { GS } from './fixtures'
import { laneNew, laneSpec, laneChange, gapsOf, snapHole } from '../../racks/laneEngine'
import { pbElevationLayout, pbBeams, pbInstall, pbInstallNote, pbEditPatch, pbTopPallet, pbFitIssues, pbColumns } from '../../racks/pushbackElevation'
import { buildPbElevationSheets } from '../../export/pbElevationSheet'
import { rackStyles } from '../../studio/PushbackElevation'
import { cantNew } from '../../racks/cantilever'

globalThis.document = globalThis.document || { getElementById: () => null }

// (pb-round4) a push-back as one was saved before the depth chain: pb-round3's new rack (3 lanes × 4 deep, two frames of
// 2 × the 52 in station joined by a 6 in spacer — 214 in deep), its chain read from its frames
const pre4 = () => { const { depthChain, frameDIn, maxSpacerIn, holePitchIn, risePerFtIn, palletHIn, ...o } = laneNew('rack_pushback', GS); return { ...o, palletDeep: 4, height: ((4 * 52 + 6) / 12) * GS } }
const pb = (over = {}) => ({ id: 'pb1', type: 'rack_pushback', x: 0, y: 0, rotation: 0, ...pre4(), ...over })
const deep5 = (over = {}) => pb({ palletDeep: 5, maxPerFrame: 3, longerAt: 'front', height: ((5 * 52 + 6) / 12) * GS, ...over })
const apply = (o, edit, v) => ({ ...o, ...laneChange(o, pbEditPatch(o, edit, v, GS), GS) })
const boxOf = (i) => { const w = String(i.s).length * i.size * 0.56, h = i.size; return i.rot ? { x0: i.x - h, x1: i.x, y0: i.y - w / 2, y1: i.y + w / 2 } : { x0: i.anchor === 'end' ? i.x - w : i.anchor === 'middle' ? i.x - w / 2 : i.x, x1: (i.anchor === 'end' ? i.x - w : i.anchor === 'middle' ? i.x - w / 2 : i.x) + w, y0: i.y - h * 0.8, y1: i.y + h * 0.2 } }
const hit = (a, b) => a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5

describe('(pb-round3 1) the drawing', () => {
  const SOLID = /^pb-(front|side)-(upright|beam|pallet)$|^pb-cart$/
  for (const view of ['front', 'side', 'both']) {
    it(`${view}: no label on a post, a beam, a pallet or another label`, () => {
      const d = pbElevationLayout(deep5(), { gridSize: GS, levels: 3, box: { w: view === 'both' ? 900 : 320, h: 560 }, view, building: { clearHeightIn: 156, sprinklerIn: null } })
      const solids = d.items.filter(i => i.t === 'rect' && SOLID.test(i.tag || '')).map(r => ({ x0: r.x, x1: r.x + r.w, y0: r.y, y1: r.y + r.h }))
      const labels = d.items.filter(i => i.t === 'text' && !['pb-message', 'shell', 'max-load-label', 'misfit'].includes(i.tag))   // (pb-round7 2) the ceiling's labels stand where the beam racks' do
     .map(i => ({ s: i.s, b: boxOf(i) }))
      expect(labels.filter(l => solids.some(s => hit(l.b, s))).map(l => l.s)).toEqual([])
      const pairs = []
      labels.forEach((a, i) => labels.slice(i + 1).forEach(b => { if (hit(a.b, b.b)) pairs.push(a.s + ' / ' + b.s) }))
      expect(pairs).toEqual([])
    })
  }
  it('(pb-round7 2) the ceiling: the dashed line and the band, labelled as the beam racks\' (was: said in the caption)', () => {
    const d = pbElevationLayout(pb(), { gridSize: GS, levels: 3, box: { w: 900, h: 500 }, building: { clearHeightIn: 156, sprinklerIn: null } })
    const texts = d.items.filter(i => i.t === 'text').map(i => i.s)
    expect(texts.some(t => /- - - ceiling/.test(t))).toBe(false)
    expect([texts.filter(t => t === 'Ceiling 13′-0″').length, texts.filter(t => /^Max load( height)? 11′-6″/.test(t)).length]).toEqual([2, 2])
    expect(d.items.filter(i => i.tag === 'clear').length).toBe(2)
  })
  it('pallets above the ceiling: a red outline, (pb-round7 2) "Above the ceiling" on them as the beam racks\' (was: above the drawing)', () => {
    const d = pbElevationLayout(pb(), { gridSize: GS, levels: 3, box: { w: 900, h: 500 }, building: { clearHeightIn: 156, sprinklerIn: null } })
    expect([d.items.filter(i => i.tag === 'pb-message').length, d.items.filter(i => i.tag === 'misfit').map(i => i.s)]).toEqual([0, ['Above the ceiling', 'Above the ceiling']])
    expect(d.items.filter(i => i.tag === 'pb-front-pallet' && i.stroke === '#C0452A').length).toBe(3)
  })
  it('Front | Side: one view alone across the box; the side view: frames, the spacer gap, the beams end-on at each post, one rail per level, carts under all but the front pallet, LOAD · PICK', () => {
    const o = deep5(), f = pbElevationLayout(o, { gridSize: GS, levels: 3, view: 'front', box: { w: 300, h: 500 } }), sd = pbElevationLayout(o, { gridSize: GS, levels: 3, view: 'side', box: { w: 300, h: 500 } })
    const n = (d, re) => d.items.filter(i => re.test(i.tag || '')).length
    expect([n(f, /^pb-side-/), n(sd, /^pb-front-/)]).toEqual([0, 0])
    expect([n(sd, /^pb-side-upright$/), n(sd, /^pb-side-beam$/), n(sd, /^pb-rail$/), n(sd, /^pb-cart$/), n(sd, /^pb-side-pallet$/), n(sd, /^pb-spacer$/), n(sd, /^pb-face-word$/)]).toEqual([4, 4 * 3, 3, 4 * 3, 5 * 3, 2, 1])
  })
})

describe('(pb-round3 2) heights: gaps, the levels above moved, the hole pitch', () => {
  it('a saved rack (one level spacing): equal gaps, the same beam heights', () => {
    const saved = { id: 's', type: 'rack_pushback', x: 0, y: 0, width: 500, height: 693.33, lanes: 3, palletDeep: 4, levels: 3, firstIn: 0, spacingIn: 60 }
    const s = laneSpec(saved, GS)
    expect([s.gapsIn, pbBeams(s, 3), s.heightIn]).toEqual([[60, 60], [0, 60, 120], 180])
    expect(gapsOf({}, 4, 54)).toEqual([54, 54, 54])
  })
  it('level 2 typed 6′-1″: snapped to 6′-2″; its gap from level 1 changes; level 3 moves with it, keeping its own gap; one patch', () => {
    const o = apply(pb(), { kind: 'level', k: 1 }, 73)
    expect([o.gapsIn, pbBeams(laneSpec(o, GS), 3)]).toEqual([[66, 60], [8, 74, 134]])
    const o2 = apply(o, { kind: 'gap', k: 2 }, 50)                       // the gap to level 3: only level 3 moves
    expect(pbBeams(laneSpec(o2, GS), 3)).toEqual([8, 74, 124])
    const o3 = apply(o2, { kind: 'level', k: 0 }, 9)                     // level 1 typed 9: snapped to 10 — every level above moves
    expect(pbBeams(laneSpec(o3, GS), 3)).toEqual([10, 76, 126])
  })
  it('the hole pitch: every height typed snaps to it (3 in: 9 stays 9, 10 → 9)', () => {
    expect([snapHole(9, 2), snapHole(9, 3), snapHole(10, 3), snapHole(73, 2)]).toEqual([10, 9, 9, 74])
    const o = { ...pb(), ...laneChange(pb(), { holePitchIn: 3 }, GS) }
    expect(pbBeams(laneSpec(apply(o, { kind: 'level', k: 0 }, 10), GS), 3)[0]).toBe(9)
  })
  it('a level more takes the last gap; the gaps follow the levels', () => {
    const o = apply(pb(), { kind: 'gap', k: 2 }, 54)                     // gaps 60, 54
    const o4 = { ...o, ...laneChange(o, { levels: 4 }, GS) }
    expect([o4.gapsIn, pbBeams(laneSpec(o4, GS), 4)]).toEqual([[60, 54, 54], [8, 68, 122, 176]])
  })
})

describe('(pb-round3 3) install heights', () => {
  // (pb-round4 5) one column per UPRIGHT LINE (A, B, C, D — its post's centre from A's), was Front, Joint, Rear
  it('3 + 2 frames with a 1/2 in rise: a column per upright line A–D — front + rise × distance, rounded to the 2 in hole', () => {
    const s = laneSpec(deep5(), GS), ins = pbInstall(s, 3)
    expect(pbColumns(s).map(c => [c.label, c.x])).toEqual([['A', 0], ['B', 153], ['C', 162], ['D', 263]])
    expect(ins.rows.map(r => r.cells.map(c => c.value))).toEqual([[8, 14, 14, 18], [68, 74, 74, 78], [128, 134, 134, 138]])
    expect(pbInstallNote(ins)).toBe('Rounded to the 2″ hole pitch · rise 10″ over 21′-11″ (about ½″ per ft)')   // the mockup's
  })
  it('a typed cell wins (snapped) until reset; the rails and the top of load follow it (a cell typed before as "rear": the last line)', () => {
    const o = deep5(), t = apply(o, { kind: 'cell', k: 2, col: 'rear' }, 141)
    const ins = pbInstall(laneSpec(t, GS), 3), c = ins.rows[2].cells[3]
    expect([c.key, c.value, c.typed, c.auto, t.installIn]).toEqual(['D', 142, true, 138, { '2:rear': 142 }])
    expect(pbTopPallet(laneSpec(t, GS), 3)).toBe(142 + 48)
    const d = pbElevationLayout(t, { gridSize: GS, levels: 3, view: 'side', box: { w: 400, h: 500 } })
    const rail = d.items.filter(i => i.tag === 'pb-rail')[2].points, r0 = rail[0][1], r3 = rail[3][1]
    expect(Math.round((r0 - r3) / d.s)).toBe(142 - 128)
    const back = apply(t, { kind: 'cell', k: 2, col: 'rear' }, null)
    expect([back.installIn, pbInstall(laneSpec(back, GS), 3).rows[2].cells[3].value]).toEqual([undefined, 138])
    const byLetter = apply(o, { kind: 'cell', k: 2, col: 'D' }, 141)
    expect([byLetter.installIn, pbInstall(laneSpec(byLetter, GS), 3).rows[2].cells[3].value]).toEqual([{ '2:D': 142 }, 142])
  })
  it('the PDF installer sheet: "Installer sheet · …", both views, the install heights table (a typed cell bold), its scale', () => {
    const o = apply(deep5(), { kind: 'cell', k: 0, col: 'B' }, 16)   // (pb-round4) line B (was the joint)
    const [sh] = buildPbElevationSheets([o], { gridSize: GS, paperW: 420, paperH: 297 })
    for (const w of ['Installer sheet · ', 'FRONT VIEW · LOAD · PICK face', 'SIDE VIEW · along a lane', 'data-pb-install-table', 'INSTALL HEIGHTS · top of beam from floor', 'data-typed="1"', 'Rounded to the 2″ hole pitch', '>16″<'])
      expect([w, sh.svg.includes(w)]).toEqual([w, true])
    expect(sh.svg).toMatch(/SCALE: [\d/-]+(&quot;|")=1'/)
  })
})

describe('(pb-round3 4) checks', () => {
  it('fits at every frame line with 4 in lift: a 56 in pallet in 60 in gaps less a 4 in beam fails, a 52 in fits', () => {
    expect(pbFitIssues(laneSpec(pb({ palletHIn: 52 }), GS), 3)).toEqual([])
    expect(pbFitIssues(laneSpec(pb({ palletHIn: 56 }), GS), 3).map(f => [f.k, f.need])).toEqual([[0, 60], [1, 60]])
  })
  it('the top of load: the rear (highest) beam + the pallet', () => {
    const s = laneSpec(deep5(), GS)
    expect(pbTopPallet(s, 3)).toBe(138 + 48)   // (pb-round4) line D, its post's centre 263 in from A's (was the rear face, 266)
  })
})

describe('(pb-round3 5) the Elevations tab\'s rack styles', () => {
  it('one row per push-back build and per other rack type, with the plan\'s names', () => {
    const a = pb({ id: 'a' }), b = pb({ id: 'b', x: 30 * GS }), c = { id: 'c', type: 'rack_cantilever', x: 0, y: 60 * GS, rotation: 0, ...cantNew(GS) }
    const st = rackStyles([a, b, c], null, GS)
    expect(st.map(x => [x.kind, x.type])).toEqual([['pushback', 'rack_pushback'], ['other', 'rack_cantilever']])
    expect(st[0].label).toMatch(/^Push-back \S+, \S+$/)
    expect(st[1].label).toMatch(/^Cantilever /)
  })
})
