import { HOME_TOOL } from '../utils/homeTool'
import { useCanvasStore } from '../store/useCanvasStore'
import { TOOLS } from '../constants'
import { useEffect, useState } from 'react'
import { useFillTool, useRackingSettings, cancelFill, setFillAisle, fillEquipment, fillSection, setFillDesign, setFillCustom } from '../utils/fillTool'
import { B, MONO, modePill, Sep, Seg, CloseBtn, barBtn, btnClass } from '../studio/barParts'
import { useViewPrefs } from '../studio/viewPrefs'
import { useLengthField } from '../studio/lengthField'   // (units-2)
import { isDefaultUnits, fmtLength, unitsNow, parseLengthAs, useUnits, barLength } from '../utils/units'
import { T_FS, T_FW } from '../studio/type.js'

/* the bar's 26h inset value (C10's Aisle) and its fields (Beam, Max run) */
const valueBox = { height: 26, padding: '0 8px', display: 'flex', alignItems: 'center', borderRadius: 6, background: B.inset, fontFamily: MONO, fontSize: T_FS.value, fontWeight: T_FW.value, color: B.strong, border: 0, boxSizing: 'border-box' }
const word = { color: B.muted, fontSize: T_FS.value, fontWeight: T_FW.value }
/** 10.5 → 10′ 6″ (C10's Aisle) */
const ftInPrime = (ft) => { if (!isDefaultUnits()) return fmtLength(ft * 12, 'card', 'space'); const t = Math.round(ft * 12), f = Math.floor(t / 12), i = t - f * 12; return `${f}′ ${i}″` }   // (units-2) the project's units
/** "11", "10.5", "10' 6", "10′ 6″", "10 6" → feet; null when it isn't a length */
export function parseAisleFt(t) {
  // (units-2) Metric: any length (a bare number is mm); Imperial: "10 6" as before, then every other form (utils/units.js)
  if (unitsNow().metric) { const v = parseLengthAs(t, 'ft'); return v > 0 ? v : null }
  const m = String(t ?? '').trim().match(/^(\d+(?:\.\d+)?)\s*(?:ft|'|′)?\s*(?:(\d+(?:\.\d+)?)\s*(?:in|"|″)?)?$/)
  if (!m) { const v = parseLengthAs(t, 'ft'); return v > 0 ? v : null }
  const ft = Number(m[1]) + (m[2] != null ? Number(m[2]) / 12 : 0)
  return ft > 0 ? ft : null
}

/* The Aisle field: the forklift's aisle until a length is typed — that one for this fill only (utils/fillTool.js
   setFillAisle), Project settings untouched; emptied, back to the forklift's. */
function AisleField({ forkliftFt }) {
  useUnits()
  const typed = useFillTool(st => st.aisleFt)
  const shown = ftInPrime(typed ?? forkliftFt)
  const [text, setText] = useState(shown)
  useEffect(() => setText(shown), [shown])
  const commit = () => {
    const ft = text.trim() ? parseAisleFt(text) : null
    if (text.trim() && ft == null) { setText(shown); return }                        // not a length: as it was
    setFillAisle(ft != null && Math.abs(ft - forkliftFt) > 1e-6 ? ft : null)
    setText(ftInPrime(ft ?? forkliftFt))
  }
  return (
    <input aria-label="Aisle" className="st-field" title={typed ? `This fill only — the forklift’s is ${ftInPrime(forkliftFt)} (Project settings)` : 'The forklift’s aisle (Project settings) — type another for this fill only'}
      value={text} onChange={e => setText(e.target.value)} onBlur={commit} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur() }}
      style={{ ...valueBox, width: 64, color: typed ? B.accent : B.strong }} />
  )
}

/** (units-2) Max run, typed in any form, shown in the project's units; committed on Enter / blur. */
function MaxRunField({ s }) {
  const lp = useLengthField(s.maxRunFt, (ft) => { if (ft > 0) s.setSetting('maxRunFt', ft) }, { unit: 'ft', live: false, min: 0.01, format: barLength })   // (round 8, item 3) 150′ 0″ (was: 150)
  return <input aria-label="Max rack run (ft)" className="st-field" style={{ ...valueBox, width: 80 }} {...lp} role={undefined} onKeyDown={e => { e.stopPropagation(); lp.onKeyDown(e) }} />
}

/* Fill racking's mode bar (STUDIO.md §1; design/studio/Studio.dc.html C10), top 76, while the tool is on: the
   Racking settings the fill uses — Rows ↔ | Rows ↕ (the orientation), Beam and Max run (kept from the bar before),
   the aisle it leaves — one source (ui-polish-3): over a section (the pointer, or the drag started in one) READ-ONLY, the
   section's equipment and its width — "VNA / turret · 7 ft (from section)"; to change it, change the section's
   Equipment in its card; outside every section typed — the project's forklift's by default; a length typed is for
   this fill only, Project settings unchanged — under the forklift's minimum, an amber line: "7′ 0″ is below Reach truck minimum 10′ 0″. Needs its own section."), the box's live rows · positions (a fill commits on release; before a box: the hint), ✕ (Esc
   too) back to Select. */
export function FillOptionsBar() {
  const s = useRackingSettings()
  const plan = useFillTool(st => st.plan)
  // the equipment this fill works to: the section the drag starts in, else the project's forklift (utils/fillTool.js)
  const from = useFillTool(st => st.drag?.from || st.at || null), typed = useFillTool(st => st.aisleFt)
  const objects = useCanvasStore(st => st.objects)
  const eq = fillEquipment(objects, from), inSection = !!fillSection(objects, from)
  const under = !inSection && typed && Number.isFinite(eq.minAisleFt) && typed < eq.minAisleFt - 1e-9
  // the bar goes when the tool ends: a typed aisle and the Custom design go with it
  useEffect(() => () => { setFillAisle(null); setFillDesign('project'); setFillCustom('pickFt', null); setFillCustom('moveFt', null) }, [])
  /* (fill-simple, PP) no Equipment switch: outside every section one Aisle box — the project forklift's aisle, a length typed
     for this fill only (Project settings unchanged), the project's again when the bar opens (was: Project forklift | Custom,
     Custom's Aisle to pick and Space to move, and the amber line's Use Custom) */
  const num = (k, v) => { const n = Number(v); if (Number.isFinite(n) && n > 0) s.setSetting(k, n) }
  const close = () => { cancelFill(); useCanvasStore.getState().setActiveTool(HOME_TOOL) }
  const cardW = useViewPrefs(v => v.cardW)
  return (
    <div role="toolbar" aria-label="Fill racking options" data-mode-bar="fill" className="st-pill" style={{ ...modePill, maxWidth: `min(calc((50vw - ${cardW + 24}px) / 0.38), calc((50vw - 72px) / 0.62))`, ...(under ? { flexWrap: 'wrap', rowGap: 4 } : {}) }}>
      <span style={{ fontSize: T_FS.title, fontWeight: T_FW.title, color: B.strong }}>Fill racking</span>
      <Sep />
      <Seg aria="Row direction" options={[
        { value: 'horizontal', label: 'Rows ↔', aria: 'Rows across', on: s.orientation === 'horizontal', onClick: () => s.setSetting('orientation', 'horizontal') },
        { value: 'vertical', label: 'Rows ↕', aria: 'Rows down', on: s.orientation === 'vertical', onClick: () => s.setSetting('orientation', 'vertical') },
      ]} />
      <span style={word}>Beam</span>
      <select aria-label="Beam" className="st-field" value={s.beamIn} onChange={e => num('beamIn', e.target.value)} style={{ ...valueBox, width: 64 }}>
        {[72, 84, 96, 108, 120, 144].map(v => <option key={v} value={v}>{v}″</option>)}
      </select>
      <span style={word}>Max run</span>
      <MaxRunField s={s} />
      {/* the pallet, the forklift (its aisle) and the wall clearance: Project settings (utils/project.js) */}
      {inSection
        ? <><span style={word}>Aisle</span><span aria-label="Aisle" data-aisle-from="section" title="The section's equipment — change it in the section's card" style={{ ...valueBox, fontFamily: 'inherit', color: B.text }}>{eq.label} · {+Number(eq.aisleFt).toFixed(2)} ft <span style={{ color: B.muted, marginLeft: 4 }}>(from section)</span></span></>
        : <><span style={word}>Aisle</span><AisleField forkliftFt={eq.aisleFt ?? 10.5} /></>}
      <Sep />
      {plan
        ? <span aria-label="Fill estimate" style={word}><span style={{ fontFamily: MONO, color: B.text }}>{plan.rows}</span> row{plan.rows === 1 ? '' : 's'} · <span style={{ fontFamily: MONO, color: B.accent }}>{plan.positions.toLocaleString('en-US')}</span> pos</span>
        : <span style={{ ...word, flex: '0 100 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title="Drag a box · Esc cancels">Drag a box · Esc cancels</span>}
      {under && <span role="status" aria-label="Aisle warning" data-fill-warning style={{ color: B.warnFg, fontSize: T_FS.value, fontWeight: T_FW.value, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 8 }}>{ftInPrime(typed)} is below {eq.label} minimum {ftInPrime(eq.minAisleFt)}. Needs its own section.</span>}
      <Sep />
      <button type="button" aria-label="Done" title="Done (Esc)" onClick={close} className={btnClass(true)} style={barBtn(true)}>Done</button>
      <CloseBtn label="Close Fill racking" title="Done (Esc)" onClick={close} />
    </div>
  )
}
