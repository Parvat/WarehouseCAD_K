// toolSwitch.js — ONE way a tool ends. Switching to any tool (the drawing toolbar, a library shape), pressing Esc, or
// clicking a library item fully ends the tool before it: its cursor (Canvas2 derives it from the tool and the
// measure mode), its preview and ghost (a fill box, a Row group box, the Split hover, a placement following the
// mouse), its options bar, and its key handling (each reads the active tool, so they go with it).
//   - endTool(store): end whatever is running and go back to Pan (utils/homeTool.js; Select stays Select) — a library item calls it before it places;
//   - installToolKeeper(store): every change of the active tool ends what the previous one left behind, whoever
//     changed it.
// The measure mode (the ruler button) is a mode beside the tools: useMeasureMode, ended by both.

import { HOME_TOOL, isPlainTool } from './homeTool'
import { create } from 'zustand'
import { TOOLS } from '../constants'
import { useFillTool } from './fillTool'
import { cancelGroupBox, onRowGroupToolStart, clearGroup, ROW_GROUP_TOOL } from './rowGroupTool'
import { useSplit } from './splitTool'
import { clearDoorHover } from './doorTool'
import { cancelDraw, useDrawTool } from './drawTool'
import { cancelPlacement } from './placement'
import { cancelSection, SECTION_RECT_TOOL, SECTION_PEN_TOOL } from '../canvas2/sectionTool'
import { cancelAddDoor } from '../canvas2/zoneDoorStore'   // (zones-fix 1d)

/** The measure mode: on while the ruler is measuring (Canvas2's MeasureOverlay). */
export const useMeasureMode = create(() => ({ on: false }))

const MODE_TOOLS = new Set([ROW_GROUP_TOOL, 'split', 'fill_racking', 'door', SECTION_RECT_TOOL, SECTION_PEN_TOOL])

/* what a tool leaves behind */
function clearTransients() {
  { const f = useFillTool.getState(); if (f.drag || f.plan || f.created) useFillTool.setState({ drag: null, plan: null, created: null }) }
  cancelGroupBox()
  { if (useSplit.getState().hover) useSplit.setState({ hover: null }) }
  clearDoorHover()
  cancelDraw()                                 // the shape being drawn (utils/drawTool.js)
  cancelSection()                              // the Section tool's box or pen points (canvas2/sectionTool.js)
  cancelAddDoor()                              // (zones-fix) + Door's add mode on a zone (canvas2/zoneDoorStore.js)
}

/** End whatever is running — the tool, its box or hover, a placement on the mouse, the measure mode — and go back
 *  to Select. A placement on the mouse is cancelled (Esc's own rule: a split piece goes back where it was). */
export function endTool(store) {
  clearTransients()
  cancelPlacement()
  if (useMeasureMode.getState().on) useMeasureMode.setState({ on: false })
  const st = store.getState()
  if (!isPlainTool(st.activeTool)) st.setActiveTool(HOME_TOOL)
}

/** The measure mode on or off (the tool pill's Measure, the M key): turning it on ends the running tool first. */
export function toggleMeasure(store) {
  const on = !useMeasureMode.getState().on
  if (on) endTool(store)
  useMeasureMode.setState({ on })
}

/** Subscribe: whenever the active tool changes, the previous tool's leftovers go, a placement on the mouse ends, the
 *  measure mode ends. Returns the unsubscribe. */
export function installToolKeeper(store) {
  let last = store.getState().activeTool
  return store.subscribe((st) => {
    if (st.activeTool === last) return
    const was = last
    last = st.activeTool
    /* leaving the Row group (Done, Esc, ✕, or any other tool): the mode ends — its group and purple outline go at
       once, nothing selected, no bar (STUDIO.md §7) */
    if (was === ROW_GROUP_TOOL) clearGroup()
    // any mode ending (Row group, Split, Fill, Door — Done, Esc, ✕, another tool): nothing selected (STUDIO.md §7a)
    if (MODE_TOOLS.has(was)) { store.getState().clearSelection?.(); store.getState().setActiveWall?.(null) }
    clearTransients()                                       // every tool's leftovers, not only the last one's
    // a drawing tool kept on (a double-click — utils/drawTool.js pickDrawTool) is kept only until the tool changes
    if (useDrawTool.getState().keep) useDrawTool.setState({ keep: false })
    cancelPlacement()
    if (useMeasureMode.getState().on) useMeasureMode.setState({ on: false })
    // the Row group tool starts empty (the pill, G) — not from what the last group or the selection left
    if (st.activeTool === ROW_GROUP_TOOL) onRowGroupToolStart()
  })
}
