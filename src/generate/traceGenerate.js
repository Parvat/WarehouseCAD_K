// traceGenerate.js
// ─────────────────────────────────────────────────────────────────────────────
// Trace CAD — generate a starting rack layout inside a building.
//
//   generateLayout(brief) → placements[]   (world-FEET, engine-agnostic)
//        → placementToObject(p)            (v16b object shape)
//        → addObject(...)                  (the ONE factory)
//   capacity is READ back via getLayoutCapacity — never computed here.
//
// Phase 1: generateLayout = stubGenerateLayout (a sensible fill).
// Phase 2: swap in the real rack-engine — placementToObject never changes.
//
// brief.orientation: 'horizontal' | 'vertical' picks one, unchanged since
// GENERATOR_SPEC_V10. 'auto' (BUG 47) runs BOTH through pickOrientation and
// places whichever scores more USABLE pallet capacity — the manual pick still
// costs exactly one generateLayout call either way.
// ─────────────────────────────────────────────────────────────────────────────

import { BEAM_TYPES, namesFor } from '../utils/rackTypes'
import { snapshotOf } from '../utils/elevations'
import { nanoid } from 'nanoid'
import { useCanvasStore } from '../store/useCanvasStore'
import { generatedLayers, layerForType } from '../utils/layers'
import { autoSave, serializeScene } from '../utils/saveLoad'
import { sizingSheetLayout, generateFixtures } from './sizingLayout'
import { DEFAULT_RULES } from '../rules/defaults'
import { rackFootprint } from './columnCheck'
import { neighbourPairs } from './rowAisles'
import { usableCapacity, mheProfile } from './usableCapacity'
import { dropUnreachableFaces } from './faceReach'
import { wallClearOf } from './wallClear'
import { giveWayIn } from './aisleAccess'
import { innerOutline } from '../utils/floorGeom'
import { clearGroup, skipNextAction } from '../utils/rowGroupTool'
import { buildingsOf } from '../utils/buildings'
import { regenBuilding, planRegenerateSteps, genPlacedOf } from './regenerate'
import { runSteps, drainSteps } from '../utils/busyJob'
import { isOff, valueOf } from '../rules/checkRules'   // (rules D)

/** (rules D) Generate's brief with the values typed for the rules that are on (Pick aisle minimum → the aisle, Wall to row
 *  clearance → the wall clearance). Nothing typed, or the rule Off: the brief as it is. */
export function ruleBrief(brief) {
  const rv = (k) => (isOff(k) ? null : valueOf(k))
  const a = rv('pickAisle'), w = rv('wallClear')
  if (!(a > 0) && !(w > 0)) return brief
  return { ...brief, ...(a > 0 ? { aisleFt: a / 12 } : {}), ...(w > 0 ? { wallClearIn: w } : {}) }
}

const GS      = 40   // px per foot — v16b convention (store.gridSize)
const FLUE_IN = 9    // back-to-back flue gap for double rows

// Storage/racking identity colour (matches warehouseObjects category "storage")
const RACK_COLOR = '#22c55e'
const LABELS = namesFor('generate')   // utils/rackTypes.js (R1)


// Common fields every placed object carries (so it renders + selects like a
// hand-placed one from the library).
function baseFields(type) {
  return {
    fill:        RACK_COLOR + '22',
    stroke:      RACK_COLOR,
    strokeWidth: 1.5,
    label:       LABELS[type] || 'Rack',
  }
}

// ── Beam racks: width DERIVED from beams, exactly as RackRowPanelCore.addBay ──
function beamRackObject(p) {
  const upIn    = p.uprightWidthIn ?? 3
  const beamIn  = p.beamIn  ?? 96
  const depthIn = p.depthIn ?? 42
  const flueIn  = p.flueIn  ?? FLUE_IN
  // a placement may carry its own bay pattern (a fill lined up with existing rows: generate/fillRacking.js)
  const beams   = Array.isArray(p.beams) && p.beams.length ? [...p.beams] : Array.from({ length: Math.max(1, p.bays | 0) }, () => beamIn)

  const totalIn  = upIn * (beams.length + 1) + beams.reduce((s, b) => s + b, 0)
  const width    = (totalIn / 12) * GS
  const isDouble = p.type === 'rack_double_row'
  const heightIn = isDouble ? (2 * depthIn + flueIn) : depthIn

  return {
    ...baseFields(p.type),
    type:         p.type,
    x:            p.xFt * GS,
    y:            p.yFt * GS,
    width,
    height:       (heightIn / 12) * GS,
    beams,                          // bays live here — capacity.js reads this
    activeBayIdx: null,
    uprightWidth: upIn,
    /* depthIn/flueSpaceIn: a double row's own front/flue/back split, in
       inches, not re-derivable from height alone (2*depthIn+flueIn has two
       unknowns). columnCheck.js needs this to tell a column seated in the
       flue (free) apart from one landing in a pick face (costs a position) —
       COLUMN_GENERATOR_SPEC_V6.md Step 2. */
    depthIn,
    flueSpaceIn:  isDouble ? flueIn : 0,
    /* flueBaseIn — the UN-widened base flue this placement's own band
       started from (sizingSheetLayout's own `flueIn`, passed through
       separately from the possibly-column-widened `p.flueIn` above), so a
       live drag (useCanvasInteraction.js's beginDrag, canvas2's live-flue
       feature) knows what to shrink back to once no column is left in the
       gap — falls back to the widened flueIn itself only for a caller
       that predates this field entirely (a direct placementToObject call
       with no flueBaseIn of its own), not for anything sizingSheetLayout
       itself ever produces now. */
    flueBaseIn:   isDouble ? (p.flueBaseIn ?? flueIn) : 0,
    palletWIn:    p.palletWIn ?? 40,
    palletDIn:    p.palletDIn ?? 48,
    levels:       p.levels ?? 1,
    rotation:     p.angle ?? 0,
  }
}

// ── Lane racks: geometry variant-driven, engine hands width/height ──
function laneRackObject(p) {
  return {
    ...baseFields(p.type),
    type:         p.type,
    x:            p.xFt * GS,
    y:            p.yFt * GS,
    width:        (p.widthFt  ?? 8)  * GS,
    height:       (p.heightFt ?? 20) * GS,
    lanes:        p.lanes ?? 2,
    palletDeep:   p.palletDeep ?? 5,
    palletWIn:    p.palletWIn ?? 40,
    palletDIn:    p.palletDIn ?? 48,
    uprightWidth: p.uprightWidthIn ?? 4,
    rotation:     p.angle ?? 0,
  }
}

export function placementToObject(p) {
  const o = BEAM_TYPES.has(p.type) ? beamRackObject(p) : laneRackObject(p)
  /* Pre-assigned, not left for addObject's own nanoid(): aisleObjectsForRacks
     needs a real id to point row1Id/row2Id at BEFORE these racks are pushed
     into the store (addObject respects an id that's already set). */
  o.id = nanoid()
  /* Generator stamps (Sync all sections): which row across the aisles and
     which section along the run this rack is, and where it was generated —
     its drawn box's run start and near edge across the aisles, in feet from
     the building's corner (placements are building-relative, so this holds
     after buildQueue shifts x/y to the building and when the building is
     dragged). A sync moves each row by how far its partner moved from ITS
     generated spot. Pieces of a split rack copy every field, so they keep
     their row. */
  if (p.rowIndex != null) {
    const f = rackFootprint(o)
    o.rowIndex = p.rowIndex
    o.genSection = p.genSection
    o.genRunFt = (f.rotated ? f.y : f.x) / GS
    o.genCrossFt = (f.rotated ? f.x : f.y) / GS
  }
  return o
}

/** One `aisle` object (the same type/shape RightPanel's own "measure aisle"
 *  button creates via createAisle) per gap between two adjacent rows in the
 *  same run — so a generated layout's aisle widths render with the SAME
 *  live, geometry-derived label every hand-placed aisle already gets
 *  (DimensionLabels.jsx's AisleLabel), instead of a second, separate
 *  display path.
 *
 *  Rotation-aware (BUG 45) via the SAME `rackFootprint`/`groupBySegment`
 *  columnCheck.js already built for BUG 41's vertical orientation — a
 *  naive "group by raw stored x, sort+pair by raw stored y" (the pre-BUG-45
 *  approach) is only correct for horizontal racks, where x IS a run's own
 *  position and y IS a band's own position with no rotation involved. For a
 *  90°-rotated vertical rack, stored x/y/width/height are still the
 *  PRE-rotation local box (traceGenerate never changes how it builds one,
 *  only how it's placed and spun) — raw x is actually per-BAND there, not
 *  per-run, so grouping by it paired the two SEGMENT-halves of the SAME row
 *  (a real but irrelevant cross-aisle gap, reported as if it were the
 *  pick aisle) instead of adjacent bands, and even a correct pairing would
 *  still have measured the wrong rectangle, since raw width/height ignore
 *  the 90° swap. `rackFootprint` converts to the true rotated world box
 *  first; `groupBySegment` finds real same-run neighbors by cross-axis
 *  OVERLAP in that true box, which holds for either orientation without
 *  needing to know which one produced these racks. */
export function aisleObjectsForRacks(racks) {
  // the same pairing as the aisle labels, Check layout and the column check (rowAisles.js — BUG 75)
  const beams = racks.filter(r => BEAM_TYPES.has(r.type))
  return [...neighbourPairs(beams).pairs.values()].map(([row1Id, row2Id]) => ({ type: 'aisle', row1Id, row2Id, label: '' }))
}

/** Auto orientation (BUG 47): runs `generateLayout` once per orientation,
 *  compares USABLE pallet capacity (gross minus the positions the column
 *  check says are lost — in a column or with every pick zone blocked), and
 *  returns whichever produced more —
 *  ties keep horizontal, the long-standing default and the simpler layout
 *  when it's a toss-up. Pure: doesn't touch the store or place anything,
 *  so both candidate layouts can be scored without the loser ever being
 *  drawn. `getLayoutCapacity` needs real v16b objects (beams/levels/
 *  palletWIn), not raw placements, so each candidate is run through
 *  `placementToObject` the same way `buildQueue` itself does before being
 *  scored — capacity is read back the SAME way the UI's own result number
 *  is, never a separate/parallel count. Each candidate is scored with its
 *  own column grid and the building outline, exactly as Column Check will
 *  see it once placed (building at the origin here; the check is
 *  translation-invariant). Both gross and usable totals are returned so the
 *  caller can report the comparison, not just the pick. */
export function pickOrientation(brief, generateLayout, rules = DEFAULT_RULES) {
  return pickOf(orientationRun(brief, generateLayout, rules, 'horizontal'), orientationRun(brief, generateLayout, rules, 'vertical'))
}
/* one orientation's candidate, scored (gen-lock: Generate's job runs the two with a step between them) */
function orientationRun(brief, generateLayout, rules, orientation) {
  const profile = mheProfile(brief.mhe, rules)
  const L = (brief.lengthFt || 0) * GS, W = (brief.widthFt || 0) * GS
  const building = { type: 'fp_rect', fpVerts: [{ x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: W }, { x: 0, y: W }] }
  const b = { ...brief, orientation }
  const placements = generateLayout(b, rules)
  const objects = [...placements.map(placementToObject), ...generateFixtures(b, 0, 0), building]
  const { gross, usable } = usableCapacity(objects, { profile, gridSize: GS, rules })
  return { orientation, placements, total: gross, usable }
}
function pickOf(horizontal, vertical) {
  const winner = vertical.usable > horizontal.usable ? vertical : horizontal
  return {
    orientation:      winner.orientation,
    placements:       winner.placements,
    horizontalTotal:  horizontal.total,
    verticalTotal:    vertical.total,
    horizontalUsable: horizontal.usable,
    verticalUsable:   vertical.usable,
  }
}

/* ── Generate is ONE undo step ─────────────────────────────────────────────────
   The store records an entry per action — clearing the last layout, placing
   the building, every one of the hundreds of objects — so Ctrl+Z walked back
   object by object and, past the 60-entry cap, the layout from before
   Generate was gone. Around the whole Generate (its layer setup and the aisle
   keeper's re-pairing included) the history is taken as it stood, and at the
   end replaced by that history plus ONE entry: the finished layout. The entry
   before it is the state Generate started from (the store's snapshot shape:
   objects, groups, layers), so one Ctrl+Z restores it exactly and one Ctrl+Y
   redoes the Generate. The same outside-the-store history write the copy
   watcher uses (utils/rowGroupTool.js). */
const snapOf = (s) => snapshotOf(s)   // the store's snapshot, the elevation types with it (utils/elevations.js)
const HISTORY_CAP = 60   // the store's MAX_HISTORY

function beginOneStep({ group = true } = {}) {
  // a new layout: the Row group (and any apply it was offering) is over — its rows are being replaced
  if (group) clearGroup()
  const s = useCanvasStore.getState()
  const kept = s.history.slice(0, s.historyIndex + 1)
  // the state Generate starts from, exactly as it is now
  if (kept.length) kept[kept.length - 1] = snapOf(s)
  else kept.push(snapOf(s))
  return kept
}

/* What Generate placed, on its building (`genPlaced`: rack id → its signature as placed): a later Regenerate counts
   the racks changed or removed since as hand edits (generate/regenerate.js). */
function stampGenPlaced(queue) {
  const fpId = queue.find(o => o.parentId)?.parentId
  if (!fpId) return
  const st = useCanvasStore.getState()
  const rec = genPlacedOf(st.objects.filter(o => o.parentId === fpId))
  useCanvasStore.setState({ objects: st.objects.map(o => (o.id === fpId ? { ...o, genPlaced: rec } : o)) })
}

function endOneStep(kept) {
  const s = useCanvasStore.getState()
  const history = [...kept, snapOf(s)].slice(-HISTORY_CAP)
  useCanvasStore.setState({ history, historyIndex: history.length - 1 })
  try { autoSave(serializeScene(useCanvasStore.getState())) } catch { /* storage full or absent */ }
}

// ── Public entry the UI calls. Draws the building, fills it, returns capacity. ──
export function generateAndPlace(brief, generateLayout = sizingSheetLayout, rules = DEFAULT_RULES) {
  return drain(generateSteps(brief, { generateLayout, rules }))
}

const drain = drainSteps   // utils/busyJob.js

/* (gen-lock) Generate as steps: each `yield` is a progress point (0…1) the locked job pauses at (utils/busyJob.js) —
   the store shows the layout as it was and Cancel can stop it there. Nothing is placed until the last step: the whole
   queue goes in with ONE store write (the store's addObject defaults on each object), one undo step. */
function* generateSteps(brief0, { generateLayout = sizingSheetLayout, rules = DEFAULT_RULES, before = null } = {}) {
  const kept = beginOneStep({ group: false })
  before?.()
  const brief = ruleBrief(brief0)
  const { queue, ...picked } = yield* buildQueueSteps(brief, generateLayout, rules)
  yield 0.95
  clearGroup()
  placeQueue(queue)
  stampGenPlaced(queue)
  endOneStep(kept)
  return { ...placedCapacity(brief, rules), ...picked }
}

/* The queue placed with one store write: each object as the store's addObject makes it (its defaults under the
   object's own fields), in queue order. The undo step is written by endOneStep. */
function placeQueue(queue) {
  const s = useCanvasStore.getState()
  const made = queue.map(o => ({ id: nanoid(), layerId: s.activeLayerId, strokeWidth: 1.5, opacity: 1, rotation: 0, noFill: false, ...o }))
  useCanvasStore.setState({ objects: [...s.objects, ...made] })
}

/* Draws the building, then returns every object to place inside it, already
   offset into the building's world position. Shared by the sync and batched
   entries so the two can never drift apart.
 *
 *  `brief.orientation === 'auto'` routes through `pickOrientation` instead
 *  of calling `generateLayout` directly — the manual Horizontal/Vertical
 *  toggle still calls it exactly once, unchanged, so a manual pick costs
 *  no extra work and can't be second-guessed by the auto comparison. Also
 *  returns which orientation was actually used (echoed for a manual pick,
 *  the winner for auto) and, in auto mode, both candidates' totals — the
 *  UI needs these to report the comparison, not just place the winner. */
function* buildQueueSteps(brief, generateLayout, rules = DEFAULT_RULES) {
  const store = useCanvasStore.getState()
  /* the wall clearance is measured from the wall's inner face (BUG 76, wallClear.js): the layout needs the
     wall the building is drawn with (the floor plan default) */
  if (!Number.isFinite(brief.wallThicknessIn)) brief = { ...brief, wallThicknessIn: (store.fpDefaults?.wallThicknessFt ?? 0.25) * 12 }

  /* BUG 65 — remove whatever the LAST Generate click placed before placing
     this one, so a second click replaces the layout instead of stacking an
     exact duplicate on top of it (placeFpObject's own origin is
     deterministic from lengthFt/widthFt alone — an unchanged building size
     regenerates at the identical world position every time). Only ever
     touches a building this SAME generator placed (tracked by id, set at
     the end of this function) — a hand-drawn floor plan is never at risk. */
  store.clearGeneratedLayout()

  /* Layers (utils/layers.js): the standard layers, Building and Columns
     locked, so a drag across the floor never grabs the building. Set before
     anything is placed, so every history entry of this Generate carries them. */
  useCanvasStore.setState({ layers: generatedLayers(useCanvasStore.getState().layers) })

  // 1) Draw the building outline via the store's own floor-plan placer.
  //    It centres the box at world origin and fits the view. It lands on the
  //    active layer, so that is the Building layer for this one call.
  const prevActive = useCanvasStore.getState().activeLayerId
  store.setActiveLayer('building')
  store.placeFpObject({ type: 'fp_rect', widthFt: brief.lengthFt, heightFt: brief.widthFt })
  store.setActiveLayer(prevActive)

  // 2) The building we just placed is the selected object — read its origin.
  const after = useCanvasStore.getState()
  const fp = after.objects.find(o => o.id === after.selectedIds[0])
  const ox = fp ? fp.x : 0
  const oy = fp ? fp.y : 0
  if (fp) after.markGenerated(fp.id)
  yield 0.05

  // 3) Racks through the ONE factory, then the fixtures the brief implies.
  const auto = brief.orientation === 'auto'
  let pick = null
  if (auto) {
    const h = orientationRun(brief, generateLayout, rules, 'horizontal')
    yield 0.4
    pick = pickOf(h, orientationRun(brief, generateLayout, rules, 'vertical'))
    yield 0.75
  }
  const rawPlacements = auto ? pick.placements : generateLayout(brief, rules)
  if (!auto) yield 0.6
  const walked = rawPlacements.map(p => {
    const o = placementToObject(p)
    o.x += ox
    o.y += oy
    return o
  })
  /* No pick face without an aisle (faceReach.js): a pair with one face against a wall or a zone
     already on the floor loses that face's bays there — single beside it, back-to-back elsewhere. */
  const aisleFt = brief.aisleFt ?? rules.mhe?.[brief.mhe || rules.mheDefault || 'reach']?.aisleFt ?? 12.5
  const zones = useCanvasStore.getState().objects.filter(o => typeof o.type === 'string' && o.type.startsWith('zone_')).map(o => ({ x: o.x, y: o.y, w: o.width, h: o.height }))
  yield 0.8
  const faced = fp ? dropUnreachableFaces(walked, { poly: innerOutline(fp, GS), zones, aislePx: aisleFt * GS, gridSize: GS, newId: nanoid }) : walked
  /* Every aisle with a way in (aisleAccess.js): rows that run wall to wall with no cross-aisle leave
     a travel path along a wall; a pocket is opened by its cheapest strip (fewest whole bays). */
  const travelFt = Math.min(brief.travelFt ?? rules.mhe?.[brief.mhe || rules.mheDefault || 'reach']?.travelFt ?? 8, aisleFt)
  const placedIds = new Set(faced.map(r => r.id))
  yield 0.85
  const racks = fp
    ? giveWayIn([...useCanvasStore.getState().objects, ...faced], fp, [...placedIds], { gridSize: GS, travelFt, aisleFt, dir: 1, newId: nanoid, clearIn: wallClearOf(brief) })
      .filter(o => placedIds.has(o.id) || (o.pieceOf && placedIds.has(o.pieceOf)))
    : faced
  // every generated object on its layer (utils/layers.js)
  const queue = parentGenerated(
    [...racks, ...aisleObjectsForRacks(racks), ...generateFixtures(brief, ox, oy)],
    fp?.id,
  ).map(o => ({ ...o, layerId: layerForType(o.type) }))
  yield 0.9
  return {
    queue,
    orientation:     auto ? pick.orientation : (brief.orientation ?? 'horizontal'),
    horizontalTotal:  pick?.horizontalTotal ?? null,
    verticalTotal:    pick?.verticalTotal ?? null,
    horizontalUsable: pick?.horizontalUsable ?? null,
    verticalUsable:   pick?.verticalUsable ?? null,
  }
}

/* Gross and usable capacity of everything now on the canvas, read the same
   way the headline and Column Check read it. */
function placedCapacity(brief, rules, fpId = null) {
  const all = useCanvasStore.getState().objects, own = fpId && buildingsOf(all).find(b => b.id === fpId)
  // (dealer-fixes-a 4) with several buildings: that building's own
  const { gross, usable } = usableCapacity(own ? all.filter(o => !/^rack_/.test(o.type || '') || own.rackIds.has(o.id)) : all,
    { profile: mheProfile(brief.mhe, rules), gridSize: GS, rules })
  return { total: gross, usable }
}

/* Adopt every generated object into the building it was drawn inside.
 *
 *  This is not cosmetic bookkeeping. The store's moveObjects cascades a move
 *  from a floor plan to `parentId` children, and CanvasObjectCore offsets those
 *  same children during the live drag — so an object with no parentId is not
 *  part of the building as far as either is concerned. Without this the
 *  building slides out from under its own racks the moment you drag it, which
 *  is exactly what happened: generation was the one path that placed objects
 *  without the parent stamp that the object library, the drawing tools and the
 *  post-move re-parent in CanvasArea all apply.
 *
 *  No containment test is needed here the way CanvasArea needs one: buildQueue
 *  offsets every object from the building's own origin, so membership is true
 *  by construction rather than by geometry.
 *
 *  The column grid is adopted too, unlike FloatingToolbar and
 *  WarehouseObjectPicker, which both skip it when placing one by hand. That
 *  exclusion does not survive contact with the rest of the app: CanvasArea
 *  re-parents every non-fp object after a move, and a column grid is
 *  selectable, so it adopts the building the first time anyone nudges it.
 *  Leaving generation as the one path that yields an unparented grid would
 *  make an object's parentage depend on whether it had ever been dragged.
 *  The columns are the building's own structure, and checkColumns measures
 *  racks against them — a building that moved without its columns would
 *  silently invalidate every check it feeds.
 */
export function parentGenerated(objects, fpId) {
  if (!fpId) return objects
  return objects.map(o => ({ ...o, parentId: fpId }))
}

/* (gen-lock) Generate under the lock (utils/busyJob.js): the canvas read-only with a progress bar and Cancel over the
   plan; nothing placed until it reaches 100%, then the whole layout at once, one undo step. Cancel or Esc: the layout
   exactly as before → { cancelled: true }. `onProgress` (0…1) follows the bar. `before`: a write made first, inside the
   same undo step (Generate's forklift / wall clearance draft into Project settings). (`batch` is gone: one write.) */
export function generateAndPlaceBatched(brief, { generateLayout = sizingSheetLayout, onProgress, rules = DEFAULT_RULES, before = null } = {}) {
  return runSteps('Generating layout', generateSteps(brief, { generateLayout, rules, before }), onProgress)
}

/* Regenerate racking (generate/regenerate.js, REGENERATE_PLAN.md): the layout's building kept with its zones, text,
   dimensions, layers, elevation types and hand-placed racks; only the generated racks refilled — one Fill racking over
   the building with Generate's settings (`brief`: aisle, MHE, orientation — 'auto' scores both — run length, pallet,
   wall clearance). ONE undo step. Returns { total, usable, orientation, rows, handEdits, editsKnown, … } or null when
   there is no building or nothing fits.
   `before`: a write the run makes first (Generate's forklift / wall clearance draft into Project settings, Project
   settings' own save) — inside the SAME undo step, so one Ctrl+Z brings the racks and those values back together.
   Nothing fits: that write alone is the step. */
export function regenerateRacking(brief, opts = {}) {
  return drain(regenerateSteps(brief, opts))
}
/** (gen-lock) Regenerate under the lock (utils/busyJob.js) — the same result as regenerateRacking, placed at once when
 *  it reaches 100%; Cancel or Esc → { cancelled: true }, the layout exactly as before. */
export function regenerateRackingLocked(brief, opts = {}) {
  return runSteps('Regenerating racking', regenerateSteps(brief, opts), opts.onProgress)
}
function* regenerateSteps(brief, { rules = DEFAULT_RULES, beamIn = 96, before = null } = {}) {
  let start = null
  if (before) {
    const s0 = useCanvasStore.getState()
    start = s0.history.slice(0, s0.historyIndex + 1)
    if (start.length) start[start.length - 1] = snapOf(s0); else start.push(snapOf(s0))
    before()
  }
  const st = useCanvasStore.getState(), fp = regenBuilding(st.objects, st.selectedIds)
  const settings = {
    orientation: brief.orientation || 'auto', beamIn, palletWIn: brief.palletWIn ?? 40, palletDIn: brief.palletDIn ?? 48,
    mhe: brief.mhe || 'reach', aisleFt: brief.aisleFt ?? 10.5, maxRunFt: brief.maxRunFt ?? 150, wallClearIn: brief.wallClearIn ?? 0, levels: brief.levels ?? 4,
  }
  const r = yield* planRegenerateSteps(st.objects, fp, settings, { gridSize: GS, newId: nanoid, elevations: st.elevations })
  yield 0.95
  if (!r) {
    // the write alone, as one step (none when it changed nothing)
    if (start) { if (snapOf(useCanvasStore.getState()) !== start[start.length - 1]) endOneStep(start); else useCanvasStore.setState({ history: start, historyIndex: start.length - 1 }) }
    return null
  }
  const kept = start ? (clearGroup(), start) : beginOneStep()
  skipNextAction()                                     // the Row group passes over it: its rows are being replaced
  // (dealer-fixes-a 4) of several buildings the one regenerated stays selected: Regenerate again is the same building
  useCanvasStore.setState({ objects: r.objects, selectedIds: buildingsOf(r.objects).length ? [fp.id] : [], activeBaySelection: [] })
  endOneStep(kept)
  return { ...placedCapacity(brief, rules, fp.id), ...r.summary, orientation: r.orientation, areaId: r.area.id }
}

// ═══ PHASE-1 STUB ════════════════════════════════════════════════════════════
// Sensible fill only — a "starting layout," never a "maximum." Does not search
// orientation/aisle/cross-aisle; that's the Phase-2 rack-engine.
export function stubGenerateLayout(brief) {
  const {
    lengthFt, widthFt,
    rackType    = 'rack_double_row',
    beamIn      = 96,
    depthIn     = 42,
    levels      = 4,
    aisleFt     = 11,
    wallClearFt = 4,
  } = brief

  const isDouble   = rackType === 'rack_double_row'
  const rowDepthFt = (isDouble ? (2 * depthIn + FLUE_IN) : depthIn) / 12
  const pitchFt    = rowDepthFt + aisleFt

  const upIn        = 3
  const usableLenIn = (lengthFt - 2 * wallClearFt) * 12
  const bays        = Math.max(1, Math.floor((usableLenIn - upIn) / (beamIn + upIn)))

  const placements = []
  for (let yFt = wallClearFt; yFt + rowDepthFt <= widthFt - wallClearFt; yFt += pitchFt) {
    placements.push({
      type: rackType, xFt: wallClearFt, yFt,
      bays, beamIn, depthIn, levels, palletWIn: 40, angle: 0,
    })
  }
  return placements
}
