import { useEffect, useRef } from 'react'
import { Group, Rect, Text, Line } from 'react-konva'
import { useCanvasStore } from '../store/useCanvasStore'
import { useLayoutCheck } from '../utils/layoutCheck'
import { useDragPreview } from './dragPreview'
import { useView } from './live'
import { problemColor, problemFill } from '../render/problemColor'   // (style-pass; STYLE.md §6)
import { C, PLAN, PLAN_KEPT, PLAN_TEXT_MIN, FONT } from '../theme/style'

/* Check layout's highlight: the PROBLEM of the clicked item (utils/
   layoutCheck.js) — an aisle gap shaded with "7' · needs 8'", an overlap
   area, the upright frames a column stands on, a too-short bay, a rack's
   outline — and, for blocked pallets, the X marks themselves: a glowing X on
   exactly each blocked position. It pulses for a moment, then stays until the next click
   on the canvas or the next check. Pure paint: listening={false}, so the
   click that follows goes to whatever is under it. */

const PULSE_MS = 1400

export function IssueHighlight() {
  const hl = useLayoutCheck(s => s.highlight)
  const zoom = useView().zoom
  const ref = useRef(null)
  /* kept shapes, moved with what they mark (live.js): the whole highlight while every rack it names is dragged; a shape
     that names its own rack (`id`) with that rack */
  const moved = useDragPreview(s => s.ids), ddx = useDragPreview(s => s.dx), ddy = useDragPreview(s => s.dy)
  const all = !!moved && !!hl?.ids?.length && hl.ids.every(id => moved.has(id))
  const off = (s) => (!all && moved && s.id && moved.has(s.id) ? { ...s, x: s.x + ddx, y: s.y + ddy } : s)

  useEffect(() => {
    const g = ref.current
    if (!g || !hl) return
    let raf = 0
    const t0 = performance.now()
    const step = (t) => {
      const e = t - t0
      // (bom-setups B2) a rack item's arrow or chip pulses once; the rest three beats, as before
      const beats = hl.once ? 1 : 3, ms = hl.once ? PULSE_MS / 2 : PULSE_MS
      if (e >= ms) { g.opacity(1); g.getLayer()?.batchDraw(); return }
      g.opacity(0.35 + 0.65 * Math.abs(Math.cos((e / ms) * Math.PI * beats)))
      g.getLayer()?.batchDraw()
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [hl])

  if (!hl || !hl.shapes.length) return null
  const fs = PLAN_TEXT_MIN.size / zoom, pad = 4 / zoom
  // (style-pass; STYLE.md §6) a problem: its outline in the error red or the warning amber, with a 14 % fill of it
  const shapes = hl.shapes.map(off).map(s => ({ ...s, color: problemColor(s.color) }))
  return (
    <Group ref={ref} name="issue-highlight" listening={false} x={all ? ddx : 0} y={all ? ddy : 0}>
      {shapes.filter(s => s.mode === 'xmark').map((s, i) => (
        <Group key={'x' + i} name="issue-hl:xmark" x={s.x} y={s.y} listening={false}>
          <Rect width={s.w} height={s.h} fill={problemFill(s.color)} stroke={s.color} strokeWidth={PLAN_KEPT.lw.w1_5} strokeScaleEnabled={false}
            shadowColor={s.color} shadowBlur={14} shadowOpacity={0.9} listening={false} />
          <Line points={[0, 0, s.w, s.h]} stroke={s.color} strokeWidth={PLAN_KEPT.lw.w3} strokeScaleEnabled={false} shadowColor={s.color} shadowBlur={10} listening={false} />
          <Line points={[s.w, 0, 0, s.h]} stroke={s.color} strokeWidth={PLAN_KEPT.lw.w3} strokeScaleEnabled={false} shadowColor={s.color} shadowBlur={10} listening={false} />
        </Group>
      ))}
      {shapes.filter(s => s.mode !== 'xmark').map((s, i) => (
        <Rect key={'s' + i} name={'issue-hl:' + s.mode} x={s.x} y={s.y} width={s.w} height={s.h}
          fill={problemFill(s.color)} stroke={s.color} strokeWidth={s.mode === 'outline' ? PLAN_KEPT.lw.w3 : PLAN_KEPT.lw.w1_5}
          dash={s.mode === 'outline' ? PLAN_KEPT.ghostDash : undefined} strokeScaleEnabled={false} perfectDrawEnabled={false} listening={false} />
      ))}
      {shapes.filter(s => s.label).map((s, i) => {
        const w = s.label.length * fs * 0.62 + pad * 2, h = fs + pad * 2
        return (
          <Group key={'l' + i} name="issue-hl-label" x={s.x + s.w / 2 - w / 2} y={s.y + s.h / 2 - h / 2} listening={false}>
            <Rect width={w} height={h} fill={s.color} cornerRadius={3 / zoom} listening={false} />
            <Text text={s.label} width={w} height={h} align="center" verticalAlign="middle" fontSize={fs}
              fontFamily={PLAN_KEPT.monoFont} fontStyle={PLAN_KEPT.weight.bold} fill={C.white} listening={false} />
          </Group>
        )
      })}
    </Group>
  )
}
