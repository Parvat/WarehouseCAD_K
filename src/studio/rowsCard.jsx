import { useMemo } from 'react'
import { useCanvasStore } from '../store/useCanvasStore'
import { useSettledStore } from '../canvas2/settled'
import { rowValues, setRowField } from '../utils/rowFields'
import { BEAM_PRESETS_IN } from '../utils/bayBeam'
import { isLockedIn } from '../utils/layers'
import { nameOf } from '../utils/project'
import { Sec, Grid2, Field, NumInput, SelectField, LockedFields } from './cardParts'
import { ftIn } from './cards'

const MIXED = { placeholder: 'Mixed', 'data-mixed': '' }

/** (dealer-fixes-a, round 2, item 1) The fields several selected rows share, at the top of their card: Bays, Levels, Beam
 *  length, Frame depth, Elevation — the value they all have, or Mixed until one is typed; typed, it is every row's (one undo
 *  step — utils/rowFields.js). */
export function RowsFields({ ids }) {
  const { objects, T, gs, layers } = useSettledStore(s => ({ objects: s.objects, T: s.elevations, gs: s.gridSize || 40, layers: s.layers }))
  const v = useMemo(() => rowValues(objects, T, ids, gs), [objects, T, gs, ids.join('|')])   // eslint-disable-line react-hooks/exhaustive-deps
  const locked = ids.length > 0 && ids.every(id => isLockedIn(layers, objects.find(o => o.id === id)))
  const set = (k) => (n) => setRowField(useCanvasStore, ids, k, n)
  const num = (k, label, aria, max) => (
    <Field label={label}>
      <NumInput aria={aria} value={v[k] ?? ''} min={1} step={1} onCommit={n => { if (n >= 1 && n <= max) set(k)(n) }} inputProps={v[k] == null ? MIXED : undefined} />
    </Field>
  )
  const preset = v.beamIn == null || BEAM_PRESETS_IN.includes(v.beamIn)
  return (
    <Sec aria-label="Rows fields" data-rows-fields={v.rows.length}>
      <LockedFields locked={locked}>
        <Grid2>
          {num('bays', 'Bays', 'Bays', 200)}
          {num('levels', 'Levels', 'Levels', 20)}
          <Field label="Beam length">
            <SelectField aria="Beam length" value={v.beamIn == null ? 'mixed' : String(v.beamIn)} onChange={e => { const n = Number(e.target.value); if (Number.isFinite(n)) set('beamIn')(n) }}>
              {v.beamIn == null && <option value="mixed">Mixed</option>}
              {!preset && <option value={String(v.beamIn)}>{ftIn(v.beamIn)}</option>}
              {BEAM_PRESETS_IN.map(b => <option key={b} value={String(b)}>{ftIn(b)}</option>)}
            </SelectField>
          </Field>
          <Field label="Frame depth" title="A wall row keeps its wall clearance and grows away from the wall; the others grow about their centre">
            <NumInput aria="Rack depth" value={v.depthIn ?? ''} min={1} onCommit={set('depthIn')} inputProps={v.depthIn == null ? MIXED : undefined} />
          </Field>
        </Grid2>
        {T?.types?.length > 0 && (
          <Field label="Elevation">
            <SelectField words aria="Elevation" value={v.typeId ?? 'mixed'} onChange={e => { if (e.target.value !== 'mixed') set('typeId')(e.target.value) }}>
              {v.typeId == null && <option value="mixed">Mixed</option>}
              {T.types.map(t => <option key={t.id} value={t.id}>{nameOf(T, t)}</option>)}
            </SelectField>
          </Field>
        )}
      </LockedFields>
    </Sec>
  )
}
