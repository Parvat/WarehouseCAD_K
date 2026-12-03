// pbDefaults.js — (pb-round4 2, 3) THE DEALER'S PUSH-BACK DEFAULTS: the frame depth, the max spacer and the chain pattern
// a new push-back is built with (racks/depthChain.js), set by the card's "Use as default for new push-backs". Kept like the
// BOM setups (racks/setupStore.js): in this browser (localStorage `trace.pbDefaults.v1`, every read and write in
// try/catch) and in the layout file (`pbDefaults` — utils/saveLoad.js), so the layout opens on another computer building
// new push-backs the same way. The open file's wins over this browser's; none: 48 in frames, 48 in max spacer, the default
// chain. A setting, not a drawing step: not undone with Ctrl+Z.
//
// THE HINT: the first time ever a push-back's card shows its chain, one line under it — "Using 48 in frames and 48 in max
// spacer. Change and click Use as default." — once, never a popup (localStorage `trace.pbChainHint.v1`).
import { create } from 'zustand'
import { cleanChain, CHAIN_DEFAULTS } from './depthChain'
import { maxDeepOf, PB_MAX_DEEP } from './laneEngine'

export const LS_KEY = 'trace.pbDefaults.v1'
export const HINT_KEY = 'trace.pbChainHint.v1'

/** A defaults record made clean: { frameIn, maxSpacerIn, maxDeep (pb-round6 4), pattern (a chain, or null) }, or null. */
export function cleanPbDefaults(d) {
  if (!d || typeof d !== 'object') return null
  const f = Number(d.frameIn), m = Number(d.maxSpacerIn)
  return { frameIn: f > 0 ? f : CHAIN_DEFAULTS.frameIn, maxSpacerIn: m > 0 ? m : CHAIN_DEFAULTS.maxSpacerIn, maxDeep: maxDeepOf(d.maxDeep), pattern: cleanChain(d.pattern) }
}
function readLs() {
  try { const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_KEY) : null; return cleanPbDefaults(raw ? JSON.parse(raw) : null) } catch { return null }
}
function readHint() {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(HINT_KEY) === 'seen' } catch { return false }
}

/** { mine (this browser's), layout (the open file's), hintSeen }. */
export const usePbDefaults = create(() => ({ mine: readLs(), layout: null, hintSeen: readHint() }))
export const reloadPbDefaults = () => usePbDefaults.setState({ mine: readLs(), layout: null, hintSeen: readHint() })

/** The defaults a new push-back is built with: the file's, else this browser's, else the built-in ones. */
export function pbDefaultsNow(st = usePbDefaults.getState()) {
  return st.layout || st.mine || { frameIn: CHAIN_DEFAULTS.frameIn, maxSpacerIn: CHAIN_DEFAULTS.maxSpacerIn, maxDeep: PB_MAX_DEEP.def, pattern: null }
}
/** Use as default for new push-backs: this browser's and the open file's. */
export function savePbDefaults(d) {
  const c = cleanPbDefaults(d)
  if (!c) return
  usePbDefaults.setState({ mine: c, layout: c })
  try { localStorage.setItem(LS_KEY, JSON.stringify(c)) } catch { /* storage refused: the app works on */ }
}
/** The file: what it carries (null when nothing was set), and what it brings when opened. */
export const pbDefaultsForFile = (st = usePbDefaults.getState()) => st.layout || null
export const loadPbDefaults = (d) => usePbDefaults.setState({ layout: cleanPbDefaults(d) })

/** The hint, shown once: on the first push-back whose card shows it (`hintFor`, this page), never again after. */
export function markHintSeen(id, moved = false) {
  if (moved) { usePbDefaults.setState({ hintFor: id }); return }   // the first card was a placement's ghost: this rack's
  if (usePbDefaults.getState().hintSeen) return
  usePbDefaults.setState({ hintSeen: true, hintFor: id })
  try { localStorage.setItem(HINT_KEY, 'seen') } catch { /* private window */ }
}
