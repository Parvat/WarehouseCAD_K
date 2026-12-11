// bomSheet.js — the bill of materials as PDF pages (export/pdfExport.js adds them after the plan and the elevation
// sheets): the lines grouped by part (part, size, qty — beams one by one, their pairs beside), per drawn section (its
// rows R…) then Unassigned and the grand Total (with no section drawn, the Total alone), the flags first. Paper palette
// (STUDIO.md §2: white sheet, ink #1F2321, words #767C74, warnings amber #9A5F0A), the same paper size as the plan; as
// many pages as the lines need.

import { bomGroups, qtyText, rowsText } from '../utils/bom'
import { buildingsLine } from '../utils/buildings'
import { money, QUOTE_WORDS } from '../racks/setups'   // (bom-setups)
import { C, PLAN_KEPT } from '../theme/style'   // (style-pass) theme/style.js tokens

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const INK = C.panel, WORDS = PLAN_KEPT.color.steel, RULE = PLAN_KEPT.color.sheetRule, WARN = PLAN_KEPT.color.sheetAmber
const FONT = "'Plus Jakarta Sans', system-ui, sans-serif", MONO = "'JetBrains Mono', monospace"

/** The BOM (utils/bom.js computeBom) as pages: [{ svg }] — none when it has no lines. Sizes in mm. */
export function buildBomSheets(bom, { title = '', paperW = 841, paperH = 594 } = {}) {
  const types = bom?.types || []   // (bom-setups) the setup sections, after the beam racks'
  if (!bom?.lines?.length && !types.length) return []
  const M = 24, ROW = 9, HEAD = 34, colPart = M, colSize = M + 150, colQty = paperW - M
  // the sheet's rows: each group's head (a section, Unassigned, the Total — none for a lone Total), then its lines
  const items = []
  for (const g of bomGroups(bom)) {
    if (bom.hasSections) items.push({ head: g })
    let last = null
    for (const l of g.lines) { items.push({ l, first: l.part !== last, total: g.total }); last = l.part }
  }
  // (bom-setups) one section per setup in use: its head (Type · Setup, its racks, its quote), its lines; priced: each line's
  // price and total, the section's total; the layout's total last
  if (!bom.lines.length) items.length = 0
  for (const t of types) {
    items.push({ head: { id: t.id, name: t.name, rows: [], tags: t.rows.map(r => r.tag).join(', ') + (t.quote && t.quote !== 'itemized' ? ' · ' + QUOTE_WORDS[t.quote] : '') }, priced: t.priced })
    let last = null
    for (const l of t.lines) { items.push({ l, first: l.part !== last, setup: true, priced: t.priced }); last = l.part }
    if (t.priced) items.push({ sum: 'Section total', v: t.total })
  }
  if (bom.setupTotal != null) items.push({ sum: 'Layout total', v: bom.setupTotal, grand: true })
  const rowsPerPage = Math.max(5, Math.floor((paperH - M * 2 - HEAD - (bom.flags.length + (bom.buildingPositions?.length ? 1 : 0)) * 8) / ROW) - 2)
  const where = buildingsLine(bom.buildingPositions || [])   // (dealer-fixes-a 4) each building's pallet positions
  const pages = []
  for (let at = 0, n = 0; at < items.length; at += rowsPerPage, n++) {
    const part = items.slice(at, at + rowsPerPage)
    let y = M
    const out = []
    out.push(`<text x="${M}" y="${y + 10}" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f14}" font-weight="${PLAN_KEPT.weight.semibold}" fill="${INK}">Bill of materials</text>`)
    out.push(`<text x="${paperW - M}" y="${y + 10}" text-anchor="end" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f8}" fill="${WORDS}">${esc(title)} · ${types.length ? 'all racking' + (bom.setupTotal != null ? ' · with prices' : ' · quantities only') : 'selective and back-to-back racking · quantities only'}${pages.length || at + rowsPerPage < items.length ? ` · page ${n + 1}` : ''}</text>`)
    y += 20
    if (n === 0) for (const f of bom.flags) { out.push(`<text x="${M}" y="${y + 6}" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f7_5}" fill="${WARN}">⚠ ${esc(f.text)}</text>`); y += 8 }
    if (n === 0 && where) { out.push(`<text x="${M}" y="${y + 6}" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f8}" font-weight="${PLAN_KEPT.weight.semibold}" fill="${INK}" data-bom-buildings>Pallet positions: ${esc(where)}</text>`); y += 8 }
    y += 4
    out.push(`<text x="${colPart}" y="${y + 6}" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f7}" font-weight="${PLAN_KEPT.weight.semibold}" fill="${WORDS}">PART</text>`)
    out.push(`<text x="${colSize}" y="${y + 6}" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f7}" font-weight="${PLAN_KEPT.weight.semibold}" fill="${WORDS}">SIZE</text>`)
    out.push(`<text x="${colQty}" y="${y + 6}" text-anchor="end" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f7}" font-weight="${PLAN_KEPT.weight.semibold}" fill="${WORDS}">QTY</text>`)
    y += 9
    out.push(`<line x1="${M}" y1="${y}" x2="${paperW - M}" y2="${y}" stroke="${INK}" stroke-width="${PLAN_KEPT.lw.w0_5}"/>`)
    for (const it of part) {
      y += ROW
      if (it.sum) {
        out.push(`<text x="${colPart}" y="${y}" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f8}" font-weight="${PLAN_KEPT.weight.bold}" fill="${INK}" data-bom-sum="${esc(it.sum)}">${esc(it.sum)}</text>`)
        out.push(`<text x="${colQty}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="${PLAN_KEPT.fs.f8}" font-weight="${PLAN_KEPT.weight.bold}" fill="${INK}">${esc(money(it.v))}</text>`)
        continue
      }
      if (it.head && it.head.tags != null) {
        out.push(`<line x1="${M}" y1="${y - ROW + 2}" x2="${paperW - M}" y2="${y - ROW + 2}" stroke="${RULE}" stroke-width="${PLAN_KEPT.lw.w0_4}"/>`)
        out.push(`<text x="${colPart}" y="${y}" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f8_5}" font-weight="${PLAN_KEPT.weight.bold}" fill="${INK}" data-bom-group="${esc(it.head.id)}">${esc(it.head.name)}<tspan font-weight="${PLAN_KEPT.weight.regular}" fill="${WORDS}" font-size="${PLAN_KEPT.fs.f7_5}">${it.head.tags ? '  ' + esc(it.head.tags) : ''}</tspan></text>`)
        if (it.priced) for (const [x, w] of [[colQty - 110, 'QTY'], [colQty - 55, 'PRICE'], [colQty, 'TOTAL']]) out.push(`<text x="${x}" y="${y}" text-anchor="end" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f7}" font-weight="${PLAN_KEPT.weight.semibold}" fill="${WORDS}">${w}</text>`)
        continue
      }
      if (it.head) {
        out.push(`<line x1="${M}" y1="${y - ROW + 2}" x2="${paperW - M}" y2="${y - ROW + 2}" stroke="${it.head.total ? INK : RULE}" stroke-width="${it.head.total ? 0.5 : 0.4}"/>`)
        out.push(`<text x="${colPart}" y="${y}" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f8_5}" font-weight="${PLAN_KEPT.weight.bold}" fill="${INK}" data-bom-group="${esc(it.head.id)}">${esc(it.head.name)}<tspan font-weight="${PLAN_KEPT.weight.regular}" fill="${WORDS}" font-size="${PLAN_KEPT.fs.f7_5}">${it.head.rows.length ? '  ' + esc(rowsText(it.head.rows, bom.names)) : ''}</tspan></text>`)
        continue
      }
      const l = it.l
      if (it.first && !bom.hasSections && items.indexOf(it) > 0) out.push(`<line x1="${M}" y1="${y - ROW + 2}" x2="${paperW - M}" y2="${y - ROW + 2}" stroke="${RULE}" stroke-width="${PLAN_KEPT.lw.w0_4}"/>`)
      out.push(`<text x="${colPart}" y="${y}" font-family="${FONT}" font-size="${PLAN_KEPT.fs.f8}" fill="${INK}"${it.first ? ' font-weight="600"' : ''}>${it.first ? esc(l.part) : ''}</text>`)
      out.push(`<text x="${colSize}" y="${y}" font-family="${MONO}" font-size="${PLAN_KEPT.fs.f8}" fill="${INK}">${esc(l.size || '—')}</text>`)
      if (it.priced) {
        out.push(`<text x="${colQty - 110}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="${PLAN_KEPT.fs.f8}" fill="${INK}">${esc(l.qty.toLocaleString('en-US'))}</text>`)
        out.push(`<text x="${colQty - 55}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="${PLAN_KEPT.fs.f8}" fill="${INK}">${esc(money(l.price))}</text>`)
        out.push(`<text x="${colQty}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="${PLAN_KEPT.fs.f8}" fill="${INK}">${esc(money(l.total))}</text>`)
      } else out.push(`<text x="${colQty}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="${PLAN_KEPT.fs.f8}" fill="${INK}">${esc(it.setup ? l.qty.toLocaleString('en-US') : qtyText(l))}</text>`)
    }
    pages.push({ svg: `<svg xmlns="http://www.w3.org/2000/svg" data-bom-sheet width="${paperW}mm" height="${paperH}mm" viewBox="0 0 ${paperW} ${paperH}"><rect width="${paperW}" height="${paperH}" fill="${C.white}"/>${out.join('')}</svg>` })
  }
  return pages
}
