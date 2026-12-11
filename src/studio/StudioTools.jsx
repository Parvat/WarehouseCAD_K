import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { fitRef } from './viewPrefs'
import { T_FS, T_FW } from './type.js'
import { RailActions } from './RailActions'

/* The Studio's left rail, its library flyout and the bottom tool pill (STUDIO.md §1; values from
   design/studio/Studio.dc.html, screen C1). The library's own logic — what each section holds, how an item is placed,
   which tool is active, the pen options — stays in components/LeftPanel/FloatingToolbar.jsx, which renders these in
   studio mode. Icons: design/studio/Icons.dc.html only (STUDIO.md §9). */

/* the rail's categories and their icon (the rail section of the icon set) */
export const RAIL_ICON = {
  floorplans: 'Floor plans', racking: 'Racking', ops: 'Ops', structural: 'Structural', safety: 'Safety', zones: 'Zones',
  draw: 'Blocks',          // (d1-fixes) the one Draw button — the set's shapes glyph (was the Blocks section's)
  sections: 'Zones',       // (zones-fix) Sections: the Section tool and the zone types (was the tool pill's Section ▾)
}

const railBtn = (on, color = 'transparent') => ({
  width: 36, height: 36, border: 0, borderRadius: 6, background: on ? '#2E4A3C' : color,
  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
})

/** The rail: one button per library section (the last, Sections: the Section tool and the zone types — zones-fix), then
 *  Project settings, then (zones-fix) Generate and Export under a divider. `open` is the section whose flyout is open. */
export function StudioRail({ sections, open, onOpen, onSettings }) {
  return (
    <div className="st-island" data-island="rail" style={{ left: 16, top: 76, width: 48, flexDirection: 'column', gap: 4, padding: '6px 0' }}>
      {sections.map(sec => (
        <button key={sec.id} type="button" aria-label={sec.label} title={sec.label} aria-pressed={open === sec.id} aria-expanded={open === sec.id}
          onClick={() => onOpen(open === sec.id ? null : sec.id)} style={railBtn(open === sec.id)}>
          <Icon name={RAIL_ICON[sec.id]} kind="rail" />
        </button>
      ))}
      <span style={{ width: 24, height: 1, background: '#3A403C', margin: '4px 0' }} />
      <button type="button" aria-label="Project settings" title="Project settings" onClick={onSettings} style={railBtn(false)}>
        <Icon name="Settings" />
      </button>
      {/* (zones-fix) Generate / Regenerate and Export: the bar's foot, under a divider (was the left-actions island) */}
      <span style={{ width: 24, height: 1, background: '#3A403C', margin: '4px 0' }} />
      <RailActions />
    </div>
  )
}

/** The library flyout, right of the rail: the section's caption and its items as 36px rows. A pick places the item
 *  as before; the flyout then closes. Esc and a click outside close it too. `onKeep` (the Draw flyout — d1-fixes): a
 *  double-click on a row keeps that tool on until Esc — the flyout waits a double-click's time before it closes, so the
 *  second click lands on the row, not the canvas. */
export function StudioFlyout({ section, items, onPick, onClose, onKeep: keepAll = null, keeps = null }) {
  const ref = useRef(null), closing = useRef(null)
  useEffect(() => () => clearTimeout(closing.current), [])
  useEffect(() => {
    const down = (e) => { if (!ref.current?.contains(e.target) && !e.target.closest?.('[data-island="rail"]')) onClose() }
    const key = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [onClose])
  return (
    <div ref={ref} className="st-island" role="menu" aria-label={`${section.label} library`} data-island="flyout"
      style={{ left: 72, top: 76, width: 232, flexDirection: 'column', alignItems: 'stretch', padding: 6, maxHeight: 'calc(100vh - 152px)', overflowY: 'auto' }}>
      <span style={{ padding: '6px 8px 6px', color: '#9AA29C', fontSize: T_FS.label, fontWeight: T_FW.label, letterSpacing: '.06em', textTransform: 'uppercase' }}>{section.label}</span>
      {items.map(it => {
        const onKeep = keepAll && (!keeps || keeps(it)) ? keepAll : null   // (dealer-fixes-a, round 2) `keeps`: the items a double-click keeps on
        return (
        <button key={it.id} type="button" role="menuitem" title={it.hint || (onKeep ? it.label + ' · double-click to keep it on' : it.label)}
          onClick={(e) => {
            if (!onKeep) { onPick(it); onClose(); return }
            if (e.detail > 1) return                                   // a double-click's second click: onDoubleClick has it
            onPick(it); clearTimeout(closing.current); closing.current = setTimeout(onClose, 350)
          }}
          onDoubleClick={onKeep ? () => { clearTimeout(closing.current); onKeep(it); onClose() } : undefined}
          style={{ height: 36, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px', border: 0, borderRadius: 6, background: 'transparent', fontSize: T_FS.value, fontWeight: T_FW.value, color: '#E8EAE6', textAlign: 'left' }}>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.label}</span>
        </button>
        )
      })}
    </div>
  )
}

/** (zones-fix) The Sections list, right of the rail (the library flyout's island and rows — design/zone2.png frame 1):
 *  "Section" first — the Section tool's Rectangle (a drag draws a section; R while the list is open), with its Custom
 *  shape beside it on the same row (the pen; P) — then the zone types (`zones`: [{ id, label, icon }], each placed by
 *  `onZone(id)`). A pick closes it; Esc and a click outside close it too. */
export function SectionsFlyout({ section, rect, pen, zones, onZone, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const down = (e) => { if (!ref.current?.contains(e.target) && !e.target.closest?.('[data-island="rail"]')) onClose() }
    // Esc, R and P are the list's while it is open — taken before the canvas's own keys (R, P keep their tools otherwise)
    const key = (e) => {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); return }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = String(e.key).toLowerCase(), t = k === 'r' ? rect : k === 'p' ? pen : null
      if (t) { e.preventDefault(); e.stopImmediatePropagation(); t.onClick(); onClose() }
    }
    document.addEventListener('mousedown', down); window.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('mousedown', down); window.removeEventListener('keydown', key, true) }
  }, [onClose, rect, pen])
  const row = (on) => ({ height: 36, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px', border: 0, borderRadius: 6, background: on ? '#2E4A3C' : 'transparent', fontSize: T_FS.value, fontWeight: T_FW.value, color: on ? '#7BD3A4' : '#E8EAE6', textAlign: 'left' })
  const label = (t) => <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t}</span>
  return (
    <div ref={ref} className="st-island" role="menu" aria-label={section.label} data-island="flyout" data-sections-list
      style={{ left: 72, top: 76, width: 232, flexDirection: 'column', alignItems: 'stretch', padding: 6, maxHeight: 'calc(100vh - 152px)', overflowY: 'auto' }}>
      <span style={{ padding: '6px 8px 6px', color: '#9AA29C', fontSize: T_FS.label, fontWeight: T_FW.label, letterSpacing: '.06em', textTransform: 'uppercase' }}>{section.label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <button type="button" role="menuitem" aria-label="Section" title="Section — drag a box (R)" aria-pressed={!!rect.on}
          onClick={() => { rect.onClick(); onClose() }} style={{ ...row(rect.on), flex: 1, minWidth: 0 }}>
          <Icon name="Custom area" kind="object" size={18} active={!!rect.on} />{label('Section')}
          <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: T_FS.label, fontWeight: T_FW.label, color: '#7E8680' }}>R</span>
        </button>
        <button type="button" role="menuitem" aria-label="Custom shape" title="Section, custom shape — click points, double-click to close (P)" aria-pressed={!!pen.on}
          onClick={() => { pen.onClick(); onClose() }} style={{ ...row(pen.on), width: 36, padding: 0, justifyContent: 'center' }}>
          <Icon name="Freehand" size={18} active={!!pen.on} />
        </button>
      </div>
      {zones.map(z => (
        <button key={z.id} type="button" role="menuitem" aria-label={z.label} title={z.label}
          onClick={() => { onZone(z.id); onClose() }} style={row(false)}>
          <Icon name={z.icon || 'Custom area'} kind="object" size={18} />{label(z.label)}
        </button>
      ))}
    </div>
  )
}

/* the tool pill's button: 36×36, radius 8; active = the active fill and the active icon */
const pillBtn = (on, wide) => ({
  height: 36, ...(wide ? { padding: '0 6px', gap: 2 } : { width: 36 }), border: 0, borderRadius: 8,
  background: on ? '#2E4A3C' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center',
})
const Sep = () => <span style={{ width: 1, height: 22, background: '#3A403C', margin: '0 4px', flexShrink: 0 }} />

/* the hover hint above a tool: name and, where one exists, its key */
function Hint({ label, keyName }) {
  return (
    <span role="tooltip" style={{ position: 'absolute', left: '50%', bottom: 'calc(100% + 10px)', transform: 'translateX(-50%)', height: 26, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: 13, background: '#2E7D5B', color: '#FFFFFF', fontSize: T_FS.value, fontWeight: T_FW.value, whiteSpace: 'nowrap', boxShadow: '0 6px 16px rgba(15,18,16,.2)', pointerEvents: 'none' }}>
      {label}{keyName && <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: T_FS.label, fontWeight: T_FW.label, opacity: .75 }}>{keyName}</span>}
    </span>
  )
}

/* a small dark menu above a pill button (Line tools). A row's `keyName` is its key while the menu is
   open — taken here, before the canvas's own keys (R, P keep their tools otherwise). */
function PillMenu({ label, rows, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const down = (e) => { if (!ref.current?.parentElement?.contains(e.target)) onClose() }
    const key = (e) => {
      if (e.key === 'Escape') { onClose(); return }
      const r = !e.ctrlKey && !e.metaKey && !e.altKey && rows.find(x => x.keyName && x.keyName.toLowerCase() === String(e.key).toLowerCase())
      if (r && !r.disabled) { e.preventDefault(); e.stopPropagation(); r.onClick(); onClose() }
    }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [onClose])
  return (
    <div ref={ref} role="menu" aria-label={label} style={{ position: 'absolute', left: 0, bottom: 'calc(100% + 12px)', minWidth: 180, display: 'flex', flexDirection: 'column', padding: 6, background: '#1F2321', border: '1px solid #323835', borderRadius: 10, boxShadow: '0 8px 24px rgba(15,18,16,.18)' }}>
      {rows.map(r => (
        <button key={r.id} type="button" role="menuitem" aria-label={r.label} title={r.title || r.label} disabled={r.disabled} aria-pressed={!!r.on}
          onClick={() => { r.onClick(); onClose() }}
          style={{ height: 36, display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px', border: 0, borderRadius: 6, background: r.on ? '#2E4A3C' : 'transparent', fontSize: T_FS.value, fontWeight: T_FW.value, color: r.on ? '#7BD3A4' : '#E8EAE6', textAlign: 'left' }}>
          {r.icon}<span style={{ flex: 1 }}>{r.label}</span>
          {r.keyName && <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: T_FS.label, fontWeight: T_FW.label, color: '#7E8680' }}>{r.keyName}</span>}
        </button>
      ))}
    </div>
  )
}

/** The tool pill: Select, Pan, Fit | Fill racking, Row group, Split, Cross aisle | Measure, Dimension. `tools` describes
 *  each (id, label, icon, kind, key, on, onClick); `lineTools` fills its menu; `penOptions` is shown above the pill while
 *  Freehand is the tool. (zones-fix: the Section ▾ menu — Section and its Zone — moved to the rail's Sections list.) */
export function StudioToolPill({ groups, lineTools, penOptions }) {
  const [hover, setHover] = useState(null)
  const [menu, setMenu] = useState(null)
  const lineOn = lineTools.some(t => t.on)   // (d1-final: the pill passes none — Line tools left it)
  const btn = (t) => (
    <div key={t.id} style={{ position: 'relative', display: 'flex' }} onMouseEnter={() => setHover(t.id)} onMouseLeave={() => setHover(h => (h === t.id ? null : h))}>
      <button type="button" aria-label={t.label} aria-pressed={!!t.on} disabled={t.disabled} title={t.title} onClick={t.onClick} style={pillBtn(t.on)}>
        <Icon name={t.icon} kind={t.kind || 'tool'} active={!!t.on} />
      </button>
      {hover === t.id && !menu && <Hint label={t.label} keyName={t.keyName} />}
    </div>
  )
  return (
    <div className="st-pill" role="toolbar" aria-label="Drawing tools" data-island="tool-pill"
      style={{ left: '50%', bottom: 'calc(20px + var(--tally-lift, 0px))', transform: 'translateX(-50%)', gap: 2, padding: 5 }}>
      {groups[0].map(btn)}
      {/* (round2 — move only) Fit to content, right after Pan (zones-fix: the Sections tool left for the rail) */}
      <div style={{ position: 'relative', display: 'flex' }} onMouseEnter={() => setHover('fit')} onMouseLeave={() => setHover(h => (h === 'fit' ? null : h))}>
        <button type="button" aria-label="Fit" onClick={() => fitRef.current?.()} style={pillBtn(false)}><Icon name="Full screen" /></button>
        {hover === 'fit' && !menu && <Hint label="Fit to content" />}
      </div>
      <Sep />
      {groups[1].map(btn)}
      <Sep />
      {lineTools.length > 0 && <div style={{ position: 'relative', display: 'flex' }} onMouseEnter={() => setHover('lines')} onMouseLeave={() => setHover(h => (h === 'lines' ? null : h))}>
        <button type="button" aria-label="Line tools" aria-haspopup="menu" aria-expanded={menu === 'lines'} aria-pressed={lineOn}
          onClick={() => setMenu(m => (m === 'lines' ? null : 'lines'))} style={pillBtn(lineOn, true)}>
          <Icon name={(lineTools.find(t => t.on) || lineTools[0]).icon} kind={(lineTools.find(t => t.on) || lineTools[0]).kind || 'tool'} active={lineOn} />
          <Icon name="Chevron" size={12} color="#9AA29C" />
        </button>
        {hover === 'lines' && !menu && <Hint label="Line tools" />}
        {menu === 'lines' && <PillMenu label="Line tools" onClose={() => setMenu(null)}
          rows={lineTools.map(t => ({ ...t, icon: <Icon name={t.icon} kind={t.kind || 'tool'} active={!!t.on} /> }))} />}
        {penOptions}
      </div>}
      {groups[2].map(btn)}
    </div>
  )
}
