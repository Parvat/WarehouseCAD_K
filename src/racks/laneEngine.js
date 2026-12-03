// laneEngine.js — (r3-drive-in) the one lane-rack engine: drive-in, drive-through (R3), push-back (R4), pallet flow
// (R5). A lane rack is `lanes` lanes side by side, each `deep` pallets deep, `levels` high. Everything about its size,
// its card, its resize handles and its BOM is worked out here from the object; the drawing (render/rackOps.js laneOps),
// the positions (utils/capacity.js: lanes × deep × levels) and the face check (generate/laneFaces.js) read the same
// object, unchanged.
//
// THE SIZE (inches, then world px at `gridSize` px per foot):
//   lane width   = pallet width + 2 × lane clearance                  (40 + 2 × 3 = 46 by default)
//   width        = lanes × lane width + (lanes + 1) × post            (the posts between and outside the lanes)
//   depth station = pallet depth + 4                                  (48 + 4 = 52 by default)
//   depth        = deep × depth station
//   overall height = first rail (beam) height + levels × level spacing, unless typed (`heightIn`)
//
// A RACK SAVED BEFORE this engine keeps its size exactly: a field it does not carry is read from what it measures —
// its lane clearance from its width, its depth station from its depth (old racks: the pallet depth, no + 4), its post
// from `uprightWidth` (4 in, the old default). Nothing is resized on load; only an edit writes the new fields.
//
// Every edit goes through `laneChange` (a field patch → the whole object patch, the size worked out again, the anchored
// corner held where it is drawn — utils/bayAnchor.js) and `laneResize` (a drag on a lane-side or depth-side handle →
// whole lanes / whole stations). Pure.
import { anchoredResize } from '../utils/bayAnchor'
import { cleanChain, chainFromFrames, chainFromPattern, chainDefault, chainSolve, chainTotal, chainUprights, CHAIN_DEFAULTS } from './depthChain'   // (pb-round4 2)

export const LANE_ENGINE_TYPES = new Set(['rack_drive_in', 'rack_drive_through', 'rack_pushback', 'rack_pallet_flow'])
export const isLaneEngine = (o) => !!o && LANE_ENGINE_TYPES.has(o.type)

/** Each type's defaults (a new rack) — inches. `stationAddIn`: the depth station over the pallet depth. */
const BASE = { palletWIn: 40, palletDIn: 48, clearIn: 3, stationAddIn: 4, postIn: 3, spacingIn: 60 }
/** (pb-round 2) A pallet's height (in) when a rack does not carry its own (`palletHIn`): the elevation and the height check. */
export const PALLET_H_IN = 48
/** (pb-round2 4) A beam's height (in) when a push-back does not carry its own (`beamHIn`): the elevations and the opening check. */
export const BEAM_H_IN = 4
/** (pb-round3) A push-back's hole pitch (in): every beam height typed snaps to it. */
export const HOLE_PITCH_IN = 2
/** (pb-round3) Its rails' rise toward the back (in per ft of depth). */
export const RISE_PER_FT_IN = 0.5
/** A height snapped to the hole pitch (the nearest hole). */
export const snapHole = (v, pitch = HOLE_PITCH_IN) => (pitch > 0 ? Math.round(v / pitch) * pitch : v)
/** (pb-round3) A push-back's gaps between levels (in), level 2 up: its own (`gapsIn`), else every one the level spacing
 *  — a rack saved with one spacing reads equal gaps, its beam heights the same; a level more takes the last gap. */
export function gapsOf(o, levels, spacingIn) {
  const n = Math.max(0, levels - 1), own = Array.isArray(o?.gapsIn) ? o.gapsIn.filter(g => Number.isFinite(Number(g)) && Number(g) > 0).map(Number) : []
  return Array.from({ length: n }, (_, i) => own[i] ?? own[own.length - 1] ?? spacingIn)
}
export const LANE_DEFAULTS = {
  rack_drive_in:      { ...BASE, lanes: 4, deep: 5, levels: 4, firstIn: 8, floorGuides: true },
  rack_drive_through: { ...BASE, lanes: 4, deep: 5, levels: 4, firstIn: 8, floorGuides: true },
  rack_pushback:      { ...BASE, lanes: 3, deep: 4, levels: 3, firstIn: 0, newFirstIn: 8, minDeep: 2, maxDeep: 6, spacerIn: 6, spacersPerJoint: 2, maxPerFrame: 3, longerAt: 'front' },   // (bom-setups A1, PP) a new one: Max 3 per frame — 3 deep one frame, 5 deep 3 + 2, 6 deep 3 + 3   // (lane-fixes) a new one: first beam 8 in, rails on it; a saved one without the field reads 0
  rack_pallet_flow:   { ...BASE, lanes: 3, deep: 4, levels: 3, firstIn: 0, pitchInPerFt: 0.375 },
}
/** (pushback-frames) PUSH-BACK FRAMES — PP's option B: a deep push-back is two short frames tied with row spacers, not
 *  one frame the full depth. A frame carries up to PUSHBACK_PER_FRAME pallets: 2 to 3 deep = 1 frame, 4 to 6 deep = 2
 *  frames (N = ceil(deep / 3)). The pallets split as evenly as they go, an odd one on the front (bottom, LOAD) frame.
 *  The rack's depth = its frames' depths (pallets × depth station) + a row spacer length at each joint. */
export const PUSHBACK_PER_FRAME = 3
/** (pushback-config) The frame split is a DEALER SETTING on the card (PP is not sure; dealers differ): Max pallets per
 *  frame (2 to 6; a new rack 2 — a guess to confirm with dealers) and Longer frame at (Front or Rear; a new rack Front).
 *  N = ceil(deep / max). A push-back saved without them reads max 3 / Front — the split it has always had, so nothing
 *  changes on load. */
export const PUSHBACK_MAX_PER_FRAME = { min: 2, max: 6, saved: PUSHBACK_PER_FRAME }
const perFrameOf = (v, d = PUSHBACK_PER_FRAME) => { const n = Math.round(Number(v)); return v != null && Number.isFinite(n) ? Math.min(PUSHBACK_MAX_PER_FRAME.max, Math.max(PUSHBACK_MAX_PER_FRAME.min, n)) : d }
const longerOf = (v, d = 'front') => (v === 'rear' || v === 'front' ? v : d)
/** (pb-round6 4) MAX DEEP — a dealer setting on the push-back's card, beside Frame depth and Max spacer: how deep Deep may go
 *  (a new one the dealer's default, else 6; a rack saved without it 6). Itself 2 to 20. */
export const PB_MAX_DEEP = Object.freeze({ def: 6, min: 2, max: 20 })
export const maxDeepOf = (v, d = PB_MAX_DEEP.def) => { const n = Math.round(Number(v)); return v != null && v !== '' && Number.isFinite(n) && n > 0 ? Math.min(PB_MAX_DEEP.max, Math.max(PB_MAX_DEEP.min, n)) : d }
/** Each frame's pallets, rear (top) to front (bottom), split as evenly as they go, the longer frames at `longerAt` —
 *  [4] → [2, 2]; 5 deep at 3: front [2, 3], rear [3, 2]; another type: one frame. */
export function laneFrames(type, deep, perFrame = PUSHBACK_PER_FRAME, longerAt = 'front') {
  const D = Math.max(1, Math.round(deep || 1))
  if (type !== 'rack_pushback') return [D]
  const N = Math.max(1, Math.ceil(D / Math.max(1, perFrame))), base = Math.floor(D / N), extra = D - base * N
  return Array.from({ length: N }, (_, i) => base + ((longerAt === 'rear' ? i < extra : i >= N - extra) ? 1 : 0))
}
/** The joints between frames (each a row spacer length deep). */
export const laneJoints = (type, deep, perFrame = PUSHBACK_PER_FRAME) => laneFrames(type, deep, perFrame).length - 1

/** Each type's name in words (the card, the BOM). */
export const LANE_NAMES = { rack_drive_in: 'Drive-in', rack_drive_through: 'Drive-through', rack_pushback: 'Push-back', rack_pallet_flow: 'Pallet flow' }

const r2 = (v) => Math.round(v * 100) / 100
const int = (v, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 1 ? n : d }
const pos = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d)
const nonneg = (v, d) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d)

/** The rack's properties (inches), its own or — a rack saved before — what it measures. */
export function laneSpec(o, gridSize = 40) {
  const d = LANE_DEFAULTS[o?.type] || LANE_DEFAULTS.rack_drive_in
  const lanes = int(o.lanes, 2), deep = int(o.palletDeep, d.deep)
  const postIn = pos(o.uprightWidth, 4), palletWIn = pos(o.palletWIn, 40), palletDIn = pos(o.palletDIn, 48)
  const wIn = ((o.width || 0) / gridSize) * 12, hIn = ((o.height || 0) / gridSize) * 12
  const clearIn = o.clearIn != null ? nonneg(o.clearIn, d.clearIn) : Math.max(0, r2(((wIn - (lanes + 1) * postIn) / lanes - palletWIn) / 2))
  // (pushback-frames) a push-back saved without a spacer keeps its outer size exactly: its spacer is what fits — the depth
  // over its stations, split over its joints (0 on every rack saved so far); a rack with no joint reads the default
  const maxPerFrame = perFrameOf(o.maxPerFrame), longerAt = longerOf(o.longerAt)   // (pushback-config) saved: 3 / front
  const J = laneJoints(o?.type, deep, maxPerFrame), spDef = d.spacerIn ?? 0
  let stationIn, spacerIn
  if (o.stationIn != null) {
    stationIn = pos(o.stationIn, palletDIn + d.stationAddIn)
    spacerIn = o.spacerIn != null ? nonneg(o.spacerIn, spDef) : (J ? Math.max(0, r2((hIn - deep * stationIn) / J)) : spDef)
  } else {
    spacerIn = o.spacerIn != null ? nonneg(o.spacerIn, spDef) : (J ? 0 : spDef)
    stationIn = hIn > 0 ? r2((hIn - J * spacerIn) / deep) : palletDIn + d.stationAddIn
  }
  const spacersPerJoint = int(o.spacersPerJoint, d.spacersPerJoint ?? 2)
  const levels = int(o.levels, 1)
  const firstIn = nonneg(o.firstIn, d.firstIn), spacingIn = pos(o.spacingIn, d.spacingIn)
  // (pb-round3) a push-back: its own gap per level; its frame the top beam + the last gap (first + levels × spacing for equal gaps)
  const pb = o.type === 'rack_pushback', gapsIn = pb ? gapsOf(o, levels, spacingIn) : null
  const heightAuto = pb ? firstIn + gapsIn.reduce((a, g) => a + g, 0) + (gapsIn.length ? gapsIn[gapsIn.length - 1] : spacingIn) : firstIn + levels * spacingIn
  const heightIn = o.heightIn != null ? pos(o.heightIn, heightAuto) : heightAuto
  const palletHIn = pos(o.palletHIn, PALLET_H_IN)   // (pb-round 2) the elevation's pallets; nothing about the size
  const beamHIn = pos(o.beamHIn, BEAM_H_IN)   // (pb-round2 4) the beam's height: the elevations, the opening check
  return {
    type: o.type, lanes, deep, levels, palletWIn, palletDIn, palletHIn, beamHIn, clearIn, stationIn, postIn, firstIn, spacingIn, heightIn,
    heightTyped: o.heightIn != null, laneWIn: palletWIn + 2 * clearIn,
    floorGuides: o.floorGuides ?? !!d.floorGuides, pitchInPerFt: o.pitchInPerFt ?? d.pitchInPerFt ?? null,
    spacerIn, spacersPerJoint, maxPerFrame, longerAt, frames: laneFrames(o?.type, deep, maxPerFrame, longerAt),
    ...(pb ? { gapsIn, heightAuto, holePitchIn: pos(o.holePitchIn, HOLE_PITCH_IN), risePerFtIn: nonneg(o.risePerFtIn, RISE_PER_FT_IN), installIn: o.installIn && typeof o.installIn === 'object' ? o.installIn : {} } : {}),   // (pb-round3)
    ...(pb ? pbChainSpec(o, { deep, palletDIn, stationIn, spacerIn, frames: laneFrames(o?.type, deep, maxPerFrame, longerAt) }) : {}),   // (pb-round4 2)
  }
}

/** (pb-round4 2) A push-back's DEPTH CHAIN (racks/depthChain.js): its own (`depthChain`), or — a rack saved before — the
 *  chain it has today (its frames, each pallets × the depth station, joined by its row spacer length: the same depth and
 *  footprint). → { chain, chainOwn, chainEdited, targetIn (deep × pallet depth), depthIn, frameDIn, maxSpacerIn, uprights
 *  ([{ letter, x, part, side }]), beamsOff ([letter]), beamLines ([letter] — the upright lines carrying beams) }. */
function pbChainSpec(o, { deep, palletDIn, stationIn, spacerIn, frames }) {
  const own = cleanChain(o.depthChain)
  const chain = own || chainFromFrames(frames, stationIn, spacerIn)
  const uprights = chainUprights(chain), letters = new Set(uprights.map(u => u.letter))
  const beamsOff = Array.isArray(o.beamsOff) ? o.beamsOff.filter(l => letters.has(l)) : []
  return {
    chain, chainOwn: !!own, chainEdited: !!o.chainEdited, targetIn: Math.round(deep * palletDIn * 100) / 100, depthIn: chainTotal(chain),
    frameDIn: pos(o.frameDIn, CHAIN_DEFAULTS.frameIn), maxSpacerIn: pos(o.maxSpacerIn, CHAIN_DEFAULTS.maxSpacerIn),
    maxDeep: maxDeepOf(o.maxDeep),   // (pb-round6 4)
    uprights, beamsOff, beamLines: uprights.map(u => u.letter).filter(l => !beamsOff.includes(l)),
  }
}
/** (pb-round5 1) How many pallets deep fit a push-back's own chain, each at its real depth from the front (a saved rack's
 *  derived chain always holds its pallets): spec `s` → a count, 0 to deep. */
export const pbFitDeep = (s) => (s?.chainOwn && s.chain ? Math.max(0, Math.min(s.deep, Math.floor((s.depthIn + 0.01) / s.palletDIn))) : s?.deep ?? 0)
/** The pallets deep that do not fit the chain (0 when all fit). */
export const pbShortDeep = (s) => (s ? Math.max(0, s.deep - pbFitDeep(s)) : 0)

/** The footprint of spec `s` (inches). */
export const laneSizeIn = (s) => ({ w: s.lanes * (s.palletWIn + 2 * s.clearIn) + (s.lanes + 1) * s.postIn, h: s.chainOwn && s.chain ? chainTotal(s.chain) : s.deep * s.stationIn + laneJoints(s.type, s.deep, s.maxPerFrame ?? PUSHBACK_PER_FRAME) * (s.spacerIn || 0) })   // (pb-round4) a push-back's own chain: its depth

/** A new rack's fields (the library's placement): the type's defaults, its size. (pb-round4 3) A push-back: 3 lanes × 3
 *  deep × 3 levels, the project pallet (`opts.pallet` { faceIn, depthIn, heightIn }: 48 × 40 unless set), the dealer's
 *  chain (`opts.pb` { frameIn, maxSpacerIn, pattern } — racks/pbDefaults.js; else 48 in frames, 48 in max spacer), hole
 *  pitch 2 in, rise 1/2 in per ft. */
export function laneNew(type, gridSize = 40, opts = {}) {
  if (type === 'rack_pushback') return pbNew(gridSize, opts)
  const d = LANE_DEFAULTS[type]
  const s = { type, lanes: d.lanes, deep: d.deep, palletWIn: d.palletWIn, palletDIn: d.palletDIn, clearIn: d.clearIn, stationIn: d.palletDIn + d.stationAddIn, postIn: d.postIn, spacerIn: d.spacerIn, maxPerFrame: d.maxPerFrame }
  const { w, h } = laneSizeIn(s)
  return {
    lanes: d.lanes, palletDeep: d.deep, levels: d.levels, levelsOwn: true, palletWIn: d.palletWIn, palletDIn: d.palletDIn,
    clearIn: d.clearIn, stationIn: s.stationIn, uprightWidth: d.postIn, firstIn: d.newFirstIn ?? d.firstIn, spacingIn: d.spacingIn,
    ...(d.floorGuides ? { floorGuides: true } : {}), ...(d.pitchInPerFt ? { pitchInPerFt: d.pitchInPerFt } : {}),
    ...(d.spacerIn != null ? { spacerIn: d.spacerIn, spacersPerJoint: d.spacersPerJoint, maxPerFrame: d.maxPerFrame, longerAt: d.longerAt } : {}),
    width: (w / 12) * gridSize, height: (h / 12) * gridSize,
  }
}

export const PB_NEW = { lanes: 3, deep: 3, levels: 3 }
function pbNew(gridSize, { pallet = null, pb = null } = {}) {
  const d = LANE_DEFAULTS.rack_pushback
  const palletWIn = pos(pallet?.faceIn, d.palletWIn), palletDIn = pos(pallet?.depthIn, d.palletDIn), palletHIn = pos(pallet?.heightIn, PALLET_H_IN)
  const frameDIn = pos(pb?.frameIn, CHAIN_DEFAULTS.frameIn), maxSpacerIn = pos(pb?.maxSpacerIn, CHAIN_DEFAULTS.maxSpacerIn)
  const targetIn = PB_NEW.deep * palletDIn
  let chain
  try { chain = pb?.pattern ? chainFromPattern(pb.pattern, targetIn, { frameIn: frameDIn, maxSpacerIn }) : chainDefault(targetIn, { frameIn: frameDIn, maxSpacerIn }) } catch { chain = chainDefault(targetIn) }
  const w = PB_NEW.lanes * (palletWIn + 2 * d.clearIn) + (PB_NEW.lanes + 1) * d.postIn, h = chainTotal(chain)
  return {
    lanes: PB_NEW.lanes, palletDeep: PB_NEW.deep, levels: PB_NEW.levels, levelsOwn: true, palletWIn, palletDIn, palletHIn,
    clearIn: d.clearIn, stationIn: palletDIn + d.stationAddIn, uprightWidth: d.postIn, firstIn: d.newFirstIn ?? d.firstIn, spacingIn: d.spacingIn,
    spacerIn: d.spacerIn, spacersPerJoint: d.spacersPerJoint, maxPerFrame: d.maxPerFrame, longerAt: d.longerAt,
    depthChain: chain, frameDIn, maxSpacerIn, maxDeep: maxDeepOf(pb?.maxDeep), holePitchIn: HOLE_PITCH_IN, risePerFtIn: RISE_PER_FT_IN,
    width: (w / 12) * gridSize, height: (h / 12) * gridSize,
  }
}

/** The object patch for an edit `p` — any of lanes, deep, levels, palletWIn, palletDIn, clearIn, postIn, firstIn,
 *  spacingIn, heightIn (null: back to first + levels × spacing), floorGuides, type, spacerIn, spacersPerJoint, maxPerFrame, longerAt (push-back) — with the size worked out again and
 *  the anchored corner (`anchor`, bayAnchor's: the start corner by default) held where it is drawn. A pallet depth
 *  changed: the depth station is the pallet depth + 4. Push-back: deep kept within 2 to 6. */
export function laneChange(o, p = {}, gridSize = 40, anchor = {}) {
  const type = p.type || o.type, d = LANE_DEFAULTS[type] || LANE_DEFAULTS.rack_drive_in
  const s = laneSpec(o, gridSize)
  const lanes = p.lanes != null ? int(p.lanes, s.lanes) : s.lanes
  let deep = p.deep != null ? int(p.deep, s.deep) : s.deep
  if (d.minDeep) deep = Math.max(d.minDeep, deep)
  // (pb-round6 4) a push-back's own Max deep; lowered under a rack's Deep, the rack keeps it until Deep is changed
  const maxDeep = p.maxDeep != null ? maxDeepOf(p.maxDeep, s.maxDeep) : (s.maxDeep ?? d.maxDeep)
  if (d.maxDeep && deep > maxDeep && (deep !== s.deep || type !== o.type)) deep = maxDeep
  const palletWIn = p.palletWIn != null ? pos(p.palletWIn, s.palletWIn) : s.palletWIn
  const palletDIn = p.palletDIn != null ? pos(p.palletDIn, s.palletDIn) : s.palletDIn
  const stationIn = p.palletDIn != null ? palletDIn + d.stationAddIn : s.stationIn
  const clearIn = p.clearIn != null ? nonneg(p.clearIn, s.clearIn) : s.clearIn
  const postIn = p.postIn != null ? pos(p.postIn, s.postIn) : s.postIn
  const spacerIn = p.spacerIn != null ? nonneg(p.spacerIn, s.spacerIn) : s.spacerIn
  const maxPerFrame = p.maxPerFrame != null ? perFrameOf(p.maxPerFrame, s.maxPerFrame) : s.maxPerFrame   // (pushback-config)
  // (pb-round4 2) a push-back's depth chain: a chain typed on the card (`depthChain`, its auto spacer refilled to the target;
  // `chainEdited` with it, true by default); Rebuild chain (`rebuildChain`); Deep or the pallet depth changed — rebuilt only
  // while the dealer has not edited it, else kept as it is (the card says it does not add up, with Rebuild chain)
  let chainOut = null
  if (type === 'rack_pushback' && o.type === 'rack_pushback') {
    const targetIn = Math.round(deep * palletDIn * 100) / 100
    const frameDIn = p.frameDIn != null ? pos(p.frameDIn, s.frameDIn) : s.frameDIn, maxSpacerIn = p.maxSpacerIn != null ? pos(p.maxSpacerIn, s.maxSpacerIn) : s.maxSpacerIn
    const sized = deep !== s.deep || Math.abs(palletDIn - s.palletDIn) > 1e-9
    if (p.depthChain) { const c = cleanChain(p.depthChain); if (c) chainOut = { depthChain: chainSolve(c, targetIn), chainEdited: p.chainEdited ?? true } }
    // (pb-round5 2) Deep or the pallet depth changed: a rack's own chain is rebuilt at once from the frame depth and max spacer,
    // an edited one too (was: kept while edited); "Chain rebuilt for 6 deep." on the card until the next edit. (pb-round6 1) a
    // rack saved before the chain too (was: it kept deriving its frames until Rebuild chain)
    else if (p.rebuildChain || sized) chainOut = { depthChain: chainDefault(targetIn, { frameIn: frameDIn, maxSpacerIn }), chainEdited: false, ...(sized && !p.rebuildChain ? { chainRebuilt: deep } : {}) }
    if (!chainOut?.chainRebuilt && o.chainRebuilt != null) (chainOut = chainOut || {}).chainRebuilt = undefined   // the note clears on the next edit
    if (p.frameDIn != null) (chainOut = chainOut || {}).frameDIn = frameDIn
    if (p.maxSpacerIn != null) (chainOut = chainOut || {}).maxSpacerIn = maxSpacerIn
    if (p.maxDeep != null) (chainOut = chainOut || {}).maxDeep = maxDeep   // (pb-round6 4)
  }
  const chainNow = chainOut?.depthChain || (s.chainOwn ? s.chain : null)
  const { w, h } = laneSizeIn({ type, lanes, deep, palletWIn, clearIn, postIn, stationIn, spacerIn, maxPerFrame, chainOwn: !!chainNow, chain: chainNow })
  // a size that has not changed is kept exactly as saved (no float drift on a rack saved before)
  const w0 = (w / 12) * gridSize, h0 = (h / 12) * gridSize
  const width = Math.abs(w0 - o.width) < 1e-6 ? o.width : w0, height = Math.abs(h0 - o.height) < 1e-6 ? o.height : h0
  const out = { lanes, palletDeep: deep, palletWIn, palletDIn, clearIn, stationIn, uprightWidth: postIn, width, height }
  if (type === 'rack_pushback') { out.spacerIn = spacerIn; out.spacersPerJoint = p.spacersPerJoint != null ? int(p.spacersPerJoint, s.spacersPerJoint) : s.spacersPerJoint; out.maxPerFrame = maxPerFrame; out.longerAt = p.longerAt != null ? longerOf(p.longerAt, s.longerAt) : s.longerAt }   // (pushback-frames)
  if (p.type && p.type !== o.type) out.type = p.type
  if (chainOut) Object.assign(out, chainOut)
  if ('beamsOff' in p) out.beamsOff = Array.isArray(p.beamsOff) && p.beamsOff.length ? p.beamsOff : undefined   // (pb-round4 5) upright lines without beams
  if (p.levels != null) { out.levels = int(p.levels, s.levels); out.levelsOwn = true }
  // (pb-round3) a push-back's gaps (one per level above the first) follow its levels: a level more takes the last gap
  if (type === 'rack_pushback' && (p.gapsIn != null || (p.levels != null && out.levels !== s.levels))) out.gapsIn = gapsOf({ gapsIn: p.gapsIn ?? s.gapsIn }, out.levels ?? s.levels, s.spacingIn)
  if (p.holePitchIn != null) out.holePitchIn = pos(p.holePitchIn, s.holePitchIn ?? HOLE_PITCH_IN)
  if (p.risePerFtIn != null) out.risePerFtIn = nonneg(p.risePerFtIn, s.risePerFtIn ?? RISE_PER_FT_IN)
  if ('installIn' in p) out.installIn = p.installIn && Object.keys(p.installIn).length ? p.installIn : undefined
  if (p.firstIn != null) out.firstIn = nonneg(p.firstIn, s.firstIn)
  if (p.spacingIn != null) out.spacingIn = pos(p.spacingIn, s.spacingIn)
  if ('heightIn' in p) out.heightIn = p.heightIn == null ? undefined : pos(p.heightIn, s.heightIn)
  if (p.floorGuides != null) out.floorGuides = !!p.floorGuides
  if (p.beamHIn != null) out.beamHIn = pos(p.beamHIn, s.beamHIn)   // (pb-round2 4) the elevation and the check only
  if (p.palletHIn != null) out.palletHIn = pos(p.palletHIn, s.palletHIn)   // (pb-round 2) the elevation only: the size stays
  if (Math.abs(width - o.width) > 1e-9 || Math.abs(height - o.height) > 1e-9) Object.assign(out, anchoredResize(o, { width, height }, anchor))
  return out
}

/** A drag on a resize handle (`handle`: tl tc tr ml mr bl bc br; `dx`, `dy` local, unturned, world px from the press):
 *  the lane side (ml / mr) adds or removes whole lanes, the depth side (tc / bc) whole depth stations, a corner both —
 *  the opposite side held. → the object patch (lanes, palletDeep, width, height, x, y), {} for nothing. */
export function laneResize(o, handle, dx, dy, gridSize = 40) {
  const s = laneSpec(o, gridSize), px = (inch) => (inch / 12) * gridSize
  const laneStep = px(s.laneWIn + s.postIn), deepStep = px(s.stationIn)
  let lanes = s.lanes, deep = s.deep
  if (handle.includes('l') || handle.includes('r')) {
    const right = handle.includes('r'), dw = right ? dx : -dx
    lanes = Math.max(1, s.lanes + Math.round(dw / laneStep))
  }
  if (handle[0] === 't' || handle[0] === 'b') {
    const down = handle[0] === 'b', dh = down ? dy : -dy
    deep = Math.max(1, s.deep + Math.round(dh / deepStep))
  }
  const d = LANE_DEFAULTS[o.type]
  if (d?.minDeep) deep = Math.max(d.minDeep, deep)
  if (d?.maxDeep) deep = Math.min(Math.max(s.maxDeep ?? d.maxDeep, s.deep), deep)   // (pb-round6 4) its own Max deep
  if (lanes === s.lanes && deep === s.deep) return { lanes: s.lanes, palletDeep: s.deep, width: o.width, height: o.height, x: o.x, y: o.y }
  // (pb-round4) a push-back: its chain rebuilt for the new deep (or kept, when the dealer edited it) — laneChange's
  const pbc = o.type === 'rack_pushback' ? laneChange(o, { lanes, ...(deep !== s.deep ? { deep } : {}) }, gridSize) : null
  const { w, h } = pbc ? { w: (pbc.width / gridSize) * 12, h: (pbc.height / gridSize) * 12 } : laneSizeIn({ ...s, lanes, deep })
  const width = px(w), height = px(h)
  // unturned: the caller (useCanvasInteraction) turns the held corner back for a rotated rack
  const x = handle.includes('l') ? o.x + o.width - width : o.x
  const y = handle[0] === 't' ? o.y + o.height - height : o.y
  return { lanes, palletDeep: deep, width, height, x, y, ...(pbc?.depthChain ? { depthChain: pbc.depthChain, chainEdited: pbc.chainEdited, chainRebuilt: pbc.chainRebuilt } : {}) }
}

/** The types the engine runs today — its card, resize handles, placement defaults and BOM section (R3: drive-in and
 *  drive-through; R4 adds push-back, R5 pallet flow). The others keep their earlier card until their round. */
export const LANE_ENGINE_ON = new Set(['rack_drive_in', 'rack_drive_through', 'rack_pushback', 'rack_pallet_flow'])   // (r4-push-back) + push-back; (r5-pallet-flow) + pallet flow
export const laneEngineOn = (o) => !!o && LANE_ENGINE_ON.has(o.type)
