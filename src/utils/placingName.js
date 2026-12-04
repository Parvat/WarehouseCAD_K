import { ZONE_KINDS } from '../generate/rackingArea'

/** What a placement is placing, for its status (canvas2/RowGroupBar.jsx): a zone by its kind ("office"), racks as
 *  rows, anything else as objects. */
export function placingName(items = []) {
  const n = items.length
  // (dealer-fixes-a, round 2) a building with what is in it: its name; one column
  const fps = items.filter(o => typeof o?.type === 'string' && o.type.startsWith('fp_'))
  if (fps.length) return fps.length === 1 ? (fps[0].label || 'building') : `${fps.length} buildings`
  if (n === 1 && items[0]?.single) return 'column'
  const zone = n === 1 && ZONE_KINDS.find(k => k.type === items[0]?.type)
  if (zone) return zone.label.toLowerCase()
  if (n === 1 && items[0]?.type === 'rack_pushback') return 'push-back'   // (pb-round4 3)
  if (n && items.every(o => typeof o?.type === 'string' && o.type.startsWith('rack_'))) return n === 1 ? 'row' : `${n} rows`
  return n === 1 ? 'object' : `${n} objects`
}
