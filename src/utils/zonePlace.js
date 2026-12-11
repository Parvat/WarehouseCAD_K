// zonePlace.js — (zones-fix 1a; design/zone2.png frame 1) placing a zone: pick its type in the Sections list, a ready-made
// box at the type's default size follows the mouse (dashed, its name in it, "40′ × 30′ · click to place · Esc cancels" under
// it — canvas2/CopyChange.jsx PlacementGhost), a click drops it (one undo step), Esc cancels. No drag-to-draw. Snaps as a
// zone always did (utils/placement.js snapZone: inside the walls, onto wall faces, rack faces and other zones; Alt: none).
// After the drop: Select, the new zone selected.
//
// The two exports any list of zone types uses (the centre pill's Section menu today, the left tool bar's list next):
//   ZONE_PLACE_ITEMS  [{ id, label, icon }] — Office, Washroom, Staging, Custom zone (icon: studio/iconData.js, kind 'object')
//   startZonePlace(typeId) — starts the placement of a zone of that type.

import { nanoid } from 'nanoid'
import { useCanvasStore } from '../store/useCanvasStore'
import { startPlacement } from './placement'
import { endTool } from './toolSwitch'
import { getCanvasContainerSize } from './canvasContainer'
import { ZONE_PLACE_ITEMS, newZoneOfKind } from './zones'

export { ZONE_PLACE_ITEMS }

/** Start placing a zone of type `typeId` ('zone_office' …): its box at the view's centre until the mouse moves it. → true. */
export function startZonePlace(typeId, store = useCanvasStore) {
  endTool(store)
  const st = store.getState(), gs = st.gridSize || 40
  const { w, h } = getCanvasContainerSize()
  const at = { x: (w / 2 - (st.panX || 0)) / (st.zoom || 1), y: (h / 2 - (st.panY || 0)) / (st.zoom || 1) }
  const zone = { id: nanoid(), ...newZoneOfKind(typeId, at, gs) }
  return startPlacement(store, [zone], { at, toSelect: true, escHint: 'Esc cancels' })
}
