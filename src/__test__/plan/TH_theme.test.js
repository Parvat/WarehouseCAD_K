// TH — the pine theme (THEME.md) and the UI-AUDIT.md broken items B1–B3, B5–B9.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { placeFloat, floatFreeHeight, FLOAT_EDGE } from '../../utils/floatPlace'
import { SELECT_BLUE, selectTint, TEXT_FONTS, textFace } from '../../theme/tokens'
import { placingName } from '../../utils/placingName'
import { HANDLE_ACCENT } from '../../canvas2/handleGeometry'
import { OVERLAY } from '../../render/overlayOps'


const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8').split('\r\n').join('\n')
const walk = (d) => readdirSync(d).flatMap(n => { const f = join(d, n); return statSync(f).isDirectory() ? (/__test__|_svg_reference/.test(n) ? [] : walk(f)) : [f] })
const SRC = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')

describe('TH — type and tokens', () => {
  it('TH-fonts: no Montserrat, DM Mono / DM Sans or IBM Plex Mono is loaded or drawn with — only the retired-face table maps old saved text to its successor; (style-pass) the chrome is Inter (STYLE.md §2)', () => {
    const bad = /Montserrat|IBM[ +]Plex|DM[ +]Mono|DM Sans/   // (style-pass: Inter left this list — STYLE.md's chrome font)
    const hits = walk(SRC).filter(f => /\.(jsx?|css)$/.test(f) && !/components[\\/]Canvas[\\/]FloorPlan\.jsx$/.test(f))
      .filter(f => bad.test(readFileSync(f, 'utf8'))).map(f => f.slice(SRC.length))
    expect(hits).toEqual([])
    expect(bad.test(read('../index.html'))).toBe(false)
    expect(bad.test(read('../tailwind.config.js'))).toBe(false)
    expect(read('store/useCanvasStore.js')).toMatch(/textSettings: { fontFamily:'Plus Jakarta Sans'/)
    expect(read('../index.html')).toMatch(/family=Inter:wght@400;500;600&family=JetBrains\+Mono:wght@400;500&family=Oswald:wght@500;600;700&family=Plus\+Jakarta\+Sans:wght@400;500;600;700/)   // (style-pass: + Inter)
    // a text object saved in a retired face draws in its successor; the font list is the app's three
    expect(TEXT_FONTS).toEqual(['Plus Jakarta Sans', 'Oswald', 'JetBrains Mono'])
    expect(['Montserrat', 'Inter, sans-serif', "'DM Mono'", 'IBM Plex Mono', 'monospace', undefined, 'Comic Sans', 'Oswald', 'JetBrains Mono'].map(textFace))
      .toEqual(['Plus Jakarta Sans', 'Plus Jakarta Sans', 'JetBrains Mono', 'JetBrains Mono', 'JetBrains Mono', 'Plus Jakarta Sans', 'Plus Jakarta Sans', 'Oswald', 'JetBrains Mono'])
    expect(read('canvas2/shapes.jsx')).toMatch(/fontFamily=\{textFace\(obj\.fontFamily\)\}/)
  })

  it('TH-tokens: one token block — (style-pass) every name on a STYLE.md --sx-* twin; no obsidian / studio / blueprint; the app names map onto them; the theme switcher is gone', () => {
    const css = read('index.css')
    expect(/\[data-theme="[a-z]+"\]/.test(css)).toBe(false)
    expect(css.match(/:root, \[data-theme\] \{/g)).toHaveLength(1)
    const a = css.indexOf(':root, [data-theme] {'), block = css.slice(a, css.indexOf('\n}', a))
    const v = (name) => (block.match(new RegExp(`--${name}:([^;]+);`)) || [])[1]?.trim()
    // (style-pass) was THEME.md's light values (bg #F2F1EC, pine #14392B, ink #171A18, blue #1B4FD8, …); now STYLE.md's dark set via --sx-*
    expect({ bg: v('bg'), bg2: v('bg2'), paper: v('paper'), pine: v('pine'), ink: v('ink'), steel: v('steel'), line: v('line'), blue: v('blue'), amber: v('amber'), flag: v('flag') })
      .toEqual({ bg: 'var(--sx-canvas)', bg2: 'var(--sx-field)', paper: 'var(--sx-white)', pine: 'var(--sx-on-bg)', ink: 'var(--sx-text)', steel: 'var(--sx-label)', line: 'var(--sx-border)', blue: 'var(--sx-select)', amber: 'var(--sx-warn-dot-text)', flag: 'var(--sx-error-dot-text)' })
    expect([v('error-bd'), v('error-bg'), v('error-fg'), v('warn-bd'), v('warn-bg'), v('warn-fg'), v('note-bd'), v('note-bg'), v('note-fg')])
      .toEqual(['var(--sx-error)', 'var(--sx-error-dot-bg)', 'var(--sx-error-dot-text)', 'var(--sx-warn)', 'var(--sx-warn-dot-bg)', 'var(--sx-warn-dot-text)', 'var(--sx-select)', 'var(--sx-info-dot-bg)', 'var(--sx-info-dot-text)'])
    expect([v('font-ui'), v('font-display'), v('font-mono')]).toEqual(['var(--sx-font)', 'var(--sx-font)', 'var(--sx-font)'])
    expect([v('text'), v('text3'), v('border'), v('surface2'), v('accent'), v('accent-solid'), v('red')]).toEqual(['var(--sx-text)', 'var(--sx-label)', 'var(--sx-border)', 'var(--sx-field)', 'var(--sx-on-bg)', 'var(--sx-on-bg)', 'var(--sx-error-dot-text)'])
    // the plan canvas reads these three (style-pass: the canvas STYLE.md's #F2F1EC; the grid lines kept, in style.js CX)
    expect([v('canvas-bg'), v('grid-major'), v('grid-minor')]).toEqual(['var(--sx-canvas)', 'var(--sxk-grid-major)', 'var(--sxk-grid-minor)'])
    const top = read('components/Toolbar/TopBar.jsx')
    expect(/obsidian|blueprint|label="Theme"/.test(top)).toBe(false)
    // panels select in pine: nothing in the components draws with --blue any more
    const blueUse = walk(SRC).filter(f => /\.jsx$/.test(f)).filter(f => /var\(--blue/.test(readFileSync(f, 'utf8')))
    expect(blueUse).toEqual([])
  })

  it('TH-select: canvas selection and handles are one token, THEME blue — the CSS --select-blue and theme/tokens.js SELECT_BLUE agree', () => {
    const css = read('index.css')
    expect(css).toMatch(/--select-blue:var\(--sx-select\);/)   // (style-pass: was the hex #1B4FD8; now STYLE.md's #3A6EA5 twin)
    expect(SELECT_BLUE).toBe('#3A6EA5')   // (style-pass, STYLE.md §6 — was '#1B4FD8')
    expect(selectTint(0.1)).toBe('rgba(58,110,165,0.1)')
    expect([HANDLE_ACCENT, OVERLAY.edge]).toEqual([SELECT_BLUE, SELECT_BLUE])
    expect(read('canvas2/RowGroupPreview.jsx')).toMatch(/export const GROUP = SELECT_BLUE/)
    const shapes = read('canvas2/shapes.jsx'), ov = read('canvas2/Overlays.jsx')
    expect(/#4a9eff|74,158,255/i.test(shapes)).toBe(false)
    expect(/#4a9eff|74,158,255/i.test(ov)).toBe(false)
    expect(shapes.match(/stroke=\{SELECT_BLUE\}/g)).toHaveLength(5)   // (d1-final: + a selected drawn line, drawn in the selection blue)
  })
})

describe('TH — broken items', () => {
  const HUB = { left: 252, top: 596, right: 316, bottom: 628 }, BAR = { left: 0, top: 0, right: 1700, bottom: 56 }

  it('TH-float (B1 B2): a float is drawn inside the viewport and off the top bar and the Hub button; its remembered spot is untouched; the toolbar lays out flat when too tall to stack', () => {
    // 1700×1050: where it asked
    expect(placeFloat(264, 130, 49, 564, 1700, 1050, [BAR, { ...HUB, top: 1006, bottom: 1038 }])).toEqual({ x: 264, y: 130 })
    // 640 high: clamped up off the bottom — and then off the Hub button's column it overlaps, the nearest clear spot
    const p = placeFloat(264, 130, 49, 564, 1700, 640, [BAR, HUB])
    const over = (r) => p.x < r.right && p.x + 49 > r.left && p.y < r.bottom && p.y + 564 > r.top
    expect([over(HUB), over(BAR), p.x >= FLOAT_EDGE, p.x + 49 <= 1700 - FLOAT_EDGE, p.y + 564 <= 640 - FLOAT_EDGE]).toEqual([false, false, true, true, true])
    // a horizontal toolbar (564×49) at 640 sits where it asked
    expect(placeFloat(264, 130, 564, 49, 1700, 640, [BAR, HUB])).toEqual({ x: 264, y: 130 })
    // dragged onto the Hub button: lifted just above it
    expect(placeFloat(240, 1000, 300, 40, 1700, 1050, [BAR, { left: 252, top: 1006, right: 316, bottom: 1038 }], 8)).toEqual({ x: 240, y: 958 })
    // free height in the toolbar's column: 640 - 56 (top bar) - (640 - 596) (Hub) - 2 edges
    expect(floatFreeHeight(264, 49, 640, [BAR, HUB])).toBe(596 - 56 - 16)
    expect(floatFreeHeight(264, 49, 1050, [BAR, { ...HUB, top: 1006, bottom: 1038 }])).toBe(1006 - 56 - 16)
    const ft = read('components/LeftPanel/FloatingToolbar.jsx')
    expect(ft).toMatch(/const FLOAT_Z = 150/)
    expect(ft).toMatch(/zIndex:FLOAT_Z/)
    expect(ft.includes('zIndex:9998')).toBe(false)
    expect(ft).toMatch(/const tooTall = !horizontal && vertH > 0 && vertH > floatFreeHeight\(/)
    // Studio: the top bar and the Hub button are islands now (src/studio/StudioFrame.jsx)
    expect(read('studio/StudioFrame.jsx')).toMatch(/data-island="top-left" style=\{\{ left: 16, top: 16, height: SPACE\.barH/)   // (style-pass: bars 40 — was 44)
    expect(read('studio/StudioFrame.jsx')).toMatch(/<button type="button" title="Back to hub" onClick=\{onHub\}/)
  })

  it('TH-modal-z (B3): every overlay with a backdrop sits above the floats (200+ vs 150)', () => {
    expect(read('components/Project/ProjectSetup.jsx')).toMatch(/back: \{ position: 'fixed', inset: 0, zIndex: 200/)
    expect(read('components/Rules/RulesPanel.jsx')).toMatch(/position: 'fixed', inset: 0, zIndex: 300/)
    expect(read('components/RightPanel/LayoutCheckPanel.jsx')).toMatch(/position: 'fixed', inset: 0, zIndex: 200/)
  })

  it('TH-beam (B5): the beam is said under the rack on the sheet (C2) — "Beam 96″ · 2 pallets · 2,500 lb", a drawing label, never ellipsed — and the card has no toolbar label for it', () => {
    const tab = read('components/Elevations/ElevationsTab.jsx'), dr = read('utils/elevationDrawing.js')
    expect(/BEAM \{ftInDash|aria-label="Beam length"/.test(tab)).toBe(false)
    expect(dr.includes("['Beam ', [`${Math.round(bayIn)}″`], ` · ${per} pallet${per === 1 ? '' : 's'}`, ...(lb ? [' · ', [lb.toLocaleString('en-US')], ' lb'] : [])], { anchor: 'middle', pri: 1, tag: 'beam-label' })")).toBe(true)
  })

  it('TH-placing (B6): the placing status names what is placed — a zone by its kind', () => {
    expect([placingName([{ type: 'zone_office' }]), placingName([{ type: 'zone_custom' }]), placingName([{ type: 'rack_row' }]),
      placingName([{ type: 'rack_row' }, { type: 'rack_double_row' }]), placingName([{ type: 'text' }]), placingName([{ type: 'text' }, { type: 'rack_row' }])])
      .toEqual(['office', 'custom zone', 'row', '2 rows', 'object', '2 objects'])   // (zones-fix — round2 had 'zone', 'zone'; panels-simple 'office', 'custom area': the kinds are back, Custom area is Custom zone)
    const bar = read('canvas2/RowGroupBar.jsx')
    expect(bar).toMatch(/label=\{`Placing \$\{placingName\(placing\.items\)\}`\}/)
    expect(bar.includes('aria-label="Placing row"')).toBe(false)
  })

  it('TH-export-ask (B7): a title, an X, Esc and a click outside close it; THEME overlay', () => {
    const d = read('components/RightPanel/LayoutCheckPanel.jsx')
    const dlg = d.slice(d.indexOf('export function ExportCheckDialog'))
    expect(dlg).toMatch(/id="export-ask-title"[^>]*>Export with errors</)
    expect(dlg).toMatch(/aria-label="Close" title="Close \(Esc\)" onClick=\{close\}/)
    expect(dlg).toMatch(/if \(e\.key === 'Escape'\) \{ e\.stopPropagation\(\); close\(\) \}/)
    expect(dlg).toMatch(/onMouseDown=\{e => \{ if \(e\.target === e\.currentTarget\) close\(\) \}\}/)
    expect(dlg).toMatch(/background: 'var\(--overlay\)'/)
    expect(dlg).toMatch(/background: SX\.panel, border: 'none', borderRadius: SPACE\.popupRadius, boxShadow: SHADOW\.float/)   // (style-pass: was var(--paper), 1px var(--line), radius 2)
  })

  it('TH-menu (B8): the top-bar menu is a menu — roles, focus on open, arrow keys / Home / End', () => {
    const t = read('components/Toolbar/TopBar.jsx')
    // Studio: the menu is the layout menu, opened from the project name in the top-left island
    expect(t).toMatch(/<div role="menu" aria-label="Layout menu" ref=\{menuBox\} onKeyDown=\{onMenuKey\}/)
    expect(read('studio/StudioFrame.jsx')).toMatch(/aria-haspopup="menu" aria-expanded=\{menu\} aria-label="Layout menu"/)
    expect(t).toMatch(/role="menuitem" tabIndex=\{-1\}/)
    expect(t).toMatch(/role: 'menuitemradio', 'aria-checked': !!active/)
    expect(t).toMatch(/role="menuitemcheckbox" aria-checked=\{on\}/)
    expect(t).toMatch(/<div role="group" aria-label=\{label\}/)
    expect(t).toMatch(/\['ArrowDown', 'ArrowUp', 'Home', 'End'\]/)
    expect(t).toMatch(/useEffect\(\(\) => \{ menuItems\(\)\[0\]\?\.focus\(\) \}, \[\]\)/)
  })

  it('TH-export-window (B9): its chrome is PJS, pine primary, white secondary, radius 2, Lucide Printer and X; the drawing is untouched', () => {
    const p = read('export/pdfExport.js')
    expect(/🖨|✕ Close|#f0b429|font-family: Arial/.test(p.slice(p.indexOf('<style>'), p.indexOf('</body>')))).toBe(false)
    // (style-pass — was the literals #14392B / #FFFFFF in the file) the same values from theme/style.js
    expect(p).toMatch(/\.btn-primary \{ background: \$\{PLAN_KEPT\.color\.pineDark\}; color: \$\{C\.white\};/)
    expect(p).toMatch(/border-radius: 2px;/)
    expect(p).toMatch(/font-family: 'Plus Jakarta Sans'/)
    // the buttons' glyphs: the icon set's Close and Export (STUDIO.md §9), in the button's text colour
    expect(p).toMatch(/const ICON_X = icon\('Close'\), ICON_PRINTER = icon\('Export'\)/)
    expect(/lucide-react/.test(p)).toBe(false)
    expect(p).toMatch(/\$\{ICON_PRINTER\}Print \/ Save as PDF/)
    // the drawing keeps its own type: the plan's sheet text in Arial, the zone label a plain sans
    expect(p).toMatch(/font-family="Arial, sans-serif" fill="\$\{PLAN_KEPT\.color\.print111\}">SCALE \(FEET\)/)   // (style-pass — was fill="#111"; the same value from theme/style.js)
    expect(p).toMatch(/font-family="sans-serif" font-weight="\$\{PLAN_KEPT\.weight\.semibold\}"/)   // (style-pass — was font-weight="600"; the same value from theme/style.js)
  })
})
