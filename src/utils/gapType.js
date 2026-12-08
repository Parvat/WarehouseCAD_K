// gapType.js — (dimensions, section D) a gap's dimension typed: which rows move, by how much, or why not. Pure: the edit box
// (canvas2/GapEdit.jsx) shows the plan live — the rows that will move in blue with an arrow — and applies it on Enter.
//
//   a gap between two rows (an aisle, a wall to its first row): the row on the far side (right or below) moves, and with
//     Move: All after (the default) every row past it in the same rows' run too; This row — that row alone;
//   the last row to the wall (the wall is the far side and stays): that row moves;
//   a flue: the double row's flue (one rack's field).
// Refused: 0 or less; a row pushed through the wall ("Max 13′ 2″ — R12 would hit the wall"); a locked row ("R5 is locked").
import { rackFootprint } from '../generate/rackFootprint'
import { innerOutline } from './floorGeom'
import { pickableIn } from './layers'
import { fmtPx } from './units'
import { rackNumbersNow } from './rackLines'
import { lineNamer } from './lineNames'
import { create } from 'zustand'

const RACK = /^rack_/, FP = /^fp_/

/** The Move switch for a typed gap: 'after' (All after — the default) | 'row' (This row), remembered in the browser. */
const KEY = 'trace.gapMove.v1'
const read = () => { try { return localStorage.getItem(KEY) === 'row' ? 'row' : 'after' } catch { return 'after' } }
export const useGapMove = create(() => ({ mode: read() }))
export function setGapMove(mode) {
  const m = mode === 'row' ? 'row' : 'after'
  useGapMove.setState({ mode: m })
  try { localStorage.setItem(KEY, m) } catch { /* private window: this session only */ }
}

/** A rack's name on the plan (R12, D3 …), else its type. */
export function rackName(objects, id, gs = 40, T = null) {
  const lines = rackNumbersNow(objects, gs), nm = lineNamer(objects, T, gs)
  const l = lines.find(q => (q.ids || []).includes(id))
  return l ? nm(l.no) : 'a rack'
}

function buildingOf(objects, f, gs) {
  const cx = f.x + f.w / 2, cy = f.y + f.h / 2
  for (const fp of objects.filter(o => o && FP.test(o.type || ''))) {
    const p = innerOutline(fp, gs), xs = p.map(q => q.x), ys = p.map(q => q.y)
    const B = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
    if (cx >= B.x0 && cx <= B.x1 && cy >= B.y0 && cy <= B.y1) return B
  }
  return null
}

/** The plan for typing `ft` (feet) into gap `g` ({ kind: 'aisle' | 'wall-lo' | 'wall-hi' | 'flue', isHoriz, gapLo, gapHi,
 *  rackId?, rowIds? }) with Move `mode` → { ok: true, ids, dx, dy, d, patch? } | { ok: false, error }. */
export function planGapType(objects, gs, g, ft, mode = 'after', { layers = null, T = null } = {}) {
  if (!(Number.isFinite(ft)) || ft <= 0) return { ok: false, error: 'Type a length above 0' }
  const want = ft * gs, now = g.gapHi - g.gapLo, d = want - now
  if (Math.abs(d) < 1e-6) return { ok: true, ids: [], dx: 0, dy: 0, d: 0 }
  const racks = objects.filter(o => o && RACK.test(o.type || ''))
  const byId = new Map(racks.map(r => [r.id, r]))
  if (g.kind === 'flue') {
    const r = byId.get(g.rackId)
    if (!r) return { ok: false, error: 'That rack is gone' }
    if (!pickableIn(layers || [])(r)) return { ok: false, error: `${rackName(objects, r.id, gs, T)} is locked` }
    const flueIn = Math.round(ft * 12 * 16) / 16, grow = ((flueIn - (r.flueSpaceIn ?? 9)) / 12) * gs
    // the rack grows across by the change, its first half where it is
    const f = rackFootprint(r)
    const patch = f.rotated ? { flueSpaceIn: flueIn, height: r.height + grow, x: r.x + grow / 2, y: r.y - grow / 2 } : { flueSpaceIn: flueIn, height: r.height + grow }
    return { ok: true, ids: [r.id], dx: 0, dy: 0, d: grow, patch, rackId: r.id }
  }
  const across = (f) => (g.isHoriz ? [f.y, f.y + f.h] : [f.x, f.x + f.w])
  const run = (f) => (g.isHoriz ? [f.x, f.x + f.w] : [f.y, f.y + f.h])
  // the row that moves: the one whose face is the gap's far side — or, the far side a wall, the row before it
  let lead = null
  const onRun = (f) => !Number.isFinite(g.runLo) || Math.min(g.runLo + g.runLen, run(f)[1]) - Math.max(g.runLo, run(f)[0]) > 1
  for (const r of racks) {
    const f = rackFootprint(r), [a, b] = across(f)
    if (!onRun(f)) continue
    if (g.kind === 'wall-hi' ? Math.abs(b - g.gapLo) < 0.5 && (!g.rackId || r.id === g.rackId) : Math.abs(a - g.gapHi) < 0.5 && (!g.rowIds || g.rowIds.includes(r.id) || g.kind === 'wall-lo')) {
      if (g.kind === 'wall-lo' && g.rackId && r.id !== g.rackId) continue
      lead = { r, f }; break
    }
  }
  if (!lead) return { ok: false, error: 'No row to move' }
  const B = buildingOf(objects, lead.f, gs)
  // a wall gap at the far side moves its row the other way: the gap grows as the row comes in
  const sign = g.kind === 'wall-hi' ? -1 : 1, move = sign * d
  let moving = [lead]
  if (mode !== 'row' && g.kind !== 'wall-hi') {
    const [r0, r1] = run(lead.f), start = across(lead.f)[0]
    moving = racks.map(r => ({ r, f: rackFootprint(r) })).filter(({ f }) => {
      const [a] = across(f), [s0, s1] = run(f)
      const inB = !B || (f.x + f.w / 2 >= B.x0 && f.x + f.w / 2 <= B.x1 && f.y + f.h / 2 >= B.y0 && f.y + f.h / 2 <= B.y1)
      return inB && a >= start - 0.5 && Math.min(r1, s1) - Math.max(r0, s0) > 1
    })
  }
  const pick = pickableIn(layers || [])
  const locked = moving.find(q => !pick(q.r))
  if (locked) return { ok: false, error: `${rackName(objects, locked.r.id, gs, T)} is locked`, ids: moving.map(q => q.r.id), d: move }
  // through a wall: the most that fits
  if (B) {
    const lo = g.isHoriz ? B.y0 : B.x0, hi = g.isHoriz ? B.y1 : B.x1
    if (move > 0) {
      const far = moving.reduce((m, q) => (across(q.f)[1] > across(m.f)[1] ? q : m), moving[0]), room = hi - across(far.f)[1]
      if (move > room + 0.01) return { ok: false, error: `Max ${fmtPx(now + room * sign, gs, 'card', 'space')} — ${rackName(objects, far.r.id, gs, T)} would hit the wall`, ids: moving.map(q => q.r.id), d: move }
    } else if (move < 0) {
      const near = moving.reduce((m, q) => (across(q.f)[0] < across(m.f)[0] ? q : m), moving[0]), room = across(near.f)[0] - lo
      if (-move > room + 0.01) return { ok: false, error: `Max ${fmtPx(now - room * sign, gs, 'card', 'space')} — ${rackName(objects, near.r.id, gs, T)} would hit the wall`, ids: moving.map(q => q.r.id), d: move }
    }
  }
  return { ok: true, ids: moving.map(q => q.r.id), dx: g.isHoriz ? 0 : move, dy: g.isHoriz ? move : 0, d: move }
}
