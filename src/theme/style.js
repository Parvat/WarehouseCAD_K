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
