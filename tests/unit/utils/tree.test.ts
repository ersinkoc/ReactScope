import { describe, it, expect } from 'vitest'
import {
  createTree,
  createNode,
  addChild,
  removeNode,
  findNode,
  updateNodeMetrics,
  traverseDepthFirst,
  traverseBreadthFirst,
  getAncestors,
  getDescendants,
  flattenTree,
  getNodeDepth,
  isAncestor,
  getPath,
  countNodes,
  getMaxDepth,
  toggleNode,
  expandAll,
  collapseAll,
  filterTree,
  searchTree,
  getRootNodes,
  setSubtreeDepth,
} from '../../../src/utils/tree'
import type { ComponentMetrics, ComponentTree, TreeNode } from '../../../src/types'

/**
 * root
 * ├─ a
 * │  └─ a1
 * └─ b
 */
function buildTree(): {
  tree: ComponentTree
  root: TreeNode
  a: TreeNode
  a1: TreeNode
  b: TreeNode
} {
  const tree = createTree()
  const root = createNode('root', 'Root')
  const a = createNode('a', 'Alpha')
  const a1 = createNode('a1', 'AlphaChild')
  const b = createNode('b', 'Beta')
  addChild(root, a)
  addChild(a, a1)
  addChild(root, b)
  tree.root = root
  for (const n of [root, a, a1, b]) tree.nodeMap.set(n.id, n)
  return { tree, root, a, a1, b }
}

describe('tree utils', () => {
  it('creates empty trees and nodes with defaults', () => {
    expect(createTree()).toEqual({ root: null, nodeMap: new Map() })
    expect(createNode('x', 'X')).toEqual({
      id: 'x',
      name: 'X',
      children: [],
      metrics: null,
      depth: 0,
      isExpanded: true,
    })
    expect(createNode('y', 'Y', null, 3).depth).toBe(3)
  })

  it('addChild sets depth and replaces a child with the same id', () => {
    const { root, a } = buildTree()
    expect(a.depth).toBe(1)
    const replacement = createNode('a', 'AlphaV2')
    addChild(root, replacement)
    expect(root.children).toHaveLength(2)
    expect(root.children[0]).toBe(replacement)
    expect(replacement.depth).toBe(1)
  })

  it('removeNode removes a subtree, clears the root and reports missing ids', () => {
    const { tree, root } = buildTree()
    expect(removeNode(tree, 'missing')).toBe(false)
    expect(removeNode(tree, 'a')).toBe(true)
    expect(root.children.map((c) => c.id)).toEqual(['b'])
    expect(tree.nodeMap.has('a1')).toBe(false)
    expect(removeNode(tree, 'root')).toBe(true)
    expect(tree.root).toBeNull()
    expect(countNodes(tree)).toBe(0)
  })

  it('finds nodes and updates metrics', () => {
    const { tree, a } = buildTree()
    expect(findNode(tree, 'a')).toBe(a)
    expect(findNode(tree, 'zzz')).toBeUndefined()
    const metrics = { componentId: 'a' } as ComponentMetrics
    expect(updateNodeMetrics(tree, 'a', metrics)).toBe(true)
    expect(a.metrics).toBe(metrics)
    expect(updateNodeMetrics(tree, 'zzz', metrics)).toBe(false)
  })

  it('traverses depth-first and stops when the callback returns false', () => {
    const { tree } = buildTree()
    const visited: string[] = []
    traverseDepthFirst(tree, (n, depth) => {
      visited.push(`${n.id}:${depth}`)
    })
    expect(visited).toEqual(['root:0', 'a:1', 'a1:2', 'b:1'])

    const stopped: string[] = []
    traverseDepthFirst(tree, (n) => {
      stopped.push(n.id)
      return n.id !== 'a1'
    })
    expect(stopped).toEqual(['root', 'a', 'a1'])

    const atRoot: string[] = []
    traverseDepthFirst(tree, (n) => {
      atRoot.push(n.id)
      return false
    })
    expect(atRoot).toEqual(['root'])

    const calls: string[] = []
    traverseDepthFirst(createTree(), (n) => {
      calls.push(n.id)
    })
    expect(calls).toEqual([])
  })

  it('traverses breadth-first and stops when the callback returns false', () => {
    const { tree } = buildTree()
    const visited: string[] = []
    traverseBreadthFirst(tree, (n, depth) => {
      visited.push(`${n.id}:${depth}`)
    })
    expect(visited).toEqual(['root:0', 'a:1', 'b:1', 'a1:2'])

    const stopped: string[] = []
    traverseBreadthFirst(tree, (n) => {
      stopped.push(n.id)
      return n.id !== 'a'
    })
    expect(stopped).toEqual(['root', 'a'])

    const calls: string[] = []
    traverseBreadthFirst(createTree(), (n) => {
      calls.push(n.id)
    })
    expect(calls).toEqual([])
  })

  it('computes ancestors, descendants, paths and depths', () => {
    const { tree } = buildTree()
    expect(getAncestors(tree, 'a1').map((n) => n.id)).toEqual(['a', 'root'])
    expect(getAncestors(tree, 'missing')).toEqual([])
    expect(getDescendants(tree, 'root').map((n) => n.id)).toEqual(['a', 'a1', 'b'])
    expect(getDescendants(tree, 'missing')).toEqual([])
    expect(getPath(tree, 'a1').map((n) => n.id)).toEqual(['root', 'a', 'a1'])
    expect(getPath(tree, 'missing')).toEqual([])
    expect(getNodeDepth(tree, 'a1')).toBe(2)
    expect(getNodeDepth(tree, 'missing')).toBe(-1)
    expect(isAncestor(tree, 'root', 'a1')).toBe(true)
    expect(isAncestor(tree, 'b', 'a1')).toBe(false)
  })

  it('flattens, counts and measures the tree', () => {
    const { tree } = buildTree()
    expect(flattenTree(tree).map((n) => n.id)).toEqual(['root', 'a', 'a1', 'b'])
    expect(countNodes(tree)).toBe(4)
    expect(getMaxDepth(tree)).toBe(2)
    expect(getMaxDepth(createTree())).toBe(-1)
  })

  it('toggles, expands and collapses nodes', () => {
    const { tree, a } = buildTree()
    expect(toggleNode(tree, 'a')).toBe(true)
    expect(a.isExpanded).toBe(false)
    expect(toggleNode(tree, 'missing')).toBe(false)
    expandAll(tree)
    expect([...tree.nodeMap.values()].every((n) => n.isExpanded)).toBe(true)
    collapseAll(tree)
    expect([...tree.nodeMap.values()].every((n) => !n.isExpanded)).toBe(true)
  })

  it('filters and searches nodes', () => {
    const { tree } = buildTree()
    expect(filterTree(tree, (n) => n.children.length === 0).map((n) => n.id)).toEqual(['a1', 'b'])
    expect(searchTree(tree, 'ALPHA').map((n) => n.id)).toEqual(['a', 'a1'])
    expect(searchTree(tree, 'nope')).toEqual([])
  })

  it('finds every top-level node and recomputes subtree depths', () => {
    const { tree, root, a1 } = buildTree()
    const sibling = createNode('s', 'Sibling')
    tree.nodeMap.set('s', sibling)
    expect(getRootNodes(tree).map((n) => n.id)).toEqual(['root', 's'])
    setSubtreeDepth(root, 5)
    expect(root.depth).toBe(5)
    expect(a1.depth).toBe(7)
  })
})
