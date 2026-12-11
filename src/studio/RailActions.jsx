import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { generateBlocked } from '../utils/sectionEdit'
import { regenBuilding } from '../generate/regenerate'
import { exportWithCheck } from '../utils/layoutCheck'
import { ExportCheckDialog } from '../components/RightPanel/LayoutCheckPanel'
import { useViewPrefs } from './viewPrefs'
import { Icon } from './Icon'
import { T_FS, T_FW } from './type.js'
import { C as SX, SHADOW } from '../theme/style.js'

/* (zones-fix) Generate / Regenerate and Export: the foot of the left tool bar (the rail), under a divider — was the
   floating `left-actions` island above the bottom-left bar (round2), before that the top-right bar. The rail is 48 wide:
   Generate keeps its icon (the green Generate glyph) as a 36×36 rail button, its name — Generate on an empty plan,
   Regenerate when racks exist (STUDIO.md §7) — in the tool pill's green hover hint, to its right; Export keeps its green
   primary button with its word at the button text size (44 wide: the rail's 48 less 2 px each side). */

const RACK = /^rack_/

/* the hover hint to the right of a rail button: the tool pill's hint (green, white text) */
function RailHint({ label }) {
  return (
    <span role="tooltip" style={{ position: 'absolute', left: 'calc(100% + 10px)', top: '50%', transform: 'translateY(-50%)', height: 26, padding: '0 10px', display: 'flex', alignItems: 'center', borderRadius: 13, background: SX.accent, color: SX.white, fontSize: T_FS.value, fontWeight: T_FW.value, whiteSpace: 'nowrap', boxShadow: SHADOW.float, pointerEvents: 'none', zIndex: 5 }}>
      {label}
    </span>
  )
}

export function RailActions() {
  const { exportAsPDF, hasRacks } = useCanvasStore(useShallow(s => ({ exportAsPDF: s.exportAsPDF, hasRacks: s.objects.some(o => RACK.test(o.type || '')) })))
  // 2 or more sections in the building: Generate is off — each section is filled with Fill racking (STUDIO.md §7a Sections)
  const blocked = useCanvasStore(s => generateBlocked(s.objects, regenBuilding(s.objects, s.selectedIds)))
  const card = useViewPrefs(s => s.card)
  const [hover, setHover] = useState(false)
  const genLabel = hasRacks ? 'Regenerate' : 'Generate'
  const on = card === 'generate'
  return (
    <div data-rail-actions style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <div style={{ position: 'relative', display: 'flex' }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        <button type="button" aria-label={genLabel} aria-pressed={on} disabled={!!blocked} title={blocked || undefined}
          onClick={() => useViewPrefs.getState().setCard(on ? 'tabs' : 'generate')}
          style={{ width: 36, height: 36, border: 0, borderRadius: 6, background: on ? SX.onBg : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
          <Icon name="Generate" active />
        </button>
        {hover && !blocked && <RailHint label={genLabel} />}
      </div>
      <ExportCheckDialog onExport={exportAsPDF} />
      <button type="button" className="st-primary" title="Export PDF" onClick={() => exportWithCheck(useCanvasStore, exportAsPDF)}
        style={{ width: 44, height: 32, padding: 0, border: 0, borderRadius: 6, background: SX.accent, color: SX.panel, fontSize: T_FS.button, fontWeight: T_FW.button }}>Export</button>
    </div>
  )
}
