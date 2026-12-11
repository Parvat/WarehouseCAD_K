// problemMarks.js — (bom-setups B1) the plan's problem markers the aisle labels don't already carry, live while the problem
// exists, at a real size (CLAUDE.md Rule 8 — the aisle labels' text height):
//   - a short clearance — a mezzanine's pallet gate (its face aisle), a stair's landing, a rack in a door's clear space: a
//     red dimension arrow from the gate, the stair's foot or the door to what blocks it, and a red chip on it
//     "<actual> · needs <required>" (laid out as an aisle chip is: on the arrow when it fits, else just past it, clear of
//     racks, columns and other chips);
//   - an overlap, a column on an upright frame, a rack inside a zone: ONE red chip by the spot — "overlaps R4 by 1' 4"",
//     "hits column C4" ("hits 5 columns" past two — Check lists them), "inside the Office by 2'" — at the clearances' text
//     height (9″), on the spot when it is clear, else just beside it, off racks, columns, walls, zones and the other chips
//     (the X marks on the lost positions stay as they are).
// The beam aisles, the faces with a wall or zone in front, the lane racks' faces (ENTRY, LOAD, PICK, the arm side, the
// pick side), the cross-aisles and the columns in an aisle carry theirs on their own width labels (hitTest.js
// aisleLabelLayout, faceAisles.js, laneFaces.js, crossAisles.js, aisleMarks.js) — "9' 6" · needs 10' 6"", red.
// Each marker has the key of its Check layout item (utils/layoutCheck.js issueKey): an item marked as OK hides it. The
// texts are Check's own (the same names and lengths). Drawn by the canvas (canvas2/Overlays.jsx ProblemMarks) and the
// PDF (export/pdfExport.js, with the marks). Pure.
import { mezzWarnings } from '../racks/mezzCheck'
import { rackFootprint, MHE_PROFILES } from '../generate/columnCheck'
import { layoutColumns } from '../generate/usableCapacity'
import { rackIssues } from '../utils/bayBeam'
import { doorClearRects } from '../utils/doorClear'
import { checkNames } from '../utils/checkWords'
import { doorClearSide } from '../utils/checkWords'
import { fmtLen, fmtLenDown } from '../utils/copyChange'
import { zoneName } from '../generate/faceAisles'
import { overhangBox, overhangWords } from '../racks/pbOverhang'
import { laneFaceGaps } from '../generate/laneFaces'
import { walkwayInNow } from '../utils/zoneCheck'
import { otherAvoid } from '../canvas2/rowLabelPlace'
import { chipSolids, aisleLabelOps, pillOps, LABEL_FONT, AISLE_DRIVE_COLOR, AISLE_PICK_COLOR } from './labelOps'
import { AISLE_LABEL_FONT_PX, AISLE_LABEL_PADX_PX } from '../canvas2/hitTest'
import { markerByRule, rulesOf } from '../rules/checkRules'
import { ruleItems } from '../rules/customRules'
import { C } from '../theme/style'   // (style-pass) theme/style.js tokens

const isRack = (o) => typeof o?.type === 'string' && o.type.startsWith('rack_') && o.width > 0 && o.height > 0
const isZone = (o) => typeof o?.type === 'string' && o.type.startsWith('zone_') && o.width > 0 && o.height > 0
const MEZZ = 'rack_mezzanine'
const key = (kind, ids) => kind + ':' + [...ids].sort().join(',')
const ov = (a, b) => ({ x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), w: Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h: Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) })
const mid = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

/** The markers: [{ key, kind: 'dim', from, dir: [ux, uy], clear (px), text } | { key, kind: 'chip', at: { x, y }, text }].
 *  `uprightHits`: the column check's (a column on an upright frame); `marks`: Check's items marked as OK (their keys). */
export function problemMarkers(objects, opts = {}) {
  // (rules) each marker through its rule (Off: none; Warning: amber), and the rules' own (custom, column and wall clearance)
  if (!Array.isArray(objects)) return []
  const T = opts.T || undefined
  const base = problemMarkersStd(objects, opts)
  if (!rulesOf(T)) return base
  const out = base.map(m => markerByRule(m, T)).filter(Boolean)
  let extra = []
  try { extra = ruleItems(objects, opts.gridSize ?? 40, T, T?.project?.rules?.wallClearIn ?? 3) } catch { extra = [] }
  for (const it of extra) {
    if (!it.marker) continue
    const k = it.kind + ':' + [...it.ids].sort().join(',')
    if (opts.marks && opts.marks.has(k)) continue
    out.push({ key: k, ...it.marker, warn: it.severity !== 'error' })
  }
  return out
}
function problemMarkersStd(objects, { gridSize = 40, profile = MHE_PROFILES.reach, uprightHits = [], marks = null, T = null } = {}) {
  if (!Array.isArray(objects)) return []
  const racks = objects.filter(isRack)
  if (!racks.length) return []
  const out = [], len = (px) => fmtLen(px, gridSize), short = (px) => fmtLenDown(px, gridSize)
  let N = null
  const names = () => (N || (N = checkNames(objects, T, gridSize)))
  const foot = new Map(racks.map(r => [r.id, rackFootprint(r)]))
  // a mezzanine's pallet gates and stair landings
  for (const m of mezzWarnings(objects, gridSize, profile)) {
    // (pb-round 6) Check lists these as warnings: amber
    out.push({ key: key(m.kind === 'gate' ? 'mezz-gate' : 'mezz-landing', [m.id]), kind: 'dim', warn: true, from: m.from, dir: m.dir, clear: m.clear, text: `${short(m.clear)} · needs ${len(m.need)}` })
  }
  // overlaps: candidate pairs by a sweep along x, each confirmed by the one rule (utils/bayBeam.js rackIssues)
  const list = racks.filter(r => r.type !== MEZZ).map(r => ({ r, f: foot.get(r.id) })).sort((a, b) => a.f.x - b.f.x)
  for (let i = 0; i < list.length; i++) {
    const a = list[i]
    for (let j = i + 1; j < list.length && list[j].f.x < a.f.x + a.f.w; j++) {
      const b = list[j], area = ov(a.f, b.f)
      if (!(area.w > 0.01 && area.h > 0.01)) continue
      if (!rackIssues(a.r, [a.r, b.r], gridSize).overlaps.includes(b.r.id)) continue
      // as Check names it: the first in the layout's order overlaps the other
      const [p, q] = objects.indexOf(a.r) <= objects.indexOf(b.r) ? [a.r, b.r] : [b.r, a.r]
      const tp = names().rack(p.id), tq = names().rack(q.id), by = Math.min(area.w, area.h)
      out.push({ key: key('overlap', [p.id, q.id]), kind: 'chip', at: mid(area), text: tp === tq ? `overlap ${len(by)}` : `overlaps ${tq} by ${len(by)}` })
    }
  }
  // a rack inside a zone; a rack in a door's clear space (the arrow from the door)
  const zones = objects.filter(isZone), doors = doorClearRects(objects, gridSize), byId = new Map(objects.map(o => [o.id, o]))
  for (const r of racks) {
    const f = foot.get(r.id)
    for (const z of zones) {
      const a = ov(f, { x: z.x, y: z.y, w: z.width, h: z.height })
      if (a.w > 0.01 && a.h > 0.01) out.push({ key: key('zone', [r.id, z.id]), kind: 'chip', at: mid(a), text: `inside the ${z.label || zoneName(z) || 'zone'} by ${len(Math.min(a.w, a.h))}` })
    }
    const seen = new Set()
    for (const c of doors) {
      if (seen.has(c.doorId)) continue
      const a = ov(f, c)
      if (!(a.w > 0.01 && a.h > 0.01)) continue
      seen.add(c.doorId)
      const s = doorClearSide(c, byId.get(c.doorId), f)
      out.push({ key: key('door', [r.id, c.doorId]), kind: 'dim', from: s.from, dir: s.dir, clear: s.clear, text: `${short(s.clear)} · needs ${len(s.need)}` })
    }
  }
  // (pb-round6 2) a push-back's pallet hanging past its back: how far, beside it (Check's chain item)
  for (const r of racks) {
    const box = overhangBox(r, gridSize)
    if (box) out.push({ key: key('pb-chain', [r.id]), kind: 'chip', at: mid(box), box, rotation: r.rotation || 0, text: overhangWords(r, gridSize) })
  }
  // a column on an upright frame: one chip per rack, at its first column
  if (uprightHits.length) {
    const cols = layoutColumns(objects, gridSize), by = new Map()
    for (const h of uprightHits) { if (!by.has(h.rackId)) by.set(h.rackId, new Set()); by.get(h.rackId).add(h.columnIndex) }
    for (const [id, set] of by) {
      const cs = [...set].map(i => cols[i]).filter(Boolean)
      if (!cs.length) continue
      const nm = cs.map(c => names().column(c)), list2 = nm.length > 1 ? nm.slice(0, -1).join(', ') + ' and ' + nm[nm.length - 1] : nm[0]
      out.push({ key: key('upright', [id]), kind: 'chip', at: mid(cs[0]), text: cs.length > 2 ? `hits ${cs.length} columns` : `hits column${cs.length === 1 ? '' : 's'} ${list2}` })
    }
  }
  return marks ? out.filter(m => !marks.has(m.key)) : out
}

/** (pb-round6 2) Every marker's ops, in order: an overhang's note (`m.box`) last, off every other label too — the aisle, cross-
 *  aisle and face widths, the lane racks' face chips, the column clearances, the face words, the row numbers (`solids`). */
export function problemMarksOps(list, { objects, gridSize = 40, profile = MHE_PROFILES.reach, marks = null, lz, chipLz = lz, solids = null }) {
  const out = [], s = solids ? solids.slice() : null
  for (const m of list) if (!m.box) out.push({ key: m.key, ops: problemMarkOps(m, lz, s, chipLz) })
  const notes = list.filter(m => m.box)
  if (!notes.length) return out
  const all = [...(s || []), ...otherAvoid(objects, gridSize)]
  for (const g of laneFaceGaps(objects, { gridSize, profile, walkwayIn: walkwayInNow() })) if (!(marks && marks.has(g.key)))
    for (const o of aisleLabelOps({ ...g, level: g.warn ? 2 : 1 }, lz, { solids: chipSolids(objects, gridSize) })) if (o.op === 'rect') all.push({ x: o.x, y: o.y, w: o.w, h: o.h })
  for (const m of notes) out.push({ key: m.key, ops: problemMarkOps(m, lz, all, chipLz) })
  return out
}
/** (pb-round6 2) The spots for a chip `w` × `h` BESIDE a push-back's overhang `m.box`, best first: off its left end, then its
 *  right (as the rack is turned), its outer edge the pallets' — never past them, where the rack's own size label is — then
 *  further out, then back along the rack's side. */
function besideBox(m, w, h, gap) {
  const a = (m.rotation * Math.PI) / 180, bx = Math.round(Math.sin(a)), by = -Math.round(Math.cos(a)), b = m.box, out = []   // (bx, by): its back, in world
  const across = !by   // turned: the overhang runs up and down
  const size = across ? w : h, deep = across ? b.w : b.h
  const edge = across ? (bx > 0 ? b.x + b.w : b.x) : (by > 0 ? b.y + b.h : b.y), sgn = across ? bx : by
  const mid0 = deep >= size ? edge - (sgn * deep) / 2 : edge - (sgn * size) / 2
  const left = across ? bx < 0 ? 1 : -1 : by > 0 ? 1 : -1   // its local left, in world
  for (const back of [0, 1, 2, 3]) for (const side of [left, -left]) for (const k of [0, 1, 2]) {
    const d = mid0 - sgn * back * (size + gap), len = across ? h : w
    const p = side < 0 ? (across ? b.y : b.x) - gap - len / 2 - k * (len + gap) : (across ? b.y + b.h : b.x + b.w) + gap + len / 2 + k * (len + gap)
    out.push(across ? { x: d, y: p } : { x: p, y: d })
  }
  return out
}
/** One marker's label ops at text scale `lz` (the aisle labels') — a dimension arrow and its chip — or a chip at `chipLz`
 *  (the clearances'). `solids`: what a chip keeps off (labelOps chipSolids — it grows as chips are laid). */
export function problemMarkOps(m, lz, solids = null, chipLz = lz) {
  if (m.kind === 'dim') {
    const [ux, uy] = m.dir, horiz = !!uy, e = { x: m.from.x + ux * m.clear, y: m.from.y + uy * m.clear }
    const L = horiz
      ? { isHoriz: true, gapLo: Math.min(m.from.y, e.y), gapHi: Math.max(m.from.y, e.y), positions: [m.from.x], runLo: m.from.x, runLen: 0 }
      : { isHoriz: false, gapLo: Math.min(m.from.x, e.x), gapHi: Math.max(m.from.x, e.x), positions: [m.from.y], runLo: m.from.y, runLen: 0 }
    return aisleLabelOps({ ...L, labelMid: (L.gapLo + L.gapHi) / 2, level: m.warn ? 2 : 1, text: m.text }, lz, { solids })   // (pb-round 6) a warning's arrow amber
  }
  const z = chipLz, fs = AISLE_LABEL_FONT_PX / z, padX = AISLE_LABEL_PADX_PX / z
  const w = m.text.length * fs * 0.62 + padX * 2, h = fs * 1.5, gap = 4 / z
  // on the spot, else the nearest of: above, below, left, right of it (one and two chip-steps out) — clear of the solids
  const at = { ...(m.box ? besideBox(m, w, h, 8 / z)[0] : m.at) }
  if (solids) {
    const box = (c) => ({ x: c.x - w / 2, y: c.y - h / 2, w, h })
    const free = (b) => !solids.some(q => Math.min(b.x + b.w, q.x + q.w) - Math.max(b.x, q.x) > 0.5 && Math.min(b.y + b.h, q.y + q.h) - Math.max(b.y, q.y) > 0.5)
    const cands = m.box ? besideBox(m, w, h, 8 / z) : [{ x: at.x, y: at.y }]
    if (!m.box) for (const k of [1, 2, 3, 4]) cands.push({ x: at.x, y: at.y - k * (h + gap) }, { x: at.x, y: at.y + k * (h + gap) }, { x: at.x - k * (w + gap), y: at.y }, { x: at.x + k * (w + gap), y: at.y })
    const pick = cands.find(c => free(box(c)))
    if (pick) { at.x = pick.x; at.y = pick.y }
    solids.push(box(at))
  }
  return pillOps(at.x, at.y, m.text, fs, z, { color: C.white, bg: m.warn ? AISLE_PICK_COLOR : AISLE_DRIVE_COLOR, padX, heightScale: 1.5, rx: 2 / z, opacity: 0.95 })
}
void LABEL_FONT
