// SetupsEditor.jsx — (bom-setups) the dealer's BOM setups editor (racks/setups.js, racks/setupStore.js): a modal about 900 px
// wide. Opens from the BOM tab (Manage setups) and from a rack card's Setup list (Edit setups…).
//   Left: My setups grouped by rack type (the family's colour dot), the Default tag, search, + New setup; a check box on each
//   picks it for Export.
//   Right: Name, Rack type, Quote as (and its price for Per position / Lump sum); the lines — Part, Size, Count (number ×
//   per), Price each, remove ×; a line's height bands under it ("over 12 ft use 3"); + Add line, + Height band (on the
//   selected line), Reset from Standard; the Preview — the selected rack of that type (else the first in the layout, else a
//   sample), each line's quantity and the total, through setupLines (the BOM's own calculation).
//   Footer: Set as default for <type>, Duplicate, Export, Import, Delete · Cancel, Save.
// Rule 9: Tab order; Enter moves to the next field; the lists are the fields' own; numbers and lengths through the units
// parser; counts and prices 0 or more, an inline error on a bad one. Esc or Cancel with changes: an inline bar "Discard
// changes?" (Discard / Keep editing) — no browser dialog. A setup edit is a setting (no drawing undo): Save applies it to
// every rack using it at once. A Standard setup is read-only (Duplicate to change it); a setup in use cannot be deleted —
// the racks to switch first are listed.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { C, MONO, Btn, Note, fieldBox } from './cardParts'
import { Icon } from './Icon'
import { SETUP_TYPES, TYPE_NAMES, QUOTES, COUNTS, COUNT_WORDS, MEASURES, STANDARD, isStandard, isSetupRack, setupLines, money, positionWord, setupBody } from '../racks/setups'
import { useSetups, allSetups, setupById, defaultOf, saveSetup, deleteSetup, setDefault, uniqueName, racksUsing, exportSetupsJson, importSetupsJson } from '../racks/setupStore'
import { rackColors } from '../render/rackFamily'
import { laneNew, LANE_ENGINE_TYPES } from '../racks/laneEngine'
import { cantNew } from '../racks/cantilever'
import { shelfNew } from '../racks/shelving'
import { cartonNew } from '../racks/cartonFlow'
import { laneLevels } from '../utils/capacity'
import { levelsResolver } from '../utils/elevations'
import { laneTag } from './LaneCard'
import { useUnits, parseLengthAs, showLengthAs, isDefaultUnits } from '../utils/units'
import { T_FS, T_FW } from './type.js'

/** The editor's open state: { open, id (the setup shown), type }. */
export const useSetupsEditor = create(() => ({ open: false, id: null, type: null }))
/** Open the editor on setup `id` (else `type`'s default, else the first). */
export function openSetupsEditor({ id = null, type = null } = {}) { useSetupsEditor.setState({ open: true, id, type }) }
export const closeSetupsEditor = () => useSetupsEditor.setState({ open: false })

let lineSeq = 0
const lineKey = () => 'ln' + (++lineSeq)
/** A setup as the form edits it: every number as typed text. */
function toDraft(s, u, isNew = false) {
  return {
    id: isNew ? '' : s.id, isNew, std: isStandard(s) && !isNew, name: s.name, type: s.type, quote: s.quote || 'itemized',
    priceT: s.price == null ? '' : String(s.price),
    lines: (s.lines || []).map(l => ({
      key: lineKey(), part: l.part || '', sizeSel: l.size && typeof l.size === 'object' ? 'custom' : (l.size || 'none'), custom: l.size?.custom || '',
      numT: String(l.num ?? 0), per: l.per || 'rack', priceT: l.price == null ? '' : String(l.price),
      bands: (l.bands || []).map(b => ({ key: lineKey(), overT: showLengthAs(b.overIn / 12, 'ft', u), numT: String(b.num ?? 0) })),
    })),
  }
}
const num0 = (t) => { if (String(t).trim() === '') return null; const v = Number(t); return Number.isFinite(v) && v >= 0 ? v : null }
/** The draft read back → { setup, errors: { [field key]: words } }. */
function fromDraft(d, u) {
  const errors = {}
  if (!String(d.name).trim()) errors.name = 'Give it a name'
  let price = null
  if (d.quote !== 'itemized' && String(d.priceT).trim() !== '') { price = num0(d.priceT); if (price == null) errors.price = 'Must be 0 or more' }
  const lines = d.lines.map((l, i) => {
    const n = num0(l.numT)
    if (n == null) errors[`${i}:num`] = 'Must be 0 or more'
    let p = null
    if (String(l.priceT).trim() !== '') { p = num0(l.priceT); if (p == null) errors[`${i}:price`] = 'Must be 0 or more' }
    const bands = l.bands.map((b, j) => {
      const ft = parseLengthAs(b.overT, 'ft', u), over = ft == null ? null : Math.round(ft * 12 * 1000) / 1000, bn = num0(b.numT)
      if (!(over != null && over >= 0)) errors[`${i}:${j}:over`] = 'Type a height'
      if (bn == null) errors[`${i}:${j}:num`] = 'Must be 0 or more'
      return { overIn: over ?? 0, num: bn ?? 0 }
    })
    return { part: l.part, size: l.sizeSel === 'custom' ? { custom: l.custom } : l.sizeSel, num: n ?? 0, per: l.per, bands, price: p }
  })
  return { setup: { id: d.id, name: String(d.name).trim(), type: d.type, quote: d.quote, price, lines }, errors }
}
const bodyOf = (s) => (s ? String(s.name).trim() + '\n' + setupBody(s) : '')

/** A sample rack of `type` (the Preview with none in the layout). */
function sampleOf(type, gs) {
  const base = { id: 'sample', type, x: 0, y: 0, rotation: 0 }
  if (LANE_ENGINE_TYPES.has(type)) return { ...base, ...laneNew(type, gs) }
  if (type === 'rack_cantilever') return { ...base, ...cantNew(gs) }
  if (type === 'rack_shelving') return { ...base, ...shelfNew(gs) }
  if (type === 'rack_carton_flow') return { ...base, ...cartonNew(gs) }
  return { ...base, width: 30 * gs, height: 20 * gs }
}

const dot = (type) => <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, flexShrink: 0, background: rackColors(type)?.icon || C.muted }} />
const small = { height: 28, padding: '0 10px', fontSize: T_FS.value, fontWeight: T_FW.value }
const ERR = '#FF9C86'

/** Always mounted (StudioFrame): the editor while it is open. */
export function SetupsEditorHost() {
  const open = useSetupsEditor(s => s.open)
  if (!open) return null
  const root = document.querySelector('[data-theme]') || document.body
  return createPortal(<SetupsEditor />, root)
}

function SetupsEditor() {
  const u = useUnits()
  const st = useSetups()
  const { objects, selectedIds, gs, T } = useCanvasStore(useShallow(s => ({ objects: s.objects, selectedIds: s.selectedIds, gs: s.gridSize || 40, T: s.elevations })))
  const want = useSetupsEditor.getState()
  const first = setupById(want.id) || (want.type ? defaultOf(want.type) : null) || STANDARD[SETUP_TYPES[0]]
  const [draft, setDraft] = useState(() => toDraft(first, u))
  const [orig, setOrig] = useState(() => first)
  const [selLine, setSelLine] = useState(-1)
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState(() => new Set())
  const [confirm, setConfirm] = useState(null)      // { then } — "Discard changes?"
  const [msg, setMsg] = useState(null)              // { level, text }
  const [tried, setTried] = useState(false)         // Save pressed with errors: every error shown
  const [focusId, setFocusId] = useState(() => first.id)   // (pb-round2 1) a setup to bring into view (and its Name to focus)
  const [otherOpen, setOtherOpen] = useState(false)   // (pb-round2 1) the Other types group
  const panel = useRef(null), fileIn = useRef(null)

  const { setup, errors } = useMemo(() => fromDraft(draft, u), [draft, u])
  const dirty = draft.isNew || bodyOf(setup) !== bodyOf(orig)
  const hasErr = Object.keys(errors).length > 0
  const used = useMemo(() => (draft.isNew ? [] : racksUsing(draft.id, objects, st)), [draft.isNew, draft.id, objects, st])
  const tagOf = (o) => { try { return laneTag(objects, o, gs, T) || TYPE_NAMES[o.type] } catch { return TYPE_NAMES[o.type] } }

  // leaving with changes: ask (inline), else go
  const guard = (then) => { if (dirty && !draft.std) setConfirm({ then }); else then() }
  const show = (s, isNew = false) => { setDraft(toDraft(s, u, isNew)); setOrig(isNew ? null : s); setSelLine(-1); setTried(false); setConfirm(null); setMsg(null) }
  const close = () => guard(closeSetupsEditor)

  // Esc: the bar open — keep editing; changes — the bar; else close. (A list open inside the editor closes on its own.)
  useEffect(() => {
    const k = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation(); e.preventDefault()
      if (confirm) { setConfirm(null); return }
      close()
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  })
  useEffect(() => { panel.current?.querySelector('[data-setup-field="name"]')?.focus() }, [])
  /* (pb-round2 1) the setup just opened, made or duplicated: its row scrolled into view (its group opened), its Name focused */
  useEffect(() => {
    if (!focusId) return
    const item = panel.current?.querySelector(`[data-setup-item="${focusId}"]`)
    if (!item && !otherOpen) { setOtherOpen(true); return }
    item?.scrollIntoView({ block: 'nearest' })
    const nm = panel.current?.querySelector('[data-setup-field="name"]')
    if (nm && !nm.disabled) { nm.focus(); nm.select?.() }
    setFocusId(null)
  }, [focusId, otherOpen, draft.id])

  // Enter in a field: the next field (Tab order)
  const onKeyDown = (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || /checkbox|file/.test(e.target.type)) return
    e.preventDefault()
    const els = [...panel.current.querySelectorAll('input, select, button, textarea')].filter(el => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null && !el.closest('[data-setup-list]'))
    const i = els.indexOf(e.target)
    if (i >= 0 && els[i + 1]) els[i + 1].focus()
  }

  const set = (p) => setDraft(d => ({ ...d, ...p }))
  const setLine = (i, p) => setDraft(d => ({ ...d, lines: d.lines.map((l, k) => (k === i ? { ...l, ...p } : l)) }))
  const setBand = (i, j, p) => setDraft(d => ({ ...d, lines: d.lines.map((l, k) => (k === i ? { ...l, bands: l.bands.map((b, m) => (m === j ? { ...b, ...p } : b)) } : l)) }))
  const addLine = () => { setDraft(d => ({ ...d, lines: [...d.lines, { key: lineKey(), part: '', sizeSel: 'none', custom: '', numT: '1', per: d.type === 'rack_pushback' ? 'position' : 'rack', priceT: '', bands: [] }] })); setSelLine(draft.lines.length) }
  const addBand = () => { if (selLine < 0 || !draft.lines[selLine]) return; const l = draft.lines[selLine]; setLine(selLine, { bands: [...l.bands, { key: lineKey(), overT: showLengthAs(12, 'ft', u), numT: l.numT }] }) }
  const resetStd = () => setDraft(d => ({ ...d, lines: toDraft(STANDARD[d.type], u).lines }))

  const save = () => {
    if (draft.std) return
    setTried(true)
    if (hasErr) { panel.current?.querySelector('[aria-invalid="true"]')?.focus(); return }
    const clash = allSetups(st).some(s => s.type === setup.type && s.name === setup.name && s.id !== draft.id)
    if (clash) { setMsg({ level: 'error', text: `Another ${TYPE_NAMES[setup.type]} setup is called "${setup.name}".` }); return }
    const id = saveSetup({ ...setup, id: draft.isNew ? '' : draft.id })
    const saved = setupById(id)
    show(saved); setMsg({ level: 'note', text: 'Saved. Every rack using it has its new BOM.' })
  }
  /* (pb-round2 1) Duplicate and + New setup make a setup of the type that is open — never another — saved at once, selected,
     scrolled into view, its Name focused */
  const duplicate = () => guard(() => {
    const type = draft.type
    const base = draft.std || !orig || orig.type !== type ? STANDARD[type] : orig
    const id = saveSetup({ ...base, id: '', type, name: uniqueName(`${draft.std ? 'Standard' : base.name} copy`, type) })
    show(setupById(id)); setFocusId(id); setMsg({ level: 'note', text: 'Duplicated — change it and Save.' })
  })
  const newSetup = () => guard(() => {
    const type = draft.type
    const id = saveSetup({ ...STANDARD[type], id: '', type, name: uniqueName('New setup', type) })
    show(setupById(id)); setFocusId(id); setMsg({ level: 'note', text: `A new ${TYPE_NAMES[type]} setup — name it, change it and Save.` })
  })
  const del = () => {
    if (draft.std || draft.isNew) return
    const r = deleteSetup(draft.id, objects)
    if (!r.ok) { setMsg({ level: 'warning', text: `In use by ${r.racks.map(tagOf).join(', ')} — switch ${r.racks.length === 1 ? 'it' : 'them'} to another setup first.` }); return }
    show(defaultOf(draft.type)); setMsg({ level: 'note', text: 'Deleted.' })
  }
  const exportIt = () => {
    const ids = picked.size ? [...picked] : draft.isNew || draft.std ? [] : [draft.id]
    if (!ids.length) { setMsg({ level: 'warning', text: 'Pick one of My setups to export (a Standard setup is the app\'s own).' }); return }
    const blob = new Blob([exportSetupsJson(ids)], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a')
    a.href = url; a.download = 'bom-setups.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
    setMsg({ level: 'note', text: `Exported ${ids.length} setup${ids.length === 1 ? '' : 's'}.` })
  }
  const importIt = (file) => {
    if (!file) return
    file.text().then(text => {
      const m = importSetupsJson(text)
      setMsg(m ? { level: 'note', text: `Imported ${Object.keys(m).length} setup${Object.keys(m).length === 1 ? '' : 's'}.` } : { level: 'error', text: 'Not a setups file.' })
    }).catch(() => setMsg({ level: 'error', text: 'Could not read that file.' }))
  }

  // the Preview's rack: the selected one of that type, else the first in the layout, else a sample
  const pv = useMemo(() => {
    const ofType = objects.filter(o => o.type === draft.type && o.width > 0 && o.height > 0)
    const o = ofType.find(x => selectedIds.includes(x.id)) || ofType[0] || null
    const rack = o || sampleOf(draft.type, gs)
    const levels = LANE_ENGINE_TYPES.has(rack.type) ? laneLevels(rack, levelsResolver(T)) : undefined
    const rows = setupLines(setup, rack, { gridSize: gs, levels }).filter(r => r.qty > 0)
    const priced = rows.some(r => r.price != null)
    return { label: o ? tagOf(o) : `a sample ${TYPE_NAMES[draft.type].toLowerCase()}`, rows, priced, total: priced ? rows.reduce((t, r) => t + (r.price != null ? r.qty * r.price : 0), 0) : null }
  }, [objects, selectedIds, draft.type, setup, gs, T])   // eslint-disable-line react-hooks/exhaustive-deps

  const q = search.trim().toLowerCase()
  const groups = SETUP_TYPES.map(t => ({ t, list: allSetups(st).filter(s => s.type === t && (!q || s.name.toLowerCase().includes(q) || TYPE_NAMES[t].toLowerCase().includes(q))) })).filter(g => g.list.length)
  // (pb-round2 1) the rack types in this layout first; every other type under a closed group "Other types" at the bottom
  const inLayout = new Set(objects.filter(isSetupRack).map(o => o.type))
  const mainGroups = groups.filter(g => inLayout.has(g.t)), otherGroups = groups.filter(g => !inLayout.has(g.t))
  const otherShown = otherOpen || (!!q && otherGroups.length > 0) || !inLayout.size
  const err = (k) => errors[k] || null   // shown as soon as the value is bad
  const field = (k, extra) => ({ className: 'st-field', 'aria-invalid': err(k) ? 'true' : undefined, style: { ...fieldBox(false), ...(err(k) ? { boxShadow: `inset 0 0 0 1px ${ERR}` } : null), ...extra } })
  const words = { ...fieldBox(true) }
  const isDefault = !draft.isNew && defaultOf(draft.type, st).id === draft.id
  const ro = draft.std
  const typeLocked = !draft.isNew && (ro || used.length > 0)
  const cols = '1.25fr 1.35fr 54px 1.5fr 74px 28px'
  const head = { color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }

  return (
    <div data-setups-modal style={{ position: 'fixed', inset: 0, zIndex: 220, background: 'rgb(15 18 16 / .55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
      onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
      <div ref={panel} role="dialog" aria-label="BOM setups" aria-modal="true" data-card-dark onKeyDown={onKeyDown}
        style={{ width: 'min(900px, 100%)', height: 'min(640px, calc(100vh - 48px))', display: 'flex', flexDirection: 'column', background: C.island, border: '1px solid #323835', borderRadius: 12, boxShadow: '0 18px 60px rgba(0,0,0,.35)', color: C.text, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontSize: T_FS.value, fontWeight: T_FW.value }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px', borderBottom: `1px solid ${C.divider}` }}>
          <span style={{ fontSize: T_FS.title, fontWeight: T_FW.title, color: C.strong, flex: 1 }}>BOM setups</span>
          <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>What each rack type turns into on your quote</span>
          <button type="button" aria-label="Close" onClick={close} style={{ width: 28, height: 28, border: 0, borderRadius: 6, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icon name="Close" /></button>
        </div>
        <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
          {/* ── My setups ── */}
          <div data-setup-list style={{ width: 236, flexShrink: 0, borderRight: `1px solid ${C.divider}`, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>My setups</span>
              <input type="search" aria-label="Search setups" placeholder="Search" value={search} onChange={e => setSearch(e.target.value)} className="st-field" style={words} />
              <Btn kind="ghost" style={small} onClick={newSetup}>+ New setup</Btn>
            </div>
            <div style={{ overflowY: 'auto', flex: 1, padding: '0 6px 10px', display: 'flex', flexDirection: 'column' }}>
              {[...mainGroups, ...(otherShown ? otherGroups : [])].map((g) => (
                <div key={g.t} role="group" data-setup-group={g.t} data-other={!inLayout.has(g.t) || undefined} aria-label={TYPE_NAMES[g.t] + ' setups'} style={{ marginBottom: 8, flexShrink: 0, order: inLayout.has(g.t) ? 0 : 2 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label, textTransform: 'uppercase' }}>{dot(g.t)}{TYPE_NAMES[g.t]}</div>
                  {g.list.map(s => {
                    const on = !draft.isNew && s.id === draft.id, def = defaultOf(g.t, st).id === s.id
                    return (
                      <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 4px 0 8px', borderRadius: 6, background: on ? C.active : 'transparent' }}>
                        {!isStandard(s)
                          ? <input type="checkbox" aria-label={`Pick ${s.name} for export`} checked={picked.has(s.id)} onChange={e => setPicked(p => { const n = new Set(p); if (e.target.checked) n.add(s.id); else n.delete(s.id); return n })} />
                          : <span style={{ width: 13 }} />}
                        <button type="button" data-setup-item={s.id} aria-current={on ? 'true' : undefined} className="st-hov" onClick={() => { if (!on) guard(() => show(s)) }}
                          style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, height: 28, border: 0, background: 'transparent', color: on ? C.strong : C.text, fontSize: T_FS.value, fontWeight: T_FW.value, textAlign: 'left', cursor: 'pointer', padding: 0 }}>
                          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                          {def && <span data-default-tag style={{ height: 18, padding: '0 6px', display: 'flex', alignItems: 'center', borderRadius: 4, background: '#2E4A3C', color: C.accent, fontSize: T_FS.label, fontWeight: T_FW.label }}>Default</span>}
                        </button>
                      </div>
                    )
                  })}
                </div>
              ))}
              {otherGroups.length > 0 && inLayout.size > 0 && (
                <button type="button" aria-expanded={otherShown} data-other-types className="st-hov" onClick={() => setOtherOpen(v => !v)}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, height: 30, padding: '0 8px', border: 0, borderTop: `1px solid ${C.divider}`, background: 'transparent', color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label, textTransform: 'uppercase', textAlign: 'left', cursor: 'pointer', order: 1, flexShrink: 0, margin: '4px 0' }}>
                  <span style={{ flex: 1 }}>Other types</span>
                  <span style={{ display: 'flex', transform: otherShown ? 'rotate(180deg)' : 'none' }}><Icon name="Chevron" size={12} color={C.muted} /></span>
                </button>
              )}
              {!groups.length && <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, padding: 8 }}>No setup matches.</span>}
            </div>
          </div>
          {/* ── the setup ── */}
          <div data-setup-form style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {ro && <Note level="note" data-setup-readonly>Standard is the app's own and can't be changed. Duplicate it to make your own.</Note>}
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>Name</span>
                <input type="text" data-setup-field="name" aria-label="Setup name" disabled={ro} value={draft.name} onChange={e => set({ name: e.target.value })} {...field('name', { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontSize: T_FS.value, fontWeight: T_FW.value })} />
                {err('name') && <span role="alert" style={{ color: ERR, fontSize: T_FS.label, fontWeight: T_FW.label }}>{err('name')}</span>}
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>Rack type</span>
                <select aria-label="Rack type" disabled={typeLocked} value={draft.type} className="st-field st-select" style={{ ...words, cursor: 'pointer' }}
                  onChange={e => set({ type: e.target.value, lines: toDraft(STANDARD[e.target.value], u).lines })}>
                  {SETUP_TYPES.map(t => <option key={t} value={t}>{TYPE_NAMES[t]}</option>)}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>Quote as</span>
                <select aria-label="Quote as" disabled={ro} value={draft.quote} className="st-field st-select" style={{ ...words, cursor: 'pointer' }} onChange={e => set({ quote: e.target.value })}>
                  {QUOTES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            </div>
            {draft.quote !== 'itemized'
              ? <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, width: 170 }}>{draft.quote === 'position' ? `Price per ${positionWord(draft.type).replace(/s$/, '').replace(/^sq ft$/, 'sq ft')}` : 'Price for the system'}</span>
                    <input type="text" inputMode="decimal" aria-label={draft.quote === 'position' ? 'Price per position' : 'Lump sum price'} disabled={ro} value={draft.priceT} onChange={e => set({ priceT: e.target.value })} {...field('price', { width: 120 })} />
                    {err('price') && <span role="alert" style={{ color: ERR, fontSize: T_FS.label, fontWeight: T_FW.label }}>{err('price')}</span>}
                  </label>
                  <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>{draft.quote === 'position' ? `One line: ${TYPE_NAMES[draft.type]} system · N ${positionWord(draft.type)} × the price. The part lines below are kept but not used.` : `One line: ${TYPE_NAMES[draft.type]} system × 1 × the price, per rack. The part lines below are kept but not used.`}</span>
                </div>
              : null}
            {/* the lines */}
            <div role="table" aria-label="Setup lines" style={{ display: 'flex', flexDirection: 'column', gap: 6, opacity: draft.quote === 'itemized' ? 1 : 0.55 }}>
              <div role="row" style={{ display: 'grid', gridTemplateColumns: cols, gap: 6 }}>
                {['Part', 'Size', 'Count', 'per', 'Price each', ''].map((h, i) => <span key={i} role="columnheader" style={head}>{h}</span>)}
              </div>
              {draft.lines.map((l, i) => (
                <div key={l.key} role="row" data-setup-line={i} aria-selected={selLine === i} onFocusCapture={() => setSelLine(i)} onMouseDown={() => setSelLine(i)}
                  style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: 4, margin: -4, borderRadius: 6, background: selLine === i ? 'rgb(46 74 60 / .35)' : 'transparent' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 6, alignItems: 'start' }}>
                    <input type="text" aria-label={`Line ${i + 1} part`} disabled={ro} value={l.part} placeholder="Part name" onChange={e => setLine(i, { part: e.target.value })} className="st-field" style={words} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                      <select aria-label={`Line ${i + 1} size`} disabled={ro} value={l.sizeSel} className="st-field st-select" style={{ ...words, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer' }} onChange={e => setLine(i, { sizeSel: e.target.value })}>
                        {Object.entries(MEASURES[draft.type]).map(([k, w]) => <option key={k} value={k}>{w}</option>)}
                        <option value="none">None</option>
                        <option value="custom">Custom text</option>
                      </select>
                      {l.sizeSel === 'custom' && <input type="text" aria-label={`Line ${i + 1} size text`} disabled={ro} value={l.custom} placeholder="Size text" onChange={e => setLine(i, { custom: e.target.value })} className="st-field" style={words} />}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                      <input type="text" inputMode="decimal" aria-label={`Line ${i + 1} count`} disabled={ro} value={l.numT} onChange={e => setLine(i, { numT: e.target.value })} {...field(`${i}:num`)} />
                    </div>
                    <select aria-label={`Line ${i + 1} per`} disabled={ro} value={l.per} className="st-field st-select" style={{ ...words, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer' }} onChange={e => setLine(i, { per: e.target.value })}>
                      {!COUNTS[draft.type].includes(l.per) && <option value={l.per}>{COUNT_WORDS[l.per] || l.per}</option>}
                      {COUNTS[draft.type].map(k => <option key={k} value={k}>{COUNT_WORDS[k]}</option>)}
                    </select>
                    <input type="text" inputMode="decimal" aria-label={`Line ${i + 1} price each`} disabled={ro} value={l.priceT} placeholder="—" onChange={e => setLine(i, { priceT: e.target.value })} {...field(`${i}:price`)} />
                    <button type="button" aria-label={`Remove line ${i + 1}`} disabled={ro} className="st-hov" onClick={() => setDraft(d => ({ ...d, lines: d.lines.filter((_, k) => k !== i) }))}
                      style={{ width: 28, height: 30, border: 0, borderRadius: 6, background: 'transparent', color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer' }}>×</button>
                  </div>
                  {(err(`${i}:num`) || err(`${i}:price`)) && <span role="alert" data-line-error={i} style={{ color: ERR, fontSize: T_FS.label, fontWeight: T_FW.label }}>{[err(`${i}:num`) && `Count: ${err(`${i}:num`)}`, err(`${i}:price`) && `Price: ${err(`${i}:price`)}`].filter(Boolean).join(' · ')}</span>}
                  {l.bands.map((b, j) => (
                    <div key={b.key} data-setup-band={`${i}:${j}`} style={{ display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 16, color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>
                      <span>over</span>
                      <input type="text" aria-label={`Line ${i + 1} band ${j + 1} over height`} disabled={ro} value={b.overT} onChange={e => setBand(i, j, { overT: e.target.value })} {...field(`${i}:${j}:over`, { width: 90 })} />
                      {isDefaultUnits(u) && <span>ft</span>}
                      <span>use</span>
                      <input type="text" inputMode="decimal" aria-label={`Line ${i + 1} band ${j + 1} count`} disabled={ro} value={b.numT} onChange={e => setBand(i, j, { numT: e.target.value })} {...field(`${i}:${j}:num`, { width: 60 })} />
                      <span>instead</span>
                      <button type="button" aria-label={`Remove band ${j + 1} of line ${i + 1}`} disabled={ro} className="st-hov" onClick={() => setLine(i, { bands: l.bands.filter((_, m) => m !== j) })}
                        style={{ width: 24, height: 26, border: 0, borderRadius: 6, background: 'transparent', color: C.muted, cursor: 'pointer' }}>×</button>
                      {(err(`${i}:${j}:over`) || err(`${i}:${j}:num`)) && <span role="alert" style={{ color: ERR, fontSize: T_FS.label, fontWeight: T_FW.label }}>{err(`${i}:${j}:over`) || err(`${i}:${j}:num`)}</span>}
                    </div>
                  ))}
                </div>
              ))}
              {!draft.lines.length && <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>No lines — racks on this setup are listed under "not in this BOM".</span>}
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <Btn kind="ghost" style={small} disabled={ro} onClick={addLine}>+ Add line</Btn>
                <Btn kind="ghost" style={small} disabled={ro || selLine < 0 || !draft.lines[selLine]} onClick={addBand} title="A height band on the selected line">+ Height band</Btn>
                <Btn kind="ghost" style={small} disabled={ro} onClick={resetStd}>Reset from Standard</Btn>
              </div>
            </div>
            {/* the Preview */}
            <div data-setup-preview style={{ borderRadius: 8, background: C.inset, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>Preview · <span data-preview-rack>{pv.label}</span></span>
              {pv.rows.map((r, k) => (
                <div key={k} data-preview-line={r.part} style={{ display: 'grid', gridTemplateColumns: pv.priced ? '1.3fr 1.3fr 60px 80px 90px' : '1.3fr 1.3fr 60px', gap: 8, fontSize: T_FS.value, fontWeight: T_FW.value }}>
                  <span style={{ color: C.strong, fontWeight: T_FW.value }}>{r.part || '—'}</span>
                  <span style={{ color: C.muted, fontFamily: MONO, fontSize: T_FS.label, fontWeight: T_FW.label }}>{r.size || '—'}</span>
                  <span data-preview-qty style={{ fontFamily: MONO, textAlign: 'right', color: C.strong }}>{r.qty.toLocaleString('en-US')}</span>
                  {pv.priced && <span style={{ fontFamily: MONO, textAlign: 'right', color: C.muted }}>{money(r.price)}</span>}
                  {pv.priced && <span style={{ fontFamily: MONO, textAlign: 'right', color: C.strong }}>{r.price != null ? money(r.qty * r.price) : ''}</span>}
                </div>
              ))}
              {!pv.rows.length && <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>Nothing for this rack.</span>}
              {pv.priced && <div data-preview-total style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, fontFamily: MONO, color: C.strong, fontWeight: T_FW.value, borderTop: `1px solid ${C.divider}`, paddingTop: 4 }}><span>Total</span><span>{money(pv.total)}</span></div>}
            </div>
            {msg && <Note level={msg.level} role="status" data-setup-msg>{msg.text}</Note>}
          </div>
        </div>
        {/* the footer, or the Discard bar */}
        {confirm
          ? <div data-discard-bar role="alertdialog" aria-label="Discard changes?" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 18px', borderTop: `1px solid ${C.divider}`, background: '#3A2E17' }}>
              <span style={{ flex: 1, color: '#F2C77A' }}>Discard changes?</span>
              <Btn kind="danger" style={small} onClick={() => { const t = confirm.then; setConfirm(null); t() }}>Discard</Btn>
              <Btn kind="primary" style={small} autoFocus onClick={() => setConfirm(null)}>Keep editing</Btn>
            </div>
          : <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '12px 18px', borderTop: `1px solid ${C.divider}`, flexWrap: 'wrap' }}>
              <Btn kind="inset" style={small} disabled={draft.isNew || isDefault} onClick={() => { setDefault(draft.type, draft.id); setMsg({ level: 'note', text: `Default for ${TYPE_NAMES[draft.type]}: new racks use it.` }) }}>{isDefault ? `Default for ${TYPE_NAMES[draft.type]}` : `Set as default for ${TYPE_NAMES[draft.type]}`}</Btn>
              <Btn kind="inset" style={small} onClick={duplicate}>Duplicate</Btn>
              <Btn kind="inset" style={small} onClick={exportIt}>Export</Btn>
              <Btn kind="inset" style={small} onClick={() => fileIn.current?.click()}>Import</Btn>
              <input ref={fileIn} type="file" accept=".json,application/json" aria-label="Import setups file" tabIndex={-1} style={{ display: 'none' }} onChange={e => { importIt(e.target.files?.[0]); e.target.value = '' }} />
              {!ro && !draft.isNew && <Btn kind="danger" style={small} onClick={del}>Delete</Btn>}
              <span style={{ flex: 1 }} />
              {used.length > 0 && <span data-setup-used style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{`Used by ${used.map(tagOf).join(', ')}`}</span>}
              <Btn kind="ghost" style={small} onClick={close}>Cancel</Btn>
              <Btn kind="primary" style={small} disabled={ro || !dirty} onClick={save}>Save</Btn>
            </div>}
      </div>
    </div>
  )
}
