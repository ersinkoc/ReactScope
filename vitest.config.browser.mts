import { readFileSync } from 'node:fs'
import type { Download } from 'playwright'
import { defineConfig, type Plugin } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'
import type { BrowserCommandContext } from 'vitest/node'

// Real-browser tests (Chromium through Playwright): what happy-dom cannot show,
// such as React's development build timing real renders (<Profiler> durations,
// StrictMode double rendering) in real roots, the dashboard's shadow DOM laid
// out, dragged and typed into with trusted input, timers, observers and
// listeners released on unmount, and the JSON export as a real download.
// Run with `npm run test:browser` (CI installs Playwright's Chromium). Locally an
// installed Chrome can be used instead of downloading one:
// `PW_CHANNEL=chrome npm run test:browser`.
const channel = process.env.PW_CHANNEL

/**
 * `/__test/resource?status=&size=&delay=`: a response with that status and body
 * size after `delay` ms, for the network correlator's Resource Timing entries.
 */
const testServer: Plugin = {
  name: 'reactscope-test-endpoints',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!req.url?.startsWith('/__test/resource')) return next()
      const query = new URL(req.url, 'http://localhost').searchParams
      setTimeout(
        () => {
          res.statusCode = Number(query.get('status') ?? 200)
          res.setHeader('content-type', 'application/json')
          res.setHeader('cache-control', 'no-store')
          res.end(JSON.stringify({ data: 'x'.repeat(Number(query.get('size') ?? 16)) }))
        },
        Number(query.get('delay') ?? 0)
      )
    })
  },
}

/** Test-frame client coordinates to page coordinates (the frame may be offset or scaled). */
async function toPage(context: BrowserCommandContext, x: number, y: number) {
  const frame = await context.frame()
  const element = await frame.frameElement()
  const box = await element.boundingBox()
  if (!box) throw new Error('The test frame has no box')
  const width = await frame.evaluate(() => window.innerWidth)
  const scale = box.width / width
  return { x: box.x + x * scale, y: box.y + y * scale }
}

export interface MouseStep {
  type: 'move' | 'down' | 'up'
  x: number
  y: number
}

/** The download each browser session (test file) is waiting for. */
const downloads = new Map<string, Promise<Download>>()

export default defineConfig({
  plugins: [testServer],
  test: {
    include: ['tests/browser/**/*.browser.{ts,tsx}'],
    testTimeout: 30000,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(channel ? { launchOptions: { channel } } : {}),
      viewport: { width: 1024, height: 768 },
      screenshotFailures: false,
      commands: {
        /**
         * Trusted mouse input at test-frame coordinates (the dashboard lives in a
         * shadow root, where locators do not reach): moves, presses and releases.
         */
        async mouse(context: BrowserCommandContext, steps: MouseStep[]) {
          for (const step of steps) {
            const point = await toPage(context, step.x, step.y)
            await context.page.mouse.move(point.x, point.y, { steps: 2 })
            if (step.type === 'down') await context.page.mouse.down()
            if (step.type === 'up') await context.page.mouse.up()
          }
        },
        /** Emulates the system color scheme (`prefers-color-scheme`). */
        async colorScheme(context: BrowserCommandContext, scheme: 'light' | 'dark') {
          await context.page.emulateMedia({ colorScheme: scheme })
        },
        /** Starts waiting for the next download of the page (call before triggering it). */
        expectDownload(context: BrowserCommandContext) {
          const download = context.page.waitForEvent('download', { timeout: 10000 })
          // Rejections are reported by takeDownload(); never unhandled.
          download.catch(() => {})
          downloads.set(context.sessionId, download)
        },
        /** The awaited download: its suggested file name and text. The file is deleted. */
        async takeDownload(context: BrowserCommandContext) {
          const pending = downloads.get(context.sessionId)
          downloads.delete(context.sessionId)
          if (!pending) throw new Error('expectDownload() was not called')
          const download = await pending
          const path = await download.path()
          try {
            return { filename: download.suggestedFilename(), text: readFileSync(path, 'utf8') }
          } finally {
            await download.delete()
          }
        },
      },
      instances: [{ browser: 'chromium' }],
    },
  },
})
