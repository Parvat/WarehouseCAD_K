// PB7_pushbackRound7.test.js — (pb-round7, docs/reports/pb-round7.md)
//   1  the install heights in the PDF wrap into a second block when wider than the sheet (the narrow panel: REG-pb7-table)
//   2  the push-back's ceiling, max load height and free height are the beam racks' own drawing
import { describe, it, expect } from 'vitest'
import { GS } from './fixtures'
import { laneNew, laneSpec, laneChange } from '../../racks/laneEngine'
import { pbElevationLayout, pbInstall } from '../../racks/pushbackElevation'
import { installTableSVG, buildPbElevationSheets } from '../../export/pbElevationSheet'
import { elevationLayout, labelBox } from '../../utils/elevationDrawing'

globalThis.document = globalThis.document || { getElementById: () => null }
const pb = (over = {}) => ({ id: 'pb1', type: 'rack_pushback', x: 0, y: 0, rotation: 0, ...laneNew('rack_pushback', GS), ...over })
const deep = (n) => { const o = pb({ maxDeep: 20 }); return { ...o, ...laneChange(o, { deep: n }, GS) } }

describe('(pb-round7 1) the PDF install table', () => {
  const heads = (svg) => [...svg.matchAll(/data-install-block="\d+">(.*?)<line/gs)].map(m => [...m[1].matchAll(/>([^<>]+)<\/text>/g)].map(x => x[1]))
  it('8 deep on the sheet: one block, Level and A to I', () => {
    const t = installTableSVG(pbInstall(laneSpec(deep(8), GS), 3), { w: 228, full: 380, fs: 3.57 })
    expect([t.blocks, heads(t.svg)]).toEqual([1, [['Level', ...'ABCDEFGHI']]])
  })
  it('wider than the sheet: a second block under the first, the Level column repeated, every line once', () => {
    const ins = pbInstall(laneSpec(deep(8), GS), 3), t = installTableSVG(ins, { w: 70, full: 110, fs: 3.57 }), h = heads(t.svg)
    expect([t.blocks, h.map(x => x[0]), h.flatMap(x => x.slice(1)).join('')]).toEqual([2, ['Level', 'Level'], 'ABCDEFGHI'])
    const xs = [...t.svg.matchAll(/<text x="([\d.]+)" y="[\d.]+" font-size="[\d.]+" font-family="Arial, sans-serif" text-anchor="end"/g)].map(m => Number(m[1]))
    expect(Math.max(...xs)).toBeLessThanOrEqual(110)
    expect(t.h).toBeGreaterThan(installTableSVG(ins, { w: 228, full: 380, fs: 3.57 }).h)
  })
  it('a wrapped table stays on its sheet', () => {
    const [sh] = buildPbElevationSheets([deep(20)], { gridSize: GS, paperW: 279, paperH: 216 })
    expect(heads(sh.svg).length).toBeGreaterThan(1)
    const g = sh.svg.slice(sh.svg.indexOf('data-pb-install-table')), y0 = Number(sh.svg.match(/translate\(\d+ ([\d.]+)\)" data-pb-elevation-sheet/)[1])
    expect(y0 + Math.max(...[...g.matchAll(/ y="([\d.]+)"/g)].map(m => Number(m[1])))).toBeLessThan(216 - 4)
  })
})

describe('(pb-round7 2) the ceiling as the beam racks\'', () => {
  const type = (top) => ({ id: 't', levels: [0, 1, 2].map(k => ({ beamIn: k * 60, palletHeightIn: k === 2 ? top - 120 : 48, loadLb: 2000 })), uprightHeightIn: 188, clearanceIn: 4, beamFaceIn: 4 })
  const shellOf = (d) => d.items.filter(i => ['clear', 'shell', 'band', 'max-load', 'max-load-label', 'free'].includes(i.tag)).sort((a, b) => (a.tag < b.tag ? -1 : 1))
  const look = (i) => { const { x, y, x1, x2, y1, y2, w, h, span, out, ...rest } = i; void [x, y, x1, x2, y1, y2, w, h, span, out]; return rest }
  for (const [name, building] of [['a ceiling and sprinklers', { clearHeightIn: 384, sprinklerIn: 360 }], ['an assumed ceiling', { clearHeightIn: 288, sprinklerIn: null, assumed: true }], ['a load over it', { clearHeightIn: 156, sprinklerIn: null }]]) for (const view of ['front', 'side'])
    it(`${view}, ${name}: the same lines, band and labels — words, colours and sizes`, () => {
      const box = { w: 276, h: 480 }
      const p = pbElevationLayout(pb(), { gridSize: GS, levels: 3, box, view, building, fontPx: 10, ceilFontPx: 9 })
      const s = elevationLayout(type(p.topIn), 96, box, { view: 'front', building, fontPx: 9 })
      const full = (i) => ({ ...look(i), ...(i.tag === 'max-load-label' ? { s: null, runs: null } : {}) })
      expect(shellOf(p).map(full)).toEqual(shellOf(s).map(full))
      // the labels start where they do on the beam racks' sheet
      const x = (d) => d.items.find(i => i.tag === 'shell').x
      expect(x(p)).toBeCloseTo(x(s) - (s.Xf(0) - 80 * 9 / 9.4), 1)
      expect(p.items.some(i => i.t === 'text' && /- - - ceiling/.test(i.s))).toBe(false)
      // a load too high: the same words on its pallets
      const red = (d) => d.items.filter(i => i.tag === 'misfit').map(i => [i.s, i.fill, i.size, i.weight])
      expect(red(p)).toEqual(red(s))
    })
  it('a low ceiling: the free height and the top of load stay on the sheet, off the other labels', () => {
    for (const view of ['front', 'side', 'both']) for (const n of [3, 5, 8]) for (const clearHeightIn of [130, 156, 180, 200, 240]) for (const h of [260, 320, 420, 600]) {
      const w = view === 'both' ? 884 : 276, d = pbElevationLayout(deep(n), { gridSize: GS, levels: 3, box: { w, h }, view, building: { clearHeightIn, sprinklerIn: null }, fontPx: 10, ceilFontPx: 9 })
      for (const i of d.items.filter(i => ['free', 'top-load'].includes(i.tag))) { const b = labelBox(i); expect([view, n, clearHeightIn, h, i.s, b.x0 >= -1 && b.x1 <= w + 1 && b.y0 >= -1 && b.y1 <= h + 1]).toEqual([view, n, clearHeightIn, h, i.s, true]) }
    }
  })
  it('side by side: each view\'s labels stay in its own half', () => {
    const d = pbElevationLayout(deep(8), { gridSize: GS, levels: 3, box: { w: 884, h: 400 }, building: { clearHeightIn: 156, sprinklerIn: null } })
    const t = d.items.filter(i => i.tag === 'top-load').map(labelBox), back = Math.max(...d.items.filter(i => i.tag === 'pb-front-upright').map(i => i.x + i.w)), side = Math.min(...d.items.filter(i => i.tag === 'pb-side-upright').map(i => i.x))
    expect([t.length, t[0].x1 < back, t[1].x0 > back + 20 && t[1].x1 < side]).toEqual([2, true, true])
    const b = d.items.filter(i => i.tag === 'band')
    expect(b[0].x + b[0].w).toBeLessThan(b[1].x)
  })
})
