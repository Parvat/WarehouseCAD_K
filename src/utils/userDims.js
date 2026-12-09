// userDims.js — (dimensions, section E; design/dimensions.png panels 5 and 7) your own dimensions, placed with the Dimension
// tool. One is an object of its own, `annot_dim` (the Notes layer, as every annotation):
//   { id, type: 'annot_dim', a: End, b: End, axis: 'x' | 'y', x, y }
//   End: { kind: 'obj', id } (a rack, door, zone, equipment — its faces) | { kind: 'wall', id (the building), wall (index) }
//        | { kind: 'col', id (the grid), key } (a column's centre) | { kind: 'pt', x, y }
//   axis: 'x' measures left–right (a level line), 'y' up–down; the line sits at `y` (axis x) or `x` (axis y) — so the store's
//   own move (a drag, a nudge, a paste) carries it like anything else.
// It is attached: measured live between the two ends (their facing faces, or their centres where they overlap), so it
// follows either end. Typed, it moves the second end (b), the first stays. Drawn as the automatic dimensions are (blue, the
// value on the line), with short extension lines to its ends; where its line would cross a rack it moves aside, past it —
// the value it keeps (panel 7). An end whose object is gone takes the dimension with it (installDimKeeper; one undo brings
// both back), with a note.
import { create } from 'zustand'
import { rackFootprint, expandColumnGrid } from '../generate/columnCheck'
import { getObjectBounds, getFpWallSegments } from './canvas'
import { fmtPx } from './units'
import { pickableIn } from './layers'
import { snapshotOf } from './elevations'
import { notify, useNotice } from './notice'

export const DIM_TYPE = 'annot_dim'
export const isUserDim = (o) => !!o && o.type === DIM_TYPE
const RACK = /^rack_/, FP = /^fp_/

/** The Dimension tool's state: the first end picked (`a`), the second (`b`), the pointer (`hover`). */
export const DIM_TOOL = 'dimension'
export const useDimTool = create(() => ({ a: null, b: null, hover: null }))
export const resetDimTool = () => useDimTool.setState({ a: null, b: null, hover: null })

/** End `e`'s box in `objects` (world px; a point or a column centre: no size), or null when its object is gone. */
export function endBox(objects, e, gs = 40) {
  if (!e) return null
  if (e.kind === 'pt') return { x: e.x, y: e.y, w: 0, h: 0 }
  const o = (objects || []).find(q => q.id === e.id)
  if (!o) return null
  if (e.kind === 'col') {
    const c = expandColumnGrid(o, gs, objects, true).find(q => q.key === e.key)
    return c ? { x: c.x + c.w / 2, y: c.y + c.h / 2, w: 0, h: 0 } : null
  }
  if (e.kind === 'wall') {
    // the wall numbered as the wall pick numbers it (utils/canvas.js getFpWallSegments)
    const seg = getFpWallSegments(o, gs).find(q => q.index === e.wall)
    if (!seg) return null
    const p = seg.a, q = seg.b
    return { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(q.x - p.x), h: Math.abs(q.y - p.y) }
  }
  if (RACK.test(o.type || '')) return rackFootprint(o)
  const b = getObjectBounds(o)
  return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null
}
/** The ids an end stands on (a gone one removes the dimension). */
export const endIds = (e) => (e && e.kind !== 'pt' && e.id ? [e.id] : [])

/** Dimension `d` laid out in `objects` → { lo, hi (along its axis), bAfter (b past a), at (the line, across — moved aside
 *  off any rack it would cross), ext: [[x1, y1, x2, y2]] (extension lines), text, L (aisleLabelOps' shape) } or null. */
/* `avoid`: world boxes of the other labels and dimensions (PP: your own dimensions keep clear of them too, not only of racks) —
   the line, its value with it, steps past each one it would cross, the side it was put on; its extension lines stay as short
   as that allows. Laid out in drawing units, so the same at every zoom. */
export function userDimGeom(d, objects, gs = 40, fs = 0, avoid = null, dimsTaken = null) {
  const A = endBox(objects, d.a, gs), B = endBox(objects, d.b, gs)
  if (!A || !B) return null
  const X = d.axis !== 'y'
  const lo0 = (q) => (X ? q.x : q.y), hi0 = (q) => (X ? q.x + q.w : q.y + q.h), c0 = (q) => (lo0(q) + hi0(q)) / 2
  let lo, hi, bAfter
  if (hi0(A) <= lo0(B) + 1e-6) { lo = hi0(A); hi = lo0(B); bAfter = true }
  else if (hi0(B) <= lo0(A) + 1e-6) { lo = hi0(B); hi = lo0(A); bAfter = false }
  else { lo = Math.min(c0(A), c0(B)); hi = Math.max(c0(A), c0(B)); bAfter = c0(B) >= c0(A) }
  // the line where it was put — past any rack it would cross (not its own ends), the side it was put on
  const acrossLo = (q) => (X ? q.y : q.x), acrossHi = (q) => (X ? q.y + q.h : q.x + q.w)
  const own = new Set([...endIds(d.a), ...endIds(d.b)])
  const racks = (objects || []).filter(o => RACK.test(o.type || '') && !own.has(o.id)).map(rackFootprint)
    .filter(f => Math.min(hi, X ? f.x + f.w : f.y + f.h) - Math.max(lo, X ? f.x : f.y) > 0.5)
  const ends = [A, B], mid = (Math.min(...ends.map(acrossLo)) + Math.max(...ends.map(acrossHi))) / 2
  let at = X ? d.y : d.x
  const gap = Math.max(fs * 1.2, gs * 0.75), up = at < mid
  // a label or another dimension: the line clears it by its value's half height and a little (the value sits on the line)
  const text = fmtPx(Math.max(0, hi - lo), gs, 'plan', 'plain'), va = valueAcross(text, X, fs)
  const clr = Math.max(va / 2 + fs * 0.3, gs * 0.2)
  // its value (in the middle; past an end where the line is shorter than it) keeps clear of every label; its whole line keeps
  // clear of your other dimensions; where the line itself crosses a label it is broken behind it (cuts) — so it steps aside
  // only as far as its value needs: short extension lines
  const vh = valueAlong(text, X, fs) / 2, m0 = (lo + hi) / 2, fitsIn = vh * 2 <= hi - lo
  const vLo = fitsIn ? m0 - vh : Math.min(lo, m0 - vh), vHi = fitsIn ? m0 + vh : Math.max(hi, m0 + vh)
  const alongOf = (b, a0, a1) => Math.min(a1, X ? b.x + b.w : b.y + b.h) - Math.max(a0, X ? b.x : b.y) > 1e-6
  const labels = (avoid || []).filter(b => b && alongOf(b, vLo, vHi))
  const dimsIn = (dimsTaken || []).filter(b => b && alongOf(b, Math.min(lo, vLo), Math.max(hi, vHi)))
  const obst = [...racks.map(f => ({ f, c: gap * 0.5, step: gap })), ...labels.map(f => ({ f, c: clr, step: clr })), ...dimsIn.map(f => ({ f, c: clr, step: clr }))]
  for (let k = 0; k < 80; k++) {
    const hit = obst.find(({ f, c }) => at > acrossLo(f) - c && at < acrossHi(f) + c)
    if (!hit) break
    at = up ? acrossLo(hit.f) - hit.step : acrossHi(hit.f) + hit.step
  }
  // extension lines: from each end's near edge to the line (a little past it)
  const ext = []
  const over = Math.max(fs * 0.4, gs * 0.15)
  for (const [q, v] of [[bAfter ? A : B, lo], [bAfter ? B : A, hi]]) {
    const e0 = acrossLo(q), e1 = acrossHi(q)
    if (at >= e0 - 1e-6 && at <= e1 + 1e-6) continue
    const from = at < e0 ? e0 : e1, to = at < e0 ? at - over : at + over
    ext.push(X ? [v, from, v, to] : [from, v, to, v])
  }
  const cuts = (avoid || []).filter(b => b && alongOf(b, lo, hi) && at > acrossLo(b) && at < acrossHi(b))
  return { lo, hi, bAfter, at, ext, text, cuts, L: { key: 'user:' + d.id, isHoriz: !X, gapLo: lo, gapHi: hi, labelMid: (lo + hi) / 2, positions: [at], text, level: 3 } }
}

/** Every dimension in `dims` laid out in turn (userDimGeom): each clear of `avoid` (the other labels, world boxes) and of the
 *  ones laid out before it → [{ d, g }] (g null: an end is gone). The screen (DimensionLabels.jsx UserDims, DimToolPreview)
 *  and the PDF lay them out the same. */
export function layoutUserDims(dims, objects, gs = 40, fs = 0, avoid = null) {
  const taken = [], out = []
  for (const d of dims) {
    const g = userDimGeom(d, objects, gs, fs, avoid, taken)
    out.push({ d, g })
    if (g) taken.push(userDimBand(g, d, fs))
  }
  return out
}
/** The labels drawn from the objects themselves that a dimension keeps clear of (world boxes): the doors with their tags and
 *  chain along the wall (as the automatic dimensions keep off them — DimensionLabels.jsx GapDims), and text on the plan. */
export function objectLabelBoxes(objects, fs = 0, isDoorFn = null) {
  const out = []
  for (const o of objects || []) {
    if (isDoorFn && isDoorFn(o)) out.push({ x: o.x - fs * 4, y: o.y - fs * 4, w: (o.width || 0) + fs * 8, h: (o.height || 0) + fs * 8 })
    else if (o && o.type === 'text') { const b = getObjectBounds(o); if (b) out.push({ x: b.x, y: b.y, w: b.width, h: b.height }) }
  }
  return out
}
/* its value's box as labelOps lays it (aisleLabelOps: the text lies level — across an up-and-down line, along a level one; 1.5
   times the text high; a character 0.62 of it wide, padded 0.35 of it each side) */
const textW = (text, fs) => text.length * fs * 0.62 + fs * 0.7
const valueAcross = (text, X, fs) => (X ? fs * 1.5 : textW(text, fs))
const valueAlong = (text, X, fs) => (X ? textW(text, fs) : fs * 1.5)
/** Dimension `d`'s line with its value (laid out as `g`), as a world box. */
export function userDimBand(g, d, fs = 0) {
  const X = d.axis !== 'y', h = Math.max(valueAcross(g.text, X, fs), 1), tw = valueAlong(g.text, X, fs), mid = (g.lo + g.hi) / 2
  const a0 = Math.min(g.lo, mid - tw / 2), a1 = Math.max(g.hi, mid + tw / 2)
  return X ? { x: a0, y: g.at - h / 2, w: a1 - a0, h } : { x: g.at - h / 2, y: a0, w: h, h: a1 - a0 }
}

/** Typing `ft` into dimension `d`: its second end (b) moves, the first stays → { ok, ids, dx, dy } | { ok, dimPatch } |
 *  { ok: false, error }. */
export function planUserDim(d, objects, gs, ft, layers = null) {
  if (!(Number.isFinite(ft)) || ft <= 0) return { ok: false, error: 'Type a length above 0' }
  const g = userDimGeom(d, objects, gs)
  if (!g) return { ok: false, error: 'What it measures is gone' }
  const move = (ft * gs - (g.hi - g.lo)) * (g.bAfter ? 1 : -1), X = d.axis !== 'y'
  if (Math.abs(move) < 1e-6) return { ok: true, ids: [], dx: 0, dy: 0, d: 0 }
  const dx = X ? move : 0, dy = X ? 0 : move
  if (d.b.kind === 'pt') return { ok: true, dimPatch: { b: { ...d.b, x: d.b.x + dx, y: d.b.y + dy } }, ids: [], dx, dy, d: move }
  if (d.b.kind === 'wall') return { ok: false, error: 'A wall moves with its building — type into the building\'s size' }
  if (d.b.kind === 'col') return { ok: false, error: 'A column moves with its grid line — drag the line or type its bay' }
  const o = objects.find(q => q.id === d.b.id)
  if (!o) return { ok: false, error: 'What it measures is gone' }
  if (!pickableIn(layers || [])(o)) return { ok: false, error: `${o.label || 'That object'} is locked` }
  return { ok: true, ids: [o.id], dx, dy, d: move }
}

/** Keeps dimensions attached (App.jsx): one whose end's object is gone goes too — folded into the action that removed it, so
 *  one undo brings both back — with a note; after a Generate / Regenerate / Fill the ones whose ends are still there stay. */
export function installDimKeeper(store) {
  let seenHistory = store.getState().history, seenIndex = store.getState().historyIndex, lastObjects = null, busy = false
  const check = (st) => {
    if (busy) return
    const histBefore = seenHistory, idxBefore = seenIndex
    const prevTop = seenHistory && seenIndex >= 0 ? seenHistory[seenIndex] : undefined
    const action = st.history !== seenHistory && st.historyIndex > 0 && prevTop !== undefined && st.history?.[st.historyIndex - 1] === prevTop
    seenHistory = st.history; seenIndex = st.historyIndex
    if (st.objects === lastObjects) return
    lastObjects = st.objects
    const dims = st.objects.filter(isUserDim)
    if (!dims.length) return
    const ids = new Set(st.objects.map(o => o.id))
    const gone = dims.filter(d => [...endIds(d.a), ...endIds(d.b)].some(id => !ids.has(id)))
    if (!gone.length) return
    const drop = new Set(gone.map(d => d.id)), objects = st.objects.filter(o => !drop.has(o.id))
    const patch = { objects, selectedIds: (st.selectedIds || []).filter(id => !drop.has(id)) }
    if (action) {
      const history = st.history.slice(0, st.historyIndex + 1)
      history[history.length - 1] = snapshotOf(st, objects)
      patch.history = history
    }
    busy = true
    try { store.setState(patch) } finally { busy = false }
    seenHistory = store.getState().history; seenIndex = store.getState().historyIndex; lastObjects = store.getState().objects
    // said after any change but an undo or a redo (a Regenerate writes its history its own way)
    const undoRedo = st.history === histBefore && st.historyIndex !== idxBefore
    if (!undoRedo) {
      // said a moment later, joined to what the action itself says (a Regenerate's notice would otherwise replace it)
      const ours = `${gone.length} dimension${gone.length === 1 ? '' : 's'} removed — what ${gone.length === 1 ? 'it' : 'they'} measured is gone`, t0 = Date.now()
      setTimeout(() => { const n = useNotice.getState(); if (n.text && n.at >= t0 && !n.text.includes(ours)) notify(`${n.text} · ${ours}`, n.hint, { undo: !!n.undo }); else notify(ours) }, 900)
    }
  }
  check(store.getState())
  return store.subscribe(check)
}

/** The end under world point `w`: a column's centre, a wall, an object (rack, door, zone, equipment …), else the point. */
export function endAt(objects, layers, w, zoom, gs, H, CP) {
  const col = CP && CP.columnAt(objects, layers, w.x, w.y, zoom, gs)
  if (col && col.key) return { kind: 'col', id: col.gridId, key: col.key }
  // a wall wins over a rack whose pick padding reaches over it — unless the point is inside the rack itself
  const wall0 = H.fpWallHitTest(objects, layers, w.x, w.y, zoom, gs)
  if (wall0 && !(objects || []).some(o => RACK.test(o.type || '') && (() => { const f = rackFootprint(o); return w.x > f.x && w.x < f.x + f.w && w.y > f.y && w.y < f.y + f.h })())) return { kind: 'wall', id: wall0.objId, wall: wall0.wallIdx }
  const id = H.hitTest(objects, layers, w.x, w.y, zoom, gs)
  const o = id && objects.find(q => q.id === id)
  if (o && FP.test(o.type || '')) {
    const wall = H.fpWallHitTest(objects, layers, w.x, w.y, zoom, gs)
    if (wall) return { kind: 'wall', id: wall.objId, wall: wall.wallIdx }
    return { kind: 'pt', x: w.x, y: w.y }
  }
  if (o && o.type !== 'aisle' && !isUserDim(o) && o.type !== 'section_area') return { kind: 'obj', id: o.id }
  const wall = H.fpWallHitTest(objects, layers, w.x, w.y, zoom, gs)
  if (wall) return { kind: 'wall', id: wall.objId, wall: wall.wallIdx }
  return { kind: 'pt', x: w.x, y: w.y }
}
/** The axis two ends make: left–right when they lie more side by side than one above the other. */
export function axisOf(objects, a, b, gs = 40) {
  const A = endBox(objects, a, gs), B = endBox(objects, b, gs)
  if (!A || !B) return 'x'
  // two ends side by side over some of their height are measured left–right; one above the other over some of their width,
  // up–down (rows of different lengths across an aisle); else the way they lie apart most
  const ox = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x), oy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y)
  if (oy > 0.5 && ox <= 0.5) return 'x'
  if (ox > 0.5 && oy <= 0.5) return 'y'
  const dx = Math.abs((A.x + A.w / 2) - (B.x + B.w / 2)), dy = Math.abs((A.y + A.h / 2) - (B.y + B.h / 2))
  return dx >= dy ? 'x' : 'y'
}

/** Pick the Dimension tool (the tool pill): `keep` — a double-click — leaves it on after each dimension until Esc; a single
 *  pick places one, then Select (CLAUDE.md Rule 9). */
export function pickDimTool(store, keep = false) {
  store.getState().setActiveTool(DIM_TOOL)
  useDimTool.setState({ a: null, b: null, hover: null, keep: !!keep })
}
/** A click of the Dimension tool at world `w`: the first end, the second, then where the line goes — the dimension added (one
 *  undo), and back to Select with it selected (unless kept). H, CP: canvas2/hitTest and columnPick. → the new id or null. */
export function dimToolClick(store, w, zoom, H, CP, TOOLS_SELECT = 'select') {
  const st = store.getState(), gs = st.gridSize || 40, t = useDimTool.getState()
  if (!t.a) { useDimTool.setState({ a: endAt(st.objects, st.layers, w, zoom, gs, H, CP) }); return null }
  if (!t.b) { useDimTool.setState({ b: endAt(st.objects, st.layers, w, zoom, gs, H, CP) }); return null }
  const axis = axisOf(st.objects, t.a, t.b, gs)
  const before = new Set(st.objects.map(o => o.id))
  st.addObject({ type: DIM_TYPE, a: t.a, b: t.b, axis, x: w.x, y: w.y, width: 0, height: 0, layerId: 'notes' })
  const made = store.getState().objects.find(o => !before.has(o.id))
  const keep = !!t.keep
  useDimTool.setState({ a: null, b: null, hover: null })
  if (!keep) { store.getState().setActiveTool(TOOLS_SELECT); if (made) store.getState().selectObject(made.id, false) }
  return made ? made.id : null
}
/** Esc in the Dimension tool: a dimension half picked goes; nothing picked — the tool ends. → true when it cancelled a pick. */
export function dimToolEsc() {
  const t = useDimTool.getState()
  if (t.a || t.b) { useDimTool.setState({ a: null, b: null, hover: null }); return true }
  return false
}
