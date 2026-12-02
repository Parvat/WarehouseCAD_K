// PB4_pushbackRound4.test.js — (pb-round4, docs/reports/pb-round4.md; design/pb-depth-layout.png, design/pb-plan-chain.png)
//   1  the fit message per level pair with its Fix (the next hole, one undo); the side view's ceiling at its real height;
//      a level that does not fit outlined red on that level only; the problem said in one line above the drawing
//   2  THE DEPTH CHAIN (racks/depthChain.js): its rules, the auto spacer, the max spacer warning, the target mismatch, the
//      default chains for 3 and 4 deep, Rebuild chain keeping edits until clicked, frame → mono-post, the letters; a rack
//      saved before reads the chain it has (the same depth and footprint)
//   3  a new push-back: 3 × 3 × 3, the project pallet, the default chain, hole pitch 2, rise 1/2
//   4  the plan's posts where the chain puts them
//   5  one install column per upright line with beams; a line switched off
//   6  the BOM from the chain
import { describe, it, expect } from 'vitest'
import { GS } from './fixtures'
import { laneNew, laneSpec, laneChange, laneResize } from '../../racks/laneEngine'
import { chainRuleError, chainDefault, chainSolve, chainIssues, chainEdit, chainUprights, chainSpans, chainTotal, chainFromPattern, letterOf } from '../../racks/depthChain'
import { pbElevationLayout, pbInstall, pbColumns, pbEditPatch, pbFitIssues } from '../../racks/pushbackElevation'
import { laneParts } from '../../racks/laneBom'
import { setupLines, STANDARD } from '../../racks/setups'
import { rackPushbackOps } from '../../render/rackOps'
import { checkLayout } from '../../utils/layoutCheck'
import { MHE_PROFILES } from '../../generate/columnCheck'
import { ELEV_PALETTE } from '../../utils/elevationDrawing'
import { doFix } from '../../utils/checkWords'

globalThis.document = globalThis.document || { getElementById: () => null }

const F = (v) => ({ t: 'frame', in: v }), S = (v, auto) => (auto ? { t: 'spacer', in: v, auto: true } : { t: 'spacer', in: v }), M = () => ({ t: 'mono', in: 0 })
const pb = (over = {}) => ({ id: 'pb1', type: 'rack_pushback', x: 0, y: 0, rotation: 0, ...laneNew('rack_pushback', GS), ...over })
const ch = (o, p) => ({ ...o, ...laneChange(o, p, GS) })
const inchOf = (px) => Math.round((px / GS) * 12 * 100) / 100
const show = (c) => c.map(p => p.t[0].toUpperCase() + p.in + (p.auto ? '*' : '')).join(' ')
const building = () => ({ id: 'fp', type: 'fp_rect', x: -200 * GS, y: -200 * GS, width: 400 * GS, height: 400 * GS, wallThicknessFt: 0.25, rotation: 0, fpVerts: [] })

describe('(pb-round4 2) the depth chain: its rules', () => {
  it('the front is a frame; the chain ends on an upright; two uprights are joined by a spacer; no two spacers in a row', () => {
    expect(chainRuleError([F(48), S(48), F(48)])).toBe(null)
    expect(chainRuleError([F(48), S(48), F(48), S(48), M()])).toBe(null)
    expect(chainRuleError([F(48), S(24), M(), S(24), F(48)])).toBe(null)
    expect(chainRuleError([M(), S(48), F(48)])).toMatch(/front must be a frame/)
    expect(chainRuleError([S(48), F(48)])).toMatch(/front must be a frame/)
    expect(chainRuleError([F(48), S(48)])).toMatch(/must end on a frame or a mono-post/)
    expect(chainRuleError([F(48), F(48)])).toMatch(/Put a spacer between the frame and the frame/)
    expect(chainRuleError([F(48), M()])).toMatch(/Put a spacer between the frame and the mono-post/)
    expect(chainRuleError([F(48), S(24), S(24), F(48)])).toMatch(/Two spacers in a row/)
    expect(chainRuleError([F(48), S(24, true), F(48), S(24, true), M()])).toMatch(/Only one spacer can be auto/)
    expect(chainRuleError([])).toMatch(/needs a frame/)
  })
  it('the letters: A, B, C … from the front, a frame two, a mono-post one; a frame "A–B", a mono-post "E"', () => {
    const c = [F(48), S(48), F(48), S(48), M()]
    expect(chainUprights(c).map(u => [u.letter, u.x, u.side])).toEqual([['A', 0, 'front'], ['B', 48, 'back'], ['C', 96, 'front'], ['D', 144, 'back'], ['E', 192, 'mono']])
    expect(chainSpans(c).map(s => s.letters)).toEqual(['A–B', '', 'C–D', '', 'E'])
    expect([letterOf(0), letterOf(25), letterOf(26)]).toEqual(['A', 'Z', 'AA'])
  })
})

describe('(pb-round4 2) the default chains, the auto spacer, the warnings', () => {
  it('3 deep (144 in): Frame 48 – Spacer 48 (auto) – Frame 48; 4 deep (192 in): Frame 48 – Spacer 48 – Frame 48 – Spacer 48 (auto) – Mono-post', () => {
    expect(show(chainDefault(144))).toBe('F48 S48* F48')
    expect(show(chainDefault(192))).toBe('F48 S48 F48 S48* M0')
    for (const t of [96, 144, 192, 240, 288, 130]) {
      const c = chainDefault(t)
      expect([t, chainRuleError(c), chainTotal(c), Math.max(...c.filter(p => p.t === 'spacer').map(p => p.in))]).toEqual([t, null, t, Math.max(...c.filter(p => p.t === 'spacer').map(p => p.in))])
      expect(c.filter(p => p.t === 'spacer').every(p => p.in <= 48)).toBe(true)
    }
  })
  it('editing a frame recalculates the auto spacer: first frame 48 → 42, the auto spacer 48 → 54 (the footprint stays 144 in)', () => {
    const o = pb(), s = laneSpec(o, GS)
    const t = ch(o, { depthChain: chainEdit.size(s.chain, 0, 42) })
    expect([show(t.depthChain), inchOf(t.height), t.chainEdited]).toEqual(['F42 S54* F48', 144, true])
  })
  it('typing into the auto spacer turns its auto off and keeps the number', () => {
    const o = pb(), s = laneSpec(o, GS)
    expect(show(chainEdit.size(s.chain, 1, 40))).toBe('F48 S40 F48')
    const t = ch(o, { depthChain: chainEdit.size(s.chain, 1, 40) })
    expect([show(t.depthChain), inchOf(t.height)]).toEqual(['F48 S40 F48', 136])
  })
  it('a spacer over the max: "Spacer 60 in is longer than the 48 in max. Fix: use 48 in frames, or add a mono-post or a frame"', () => {
    const c = chainSolve([F(42), S(0, true), F(42)], 144)
    expect(show(c)).toBe('F42 S60* F42')
    expect(chainIssues(c, { targetIn: 144, deep: 3, maxSpacerIn: 48 })).toEqual([{ code: 'spacer-max', text: 'Spacer 60 in is longer than the 48 in max.', fix: 'use 48 in frames, or add a mono-post or a frame' }])
  })
  it('a chain that does not add up: "Chain is 138 in, needs 144 in for 3 pallets", with the fix', () => {
    const [i] = chainIssues([F(42), S(48), F(48)], { targetIn: 144, deep: 3, maxSpacerIn: 48 })
    expect([i.code, i.short, i.text, i.fix]).toEqual(['target', true, 'Chain is 138 in, needs 144 in for 3 pallets.', 'lengthen the last spacer to 54 in, or rebuild the chain'])
  })
  it('Deep changed: an unedited chain is rebuilt; an edited one is kept (Chain is 144 in, needs 192 in) until Rebuild chain', () => {
    const o = pb()
    const d4 = ch(o, { deep: 4 })
    expect([show(d4.depthChain), inchOf(d4.height), d4.chainEdited]).toEqual(['F48 S48 F48 S48* M0', 192, false])
    const edited = ch(o, { depthChain: chainEdit.size(laneSpec(o, GS).chain, 0, 42) })
    const kept = ch(edited, { deep: 4 }), ks = laneSpec(kept, GS)
    expect([show(ks.chain), inchOf(kept.height), ks.chainEdited]).toEqual(['F42 S54* F48', 144, true])
    expect(chainIssues(ks.chain, { targetIn: ks.targetIn, deep: 4, maxSpacerIn: 48 }).map(i => i.text)).toEqual(['Spacer 54 in is longer than the 48 in max.', 'Chain is 144 in, needs 192 in for 4 pallets.'])
    const rebuilt = ch(kept, { rebuildChain: true })
    expect([show(rebuilt.depthChain), inchOf(rebuilt.height), rebuilt.chainEdited]).toEqual(['F48 S48 F48 S48* M0', 192, false])
  })
  it('the pallet depth changed rebuilds an unedited chain too (3 × 42 = 126 in)', () => {
    const t = ch(pb(), { palletDIn: 42 })
    expect([show(t.depthChain), inchOf(t.height)]).toEqual(['F48 S30* F48', 126])
  })
  it('the depth handle: whole pallets; the chain rebuilt with them', () => {
    const o = pb(), r = laneResize(o, 'tc', 0, -((48 / 12) * GS), GS)
    expect([r.palletDeep, inchOf(r.height), show(r.depthChain)]).toEqual([4, 192, 'F48 S48 F48 S48* M0'])
  })
  it('type change: the back frame to a mono-post — the auto spacer refills (96 in, over the max: said)', () => {
    const o = pb(), s = laneSpec(o, GS)
    const next = chainEdit.type(s.chain, 2, 'mono')
    expect(chainRuleError(next)).toBe(null)
    const t = ch(o, { depthChain: next })
    expect([show(t.depthChain), inchOf(t.height), chainUprights(t.depthChain).map(u => u.letter).join('')]).toEqual(['F48 S96* M0', 144, 'ABC'])
    expect(chainRuleError(chainEdit.type(s.chain, 0, 'mono'))).toMatch(/front must be a frame/)   // not applied: the card keeps it as a draft
  })
  it('+ Frame / + Mono-post at the back come with their joining spacer, the auto staying the last spacer; + Spacer alone breaks a rule (a draft)', () => {
    const c = [F(48), S(48, true), F(48)]
    expect(show(chainEdit.add(c, 'mono'))).toBe('F48 S48 F48 S48* M0')
    expect(show(chainEdit.add(c, 'frame'))).toBe('F48 S48 F48 S48* F48')
    expect(chainRuleError(chainEdit.add(c, 'spacer'))).toMatch(/must end on/)
    expect(show(chainEdit.move([F(48), S(30), M(), S(40), F(48)], 3, 1))).toBe('F48 S40 S30 M0 F48')
  })
  it('a saved pattern (Use as default) builds the next rack: its parts, the auto refilled to the new target', () => {
    expect(show(chainFromPattern([F(42), S(60, true), F(42)], 144))).toBe('F42 S60* F42')
    expect(show(chainFromPattern([F(42), S(60, true), F(42)], 192))).toBe('F42 S108* F42')
    expect(show(chainFromPattern(null, 144))).toBe('F48 S48* F48')
  })
})

describe('(pb-round4 2) a push-back saved before the chain', () => {
  // pb-round3's new rack: 3 lanes × 4 deep, two frames of 2 × 52 in joined by a 6 in spacer — 214 in
  const pre4 = () => { const { depthChain, frameDIn, maxSpacerIn, holePitchIn, risePerFtIn, palletHIn, ...o } = laneNew('rack_pushback', GS); return { id: 'old', type: 'rack_pushback', x: 0, y: 0, ...o, palletDeep: 4, height: ((4 * 52 + 6) / 12) * GS } }
  it('reads the chain it has: Frame 104 – Spacer 6 – Frame 104, the same depth and footprint; nothing written on load', () => {
    const o = pre4(), s = laneSpec(o, GS)
    expect([show(s.chain), s.depthIn, s.chainOwn, inchOf(o.height)]).toEqual(['F104 S6 F104', 214, false, 214])
    const t = ch(o, { lanes: 4 })
    expect([t.depthChain, inchOf(t.height)]).toEqual([undefined, 214])
  })
  it('the card says it does not add up with its pallets (214 in, needs 192 in) — Rebuild chain makes the default one', () => {
    const s = laneSpec(pre4(), GS)
    expect(chainIssues(s.chain, { targetIn: s.targetIn, deep: s.deep, maxSpacerIn: s.maxSpacerIn }).map(i => [i.code, i.short])).toEqual([['target', false]])
    const r = ch(pre4(), { rebuildChain: true })
    expect([show(r.depthChain), inchOf(r.height)]).toEqual(['F48 S48 F48 S48* M0', 192])
  })
})

describe('(pb-round4 3) the first drop', () => {
  it('3 lanes × 3 deep × 3 levels, 48 × 40 pallets, the default chain, hole pitch 2, rise 1/2', () => {
    const n = laneNew('rack_pushback', GS)
    expect([n.lanes, n.palletDeep, n.levels, n.palletDIn, n.palletWIn, n.palletHIn, show(n.depthChain), n.holePitchIn, n.risePerFtIn, inchOf(n.height), n.frameDIn, n.maxSpacerIn])
      .toEqual([3, 3, 3, 48, 40, 48, 'F48 S48* F48', 2, 0.5, 144, 48, 48])
  })
  it('the project pallet and the dealer\'s defaults: 42 × 42 pallets, a saved pattern', () => {
    const n = laneNew('rack_pushback', GS, { pallet: { faceIn: 42, depthIn: 42, heightIn: 54 }, pb: { frameIn: 42, maxSpacerIn: 48, pattern: [F(42), S(0, true), F(42)] } })
    expect([n.palletDIn, n.palletWIn, n.palletHIn, show(n.depthChain), inchOf(n.height), n.frameDIn]).toEqual([42, 42, 54, 'F42 S42* F42', 126, 42])
  })
})

describe('(pb-round4 1) fit, the ceiling, the message', () => {
  it('Check per level pair: "level 1 to 2: 56 in clear (60 in gap minus 4 in beam), needs 58 in (54 in pallet + 4 in lift)" — Fix: "raise level 2 to 70 in"; the button raises it, the levels above keep their gaps', () => {
    const o = pb({ parentId: 'fp', palletHIn: 54 })
    const w = checkLayout([building(), o], { gridSize: GS, profile: MHE_PROFILES.reach }).warnings.filter(x => x.kind === 'pb-fit')
    expect(w[0].text).toMatch(/^P1 level 1 to 2: 56 in clear \(60 in gap minus 4 in beam\), needs 58 in \(54 in pallet \+ 4 in lift\) — Fix: raise level 2 to 70 in\.$/)
    let objs = [building(), o]
    const store = { getState: () => ({ objects: objs, commitObjectUpdate: (id, p) => { objs = objs.map(q => (q.id === id ? { ...q, ...p } : q)) } }) }
    expect(doFix(store, w[0].fixAction)).toBe(true)
    const s = laneSpec(objs[1], GS)
    expect([s.gapsIn, pbInstall(s, 3).rows.map(r => r.cells[0].value)]).toEqual([[62, 60], [8, 70, 130]])
  })
  it('the next hole: a 3 in pitch rounds level 2 up to 72', () => {
    const f = pbFitIssues(laneSpec(pb({ palletHIn: 54, holePitchIn: 3 }), GS), 3)
    expect(f[0].raiseTo).toBe(72)
  })
  it('the side view: the ceiling line and band at the real ceiling height (156 in), the same as the front view', () => {
    const d = pbElevationLayout(pb(), { gridSize: GS, levels: 3, box: { w: 1000, h: 500 }, view: 'both', building: { clearHeightIn: 156, sprinklerIn: null } })
    const floor = Math.max(...d.items.filter(i => i.tag === 'ground').map(i => i.y1))
    const lines = d.items.filter(i => i.tag === 'clear')
    expect(lines.length).toBe(2)
    for (const l of lines) expect(Math.round((floor - l.y1) / d.s)).toBe(156)
    const sideOnly = pbElevationLayout(pb(), { gridSize: GS, levels: 3, box: { w: 400, h: 500 }, view: 'side', building: { clearHeightIn: 156, sprinklerIn: null } })
    const f2 = sideOnly.items.find(i => i.tag === 'ground').y1, c2 = sideOnly.items.find(i => i.tag === 'clear')
    expect(Math.round((f2 - c2.y1) / sideOnly.s)).toBe(156)
    // drawn over the rack (after it), so it reads where it cuts the frame
    expect(d.items.indexOf(lines[0])).toBeGreaterThan(d.items.findIndex(i => i.tag === 'pb-side-pallet'))
  })
  it('pallets above the ceiling: red outlines in the side view too; a level that does not fit: red on that level only', () => {
    const d = pbElevationLayout(pb({ palletHIn: 54 }), { gridSize: GS, levels: 3, box: { w: 1000, h: 500 }, view: 'both', building: { clearHeightIn: 400, sprinklerIn: null } })
    const red = (tag) => d.items.filter(i => i.tag === tag && i.stroke === ELEV_PALETTE.red)
    expect([d.fit.map(f => f.k), red('pb-front-pallet').length, red('pb-side-pallet').length]).toEqual([[0, 1], 6, 6])   // levels 1 and 2 (3 lanes front; 3 deep side)
    const t = pbElevationLayout(pb({ palletHIn: 50 }), { gridSize: GS, levels: 3, box: { w: 1000, h: 500 }, view: 'side', building: { clearHeightIn: 156, sprinklerIn: null } })
    expect([t.fit.length, t.topIssue, t.items.filter(i => i.tag === 'pb-side-pallet' && i.stroke === ELEV_PALETTE.red).length]).toEqual([0, 'clear', 3])   // the top level only
  })
  it('the problem in ONE line above the drawing, never on the pallets', () => {
    const d = pbElevationLayout(pb({ palletHIn: 54 }), { gridSize: GS, levels: 3, box: { w: 320, h: 500 }, view: 'front', building: { clearHeightIn: 156, sprinklerIn: null } })
    const m = d.items.filter(i => i.tag === 'pb-message')
    expect(m.map(i => i.s)).toEqual(['Above the ceiling · Levels 1 to 2, 2 to 3 don\'t fit'])
    const topPallet = Math.min(...d.items.filter(i => i.tag === 'pb-front-pallet').map(i => i.y))
    expect(m[0].y).toBeLessThan(topPallet)
  })
})

describe('(pb-round4 4) the plan follows the chain', () => {
  it('a post at every upright line across every post line; a frame a thick bar over its depth; a spacer a thin line', () => {
    const o = pb({ x: 0, y: 0 }), ops = rackPushbackOps(o, GS), k = GS / 12, h = o.height
    const posts = ops.find(op => op.name === 'pb-posts').rects, bars = ops.find(op => op.name === 'lane-posts').rects, sp = ops.find(op => op.name === 'pb-spacers')
    expect(posts.length).toBe(4 * 4)   // 4 post lines across × A–D
    const ys = [...new Set(posts.map(r => Math.round(((h - (r.y + r.h / 2)) / k) * 10) / 10))].sort((a, b) => a - b)
    const ps = posts[0].h / k / 2
    expect(ys).toEqual([ps, 48, 96, 144 - ps].map(v => Math.round(v * 10) / 10))   // A at the front face, B 48, C 96, D at the back face
    expect(bars.length).toBe(4 * 2)
    expect(bars.map(b => Math.round(b.h / k))).toEqual(Array(8).fill(48))
    expect(sp.segs.length / 4).toBe(4)   // one spacer on each of the 4 post lines
    expect(ops.some(op => op.op === 'text' && /^[A-D]$/.test(op.text))).toBe(false)   // no letters on the plan
  })
  it('a mono-post: a single post, no bar', () => {
    const o = ch(pb(), { deep: 4 }), ops = rackPushbackOps(o, GS)
    expect([ops.find(op => op.name === 'pb-posts').rects.length, ops.find(op => op.name === 'lane-posts').rects.length]).toEqual([4 * 5, 4 * 2])
  })
})

describe('(pb-round4 5) install heights per upright line', () => {
  it('one column per upright line (A–D), the mockup\'s numbers: 8 10 12 14 · 68 70 72 74 · 128 130 132 134', () => {
    const s = laneSpec(pb(), GS), ins = pbInstall(s, 3)
    expect(pbColumns(s).map(c => c.label)).toEqual(['A', 'B', 'C', 'D'])
    expect(ins.rows.map(r => r.cells.map(c => c.value))).toEqual([[8, 10, 12, 14], [68, 70, 72, 74], [128, 130, 132, 134]])
  })
  it('a line switched off: no column, no beam end-on in the side view, its beams off the BOM (one undo: one patch)', () => {
    const o = ch(pb(), { beamsOff: ['B'] }), s = laneSpec(o, GS)
    expect([o.beamsOff, s.beamLines, pbColumns(s).map(c => c.key)]).toEqual([['B'], ['A', 'C', 'D'], ['A', 'C', 'D']])
    const d = pbElevationLayout(o, { gridSize: GS, levels: 3, box: { w: 400, h: 500 }, view: 'side' })
    expect(d.items.filter(i => i.tag === 'pb-side-beam').length).toBe(3 * 3)
    expect(laneParts(o, 3, GS).find(p => p.part === 'Beam').qty).toBe(3 * 3 * 3)
    expect(ch(o, { beamsOff: [] }).beamsOff).toBe(undefined)
  })
  it('the side view: letters under the floor, a depth per part typed by a click (the auto spacer typed: auto off)', () => {
    const o = pb(), d = pbElevationLayout(o, { gridSize: GS, levels: 3, box: { w: 400, h: 500 }, view: 'side' })
    expect(d.items.filter(i => i.tag === 'pb-letter').map(i => i.s)).toEqual(['A', 'B', 'C', 'D'])
    const parts = d.items.filter(i => i.edit?.kind === 'part')
    expect(parts.map(i => [i.s, i.edit.i])).toEqual([['48″', 0], ['48″', 1], ['48″', 2]])
    const t = ch(o, pbEditPatch(o, { kind: 'part', i: 0 }, 42, GS))
    expect(show(t.depthChain)).toBe('F42 S54* F48')
    const u = ch(o, pbEditPatch(o, { kind: 'part', i: 1 }, 40, GS))
    expect(show(u.depthChain)).toBe('F48 S40 F48')
  })
})

describe('(pb-round4 6) the BOM from the chain', () => {
  it('frames by depth (P each), mono-posts by height (P each), spacers by length (P × J each), beams L × V × lines, anchors 2 per upright foot', () => {
    const o = ch(pb(), { deep: 4 })   // F48 S48 F48 S48 M: 2 frames, 1 mono-post, 2 spacers, 5 lines
    const p = laneParts(o, 3, GS).map(q => [q.part, q.size, q.qty])
    expect(p).toEqual([
      ['Upright frame', '15 ft 8 in × 4 ft', 4 * 2],
      ['Mono-post', '15 ft 8 in', 4 * 1],
      ['Row spacer', '48 in', 4 * 2 * 2],
      ['Beam', '46 in', 3 * 3 * 5],
      ['Rail set', '4 deep', 9],
      ['Cart', '', 3 * 9],
      ['Entry guide', '', 6],
      ['Anchor', '', 2 * 4 * 5],
    ])
  })
  it('the Standard setup gives the same lines', () => {
    const o = ch(pb(), { deep: 4 })
    const std = setupLines(STANDARD.rack_pushback, o, { gridSize: GS, levels: 3 }).filter(l => l.qty > 0).map(l => [l.part, l.size, l.qty])
    const sum = (rows) => { const m = new Map(); for (const [a, b, c] of rows) m.set(a + '|' + b, (m.get(a + '|' + b) || 0) + c); return [...m].sort() }
    expect(sum(std)).toEqual(sum(laneParts(o, 3, GS).map(q => [q.part, q.size, q.qty])))
  })
})
