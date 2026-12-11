// panelState.js — (panels-simple) the right panel's own state, per browser session, never the canvas store:
//   list    the Summary card's problem list open in place (design/checks-open.png): its filter (a dot's colour), whether
//           it is the whole layout's (the top bar's Check), and the view before it opened (Close and Esc put it back)
//   back    "Back to <name>": the selection and the view before a problem was double-clicked
//   win     the window over the plan: 'bom' | 'elevation' (BOM, Elevation; closing it changes nothing)
import { useLayoutCheck, runLayoutCheck, issueKey } from '../../utils/layoutCheck'
import { selectRows, selectBays, pickedBays } from '../../canvas2/selectionLevel'
import { setMezzPart } from '../../racks/mezzPart'
import { getCanvasContainerSize } from '../../utils/canvasContainer'

import { usePanel, panelActions, winKey, toggleWindow } from './panelStore'
export { usePanel }

const viewOf = (st) => ({ zoom: st.zoom, panX: st.panX, panY: st.panY })   // live-ok: the view saved to put back, not drawn from

/** Open the problem list in the Summary card: `filter` a level ('error' | 'warning' | 'note') or null; `all`: the whole
 *  layout (the top bar's Check); `scope` the card's scope as it opened (utils/panelScope.js — the list keeps it while a
 *  problem double-clicked changes the selection). Check runs now (rules E: the same check as ever). */
export function openList(store, { filter = null, all = false, scope = null } = {}) {
  const p = usePanel.getState()
  const view = p.open && p.view ? p.view : viewOf(store.getState())
  runLayoutCheck(store)
  usePanel.setState({ open: true, filter, all, view, scope: all ? null : scope && scope.ids ? { ids: scope.ids, bay: scope.bay } : null })
}
/** Fold the list: the view goes back to where it was before Open; the selection is not touched. */
export function closeList(store) {
  const p = usePanel.getState()
  if (useLayoutCheck.getState().open) useLayoutCheck.getState().close()
  foldList(store, p)
}
function foldList(store, p = usePanel.getState()) {
  if (!p.open) return
  usePanel.setState({ open: false, filter: null, all: false, scope: null, view: null })
  clearFlash()
  if (p.view) store.getState().setViewport(p.view.zoom, p.view.panX, p.view.panY)
}
/** Every way the check closes (its Close, Esc on the canvas, a new layout) folds the list too. */
export function installPanelKeeper(store) {
  return useLayoutCheck.subscribe((s, prev) => { if (prev.open && !s.open && usePanel.getState().open) foldList(store) })
}

/* ── a problem shown: the plan zooms to it and flashes it (red or amber) for 1.5 s; the selection never changes ── */
let flashTimer = null
export const FLASH_MS = 1500
export function clearFlash() {
  clearTimeout(flashTimer); flashTimer = null
  const h = useLayoutCheck.getState().highlight
  if (h?.flash) useLayoutCheck.setState({ highlight: null })
}
/** The view that shows box `b` (world px) whole, a third of the canvas, never closer than 200 %. */
export function viewFor(b, size) {
  const w = Math.max(b.w, 1), h = Math.max(b.h, 1)
  const z = Math.max(0.05, Math.min(2, Math.min(size.w / (w * 3), size.h / (h * 3))))
  return { zoom: z, panX: size.w / 2 - (b.x + w / 2) * z, panY: size.h / 2 - (b.y + h / 2) * z }
}
export function flashIssue(store, item) {
  if (!item) return
  const st = store.getState()
  if (item.box) { const v = viewFor(item.box, getCanvasContainerSize()); st.setViewport(v.zoom, v.panX, v.panY) }
  useLayoutCheck.setState({ highlight: { shapes: item.highlight || [], ids: item.ids || [], at: Date.now(), kind: item.kind, key: issueKey(item), flash: true } })
  clearTimeout(flashTimer)
  const key = issueKey(item)
  flashTimer = setTimeout(() => { flashTimer = null; const h = useLayoutCheck.getState().highlight; if (h?.flash && h.key === key) useLayoutCheck.setState({ highlight: null }) }, FLASH_MS)
}
/** A double click: select what the problem is about (to fix it) — "Back to <name>" puts the selection and view back. */
export function selectIssue(store, item, name) {
  const st = store.getState()
  const id = (item.target && st.objects.some(o => o.id === item.target.id) ? item.target.id : (item.ids || []).find(x => st.objects.some(o => o.id === x)))
  if (!id) return
  const p = usePanel.getState()
  if (!p.back) usePanel.setState({ back: { name, ids: [...st.selectedIds], bays: pickedBays(st), view: p.view || viewOf(st) } })
  const g = (st.groups || []).find(x => x.ids.includes(id))
  if (g) st.selectGroup(g.ids); else selectRows(store, [id])
  // (panels-simple fallout) a pallet gate's or a stair's problem picks out that part of the mezzanine (racks/mezzPart.js —
  // as Check's goToIssue did); any other: no part
  const part = item.target?.id === id ? item.target.part : null
  setMezzPart(part ? { id, ...part } : null)
  flashIssue(store, item)
}
export function goBack(store) {
  const b = usePanel.getState().back
  if (!b) return
  usePanel.setState({ back: null })
  if (b.bays.length) selectBays(store, b.bays)
  else if (b.ids.length) selectRows(store, b.ids)
  else store.getState().clearSelection()
  if (b.view) store.getState().setViewport(b.view.zoom, b.view.panX, b.view.panY)
}

/* ── the window over the plan (BOM, Elevation): the selection and the view are not touched ── */
export const openWindow = (win) => usePanel.setState({ win })
export const closeWindow = () => usePanel.setState({ win: null })
export { winKey, toggleWindow }   // (round2) panelStore.js

panelActions.closeList = closeList
