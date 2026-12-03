// pbOverhang.js — (pb-round6 2) A PUSH-BACK'S PALLETS PAST ITS BACK: a pallet that does not fit the rack's depth chain keeps
// its real size and place from the front, so its part past the back hangs over. The rack's outline, posts and dimensions
// stay at the chain's depth; only what is drawn, seen and grabbed reaches over the back (its local top): the selection and
// hover outlines, the handles, the click, the box select. One place for how far, where and the words. Pure.
import { laneSpec, pbShortDeep } from './laneEngine'
import { fmtLen } from '../utils/copyChange'
import { isDefaultUnits } from '../utils/units'

/** How far its last pallet hangs past the back, inches (0: it fits; any other rack; a rack saved before the chain). */
export function pbOverhangIn(o, gridSize = 40) {
  if (o?.type !== 'rack_pushback' || !o.depthChain) return 0
  const s = laneSpec(o, gridSize)
  return pbShortDeep(s) ? Math.max(0, s.deep * s.palletDIn - s.depthIn) : 0
}
/** The same, world px. */
export const pbOverhangPx = (o, gridSize = 40) => (o?.type === 'rack_pushback' && o.depthChain ? (pbOverhangIn(o, gridSize) / 12) * gridSize : 0)

/** Its box `b` (local, before its turn) grown over the overhang — what is selected and grabbed. The box itself when nothing hangs. */
export function withOverhang(o, b, gridSize = 40) {
  const v = b ? pbOverhangPx(o, gridSize) : 0
  return v ? { ...b, y: b.y - v, height: b.height + v } : b
}
const turnOf = (o) => { const a = ((o.rotation || 0) * Math.PI) / 180; return { c: Math.cos(a), s: Math.sin(a), cx: o.x + o.width / 2, cy: o.y + o.height / 2 } }
/** The part past the back, as a world box { x, y, w, h } (turned as the rack is), or null. */
export function overhangBox(o, gridSize = 40) {
  const v = pbOverhangPx(o, gridSize)
  if (!v) return null
  const t = turnOf(o), p = [[o.x, o.y - v], [o.x + o.width, o.y - v], [o.x, o.y], [o.x + o.width, o.y]]
    .map(([x, y]) => [t.cx + (x - t.cx) * t.c - (y - t.cy) * t.s, t.cy + (x - t.cx) * t.s + (y - t.cy) * t.c])
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
/** Does world point (wx, wy) sit on the part past the back? */
export function onOverhang(o, wx, wy, gridSize = 40) {
  const v = pbOverhangPx(o, gridSize)
  if (!v) return false
  const t = turnOf(o), dx = wx - t.cx, dy = wy - t.cy, x = t.cx + dx * t.c + dy * t.s, y = t.cy - dx * t.s + dy * t.c
  return x >= o.x && x <= o.x + o.width && y >= o.y - v && y <= o.y
}
/** A world box { x, y, width, height } of the rack, with its overhang. */
export function worldWithOverhang(o, b, gridSize = 40) {
  const q = b ? overhangBox(o, gridSize) : null
  if (!q) return b
  const x = Math.min(b.x, q.x), y = Math.min(b.y, q.y)
  return { x, y, width: Math.max(b.x + b.width, q.x + q.w) - x, height: Math.max(b.y + b.height, q.y + q.h) - y }
}
/** The note beside it, on the plan and in the side view: 'overhangs 6"' (null: nothing hangs). */
export function overhangWords(o, gridSize = 40) {
  const v = pbOverhangIn(o, gridSize)
  if (!v) return null
  return `overhangs ${isDefaultUnits() && v < 12 ? `${Math.round(v * 100) / 100}"` : fmtLen((v / 12) * gridSize, gridSize)}`
}
