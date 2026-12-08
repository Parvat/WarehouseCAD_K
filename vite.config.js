import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import os from 'node:os'

/* Dev only: a change to a non-component file (src/**\/*.js — the store, utils, constants, hooks) reloads the whole page
   instead of hot-swapping it. A hot swap re-runs the components that import it against a second copy of the canvas
   store, so half the screen reads one store while clicks write the other (a click selects nothing, Lock shows no
   state). Components (.jsx) keep Fast Refresh; CSS still hot-swaps. */
const reloadOnModuleChange = () => ({
  name: 'reload-on-module-change',
  apply: 'serve',
  handleHotUpdate({ file, server }) {
    if (/\/src\/.*\.js$/.test(file.replace(/\\/g, '/'))) {
      server.ws.send({ type: 'full-reload', path: '*' })
      return []
    }
  },
})

export default defineConfig({
  plugins: [react(), reloadOnModuleChange()],
  test: {
    environment: 'node',
    globals: true,
    // a few plan tests run Generate on a 1080 × 410 building (2–4 s alone); under the full suite's
    // parallel load that passes the 5 s default
    testTimeout: 20000,
    // and the setup hooks the same: a beforeEach that re-imports the app's modules and runs a Generate (SBR, GU) is the
    // same work, and timed out at the 10 s default under that load
    hookTimeout: 20000,
    // the hand check (REG): one app server for the whole run; its browser tests run in up to 6 workers at once
    // (src/__test__/plan/handCheck/shard.js)
    globalSetup: ['src/__test__/plan/handCheck/globalSetup.js'],
    // (dimensions) the workers by the memory free (about 0.6 GB each), never more than the cores: with other apps holding most of
    // the memory, a worker per core ran out and died
    maxWorkers: Math.max(3, Math.min(os.cpus().length - 1, Math.floor(os.freemem() / (0.6 * 1024 ** 3)))),
  },
})
