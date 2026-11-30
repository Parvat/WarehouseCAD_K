// pushbackElevation.js — (pb-round 5) THE PUSH-BACK ELEVATION: one rack's front view and side view, side by side, as one
// pure layout of drawing primitives (utils/elevationDrawing.js's items — rect, line, text, polygon — and its paper palette,
// line weights and SVG writer `itemSVG`), drawn by the card's Elevation panel (studio/PushbackElevation.jsx) and printed on
// its own PDF sheet (buildPbElevationSheets below), so the two never differ.
//
// FRONT VIEW (looking at the LOAD · PICK face): the upright frames at each post line, a beam pair at the first beam height
// then every level spacing (to the TOP of the beam, as the beam racks' elevations), one pallet per lane per level (pallet
// width × pallet height) standing on its beam; the lane clearance, the lane width and the overall width under it, every
// beam height from the floor and the overall frame height on its left, the top of the pallets dashed across.
// SIDE VIEW (looking along a lane, the LOAD · PICK face on the left): the frames along the depth as built (the card's split —
// 3 + 2, the longer at the front or the rear — joined by row spacers), the rails at each level sloping up toward the back
// (about 1/2 in per ft: a note, not a field), the carts under the back pallets and the front pallet on the rails, every
// pallet deep at each level; each frame's depth, the row spacer length and the overall depth under it, the beam heights and
// the overall height on its right.
//
// TEXT (CLAUDE.md Rule 8): every label has a real height in drawing inches — the Text panel's "Elevation labels" (9 in) —
// and scales with the drawing exactly like the geometry. Lengths in the project's units (ftInDash: ft-in, or mm).
// Everything is laid out in inches, then mapped to px at `s` px per inch: fitted into `box`, or a given `scale`.
import { laneSpec } from './laneEngine'
import { ftInDash, ELEV_PALETTE as P } from '../utils/elevationDrawing'

/** The rails rise toward the back about this much (in per ft of depth) — drawn and noted, never a field. */
export const PB_SLOPE_IN_PER_FT = 0.5
/** A beam's face (in) as drawn. */
export const PB_BEAM_FACE_IN = 4
/** A cart's height (in) under a back pallet, as drawn. */
export const PB_CART_IN = 5
const FONT = "'Plus Jakarta Sans', system-ui, sans-serif"
const prime = (s) => String(s).replace(/'/g, '′').replace(/"/g, '″')
const L = (v) => prime(ftInDash(v))

/** Its levels (the card's: its own, else as counted). */
const levelsOf = (s, levels) => Math.max(1, Math.round(levels ?? s.levels))
/** The beam heights (in, to the top of each beam), level 1 up: the first beam height, then every level spacing. */
export const pbBeams = (s, levels) => Array.from({ length: levelsOf(s, levels) }, (_, k) => s.firstIn + k * s.spacingIn)
/** The top of the top pallet (in): the top beam + the pallet height. */
export const pbTopPallet = (s, levels) => { const b = pbBeams(s, levels); return b[b.length - 1] + s.palletHIn }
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

/** The drawing of push-back `o`: { items (px), w, h (the box), s (px per in), front, side (their boxes, px), beams, topIn,
 *  frames, joints, widthIn, depthIn, heightIn }. opts: gridSize, levels (as counted), textIn (the label height, in), box
 *  ({ w, h } px), scale (px per in: fixed instead of fitted). */
export function pbElevationLayout(o, { gridSize = 40, levels, textIn = 9, box = { w: 760, h: 420 }, scale = null } = {}) {
  const s = laneSpec(o, gridSize), T = Math.max(1, textIn)
  const beams = pbBeams(s, levels), V = beams.length, topIn = pbTopPallet(s, levels)
  const W = s.lanes * s.laneWIn + (s.lanes + 1) * s.postIn
  const { frames, joints, depthIn: D } = pbFrames(s)
  const rise = (x) => (x / 12) * PB_SLOPE_IN_PER_FT
  const H = Math.max(s.heightIn, topIn + rise(D) + (s.deep > 1 ? PB_CART_IN : 0))
  // the margins (in): the labels' room, in label heights
  const mL = 8.5 * T, mT = 2.6 * T, mB = 9.8 * T, G = 4 * T, sR = 8.5 * T
  const frontX = mL, sideX = mL + W + G, totalW = sideX + D + sR, totalH = mT + H + mB
  const fit = Math.max(0.01, Math.min(box.w / totalW, box.h / totalH))
  const sc = scale && scale > 0 ? scale : fit
  const ox = (box.w - totalW * sc) / 2, oy = (box.h - totalH * sc) / 2
  const floorY = oy + (mT + H) * sc
  const X = (x) => ox + x * sc, Y = (z) => floorY - z * sc
  const fs = T * sc, halo = Math.max(1, fs * 0.32)
  const items = []
  const rect = (x, z, w, h, o2) => items.push({ t: 'rect', x: X(x), y: Y(z + h), w: w * sc, h: h * sc, ...o2 })
  const line = (x1, z1, x2, z2, o2 = {}) => items.push({ t: 'line', x1: X(x1), y1: Y(z1), x2: X(x2), y2: Y(z2), stroke: o2.stroke || P.blue, sw: o2.sw || 1, ...o2 })
  const text = (x, z, str, o2 = {}) => items.push({ t: 'text', x: X(x), y: Y(z), s: str, size: fs * (o2.k || 1), fill: o2.fill || P.blue, anchor: o2.anchor || 'middle', font: FONT, halo, haloColor: '#FFFFFF', weight: o2.weight ?? 600, ...(o2.rot ? { rot: o2.rot } : {}), tag: o2.tag })
  const tw = (str, k = 1) => String(str).length * T * k * 0.56
  // a horizontal dimension from x1 to x2 at height z: its line, end ticks, its label over the middle — or, too narrow for
  // it, beside the left tick (`out`: 'left' | 'right')
  const dimH = (x1, x2, z, label, { out = 'left', tag } = {}) => {
    line(x1, z, x2, z, { sw: 1 }); for (const x of [x1, x2]) line(x, z - 0.35 * T, x, z + 0.35 * T, { sw: 1 })
    if (tw(label) + 0.4 * T <= x2 - x1) text((x1 + x2) / 2, z + 0.3 * T, label, { tag })
    else if (out === 'right') text(x2 + 0.4 * T, z + 0.3 * T, label, { anchor: 'start', tag })
    else text(x1 - 0.4 * T, z + 0.3 * T, label, { anchor: 'end', tag })
  }
  // a vertical chain at x from the floor through each height in `zs`: ticks, and each height's label beside its tick
  const chainV = (x, zs, side, tag) => {
    line(x, 0, x, zs[zs.length - 1], { sw: 1 })
    for (const z of [0, ...zs]) line(x - 0.35 * T, z, x + 0.35 * T, z, { sw: 1 })
    let last = -Infinity
    for (const z of zs) {
      const zl = Math.max(z - 0.35 * T, last + 1.15 * T)   // never on the label below it
      text(side === 'left' ? x - 0.6 * T : x + 0.6 * T, zl, L(z), { anchor: side === 'left' ? 'end' : 'start', tag })
      last = zl
    }
  }
  // an overall height: a vertical dimension at x, its label turned along it
  const dimVRot = (x, z, label, side, tag) => {
    line(x, 0, x, z, { sw: 1 }); for (const zz of [0, z]) line(x - 0.35 * T, zz, x + 0.35 * T, zz, { sw: 1 })
    text(x + (side === 'left' ? -0.45 * T : 1.15 * T), z / 2, label, { rot: -90, tag })
  }
  const ground = (x0, x1) => {
    line(x0, 0, x1, 0, { stroke: P.ink, sw: 2.5 })
    for (let x = x0 + 1.2 * T; x <= x1; x += 1.6 * T) line(x, 0, x - 0.8 * T, -0.8 * T, { stroke: P.hatch, sw: 1 })
  }
  const pallet = (x, z, w, h, tag) => rect(x, z, w, h, { fill: P.load, stroke: P.loadEdge, sw: 1, tag })

  /* ── FRONT VIEW (x from the left post's outside) ── */
  { const x0 = frontX
    const fx = (x) => x0 + x
    ground(fx(-1.2 * T), fx(W + 1.2 * T))
    for (let i = 0; i <= s.lanes; i++) rect(fx(i * (s.laneWIn + s.postIn)), 0, s.postIn, s.heightIn, { fill: P.up, tag: 'pb-front-upright' })
    for (const z of beams) {
      for (let i = 0; i < s.lanes; i++) {
        const a = i * (s.laneWIn + s.postIn) + s.postIn
        if (z > 0) rect(fx(a), z - PB_BEAM_FACE_IN, s.laneWIn, PB_BEAM_FACE_IN, { fill: P.up, tag: 'pb-front-beam' })
        pallet(fx(a + s.clearIn), z, s.palletWIn, s.palletHIn, 'pb-front-pallet')
      }
    }
    // the top of the pallets, dashed across
    line(fx(-1 * T), topIn, fx(W + 1 * T), topIn, { stroke: P.maxLine, sw: 1.2, dash: '5 3', tag: 'pb-top-pallet' })
    text(fx(0), topIn + 0.45 * T, `Top of pallet ${L(topIn)}`, { anchor: 'start', fill: P.maxText, tag: 'pb-top-pallet-label' })
    // under it: the lane clearance, the lane width, the overall width
    dimH(fx(s.postIn), fx(s.postIn + s.clearIn), -1.9 * T, L(s.clearIn) + ' clear', { tag: 'pb-dim-clear' })
    dimH(fx(s.postIn), fx(s.postIn + s.laneWIn), -3.9 * T, 'Lane ' + L(s.laneWIn), { out: 'right', tag: 'pb-dim-lane' })
    dimH(fx(0), fx(W), -5.9 * T, L(W), { tag: 'pb-dim-width' })
    // left of it: every beam height from the floor, then the overall frame height
    chainV(fx(-2.2 * T), beams, 'left', 'pb-beam-height')
    dimVRot(fx(-7.4 * T), s.heightIn, `Frame ${L(s.heightIn)}`, 'left', 'pb-frame-height')
    text(fx(W / 2), -7.8 * T, 'FRONT VIEW · LOAD · PICK face', { fill: P.ink, weight: 700, tag: 'pb-title-front' })
    text(fx(W / 2), -9.1 * T, `Pallet ${L(s.palletWIn)} × ${L(s.palletDIn)} × ${L(s.palletHIn)} · ${s.lanes} lane${s.lanes === 1 ? '' : 's'} × ${V} level${V === 1 ? '' : 's'}`, { fill: P.words, weight: 500, k: 0.85, tag: 'pb-pallet-size' })
  }

  /* ── SIDE VIEW (x from the LOAD · PICK face, toward the back) ── */
  { const x0 = sideX
    const sx = (x) => x0 + x
    ground(sx(-1.2 * T), sx(D + 1.2 * T))
    // the frames: a post at each end, a simple bracing between; the row spacers at each joint
    for (const f of frames) {
      rect(sx(f.x), 0, s.postIn, s.heightIn, { fill: P.up, tag: 'pb-side-upright' })
      rect(sx(f.x + f.depthIn - s.postIn), 0, s.postIn, s.heightIn, { fill: P.up, tag: 'pb-side-upright' })
      const a = sx(f.x + s.postIn), b = sx(f.x + f.depthIn - s.postIn), step = Math.max(24, Math.min(60, f.depthIn))
      for (let z = 6, up = true; z + step / 2 < s.heightIn; z += step / 2, up = !up) line(up ? a : b, z, up ? b : a, z + step / 2, { stroke: P.up, sw: 0.8, tag: 'pb-brace' })
    }
    for (const j of joints) {
      const n = Math.max(1, s.spacersPerJoint)
      for (let k = 1; k <= n; k++) { const z = (s.heightIn * k) / (n + 1); rect(sx(j.x), z - 1, j.w, 2, { fill: P.up, tag: 'pb-spacer' }) }
    }
    // the beams at each level on every post line (the front, each joint, the rear), the rails on them sloping up toward
    // the back, the pallets deep: the front one on the rails, the ones behind on their carts
    const beamXs = [0, ...joints.map(j => j.x - s.postIn), ...joints.map(j => j.x + j.w), D - s.postIn]
    for (const z of beams) {
      for (const bx of beamXs) if (z > 0) rect(sx(bx), z - PB_BEAM_FACE_IN, s.postIn, PB_BEAM_FACE_IN, { fill: P.up, tag: 'pb-side-beam' })
      line(sx(0), z, sx(D), z + rise(D), { stroke: P.ink, sw: 1.4, tag: 'pb-rail' })
      let i = 0
      for (const f of frames) for (let k = 0; k < f.pallets; k++, i++) {
        const px = f.x + k * s.stationIn + (s.stationIn - s.palletDIn) / 2, base = z + rise(px + s.palletDIn / 2)
        if (i === 0) pallet(sx(px), base, s.palletDIn, s.palletHIn, 'pb-side-pallet')
        else { rect(sx(px + 2), base, s.palletDIn - 4, PB_CART_IN, { fill: '#9AA29C', stroke: P.ink, sw: 0.8, tag: 'pb-cart' }); pallet(sx(px), base + PB_CART_IN, s.palletDIn, s.palletHIn, 'pb-side-pallet') }
      }
    }
    text(sx(0), s.heightIn + 0.6 * T, 'LOAD · PICK', { anchor: 'start', fill: P.words, weight: 600, k: 0.85, tag: 'pb-face-word' })
    // under it: each frame's depth and the row spacers, then the overall depth
    for (const f of frames) dimH(sx(f.x), sx(f.x + f.depthIn), -1.9 * T, `${L(f.depthIn)} · ${f.pallets} deep`, { tag: 'pb-dim-frame' })
    for (const j of joints) dimH(sx(j.x), sx(j.x + j.w), -3.9 * T, `Spacer ${L(j.w)}`, { out: 'right', tag: 'pb-dim-spacer' })
    dimH(sx(0), sx(D), -5.9 * T, L(D), { tag: 'pb-dim-depth' })
    // right of it: the beam heights, then the overall height
    chainV(sx(D + 2.2 * T), beams, 'right', 'pb-beam-height-side')
    dimVRot(sx(D + 7.6 * T), s.heightIn, `Frame ${L(s.heightIn)}`, 'right', 'pb-frame-height-side')
    text(sx(D / 2), -7.8 * T, 'SIDE VIEW · along a lane', { fill: P.ink, weight: 700, tag: 'pb-title-side' })
    text(sx(D / 2), -9.1 * T, `Rails slope up about ${prime('1/2"')} per ft toward the back`, { fill: P.words, weight: 500, k: 0.85, tag: 'pb-slope-note' })
  }
  return {
    items, w: box.w, h: box.h, s: sc, beams, topIn, frames, joints, widthIn: W, depthIn: D, heightIn: s.heightIn, spec: s,
    front: { x: X(frontX), y: Y(H), w: W * sc, h: H * sc }, side: { x: X(sideX), y: Y(H), w: D * sc, h: H * sc },
    bottom: Y(-9.8 * T),
  }
}
