// canvas2/dimDraw.jsx — (style-pass; design/STYLE.md §4) a dimension's parts on the canvas, at the SAME SCREEN SIZE at every
// zoom: its line 1 px (1.5 px while it changes, or selected), its end ticks 1.5 px at 45°, 8 px long, its extension lines
// 1 px from 2 px off the object to 4 px past the line — all theme/style.js DIM. The layouts (render/labelOps.js, dimChain.js,
// doorAnnot.js …) stay in drawing units, so the PDF prints the same dimension at the sheet's scale; here each part is
// re-drawn round its drawing-unit place at its screen size. Decoration only: nothing listens.
import { Line, Shape } from 'react-konva'
import { DIM, C } from '../theme/style'

/** The screen scale a shape is drawn at (world → stage px). */
export const screenScale = (shape) => Math.abs(shape.getAbsoluteScale().x) || 1

/** A dimension line: screen width (DIM.line; `bold` — changing while dragged, or selected — DIM.drag.line). */
export function DimLine({ points, stroke = DIM.color, bold = false, dash, opacity = 1, name }) {
  return <Line name={name} points={points} stroke={stroke} strokeWidth={bold ? DIM.drag.line : DIM.line} dash={dash} opacity={opacity}
    strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />
}

/** A dimension's end tick at (x, y): a 45° slash, DIM.tick.length screen px long, DIM.tick.width wide. `dir`: the dimension
 *  line's direction ([1, 0] level, [0, 1] upright) — the tick leans 45° off it. */
export function DimTick({ x, y, dir = [1, 0], stroke = DIM.color, opacity = 1, name = 'dim-tick' }) {
  const a = Math.atan2(dir[1], dir[0]) - (DIM.tick.angle * Math.PI) / 180
  const ux = Math.cos(a), uy = Math.sin(a)
  return (
    <Shape name={name} x={x} y={y} stroke={stroke} strokeWidth={DIM.tick.width} strokeScaleEnabled={false} opacity={opacity}
      perfectDrawEnabled={false} listening={false}
      sceneFunc={(ctx, shape) => {
        const h = DIM.tick.length / 2 / screenScale(shape)
        ctx.beginPath(); ctx.moveTo(-ux * h, -uy * h); ctx.lineTo(ux * h, uy * h); ctx.strokeShape(shape)
      }} />
  )
}

/** An extension line from the object at `from` to the dimension line at `to` (world px): drawn from DIM.ext.gap screen px off
 *  the object to DIM.ext.past screen px past the line. */
export function DimExt({ from, to, stroke = DIM.color, opacity = 1, name = 'dim-ext' }) {
  const dx = to[0] - from[0], dy = to[1] - from[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L
  return (
    <Shape name={name} extFrom={from} extTo={to} stroke={stroke} strokeWidth={DIM.ext.width} strokeScaleEnabled={false} opacity={opacity}
      perfectDrawEnabled={false} listening={false}
      sceneFunc={(ctx, shape) => {
        const s = screenScale(shape), g = DIM.ext.gap / s, p = DIM.ext.past / s
        if (L <= g) return
        ctx.beginPath(); ctx.moveTo(from[0] + ux * g, from[1] + uy * g); ctx.lineTo(to[0] + ux * p, to[1] + uy * p); ctx.strokeShape(shape)
      }} />
  )
}

/** The backing behind a dimension's value: the canvas colour, DIM.text.backing screen px each side of its text. It sits in
 *  the value's label group (minText.js grows it with the text): `cx, cy` its centre, `tw` the text's width and `fs` its
 *  height (world px, at the real size). */
export function DimBacking({ cx, cy, tw, fs, fill = C.white, name = 'dim-backing' }) {
  return (
    <Shape name={name} fill={fill} perfectDrawEnabled={false} listening={false}
      sceneFunc={(ctx, shape) => {
        // inside its label group: the group grows it by k, so the backing's screen padding is divided by s · k there — the
        // padding is added here in this shape's own units, whose scale is s (the group's growth is applied around it)
        const s = screenScale(shape), k = shape.getParent()?._dimGrow || 1, b = DIM.text.backing / (s * k)
        const w = tw + 2 * b, h = fs * 1.2
        ctx.beginPath(); ctx.rect(cx - w / 2, cy - h / 2, w, h); ctx.fillShape(shape)
      }} />
  )
}

/** The direction of a line op's points: [1, 0] or [0, 1] (or the unit vector). */
export const dirOf = (p) => { const dx = p[2] - p[0], dy = p[3] - p[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L] }
