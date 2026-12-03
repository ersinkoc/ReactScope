import { createPlugin, type Plugin } from '@oxog/reactscope'

interface AlertPluginOptions {
  slowThreshold?: number
  wastedThreshold?: number
  enabled?: boolean
}

export interface AlertRecord {
  type: 'slow' | 'wasted'
  componentName: string
  /** Render duration in ms for 'slow', wasted render count for 'wasted'. */
  value: number
  timestamp: number
}

/**
 * Custom plugin that alerts when components have performance issues
 */
export function createAlertPlugin(options: AlertPluginOptions = {}): Plugin {
  const {
    slowThreshold = 16,
    wastedThreshold = 3,
    enabled = true,
  } = options

  const alerts: AlertRecord[] = []
  // Wasted render count at the last 'wasted' alert, per component
  const lastWastedAlert = new Map<string, number>()
  let isEnabled = enabled

  return createPlugin({
    name: 'alert-plugin',
    version: '1.0.0',

    // Lifecycle: called when the plugin is registered with / removed from the kernel
    install: () => {
      console.log('[AlertPlugin] Installed with options:', {
        slowThreshold,
        wastedThreshold,
      })
    },

    uninstall: () => {
      console.log('[AlertPlugin] Uninstalled')
    },

    hooks: {
      onRender: (event) => {
        if (!isEnabled) return

        // Check for slow renders
        if (event.duration > slowThreshold) {
          const alert: AlertRecord = {
            type: 'slow',
            componentName: event.componentName,
            value: event.duration,
            timestamp: Date.now(),
          }
          alerts.push(alert)

          console.warn(
            `[AlertPlugin] Slow render detected: ${event.componentName} took ${event.duration.toFixed(2)}ms`
          )
        }
      },

      // Wasted renders are detected by the built-in wasted-render-detector
      // (for components wrapped with withScope) and show up in the metrics.
      onMetricsUpdate: (event) => {
        if (!isEnabled) return

        const { componentId, componentName, wastedRenderCount } = event.metrics
        const lastAlertAt = lastWastedAlert.get(componentId) ?? 0
        if (wastedRenderCount >= lastAlertAt + wastedThreshold) {
          lastWastedAlert.set(componentId, wastedRenderCount)
          alerts.push({
            type: 'wasted',
            componentName,
            value: wastedRenderCount,
            timestamp: Date.now(),
          })

          console.warn(
            `[AlertPlugin] ${componentName} has ${wastedRenderCount} wasted renders (identical props)`
          )
        }
      },

      // Emitted for components tracked with props (withScope with trackProps,
      // or useScope with { props, trackProps: true }).
      onPropsChange: (event) => {
        if (!isEnabled) return

        const referenceOnly = event.changes.filter((change) => change.isDeepEqual)
        if (referenceOnly.length > 0) {
          console.info(
            `[AlertPlugin] ${event.componentName}: props changed by reference only: ` +
              referenceOnly.map((change) => change.key).join(', ')
          )
        }
      },
    },

    api: {
      getAlerts: (): AlertRecord[] => [...alerts],

      getSlowAlerts: (): AlertRecord[] => alerts.filter((a) => a.type === 'slow'),

      getWastedAlerts: (): AlertRecord[] => alerts.filter((a) => a.type === 'wasted'),

      clearAlerts: (): void => {
        alerts.length = 0
      },

      enable: (): void => {
        isEnabled = true
      },

      disable: (): void => {
        isEnabled = false
      },

      isEnabled: (): boolean => isEnabled,
    },
  })
}
