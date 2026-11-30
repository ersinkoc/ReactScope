import { describe, it, expect } from 'vitest'
import { createMetricsStore, createDefaultMetrics } from '../../../src/kernel/metrics-store'
import { getRootNodes } from '../../../src/utils/tree'

function add(store: ReturnType<typeof createMetricsStore>, id: string, parentId: string | null) {
  const metrics = createDefaultMetrics(id, id.toUpperCase())
  metrics.parentId = parentId
  store.set(id, metrics)
  store.updateTree(id, id.toUpperCase(), parentId)
}

describe('MetricsStore tree', () => {
  it('adopts children reported before their parent and fixes depths', () => {
    const store = createMetricsStore()
    add(store, 'grandchild', 'child')
    add(store, 'child', 'parent')
    add(store, 'parent', null)

    const tree = store.getTree()
    expect(tree.root?.id).toBe('parent')
    expect(getRootNodes(tree).map((n) => n.id)).toEqual(['parent'])
    expect(tree.nodeMap.get('child')?.depth).toBe(1)
    expect(tree.nodeMap.get('grandchild')?.depth).toBe(2)
    expect(store.get('parent')?.childIds).toEqual(['child'])
  })

  it('moves the root to the next top-level node when the root is removed', () => {
    const store = createMetricsStore()
    add(store, 'a', null)
    add(store, 'b', null)
    expect(store.getTree().root?.id).toBe('a')
    store.removeFromTree('a')
    expect(store.getTree().root?.id).toBe('b')
    store.removeFromTree('b')
    expect(store.getTree().root).toBeNull()
  })

  it('updates the parent childIds on removal', () => {
    const store = createMetricsStore()
    add(store, 'p', null)
    add(store, 'c', 'p')
    store.removeFromTree('c')
    expect(store.get('p')?.childIds).toEqual([])
    expect(store.getTree().nodeMap.has('c')).toBe(false)
  })
})
