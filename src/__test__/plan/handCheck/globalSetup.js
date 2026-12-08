// The hand check's app server, once per test run (vite.config.js test.globalSetup): one Vite dev server for every REG
// shard's Chromium (handCheck/browser.js startApp takes its URL with inject('regAppUrl')).
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url))

export default async function setup({ provide }) {
  // (round 8) a run with no click tests in it (test:quick's unit run): no app server
  if (process.env.REG_NO_APP === '1') return
  /* (dimensions) the click workers by the memory free now, decided once for the run (the workers read REG_SHARDS —
     handCheck/shard.js): each is a Chromium and a test worker, about 0.9 GB; with too little free a worker died and its
     browser with it, and every test after it failed */
  if (!process.env.REG_SHARDS) {
    const os = await import('node:os'), GB = 1024 ** 3
    process.env.REG_SHARDS = String(Math.max(2, Math.min(12, os.cpus().length, Math.floor((os.freemem() - 1.5 * GB) / (0.9 * GB)))))
  }
  const { createServer } = await import('vite')
  // (round 8) its own dependency cache: a dev server run alongside (npm run dev) re-optimizing the shared one reloaded every
  // test page mid-test
  const server = await createServer({ root: ROOT, logLevel: 'error', cacheDir: 'node_modules/.vite-reg', server: { port: 5290, strictPort: false, hmr: false } })
  await server.listen()
  provide('regAppUrl', server.resolvedUrls.local[0])
  /* (round 8) warmed once before any worker's Chromium asks for it: one page loads the app, so every module is transformed and
     the dependencies optimized — the workers' first loads then come from the cache instead of all asking a cold server at once */
  try {
    const { chromium } = await import('playwright-core'), { chromiumPath } = await import('./browser.js')
    const b = await chromium.launch({ executablePath: chromiumPath(chromium) })
    try { const p = await b.newPage(); await p.goto(server.resolvedUrls.local[0], { timeout: 180000 }); await p.getByRole('button', { name: 'Sign in' }).waitFor({ timeout: 180000 }) } finally { await b.close() }
  } catch { /* the workers load it themselves */ }
  // (round 8) the folder the REG shards claim their tests in (handCheck/shard.js dealer().it) — one per run
  const { mkdtempSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path')
  const claims = mkdtempSync(join(tmpdir(), 'reg-claims-'))
  provide('regClaimDir', claims)
  return async () => { await server.close(); rmSync(claims, { recursive: true, force: true }) }
}
