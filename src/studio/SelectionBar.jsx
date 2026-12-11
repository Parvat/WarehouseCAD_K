import { isDrawn } from '../render/drawnShapes'
import { DrawnBar } from './drawnBar'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { toggleLock, isLockedIn } from '../utils/layers'
import { useLocked } from './useLocked'
import { SECTION_COLORS, colorOf } from '../utils/sectionAreas'
import { setSectionColor, duplicateSections } from '../utils/sectionEdit'
import { hasBoundary } from '../utils/sectionAreas'
import { startSectionDoors } from '../utils/doorTool'
import { TOOLS } from '../constants'
import { worldBoundsOf, hitTest, fpWallHitTest } from '../canvas2/hitTest'
import { worldWithOverhang } from '../racks/pbOverhang'
import { screenToWorld } from '../canvas2/viewport'
import { useDragPreview } from '../canvas2/dragPreview'
import { useView, useLiveView } from '../canvas2/live'
import { useLabelPrefs } from '../canvas2/labelPrefs'
import { labelScale } from '../render/labelSize'
import { usePlacement } from '../utils/placement'
import { useRowGroup } from '../utils/rowGroupTool'
import { pickedBays, kindOf } from '../canvas2/selectionLevel'
import { withSections, isOneSection, sectionsOf } from '../canvas2/sections'
import { useColumnPick, selectLevel, columnLevel } from '../canvas2/columnPick'
import { useColumnRepeat, openRepeat, closeRepeat, applyRepeat, gridSpacing, DIRS } from '../utils/columnRepeat'
import { getRackCapacity } from '../utils/capacity'
import { levelsResolver } from '../utils/elevations'
import { useBayLedger } from '../components/RightPanel/useBayLedger'
import { SPLIT_TOOL } from '../utils/splitTool'
import { FILL_TOOL, fillWholeSectionLocked } from '../utils/fillTool'
import { notify } from '../utils/notice'
import { zoneCoverPairs } from '../render/overlapOps'   // (rack-round2 5)
import { rackNumbersNow } from '../utils/rackLines'
import { lineNamer } from '../utils/lineNames'
import { removeZoneRacks } from '../utils/rackingAreaTool'
import { DOOR_TOOL, useDoorTool } from '../utils/doorTool'
import { endTool } from '../utils/toolSwitch'
import { isPlainTool } from '../utils/homeTool'
import { isBeamRack, typeById } from '../utils/elevations'
import { selectionCells, cellTypes } from '../utils/elevSelection'
import { assignSelected } from '../utils/elevTab'
import { nameOf, openSetup, projectOf } from '../utils/project'
import { parseFeet } from '../components/RightPanel/panels/RackingAreaPanel'
import { barLength, parseLength } from '../utils/units'
import { useColumnCheck } from '../generate/useColumnCheck'
import { ZONE_KINDS, zoneKind, zonePaint, zoneTypePatch } from '../utils/zones'   // (zones-fix 1c)
import { COLOURS } from './panel/parts'
import { Popover } from './Popover'
import { startAddDoor } from '../canvas2/zoneDoorStore'
import { B, MONO, pill, Sep, Seg, IconBtn, Chip, Menu, MenuItem, MenuLine } from './barParts'
import { useColumnMove } from '../utils/columnMove'
import { Icon, hasIcon } from './Icon'
import { copySelection, addBayTo, removeBayFrom, rotateQuarter, duplicateSelection, deleteSelection, cutSelection, pasteHere, groupSelectedRows, pickLibraryItem } from './selectionActions'
import { dimReach } from '../render/buildingDims'
import { T_FS, T_FW } from './type.js'
import { C as SX, SHADOW, LINE_W, STATE } from '../theme/style.js'

/* ── The selection bar (STUDIO.md §1, §6; design/studio/Studio.dc.html C1 and C6) ──────────────────────────────────
   A dark pill (radius 12) floating just above the selection — never over it: below it when there is no room above
   (under the top islands) — kept off the rail and the right card, following the pan and the zoom (the store's view).
   Its contents per selection, as the §6 table — every action is the one the card, a key or the library already makes
   (selectionActions.js):
     one rack row   Elevation ▾ | Add bay · Remove bay · Split · Row group · Rotate | Duplicate · Delete · ⋯
     several rows   Apply elevation ▾ | Row group · Delete
     zone           Type ▾ | colour · + Door · Copy | Delete (zones-fix — design/zone2.png frame 2; its name and size are typed on
                    the plan: a double-click on them; Lock Ctrl+L, Duplicate Ctrl+D, both in the right-click menu)
     column grid    none — Show clearances and the lock are in its Properties card (col-grid round; a column picked too)
     aisle label    none (round2 8 — typed in place; its Lock in the card)
     text           Text | Lock · Duplicate · Delete · ⋯ (round2 8 — its options in the card; drawnBar.jsx)
     building/wall  Thickness 3″ 6″ 9″ 12″ | Add door · Wall clearance
   Not drawn while another tool is on, during a drag or a placement, or while a Row group is open (its mode bar is).
   ⋯ More: Lock, the order, Copy, Cut — the card's More → Object / Arrange. The floor's right-click menu (FloorMenu):
   Paste · Fill racking (round2: no Add zone — a zone comes only from the Sections tool's Zone). */

const GAP = 8, TOP_SAFE = 68, EDGE = 16, RAIL_RIGHT = 72
const FP = new Set(['fp_rect', 'fp_l', 'fp_l_mirror', 'fp_t', 'fp_u', 'fp_cross'])
const isZone = (o) => typeof o?.type === 'string' && o.type.startsWith('zone_')
const isColumn = (o) => o?.type === 'column_grid' || o?.type === 'column'
// (D1) the drawn shapes and texts (utils/drawTool.js): their own bar (d1-bar: drawnBar.jsx, design/selbar.png)
const isDrawnOrText = (o) => !!o && (o.type === 'text' || isDrawn(o))
const store = useCanvasStore

/** What the bar is for, and on what: { kind, objs } or null. One selection rule (STUDIO.md §7): bays picked — the bay
 *  bar ('bay': in one row; 'bays': in several); rows — the rack bar for one row (one section: its pieces are one
 *  object — canvas2/sections.js), the rows bar for several. `activeBaySelection`: the store's (left out: none). */
export function barFor(objects, selectedIds, activeWall, activeBaySelection = [], gridSize = 40, column = null) {
  const sel = objects.filter(o => selectedIds.includes(o.id))
  // a column grid, or one column picked out of it: no bar (col-grid round — its card has Show clearances and the lock)
  // (dealer-fixes-a, round 2 — was none: col-grid round) its bar: how a line moves (This line | All after), Lock
  if (column && sel.length === 1 && sel[0].id === column.gridId) return { kind: 'column', objs: [{ id: sel[0].id, type: 'rect', x: column.x, y: column.y, width: column.w, height: column.h }], main: sel[0] }
  if (!sel.length && activeWall) { const fp = objects.find(o => o.id === activeWall.objId); return fp ? { kind: 'building', objs: [fp] } : null }
  const picked = pickedBays({ objects, selectedIds, activeBaySelection })
  if (picked.length) {
    const owners = [...new Set(picked.map(e => e.objId))].map(id => objects.find(o => o.id === id)).filter(Boolean)
    return { kind: owners.length === 1 ? 'bay' : 'bays', objs: objects.filter(o => withSections(objects, owners.map(x => x.id), gridSize).includes(o.id)), bays: picked, owner: owners[0] }
  }
  if (sel.length > 1 && sel.every(isBeamRack) && isOneSection(objects, sel.map(o => o.id), gridSize)) {
    const main = [...sel].sort((a, b) => (b.beams?.length || 0) - (a.beams?.length || 0))[0]
    return { kind: 'rack', objs: sel, main }
  }
  if (sel.length && sel.every(isDrawnOrText)) return { kind: 'drawn', objs: sel }
  if (sel.length === 1) {
    const o = sel[0]
    if (isBeamRack(o)) return { kind: 'rack', objs: sel }
    if (isZone(o)) return { kind: 'zone', objs: sel }
    if (o.type === 'section_area') return { kind: 'section', objs: sel }
    if (o.type === 'column_grid') return { kind: o.single ? 'single-column' : 'column', objs: sel }
    if (isColumn(o)) return null
    // (round2 8 — PP) a dimension (an aisle's width): no floating bar — typed in place on the plan (a click or a double-click
    // on its value), its Lock in its Properties card (was: a bar with Lock)
    if (o.type === 'aisle') return null
    if (FP.has(o.type)) return { kind: 'building', objs: sel }
    return null
  }
  if (sel.length > 1 && sel.every(isBeamRack)) return { kind: 'rows', objs: sel }
  // several kinds together (racks, zones, doors, text — STUDIO.md §7a Levels): only what all of them share, and the count
  if (sel.length > 1 && new Set(sel.map(kindOf)).size > 1) return { kind: 'mixed', objs: sel }
  return null
}

/** How far a selected object's own dimension labels reach past its box (world px; canvas2/DimensionLabels.jsx, drawn at
 *  the label size `lz`): a building's (FpDimLabels) stand 22 out from every wall with an 11-tall pill; a rack's
 *  (RackLabels) run below it and to its right, 14 out — on top only when it is turned 180° or 270°. The bar keeps clear
 *  of them, so a selected object's labels are never under it. */
export function labelReach(o, lz) {
  const pillHalf = (11 * 1.5) / 2
  if (FP.has(o.type)) { const m = dimReach(o, 40, lz); return { top: m.top, side: Math.max(m.left, m.right), bottom: m.bottom } }
  if (o.type === 'rack_row' || o.type === 'rack_double_row') {
    const rot = ((((o.rotation || 0) % 360) + 360) % 360), r = (14 + pillHalf + 2) / lz
    return { top: rot === 180 || rot === 270 ? r : 0, side: r, bottom: r }
  }
  return { top: 0, side: 0, bottom: 0 }
}
/** The selection's box on screen (canvas px): the union of its world boxes (with its labels' reach, at label size
 *  `lz`), through the view. */
export function screenBox(objs, objects, view, lz = null) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const o of objs) {
    const b = worldWithOverhang(o, worldBoundsOf(o, objects))   // (pb-round6 2)
    if (!b) continue
    const m = lz ? labelReach(o, lz) : { top: 0, side: 0, bottom: 0 }
    x0 = Math.min(x0, b.x - m.side); y0 = Math.min(y0, b.y - m.top); x1 = Math.max(x1, b.x + b.width + m.side); y1 = Math.max(y1, b.y + b.height + m.bottom)
  }
  if (!Number.isFinite(x0)) return null
  return { x0: x0 * view.zoom + view.panX, y0: y0 * view.zoom + view.panY, x1: x1 * view.zoom + view.panX, y1: y1 * view.zoom + view.panY }
}

/** Where the bar goes (canvas px), `w` × `h`: centred over the box, GAP above it — below it when above would run under
 *  the top islands — inside the window, off the rail and the right card (`avoid`: its rect). */
export function placeBar(box, w, h, win, avoid = null) {
  let left = (box.x0 + box.x1) / 2 - w / 2
  let top = box.y0 - GAP - h, flipped = false
  if (top < TOP_SAFE) { top = box.y1 + GAP; flipped = true }
  top = Math.max(TOP_SAFE, Math.min(top, win.h - h - EDGE))
  left = Math.max(RAIL_RIGHT + EDGE, Math.min(left, win.w - w - EDGE))
  if (avoid && left + w > avoid.left - EDGE && top < avoid.bottom && top + h > avoid.top) left = Math.max(RAIL_RIGHT + EDGE, avoid.left - EDGE - w)
  return { left, top, flipped }
}

/** Every label pill drawn on the plan (canvas2/LabelOps.jsx and LabelPill name them `label-pill`: dimensions, aisle and
 *  cross-aisle labels, column clearances), as screen rects in `hostEl`'s px { x0, y0, x1, y1 } — only those on screen. */
export function labelRectsOnScreen(hostEl) {
  // the browser's Konva (it sets window.Konva) — not imported: the server render and the tests have no canvas
  const stage = hostEl && ((typeof window !== 'undefined' && window.Konva?.stages) || []).find(s => hostEl.contains(s.container()))
  if (!stage) return EMPTY
  const hr = hostEl.getBoundingClientRect(), cr = stage.container().getBoundingClientRect()
  const ox = cr.left - hr.left, oy = cr.top - hr.top, W = hr.width, H = hr.height
  const out = []
  for (const n of stage.find('.label-pill')) {
    if (!n.isVisible()) continue
    const r = n.getClientRect({ skipShadow: true, skipStroke: true })
    const x0 = r.x + ox, y0 = r.y + oy, x1 = x0 + r.width, y1 = y0 + r.height
    if (x1 < 0 || y1 < 0 || x0 > W || y0 > H || !(r.width > 0)) continue
    out.push({ x0, y0, x1, y1 })
  }
  return out
}
const EMPTY = []
const sameRects = (a, b) => a.length === b.length && a.every((r, i) => Math.abs(r.x0 - b[i].x0) < 0.5 && Math.abs(r.y0 - b[i].y0) < 0.5 && Math.abs(r.x1 - b[i].x1) < 0.5 && Math.abs(r.y1 - b[i].y1) < 0.5)

/** Where the bar goes (canvas px), `w` × `h`, so it covers no label (STUDIO.md §7): above the selection (`box`; just
 *  above it, then above its own labels' reach `reach`), then below, then slid sideways along it, then further up past
 *  whatever label is in the way — inside the window, off the rail and the right card (`card`), never over the selection
 *  or any of `labels` (screen rects). With nowhere clear: placeBar's spot. */
export function placeBarClear(box, reach, w, h, win, card = null, labels = EMPTY) {
  const hits = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
  const cardBox = card ? { x0: card.left - EDGE, y0: card.top, x1: card.right ?? win.w, y1: card.bottom } : null
  const clear = (l, t) => {
    if (t < TOP_SAFE || t + h > win.h - EDGE || l < RAIL_RIGHT + EDGE || l + w > win.w - EDGE) return false
    const q = { x0: l, y0: t, x1: l + w, y1: t + h }
    return !hits(q, box) && !(cardBox && hits(q, cardBox)) && !labels.some(L => hits(q, L))
  }
  const out = (l, t) => ({ left: l, top: t, flipped: t > box.y0 })
  const cx = (box.x0 + box.x1) / 2 - w / 2
  const above = [box.y0 - GAP - h, (reach || box).y0 - GAP - h], below = [box.y1 + GAP, (reach || box).y1 + GAP]
  for (const t of above) if (clear(cx, t)) return out(cx, t)
  for (const t of below) if (clear(cx, t)) return out(cx, t)
  const reachW = Math.max(box.x1 - box.x0, w) / 2 + w
  for (let d = 24; d <= reachW; d += 24) for (const s of [1, -1]) for (const t of [...above, ...below]) if (clear(cx + s * d, t)) return out(cx + s * d, t)
  for (let t = above[1] - 12; t >= TOP_SAFE; t -= 12) if (clear(cx, t)) return out(cx, t)
  for (let t = below[1] + 12; t + h <= win.h - EDGE; t += 12) if (clear(cx, t)) return out(cx, t)
  return placeBar(reach || box, w, h, win, card)
}

/* ── the bars, per selection ── */

/** The selection's elevation (C1 chip), and the elevations to apply (one undo step: assignSelected — the Elevations tab's
 *  Apply to selected rows). */
function ElevationChip({ several = false }) {
  const { objects, T, selectedIds, activeBaySelection, layers } = useCanvasStore(useShallow(s => ({ objects: s.objects, T: s.elevations, selectedIds: s.selectedIds, activeBaySelection: s.activeBaySelection, layers: s.layers })))
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const types = useMemo(() => (T ? cellTypes(objects, T, selectionCells({ objects, selectedIds, activeBaySelection })) : []), [objects, T, selectedIds, activeBaySelection])
  if (!T?.types?.length) return null
  const one = types.length === 1 ? typeById(T, types[0].id) : null
  // a locked rack's elevation is not changed (STUDIO.md §7a Locks)
  const locked = [...selectedIds, ...(activeBaySelection || []).map(e => e.objId)].some(id => isLockedIn(layers, objects.find(o => o.id === id)))
  // the chip: the level count (C1's "6 levels"); its full name is the hover title and the menu's
  const levels = (t) => `${t.levels?.length || 0} level${t.levels?.length === 1 ? '' : 's'}`
  const label = several ? 'Apply elevation' : one ? levels(one) : 'Mixed'
  const title = several ? 'Apply an elevation to the selected rows' : one ? nameOf(T, one) : `Mixed: ${types.map(x => { const y = typeById(T, x.id); return y ? nameOf(T, y) : '—' }).join(', ')}`
  return (
    <>
      <Chip chipRef={ref} open={open} swatch={!several && one ? one.color : null} label={several ? 'Apply elevation' : 'Elevation'} title={title} locked={locked} onClick={() => setOpen(o => !o)}>{label}</Chip>
      {open && !locked && (
        <Menu label="Elevations" anchor={ref.current} onClose={() => setOpen(false)}>
          {T.types.map(t => <MenuItem key={t.id} swatch={t.color} onClick={() => { assignSelected(store, t.id); setOpen(false) }}>{nameOf(T, t)}</MenuItem>)}
        </Menu>
      )}
    </>
  )
}

/** The More items: Lock, the order, Copy, Cut (the card's More → Object, Arrange) — the ⋯ menu's and the object's
 *  right-click menu's, one list. */
export function MoreItems({ obj, close }) {
  const st = store.getState(), locked = useLocked(obj)
  const run = (fn) => () => { fn(); close() }
  return (
    <>
      {/* the icon on the left (section 9; none yet: an empty slot), the shortcut on the right (only those that work) */}
      <MenuItem icon={{ name: 'Lock' }} keys="Ctrl+L" onClick={run(() => toggleLock(store))}>{locked ? 'Unlock' : 'Lock'}</MenuItem>
      <MenuLine />
      <MenuItem icon={null} onClick={run(st.sendToBack)}>Send to back</MenuItem>
      <MenuItem icon={null} onClick={run(st.sendBackward)}>Back</MenuItem>
      <MenuItem icon={null} onClick={run(st.bringForward)}>Forward</MenuItem>
      <MenuItem icon={null} onClick={run(st.bringToFront)}>Bring to front</MenuItem>
      <MenuLine />
      <MenuItem icon={null} keys="Ctrl+C" onClick={run(copySelection)}>Copy</MenuItem>
      <MenuItem icon={null} keys="Ctrl+X" onClick={run(cutSelection)}>Cut</MenuItem>
    </>
  )
}
/** ⋯ More (the rack bar's last button; the drawn shapes' bar too — stacking round). */
export function MoreMenu({ obj }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  return (
    <span ref={ref} style={{ display: 'flex' }}>
      <IconBtn name="More" label="More" onClick={() => setOpen(o => !o)} />
      {open && (
        <Menu label="More" anchor={ref.current} onClose={() => setOpen(false)}>
          <MoreItems obj={obj} close={() => setOpen(false)} />
        </Menu>
      )}
    </span>
  )
}

const tool = (t) => () => { endTool(store); store.getState().setActiveTool(t) }

/** Lock / Unlock in one click (Ctrl+L): every bar that has a selection to lock (STUDIO.md §7a) — locked when all of the
 *  selection is. */
function LockBtn() {
  const locked = useCanvasStore(s => s.selectedIds.length > 0 && s.selectedIds.every(id => isLockedIn(s.layers, s.objects.find(o => o.id === id))))
  return <IconBtn name="Lock" label={locked ? 'Unlock' : 'Lock'} title={locked ? 'Unlock (Ctrl+L)' : 'Lock (Ctrl+L)'} active={locked} pressed={locked} onClick={() => toggleLock(store)} />
}

function RackBar({ obj }) {
  const locked = useLocked(obj)
  const beams = obj.beams || [96]
  return (
    <>
      <ElevationChip />
      <Sep />
      {/* a locked rack is not resized: no bay added or removed (STUDIO.md §7a Locks) */}
      <IconBtn name="Add bay" label="Add bay" title="Add a bay at the far end" locked={locked} onClick={() => addBayTo(obj)} />
      <IconBtn name="Remove bay" label="Remove bay" title={obj.activeBayIdx != null ? `Remove bay ${obj.activeBayIdx + 1}` : 'Remove the last bay'} disabled={beams.length <= 1} locked={locked} onClick={() => removeBayFrom(obj)} />
      <IconBtn name="Split" label="Split" title="Split (S)" locked={locked} onClick={tool(SPLIT_TOOL)} />
      <IconBtn name="Row group" label="Row group" title="Put this row in a Row group (G)" locked={locked} onClick={groupSelectedRows} />
      <IconBtn name="Rotate" label="Rotate" title="Rotate 90°" locked={locked} onClick={() => rotateQuarter(obj)} />
      <Sep />
      <LockBtn />
      <IconBtn name="Duplicate" label="Duplicate" title="Duplicate (Ctrl+D)" onClick={duplicateSelection} />
      <IconBtn name="Delete" label="Delete" title="Delete (Del)" danger onClick={deleteSelection} />
      <MoreMenu obj={obj} />
    </>
  )
}

/** The rows' figures for the bar: "6 rows · 642 positions" — rows counted by section, positions as the card counts
 *  them (the bay ledger's, else the rack's full capacity). */
export function rowsFigure(objects, ids, gridSize, ledger, elevations) {
  const rows = sectionsOf(objects, ids, gridSize).length
  let positions = 0
  for (const id of ids) {
    const o = objects.find(x => x.id === id), e = ledger?.racks?.get(id), full = o && getRackCapacity(o, undefined, levelsResolver(elevations))
    positions += full && e && e.uncounted ? e.positions : (full?.total || 0)
  }
  return { rows, positions }
}
function RowsCount({ ids }) {
  const { objects, gridSize, elevations } = useCanvasStore(useShallow(s => ({ objects: s.objects, gridSize: s.gridSize || 40, elevations: s.elevations })))
  const ledger = useBayLedger(objects, gridSize)
  const f = useMemo(() => rowsFigure(objects, ids, gridSize, ledger, elevations), [objects, ids.join('|'), gridSize, ledger, elevations])   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span aria-label="Rows selected" data-bar-count style={{ padding: '0 8px 0 6px', fontSize: T_FS.value, fontWeight: T_FW.value, color: B.muted }}>
      <span style={{ fontFamily: MONO, color: B.text }}>{f.rows}</span> rows · <span style={{ fontFamily: MONO, color: B.text }}>{f.positions.toLocaleString('en-US')}</span> positions
    </span>
  )
}

/** Bays picked: Delete bay · the elevation for the bay · Split here (the Split tool, as S) — actions that exist today. */
function BayBar({ several }) {
  return (
    <>
      <ElevationChip />
      <Sep />
      {!several && <IconBtn name="Split" label="Split here" title="Split here (S) — cut at the upright nearest the pointer" onClick={tool(SPLIT_TOOL)} />}
      <IconBtn name="Delete" label={several ? 'Delete bays' : 'Delete bay'} title={several ? 'Delete the bays (Del) — the rows stay' : 'Delete the bay (Del) — the row stays'} danger onClick={deleteSelection} />
    </>
  )
}

function RowsBar({ ids }) {
  return (
    <>
      <RowsCount ids={ids} />
      <Sep />
      <ElevationChip several />
      <Sep />
      <IconBtn name="Row group" label="Row group" title="Put these rows in a Row group (G)" onClick={groupSelectedRows} />
      <LockBtn />
      <IconBtn name="Delete" label="Delete" title="Delete (Del)" danger onClick={deleteSelection} />
    </>
  )
}

/** Several kinds selected together: the count, then only the actions every one of them has — Lock, Duplicate, Delete. */
/*  (A drawn shape or a text: its own bar — drawnBar.jsx, design/selbar.png.) */
function MixedBar({ objs }) {
  const st = store.getState(), layers = useCanvasStore(s => s.layers), locked = objs.every(o => isLockedIn(layers, o))
  return (
    <>
      <span aria-label="Items selected" data-bar-count style={{ padding: '0 8px 0 6px', fontSize: T_FS.value, fontWeight: T_FW.value, color: B.muted }}>
        <span style={{ fontFamily: MONO, color: B.text }}>{objs.length}</span> selected
      </span>
      <Sep />
      <IconBtn name="Lock" label={locked ? 'Unlock' : 'Lock'} title={locked ? 'Unlock (Ctrl+L)' : 'Lock (Ctrl+L)'} active={locked} pressed={locked} onClick={() => toggleLock(store)} />
      <IconBtn name="Duplicate" label="Duplicate" title="Duplicate (Ctrl+D)" onClick={duplicateSelection} />
      <IconBtn name="Delete" label="Delete" title="Delete (Del)" danger onClick={deleteSelection} />
    </>
  )
}

/** A section (STUDIO.md §7a Sections): Colour ▾ · Fill section (sections-3: the whole section filled with its equipment,
 *  one undo) · (with a Fence or a Wall: Add door — the door tool on its edges) · Lock · Duplicate · Delete. */
function SectionSelBar({ obj }) {
  const locked = useLocked(obj)
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const k = colorOf(obj)
  return (
    <>
      <Chip chipRef={ref} open={open} swatch={k ? k.c : SX.white} label="Colour" title={locked ? 'Locked' : 'Colour'} locked={locked} onClick={() => setOpen(o => !o)}>{k ? k.name : 'No colour'}</Chip>
      {open && !locked && (
        <Menu label="Section colour" anchor={ref.current} onClose={() => setOpen(false)}>
          <MenuItem swatch={SX.white} onClick={() => { setSectionColor(store, null); setOpen(false) }}>No colour</MenuItem>
          {SECTION_COLORS.map(c => <MenuItem key={c.id} swatch={c.c} onClick={() => { setSectionColor(store, c.id); setOpen(false) }}>{c.name}</MenuItem>)}
        </Menu>
      )}
      <Sep />
      <button type="button" aria-label="Fill section" title={locked ? 'Locked' : 'Fill section — the whole section, with its equipment (one undo)'} disabled={locked}
        onClick={async () => { const n = await fillWholeSectionLocked(store, obj.id); if (n === 0) notify('No racks fit in this section') }}
        style={{ ...toggleBtn(false), ...(locked ? { opacity: STATE.disabledOpacity, cursor: 'default' } : null) }}>Fill section</button>
      {hasBoundary(obj) && (
        <button type="button" title={locked ? 'Locked' : "Add door — on this section's edges (Esc ends)"} disabled={locked} onClick={() => startSectionDoors(store, obj.id)}
          style={{ ...toggleBtn(false), ...(locked ? { opacity: STATE.disabledOpacity, cursor: 'default' } : null) }}>Add door</button>
      )}
      <IconBtn name="Lock" label={locked ? 'Unlock' : 'Lock'} title={locked ? 'Unlock (Ctrl+L)' : 'Lock (Ctrl+L)'} active={locked} pressed={locked} onClick={() => toggleLock(store)} />
      <IconBtn name="Duplicate" label="Duplicate" title="Duplicate (Ctrl+D)" onClick={() => duplicateSections(store)} />
      <IconBtn name="Delete" label="Delete" title="Delete (Del)" danger onClick={deleteSelection} />
    </>
  )
}

/** (rack-round2 5) A zone's Keep: the racks it covers stay (red, their covered positions off usable) — the question is not
 *  asked again until the zone is moved or resized. Per session: { [zoneId]: its box when kept }. */
export const useZoneKeep = create(() => ({}))
const zoneGeo = (z) => [z.x, z.y, z.width, z.height].map(v => Math.round(v * 100) / 100).join(',')
/** The names of the racks zone z covers, as the plan draws them (R2, D1 …), in order. */
export function zoneCoverNames(objects, z, gridSize = 40, T = null) {
  const ids = new Set(zoneCoverPairs(objects).filter(([, q]) => q.id === z.id).map(([r]) => r.id))
  if (!ids.size) return []
  const nm = lineNamer(objects, T, gridSize), out = []
  for (const l of rackNumbersNow(objects, gridSize)) if (l.ids.some(id => ids.has(id))) { const n = nm(l.no); if (!out.includes(n)) out.push(n) }
  return out
}
function ZoneCovers({ obj }) {
  const objects = useCanvasStore(s => s.objects), gridSize = useCanvasStore(s => s.gridSize) || 40, T = useCanvasStore(s => s.elevations)
  const kept = useZoneKeep(s => s[obj.id])
  const names = useMemo(() => zoneCoverNames(objects, obj, gridSize, T), [objects, obj, gridSize, T])
  // a Keep lasts until the zone is moved or resized: then it asks again wherever it lands (back where it was too)
  const geo = zoneGeo(obj)
  useLayoutEffect(() => { if (kept && kept !== geo) useZoneKeep.setState({ [obj.id]: undefined }) }, [kept, geo, obj.id])
  if (!names.length || kept === geo) return null
  const btn = { height: 28, padding: '0 10px', border: 0, borderRadius: 7, fontSize: T_FS.value, fontWeight: T_FW.value, flexShrink: 0, cursor: 'pointer' }
  return (
    <>
      <Sep />
      <span data-zone-covers style={{ padding: '0 6px', fontSize: T_FS.value, fontWeight: T_FW.value, color: SX.errorDotText, whiteSpace: 'nowrap' }}>Covers {names.join(', ')}</span>
      <button type="button" style={{ ...btn, background: SX.error, color: SX.white }} onClick={() => removeZoneRacks(store, obj.id)}>Remove racks</button>
      <button type="button" style={{ ...btn, background: 'transparent', color: B.text }} onClick={() => useZoneKeep.setState({ [obj.id]: zoneGeo(obj) })}>Keep</button>
    </>
  )
}
/** (zones-fix 1c — design/zone2.png frame 2; was round2's six colour dots and Delete) a zone's bar: Type ▾ (Office, Staging,
 *  Washroom, Custom zone) | one colour button — it opens the shared 10 colours, a 2 × 5 grid attached under it | + Door (then a
 *  click on the zone's edge — canvas2/zoneDoorStore.js) · Copy (the zone with its type, colour and doors, placed with the
 *  paste ghost) | Delete. One undo each. The racks it covers, when it does, still ask Remove racks · Keep after it. */
export const sameColour = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase()
function ZoneBar({ obj }) {
  const locked = useLocked(obj)
  const [menu, setMenu] = useState(null)
  const typeRef = useRef(null), colRef = useRef(null)
  const stroke = obj.stroke || zoneKind(obj).color
  const close = () => setMenu(null)
  const setType = (t) => { close(); const p = zoneTypePatch(obj, t); if (p && !locked) store.getState().commitObjectUpdate(obj.id, p) }
  const setColour = (c) => { close(); if (locked || (sameColour(c, obj.stroke) && sameColour(obj.fill, c + '22'))) return; store.getState().commitObjectUpdate(obj.id, zonePaint(c)) }
  const copyZone = () => { copySelection(); pasteHere() }
  const txt = { height: 32, padding: '0 10px', border: 0, borderRadius: 8, fontSize: T_FS.value, fontWeight: T_FW.value, background: 'transparent', color: B.text, flexShrink: 0, cursor: locked ? 'default' : 'pointer', ...(locked ? { opacity: STATE.disabledOpacity } : null) }
  return (
    <>
      <Chip chipRef={typeRef} open={menu === 'type'} label="Zone type" title={locked ? 'Locked' : 'Zone type'} locked={locked} onClick={() => setMenu(m => (m === 'type' ? null : 'type'))}>{zoneKind(obj).label}</Chip>
      {menu === 'type' && !locked && (
        <Menu label="Zone type" anchor={typeRef.current} onClose={close} width={180}>
          {ZONE_KINDS.map(k => <MenuItem key={k.type} icon={hasIcon(k.icon, 'object') ? { name: k.icon, kind: 'object' } : null} onClick={() => setType(k.type)} right={obj.type === k.type ? <Icon name="Check" size={14} color={B.accent} /> : null}>{k.label}</MenuItem>)}
        </Menu>
      )}
      <Sep />
      <button ref={colRef} type="button" aria-label="Zone colour" aria-haspopup="listbox" aria-expanded={menu === 'colour'} title={locked ? 'Locked' : 'Colour'} disabled={locked} data-zone-colour-button={stroke}
        onClick={() => setMenu(m => (m === 'colour' ? null : 'colour'))}
        style={{ width: 32, height: 32, padding: 0, border: 0, borderRadius: 8, background: menu === 'colour' ? B.inset : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: locked ? 'default' : 'pointer', ...(locked ? { opacity: STATE.disabledOpacity } : null) }}>
        <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: 10, boxSizing: 'border-box', background: stroke, border: `${LINE_W.ring}px solid ${SX.white}` }} />
      </button>
      {menu === 'colour' && !locked && colRef.current && (
        <Popover anchor={colRef.current} onClose={close} role="listbox" label="Zone colour colours"
          style={{ padding: 10, background: B.island, border: `${LINE_W.line}px solid ${B.line}`, borderRadius: 12, boxShadow: SHADOW.float, display: 'grid', gridTemplateColumns: 'repeat(5, 28px)', gap: 10 }}>
          {COLOURS.map(c => {
            const on = sameColour(c.c, obj.stroke)
            return <button key={c.c} type="button" role="option" aria-label={c.name} aria-selected={on} title={c.name} data-colour={c.c} onClick={() => setColour(c.c)}
              style={{ width: 28, height: 28, padding: 0, borderRadius: 14, boxSizing: 'border-box', background: c.c, border: on ? `${LINE_W.ring}px solid ${SX.white}` : `${LINE_W.line}px solid ${SX.border}`, boxShadow: on ? `0 0 0 2px ${c.c}` : 'none', cursor: 'pointer' }} />
          })}
        </Popover>
      )}
      <button type="button" aria-label="Add door" title={locked ? 'Locked' : '+ Door — then click an edge of the zone (Esc cancels)'} disabled={locked} onClick={() => startAddDoor(store, obj.id)} style={txt}>+ Door</button>
      <button type="button" aria-label="Copy" title="Copy — the zone follows the mouse, click to place (Esc cancels)" onClick={copyZone} style={{ ...txt, cursor: 'pointer', opacity: 1 }}>Copy</button>
      <Sep />
      <IconBtn name="Delete" label="Delete" title="Delete (Del)" danger onClick={deleteSelection} />
      <ZoneCovers obj={obj} />
    </>
  )
}

/** A text toggle in a bar (Show clearances): pressed = active fill + accent. */
const toggleBtn = (on) => ({ height: 32, padding: '0 10px', border: 0, borderRadius: 8, fontSize: T_FS.value, fontWeight: T_FW.value, background: on ? B.active : 'transparent', color: on ? B.accent : B.text, flexShrink: 0 })

/** The bar's one faint hint line per state (STUDIO.md §6): rows, bays; none else (the Row group's is in its mode bar; a
 *  column has no bar — col-grid round). */
export function barHint(kind) {
  if (kind === 'rack' || kind === 'rows') return 'Shift+click to add rows · drag to move'
  if (kind === 'bay' || kind === 'bays') return 'Shift+click or Shift+drag to add bays'
  return null
}

/** A column of a grid, or the grid: Move This line | All after (utils/columnMove.js — remembered in the browser) · the Columns
 *  layer's padlock. */
/* (dealer-fixes-a, round 4, items D and E; design/columns.png panels 2 and 3) Select · Column | Row ↔ | Line ↕ | Whole grid — what the
   click takes (Column first); Move (a row, a line, the grid: how a line moves); Repeat (a column, a row, a line): its direction,
   Spacing and Count, faint copies on the plan (ColumnTool.jsx), Enter or Done places them, Esc cancels. */
function ColumnBar() {
  const mode = useColumnMove(s => s.mode), setMode = useColumnMove(s => s.setMode)
  useColumnPick(s => s.level); useColumnPick(s => s.pick); useColumnPick(s => s.anchor)
  const level = useCanvasStore(s => columnLevel(s)) || 'grid'
  const rep = useColumnRepeat(useShallow(s => s))
  const [spText, setSpText] = useState(null), [nText, setNText] = useState(null)
  const gs = useCanvasStore(s => s.gridSize) || 40
  if (rep.on && level !== 'grid') {
    const sp = rep.spacingFt > 0 ? rep.spacingFt : gridSpacing(store.getState(), rep.dir) / gs
    const ft = (v) => barLength(v)   // (round 8, item 3) the project's format: 25′ 0″, mm in Metric (was: 25′, Imperial only)
    const commitSp = () => { if (spText == null || spText.trim() === ft(sp)) { setSpText(null); return }   // unchanged: nothing
      const v = parseLength(spText) ?? parseFeet(spText); setSpText(null); if (v != null && v > 0) useColumnRepeat.setState({ spacingFt: v }) }
    const commitN = () => { const v = Math.floor(Number(String(nText ?? '').trim())); setNText(null); if (v >= 1 && v <= 200) useColumnRepeat.setState({ count: v }) }
    const keys = (commit, reset) => (e) => { e.stopPropagation(); if (e.key === 'Enter') { commit(); applyRepeat(store) } if (e.key === 'Escape') { reset(null); closeRepeat() } }
    const box = { height: 28, width: 56, padding: '0 8px', borderRadius: 6, background: B.active, fontFamily: MONO, fontSize: T_FS.value, fontWeight: T_FW.value, color: B.accent, border: 0, boxSizing: 'border-box', textAlign: 'center' }
    return (
      <>
        <span style={{ padding: '0 6px 0 8px', fontSize: T_FS.value, fontWeight: T_FW.value, color: B.muted }}>Repeat</span>
        <Seg aria="Repeat direction" options={Object.entries(DIRS).map(([k, d]) => ({ value: k, label: d.label, aria: d.name, title: d.name, on: rep.dir === k, onClick: () => useColumnRepeat.setState({ dir: k, spacingFt: null }) }))} />
        <span style={{ padding: '0 4px 0 8px', fontSize: T_FS.value, fontWeight: T_FW.value, color: B.muted }}>Spacing</span>
        <input aria-label="Repeat spacing (ft)" className="st-field" style={{ ...box, width: 76 }} value={spText ?? ft(sp)} onChange={e => setSpText(e.target.value)} onBlur={commitSp} onKeyDown={keys(commitSp, setSpText)} />
        <span style={{ padding: '0 4px 0 8px', fontSize: T_FS.value, fontWeight: T_FW.value, color: B.muted }}>Count</span>
        <input aria-label="Repeat count" className="st-field" style={{ ...box, width: 44 }} value={nText ?? String(rep.count)} onChange={e => setNText(e.target.value)} onBlur={commitN} onKeyDown={keys(commitN, setNText)} />
        <Sep />
        <button type="button" aria-label="Done" title="Place the copies (Enter)" onClick={() => applyRepeat(store)} style={{ height: 32, padding: '0 12px', border: 0, borderRadius: 8, fontSize: T_FS.value, fontWeight: T_FW.value, background: B.active, color: B.accent }}>Done</button>
        <IconBtn name="Close" label="Cancel repeat" title="Cancel (Esc)" onClick={closeRepeat} />
      </>
    )
  }
  return (
    <>
      <span style={{ padding: '0 6px 0 8px', fontSize: T_FS.value, fontWeight: T_FW.value, color: B.muted }}>Select</span>
      <Seg aria="Select columns" options={[
        { value: 'column', label: 'Column', title: 'This column', on: level === 'column', onClick: () => selectLevel(store, 'column') },
        { value: 'row', label: 'Row ↔', aria: 'Row', title: 'Every column in this row', on: level === 'row', onClick: () => selectLevel(store, 'row') },
        { value: 'line', label: 'Line ↕', aria: 'Line', title: 'Every column in this line', on: level === 'line', onClick: () => selectLevel(store, 'line') },
        { value: 'grid', label: 'Whole grid', title: "All of the building's columns", on: level === 'grid', onClick: () => selectLevel(store, 'grid') },
      ]} />
      <Sep />
      {level !== 'grid' && <button type="button" aria-label="Repeat" title="Repeat — copies down, up, left or right" onClick={openRepeat} style={toggleBtn(false)}>Repeat</button>}
      {level !== 'column' && <>
      <span style={{ padding: '0 6px 0 8px', fontSize: T_FS.value, fontWeight: T_FW.value, color: B.muted }}>Move</span>
      <Seg aria="Move column lines" options={[
        { value: 'line', label: 'This line', title: 'A column, a line or a bay length moves only that line: every other line stays', on: mode === 'line', onClick: () => setMode('line') },
        { value: 'after', label: 'All after', title: 'It moves that line and every line past it, keeping their spacing', on: mode === 'after', onClick: () => setMode('after') },
      ]} />
      </>}
      <Sep />
      <LockBtn />
    </>
  )
}
function SingleColumnBar() {
  return (
    <>
      <LockBtn />
      <IconBtn name="Duplicate" label="Duplicate" title="Duplicate (Ctrl+D)" onClick={duplicateSelection} />
      <IconBtn name="Delete" label="Delete" title="Delete (Del)" danger onClick={deleteSelection} />
    </>
  )
}

function AisleBar({ obj }) {
  const locked = useLocked(obj)
  const st = store.getState()
  return <IconBtn name="Lock" label={locked ? 'Unlock' : 'Lock'} title={locked ? 'Unlock (Ctrl+L)' : 'Lock (Ctrl+L)'} active={locked} pressed={locked} onClick={() => toggleLock(store)} />
}

function BuildingBar({ obj }) {
  const locked = useLocked(obj)
  const T = useCanvasStore(s => s.elevations)
  const gridSize = useCanvasStore(s => s.gridSize) || 40
  const wallT = obj.wallThicknessFt || 0.25
  // the card's own write (PropertiesPanel's BuildingFields): the wall thickness, and its drawn stroke with it
  const setWall = (v) => store.getState().updateObject(obj.id, { wallThicknessFt: v, strokeWidth: Math.max(2, v * gridSize * 0.5) })
  const clear = projectOf(T)?.rules?.wallClearIn
  return (
    <>
      <span style={{ color: B.muted, fontSize: T_FS.value, fontWeight: T_FW.value, padding: '0 6px 0 4px' }}>Thickness</span>
      <div role="group" aria-label="Wall thickness" style={{ display: 'flex', padding: 2, borderRadius: 6, background: B.inset }}>
        {[0.25, 0.5, 0.75, 1].map(v => (
          <button key={v} type="button" aria-pressed={wallT === v} onClick={() => setWall(v)} disabled={locked} title={locked ? 'Locked' : undefined}
            style={{ height: 28, padding: '0 8px', border: 0, borderRadius: 6, fontFamily: MONO, fontSize: T_FS.value, fontWeight: T_FW.value, background: wallT === v ? B.active : 'transparent', color: wallT === v ? B.accent : B.muted, ...(locked ? { opacity: STATE.disabledOpacity, cursor: 'default' } : null) }}>{v * 12}″</button>
        ))}
      </div>
      <Sep />
      <button type="button" title="Add door — hover a wall, click to place (Esc ends)" onClick={tool(DOOR_TOOL)} style={toggleBtn(false)}>Add door</button>
      <button type="button" title="Door row — Add door with Row on: a row of doors along a wall (Esc ends)" onClick={() => { tool(DOOR_TOOL)(); useDoorTool.setState({ row: true }) }} style={toggleBtn(false)}>Door row</button>
      {/* the project's wall clearance — set in Project settings, which asks before it regenerates */}
      <button type="button" title="Wall clearance — Project settings" onClick={() => openSetup('settings')} style={toggleBtn(false)}>
        Wall clearance{clear != null && <span style={{ fontFamily: MONO, color: B.muted, marginLeft: 6 }}>{clear}″</span>}
      </button>
      <Sep />
      <LockBtn />
    </>
  )
}

/** The bar, placed over the selection. */
export function SelectionBar() {
  const { objects, selectedIds, activeWall, activeTool, activeBaySelection } = useCanvasStore(useShallow(s => ({ objects: s.objects, selectedIds: s.selectedIds, activeWall: s.activeWall, activeTool: s.activeTool, activeBaySelection: s.activeBaySelection })))
  // anchored by the view the canvas is drawn with now — not the store's pan, a frame behind (canvas2/live.js); hidden
  // during a drag, so the store's objects are where the selection stands
  const { zoom, panX, panY } = useView()
  const dragging = useDragPreview(s => s.dragging)
  const labelSize = useLabelPrefs(s => s.labelSize), gridSize = useCanvasStore(s => s.gridSize) || 40
  const placing = usePlacement(s => s.active)
  const pending = useRowGroup(s => !!s.pending)
  const ref = useRef(null)
  const [size, setSize] = useState(null)
  const [labels, setLabels] = useState(EMPTY)
  const column = useColumnPick(s => s.pick)
  const what = useMemo(() => barFor(objects, selectedIds, activeWall, activeBaySelection, gridSize, column), [objects, selectedIds, activeWall, activeBaySelection, gridSize, column])
  // not in the Row group (no edit row: its mode bar — STUDIO.md §7a Modes), nor while an apply is asked
  // (round2) bays picked: no floating bar at all — Delete (Del), the elevation (the card's Levels) and Split (S) stay
  const hidden = !what || what.kind === 'bay' || what.kind === 'bays' || !isPlainTool(activeTool) || dragging || !!placing || pending
  useLayoutEffect(() => {
    if (hidden || !ref.current) return
    const w = ref.current.offsetWidth, h = ref.current.offsetHeight
    setSize(s => (s && s.w === w && s.h === h ? s : { w, h }))
    // every label drawn on the plan, as it is on screen now: the bar never covers one (canvas2/LabelOps.jsx names them)
    const next = labelRectsOnScreen(ref.current.parentElement)
    setLabels(l => (sameRects(l, next) ? l : next))
  })
  if (hidden) return null
  const view = { zoom, panX, panY }, lz = labelScale(labelSize, gridSize)
  const box = screenBox(what.objs, objects, view), reach = screenBox(what.objs, objects, view, lz)
  if (!box) return null
  // a building: its top kept clear even with no size line there (col-grid round — a rectangle's are bottom and right):
  // the side handle, the rotate handle and a column chain stay out from under the bar, where the top label used to hold it
  const held = reach && what.objs.some(o => FP.has(o.type)) ? { ...box, y0: Math.min(box.y0, reach.y0) } : box
  const host = ref.current?.parentElement?.getBoundingClientRect()
  const win = { w: host?.width || window.innerWidth, h: host?.height || window.innerHeight }
  const card = typeof document !== 'undefined' ? document.querySelector('[data-island="right-card"]')?.getBoundingClientRect() : null
  const cardRect = card ? { left: card.left - (host?.left || 0), top: card.top - (host?.top || 0), right: card.right - (host?.left || 0), bottom: card.bottom - (host?.top || 0) } : null
  const at = size ? placeBarClear(held, reach, size.w, size.h, win, cardRect, labels) : null
  const obj = what.main || what.objs[0]
  const hint = barHint(what.kind)
  const bar = (
    <>
      {what.kind === 'rack' && <RackBar obj={obj} />}
      {what.kind === 'rows' && <RowsBar ids={what.objs.map(o => o.id)} />}
      {what.kind === 'mixed' && <MixedBar objs={what.objs} />}
      {what.kind === 'drawn' && <DrawnBar objs={what.objs} />}
      {what.kind === 'bay' && <BayBar />}
      {what.kind === 'bays' && <BayBar several />}
      {what.kind === 'zone' && <ZoneBar obj={obj} />}
      {what.kind === 'section' && <SectionSelBar obj={obj} />}
      {what.kind === 'aisle' && <AisleBar obj={obj} />}
      {what.kind === 'column' && <ColumnBar />}
      {what.kind === 'single-column' && <SingleColumnBar />}
      {what.kind === 'building' && <BuildingBar obj={obj} />}
    </>
  )
  return (
    <div ref={ref} role="toolbar" aria-label="Selection" data-selection-bar={what.kind} data-flipped={at?.flipped ? 'true' : undefined} className="st-pill"
      onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}
      style={{ ...pill, ...(hint ? { flexDirection: 'column', alignItems: 'center', gap: 0 } : null), position: 'absolute', zIndex: 140, left: at ? at.left : -9999, top: at ? at.top : -9999, visibility: at ? 'visible' : 'hidden' }}>
      {hint
        ? <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>{bar}</div>
            {/* the state's one faint hint line (11px, muted) */}
            <div data-bar-hint style={{ fontSize: T_FS.label, fontWeight: T_FW.label, color: B.muted, padding: '1px 8px 2px' }}>{hint}</div>
          </>
        : bar}
    </div>
  )
}

/* ── the right-click menus: on empty floor (§6) Paste · Fill racking; on an object, its More items ── */
export const useFloorMenu = create(() => ({ at: null, objId: null }))
/** A right-click on the canvas (the browser's own menu never): on an object it is selected — its group, as a click
 *  picks it — and its More menu opens there; a building is an object by its wall, its inside is the floor; on empty
 *  floor the floor menu opens. → 'object' | 'floor' | false (another tool on). */
export function openFloorMenu(e, host) {
  e.preventDefault()
  const st = store.getState()
  if (!isPlainTool(st.activeTool)) return false
  const r = host.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top }
  const lv = useLiveView.getState()
  const w = screenToWorld(lv.ready ? lv : { zoom: st.zoom, panX: st.panX, panY: st.panY }, p), gs = st.gridSize || 40   // live-ok: the store's only before the canvas first draws
  const hit = hitTest(st.objects, st.layers, w.x, w.y, st.zoom, gs)
  let obj = hit && st.objects.find(o => o.id === hit)
  // (what holds it is the one hit rule's — hitTest.js pickAt; a wall gives its building)
  if (!obj || FP.has(obj.type)) { const wall = fpWallHitTest(st.objects, st.layers, w.x, w.y, st.zoom, gs, null, st.selectedIds); obj = wall ? st.objects.find(o => o.id === wall.objId) : null }
  const at = { x: e.clientX, y: e.clientY }
  if (!obj) { useFloorMenu.setState({ at, objId: null }); return 'floor' }
  if (!st.selectedIds.includes(obj.id)) {
    const g = (st.groups || []).find(x => x.ids.includes(obj.id))
    if (g) st.selectGroup(g.ids); else st.selectObject(obj.id, false)
  }
  useFloorMenu.setState({ at, objId: obj.id })
  return 'object'
}
export function FloorMenu() {
  const at = useFloorMenu(s => s.at), objId = useFloorMenu(s => s.objId)
  const clipboard = useCanvasStore(s => s.clipboard)
  const obj = useCanvasStore(s => (objId ? s.objects.find(o => o.id === objId) : null))
  if (!at) return null
  const close = () => { useFloorMenu.setState({ at: null, objId: null }) }
  const run = (fn) => () => { close(); fn() }
  if (objId) return <Menu label="Object" at={at} onClose={close}><MoreItems obj={obj} close={close} /></Menu>
  return (
    <Menu label="Floor" at={at} onClose={close}>
      <MenuItem icon={null} keys="Ctrl+V" disabled={!clipboard?.length} title="Paste (Ctrl+V)" onClick={run(pasteHere)}>Paste</MenuItem>
      <MenuItem icon={{ name: 'Fill racking' }} keys="F" title="Fill racking (F) — drag a box" onClick={run(tool(FILL_TOOL))}>Fill racking</MenuItem>
    </Menu>
  )
}
