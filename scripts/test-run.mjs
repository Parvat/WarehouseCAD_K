// test-run.mjs — the two ways to run the tests (round 8; CLAUDE.md Rule 6).
//
//   npm run test:quick                 the unit tests + the REG-basics core (one fixture) — a few minutes, while working
//   npm run test:quick -- columns      … plus one area's click tests (a tag below), on every fixture each one runs on
//   npm run test:quick -- "REG-df8"    … plus the click tests whose name matches (any other word is a name pattern)
//   npm run test:quick -- src/__test__/plan/CR_realColumns.test.js   … a path: that file too (a unit file is in already)
//   npm run test:full                  everything (vitest run), once at the end of a branch, before "ready to merge"
//
// The unit tests and the click tests run side by side (two Vitest runs at once); the click tests in up to 12 Chromium
// workers (src/__test__/plan/handCheck/shard.js; REG_SHARDS=n to change). Prints each run's time and exits non-zero on
// any failure.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'

const REG = 'src/__test__/plan/REG_handCheck'
/* an area's click tests, by the names they carry (a test may be in several) */
const AREAS = {
  columns: 'REG-df[3-8]|REG-column|REG-col|colgrid|Column',
  doors: 'REG-door|door',
  fill: 'REG-fill|Fill racking|REG-area',
  aisles: 'REG-xaisle|REG-tunnel|aisle',
  labels: 'REG-canvas-text|REG-label|REG-text|label',
  select: 'REG-select|REG-wall-pick|REG-7b|REG-tab|select',
  bars: 'REG-bar|REG-sb|SB|REG-dropdown|REG-cursors',
  units: 'REG-df7-edit-format|REG-df8-bar-units|units|metric|Metric',
  basics: 'REG-basics',
}
// the core: the Basics contract on one fixture (CLAUDE.md Rule 9 — the full run does both)
const CORE = 'older-horizontal REG-basics'

const mode = process.argv[2] === 'full' ? 'full' : 'quick'
const extra = process.argv.slice(3)

const run = (label, args, env = {}) => new Promise((done) => {
  const t0 = Date.now()
  const p = spawn(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...args], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } })
  let out = ''
  const keep = (b) => { const s = b.toString(); out += s; for (const line of s.split('\n')) if (/✓|×|FAIL|Test Files|Tests |Error|expected/.test(line)) process.stdout.write(`[${label}] ${line}\n`) }
  p.stdout.on('data', keep); p.stderr.on('data', keep)
  p.on('close', (code) => done({ label, code, s: Math.round((Date.now() - t0) / 1000), out }))
})

const t0 = Date.now()
let runs
if (mode === 'full') {
  runs = [run('full', [])]
} else {
  const names = [CORE], files = []
  for (const a of extra) {
    if (AREAS[a]) names.push(AREAS[a])
    else if (existsSync(a)) files.push(a)
    else names.push(a)
  }
  const regFiles = files.filter(f => /REG_handCheck/.test(f))
  runs = [
    // (no app server for it, and 4 workers: the click tests get the rest of the memory — more ran a worker out of memory)
    run('unit', ['--exclude', '**/REG_handCheck*.test.js', '--maxWorkers', '4'], { REG_NO_APP: '1' }),
    run('click', [REG, ...regFiles, '--testNamePattern', names.join('|')]),
  ]
}
const res = await Promise.all(runs)
for (const r of res) console.log(`${r.label}: ${r.code === 0 ? 'passed' : 'FAILED'} in ${Math.floor(r.s / 60)}m ${r.s % 60}s`)
const s = Math.round((Date.now() - t0) / 1000)
console.log(`test:${mode} ${res.every(r => r.code === 0) ? 'passed' : 'FAILED'} — ${Math.floor(s / 60)}m ${s % 60}s`)
process.exit(res.every(r => r.code === 0) ? 0 : 1)
