import type React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { ReactScopeProvider, useScope } from '../../../src/react'
import type { Kernel, PropsChangeEvent } from '../../../src/types'

describe('useScope', () => {
  it('should return scope handle with correct properties', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ReactScopeProvider>{children}</ReactScopeProvider>
    )

    const { result } = renderHook(() => useScope('TestComponent'), { wrapper })

    expect(result.current).toBeDefined()
    expect(typeof result.current.componentId).toBe('string')
    expect(typeof result.current.renderCount).toBe('number')
    expect(typeof result.current.lastRenderTime).toBe('number')
    expect(typeof result.current.averageRenderTime).toBe('number')
    expect(typeof result.current.wastedRenders).toBe('number')
    expect(typeof result.current.isTracking).toBe('boolean')
  })

  it('should increment render count on re-render', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ReactScopeProvider>{children}</ReactScopeProvider>
    )

    const { result, rerender } = renderHook(() => useScope('TestComponent'), { wrapper })

    // the handle reads committed renders live: 1 after mount
    expect(result.current.renderCount).toBe(1)

    rerender()
    rerender()

    // read during the 3rd render: 2 renders committed before it
    expect(result.current.renderCount).toBe(3)
  })

  it('should have unique componentId for different component names', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ReactScopeProvider>{children}</ReactScopeProvider>
    )

    const { result: result1 } = renderHook(() => useScope('Component1'), { wrapper })
    const { result: result2 } = renderHook(() => useScope('Component2'), { wrapper })

    expect(result1.current.componentId).not.toBe(result2.current.componentId)
  })

  it('should report changed props with trackProps + props', () => {
    let kernel: Kernel | null = null
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ReactScopeProvider onReady={(k) => (kernel = k)}>{children}</ReactScopeProvider>
    )
    const events: PropsChangeEvent[] = []

    const { rerender } = renderHook(
      (props: { a: number; b: string }) => useScope('TestComponent', { trackProps: true, props }),
      { wrapper, initialProps: { a: 1, b: 'x' } }
    )
    kernel!.on('props-change', (e) => events.push(e))

    rerender({ a: 2, b: 'x' })
    rerender({ a: 2, b: 'x' })

    expect(events).toHaveLength(1)
    expect(events[0]!.changes.map((c) => c.key)).toEqual(['a'])
  })

  it('should have onRender callback in options', () => {
    const onRender = vi.fn()
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ReactScopeProvider>{children}</ReactScopeProvider>
    )

    const { result, rerender } = renderHook(
      () => useScope('TestComponent', { onRender }),
      { wrapper }
    )
    rerender()

    expect(onRender).toHaveBeenCalledTimes(2)
    expect(onRender.mock.calls[1]![0]).toMatchObject({
      componentId: result.current.componentId,
      componentName: 'TestComponent',
      renderCount: 2,
    })
  })

  it('should return null kernel when used outside provider', () => {
    // useScopeContextSafe returns null instead of throwing when outside provider
    // The hook gracefully handles this case
    const { result } = renderHook(() => useScope('TestComponent'))

    // Hook should still work but isTracking should be false
    expect(result.current).toBeDefined()
    expect(result.current.isTracking).toBe(false)
  })
})
