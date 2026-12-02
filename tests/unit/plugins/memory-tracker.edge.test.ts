import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel'
import { createMemoryTrackerPlugin } from '../../../src/plugins/memory-tracker/memory-tracker'

const heap = { usedJSHeapSize: 1000, totalJSHeapSize: 4000, jsHeapSizeLimit: 8000 }
let original: PropertyDescriptor | undefined

beforeEach(() => {
  original = Object.getOwnPropertyDescriptor(performance, 'memory')
  heap.usedJSHeapSize = 1000
  Object.defineProperty(performance, 'memory', { get: () => ({ ...heap }), configurable: true })
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  if (original) Object.defineProperty(performance, 'memory', original)
  else delete (performance as { memory?: unknown }).memory
})

function setup(options: Parameters<typeof createKernel>[0] = {}) {
  const kernel = createKernel(options)
  const plugin = createMemoryTrackerPlugin()
  plugin.install(kernel)
  return { kernel, plugin, api: plugin.api }
}

function record(api: ReturnType<typeof setup>['api'], sizes: number[]) {
  heap.usedJSHeapSize = sizes[0]!
  api.startMonitoring(100)
  for (const size of sizes.slice(1)) {
    heap.usedJSHeapSize = size
    vi.advanceTimersByTime(100)
  }
  api.stopMonitoring()
}

describe('MemoryTrackerPlugin (edge cases)', () => {
  it('reports empty stats and no snapshot when the memory API is missing', () => {
    const { api } = setup()
    expect(api.getMemoryStats()).toMatchObject({ min: 0, max: 0, average: 0, trend: 'stable' })
    Object.defineProperty(performance, 'memory', { value: undefined, configurable: true })
    expect(api.getCurrentMemory()).toBeNull()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    api.startMonitoring()
    expect(api.isMonitoring()).toBe(false)
    expect(warn).toHaveBeenCalled()
  })

  it('ignores repeated start/stop calls and skips snapshots once memory disappears', () => {
    const { api } = setup()
    api.startMonitoring(100)
    api.startMonitoring(100)
    expect(api.getMemoryHistory()).toHaveLength(1)
    Object.defineProperty(performance, 'memory', { value: undefined, configurable: true })
    vi.advanceTimersByTime(100)
    expect(api.getMemoryHistory()).toHaveLength(1)
    api.stopMonitoring()
    api.stopMonitoring()
    expect(api.isMonitoring()).toBe(false)
  })

  it('computes trends and stats from the recorded history', () => {
    const { api } = setup()
    record(api, [1000, 1000, 1000])
    expect(api.getMemoryTrend()).toBe('stable')
    api.clearHistory()

    record(
      api,
      Array.from({ length: 10 }, (_, i) => (i < 5 ? 1000 : 2000))
    )
    expect(api.getMemoryTrend()).toBe('increasing')
    expect(api.getMemoryStats()).toMatchObject({
      min: 1000,
      max: 2000,
      average: 1500,
      trend: 'increasing',
    })
    api.clearHistory()

    record(
      api,
      Array.from({ length: 10 }, (_, i) => (i < 5 ? 2000 : 1000))
    )
    expect(api.getMemoryTrend()).toBe('decreasing')
    api.clearHistory()

    record(
      api,
      Array.from({ length: 10 }, () => 1000)
    )
    expect(api.getMemoryTrend()).toBe('stable')
  })

  it('caps the history at maxHistorySize', () => {
    const { api } = setup({ maxHistorySize: 3 })
    record(api, [1, 2, 3, 4, 5])
    expect(api.getMemoryHistory().map((s) => s.usedJSHeapSize)).toEqual([3, 4, 5])
  })

  it('falls back to a history size of 1000 when the kernel has none', () => {
    const plugin = createMemoryTrackerPlugin()
    const kernel = createKernel()
    plugin.install({ ...kernel, getOptions: () => ({}) })
    expect((plugin as unknown as { maxHistorySize: number }).maxHistorySize).toBe(1000)
  })

  it('detects remount, wasted-render and global memory leaks', () => {
    const { kernel, api, plugin } = setup()
    kernel.updateMetrics('remount', {
      componentName: 'Remount',
      isCurrentlyMounted: false,
      mountCount: 4,
    })
    kernel.updateMetrics('mounted', {
      componentName: 'Mounted',
      isCurrentlyMounted: true,
      mountCount: 9,
    })
    kernel.updateMetrics('few', { componentName: 'Few', isCurrentlyMounted: false, mountCount: 2 })
    kernel.updateMetrics('wasteful', {
      componentName: 'Wasteful',
      isCurrentlyMounted: true,
      renderCount: 200,
      wastedRenderCount: 150,
    })
    kernel.updateMetrics('busy', {
      componentName: 'Busy',
      isCurrentlyMounted: true,
      renderCount: 200,
      wastedRenderCount: 10,
    })

    record(
      api,
      Array.from({ length: 60 }, (_, i) => (i < 30 ? 1000 : 3000))
    )
    const leaks = api.detectPotentialLeaks()
    expect(leaks.map((l) => l.componentId).sort()).toEqual(['__global__', 'remount', 'wasteful'])

    // increasing, but by less than 50% overall
    api.clearHistory()
    record(
      api,
      Array.from({ length: 60 }, (_, i) => (i < 30 ? 1000 : 1140))
    )
    expect(api.getMemoryTrend()).toBe('increasing')
    expect(api.detectPotentialLeaks().some((l) => l.componentId === '__global__')).toBe(false)

    // increasing with too few samples for a global leak
    api.clearHistory()
    record(
      api,
      Array.from({ length: 20 }, (_, i) => (i < 10 ? 1000 : 3000))
    )
    expect(api.detectPotentialLeaks().some((l) => l.componentId === '__global__')).toBe(false)

    plugin.uninstall()
    expect(api.detectPotentialLeaks()).toEqual([])
  })

  it('handles an empty average', () => {
    const plugin = createMemoryTrackerPlugin()
    expect((plugin as unknown as { average(v: number[]): number }).average([])).toBe(0)
  })

  it('never polls faster than every 100 ms', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const intervals = vi.spyOn(globalThis, 'setInterval')
    const delays: unknown[] = []
    for (const interval of [undefined, 250, 99, 0, -5, Number.NaN, Number.POSITIVE_INFINITY, 3e9]) {
      const { api } = setup()
      api.startMonitoring(interval)
      delays.push(intervals.mock.calls.at(-1)?.[1])
      api.stopMonitoring()
    }
    expect(delays).toEqual([1000, 250, 100, 1000, 1000, 1000, 1000, 2147483647])
    expect(warn).toHaveBeenCalledTimes(5)
  })
})
