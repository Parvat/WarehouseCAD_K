// PB6_pushbackRound6.test.js — (pb-round6, docs/reports/pb-round6.md)
//   1  a push-back saved before the depth chain rebuilds its chain on a Deep or pallet depth change (also PB5, PF)
//   2  a pallet that does not fit is drawn whole, hanging past the back, with a full X and "overhangs 6"" — plan and side view;
//      the part past the back is selected and grabbed with the rack; the rack itself stays the chain's depth
//   3  one usable number: the card head's and the plan badge's losses are the layout total's
//   4  Max deep: a dealer setting, saved with Use as default
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { GS } from './fixtures'
import { laneNew, laneSpec, laneChange, laneResize } from '../../racks/laneEngine'
import { pbOverhangIn, overhangBox, onOverhang, withOverhang, overhangWords } from '../../racks/pbOverhang'
import { pbElevationLayout } from '../../racks/pushbackElevation'
import { cleanPbDefaults, pbDefaultsNow } from '../../racks/pbDefaults'
import { rackPushbackOps } from '../../render/rackOps'
import { overlapOps } from '../../render/overlapOps'
import { problemMarkers, problemMarkOps } from '../../render/problemMarks'
import { chipSolids } from '../../render/labelOps'
import { coverLost, chainShortMarks } from '../../generate/coverLost'
import { usableCapacity, rackPositionsLost } from '../../generate/usableCapacity'
import { hitTest } from '../../canvas2/hitTest'
import { objectsInMarquee } from '../../canvas2/selection'
import { computeHandleLayout } from '../../canvas2/handleGeometry'
import { laneHeadline } from '../../studio/LaneCard'
import { palWords } from '../../utils/palWords'

globalThis.document = globalThis.document || { getElementById: () => null }
const F = (v) => ({ t: 'frame', in: v }), S = (v) => ({ t: 'spacer', in: v })
const px = (v) => (v / 12) * GS, inchOf = (v) => Math.round((v / GS) * 12 * 100) / 100
const pb = (over = {}) => ({ id: 'pb1', type: 'rack_pushback', x: 1000, y: 1000, rotation: 0, ...laneNew('rack_pushback', GS), ...over })
const ch = (o, p) => ({ ...o, ...laneChange(o, p, GS) })
const short138 = (over = {}) => ch(pb(over), { depthChain: [F(42), S(48), F(48)] })
const load = (name) => JSON.parse(readFileSync(new URL(`./handCheck/${name}.wcad`, import.meta.url), 'utf8')).objects

describe('(pb-round6 1) old push-backs rebuild their chain', () => {
  it('lane-push\'s saved push-backs: a Deep change gives each deep × its pallet depth, with the note; every other edit keeps its size', () => {
    const list = load('lane-push').filter(o => o.type === 'rack_pushback')
    expect(list.length).toBeGreaterThan(0)
    for (const o of list) {
      const s = laneSpec(o, GS), D = s.deep === 5 ? 4 : 5, t = ch(o, { deep: D })
      expect([inchOf(t.height), t.chainRebuilt, laneSpec(t, GS).chainOwn]).toEqual([D * s.palletDIn, D, true])
      expect(ch(o, { levels: s.levels + 1 }).height).toBe(o.height)
    }
  })
})

describe('(pb-round6 2) a pallet that does not fit is drawn whole', () => {
  it('a 138 in chain with 3 pallets of 48 in: the back slot whole, overhanging 6 in, with a full X; the rack 138 in deep', () => {
    const o = short138(), ops = rackPushbackOps(o, GS), short = ops.find(p => p.op === 'slots').rects.filter(r => r.short)
    expect([inchOf(o.height), pbOverhangIn(o, GS), overhangWords(o, GS)]).toEqual([138, 6, 'overhangs 6"'])
    expect(short.length).toBe(3)
    for (const r of short) expect([inchOf(r.h), inchOf(o.y - r.y)]).toEqual([48, 6])   // the pallet's exact depth, 6 in past the back
    // the posts stay on the rack
    for (const n of ['pb-posts', 'lane-posts']) for (const r of ops.find(p => p.name === n).rects) expect(r.y).toBeGreaterThanOrEqual(o.y - 1e-6)
    // the X: corner to corner of the whole slot, 1.5 wide
    const m = chainShortMarks([o], GS), x = overlapOps(m.slice(0, 1), 1.5)
    expect(m.map(q => inchOf(q.h))).toEqual([48, 48, 48])
    expect([x.length, x[0].strokeWidth, x[0].points[1], x[0].points[3]]).toEqual([2, 1.5, m[0].y + 1.5, m[0].y + m[0].h - 1.5])
  })
  it('turned 90°, 180°, 270°: the overhang is at the rack\'s own back; the note beside it, off the rack and off what stands there', () => {
    for (const rotation of [0, 90, 180, 270]) {
      const o = short138({ rotation }), b = overhangBox(o, GS)
      expect([inchOf(Math.min(b.w, b.h)), inchOf(Math.max(b.w, b.h))]).toEqual([6, inchOf(o.width)])
      const m = problemMarkers([o], { gridSize: GS }).filter(q => q.key === 'pb-chain:pb1')
      expect(m.map(q => q.text)).toEqual(['overhangs 6"'])
      const solids = chipSolids([o], GS), n = solids.length, box = (r) => ({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h })
      const r = box(problemMarkOps(m[0], 0.4, solids, 0.4).find(p => p.op === 'rect'))
      for (const q of [...solids.slice(0, n), b].map(box)) expect(Math.min(r.x1, q.x1) - Math.max(r.x0, q.x0) > 0.5 && Math.min(r.y1, q.y1) - Math.max(r.y0, q.y0) > 0.5).toBe(false)
    }
  })
  it('the overhang is in the selection box, clicked and box-selected as the rack; a rack truly standing there wins', () => {
    const o = short138(), L = [], at = [o.x + o.width / 2, o.y - px(3)]
    expect(withOverhang(o, { x: o.x, y: o.y, width: o.width, height: o.height }, GS)).toEqual({ x: o.x, y: o.y - px(6), width: o.width, height: o.height + px(6) })
    expect(onOverhang(o, ...at, GS)).toBe(true)
    expect(hitTest([o], L, ...at, 1, GS)).toBe('pb1')
    expect(objectsInMarquee([o], { x: o.x, y: o.y - px(5), width: 10, height: px(2) })).toEqual(['pb1'])
    expect(computeHandleLayout(o, 1).positions.tl.y).toBeCloseTo(o.y - px(6) - 6, 5)
    const back = { ...pb({ id: 'pb2' }), y: o.y - pb().height }
    expect([hitTest([o, back], L, ...at, 1, GS), hitTest([back, o], L, ...at, 1, GS)]).toEqual(['pb2', 'pb2'])
    // a rack whose pallets fit: as before
    expect([overhangBox(pb(), GS), overhangWords(pb(), GS), hitTest([pb()], L, at[0], 1000 - px(5), 20, GS)]).toEqual([null, null, null])
  })
  it('the side view: the pallet whole, past the back, outlined red, the same note; the depth still 138 in', () => {
    const d = pbElevationLayout(short138(), { gridSize: GS, levels: 3, box: { w: 1000, h: 500 }, view: 'side' })
    const good = d.items.filter(i => i.tag === 'pb-side-pallet'), bad = d.items.filter(i => i.tag === 'pb-side-pallet-short')
    expect([good.length, bad.length, d.depthIn]).toEqual([6, 3, 138])
    for (const b of bad) expect(b.w).toBeCloseTo(good[0].w, 6)
    expect(d.items.filter(i => i.tag === 'pb-overhang').map(i => i.s)).toEqual(['overhangs 6"'])
    const right = Math.max(...d.items.filter(i => i.t === 'rect').map(i => i.x + i.w))
    expect(right).toBeLessThan(1000)
  })
})

describe('(pb-round6 3) one usable number', () => {
  it('past the chain and under a zone kept with Keep: the head\'s lost is the layout\'s', () => {
    const o = short138(), zone = { id: 'z', type: 'zone_staging', x: o.x, y: o.y + o.height - px(40), width: px(40), height: px(20), rotation: 0 }
    const all = [o, zone], lost = rackPositionsLost('pb1', all, { gridSize: GS, check: null }), u = usableCapacity(all, { gridSize: GS, check: null })
    expect([u.gross, lost, u.gross - u.usable]).toEqual([27, 12, 12])   // 9 past the chain + 3 levels under the zone
    expect(laneHeadline(o, { tag: 'P1', levels: 3, pal: 27, lost })).toBe('P1 · 3 lanes × 3 deep × 3 levels · 15 of 27 PAL usable')
  })
  it('a short face aisle: every position lost, the same number', () => {
    const o = pb(), wall = { ...pb({ id: 'pb2' }), y: o.y + o.height + px(48), rotation: 180 }, all = [o, wall]
    const lost = rackPositionsLost('pb1', all, { gridSize: GS, check: null })
    expect([lost, coverLost(all, { gridSize: GS }).byRack.get('pb1')]).toEqual([27, 27])
    expect(palWords(27, lost)).toBe('0 of 27 PAL usable')
  })
  it('nothing lost: "27 PAL"', () => expect(palWords(27, 0)).toBe('27 PAL'))
})

describe('(pb-round6 4) Max deep', () => {
  it('6 by default; Deep held to it; Max deep 8 allows Deep 8', () => {
    const o = pb()
    expect([o.maxDeep, ch(o, { deep: 8 }).palletDeep]).toEqual([6, 6])
    const m = ch(o, { maxDeep: 8 }), t = ch(m, { deep: 8 })
    expect([m.maxDeep, m.palletDeep, t.palletDeep, inchOf(t.height), t.chainRebuilt]).toEqual([8, 3, 8, 384, 8])
    expect(ch(m, { deep: 9 }).palletDeep).toBe(8)
    expect(laneResize(t, 'bc', 0, px(400), GS).palletDeep).toBe(8)
  })
  it('lowered under the rack\'s Deep: the rack keeps it until Deep is changed', () => {
    const t = ch(ch(pb(), { deep: 6 }), { maxDeep: 4 })
    expect([t.palletDeep, ch(t, { levels: 4 }).palletDeep, ch(t, { deep: 5 }).palletDeep]).toEqual([6, 6, 4])
  })
  it('saved with the dealer\'s defaults; a new push-back takes it; defaults saved before it read 6', () => {
    expect(cleanPbDefaults({ frameIn: 44, maxSpacerIn: 48, maxDeep: 8 }).maxDeep).toBe(8)
    expect([cleanPbDefaults({ frameIn: 44 }).maxDeep, pbDefaultsNow({ layout: null, mine: null }).maxDeep]).toEqual([6, 6])
    expect(laneNew('rack_pushback', GS, { pb: { frameIn: 48, maxSpacerIn: 48, maxDeep: 8 } }).maxDeep).toBe(8)
  })
})
