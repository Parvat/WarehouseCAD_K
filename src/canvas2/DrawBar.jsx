// DrawBar.jsx — the drawing tools' previews (d1-polish: the Draw bar and the Text bar are gone; the name stays) (D1, design/drawbar.png; utils/drawTool.js):
//   DrawBar      "Draw": the shape switch (Line · Polyline · Rectangle · Circle · Polygon), Stroke colour and width (px),
//                Fill, Solid | Dashed, Close (a polyline), Done, ✕ — in the Add door bar's place (top 76), its hint below
//   TextBar      "Text": Size (the real text height, inches — the Text panel's numbers), B, I, Colour, Left · Centre ·
//                Right, Done, ✕
//   DrawPreview  the shape being drawn, its live length on each segment (a typed one in its place), the snap guides
//   TextEditor   the text being typed, over the canvas where it was clicked (Enter: a new line; Esc finishes)
//   useDrawKeys  a length typed + Enter, Backspace (the last point / digit), Enter (finish), Esc (end)

import { useEffect, useRef, useState } from 'react'
import { nanoid } from 'nanoid'
import { Line, Group, Text, Circle, Rect } from 'react-konva'
import { useCanvasStore } from '../store/useCanvasStore'
import { HOME_TOOL } from '../utils/homeTool'
import { textOwnsKey } from '../utils/typing'
import { ftIn } from '../utils/bom'
import { useTextSizes, textLz } from '../utils/textSizes'
import { layoutText, fontSpec } from '../utils/textLayout'
import { SELECT_BLUE } from '../theme/tokens'
import { B, MONO, modePill, Sep, Seg, CloseBtn, barBtn, btnClass } from '../studio/barParts'
import { SizeInput } from '../studio/textSizeCard'
import { useView, toScreen, useLiveObjects } from './live'
import { Swatch } from '../studio/Swatch'
export { Swatch }
import { isPointShape, shapePoints, drawnGeom, elbowBendAt, lengthLabelAt, drawnLength } from '../render/drawnShapes'
import { styleFor } from '../utils/drawStyles'
import { DrawnBody } from './shapes'
import { angleOf, angleShown, useShapePoint, useLengthEdit, setDrawnLength, feetOf, kindOfShape } from '../utils/drawTool'
import { POINT_HANDLE_PX } from './SectionShape'
import {
  DRAW_SHAPES, DRAW_COLORS, useDrawTool, shapeOfTool, toolOfShape, twoPoint, typedPoint, commitShape, endDraw, cancelDraw,
  commitText, textFields, pickDrawTool, shapeObject,
} from '../utils/drawTool'
import { TOOLS } from '../constants'
import { T_FS, T_FW } from '../studio/type.js'
import { C, PLAN_KEPT, planTint } from '../theme/style'   // (style-pass) theme/style.js tokens

/** (d1-fixes) A text finished (Esc, Done, a click elsewhere): Select with it selected; nothing typed — the home tool. */
export function finishText(store) {
  const made = commitText(store, nanoid)
  useDrawTool.setState({ keep: false })
  if (made) { store.getState().setActiveTool(TOOLS.SELECT); store.getState().selectObject(made.id, false) }
  else store.getState().setActiveTool(HOME_TOOL)
  return made
}
/** (round2 8) A text being edited again, cancelled (Esc): its words as they were, Select on, the text selected. */
export function cancelText(store) {
  const t = useDrawTool.getState().text
  useDrawTool.setState({ text: null, keep: false })
  store.getState().setActiveTool(TOOLS.SELECT)
  if (t?.id && store.getState().objects.some(o => o.id === t.id)) store.getState().selectObject(t.id, false)
}

const word = { color: B.muted, fontSize: T_FS.value, fontWeight: T_FW.value }
const HINT = PLAN_KEPT.color.steel
const valueBox = { height: 26, width: 44, padding: '0 8px', borderRadius: 6, background: B.inset, fontFamily: MONO, fontSize: T_FS.value, fontWeight: T_FW.value, color: B.strong, border: 0, boxSizing: 'border-box' }

/* (d1-polish) no Draw bar and no Text bar: nothing shows while a draw tool is on — a new shape or text starts with its
   kind's last used style (utils/drawStyles.js) and is styled on the selection bar once drawn (it is selected). */

const LEN_FS = 10
/* (the mockups) the green of a snap ring, the close ring and the typing pill; the angle's brown */
const SNAP_GREEN = PLAN_KEPT.color.pine, ANGLE = PLAN_KEPT.color.brownAmber
/** A pill on the canvas, screen-size (it is chrome, not drawing — CLAUDE.md Rule 8): green, white words. */
function Pill({ x, y, text, name, z, color = SNAP_GREEN }) {
  const fs = 11 / z, padX = 8 / z, h = 20 / z, w = String(text).length * fs * 0.58 + 2 * padX
  return (
    <Group name={name} listening={false}>
      <Rect x={x} y={y} width={w} height={h} cornerRadius={h / 2} fill={color} listening={false} />
      <Text name={name + '-text'} x={x} y={y} width={w} height={h} align="center" verticalAlign="middle" text={text} fontSize={fs} fontStyle={PLAN_KEPT.weight.semibold} fontFamily="'Plus Jakarta Sans', system-ui, sans-serif" fill={C.white} listening={false} />
    </Group>
  )
}
/** The shape being drawn (the d1-final mockups): its outline as it will be (its own stroke and fill) — the segment to the
 *  pointer a dashed rubber band — the points placed (small squares), a live length on each segment (a rectangle: its
 *  width and height; a circle: its radius), the angle at the pointer (a line, a polyline), a length being typed in a
 *  green pill by the pointer ("30x14 | typing…"), the snap guides and ring with what it snapped to ("wall face"), and at
 *  the first point a green ring and "close". Lengths at the door chain's real text height (CLAUDE.md Rule 8). */
export function DrawPreview() {
  const tool = useCanvasStore(s => s.activeTool), shape = shapeOfTool(tool)
  const s = useDrawTool(), gs = useCanvasStore(st => st.gridSize) || 40
  const u = 1 / textLz('doorValue', gs, null, useTextSizes(t => t.sizes))
  const z = useView().zoom || 1
  if (!shape) return null
  const live = s.typed != null && s.pts.length ? (typedPoint(shape, s.pts[s.pts.length - 1], s.at, s.typed, gs) || s.at) : s.at
  const all = live && s.pts.length ? [...s.pts, live] : (s.at ? [...s.pts, s.at] : s.pts)
  const fs = LEN_FS * u
  const words = (len) => ftIn((len / gs) * 12)
  const label = (a, b, text, key, side = 1, color = SELECT_BLUE) => {
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, L = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const nx = (-(b.y - a.y) / L) * side, ny = ((b.x - a.x) / L) * side, off = fs * 1.1
    const tw = String(text).length * fs * 0.6 + fs * 0.4, th = fs * 1.4
    return <Text key={key} name={'draw-length:' + key} x={mx + nx * off - tw / 2} y={my + ny * off - th / 2} width={tw} height={th} align="center" verticalAlign="middle"
      text={text} fontSize={fs} fontFamily="'Plus Jakarta Sans', system-ui, sans-serif" fill={color} listening={false} />
  }
  // (d1-polish) as it will be: its kind's last used style
  const ks = styleFor(kindOfShape(shape)), sw = ks.strokeWidth || 2
  const stroke = { stroke: ks.stroke, strokeWidth: sw, dash: ks.dashed ? [Math.max(4, sw * 3), Math.max(3, sw * 2)] : undefined, strokeScaleEnabled: false, listening: false, lineJoin: 'round', lineCap: 'round' }
  const fill = ks.fill && !ks.noFill ? ks.fill : undefined
  const parts = []
  const end = all.length ? all[all.length - 1] : null
  const angleAt = (a, b, key) => <Text key={key} name="draw-angle" x={b.x + 10 / z} y={b.y - fs * 0.7} text={angleShown(a, b) + '°'} fontSize={fs} fontFamily="'Plus Jakarta Sans', system-ui, sans-serif" fill={ANGLE} listening={false} />
  if (all.length >= 2) {
    if (shape === 'rect') {
      const [a, b] = all, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y)
      parts.push(<Line key="r" name="draw-draft" points={[x, y, x + w, y, x + w, y + h, x, y + h]} closed fill={fill} opacity={0.9} {...stroke} dash={stroke.dash || [6, 4]} />)
      parts.push(label({ x, y }, { x: x + w, y }, words(w), 'w', -1))
      parts.push(label({ x: x + w, y }, { x: x + w, y: y + h }, words(h), 'h', -1))
    } else if (shape === 'arrow' || shape === 'elbow' || shape === 'block') {
      const tmp = shapeObject(shape, [all[0], end], s, z, gs)
      if (tmp) {
        parts.push(<Group key="a" name="draw-draft" opacity={0.9} listening={false}><DrawnBody obj={{ ...tmp, id: 'draft' }} gs={gs} /></Group>)
        // (d1-trim) an arrow and an elbow arrow are annotations: no length, no angle; a block arrow keeps its
        if (shape === 'block') parts.push(label(all[0], end, words(Math.hypot(end.x - all[0].x, end.y - all[0].y)), 'seg1'))
      }
      if (shape === 'block') parts.push(angleAt(all[0], end, 'ang'))
    } else if (shape === 'circle') {
      const [c, e] = all, r = Math.hypot(e.x - c.x, e.y - c.y)
      parts.push(<Circle key="c" name="draw-draft" x={c.x} y={c.y} radius={r} fill={fill} opacity={0.9} {...stroke} />)
      parts.push(<Line key="rad" points={[c.x, c.y, e.x, e.y]} stroke={SELECT_BLUE} strokeWidth={PLAN_KEPT.lw.w1} dash={[4, 3]} strokeScaleEnabled={false} listening={false} />)
      parts.push(label(c, e, 'R ' + words(r), 'r'))
    } else {
      const closed = shape === 'polyline' && s.closed
      // the placed segments solid; the one to the pointer a dashed rubber band
      const placed = all.slice(0, -1)
      if (shape === 'line') parts.push(<Line key="l" name="draw-draft" points={[all[0].x, all[0].y, end.x, end.y]} {...stroke} />)
      else {
        if (placed.length >= 2) parts.push(<Line key="p" name="draw-draft" points={placed.flatMap(p => [p.x, p.y])} closed={false} {...stroke} />)
        parts.push(<Line key="band" name="draw-band" points={[all[all.length - 2].x, all[all.length - 2].y, end.x, end.y]} stroke={ks.stroke} strokeWidth={sw} dash={[6, 4]} strokeScaleEnabled={false} listening={false} />)
      }
      // (d1-trim) a line is an annotation: no length or angle while it is drawn; a polyline keeps its
      if (shape !== 'line') {
        for (let i = 1; i < all.length; i++) parts.push(label(all[i - 1], all[i], words(Math.hypot(all[i].x - all[i - 1].x, all[i].y - all[i - 1].y)), 'seg' + i))
        parts.push(angleAt(all[all.length - 2], end, 'ang'))
      }
      if (closed && all.length >= 3) parts.push(<Line key="close" points={[end.x, end.y, all[0].x, all[0].y]} stroke={SELECT_BLUE} strokeWidth={PLAN_KEPT.lw.w1} dash={[4, 3]} strokeScaleEnabled={false} listening={false} />)
    }
  }
  const sq = 6 / z
  const ringAt = s.closing && s.pts.length ? s.pts[0] : (s.snap && s.at ? s.at : null)
  return (
    <Group name="draw-preview" listening={false}>
      {parts}
      {s.pts.map((p, i) => <Rect key={'pt' + i} name="draw-point" x={p.x - sq / 2} y={p.y - sq / 2} width={sq} height={sq} fill={C.white} stroke={PLAN_KEPT.color.drawMuted} strokeWidth={PLAN_KEPT.lw.w1} strokeScaleEnabled={false} listening={false} />)}
      {s.at && !s.pts.length && !s.snap && <Circle name="draw-cursor" x={s.at.x} y={s.at.y} radius={3 / z} fill={SELECT_BLUE} listening={false} />}
      {s.guides.map((g, i) => <Line key={'g' + i} name="draw-snap-guide" points={g.axis === 'x' ? [g.val, g.from, g.val, g.to] : [g.from, g.val, g.to, g.val]} stroke={PLAN_KEPT.color.green500} strokeWidth={PLAN_KEPT.lw.w1} dash={[6, 3]} opacity={0.9} strokeScaleEnabled={false} listening={false} />)}
      {/* the snap: a green ring on the point, and what it snapped to; at the first point: "close" (d1-fixes: draw-close) */}
      {ringAt && <Circle name={s.closing ? 'draw-close' : 'draw-snap-ring'} x={ringAt.x} y={ringAt.y} radius={7 / z} stroke={SNAP_GREEN} strokeWidth={PLAN_KEPT.lw.w2} strokeScaleEnabled={false} listening={false} />}
      {ringAt && <Pill name={s.closing ? 'draw-close-pill' : 'draw-snap-pill'} x={ringAt.x + 12 / z} y={ringAt.y - 30 / z} text={s.closing ? 'close' : s.snap} z={z} />}
      {/* a length being typed: the green pill by the pointer */}
      {s.typed != null && end && <Pill name="draw-typing" x={end.x + 10 / z} y={end.y + 10 / z} text={s.typed} z={z} />}
    </Group>
  )
}

/** (d1-final) The Text tool's box being dragged: its wrap width (a dashed frame). */
export function TextBoxDraft() {
  const b = useDrawTool(s => s.textPress)
  if (!b) return null
  return <Rect name="text-box-draft" x={Math.min(b.x0, b.x1)} y={Math.min(b.y0, b.y1)} width={Math.abs(b.x1 - b.x0)} height={Math.abs(b.y1 - b.y0)} stroke={SELECT_BLUE} strokeWidth={PLAN_KEPT.lw.w1} dash={[5, 4]} strokeScaleEnabled={false} listening={false} />
}

/** A selected shape's marks (d1-fixes, d1-final mockups): a polyline's points — white squares (the one picked filled)
 *  — and its sides' middles, blue dots (a press on a point drags it, on a side drags that side, a double-click on a
 *  side adds a point: useCanvasInteraction.js, Canvas2.jsx); a line's length · angle along it (two end handles, no box). */
export function ShapePointHandles({ obj: picked }) {
  const zoom = useView().zoom || 1, gs = useCanvasStore(st => st.gridSize) || 40
  const u = 1 / textLz('doorValue', gs, null, useTextSizes(t => t.sizes))
  const pickedPt = useShapePoint()
  const live = useLiveObjects(), obj = live.find(o => o.id === picked?.id) || picked     // where it is drawn now (live.js)
  // (d1-trim) a line, an arrow: annotations — no length or angle label when selected (its two end handles only)
  if (obj && obj.type === 'line' && Number.isFinite(obj.x1)) return null
  // (d2-arrows) an elbow's bend: a blue dot on its middle segment (a drag moves the bend) — no length label (d1-trim)
  if (obj && obj.type === 'elbow' && Number.isFinite(obj.x1)) { const d = elbowBendAt(obj); return <Circle name="elbow-bend" x={d.x} y={d.y} radius={4 / zoom} fill={SELECT_BLUE} listening={false} /> }
  if (!isPointShape(obj)) return null
  const s = POINT_HANDLE_PX / zoom, P = shapePoints(obj), n = P.length, closed = obj.type === 'polygon' || !!obj.closed
  return (
    <Group name="shape-points" listening={false}>
      {P.slice(0, closed ? n : n - 1).map((a, i) => { const b = P[(i + 1) % n]; return <Circle key={'m' + i} name="shape-side" x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2} radius={3.5 / zoom} fill={SELECT_BLUE} listening={false} /> })}
      {P.map(([x, y], i) => { const on = pickedPt.id === obj.id && pickedPt.i === i; return <Rect key={i} name={on ? 'shape-point-picked' : 'shape-point'} x={x - s / 2} y={y - s / 2} width={s} height={s} fill={on ? SELECT_BLUE : C.white} stroke={SELECT_BLUE} strokeWidth={PLAN_KEPT.lw.w1_5} strokeScaleEnabled={false} listening={false} /> })}
    </Group>
  )
}

/** The text being typed: a field over the canvas where the click was, at the text's real size on screen and in its
 *  style; Enter starts a new line, Esc (useDrawKeys) finishes it. */
export function TextEditor() {
  const t = useDrawTool(s => s.text), s = useDrawTool()
  const view = useView(), gs = useCanvasStore(st => st.gridSize) || 40
  const ref = useRef(null)
  useEffect(() => {
    if (!t) return
    const go = () => ref.current && document.activeElement !== ref.current && ref.current.focus()
    go(); const r = requestAnimationFrame(go)
    return () => cancelAnimationFrame(r)
  }, [!!t, t?.x, t?.y])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return null
  // a text edited again (d1-final): its own style; a new one: the bar's
  const own = t.id ? useCanvasStore.getState().objects.find(o => o.id === t.id) : null
  const f = own ? { fontSize: own.fontSize, textIn: own.textIn, bold: own.bold, italic: own.italic, fill: own.fill, align: own.align || 'left', lineHeight: own.lineHeight ?? 1.25, fontFamily: own.fontFamily || textFields(s, gs).fontFamily } : textFields(s, gs)
  const z = view.zoom || 1
  const L = layoutText({ ...f, text: t.value || ' ', ...(t.width ? { width: t.width } : {}) })
  const w = (t.width ? t.width : Math.max(L.width, f.fontSize)) * z + 8, h = Math.max(1, L.lines.length) * L.lineH * z + 4
  const top = toScreen(view, { x: t.x, y: t.y - f.fontSize })
  const shift = f.align === 'center' ? '-50%' : f.align === 'right' ? '-100%' : '0'
  // (d1-final) pasted words keep their lines (Windows' CR LF read as one new line)
  const paste = (e) => {
    const txt = e.clipboardData?.getData('text/plain')
    if (txt == null) return
    e.preventDefault()
    const el = e.currentTarget, v = String(t.value ?? ''), a = el.selectionStart ?? v.length, b = el.selectionEnd ?? v.length
    const ins = txt.split(String.fromCharCode(13, 10)).join(String.fromCharCode(10)).split(String.fromCharCode(13)).join(String.fromCharCode(10))
    useDrawTool.setState({ text: { ...useDrawTool.getState().text, value: v.slice(0, a) + ins + v.slice(b) } })
  }
  return (
    <textarea ref={ref} aria-label="Text being typed" data-text-editor value={t.value} spellCheck={false} wrap={t.width ? 'soft' : 'off'} onPaste={paste}
      onChange={e => useDrawTool.setState({ text: { ...useDrawTool.getState().text, value: e.target.value } })}
      onMouseDown={e => e.stopPropagation()}
      style={{ position: 'absolute', left: top.x, top: top.y - 2, width: w, height: h, transform: `translateX(${shift})`, zIndex: 120, resize: 'none', overflow: 'hidden',
        padding: 0, margin: 0, border: `1px dashed ${SELECT_BLUE}`, outline: 'none', background: planTint(C.white, 0.6), color: f.fill,
        font: fontSpec({ ...f, fontSize: f.fontSize * z, fontFamily: `'${f.fontFamily}', sans-serif` }), lineHeight: L.lineH * z + 'px', textAlign: f.align, whiteSpace: t.width ? 'pre-wrap' : 'pre' }} />
  )
}

/** The drawing tools' keys (capture, before the app's shortcuts): a length typed (digits, ', ", a point; a rectangle's
 *  x or a comma) into the segment being drawn, Backspace (a digit typed, else the last point), Enter (the typed length;
 *  else a polyline / polygon finished), Esc (the text finished / the tool ended). */
export function useDrawKeys(on, textOn) {
  useEffect(() => {
    if (!on && !textOn) return
    const key = (e) => {
      const st = useCanvasStore.getState(), s = useDrawTool.getState()
      if (textOn || s.text) {
        /* (round2 8 — edit in place, one rule for every plan label) a text double-clicked to edit it: Enter applies, Shift+Enter
           a new line, Esc cancels (its words as they were) */
        if (s.text?.id) {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); finishText(useCanvasStore) }
          else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelText(useCanvasStore) }
          return
        }
        // the text tool: Esc finishes the text and ends the tool (Enter is the text's own new line)
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishText(useCanvasStore) }
        return
      }
      if (textOwnsKey(e)) return                                   // a field of the bar being typed in owns its keys
      const shape = shapeOfTool(st.activeTool)
      if (!shape) return
      const gs = st.gridSize || 40, last = s.pts[s.pts.length - 1]
      if (last && !(shape === 'line' || shape === 'arrow' || shape === 'elbow') && (/^[0-9.'"]$/.test(e.key) || (s.typed != null && /^[ x,×*<]$/i.test(e.key)) || (shape === 'circle' && s.typed == null && /^[rd]$/i.test(e.key)))) { e.preventDefault(); e.stopPropagation(); useDrawTool.setState({ typed: (s.typed ?? '') + e.key }); return }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        if (s.typed != null) { e.preventDefault(); e.stopPropagation(); useDrawTool.setState({ typed: s.typed.slice(0, -1) || null }); return }
        if (s.pts.length) { e.preventDefault(); e.stopPropagation(); useDrawTool.setState({ pts: s.pts.slice(0, -1), press: null }); return }
        return
      }
      if (e.key === 'Enter') {
        if (s.typed != null && last) {
          e.preventDefault(); e.stopPropagation()
          const p = typedPoint(shape, last, s.at, s.typed, gs)
          if (!p) { useDrawTool.setState({ typed: null }); return }
          if (twoPoint(shape)) commitShape(useCanvasStore, shape, [last, p], st.zoom, nanoid)
          else useDrawTool.setState({ pts: [...s.pts, p], typed: null })
          return
        }
        if (!twoPoint(shape) && s.pts.length) { e.preventDefault(); e.stopPropagation(); commitShape(useCanvasStore, shape, s.pts, st.zoom, nanoid) }
        return
      }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endDraw(useCanvasStore, shape, st.zoom) }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [on, textOn])
}

