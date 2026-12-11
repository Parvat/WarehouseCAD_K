// planEdit.js — (round2 8) EDIT IN PLACE: one rule for every label on the plan. A double-click on a label opens its edit box
// right there, over the label, at its size on screen; Enter applies (one undo — the commit's own), Esc cancels, a click
// elsewhere cancels. Any part of the app plugs its labels in by registering a provider:
//
//   import { registerPlanLabel } from './planEdit'
//   const off = registerPlanLabel('zone-name', ({ world, zoom, state }) => {
//     // the label under world point `world` (world px; `zoom`: the view's, for a few screen px of slack), or null
//     return { key: 'zone-name:' + id,                 // changes per label (the box re-opens when it changes)
//              box: { x, y, w, h },                    // the label's box, world px — the edit box covers it
//              value: 'Frozen',                        // the text the box opens with (all of it selected)
//              aria: 'Zone name',                      // the box's accessible name
//              kind: 'text' | 'length',                // 'length': read with utils/units.js parseLength (any form)
//              commit: (v) => true | 'reason' }        // v: the text ('text') or feet ('length'); a string: refused —
//                                                      // the box stays with the reason under it
//     // …or { open: () => …, key } to open an editor of its own (an existing one: the gap box, a text's own editor)
//   })
//   off()   // unregister
//
// Providers are asked newest first; the first that answers wins. `planLabelAt` asks them (Canvas2's double-click); the
// box is PlanEditBox.jsx (mounted once, over the canvas). An unchanged value commits nothing.
import { create } from 'zustand'

/** The label being edited: the provider's spec (box, value, aria, kind, commit, key) or null. */
export const usePlanEdit = create(() => ({ edit: null }))
export const openPlanEdit = (spec) => usePlanEdit.setState({ edit: spec || null })
export const closePlanEdit = () => { if (usePlanEdit.getState().edit) usePlanEdit.setState({ edit: null }) }

const providers = new Map()
/** Plug a kind of plan label into edit in place (see above). → a function that unregisters it. */
export function registerPlanLabel(id, fn) {
  providers.delete(id)
  providers.set(id, fn)
  return () => { if (providers.get(id) === fn) providers.delete(id) }
}
/** The editable label under world point `world`, or null: { spec, id (the provider's) }. */
export function planLabelAt(world, zoom, state) {
  for (const [id, fn] of [...providers.entries()].reverse()) {
    let spec = null
    try { spec = fn({ world, zoom: zoom || 1, state }) } catch { spec = null }
    if (spec) return { id, spec }
  }
  return null
}
/** A double-click at world point `world`: the label there opened for editing (its own editor, or the box). → true when one was. */
export function editLabelAt(world, zoom, state) {
  const hit = planLabelAt(world, zoom, state)
  if (!hit) return false
  if (typeof hit.spec.open === 'function') hit.spec.open()
  else openPlanEdit({ kind: 'text', ...hit.spec })
  return true
}
/** Is world point `p` in box `b`, with `pad` world px of slack? */
export const inBox = (p, b, pad = 0) => !!b && p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad
