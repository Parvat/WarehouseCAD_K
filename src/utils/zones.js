// zones.js — (zones-fix 1; restores panels-simple 29d41b3, reversing round2's one plain zone) a zone is a box no racking
// enters, of a TYPE: Office, Staging, Washroom or Custom zone (`zone_office`, `zone_staging`, `zone_washroom`,
// `zone_custom` — the type is the object's `type`, as panels-simple saved it). Each type has its default size and colour.
//   - placed from the Sections list (utils/zonePlace.js startZonePlace): a ready-made box of the type's size follows the
//     mouse, a click drops it, Esc cancels (utils/placement.js — the paste ghost's own placement);
//   - its Properties card (studio/panel/PropsCard.jsx ZoneCard): Name, Type, Width, Length, Fill, Line, Label size, Layer;
//   - its selection bar (studio/SelectionBar.jsx ZoneBar): Type ▾ · one colour button (the shared 10) · + Door · Copy · Delete;
//   - its name and its two sizes on the plan (render/zoneLabels.js), each typed in place by a double-click (round2, kept);
//   - its doors (render/zoneDoors.js): the zone's way in for Check (utils/zoneCheck.js).
// The type-based Check rules are back: a staging zone's way in needs the truck's travel width, the others the walkway.
// Pure: no store here.

/** The zone types: size in feet, the tint colour. (panels-simple's ZONE_KINDS; "Custom area" is now "Custom zone".) */
export const ZONE_KINDS = [
  { type: 'zone_office',   label: 'Office',      w: 40, h: 30, color: '#7c3aed', icon: 'Office' },
  { type: 'zone_staging',  label: 'Staging',     w: 40, h: 40, color: '#d97706', icon: 'Staging' },
  { type: 'zone_washroom', label: 'Washroom',    w: 20, h: 15, color: '#0284c7', icon: 'Washroom' },
  { type: 'zone_custom',   label: 'Custom zone', w: 30, h: 30, color: '#64748b', icon: 'Custom area' },
]
export const ZONE_TYPE = 'zone_custom'
export const isZoneType = (t) => typeof t === 'string' && t.startsWith('zone_')
/** A zone's type entry (an unknown `zone_*` reads as Custom zone). */
export const zoneKind = (z) => ZONE_KINDS.find(k => k.type === (typeof z === 'string' ? z : z?.type)) || ZONE_KINDS[3]
/** The list the Sections tool offers for placing, in the mockup's order (design/zone2.png frame 1): [{ id, label, icon }].
 *  `id` is the type; `icon` a name in studio/iconData.js (kind 'object'). */
export const ZONE_PLACE_ITEMS = ['zone_office', 'zone_washroom', 'zone_staging', 'zone_custom'].map(t => { const k = zoneKind(t); return { id: k.type, label: k.label, icon: k.icon } })

/** A zone's paint for line colour `c` (a hex): the line, and the fill its tint at 13 % (as panels-simple placed it). */
export const zonePaint = (c) => ({ stroke: c, fill: c + '22' })

/** A new zone of type `type`, centred at world point `at` (its default size and colour, named by its type). */
export function newZoneOfKind(type, at, gridSize = 40, { parentId = null, id } = {}) {
  const k = zoneKind(type), w = k.w * gridSize, h = k.h * gridSize
  return {
    ...(id ? { id } : {}), type: k.type, x: at.x - w / 2, y: at.y - h / 2, width: w, height: h, rotation: 0, opacity: 1, noFill: false,
    strokeWidth: 1.5, ...zonePaint(k.color), label: k.label, layerId: 'zones', ...(parentId ? { parentId } : {}),
  }
}

/** The change that makes zone `z` type `type`: its type; its name and colour follow when they are still the old type's
 *  own (a name or colour the user gave stays). → a patch, or null when it is that type already. */
export function zoneTypePatch(z, type) {
  if (!z || z.type === type) return null
  const was = zoneKind(z), k = zoneKind(type), p = { type: k.type }
  const lbl = String(z.label || '').trim()
  if (!lbl || lbl === was.label || (was.type === 'zone_custom' && lbl === 'Custom area')) p.label = k.label
  if (!z.stroke || String(z.stroke).toLowerCase() === was.color.toLowerCase()) Object.assign(p, zonePaint(k.color))
  return p
}
