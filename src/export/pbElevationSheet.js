// pbElevationSheet.js — (pb-round 5) the push-back elevations in the PDF: one sheet per push-back (racks built the same
// way, with the same setup, share one — "P1, P3 · Push-back · Standard"), when the Elevations switch is on (the elevation
// panel's "Print in PDF", off by default — studio/PushbackElevation.jsx). The drawing is the panel's
// (racks/pushbackElevation.js), scaled onto the paper at the largest architectural scale it fits, the scale noted under it
// — the beam racks' elevation sheet's title block (export/pdfExport.js buildElevationSheets): the drawing's label at the top
// left, "PUSH-BACK ELEVATION" and "SCALE: …" under it, "<title> · sheet N" at the top right, the border.
import { create } from 'zustand'
import { pbElevationLayout, pbInstall, pbInstallNote, pbInch } from '../racks/pushbackElevation'
import { ftInDash } from '../utils/elevationDrawing'
import { laneSpec } from '../racks/laneEngine'
import { itemSVG, archScale, CARD_FONT_PX, sheetScale } from '../utils/elevationDrawing'
import { ceilingFor } from '../utils/project'
import { sprinklerClearance } from '../utils/elevations'
import { getRackCapacity } from '../utils/capacity'
import { levelsResolver } from '../utils/elevations'
import { checkNames } from '../utils/checkWords'
import { setupFor } from '../racks/setupStore'
import { C, PLAN_KEPT } from '../theme/style'   // (style-pass) theme/style.js tokens

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/* ── the Elevations switch: print the push-back elevations in the PDF (off by default; per browser) ── */
const LS = 'trace.pbElevPrint.v1'
const readOn = () => { try { return JSON.parse(localStorage.getItem(LS) || 'false') === true } catch { return false } }
export const usePbPrint = create(() => ({ on: readOn() }))
export function setPbPrint(on) {
  usePbPrint.setState({ on: !!on })
  try { localStorage.setItem(LS, JSON.stringify(!!on)) } catch { /* private window */ }
}
export const pbPrintOn = () => usePbPrint.getState().on

/** A push-back's levels as counted (its own, else its elevation type's). */
export const pbLevels = (o, T) => getRackCapacity(o, undefined, levelsResolver(T))?.levels ?? laneSpec(o).levels
/** Its title: "P1 · Push-back · Standard" (`tags`: several racks drawn the same). */
export const pbTitle = (tags, setup) => `${[].concat(tags).filter(Boolean).join(', ') || 'Push-back'} · Push-back · ${setup?.name || 'Standard'}`

/** (pb-round2) THE push-back drawing, wherever it is shown (the Elevations tab, the card's panel, the PDF): its building
 *  (the project's ceiling, as the beam racks' elevation reads it) and sprinkler clearance, its levels as counted, the beam
 *  elevation's label size for `box` (CARD_FONT_PX on the card's sheet, scaled up with it). */
export function pbDrawing(o, { objects = [], T = null, gridSize = 40, box, view = 'both', scale = null, fontPx = null, ceilFontPx = null } = {}) {
  return pbElevationLayout(o, { gridSize, levels: pbLevels(o, T), box, view, scale, ceilFontPx, fontPx: fontPx ?? CARD_FONT_PX * Math.max(1, sheetScale(box)),
    building: ceilingFor(T, null, objects, o.parentId), sprinklerClearanceIn: sprinklerClearance(T) })
}

/** The push-backs grouped by drawing: [{ racks, tags, setup, key }] — the same build and the same setup share one. */
export function pbGroups(objects, { gridSize = 40, elevations = null } = {}) {
  const N = checkNames(objects, elevations, gridSize), out = new Map()
  for (const o of objects.filter(x => x?.type === 'rack_pushback' && x.width > 0 && x.height > 0)) {
    const s = laneSpec(o, gridSize), setup = setupFor(o)
    const key = JSON.stringify([s.lanes, s.deep, pbLevels(o, elevations), s.palletWIn, s.palletDIn, s.palletHIn, s.clearIn, s.postIn, s.firstIn, s.gapsIn, s.heightIn, s.spacerIn, s.spacersPerJoint, s.chain, s.beamsOff, s.stationIn, s.beamHIn, s.holePitchIn, s.risePerFtIn, s.installIn, setup?.id || ''])   // (pb-round3) + the heights, the install
    if (!out.has(key)) out.set(key, { key, racks: [], tags: [], setup })
    const g = out.get(key); g.racks.push(o); g.tags.push(N.rack(o.id))
  }
  return [...out.values()]
}

const pr = (v) => String(ftInDash(v)).replace(/'/g, '′').replace(/"/g, '″')
/** (pb-round3 3) THE INSTALL HEIGHTS TABLE as SVG (mm): "INSTALL HEIGHTS · top of beam from the floor", one row per level
 *  from the top down — Level | A | B | C … — a typed cell bold, the note under it → { svg, h, blocks }. (pb-round7 1) wider than
 *  the sheet (`full` mm): the lines that don't fit go on in a block under the first, the Level column repeated. */
export function installTableSVG(ins, { x = 0, y = 0, w = 200, full = w, fs = 3.6 } = {}) {
  const rh = fs * 1.9, cw = Math.max(fs * 5, Math.min(w / (ins.cols.length + 1), fs * 9))
  const per = Math.max(1, Math.floor(full / cw + 1e-6) - 1), blocks = Math.max(1, Math.ceil(ins.cols.length / per))   // the lines a block holds
  const out = [`<text x="${x}" y="${y + fs}" font-size="${fs * 1.1}" font-weight="${PLAN_KEPT.weight.bold}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print111}">INSTALL HEIGHTS · top of beam from floor</text>`]
  let yy = y + fs * 2.6
  for (let b = 0; b < blocks; b++) {
  const from = b * per, cols = ['Level', ...ins.cols.slice(from, from + per).map(c => c.label)]
  if (b) yy += rh * 1.4
  out.push(`<g data-install-block="${b + 1}">` + cols.map((c, i) => `<text x="${x + i * cw + (i ? cw - 2 : 0)}" y="${yy}" font-size="${fs * 0.9}" font-family="Arial, sans-serif" text-anchor="${i ? 'end' : 'start'}" fill="${PLAN_KEPT.color.print555}">${esc(c)}</text>`).join(''))
  out.push(`<line x1="${x}" y1="${yy + fs * 0.5}" x2="${x + cols.length * cw}" y2="${yy + fs * 0.5}" stroke="${PLAN_KEPT.color.print999}" stroke-width="${PLAN_KEPT.lw.w0_2}"/>`)
  for (const r of [...ins.rows].reverse()) {
    yy += rh
    out.push(`<text x="${x}" y="${yy}" font-size="${fs}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print111}">${r.k + 1}</text>`)
    r.cells.slice(from, from + per).forEach((c, i) => out.push(`<text x="${x + (i + 2) * cw - 2}" y="${yy}" font-size="${fs}" font-family="Arial, sans-serif" text-anchor="end" fill="${PLAN_KEPT.color.print111}"${c.typed ? ' font-weight="700" data-typed="1"' : ''}>${esc(pbInch(c.value))}</text>`))
  }
  out.push('</g>')
  }
  yy += rh * 0.9
  out.push(`<text x="${x}" y="${yy}" font-size="${fs * 0.85}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print555}">A = front post. Each column is one upright line; the installer hangs that level&apos;s beam in that hole.</text>`)
  yy += rh * 0.8
  out.push(`<text x="${x}" y="${yy}" font-size="${fs * 0.85}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print555}">${esc(pbInstallNote(ins))}</text>`)
  return { svg: `<g data-pb-install-table>${out.join('')}</g>`, h: yy - y + fs, blocks }
}

/** The sheets: [{ svg, paperW, paperH }] — one per group, on the plan's paper; `first`: the first sheet's number. (pb-round3)
 *  "Installer sheet · P1": both views and the install heights table under them. */
export function buildPbElevationSheets(objects, { title = 'Untitled Layout', elevations = null, gridSize = 40, paperW = 420, paperH = 297, first = 2 } = {}) {
  const groups = pbGroups(objects, { gridSize, elevations })
  const margin = 16, head = 16
  return groups.map((g, p) => {
    const o = g.racks[0], fs = 4.2
    const ins = pbInstall(laneSpec(o, gridSize), pbLevels(o, elevations)), fullW = paperW - 2 * margin - 8
    const blocks = installTableSVG(ins, { w: fullW * 0.6, full: fullW, fs: fs * 0.85 }).blocks
    const tableH = fs * (7 + 1.9 * ins.rows.length + (blocks - 1) * 0.85 * 1.9 * (ins.rows.length + 1.4))   // (pb-round7 1) a wrapped table's blocks
    const boxMm = { w: fullW, h: paperH - 2 * margin - head - fs * 9 - tableH }
    // the panel's composition (px), scaled onto the paper: k mm per px, at an architectural scale
    const base = { w: 1000, h: (1000 * boxMm.h) / boxMm.w }
    const fit = pbDrawing(o, { objects, T: elevations, gridSize, box: base })
    const k0 = boxMm.w / base.w
    const sc = archScale(fit.s * k0)                                 // mm per real inch
    const d = pbDrawing(o, { objects, T: elevations, gridSize, box: base, scale: sc.mmPerIn / k0 })
    const x = margin + 4, y = margin + head
    const label = `Installer sheet · ${g.tags.join(', ')}`, sub = pbTitle(g.tags, g.setup).replace(/^.*? · Push-back/, 'Push-back')
    const table = installTableSVG(ins, { x: 0, y: fs * 2 + base.h * k0 + fs * 6, w: boxMm.w * 0.6, full: boxMm.w, fs: fs * 0.85 })
    const svgParts =
      `<g transform="translate(${x} ${y})" data-pb-elevation-sheet="${esc(g.tags.join(','))}">` +
      `<text x="0" y="${fs}" font-size="${fs * 1.15}" font-weight="${PLAN_KEPT.weight.bold}" font-family="Arial, sans-serif" fill="${PLAN_KEPT.color.print111}">${esc(label)}</text>` +
      `<text x="${boxMm.w}" y="${fs}" font-size="${fs * 0.9}" font-family="Arial, sans-serif" text-anchor="end" fill="${PLAN_KEPT.color.print444}">${esc(sub)} · ${g.racks.length} rack${g.racks.length === 1 ? '' : 's'}</text>` +
      `<g transform="translate(0 ${fs * 2}) scale(${k0})" data-pb-elev-drawing>${d.items.map(itemSVG).join('')}</g>` +
      `<text x="${boxMm.w / 2}" y="${fs * 2 + base.h * k0 + fs * 3}" font-size="${fs * 1.7}" font-family="Arial, sans-serif" text-anchor="middle" letter-spacing="0.6" fill="${PLAN_KEPT.color.print222}">PUSH-BACK ELEVATION</text>` +
      `<text x="${boxMm.w / 2}" y="${fs * 2 + base.h * k0 + fs * 4.6}" font-size="${fs * 1.05}" font-family="Arial, sans-serif" text-anchor="middle" letter-spacing="0.3" fill="${PLAN_KEPT.color.print222}" data-pb-scale>SCALE: ${esc(sc.label)}</text>${table.svg}</g>`
    const header = `<text x="${paperW - margin}" y="${margin + 9}" font-size="${PLAN_KEPT.fs.f4_5}" font-family="Arial, sans-serif" text-anchor="end" fill="${PLAN_KEPT.color.print444}">${esc(title)} · sheet ${first + p}</text>`
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${paperW}mm" height="${paperH}mm" viewBox="0 0 ${paperW} ${paperH}"><rect width="${paperW}" height="${paperH}" fill="${C.white}"/>${header}${svgParts}<rect x="2" y="2" width="${paperW - 4}" height="${paperH - 4}" fill="none" stroke="${PLAN_KEPT.color.print111}" stroke-width="${PLAN_KEPT.lw.w0_4}"/></svg>`
    return { svg, paperW, paperH, scale: sc.label, tags: g.tags }
  })
}
