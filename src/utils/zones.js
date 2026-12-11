// zones.js — (round2, item 7) a zone is ONE simple thing: a named, coloured box no racking enters. No kinds (was: Office,
// Staging, Washroom, Custom area — generate/rackingArea.js ZONE_KINDS), no type card, no layer or pattern choice.
//   - placed with the Sections tool's Zone (canvas2/zoneTool.js): drag a box — it is placed, the tool ends;
//   - drawn with its name in the middle and its width and length as two dimensions on its sides (render/zoneLabels.js);
//   - its name or a size double-clicked: typed right there on the plan (canvas2/ZoneEdit.jsx);
//   - selected: a bar of colour dots and Delete (studio/SelectionBar.jsx ZoneBar) — nothing in the right panel.
// A zone saved with a kind loads as a plain zone (`zone_custom`), its name (the kind's when it had none) and colour kept.
// Everything else a zone does is unchanged: Fill racking goes round it, its edges count as walls, the racks under one placed
// lose the bays it covers (utils/zoneCut.js) — none of that ever read the kind.

export const ZONE_TYPE = 'zone_custom'
export const isZoneType = (t) => typeof t === 'string' && t.startsWith('zone_')

/** The zone colours (the selection bar's dots, design/round2-final.png frame 6): `dot` the light tint shown, `c` the line
 *  and name colour. A zone's fill is its colour at 18%. */
export const ZONE_COLOURS = [
  { id: 'blue', name: 'Blue', c: '#3F6FB0', dot: '#DCE7F5' },
  { id: 'sand', name: 'Sand', c: '#B7852E', dot: '#FCE8C6' },
  { id: 'green', name: 'Green', c: '#3E9A6A', dot: '#D8F0E1' },
  { id: 'rose', name: 'Rose', c: '#C05A68', dot: '#F6D9DC' },
  { id: 'lilac', name: 'Lilac', c: '#7A69C4', dot: '#E5E0F8' },
  { id: 'grey', name: 'Grey', c: '#6B7280', dot: '#E6E7E9' },
]
export const ZONE_DEFAULT = ZONE_COLOURS[0]
/** A zone's paint for colour `c` (a hex line colour). */
export const zonePaint = (c) => ({ stroke: c, fill: c + '2E' })
/** The colour dot a zone shows as picked (its line colour), or null. */
export const zoneColourOf = (z) => ZONE_COLOURS.find(k => k.c.toLowerCase() === String(z?.stroke || '').toLowerCase()) || null

/** The next free name: Zone 1, Zone 2 … */
export function nextZoneName(objects = []) {
  const used = new Set(objects.filter(o => isZoneType(o?.type)).map(o => String(o.label || '').trim()))
  let n = 1
  while (used.has(`Zone ${n}`)) n++
  return `Zone ${n}`
}

/** A new zone's fields for box `b` (world px): plain, the default colour, the next name, on the Zones layer. */
export function newZone(objects, b, { parentId = null } = {}) {
  return {
    type: ZONE_TYPE, x: b.x, y: b.y, width: b.w, height: b.h, rotation: 0, opacity: 1, noFill: false, strokeWidth: 1.5,
    ...zonePaint(ZONE_DEFAULT.c), label: nextZoneName(objects), layerId: 'zones', ...(parentId ? { parentId } : {}),
  }
}

/* the kinds a zone was saved with before — only to name one that had no name of its own */
const OLD_KIND_NAME = { zone_office: 'Office', zone_staging: 'Staging', zone_washroom: 'Washroom', zone_custom: 'Custom area' }
/** A zone saved with a kind → a plain zone: its name (the kind's when none), colour and everything else kept. Anything else
 *  unchanged (the same object). */
export function plainZone(o) {
  if (!o || !isZoneType(o.type) || o.type === ZONE_TYPE) return o
  const label = (o.label && String(o.label).trim()) || OLD_KIND_NAME[o.type] || 'Zone'
  return { ...o, type: ZONE_TYPE, label }
}

// STUB (zones-fix-bar) — replaced by the zones agent's version on merge
/** The zone types the left bar's Sections list places, in order. */
export const ZONE_PLACE_ITEMS = [
  { id: 'zone_office', label: 'Office', icon: 'Office' },
  { id: 'zone_washroom', label: 'Washroom', icon: 'Washroom' },
  { id: 'zone_staging', label: 'Staging', icon: 'Staging' },
  { id: 'zone_custom', label: 'Custom zone', icon: 'Custom area' },
]
/** Starts placing a zone of type `typeId` (the stub: today's Zone tool, drag a box). */
export async function startZonePlace(typeId) { // eslint-disable-line no-unused-vars
  const [{ useCanvasStore }, { ZONE_TOOL }] = await Promise.all([import('../store/useCanvasStore'), import('../canvas2/zoneTool')])
  useCanvasStore.getState().setActiveTool(ZONE_TOOL)
}
