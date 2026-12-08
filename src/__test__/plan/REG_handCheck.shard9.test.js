// REG_handCheck.test.js's browser tests, shard 9 of up to 16 (handCheck/shard.js): every test is written in
// REG_handCheck.test.js; this file only runs its share in a worker of its own. Fewer shards than 9: nothing here.
import { it } from 'vitest'
import { SHARDS } from './handCheck/shard.js'

if (8 < SHARDS) {
  globalThis.__REG_SHARD = 8
  try { await import('./REG_handCheck.test.js') } finally { delete globalThis.__REG_SHARD }
} else it.skip('REG shard 9: this machine runs ' + SHARDS + ' shard(s)', () => {})
