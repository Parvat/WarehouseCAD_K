// Area HF — (1) selection handles and rotate grips are small and the same
// size on screen at every zoom: 6 px white resize squares (1 px accent), a
// 10 px rotate grip on a 12 px stem, hit areas 14–16 px (7569d59's design and
// click areas, only the three drawn sizes smaller); the same for a rack
// at any rotation, a selection group and a building. (2) The red "no clear
// aisle" warnings don't flicker while the whole building is dragged: a drag
// that carries every rack and column holds the check's result and moves it.
// 1080 x 410, 25 x 30, reach; horizontal and vertical.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { sizingSheetLayout, columnGridObject } from '../../generate/sizingLayout'
import { placementToObject } from '../../generate/traceGenerate'
import { aisleColumnBlocks, MHE_PROFILES } from '../../generate/columnCheck'
import { layoutColumns } from '../../generate/usableCapacity'
import { DEFAULT_RULES } from '../../rules/defaults'
import { rebuildAisles } from '../../utils/aisleRebuild'
import { getObjectBounds } from '../../utils/canvas'
import { computeHandleLayout, handleHitTest, HANDLE_PX, HANDLE_HIT_PX, GRIP_PX, GRIP_HIT_PX, GRIP_STEM_PX } from '../../canvas2/handleGeometry'
import { computeGroupOutline } from '../../canvas2/groupRotate'
import { clearanceSource } from '../../canvas2/clearanceSource'
import { aisleWarningRect } from '../../canvas2/aisleMarks'
import { GS } from './fixtures'
import { PLAN } from '../../theme/style'

let seq = 0
const newId = () => 'h' + (++seq)
const ZOOMS = [0.05, 0.2, 1]
const r3 = (v) => Math.round(v * 1000) / 1000

function layout(orientation) {
  const brief = { lengthFt: 1080, widthFt: 410, gridXFt: 25, gridYFt: 30, mhe: 'reach', orientation, rackType: 'rack_double_row' }
  const racks = sizingSheetLayout(brief, DEFAULT_RULES).map((p, i) => ({ ...placementToObject(p), id: 'r' + i, parentId: 'fp' }))
  const L = 1080 * GS, W = 410 * GS
  const fp = { id: 'fp', type: 'fp_rect', x: 0, y: 0, width: L, height: W, fpVerts: [{ x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: W }, { x: 0, y: W }] }
  return rebuildAisles([fp, { ...columnGridObject(brief, 0, 0), id: 'cg', parentId: 'fp' }, ...racks], newId).objects
}
/** A few column aisles pinched (red): each side's row pulled to 3' from the column (a side already that close stays). */
function pinched(objs, n = 6) {
  const racks = objs.filter(o => o.type && o.type.startsWith('rack_')), cols = layoutColumns(objs, GS)
  const bl = aisleColumnBlocks({ racks, columns: cols, profile: MHE_PROFILES.reach, gridSize: GS }).aisleBlocks.filter(q => !q.pinched && q.farClearFt > 3)
  const used = new Set(), pick = []
  for (const b of bl) { if (pick.length >= n || b.betweenRows.some(id => used.has(id))) continue; b.betweenRows.forEach(id => used.add(id)); pick.push(b) }
  let out = objs
  for (const b of pick) {
    const [lo, hi] = b.betweenRows, dLo = b.nearClearFt > 3 ? (b.nearClearFt - 3) * GS : 0, dHi = -(b.farClearFt - 3) * GS
    out = out.map(o => (o.id === lo ? { ...o, x: o.x + (b.axis === 'x' ? dLo : 0), y: o.y + (b.axis === 'y' ? dLo : 0) } : o.id === hi ? { ...o, x: o.x + (b.axis === 'x' ? dHi : 0), y: o.y + (b.axis === 'y' ? dHi : 0) } : o))
  }
  return out
}
const heldCheck = (objs) => {
  const columns = layoutColumns(objs, GS)
  return { columns, aisleBlocks: aisleColumnBlocks({ racks: objs.filter(o => o.type && o.type.startsWith('rack_')), columns, profile: MHE_PROFILES.reach, gridSize: GS }).aisleBlocks }
}
/** The red warnings as drawn: each pinched block's shade, at the drawing offset, minus the drag. */
const redSet = (src, dx, dy) => src.blocks.filter(b => b.pinched).map(b => {
  const r = aisleWarningRect(b, src.cols[b.columnIndex])
  return [r.x + src.x - dx, r.y + src.y - dy, r.w, r.h].map(r3).join(',')
}).sort().join('|')
const frames = Array.from({ length: 120 }, (_, f) => [(f * 37.137) % 3000 - 1500 + 0.123 * f, (f * 17.71) % 2000 - 1000 - 0.311 * f])

describe.each(['horizontal', 'vertical'])('HF — %s', (orientation) => {
  const objs = layout(orientation)
  const rack = objs.find(o => o.type === 'rack_double_row')

  it('HF-handles: resize squares 7 px (style-pass; was 6), rotate grip 10 px on a 12 px stem, the same on screen at 5 %, 20 % and 100 % — at 0°, 90°, 180° and 270°', () => {
    expect([HANDLE_PX, GRIP_PX, GRIP_STEM_PX]).toEqual([7, 10, 12])   // (style-pass §6 — was 6)
    for (const rotation of [0, 90, 180, 270]) for (const z of ZOOMS) {
      const L = computeHandleLayout({ ...rack, rotation }, z)
      expect(r3(L.hs * 2 * z)).toBe(7)                                         // square side, screen px
      expect(r3(L.rotateHandle.r * 2 * z)).toBe(10)                            // grip diameter
      expect(r3((L.rotateHandle.lineY - (L.rotateHandle.ry + L.rotateHandle.r)) * z)).toBe(12)   // the stem
    }
  })

  it('HF-hit: the hit areas are 14 px (squares) and 16 px (grip), bigger than drawn, at every zoom and rotation', () => {
    for (const rotation of [0, 90, 180, 270]) for (const z of ZOOMS) {
      const o = { ...rack, rotation }
      const L = computeHandleLayout(o, z), b = getObjectBounds(o)
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2, t = (rotation * Math.PI) / 180
      const world = (p) => ({ x: cx + (p.x - cx) * Math.cos(t) - (p.y - cy) * Math.sin(t), y: cy + (p.x - cx) * Math.sin(t) + (p.y - cy) * Math.cos(t) })
      const at = (p, sx, sy) => { const w = world({ x: p.x + sx / z, y: p.y + sy / z }); return handleHitTest(o, w.x, w.y, z) }
      const ml = L.positions.ml
      expect(at(ml, 0, HANDLE_HIT_PX / 2 - 0.5)).toBe('ml')                    // inside the 14 px box, outside the 6 px drawn one
      expect(at(ml, 0, HANDLE_HIT_PX / 2 + 0.5)).toBe(null)
      const g = { x: L.rotateHandle.rx, y: L.rotateHandle.ry }
      expect(at(g, GRIP_HIT_PX / 2 - 0.5, 0)).toBe('rotate')
      expect(at(g, GRIP_HIT_PX / 2 + 0.5, 0)).toBe(null)
    }
  })

  it('HF-grips: a selection group\'s and a building\'s rotate grips are the same size (10 px drawn on a 12 px stem, 16 px hit) at every zoom', () => {
    // the building's grip (fpRotate.js imports the Konva painters, so it is read here, not run)
    const fpr = readFileSync('src/canvas2/fpRotate.js', 'utf8')
    expect(fpr).toMatch(/const r = GRIP_PX \/ 2 \/ zoom/)
    expect(fpr).toMatch(/hitR: GRIP_HIT_PX \/ 2 \/ zoom/)
    expect(fpr).toMatch(/return Math\.hypot\(worldX - h\.rx, worldY - h\.ry\) <= h\.hitR/)
    const two = objs.filter(o => o.type === 'rack_double_row').slice(0, 2)
    for (const z of ZOOMS) {
      const g = computeGroupOutline(two, z)
      expect([r3(g.r * 2 * z), r3(g.hitR * 2 * z), r3((g.ly - (g.hy + g.r)) * z)]).toEqual([10, 16, 12])
    }
  })

  it('HF-flicker: dragging the whole building, the set of red warnings is identical on every frame (the held result moves with it)', () => {
    const p = pinched(objs)
    const held = heldCheck(p)
    const ids = new Set(p.map(o => o.id))
    const src0 = clearanceSource({ ...held, objects: p, preview: null, gridSize: GS, profile: MHE_PROFILES.reach })
    const want = redSet(src0, 0, 0)
    expect(held.aisleBlocks.filter(b => b.pinched).length).toBeGreaterThan(0)          // there ARE red warnings to keep steady
    for (const [dx, dy] of frames) {
      const s = clearanceSource({ ...held, objects: p, preview: { ids, dx, dy }, gridSize: GS, profile: MHE_PROFILES.reach })
      // not recomputed: the very blocks drawn before the drag (the held check's, with the face blocks beside them —
      // wall-columns round: a column now inside the wall line can be one)
      expect(s.blocks).toBe(src0.blocks)
      expect([s.x, s.y]).toEqual([dx, dy])                                    // moved with the drag
      expect(redSet(s, dx, dy)).toBe(want)
    }
  })

  it('HF-multi: a multi-select holding every rack and the column grid moves the warnings the same way; a partial one re-checks, and rows it does not move keep their warnings on every frame', () => {
    const p = pinched(objs)
    const held = heldCheck(p)
    const all = new Set(p.filter(o => (o.type && o.type.startsWith('rack_')) || o.type === 'column_grid').map(o => o.id))
    const want = redSet(clearanceSource({ ...held, objects: p, preview: null, gridSize: GS, profile: MHE_PROFILES.reach }), 0, 0)
    // (each frame's result is gathered and asserted once at the end: a deep toEqual of every block, 40 times, was the
    // cost that timed this test out under the full run's parallel load; the SAME blocks, by identity and count, is the
    // stronger check and says the same)
    const seen = frames.slice(0, 40).map(([dx, dy]) => {
      const s = clearanceSource({ ...held, objects: p, preview: { ids: all, dx, dy }, gridSize: GS, profile: MHE_PROFILES.reach })
      // the held rack-to-rack blocks themselves (the face blocks — a column between a rack and a zone or wall — follow them)
      const rr = s.blocks.filter(b => b.kind !== 'face')
      return [rr.length === held.aisleBlocks.length && rr.every((b, i) => b === held.aisleBlocks[i]), redSet(s, dx, dy) === want]
    })
    expect(held.aisleBlocks.length).toBeGreaterThan(0)
    expect(seen.filter(([same, red]) => !same || !red)).toEqual([])
    // a partial selection: one rack, not pinched, moved a little along its row
    const moving = p.find(o => o.type === 'rack_double_row' && !held.aisleBlocks.some(b => b.pinched && b.betweenRows.includes(o.id)))
    const part = new Set([moving.id])
    const untouched = (s) => s.blocks.filter(b => b.pinched && !b.betweenRows.includes(moving.id)).map(b => { const r = aisleWarningRect(b, s.cols[b.columnIndex]); return [r.x, r.y, r.w, r.h].map(r3).join(',') }).sort().join('|')
    const base = untouched(clearanceSource({ ...held, objects: p, preview: null, gridSize: GS, profile: MHE_PROFILES.reach }))
    // every third frame over the same 30-frame drag: each one is a real re-check of the whole 1080 × 410 layout (~65 ms
    // alone, many times that under the full run's parallel load — 30 of them timed the test out)
    const partial = []
    for (let f = 1; f <= 30; f += 3) {
      const s = clearanceSource({ ...held, objects: p, preview: { ids: part, dx: orientation === 'horizontal' ? f * 0.37 : 0, dy: orientation === 'vertical' ? f * 0.37 : 0 }, gridSize: GS, profile: MHE_PROFILES.reach })
      partial.push([f, s.blocks !== held.aisleBlocks, untouched(s) === base])   // really re-checked; the others' warnings kept
    }
    expect(partial.filter(([, rechecked, kept]) => !rechecked || !kept)).toEqual([])
  })
})

describe('HF — wiring', () => {
  it('HF-wire: the painters draw the layout\'s sizes: white squares with a 1 px accent border, and one shared rotate grip for racks, groups and buildings', () => {
    const src = (f) => readFileSync(f, 'utf8')
    const rh = src('src/canvas2/ResizeHandlesOverlay.jsx')
    expect(rh).toMatch(/x=\{hp\.x - hs\} y=\{hp\.y - hs\} width=\{hs \* 2\} height=\{hs \* 2\}\s*\n\s*fill=\{HANDLE_FILL\} stroke=\{HANDLE_ACCENT\} strokeWidth=\{PLAN\.handle\.line\}/)   // (style-pass: the 1 px from theme/style.js)
    expect(rh).toMatch(/<RotateGrip x=\{rx\} y=\{ry\} r=\{r\} sx=\{rx\} sy=\{lineY\} zoom=\{zoom\} \/>/)
    expect(src('src/canvas2/GroupRotateOverlay.jsx')).toMatch(/<RotateGrip x=\{hx\} y=\{hy\} r=\{r\}/)
    expect(src('src/canvas2/FpRotateHandleOverlay.jsx')).toMatch(/<RotateGrip x=\{rx\} y=\{ry\} r=\{r\}/)
    // (style-pass, STYLE.md §6 — was: HANDLE_FILL = '#ffffff' in the file) white, 1 px, the selection blue, from theme/style.js
    expect(src('src/canvas2/handleGeometry.js')).toMatch(/HANDLE_FILL = PLAN\.handle\.fill/)
    expect([PLAN.handle.fill, PLAN.handle.line, PLAN.handle.color]).toEqual(['#FFFFFF', 1, '#3A6EA5'])
    // a selected rack shows its outline, squares and grip — no dimension line under it (its labels stay)
    const dl = src('src/canvas2/DimensionLabels.jsx')
    expect(dl).not.toMatch(/key="(totline|wline)"/)
    expect(dl).toMatch(/<LabelPill (plain )?key="total"/)   // (PP: plain dimension text, no badge)
    expect(src('src/canvas2/DimensionLabels.jsx')).toMatch(/<Group name="column-clearance-labels" listening=\{false\} x=\{src\.x\} y=\{src\.y\}>/)
  })
})
