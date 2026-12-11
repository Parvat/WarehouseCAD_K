// ZoneDoors.jsx — (zones-fix 1d) the parts of a zone's doors that are not the zone's own drawing (canvas2/shapes.jsx
// ZoneShape draws the doors, their swings and dimensions):
//   ZoneDoorAddPreview — + Door's add mode: the door where a click would put it, on the zone's edge under the pointer (blue);
//   ZoneDoorKeys       — Delete / Backspace with a door picked deletes that door (one undo step) before the app's own Delete
//                        (which would delete the zone); Esc ends the add mode, or lets the picked door go; the pick lets go
//                        when its zone is no longer the selection.
import { useEffect } from 'react'
import { Group, Line } from 'react-konva'
import { useCanvasStore } from '../store/useCanvasStore'
import { useZoneDoors, addPreview, cancelAddDoor, deletePickedDoor } from './zoneDoorStore'
import { doorGeom } from '../render/zoneDoors'
import { isTypingTarget, textOwnsKey } from '../utils/typing'
import { SELECT_BLUE } from '../theme/tokens'
import { useLiveObjects } from './live'
import { C, PLAN_KEPT } from '../theme/style'   // (style-pass) theme/style.js tokens

export function ZoneDoorAddPreview() {
  useZoneDoors(s => s.hover)
  const objects = useLiveObjects()   // the live objects (canvas2/live.js): the zone as drawn now
  const p = addPreview({ getState: () => ({ ...useCanvasStore.getState(), objects }) })
  if (!p) return null
  const g = doorGeom(p.zone, p.door)
  return (
    <Group name="zone-door-add" listening={false}>
      <Line points={[g.a.x, g.a.y, g.b.x, g.b.y]} stroke={C.white} strokeWidth={PLAN_KEPT.lw.w4} strokeScaleEnabled={false} listening={false} />
      <Line points={[g.hinge.x, g.hinge.y, g.tip.x, g.tip.y]} stroke={SELECT_BLUE} strokeWidth={PLAN_KEPT.lw.w2} strokeScaleEnabled={false} listening={false} />
      <Line points={g.arc} stroke={SELECT_BLUE} strokeWidth={PLAN_KEPT.lw.w1_5} dash={[4, 3]} strokeScaleEnabled={false} listening={false} />
    </Group>
  )
}

export function ZoneDoorKeys() {
  const sel = useCanvasStore(s => s.selectedIds)
  const pick = useZoneDoors(s => s.pick), adding = useZoneDoors(s => s.adding)
  // the pick (and the add mode) let go when their zone is no longer the one thing selected
  useEffect(() => {
    const only = sel.length === 1 ? sel[0] : null
    if (pick && pick.zoneId !== only) useZoneDoors.setState({ pick: null, drag: null })
    if (adding && adding !== only) cancelAddDoor()
  }, [sel, pick, adding])
  useEffect(() => {
    const key = (e) => {
      // a field being typed in keeps every key (the edit box's own Esc and Enter too)
      if (textOwnsKey(e) || isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return
      const s = useZoneDoors.getState()
      if (e.key === 'Escape' && (s.adding || s.pick)) {
        e.preventDefault(); e.stopPropagation()
        if (s.adding) cancelAddDoor(); else useZoneDoors.setState({ pick: null, drag: null })
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.pick && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault(); e.stopPropagation()
        deletePickedDoor(useCanvasStore)
      }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])
  return null
}
