// REG_handCheck.test.js's browser tests, shard 12 of up to 16 (handCheck/shard.js): every test is written in
// REG_handCheck.test.js; this file only runs its share in a worker of its own. Fewer shards than 12: nothing here.
import { it } from 'vitest'
import { SHARDS } from './handCheck/shard.js'

if (11 < SHARDS) {
  globalThis.__REG_SHARD = 11
  try { await import('./REG_handCheck.test.js') } finally { delete globalThis.__REG_SHARD }
} else it.skip('REG shard 12: this machine runs ' + SHARDS + ' shard(s)', () => {})
