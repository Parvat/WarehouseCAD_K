import { SELECT_BLUE, selectTint } from '../theme/tokens'
import { Rect, Line, Group } from 'react-konva'
import { equipmentResolver } from '../utils/equipment'
import { SelectionOutline } from './shapes'
import { GapEditMarks } from './GapEdit'   // (dimensions D)
import { RackLabels, FpDimLabels, AisleLabelItem, CrossAisleLabels, FaceAisleLabels, GapDims, DragGapDims, UserDims, DimToolPreview, ColumnClearanceLabels, rackLabelsEligible, AisleLabelView } from './DimensionLabels'
import { laneFaceGaps } from '../generate/laneFaces'   // (rack-round2 1)
import { faceLostMarks, chainShortMarks } from '../generate/coverLost'   // (rack-round3 4); (pb-round5 1) chainShortMarks
import { walkwayInNow } from '../utils/zoneCheck'
import { usePlacement, placedItems } from '../utils/placement'
import { useMemo, useRef, memo } from 'react'
import { aisleLabelBoxes, chipSolids, blockedFaceOps, uprightOps, markOpBoxes } from '../render/labelOps'
import { useColumnCheck } from '../generate/useColumnCheck'
import { BlockedFaceMarks, firstById } from './BlockedFaceMarks'
import { narrowAisleBlocks, blockedKeys } from '../generate/narrowAisles'
import { blockedMarks } from '../utils/blockedBays'   // (panels-simple) Block this bay
import { useDragPreview, previewObjects, withFlue } from './dragPreview'
import { UprightConflictMarks } from './UprightConflictMarks'
import { OversizedBayMarks } from './OversizedBayMarks'
import { LabelOps } from './LabelOps'
import { overlapMarks, overlapOps, overlapDragOps } from '../render/overlapOps'   // (rack-fixes 1)
import { useView } from './live'
import { aisleLabelLayout, labelBlockersOf as columnRectsOf, aisleGapShown } from './hitTest'   // (d2-labels) columns + drawn objects
import { useLabelPrefs } from './labelPrefs'
import { useCanvasStore } from '../store/useCanvasStore'
import { isOff } from '../rules/checkRules'   // (rules)
import { layerShown } from '../utils/layers'
import { useViewPrefs } from '../studio/viewPrefs'   // (dimensions C)
import { labelScale } from '../render/labelSize'
import { useTextSizes, textLz } from '../utils/textSizes'
import { isPiece, withSections, sectionsOf, sectionView } from './sections'
import { useClearanceView } from './clearanceView'
import { ClearanceNumbers } from './ClearanceNumbers'
import { useColumnPick } from './columnPick'
import { useSettledObjects } from './settled'   // (drag-perf-bar)
import { checkMarks } from '../utils/layoutCheck'   // (bom-setups B1) an item marked as OK: its marker hidden
import { problemMarkers, problemMarksOps } from '../render/problemMarks'
import { MezzPartOutline } from './MezzPartOutline'
import { useRowPlaces } from './RackLineLabels'

const FP_TYPES = new Set(['fp_rect', 'fp_l', 'fp_l_mirror', 'fp_t', 'fp_u', 'fp_cross'])
const near = (a, b) => Math.abs(a - b) < 1e-6
/** Is every aisle label, drawn from the shifted layout, exactly the unshifted
 *  one moved by (dx, dy) — same text, same stations? */
function aisleLabelsMoveRigidly(objects, shifted, dx, dy, gridSize) {
  const base = firstById(objects), moved = firstById(shifted)
  for (const a of objects) {
    if (!a || a.type !== 'aisle') continue
    const L0 = aisleLabelLayout(a, [base.get(a.row1Id), base.get(a.row2Id)].filter(Boolean), gridSize, { columns: columnRectsOf(objects, gridSize) })
    const L1 = aisleLabelLayout(moved.get(a.id) || a, [moved.get(a.row1Id), moved.get(a.row2Id)].filter(Boolean), gridSize, { columns: columnRectsOf(shifted, gridSize) })
    if (!L0 || !L1) { if (L0 !== L1) return false; continue }
    if (L0.text !== L1.text || L0.isHoriz !== L1.isHoriz || L0.positions.length !== L1.positions.length) return false
    const along = L0.isHoriz ? dx : dy, across = L0.isHoriz ? dy : dx
    if (!near(L1.gapLo, L0.gapLo + across) || !near(L1.gapHi, L0.gapHi + across) || !near(L1.labelMid, L0.labelMid + across)) return false
    if (!L0.positions.every((q, i) => near(L1.positions[i], q + along))) return false
  }
  return true
}
/* The same column squares as last time while none moved, so an aisle label (memoised on them) redraws only
   when a column it could slide off did. */
function useSteadyColumns(cols) {
  const ref = useRef(cols)
  const a = ref.current
  const same = a === cols || (a.length === cols.length && a.every((c, i) => c.x === cols[i].x && c.y === cols[i].y && c.w === cols[i].w && c.h === cols[i].h))
  if (!same) ref.current = cols
  return ref.current
}
/* What the derived overlays (aisle labels, column-check marks) are drawn from. */
const feedsOverlays = (o) => o && ((typeof o.type === 'string' && o.type.startsWith('rack_')) || o.type === 'aisle' || o.type === 'column_grid' || FP_TYPES.has(o.type))

/* ── Overlays: decoration only, never listens ────────────────────────────────
   The selection outline(s), dimension labels, marquee rect and aisle labels.
   Rendered in their own Layer, above the scene, with listening={false} on
   that Layer — an overlay must never intercept a press meant for an object
   underneath it (that was the ghost/decoy bug class, CANVAS2.md rule 5).
   This is the canvas2 analogue of the SVG engine's CanvasOverlays.jsx.

   Dimension labels (rack/floor-plan) are gated the same way the SVG engine
   gates them — selected only, one per selected object, here filtered out of
   the same `selectedObjects` list SelectionOutline already draws from, so
   there is no second "what's selected" query to drift out of sync. Aisle
   labels are the one exception: always on (subject to `showAisles`),
   independent of selection, so they need the full `objects` list too.

   `part`: drawn in two layers (Canvas2.jsx) with the columns between them — 'marks' (aisle and cross-aisle
   labels, column clearances, X marks, upright flags, oversized bays) under the columns, 'chrome' (selection
   outlines, dimension labels, smart guides, the marquee) over them. Left out: both. */
/** (rack-round2 4) The overlap marks: while dragging, a red outline (2 px) on both racks; after the drop, an X (1.5 px)
 *  inside each covered slot. Its own component, so a zoom redraws only it (the widths are screen px). */
const OverlapMarks = memo(function OverlapMarks({ src: src0, dragging: drag0, gridSize, profile, aisleLz, marks: okMarks = null }) {
  const z = useView().zoom || 1
  const T = useCanvasStore(s => s.elevations)   // (rules) the job's rules: Rack overlap, Push-back depth chain
  /* (rack-round2 5) a zone being placed (its ghost follows the mouse): the racks it would cover show red as it moves */
  const placing = usePlacement(st => st.active)
  const placedZones = useMemo(() => (placing ? placedItems(placing.items, src0, placing.dx, placing.dy).filter(o => typeof o.type === 'string' && o.type.startsWith('zone_')) : null), [placing, src0])
  const src = useMemo(() => (placedZones && placedZones.length ? [...src0, ...placedZones] : src0), [src0, placedZones])
  const dragging = drag0 || !!(placedZones && placedZones.length)
  /* (rack-round2 1) a short face of a rack that is not a beam rack (ENTRY, LOAD, PICK, the arm side, the pick side): red on
     the face and its aisle chip, as a beam aisle's — live while dragging and after the drop */
  const faces = useMemo(() => (profile ? laneFaceGaps(src, { gridSize, profile, walkwayIn: walkwayInNow() }) : []), [src, gridSize, profile])
  /* (rack-round3 4) no red line on the face (its bar stays in its family colour): the positions the short face loses get
     the overlap's red X inside each slot, and its chip is red (a face that loses nothing: the chip alone) */
  const faceOps = useMemo(() => (faces.length ? overlapOps(faceLostMarks(src, { gridSize, profile, faces }), 1.5 / z) : []), [faces, src, gridSize, profile, z])
  // (bom-setups B1) each short face's chip — "9' 9" · needs 10' 6"", on the arrow across its aisle; marked as OK in Check: none
  const chips = useMemo(() => faces.filter(g => !(okMarks && okMarks.has(g.key))).map(g => ({ ...g, level: g.warn ? 2 : 1 })), [faces, okMarks])   // (pb-round 6) a warning amber, an error red
  const solids = useMemo(() => (faces.length ? chipSolids(src, gridSize) : null), [faces.length, src, gridSize])   // (rack-round2 8)
  const marks = useMemo(() => (dragging ? null : overlapMarks(src, gridSize)), [src, gridSize, dragging])
  // (pb-round5 1) a push-back pallet past its chain's back: the same red X inside its slot, live while dragging too
  const chainOps = useMemo(() => (isOff('pbChain', T || undefined) ? [] : overlapOps(chainShortMarks(src, gridSize), 1.5 / z)), [src, gridSize, z, T])
  const moving = useDragPreview(st => st.ids)
  const placeIds = useMemo(() => (placedZones && placedZones.length ? new Set(placedZones.map(o => o.id)) : null), [placedZones])
  const ovOff = isOff('rackOverlap', T || undefined)   // (rules) Rack overlap Off: no X
  const ops = useMemo(() => (ovOff ? [] : dragging ? overlapDragOps(src, gridSize, 2 / z, placeIds || moving || null) : overlapOps(marks, 1.5 / z)), [ovOff, dragging, src, gridSize, marks, z, moving, placeIds])
  return (
    <>
      {ops.length > 0 && <LabelOps ops={ops} name="rack-overlap" fit={false} />}
      {faceOps.length > 0 && <LabelOps ops={faceOps} name="lane-faces" fit={false} />}
      {chainOps.length > 0 && <LabelOps ops={chainOps} name="pb-chain-short" fit={false} />}
      {chips.map((g, i) => <AisleLabelView key={g.rackId + ':' + g.side} L={g} name={'lane-face:' + g.rackId + ':' + g.side} lz={aisleLz} solids={solids} />)}
    </>
  )
})

/** (bom-setups B1) The problem markers the width labels don't carry (render/problemMarks.js): a pallet gate's, a stair's, a
 *  door's dimension arrow with its chip; one chip on an overlap, a column on an upright frame, a rack in a zone. Live from the
 *  previewed layout; an item marked as OK in Check: none. Its own component, so only its inputs redraw it. */
const ProblemMarks = memo(function ProblemMarks({ src, gridSize, profile, uprightHits, marks, T, lz, chipLz }) {
  const list = useMemo(() => problemMarkers(src, { gridSize, profile: profile || undefined, uprightHits, marks, T }), [src, gridSize, profile, uprightHits, marks, T])
  const rows = useRowPlaces(list.length > 0)   // a chip keeps off the row numbers as drawn
  const solids = useMemo(() => (list.length ? [...chipSolids(src, gridSize), ...rows.map(p => ({ x: p.x, y: p.y, w: p.w, h: p.h }))] : null), [list.length, src, gridSize, rows])
  const ops = useMemo(() => problemMarksOps(list, { objects: src, gridSize, profile: profile || undefined, marks, lz, chipLz, solids }), [list, lz, solids, chipLz, src, gridSize, profile, marks])
  return <>{ops.map((m, i) => <LabelOps key={m.key + ':' + i} ops={m.ops} name={'problem-mark:' + m.key + '#' + i} fit={false} />)}</>
})

function OverlaysView({
  selectedObjects, gridSize, marquee, objects = [], showAisles = true, activeWall = null, smartGuides = [],
  showMarks = true, aisleBlocks = [], columns = [], rackConflicts = [], pickBlocks = [], uprightHits = [], part = 'all',
}) {
  const marksPart = part !== 'chrome', chromePart = part !== 'marks'
  /* (drag-perf-bar) the labels and marks wait for the drop: during a drag the marks part draws the layout as it stood
     when the drag began (settled.js) — no per-frame re-derivation; on the drop it draws the dropped layout, exactly what
     it drew before. The chrome part (selection outlines, guides, handles) follows the drag as before. */
  const settledObjects = useSettledObjects(), dragNow = useDragPreview(s => s.dragging), movingIds = useDragPreview(s => s.ids)
  /* a drag that carries everything these overlays come from (a building with all its racks, everything selected) moves
     them rigidly — one group offset, nothing re-derived — so they follow it as before: only the other drags defer */
  const carriesAll = useMemo(() => !!movingIds && objects.every(o => !feedsOverlays(o) || movingIds.has(o.id)), [objects, movingIds])
  const deferMarks = marksPart && !chromePart && dragNow && !carriesAll
  const liveObjects = objects   // (rack-fixes 1) the store's, before the deferral: the overlap marks follow the drag
  /* (dimensions D) the rows a drag moves (a plain drag: its ids and offset; a double row: its live flue drag), the layout as
     they are drawn now — their live gaps (DragGapDims), their own gaps left out meanwhile */
  const flueNow = useDragPreview(s => s.flue), pIds = useDragPreview(s => s.ids), pdx = useDragPreview(s => s.dx), pdy = useDragPreview(s => s.dy)
  const dragLive = useMemo(() => {
    if (flueNow) return { ids: new Set([flueNow.id]), objects: liveObjects.map(o => withFlue(o, flueNow)) }
    if (pIds && (pdx || pdy)) return { ids: pIds, objects: previewObjects(liveObjects, { ids: pIds, dx: pdx, dy: pdy }) }
    return null
  }, [flueNow, pIds, pdx, pdy, liveObjects])
  const dragMoved = dragLive ? dragLive.ids : null
  const userDimsOn = useViewPrefs(s => s.userDims), selIds = useMemo(() => selectedObjects.map(o => o.id), [selectedObjects])
  /* (dimensions D; panel 3) placing rows (the library, a paste, a duplicate): the gap to the nearest row and the wall on the other
     side, live while they follow the mouse (the Split tool shows its own distances) */
  const placing = usePlacement(s => s.active)
  const placeLive = useMemo(() => {
    if (!placing || placing.measure || !placing.items?.some(o => /^rack_/.test(o.type || ''))) return null
    const items = placedItems(placing.items, liveObjects, placing.dx || 0, placing.dy || 0), ids = new Set(items.map(o => o.id))
    return { ids, objects: [...liveObjects.filter(o => !ids.has(o.id)), ...items] }
  }, [placing, liveObjects])
  if (deferMarks) objects = settledObjects
  /* Every label and mark here is DRAWING size (render/labelSize.js): sized by
     the Label size setting, never by the view zoom, so zooming re-renders
     none of it — the stage transform scales it with the racks. */
  const labelSize = useLabelPrefs(s => s.labelSize)
  /* Layers (utils/layers.js): the Aisles layer carries the aisle and
     cross-aisle labels, the Checks layer every mark — X marks, red aisle
     warnings, upright flags, column clearance arrows and labels. Hiding
     Checks only stops the drawing: the check still runs, so capacity and
     usable are unchanged. */
  const layers = useCanvasStore(s => s.layers)
  const aislesOn = marksPart && showAisles && layerShown(layers, 'aisles')
  const marksOn = marksPart && showMarks && layerShown(layers, 'checks')
  const lz = labelScale(labelSize, gridSize)
  // (CLAUDE.md Rule 8 — the CAD text model) each label type at its own real text height (utils/textSizes.js); the marks
  // (blocked faces, upright conflicts, oversized bays) keep the drawing's default label size
  const sizes = useTextSizes(s => s.sizes)
  const aisleLz = textLz('aisle', gridSize, null, sizes), clearLz = textLz('clearance', gridSize, null, sizes)
  /* The aisle width labels are coloured by the aisle's grade (rowAisleLevel — the same function Check layout
     lists it by) against the column check's forklift, while the Checks layer and the markings are on; with
     them off the labels draw plain. Live: the labels already redraw from the drag preview. */
  const { profile: mhe } = useColumnCheck()
  const warnProfile = marksOn ? mhe : null
  /* Overlays DERIVED from object positions (aisle labels, the column-check
     marks) are drawn from `pObjects`: the store's objects with the current
     drag's offset applied (dragPreview.js). A plain drag moves Konva nodes and
     writes the store only on mouseup, so without this they sat at the
     pre-drag layout until the drop — ghosts during a floor-plan or multi-
     select drag. Selection outlines and rack/fp dimension labels are NOT fed
     pObjects: the drag already moves their nodes directly
     (collectDragNodes), and offsetting them here too would move them twice.
     The clearance labels apply the preview themselves (they re-run the aisle
     check on the previewed layout). */
  const ids0 = useDragPreview(s => s.ids), dx0 = useDragPreview(s => s.dx), dy0 = useDragPreview(s => s.dy)
  const ids = deferMarks ? null : ids0, dx = deferMarks ? 0 : dx0, dy = deferMarks ? 0 : dy0
  const dragging = useDragPreview(s => s.dragging), showClearances = useClearanceView(s => s.show)
  /* A drag that carries EVERYTHING these overlays come from — a building
     dragged with all its racks, aisles and columns — moves them rigidly: they
     are drawn once from the store's objects inside a group offset by the
     drag, so a frame moves one group instead of re-deriving every label and
     mark. Any other drag derives them from the previewed objects, and each
     label / mark is its own memoised item, so only those touching a moved
     object redraw. */
  const rigid = useMemo(() => !!ids && objects.every(o => !feedsOverlays(o) || ids.has(o.id)), [objects, ids])
  const shifted = useMemo(() => previewObjects(objects, { ids, dx, dy }), [objects, ids, dx, dy])
  const pObjects = rigid ? objects : shifted
  const byId = useMemo(() => firstById(pObjects), [pObjects])
  const elevations = useCanvasStore(s => s.elevations)
  const marks = useMemo(() => checkMarks(elevations), [elevations])   // (bom-setups B1)
  /* The X marks: a column's (in the rack, in a pick zone) and a face with less than the pick width in front of it
     (narrowAisles.js — a rack-to-rack aisle, or a zone / the wall) — the same mark, the same loss off usable. */
  const xMarks = useMemo(() => {
    const cols0 = pickBlocks.length ? [...rackConflicts, ...pickBlocks] : rackConflicts
    // (panels-simple) a blocked bay: the same X on each of its positions
    const blocked = blockedMarks(pObjects), cols = blocked.length ? [...cols0, ...blocked] : cols0
    if (!marksOn) return cols
    const narrow = narrowAisleBlocks(pObjects, { profile: mhe, gridSize, already: blockedKeys({ rackConflicts, pickBlocks }), elevations })
    return narrow.length ? [...cols, ...narrow] : cols
  }, [rackConflicts, pickBlocks, pObjects, mhe, gridSize, marksOn, elevations])
  /* (rack-fixes 1) two racks overlapping where one is not a beam rack (a drive-in on a selective, two flow racks …): a red X
     on each position of either the other covers, from the previewed layout — while dragging and after the drop */
  const overlapSrc = useMemo(() => (marksOn ? previewObjects(liveObjects, { ids: ids0, dx: dx0, dy: dy0 }) : null), [marksOn, liveObjects, ids0, dx0, dy0])
  /* (rack-round2 4) while dragging: a red outline on both racks only; after the drop: an X, 1.5 px, inside each covered
     slot (never bigger than it) */
  const dragNowMarks = !!ids0
  /* The marks sit on their rack (spin(obj)), so moving the rack and moving the
     group are the same drawing. Aisle labels round a measured gap to a label
     and pick label stations by length, so a shifted layout can, at a float
     boundary, read differently: they ride the group only while every label
     is exactly the unshifted one moved by the drag, and otherwise are drawn
     from the shifted layout — exactly what was drawn before. */
  const aisleRigid = useMemo(() => rigid && aislesOn && aisleLabelsMoveRigidly(objects, shifted, dx, dy, gridSize), [rigid, aislesOn, objects, shifted, dx, dy, gridSize])
  const aisleSrc = aisleRigid || !rigid ? pObjects : shifted
  const aisleById = aisleSrc === pObjects ? byId : firstById(aisleSrc)
  // only the aisles whose label is shown: never across a section edge unless a real aisle, never open floor (hitTest.js gapShown)
  const gapR = useMemo(() => equipmentResolver(aisleSrc, mhe), [aisleSrc, mhe])
  /* (rack-round2 4) nothing left behind: while the marks wait for the drop (deferMarks — drawn from the layout as the drag
     began), what belongs to a rack being moved is not drawn at its old place — its X marks, its flags, its oversized bays,
     the aisle widths beside it; they come back, measured anew, on the drop */
  const gone = deferMarks && (ids0 || dragMoved) ? (ids0 || dragMoved) : null   // (dimensions D) a double row's flue drag too
  const notMoving = (id) => !gone || !gone.has(id)
  // memoised: the drag re-renders this every frame, and a new list would redraw every mark (drag-perf)
  const xMarksShown = useMemo(() => (gone ? xMarks.filter(c => !gone.has(c.rackId)) : xMarks), [gone, xMarks])
  const uprightShown = useMemo(() => (gone ? uprightHits.filter(c => !gone.has(c.rackId)) : uprightHits), [gone, uprightHits])
  /* (drag-clean 2) the red X marks and orange upright flags as drawn: a flue value (which may sit over its own pair) slides off them */
  const xBoxes = useMemo(() => {
    if (!marksOn || !(xMarksShown.length || uprightShown.length)) return EMPTY_MARKS
    const by = firstById(pObjects)
    return markOpBoxes([...xMarksShown.flatMap(c => (by.get(c.rackId) ? blockedFaceOps(c, by.get(c.rackId), gridSize, lz) : [])), ...uprightShown.flatMap(h => uprightOps(h, by.get(h.rackId), gridSize, lz))])
  }, [marksOn, xMarksShown, uprightShown, pObjects, gridSize, lz])
  /* (dimensions C) the problem chips' boxes (as ProblemMarks draws them): the gap values keep off them */
  // (laid out as ProblemMarks lays them: clear of the racks, walls, columns and the row numbers)
  const markRows = useRowPlaces(!!overlapSrc)
  const markBoxes = useMemo(() => {
    if (!overlapSrc) return EMPTY_MARKS
    const list = problemMarkers(overlapSrc, { gridSize, profile: mhe || undefined, uprightHits: uprightShown, marks, T: elevations })
    if (!list.length) return EMPTY_MARKS
    const solids = [...chipSolids(overlapSrc, gridSize), ...markRows.map(p => ({ x: p.x, y: p.y, w: p.w, h: p.h }))]
    return problemMarksOps(list, { objects: overlapSrc, gridSize, profile: mhe || undefined, marks, lz: aisleLz, chipLz: clearLz, solids }).flatMap(m => m.ops || []).filter(q => q.op === 'rect').map(q => ({ x: q.x, y: q.y, w: q.w, h: q.h }))
  }, [overlapSrc, gridSize, mhe, uprightShown, marks, elevations, aisleLz, clearLz, markRows])
  const aisles = useMemo(() => (aislesOn ? aisleSrc.filter(o => o.type === 'aisle' && notMoving(o.row1Id) && notMoving(o.row2Id) && aisleGapShown(o, aisleSrc, gridSize, gapR.pair(o.row1Id, o.row2Id))) : []), [aislesOn, aisleSrc, gridSize, gapR, gone])   // eslint-disable-line react-hooks/exhaustive-deps
  // the column squares the aisle labels slide off (hitTest.js aisleLabelStation) — from the same layout as the labels
  const aisleCols = useSteadyColumns(aislesOn ? columnRectsOf(aisleSrc, gridSize) : EMPTY_COLS)
  /* The aisle width labels' boxes exactly where they are drawn (the aisle labels from aisleSrc, riding the
     drag offset while rigid; the cross-aisle labels from the shifted layout): a column clearance label keeps
     clear of them — the aisle width label has priority. */
  // the clearance labels keep clear of the aisle labels whenever both are drawn — the clearances now draw
  // whenever the aisle labels do (not only with the Checks layer)
  const on = aislesOn
  const ownBoxes = useMemo(() => (on ? aisleLabelBoxes(aisleSrc, gridSize, labelSize, { cross: false, profile: warnProfile }) : []), [on, aisleSrc, gridSize, labelSize, warnProfile, sizes])
  const crossBoxes = useMemo(() => (on ? aisleLabelBoxes(shifted, gridSize, labelSize, { aisles: false, profile: warnProfile }) : []), [on, shifted, gridSize, labelSize, warnProfile, sizes])
  const avoid = useMemo(() => {
    const ox = aisleRigid ? dx : 0, oy = aisleRigid ? dy : 0
    return [...(ox || oy ? ownBoxes.map(r => ({ ...r, x: r.x + ox, y: r.y + oy })) : ownBoxes), ...crossBoxes]
  }, [ownBoxes, crossBoxes, aisleRigid, dx, dy])
  /* (PP) your own dimensions keep clear of every other label: the cross-aisle values and the problem chips here; UserDims adds
     the aisle and gap values as drawn, the row numbers, the doors and text */
  const dimLabels = useMemo(() => [...crossBoxes, ...markBoxes], [crossBoxes, markBoxes])
  /* One selection rule (STUDIO.md §7): rows selected — the 2px outline; bays picked — their rows (whole sections)
     outlined thin and dashed. The dimension labels: one row (one section — sections.js, drawn as one rack) shows its
     own; several rows show none (the selection bar carries the count). */
  const activeBaySelection = useCanvasStore(s => s.activeBaySelection)
  const bayLevel = !!(activeBaySelection && activeBaySelection.length) || selectedObjects.some(o => o.activeBayIdx != null && isPiece(o))
  /* a column picked out of its grid (columnPick.js): that column is outlined, not the grid */
  const colPick = useColumnPick(s => s.pick), colShow = useColumnPick(s => s.show), colExtra = useColumnPick(s => s.extra), colLevel = useColumnPick(s => s.level)
  const onlyCol = colPick && selectedObjects.length === 1 && selectedObjects[0].id === colPick.gridId ? colPick : null
  const outlined = useMemo(() => {
    /* (round 4, item D; design/columns.png panel 2) a row or a line: one box round its columns */
    if (onlyCol && (colLevel === 'row' || colLevel === 'line')) {
      const all = [onlyCol, ...colExtra], p = gridSize / 6, x0 = Math.min(...all.map(c => c.x)) - p, y0 = Math.min(...all.map(c => c.y)) - p
      return [{ id: onlyCol.gridId + ':' + colLevel, type: 'column', x: x0, y: y0, width: Math.max(...all.map(c => c.x + c.w)) + p - x0, height: Math.max(...all.map(c => c.y + c.h)) + p - y0 }]
    }
    if (onlyCol) return [onlyCol, ...colExtra].map((c, i) => ({ id: c.gridId + (i ? ':' + i : ''), type: 'column', x: c.x, y: c.y, width: c.w, height: c.h }))
    // a section draws its own selected look (SectionShape.jsx)
    // (PP) an aisle selected: no box over the aisle — its dimension's line drawn thicker (DimensionLabels.jsx AisleLabel)
    if (!bayLevel) return selectedObjects.filter(o => o.type !== 'section_area' && o.type !== 'aisle')
    const ids = withSections(objects, selectedObjects.map(o => o.id), gridSize)
    return objects.filter(o => ids.includes(o.id))
  }, [bayLevel, selectedObjects, objects, gridSize, onlyCol, colExtra, colLevel])
  const equipR = useMemo(() => equipmentResolver(objects, warnProfile), [objects, warnProfile])
  const rackSel = selectedObjects.filter(o => rackLabelsEligible(o.type))
  const labelled = useMemo(() => {
    const secs = sectionsOf(objects, rackSel.map(o => o.id), gridSize)
    if (secs.length !== 1) return []
    return secs[0].length > 1 ? [sectionView(objects, withSections(objects, secs[0], gridSize), gridSize)].filter(Boolean) : rackSel.filter(o => o.id === secs[0][0])
  }, [objects, rackSel.map(o => o.id).join('|'), gridSize])   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {chromePart && outlined.map(o => <SelectionOutline key={o.id} obj={o} gridSize={gridSize} objects={objects} dashed={bayLevel && isPiece(o)} />)}
      {chromePart && labelled.map(o => <RackLabels key={'rl:' + o.id} obj={o} zoom={textLz('aisle', gridSize, null, sizes, 11)} gridSize={gridSize} />)}
      {chromePart && selectedObjects.map(o => (FP_TYPES.has(o.type) && o.fpVerts)
        ? <FpDimLabels key={'fp:' + o.id} obj={o} zoom={textLz('building', gridSize, o.labelSizeIn, sizes)} gridSize={gridSize}
            activeWallIdx={activeWall && activeWall.objId === o.id ? activeWall.wallIdx : null} /> : null)}
      {/* (a section's size is on its tag — SectionNames.jsx; no dimension labels along its edges) */}
      <Group x={aisleRigid ? dx : 0} y={aisleRigid ? dy : 0} listening={false}>
      {/* each label graded against its own rows' equipment, resolved on the whole layout (its sections — utils/equipment.js):
          a label is drawn from its two rows alone, which hold no section */}
      {aisles.map(a => <AisleLabelItem key={'ai:' + a.id} aisle={a} row1={aisleById.get(a.row1Id)} row2={aisleById.get(a.row2Id)} lz={textLz('aisle', gridSize, a.labelSizeIn, sizes)} gridSize={gridSize} profile={warnProfile && equipR.pair(a.row1Id, a.row2Id)} columns={aisleCols} marks={marks} selected={selIds.includes(a.id)} />)}
      </Group>
      {/* one width label per cross-aisle; few, so drawn from the previewed layout every drag frame */}
      {aislesOn && <CrossAisleLabels objects={shifted} lz={aisleLz} gridSize={gridSize} profile={warnProfile} marks={marks} />}
      {aislesOn && !gone && <FaceAisleLabels objects={shifted} lz={aisleLz} gridSize={gridSize} profile={warnProfile} marks={marks} />}
      {/* (dimensions B) a wall to the first and last rows, the flues */}
      {aislesOn && <GapDims objects={shifted} lz={aisleLz} gridSize={gridSize} avoid={avoid} skip={dragMoved} marks={markBoxes} flueAvoid={xBoxes} />}
      {/* (dimensions D; panel 2) dragging rows: the gaps on both sides, live; a faint outline where they were */}
      {aislesOn && placeLive ? <DragGapDims objects={placeLive.objects} before={null} ids={placeLive.ids} lz={aisleLz} gridSize={gridSize} /> : null}
      {aislesOn && dragLive ? <DragGapDims objects={dragLive.objects} before={liveObjects} ids={dragLive.ids} lz={aisleLz} gridSize={gridSize} /> : null}
      {/* (dimensions E) your own dimensions — the Notes layer, the View card's Your dimensions */}
      {marksPart && userDimsOn && layerShown(layers, 'notes') && <UserDims objects={liveObjects} lz={aisleLz} gridSize={gridSize} selectedIds={selIds} labels={dimLabels} />}
      {marksPart && <DimToolPreview objects={liveObjects} lz={aisleLz} gridSize={gridSize} labels={dimLabels} />}
      {/* (dimensions D) while a gap is typed: the rows that will move */}
      {marksPart && <GapEditMarks />}
      {/* the Checks layer: clearance arrows and distances, red "under travel"
          marks and aisle shading, X marks, upright flags, oversized bays */}
      {/* a column in an aisle shows its clear distance on both sides whenever the aisle labels are shown (or
          the Checks layer is); the red "pinched" shade is a check mark — only with the Checks layer */}
      {/* the red under-travel warnings (and the pinched shade): always, as checks; the grey clearance numbers: only while
          the View card's Column clearances is on, on every column (col-bubbles round) — faded in place (clearanceView.js,
          ClearanceNumbers) */}
      {(marksOn || aislesOn) && <ColumnClearanceLabels aisleBlocks={aisleBlocks} columns={columns} objects={objects} lz={clearLz} gridSize={gridSize} avoid={avoid} showLabels={false} warnings={marksOn} />}
      {/* (doors-edit fixes) in the marks layer only — it was drawn in both layers, every number twice over itself */}
      {marksPart && showClearances && <ClearanceNumbers aisleBlocks={aisleBlocks} columns={columns} objects={objects} lz={clearLz} gridSize={gridSize} avoid={avoid} selectedObjects={selectedObjects} dragging={dragging} show={showClearances} column={onlyCol} columnShow={colShow} />}
      <Group x={rigid ? dx : 0} y={rigid ? dy : 0} listening={false}>
      {marksOn && <BlockedFaceMarks rackConflicts={xMarksShown} objects={pObjects} gridSize={gridSize} lz={lz} />}
      {marksOn && <UprightConflictMarks uprightHits={uprightShown} objects={pObjects} gridSize={gridSize} lz={lz} />}
      {marksOn && <OversizedBayMarks objects={pObjects} gridSize={gridSize} lz={lz} skip={gone} />}
      </Group>
      {/* (rack-fixes 1) drawn from the live preview (never deferred, never in the rigid group: already moved) */}
      {overlapSrc && <OverlapMarks src={overlapSrc} dragging={dragNowMarks} gridSize={gridSize} profile={mhe} aisleLz={aisleLz} marks={marks} />}
      {overlapSrc && !dragNowMarks && <ProblemMarks src={overlapSrc} gridSize={gridSize} profile={mhe} uprightHits={uprightShown} marks={marks} T={elevations} lz={aisleLz} chipLz={clearLz} />}
      {/* (bom-setups B2) a pallet gate or a stair picked from Check (or pressed on the plan): its own outline */}
      {chromePart && <MezzPartOutline objects={objects} gridSize={gridSize} selectedIds={selectedObjects.map(o => o.id)} />}
      {/* Smart-guide alignment lines, live during a plain object drag —
          CanvasArea's own colours (wall/column snaps purple, object-to-
          object snaps green) and dash, ported. Stroke width is a plain
          literal with strokeScaleEnabled, matching every other piece of
          canvas2 chrome (BUG 20's lesson) rather than SVG's raw /zoom. */}
      {chromePart && smartGuides.map((g, i) => {
        const color = g.isWall ? '#a78bfa' : '#22c55e'
        const sw = g.isWall ? 1.5 : 1
        const points = g.axis === 'x' ? [g.val, g.from, g.val, g.to] : [g.from, g.val, g.to, g.val]
        return (
          <Line key={i} points={points} name={g.section ? 'section-snap-guide' : undefined}
            stroke={color} strokeWidth={sw} dash={[6, 3]} opacity={0.9}
            strokeScaleEnabled={false} perfectDrawEnabled={false}
            shadowForStrokeEnabled={false} listening={false} />
        )
      })}
      {chromePart && marquee && (
        <Rect
          x={marquee.x} y={marquee.y} width={marquee.width} height={marquee.height}
          fill={selectTint(0.10)} stroke={SELECT_BLUE} strokeWidth={1}
          dash={[4, 3]} strokeScaleEnabled={false} listening={false}
        />
      )}
    </>
  )
}

const EMPTY_MARKS = []   // (dimensions C)
const EMPTY_COLS = []


export const Overlays = memo(OverlaysView)
