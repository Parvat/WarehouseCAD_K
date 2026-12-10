import { useEffect, useRef } from 'react'
// fieldFocus.js — (gen-lock) a field's whole box is the field. Many fields draw a box (fieldBox, cardParts.jsx) with a
// narrow input inside it — as wide as its digits, a unit mark after it (the Generate card's 240′). The box shows the
// I-beam (studio.css, :has) and a press anywhere on it that is not on a control of its own puts the caret in its field
// (the nearest one, for a box of two: Column grid X × Y), at the end of the text. Set once for the whole app.
const TEXT = 'input:not([type]), input[type="text"], input[type="number"], input[type="search"], input[type="email"], input[type="password"], input[type="tel"], input[type="url"], textarea'
const CONTROL = 'input, textarea, select, button, a[href], [role="button"], [role="option"], [role="tab"], [contenteditable]:not([contenteditable="false"])'
const MAX_BOX_H = 48            // a field's box, not a panel that happens to hold a field
const LINE = TEXT.replace(', textarea', '')   // (PP) a one-line edit box
const selectAllOf = (f) => { try { f.select() } catch { /* not a text field */ } }

/** The field a press at (x, y) on `target` belongs to, or null. */
export function fieldOfBox(target, x) {
  if (!(target instanceof Element) || target.closest(CONTROL)) return null
  for (let box = target; box && box !== document.body; box = box.parentElement) {
    const fields = [...box.children].filter(c => c.matches(TEXT) && !c.disabled && !c.readOnly)
    if (!fields.length) continue
    if (box.getBoundingClientRect().height > MAX_BOX_H) return null
    let best = null, bd = Infinity
    for (const f of fields) { const r = f.getBoundingClientRect(), d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0; if (d < bd) { bd = d; best = f } }
    return best
  }
  return null
}

export function installFieldFocus(win = window) {
  const down = (e) => {
    if (e.button !== 0) return
    const f = fieldOfBox(e.target, e.clientX)
    if (!f || win.document.activeElement === f) return
    e.preventDefault()                     // no blur-then-focus flicker; the caret goes straight in
    f.focus()
    // (PP) all of its text selected — typing replaces it (a textarea: the caret at the end, as before)
    if (f.matches(LINE)) selectAllOf(f)
    else try { const n = String(f.value ?? '').length; f.setSelectionRange?.(n, n) } catch { /* a number field has no caret API */ }
  }
  /* (PP) every click into an edit box selects all of its text, every time — typing replaces it. A drag across the text still
     selects what it covers; a multi-line box (a textarea) keeps its caret where it is clicked. */
  let at = null
  const press = (e) => { at = e.button === 0 && e.target instanceof Element && e.target.matches(LINE) ? { t: e.target, x: e.clientX, y: e.clientY } : null }
  const release = (e) => {
    const p = at; at = null
    if (!p || e.target !== p.t || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 3 || p.t.disabled || p.t.readOnly) return
    // (panels-simple) not once typing has begun — a late timer would select the first key typed and the next replace it
    const v = p.t.value
    win.setTimeout(() => { if (win.document.activeElement === p.t && p.t.value === v) selectAllOf(p.t) }, 0)
  }
  win.addEventListener('mousedown', down, true)
  win.addEventListener('mousedown', press, true)
  win.addEventListener('mouseup', release, true)
  return () => { win.removeEventListener('mousedown', down, true); win.removeEventListener('mousedown', press, true); win.removeEventListener('mouseup', release, true) }
}

/** (PP) An on-plan edit box opened: its whole value selected once that value is in the box, so typing replaces it (was:
 *  selected a frame after opening — before the value was set, so the caret sat at its end). `key`: changes on each open (null:
 *  closed); `want()`: the value it opens with. */
export function useSelectOnOpen(ref, key, want) {
  const pend = useRef(null)
  useEffect(() => { pend.current = key }, [key])
  useEffect(() => {
    const el = ref.current
    if (pend.current == null || !el || el.value !== String(want() ?? '')) return
    pend.current = null
    el.focus(); el.select()
  })
}
