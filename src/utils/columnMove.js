// columnMove.js — how a column line moves (dealer-fixes-a, round 2, item 4; column grid rule 3, PP's decision): 'line' — This
// line: only that line moves, the two bays beside it change, every other line stays (the default); 'after' — All after: that line
// and every line past it, their spacing kept. The switch is in the column's selection bar; the choice is the browser's, kept
// until changed. It goes for a column or a line dragged and for a bay typed.

import { create } from 'zustand'

const KEY = 'trace.columnMove.v1'
const read = () => { try { return localStorage.getItem(KEY) === 'after' ? 'after' : 'line' } catch { return 'line' } }
export const useColumnMove = create((set) => ({
  mode: read(),
  setMode: (mode) => { const m = mode === 'after' ? 'after' : 'line'; try { localStorage.setItem(KEY, m) } catch { /* a private window */ } set({ mode: m }) },
}))
export const columnMoveMode = () => useColumnMove.getState().mode
