// REG_handCheck.test.js's browser tests, shard 3 of up to 16 (handCheck/shard.js): every test is written in
// REG_handCheck.test.js; this file only runs its share in a worker of its own. Fewer cores than 3: nothing here.
import { it } from 'vitest'
import { SHARDS } from './handCheck/shard.js'

if (2 < SHARDS) {
  globalThis.__REG_SHARD = 2
  try { await import('./REG_handCheck.test.js') } finally { delete globalThis.__REG_SHARD }
} else it.skip('REG shard 3: this machine runs ' + SHARDS + ' shard(s)', () => {})
