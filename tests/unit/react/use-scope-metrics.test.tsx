import type React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { renderHook, render, waitFor, act } from '@testing-library/react'
import { ReactScopeProvider, useScope, useScopeMetrics, useScopeSummary } from '../../../src/react'
import { SUBSCRIPTION_INTERVAL_MS } from '../../../src/react/internal'
import type { ComponentMetrics, Kernel } from '../../../src/types'

describe('useScopeMetrics', () => {
  it('should return undefined for non-existent component', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ReactScopeProvider>{children}</ReactScopeProvider>
    )

    const { result } = renderHook(() => useScopeMetrics('non-existent'), { wrapper })

    expect(result.current).toBeUndefined()
  })

  it('should return metrics for a tracked component in the same provider', async () => {
    let id = ''
    let seen: ComponentMetrics | undefined
    function Tracked() {
      id = useScope('TrackedComponent').componentId
      return null
    }
    function Reader() {
      seen = useScopeMetrics(id)
      return null
    }

    render(
      <ReactScopeProvider>
        <Tracked />
        <Reader />
      </ReactScopeProvider>
    )

    await waitFor(() => expect(seen?.componentName).toBe('TrackedComponent'))
    expect(seen?.renderCount).toBe(1)
    expect(seen?.isCurrentlyMounted).toBe(true)
  })

  it('should throttle updates and stop after unmount', async () => {
    vi.useFakeTimers()
    try {
      let kernel: Kernel | null = null
      let renders = 0
      function Reader() {
        renders++
        useScopeMetrics('x')
        return null
      }
      const { unmount } = render(
        <ReactScopeProvider onReady={(k) => (kernel = k)}>
          <Reader />
        </ReactScopeProvider>
      )
      const start = renders
      act(() => {
        for (let i = 0; i < 50; i++)
          kernel!.updateMetrics('x', { componentName: 'X', renderCount: i })
      })
      act(() => {
        vi.advanceTimersByTime(SUBSCRIPTION_INTERVAL_MS)
      })
      expect(renders - start).toBe(1)

      unmount()
      const errors = vi.spyOn(console, 'error')
      kernel!.updateMetrics('x', { renderCount: 99 })
      vi.advanceTimersByTime(SUBSCRIPTION_INTERVAL_MS * 2)
      expect(errors).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('useScopeSummary aggregates all components', async () => {
    let summary: ReturnType<typeof useScopeSummary> | null = null
    function A() {
      useScope('A')
      return null
    }
    function Summary() {
      summary = useScopeSummary()
      return null
    }
    render(
      <ReactScopeProvider>
        <A />
        <A />
        <Summary />
      </ReactScopeProvider>
    )
    await waitFor(() => expect(summary?.totalComponents).toBe(2))
    expect(summary!.totalRenders).toBe(2)
  })

  it('should return undefined when used outside provider', () => {
    // useScopeContextSafe returns null instead of throwing when outside provider
    // useScopeMetrics gracefully handles this and returns undefined
    const { result } = renderHook(() => useScopeMetrics('any-id'))

    expect(result.current).toBeUndefined()
  })
})
