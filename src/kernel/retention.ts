import type { Kernel } from '../types'

/**
 * How many entries a history buffer (and how many unmounted components) a kernel
 * keeps: its `maxHistorySize` option, 1000 by default.
 */
export function retentionLimit(kernel: Kernel): number {
  return normalizeHistorySize(kernel.getOptions().maxHistorySize)
}

/**
 * A usable `maxHistorySize`: a whole number of at least 1. Anything else (0,
 * negative, NaN, Infinity, undefined) falls back to the default of 1000, so no
 * history buffer is ever left unbounded.
 */
export function normalizeHistorySize(size: unknown): number {
  return typeof size === 'number' && size >= 1 && Number.isFinite(size) ? Math.floor(size) : 1000
}

/**
 * Keep at most the newest `limit` items of `list`.
 */
export function trimToLimit<T>(list: T[], limit: number): T[] {
  return list.length > limit ? list.slice(-limit) : list
}

/**
 * Drop per-component plugin data for components the metrics store no longer
 * holds, once the map grows past the kernel's retention limit.
 */
export function pruneComponentMap(map: Map<string, unknown>, kernel: Kernel | null): void {
  if (!kernel) return
  const limit = retentionLimit(kernel)
  if (map.size <= limit) return
  const store = kernel.getMetrics()
  for (const id of Array.from(map.keys())) {
    if (map.size <= limit) break
    if (!store.get(id)) {
      map.delete(id)
    }
  }
}
