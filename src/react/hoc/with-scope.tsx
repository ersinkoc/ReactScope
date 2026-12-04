import React, { forwardRef, useRef, useContext } from 'react'
import type { WithScopeOptions, RenderEvent, Plugin } from '../../types'
import type { WastedRenderDetectorAPI } from '../../plugins/wasted-render-detector'
import { useScopeContextSafe } from '../context'
import { uid } from '../../utils/uid'
import { ParentScopeContext, useIsomorphicLayoutEffect, useMountTracking, now } from '../internal'
import { diffProps } from '../props'
import { callReported } from '../../utils/report'

/**
 * Higher-order component that adds profiling to a component.
 *
 * Each committed render is reported once. A re-render whose props are all
 * identical (`Object.is`) to the previous render's props is reported to the
 * `wasted-render-detector` plugin: wrapping the component in `React.memo` would
 * have skipped it.
 */
export function withScope<P extends object>(
  WrappedComponent: React.ComponentType<P>,
  options: WithScopeOptions = {}
): React.ComponentType<P> {
  const displayName =
    options.name || WrappedComponent.displayName || WrappedComponent.name || 'Component'

  const WithScopeComponent = forwardRef<unknown, P>((props, ref) => {
    const kernel = useScopeContextSafe()
    const parentId = useContext(ParentScopeContext)
    const componentIdRef = useRef<string | null>(null)
    const committedRenderRef = useRef<object | null>(null)
    const prevPropsRef = useRef<Record<string, unknown> | null>(null)

    if (componentIdRef.current === null) {
      componentIdRef.current = uid()
    }
    const componentId = componentIdRef.current

    const renderToken = {}
    const renderStart = now()

    useMountTracking(kernel, componentId, displayName, parentId)

    useIsomorphicLayoutEffect(() => {
      if (!kernel || !kernel.isEnabled() || committedRenderRef.current === renderToken) return
      committedRenderRef.current = renderToken

      const currentProps = props as Record<string, unknown>
      const prevProps = prevPropsRef.current
      prevPropsRef.current = { ...currentProps }

      const renderEvent: RenderEvent = {
        type: 'render',
        timestamp: Date.now(),
        componentId,
        componentName: displayName,
        duration: now() - renderStart,
        phase: prevProps === null ? 'mount' : 'update',
      }
      kernel.emit(renderEvent)

      if (prevProps !== null) {
        const changes = diffProps(prevProps, currentProps)

        if (changes.length === 0) {
          const detector = kernel.getPlugin<Plugin & { api: WastedRenderDetectorAPI }>(
            'wasted-render-detector'
          )
          detector?.api.markAsWasted(
            componentId,
            'props-unchanged',
            'Re-rendered with identical props; React.memo would have skipped this render'
          )
        } else if (options.trackProps) {
          kernel.emit({
            type: 'props-change',
            timestamp: Date.now(),
            componentId,
            componentName: displayName,
            changes,
          })
        }
      }

      const onRender = options.onRender
      if (onRender) {
        const metrics = kernel.getMetrics().get(componentId)
        if (metrics) {
          // Runs in an effect: report an error instead of unmounting the app
          callReported('[ReactScope] Error in onRender:', () => onRender(metrics))
        }
      }
    })

    return React.createElement(
      ParentScopeContext.Provider,
      { value: componentId },
      React.createElement(WrappedComponent as React.ComponentType<P & { ref?: unknown }>, {
        ...(props as P),
        ref,
      })
    )
  })

  WithScopeComponent.displayName = `withScope(${displayName})`

  return WithScopeComponent as unknown as React.ComponentType<P>
}
