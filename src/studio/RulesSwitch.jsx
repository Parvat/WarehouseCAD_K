// RulesSwitch.jsx — (rules E) the Check card's header switch: "Rules: <set> ▾" — the sets (Draw freely, Standard, My rules)
// and Edit rules… (Project settings, the Rules tab). A set picked is the project's (one undo) and Check runs again at once.
// The list is attached to its field (studio/Popover.jsx — Rule 9).
import { useRef, useState } from 'react'
import { useCanvasStore } from '../store/useCanvasStore'
import { Popover } from './Popover'
import { C } from './cardParts'
import { useRuleSets, allSets, jobOf, rulesOf, STANDARD_ID } from '../rules/checkRules'
import { projectOf, withProject, newProject, openSetup } from '../utils/project'
import { runLayoutCheck } from '../utils/layoutCheck'
import { textOwnsKey } from '../utils/typing'
import { T_FS, T_FW } from './type.js'
import { C as SX, SHADOW, LINE_W } from '../theme/style.js'

/** Make set `id` the layout's (one undo) and run Check again. */
export function switchRuleSet(store, id) {
  const st = store.getState(), pr = projectOf(st.elevations) || newProject(), j = jobOf(pr) || { setId: STANDARD_ID, overrides: {}, custom: [] }
  if (j.setId === id && !Object.keys(j.overrides || {}).length) return
  st.commitElevations(withProject(st.elevations, { ...pr, checkRules: { ...j, setId: id, overrides: {}, set: undefined } }))
  runLayoutCheck(store)
}

export function RulesSwitch() {
  const sets = useRuleSets()
  const T = useCanvasStore(s => s.elevations)
  const eff = rulesOf(T)
  const cur = eff ? { id: eff.setId, name: eff.setName } : { id: STANDARD_ID, name: 'Standard' }
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const btn = useRef(null)
  const items = [...allSets(sets).map(s => ({ s })), { edit: true }]
  const pick = (it) => {
    setOpen(false)
    if (!it) return
    if (it.edit) { openSetup('settings', 'rules'); return }
    switchRuleSet(useCanvasStore, it.s.id)
    btn.current?.focus()
  }
  const openList = () => { setHi(Math.max(0, items.findIndex(it => it.s?.id === cur.id))); setOpen(true) }
  return (
    <>
      <button ref={btn} type="button" aria-label="Rules" aria-haspopup="listbox" aria-expanded={open} data-rules-switch={cur.id} className="st-hov"
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={e => {
          if (textOwnsKey(e)) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) { openList(); return } setHi(h => Math.min(items.length - 1, Math.max(0, h + (e.key === 'ArrowDown' ? 1 : -1)))); return }
          if (e.key === 'Enter' && open) { e.preventDefault(); pick(items[hi]) }
        }}
        style={{ height: 24, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 8px', border: 0, borderRadius: 6, background: C.inset, color: C.text, fontSize: T_FS.label, fontWeight: T_FW.label, cursor: 'pointer', maxWidth: 170, whiteSpace: 'nowrap' }}>
        <span style={{ color: C.muted }}>Rules:</span>
        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{cur.name}</span>
        <span aria-hidden style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>▾</span>
      </button>
      {open && (
        <Popover anchor={btn.current} onClose={() => setOpen(false)} role="listbox" label="Rule sets" width={200}
          style={{ background: SX.panel, border: `${LINE_W.line}px solid ${SX.divider}`, borderRadius: 8, padding: 4, boxShadow: SHADOW.float }}>
          {items.map((it, i) => it.edit
            ? <div key="edit" style={{ borderTop: `${LINE_W.line}px solid ${C.divider}`, marginTop: 4, paddingTop: 4 }}>
                <div role="option" aria-selected={hi === i} data-rules-edit onMouseEnter={() => setHi(i)} onClick={() => pick(it)}
                  style={{ height: 28, display: 'flex', alignItems: 'center', padding: '0 8px', borderRadius: 6, cursor: 'pointer', background: hi === i ? C.active : 'transparent', color: C.text, fontSize: T_FS.value, fontWeight: T_FW.value }}>Edit rules…</div>
              </div>
            : <div key={it.s.id} role="option" aria-selected={it.s.id === cur.id} data-rules-option={it.s.id} onMouseEnter={() => setHi(i)} onClick={() => pick(it)}
                style={{ height: 28, display: 'flex', alignItems: 'center', gap: 8, padding: '0 8px', borderRadius: 6, cursor: 'pointer', background: hi === i ? C.active : 'transparent', color: it.s.id === cur.id ? C.accent : C.text, fontSize: T_FS.value, fontWeight: T_FW.value }}>
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.s.name}</span>
              </div>)}
        </Popover>
      )}
    </>
  )
}
