// placement.js — adding rows by hand (paste, duplicate, the left panel): the
// new row follows the mouse, faded, and snaps; a click places it, Esc
// cancels. Nothing is in the layout until the click, so the click is ONE
// action (one undo step) — after which "Copy to all sections" is offered
// (utils/rowGroupTool.js). A zone from the left panel is placed the same way:
// it follows the mouse, stays within the walls and snaps onto a wall face;
// on the click the area keeper refits any racking area it reaches
// (utils/rackingAreaTool.js). The Split tool's cut-off piece is placed the
// same way, held where it was grabbed (utils/splitTool.js: grab, finish,
// onCancel, abandonIf), with live distances to where it could go (measure:
// placementDistances) and left unselected when placed (select: false).
//
// Snapping, on each axis of the building's rows, to the nearest of (within
// SNAP_PX on screen):
//   - across: an aisle EQUAL TO THE FORKLIFT AISLE from a row on either
//     side; back to back with a row; a column centred in the row (in a
//     double row's flue) or the row against a column's face;
//   - along: a row's start or end; against a column's face.
// Where it would stand is checked as it moves:
//   - hard (red outline, a click does nothing): overlapping a rack, outside
//     the building;
//   - soft (placed, with a warning): a narrow aisle, a column in the row, and
//     in a cross-aisle (orange outline) — while planning, the dealer may not
//     know yet where the cross-aisles go. Only cross-aisles between generated
//     sections count: a layout placed by hand has none to warn about.

import { create } from 'zustand'
import { rackFootprint, MHE_PROFILES } from '../generate/columnCheck'
import { layoutColumns } from '../generate/usableCapacity'
import { recordsMoved } from '../generate/rackingArea'
import { TOOLS } from '../constants'
import { isOneColumn, oneColumnBox, snapOneColumn } from './oneColumn'
import { absorbSingles } from './gridJoin'
import { pickJoined } from '../canvas2/columnPick'
import { computeSmartGuides } from '../canvas2/smartGuides'
import { isRow, generatedCrossAisleGaps, hardProblem, softProblems, sectionLabel } from './copyChange'
import { useRowGroup } from './rowGroupTool'
import { getColumnCheckView } from '../generate/columnCheckView'
import { innerOutline } from './floorGeom'
import { buildingForBox } from '../generate/fillRacking'
import { rackIssues } from './bayBeam'
import { autoOn, ruleProfile } from '../rules/checkRules'   // (rules D) the automatic adjustments follow the rules

const isZone = (o) => typeof o?.type === 'string' && o.type.startsWith('zone_')
const FP = new Set(['fp_rect', 'fp_l', 'fp_l_mirror', 'fp_t', 'fp_u', 'fp_cross'])
export const SNAP_PX = 12

/** The placement in progress: { items (as they will be placed, before the
 *  move), groups, dx, dy, blocked (reason or null), warnings, fpId, snapped }. */
export const usePlacement = create(() => ({ active: null }))
export const isPlacing = () => !!usePlacement.getState().active

const boxOf = (o) => {
  if (isOneColumn(o)) { const b = oneColumnBox(o); return { x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height } }
  if (typeof o.type === 'string' && o.type.startsWith('rack_')) { const f = rackFootprint(o); return { x: f.x, y: f.y, r: f.x + f.w, b: f.y + f.h } }
  const x = o.cx ?? o.x1 ?? o.x ?? 0, y = o.cy ?? o.y1 ?? o.y ?? 0
  return { x, y, r: o.x2 ?? x + (o.width ?? 0), b: o.y2 ?? y + (o.height ?? 0) }
}
const centreOf = (all) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  /* (dealer-fixes-a, round 2) a building copied with what is in it: centred on the building; an aisle has no place of its own (it
     pulled the centre to the drawing's origin) */
  const fps = all.filter(o => FP.has(o.type)), items = fps.length ? fps : all.filter(o => Number.isFinite(o.cx ?? o.x1 ?? o.x))
  for (const o of items) { const b = boxOf(o); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.r); y1 = Math.max(y1, b.b) }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
}
/** An object shifted by (dx, dy). */
export function shifted(o, dx, dy) {
  const c = { ...o }
  if (c.type === 'circle') { c.cx += dx; c.cy += dy }
  else if ('x1' in c) { c.x1 += dx; c.y1 += dy; c.x2 += dx; c.y2 += dy }
  else { if ('x' in c) c.x += dx; if ('y' in c) c.y += dy; if (c.tailX !== undefined) { c.tailX += dx; c.tailY += dy } }
  if (c.fpVerts) c.fpVerts = c.fpVerts.map(v => ({ x: v.x + dx, y: v.y + dy }))
  return c
}
/** (rack-followup 6) a rack that is not a row (one that used to drop at the view's centre) */
const isLoneRack = (o) => !!o && typeof o.type === 'string' && o.type.startsWith('rack_') && !isRow(o)
const buildingAt = (objects, x, y) => [...objects].reverse().find(f => FP.has(f.type) && x >= f.x && x <= f.x + f.width && y >= f.y && y <= f.y + f.height) || null

/** The snapped move for `items` with their centre at the pointer `world`:
 *  { dx, dy, snapped: { run, cross } (what caught, or null), fpId }. */
export function snapPlacement(items, objects, world, gridSize = 40, zoom = 1, profile = MHE_PROFILES.reach, { noSnap = false } = {}) {
  if (items.length === 1 && isZone(items[0])) return snapZone(items[0], objects, world, gridSize, zoom)
  /* (rack-followup 6) one rack that is not a row — a drive-in, drive-through, push-back, pallet flow, cantilever, shelving
     unit or mezzanine, picked in the library: its box onto a wall's inner face or a rack's edge within 12 screen px, kept
     inside the walls, as a zone is (snapZone); Alt held: none — centred on the pointer. A row's snap is unchanged. */
  if (items.length === 1 && isLoneRack(items[0])) {
    if (!noSnap) return snapZone(items[0], objects, world, gridSize, zoom)
    const o = items[0], fp = buildingAt(objects, world.x, world.y)
    return { dx: world.x - (o.x + o.width / 2), dy: world.y - (o.y + o.height / 2), snapped: { run: null, cross: null }, fpId: fp ? fp.id : null }
  }
  /* (dealer-fixes-a, round 2) one column: onto a gridline or a wall; a building: its outer walls onto another building's */
  if (items.length === 1 && isOneColumn(items[0])) {
    const s = snapOneColumn(items[0], objects, world, gridSize, zoom, noSnap), home = buildingAt(objects, s.x, s.y)
    return { dx: s.x - items[0].x, dy: s.y - items[0].y, snapped: s.snapped, fpId: home ? home.id : null }
  }
  /* (round 6, item 2) several columns moved together (a row, a line, a box of columns): the move that brings one of them onto a
     gridline or a wall within the snap, each way on its own — the nearest; Alt held: none */
  if (items.length > 1 && items.every(isOneColumn)) {
    // the move on whole inches, all together, so the spacing between them stays exactly as it was
    const c = centreOf(items), inch = gridSize / 12, dx = Math.round((world.x - c.x) / inch) * inch, dy = Math.round((world.y - c.y) / inch) * inch, home = buildingAt(objects, items[0].x + dx, items[0].y + dy)
    if (noSnap) return { dx, dy, snapped: { run: null, cross: null }, fpId: home ? home.id : null }
    let bx = null, by = null
    for (const it of items) {
      const s = snapOneColumn(it, objects, { x: it.x + dx, y: it.y + dy }, gridSize, zoom, false)
      const ex = s.x - (it.x + dx), ey = s.y - (it.y + dy)
      if (s.snapped.run && (!bx || Math.abs(ex) < Math.abs(bx.d))) bx = { d: ex, why: s.snapped.run }
      if (s.snapped.cross && (!by || Math.abs(ey) < Math.abs(by.d))) by = { d: ey, why: s.snapped.cross }
    }
    return { dx: dx + (bx ? bx.d : 0), dy: dy + (by ? by.d : 0), snapped: { run: bx?.why || null, cross: by?.why || null }, fpId: home ? home.id : null }
  }
  const c = centreOf(items)
  let dx = world.x - c.x, dy = world.y - c.y
  const fps = items.filter(o => FP.has(o.type))
  if (fps.length) {
    const s = noSnap ? null : computeSmartGuides(fps.map(o => o.id), [...objects.filter(o => FP.has(o.type)), ...fps], gridSize, zoom || 1, dx, dy)
    return { dx: s?.snapDx ?? dx, dy: s?.snapDy ?? dy, snapped: { run: s?.snapDx != null ? 'a building' : null, cross: s?.snapDy != null ? 'a building' : null }, fpId: null }
  }
  const ref = items.find(isRow)
  if (!ref) return { dx, dy, snapped: { run: null, cross: null }, fpId: null }
  const f0 = rackFootprint(ref), rot = f0.rotated
  const fp = buildingAt(objects, f0.x + f0.w / 2 + dx, f0.y + f0.h / 2 + dy)
  if (!fp) return { dx, dy, snapped: { run: null, cross: null }, fpId: null }
  const ids = new Set(items.map(o => o.id))
  const run = (f) => (rot ? [f.y, f.y + f.h] : [f.x, f.x + f.w]), cross = (f) => (rot ? [f.x, f.x + f.w] : [f.y, f.y + f.h])
  const [r0] = run(f0), [c0] = cross(f0)
  const rLen = run(f0)[1] - r0, cLen = cross(f0)[1] - c0
  const dRun = rot ? dy : dx, dCross = rot ? dx : dy
  const aisle = ruleProfile(profile).aisleFt * gridSize, aisleSnap = autoOn('pickAisle')   // (rules D) Draw freely / Pick aisle Off: no aisle snap
  const runC = [], crossC = []
  for (const o of objects) {
    if (ids.has(o.id) || !isRow(o) || o.parentId !== fp.id || rackFootprint(o).rotated !== rot) continue
    const g = rackFootprint(o), [s0, s1] = run(g), [d0, d1] = cross(g)
    if (aisleSnap) crossC.push({ at: d1 + aisle, why: 'aisle' }, { at: d0 - aisle - cLen, why: 'aisle' })
    crossC.push({ at: d1, why: 'back to back' }, { at: d0 - cLen, why: 'back to back' })
    runC.push({ at: s0, why: 'row start' }, { at: s1 - rLen, why: 'row end' })
  }
  for (const col of layoutColumns(objects, gridSize)) {
    const cf = { x: col.x, y: col.y, w: col.w, h: col.h }, [q0, q1] = run(cf), [e0, e1] = cross(cf)
    crossC.push({ at: (e0 + e1) / 2 - cLen / 2, why: 'column' }, { at: e1, why: 'column' }, { at: e0 - cLen, why: 'column' })
    runC.push({ at: q1, why: 'column' }, { at: q0 - rLen, why: 'column' })
  }
  const snapR = Math.min(SNAP_PX / (zoom || 1), gridSize)   // 12 px on screen, never more than 1 ft
  const pick = (cands, raw) => cands.map(q => ({ ...q, dist: Math.abs(q.at - raw) })).filter(q => q.dist <= snapR).sort((a, b) => a.dist - b.dist)[0] || null
  const pr = pick(runC, r0 + dRun), pc = pick(crossC, c0 + dCross)
  const nRun = pr ? pr.at - r0 : dRun, nCross = pc ? pc.at - c0 : dCross
  return { dx: rot ? nCross : nRun, dy: rot ? nRun : nCross, snapped: { run: pr ? pr.why : null, cross: pc ? pc.why : null }, fpId: fp.id }
}

/** A zone being placed, centred on the pointer: over (or hanging over) a building it stays within the walls' inner
 *  faces, and an edge within 12 screen px of a wall face, a rack's face or another zone's edge snaps onto it — so a
 *  zone dropped against a row lands exactly on its face (zone-flags: it used to snap to walls only, and a drop by hand
 *  "against" a wall row overlapped it by a hair — those bays cut — or stopped a hair short — its face flagged —
 *  by luck; moving and resizing a zone already snapped to faces). */
function snapZone(z, objects, world, gridSize, zoom) {
  let x = world.x - z.width / 2, y = world.y - z.height / 2
  // the building it is over: under its centre, else the one its box overlaps most (one hanging over a wall)
  const fp = buildingAt(objects, world.x, world.y) || buildingForBox(objects, { x, y, w: z.width, h: z.height })
  const snapped = { run: null, cross: null }
  if (fp) {
    const poly = innerOutline(fp, gridSize), xs = [...new Set(poly.map(p => p.x))], ys = [...new Set(poly.map(p => p.y))]
    const lo = (v) => Math.min(...v), hi = (v) => Math.max(...v)
    if (z.width <= hi(xs) - lo(xs)) x = Math.min(Math.max(x, lo(xs)), hi(xs) - z.width)
    if (z.height <= hi(ys) - lo(ys)) y = Math.min(Math.max(y, lo(ys)), hi(ys) - z.height)
    const snapR = SNAP_PX / (zoom || 1)                    // 12 px on screen, at any zoom: a wall is worth reaching for
    // what an edge may land on: the walls' inner faces, the faces of the building's racks, other zones' edges
    const cands = { x: xs.map(at => ({ at, why: 'a wall' })), y: ys.map(at => ({ at, why: 'a wall' })) }
    for (const o of objects) {
      if (o.id === z.id) continue
      const isR = typeof o.type === 'string' && o.type.startsWith('rack_') && o.width > 0
      if (!isR && !(isZone(o) && o.width > 0)) continue
      if (isR && o.parentId && o.parentId !== fp.id) continue
      const b = isR ? rackFootprint(o) : { x: o.x, y: o.y, w: o.width, h: o.height }, why = isR ? 'a rack' : 'a zone'
      cands.x.push({ at: b.x, why }, { at: b.x + b.w, why }); cands.y.push({ at: b.y, why }, { at: b.y + b.h, why })
    }
    const pick = (list, a, len) => list.flatMap(c => [{ d: c.at - a, why: c.why }, { d: c.at - (a + len), why: c.why }]).filter(q => Math.abs(q.d) <= snapR + 1e-9).sort((p, q) => (p.why === 'a wall' ? 0 : 1) - (q.why === 'a wall' ? 0 : 1) || Math.abs(p.d) - Math.abs(q.d))[0]   // a wall in reach wins (a corner drop stays on the walls)
    const sx = pick(cands.x, x, z.width), sy = pick(cands.y, y, z.height)
    if (sx) { x += sx.d; snapped.run = sx.why }
    if (sy) { y += sy.d; snapped.cross = sy.why }
    // still inside the walls after a snap
    if (z.width <= hi(xs) - lo(xs)) x = Math.min(Math.max(x, lo(xs)), hi(xs) - z.width)
    if (z.height <= hi(ys) - lo(ys)) y = Math.min(Math.max(y, lo(ys)), hi(ys) - z.height)
  }
  return { dx: x - z.x, dy: y - z.y, snapped, fpId: fp ? fp.id : null }
}

/** The items placed at (dx, dy): racks parented to the building they land
 *  in (an item whose building comes with it keeps it). */
export function placedItems(items, objects, dx, dy) {
  const ids = new Set(items.map(o => o.id))
  return items.map(o => {
    const c = shifted(o, dx, dy)
    if (typeof c.type === 'string' && (c.type.startsWith('rack_') || isZone(c) || isOneColumn(c)) && !(o.parentId && ids.has(o.parentId))) {
      const b = boxOf(c), home = buildingAt(objects, (b.x + b.r) / 2, (b.y + b.b) / 2)
      if (home) c.parentId = home.id; else delete c.parentId
    }
    return c
  })
}

/** Where the placed rows would stand: { blocked (first hard problem —
 *  overlapping a rack, outside the building — or null), warnings: [text],
 *  crossAisle (standing in a generated cross-aisle: a warning, not a block) }. */
export function checkPlacement(placed, objects, gridSize = 40, profile = MHE_PROFILES.reach) {
  // (dealer-fixes-a, round 2) a whole building: one click places it, wherever it is — nothing in it stops the click
  if (placed.some(o => FP.has(o.type))) return { blocked: null, warnings: [], crossAisle: false }
  const world = [...objects, ...placed]
  const warnings = new Set()
  let blocked = null, crossAisle = false
  const cols = layoutColumns(objects, gridSize)
  for (const r of placed.filter(isRow)) {
    const rot = rackFootprint(r).rotated
    blocked = blocked || hardProblem(r, world, [], rot, gridSize)                 // no gaps: a cross-aisle never blocks
    const f = rackFootprint(r), [r0, r1] = rot ? [f.y, f.y + f.h] : [f.x, f.x + f.w]
    const gaps = r.parentId ? generatedCrossAisleGaps(objects, r.parentId, rot) : []
    const g = gaps.find(q => Math.min(r1, q.hi) - Math.max(r0, q.lo) > 0.5)
    if (g) { crossAisle = true; warnings.add(`In the cross-aisle between sections ${sectionLabel(g.between[0])} and ${sectionLabel(g.between[1])}`) }
    for (const t of softProblems(r, world, rot, gridSize, profile, cols)) warnings.add(t)
  }
  /* (rack-followup 6) a rack that is not a row: blocked where it overlaps a rack (rackIssues — the rule its red marks use),
     as a row is; never for being outside a building (these were always placed anywhere). A mezzanine is never blocked. */
  for (const r of placed.filter(isLoneRack)) {
    if (blocked) break
    const iss = rackIssues(r, world, gridSize)
    if (iss.overlaps.length) blocked = 'overlaps a rack'
  }
  // (rules D) a refusal only while its rule's adjustment is on (Draw freely: placed anywhere — Check marks it)
  if (blocked && !autoOn(/^outside/.test(blocked) ? 'rackPastWall' : /^in the cross-aisle/.test(blocked) ? 'crossAisle' : 'rackOverlap')) blocked = null
  return { blocked, warnings: [...warnings], crossAisle }
}

/** Start placing `items` (new objects, fresh ids) at the world point `at`.
 *  `grab`: they stay where they are and keep their offset from the pointer (otherwise they centre on it).
 *  `finish(placed)` → the objects to place, just before the click's commit; `onCancel()` runs after Esc
 *  (or another placement starting) clears it; `abandonIf(state)`: true ends it with nothing done (an undo
 *  took away what it was placed against); `escHint`: what Esc does, for the hint; `measure: { fromId }`:
 *  live distances drawn while it moves (placementDistances); `select: false`: nothing selected once placed;
 *  `snapTo(items, objects, dx, dy, zoom, gridSize)` → an extra { ddx, ddy } nudge, or null (the Split tool:
 *  onto its rack's shared upright); `settle(objects, placed)` → the layout the click commits (the Split tool:
 *  a piece back on its rack's shared upright joins it). */
/*  (dealer-fixes-a, round 3, item 2) `compose(a, world, state, base)` → { items, fixed } — what follows the mouse, built afresh each move
 *  (`fixed`: where they stand, no snap or move); `click(a)` → a patch for the placement when it takes a click (nothing placed),
 *  else false: the Column tool's Row (utils/columnTool.js). */
export function startPlacement(store, items, { groups = [], at = null, grab = false, finish = null, onCancel = null, abandonIf = null, escHint = null, measure = null, select = true, snapTo = null, settle = null, toSelect = false, compose = null, click = null, columnTool = false } = {}) {
  if (!items || !items.length) return false
  if (usePlacement.getState().active?.onCancel) cancelPlacement()   // never drop a placement that must be put back
  useRowGroup.setState({ message: null })   // a shown result is over once the next thing starts
  const st = store.getState()
  const c = centreOf(items)
  const p = at || c
  const offset = grab ? { x: c.x - p.x, y: c.y - p.y } : null
  usePlacement.setState({ active: { items, groups, dx: grab ? 0 : p.x - c.x, dy: grab ? 0 : p.y - c.y, offset, finish, onCancel, abandonIf, escHint, measure, select, snapTo, settle, toSelect, compose, click, columnTool, base: items[0], rowStart: null, blocked: null, warnings: [], crossAisle: false, fpId: null, snapped: { run: null, cross: null } } })
  movePlacement(store, p, st.zoom || 1)
  return true
}

/** The pointer moved to `world`. */
export function movePlacement(store, world, zoom = 1, profile, { noSnap = false } = {}) {
  let a = usePlacement.getState().active
  if (!a) return
  const st = store.getState(), gridSize = st.gridSize || 40
  if (a.abandonIf && a.abandonIf(st)) { usePlacement.setState({ active: null }); return }
  const raw = world
  if (a.offset) world = { x: world.x + a.offset.x, y: world.y + a.offset.y }
  const prof = profile || safeProfile()
  if (a.compose) {
    const c = a.compose(a, world, st, a.base)
    if (c.fixed) {
      usePlacement.setState({ active: { ...a, items: c.items, row: c.row || null, dx: 0, dy: 0, snapped: { run: null, cross: null }, fpId: null, blocked: c.blocked || null, warnings: [], crossAisle: false, lastWorld: raw, lastZoom: zoom } })
      return
    }
    a = { ...a, items: c.items, row: null }
  }
  let s = snapPlacement(a.items, st.objects, world, gridSize, zoom, prof, { noSnap })
  const nudge = a.snapTo ? a.snapTo(a.items, st.objects, s.dx, s.dy, zoom, gridSize) : null
  if (nudge) s = { ...s, dx: s.dx + nudge.ddx, dy: s.dy + nudge.ddy, snapped: { ...s.snapped, run: 'its rack' } }
  const placed = placedItems(a.items, st.objects, s.dx, s.dy)
  const chk = checkPlacement(placed, st.objects, gridSize, prof)
  // (dealer-fixes-a, round 2) a paste with no beam row in it is placed by its click wherever it is, as a paste always was
  if (a.toSelect && !a.items.some(isRow)) chk.blocked = null
  usePlacement.setState({ active: { ...a, dx: s.dx, dy: s.dy, snapped: s.snapped, fpId: s.fpId, blocked: chk.blocked, warnings: chk.warnings, crossAisle: chk.crossAisle, lastWorld: raw, lastZoom: zoom, noSnap } })
}

/** Place where it is now: one history entry, the new objects selected.
 *  Does nothing (returns false) while blocked. */
export function commitPlacement(store) {
  const a = usePlacement.getState().active
  if (!a || a.blocked) return false
  // (dealer-fixes-a, round 3, item 2) a click the placement takes for itself (the Row's first): nothing placed yet
  const took = a.click ? a.click(a) : false
  if (took) { usePlacement.setState({ active: { ...a, ...took } }); if (a.lastWorld) movePlacement(store, a.lastWorld, a.lastZoom || 1); return true }
  const st = store.getState()
  if (a.abandonIf && a.abandonIf(st)) { usePlacement.setState({ active: null }); return false }
  let placed = placedItems(a.items, st.objects, a.dx, a.dy)
  placed = recordsMoved(a.items, placed)                // (dealer-fixes-a 2) a building or an area placed with its racks
  if (a.finish) placed = a.finish(placed, a)
  // only the new objects look selected: no other rack keeps a clicked bay
  const others = st.objects.map(o => (o.activeBayIdx != null || o.activeTowerIdx != null ? { ...o, activeBayIdx: null, ...(o.activeTowerIdx != null ? { activeTowerIdx: null } : {}) } : o))
  usePlacement.setState({ active: null })
  let next = [...others, ...placed]
  if (a.settle) next = a.settle(next, placed)
  /* (dealer-fixes-a, round 4, item B) every column is part of the grid: the columns placed join their building's grid — a line they
     line up with (within the snap), else a new line in its place in the order — and are picked there */
  let joined = []
  { const ids = new Set(placed.filter(isOneColumn).map(o => o.id)), gs = st.gridSize || 40
    // (Alt held: where it is, no snap)
    if (ids.size) { const r = absorbSingles(next, { tol: a.noSnap ? 0.5 : Math.min(SNAP_PX / (a.lastZoom || st.zoom || 1), gs), gridSize: gs, ids }); next = r.objects; joined = r.joined } }
  // (dealer-fixes-a, round 2) a building placed with what is in it: the building selected, not its every part
  const home = new Set(placed.filter(o => FP.has(o.type)).map(o => o.id)), top = placed.filter(o => !(o.parentId && home.has(o.parentId)))
  store.setState({ objects: next, groups: [...(st.groups || []), ...a.groups], selectedIds: a.select === false ? [] : (home.size ? top : placed).filter(o => next.includes(o)).map(o => o.id), activeBaySelection: [] })
  // the history entry: on something this click wrote that is still there (a piece that joined its rack is gone)
  const anchor = placed.find(o => next.includes(o)) || next.find(o => !st.objects.includes(o) && !others.includes(o)) || placed[0]
  store.getState().commitObjectUpdate(anchor.id, {})
  if (joined.length) pickJoined(store, joined)
  if (a.toSelect) backToSelect(store)
  return true
}
/** (dealer-fixes-a, round 3, item 2) Lay the placement out again where the pointer last was (a setting changed in its bar). */
export function refreshPlacement(store, patch = null) {
  const a = usePlacement.getState().active
  if (!a) return
  if (patch) usePlacement.setState({ active: { ...a, ...patch } })
  if (a.lastWorld) movePlacement(store, a.lastWorld, a.lastZoom || 1)
}
/** (dealer-fixes-a, round 2 — Rule 9) One use, then back to Select: after a paste, and after the Column tool. */
export function backToSelect(store) {
  const st = store.getState()
  if (st.activeTool !== TOOLS.SELECT) st.setActiveTool?.(TOOLS.SELECT)
}

/** The live distances a measuring placement draws (the Split tool's piece), so you know where to drop it:
 *  from each face of its rack to the nearest rack or wall straight ahead (±x, ±y), and the gap to the rack it
 *  was cut from (`measure.fromId`) — along the line, or across once it is off it; when that rack is not the
 *  nearest thing in any direction (a diagonal move) its gap is added on its own, on the axis that separates
 *  them. [{ kind: 'from' | 'rack' | 'wall', axis: 'x' | 'y', a, b (world: the face and what it reaches),
 *  at (the line's position on the other axis), ft }]. A rack overlapping or touching ahead reads 0. Drawn
 *  only, never in the layout. */
export function placementDistances(active, objects, gridSize = 40) {
  if (!active || !active.measure) return []
  const g = placedItems(active.items, objects, active.dx, active.dy).find(isRow)
  if (!g) return []
  const E = 1e-6, f = rackFootprint(g), F = { x0: f.x, x1: f.x + f.w, y0: f.y, y1: f.y + f.h }
  const fromId = active.measure.fromId
  const box = (o) => { const q = rackFootprint(o); return { id: o.id, x0: q.x, x1: q.x + q.w, y0: q.y, y1: q.y + q.h } }
  const racks = objects.filter(o => typeof o.type === 'string' && o.type.startsWith('rack_') && o.id !== g.id && (!g.parentId || o.parentId === g.parentId)).map(box)
  const fp = g.parentId ? objects.find(o => o.id === g.parentId && FP.has(o.type)) : null
  const poly = fp ? innerOutline(fp, gridSize) : []
  const walls = poly.map((p, i) => [p, poly[(i + 1) % poly.length]])
  const overlaps = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > E
  const out = []
  for (const d of [
    { axis: 'x', sign: 1, face: F.x1, band: [F.y0, F.y1], at: (F.y0 + F.y1) / 2 },
    { axis: 'x', sign: -1, face: F.x0, band: [F.y0, F.y1], at: (F.y0 + F.y1) / 2 },
    { axis: 'y', sign: 1, face: F.y1, band: [F.x0, F.x1], at: (F.x0 + F.x1) / 2 },
    { axis: 'y', sign: -1, face: F.y0, band: [F.x0, F.x1], at: (F.x0 + F.x1) / 2 },
  ]) {
    let best = null
    const take = (v, kind) => { if (!best || v < best.v - E || (Math.abs(v - best.v) <= E && kind === 'from')) best = { v, kind } }
    for (const r of racks) {
      const [b0, b1] = d.axis === 'x' ? [r.y0, r.y1] : [r.x0, r.x1]
      if (!overlaps(b0, b1, d.band[0], d.band[1])) continue
      const [n, far] = d.axis === 'x' ? (d.sign > 0 ? [r.x0, r.x1] : [r.x1, r.x0]) : (d.sign > 0 ? [r.y0, r.y1] : [r.y1, r.y0])
      if ((far - d.face) * d.sign <= E) continue                                  // behind this face
      take(Math.max(0, (n - d.face) * d.sign), r.id === fromId ? 'from' : 'rack')
    }
    for (const [p, q] of walls) {
      const perpendicular = d.axis === 'x' ? Math.abs(p.x - q.x) <= E : Math.abs(p.y - q.y) <= E
      if (!perpendicular) continue
      const [e0, e1] = d.axis === 'x' ? [Math.min(p.y, q.y), Math.max(p.y, q.y)] : [Math.min(p.x, q.x), Math.max(p.x, q.x)]
      if (!overlaps(e0, e1, d.band[0], d.band[1])) continue
      const v = ((d.axis === 'x' ? p.x : p.y) - d.face) * d.sign
      if (v >= -E) take(Math.max(0, v), 'wall')
    }
    if (best) out.push({ kind: best.kind, axis: d.axis, a: d.face, b: d.face + d.sign * best.v, at: d.at, ft: best.v / gridSize })
  }
  // the rack it was cut from, when no direction reaches it first: its gap on the axis that separates them
  const src = racks.find(r => r.id === fromId)
  if (src && !out.some(o => o.kind === 'from')) {
    const gx = Math.max(src.x0 - F.x1, F.x0 - src.x1), gy = Math.max(src.y0 - F.y1, F.y0 - src.y1)
    const v = Math.max(0, Math.max(gx, gy))
    if (gx >= gy) { const a = src.x0 >= F.x1 - E ? F.x1 : F.x0, sign = a === F.x1 ? 1 : -1; out.push({ kind: 'from', axis: 'x', a, b: a + sign * v, at: (F.y0 + F.y1) / 2, ft: v / gridSize }) }
    else { const a = src.y0 >= F.y1 - E ? F.y1 : F.y0, sign = a === F.y1 ? 1 : -1; out.push({ kind: 'from', axis: 'y', a, b: a + sign * v, at: (F.x0 + F.x1) / 2, ft: v / gridSize }) }
  }
  return out
}

/** Esc: nothing is placed. */
export function cancelPlacement() {
  const a = usePlacement.getState().active
  if (!a) return false
  usePlacement.setState({ active: null })
  useRowGroup.setState({ message: null })
  if (a.onCancel) a.onCancel()
  return true
}

const safeProfile = () => { try { return getColumnCheckView().profile || MHE_PROFILES.reach } catch { return MHE_PROFILES.reach } }
