import { setDragPreview, clearDragPreview, setDragging, setFluePreview, useDragPreview } from './dragPreview'
import { textOwnsKey } from '../utils/typing'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { setSmartGuides } from './SmartGuideLines'   // (gen-lock)
const NO_GUIDES = []
import Konva from 'konva'
import { hitTest, hitTestBay, fpWallHitTest, boundsOf, worldBoundsOf, stackAt, heldBuilding } from './hitTest'
import { handleHitTest, cursorForHandle, hasResizeHandles, objHasResizeHandles } from './handleGeometry'
import { recordsMoved } from '../generate/rackingArea'   // (dealer-fixes-a 2)
import { finishAreaResize } from '../utils/rackingAreaTool'
import { bayHalfAt, setFlueHover } from '../utils/baySides'
import { useZoneEdit } from './ZoneEdit'
import { clampResizeUpdates, clampDragDelta } from '../utils/floorClamp'
import { syncHandleOverlayNode } from './ResizeHandlesOverlay'
import { computeGroupOutline, groupRotateHandleHitTest, applyGroupRotation } from './groupRotate'
import { computeFpRotateHandle, fpRotateHandleHitTest, applyFpRotation } from './fpRotate'
import { resizeText, resizeCircle, snapPoint, useShapePoint, clearShapePoint, mergedOnNeighbour, useLengthEdit } from '../utils/drawTool'
import { laneEngineOn, laneResize } from '../racks/laneEngine'   // (r3-drive-in)
import { cantResize } from '../racks/cantilever'   // (r6-cantilever)
import { shelfResize } from '../racks/shelving'   // (r7-shelving)
import { cartonResize } from '../racks/cartonFlow'   // (r8-carton-flow)
import { mezzPartAt, moveOnEdge } from '../racks/mezzanine'   // (r9-mezzanine)
import { snapToGrid, objectContains, applyResize, applyFpWallDrag, getObjectBounds, getFpWallSegments, getWallDragAxis } from '../utils/canvas'
import { PORTED_RACK_TYPES } from '../render/rackOps'
import { computeSmartGuides, shownGuides } from './smartGuides'
import { zoneResizeBox, snapOffKey } from './zoneResizeSnap'
import { computeLiveFlue, resolveFlueBase, flueCommitFields, flueDragCentre, flueDragPlacement } from './liveFlue'
import { usePlacement, movePlacement, commitPlacement } from '../utils/placement'
import { snapOneColumn } from '../utils/oneColumn'   // (dealer-fixes-a, round 3, item 2)
import { rebuildAisles } from '../utils/aisleRebuild'
import { nanoid } from 'nanoid'
import { inlineSnap, planInlineDrop, applyJoin } from './inlineSnap'
import { pickableIn, selectableIn, snapTargets, isPickable, isSelectable } from '../utils/layers'
import { pickedOnPlan, useViewPrefs } from '../studio/viewPrefs'
import { useLayoutCheck } from '../utils/layoutCheck'
import { setRightPanel } from '../utils/rightPanel'
import { usePanel } from '../studio/panel/panelStore'   // (panels-simple) the problem list stays open on a floor click
import { groupDragFor, skipNextAction, groupRowsNow } from '../utils/rowGroupTool'
import { lockToAxis } from '../utils/rowGroup'
import { clearIssueHighlight } from '../utils/layoutCheck'
import {
  nextSelection, normalizeRect, objectsInMarquee, movedEnough, MOVE_THRESHOLD,
  movedIdsFor, objectCentre, isFloorPlan, isMarqueeExcluded, bayEntriesInMarquee, inBayMode, toggleBaySelection, setStickyBayMode, isStickyBayMode, bayForClick,
} from './selection'
import { useCanvasStore } from '../store/useCanvasStore'
import { TOOLS } from '../constants'
import { isBayRack, selectionLevel, pickedBays, bayOwners, selectRows, selectBays, toggleBay, kindOf, selectionKind } from './selectionLevel'
import { isDoor } from '../utils/doorTool'
import { doorAtPoint } from '../render/doorAnnot'
import { textLz } from '../utils/textSizes'
import { predictClick, setHoverTarget, clearHoverTarget } from './hoverTarget'
import { isPlainTool } from '../utils/homeTool'
import { innerOutline } from '../utils/floorGeom'
import { sectionIds, withSections } from './sections'
import { setAreaHover } from './areaHover'
import { columnAt, clickColumn, pickedColumn, toggleColumn, columnsInBox, pickColumns, pickedColumns, useColumnPick, columnLevel, columnsOfLevel } from './columnPick'
import { removeColumns } from '../utils/gridJoin'
import { oneColumn } from '../utils/oneColumn'
import { startPlacement, cancelPlacement as cancelPlacing } from '../utils/placement'
import { lineIndexOf, dragLine, endLineDrag, abandonLineDrag, useColumnLine } from './columnLines'
import { gapSpotAt, userDimAt } from './gapSpots'   // (dimensions D, E)
import { useGapEdit } from './GapEdit'
import { onLabel, polygonOf, movePoint, sectionAt } from '../utils/sectionAreas'
import { membersOf, clampSectionMove, clampSectionBox, clampSectionPoint } from '../utils/sectionEdit'
import { sectionSnapLines, snapSectionEdges, sectionBox, SECTION_SNAP_PX } from '../utils/sectionSnap'
import { useSectionRename } from './sectionTool'
import { POINT_HANDLE_PX } from './SectionShape'
import { isPointShape, pointAt, sideAt, movePointTo, moveSideBy, isDrawn, drawnHit, shapePoints, elbowBendAt, elbowBendTo, lengthLabelAt, lengthFs, onLengthLabel, endHandlePts } from '../render/drawnShapes'
import { fpHandleHit, applyFpCornerDrag } from './fpHandles'
import { fpDimHit, useDimEdit } from './FpDimEdit'
import { legendHit } from '../utils/sectionLegend'
import { legendShown } from './SectionLegend'
import { bubbleAt, chainAt, gridLineAt } from './ColumnGridAnnot'
import { useChainEdit } from './ColumnChainEdit'
import { doorGapAt } from './DoorAnnot'
import { doorWall, spanOf, doorsOnWall, doorPlaced } from '../utils/doorWall'
import { useDoorGapEdit } from './DoorGapEdit'
import { startDragBay, dragBayConsumed, releaseDragBay, setChainHover, dropDragBay } from './DragBay'
import { notify } from '../utils/notice'
/* (col-bubbles fix) a gridline press or drag on a locked Columns layer: nothing moves — it says why */
const COLS_LOCKED = 'The Columns layer is locked — unlock it (the padlock in the column grid card, or Ctrl+L) to move gridlines.'
import { useLabelPrefs } from './labelPrefs'
import { labelScale } from '../render/labelSize'
import { afterBuildingResize } from '../utils/buildingResize'
import { afterSectionResize } from '../utils/sectionShrink'
import { crossAisleAt, useCrossAislePick, clearCrossAislePick, snapMove, bayPitch, runsAt, moveCrossAisle } from '../utils/crossAisleTool'
import { tunnelAt, useTunnelPick, clearTunnelPick, tunnelRange, tunnelPitch, moveTunnel } from '../utils/tunnel'
import { zoomAtPoint, wheelFactor, screenToWorld, fitView, worldBounds } from './viewport'
import { fitInset } from '../studio/fitInset'
import { stackHintAfterClick, hideStackHint } from './StackHint'   // (stacking)
import { nearTargets } from './snapIndex'   // (drag-perf-bar)
import { liftDragNodes, dropLift } from './dragLift'   // (gen-lock)
import { autoOn } from '../rules/checkRules'   // (rules D)

/* Beam/lane racks whose applyResize branch handles its own snapping
   internally (bay/tower/lane counts, not raw pixels) — ported verbatim from
   CanvasArea.jsx's own SNAP_FREE set. Note the asymmetry is real, not an
   oversight: rack_drive_in/through/pushback DO get grid-snapped dx/dy before
   applyResize sees it, rack_pallet_flow does not. */
const SNAP_FREE = new Set(['rack_row', 'rack_double_row', 'rack_pallet_flow', 'rack_cantilever'])

/* Matches hitTest.js's own FP_SET — kept as a separate literal rather than
   exported/imported because it is a two-line constant and importing it would
   be the only reason to change hitTest.js's own export surface. */
const FP_SET_INPUT = new Set(['fp_rect', 'fp_l', 'fp_t', 'fp_u', 'fp_cross', 'fp_l_mirror'])

/* Only the LEFT button may drag an object. Konva allows the middle button by
   default, which turned every middle-drag-to-pan that happened to start over a
   rack into a move of that rack. */
Konva.dragButtons = [0]

/* A blank project's starting zoom, once there is nothing yet to fit to. Not
   the store's own raw default (zoom 1) — that is tuned for the SVG canvas's
   close-up drawing scale and shows barely ~35ft across on this grid
   (40px = 1ft). This is well short of the whole-building 7% dealers work at
   (CANVAS2.md rule 7) on purpose: an empty sheet needs room to START drawing
   in, not a view already zoomed for a building that does not exist yet. */
const EMPTY_CANVAS_ZOOM = 0.15

/* ── Input/interaction orchestration ─────────────────────────────────────────
   Everything that decides what a press/move/release DOES: pan, marquee,
   object drag, and the one geometry-based pick (hitTest) that drives both
   selection and drag arming (CANVAS2_BUGLOG BUG 4 — Konva's own
   draggable/dragstart ran a second, independent hit-test that could disagree
   with this one, so it is gone; object nodes carry no event props at all and
   are pure paint).

   This hook owns no Stage/Layer JSX — that is Canvas2.jsx's job (mounting).
   It is handed the live view (a ref, pushed to the Stage imperatively per
   CANVAS2.md rule 6) and a setter for it, and returns the handlers Canvas2.jsx
   wires onto the Stage plus the cursor/marquee state those gestures drive. */
/** The bay of rack `r` along its run under world point `w` — the pointer held inside the rack (across: at `from`'s
 *  place), so a run drag that leaves the row still reads the bay it is level with. null on an upright. */
function bayAlongRun(r, w, from, gridSize) {
  const t = ((r.rotation || 0) * Math.PI) / 180, cx = r.x + r.width / 2, cy = r.y + r.height / 2, c = Math.cos(t), sn = Math.sin(t)
  const loc = (p) => ({ x: cx + (p.x - cx) * c + (p.y - cy) * sn, y: cy - (p.x - cx) * sn + (p.y - cy) * c })
  const lw = loc(w), lf = loc(from), up = ((r.uprightWidth || 3) / 12) * gridSize
  const lx = Math.max(r.x + up * 1.01, Math.min(r.x + r.width - up * 1.01, lw.x)), ly = Math.max(r.y, Math.min(r.y + r.height, lf.y))
  const wx = cx + (lx - cx) * c - (ly - cy) * sn, wy = cy + (lx - cx) * sn + (ly - cy) * c
  return hitTestBay(r, wx, wy, gridSize)
}

export function useCanvasInteraction({
  stageRef, view, setView, size, objects, dblClickFitEnabled = false,
}) {
  const [cursor, setCursor] = useState('default')
  const [marquee, setMarquee] = useState(null)
  // (gen-lock) the snap guides are drawn on their own layer from their own store (SmartGuideLines.jsx), not from here
  const smartGuides = NO_GUIDES

  const spaceDown = useRef(false)
  useEffect(() => {
    /* a space typed into a field is text, not the pan key (utils/typing.js) */
    const down = e => { if (e.code === 'Space' && !textOwnsKey(e)) { spaceDown.current = true; setCursor('grab') } }
    const up   = e => { if (e.code === 'Space') { spaceDown.current = false; setCursor('default') } }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [])

  const pan = useRef(null)
  /* A click that picked nothing under it by its press: `t` the building whose floor it was on ({ fp }), a locked column
     ({ column }), or nothing (outside every building: the selection clears). */
  const clickOn = (t) => {
    const st = useCanvasStore.getState()
    setStickyBayMode(false)
    // a click on the floor (a section's too) or on empty canvas closes the Check card: back to Properties, like the other cards (fixes-x)
    if (useLayoutCheck.getState().open && !usePanel.getState().open) { useLayoutCheck.getState().close(); if (useViewPrefs.getState().card !== 'generate') setRightPanel({ tab: 'properties' }) }
    if (t && t.column) { pickedOnPlan(); clickColumn(useCanvasStore, t.column); return }
    // a section's empty area: the section (STUDIO.md §7a Sections)
    if (t && t.section && st.objects.some(o => o.id === t.section)) { pickedOnPlan(); st.selectObject(t.section, false); st.setActiveWall(null); return }
    if (t && t.fp && st.objects.some(o => o.id === t.fp)) { pickedOnPlan(); selectRows(useCanvasStore, [t.fp]); st.setActiveWall(null); return }
    if (st.selectedIds.length || st.activeBaySelection?.length) st.clearSelection()
    st.setActiveWall(null)
  }
  /* A Shift+click on `hitId` at world point `from` (the release of a Shift+press that never moved). */
  const shiftClick = (hitId, from) => {
    const st = useCanvasStore.getState()
    const hit = st.objects.find(o => o.id === hitId)
    /* never mixed (STUDIO.md §7a Levels): rows with bays, or the building or a column with anything — other kinds
       (racks, zones, doors, text) mix */
    /* (dealer-fixes-a 3) Shift+click on a column: one more column, or one less */
    if (hit && hit.type === 'column_grid' && !hit.single && (!st.selectedIds.length || pickedColumn(st))) {
      const col = columnAt(st.objects, st.layers, from.x, from.y, view.current.zoom, st.gridSize || 40)
      if (col) { pickedOnPlan(); toggleColumn(useCanvasStore, col); return }
    }
    const cur = selectionKind(st), k = kindOf(hit), alone = (x) => x === 'building' || x === 'column'
    if (cur && cur !== 'bays' && cur !== k && (alone(cur) || alone(k))) { /* never mixed */ }
    else if (cur === 'column' && k === 'column') { /* one column, never with others */ }
    else if (selectionLevel(st) === 'bays') {
      const bay = isBayRack(hit) ? hitTestBay(hit, from.x, from.y, st.gridSize) : null
      if (bay != null) toggleBay(useCanvasStore, { objId: hit.id, bayIdx: bay, side: bayHalfAt(hit, from.x, from.y, st.gridSize) })
    } else if (isBayRack(hit)) {
      pickedOnPlan()
      const sec = sectionIds(st.objects, hit.id, st.gridSize || 40)
      const on = sec.every(id => st.selectedIds.includes(id))
      selectRows(useCanvasStore, on ? st.selectedIds.filter(id => !sec.includes(id)) : [...st.selectedIds, ...sec])
    } else {
      selectFromHit(hitId, true, from)
    }
  }
  const objDrag = useRef(null)
  /* (dimensions D) Esc while objects are dragged: everything back where it was — the dragged nodes to their rest, the preview
     and the guides gone, nothing written; the release then does nothing (capture: before the app's own Esc) */
  useEffect(() => {
    const esc = (e) => {
      if (e.key !== 'Escape') return
      const d = objDrag.current
      if (!d || !d.moved) return
      e.preventDefault(); e.stopImmediatePropagation()
      for (const n of d.nodes || []) n.node.position({ x: n.rest.x, y: n.rest.y })
      objDrag.current = null
      dropLift(); clearDragPreview(); setSmartGuides([]); setDragging(false)
      stageRef.current?.batchDraw()
    }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const marqueeRef = useRef(null)
  const bayRun = useRef(null)   // a drag along a row whose bays are picked: { rackId, from (world), start, side, moved }
  const resizeDrag = useRef(null)
  const groupRotateDrag = useRef(null)
  const fpRotateDrag = useRef(null)
  const sectionPoint = useRef(null)   // a custom-shape section's point being dragged: { id, i, orig }
  const shapeEdit = useRef(null)      // (d1-fixes) a polyline's / polygon's point or side being dragged: { id, kind, i, orig, from }
  const colLine = useRef(null)   // a column's line being dragged: { g0, col, from (world), sx, sy, axis, i, again }
  const crossDrag = useRef(null)   // a cross-aisle pressed (crossAisleTool.js): { c, from (world), d (bays) }
  const dimDrag = useRef(null)     // (dimensions E) your own dimension's line pressed: { id, from (world), x0, y0, axis, moved }
  const tunnelDrag = useRef(null)  // a tunnel pressed (utils/tunnel.js): { t, from (world), d (bays) }
  const dimClick = useRef(null)    // a building's dimension label pressed (FpDimEdit.jsx): { fpId, wallIdx } — opened on the release

  /* ── selection, from our own geometry pick ────────────────────────────── */
  /* Selection AND bay pick, from a world point and a hit id already decided by
     hitTest/hitTestBay — geometry, not Konva's scene graph (CANVAS2.md rule
     4). No Konva event is needed here any more: hitId came from our own
     picking, so there is nothing left to read off `e`. */
  const selectFromHit = (hitId, shiftKey, world) => {
    if (!shiftKey) setStickyBayMode(false)   // a plain click ends bay-by-bay editing
    pickedOnPlan()                            // the Generate card closes on a pick (studio/viewPrefs.js)
    const st = useCanvasStore.getState()
    // (stacking) 2 or more objects stacked under the click: the hint "Tab for the next one under here" (StackHint.jsx)
    if (!shiftKey && hitId) stackHintAfterClick(st, world); else hideStackHint()
    const prevSelectedIds = st.selectedIds
    const gs = st.gridSize || 40

    /* One selection rule (STUDIO.md §7, selectionLevel.js): a click on a rack selects its row — its whole section
       (sections.js) — never a bay; a click on the row already selected (or on a row whose bays are picked) picks
       the bay under it; a bay already the one picked, clicked again: back to its row. Shift+click stays at the
       level it is at (the mouseup's shiftClick). */
    const hitRack = st.objects.find(o => o.id === hitId)
    if (!shiftKey && hitRack && isBayRack(hitRack)) {
      const sec = sectionIds(st.objects, hitId, gs)
      const level = selectionLevel(st)
      const sameRow = level === 'rows' && prevSelectedIds.length === sec.length && sec.every(id => prevSelectedIds.includes(id))
      const ownsBays = level === 'bays' && pickedBays(st).some(e => sec.includes(e.objId))
      if (sameRow || ownsBays) {
        const bay = hitTestBay(hitRack, world.x, world.y, gs)
        if (bay == null) { selectRows(useCanvasStore, [hitId]); return }          // an upright: the row
        const side = bayHalfAt(hitRack, world.x, world.y, gs)                      // null: the flue — both sides
        const cur = pickedBays(st)
        const again = cur.length === 1 && cur[0].objId === hitId && cur[0].bayIdx === bay && cur[0].side === (side ?? null)
        if (again) selectRows(useCanvasStore, [hitId])
        else selectBays(useCanvasStore, [{ objId: hitId, bayIdx: bay, side: side ?? null }])
        return
      }
      const g = (st.groups || []).find(x => x.ids && x.ids.includes(hitId))
      if (!g && !(level === 'rows' && sec.every(id => prevSelectedIds.includes(id)))) {
        const okPick = selectableIn(st.layers)                   // a locked row is still clicked (its bar: Unlock)
        selectRows(useCanvasStore, sec.filter(id => { const o = st.objects.find(x => x.id === id); return o && okPick(o) }))
        return
      }
      if (level === 'bays') { selectRows(useCanvasStore, g ? g.ids : sec); return }
    }

    const next = nextSelection({
      selectedIds: st.selectedIds, groups: st.groups, id: hitId, shiftKey,
    })
    /* a group's members on a hidden or locked layer stay out (utils/layers.js); one locked on its own is clicked */
    const okPick = selectableIn(st.layers)
    const ids = next.ids.filter(id => { const o = st.objects.find(x => x.id === id); return o && okPick(o) })
    const { replaced } = next
    if (replaced) {
      if (ids.length === 0) st.clearSelection()
      else if (ids.length === 1) st.selectObject(ids[0], false)
      else { st.clearSelection(); st.selectMultiple(ids) }
    }

    /* Clear a stale bay/tower pick on whatever was selected before, the same
       moment CanvasArea does: switching to a DIFFERENT object (not extending
       or re-clicking the current selection) leaves no reason for an old
       rack's bay highlight to keep showing. */
    if (!prevSelectedIds.includes(hitId)) {
      for (const id of prevSelectedIds) {
        const prev = st.objects.find(o => o.id === id)
        if (!prev) continue
        if (prev.activeBayIdx != null) st.updateObject(id, { activeBayIdx: null, activeBaySide: null })
        if (prev.activeTowerIdx != null) st.updateObject(id, { activeTowerIdx: null })
      }
    }

    /* Bay/tower pick, toggling like the SVG — ported hitTestBay, not the
       render layer's own bayAtPoint: it answers for the full RACK_BAY_TYPES
       set (lanes and towers too, not just row/double-row) and un-rotates the
       click first, so a turned rack still resolves the right bay. Cantilever
       tracks its pick as activeTowerIdx, everything else as activeBayIdx —
       matching CanvasArea's own split. A press that lands on the rack but
       not on any bay (an upright/post) clears whichever field was active, so
       clicking off a bay reliably falls back to a plain whole-rack selection
       instead of leaving a stale highlight behind. */
    const live = st.objects.find(o => o.id === hitId)
    if (!live) return
    const isCant = live.type === 'rack_cantilever'
    const curIdx = isCant ? live.activeTowerIdx : live.activeBayIdx
    /* the first click on a rack: the row; a second on the same row: its bay — in a pair's flue, the two facing bays
       (selection.js bayForClick) */
    const bay = bayForClick({ obj: live, hitId, prevSelectedIds, shiftKey, sticky: isStickyBayMode(), bayAt: () => hitTestBay(live, world.x, world.y, st.gridSize) })
    if (bay != null) {
      /* a pair's bay is picked on the half clicked (utils/baySides.js): the same bay on the same side again
         unpicks it, the other side switches to it; the flue picks both */
      const side = isCant ? null : bayHalfAt(live, world.x, world.y, st.gridSize)
      const same = curIdx === bay && (isCant || (live.activeBaySide ?? null) === side)
      const newIdx = same ? null : bay
      st.updateObject(hitId, isCant ? { activeTowerIdx: newIdx } : { activeBayIdx: newIdx, activeBaySide: newIdx == null ? null : side })
    } else if (curIdx != null) {
      st.updateObject(hitId, isCant ? { activeTowerIdx: null } : { activeBayIdx: null, activeBaySide: null })
    }
  }

  /* ── dragging, from the SAME hitTest pick that selection uses ─────────────
     Konva's own draggable/dragstart machinery is GONE. It was a second,
     independent hit-test — Konva's own scene-graph pick, running separately
     from our geometry-based hitTest — and the two disagreeing is exactly what
     silently broke dragging for some racks: a press that OUR hitTest resolved
     (and selected) was not always a press Konva's OWN internal drag-arming
     agreed was over a draggable node, so nothing happened when the pointer
     moved. One pick now decides both. onStageMouseDown finds hitId via
     hitTest; the SAME call arms the drag below. There is no second,
     independent "does Konva also think something is here" left to disagree
     with the first — which is also why bay selection is reliable again: it
     is resolved from the exact same hitId, in the exact same handler, not
     racing a separate native drag-arm/click dispatch for the same node. */
  /* Shared by beginDrag and the first real move below. Selecting an object
     that wasn't already selected happens in the SAME mousedown as this call,
     so React hasn't committed its new <SelectionOutline> yet — the sel: node
     for a freshly-grabbed object simply doesn't exist in the Konva tree at
     mousedown time. Collecting again once the drag actually starts (i.e. on
     the first mousemove past the threshold, which always lands after React
     has flushed) picks that node up instead of leaving it stranded at rest.

     Every piece of selection chrome is collected here, not just the object
     body and its outline — resize handles, the rotate stalk, and the rack/fp
     dimension labels all live in their own named Konva groups
     ('handles:'+id, 'racklabels:'+id, 'fpdim:'+id), and a plain drag moves
     nodes directly (BUG 6: no per-frame store write, for performance) rather
     than re-rendering React. Any chrome group left out of this list simply
     never moves until mouseup's store commit repaints it — which is BUG 6
     (selection outline) and BUG 10 (resize handles, fixed piecemeal for
     resize/rotate only) and, before this fix, dimension labels too: a rack
     dragged across the sheet left its labels, resize handles and rotate
     stalk sitting at the pre-drag position while the rack itself moved live
     under the pointer. One list, matched by prefix regardless of length (a
     literal startsWith/slice(4) pair only worked by coincidence for 'obj:'
     and 'sel:', both 4 characters) so a future chrome piece is added here
     once, not rediscovered the same way three times. */
  const CHROME_NODE_PREFIXES = ['obj:', 'sel:', 'handles:', 'racklabels:', 'fpdim:', 'fprotate:']
  const collectDragNodes = (stage, ids) => {
    const st = useCanvasStore.getState()
    const want = movedIdsFor(st.objects, ids)
    const nodes = []
    for (const layer of stage.getLayers()) {
      for (const n of layer.getChildren()) {
        const nm = n.name() || ''
        /* The multi-selection's group outline + rotate handle belongs to the
           selection as a whole, not to one id: it moves whenever the drag
           moves a selection of two or more (which is the only time it's drawn). */
        if (nm === 'grouprotate') { if (ids.length >= 2) nodes.push({ node: n, rest: n.position() }); continue }
        const colon = nm.indexOf(':')
        if (colon === -1) continue
        const prefix = nm.slice(0, colon + 1)
        if (!CHROME_NODE_PREFIXES.includes(prefix)) continue
        const id = nm.slice(colon + 1)
        if (want.has(id)) nodes.push({ node: n, rest: n.position() })
      }
    }
    return nodes
  }

  /* `idsIn`: what moves when it is not the selection — the rows of the picked bays, a Row group's rows (STUDIO.md §7a) */
  const beginDrag = (hitId, world, evt, idsIn = null) => {
    const stage = stageRef.current
    if (!stage) return
    const st = useCanvasStore.getState()
    const grabbed = st.objects.find(o => o.id === hitId)
    if (!grabbed) return

    /* The cascade set — the selection plus a floor plan's children — found
       AFTER selectFromHit has settled, so it reflects what actually got
       selected (a fresh click replaces the selection; a click on an
       already-selected member keeps the whole multi-selection). Each node's
       REST position is captured rather than assumed to be (0,0): rack nodes
       sit at their own centre so rotation pivots there. */
    /* Nothing on a hidden or locked layer moves (utils/layers.js), even if it
       was selected before its layer was locked. */
    const ok = pickableIn(st.layers)
    if (!ok(grabbed)) return
    let ids = (idsIn || st.selectedIds).filter(id => { const o = st.objects.find(x => x.id === id); return o && ok(o) })
    // a section dragged takes the racks whose centre is in it (utils/sectionEdit.js membersOf) — one undo with it
    { const secs = ids.filter(id => st.objects.find(x => x.id === id)?.type === 'section_area')
      if (secs.length) ids = [...new Set([...ids, ...membersOf(st.objects, secs).filter(id => ok(st.objects.find(x => x.id === id)))])] }
    const nodes = collectDragNodes(stage, ids)
    if (!nodes.length) return

    /* Live auto-flue — a single selected rack_double_row carries its own
       BASE geometry (the flue/height it had before this drag touched it),
       captured once here so every mousemove frame re-grounds from the SAME
       reference instead of compounding whatever the last frame's widening
       left behind. Only single-object drags of this one rack type qualify
       — see the mousemove branch below for why (it switches this object,
       and only this object, from the plain Konva-node-translation preview
       every other drag uses to a real per-frame store write, the same
       trade the resize handles already make for the same reason: a shape
       change, not just a position change, needs a real re-render to draw).

       Read from `flueBaseIn`, NOT `flueSpaceIn` — flueSpaceIn is the LIVE,
       currently-rendered value, which this very feature freely rewrites
       mid-drag; using it as "the base to revert to" was the bug where
       releasing a drag while a column happened to be seated in the flue
       (a perfectly normal way to end a drag) permanently adopted that
       widened value as every FUTURE drag's own "base," since the next
       drag's beginDrag would read the JUST-widened flueSpaceIn right back
       out again — the flue could widen further from there but could never
       again shrink below whatever it last committed at, however far from
       any column it was dragged. flueBaseIn is a separate field this
       feature only ever READS, never writes (see the mouseup commit
       below and RackRowPanelCore.jsx's own manual Flue control, the only
       two places that do write it) — falling back to flueSpaceIn only
       for an object that predates this field entirely (nothing has ever
       committed a flueBaseIn for it yet), in which case whatever it
       currently has — the generator's own or a hand-placed default — IS
       its genuine, not-yet-corrupted base.

       `height` needs the SAME care, one level removed: it can't be read
       straight off `grabbed.height` either, because that height is only
       ever consistent with the object's CURRENT (possibly still widened)
       flueSpaceIn, not with the protected flueBaseIn above — pairing a
       widened height with the un-widened base flue would derive a row
       depth (rowHPx) that's too DEEP by the very growth flueBaseIn is
       supposed to undo, so "reverting" would compute a base height that's
       still inflated even once flueSpaceIn itself correctly reads 9 again.
       The row depth itself never actually changes, so it's what has to be
       derived first, from the CURRENT (self-consistent by construction —
       whatever the last live-flue write or the RightPanel put there
       together) height/flueSpaceIn pair — and the genuine base height
       rebuilt from THAT depth plus the protected base flue, not read off
       the object directly at all. */
    // (rules D) the live flue widening over a column is an automatic adjustment: Draw freely (or Rack on a column Off) — none
    const flueBase = (ids.length === 1 && grabbed.type === 'rack_double_row' && autoOn('rackOnColumn'))
      ? resolveFlueBase(grabbed, st.gridSize)
      : null

    objDrag.current = {
      ids, nodes,
      startWorld: world,
      sx: evt.clientX, sy: evt.clientY,   // SCREEN coords, for the drag threshold below
      // the grabbed object, which snap follows (D1: a line or a circle has no x / y — its box's corner)
      origin: Number.isFinite(grabbed.x) && Number.isFinite(grabbed.y) ? { x: grabbed.x, y: grabbed.y } : (() => { const b = boundsOf(grabbed); return { x: b.x, y: b.y } })(),
      grabbedId: hitId,
      /* the grabbed object as it was: a live-flue drag writes it to the store every frame, so a drop
         that can't stay (in-line, no free end) or ends where it started puts this back, with no history */
      startObj: { ...grabbed },
      /* its size as it is NOW — a live-flue rack's current (possibly widened)
         depth, not its base one: the centre is origin + size/2, and a centre
         worked out from the base depth sat (current − base)/2 off, which
         moved the rack ALONG its run (a turned rack) or across by that much
         the moment its flue changed back */
      size: Number.isFinite(grabbed.width) && Number.isFinite(grabbed.height) ? { w: grabbed.width, h: grabbed.height } : (() => { const b = boundsOf(grabbed); return { w: b.width, h: b.height } })(),   // (D1: a line, a circle — its box)
      /* a Row group row (utils/rowGroupTool.js): the drag is locked to its dominant axis, and the other
         group rows and every rack lined up with where it started are not snap targets — they could only
         pull it back to where it was. null for any other drag. */
      groupNoSnap: groupDragFor(st.objects, ids),
      /* a door dragged alone slides along its wall (STUDIO.md §7a): its axis, and its centre's range on it */
      doorSlide: (() => {
        if (ids.length !== 1 || !isDoor(grabbed)) return null
        // a door in a section's Fence or Wall slides along that section's edge
        const sec = grabbed.sectionId && st.objects.find(o => o.id === grabbed.sectionId)
        if (sec) { const ax = (((grabbed.rotation || 0) % 180) + 180) % 180 === 0 ? 'x' : 'y'; return { axis: ax, lo: ax === 'x' ? sec.x : sec.y, hi: ax === 'x' ? sec.x + sec.width : sec.y + sec.height, half: grabbed.width / 2 } }
        const fp = st.objects.find(o => o.id === grabbed.parentId)
        const poly = fp ? innerOutline(fp, st.gridSize || 40) : null
        const axis = (((grabbed.rotation || 0) % 180) + 180) % 180 === 0 ? 'x' : 'y'
        if (!poly) return { axis, lo: -Infinity, hi: Infinity, half: grabbed.width / 2 }
        const vs = poly.map(p => (axis === 'x' ? p.x : p.y))
        return { axis, lo: Math.min(...vs), hi: Math.max(...vs), half: grabbed.width / 2 }
      })(),
      moved: false,
      delta: null,
      flueBase,
      /* Everything this drag moves (selection + floor-plan children), for the
         overlays' live preview — see dragPreview.js. */
      movedIds: movedIdsFor(st.objects, ids),
    }
  }

  /* ── resize/rotate, from the SAME hitTest family as everything else ───────
     handleHitTest (handleGeometry.js) is checked in onStageMouseDown BEFORE
     the object hitTest — a handle sits on or near the selected rack's own
     body, and must win over "re-select/drag this rack" the same way CanvasUI's
     real DOM handles physically sit above the object and catch the click
     first. Snapshotting origObj here (not reading it live during the drag)
     is CanvasArea's own pattern: applyResize's math is delta-from-drag-START,
     not delta-from-previous-frame, so the snapshot has to stay fixed for the
     whole gesture. */
  const beginHandleDrag = (obj, handle, world) => {
    resizeDrag.current = { objId: obj.id, handle, origObj: { ...obj }, startWorld: world, moved: false }
    // a zone's edge: the bays the release will remove show red meanwhile (ZoneEdit.jsx)
    if (typeof obj.type === 'string' && obj.type.startsWith('zone_')) useZoneEdit.setState({ zoneId: obj.id, was: { ...obj } })
  }

  /* ── the Row group tool on its own rows (STUDIO.md §7a Modes; Canvas2.jsx groupMouseDown) ── no edit row: every
     group row has its handles, and a drag on any of them edits that row (the watcher applies it to the others, Ask or
     Auto apply as set); a press on a group row's body moves the whole group past MOVE_THRESHOLD — one undo — and
     under it is a click: the bay under the pointer picked (bay level, as outside the Row group), so the card edits it
     and the watcher applies the edit to the same bay position in the other group rows. Shift+click takes a group row
     out (Canvas2.jsx groupMouseDown → commitGroupPress). */
  const groupRackIds = () => {
    const st = useCanvasStore.getState(), ok = pickableIn(st.layers)
    return groupRowsNow(st.objects).flatMap(r => r.ids).filter(id => { const o = st.objects.find(x => x.id === id); return o && ok(o) })
  }
  const groupHandleAt = (world) => {
    const st = useCanvasStore.getState()
    for (const id of groupRackIds()) {
      const o = st.objects.find(x => x.id === id)
      const h = o && hasResizeHandles(o.type, PORTED_RACK_TYPES) ? handleHitTest(o, world.x, world.y, view.current.zoom) : null
      if (h) return { obj: o, handle: h }
    }
    return null
  }
  const groupBodyAt = (world) => {
    const st = useCanvasStore.getState()
    const id = hitTest(st.objects, st.layers, world.x, world.y, view.current.zoom, st.gridSize)
    return id && groupRackIds().includes(id) ? id : null
  }
  /** A click on a group row's body: the bay under the pointer (a pair's half, or both at the flue); that bay clicked
   *  again, or an upright, the row — as a click on a selected row outside the Row group. */
  const pickGroupBay = (id, world) => {
    const st = useCanvasStore.getState(), r = st.objects.find(o => o.id === id), gs = st.gridSize || 40
    if (!r || !isBayRack(r)) return
    const bay = hitTestBay(r, world.x, world.y, gs)
    if (bay == null) { selectRows(useCanvasStore, [id]); return }
    const side = bayHalfAt(r, world.x, world.y, gs) ?? null, cur = pickedBays(st)
    if (cur.length === 1 && cur[0].objId === id && cur[0].bayIdx === bay && cur[0].side === side) selectRows(useCanvasStore, [id])
    else selectBays(useCanvasStore, [{ objId: id, bayIdx: bay, side }])
  }
  /** A plain press with the Row group tool: true when a group row's handle or body took it. */
  const groupRowPress = (e) => {
    const stage = stageRef.current, evt = e && e.evt, p = stage && stage.getPointerPosition()
    if (!p || !evt || evt.button !== 0 || evt.shiftKey) return false
    const world = screenToWorld(view.current, p)
    const h = groupHandleAt(world)
    if (h) { beginHandleDrag(h.obj, h.handle, world); return true }
    const id = groupBodyAt(world)
    if (!id) return false
    beginDrag(id, world, evt, groupRackIds())
    const pick = () => pickGroupBay(id, world)
    if (objDrag.current) { objDrag.current.click = pick; objDrag.current.groupMove = true }
    else pick()
    return true
  }
  /** The Row group tool's cursor at a pointer: resize over a group row's handle, move over its body, else crosshair. */
  const groupCursorAt = (e) => {
    const p = stageRef.current && stageRef.current.getPointerPosition()
    if (!p) return 'crosshair'
    const world = screenToWorld(view.current, p)
    const h = groupHandleAt(world)
    return h ? cursorForHandle(h.handle, h.obj.rotation) : groupBodyAt(world) ? 'move' : 'crosshair'
  }

  /* Group rotate handle mousedown — CanvasArea's onGroupRotateStart, ported.
     `base` snapshots every selected object at drag-start (basePositions'
     canvas2 equivalent); `cx/cy` is the ANGLE pivot only (computeGroupOutline's
     own P, the selection's current centroid) — the POSITION pivot
     applyGroupRotation recomputes itself from `base`, deliberately not the
     same value (see groupRotate.js). */
  const beginGroupRotateDrag = (objs) => {
    const g = computeGroupOutline(objs, view.current.zoom, useCanvasStore.getState().objects)
    if (!g) return
    groupRotateDrag.current = {
      ids: objs.map(o => o.id),
      cx: g.P.x, cy: g.P.y,
      base: new Map(objs.map(o => [o.id, { ...o }])),
      startAngle: undefined,
      lastAngle: undefined,
    }
  }

  /* Floor-plan rotate handle mousedown. `pivot` is fixed for the whole
     gesture — the building's own centre at drag-start (computeFpRotateHandle),
     not recomputed from children each frame (fpRotate.js's own header
     explains why). `childrenBase` snapshots every CURRENT child (by
     parentId) so applyFpRotation always recomputes from the same fixed
     start, the same anti-drift discipline group rotate's `base` uses. */
  const beginFpRotateDrag = (fp) => {
    const st = useCanvasStore.getState()
    const h = computeFpRotateHandle(fp, st.gridSize, view.current.zoom)
    if (!h) return
    const children = st.objects.filter(o => o.parentId === fp.id)
    fpRotateDrag.current = {
      fpId: fp.id,
      fpBase: { ...fp },
      childrenBase: new Map(children.map(o => [o.id, { ...o }])),
      pivot: h.pivot,
      startAngle: undefined,
      lastAngle: undefined,
    }
  }

  /* The handles overlay's own Group, by the same 'handles:'+id name
     ResizeHandlesOverlay paints it with — the resize/rotate mousemove branch
     below uses this to nudge it live (syncHandleOverlayNode), same idea as
     collectDragNodes above but for a single, already-known node rather than
     a whole drag set. */
  const findHandlesGroup = (stage, objId) => {
    const name = 'handles:' + objId
    for (const layer of stage.getLayers()) {
      for (const n of layer.getChildren()) {
        if (n.name() === name) return n
      }
    }
    return null
  }

  /* Re-decide which building each moved object belongs to, from where it now
     sits — the same rule CanvasArea applies after its own moves. Without it a
     rack dragged OUT keeps claiming the building as parent and the next
     building drag hauls it back. attachToParent does not push history, so this
     stays ONE undo per drag. */
  const reparentMoved = (ids) => {
    const store = useCanvasStore.getState()
    const all = store.objects          // post-move: immer applied it already
    const changed = []
    for (const id of ids) {
      const obj = all.find(o => o.id === id)
      if (!obj || isFloorPlan(obj)) continue
      const c = objectCentre(obj)
      if (!c) continue
      const fp = [...all].reverse().find(o => isFloorPlan(o) && objectContains(o, c.x, c.y))
      if ((obj.parentId || undefined) !== (fp ? fp.id : undefined)) {
        store.attachToParent(id, fp ? fp.id : undefined)
        changed.push(id)
      }
    }
    return changed
  }

  /* No per-node event props at all any more — no onMouseDown, no onTap, no
     draggable, no e.cancelBubble. Every object node is plain paint. Konva's
     own scene graph is not asked to decide anything: not what got clicked
     (onStageMouseDown's hitTest does that) and not when a drag starts
     (beginDrag, from that same hitId, does that too). Two independent pickers
     agreeing by coincidence on most presses — and silently disagreeing on
     some racks, breaking their drag, and on bay clicks, racing the same
     node's selection against its own native drag-arm — is the whole class of
     bug this removes. */

  /* ── the Stage's own gestures — AND now the only place a press is decided ──
     Every mousedown in the canvas reaches here (nothing upstream calls
     cancelBubble any more), and what happens next is decided by our OWN
     hitTest(world point), not by Konva's e.target/getIntersection. This is
     the ported SVG picking: type-agnostic, and correct regardless of which
     shape inside a rack's Group Konva's own hit graph happened to resolve to. */
  const onStageMouseDown = (e) => {
    const stage = stageRef.current
    if (!stage) return
    // a Check layout highlight lasts until the next click on the canvas; the click itself goes on as usual
    clearIssueHighlight()

    const evt = e.evt
    clearShapePoint()      // (d1-final) a polyline's picked point: picked again by a click on it, else let go

    /* Middle button and held space pan over ANYTHING — the unambiguous escape
       hatches, checked before any hit test so they can never be shadowed by
       whatever happens to be under the pointer. */
    const forcePan = evt.button === 1 || spaceDown.current
    if (evt.button !== 0 && evt.button !== 1) return

    const p = stage.getPointerPosition()
    if (!p) return
    const world = screenToWorld(view.current, p)

    /* A row being added (paste, duplicate, the left panel) follows the mouse
       until this click places it (utils/placement.js) — a blocked spot
       (red outline) takes the click and does nothing. Pan still works. */
    if (!forcePan && evt.button === 0 && usePlacement.getState().active) {
      movePlacement(useCanvasStore, world, view.current.zoom, undefined, { noSnap: snapOffKey(evt) })   // (rack-followup 6) Alt: no snap
      commitPlacement(useCanvasStore)
      return
    }

    /* what a press that never moves picks on its release (a pan's or a floor box's click): the building whose blank
       floor it was on, or a locked column */
    let clickTarget = null
    let boxMove = null      // (dealer audit) a selected polyline / polygon: a press inside its box, off its line, moves it whole
    if (!forcePan) {
      const st = useCanvasStore.getState()

      /* A resize/rotate handle, if the current single selection is a rack
         type render/rackOps.js draws (matches ResizeHandlesOverlay's own
         gate exactly, so a handle can never be painted somewhere this can't
         find it). Checked BEFORE the object hitTest below: a handle sits on
         or near the rack's own body, and must win the press the same way
         CanvasUI's real DOM handles physically sit above the object. */
      if (evt.button === 0 && st.selectedIds.length === 1) {
        // a locked object has no handles: it cannot be resized or rotated (STUDIO.md §7a Locks)
        const sel0 = st.objects.find(o => o.id === st.selectedIds[0]), selected = sel0 && isPickable(st.layers, sel0) ? sel0 : null
        /* a custom-shape section: a press on one of its points drags that point (SectionShape.jsx's handles) */
        if (selected && selected.type === 'section_area' && selected.shape === 'poly') {
          const r = POINT_HANDLE_PX / 2 / view.current.zoom
          const i = polygonOf(selected).findIndex(([x, y]) => Math.abs(world.x - x) <= r && Math.abs(world.y - y) <= r)
          if (i >= 0) { sectionPoint.current = { id: selected.id, i, orig: selected }; return }
        }
        /* (r9-mezzanine) a selected mezzanine: a press on one of its stairs or pallet gates drags it along the edges */
        if (selected && selected.type === 'rack_mezzanine' && !selected.locked) {
          const part = mezzPartAt(selected, world, st.gridSize || 40, 6 / view.current.zoom)
          if (part) { shapeEdit.current = { id: selected.id, kind: 'mezz', part, orig: selected, from: world }; return }
        }
        /* (d1-trim — was d1-polish's length label: a line, an arrow, an elbow arrow are annotations, no length to type) */
        /* (d2-arrows) an elbow or a block arrow: a press on an end drags it (snapped as drawing snaps; an elbow re-routes —
           its bend back to the end); on an elbow's bend dot drags the middle segment across itself */
        if (selected && (selected.type === 'elbow' || selected.type === 'block_arrow')) {
          const rr = (POINT_HANDLE_PX / 2 + 4) / view.current.zoom
          const eh = endHandlePts(selected)   // (d1-polish) where the handles are drawn: behind an arrowhead's tip
          for (const [k, ex, ey] of [[0, eh.a.x, eh.a.y], [1, eh.b.x, eh.b.y]]) {
            if (Math.hypot(world.x - ex, world.y - ey) <= rr) { shapeEdit.current = { id: selected.id, kind: 'end', i: k, orig: selected, from: world }; return }
          }
          if (selected.type === 'elbow') {
            const d = elbowBendAt(selected)
            if (Math.hypot(world.x - d.x, world.y - d.y) <= 7 / view.current.zoom) { shapeEdit.current = { id: selected.id, kind: 'bend', orig: selected, from: world }; return }
          }
        }
        /* (d1-fixes) a polyline / polygon, as the building outline: a press on one of its points drags that point */
        if (selected && isPointShape(selected)) {
          const i = pointAt(selected, world.x, world.y, (POINT_HANDLE_PX / 2 + 3) / view.current.zoom)
          if (i >= 0) { shapeEdit.current = { id: selected.id, kind: 'point', i, orig: selected, from: world }; return }
          /* (d1-final, the Polyline mockup) a side's dot (its middle): that side dragged — before the box handles, one of
             which can sit on it */
          const P = shapePoints(selected), n = P.length, closedP = selected.type === 'polygon' || !!selected.closed, rr = 7 / view.current.zoom
          for (let k = 0; k < n - (closedP ? 0 : 1); k++) {
            const a = P[k], b = P[(k + 1) % n]
            if (Math.hypot(world.x - (a[0] + b[0]) / 2, world.y - (a[1] + b[1]) / 2) <= rr) { shapeEdit.current = { id: selected.id, kind: 'side', i: k, orig: selected, from: world }; return }
          }
        }
        if (selected && objHasResizeHandles(selected, PORTED_RACK_TYPES)) {
          const handle = handleHitTest(selected, world.x, world.y, view.current.zoom)
          if (handle) {
            beginHandleDrag(selected, handle, world)
            return
          }
          /* (d1-fixes) after its box handles (they still scale the whole shape): a press on a side drags that side */
          if (isPointShape(selected)) {
            const si = sideAt(selected, world.x, world.y, Math.max(2, (selected.strokeWidth || 2) / 2 + 3) / view.current.zoom)
            if (si >= 0) { shapeEdit.current = { id: selected.id, kind: 'side', i: si, orig: selected, from: world }; return }
            const bb = getObjectBounds(selected)
            if (bb && world.x >= bb.x && world.x <= bb.x + bb.width && world.y >= bb.y && world.y <= bb.y + bb.height) boxMove = selected.id
          }
        } else if (selected && isFloorPlan(selected)) {
          /* A floor plan's own rotate handle — same "handle sits above
             the object, checked before the plain hitTest" priority. Not
             the rack handleHitTest family: an fp resizes through its wall
             drag (BUG 13), not the 8-square grid, so it only ever needs
             this one circle. */
          if (fpRotateHandleHitTest(selected, st.gridSize, view.current.zoom, world.x, world.y)) {
            beginFpRotateDrag(selected)
            return
          }
          /* its resize handles — the ONLY way a building is resized (fpHandles.js) */
          const fh = isPickable(st.layers, selected) ? fpHandleHit(selected, world.x, world.y, view.current.zoom) : null
          if (fh) { beginHandleDrag(selected, fh, world); return }
          /* a click on one of its wall dimensions (after its handles — a pill can sit over a wall's middle square at plan zoom): that length typed (building-size fix, FpDimEdit.jsx) */
          if (isPickable(st.layers, selected)) {
            const wi = fpDimHit(selected, world, st.gridSize || 40, view.current.zoom)
            // (opened on the release, as a section's rename: the press's own focus change would close it at once)
            if (wi != null) { dimClick.current = { fpId: selected.id, wallIdx: wi }; return }
          }
        }
      } else if (evt.button === 0 && st.selectedIds.length >= 2) {
        /* Group rotate handle — checked before the plain object hitTest for
           the same reason the single-object handle check above is: the
           handle sits above the selection's bounds and must win the press. */
        const selectedObjs = st.selectedIds.map(id => st.objects.find(o => o.id === id)).filter(Boolean)
        if (selectedObjs.length >= 2 && selectedObjs.every(o => isPickable(st.layers, o)) && groupRotateHandleHitTest(selectedObjs, view.current.zoom, world.x, world.y, st.objects)) {
          beginGroupRotateDrag(selectedObjs)
          return
        }
      }

      /* Shift held → ALWAYS arm a marquee candidate, regardless of what's
         under the cursor — CanvasArea's own rule ("works anywhere including
         inside fp"), checked here (after the handle checks above, before
         the plain object hitTest below) rather than after hitId is known.
         A handle still wins first: in the SVG engine a handle is a real DOM
         element with its own onMouseDown that stops propagation before the
         canvas's own handler ever sees the shift key, so a handle's small
         hit target always takes the press regardless of shift there too —
         this is the geometry-based equivalent, not a departure from it.
         What must NOT win over shift is the plain object body: a floor
         plan's whole footprint answers hitTest's Pass 3 (objectContains on
         its full bounding box, not just the wall band CanvasUI's own DOM
         hit area covers), so a shift+drag starting inside a building used
         to resolve to hitId and fall into "select it and start a move"
         before shiftKey was ever checked — the fix is only moving WHERE
         this check runs, not changing what it does.

         A plain shift+CLICK (no real drag) on an object still has to
         toggle it in/out of the selection — nextSelection's own shiftKey
         branch, which used to run unconditionally here via selectFromHit
         before this fix moved the check up. The SVG engine gets this for
         free from a SEPARATE native `click` listener on each object's own
         DOM element, decided independently of whatever its mousedown
         armed; canvas2 funnels everything through this one mousedown, so
         the equivalent is capturing what the click WOULD hit right now and
         falling back to it at mouseup, ONLY if the gesture never actually
         moved (movedEnough) — a real drag still means marquee, matching
         the drag/click split every other gesture here already makes. */
      /* a press on a line of the sections' legend (SectionLegend.jsx, legend round): that section selected; on the one
         selected alone, its name typed in place (as a second click on its name) */
      if (evt.button === 0 && !evt.shiftKey && legendShown(st, useViewPrefs.getState().sectionNames)) {
        const lid = legendHit(st.objects, world, st.gridSize || 40, textLz('names', st.gridSize || 40))
        const sec = lid ? st.objects.find(o => o.id === lid) : null
        if (sec && isSelectable(st.layers, sec)) {
          pickedOnPlan(); st.setActiveWall(null)
          // (the rename opened on the release, as a dimension label: the press's own focus change would close it at once)
          if (st.selectedIds.length === 1 && st.selectedIds[0] === lid) dimClick.current = { rename: lid }
          else st.selectObject(lid, false)
          return
        }
      }
      /* a press on a gridline's bubble (col-bubbles round — A, B, C … above, 1, 2, 3 … left, drawn while the grid is
         selected): a drag moves that line and its columns, exactly as dragging the line (columnLines.js — the same snap,
         one undo, the chain live); on an unlocked Columns layer only, a click alone does nothing */
      if (evt.button === 0 && !evt.shiftKey) {
        const bb = bubbleAt(world, view.current.zoom), bg = bb && st.objects.find(o => o.id === bb.gridId)
        if (bg && !pickableIn(st.layers)(bg)) { notify(COLS_LOCKED); return }
        if (bg && pickableIn(st.layers)(bg)) {
          setStickyBayMode(false); pickedOnPlan()
          colLine.current = { g0: bg, col: null, from: world, sx: evt.clientX, sy: evt.clientY, axis: bb.axis, i: bb.i, bubble: true, started: false }
          return
        }
        /* (dimensions D) an automatic dimension's value (an aisle, a wall to a row, a flue): typed in place (GapEdit.jsx) —
           opened on the release; an aisle's is picked too, as a click on it always did */
        const gsp = gapSpotAt(world, view.current.zoom)
        if (gsp) { pickedOnPlan(); dimClick.current = { gap: gsp }; return }
        // (dimensions E) your own dimension's line: picked, and dragged to a new offset (one undo)
        const ud = userDimAt(world, view.current.zoom), ud0 = ud && st.objects.find(o => o.id === ud.id)
        if (ud0 && pickableIn(st.layers)(ud0)) { pickedOnPlan(); st.selectObject(ud0.id, false); dimDrag.current = { id: ud0.id, from: world, x0: ud0.x, y0: ud0.y, axis: ud.axis, moved: false }; return }
        /* a value of the dimension chain: typed in place, as a building's size label (ColumnChainEdit.jsx) — opened on the
           release, the press's own focus change would close it at once */
        const cv = chainAt(world, view.current.zoom), cg = cv && st.objects.find(o => o.id === cv.gridId)
        if (cg && pickableIn(st.layers)(cg)) { pickedOnPlan(); dimClick.current = { chain: { gridId: cv.gridId, axis: cv.axis, lo: cv.lo, hi: cv.hi } }; return }
        /* (doors-edit round) a value of a selected door's wall chain — a gap or a door's width: typed in place (DoorGapEdit.jsx),
           the door it moves (or resizes) movable */
        const dg = doorGapAt(world, view.current.zoom), dd = dg && st.objects.find(o => o.id === dg.door)
        if (dd && pickableIn(st.layers)(dd)) { pickedOnPlan(); dimClick.current = { doorGap: dg.stop.kind === 'door' ? { key: dg.key, w: dg.w, kind: 'door', id: dg.stop.id } : { key: dg.key, w: dg.w, kind: 'gap', after: dg.stop.gap.after, before: dg.stop.gap.before } }; return }
      }
      let hitId = hitTest(st.objects, st.layers, world.x, world.y, view.current.zoom, st.gridSize)
      let hitObj = hitId ? st.objects.find(o => o.id === hitId) : null
      // (dealer audit) inside a selected polyline's box, over the floor only (a rack, a door … there still wins): the shape
      if (boxMove && (!hitObj || FP_SET_INPUT.has(hitObj.type) || hitObj.type === 'section_area' || (isDrawn(hitObj) && hitObj.id !== boxMove && drawnHit(hitObj, world.x, world.y, 2 / view.current.zoom) === 'inside'))) { hitId = boxMove; hitObj = st.objects.find(o => o.id === boxMove) }
      /* (labels-final) a press on a door's bar or its clear-space box picks that door — and drags it — at any zoom, before
         the wall, the floor or a rack under it (a value drawn there took the press above) */
      if (evt.button === 0 && !(hitObj && isDoor(hitObj))) {
        const dz = doorAtPoint(st.objects, st.gridSize || 40, world, pickableIn(st.layers))
        if (dz) { hitId = dz; hitObj = st.objects.find(o => o.id === dz) }
      }
      /* (dealer-fixes-a, round 5, item 2; round 6, item 2) a row, a line or several columns picked (Shift, a box): a press on one of
         them or anywhere in their outline takes them all — the drag moves them freely, any way (a straight drag of a row or a line
         moves its line: the Move switch); the whole grid selected: a press on one of its columns or anywhere in its outline moves
         the whole grid, freely. A click (no drag) off the columns: what is under it. Before a gridline: the selection's own line runs through it. */
      if (evt.button === 0 && !evt.shiftKey) {
        const lv = columnLevel(st), cpk = useColumnPick.getState(), gs0 = st.gridSize || 40, zm = view.current.zoom, pad = 8 / zm
        const inBox = (cs) => cs.length && world.x >= Math.min(...cs.map(c => c.x)) - pad && world.x <= Math.max(...cs.map(c => c.x + c.w)) + pad && world.y >= Math.min(...cs.map(c => c.y)) - pad && world.y <= Math.max(...cs.map(c => c.y + c.h)) + pad
        const under = columnAt(st.objects, st.layers, world.x, world.y, zm, gs0)
        if ((lv === 'row' || lv === 'line' || (lv === 'column' && pickedColumns(st).length > 1)) && cpk.anchor) {
          const ps = pickedColumns(st), g = ps.length && st.objects.find(o => o.id === ps[0].gridId)
          const picked = (c) => ps.some(p => p.gridId === c.gridId && p.key === c.key)
          if (g && inBox(ps) && (!under || picked(under))) {
            if (!pickableIn(st.layers)(g)) { notify(COLS_LOCKED); return }
            const [ai, aj] = cpk.anchor.key.split(',').map(Number)
            setStickyBayMode(false); pickedOnPlan()
            colLine.current = { g0: g, col: under || ps[0], cols: ps, from: world, sx: evt.clientX, sy: evt.clientY, axis: lv === 'row' ? 'y' : lv === 'line' ? 'x' : null, i: lv === 'row' ? aj : lv === 'line' ? ai : null, level: lv === 'column' ? 'group' : lv, armed: true, offCol: !under }
            return
          }
        }
        if (lv === 'grid' && cpk.anchor) {
          const g = st.objects.find(o => o.id === cpk.anchor.gridId), all = g ? columnsOfLevel(g, st.objects, cpk.anchor.key, 'grid', gs0) : []
          if (g && (under ? under.gridId === g.id : inBox(all))) {
            if (!pickableIn(st.layers)(g)) { notify(COLS_LOCKED); return }
            setStickyBayMode(false); pickedOnPlan()
            colLine.current = { g0: g, col: under, from: world, sx: evt.clientX, sy: evt.clientY, level: 'grid', moved: false, offCol: !under }
            return
          }
        }
      }
      /* (round 6, item 2) several objects selected (Ctrl+A, a box): a press on any of them — a selected building's floor too —
         moves them all. On the floor of a building not selected, a drag is still a box of rows (REG-select-box). A click (no drag)
         on a selected building's floor: that building, as before. */
      if (evt.button === 0 && !evt.shiftKey && (st.selectedIds || []).length > 1 && !columnLevel(st)) {
        const ok = pickableIn(st.layers), sel = st.selectedIds.map(id => st.objects.find(o => o.id === id)).filter(o => o && ok(o))
        const bs = sel.map(o => worldBoundsOf(o, st.objects)).filter(b => b && Number.isFinite(b.x))
        const inSel = bs.length && world.x >= Math.min(...bs.map(b => b.x)) && world.x <= Math.max(...bs.map(b => b.x + b.width)) && world.y >= Math.min(...bs.map(b => b.y)) && world.y <= Math.max(...bs.map(b => b.y + b.height))
        const hid0 = inSel ? hitTest(st.objects, st.layers, world.x, world.y, view.current.zoom, st.gridSize) : null, ho = hid0 && st.objects.find(o => o.id === hid0)
        if (inSel && sel.length > 1 && ho && st.selectedIds.includes(hid0) && FP_SET_INPUT.has(ho.type)) {
          pickedOnPlan()
          beginDrag(hid0, world, evt)
          if (objDrag.current) objDrag.current.click = () => useCanvasStore.getState().selectObject(hid0, false)
          return
        }
      }
      /* a press on a gridline itself (drawn while its grid is selected) — on the open floor, not on a rack or a column it
         runs through: a drag moves that line, as its bubble (col-bubbles fix) */
      if (evt.button === 0 && !evt.shiftKey && (!hitObj || FP_SET_INPUT.has(hitObj.type))) {
        const gl = gridLineAt(world, view.current.zoom), lg = gl && st.objects.find(o => o.id === gl.gridId)
        if (lg && pickableIn(st.layers)(lg)) {
          setStickyBayMode(false); pickedOnPlan()
          colLine.current = { g0: lg, col: null, from: world, sx: evt.clientX, sy: evt.clientY, axis: gl.axis, i: gl.i, bubble: true, started: false }
          return
        }
      }
      /* a press in a tunnel's bays (tunnel round, utils/tunnel.js): a click picks the tunnel, a drag along the run moves it in
         whole bays — before the rack under it */
      if (evt.button === 0 && !evt.shiftKey && hitObj && typeof hitObj.type === 'string' && hitObj.type.startsWith('rack_') && isPickable(st.layers, hitObj)) {
        const tu = tunnelAt(st.objects, world, st.gridSize || 40)
        if (tu) {
          pickedOnPlan(); st.clearSelection(); st.setActiveWall(null); clearCrossAislePick()
          useTunnelPick.setState({ pick: { fpId: tu.fpId, rot: tu.rot, at: (tu.lo + tu.hi) / 2 }, drag: null })
          tunnelDrag.current = { t: tu, from: world, d: 0 }
          return
        }
      }
      clearTunnelPick()

      /* A floor plan's wall, checked whenever the plain hitTest above didn't
         land on something standing IN FRONT of the building (a rack parked
         on top of a wall must still win the press — matching CanvasUI, where
         FpWallHitAreas sits inside the floor plan's own DOM group and a
         later-drawn rack's real element is what actually receives the
         click). A wall is live regardless of what's currently selected —
         CanvasUI's own FpWallHitAreas renders for every floor plan
         unconditionally, not just a selected one. Checked BEFORE the shift
         check below, same as the handle checks above: a wall, like a
         handle, is a real DOM element with its own onMouseDown in the SVG
         engine, so it wins the press whether or not shift is held there —
         shift only ever forces a marquee over a plain object BODY. */
      /* ...and a press ON a wall that a rack only reached by its pick padding (a wall row 3″ in, at plan zoom) is the
         wall's: hitTest gives the building there (the one hit rule — hitTest.js pickAt) */
      /* A column (STUDIO.md §7, columnPick.js): a click picks that one column out of its grid — even on a locked
         Columns layer (locked: it cannot be moved, not clicked). Only an unlocked grid then drags. */
      /* (what holds the press is decided once, by the one hit rule — hitTest.js pickAt: a column square, a wall or a
         section's shown name that truly holds it beats a rack reached only by its padding) */
      if (evt.button === 0 && !evt.shiftKey && (!hitObj || (hitObj.type === 'column_grid' && !hitObj.single) || FP_SET_INPUT.has(hitObj.type))) {
        const col = columnAt(st.objects, st.layers, world.x, world.y, view.current.zoom, st.gridSize || 40)
        const locked = col && !pickableIn(st.layers)(st.objects.find(o => o.id === col.gridId))
        /* locked: nothing to drag — a drag from it is the floor's (a box of rows), a click picks it (on the release);
           with Pan it pans, as before */
        if (col && locked && st.activeTool !== TOOLS.PAN) {
          marqueeRef.current = { from: world, sx: evt.clientX, sy: evt.clientY, moved: false, clickHitId: null, shift: false, floor: true, column: col }
          return
        }
        // Pan: a drag pans, a click picks it ((dealer-fixes-a 3) the press went on to the grid itself: the whole grid was selected)
        if (col && locked) { clickTarget = { column: col }; hitObj = null; hitId = null }
        /* unlocked: a drag moves that column's line (canvas2/columnLines.js) — sideways its vertical line, up or down
           its horizontal line, the axis decided by the first 6 px; the press picks the column (the column already
           picked: a click without a drag steps up to the grid, on the release) */
        if (col && !locked) {
          setStickyBayMode(false); pickedOnPlan()
          /* (dealer-fixes-a, round 4, item D) a press on a column of the row or line selected keeps that selection — its drag
             moves that line (the Move switch); any other press picks the one column — its drag moves it alone (item B) */
          const cp = useColumnPick.getState(), inSel = (cp.level === 'row' || cp.level === 'line') && pickedColumns(st).some(p => p.key === col.key && p.gridId === col.gridId)
          if (!inSel) clickColumn(useCanvasStore, col)
          const level = inSel ? cp.level : 'column', [ci, cj] = String(col.key || '0,0').split(',').map(Number)
          colLine.current = { g0: st.objects.find(o => o.id === col.gridId), col, from: world, sx: evt.clientX, sy: evt.clientY, axis: level === 'row' ? 'y' : level === 'line' ? 'x' : null, i: level === 'row' ? cj : level === 'line' ? ci : null, level, armed: level !== 'column' }
          return
        }
      }
      if (evt.button === 0 && (!hitObj || FP_SET_INPUT.has(hitObj.type))) {
        // (a press inside a cross-aisle's gap — an end aisle a few feet off a wall — is the aisle's, not the wall's hit band:
        // tunnel fixes)
        const wallHit = crossAisleAt(st.objects, world) ? null : fpWallHitTest(st.objects, st.layers, world.x, world.y, view.current.zoom, st.gridSize, null, st.selectedIds)
        if (wallHit) {
          const fpObj = st.objects.find(o => o.id === wallHit.objId)
          if (fpObj) {
            /* a press on a wall selects the building (that wall active) and a drag MOVES it — never a resize: a
               building is resized from its handles only (fpHandles.js) */
            pickedOnPlan()
            st.selectObject(wallHit.objId)
            st.setActiveWall({ objId: wallHit.objId, wallIdx: wallHit.wallIdx })
            beginDrag(wallHit.objId, world, evt)
            return
          }
        }
      }

      /* A press on a building's blank floor (STUDIO.md §7): a click there selects the building; a drag pans (Pan) or
         draws a box of rows (Select). A click outside every building clears the selection. */
      const onFloor = !!(hitObj && FP_SET_INPUT.has(hitObj.type))
      if (onFloor) { if (!clickTarget) clickTarget = { fp: hitObj.id }; hitId = null; hitObj = null }
      /* ... in a cross-aisle (cross-aisle round, utils/crossAisleTool.js): a click picks it, a drag along the run moves
         it in whole bays (with Pan too — a press on an object moves it); anything else pressed: the pick goes */
      if (onFloor && evt.button === 0 && !evt.shiftKey) {
        const ca = crossAisleAt(st.objects, world)
        if (ca) {
          const pickIt = () => {
            const s = useCanvasStore.getState()
            pickedOnPlan(); s.clearSelection(); s.setActiveWall(null)
            useCrossAislePick.setState({ pick: { fpId: ca.fpId, rot: ca.rot, at: (ca.lo + ca.hi) / 2 }, drag: null })
          }
          // (dealer-fixes-a 2) in the selected building, with another on the plan: a drag is the building's, a click picks the cross-aisle
          const own = heldBuilding(st, world.x, world.y)
          if (own) { beginDrag(own.id, world, evt); if (objDrag.current) { objDrag.current.click = pickIt; return } }
          pickIt()
          crossDrag.current = { c: ca, from: world, d: 0 }
          return
        }
      }
      clearCrossAislePick()
      /* ... inside a section's empty area (STUDIO.md §7a Sections): a click selects the section, not the building; the
         section selected, a press there moves it with its racks (past 6 px — under that it is a click); not selected, a
         drag is the floor's as ever (Pan: pans) */
      if (onFloor && evt.button === 0 && !evt.shiftKey) {
        const sec = sectionAt(st.objects, world.x, world.y, o => isSelectable(st.layers, o))
        if (sec) {
          if (st.selectedIds.length === 1 && st.selectedIds[0] === sec.id && isPickable(st.layers, sec)) { pickedOnPlan(); beginDrag(sec.id, world, evt); return }
          if (!clickTarget || clickTarget.fp) clickTarget = { section: sec.id }
        }
      }
      /* (dealer-fixes-a 2) ... of the selected building, with another one on the plan: a drag moves the building (with Pan too —
         a press on an object moves it), never the canvas; a click is the click as ever */
      if (onFloor && evt.button === 0 && !evt.shiftKey) {
        const own = heldBuilding(st, world.x, world.y)
        if (own) {
          const click = clickTarget
          beginDrag(own.id, world, evt)
          if (objDrag.current) { objDrag.current.click = () => clickOn(click); return }
        }
      }

      /* Shift held → ALWAYS arm a marquee candidate over a plain object
         BODY (a floor plan's interior included) — CanvasArea's own rule
         ("works anywhere including inside fp"). Before this fix the plain
         `if (hitId) {...}` block below ran first regardless of shift, so a
         shift+drag starting on an object's body (most visibly a floor
         plan, whose whole footprint answers hitTest's Pass 3) fell into
         "select it and start a move" and no marquee ever appeared — the
         fix is moving WHERE this check runs, not changing what it does.

         A plain shift+CLICK (no real drag) still has to toggle the object
         under the cursor in/out of the selection — nextSelection's own
         shiftKey branch, which used to run unconditionally via
         selectFromHit before this fix. The SVG engine gets that for free
         from a SEPARATE native `click` listener on each object's own DOM
         element, decided independently of whatever its mousedown armed;
         canvas2 funnels everything through this one mousedown, so the
         equivalent is capturing hitId now and falling back to it at
         mouseup, ONLY if the gesture never actually moved (movedEnough) —
         a real drag still means marquee, the same drag/click split every
         other gesture here already makes. */
      /* Bay runs (STUDIO.md §7a Moving): Shift+drag along a row picks the bays it crosses in that row and adds them to
         the bays picked (a row selection is replaced: never rows and bays). A Shift+press with no drag is the Shift+click. */
      if (evt.shiftKey && evt.button === 0 && hitObj && isBayRack(hitObj)) {
        const start = hitTestBay(hitObj, world.x, world.y, st.gridSize)
        const base = selectionLevel(st) === 'bays' ? pickedBays(st) : []
        bayRun.current = { rackId: hitId, from: world, sx: evt.clientX, sy: evt.clientY, start, side: start == null ? null : bayHalfAt(hitObj, world.x, world.y, st.gridSize), base, moved: false }
        return
      }
      if (evt.shiftKey) {
        marqueeRef.current = { from: world, sx: evt.clientX, sy: evt.clientY, moved: false, clickHitId: hitId, shift: true }
        return
      }
      /* A drag on a building's floor draws a box: it selects rows (STUDIO.md §7) — Shift+drag adds them. A click there
         (no drag) clears the selection. Outside the building, and with the Pan tool, a drag still pans. */
      // ... and with Select, a drag from the canvas outside the building too (STUDIO.md §7a); a click there clears
      if (!hitId && evt.button === 0 && (onFloor ? st.activeTool !== TOOLS.PAN : st.activeTool === TOOLS.SELECT)) {
        marqueeRef.current = { from: world, sx: evt.clientX, sy: evt.clientY, moved: false, clickHitId: null, shift: false, floor: true, click: clickTarget }
        return
      }

      /* (rack-fixes 3) Tab then drag: the selection is an object stacked UNDER the one on top here (Tab took it — or a click
         on it where it shows): a drag moves the selected object, not the one drawn over it. A click without a drag still
         picks the topmost (Rule 9 — on the release). Never the building or a section under the pointer: those are the
         floor, and a press on a rack in a selected building still moves that rack. */
      if (hitId && evt.button === 0 && !evt.shiftKey && st.selectedIds.length && !st.selectedIds.includes(hitId)) {
        const under = stackAt(st.objects, st.layers, world.x, world.y, view.current.zoom, st.gridSize || 40)
        const target = under.find(id => st.selectedIds.includes(id))
        const tObj = target && st.objects.find(o => o.id === target)
        if (tObj && !FP_SET_INPUT.has(tObj.type) && tObj.type !== 'section_area' && tObj.type !== 'racking_area' && isPickable(st.layers, tObj)) {
          const top = hitId
          beginDrag(target, world, evt)
          if (objDrag.current) { objDrag.current.click = () => selectFromHit(top, false, world); return }
        }
      }

      if (hitId) {
        if (evt.button !== 0) return
        /* With bays picked, a press on a row that owns them arms the MOVE of the rows of the picked bays, the bays
           staying picked (STUDIO.md §7a Moving); only a click — released under the move threshold — is the click as
           ever (on the release, objDrag.drill). */
        if (hitObj && isBayRack(hitObj) && selectionLevel(st) === 'bays' && pickedBays(st).some(e => sectionIds(st.objects, hitId, st.gridSize || 40).includes(e.objId))) {
          beginDrag(hitId, world, evt, withSections(st.objects, bayOwners(st), st.gridSize || 40))
          if (objDrag.current) objDrag.current.drill = { hitId, world }
          else selectFromHit(hitId, false, world)
          return
        }
        /* A press on the row already selected (a pair too, its flue included) arms its MOVE: a drag moves it, and
           only a click — released under the drag threshold — drills to the bay (on the release, objDrag.drill).
           Drilling at the press made every drag of a selected row start at the bay level (STUDIO.md §7). */
        if (hitObj && isBayRack(hitObj) && selectionLevel(st) === 'rows') {
          const sec = sectionIds(st.objects, hitId, st.gridSize || 40)
          if (st.selectedIds.length === sec.length && sec.every(id => st.selectedIds.includes(id))) {
            beginDrag(hitId, world, evt)
            if (objDrag.current) objDrag.current.drill = { hitId, world }
            else selectFromHit(hitId, false, world)
            return
          }
        }
        /* forcePan (space/middle) already sent us past this whole block, so
           reaching here means neither is held — a plain left-press on an
           object always selects it and arms its drag. */
        // a section already selected, pressed on its name: a click there renames it in place (a drag still moves it)
        const renameable = hitObj && hitObj.type === 'section_area' && !evt.shiftKey && st.selectedIds.length === 1 && st.selectedIds[0] === hitId && onLabel(hitObj, world.x, world.y, view.current.zoom, st.objects)
        selectFromHit(hitId, !!evt.shiftKey, world)
        /* A racking area is selected, never dragged: it is resized by its
           edges, and moving only its outline would leave its racks behind. */
        if (hitObj && hitObj.type === 'racking_area') return
        beginDrag(hitId, world, evt)
        if (renameable && objDrag.current) objDrag.current.click = () => useSectionRename.setState({ id: hitId })
        return
      }
    }

    /* `force`: space or the middle button — a pan by intent, never a deselect; `moved`: set once it really moves */
    pan.current = { sx: evt.clientX, sy: evt.clientY, panX: view.current.panX, panY: view.current.panY, force: forcePan, moved: false, click: clickTarget }
    setCursor('grabbing')
  }

  /* Hover-only cursor feedback: which resize/rotate cursor to show BEFORE a
     press, from the same handleHitTest/cursorForHandle pair the actual
     press (onStageMouseDown) and paint (ResizeHandlesOverlay) already use —
     so the cursor a handle shows and the handle a click lands on can never
     disagree. Only runs while nothing else owns the cursor: any active
     gesture (pan/drag/marquee/resize) keeps setting it from its own
     mousemove/mouseup, and held space always means grab. */
  const onStageMouseMove = (e) => {
    if (pan.current || objDrag.current || marqueeRef.current || resizeDrag.current || groupRotateDrag.current || fpRotateDrag.current || bayRun.current || colLine.current || sectionPoint.current || shapeEdit.current || crossDrag.current || tunnelDrag.current || dimDrag.current) { setFlueHover(null, null); clearHoverTarget(); return }
    if (spaceDown.current) { clearHoverTarget(); return }
    const stage = stageRef.current
    if (!stage) return
    const p = stage.getPointerPosition()
    if (!p) return
    const world = screenToWorld(view.current, p)
    const st = useCanvasStore.getState()

    // a row being placed follows the mouse
    if (usePlacement.getState().active) {
      movePlacement(useCanvasStore, world, view.current.zoom, undefined, { noSnap: snapOffKey(e && e.evt) })   // (rack-followup 6) Alt: no snap
      setCursor(usePlacement.getState().active?.blocked ? 'not-allowed' : 'copy')
      return
    }

    /* the flue of a pair's bay under the pointer, once the pair is the one selected: that bay painted on BOTH halves,
       so the next click there reads as picking both sides (utils/baySides.js) — before that, a click picks the pair */
    {
      const id = hitTest(st.objects, st.layers, world.x, world.y, view.current.zoom, st.gridSize)
      const sec = id ? sectionIds(st.objects, id, st.gridSize || 40) : []
      const o = id && st.selectedIds.length === sec.length && sec.every(x => st.selectedIds.includes(x)) && st.objects.find(q => q.id === id)
      const bay = o && o.type === 'rack_double_row' && bayHalfAt(o, world.x, world.y, st.gridSize) == null ? hitTestBay(o, world.x, world.y, st.gridSize) : null
      setFlueHover(bay != null ? o.id : null, bay != null ? bay : null)
      // a racking area under the pointer (by its edge) is drawn while hovered (areaHover.js)
      const ao = id && st.objects.find(q => q.id === id)
      setAreaHover(ao && ao.type === 'racking_area' ? ao.id : null)
    }
    // hover highlights exactly what a click would select (STUDIO.md §7a — hoverTarget.js)
    if (isPlainTool(st.activeTool)) setHoverTarget(predictClick(st, world, view.current.zoom))
    else clearHoverTarget()

    let next = 'default'
    if (st.selectedIds.length === 1) {
      const sel0 = st.objects.find(o => o.id === st.selectedIds[0]), selected = sel0 && isPickable(st.layers, sel0) ? sel0 : null
      if (selected && objHasResizeHandles(selected, PORTED_RACK_TYPES)) {
        const handle = handleHitTest(selected, world.x, world.y, view.current.zoom)
        if (handle) next = cursorForHandle(handle, selected.rotation)
      } else if (selected && isFloorPlan(selected)) {
        if (fpRotateHandleHitTest(selected, st.gridSize, view.current.zoom, world.x, world.y)) next = 'alias'
        else {
          // its resize handles (fpHandles.js): a side square resizes along its wall's normal, a corner both ways
          const fh = isPickable(st.layers, selected) ? fpHandleHit(selected, world.x, world.y, view.current.zoom) : null
          if (fh) {
            const v = selected.fpVerts || [], i = parseInt(fh.split('_')[1], 10), a = v[i], b = v[(i + 1) % v.length]
            if (fh.startsWith('wall_')) next = a && b && Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? 'ns-resize' : 'ew-resize'
            else { const c = v.reduce((s, p) => ({ x: s.x + p.x / v.length, y: s.y + p.y / v.length }), { x: 0, y: 0 }); next = a && (a.x - c.x) * (a.y - c.y) > 0 ? 'nwse-resize' : 'nesw-resize' }
          }
        }
      }
    }
    // a gridline's bubble (col-bubbles round): the move arrow along its line's axis, while it can be dragged; a value of the
    // chain: a text cursor, the value underlined, "Click to type" (DragBay.jsx ChainHint)
    let chainHover = null
    if (next === 'default') {
      const bb = bubbleAt(world, view.current.zoom), bg = bb && st.objects.find(o => o.id === bb.gridId)
      if (bg && pickableIn(st.layers)(bg)) next = bb.axis === 'x' ? 'ew-resize' : 'ns-resize'
      else {
        const cv = chainAt(world, view.current.zoom), cg = cv && st.objects.find(o => o.id === cv.gridId)
        if (cg && pickableIn(st.layers)(cg)) { next = 'text'; chainHover = cv }
        else { const dg = doorGapAt(world, view.current.zoom), dd = dg && st.objects.find(o => o.id === dg.door); if (dd && pickableIn(st.layers)(dd)) next = 'text' }
      }
    }
    setChainHover(chainHover)
    if (next === 'default') {
      const wallHit = fpWallHitTest(st.objects, st.layers, world.x, world.y, view.current.zoom, st.gridSize)
        // (dealer-fixes-a 2) the selected building's floor, with another building on the plan: a drag there moves it
        || (heldBuilding(st, world.x, world.y) && FP_SET_INPUT.has(st.objects.find(o => o.id === hitTest(st.objects, st.layers, world.x, world.y, view.current.zoom, st.gridSize))?.type))
      if (wallHit) {
        /* a wall selects or moves the building — it never resizes it (its handles do: fpHandles.js) */
        next = 'move'
      }
    }
    setCursor(next)
  }

  /* Without this, a resize-cursor set by a hover right at the canvas edge
     sticks after the pointer leaves — onStageMouseMove never fires again to
     clear it since the mouse is no longer over the Stage. Only relevant when
     idle: an active gesture is already on window-level move/up and keeps
     going (and setting its own cursor) even off-canvas. */
  const onStageMouseLeave = () => {
    setFlueHover(null, null)
    setChainHover(null)
    setAreaHover(null)
    clearHoverTarget()
    if (pan.current || objDrag.current || marqueeRef.current || resizeDrag.current || groupRotateDrag.current || fpRotateDrag.current || colLine.current) return
    setCursor(spaceDown.current ? 'grab' : 'default')
  }

  /* Pan, marquee AND object drag all take their moves on WINDOW: a
     Stage-bound gesture dies the moment the pointer leaves the canvas — over
     the right panel, or past the window edge — leaving it stuck mid-drag.
     Window capture ends every one of these where the mouse actually ends,
     and it is the ONLY place that moves a dragged object now that Konva's
     own drag capture is gone. */
  useEffect(() => {
    const move = (evt) => {
      // (dimensions E) your own dimension dragged: its line to a new offset, across its measure only
      const dd0 = dimDrag.current
      if (dd0) {
        const stage = stageRef.current
        if (!stage) return
        const box = stage.container().getBoundingClientRect(), w = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        if (!dd0.moved && Math.hypot(w.x - dd0.from.x, w.y - dd0.from.y) * view.current.zoom < MOVE_THRESHOLD) return
        dd0.moved = true
        useCanvasStore.getState().updateObject(dd0.id, dd0.axis === 'y' ? { x: dd0.x0 + (w.x - dd0.from.x) } : { y: dd0.y0 + (w.y - dd0.from.y) })
        return
      }
      const td = tunnelDrag.current
      if (td) {
        // whole bays along the run, kept inside its racks
        const stage = stageRef.current
        if (!stage) return
        const box = stage.container().getBoundingClientRect(), st = useCanvasStore.getState(), gs = st.gridSize || 40
        const w = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        const [lo, hi] = tunnelRange(td.t)
        const d = Math.max(lo, Math.min(hi, Math.round((td.t.rot ? w.y - td.from.y : w.x - td.from.x) / tunnelPitch(td.t, gs))))
        if (d !== td.d || !useTunnelPick.getState().drag) { td.d = d; useTunnelPick.setState({ drag: { d } }) }
        return
      }
      const cd = crossDrag.current
      if (cd) {
        // whole bays along the run — a run 3 bays or more, or 0 (the row's end): never 1 or 2 (tunnel round); the runs read live
        const stage = stageRef.current
        if (!stage) return
        const box = stage.container().getBoundingClientRect(), st = useCanvasStore.getState(), gs = st.gridSize || 40
        const w = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        const d = snapMove(st.objects, cd.c, (cd.c.rot ? w.y - cd.from.y : w.x - cd.from.x) / bayPitch(cd.c, gs))
        if (d !== cd.d || !useCrossAislePick.getState().drag) { cd.d = d; useCrossAislePick.setState({ drag: { d, labels: runsAt(st.objects, cd.c, d, gs) } }) }
        return
      }
      const br = bayRun.current
      if (br) {
        if (!br.moved && !movedEnough({ x: br.sx, y: br.sy }, { x: evt.clientX, y: evt.clientY })) return
        br.moved = true
        const stage = stageRef.current, st = useCanvasStore.getState(), r = st.objects.find(o => o.id === br.rackId)
        if (!stage || !r || br.start == null) return
        const box = stage.container().getBoundingClientRect()
        const w = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        const end = bayAlongRun(r, w, br.from, st.gridSize)
        if (end == null) return
        const lo = Math.min(br.start, end), hi = Math.max(br.start, end), entries = []
        for (let i = lo; i <= hi; i++) entries.push({ objId: r.id, bayIdx: i, side: br.side })
        selectBays(useCanvasStore, [...(br.base || []), ...entries])
        return
      }
      const rd = resizeDrag.current
      if (rd) {
        setDragging(true)
        const stage = stageRef.current
        if (!stage) return
        const box = stage.container().getBoundingClientRect()
        const pos = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        const st = useCanvasStore.getState()
        const { objId, handle, origObj, startWorld } = rd
        // (d1-final) the pointer truly moved: a press on a handle that never moves commits nothing (a double-click on a
        // polyline's side, where a box handle sits, adds its point once — no second, empty undo step)
        if (!rd.moved && Math.hypot(pos.x - startWorld.x, pos.y - startWorld.y) * view.current.zoom >= 3) rd.moved = true
        if (!rd.moved) return      // under 3 px: not a drag yet — nothing changes

        if (handle === 'rotate') {
          /* Same flow as CanvasArea.jsx: angle from the UNSNAPPED pointer
             around the object's own (unrotated) bounds centre, 5deg steps
             normally, 45deg holding shift. */
          const b = getObjectBounds(origObj)
          const rcx = b.x + b.width / 2
          const rcy = b.y + b.height / 2
          const angle = Math.atan2(pos.y - rcy, pos.x - rcx) * 180 / Math.PI + 90
          const snapDeg = evt.shiftKey ? 45 : 5
          const snapped = ((Math.round(angle / snapDeg) * snapDeg) % 360 + 360) % 360
          st.updateObject(objId, { rotation: snapped })

          /* Same-frame handle tracking: don't wait for React to re-render
             ResizeHandlesOverlay with the new rotation. */
          const grp = findHandlesGroup(stage, objId)
          if (grp) {
            syncHandleOverlayNode(grp, { ...origObj, rotation: snapped }, view.current.zoom, st.gridSize)
            stage.batchDraw()
          }
          return
        }

        /* Floor-plan wall drag — ported from CanvasArea.jsx's own
           handle.startsWith('wall_') branch, NOT reinvented: move the one
           dragged wall's two shared vertices along the wall's own axis (H
           wall moves in Y, V wall moves in X — applyFpWallDrag works this
           out from the wall's own endpoints, same as CanvasUI). Deliberately
           NOT grid-snapped — CanvasArea only ever magnet-snaps a wall to a
           nearby non-FP object's edge, never to the grid; that magnet-snap
           itself is not ported here (a real but separate refinement, logged
           in CANVAS2_BUGLOG.md rather than silently dropped).

           A real store write every frame, exactly like a rack resize (BUG 9)
           and for the same reason: reshaping fpVerts can change the whole
           polygon, which only a real re-render redraws — and it is why the
           dimension labels and the building itself track this live for
           free, without BUG 12's imperative node-move (that mechanism is
           for gestures that DELIBERATELY skip the store write; this one
           doesn't). mouseup's existing commitObjectUpdate(rd.objId, obj)
           already reads the live object generically, so it needs no
           wall-specific change to land this as one undo entry. */
        if (typeof handle === 'string' && (handle.startsWith('wall_') || handle.startsWith('corner_'))) {
          const corner = handle.startsWith('corner_'), idx = parseInt(handle.slice(corner ? 7 : 5), 10)
          const liveObj = st.objects.find(o => o.id === objId) || origObj
          const updates = corner ? applyFpCornerDrag(liveObj, idx, pos) : applyFpWallDrag(liveObj, idx, pos)
          if (Object.keys(updates).length > 0) {
            st.updateObject(objId, updates)
            stage.batchDraw()
          }
          return
        }

        /* (doors-edit round) a door's end along its wall: that end moves, the other stays — whole inches, a foot wide at
           least, never past the corner or into the door beside it; one undo on the release (as any resize) */
        if (isDoor(origObj) && (handle === 'ml' || handle === 'mr')) {
          const gs = st.gridSize || 40, w = doorWall(origObj, st.objects, gs)
          if (w) {
            const [s0, s1] = spanOf(origObj), p0 = w.axis === 'x' ? startWorld.x : startWorld.y, p = w.axis === 'x' ? pos.x : pos.y
            const inch = gs / 12, step = Math.round((p - p0) / inch) * inch, others = doorsOnWall(st.objects, w, gs).filter(o => o.id !== origObj.id)
            let a = s0, b = s1
            if (Math.abs(p0 - s0) < Math.abs(p0 - s1)) a = Math.min(s1 - gs, Math.max(Math.max(w.lo, ...others.map(o => spanOf(o)[1]).filter(v => v <= s0 + 0.5)), s0 + step))
            else b = Math.max(s0 + gs, Math.min(Math.min(w.hi, ...others.map(o => spanOf(o)[0]).filter(v => v >= s1 - 0.5)), s1 + step))
            st.updateObject(objId, { ...doorPlaced(origObj, w, a, b - a), meta: { ...(origObj.meta || {}), doorWidth: (b - a) / gs } })
            return
          }
        }

        /* Resize. sx/sy mirror CanvasArea's doSnap(pos) — the CURRENT point
           snapped to the grid when snap is on — while startWorld stays the
           RAW point captured at mousedown, exactly like CanvasArea's own
           startX/startY. dx/dy is that mix, not two consistently-snapped
           points; ported as-is rather than "cleaned up". */
        const sx = st.snapToGrid ? snapToGrid(pos.x, st.gridSize, st.snapUnit) : pos.x
        const sy = st.snapToGrid ? snapToGrid(pos.y, st.gridSize, st.snapUnit) : pos.y
        let dx = sx - startWorld.x
        let dy = sy - startWorld.y

        /* Counter-rotate the drag delta into the object's own local space —
           applyResize always operates unrotated. Only rect-shaped objects
           (not lines/circles) need this; every rack type qualifies. */
        const rot = origObj.rotation || 0
        const isRect = 'x' in origObj && !('x1' in origObj) && origObj.type !== 'circle'
        if (rot !== 0 && isRect) {
          const rad = -rot * Math.PI / 180
          const rdx = dx * Math.cos(rad) - dy * Math.sin(rad)
          const rdy = dx * Math.sin(rad) + dy * Math.cos(rad)
          dx = rdx; dy = rdy
        }

        // (a section's edge with Alt held: no snap at all, the grid's neither — sections-3)
        const snapFn = SNAP_FREE.has(origObj.type) || (origObj.type === 'section_area' && snapOffKey(evt))
          ? (v => v)
          : (v => (st.snapToGrid ? snapToGrid(v, st.gridSize, st.snapUnit) : v))
        /* A zone's edge or corner snaps exactly as a zone MOVE does (zoneResizeSnap.js: the move's own smart
           guides — rack faces, walls, other zones, columns — then the grid), the guide lines shown live; Alt
           held: no snap, as for a move. */
        const zoneEdge = typeof origObj.type === 'string' && origObj.type.startsWith('zone_') && !rot
        const noSnap = snapOffKey(evt)
        let updates
        if (zoneEdge) {
          const z = zoneResizeBox(origObj, handle, pos.x - startWorld.x, pos.y - startWorld.y, {
            objects: snapTargets(st.objects, st.layers, null), gridSize: st.gridSize, zoom: view.current.zoom,
            snapToGrid: st.snapToGrid, snapUnit: st.snapUnit, noSnap,
          })
          updates = z.box
          setSmartGuides(z.guides)
        } else if (origObj.type === 'circle' && isDrawn(origObj)) updates = resizeCircle(origObj, handle, pos.x - startWorld.x, pos.y - startWorld.y)   // (dealer audit) stays a circle
        else if (origObj.type === 'text') updates = resizeText(origObj, handle, pos.x - startWorld.x, pos.y - startWorld.y, getObjectBounds(origObj))   // (D1) its text height
        // (r3-drive-in) a lane rack the engine runs: whole lanes on its lane sides, whole depth stations on its depth sides
        else if (laneEngineOn(origObj)) updates = laneResize(origObj, handle, dx, dy, st.gridSize || 40)
        // (r6-cantilever) a cantilever: whole columns (one bay each) on its end sides
        else if (origObj.type === 'rack_cantilever') updates = cantResize(origObj, handle, dx, dy, st.gridSize || 40)
        // (r8-carton-flow) a carton flow: whole bays on its end sides
        else if (origObj.type === 'rack_carton_flow') updates = cartonResize(origObj, handle, dx, dy, st.gridSize || 40)
        // (r7-shelving) a shelving run: whole units on its end sides (its depth sides as before)
        else if (origObj.type === 'rack_shelving' && shelfResize(origObj, handle, dx, dy, st.gridSize || 40)) updates = shelfResize(origObj, handle, dx, dy, st.gridSize || 40)
        else updates = applyResize(origObj, handle, dx, dy, snapFn, !!evt.shiftKey)

        /* Anchor-point correction for a rotated rect: growing/shrinking
           shifts the rotation pivot (the object's own centre) unless the
           handle OPPOSITE the one being dragged is kept fixed in WORLD
           space. Ported verbatim from CanvasArea.jsx — this is what
           prevents the resize "bounce" on a turned rack. Always reads
           origObj.x/y for the OLD centre, never updates.x/y (which is
           already the shifted position for a left-handle drag; using it
           here would double-apply the shift). */
        const newW = updates.width, newH = updates.height
        if (rot !== 0 && isRect && newW !== undefined && newH !== undefined) {
          const ow = origObj.width, oh = origObj.height
          const ocx = origObj.x + ow / 2
          const ocy = origObj.y + oh / 2

          const ax = handle.includes('l') ? 1 : handle.includes('r') ? -1 : 0
          const ay = handle.includes('t') ? 1 : handle.includes('b') ? -1 : 0

          const frad = rot * Math.PI / 180
          const cos = Math.cos(frad), sin = Math.sin(frad)
          const alx = ax * ow / 2, aly = ay * oh / 2
          const awx = ocx + alx * cos - aly * sin
          const awy = ocy + alx * sin + aly * cos

          const nalx = ax * newW / 2, naly = ay * newH / 2
          const ncx = awx - (nalx * cos - naly * sin)
          const ncy = awy - (nalx * sin + naly * cos)

          updates.x = ncx - newW / 2
          updates.y = ncy - newH / 2
        }

        /* Live preview, no history — mirrors CanvasArea exactly: a real
           store write every frame (not a Konva-node shortcut the way plain
           object drag uses) because a resize can rewrite beams/lanes/towers,
           which only a real re-render can redraw. mouseup below commits the
           ONE history entry for the whole gesture. */
        /* A racking area or zone stays inside its building: an edge dragged out stops at the
           wall's inner face, and snaps onto it within 8 screen px (utils/floorClamp.js). */
        if (origObj.type === 'racking_area' || (typeof origObj.type === 'string' && origObj.type.startsWith('zone_'))) {
          Object.assign(updates, clampResizeUpdates(st.objects, origObj, updates, { gridSize: st.gridSize, snap: zoneEdge && noSnap ? 0 : 8 / view.current.zoom }))
        }
        /* a section's edge stops at the building's inner wall face and at a neighbour's edge (utils/sectionEdit.js) */
        if (origObj.type === 'section_area') {
          const nb = { x: updates.x ?? origObj.x, y: updates.y ?? origObj.y, w: updates.width ?? origObj.width, h: updates.height ?? origObj.height }
          /* sections-3: the edges the handle moves snap (utils/sectionSnap.js), a dashed guide through the matched edge;
             Alt held: none */
          let secGuides = []
          if (!noSnap) {
            const L = sectionSnapLines(st.objects, new Set([origObj.id]), st.gridSize || 40), tol = SECTION_SNAP_PX / view.current.zoom
            const mx = [], my = []
            if (handle.includes('l')) mx.push(['l', nb.x]); if (handle.includes('r')) mx.push(['r', nb.x + nb.w])
            if (handle.includes('t')) my.push(['t', nb.y]); if (handle.includes('b')) my.push(['b', nb.y + nb.h])
            const r = snapSectionEdges({ x: mx.map(e => e[1]), y: my.map(e => e[1]) }, L, tol)
            if (r.dx && mx.length) { if (mx[0][0] === 'l') { nb.x += r.dx; nb.w -= r.dx } else nb.w += r.dx }
            if (r.dy && my.length) { if (my[0][0] === 't') { nb.y += r.dy; nb.h -= r.dy } else nb.h += r.dy }
            secGuides = r.guides.map(g => (g.axis === 'x' ? { ...g, from: Math.min(g.from, nb.y), to: Math.max(g.to, nb.y + nb.h) } : { ...g, from: Math.min(g.from, nb.x), to: Math.max(g.to, nb.x + nb.w) }))
          }
          const b = clampSectionBox(st.objects, origObj, nb, { gridSize: st.gridSize })
          Object.assign(updates, { x: b.x, y: b.y, width: b.w, height: b.h })
          setSmartGuides(secGuides)
        }

        st.updateObject(objId, updates)

        /* Same-frame handle tracking (see the rotate branch above): the
           squares must move with the object THIS frame, not whenever React
           gets around to re-rendering ResizeHandlesOverlay from the store
           write just above.

           Re-read the object from the store rather than merging
           {...origObj, ...updates}: a bay-quantized applyResize step can
           return {} (the drag hasn't crossed into the next/previous whole
           bay yet), in which case updateObject's Object.assign is a no-op
           and the store KEEPS whatever the last non-empty step committed —
           not origObj. Merging onto origObj in that case paints the handles
           (and the rotate stalk, which computeHandleLayout derives from the
           same bounds) at the pre-drag size while the rack itself is still
           showing the last committed bay count: exactly the "handles at the
           OLD bounds" mismatch, worst on a direction reversal mid-gesture
           (grow past a threshold, ease back — beams stay grown, handles
           snap to the original bounds). Reading the live object keeps this
           and the next frame's real re-render in permanent agreement. */
        const grp = findHandlesGroup(stage, objId)
        if (grp) {
          const liveObj = useCanvasStore.getState().objects.find(o => o.id === objId) || { ...origObj, ...updates }
          syncHandleOverlayNode(grp, liveObj, view.current.zoom, st.gridSize)
          stage.batchDraw()
        }
        return
      }

      const grd = groupRotateDrag.current
      if (grd) {
        setDragging(true)
        /* Same flow as CanvasArea.jsx's groupRotate branch: angle from the
           UNSNAPPED pointer around the drag-start bbox centre, 5deg steps
           normally, 45deg holding shift, delta measured from the FIRST
           snapped angle (not the previous frame) so repeated small moves
           can't accumulate rounding drift. */
        const stage = stageRef.current
        if (!stage) return
        const box = stage.container().getBoundingClientRect()
        const pos = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        const angle = Math.atan2(pos.y - grd.cy, pos.x - grd.cx) * 180 / Math.PI + 90
        const snapDeg = evt.shiftKey ? 45 : 5
        const snapped = Math.round(angle / snapDeg) * snapDeg
        if (grd.startAngle === undefined) { grd.startAngle = snapped; grd.lastAngle = snapped; return }
        if (snapped !== grd.lastAngle) {
          const totalDelta = snapped - grd.startAngle
          const st = useCanvasStore.getState()
          /* Live preview, no history — one real store write per member per
             frame, same "resize/rotate write every frame" pattern as the
             single-object branch above; mouseup below commits ONE history
             entry for the whole group. */
          const updates = applyGroupRotation(grd.base, totalDelta)
          for (const id of grd.ids) {
            const u = updates.get(id)
            if (u) st.updateObject(id, u)
          }
          stage.batchDraw()
          grd.lastAngle = snapped
        }
        return
      }

      const fprd = fpRotateDrag.current
      if (fprd) {
        setDragging(true)
        /* Same angle-from-pointer/5-45deg-snap/delta-from-first-angle flow
           as group rotate, around the FIXED building-centre pivot captured
           at drag-start (fpRotate.js's own header explains why it must
           stay fixed rather than recomputed from live children). */
        const stage = stageRef.current
        if (!stage) return
        const box = stage.container().getBoundingClientRect()
        const pos = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        const angle = Math.atan2(pos.y - fprd.pivot.y, pos.x - fprd.pivot.x) * 180 / Math.PI + 90
        const snapDeg = evt.shiftKey ? 45 : 5
        const snapped = Math.round(angle / snapDeg) * snapDeg
        if (fprd.startAngle === undefined) { fprd.startAngle = snapped; fprd.lastAngle = snapped; return }
        if (snapped !== fprd.lastAngle) {
          const totalDelta = snapped - fprd.startAngle
          const st = useCanvasStore.getState()
          /* Real store write every frame for the fp AND every child —
             BUG 13's own wall-drag pattern, not BUG 12's zero-store-write
             node trick: reshaping fpVerts (and orbiting/spinning N racks)
             is exactly the kind of change only a real re-render redraws,
             which is also what keeps the rotate handle and selection
             outline live-tracking for free (fpRotate.js/FpRotateHandleOverlay's
             own comments). mouseup below commits ONE history entry for
             fp+children together. */
          const updates = applyFpRotation(fprd.fpBase, fprd.childrenBase, fprd.pivot, totalDelta)
          for (const [id, u] of updates) st.updateObject(id, u)
          stage.batchDraw()
          fprd.lastAngle = snapped
        }
        return
      }

      /* (d1-fixes) a polyline's / polygon's point follows the pointer (snapped as the drawing tool snaps; Alt: none), or
         its side moves across itself */
      const se = shapeEdit.current
      if (se) {
        const stage = stageRef.current
        if (!stage) return
        const box = stage.container().getBoundingClientRect()
        const w = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        if (!se.moved && Math.hypot(w.x - se.from.x, w.y - se.from.y) * view.current.zoom < 3) return
        se.moved = true
        const st = useCanvasStore.getState()
        if (se.kind === 'mezz') st.updateObject(se.id, moveOnEdge(se.orig, se.part.kind, se.part.i, w.x, w.y))   // (r9-mezzanine)
        else if (se.kind === 'point') { const q = snapPoint(w, { st, zoom: view.current.zoom, alt: !!evt.altKey, skip: se.id }).p; st.updateObject(se.id, movePointTo(se.orig, se.i, q.x, q.y)) }
        else if (se.kind === 'end') {
          const o = se.orig, fixed = se.i ? { x: o.x1, y: o.y1 } : { x: o.x2, y: o.y2 }
          // the end follows the pointer's travel (its handle may sit behind the tip — d1-polish), snapped as drawing snaps
          const tip = se.i ? { x: o.x2 + w.x - se.from.x, y: o.y2 + w.y - se.from.y } : { x: o.x1 + w.x - se.from.x, y: o.y1 + w.y - se.from.y }
          const q = snapPoint(tip, { st, zoom: view.current.zoom, alt: !!evt.altKey, shift: !!evt.shiftKey, last: fixed, skip: se.id }).p
          st.updateObject(se.id, { ...(se.i ? { x2: q.x, y2: q.y } : { x1: q.x, y1: q.y }), ...(o.type === 'elbow' ? { bend: null } : null) })
        }
        else if (se.kind === 'bend') { const q = snapPoint(w, { st, zoom: view.current.zoom, alt: !!evt.altKey, skip: se.id }).p; st.updateObject(se.id, elbowBendTo(se.orig, q.x, q.y)) }
        else st.updateObject(se.id, moveSideBy(se.orig, se.i, w.x - se.from.x, w.y - se.from.y))
        return
      }
      /* a custom-shape section's point follows the pointer */
      const sp = sectionPoint.current
      if (sp) {
        const stage = stageRef.current
        if (!stage) return
        const box = stage.container().getBoundingClientRect()
        const w = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        sp.moved = true
        // kept on the building's floor and out of every other section (utils/sectionEdit.js)
        const q = clampSectionPoint(useCanvasStore.getState().objects, sp.orig, w.x, w.y, useCanvasStore.getState().gridSize || 40)
        useCanvasStore.getState().updateObject(sp.id, movePoint(sp.orig, sp.i, q[0], q[1]))
        return
      }
      /* a column's line: the axis from the first 6 px of travel, then the line follows the pointer on that axis */
      const cl = colLine.current
      if (cl) {
        const stage = stageRef.current
        if (!stage || !cl.g0) return
        // the bay box settled the drag (Enter: the typed bay; Esc: cancelled — DragBay.jsx): nothing more moves
        if (dragBayConsumed()) return
        // a bubble's line: its axis is known; the drag starts past the same 6 px
        if (cl.bubble && !cl.started) {
          if (Math.hypot(evt.clientX - cl.sx, evt.clientY - cl.sy) < MOVE_THRESHOLD) return
          cl.started = true
          setDragging(true)
          setCursor(cl.axis === 'x' ? 'ew-resize' : 'ns-resize')
          startDragBay(cl.g0, cl.axis, cl.i)                              // the bay before it, live at the chain (DragBay.jsx)
        }
        /* (dealer-fixes-a, round 4, item B) the one column picked: dragged on its own — taken off its grid (a line it was the last of
           goes) and placed again where it is let go, joining the line it lines up with or starting one (utils/gridJoin.js); the
           guide and the one distance while it moves (ColumnTool.jsx); one undo; Esc puts it back */
        // (round 5) the whole grid: moved freely, on whole inches (Alt: as the pointer goes), one undo on the drop
        if (cl.level === 'grid') {
          if (!cl.moved) { if (Math.hypot(evt.clientX - cl.sx, evt.clientY - cl.sy) < MOVE_THRESHOLD) return; cl.moved = true; setDragging(true); setCursor('move'); useColumnLine.setState({ grid: cl.g0.id, grid0: cl.g0 }) }
          const box1 = stage.container().getBoundingClientRect(), w1 = screenToWorld(view.current, { x: evt.clientX - box1.left, y: evt.clientY - box1.top }), inch = (useCanvasStore.getState().gridSize || 40) / 12
          let ddx = w1.x - cl.from.x, ddy = w1.y - cl.from.y
          if (!snapOffKey(evt)) { ddx = Math.round(ddx / inch) * inch; ddy = Math.round(ddy / inch) * inch }
          useCanvasStore.getState().updateObject(cl.g0.id, { x: cl.g0.x + ddx, y: cl.g0.y + ddy })
          return
        }
        /* (round 6, item 2) a free move: the columns `cols` taken off their grid (a line left with none goes, the lines lettered
           again) and carried as single columns — the one pressed leads; placed where they are let go, each joining the line it
           lands on or starting one (utils/gridJoin.js); one distance each way while they move (ColumnTool.jsx); one undo; Esc
           puts them back */
        const freeMove = (cols) => {
          const st0 = useCanvasStore.getState(), g0 = st0.objects.find(o => o.id === cl.g0.id), gs0 = st0.gridSize || 40
          const ctr = (c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 }), dist = (c) => Math.hypot(ctr(c).x - cl.from.x, ctr(c).y - cl.from.y)
          const list = (cols || []).filter(c => c && c.key).sort((p, q) => dist(p) - dist(q))
          if (!g0 || !list.length) return false
          const patch = removeColumns(g0, st0.objects, list.map(c => c.key), gs0)
          useColumnLine.setState({ free: { g0 } })   // (round 8, item 2) the grid as it was: its old position drawn while they move
          cl.level = 'column'; cl.moving = true; cl.armed = false
          setDragging(true); setCursor('move')
          useCanvasStore.setState({ objects: patch ? st0.objects.map(o => (o.id === g0.id ? { ...g0, ...patch } : o)) : st0.objects.filter(o => o.id !== g0.id), selectedIds: [] })
          const items = list.map((c, k) => ({ id: g0.id + ':moving' + (k ? ':' + k : ''), ...oneColumn(ctr(c).x, ctr(c).y, c.w, c.h, { fill: g0.fill, stroke: g0.stroke }) }))
          startPlacement(useCanvasStore, items, { at: cl.from, grab: true, onCancel: () => { const s1 = useCanvasStore.getState(); useCanvasStore.setState({ objects: s1.objects.some(o => o.id === g0.id) ? s1.objects.map(o => (o.id === g0.id ? g0 : o)) : [...s1.objects, g0] }) } })
          return true
        }
        const far = Math.hypot(evt.clientX - cl.sx, evt.clientY - cl.sy) >= MOVE_THRESHOLD
        // several columns picked: they move freely
        if (cl.level === 'group') { if (!far) return; if (!freeMove(cl.cols)) return }
        // a row or a line: a straight drag moves its line (the Move switch); one that goes sideways — at the start, or later more
        // than 8 px and a third of the way it went — moves its columns freely
        if ((cl.level === 'row' || cl.level === 'line') && !cl.bubble && far) {
          const ddx = Math.abs(evt.clientX - cl.sx), ddy = Math.abs(evt.clientY - cl.sy), cross = cl.axis === 'y' ? ddx : ddy, along = cl.axis === 'y' ? ddy : ddx
          const cols = cl.cols || pickedColumns(useCanvasStore.getState())
          if (cl.armed && cross > along) { if (!freeMove(cols)) return }
          else if (!cl.armed && cross > 8 && cross > along / 3) { abandonLineDrag(useCanvasStore, cl.g0); dropDragBay(); if (!freeMove(cols)) return }
        }
        if (cl.level === 'column') {
          if (!cl.moving) { if (!far) return; if (!freeMove([cl.col])) return }
          const box0 = stage.container().getBoundingClientRect()
          movePlacement(useCanvasStore, screenToWorld(view.current, { x: evt.clientX - box0.left, y: evt.clientY - box0.top }), view.current.zoom, undefined, { noSnap: snapOffKey(evt) })
          return
        }
        if (cl.armed) {
          // a row or a line selected: its line moves on its own axis, past the same 6 px (the Move switch)
          if (Math.hypot(evt.clientX - cl.sx, evt.clientY - cl.sy) < MOVE_THRESHOLD) return
          cl.armed = false
          setDragging(true)
          setCursor(cl.axis === 'x' ? 'ew-resize' : 'ns-resize')
          startDragBay(cl.g0, cl.axis, cl.i)
        }
        if (!cl.axis) {
          const dx = evt.clientX - cl.sx, dy = evt.clientY - cl.sy
          if (Math.hypot(dx, dy) < MOVE_THRESHOLD) return
          cl.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'
          cl.i = lineIndexOf(cl.g0, cl.col, cl.axis)
          setDragging(true)
          setCursor(cl.axis === 'x' ? 'ew-resize' : 'ns-resize')
          startDragBay(cl.g0, cl.axis, cl.i)                              // the bay before it, live at the chain (DragBay.jsx)
        }
        const box = stage.container().getBoundingClientRect()
        const w = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        dragLine(useCanvasStore, cl.g0, cl.axis, cl.i, cl.axis === 'x' ? w.x - cl.from.x : w.y - cl.from.y, { noSnap: snapOffKey(evt), zoom: view.current.zoom })
        return
      }

      if (pan.current) {
        const d = pan.current
        if (!d.moved && movedEnough({ x: d.sx, y: d.sy }, { x: evt.clientX, y: evt.clientY })) d.moved = true
        setView({
          zoom: view.current.zoom,
          panX: d.panX + (evt.clientX - d.sx),
          panY: d.panY + (evt.clientY - d.sy),
        })
        return
      }

      const d = objDrag.current
      if (d) {
        const stage = stageRef.current
        if (!stage) return
        const box = stage.container().getBoundingClientRect()
        const world = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
        // a move starts only past MOVE_THRESHOLD (6 screen px); under it the press is a click (STUDIO.md §7a)
        if (!d.moved && !movedEnough({ x: d.sx, y: d.sy }, { x: evt.clientX, y: evt.clientY }, MOVE_THRESHOLD)) return
        if (!d.moved) {
          // re-collect now that React has had a chance to mount a freshly-selected node's outline
          const fresh = collectDragNodes(stage, d.ids)
          if (fresh.length) d.nodes = fresh
          // (gen-lock) the moved nodes lifted into layers of their own: a frame redraws only them (dragLift.js)
          d.lift = liftDragNodes(stage, d.nodes)
        }
        d.moved = true
        setDragging(true)

        let dx = world.x - d.startWorld.x
        let dy = world.y - d.startWorld.y
        // a Row group row moves on one axis only: no drift on the other, ever
        const axisX = Math.abs(dx) >= Math.abs(dy)
        if (d.groupNoSnap) ({ dx, dy } = lockToAxis(dx, dy))
        const lock = () => { if (d.groupNoSnap) { if (axisX) dy = 0; else dx = 0 } }

        const st = useCanvasStore.getState()
        // (drag-perf-bar) only the targets near the dragged objects (snapIndex.js: built once per drag)
        const targetsFor = (objs) => { const t = nearTargets(snapTargets(objs, st.layers, d.movedIds), d, st.objects, st.gridSize || 40, dx, dy); return d.groupNoSnap ? t.filter(o => !d.groupNoSnap.has(o.id)) : t }

        /* Live auto-flue (liveFlue.js) — a rack_double_row dragged over a
           column widens its flue in real time to seat it and shrinks back
           to its base the moment nothing is in the gap any more. This is
           the one case in this whole drag where geometry (not just
           position) changes mid-gesture, so — same trade-off the resize
           handles above already make, for the same reason — it is a REAL
           store write every frame instead of the Konva-node-translation
           preview every other drag here uses: only a real re-render can
           redraw the two row rects and the flue gap at their new depth,
           and it is also what makes the RightPanel's column check/capacity
           update live for free (its own useMemo already depends on
           store.objects — see useColumnCheck.jsx). Scoped to exactly the
           one object this drag actually grabbed (d.flueBase is null for
           every other drag, including a rack_double_row that's part of a
           multi-selection).

           This branches off BEFORE the plain-drag smart-guide block below
           (not after, the way an earlier version of this had it) — the
           flue decision has to be made FIRST, from the RAW pre-snap
           position, so the guide computation can be handed the object's
           TRUE resulting footprint for this frame rather than its
           pre-widened one. Feeding it the stale (base) footprint instead
           was itself a bug: a column-face or rack-edge snap would target
           where the object's edge sat BEFORE this frame's widening, a few
           pixels off from where it visually actually is once the flue has
           grown — "snapping is off/misaligned when the flue is expanded." */
        if (d.flueBase) {
          const fb = d.flueBase
          const { x: rawCenterX, y: rawCenterY } = flueDragCentre(d.origin, d.size, dx, dy)
          const columnGrids = st.objects.filter(o => o.type === 'column_grid')
          const liveFlue = computeLiveFlue(fb, rawCenterX, rawCenterY, columnGrids, st.gridSize)

          /* Smart guides, computed against the object's TRUE current
             footprint (this frame's liveFlue result), not its drag-start
             one — same double-counting concern as the plain-drag path
             below (computeSmartGuides adds dx/dy to whatever bounds it is
             handed), so the substituted x/y is shifted by half of
             whatever the flue has already grown BEFORE dx/dy get added
             back on top by computeSmartGuides itself, so the two together
             reconstruct liveFlue's own x/y exactly rather than double- or
             under-counting the growth. */
          const yShift = (d.size.h - liveFlue.targetHeight) / 2
          const guideObjects = st.objects.map(o => o.id === d.ids[0]
            ? { ...o, x: d.origin.x, y: d.origin.y + yShift, height: liveFlue.targetHeight, flueSpaceIn: liveFlue.targetFlueIn }
            : o)
          // Alt held: no snap at all — no guides, no grid, no in-line (zoneResizeSnap.js snapOffKey)
          const noSnap = snapOffKey(evt)
          const { guides, snapDx, snapDy } = noSnap ? { guides: [], snapDx: null, snapDy: null } : computeSmartGuides(
            d.ids, targetsFor(guideObjects), st.gridSize, view.current.zoom, dx, dy)

          if (snapDx != null) dx = snapDx
          else if (st.snapToGrid && !noSnap) dx = snapToGrid(d.origin.x + dx, st.gridSize, st.snapUnit) - d.origin.x
          if (snapDy != null) dy = snapDy
          else if (st.snapToGrid && !noSnap) dy = snapToGrid(d.origin.y + dy, st.gridSize, st.snapUnit) - d.origin.y
          /* in-line snap (canvas2/inlineSnap.js): an end near another rack's end in its line goes onto
             that rack's end upright, shared — it wins over the guides and the grid on both axes (a dragged
             Row group row: its excluded racks aren't in-line targets either, and the axis lock still wins) */
          if (!noSnap) {
            const pre = flueDragPlacement(d.origin, d.size, dx, dy, liveFlue.targetHeight)
            const here = { ...st.objects.find(o => o.id === d.ids[0]), x: pre.x, y: pre.y, height: liveFlue.targetHeight, flueSpaceIn: liveFlue.targetFlueIn }
            const inl = inlineSnap(here, targetsFor(st.objects), st.gridSize, Math.min(12 / view.current.zoom, st.gridSize))
            if (inl) { dx += inl.ddx; dy += inl.ddy; guides.push(inl.guide) }
          }
          lock()
          d.delta = { dx, dy }

          /* Final position from the (possibly snap-nudged) dx/dy — height
             and flueSpaceIn stay whatever the RAW-position pass above
             decided. A snap nudge is at most a few px (WALL_THRESH/grid
             increment), never enough to plausibly flip whether a column
             is in the gap, so re-deriving the flue state from the
             snapped position too would only risk the flue and the snap
             fighting each other frame to frame for no real benefit. */
          const at = flueDragPlacement(d.origin, d.size, dx, dy, liveFlue.targetHeight)
          // (drag-clean) only the guide it snaps to each way, short (smartGuides.js shownGuides)
          { const o = st.objects.find(q => q.id === d.ids[0]); setSmartGuides(shownGuides(guides, o ? [worldBoundsOf({ ...o, x: at.x, y: at.y, height: liveFlue.targetHeight, flueSpaceIn: liveFlue.targetFlueIn }, st.objects)] : [])) }
          // (gen-lock) held in the drag preview, written to the store once on the drop (dragPreview.js setFluePreview)
          setFluePreview({ id: d.ids[0], x: at.x, y: at.y, height: liveFlue.targetHeight, flueSpaceIn: liveFlue.targetFlueIn })
          if (d.lift) d.lift.draw(); else stage.batchDraw()
          return
        }

        /* Smart guides — CanvasArea's own inline move-drag snap (NOT
           snapToDimPoint, which is the separate dimension-TOOL endpoint
           snap for drawing a new dimension line; this is the "drag an
           existing object near another's edge/centre" feature, computed
           from the RAW pointer delta exactly like CanvasArea does — the
           SVG engine has no grid-snap on a move drag at all, only this.
           A guide snap wins over canvas2's own (non-SVG) grid-snap-while-
           dragging on whichever axis it fires, since it is the more
           precise, deliberately-aimed adjustment; grid-snap is still the
           fallback on an axis with no nearby guide, preserving that
           already-existing canvas2 behaviour rather than replacing it. */
        // Alt held: no snap at all — no guides, no grid, no wall magnet, no in-line (snapOffKey)
        const noSnap = snapOffKey(evt)
        const { guides, snapDx, snapDy } = noSnap ? { guides: [], snapDx: null, snapDy: null } : computeSmartGuides(
          d.ids, targetsFor(st.objects), st.gridSize, view.current.zoom, dx, dy)

        if (snapDx != null) dx = snapDx
        else if (st.snapToGrid && !noSnap) {
          /* Snap the resulting POSITION, not the delta — snapping the delta
             would preserve whatever sub-grid offset the object started with.
             Only the GRABBED object snaps; the rest of the selection moves by
             that same delta, so the set keeps its internal spacing instead of
             each piece collapsing onto its own nearest gridline. */
          dx = snapToGrid(d.origin.x + dx, st.gridSize, st.snapUnit) - d.origin.x
        }
        if (snapDy != null) dy = snapDy
        else if (st.snapToGrid && !noSnap) {
          dy = snapToGrid(d.origin.y + dy, st.gridSize, st.snapUnit) - d.origin.y
        }
        /* a racking area or zone dragged as a body stays inside its building: its leading
           edges stop at (and snap onto) the wall's inner face (utils/floorClamp.js) */
        if (d.ids.length === 1) {
          const g = st.objects.find(o => o.id === d.ids[0])
          if (g && (g.type === 'racking_area' || g.type.startsWith('zone_'))) ({ dx, dy } = clampDragDelta(st.objects, g, dx, dy, { gridSize: st.gridSize, snap: noSnap ? 0 : 8 / view.current.zoom }))
        }
        /* a section (and the racks it carries) stays inside its building and off its neighbours: stopped at the inner
           wall face and at a neighbour's edge (utils/sectionEdit.js) */
        { const secs = d.ids.map(id => st.objects.find(o => o.id === id)).filter(o => o && o.type === 'section_area')
          for (const g of secs) ({ dx, dy } = clampSectionMove(st.objects, g, dx, dy, { gridSize: st.gridSize, moving: secs.map(o => o.id) }))
          /* sections-3: its edges snap onto other sections' edges, the inner walls, zone edges and rack ends within 8 screen
             px (utils/sectionSnap.js — not what moves with it), a dashed guide through the matched edge; then kept in again */
          if (secs.length && !noSnap) {
            if (!d.secLines) d.secLines = sectionSnapLines(st.objects, new Set([...(d.movedIds || []), ...d.ids]), st.gridSize || 40)
            const bs = secs.map(sectionBox), span = { x0: Math.min(...bs.map(q => q.x0)) + dx, x1: Math.max(...bs.map(q => q.x1)) + dx, y0: Math.min(...bs.map(q => q.y0)) + dy, y1: Math.max(...bs.map(q => q.y1)) + dy }
            const r = snapSectionEdges({ x: bs.flatMap(q => [q.x0 + dx, q.x1 + dx]), y: bs.flatMap(q => [q.y0 + dy, q.y1 + dy]) }, d.secLines, SECTION_SNAP_PX / view.current.zoom, span)
            if (r.dx || r.dy) {
              let ndx = dx + r.dx, ndy = dy + r.dy
              for (const g of secs) ({ dx: ndx, dy: ndy } = clampSectionMove(st.objects, g, ndx, ndy, { gridSize: st.gridSize, moving: secs.map(o => o.id) }))
              dx = ndx; dy = ndy
            }
            guides.push(...r.guides)
          } }
        /* in-line snap (canvas2/inlineSnap.js): the grabbed rack's end near another rack's end in its
           line goes onto that rack's end upright, shared — it wins over the guides and the grid (a dragged
           Row group row: its excluded racks aren't in-line targets either, and the axis lock still wins) */
        {
          const g = st.objects.find(o => o.id === d.grabbedId)
          if (g && PORTED_RACK_TYPES.has(g.type) && !noSnap) {
            const inl = inlineSnap({ ...g, x: d.origin.x + dx, y: d.origin.y + dy }, targetsFor(st.objects), st.gridSize, Math.min(12 / view.current.zoom, st.gridSize))
            if (inl) { dx += inl.ddx; dy += inl.ddy; guides.push(inl.guide) }
          }
        }
        /* (dealer-fixes-a, round 3, item 2) one single column dragged: onto a gridline, another column's line or a wall, as it
           snaps while placed (utils/oneColumn.js) — its guides and distances drawn by ColumnGuides.jsx */
        if (d.ids.length === 1 && !noSnap) {
          const g = st.objects.find(o => o.id === d.ids[0])
          if (g && g.type === 'column_grid' && g.single) {
            const s = snapOneColumn(g, st.objects, { x: g.x + dx, y: g.y + dy }, st.gridSize || 40, view.current.zoom)
            if (s.snapped.run) dx = s.x - g.x
            if (s.snapped.cross) dy = s.y - g.y
          }
        }
        lock()
        if (d.doorSlide) {
          const s = d.doorSlide, c0 = s.axis === 'x' ? d.origin.x + d.size.w / 2 : d.origin.y + d.size.h / 2
          const c = Math.max(s.lo + s.half, Math.min(s.hi - s.half, c0 + (s.axis === 'x' ? dx : dy)))
          if (s.axis === 'x') { dx = c - c0; dy = 0 } else { dy = c - c0; dx = 0 }
        }
        d.delta = { dx, dy }
        // (drag-clean) only the guide it snaps to each way, short (smartGuides.js shownGuides); a section's as before
        setSmartGuides(shownGuides(guides, d.ids.map(id => st.objects.find(o => o.id === id)).filter(Boolean).map(o => { const b = worldBoundsOf(o, st.objects); return b ? { ...b, x: b.x + dx, y: b.y + dy } : null })))

        /* Preview by offsetting the nodes themselves: no store write and no
           React render per frame — the guide LINES themselves are the one
           exception (setSmartGuides above), the same lightweight per-frame
           React state marquee already uses; it is a handful of overlay
           nodes, not the object tree BUG 12's node-move trick exists to
           keep off the hot path. */
        for (const n of d.nodes) n.node.position({ x: n.rest.x + dx, y: n.rest.y + dy })
        // aisle warnings and clearance labels follow the drag live
        setDragPreview(d.movedIds, dx, dy)
        if (d.lift) d.lift.draw(); else stage.batchDraw()   // (gen-lock) only the lifted layers (dragLift.js)
        return
      }

      const m = marqueeRef.current
      if (!m) return
      if (!m.moved && !movedEnough({ x: m.sx, y: m.sy }, { x: evt.clientX, y: evt.clientY })) return
      if (!m.moved && m.column) notify(COLS_LOCKED)                     // a drag from a locked column: why its line stays
      m.moved = true
      const stage = stageRef.current
      if (!stage) return
      const box = stage.container().getBoundingClientRect()
      m.to = screenToWorld(view.current, { x: evt.clientX - box.left, y: evt.clientY - box.top })
      setMarquee(normalizeRect(m.from, m.to))
    }
    const upGesture = () => {
      const dc = dimClick.current
      dimClick.current = null
      if (dc) { if (dc.gap) { if (dc.gap.aisleId || dc.gap.dimId) useCanvasStore.getState().selectObject(dc.gap.aisleId || dc.gap.dimId, false); useGapEdit.setState({ edit: dc.gap, plan: null }); return } if (dc.rename) useSectionRename.setState({ id: dc.rename }); else if (dc.chain) useChainEdit.setState({ edit: dc.chain }); else if (dc.doorGap) useDoorGapEdit.setState({ edit: dc.doorGap }); else useDimEdit.setState({ edit: dc }); return }
      const dd1 = dimDrag.current
      dimDrag.current = null
      if (dd1) { if (dd1.moved) { const o = useCanvasStore.getState().objects.find(q => q.id === dd1.id); if (o) useCanvasStore.getState().commitObjectUpdate(o.id, { x: o.x, y: o.y }) } return }
      const td = tunnelDrag.current
      tunnelDrag.current = null
      if (td) {
        if (td.d) moveTunnel(useCanvasStore, td.t, td.d)
        else useTunnelPick.setState({ drag: null })
        return
      }
      const cd = crossDrag.current
      crossDrag.current = null
      if (cd) {
        // one undo per move; a press that never moved: the pick alone
        if (cd.d) moveCrossAisle(useCanvasStore, cd.c, cd.d)
        else useCrossAislePick.setState({ drag: null })
        return
      }
      const se = shapeEdit.current
      shapeEdit.current = null
      if (se) {
        // (d1-final) a click on a point (no drag) picks it — Delete takes it off; a point dropped on its neighbour merges into it
        if (!se.moved) { if (se.kind === 'point') useShapePoint.setState({ id: se.id, i: se.i }); return }
        const st = useCanvasStore.getState(), o = st.objects.find(x => x.id === se.id)
        const m = se.kind === 'point' && o ? mergedOnNeighbour(o, se.i, 6 / view.current.zoom) : null
        if (m) st.updateObject(se.id, m)
        useCanvasStore.getState().commitObjectUpdate(se.id, {})   // one undo step
        return
      }
      const sp = sectionPoint.current
      sectionPoint.current = null
      if (sp) {
        // one undo step for the point moved
        const o = useCanvasStore.getState().objects.find(x => x.id === sp.id)
        if (sp.moved && o) { useCanvasStore.getState().commitObjectUpdate(sp.id, {}); afterSectionResize(useCanvasStore, sp.orig) }
        return
      }
      const cl = colLine.current
      colLine.current = null
      if (cl) {
        // (round 4) a column dragged on its own: placed where it was let go — one undo
        // (round 6) the whole grid pressed off its columns, never moved: a plain click — what is under it
        if (cl.level === 'grid' && !cl.moved && cl.offCol) { const s1 = useCanvasStore.getState(), hid = hitTest(s1.objects, s1.layers, cl.from.x, cl.from.y, view.current.zoom, s1.gridSize); if (hid && hid !== cl.g0.id) s1.selectObject(hid, false); else s1.clearSelection(); return }
        if (cl.level === 'grid') { if (cl.moved) { useColumnLine.setState({ grid: null, grid0: null }); setDragging(false); const g = useCanvasStore.getState().objects.find(o => o.id === cl.g0.id); if (g && (g.x !== cl.g0.x || g.y !== cl.g0.y)) useCanvasStore.getState().commitObjectUpdate(g.id, { x: g.x, y: g.y }); setCursor(spaceDown.current ? 'grab' : 'default') } return }
        if (cl.level === 'column') { if (cl.moving) { setDragging(false); if (!commitPlacement(useCanvasStore)) cancelPlacing() } return }
        // a row or line pressed, never moved: on one of its columns nothing; elsewhere in its outline a plain click — what is under it
        if (cl.armed) { if (cl.offCol) { const s1 = useCanvasStore.getState(), hid = hitTest(s1.objects, s1.layers, cl.from.x, cl.from.y, view.current.zoom, s1.gridSize); if (hid && hid !== cl.g0.id) s1.selectObject(hid, false); else s1.clearSelection() } return }
        // a press that never moved: the click — on the column already picked, back up to the grid
        if (!cl.axis) return                              // (dealer-fixes-a 3) a second click keeps the column (was: the whole grid)
        if (cl.bubble && !cl.started) return   // a click on a bubble: nothing moved
        // settled by the bay box (its own undo step, or cancelled): nothing to write; else the drag's one undo step, the
        // box kept 3 s for a number still typed
        if (dragBayConsumed()) { releaseDragBay(); setCursor(spaceDown.current ? 'grab' : 'default'); return }
        endLineDrag(useCanvasStore, cl.g0)
        releaseDragBay()
        setCursor(spaceDown.current ? 'grab' : 'default')
        return
      }
      const br = bayRun.current
      bayRun.current = null
      // a Shift+press on a row that never moved: the Shift+click
      if (br) { if (!br.moved) shiftClick(br.rackId, br.from); return }
      const pn = pan.current
      pan.current = null
      /* a click (a left press that never moved): on a building's blank floor, the building; on a locked column, that
         column; on empty canvas, nothing selected */
      if (pn && !pn.force && !pn.moved) clickOn(pn.click)

      const rd = resizeDrag.current
      resizeDrag.current = null
      if (useZoneEdit.getState().zoneId) useZoneEdit.setState({ zoneId: null, was: null })
      if (rd) setSmartGuides([])   // a zone edge's snap guides
      if (rd) {
        /* ONE history entry for the whole gesture — commitObjectUpdate pushes
           history; updateObject (used for every frame of the live preview
           above) does not. The object is already fully live-updated in the
           store from the last mousemove, so this is CanvasArea's own
           "commit with the object's own current state" no-op-Object.assign
           pattern: its only real job is the single pushHistory call. */
        const st = useCanvasStore.getState()
        const obj = st.objects.find(o => o.id === rd.objId)
        /* A racking area's edge: the resize is the area's own — trim / fill
           its racks, one history entry, asked first if it has hand edits
           (utils/rackingAreaTool.js). */
        if (obj && obj.type === 'racking_area') {
          const o = rd.origObj
          finishAreaResize(useCanvasStore, rd.objId, { x: o.x, y: o.y, w: o.width, h: o.height }, { gridSize: st.gridSize })
        // nothing moved (a click on a wall or a handle only selects): no history entry — so one Ctrl+Z right after
        // dropping a building and clicking its wall still takes the building away
        } else if (obj && rd.moved !== false && JSON.stringify(obj) !== JSON.stringify(rd.origObj)) {
          st.commitObjectUpdate(rd.objId, obj)
          // a building resized from its handles: the bays that no longer fit go in the same undo step (buildingResize.js)
          if (isFloorPlan(obj) && typeof rd.handle === 'string' && /^(wall|corner)_/.test(rd.handle)) afterBuildingResize(useCanvasStore, rd.origObj)
          // a section made smaller: its rows' bays that no longer fit go in the same undo step (sectionShrink.js)
          if (obj.type === 'section_area') afterSectionResize(useCanvasStore, rd.origObj)
        }
        /* Wall highlight is only for the duration of the drag that's ending —
           CanvasUI clears activeWall on the next click anywhere; canvas2 has
           no WallInputOverlay to keep it alive for, so clearing it here
           (rather than waiting for the next unrelated click) is the simpler
           equivalent for a mouse-only gesture. */
        if (typeof rd.handle === 'string' && rd.handle.startsWith('wall_')) st.setActiveWall(null)
        setCursor(spaceDown.current ? 'grab' : 'default')
        return
      }

      const grd = groupRotateDrag.current
      groupRotateDrag.current = null
      if (grd) {
        /* ONE history entry for the whole group — same no-op-commit pattern
           as the single-object resize/rotate above: every member already
           got its live rotation written via updateObject (no history) on
           each mousemove frame, so committing just ONE of them (any one —
           pushHistory snapshots the whole s.objects array, not just this
           object) is enough to fire the single pushHistory call that makes
           the whole group's rotation one undo. */
        const st = useCanvasStore.getState()
        const firstId = grd.ids[0]
        const obj = firstId && st.objects.find(o => o.id === firstId)
        if (obj) st.commitObjectUpdate(firstId, obj)
        setCursor(spaceDown.current ? 'grab' : 'default')
        return
      }

      const fprd = fpRotateDrag.current
      fpRotateDrag.current = null
      if (fprd) {
        /* ONE history entry for the fp AND every child — same no-op-commit
           pattern as group rotate above: the fp itself (and every child)
           already has its live rotation written via updateObject each
           mousemove frame, so committing just the fp (pushHistory snapshots
           the WHOLE s.objects array, children included) is enough to make
           the whole building's rotation one undo. */
        const st = useCanvasStore.getState()
        const obj = st.objects.find(o => o.id === fprd.fpId)
        if (obj) st.commitObjectUpdate(fprd.fpId, obj)
        setCursor(spaceDown.current ? 'grab' : 'default')
        return
      }

      const d = objDrag.current
      objDrag.current = null
      const flueNow = useDragPreview.getState().flue   // (gen-lock) a live-flue drag's last place and flue, written below
      dropLift()                       // (gen-lock) the lifted nodes back in their own layers before the drop's store write
      clearDragPreview()
      // a press on the selected row that never moved: the click — it drills to the bay under it
      if (d && !d.moved && d.drill) selectFromHit(d.drill.hitId, false, d.drill.world)
      // a Row group row pressed and not moved: the click toggle (groupRowPress)
      if (d && !d.moved && d.click) d.click()
      if (d) {
        if (d.flueBase) {
          /* The live-auto-flue path (mousemove above) already wrote the
             object's final position AND shape to the store every frame —
             there is no Konva-node "rest" to hand back (those nodes were
             never touched; React has been redrawing this object from the
             store directly) and no delta left to apply. Just the one
             history entry for the whole gesture, the same no-op-merge
             pattern resize/rotate use elsewhere in this file. A plain
             click that never crossed the drag threshold never reached the
             live-flue branch at all (same d.moved gate every other drag
             here shares), so there is nothing to commit in that case.

             flueBaseIn is written HERE, explicitly, alongside the no-op
             merge — locking in d.flueBase's own resolved value (whatever
             this drag actually read as ITS base, itself already
             flueBaseIn-first per beginDrag above) as the object's
             permanent base, REGARDLESS of what flueSpaceIn ends up
             committed at (9, 12, whatever a column mid-drag last left it
             at). That is what keeps a future drag's own beginDrag from
             ever reading a widened flueSpaceIn back out as if it were the
             genuine base — see beginDrag's own comment for the failure
             this prevents. */
          if (d.moved) {
            // (gen-lock) the drag held its place and flue in the drag preview: written now, as each frame used to
            if (flueNow && flueNow.id === d.ids[0]) useCanvasStore.getState().updateObject(flueNow.id, { x: flueNow.x, y: flueNow.y, height: flueNow.height, flueSpaceIn: flueNow.flueSpaceIn })
            const st = useCanvasStore.getState()
            const obj = st.objects.find(o => o.id === d.ids[0])
            const s0 = d.startObj
            const back = obj && s0 && ['x', 'y', 'width', 'height', 'flueSpaceIn'].every(k => obj[k] === s0[k])
            /* in a line (canvas2/inlineSnap.js): off any rack it overlaps there, joined to one it now
               shares an end upright with — or, with no free end, back where it was (it was written to
               the store every frame, with no history, so putting it back leaves nothing to undo). A drag
               that ends where it started (a snap put it back) is no change: put back, no history entry. */
            const plan = obj && !back && planInlineDrop(st.objects, d.ids, d.ids[0], 0, 0, st.gridSize)
            if (back) st.updateObject(d.ids[0], { x: s0.x, y: s0.y, height: s0.height, flueSpaceIn: s0.flueSpaceIn })
            else if (obj && !plan) {
              st.updateObject(d.ids[0], { x: s0.x, y: s0.y, width: s0.width, height: s0.height, flueSpaceIn: s0.flueSpaceIn })
            } else if (obj) {
              if (plan.dx || plan.dy) st.updateObject(d.ids[0], { x: obj.x + plan.dx, y: obj.y + plan.dy })
              const now = useCanvasStore.getState().objects.find(o => o.id === d.ids[0])
              if (plan.join) {
                applyJoin(useCanvasStore, plan.join, { rebuildAisles, skipNextAction, newId: nanoid })
                reparentMoved([plan.join.keep])
              } else {
                st.commitObjectUpdate(d.ids[0], flueCommitFields(now, d.flueBase))
                reparentMoved(d.ids)
              }
            }
          }
          setSmartGuides([])
          setCursor(spaceDown.current ? 'grab' : 'default')
          return
        }

        // hand every node back to where it actually rests
        for (const n of d.nodes) n.node.position(n.rest)
        if (d.moved && d.delta && (d.delta.dx || d.delta.dy)) {
          /* In a line (canvas2/inlineSnap.js): the grabbed rack settles off any rack it overlaps in its
             line (the whole selection by the same shift), or with no free end the drag goes back; a
             single rack sharing an end upright with one it matches is joined into it. Still ONE history
             entry either way: moveObjects pushes history itself (and cascades a floor plan to its
             children, which is why the preview moved that same cascade set); a join is one write. */
          const st = useCanvasStore.getState()
          const plan = planInlineDrop(st.objects, d.ids, d.grabbedId, d.delta.dx, d.delta.dy, st.gridSize)
          if (!plan) stageRef.current?.batchDraw()
          else if (plan.join) {
            applyJoin(useCanvasStore, plan.join, { rebuildAisles, skipNextAction, newId: nanoid })
            reparentMoved([plan.join.keep])
          } else {
            // the whole Row group moved: its own move, not an edit of one group row to apply to the others
            if (d.groupMove) skipNextAction()
            // (dealer-fixes-a 2) a building moved: the records of what was placed in it move with it — in the same undo step
            if (d.ids.some(id => isFloorPlan(st.objects.find(o => o.id === id)))) {
              const on = movedIdsFor(st.objects, d.ids), was = st.objects.filter(o => on.has(o.id))
              const now = new Map(recordsMoved(was, was.map(o => (Number.isFinite(o.x) ? { ...o, x: o.x + plan.dx, y: o.y + plan.dy } : o))).map(o => [o.id, o]))
              useCanvasStore.setState({ objects: st.objects.map(o => (o.placed || o.genPlaced) && now.has(o.id) ? { ...o, ...(o.placed ? { placed: now.get(o.id).placed } : {}), ...(o.genPlaced ? { genPlaced: now.get(o.id).genPlaced } : {}) } : o) })
            }
            st.moveObjects(d.ids, plan.dx, plan.dy)
            reparentMoved(d.ids)
          }
        } else {
          stageRef.current?.batchDraw()
        }
        setSmartGuides([])
        setCursor(spaceDown.current ? 'grab' : 'default')
        return
      }

      const m = marqueeRef.current
      marqueeRef.current = null
      if (m && m.moved && m.to) {
        const st = useCanvasStore.getState()
        const rect = normalizeRect(m.from, m.to)
        /* a hidden or locked layer is never caught (utils/layers.js) */
        const ok = pickableIn(st.layers)
        const ids = objectsInMarquee(st.objects, rect, { isVisible: ok })
        /* Guarantee a shift-marquee NEVER leaves a floor plan or column
           grid selected — NOT just that it never ADDS one (objectsInMarquee
           already excludes both from what it catches, BUG 26/28), but that
           one selected by something EARLIER (a plain click on the building
           or grid before this drag ever started, entirely unrelated to
           this gesture) doesn't survive it either. selectMultiple only
           ever ADDS — st.selectedIds.push(id) for ids not already present
           — it was never going to remove a pre-existing entry no matter
           what objectsInMarquee returned, which is exactly BUG 26's fix
           looking complete in isolation while the actual symptom (BUG 27:
           pre-selecting the building, THEN marqueeing, left it selected
           afterward) came from the selection this drag STARTED with, not
           the one it computed. A marquee redefines what its own rectangle
           covers; it should never inherit a building/grid selection from a
           moment before it existed. isMarqueeExcluded is the SAME
           predicate objectsInMarquee itself uses, so the two can never
           disagree on what "the marquee excludes" means. */
        /* One selection rule (STUDIO.md §7): a box selects ROWS — the racks it touches, each with its whole section,
           and the other objects it touches — never bays. Shift+drag adds them to the rows selected (a bay
           selection first steps up to its rows); a plain drag replaces the selection. */
        // ... and with the racks, every other kind it catches — zones, doors, text (STUDIO.md §7a Levels: kinds mix)
        const caught = ids
        /* (dealer-fixes-a 3) ... or the columns it touches: when it touches nothing else, and Shift+drag with columns picked */
        const have = m.shift ? pickedColumns(st) : []
        const cols = have.length || (!caught.length && !m.shift) ? columnsInBox(st.objects, st.layers, { x: rect.x, y: rect.y, w: rect.width, h: rect.height }, st.gridSize || 40).filter(c => !have.length || c.gridId === have[0].gridId) : []
        const base = !m.shift ? [] : (selectionLevel(st) === 'bays' ? bayOwners(st) : st.selectedIds.filter(id => !isMarqueeExcluded(st.objects.find(o => o.id === id))))
        if (cols.length) { pickedOnPlan(); pickColumns(useCanvasStore, [...have, ...cols.filter(c => !have.some(p => Math.abs(p.x - c.x) < 0.5 && Math.abs(p.y - c.y) < 0.5))]) }
        else if (!have.length) selectRows(useCanvasStore, [...base, ...caught.filter(id => !base.includes(id))])
        setStickyBayMode(false)
        if (!m.shift) st.setActiveWall(null)
      } else if (m && !m.moved && m.column) {
        // a click on a locked column: that column (columnPick.js)
        setStickyBayMode(false); pickedOnPlan()
        clickColumn(useCanvasStore, m.column)
      } else if (m && !m.moved && m.floor) {
        // a click on the floor: the building
        clickOn(m.click)
      } else if (m && !m.moved && m.clickHitId) {
        /* The shift+drag never actually moved — a plain shift+click on an
           object's body, which still has to toggle it (see the mousedown
           comment above): the same selectFromHit a non-shift click already
           calls, just deferred to here so a genuine drag still wins the
           marquee interpretation instead. selectFromHit's own hitTestBay
           call already handles a single-bay pick for a plain click; a
           rubber-band-only concept like the cross-row bay marquee above
           has no rect to test here, so it does not run for the click
           fallback at all. */
        /* In bay mode (a bay selection is active), Shift+click on a bay
           toggles just that bay — see selection.js's toggleBaySelection. */
        /* Shift+click stays at the level the selection is at (STUDIO.md §7): with bays picked it adds or removes the
           bay under it, in any row (in a pair's flue, both sides); with rows, it adds or removes the row — its whole
           section. Never a mix: a Shift+click at the bay level on anything that is not a bay does nothing. */
        shiftClick(m.clickHitId, m.from)
      }
      setMarquee(null)
      setCursor(spaceDown.current ? 'grab' : 'default')
    }
    // the drop: whatever the gesture committed, the full column check runs once now
    // whatever the gesture, its live preview ends with it (the clearance tags drawn from it go — STUDIO.md §7)
    const up = () => { try { upGesture() } finally { dropLift(); setDragging(false); clearDragPreview() } }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
  }, [])

  const onWheel = (e) => {
    e.evt.preventDefault()
    const st = stageRef.current
    if (!st) return
    const p = st.getPointerPosition()
    if (!p) return
    setView(zoomAtPoint(view.current, p, wheelFactor(e.evt.deltaY, e.evt.deltaMode)))
  }

  /* Fits the whole drawing into view — the whole-building view is where this
     canvas has to be judged, so it should be one gesture away. Shared by the
     visible Fit button, double-click, and the auto-fit-on-load effect below,
     so all three ways of asking "show me everything" agree. Returns the view
     it applied (or null if there was nothing to fit yet), so a caller can
     tell whether it actually happened.

     Reads the store and the Stage's OWN current container size directly,
     rather than trusting the `objects`/`size` closed over from this render:
     a caller reached through a timer (the auto-fit debounce below) would
     otherwise fit against whatever was current when that timer was
     SCHEDULED, not when it actually FIRES — stale by exactly the length of
     the delay. */
  /* The plan goes in the canvas's free area (STUDIO.md §1): between the left rail and the right card, above the Tally
     drawer when it is open — studio/fitInset.js reads them as shown. `inset`: { left, right, bottom } px to use instead. */
  const fitToContent = (inset) => {
    const st = useCanvasStore.getState()
    const container = stageRef.current?.container()
    const liveSize = container ? { w: container.clientWidth, h: container.clientHeight } : size
    const I = inset || fitInset(container)
    const bottom = Math.max(0, Math.min(liveSize.h * 0.8, I.bottom || 0))
    const left = Math.max(0, Math.min(liveSize.w * 0.4, I.left || 0)), right = Math.max(0, Math.min(liveSize.w * 0.6, I.right || 0))
    const v0 = fitView(worldBounds(st.objects, st.gridSize), { w: liveSize.w - left - right, h: liveSize.h - bottom })
    const v = v0 && { ...v0, panX: v0.panX + left }
    if (v) setView(v)
    return v
  }

  /* Double-click is otherwise unclaimed on this canvas, but a big view jump
     from a gesture people also reach for while editing (renaming, drilling
     into a bay) is disorienting if it fires by accident — Canvas2.jsx now
     owns a persisted opt-in for it, off by default; the Fit button is the
     always-available control regardless of this setting. */
  const onDblClick = () => { if (dblClickFitEnabled) fitToContent() }

  /* Auto-fit on load, AND every time a NEW floor plan is placed.

     The view seeded into the ref (Canvas2.jsx, from whatever zoom/pan the
     store's autosave restored) can be an arbitrary leftover — including an
     extreme zoom-out from a past session — with nothing to do with what is
     actually on the sheet now. Fitting once on load replaces that leftover
     with the same "whole building" view Fit/double-click produce.

     But it can't stop there: the store's OWN placeFpObject (called by
     generate — CANVAS2.md rule 1, frozen brain, not ours to fix) sets its
     own zoom/pan whenever a floor plan is placed, computed from
     document.getElementById('canvas-container') — the OLD SVG engine's id,
     retired along with the rest of it (CANVAS2_BUGLOG.md's final entry).
     That element never exists now, so this always silently falls back to a
     hardcoded 900x600 guess instead of this canvas's real size, and hands
     back whatever zoom fits the building into THAT — wrong for canvas2's
     actual container, and stale forever after a one-shot latch (a
     regenerate on an already-open project re-triggers the same wrong
     calculation, and nothing was left to correct it a second time).

     Tracking which floor-plan ids have already been fit for, rather than a
     single boolean, re-fits exactly when a NEW building shows up — generate,
     regenerate, or a hand-drawn floor plan — and leaves every ordinary edit
     (move, resize, add a rack by hand, toggle a bay) alone: none of those
     place a new floor plan, so none of them fight the user's own pan/zoom.

     Confirmed root cause of a wrong fit sticking after a generate: traceGenerate's
     own buildQueue places the floor plan, THEN does `await nextFrame()` BEFORE
     adding a single rack (so the "Generating..." progress UI can paint at 0%) —
     racks then arrive in their own batches, each separated by another
     `await nextFrame()`. That yield is a GUARANTEED moment where React commits
     a scene containing the floor plan ALONE. Firing the fit immediately (the
     previous version of this effect, via useLayoutEffect with no wait) could
     latch onto exactly that moment — fitting tightly to the empty building,
     then never revisiting it as the real racks landed a frame later, since no
     NEW floor-plan id appears once they do. That is what made the zoom
     non-deterministic run to run: whichever frame this effect happened to
     see first decided the fit, permanently, for the rest of the session.

     Fixed by waiting for `objects.length` to stop changing for a couple of
     animation frames before trusting it — re-checked on every rAF tick, and
     restarted (via the effect's own cleanup) every time `objects` changes
     again, so a still-arriving batch can never be mistaken for the final
     scene. A plain reload (objects restored all at once, no batching) still
     settles in ~2 frames — imperceptible, and the RIGHT scene every time. */
  const didAnyFit = useRef(false)
  const fittedFpIds = useRef(new Set())
  useLayoutEffect(() => {
    if (!(size.w > 0 && size.h > 0)) return
    const fpIds = objects.filter(isFloorPlan).map(o => o.id)
    const hasNewFp = fpIds.some(id => !fittedFpIds.current.has(id))
    if (didAnyFit.current && !hasNewFp) return

    let raf = 0
    let lastCount = -1
    let stableTicks = 0
    const check = () => {
      const n = useCanvasStore.getState().objects.length
      if (n === lastCount) stableTicks++
      else { stableTicks = 0; lastCount = n }
      if (stableTicks < 2) { raf = requestAnimationFrame(check); return }

      const liveFpIds = useCanvasStore.getState().objects.filter(isFloorPlan).map(o => o.id)
      const v = fitToContent()
      if (v) {
        didAnyFit.current = true
        for (const id of liveFpIds) fittedFpIds.current.add(id)
        return
      }
      /* Nothing to fit to yet — a brand new, still-blank project. Leaving
         the raw store default (zoom 1, tuned for the SVG canvas's close-up
         drawing scale) shows barely ~35ft across on a warehouse-scale
         sheet, which is "loaded zoomed in" before anything has even been
         drawn. A sane starting scale, centred on the origin, gives room to
         draw before there is any content to fit to — applied once; the
         branch above takes over the moment a real floor plan exists. */
      if (!didAnyFit.current) {
        didAnyFit.current = true
        setView({ zoom: EMPTY_CANVAS_ZOOM, panX: size.w / 2, panY: size.h / 2 })
      }
    }
    raf = requestAnimationFrame(check)
    return () => cancelAnimationFrame(raf)
  }, [size.w, size.h, objects])

  /* Space+drag or a middle-button drag pans in any tool (STUDIO.md §7a): the mode tools' own presses hand it here */
  const isForcePan = (evt) => !!evt && (evt.button === 1 || spaceDown.current)
  return { onStageMouseDown, onStageMouseMove, onStageMouseLeave, onWheel, onDblClick, fitToContent, cursor, marquee, smartGuides, isForcePan, groupRowPress, groupCursorAt }
}
