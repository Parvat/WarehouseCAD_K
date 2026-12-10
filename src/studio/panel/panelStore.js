// panelStore.js — (panels-simple) the right panel's own state alone, with no imports of the app's modules, so the keyboard and the
// canvas can read it without loading the check (an import cycle otherwise): panelState.js holds what it does.
import { create } from 'zustand'

export const usePanel = create(() => ({ open: false, filter: null, all: false, scope: null, title: null, view: null, back: null, win: null }))
/** Set by panelState.js: fold the problem list (Esc). */
export const panelActions = { closeList: null }
