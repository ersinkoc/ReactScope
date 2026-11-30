import type { Kernel } from '../types'

/**
 * How many entries a history buffer (and how many unmounted components) a kernel
 * keeps: its `maxHistorySize` option, 1000 by default.
 */
export function retentionLimit(kernel: Kernel): number {
  const size = kernel.getOptions().maxHistorySize
  return typeof size === 'number' && size >= 1 ? Math.floor(size) : 1000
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
