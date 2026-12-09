// mezzCheck.js — (r9-mezzanine) a mezzanine's checks — warnings, never errors:
//   - each stair needs a 3 ft clear landing at its foot (racks, columns, zones, walls, door clear spaces and other objects
//     off it);
//   - a pallet gate needs a face aisle like a rack face: the floor in front of it (outward) clear for the plan's truck aisle
//     — (bom-setups A3, PP) the FULL truck aisle, the same minimum and the same grade as a rack face (columnCheck.js
//     aisleLevel, its section's equipment — utils/equipment.js).
// (bom-setups B) each warning carries what Check and the plan marker need: the clear distance, what blocks it (its kind and
// the object), the needed distance, and the line it is measured from (a dimension arrow from it to the blocker).
// Racks under the mezzanine stay allowed (the existing rule) — only the landing and the gate's aisle are looked at.
// → [{ id, kind: 'landing' | 'gate', i, n (stairs / gates on it), text, box, clear (px), need (px), by (what blocks it:
//    'wall' | 'column' | 'rack' | 'zone' | 'door' | 'stair'), byId (the blocking object's id, when one), from: { x, y } (the
//    stair's foot, the gate's middle), dir: [nx, ny] (outward) }]. Pure.
import { mezzSpec, mezzStairs, mezzGates } from './mezzanine'
import { rackFootprint, MHE_PROFILES, aisleLevelRaw as aisleLevel } from '../generate/columnCheck'   // (rules) the gate is its own rule (Pallet gate aisle)
import { ruleIn } from '../rules/checkRules'
import { equipmentResolver } from '../utils/equipment'
import { layoutColumns } from '../generate/usableCapacity'
import { doorClearRects } from '../utils/doorClear'
import { innerOutline } from '../utils/floorGeom'
import { clearInFront } from '../generate/laneFaces'
import { fmtLenDown } from '../utils/copyChange'

const E = 0.5
const LANDING_IN = 36
const overlaps = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > E && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > E
const isZone = (o) => typeof o?.type === 'string' && o.type.startsWith('zone_')
const isRack = (o) => typeof o?.type === 'string' && o.type.startsWith('rack_') && o.type !== 'rack_mezzanine' && o.width > 0 && o.height > 0

/** Is box `b` inside the building outline `poly` (every corner on the floor)? */
function inside(poly, b) {
  if (!poly || poly.length < 3) return true
  const pin = (x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], q = poly[j]; if ((a.y > y) !== (q.y > y) && x < ((q.x - a.x) * (y - a.y)) / ((q.y - a.y) || 1e-9) + a.x) c = !c } return c }
  const m = 0.5
  return [[b.x + m, b.y + m], [b.x + b.w - m, b.y + m], [b.x + b.w - m, b.y + b.h - m], [b.x + m, b.y + b.h - m]].every(([x, y]) => pin(x, y))
}

export function mezzWarnings(objects, gridSize = 40, profile = MHE_PROFILES.reach) {
  const out = []
  if (!Array.isArray(objects)) return out
  const mezzes = objects.filter(o => o?.type === 'rack_mezzanine' && o.width > 0 && o.height > 0)
  if (!mezzes.length) return out
  const fixed = [
    ...objects.filter(isZone).map(z => ({ x: z.x, y: z.y, w: z.width, h: z.height, kind: 'zone', id: z.id })),
    ...layoutColumns(objects, gridSize).map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h, kind: 'column', col: c })),
    ...doorClearRects(objects, gridSize).map(d => ({ x: d.x, y: d.y, w: d.w, h: d.h, kind: 'door', id: d.doorId })),
    ...objects.filter(isRack).map(r => { const f = rackFootprint(r); return { x: f.x, y: f.y, w: f.w, h: f.h, kind: 'rack', id: r.id } }),
  ]
  // the blocker clearInFront found: the box at that distance in front (its object), or the wall
  const blockerAt = (fl, d, kind, boxes) => {
    if (kind === 'wall') return null
    const a = fl.a + 1, c = fl.c - 1
    return boxes.find(b => {
      if (b.kind !== kind) return false
      const [b0, b1] = fl.along === 'x' ? [b.x, b.x + b.w] : [b.y, b.y + b.h], [q0, q1] = fl.along === 'x' ? [b.y, b.y + b.h] : [b.x, b.x + b.w]
      if (!(Math.min(c, b1) - Math.max(a, b0) > 1e-3)) return false
      return Math.abs(Math.max(0, fl.dir > 0 ? q0 - fl.at : fl.at - q1) - d) < 1e-3
    }) || null
  }
  const R = equipmentResolver(objects, profile || MHE_PROFILES.reach)
  for (const m of mezzes) {
    const fp = objects.find(o => o.id === m.parentId && typeof o.type === 'string' && o.type.startsWith('fp_'))
    const poly = fp ? innerOutline(fp, gridSize) : null
    const stairs = mezzStairs(m, gridSize), land = (ruleIn('stairLanding', LANDING_IN) / 12) * gridSize   // (rules) Stair landing depth
    for (const st of stairs) {
      const hit = fixed.find(b => overlaps(b, st.foot))
      const out1 = !inside(poly, st.foot) || !inside(poly, st.box)
      if (!(hit || out1)) continue
      // the clear floor past the stair's foot, outward over its width: up to the landing's depth (a wall: the outline)
      const e = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[st.edge], horiz = !!e[1], b = st.box
      const fl = horiz ? { along: 'x', at: e[1] < 0 ? b.y : b.y + b.h, a: b.x, c: b.x + b.w, dir: e[1] } : { along: 'y', at: e[0] < 0 ? b.x : b.x + b.w, a: b.y, c: b.y + b.h, dir: e[0] }
      const r = clearInFront(fl, land + E, { boxes: fixed, poly })
      const clear = r.kind ? Math.min(r.d, land) : 0, by = r.kind || (out1 ? 'wall' : hit.kind)
      const blk = r.kind ? blockerAt(fl, r.d, r.kind, fixed) : hit
      const from = horiz ? { x: b.x + b.w / 2, y: fl.at } : { x: fl.at, y: b.y + b.h / 2 }
      out.push({ id: m.id, kind: 'landing', i: st.i, n: stairs.length, box: st.foot, clear, need: land, by, byId: blk?.id || null, byCol: blk?.col || null, from, dir: e,
        text: `Stair ${st.i + 1}: needs a 3 ft clear landing at its foot (${by === 'wall' ? 'a wall' : 'a ' + by} is there)` })
    }
    const pf0 = R.of(m.id), gateFt = ruleIn('palletGate', (pf0?.aisleFt || 10) * 12) / 12   // (rules) Pallet gate aisle: typed, else the truck's
    const pf = pf0 ? { ...pf0, aisleFt: gateFt } : pf0, need = gateFt * gridSize
    const gates = mezzGates(m, gridSize)
    for (const g of gates) {
      const horiz = g.edge === 'top' || g.edge === 'bottom'
      const fl = horiz ? { along: 'x', at: g.bar.y1, a: Math.min(g.bar.x1, g.bar.x2), c: Math.max(g.bar.x1, g.bar.x2), dir: g.ny } : { along: 'y', at: g.bar.x1, a: Math.min(g.bar.y1, g.bar.y2), c: Math.max(g.bar.y1, g.bar.y2), dir: g.nx }
      const own = stairs.map(s => ({ ...s.box, kind: 'stair' }))
      const r = clearInFront(fl, need + E, { boxes: [...fixed, ...own], poly })
      // (bom-setups A3) graded as a rack face is: under the truck's aisle (its travel width included) — flagged
      if (!r.kind || aisleLevel(r.d, pf, gridSize) >= 3) continue
      const blk = blockerAt(fl, r.d, r.kind, [...fixed, ...own])
      const hz = fl.along === 'x', mid = (fl.a + fl.c) / 2
      const from = hz ? { x: mid, y: fl.at } : { x: fl.at, y: mid }
      const box = hz ? { x: fl.a, y: fl.dir > 0 ? fl.at : fl.at - r.d, w: fl.c - fl.a, h: Math.max(r.d, 1) } : { x: fl.dir > 0 ? fl.at : fl.at - r.d, y: fl.a, w: Math.max(r.d, 1), h: fl.c - fl.a }
      out.push({ id: m.id, kind: 'gate', i: g.i, n: gates.length, box, clear: r.d, need, by: r.kind, byId: blk?.id || null, byCol: blk?.col || null, from, dir: [g.nx, g.ny],
        text: `Pallet gate ${g.i + 1}: its face aisle is ${fmtLenDown(r.d, gridSize)} (${r.kind}) — the truck needs ${pf?.aisleFt || 10} ft` })
    }
  }
  return out
}
