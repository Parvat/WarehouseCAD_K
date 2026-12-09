// viewPrefs.js — small per-browser view preferences the Studio frame and the canvas share (localStorage, never the
// canvas store or the layout).
//   dblClickFit — double-click on empty canvas also fits to content (off by default: a big jump while editing)
//   card        — what the right card shows: 'tabs' (Properties | Elevations) or 'generate'
//   rulesOpen   — the Rules profiles dialog (the layout menu opens it; so does the Generate card's note)
//   cardW       — the right card's width (its left edge dragged, 300–640; double-click: 300), the same for every tab
//   sectionNames — the bottom-right island's Sections: every section's name tab shown (off by default; a section's name
//                  shows anyway while it is hovered or selected — canvas2/SectionNames.jsx)
//   rowLabels   — the bottom-right island's Rows: the R1, R2 … labels at the row ends (on by default; shown anyway while
//                  the Tally drawer or its Pop out is open — bomFull, studio/TallyDrawer.jsx)
import { create } from 'zustand'
import { setRightPanel } from '../utils/rightPanel'

const DBLCLICK_FIT_KEY = 'trace.canvas2.dblClickFit'
const CARD_W_KEY = 'trace.studio.cardw.v1'
export const CARD_W = 300, CARD_W_MIN = 300, CARD_W_MAX = 640
export const clampCardW = (w) => (Number.isFinite(w) ? Math.round(Math.min(CARD_W_MAX, Math.max(CARD_W_MIN, w))) : CARD_W)
const readCardW = () => { try { const v = Number(localStorage.getItem(CARD_W_KEY)); return v ? clampCardW(v) : CARD_W } catch { return CARD_W } }
const readFit = () => { try { return localStorage.getItem(DBLCLICK_FIT_KEY) === '1' } catch { return false } }
const NAMES_KEY = 'trace.studio.sectionNames', ROWS_KEY = 'trace.studio.rowLabels', SUMMARY_KEY = 'trace.studio.summaryOpen'
const readFlag = (k, dflt) => { try { const v = localStorage.getItem(k); return v == null ? dflt : v === '1' } catch { return dflt } }
const saveFlag = (k, on) => { try { localStorage.setItem(k, on ? '1' : '0') } catch { /* private window */ } }

export const useViewPrefs = create((set, get) => ({
  dblClickFit: readFit(),
  toggleDblClickFit: () => {
    const next = !get().dblClickFit
    try { localStorage.setItem(DBLCLICK_FIT_KEY, next ? '1' : '0') } catch { /* private window */ }
    set({ dblClickFit: next })
  },
  card: 'tabs',
  setCard: (card) => set({ card }),
  rulesOpen: false,
  setRulesOpen: (rulesOpen) => set({ rulesOpen }),
  sectionNames: readFlag(NAMES_KEY, false),
  setSectionNames: (on) => { saveFlag(NAMES_KEY, !!on); set({ sectionNames: !!on }) },
  // the right card's Summary fold under a selection's own fields (closed by default — studio/summaryCards.jsx)
  summaryOpen: readFlag(SUMMARY_KEY, false),
  setSummaryOpen: (on) => { saveFlag(SUMMARY_KEY, !!on); set({ summaryOpen: !!on }) },
  rowLabels: readFlag(ROWS_KEY, true),
  // (dimensions C) the View card's Your dimensions: the dimensions placed with the Dimension tool (on by default)
  userDims: readFlag('trace.studio.userDims', true),
  setUserDims: (on) => { saveFlag('trace.studio.userDims', !!on); set({ userDims: !!on }) },
  // (PP) the flues' dimensions: off by default — a flue shows only below its minimum, or with its row selected
  flueDims: readFlag('trace.studio.flueDims', false),
  setFlueDims: (on) => { saveFlag('trace.studio.flueDims', !!on); set({ flueDims: !!on }) },
  setRowLabels: (on) => { saveFlag(ROWS_KEY, !!on); set({ rowLabels: !!on }) },
  bomFull: false,
  setBomFull: (on) => set({ bomFull: !!on }),
  cardW: readCardW(),
  /** the card's width, clamped; `save` false while dragging (written on release) */
  setCardW: (w, { save = true } = {}) => {
    const cardW = clampCardW(w)
    set({ cardW })
    if (save) { try { localStorage.setItem(CARD_W_KEY, String(cardW)) } catch { /* private window */ } }
  },
}))

/** An object picked on the plan by the user (a click on it, or on a building's wall): the Generate card, if it is
 *  showing, closes — its unsaved Forklift / Wall clearance go with it, as on Cancel — and the card shows Properties for
 *  what was picked. */
export function pickedOnPlan() {
  if (useViewPrefs.getState().card !== 'generate') return
  useViewPrefs.getState().setCard('tabs')
  setRightPanel({ tab: 'properties' })
}

/** The canvas's fit-to-content, registered by Canvas2 so the bottom-right island's Fit can call it. */
export const fitRef = { current: null }
