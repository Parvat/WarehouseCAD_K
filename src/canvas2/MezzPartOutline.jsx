import { Rect } from 'react-konva'
import { SELECT_BLUE } from '../theme/tokens'
import { useMezzPart, mezzPartBox } from '../racks/mezzPart'
import { PLAN_KEPT } from '../theme/style'   // (style-pass) theme/style.js tokens

/* (bom-setups B2) A mezzanine's picked part — a pallet gate or a stair (racks/mezzPart.js) — outlined in the selection blue
   while that mezzanine alone is selected: a Check item about a gate selects the gate, not the whole deck. Chrome only
   (screen-width stroke, listening off). */
export function MezzPartOutline({ objects, gridSize = 40, selectedIds = [] }) {
  const part = useMezzPart(s => s.part)
  if (!part || selectedIds.length !== 1 || selectedIds[0] !== part.id) return null
  const b = mezzPartBox(objects.find(o => o.id === part.id), part, gridSize)
  if (!b) return null
  return <Rect name={'mezz-part:' + part.kind + ':' + part.i} x={b.x} y={b.y} width={b.w} height={b.h} stroke={SELECT_BLUE} strokeWidth={PLAN_KEPT.lw.w2}
    dash={[6, 3]} strokeScaleEnabled={false} listening={false} perfectDrawEnabled={false} />
}
