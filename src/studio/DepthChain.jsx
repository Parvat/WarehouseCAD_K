// DepthChain.jsx — (pb-round4 2, 3, 5; design/pb-depth-layout.png) the card's DEPTH LAYOUT · FRONT → BACK: a push-back's
// depth chain (racks/depthChain.js) as chips, front to back — "Frame 48″ / A–B", "Spacer 48″ / auto", "Mono-post / C" —
// a click on a chip opens its box attached to it (studio/Popover.jsx): its size typed, frame ↔ mono-post, the spacer's auto,
// Delete; a chip dragged onto another moves it there; + Frame, + Spacer, + Mono-post add at the back (a frame or a
// mono-post after an upright comes with the spacer that joins it). Under the chips: Total depth = pallets × pallet depth ✓,
// Longest spacer and the max ✓, Beams at (A ✓ B ✓ … — each line switched on or off), Rise per ft · hole pitch; the dealer's
// Frame depth and Max spacer; "Use as default for new push-backs"; the one-time hint.
// A chain that breaks a part rule is NOT applied: it stays here as a draft with the rule said under it (Discard drops it);
// a chain that keeps the rules is applied at once — one undo — and the plan, the elevation, the install table and the BOM
// follow. (pb-round5 2) Deep or the pallet depth changed: the chain is rebuilt at once from the Frame depth and Max spacer
// (an edited one too — one undo brings both back), "Chain rebuilt for 6 deep." under the chips until the next edit. Rebuild
// chain stays for a chain that does not add up for any other reason.
import { useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { C, Sec, Caption, Hint, Note, Btn, Seg, ToggleRow, Field, NumInput } from './cardParts'
import { Popover } from './Popover'
import { Inches } from './LaneCard'
import { useUnits, showLengthAs } from '../utils/units'
import { chainRuleError, chainIssues, chainSpans, chainEdit, chainTotal, isUpright, PART_WORDS, CHAIN_DEFAULTS } from '../racks/depthChain'
import { usePbDefaults, savePbDefaults, markHintSeen } from '../racks/pbDefaults'
import { T_FS, T_FW } from './type.js'
import { C as SX, SHADOW, LINE_W } from '../theme/style.js'

const r2 = (v) => Math.round(v * 100) / 100
const BLUE = SX.infoDotText
/** A chain length as the card says it: 48″ (or the project's Metric units). */
function useIn() {
  const u = useUnits()
  return (v) => (u.metric ? showLengthAs(r2(v), 'in', u) : `${r2(v)}″`)
}
const fracWord = (v) => ({ 0.25: '¼', 0.375: '⅜', 0.5: '½', 0.625: '⅝', 0.75: '¾' }[v] || String(r2(v)))

/** One chip: its part and its letters (a frame A–B, a mono-post C) or "auto"; click opens its box; drag to reorder. */
function Chip({ sp, i, onOpen, onDrop, fmt }) {
  const auto = sp.t === 'spacer' && sp.auto
  const [over, setOver] = useState(false)
  return (
    <button type="button" className="st-hov" data-chain-chip={i} data-chain-part={sp.t} data-chain-auto={auto || undefined}
      aria-label={`${PART_WORDS[sp.t]}${sp.t === 'mono' ? '' : ' ' + fmt(sp.in)}${auto ? ' auto' : ''}${sp.letters ? ' ' + sp.letters : ''}`}
      title="Click to change it or delete it · drag to reorder" draggable
      onClick={(e) => onOpen(i, e.currentTarget)}
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(i)); e.dataTransfer.effectAllowed = 'move' }}
      onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const from = Number(e.dataTransfer.getData('text/plain')); const r = e.currentTarget.getBoundingClientRect(); if (Number.isFinite(from)) onDrop(from, e.clientX > r.left + r.width / 2 ? i + 1 : i) }}
      style={{
        minWidth: 0, padding: '4px 8px', border: 0, borderRadius: 7, cursor: 'pointer', textAlign: 'left',
        display: 'flex', flexDirection: 'column', gap: 1, lineHeight: 1.25,
        background: auto ? SX.warnDotBg : C.separator, color: auto ? SX.warnDotText : C.strong,
        outline: over ? `${LINE_W.line}px solid ${BLUE}` : 'none',
      }}>
      <span style={{ fontSize: T_FS.value, fontWeight: T_FW.value, whiteSpace: 'nowrap' }}>{PART_WORDS[sp.t]}{sp.t === 'mono' ? '' : ' ' + fmt(sp.in)}</span>
      <span style={{ fontSize: T_FS.label, fontWeight: T_FW.label, color: auto ? SX.text2 : C.muted }}>{auto ? 'auto' : sp.letters || ' '}</span>
    </button>
  )
}

/** A chip's box: its size, frame ↔ mono-post, the spacer's auto, Delete. */
function ChipBox({ anchor, parts, i, onApply, onClose, frameIn }) {
  const p = parts[i]
  if (!p) return null
  const word = PART_WORDS[p.t]
  return (
    <Popover anchor={anchor} onClose={onClose} label={`${word} ${i + 1}`} data-chain-box={i} width={220}
      style={{ background: C.island, border: `${LINE_W.line}px solid ${C.separator}`, borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 8, boxShadow: SHADOW.float, color: C.text }}>
      {p.t !== 'mono' && (
        <Field label={p.t === 'frame' ? 'Frame depth (in)' : 'Spacer length (in)'}>
          <Inches aria={p.t === 'frame' ? 'Frame depth (in)' : 'Spacer length (in)'} value={p.in} onCommit={v => { if (p.t === 'frame' ? v > 0 : v >= 0) onApply(chainEdit.size(parts, i, v)) }} />
        </Field>
      )}
      {isUpright(p) && (
        <Field label="Type">
          <Seg aria="Part type" value={p.t} onChange={(t) => { if (t !== p.t) onApply(chainEdit.type(parts, i, t, frameIn), true) }}
            options={[{ value: 'frame', label: 'Frame', aria: 'Frame' }, { value: 'mono', label: 'Mono-post', aria: 'Mono-post' }]} />
        </Field>
      )}
      {p.t === 'spacer' && <ToggleRow label="Auto (fills to the depth)" aria="Auto spacer" on={!!p.auto} onClick={() => onApply(chainEdit.auto(parts, i, !p.auto))} />}
      <Btn kind="danger" aria-label={`Delete ${word.toLowerCase()}`} onClick={() => onApply(chainEdit.remove(parts, i), true)} style={{ height: 30 }}>Delete</Btn>
    </Popover>
  )
}

/** A row under the chips: its words on the left, its value on the right. */
const Line = ({ label, children, ok, aria }) => (
  <div data-chain-line={aria} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: T_FS.value, fontWeight: T_FW.value }}>
    <span style={{ color: C.text }}>{label}</span>
    <span style={{ color: C.strong, display: 'flex', alignItems: 'center', gap: 6, textAlign: 'right' }}>{children}{ok != null && <span aria-label={ok ? 'adds up' : 'does not add up'} style={{ color: ok ? C.strong : SX.warnDotText }}>{ok ? '✓' : '!'}</span>}</span>
  </div>
)

export function DepthChainSec({ obj, s, set }) {
  const fmt = useIn()
  const [draft, setDraft] = useState(null)        // { parts, error } — a chain that breaks a rule, not applied
  const [box, setBox] = useState(null)            // { i, el } — the chip whose box is open
  const [saved, setSaved] = useState(false)
  const { hintSeen, hintFor } = usePbDefaults(useShallow(st => ({ hintSeen: st.hintSeen, hintFor: st.hintFor })))
  // the first time ever: on this rack's card (a placement's ghost does not count), then never again
  const hintGone = useCanvasStore(st => !!hintFor && !st.objects.some(o => o.id === hintFor))
  const showHint = !hintSeen || hintFor === obj.id || (hintGone && !!hintFor)
  useEffect(() => { if (!hintSeen || hintGone) markHintSeen(obj.id, hintGone) }, [hintSeen, hintGone, obj.id])
  useEffect(() => { setDraft(null); setBox(null); setSaved(false) }, [obj.id])
  const parts = draft ? draft.parts : s.chain
  const apply = (next, close = false) => {
    const err = chainRuleError(next)
    if (err) setDraft({ parts: next, error: err })
    else { setDraft(null); set({ depthChain: next, chainEdited: true }) }
    if (close) setBox(null)
  }
  const spans = chainSpans(parts)
  const total = chainTotal(s.chain), okTotal = Math.abs(total - s.targetIn) < 0.01
  const longest = s.chain.reduce((a, p) => (p.t === 'spacer' && p.in > a ? p.in : a), 0), okSpacer = longest <= s.maxSpacerIn + 1e-6
  const issues = draft ? [] : chainIssues(s.chain, { targetIn: s.targetIn, deep: s.deep, maxSpacerIn: s.maxSpacerIn, fmt: (v) => `${r2(v)} in` })
  const lines = s.uprights.map(u => u.letter)
  const allOn = !s.beamsOff.length
  const add = (t) => apply(chainEdit.add(parts, t, { frameIn: s.frameDIn, spacerIn: s.maxSpacerIn }))
  const addBtn = (t, label) => (
    <button type="button" className="st-hov" aria-label={`Add ${label.toLowerCase()}`} data-chain-add={t} onClick={() => add(t)}
      style={{ height: 28, padding: '0 8px', border: `${LINE_W.line}px dashed ${C.faint}`, borderRadius: 7, background: 'transparent', color: BLUE, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer', whiteSpace: 'nowrap' }}>+ {label}</button>
  )
  return (
    <Sec aria-label="Depth layout" gap={10} data-depth-chain>
      <Caption>Depth layout · front → back</Caption>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 10, borderRadius: 10, background: C.inset }}>
        <div data-chain-chips style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {spans.map(sp => <Chip key={sp.i} sp={sp} i={sp.i} fmt={fmt} onOpen={(i, el) => setBox(b => (b && b.i === i ? null : { i, el }))}
            onDrop={(from, to) => { if (from !== to && from + 1 !== to) apply(chainEdit.move(parts, from, to)) }} />)}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>{addBtn('frame', 'Frame')}{addBtn('spacer', 'Spacer')}{addBtn('mono', 'Mono-post')}</div>
      </div>
      {/* (pb-round5 2) Deep or the pallet depth changed: the chain was rebuilt at once — said in one line until the next edit */}
      {obj.chainRebuilt != null && !draft && <span data-chain-rebuilt style={{ display: 'contents' }}><Hint>{`Chain rebuilt for ${obj.chainRebuilt} deep.`}</Hint></span>}
      {box && <ChipBox anchor={box.el} parts={parts} i={box.i} frameIn={s.frameDIn} onApply={apply} onClose={() => setBox(null)} />}
      {draft && (
        <Note level="error" data-chain-rule role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span>{draft.error} Not applied.</span>
          <span><Btn kind="ghost" aria-label="Discard the chain" onClick={() => setDraft(null)} style={{ height: 26, fontSize: T_FS.value, fontWeight: T_FW.value, padding: '0 10px' }}>Discard</Btn></span>
        </Note>
      )}
      <Line label="Total depth" aria="total" ok={okTotal}>{`${fmt(total)} ${okTotal ? '=' : '≠'} ${s.deep} × ${fmt(s.palletDIn)} pallets`}</Line>
      <Line label="Longest spacer" aria="spacer" ok={longest ? okSpacer : null}>{longest ? `${fmt(longest)} · max ${fmt(s.maxSpacerIn)}` : 'none'}</Line>
      <Line label="Beams at" aria="beams-words">{allOn ? `every upright line (${lines[0]}–${lines[lines.length - 1]})` : lines.filter(l => !s.beamsOff.includes(l)).join(', ') || 'no line'}</Line>
      <div data-chain-line="beams" style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, fontSize: T_FS.value, fontWeight: T_FW.value, marginTop: -4 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {lines.map(l => {
            const on = !s.beamsOff.includes(l)
            return (
              <button key={l} type="button" className="st-hov" aria-label={`Beams at ${l}`} aria-pressed={on} data-beam-line={l}
                title={on ? `Line ${l} carries a beam at every level — click to take them off` : `No beams at line ${l} — click to put them back`}
                onClick={() => set({ beamsOff: on ? [...s.beamsOff, l] : s.beamsOff.filter(x => x !== l) })}
                style={{ height: 22, minWidth: 30, padding: '0 5px', border: 0, borderRadius: 5, background: on ? C.active : 'transparent', color: on ? C.strong : C.faint, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer', textDecoration: on ? 'none' : 'line-through' }}>{l}{on ? ' ✓' : ''}</button>
            )
          })}
        </span>
      </div>
      <Line label="Rise per ft" aria="rise">{`${fracWord(s.risePerFtIn)}″ · hole pitch ${fracWord(s.holePitchIn)}″`}</Line>
      {issues.map(it => (
        <Note key={it.code} level="warning" data-chain-issue={it.code} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span>{`${it.text} Fix: ${it.fix}.`}</span>
          {it.code === 'target' && <span><Btn kind="ghost" aria-label="Rebuild chain" data-chain-rebuild onClick={() => set({ rebuildChain: true })} style={{ height: 26, fontSize: T_FS.value, fontWeight: T_FW.value, padding: '0 10px', color: SX.warnDotText }}>Rebuild chain</Btn></span>}
        </Note>
      ))}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', alignItems: 'end', gap: 10 }}>
        <Field label="Frame depth (in)" title="The frames a rebuilt chain is made of"><Inches aria="Default frame depth (in)" value={s.frameDIn} options={[36, 42, 44, 48]} onCommit={v => v > 0 && set({ frameDIn: v })} /></Field>
        <Field label="Max spacer (in)" title="A longer spacer is warned about"><Inches aria="Max spacer (in)" value={s.maxSpacerIn} options={[36, 42, 48, 60]} onCommit={v => v > 0 && set({ maxSpacerIn: v })} /></Field>
        {/* (pb-round6 4) how deep Deep may go — a dealer setting, saved with Use as default */}
        <Field label="Max deep" title="The most pallets deep a push-back may be (2 to 20)"><NumInput aria="Max deep" value={s.maxDeep} min={2} step={1} onCommit={v => { if (v >= 2) set({ maxDeep: v }) }} /></Field>
      </div>
      <button type="button" data-chain-default aria-label="Use as default for new push-backs" onClick={() => { savePbDefaults({ frameIn: s.frameDIn, maxSpacerIn: s.maxSpacerIn, maxDeep: s.maxDeep, pattern: s.chain }); setSaved(true) }}
        style={{ alignSelf: 'flex-start', padding: 0, border: 0, background: 'transparent', color: BLUE, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer' }}>
        {saved ? 'Saved — new push-backs use this chain' : 'Use as default for new push-backs'}</button>
      {showHint && <span data-chain-hint style={{ display: "contents" }}><Hint>{`Using ${r2(s.frameDIn)} in frames and ${r2(s.maxSpacerIn)} in max spacer. Change and click Use as default.`}</Hint></span>}
      <Hint>Click a chip to change its depth or delete it. Drag to reorder.</Hint>
    </Sec>
  )
}
export { CHAIN_DEFAULTS }
