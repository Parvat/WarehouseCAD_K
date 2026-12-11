import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMheOptions } from '../../rules/useMheOptions'
import { generateBlocked } from '../../utils/sectionEdit'
import { Plus, Loader2 } from 'lucide-react'   // (no section-9 icon for these two)
import { Icon } from '../../studio/Icon'
import { useCanvasStore } from '../../store/useCanvasStore'
import { useRules } from '../../rules/useRules'
import { useRackingSettings } from '../../utils/fillTool'
import { UNITS } from '../../constants'
import { unitsOfRules, useUnits, unitLabel, isDefaultUnits } from '../../utils/units'
import { useLengthField } from '../../studio/lengthField'   // (units-2)
import { useProjectSetup, closeSetup, installStartScreen, projectOf, newProject, newId, palletName, withProject, syncTypesToPallets, layoutAffecting, ceilingInUse, palletInUse, generateBrief, ADVANCED_DEFAULTS, PALLET_DEFAULT, RULES_DEFAULTS, BUILDING_DEFAULTS, ASSUMED_CLEAR_IN } from '../../utils/project'
import { refreshNames } from '../../utils/elevTab'
import { regenBuilding, regenSummary } from '../../generate/regenerate'
import { regenerateRackingLocked, generateAndPlaceBatched } from '../../generate/traceGenerate'
import { bomSettings } from '../../utils/bom'
import { RulesTab } from './RulesTab'   // (rules A) the Rules tab
import { newJobRules } from '../../rules/checkRules'
import { walkwayInNow } from '../../utils/zoneCheck'
import { runLayoutCheck, useLayoutCheck } from '../../utils/layoutCheck'
import { SHADOW, CX, LINE_W, SPACE, STATE } from '../../theme/style.js'
import { T_FS, T_FW, T_HEADING } from '../../studio/type.js'

/* ── The project screen (PROJECT_SETUP.md) ──────────────────────────────────────────────────────────────────────────
   Two states:
   - a NEW project — the start screen (opened by installStartScreen, once per new project): ONE screen, no second step.
     01 Building (length × width on one row, clear height, sprinkler height), 02 Pallet (face × depth × height on one
     row, weight), 03 Layout (forklift, column grid, row direction, max run, wall clearance), Advanced folded. [Generate
     layout] writes the project and generates; [Draw it myself] writes it and closes. Medium-size, in THEME.md's spacing
     and type: section headers (mono number + Oswald title + a muted note), labels above compact inputs set side by
     side, units in the field, more space between groups than within them.
   - an EXISTING project (Project settings): ceiling heights and pallet sizes as lists — + Add, edit, delete (not one
     an elevation uses), set default; the forklift and walls; Advanced. A change that moves racks (the default pallet's
     face or depth, the forklift, the wall clearance) on a layout with generated racks asks Regenerate racking / Keep
     layout; ceilings and a pallet's height and weight only update the elevations and the checks.
   Save writes the project into the layout — one undo step. The beam face is an elevation's (the editor's); the project
   keeps only the default for new elevations (Advanced). */

const store = useCanvasStore
const S = {
  back: { position: 'fixed', inset: 0, zIndex: 200, background: CX.overlay, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { width: 'min(860px, 100%)', maxHeight: 'calc(100vh - 48px)', display: 'flex', flexDirection: 'column', background: 'var(--surface)', color: 'var(--text)', borderRadius: SPACE.popupRadius, border: `${LINE_W.line}px solid var(--border)`, boxShadow: SHADOW.float, fontFamily: 'var(--font-ui)' },
  sec: { padding: '14px 18px', borderTop: `${LINE_W.line}px solid var(--border)`, display: 'flex', flexDirection: 'column', gap: 8 },
  h: { fontFamily: 'var(--font-display)', ...T_HEADING },
  th: { fontSize: T_FS.label, fontFamily: 'var(--font-mono)', color: 'var(--text3)', textAlign: 'left', fontWeight: T_FW.label, padding: '0 4px 2px' },
  in: { width: '100%', minWidth: 0, height: SPACE.ctrlH, borderRadius: SPACE.ctrlRadius, padding: '0 8px', background: 'var(--surface2)', border: 0, fontSize: T_FS.value, fontWeight: T_FW.value, color: 'var(--text)', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' },
  btn: { display: 'inline-flex', alignItems: 'center', gap: 5, height: SPACE.ctrlH, padding: '0 12px', borderRadius: SPACE.ctrlRadius, fontSize: T_FS.button, fontWeight: T_FW.button, cursor: 'pointer', border: `${LINE_W.line}px solid var(--border)`, background: 'var(--surface)', color: 'var(--text)' },
  solid: { background: "var(--accent-solid)", color: "var(--accent-fg)", borderColor: 'transparent' },
  note: { fontSize: T_FS.label, fontWeight: T_FW.label, color: 'var(--text3)', lineHeight: 1.45 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 10 },
}
/* THEME.md §3–5: field label 11px uppercase .05em steel above the field; input 32px, fill bg2, 1px line, radius 2,
   mono value, unit right-aligned in steel; section header: number (mono 10px blue .14em) + title (Oswald 700
   uppercase 13px) + a muted note; 24px between groups, 12px within */
const T5 = {
  label: { fontSize: T_FS.label, fontWeight: T_FW.label, lineHeight: 1.3, color: 'var(--text3)', fontFamily: 'var(--font-ui)' },
  box: { position: 'relative', display: 'flex', alignItems: 'center', height: SPACE.ctrlH, minWidth: 0, background: 'var(--surface2)', border: 0, borderRadius: SPACE.ctrlRadius },
  input: { flex: 1, minWidth: 0, height: '100%', border: 'none', outline: 'none', background: 'transparent', padding: '0 8px', fontFamily: 'var(--font-mono)', fontSize: T_FS.value, fontWeight: T_FW.value, fontVariantNumeric: 'tabular-nums', color: 'var(--text)' },
  unit: { paddingRight: 8, fontSize: T_FS.label, fontWeight: T_FW.label, color: 'var(--text3)', fontFamily: 'var(--font-ui)', whiteSpace: 'nowrap' },
  times: { alignSelf: 'flex-end', height: SPACE.ctrlH, display: 'flex', alignItems: 'center', fontSize: T_FS.value, fontWeight: T_FW.value, color: 'var(--text3)', padding: '0 2px' },
}
const ftOf = (inch) => (inch > 0 ? Math.round((inch / 12) * 100) / 100 : '')
const inOf = (ft) => { const v = Number(ft); return Number.isFinite(v) && v > 0 ? Math.round(v * 12) : null }
const ASSUMED_FT = Math.round(ASSUMED_CLEAR_IN / 12)

/** A ceiling's field error: its sprinkler height above its clear height → the message, else null. */
export const sprinklerError = (c) => (c?.sprinklerIn > 0 && c?.clearHeightIn > 0 && c.sprinklerIn > c.clearHeightIn + 1e-6 ? 'Sprinkler height above the ceiling' : null)
/** (units-2) A length field by its name: "… (ft)" a length in feet, "… (in)" in inches — every form typed is read, the value
 *  shown in the project's units (studio/lengthField.js). The deck table's beam length and the hole pitch stay plain inches:
 *  they are catalogue keys (96″ must stay 96″). → 'ft' | 'in' | null */
const NOT_LENGTH = new Set(['Deck beam length (in)', 'Hole pitch (in)'])
const lengthUnitOf = (aria) => (typeof aria !== 'string' || NOT_LENGTH.has(aria) ? null : /\(ft\)$/.test(aria) ? 'ft' : /\(in\)$/.test(aria) ? 'in' : null)
function NumIn({ value, onChange, aria, step = 1, placeholder, error = null }) {
  const lenUnit = lengthUnitOf(aria), lp = useLengthField(value, onChange, { unit: lenUnit || 'ft' })
  const errStyle = error ? { ...S.in, boxShadow: "inset 0 0 0 var(--sx-field-error-line) var(--sx-error)" } : S.in
  if (lenUnit) return <input aria-label={aria} aria-invalid={error ? 'true' : undefined} title={error || undefined} placeholder={placeholder} style={errStyle} {...lp} />
  // `error`: a field error — the field outlined red, the message as its title and for screen readers
  return <input aria-label={aria} aria-invalid={error ? 'true' : undefined} title={error || undefined} type="number" min={0} step={step} value={value ?? ''} placeholder={placeholder} style={error ? { ...S.in, boxShadow: "inset 0 0 0 var(--sx-field-error-line) var(--sx-error)" } : S.in} onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))} />
}
/** A labelled number field (Project settings' tables). */
function Num({ label, ...p }) {
  useUnits()   // (units-2) the label in the project's units
  return <label style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}><span style={S.th}>{unitLabel(label)}</span><NumIn aria={label} {...p} /></label>
}
/** THEME.md's compact field: the label above, the value in mono, the unit inside on the right. `label` null: a field
 *  in a "a × b" row whose label sits over the row. */
function Field({ label, aria, unit, value, onChange, step = 1, placeholder, width }) {
  // (units-2) a length (unit ft or in): every form typed is read; its value and its unit shown in the project's units
  const lenUnit = unit === 'ft' || unit === 'in' ? lengthUnitOf(aria || label) || unit : null
  const lp = useLengthField(value, onChange, { unit: lenUnit || 'ft' }), u = useUnits()
  const unitShown = !lenUnit ? unit : u.metric ? 'mm' : lenUnit === 'ft' ? '' : unit   // (dimensions H) feet carry their own ′ ″
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, flex: width ? `0 0 ${width}px` : 1 }}>
      {label && <span style={T5.label}>{label}</span>}
      <span className="t5-field" style={T5.box}>
        {lenUnit
          ? <input className="no-spin" aria-label={aria || label} placeholder={placeholder} style={T5.input} {...lp} />
          : <input className="no-spin" aria-label={aria || label} type="number" min={0} step={step} value={value ?? ''} placeholder={placeholder} style={T5.input} onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))} />}
        {unitShown && <span style={T5.unit}>{unitShown}</span>}
      </span>
    </label>
  )
}
/** "a × b (× c)" on one row under one label. */
function Times({ label, children }) {
  const kids = Array.isArray(children) ? children : [children]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span style={T5.label}>{label}</span>
      <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
        {kids.map((k, i) => [i > 0 && <span key={'x' + i} style={T5.times}>×</span>, <div key={i} style={{ flex: 1, minWidth: 0 }}>{k}</div>])}
      </div>
    </div>
  )
}
/** THEME.md's input-panel section header: the number, the title, a muted note. */
function Head({ n, title, note }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: T_FS.label, fontWeight: T_FW.label, letterSpacing: '.14em', color: "var(--elev-dim)" }}>{n}</span>
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: T_FW.title, fontSize: T_FS.title, color: 'var(--text)' }}>{title}</span>
      {note && <span style={{ fontSize: T_FS.value, fontWeight: T_FW.value, color: 'var(--text3)' }}>{note}</span>}
    </div>
  )
}
function Seg({ value, options, onChange, aria }) {
  return (
    <div role="group" aria-label={aria} style={{ display: 'flex', height: 32, borderRadius: 2, border: `${LINE_W.line}px solid var(--border)`, background: 'var(--surface2)', overflow: 'hidden' }}>
      {options.map(([k, label]) => <button key={String(k)} type="button" aria-pressed={value === k} onClick={() => onChange(k)} style={{ flex: 1, padding: '0 10px', fontSize: T_FS.value, fontWeight: value === k ? 500 : 400, border: 'none', cursor: 'pointer', fontFamily: 'var(--font-ui)', background: value === k ? "var(--accent-solid)" : 'transparent', color: value === k ? "var(--accent-fg)" : 'var(--text2)' }}>{label}</button>)}
    </div>
  )
}
function ForkliftSelect({ value, onChange, mheOptions, compact = false }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: compact ? 6 : 3, minWidth: 0 }}><span style={compact ? T5.label : S.th}>Forklift</span>
      <select aria-label="Forklift" value={value || 'reach'} onChange={e => onChange(e.target.value)} style={compact ? { ...T5.box, padding: '0 6px', fontFamily: 'var(--font-ui)', fontSize: T_FS.title, fontWeight: T_FW.title, color: 'var(--text)' } : S.in}>
        {Object.entries(mheOptions).map(([k, m]) => <option key={k} value={k}>{m.label || k}</option>)}
      </select>
    </label>
  )
}
/** Advanced (folded): the fixed defaults — load clearance, sprinkler clearance, hole pitch, flue, upright step, the
 *  beam face new elevations start with; units; (the start screen) columns along the wall. */
/* (units) The project's units: Imperial (ft-in) or Metric, and the precision lengths are shown to (utils/units.js). Every
   length typed anywhere is read in any form (12'6, 3.8 m, 3800 mm …); a bare number is the project unit. */
function UnitsSettings({ rules = {}, onChange }) {
  const u = unitsOfRules(rules)
  const precIn = [[1 / 16, '1/16 in'], [1 / 8, '1/8 in'], [1 / 2, '1/2 in'], [1, '1 in']], precMm = [[1, '1 mm'], [10, '10 mm'], [100, '100 mm']]
  return (
    <div style={S.sec} role="group" aria-label="Units">
      <span style={S.h}>Units</span>
      <div style={{ ...S.grid, marginTop: 10 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}><span style={S.th}>Units</span>
          <select aria-label="Units" value={u.metric ? 'metric' : 'imperial'} onChange={e => onChange({ ...rules, unitSystem: e.target.value, units: e.target.value === 'metric' ? 'mm' : 'ft · in' })} style={S.in}>
            <option value="imperial">Imperial (ft-in)</option><option value="metric">Metric (mm, m)</option>
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}><span style={S.th}>Precision</span>
          <select aria-label="Precision" value={String(u.metric ? u.precisionMm : u.precisionIn)} style={S.in}
            onChange={e => onChange({ ...rules, ...(u.metric ? { precisionMm: Number(e.target.value) } : { precisionIn: Number(e.target.value) }) })}>
            {(u.metric ? precMm : precIn).map(([v, l]) => <option key={l} value={String(v)}>{l}</option>)}
          </select>
        </label>
      </div>
    </div>
  )
}

function Advanced({ value, onChange, units, onUnits, extra = null, style = null }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={style || S.sec} role="group" aria-label="Advanced">
      <button type="button" aria-expanded={open} onClick={() => setOpen(a => !a)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: 0, background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
        <Icon name="Chevron" size={12} color="currentColor" style={{ color: 'var(--text3)', transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform 0.2s' }} /><span style={S.h}>Advanced</span>
        {!open && <span style={{ ...S.note, marginLeft: 6 }}>load clearance {value.clearanceIn ?? 6}" · sprinkler clearance {value.sprinklerClearanceIn ?? 18}" · upright step {(value.uprightStepIn ?? 12) / 12}' · flue {value.flueIn ?? 6}" · beam face {value.beamFaceIn ?? ADVANCED_DEFAULTS.beamFaceIn}"</span>}
      </button>
      {open && (
        <div style={{ ...S.grid, marginTop: 10 }}>
          {[['clearanceIn', 'Load clearance (in)'], ['sprinklerClearanceIn', 'Sprinkler clearance (in)'], ['flueIn', 'Flue (in)'], ['beamFaceIn', 'Beam face, new elevations (in)']].map(([k, label]) => (
            <Num key={k} label={label} value={value?.[k] ?? ADVANCED_DEFAULTS[k]} onChange={v => onChange({ ...value, [k]: v ?? ADVANCED_DEFAULTS[k] })} />
          ))}
          <Num label="Upright step (ft)" step={0.5} value={(value?.uprightStepIn ?? 12) / 12} onChange={v => onChange({ ...value, uprightStepIn: v > 0 ? v * 12 : 12 })} />
          {extra}
        </div>
      )}
    </div>
  )
}

export function ProjectSetup() {
  const { open, reason } = useProjectSetup()
  useUnits()   // (units-2) its length fields and their headers in the project's units
  // for as long as the CAD is on screen: a new project opens the start screen, at once — on entering (Hub → Draw) and
  // on a later File → New, once per new project
  useEffect(() => installStartScreen(store), [])
  const [host, setHost] = useState(null)
  useEffect(() => { setHost(document.querySelector('[data-theme]')) }, [open])
  if (!open || !host) return null
  return createPortal(reason === 'new' ? <StartCard /> : <SettingsCard />, host)
}

/* ── a new project: the start screen — one screen ────────────────────────────────────────────────────────────────── */
function StartCard() {
  const { rules } = useRules(), mheOptions = useMheOptions()
  const [b, setB] = useState({ ...BUILDING_DEFAULTS, clearFt: '', sprFt: '' })
  const [pal, setPal] = useState({ faceIn: PALLET_DEFAULT.faceIn, depthIn: PALLET_DEFAULT.depthIn, heightIn: PALLET_DEFAULT.heightIn, weightLb: PALLET_DEFAULT.weightLb })
  const [mhe, setMhe] = useState('reach')
  const [wallClearIn, setWall] = useState(RULES_DEFAULTS.wallClearIn)
  const [adv, setAdv] = useState({ ...ADVANCED_DEFAULTS })
  const [units, setUnits] = useState(() => useCanvasStore.getState().unit || RULES_DEFAULTS.units)
  const [busy, setBusy] = useState(null)               // { progress } while generating
  const [failed, setFailed] = useState(false)
  const setBf = (patch) => setB(v => ({ ...v, ...patch }))
  const setP = (patch) => setPal(v => ({ ...v, ...patch }))

  const project = () => {
    const pr = newProject({ mhe, wallClearIn: wallClearIn ?? 0, units, pallet: { ...pal, name: palletName(pal) } })
    const c = { id: newId('ceil'), name: 'Main', clearHeightIn: inOf(b.clearFt), sprinklerIn: inOf(b.sprFt) }
    const { clearFt, sprFt, ...building } = b   // eslint-disable-line no-unused-vars
    return { ...pr, ceilings: [c], defaultCeilingId: c.id, advanced: { ...adv }, building, checkRules: newJobRules() }   // (rules) a new project: the default set (Draw freely)
  }
  const write = (pr) => store.getState().commitElevations(withProject(store.getState().elevations, pr))
  const drawMyself = () => { if (busy) return; write(project()); closeSetup() }
  const generate = async () => {
    if (busy) return
    const pr = project()
    write(pr)
    // the row direction and max run are Fill's next settings too (utils/fillTool.js), as Generate's are
    const set = useRackingSettings.getState().setSetting
    if (b.orientation !== 'auto') set('orientation', b.orientation)
    set('maxRunFt', Number(b.maxRunFt) || 150)
    setBusy({ progress: 0 }); setFailed(false)
    try {
      const out = await generateAndPlaceBatched(generateBrief(pr, mheOptions, b), { onProgress: (p) => setBusy({ progress: p }), rules })
      if (out?.failed) { setFailed(true); return }
      if (out?.cancelled || !out) return            // (gen-lock) cancelled: the start screen stays, the layout as before
      closeSetup()
    } finally { setBusy(null) }
  }
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && !busy) drawMyself() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) })
  const aisle = mheOptions[mhe]?.aisleFt
  const group = { display: 'flex', flexDirection: 'column', gap: 12 }
  const row = (cols) => ({ display: 'grid', gridTemplateColumns: cols, gap: 12, alignItems: 'end' })

  return (
    <div style={S.back}>
      <div role="dialog" aria-label="New project" style={{ ...S.card, width: 'min(640px, 100%)', boxShadow: SHADOW.float }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '20px 24px 4px' }}>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: T_FW.title, fontSize: T_FS.title, color: 'var(--text)' }}>New project</span>
          <span style={{ fontSize: T_FS.value, fontWeight: T_FW.value, color: 'var(--text3)' }}>Common values are filled in.</span>
          <button type="button" aria-label="Close" onClick={drawMyself} disabled={!!busy} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', display: 'flex' }}><Icon name="Close" size={16} color="currentColor" /></button>
        </div>
        <div style={{ overflowY: 'auto', padding: '16px 24px 8px', display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div role="group" aria-label="Building" style={group}>
            <Head n="01" title="Building" note="the box you are filling" />
            <div style={row('2fr 1fr 1fr')}>
              <Times label="Length × width">
                <Field aria="Length (ft)" unit="ft" value={b.lengthFt} onChange={v => setBf({ lengthFt: v })} />
                <Field aria="Width (ft)" unit="ft" value={b.widthFt} onChange={v => setBf({ widthFt: v })} />
              </Times>
              <Field label="Clear height" aria="Clear height (ft)" unit="ft" step={0.5} value={b.clearFt} placeholder={`${ASSUMED_FT}`} onChange={v => setBf({ clearFt: v ?? '' })} />
              <Field label="Sprinkler height" aria="Sprinkler height (ft)" unit="ft" step={0.5} value={b.sprFt} placeholder="—" onChange={v => setBf({ sprFt: v ?? '' })} />
            </div>
          </div>
          <div role="group" aria-label="Pallet" style={group}>
            <Head n="02" title="Pallet" note={palletName(pal)} />
            <div style={row('3fr 1fr')}>
              <Times label="Depth × width × height">
                <Field aria="Pallet depth (in)" unit="in" value={pal.depthIn} onChange={v => setP({ depthIn: v })} />
                <Field aria="Pallet face (in)" unit="in" value={pal.faceIn} onChange={v => setP({ faceIn: v })} />
                <Field aria="Pallet height (in)" unit="in" value={pal.heightIn} onChange={v => setP({ heightIn: v })} />
              </Times>
              <Field label="Weight" aria="Pallet weight (lb)" unit="lb" step={50} value={pal.weightLb} onChange={v => setP({ weightLb: v })} />
            </div>
          </div>
          <div role="group" aria-label="Layout" style={group}>
            <Head n="03" title="Layout" note={aisle != null ? `aisle ${aisle} ft — follows the forklift` : null} />
            <div style={row('1fr 1fr')}>
              <ForkliftSelect value={mhe} onChange={setMhe} mheOptions={mheOptions} compact />
              <Times label="Column grid">
                <Field aria="Column grid X (ft)" unit="ft" value={b.gridXFt} onChange={v => setBf({ gridXFt: v })} />
                <Field aria="Column grid Y (ft)" unit="ft" value={b.gridYFt} onChange={v => setBf({ gridYFt: v })} />
              </Times>
            </div>
            <div style={row('2fr 1fr 1fr')}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}><span style={T5.label}>Row direction</span>
                <Seg aria="Row direction" value={b.orientation} onChange={v => setBf({ orientation: v })} options={[['auto', 'Auto'], ['horizontal', 'Horizontal'], ['vertical', 'Vertical']]} /></label>
              <Field label="Max run" aria="Max rack run (ft)" unit="ft" value={b.maxRunFt} onChange={v => setBf({ maxRunFt: v })} />
              <Field label="Wall clearance" aria="Wall clearance (in)" unit="in" value={wallClearIn} onChange={v => setWall(v ?? 0)} />
            </div>
          </div>
          <Advanced value={adv} onChange={setAdv} units={units} onUnits={setUnits} style={{ display: 'flex', flexDirection: 'column', paddingTop: 12, borderTop: `${LINE_W.line}px solid var(--border)` }}
            extra={<label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}><span style={S.th}>Columns along wall</span>
              <Seg aria="Columns along wall" value={b.columnsAlongWall} onChange={v => setBf({ columnsAlongWall: v })} options={[[true, 'Yes'], [false, 'No']]} /></label>} />
          {failed && <span role="alert" style={{ ...S.note, color: 'var(--red)' }}>Nothing fits — change the building or the pallet.</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 24px 20px' }}>
          <button type="button" onClick={drawMyself} disabled={!!busy} style={{ ...S.btn, height: 40, padding: '0 16px', fontSize: T_FS.title, fontWeight: T_FW.title }}><Icon name="Edit" size={14} color="currentColor" cut="var(--surface)" /> Draw it myself</button>
          <button type="button" disabled={!!busy} onClick={generate} style={{ ...S.btn, ...S.solid, height: 40, padding: '0 18px', fontSize: T_FS.title, fontWeight: T_FW.title, marginLeft: 'auto', cursor: busy ? 'progress' : 'pointer' }}>
            {busy ? <><Loader2 size={14} className="animate-spin" /> Generating… {Math.round(busy.progress * 100)}%</> : <><Icon name="Generate" size={14} color="currentColor" /> Generate layout</>}
          </button>
        </div>
      </div>
    </div>
  )
}

/* The forklift list (aisle-equip): every truck's two widths — Aisle to pick (turn and put away) and Space to move (drive
   straight) — typed for this project (`equipment.trucks`, over the Rules); a section's Equipment, the checks and the
   fill use them. An emptied field goes back to the Rules' value. */
function ForkliftList({ base, trucks, onChange }) {
  const set = (k, f, v) => {
    const t = { ...(trucks || {}) }, row = { ...(t[k] || {}) }
    if (v == null || !(v > 0) || v === base[k]?.[f]) delete row[f]; else row[f] = v
    if (Object.keys(row).length) t[k] = row; else delete t[k]
    onChange(Object.keys(t).length ? t : undefined)
  }
  return (
    <table aria-label="Forklift list" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '4px 4px' }}>
      <thead><tr><th style={S.th}>Forklift</th><th style={{ ...S.th, width: 120 }} title="Turn and put away">{unitLabel('Aisle to pick (ft)')}</th><th style={{ ...S.th, width: 120 }} title="Drive straight">{unitLabel('Space to move (ft)')}</th></tr></thead>
      <tbody>
        {Object.values(base).map(m => (
          <tr key={m.key} data-forklift={m.key}>
            <td style={{ fontSize: T_FS.value, fontWeight: T_FW.value }}>{m.label}</td>
            <td><NumIn aria={`${m.label} aisle to pick (ft)`} step={0.5} value={trucks?.[m.key]?.aisleFt ?? m.aisleFt} onChange={v => set(m.key, 'aisleFt', v)} /></td>
            <td><NumIn aria={`${m.label} space to move (ft)`} step={0.5} value={trucks?.[m.key]?.travelFt ?? m.travelFt} onChange={v => set(m.key, 'travelFt', v)} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/* The BOM section of Project settings: the deck table (a beam length and the deck widths across it — rows added,
   edited, removed), anchors per foot, the row spacers' height (1 per frame pair up to it, 2 above), the guards (off unless set: the dealer's choice). */
const widthsText = (w) => (w || []).join(' + ')
const widthsOf = (t) => String(t).split(/[+,\s]+/).map(Number).filter(v => Number.isFinite(v) && v > 0)
function DeckWidths({ value, onChange, aria }) {
  const [text, setText] = useState(widthsText(value))
  useEffect(() => setText(widthsText(value)), [value])
  return <input aria-label={aria} value={text} placeholder="46 + 46" style={S.in} onChange={e => setText(e.target.value)} onBlur={() => onChange(widthsOf(text))} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}
function BomSettings({ value: b, onChange }) {
  const set = (patch) => onChange({ ...b, ...patch })
  const setDeck = (i, patch) => set({ decks: b.decks.map((d, k) => (k === i ? { ...d, ...patch } : d)) })
  const check = (key, label) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: T_FS.value, fontWeight: T_FW.value }}>
      <input type="checkbox" aria-label={label} checked={!!b[key]} onChange={e => set({ [key]: e.target.checked })} />{label}
    </label>
  )
  return (
    <div style={S.sec} role="group" aria-label="Bill of materials">
      <span style={S.h}>Bill of materials</span>
      <span style={S.note}>Wire decks per beam length — a beam length with no row gets no decks, and the BOM asks for one.</span>
      <table aria-label="Deck table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '4px 4px' }}>
        <thead><tr><th style={{ ...S.th, width: 140 }}>{unitLabel('Beam length (in)')}</th><th style={S.th}>{unitLabel('Deck widths (in)')}</th><th style={{ width: 30 }} /></tr></thead>
        <tbody>
          {b.decks.map((d, i) => (
            <tr key={i} data-deck-row={i}>
              <td><NumIn aria="Deck beam length (in)" value={d.beamIn} onChange={v => setDeck(i, { beamIn: v })} /></td>
              <td><DeckWidths aria="Deck widths (in)" value={d.widthsIn} onChange={w => setDeck(i, { widthsIn: w })} /></td>
              <td><button type="button" aria-label={`Remove deck row ${d.beamIn ?? ''}`} title="Remove" onClick={() => set({ decks: b.decks.filter((_, k) => k !== i) })} style={{ ...S.btn, padding: '4px 6px' }}><Icon name="Delete" size={12} color="currentColor" cut="var(--surface)" /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" aria-label="Add deck row" onClick={() => set({ decks: [...b.decks, { beamIn: null, widthsIn: [] }] })} style={{ ...S.btn, alignSelf: 'flex-start' }}><Plus size={13} /> Add</button>
      <div style={S.grid}>
        <Num label="Anchors per foot" value={b.anchorsPerFoot} onChange={v => set({ anchorsPerFoot: v ?? 0 })} />
        <Num label="Row spacers: 1 per frame pair up to (ft)" value={b.spacerBreakFt} onChange={v => set({ spacerBreakFt: v ?? 0 })} />
      </div>
      <span style={S.note}>Row spacers (back-to-back only) tie the two uprights of each frame pair: 1 up to that frame height, 2 above.</span>
      <div style={{ display: 'flex', gap: 18 }}>
        {check('uprightGuards', 'Upright guards')}
        {check('endGuards', 'End-of-aisle guards')}
      </div>
      <span style={S.note}>Guards go on row ends that face an aisle; off unless you turn them on.</span>
    </div>
  )
}

/* ── an existing project: Project settings ───────────────────────────────────────────────────────────────────────── */
function SettingsCard() {
  const T = useCanvasStore(s => s.elevations)
  const mheOptions = useMheOptions()
  const start = useMemo(() => {
    const pr = projectOf(T)
    if (pr) return JSON.parse(JSON.stringify(pr))
    const r = useRackingSettings.getState()
    return newProject({ mhe: r.mhe, wallClearIn: r.wallClearIn, units: useCanvasStore.getState().unit })
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const [pr, setPr] = useState(start)
  const [ask, setAsk] = useState(null)              // the Regenerate / Keep question: { project }
  const set = (patch) => setPr(p => ({ ...p, ...patch }))
  const setRow = (key, id, patch) => setPr(p => ({ ...p, [key]: p[key].map(x => (x.id === id ? { ...x, ...patch } : x)) }))
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && !ask) closeSetup() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [ask])

  /* a sprinkler height above its ceiling (STUDIO.md §7): a field error — it cannot be saved */
  const hasError = pr.ceilings.some(sprinklerError)
  const write = (project) => {
    const st = store.getState(), old = projectOf(st.elevations)
    const r = syncTypesToPallets(st.objects, st.elevations, old, project)
    // the elevations' names follow their pallet and ceiling (renamed ones keep theirs)
    st.commitElevations(refreshNames(withProject(r.table, project)), r.objects)
  }
  const save = () => {
    if (hasError) return                        // a field error is never saved
    const st = store.getState(), old = projectOf(st.elevations)
    const fp = regenBuilding(st.objects, st.selectedIds), gen = fp ? regenSummary(st.objects, fp).racks.length : 0
    if (old && gen && layoutAffecting(old, pr)) { setAsk({ project: pr }); return }
    write(pr); closeSetup()
    if (JSON.stringify(old?.checkRules ?? null) !== JSON.stringify(pr.checkRules ?? null) && useLayoutCheck.getState().open) runLayoutCheck(store)   // (rules) Check at once on the new rules
  }
  const regenerate = () => {
    const project = ask.project
    const pal = project.pallets.find(p => p.id === project.defaultPalletId) || project.pallets[0], r = useRackingSettings.getState()
    // the settings written inside the regenerate's own undo step (one Ctrl+Z: the racks and the settings together)
    // (gen-lock) under the lock (utils/busyJob.js); Cancel leaves the layout and the settings as they were
    regenerateRackingLocked({ orientation: 'auto', mhe: project.equipment.mhe, aisleFt: mheOptions[project.equipment.mhe]?.aisleFt ?? r.aisleFt, wallClearIn: project.rules.wallClearIn, maxRunFt: r.maxRunFt, palletWIn: pal?.faceIn, palletDIn: pal?.depthIn, levels: 4 }, { beamIn: r.beamIn ?? 96, before: () => write(project) })
    setAsk(null); closeSetup()
  }
  const rulesMhe = useRules().mheOptions                  // the Rules' widths, under this project's own
  const aisle = pr.equipment?.trucks?.[pr.equipment?.mhe]?.aisleFt ?? rulesMhe[pr.equipment?.mhe]?.aisleFt
  const travel = pr.equipment?.trucks?.[pr.equipment?.mhe]?.travelFt ?? rulesMhe[pr.equipment?.mhe]?.travelFt ?? 8
  const [tab, setTab] = useState(() => (useProjectSetup.getState().tab === 'rules' ? 'rules' : 'project'))   // (rules A) Project | Rules
  const tabBtn = (id, label) => <button type="button" role="tab" aria-selected={tab === id} data-settings-tab={id} onClick={() => setTab(id)} style={{ ...S.btn, ...(tab === id ? S.solid : null) }}>{label}</button>
  // an entry an elevation uses (saved layout) can't be deleted; a pallet keeps at least one
  const ceilUsed = (id) => ceilingInUse(T, id), palUsed = (id) => palletInUse(T, id)
  const addCeiling = () => setPr(p => { const c = { id: newId('ceil'), name: p.ceilings.length ? `Ceiling ${p.ceilings.length + 1}` : 'Main', clearHeightIn: null, sprinklerIn: null }; return { ...p, ceilings: [...p.ceilings, c], defaultCeilingId: p.defaultCeilingId || c.id } })
  const addPallet = () => setPr(q => { const src = q.pallets.find(x => x.id === q.defaultPalletId) || q.pallets[0]; const p = { ...src, id: newId('pal') }; p.name = palletName(p) === src.name ? `${src.name} 2` : palletName(p); return { ...q, pallets: [...q.pallets, p] } })

  return (
    <div style={S.back} onMouseDown={e => { if (e.target === e.currentTarget) closeSetup() }}>
      <div role="dialog" aria-label="Project setup" style={S.card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px' }}>
          <span style={{ fontSize: T_FS.title, fontWeight: T_FW.title }}>Project settings</span>
          <span style={S.note}>Used by Generate, Fill racking, the elevations and the checks.</span>
          <button type="button" aria-label="Close" onClick={closeSetup} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', display: 'flex' }}><Icon name="Close" size={16} color="currentColor" /></button>
        </div>
        <div role="tablist" aria-label="Settings" style={{ display: 'flex', gap: 6, padding: '0 18px 10px' }}>{tabBtn('project', 'Project')}{tabBtn('rules', 'Rules')}</div>
        {tab === 'rules' ? (
          <div style={{ overflowY: 'auto' }}>
            <RulesTab checkRules={pr.checkRules} onChange={cr => set({ checkRules: cr })} truck={{ aisleFt: aisle, travelFt: travel }} pr={pr} walkwayIn={walkwayInNow()} />
          </div>
        ) : (
        <div style={{ overflowY: 'auto' }}>
          {/* the building: ceiling heights */}
          <div style={S.sec} role="group" aria-label="Ceiling heights">
            <span style={S.h}>Building · ceiling heights</span>
            <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '4px 4px' }}>
              <thead><tr><th style={{ ...S.th, width: 56 }}>Default</th><th style={S.th}>Name</th><th style={S.th}>{unitLabel('Clear height (ft)')}</th><th style={S.th}>{unitLabel('Sprinkler height (ft)')}</th><th style={{ width: 30 }} /></tr></thead>
              <tbody>
                {pr.ceilings.map(c => {
                  const used = ceilUsed(c.id)
                  return (
                    <tr key={c.id} data-ceiling={c.id}>
                      <td style={{ textAlign: 'center' }}><input type="radio" name="defaultCeiling" aria-label={`Default ceiling ${c.name}`} checked={pr.defaultCeilingId === c.id} onChange={() => set({ defaultCeilingId: c.id })} /></td>
                      <td><input aria-label="Ceiling name" value={c.name} style={S.in} onChange={e => setRow('ceilings', c.id, { name: e.target.value })} /></td>
                      <td><NumIn aria="Clear height (ft)" step={0.5} value={ftOf(c.clearHeightIn)} placeholder={`not set — ${ASSUMED_FT}'`} onChange={v => setRow('ceilings', c.id, { clearHeightIn: inOf(v) })} /></td>
                      <td><NumIn aria="Sprinkler height (ft)" step={0.5} value={ftOf(c.sprinklerIn)} placeholder="optional" error={sprinklerError(c)} onChange={v => setRow('ceilings', c.id, { sprinklerIn: inOf(v) })} /></td>
                      <td><button type="button" aria-label={`Remove ceiling ${c.name}`} title={used ? 'An elevation uses it' : 'Remove'} disabled={used} onClick={() => setPr(p => { const ceilings = p.ceilings.filter(x => x.id !== c.id); return { ...p, ceilings, defaultCeilingId: p.defaultCeilingId === c.id ? ceilings[0]?.id ?? null : p.defaultCeilingId } })} style={{ ...S.btn, padding: '4px 6px', opacity: used ? 0.4 : 1, cursor: used ? 'default' : 'pointer' }}><Icon name="Delete" size={12} color="currentColor" cut="var(--surface)" /></button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!pr.ceilings.some(c => c.clearHeightIn > 0) && <div style={{ ...S.note, color: "var(--elev-clr)" }}>Clear height not set — elevations assume {ASSUMED_FT}'.</div>}
            {pr.ceilings.some(sprinklerError) && <div role="alert" aria-label="Sprinkler height error" style={{ ...S.note, color: "var(--red)" }}>A sprinkler height can't be above its ceiling ({pr.ceilings.filter(sprinklerError).map(c => c.name).join(', ')}). Fix it to save.</div>}
            <button type="button" aria-label="Add ceiling height" onClick={addCeiling} style={{ ...S.btn, alignSelf: 'flex-start' }}><Plus size={13} /> Add</button>
          </div>

          {/* pallet sizes */}
          <div style={S.sec} role="group" aria-label="Pallet sizes">
            <span style={S.h}>Pallet sizes</span>
            <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '4px 4px' }}>
              <thead><tr><th style={{ ...S.th, width: 56 }}>Default</th><th style={S.th}>Name</th><th style={S.th}>{unitLabel('Depth (in)')}</th><th style={S.th}>{unitLabel('Width (in)')}</th><th style={S.th}>{unitLabel('Height (in)')}</th><th style={S.th}>Weight (lb)</th><th style={{ width: 30 }} /></tr></thead>
              <tbody>
                {pr.pallets.map(p => {
                  const blocked = palUsed(p.id) || pr.pallets.length <= 1
                  return (
                    <tr key={p.id} data-pallet={p.id}>
                      <td style={{ textAlign: 'center' }}><input type="radio" name="defaultPallet" aria-label={`Default pallet ${p.name}`} checked={pr.defaultPalletId === p.id} onChange={() => set({ defaultPalletId: p.id })} /></td>
                      <td><input aria-label="Pallet name" value={p.name} style={S.in} onChange={e => setRow('pallets', p.id, { name: e.target.value })} /></td>
                      <td><NumIn aria="Pallet depth (in)" value={p.depthIn} onChange={v => setRow('pallets', p.id, { depthIn: v })} /></td>
                      <td><NumIn aria="Pallet width (in)" value={p.faceIn} onChange={v => setRow('pallets', p.id, { faceIn: v })} /></td>
                      <td><NumIn aria="Pallet height (in)" value={p.heightIn} onChange={v => setRow('pallets', p.id, { heightIn: v })} /></td>
                      <td><NumIn aria="Pallet weight (lb)" step={50} value={p.weightLb} onChange={v => setRow('pallets', p.id, { weightLb: v })} /></td>
                      <td><button type="button" aria-label={`Remove pallet ${p.name}`} title={palUsed(p.id) ? 'An elevation uses it' : pr.pallets.length <= 1 ? 'The project needs one pallet' : 'Remove'} disabled={blocked} onClick={() => setPr(q => { const pallets = q.pallets.filter(x => x.id !== p.id); return { ...q, pallets, defaultPalletId: q.defaultPalletId === p.id ? pallets[0].id : q.defaultPalletId } })} style={{ ...S.btn, padding: '4px 6px', opacity: blocked ? 0.4 : 1, cursor: blocked ? 'default' : 'pointer' }}><Icon name="Delete" size={12} color="currentColor" cut="var(--surface)" /></button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <button type="button" aria-label="Add pallet size" onClick={addPallet} style={{ ...S.btn, alignSelf: 'flex-start' }}><Plus size={13} /> Add</button>
          </div>

          {/* uprights: the hole pitch — the step a beam snaps to when dragged on an elevation (C21) */}
          <div style={S.sec} role="group" aria-label="Uprights">
            <span style={S.h}>Uprights</span>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12 }}>
              <div style={{ width: 120 }}><Num label="Hole pitch (in)" value={pr.advanced?.holePitchIn ?? ADVANCED_DEFAULTS.holePitchIn} onChange={v => set({ advanced: { ...(pr.advanced || {}), holePitchIn: v > 0 ? v : ADVANCED_DEFAULTS.holePitchIn } })} /></div>
              <span style={{ ...S.note, paddingBottom: 6 }}>Beams snap to this step when dragged on an elevation.</span>
            </div>
          </div>

          {/* forklift, walls */}
          <div style={S.sec} role="group" aria-label="Equipment and rules">
            <span style={S.h}>Forklift and walls</span>
            <div style={S.grid}>
              <ForkliftSelect value={pr.equipment?.mhe} onChange={v => set({ equipment: { ...pr.equipment, mhe: v } })} mheOptions={mheOptions} />
              <Num label="Wall clearance (in)" value={pr.rules?.wallClearIn} onChange={v => set({ rules: { ...pr.rules, wallClearIn: v ?? 0 } })} />
            </div>
            <span style={S.note}>Aisle {aisle != null ? `${aisle} ft` : '—'} — follows the forklift.</span>
            <ForkliftList base={rulesMhe} trucks={pr.equipment?.trucks} onChange={t => set({ equipment: { ...pr.equipment, trucks: t } })} />
            <span style={S.note}>Each forklift's aisle to pick (turn and put away) and space to move (drive straight), for this project — a section's Equipment, the checks and Fill racking use them.</span>
          </div>

          {/* the bill of materials (utils/bom.js): the deck table, anchors, row spacers, guards */}
          <BomSettings value={bomSettings(pr)} onChange={b => set({ bom: b })} />

          <UnitsSettings rules={pr.rules || {}} onChange={r => set({ rules: r })} />
          <Advanced value={pr.advanced || {}} onChange={v => set({ advanced: v })} units={pr.rules?.units} onUnits={u => set({ rules: { ...pr.rules, units: u } })} />
        </div>
        )}

        {/* the question when racks would move */}
        {ask && (
          <div role="alertdialog" aria-label="Regenerate or keep layout" style={{ ...S.sec, background: 'var(--surface2)' }}>
            <span style={{ fontSize: T_FS.title, fontWeight: T_FW.title }}>This changes how racks are laid out.</span>
            <span style={S.note}>The default pallet's face or depth, the forklift or the wall clearance changed. Regenerate the racking with it (the building, zones, hand-placed racks and elevations kept), or keep the layout as it is.</span>
            <div style={{ display: 'flex', gap: 8 }}>
              {(() => { const b = generateBlocked(store.getState().objects, regenBuilding(store.getState().objects, store.getState().selectedIds)); return <button type="button" onClick={regenerate} disabled={!!b} title={b || undefined} style={{ ...S.btn, ...S.solid, ...(b ? { opacity: STATE.disabledOpacity, cursor: 'default' } : null) }}>Regenerate racking</button> })()}
              <button type="button" onClick={() => { write(ask.project); setAsk(null); closeSetup() }} style={S.btn}>Keep layout</button>
              <button type="button" onClick={() => setAsk(null)} style={{ ...S.btn, color: 'var(--text3)' }}>Back</button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderTop: `${LINE_W.line}px solid var(--border)` }}>
          <button type="button" onClick={closeSetup} style={S.btn}>Cancel</button>
          <button type="button" disabled={!!ask || hasError} title={hasError ? 'A sprinkler height is above its ceiling' : undefined} onClick={save} style={{ ...S.btn, ...S.solid, marginLeft: 'auto', opacity: ask || hasError ? 0.5 : 1, cursor: hasError ? 'default' : 'pointer' }}>Save</button>
        </div>
      </div>
    </div>
  )
}
