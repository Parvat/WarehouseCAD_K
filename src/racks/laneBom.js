// laneBom.js — (r3-drive-in, r4-push-back, r5-pallet-flow) the BOM of the lane racks: one section per type (Drive-in,
// Drive-through, Push-back, Pallet flow), each under its own letter lines (D1, T1, P1, F1 …). The beam racks' BOM
// (utils/bom.js computeBom: its lines, sections and rows) is not touched. Pure.
//
// THE FORMULAS (per rack; L lanes, D deep, V levels, P = L + 1 post lines; sizes in inches, the depth station S):
//   Drive-in / drive-through
//     Upright (frame)   P × (D + 1)           a post at each station boundary on each post line;  size: overall height
//     Rail arm          2 × L × (D + 1) × V    one per rail per post per level (2 rails a lane)
//     Rail              2 × L × V              length D × S
//     Top tie           L × (D + 1)            across each lane at every post, at the top;          size: lane width
//     Back tie          L × V                  drive-in only: across each lane at the back, a level each; size: lane width
//     Floor guide       2 × L                  when Floor guides is on;                              length D × S
//   Push-back (pb-round4: its DEPTH CHAIN, racks/depthChain.js — F frames, M mono-posts, the spacers between them; spacers
//   per joint J, default 2; U = 2F + M upright lines, B of them carrying beams — every one unless switched off on the card)
//     Upright frame     P per frame            listed by frame depth: overall height × the frame's depth
//     Mono-post         P × M                  listed by height
//     Row spacer        P × J per spacer       listed by length
//     Beam              L × V × B              at each upright line with beams, under each lane, a level each; lane width
//     Rail set          L × V
//     Cart              (D − 1) × L × V        the front pallet sits on the rails
//     Entry guide       2 × L                  at the LOAD · PICK face, floor level
//     Anchor            2 × P × U              2 per upright foot
//   (lane-fixes) Every level counts, the bottom one too: a new push-back's first beam is at 8 in with rails on it.
//   Pallet flow (frame lines F = ceil(D / 2) + 1)
//     Upright frame     P × F                  size: overall height × D × S
//     Beam              L × V × F              one at each frame line under each lane, a level each;  size: lane width
//     Roller track      2 × L × V              length D × S
//     Speed controller  2 × L × V × ceil(D / 2)  a brake every two pallets on each track
//     Pallet stop       L × V                  at the PICK end
//     Entry guide       2 × L × V              at the LOAD end
import { laneSpec, laneFrames } from './laneEngine'
import { cantParts } from './cantilever'   // (r6-cantilever)
import { shelfParts } from './shelving'   // (r7-shelving)
import { cartonParts } from './cartonFlow'   // (r8-carton-flow)
import { setupBom, isSetupRack } from './setups'   // (bom-setups)
import { useSetups, setupFor } from './setupStore'
import { LANE_ENGINE_TYPES } from './laneEngine'
import { rackNumbersNow } from '../utils/rackLines'
import { lineNamer } from '../utils/lineNames'
import { laneLevels } from '../utils/capacity'
import { levelsResolver } from '../utils/elevations'

/** (bom-setups) The lane-BOM setting is gone: every lane rack type (and carton flow, cantilever, shelving, mezzanine) is in
 *  the BOM through its SETUP (racks/setups.js) — the Standard setups are the formulas here, as lines. These formulas stay
 *  as the reference the Standard setups are tested against (ST_setups). */
/** Push-back: anchors per post (PP); its beam lines — front, each joint, rear: N + 1 (2 up to 3 deep, 3 from 4 deep). */
export const ANCHORS_PER_POST = 2
export const pushbackFrameLines = (D, perFrame) => laneFrames('rack_pushback', D, perFrame).length + 1

const inch = (v) => `${Math.round(v * 100) / 100} in`
const ftIn = (v) => { const t = Math.round(v), f = Math.floor(t / 12), i = t - f * 12; return i ? `${f} ft ${i} in` : `${f} ft` }

/** (pushback-frames) A push-back's parts from its spec `s` (laneSpec: lanes, deep, frames, stationIn, spacerIn,
 *  spacersPerJoint, laneWIn, heightIn) and its levels V — N = s.frames.length short frames per post line. */
export function pushbackParts(s, V) {
  // (pb-round4 6) FROM THE DEPTH CHAIN (racks/depthChain.js; P = L + 1 post lines across):
  //   Upright frame   P per frame, listed by frame depth (overall height × the frame's depth)
  //   Mono-post       P per mono-post, listed by height
  //   Row spacer      P × spacers per joint per spacer, listed by length
  //   Beam            L × V × B — B the upright lines carrying beams (every one unless switched off)
  //   Rail set, Cart, Entry guide as before; Anchor 2 per upright foot: 2 × P × (2 × frames + mono-posts)
  const L = s.lanes, D = s.deep, P = L + 1, h = ftIn(s.heightIn), frames = new Map(), spacers = new Map()
  const chain = s.chain || [], M = chain.filter(p => p.t === 'mono').length, F = chain.filter(p => p.t === 'frame').length
  for (const p of chain) {
    if (p.t === 'frame') { const size = `${h} × ${ftIn(p.in)}`; frames.set(size, (frames.get(size) || 0) + P) }
    if (p.t === 'spacer') { const size = inch(p.in); spacers.set(size, (spacers.get(size) || 0) + P * s.spacersPerJoint) }
  }
  return [
    ...[...frames].map(([size, qty]) => ({ part: 'Upright frame', size, qty })),
    ...(M ? [{ part: 'Mono-post', size: h, qty: P * M }] : []),
    ...[...spacers].map(([size, qty]) => ({ part: 'Row spacer', size, qty })),
    { part: 'Beam', size: inch(s.laneWIn), qty: L * V * (s.beamLines ? s.beamLines.length : 2 * F + M) },
    { part: 'Rail set', size: `${D} deep`, qty: L * V },
    { part: 'Cart', size: '', qty: (D - 1) * L * V },
    { part: 'Entry guide', size: '', qty: 2 * L },
    { part: 'Anchor', size: '', qty: ANCHORS_PER_POST * P * (2 * F + M) },   // 2 per upright foot
  ]
}

/** One rack's parts: [{ part, size, qty }] (the formulas above). `levels`: its levels as counted (capacity's). */
export function laneParts(o, levels, gridSize = 40) {
  if (o.type === 'rack_cantilever') return cantParts(o, gridSize)   // (r6-cantilever) its levels are its own arm levels
  if (o.type === 'rack_shelving') return shelfParts(o, gridSize)   // (r7-shelving) its shelves
  if (o.type === 'rack_carton_flow') return cartonParts(o, gridSize)   // (r8-carton-flow) off: behind LANE_BOMS_PENDING_ON
  const s = laneSpec(o, gridSize), L = s.lanes, D = s.deep, V = Math.max(1, levels), P = L + 1
  const run = D * s.stationIn, lane = inch(s.laneWIn), h = ftIn(s.heightIn)
  if (o.type === 'rack_drive_in' || o.type === 'rack_drive_through') {
    return [
      { part: 'Upright', size: h, qty: P * (D + 1) },
      { part: 'Rail arm', size: '', qty: 2 * L * (D + 1) * V },
      { part: 'Rail', size: ftIn(run), qty: 2 * L * V },
      { part: 'Top tie', size: lane, qty: L * (D + 1) },
      ...(o.type === 'rack_drive_in' ? [{ part: 'Back tie', size: lane, qty: L * V }] : []),
      ...(s.floorGuides ? [{ part: 'Floor guide', size: ftIn(run), qty: 2 * L }] : []),
    ]
  }
  if (o.type === 'rack_pushback') return pushbackParts(s, V)
  if (o.type === 'rack_pallet_flow') {
    const F = Math.ceil(D / 2) + 1
    return [
      { part: 'Upright frame', size: `${h} × ${ftIn(run)}`, qty: P * F },
      { part: 'Beam', size: lane, qty: L * V * F },
      { part: 'Roller track', size: ftIn(run), qty: 2 * L * V },
      { part: 'Speed controller', size: '', qty: 2 * L * V * Math.ceil(D / 2) },
      { part: 'Pallet stop', size: '', qty: L * V },
      { part: 'Entry guide', size: '', qty: 2 * L * V },
    ]
  }
  return []
}

/** (bom-setups) The setup sections of the BOM (racks/setups.js setupBom): each rack of a setup type under its letter line
 *  (D1, T1, P1 …), grouped by the setup it uses (setups: the setup store's state — racks/setupStore.js). → { sections,
 *  empty (rack ids whose setup gives no line), total (the layout's priced total, or null) }. */
export function setupSections(objects, T, { gridSize = 40, setups = useSetups.getState() } = {}) {
  const list = (objects || []).filter(isSetupRack)
  if (!list.length) return { sections: [], empty: [], total: null }
  const nums = rackNumbersNow(objects, gridSize), name = (() => { try { return lineNamer(objects, T, gridSize) } catch { return null } })()
  const tagOf = new Map()
  for (const l of nums) if (l.other) tagOf.set(l.ids[0], (name && name(l.no)) || l.tag)
  const levelsAt = levelsResolver(T)
  return setupBom(list, { setupOf: (o) => setupFor(o, setups), tagOf: (id) => tagOf.get(id) || '', levelsOf: (o) => (LANE_ENGINE_TYPES.has(o.type) ? laneLevels(o, levelsAt) : undefined), gridSize })
}

/** (lane-fixes) A lane section as a by-row table (the Tally and the xlsx, the same as the beam racks' By row): its letter
 *  lines across (P1, P2 …), the parts down — { cols: ['P1' …], parts: [{ key, part, size, cells: { [tag]: qty }, total }] }. */
export function laneTable(t) {
  const cols = t.rows.map(r => r.tag)
  return { cols, parts: t.lines.map(l => ({ key: l.key, part: l.part, size: l.size, cells: Object.fromEntries(cols.map(c => [c, l.rows[c] || 0])), total: l.qty, price: l.price ?? null, amount: l.total ?? null })) }
}
