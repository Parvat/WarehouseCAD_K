// layers.js — the eight standard layers, which layer an object is on, and
// what a layer's eye and padlock mean everywhere that asks.
//
//   Building  floor plan, walls, doors/docks and other structure
//   Columns   the column grid (and single columns)
//   Zones     office, staging, washroom and custom areas — no racking inside
//   Sections  named areas drawn on the plan (utils/sectionAreas.js) — they never touch the racks
//   Racking   every rack, the racking areas that placed them, and the floor
//             equipment placed among them
//   Aisles    aisle objects; their labels and the cross-aisle labels
//   Checks    red X marks, red aisle warnings, orange upright flags, column
//             clearance arrows and labels — drawing only, never an object
//   Notes     text, dimensions, lines and drawn shapes
//
// An object's layer is its `layerId` when that names a layer in the list,
// otherwise the layer its type belongs on. Layouts saved before the standard layers
// existed (layerIds 'racks', 'structural' ...) therefore land where they
// belong with no migration of the objects themselves.
//
// Hidden  — not drawn, not pickable, not a snap target, not in the PDF.
// Locked  — drawn and printed, and still a snap target (racks snap to a
//           locked building's walls and to locked columns), but not
//           pickable, not draggable, never caught by a marquee or Ctrl+A.
// A layer missing from the list counts as shown and unlocked, so an object
// never vanishes just because the layer list is absent (a bare test store).

export const STANDARD_LAYERS = [
  { id: 'building', name: 'Building', color: '#6B675F', visible: true, locked: false },
  { id: 'columns',  name: 'Columns',  color: '#4547C4', visible: true, locked: false },
  { id: 'zones',    name: 'Zones',    color: '#7c3aed', visible: true, locked: false },
  { id: 'sections', name: 'Sections', color: '#2E7D5B', visible: true, locked: false },
  { id: 'racking',  name: 'Racking',  color: '#165c45', visible: true, locked: false },
  { id: 'aisles',   name: 'Aisles',   color: '#B87309', visible: true, locked: false },
  { id: 'checks',   name: 'Checks',   color: '#C42B2B', visible: true, locked: false },
  { id: 'notes',    name: 'Notes',    color: '#3b82f6', visible: true, locked: false },
]
export const LAYER_IDS = STANDARD_LAYERS.map(l => l.id)

/* Generate locks the Columns layer (STUDIO.md §7a Locks): the columns are building structure, so a drag across the floor
   must not move them by accident. The Layers padlock shows it — one click unlocks or locks — and a load keeps it as
   saved. The building is not locked (it is picked by its walls). Every other lock is the user's: a layer's padlock
   (setLayer, lockedByHand) or an object's Lock (toggleLock: Ctrl+L, the bar, the right-click menu). */
export const LOCKED_AFTER_GENERATE = ['columns']

/** On load: an object lock an earlier build of Generate set on the column grid (`lockedBy: 'generate'`) is dropped —
 *  the Columns layer lock is what holds the columns now; a lock the user set stays. */
export function releaseGeneratedObjectLocks(objects) {
  if (!Array.isArray(objects)) return objects
  return objects.map(o => {
    if (!o || (o.lockedBy == null && o.handUnlocked == null)) return o
    const { lockedBy, handUnlocked, ...rest } = o; void handUnlocked
    return lockedBy === 'generate' ? { ...rest, locked: false } : rest
  })
}

const NOTE_TYPES = new Set([
  'text', 'line', 'arrow', 'arc', 'freehand', 'dimension', 'rect', 'circle',
  'triangle', 'diamond', 'star', 'cross', 'l_shape', 't_shape', 'u_shape',
])

/** The layer an object of this type belongs on. */
export function layerForType(type) {
  const t = typeof type === 'string' ? type : ''
  if (t.startsWith('fp_')) return 'building'
  if (t === 'column_grid' || t === 'struct_column') return 'columns'
  if (t.startsWith('struct_')) return 'building'
  if (t === 'aisle') return 'aisles'
  if (t.startsWith('zone_')) return 'zones'
  if (t === 'section_area') return 'sections'
  if (t === 'racking_area') return 'racking'
  if (t.startsWith('rack_') || t.startsWith('mhe_') || t.startsWith('safety_') || t.startsWith('util_')) return 'racking'
  if (t.startsWith('annot_') || NOTE_TYPES.has(t)) return 'notes'
  return 'notes'
}

const asMap = (layers) => layers instanceof Map ? layers : new Map((layers || []).filter(Boolean).map(l => [l.id, l]))

/** The id of the layer `obj` is on, resolved against `layers` (array or Map). */
export function layerOf(obj, layers) {
  const m = asMap(layers)
  return obj && obj.layerId && m.has(obj.layerId) ? obj.layerId : layerForType(obj && obj.type)
}

/** Is `obj` drawn? (its layer shown, or no such layer in the list) */
export function isShown(layers, obj) {
  const m = asMap(layers), l = m.get(layerOf(obj, m))
  return !l || l.visible !== false
}

/* (dealer-fixes-a, round 2) a column placed on its own is not held by the lock Generate sets on the Columns layer (that one keeps the
   building's grid from a drag by accident); a lock set by hand holds it too */
const free = (l, obj) => !!(obj && obj.single && !l.lockedByHand)
/** Can `obj` be picked, dragged or marqueed? */
export function isPickable(layers, obj) {
  if (!obj || obj.locked) return false
  const m = asMap(layers), l = m.get(layerOf(obj, m))
  return !l || (l.visible !== false && (!l.locked || free(l, obj)))
}

/** A predicate over objects for a fixed layer list — one Map for the lot. */
export const pickableIn = (layers) => { const m = asMap(layers); return (o) => isPickable(m, o) }

/** Can `obj` be clicked (selected)? Its layer shown — locked or not, and the object itself locked or not: locked
 *  means it cannot be moved, nudged, resized, deleted or cut (isPickable), not that it cannot be clicked, so its bar
 *  shows Unlock (STUDIO.md §7a Locks). */
export function isSelectable(layers, obj) {
  if (!obj) return false
  const m = asMap(layers), l = m.get(layerOf(obj, m))
  return !l || l.visible !== false
}
/** Is `obj` locked — on its own (Lock) or by its layer's padlock? Its controls are then disabled (STUDIO.md §7a Locks). */
export function isLockedIn(layers, obj) {
  if (!obj) return false
  if (obj.locked) return true
  const m = asMap(layers), l = m.get(layerOf(obj, m))
  return !!(l && l.locked && !free(l, obj))
}
export const selectableIn = (layers) => { const m = asMap(layers); return (o) => isSelectable(m, o) }

/** Not a layout object of its own (Ctrl+A takes them all the same — selectAllIds): the building outline (fp_*), an aisle (the gap between two
 *  rows, rebuilt from them — utils/aisleKeeper.js drops it with its rows), a racking area (the Fill / Regenerate box
 *  that owns its racks; picked on its own edge to resize or rebuild it) and the layout's elevation types (data). */
export const isHelper = (o) => {
  const t = typeof o?.type === 'string' ? o.type : ''
  return t.startsWith('fp_') || t === 'aisle' || t === 'racking_area' || t === 'elevation_types'
}

/** A layer the user locked with its padlock (setLayer marks it lockedByHand) — not one Generate locked. */
const handLocked = (l) => !!(l && l.locked && l.lockedByHand)
/** Can Ctrl+A take `o`? Everything drawn — the building, aisles and racking areas included — except what is on a layer
 *  the user locked by hand, hidden, or locked one by one. The layout's elevation types are data, never selected. */
const takenBySelectAll = (m, o) => !!o && o.type !== 'elevation_types' && !o.locked && isShown(m, o) && !handLocked(m.get(layerOf(o, m)))

/** What Ctrl+A selects: everything (as before 5bdecf8), the building included — only layers the user locked by hand
 *  are skipped (a lock Generate set is not), with hidden layers and objects locked one by one. */
export function selectAllIds(objects, layers) {
  const m = asMap(layers)
  return (objects || []).filter(o => takenBySelectAll(m, o)).map(o => o.id)
}

/** What Ctrl+A leaves out that the user can SEE — objects on a layer locked by hand and objects locked one by one —
 *  as the status bar says it: "Columns are kept" / "2 locked items are kept"; null when nothing visible is left out
 *  (hidden layers are out of sight, so unsaid). */
export function keptBySelectAll(objects, layers) {
  const m = asMap(layers), locked = new Set()
  let items = 0
  for (const o of objects || []) {
    if (!o || o.type === 'elevation_types' || takenBySelectAll(m, o) || !isShown(m, o)) continue
    const l = m.get(layerOf(o, m))
    if (handLocked(l)) locked.add(l.id)
    else if (o.locked) items++
  }
  // the layers in panel order, by name ("Building and columns"); then the one-by-one locked items
  const rank = (id) => { const i = LAYER_IDS.indexOf(id); return i < 0 ? LAYER_IDS.length : i }
  const parts = [...locked].sort((a, b) => rank(a) - rank(b)).map(id => String(m.get(id)?.name || id).toLowerCase())
  if (items) parts.push(`${items} locked item${items === 1 ? '' : 's'}`)
  if (!parts.length) return null
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
  const plural = parts.length > 1 || items > 1 || (!items && /s$/.test(parts[0]))
  return `${list.charAt(0).toUpperCase()}${list.slice(1)} ${plural ? 'are' : 'is'} kept`
}
export const shownIn = (layers) => { const m = asMap(layers); return (o) => isShown(m, o) }

/** What a drag may snap to: the objects being moved (the guides measure
 *  them) and everything else that is drawn — a LOCKED layer included (its
 *  walls and columns are what racks are placed against), a hidden layer
 *  never. `movedIds` is a Set. */
export function snapTargets(objects, layers, movedIds) {
  const ok = shownIn(layers)
  return (objects || []).filter(o => o && ((movedIds && movedIds.has(o.id)) || ok(o)))
}

/** Is layer `id` shown? (the Checks and Aisles overlays ask this) */
export function layerShown(layers, id) {
  const l = asMap(layers).get(id)
  return !l || l.visible !== false
}

/** Is `layers` exactly the standard eight, in order? */
export function isStandard(layers) {
  return Array.isArray(layers) && layers.length === LAYER_IDS.length && layers.every((l, i) => l && l.id === LAYER_IDS[i])
}

/** The standard eight, each keeping the eye and padlock it already had in `layers`. */
export function standardLayers(layers) {
  const m = asMap(layers)
  return STANDARD_LAYERS.map(d => {
    const had = m.get(d.id)
    return had ? { ...d, visible: had.visible !== false, locked: !!had.locked, ...(had.lockedByHand ? { lockedByHand: true } : {}) } : { ...d }
  })
}

/** A layout from before Generate stopped locking the building: its Building layer locked by Generate (not by hand —
 *  setLayer records a hand lock) is unlocked on load, so its building is picked by its walls; a hand lock stays. The
 *  Columns layer keeps its lock as saved. */
export function releaseGeneratedLocks(layers) {
  if (!Array.isArray(layers)) return layers
  return layers.map(l => (l && l.id === 'building' && l.locked && !l.lockedByHand ? { ...l, locked: false } : l))
}

/** The standard eight as Generate leaves them: Columns locked (and shown); the rest as they were. */
export function generatedLayers(layers) {
  return standardLayers(layers).map(l => LOCKED_AFTER_GENERATE.includes(l.id) ? { ...l, visible: true, locked: true } : l)
}

/** The Columns layer's padlock from a column's bar or Ctrl+L on a column (STUDIO.md §7a Locks): flipped by hand, the
 *  column staying selected — a column on a locked layer is still clicked, never moved. */
export function toggleColumnsLayer(store) {
  const l = asMap(store.getState().layers).get('columns'), on = !(l && l.locked)
  store.getState().updateLayer('columns', { locked: on, lockedByHand: on })
}
const isGrid = (o) => !!o && o.type === 'column_grid' && !o.single

/** Lock / Unlock the selection by hand (Ctrl+L, the bars, the right-click menu, the card): locked when any of it is
 *  unlocked, else unlocked — one undo step. A hand toggle drops Generate's mark, so the lock is the user's from then. */
export function toggleLock(store) {
  const st = store.getState(), sel = new Set(st.selectedIds)
  if (!sel.size) return
  // the column grid alone: its lock is the Columns layer's padlock
  if (st.objects.filter(o => sel.has(o.id)).every(isGrid)) { toggleColumnsLayer(store); return }
  const m = asMap(st.layers)
  const anyUnlocked = st.objects.some(o => sel.has(o.id) && !isLockedIn(m, o))
  const objects = st.objects.map(o => (sel.has(o.id) ? { ...o, locked: anyUnlocked } : o))
  // Unlock on what a layer's padlock locks: that layer is unlocked (the selection stays)
  if (!anyUnlocked) {
    const ids = new Set(st.objects.filter(o => sel.has(o.id)).map(o => layerOf(o, m)).filter(id => m.get(id)?.locked))
    if (ids.size) store.setState({ layers: st.layers.map(l => (ids.has(l.id) ? { ...l, locked: false, lockedByHand: false } : l)) })
  }
  store.setState({ objects })
  store.getState().commitObjectUpdate(st.selectedIds[0], {})
}

/** Flip a layer's eye or padlock. Anything selected on it that can no longer
 *  be picked leaves the selection, so a drag can never move a locked object
 *  that happened to be selected before the lock. */
export function setLayer(store, id, patch) {
  // the padlock, by hand: remembered as the user's (a lock Generate set never is — releaseGeneratedLocks)
  store.getState().updateLayer(id, 'locked' in patch ? { ...patch, lockedByHand: !!patch.locked } : patch)
  const st = store.getState()
  // locked: the selection stays (its objects are still clicked, never moved — STUDIO.md §7a Locks); hidden: it goes
  const ok = selectableIn(st.layers)
  const keep = st.selectedIds.filter(sid => { const o = st.objects.find(x => x.id === sid); return o && ok(o) })
  if (keep.length !== st.selectedIds.length) {
    if (keep.length) st.selectGroup(keep)
    else st.clearSelection()
  }
}

/** Keeps the store's layer list the eight standard layers — on start, after a
 *  load of an older layout, after anything that swaps the list. Eye and
 *  padlock state carry over by id. */
export function installLayerKeeper(store) {
  let busy = false
  const fix = () => {
    if (busy) return
    const layers = store.getState().layers
    if (isStandard(layers)) return
    busy = true
    try { store.setState({ layers: standardLayers(layers) }) } finally { busy = false }
  }
  fix()
  return store.subscribe(fix)
}
