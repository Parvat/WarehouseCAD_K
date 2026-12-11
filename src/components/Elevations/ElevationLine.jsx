import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../../store/useCanvasStore'
import { typeById } from '../../utils/elevations'
import { nameOf } from '../../utils/project'
import { selectionCells, cellTypes } from '../../utils/elevSelection'
import { T_FS, T_FW } from '../../studio/type.js'

/* The selection's elevation in Properties — read-only (ELEVATIONS_PLAN.md §3: elevations are set in the Elevations
   tab). "Elevation: 5 levels · 21'"; a selection carrying several: "mixed", each with
   its bays. */
export function ElevationLine() {
  const { objects, T, selectedIds, activeBaySelection } = useCanvasStore(useShallow(s => ({ objects: s.objects, T: s.elevations, selectedIds: s.selectedIds, activeBaySelection: s.activeBaySelection })))
  const types = useMemo(() => (T ? cellTypes(objects, T, selectionCells({ objects, selectedIds, activeBaySelection })) : []), [objects, T, selectedIds, activeBaySelection])
  if (!types.length) return null
  const name = (id) => { const t = typeById(T, id); return t ? nameOf(T, t) : '—' }
  return (
    <div aria-label="Elevation" title="Set elevations in the Elevations tab" style={{ display: 'flex', alignItems: 'baseline', gap: 6, fontSize: T_FS.label, fontWeight: T_FW.label, fontFamily: 'var(--font-mono)', color: 'var(--text2)', padding: '2px 0' }}>
      <span style={{ color: 'var(--text3)' }}>Elevation:</span>
      <span>{types.length === 1 ? name(types[0].id) : `mixed — ${types.map(x => `${name(x.id)} (${x.bays})`).join(', ')}`}</span>
    </div>
  )
}
