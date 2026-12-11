import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { computeBom, bomCsv, bomGroups, byRowTable, qtyText, rowsText, partName, partShort, sizeWords, selectedGroup } from '../utils/bom'
import { bomXlsx } from '../export/bomXlsx'
import { laneTable } from '../racks/laneBom'   // (lane-fixes)
import { money, QUOTE_WORDS } from '../racks/setups'   // (bom-setups)
import { useSetups, setupFor } from '../racks/setupStore'
import { SETUP_TYPES, isSetupRack } from '../racks/setups'
import { openSetupsEditor } from './SetupsEditor'
import { useLayoutCheck } from '../utils/layoutCheck'
import { rackFootprint } from '../generate/rackFootprint'
import { colorOf } from '../utils/sectionAreas'
import { C, MONO, Note, Btn, Sec } from './cardParts'
import { Icon } from './Icon'
import { BuildingRows } from './buildingRows'   // (dealer-fixes-a 4)
import { openTally, useBomCards, cardOpen, selectedLineNos } from './tally'
import { T_FS, T_FW } from './type.js'
import { C as SX, LINE_W } from '../theme/style.js'
import { useSettledStore, useSettledObjects } from '../canvas2/settled'   // (drag-perf-bar) held still during a drag

/* The BOM tab (right card, beside Properties and Elevations): the layout's bill of materials (utils/bom.js) — its
   flags first in the warning style; the buttons Tally · xlsx · CSV; then the Total card (every part of the layout),
   then one card per drawn section (its colour, name, rows R… · N lines; a click on its header collapses or expands it —
   the first open, the rest collapsed, remembered per layout), Unassigned last when it holds racks. A part on one line
   ("Frame 21 ft x 42 in"), its quantity on the right; beams with their pairs beside ("18 (9 pr)"). A click on a part
   shades the racks it comes from on the plan (Check layout's highlight: it stays until the next click on the canvas);
   again, it goes. Tally opens the drawer at the bottom of the canvas (studio/TallyDrawer.jsx); its Pop out the wide
   modal (the Summary / By row tables below). xlsx saves the By row table, CSV the Summary. */

const SELECT = SX.accent
/** Outline the racks of BOM line `line` on the plan (or clear it when it is the one outlined). */
export function highlightLine(line, objects) {
  const hl = useLayoutCheck.getState().highlight
  if (!line || (hl?.kind === 'bom' && hl.key === line.key)) { useLayoutCheck.setState({ highlight: null }); return }
  const ids = new Set(line.ids)
  const shapes = objects.filter(o => ids.has(o.id)).map(r => { const f = rackFootprint(r); return { id: r.id, x: f.x, y: f.y, w: f.w, h: f.h, color: SELECT, mode: 'fill' } })
  useLayoutCheck.setState({ highlight: { shapes, at: Date.now(), kind: 'bom', key: line.key } })
}
const save = (blob, filename) => {
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
/** Save the BOM as a CSV file (section, rows, part, size, qty, pairs; the flags as # comment lines). */
export function downloadCsv(bom, filename) { save(new Blob([bomCsv(bom)], { type: 'text/csv' }), filename) }
/** Save the By row table as an .xlsx file. */
export function downloadXlsx(bom, filename, title) { save(new Blob([bomXlsx(bom, title)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename) }
export const baseName = (name) => String(name || 'warehouse-layout').replace(/\.(wcad|pdf)$/i, '')

const n = (v) => v.toLocaleString('en-US')

/** Part | Size cells as every table shows them (ui-polish-4): the part bold #F2F4F1, the size muted #9AA29C mono 11.5. */
export const PART_CELL = { color: C.strong, fontWeight: T_FW.value, fontFamily: 'var(--font-ui)', textAlign: 'left', whiteSpace: 'nowrap' }
export const SIZE_CELL = { color: C.muted, fontFamily: MONO, fontSize: T_FS.label, fontWeight: T_FW.label, textAlign: 'left', whiteSpace: 'nowrap' }
const BAND = SX.field

/** A section's swatch: its colour, else a hollow square (Unassigned, a plain section). */
export function Swatch({ color }) {
  return <span aria-hidden style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, flexShrink: 0, background: color || 'transparent', border: color ? 'none' : `${LINE_W.line}px solid ${C.faint}` }} />
}

/** The Summary (the Tally's, the wide modal's): as the BOM tab — the Total first, then each section under a header band
 *  (#252A27: its swatch, name, R range), the parts in Part | Size | Qty columns, 12 px between groups. */
export function BomTable({ bom, picked, onPick, wide = false }) {
  const objects = useSettledObjects()
  const cell = { padding: wide ? '7px 10px' : '6px 8px', fontSize: T_FS.value, fontWeight: T_FW.value, borderTop: `${LINE_W.line}px solid ${C.divider}`, verticalAlign: 'top' }
  const head = { ...cell, borderTop: 'none', color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label, textAlign: 'left' }
  const all = bomGroups(bom), groups = [...all.filter(g => g.total), ...all.filter(g => !g.total)]
  return (
    <table aria-label={wide ? 'Bill of materials, full view' : 'Bill of materials'} style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
      <thead><tr><th style={head}>Part</th><th style={head}>Size</th><th style={{ ...head, textAlign: 'right' }}>Qty</th></tr></thead>
      {groups.map((g, i) => {
        let last = null
        const sw = g.total ? null : colorOf(objects.find(o => o.id === g.id))?.c
        return (
          <tbody key={g.id} data-bom-section={g.id}>
            {i > 0 && <tr aria-hidden><td colSpan={3} style={{ height: 12, padding: 0 }} /></tr>}
            <tr data-bom-group-head={g.id}>
              <td colSpan={3} style={{ padding: '8px 10px', background: g.total ? C.active : BAND }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {!g.total && <Swatch color={sw} />}
                  <span style={{ color: C.strong, fontWeight: T_FW.title, fontSize: T_FS.title, flex: 1 }}>{g.name}</span>
                  {g.rows.length > 0 && <span data-bom-rows style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{rowsText(g.rows, bom.names, bom.sec)}</span>}
                </span>
              </td>
            </tr>
            {!g.lines.length && <tr><td colSpan={3} style={{ ...cell, borderTop: 'none', color: C.muted }}>No racks yet. Generate a layout or place a rack.</td></tr>}
            {g.lines.map((l, j) => {
              const first = l.part !== last; last = l.part
              const key = g.id + '|' + l.key, on = picked === key, top = j === 0 ? { borderTop: 'none' } : null
              return (
                <tr key={key} data-bom-line={l.key} data-bom-group={g.id} data-part={l.part} data-size={l.size} data-qty={l.qty} data-pairs={l.part === 'Beam' ? l.pairs : undefined}
                  aria-selected={on} className="st-hov" title="Show its racks on the plan" onClick={() => onPick({ ...l, key })}
                  style={{ cursor: 'pointer', background: on ? C.active : undefined }}>
                  <td style={{ ...cell, ...top, ...PART_CELL, ...(first ? null : { color: 'transparent' }) }}>{partShort(l.part)}</td>
                  <td style={{ ...cell, ...top, ...SIZE_CELL }}>{sizeWords(l.size) || '—'}</td>
                  <td style={{ ...cell, ...top, fontFamily: MONO, color: C.strong, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {l.part === 'Beam'
                      ? <>{n(l.qty)}{' '}<span style={{ display: wide ? 'inline' : 'block', color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{qtyText(l).slice(n(l.qty).length + 1)}</span></>
                      : qtyText(l)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        )
      })}
    </table>
  )
}

/** The By row table of the wide modal: the Bays row, then the parts down (Part | Size), R1 … Rn across by section, each
 *  section's Total, the grand Total. */
export function ByRowTable({ bom }) {
  const { groups, parts } = useMemo(() => byRowTable(bom), [bom])
  const many = bom.hasSections
  const cell = { padding: '6px 8px', fontSize: T_FS.value, fontWeight: T_FW.value, borderTop: `${LINE_W.line}px solid ${C.divider}`, fontFamily: MONO, color: C.text, textAlign: 'right', whiteSpace: 'nowrap' }
  const head = { ...cell, borderTop: 'none', color: C.muted, fontSize: T_FS.label, fontFamily: 'inherit', fontWeight: T_FW.label }
  const sum = { ...cell, color: C.strong, fontWeight: T_FW.value, background: C.inset }
  return (
    <div style={{ overflowX: 'auto' }}>
      <table aria-label="Bill of materials by row" style={{ borderCollapse: 'collapse', minWidth: '100%' }}>
        <thead>
          {many && (
            <tr>
              <th colSpan={2} style={head} />
              {groups.map(g => <th key={g.id} colSpan={g.rows.length + 1} data-byrow-section={g.id} style={{ ...head, textAlign: 'center', color: C.strong, borderBottom: `${LINE_W.line}px solid ${C.separator}` }}>{g.name}</th>)}
              <th style={head} />
            </tr>
          )}
          <tr>
            <th style={{ ...head, textAlign: 'left' }}>Part</th><th style={{ ...head, textAlign: 'left' }}>Size</th>
            {groups.map(g => [
              ...g.rows.map(no => <th key={'r' + no} style={head} data-byrow-col={no}>{bom.names?.[no] || 'R' + no}</th>),
              ...(many ? [<th key={'t' + g.id} style={{ ...head, color: C.strong }}>Total</th>] : []),
            ])}
            <th style={{ ...head, color: C.strong }}>{many ? 'Grand total' : 'Total'}</th>
          </tr>
        </thead>
        <tbody>
          {parts.map(p => (
            <tr key={p.key} data-byrow-part={p.key}>
              <td style={{ ...cell, ...PART_CELL, fontFamily: 'inherit', fontSize: T_FS.value, fontWeight: T_FW.value }}>{partShort(p.part)}</td>
              <td style={{ ...cell, ...SIZE_CELL }}>{sizeWords(p.size)}</td>
              {groups.map(g => [
                ...g.rows.map(no => <td key={'r' + no} data-row={no} style={{ ...cell, color: p.cells[no] ? C.text : C.faint }}>{p.cells[no] || 0}</td>),
                ...(many ? [<td key={'t' + g.id} data-section-total={g.id} style={sum}>{p.totals[g.id] || 0}</td>] : []),
              ])}
              <td data-grand-total style={sum}>{p.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** (lane-fixes) Each lane rack section that is on (push-back), as the Tally shows it: its name and letter lines over Part |
 *  Size | P1 … | Total — the same table the beam racks' By row is. Nothing for a layout with none. */
export function LaneTables({ bom, wide = false }) {
  const types = bom.types || []
  if (!types.length) return null
  const cell = { padding: wide ? '6px 8px' : '5px 6px', minWidth: 36, fontSize: T_FS.value, fontWeight: T_FW.value, borderTop: `${LINE_W.line}px solid ${C.divider}`, fontFamily: MONO, color: C.text, textAlign: 'right', whiteSpace: 'nowrap' }
  const head = { ...cell, borderTop: 'none', color: C.muted, fontSize: T_FS.label, fontFamily: 'inherit', fontWeight: T_FW.label }
  const sum = { ...cell, color: C.strong, fontWeight: T_FW.value, background: C.inset }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: wide ? 0 : '12px 0 4px' }}>
      {types.map(t => {
        const { cols, parts } = laneTable(t)
        return (
          <div key={t.id} data-lane-table={t.id} style={{ overflowX: 'auto' }}>
            <table aria-label={`${t.name} by rack`} style={{ borderCollapse: 'collapse', minWidth: '100%' }}>
              <thead>
                <tr><th colSpan={cols.length + 3 + (t.priced ? 2 : 0)} style={{ ...head, textAlign: 'left', color: C.strong, fontSize: T_FS.button, fontWeight: T_FW.button, padding: '6px 10px', borderBottom: `${LINE_W.line}px solid ${C.separator}` }}>{t.name}<span style={{ color: C.muted, fontWeight: T_FW.value, marginLeft: 8 }}>{cols.join(', ')}{t.quote && t.quote !== 'itemized' ? ' · ' + QUOTE_WORDS[t.quote] : ''}</span></th></tr>
                <tr>
                  <th style={{ ...head, textAlign: 'left', padding: '5px 10px' }}>Part</th><th style={{ ...head, textAlign: 'left' }}>Size</th>
                  {cols.map(c => <th key={c} style={head} data-lane-col={c}>{c}</th>)}
                  <th style={{ ...head, color: C.strong }}>Total</th>
                  {t.priced && <><th style={head}>Price</th><th style={{ ...head, color: C.strong }}>Amount</th></>}
                </tr>
              </thead>
              <tbody>
                {parts.map(p => (
                  <tr key={p.key} data-lane-part={p.part}>
                    <td style={{ ...cell, ...PART_CELL, padding: '5px 10px' }}>{partShort(p.part)}</td>
                    <td style={{ ...cell, ...SIZE_CELL }}>{sizeWords(p.size) || '—'}</td>
                    {cols.map(c => <td key={c} style={{ ...cell, color: p.cells[c] ? C.text : C.faint }}>{p.cells[c]}</td>)}
                    <td data-grand-total style={sum}>{p.total}</td>
                    {t.priced && <><td style={cell}>{money(p.price)}</td><td data-amount style={sum}>{money(p.amount)}</td></>}
                  </tr>
                ))}
                {t.priced && <tr data-section-total><td colSpan={cols.length + 4} style={{ ...cell, ...PART_CELL, padding: '5px 10px' }}>Section total</td><td style={sum}>{money(t.total)}</td></tr>}
              </tbody>
            </table>
          </div>
        )
      })}
    </div>
  )
}

/** A card's parts: one line each — the part on one line, its quantity on the right (beams with their pairs). */
function PartLines({ g, picked, onPick }) {
  if (!g.lines.length) return <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, padding: '0 12px 10px' }}>No racks yet. Generate a layout or place a rack.</span>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', padding: '0 4px 6px' }}>
      {g.lines.map(l => {
        const key = g.id + '|' + l.key, on = picked === key, name = partName(l)
        return (
          <button key={key} type="button" data-bom-line={l.key} data-bom-group={g.id} data-part={l.part} data-size={l.size} data-qty={l.qty} data-pairs={l.part === 'Beam' ? l.pairs : undefined}
            aria-pressed={on} className="st-hov" title={`${name} · show its racks on the plan`} onClick={() => onPick({ ...l, key })}
            style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0, padding: '5px 8px', border: 0, borderRadius: 6, background: on ? C.select + '55' : 'transparent', color: C.text, fontSize: T_FS.value, fontWeight: T_FW.value, textAlign: 'left', cursor: 'pointer' }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
            <span style={{ fontFamily: MONO, color: C.strong, whiteSpace: 'nowrap' }}>
              {n(l.qty)}{l.part === 'Beam' && l.pairs != null && <span style={{ color: C.muted }}> ({n(l.pairs)} pr)</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** (bom-setups) A setup section: <Type> · <Setup>, a tag with its racks and quote style; its lines (Part Size · Qty, and with
 *  prices Qty × Price · Total); the section's total when priced. A click on a line shades its racks. */
function SetupCard({ t, picked, onPick }) {
  return (
    <section data-bom-card={t.id} data-setup-section={t.setupId} aria-label={`${t.name} parts`} style={{ borderRadius: 8, background: C.active, minWidth: 0 }}>
      <div data-bom-group-head={t.id} style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '10px 12px 4px', minWidth: 0 }}>
        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: C.strong, fontWeight: T_FW.title, fontSize: T_FS.title }}>{t.name}</span>
      </div>
      <div style={{ padding: '0 12px 6px' }}>
        <span data-bom-rows data-setup-tag style={{ display: 'inline-block', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '1px 6px', borderRadius: 4, background: SX.panel, color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{t.rows.map(r => r.tag).join(', ')}{' · '}{QUOTE_WORDS[t.quote] || 'itemized'}</span>
      </div>
      {t.priced
        ? <div style={{ display: 'flex', flexDirection: 'column', padding: '0 4px 6px' }}>
            {t.lines.map(l => {
              const key = t.id + '|' + l.key, on = picked === key
              return (
                <button key={key} type="button" data-bom-line={l.key} data-bom-group={t.id} data-part={l.part} data-size={l.size} data-qty={l.qty} data-price={l.price ?? ''} aria-pressed={on} className="st-hov" onClick={() => onPick({ ...l, key })}
                  style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto auto', gap: 8, alignItems: 'baseline', padding: '5px 8px', border: 0, borderRadius: 6, background: on ? C.select + '55' : 'transparent', color: C.text, fontSize: T_FS.value, fontWeight: T_FW.value, textAlign: 'left', cursor: 'pointer' }}>
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{partName(l)}</span>
                  <span style={{ fontFamily: MONO, color: C.muted, whiteSpace: 'nowrap' }}>{`${n(l.qty)} × ${money(l.price) || '—'}`}</span>
                  <span data-line-total style={{ fontFamily: MONO, color: C.strong, whiteSpace: 'nowrap' }}>{money(l.total) || '—'}</span>
                </button>
              )
            })}
            <div data-section-total style={{ display: 'flex', padding: '6px 8px 2px', borderTop: `${LINE_W.line}px solid ${C.divider}`, marginTop: 2, color: C.strong, fontWeight: T_FW.button, fontSize: T_FS.button }}><span style={{ flex: 1 }}>Section total</span><span style={{ fontFamily: MONO }}>{money(t.total)}</span></div>
          </div>
        : <PartLines g={{ id: t.id, lines: t.lines }} picked={picked} onPick={onPick} />}
    </section>
  )
}

const range = (rows, names, sec = null) => [rows.length ? rowsText(rows, names, sec) : null, `${rows.length} line${rows.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')

export function BomTab() {
  const { objects, T, gs, filename, selectedIds } = useSettledStore((s => ({ objects: s.objects, T: s.elevations, gs: s.gridSize || 40, filename: s.currentFilename, selectedIds: s.selectedIds })))
  const setups = useSetups()   // (bom-setups) a setup saved: the BOM at once
  const bom = useMemo(() => computeBom(objects, T, { gridSize: gs, setups }), [objects, T, gs, setups])
  // rows selected on the plan: their parts in the Selected card, under the Total (fixes-x)
  const sel = useMemo(() => selectedGroup(bom, selectedLineNos({ objects, selectedIds }, bom.rows)), [bom, objects, selectedIds])
  const hl = useLayoutCheck(s => s.highlight)
  const picked = hl?.kind === 'bom' ? hl.key : null
  const cards = useBomCards(s => s.cards), layout = filename || ''
  const pick = (l) => highlightLine(l, objects)
  const total = bomGroups(bom).find(g => g.total)
  const sections = bom.hasSections ? [...(bom.buildings || []), ...bom.sections] : []
  const where = bom.buildingPositions || []   // (dealer-fixes-a 4) each building's pallet positions
  const csv = () => downloadCsv(bom, baseName(filename) + '-bom.csv')
  const xlsx = () => downloadXlsx(bom, baseName(filename) + '-bom.xlsx', baseName(filename))
  const small = { height: 28, padding: '0 10px', fontSize: T_FS.value, fontWeight: T_FW.value }
  return (
    <div role="tabpanel" aria-label="BOM" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <Sec>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Btn kind="primary" style={small} onClick={openTally} disabled={!bom.lines.length && !(bom.types || []).length}>Tally</Btn>
          <Btn kind="inset" style={small} aria-label="Download xlsx" title="Download xlsx" onClick={xlsx} disabled={!bom.lines.length && !(bom.types || []).length}>xlsx</Btn>
          <Btn kind="inset" style={small} aria-label="Download CSV" title="Download CSV" onClick={csv} disabled={!bom.lines.length && !(bom.types || []).length}>CSV</Btn>
          <span style={{ flex: 1 }} />
          <Btn kind="inset" style={small} aria-label="Manage setups" title="What each rack type turns into on your quote" onClick={() => { /* (pb-round2 1) on the type of the first rack in the BOM that has a setup (the sections' order), its setup */ const r = SETUP_TYPES.map(t => objects.find(o => o.type === t && isSetupRack(o))).find(Boolean); openSetupsEditor(r ? { id: setupFor(r)?.id, type: r.type } : {}) }}>Manage setups</Btn>
        </div>
        {bom.flags.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {bom.flags.map(f => <Note key={f.key} level="warning" role="alert" data-bom-flag={f.key}>{f.text}</Note>)}
          </div>
        )}
        {where.length > 0 && <BuildingRows list={where} caption="Pallet positions" />}
        {bom.lines.length
          ? <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {/* the Total: every part of the layout */}
              <section data-bom-card="total" aria-label="Total parts" style={{ borderRadius: 8, background: C.active, minWidth: 0 }}>
                <div data-bom-group-head="total" style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '10px 12px 6px' }}>
                  <span style={{ flex: 1, flexShrink: 0, color: C.strong, fontWeight: T_FW.title, fontSize: T_FS.title }}>Total</span>
                  {/* (Per section the list says each section — long: cut with an ellipsis, the whole of it on hover) */}
                  <span data-bom-rows title={range(total.rows, bom.names, bom.sec)} style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label, whiteSpace: 'nowrap', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{range(total.rows, bom.names, bom.sec)}</span>
                </div>
                <PartLines g={total} picked={picked} onPick={pick} />
              </section>
              {/* the rows selected on the plan: their parts (hidden with nothing selected) */}
              {sel && (
                <section data-bom-card="selected" aria-label="Selected parts" style={{ borderRadius: 8, border: `${LINE_W.line}px solid ${SELECT}`, minWidth: 0 }}>
                  <div data-bom-group-head="selected" style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '10px 12px 6px' }}>
                    <span data-bom-selected-name style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: C.strong, fontWeight: T_FW.title, fontSize: T_FS.title }}>{sel.name}</span>
                    <span data-bom-rows style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label, whiteSpace: 'nowrap' }}>{`${sel.rows.length} line${sel.rows.length === 1 ? '' : 's'}`}</span>
                  </div>
                  <PartLines g={sel} picked={picked} onPick={pick} />
                </section>
              )}
              {sections.map((g, i) => {
                const open = cardOpen(cards, layout, g.id, i === 0)
                const sw = colorOf(objects.find(o => o.id === g.id))?.c
                return (
                  <section key={g.id} data-bom-card={g.id} aria-label={`${g.name} parts`} style={{ borderRadius: 8, border: `${LINE_W.line}px solid ${SX.divider}`, overflow: 'hidden', minWidth: 0 }}>
                    <button type="button" data-bom-group-head={g.id} aria-expanded={open} title={open ? 'Collapse' : 'Expand'}
                      onClick={() => useBomCards.getState().setOpen(layout, g.id, !open)}
                      style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px 8px 12px', border: 0, background: SX.field, color: C.strong, cursor: 'pointer', textAlign: 'left', minWidth: 0 }}>
                      <Swatch color={sw} />
                      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: T_FW.button, fontSize: T_FS.button }}>{g.name}</span>
                      <span data-bom-rows style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label, whiteSpace: 'nowrap' }}>{range(g.rows, bom.names, bom.sec)}</span>
                      <span aria-hidden style={{ display: 'flex', transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform .15s' }}><Icon name="Chevron" size={12} color={C.muted} /></span>
                    </button>
                    {open && <div style={{ paddingTop: 6 }}><PartLines g={g} picked={picked} onPick={pick} /></div>}
                  </section>
                )
              })}
            </div>
          : !(bom.types || []).length && <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>No selective or back-to-back racks yet.</span>}
        {/* (bom-setups) after the beam racks': one section per setup in use — Type · Setup, its racks and quote, its lines */}
        {(bom.types || []).map(t => <SetupCard key={t.id} t={t} picked={picked} onPick={pick} />)}
        {bom.setupTotal != null && (
          <div data-bom-layout-total style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '8px 12px', borderRadius: 8, background: C.active, color: C.strong, fontWeight: T_FW.title, fontSize: T_FS.title }}>
            <span style={{ flex: 1 }}>Layout total</span><span style={{ fontFamily: MONO }}>{money(bom.setupTotal)}</span>
          </div>
        )}
        <span style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{(bom.types || []).length ? 'Selective and back-to-back: quantities. The other racks: their setups (Manage setups). Click a line to see its racks.' : 'Selective and back-to-back racking · quantities only. Click a line to see its racks.'}</span>
      </Sec>
    </div>
  )
}
