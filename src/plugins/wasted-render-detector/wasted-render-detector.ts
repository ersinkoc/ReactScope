import type {
  Kernel,
  KernelOptions,
  Plugin,
  WastedRender,
  WastedRenderStats,
  WastedRenderReason,
} from '../../types'
import { normalizeHistorySize, pruneComponentMap, trimToLimit } from '../../kernel/retention'

export interface WastedRenderDetectorAPI {
  [key: string]: unknown
  getWastedRenders(componentId: string): WastedRender[]
  getWastedRenderCount(componentId: string): number
  getWastedRenderPercentage(componentId: string): number
  getAllWastedRenders(): Map<string, WastedRender[]>
  getMostWastefulComponents(limit?: number): WastedRenderStats[]
  clearWastedRenders(componentId?: string): void
  markAsWasted(componentId: string, reason: WastedRenderReason, details?: string): void
}

/**
 * Wasted Render Detector Plugin
 * Records renders where props/state didn't actually change.
 *
 * `withScope` reports re-renders with identical props automatically. Other
 * integrations can call `api.markAsWasted()` or `checkAndMarkWasted()`.
 */
export class WastedRenderDetectorPlugin implements Plugin {
  readonly name = 'wasted-render-detector'
  readonly version = '1.0.0'

  private kernel: Kernel | null = null
  private wastedRenders = new Map<string, WastedRender[]>()
  private maxHistorySize = 100

  readonly api: WastedRenderDetectorAPI = {
    getWastedRenders: (componentId: string) => {
      return this.wastedRenders.get(componentId) ?? []
    },

    getWastedRenderCount: (componentId: string) => {
      return this.wastedRenders.get(componentId)?.length ?? 0
    },

    getWastedRenderPercentage: (componentId: string) => {
      const metrics = this.kernel?.getMetrics().get(componentId)
      if (!metrics || metrics.renderCount === 0) {
        return 0
      }
      const wastedCount = this.wastedRenders.get(componentId)?.length ?? 0
      return (wastedCount / metrics.renderCount) * 100
    },

    getAllWastedRenders: () => {
      return new Map(this.wastedRenders)
    },

    getMostWastefulComponents: (limit = 10) => {
      const stats: WastedRenderStats[] = []

      for (const [componentId, wasted] of this.wastedRenders) {
        const metrics = this.kernel?.getMetrics().get(componentId)
        if (!metrics) continue

        stats.push({
          componentId,
          componentName: metrics.componentName,
          wastedCount: wasted.length,
          wastedPercentage:
            metrics.renderCount > 0 ? (wasted.length / metrics.renderCount) * 100 : 0,
        })
      }

      return stats.sort((a, b) => b.wastedCount - a.wastedCount).slice(0, limit)
    },

    clearWastedRenders: (componentId?: string) => {
      if (componentId) {
        this.wastedRenders.delete(componentId)
      } else {
        this.wastedRenders.clear()
      }
    },

    markAsWasted: (componentId: string, reason: WastedRenderReason, details?: string) => {
      this.recordWastedRender(componentId, reason, details ?? '')
    },
  }

  readonly hooks = {
    onConfigure: (options: KernelOptions) => {
      this.maxHistorySize = normalizeHistorySize(options.maxHistorySize)
      for (const [id, wasted] of this.wastedRenders) {
        this.wastedRenders.set(id, trimToLimit(wasted, this.maxHistorySize))
      }
      pruneComponentMap(this.wastedRenders, this.kernel)
    },
  }

  install(kernel: Kernel): void {
    this.kernel = kernel
    this.maxHistorySize = kernel.getOptions().maxHistorySize ?? 100
  }

  uninstall(): void {
    this.kernel = null
    this.wastedRenders.clear()
  }

  private recordWastedRender(
    componentId: string,
    reason: WastedRenderReason,
    details: string
  ): void {
    if (!this.kernel) return

    const metrics = this.kernel.getMetrics().get(componentId)

    const wastedRender: WastedRender = {
      timestamp: Date.now(),
      reason,
      details,
      componentId,
      componentName: metrics?.componentName ?? 'Unknown',
    }

    let wasted = this.wastedRenders.get(componentId)
    if (!wasted) {
      wasted = []
      this.wastedRenders.set(componentId, wasted)
      pruneComponentMap(this.wastedRenders, this.kernel)
    }

    wasted.push(wastedRender)

    // Limit history size
    if (wasted.length > this.maxHistorySize) {
      this.wastedRenders.set(componentId, wasted.slice(-this.maxHistorySize))
    }

    // Update metrics
    this.kernel.updateMetrics(componentId, {
      wastedRenderCount: (metrics?.wastedRenderCount ?? 0) + 1,
    })

    // Update render history to mark as wasted
    if (metrics && metrics.renderHistory.length > 0) {
      const lastRecord = metrics.renderHistory[metrics.renderHistory.length - 1]
      if (lastRecord) {
        lastRecord.wasWasted = true
      }
    }
  }

  /**
   * Check if the last render was wasted based on props comparison.
   */
  checkAndMarkWasted(
    componentId: string,
    prevProps: unknown,
    nextProps: unknown,
    prevState?: unknown,
    nextState?: unknown
  ): boolean {
    // Check props
    if (prevProps === nextProps || this.shallowEqual(prevProps, nextProps)) {
      // Check state if provided
      if (prevState === undefined && nextState === undefined) {
        this.recordWastedRender(componentId, 'props-unchanged', 'Props are shallow equal')
        return true
      }

      if (prevState === nextState || this.shallowEqual(prevState, nextState)) {
        this.recordWastedRender(
          componentId,
          'props-unchanged',
          'Both props and state are shallow equal'
        )
        return true
      }
    }

    return false
  }

  private shallowEqual(a: unknown, b: unknown): boolean {
    if (Object.is(a, b)) {
      return true
    }

    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
      return false
    }

    const keysA = Object.keys(a)
    const keysB = Object.keys(b)

    if (keysA.length !== keysB.length) {
      return false
    }

    const objA = a as Record<string, unknown>
    const objB = b as Record<string, unknown>

    for (const key of keysA) {
      if (!Object.prototype.hasOwnProperty.call(objB, key) || !Object.is(objA[key], objB[key])) {
        return false
      }
    }

    return true
  }
}

/**
 * Create a new wasted render detector plugin instance.
 */
export function createWastedRenderDetectorPlugin(): WastedRenderDetectorPlugin {
  return new WastedRenderDetectorPlugin()
}
