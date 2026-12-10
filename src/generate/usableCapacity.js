// usableCapacity.js
// ─────────────────────────────────────────────────────────────────────────────
// Gross vs usable pallet positions for a set of placed objects. Gross is
// getLayoutCapacity's count of every position the racks hold. Usable takes
// off what the column check says is lost: positions a column sits in, and
// positions whose every pick zone a column blocks (checkColumns counts each
// once). The Column Check panel, the capacity headline and the orientation
// auto-pick all read these same helpers, so the three can't disagree.
// ─────────────────────────────────────────────────────────────────────────────

import { narrowAisleBlocks, blockedKeys } from './narrowAisles'
import { checkColumnsFor } from '../utils/equipment'
import { bayLedger } from '../utils/bayLedger'
import { getLayoutCapacity } from '../utils/capacity'
import { checkColumns, expandColumnGrid, MHE_PROFILES } from './columnCheck'
import { DEFAULT_RULES } from '../rules/defaults'
import { levelsResolver } from '../utils/elevations'
import { coverLost } from './coverLost'   // (rack-round2 7)
import { isOff, ruleProfile } from '../rules/checkRules'   // (rules)
import { walkwayInNow } from '../utils/zoneCheck'
import { blockedKeySet, blockedLost } from '../utils/blockedBays'   // (panels-simple) Block this bay

const GS = 40

export const isRack = o => typeof o?.type === 'string' && o.type.startsWith('rack_')

/** Column footprints from every visible column grid. */
export function layoutColumns(objects, gridSize = GS) {
  return objects
    .filter(o => o.type === 'column_grid' && o.showGrid !== false)
    .flatMap(g => expandColumnGrid(g, gridSize, objects))
}

/** Building outlines (world polygons) — fpVerts already carries any rotation. */
export function layoutFloors(objects) {
  return objects
    .filter(o => typeof o.type === 'string' && o.type.startsWith('fp_') && Array.isArray(o.fpVerts))
    .map(o => o.fpVerts)
}

/** The truck profile the column check tests with: the rules table's entry,
 *  falling back to the shipped profile (same order useColumnCheck uses). */
export function mheProfile(key = 'reach', rules = DEFAULT_RULES) {
  const m = rules?.mhe?.[key]
  const base = MHE_PROFILES[key] || MHE_PROFILES.reach
  return m ? { ...base, key, ...m } : base
}

/** The column check over a set of objects, or null when there is nothing
 *  to check (no racks or no columns). */
export function runColumnCheck(objects, { profile = MHE_PROFILES.reach, gridSize = GS, pickBothSides = false, elevations = null } = {}) {
  const racks = objects.filter(isRack)
  const columns = layoutColumns(objects, gridSize)
  if (!racks.length || !columns.length) return null
  // each rack held to its own aisle equipment (utils/equipment.js)
  const res = checkColumnsFor(objects, { racks, columns, profile: ruleProfile(profile), gridSize, pickBothSides, floors: layoutFloors(objects), levelsAt: levelsResolver(elevations) })
  /* (rules) a rule Off: its findings gone everywhere they show — Check, the X marks, usable. Column clearance: the columns in a
     pick zone; Rack on a column: the columns in a rack and on its frames; the Forklift aisle minimum: the columns in an aisle */
  if (!res) return res
  const offPick = isOff('columnClear'), offRack = isOff('rackOnColumn'), offAisle = isOff('forkliftAisle')
  if (!offPick && !offRack && !offAisle) return res
  return { ...res, ...(offPick ? { pickBlocks: [] } : {}), ...(offRack ? { rackConflicts: [], uprightHits: [] } : {}), ...(offAisle ? { aisleBlocks: (res.aisleBlocks || []).filter(b => b.level !== 1) } : {}) }
}

/** usable = gross − in-rack losses − pick-zone losses − narrow-aisle losses (a face with less than the pick width
 *  in front of it: narrowAisles.js — counted even with no columns at all). `check` lets a caller
 *  that already ran the column check pass its result instead of rerunning it; `ledger` likewise the bay
 *  ledger. Gross counts an overlapped bay once (utils/bayLedger.js), so a loss on a bay the ledger leaves
 *  out isn't taken off — the usable figure never goes below what is really there, nor above gross. */
export function usableCapacity(objects, { profile, gridSize = GS, rules = DEFAULT_RULES, check, ledger, elevations = null } = {}) {
  const L = ledger || bayLedger(objects, gridSize, elevations)
  const gross = getLayoutCapacity(objects, rules, L, levelsResolver(elevations)).total   // (lane-positions: a lane rack's levels)
  const res = check !== undefined ? check : runColumnCheck(objects, { profile, gridSize, elevations })
  // (panels-simple) a blocked bay is lost whole: nothing else is counted on it again
  const blk = blockedKeySet(objects)
  const counts = (c) => { if (c.bayIndex != null && blk.has(c.rackId + '|' + c.bayIndex)) return false; const e = L.racks.get(c.rackId); return !e || c.bayIndex == null || e.counted[c.bayIndex] !== false }
  const inRackLost = res ? (res.rackConflicts || []).filter(counts).reduce((t, c) => t + (c.positionsLost || 0), 0) : 0
  const pickZoneLost = res ? (res.pickBlocks || []).filter(counts).reduce((t, c) => t + (c.positionsLost || 0), 0) : 0
  const prof = profile || MHE_PROFILES.reach
  const narrowLost = narrowAisleBlocks(objects, { profile: prof, gridSize, already: blockedKeys(res), elevations }).filter(counts).reduce((t, c) => t + c.positionsLost, 0)
  // (rack-round2 7) covered by a zone or an overlap with a rack that is not a beam rack, or behind a short face
  const cover = coverLost(objects, { gridSize, profile: prof, elevations, walkwayIn: walkwayInNow() })
  const blockedN = blk.size ? blockedLost(objects, elevations, (id, b) => { const e = L.racks.get(id); return !e || e.counted[b] !== false }).reduce((t, c) => t + c.n, 0) : 0
  return { gross, usable: Math.max(0, gross - inRackLost - pickZoneLost - narrowLost - cover.total - blockedN), inRackLost, pickZoneLost, narrowLost, coverLost: cover.total, blockedLost: blockedN }
}

/** One rack's positions lost to the same three causes as usableCapacity — in-rack columns, blocked pick zones,
 *  narrow aisles — each counted bay once (the card's "N usable" for the selected rack). */
export function rackPositionsLost(rackId, objects, { profile, gridSize = GS, check, ledger, elevations = null } = {}) {
  const L = ledger || bayLedger(objects, gridSize, elevations)
  const res = check !== undefined ? check : runColumnCheck(objects, { profile, gridSize, elevations })
  const blk = blockedKeySet(objects), cnt = (id, b) => { const e = L.racks.get(id); return !e || e.counted[b] !== false }
  const mine = (c) => { if (c.rackId !== rackId) return false; if (c.bayIndex != null && blk.has(c.rackId + '|' + c.bayIndex)) return false; const e = L.racks.get(c.rackId); return !e || c.bayIndex == null || e.counted[c.bayIndex] !== false }
  const sum = (list) => list.filter(mine).reduce((t, c) => t + (c.positionsLost || 0), 0)
  const prof = profile || MHE_PROFILES.reach
  return (res ? sum(res.rackConflicts || []) + sum(res.pickBlocks || []) : 0)
    + sum(narrowAisleBlocks(objects, { profile: prof, gridSize, already: blockedKeys(res), elevations }))
    + (coverLost(objects, { gridSize, profile: prof, elevations, walkwayIn: walkwayInNow() }).byRack.get(rackId) || 0)   // (rack-round2 7)
    + (blk.size ? blockedLost(objects.filter(o => o.id === rackId), elevations, cnt).reduce((t, c) => t + c.n, 0) : 0)
}

/** The positions usableCapacity takes off, one entry per block, with its reason (the layout summary's "Lost to" —
 *  STUDIO.md §7a): { rackId, bayIndex, faces, n, reason: 'column' (in the rack or a pick zone) | 'narrow' (a
 *  rack-to-rack aisle under the pick width) | 'zone' (a zone nearest in front) | 'other' (the wall) }. The same blocks
 *  and the same counting rule as usableCapacity, so gross − Σ n is its usable. */
export function lostPositions(objects, { profile, gridSize = GS, check, ledger, elevations = null } = {}) {
  const L = ledger || bayLedger(objects, gridSize, elevations)
  const res = check !== undefined ? check : runColumnCheck(objects, { profile, gridSize, elevations })
  const blk = blockedKeySet(objects)
  const counts = (c) => { if (c.bayIndex != null && blk.has(c.rackId + '|' + c.bayIndex)) return false; const e = L.racks.get(c.rackId); return !e || c.bayIndex == null || e.counted[c.bayIndex] !== false }
  const out = []
  if (blk.size) for (const c of blockedLost(objects, elevations, (id, b) => { const e = L.racks.get(id); return !e || e.counted[b] !== false })) out.push({ ...c, reason: 'blocked' })
  const take = (c, reason) => { if (counts(c) && c.positionsLost > 0) out.push({ rackId: c.rackId, bayIndex: c.bayIndex, faces: c.faces || [], n: c.positionsLost, reason }) }
  if (res) for (const c of [...(res.rackConflicts || []), ...(res.pickBlocks || [])]) take(c, 'column')
  const prof = profile || MHE_PROFILES.reach
  for (const c of narrowAisleBlocks(objects, { profile: prof, gridSize, already: blockedKeys(res), elevations }))
    take(c, c.cause?.kind === 'rack' ? 'narrow' : c.cause?.kind === 'zone' ? 'zone' : 'other')
  // (rack-round2 7) covered by a zone or an overlap, or behind a short face
  for (const c of coverLost(objects, { gridSize, profile: prof, elevations, walkwayIn: walkwayInNow() }).list) out.push({ rackId: c.rackId, bayIndex: null, faces: [], n: c.n, reason: c.reason === 'zone' ? 'zone' : c.reason === 'face' ? 'narrow' : 'other' })
  return out
}
