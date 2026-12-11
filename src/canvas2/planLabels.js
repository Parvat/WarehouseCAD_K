// planLabels.js — (round2 8) the plan's own labels plugged into edit in place (planEdit.js), installed once by Canvas2:
//   - a dimension number — an automatic one (an aisle, a wall to a row, a flue …) or your own (annot_dim): the gap box
//     (GapEdit.jsx: Move All after | This row, the rows that will move shown) — a single click opens it too, as before;
//   - a text: typed again right there (its own editor, DrawBar.jsx TextEditor — Enter applies, Shift+Enter a new line, Esc
//     cancels);
//   - a drawn shape's dimensions (its ruler on): a rectangle's width or length, a line's or an arrow's length.
// Other parts register their own (zones: a zone's name and its sizes — registerPlanLabel, planEdit.js).
import { registerPlanLabel, inBox } from './planEdit'
import { gapSpotAt } from './gapSpots'
import { useGapEdit } from './GapEdit'
import { pickAt } from './hitTest'
import { editText, setDrawnLength } from '../utils/drawTool'
import { dimLabels, dimWidth, canDim } from '../render/drawnShapes'
import { getTextSizes } from '../utils/textSizes'
import { isLockedIn } from '../utils/layers'
import { useCanvasStore } from '../store/useCanvasStore'
import { editLength } from '../utils/units'

/** A shape's dimension label's box (world px), as shapes.jsx draws it (turned with it). */
function dimBox(l) {
  const w = dimWidth(l), x0 = l.anchor === 'left' ? 0 : -w / 2, y0 = -l.fs * 0.6, h = l.fs * 1.2
  const a = ((l.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  const P = [[x0, y0], [x0 + w, y0], [x0, y0 + h], [x0 + w, y0 + h]].map(([u, v]) => [l.x + u * c - v * s, l.y + u * s + v * c])
  const xs = P.map(p => p[0]), ys = P.map(p => p[1])
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
}

let installed = false
export function installPlanLabels() {
  if (installed) return
  installed = true
  // a dimension number: the gap box, as a click opens it (useCanvasInteraction.js upGesture)
  registerPlanLabel('gap', ({ world, zoom }) => {
    const g = gapSpotAt(world, zoom)
    if (!g) return null
    return { key: 'gap:' + g.key, open: () => {
      if (g.aisleId || g.dimId) useCanvasStore.getState().selectObject(g.aisleId || g.dimId, false)
      useGapEdit.setState({ edit: g, plan: null })
    } }
  })
  // a drawn shape's dimension (its ruler on): its width, length or a line's length, typed
  registerPlanLabel('shape-dim', ({ world, zoom, state }) => {
    const st = state || useCanvasStore.getState(), gs = st.gridSize || 40, pad = 3 / (zoom || 1)
    for (const o of [...st.objects].reverse()) {
      if (!o?.showDims || !canDim(o) || o.visible === false || isLockedIn(st.layers, o)) continue
      if (o.type !== 'line' && !(o.type === 'rect' && !(o.rotation % 360))) continue
      for (const l of dimLabels(o, gs, getTextSizes())) {
        if (!['w', 'h', 'len'].includes(l.key)) continue
        const box = dimBox(l)
        if (!inBox(world, box, pad)) continue
        const px = l.key === 'w' ? o.width : l.key === 'h' ? o.height : Math.hypot(o.x2 - o.x1, o.y2 - o.y1)
        const aria = l.key === 'w' ? 'Shape width' : l.key === 'h' ? 'Shape length' : 'Line length'
        return { key: 'shape-dim:' + o.id + ':' + l.key, box, fontPx: l.fs, kind: 'length', aria, value: editLength(px / gs),
          commit: (ft) => {
            const S = useCanvasStore.getState()
            if (l.key === 'len') return setDrawnLength(useCanvasStore, o.id, ft) ? true : 'Not changed'
            S.commitObjectUpdate(o.id, l.key === 'w' ? { width: ft * gs } : { height: ft * gs })
            return true
          } }
      }
    }
    return null
  })
  // a text: its own editor, right there
  registerPlanLabel('text', ({ world, zoom, state }) => {
    const st = state || useCanvasStore.getState()
    const hit = pickAt(st.objects, st.layers, world.x, world.y, zoom, st.gridSize || 40)
    const o = hit.id && st.objects.find(q => q.id === hit.id)
    if (!o || o.type !== 'text' || o.locked) return null
    return { key: 'text:' + o.id, open: () => editText(useCanvasStore, o.id) }
  })
}
