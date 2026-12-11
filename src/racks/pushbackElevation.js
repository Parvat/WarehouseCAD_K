// pushbackElevation.js — (pb-round 5; pb-round2 2; pb-round3 1–4) THE PUSH-BACK ELEVATION: one rack's front view and side
// view as one pure layout of drawing primitives in the beam racks' elevation style (utils/elevationDrawing.js: its items —
// rect, line, poly, polygon, text — its paper palette, line weights and label sizes, laid out in label units u = fontPx /
// 9.4, its SVG writer `itemSVG`). Drawn by the Elevations tab (one view at a time, Front | Side), by the card's Elevation
// panel (both, side by side, with the install heights) and on its own PDF sheet (both + the install table), so none of
// them differs.
//
// LABELS NEVER SIT ON THE DRAWING: heights on the left (each beam's height from the floor, the frame height), the top of
// load on the right, widths and depths below, every one a gap from the rack; one level's labels kept apart from the next.
// (pb-round7 2) The building is drawn exactly as the beam racks' is (utils/elevationDrawing.js ceilingKit): the Ceiling label and
// dashed line, the max load height's band and label, the free height over the top of load; a top load over it: its pallets red,
// said on them. A level that doesn't fit is said once above the drawing.
//
// HEIGHTS (pb-round3 2): level 1's beam at the first beam height, then each level its own gap (`gapsIn`, the card's "Gap to
// level 2" …); a rack saved with one level spacing reads equal gaps (the same beam heights). Every height typed snaps to
// the hole pitch (`holePitchIn`, 2 in).
// INSTALL HEIGHTS (pb-round3 3): the rails rise toward the back (`risePerFtIn`, 1/2 in per ft): each beam at each frame line
// — the front, each joint between frames, the rear — is the front height + the rise × its distance from the front,
// rounded to the nearest hole; a typed cell (`installIn` { "<level>:<column>": in }) wins until reset. The side view draws
// the rails from exactly these heights; the top of load is the highest (the rear) beam + the pallet.
import { laneSpec, snapHole, HOLE_PITCH_IN, RISE_PER_FT_IN, pbFitDeep } from './laneEngine'
import { chainSpans, chainTotal, chainUprights, postSpan, chainEdit } from './depthChain'   // (pb-round4)
import { ftInDash, ELEV_PALETTE as P, CARD_FONT_PX, ceilingKit, labelBox } from '../utils/elevationDrawing'
import { C as STYLE_C } from '../theme/style'   // (style-pass)
import { unitsNow } from '../utils/units'
import { ruleIn } from '../rules/checkRules'   // (rules) Lift clearance above the pallet
import { pbOverhangIn, overhangWords } from './pbOverhang'   // (pb-round6 2)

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
/** (pb-round4) The chain as built, front to rear (racks/depthChain.js): frames [{ depthIn, x (from the front, in), part }],
 *  the spacers as joints [{ x, w, part }], the mono-posts [{ x, part }], the depth. */
export function pbFrames(s) {
  const frames = [], joints = [], monos = []
  for (const sp of chainSpans(s.chain)) {
    if (sp.t === 'frame') frames.push({ depthIn: sp.in, x: sp.x0, part: sp.i, letters: sp.letters })
    else if (sp.t === 'spacer') joints.push({ x: sp.x0, w: sp.in, part: sp.i, auto: sp.auto })
    else monos.push({ x: sp.x0, part: sp.i, letters: sp.letters })
  }
  return { frames, joints, monos, depthIn: chainTotal(s.chain) }
}
/** (pb-round4 5) Every upright line, front to back: [{ letter, x (where it stands), side, a, b (its post, in from the front),
 *  cx (the post's centre), dx (from line A's centre — the rise's distance), beams (it carries beams) }]. */
export function pbLines(s) {
  const D = chainTotal(s.chain), ups = s.uprights || chainUprights(s.chain), off = new Set(s.beamsOff || [])
  const out = ups.map(u => { const p = postSpan(u, s.postIn, D); return { ...u, a: p.a, b: p.b, cx: (p.a + p.b) / 2, beams: !off.has(u.letter) } })
  const c0 = out.length ? out[0].cx : 0
  return out.map(l => ({ ...l, dx: r3(l.cx - c0) }))
}
/** The upright lines the install heights are given at — each one carrying beams: [{ key (its letter), label, x (from A) }]. */
export function pbColumns(s) {
  return pbLines(s).filter(l => l.beams).map(l => ({ key: l.letter, label: l.letter, x: l.dx }))
}
/** THE INSTALL HEIGHTS: { cols, rows: [{ k, cells: [{ key, auto, value, typed }] }] (level 1 first), pitch, rise (per ft),
 *  riseTotal (level 1, the last line less the first), depthIn }. Line A: the level's own height; each line behind it the
 *  front height + the rise × its distance from A, rounded to the nearest hole. A cell typed before the upright lines
 *  ("front", "rear") reads as the first and the last line. */
export function pbInstall(s, levels) {
  const cols = pbColumns(s), beams = pbBeams(s, levels), pitch = s.holePitchIn ?? HOLE_PITCH_IN, rise = s.risePerFtIn ?? RISE_PER_FT_IN, typed = s.installIn || {}
  const lines = pbLines(s), first = lines[0]?.letter, last = lines[lines.length - 1]?.letter
  const rows = beams.map((h, k) => ({
    k, cells: cols.map(c => {
      const auto = c.key === first ? h : snapHole(h + rise * (c.x / 12), pitch)
      const t = typed[`${k}:${c.key}`] ?? (c.key === first ? typed[`${k}:front`] : c.key === last ? typed[`${k}:rear`] : undefined)
      const ok = t != null && Number.isFinite(Number(t)) && Number(t) >= 0
      return { key: c.key, auto: r3(auto), value: r3(ok ? Number(t) : auto), typed: ok }
    }),
  }))
  const d = pbFrames(s).depthIn, riseTotal = rows.length && cols.length ? r3(rows[0].cells[cols.length - 1].value - rows[0].cells[0].value) : 0
  return { cols, rows, pitch, rise, riseTotal, depthIn: d, spanIn: cols.length ? cols[cols.length - 1].x : 0 }
}
/** The install note: "rounded to the 2″ hole pitch · rise 7″ over 17′-10″ (about 1/2″ per ft)". */
export function pbInstallNote(ins) {
  const span = ins.spanIn ?? ins.depthIn, rate = span > 0 ? ins.riseTotal / (span / 12) : 0
  return `Rounded to the ${fracIn(ins.pitch)} hole pitch · rise ${fracIn(ins.riseTotal)} over ${L(span)} (about ${fracIn(rate, 8)} per ft)`   // (the mockup's words; the rate to the 1/8)
}
/** The top of load (in): the highest beam of the top level (the rear, the rails rising) + the pallet height. */
export function pbTopPallet(s, levels) {
  const ins = pbInstall(s, levels), top = ins.rows[ins.rows.length - 1]
  return Math.max(...top.cells.map(c => c.value)) + s.palletHIn
}
/** Every opening too low for its pallet — the gap less the beam under the pallet height plus the lift clearance — at any
 *  frame line: [{ k (the level the pallet stands on, 0 up), col (the frame line), open, need }] (the tightest per level). */
export function pbFitIssues(s, levels) {
  const ins = pbInstall(s, levels), need = s.palletHIn + ruleIn('liftClear', PB_LIFT_IN), out = []   // (rules) Lift clearance typed: it
  for (let k = 0; k + 1 < ins.rows.length; k++) {
    let worst = null
    ins.cols.forEach((c, i) => { const open = r3(ins.rows[k + 1].cells[i].value - ins.rows[k].cells[i].value - s.beamHIn); if (open < need - 1e-6 && (!worst || open < worst.open)) worst = { k, col: c.label, open, need } })
    if (worst) {
      // (pb-round4 1) the fix: level k + 2 (and the levels above, keeping their gaps) raised to the next hole that fits
      const pitch = s.holePitchIn ?? HOLE_PITCH_IN, front = ins.rows[k + 1].cells[0]?.value ?? 0, more = need - worst.open
      worst.gap = r3(worst.open + s.beamHIn)
      worst.raiseTo = r3(pitch > 0 ? Math.ceil((front + more - 1e-6) / pitch) * pitch : front + more)
      out.push(worst)
    }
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

/** (pb-round7 2) Each label of `items` that may move (`moves`) put at the nearest spot clear of the rack (`solid`) and of every other
 *  label — along its own line first — inside its view's part of the sheet (`viewOf` → { left, right }). No clear spot: the one
 *  that covers least. In place. */
function settleLabels(items, solid, moves, box, viewOf) {
  const texts = items.filter(i => i.t === 'text' && i.s), solids = items.filter(solid).map(r => ({ x0: r.x, x1: r.x + r.w, y0: r.y, y1: r.y + r.h }))
  const placed = texts.filter(i => !moves(i)).map(labelBox)
  const over = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) - 0.5) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) - 0.5)
  for (const l of texts.filter(moves)) {
    const b0 = labelBox(l), v = viewOf(l), step = l.size * 0.5, cands = [{ dx: 0, dy: 0, c: 0 }]
    for (let a = -40; a <= 40; a++) for (let k = -6; k <= 6; k++) if (a || k) cands.push({ dx: k * step * 2, dy: a * step, c: Math.abs(a) + 8 * Math.abs(k) })
    cands.sort((p, q) => p.c - q.c)
    let best = null
    for (const p of cands) {
      const b = { x0: b0.x0 + p.dx, x1: b0.x1 + p.dx, y0: b0.y0 + p.dy, y1: b0.y1 + p.dy }
      if (p.c && (b.x0 < v.left || b.x1 > v.right || b.y0 < 0 || b.y1 > box.h)) continue
      if (!p.c && (b.x0 < v.left - 1 || b.x1 > v.right + 1 || b.y0 < -1 || b.y1 > box.h + 1)) continue
      let n = 0
      for (const q of placed) n += over(b, q)
      for (const q of solids) n += over(b, q)
      if (!best || n < best.n - 1e-6) best = { ...p, n }
      if (n === 0) break
    }
    if (best) { l.x += best.dx; l.y += best.dy }
    placed.push(labelBox(l))
  }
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
export function pbElevationLayout(o, { gridSize = 40, levels, box = { w: 760, h: 420 }, fontPx = CARD_FONT_PX, building = null, sprinklerClearanceIn = SPRINKLER_CLEARANCE_IN, view = 'both', scale = null, ceilFontPx = null } = {}) {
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
  // (pb-round4 1) a level that doesn't fit: said in one line above the drawing (Check gives the numbers); (pb-round7 2) a top
  // load too high is said on its pallets, as the beam racks' is
  const fitWords = fit.length === 1 ? `Level ${fit[0].k + 1} to ${fit[0].k + 2} doesn't fit` : fit.length ? `Levels ${fit.map(f => `${f.k + 1} to ${f.k + 2}`).join(', ')} don't fit` : null
  const message = fitWords || '', topWords = topIssue === 'clear' ? 'Above the ceiling' : topIssue === 'sprinkler' ? `Within ${sprinklerClearanceIn}″ of sprinklers` : null
  const H = Math.max(s.heightIn, topIn + PB_CART_IN, ceilS || 0, maxLoadS || 0)
  const showF = view !== 'side', showS = view !== 'front'
  const hang = pbOverhangIn(o, gridSize), hangWords = overhangWords(o, gridSize)   // (pb-round6 2) its pallets past the back
  // the margins (px, in label units): the labels' room round each view, a gap from the rack
  const fL = 92 * u, fR = 10 * u, sLm = 70 * u, sRm = 12 * u, G = 30 * u, mT = 34 * u, mB = 100 * u
  const bands = [showF && { kind: 'front', wIn: W, l: fL, r: fR }, showS && { kind: 'side', wIn: D + hang, l: sLm, r: sRm + (hang ? 18 * u : 0) }].filter(Boolean)
  const fixedW = bands.reduce((a, b) => a + b.l + b.r, 0) + (bands.length - 1) * G, inW = bands.reduce((a, b) => a + b.wIn, 0)
  const fit0 = Math.min((box.w - fixedW) / inW, (box.h - mT - mB) / H)
  const sc = scale && scale > 0 ? scale : Math.max(0.01, fit0)
  const cw = fixedW + inW * sc, ch = mT + H * sc + mB
  const ox = Math.max(0, (box.w - cw) / 2), oy = Math.max(0, Math.min((box.h - ch) / 2, 8 * u))   // anchored near the top
  const floorY = oy + mT + H * sc
  let cx = ox
  const at = {}
  // each view's part of the sheet (its ceiling lines, its labels): the sheet's halves meet midway between the views
  for (const [i, b] of bands.entries()) { const w = b.l + b.wIn * sc + b.r; at[b.kind] = { x0: cx + b.l, floor: floorY, left: i ? cx - G / 2 : 0, right: i + 1 < bands.length ? cx + w + G / 2 : box.w }; cx += w + G }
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
  const dimH = (x1, x2, y, label, { tag, short = null, anchor = 'middle', taken = [], edit = null } = {}) => {
    line(x1, y, x2, y); for (const x of [x1, x2]) line(x, y - 5 * u, x, y + 5 * u)
    const place = (str) => {
      const w = tw(str), xa = anchor === 'start' ? x1 : (x1 + x2) / 2, a = anchor === 'start' ? xa : xa - w / 2, b = { a, z: a + w }
      if (taken.some(t => b.a < t.z + 6 * u && t.a < b.z + 6 * u)) return false
      taken.push(b); text(xa, y + 13 * u, str, { anchor, tag, edit }); return true
    }
    if (!place(label) && short) place(short)
  }
  // a vertical dimension at x from z0 to z1 (in): its line and ticks; its label turned along it, left of the line
  const dimV = (V2, x, z0, z1, label, { tag, edit, color = P.blue, side = 'left' } = {}) => {
    line(x, V2.Y(z0), x, V2.Y(z1), { stroke: color }); for (const z of [z0, z1]) line(x - 5 * u, V2.Y(z), x + 5 * u, V2.Y(z), { stroke: color })
    text(x + (side === 'left' ? -4 * u : 11 * u), (V2.Y(z0) + V2.Y(z1)) / 2, label, { rot: -90, tag, edit, fill: color })
  }
  // (pb-round7 2) the building: the beam racks' own drawing (ceilingKit), at their label size
  const uC = (ceilFontPx ?? fontPx) / 9.4
  const kit = ceilingKit({ items, box, u: uC, sw: Math.max(0.8, (ceilFontPx ?? fontPx) / 11), building, sprinklerClearanceIn, ceilS, maxLoadS })
  const shell = (V2, v) => kit.shell(V2.Y, v.left ? v.left + 8 * uC : -8 * uC, v.right < box.w ? v.right - 8 * uC : box.w + 8 * uC, { left: v.left, right: v.right })
  // the words on the top level's pallets when its load is too high (as the beam racks')
  const sayTop = (x, yMid) => { if (topWords) kit.sText(x, yMid + 3.5 * uC, topWords, { anchor: 'middle', size: 9 * uC, fill: P.red, weight: 600, tag: 'misfit', pri: 1.5, fixed: true }) }
  // a line centred under (or over) the rack, kept inside its view's part of the sheet
  const inView = (v, x, str, size) => { const w = tw(str, size) / 2 + 2 * u; return v.right - v.left < 2 * w ? (v.left + v.right) / 2 : Math.max(v.left + w, Math.min(x, v.right - w)) }
  const ground = (x0, x1, y) => line(x0, y, x1, y, { stroke: P.up, sw: 2.5, tag: 'ground' })
  const pallet = (x, yBottom, w, bad, tag) => {
    const h = s.palletHIn * sc
    rect(x, yBottom - h, w, h, { fill: bad ? P.misfit : P.load, stroke: bad ? P.red : P.loadEdge, sw: bad ? 1.4 : 1, tag })
  }
  const topY = floorY - Math.max(s.heightIn, topIn) * sc   // the rack's top (its frame or its top load)
  const sayMessage = (mid, room, y0) => {
    const size = Math.max(7 * u, Math.min(fs, room / Math.max(1, String(message).length * 0.56)))   // one line: smaller when it won't fit across
    text(mid, y0, message, { fill: P.red, weight: 700, tag: 'pb-message', size })
  }

  /* ── FRONT VIEW (x from the left post's outside) ── */
  if (showF) {
    const F = view0(at.front), x0 = F.X(0), x1 = F.X(W)
    shell(F, at.front)
    ground(x0 - 4 * u, x1 + 4 * u, floorY)
    for (let i = 0; i <= s.lanes; i++) rect(F.X(i * (s.laneWIn + s.postIn)), F.Y(s.heightIn), postPx, s.heightIn * sc, { fill: P.up, tag: 'pb-front-upright' })
    beams.forEach((z, k) => {
      for (let i = 0; i < s.lanes; i++) {
        const a = i * (s.laneWIn + s.postIn) + s.postIn
        if (z > 0) rect(F.X(a), F.Y(z), s.laneWIn * sc, beamPx, { fill: STYLE_C.beam, tag: 'pb-front-beam' }   /* (style-pass; STYLE.md §1 beams) */)
        pallet(F.X(a + s.clearIn), F.Y(z) - (z > 0 ? 0 : 0), s.palletWIn * sc, badLevel(k), 'pb-front-pallet')
      }
    })
    // left: the frame height; beside the posts the chain — level 1's height, then each gap (each typed by a click)
    const capF = [`Pallet ${inch(s.palletDIn)} × ${inch(s.palletWIn)} × ${inch(s.palletHIn)}${unitsNow().metric ? '' : ' in'}`, `beam ${unitsNow().metric ? L(s.beamHIn) : s.beamHIn + ' in'}`].join(' · ')
    dimV(F, x0 - 36 * u, 0, s.heightIn, `Frame ${L(s.heightIn)}`, { tag: 'pb-frame-height', edit: { kind: 'frame' } })
    const cxh = x0 - 12 * u
    beams.forEach((z, k) => {
      const z0 = k ? beams[k - 1] : 0
      dimV(F, cxh, z0, z, L(z - z0), { tag: k ? 'pb-gap' : 'pb-level1', edit: k ? { kind: 'gap', k } : { kind: 'level', k: 0 } })
    })
    // far left, as the beam racks': the free height over the top load, the top of load
    kit.loadColumn({ xo: x0 - 62 * u, Y: F.Y, floor: floorY, zTop: topIn, toX: F.X(s.postIn + s.clearIn) })
    { const z = ins.rows[V - 1].cells[0]?.value ?? beams[V - 1]; sayTop((x0 + x1) / 2, F.Y(z + s.palletHIn / 2)) }
    const taken = []
    dimH(F.X(s.postIn), F.X(s.postIn + s.laneWIn), floorY + 16 * u, `Lane ${L(s.laneWIn)}`, { tag: 'pb-dim-lane', anchor: 'start', taken })
    dimH(x0, x1, floorY + 42 * u, L(W), { tag: 'pb-dim-width' })
    const mid = (x0 + x1) / 2
    text(inView(at.front, mid, 'FRONT VIEW · LOAD · PICK face', fs), floorY + 76 * u, 'FRONT VIEW · LOAD · PICK face', { fill: P.ink, weight: 700, tag: 'pb-title-front' })
    text(inView(at.front, mid, capF, 9 * u), floorY + 90 * u, capF, { fill: P.words, weight: 400, size: 9 * u, tag: 'pb-caption-front' })
    if (message) sayMessage(mid, x1 - x0 + fL + fR, topY - 7 * u)
  }

  /* ── SIDE VIEW (x from the LOAD · PICK face, toward the back) — (pb-round4 5, design/pb-depth-layout.png) the depth
     chain as built: frames with light bracing, spacers as ties between them, mono-posts as single posts, each upright
     lettered A, B, C … under the floor line; a beam end-on at every level of every line that carries beams, at its
     install height there, and one rail per level through those heights; the pallets on the rails, a cart under each but
     the front one. Each part's depth under the letters (a click types it), the overall depth under them. ── */
  if (showS) {
    const Sd = view0(at.side), x0 = Sd.X(0), x1 = Sd.X(D)
    shell(Sd, at.side)
    ground(x0 - 4 * u, Sd.X(D + hang) + 4 * u, floorY)
    const lines = pbLines(s), colX = ins.cols.map(c => c.x), c0 = lines.length ? lines[0].cx : 0
    const railAt = (k, x) => {   // x from A's centre
      const v = ins.rows[k].cells.map(c => c.value)
      if (!v.length) return beams[k]
      if (x <= colX[0]) return v[0]
      for (let i = 0; i + 1 < colX.length; i++) if (x <= colX[i + 1] + 1e-9) { const t = colX[i + 1] > colX[i] ? (x - colX[i]) / (colX[i + 1] - colX[i]) : 0; return v[i] + (v[i + 1] - v[i]) * Math.max(0, Math.min(1, t)) }
      return v[v.length - 1]
    }
    // the uprights: a post at each line, its letter under the floor
    for (const l of lines) {
      rect(Sd.X(l.a), Sd.Y(s.heightIn), Math.max(postPx, (l.b - l.a) * sc), s.heightIn * sc, { fill: P.up, tag: l.side === 'mono' ? 'pb-side-mono' : 'pb-side-upright' })
      text(Sd.X(l.cx), floorY + 14 * u, l.letter, { fill: P.blue, weight: 700, tag: 'pb-letter' })
    }
    // a frame's light bracing (a zig-zag between its two posts); a spacer's ties (spacers per joint, in the family's amber)
    for (const f of frames) {
      const a = Sd.X(f.x + s.postIn), b = Sd.X(f.x + f.depthIn - s.postIn), n = Math.max(2, Math.round(s.heightIn / Math.max(24, f.depthIn)))
      for (let k = 0; k < n; k++) { const z0 = (s.heightIn * k) / n + 4, z1 = (s.heightIn * (k + 1)) / n; line(k % 2 ? b : a, Sd.Y(z0), k % 2 ? a : b, Sd.Y(Math.min(z1, s.heightIn - 2)), { stroke: '#C9CCC5', sw: 0.8, tag: 'pb-brace' }) }
    }
    for (const j of joints) {
      const m = Math.max(1, s.spacersPerJoint)
      const mids = [...beams, s.heightIn].slice(0, -1).map((z, k, all) => (z + (k + 1 < all.length ? all[k + 1] : s.heightIn)) / 2)   // between the levels, off the rails
      for (let k = 1; k <= m; k++) { const z = mids[Math.round(((k - 1) * (mids.length - 1)) / Math.max(1, m - 1))] ?? (s.heightIn * k) / (m + 1); rect(Sd.X(j.x), Sd.Y(z) - 0.75, Math.max(1, j.w * sc), 1.5, { fill: '#B8721D', tag: 'pb-spacer' }) }
    }
    beams.forEach((_, k) => {
      // one rail per level through its install heights, rising to the back
      if (ins.cols.length) push({ t: 'poly', points: ins.cols.map((c, i) => [Sd.X(c.x + c0), Sd.Y(ins.rows[k].cells[i].value)]), stroke: P.up, sw: 2, tag: 'pb-rail' })
      // the beams seen end-on: a small dark square at each line that carries beams, at its install height
      ins.cols.forEach((c, i) => { const l = lines.find(q => q.letter === c.key), z = ins.rows[k].cells[i].value; rect(Sd.X(l.a) - 1, Sd.Y(z) - 1, Math.max(postPx, (l.b - l.a) * sc) + 2, beamPx + 1, { fill: STYLE_C.beam, tag: 'pb-side-beam' }) })
      // the pallets on the rail, spread over the depth: the front one on it, each one behind on its cart (a thin grey plate)
      // (pb-round5 1) a rack with its own chain: each pallet at its real depth from the front, never squeezed; one past the
      // chain's back is outlined red, (pb-round6 2) drawn whole, hanging past the back
      const own = s.chainOwn, pitch = own ? s.palletDIn : D / Math.max(1, s.deep), fit = own ? pbFitDeep(s) : s.deep
      for (let i = 0; i < s.deep; i++) {
        const px = i * pitch + Math.max(0, (pitch - s.palletDIn) / 2), pw = own ? s.palletDIn : Math.min(s.palletDIn, pitch)
        const base = railAt(k, px + pw / 2 - c0)
        if (i > 0) rect(Sd.X(px + 2), Sd.Y(base + PB_CART_IN), Math.max(1, (pw - 4) * sc), Math.max(1.5, PB_CART_IN * sc), { fill: '#9AA29C', tag: 'pb-cart' })
        pallet(Sd.X(px), Sd.Y(base + (i > 0 ? PB_CART_IN : 0)), pw * sc, badLevel(k) || i >= fit, i >= fit ? 'pb-side-pallet-short' : 'pb-side-pallet')
      }
    })
    // (pb-round6 2) how far the pallets hang over, turned beside them
    if (hang) text(Sd.X(D + hang) + 16 * u, Sd.Y(Math.max(s.heightIn, topIn) / 2), hangWords, { rot: -90, fill: P.red, weight: 700, tag: 'pb-overhang' })
    // LOAD · PICK → over the front, off the drawing
    text(x0, topY - 7 * u, 'LOAD · PICK →', { anchor: 'start', fill: P.ink, weight: 700, tag: 'pb-face-word' })
    if (message && !showF) sayMessage((x0 + x1) / 2, x1 - x0 + sLm + sRm, topY - 21 * u)
    // left: the frame height (typed by a click); below the letters: each part's depth (typed by a click), the overall depth
    kit.loadColumn({ xo: x0 - 40 * u, Y: Sd.Y, floor: floorY, zTop: topIn, toX: x0 - 2 * u })
    { const c = ins.rows[V - 1].cells, z = c.length ? (c[0].value + c[c.length - 1].value) / 2 : beams[V - 1]; sayTop((x0 + x1) / 2, Sd.Y(z + s.palletHIn / 2)) }
    dimV(Sd, x0 - 14 * u, 0, s.heightIn, `Frame ${L(s.heightIn)}`, { tag: 'pb-frame-height-side', edit: { kind: 'frame' } })
    const taken = []
    for (const sp of chainSpans(s.chain)) {
      if (sp.t === 'mono' || !(sp.in > 0)) continue   // a 0 in spacer (a rack saved with its frames back to back): no dimension
      dimH(Sd.X(sp.x0), Sd.X(sp.x1), floorY + 26 * u, pbInch(sp.in), { tag: sp.t === 'frame' ? 'pb-dim-frame' : 'pb-dim-spacer', taken, edit: { kind: 'part', i: sp.i } })
    }
    dimH(x0, x1, floorY + 52 * u, `${L(D)} overall`, { tag: 'pb-dim-depth', short: L(D) })
    const mid = (x0 + x1) / 2
    text(inView(at.side, mid, 'SIDE VIEW · along a lane', fs), floorY + 76 * u, 'SIDE VIEW · along a lane', { fill: P.ink, weight: 700, tag: 'pb-title-side' })
    const sp = s.chain.filter(p => p.t === 'spacer').map(p => p.in), same = sp.length && sp.every(v => v === sp[0])
    const capS = `${sp.length ? (same ? `Spacer ${pbInch(sp[0])} between ${s.chain.some(p => p.t === 'mono') ? 'uprights' : 'frames'}` : `Spacers ${sp.map(pbInch).join(', ')}`) : 'One frame'} · carts under back pallets`
    text(inView(at.side, mid, capS, 9 * u), floorY + 90 * u, capS, { fill: P.words, weight: 400, size: 9 * u, tag: 'pb-caption-side' })
  }
  // (pb-round7 2) the max load label off the rack and its labels; a label in the way of the ceiling's steps along or aside
  // (settleLabels); then every label over the linework
  const solid = (i) => i.t === 'rect' && /^pb-(front|side)-(upright|beam|pallet|pallet-short|mono)$|^pb-cart$/.test(i.tag || '')
  const shellTag = (i) => ['shell', 'max-load-label', 'misfit'].includes(i.tag), moves = (i) => ['free', 'top-load', 'pb-frame-height', 'pb-frame-height-side', 'pb-face-word', 'pb-message'].includes(i.tag)
  kit.placeMaxLoadLabels(solid, items.filter(i => i.t === 'text' && !shellTag(i) && !moves(i) && i.s).map(labelBox))
  if (ceilS) settleLabels(items, solid, moves, box, (i) => (at.side && (!at.front || i.x > at.side.left) ? at.side : at.front))
  { const drawn = [...items.filter(i => i.t !== 'text'), ...items.filter(i => i.t === 'text')]; items.length = 0; items.push(...drawn) }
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
  // (pb-round4 2) a part of the depth chain typed in the side view (a frame's depth, a spacer's length — the auto spacer
  // typed turns its auto off and keeps the number); the auto spacer refills (laneChange)
  if (edit.kind === 'part') {
    const p = s.chain[edit.i]
    if (!p || p.t === 'mono' || !(v >= 0) || (p.t === 'frame' && !(v > 0))) return null
    return { depthChain: chainEdit.size(s.chain, edit.i, v), chainEdited: true }
  }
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
