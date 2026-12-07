// columnGrid.js — a column grid as the card types it (col-grid round; STUDIO.md §7a Columns).
//
// The grid object is unchanged (its first column's centre x, y and the spacings between its gridlines, spacingX /
// spacingY — expandColumnGrid), so every saved grid loads exactly as it was. The card reads it as an X / Y spacing (its
// first spacing) and an X / Y offset: the building's outline (its outer wall line) to the first gridline — 0 puts the
// first gridline on the wall, as Generate does. Typed, the grid is laid again: gridlines from the offset at the spacing
// up to the far wall; the last bay is whatever is left to it. Columns are drawn at every crossing inside the building's
// outline — an L's open corner skipped, its gridline kept (generate/columnCheck.js expandColumnGrid). A building grown
// gets columns at the same spacing on the side it grew; a shrink drops the gridlines left outside (utils/buildingResize.js).

import { buildingOutline } from './floorGeom'

const E = 0.5

/** The grid's gridlines (world px): { xs, ys } — its first column's centre on, then each spacing. */
export function gridLines(cg) {
  const line = (o, sp) => { const v = [o]; for (const s of sp || []) v.push(v[v.length - 1] + s); return v }
  return { xs: line(cg.x, cg.spacingX), ys: line(cg.y, cg.spacingY) }
}
/** (dealer-fixes-a 3) `patch` for grid `cg` with its deleted columns (removedCols) on the gridlines they were on: the same number
 *  of lines — the same lines, wherever they moved to; lines added or taken away — the line nearest where each was (none
 *  within half a bay: the column's line is gone, and the deletion with it). */
export function keepRemoved(cg, patch) {
  if (!patch || !(cg?.removedCols?.length || cg?.emptyCols?.length || (cg?.colSizes && Object.keys(cg.colSizes).length))) return patch
  const a = gridLines(cg), b = gridLines({ ...cg, ...patch })
  const at = (was, now) => (i) => {
    if (was.length === now.length) return i
    let k = -1
    now.forEach((v, n) => { if (k < 0 || Math.abs(v - was[i]) < Math.abs(now[k] - was[i])) k = n })
    if (k < 0) return null
    const bay = Math.min(...[now[k] - now[k - 1], now[k + 1] - now[k]].filter(v => v > 0), Infinity)
    return Math.abs(now[k] - was[i]) < bay / 2 ? k : null
  }
  const ix = at(a.xs, b.xs), iy = at(a.ys, b.ys), out = new Set()
  const move = (k) => { const [i, j] = k.split(',').map(Number), p = ix(i), q = iy(j); return p != null && q != null ? p + ',' + q : null }
  for (const k of cg.removedCols || []) { const m = move(k); if (m) out.add(m) }
  // (round 4) the spots that were never columns, and the columns of their own size, kept on their lines the same way
  const empty = new Set(); for (const k of cg.emptyCols || []) { const m = move(k); if (m) empty.add(m) }
  const sizes = {}; for (const [k, v] of Object.entries(cg.colSizes || {})) { const m = move(k); if (m) sizes[m] = v }
  return { ...patch, removedCols: [...out], ...(cg.emptyCols ? { emptyCols: [...empty] } : {}), ...(cg.colSizes ? { colSizes: sizes } : {}) }
}
/** Per wall of building `fp` (buildingOutline's edges, in order): the depth (px, across that wall) of the columns standing
 *  on it — a gridline on the wall with a gridline across it within the wall's length — 0 for a wall without columns
 *  (wall-columns round: Generate and Fill lay out from the columns' face there). Null when no wall carries columns. */
export function wallColumnDepths(fp, objects, gs = 40) {
  const P = buildingOutline(fp), n = P.length
  const grids = (objects || []).filter(o => o?.type === 'column_grid' && !o.single && o.showGrid !== false && gridBuilding(objects, o)?.id === fp.id)
  if (!grids.length) return null
  const out = P.map((a, i) => {
    const b = P[(i + 1) % n], v = Math.abs(a.x - b.x) <= 0.5
    let d = 0
    for (const g of grids) {
      const { xs, ys } = gridLines(g)
      const on = v ? xs.some(x => Math.abs(x - a.x) < 0.5) && ys.some(y => y >= Math.min(a.y, b.y) - 0.5 && y <= Math.max(a.y, b.y) + 0.5)
        : ys.some(y => Math.abs(y - a.y) < 0.5) && xs.some(x => x >= Math.min(a.x, b.x) - 0.5 && x <= Math.max(a.x, b.x) + 0.5)
      if (on) d = Math.max(d, v ? (g.columnW || gs) : (g.columnH || gs))
    }
    return d
  })
  return out.some(d => d > 0) ? out : null
}

/** The building a grid belongs to: its parent, else the first building. */
export const gridBuilding = (objects, cg) => (objects || []).find(o => o.id === cg?.parentId && /^fp_/.test(o.type || '')) || (objects || []).find(o => /^fp_/.test(o.type || '')) || null
const extent = (fp) => { const p = buildingOutline(fp); return { x0: Math.min(...p.map(q => q.x)), x1: Math.max(...p.map(q => q.x)), y0: Math.min(...p.map(q => q.y)), y1: Math.max(...p.map(q => q.y)) } }

/** Is (x, y) inside polygon `poly` ({x, y}[]) or on its outline (within `tol`)? */
export function inOutline(poly, x, y, tol = 1) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  if (inside) return true
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy
    const t = L ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L)) : 0
    if (Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)) <= tol) return true
  }
  return false
}

/** The grid as the card reads it (ft; in for the column): { spX, spY, offX, offY, wIn, dIn }. */
export function gridParams(cg, fp, gs = 40) {
  const ex = fp ? extent(fp) : { x0: cg.x, y0: cg.y }
  const w = cg.columnW || gs, d = cg.columnH || gs
  return { spX: (cg.spacingX?.[0] ?? 0) / gs, spY: (cg.spacingY?.[0] ?? 0) / gs, offX: (cg.x - ex.x0) / gs, offY: (cg.y - ex.y0) / gs, wIn: (w / gs) * 12, dIn: (d / gs) * 12 }
}
/** (col-bubbles round) Columns on the walls: does any of grid `cg`'s gridlines lie on its building's outline (its
 *  extent's walls)? The card's and the dialog's Yes / No — read from the saved lines, so a grid loads as it was. */
export function onWalls(cg, fp) {
  if (!fp) return true
  const ex = extent(fp), { xs, ys } = gridLines(cg)
  return xs.some(x => Math.abs(x - ex.x0) < 0.5 || Math.abs(x - ex.x1) < 0.5) || ys.some(y => Math.abs(y - ex.y0) < 0.5 || Math.abs(y - ex.y1) < 0.5)
}
/** Is a spacing list uneven (a line moved by hand — the card shows Varies)? */
export const varies = (sp) => Array.isArray(sp) && sp.some(s => Math.abs(s - sp[0]) > 0.5)
/** Grid `cg`'s spacing on `axis` uneven — the last bay left out when its line is on the far wall (Yes: that bay is the
 *  remainder, not a line moved; col-bubbles fix). */
export function unevenAxis(cg, fp, axis) {
  const sp = (axis === 'x' ? cg.spacingX : cg.spacingY) || []
  if (!fp || !sp.length) return varies(sp)
  const ex = extent(fp), ls = axis === 'x' ? gridLines(cg).xs : gridLines(cg).ys, far = axis === 'x' ? ex.x1 : ex.y1
  return varies(Math.abs(ls[ls.length - 1] - far) < 0.5 ? sp.slice(0, -1) : sp)
}
/** Gridlines centred between `lo` and `hi` at `step`: as many as leave an end bay of at least half a step on each side,
 *  the two end bays equal — none on a wall (Columns on the walls: No). One line in the middle when a step is longer. */
function centredLines(lo, hi, step) {
  const L = hi - lo
  if (!(step > 0) || !(L > 0)) return [lo + L / 2]
  const k = Math.max(1, Math.floor(L / step + 1e-9)), e = (L - (k - 1) * step) / 2
  return Array.from({ length: k }, (_, i) => lo + e + i * step)
}
/** The update that lays grid `cg` from spacing and Columns on the walls (col-bubbles round — the dialog and the card):
 *  `p` { spX, spY (ft), walls (Yes: lines from the near walls at the spacing, out to the far walls; No: centred, equal
 *  end bays, no line on a wall), wIn, dIn }. */
export function layGrid(cg, fp, p, gs = 40) { return keepRemoved(cg, layGridOf(cg, fp, p, gs)) }
function layGridOf(cg, fp, p, gs) {
  if (p.walls && fp) {
    // Yes: a line on all four walls — from the near walls at the spacing, the far walls' own line added, the last bay
    // before it the remainder (col-bubbles fix: was the near walls only), never under half a spacing (rule 1)
    const ex = extent(fp), xs = wallLines(ex.x0, p.spX * gs, ex.x1), ys = wallLines(ex.y0, p.spY * gs, ex.y1)
    return fromLines(xs, ys, p.wIn, p.dIn, gs)
  }
  if (p.walls || !fp) return gridUpdate(cg, fp, { ...p, offX: 0, offY: 0 }, gs)
  const ex = extent(fp), xs = centredLines(ex.x0, ex.x1, p.spX * gs), ys = centredLines(ex.y0, ex.y1, p.spY * gs)
  const w = (p.wIn / 12) * gs, d = (p.dIn / 12) * gs
  const spacingX = xs.slice(1).map((v, i) => v - xs[i]), spacingY = ys.slice(1).map((v, i) => v - ys[i])
  return { x: xs[0], y: ys[0], spacingX, spacingY, columnW: w, columnH: d, colSizeIn: Math.round(p.wIn), width: spacingX.reduce((t, s) => t + s, 0) + w, height: spacingY.reduce((t, s) => t + s, 0) + d }
}
/** The walls of grid `cg` along `axis` (world px): its building's outline, or its own end lines without a building. */
function wallsOf(cg, fp, axis, ls) {
  const X = axis === 'x', ex = fp ? extent(fp) : null
  return ex ? { w0: X ? ex.x0 : ex.y0, w1: X ? ex.x1 : ex.y1 } : { w0: -Infinity, w1: Infinity, own: { w0: ls[0], w1: ls[ls.length - 1] } }
}
const farHeld = (ls, j, w1) => j < ls.length - 1 && Math.abs(ls[ls.length - 1] - w1) < 0.5
/** Column grid rule 3 (one rule for a bay typed on the chain and a line, bubble or column dragged): line `j` of `ls` moved
 *  by `d` — it and every line beyond it, their bays kept; a line on the far wall `w1` stays (unless it is the line moved),
 *  the last bay taking the difference. */
export function shiftFrom(ls, j, d, w1) {
  const held = farHeld(ls, j, w1)
  return ls.map((v, k) => (k >= j && !(held && k === ls.length - 1) ? v + d : v))
}
/** The moves `d` shiftFrom may make keeping every line inside the walls and every bay at least `room` (a column's
 *  width): { lo, hi } — a drag stops at them. */
export function shiftRange(ls, j, w0, w1, room) {
  const held = farHeld(ls, j, w1), last = held ? ls.length - 2 : ls.length - 1
  return {
    lo: j > 0 ? ls[j - 1] + room - ls[j] : w0 - ls[j],
    hi: held ? ls[ls.length - 1] - room - ls[last] : w1 - ls[last],
  }
}
/** The axis patch for line positions `ls` (world px). */
function axisPatch(cg, axis, ls, gs = 40) {
  const X = axis === 'x', sp = ls.slice(1).map((v, i) => v - ls[i]), size = X ? (cg.columnW || gs) : (cg.columnH || gs)
  return X ? { x: ls[0], spacingX: sp, width: sp.reduce((t, s) => t + s, 0) + size } : { y: ls[0], spacingY: sp, height: sp.reduce((t, s) => t + s, 0) + size }
}
/** (col-bubbles round; column grid rule 3) A value of the dimension chain typed: the segment from `lo` to `hi` (world px
 *  along `axis`; a wall or a gridline at each end) made `lenPx` long. A bay (or the first, wall-to-line one) moves the
 *  gridline at its far end and every line beyond it with it — their bays kept, the last bay (to the far wall, or to its
 *  line) taking the difference; the last bay itself moves the last inside line. → { patch } or { error } (a line past a
 *  wall, a bay zero or less). */
/* (dealer-fixes-a, round 2) `mode` 'line' (This line): only the line at the bay's far end moves — the last bay's, the line at its near
   end; 'after' (All after): as above. */
export function chainEdit(cg, fp, axis, lo, hi, lenPx, gs = 40, mode = 'after') {
  const ls = axis === 'x' ? gridLines(cg).xs : gridLines(cg).ys
  const W = wallsOf(cg, fp, axis, ls), { w0, w1 } = W.own || W
  if (!(lenPx > 0)) return { error: 'A bay must be longer than zero.' }
  const at = (v) => ls.findIndex(q => Math.abs(q - v) < 0.5)
  const n = ls.length, onFar = n > 1 && Math.abs(ls[n - 1] - w1) < 0.5
  let next
  if (Math.abs(hi - w1) < 0.5 && (onFar || at(hi) < 0) && ls.length) {
    // the last bay (to the far wall, or to the far wall's line): the line at its near end moves
    const k = at(lo)
    if (k < 0 || (onFar && k === n - 1)) return { error: 'That value is not a bay of this grid.' }
    next = [...ls]; next[k] = hi - lenPx
  } else {
    const j = at(hi)
    if (j < 0) return { error: 'That value is not a bay of this grid.' }
    if (mode === 'line') { next = [...ls]; next[j] = lo + lenPx } else next = shiftFrom(ls, j, lenPx - (hi - lo), w1)
  }
  if (next.some(v => v < w0 - 0.5 || v > w1 + 0.5)) return { error: 'A gridline would pass the wall — not changed.' }
  if (next.some((v, i) => i > 0 && v - next[i - 1] <= 0.5)) return { error: 'A bay would be zero or less — not changed.' }
  return { patch: axisPatch(cg, axis, next, gs) }
}
/** (column grid rule 3) A drag: line `i` on `axis` of grid `cg` (as the drag found it) taken to `pos` (world px) — it and
 *  every line beyond it move together, their bays kept, a far-wall line held, the last bay absorbing; on whole inches from
 *  where it was, and stopped at the limit (a line at the wall, a bay a column wide) rather than refused. */
/* (dealer-fixes-a, round 2) `mode` 'line' (This line): that line alone, between its two neighbours (a bay a column wide) or the wall. */
export function dragChain(cg, fp, axis, i, pos, gs = 40, mode = 'after') {
  const ls = axis === 'x' ? gridLines(cg).xs : gridLines(cg).ys
  const { w0, w1 } = wallsOf(cg, fp, axis, ls), inch = gs / 12, room = (axis === 'x' ? cg.columnW : cg.columnH) || gs
  const r = mode === 'line' ? { lo: (i > 0 ? ls[i - 1] + room : w0) - ls[i], hi: (i < ls.length - 1 ? ls[i + 1] - room : w1) - ls[i] } : shiftRange(ls, i, w0, w1, room)
  const d = r.lo > r.hi ? 0 : Math.min(Math.max(Math.round((pos - ls[i]) / inch) * inch, r.lo), r.hi)
  return axisPatch(cg, axis, mode === 'line' ? ls.map((v, k) => (k === i ? v + d : v)) : shiftFrom(ls, i, d, w1), gs)
}
const withFar = (ls, far) => (ls.length && Math.abs(ls[ls.length - 1] - far) > 0.5 ? [...ls, far] : ls)
/** Column grid rule 1 (Yes): a line on both walls, the inside lines at the spacing from the near wall; an end bay that
 *  would be under half a spacing takes the last inside line away instead (122.5 ft at 40: 40, 40, 42.5 — no 2.5 ft
 *  sliver), so the end bay is between half and one and a half spacings. */
export function wallLines(lo, step, hi) {
  const ls = withFar(axisLines(lo, step, hi), hi)
  if (step > 0 && ls.length >= 3 && hi - ls[ls.length - 2] < step / 2 - E) ls.splice(ls.length - 2, 1)
  return ls
}
/** The grid fields from its line positions (world px) and its column size (in). */
function fromLines(xs, ys, wIn, dIn, gs = 40) {
  const w = (wIn / 12) * gs, d = (dIn / 12) * gs
  const spacingX = xs.slice(1).map((v, i) => v - xs[i]), spacingY = ys.slice(1).map((v, i) => v - ys[i])
  return { x: xs[0], y: ys[0], spacingX, spacingY, columnW: w, columnH: d, colSizeIn: Math.round(wIn), width: spacingX.reduce((t, s) => t + s, 0) + w, height: spacingY.reduce((t, s) => t + s, 0) + d }
}
/** (col-bubbles fix) The card's Columns on the walls switched: only the wall lines added (Yes — a line on every wall
 *  without one, both ends of each axis) or taken away (No — every line lying on a wall); every inside line stays exactly
 *  where it is — never moved, never centred (centring is the Place column grid dialog's No only). */
export function setWallLines(cg, fp, on, gs = 40) {
  const ex = extent(fp), { xs, ys } = gridLines(cg)
  const onW = (v, a, b) => Math.abs(v - a) < 0.5 || Math.abs(v - b) < 0.5
  const fix = (ls, a, b) => {
    const inside = ls.filter(v => !onW(v, a, b))
    return on ? [a, ...inside, b] : (inside.length ? inside : ls)
  }
  const nx = fix(xs, ex.x0, ex.x1), ny = fix(ys, ex.y0, ex.y1)
  return keepRemoved(cg, fromLines(nx, ny, ((cg.columnW || gs) / gs) * 12, ((cg.columnH || gs) / gs) * 12, gs))
}
/** (col-bubbles fix) A spacing typed in the card: that axis laid again at it — Yes: from the near wall to the far wall,
 *  a line on both; No: from the grid's first line, every line short of the far wall (none on a wall) — no centring. */
export function respaceAxis(cg, fp, axis, spPx, walls, gs = 40) {
  const X = axis === 'x', ex = extent(fp), lo = X ? ex.x0 : ex.y0, hi = X ? ex.x1 : ex.y1
  const cur = X ? gridLines(cg).xs : gridLines(cg).ys
  let ls
  if (walls) ls = wallLines(lo, spPx, hi)                                          // rule 1: no end sliver
  else { const start = cur.find(v => v > lo + 0.5) ?? cur[0]; ls = axisLines(start, spPx, hi).filter(v => v < hi - 0.5); if (!ls.length) ls = [start] }
  const sp = ls.slice(1).map((v, i) => v - ls[i]), size = X ? (cg.columnW || gs) : (cg.columnH || gs)
  return keepRemoved(cg, X ? { x: ls[0], spacingX: sp, width: sp.reduce((t, s) => t + s, 0) + size } : { y: ls[0], spacingY: sp, height: sp.reduce((t, s) => t + s, 0) + size })
}
/** A column size change only (the card's Width / Depth): the lines stay exactly where they are. */
export function sizeGrid(cg, wIn, dIn, gs = 40) {
  const w = (wIn / 12) * gs, d = (dIn / 12) * gs
  return { columnW: w, columnH: d, colSizeIn: Math.round(wIn), width: (cg.spacingX || []).reduce((t, s) => t + s, 0) + w, height: (cg.spacingY || []).reduce((t, s) => t + s, 0) + d }
}
/** Gridlines from `start` at `step` up to `end` (the far wall, a line on it kept): world px. */
function axisLines(start, step, end) {
  if (!(step > 0)) return start <= end + E ? [start] : []
  const out = []
  for (let v = start; v <= end + E && out.length < 500; v += step) out.push(v)
  return out
}
/** The update that lays grid `cg` again from `p` (gridParams' fields; ft, in) in building `fp`. */
export function gridUpdate(cg, fp, p, gs = 40) {
  const ex = fp ? extent(fp) : { x0: cg.x, y0: cg.y, x1: cg.x + (cg.width || 0), y1: cg.y + (cg.height || 0) }
  const xs = axisLines(ex.x0 + p.offX * gs, p.spX * gs, ex.x1), ys = axisLines(ex.y0 + p.offY * gs, p.spY * gs, ex.y1)
  const w = (p.wIn / 12) * gs, d = (p.dIn / 12) * gs
  const x = xs.length ? xs[0] : ex.x0 + p.offX * gs, y = ys.length ? ys[0] : ex.y0 + p.offY * gs
  const spacingX = xs.slice(1).map((v, i) => v - xs[i]), spacingY = ys.slice(1).map((v, i) => v - ys[i])
  return { x, y, spacingX, spacingY, columnW: w, columnH: d, colSizeIn: Math.round(p.wIn), width: spacingX.reduce((t, s) => t + s, 0) + w, height: spacingY.reduce((t, s) => t + s, 0) + d }
}
/** A gridline's name: A, B … Z, AA … across; 1, 2 … down. */
export const lineName = (i, axis) => {
  if (axis === 'y') return String(i + 1)
  let s = '', n = i
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1 } while (n >= 0)
  return s
}
/** The card's Result: { count (columns drawn — inside the building), xs, ys (gridline counts), range ('A–J · 1–5'),
 *  lastX, lastY (ft: the last gridline to the far wall; the last gridline on that wall: the last two's bay), none (no column inside: the warning) }. */
export function gridResult(cg, objects, gs = 40, expand) {
  const fp = gridBuilding(objects, cg), { xs, ys } = gridLines(cg), ex = fp ? extent(fp) : null
  const count = expand ? expand(cg, gs, objects).length : xs.length * ys.length
  const range = xs.length && ys.length ? `${lineName(0, 'x')}–${lineName(xs.length - 1, 'x')} · ${lineName(0, 'y')}–${lineName(ys.length - 1, 'y')}` : '—'
  // the last bay: the last gridline to the far wall — or, the last gridline on the far wall, the bay between the last two
  const last = (vs, far) => { const n = vs.length, rest = far - vs[n - 1]; return rest <= E && n > 1 ? vs[n - 1] - vs[n - 2] : Math.max(0, rest) }
  return { count, nx: xs.length, ny: ys.length, range, lastX: ex ? last(xs, ex.x1) / gs : null, lastY: ex ? last(ys, ex.y1) / gs : null, none: count === 0 }
}
/** Grid `cg` after its building grew from `before` to `after`: gridlines added at the grid's spacing on each side the
 *  building came out on (the near side: before its first; the far side: after its last), every gridline already there
 *  where it was. → the update, or null (nothing to add). */
export function growGrid(cg, before, after, gs = 40) {
  const a = extent(before), b = extent(after), { xs, ys } = gridLines(cg)
  const spX = cg.spacingX?.length ? cg.spacingX[cg.spacingX.length - 1] : 0, spY = cg.spacingY?.length ? cg.spacingY[cg.spacingY.length - 1] : 0
  const sx0 = cg.spacingX?.length ? cg.spacingX[0] : 0, sy0 = cg.spacingY?.length ? cg.spacingY[0] : 0
  const nx = [...xs], ny = [...ys]
  if (spX > 0 && b.x1 > a.x1 + E) for (let v = nx[nx.length - 1] + spX; v <= b.x1 + E; v += spX) nx.push(v)
  if (sx0 > 0 && b.x0 < a.x0 - E) for (let v = nx[0] - sx0; v >= b.x0 - E; v -= sx0) nx.unshift(v)
  if (spY > 0 && b.y1 > a.y1 + E) for (let v = ny[ny.length - 1] + spY; v <= b.y1 + E; v += spY) ny.push(v)
  if (sy0 > 0 && b.y0 < a.y0 - E) for (let v = ny[0] - sy0; v >= b.y0 - E; v -= sy0) ny.unshift(v)
  if (nx.length === xs.length && ny.length === ys.length) return null
  const spacingX = nx.slice(1).map((v, i) => v - nx[i]), spacingY = ny.slice(1).map((v, i) => v - ny[i])
  const w = cg.columnW || gs, d = cg.columnH || gs
  return keepRemoved(cg, { x: nx[0], y: ny[0], spacingX, spacingY, width: spacingX.reduce((t, s) => t + s, 0) + w, height: spacingY.reduce((t, s) => t + s, 0) + d })
}
