import { describe, it, expect } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel'
import { createMetricsStore } from '../../../src/kernel/metrics-store'
import { createRenderTrackerPlugin } from '../../../src/plugins/render-tracker/render-tracker'
import { createTimelineRecorderPlugin } from '../../../src/plugins/timeline-recorder/timeline-recorder'
import { createMemoryTrackerPlugin } from '../../../src/plugins/memory-tracker/memory-tracker'
import { createNetworkCorrelatorPlugin } from '../../../src/plugins/network-correlator/network-correlator'
import { createWastedRenderDetectorPlugin } from '../../../src/plugins/wasted-render-detector/wasted-render-detector'
import { createLifecycleTrackerPlugin } from '../../../src/plugins/lifecycle-tracker/lifecycle-tracker'
import { pruneComponentMap, retentionLimit } from '../../../src/kernel/retention'
import { createPropsDifferPlugin } from '../../../src/plugins/props-differ/props-differ'

describe('retention', () => {
  it('uses maxHistorySize, falling back to 1000 for invalid values', () => {
    expect(retentionLimit(createKernel({ maxHistorySize: 5 }))).toBe(5)
    expect(retentionLimit(createKernel({ maxHistorySize: 0 }))).toBe(1000)
    expect(retentionLimit(createKernel())).toBe(1000)
  })

  it('prunes entries of components the store no longer has', () => {
    const kernel = createKernel({ maxHistorySize: 2 })
    kernel.updateMetrics('kept', { componentName: 'Kept' })
    const map = new Map<string, unknown>([
      ['gone-1', 1],
      ['kept', 2],
      ['gone-2', 3],
    ])
    pruneComponentMap(map, kernel)
    expect([...map.keys()]).toEqual(['kept', 'gone-2'])
    pruneComponentMap(map, null)
    expect(map.size).toBe(2)
  })

  it('bounds the props-differ history across components', () => {
    const kernel = createKernel({ maxHistorySize: 3 })
    const differ = createPropsDifferPlugin()
    kernel.register(differ)
    for (let i = 0; i < 10; i++) {
      kernel.emit({
        type: 'props-change',
        timestamp: Date.now(),
        componentId: `c${i}`,
        componentName: 'C',
        changes: [{ key: 'a', prev: 1, next: 2, isDeepEqual: false }],
      })
      kernel.getMetrics().delete(`c${i}`)
    }
    const known = Array.from({ length: 10 }, (_, i) => differ.api.getChangeFrequency(`c${i}`, 'a'))
    expect(known.filter((n) => n > 0).length).toBeLessThanOrEqual(3)
  })

  it('never leaves history unbounded for a non-positive or non-finite maxHistorySize', () => {
    for (const size of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const kernel = createKernel({ maxHistorySize: size })
      kernel.register(createRenderTrackerPlugin())
      for (let i = 0; i < 1500; i++) {
        kernel.emit({
          type: 'render',
          timestamp: i,
          componentId: 'c',
          componentName: 'C',
          duration: 1,
          phase: 'update',
        })
      }
      expect(kernel.getOptions().maxHistorySize).toBe(1000)
      expect(kernel.getMetrics().getTimeline()).toHaveLength(1000)
      expect(kernel.getMetrics().get('c')?.renderHistory).toHaveLength(1000)
    }

    const configured = createKernel({ maxHistorySize: 10 })
    configured.configure({ maxHistorySize: 0 })
    expect(configured.getOptions().maxHistorySize).toBe(1000)

    const store = createMetricsStore(0)
    for (let i = 0; i < 1500; i++)
      store.addTimelineEvent({ id: String(i), type: 'render', timestamp: i, data: {} })
    expect(store.getTimeline()).toHaveLength(1000)
  })

  it('resizes plugin history buffers when maxHistorySize changes with configure()', () => {
    const kernel = createKernel({ maxHistorySize: 1000 })
    const timeline = createTimelineRecorderPlugin()
    const memory = createMemoryTrackerPlugin()
    const network = createNetworkCorrelatorPlugin()
    const props = createPropsDifferPlugin()
    const wasted = createWastedRenderDetectorPlugin()
    const lifecycle = createLifecycleTrackerPlugin()
    for (const plugin of [timeline, memory, network, props, wasted, lifecycle])
      kernel.register(plugin)
    timeline.api.startRecording()
    const fill = (count: number) => {
      for (let i = 0; i < count; i++) {
        kernel.emit({
          type: 'mount',
          timestamp: i,
          componentId: 'c',
          componentName: 'C',
          parentId: null,
        })
        ;(memory as unknown as { recordSnapshot(): void }).recordSnapshot()
        ;(network as unknown as { recordRequest(e: unknown): void }).recordRequest({
          name: `https://x/${i}`,
          startTime: 0,
          responseEnd: 1,
          transferSize: 0,
        })
        props.recordSnapshot('c', { i })
        wasted.api.markAsWasted('c', 'props-unchanged')
      }
    }
    const sizes = () => [
      timeline.api.getEventCount(),
      memory.api.getMemoryHistory().length,
      network.api.getAllRequests().length,
      props.api.getPropsHistory('c').length,
      wasted.api.getWastedRenders('c').length,
      lifecycle.api.getLifecycleHistory('c').length,
    ]
    fill(30)
    kernel.configure({ maxHistorySize: 10 })
    expect(sizes()).toEqual([10, 10, 10, 10, 10, 10])
    kernel.configure({ maxHistorySize: 40 })
    fill(60)
    expect(sizes()).toEqual([40, 40, 40, 40, 40, 40])
  })
})
