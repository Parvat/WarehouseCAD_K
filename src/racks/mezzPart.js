// mezzPart.js — (bom-setups B2) the one part of a mezzanine picked out: a pallet gate or a stair — { id (the mezzanine),
// kind: 'gate' | 'stair', i } or null. A Check item about a gate or a stair selects that part, not the whole deck (the
// mezzanine selected, its part outlined — canvas2/MezzPartOutline.jsx); a press on the part on the plan picks it too. It
// goes when the selection is anything else. Presentation state only (never saved, never undone).
import { create } from 'zustand'
import { mezzGates, mezzStairs } from './mezzanine'

export const useMezzPart = create(() => ({ part: null }))
export const setMezzPart = (part) => useMezzPart.setState({ part: part || null })

/** The picked part's world box ({ x, y, w, h }), or null — a gate's bar grown to a hand's width, a stair's footprint. */
export function mezzPartBox(o, part, gridSize = 40) {
  if (!o || !part || o.id !== part.id) return null
  if (part.kind === 'stair') { const s = mezzStairs(o, gridSize)[part.i]; return s ? { ...s.box } : null }
  const g = mezzGates(o, gridSize)[part.i]
  if (!g) return null
  const pad = gridSize / 2, x0 = Math.min(g.bar.x1, g.bar.x2), x1 = Math.max(g.bar.x1, g.bar.x2), y0 = Math.min(g.bar.y1, g.bar.y2), y1 = Math.max(g.bar.y1, g.bar.y2)
  return { x: x0 - (x0 === x1 ? pad : 0), y: y0 - (y0 === y1 ? pad : 0), w: x1 - x0 + (x0 === x1 ? 2 * pad : 0), h: y1 - y0 + (y0 === y1 ? 2 * pad : 0) }
}
