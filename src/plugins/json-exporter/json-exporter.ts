import type {
  Kernel,
  Plugin,
  ExportSummary,
  ComponentSummary,
  SerializableMetrics,
  SerializableTreeNode,
  ComponentMetrics,
  TreeNode,
  TimelineEvent,
} from '../../types'
import { safeStringify, toSerializable } from '../../utils/serialize'
import { getRootNodes } from '../../utils/tree'

export interface JSONExporterAPI {
  [key: string]: unknown
  exportAll(): string
  exportComponent(componentId: string): string
  exportSummary(): ExportSummary
  downloadJSON(filename?: string): void
  getSerializableMetrics(): SerializableMetrics
  exportToClipboard(): Promise<void>
}

/**
 * JSON Exporter Plugin
 * Exports metrics as JSON for CI/CD integration.
 */
export class JSONExporterPlugin implements Plugin {
  readonly name = 'json-exporter'
  readonly version = '1.0.0'

  private kernel: Kernel | null = null

  readonly api: JSONExporterAPI = {
    exportAll: () => {
      return safeStringify(this.getSerializableMetrics(), 2)
    },

    exportComponent: (componentId: string) => {
      const metrics = this.kernel?.getMetrics().get(componentId)
      if (!metrics) {
        return JSON.stringify({ error: 'Component not found' })
      }
      return safeStringify(this.serializeMetrics(metrics), 2)
    },

    exportSummary: () => {
      return this.generateSummary()
    },

    downloadJSON: (filename?: string) => {
      this.download(filename)
    },

    getSerializableMetrics: () => {
      return this.getSerializableMetrics()
    },

    exportToClipboard: async () => {
      const json = this.api.exportAll()
      await navigator.clipboard.writeText(json)
    },
  }

  install(kernel: Kernel): void {
    this.kernel = kernel
  }

  uninstall(): void {
    this.kernel = null
  }

  private getSerializableMetrics(): SerializableMetrics {
    if (!this.kernel) {
      return {
        components: [],
        tree: { root: null, roots: [] },
        timeline: [],
        session: { start: 0, end: 0, duration: 0 },
      }
    }

    const metricsStore = this.kernel.getMetrics()
    const allMetrics = metricsStore.getAll()
    const tree = metricsStore.getTree()

    const components = Array.from(allMetrics.entries()).map(([id, metrics]) => ({
      id,
      name: metrics.componentName,
      metrics: this.serializeMetrics(metrics),
    }))

    const roots = getRootNodes(tree)
      .map((node) => this.serializeTree(node))
      .filter((node): node is SerializableTreeNode => node !== null)

    return {
      components,
      tree: { root: this.serializeTree(tree.root), roots },
      timeline: toSerializable(metricsStore.getTimeline()) as TimelineEvent[],
      session: {
        start: metricsStore.getSessionStart(),
        end: Date.now(),
        duration: metricsStore.getSessionDuration(),
      },
    }
  }

  private serializeMetrics(metrics: ComponentMetrics): ComponentMetrics {
    return {
      ...metrics,
      renderHistory: [...metrics.renderHistory],
      childIds: [...metrics.childIds],
    }
  }

  private serializeTree(node: TreeNode | null): SerializableTreeNode | null {
    if (!node) return null

    return {
      id: node.id,
      name: node.name,
      children: node.children
        .map((child) => this.serializeTree(child))
        .filter(Boolean) as SerializableTreeNode[],
      depth: node.depth,
    }
  }

  private generateSummary(): ExportSummary {
    if (!this.kernel) {
      return {
        totalComponents: 0,
        totalRenders: 0,
        totalWastedRenders: 0,
        averageRenderTime: 0,
        slowestComponents: [],
        mostWastedComponents: [],
        timestamp: new Date().toISOString(),
        duration: 0,
      }
    }

    const metricsStore = this.kernel.getMetrics()
    const allMetrics = Array.from(metricsStore.getAll().values())

    let totalRenders = 0
    let totalWastedRenders = 0
    let totalRenderTime = 0

    const componentStats: ComponentSummary[] = []

    for (const metrics of allMetrics) {
      totalRenders += metrics.renderCount
      totalWastedRenders += metrics.wastedRenderCount
      totalRenderTime += metrics.totalRenderTime

      componentStats.push({
        componentId: metrics.componentId,
        componentName: metrics.componentName,
        renderCount: metrics.renderCount,
        averageRenderTime: metrics.averageRenderTime,
        wastedRenderCount: metrics.wastedRenderCount,
      })
    }

    const slowestComponents = [...componentStats]
      .sort((a, b) => b.averageRenderTime - a.averageRenderTime)
      .slice(0, 10)

    const mostWastedComponents = [...componentStats]
      .sort((a, b) => b.wastedRenderCount - a.wastedRenderCount)
      .slice(0, 10)

    return {
      totalComponents: allMetrics.length,
      totalRenders,
      totalWastedRenders,
      averageRenderTime: totalRenders > 0 ? totalRenderTime / totalRenders : 0,
      slowestComponents,
      mostWastedComponents,
      timestamp: new Date().toISOString(),
      duration: metricsStore.getSessionDuration(),
    }
  }

  private download(filename?: string): void {
    const json = this.api.exportAll()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)

    const name = filename ?? `reactscope-export-${Date.now()}.json`

    // Some browsers (Firefox) only follow a click on a link that is in the
    // document, and revoking the URL in the same task can cancel the download.
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.style.display = 'none'
    const parent = document.body ?? document.documentElement
    parent.appendChild(link)
    try {
      link.click()
    } finally {
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 0)
    }
  }
}

/**
 * Create a new JSON exporter plugin instance.
 */
export function createJSONExporterPlugin(): JSONExporterPlugin {
  return new JSONExporterPlugin()
}
