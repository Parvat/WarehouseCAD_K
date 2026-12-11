// Tooltip.jsx — (style-pass, design/STYLE.md §8) the app's one tooltip: dark #1F2321, 12 px, radius 6, padding 6×8, after
// 400 ms (studio.css .sx-tip). Mounted once (App.jsx). Every control that carries a `title` — every icon-only button, and a
// disabled one whose title says why — shows it here instead of the browser's own: while the pointer is on the control its
// title moves to data-tip-title (so the browser's tooltip never shows as well) and comes back the moment it leaves.
// Nothing about the control changes: its name, its handlers, its title once the pointer is off it. An icon-only button with
// a name (aria-label) but no title — no text of its own, or one sign like − / + — shows its name.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { TOOLTIP } from '../theme/style.js'

const GAP = 6, EDGE = 8
/* the plan itself (Konva, its DOM labels) keeps its own hover words — only the chrome's titles become tooltips */
const SKIP = '.konvajs-content, canvas, [data-no-tip]'

/** Where a tip `w` × `h` goes for a control at rect `r`: centred below it, above when there is no room below, inside the window. */
export function tipPlace(r, w, h, win) {
  const below = r.bottom + GAP + h <= win.h - EDGE
  const top = below ? r.bottom + GAP : Math.max(EDGE, r.top - GAP - h)
  const left = Math.max(EDGE, Math.min(r.left + r.width / 2 - w / 2, win.w - w - EDGE))
  return { left, top }
}

export function TooltipLayer() {
  const [tip, setTip] = useState(null)       // { text, r }
  const [at, setAt] = useState(null)
  useEffect(() => {
    let el = null, timer = 0
    const restore = () => {
      if (el && el.hasAttribute('data-tip-title')) { el.setAttribute('title', el.getAttribute('data-tip-title')); el.removeAttribute('data-tip-title') }
      el = null; clearTimeout(timer); setTip(null); setAt(null)
    }
    const over = (e) => {
      const t = e.target instanceof Element ? e.target.closest('[title], [data-tip-title], button[aria-label]') : null
      if (t === el) return
      restore()
      if (!t || t.closest(SKIP) || t === document.documentElement || t === document.body) return
      const titled = t.hasAttribute('title')
      const text = titled ? t.getAttribute('title') : (t.textContent.trim().length <= 1 ? t.getAttribute('aria-label') : '')
      if (!text) return
      el = t
      if (titled) { t.setAttribute('data-tip-title', text); t.removeAttribute('title') }
      timer = setTimeout(() => { if (el === t && t.isConnected) setTip({ text, r: t.getBoundingClientRect() }) }, TOOLTIP.delay)
    }
    const out = (e) => { if (el && !(e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) restore() }
    const hide = () => { clearTimeout(timer); setTip(null); setAt(null) }
    document.addEventListener('pointerover', over, true)
    document.addEventListener('pointerout', out, true)
    window.addEventListener('pointerdown', hide, true)
    window.addEventListener('keydown', hide, true)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('blur', restore)
    return () => {
      restore()
      document.removeEventListener('pointerover', over, true)
      document.removeEventListener('pointerout', out, true)
      window.removeEventListener('pointerdown', hide, true)
      window.removeEventListener('keydown', hide, true)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('blur', restore)
    }
  }, [])
  const host = typeof document !== 'undefined' ? document.querySelector('[data-theme]') || document.body : null
  if (!tip || !host) return null
  return createPortal(
    <span role="tooltip" data-sx-tip className="sx-tip"
      ref={n => { if (n && !at) setAt(tipPlace(tip.r, n.offsetWidth, n.offsetHeight, { w: window.innerWidth, h: window.innerHeight })) }}
      style={{ left: at ? at.left : -9999, top: at ? at.top : -9999, animationDelay: '0ms' }}>{tip.text}</span>, host)
}
