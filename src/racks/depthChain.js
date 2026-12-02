// depthChain.js — (pb-round4 2) THE DEPTH CHAIN: how a dealer really builds a lane rack's depth, front to back, out of
// three parts (design/pb-depth-layout.png):
//   Frame      2 uprights with bracing, a depth (48 in)
//   Spacer     a length (any; long spacers are normal) tying the upright before it to the one after it
//   Mono-post  1 upright, tied to its neighbours with spacers instead of a full frame (no depth of its own: it stands at
//              the end of its spacer)
// THE RULES (`chainRuleError`): the front is always a frame; the chain ends on an upright (a frame or a mono-post); two
// uprights are always joined by a frame's bracing or a spacer — so the parts run Frame (Spacer (Frame | Mono-post))*, and a
// mono-post has a spacer on each side except at the back end. At most one spacer is AUTO: it fills whatever is left to
// reach the target (pallets deep × pallet depth). Uprights are lettered A, B, C … from the front, mono-posts included.
//
// Built for push-back (racks/laneEngine.js), shared so drive-in, drive-through, pallet flow and carton flow can take it up
// later: nothing here knows a rack type. Pure; every length in inches.
//
// A PART: { t: 'frame' | 'spacer' | 'mono', in (its depth or length; a mono-post 0), auto?: true (a spacer) }

/** The dealer's defaults: a frame's depth and the longest spacer (both in). */
export const CHAIN_DEFAULTS = Object.freeze({ frameIn: 48, maxSpacerIn: 48 })
export const PART_WORDS = { frame: 'Frame', spacer: 'Spacer', mono: 'Mono-post' }
export const isUpright = (p) => !!p && (p.t === 'frame' || p.t === 'mono')
const r2 = (v) => Math.round(v * 100) / 100
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : NaN)

/** A chain made clean (a file, an edit): its parts in their form, or null when it is not a list of parts. Lengths kept
 *  as typed; the rules are `chainRuleError`'s. */
export function cleanChain(c) {
  if (!Array.isArray(c) || !c.length) return null
  const out = []
  for (const p of c) {
    if (!p || !PART_WORDS[p.t]) return null
    const v = p.t === 'mono' ? 0 : num(p.in)
    if (!(v >= 0)) return null
    out.push(p.t === 'spacer' && p.auto ? { t: 'spacer', in: r2(v), auto: true } : { t: p.t, in: r2(v) })
  }
  return out
}

/** The letters: A … Z, then AA, AB … */
export const letterOf = (i) => (i < 26 ? String.fromCharCode(65 + i) : letterOf(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)))

/** What breaks a part rule, in words — or null when the chain may be applied. */
export function chainRuleError(parts) {
  if (!Array.isArray(parts) || !parts.length) return 'The chain needs a frame at the front.'
  if (parts[0].t !== 'frame') return 'The front must be a frame.'
  if (!isUpright(parts[parts.length - 1])) return 'The chain must end on a frame or a mono-post — add one after the last spacer.'
  for (let i = 1; i < parts.length; i++) {
    const a = parts[i - 1], b = parts[i]
    if (isUpright(a) && isUpright(b)) return `Put a spacer between the ${PART_WORDS[a.t].toLowerCase()} and the ${PART_WORDS[b.t].toLowerCase()}: two uprights are joined by a spacer.`
    if (a.t === 'spacer' && b.t === 'spacer') return 'Two spacers in a row: put a frame or a mono-post between them.'
  }
  if (parts.some(p => p.t === 'frame' && !(p.in > 0))) return 'A frame needs a depth.'
  if (parts.filter(p => p.auto).length > 1) return 'Only one spacer can be auto.'
  return null
}

/** The chain's depth (in): its frames and spacers (a mono-post stands at the end of its spacer). */
export const chainTotal = (parts) => r2((parts || []).reduce((a, p) => a + (p.t === 'mono' ? 0 : p.in || 0), 0))
/** The auto spacer's index, or -1. */
export const autoIndex = (parts) => (parts || []).findIndex(p => p.t === 'spacer' && p.auto)

/** The chain with its auto spacer filling what is left to reach `targetIn` (never under 0: a chain too long without it
 *  says so — `chainIssues`). */
export function chainSolve(parts, targetIn) {
  const i = autoIndex(parts)
  if (i < 0 || !(targetIn > 0)) return parts.map(p => ({ ...p }))
  const rest = parts.reduce((a, p, k) => a + (k === i || p.t === 'mono' ? 0 : p.in), 0)
  return parts.map((p, k) => (k === i ? { ...p, in: r2(Math.max(0, targetIn - rest)) } : { ...p }))
}

/** THE DEFAULT CHAIN the app builds for `targetIn`: frames at the frame depth, spacers up to the max; where they do not
 *  reach, a mono-post (or a frame) ends it on an upright. The last spacer is auto.
 *    3 deep × 48 (144): Frame 48 – Spacer 48 (auto) – Frame 48
 *    4 deep × 48 (192): Frame 48 – Spacer 48 – Frame 48 – Spacer 48 (auto) – Mono-post */
export function chainDefault(targetIn, { frameIn = CHAIN_DEFAULTS.frameIn, maxSpacerIn = CHAIN_DEFAULTS.maxSpacerIn } = {}) {
  const f = frameIn > 0 ? frameIn : CHAIN_DEFAULTS.frameIn, m = maxSpacerIn > 0 ? maxSpacerIn : CHAIN_DEFAULTS.maxSpacerIn
  const T = targetIn > 0 ? targetIn : f
  if (T <= f) return [{ t: 'frame', in: r2(T) }]
  const parts = [{ t: 'frame', in: f }]
  let rem = r2(T - f)
  for (let guard = 0; rem > 1e-6 && guard < 200; guard++) {
    if (rem - f > 1e-6 && rem - f <= m + 1e-6) { parts.push({ t: 'spacer', in: r2(rem - f) }, { t: 'frame', in: f }); rem = 0 }   // a frame closes it
    else if (rem <= m + 1e-6) { parts.push({ t: 'spacer', in: r2(rem) }, { t: 'mono', in: 0 }); rem = 0 }                     // a mono-post closes it
    else if (rem - m >= f) { parts.push({ t: 'spacer', in: m }, { t: 'frame', in: f }); rem = r2(rem - m - f) }                // a full spacer and a frame
    else { parts.push({ t: 'spacer', in: m }, { t: 'mono', in: 0 }); rem = r2(rem - m) }                                       // a full spacer and a mono-post
  }
  for (let k = parts.length - 1; k >= 0; k--) if (parts[k].t === 'spacer') { parts[k].auto = true; break }
  return parts
}

/** A saved pattern (`pattern`: a chain) for a new rack of `targetIn`: its parts with the auto spacer refilled, when that
 *  keeps the rules and a spacer ≥ 0; else the default chain. */
export function chainFromPattern(pattern, targetIn, opts = {}) {
  const c = cleanChain(pattern)
  if (c && !chainRuleError(c)) {
    const s = chainSolve(c, targetIn)
    if (autoIndex(s) < 0 ? Math.abs(chainTotal(s) - targetIn) < 1e-6 : chainTotal(c.filter(p => !p.auto)) <= targetIn + 1e-6) return s
  }
  return chainDefault(targetIn, opts)
}

/** The uprights front to back: [{ letter, x (in from the front of the chain, where it stands: a frame's front post at its
 *  front, its back post at its back, a mono-post at the end of its spacer), part (index), side ('front' | 'back' |
 *  'mono') }]. */
export function chainUprights(parts) {
  const out = []
  let x = 0
  parts.forEach((p, i) => {
    if (p.t === 'frame') { out.push({ x, part: i, side: 'front' }); x += p.in; out.push({ x, part: i, side: 'back' }) }
    else if (p.t === 'mono') out.push({ x, part: i, side: 'mono' })
    else x += p.in
  })
  return out.map((u, i) => ({ ...u, x: r2(u.x), letter: letterOf(i) }))
}
/** Each part's letters: a frame "A–B", a mono-post "C", a spacer "" — and where it starts and ends (in from the front). */
export function chainSpans(parts) {
  const ups = chainUprights(parts), out = []
  let x = 0
  parts.forEach((p, i) => {
    const mine = ups.filter(u => u.part === i).map(u => u.letter)
    const len = p.t === 'mono' ? 0 : p.in
    out.push({ i, t: p.t, in: p.in, auto: !!p.auto, x0: r2(x), x1: r2(x + len), letters: mine.join('–') })
    x += len
  })
  return out
}
/** Where an upright's post sits (in from the front): its near face `a` and far face `b`, inside the chain — a frame's posts
 *  inside its depth, a mono-post centred on its line (at the back end: inside it). */
export function postSpan(u, postIn, depthIn) {
  if (u.side === 'front') return { a: u.x, b: u.x + postIn }
  if (u.side === 'back') return { a: u.x - postIn, b: u.x }
  if (u.x >= depthIn - 1e-6) return { a: u.x - postIn, b: u.x }
  return { a: u.x - postIn / 2, b: u.x + postIn / 2 }
}

/** The chain of a rack built before the chain (frames, each `pallets` × the depth station, joined by one row spacer
 *  length), front to back — the same total depth and footprint. `framesRearFirst`: [pallets] rear (top) to front. */
export function chainFromFrames(framesRearFirst, stationIn, spacerIn) {
  const parts = []
  ;[...framesRearFirst].reverse().forEach((k, i) => {
    if (i) parts.push({ t: 'spacer', in: r2(spacerIn || 0) })
    parts.push({ t: 'frame', in: r2(k * stationIn) })
  })
  return parts
}

/** What the card and Check say about a chain that keeps the rules: [{ code, text, fix }] —
 *  'spacer-max': "Spacer 60 in is longer than the 48 in max." Fix: "use 48 in frames, or add a mono-post or a frame";
 *  'target': "Chain is 138 in, needs 144 in for 3 pallets." Fix: the spacer to lengthen (or shorten), or Rebuild chain.
 *  `fmt` writes a length (in) — "48 in" by default. */
export function chainIssues(parts, { targetIn, deep, maxSpacerIn = CHAIN_DEFAULTS.maxSpacerIn, fmt = (v) => `${r2(v)} in` } = {}) {
  const out = [], frames = parts.filter(p => p.t === 'frame')
  const longest = parts.reduce((a, p) => (p.t === 'spacer' && p.in > a ? p.in : a), 0)
  if (longest > maxSpacerIn + 1e-6) {
    // the frame depth that takes the spacer's extra length (every frame the same): 42 in frames and a 60 in spacer → 48 in
    const over = longest - maxSpacerIn, deeper = frames.length ? Math.ceil((frames.reduce((a, p) => a + p.in, 0) + over) / frames.length - 1e-6) : null
    out.push({ code: 'spacer-max', text: `Spacer ${fmt(longest)} is longer than the ${fmt(maxSpacerIn)} max.`, fix: `${deeper ? `use ${fmt(deeper)} frames, or ` : ''}add a mono-post or a frame` })
  }
  const total = chainTotal(parts)
  if (targetIn > 0 && Math.abs(total - targetIn) > 0.01) {
    const short = total < targetIn, d = Math.abs(targetIn - total), sp = parts.map((p, i) => ({ p, i })).filter(q => q.p.t === 'spacer')
    const which = sp.length ? sp[sp.length - 1] : null
    const fix = which && (short || which.p.in >= d) ? `${short ? 'lengthen' : 'shorten'} the last spacer to ${fmt(r2(which.p.in + (short ? d : -d)))}, or rebuild the chain` : 'rebuild the chain'
    out.push({ code: 'target', short, text: `Chain is ${fmt(total)}, needs ${fmt(targetIn)} for ${deep} pallet${deep === 1 ? '' : 's'}.`, fix })
  }
  return out
}

/** Edits, each → the new parts (the rules not checked: the caller shows `chainRuleError` and does not apply a chain that
 *  breaks one). */
export const chainEdit = {
  /** Part i to `v` in — typing into the auto spacer turns its auto off and keeps the number. */
  size: (parts, i, v) => parts.map((p, k) => (k === i ? (p.t === 'spacer' ? { t: 'spacer', in: r2(v) } : { ...p, in: p.t === 'mono' ? 0 : r2(v) }) : p)),
  /** Part i a frame or a mono-post (`t`); a frame from a mono-post takes `frameIn`. */
  type: (parts, i, t, frameIn = CHAIN_DEFAULTS.frameIn) => parts.map((p, k) => (k === i ? (t === 'mono' ? { t: 'mono', in: 0 } : { t: 'frame', in: p.t === 'frame' ? p.in : frameIn }) : p)),
  /** Spacer i the auto one (on), or none (off). */
  auto: (parts, i, on) => parts.map((p, k) => (p.t !== 'spacer' ? p : k === i ? (on ? { ...p, auto: true } : { t: 'spacer', in: p.in }) : on ? { t: 'spacer', in: p.in } : p)),
  remove: (parts, i) => parts.filter((_, k) => k !== i),
  /** Part `from` moved to before index `to` (drag to reorder). */
  move: (parts, from, to) => { const a = parts.slice(), [p] = a.splice(from, 1); a.splice(to > from ? to - 1 : to, 0, p); return a },
  /** + Frame / + Mono-post at the back (after an upright: a spacer `spacerIn` long joins it); + Spacer at the back. */
  add: (parts, t, { frameIn = CHAIN_DEFAULTS.frameIn, spacerIn = CHAIN_DEFAULTS.maxSpacerIn } = {}) => {
    const last = parts[parts.length - 1], a = parts.slice()
    // the auto spacer stays the last one when it was (its default place): the new spacer takes it over
    const ai = autoIndex(a), lastSp = a.map(p => p.t).lastIndexOf('spacer')
    if (t === 'spacer') { a.push({ t: 'spacer', in: r2(spacerIn), ...(ai >= 0 && ai === lastSp ? { auto: true } : {}) }); if (ai >= 0 && ai === lastSp) a[ai] = { t: 'spacer', in: a[ai].in }; return a }
    const moveAuto = ai >= 0 && ai === lastSp && isUpright(last)
    if (isUpright(last)) a.push(moveAuto ? { t: 'spacer', in: r2(spacerIn), auto: true } : { t: 'spacer', in: r2(spacerIn) })
    if (moveAuto) a[ai] = { t: 'spacer', in: a[ai].in }
    a.push(t === 'mono' ? { t: 'mono', in: 0 } : { t: 'frame', in: r2(frameIn) })
    return a
  },
}
