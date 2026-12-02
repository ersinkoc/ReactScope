import { useState } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, act, renderHook } from '@testing-library/react'
import { ReactScopeProvider, useScope, withScope, Scope } from '../../../src/react'
import type { Kernel, KernelEvent } from '../../../src/types'

function withKernel() {
  const ref: { current: Kernel | null } = { current: null }
  const events: KernelEvent[] = []
  const onReady = (k: Kernel) => {
    ref.current = k
    for (const type of ['mount', 'unmount', 'render', 'props-change'] as const) {
      k.on(type, (e) => events.push(e))
    }
  }
  return { ref, events, onReady }
}

const flushMicrotasks = () =>
  act(async () => {
    await Promise.resolve()
  })

describe('tracking integrations', () => {
  it('useScope manual trackRender / trackPropsChange', () => {
    const onRender = vi.fn()
    const { ref, onReady } = withKernel()
    const { result } = renderHook(() => useScope('Manual', { onRender }), {
      wrapper: ({ children }) => (
        <ReactScopeProvider onReady={onReady}>{children}</ReactScopeProvider>
      ),
    })
    act(() => {
      result.current.trackRender(42, 'update')
      result.current.trackPropsChange([])
      result.current.trackPropsChange([{ key: 'a', prev: 1, next: 2, isDeepEqual: false }])
    })
    const metrics = ref.current!.getMetrics().get(result.current.componentId)!
    expect(metrics.lastRenderTime).toBe(42)
    expect(metrics.propsChangeCount).toBe(1)
    expect(result.current.lastRenderTime).toBe(42)
    expect(result.current.averageRenderTime).toBeGreaterThan(0)
    expect(result.current.wastedRenders).toBe(0)
    expect(onRender).toHaveBeenLastCalledWith(expect.objectContaining({ lastRenderTime: 42 }))
  })

  it('reports the real unmount after the commit, once', async () => {
    const { ref, events, onReady } = withKernel()
    function C() {
      useScope('C')
      return null
    }
    const { rerender } = render(
      <ReactScopeProvider onReady={onReady}>
        <C />
      </ReactScopeProvider>
    )
    rerender(<ReactScopeProvider onReady={onReady}>{null}</ReactScopeProvider>)
    await flushMicrotasks()
    expect(events.filter((e) => e.type === 'unmount')).toHaveLength(1)
    const c = [...ref.current!.getMetrics().getAll().values()][0]!
    expect(c.isCurrentlyMounted).toBe(false)
    expect(c.unmountTime).not.toBeNull()
  })

  it('withScope reports changed props with trackProps and nests children', async () => {
    const { ref, events, onReady } = withKernel()
    const Leaf = withScope(
      function Leaf({ v }: { v: number }) {
        return <i>{v}</i>
      },
      { name: 'Leaf', trackProps: true }
    )
    let bump: () => void = () => {}
    function App() {
      const [v, setV] = useState(0)
      bump = () => setV((x) => x + 1)
      return (
        <Scope name="Root">
          <Leaf v={v} />
        </Scope>
      )
    }
    render(
      <ReactScopeProvider onReady={onReady}>
        <App />
      </ReactScopeProvider>
    )
    act(() => bump())
    const change = events.find((e) => e.type === 'props-change')
    expect(change && change.type === 'props-change' && change.changes[0]?.key).toBe('v')
    const leaf = [...ref.current!.getMetrics().getAll().values()].find(
      (m) => m.componentName === 'Leaf'
    )!
    const root = [...ref.current!.getMetrics().getAll().values()].find(
      (m) => m.componentName === 'Root'
    )!
    expect(leaf.parentId).toBe(root.componentId)
    expect(leaf.wastedRenderCount).toBe(0)
    expect(ref.current!.getMetrics().getTree().nodeMap.get(leaf.componentId)?.depth).toBe(1)
  })

  it('stops reporting while the provider is disabled', () => {
    const { events, onReady } = withKernel()
    const W = withScope(() => null, { name: 'W' })
    const { rerender } = render(
      <ReactScopeProvider onReady={onReady} enabled={false}>
        <W />
      </ReactScopeProvider>
    )
    rerender(
      <ReactScopeProvider onReady={onReady} enabled={false}>
        <W />
      </ReactScopeProvider>
    )
    expect(events).toHaveLength(0)
  })

  it('applies option changes to the kernel', () => {
    const { ref, onReady } = withKernel()
    const { rerender } = render(
      <ReactScopeProvider onReady={onReady} options={{ maxHistorySize: 10 }}>
        {null}
      </ReactScopeProvider>
    )
    rerender(
      <ReactScopeProvider onReady={onReady} options={{ maxHistorySize: 20, sampleRate: 0.5 }}>
        {null}
      </ReactScopeProvider>
    )
    expect(ref.current!.getOptions()).toMatchObject({ maxHistorySize: 20, sampleRate: 0.5 })
  })

  it('keeps timeline entries small (no render history copies)', () => {
    const { ref, onReady } = withKernel()
    function C() {
      useScope('C')
      return null
    }
    const { rerender } = render(
      <ReactScopeProvider onReady={onReady}>
        <C />
      </ReactScopeProvider>
    )
    rerender(
      <ReactScopeProvider onReady={onReady}>
        <C />
      </ReactScopeProvider>
    )
    const updates = ref
      .current!.getMetrics()
      .getTimeline()
      .filter((e) => e.type === 'metrics-update')
    expect(updates.length).toBeGreaterThan(0)
    for (const entry of updates) {
      expect((entry.data.metrics as Record<string, unknown>).renderHistory).toBeUndefined()
    }
  })
})
