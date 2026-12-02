// setups.js — (bom-setups) DEALER SETUPS FOR THE BOM. Every dealer builds these systems differently (one uses 6 anchors per
// base, another 10; one uses 3 X-braces on a 16 ft tower, another 2 X-braces and 1 straight brace; some quote drive-in per
// pallet position): the app knows the geometry, the dealer's SETUP decides what it turns into.
//
// Setups apply to push-back, drive-in, drive-through, pallet flow, carton flow, cantilever, shelving and mezzanine. The beam
// racks (selective, back-to-back, double-deep) keep their own BOM (utils/bom.js), untouched.
//
// A SETUP: { id, name, type, quote: 'itemized' | 'position' | 'lump', price (Per position: each; Lump sum: the system),
//   lines: [{ part, size, num, per, bands: [{ overIn, num }], price }] }
//   size  — one of the type's measures (MEASURES[type]: a key), 'none', or { custom: 'text' }
//   per   — one of the counts the app knows for the type (COUNTS[type]), or 'fixed' (a fixed total, once per BOM section)
//   bands — "over <height>, use <number> instead": checked against the rack's height (strictly over); the highest band that
//           applies wins
//   price — each (optional)
// Per position: one line "<Type> system", N positions × the price; Lump sum: one line "<Type> system", 1 × the price ONCE per
// setup per layout (pb-round 3, PP — was once per rack). Part lines are ignored for both.
//
// THE STANDARD SETUPS (id `std:<type>`, read-only — Duplicate to change) are today's formulas as lines: push-back, cantilever
// and shelving exactly the BOM they gave (racks/laneBom.js laneParts, cantilever.js cantParts, shelving.js shelfParts — the
// tests compare them); drive-in, drive-through and pallet flow the draft formulas that were behind the lane-BOM setting;
// carton flow its draft; mezzanine no lines (listed under "not in this BOM").
//
// `setupLines(setup, rack, ctx)` is THE one calculation — the BOM (setupBom below) and the editor's Preview both call it.
// Pure (the store of My setups is racks/setupStore.js).
import { laneSpec, LANE_NAMES } from './laneEngine'
import { cantSpec, cantSpots } from './cantilever'
import { shelfSpec } from './shelving'
import { cartonSpec, cartonLanes } from './cartonFlow'
import { mezzSpec, mezzColumns, mezzRail } from './mezzanine'

/** The types a setup applies to, in the BOM's order. */
export const SETUP_TYPES = ['rack_drive_in', 'rack_drive_through', 'rack_pushback', 'rack_pallet_flow', 'rack_carton_flow', 'rack_cantilever', 'rack_shelving', 'rack_mezzanine']
export const SETUP_TYPE_SET = new Set(SETUP_TYPES)
export const isSetupRack = (o) => !!o && SETUP_TYPE_SET.has(o.type) && o.width > 0 && o.height > 0
export const TYPE_NAMES = { ...LANE_NAMES, rack_carton_flow: 'Carton flow', rack_cantilever: 'Cantilever', rack_shelving: 'Shelving', rack_mezzanine: 'Mezzanine' }
export const QUOTES = [{ value: 'itemized', label: 'Itemized' }, { value: 'position', label: 'Per position' }, { value: 'lump', label: 'Lump sum' }]
export const QUOTE_WORDS = { itemized: 'itemized', position: 'per position', lump: 'lump sum' }
const LANE = new Set(['rack_drive_in', 'rack_drive_through', 'rack_pushback', 'rack_pallet_flow'])

/* ── the counts: key → its words (the brief's list first; the ones the Standard formulas need after) ── */
export const COUNT_WORDS = {
  rack: 'per rack', lane: 'per lane', level: 'per level', laneLevel: 'per lane per level', frame: 'per frame', post: 'per post',
  postLine: 'per post line', joint: 'per joint', bay: 'per bay', column: 'per column', base: 'per base', arm: 'per arm',
  unit: 'per unit', shelf: 'per shelf', position: 'per pallet position', cartonLane: 'per carton lane', stair: 'per stair',
  gate: 'per gate', sqft: 'per sq ft', openEdgeFt: 'per ft of open edge',
  spacer: 'per row spacer', beamLine: 'per lane per level per beam line', mono: 'per mono-post', laneStation: 'per lane per post station',
  laneLevelStation: 'per lane per level per post station', cart: 'per cart', laneGuide: 'per lane with floor guides',
  brake: 'per lane per level per 2 pallets deep', postLineShelf: 'per post line per shelf', bayLevel: 'per bay per level',
  fixed: 'fixed total',
}
/** Each type's counts, in the list's order. */
export const COUNTS = {
  rack_drive_in: ['rack', 'lane', 'level', 'laneLevel', 'post', 'postLine', 'position', 'laneStation', 'laneLevelStation', 'laneGuide', 'fixed'],
  rack_drive_through: ['rack', 'lane', 'level', 'laneLevel', 'post', 'postLine', 'position', 'laneStation', 'laneLevelStation', 'laneGuide', 'fixed'],
  rack_pushback: ['rack', 'lane', 'level', 'laneLevel', 'frame', 'mono', 'post', 'postLine', 'joint', 'position', 'spacer', 'beamLine', 'cart', 'fixed'],
  rack_pallet_flow: ['rack', 'lane', 'level', 'laneLevel', 'frame', 'post', 'postLine', 'position', 'beamLine', 'brake', 'fixed'],
  rack_carton_flow: ['rack', 'level', 'frame', 'bay', 'cartonLane', 'bayLevel', 'fixed'],
  rack_cantilever: ['rack', 'level', 'bay', 'column', 'base', 'arm', 'fixed'],
  rack_shelving: ['rack', 'post', 'postLine', 'unit', 'shelf', 'postLineShelf', 'fixed'],
  rack_mezzanine: ['rack', 'bay', 'column', 'stair', 'gate', 'sqft', 'openEdgeFt', 'fixed'],
}
/** Each type's measures (the Size list): key → its words. 'none' and 'custom' are every type's. */
export const MEASURES = {
  rack_drive_in: { height: 'Height', depth: 'Depth', laneWidth: 'Lane width', frameDepth: 'Frame depth (height × depth)' },
  rack_drive_through: { height: 'Height', depth: 'Depth', laneWidth: 'Lane width', frameDepth: 'Frame depth (height × depth)' },
  rack_pushback: { height: 'Height', frameDepth: 'Frame depth (height × depth)', laneWidth: 'Lane width', length: 'Length (row spacer)', depth: 'Depth', deep: 'Pallets deep' },
  rack_pallet_flow: { height: 'Height', frameDepth: 'Frame depth (height × depth)', laneWidth: 'Lane width', depth: 'Depth' },
  rack_carton_flow: { height: 'Height', frameDepth: 'Frame depth (height × depth)', depth: 'Depth', length: 'Length (bay width)' },
  rack_cantilever: { height: 'Height', lengthType: 'Length + type (arm)', length: 'Length (arm)', baseLength: 'Base length', spacing: 'Column spacing' },
  rack_shelving: { height: 'Height', unitWidth: 'Unit width', depth: 'Depth', widthDepth: 'Width × depth' },
  rack_mezzanine: { widthDepth: 'Width × depth', height: 'Height (deck)', spacing: 'Column spacing' },
}
/** What one "position" is, per type (a Per position quote). */
export const POSITION_WORDS = { rack_cantilever: 'load spots', rack_shelving: 'shelves', rack_carton_flow: 'carton lanes', rack_mezzanine: 'sq ft' }
export const positionWord = (type) => POSITION_WORDS[type] || 'pallet positions'

const r2 = (v) => Math.round(v * 100) / 100
// the sizes exactly as each type's BOM printed them before (laneBom.js; cantilever.js / shelving.js / cartonFlow.js)
const inch = (v) => `${r2(v)} in`
const ftInLane = (v) => { const t = Math.round(v), f = Math.floor(t / 12), i = t - f * 12; return i ? `${f} ft ${i} in` : `${f} ft` }
const ftIn = (v) => { const t = Math.round(v), f = Math.floor(t / 12), i = t - f * 12; return f ? (i ? `${f} ft ${i} in` : `${f} ft`) : `${i} in` }

/** A rack's geometry as the setups read it: { height (in — the bands' measure), counts: { key: n }, measures: { key:
 *  string | [string per frame] }, frames ([pallets] — push-back, the frame-indexed sizes), positions }. `ctx.levels`: its
 *  levels as counted (capacity's laneLevels), for a lane rack. */
export function rackGeometry(o, { gridSize = 40, levels } = {}) {
  const t = o?.type
  if (LANE.has(t)) {
    const s = laneSpec(o, gridSize), L = s.lanes, D = s.deep, V = Math.max(1, Math.round(levels ?? s.levels)), P = L + 1
    const run = D * s.stationIn, h = ftInLane(s.heightIn)
    const c = { rack: 1, lane: L, level: V, laneLevel: L * V, postLine: P, position: L * D * V, fixed: 1 }
    const m = { height: h, depth: ftInLane(run), laneWidth: inch(s.laneWIn) }
    let frames = null
    const g0 = {}
    if (t === 'rack_pushback') {
      // (pb-round4 6) from the depth chain: F frames, M mono-posts, S spacers, U = 2F + M uprights, B upright lines with beams
      const fr = s.chain.filter(p => p.t === 'frame'), sp = s.chain.filter(p => p.t === 'spacer'), M = s.chain.filter(p => p.t === 'mono').length
      const F = fr.length, S = sp.length, U = 2 * F + M, B = s.beamLines.length
      frames = fr
      Object.assign(c, { frame: P * F, mono: P * M, post: P * U, joint: P * S, spacer: P * S * s.spacersPerJoint, beamLine: L * V * B, cart: (D - 1) * L * V })
      Object.assign(m, { frameDepth: fr.map(p => `${h} × ${ftInLane(p.in)}`), length: sp.map(p => inch(p.in)), deep: `${D} deep` })
      g0.lists = { frame: m.frameDepth, spacer: m.length }
    } else if (t === 'rack_pallet_flow') {
      const F = Math.ceil(D / 2) + 1
      Object.assign(c, { frame: P * F, post: P * F, beamLine: L * V * F, brake: L * V * Math.ceil(D / 2) })
      m.frameDepth = `${h} × ${ftInLane(run)}`
    } else {
      Object.assign(c, { post: P * (D + 1), laneStation: L * (D + 1), laneLevelStation: L * (D + 1) * V, laneGuide: s.floorGuides ? L : 0 })
      m.frameDepth = `${h} × ${ftInLane(run)}`
    }
    return { height: s.heightIn, counts: c, measures: m, frames, positions: L * D * V, ...(g0.lists ? { lists: g0.lists } : {}) }
  }
  if (t === 'rack_cantilever') {
    const s = cantSpec(o, gridSize), C = s.columns
    return {
      height: s.columnHeightIn, positions: cantSpots(s),
      counts: { rack: 1, level: s.levels, bay: Math.max(0, C - 1), column: C, base: C, arm: C * s.levels * s.sides, fixed: 1 },
      measures: { height: ftIn(s.columnHeightIn), lengthType: `${ftIn(s.armIn)} · ${s.armType === 'inclined' ? 'Inclined' : 'Straight'}`, length: ftIn(s.armIn), baseLength: ftIn(s.doubleSided ? 2 * s.baseIn : s.baseIn), spacing: ftIn(s.spacingIn) },
    }
  }
  if (t === 'rack_shelving') {
    const s = shelfSpec(o, gridSize), U = s.units, K = s.shelves, R = s.runs
    return {
      height: s.heightIn, positions: U * K * R,
      counts: { rack: 1, post: (U + 1) * 2 * R, postLine: (U + 1) * R, unit: U * R, shelf: U * K * R, postLineShelf: (U + 1) * K * R, fixed: 1 },
      measures: { height: ftIn(s.heightIn), unitWidth: inch(s.unitIn), depth: inch(s.depthIn), widthDepth: `${r2(s.unitIn)} × ${r2(s.depthIn)} in` },
    }
  }
  if (t === 'rack_carton_flow') {
    const s = cartonSpec(o, gridSize), B = s.bays, V = s.levels
    return {
      height: s.frameHeightIn, positions: cartonLanes(s),
      counts: { rack: 1, level: V, frame: B + 1, bay: B, cartonLane: cartonLanes(s), bayLevel: B * V, fixed: 1 },
      measures: { height: ftIn(s.frameHeightIn), frameDepth: `${ftIn(s.frameHeightIn)} × ${ftIn(s.depthIn)}`, depth: ftIn(s.depthIn), length: ftIn(s.bayWidthIn) },
    }
  }
  if (t === 'rack_mezzanine') {
    const s = mezzSpec(o, gridSize), seg = mezzRail(o, gridSize)
    let edge = 0
    for (let i = 0; i + 3 < seg.length; i += 4) edge += Math.hypot(seg[i + 2] - seg[i], seg[i + 3] - seg[i + 1])
    const sq = r2(s.areaSqFt)
    return {
      height: s.deckHeightIn, positions: sq,
      counts: { rack: 1, bay: s.baysX * s.baysY, column: mezzColumns(o, gridSize).length, stair: s.stairs.length, gate: s.gates.length, sqft: sq, openEdgeFt: r2(edge / gridSize), fixed: 1 },
      measures: { widthDepth: `${r2(s.wIn / 12)} × ${r2(s.hIn / 12)} ft`, height: ftIn(s.deckHeightIn), spacing: `${ftIn(s.spacingXIn)} × ${ftIn(s.spacingYIn)}` },
    }
  }
  return null
}

/** A line's number for a rack `heightIn` high: its own, or the highest band it is over. */
export function bandNum(line, heightIn) {
  let num = Number(line.num) || 0, at = -Infinity
  for (const b of line.bands || []) if (Number.isFinite(b?.overIn) && heightIn > b.overIn + 1e-9 && b.overIn > at) { at = b.overIn; num = Number(b.num) || 0 }
  return num
}
/** A line's size words from geometry `g` (a frame-indexed measure: its list). */
export function sizeOf(line, g) {
  const sz = line.size
  if (sz && typeof sz === 'object') return String(sz.custom ?? '')
  if (!sz || sz === 'none') return ''
  const v = g?.measures?.[sz]
  return v == null ? '' : v
}
const priceOf = (p) => (Number.isFinite(Number(p)) && p !== '' && p != null && Number(p) >= 0 ? Number(p) : null)

/** THE calculation: what setup `setup` turns rack `rack` into → [{ part, size, qty, price (each, or null), fixed (a fixed
 *  total: once per section) }] — every line, 0 quantities included (the BOM hides them). */
export function setupLines(setup, rack, ctx = {}) {
  const g = rackGeometry(rack, ctx)
  if (!setup || !g) return []
  const name = TYPE_NAMES[setup.type] || 'Rack'
  if (setup.quote === 'position') return [{ part: `${name} system`, size: positionWord(setup.type), qty: g.positions, price: priceOf(setup.price), fixed: false }]
  if (setup.quote === 'lump') return [{ part: `${name} system`, size: '', qty: 1, price: priceOf(setup.price), fixed: true }]   // (pb-round 3) once per setup per layout
  const out = []
  for (const line of setup.lines || []) {
    const per = line.per || 'rack', num = bandNum(line, g.height), price = priceOf(line.price), fixed = per === 'fixed'
    const count = fixed ? 1 : (g.counts[per] ?? 0)
    const sz = sizeOf(line, g)
    if (Array.isArray(sz)) {
      if (g.lists?.[per] === sz || (per === 'frame' && g.frames && sz.length === g.frames.length)) {
        // one row per frame (spacer) size, one on each post line (push-back: frames listed by depth, spacers by length)
        const each = sz.length ? count / sz.length : 0
        for (const s of sz) out.push({ part: line.part || '', size: s, qty: r2(num * each), price, fixed })
      } else out.push({ part: line.part || '', size: [...new Set(sz)].join(' / '), qty: r2(num * count), price, fixed })
    } else out.push({ part: line.part || '', size: sz, qty: r2(num * count), price, fixed })
  }
  return out
}

/* ── the Standard setups ── */
const L = (part, size, num, per) => ({ part, size, num, per, bands: [], price: null })
const DRIVE = (backTie) => [
  L('Upright', 'height', 1, 'post'), L('Rail arm', 'none', 2, 'laneLevelStation'), L('Rail', 'depth', 2, 'laneLevel'),
  L('Top tie', 'laneWidth', 1, 'laneStation'), ...(backTie ? [L('Back tie', 'laneWidth', 1, 'laneLevel')] : []), L('Floor guide', 'depth', 2, 'laneGuide'),
]
const STD_LINES = {
  rack_drive_in: DRIVE(true),
  rack_drive_through: DRIVE(false),
  rack_pushback: [
    L('Upright frame', 'frameDepth', 1, 'frame'), L('Mono-post', 'height', 1, 'mono'), L('Row spacer', 'length', 1, 'spacer'), L('Beam', 'laneWidth', 1, 'beamLine'),   // (pb-round4 6) + Mono-post
    L('Rail set', 'deep', 1, 'laneLevel'), L('Cart', 'none', 1, 'cart'), L('Entry guide', 'none', 2, 'lane'), L('Anchor', 'none', 2, 'post'),
  ],
  rack_pallet_flow: [
    L('Upright frame', 'frameDepth', 1, 'frame'), L('Beam', 'laneWidth', 1, 'beamLine'), L('Roller track', 'depth', 2, 'laneLevel'),
    L('Speed controller', 'none', 2, 'brake'), L('Pallet stop', 'none', 1, 'laneLevel'), L('Entry guide', 'none', 2, 'laneLevel'),
  ],
  rack_carton_flow: [L('Upright frame', 'frameDepth', 1, 'frame'), L('Carton lane', 'depth', 1, 'cartonLane'), L('Shelf beam', 'length', 2, 'bayLevel')],
  rack_cantilever: [L('Column', 'height', 1, 'column'), L('Arm', 'lengthType', 1, 'arm'), L('Base', 'baseLength', 1, 'base'), L('Brace', 'spacing', 1, 'bay'), L('Anchor', 'none', 2, 'base')],
  rack_shelving: [L('Post', 'height', 1, 'post'), L('Long beam', 'unitWidth', 2, 'shelf'), L('Short beam', 'depth', 1, 'postLineShelf'), L('Deck', 'widthDepth', 1, 'shelf')],
  rack_mezzanine: [],
}
export const stdId = (type) => 'std:' + type
export const isStandard = (s) => !!s && typeof s.id === 'string' && s.id.startsWith('std:')
/** Each type's Standard setup (read-only). */
export const STANDARD = Object.fromEntries(SETUP_TYPES.map(t => [t, Object.freeze({ id: stdId(t), name: 'Standard', type: t, quote: 'itemized', price: null, lines: STD_LINES[t] })]))
export const standardOf = (type) => STANDARD[type] || null

/** A setup's content, for comparing two (the name-clash rule): its type, quote, price and lines. */
export function setupBody(s) {
  const lines = (s?.lines || []).map(l => ({ part: l.part || '', size: l.size ?? 'none', num: Number(l.num) || 0, per: l.per || 'rack', bands: (l.bands || []).map(b => ({ overIn: Number(b.overIn), num: Number(b.num) || 0 })), price: priceOf(l.price) }))
  return JSON.stringify({ type: s?.type, quote: s?.quote || 'itemized', price: priceOf(s?.price), lines })
}
export const sameBody = (a, b) => setupBody(a) === setupBody(b)
/** A setup made clean (a file, an import): every field in its form, or null when it is not one. */
export function cleanSetup(s) {
  if (!s || typeof s !== 'object' || !SETUP_TYPE_SET.has(s.type)) return null
  const quote = QUOTES.some(q => q.value === s.quote) ? s.quote : 'itemized'
  const lines = (Array.isArray(s.lines) ? s.lines : []).map(l => ({
    part: String(l?.part ?? ''), size: l?.size && typeof l.size === 'object' ? { custom: String(l.size.custom ?? '') } : (typeof l?.size === 'string' ? l.size : 'none'),
    num: Math.max(0, Number(l?.num) || 0), per: typeof l?.per === 'string' ? l.per : 'rack',
    bands: (Array.isArray(l?.bands) ? l.bands : []).filter(b => Number.isFinite(Number(b?.overIn))).map(b => ({ overIn: Number(b.overIn), num: Math.max(0, Number(b.num) || 0) })),
    price: priceOf(l?.price),
  }))
  return { id: String(s.id || ''), name: String(s.name || 'Setup').trim() || 'Setup', type: s.type, quote, price: priceOf(s.price), lines }
}

/* ── the BOM: one section per setup in use ── */
/** The setup a rack uses, from `lookup` (racks/setupStore.js setupFor — or any function rack → setup). */
const tagLen = (a, b) => (a.tag.length - b.tag.length) || a.tag.localeCompare(b.tag)
/** The setup sections of the BOM: one per setup in use, in the types' order (Standard first, then by name):
 *  [{ id ('<type>|<setupId>'), type, setupId, name ('Push-back · Standard'), quote, priced, rows: [{ tag, id }],
 *  lines: [{ key, part, size, qty, ids, rows: { [tag]: qty }, price, total }], total }] — 0 quantities left out; a setup
 *  with no line left: no section (its racks are "not in this BOM" — `empty`). → { sections, empty: [rack ids], total }.
 *  `tagOf(id)`: a rack's tag (D1, P2 …); `levelsOf(rack)`: its levels as counted. */
export function setupBom(racks, { setupOf, tagOf = () => '', levelsOf = () => undefined, gridSize = 40 } = {}) {
  const groups = new Map()
  for (const o of racks.filter(isSetupRack)) {
    const s = setupOf(o)
    if (!s) continue
    const k = o.type + '|' + s.id
    if (!groups.has(k)) groups.set(k, { s, racks: [] })
    groups.get(k).racks.push({ o, tag: tagOf(o.id) || '' })
  }
  const sections = [], empty = []
  const order = [...groups.values()].sort((a, b) => (SETUP_TYPES.indexOf(a.s.type) - SETUP_TYPES.indexOf(b.s.type)) || (isStandard(b.s) - isStandard(a.s)) || a.s.name.localeCompare(b.s.name))
  for (const { s, racks: rs } of order) {
    rs.sort(tagLen)
    const m = new Map(), partAt = new Map(), used = new Set()
    for (const { o, tag } of rs) {
      let any = false
      for (const p of setupLines(s, o, { gridSize, levels: levelsOf(o) })) {
        if (!(p.qty > 0)) continue
        any = true
        const key = p.part + '|' + p.size + (p.price != null ? '|' + p.price : '')   // as before with no price
        if (!partAt.has(p.part)) partAt.set(p.part, partAt.size)
        if (!m.has(key)) m.set(key, { key, part: p.part, size: p.size, qty: 0, ids: [], rows: {}, price: p.price, at: m.size, fixed: p.fixed })
        const l = m.get(key)
        if (p.fixed) { if (p.qty > l.qty) { l.qty = p.qty; l.rows = { [tag]: p.qty } } }
        else { l.qty = r2(l.qty + p.qty); l.rows[tag] = r2((l.rows[tag] || 0) + p.qty) }
        if (!l.ids.includes(o.id)) l.ids.push(o.id)
      }
      if (any) used.add(o.id); else empty.push(o.id)
    }
    if (!m.size) continue
    const lines = [...m.values()].sort((a, b) => (partAt.get(a.part) - partAt.get(b.part)) || (a.at - b.at))
      .map(({ at, fixed, ...l }) => ({ ...l, total: l.price != null ? r2(l.qty * l.price) : null }))
    const priced = lines.some(l => l.price != null)
    sections.push({
      id: isStandard(s) ? s.type : s.type + '|' + s.id, type: s.type, setupId: s.id, name: `${TYPE_NAMES[s.type]} · ${s.name}`, quote: s.quote || 'itemized', priced,
      rows: rs.filter(r => used.has(r.o.id)).map(r => ({ tag: r.tag, id: r.o.id })), lines,
      total: priced ? r2(lines.reduce((t, l) => t + (l.total || 0), 0)) : null,
    })
  }
  const anyPrice = sections.some(x => x.priced)
  return { sections, empty, total: anyPrice ? r2(sections.reduce((t, x) => t + (x.total || 0), 0)) : null }
}

/** "$3,148.00". */
export const money = (v) => (v == null ? '' : '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
/** A count as words in a line: "2 per bay (over 12 ft: 3)". */
export function countWords(line, fmtIn = (v) => `${r2(v / 12)} ft`) {
  const b = (line.bands || []).map(x => `over ${fmtIn(x.overIn)}: ${x.num}`).join(', ')
  return `${line.num} ${COUNT_WORDS[line.per] || line.per}${b ? ` (${b})` : ''}`
}
