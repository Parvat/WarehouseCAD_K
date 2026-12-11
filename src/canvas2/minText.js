// canvas2/minText.js — the canvas text, measured, and held at its on-screen minimum (CLAUDE.md Critical Rule 8 — the CAD text
// model; design/STYLE.md §4–5, style-pass): every label has a real-world text height in drawing units (utils/textSizes.js)
// and a position fixed in drawing units. Zoomed in, it is drawn at its real size, scaling with the drawing like geometry.
// Zoomed out, it stops shrinking at its type's minimum on screen (theme/style.js PLAN_TEXT_MIN — zone names 13, sizes and
// dimensions 12, row and door numbers 11, other labels 11): the on-screen size is max(real × zoom, minimum), grown about
// its own anchor so its place stays put. The PDF never comes here: it prints the real size.
//
// A label is a Group with `minLabel` ({ fs, at, box, floor?, onLine?, pin? }):
//   floor   its minimum, screen px (none: never grown)
//   onLine  { alongX, len } — a dimension value centred on its line (len world px): when, at the size drawn, it is longer
//           than its line it moves ABOVE the line (left of an upright one) — never to its end (STYLE.md §4)
//   pin     { x, y, dx, dy, half, gapPx } — a row number: grown, its near edge stays gapPx screen px past the row end
// A plain Text may carry `minPx` (its floor, grown about its own centre).
// Everything drawn is measured for the tests (REG-canvas-text-cad, REG-style-plan):
//   `_mtPx` its screen size, `_mtRect` its drawn box on screen, `_mtClip` cut (fewer characters laid out than it has).

import Konva from 'konva'
import { PLAN_TEXT_MIN, DIM } from '../theme/style'

/** The smallest label on screen (other labels — STYLE.md §5); kept for the screen-sized UI texts that size themselves to it. */
export const MIN_TEXT_PX = PLAN_TEXT_MIN.other

/** One label px for a layout at label scale `lz`: its drawing size, 1 / lz (the zoom never enters). */
export const floorUnit = (lz) => 1 / lz

/** How much a label of real font `fs` (world px) grows at screen scale `s` to stay at `floor` screen px: ≥ 1. */
export const growOf = (fs, s, floor) => (floor > 0 && fs > 0 && s > 0 && fs * s < floor ? floor / (fs * s) : 1)

/** A label's draw-time placement at screen scale `s`: { k (its growth), sx, sy (a shift, world px, in its group's frame) }. */
export function labelPlace(ml, s) {
  const k = growOf(ml.fs, s, ml.floor)
  let sx = 0, sy = 0
  if (ml.pin && k > 1) {
    const p = ml.pin, half = p.half || 0
    // its centre: the pin, then the gap (screen px) and half the label grown, along the pin's direction
    sx = p.x + p.dx * (p.gapPx / s + half * k) - ml.at.x
    sy = p.y + p.dy * (p.gapPx / s + half * k) - ml.at.y
  }
  if (ml.onLine && ml.box) {
    const along = ml.onLine.alongX ? ml.box.w : ml.box.h
    const back = 2 * DIM.text.backing / s
    if (along * k + back > ml.onLine.len + 1e-9) {
      // too long for its line at the size drawn: above it (a level line), to its left (an upright one)
      if (ml.onLine.alongX) sy = -(ml.fs * k * 0.6 + DIM.ext.past / s)
      else sx = -(ml.box.w * k / 2 + DIM.ext.past / s)
    }
  }
  return { k, sx, sy }
}

/** The nearest ancestor Group carrying `minLabel` (cached on the node), or null. */
function labelGroupOf(node) {
  if (node._mlg !== undefined) return node._mlg && node._mlg.getAttr('minLabel') ? node._mlg : null
  let p = node.getParent()
  while (p && !p.getAttr('minLabel')) { if (p.nodeType === 'Layer' || p.nodeType === 'Stage') { p = null; break } p = p.getParent() }
  node._mlg = p || null
  return node._mlg
}

/** A text's drawn content, in its own units: { x, y, w, h } — the lines as laid out (Konva's textArr), aligned. */
function textBox(t) {
  const fs = t.fontSize(), lines = (t.textArr && t.textArr.length) || 1, pad = t.padding() || 0, lh = t.lineHeight()
  const tw = t.getTextWidth ? t.getTextWidth() : 0, th = lines * fs * lh
  const W = t.width(), H = t.height(), al = t.align(), va = t.verticalAlign()
  return { x: al === 'center' ? (W - tw) / 2 : al === 'right' ? W - pad - tw : pad, y: va === 'middle' ? (H - th) / 2 : va === 'bottom' ? H - pad - th : pad, w: tw, h: th }
}
/** Is the text cut — fewer characters laid out than it has (a box too narrow or too short for it)? */
function textClipped(t) {
  const all = String(t.text() ?? '').replace(/\s/g, ''), shown = (t.textArr || []).map(l => l.text).join('').replace(/\s/g, '').replace(/…$/, '')
  return shown.length < all.length
}
/** `node`'s local box `b`, on screen (stage px): { x, y, w, h }. */
function screenBox(node, b) {
  const T = node.getAbsoluteTransform()
  const cs = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([x, y]) => T.point({ x, y }))
  const xs = cs.map(c => c.x), ys = cs.map(c => c.y), x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
/** A screen box grown by k about screen point A, then shifted by (dx, dy) screen px. */
const growBox = (r, A, k, dx, dy) => ({ x: A.x + (r.x - A.x) * k + dx, y: A.y + (r.y - A.y) * k + dy, w: r.w * k, h: r.h * k })

/** The extra transform (in `node`'s own frame) that grows it by k about `at` and shifts it by (sx, sy) — both in the frame of
 *  its label group `frame`. */
function extraFor(node, frame, at, k, sx, sy) {
  const rel = frame.getAbsoluteTransform().copy().invert().multiply(node.getAbsoluteTransform().copy())
  const M = new Konva.Transform().translate(at.x + sx, at.y + sy).scale(k, k).translate(-at.x, -at.y)
  return rel.copy().invert().multiply(M).multiply(rel).getMatrix()
}

let installed = false
export function installMinText() {
  if (installed || !Konva?.Text?.prototype?._sceneFunc || !Konva?.Shape?.prototype?.getSceneFunc) return
  installed = true

  // a plain text: drawn at its real size, or at its minimum (`minPx`) grown about its centre; measured
  const textDraw = Konva.Text.prototype._sceneFunc
  Konva.Text.prototype._sceneFunc = function minTextScene(context) {
    if (labelGroupOf(this)) return textDraw.call(this, context)          // a label's text: with its label (below)
    const s = Math.abs(this.getAbsoluteScale().y) || 1
    const k = growOf(this.fontSize(), s, this.getAttr('minPx'))
    const box = textBox(this)
    this._mtPx = this.fontSize() * s * k
    this._mtClip = textClipped(this)
    const r = screenBox(this, box)
    this._mtRect0 = r; this._mtFloor = this.getAttr('minPx') || 0       // (tests) its box at the real size, and its minimum
    if (k === 1) { this._mtRect = r; return textDraw.call(this, context) }
    const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
    this._mtRect = growBox(r, { x: r.x + r.w / 2, y: r.y + r.h / 2 }, k, 0, 0)
    context.save()
    context.translate(c.x, c.y); context.scale(k, k); context.translate(-c.x, -c.y)
    textDraw.call(this, context)
    context.restore()
  }

  // a label's shapes (its pill or backing, its text): drawn at its real size or grown to its minimum, measured
  const sceneOf = Konva.Shape.prototype.getSceneFunc
  Konva.Shape.prototype.getSceneFunc = function minLabelSceneFunc() {
    const f = sceneOf.call(this)
    const g = f && labelGroupOf(this)
    if (!g) return f
    const node = this
    return function minLabelScene(context, shape) {
      const ml = g.getAttr('minLabel')
      const s = Math.abs(g.getAbsoluteScale().y) || 1
      const { k, sx, sy } = labelPlace(ml, s)
      g._dimGrow = k                                                       // (dimDraw.jsx DimBacking pads by screen px)
      const isText = node.className === 'Text'
      if (isText) { node._mtPx = node.fontSize() * (Math.abs(node.getAbsoluteScale().y) || 1) * k; node._mtClip = textClipped(node) }
      const r = screenBox(node, isText ? textBox(node) : node.getSelfRect())
      node._mtRect0 = r; node._mtFloor = ml.floor || 0                    // (tests) its box at the real size, and its minimum
      if (k === 1 && !sx && !sy) { node._mtRect = r; return f.call(node, context, shape) }
      const A = g.getAbsoluteTransform().point(ml.at)
      node._mtRect = growBox(r, A, k, sx * s, sy * s)
      context.save()
      context.transform(...extraFor(node, g, ml.at, k, sx, sy))
      f.call(node, context, shape)
      context.restore()
    }
  }
}
