// narrowAisles.js — a pick face with less than the pick width in front of it loses its positions.
//
// Under the forklift's pick width (rowAisleLevel / aisleLevel: level 2, and under the drive width, level 1) a face
// can't be picked from. Every pallet POSITION of such a face whose own slot (capacity.js positionFootprintIn — the
// slots the capacity count uses) has the narrow stretch in front of it gets the X mark a column's pick-zone block
// gets (render/labelOps blockedFaceOps), and its positions come off usable (usableCapacity.js); a position with open
// floor in front of its slot stays usable, even in a bay partly in front of a zone. Two sources, one rule:
//   - a rack-to-rack aisle (rowAisles.js rowAisleGaps, the pairs the aisle labels show): both faces, over the run the
//     two rows share; a gap of AISLE_MIN_FT or less is racks set back to back, not an aisle — nothing lost;
//   - a face with a zone or the wall nearest in front (faceAisles.js faceObstacleGaps): that face's stretch.
// The width labels stay amber / red (they read the same grades). THE one reachability check: the X marks, usable and
// Check layout's list (utils/layoutCheck.js — one WARNING per blocked face; a rack-to-rack aisle under the drive
// width is its ERROR instead) all read these blocks, so they can never disagree. Positions a column already blocks
// (`already`: "rack:bay:face:position") count once.
// Returns blocks in the column check's pick-block shape: [{ rackId, bayIndex, faces: [face], positionIndices,
// positionsLost, level, kind: 'narrow-aisle', cause, width }] — `cause`: { kind: 'zone', zone } | { kind: 'wall' } |
// { kind: 'rack', otherId }, `width`: the clear floor in front (px). Pure.

import { BEAM_TYPES } from '../utils/rackTypes'
import { rackFootprint, rowAisleLevel, MHE_PROFILES } from './columnCheck'
import { rowAisleGaps } from './rowAisles'
import { faceObstacleGaps, positionRunSpans, faceIndex } from './faceAisles'
import { levelsResolver } from '../utils/elevations'
import { isEmptySide } from '../utils/bayEmpty'
import { equipmentResolver } from '../utils/equipment'
import { isOff, ruleProfile } from '../rules/checkRules'   // (rules)

const E = 1e-6
const BEAM = BEAM_TYPES   // the beam racks (utils/rackTypes.js — R1)
/* Each rack is held to its own aisle equipment (utils/equipment.js — its section's, else the project's forklift
   `profile`): with every rack on `profile` this is one pass; otherwise one pass per equipment in use, each block kept
   from the pass of the equipment that governs it (its rack's, and across a rack-to-rack aisle the stricter of the two). */
export function narrowAisleBlocks(objects, opts = {}) {
  const profile = ruleProfile(opts.profile === undefined ? MHE_PROFILES.reach : opts.profile)
  if (!profile || isOff('pickAisle')) return []   // (rules) the Pick aisle minimum Off: no face is short
  const R = equipmentResolver(objects, profile)
  if (R.single) return narrowAisleBlocksOne(objects, { ...opts, profile })
  const out = []
  for (const p of R.inUse) for (const b of narrowAisleBlocksOne(objects, { ...opts, profile: p })) {
    const gov = b.cause?.kind === 'rack' ? R.pair(b.rackId, b.cause.otherId) : R.of(b.rackId)
    if (gov.key === p.key) out.push(b)
  }
  return out
}

function narrowAisleBlocksOne(objects, { profile = MHE_PROFILES.reach, gridSize = 40, already = new Set(), elevations = null } = {}) {
  if (!profile) return []
  const racks = objects.filter(o => BEAM.has(o.type) && o.width > 0 && o.height > 0 && ((o.rotation || 0) % 90) === 0 && Array.isArray(o.beams))
  if (!racks.length) return []
  const hit = new Map()                                            // "rack:bay:face" → { r, bay, face, level, ps (positions) }
  const add = (r, bay, face, level, ps, cause, width) => {
    if (!ps.length) return
    const k = r.id + ':' + bay + ':' + face, was = hit.get(k)
    if (!was) hit.set(k, { r, bay, face, level, ps: new Set(ps), cause, width })
    else { for (const p of ps) was.ps.add(p); was.level = Math.min(was.level, level); if (width < was.width) { was.width = width; was.cause = cause } }
  }
  // rack-to-rack aisles under the pick width: both faces, over the run the two rows share
  for (const g of rowAisleGaps(racks)) {
    if (!BEAM.has(g.top.type) || !BEAM.has(g.bot.type)) continue
    const level = rowAisleLevel(g.gapLen, profile, gridSize)
    if (level === 3) continue
    for (const [r, side, other] of [[g.top, 'hi', g.bot], [g.bot, 'lo', g.top]]) {
      const face = faceIndex(r, side)
      // only the positions whose own slot faces the stretch the two rows share
      for (const [bay, slots] of positionRunSpans(r, gridSize)) add(r, bay, face, level, slots.filter(q => Math.min(q.c, g.crossEnd) - Math.max(q.a, g.crossStart) > E).map(q => q.p), { kind: 'rack', otherId: other.id }, g.gapLen)
    }
  }
  // faces with a zone or the wall nearest in front
  for (const g of faceObstacleGaps(objects, { gridSize, profile })) for (const bay of g.bays) add(g.rack, bay, g.face, g.level, (g.slots && g.slots[bay]) || [], g.obstacle, g.width)
  const out = [], lv = levelsResolver(elevations)   // each face's levels from its elevation type
  for (const { r, bay, face, level, ps, cause, width } of hit.values()) {
    const positionIndices = [...ps].sort((a, b) => a - b).filter(p => !already.has(r.id + ':' + bay + ':' + face + ':' + p))
    if (!positionIndices.length || isEmptySide(r, bay, face)) continue   // an empty bay side loses nothing (utils/bayEmpty.js)
    out.push({ rackId: r.id, bayIndex: bay, faces: [face], positionIndices, positionsLost: positionIndices.length * (lv ? lv(r, bay, face) : r.levels || 1), level, kind: 'narrow-aisle', cause, width })
  }
  return out
}

/** The positions a column check result already blocks, as "rack:bay:face:position" (so they count once). */
export function blockedKeys(res) {
  const out = new Set()
  if (!res) return out
  for (const c of [...(res.rackConflicts || []), ...(res.pickBlocks || [])]) {
    if (c.bayIndex == null) continue
    for (const f of c.faces || [0]) for (const p of c.positionIndices || []) out.add(c.rackId + ':' + c.bayIndex + ':' + f + ':' + p)
  }
  return out
}
void rackFootprint
