// LaneCard.jsx — (r3-drive-in) the card of a lane rack (drive-in, drive-through; push-back R4, pallet flow R5), built on
// the lane engine (racks/laneEngine.js). The head: "D1 · 4 lanes × 5 deep × 4 levels · 80 PAL"; then Size, Pallet,
// Levels, Options. Every field is one undo (commitObjectUpdate); a length is typed in any form the project's units read
// (utils/units.js parseLengthAs — Imperial or Metric) and shown in them; a size with standard values opens its list
// attached to the field (studio/textSizeCard.jsx SizeInput). Lanes, deep, the pallet and the clearance resize the rack
// from its anchored corner (laneChange).
import { useMemo, useState, useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../store/useCanvasStore'
import { Head, Sec, Field, Grid2, NumInput, ToggleRow, Seg, Btn, Hint, Caption, Fold } from './cardParts'
import { SizeInput } from './textSizeCard'
import { CardLock } from './CardLock'
import { laneSpec, laneChange, LANE_NAMES, LANE_DEFAULTS } from '../racks/laneEngine'
import { palWords } from '../utils/palWords'
import { useRackLost } from './useRackLost'   // (pb-round6 3)
import { getRackCapacity } from '../utils/capacity'
import { levelsResolver } from '../utils/elevations'
import { rackNumbersNow } from '../utils/rackLines'
import { lineNamer } from '../utils/lineNames'
import { parseLengthAs, showLengthAs, useUnits } from '../utils/units'
import { T_FS, T_FW } from './type.js'
import { C as SX } from '../theme/style.js'
import { SetupSec } from './SetupField'   // (bom-setups) its BOM setup
import { openPbElevation } from './PushbackElevation'   // (pb-round 5) its elevation panel
import { pbEditPatch } from '../racks/pushbackElevation'   // (pb-round3) a height typed: snapped, the levels above moved
import { DepthChainSec } from './DepthChain'   // (pb-round4 2) the depth chain

const PALLET_W = [40, 42, 48], PALLET_D = [40, 48], CLEAR = [2, 3, 4], POST = [3, 4], SPACING = [48, 54, 60, 66, 72]
const PALLET_H = [36, 42, 48, 54, 60, 72]   // (pb-round 2) the push-back's Pallet height list
const BEAM_H = [3, 4, 5, 6]   // (pb-round2 4) its Beam height list
const PITCH = [1, 2, 3], RISE = [0.25, 0.375, 0.5, 0.625, 0.75]   // (pb-round3) Hole pitch, Rise per ft
const n = (v) => Math.round(v * 100) / 100

/** Its number as the plan draws it (D1 …). */
export function laneTag(objects, o, gridSize = 40, T = null) {
  const l = rackNumbersNow(objects, gridSize).find(x => x.ids.includes(o.id))
  if (!l) return ''
  try { return lineNamer(objects, T, gridSize)(l.no) || l.tag || '' } catch { return l.tag || '' }
}
/** "D1 · 4 lanes × 5 deep × 4 levels · 80 PAL"; (pb-round6 3) a push-back with positions lost (`lost`: useRackLost — every
 *  one the layout's usable takes off): "P1 · 3 lanes × 3 deep × 3 levels · 18 of 27 PAL usable". */
export function laneHeadline(o, { tag = '', levels, pal, lost = 0 }) {
  const s = laneSpec(o)
  const pl = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`
  return [tag || null, `${pl(s.lanes, 'lane')} × ${s.deep} deep × ${pl(levels, 'level')}`, palWords(pal, lost)].filter(Boolean).join(' · ')
}

/** An inches field in the project's units, with its standard sizes as a list (Custom: type any). */
export function Inches({ value, aria, options, onCommit }) {   // (r6-cantilever) shared by the cantilever, carton-flow and mezzanine cards
  const u = useUnits()
  return (
    <SizeInput inches={value} aria={aria} options={options} custom={!!options}
      parse={(t) => { const v = parseLengthAs(t, 'in', u); return v != null && v >= 0 ? n(v) : null }}
      format={(v) => (v === '' || v == null ? '' : showLengthAs(n(v), 'in', u))}
      onCommit={(v) => { if (v != null) onCommit(v) }} />
  )
}

/* (pb-round 2) PALLET SIZE — one field, DEPTH × WIDTH (in) as the new-project window says it (pb-round2 3: 48 × 40 — was
   width × depth): its value is the pair packed in one number (the size list's key), typed as 48 x 40, 48×40, 48 by 40, in
   any length form the project's units read (4' x 3' 4", 1219 x 1016 mm). The rack keeps palletWIn / palletDIn as before. */
const SIZE_PACK = 1e5
const packSize = (w, d) => Math.round(w * 100) * SIZE_PACK + Math.round(d * 100)
const unpackSize = (k) => ({ w: Math.floor(k / SIZE_PACK) / 100, d: (k % SIZE_PACK) / 100 })
const PALLET_SIZES = [[48, 40], [42, 42], [40, 48], [48, 48]].map(([d, w]) => packSize(w, d))   // listed depth × width
/** Parse "48 x 40" — depth × width, any length forms — → [depth, width] inches, or null. */
export function parsePalletSize(t, u) {
  const parts = String(t).split(/\s*(?:×|x|X|\*|by)\s*/).filter(Boolean)
  if (parts.length !== 2) return null
  const a = parseLengthAs(parts[0], 'in', u), b = parseLengthAs(parts[1], 'in', u)
  return a > 0 && b > 0 ? [n(a), n(b)] : null
}
export function PalletSize({ w, d, aria = 'Pallet size (in)', onCommit }) {
  const u = useUnits()
  return (
    <SizeInput inches={packSize(w, d)} aria={aria} options={PALLET_SIZES} custom width="100%"
      parse={(t) => { const p = parsePalletSize(t, u); return p ? packSize(p[1], p[0]) : null }}
      format={(k) => { if (k === '' || k == null) return ''; const p = unpackSize(k); return `${showLengthAs(n(p.d), 'in', u)} × ${showLengthAs(n(p.w), 'in', u)}` }}
      onCommit={(k) => { if (k != null) { const p = unpackSize(k); onCommit(p.w, p.d) } }} />
  )
}

/* (pb-round 2) THE PUSH-BACK CARD — every field in one block, in the dealer's order: Lanes, Deep, Levels, Pallet size, Lane
   clearance, First beam height, Level spacing, Pallet height, Beam height (pb-round2 4), Max pallets per frame, Longer frame at, Row spacer length,
   Spacers per joint, then Setup — all on screen without scrolling (1440 × 900). Post size and the overall height (rarely
   changed) fold away under it. The head's Elevation opens its front and side views (studio/PushbackElevation.jsx). */
function PushbackCard({ obj, s, levels, pal, tag, set, heightAuto }) {
  const lost = useRackLost(obj.id)   // (pb-round6 3) as the layout total
  // (pb-round5 3; pb-round6 4) Deep goes 2 to its Max deep: more typed is set to it and said under the field (never silently)
  const [deepNote, setDeepNote] = useState(0)   // how many times too much was typed (0: no note); the field shows its own value again
  useEffect(() => { setDeepNote(0) }, [obj.id])
  const maxDeep = s.maxDeep, overDeep = s.deep > maxDeep   // (pb-round6 4) Max deep lowered under its Deep: said too
  useEffect(() => { setDeepNote(0) }, [maxDeep])
  return (
    <div data-lane-card={obj.type} style={{ display: 'contents' }}>
      <Head caption={laneHeadline(obj, { tag, levels, pal, lost })} right={<>
        <Btn kind="inset" aria-label="Elevation" title="Its front and side views" data-pb-elevation-open onClick={() => openPbElevation(obj.id)} style={{ height: 28, padding: '0 10px', fontSize: T_FS.value, fontWeight: T_FW.value }}>Elevation</Btn>
        <CardLock obj={obj} />
      </>} />
      <Sec aria-label="Push-back" gap={9}>
        <Grid2>
          <Field label="Lanes"><NumInput aria="Lanes" value={s.lanes} min={1} step={1} onCommit={v => { if (v >= 1) set({ lanes: Math.round(v) }) }} /></Field>
          <Field label="Deep (pallets)" title={`2 to ${maxDeep} deep`}><NumInput key={'deep' + deepNote} aria="Deep (pallets)" value={s.deep} min={2} step={1} onCommit={v => { if (v >= 1) { const k = Math.round(v); setDeepNote(c => (k > maxDeep ? c + 1 : 0)); if (Math.min(k, maxDeep) !== s.deep) set({ deep: k }) } }} />
            {(deepNote > 0 || overDeep) && <span data-deep-note role="status" style={{ display: 'block', marginTop: 4, fontSize: T_FS.label, fontWeight: T_FW.label, lineHeight: 1.35, color: SX.warnDotText }}>{`Push-back is set to max ${maxDeep} deep (change in Max deep).`}</span>}</Field>
          <Field label="Levels"><NumInput aria="Levels" value={levels} min={1} step={1} onCommit={v => { if (v >= 1) set({ levels: Math.round(v) }) }} /></Field>
          <Field label="Pallet size (in)" title="Depth × width"><PalletSize w={s.palletWIn} d={s.palletDIn} onCommit={(w, d) => { if (w !== s.palletWIn || d !== s.palletDIn) set({ palletWIn: w, palletDIn: d }) }} /></Field>
        </Grid2>
      </Sec>
      {/* (pb-round4 2) the depth chain, front to back (studio/DepthChain.jsx) — replaces Max pallets per frame, Longer frame
          at and Row spacer length: every frame, spacer and mono-post is its own chip */}
      <DepthChainSec obj={obj} s={s} set={set} />
      <Sec aria-label="Heights" gap={9}>
        <Grid2>
          <Field label="Lane clearance (in)"><Inches aria="Lane clearance (in)" value={s.clearIn} options={CLEAR} onCommit={v => set({ clearIn: v })} /></Field>
          {/* (pb-round3 2) Level 1 height, then each level's own gap (was one Level spacing): a gap changed moves every
              level above it, each keeping its own gap; every height snaps to the hole pitch */}
          <Field label="Level 1 height (in)"><Inches aria="Level 1 height (in)" value={s.firstIn} onCommit={v => { const p = pbEditPatch(obj, { kind: 'level', k: 0 }, v); if (p) set(p) }} /></Field>
          {s.gapsIn.slice(0, Math.max(0, levels - 1)).map((g, i) => (
            <Field key={'gap' + i} label={`Gap to level ${i + 2} (in)`}><Inches aria={`Gap to level ${i + 2} (in)`} value={g} options={SPACING} onCommit={v => { const p = pbEditPatch(obj, { kind: 'gap', k: i + 1 }, v); if (p) set(p) }} /></Field>
          ))}
          <Field label="Pallet height (in)"><Inches aria="Pallet height (in)" value={s.palletHIn} options={PALLET_H} onCommit={v => v > 0 && set({ palletHIn: v })} /></Field>
          <Field label="Beam height (in)"><Inches aria="Beam height (in)" value={s.beamHIn} options={BEAM_H} onCommit={v => v > 0 && set({ beamHIn: v })} /></Field>
          <Field label="Hole pitch (in)"><Inches aria="Hole pitch (in)" value={s.holePitchIn} options={PITCH} onCommit={v => v > 0 && set({ holePitchIn: v })} /></Field>
          <Field label="Rise per ft (in)" title="The rails rise toward the back this much per foot of depth"><Inches aria="Rise per ft (in)" value={s.risePerFtIn} options={RISE} onCommit={v => v >= 0 && set({ risePerFtIn: v })} /></Field>
          <Field label="Spacers per joint" title="Row spacers tying the uprights at each spacer"><NumInput aria="Spacers per joint" value={s.spacersPerJoint} min={1} step={1} onCommit={v => { if (v >= 1) set({ spacersPerJoint: Math.round(v) }) }} /></Field>
        </Grid2>
      </Sec>
      <SetupSec obj={obj} />
      <Fold title="Posts and overall height" aria="Posts and overall height" last>
        <Grid2>
          <Field label="Post size (in)"><Inches aria="Post size (in)" value={s.postIn} options={POST} onCommit={v => v > 0 && set({ postIn: v })} /></Field>
          <Field label="Overall height (in)"><Inches aria="Overall height (in)" value={s.heightTyped ? s.heightIn : heightAuto} onCommit={v => v > 0 && set({ heightIn: Math.abs(v - heightAuto) < 1e-6 ? null : v })} /></Field>
        </Grid2>
        {s.heightTyped && <Btn kind="ghost" aria-label="Height from the levels" onClick={() => set({ heightIn: null })}>{`Back to first + levels × spacing (${n(heightAuto)} in)`}</Btn>}
        <Hint data-lane-derived>{`Lane ${showLengthAs(n(s.laneWIn), 'in')} in · depth ${showLengthAs(n(s.depthIn), 'in')} in (the depth layout)`}</Hint>
      </Fold>
    </div>
  )
}

export function LaneCard({ obj }) {
  const { objects, gridSize, T } = useCanvasStore(useShallow(s => ({ objects: s.objects, gridSize: s.gridSize || 40, T: s.elevations })))
  const s = laneSpec(obj, gridSize)
  const cap = getRackCapacity(obj, undefined, levelsResolver(T))
  const levels = cap?.levels ?? s.levels, pal = cap?.total ?? 0
  const tag = useMemo(() => laneTag(objects, obj, gridSize, T), [objects, obj, gridSize, T])
  const set = (p) => { const u = laneChange(obj, p, gridSize); useCanvasStore.getState().commitObjectUpdate(obj.id, u) }
  const raw = (u) => useCanvasStore.getState().commitObjectUpdate(obj.id, u)
  const lanesType = obj.type === 'rack_drive_in' || obj.type === 'rack_drive_through'
  const d = LANE_DEFAULTS[obj.type]
  const heightAuto = s.heightAuto ?? s.firstIn + levels * s.spacingIn   // (pb-round3) a push-back: the top beam + its last gap
  if (obj.type === 'rack_pushback') return <PushbackCard obj={obj} s={s} levels={levels} pal={pal} tag={tag} set={set} heightAuto={heightAuto} />   // (pb-round 2)
  return (
    <div data-lane-card={obj.type} style={{ display: 'contents' }}>
      <Head caption={laneHeadline(obj, { tag, levels, pal })} right={<CardLock obj={obj} />} />
      <Sec aria-label="Size">
        <Caption>Size</Caption>
        {lanesType && (
          <Field label="Type">
            <Seg aria="Lane rack type" value={obj.type} onChange={(t) => { if (t !== obj.type) set({ type: t }) }}
              options={[{ value: 'rack_drive_in', label: 'Drive-in', aria: 'Drive-in' }, { value: 'rack_drive_through', label: 'Drive-through', aria: 'Drive-through' }]} />
          </Field>
        )}
        <Grid2>
          <Field label="Lanes"><NumInput aria="Lanes" value={s.lanes} min={1} step={1} onCommit={v => { if (v >= 1) set({ lanes: Math.round(v) }) }} /></Field>
          <Field label="Deep (pallets)"><NumInput aria="Deep (pallets)" value={s.deep} min={d?.minDeep || 1} step={1} onCommit={v => { if (v >= 1) set({ deep: Math.round(v) }) }} /></Field>
        </Grid2>
        {d?.minDeep && <Hint>{`${d.minDeep} to ${d.maxDeep} deep.`}</Hint>}
        {obj.type === 'rack_pushback' && (
          <>
            <Grid2>
              <Field label="Row spacer length (in)"><Inches aria="Row spacer length (in)" value={s.spacerIn} onCommit={v => set({ spacerIn: v })} /></Field>
              <Field label="Spacers per joint"><NumInput aria="Spacers per joint" value={s.spacersPerJoint} min={1} step={1} onCommit={v => { if (v >= 1) set({ spacersPerJoint: Math.round(v) }) }} /></Field>
            </Grid2>
            <Grid2>
              <Field label="Max pallets per frame"><NumInput aria="Max pallets per frame" value={s.maxPerFrame} min={2} step={1} onCommit={v => { const k = Math.round(v); if (k >= 2 && k <= 6) set({ maxPerFrame: k }) }} /></Field>
              <Field label="Longer frame at">
                <Seg aria="Longer frame at" value={s.longerAt} onChange={(v) => { if (v !== s.longerAt) set({ longerAt: v }) }}
                  options={[{ value: 'front', label: 'Front', aria: 'Front' }, { value: 'rear', label: 'Rear', aria: 'Rear' }]} />
              </Field>
            </Grid2>
            <span data-pushback-frames style={{ display: 'contents' }}><Hint>{s.frames.length > 1
              ? `${s.frames.length} frames (${[...s.frames].reverse().map(k => `${k} deep`).join(' + ')}) joined by ${showLengthAs(n(s.spacerIn), 'in')} in row spacers`
              : '1 frame, no row spacer'}</Hint></span>
          </>
        )}
        {obj.type === 'rack_drive_in' && (
          <Field label="Entry face">
            <Btn kind="inset" aria-label="Flip entry face" title="The ENTRY face to the other end (the rack turns 180°, its footprint stays)"
              onClick={() => raw({ rotation: (((obj.rotation || 0) + 180) % 360) })}>Flip to the other end</Btn>
          </Field>
        )}
        {obj.type === 'rack_drive_through' && <Hint>Both ends are ENTRY faces.</Hint>}
      </Sec>
      <Sec aria-label="Pallet">
        <Caption>Pallet</Caption>
        <Grid2>
          <Field label="Pallet width (in)"><Inches aria="Pallet width (in)" value={s.palletWIn} options={PALLET_W} onCommit={v => v > 0 && set({ palletWIn: v })} /></Field>
          <Field label="Pallet depth (in)"><Inches aria="Pallet depth (in)" value={s.palletDIn} options={PALLET_D} onCommit={v => v > 0 && set({ palletDIn: v })} /></Field>
          <Field label="Lane clearance (in)"><Inches aria="Lane clearance (in)" value={s.clearIn} options={CLEAR} onCommit={v => set({ clearIn: v })} /></Field>
          <Field label="Post size (in)"><Inches aria="Post size (in)" value={s.postIn} options={POST} onCommit={v => v > 0 && set({ postIn: v })} /></Field>
        </Grid2>
        <Hint data-lane-derived>{`Lane ${showLengthAs(n(s.laneWIn), 'in')} in · depth station ${showLengthAs(n(s.stationIn), 'in')} in`}</Hint>
      </Sec>
      <Sec aria-label="Levels">
        <Caption>Levels</Caption>
        <Grid2>
          <Field label="Levels"><NumInput aria="Levels" value={levels} min={1} step={1} onCommit={v => { if (v >= 1) set({ levels: Math.round(v) }) }} /></Field>
          <Field label={lanesType ? 'First rail (in)' : 'First beam (in)'}><Inches aria={lanesType ? 'First rail (in)' : 'First beam (in)'} value={s.firstIn} onCommit={v => set({ firstIn: v })} /></Field>
          <Field label="Level spacing (in)"><Inches aria="Level spacing (in)" value={s.spacingIn} options={SPACING} onCommit={v => v > 0 && set({ spacingIn: v })} /></Field>
          <Field label="Overall height (in)"><Inches aria="Overall height (in)" value={s.heightTyped ? s.heightIn : heightAuto} onCommit={v => v > 0 && set({ heightIn: Math.abs(v - heightAuto) < 1e-6 ? null : v })} /></Field>
        </Grid2>
        {s.heightTyped && <Btn kind="ghost" aria-label="Height from the levels" onClick={() => set({ heightIn: null })}>{`Back to first + levels × spacing (${n(heightAuto)} in)`}</Btn>}
        {obj.type === 'rack_pallet_flow' && <Hint data-lane-pitch>{`Pitch about ${s.pitchInPerFt ?? 0.375} in per ft`}</Hint>}
      </Sec>
      {lanesType && (
        <Sec aria-label="Options">
          <Caption>Options</Caption>
          <ToggleRow label="Floor guides" aria="Floor guides" on={s.floorGuides} onClick={() => set({ floorGuides: !s.floorGuides })} />
        </Sec>
      )}
      <SetupSec obj={obj} last />
    </div>
  )
}
