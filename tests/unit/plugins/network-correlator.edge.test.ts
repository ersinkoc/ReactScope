import { describe, it, expect } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel'
import { createNetworkCorrelatorPlugin } from '../../../src/plugins/network-correlator/network-correlator'
import type { RenderEvent } from '../../../src/types'

type Internals = {
  recordRequest(entry: Partial<PerformanceResourceTiming> & { responseStatus?: number }): void
}

const entry = (
  name: string,
  startTime: number,
  responseEnd: number,
  extra: Record<string, unknown> = {}
) =>
  ({
    name,
    startTime,
    responseEnd,
    transferSize: 0,
    ...extra,
  }) as Partial<PerformanceResourceTiming>

/** A render whose Date.now()-based timestamp maps to the given performance time. */
const renderAt = (id: string, perfTime: number): RenderEvent => ({
  type: 'render',
  timestamp: performance.timeOrigin + perfTime,
  componentId: id,
  componentName: id,
  duration: 1,
  phase: 'update',
})

function setup(maxHistorySize?: number) {
  const plugin = createNetworkCorrelatorPlugin()
  plugin.install(createKernel(maxHistorySize ? { maxHistorySize } : {}))
  return { plugin, api: plugin.api, internals: plugin as unknown as Internals }
}

describe('NetworkCorrelatorPlugin (edge cases)', () => {
  it('correlates requests with renders recorded before and after the request entry', () => {
    const { plugin, api, internals } = setup()
    api.startCapturing()
    api.startCapturing()
    plugin.hooks.onRender(renderAt('early', 1050))
    internals.recordRequest(
      entry('https://x.test/a', 1000, 1040, { responseStatus: 201, transferSize: 10 })
    )
    plugin.hooks.onRender(renderAt('late', 1060))
    plugin.hooks.onRender(renderAt('far', 5000))

    const [request] = api.getAllRequests()
    expect(request).toMatchObject({ status: 201, size: 10, method: 'GET' })
    expect(api.getRendersForRequest(request!.id).map((r) => r.componentId)).toEqual([
      'early',
      'late',
    ])
    expect(api.getRendersForRequest('missing')).toEqual([])
    expect(api.getRequestsForComponent('late')).toHaveLength(1)
    expect(api.getRequestsForComponent('far')).toEqual([])
    expect(api.getCorrelations()[0]!.timeGap).toBeCloseTo(10, 0)

    // the same render is not added twice
    internals.recordRequest(entry('https://x.test/b', 1000, 1040))
    expect(api.getCorrelations()).toHaveLength(2)
    api.stopCapturing()
    api.stopCapturing()
    plugin.hooks.onRender(renderAt('ignored', 1045))
    expect(api.getRequestsForComponent('ignored')).toEqual([])
  })

  it('skips data and extension urls and computes request stats', () => {
    const { api, internals } = setup()
    expect(api.getRequestStats()).toEqual({
      totalRequests: 0,
      averageTime: 0,
      slowestRequest: null,
    })
    internals.recordRequest(entry('data:image/png;base64,AAA', 0, 1))
    internals.recordRequest(entry('chrome-extension://abc/x.js', 0, 1))
    internals.recordRequest(entry('https://x.test/1', 0, 10))
    internals.recordRequest(entry('https://x.test/2', 0, 30))
    const stats = api.getRequestStats()
    expect(stats.totalRequests).toBe(2)
    expect(stats.averageTime).toBe(20)
    expect(stats.slowestRequest!.url).toBe('https://x.test/2')
    expect(api.getAllRequests()[0]!.status).toBe(0)
    api.clearRequests()
    expect(api.getAllRequests()).toEqual([])
  })

  it('caps requests, renders and correlations at maxHistorySize', () => {
    const { plugin, api, internals } = setup(2)
    api.startCapturing()
    for (let i = 0; i < 3; i++) {
      internals.recordRequest(entry(`https://x.test/${i}`, i * 1000, i * 1000 + 10))
      plugin.hooks.onRender(renderAt(`r${i}`, i * 1000 + 20))
    }
    expect(api.getAllRequests()).toHaveLength(2)
    expect(api.getCorrelations()).toHaveLength(2)
    expect((plugin as unknown as { renderEvents: unknown[] }).renderEvents).toHaveLength(2)
    plugin.uninstall()
    expect(api.isCapturing()).toBe(false)
    expect(api.getAllRequests()).toEqual([])
  })

  it('falls back to a history size of 1000 when the kernel has none', () => {
    const plugin = createNetworkCorrelatorPlugin()
    const kernel = createKernel()
    plugin.install({ ...kernel, getOptions: () => ({}) })
    expect((plugin as unknown as { maxHistorySize: number }).maxHistorySize).toBe(1000)
  })
})
