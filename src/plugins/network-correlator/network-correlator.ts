import type {
  Kernel,
  KernelOptions,
  Plugin,
  RenderEvent,
  NetworkRequest,
  Correlation,
  RequestStats,
} from '../../types'
import { uid } from '../../utils/uid'
import { normalizeHistorySize, trimToLimit } from '../../kernel/retention'

export interface NetworkCorrelatorAPI {
  [key: string]: unknown
  getRequestsForComponent(componentId: string): NetworkRequest[]
  getRendersForRequest(requestId: string): RenderEvent[]
  getCorrelations(): Correlation[]
  startCapturing(): void
  stopCapturing(): void
  isCapturing(): boolean
  getRequestStats(): RequestStats
  clearRequests(): void
  getAllRequests(): NetworkRequest[]
}

/**
 * Network Correlator Plugin
 * Correlates renders with network requests.
 */
export class NetworkCorrelatorPlugin implements Plugin {
  readonly name = 'network-correlator'
  readonly version = '1.0.0'

  private capturing = false
  private requests: NetworkRequest[] = []
  private renderEvents: RenderEvent[] = []
  private correlations: Correlation[] = []
  private observer: PerformanceObserver | null = null
  private maxHistorySize = 1000
  private correlationWindow = 100 // ms - time window to correlate request completion with renders

  readonly api: NetworkCorrelatorAPI = {
    getRequestsForComponent: (componentId: string) => {
      return this.getRequestsForComponent(componentId)
    },

    getRendersForRequest: (requestId: string) => {
      const correlation = this.correlations.find((c) => c.request.id === requestId)
      return correlation?.renders ?? []
    },

    getCorrelations: () => {
      return [...this.correlations]
    },

    startCapturing: () => {
      this.startCapturing()
    },

    stopCapturing: () => {
      this.stopCapturing()
    },

    isCapturing: () => {
      return this.capturing
    },

    getRequestStats: () => {
      return this.getStats()
    },

    clearRequests: () => {
      this.requests = []
      this.correlations = []
    },

    getAllRequests: () => {
      return [...this.requests]
    },
  }

  readonly hooks = {
    onConfigure: (options: KernelOptions) => {
      this.maxHistorySize = normalizeHistorySize(options.maxHistorySize)
      this.requests = trimToLimit(this.requests, this.maxHistorySize)
      this.renderEvents = trimToLimit(this.renderEvents, this.maxHistorySize)
      this.correlations = trimToLimit(this.correlations, this.maxHistorySize)
    },

    onRender: (event: RenderEvent) => {
      if (this.capturing) {
        this.recordRenderEvent(event)
      }
    },
  }

  install(kernel: Kernel): void {
    this.maxHistorySize = kernel.getOptions().maxHistorySize ?? 1000
  }

  uninstall(): void {
    this.stopCapturing()
    this.requests = []
    this.renderEvents = []
    this.correlations = []
  }

  private startCapturing(): void {
    if (this.capturing) return

    this.capturing = true

    // Use PerformanceObserver to capture network requests
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        this.observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.entryType === 'resource') {
              this.recordRequest(entry as PerformanceResourceTiming)
            }
          }
        })

        this.observer.observe({ entryTypes: ['resource'] })
      } catch (error) {
        console.warn('[ReactScope] PerformanceObserver not supported:', error)
      }
    }
  }

  private stopCapturing(): void {
    if (!this.capturing) return

    this.capturing = false

    if (this.observer) {
      this.observer.disconnect()
      this.observer = null
    }
  }

  private recordRequest(entry: PerformanceResourceTiming): void {
    // Filter out data URLs, extensions, etc.
    if (entry.name.startsWith('data:') || entry.name.startsWith('chrome-extension:')) {
      return
    }

    // Resource Timing does not expose the HTTP method; the status is only
    // available in newer browsers (`responseStatus`) and is 0 when unknown.
    const status = (entry as PerformanceResourceTiming & { responseStatus?: number }).responseStatus
    const request: NetworkRequest = {
      id: uid(),
      url: entry.name,
      method: 'GET',
      startTime: entry.startTime,
      endTime: entry.responseEnd,
      status: typeof status === 'number' ? status : 0,
      size: entry.transferSize || 0,
    }

    this.requests.push(request)

    // Limit history
    if (this.requests.length > this.maxHistorySize) {
      this.requests = this.requests.slice(-this.maxHistorySize)
    }

    // Find correlated renders (renders that happened shortly after request completed)
    this.findCorrelations(request)
  }

  private recordRenderEvent(event: RenderEvent): void {
    this.renderEvents.push(event)

    // Limit history
    if (this.renderEvents.length > this.maxHistorySize) {
      this.renderEvents = this.renderEvents.slice(-this.maxHistorySize)
    }

    // The resource entry is often observed before the renders it causes.
    const renderTime = this.toPerformanceTime(event.timestamp)
    // Only recent requests can be in the window; bound the scan.
    const from = Math.max(0, this.requests.length - 200)
    for (let i = this.requests.length - 1; i >= from; i--) {
      const request = this.requests[i]!
      if (this.isInWindow(request, renderTime)) {
        this.addCorrelation(request, [event])
      }
    }
  }

  /** Render events carry `Date.now()` timestamps; requests use `performance.now()` time. */
  private toPerformanceTime(timestamp: number): number {
    const origin = typeof performance !== 'undefined' ? performance.timeOrigin : 0
    return timestamp - origin
  }

  private isInWindow(request: NetworkRequest, renderTime: number): boolean {
    return renderTime >= request.endTime && renderTime <= request.endTime + this.correlationWindow
  }

  private findCorrelations(request: NetworkRequest): void {
    // Renders already recorded within the correlation window after completion
    const correlatedRenders = this.renderEvents.filter((render) =>
      this.isInWindow(request, this.toPerformanceTime(render.timestamp))
    )

    if (correlatedRenders.length > 0) {
      this.addCorrelation(request, correlatedRenders)
    }
  }

  private addCorrelation(request: NetworkRequest, renders: RenderEvent[]): void {
    let correlation = this.correlations.find((c) => c.request.id === request.id)
    if (!correlation) {
      correlation = { request, renders: [], timeGap: 0 }
      this.correlations.push(correlation)

      // Limit correlations
      if (this.correlations.length > this.maxHistorySize) {
        this.correlations = this.correlations.slice(-this.maxHistorySize)
      }
    }

    for (const render of renders) {
      if (!correlation.renders.includes(render)) {
        correlation.renders.push(render)
      }
    }
    correlation.renders.sort((a, b) => a.timestamp - b.timestamp)
    const first = correlation.renders[0]
    correlation.timeGap = first ? this.toPerformanceTime(first.timestamp) - request.endTime : 0
  }

  private getRequestsForComponent(componentId: string): NetworkRequest[] {
    const componentRequests: NetworkRequest[] = []

    for (const correlation of this.correlations) {
      if (correlation.renders.some((r) => r.componentId === componentId)) {
        componentRequests.push(correlation.request)
      }
    }

    return componentRequests
  }

  private getStats(): RequestStats {
    if (this.requests.length === 0) {
      return {
        totalRequests: 0,
        averageTime: 0,
        slowestRequest: null,
      }
    }

    const times = this.requests.map((r) => r.endTime - r.startTime)
    const averageTime = times.reduce((a, b) => a + b, 0) / times.length

    const slowestIndex = times.indexOf(Math.max(...times))
    const slowestRequest = this.requests[slowestIndex] ?? null

    return {
      totalRequests: this.requests.length,
      averageTime,
      slowestRequest,
    }
  }
}

/**
 * Create a new network correlator plugin instance.
 */
export function createNetworkCorrelatorPlugin(): NetworkCorrelatorPlugin {
  return new NetworkCorrelatorPlugin()
}
