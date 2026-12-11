// problemColor.js — (style-pass; STYLE.md §1, §6) a problem on the plan is drawn in the error red #D64545 or the warning amber
// #C98A12, nothing else ("warnings are never red, errors are never amber"). The checks outside the drawing (utils/layoutCheck.js,
// rules/customRules.js — not the plan's files) still name their highlight in the colours they had; this maps each of those onto
// STYLE.md's two. Pure.
import { C, PLAN } from '../theme/style'

/* the colours the checks hand over, as they were — data compared, not drawn (token-scan: allow) */
const ERRORS = new Set(['#C0392B', '#E5484D', '#B23A2A', '#A8341C', '#EF4444', '#DC2626'])       // token-scan: allow
const WARNINGS = new Set(['#B87309', '#E67E22', '#F0B429', '#D97706', '#C07A12', '#F59E0B'])     // token-scan: allow

/** A problem colour as STYLE.md draws it: the error red or the warning amber (any other colour: as it is). */
export function problemColor(c) {
  const k = String(c || '').slice(0, 7).toUpperCase()
  if (ERRORS.has(k) || k === C.error) return C.error
  if (WARNINGS.has(k) || k === C.warn) return C.warn
  return c
}
/** `hex` at STYLE.md's problem fill (14 %): an 8-digit hex. */
export const problemFill = (hex) => String(hex).slice(0, 7) + Math.round(PLAN.problemFill * 255).toString(16).padStart(2, '0').toUpperCase()
