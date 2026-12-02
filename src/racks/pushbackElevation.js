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
import { unitsNow } from '../utils/units'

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
const GLYPH = { '1/2': '½', '1/4': '¼', '3/4': '¾', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' }
export function fracIn(v, step = 16) {
  const n = Math.round(v * step), w = Math.floor(n / step), f = n - w * step
  if (!f) return `${w}″`
  let a = f, b = step; while (a % 2 === 0) { a /= 2; b /= 2 }
  const g = GLYPH[`${a}/${b}`]
  return g ? `${w || ''}${g}″` : `${w ? w + '-' : ''}${a}/${b}″`
}
/** An install height as the table says it: plain inches (128″), or the project's units in Metric. */
export const pbInch = (v) => (unitsNow().metric ? L(v) : `${r3(v)}″`)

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
  return `Rounded to the ${fracIn(ins.pitch)} hole pitch · rise ${fracIn(ins.riseTotal)} over ${L(ins.depthIn)} (about ${fracIn(rate, 8)} per ft)`   // (the mockup's words; the rate to the 1/8)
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

/** The drawing of push-back `o` (pb-round3 — design/pb-elevation-install.png): { items (px), w, h (the box), s (px per in), u,
 *  beams, install, topIn, topIssue, fit, frames, joints, widthIn, depthIn, heightIn, message, bottom }. opts: gridSize, levels
 *  (as counted), box ({ w, h } px), fontPx (the label size — the beam elevation's), building, sprinklerClearanceIn, view
 *  ('front' | 'side' | 'both'), scale (px per in: fixed, not fitted). A label a click may type over carries `edit`
 *  ({ kind: 'level', k: 0 } level 1's height | { kind: 'gap', k } the gap to level k + 1 | { kind: 'frame' }).
 *  FRONT VIEW: the frame height and, beside the posts, a chain of heights — level 1's, then each gap — all turned along their
 *  lines on the left; the top of load on the right (red when it tops the ceiling); the lane and the overall width below;
 *  "FRONT VIEW · LOAD · PICK face" and "Pallet 48 × 40 × 54 in · beam 4 in · - - - ceiling 13′-0″" under it.
 *  SIDE VIEW: "LOAD · PICK →" over its front; the frame height on the left; each frame's depth with its pallets deep and the
 *  overall depth below; "SIDE VIEW · along a lane" and "Spacer 6″ between frames · carts under back pallets" under it. */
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
  // a problem said ONCE above the drawing, in short (Check gives the numbers): one line, or one line each when it won't fit across
  const msgParts = [topIssue === 'clear' ? 'Above the ceiling' : topIssue === 'sprinkler' ? `Within ${sprinklerClearanceIn}″ of sprinklers` : null,
    ...fit.map(f => `Level ${f.k + 1} pallets don't fit`)].filter(Boolean)
  const message = msgParts.join(' · ')
  const H = Math.max(s.heightIn, topIn + PB_CART_IN, ceilS || 0, maxLoadS || 0)
  const showF = view !== 'side', showS = view !== 'front'
  // the margins (px, in label units): the labels' room round each view, a gap from the rack
  const fL = 52 * u, fR = 34 * u, sLm = 34 * u, sRm = 12 * u, G = 30 * u, mT = (34 + 13 * Math.max(0, msgParts.length - 1)) * u, mB = 100 * u
  const bands = [showF && { kind: 'front', wIn: W, l: fL, r: fR }, showS && { kind: 'side', wIn: D, l: sLm, r: sRm }].filter(Boolean)
  const fixedW = bands.reduce((a, b) => a + b.l + b.r, 0) + (bands.length - 1) * G, inW = bands.reduce((a, b) => a + b.wIn, 0)
  const fit0 = Math.min((box.w - fixedW) / inW, (box.h - mT - mB) / H)
  const sc = scale && scale > 0 ? scale : Math.max(0.01, fit0)
  const cw = fixedW + inW * sc, ch = mT + H * sc + mB
  const ox = Math.max(0, (box.w - cw) / 2), oy = Math.max(0, Math.min((box.h - ch) / 2, 8 * u))   // anchored near the top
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
  const inch = (v) => (unitsNow().metric ? L(v) : `${r3(v)}`)   // a size in the caption: plain inches, or the project's units
  // a horizontal dimension at y under the floor: its line and ticks, its label UNDER it (centred, or from its start); the
  // short form when the full one would run into a neighbour (`taken`)
  const dimH = (x1, x2, y, label, { tag, short = null, anchor = 'middle', taken = [] } = {}) => {
    line(x1, y, x2, y); for (const x of [x1, x2]) line(x, y - 5 * u, x, y + 5 * u)
    const place = (str) => {
      const w = tw(str), xa = anchor === 'start' ? x1 : (x1 + x2) / 2, a = anchor === 'start' ? xa : xa - w / 2, b = { a, z: a + w }
      if (taken.some(t => b.a < t.z + 6 * u && t.a < b.z + 6 * u)) return false
      taken.push(b); text(xa, y + 13 * u, str, { anchor, tag }); return true
    }
    if (!place(label) && short) place(short)
  }
  // a vertical dimension at x from z0 to z1 (in): its line and ticks; its label turned along it, left of the line
  const dimV = (V2, x, z0, z1, label, { tag, edit, color = P.blue, side = 'left' } = {}) => {
    line(x, V2.Y(z0), x, V2.Y(z1), { stroke: color }); for (const z of [z0, z1]) line(x - 5 * u, V2.Y(z), x + 5 * u, V2.Y(z), { stroke: color })
    text(x + (side === 'left' ? -4 * u : 11 * u), (V2.Y(z0) + V2.Y(z1)) / 2, label, { rot: -90, tag, edit, fill: color })
  }
  // the building: the band, the dashed ceiling, the max load line — no labels (the caption says the ceiling)
  const shell = (V2, x0, x1) => {
    if (!ceilS) return
    const yC = V2.Y(ceilS), yM = V2.Y(maxLoadS)
    rect(x0, Math.min(yC, yM), x1 - x0, Math.abs(yM - yC), { fill: P.band, opacity: 0.35, tag: 'band' })
    line(x0, yC, x1, yC, { stroke: P.ceil, sw: 1.1, dash: '5 4', tag: 'clear' })
    line(x0, yM, x1, yM, { stroke: P.maxLine, sw: 0.8, dash: '3 3', opacity: 0.6, tag: 'max-load' })
  }
  const ceilWords = ceilS ? `- - - ceiling ${building?.assumed ? Math.round(ceilS / 12) + ' ft (assumed)' : L(ceilS)}` : null
  const ground = (x0, x1, y) => line(x0, y, x1, y, { stroke: P.up, sw: 2.5, tag: 'ground' })
  const pallet = (x, yBottom, w, bad, tag) => {
    const h = s.palletHIn * sc
    rect(x, yBottom - h, w, h, { fill: bad ? P.misfit : P.load, stroke: bad ? P.red : P.loadEdge, sw: bad ? 1.4 : 1, tag })
  }
  const topY = floorY - Math.max(s.heightIn, topIn) * sc   // the rack's top (its frame or its top load)
  const sayMessage = (mid, room, y0) => {
    const lines = tw(message) <= room ? [message] : msgParts
    lines.forEach((m, i) => text(mid, y0 - (lines.length - 1 - i) * 13 * u, m, { fill: P.red, weight: 700, tag: 'pb-message' }))
  }

  /* ── FRONT VIEW (x from the left post's outside) ── */
  if (showF) {
    const F = view0(at.front), x0 = F.X(0), x1 = F.X(W)
    shell(F, x0 - 4 * u, x1 + 8 * u)
    ground(x0 - 4 * u, x1 + 4 * u, floorY)
    for (let i = 0; i <= s.lanes; i++) rect(F.X(i * (s.laneWIn + s.postIn)), F.Y(s.heightIn), postPx, s.heightIn * sc, { fill: P.up, tag: 'pb-front-upright' })
    beams.forEach((z, k) => {
      for (let i = 0; i < s.lanes; i++) {
        const a = i * (s.laneWIn + s.postIn) + s.postIn
        if (z > 0) rect(F.X(a), F.Y(z), s.laneWIn * sc, beamPx, { fill: P.up, tag: 'pb-front-beam' })
        pallet(F.X(a + s.clearIn), F.Y(z) - (z > 0 ? 0 : 0), s.palletWIn * sc, badLevel(k), 'pb-front-pallet')
      }
    })
    // left: the frame height; beside the posts the chain — level 1's height, then each gap (each typed by a click)
    dimV(F, x0 - 36 * u, 0, s.heightIn, `Frame ${L(s.heightIn)}`, { tag: 'pb-frame-height', edit: { kind: 'frame' } })
    const cxh = x0 - 12 * u
    beams.forEach((z, k) => {
      const z0 = k ? beams[k - 1] : 0
      dimV(F, cxh, z0, z, L(z - z0), { tag: k ? 'pb-gap' : 'pb-level1', edit: k ? { kind: 'gap', k } : { kind: 'level', k: 0 } })
    })
    // right: the top of load — red when it tops the ceiling or the sprinkler line
    dimV(F, x1 + 16 * u, 0, topIn, `Top of load ${L(topIn)}`, { tag: 'pb-top-load', side: 'right', color: topIssue ? P.red : P.blue })
    const taken = []
    dimH(F.X(s.postIn), F.X(s.postIn + s.laneWIn), floorY + 16 * u, `Lane ${L(s.laneWIn)}`, { tag: 'pb-dim-lane', anchor: 'start', taken })
    dimH(x0, x1, floorY + 42 * u, L(W), { tag: 'pb-dim-width' })
    const mid = (x0 + x1) / 2
    text(mid, floorY + 76 * u, 'FRONT VIEW · LOAD · PICK face', { fill: P.ink, weight: 700, tag: 'pb-title-front' })
    text(mid, floorY + 90 * u, [`Pallet ${inch(s.palletDIn)} × ${inch(s.palletWIn)} × ${inch(s.palletHIn)}${unitsNow().metric ? '' : ' in'}`, `beam ${unitsNow().metric ? L(s.beamHIn) : s.beamHIn + ' in'}`, ceilWords].filter(Boolean).join(' · '), { fill: P.words, weight: 400, size: 9 * u, tag: 'pb-caption-front' })
    if (message) sayMessage(mid, x1 - x0 + fL + fR, topY - 7 * u)
  }

  /* ── SIDE VIEW (x from the LOAD · PICK face, toward the back) ── */
  if (showS) {
    const Sd = view0(at.side), x0 = Sd.X(0), x1 = Sd.X(D)
    shell(Sd, x0 - 4 * u, x1 + 4 * u)
    ground(x0 - 4 * u, x1 + 4 * u, floorY)
    const colX = ins.cols.map(c => c.x)
    const railAt = (k, x) => {
      const v = ins.rows[k].cells.map(c => c.value)
      for (let i = 0; i + 1 < colX.length; i++) if (x <= colX[i + 1] + 1e-9) { const t = colX[i + 1] > colX[i] ? (x - colX[i]) / (colX[i + 1] - colX[i]) : 0; return v[i] + (v[i + 1] - v[i]) * Math.max(0, Math.min(1, t)) }
      return v[v.length - 1]
    }
    // frames: a post at each end and light bracing; the row spacer gap at each joint
    const posts = []
    for (const f of frames) {
      for (const px of [f.x, f.x + f.depthIn - s.postIn]) { rect(Sd.X(px), Sd.Y(s.heightIn), postPx, s.heightIn * sc, { fill: P.up, tag: 'pb-side-upright' }); posts.push(px) }
      const a = Sd.X(f.x + s.postIn), b = Sd.X(f.x + f.depthIn - s.postIn)
      line(a, Sd.Y(4), b, Sd.Y(Math.min(s.heightIn * 0.33, f.depthIn * 0.5)), { stroke: '#C9CCC5', sw: 0.8, tag: 'pb-brace' })
    }
    for (const j of joints) {
      const n = Math.max(1, s.spacersPerJoint)
      for (let k = 1; k <= n; k++) { const z = (s.heightIn * k) / (n + 1); rect(Sd.X(j.x), Sd.Y(z + 1), j.w * sc, Math.max(1.5, 2 * sc), { fill: P.up, tag: 'pb-spacer' }) }
    }
    beams.forEach((_, k) => {
      // one rail per level through its install heights, rising to the back
      push({ t: 'poly', points: ins.cols.map((c, i) => [Sd.X(c.x), Sd.Y(ins.rows[k].cells[i].value)]), stroke: P.up, sw: 2, tag: 'pb-rail' })
      // the beams seen end-on: a small dark square at each post, at the beam's height there
      for (const px of posts) { const z = railAt(k, px + s.postIn / 2); rect(Sd.X(px) - 1, Sd.Y(z) - 1, postPx + 2, beamPx + 1, { fill: P.ink, tag: 'pb-side-beam' }) }
      // the pallets on the rail: the front one on it, each one behind on its cart (a thin grey plate)
      let i = 0
      for (const f of frames) for (let q = 0; q < f.pallets; q++, i++) {
        const px = f.x + q * s.stationIn + (s.stationIn - s.palletDIn) / 2, base = railAt(k, px + s.palletDIn / 2)
        if (i > 0) rect(Sd.X(px + 2), Sd.Y(base + PB_CART_IN), (s.palletDIn - 4) * sc, Math.max(1.5, PB_CART_IN * sc), { fill: '#9AA29C', tag: 'pb-cart' })
        pallet(Sd.X(px), Sd.Y(base + (i > 0 ? PB_CART_IN : 0)), s.palletDIn * sc, badLevel(k), 'pb-side-pallet')
      }
    })
    // LOAD · PICK → over the front, off the drawing
    text(x0, topY - 7 * u, 'LOAD · PICK →', { anchor: 'start', fill: P.ink, weight: 700, tag: 'pb-face-word' })
    if (message && !showF) sayMessage((x0 + x1) / 2, x1 - x0 + sLm + sRm, topY - 21 * u)
    // left: the frame height (typed by a click); below: each frame's depth with its pallets deep, the overall depth
    dimV(Sd, x0 - 14 * u, 0, s.heightIn, `Frame ${L(s.heightIn)}`, { tag: 'pb-frame-height-side', edit: { kind: 'frame' } })
    const taken = []
    frames.forEach(f => dimH(Sd.X(f.x), Sd.X(f.x + f.depthIn), floorY + 16 * u, `${L(f.depthIn)} · ${f.pallets} deep`, { tag: 'pb-dim-frame', short: `${f.pallets} deep`, taken }))
    dimH(x0, x1, floorY + 42 * u, `${L(D)} overall`, { tag: 'pb-dim-depth', short: L(D) })
    const mid = (x0 + x1) / 2
    text(mid, floorY + 76 * u, 'SIDE VIEW · along a lane', { fill: P.ink, weight: 700, tag: 'pb-title-side' })
    text(mid, floorY + 90 * u, `${joints.length ? `Spacer ${L(s.spacerIn)} between frames` : 'One frame'} · carts under back pallets`, { fill: P.words, weight: 400, size: 9 * u, tag: 'pb-caption-side' })
  }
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
