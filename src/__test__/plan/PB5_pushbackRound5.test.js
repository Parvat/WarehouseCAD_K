// PB5_pushbackRound5.test.js — (pb-round5, docs/reports/pb-round5.md)
//   1  pallets keep their real size: a push-back's own chain shorter than its pallets — each slot the pallet's real depth
//      from the front, one past the chain's back short (a red X, off usable), its part past the rack not drawn; the head and
//      the plan's badge "18 of 27 PAL usable"; the side view the same (a short pallet outlined red)
//   2  Deep (or the pallet depth) changed rebuilds the chain at once, an edited one too; "Chain rebuilt for 6 deep." until
//      the next edit
//   3  Deep 2 to 6 (the card's note: REG-pb5-deep)
import { describe, it, expect } from 'vitest'
import { GS } from './fixtures'
import { laneNew, laneSpec, laneChange, pbFitDeep, pbShortDeep } from '../../racks/laneEngine'
import { chainTotal } from '../../racks/depthChain'
import { pbElevationLayout } from '../../racks/pushbackElevation'
import { rackPushbackOps } from '../../render/rackOps'
import { coverLost, chainShortMarks } from '../../generate/coverLost'
import { usableCapacity, rackPositionsLost } from '../../generate/usableCapacity'
import { laneHeadline } from '../../studio/LaneCard'
import { ELEV_PALETTE } from '../../utils/elevationDrawing'

globalThis.document = globalThis.document || { getElementById: () => null }

const F = (v) => ({ t: 'frame', in: v }), S = (v, auto) => (auto ? { t: 'spacer', in: v, auto: true } : { t: 'spacer', in: v })
const pb = (over = {}) => ({ id: 'pb1', type: 'rack_pushback', x: 0, y: 0, rotation: 0, ...laneNew('rack_pushback', GS), ...over })
const ch = (o, p) => ({ ...o, ...laneChange(o, p, GS) })
const k = GS / 12, inchOf = (px) => Math.round((px / k) * 100) / 100
const show = (c) => c.map(p => p.t[0].toUpperCase() + p.in + (p.auto ? '*' : '')).join(' ')
// a chain of 138 in (Frame 42 – Spacer 48 – Frame 48, no auto spacer) holding 3 pallets of 48 in
const short138 = (over = {}) => ch(pb(over), { depthChain: [F(42), S(48), F(48)] })

describe('(pb-round5 1) pallets keep their real size', () => {
  it('a 138 in chain with 3 pallets of 48 in: the rack is 138 in deep; per lane 2 good slots at 48 in and 1 short slot with an X', () => {
    const o = short138(), s = laneSpec(o, GS)
    expect([chainTotal(s.chain), inchOf(o.height), pbFitDeep(s), pbShortDeep(s)]).toEqual([138, 138, 2, 1])
    const slots = rackPushbackOps(o, GS).find(op => op.op === 'slots').rects
    const good = slots.filter(r => !r.short), short = slots.filter(r => r.short)
    expect([good.length, short.length]).toEqual([3 * 2, 3 * 1])
    // a good slot: the real pallet depth less the slot inset each side (48 − 2 × 3), from the front (the bottom)
    expect([...new Set(good.map(r => inchOf(r.h)))]).toEqual([42])
    expect([...new Set(good.map(r => inchOf(o.y + o.height - (r.y + r.h))))].sort((a, b) => a - b)).toEqual([3, 51])
    // (pb-round6 2) the short slot whole, 96 to 144 in from the front: 6 in past the back (was: cut at it, 36 in left)
    expect([...new Set(short.map(r => [inchOf(r.y - o.y), inchOf(r.h)].join(',')))]).toEqual(['-6,48'])
    // its red X: one per lane, inside the slot
    const marks = chainShortMarks([o], GS)
    expect(marks.length).toBe(3)
    for (const m of marks) expect(short.some(r => Math.abs(r.x - m.x) < 1e-6 && Math.abs(r.y - m.y) < 1e-6 && Math.abs(r.h - m.h) < 1e-6)).toBe(true)
  })
  it('the short positions come off usable: 3 lanes × 3 levels × 1 = 9 — "18 of 27 PAL usable" on the card head', () => {
    const o = short138()
    const c = coverLost([o], { gridSize: GS })
    expect([c.total, c.byRack.get('pb1'), c.list]).toEqual([9, 9, [{ rackId: 'pb1', n: 9, reason: 'chain' }]])
    const u = usableCapacity([o], { gridSize: GS, check: null })
    expect([u.gross, u.usable]).toEqual([27, 18])
    expect(laneHeadline(o, { tag: 'P1', levels: 3, pal: 27, lost: rackPositionsLost('pb1', [o], { gridSize: GS, check: null }) })).toBe('P1 · 3 lanes × 3 deep × 3 levels · 18 of 27 PAL usable')
    expect(laneHeadline(pb(), { tag: 'P1', levels: 3, pal: 27 })).toBe('P1 · 3 lanes × 3 deep × 3 levels · 27 PAL')   // all fit: as before
  })
  it('6 pallets in a 138 in chain: each still 48 in (never squeezed to 23 in); 2 fit, (pb-round6 2) the other 4 drawn whole past the back (was: cut, or not drawn)', () => {
    const o = pb({ palletDeep: 6, depthChain: [F(42), S(48), F(48)], height: (138 / 12) * GS }), s = laneSpec(o, GS)
    expect([pbFitDeep(s), pbShortDeep(s)]).toEqual([2, 4])
    const slots = rackPushbackOps(o, GS).find(op => op.op === 'slots').rects
    expect([slots.filter(r => !r.short).length, slots.filter(r => r.short).length]).toEqual([6, 12])
    expect(Math.max(...slots.filter(r => !r.short).map(r => inchOf(r.h)))).toBe(42)
    expect(inchOf(o.y - Math.min(...slots.map(r => r.y)))).toBe(6 * 48 - 138)   // the last one's real place
    expect(coverLost([o], { gridSize: GS }).total).toBe(3 * 3 * 4)
  })
  it('a chain that holds its pallets, and a rack saved before the chain: no X, nothing off usable (as before)', () => {
    for (const o of [pb(), pb({ depthChain: undefined, palletDeep: 4, stationIn: 52, spacerIn: 6, maxPerFrame: 3, height: (214 / 12) * GS })]) {
      expect(pbShortDeep(laneSpec(o, GS))).toBe(0)
      expect(rackPushbackOps(o, GS).find(op => op.op === 'slots').rects.some(r => r.short)).toBe(false)
      expect([chainShortMarks([o], GS).length, coverLost([o], { gridSize: GS }).total]).toEqual([0, 0])
    }
  })
  it('the side view: the pallets keep their size from the front; the one past the chain outlined red, (pb-round6 2) whole, hanging past the back (was: cut at it)', () => {
    const d = pbElevationLayout(short138(), { gridSize: GS, levels: 3, box: { w: 1000, h: 500 }, view: 'side', building: { clearHeightIn: 400, sprinklerIn: null } })
    const good = d.items.filter(i => i.tag === 'pb-side-pallet'), bad = d.items.filter(i => i.tag === 'pb-side-pallet-short')
    expect([good.length, bad.length]).toEqual([3 * 2, 3])
    expect(good.every(i => i.stroke !== ELEV_PALETTE.red)).toBe(true)
    expect(bad.every(i => i.stroke === ELEV_PALETTE.red)).toBe(true)
    const w = (i) => Math.round(i.w * 100) / 100
    expect(w(bad[0]) / w(good[0])).toBeCloseTo(1, 2)
  })
})

describe('(pb-round5 2) changing Deep rebuilds the chain', () => {
  it('6 deep rebuilds the chain to 288 in — an edited one too — and says "Chain rebuilt for 6 deep."', () => {
    const o = short138(), t = ch(o, { deep: 6 }), s = laneSpec(t, GS)
    expect([chainTotal(s.chain), inchOf(t.height), t.palletDeep, t.chainEdited, t.chainRebuilt, pbShortDeep(s)]).toEqual([288, 288, 6, false, 6, 0])
    expect(show(s.chain)).toBe('F48 S48 F48 S48 F48 S48* M0')   // the default chain (pb-round4): it ends on a mono-post
  })
  it('the pallet depth changed rebuilds it too; the note clears on the next edit', () => {
    const t = ch(short138(), { palletDIn: 42 })
    expect([chainTotal(laneSpec(t, GS).chain), t.chainRebuilt]).toEqual([126, 3])
    const next = ch(t, { levels: 4 })
    expect('chainRebuilt' in next && next.chainRebuilt === undefined).toBe(true)
  })
  it('(pb-round6 1) a rack saved before the chain rebuilds it too on a Deep or pallet depth change, with the note (was: it kept deriving its frames)', () => {
    const old = pb({ depthChain: undefined, palletDeep: 4, stationIn: 52, spacerIn: 6, maxPerFrame: 3, height: (214 / 12) * GS })
    const t = ch(old, { deep: 5 }), s = laneSpec(t, GS)
    expect([t.depthChain, s.chainOwn, inchOf(t.height), t.chainRebuilt, pbShortDeep(s)]).toEqual([t.depthChain, true, 240, 5, 0])
    expect(show(t.depthChain)).toBe('F48 S48 F48 S48* F48')
    const p = ch(old, { palletDIn: 40 })
    expect([inchOf(p.height), p.chainRebuilt]).toEqual([160, 4])
    // any other edit keeps its frames and its size
    const l = ch(old, { lanes: 4 })
    expect([l.depthChain, inchOf(l.height), l.chainRebuilt]).toEqual([undefined, 214, undefined])
  })
  it('Rebuild chain stays for a chain that does not add up for another reason (no note)', () => {
    const t = ch(short138(), { rebuildChain: true })
    expect([chainTotal(laneSpec(t, GS).chain), t.chainRebuilt]).toEqual([144, undefined])
  })
})
