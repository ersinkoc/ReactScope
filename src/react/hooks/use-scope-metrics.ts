import type { ComponentMetrics } from '../../types'
import { useScopeContextSafe } from '../context'
import { useThrottledMetrics } from '../internal'

const matchAll = () => true

/**
 * Hook to read metrics for a specific component.
 * Read-only - no tracking is performed.
 *
 * Re-renders at most every 100 ms while the component's metrics change, so it is
 * safe to use inside the scope it observes.
 */
export function useScopeMetrics(componentId: string): ComponentMetrics | undefined {
  const kernel = useScopeContextSafe()
  return useThrottledMetrics(
    kernel,
    () => kernel?.getMetrics().get(componentId),
    (id) => id === componentId,
    [componentId]
  )
}

/**
 * Hook to read all metrics.
 * Returns a Map of all component metrics, refreshed at most every 100 ms.
 */
export function useAllScopeMetrics(): Map<string, ComponentMetrics> {
  const kernel = useScopeContextSafe()
  return useThrottledMetrics(
    kernel,
    () => kernel?.getMetrics().getAll() ?? new Map<string, ComponentMetrics>(),
    matchAll,
    []
  )
}

/**
 * Hook to get summary statistics.
 */
export function useScopeSummary(): {
  totalComponents: number
  totalRenders: number
  totalWastedRenders: number
  averageRenderTime: number
} {
  const metrics = useAllScopeMetrics()

  let totalRenders = 0
  let totalWastedRenders = 0
  let totalRenderTime = 0

  for (const m of metrics.values()) {
    totalRenders += m.renderCount
    totalWastedRenders += m.wastedRenderCount
    totalRenderTime += m.totalRenderTime
  }

  return {
    totalComponents: metrics.size,
    totalRenders,
    totalWastedRenders,
    averageRenderTime: totalRenders > 0 ? totalRenderTime / totalRenders : 0,
  }
}
