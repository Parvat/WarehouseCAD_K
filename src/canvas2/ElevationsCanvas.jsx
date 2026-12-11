import { useMemo } from 'react'
import { useCanvasStore } from '../store/useCanvasStore'
import { legendCounts } from '../utils/elevations'
import { nameOf } from '../utils/project'
import { useElevView, setShowColors, tint, tintOn, ELEV_FILL_OPACITY } from '../utils/elevationDraw'
import { bayLedger } from '../utils/bayLedger'
import { C, PLAN_KEPT, planTint } from '../theme/style'   // (style-pass) theme/style.js tokens

/* Elevations on the canvas (ELEVATIONS_PLAN.md §4) — ElevLegend: bottom left, the types in use with their colour and
   bay count, and the Show colours toggle. Types are set from a selection's Elevation section in Properties. */

/* the swatch as the bay fill looks: the tint at the fill's opacity over white (the rack's pale fill) */
const swatch = (color) => ({ width: 12, height: 12, borderRadius: 3, background: C.white, boxShadow: `inset 0 0 0 12px ${color}`, opacity: 1, border: `1px solid ${planTint(PLAN_KEPT.color.black, 0.25)}`, flexShrink: 0, position: 'relative' })
const Swatch = ({ color }) => <span style={{ ...swatch(color), boxShadow: 'none' }}><span style={{ position: 'absolute', inset: 0, borderRadius: 2, background: color, opacity: ELEV_FILL_OPACITY }} /></span>

export function ElevLegend() {
  const objects = useCanvasStore(s => s.objects), gridSize = useCanvasStore(s => s.gridSize) || 40
  const showColors = useElevView(s => s.showColors)
  const elevations = useCanvasStore(s => s.elevations)
  // the colours shown (the toggle) — and only with 2+ elevations, as the plan's fill
  const tinted = showColors && tintOn(elevations)
  const rows = useMemo(() => {
    const L = bayLedger(objects, gridSize, elevations)
    return legendCounts(objects, elevations, (r) => L.racks.get(r.id)?.counted || null)
  }, [objects, gridSize, elevations])
  if (!rows.length) return null
  return (
    <div aria-label="Elevation legend" style={{
      // past the fixed "← Hub" button at the window's bottom left, so neither covers the other
      position: 'absolute', left: 104, bottom: 12, zIndex: 50, padding: '6px 8px', borderRadius: 8, minWidth: 150,
      background: `var(--surface, ${C.white})`, border: `1px solid var(--border, ${PLAN_KEPT.color.elevBorder})`, boxShadow: `0 1px 4px ${planTint(PLAN_KEPT.color.black, 0.12)}`,
      fontFamily: 'var(--font-ui)', fontSize: PLAN_KEPT.fs.f11, color: `var(--text, ${PLAN_KEPT.color.elevInk})`, display: 'flex', flexDirection: 'column', gap: 3,
    }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: PLAN_KEPT.fs.f10, color: `var(--text3, ${PLAN_KEPT.color.grey500})`, textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer' }}>
        <input type="checkbox" checked={showColors} onChange={e => setShowColors(e.target.checked)} aria-label="Show elevation colours" />
        Elevations
      </label>
      {showColors && rows.map(({ type, bays }) => (
        <div key={type.id} data-legend-type={type.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {tinted ? <Swatch color={tint(type.color)} /> : <span style={{ width: 12, flexShrink: 0 }} />}
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{nameOf(elevations, type)}</span>
          <span style={{ fontFamily: 'var(--font-mono)', color: `var(--text2, ${PLAN_KEPT.color.elevText2})` }}>{bays} bay{bays === 1 ? '' : 's'}</span>
        </div>
      ))}
    </div>
  )
}
