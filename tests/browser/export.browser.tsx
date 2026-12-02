/**
 * The JSON export as a real download in Chromium, and the network correlator
 * fed by the browser's own Resource Timing entries of real requests.
 * Run with `npm run test:browser`.
 */
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, test } from 'vitest'
import {
  ReactScopeProvider,
  Scope,
  createJSONExporterPlugin,
  createNetworkCorrelatorPlugin,
  exportMetrics,
  useScope,
  type Kernel,
  type SerializableMetrics,
} from '../../src/index'
import { cleanup, commands, mount, sleep } from './harness'

afterEach(cleanup)

let bump: () => void = () => {}
function App() {
  const [count, setCount] = useState(0)
  bump = () => setCount((n) => n + 1)
  useScope('App')
  return (
    <Scope name="Panel">
      <span>{count}</span>
    </Scope>
  )
}

describe('JSON export download', () => {
  test('downloadJSON() saves the export under the given name and revokes its URL', async () => {
    const exporter = createJSONExporterPlugin()
    mount(
      <ReactScopeProvider plugins={[exporter]}>
        <App />
      </ReactScopeProvider>
    )
    flushSync(bump)

    const urls: string[] = []
    const createObjectURL = URL.createObjectURL
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      const url = createObjectURL.call(URL, blob)
      urls.push(url)
      return url
    }
    try {
      await commands.expectDownload()
      exporter.api.downloadJSON('profile.json')
      const download = await commands.takeDownload()
      expect(download.filename).toBe('profile.json')
      const data = JSON.parse(download.text) as SerializableMetrics
      expect(JSON.parse(exporter.api.exportAll())).toMatchObject({
        components: data.components,
        tree: data.tree,
      })
      const byName = Object.fromEntries(
        data.components.map((component) => [component.name, component.metrics.renderCount])
      )
      expect(byName).toMatchObject({ App: 2, Panel: 2 })
      // The download link was removed again.
      expect(document.querySelector('a[download]')).toBeNull()
    } finally {
      URL.createObjectURL = createObjectURL
    }

    expect(urls).toHaveLength(1)
    await sleep(20)
    await expect(fetch(urls[0]!)).rejects.toThrow()
  })

  test('the default file name carries a timestamp; exportMetrics() reads the provider', async () => {
    const exporter = createJSONExporterPlugin()
    mount(
      <ReactScopeProvider plugins={[exporter]}>
        <App />
      </ReactScopeProvider>
    )
    await commands.expectDownload()
    const before = Date.now()
    exporter.api.downloadJSON()
    const download = await commands.takeDownload()
    const match = /^reactscope-export-(\d+)\.json$/.exec(download.filename)
    expect(match).not.toBeNull()
    expect(Number(match![1])).toBeGreaterThanOrEqual(before)
    expect(Number(match![1])).toBeLessThanOrEqual(Date.now())

    // The global kernel is the provider's: exportMetrics() exports the same data.
    const names = (text: string) =>
      (JSON.parse(text) as SerializableMetrics).components.map((component) => component.name).sort()
    expect(names(download.text)).toEqual(['App', 'Panel'])
    expect(names(exportMetrics())).toEqual(['App', 'Panel'])
  })
})

describe('network correlator with real requests', () => {
  test('Resource Timing entries are recorded with status and size, and renders correlate', async () => {
    const network = createNetworkCorrelatorPlugin()
    let kernel: Kernel | null = null
    mount(
      <ReactScopeProvider plugins={[network]} onReady={(k) => (kernel = k)}>
        <App />
      </ReactScopeProvider>
    )
    network.api.startCapturing()

    const ok = `/__test/resource?status=200&size=2048&delay=30&n=${Math.random()}`
    const missing = `/__test/resource?status=404&size=10&n=${Math.random()}`
    await (await fetch(ok)).json()
    flushSync(bump)
    await (await fetch(missing)).text()

    const find = (path: string) =>
      network.api.getAllRequests().find((request) => request.url.endsWith(path))
    await expect.poll(() => [find(ok), find(missing)].every(Boolean)).toBe(true)

    const okRequest = find(ok)!
    expect(okRequest.status).toBe(200)
    expect(okRequest.size).toBeGreaterThan(2048)
    expect(okRequest.endTime - okRequest.startTime).toBeGreaterThanOrEqual(25)
    expect(find(missing)!.status).toBe(404)

    // The render right after the first response is correlated with it.
    const renders = network.api.getRendersForRequest(okRequest.id)
    const names = new Set(renders.map((event) => event.componentName))
    expect(names.has('App')).toBe(true)
    expect(kernel).not.toBeNull()

    network.api.stopCapturing()
    const count = network.api.getAllRequests().length
    await (await fetch(`/__test/resource?n=${Math.random()}`)).text()
    await sleep(100)
    expect(network.api.getAllRequests()).toHaveLength(count)
  })
})
