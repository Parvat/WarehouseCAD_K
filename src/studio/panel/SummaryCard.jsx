import { useEffect, useMemo, useRef, useState } from 'react'
import { useCanvasStore } from '../../store/useCanvasStore'
import { useSettledStore } from '../../canvas2/settled'
import { useSummaryBase, showLostRacks } from '../summaryCards'
import { panelScope, scopeProblems } from '../../utils/panelScope'
import { checkLayout, shownCheck, useLayoutCheck, issueKey as checkKey, markCheckItem } from '../../utils/layoutCheck'
/* a reminder (a note) has no ids: its key from its kind and text — layoutCheck's issueKey needs ids */
const issueKey = (it) => (Array.isArray(it?.ids) ? checkKey(it) : (it?.kind || 'note') + ':' + (it?.text || ''))
import { walkwayInNow } from '../../utils/zoneCheck'
import { openSetup } from '../../utils/project'
import { doFix } from '../../utils/checkWords'
import { slideOffColumn } from '../../utils/slideOffColumn'
import { useRowGroup } from '../../utils/rowGroupTool'
import { RulesSwitch } from '../RulesSwitch'
import { usePanel, openList, flashIssue, selectIssue, goBack, clearFlash } from './panelState'
import { Card, P, FONT, Btn } from './parts'
import { Toggle } from '../cardParts'
import { useShallow } from 'zustand/react/shallow'
import { SectionsList } from '../sectionCards'
import { T_FS, T_FW } from '../type.js'
import { C as SX, LINE_W } from '../../theme/style.js'

/* (panels-simple) The Summary card — always shown, at the top of the right panel (design/checks.png, checks-open.png;
   full.png's titles): what the card counts (Layout / Building 1 / R2–R3 / Bay 29 / Selection) and its grey subtitle; the
   big number, its usable pallet positions, and the grey line under it; nothing selected, one line per building and
   Racks · bays · levels; CHECKS — a red dot for its errors, amber its warnings, blue its notes (the numbers inside; none:
   All clear in green), Open; BOM, full width. Open unfolds the problem list right here (no tab, no panel swap; the
   Properties card stays below; the selection is not touched): a line hovered or clicked zooms the plan to it and flashes
   it 1.5 s; double-clicked, it selects what to fix and "Back to <name>" comes at the top. Close or Esc folds it and puts
   the view back. A dot opens the list of its colour.
   (round2) The CHECKS row left the card: the list opens in the Checks popup over the plan from Check in the bottom-right
   bar (ChecksPopup, below; StudioFrame.jsx) — the dots ride on that button. BOM and Elevations share one row. */

const LV = {
  error: { bg: SX.errorDotBg, fg: SX.errorDotText, word: 'error' },
  warning: { bg: SX.warnDotBg, fg: SX.warnDotText, word: 'warning' },
  note: { bg: SX.infoDotBg, fg: SX.infoDotText, word: 'note' },
}
const n = (v) => (v ?? 0).toLocaleString('en-US')
const plural = (k, w) => `${n(k)} ${w}${k === 1 ? '' : 's'}`
const split = (text) => { const t = String(text || ''); const i = t.indexOf(' — '); return i > 0 ? [t.slice(0, i), t.slice(i + 3)] : [t, null] }

function Dot({ level, count, onClick }) {
  const c = LV[level]
  return (
    <button type="button" aria-label={`${plural(count, c.word)} — show them`} data-check-dot={level} title={plural(count, c.word)} onClick={onClick}
      style={{ width: 22, height: 22, borderRadius: 11, border: 0, padding: 0, background: c.bg, color: c.fg, fontSize: T_FS.button, fontWeight: T_FW.button, fontFamily: FONT, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>{count}</button>
  )
}
/** The dots of the problems `p` ({ errors, warnings, notes }), a click on one opening the list of its colour. */
export function Dots({ p, onDot }) {
  return (
    <>
      {p.errors.length > 0 && <Dot level="error" count={p.errors.length} onClick={() => onDot('error')} />}
      {p.warnings.length > 0 && <Dot level="warning" count={p.warnings.length} onClick={() => onDot('warning')} />}
      {p.notes.length > 0 && <Dot level="note" count={p.notes.length} onClick={() => onDot('note')} />}
    </>
  )
}

/** The whole layout's problems now (the same check as Check layout runs; held still while a drag runs). */
export function useLiveProblems() {
  const { objects, T, gs } = useSettledStore((s => ({ objects: s.objects, T: s.elevations, gs: s.gridSize || 40 })))
  const { profile, pickBothSides } = useSummaryBase()
  return useMemo(() => {
    try { return shownCheck(checkLayout(objects, { profile, pickBothSides, walkwayIn: walkwayInNow(), gridSize: gs, elevations: T }), T) }
    catch { return null }
  }, [objects, T, gs, profile, pickBothSides])
}

export function SummaryCard() {
  const { D } = useSummaryBase()
  const st = useSettledStore((s => ({ objects: s.objects, selectedIds: s.selectedIds, activeBaySelection: s.activeBaySelection, elevations: s.elevations, gridSize: s.gridSize, groups: s.groups })))
  const sc = useMemo(() => panelScope(st, D), [st, D])
  const back = usePanel(s => s.back)
  const lostOn = useLayoutCheck(s => s.highlight?.kind === 'lost')
  const lostIds = sc.figures?.lost > 0 && sc.figures.lostRacks?.length ? sc.figures.lostRacks : null
  return (
    <Card aria="Summary" data-summary-kind={sc.kind}>
      {back && (
        <button type="button" data-panel-back onClick={() => goBack(useCanvasStore)} className="st-hov"
          style={{ alignSelf: 'flex-start', margin: '-4px 0 8px -4px', height: 22, padding: '0 4px', border: 0, borderRadius: 4, background: 'transparent', color: P.accent, fontSize: T_FS.value, fontWeight: T_FW.value, fontFamily: FONT, cursor: 'pointer' }}>← Back to {back.name}</button>
      )}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
        <span data-summary-title style={{ flex: 1, minWidth: 0, fontSize: T_FS.title, fontWeight: T_FW.title, color: P.strong, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sc.title}</span>
        {sc.sub && <span data-summary-sub style={{ fontSize: T_FS.value, fontWeight: T_FW.value, color: P.muted, whiteSpace: 'nowrap' }}>{sc.sub}</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6 }}>
        <span data-summary-big style={{ fontSize: T_FS.big, lineHeight: '32px', fontWeight: T_FW.big, color: P.strong, letterSpacing: '-0.01em' }}>{n(sc.big)}</span>
        <span style={{ fontSize: T_FS.value, fontWeight: T_FW.value, color: P.muted }}>positions</span>
      </div>
      {/* (panels-simple fallout) positions lost: the line lights the racks that lose them on the plan; again, it clears
          (the old summary's Lost figure — summaryCards.jsx showLostRacks) */}
      {lostIds
        ? <button type="button" className="st-hov" data-summary-line aria-label={lostOn ? 'Hide lost racks' : 'Show lost racks'} title={lostOn ? 'Hide lost racks' : 'Show lost racks'} onClick={() => showLostRacks(lostIds, st.objects)}
            style={{ alignSelf: 'flex-start', fontSize: T_FS.value, fontWeight: T_FW.value, color: P.muted, marginTop: 2, padding: '0 4px', marginLeft: -4, border: 0, borderRadius: 4, background: 'transparent', fontFamily: FONT, textAlign: 'left', cursor: 'pointer' }}>{sc.line}</button>
        : <span data-summary-line style={{ fontSize: T_FS.value, fontWeight: T_FW.value, color: P.muted, marginTop: 2 }}>{sc.line}</span>}
      {(sc.buildings || sc.totals) && (
        <div data-summary-buildings style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: `${LINE_W.line}px solid ${P.line}`, marginTop: 12, paddingTop: 10 }}>
          {(sc.buildings || []).map(b => (
            <div key={b.name} data-summary-building={b.name} style={{ display: 'flex', fontSize: T_FS.value, fontWeight: T_FW.value }}><span style={{ color: P.text }}>{b.name}</span><span style={{ marginLeft: 'auto', color: P.strong, fontWeight: T_FW.value }}>{n(b.n)}</span></div>
          ))}
          {sc.totals && <div data-summary-totals style={{ display: 'flex', fontSize: T_FS.value, fontWeight: T_FW.value, marginTop: sc.buildings ? 6 : 0 }}><span style={{ color: P.muted }}>{sc.totals.label}</span><span style={{ marginLeft: 'auto', color: P.strong }}>{sc.totals.value}</span></div>}
        </div>
      )}
      {/* (panels-simple fallout) nothing selected, sections drawn: each section's rows and positions, then Unassigned — a
          row hovered lights its section, a click selects it (the Sections list the old Layout summary held) */}
      {sc.kind === 'layout' && <SectionsList style={{ margin: '12px -12px 0', padding: '10px 12px 0', borderBottom: 'none', borderTop: `${LINE_W.line}px solid ${P.line}` }} />}
      {/* (round2) no CHECKS row here — Check in the bottom-right bar is the only place for checks (StudioFrame.jsx); BOM and
          Elevations on one row, two equal buttons; each pressed while its window is open, again closes it (parts.jsx Btn win) */}
      <div data-summary-windows style={{ marginTop: 12, display: 'flex', gap: 8 }}>
        <Btn aria-label="BOM" data-summary-bom win="bom" style={{ flex: 1, height: 30 }}>BOM</Btn>
        {/* the Elevations window with or without a selection (the saved elevations: New, Full edit, Delete, Apply; the rack
            styles) — a rack card's Elevation is the only other way, and a layout of cantilevers, shelving or a mezzanine
            has none */}
        <Btn aria-label="Elevations" data-summary-elevations win="elevation" style={{ flex: 1, height: 30 }}>Elevations</Btn>
      </div>
    </Card>
  )
}

/** (round2) The Checks popup (design/round2-final.png, frame 2) — opened by Check in the bottom-right bar (StudioFrame.jsx):
 *  "Checks", "Rules: <set> ▾" at its right, the Only selected switch (off: the whole layout; on: what is selected as the
 *  switch is turned on — the list keeps it while a problem double-clicked changes the selection), then the list. */
export function ChecksPopup() {
  const { D } = useSummaryBase()
  const st = useSettledStore((s => ({ objects: s.objects, selectedIds: s.selectedIds, activeBaySelection: s.activeBaySelection, elevations: s.elevations, gridSize: s.gridSize, groups: s.groups })))
  const sc = useMemo(() => panelScope(st, D), [st, D])
  const { all, filter } = usePanel(useShallow(s => ({ all: s.all, filter: s.filter })))
  const only = !all
  const setOnly = (on) => openList(useCanvasStore, on ? { filter, scope: sc } : { filter, all: true })
  return (
    <div data-checks-popup style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, fontFamily: FONT, color: P.text }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 24 }}>
        <span style={{ flex: 1, fontSize: T_FS.title, fontWeight: T_FW.title, color: P.strong }}>Checks</span>
        <RulesSwitch />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', minHeight: 24 }}>
        <span style={{ flex: 1, fontSize: T_FS.value, fontWeight: T_FW.value, color: P.muted }}>Only selected</span>
        <Toggle on={only} onClick={() => setOnly(!only)} label="Only selected" />
      </div>
      <ProblemList name={sc.title} />
    </div>
  )
}

/** The problem list, unfolded in the card (design/checks-open.png): a coloured dot, the problem in plain words, where
 *  (row, bay); it scrolls inside after about 6 lines. Each line keeps the check's own actions when it is the one picked:
 *  Fix (one move), Slide off column, Mark as OK. The Rules switch heads it (rules E). */
function ProblemList({ name }) {
  const T = useCanvasStore(s => s.elevations)
  const result = shownCheck(useLayoutCheck(s => s.result), T)
  const { filter, scope, all } = usePanel()
  const hiKey = useLayoutCheck(s => s.highlight?.key)
  const [picked, setPicked] = useState(null)
  const [said, setSaid] = useState({})
  const hover = useRef(null)
  useEffect(() => () => { clearTimeout(hover.current); clearFlash() }, [])
  const p = useMemo(() => scopeProblems(result, all ? null : scope), [result, scope, all])
  if (!result) return null
  const items = [
    ...(filter == null || filter === 'error' ? p.errors.map(it => ({ it, level: 'error' })) : []),
    ...(filter == null || filter === 'warning' ? p.warnings.map(it => ({ it, level: 'warning' })) : []),
    ...(filter == null || filter === 'note' ? p.notes.map(it => ({ it, level: 'note', reminder: true })) : []),
    ...(filter == null ? (result.marked || []).filter(it => all || !scope?.ids || (it.ids || []).some(id => scope.ids.has(id))).map(it => ({ it, level: it.level, marked: true })) : []),
  ]
  const show = (it) => { setPicked(issueKey(it)); flashIssue(useCanvasStore, it) }
  return (
    <div aria-label="Layout check" data-check-list style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <div data-check-scroll style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 6 * 48, overflowY: 'auto', margin: '0 -4px', padding: '0 4px', minWidth: 0 }}>
        {!items.length && <span data-all-clear style={{ color: P.green, fontSize: T_FS.title, fontWeight: T_FW.title, padding: '4px 0' }}>✓ All clear</span>}
        {items.map(({ it, level, reminder, marked }, i) => {
          const [title, rest] = split(it.text)
          // (panels-simple fallout) the fix in words ("Fix: move D1 3′ 10″ left.") is kept under the problem — was lost
          // when the item had a where; the where (row, bay) under it
          const where = it.where && it.where !== title && it.where !== rest ? it.where : null
          const key = issueKey(it), on = picked === key || hiKey === key
          return (
            <div key={key + i} data-check-item={reminder ? undefined : key} data-check-level={level} data-check-marked={marked ? 'true' : undefined}
              style={{ borderRadius: 8, background: on ? P.inset : 'transparent', opacity: marked ? 0.5 : 1, minWidth: 0 }}>
              <button type="button" aria-label={it.text} title={reminder ? 'Open Project settings' : 'Show it on the plan · double-click to select it'}
                onMouseEnter={() => { if (reminder || marked) return; clearTimeout(hover.current); hover.current = setTimeout(() => flashIssue(useCanvasStore, it), 180) }}
                onMouseLeave={() => clearTimeout(hover.current)}
                onClick={() => (reminder ? openSetup('settings') : show(it))}
                onDoubleClick={() => { if (!reminder) selectIssue(useCanvasStore, it, name) }}
                style={{ width: '100%', display: 'flex', alignItems: 'flex-start', gap: 9, padding: '6px 8px', border: 0, borderRadius: 8, background: 'transparent', textAlign: 'left', cursor: 'pointer', color: P.text, fontFamily: FONT, minWidth: 0 }}>
                <span aria-hidden style={{ width: 18, height: 18, borderRadius: 9, flexShrink: 0, background: LV[level]?.bg, color: LV[level]?.fg, fontSize: T_FS.label, fontWeight: T_FW.label, display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>{level === 'note' ? 'i' : '!'}</span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: T_FS.value, fontWeight: T_FW.value, lineHeight: '18px', color: P.strong }}>{title}{marked && <span style={{ fontSize: T_FS.label, fontWeight: T_FW.label, color: P.muted, marginLeft: 6 }}>Marked as OK</span>}</span>
                  {/* what to do about it (its "Fix: …" — the Fix button does it when it is one move; otherwise these words are the
                      only place it is said), under its title; not twice when it is also the where line */}
                  {rest && rest !== where && <span data-check-fix-text data-check-detail style={{ fontSize: T_FS.label, fontWeight: T_FW.label, lineHeight: '15px', color: on ? P.text : P.muted }}>{rest}</span>}
                  {where && <span style={{ fontSize: T_FS.label, fontWeight: T_FW.label, lineHeight: '15px', color: P.muted }}>{where}</span>}
                </span>
              </button>
              {on && !reminder && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: '0 8px 6px 35px' }}>
                  {!marked && it.fixAction && <MiniBtn aria-label={`Fix: ${it.fix}`} data-fix={key} title={`${it.fix} — Ctrl+Z puts it back`} onClick={() => doFix(useCanvasStore, it.fixAction)} strong>Fix</MiniBtn>}
                  {!marked && it.kind === 'upright' && it.ids?.[0] && (
                    <MiniBtn aria-label="Slide off column" data-slide-off={it.ids[0]} title={said[key] || 'Slide this row along its run, the least that clears the column — Ctrl+Z puts it back'}
                      onClick={() => { const r = slideOffColumn(useCanvasStore, it.ids[0], useRowGroup.getState().keys); if (!r.ok) setSaid(s => ({ ...s, [key]: r.reason })) }}>{said[key] || 'Slide off column'}</MiniBtn>
                  )}
                  <MiniBtn aria-label={marked ? 'Undo mark' : 'Mark as OK'} title={marked ? 'Count it again' : 'Accept it: it stays listed, greyed, and no longer counts'} onClick={() => markCheckItem(useCanvasStore, it, !marked)}>{marked ? 'Undo mark' : 'Mark as OK'}</MiniBtn>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
const MiniBtn = ({ children, strong, ...rest }) => (
  <button type="button" className="st-hov" {...rest}
    style={{ height: 22, padding: '0 8px', border: 0, borderRadius: 5, background: strong ? P.on : SX.fieldHover, color: strong ? SX.panel : P.text, fontSize: T_FS.label, fontWeight: T_FW.label, fontFamily: FONT, cursor: 'pointer', whiteSpace: 'nowrap', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{children}</button>
)
