// The hand check in parallel: REG_handCheck.test.js's browser tests are dealt round-robin over SHARDS test files
// (REG_handCheck.test.js itself is shard 0; REG_handCheck.shardN.test.js import it as shard N-1), so Vitest runs them
// in that many workers at once — one per CPU core, at most 12 by default (round 8: was 6 — the browser tests are 95% of the
// run; measured: 6 → 12 workers faster, 16 slower again). REG_SHARDS=n sets it (1 … 16, the shard files there are). Each
// shard launches one Chromium and reuses its page.
import os from 'node:os'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { inject } from 'vitest'

// the run's claim folder, when the run's setup made one (handCheck/globalSetup.js)
try { globalThis.__vitest_inject_claim = inject('regClaimDir') || null } catch { globalThis.__vitest_inject_claim = null }

export const MAX_SHARDS = 16
const DEFAULT_SHARDS = 12
const asked = Number(process.env.REG_SHARDS)
export const SHARDS = Math.max(1, asked >= 1 ? Math.min(MAX_SHARDS, Math.floor(asked)) : Math.min(DEFAULT_SHARDS, os.cpus().length))

/** This file's shard: what the importing shard file set (it clears it right after), else 0 — the main file run alone. */
export function shardOf() {
  const n = globalThis.__REG_SHARD
  return Number.isInteger(n) ? n : 0
}

/** A dealer for one file: owns() is true for every SHARDS-th test registered, starting at this file's shard. */
export function dealer(shard = shardOf()) {
  let k = 0, n = 0
  const mine = new Set()   // the tests this shard claimed (its retry runs here too)
  const dir = claimDir()
  return {
    shard,
    owns: () => (k++ % SHARDS) === shard,
    /* (round 8) it(title, fn, timeout) through `vit` (Vitest's it): every shard registers every test, and the first shard to
       reach one claims it (an atomic mkdir in the run's claim folder — handCheck/globalSetup.js) and runs it; the others skip it.
       So a worker that finishes early takes the next test, never idles while another works through a long list (round-robin
       left the shards 760–1170 s apart). No claim folder (outside the run's setup): dealt round-robin as before. */
    /* …and one retry, on a fresh page (REG_handCheck.test.js afterEach closes a failed test's page): under the full run's load a
       few tests, different each run, stalled on a wait until they timed out, and passed alone — a real failure fails twice */
    it: (vit, title, fn, timeout) => {
      const key = n++, opts = { timeout, retry: 1 }
      if (!dir) { if ((key % SHARDS) === shard) vit(title, opts, fn); return }
      vit(title, opts, async (ctx) => { if (!mine.has(key) && !claim(dir, key)) return ctx.skip(); mine.add(key); return fn(ctx) })
    },
  }
}

/** The run's claim folder (handCheck/globalSetup.js provides it), or null. */
function claimDir() {
  try { return globalThis.__vitest_inject_claim ?? null } catch { return null }
}
/** True for the one shard that claims test `key` first. */
function claim(dir, key) {
  try { mkdirSync(join(dir, String(key))); return true } catch { return false }
}
