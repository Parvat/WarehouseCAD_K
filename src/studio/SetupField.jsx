// SetupField.jsx — (bom-setups) a rack card's Setup: the BOM setup this rack uses (racks/setupStore.js), its list attached
// to the field (studio/Popover.jsx — Rule 9): the type's setups (Standard first), then Edit setups… at the bottom, which
// opens the editor on it. Switching is one undo (the rack's `setupId`). No per-rack overrides.
import { useRef, useState } from 'react'
import { useCanvasStore } from '../store/useCanvasStore'
import { Sec, Caption, Field, fieldBox, C } from './cardParts'
import { Popover } from './Popover'
import { useSetups, setupsOfType, setupFor, defaultOf } from '../racks/setupStore'
import { SETUP_TYPE_SET, QUOTE_WORDS } from '../racks/setups'
import { openSetupsEditor } from './SetupsEditor'
import { textOwnsKey } from '../utils/typing'
import { T_FS, T_FW } from './type.js'
import { C as SX, SHADOW, LINE_W } from '../theme/style.js'

export function SetupField({ obj }) {
  const st = useSetups()
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const btn = useRef(null)
  if (!obj || !SETUP_TYPE_SET.has(obj.type)) return null
  const cur = setupFor(obj, st), list = setupsOfType(obj.type, st), def = defaultOf(obj.type, st)
  const items = [...list.map(s => ({ s })), { edit: true }]
  const pick = (it) => {
    setOpen(false)
    if (!it) return
    if (it.edit) { openSetupsEditor({ id: cur?.id, type: obj.type }); return }
    if (it.s.id !== obj.setupId) useCanvasStore.getState().commitObjectUpdate(obj.id, { setupId: it.s.id })   // one undo
    btn.current?.focus()
  }
  const openList = () => { setHi(Math.max(0, list.findIndex(s => s.id === cur?.id))); setOpen(true) }
  return (
    <>
      <button ref={btn} type="button" role="combobox" aria-label="Setup" aria-haspopup="listbox" aria-expanded={open} data-setup-field={cur?.id}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={e => {
          if (textOwnsKey(e)) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) { openList(); return } setHi(h => Math.min(items.length - 1, Math.max(0, h + (e.key === 'ArrowDown' ? 1 : -1)))); return }
          if (e.key === 'Enter' && open) { e.preventDefault(); pick(items[hi]) }
        }}
        style={{ ...fieldBox(true), justifyContent: 'space-between', cursor: 'pointer', gap: 8 }}>
        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cur?.name || 'Standard'}{cur?.quote && cur.quote !== 'itemized' ? ` · ${QUOTE_WORDS[cur.quote]}` : ''}</span>
        <span aria-hidden style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>▾</span>
      </button>
      {open && (
        <Popover anchor={btn.current} onClose={() => setOpen(false)} role="listbox" label="Setups" width={btn.current?.offsetWidth}
          style={{ background: SX.panel, border: `${LINE_W.line}px solid ${SX.divider}`, borderRadius: 8, padding: 4, boxShadow: SHADOW.float }}>
          {items.map((it, i) => it.edit
            ? <div key="edit" style={{ borderTop: `${LINE_W.line}px solid ${C.divider}`, marginTop: 4, paddingTop: 4 }}>
                <div role="option" aria-selected={hi === i} data-setup-edit onMouseEnter={() => setHi(i)} onClick={() => pick(it)}
                  style={{ height: 28, display: 'flex', alignItems: 'center', padding: '0 8px', borderRadius: 6, cursor: 'pointer', background: hi === i ? C.active : 'transparent', color: C.text, fontSize: T_FS.value, fontWeight: T_FW.value }}>Edit setups…</div>
              </div>
            : <div key={it.s.id} role="option" aria-selected={it.s.id === cur?.id} data-setup-option={it.s.id} onMouseEnter={() => setHi(i)} onClick={() => pick(it)}
                style={{ height: 28, display: 'flex', alignItems: 'center', gap: 8, padding: '0 8px', borderRadius: 6, cursor: 'pointer', background: hi === i ? C.active : 'transparent', color: it.s.id === cur?.id ? C.accent : C.text, fontSize: T_FS.value, fontWeight: T_FW.value }}>
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.s.name}</span>
                {it.s.id === def.id && <span style={{ color: C.muted, fontSize: T_FS.label, fontWeight: T_FW.label }}>Default</span>}
              </div>)}
        </Popover>
      )}
    </>
  )
}

/** The card's BOM block: Setup. */
export function SetupSec({ obj, last = false }) {
  if (!obj || !SETUP_TYPE_SET.has(obj.type)) return null
  return (
    <Sec aria-label="BOM" last={last}>
      <Caption>BOM</Caption>
      <Field label="Setup"><SetupField obj={obj} /></Field>
    </Sec>
  )
}
