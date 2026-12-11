// PropsCard.jsx — (panels-simple) the right panel's Properties card: one simple card per selection, every field visible,
// grouped under LOOK / SHOW / RULES (design/full.png — 1:1). Under the Summary card, only while something is selected. Each
// field writes through the app's existing write for it (the same undo step, the same refusals); a field with no data
// behind it yet is left out (docs/FEATURES.md, panels-simple Questions). Types the mockups do not draw keep their own
// fields (components/RightPanel/PropertiesPanel.jsx) inside the same card, with no More fold.
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../../store/useCanvasStore'
import { P, FONT, MIXED, Card, Head, Grid, Field, Sec, Text, Box, LenBox, IntBox, WordBox, Shown, Select, ToggleRow, Seg, Btn, ColourField, LockBtn, fmtIn, readIn, boxStyle } from './parts'
import { openWindow } from './panelState'
import { pickedBays, selectRows, selectBays } from '../../canvas2/selectionLevel'
import { isBeamRack, typeIdAt, paintRack, sidesOf } from '../../utils/elevations'
import { selectionCells, cellTypes, commitAssign } from '../../utils/elevSelection'
import { nameOf } from '../../utils/project'
import { setRackDepths } from '../../utils/rackDepthAction'
import { withAnchoredPosition } from '../../utils/bayAnchor'
import { changeBayUpdate } from '../../components/RightPanel/panels/RackRowPanelCore'
import { BEAM_PRESETS_IN } from '../../utils/bayBeam'
import { useViewPrefs } from '../viewPrefs'
import { useColumnCheck } from '../../generate/useColumnCheck'
import { useClearanceView, setShowClearances } from '../../canvas2/clearanceView'
import { positionsPerBeam } from '../../utils/palletFit'
import { isDeep } from '../../utils/deep'
import { DeepFields, RowGroupMain } from '../cards'
import { RowsFields } from '../rowsCard'
import { laneSpec, laneChange, laneSizeIn, LANE_NAMES, laneEngineOn } from '../../racks/laneEngine'
import { SetupField } from '../SetupField'
import { SETUP_TYPE_SET } from '../../racks/setups'
import { buildingName, isBuilding } from '../../utils/buildings'
import { sizeUpdate, setBuildingSize } from '../../utils/buildingSize'
import { runOf } from '../../utils/panelScope'
import { gridBuilding, gridParams, respaceAxis, setWallLines, onWalls, sizeGrid, gridLines, chainEdit, gridResult, unevenAxis } from '../../utils/columnGrid'
import { expandColumnGrid } from '../../generate/columnCheck'
import { layoutColumns } from '../../generate/usableCapacity'
import { useColumnPick, pickedColumn, selectLevel } from '../../canvas2/columnPick'
import { useColumnMove } from '../../utils/columnMove'
import { gapSpotsAll, useGapSpotsVersion } from '../../canvas2/gapSpots'
import { planGapType, useGapMove, setGapMove } from '../../utils/gapType'
import { planUserDim, isUserDim, userDimGeom } from '../../utils/userDims'
import { doorTypes, doorHeightFt, DOOR_HEIGHT_FT, isDoor } from '../../utils/doorTool'
import { doorRefit } from '../doorCard'
import { doorWall, spanOf, doorNumbers } from '../../utils/doorWall'
import { doorClearOf } from '../../utils/doorClear'
import { WALL_STYLES, wallStyleOf, wallColorOf } from '../../render/wallStyle'   // (round2, item 6)
import { ZONE_KINDS, zoneTypePatch } from '../../utils/zones'   // (zones-fix 1) the zone card is back
import { zoneSized } from '../../utils/floorClamp'
import { rackFootprint } from '../../generate/columnCheck'
import { regenSummary } from '../../generate/regenerate'
import { regenerateRackingLocked } from '../../generate/traceGenerate'
import { fillGenFields, setGenField, genBrief } from '../../utils/genFields'
import { projectOf } from '../../utils/project'
import { useRackingSettings } from '../../utils/fillTool'
import { useRules } from '../../rules/useRules'
import { useMheOptions } from '../../rules/useMheOptions'
import { setLabelSizeIn, sizeText, SizeInput } from '../textSizeCard'
import { alignTexts, rotateTexts } from '../../utils/drawTool'
import { textInches, useTextSizes } from '../../utils/textSizes'
import { toggleLock, isLockedIn } from '../../utils/layers'
import { notify } from '../../utils/notice'
import { rememberStylesOf } from '../../utils/drawStyles'
import { copySelection } from '../selectionActions'
import { deleteSelectionWithAreas } from '../../utils/deleteSelection'
import { PropertiesPanel } from '../../components/RightPanel/PropertiesPanel'
import { useCrossAislePick } from '../../utils/crossAisleTool'
import { useTunnelPick } from '../../utils/tunnel'
import { useRowGroup, groupRowsNow } from '../../utils/rowGroupTool'
import { T_FS, T_FW } from '../type.js'
import { C as SX, SHADOW, CX, LINE_W, STATE } from '../../theme/style.js'

const S = () => useCanvasStore.getState()
const same = (list, f) => { const v = list.map(f); return v.every(x => x === v[0]) ? v[0] : MIXED }
const ftOf = (px, gs) => (px / gs) * 12   // world px → inches
const isRack = (o) => typeof o?.type === 'string' && o.type.startsWith('rack_')
const isZone = (o) => typeof o?.type === 'string' && o.type.startsWith('zone_')

/** Commit `patches` (Map id → patch) as ONE undo step. */
function commitMany(patches) {
  const st = S()
  let first = null
  const objects = st.objects.map(o => { const p = patches.get(o.id); if (!p) return o; first = first || o.id; return { ...o, ...p } })
  if (!first) return
  useCanvasStore.setState({ objects })
  S().commitObjectUpdate(first, {})
}

/* ── the card's shell: its title, the lock at its top right; locked: every field greyed and still ── */
function Shell({ title, objs, children, aria = 'Properties', kind }) {
  const layers = useCanvasStore(s => s.layers)
  const locked = objs.length > 0 && objs.every(o => isLockedIn(layers, o))
  return (
    <Card aria={aria} data-props-kind={kind}>
      <Head title={title} right={objs.length ? <LockBtn locked={locked} onClick={() => toggleLock(useCanvasStore)} /> : null} />
      <fieldset disabled={locked} data-locked={locked || undefined} title={locked ? 'Locked' : undefined} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'flex', flexDirection: 'column', opacity: locked ? STATE.disabledOpacity : 1 }}>
        {children}
      </fieldset>
    </Card>
  )
}

/* ── shared fields ── */
function LayerField({ objs }) {
  const layers = useCanvasStore(s => s.layers)
  const v = same(objs, o => o.layerId || '')
  return (
    <Field label="Layer">
      <Select aria="Layer" value={v === MIXED ? '__mixed' : v} onChange={id => { if (id === '__mixed') return; commitMany(new Map(objs.map(o => [o.id, { layerId: id }]))) }}>
        {v === MIXED && <option value="__mixed">{MIXED}</option>}
        {!layers.some(l => l.id === v) && v !== MIXED && <option value={v}>—</option>}
        {layers.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
      </Select>
    </Field>
  )
}
/** Label size: the objects' own text height (inches), or Default — the Text panel's size for `type`. */
function LabelSize({ objs, type, label = 'Label size' }) {
  const sizes = useTextSizes(s => s.sizes)
  const v = same(objs, o => o.labelSizeIn ?? null)
  const def = textInches(type, null, sizes)
  return (
    <Field label={label} title={`Empty: Default — the Text panel's size (${sizeText(def)})`}>
      {/* (panels-simple REG fallout) the app's own size dropdown (Rule 8: 6 8 9 … 72; Rule 9: attached to its field) — empty: Default */}
      <CardSize aria={label === 'Label size' ? 'Text size' : label} inches={v > 0 ? v : null} placeholder={v === MIXED ? MIXED : `Default (${sizeText(def)})`}
        onCommit={(n) => setLabelSizeIn(useCanvasStore, objs.map(o => o.id), n)} />
    </Field>
  )
}
/** The Text size dropdown (textSizeCard.jsx SizeInput — typed, or picked from its list) in the card's box look. */
const CardSize = (props) => <SizeInput width="100%" inputStyle={boxStyle(false, { paddingRight: 22 })} {...props} />
const Look = ({ children }) => <Sec title="Look">{children}</Sec>
const Show = ({ children }) => <Sec title="Show" gap={4}>{children}</Sec>
const Rules = ({ children }) => <Sec title="Rules" gap={8}>{children}</Sec>
function RowNumberToggle() {
  const { rowLabels, setRowLabels } = useViewPrefs(useShallow(s => ({ rowLabels: s.rowLabels, setRowLabels: s.setRowLabels })))
  return <ToggleRow label="Row number" on={rowLabels} onClick={() => setRowLabels(!rowLabels)} title="The row numbers R1, R2 … (every row — the View card's Row numbers)" />
}
function ClearanceToggle() {
  const on = useClearanceView(s => s.show)
  return <ToggleRow label="Clearance box" on={on} onClick={() => setShowClearances(!on)} title="Every column's clear distance to the nearest rack (the View card's Column clearances)" />
}

/* ── the elevation (Levels) of what is selected: the saved elevations, one undo ── */
function useCells() {
  const st = useCanvasStore(useShallow(s => ({ objects: s.objects, selectedIds: s.selectedIds, activeBaySelection: s.activeBaySelection, T: s.elevations })))
  return useMemo(() => ({ T: st.T, objects: st.objects, cells: selectionCells(st) }), [st])
}
function LevelsField({ sameAsRow = false }) {
  const { T, objects, cells } = useCells()
  const types = T ? cellTypes(objects, T, cells) : []
  if (!T) {
    // no saved elevations yet: the racks' own levels
    const ls = [...cells.keys()].map(id => objects.find(o => o.id === id)?.levels || 1)
    return <Field label="Levels"><Shown aria="Levels">{ls.length && ls.every(v => v === ls[0]) ? ls[0] : MIXED}</Shown></Field>
  }
  // a bay: "Same as row" while none of its bay-sides has its own elevation
  const own = sameAsRow && [...cells].some(([id, list]) => { const r = objects.find(o => o.id === id); return r && list.some(([s, b]) => typeIdAt(r, b, s, T) !== rowType(r, s, T)) })
  const value = sameAsRow && !own ? '__row' : types.length === 1 ? types[0].id : '__mixed'
  const name = (t) => levelsLabel(T, t)
  const pick = (v) => {
    if (v === '__mixed') return
    const st = S()
    if (v === '__row') {
      const next = st.objects.map(o => { const list = cells.get(o.id); if (!list) return o; const bays = [...new Set(list.map(c => c[1]))], sides = [...new Set(list.map(c => c[0]))]; return paintRack(o, st.elevations, { sides: sides.length === sidesOf(o) ? null : sides, bays, reset: true }) })
      st.commitElevations(st.elevations, next)
      return
    }
    commitAssign(useCanvasStore, cells, v)
  }
  return (
    <Field label="Levels">
      <Select aria="Levels" value={value} onChange={pick}>
        {value === '__mixed' && <option value="__mixed">{MIXED}</option>}
        {sameAsRow && <option value="__row">Same as row</option>}
        {T.types.map(t => <option key={t.id} value={t.id}>{name(t)}</option>)}
      </Select>
    </Field>
  )
}
/** (round2) An elevation as the Levels list shows it: its level count and its name — 5 · Main (an auto name's own count
 *  not said twice: 5 levels · 48×40 → 5 · 48×40; 4 levels → 4 levels). */
export function levelsLabel(T, t) {
  const n = (t.levels || []).length, name = String(nameOf(T, t) || '')
  const rest = name.replace(new RegExp('^' + n + ' levels?(?: · )?'), '')
  return rest ? n + ' · ' + rest : n + (n === 1 ? ' level' : ' levels')
}
const rowType = (r, s, T) => { const v = r.elevSides?.[s] ?? r.elevType ?? '*'; return v === '*' ? T.defaultId : v }
/** (round2) a button beside a field: at the bottom of its grid row, so its bottom lines up with the field's box */
const BtnCell = ({ children }) => <div data-btn-cell style={{ display: 'flex', alignItems: 'flex-end', minWidth: 0 }}>{children}</div>

const ElevationBtn = () => <Btn aria-label="Elevation" title="The elevations, as a window over the plan" data-open-elevation win="elevation" style={{ width: '100%' }}>Elevation</Btn>

/* ── a rack row / back-to-back (or several rows) ── */
function BeamField({ newBeam, setNewBeam }) {
  const shown = newBeam
  return (
    <Field label="Beam" title="The beam of a bay added with Bays">
      <Select aria="New bay beam" value={BEAM_PRESETS_IN.includes(shown) ? String(shown) : 'other'} onChange={v => { const n = Number(v); if (Number.isFinite(n)) setNewBeam(n) }}>
        {!BEAM_PRESETS_IN.includes(shown) && <option value="other">{fmtIn(shown)}</option>}
        {BEAM_PRESETS_IN.map(b => <option key={b} value={String(b)}>{fmtIn(b)}</option>)}
      </Select>
    </Field>
  )
}
function setBaysOf(racks, count, beam, gs) {
  const patches = new Map()
  for (const r of racks) {
    const beams = r.beams || [96], upIn = r.uprightWidth || 3, c = Math.max(1, Math.min(200, Math.round(count)))
    if (c === beams.length) continue
    const nb = c > beams.length ? [...beams, ...Array(c - beams.length).fill(beam)] : beams.slice(0, c)
    const w = ((upIn * (nb.length + 1) + nb.reduce((s, b) => s + b, 0)) / 12) * gs
    patches.set(r.id, withAnchoredPosition(r, { beams: nb, width: w }))
  }
  commitMany(patches)
}
function setFlueOf(racks, f) {
  const patches = new Map()
  for (const r of racks) {
    if (r.type !== 'rack_double_row') continue
    const flue = r.flueSpaceIn || 9, gs = S().gridSize || 40
    if (flue === f) continue
    const rowH = (r.height - (flue / 12) * gs) / 2
    patches.set(r.id, withAnchoredPosition(r, { flueSpaceIn: f, flueBaseIn: f, height: rowH * 2 + (f / 12) * gs }))
  }
  commitMany(patches)
}
function RackCard({ racks }) {
  const gs = useCanvasStore(s => s.gridSize) || 40
  const [newBeam, setNewBeam] = useState(() => { const b = racks[0].beams || [96]; return b[b.length - 1] || 96 })
  const { showMarks, setShowMarks, pickBothSides, setPickBothSides } = useColumnCheck()
  const pairs = racks.every(r => r.type === 'rack_double_row'), singles = racks.every(r => r.type !== 'rack_double_row')
  const bays = same(racks, r => (r.beams || []).length)
  const depth = same(racks, r => r.depthIn ?? 42)
  const flue = same(racks, r => r.flueSpaceIn || 9)
  const up = same(racks, r => r.uprightWidth || 3)
  /* several rows (or a row group): their shared fields — Bays, Levels (typed: the elevation with that many), Beam length
     (every bay), Frame depth, Elevation — Mixed until one is typed, then every row's, one undo (studio/rowsCard.jsx; they
     had no other click path) — in place of the one row's Bays, Beam, Depth and Levels */
  const multi = racks.length > 1
  return (
    <>
      {multi && <RowsFields ids={racks.map(r => r.id)} />}
      <Grid>
        {!multi && <Field label="Bays"><IntBox aria="Bays" value={bays} min={1} max={200} onCommit={n => setBaysOf(racks, n, newBeam, gs)} /></Field>}
        {!multi && <BeamField racks={racks} newBeam={newBeam} setNewBeam={setNewBeam} />}
        {!multi && <Field label="Depth"><LenBox aria="Rack depth" inch value={depth} onCommit={v => setRackDepths(useCanvasStore, racks.map(r => r.id), v)} /></Field>}
        {pairs ? (
          <Field label="Flue"><Select aria="Flue" value={flue === MIXED ? '__m' : String(flue)} onChange={v => v !== '__m' && setFlueOf(racks, Number(v))}>
            {flue === MIXED && <option value="__m">{MIXED}</option>}
            {[6, 9, 12].map(f => <option key={f} value={String(f)}>{f}″</option>)}
            {flue !== MIXED && ![6, 9, 12].includes(flue) && <option value={String(flue)}>{flue}″</option>}
          </Select></Field>
        ) : singles ? (
          <Field label="Upright"><Select aria="Upright" value={up === MIXED ? '__m' : String(up)} onChange={v => {
            if (v === '__m') return
            const u = Number(v), patches = new Map()
            for (const r of racks) { const b = r.beams || [96]; patches.set(r.id, withAnchoredPosition(r, { uprightWidth: u, width: ((u * (b.length + 1) + b.reduce((s, x) => s + x, 0)) / 12) * gs })) }
            commitMany(patches)
          }}>{up === MIXED && <option value="__m">{MIXED}</option>}{[3, 4].map(u => <option key={u} value={String(u)}>{u}″</option>)}</Select></Field>
        ) : <Field label="Flue"><Shown muted>{MIXED}</Shown></Field>}
        {!multi && <LevelsField />}
        <BtnCell><ElevationBtn /></BtnCell>
      </Grid>
      {/* a double-deep rack: Number deep, Deep spacing, Back-to-back (its old card's — they had no other click path) */}
      {racks.length === 1 && isDeep(racks[0]) && <DeepFields obj={racks[0]} showLevels={false} />}
      <Look><Grid><LayerField objs={racks} /></Grid></Look>
      <Show>
        <RowNumberToggle />
        <ToggleRow label="Markings" on={showMarks} onClick={() => setShowMarks(!showMarks)} title="The red X marks and flags on the racks (every rack — the View card's Checks)" />
      </Show>
      <Rules>
        <ToggleRow label="Pick from both sides" aria="Require pick from both sides" on={pickBothSides} onClick={() => setPickBothSides(!pickBothSides)}
          title="A column with clear space on only one side is accessible by default. On: those are flagged too (every rack)." />
      </Rules>
    </>
  )
}

/* ── one side of a back-to-back (every bay of one side picked) ── */
function SideCard({ rack, side }) {
  const gs = useCanvasStore(s => s.gridSize) || 40
  const [newBeam, setNewBeam] = useState(() => { const b = rack.beams || [96]; return b[b.length - 1] || 96 })
  return (
    <>
      <Grid>
        <Field label="Bays"><IntBox aria="Bays" value={(rack.beams || []).length} min={1} max={200} onCommit={n => { setBaysOf([rack], n, newBeam, gs); pickSide(rack.id, side) }} /></Field>
        <BeamField racks={[rack]} newBeam={newBeam} setNewBeam={setNewBeam} />
        <Field label="Depth"><LenBox aria="Rack depth" inch value={rack.depthIn ?? 42} onCommit={v => setRackDepths(useCanvasStore, [rack.id], v)} /></Field>
        <LevelsField />
        <BtnCell><ElevationBtn /></BtnCell>
        <BtnCell><Btn aria-label="Both sides" title="Select the whole back-to-back" onClick={() => selectRows(useCanvasStore, [rack.id])} style={{ width: '100%' }}>Both sides</Btn></BtnCell>
      </Grid>
      <Look><Grid><LayerField objs={[rack]} /></Grid></Look>
      <Show><RowNumberToggle /></Show>
    </>
  )
}
const pickSide = (id, side) => { const r = S().objects.find(o => o.id === id); if (r) selectBays(useCanvasStore, r.beams.map((_, b) => ({ objId: id, bayIdx: b, side }))) }

/* ── one bay / several bays ── */
function BayCard({ bays }) {
  const objects = useCanvasStore(s => s.objects), gs = useCanvasStore(s => s.gridSize) || 40
  const byId = new Map(objects.map(o => [o.id, o]))
  const list = bays.map(e => ({ ...e, r: byId.get(e.objId) })).filter(e => e.r)
  const beam = same(list, e => e.r.beams[e.bayIdx])
  const per = same(list, e => positionsPerBeam(e.r.beams[e.bayIdx], e.r.palletWIn || 40))
  const setBeam = (v) => {
    const by = new Map()
    for (const e of list) { if (!by.has(e.objId)) by.set(e.objId, new Set()); by.get(e.objId).add(e.bayIdx) }
    const patches = new Map()
    for (const [id, set] of by) {
      let r = byId.get(id)
      for (const b of [...set].sort((a, c) => a - c)) { if (r.beams[b] === v) continue; r = { ...r, ...changeBayUpdate(r, b, v, gs) } }
      if (r !== byId.get(id)) { const { id: _i, ...p } = r; void _i; patches.set(id, p) }
    }
    commitMany(patches)
  }
  const owners = [...new Set(list.map(e => e.objId))]
  return (
    <>
      <Grid>
        <Field label="Beam"><Select aria={list.length === 1 ? `Bay ${list[0].bayIdx + 1} beam` : 'Beam'} value={beam === MIXED ? '__m' : BEAM_PRESETS_IN.includes(beam) ? String(beam) : 'other'} onChange={v => { const n = Number(v); if (Number.isFinite(n)) setBeam(n) }}>
          {beam === MIXED && <option value="__m">{MIXED}</option>}
          {beam !== MIXED && !BEAM_PRESETS_IN.includes(beam) && <option value="other">{fmtIn(beam)}</option>}
          {BEAM_PRESETS_IN.map(b => <option key={b} value={String(b)}>{fmtIn(b)}</option>)}
        </Select></Field>
        <Field label="Pallets per level"><Shown aria="Pallets per level">{per}</Shown></Field>
        <LevelsField sameAsRow />
        <BtnCell><ElevationBtn /></BtnCell>
      </Grid>
      <div style={{ marginTop: 8 }}><Btn aria-label="Select row" onClick={() => selectRows(useCanvasStore, owners)} style={{ width: '100%' }}>Select row</Btn></div>
    </>
  )
}

/* ── push-back, drive-in, drive-through, pallet flow: the size and its count, two-way ── */
/** The count nearest typed size `want` (inches) for field `k` ('lanes' | 'deep' | 'levels') → { n, patch } — the rack's
 *  size snapped to that count's exact fit. */
export function laneFit(o, k, want, gs = 40) {
  const size = (n) => {
    const u = laneChange(o, { [k]: n }, gs), s = laneSpec({ ...o, ...u }, gs)
    return k === 'levels' ? s.heightIn : k === 'lanes' ? laneSizeIn(s).w : laneSizeIn(s).h
  }
  let best = 1, bd = Infinity
  for (let n = 1; n <= (k === 'levels' ? 20 : 200); n++) { const d = Math.abs(size(n) - want); if (d < bd) { bd = d; best = n } else if (size(n) > want) break }
  return { n: best, patch: laneChange(o, { [k]: best }, gs) }
}
function LaneCardNew({ obj }) {
  const gs = useCanvasStore(s => s.gridSize) || 40
  const s = laneSpec(obj, gs), sz = laneSizeIn(s)
  const set = (p) => S().commitObjectUpdate(obj.id, laneChange(obj, p, gs))
  const fit = (k) => (inches) => { const cur = S().objects.find(o => o.id === obj.id); if (cur) S().commitObjectUpdate(obj.id, laneFit(cur, k, inches, gs).patch) }
  const pb = obj.type === 'rack_pushback'
  return (
    <>
      <Grid>
        <Field label="Width"><LenBox aria="Width" value={sz.w} onCommit={fit('lanes')} /></Field>
        <Field label="Lanes"><IntBox aria="Lanes" value={s.lanes} min={1} max={200} onCommit={n => set({ lanes: n })} /></Field>
        <Field label="Depth"><LenBox aria="Depth" value={sz.h} onCommit={fit('deep')} /></Field>
        <Field label="Deep"><IntBox aria="Deep (pallets)" value={s.deep} min={1} max={20} onCommit={n => set({ deep: n })} /></Field>
        <Field label="Height"><LenBox aria="Height" value={s.heightIn} onCommit={fit('levels')} /></Field>
        <Field label="Levels"><IntBox aria="Levels" value={s.levels} min={1} max={20} onCommit={n => set({ levels: n, heightIn: null })} /></Field>
        <Field label="Pallet" span={2}>
          <Box aria="Pallet" shown={`${s.palletWIn} × ${s.palletDIn}`} read={t => { const m = String(t).match(/^\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(?:in|″|")?\s*$/i); return m && +m[1] > 0 && +m[2] > 0 ? { v: [+m[1], +m[2]] } : { bad: true } }}
            onCommit={([w, d]) => set({ palletWIn: w, palletDIn: d })} />
        </Field>
      </Grid>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        {/* every lane rack: the Details window (its full card — a push-back's depth chain, Max deep, heights, Setup, and its
            Elevation button for the front and side views); was: a push-back's opened the elevation, leaving its chain and
            heights with no click path */}
        <Btn aria-label="Details" title={pb ? 'Every setting of this push-back — its Elevation opens the front and side views' : 'Every setting of this rack'} win={{ kind: 'details', id: obj.id }} style={{ flex: 1 }}>Details</Btn>
        {/* the Elevations window (its elevation, the saved elevations, the rack styles), as a beam rack's Elevation — without
            it a layout of lane racks only had no way to it */}
        <Btn aria-label="Elevation" title="The elevations, as a window over the plan" data-open-elevation win="elevation" style={{ flex: 1 }}>Elevation</Btn>
      </div>
      <Look><Grid><LayerField objs={[obj]} /></Grid></Look>
      <Show><RowNumberToggle /></Show>
      {SETUP_TYPE_SET.has(obj.type) && <Rules><Field label="BOM setup"><SetupField obj={obj} /></Field></Rules>}
    </>
  )
}

/* ── a building ── */
/* (round2, item 6 — design/round2-final.png frames 4 and 6) the card: Name, Width / Length, Clear height / Sprinklers, the
   WALL section (Solid · Hollow · Hatch · Line, each a small picture of the style over its name; Thickness 3 6 9 12″; Colour,
   the shared 10, navy by default), the area. The racks' run is the ⇅ / ⇄ beside the name in the title (BuildingTitle): a
   click flips it. Was: a Racks run row (read only) and a SHOW section (Inside sizes — it drew nothing; the building's own
   Text size — the Text panel's Building size sets every building's). */
const WALLS_IN = [3, 6, 9, 12]
/** A building's racks' run, by count: 'vertical' | 'horizontal' | null (no racks). */
function runMost(objects, fp) {
  const r = runOf(objects, fp)
  if (r) return r
  let h = 0, v = 0
  for (const o of objects) if (isRack(o) && (o.parentId === fp.id)) { if (rackFootprint(o).rotated) v++; else h++ }
  return h || v ? (v > h ? 'vertical' : 'horizontal') : null
}
/** The racks of building `fp` turned the other way: Regenerate (generate/regenerate.js — its generated racks replaced, hand
 *  placed racks, zones, doors and columns kept) with the other row direction, one undo. The Generate card's Row direction
 *  follows, so a later Regenerate keeps it. */
export async function flipRacks(fp, { rules, mheOptions }) {
  const st = S(), run = runMost(st.objects, fp)
  if (!run) return null
  const to = run === 'vertical' ? 'horizontal' : 'vertical'
  if (!st.selectedIds.includes(fp.id)) st.selectObject(fp.id, false)
  const project = projectOf(st.elevations)
  fillGenFields(project)
  setGenField('orientation', to)
  const res = await regenerateRackingLocked({ ...genBrief(project, mheOptions), orientation: to }, { rules, beamIn: useRackingSettings.getState().beamIn ?? 96 })
  // the building stays selected, its card open (Regenerate may clear the selection)
  if (S().objects.some(o => o.id === fp.id) && !S().selectedIds.includes(fp.id)) S().selectObject(fp.id, false)
  return res
}
/** (round2 fix, PP) The flip asks first: it regenerates the building's racks, so hand changes there are replaced.
 *  Flip or Cancel; Esc or a click on the dimmed plan cancels. Over everything (portalled to the themed root). */
function FlipAsk({ name, onFlip, onCancel }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onCancel() } }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [onCancel])
  const root = document.querySelector('[data-theme]') || document.body
  const btn = { height: 32, padding: '0 14px', borderRadius: 6, cursor: 'pointer', fontFamily: FONT, fontSize: T_FS.button, fontWeight: T_FW.button }
  return createPortal(
    <div data-flip-ask onMouseDown={e => { if (e.target === e.currentTarget) onCancel() }} style={{ position: 'fixed', inset: 0, zIndex: 220, background: 'var(--overlay)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div role="alertdialog" aria-modal="true" aria-label="Flip rack direction?" style={{ width: 380, maxWidth: '100%', background: P.card, color: P.text, borderRadius: 10, padding: 16, fontFamily: FONT, display: 'flex', flexDirection: 'column', gap: 10, boxShadow: SHADOW.float }}>
        <div style={{ fontSize: T_FS.title, fontWeight: T_FW.title }}>Flip rack direction in {name}?</div>
        <div style={{ fontSize: T_FS.value, fontWeight: T_FW.value, color: P.muted, lineHeight: 1.45 }}>This regenerates its racks; manual changes in this building will be replaced.</div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" onClick={onCancel} style={{ ...btn, border: `${LINE_W.line}px solid ${P.border}`, background: "transparent", color: P.text }}>Cancel</button>
          <button type="button" autoFocus onClick={onFlip} style={{ ...btn, border: 0, background: P.on, color: SX.white }}>Flip</button>
        </div>
      </div>
    </div>, root)
}
function BuildingTitle({ obj }) {
  const name = useCanvasStore(s => buildingName(s.objects, obj.id))
  const objects = useCanvasStore(s => s.objects)
  const { rules } = useRules(), mheOptions = useMheOptions()
  const run = runMost(objects, obj)
  const canFlip = !!run && regenSummary(objects, obj).racks.length > 0
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState(false)
  const flip = async () => { setAsk(false); if (busy) return; setBusy(true); try { await flipRacks(obj, { rules, mheOptions }) } finally { setBusy(false) } }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, maxWidth: '100%' }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{name}</span>
      {ask && <FlipAsk name={name} onFlip={flip} onCancel={() => setAsk(false)} />}
      {run && (
        <button type="button" aria-label="Flip racks" data-racks-run={run} disabled={!canFlip || busy}
          title={canFlip ? `Racks run ${run} — click to flip them ${run === 'vertical' ? 'horizontal' : 'vertical'}` : `Racks run ${run} (no generated racks to flip)`}
          onClick={() => { if (!busy) setAsk(true) }}
          className="st-hov" style={{ flexShrink: 0, height: 20, minWidth: 18, padding: '0 2px', border: 0, borderRadius: 4, background: 'transparent', color: P.blue, fontSize: T_FS.title, fontWeight: T_FW.title, lineHeight: 1, cursor: canFlip ? 'pointer' : 'default', opacity: canFlip ? 1 : 0.5, fontFamily: FONT }}>
          {run === 'vertical' ? '⇅' : '⇄'}
        </button>
      )}
    </span>
  )
}
/** A wall style's small picture (frame 4): Solid a filled bar, Hollow its outline, Hatch the outline hatched, Line one line. */
function WallPic({ style, color }) {
  const W = 36, H = 8
  return (
    <svg aria-hidden width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      {style === 'solid' && <rect x="0" y="0" width={W} height={H} fill={color} />}
      {(style === 'hollow' || style === 'hatch') && <rect x="0.75" y="0.75" width={W - 1.5} height={H - 1.5} fill="none" stroke={color} strokeWidth="1.5" />}
      {style === 'hatch' && [0, 5, 10, 15, 20, 25, 30, 35].map(k => <line key={k} x1={k - 4} y1={H - 1} x2={k + 2} y2={1} stroke={color} strokeWidth="1" />)}
      {style === 'line' && <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke={color} strokeWidth="2" />}
    </svg>
  )
}
function WallStyles({ value, onChange }) {
  return (
    <div role="group" aria-label="Wall style" style={{ display: 'flex', padding: 3, gap: 2, boxSizing: 'border-box', borderRadius: 6, background: P.inset, minWidth: 0 }}>
      {WALL_STYLES.map(o => {
        const on = value === o.id
        return (
          <button key={o.id} type="button" aria-pressed={on} aria-label={o.label} title={`${o.label} wall`} onClick={() => onChange(o.id)}
            style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, padding: '7px 2px 5px', border: 0, borderRadius: 4, background: on ? P.seg : 'transparent', color: on ? P.strong : P.muted, fontSize: T_FS.value, fontWeight: T_FW.value, fontFamily: FONT, cursor: 'pointer' }}>
            <WallPic style={o.id} color={on ? SX.text : P.muted} />
            <span>{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}
function BuildingCard({ obj }) {
  const gs = useCanvasStore(s => s.gridSize) || 40
  const name = useCanvasStore(s => buildingName(s.objects, obj.id))
  const wallIn = Math.round((obj.wallThicknessFt ?? 0.25) * 12)
  const set = (p) => S().commitObjectUpdate(obj.id, p)
  const area = Math.round((obj.width / gs) * (obj.height / gs))
  return (
    <>
      <Grid>
        <Field label="Name" span={2}><WordBox aria="Building name" value={name} onCommit={t => { if (t !== name) set({ label: t }) }} /></Field>
        <Field label="Width"><LenBox aria="Width (ft)" value={ftOf(obj.width, gs)} onCommit={v => setBuildingSize(useCanvasStore, obj.id, sizeUpdate(obj, { widthFt: v / 12 }, gs))} /></Field>
        <Field label="Length"><LenBox aria="Length (ft)" value={ftOf(obj.height, gs)} onCommit={v => setBuildingSize(useCanvasStore, obj.id, sizeUpdate(obj, { lengthFt: v / 12 }, gs))} /></Field>
        <Field label="Clear height"><LenBox aria="Clear height" value={obj.clearHeightIn ?? null} placeholder="not set" onCommit={v => set({ clearHeightIn: v })} /></Field>
        <Field label="Sprinklers"><Box aria="Sprinklers" shown={obj.sprinklersIn > 0 ? fmtIn(obj.sprinklersIn) : ''} placeholder="not set"
          read={t => (!String(t).trim() ? { v: null } : readIn(t, { min: 0.01 }))} onCommit={v => set({ sprinklersIn: v ?? undefined })} /></Field>
      </Grid>
      <Sec title="Wall">
        <WallStyles value={wallStyleOf(obj)} onChange={v => v !== wallStyleOf(obj) && set({ wallStyle: v })} />
        <Grid>
          <Field label="Thickness">
            <Select aria="Wall thickness" value={WALLS_IN.includes(wallIn) ? String(wallIn) : 'other'} onChange={v => { const n = Number(v); if (Number.isFinite(n) && n !== wallIn) set({ wallThicknessFt: n / 12, strokeWidth: Math.max(2, (n / 12) * gs * 0.5) }) }}>
              {!WALLS_IN.includes(wallIn) && <option value="other">{wallIn}″</option>}
              {WALLS_IN.map(v => <option key={v} value={String(v)}>{v}″</option>)}
            </Select>
          </Field>
          <Field label="Colour"><ColourField aria="Wall colour" value={wallColorOf(obj)} onPick={c => c && c !== wallColorOf(obj) && set({ wallColor: c })} /></Field>
        </Grid>
      </Sec>
      <Text data-building-area style={{ marginTop: 12 }}>{area.toLocaleString('en-US')} sq ft</Text>
    </>
  )
}

/* ── a column grid ── */
function GridCard({ obj }) {
  const objects = useCanvasStore(s => s.objects), gs = useCanvasStore(s => s.gridSize) || 40
  const fp = gridBuilding(objects, obj), p = gridParams(obj, fp, gs), res = gridResult(obj, objects, gs, expandColumnGrid)
  const walls = onWalls(obj, fp)
  const removed = obj.removedCols?.length || 0
  const axis = (k, v) => { const cur = S().objects.find(o => o.id === obj.id), f = gridBuilding(S().objects, cur); S().commitObjectUpdate(obj.id, respaceAxis(cur, f, k, (v / 12) * gs, onWalls(cur, f), gs)) }
  const count = (k) => (n) => {
    // keeps the spacing: lines added (at the last spacing) or taken away at the end; refused past the wall
    const cur = S().objects.find(o => o.id === obj.id), f = gridBuilding(S().objects, cur)
    const key = k === 'x' ? 'spacingX' : 'spacingY', sp = [...(cur[key] || [])], want = n - 1
    if (want < 0) return
    if (want < sp.length) sp.length = want
    else { const step = sp[sp.length - 1] || (k === 'x' ? p.spX : p.spY) * gs || 25 * gs; while (sp.length < want) sp.push(step) }
    const ls = gridLines({ ...cur, [key]: sp })[k === 'x' ? 'xs' : 'ys']
    if (f) { const ex = k === 'x' ? [f.x, f.x + f.width] : [f.y, f.y + f.height]; if (ls[ls.length - 1] > ex[1] + 0.5) { notify('That many lines would pass the wall — not changed.'); return } }
    S().commitObjectUpdate(obj.id, { [key]: sp })
  }
  return (
    <>
      <Grid>
        <Field label="Across"><LenBox aria="Column X spacing" value={unevenAxis(obj, fp, 'x') ? MIXED : p.spX * 12} onCommit={v => axis('x', v)} /></Field>
        <Field label="Down"><LenBox aria="Column Y spacing" value={unevenAxis(obj, fp, 'y') ? MIXED : p.spY * 12} onCommit={v => axis('y', v)} /></Field>
        <Field label="Size"><Box aria="Column size" shown={`${Math.round(p.wIn * 100) / 100} × ${Math.round(p.dIn * 100) / 100}`}
          read={t => { const m = String(t).match(/^\s*(\d+(?:\.\d+)?)\s*(?:[x×*]\s*(\d+(?:\.\d+)?))?\s*(?:in|″|")?\s*$/i); return m && +m[1] > 0 ? { v: [+m[1], +(m[2] || m[1])] } : { bad: true } }}
          onCommit={([w, d]) => S().commitObjectUpdate(obj.id, sizeGrid(S().objects.find(o => o.id === obj.id), w, d, gs))} /></Field>
        <Field label="Count" title="Across × down — keeps the spacing; lines added or taken away at the end">
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <IntBox aria="Column lines across" value={res.nx} min={1} max={200} onCommit={count('x')} />
            <span style={{ color: P.muted, fontSize: T_FS.value, fontWeight: T_FW.value }}>×</span>
            <IntBox aria="Column lines down" value={res.ny} min={1} max={200} onCommit={count('y')} />
          </div>
        </Field>
        <Field label="Columns on the walls" span={2}>
          <Seg aria="Columns on the walls" value={walls} onChange={on => { const cur = S().objects.find(o => o.id === obj.id), f = gridBuilding(S().objects, cur); if (cur && f && on !== onWalls(cur, f)) S().commitObjectUpdate(obj.id, setWallLines(cur, f, on, gs)) }}
            options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]} />
        </Field>
      </Grid>
      <Text data-column-count style={{ marginTop: 8 }}>{res.count} columns · {res.range}</Text>
      {/* the columns deleted on their own: their count and Restore (the only way back for them — was the old card's) */}
      {removed > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <Text style={{ flex: 1 }}>Deleted columns <span data-column-removed style={{ color: P.strong, fontWeight: T_FW.value }}>{removed}</span></Text>
          <Btn aria-label="Restore deleted columns" title="Put the deleted columns back" onClick={() => S().commitObjectUpdate(obj.id, { removedCols: [] })}>Restore</Btn>
        </div>
      )}
      <Show><ClearanceToggle /><Grid><LabelSize objs={[obj]} type="column" /></Grid></Show>
    </>
  )
}

/* ── one column of a grid ── */
function ColumnCard({ grid, pick }) {
  const objects = useCanvasStore(s => s.objects), gs = useCanvasStore(s => s.gridSize) || 40
  const mode = useColumnMove(s => s.mode), setMode = useColumnMove(s => s.setMode)
  const { result } = useColumnCheck()
  const i = Number(String(pick.key || '0,0').split(',')[0])
  const own = grid.colSizes?.[pick.key]
  const fp = gridBuilding(objects, grid), p = gridParams(grid, fp, gs)
  const xs = gridLines(grid).xs
  const gap = i < xs.length - 1 ? xs[i + 1] - xs[i] : null
  const lost = useMemo(() => {
    const cols = layoutColumns(objects, gs), cx = pick.x + pick.w / 2, cy = pick.y + pick.h / 2
    const k = cols.findIndex(c => Math.abs(c.x + c.w / 2 - cx) < 1 && Math.abs(c.y + c.h / 2 - cy) < 1)
    if (k < 0 || !result) return 0
    return [...(result.rackConflicts || []), ...(result.pickBlocks || [])].filter(c => c.columnIndex === k).reduce((t, c) => t + (c.positionsLost || 0), 0)
  }, [objects, gs, pick, result])
  const setSize = (v) => {
    const sizes = { ...(grid.colSizes || {}) }
    if (v == null) delete sizes[pick.key]; else sizes[pick.key] = [(v[0] / 12) * gs, (v[1] / 12) * gs]
    S().commitObjectUpdate(grid.id, { colSizes: sizes })
  }
  const setGap = (inches) => {
    if (gap == null) return
    const cur = S().objects.find(o => o.id === grid.id), r = chainEdit(cur, gridBuilding(S().objects, cur), 'x', xs[i], xs[i + 1], (inches / 12) * gs, gs, mode)
    if (r.error) { notify(r.error); return }
    S().commitObjectUpdate(grid.id, r.patch)
  }
  return (
    <>
      <Grid>
        <Field label="Size" span={2}>
          <Box aria="Column size" shown={own ? `${Math.round(own[0] / gs * 1200) / 100} × ${Math.round(own[1] / gs * 1200) / 100}` : ''} placeholder={`Same as grid (${Math.round(p.wIn * 100) / 100} × ${Math.round(p.dIn * 100) / 100})`}
            read={t => { if (!String(t).trim() || /^same/i.test(String(t).trim())) return { v: null }; const m = String(t).match(/^\s*(\d+(?:\.\d+)?)\s*(?:[x×*]\s*(\d+(?:\.\d+)?))?\s*(?:in|″|")?\s*$/i); return m && +m[1] > 0 ? { v: [+m[1], +(m[2] || m[1])] } : { bad: true } }}
            onCommit={setSize} />
        </Field>
        <Field label="Gap to next"><LenBox aria="Gap to next" value={gap == null ? null : ftOf(gap, gs)} placeholder="—" disabled={gap == null} onCommit={setGap} /></Field>
        <Field label="Moves"><Seg aria="Move" value={mode} onChange={setMode} options={[{ value: 'line', label: 'This line' }, { value: 'after', label: 'All after' }]} /></Field>
      </Grid>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <Btn aria-label="Select row" onClick={() => selectLevel(useCanvasStore, 'row')} style={{ flex: 1 }}>Select row</Btn>
        <Btn aria-label="Select line" onClick={() => selectLevel(useCanvasStore, 'line')} style={{ flex: 1 }}>Select line</Btn>
      </div>
      <Text data-column-lost style={{ marginTop: 8, color: lost ? P.amber : P.muted }}>{lost ? `${lost.toLocaleString('en-US')} positions lost here` : 'No positions lost here'}</Text>
      <Show><ClearanceToggle /></Show>
    </>
  )
}

/* ── an aisle ── */
function AisleCard({ obj }) {
  useGapSpotsVersion(s => s.v)
  const gs = useCanvasStore(s => s.gridSize) || 40
  useCanvasStore(s => s.objects)
  const mode = useGapMove(s => s.mode)
  const { profile } = useColumnCheck()
  const spot = gapSpotsAll().find(s => s.aisleId === obj.id) || null
  const width = spot ? spot.gapHi - spot.gapLo : null
  const needIn = (profile?.aisleFt ?? 10.5) * 12
  const ok = width != null && ftOf(width, gs) >= needIn - 0.01
  const setWidth = (inches) => {
    if (!spot) return
    const st = S(), plan = planGapType(st.objects, gs, spot, inches / 12, mode, { layers: st.layers, T: st.elevations })
    if (!plan.ok) { notify(plan.error); return }
    if (plan.patch) st.commitObjectUpdate(plan.rackId, plan.patch)
    else if (plan.ids.length && (plan.dx || plan.dy)) st.moveObjects(plan.ids, plan.dx, plan.dy)
  }
  return (
    <>
      <Grid>
        <Field label="Width"><LenBox aria="Aisle width" value={width == null ? null : ftOf(width, gs)} placeholder="—" disabled={!spot} onCommit={setWidth} /></Field>
        <Field label="Length"><Shown aria="Aisle length">{spot ? fmtIn(ftOf(spot.runLen, gs)) : '—'}</Shown></Field>
        <Field label="Width change moves" span={2}><Seg aria="Width change moves" value={mode} onChange={setGapMove} options={[{ value: 'row', label: 'This row' }, { value: 'after', label: 'All after' }]} /></Field>
      </Grid>
      <Text data-aisle-need style={{ marginTop: 8, color: width == null ? P.muted : ok ? P.green : P.amber }}>{`Forklift needs ${fmtIn(needIn)}${width == null ? '' : ok ? ' · OK' : ' · too narrow'}`}</Text>
      <Show>
        <Field label="Flow arrows"><Seg aria="Traffic" value={obj.direction || 'both'} onChange={v => S().commitObjectUpdate(obj.id, { direction: v })}
          options={[{ value: 'up', label: '↑', aria: 'One way up' }, { value: 'down', label: '↓', aria: 'One way down' }, { value: 'both', label: '↕', aria: 'Both ways' }, { value: 'none', label: '—', aria: 'No arrows' }]} /></Field>
        <Grid><LabelSize objs={[obj]} type="aisle" /></Grid>
      </Show>
    </>
  )
}

/* ── a dock door ── */
const DOOR_NAMES = { struct_egress: 'Man door', struct_loading_dock: 'Dock door', struct_drive_in: 'Drive-in door' }
function DoorCard({ obj }) {
  const objects = useCanvasStore(s => s.objects), gs = useCanvasStore(s => s.gridSize) || 40
  const w = doorWall(obj, objects, gs), [s0, s1] = spanOf(obj)
  const nums = doorNumbers(objects, gs)
  const cur = () => S().objects.find(o => o.id === obj.id)
  const commit = (p) => { if (p) S().commitObjectUpdate(obj.id, p) }
  const setType = (type) => {
    const d = cur(), spec = doorTypes().find(t => t.type === type)
    if (!d || !spec || type === d.type) return
    const g = doorRefit(S().objects, d, { s0: spanOf(d)[0], D: spec.depthFt * gs }, gs)
    if (!g) return
    const color = spec.color || CX.structuralDefault, typed = d.meta?.heightFt != null && d.meta.heightFt !== DOOR_HEIGHT_FT[d.type]
    commit({ ...g, type: spec.type, label: spec.label, fill: color + '22', stroke: color, snapType: spec.snapType, meta: { ...(d.meta || {}), ...(spec.meta || {}), doorWidth: d.width / gs, heightFt: typed ? d.meta.heightFt : DOOR_HEIGHT_FT[spec.type] } })
  }
  const setWidth = (inches) => { const d = cur(); if (!d) return; const W = (inches / 12) * gs; if (Math.abs(W - d.width) < 0.01) return; const g = doorRefit(S().objects, d, { s0: spanOf(d)[0], W }, gs); if (g) commit({ ...g, meta: { ...(d.meta || {}), doorWidth: inches / 12 } }) }
  const setFrom = (inches) => { const d = cur(), ww = d && doorWall(d, S().objects, gs); if (!ww) return; const s = ww.lo + (inches / 12) * gs; if (Math.abs(s - spanOf(d)[0]) < 0.01) return; commit(doorRefit(S().objects, d, { s0: s }, gs)) }
  const setNumber = (t) => {
    const d = cur(); if (!d) return
    const v = String(t).trim()
    if (!v) { const { doorNo, ...m } = d.meta || {}; void doorNo; commit({ meta: m }); return }
    const fp = d.parentId, taken = S().objects.filter(o => isDoor(o) && o.id !== d.id && (o.parentId || null) === (fp || null)).map(o => nums.get(o.id))
    if (taken.includes(v)) { notify(`Door ${v} is already in this building — not changed.`); return }
    commit({ meta: { ...(d.meta || {}), doorNo: v } })
  }
  const clear = doorClearOf(obj, objects, gs)
  const along = (c) => (w?.axis === 'y' ? [c.h, c.w] : [c.w, c.h])
  const clearText = clear.length ? `${fmtIn(ftOf(along(clear[0])[0], gs))} × ${fmtIn(ftOf(along(clear[0])[1], gs))}` : '—'
  const heightFt = doorHeightFt(obj)
  return (
    <>
      <Grid>
        <Field label="Type" span={2}><Select aria="Door type" value={obj.type} onChange={setType}>{doorTypes().map(t => <option key={t.type} value={t.type}>{DOOR_NAMES[t.type] || t.label}</option>)}</Select></Field>
        <Field label="Width"><LenBox aria="Door width" value={ftOf(s1 - s0, gs)} onCommit={setWidth} /></Field>
        <Field label="Height"><LenBox aria="Door height" value={heightFt ? heightFt * 12 : null} placeholder="—" onCommit={v => { const d = cur(); if (d) commit({ meta: { ...(d.meta || {}), heightFt: v / 12 } }) }} /></Field>
        <Field label={w?.axis === 'y' ? 'From top corner' : 'From corner'}><LenBox aria="From left corner" value={w ? ftOf(s0 - w.lo, gs) : null} min={0} disabled={!w} onCommit={setFrom} /></Field>
        <Field label="Number"><Box aria="Door number" shown={nums.get(obj.id) || ''} read={t => ({ v: t })} onCommit={setNumber} /></Field>
        <Field label="Keep clear" span={2}><Shown aria="Clear space">{clearText}</Shown></Field>
      </Grid>
      <Show><Grid><LabelSize objs={[obj]} type="doorBadge" /></Grid></Show>
    </>
  )
}

/* ── a zone (zones-fix 1: back as panels-simple had it — round2 had taken it away): Name, Type, Width, Length; Look: Fill,
   Line, Label size, Layer. Each change one undo. Its name and sizes are also typed on the plan (a double-click). ── */
function ZoneCard({ obj }) {
  const gs = useCanvasStore(s => s.gridSize) || 40
  const set = (p) => S().commitObjectUpdate(obj.id, p)
  const size = (key) => (inches) => { const st = S(), cur = st.objects.find(o => o.id === obj.id), px = (inches / 12) * gs; if (cur && Math.abs(px - cur[key]) > 1e-6) set(zoneSized(st.objects, cur, { [key]: px }, { gridSize: gs })) }
  return (
    <>
      <Grid>
        <Field label="Name" span={2}><WordBox aria="Zone name" value={obj.label || ''} onCommit={t => set({ label: t })} /></Field>
        <Field label="Type" span={2}><Select aria="Zone type" value={obj.type} onChange={t => { const p = zoneTypePatch(obj, t); if (p) set(p) }}>{ZONE_KINDS.map(z => <option key={z.type} value={z.type}>{z.label}</option>)}</Select></Field>
        <Field label="Width"><LenBox aria="Zone width" value={ftOf(obj.width, gs)} onCommit={size('width')} /></Field>
        <Field label="Length"><LenBox aria="Zone length" value={ftOf(obj.height, gs)} onCommit={size('height')} /></Field>
      </Grid>
      <Look>
        <Grid>
          <Field label="Fill"><ColourField aria="Zone fill" none value={obj.fill && !/^#[0-9a-f]{6}22$/i.test(obj.fill) ? obj.fill : null} onPick={c => set({ fill: c || undefined })} /></Field>
          <Field label="Line"><ColourField aria="Zone line" value={obj.stroke || CX.zoneLineDefault} onPick={c => set({ stroke: c })} /></Field>
          <LabelSize objs={[obj]} type="names" />
          <LayerField objs={[obj]} />
        </Grid>
      </Look>
    </>
  )
}

/* ── a dimension (your own) ── */
function DimCard({ obj }) {
  const objects = useCanvasStore(s => s.objects), gs = useCanvasStore(s => s.gridSize) || 40
  const [mode, setMode] = useState('item')
  const g = useMemo(() => { try { return userDimGeom(obj, objects, gs) } catch { return null } }, [obj, objects, gs])
  const dist = g ? g.hi - g.lo : null
  const type = (inches) => {
    const st = S(), plan = planUserDim(obj, st.objects, gs, inches / 12, st.layers)
    if (!plan.ok) { notify(plan.error); return }
    if (plan.dimPatch) { st.commitObjectUpdate(obj.id, plan.dimPatch); return }
    if (!plan.ids.length || !(plan.dx || plan.dy)) return
    let ids = plan.ids
    if (mode === 'after') {
      // All after: the object at the second end and every rack past it the same way, in its building
      const o = st.objects.find(x => x.id === plan.ids[0]), X = obj.axis !== 'y', sgn = Math.sign(X ? plan.dx : plan.dy)
      const at = (q) => (X ? q.x : q.y)
      ids = [...new Set([...ids, ...st.objects.filter(q => isRack(q) && q.id !== o.id && (q.parentId || null) === (o.parentId || null) && (sgn > 0 ? at(q) >= at(o) - 0.5 : at(q) <= at(o) + 0.5)).map(q => q.id)])]
    }
    st.moveObjects(ids, plan.dx, plan.dy)
  }
  return (
    <>
      <Grid>
        <Field label="Distance"><LenBox aria="Distance" value={dist == null ? null : ftOf(dist, gs)} placeholder="—" onCommit={type} /></Field>
        <Field label="Typing moves"><Seg aria="Typing moves" value={mode} onChange={setMode} options={[{ value: 'item', label: 'This item' }, { value: 'after', label: 'All after' }]} /></Field>
      </Grid>
    </>
  )
}

/* ── a text ── */
function TextCard({ obj }) {
  const gs = useCanvasStore(s => s.gridSize) || 40
  const set = (p) => { S().commitObjectUpdate(obj.id, p); rememberStylesOf(useCanvasStore, [obj.id]) }
  const inches = obj.textIn || Math.round(((obj.fontSize || 14) / gs) * 12 * 100) / 100
  return (
    <Grid>
      <Field label="Text" span={2}><WordBox aria="Text" value={obj.text || ''} allowEmpty={false} onCommit={t => t !== obj.text && set({ text: t })} /></Field>
      {/* (panels-simple REG fallout) Rule 8: the real text height in inches, the app's own dropdown 6 8 9 … 72 (Rule 9: attached) */}
      <Field label="Size"><CardSize aria="Text size" inches={inches} onCommit={v => { if (v > 0) set({ textIn: v, fontSize: (v / 12) * gs }) }} /></Field>
      <Field label="Colour"><ColourField aria="Text colour" value={obj.fill || SX.panel} onPick={c => set({ fill: c || SX.panel })} /></Field>
      <Field label="Style" span={2}><Seg aria="Style" value={obj.bold ? 'bold' : 'normal'} onChange={v => set({ bold: v === 'bold' })} options={[{ value: 'normal', label: 'Normal' }, { value: 'bold', label: 'Bold' }]} /></Field>
      {/* (round2 8) Italic — it was only in the floating bar, which keeps no text options now */}
      <Field label="Slant" span={2}><Seg aria="Slant" value={obj.italic ? 'italic' : 'upright'} onChange={v => (v === 'italic') !== !!obj.italic && set({ italic: v === 'italic' })}
        options={[{ value: 'upright', label: 'Upright', aria: 'Upright' }, { value: 'italic', label: 'Italic', aria: 'Italic' }]} /></Field>
      {/* (panels-simple REG fallout — restored from the old text card, d1-bar 3 / d1-final 7 / d1-fixes 4) the lines' alignment
          inside the box, the Box frame (its border and fill), a turn in 90° steps — each one undo */}
      <Field label="Align" span={2}><Seg aria="Align" value={obj.align || 'left'} onChange={a => alignTexts(useCanvasStore, [obj.id], a)}
        options={[{ value: 'left', label: 'Left', aria: 'Align left' }, { value: 'center', label: 'Centre', aria: 'Align center' }, { value: 'right', label: 'Right', aria: 'Align right' }]} /></Field>
      <Field label="Box" span={2}><Seg aria="Box" value={obj.boxed ? 'on' : 'off'} onChange={v => (v === 'on') !== !!obj.boxed && set({ boxed: v === 'on' })}
        options={[{ value: 'off', label: 'None', aria: 'No box' }, { value: 'on', label: 'Box', aria: 'Box' }]} /></Field>
      {obj.boxed && <Field label="Box border"><ColourField aria="Box border" value={obj.boxStroke || obj.fill || SX.panel} onPick={c => set({ boxStroke: c || null })} /></Field>}
      {obj.boxed && <Field label="Box fill"><ColourField aria="Box fill" none value={obj.boxFill || null} onPick={c => set({ boxFill: c || null })} /></Field>}
      <Field label={`Rotation ${obj.rotation || 0}°`} span={2}><Btn aria-label="Rotate text 90°" title="Rotate 90°" onClick={() => rotateTexts(useCanvasStore, [obj.id])} style={{ width: '100%' }}>Rotate 90°</Btn></Field>
    </Grid>
  )
}

/* ── a mixed selection: one line per kind ── */
const KIND_NAMES = { rack: 'Racks', door: 'Doors', zone: 'Zones', column_grid: 'Column grids', aisle: 'Aisles', text: 'Texts', annot_dim: 'Dimensions', building: 'Buildings' }
const kindKey = (o) => (isRack(o) ? 'rack' : isDoor(o) ? 'door' : isZone(o) ? 'zone' : isBuilding(o) ? 'building' : o.type)
function MixedCard({ sel }) {
  const groups = new Map()
  for (const o of sel) { const k = kindKey(o); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o) }
  return (
    <>
      <div role="list" aria-label="Kinds" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {[...groups].map(([k, list]) => (
          <button key={k} type="button" role="listitem" data-kind={k} className="st-hov" title="Keep only these" onClick={() => selectRows(useCanvasStore, list.map(o => o.id))}
            style={{ display: 'flex', alignItems: 'center', height: 28, padding: '0 8px', border: 0, borderRadius: 6, background: 'transparent', color: P.text, fontSize: T_FS.value, fontWeight: T_FW.value, cursor: 'pointer', textAlign: 'left' }}>
            <span style={{ flex: 1 }}>{KIND_NAMES[k] || String(k).replace(/^(struct|ops|util|safety|mhe)_/, '').replace(/_/g, ' ')}</span>
            <span style={{ color: P.muted }}>{list.length}</span>
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <Btn aria-label="Copy" onClick={() => copySelection()} style={{ flex: 1 }}>Copy</Btn>
        <Btn aria-label="Delete" onClick={() => deleteSelectionWithAreas(useCanvasStore)} style={{ flex: 1 }}>Delete</Btn>
      </div>
      <Look><Grid><LayerField objs={sel} /></Grid></Look>
    </>
  )
}

/* ── which card ── */
/** The selection's card: { kind, title, objs, body } — or null (nothing selected: no card). */
export function usePropsSelection() {
  const st = useCanvasStore(useShallow(s => ({ objects: s.objects, selectedIds: s.selectedIds, activeBaySelection: s.activeBaySelection })))
  const colPick = useColumnPick(s => s.pick)
  const cross = useCrossAislePick(s => s.pick), tunnel = useTunnelPick(s => s.pick), groupKeys = useRowGroup(s => s.keys)
  return useMemo(() => {
    const byId = new Map(st.objects.map(o => [o.id, o]))
    const sel = st.selectedIds.map(id => byId.get(id)).filter(Boolean)
    if (!sel.length) return (cross || tunnel || groupKeys.length > 1) ? { kind: 'legacy', title: cross ? 'Cross-aisle' : tunnel ? 'Tunnel' : 'Row group', objs: [] } : null
    const bays = pickedBays(st)
    // a row of a Row group (at most its one bay picked): the group's card — an edit goes to every row of it (C8, studio/cards.jsx
    // RowGroupMain; it had no other click path)
    if (groupKeys.length && sel.length === 1 && isBeamRack(sel[0]) && bays.length <= 1) {
      const rows = groupRowsNow(st.objects)
      if (rows.some(r => r.ids.includes(sel[0].id))) return { kind: 'group', title: 'Row group', objs: sel, rows }
    }
    if (bays.length) {
      const owners = [...new Set(bays.map(e => e.objId))], r = byId.get(owners[0])
      const sideOnly = owners.length === 1 && r?.type === 'rack_double_row' && bays[0].side != null && bays.every(e => e.side === bays[0].side) && bays.length === r.beams.length
      if (sideOnly) return { kind: 'side', title: bays[0].side === 0 ? 'Front side' : 'Back side', objs: [r], rack: r, side: bays[0].side }
      return { kind: 'bay', title: bays.length === 1 ? `Bay ${bays[0].bayIdx + 1}` : `${bays.length} bays`, objs: owners.map(id => byId.get(id)).filter(Boolean), bays }
    }
    const kinds = new Set(sel.map(kindKey))
    if (kinds.size > 1) return { kind: 'mixed', title: `${sel.length} items`, objs: sel }
    const o = sel[0]
    if (sel.every(isBeamRack)) return { kind: 'rack', title: sel.length === 1 ? (isDeep(o) ? 'Double-deep' : o.type === 'rack_double_row' ? 'Back-to-back' : 'Rack row') : `${sel.length} rows`, objs: sel }
    if (sel.length > 1) return { kind: 'legacy', title: `${sel.length} ${KIND_NAMES[kindKey(o)]?.toLowerCase() || 'items'}`, objs: sel }
    if (laneEngineOn(o)) return { kind: 'lane', title: LANE_NAMES[o.type] || 'Rack', objs: sel }
    if (isBuilding(o)) return { kind: 'building', title: <BuildingTitle obj={o} />, objs: sel }
    if (o.type === 'column_grid' && !o.single) {
      const p = colPick && colPick.gridId === o.id && pickedColumn({ ...st, objects: st.objects })
      if (p && (useColumnPick.getState().extra || []).length === 0) return { kind: 'column', title: 'Column', objs: sel, pick: p }
      return { kind: 'grid', title: 'Column grid', objs: sel }
    }
    if (o.type === 'aisle') return { kind: 'aisle', title: 'Aisle', objs: sel }
    if (isDoor(o)) return { kind: 'door', title: DOOR_NAMES[o.type] || 'Door', objs: sel }
    if (isZone(o)) return { kind: 'zone', title: 'Zone', objs: sel }   // (zones-fix 1) its card again
    if (isUserDim(o)) return { kind: 'dim', title: 'Dimension', objs: sel }
    if (o.type === 'text') return { kind: 'text', title: 'Text', objs: sel }
    return { kind: 'legacy', title: null, objs: sel }
  }, [st, colPick, cross, tunnel, groupKeys])
}

export function PropsCard() {
  const c = usePropsSelection()
  if (!c) return null
  const o = c.objs[0]
  if (c.kind === 'legacy') return <LegacyCard objs={c.objs} />
  const body = {
    rack: () => <RackCard key={c.objs.map(x => x.id).join()} racks={c.objs} />,
    side: () => <SideCard key={o.id + c.side} rack={c.rack} side={c.side} />,
    bay: () => <BayCard bays={c.bays} />,
    lane: () => <LaneCardNew obj={o} />,
    building: () => <BuildingCard obj={o} />,
    grid: () => <GridCard obj={o} />,
    column: () => <ColumnCard grid={o} pick={c.pick} />,
    aisle: () => <AisleCard obj={o} />,
    door: () => <DoorCard obj={o} />,
    zone: () => <ZoneCard obj={o} />,
    dim: () => <DimCard obj={o} />,
    text: () => <TextCard obj={o} />,
    mixed: () => <MixedCard sel={c.objs} />,
    group: () => <GroupCard obj={o} rows={c.rows} />,
  }[c.kind]
  return <Shell title={c.title} objs={c.objs} kind={c.kind}>{body()}</Shell>
}

/** A row of a Row group: the group's fields (its old card C8 — Bays · Depth · Beam · Flue, each to every row of the group). */
function GroupCard({ obj, rows }) {
  const [newBeam, setNewBeam] = useState(() => { const b = obj.beams || [96]; return b[b.length - 1] || 96 })
  return <div data-row-group-card style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><RowGroupMain obj={obj} newBeam={newBeam} setNewBeam={setNewBeam} rows={rows} /></div>
}

/** The types the mockups do not draw: their own fields (PropertiesPanel), in the same card. */
function LegacyCard({ objs }) {
  return (
    <Card aria="Properties" data-props-kind="legacy" style={{ padding: '4px 0 8px' }}>
      <div data-legacy-card style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><PropertiesPanel bare /></div>
    </Card>
  )
}
