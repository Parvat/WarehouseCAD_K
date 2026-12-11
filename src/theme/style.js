/* style.js — (style-pass) every value in design/STYLE.md, in one place. Panels, bars, popups, windows and the plan drawing take
   their colours, type, spacing and line weights from here; studio.css carries the CSS twins (--sx-*), kept equal by the tests.
   Sizes are screen pixels unless named `real` (drawing units, scaling with the zoom). Values not in STYLE.md: ask, never invent.
   No other hard-coded colour, font size, weight or line width in src (REG-style-tokens scans for them). */

/* ── 1. Colours ── */
export const C = {
  panel: '#1F2321',          // panels, bars, popups
  field: '#2A2F2C',          // fields
  fieldHover: '#323835',     // §8: a field / button one step lighter on hover
  border: '#3A403D',         // borders in panels
  divider: '#323835',        // dividers in panels, the section heading's line
  text: '#E8EAE6',           // text on dark
  text2: '#A9B0AA',          // secondary
  label: '#8A928C',          // labels
  heading: '#7E867F',        // section headings
  onBg: '#2F4F3E',           // pressed / on
  onText: '#BDF2CF',
  accent: '#3FA66B',         // Export, switches on
  allClear: '#7FD49B',
  canvas: '#F2F1EC',         // canvas background
  canvasDot: '#D8D6CF',      // its 1 px dots
  planText: '#55605A',       // plan text grey
  select: '#3A6EA5',         // selection, dimensions
  rack: '#2B3A67',           // racks, walls default
  beam: '#E07B2A',           // beams (elevation)
  error: '#D64545',          // on plan
  errorDotBg: '#4A2326', errorDotText: '#FF8A8A',
  warn: '#C98A12',           // on plan
  warnDotBg: '#4A3A1C', warnDotText: '#F2B84B',
  infoDotBg: '#1F2F4A', infoDotText: '#8DB4FF',
  iconIdle: '#C9CFCA',       // §8 icons
  iconOn: '#BDF2CF',
  doorLeaf: '#1F2321',       // §6 zone door leaf
  editText: '#1F2321',       // §4 the dimension edit box's text
  white: '#FFFFFF',
}
/** The line colour list (10) — lines, racks, walls. */
export const LINE_COLOURS = [
  { name: 'Navy', hex: '#2B3A67' }, { name: 'Blue', hex: '#3A6EA5' }, { name: 'Teal', hex: '#2E7D7A' }, { name: 'Green', hex: '#3FA66B' },
  { name: 'Orange', hex: '#E07B2A' }, { name: 'Red', hex: '#D64545' }, { name: 'Purple', hex: '#7B4FD6' }, { name: 'Brown', hex: '#8A5A08' },
  { name: 'Grey', hex: '#6B746E' }, { name: 'Black', hex: '#1F2321' },
]
/** The fill colour list (10) — zones. */
export const FILL_COLOURS = ['#DCE9F7', '#FDE8C8', '#DFF3E4', '#F6DADA', '#E9E1F7', '#E8E8E8', '#FFF6C2', '#D6F0F2', '#F2E2D2', '#FFFFFF']

/* ── 2. Type scale (panels, cards, bars, popups, windows) ── */
export const FONT = "'Inter', system-ui, sans-serif"
export const TYPE = {
  title: { size: 13, weight: 600 },
  label: { size: 11, weight: 400, color: C.label },
  value: { size: 12.5, weight: 400 },
  button: { size: 12.5, weight: 500 },
  heading: { size: 10.5, weight: 600, color: C.heading, caps: true, letterSpacing: '.06em' },
  big: { size: 24, weight: 600 },
}
/** the allowed (size, weight) pairs, "size/weight" */
export const TYPE_PAIRS = Object.values(TYPE).map(t => `${t.size}/${t.weight}`)

/* ── 3. Spacing and shapes ── */
export const SPACE = {
  panelW: 240, cardPad: 12, cardGap: 8, cardRadius: 12, ctrlH: 30, ctrlRadius: 7, gridGap: 8,
  headingAbove: 12, headingLine: 1, headingBelow: 9,
  barH: 40, barRadius: 10, barBtn: 30, popupRadius: 12, popupPad: 10,
  grid: 4,                   // §8 everything on a 4 px grid
}

/* ── 4. Plan: dimensions (screen px, the same at every zoom) ── */
export const DIM = {
  line: 1, color: C.select,
  tick: { width: 1.5, angle: 45, length: 8 },
  ext: { width: 1, gap: 2, past: 4 },
  text: { size: 12, weight: 400, color: C.select, backing: 4 },
  edit: { height: 24, border: 1.5, color: C.select, radius: 3, textSize: 12.5, textColor: C.editText },
  drag: { line: 1.5, weight: 600, oldDash: [4, 3], oldOpacity: 0.5 },
  error: C.error, warn: C.warn,
}

/* ── 5. Plan text: on-screen minimums when zoomed out (the real size from the Text popup when zoomed in; the PDF real) ── */
export const PLAN_TEXT_MIN = { zoneName: 13, size: 12, dimension: 12, rowNumber: 11, doorNumber: 11, other: 11 }
export const ROW_LABEL = { past: 6, color: C.planText, weight: 400 }
/** first, last and every Nth when labels at their minimum would overlap */
export const THIN_EVERY = 5

/* ── 6. Plan objects ── */
export const PLAN = {
  rackLine: 1.2,
  selectLine: 2, handle: { size: 7, fill: C.white, line: 1, color: C.select },
  problemFill: 0.14,         // 14 % fill of the error / warning colour
  wall: { hollow: 1.5, hatch: 1.5, hatchLine: 1.2, hatchEvery: 5, hatchAngle: 45, line: 3 },
  zone: { line: 1.5, name: 13 },
  door: { leaf: 1.5, arc: 1, arcDash: [3, 2] },
}

/* ── 8. States, motion and finish ── */
export const STATE = {
  focusRing: 2, focusOffset: 2, focusColor: C.select,
  disabledOpacity: 0.4,
  fieldError: { line: 1.5, color: C.error, msgSize: 11, msgColor: C.errorDotText },
  loadingAfter: 300,
}
export const MOTION = { open: 150, hover: 100, slide: 4, ease: 'ease-out' }
export const SHADOW = { float: '0 6px 20px rgba(0,0,0,.25)', card: 'none' }
export const ICON = { bar: 18, card: 16, stroke: 1.8, idle: C.iconIdle, on: C.iconOn }
export const TOOLTIP = { bg: C.panel, size: 12, radius: 6, padY: 6, padX: 8, delay: 400 }
export const CONTRAST_MIN = 4.5

/* ── chrome values NOT in STYLE.md — kept as today, to confirm with PP ── */
/** Line widths the chrome draws with: STYLE's own (the 1 px panel line §3, the 1.5 px field error §8, the 2 px focus ring §8). */
export const LINE_W = { line: SPACE.headingLine, mid: STATE.fieldError.line, ring: STATE.focusRing }
export const CX = {
  overlay: 'rgb(26 29 27 / .55)',   // the modal backdrop under a dialog (Project settings, BOM setups, the Tally window, Rules)
  accentHover: 1.1,                 // the accent button's hover: brightness — STYLE gives no lighter step of #3FA66B
  // the elevation sheet (a drawing on white paper, not chrome): its 14 px grid, its rule lines
  sheetGrid: '#EFEEE9', sheetRule: '#E6E4DE',
  // the elevation drawing's inks (index.css --elev-frame / --elev-ink)
  elevFrame: '#123A2E', elevInk: '#15181C',
  // the old plan grid lines (index.css --grid-major / --grid-minor; the Grid switch draws the dots, these are unused fallbacks)
  gridMajor: 'rgba(20,57,43,0.18)', gridMinor: 'rgba(20,57,43,0.08)',
  // object defaults the panels fall back to (data, not chrome — a new door, a zone's line, a drawn shape's fill, a colour field)
  structuralDefault: '#6366f1', zoneLineDefault: '#64748b', drawnFillDefault: '#E07B22', colorFallback: '#888888', black: '#000000',
  // the old library panel's category colours (FloatingToolbar / WarehouseObjectPicker — the item icons' hue, header one shade deeper)
  catItem: { green: '#22c55e', storage: '#165c45', mhe: '#f59e0b', structural: '#6366f1', safety: '#ef4444', utilities: '#3b82f6', neutral: '#8A8578', zones: '#7c3aed' },
  catHead: { storage: '#0E4433', mhe: '#B87309', structural: '#4547C4', safety: '#C42B2B', utilities: '#4547C4', neutral: '#6B675F', zones: '#5b21b6' },
  pinIdle: '#B4B0A4',
  sampleStroke: 3,                  // the colour panel's stroke preview ring (a sample of a 3 px stroke)
  objectStroke: 1.5,                // a newly placed object's stroke width (data, not chrome)
  // the labels panel's colour list (RightPanel/LabelsPanel.jsx)
  labelColours: ['#4a9eff', '#22c55e', '#f0b429', '#a855f7', '#ef4444', '#ec4899', '#14b8a6'],
}
/** The inks design/studio/Icons.dc.html draws in (iconData.js, generated): Icon.jsx repaints idle and active to ICON.idle /
 *  ICON.on (§8); `cut` is the cut-out ink (the panel colour). Source values, not STYLE.md values. */
export const ICON_SRC_INK = { idle: '#C9CEC9', active: '#7BD3A4', cut: C.panel }

/* ── plan values NOT in STYLE.md — kept as today, to confirm with PP ── */
/* (style-pass, the plan agent) The plan drawing's colours, line widths, font sizes and weights that STYLE.md does not give —
   canvas2/, render/, export/ (and the elevation drawing). Each is today's value, unchanged, named by where it is used;
   REG-style-tokens-plan fails on any literal left in those folders. STYLE.md values are never repeated here: they are C, DIM,
   PLAN … above. */
/** A computed colour (shades, tints) written as hex — [r, g, b] 0–255; `upper`: capitals. (The plan folders write no '#'.) */
export const rgbHex = (c, upper = false) => { const h = '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''); return upper ? h.toUpperCase() : h }
/** A colour at an alpha: `planTint(C.select, 0.25)` → rgba(…). */
export const planTint = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`
export const PLAN_KEPT = {
  none: 'rgba(0,0,0,0)',            // an invisible box kept for its place (a value's box, a hit area)
  color: {
    // the plan's chrome-green family (tools, tally, sections, fill, cross-aisles)
    pine: '#2E7D5B', pineDark: '#14392B', pineMid: '#1D5340', mint: '#7BD3A4', tallyBg: '#D7F0E2', okGreen: '#22A35A', green500: '#22C55E',
    // greys and inks
    ink: C.panel, black: '#000000', inkDeep: '#171A18', darkText: '#41483F', darkGrey: '#4A504C', ghostInk: '#3F4541', sectionInk: '#4A514D',
    drawMuted: '#5A615C', steel: '#767C74', mutedText: '#7E8680', gridline: '#9AA29C', bubble: '#2B2F2C', grey500: '#6B7280', slate: '#64748B',
    legendLine: '#D5D9D6', lineLight: '#DEDACF', hatch: '#C3BEB1', sheetRule: '#D9D6CC', paper: '#F2F4F1', cream: '#FFFBEB',
    shadowInk: '#0F1210', tooltipBg: '#0E141E', columnGhost: '#6E7470', night: '#0A0D16', handleDark: '#0E1420', rotateBg: '#16181D',
    // the on-plan edit boxes' dark chrome (GapEdit's Move switch …)
    editBg: '#1F2421', editInk: '#1B1F1C', editOn: '#2C5E46', editOnBg: '#EAF5EE', editBorder: '#C9CEC9', editMuted: '#8E968F', barBorder: '#3A403C',
    // identity colours: doors, columns, shapes, guides, tools
    doorIndigo: '#6366F1', structBlue: '#3B6FB5', blockArrow: '#E07B22', guideMagenta: '#C026D3', violet200: '#D8B4FE', violet300: '#A78BFA',
    violet400: '#C084FC', oldBlue: '#4A9EFF', accentBlue: '#2F7BD8', clearBlue: '#0369A1', tunnelTag: '#8A7A55',
    // ambers / oranges that are not a problem (the measure tool, a row group, the copy-change tags)
    measureAmber: '#F0B429', measureInk: '#78350F', amber400: '#FBBF24', amber600: '#D97706', orange: '#E67E22', orangeDark: '#D35400',
    brownAmber: '#9A5B13', sheetAmber: '#9A5F0A',
    // the elevation sheet (canvas2/ElevationsCanvas.jsx)
    elevInk: '#0B101D', elevText2: '#3A4152', elevBorder: '#E6E9EF',
    // the PDF's print greys
    print111: '#111111', print222: '#222222', print333: '#333333', print444: '#444444', print555: '#555555', print666: '#666666', print888: '#888888', print999: '#999999',
  },
  /** line widths (screen px where drawn screen-constant; label px in the label layouts), by value */
  lw: { w0: 0, w0_2: 0.2, w0_4: 0.4, w0_5: 0.5, w0_75: 0.75, w0_8: 0.8, w1: 1, w1_2: 1.2, w1_25: 1.25, w1_5: 1.5, w1_8: 1.8, w2: 2, w2_5: 2.5, w3: 3, w4: 4, w5: 5 },
  /** font sizes (screen px or label px), by value */
  fs: { f4_5: 4.5, f7: 7, f7_5: 7.5, f8: 8, f8_5: 8.5, f10: 10, f11: 11, f12: 12, f14: 14 },
  /** font weights: Konva's fontStyle strings, and numbers */
  weight: { regular: '400', medium: '500', semibold: '600', bold: '700', boldWord: 'bold' },
  weightN: { regular: 400, medium: 500, semibold: 600, bold: 700 },
  monoFont: 'JetBrains Mono, monospace',   // the problem tags' face (canvas2/IssueHighlight.jsx)
  // racks
  rackLine: { hair: 1, lane: 1.5, slot: 1, mezz: 3 },       // render/rackOps.js RACK_LINE (the outline is STYLE.md's 1.2)
  rackSelectGap: 4,                                            // a selected rack's outline, px outside it
  rackFamily: {                                                // render/rackFamily.js — line, slot tint, library icon
    pallet: { line: C.rack, tint: '#8C95B5', icon: '#8FA0D8' },
    lane: { line: '#1C7A52', tint: '#86B8A0', icon: '#5BC193' },
    flow: { line: '#B26A12', tint: '#D9AE78', icon: '#E3A456' },
    other: { line: '#6A4C93', tint: '#B1A0C8', icon: '#B79BE0' },
    mezz: { line: '#5A5F5B', tint: '#A9AFAA', icon: '#A9AFAA' },
  },
  tallyTick: '#2E7D5B',            // the Tally's tick before a row number
  // zones (redesigned next round: only colours, line weights and text sizes here)
  zoneDefault: '#64748B',          // a zone with no colour of its own
  zoneTintAlpha: '22',             // a zone with no fill: its line colour at this alpha
  /* its outline and name: its fill's hue at these lightnesses — read off design/style.png's Office (#FDE8C8 → #C98A12, #8A5A08) */
  zoneShade: { line: 0.43, name: 0.29, sat: 0.84 },
  nameSep: '#',                    // a node-name separator, not a colour (canvas2/Overlays.jsx problem-mark:<key>#<i>; the tests read it)
  zoneNameWeight: 600,
  // dashes
  ghostDash: [8, 5], bayPickDash: [5, 4], doorOffsetDash: [2, 3],
}
