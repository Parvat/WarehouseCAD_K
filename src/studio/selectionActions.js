// selectionActions.js — the object actions the selection bar (src/studio/StudioBars.jsx) moves out of the right card
// and the keyboard (STUDIO.md §6). Each is the SAME call the card, a key or the library already makes — moved, not
// rebuilt: Add / Remove bay are the card's + Bay / − Bay (RackRowPanelCore.jsx), Duplicate is Ctrl+D, Delete the
// Delete key, Lock Ctrl+L, the order and Copy / Cut the card's More → Object / Arrange, Paste Ctrl+V, Add door and
// Add zone the library's own placement (registered by the left panel: setLibraryPick).

import { nanoid } from 'nanoid'
import { duplicateSections } from '../utils/sectionEdit'
import { useCanvasStore } from '../store/useCanvasStore'
import { addBayUpdate } from '../components/RightPanel/panels/RackRowPanelCore.jsx'
import { deleteBaySelection } from '../utils/baySides'
import { deleteSelectionWithAreas, deletableIn, buildingContents } from '../utils/deleteSelection'
import { pasteAt } from '../utils/pasteAt'
import { useRowGroup, startGroupFromSelection } from '../utils/rowGroupTool'
import { selectionLevel, pickedBays } from '../canvas2/selectionLevel'
import { sectionIds } from '../canvas2/sections'
import { notify } from '../utils/notice'
import { usePlacement } from '../utils/placement'
import { pickableIn } from '../utils/layers'
import { columnsAsObjects } from '../utils/oneColumn'
import { pickedColumn, pickedColumns, deleteColumns, clearColumnPick } from '../canvas2/columnPick'
import { isBuilding } from '../utils/buildings'

const store = useCanvasStore

/** + Bay: a bay at the far end, the existing bays where they are drawn — the beam the card's own picker starts on (the
 *  rack's last bay's), or `beamIn`. One undo step. */
export function addBayTo(obj, beamIn = null) {
  const st = store.getState(), beams = obj.beams || [96]
  st.commitObjectUpdate(obj.id, addBayUpdate(obj, beamIn ?? beams[beams.length - 1] ?? 96, st.gridSize || 40))
}
/** − Bay: a pair's bay picked on one side comes off that side only (as the Delete key); else the picked bay, else the
 *  last — an end bay shortens the rack with the other end held, a middle one splits it. One undo step. */
export function removeBayFrom(obj) {
  if (deleteBaySelection(store, nanoid)) return true
  const beams = obj.beams || [96]
  if (beams.length <= 1) return false
  store.getState().deleteSingleBay(obj.id, obj.activeBayIdx != null ? obj.activeBayIdx : beams.length - 1)
  return true
}
/** Rotate: the rotate handle's own write — about the object's centre — in one 90° step. One undo step. */
export function rotateQuarter(obj) {
  const r = ((((obj.rotation || 0) + 90) % 360) + 360) % 360
  store.getState().commitObjectUpdate(obj.id, { rotation: r })
}
/** Duplicate (Ctrl+D): copy, then paste 20 px down-right; the copy is the selection. Sections only: each beside itself
 *  (utils/sectionEdit.js duplicateSections). */
/* (small-bugs) Duplicate (Ctrl+D and the bars' Duplicate — one path): when nothing comes of it, a notice says so — nothing
   selected, or nothing that can be copied or that has room (a building, a column grid, a locked object, no room) */
export function duplicateSelection() {
  useRowGroup.setState({ message: null })
  const st = store.getState(), n0 = st.objects.length
  const none = () => notify('Nothing to duplicate', st.selectedIds.length ? 'it cannot be copied, or there is no room for a copy here' : 'select something first')
  if (!st.selectedIds.length && !(st.activeBaySelection || []).length) { none(); return false }
  if (st.selectedIds.length && st.selectedIds.every(id => st.objects.find(o => o.id === id)?.type === 'section_area')) {
    duplicateSections(store)
    if (store.getState().objects.length === n0) { none(); return false }
    return true
  }
  copySelection()
  const ok = pasteAt(store, 'nudge', nanoid)
  // a row's copy follows the pointer first (placement): that is a duplicate on its way, not nothing
  if (!ok || (store.getState().objects.length === n0 && !usePlacement.getState().active)) { none(); return false }
  return true
}
/** Delete (the Delete key, and the bars' Delete): bays picked delete only those bays — a pair's bay picked on one side
 *  comes off that side only (utils/baySides.js), the rows stay; rows selected delete the rows, with each racking
 *  area that empties. One undo step. */
export function deleteSelection() {
  // a locked rack's bays are not deleted either (STUDIO.md §7a Locks)
  { const s0 = store.getState(), ok = pickableIn(s0.layers), owners = [...new Set((s0.activeBaySelection || []).map(e => e.objId))]
    if (owners.length && !owners.some(id => ok(s0.objects.find(o => o.id === id)))) { notify('Locked', 'unlock it to delete'); return } }
  if (deleteBaySelection(store, nanoid)) return
  const s = store.getState()
  /* (dealer-fixes-a 3) columns picked out of their grid (canvas2/columnPick.js): those columns only — one undo step; the whole
     grid goes from its card's Delete column grid, or Esc, then Delete (was: a column could not be deleted on its own) */
  if (pickedColumn(s)) {
    const k = deleteColumns(store)
    if (k) notify(k === 1 ? 'Column deleted' : `${k} columns deleted`, null, { undo: true })
    else notify('Locked', 'unlock the columns to delete')
    return
  }
  const ok = deletableIn(s)                                    // clear all (Ctrl+A) takes what Generate locked too
  if (s.selectedIds.length && !s.selectedIds.some(id => ok(s.objects.find(o => o.id === id)))) { notify('Locked', 'unlock it to delete'); return }
  // a locked object clicked into the selection stays: only the rest is deleted
  if (s.selectedIds.some(id => !ok(s.objects.find(o => o.id === id)))) s.selectGroup(s.selectedIds.filter(id => ok(s.objects.find(o => o.id === id))))
  if (s.activeBaySelection?.length) { s.deleteSelectedBays(); s.clearSelection(); return }
  if (s.selectedIds.length === 1) {
    const obj = s.objects.find(o => o.id === s.selectedIds[0])
    if (obj && (obj.type === 'rack_row' || obj.type === 'rack_double_row') && obj.beams?.length > 1 && obj.activeBayIdx != null) { s.deleteSingleBay(obj.id, obj.activeBayIdx); return }
  }
  if (!s.selectedIds.length && selectionLevel(s) !== 'bays') return   // (dealer-fixes-a 3) nothing selected: no empty undo step
  if (selectionLevel(s) === 'bays') {
    /* The only bay of a rack: that rack goes. A piece of a longer section (a pair's other side, left by a one-side
       delete): the section stays, split where both facing bays are now gone (canvas2/sections.js). A whole row (its
       only bay): the row is deleted — one undo step, and the notice offers Undo (STUDIO.md §7). */
    const one = pickedBays(s), r = one.length === 1 && s.objects.find(o => o.id === one[0].objId)
    if (r && r.beams?.length === 1) {
      const piece = sectionIds(s.objects, r.id, s.gridSize || 40).length > 1
      s.selectGroup([r.id]); s.clearBaySelection(); deleteSelectionWithAreas(store)
      if (!piece) notify('Row deleted', 'its only bay', { undo: true })
    }
    return
  }
  deleteSelectionWithAreas(store)
}
/** Copy (Ctrl+C, the menu's Copy): the selection; (dealer-fixes-a, round 2) columns picked out of a grid: those columns, never the grid. */
export function copySelection() {
  const st = store.getState(), cols = pickedColumns(st)
  if (cols.length) store.setState({ clipboard: columnsAsObjects(cols, st.objects), pasteCount: 0 })
  else st.copySelected()
}
/** Cut (Ctrl+X, the menu's Cut): a cut deletes, so never a locked object (or a locked layer's — a column clicked on
 *  the locked Columns layer): only the rest of the selection is cut; nothing else, nothing cut. */
export function cutSelection() {
  if (pickedColumns(store.getState()).length) { const c = store.getState(); copySelection(); if (!deleteColumns(store)) { notify('Locked', 'unlock the columns to cut'); store.setState({ clipboard: c.clipboard }) } return }
  const s = store.getState(), ok = pickableIn(s.layers)
  const ids = s.selectedIds.filter(id => ok(s.objects.find(o => o.id === id)))
  if (!ids.length) { if (s.selectedIds.length) notify('Locked', 'unlock it to cut'); return }
  // (dealer-fixes-a, round 3, item 1) a building cut takes its column grids and single columns with it, as it takes what is its own
  // (dealer-fixes-a, round 3, PP) and everything in it: racks, zones, doors, equipment, shapes, labels (a lock set by hand stays)
  const cols = buildingContents(s, s.objects.filter(o => ids.includes(o.id) && isBuilding(o)).map(o => o.id)).filter(id => !ids.includes(id))
  if (cols.length || ids.length !== s.selectedIds.length) s.selectGroup([...ids, ...cols])
  if (cols.length) clearColumnPick()
  store.getState().cutSelected()
}
/** Paste (Ctrl+V): where the pointer is. */
export const pasteHere = () => pasteAt(store, 'cursor', nanoid)
/** Row group (the selection bar's): the group starts from the selected rows and the Row group tool is on to add more —
 *  the only start that takes the selection (the tool pill's and G start empty). */
export const groupSelectedRows = () => startGroupFromSelection(store)

/* the left panel's library placement (FloatingToolbar's pickItem): an item by its id — Man door, a zone kind */
let libraryPick = null
export const setLibraryPick = (fn) => { libraryPick = fn }
export const pickLibraryItem = (id) => (libraryPick ? libraryPick(id) : false)
