// checkRules.js — (rules) the layout rules: every check the app makes is a RULE with a value (a length, inches; null where it
// has none or follows the truck) and a level — 'error' | 'warning' | 'off'.
//
//   SETS     Draw freely (every rule Off but Rack on a column and Rack overlap — the default for new projects), Standard
//            (today's values and levels exactly — every file saved before opens with it), and My rules: the dealer's own
//            sets (Duplicate from any set, then edit), kept in this browser (localStorage `trace.rulesets.v1`, try/catch)
//            and copied into each file, as BOM setups are (racks/setupStore.js — the same clash rule on opening a file).
//   A JOB    the project (utils/project.js) carries `checkRules: { setId, set (a copy of a My rules set), overrides:
//            { [key]: { value?, level? } }, custom: [custom rule] }` — saved with the file, one undo with every change.
//   CUSTOM   "Minimum distance from <type> to <type>": { id, name, from: { type, sub }, to: { type, sub }, valueIn, level }
//            (rules/customRules.js checks them).
//
// A rule's level read by the checks: `levelOf(key)` — its level in the active job (the layout open now, `setActiveRules`),
// Standard where nothing is set (every unit test, every pure call). The value: `valueOf(key)` (inches) or null.
// A check whose rule is at its Standard level grades as it always did (an aisle red below the drive width, amber below the
// pick width); set to Warning every item of it is a warning, to Error an error, Off it is not checked at all.
import { create } from 'zustand'

/* ── the rules ── */
// unit: 'ft' (shown and typed as a length in feet) | 'in' | null (no value). truck: the value follows the forklift
// (Project settings' list) unless one is typed. kinds: the Check layout items (and plan markers) it governs.
// value: inches. null with `truck` — the forklift's width (Project settings' list); null with `from` — what the app takes
// from elsewhere (a door type's depth, an elevation's own clearance, a Fill's Max run).
export const RULES = [
  { key: 'forkliftAisle', name: 'Forklift aisle minimum', unit: 'ft', truck: 'travelFt', std: { value: null, level: 'error' },
    desc: 'An aisle between rows narrower than a truck can drive: red.', kinds: ['aisle-drive'] },
  { key: 'pickAisle', name: 'Pick aisle minimum', unit: 'ft', truck: 'aisleFt', std: { value: null, level: 'warning' },
    desc: 'A pick face with less room in front than the truck needs to turn and put away: amber, its positions off usable.', kinds: ['aisle-face', 'aisle-pick', 'wall-face', 'zone-face', 'section-aisle'] },
  { key: 'crossAisle', name: 'Cross-aisle minimum width', unit: 'ft', truck: 'travelFt', std: { value: null, level: 'error' },
    desc: 'A cross-aisle through a run of racks narrower than a truck can drive.', kinds: ['cross-aisle'] },
  { key: 'columnClear', name: 'Column clearance (rack to column)', unit: 'in', std: { value: null, level: 'warning' },
    desc: "A column in a rack's pick zone: the positions it blocks come off usable. A value typed: a rack closer than it to a column too.", kinds: ['columns-lost', 'column-clear'] },
  { key: 'wallClear', name: 'Wall to row clearance', unit: 'in', from: 'wall', std: { value: null, level: 'off' },
    desc: 'The gap Generate and Fill leave between the wall and the first row; checked when on.', kinds: ['wall-clear'] },
  { key: 'doorClear', name: 'Door clear space depth', unit: 'ft', from: 'door', std: { value: null, level: 'error' },
    desc: "A rack in a door's clear space (each door type's own depth unless typed).", kinds: ['door'] },
  { key: 'flue', name: 'Flue between back-to-back rows', unit: 'in', from: 'flue', std: { value: null, level: 'warning' },
    desc: 'A back-to-back pair whose flue is narrower: its flue dimension amber.', kinds: ['flue'] },
  { key: 'sprinkler', name: 'Sprinkler clearance', unit: 'in', from: 'sprinkler', std: { value: null, level: 'error' },
    desc: 'A top load closer than this under the sprinkler heads.', kinds: ['elev-sprinkler', 'pb-height'] },
  { key: 'liftClear', name: 'Lift clearance above the pallet', unit: 'in', from: 'elevation', std: { value: null, level: 'error' },
    desc: "A pallet with less room than this above it to lift it off its beam (each elevation's own unless typed).", kinds: ['elev-fit', 'pb-fit'] },
  { key: 'stairLanding', name: 'Stair landing depth', unit: 'in', std: { value: 36, level: 'warning' },
    desc: 'A mezzanine stair with less clear floor at its foot.', kinds: ['mezz-landing'] },
  { key: 'palletGate', name: 'Pallet gate aisle', unit: 'ft', truck: 'aisleFt', std: { value: null, level: 'warning' },
    desc: "A mezzanine's pallet gate with less aisle in front than the truck needs.", kinds: ['mezz-gate'] },
  { key: 'rackOverlap', name: 'Rack overlap', unit: null, std: { value: null, level: 'error' },
    desc: 'Two racks on the same floor space: red X marks, the positions off usable.', kinds: ['overlap'] },
  { key: 'rackOnColumn', name: 'Rack on a column', unit: null, std: { value: null, level: 'error' },
    desc: 'A column through a rack (its frame or a bay): red X marks, the positions off usable.', kinds: ['upright'] },
  /* every other check the app makes (found in Check layout, the plan markers and the placement refusals) */
  { key: 'noWayIn', name: 'Aisle with a way in', unit: null, other: true, std: { value: null, level: 'error' },
    desc: 'Aisles closed at both ends: no truck can get in (a zone closing it: a warning).', kinds: ['no-way-in', 'zone-no-way-in'] },
  { key: 'unreachable', name: 'Rack reachable from an aisle', unit: null, other: true, std: { value: null, level: 'error' },
    desc: 'A rack with no aisle on any pick side.', kinds: ['unreachable'] },
  { key: 'rackInZone', name: 'Rack inside a zone', unit: null, other: true, std: { value: null, level: 'error' },
    desc: 'A rack standing in an office, a washroom, a staging area or a custom zone.', kinds: ['zone'] },
  { key: 'rackPastWall', name: 'Rack past the wall', unit: null, other: true, std: { value: null, level: 'error' },
    desc: 'A rack past the building walls, or outside every building.', kinds: ['outside'] },
  { key: 'zoneWayIn', name: 'Zone walkway', unit: 'in', from: 'walkway', other: true, std: { value: null, level: 'error' },
    desc: 'An office, washroom or custom zone with no clear walkway this wide to it (a door on the zone: judged at its doors).', kinds: ['zone-closed'] },
  { key: 'clearHeight', name: 'Clear height', unit: null, other: true, std: { value: null, level: 'error' },
    desc: "An upright or a top load above the building's clear height.", kinds: ['elev-height', 'elev-load-clear'] },
  { key: 'frameDepth', name: 'Frame depth for the pallet', unit: null, other: true, std: { value: null, level: 'warning' },
    desc: 'A pallet deeper or much shallower than its frames.', kinds: ['elev-frame-depth'] },
  { key: 'oversizedBay', name: 'Bay too short for the pallet', unit: null, other: true, std: { value: null, level: 'warning' },
    desc: 'A bay narrower than its pallet: it holds nothing.', kinds: ['oversized'] },
  { key: 'deepReach', name: 'Double-deep needs a deep-reach truck', unit: null, other: true, std: { value: null, level: 'warning' },
    desc: "A double-deep rack whose equipment can't reach its second pallet.", kinds: ['deep-reach'] },
  { key: 'angled', name: 'Angled rack', unit: null, other: true, std: { value: null, level: 'warning' },
    desc: 'A rack not square to the building: its column losses are not checked.', kinds: ['angled'] },
  { key: 'pastWalls', name: 'Zone or column past the walls', unit: null, other: true, std: { value: null, level: 'warning' },
    desc: "A zone or a column outside the building's walls.", kinds: ['outside-item'] },
  { key: 'sectionOverlap', name: 'Sections overlap', unit: null, other: true, std: { value: null, level: 'warning' },
    desc: "Two sections whose edges cross.", kinds: ['section-overlap'] },
  { key: 'maxRun', name: 'Max run without a cross-aisle', unit: 'ft', from: 'fill', other: true, std: { value: null, level: 'warning' },
    desc: "A Fill's row longer than this with no cross-aisle (each Fill's Max run unless typed).", kinds: ['max-run'] },
  { key: 'pbChain', name: 'Push-back depth chain', unit: null, other: true, std: { value: null, level: 'warning' },
    desc: "A push-back spacer over the maximum, or a chain shorter than its pallets.", kinds: ['pb-chain'] },
]
export const RULE_BY_KEY = Object.fromEntries(RULES.map(r => [r.key, r]))
/* the rule each Check item kind belongs to (kinds not listed are not rules: reminders, the app's own notes) */
export const KIND_RULE = Object.fromEntries(RULES.flatMap(r => r.kinds.map(k => [k, r.key])))
export const LEVELS = ['error', 'warning', 'off']
export const LEVEL_WORD = { error: 'Error', warning: 'Warning', off: 'Off' }

/* ── the sets ── */
export const STANDARD_ID = 'standard', DRAW_FREELY_ID = 'draw-freely'
const stdRules = () => Object.fromEntries(RULES.map(r => [r.key, { ...r.std }]))
export const STANDARD_SET = { id: STANDARD_ID, name: 'Standard', readOnly: true, rules: stdRules(), custom: [] }
export const DRAW_FREELY_SET = { id: DRAW_FREELY_ID, name: 'Draw freely', readOnly: true, custom: [], auto: false,
  rules: Object.fromEntries(RULES.map(r => [r.key, { ...r.std, level: r.key === 'rackOverlap' || r.key === 'rackOnColumn' ? 'error' : 'off' }])) }
export const BUILT_IN_SETS = [DRAW_FREELY_SET, STANDARD_SET]
export const isBuiltIn = (id) => id === STANDARD_ID || id === DRAW_FREELY_ID

/* My rules, in this browser */
export const LS_KEY = 'trace.rulesets.v1'
function readLs() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_KEY) : null
    const v = raw ? JSON.parse(raw) : null
    return { mine: Array.isArray(v?.mine) ? v.mine.map(cleanSet).filter(Boolean) : [], defaultId: typeof v?.defaultId === 'string' ? v.defaultId : null }
  } catch { return { mine: [], defaultId: null } }
}
function writeLs(st) { try { if (typeof localStorage !== 'undefined') localStorage.setItem(LS_KEY, JSON.stringify({ mine: st.mine, defaultId: st.defaultId })) } catch { /* storage refused */ } }
export const useRuleSets = create(() => readLs())
export const reloadRuleSets = () => useRuleSets.setState(readLs())
const commitSets = (patch) => { useRuleSets.setState(patch); writeLs(useRuleSets.getState()) }

let seq = 0
export const newRuleId = (p = 'rs') => `${p}-${Date.now().toString(36)}${(++seq).toString(36)}${Math.random().toString(36).slice(2, 5)}`
const LEVEL_SET = new Set(LEVELS)
function cleanRule(v, std) {
  const level = LEVEL_SET.has(v?.level) ? v.level : std.level
  const value = Number.isFinite(v?.value) && v.value >= 0 ? v.value : v?.value === null ? null : std.value
  return { value, level }
}
export function cleanCustom(c) {
  if (!c || typeof c !== 'object' || !c.from?.type || !c.to?.type) return null
  return { id: typeof c.id === 'string' && c.id ? c.id : newRuleId('cr'), name: typeof c.name === 'string' ? c.name : '',
    from: { type: String(c.from.type), sub: c.from.sub ? String(c.from.sub) : null }, to: { type: String(c.to.type), sub: c.to.sub ? String(c.to.sub) : null },
    valueIn: Number.isFinite(c.valueIn) && c.valueIn >= 0 ? c.valueIn : 0, level: LEVEL_SET.has(c.level) ? c.level : 'error' }
}
export function cleanSet(s) {
  if (!s || typeof s !== 'object' || typeof s.name !== 'string') return null
  return { id: typeof s.id === 'string' && s.id ? s.id : newRuleId(), name: s.name, ...(s.auto === false ? { auto: false } : {}),
    rules: Object.fromEntries(RULES.map(r => [r.key, cleanRule(s.rules?.[r.key], r.std)])),
    custom: (Array.isArray(s.custom) ? s.custom : []).map(cleanCustom).filter(Boolean) }
}
export const allSets = (st = useRuleSets.getState()) => [...BUILT_IN_SETS, ...st.mine]
export const setById = (id, st = useRuleSets.getState()) => allSets(st).find(s => s.id === id) || null
/** The set a new project starts with: this browser's default, else Draw freely. */
export const defaultSetId = (st = useRuleSets.getState()) => (st.defaultId && setById(st.defaultId, st) ? st.defaultId : DRAW_FREELY_ID)
export function setDefaultSet(id) { commitSets({ defaultId: id === DRAW_FREELY_ID ? null : id }) }
export function uniqueSetName(name, st = useRuleSets.getState(), skipId = null) {
  const taken = new Set(allSets(st).filter(s => s.id !== skipId).map(s => s.name))
  if (!taken.has(name)) return name
  for (let k = 2; ; k++) if (!taken.has(`${name} ${k}`)) return `${name} ${k}`
}
/** Save set `s` (new or edited) into My rules → its id. A built-in set is never saved. */
export function saveSet(s) {
  const c = cleanSet(s)
  if (!c || isBuiltIn(c.id)) return null
  const st = useRuleSets.getState()
  c.name = uniqueSetName(c.name.trim() || 'My rules', st, c.id)
  commitSets({ mine: st.mine.some(x => x.id === c.id) ? st.mine.map(x => (x.id === c.id ? c : x)) : [...st.mine, c] })
  return c.id
}
export function deleteSet(id) {
  const st = useRuleSets.getState()
  commitSets({ mine: st.mine.filter(s => s.id !== id), defaultId: st.defaultId === id ? null : st.defaultId })
}
const sameBody = (a, b) => JSON.stringify({ r: a.rules, c: a.custom.map(({ id, ...x }) => x) }) === JSON.stringify({ r: b.rules, c: b.custom.map(({ id, ...x }) => x) })   // eslint-disable-line no-unused-vars
/** A set from a file into My rules by the clash rule (BOM setups'): the same name and rules — the one here; the same name
 *  with other rules — "<name> (imported)"; else as it is → its id here. */
export function importSet(raw) {
  const s = cleanSet(raw)
  if (!s) return null
  if (isBuiltIn(s.id)) return s.id
  const st = useRuleSets.getState()
  const same = st.mine.find(x => x.name === s.name && sameBody(x, s))
  if (same) return same.id
  const clash = allSets(st).some(x => x.name === s.name)
  let name = s.name
  if (clash) {
    name = `${s.name} (imported)`
    const again = st.mine.find(x => x.name === name)
    if (again && sameBody(again, s)) return again.id
    if (again) { let k = 2; while (allSets(st).some(x => x.name === `${s.name} (imported ${k})`)) k++; name = `${s.name} (imported ${k})` }
  }
  const id = st.mine.some(x => x.id === s.id) ? newRuleId() : s.id
  commitSets({ mine: [...st.mine, { ...s, id, name }] })
  return id
}

/* ── a job's rules ── */
/** The rules of project `pr` (null: a layout with no project — Standard). A project saved before rules: Standard. */
export const jobOf = (pr) => (pr && pr.checkRules && typeof pr.checkRules === 'object' ? pr.checkRules : null)
/** The checkRules a new project starts with. */
export const newJobRules = () => ({ setId: defaultSetId(), overrides: {}, custom: [] })
/** The set job `j` reads: its set here, else its saved copy, else Standard. */
export function jobSet(j, st = useRuleSets.getState()) {
  if (!j) return STANDARD_SET
  return setById(j.setId, st) || (j.set && cleanSet(j.set)) || STANDARD_SET
}
/** The effective rules of job `j` → { setId, setName, rules: { [key]: { value, level, changed } }, custom: [...] }. */
export function effectiveRules(j, st = useRuleSets.getState()) {
  const set = jobSet(j, st), ov = (j && j.overrides) || {}
  const rules = {}
  for (const r of RULES) {
    const base = set.rules[r.key] || r.std, o = ov[r.key] || null
    const value = o && 'value' in o ? o.value : base.value, level = o && o.level ? o.level : base.level
    rules[r.key] = { value, level, changed: !!(o && (('value' in o && o.value !== base.value) || (o.level && o.level !== base.level))), base }
  }
  const custom = [...set.custom.map(c => ({ ...c, fromSet: true })), ...((j && j.custom) || []).map(cleanCustom).filter(Boolean)].map(c => {
    const o = ov['c:' + c.id] || null
    const valueIn = o && 'value' in o ? o.value : c.valueIn, level = o && o.level ? o.level : c.level
    return { ...c, valueIn, level, changed: !!(o && ((('value' in o) && o.value !== c.valueIn) || (o.level && o.level !== c.level))), base: { value: c.valueIn, level: c.level } }
  })
  // auto: the automatic adjustments (snapping to the aisle width, refusing a placement, settling a drop, widening a flue over a
  // column, keeping door clear spaces in Fill) — off for the whole of Draw freely; elsewhere each follows its own rule
  return { setId: set.id, setName: set.name, readOnly: !!set.readOnly || isBuiltIn(set.id), auto: typeof ov.__auto === 'boolean' ? ov.__auto : set.auto !== false, autoChanged: typeof ov.__auto === 'boolean' && ov.__auto !== (set.auto !== false), rules, custom }
}

/* ── the rules a check reads ──
   Every read takes the layout's elevation table `T` (the project rides in it) when the caller has it; without one (undefined)
   the layout open now (`setActiveRules`, kept by installRulesKeeper). A table with no project, or a project saved before rules:
   Standard — every unit test and every old file. */
let ACTIVE = null   // effectiveRules of the layout open now; null — Standard
export function setActiveRules(eff) { ACTIVE = eff || null }
export const activeRules = () => ACTIVE
let cache = new WeakMap(), cacheSets = null
/** The effective rules of table `T` (undefined: the layout open now) → effectiveRules(…) or null (Standard). */
export function rulesOf(T) {
  if (T === undefined) return ACTIVE
  const j = T && T.project ? jobOf(T.project) : null
  if (!j) return null
  const st = useRuleSets.getState()
  if (st !== cacheSets) { cache = new WeakMap(); cacheSets = st }
  let e = cache.get(j)
  if (!e) { e = effectiveRules(j, st); cache.set(j, e) }
  return e
}
/** A rule's level: 'error' | 'warning' | 'off'. */
export const levelOf = (key, T) => (rulesOf(T)?.rules?.[key]?.level) || RULE_BY_KEY[key]?.std.level || 'error'
/** A rule's typed value (inches) — null where it follows the truck, the door or the elevation, or has none. */
export const valueOf = (key, T) => { const r = rulesOf(T)?.rules?.[key]; return r ? r.value : RULE_BY_KEY[key]?.std.value ?? null }
export const isOff = (key, T) => levelOf(key, T) === 'off'
/** Is rule `key` at its Standard level (the checks grade as they always did)? */
export const atStandard = (key, T) => levelOf(key, T) === RULE_BY_KEY[key]?.std.level
/** The custom rules (their level not Off). */
export const customOf = (T) => (rulesOf(T)?.custom || []).filter(c => c.level !== 'off')
/** A value typed for rule `key` (inches), else `dflt` — what Generate, Fill and the checks measure with. */
export const ruleIn = (key, dflt, T) => { const v = valueOf(key, T); return Number.isFinite(v) && v > 0 ? v : dflt }

/** Is the automatic adjustment that belongs to rule `key` on? Off in Draw freely, and wherever its rule is Off. */
export const autoOn = (key, T) => { const e = rulesOf(T); return !e || (e.auto !== false && e.rules?.[key]?.level !== 'off') }

/** Check's result through the rules: an item whose rule is Off dropped; one whose rule is set to another level than its
 *  Standard one moved to it (Warning: every item a warning; Error: an error). At its Standard level: as checked. */
export function applyRuleLevels(result, T) {
  if (!result || !rulesOf(T)) return result
  const errors = [], warnings = []
  for (const it of [...(result.errors || []), ...(result.warnings || [])]) {
    const key = KIND_RULE[it.kind]
    if (!key || atStandard(key, T)) { (it.severity === 'error' ? errors : warnings).push(it); continue }
    const lv = levelOf(key, T)
    if (lv === 'off') continue
    ;(lv === 'error' ? errors : warnings).push({ ...it, severity: lv })
  }
  return { ...result, errors, warnings }
}
/** A plan marker (problemMarks.js — key `<kind>:<ids>`) through the rules: null when its rule is Off; `warn` by its level. */
export function markerByRule(m, T) {
  if (!m || !rulesOf(T)) return m
  const kind = String(m.key || '').split(':')[0], key = KIND_RULE[kind]
  if (!key || atStandard(key, T)) return m
  const lv = levelOf(key, T)
  if (lv === 'off') return null
  return { ...m, warn: lv === 'warning' }
}
/** An aisle grade (1 red, 2 amber, 3 fine — rowAisleLevel's) through the rules: red is the Forklift aisle minimum's, amber
 *  the Pick aisle minimum's. Off: not graded (3); Warning: amber; Error: red. */
export function gradeByRule(lvl, T, { red = 'forkliftAisle', amber = 'pickAisle' } = {}) {
  if (!(lvl === 1 || lvl === 2) || !rulesOf(T)) return lvl
  const key = lvl === 1 ? red : amber
  if (atStandard(key, T)) return lvl
  const lv = levelOf(key, T)
  return lv === 'off' ? 3 : lv === 'warning' ? 2 : 1
}
/** Truck profile `p` with the widths typed in the rules (Forklift aisle minimum → travelFt, Pick aisle minimum → aisleFt):
 *  every check and Fill measure with it. Nothing typed: `p` itself. */
const profMemo = new WeakMap()
export function ruleProfile(p, T) {
  if (!p) return p
  const tv = valueOf('forkliftAisle', T), av = valueOf('pickAisle', T)
  if (!(tv > 0) && !(av > 0)) return p
  if (p.__rules) return p
  const m = profMemo.get(p)
  if (m && m.tv === tv && m.av === av) return m.out
  const out = { __rules: true, ...p, ...(tv > 0 ? { travelFt: tv / 12 } : {}), ...(av > 0 ? { aisleFt: av / 12, minAisleFt: Math.min(p.minAisleFt ?? av / 12, av / 12) } : {}) }
  profMemo.set(p, { tv, av, out })
  return out
}

/* ── sets from a job, and the file ── */
/** A set body from effective rules `eff` (what a job reads now — its set and its overrides): Duplicate, Save to set. */
export function setFromEffective(eff, name) {
  return cleanSet({ id: newRuleId(), name, ...(eff.auto === false ? { auto: false } : {}),
    rules: Object.fromEntries(RULES.map(r => [r.key, { value: eff.rules[r.key].value, level: eff.rules[r.key].level }])),
    custom: eff.custom.map(({ changed, base, fromSet, ...c }) => ({ ...c, id: newRuleId('cr') })) })   // eslint-disable-line no-unused-vars
}
/** Table `T` as the file saves it: its project's set copied in (a My rules set), so it opens the same on another computer. */
export function withRulesForFile(T) {
  const pr = T?.project, j = jobOf(pr)
  if (!j || isBuiltIn(j.setId)) return T
  const s = setById(j.setId)
  if (!s) return T
  return { ...T, project: { ...pr, checkRules: { ...j, set: { id: s.id, name: s.name, ...(s.auto === false ? { auto: false } : {}), rules: s.rules, custom: s.custom } } } }
}
/** A file opened: its set into this browser's My rules (the clash rule), the project pointed at it → the table. */
export function loadFileRules(T) {
  const pr = T?.project, j = jobOf(pr)
  if (!j || !j.set || isBuiltIn(j.setId)) return T
  const id = importSet(j.set)
  if (!id || id === j.setId) return T
  return { ...T, project: { ...pr, checkRules: { ...j, setId: id } } }
}
/** Keep the checks reading the layout open now: `store`'s elevations → setActiveRules. Also on My rules edits. */
export function installRulesKeeper(store) {
  const sync = () => setActiveRules(rulesOf(store.getState().elevations ?? null))
  sync()
  const a = store.subscribe((s, p) => { if (s.elevations !== p.elevations) sync() })
  const b = useRuleSets.subscribe(sync)
  return () => { a(); b() }
}
