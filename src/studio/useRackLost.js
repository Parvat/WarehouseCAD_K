// useRackLost.js — (pb-round6 3) ONE USABLE NUMBER: a rack's lost positions exactly as the layout's usable figure takes them
// off (generate/usableCapacity.js rackPositionsLost: past the depth chain, covered by a zone or a rack, behind a short face,
// on a column), with the same forklift, column check and bay ledger as the layout total (studio/cards.jsx useLayoutFigures).
// The push-back's card head and its plan badge both read it. Held still during a drag, as the total is.
import { useMemo } from 'react'
import { useSettledStore } from '../canvas2/settled'
import { useBayLedger } from '../components/RightPanel/useBayLedger'
import { useColumnCheck } from '../generate/useColumnCheck'
import { rackPositionsLost } from '../generate/usableCapacity'

export function useRackLost(id) {
  const { objects, gridSize, elevations } = useSettledStore(s => ({ objects: s.objects, gridSize: s.gridSize || 40, elevations: s.elevations }))
  const ledger = useBayLedger(objects, gridSize)
  const { result, profile } = useColumnCheck()
  return useMemo(() => rackPositionsLost(id, objects, { profile, check: result, ledger, gridSize, elevations }), [id, objects, result, profile, ledger, gridSize, elevations])
}
