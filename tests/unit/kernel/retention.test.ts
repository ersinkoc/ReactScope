import { describe, it, expect } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel'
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
    const map = new Map<string, unknown>([['gone-1', 1], ['kept', 2], ['gone-2', 3]])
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
})
