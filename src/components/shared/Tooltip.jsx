import { useState, useRef, useEffect } from 'react'
import ReactDOM from 'react-dom'
import { TOOLTIP } from '../../theme/style.js'

/* (style-pass) A tooltip around `children` with rich `content`: the app's one tooltip look (STYLE.md §8 — studio.css
   .sx-tip: dark, 12 px, radius 6, padding 6×8, after 400 ms). Plain titles need nothing: studio/Tooltip.jsx shows them. */
export function Tooltip({ children, content }) {
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  const timer = useRef(null)

  function show() {
    timer.current = setTimeout(() => {
      if (!ref.current) return
      const r = ref.current.getBoundingClientRect()
      const spaceRight = window.innerWidth - r.right
      setPos({ top: r.top + r.height / 2, left: spaceRight > 150 ? r.right + 8 : r.left - 8, flip: spaceRight <= 150 })
    }, TOOLTIP.delay)
  }
  function hide() { clearTimeout(timer.current); setPos(null) }
  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <div ref={ref} onMouseEnter={show} onMouseLeave={hide} style={{ display: 'block' }}>
      {children}
      {pos && ReactDOM.createPortal(
        <div role="tooltip" className="sx-tip" style={{
          top: pos.top, left: pos.flip ? undefined : pos.left, right: pos.flip ? window.innerWidth - pos.left + 16 : undefined,
          transform: 'translateY(-50%)', whiteSpace: 'nowrap', animationDelay: '0ms',
        }}>{content}</div>,
        document.querySelector('[data-theme]') || document.body
      )}
    </div>
  )
}
