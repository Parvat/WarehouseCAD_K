import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import { T_FS, T_FW, T_FONT, T_HEADING } from './type.js'
import { C as SX, LINE_W, ICON, SPACE } from '../theme/style.js'
import { useUnits, isDefaultUnits, parseLength, fmtLength } from '../utils/units'   // (units)

/* The right card's parts (STUDIO.md §3, §5; every value from design/studio/Studio.dc.html — C1 props, C5 check,
   C6 zone, C7 empty, C4 generate). One set for every Properties section, so the card reads as one thing:
     Head / Sec — the card's blocks, split by 1px #2E3431 lines; SecLabel the 12px muted label
     Field / NumField / TextField / SelectField — the 30px inset field (mono numbers, PJS words), label above (4)
     InlineField — label left (56) and field (zone Name)
     Grid2 — the two-column field grid (gap 10)
     ToggleRow / Toggle — 30×18 switch; Row — label left, control right
     Seg — the inset segmented control (active: active fill, accent text)
     Btn — primary (accent) / ghost (separator border) / inset / danger, 36 in the card
     Totals — the Layout figures; Tag — a level tag; Note — a message box; Fold — a collapsible section
   Fields are written on Enter / blur exactly as before; being edited = a 1px select border (#2E7D5B). */

/* (style-pass) the Studio names, now design/STYLE.md's values (src/theme/style.js): `accent` is the on / positive text
   (#BDF2CF), `accentBg` the accent fill (Export, Apply, a switch on — #3FA66B) with `onAccent` on it. */
export const C = {
  island: SX.panel, inset: SX.field, divider: SX.divider, separator: SX.border, active: SX.onBg,
  strong: SX.text, text: SX.text, icon: SX.iconIdle, muted: SX.text2, faint: SX.label,
  accent: SX.onText, accentBg: SX.accent, onAccent: SX.panel, select: SX.select, danger: SX.errorDotText,
}
/** (style-pass) numbers are Inter with tabular figures (STYLE.md §2: one face) — the name stays for its callers */
export const MONO = T_FONT
export const LEVEL = {
  error:   { bg: SX.errorDotBg, fg: SX.errorDotText, title: SX.errorDotText, label: 'Error' },
  warning: { bg: SX.warnDotBg, fg: SX.warnDotText, label: 'Warning' },
  note:    { bg: SX.infoDotBg, fg: SX.infoDotText, label: 'Note' },
}

/** The card's top block (C1): the caption line, then whatever follows (the big figure). */
/** A card's head: its caption, its content. `right`: what sits at the right of the caption row — the object's padlock
 *  (studio/CardLock.jsx; doors-edit round: every object type's card head has one). */
export function Head({ caption, children, last, right }) {
  return (
    <div style={{ padding: '8px 16px 14px', display: 'flex', flexDirection: 'column', gap: 4, borderBottom: last ? 'none' : `${LINE_W.line}px solid ${C.divider}` }}>
      {right
        ? <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 28 }}><span style={{ flex: 1, color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{caption}</span>{right}</div>
        : caption != null && <span style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{caption}</span>}
      {children}
    </div>
  )
}

/** The big figure row (C1): 216 positions … 216 usable. */
export function BigFigure({ value, unit, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
      <span style={{ fontFamily: MONO, fontSize: T_FS.big, fontWeight: T_FW.big, color: C.strong }}>{value}</span>
      {unit && <span style={{ color: C.muted }}>{unit}</span>}
      {right != null && <span style={{ marginLeft: 'auto', fontFamily: MONO, color: C.accent }}>{right}</span>}
    </div>
  )
}

/** A card block: padding 12px 16px, a 1px line under it unless it is the last. */
export function Sec({ children, gap = 10, last, label, style, ...rest }) {
  return (
    <div {...rest} style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap, borderBottom: last ? 'none' : `${LINE_W.line}px solid ${C.divider}`, minWidth: 0, ...style }}>
      {label != null && <SecLabel>{label}</SecLabel>}
      {children}
    </div>
  )
}
export const SecLabel = ({ children }) => <span style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{children}</span>
/** A summary block's caption (STUDIO.md §7a Summary): 11px, uppercase, muted. */
export const Caption = ({ children }) => <span data-caption style={{ ...T_HEADING }}>{children}</span>
export const Hint = ({ children, style }) => <span style={{ color: C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, lineHeight: 1.45, ...style }}>{children}</span>

export const Grid2 = ({ children }) => <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>{children}</div>

/* the field's box: inset, no border, radius 6, 30 high; mono 12 for numbers, PJS 13 for words */
export const fieldBox = (words = false) => ({
  height: SPACE.ctrlH, width: '100%', minWidth: 0, display: 'flex', alignItems: 'center', padding: '0 10px', border: 0, borderRadius: SPACE.ctrlRadius,
  background: C.inset, color: C.strong, outline: 'none',
  ...(words ? { fontFamily: 'var(--font-ui)', fontSize: T_FS.value, fontWeight: T_FW.value } : { fontFamily: MONO, fontSize: T_FS.value, fontWeight: T_FW.value }),
})

/** Label above, field below (C1 Bays / Beam, C6 Width / Length). */
export function Field({ label, children, title }) {
  const u = useUnits()   // (units) a length's value carries its own unit outside Imperial 1″: the label drops "(ft)"
  // (dimensions H) the value carries its own unit in Imperial too (3′ 6″): the label never says "(ft)"
  void u
  const shown = typeof label === 'string' ? label.replace(/\s*\(ft\)$/, '') : label
  return (
    <label title={title} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <span style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{shown}</span>
      {children}
    </label>
  )
}
/** Label left (56), field filling the rest (C6 Name). */
export function InlineField({ label, children, labelWidth = 56 }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
      <span style={{ width: labelWidth, flexShrink: 0, color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{label}</span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex' }}>{children}</span>
    </label>
  )
}

/** A text input in the field box, written on Enter / blur (`onCommit(text)`); reset to `value` when it changes. */
export function TextInput({ value, onCommit, words = false, aria, placeholder, onFocusSelect = true, inputProps }) {
  const [text, setText] = useState(String(value ?? ''))
  useEffect(() => setText(String(value ?? '')), [value])
  return (
    <input type="text" aria-label={aria} value={text} placeholder={placeholder} className="st-field" style={fieldBox(words)}
      onChange={e => setText(e.target.value)}
      onFocus={e => { if (onFocusSelect) e.target.select() }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setText(String(value ?? '')); e.currentTarget.blur() } }}
      onBlur={() => { if (text !== String(value ?? '')) onCommit(text) }} {...inputProps} />
  )
}

/** A number input in the field box: Enter / blur commits a finite number ≥ min; anything else goes back. */
export function NumInput({ value, onCommit, aria, min = 0, step, inputProps }) {
  if (typeof aria === 'string' && /\(ft\)$/.test(aria)) return <LengthInput value={value} onCommit={onCommit} aria={aria} min={min} step={step} inputProps={inputProps} />
  return <PlainNumInput value={value} onCommit={onCommit} aria={aria} min={min} step={step} inputProps={inputProps} />
}
/** (units) A length field (its aria ends "(ft)"; the value is feet): typed in any form — 12'6, 12 ft 6 in, 150 in, 3.8 m,
 *  3800 mm, or a bare number in the project unit (utils/units.js parseLength) — and shown in the project's units (feet as
 *  a plain number at Imperial 1″, as it always was). Arrow keys step it like a number field. */
function LengthInput({ value, onCommit, aria, min = 0, step, inputProps }) {
  const u = useUnits()
  // (dimensions H) feet and inches in Imperial at any precision (was: a plain number at Imperial 1″), mm in Metric
  const show = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? String(v ?? '') : fmtLength(Number(v) * 12, 'card', 'space', u))
  const [text, setText] = useState(show(value))
  useEffect(() => setText(show(value)), [value, u.metric, u.precisionIn, u.precisionMm])   // eslint-disable-line react-hooks/exhaustive-deps
  const done = () => {
    if (text === show(value)) return
    const v = parseLength(text, u)
    if (String(text).trim() !== '' && v != null && Number.isFinite(v) && v >= min && Math.abs(v - Number(value)) > 1e-9) onCommit(v); else setText(show(value))
  }
  const nudge = (dir) => { const s = Number(step) || 1, cur = parseLength(text, u) ?? Number(value) ?? 0, nv = Math.max(min, Math.round((cur + dir * s) * 1e6) / 1e6); if (nv !== Number(value)) onCommit(nv) }
  return (
    <input type="text" role="spinbutton" inputMode="decimal" aria-label={aria} aria-valuenow={Number.isFinite(Number(value)) ? Number(value) : undefined}
      value={text} className="st-field" style={fieldBox()}
      onChange={e => setText(e.target.value)} onBlur={done}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { setText(show(value)); e.currentTarget.blur() } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge(e.key === 'ArrowUp' ? 1 : -1) } }} {...inputProps} />
  )
}
function PlainNumInput({ value, onCommit, aria, min = 0, step, inputProps }) {
  const [text, setText] = useState(String(value ?? ''))
  useEffect(() => setText(String(value ?? '')), [value])
  const done = () => { const v = Number(text); if (String(text).trim() !== '' && Number.isFinite(v) && v >= min && v !== value) onCommit(v); else setText(String(value ?? '')) }
  return (
    <input type="number" aria-label={aria} value={text} min={min} step={step} className="st-field" style={fieldBox()}
      onChange={e => setText(e.target.value)} onBlur={done}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} {...inputProps} />
  )
}

/** A select in the field box (words or numbers) — drawn as the plain field, as the mockups draw it; `chevron` adds the
 *  12px Chevron at its right where the mockup draws one (C3 Ceiling, Pallet). */
export function SelectField({ value, onChange, aria, children, words = false, style, chevron = false }) {
  return (
    <span style={{ position: 'relative', display: 'flex', width: '100%', minWidth: 0 }}>
      <select aria-label={aria} value={value} onChange={onChange} className="st-field st-select" style={{ ...fieldBox(words), appearance: 'none', cursor: 'pointer', ...(chevron ? { paddingRight: 28 } : null), ...style }}>{children}</select>
      {chevron && <span aria-hidden style={{ position: 'absolute', right: 10, top: 9, pointerEvents: 'none', display: 'flex' }}><Icon name="Chevron" size={12} color={C.muted} /></span>}
    </span>
  )
}

/** A locked object's fields (STUDIO.md §7a Locks): every control inside is disabled, drawn at 45 % (studio.css
 *  fieldset[data-locked]) with the title Locked. Not locked: a plain wrapper, nothing changes. */
export function LockedFields({ locked, children }) {
  if (!locked) return children
  return <fieldset disabled data-locked="" title="Locked" style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>{children}</fieldset>
}

/** A read-only value in the field box. */
export const StaticField = ({ children, words, aria }) => <span aria-label={aria} style={fieldBox(words)}>{children}</span>

/** Label left, control right (C1 Elevation, toggles). */
export function Row({ label, children, title }) {
  return (
    <div title={title} style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
      <span style={{ flex: 1, minWidth: 0 }}>{label}</span>
      {children}
    </div>
  )
}

/** The 30×18 switch: off #3A403C with an icon-grey knob, on accent with an on-accent knob. */
export function Toggle({ on, onClick, label }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={label} onClick={onClick}
      style={{ width: 30, height: 18, borderRadius: 9, border: 0, padding: 0, flexShrink: 0, position: 'relative', cursor: 'pointer', background: on ? C.accentBg : C.separator }}>
      <span style={{ position: 'absolute', top: 2, ...(on ? { right: 2 } : { left: 2 }), width: 14, height: 14, borderRadius: 7, background: on ? SX.white : C.icon }} />
    </button>
  )
}
export const ToggleRow = ({ label, on, onClick, aria, title }) => (
  <Row label={label} title={title}><Toggle on={on} onClick={onClick} label={aria || label} /></Row>
)

/** The segmented control (C4 Row direction): inset track, padding 2, radius 7 (STYLE.md: controls 30 high); 26 high segments, radius 5. */
export function Seg({ options, value, onChange, aria, mono = false }) {
  return (
    <div role="group" aria-label={aria} style={{ display: 'flex', padding: 2, borderRadius: SPACE.ctrlRadius, background: C.inset, minWidth: 0 }}>
      {options.map(o => {
        const on = o.on ?? (value === o.value)
        return (
          <button key={String(o.value ?? o.label)} type="button" aria-pressed={on} aria-label={o.aria} title={o.title} disabled={o.disabled}
            onClick={() => (o.onClick ? o.onClick() : onChange(o.value))}
            style={{ flex: 1, minWidth: 0, height: SPACE.ctrlH - 4, border: 0, borderRadius: SPACE.ctrlRadius - 2, background: on ? C.active : 'transparent', color: on ? C.accent : C.muted, fontSize: T_FS.value, fontWeight: T_FW.value, fontFamily: mono ? MONO : 'inherit', cursor: 'pointer', padding: '0 4px', whiteSpace: 'nowrap' }}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Card buttons, 30 high, radius 7 (STYLE.md §3): primary (accent), ghost (separator line), inset, danger (ghost, danger text). */
export function Btn({ kind = 'ghost', children, style, ...rest }) {
  const k = {
    primary: { border: 0, background: C.accentBg, color: C.onAccent, fontWeight: T_FW.button },
    ghost:   { border: `${LINE_W.line}px solid ${C.separator}`, background: 'transparent', color: C.text },
    inset:   { border: 0, background: C.inset, color: C.text },
    danger:  { border: `${LINE_W.line}px solid ${C.separator}`, background: 'transparent', color: C.danger },
  }[kind]
  /* hover: a secondary / inset / danger button turns the inset fill; the mint primary does not change (studio.css .st-hov) */
  return <button type="button" className={kind === 'primary' ? undefined : 'st-hov'} {...rest} style={{ height: SPACE.ctrlH, padding: '0 14px', borderRadius: SPACE.ctrlRadius, fontSize: T_FS.button, fontWeight: T_FW.button, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, whiteSpace: 'nowrap', ...k, ...style }}>{children}</button>
}

/** An icon button in the card (30 square, radius 7, transparent; the danger icon for Delete). */
export function IconBtn({ name, label, onClick, active, danger, title, kind = 'tool', size = SPACE.barBtn, color }) {
  return (
    <button type="button" className="st-hov" aria-label={label} title={title || label} aria-pressed={active == null ? undefined : !!active} onClick={onClick}
      style={{ width: size, height: size, border: 0, borderRadius: SPACE.ctrlRadius, background: active ? C.active : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, cursor: 'pointer', flexShrink: 0 }}>
      <Icon size={ICON.card} name={name} kind={kind} active={!!active} color={danger ? C.danger : color} />
    </button>
  )
}

/** The Layout figures (C1, C7): mono 15 over a 12px muted label; `accent` for usable. */
export function Totals({ items }) {
  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
      {items.map(it => (
        <div key={it.label} style={{ display: 'flex', flexDirection: 'column' }}>
          <span data-total={it.label} style={{ fontFamily: MONO, fontSize: T_FS.value, fontWeight: T_FW.value, color: it.accent ? C.accent : C.strong }}>{it.value}</span>
          <span style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>{it.label}</span>
        </div>
      ))}
    </div>
  )
}

/** A level tag (C5): 18 high, radius 4, 11 / 600. */
export const Tag = ({ level, children }) => (
  <span style={{ height: 18, padding: '0 6px', display: 'flex', alignItems: 'center', borderRadius: 4, background: LEVEL[level].bg, color: LEVEL[level].fg, fontSize: T_FS.label, fontWeight: T_FW.label, flexShrink: 0 }}>{children || LEVEL[level].label}</span>
)
/** A count chip (C5 header): 20 high, radius 10, mono 11. */
export const CountChip = ({ level, n }) => (
  <span data-count={level} style={{ height: 20, padding: '0 7px', display: 'flex', alignItems: 'center', borderRadius: 10, background: LEVEL[level].bg, color: LEVEL[level].fg, fontFamily: MONO, fontSize: T_FS.label, fontWeight: T_FW.label }}>{n}</span>
)
/** A message box (C4): radius 6, padding 8px 10px, 12px, the level's colours. */
export const Note = ({ level = 'note', children, style, ...rest }) => (
  <div {...rest} style={{ padding: '8px 10px', borderRadius: 6, background: LEVEL[level].bg, color: LEVEL[level].fg, fontSize: T_FS.value, fontWeight: T_FW.value, lineHeight: 1.45, ...style }}>{children}</div>
)

/** A collapsible card section: its label row (13, text colour) with the Chevron, the section's line under it. */
export function Fold({ title, children, defaultOpen = false, aria, last, gap = 10 }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div role="group" aria-label={aria || title} style={{ borderBottom: last ? 'none' : `${LINE_W.line}px solid ${C.divider}` }}>
      <button type="button" className="st-hov" aria-expanded={open} onClick={() => setOpen(o => !o)}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', border: 0, background: 'transparent', color: C.text, fontSize: T_FS.value, fontWeight: T_FW.value, textAlign: 'left', cursor: 'pointer' }}>
        <span style={{ flex: 1 }}>{title}</span>
        <span style={{ display: 'flex', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><Icon name="Chevron" size={12} color={C.muted} /></span>
      </button>
      {open && <div style={{ padding: '0 16px 12px', display: 'flex', flexDirection: 'column', gap }}>{children}</div>}
    </div>
  )
}
