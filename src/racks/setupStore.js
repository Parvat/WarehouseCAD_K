// setupStore.js — (bom-setups) My setups: the dealer's own BOM setups (racks/setups.js), kept in the browser — no
// accounts yet. localStorage `trace.setups.v1` (every read and write in try/catch: a browser that refuses storage still
// works, with the Standard setups and the ones in the open file). The Standard setups are never stored (they are code).
//
// A setup edit is a SETTING, not a drawing step: it is not undone with Ctrl+Z. A rack's `setupId` is part of the drawing
// (one undo). A rack with no `setupId` (every rack saved before) uses its layout's default for the type (the file's), else
// this browser's default, else Standard.
//
// THE FILE: every layout saves a copy of each setup its racks use (`setups: { list, defaults }` — utils/saveLoad.js), so it
// opens on another computer with the same BOM; opening it adds them to that browser's My setups by the clash rule (one
// rule for opening a file and for Import): the same name with the same lines is not duplicated (the racks use the one
// already here); the same name with different lines comes in renamed "<name> (imported)".
import { create } from 'zustand'
import { STANDARD, standardOf, isStandard, cleanSetup, sameBody, SETUP_TYPE_SET, isSetupRack } from './setups'

export const LS_KEY = 'trace.setups.v1'

function readLs() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_KEY) : null
    const j = raw ? JSON.parse(raw) : null
    const mine = (Array.isArray(j?.mine) ? j.mine : []).map(cleanSetup).filter(s => s && s.id && !isStandard(s))
    const defaults = j?.defaults && typeof j.defaults === 'object' ? j.defaults : {}
    return { mine, defaults }
  } catch { return { mine: [], defaults: {} } }
}
function writeLs({ mine, defaults }) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(LS_KEY, JSON.stringify({ mine, defaults })) } catch { /* storage refused: the app works on */ }
}

/** { mine: [setup], defaults: { [type]: id } (this browser's), layout: { [type]: id } (the open file's) }. */
export const useSetups = create(() => ({ ...readLs(), layout: {} }))
useSetups.subscribe((s, p) => { if (s.mine !== p.mine || s.defaults !== p.defaults) writeLs(s) })
/** Read the browser's storage again (a test opening a fresh page does this by reloading). */
export const reloadSetups = () => useSetups.setState({ ...readLs(), layout: {} })

let seq = 0
export const newSetupId = () => `setup-${Date.now().toString(36)}-${(++seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Every setup: the Standard ones, then My setups. */
export const allSetups = (st = useSetups.getState()) => [...Object.values(STANDARD), ...st.mine]
export function setupById(id, st = useSetups.getState()) {
  if (!id) return null
  if (String(id).startsWith('std:')) return STANDARD[String(id).slice(4)] || null
  return st.mine.find(s => s.id === id) || null
}
/** The setups of `type`: Standard first, then mine by name. */
export const setupsOfType = (type, st = useSetups.getState()) => [standardOf(type), ...st.mine.filter(s => s.type === type).sort((a, b) => a.name.localeCompare(b.name))].filter(Boolean)
const fits = (s, type) => !!s && s.type === type
/** A type's default here: the open file's, else this browser's, else Standard. */
export function defaultOf(type, st = useSetups.getState()) {
  const a = setupById(st.layout?.[type], st), b = setupById(st.defaults?.[type], st)
  return fits(a, type) ? a : fits(b, type) ? b : standardOf(type)
}
/** The setup rack `o` uses. */
export function setupFor(o, st = useSetups.getState()) {
  if (!o || !SETUP_TYPE_SET.has(o.type)) return null
  const own = setupById(o.setupId, st)
  return fits(own, o.type) ? own : defaultOf(o.type, st)
}
/** The browser's default for `type` (what a new rack gets). */
export const browserDefaultId = (type, st = useSetups.getState()) => { const b = setupById(st.defaults?.[type], st); return fits(b, type) ? b.id : standardOf(type)?.id }

/** The racks in `objects` that use setup `id` (their own or through a default). */
export const racksUsing = (id, objects, st = useSetups.getState()) => (objects || []).filter(o => isSetupRack(o) && setupFor(o, st)?.id === id)

/** Save setup `s` (new or edited) into My setups. A Standard one is never saved. → its id. */
export function saveSetup(s) {
  const c = cleanSetup(s)
  if (!c || isStandard(c)) return null
  if (!c.id) c.id = newSetupId()
  useSetups.setState(st => ({ mine: st.mine.some(x => x.id === c.id) ? st.mine.map(x => (x.id === c.id ? c : x)) : [...st.mine, c] }))
  return c.id
}
/** Delete setup `id` — refused while racks in `objects` use it: → { ok, racks (those to switch first) }. */
export function deleteSetup(id, objects) {
  const s = setupById(id)
  if (!s || isStandard(s)) return { ok: false, racks: [] }
  const racks = racksUsing(id, objects)
  if (racks.length) return { ok: false, racks }
  useSetups.setState(st => {
    const defaults = { ...st.defaults }, layout = { ...st.layout }
    for (const k of Object.keys(defaults)) if (defaults[k] === id) delete defaults[k]
    for (const k of Object.keys(layout)) if (layout[k] === id) delete layout[k]
    return { mine: st.mine.filter(x => x.id !== id), defaults, layout }
  })
  return { ok: true, racks: [] }
}
/** Set `id` as the default for its type (this browser's; the open file's too, so its racks without a setup follow). */
export function setDefault(type, id) {
  useSetups.setState(st => {
    const defaults = { ...st.defaults }, layout = { ...st.layout }
    if (!id || id === standardOf(type)?.id) delete defaults[type]; else defaults[type] = id
    delete layout[type]
    return { defaults, layout }
  })
}
/** A unique name among `type`'s setups. */
export function uniqueName(name, type, st = useSetups.getState(), skipId = null) {
  const taken = new Set(setupsOfType(type, st).filter(s => s.id !== skipId).map(s => s.name))
  if (!taken.has(name)) return name
  for (let k = 2; ; k++) if (!taken.has(`${name} ${k}`)) return `${name} ${k}`
}

/** Bring setups `list` in (a file opened, an Import) by the clash rule → { [incoming id]: the id here }. Not saved
 *  anywhere but this browser's My setups. */
export function importSetups(list) {
  const map = {}
  const st0 = useSetups.getState()
  let mine = st0.mine.slice()
  for (const raw of Array.isArray(list) ? list : []) {
    const s = cleanSetup(raw)
    if (!s) continue
    if (isStandard(s)) { map[s.id] = standardOf(s.type).id; continue }
    const same = mine.find(x => x.type === s.type && x.name === s.name && sameBody(x, s))
    if (same) { map[s.id] = same.id; continue }
    const byId = mine.find(x => x.id === s.id)
    const clash = mine.some(x => x.type === s.type && x.name === s.name)
    const id = !s.id || byId ? newSetupId() : s.id
    let name = s.name
    if (clash) {
      name = `${s.name} (imported)`
      const again = mine.find(x => x.type === s.type && x.name === name)
      if (again && sameBody(again, s)) { map[s.id] = again.id; continue }
      if (again) { let k = 2; while (mine.some(x => x.type === s.type && x.name === `${s.name} (imported ${k})`)) k++; name = `${s.name} (imported ${k})` }
    }
    mine = [...mine, { ...s, id, name }]
    map[s.id || id] = id
  }
  useSetups.setState({ mine })
  return map
}

/** What a layout file carries: a copy of each setup its racks use (Standard ones are not copied — they are the app's),
 *  and the default each type's racks without their own setup resolve to. */
export function setupsForFile(objects, st = useSetups.getState()) {
  const racks = (objects || []).filter(isSetupRack), list = new Map(), defaults = {}
  for (const o of racks) {
    const s = setupFor(o, st)
    if (s && !isStandard(s)) list.set(s.id, s)
    const own = setupById(o.setupId, st)
    if (!own || own.type !== o.type) defaults[o.type] = s?.id
  }
  return { list: [...list.values()], defaults }
}
/** A file opened: its setups into My setups (the clash rule), its racks re-pointed to them, its defaults the layout's →
 *  the objects (a rack whose setup came in under another id points to it). */
export function loadFileSetups(data, objects) {
  const f = data && typeof data === 'object' ? data : null
  const map = importSetups(f?.list || [])
  const layout = {}
  for (const [type, id] of Object.entries(f?.defaults || {})) if (SETUP_TYPE_SET.has(type) && id) layout[type] = map[id] || id
  useSetups.setState({ layout })
  if (!Object.keys(map).length) return objects
  return (objects || []).map(o => (o && o.setupId && map[o.setupId] && map[o.setupId] !== o.setupId ? { ...o, setupId: map[o.setupId] } : o))
}

/** The .json an Export saves: the setups `ids`. */
export const exportSetupsJson = (ids, st = useSetups.getState()) => JSON.stringify({ app: 'WarehouseCAD', kind: 'bom-setups', version: 1, setups: ids.map(id => setupById(id, st)).filter(s => s && !isStandard(s)) }, null, 2)
/** An Import's file text → the clash rule (as opening a file) → the ids brought in (or null: not a setups file). */
export function importSetupsJson(text) {
  let j
  try { j = JSON.parse(text) } catch { return null }
  const list = Array.isArray(j) ? j : Array.isArray(j?.setups) ? j.setups : null
  if (!list) return null
  return importSetups(list)
}
