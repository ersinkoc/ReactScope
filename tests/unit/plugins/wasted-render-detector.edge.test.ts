import { describe, it, expect } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel'
import { createWastedRenderDetectorPlugin } from '../../../src/plugins/wasted-render-detector/wasted-render-detector'
import type { Kernel } from '../../../src/types'

function setup(options: Parameters<typeof createKernel>[0] = {}) {
  const kernel = createKernel(options) as Kernel
  const plugin = createWastedRenderDetectorPlugin()
  plugin.install(kernel)
  return { kernel, plugin, api: plugin.api }
}

describe('WastedRenderDetectorPlugin (real kernel)', () => {
  it('returns empty defaults for unknown components', () => {
    const { api } = setup()
    expect(api.getWastedRenders('x')).toEqual([])
    expect(api.getWastedRenderCount('x')).toBe(0)
    expect(api.getWastedRenderPercentage('x')).toBe(0)
    expect(api.getAllWastedRenders().size).toBe(0)
    expect(api.getMostWastefulComponents()).toEqual([])
  })

  it('records wasted renders for unknown and known components', () => {
    const { kernel, api } = setup()
    api.markAsWasted('ghost', 'props-unchanged')
    // the kernel creates metrics for the unknown id on update
    expect(api.getWastedRenders('ghost')[0]).toMatchObject({ componentName: 'Unknown', details: '' })

    kernel.updateMetrics('c', { componentName: 'C', renderCount: 4 })
    kernel.getMetrics().get('c')!.renderHistory.push({ timestamp: 1, duration: 1, phase: 'update' } as never)
    api.markAsWasted('c', 'props-unchanged', 'same props')
    expect(api.getWastedRenderCount('c')).toBe(1)
    expect(api.getWastedRenderPercentage('c')).toBe(25)
    expect(kernel.getMetrics().get('c')!.wastedRenderCount).toBe(1)
    expect(kernel.getMetrics().get('c')!.renderHistory.at(-1)!.wasWasted).toBe(true)
    expect(api.getAllWastedRenders().get('c')).toHaveLength(1)
  })

  it('reports 0% for components that never rendered and sorts the most wasteful', () => {
    const { kernel, api } = setup()
    kernel.updateMetrics('a', { componentName: 'A', renderCount: 0 })
    kernel.updateMetrics('b', { componentName: 'B', renderCount: 2 })
    api.markAsWasted('a', 'props-unchanged')
    api.markAsWasted('b', 'props-unchanged')
    api.markAsWasted('b', 'props-unchanged')
    expect(api.getWastedRenderPercentage('a')).toBe(0)
    // renderCount was reset to 0 for "a" so the percentage is 0
    kernel.getMetrics().update('a', { renderCount: 0 })
    const stats = api.getMostWastefulComponents()
    expect(stats.map((s) => s.componentId)).toEqual(['b', 'a'])
    expect(stats.find((s) => s.componentId === 'a')!.wastedPercentage).toBe(0)
    expect(stats.find((s) => s.componentId === 'b')!.wastedPercentage).toBe(100)
    expect(api.getMostWastefulComponents(1)).toHaveLength(1)

    // components whose metrics are gone are skipped
    kernel.getMetrics().delete('a')
    expect(api.getMostWastefulComponents().map((s) => s.componentId)).toEqual(['b'])

    api.clearWastedRenders('b')
    expect(api.getWastedRenderCount('b')).toBe(0)
    api.clearWastedRenders()
    expect(api.getAllWastedRenders().size).toBe(0)
  })

  it('keeps only maxHistorySize wasted renders per component', () => {
    const { kernel, api } = setup({ maxHistorySize: 2 })
    kernel.updateMetrics('c', { componentName: 'C', renderCount: 3 })
    api.markAsWasted('c', 'props-unchanged', '1')
    api.markAsWasted('c', 'props-unchanged', '2')
    api.markAsWasted('c', 'props-unchanged', '3')
    expect(api.getWastedRenders('c').map((w) => w.details)).toEqual(['2', '3'])
  })

  it('falls back to a history size of 100 when the kernel has none', () => {
    const plugin = createWastedRenderDetectorPlugin()
    const kernel = createKernel() as Kernel
    const fake = { ...kernel, getOptions: () => ({}) } as unknown as Kernel
    plugin.install(fake)
    expect((plugin as unknown as { maxHistorySize: number }).maxHistorySize).toBe(100)
  })

  it('ignores marks after uninstall', () => {
    const { plugin, api } = setup()
    plugin.uninstall()
    api.markAsWasted('c', 'props-unchanged')
    expect(api.getWastedRenderCount('c')).toBe(0)
  })

  describe('checkAndMarkWasted', () => {
    it('marks renders with identical or shallow-equal props and no state', () => {
      const { plugin, api } = setup()
      const props = { a: 1 }
      expect(plugin.checkAndMarkWasted('c', props, props)).toBe(true)
      expect(plugin.checkAndMarkWasted('c', { a: 1 }, { a: 1 })).toBe(true)
      expect(api.getWastedRenders('c')[0]!.details).toBe('Props are shallow equal')
    })

    it('marks renders when both props and state are equal', () => {
      const { plugin, api } = setup()
      const state = { s: 1 }
      expect(plugin.checkAndMarkWasted('c', { a: 1 }, { a: 1 }, state, state)).toBe(true)
      expect(plugin.checkAndMarkWasted('c', { a: 1 }, { a: 1 }, { s: 1 }, { s: 1 })).toBe(true)
      expect(api.getWastedRenders('c').at(-1)!.details).toBe('Both props and state are shallow equal')
    })

    it('does not mark renders when props or state changed', () => {
      const { plugin } = setup()
      expect(plugin.checkAndMarkWasted('c', { a: 1 }, { a: 2 })).toBe(false)
      expect(plugin.checkAndMarkWasted('c', { a: 1 }, { a: 1, b: 2 })).toBe(false)
      expect(plugin.checkAndMarkWasted('c', { a: 1 }, { b: 1 })).toBe(false)
      expect(plugin.checkAndMarkWasted('c', 1, 2)).toBe(false)
      expect(plugin.checkAndMarkWasted('c', null, {})).toBe(false)
      expect(plugin.checkAndMarkWasted('c', {}, null)).toBe(false)
      expect(plugin.checkAndMarkWasted('c', 'x', {})).toBe(false)
      expect(plugin.checkAndMarkWasted('c', {}, 'x')).toBe(false)
      expect(plugin.checkAndMarkWasted('c', {}, {}, { s: 1 }, { s: 2 })).toBe(false)
      expect(plugin.checkAndMarkWasted('c', {}, {}, undefined, { s: 1 })).toBe(false)
    })
  })
})
