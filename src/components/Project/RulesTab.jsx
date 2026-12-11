// RulesTab.jsx — (rules) Project settings' Rules tab (rules/checkRules.js): the set at the top (Draw freely, Standard, My rules
// — Duplicate, Save to set, Rename, Delete, Default for new projects), then one row per rule (its name and a one-line
// description; its value in the project's units, any form read; Error | Warning | Off; an overridden row a small changed mark
// and a reset ×), the automatic adjustments, the dealer's own rules, and + Add rule. Every change here is the job's (this
// project only — saved with the file, one undo with Save); a My rules set is changed by Save to set. Draw freely and Standard
// are read-only: Duplicate to make one of your own. In the Project settings card's own style (no mockup).
// Rule 9: Tab order as read; Enter moves to the next field (on the Add row's last: adds it); the lists are native, attached to
// their field; the I-beam is studio.css's; a bad value says so under its field and is not taken.
import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { Icon } from '../../studio/Icon'
import { useCanvasStore } from '../../store/useCanvasStore'
import { useUnits, parseLength, editLength } from '../../utils/units'
import { RULES, LEVELS, LEVEL_WORD, BUILT_IN_SETS, useRuleSets, effectiveRules, isBuiltIn, saveSet, deleteSet, setDefaultSet, defaultSetId, uniqueSetName, setFromEffective, cleanCustom, newRuleId, DRAW_FREELY_ID, STANDARD_ID } from '../../rules/checkRules'
import { CUSTOM_TYPES, customName, customUsed } from '../../rules/customRules'
import { LINE_W } from '../../theme/style.js'
import { T_FS, T_FW, T_HEADING } from '../../studio/type.js'

const S = {
  sec: { padding: '14px 18px', borderTop: `${LINE_W.line}px solid var(--border)`, display: 'flex', flexDirection: 'column', gap: 8 },
  h: { fontFamily: 'var(--font-display)', ...T_HEADING },
  th: { fontSize: T_FS.label, fontFamily: 'var(--font-mono)', color: 'var(--text3)', textAlign: 'left', fontWeight: T_FW.label, padding: '0 4px 2px' },
  in: { width: '100%', minWidth: 0, borderRadius: 2, padding: '5px 7px', background: 'var(--surface2)', border: `${LINE_W.line}px solid var(--border)`, fontSize: T_FS.value, fontWeight: T_FW.value, color: 'var(--text)', fontFamily: 'var(--font-mono)', outline: 'none' },
  btn: { display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 2, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer', border: `${LINE_W.line}px solid var(--border)`, background: 'var(--surface)', color: 'var(--text)' },
  note: { fontSize: T_FS.label, fontWeight: T_FW.label, color: 'var(--text3)', lineHeight: 1.45 },
  err: { fontSize: T_FS.label, fontWeight: T_FW.label, color: "var(--red)", lineHeight: 1.35 },
}
const errIn = { ...S.in, boxShadow: "inset 0 0 0 var(--sx-field-error-line) var(--sx-error)" }
const LEVEL_COLOR = { error: "var(--red)", warning: "var(--amber)", off: 'var(--text3)' }

/** Enter moves to the next field of the tab (Rule 9); `last`: Enter there runs it instead. */
function enterMovesOn(e) {
  if (e.key !== 'Enter' || e.defaultPrevented) return
  const t = e.target
  if (!(t instanceof HTMLElement) || !/^(INPUT|SELECT)$/.test(t.tagName)) return
  if (t.dataset.enter === 'run') return
  e.preventDefault()
  const all = [...e.currentTarget.querySelectorAll('input, select, button')].filter(x => !x.disabled && x.offsetParent !== null && x.tabIndex !== -1)
  const i = all.indexOf(t)
  const next = all.slice(i + 1).find(x => x.tagName !== 'BUTTON' || x.dataset.enterStop === '1')
  if (next) next.focus()
  else t.blur()
}

/** A rule's length (inches), shown and read in the project's format — PP: feet and inches in Imperial (8′-0″), metres in
 *  Metric, every rule alike (`unit` no longer changes it); any form read (utils/units.js parseLength); empty → null. */
function LengthIn({ valueIn, onChange, aria, placeholder, allowEmpty = true }) {
  const u = useUnits()
  const show = (v) => (v == null ? '' : editLength(v / 12, u))
  const [text, setText] = useState(null)
  const [err, setErr] = useState(null)
  const shown = text ?? show(valueIn)
  const read = (t) => {
    if (String(t).trim() === '') return allowEmpty ? { v: null } : { e: 'Type a length' }
    const v = parseLength(t, u)
    if (v == null || !Number.isFinite(v)) return { e: 'Not a length' }
    if (v < 0) return { e: 'Must be 0 or more' }
    return { v: Math.round(v * 12 * 1e6) / 1e6 }
  }
  const commit = () => {
    if (text == null) return
    if (text === show(valueIn)) { setText(null); setErr(null); return }   // Enter on the value unchanged changes nothing
    const r = read(text)
    if (r.e) { setErr(r.e); return }
    setErr(null); setText(null)
    if (r.v !== valueIn) onChange(r.v)
  }
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <input aria-label={aria} aria-invalid={err ? 'true' : undefined} value={shown} placeholder={placeholder} style={err ? errIn : S.in}
        onChange={e => { setText(e.target.value); const r = read(e.target.value); setErr(r.e && String(e.target.value).trim() ? r.e : null) }}
        onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') commit() }} />
      {err && <span role="alert" data-rule-error style={S.err}>{err}</span>}
    </span>
  )
}

function LevelSeg({ value, onChange, aria }) {
  return (
    <div role="group" aria-label={aria} style={{ display: 'flex', height: 28, borderRadius: 2, border: `${LINE_W.line}px solid var(--border)`, background: 'var(--surface2)', overflow: 'hidden' }}>
      {LEVELS.map(k => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} style={{ flex: 1, padding: '0 8px', fontSize: T_FS.value, fontWeight: value === k ? 500 : 400, border: 'none', cursor: 'pointer', fontFamily: 'var(--font-ui)',
        background: value === k ? (k === 'off' ? "var(--accent-solid)" : LEVEL_COLOR[k]) : 'transparent', color: value === k ? "var(--accent-fg)" : 'var(--text2)' }}>{LEVEL_WORD[k]}</button>)}
    </div>
  )
}
function Changed({ on, onReset, label }) {
  if (!on) return <span style={{ width: 34 }} />
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
      <span data-rule-changed title="Changed for this project" style={{ width: 6, height: 6, borderRadius: 3, background: 'var(--accent)' }} />
      <button type="button" aria-label={`Reset ${label}`} title="Back to the set's value" onClick={onReset} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text3)', display: 'flex', padding: 2 }}><Icon name="Close" size={11} color="currentColor" /></button>
    </span>
  )
}

/** The rules of project `pr` (its draft, in Project settings) → the tab. `onChange(checkRules)`. `truck`: the project's
 *  forklift's widths { aisleFt, travelFt } (for the "from the forklift" values). */
export function RulesTab({ checkRules, onChange, truck, pr = null, walkwayIn = 44 }) {
  useUnits()
  const sets = useRuleSets()
  const objects = useCanvasStore(s => s.objects), gs = useCanvasStore(s => s.gridSize) || 40
  const j = checkRules || { setId: STANDARD_ID, overrides: {}, custom: [] }
  const eff = useMemo(() => effectiveRules(j, sets), [j, sets])
  const ov = j.overrides || {}
  const [naming, setNaming] = useState(null)   // { mode: 'dup' | 'rename', text }
  const set = (patch) => onChange({ ...j, ...patch })
  const setOv = (key, patch, base) => {
    const o = { ...(ov[key] || {}), ...patch }
    if ('value' in o && o.value === base.value) delete o.value
    if (o.level && o.level === base.level) delete o.level
    const next = { ...ov }
    if (Object.keys(o).length) next[key] = o; else delete next[key]
    set({ overrides: next })
  }
  const reset = (key) => { const next = { ...ov }; delete next[key]; set({ overrides: next }) }
  const mine = sets.mine, active = eff.setId, defId = defaultSetId(sets)
  const inch = (v) => (Number.isFinite(v) ? editLength(v / 12) : '—')
  const fromTruck = (r) => (r.truck && truck?.[r.truck] != null ? `forklift · ${editLength(truck[r.truck])}` : r.from === 'door' ? "each door's own" : r.from === 'elevation' ? "each elevation's own" : r.from === 'fill' ? "each Fill's own"
    : r.from === 'wall' ? `project · ${inch(pr?.rules?.wallClearIn ?? 3)}` : r.from === 'flue' ? `project · ${inch(pr?.advanced?.flueIn ?? 6)}` : r.from === 'sprinkler' ? `project · ${inch(pr?.advanced?.sprinklerClearanceIn ?? 18)}`
    : r.from === 'walkway' ? inch(walkwayIn) : r.key === 'columnClear' ? 'not measured' : '')

  const duplicate = (name) => {
    const id = saveSet(setFromEffective(eff, name))
    if (id) set({ setId: id, overrides: {}, custom: [] })
    setNaming(null)
  }
  const saveToSet = () => {
    if (eff.readOnly) return
    const s = setFromEffective(eff, eff.setName)
    saveSet({ ...s, id: active, name: eff.setName })
    set({ overrides: {}, custom: [] })
  }
  const rename = (name) => { const s = mine.find(x => x.id === active); if (s && name.trim()) saveSet({ ...s, name: name.trim() }); setNaming(null) }
  const remove = () => { deleteSet(active); set({ setId: STANDARD_ID, overrides: {}, custom: [] }) }
  const builtIns = RULES.filter(r => !r.other), others = RULES.filter(r => r.other)

  const row = (r) => {
    const e = eff.rules[r.key]
    return (
      <tr key={r.key} data-rule={r.key}>
        <td style={{ verticalAlign: 'top', padding: '4px 4px' }}>
          <div style={{ fontSize: T_FS.value, fontWeight: T_FW.value }}>{r.name}</div>
          <div style={S.note}>{r.desc}</div>
        </td>
        <td style={{ verticalAlign: 'top', width: 150 }}>
          {r.unit ? <LengthIn key={r.key + ':' + String(e.value)} aria={`${r.name} value`} valueIn={e.value} placeholder={fromTruck(r)}
            onChange={v => setOv(r.key, { value: v }, e.base)} /> : <span style={{ ...S.note, display: 'block', padding: '5px 0' }}>—</span>}
        </td>
        <td style={{ verticalAlign: 'top', width: 196 }}><LevelSeg aria={`${r.name} level`} value={e.level} onChange={lv => setOv(r.key, { level: lv }, e.base)} /></td>
        <td style={{ verticalAlign: 'top', width: 36, paddingTop: 6 }}><Changed on={e.changed} label={r.name} onReset={() => reset(r.key)} /></td>
      </tr>
    )
  }
  const table = (list, label) => (
    <table aria-label={label} style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '4px 6px' }}>
      <thead><tr><th style={S.th}>Rule</th><th style={S.th}>Value</th><th style={S.th}>Setting</th><th /></tr></thead>
      <tbody>{list.map(row)}</tbody>
    </table>
  )

  /* the dealer's own rules */
  const customRow = (c) => {
    const used = customUsed(c, objects, gs), key = 'c:' + c.id
    const setC = (patch) => {
      if (c.fromSet) { setOv(key, 'valueIn' in patch ? { value: patch.valueIn } : patch, { value: c.base.value, level: c.base.level }); return }
      set({ custom: (j.custom || []).map(x => (x.id === c.id ? cleanCustom({ ...x, ...patch }) : x)) })
    }
    return (
      <tr key={c.id} data-custom-rule={c.id}>
        <td style={{ verticalAlign: 'top', padding: '4px 4px' }}>
          <div style={{ fontSize: T_FS.value, fontWeight: T_FW.value }}>{customName(c)}</div>
          <div style={S.note}>Minimum distance — {used ? 'checked' : <span data-not-used>Not used yet</span>}</div>
        </td>
        <td style={{ verticalAlign: 'top', width: 150 }}><LengthIn key={key + ':' + c.valueIn} aria={`${customName(c)} value`} valueIn={c.valueIn} allowEmpty={false} onChange={v => setC({ valueIn: v })} /></td>
        <td style={{ verticalAlign: 'top', width: 196 }}><LevelSeg aria={`${customName(c)} level`} value={c.level} onChange={lv => setC({ level: lv })} /></td>
        <td style={{ verticalAlign: 'top', width: 36, paddingTop: 4 }}>
          {c.fromSet ? <Changed on={c.changed} label={customName(c)} onReset={() => reset(key)} />
            : <button type="button" aria-label={`Delete rule ${customName(c)}`} title="Delete" onClick={() => set({ custom: (j.custom || []).filter(x => x.id !== c.id) })} style={{ ...S.btn, padding: '4px 6px' }}><Icon name="Delete" size={12} color="currentColor" cut="var(--surface)" /></button>}
        </td>
      </tr>
    )
  }

  return (
    <div onKeyDown={enterMovesOn} role="group" aria-label="Rules">
      <div style={S.sec} role="group" aria-label="Rule set">
        <span style={S.h}>Rule set</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select aria-label="Rule set" value={active} style={{ ...S.in, width: 220, fontFamily: 'var(--font-ui)' }}
            onChange={e => set({ setId: e.target.value, overrides: {}, set: undefined })}>
            {BUILT_IN_SETS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            {!!mine.length && <optgroup label="My rules">{mine.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>}
            {!BUILT_IN_SETS.some(s => s.id === active) && !mine.some(s => s.id === active) && <option value={active}>{eff.setName}</option>}
          </select>
          <button type="button" data-enter-stop="1" onClick={() => setNaming({ mode: 'dup', text: uniqueSetName(`${eff.setName} copy`, sets) })} style={S.btn}>Duplicate</button>
          {!eff.readOnly && <>
            <button type="button" onClick={saveToSet} disabled={!Object.keys(ov).length && !(j.custom || []).length} style={{ ...S.btn, opacity: !Object.keys(ov).length && !(j.custom || []).length ? 0.5 : 1 }}>Save to set</button>
            <button type="button" onClick={() => setNaming({ mode: 'rename', text: eff.setName })} style={S.btn}>Rename</button>
            <button type="button" onClick={remove} style={S.btn}>Delete</button>
          </>}
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: T_FS.value, fontWeight: T_FW.value, marginLeft: 'auto' }}>
            <input type="checkbox" aria-label="Default for new projects" checked={defId === active} onChange={e => setDefaultSet(e.target.checked ? active : DRAW_FREELY_ID)} />Default for new projects
          </label>
        </div>
        {naming && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input aria-label={naming.mode === 'dup' ? 'New set name' : 'Set name'} autoFocus data-enter="run" value={naming.text} style={{ ...S.in, width: 220, fontFamily: 'var(--font-ui)' }}
              onChange={e => setNaming({ ...naming, text: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); naming.mode === 'dup' ? duplicate(naming.text.trim() || 'My rules') : rename(naming.text) } if (e.key === 'Escape') { e.stopPropagation(); setNaming(null) } }} />
            <button type="button" onClick={() => (naming.mode === 'dup' ? duplicate(naming.text.trim() || 'My rules') : rename(naming.text))} style={S.btn}>{naming.mode === 'dup' ? 'Make set' : 'Rename'}</button>
            <button type="button" onClick={() => setNaming(null)} style={{ ...S.btn, color: 'var(--text3)' }}>Cancel</button>
          </div>
        )}
        <span style={S.note}>{eff.readOnly ? `${eff.setName} is read-only: a change here is this project's own (marked, with a reset). Duplicate to make a set of your own.` : `A change here is this project's own until Save to set writes it into ${eff.setName}.`}</span>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: T_FS.value, fontWeight: T_FW.value }}>
          <input type="checkbox" aria-label="Automatic adjustments" checked={eff.auto} onChange={e => set({ overrides: { ...ov, __auto: e.target.checked } })} />
          Automatic adjustments — snap to the aisle width, refuse a placement on a rack, settle a drop, widen a flue over a column, keep door clear spaces in Fill
          <Changed on={eff.autoChanged} label="Automatic adjustments" onReset={() => reset('__auto')} />
        </label>
      </div>
      <div style={S.sec}><span style={S.h}>Rules</span>{table(builtIns, 'Rules')}</div>
      <div style={S.sec}><span style={S.h}>Other checks</span>{table(others, 'Other checks')}</div>
      <div style={S.sec} role="group" aria-label="Your rules">
        <span style={S.h}>Your rules</span>
        {eff.custom.length ? (
          <table aria-label="Your rules" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '4px 6px' }}>
            <tbody>{eff.custom.map(customRow)}</tbody>
          </table>
        ) : <span style={S.note}>None yet.</span>}
        <AddRule onAdd={c => set({ custom: [...(j.custom || []), c] })} />
      </div>
    </div>
  )
}

/** + Add rule: Minimum distance from [type] to [type], a value, Error | Warning | Off, an optional name. */
function AddRule({ onAdd }) {
  const [open, setOpen] = useState(false)
  const [d, setD] = useState({ fromType: 'rack', fromSub: '', toType: 'wall', toSub: '', valueIn: null, level: 'error', name: '' })
  const [err, setErr] = useState(null)
  const subsOf = (t) => CUSTOM_TYPES.find(x => x.type === t)?.subs || []
  const add = () => {
    if (!(d.valueIn > 0)) { setErr('Type the minimum distance'); return }
    const c = cleanCustom({ id: newRuleId('cr'), name: d.name.trim(), from: { type: d.fromType, sub: d.fromSub || null }, to: { type: d.toType, sub: d.toSub || null }, valueIn: d.valueIn, level: d.level })
    onAdd(c); setOpen(false); setErr(null); setD({ ...d, valueIn: null, name: '' })
  }
  if (!open) return <button type="button" aria-label="Add rule" onClick={() => setOpen(true)} style={{ ...S.btn, alignSelf: 'flex-start' }}><Plus size={13} /> Add rule</button>
  const typeSel = (which) => (
    <>
      <select aria-label={`${which === 'from' ? 'From' : 'To'} type`} value={d[which + 'Type']} style={{ ...S.in, width: 120, fontFamily: 'var(--font-ui)' }} onChange={e => setD({ ...d, [which + 'Type']: e.target.value, [which + 'Sub']: '' })}>
        {CUSTOM_TYPES.map(t => <option key={t.type} value={t.type}>{t.label}</option>)}
      </select>
      {!!subsOf(d[which + 'Type']).length && (
        <select aria-label={`${which === 'from' ? 'From' : 'To'} kind`} value={d[which + 'Sub']} style={{ ...S.in, width: 150, fontFamily: 'var(--font-ui)' }} onChange={e => setD({ ...d, [which + 'Sub']: e.target.value })}>
          <option value="">{d[which + 'Type'] === 'rack' ? 'Any rack' : 'Any zone'}</option>
          {subsOf(d[which + 'Type']).map(s => <option key={s.sub} value={s.sub}>{s.label}</option>)}
        </select>
      )}
    </>
  )
  return (
    <div role="group" aria-label="New rule" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10, border: `${LINE_W.line}px solid var(--border)`, borderRadius: 2, background: 'var(--surface2)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: T_FS.value, fontWeight: T_FW.value }}>
        Minimum distance from {typeSel('from')} to {typeSel('to')}
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ width: 130 }}><LengthIn aria="New rule value" valueIn={d.valueIn} allowEmpty onChange={v => { setD({ ...d, valueIn: v }); setErr(null) }} placeholder="15'" /></span>
        <select aria-label="New rule level" value={d.level} style={{ ...S.in, width: 110, fontFamily: 'var(--font-ui)' }} onChange={e => setD({ ...d, level: e.target.value })}>
          {LEVELS.map(k => <option key={k} value={k}>{LEVEL_WORD[k]}</option>)}
        </select>
        <input aria-label="New rule name" placeholder="Name (optional)" value={d.name} data-enter="run" style={{ ...S.in, width: 200, fontFamily: 'var(--font-ui)' }}
          onChange={e => setD({ ...d, name: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); setTimeout(add, 0) } }} />
        <button type="button" onClick={add} style={{ ...S.btn, background: "var(--accent-solid)", color: "var(--accent-fg)", border: '1px solid transparent' }}>Add</button>
        <button type="button" onClick={() => { setOpen(false); setErr(null) }} style={{ ...S.btn, color: 'var(--text3)' }}>Cancel</button>
      </div>
      {err && <span role="alert" data-rule-error style={S.err}>{err}</span>}
    </div>
  )
}
export { isBuiltIn }
