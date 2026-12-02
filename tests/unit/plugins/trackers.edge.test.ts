import { describe, it, expect } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel'
import {
  createDefaultMetrics,
  createMetricsStore,
  type MetricsStoreImpl,
} from '../../../src/kernel/metrics-store'
import { createRenderTrackerPlugin } from '../../../src/plugins/render-tracker/render-tracker'
import { createPropsDifferPlugin } from '../../../src/plugins/props-differ/props-differ'
import type { PropsChangeEvent, RenderEvent } from '../../../src/types'

const render = (id: string, duration: number, timestamp: number): RenderEvent => ({
  type: 'render',
  timestamp,
  componentId: id,
  componentName: id.toUpperCase(),
  duration,
  phase: 'update',
})

describe('RenderTrackerPlugin (real kernel)', () => {
  it('returns defaults without data or kernel', () => {
    const plugin = createRenderTrackerPlugin()
    const { api } = plugin
    expect(api.getAverageRenderTime('x')).toBe(0)
    expect(api.getTotalRenderTime('x')).toBe(0)
    expect(api.getLastRenderTime('x')).toBe(0)
    expect(api.getRenderHistory('x')).toEqual([])
    expect(api.getSlowRenders()).toEqual([])
    expect(api.getRendersByTimeRange(0, 10)).toEqual([])
    expect(api.getAllRenderCounts().size).toBe(0)
    plugin.hooks.onRender(render('a', 1, 1))
    expect(api.getRenderHistory('a')).toEqual([])
  })

  it('tracks renders and answers queries', () => {
    const kernel = createKernel()
    const plugin = createRenderTrackerPlugin()
    plugin.install(kernel)
    const { api } = plugin
    plugin.hooks.onRender(render('a', 10, 100))
    plugin.hooks.onRender(render('a', 30, 200))
    plugin.hooks.onRender(render('b', 20, 150))
    expect(api.getAverageRenderTime('a')).toBe(20)
    expect(api.getTotalRenderTime('a')).toBe(40)
    expect(api.getLastRenderTime('a')).toBe(30)
    expect(api.getRenderHistory('a')).toHaveLength(2)
    expect(api.getSlowRenders().map((r) => r.duration)).toEqual([30, 20])
    expect(api.getSlowRenders(25).map((r) => r.duration)).toEqual([30])
    expect(api.getRendersByTimeRange(120, 200).map((r) => r.timestamp)).toEqual([150, 200])
    expect(api.getRendersByTimeRange(300, 400)).toEqual([])
    expect(api.getAllRenderCounts()).toEqual(
      new Map([
        ['a', 2],
        ['b', 1],
      ])
    )
  })

  it('caps render history and falls back to 1000 entries without a kernel option', () => {
    const kernel = createKernel({ maxHistorySize: 2 })
    const plugin = createRenderTrackerPlugin()
    plugin.install(kernel)
    for (let i = 0; i < 3; i++) plugin.hooks.onRender(render('a', i, i))
    expect(plugin.api.getRenderHistory('a').map((r) => r.duration)).toEqual([1, 2])

    const other = createRenderTrackerPlugin()
    const real = createKernel()
    other.install({
      ...real,
      getOptions: () => ({}),
      getMetrics: () => real.getMetrics(),
      updateMetrics: real.updateMetrics.bind(real),
    })
    other.hooks.onRender(render('z', 1, 1))
    expect(real.getMetrics().get('z')!.renderHistory).toHaveLength(1)
  })

  it('calls and clears an active unsubscribe on uninstall', () => {
    const plugin = createRenderTrackerPlugin()
    let called = 0
    ;(plugin as unknown as { unsubscribe: (() => void) | null }).unsubscribe = () => {
      called++
    }
    plugin.uninstall()
    plugin.uninstall()
    expect(called).toBe(1)
  })
})

describe('PropsDifferPlugin (real kernel)', () => {
  const change = (id: string, keys: string[]): PropsChangeEvent => ({
    type: 'props-change',
    timestamp: Date.now(),
    componentId: id,
    componentName: id,
    changes: keys.map((key) => ({ key, prev: 1, next: 2, isDeepEqual: false })),
  })

  it('records snapshots, changes and statistics', () => {
    const kernel = createKernel({ maxHistorySize: 2 })
    const plugin = createPropsDifferPlugin()
    plugin.install(kernel)
    const { api } = plugin
    expect(api.getPropsHistory('a')).toEqual([])
    expect(api.getMostChangedProps('a')).toEqual([])

    plugin.recordSnapshot('a', { x: 1 })
    plugin.recordSnapshot('a', { x: 2 })
    plugin.recordSnapshot('a', { x: 3 })
    expect(api.getPropsHistory('a').map((s) => s.props['x'])).toEqual([2, 3])

    plugin.hooks.onPropsChange(change('a', ['x']))
    plugin.hooks.onPropsChange(change('a', ['x', 'y']))
    plugin.hooks.onPropsChange(change('a', ['y']))
    expect(api.getChangeFrequency('a', 'x')).toBe(2)
    expect(api.getLastChange('a')!.map((c) => c.key)).toEqual(['y'])
    const stats = api.getMostChangedProps('a', 1)
    expect(stats).toHaveLength(1)
    expect(stats[0]!.changeCount).toBe(2)
    expect(kernel.getMetrics().get('a')!.propsChangeCount).toBe(3)

    // a component that only has changes, no snapshots
    plugin.hooks.onPropsChange(change('b', ['k']))
    expect(api.getMostChangedProps('b')[0]!.lastChange).toBeGreaterThan(0)

    api.clearHistory('a')
    expect(api.getPropsHistory('a')).toEqual([])
    api.clearHistory()
    expect(api.getLastChange('b')).toBeNull()
  })

  it('ignores changes without a kernel and uses the default history size', () => {
    const plugin = createPropsDifferPlugin()
    plugin.hooks.onPropsChange(change('a', ['x']))
    expect(plugin.api.getLastChange('a')).toBeNull()
    const real = createKernel()
    plugin.install({ ...real, getOptions: () => ({}) })
    expect((plugin as unknown as { maxHistorySize: number }).maxHistorySize).toBe(100)
    expect(
      (
        plugin as unknown as { getLastChangeTime(id: string, key: string): number }
      ).getLastChangeTime('none', 'x')
    ).toBe(0)
  })

  it('compares primitive and object props', () => {
    const { api } = createPropsDifferPlugin()
    expect(api.compareProps(1, 1)).toEqual([])
    expect(api.compareProps(1, 2)).toEqual([{ key: '$root', prev: 1, next: 2, isDeepEqual: false }])
    expect(api.compareProps(null, { a: 1 })).toHaveLength(1)
    expect(api.compareProps({ a: [1] }, { a: [1], b: 2 })).toEqual([
      { key: 'a', prev: [1], next: [1], isDeepEqual: true },
      { key: 'b', prev: undefined, next: 2, isDeepEqual: false },
    ])
  })
})

describe('MetricsStoreImpl (edge cases)', () => {
  it('aggregates counts and render times', () => {
    const store = createMetricsStore() as MetricsStoreImpl
    expect(store.getAverageRenderTime()).toBe(0)
    const a = createDefaultMetrics('a', 'A')
    a.isCurrentlyMounted = true
    a.renderCount = 2
    a.totalRenderTime = 10
    a.wastedRenderCount = 1
    const b = createDefaultMetrics('b', 'B')
    b.renderCount = 2
    b.totalRenderTime = 30
    store.set('a', a)
    store.set('b', b)
    expect(store.getComponentCount()).toBe(2)
    expect(store.getMountedComponentCount()).toBe(1)
    expect(store.getTotalRenderCount()).toBe(4)
    expect(store.getTotalWastedRenderCount()).toBe(1)
    expect(store.getAverageRenderTime()).toBe(10)
    expect(store.getLastUpdate()).toBeGreaterThan(0)
    const data = store.getData()
    expect(data.components.size).toBe(2)
    expect(data.timeline).toEqual([])
  })

  it('keeps tree nodes in sync with set/update and ignores updates of unknown ids', () => {
    const store = createMetricsStore() as MetricsStoreImpl
    store.updateTree('a', 'A', null)
    store.updateTree('a', 'Renamed', null)
    expect(store.getTree().nodeMap.get('a')!.name).toBe('Renamed')
    const metrics = createDefaultMetrics('a', 'A')
    store.set('a', metrics)
    expect(store.getTree().nodeMap.get('a')!.metrics).toBe(metrics)
    store.update('missing', { renderCount: 1 })
    expect(store.get('missing')).toBeUndefined()
  })

  it('limits and clears the timeline and trims history when the size shrinks', () => {
    const store = createMetricsStore() as MetricsStoreImpl
    for (let i = 0; i < 5; i++)
      store.addTimelineEvent({ id: String(i), type: 'render', timestamp: i, data: {} })
    expect(store.getTimeline(2).map((e) => e.id)).toEqual(['3', '4'])
    expect(store.getTimeline(0)).toHaveLength(5)
    const m = createDefaultMetrics('a', 'A')
    m.renderHistory = [1, 2, 3, 4].map((t) => ({
      timestamp: t,
      duration: 1,
      phase: 'update',
      wasWasted: false,
      propsChanged: [],
    }))
    store.set('a', m)
    store.setMaxHistorySize(3)
    expect(store.getTimeline()).toHaveLength(3)
    expect(store.get('a')!.renderHistory).toHaveLength(3)
    store.setMaxHistorySize(10)
    expect(store.getTimeline()).toHaveLength(3)
    store.clearTimeline()
    expect(store.getTimeline()).toEqual([])
  })

  it('attaches nodes whose metrics are missing and removes nodes without parent metrics', () => {
    const store = createMetricsStore() as MetricsStoreImpl
    store.updateTree('p', 'P', null)
    store.updateTree('c', 'C', 'p')
    expect(
      store
        .getTree()
        .nodeMap.get('p')!
        .children.map((n) => n.id)
    ).toEqual(['c'])
    const c = createDefaultMetrics('c', 'C')
    c.parentId = 'p'
    store.set('c', c)
    // re-adding the parent does not attach the child twice
    store.updateTree('p', 'P', null)
    expect(store.getTree().nodeMap.get('p')!.children).toHaveLength(1)
    store.removeFromTree('c')
    expect(store.getTree().nodeMap.has('c')).toBe(false)
  })
})
