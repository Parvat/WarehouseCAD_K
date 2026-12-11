// export/pdfExport.js
// ─────────────────────────────────────────────────────────────────────────────
// Headless PDF export — replaces the old exportToPDFNow's DOM-clone-the-live-
// canvas approach entirely. This module never touches a mounted canvas: it
// reads the store's `objects` directly and draws them itself, the same way
// canvas2's Scene.jsx draws them — floor plans from getFpVertices/insetPolygon,
// column grids from expandColumnGrid, racks from render/rackOps.js's
// rackDrawOps (the renderer-neutral op list ALSO used by canvas2's Scene.jsx,
// so an export and the on-screen canvas2 drawing can never draw a rack two
// different ways). The output is one self-contained SVG string, in WORLD
// coordinates, wrapped in an A1-sized print page — no dependency on which
// canvas engine (or whether ANY canvas) is currently mounted.
//
// Scope: floor plans, zones (office, staging, washroom, custom area: a tinted
// rectangle and its name, as canvas2 draws them), column grids, every
// PORTED_RACK_TYPES rack, and the
// drawing's labels and marks — aisle and cross-aisle widths, column clearance
// labels and red aisle warnings, X marks, upright flags, oversized bays —
// from render/labelOps.js, the SAME ops the canvas paints, at the same Label
// size (labels are drawing size, so a label is as big on paper, relative to
// the racks, as on screen). The drawn shapes and texts (D1 — render/drawnShapes.js) print as on the canvas, on top.
// Other annotations, freehand strokes and the
// selection-only dimension labels are NOT drawn here (the building size lines and a column grid's gridlines are —
// col-grid round: always on the PDF); see the bug journal
// entry for why that's a deliberate boundary, not an oversight.
// ─────────────────────────────────────────────────────────────────────────────

import { C, DIM, PLAN, PLAN_TEXT_MIN, PLAN_KEPT, planTint, FONT } from '../theme/style'   // (style-pass)
import { computeBom } from '../utils/bom'
import { checkColumnsFor } from '../utils/equipment'
import { polygonOf, sectionStyle, boundaryOf, wallInOf, edgeRuns } from '../utils/sectionAreas'
import { isDoor } from '../utils/doorTool'
import { buildBomSheets } from './bomSheet'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Icon } from '../studio/Icon'
/* the export window's button glyphs: the icon set's (STUDIO.md §9) as markup — it is a plain HTML page, no React —
   in the button's own text colour */
const icon = (name) => renderToStaticMarkup(createElement(Icon, { name, size: 16, color: 'currentColor' }))
const ICON_X = icon('Close'), ICON_PRINTER = icon('Export')
import { levelsResolver, legendCounts } from '../utils/elevations'
import { bandRects, useElevView, tint, tintOn, ELEV_FILL_OPACITY } from '../utils/elevationDraw'
import { elevationLayout, itemSVG, lengthsByType, ftInDash, archScale, CARD_SHEET, CARD_FONT_PX } from '../utils/elevationDrawing'
import { typeIdAt, sprinklerClearance } from '../utils/elevations'
import { nameOf, ceilingFor, palletFor } from '../utils/project'
import { bayLedger } from '../utils/bayLedger'
import { getFpVertices, insetPolygon } from '../utils/canvas'
import { wallStyleOf, wallColorOf, wallHatch } from '../render/wallStyle'   // (round2, item 6)
import { zoneLabels, dimPieces } from '../render/zoneLabels'   // (round2, item 7)
import { doorsOf, doorGeom, doorDims, zoneEdgePieces } from '../render/zoneDoors'   // (zones-fix 1d)
import { DIM_BLUE } from '../render/labelOps'
import { pxToFtIn } from '../utils/units'   // (units) the project's units
import { expandColumnGrid } from '../generate/columnCheck'
import { rackDrawOps, PORTED_RACK_TYPES, uprightDrawRects, arrowGeom } from '../render/rackOps'
import { gapDims, flueMinIn, flueShown, outsideFloors } from '../render/gapDims'   // (dimensions B)
import { isUserDim, layoutUserDims, objectLabelBoxes } from '../utils/userDims'   // (dimensions E)
import { AISLE_LABEL_FONT_PX } from '../canvas2/hitTest'
import { aisleLabelOps, aisleLabelBoxes, clearanceOpsAll, clearanceSolids, blockedFaceOps, uprightOps, oversizedOps, chipSolids, userDimOps, slideToFree } from '../render/labelOps'
import { labelScale, autoPdfLabelInches, aisleLabelScale } from '../render/labelSize'
import { sectionLegend } from '../utils/sectionLegend'
import { columnAnnot, ANNOT } from '../render/columnAnnot'
import { doorDrawing, doorDrawingSVG } from '../render/doorAnnot'
import { buildingDims, DIM_INK } from '../render/buildingDims'
import { columnGridOps } from '../render/columnDraw'
import { aisleLabelLayout, aisleGapShown, gapShown, gapBase, aisleWarnProfile } from '../canvas2/hitTest'
import { equipmentResolver, designNotes } from '../utils/equipment'
import { crossAisleLabels } from '../canvas2/crossAisles'
import { faceAisleLabels } from '../generate/faceAisles'
import { narrowAisleBlocks, blockedKeys } from '../generate/narrowAisles'
import { overlapMarks, overlapOps } from '../render/overlapOps'   // (rack-fixes 1)
import { laneFaceGaps } from '../generate/laneFaces'   // (rack-round2 1)
import { faceLostMarks, chainShortMarks } from '../generate/coverLost'   // (rack-round3 4); (pb-round5 1) chainShortMarks
import { problemMarkers, problemMarksOps } from '../render/problemMarks'   // (bom-setups B1)
import { checkMarks } from '../utils/layoutCheck'
import { shelvingLabel, shelvingTag } from '../utils/shelving'   // (rack-round3 6)
import { rackFootprint as shelfFoot } from '../generate/rackFootprint'
import { walkwayInNow } from '../utils/zoneCheck'
import { useLabelPrefs } from '../canvas2/labelPrefs'
import { textLz, textHeight } from '../utils/textSizes'
import { buildCheckSheets } from './checkSheet'
import { checkForExport } from '../utils/layoutCheck'
import { getColumnCheckView } from '../generate/columnCheckView'
import { checkColumns } from '../generate/columnCheck'
import { layoutColumns, layoutFloors } from '../generate/usableCapacity'
import { withFaceBlocks } from '../canvas2/clearanceSource'
import { isShown, layerShown } from '../utils/layers'
import { isDrawn, drawnGeom, drawnSVG, textSVG } from '../render/drawnShapes'
import { getObjectBounds } from '../utils/canvas'
import { pbOverhangPx } from '../racks/pbOverhang'
import { onTop } from '../utils/stacking'   // (stacking)
import { placeRowLabels, rowLabelFs, rowReach } from '../canvas2/rowLabelPlace'   // (lane-fixes 8) the rack numbers, as the plan places them
import { rackNumbersNow } from '../utils/rackLines'
import { lineNamer, lineSections, chipText } from '../utils/lineNames'
import { RACK_NUMBER } from '../render/rackFamily'
import { useViewPrefs } from '../studio/viewPrefs'
import { gridBuilding } from '../utils/columnGrid'
import { isOff } from '../rules/checkRules'   // (rules)
import { buildPbElevationSheets, pbPrintOn } from './pbElevationSheet'   // (pb-round 5) the push-back elevations, with the Elevations switch

/* (basics-fixes) An object with no symbol of its own (the Ops and Safety items, a column / pillar, a partition wall, a
   window): its box, filled and edged as on the canvas, turned with it, its name in the middle when it fits — the canvas's
   FallbackShape, on paper. */
const otherName = (t) => String(t || '').replace(/^(mhe|util|safety|struct|annot|fp|rack|ops)_/, '').replace(/_/g, ' ')
const xmlEsc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/* (lane-fixes 8, pdf-parity) `px`: world units per screen px on paper — the canvas draws this edge in SCREEN px, and on
   paper 1 px = 0.25 mm (the drawn shapes' rule); without it the old 0.5 world units per px. */
export function otherSVG(o, px = 0.5) {
  if (o.type === 'circle' && Number.isFinite(o.cx)) return `<circle data-other="${o.type}" cx="${o.cx}" cy="${o.cy}" r="${o.r || 10}" fill="${o.noFill ? 'none' : (o.fill || 'none')}" stroke="${o.stroke || PLAN_KEPT.color.grey500}" stroke-width="${(o.strokeWidth || 1.5) * px}"/>`
  const b = getObjectBounds(o)
  if (!b || !(b.width > 0) || !(b.height > 0)) return ''
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2
  const turn = o.rotation ? ` transform="rotate(${o.rotation} ${cx} ${cy})"` : ''
  const fill = o.noFill ? 'none' : (o.fill || 'none'), stroke = o.stroke || PLAN_KEPT.color.grey500
  const fs = Math.min(11, b.height * 0.5), name = otherName(o.type)
  const words = b.width > 24 && b.height > 12 ? `<text x="${cx}" y="${cy + fs * 0.35}" font-size="${fs}" font-family="sans-serif" fill="${stroke}" fill-opacity="0.75" text-anchor="middle">${xmlEsc(name)}</text>` : ''
  return `<g data-other="${o.type}"${turn} opacity="${o.opacity ?? 1}"><rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" fill="${fill}" stroke="${stroke}" stroke-width="${(o.strokeWidth || 1.5) * px}"/>${words}</g>`
}

const FP_TYPES = new Set(['fp_rect', 'fp_l', 'fp_l_mirror', 'fp_t', 'fp_u', 'fp_cross'])
const isZone = (o) => typeof o?.type === 'string' && o.type.startsWith('zone_')

// One real-world millimetre per world px, at the app's fixed 40px = 1ft
// convention (gridSize varies per-document, but the px-per-foot ratio is
// always gridSize — this stays independent of that by converting through
// feet, not assuming 40).
const FT_TO_MM = 304.8
const mmPerWorldPx = (gridSize) => FT_TO_MM / gridSize

const A1 = { w: 841, h: 594 } // landscape mm; swapped for a tall plan

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/* On the sheet = on a shown layer (utils/layers.js). A LOCKED layer still
   prints: locking only stops picking, the same as on the canvas. */
const isLayerUsable = (layerMap, obj) => isShown(layerMap, obj)

/* ── Bounds — only over what this exporter actually draws, so an unrendered
   annotation off in a corner can't blow out the sheet's scale. */
function computeBounds(objects, gridSize) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const eat = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  for (const o of objects) {
    if (!o) continue
    if (FP_TYPES.has(o.type)) {
      const verts = o.fpVerts || getFpVertices(o)
      for (const v of verts) eat(v.x, v.y)
    } else if (o.type === 'column_grid') {
      for (const c of expandColumnGrid(o, gridSize, objects)) { eat(c.x, c.y); eat(c.x + c.w, c.y + c.h) }
    } else if (isZone(o)) {
      eat(o.x, o.y); eat(o.x + o.width, o.y + o.height)
    } else if (isDrawn(o)) {
      // (D1) a drawn shape: its outline's extent
      const g = drawnGeom(o)
      if (g.kind === 'ellipse') { eat(g.cx - g.rx, g.cy - g.ry); eat(g.cx + g.rx, g.cy + g.ry) } else for (const [px, py] of g.pts) eat(px, py)
    } else if (o.type === 'text' && o.text) {
      const b = getObjectBounds(o); eat(b.x, b.y); eat(b.x + b.width, b.y + b.height)
    } else if (PORTED_RACK_TYPES.has(o.type)) {
      const cx = o.x + o.width / 2, cy = o.y + o.height / 2
      const rot = ((o.rotation || 0) * Math.PI) / 180
      // Rotated corners, so a turned rack can't clip off the sheet edge.
      const hang = pbOverhangPx(o, gridSize)   // (pb-round6 2) its pallets past the back
      for (const [cxo, cyo] of [[0, -hang], [o.width, -hang], [o.width, o.height], [0, o.height]]) {
        const dx = cxo - o.width / 2, dy = cyo - o.height / 2
        eat(cx + dx * Math.cos(rot) - dy * Math.sin(rot), cy + dx * Math.sin(rot) + dy * Math.cos(rot))
      }
    } else if (o.type !== 'aisle' && o.type !== 'racking_area' && o.type !== 'section_area' && !isDoor(o)) {
      // (basics-fixes) an object printed as its box (otherSVG): its box on the sheet
      const b = getObjectBounds(o)
      if (b && b.width > 0 && b.height > 0) { eat(b.x, b.y); eat(b.x + b.width, b.y + b.height) }
    }
  }
  if (minX === Infinity) return null
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/* ── Floor plan — ported from canvas2's FloorPlanShape, SVG instead of a Konva
   sceneFunc: outer verts fill the wall colour, the inset polygon (same
   insetPolygon used on screen) cuts the interior out via evenodd, so the
   wall band is always the true wall thickness at any zoom the PDF is viewed
   at — it's real geometry, not a stroke width standing in for one.

   Print default differs from the screen default on purpose: canvas2's own
   default interior fill is near-black (right for sitting on a dark studio
   canvas), which would print as a black slab covering most of the sheet.
   An explicit obj.fill (the author picked a colour) is always honoured;
   only the UNSET case gets the print-appropriate default. */
function floorPlanSVG(obj, gridSize, px = null) {
  const verts = obj.fpVerts || getFpVertices(obj)
  if (!verts || verts.length < 3) return ''
  const wt = obj.wallThicknessFt ? obj.wallThicknessFt * gridSize : (obj.strokeWidth || 10)
  const inner = insetPolygon(verts, wt)
  // (round2, item 6) its wall style and colour, as on the plan (render/wallStyle.js)
  const wallColor = wallColorOf(obj), style = wallStyleOf(obj)
  const floorColor = obj.noFill ? 'none' : (obj.fill || C.white)
  const path = (pts) => pts.map((v, i) => `${i ? 'L' : 'M'}${v.x},${v.y}`).join(' ') + ' Z'
  const band = `${path(verts)} ${path([...inner].reverse())}`
  let wall = ''
  if (style === 'solid') wall = `<path d="${band}" fill="${wallColor}" fill-rule="evenodd"/>`
  else {
    // the thin lines: the canvas's 1.5 screen px, printed as the drawn shapes print (`px` world units a screen px)
    // (style-pass; STYLE.md §6) Hollow / Hatch 1.5 px, Hatch's 45° lines 1.2 px every 5 px, Line 3 px — the screen's, at the sheet
    const u = px || gridSize * 0.025
    const lw = Math.min(Math.max(wt * 0.9, 0.01), PLAN.wall.hollow * u)
    const line = (pts, w = lw) => `<path d="${path(pts)}" fill="none" stroke="${wallColor}" stroke-width="${w}" stroke-linejoin="miter"/>`
    if (style === 'line') wall = line(insetPolygon(verts, wt / 2), PLAN.wall.line * u)
    else {
      if (style === 'hatch') {
        const id = 'wh-' + String(obj.id || Math.random().toString(36).slice(2)).replace(/[^\w-]/g, '')
        wall += `<clipPath id="${id}"><path d="${band}" clip-rule="evenodd" fill-rule="evenodd"/></clipPath>` +
          `<g clip-path="url(#${id})"><path d="${wallHatch(verts, PLAN.wall.hatchEvery * u).map(([a, b, c, d]) => `M${a},${b}L${c},${d}`).join('')}" stroke="${wallColor}" stroke-width="${PLAN.wall.hatchLine * u}" fill="none"/></g>`
      }
      wall += line(insetPolygon(verts, lw / 2)) + line(insetPolygon(verts, Math.max(lw / 2, wt - lw / 2)))
    }
  }
  return `<g opacity="${obj.opacity ?? 1}" data-wall-style="${style}">` +
    (floorColor !== 'none' ? `<path d="${path(inner)}" fill="${floorColor}"/>` : '') +
    wall +
    `</g>`
}

/* ── The building's size as dimension lines (render/buildingDims.js — the canvas's own layout) — always on the PDF
   (col-grid round). */
// (style-pass, STYLE.md §4) a building dimension's 45° end ticks (DIM.tick.length screen px at the sheet's lz) and its
// extension lines (DIM.ext.gap off the corner, DIM.ext.past beyond the line)
const bdTicks = (d, lz) => d.ends.map(([x, y]) => {
  const a = Math.atan2(d.dir[1], d.dir[0]) - (DIM.tick.angle * Math.PI) / 180, h = DIM.tick.length / 2 / lz
  return [x - Math.cos(a) * h, y - Math.sin(a) * h, x + Math.cos(a) * h, y + Math.sin(a) * h]
})
const bdExt = (d, lz) => d.corners.map((c, k) => {
  const e = d.ends[k], dx = e[0] - c[0], dy = e[1] - c[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L
  const g = DIM.ext.gap / lz, p = DIM.ext.past / lz
  return [c[0] + ux * g, c[1] + uy * g, e[0] + ux * p, e[1] + uy * p]
})
function buildingDimsSVG(obj, gridSize, lz, objects = []) {
  // (doors-edit) past the door chains outside its walls
  const dims = buildingDims(obj, gridSize, lz)
  if (!dims.length) return ''
  const sw = 1 / lz, ln = (l, extra = '') => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="${DIM_INK}" stroke-width="${sw}"${extra}/>`
  return `<g data-building-dims="${esc(obj.id || '')}">` + dims.map(d =>
    d.line.map(l => ln(l)).join('') + bdTicks(d, lz).map(l => ln(l)).join('') + bdExt(d, lz).map(l => ln(l)).join('') +   // (style-pass §4) 45° ticks; extension lines 2 off the corner, 4 past the line
    `<text x="${d.tx}" y="${d.ty}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-weight="${DIM.text.weight}" font-size="${d.fs}" fill="${DIM_INK}"${d.angle ? ` transform="rotate(${d.angle} ${d.tx} ${d.ty})"` : ''}>${esc(d.text)}</text>`).join('') + '</g>'
}

/* ── Column grid — the real column squares in the canvas's own look
   (render/columnDraw.js: solid body, I-beam web and flanges, a thin outline
   in drawing units), from the same expandColumnGrid the check measures. */
/* ── Zone — canvas2's ZoneShape (shapes.jsx): its colour as a light tint and
   a 1.5-unit outline, its name centred, drawing-size text sized to the zone. */
function zoneSVG(obj, gridSize, px = null) {
  if (!(obj.width > 0) || !(obj.height > 0)) return ''
  const stroke = /^#[0-9a-f]{6}$/i.test(obj.stroke || '') ? obj.stroke : PLAN_KEPT.color.slate
  // (CLAUDE.md Rule 8 — the CAD text model) its name at the zone names' real height (utils/textSizes.js 'names', its own if set)
  const fs = textHeight('names', gridSize, obj.labelSizeIn)
  const name = esc(zoneLabels(obj, gridSize)?.name.text || obj.label || 'Zone')   // (zones-fix) an unnamed zone: its type's name, as on the plan
  // (round2, item 7) its width above and its length at its right side, as on the plan (render/zoneLabels.js)
  const L = zoneLabels(obj, gridSize), sw = px || gridSize * 0.025
  // (zones-fix 1b) the sizes are plan dimensions: the dimension blue, as on the plan
  const ln = (l, c = DIM_BLUE, dash = '') => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="${c}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
  const dim = (d, anchor) => [...dimPieces(d), ...d.ticks].map(l => ln(l)).join('') +
    `<text x="${d.tx}" y="${d.ty}" text-anchor="${anchor}" dominant-baseline="central" font-family="'Plus Jakarta Sans', sans-serif" font-size="${d.fs}" fill="${DIM_BLUE}">${esc(d.text)}</text>`
  // (zones-fix 1d) its doors: the edge broken at each, the leaf and the dashed swing, the offset and the opening dimensions
  const doors = doorsOf(obj), lw = px ? 1.5 * px : gridSize * 0.0375
  const edge = doors.length ? zoneEdgePieces(obj, doors).map(l => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="${stroke}" stroke-width="${lw}"/>`).join('') : ''
  const doorSvg = doors.map(d => {
    const g = doorGeom(obj, d), D = doorDims(obj, d, gridSize)
    const pts = []; for (let i = 0; i < g.arc.length; i += 2) pts.push(`${g.arc[i]},${g.arc[i + 1]}`)
    const dd = (k) => k ? [k.line, ...k.ticks].map((l, i) => ln(l, k.color, i === 0 && k.dotted ? `${sw * 2} ${sw * 3}` : '')).join('') +
      `<text x="${k.tx}" y="${k.ty}" text-anchor="${k.align === 'center' ? 'middle' : k.align === 'left' ? 'start' : 'end'}" dominant-baseline="central" font-family="'Plus Jakarta Sans', sans-serif" font-size="${k.fs}" fill="${k.color}">${esc(k.text)}</text>` : ''
    return `<g data-zone-door="${esc(d.id || '')}">` +
      `<line x1="${g.hinge.x}" y1="${g.hinge.y}" x2="${g.tip.x}" y2="${g.tip.y}" stroke="${stroke}" stroke-width="${lw}"/>` +
      `<polyline points="${pts.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-dasharray="${sw * 4} ${sw * 3}"/>` + dd(D.offset) + dd(D.width) + '</g>'
  }).join('')
  return `<g data-zone="${esc(obj.id || '')}">` +
    `<rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" fill="${stroke}" fill-opacity="0.13" stroke="${doors.length ? 'none' : stroke}" stroke-width="${lw}"/>` +   // (pdf-parity) the canvas's 1.5 screen px
    edge +
    `<text x="${obj.x + obj.width / 2}" y="${obj.y + obj.height / 2}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-weight="${PLAN_KEPT.weight.semibold}" font-size="${fs}" fill="${stroke}">${name}</text>` +
    (L ? `<g data-zone-dims>${dim(L.width, 'middle')}${dim(L.length, 'start')}</g>` : '') + doorSvg + '</g>'
}

/* ── Section (utils/sectionAreas.js) — as on the plan: a very light fill, a dashed 1-unit outline; its name is in the key
   (sectionKeySVG — legend round: no name on its floor); `u`: world px per paper mm. */
function sectionSVG(obj, u, doors = [], gridSize = 40) {
  if (!(obj.width > 0) || !(obj.height > 0)) return ''
  const pts = polygonOf(obj).map(p => p.join(',')).join(' '), st = sectionStyle(obj, false), b = boundaryOf(obj)
  // its colour (the outline, a tint, the label); a Fence or a Wall on its edges, cut where a door stands
  const runs = b === 'none' ? [] : edgeRuns(obj, doors)
  const edge = b === 'fence' ? { c: PLAN_KEPT.color.sectionInk, w: 0.35 * u } : { c: C.panel, w: (wallInOf(obj) / 12) * gridSize }
  return `<g data-section="${esc(obj.id || '')}">` +
    `<polygon points="${pts}" fill="${st.fill || 'none'}"${b === 'none' ? ` stroke="${st.stroke}" stroke-width="${0.3 * u}" stroke-dasharray="${1.8 * u} ${1.2 * u}"` : ''}/>` +
    runs.map(r => `<line x1="${r.a[0]}" y1="${r.a[1]}" x2="${r.b[0]}" y2="${r.b[1]}" stroke="${edge.c}" stroke-width="${edge.w}"/>`).join('') +
    `</g>`
}

/* ── The sections' key (legend round): as on the plan (utils/sectionLegend.js — the same layout, the canvas's label
   size), just outside each building at its bottom-left: each section's colour swatch and its name. */
function sectionKeySVG(objects, gridSize, lz) {
  return sectionLegend(objects, gridSize, lz).map(L => `<g data-section-key="${esc(L.fpId)}">` +
    `<rect x="${L.x}" y="${L.y}" width="${L.w}" height="${L.h}" rx="${L.m.fs * 0.3}" fill="${C.white}" stroke="${PLAN_KEPT.color.legendLine}" stroke-width="${L.m.fs * 0.06}"/>` +
    L.items.map(q => `<rect x="${q.sx}" y="${q.sy}" width="${L.m.sw}" height="${L.m.sw}" rx="${L.m.sw * 0.2}" fill="${q.color || PLAN_KEPT.color.gridline}"/>` +
      `<text x="${q.tx}" y="${q.y + q.h / 2}" dominant-baseline="central" font-family="'Plus Jakarta Sans', sans-serif" font-size="${L.m.fs}" fill="${C.panel}">${esc(q.name)}</text>`).join('') +
    '</g>').join('')
}

/* ── (lane-fixes 8, pdf-parity) The rack numbers — R1, R2–R3, D1, S1 … — where the plan draws them (canvas2/rowLabelPlace.js:
   the same places, worked out once in drawing units), at their real height (Rule 8): plain in the rack numbers' colour, or
   Per section a chip in the section's colour. Shown as on the plan: the Racking layer on and the View card's Row numbers. */
export function rowNumberPlaces(objects, gridSize, elevations = null, { layerMap = null } = {}) {
  if (layerMap && !layerShown(layerMap, 'racking')) return []
  try { if (!useViewPrefs.getState().rowLabels) return [] } catch { /* outside the app: shown */ }
  const lines = rackNumbersNow(objects, gridSize)
  if (!lines.length) return []
  const fs = rowLabelFs(textLz('row', gridSize))
  // (bom-setups B1) the aisle chips as printed — a failing one with what it needs (graded as the plan grades them)
  let warn = null; try { warn = aisleWarnProfile(layerMap || [{ id: 'checks', visible: true }]) } catch { /* plain */ }
  return placeRowLabels(lines, fs, aisleLabelBoxes(objects, gridSize, useLabelPrefs.getState().labelSize, { profile: warn }), lineNamer(objects, elevations, gridSize), objects, gridSize, { keepBlocked: true }).map(p => ({ ...p, fs }))   // (round2 5) every one printed
}
export function rowNumbersSVG(places, objects, gridSize, elevations = null) {
  if (!places.length) return ''
  const secOf = lineSections(objects, elevations, gridSize)
  const font = `font-family="'Plus Jakarta Sans', sans-serif"`
  const one = (p) => {
    const fs = p.fs, my = p.y + p.h / 2, col = secOf ? secOf.get(p.nos[0])?.color : null
    if (!col) {
      const x = p.align === 'right' ? p.x + p.w : p.align === 'left' ? p.x : p.x + p.w / 2
      return `<text data-rack-number="${esc(p.text)}" x="${x}" y="${my}" font-size="${fs}" ${font} fill="${RACK_NUMBER}" text-anchor="${p.align === 'right' ? 'end' : p.align === 'left' ? 'start' : 'middle'}" dominant-baseline="central">${esc(p.text)}</text>`
    }
    // a chip (Per section): as RackLineLabels draws it
    const tw = p.text.length * fs * 0.62 + fs * 0.5, cx = (p.align === 'right' ? p.x + p.w - tw : p.align === 'left' ? p.x : p.x + p.w / 2 - tw / 2) + tw / 2
    return `<rect x="${cx - tw / 2}" y="${my - p.h / 2}" width="${tw}" height="${p.h}" rx="${fs * 0.25}" fill="${col}"/>` +
      `<text data-rack-number="${esc(p.text)}" x="${cx}" y="${my}" font-size="${fs}" ${font} font-weight="${PLAN_KEPT.weight.semibold}" fill="${chipText(col)}" text-anchor="middle" dominant-baseline="central">${esc(p.text)}</text>`
  }
  // (round2 5, frame 5 B) a line up and down: its label turned to run along it, as the plan draws it — every one printed
  return '<g data-rack-numbers="1">' + places.map(p => (p.turned
    ? `<g data-rack-turned="1" transform="translate(${p.x} ${p.y + p.h}) rotate(-90)">${one({ ...p, x: 0, y: 0, w: p.h, h: p.w, align: 'left' })}</g>`
    : one(p))).join('') + '</g>'
}

/* ── A column grid's gridlines, bubbles and dimension chains (render/columnAnnot.js) — always on the PDF (col-grid). */
function columnAnnotSVG(obj, gridSize, objects, lz, clear = null) {
  const a = columnAnnot(obj, objects, gridSize, lz, clear)
  if (!a) return ''
  const sw = a.u, ln = (l) => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="${ANNOT.ink}" stroke-width="${sw}"/>`
  const font = `font-family="'Plus Jakarta Sans', sans-serif" font-weight="${PLAN_KEPT.weight.semibold}"`
  return `<g data-column-annot="${esc(obj.id || '')}">` +
    a.lines.map(l => `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="${ANNOT.line}" stroke-width="${sw}" stroke-dasharray="${a.dash} ${a.dash}"/>`).join('') +
    a.chain.map(c => [...c.segs, ...c.ticks].map(ln).join('') +
      `<text x="${c.tx}" y="${c.ty}" text-anchor="middle" dominant-baseline="central" ${font} font-size="${a.fs}" fill="${ANNOT.ink}">${esc(c.text)}</text>`).join('') +
    a.bubbles.map(b => `<circle cx="${b.x}" cy="${b.y}" r="${b.r}" fill="${ANNOT.bubbleFill}" stroke="${ANNOT.bubble}" stroke-width="${sw}"/><text x="${b.x}" y="${b.y}" text-anchor="middle" dominant-baseline="central" ${font} font-size="${b.fs}" fill="${ANNOT.bubble}">${esc(b.text)}</text>`).join('') +
    '</g>'
}

function columnGridSVG(obj, gridSize, objects = null) {
  const g = columnGridOps(obj, gridSize, objects)
  if (!g) return ''
  return `<g>` +
    `<path d="${g.body}" fill="${g.color}" opacity="${g.opacity.body}"/>` +
    `<path d="${g.web}" fill="${g.color}" opacity="${g.opacity.web}"/>` +
    `<path d="${g.flanges}" fill="${g.color}" opacity="${g.opacity.flanges}"/>` +
    `<path d="${g.outline}" fill="none" stroke="${g.color}" stroke-width="${g.outlineWidth}"/>` +
    `</g>`
}

/* ── One rackDrawOps op → an SVG element. Same op shapes canvas2's Ops
   component (shapes.jsx) paints with Konva — ported to markup instead of
   canvas calls, not reinvented. `lz` is the sheet's label scale: the travel
   arrows are drawing size, like the labels. */
function opToSVG(o, lz, px = 1) {
  void lz   // (rack-design) a rack's arrows and words are real sizes, not the label size
  /* (lane-fixes 8, pdf-parity) the canvas draws these edges, hairlines and slot dashes in SCREEN px (strokeScaleEnabled off):
     on paper 1 px = 0.25 mm (`px` world units), as the drawn shapes print — they printed px as world units, a third as heavy */
  if (px !== 1 && (o.op === 'rect' || o.op === 'path' || o.op === 'lines' || o.op === 'slots')) {
    const dash = o.dash == null ? o.dash : (Array.isArray(o.dash) ? o.dash : String(o.dash).split(/[ ,]+/).map(Number)).map(v => v * px).join(' ')
    o = { ...o, strokeWidth: (o.strokeWidth ?? 1) * px, ...(o.dash != null ? { dash } : null) }
  }
  if (o.op === 'rect') {
    return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" ` +
      `fill="${o.fill || 'none'}" stroke="${o.stroke || 'none'}" stroke-width="${o.strokeWidth ?? 1}" ` +
      `opacity="${o.opacity ?? 1}"/>`
  }
  if (o.op === 'path') {
    return `<path d="${o.d}" fill="${o.fill || 'none'}" stroke="${o.stroke || 'none'}" ` +
      `stroke-width="${o.strokeWidth ?? 1}" ${o.dash ? `stroke-dasharray="${o.dash}"` : ''} ` +
      `opacity="${o.opacity ?? 1}"/>`
  }
  /* Uprights at their real width, exactly as on screen. */
  if (o.op === 'uprights') {
    return `<g fill="${o.fill}">` +
      uprightDrawRects(o).map(r => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`).join('') +
      `</g>`
  }
  /* (rack-design) hairlines and the dashed pallet slots — the same lines the canvas draws, no fill */
  if (o.op === 'lines') {
    return `<path d="${o.d}" fill="none" stroke="${o.stroke}" stroke-width="${o.strokeWidth ?? 1}" ` +
      `${o.dash ? `stroke-dasharray="${o.dash}"` : ''} opacity="${o.opacity ?? 1}"/>`
  }
  if (o.op === 'slots') {
    return `<g fill="none" stroke="${o.stroke}" stroke-width="${o.strokeWidth ?? 1}" stroke-dasharray="${o.dash}"${o.opacity != null ? ` opacity="${o.opacity}"` : ''}>` +
      o.rects.map(r => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`).join('') + `</g>`
  }
  if (o.op === 'dots') {
    let s = ''
    for (let k = 0; k < o.pts.length; k += 2) s += `<circle cx="${o.pts[k]}" cy="${o.pts[k + 1]}" r="${o.r}"/>`
    return `<g fill="${o.fill}">${s}</g>`
  }
  if (o.op === 'text') {
    return `<text x="${o.x}" y="${o.y + o.size * 0.82}" font-size="${o.size}" text-anchor="middle" ` +
      `font-family="Plus Jakarta Sans, sans-serif" font-weight="${o.bold ? 700 : 600}" fill="${o.color}"` +
      `${o.halo ? ` stroke="${C.white}" stroke-width="${o.size * 0.35}" stroke-linejoin="round" paint-order="stroke"` : ''}>${o.text}</text>`
  }
  /* Travel arrows: world size, inside the lane's front pallet (arrowGeom, the same geometry the canvas draws). */
  if (o.op === 'arrows') {
    return `<g stroke="${o.color}" fill="${o.color}" stroke-width="${o.strokeWidth}">` +
      arrowGeom(o).map(a => `<line x1="${a.shaft[0]}" y1="${a.shaft[1]}" x2="${a.shaft[2]}" y2="${a.shaft[3]}"/>` +
        `<polyline points="${a.head[0]},${a.head[1]} ${a.head[2]},${a.head[3]} ${a.head[4]},${a.head[5]}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`).join('') + `</g>`
  }
  return ''
}

/* ── The doors (doors-edit round): each door's footprint in its colour, then — always on the PDF — every door's tag (D1 …,
   M1 …) and every door wall's gap chain (render/doorAnnot.js). */
function doorsSVG(objects, gridSize, lz) {
  // (doors5) as the canvas zoomed in: each door's clear space dashed, the door a thin bar on its wall, its number badge,
  // its width on a short line inside the box, the gaps between the boxes (render/doorAnnot.js)
  if (!objects.some(isDoor)) return ''
  // (CLAUDE.md Rule 8 — the CAD text model) the chain and the badges at their real heights (utils/textSizes.js), as on the plan
  void lz
  return `<g data-doors="">${doorDrawingSVG(objects, gridSize, textLz('doorValue', gridSize), labelOpToSVG, 1 / textLz('doorBadge', gridSize))}</g>`
}

/* ── One label op (render/labelOps.js) → an SVG element: the same ops the
   canvas paints with Konva (canvas2/LabelOps.jsx), in world units. */
const pts = (a) => { let out = ''; for (let i = 0; i < a.length; i += 2) out += (i ? ' ' : '') + a[i] + ',' + a[i + 1]; return out }
const dashAttr = (d) => (d && d.length ? ` stroke-dasharray="${d.join(' ')}"` : '')
export function labelOpToSVG(o) {
  const op = ` opacity="${o.opacity ?? 1}"`
  if (o.op === 'line') return `<polyline points="${pts(o.points)}" fill="none" stroke="${o.stroke}" stroke-width="${o.strokeWidth}"${dashAttr(o.dash)}${op}/>`
  if (o.op === 'poly') return `<polygon points="${pts(o.points)}" fill="${o.fill || 'none'}" stroke="${o.stroke || 'none'}" stroke-width="${o.strokeWidth ?? 0}"${op}/>`
  if (o.op === 'circle') return `<circle cx="${o.x}" cy="${o.y}" r="${o.r}" fill="${o.fill || 'none'}" stroke="${o.stroke || 'none'}" stroke-width="${o.strokeWidth ?? 0}"${op}/>`
  if (o.op === 'rect') return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.cornerRadius ?? 0}" fill="${o.fill || 'none'}" stroke="${o.stroke || 'none'}" stroke-width="${o.strokeWidth ?? 0}"${dashAttr(o.dash)}${op}/>`
  if (o.op === 'text') return `<text x="${o.x + o.w / 2}" y="${o.y + o.h / 2}" font-size="${o.fontSize}" font-family="${o.fontFamily}"${o.fontStyle ? ` font-weight="${o.fontStyle}"` : ''} fill="${o.fill}" text-anchor="middle" dominant-baseline="central"${o.turned ? ` transform="rotate(-90 ${o.x + o.w / 2} ${o.y + o.h / 2})"` : ''}>${esc(o.text)}</text>`
  return ''
}

/* ── The labels and marks layer, in the canvas's own order (Overlays.jsx):
   aisle labels, cross-aisle labels, column clearances + red warnings, X
   marks, upright flags, oversized bays. `opts`: labelSize, showColumnLabels,
   showAisles, and the column check's profile / pickBothSides / showMarks. */
export function labelsSVG(objects, gridSize, opts) {
  const lz = labelScale(opts.labelSize, gridSize)   // a Label size key or inches
  const ops = []
  // the aisle width labels graded as on screen: coloured while the Checks layer and the markings are on
  const warnProfile = opts.showMarks ? (opts.profile || null) : null
  // (bom-setups B1) Check's items marked as OK: their markers are not printed (as on screen)
  const marks = checkMarks(opts.elevations)
  // (CLAUDE.md Rule 8 — the CAD text model) nothing is left out: a pill longer than its gap sits past its arrow's end
  const fitted = (lops) => lops
  if (opts.showAisles) {
    // the labels the plan shows: never across a section edge unless a real aisle, never open floor (hitTest.js gapShown)
    const gapR = equipmentResolver(objects, opts.profile || gapBase())
    for (const a of objects) {
      if (a.type !== 'aisle') continue
      if (!aisleGapShown(a, objects, gridSize, gapR.pair(a.row1Id, a.row2Id))) continue
      const az = textLz('aisle', gridSize, a.labelSizeIn)
      const L = aisleLabelLayout(a, objects, gridSize, { profile: warnProfile, lz: az, marks })
      if (L) ops.push(...fitted(aisleLabelOps(L, az)))
    }
    const aLz = textLz('aisle', gridSize)
    for (const L of crossAisleLabels(objects, gridSize, { profile: warnProfile, lz: aLz, marks })) ops.push(...fitted(aisleLabelOps(L, aLz)))
    // a face with a zone or a wall in front of it, failing (generate/faceAisles.js): as on screen
    if (warnProfile) for (const L of faceAisleLabels(objects, gridSize, { profile: warnProfile, marks })) if (gapShown(L, objects, gridSize, gapR.of(L.rackId), false)) ops.push(...fitted(aisleLabelOps(L, aLz)))
    // (dimensions B) the walls to the first and last rows, the flues — clear of everything above, as on screen (GapDims)
    { const solids = [...chipSolids(objects, gridSize), ...aisleLabelBoxes(objects, gridSize, opts.labelSize, { profile: warnProfile })]
      // (PP) a flue printed only below its minimum, or with the View card's Flue dimensions on
      let flueDims = false; try { flueDims = !!useViewPrefs.getState().flueDims } catch { /* outside the app */ }
      const out = outsideFloors(objects, gridSize)
      for (const L of gapDims(objects, gridSize, { flueMin: flueMinIn(opts.elevations) })) if (flueShown(L, { flueDims })) ops.push(...fitted(aisleLabelOps(slideToFree(L, aLz, solids, out), aLz, { solids, reject: out }))) }
  }
  // (dimensions E) your own dimensions, as on screen (canvas2/DimensionLabels.jsx UserDims)
  { const dLz = textLz('aisle', gridSize), dFs = AISLE_LABEL_FONT_PX / dLz
    // (PP) clear of every label printed above (their values' boxes), the doors and text — and of one another, as on screen
    const printed = ops.filter(o => o.op === 'rect' || o.op === 'text').map(o => ({ x: o.x, y: o.y, w: o.w, h: o.h }))
    let rowsP = []; try { rowsP = rowNumberPlaces(objects, gridSize, opts.elevations).map(q => ({ x: q.x, y: q.y, w: q.w, h: q.h })) } catch { /* none */ }
    printed.push(...rowsP)
    for (const { g } of layoutUserDims(objects.filter(isUserDim), objects, gridSize, dFs, [...printed, ...objectLabelBoxes(objects, dFs, isDoor)])) {
      if (!g) continue
      ops.push(...fitted(userDimOps(g, dLz)))
    } }
  if (opts.showMarks || opts.showAisles) {
    const racks = objects.filter(o => typeof o.type === 'string' && o.type.startsWith('rack_'))
    const columns = layoutColumns(objects, gridSize)
    const byId = new Map()
    for (const o of objects) if (!byId.has(o.id)) byId.set(o.id, o)
    const res = racks.length && columns.length
      ? checkColumnsFor(objects, { racks, columns, profile: opts.profile, gridSize, pickBothSides: opts.pickBothSides, floors: layoutFloors(objects), levelsAt: levelsResolver(opts.elevations) })
      : null
    if (res) {
      // a clearance label keeps clear of the aisle width labels drawn above (they have priority)
      const avoid = opts.showAisles ? aisleLabelBoxes(objects, gridSize, opts.labelSize, { profile: warnProfile }) : []
      const solids = clearanceSolids(objects, gridSize)   // a number never on a rack or a column (as on screen)
      /* a column in an aisle: its clear distance on both sides, to the rack — or the zone or wall — on each
         side (withFaceBlocks), whenever the aisle labels or the marks are printed, as on screen; the red
         pinched shade only with the marks */
      // (doors-edit fixes) laid out in one pass, so two columns' numbers never land on each other
      for (const o of clearanceOpsAll(withFaceBlocks(res.aisleBlocks, columns, objects, { gridSize, profile: opts.profile }).map(b => ({ ...b, travelFt: opts.profile?.travelFt ?? 8 })), b => columns[b.columnIndex], textLz('clearance', gridSize), gridSize, opts.showColumnLabels, avoid, { warnings: !!opts.showMarks, solids, reject: outsideFloors(objects, gridSize) })) ops.push(...o)
    }
    if (opts.showMarks) {
      if (res) {
        for (const c of [...res.rackConflicts, ...res.pickBlocks]) ops.push(...blockedFaceOps(c, byId.get(c.rackId), gridSize, lz))
        for (const h of res.uprightHits) ops.push(...uprightOps(h, byId.get(h.rackId), gridSize, lz))
      }
      // a face with less than the pick width in front of it (narrowAisles.js): the same X marks, as on screen
      for (const c of narrowAisleBlocks(objects, { profile: opts.profile, gridSize, already: blockedKeys(res), elevations: opts.elevations })) ops.push(...blockedFaceOps(c, byId.get(c.rackId), gridSize, lz))
      for (const o of racks) if ((o.type === 'rack_row' || o.type === 'rack_double_row') && Array.isArray(o.beams) && o.beams.length) ops.push(...oversizedOps(o, gridSize, lz))
      // (rack-fixes 1) two racks overlapping, one not a beam rack: the red X on each covered position, as on screen
      if (!isOff('rackOverlap', opts.elevations || undefined)) ops.push(...overlapOps(overlapMarks(objects, gridSize), opts.px ? 1.5 * opts.px : 1.5 / lz))   // (pdf-parity) the canvas's 1.5 screen px
      // (rack-round2 1) a short face of a rack that is not a beam rack: red on it, and its aisle chip, as on screen
      { const faces = laneFaceGaps(objects, { gridSize, profile: opts.profile || undefined, walkwayIn: walkwayInNow() }), solids = chipSolids(objects, gridSize)
        // (rack-round3 4) the lost positions' red X (no line on the face), the chip red
        ops.push(...overlapOps(faceLostMarks(objects, { gridSize, profile: opts.profile || undefined, faces }), opts.px ? 1.5 * opts.px : 1.5 / lz))
        if (!isOff('pbChain', opts.elevations || undefined)) ops.push(...overlapOps(chainShortMarks(objects, gridSize), opts.px ? 1.5 * opts.px : 1.5 / lz))   // (pb-round5 1) past the chain
        for (const g of faces) if (!marks.has(g.key)) ops.push(...aisleLabelOps({ ...g, level: g.warn ? 2 : 1 }, textLz('aisle', gridSize), { solids }))   // (pb-round 6) a warning amber
        // (bom-setups B1) the problem markers the width labels don't carry: a gate's, a stair's, a door's arrow and chip; one
        // chip on an overlap, a column on an upright frame, a rack in a zone (render/problemMarks.js) — as on screen
        // (bom-setups B1) a chip keeps off the row numbers too
        const pms = problemMarkers(objects, { gridSize, profile: opts.profile || undefined, uprightHits: res?.uprightHits || [], marks, T: opts.elevations || null })
        if (pms.length) { try { for (const p of rowNumberPlaces(objects, gridSize, opts.elevations || null)) solids.push({ x: p.x, y: p.y, w: p.w, h: p.h }) } catch { /* none */ } }
        for (const m of problemMarksOps(pms, { objects, gridSize, profile: opts.profile || undefined, marks, lz: textLz('aisle', gridSize), chipLz: textLz('clearance', gridSize), solids })) ops.push(...m.ops) }
    }
  }
  /* (rack-round3 6) each shelving unit's size label — "S1 · 4 units · 48×24 · 5 shelves" — under it, at the row numbers'
     real height (no shelf count is drawn inside the units any more) */
  { const sfs = 10 / textLz('row', gridSize)
    for (const o of objects) if (o.type === 'rack_shelving' && o.width > 0 && o.height > 0) {
      const f = shelfFoot(o), text = shelvingLabel(o, gridSize, shelvingTag(objects, o, gridSize, opts.elevations || null)), w = text.length * sfs * 0.62
      ops.push({ op: 'text', name: 'shelving-size', x: f.x + f.w / 2 - w / 2, y: f.y + f.h + sfs * 0.4, w, h: sfs * 1.25, text, fontSize: sfs, fill: PLAN_KEPT.color.steel, fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" })
    } }
  return `<g class="labels">${ops.map(labelOpToSVG).join('')}</g>`
}

/* ── One rack. rackDrawOps returns ops in the object's own unrotated local
   frame (same contract canvas2's RackShape relies on) — rotation is applied
   here as an SVG transform around the object's own centre, the same pivot
   canvas2/shapes.jsx's spin() uses, so a turned rack prints exactly as it
   sits on screen. */
function rackSVG(obj, gridSize, lz, elev = null, px = 1) {
  const ops = rackDrawOps(obj, { gridSize })
  if (!ops) return ''
  const rot = obj.rotation || 0
  const cx = obj.x + obj.width / 2, cy = obj.y + obj.height / 2
  const transform = rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''
  // each bay band in its elevation type's colour, as on the canvas, when the colours are shown (utils/elevationDraw.js)
  const fills = elev ? bandRects(obj, elev, gridSize).map(r => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${esc(r.color)}" fill-opacity="${ELEV_FILL_OPACITY}"/>`).join('') : ''
  return `<g${transform}>${ops.map(o => opToSVG(o, lz, px)).join('')}${fills}</g>`
}

/* ── Scale bar — the tick SPACING is drawn in the same world-unit coordinate
   space as the plan itself, so the distance it claims to represent is
   correct by construction (no separate mm/scale arithmetic to keep in sync
   with the plan). The bar's own INK — its height, stroke, and label text —
   is a UI/readability concern, not a represented distance, and is sized in
   world units DERIVED FROM `u` (world units per physical mm, at this sheet's
   final print scale) so it comes out a fixed, legible size on paper (a ~3mm
   label) regardless of whether the plan is 50ft or 2,000ft across. Sizing
   it in raw world-unit literals instead (the bug this replaced) meant "10
   world units" of text against a 240ft building — a few millimetres of
   REAL-WORLD height, invisible once that building is scaled down to fit a
   sheet. */
function scaleBarSVG(x, y, gridSize, u) {
  const ftPerTick = Math.max(10, Math.round((200 / gridSize) / 10) * 10) // a readable tick size at typical plan sizes
  const tickPx = ftPerTick * gridSize
  const ticks = 4
  const h = 3 * u        // ~3mm tall ticks
  const fs = 3.2 * u      // ~3.2mm text
  let bars = ''
  for (let i = 0; i < ticks; i++) {
    bars += `<rect x="${x + i * tickPx}" y="${y}" width="${tickPx}" height="${h}" ` +
      `fill="${i % 2 === 0 ? PLAN_KEPT.color.print111 : C.white}" stroke="${PLAN_KEPT.color.print111}" stroke-width="${0.3 * u}"/>`
  }
  let labels = ''
  for (let i = 0; i <= ticks; i++) {
    labels += `<text x="${x + i * tickPx}" y="${y + h + fs * 1.3}" font-size="${fs}" font-family="Arial, sans-serif" ` +
      `text-anchor="middle" fill="${PLAN_KEPT.color.print111}">${i * ftPerTick}'</text>`
  }
  return `<g>${bars}${labels}` +
    `<text x="${x}" y="${y - fs * 0.6}" font-size="${fs}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print111}">SCALE (FEET)</text></g>`
}

/* ── Title block — bottom-right corner, the standard CAD sheet position, a
   fixed physical size on the page (72mm × 30mm, derived from `u` the same
   way the scale bar is) — NOT a fraction of the plan's own extent, which
   would make the title block balloon on a huge building and shrink to
   nothing on a small one. Scale ratio is computed from the ACTUAL print
   transform (paper mm ÷ real-world mm of the drawn content) by the caller,
   not assumed — it is exactly what the sheet prints at, whatever the plan's
   real size turns out to be. */
/** The elevation legend beside the title block: swatch, type, bay count (the canvas legend's rows). */
function elevLegendSVG(x, y, u, rows, table) {
  const rowH = 4.2 * u, w = 60 * u, h = rowH * (rows.length + 1.4)
  let inner = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.white}" stroke="${PLAN_KEPT.color.print111}" stroke-width="${0.3 * u}"/>` +
    `<text x="${x + 2 * u}" y="${y + rowH * 0.85}" font-size="${3 * u}" font-weight="${PLAN_KEPT.weight.bold}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print111}">ELEVATIONS</text>`
  rows.forEach(({ type, bays }, i) => {
    const ry = y + rowH * (i + 1.25)
    inner += `<rect x="${x + 2 * u}" y="${ry + 0.6 * u}" width="${3 * u}" height="${3 * u}" fill="${esc(tint(type.color))}" fill-opacity="${ELEV_FILL_OPACITY}" stroke="${PLAN_KEPT.color.print333}" stroke-width="${0.15 * u}"/>` +
      `<text x="${x + 6.5 * u}" y="${ry + 3.1 * u}" font-size="${2.8 * u}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print111}">${esc(nameOf(table, type))}</text>` +
      `<text x="${x + w - 2 * u}" y="${ry + 3.1 * u}" font-size="${2.8 * u}" font-family="Arial, sans-serif" text-anchor="end" fill="${PLAN_KEPT.color.print111}">${bays} bay${bays === 1 ? '' : 's'}</text>`
  })
  return { svg: `<g>${inner}</g>`, w, h }
}

function titleBlockSVG(x, y, u, { title, scaleRatio, date }) {
  const w = 72 * u, h = 30 * u
  const rows = [
    ['PROJECT', title],
    ['SCALE', `1 : ${scaleRatio}`],
    ['DATE', date],
    ['SHEET', 'A1'],
  ]
  const rowH = h / (rows.length + 1)
  const padX = 2 * u
  let inner = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.white}" stroke="${PLAN_KEPT.color.print111}" stroke-width="${0.4 * u}"/>` +
    `<text x="${x + padX}" y="${y + rowH * 0.7}" font-size="${4.5 * u}" font-weight="${PLAN_KEPT.weight.bold}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print111}">TRACE</text>` +
    `<line x1="${x}" y1="${y + rowH}" x2="${x + w}" y2="${y + rowH}" stroke="${PLAN_KEPT.color.print111}" stroke-width="${0.25 * u}"/>`
  rows.forEach(([label, value], i) => {
    const ry = y + rowH * (i + 1.7)
    inner += `<text x="${x + padX}" y="${ry}" font-size="${2.6 * u}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print666}">${esc(label)}</text>` +
      `<text x="${x + w - padX}" y="${ry}" font-size="${3 * u}" font-family="Arial, sans-serif" text-anchor="end" fill="${PLAN_KEPT.color.print111}">${esc(value)}</text>`
  })
  return `<g>${inner}</g>`
}

/** Builds the full print page as one self-contained SVG string, in world
 *  coordinates, sized in real mm so the browser's own print pipeline scales
 *  it to a true A1 sheet — no rasterization, no separate PDF library: the
 *  SVG's width/height are physical mm, its viewBox is world px, and the
 *  browser does the (exact, vector) conversion between the two. */
/* `labels`: overrides for the label layer; by default the canvas's own
   current settings (labelPrefs, the column check's published view). */
export function buildLayoutSVG(objects, layers, gridSize, { title = 'Untitled Layout', labels = {}, elevColors = useElevView.getState().showColors, elevations = null } = {}) {
  const prefs = useLabelPrefs.getState(), view = getColumnCheckView()
  const labelOpts = { showColumnLabels: true, showAisles: true, ...view, ...labels }
  const layerMap = new Map((layers || []).map(l => [l.id, l]))
  /* the Aisles layer carries the aisle labels, the Checks layer every mark */
  labelOpts.showAisles = labelOpts.showAisles && layerShown(layerMap, 'aisles')
  labelOpts.showMarks = labelOpts.showMarks !== false && layerShown(layerMap, 'checks')
  const usable = (o) => isLayerUsable(layerMap, o)

  const bounds0 = computeBounds(objects.filter(usable), gridSize)
  // the sections' key (at the canvas's label size, as on the plan) is on the sheet too
  // (CLAUDE.md Rule 8 — the CAD text model) every label type at its real height at the print scale (utils/textSizes.js)
  const keyLz = labelScale(prefs.labelSize, gridSize), namesLz = textLz('names', gridSize), keys = sectionLegend(objects.filter(usable), gridSize, namesLz)
  const colLz = (o) => textLz('column', gridSize, o.labelSizeIn), bldLz = (o) => textLz('building', gridSize, o.labelSizeIn)
  void keyLz
  // (lane-fixes 8) the rack numbers, where the plan draws them (some sit outside a wall); the column chain and bubbles
  // step out past them, as on the plan (ColumnGridAnnot rowClear)
  // (worked out from the objects printed: a hidden layer prints exactly as the layout without its objects — LY-hidden)
  const rowPlaces = rowNumberPlaces(objects.filter(usable), gridSize, elevations, { layerMap })
  const colClear = (g) => { const fp = gridBuilding(objects, g); if (!fp || !rowPlaces.length) return null; const r = rowReach(fp, rowPlaces); return { top: r.top, left: r.left } }
  // and the column grids' bubbles and chains (outside the building, top and left — col-grid round)
  const annBoxes = objects.filter(usable).filter(o => o.type === 'column_grid' && o.showGrid !== false).map(o => columnAnnot(o, objects.filter(usable), gridSize, colLz(o), colClear(o))).filter(Boolean)
    .flatMap(a => a.bubbles.map(b => ({ x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 })))
  const dimBoxes = objects.filter(usable).filter(o => FP_TYPES.has(o.type)).flatMap(o => buildingDims(o, gridSize, bldLz(o))).map(d => d.box)
  // and the doors' chains outside the walls (doors-edit)
  const doorBoxes = doorDrawing(objects.filter(usable), gridSize, textLz('doorValue', gridSize), { badgeU: 1 / textLz('doorBadge', gridSize) }).labels.map(l => l.box)
  const extra = [...keys, ...annBoxes, ...dimBoxes, ...doorBoxes, ...rowPlaces.map(p => ({ x: p.x, y: p.y, w: p.w, h: p.h }))]
  const bounds = bounds0 && extra.length
    ? (() => { const x0 = Math.min(bounds0.x, ...extra.map(k => k.x)), y0 = Math.min(bounds0.y, ...extra.map(k => k.y)), x1 = Math.max(bounds0.x + bounds0.width, ...extra.map(k => k.x + k.w)), y1 = Math.max(bounds0.y + bounds0.height, ...extra.map(k => k.y + k.h)); return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } })()
    : bounds0 || { x: 0, y: 0, width: gridSize * 40, height: gridSize * 30 }

  const pad = Math.max(bounds.width, bounds.height) * 0.05
  const titleStripH = Math.max(bounds.height * 0.14, gridSize * 12)
  const vb = {
    x: bounds.x - pad,
    y: bounds.y - pad,
    width: bounds.width + pad * 2,
    height: bounds.height + pad * 2 + titleStripH,
  }

  const landscape = vb.width >= vb.height
  const paperW = landscape ? A1.w : A1.h
  const paperH = landscape ? A1.h : A1.w

  /* The SVG's own preserveAspectRatio (default xMidYMid MEET) always fits the
     whole viewBox inside the paper frame without cropping, uniformly scaling
     by whichever axis is more constrained — so that same min() is what
     "world units per paper mm" (u) and the printed scale ratio must use too,
     or the print furniture below would be sized for a scale the sheet isn't
     actually using. Using vb.width alone (the original bug) was silently
     correct only for a plan whose aspect ratio happened to be WIDER than A1's
     own 1.416:1 — anything taller made height the true constraint instead. */
  const mmPerUnitPaper = Math.min(paperW / vb.width, paperH / vb.height)
  /* The PDF's label size: an explicit one (`labels.labelSize`, a Label size
     key or inches), else the PDF Label size setting — 'auto' (default) sizes
     the reference text so the SMALLEST printed label is at least 2.5 mm tall
     on this sheet, 'screen' uses the drawing's Label size, or a size key. An
     aisle's own label size still wins for that aisle. */
  if (labelOpts.labelSize == null) {
    const pdf = prefs.pdfLabelSize || 'auto'
    labelOpts.labelSize = pdf === 'auto' ? autoPdfLabelInches(mmPerUnitPaper, gridSize) : pdf === 'screen' ? prefs.labelSize : pdf
  }
  const lz = labelScale(labelOpts.labelSize, gridSize)
  const u = 1 / mmPerUnitPaper // world units per PAPER mm — sizes the print furniture below
  // (lane-fixes 8, pdf-parity) what the canvas draws in SCREEN px prints at 0.25 mm a px (the drawn shapes' rule)
  const PX = 0.25 * u
  labelOpts.px = PX
  const scaleRatio = Math.round(mmPerWorldPx(gridSize) / mmPerUnitPaper)

  // Draw order matches the canvas: floor plans first (the ground), then racks,
  // then the labels and marks, then the columns on top of all of it (structure:
  // a column inside a rack is the conflict the check reports, and no rack, aisle
  // label, arrow or X mark may hide it).
  const floors = [], zones = [], columns = [], racks = [], sections = [], drawn = [], others = []
  for (const o of objects) {
    if (!o || !usable(o)) continue
    if (isDrawn(o) || (o.type === 'text' && o.text)) { drawn.push(o); continue }   // (D1) on top, as drawn
    if (FP_TYPES.has(o.type)) floors.push(o)
    else if (isZone(o)) zones.push(o)
    else if (o.type === 'section_area') sections.push(o)
    else if (o.type === 'column_grid') columns.push(o)
    else if (PORTED_RACK_TYPES.has(o.type)) racks.push(o)
    // (basics-fixes) everything else the canvas draws as its box and name (shapes.jsx FallbackShape): the Ops and Safety
    // items, a column / pillar, a partition wall, a window — printed the same (a door has its own drawing: doorsSVG)
    else if (!isDoor(o) && o.type !== 'aisle' && o.type !== 'racking_area' && o.type !== 'text') others.push(o)
  }

  const stripY = bounds.y + bounds.height + pad
  const titleW = 72 * u, titleH = 30 * u   // fixed 72mm×30mm on paper, whatever the plan's own scale
  const titleX = vb.x + vb.width - titleW - 4 * u
  const titleY = stripY + (titleStripH - titleH) / 2

  const date = new Date().toISOString().slice(0, 10)

  /* elevation types: bay fills and the legend follow the Show colours toggle */
  labelOpts.elevations = elevations
  // tinted (and a colour legend) only with 2+ elevations — as on the canvas
  const elevTable = elevColors && tintOn(elevations) ? elevations : null
  let legend = ''
  if (elevTable) {
    const L = bayLedger(objects, gridSize, elevations)
    const rows = legendCounts(objects, elevations, (r) => L.racks.get(r.id)?.counted || null)
    if (rows.length) { const lg = elevLegendSVG(0, 0, u, rows, elevations); legend = `<g transform="translate(${titleX - lg.w - 4 * u} ${titleY + titleH - lg.h})">${lg.svg}</g>` }
  }

  const body = [
    `<rect x="${vb.x}" y="${vb.y}" width="${vb.width}" height="${vb.height}" fill="${C.white}"/>`,
    ...floors.map(o => floorPlanSVG(o, gridSize, PX)),
    ...floors.map(o => buildingDimsSVG(o, gridSize, bldLz(o), objects.filter(usable))),
    // the sections under everything else, as on the plan
    ...sections.map(o => sectionSVG(o, u, objects.filter(isDoor), gridSize)),
    ...zones.map(o => zoneSVG(o, gridSize, PX)),
    doorsSVG(objects.filter(usable), gridSize, null),
    ...others.filter(o => !onTop(o)).map(o => otherSVG(o, PX)),
    ...racks.map(o => rackSVG(o, gridSize, lz, elevTable, PX)),
    // (stacking) equipment, safety and ops items on top of the racks, as on the plan (utils/stacking.js)
    ...others.filter(onTop).map(o => otherSVG(o, PX)),
    /* labels and marks are worked out from the whole layout, as on the canvas
       (a hidden Columns layer still has columns); only their drawing is gated */
    labelsSVG(objects.filter(Boolean), gridSize, labelOpts),
    rowNumbersSVG(rowPlaces, objects.filter(usable), gridSize, elevations),
    // the columns above the labels and marks, as on the canvas: a column is never hidden under an aisle label
    ...columns.map(o => columnGridSVG(o, gridSize, objects.filter(usable))),
    ...columns.filter(o => o.showGrid !== false).map(o => columnAnnotSVG(o, gridSize, objects.filter(usable), colLz(o), colClear(o))),
    // (D1) the drawn shapes and texts, above the plan as on the canvas
    ...drawn.map(o => (o.type === 'text' ? textSVG(o) : drawnSVG(o, u, gridSize))),
    sectionKeySVG(objects.filter(usable), gridSize, namesLz),
    scaleBarSVG(vb.x + 10 * u, titleY + titleH * 0.45, gridSize, u),
    titleBlockSVG(titleX, titleY, u, { title, scaleRatio, date }),
    legend,
    `<rect x="${vb.x + u}" y="${vb.y + u}" width="${vb.width - 2 * u}" height="${vb.height - 2 * u}" fill="none" stroke="${PLAN_KEPT.color.print111}" stroke-width="${0.4 * u}"/>`,
  ].join('\n')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${paperW}mm" height="${paperH}mm" ` +
    `viewBox="${vb.x} ${vb.y} ${vb.width} ${vb.height}">${body}</svg>`

  // (lane-fixes 8) `px`: world units per screen px on this sheet (0.25 mm on paper) — the canvas's screen widths printed
  return { svg, paperW, paperH, px: PX }
}

/** The elevation sheets: one elevation per type × beam length in use — "Type A · 8' bay", its colour swatch and
 *  bay count, the front and the side view, drawn at an architectural scale — "RACK ELEVATIONS" and "SCALE: 1/4\"=1'"
 *  under each, as on the sample — several to an A1 landscape sheet where they fit. [] when no type is in use.
 *  The drawing is the card's sheet (job 2c: one drawing — elevationLayout, read from the same ceiling and
 *  pallet as the card): its front view, and beside it its side view (the card's Depth), each the card's composition —
 *  the 276 × 420 sheet, 9px labels — scaled onto the paper; the two at one scale on one floor. The paper palette: white,
 *  square (the sheet's radius 8 and grid are the screen's), no chrome. */
export function buildElevationSheets(objects, { title = 'Untitled Layout', elevations = null } = {}) {
  const T = elevations
  if (!T) return []
  const L = bayLedger(objects, 40, T)
  const used = legendCounts(objects, T, (r) => L.racks.get(r.id)?.counted || null)
  const lengths = lengthsByType(objects, T, typeIdAt)
  const cells = used.flatMap(({ type }) => (lengths.get(type.id) || []).map(e => ({ type, e })))
  if (!cells.length) return []
  const paperW = A1.w, paperH = A1.h, margin = 16, head = 16, cols = 3, rowsN = 2   // a fixed grid: each elevation the same size, however many there are
  const per = cols * rowsN, cellW = (paperW - 2 * margin) / cols, cellH = (paperH - 2 * margin - head) / rowsN
  const pages = []
  for (let p = 0; p * per < cells.length; p++) {
    const parts = cells.slice(p * per, (p + 1) * per).map(({ type, e }, i) => {
      const c = i % cols, r = Math.floor(i / cols), x = margin + c * cellW, y = margin + head + r * cellH
      const fs = Math.max(2.6, cellH / 48)   // the cell's own title and scale lines (mm), as on the sample
      const box = { w: cellW - 8, h: cellH - fs * 7.5 }
      const { d, k, sc } = elevationCell(objects, T, type, e, box)
      const bottom = d.bottom * k
      const label = `${nameOf(T, type)} · ${ftInDash(e.beamIn)} bay`
      return `<g transform="translate(${x + 4} ${y})">` +
        `<rect x="0" y="0" width="${fs * 1.1}" height="${fs * 1.1}" fill="${esc(tint(type.color))}" fill-opacity="${ELEV_FILL_OPACITY}" stroke="${PLAN_KEPT.color.print333}" stroke-width="${PLAN_KEPT.lw.w0_2}"/>` +
        `<text x="${fs * 1.5}" y="${fs}" font-size="${fs * 1.15}" font-weight="${PLAN_KEPT.weight.bold}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print111}">${esc(label)}</text>` +
        `<text x="${box.w}" y="${fs}" font-size="${fs * 0.9}" font-family="Arial, sans-serif" text-anchor="end" fill="${PLAN_KEPT.color.print444}">${e.bays} bay${e.bays === 1 ? '' : 's'}</text>` +
        `<g transform="translate(0 ${fs * 2}) scale(${k})" data-elev-drawing>${d.items.map(itemSVG).join('')}</g>` +
        `<text x="${box.w / 2}" y="${bottom + fs * 3.4}" font-size="${fs * 1.7}" font-family="Arial, sans-serif" text-anchor="middle" letter-spacing="0.6" fill="${PLAN_KEPT.color.print222}">RACK ELEVATIONS</text>` +
        `<text x="${box.w / 2}" y="${bottom + fs * 4.9}" font-size="${fs * 1.05}" font-family="Arial, sans-serif" text-anchor="middle" letter-spacing="0.3" fill="${PLAN_KEPT.color.print222}">SCALE: ${esc(sc.label)}</text></g>`
    })
    const header = `<text x="${paperW - margin}" y="${margin + 9}" font-size="${PLAN_KEPT.fs.f4_5}" font-family="Arial, sans-serif" text-anchor="end" fill="${PLAN_KEPT.color.print444}">${esc(title)} · sheet ${p + 2}</text>`
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${paperW}mm" height="${paperH}mm" viewBox="0 0 ${paperW} ${paperH}"><rect width="${paperW}" height="${paperH}" fill="${C.white}"/>${header}${parts.join('')}<rect x="2" y="2" width="${paperW - 4}" height="${paperH - 4}" fill="none" stroke="${PLAN_KEPT.color.print111}" stroke-width="${PLAN_KEPT.lw.w0_4}"/></svg>`
    pages.push({ svg, paperW, paperH })
  }
  return pages
}

/** One PDF cell's drawing (`box` in mm): the card's front view and its side view — elevationLayout, at the
 *  card's composition (CARD_SHEET, CARD_FONT_PX) scaled `k` mm per px — side by side, at the largest architectural scale
 *  both fit, the side view moved onto the front view's floor → { d: { items (px), bottom (px) }, k, sc }. */
export function elevationCell(objects, T, type, e, box) {
  const pal = palletFor(T, type)
  const opts = { palletWIn: pal?.faceIn || e.palletWIn, palletDIn: pal?.depthIn ?? null, depthIn: e.depthIn, pair: e.pair, flueIn: e.flueIn, building: ceilingFor(T, type, objects, e.parentId), fontPx: CARD_FONT_PX, sprinklerClearanceIn: sprinklerClearance(T) }
  // the card's sheet as tall as the cell; the front view two thirds of its width (at least the card's: at the smaller
  // architectural scale its labels keep their room — the max load label whole, as on the card), the side view the rest
  const k = Math.min(box.h / CARD_SHEET.h, box.w / (CARD_SHEET.w * 1.6)), W = box.w / k
  const fW = Math.max(CARD_SHEET.w, W * 2 / 3)
  const fBox = { w: fW, h: CARD_SHEET.h }, sBox = { w: W - fW, h: CARD_SHEET.h }
  const fit = Math.min(elevationLayout(type, e.beamIn, fBox, { ...opts, view: 'front' }).scale, elevationLayout(type, e.beamIn, sBox, { ...opts, view: 'side' }).scale)
  const sc = archScale(fit * k)                                   // mm per real inch, an architectural one
  const front = elevationLayout(type, e.beamIn, fBox, { ...opts, view: 'front', scale: sc.mmPerIn / k })
  const side = elevationLayout(type, e.beamIn, sBox, { ...opts, view: 'side', scale: sc.mmPerIn / k })
  const dy = front.floor - side.floorS
  const items = [...front.items, ...side.items.map(i => shiftItem(i, fW, dy))]
  return { d: { items, bottom: Math.max(front.bottom, side.bottom + dy) }, k, sc }
}
/** A drawing primitive moved by (dx, dy) px. */
function shiftItem(i, dx, dy) {
  if (i.t === 'line') return { ...i, x1: i.x1 + dx, y1: i.y1 + dy, x2: i.x2 + dx, y2: i.y2 + dy }
  if (i.t === 'polygon' || i.t === 'poly') return { ...i, points: i.points.map(([x, y]) => [x + dx, y + dy]) }
  if (i.t === 'circle') return { ...i, cx: i.cx + dx, cy: i.cy + dy }
  if (i.t === 'path') return { ...i, d: i.d.replace(/([ML])(-?[\d.]+) (-?[\d.]+)/g, (_, c, x, y) => `${c}${+x + dx} ${+y + dy}`) }
  return { ...i, x: i.x + dx, y: i.y + dy }
}

/** Top-level entry — reads the store itself (headless: no mounted-canvas
 *  dependency of any kind) and opens the same print-ready window the old
 *  export used, so "Print / Save as PDF" still lands the user in their
 *  browser's native, genuinely-vector PDF output. */
export function exportLayoutToPDF(filename, storeState) {
  const { objects, layers, gridSize } = storeState
  const name = filename || 'warehouse-layout'
  const title = name.replace(/\.(wcad|pdf)$/i, '')

  const { svg, paperW, paperH } = buildLayoutSVG(objects, layers, gridSize, { title, labels: { showAisles: storeState.showAisles ?? true }, elevations: storeState.elevations })
  // a second sheet: every elevation type in use, drawn (utils/elevationDraw.js)
  const sheets = buildElevationSheets(objects, { title, elevations: storeState.elevations })
  // (pb-round 5) each push-back's front and side views on a sheet of its own — the Elevations switch on (off by default)
  const pbSheets = pbPrintOn() ? buildPbElevationSheets(objects, { title, elevations: storeState.elevations, gridSize, paperW, paperH, first: 2 + sheets.length }) : []
  // then the bill of materials (utils/bom.js; export/bomSheet.js), on the plan's paper size
  const bomPages = buildBomSheets(computeBom(objects, storeState.elevations, { gridSize }), { title, paperW, paperH })
  // then the layout check: errors, warnings, and the items marked as OK, listed as accepted (export/checkSheet.js)
  const checkPages = buildCheckSheets(checkForExport(storeState), { title, paperW, paperH, notes: designNotes(storeState.objects || []) })

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 100%; height: 100%; background: ${PLAN_KEPT.color.print888}; }
  .page { display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; }
  svg { background: ${C.white}; box-shadow: 0 4px 24px ${planTint(PLAN_KEPT.color.black, 0.3)}; max-width: 100%; height: auto; }
  @page { size: ${paperW}mm ${paperH}mm; margin: 0; }
  @media print {
    html, body { background: ${C.white}; }
    .page { padding: 0; min-height: 0; }
    svg { box-shadow: none; max-width: none; width: ${paperW}mm; height: ${paperH}mm; }
    .no-print { display: none !important; }
  }
  .toolbar { position: fixed; top: 12px; right: 12px; z-index: 999; display: flex; gap: 8px; }
  .btn { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 2px; cursor: pointer;
         font-size: ${PLAN_KEPT.fs.f14}px; font-weight: ${PLAN_KEPT.weight.medium}; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
  .btn svg { flex-shrink: 0; background: none; box-shadow: none; }
  .btn-primary { background: ${PLAN_KEPT.color.pineDark}; color: ${C.white}; border: 1px solid ${PLAN_KEPT.color.pineDark}; }
  .btn-primary:hover { background: ${PLAN_KEPT.color.pineMid}; border-color: ${PLAN_KEPT.color.pineMid}; }
  .btn-secondary { background: ${C.white}; color: ${PLAN_KEPT.color.inkDeep}; border: 1px solid ${PLAN_KEPT.color.lineLight}; }
  .btn-secondary:hover { border-color: ${PLAN_KEPT.color.hatch}; }
  .btn:focus-visible { outline: 3px solid ${planTint(PLAN_KEPT.color.pineDark, 0.28)}; outline-offset: 2px; }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <button class="btn btn-secondary" onclick="window.close()">${ICON_X}Close</button>
    <button class="btn btn-primary" onclick="window.print()">${ICON_PRINTER}Print / Save as PDF</button>
  </div>
  <div class="page">${svg}</div>
  ${sheets.map(p => `<div class="page" style="page-break-before: always">${p.svg}</div>`).join('')}
  ${pbSheets.map(p => `<div class="page" style="page-break-before: always">${p.svg}</div>`).join('')}
  ${bomPages.map(p => `<div class="page" style="page-break-before: always">${p.svg}</div>`).join('')}
  ${checkPages.map(p => `<div class="page" style="page-break-before: always">${p.svg}</div>`).join('')}
  <script>window.focus()</script>
</body>
</html>`

  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const win = window.open(url, '_blank', 'width=1200,height=900')
  if (!win) window.location.href = url
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
