// layoutCheck.js — "Check layout": every problem in the layout, listed.
//
// It only REPORTS — nothing is blocked or moved. Every rule is an existing
// one, asked here, never copied:
//   aisles       rowAisleGaps (generate/rowAisles.js): beam racks paired as the
//                aisle labels pair them — under the drive width an ERROR; under the pick width
//                not listed: its faces lose their positions (X marks, off usable —
//                generate/narrowAisles.js), and so does a face with a zone or a wall in front
//                aisle labels pair them (neighbourPairs — so a label and its
//                check never disagree), other rack types by rowGaps; each gap
//                graded by rowAisleLevel (generate/columnCheck.js; the aisle width label's colour too)
//   columns      runColumnCheck (the Column Check): upright hits, columns in
//                an aisle, positions lost in the rack and in pick zones
//   overlap/wall rackIssues (utils/bayBeam.js)
//   reach        rackReachable (the pick-zone test, at the travel width)
//   way in       cutOffRacks (generate/aisleAccess.js): racks only a dead-end
//                pocket reaches — an aisle closed at both ends (exact width)
//   cross-aisle  failingCrossAisles (utils/copyChange.js): sectionCrossAisles per line, between
//                sections, under the travel width — underTravel (0.001 ft); the cross-aisle label's red too
//   bays         oversizedBayIndices (utils/capacity.js)
//
// ERRORS (can't be built or reached): an aisle a truck can't drive, a
// cross-aisle between sections under the travel width, racks overlapping, a rack past a wall or outside the building, a column on an
// upright frame, a rack nobody can reach, racks with no way in (the pocket
// highlighted), a zone with no way in — no access from any aisle (utils/zoneCheck.js).
// WARNINGS (cost positions, or need a look):
// columns blocking pallets, a bay too short for a pallet, angled racks whose column losses weren't checked. (An aisle a
// truck can drive but not pick from is not listed: its faces lose their positions — narrowAisles.js.)
//
// REMINDERS (nothing wrong, something not set): the project's clear height or sprinkler height not set (utils/project.js
// projectReminders — elevations assume 24'); listed apart, never counted as issues.
//
// Each item: { severity, kind, text, ids (the objects involved), box (world
// rect to zoom to), highlight (the PROBLEM itself, drawn when the item is
// clicked: [{ x, y, w, h, color, mode: 'fill' | 'outline', label? }]) }.
// (bom-setups B2) A rack item says three things, with the actual distances: WHAT is wrong, WHERE (the rack as the plan
// names it: R3, R3–R4, D1, M1; a column by its bubbles: C4) and the FIX — { what (the sentence, the place in it), where,
// fix, text: "<what> — Fix: <fix>." }. A fix that is one move carries `fixAction` (utils/checkWords.js: a rack moved by
// the stated distance, a drive-in's entry flipped) — Check's Fix button does it, one undo. `target`: what a click on the
// item selects ({ id, part?: { kind: 'gate' | 'stair', i } } — the gate, not its mezzanine; the rack, not its row).
// Clicking an item selects NOTHING: it zooms to the spot and highlights the
// problem (canvas2/IssueHighlight.jsx) until the next click on the canvas or
// the next check; the user then clicks what they want to change. The last
// result, the highlight, the export question and "go to it" live in the small
// store below.

import { namesFor } from './rackTypes'
import { create } from 'zustand'
import { membership, isSection, polygonOf } from './sectionAreas'
import { rackFootprint, rowGaps, rowAisleLevel, rackReachable, MHE_PROFILES, uprightFramesLocal, localRectToWorld } from '../generate/columnCheck'
import { uprightXs } from '../render/rackOps'
import { blockedPositionRects } from '../render/labelOps'
import { runColumnCheck, layoutColumns, layoutFloors, isRack } from '../generate/usableCapacity'
import { rackIssues } from './bayBeam'
import { cutOffRacks } from '../generate/aisleAccess'
import { rowAisleGaps } from '../generate/rowAisles'
import { zoneName } from '../generate/faceAisles'
import { narrowAisleBlocks, blockedKeys } from '../generate/narrowAisles'
export { rowAisleGaps }
export { doorClearSide } from './checkWords'   // (bom-setups B2)
import { oversizedBayIndices } from './capacity'
import { buildingOutline, boxOnFloor } from './floorGeom'
import { fmtLen, fmtLenDown, sectionLabel, failingCrossAisles } from './copyChange'
import { getColumnCheckView } from '../generate/columnCheckView'
import { elevationIssues, ceilingOf, sprinklerClearance, levelsResolver, rackBuilding, buildingClearIn } from './elevations'
import { getRackCapacity } from './capacity'
import { laneSpec, laneChange } from '../racks/laneEngine'
import { chainIssues } from '../racks/depthChain'   // (pb-round4 2)
import { unitsNow } from './units'
import { pbTopPallet, pbFitIssues, pbInstall, pbEditPatch, PB_LIFT_IN } from '../racks/pushbackElevation'   // (pb-round 4) a push-back's top pallet; (pb-round2 4) its opening
import { projectReminders } from './project'
import { useDragPreview } from '../canvas2/dragPreview'
import { closedZones, walkwayInNow } from './zoneCheck'
import { DEFAULT_RULES } from '../rules/defaults'
import { equipmentResolver } from './equipment'
import { isDeep, deepOf, reachesDeep } from './deep'   // (r2-double-deep)
import { rackLinesNow } from './rackLines'
import { laneFaceGaps } from '../generate/laneFaces'   // (rack-round2 1)
import { doorClearRects, DOOR_NAMES } from './doorClear'
import { DEFAULT_FILL_SETTINGS } from '../generate/fillRacking'
import { mezzWarnings } from '../racks/mezzCheck'   // (r9-mezzanine)
import { checkNames, rowIds, moveFits, firstFit, dirWord, upInch, tagOrder, doorClearSide } from './checkWords'   // (bom-setups B2)
import { planSlideOff } from './slideOffColumn'
import { innerOutline } from './floorGeom'
import { setMezzPart } from '../racks/mezzPart'
import { ruleProfile, applyRuleLevels, ruleIn } from '../rules/checkRules'   // (rules) the job's rule set
import { ruleItems } from '../rules/customRules'

const FP = new Set(['fp_rect', 'fp_l', 'fp_l_mirror', 'fp_t', 'fp_u', 'fp_cross'])
const TYPE_NAMES = namesFor('check')   // utils/rackTypes.js (R1)

/** "Row 5, section 3" for a generated row; "Double row 4" (its place among
 *  the racks) for one placed by hand. */
export function rackName(r, racks) {
  if (r.rowIndex != null) return `Row ${r.rowIndex}${r.genSection != null ? `, section ${sectionLabel(r.genSection)}` : ''}`
  const same = racks.filter(o => o.type === r.type)
  return `${TYPE_NAMES[r.type] || 'Rack'} ${same.indexOf(r) + 1}`
}
/** Two racks as one phrase: "rows 4 and 5, section 3" when they share a section. */
function pairName(a, b, racks) {
  if (a.rowIndex != null && b.rowIndex != null && a.genSection === b.genSection) {
    const [p, q] = [a.rowIndex, b.rowIndex].sort((x, y) => x - y)
    return `rows ${p} and ${q}${a.genSection != null ? `, section ${sectionLabel(a.genSection)}` : ''}`
  }
  const lc = (t) => t.charAt(0).toLowerCase() + t.slice(1)
  return `${lc(rackName(a, racks))} and ${lc(rackName(b, racks))}`
}
const boxOf = (f) => ({ x: f.x, y: f.y, w: f.w, h: f.h })

/* the highlight colours: red = can't be built / reached, orange = a column on
   an upright, amber = costs positions or needs a look */
export const HL = { red: '#C0392B', orange: '#E67E22', amber: '#B87309' }
const shade = (b, color, label) => ({ x: b.x, y: b.y, w: b.w, h: b.h, color, mode: 'fill', ...(label ? { label } : {}) })
const outline = (b, color) => ({ x: b.x, y: b.y, w: b.w, h: b.h, color, mode: 'outline' })
/* a blocked pallet position: the X mark's own spot, drawn as a glowing X */
const xmark = (b, color) => ({ x: b.x, y: b.y, w: b.w, h: b.h, color, mode: 'xmark' })
/** Bay `i` of a rack as a world rect (its whole depth, both faces). */
const bayRect = (r, i, gridSize) => {
  const { xs, upW } = uprightXs(r, gridSize)
  if (!(i >= 0 && i < xs.length - 1)) return null
  return localRectToWorld(r, { x: xs[i] + upW, y: r.y, w: xs[i + 1] - xs[i] - upW, h: r.height })
}
const union = (boxes) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const b of boxes) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h) }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}


/** Every problem in `objects`: { errors: [item], warnings: [item] }. Each rack is checked against its own aisle
 *  equipment (utils/equipment.js — its section's, else the project's forklift `profile`): with every rack on `profile`
 *  one pass; otherwise one pass per equipment in use, each item kept from the pass of the equipment that governs it —
 *  its racks' (the stricter of them), or the project's forklift for an item with no rack. */
export function checkLayout(objects, opts = {}) {
  // (rules) measured with the widths the job's rules type, the rules' own items added (custom, column and wall
  // clearance), then every item at its rule's level (Off: gone). Standard (an old file): exactly as before.
  const T = opts.elevations || undefined
  const res = checkLayoutAll(objects, { ...opts, profile: ruleProfile(opts.profile || MHE_PROFILES.reach, T) })
  let extra = []
  try { extra = ruleItems(objects, opts.gridSize ?? 40, T, T?.project?.rules?.wallClearIn ?? 3) } catch { extra = [] }
  const out = extra.length ? { ...res, errors: [...res.errors, ...extra.filter(i => i.severity === 'error')].sort(byKind), warnings: [...res.warnings, ...extra.filter(i => i.severity !== 'error')].sort(byKind) } : res
  return applyRuleLevels(out, T)
}
function checkLayoutAll(objects, opts = {}) {
  const profile = opts.profile || MHE_PROFILES.reach
  const R = equipmentResolver(objects, profile)
  if (R.single) return checkLayoutOne(objects, { ...opts, profile })
  const rackIds = new Set(objects.filter(isRack).map(o => o.id))
  const gov = (item) => { const ids = (item.ids || []).filter(id => rackIds.has(id)); return ids.length ? R.pair(...ids) : profile }
  let first = null
  const errors = [], warnings = []
  for (const p of R.inUse) {
    const res = checkLayoutOne(objects, { ...opts, profile: p })
    if (!first) first = res
    for (const i of res.errors) if (gov(i).key === p.key) errors.push(i)
    for (const i of res.warnings) if (gov(i).key === p.key) warnings.push(i)
  }
  return { ...first, errors: errors.sort(byKind), warnings: warnings.sort(byKind) }
}

function checkLayoutOne(objects, { profile = MHE_PROFILES.reach, gridSize = 40, pickBothSides = false, elevations = null, walkwayIn = DEFAULT_RULES.zones.walkwayIn } = {}) {
  const errors = [], warnings = []
  const racks = objects.filter(isRack)
  const byId = new Map(objects.map(o => [o.id, o]))
  const foot = new Map(racks.map(r => [r.id, rackFootprint(r)]))
  const name = (r) => rackName(r, racks)
  const len = (px) => fmtLen(px, gridSize)
  // a width that FAILS reads rounded DOWN to the inch, so it never reads the same as the width it needs
  // (7.99 ft is 7' 11", never 8')
  const short = (px) => fmtLenDown(px, gridSize)
  const travelPx = (profile.travelFt ?? 8) * gridSize, aislePx = profile.aisleFt * gridSize
  /* (bom-setups B2) the three parts; a move fix and what it does */
  const N = checkNames(objects, elevations, gridSize)
  const say = (where, what, fix, more = {}) => ({ where, what, fix: fix || null, text: fix ? `${what} — Fix: ${fix}.` : what, ...more })
  const ctr = (f) => ({ x: f.x + f.w / 2, y: f.y + f.h / 2 })
  /** Move rack `id` (its whole row) by `dist` px along unit [ux, uy] (rounded up to the inch): { text, action | null }. */
  const moveOf = (id, dist, [ux, uy], ignore = []) => {
    const d = upInch(Math.max(dist, 0), gridSize), ids = rowIds(objects, id, gridSize), dx = ux * d, dy = uy * d
    const ok = d > 0 && moveFits(objects, ids, dx, dy, gridSize, ignore)
    return { text: `move ${N.rack(id)} ${len(d)} ${dirWord(dx, dy)}`, action: ok ? { type: 'move', ids, dx, dy } : null, d }
  }
  /** Two racks `a` (first) and `b` across an aisle `gap` px wide that needs `need`: `b` moved away from `a` — else `a` from `b`. */
  const apart = (a, b, gap, need) => {
    const fa = ctr(foot.get(a.id)), fb = ctr(foot.get(b.id)), alongY = Math.abs(fb.y - fa.y) >= Math.abs(fb.x - fa.x)
    const u = alongY ? [0, Math.sign(fb.y - fa.y) || 1] : [Math.sign(fb.x - fa.x) || 1, 0]
    const m1 = moveOf(b.id, need - gap, u)
    if (m1.action) return { fix: m1.text, action: m1.action }
    const m2 = moveOf(a.id, need - gap, [-u[0], -u[1]])
    if (m2.action) return { fix: m2.text, action: m2.action }
    return { fix: `make ${len(m1.d)} more room between them (neither can move that far)`, action: null }
  }
  const aisleName = (a, b, box) => { const c = ctr(box); return `${N.face(a.id, c.x, c.y)}–${N.face(b.id, c.x, c.y)}` }

  // ── aisles between neighbouring rows ──
  const pinchedPairs = new Set()
  for (const g of rowAisleGaps(racks.filter(r => ((r.rotation || 0) % 90) === 0))) {
    // the one grade (rowAisleLevel): the aisle width label is coloured by it too
    const lvl = rowAisleLevel(g.gapLen, profile, gridSize)
    // under the pick width only: its faces' positions come off usable with X marks (narrowAisles.js), not listed here
    if (lvl !== 1) continue
    pinchedPairs.add(g.top.id + '|' + g.bot.id)
    const where = aisleName(g.top, g.bot, g.box), mv = apart(g.top, g.bot, g.gapLen, travelPx)
    errors.push({ severity: 'error', kind: 'aisle-drive', ids: [g.top.id, g.bot.id], box: g.box,
      highlight: [shade(g.box, HL.red, `${short(g.gapLen)} · needs ${len(travelPx)}`)], target: { id: mv.action?.ids?.[0] || g.bot.id }, fixAction: mv.action,
      ...say(where, `${where} aisle is too narrow to drive: ${short(g.gapLen)}, needs ${len(travelPx)}`, mv.fix) })
  }

  // ── cross-aisles between sections, per line, under the travel width (to 0.001 ft) — an ERROR: a truck
  //    can't drive it, even where the racks are reachable another way (a pocket with none is "No way in") ──
  for (const fp of objects.filter(o => FP.has(o.type))) for (const rot of [false, true]) {
    for (const g of failingCrossAisles(objects, fp.id, rot, profile, gridSize)) {
      const w = g.hi - g.lo
      const box = rot ? { x: g.cross[0], y: g.lo, w: g.cross[1] - g.cross[0], h: w } : { x: g.lo, y: g.cross[0], w, h: g.cross[1] - g.cross[0] }
      // the two racks either side of it — a line cut by cross-aisles keeps one name (fixes-x): "in R18–R19" then
      const na = N.rack(g.a.id), nb = N.rack(g.b.id), where = na === nb ? na : `${na} and ${nb}`
      errors.push({ severity: 'error', kind: 'cross-aisle', ids: [g.a.id, g.b.id], box,
        highlight: [shade(box, HL.red, `${short(w)} · needs ${len(travelPx)}`)], target: { id: g.a.id },
        ...say(where, `Cross-aisle ${na === nb ? 'in' : 'between'} ${where} is too narrow: ${short(w)}, needs ${len(travelPx)}`, `widen it by ${len(upInch(travelPx - w, gridSize))}`) })
    }
  }

  // ── the column check ──
  const cols = layoutColumns(objects, gridSize)
  /* (wall-columns round) a clash with a wall column — one that now stands fully inside the wall — in a layout laid out
     before: re-running Fill or Generate on that area lays the rows out from the columns' face */
  const WALL_FIX = ' — a wall column: re-run Fill or Generate on this area to fix it'
  const anyWall = (idx) => idx.some(i => cols[i]?.wall)
  const res = runColumnCheck(objects, { profile, gridSize, pickBothSides, elevations })
  if (res) {
    // a column in an aisle leaving less than the travel width
    for (const b of res.aisleBlocks) {
      if (b.level !== 1) continue
      const [t, u] = b.betweenRows.map(id => byId.get(id))
      if (!t || !u || pinchedPairs.has(t.id + '|' + u.id)) continue
      pinchedPairs.add(t.id + '|' + u.id)
      const col = cols[b.columnIndex]
      const band = col ? (b.axis === 'x' ? { x: b.gapStart, y: col.y, w: b.gapEnd - b.gapStart, h: col.h } : { x: col.x, y: b.gapStart, w: col.w, h: b.gapEnd - b.gapStart }) : null
      const cb = col ? union([col, band]) : boxOf(foot.get(t.id)), where = aisleName(t, u, cb), cn = col ? N.column(col) : 'a column'
      const clr = b.clearFt * gridSize, d = upInch(travelPx - clr, gridSize)
      errors.push({ severity: 'error', kind: 'aisle-drive', ids: [t.id, u.id], box: cb,
        highlight: band ? [shade(band, HL.red, `${short(clr)} · needs ${len(travelPx)}`)] : [], target: { id: u.id },
        ...say(where, `${where} aisle is too narrow at column ${cn}: ${short(clr)} clear, needs ${len(travelPx)}`,
          (anyWall([b.columnIndex]) ? 're-run Fill or Generate on this area (a wall column), or ' : '') + `move ${N.rack(u.id)} ${len(d)} away from the column, or move the column`) })
    }
    // columns on upright frames: one item per rack
    const onRack = new Map(), frames = new Map()
    for (const h of res.uprightHits) {
      if (!onRack.has(h.rackId)) { onRack.set(h.rackId, new Set()); frames.set(h.rackId, new Map()) }
      onRack.get(h.rackId).add(h.columnIndex)
      const r = byId.get(h.rackId)
      if (r) for (const f of uprightFramesLocal(r, gridSize)) if (f.upright === h.upright && h.faces.includes(f.face)) frames.get(h.rackId).set(f.upright + ':' + f.face, localRectToWorld(r, f))
    }
    for (const [id, set] of onRack) {
      const r = byId.get(id)
      if (!r) continue
      const n = set.size, boxes = [...set].map(ci => cols[ci]).filter(Boolean), tag = N.rack(id)
      const names = boxes.map(c => N.column(c)), list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0] || 'a column'
      // the fix: the least slide along its run that clears the columns (Slide off column), or a bay taken out
      let slide = null
      try { const p = planSlideOff(objects, id, gridSize, []); if (p.ok) slide = `slide ${tag} ${len(Math.abs(p.dx || p.dy))} ${dirWord(p.dx, p.dy)}` } catch { /* no slide */ }
      const hitUp = res.uprightHits.find(h => h.rackId === id), nb = Array.isArray(r.beams) ? r.beams.length : 0
      const bay = n === 1 && hitUp && nb ? Math.max(1, Math.min(nb, hitUp.upright)) : null   // one column: that bay out
      const fixes = [...(anyWall([...set]) ? ['re-run Fill or Generate on this area (a wall column)'] : []), ...(slide ? [slide] : []), ...(bay ? [`remove bay ${bay}`] : [])]
      errors.push({ severity: 'error', kind: 'upright', ids: [id], box: boxes.length ? union(boxes) : boxOf(foot.get(id)),
        highlight: [...frames.get(id).values()].map(b => shade(b, HL.orange)), target: { id },
        marker: boxes.length ? { kind: 'chip', text: n > 2 ? `hits ${n} columns` : `hits column${n === 1 ? '' : 's'} ${list}`, at: ctr(boxes[0]) } : null,   // (the plan's chip: past two, the count)
        ...say(tag, `${tag} hits column${n === 1 ? '' : 's'} ${list}`, fixes.length ? fixes.join(', or ') : 'move it clear of the column') })
    }
    // pallet positions lost to columns (in the rack and in its pick zones): one item per
    // section (generated) or per building (placed by hand), with every row it touches
    const lostBy = new Map(), fps2 = objects.filter(o => /^fp_/.test(o.type || '')).length > 1   // (dealer-fixes-a 4) per building
    for (const c of [...res.rackConflicts, ...res.pickBlocks]) {
      const r = byId.get(c.rackId)
      if (!r || !c.positionsLost) continue
      const key = r.genSection != null ? 's' + r.genSection + (fps2 ? '|' + (r.parentId || '') : '') : 'b' + (r.parentId || '')
      if (!lostBy.has(key)) lostBy.set(key, { section: r.genSection, n: 0, ids: new Set(), spots: [], wall: false })
      const g = lostBy.get(key)
      if (anyWall(c.columnIndices || (c.columnIndex != null ? [c.columnIndex] : []))) g.wall = true
      g.n += c.positionsLost; g.ids.add(r.id)
      // exactly the positions the X marks are on (render/labelOps.js), not whole bays or rows
      for (const q of blockedPositionRects(c, r, gridSize)) g.spots.push(localRectToWorld(r, { x: q.x, y: q.y, w: q.width, h: q.height }))
    }
    for (const g of lostBy.values()) {
      const ids = [...g.ids], rows = ids.length
      const tags = tagOrder(ids.map(id => N.rack(id))), sec = g.section != null ? `Section ${sectionLabel(g.section)}` : null
      const where = (tags.length > 4 ? `${rows} rows` : tags.join(', ')) + (sec ? ` (${sec})` : '')
      warnings.push({ severity: 'warning', kind: 'columns-lost', ids, box: union(ids.map(id => foot.get(id))), positions: g.n,
        highlight: g.spots.map(b => xmark(b, HL.red)), target: { id: ids[0] },
        ...say(where, `Columns block ${g.n} pallet position${g.n === 1 ? '' : 's'} on ${where}`,
          (g.wall ? 're-run Fill or Generate on this area (a wall column), or ' : '') + 'slide the rows clear of the columns, or Mark as OK to accept the loss') })
    }
  }

  /* (rack-round2 1) a face of a rack that is not a beam rack (ENTRY, LOAD, PICK, the arm side, the pick side) with less
     than its aisle in front — generate/laneFaces.js, the red on the plan */
  const laneGaps = laneFaceGaps(objects, { gridSize, profile, walkwayIn })
  const shortN = new Map(); for (const g of laneGaps) shortN.set(g.rack.id, (shortN.get(g.rack.id) || 0) + 1)
  for (const g of laneGaps) {
    // (rack-round3 2) a drive-through with ONE end short keeps its positions (it still works, from its open end — last in,
    // first out): a warning that says so, never an error
    const asDriveIn = g.rack.type === 'rack_drive_through' && shortN.get(g.rack.id) === 1
    // (rack-round3) a shelving unit open on both sides, one short: still picked from the other — a warning
    const oneSide = g.rack.type === 'rack_shelving' && g.nSides === 2 && shortN.get(g.rack.id) === 1
    const need = g.rack.type === 'rack_shelving' ? (walkwayIn / 12) * gridSize : profile.aisleFt * gridSize
    const what = g.word ? g.word : g.rack.type === 'rack_cantilever' ? 'arm side' : 'pick side'
    const by = { wall: 'a wall', column: 'a column', rack: 'a rack', zone: 'a zone', door: "a door's clear space" }[g.kind] || 'something'
    // (bom-setups B2) the face's outward way (from the face line to the aisle box in front): the fix moves the rack back
    const fc = { x: (g.face.x1 + g.face.x2) / 2, y: (g.face.y1 + g.face.y2) / 2 }, bc = ctr(g.box)
    const out = g.isHoriz ? [0, bc.y >= fc.y ? 1 : -1] : [bc.x >= fc.x ? 1 : -1, 0], back = [-out[0], -out[1]]
    const tag = N.rack(g.rack.id), side = { '0,-1': 'top', '0,1': 'bottom', '-1,0': 'left', '1,0': 'right' }[out.join(',')]
    const mv = moveOf(g.rack.id, need - g.width, back)
    // a move fixes it only when no face of the rack is then short (the other end of a drive-through, a flow rack's LOAD)
    const clean = (objs) => !laneFaceGaps(objs, { gridSize, profile, walkwayIn }).some(q => q.rack.id === g.rack.id)
    const moved = (a) => objects.map(o => (a.ids.includes(o.id) ? { ...o, x: o.x + a.dx, y: o.y + a.dy } : o))
    const moveOk = !!mv.action && clean(moved(mv.action))
    // a drive-in's or a push-back's one face: flipped round, when its other side has the room
    const oneFace = g.rack.type === 'rack_drive_in' || g.rack.type === 'rack_pushback'
    const canFlip = oneFace && clean(objects.map(o => (o.id === g.rack.id ? { ...o, rotation: (((o.rotation || 0) + 180) % 360 + 360) % 360 } : o)))
    const flipWord = g.rack.type === 'rack_pushback' ? 'flip the LOAD · PICK face' : 'flip the entry'
    let fix, action = null, head
    if (shortN.get(g.rack.id) > 1 && g.rack.type !== 'rack_drive_through') fix = `give ${tag} ${len(upInch(need - g.width, gridSize))} more room in front`
    // (pb-round 4) a push-back: a Fix where one move does it (the button makes the move; the flip is said as the other way)
    else if (canFlip && moveOk && g.rack.type === 'rack_pushback') { fix = `${mv.text}, or ${flipWord}`; action = mv.action }
    else if (canFlip && moveOk) fix = `${flipWord}, or ${mv.text}`
    else if (canFlip) { fix = flipWord; action = { type: 'flip', id: g.rack.id } }
    else if (moveOk) { fix = mv.text; action = mv.action }
    else fix = oneFace ? `${flipWord}, or ${mv.text}` : `${mv.text} (it needs the room clear first)`
    if (asDriveIn) { head = `${tag} works as drive-in only: its ${side} ENTRY has ${short(g.width)} clear`; fix = moveOk ? `${mv.text} to use both ends` : `make ${len(upInch(need - g.width, gridSize))} of room at its ${side} end to use both ends`; action = moveOk ? mv.action : null }
    else head = `${tag} ${what} faces ${by}: ${short(g.width)} clear, needs ${len(need)}${oneSide ? '; it is picked from the other side only' : ''}`
    const gap = { x: g.box.x, y: g.box.y, w: Math.max(g.box.w, 1), h: Math.max(g.box.h, 1) }
    const item = { severity: g.level === 1 ? 'error' : 'warning', kind: 'aisle-face', ids: [g.rack.id], box: union([gap, foot.get(g.rack.id)]),
      highlight: [shade(gap, HL.red)], target: { id: g.rack.id }, fixAction: action, ...say(tag, head, fix) }
    if (asDriveIn || oneSide) item.severity = 'warning'
    ;(g.level === 1 && !asDriveIn && !oneSide ? errors : warnings).push(item)
  }

  // ── each rack: overlap, inside a zone, wall, reach, bays, angle ──
  const floors = layoutFloors(objects)
  const hasBuilding = objects.some(o => FP.has(o.type))
  const zones = objects.filter(o => typeof o.type === 'string' && o.type.startsWith('zone_') && o.width > 0 && o.height > 0)
  const doorClear = doorClearRects(objects, gridSize)
  const pairs = new Set()
  for (const r of racks) {
    const f = foot.get(r.id)
    const iss = rackIssues(r, objects, gridSize)
    for (const oid of iss.overlaps) {
      const k = [r.id, oid].sort().join('|')
      if (pairs.has(k)) continue
      pairs.add(k)
      const o = byId.get(oid), g = foot.get(oid)
      const by = Math.min(Math.min(f.x + f.w, g.x + g.w) - Math.max(f.x, g.x), Math.min(f.y + f.h, g.y + g.h) - Math.max(f.y, g.y))
      const x0 = Math.max(f.x, g.x), y0 = Math.max(f.y, g.y), area = { x: x0, y: y0, w: Math.min(f.x + f.w, g.x + g.w) - x0, h: Math.min(f.y + f.h, g.y + g.h) - y0 }
      // two racks of the same row (a pair and its carried-on single, two pieces of one row) read apart by kind,
      // never "row 12 overlaps row 12"
      const kind = (q) => (q.type === 'rack_double_row' ? 'pair' : q.type === 'rack_row' ? 'single' : (TYPE_NAMES[q.type] || 'rack').toLowerCase())
      // (bom-setups B2) the other moved off it, along the smaller overlap, away from it
      const fc = ctr(f), gc = ctr(g), byX = area.w <= area.h
      const mv = moveOf(oid, byX ? area.w : area.h, byX ? [Math.sign(gc.x - fc.x) || 1, 0] : [0, Math.sign(gc.y - fc.y) || 1])
      const tr = N.rack(r.id), to = N.rack(oid), same = tr === to
      const head = !same ? `${tr} overlaps ${to} by ${len(by)}` : kind(r) === kind(o) ? `${tr}: two ${kind(r)}s overlap by ${len(by)}` : `${tr}: the ${kind(r)} overlaps the ${kind(o)} by ${len(by)}`
      const fix = same ? `move one of them ${len(mv.d)} ${mv.text.split(' ').pop()}, or delete one` : mv.action ? mv.text : `${mv.text} (it needs the room clear first)`
      errors.push({ severity: 'error', kind: 'overlap', ids: [r.id, oid], box: union([f, g]), highlight: [shade(area, HL.red)], target: { id: same ? r.id : oid },
        fixAction: same ? null : mv.action, marker: { kind: 'chip', text: same ? `overlap ${len(by)}` : `overlaps ${to} by ${len(by)}`, at: ctr(area) }, ...say(tr, head, fix) })
    }
    // a rack inside a zone: nothing may stand in an office, a washroom, a staging area or a custom area
    for (const z of zones) {
      const ov = { x: Math.max(f.x, z.x), y: Math.max(f.y, z.y), w: Math.min(f.x + f.w, z.x + z.width) - Math.max(f.x, z.x), h: Math.min(f.y + f.h, z.y + z.height) - Math.max(f.y, z.y) }
      if (ov.w > 0.01 && ov.h > 0.01) {
        const zc = ctr({ x: z.x, y: z.y, w: z.width, h: z.height }), fc = ctr(f), byX = ov.w <= ov.h, tag = N.rack(r.id), zn = z.label || zoneName(z) || 'zone'
        const mv = moveOf(r.id, byX ? ov.w : ov.h, byX ? [Math.sign(fc.x - zc.x) || 1, 0] : [0, Math.sign(fc.y - zc.y) || 1], [z.id])
        const ok = mv.action && moveFits(objects, mv.action.ids, mv.action.dx, mv.action.dy, gridSize)
        errors.push({ severity: 'error', kind: 'zone', ids: [r.id, z.id], box: union([f, { x: z.x, y: z.y, w: z.width, h: z.height }]), highlight: [shade(ov, HL.red)], target: { id: r.id },
          fixAction: ok ? mv.action : null, marker: { kind: 'chip', text: `inside the ${zn} by ${len(Math.min(ov.w, ov.h))}`, at: ctr(ov) },
          ...say(tag, `${tag} is inside the ${zn} by ${len(Math.min(ov.w, ov.h))}`, ok ? mv.text : `${mv.text}, or move the ${zn}`) })
      }
    }
    /* (fill-doors round) a rack inside a door's clear space (utils/doorClear.js) — Fill keeps them open; a layout made
       before (or a rack moved there) is flagged, its racks kept */
    const doorHit = new Set()
    for (const c of doorClear) {
      if (doorHit.has(c.doorId)) continue
      const ov = { x: Math.max(f.x, c.x), y: Math.max(f.y, c.y), w: Math.min(f.x + f.w, c.x + c.w) - Math.max(f.x, c.x), h: Math.min(f.y + f.h, c.y + c.h) - Math.max(f.y, c.y) }
      if (!(ov.w > 0.01 && ov.h > 0.01)) continue
      doorHit.add(c.doorId)
      const d = byId.get(c.doorId), tag = N.rack(r.id), dn = `${(DOOR_NAMES[d?.type] || 'door').toLowerCase()}${N.door(c.doorId) ? ' ' + N.door(c.doorId) : ''}`
      // (bom-setups B2) the clear space runs from the door into the floor: the side of it the door is on, its depth (the
      // needed clear), and the clear the rack leaves — the rack moved back by the rest
      const m = doorClearSide(c, d, f), mv = moveOf(r.id, m.need - m.clear, m.dir, [c.doorId])
      errors.push({ severity: 'error', kind: 'door', ids: [r.id, c.doorId], box: union([f, c]), highlight: [outline(c, HL.red), shade(ov, HL.red)], target: { id: r.id },
        fixAction: mv.action, marker: { kind: 'dim', from: m.from, dir: m.dir, clear: m.clear, need: m.need, text: `${short(m.clear)} · needs ${len(m.need)}` },
        ...say(tag, `${tag} is in the ${dn}'s clear space: ${short(m.clear)} clear, needs ${len(m.need)}`, mv.action ? mv.text : `${mv.text} (it needs the room clear first)`) })
    }
    const fp = r.parentId ? byId.get(r.parentId) : null
    const tag = N.rack(r.id)
    if (iss.wallOutIn > 0) {
      // (bom-setups B2) back inside: the way that puts it on the floor
      const d = upInch((iss.wallOutIn / 12) * gridSize, gridSize), ids = rowIds(objects, r.id, gridSize)
      const fit = firstFit(objects, ids, [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([ux, uy]) => ({ dx: ux * d, dy: uy * d })), gridSize)
      errors.push({ severity: 'error', kind: 'outside', ids: [r.id], box: boxOf(f), highlight: [outline(f, HL.red)], target: { id: r.id },
        fixAction: fit ? { type: 'move', ids, ...fit } : null,
        ...say(tag, `${tag} is past the wall by ${len((iss.wallOutIn / 12) * gridSize)}`, fit ? `move ${tag} ${len(d)} ${dirWord(fit.dx, fit.dy)}` : 'move it back inside the walls') })
    } else if (hasBuilding && !(fp && FP.has(fp.type))) errors.push({ severity: 'error', kind: 'outside', ids: [r.id], box: boxOf(f), highlight: [outline(f, HL.red)], target: { id: r.id }, ...say(tag, `${tag} is outside the building`, 'move it inside a building') })
    if (!rackReachable(r, racks, { gridSize, floors, depthPx: travelPx })) {
      errors.push({ severity: 'error', kind: 'unreachable', ids: [r.id], box: boxOf(f), highlight: [outline(f, HL.red)], target: { id: r.id }, ...say(tag, `${tag} has no aisle on any pick side: nobody can reach it`, 'open an aisle beside it, or move it next to one') })
    }
    if (Array.isArray(r.beams) && (r.type === 'rack_row' || r.type === 'rack_double_row')) {
      const bad = oversizedBayIndices(r.beams, r.palletWIn || 40)
      if (bad.length) warnings.push({ severity: 'warning', kind: 'oversized', ids: [r.id], box: boxOf(f),
        highlight: bad.map(i => bayRect(r, i, gridSize)).filter(Boolean).map(b => shade(b, HL.amber)), target: { id: r.id },
        ...say(tag, `${tag} bay${bad.length > 1 ? 's' : ''} ${bad.map(i => `${i + 1} (${r.beams[i]}")`).join(', ')} ${bad.length > 1 ? 'are' : 'is'} too short for a ${r.palletWIn || 40}" pallet: ${bad.length > 1 ? 'they hold' : 'it holds'} nothing`,
          `widen ${bad.length > 1 ? 'them' : 'it'} to ${r.palletWIn || 40}" or more, or remove ${bad.length > 1 ? 'them' : 'it'}`) })
    }
    // (r2-double-deep) a double-deep rack is picked by a deep-reach truck: any other truck reaches its first pallet only
    if (isDeep(r) && !reachesDeep(profile.key)) {
      warnings.push({ severity: 'warning', kind: 'deep-reach', ids: [r.id], box: boxOf(f), highlight: [outline(f, HL.amber)], target: { id: r.id }, ...say(tag, `${tag} is ${deepOf(r)} deep: it needs a deep-reach truck (its equipment is ${profile.label || profile.key})`, "set its section's equipment to a deep-reach truck") })
    }
    if (((r.rotation || 0) % 90) !== 0 && cols.length) {
      warnings.push({ severity: 'warning', kind: 'angled', ids: [r.id], box: boxOf(f), highlight: [outline(f, HL.amber)], target: { id: r.id }, ...say(tag, `${tag} is angled ${Math.round(r.rotation)}°: its column losses were not checked`, 'square it to the building, or check the columns by eye') })
    }
  }
  // ── zones and columns past the walls (a building shrunk from its handles leaves them: flagged, never deleted) ──
  if (hasBuilding) {
    // past the building's OUTER edge: a zone against a wall or a column in the wall line is inside
    const inner = objects.filter(o => FP.has(o.type)).map(fp => buildingOutline(fp))
    const inside = (b) => inner.some(p => boxOnFloor(p, { x: b.x + 0.5, y: b.y + 0.5, w: Math.max(0, b.w - 1), h: Math.max(0, b.h - 1) }))
    for (const z of zones) {
      const b = { x: z.x, y: z.y, w: z.width, h: z.height }
      if (!inside(b)) warnings.push({ severity: 'warning', kind: 'outside-item', ids: [z.id], box: b, highlight: [outline(b, HL.amber)], text: `${z.label || zoneName(z) || 'A zone'}: past the building's walls` })
    }
    const out = cols.filter(c => !inside({ x: c.x, y: c.y, w: c.w, h: c.h }))
    if (out.length) {
      const grid = objects.find(o => o.type === 'column_grid')
      warnings.push({ severity: 'warning', kind: 'outside-item', ids: grid ? [grid.id] : [], box: union(out.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h }))),
        highlight: out.map(c => outline({ x: c.x, y: c.y, w: c.w, h: c.h }, HL.amber)), text: `${out.length} column${out.length === 1 ? '' : 's'} past the building's walls` })
    }
  }
  // ── (small-bugs) a section's edge across another's: two sections overlap (a custom shape drawn with the pen, or a
  //    polyline's point dragged, can cross a neighbour's edge) — never unnoticed: a warning, both sections lit ──
  {
    const secs = objects.filter(isSection).map(s => ({ s, P: polygonOf(s) })).filter(x => x.P && x.P.length >= 3)
    for (let i = 0; i < secs.length; i++) for (let j = i + 1; j < secs.length; j++) {
      const a = secs[i], b = secs[j]
      if (!sectionsOverlap(a.P, b.P)) continue
      const bx = (P) => { const xs = P.map(p => p[0]), ys = P.map(p => p[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) } }
      const nm = (s) => s.label || s.name || 'A section'
      warnings.push({ severity: 'warning', kind: 'section-overlap', ids: [a.s.id, b.s.id], box: union([bx(a.P), bx(b.P)]),
        highlight: [outline(bx(a.P), HL.amber), outline(bx(b.P), HL.amber)], text: `${nm(a.s)} and ${nm(b.s)}: their edges cross — the sections overlap` })
    }
  }
  // ── a way in: racks only a dead-end pocket reaches (an aisle closed at both ends) ──
  const zonesIn = objects.some(o => typeof o.type === 'string' && o.type.startsWith('zone_'))
  for (const fp of objects.filter(o => FP.has(o.type))) {
    if (!racks.some(r => r.parentId === fp.id)) continue
    const { pockets } = cutOffRacks(objects, fp, { gridSize, travelFt: profile.travelFt ?? 8, aisleFt: profile.aisleFt })
    /* a pocket only a zone closes (none without the zones) is the zone's doing: a WARNING — a zone never removes
       racks for it (utils/zoneCut.js); one that is closed without any zone stays an error */
    const noZones = zonesIn ? cutOffRacks(objects.filter(o => !(typeof o.type === 'string' && o.type.startsWith('zone_'))), fp, { gridSize, travelFt: profile.travelFt ?? 8, aisleFt: profile.aisleFt }).cutOff : []
    const closedAnyway = new Set(noZones.map(c => c.id))
    // pockets that share a rack (one on each side of it) are one place: one item, every pocket lit
    const groups = []
    for (const [, pk] of pockets) {
      const into = groups.filter(g => pk.ids.some(id => g.ids.has(id)))
      const g = { ids: new Set(pk.ids), boxes: [pk.box] }
      for (const o of into) { o.ids.forEach(id => g.ids.add(id)); g.boxes.push(...o.boxes); groups.splice(groups.indexOf(o), 1) }
      groups.push(g)
    }
    /* (fill-doors round) a door splits a "no way in": the rows in front of it end at its clear space, so their aisles have a
       way in there and the closed aisles either side read as two places — they stay ONE item, as before the door: two
       groups with a door's clear space in the gap between them (across their shared span) are one */
    const between = (A, B, c) => {
      const ovY = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y), ovX = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x)
      const [L, R] = A.x <= B.x ? [A, B] : [B, A], [T, U] = A.y <= B.y ? [A, B] : [B, A]
      if (ovY > 0 && R.x >= L.x + L.w - 1) return c.x < R.x && c.x + c.w > L.x + L.w && c.y < Math.min(A.y + A.h, B.y + B.h) + c.h && c.y + c.h > Math.max(A.y, B.y) - c.h
      if (ovX > 0 && U.y >= T.y + T.h - 1) return c.y < U.y && c.y + c.h > T.y + T.h && c.x < Math.min(A.x + A.w, B.x + B.w) + c.w && c.x + c.w > Math.max(A.x, B.x) - c.w
      return false
    }
    for (let merged = true; merged && doorClear.length;) {
      merged = false
      for (let i = 0; i < groups.length && !merged; i++) for (let j = i + 1; j < groups.length && !merged; j++) {
        const A = union(groups[i].boxes), B = union(groups[j].boxes)
        if (!doorClear.some(c => between(A, B, c))) continue
        groups[j].ids.forEach(id => groups[i].ids.add(id)); groups[i].boxes.push(...groups[j].boxes); groups.splice(j, 1); merged = true
      }
    }
    for (const g of groups) {
      if (zonesIn && [...g.ids].every(id => !closedAnyway.has(id))) {
        warnings.push({ severity: 'warning', kind: 'zone-no-way-in', ids: [...g.ids], box: union(g.boxes),
          highlight: g.boxes.map(b => shade(b, HL.amber, 'No way in')), text: 'No way in: a zone closes this aisle at both ends' })
        continue
      }
      // (xaisle-tool: named by the rack lines either side — "Aisles between R3–R8 have no way in. Add a cross aisle."; a click on
      // the item lights those aisles)
      const nos = [...new Set(rackLinesNow(objects, gridSize).filter(l => l.ids.some(id => g.ids.has(id))).map(l => l.no))].sort((p, q) => p - q)
      // (fill-doors round) the aisles inside it, run by run — "R1–R5 and R12–R25" when a door split it; one run as before
      const runs = []
      for (const k of nos) { const last = runs[runs.length - 1]; if (last && k === last[1] + 1) last[1] = k; else runs.push([k, k]) }
      const words = runs.map(([a, b]) => (a === b ? `R${a}` : `R${a}–R${b}`))
      const span = !nos.length ? null : runs.length === 1 ? (nos.length > 1 ? `R${nos[0]}–R${nos[nos.length - 1]}` : `R${nos[0]}`) : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]
      errors.push({ severity: 'error', kind: 'no-way-in', ids: [...g.ids], box: union(g.boxes),
        highlight: g.boxes.map(b => shade(b, HL.red, 'No way in')), target: { id: [...g.ids][0] },
        ...say(span || 'here', span ? `Aisles ${nos.length > 1 ? 'between' : 'beside'} ${span} have no way in` : 'Aisles here have no way in', 'add a cross aisle with the Cross aisle tool') })
    }
  }
  /* every pick face with less than the pick width of clear floor in front — a zone, the wall or a rack across, 0' and
     touching included: ONE warning per blocked face, lit on exactly the positions its X marks are on. THE one
     reachability check (generate/narrowAisles.js narrowAisleBlocks): the X marks and usable read the same blocks. A
     rack-to-rack aisle under the drive width is its ERROR above instead (aisle-drive). A zone never removes a bay for
     it (utils/zoneCut.js). */
  {
    const faces = new Map()
    for (const b of narrowAisleBlocks(objects, { profile, gridSize, elevations, already: res ? blockedKeys(res) : new Set() })) {
      const c = b.cause || { kind: 'wall' }
      if (c.kind === 'rack' && b.level === 1) continue
      // a zone or the wall: one item per face; a rack-to-rack aisle: one item for the aisle (both its faces)
      const k = c.kind === 'rack' ? 'a:' + [b.rackId, c.otherId].sort().join('|') : b.rackId + ':' + b.faces[0] + ':' + (c.kind === 'zone' ? 'z' + c.zone.id : 'w')
      if (!faces.has(k)) faces.set(k, { rackId: b.rackId, cause: c, width: b.width, n: 0, spots: [] })
      const g = faces.get(k), r = byId.get(b.rackId)
      g.width = Math.min(g.width, b.width); g.n += b.positionsLost
      if (r) for (const q of blockedPositionRects(b, r, gridSize)) g.spots.push(localRectToWorld(r, { x: q.x, y: q.y, w: q.width, h: q.height }))
    }
    for (const g of faces.values()) {
      const r = byId.get(g.rackId)
      if (!r) continue
      const c = g.cause, other = c.kind === 'rack' ? byId.get(c.otherId) : null
      const lost = `${g.n} pallet position${g.n === 1 ? '' : 's'} lost`
      const box = union([...g.spots, boxOf(foot.get(r.id)), ...(other ? [boxOf(foot.get(other.id))] : [])])
      // (bom-setups B2) what, where, the fix — a rack-to-rack aisle: one moved apart; a wall or a zone: the rack moved back
      let where, head, fix, action = null
      if (c.kind === 'rack') {
        where = other ? aisleName(r, other, box) : N.rack(r.id)
        const mv = other ? apart(r, other, g.width, aislePx) : { fix: null, action: null }
        head = `${where} aisle is too narrow to pick: ${short(g.width)}, needs ${len(aislePx)} (${lost})`; fix = mv.fix; action = mv.action
      } else {
        where = N.rack(r.id)
        const fr = foot.get(r.id), rot = fr.rotated, dNeed = aislePx - g.width
        // the way back: away from the zone's middle — from the wall: the way that keeps it on the floor
        let u
        if (c.kind === 'zone') { const zc = ctr({ x: c.zone.x, y: c.zone.y, w: c.zone.width, h: c.zone.height }), fc = ctr(fr); u = rot ? [Math.sign(fc.x - zc.x) || 1, 0] : [0, Math.sign(fc.y - zc.y) || 1] }
        else {
          const fpo = byId.get(r.parentId); let bb = null
          try { const P = fpo ? innerOutline(fpo, gridSize) : null; if (P && P.length) { const xs = P.map(p => p.x ?? p[0]), ys = P.map(p => p.y ?? p[1]); bb = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } } } catch { /* none */ }
          const lo = bb ? (rot ? fr.x - bb.x0 : fr.y - bb.y0) : Infinity, hi = bb ? (rot ? bb.x1 - (fr.x + fr.w) : bb.y1 - (fr.y + fr.h)) : Infinity
          const s = Math.abs(lo - g.width) <= Math.abs(hi - g.width) ? 1 : -1   // the wall the face looks at: move the other way
          u = rot ? [s, 0] : [0, s]
        }
        const mv = moveOf(r.id, dNeed, u, c.kind === 'zone' ? [c.zone.id] : [])
        const by = c.kind === 'zone' ? `the ${zoneName(c.zone)}` : 'the wall'
        head = `${where} faces ${by}: ${short(g.width)} clear, needs ${len(aislePx)} (${lost})`
        if (c.kind === 'zone') fix = `${mv.text}, or move ${by}`
        else { fix = mv.action ? mv.text : `${mv.text} (it needs the room clear first)`; action = mv.action }
      }
      warnings.push({ severity: 'warning', kind: c.kind === 'zone' ? 'zone-face' : c.kind === 'wall' ? 'wall-face' : 'aisle-pick',
        ids: [r.id, ...(c.kind === 'zone' ? [c.zone.id] : other ? [other.id] : [])], positions: g.n, box,
        highlight: g.spots.map(b => xmark(b, HL.amber)), target: { id: action?.ids?.[0] || r.id }, fixAction: action, ...say(where, head, fix) })
    }
  }
  /* ── a zone with no way in — no access from any aisle: no clear floor beside it joins the main floor (staging: the
     travel width; an office, washroom or custom zone: the Rules' walkway; a zone with doors: at its doors — zones-fix) — an ERROR, whatever placed it (STUDIO.md
     §7a Zone) ── */
  for (const { zone } of closedZones(objects, { gridSize, travelFt: profile.travelFt ?? 8, walkwayIn })) {
    const b = { x: zone.x, y: zone.y, w: zone.width, h: zone.height }
    errors.push({ severity: 'error', kind: 'zone-closed', ids: [zone.id], box: b, highlight: [shade(b, HL.red, 'No way in')], text: `${zoneName(zone)}: no way in` })
  }
  /* elevation types (utils/elevations.js): the top of the upright above the building's clear height; a pallet and
     its clearance that don't fit between two beams — one error per type, every rack carrying it lit */
  for (const e of elevationIssues(objects, elevations)) {
    const boxes = e.ids.map(id => foot.get(id)).filter(Boolean).map(boxOf)
    if (!boxes.length) continue
    // a pallet deeper than its frames: a warning (it says so; the racks are left as they are)
    if (e.severity === 'warning') warnings.push({ severity: 'warning', kind: e.kind, ids: e.ids, box: union(boxes), highlight: boxes.map(b => outline(b, HL.amber)), text: e.text })
    else errors.push({ severity: 'error', kind: e.kind, ids: e.ids, box: union(boxes), highlight: boxes.map(b => shade(b, HL.red)), text: e.text })
  }
  /* (pb-round 4) a PUSH-BACK's top pallet (its top beam + its pallet height) above the clear height, or within the sprinkler
     clearance under the sprinkler heads — the project's settings (none set: no check; Check's reminders say so). A warning
     with the numbers and the fix: the level spacing that fits, or the levels to remove. */
  /* (pb-round2 4; pb-round3 4) a PUSH-BACK's pallet that doesn't fit its opening at some frame line — the gap less the beam
     under the pallet height + the 4 in lift clearance (the install heights: the front, each joint, the rear) — a warning
     per level with the numbers: the gap it needs, or the pallet height that fits */
  for (const r of racks.filter(q => q.type === 'rack_pushback')) {
    const s = laneSpec(r, gridSize), V = Math.max(1, getRackCapacity(r, undefined, levelsResolver(elevations))?.levels ?? s.levels)
    const inch = (v) => len((v / 12) * gridSize), tag = N.rack(r.id), b = boxOf(foot.get(r.id))
    // (pb-round4 1) per level pair, in plain inches: "P1 level 1 to 2: 56 in clear (60 in gap minus 4 in beam), needs 58 in
    // (54 in pallet + 4 in lift)" — Fix: "raise level 2 to 70 in" (the button: that level and the ones above, keeping their
    // gaps, to the next hole that fits; one undo)
    const pin = (v) => (unitsNow().metric ? inch(v) : `${Math.round(v * 1000) / 1000} in`)
    for (const f of pbFitIssues(s, V)) {
      const patch = pbEditPatch(r, { kind: 'level', k: f.k + 1 }, f.raiseTo, gridSize)
      warnings.push({ severity: 'warning', kind: 'pb-fit', ids: [r.id], box: b, highlight: [outline(b, HL.amber)], target: { id: r.id },
        ...say(tag, `${tag} level ${f.k + 1} to ${f.k + 2}: ${pin(f.open)} clear (${pin(f.gap)} gap minus ${pin(s.beamHIn)} beam), needs ${pin(f.need)} (${pin(s.palletHIn)} pallet + ${pin(PB_LIFT_IN)} lift)`,
          `raise level ${f.k + 2} to ${pin(f.raiseTo)}`, { fixAction: patch ? { type: 'patch', id: r.id, patch: laneChange(r, patch, gridSize) } : null }) })
    }
    // (pb-round4 2) its depth chain: a spacer over the max; a chain SHORTER than its pallets (a longer one is said on the card)
    for (const c of chainIssues(s.chain, { targetIn: s.targetIn, deep: s.deep, maxSpacerIn: s.maxSpacerIn, fmt: pin }).filter(c => c.code === 'spacer-max' || c.short)) {
      warnings.push({ severity: 'warning', kind: 'pb-chain', ids: [r.id], box: b, highlight: [outline(b, HL.amber)], target: { id: r.id }, ...say(tag, `${tag} ${c.text.replace(/\.$/, '')}`, c.fix) })
    }
  }
  { const ceil0 = ceilingOf(elevations, null)
    if (ceil0) {
      const sprClr = sprinklerClearance(elevations), levelsAt = levelsResolver(elevations)
      for (const r of racks.filter(q => q.type === 'rack_pushback')) {
        // (round2 9b) the clear height: the rack's building's own where it has one, else the project's (none set: not checked)
        const own = buildingClearIn(rackBuilding(objects, r))
        if (own == null && ceil0.assumed) continue
        const ceil = { clearHeightIn: own ?? ceil0.clearHeightIn, sprinklerIn: ceil0.assumed ? null : ceil0.sprinklerIn }
        const s = laneSpec(r, gridSize), V = Math.max(1, getRackCapacity(r, undefined, levelsAt)?.levels ?? s.levels), top = pbTopPallet(s, V)
        const overClear = ceil.clearHeightIn > 0 && top > ceil.clearHeightIn + 1e-6
        const overSpr = !overClear && ceil.sprinklerIn > 0 && top > ceil.sprinklerIn - sprClr + 1e-6
        if (!overClear && !overSpr) continue
        const maxTop = Math.min(ceil.clearHeightIn > 0 ? ceil.clearHeightIn : Infinity, ceil.sprinklerIn > 0 ? ceil.sprinklerIn - sprClr : Infinity)
        const inch = (v) => len((v / 12) * gridSize), tag = N.rack(r.id)
        // (pb-round3) the top level's rise to the rear (its highest beam) taken off the room the gaps have; gaps of their own: the average
        const ins = pbInstall(s, V), topRow = ins.rows[ins.rows.length - 1].cells, riseTop = Math.max(...topRow.map(c => c.value)) - topRow[0].value
        const avg = V > 1 ? (s.gapsIn || []).slice(0, V - 1).reduce((a, g) => a + g, 0) / (V - 1) : s.spacingIn
        const sp = V > 1 ? Math.floor((maxTop - riseTop - s.firstIn - s.palletHIn) / (V - 1)) : 0
        const fitV = Math.max(0, Math.floor((maxTop - riseTop - s.firstIn - s.palletHIn) / (avg || s.spacingIn)) + 1), drop = V - fitV
        const fix = V > 1 && sp >= s.palletHIn + 2
          ? `lower the gaps to ${inch(sp)} or less, or remove ${drop > 1 ? drop + ' levels' : 'a level'}`
          : `remove ${drop > 1 ? drop + ' levels' : 'a level'}`
        const head = overClear
          ? `${tag} top pallet is at ${inch(top)}, above the clear height ${inch(ceil.clearHeightIn)}`
          : `${tag} top pallet is at ${inch(top)}, within ${inch(sprClr)} of the sprinklers at ${inch(ceil.sprinklerIn)} (max ${inch(maxTop)})`
        const b = boxOf(foot.get(r.id))
        warnings.push({ severity: 'warning', kind: 'pb-height', ids: [r.id], box: b, highlight: [outline(b, HL.amber)], target: { id: r.id }, ...say(tag, head, fix) })
      }
    }
  }
  // ── racks in two sections facing each other across a section edge, closer than the aisle width — a WARNING (STUDIO.md
  //    §7a Sections: each section is filled on its own, so the aisle between them is the user's to keep) ──
  { const m = membership(objects), secOf = new Map()
    for (const [sid, ids] of m.bySection) for (const id of ids) secOf.set(id, sid)
    if (secOf.size) for (const g of rowAisleGaps(racks.filter(r => ((r.rotation || 0) % 90) === 0))) {
      const a = secOf.get(g.top.id), b = secOf.get(g.bot.id)
      if (!a || !b || a === b || !(g.gapLen < aislePx - 1e-6)) continue
      const na = byId.get(a)?.label || 'Section', nb = byId.get(b)?.label || 'Section', where = aisleName(g.top, g.bot, g.box), mv = apart(g.top, g.bot, g.gapLen, aislePx)
      warnings.push({ severity: 'warning', kind: 'section-aisle', ids: [g.top.id, g.bot.id], box: g.box,
        highlight: [shade(g.box, HL.amber, `${short(g.gapLen)} · needs ${len(aislePx)}`)], target: { id: mv.action?.ids?.[0] || g.bot.id }, fixAction: mv.action,
        ...say(where, `${where} aisle across the edge of ${na} and ${nb} is too narrow: ${short(g.gapLen)}, needs ${len(aislePx)}`, mv.fix) })
    } }

  /* ── a Fill's row longer than its Max run with no cross-aisle in it — a WARNING (xaisle-tool: a Fill never cuts its rows;
     a cross-aisle is cut by hand with the Cross aisle tool). A row is a rack line (utils/rackLines.js: racks end to end, a
     cross-aisle starts a new one) holding a Fill's racks; Max run is that Fill's (its area's settings). A pair's two sides
     are one item, named as the plan names it ("R3–R4"). ── */
  { const lines = rackLinesNow(objects, gridSize), seen = new Set()
    // (each piece of a line on its own: a line cut by cross-aisles keeps one number — fixes-x)
    for (const L0 of lines) for (const pc of (L0.pieces || [{ r0: L0.r0, r1: L0.r1, ids: L0.ids }])) {
      const l = { ...L0, r0: pc.r0, r1: pc.r1, ids: pc.ids }
      const area = l.ids.map(id => byId.get(id)).find(o => o?.areaId)?.areaId
      const a = area ? byId.get(area) : null
      if (!a || a.settings?.autoCross || seen.has(l.ids.join(','))) continue                 // a Fill's rows only (not Generate's area)
      const maxRunFt = ruleIn('maxRun', (Number(a.settings?.maxRunFt) || DEFAULT_FILL_SETTINGS.maxRunFt) * 12, elevations || undefined) / 12   // (rules) a Max rack run typed
      const ft = (l.r1 - l.r0) / gridSize
      if (!(ft > maxRunFt + 1e-6)) continue
      seen.add(l.ids.join(','))
      const nos = lines.filter(m => m.ids.join(',') === L0.ids.join(',')).map(m => m.no).sort((p, q) => p - q)
      const name = nos.length > 1 ? `R${nos[0]}–R${nos[nos.length - 1]}` : `R${nos[0]}`
      const b = l.vert ? { x: Math.min(...l.ids.map(id => foot.get(id)?.x ?? Infinity)), y: l.r0, w: 0, h: l.r1 - l.r0 } : { x: l.r0, y: Math.min(...l.ids.map(id => foot.get(id)?.y ?? Infinity)), w: l.r1 - l.r0, h: 0 }
      const box = union(l.ids.map(id => foot.get(id)).filter(Boolean).map(boxOf).concat([b]))
      warnings.push({ severity: 'warning', kind: 'max-run', ids: [...l.ids], box, highlight: [outline(box, HL.amber)], target: { id: l.ids[0] },
        ...say(name, `${name} runs ${Math.round(ft)} ft without a cross aisle, max ${+maxRunFt.toFixed(1)} ft`, 'cut a cross aisle with the Cross aisle tool') })
    } }

  // (r9-mezzanine) a mezzanine's stairs need a 3 ft clear landing at the foot; a pallet gate a face aisle like a rack face
  // (bom-setups B2) "Pallet gate on M1 is too close to the wall: 7' 10" clear, needs 10' 6" — Fix: drag the gate to another
  // edge, or move M1 2' 8" away" — two ways: the text only
  for (const m of mezzWarnings(objects, gridSize, profile)) {
    const o = objects.find(q => q.id === m.id), b = m.box || (o ? { x: o.x, y: o.y, w: o.width, h: o.height } : null)
    const tag = N.rack(m.id), gate = m.kind === 'gate', what = gate ? 'Pallet gate' : 'Stair', nth = m.n > 1 ? ` ${m.i + 1}` : ''
    const by = m.by === 'wall' ? 'the wall' : m.by === 'column' ? `column ${m.byCol ? N.column(m.byCol) : ''}`.trim() : m.by === 'rack' && m.byId ? N.rack(m.byId)
      : m.by === 'zone' && m.byId ? `the ${zoneName(byId.get(m.byId)) || 'zone'}` : m.by === 'door' ? "a door's clear space" : m.by === 'stair' ? 'its stair' : `a ${m.by}`
    const rest = upInch(m.need - m.clear, gridSize), away = dirWord(-m.dir[0], -m.dir[1])
    const fix = gate ? `drag the gate to another edge, or move ${tag} ${len(rest)} ${away}`
      : `drag the stair to another edge, or move ${m.by === 'wall' ? tag + ' ' + len(rest) + ' ' + away : by + ' ' + len(rest) + ' away'}`
    const end = { x: m.from.x + m.dir[0] * m.clear, y: m.from.y + m.dir[1] * m.clear }
    const gap = { x: Math.min(m.from.x, end.x) - 0.5, y: Math.min(m.from.y, end.y) - 0.5, w: Math.abs(end.x - m.from.x) + 1, h: Math.abs(end.y - m.from.y) + 1 }
    warnings.push({ severity: 'warning', kind: gate ? 'mezz-gate' : 'mezz-landing', ids: [m.id], box: b ? union([b, gap]) : gap,
      highlight: [shade(gap, HL.red)], target: { id: m.id, part: { kind: gate ? 'gate' : 'stair', i: m.i } },
      marker: { kind: 'dim', from: m.from, dir: m.dir, clear: m.clear, need: m.need, text: `${short(m.clear)} · needs ${len(m.need)}` },
      ...say(`${what}${nth} on ${tag}`, `${what}${nth} on ${tag} is too close to ${by}: ${short(m.clear)} clear, needs ${len(m.need)}`, fix) })
  }

  const reminders = projectReminders(elevations, objects)
  return { errors: errors.sort(byKind), warnings: warnings.sort(byKind), ...(reminders.length ? { reminders } : {}) }
}

const KIND_ORDER = ['aisle-drive', 'aisle-face', 'cross-aisle', 'no-way-in', 'overlap', 'section-overlap', 'door', 'outside', 'outside-item', 'elev-height', 'elev-load-clear', 'elev-sprinkler', 'pb-height', 'pb-fit', 'pb-chain', 'elev-fit', 'upright', 'unreachable', 'aisle-pick', 'zone-no-way-in', 'zone-face', 'zone-closed', 'wall-face', 'columns-lost', 'oversized', 'elev-frame-depth', 'angled', 'section-aisle', 'max-run', 'mezz-landing', 'mezz-gate', 'column-clear', 'wall-clear', 'custom']
function byKind(a, b) { return KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) }

/** (small-bugs) Do polygons A and B overlap — an edge of one crossing an edge of the other, or a point of one strictly
 *  inside the other? Touching along an edge (two sections side by side) is not an overlap. */
export function sectionsOverlap(A, B, eps = 1e-6) {
  const cross = (p, q, r, s) => {
    const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    const d1 = d(p, q, r), d2 = d(p, q, s), d3 = d(r, s, p), d4 = d(r, s, q)
    return ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))
  }
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (cross(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true
  const inside = (P, x, y) => { let c = false; for (let i = 0, k = P.length - 1; i < P.length; k = i++) { const [xi, yi] = P[i], [xk, yk] = P[k]; if ((yi > y) !== (yk > y) && x < ((xk - xi) * (y - yi)) / (yk - yi || 1e-12) + xi) c = !c } return c }
  const onEdge = (P, x, y) => P.some((p, i) => { const q = P[(i + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; const t = ((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1])) / (L * L); if (t < -eps || t > 1 + eps) return false; return Math.hypot(p[0] + (q[0] - p[0]) * t - x, p[1] + (q[1] - p[1]) * t - y) < 1e-3 })
  // a point strictly inside (on neither edge): one inside the other — or both the same box (every point on edges)
  const centre = (P) => [P.reduce((t, p) => t + p[0], 0) / P.length, P.reduce((t, p) => t + p[1], 0) / P.length]
  if (A.some(([x, y]) => !onEdge(B, x, y) && inside(B, x, y)) || B.some(([x, y]) => !onEdge(A, x, y) && inside(A, x, y))) return true
  const [ax, ay] = centre(A), [bx, by] = centre(B)
  return (inside(B, ax, ay) && inside(A, ax, ay) && !onEdge(B, ax, ay)) && (inside(A, bx, by) && inside(B, bx, by))
}

/* ── Mark as OK (aisle-equip): an item the user accepts stays listed, greyed, at the bottom, with Undo mark; it no longer
   counts as an error or a warning (the counts, the label, the export question). The marks are the items' keys
   (issueKey), saved on the layout's elevation table (`checkMarks`), so they are saved, loaded and undone with it. ── */
/** The keys marked as OK in table `T`. */
export const checkMarks = (T) => new Set(Array.isArray(T?.checkMarks) ? T.checkMarks : [])
/** A check result as shown: { errors, warnings (the open ones), marked: [{ ...item, level }] (accepted), reminders }. */
export function shownCheck(result, T) {
  if (!result) return null
  const m = checkMarks(T), marked = []
  const open = (list, level) => list.filter(i => { if (m.has(issueKey(i))) { marked.push({ ...i, level }); return false } return true })
  return { ...result, errors: open(result.errors, 'error'), warnings: open(result.warnings, 'warning'), marked }
}
/** Mark item `item` as OK (or, `on` false, undo its mark): one undo step, saved with the layout. */
export function markCheckItem(store, item, on = true) {
  const st = store.getState(), T = st.elevations || { version: 3, types: [], defaultId: null }
  const m = checkMarks(T), k = issueKey(item)
  if (on === m.has(k)) return
  if (on) m.add(k); else m.delete(k)
  const anchor = (item.ids || []).find(id => st.objects.some(o => o.id === id)) || st.objects[0]?.id
  store.setState({ elevations: { ...T, checkMarks: [...m] } })
  if (anchor) store.getState().commitObjectUpdate(anchor, {})          // the history entry (it carries the table)
}

/** The reminders line: "No errors · 2 reminders" (null without reminders). */
export const remindersLabel = (result) => { const n = result?.reminders?.length || 0; return n ? `No errors · ${n} reminder${n === 1 ? '' : 's'}` : null }
/** "Check layout · 3 errors" / "· 2 warnings" / "· No errors · 2 reminders" (only reminders left) / "· no issues". */
export function checkLabel(result) {
  if (!result) return 'Check layout'
  const e = result.errors.length, w = result.warnings.length
  if (e) return `Check layout · ${e} error${e === 1 ? '' : 's'}`
  if (w) return `Check layout · ${w} warning${w === 1 ? '' : 's'}`
  const r = remindersLabel(result)
  return r ? `Check layout · ${r}` : 'Check layout · no issues'
}

/* ── the last check, the export question ─────────────────────────────────────
   result: { errors, warnings, at } or null; open: the panel shows it;
   askExport: { errors: n } while "N errors found. Export anyway?" is asked. */
export const useLayoutCheck = create((set) => ({
  result: null,
  open: false,
  askExport: null,
  highlight: null,     // { shapes, at } — the clicked item's problem, drawn on the canvas
  close: () => set({ open: false }),
}))

/** The highlight goes: the next click on the canvas, the next check. */
export function clearIssueHighlight() {
  if (useLayoutCheck.getState().highlight) useLayoutCheck.setState({ highlight: null })
}

/* the truck and "pick both sides" the Column Check panel is set to */
const viewOpts = () => { try { const v = getColumnCheckView(); return { profile: v.profile || MHE_PROFILES.reach, pickBothSides: !!v.pickBothSides, walkwayIn: walkwayInNow() } } catch { return {} } }

/** Run the check on the store's layout now; the panel opens. */
export function runLayoutCheck(store, opts = {}) {
  const st = store.getState()
  const result = { ...checkLayout(st.objects, { ...viewOpts(), gridSize: st.gridSize || 40, elevations: st.elevations, ...opts }), at: Date.now() }
  useLayoutCheck.setState({ result, open: true, highlight: null })
  return result
}

/* Going to an issue keeps the user's zoom and only PANS so the issue is in
   the middle — the pulsing highlight does the pointing. Only when the view is
   so far out (under ISSUE_MIN_ZOOM) that the issue can't be seen does it zoom
   in, to ISSUE_ZOOM_IN and never further. */
export const ISSUE_MIN_ZOOM = 0.1
export const ISSUE_ZOOM_IN = 0.2

/** The view that centres \`box\` (world px) in a canvas of \`size\` at the
 *  current \`zoom\` — or at ISSUE_ZOOM_IN when \`zoom\` is under ISSUE_MIN_ZOOM. */
export function centreBox(box, size, zoom) {
  const z = zoom < ISSUE_MIN_ZOOM ? ISSUE_ZOOM_IN : zoom
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2
  return { zoom: z, panX: size.w / 2 - cx * z, panY: size.h / 2 - cy * z }
}

/** Clicking an item: centre the spot (keeping the zoom) and highlight the problem itself (pulsing, then staying until
 *  the next click on the canvas or the next check). (bom-setups B2) A rack item selects the object itself — `target`: the
 *  rack, not its row; a pallet gate or a stair, not the whole mezzanine (the deck selected, that part picked out —
 *  racks/mezzPart.js) — and its arrow or chip pulses once; an item with no target selects nothing, as before.
 *  Returns the ids involved (for the caller's information only). */
export function goToIssue(store, item, size) {
  const st = store.getState()
  const t = item.target && st.objects.some(o => o.id === item.target.id) ? item.target : null
  if (t) { st.selectGroup([t.id]); setMezzPart(t.part ? { id: t.id, ...t.part } : null) }
  else { setMezzPart(null); if (st.selectedIds.length) st.clearSelection() }
  if (size && item.box) { const v = centreBox(item.box, size, st.zoom); st.setViewport(v.zoom, v.panX, v.panY) }
  // its racks' ids: the highlight moves with them while they are dragged (canvas2/IssueHighlight.jsx)
  useLayoutCheck.setState({ highlight: { shapes: item.highlight || [], ids: item.ids || [], at: Date.now(), kind: item.kind, key: issueKey(item), once: !!item.where } })
  return item.ids.filter(id => st.objects.some(o => o.id === id))
}

/** What makes an item the same issue across checks: its kind and objects
 *  (an aisle that narrows further is still that aisle). */
export const issueKey = (item) => item.kind + ':' + [...item.ids].sort().join(',')

/** The LIVE re-check is REMOVAL only: the items already listed are checked
 *  again, and those that are fixed drop out (with their highlight). An item
 *  still there takes its current wording and place. Nothing new is ever added
 *  here — a new issue shows only when the user presses Check layout. */
export function refreshLayoutCheck(store, opts = {}) {
  const st = store.getState()
  const prev = useLayoutCheck.getState().result
  if (!prev) return null
  const now = checkLayout(st.objects, { ...viewOpts(), gridSize: st.gridSize || 40, elevations: st.elevations, ...opts })
  const still = new Map([...now.errors, ...now.warnings].map(i => [issueKey(i), i]))
  const keep = (list) => list.filter(i => still.has(issueKey(i))).map(i => still.get(issueKey(i)))
  const result = { errors: keep(prev.errors), warnings: keep(prev.warnings), at: Date.now() }
  let { highlight } = useLayoutCheck.getState()
  if (highlight && highlight.key && !still.has(highlight.key)) highlight = null
  useLayoutCheck.setState({ result, highlight })
  return result
}

/* While the list is open, every COMMITTED change — a drop, a delete, a paste
   or placement, a panel edit, undo / redo: anything that moves the history —
   re-checks the LISTED items LIVE_RECHECK_MS after the last one and removes
   the fixed ones (refreshLayoutCheck: removal only, never adds). Never during a drag
   (a live-flue drag writes history every frame): it waits, and runs once the
   gesture ends. */
export const LIVE_RECHECK_MS = 300
export function installLiveRecheck(store, { delay = LIVE_RECHECK_MS } = {}) {
  let timer = null, dirty = false
  let lastHistory = store.getState().history, lastIndex = store.getState().historyIndex
  const run = () => {
    timer = null
    if (!dirty) return
    const lc = useLayoutCheck.getState()
    if (!lc.open || !lc.result) { dirty = false; return }
    if (useDragPreview.getState().dragging) return            // after the drag (below)
    dirty = false
    refreshLayoutCheck(store)
  }
  const schedule = () => { dirty = true; clearTimeout(timer); timer = setTimeout(run, delay) }
  const unStore = store.subscribe((st) => {
    if (st.history === lastHistory && st.historyIndex === lastIndex) return
    lastHistory = st.history; lastIndex = st.historyIndex
    if (useLayoutCheck.getState().open) schedule()
  })
  const unDrag = useDragPreview.subscribe((d, prev) => { if (prev.dragging && !d.dragging && dirty) schedule() })
  return () => { unStore(); unDrag(); clearTimeout(timer) }
}

/** The check as the PDF reports it (export/checkSheet.js): open items and the ones marked as OK. */
export function checkForExport(state) {
  return shownCheck(checkLayout(state.objects, { ...viewOpts(), gridSize: state.gridSize || 40, elevations: state.elevations }), state.elevations)
}

/** Export: with errors, ask first (never block); otherwise export. */
export function exportWithCheck(store, exportFn, opts = {}) {
  // the items marked as OK are accepted: they ask nothing
  const raw = checkLayout(store.getState().objects, { ...viewOpts(), gridSize: store.getState().gridSize || 40, elevations: store.getState().elevations, ...opts })
  const result = shownCheck(raw, store.getState().elevations)
  if (result.errors.length) {
    useLayoutCheck.setState({ result: { ...raw, at: Date.now() }, askExport: { errors: result.errors.length } })
    return false
  }
  exportFn()
  return true
}
/** The question's answers. */
export function exportAnyway(exportFn) { useLayoutCheck.setState({ askExport: null }); exportFn() }
export function showIssues() { useLayoutCheck.setState({ askExport: null, open: true }) }
