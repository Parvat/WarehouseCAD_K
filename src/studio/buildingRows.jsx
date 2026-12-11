import { useCanvasStore } from '../store/useCanvasStore'
import { C, MONO, Caption } from './cardParts'
import { T_FS, T_FW } from './type.js'
import { LINE_W } from '../theme/style.js'

const n = (v) => (v ?? 0).toLocaleString('en-US')

/** (dealer-fixes-a 4) Each building's pallet positions and the layout's total, to compare them side by side; a click on one
 *  selects it. `list`: [{ id, title, positions, usable? }] (utils/buildings.js). */
export function BuildingRows({ list, caption }) {
  const usable = list.some(b => b.usable != null)
  const sum = (k) => list.reduce((t, b) => t + (b[k] || 0), 0)
  const num = (v, color) => <span style={{ width: 58, textAlign: 'right', fontFamily: MONO, color }}>{v}</span>
  const pick = (id) => { const st = useCanvasStore.getState(); if (st.objects.some(o => o.id === id)) { st.selectObject(id, false); st.setActiveWall(null) } }
  return (
    <div data-buildings style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: T_FS.value, fontWeight: T_FW.value }}>
      <div style={{ display: 'flex', alignItems: 'baseline' }}>
        <span style={{ flex: 1 }}><Caption>{caption}</Caption></span>
        {usable && <span style={{ width: 58, textAlign: 'right', color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>positions</span>}
        {usable && <span style={{ width: 58, textAlign: 'right', color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>usable</span>}
      </div>
      {list.map(b => (
        <button key={b.id} type="button" className="st-hov" data-building={b.title} title={`Select ${b.title}`} onClick={() => pick(b.id)}
          style={{ display: 'flex', alignItems: 'baseline', margin: '0 -6px', padding: '3px 6px', border: 0, borderRadius: 6, background: 'transparent', color: C.text, fontSize: T_FS.value, fontWeight: T_FW.value, textAlign: 'left', cursor: 'pointer' }}>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{b.title}</span>
          {num(n(b.positions), C.strong)}
          {usable && num(n(b.usable), C.accent)}
        </button>
      ))}
      <div data-building="Total" style={{ display: 'flex', alignItems: 'baseline', paddingTop: 4, borderTop: `${LINE_W.line}px solid ${C.divider}`, fontWeight: T_FW.value, color: C.strong }}>
        <span style={{ flex: 1 }}>Total</span>
        {num(n(sum('positions')), C.strong)}
        {usable && num(n(sum('usable')), C.accent)}
      </div>
    </div>
  )
}
