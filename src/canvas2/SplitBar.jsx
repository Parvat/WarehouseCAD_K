import { HOME_TOOL } from '../utils/homeTool'
import { useCanvasStore } from '../store/useCanvasStore'
import { TOOLS } from '../constants'
import { SPLIT_TOOL, useSplit } from '../utils/splitTool'
import { Icon } from '../studio/Icon'
import { B, MONO, modePill, Sep, CloseBtn, barBtn, btnClass } from '../studio/barParts'
import { T_FS, T_FW } from '../studio/type.js'

/* Split's mode bar (STUDIO.md §1; design/studio/Studio.dc.html C9), top 76, while the Split tool is on: its icon and
   name, what to do, "Esc to finish", ✕ — the same as Esc (utils/splitTool.js): the cut's hover goes, back to Select.
   After a cut the piece follows the mouse as a placement (its own notice, RowGroupBar.jsx). */
export function SplitBar() {
  const tool = useCanvasStore(s => s.activeTool)
  if (tool !== SPLIT_TOOL) return null
  const close = () => { useSplit.setState({ hover: null }); useCanvasStore.getState().setActiveTool(HOME_TOOL) }
  return (
    <div role="toolbar" aria-label="Split" data-mode-bar="split" className="st-pill" style={modePill}>
      <Icon name="Split" active />
      <span style={{ fontSize: T_FS.title, fontWeight: T_FW.title, color: B.strong }}>Split</span>
      <span style={{ color: B.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>Click a row where to cut · drag the piece away</span>
      <Sep />
      <span style={{ color: B.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}><span style={{ fontFamily: MONO, color: B.text }}>Esc</span> to finish</span>
      <Sep />
      <button type="button" aria-label="Done" title="Done (Esc)" onClick={close} className={btnClass(true)} style={barBtn(true)}>Done</button>
      <CloseBtn label="Close Split" title="Done (Esc)" onClick={close} />
    </div>
  )
}
