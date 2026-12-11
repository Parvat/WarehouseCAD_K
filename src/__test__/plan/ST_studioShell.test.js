// ST — the Studio frame, step 1 (STUDIO.md §1, §5, §9; design/studio/Studio.dc.html screen C1): the canvas fills the
// window and the islands float on it with the mockup's values; every icon comes from design/studio/Icons.dc.html
// (src/studio/iconData.js, generated); no Lucide or line icons in the frame.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { TOOLS, RAIL } from '../../studio/iconData'

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8').split('\r\n').join('\n')
const FRAME = ['studio/StudioFrame.jsx', 'studio/StudioTools.jsx', 'studio/RailActions.jsx', 'studio/Icon.jsx', 'App.jsx', 'components/Toolbar/TopBar.jsx', 'canvas2/Canvas2.jsx']

describe('ST — the frame', () => {
  it('ST-islands: top-left, top-right, rail, flyout, right card, tool pill, bottom-left, bottom-right at the mockup\'s places and sizes', () => {
    const f = read('studio/StudioFrame.jsx'), t = read('studio/StudioTools.jsx'), css = read('studio/studio.css')
    expect(f).toMatch(/data-island="top-left" style=\{\{ left: 16, top: 16, height: 44, gap: 10, padding: '0 12px 0 14px' \}\}/)
    // (round2) the top-right bar is gone; (zones-fix) Generate and Export at the foot of the rail, under a divider — no
    // left-actions island (was: just above the bottom-left bar)
    expect(/data-island="top-right"/.test(f)).toBe(false)
    expect(/data-island="left-actions"/.test(f)).toBe(false)
    expect(t).toMatch(/<span style=\{\{ width: 24, height: 1, background: '#3A403C', margin: '4px 0' \}\} \/>\n\s+<RailActions \/>\n\s+<\/div>/)
    expect(f).toMatch(/export const PANEL_TOP = 16/)   // (round2: the panel from the top — was: top 76)
    expect(f).toMatch(/right: 16, top: PANEL_TOP, width: PANEL_W, maxHeight,/)   // (panels-simple: 240 wide — was: the 300 card)
    expect(f).toMatch(/const maxHeight = tallyH \? `calc\(100vh - \$\{PANEL_TOP \+ TALLY_BOTTOM \+ tallyH \+ TALLY_ISLAND_GAP \+ ISLAND_H \+ TALLY_CARD_GAP\}px\)` : 'calc\(100vh - 84px\)'/)   // (ui-polish-4: 12px above the bottom-right island on the open Tally drawer; round2: from the top, 8px above the bar — was: 76 and 152px)
    expect(f).toMatch(/data-island="bottom-left" style=\{\{ left: 16, bottom: 'calc\(20px \+ var\(--tally-lift, 0px\)\)', height: 40, gap: 2, padding: '0 4px' \}\}/)   // (tally round: above the open Tally drawer — was: bottom: 20)
    expect(f).toMatch(/data-island="bottom-right" style=\{\{ right: 16, bottom: 'calc\(20px \+ var\(--tally-island-lift, 0px\)\)', width: PANEL_W, height: 40, gap: 2, padding: '0 4px', justifyContent: 'space-between' \}\}/)   // (round2: exactly the panel's width)
    expect(t).toMatch(/data-island="rail" style=\{\{ left: 16, top: 76, width: 48, flexDirection: 'column', gap: 4, padding: '6px 0' \}\}/)
    expect(t).toMatch(/style=\{\{ left: 72, top: 76, width: 232, flexDirection: 'column', alignItems: 'stretch', padding: 6/)
    expect(t).toMatch(/style=\{\{ left: '50%', bottom: 'calc\(20px \+ var\(--tally-lift, 0px\)\)', transform: 'translateX\(-50%\)', gap: 2, padding: 5 \}\}/)   // (tally round — was: bottom: 20)
    // islands and pill: the mockup's surface, line, radius and shadow
    expect(css).toMatch(/\.st-island \{[\s\S]*?background:#1F2321; border:1px solid #323835; border-radius:10px; box-shadow:0 8px 24px rgba\(15,18,16,\.18\);/)
    expect(css).toMatch(/\.st-pill \{[\s\S]*?background:#1F2321; border:1px solid #323835; border-radius:12px; box-shadow:0 10px 28px rgba\(15,18,16,\.22\);/)
    // (panels-simple) no tabs: the Summary card, then the Properties card
    expect(/role="tablist"/.test(f)).toBe(false)
    expect(f).toMatch(/<SummaryCard \/>\r?\n\s+<PropsCard \/>/)
  })
  it('ST-canvas: the canvas fills the window on the ground colour with the 20px dot grid; the old top bar, library panel and right panel frame are gone', () => {
    const c2 = read('canvas2/Canvas2.jsx'), app = read('App.jsx')
    expect(c2).toMatch(/style=\{\{ background: '#F4F3EF', cursor: effectiveCursor \}\}/)
    expect(c2).toMatch(/backgroundImage: 'radial-gradient\(#D9D6CC 1px, transparent 1\.2px\)', backgroundSize: '20px 20px'/)
    expect(/<TopBar|<RightPanel|<GeneratePanel|Back to hub/.test(app)).toBe(false)
    expect(app).toMatch(/<FloatingToolbar studio \/>/)
    expect(app).toMatch(/import '\.\/studio\/studio\.css'/)
  })
  it('ST-labels: Generate on an empty plan, Regenerate once racks exist; Check carries the count chip; Export is the mint primary', () => {
    const f = read('studio/StudioFrame.jsx'), ra = read('studio/RailActions.jsx')   // (zones-fix: Generate and Export in the rail)
    expect(ra).toMatch(/const genLabel = hasRacks \? 'Regenerate' : 'Generate'/)
    expect(f).toMatch(/<span data-check-dots[^>]*><Dots p=\{all\} onDot=\{onDot\} \/><\/span>/)   // (panels-simple: the Summary card's dots, the whole layout — was: one count chip)
    expect(ra).toMatch(/background: '#7BD3A4', color: '#0F2A1F', fontSize: T_FS\.button, fontWeight: T_FW\.button \}\}>Export</)
  })
  it('ST-scrollbars: one global scrollbar style — thin, 8px, the mockup\'s thumb and border; no other scrollbar rule', () => {
    const css = read('studio/studio.css'), idx = read('index.css')
    expect(css).toMatch(/\* \{ scrollbar-width:thin; scrollbar-color:#3A403C transparent; \}/)
    expect(css).toMatch(/::-webkit-scrollbar \{ width:8px; height:8px; \}/)
    expect(css).toMatch(/::-webkit-scrollbar-thumb \{ background:#3A403C; border-radius:4px; border:2px solid #1F2321; \}/)
    expect(css).toMatch(/::-webkit-scrollbar-thumb:hover \{ background:#4A514D; \}/)
    expect(/::-webkit-scrollbar/.test(idx)).toBe(false)
  })
  it('ST-icons: every frame icon is the set\'s (iconData, generated from Icons.dc.html); no Lucide in the frame', () => {
    for (const f of FRAME) expect([f, /from 'lucide-react'/.test(read(f))]).toEqual([f, false])
    expect(read('studio/iconData.js')).toMatch(/^\/\/ GENERATED by scripts\/studio-icons\.mjs/)
    for (const n of ['Select', 'Pan', 'Fill racking', 'Row group', 'Split', 'Measure', 'Undo', 'Redo', 'Generate', 'Settings', 'Full screen']) expect([n, !!TOOLS[n]?.idle && !!TOOLS[n]?.active]).toEqual([n, true])
    for (const n of ['Floor plans', 'Racking', 'Ops', 'Structural', 'Safety', 'Zones', 'Blocks']) expect([n, !!RAIL[n]]).toEqual([n, true])
    // box style: solid shapes, crisp edges on rects
    expect(RAIL.Racking.body).toMatch(/shape-rendering="crispEdges"/)
  })
  it('ST-hover: island buttons hover the inset fill, an active one #355A47 — not the mint primary, the selected tab, the card content or the pen options', () => {
    const css = read('studio/studio.css')
    // the idle rule leaves pressed buttons out — its :not() chain outranks the active rule otherwise
    expect(css).toMatch(/\.st-island button:not\(:disabled\):not\(\.st-primary\):not\(\.st-ghost\):not\(\[aria-selected="true"\]\):not\(\[aria-pressed="true"\]\):not\(\[data-card-body\] \*\):not\(\[data-card-dark\] \*\):hover,\n\.st-pill button:not\(:disabled\):not\(\.st-primary\):not\(\.st-ghost\):not\(\[aria-pressed="true"\]\):not\(\[data-pen-options\] \*\):hover \{ background:#2A2F2C !important; \}/)
    expect(css).toMatch(/\[aria-pressed="true"\]:not\(:disabled\):not\(\[data-pen-options\] \*\):hover \{ background:#355A47 !important; \}/)
    expect(read('studio/RailActions.jsx')).toMatch(/className="st-primary" title="Export PDF"/)   // (zones-fix — was StudioFrame.jsx)
  })
  it('ST-keys: F Fill racking, G Row group, S Split, M Measure (and V P L T) — the keyboard and the tool hints agree; STUDIO.md §5 lists them', () => {
    const kb = read('hooks/useKeyboardShortcuts.js'), ft = read('components/LeftPanel/FloatingToolbar.jsx')
    expect(kb).toMatch(/if \(e\.key\.toLowerCase\(\) === 'm'\) \{ toggleMeasure\(useCanvasStore\); return \}/)
    expect(kb).toMatch(/'f': FILL_TOOL,\n\s+'g': ROW_GROUP_TOOL,\n\s+'s': SPLIT_TOOL,/)
    expect(/MULTI_SELECT/.test(kb)).toBe(false)
    for (const [id, k] of [['fill', 'F'], ['rowgroup', 'G'], ['split', 'S'], ['select', 'V'], ['pan', 'P']]) expect([id, ft.split('\n').some(l => l.includes(`tool('${id}'`) && new RegExp(`tool\\('${id}'[^)]*\\)?[^)]*keyName:'${k}'`).test(l))]).toEqual([id, true])
    expect(ft).toMatch(/icon:'Measure', keyName:'M'/)
    // (d1-final) Text left the pill (the rail's Draw flyout has it); its key T stays — and L, R, C
    for (const k of ["'t': TOOLS.TEXT", "'l': TOOLS.LINE", "'r': TOOLS.SQUARE", "'c': TOOLS.CIRCLE"]) expect([k, kb.includes(k)]).toEqual([k, true])
    expect(readFileSync(new URL('../../../STUDIO.md', import.meta.url), 'utf8')).toMatch(/V Select · P Pan · F Fill racking · G Row group · S Split · M Measure · L Line · T Text/)
  })
})
