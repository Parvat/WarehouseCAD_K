// Area RU — the layout rules (rules/checkRules.js, rules/customRules.js): Draw freely, Standard, My rules, a job's
// overrides, the levels through Check and the markers, the clash rule from a file, and the dealer's own distance rules.
import { describe, it, expect, beforeEach } from 'vitest'
import { RULES, STANDARD_SET, DRAW_FREELY_SET, effectiveRules, applyRuleLevels, markerByRule, gradeByRule, levelOf, rulesOf, saveSet, importSet, useRuleSets,
  setFromEffective, withRulesForFile, loadFileRules, newJobRules, autoOn, ruleProfile, STANDARD_ID, DRAW_FREELY_ID } from '../../rules/checkRules'
import { customViolations, customItems, customUsed, inFlue } from '../../rules/customRules'

const T = (checkRules) => ({ types: [], project: { checkRules } })
beforeEach(() => { try { localStorage.clear() } catch { /* none */ } useRuleSets.setState({ mine: [], defaultId: null }) })

describe('RU — sets', () => {
  it('Standard is today: every rule at its starting level; a file with no rules reads Standard', () => {
    for (const r of RULES) expect(STANDARD_SET.rules[r.key]).toEqual(r.std)
    expect(rulesOf(null)).toBe(null)
    expect(rulesOf({ project: { ceilings: [] } })).toBe(null)
    expect(levelOf('pickAisle', { project: {} })).toBe('warning')
  })
  it('Draw freely: every rule Off but Rack on a column and Rack overlap (Error); no automatic adjustments; new projects start in it', () => {
    for (const r of RULES) expect(DRAW_FREELY_SET.rules[r.key].level).toBe(r.key === 'rackOnColumn' || r.key === 'rackOverlap' ? 'error' : 'off')
    const t = T(newJobRules())
    expect(t.project.checkRules.setId).toBe(DRAW_FREELY_ID)
    expect([autoOn('rackOverlap', t), autoOn('pickAisle', T({ setId: STANDARD_ID }))]).toEqual([false, true])
  })
  it('Check items: Off dropped, a changed level moved, a Standard level as checked', () => {
    const res = { errors: [{ kind: 'aisle-drive', severity: 'error' }, { kind: 'overlap', severity: 'error' }], warnings: [{ kind: 'aisle-pick', severity: 'warning' }, { kind: 'reminder-x', severity: 'warning' }] }
    const df = applyRuleLevels(res, T({ setId: DRAW_FREELY_ID }))
    expect([df.errors.map(i => i.kind), df.warnings.map(i => i.kind)]).toEqual([['overlap'], ['reminder-x']])
    const st = applyRuleLevels(res, T({ setId: STANDARD_ID }))
    expect(st).toEqual(res)
    const w = applyRuleLevels(res, T({ setId: STANDARD_ID, overrides: { forkliftAisle: { level: 'warning' } } }))
    expect(w.warnings.map(i => i.kind)).toContain('aisle-drive')
    expect(markerByRule({ key: 'overlap:a,b' }, T({ setId: DRAW_FREELY_ID }))).toEqual({ key: 'overlap:a,b' })
    expect(markerByRule({ key: 'mezz-gate:a' }, T({ setId: DRAW_FREELY_ID }))).toBe(null)
    expect([gradeByRule(1, T({ setId: DRAW_FREELY_ID })), gradeByRule(2, T({ setId: STANDARD_ID }))]).toEqual([3, 2])
  })
  it('a job override: marked changed, its value read; the widths typed reach the truck profile', () => {
    const j = { setId: STANDARD_ID, overrides: { pickAisle: { value: 12 * 12 }, flue: { level: 'error' } } }
    const e = effectiveRules(j)
    expect([e.rules.pickAisle.changed, e.rules.pickAisle.value, e.rules.flue.changed, e.rules.sprinkler.changed]).toEqual([true, 144, true, false])
    expect(ruleProfile({ aisleFt: 10.5, travelFt: 8, minAisleFt: 10 }, T(j)).aisleFt).toBe(12)
  })
  it('My rules: Duplicate makes a set of the job as it reads; the file carries it; another browser takes it in by the clash rule', () => {
    const eff = effectiveRules({ setId: STANDARD_ID, overrides: { pickAisle: { level: 'error' } } })
    const id = saveSet(setFromEffective(eff, 'Fire marshal strict'))
    const t = T({ setId: id, overrides: {}, custom: [] })
    const saved = withRulesForFile(t)
    expect(saved.project.checkRules.set.name).toBe('Fire marshal strict')
    // a fresh browser
    useRuleSets.setState({ mine: [], defaultId: null })
    const opened = loadFileRules(JSON.parse(JSON.stringify(saved)))
    expect(levelOf('pickAisle', opened)).toBe('error')
    expect(useRuleSets.getState().mine.map(s => s.name)).toEqual(['Fire marshal strict'])
    // the same name with other rules: "(imported)"
    const other = JSON.parse(JSON.stringify(saved)); other.project.checkRules.set.rules.pickAisle.level = 'off'; other.project.checkRules.set.id = 'x-other'; other.project.checkRules.setId = 'x-other'
    loadFileRules(other)
    expect(useRuleSets.getState().mine.map(s => s.name)).toEqual(['Fire marshal strict', 'Fire marshal strict (imported)'])
    expect(importSet(saved.project.checkRules.set)).toBe(useRuleSets.getState().mine[0].id)
  })
})

describe('RU — your own rules', () => {
  const gs = 40
  const fp = { id: 'fp', type: 'fp_rect', x: 0, y: 0, width: 100 * gs, height: 60 * gs, strokeWidth: 0 }
  const rack = (id, x, y) => ({ id, type: 'rack_row', x, y, width: 20 * gs, height: 3.5 * gs, rotation: 0, parentId: 'fp', beams: [96, 96] })
  const dock = { id: 'd1', type: 'struct_loading_dock', x: 40 * gs, y: 0, width: 10 * gs, height: 1 * gs, rotation: 0 }
  it('Rack to Dock door 15 ft flags a rack 12 ft from the door, not one 20 ft away', () => {
    const near = rack('r1', 35 * gs, 13 * gs), far = rack('r2', 35 * gs, 30 * gs)
    const c = { id: 'c1', name: '', from: { type: 'rack', sub: null }, to: { type: 'dock', sub: null }, valueIn: 15 * 12, level: 'error' }
    const v = customViolations(c, [fp, near, far, dock], gs)
    expect(v.map(q => [q.a.id, Math.round(q.d / gs)])).toEqual([['r1', 12]])
    const items = customItems([c], [fp, near, far, dock], gs)
    expect(items.length).toBe(1)
    expect(items[0]).toMatchObject({ severity: 'error', kind: 'custom', marker: { kind: 'dim', text: expect.stringMatching(/· needs 15'/) } })
    expect(items[0].text).toMatch(/^R1 is 12' from dock door 1, needs 15' .* Fix: move R1 3' away.$/)
  })
  it('(PP) Column clearance leaves out a column in the flue of a back-to-back pair; a column in a face is still measured', () => {
    // pair 40" deep each, 12" flue: faces y 10..13.33 ft and 14.33..17.67 ft; flue centre 13.83 ft
    const pair = { id: 'p1', type: 'rack_double_row', x: 10 * gs, y: 10 * gs, width: 20 * gs, height: (92 / 12) * gs, rotation: 0, parentId: 'fp', beams: [96, 96], depthIn: 40, flueSpaceIn: 12 }
    const colAt = (cy) => ({ x: 20 * gs - 6, y: cy * gs - 6, w: 12, h: 12 })
    expect(inFlue(pair, colAt(13.83), gs)).toBe(true)
    expect(inFlue(pair, colAt(11.5), gs)).toBe(false)
    expect(inFlue({ ...pair, type: 'rack_row' }, colAt(13.83), gs)).toBe(false)
    const grid = (cy) => ({ id: 'g', type: 'column_grid', parentId: 'fp', x: 20 * gs - 6, y: cy * gs - 6, spacingX: [], spacingY: [], columnW: 12, columnH: 12 })
    const c = { id: 'columnClear', from: { type: 'rack' }, to: { type: 'column' }, valueIn: 96, level: 'warning', kind: 'column-clear' }
    const n = (cy) => customViolations(c, [fp, pair, grid(cy)], gs).length
    expect(n(11.5)).toBe(1)    // in a face: measured (0 ft, needs 8 ft)
    expect(n(13.83)).toBe(0)   // the same column moved into the flue: left out
  })
  it('a rule with nothing of one end in the layout is Not used yet', () => {
    const c = { id: 'c2', from: { type: 'rack' }, to: { type: 'stair' }, valueIn: 60, level: 'warning' }
    expect(customUsed(c, [fp, rack('r1', 0, 0)], gs)).toBe(false)
  })
})
