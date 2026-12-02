// pushbackElevation.js — (pb-round 5; pb-round2 2; pb-round3 1–4) THE PUSH-BACK ELEVATION: one rack's front view and side
// view as one pure layout of drawing primitives in the beam racks' elevation style (utils/elevationDrawing.js: its items —
// rect, line, poly, polygon, text — its paper palette, line weights and label sizes, laid out in label units u = fontPx /
// 9.4, its SVG writer `itemSVG`). Drawn by the Elevations tab (one view at a time, Front | Side), by the card's Elevation
// panel (both, side by side, with the install heights) and on its own PDF sheet (both + the install table), so none of
// them differs.
//
// LABELS NEVER SIT ON THE DRAWING: heights on the left (each beam's height from the floor, the frame height), the top of
// load on the right, widths and depths below, every one a gap from the rack; one level's labels kept apart from the next.
// The building is drawn (the dashed ceiling, the max load line and its yellow band) and SAID in the caption under the view,
// never as a label on it; a problem is said ONCE above the drawing ("Above the ceiling" …) and its pallets are outlined red.
//
// HEIGHTS (pb-round3 2): level 1's beam at the first beam height, then each level its own gap (`gapsIn`, the card's "Gap to
// level 2" …); a rack saved with one level spacing reads equal gaps (the same beam heights). Every height typed snaps to
// the hole pitch (`holePitchIn`, 2 in).
// INSTALL HEIGHTS (pb-round3 3): the rails rise toward the back (`risePerFtIn`, 1/2 in per ft): each beam at each frame line
// — the front, each joint between frames, the rear — is the front height + the rise × its distance from the front,
// rounded to the nearest hole; a typed cell (`installIn` { "<level>:<column>": in }) wins until reset. The side view draws
// the rails from exactly these heights; the top of load is the highest (the rear) beam + the pallet.
import { laneSpec, snapHole, HOLE_PITCH_IN, RISE_PER_FT_IN } from './laneEngine'
import { ftInDash, ELEV_PALETTE as P, CARD_FONT_PX } from '../utils/elevationDrawing'

/** The rails rise toward the back about this much (in per ft) on a rack without its own (`risePerFtIn`). */
export const PB_SLOPE_IN_PER_FT = RISE_PER_FT_IN
/** A cart: a thin grey plate (in) under each pallet but the front one, as drawn (a fixed size). */
export const PB_CART_IN = 2
/** A pallet needs this much lift clearance (in) over its height in its opening. */
export const PB_LIFT_IN = 4
const SPRINKLER_CLEARANCE_IN = 18
const FONT = "'Plus Jakarta Sans', system-ui, sans-serif"
const prime = (s) => String(s).replace(/'/g, '′').replace(/"/g, '″')
const L = (v) => prime(ftInDash(v))
const r3 = (v) => Math.round(v * 1000) / 1000
/** An inch fraction to the nearest 1/16: 0.5 → 1/2″, 0.4375 → 7/16″, 1.25 → 1-1/4″. */
export function fracIn(v) {
  const n = Math.round(v * 16), w = Math.floor(n / 16), f = n - w * 16
  if (!f) return `${w}″`
  let a = f, b = 16; while (a % 2 === 0) { a /= 2; b /= 2 }
  return `${w ? w + '-' : ''}${a}/${b}″`
}

const levelsOf = (s, levels) => Math.max(1, Math.round(levels ?? s.levels))
/** The FRONT beam heights (in, to the top of each beam), level 1 up: the first beam height, then each level's own gap. */
export function pbBeams(s, levels) {
  const V = levelsOf(s, levels), g = s.gapsIn || [], out = [s.firstIn]
  for (let k = 1; k < V; k++) out.push(out[k - 1] + (g[k - 1] ?? g[g.length - 1] ?? s.spacingIn))
  return out
}
/** The frames front to rear, as built: [{ pallets, depthIn, x (from the front, in) }] and the joints [{ x, w }]. */
export function pbFrames(s) {
  const out = [], joints = []
  let x = 0
  ;[...s.frames].reverse().forEach((k, i, all) => {
    const d = k * s.stationIn
    out.push({ pallets: k, depthIn: d, x })
    x += d
    if (i < all.length - 1) { joints.push({ x, w: s.spacerIn }); x += s.spacerIn }
  })
  return { frames: out, joints, depthIn: x }
}
/** The frame lines the install heights are given at: Front, each Joint (its middle), Rear → [{ key, label, x }]. */
export function pbColumns(s) {
  const { joints, depthIn } = pbFrames(s)
  return [{ key: 'front', label: 'Front', x: 0 }, ...joints.map((j, i) => ({ key: 'j' + (i + 1), label: joints.length > 1 ? `Joint ${i + 1}` : 'Joint', x: j.x + j.w / 2 })), { key: 'rear', label: 'Rear', x: depthIn }]
}
/** THE INSTALL HEIGHTS: { cols, rows: [{ k, cells: [{ key, auto, value, typed }] }] (level 1 first), pitch, rise (per ft),
 *  riseTotal (level 1, rear less front), depthIn }. Front: the level's own height; the rest rounded to the nearest hole. */
export function pbInstall(s, levels) {
  const cols = pbColumns(s), beams = pbBeams(s, levels), pitch = s.holePitchIn ?? HOLE_PITCH_IN, rise = s.risePerFtIn ?? RISE_PER_FT_IN, typed = s.installIn || {}
  const rows = beams.map((h, k) => ({
    k, cells: cols.map(c => {
      const auto = c.key === 'front' ? h : snapHole(h + rise * (c.x / 12), pitch)
      const t = typed[`${k}:${c.key}`], ok = Number.isFinite(Number(t)) && Number(t) >= 0
      return { key: c.key, auto: r3(auto), value: r3(ok ? Number(t) : auto), typed: ok }
    }),
  }))
  const d = pbFrames(s).depthIn, riseTotal = rows.length ? r3(rows[0].cells[cols.length - 1].value - rows[0].cells[0].value) : 0
  return { cols, rows, pitch, rise, riseTotal, depthIn: d }
}
/** The install note: "rounded to the 2″ hole pitch · rise 7″ over 17′-10″ (about 1/2″ per ft)". */
export function pbInstallNote(ins) {
  const rate = ins.depthIn > 0 ? ins.riseTotal / (ins.depthIn / 12) : 0
  return `rounded to the ${fracIn(ins.pitch)} hole pitch · rise ${fracIn(ins.riseTotal)} over ${L(ins.depthIn)} (about ${fracIn(rate)} per ft)`
}
/** The top of load (in): the highest beam of the top level (the rear, the rails rising) + the pallet height. */
export function pbTopPallet(s, levels) {
  const ins = pbInstall(s, levels), top = ins.rows[ins.rows.length - 1]
  return Math.max(...top.cells.map(c => c.value)) + s.palletHIn
}
/** Every opening too low for its pallet — the gap less the beam under the pallet height plus the lift clearance — at any
 *  frame line: [{ k (the level the pallet stands on, 0 up), col (the frame line), open, need }] (the tightest per level). */
export function pbFitIssues(s, levels) {
  const ins = pbInstall(s, levels), need = s.palletHIn + PB_LIFT_IN, out = []
  for (let k = 0; k + 1 < ins.rows.length; k++) {
    let worst = null
    ins.cols.forEach((c, i) => { const open = r3(ins.rows[k + 1].cells[i].value - ins.rows[k].cells[i].value - s.beamHIn); if (open < need - 1e-6 && (!worst || open < worst.open)) worst = { k, col: c.label, open, need } })
    if (worst) out.push(worst)
  }
  return out
}
/** Do all the pallets fit their openings? */
export const pbFits = (s, levels) => pbFitIssues(s, levels).length === 0
/** The top load against the building (`building`: { clearHeightIn, sprinklerIn, assumed }) → 'clear' | 'sprinkler' | null. */
export function pbTopIssue(s, levels, building, clearanceIn = SPRINKLER_CLEARANCE_IN) {
  if (!building || building.assumed) return null
  const z = pbTopPallet(s, levels)
  if (building.clearHeightIn > 0 && z > building.clearHeightIn + 1e-6) return 'clear'
  if (building.sprinklerIn > 0 && z > building.sprinklerIn - clearanceIn + 1e-6) return 'sprinkler'
  return null
}

/** The drawing of push-back `o`: { items (px), w, h (the box), s (px per in), u, beams, install, topIn, topIssue, fit,
 *  frames, joints, widthIn, depthIn, heightIn, message, bottom }. opts: gridSize, levels (as counted), box ({ w, h } px),
 *  fontPx (the label size — the beam elevation's), building, sprinklerClearanceIn, view ('front' | 'side' | 'both'), scale
 *  (px per in: fixed, not fitted). A label a click may type over carries `edit` ({ kind: 'level', k } | { kind: 'frame' }). */
export function pbElevationLayout(o, { gridSize = 40, levels, box = { w: 760, h: 420 }, fontPx = CARD_FONT_PX, building = null, sprinklerClearanceIn = SPRINKLER_CLEARANCE_IN, view = 'both', scale = null } = {}) {
  const s = laneSpec(o, gridSize), u = fontPx / 9.4, fs = 10 * u
  const beams = pbBeams(s, levels), V = beams.length, ins = pbInstall(s, levels), topIn = pbTopPallet(s, levels)
  const W = s.lanes * s.laneWIn + (s.lanes + 1) * s.postIn
  const { frames, joints, depthIn: D } = pbFrames(s)
  const bClear = building?.clearHeightIn > 0 ? building.clearHeightIn : null, bSpr = building?.sprinklerIn > 0 ? building.sprinklerIn : null
  const ceilS = bClear || bSpr || null
  const maxLoadS = ceilS ? (bSpr || bClear) - sprinklerClearanceIn : null
  const topIssue = pbTopIssue(s, levels, building, sprinklerClearanceIn)
  const fit = pbFitIssues(s, levels)
  const overMax = (z) => !building?.assumed && maxLoadS != null && z + s.palletHIn > maxLoadS + 1e-6
  const badLevel = (k) => fit.some(f => f.k === k) || (k === V - 1 && !!topIssue) || overMax(Math.max(...ins.rows[k].cells.map(c => c.value)))
  const message = [topIssue === 'clear' ? 'Above the ceiling' : topIssue === 'sprinkler' ? `Within ${sprinklerClearanceIn}″ of sprinklers` : null,
    ...fit.map(f => `Level ${f.k + 1} pallets don't fit (${L(f.open)} open at the ${f.col.toLowerCase()}, needs ${L(f.need)})`)].filter(Boolean).join(' · ')
  const H = Math.max(s.heightIn, topIn + PB_CART_IN, ceilS || 0, maxLoadS || 0)
  const showF = view !== 'side', showS = view !== 'front'
  // the margins (px, in label units): the labels' room round each view, a gap from the rack
  const fL = 76 * u, fR = 30 * u, sLm = 56 * u, sRm = 30 * u, G = 26 * u, mT = 40 * u, mB = 140 * u
  const bands = [showF && { kind: 'front', wIn: W, l: fL, r: fR }, showS && { kind: 'side', wIn: D, l: sLm, r: sRm }].filter(Boolean)
  const fixedW = bands.reduce((a, b) => a + b.l + b.r, 0) + (bands.length - 1) * G, inW = bands.reduce((a, b) => a + b.wIn, 0)
  const fit0 = Math.min((box.w - fixedW) / inW, (box.h - mT - mB) / H)
  const sc = scale && scale > 0 ? scale : Math.max(0.01, fit0)
  const cw = fixedW + inW * sc, ch = mT + H * sc + mB
  const ox = Math.max(0, (box.w - cw) / 2), oy = Math.max(0, Math.min((box.h - ch) / 2, 12 * u))   // anchored near the top
  const floorY = oy + mT + H * sc
  let cx = ox
  const at = {}
  for (const b of bands) { at[b.kind] = { x0: cx + b.l, floor: floorY }; cx += b.l + b.wIn * sc + b.r + G }
  const items = []
  const push = (i) => { items.push(i); return i }
  const rect = (x, y, w, h, o2) => push({ t: 'rect', x, y, w, h, ...o2 })
  const line = (x1, y1, x2, y2, o2 = {}) => push({ t: 'line', x1, y1, x2, y2, stroke: o2.stroke || P.blue, sw: o2.sw || 1, ...o2 })
  const text = (x, y, str, o2 = {}) => { const size = o2.size || fs; return push({ t: 'text', x, y, s: str, size, fill: o2.fill || P.blue, anchor: o2.anchor || 'middle', font: FONT, halo: Math.max(1.5, size * 0.45), haloColor: '#FFFFFF', weight: o2.weight ?? 600, ...(o2.rot ? { rot: o2.rot } : {}), tag: o2.tag, ...(o2.edit ? { edit: o2.edit } : {}) }) }
  const tw = (str, size = fs) => String(str).length * size * 0.56
  const beamPx = Math.max(2.5, s.beamHIn * sc), postPx = Math.max(2.5, s.postIn * sc)
  const view0 = (v) => ({ X: (x) => v.x0 + x * sc, Y: (z) => v.floor - z * sc })
  // a horizontal dimension at y (below the floor): its line and ticks; its label over the middle, else the short form, else
  // just past its end on the open side; never on another label (`taken`: the row's label boxes)
  const dimH = (x1, x2, y, label, { tag, short = null, under = null, side = 'left', taken = [] } = {}) => {
    line(x1, y, x2, y); for (const x of [x1, x2]) line(x, y - 5 * u, x, y + 5 * u)
    const tryAt = (x, str, anchor) => {
      const w = tw(str), a = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x, b = { a, z: a + w }
      if (taken.some(t => b.a < t.z + 4 * u && t.a < b.z + 4 * u)) return false
      taken.push(b); text(x, y - 4 * u, str, { anchor, tag }); return true
    }
    if (tw(label) + 8 * u <= x2 - x1 && tryAt((x1 + x2) / 2, label, 'middle')) return
    if (short && tw(short) + 6 * u <= x2 - x1 && tryAt((x1 + x2) / 2, short, 'middle')) { if (under && tw(under, 9 * u) + 4 * u <= x2 - x1) text((x1 + x2) / 2, y + 12 * u, under, { tag: tag + '-under', size: 9 * u, weight: 500 }); return }
    if (side === 'right') tryAt(x2 + 6 * u, label, 'start'); else tryAt(x1 - 6 * u, label, 'end')
  }
  // each beam's height from the floor up a chain left of the view (clickable: `edit`), never on the label below
  const chainV = (V2, x, zs, tag) => {
    line(x, V2.Y(0), x, V2.Y(zs[zs.length - 1]))
    for (const z of [0, ...zs]) line(x - 5 * u, V2.Y(z), x + 5 * u, V2.Y(z))
    let last = Infinity
    zs.forEach((z, k) => {
      const y = Math.min(V2.Y(z) + 3.5 * u, last - 12 * u)
      text(x - 7 * u, y, L(z), { anchor: 'end', tag, edit: { kind: 'level', k } })
      last = y
    })
  }
  // an overall height: a vertical dimension at x, its label turned along it (on the side away from the rack)
  const dimV = (V2, x, z, label, side, tag, edit) => {
    line(x, V2.Y(0), x, V2.Y(z)); for (const zz of [0, z]) line(x - 5 * u, V2.Y(zz), x + 5 * u, V2.Y(zz))
    text(x + (side === 'left' ? -5 * u : 12 * u), (V2.Y(0) + V2.Y(z)) / 2, label, { rot: -90, tag, edit })
  }
  // the building: the dashed ceiling, the band, the max load line — no labels (the caption says them)
  const shell = (V2, x0, x1) => {
    if (!ceilS) return
    const yC = V2.Y(ceilS), yM = V2.Y(maxLoadS)
    rect(x0, Math.min(yC, yM), x1 - x0, Math.abs(yM - yC), { fill: P.band, opacity: 0.22, tag: 'band' })
    line(x0, yC, x1, yC, { stroke: P.ceil, sw: 1.2, dash: '6 4', tag: 'clear' })
    line(x0, yM, x1, yM, { stroke: P.maxLine, sw: 1.2, dash: '5 3', tag: 'max-load' })
  }
  const ceilWords = ceilS ? (building?.assumed ? `Ceiling ${Math.round(ceilS / 12)} ft (assumed)` : `Ceiling ${L(ceilS)}`) + ` · max load ${L(maxLoadS)}${bSpr ? ` (${sprinklerClearanceIn}″ below sprinklers)` : ''}` : 'Clear height not set'
  const ground = (x0, x1, y) => {
    line(x0, y, x1, y, { stroke: P.ink, sw: 2.5 })
    for (let x = x0 + 14 * u; x <= x1; x += 14 * u) line(x, y, x - 7 * u, y + 7 * u, { stroke: P.hatch, sw: 1 })
  }
  const pallet = (x, yBottom, w, bad, tag) => {
    const h = s.palletHIn * sc, deck = Math.min(Math.max(2, 4 * sc), h)
    rect(x, yBottom - h, w, h - deck, { fill: P.load, stroke: bad ? P.red : P.loadEdge, sw: bad ? 1.6 : 1, tag })
    rect(x, yBottom - deck, w, deck, { fill: P.deck, stroke: bad ? P.red : undefined, sw: bad ? 1.6 : undefined, tag: tag + '-deck' })
  }
  const topY = floorY - Math.max(s.heightIn, topIn) * sc   // the rack's top (its frame or its top load)

  /* ── FRONT VIEW (x from the left post's outside) ── */
  if (showF) {
    const F = view0(at.front), x0 = F.X(0), x1 = F.X(W)
    shell(F, x0 - 10 * u, x1 + 10 * u)
    ground(x0 - 14 * u, x1 + 14 * u, floorY)
    for (let i = 0; i <= s.lanes; i++) rect(F.X(i * (s.laneWIn + s.postIn)), F.Y(s.heightIn), postPx, s.heightIn * sc, { fill: P.up, tag: 'pb-front-upright' })
    beams.forEach((z, k) => {
      for (let i = 0; i < s.lanes; i++) {
        const a = i * (s.laneWIn + s.postIn) + s.postIn
        if (z > 0) rect(F.X(a), F.Y(z), s.laneWIn * sc, beamPx, { fill: P.up, tag: 'pb-front-beam' })
        pallet(F.X(a + s.clearIn), F.Y(z), s.palletWIn * sc, badLevel(k), 'pb-front-pallet')
      }
    })
    const taken1 = [], taken2 = []
    dimH(F.X(s.postIn), F.X(s.postIn + s.clearIn), floorY + 24 * u, L(s.clearIn) + ' clear', { tag: 'pb-dim-clear', taken: taken1 })
    dimH(F.X(s.postIn), F.X(s.postIn + s.laneWIn), floorY + 58 * u, 'Lane ' + L(s.laneWIn), { tag: 'pb-dim-lane', side: 'right', taken: taken2 })
    dimH(x0, x1, floorY + 78 * u, L(W), { tag: 'pb-dim-width' })
    chainV(F, x0 - 12 * u, beams, 'pb-beam-height')
    dimV(F, x0 - 60 * u, s.heightIn, `Frame ${L(s.heightIn)}`, 'left', 'pb-frame-height', { kind: 'frame' })
    dimV(F, x1 + 12 * u, topIn, `Top of load ${L(topIn)}`, 'right', 'pb-top-load')
    const mid = (x0 + x1) / 2
    text(mid, floorY + 102 * u, 'FRONT VIEW · LOAD · PICK face', { fill: P.ink, weight: 700, tag: 'pb-title-front' })
    text(mid, floorY + 116 * u, ceilWords, { fill: P.words, weight: 400, size: 9 * u, tag: 'pb-ceiling-caption' })
    text(mid, floorY + 129 * u, `Pallet ${L(s.palletDIn)} × ${L(s.palletWIn)} × ${L(s.palletHIn)} · beam ${L(s.beamHIn)}`, { fill: P.words, weight: 400, size: 9 * u, tag: 'pb-pallet-size' })
  }

  /* ── SIDE VIEW (x from the LOAD · PICK face, toward the back) ── */
  if (showS) {
    const Sd = view0(at.side), x0 = Sd.X(0), x1 = Sd.X(D)
    shell(Sd, x0 - 10 * u, x1 + 10 * u)
    ground(x0 - 14 * u, x1 + 14 * u, floorY)
    // the install height at x (in): along each level's rail, straight between its frame lines
    const colX = ins.cols.map(c => c.x)
    const railAt = (k, x) => {
      const v = ins.rows[k].cells.map(c => c.value)
      for (let i = 0; i + 1 < colX.length; i++) if (x <= colX[i + 1] + 1e-9) { const t = colX[i + 1] > colX[i] ? (x - colX[i]) / (colX[i + 1] - colX[i]) : 0; return v[i] + (v[i + 1] - v[i]) * Math.max(0, Math.min(1, t)) }
      return v[v.length - 1]
    }
    // frames: a post at each end, light bracing between; the row spacer gap at each joint
    const posts = []
    for (const f of frames) {
      for (const px of [f.x, f.x + f.depthIn - s.postIn]) { rect(Sd.X(px), Sd.Y(s.heightIn), postPx, s.heightIn * sc, { fill: P.up, tag: 'pb-side-upright' }); posts.push(px) }
      const a = Sd.X(f.x + s.postIn), b = Sd.X(f.x + f.depthIn - s.postIn), step = Math.max(24, Math.min(60, f.depthIn))
      for (let z = 6, up = true; z + step / 2 < s.heightIn; z += step / 2, up = !up) line(up ? a : b, Sd.Y(z), up ? b : a, Sd.Y(z + step / 2), { stroke: '#B9BDB6', sw: 0.8, tag: 'pb-brace' })
    }
    for (const j of joints) {
      const n = Math.max(1, s.spacersPerJoint)
      for (let k = 1; k <= n; k++) { const z = (s.heightIn * k) / (n + 1); rect(Sd.X(j.x), Sd.Y(z + 1), j.w * sc, Math.max(1.5, 2 * sc), { fill: P.up, tag: 'pb-spacer' }) }
    }
    beams.forEach((_, k) => {
      // the beams seen end-on: a small dark square at each post, at the beam's height there
      for (const px of posts) { const z = railAt(k, px + s.postIn / 2); if (z > 0) rect(Sd.X(px), Sd.Y(z), postPx, beamPx, { fill: P.ink, tag: 'pb-side-beam' }) }
      // one rail per level through its install heights
      push({ t: 'poly', points: ins.cols.map((c, i) => [Sd.X(c.x), Sd.Y(ins.rows[k].cells[i].value)]), stroke: P.ink, sw: 1.4, tag: 'pb-rail' })
      // the pallets on the rail; under each but the front one its cart, a thin grey plate
      let i = 0
      for (const f of frames) for (let q = 0; q < f.pallets; q++, i++) {
        const px = f.x + q * s.stationIn + (s.stationIn - s.palletDIn) / 2, base = railAt(k, px + s.palletDIn / 2)
        if (i > 0) rect(Sd.X(px + 2), Sd.Y(base + PB_CART_IN), (s.palletDIn - 4) * sc, Math.max(1.5, PB_CART_IN * sc), { fill: '#A7ACA5', tag: 'pb-cart' })
        pallet(Sd.X(px), Sd.Y(base + (i > 0 ? PB_CART_IN : 0)), s.palletDIn * sc, badLevel(k), 'pb-side-pallet')
      }
    })
    // LOAD · PICK: an arrow into the rack at its front, over the rack
    const ya = topY - 10 * u
    push({ t: 'polygon', points: [[x0 + 2 * u, ya + 7 * u], [x0 - 2 * u, ya + 1 * u], [x0 + 6 * u, ya + 1 * u]], fill: P.blue, tag: 'pb-face-arrow' })
    line(x0 + 2 * u, ya - 6 * u, x0 + 2 * u, ya + 1 * u, { stroke: P.blue, sw: 1.2, tag: 'pb-face-arrow' })
    text(x0 + 9 * u, ya - 1 * u, 'LOAD · PICK', { anchor: 'start', fill: P.blue, weight: 600, size: 9 * u, tag: 'pb-face-word' })
    const taken1 = [], taken2 = []
    frames.forEach((f, i) => dimH(Sd.X(f.x), Sd.X(f.x + f.depthIn), floorY + 24 * u, `${L(f.depthIn)} · ${f.pallets} deep`, { tag: 'pb-dim-frame', short: L(f.depthIn), under: `${f.pallets} deep`, side: i === 0 ? 'left' : 'right', taken: taken1 }))
    for (const j of joints) dimH(Sd.X(j.x), Sd.X(j.x + j.w), floorY + 58 * u, `Spacer ${L(j.w)}`, { tag: 'pb-dim-spacer', side: 'right', taken: taken2 })
    dimH(x0, x1, floorY + 78 * u, L(D), { tag: 'pb-dim-depth' })
    chainV(Sd, x0 - 12 * u, beams, 'pb-beam-height-side')
    dimV(Sd, x1 + 12 * u, topIn, `Top of load ${L(topIn)}`, 'right', 'pb-top-load-side')
    const mid = (x0 + x1) / 2
    text(mid, floorY + 102 * u, 'SIDE VIEW · along a lane', { fill: P.ink, weight: 700, tag: 'pb-title-side' })
    text(mid, floorY + 116 * u, ceilWords, { fill: P.words, weight: 400, size: 9 * u, tag: 'pb-ceiling-caption' })
    text(mid, floorY + 129 * u, `Rails rise ${fracIn(s.risePerFtIn ?? RISE_PER_FT_IN)} per ft toward the back`, { fill: P.words, weight: 400, size: 9 * u, tag: 'pb-slope-note' })
  }
  // a problem: said ONCE, above the drawing
  if (message) text(ox + cw / 2, oy + 12 * u, message, { fill: P.red, weight: 600, tag: 'pb-message' })
  return { items, w: box.w, h: box.h, s: sc, u, beams, install: ins, topIn, topIssue, fit, frames, joints, widthIn: W, depthIn: D, heightIn: s.heightIn, spec: s, message, bottom: oy + ch }
}

/** (pb-round3 2, 3) An edit of a push-back's heights → its object patch (laneChange's fields), or null when it can't be:
 *  { kind: 'level', k } — level k's beam to `v` (snapped to the hole pitch): level 1 is the first beam height; above it,
 *  its gap from the level below changes and every level above moves with it, keeping its own gap (the column grid's rule);
 *  { kind: 'gap', k } — the gap to level k + 1 (k ≥ 1) to `v`, snapped; { kind: 'frame' } — the frame height (typed);
 *  { kind: 'cell', k, col } — an install height typed over (snapped), `v` null: back to the worked one. */
export function pbEditPatch(o, edit, v, gridSize = 40) {
  const s = laneSpec(o, gridSize), pitch = s.holePitchIn ?? HOLE_PITCH_IN
  if (edit.kind === 'frame') return v > 0 ? { heightIn: v } : null
  if (edit.kind === 'cell') {
    const key = `${edit.k}:${edit.col}`, next = { ...(s.installIn || {}) }
    if (v == null) delete next[key]; else if (v >= 0) next[key] = snapHole(v, pitch); else return null
    return { installIn: next }
  }
  if (!(v >= 0)) return null
  const h = snapHole(v, pitch), beams = pbBeams(s), gaps = [...(s.gapsIn || [])]
  if (edit.kind === 'level' && edit.k === 0) return { firstIn: h }
  const k = edit.kind === 'gap' ? edit.k : edit.k
  const gap = edit.kind === 'gap' ? h : h - beams[k - 1]
  if (!(gap > 0) || k - 1 >= gaps.length) return null
  gaps[k - 1] = gap
  return { gapsIn: gaps }
}
