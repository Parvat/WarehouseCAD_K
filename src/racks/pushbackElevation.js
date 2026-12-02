// pushbackElevation.js — (pb-round 5; pb-round2 2) THE PUSH-BACK ELEVATION: one rack's front view and side view as one pure
// layout of drawing primitives in the beam racks' elevation style (utils/elevationDrawing.js: its items — rect, line, text,
// polygon — its paper palette, line weights and label sizes, laid out in label units u = fontPx / 9.4, its SVG writer
// `itemSVG`). Drawn by the Elevations tab while a push-back is selected (stacked, the card's sheet), by the card's Elevation
// panel (side by side) and on its own PDF sheet, so none of them differs.
//
// FRONT VIEW (looking at the LOAD · PICK face): the upright frames at each post line, the beams at the first beam height
// then every level spacing (to the TOP of the beam, `beamHIn` deep), one pallet per lane per level (pallet width × pallet
// height) standing on its beam; the lane clearance, the lane width and the overall width under it; every beam height from
// the floor, the overall frame height and the top of load on its left.
// SIDE VIEW (looking along a lane, the LOAD · PICK face on the left): the frames along the depth as set (the card's split —
// 3 + 2, the longer at the front or the rear — joined by row spacers), the rails at each level sloping up toward the back
// (about 1/2 in per ft: a note), the carts under the back pallets and the front pallet on the rails, every pallet deep at
// each level; each frame's depth, the row spacer length and the overall depth under it, the beam heights and the overall
// height on its right.
// THE BUILDING, as the beam racks' elevation draws it: the dashed ceiling (its clear height; "assumed" when not set), the
// max load height (the sprinklers less their clearance) with the band up to the ceiling; a top load above the ceiling or
// within the sprinkler clearance turns red with "Above the ceiling" / "Within 18″ of sprinklers" (never against an assumed
// ceiling); a pallet taller than its opening (the level spacing less the beam) "Doesn't fit".
import { laneSpec } from './laneEngine'
import { ftInDash, ELEV_PALETTE as P, CARD_FONT_PX } from '../utils/elevationDrawing'

/** The rails rise toward the back about this much (in per ft of depth) — drawn and noted, never a field. */
export const PB_SLOPE_IN_PER_FT = 0.5
/** A cart's height (in) under a back pallet, as drawn (a fixed size). */
export const PB_CART_IN = 5
const SPRINKLER_CLEARANCE_IN = 18
const FONT = "'Plus Jakarta Sans', system-ui, sans-serif"
const prime = (s) => String(s).replace(/'/g, '′').replace(/"/g, '″')
const L = (v) => prime(ftInDash(v))

const levelsOf = (s, levels) => Math.max(1, Math.round(levels ?? s.levels))
/** The beam heights (in, to the top of each beam), level 1 up: the first beam height, then every level spacing. */
export const pbBeams = (s, levels) => Array.from({ length: levelsOf(s, levels) }, (_, k) => s.firstIn + k * s.spacingIn)
/** The top of load (in): the top beam + the pallet height. */
export const pbTopPallet = (s, levels) => { const b = pbBeams(s, levels); return b[b.length - 1] + s.palletHIn }
/** Does a pallet fit its opening — the level spacing less the beam — (levels below the top)? */
export const pbFits = (s) => s.spacingIn - s.beamHIn >= s.palletHIn - 1e-6
/** The top load against the building (`building`: { clearHeightIn, sprinklerIn, assumed }) → 'clear' | 'sprinkler' | null. */
export function pbTopIssue(s, levels, building, clearanceIn = SPRINKLER_CLEARANCE_IN) {
  if (!building || building.assumed) return null
  const z = pbTopPallet(s, levels)
  if (building.clearHeightIn > 0 && z > building.clearHeightIn + 1e-6) return 'clear'
  if (building.sprinklerIn > 0 && z > building.sprinklerIn - clearanceIn + 1e-6) return 'sprinkler'
  return null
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

/** The drawing of push-back `o`: { items (px), w, h (the box), s (px per in), beams, topIn, frames, joints, widthIn,
 *  depthIn, heightIn, topIssue, front, side (their boxes), bottom }. opts: gridSize, levels (as counted), box ({ w, h } px),
 *  fontPx (the label size, the beam elevation's: CARD_FONT_PX on the card's sheet), building, sprinklerClearanceIn,
 *  stacked (the side view under the front view — the Elevations tab's tall sheet), scale (px per in: fixed, not fitted). */
export function pbElevationLayout(o, { gridSize = 40, levels, box = { w: 760, h: 420 }, fontPx = CARD_FONT_PX, building = null, sprinklerClearanceIn = SPRINKLER_CLEARANCE_IN, stacked = false, scale = null } = {}) {
  const s = laneSpec(o, gridSize), u = fontPx / 9.4, fs = 10 * u
  const beams = pbBeams(s, levels), V = beams.length, topIn = pbTopPallet(s, levels)
  const W = s.lanes * s.laneWIn + (s.lanes + 1) * s.postIn
  const { frames, joints, depthIn: D } = pbFrames(s)
  const rise = (x) => (x / 12) * PB_SLOPE_IN_PER_FT
  const bClear = building?.clearHeightIn > 0 ? building.clearHeightIn : null, bSpr = building?.sprinklerIn > 0 ? building.sprinklerIn : null
  const ceilS = bClear || bSpr || null
  const maxLoadS = ceilS ? (bSpr || bClear) - sprinklerClearanceIn : null
  const topIssue = pbTopIssue(s, levels, building, sprinklerClearanceIn)
  const fits = pbFits(s)
  const H = Math.max(s.heightIn, topIn + rise(D) + (s.deep > 1 ? PB_CART_IN : 0), ceilS || 0, maxLoadS || 0)
  // the margins (px, in label units): the labels' room round each view
  const mL = 92 * u, mR = 14 * u, G = 30 * u, sL = 14 * u, sR = 92 * u, mT = 26 * u, mB = 112 * u
  let fit
  if (stacked) fit = Math.min((box.w - mL - mR) / W, (box.w - sL - sR) / D, (box.h - 2 * (mT + mB)) / (2 * H))
  else fit = Math.min((box.w - mL - mR - G - sL - sR) / (W + D), (box.h - mT - mB) / H)
  const sc = scale && scale > 0 ? scale : Math.max(0.01, fit)
  const fBoxW = mL + W * sc + mR, sBoxW = sL + D * sc + sR, vH = mT + H * sc + mB
  const cw = stacked ? Math.max(fBoxW, sBoxW) : fBoxW + G + sBoxW, ch = stacked ? 2 * vH : vH
  const ox = (box.w - cw) / 2, oy = Math.max(0, (box.h - ch) / 2)
  const front = { x0: ox + (stacked ? (cw - fBoxW) / 2 : 0) + mL, floor: oy + mT + H * sc }
  const side = stacked ? { x0: ox + (cw - sBoxW) / 2 + sL, floor: oy + vH + mT + H * sc } : { x0: ox + fBoxW + G + sL, floor: front.floor }
  const items = []
  const push = (i) => { items.push(i); return i }
  const rect = (x, y, w, h, o2) => push({ t: 'rect', x, y, w, h, ...o2 })
  const line = (x1, y1, x2, y2, o2 = {}) => push({ t: 'line', x1, y1, x2, y2, stroke: o2.stroke || P.blue, sw: o2.sw || 1, ...o2 })
  const text = (x, y, str, o2 = {}) => { const size = o2.size || fs; return push({ t: 'text', x, y, s: str, size, fill: o2.fill || P.blue, anchor: o2.anchor || 'middle', font: FONT, halo: Math.max(1.5, size * 0.45), haloColor: '#FFFFFF', weight: o2.weight ?? 600, ...(o2.rot ? { rot: o2.rot } : {}), tag: o2.tag }) }
  const tw = (str, size = fs) => String(str).length * size * 0.55
  const deckPx = Math.max(2, 4 * sc), beamPx = Math.max(2, s.beamHIn * sc)

  // a view's frame of reference: X(inches across) and Y(inches up) → px
  const view = (v) => ({ X: (x) => v.x0 + x * sc, Y: (z) => v.floor - z * sc })
  // a horizontal dimension (px) at y: its line, end ticks, its label over the middle — or, too narrow, beside it
  const dimH = (x1, x2, y, label, { out = 'left', tag, short = null } = {}) => {
    line(x1, y, x2, y); for (const x of [x1, x2]) line(x, y - 5 * u, x, y + 5 * u)
    if (tw(label) + 8 * u <= x2 - x1) text((x1 + x2) / 2, y - 4 * u, label, { tag })
    else if (short && tw(short) + 6 * u <= x2 - x1) text((x1 + x2) / 2, y - 4 * u, short, { tag })   // the length alone
    else if (out === 'right') text(x2 + 5 * u, y + 3.5 * u, label, { anchor: 'start', tag })
    else text(x1 - 5 * u, y + 3.5 * u, label, { anchor: 'end', tag })
  }
  // a vertical chain at x (px) from the floor through each beam height: ticks, each height's label beside its tick
  const chainV = (V2, x, zs, side, tag) => {
    line(x, V2.Y(0), x, V2.Y(zs[zs.length - 1]))
    for (const z of [0, ...zs]) line(x - 5 * u, V2.Y(z), x + 5 * u, V2.Y(z))
    let last = Infinity
    for (const z of zs) {
      const y = Math.min(V2.Y(z) + 3.5 * u, last - 11 * u)   // never on the label below it
      text(side === 'left' ? x - 7 * u : x + 7 * u, y, L(z), { anchor: side === 'left' ? 'end' : 'start', tag })
      last = y
    }
  }
  // an overall height: a vertical dimension at x (px), its label turned along it
  const dimV = (V2, x, z, label, side, tag) => {
    line(x, V2.Y(0), x, V2.Y(z)); for (const zz of [0, z]) line(x - 5 * u, V2.Y(zz), x + 5 * u, V2.Y(zz))
    text(x + (side === 'left' ? -4 * u : 11 * u), (V2.Y(0) + V2.Y(z)) / 2, label, { rot: -90, tag })
  }
  // the building over a view: the dashed ceiling, the band and the max load line (labelled on the front view)
  const shell = (V2, x0, x1, labels) => {
    if (!ceilS) return
    const yC = V2.Y(ceilS), yM = V2.Y(maxLoadS)
    line(x0, yC, x1, yC, { stroke: P.ceil, sw: 1.2, dash: '6 4', tag: 'clear' })
    rect(x0, Math.min(yC, yM), x1 - x0, Math.abs(yM - yC), { fill: P.band, opacity: 0.22, tag: 'band' })
    line(x0, yM, x1, yM, { stroke: P.maxLine, sw: 1.2, dash: '5 3', tag: 'max-load' })
    if (!labels) return
    text(x0 + 4 * u, yC - 5 * u, building?.assumed ? `Ceiling ${Math.round(ceilS / 12)} ft (assumed)` : `Ceiling ${L(ceilS)}`, { anchor: 'start', fill: P.words, weight: 400, tag: 'shell' })
    const full = `Max load height ${L(maxLoadS)} (${sprinklerClearanceIn}″ below sprinklers)`, short = `Max load ${L(maxLoadS)}`
    text(x0 + 4 * u, yM + 12 * u, tw(full) <= x1 - x0 - 8 * u ? full : short, { anchor: 'start', fill: P.maxText, weight: 400, tag: 'max-load-label' })
  }
  const ground = (x0, x1, y) => {
    line(x0, y, x1, y, { stroke: P.ink, sw: 2.5 })
    for (let x = x0 + 20 * u; x <= x1; x += 16 * u) line(x, y, x - 8 * u, y + 8 * u, { stroke: P.hatch, sw: 1 })
  }
  // a pallet standing at z (in) — its deck on the bottom — red when it doesn't fit, or tops the ceiling / sprinkler line
  const pallet = (V2, x, z, w, bad, tag) => {
    const y1 = V2.Y(z), h = s.palletHIn * sc
    rect(V2.X(x), y1 - h, w * sc, Math.max(0, h - deckPx), { fill: bad ? P.misfit : P.load, stroke: bad ? P.red : P.loadEdge, sw: 1, tag })
    rect(V2.X(x), y1 - Math.min(deckPx, h), w * sc, Math.min(deckPx, h), { fill: bad ? P.red : P.deck, tag: tag + '-deck' })
  }
  const overMax = (z) => !building?.assumed && maxLoadS != null && z + s.palletHIn > maxLoadS + 1e-6
  const badLevel = (k) => (k < V - 1 && !fits) || (k === V - 1 && !!topIssue) || overMax(beams[k])
  const flagOf = (k) => (k < V - 1 && !fits ? "Doesn't fit" : topIssue === 'clear' && k === V - 1 ? 'Above the ceiling' : `Within ${sprinklerClearanceIn}″ of sprinklers`)

  /* ── FRONT VIEW (x from the left post's outside) ── */
  { const F = view(front), x0 = F.X(0), x1 = F.X(W)
    shell(F, x0 - 86 * u, x1 + 10 * u, true)
    ground(x0 - 20 * u, x1 + 20 * u, front.floor)
    for (let i = 0; i <= s.lanes; i++) rect(F.X(i * (s.laneWIn + s.postIn)), F.Y(s.heightIn), Math.max(2, s.postIn * sc), s.heightIn * sc, { fill: P.up, tag: 'pb-front-upright' })
    beams.forEach((z, k) => {
      for (let i = 0; i < s.lanes; i++) {
        const a = i * (s.laneWIn + s.postIn) + s.postIn
        if (z > 0) rect(F.X(a), F.Y(z), s.laneWIn * sc, beamPx, { fill: P.up, tag: 'pb-front-beam' })
        pallet(F, a + s.clearIn, z, s.palletWIn, badLevel(k), 'pb-front-pallet')
      }
      if (badLevel(k)) text((x0 + x1) / 2, F.Y(z + s.palletHIn / 2) + 3.5 * u, flagOf(k), { size: 9 * u, fill: P.red, tag: 'misfit' })
    })
    // under it: the lane clearance, the lane width, the overall width
    const yb = front.floor
    dimH(F.X(s.postIn), F.X(s.postIn + s.clearIn), yb + 20 * u, L(s.clearIn) + ' clear', { tag: 'pb-dim-clear' })
    dimH(F.X(s.postIn), F.X(s.postIn + s.laneWIn), yb + 40 * u, 'Lane ' + L(s.laneWIn), { out: 'right', tag: 'pb-dim-lane' })
    dimH(x0, x1, yb + 60 * u, L(W), { tag: 'pb-dim-width' })
    // left of it: every beam height from the floor, the overall frame height, the top of load
    chainV(F, x0 - 10 * u, beams, 'left', 'pb-beam-height')
    dimV(F, x0 - 62 * u, s.heightIn, `Frame ${L(s.heightIn)}`, 'left', 'pb-frame-height')
    dimV(F, x0 - 80 * u, topIn, `Top of load ${L(topIn)}`, 'left', 'pb-top-load')
    text((x0 + x1) / 2, yb + 86 * u, 'FRONT VIEW · LOAD · PICK face', { fill: P.ink, weight: 700, tag: 'pb-title-front' })
    text((x0 + x1) / 2, yb + 101 * u, `Pallet ${L(s.palletDIn)} × ${L(s.palletWIn)} × ${L(s.palletHIn)} · beam ${L(s.beamHIn)}`, { fill: P.words, weight: 400, size: 9 * u, tag: 'pb-pallet-size' })
  }

  /* ── SIDE VIEW (x from the LOAD · PICK face, toward the back) ── */
  { const Sd = view(side), x0 = Sd.X(0), x1 = Sd.X(D)
    shell(Sd, x0 - 10 * u, x1 + 30 * u, false)
    ground(x0 - 20 * u, x1 + 20 * u, side.floor)
    const post = Math.max(2, s.postIn * sc)
    for (const f of frames) {
      rect(Sd.X(f.x), Sd.Y(s.heightIn), post, s.heightIn * sc, { fill: P.up, tag: 'pb-side-upright' })
      rect(Sd.X(f.x + f.depthIn - s.postIn), Sd.Y(s.heightIn), post, s.heightIn * sc, { fill: P.up, tag: 'pb-side-upright' })
      const a = Sd.X(f.x + s.postIn), b = Sd.X(f.x + f.depthIn - s.postIn), step = Math.max(24, Math.min(60, f.depthIn))
      for (let z = 6, up = true; z + step / 2 < s.heightIn; z += step / 2, up = !up) line(up ? a : b, Sd.Y(z), up ? b : a, Sd.Y(z + step / 2), { stroke: P.up, sw: 0.8, tag: 'pb-brace' })
    }
    for (const j of joints) {
      const n = Math.max(1, s.spacersPerJoint)
      for (let k = 1; k <= n; k++) { const z = (s.heightIn * k) / (n + 1); rect(Sd.X(j.x), Sd.Y(z + 1), j.w * sc, Math.max(1.5, 2 * sc), { fill: P.up, tag: 'pb-spacer' }) }
    }
    const beamXs = [0, ...joints.map(j => j.x - s.postIn), ...joints.map(j => j.x + j.w), D - s.postIn]
    beams.forEach((z, k) => {
      for (const bx of beamXs) if (z > 0) rect(Sd.X(bx), Sd.Y(z), post, beamPx, { fill: P.up, tag: 'pb-side-beam' })
      line(x0, Sd.Y(z), x1, Sd.Y(z + rise(D)), { stroke: P.ink, sw: 1.4, tag: 'pb-rail' })
      let i = 0
      for (const f of frames) for (let q = 0; q < f.pallets; q++, i++) {
        const px = f.x + q * s.stationIn + (s.stationIn - s.palletDIn) / 2, base = z + rise(px + s.palletDIn / 2)
        if (i === 0) pallet(Sd, px, base, s.palletDIn, badLevel(k), 'pb-side-pallet')
        else { rect(Sd.X(px + 2), Sd.Y(base + PB_CART_IN), (s.palletDIn - 4) * sc, PB_CART_IN * sc, { fill: '#9AA29C', stroke: P.ink, sw: 0.8, tag: 'pb-cart' }); pallet(Sd, px, base + PB_CART_IN, s.palletDIn, badLevel(k), 'pb-side-pallet') }
      }
    })
    text(x0, Sd.Y(s.heightIn) - 6 * u, 'LOAD · PICK', { anchor: 'start', fill: P.words, weight: 600, size: 9 * u, tag: 'pb-face-word' })
    const yb = side.floor
    for (const f of frames) dimH(Sd.X(f.x), Sd.X(f.x + f.depthIn), yb + 20 * u, `${L(f.depthIn)} · ${f.pallets} deep`, { tag: 'pb-dim-frame', short: L(f.depthIn) })
    for (const j of joints) dimH(Sd.X(j.x), Sd.X(j.x + j.w), yb + 40 * u, `Spacer ${L(j.w)}`, { out: 'right', tag: 'pb-dim-spacer' })
    dimH(x0, x1, yb + 60 * u, L(D), { tag: 'pb-dim-depth' })
    chainV(Sd, x1 + 10 * u, beams, 'right', 'pb-beam-height-side')
    dimV(Sd, x1 + 70 * u, s.heightIn, `Frame ${L(s.heightIn)}`, 'right', 'pb-frame-height-side')
    text((x0 + x1) / 2, yb + 86 * u, 'SIDE VIEW · along a lane', { fill: P.ink, weight: 700, tag: 'pb-title-side' })
    text((x0 + x1) / 2, yb + 101 * u, `Rails slope up about ${prime('1/2"')} per ft toward the back`, { fill: P.words, weight: 400, size: 9 * u, tag: 'pb-slope-note' })
  }
  return { items, w: box.w, h: box.h, s: sc, u, beams, topIn, topIssue, frames, joints, widthIn: W, depthIn: D, heightIn: s.heightIn, spec: s, bottom: oy + ch }
}
