import { useCallback, useEffect, useRef, useState } from 'react'
import { Popover } from '../Popover'
import { Icon } from '../Icon'
import { usePanel, winKey, toggleWindow } from './panelStore'
import { useUnits, parseLength, fmtLength, isDefaultUnits } from '../../utils/units'
import { T_FS, T_FW, T_FONT, T_HEADING } from '../type.js'
import { C as SX, LINE_COLOURS, FILL_COLOURS, SHADOW, SPACE, LINE_W, ICON } from '../../theme/style.js'

/* (panels-simple) The right panel's parts — design/full.png, checks.png, checks-open.png at 1:1 (the mockups are drawn at
   2×: a 480 px card is 240 here). One look for every card:
     Card — 240 wide, #1F2321, radius 12, padding 12
     Head — the card's title (14 / 600) and what sits at its right (the lock, the subtitle)
     Grid — two columns of fields, 8 apart; Field — its 12 px label over a 28 px box (#2A2F2C, radius 6, 14 px text)
     Sec — a 1 px line, then its small heading (LOOK, SHOW, RULES: 12 px, 600, spaced) and its rows
     ToggleRow — 13 px label, the 30 × 17 switch (on #3FA66B, a white knob); Seg — the 30 px switch of two or three
     Btn — 28 px, a 1 px line, 13 / 600
   Every field: feet and inches in and out (the toolbar fields' parser — utils/units.js parseLength); all of its text
   selected on focus; Enter or leaving it applies, Esc puts it back; a value that does not read keeps the old one and the
   box's outline turns red; several objects with different values show Mixed and a value typed goes to all. */

/* (style-pass) design/STYLE.md's values (src/theme/style.js) */
export const P = {
  card: SX.panel, inset: SX.field, line: SX.divider, border: SX.border, strong: SX.text, text: SX.text, muted: SX.text2,
  faint: SX.label, on: SX.accent, off: SX.border, seg: SX.onBg, bad: SX.error, red: SX.errorDotText, amber: SX.warnDotText, blue: SX.infoDotText,
  green: SX.allClear, accent: SX.onText,
}
export const FONT = T_FONT
export const MIXED = 'Mixed'

export function Card({ children, aria, style, ...rest }) {
  return (
    <section aria-label={aria} data-panel-card={aria} {...rest}
      style={{ width: '100%', boxSizing: 'border-box', background: P.card, borderRadius: SPACE.cardRadius, padding: SPACE.cardPad, display: 'flex', flexDirection: 'column', color: P.text, fontFamily: FONT, boxShadow: SHADOW.card, minWidth: 0, ...style }}>
      {children}
    </section>
  )
}
export function Head({ title, right, aria }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 20, marginBottom: 10 }}>
      <span data-card-title aria-label={aria} style={{ flex: 1, minWidth: 0, fontSize: T_FS.title, fontWeight: T_FW.title, color: P.strong, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
      {right}
    </div>
  )
}
export const Grid = ({ children, cols = 2 }) => <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, columnGap: 8, rowGap: 8, minWidth: 0 }}>{children}</div>
export function Field({ label, children, span = 1, title }) {
  return (
    // a press on the caption focuses the field's box; with no box (a switch of buttons) it presses nothing — never the first button
    <label title={title} onClick={e => { if (!e.currentTarget.querySelector('input, select, textarea') && !e.target.closest('button')) e.preventDefault() }} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, gridColumn: span === 2 ? '1 / -1' : undefined }}>
      <span style={{ fontSize: T_FS.label, fontWeight: T_FW.label, lineHeight: '16px', color: P.muted }}>{label}</span>
      {children}
    </label>
  )
}
export function Sec({ title, children, aria, gap = 8 }) {
  return (
    <div role="group" aria-label={aria || title} data-panel-sec={title} style={{ borderTop: `${SPACE.headingLine}px solid ${P.line}`, marginTop: SPACE.headingAbove, paddingTop: SPACE.headingBelow, display: 'flex', flexDirection: 'column', gap, minWidth: 0 }}>
      {/* (style-pass) the section heading, STYLE.md §2 / §3: 10.5 semibold caps .06em #7E867F; 12 above, the 1 px line, 9 below */}
      {title && <span data-section-heading className="sx-heading" style={{ ...T_HEADING, lineHeight: 'normal' }}>{title}</span>}
      {children}
    </div>
  )
}
export const Text = ({ children, color = P.muted, style, ...rest }) => <span {...rest} style={{ fontSize: T_FS.value, fontWeight: T_FW.value, lineHeight: '16px', color, ...style }}>{children}</span>

export const boxStyle = (bad = false, extra = null) => ({
  height: SPACE.ctrlH, width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '0 10px', border: 0, borderRadius: SPACE.ctrlRadius, background: P.inset, color: P.strong,
  fontFamily: FONT, fontSize: T_FS.value, fontWeight: T_FW.value, ...(bad ? { boxShadow: `inset 0 0 0 ${LINE_W.mid}px ${P.bad}` } : null), display: 'flex', alignItems: 'center', ...extra,
})

/** A text box that commits on Enter / blur, Esc cancels, all selected on focus; `read(text)` → { v } or { bad } (the
 *  value; a bad one keeps the old and turns the outline red). `shown` is the value's text; `mixed`: the values differ. */
/* (style-pass, STYLE.md §8) a value that does not read: the 1.5 px red outline, the old value kept, `msg` in 11 px #FF8A8A under it */
export function Box({ shown, mixed = false, read = (t) => ({ v: t }), onCommit, aria, placeholder, disabled, width, style, align, msg = 'Not a value this field takes' }) {
  const [text, setTextState] = useState(null)
  const [bad, setBad] = useState(false)
  const ref = useRef(null)
  // the text being typed, read by commit at once (Enter, then the blur it causes: one commit, not two)
  const typed = useRef(null)
  const setText = (v) => { typed.current = v; setTextState(v) }
  const t = text ?? (mixed ? '' : shown ?? '')
  useEffect(() => { typed.current = null; setTextState(null) }, [shown, mixed])
  useEffect(() => { if (!bad) return; const h = setTimeout(() => setBad(false), 1500); return () => clearTimeout(h) }, [bad])
  const commit = () => {
    if (typed.current == null) return
    const raw = typed.current
    setText(null)
    if (!mixed && raw === (shown ?? '')) return
    if (mixed && raw.trim() === '') return
    const r = read(raw)
    if (!r || r.bad) { setBad(true); return }
    setBad(false)
    onCommit(r.v)
  }
  return (<>
    <input ref={ref} type="text" aria-label={aria} aria-invalid={bad || undefined} data-bad={bad ? 'true' : undefined} className="st-field" disabled={disabled}
      value={t} placeholder={mixed ? MIXED : placeholder}
      onFocus={e => e.target.select()}
      onChange={e => { setText(e.target.value); setBad(false) }}
      onBlur={commit}
      onKeyDown={e => {
        e.stopPropagation()
        if (e.key === 'Enter') { commit(); e.currentTarget.blur() }
        else if (e.key === 'Escape') { setText(null); setBad(false); requestAnimationFrame(() => ref.current?.blur()) }
      }}
      style={boxStyle(bad, { width, textAlign: align, ...style })} />
    {bad && <span role="alert" className="sx-field-msg" data-field-msg>{msg}</span>}
  </>)
}

/** Inches → "8′-0″" (feet and inches; Metric: mm). `inch`: a part's size in inches under 10 ft — "42″", "9″". */
export function fmtIn(inches, inch = false) {
  if (inches == null || !Number.isFinite(Number(inches))) return ''
  const v = Number(inches)
  if (!isDefaultUnits() && !inch) return fmtLength(v, 'card', 'dash')
  if (!isDefaultUnits()) return fmtLength(v, 'card', 'dash')
  if (inch) return `${Math.round(v * 100) / 100}″`
  return fmtLength(v, 'card', 'dash')
}
/** A typed length → inches: any form parseLength reads; a bare number is feet (a length field) or inches (`inch`). */
export function readIn(t, { inch = false, min = 0 } = {}) {
  const s = String(t ?? '').trim()
  if (!s) return { bad: true }
  let v = null
  if (inch && /^\d+(?:\.\d+)?$/.test(s)) v = Number(s)
  else { const ft = parseLength(s); v = ft == null ? null : ft * 12 }
  if (v == null || !Number.isFinite(v) || v < min) return { bad: true }
  return { v: Math.round(v * 1000) / 1000 }
}
/** A length box: `value` in inches (or MIXED); commits inches. */
export function LenBox({ value, onCommit, aria, inch = false, min = 0.01, placeholder, disabled }) {
  useUnits()
  const mixed = value === MIXED
  return <Box aria={aria} mixed={mixed} shown={mixed ? '' : fmtIn(value, inch)} placeholder={placeholder} disabled={disabled}
    read={(t) => readIn(t, { inch, min })} onCommit={onCommit} msg={inch ? 'Type inches, e.g. 42' : "Type a length, e.g. 8'6\""} />
}
/** A whole-number box (Bays, Lanes, Count …): `value` or MIXED. */
export function IntBox({ value, onCommit, aria, min = 1, max = 100000, disabled }) {
  const mixed = value === MIXED
  return <Box aria={aria} mixed={mixed} shown={mixed ? '' : String(value ?? '')} disabled={disabled}
    read={(t) => { const v = Number(String(t).trim()); return Number.isFinite(v) && Math.round(v) === v && v >= min && v <= max ? { v } : { bad: true } }} onCommit={onCommit} msg={`A whole number, ${min} or more`} />
}
/** A words box (Name, Text …). */
export function WordBox({ value, onCommit, aria, placeholder, disabled, allowEmpty = true }) {
  const mixed = value === MIXED
  return <Box aria={aria} mixed={mixed} shown={mixed ? '' : String(value ?? '')} placeholder={placeholder} disabled={disabled}
    read={(t) => (allowEmpty || String(t).trim() ? { v: String(t).trim() } : { bad: true })} onCommit={onCommit} />
}
/** A read-only value in the box look. */
export const Shown = ({ children, aria, muted }) => <span aria-label={aria} data-shown style={boxStyle(false, { color: muted ? P.faint : P.strong, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' })}>{children}</span>

/** A select in the box look, its ▾ at the right (Rule 9: the browser's own list, attached to the field). */
export function Select({ value, onChange, aria, children, disabled }) {
  return (
    <span style={{ position: 'relative', display: 'flex', width: '100%', minWidth: 0 }}>
      <select aria-label={aria} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} className="st-field st-select"
        style={boxStyle(false, { appearance: 'none', paddingRight: 24, cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' })}>{children}</select>
      {/* (style-pass) the icon set's Chevron (STYLE.md §8: one icon set) — was a CSS triangle */}
      <span aria-hidden style={{ position: 'absolute', right: 8, top: 9, display: 'flex', pointerEvents: 'none' }}><Icon name="Chevron" size={12} color={P.muted} /></span>
    </span>
  )
}

/** The switch: 30 × 17, on #3FA66B with a white knob. */
export function Switch({ on, onClick, aria, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={aria} disabled={disabled} onClick={onClick}
      style={{ width: 30, height: 17, borderRadius: 9, border: 0, padding: 0, flexShrink: 0, position: 'relative', cursor: 'pointer', background: on ? P.on : P.off }}>
      <span style={{ position: 'absolute', top: 2, ...(on ? { right: 2 } : { left: 2 }), width: 13, height: 13, borderRadius: 7, background: on ? SX.white : SX.text2 }} />
    </button>
  )
}
export function ToggleRow({ label, on, onClick, aria, title, disabled }) {
  return (
    <div title={title} style={{ display: 'flex', alignItems: 'center', gap: 8, height: 23, minWidth: 0 }}>
      <span style={{ flex: 1, minWidth: 0, fontSize: T_FS.value, fontWeight: T_FW.value, color: P.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      <Switch on={on} onClick={onClick} aria={aria || label} disabled={disabled} />
    </div>
  )
}
/** The 30 px switch of two or three: [{ value, label, on?, aria? }]. */
export function Seg({ options, value, onChange, aria, disabled }) {
  return (
    <div role="group" aria-label={aria} style={{ display: 'flex', height: SPACE.ctrlH, padding: 2, boxSizing: 'border-box', borderRadius: SPACE.ctrlRadius, background: P.inset, minWidth: 0 }}>
      {options.map(o => {
        const on = o.on ?? value === o.value
        return (
          // (its own name: inside a Field's <label> the first button would otherwise be named by the label's caption)
          <button key={String(o.value)} type="button" aria-pressed={on} aria-label={o.aria ?? (typeof o.label === 'string' ? o.label : undefined)} disabled={disabled || o.disabled} title={o.title} onClick={() => onChange(o.value)}
            style={{ flex: 1, minWidth: 0, border: 0, borderRadius: SPACE.ctrlRadius - 2, background: on ? P.seg : 'transparent', color: on ? P.strong : P.muted, fontSize: T_FS.value, fontWeight: T_FW.value, fontFamily: FONT, cursor: 'pointer', padding: '0 4px', whiteSpace: 'nowrap' }}>{o.label}</button>
        )
      })}
    </div>
  )
}
/* (round2) `win`: the button of a window over the plan (BOM, Elevations, Elevation, Details — panelState.js): a click opens
   it, the same button again closes it, and it shows pressed (the bars' active fill and mint text) while that window is open */
const PRESSED = { border: `${LINE_W.line}px solid ${SX.onBg}`, background: SX.onBg, color: SX.onText }
export function Btn({ children, style, kind = 'line', win, ...rest }) {
  const on = usePanel(s => (win ? winKey(s.win) === winKey(win) : false))
  const k = kind === 'fill' ? { border: 0, background: P.inset } : { border: `${LINE_W.line}px solid ${P.border}`, background: 'transparent' }
  const w = win ? { 'aria-pressed': on, 'data-win-btn': winKey(win), onClick: () => toggleWindow(win) } : null
  return <button type="button" className="st-hov" {...rest} {...w}
    style={{ height: SPACE.ctrlH, padding: '0 10px', borderRadius: SPACE.ctrlRadius, fontSize: T_FS.button, fontWeight: T_FW.button, fontFamily: FONT, color: P.strong, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', minWidth: 0, ...k, ...style, ...(on ? PRESSED : null) }}>{children}</button>
}

/* ── one shared list of colours (Line, Fill, Colour) ── */
/* (style-pass) STYLE.md §1: the line colour list (10); a fill field (None offered) the fill colour list (10) */
export const COLOURS = LINE_COLOURS.map(({ name, hex }) => ({ name, c: hex }))
export const FILL_LIST = FILL_COLOURS.map(c => ({ name: c, c }))
const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase()
/** A colour's name: the list's, else its hex. */
export const colourName = (c) => (c ? COLOURS.find(x => same(x.c, c))?.name || String(c).toUpperCase() : 'None')   // a fill's hex is its name
/** A colour field: its swatch and name in the box; a click opens the list attached to it (studio/Popover.jsx). `none`:
 *  None is offered (a fill). `value` MIXED: Mixed. */
export function ColourField({ value, onPick, aria, none = false, disabled }) {
  const [el, setEl] = useState(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const mixed = value === MIXED
  return (
    <>
      <button ref={setEl} type="button" aria-label={aria} aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => setOpen(o => !o)}
        style={boxStyle(false, { gap: 8, cursor: 'pointer', textAlign: 'left' })}>
        {!mixed && <span aria-hidden style={{ width: 13, height: 13, borderRadius: 3, flexShrink: 0, boxSizing: 'border-box', background: value || 'transparent', border: value ? 'none' : `${LINE_W.line}px solid ${P.muted}` }} />}
        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{mixed ? MIXED : colourName(value)}</span>
      </button>
      {open && el && (
        <Popover anchor={el} onClose={close} role="listbox" label={`${aria} colours`}
          style={{ padding: SPACE.popupPad, background: P.card, border: `${LINE_W.line}px solid ${P.border}`, borderRadius: SPACE.popupRadius, boxShadow: SHADOW.float, width: Math.max(140, el.getBoundingClientRect().width) }}>
          {[...(none ? [{ name: 'None', c: null }, ...FILL_LIST] : COLOURS)].map(o => (
            <button key={o.name} type="button" role="option" aria-selected={same(o.c, value) || (!o.c && !value)} data-colour={o.c || 'none'} onClick={() => { onPick(o.c); close() }}
              className="st-hov" style={{ width: '100%', height: 28, display: 'flex', alignItems: 'center', gap: 8, padding: '0 8px', border: 0, borderRadius: 4, background: 'transparent', color: P.text, fontSize: T_FS.value, fontWeight: T_FW.value, fontFamily: FONT, cursor: 'pointer', textAlign: 'left' }}>
              <span aria-hidden style={{ width: 13, height: 13, borderRadius: 3, boxSizing: 'border-box', background: o.c || 'transparent', border: o.c ? 'none' : `${LINE_W.line}px solid ${P.muted}` }} />{o.name}
            </button>
          ))}
        </Popover>
      )}
    </>
  )
}

/** The card's lock (top right of every Properties card): the object's padlock — its layer's lock is read too. */
export function LockBtn({ locked, onClick }) {
  return (
    <button type="button" aria-label={locked ? 'Unlock' : 'Lock'} title={locked ? 'Unlock (Ctrl+L)' : 'Lock (Ctrl+L)'} aria-pressed={!!locked} data-card-lock={locked ? 'locked' : 'open'} onClick={onClick}
      className="st-hov" style={{ width: 22, height: 22, border: 0, borderRadius: 4, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, cursor: 'pointer', flexShrink: 0 }}>
      <Icon name="Lock" size={ICON.card} color={locked ? P.accent : P.muted} active={!!locked} />
    </button>
  )
}
