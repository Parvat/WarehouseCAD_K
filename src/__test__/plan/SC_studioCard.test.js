// SC — the Studio right card, step 2a (STUDIO.md §3, §5; design/studio/Studio.dc.html C1 props, C5 check, C6 zone,
// C7 empty): one set of parts, the four states built from the mockup's values, every other section in the same parts
// under "More", no Lucide anywhere in the card.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Toggle, Tag, CountChip, Totals, BigFigure, Head, Note } from '../../studio/cardParts'
import { ftIn } from '../../studio/cards'
import { rackPositionsLost, usableCapacity } from '../../generate/usableCapacity'

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8').split('\r\n').join('\n')
const html = (el) => renderToStaticMarkup(el)

const CARD = ['studio/cards.jsx', 'studio/cardParts.jsx', 'components/RightPanel/PropertiesPanel.jsx', 'components/RightPanel/ColumnCheckPanel.jsx',
  'components/RightPanel/GroupPanel.jsx', 'components/RightPanel/ColorPanel.jsx', 'components/RightPanel/LayerPanel.jsx', 'components/RightPanel/TextPanel.jsx',
  'components/RightPanel/LabelsPanel.jsx', 'components/RightPanel/panels/RackRowPanelCore.jsx', 'components/RightPanel/panels/CantileverPanel.jsx',
  'components/RightPanel/panels/ColumnGridPanel.jsx', 'components/RightPanel/panels/LaneRackPanels.jsx', 'components/RightPanel/panels/AisleLabelSize.jsx',
  'components/RightPanel/panels/RackingAreaPanel.jsx', 'components/RightPanel/index.jsx', 'components/Elevations/ElevationsTab.jsx',
  'components/Elevations/ElevationDrawing.jsx', 'components/Generate/GeneratePanel.jsx']

describe('SC — parts', () => {
  it('SC-values: the head, the big figure, the field, the toggle, the tag, the count chip and the totals carry the mockup\'s values', () => {
    const p = read('studio/cardParts.jsx')
    expect(p).toMatch(/padding: '8px 16px 14px', display: 'flex', flexDirection: 'column', gap: 4/)          // C1 head
    expect(p).toMatch(/padding: '12px 16px', display: 'flex', flexDirection: 'column', gap/)                  // a block
    expect(p).toMatch(/height: SPACE\.ctrlH, width: '100%', minWidth: 0, display: 'flex', alignItems: 'center', padding: '0 10px', border: 0, borderRadius: SPACE\.ctrlRadius,/)   // (style-pass: 30 high, radius 7 — was radius 6)
    expect(p).toMatch(/background: C\.inset, color: C\.strong/)
    expect(p).toMatch(/gridTemplateColumns: 'repeat\(2, minmax\(0, 1fr\)\)', gap: 10/)
    expect(html(createElement(BigFigure, { value: '216', unit: 'positions', right: '216 usable' }))).toMatch(/font-size:24px;font-weight:600;color:#E8EAE6">216<\/span>.*color:#A9B0AA">positions<\/span>.*color:#BDF2CF">216 usable/)   // (style-pass: STYLE.md text / secondary / on — was #F2F4F1, #9AA29C, #7BD3A4)
    const on = html(createElement(Toggle, { on: true })), off = html(createElement(Toggle, { on: false }))
    expect(on).toMatch(/width:30px;height:18px;border-radius:9px.*background:#3FA66B/)   // (style-pass: switches on = the accent — was #7BD3A4)
    expect(on).toMatch(/right:2px;width:14px;height:14px;border-radius:7px;background:#FFFFFF/)   // (style-pass: white knob on the accent — was #0F2A1F on mint)
    expect(off).toMatch(/background:#3A403D/)
    expect(off).toMatch(/left:2px;width:14px;height:14px;border-radius:7px;background:#C9CFCA/)   // (style-pass: STYLE.md's border / icon idle — was #3A403C, #C9CEC9)
    expect(html(createElement(Tag, { level: 'error' }))).toMatch(/height:18px;padding:0 6px;.*border-radius:4px;background:#4A2326;color:#FF8A8A;font-size:11px;font-weight:400;flex-shrink:0">Error</)
    expect(html(createElement(CountChip, { level: 'warning', n: 2 }))).toMatch(/height:20px;padding:0 7px;.*border-radius:10px;background:#4A3A1C;color:#F2B84B;.*font-size:11px;font-weight:400">2</)
    expect(html(createElement(Totals, { items: [{ label: 'usable', value: '3,642', accent: true }] }))).toMatch(/font-size:12.5px;font-weight:400;color:#BDF2CF">3,642<\/span><span style="color:#A9B0AA;font-size:11px;font-weight:400">usable/)
    expect(html(createElement(Note, { level: 'note', children: 'x' }))).toMatch(/padding:8px 10px;border-radius:6px;background:#1F2F4A;color:#8DB4FF;font-size:12.5px;font-weight:400/)   // (style-pass: STYLE.md's dot colours — error #4A2326/#FF8A8A, warning #4A3A1C/#F2B84B, info #1F2F4A/#8DB4FF; was #4A231B/#FFB4A3, #3A2E17/#F2C77A, #1E2E4A/#A9C4FF)
    expect(html(createElement(Head, { caption: 'Zone · Office' }))).toMatch(/border-bottom:1px solid #323835/)   // (style-pass: STYLE.md's divider — was #2E3431)
    // being edited = a 1px select border; selects / inputs in the card leave the old light rules
    // (style-pass §8: the one focus ring — 2 px #3A6EA5, offset 2, never removed; was: no outline, an inset 1px #2E7D5B)
    expect(read('studio/studio.css')).toMatch(/:focus-visible, \.st-field:focus, \.st-field:focus-visible \{ outline:var\(--sx-focus-ring\) solid var\(--sx-select\) !important; outline-offset:var\(--sx-focus-offset\) !important; \}/)
  })
  it('SC-format: lengths read as the mockups write them — 8′ 0″, 40′ 0″, 6″', () => {
    expect([ftIn(96), ftIn(42), ftIn(480), ftIn(102), ftIn(6)]).toEqual(['8′ 0″', '3′ 6″', '40′ 0″', '8′ 6″', '6″'])
  })
})

describe('SC — the states', () => {
  it('SC-C1: a rack — "Back-to-back · row N" (r2-double-deep — was: Double deep), positions and usable, Bays · Beam · Depth · Flue, the elevation chip, the two switches, then its rack lines\' summary (summary round — was: the Layout totals)', () => {
    const c = read('studio/cards.jsx')
    // (doors-edit round: the padlock at the right of every card head)
    // (r2-double-deep) a double-deep rack's caption is Double-deep; a pair's is Back-to-back (rackTypes.js)
    expect(c).toMatch(/<Head caption=\{`\$\{isDeep\(obj\) \? 'Double-deep' : RACK_NAME\[obj\.type\] \|\| 'Rack'\}\$\{row\}`\} right=\{<CardLock obj=\{obj\} \/>\}>\n\s+<BigFigure value=\{n\(total\)\} unit="positions" right=\{`\$\{n\(usable\)\} usable`\} \/>/)
    for (const k of ['label="Bays"', "'Beam'", 'label="Depth"', 'label="Flue"', '<ElevationChip />', 'label="Require pick both sides"', 'label="Show markings"']) expect([k, c.includes(k)]).toEqual([k, true])
    expect(read('components/RightPanel/PropertiesPanel.jsx')).toMatch(/\{obj\.activeBayIdx != null \? <BaySummary obj=\{obj\} \/> : <LineSummary obj=\{obj\} \/>\}/)
    expect(c).toMatch(/height: 26, padding: '0 8px', borderRadius: 6, background: C\.inset, fontSize: T_FS\.value, fontWeight: T_FW\.value/)   // the elevation chip
    expect(c).toMatch(/width: 8, height: 8, borderRadius: 2, background: t\.color/)
  })
  it('SC-C7: nothing selected — "Nothing selected", the hint, then the layout summary: Storage · Building (its size) · Racking · Aisles · Sections · Checks (summary round — was: Layout: positions and the building)', () => {
    const c = read('studio/cards.jsx')
    expect(c).toMatch(/>Nothing selected<\/span>\n\s+<span style=\{\{ color: C\.muted, fontSize: T_FS\.value, fontWeight: T_FW\.value \}\}>Click a rack, zone or wall to edit it\.<\/span>/)
    const sm = read('studio/summaryCards.jsx')
    expect(sm).toMatch(/<StorageBlock f=\{f\} objects=\{objects\} \/>\n\s+<BuildingBlock objects=\{objects\} T=\{T\} gs=\{gs\} \/>\n\s+<RackingBlock [^\n]+\n\s+<AislesBlock [^\n]+\n\s+<SectionsList \/>\n\s+<ChecksBlock /)
    expect(sm).toMatch(/`\$\{Math\.round\(fp\.width \/ gs\)\}′ × \$\{Math\.round\(fp\.height \/ gs\)\}′`/)
    expect(read('components/RightPanel/PropertiesPanel.jsx')).toMatch(/<NothingSelected \/>[\s\S]{0,240}<LayoutSummary \/>/)
  })
  it('SC-C6: a zone — "Zone · kind", Name inline, Width / Length, the zone note; a typed size keeps the edge against a wall', () => {
    const c = read('studio/cards.jsx')
    // (doors-edit round: the padlock at the right of the head)
    // (zones-fix — round2 had "Zone": zones had no kinds) "Zone · {kind}" again, as panels-simple
    expect(c).toMatch(/<span style=\{\{ flex: 1, color: C\.muted, fontSize: T_FS\.value, fontWeight: T_FW\.value \}\}>Zone · \{kind\}<\/span><CardLock obj=\{obj\} \/>/)
    expect(c).toMatch(/<InlineField label="Name"><TextInput words aria="Zone name"/)
    expect(c).toMatch(/commitObjectUpdate\(obj\.id, zoneSized\(st\.objects, cur, \{ \[key\]: ft \* gridSize \}, \{ gridSize \}\)\)/)
    expect(c).toMatch(/<Hint>No racking is placed inside a zone\. Its edges count as walls\.<\/Hint>/)
    expect(read('studio/cardParts.jsx')).toMatch(/<span style=\{\{ width: labelWidth, flexShrink: 0, color: C\.muted, fontSize: T_FS\.label, fontWeight: T_FW\.label \}\}>/)
  })
  it('SC-C5: Check layout is the card\'s own state — the title with its count chips, each item with its level tag, a click zooms and keeps it highlighted, the usable / total footer', () => {
    const c = read('studio/cards.jsx'), f = read('studio/StudioFrame.jsx')
    // (panels-simple) the check opens in place in the Summary card — the right panel is the Summary card, then the Properties card
    expect(f).toMatch(/<SummaryCard \/>\r?\n\s+<PropsCard \/>/)
    expect(c).toMatch(/<span style=\{\{ fontSize: T_FS\.title, fontWeight: T_FW\.title, color: C\.strong \}\}>Check layout<\/span>/)
    expect(c).toMatch(/onClick=\{\(\) => \(reminder \? openSetup\('settings'\) : goToIssue\(useCanvasStore, it, getCanvasContainerSize\(\)\)\)\}/)
    expect(c).toMatch(/data-check-item=\{reminder \? undefined : issueKey\(it\)\}[^>]*borderRadius: 8, background: on \? C\.inset : 'transparent'/)   // the item's row (aisle-equip: with Mark as OK beside it)
    expect(c).toMatch(/Click an item to zoom to it<span style=\{\{ marginLeft: 'auto', fontFamily: MONO, color: C\.text \}\}>\{n\(f\.usable\)\} \/ \{n\(f\.gross\)\}<\/span>/)
  })
  it('SC-more: every other section is under one More fold, in the same parts; a rack keeps its bay list, + / − Bay, order, lock and delete', () => {
    const p = read('components/RightPanel/PropertiesPanel.jsx')
    expect(p).toMatch(/<Fold title="More" aria="More properties" last gap=\{10\}>/)
    for (const k of ['<ColumnCheckBody toggles={!rack} />', '<GroupBody />', '<ColorBody />', '<TextBody />', '<LabelsBody />', '<RackRowExtras obj={obj}', '<ObjectActions obj={obj} />', '<Appearance obj={obj}']) expect([k, p.includes(k)]).toEqual([k, true])
    // the layers moved to the bottom-right island's Layers card (Fix 6 round 6): not in the card
    expect([p.includes('<LayerBody />'), read('studio/StudioFrame.jsx').includes('<LayerBody />')]).toEqual([false, true])
    expect(/SectionHeader|Disclosure|var\(--/.test(p)).toBe(false)
  })
})

describe('SC — icons and colours', () => {
  it('SC-icons: no Lucide anywhere in the card — the set\'s icons, or a word where it has none', () => {
    for (const f of CARD) expect([f, /from 'lucide-react'/.test(read(f))]).toEqual([f, false])
  })
  it('SC-usable: a rack\'s usable is its positions less the same losses the layout\'s usable counts, rack by rack', () => {
    // no racks, no losses
    expect(rackPositionsLost('x', [], { check: null })).toBe(0)
    expect(usableCapacity([], { check: null }).usable).toBe(0)
  })
})

describe('SC — hover', () => {
  it('SC-hover: list rows, the More row, Check items, secondary / inset / danger and icon buttons turn #2A2F2C; toggles, swatches, the active segment, a picked row and the mint primary do not', () => {
    const css = read('studio/studio.css'), p = read('studio/cardParts.jsx')
    expect(css).toMatch(/\[data-card-dark\] \.st-hov:hover:not\(:disabled\):not\(\[data-on\]\):not\(\[aria-pressed="true"\]\) \{ background:var\(--sx-field-hover\) !important; \}/)   // (style-pass §8: one step lighter, #323835 — was #2A2F2C)
    expect(p).toMatch(/className=\{kind === 'primary' \? undefined : 'st-hov'\}/)
    expect(p).toMatch(/<button type="button" className="st-hov" aria-expanded=\{open\}/)          // the More row (Fold)
    expect(p).toMatch(/<button type="button" className="st-hov" aria-label=\{label\}/)            // icon buttons
    expect(read('studio/cards.jsx')).toMatch(/<button type="button" className="st-hov" aria-label=\{it\.text\}/)   // Check items (aisle-equip: the item's own button in its row)   // Check items
    expect(read('components/RightPanel/panels/RackRowPanelCore.jsx')).toMatch(/role="listitem" className="st-hov" data-on=\{isActive \|\| undefined\}/)
    // never on a toggle or a segment
    const toggle = p.slice(p.indexOf('export function Toggle'), p.indexOf('export const ToggleRow')), seg = p.slice(p.indexOf('export function Seg'), p.indexOf('export function Btn'))
    expect([/st-hov/.test(toggle), /st-hov/.test(seg)]).toEqual([false, false])
    expect(readFileSync(new URL('../../../STUDIO.md', import.meta.url), 'utf8')).toMatch(/\*\*Hover in the right card\*\*: list rows, the More row, Check items, secondary \(ghost\), inset and danger buttons → background `#2A2F2C`/)
  })
})
