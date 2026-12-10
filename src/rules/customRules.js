// customRules.js — (rules B) the dealer's own rules: "Minimum distance from <type> to <type>" (rules/checkRules.js
// cleanCustom). Each is checked like a built-in rule — Check layout items in plain words with the fix, a plan marker (a
// dimension arrow from one to the other and a chip "<actual> · needs <required>"), the PDF (it prints Check's markers).
// Types: rack (any, or one rack type), wall, column, dock door, man door, zone (any, or one zone kind), equipment, stair,
// pallet gate. The distance is the clear gap between the two outlines (0 when they touch or overlap). Pure.
import { rackFootprint } from '../generate/columnCheck'
import { layoutColumns } from '../generate/usableCapacity'
import { innerOutline } from '../utils/floorGeom'
import { mezzStairs, mezzGates } from '../racks/mezzanine'
import { fmtLen, fmtLenDown } from '../utils/copyChange'
import { checkNames } from '../utils/checkWords'
import { ZONE_KINDS } from '../generate/rackingArea'
import { TYPE_NAMES } from '../racks/setups'
import { rulesOf, customOf } from './checkRules'

/** The types a custom rule measures between: [{ type, label, subs: [{ sub, label }] }]. */
export const CUSTOM_TYPES = [
  { type: 'rack', label: 'Rack', subs: [['rack_row', 'Selective row'], ['rack_double_row', 'Back-to-back pair'], ['rack_cantilever', 'Cantilever'], ['rack_drive_in', 'Drive-in'], ['rack_drive_through', 'Drive-through'], ['rack_pushback', 'Push-back'], ['rack_pallet_flow', 'Pallet flow'], ['rack_carton_flow', 'Carton flow'], ['rack_shelving', 'Shelving'], ['rack_mezzanine', 'Mezzanine']].map(([sub, label]) => ({ sub, label })) },
  { type: 'wall', label: 'Wall', subs: [] },
  { type: 'column', label: 'Column', subs: [] },
  { type: 'dock', label: 'Dock door', subs: [] },
  { type: 'mandoor', label: 'Man door', subs: [] },
  { type: 'zone', label: 'Zone', get subs() { return ZONE_KINDS.map(z => ({ sub: z.type, label: z.label })) } },   // read late: an import cycle
  { type: 'equipment', label: 'Equipment', subs: [] },
  { type: 'stair', label: 'Stair', subs: [] },
  { type: 'gate', label: 'Pallet gate', subs: [] },
]
const TYPE_LABEL = Object.fromEntries(CUSTOM_TYPES.map(t => [t.type, t.label]))
let subLabel = null
const SUB_LABEL_OF = () => (subLabel || (subLabel = Object.fromEntries(CUSTOM_TYPES.flatMap(t => t.subs.map(s => [s.sub, s.label])))))
/** "Rack", "Drive-in rack", "Office" … */
export const endWord = (e) => (e?.sub ? (e.type === 'rack' ? `${SUB_LABEL_OF()[e.sub] || TYPE_NAMES?.[e.sub] || 'Rack'} rack` : SUB_LABEL_OF()[e.sub] || TYPE_LABEL[e.type]) : TYPE_LABEL[e?.type] || 'Object')
/** A custom rule's name: its own, else "<from> to <to>". */
export const customName = (c) => (c?.name && c.name.trim()) || `${endWord(c.from)} to ${endWord(c.to)}`

const isRack = (o) => typeof o?.type === 'string' && o.type.startsWith('rack_') && o.width > 0 && o.height > 0
const box = (o) => ({ x: o.x, y: o.y, w: o.width, h: o.height })
const footOf = (o) => { const f = rackFootprint(o); return f ? { x: f.x, y: f.y, w: f.w, h: f.h } : box(o) }

/** The things of end `e` in `objects` → [{ id, name, b (box) } | { wall: true, seg: [p, q], id }]. */
export function thingsOf(e, objects, gridSize = 40, N = null) {
  const out = []
  if (!e || !Array.isArray(objects)) return out
  const nm = (fn, fb) => { try { return fn() } catch { return fb } }
  switch (e.type) {
    case 'rack':
      for (const o of objects) if (isRack(o) && (!e.sub || o.type === e.sub)) out.push({ id: o.id, name: nm(() => N?.rack(o.id), 'a rack') || 'a rack', b: footOf(o), o })
      break
    case 'wall':
      for (const fp of objects.filter(o => typeof o?.type === 'string' && o.type.startsWith('fp_'))) {
        let P = null
        try { P = innerOutline(fp, gridSize) } catch { P = null }
        if (!P || P.length < 3) continue
        const pts = P.map(p => ({ x: p.x ?? p[0], y: p.y ?? p[1] }))
        pts.forEach((p, i) => out.push({ id: fp.id, wall: true, name: 'the wall', seg: [p, pts[(i + 1) % pts.length]] }))
      }
      break
    case 'column':
      for (const c of layoutColumns(objects, gridSize)) out.push({ id: c.gridId || c.id || 'col', name: `column ${nm(() => N?.column(c), '')}`.trim(), b: { x: c.x, y: c.y, w: c.w, h: c.h }, col: true })
      break
    case 'dock': case 'mandoor': {
      const t = e.type === 'dock' ? 'struct_loading_dock' : 'struct_egress'
      for (const o of objects) if (o?.type === t) out.push({ id: o.id, name: `${e.type === 'dock' ? 'dock door' : 'man door'} ${nm(() => N?.door(o.id), '') || ''}`.trim(), b: doorBox(o) })
      break
    }
    case 'zone':
      for (const o of objects) if (typeof o?.type === 'string' && o.type.startsWith('zone_') && o.width > 0 && (!e.sub || o.type === e.sub)) out.push({ id: o.id, name: `the ${o.label || SUB_LABEL_OF()[o.type] || 'zone'}`, b: box(o) })
      break
    case 'equipment':
      for (const o of objects) if (typeof o?.type === 'string' && /^(mhe_|util_)/.test(o.type) && o.width > 0) out.push({ id: o.id, name: o.label || o.name || 'equipment', b: box(o) })
      break
    case 'stair':
      for (const m of objects.filter(o => o?.type === 'rack_mezzanine')) { let s = []; try { s = mezzStairs(m, gridSize) } catch { s = [] } s.forEach(q => out.push({ id: m.id, name: `stair ${q.i + 1} on ${nm(() => N?.rack(m.id), 'the mezzanine')}`, b: q.box })) }
      break
    case 'gate':
      for (const m of objects.filter(o => o?.type === 'rack_mezzanine')) { let g = []; try { g = mezzGates(m, gridSize) } catch { g = [] } g.forEach(q => { const { x1, y1, x2, y2 } = q.bar; out.push({ id: m.id, name: `pallet gate ${q.i + 1} on ${nm(() => N?.rack(m.id), 'the mezzanine')}`, b: { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) } }) }) }
      break
    default: break
  }
  return out
}
function doorBox(o) {
  const rot = ((((o.rotation || 0) % 180) + 180) % 180)
  if (rot === 90) { const cx = o.x + o.width / 2, cy = o.y + o.height / 2; return { x: cx - o.height / 2, y: cy - o.width / 2, w: o.height, h: o.width } }
  return box(o)
}

/* the gap between two boxes: { d, from (on a), to (on b) } — 0 when they touch or overlap */
function boxGap(a, b) {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0), dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h), 0)
  const fx = b.x > a.x + a.w ? a.x + a.w : b.x + b.w < a.x ? a.x : Math.max(a.x, b.x) + (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) / 2
  const fy = b.y > a.y + a.h ? a.y + a.h : b.y + b.h < a.y ? a.y : Math.max(a.y, b.y) + (Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) / 2
  const tx = b.x > a.x + a.w ? b.x : b.x + b.w < a.x ? b.x + b.w : fx, ty = b.y > a.y + a.h ? b.y : b.y + b.h < a.y ? b.y + b.h : fy
  return { d: Math.hypot(dx, dy), from: { x: fx, y: fy }, to: { x: tx, y: ty } }
}
/* the gap between a box and a wall segment (the box on the floor side) */
function wallGap(a, [p, q]) {
  const horiz = Math.abs(p.y - q.y) < 0.5, vert = Math.abs(p.x - q.x) < 0.5
  if (horiz) {
    const lo = Math.min(p.x, q.x), hi = Math.max(p.x, q.x)
    if (a.x + a.w < lo || a.x > hi) return null
    const y = p.y, cx = Math.max(a.x, lo) + (Math.min(a.x + a.w, hi) - Math.max(a.x, lo)) / 2
    const d = y <= a.y ? a.y - y : y >= a.y + a.h ? y - (a.y + a.h) : 0
    return { d, from: { x: cx, y: y <= a.y ? a.y : a.y + a.h }, to: { x: cx, y } }
  }
  if (vert) {
    const lo = Math.min(p.y, q.y), hi = Math.max(p.y, q.y)
    if (a.y + a.h < lo || a.y > hi) return null
    const x = p.x, cy = Math.max(a.y, lo) + (Math.min(a.y + a.h, hi) - Math.max(a.y, lo)) / 2
    const d = x <= a.x ? a.x - x : x >= a.x + a.w ? x - (a.x + a.w) : 0
    return { d, from: { x: x <= a.x ? a.x : a.x + a.w, y: cy }, to: { x, y: cy } }
  }
  return null   // an angled wall: not measured
}

/** Is column box `cb` seated in the flue between the two rows of back-to-back pair `r`? (PP: a column in the flue is
 *  left out of a rack-to-column clearance; Rack on a column still catches one in a face.) The same read as
 *  generate/columnCheck.js checkColumns: its centre within the flue, half the flue's depth of slack each side. */
export function inFlue(r, cb, gridSize = 40) {
  if (r?.type !== 'rack_double_row' || r.depthIn == null) return false
  let f = null
  try { f = rackFootprint(r) } catch { f = null }
  if (!f) return false
  const alongY = !f.rotated
  const c = alongY ? cb.y + cb.h / 2 : cb.x + cb.w / 2, c2 = alongY ? cb.x + cb.w / 2 : cb.y + cb.h / 2
  const lo2 = alongY ? f.x : f.y, hi2 = lo2 + (alongY ? f.w : f.h)
  if (c2 < lo2 || c2 > hi2) return false
  const start = alongY ? f.y : f.x, depth = (r.depthIn / 12) * gridSize, flue = ((r.flueSpaceIn ?? 9) / 12) * gridSize
  return c >= start + depth - flue / 2 && c < start + depth + flue * 1.5
}
const flueSkip = (a, b, gridSize) => (a.o && b.col ? inFlue(a.o, b.b, gridSize) : b.o && a.col ? inFlue(b.o, a.b, gridSize) : false)

/** The gaps under custom rule `c` → [{ rule: c, a, b, d (px), need (px), from, to }] — each pair once, the nearest wall. */
export function customViolations(c, objects, gridSize = 40, N = null) {
  const need = ((c?.valueIn || 0) / 12) * gridSize
  if (!(need > 0)) return []
  const A = thingsOf(c.from, objects, gridSize, N), B = thingsOf(c.to, objects, gridSize, N)
  const out = [], seen = new Set()
  for (const a of A) {
    if (a.wall) continue
    let best = null
    for (const b of B) {
      if (b.wall) { const g = wallGap(a.b, b.seg); if (g && g.d < need - 0.5 && (!best || g.d < best.g.d)) best = { b, g }; continue }
      if (b.id === a.id && b.b === a.b) continue
      if (b.id === a.id && c.from.type === c.to.type) continue
      const k = [a.id + ':' + a.b.x + ',' + a.b.y, b.id + ':' + b.b.x + ',' + b.b.y].sort().join('|')
      if (seen.has(k)) continue
      if (flueSkip(a, b, gridSize)) continue
      const g = boxGap(a.b, b.b)
      if (g.d < need - 0.5) { seen.add(k); out.push({ rule: c, a, b, d: g.d, need, from: g.from, to: g.to }) }
    }
    if (best) out.push({ rule: c, a, b: best.b, d: best.g.d, need, from: best.g.from, to: best.g.to })
  }
  // walls first in the rule ("Wall to rack"): measured the same, from the other end
  if (A.some(a => a.wall)) for (const b of B) {
    if (b.wall) continue
    let best = null
    for (const a of A) { if (!a.wall) continue; const g = wallGap(b.b, a.seg); if (g && g.d < need - 0.5 && (!best || g.d < best.g.d)) best = { a, g } }
    if (best) out.push({ rule: c, a: best.a, b, d: best.g.d, need, from: best.g.to, to: best.g.from })
  }
  return out
}

/** Check layout items for the custom rules `list` (rules/checkRules.js customOf — their level not Off). */
export function customItems(list, objects, gridSize = 40, T = null) {
  if (!Array.isArray(list) || !list.length) return []
  let N = null
  try { N = checkNames(objects, T, gridSize) } catch { N = null }
  const len = (px) => fmtLen(px, gridSize), short = (px) => fmtLenDown(px, gridSize)
  const items = []
  for (const c of list) {
    for (const v of customViolations(c, objects, gridSize, N)) {
      const movable = !v.a.wall && !v.a.col ? v.a : !v.b.wall && !v.b.col ? v.b : null
      const head = `${cap(v.a.name)} is ${short(v.d)} from ${v.b.name}, needs ${len(v.need)} (${customName(c)})`
      const fix = movable ? `move ${movable.name} ${len(Math.max(0, v.need - v.d))} away` : 'move them apart'
      const ux = v.to.x - v.from.x, uy = v.to.y - v.from.y, L = Math.hypot(ux, uy) || 1
      const bx = { x: Math.min(v.from.x, v.to.x) - 0.5, y: Math.min(v.from.y, v.to.y) - 0.5, w: Math.abs(v.to.x - v.from.x) + 1, h: Math.abs(v.to.y - v.from.y) + 1 }
      const ids = [...new Set([v.a.id, v.b.id].filter(Boolean))]
      const parts = [v.a.b, v.b.b, bx].filter(Boolean)
      const all = { x: Math.min(...parts.map(p => p.x)), y: Math.min(...parts.map(p => p.y)) }
      const whole = { ...all, w: Math.max(...parts.map(p => p.x + p.w)) - all.x, h: Math.max(...parts.map(p => p.y + p.h)) - all.y }
      items.push({ severity: c.level === 'warning' ? 'warning' : 'error', kind: 'custom', ruleId: c.id, ids, box: whole,
        highlight: [{ ...bx, color: c.level === 'warning' ? '#B87309' : '#C0392B', mode: 'fill' }], target: movable ? { id: movable.id } : undefined,
        marker: { kind: 'dim', from: v.from, dir: [ux / L, uy / L], clear: v.d, need: v.need, text: `${short(v.d)} · needs ${len(v.need)}` },
        where: cap(v.a.name), what: head, fix, text: `${head} — Fix: ${fix}.` })
    }
  }
  return items
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
/** Can rule `c` be checked here — something of both its ends in the layout? (else the Rules tab says Not used yet) */
export const customUsed = (c, objects, gridSize = 40) => thingsOf(c.from, objects, gridSize).length > 0 && thingsOf(c.to, objects, gridSize).length > 0

/** Every item the rules add to Check (and its plan marker): the dealer's own rules, a Column clearance typed (a rack closer
 *  than it to a column), the Wall to row clearance when on (a rack closer than it to the wall). `T`: the layout's table
 *  (undefined: the layout open now). */
export function ruleItems(objects, gridSize = 40, T = undefined, wallDefaultIn = 3) {
  const eff = rulesOf(T)
  if (!eff) return []
  const list = customOf(T).map(c => ({ ...c, kind: 'custom' }))
  const col = eff.rules.columnClear, wall = eff.rules.wallClear
  if (col && col.level !== 'off' && col.value > 0) list.push({ id: 'columnClear', name: 'Column clearance', from: { type: 'rack' }, to: { type: 'column' }, valueIn: col.value, level: col.level, kind: 'column-clear' })
  if (wall && wall.level !== 'off') {
    const v = wall.value > 0 ? wall.value : wallDefaultIn
    if (v > 0) list.push({ id: 'wallClear', name: 'Wall to row clearance', from: { type: 'rack' }, to: { type: 'wall' }, valueIn: v, level: wall.level, kind: 'wall-clear' })
  }
  if (!list.length) return []
  return customItems(list, objects, gridSize, T === undefined ? null : T).map((it, i) => ({ ...it, kind: list.find(c => c.id === it.ruleId)?.kind || it.kind }))
}
