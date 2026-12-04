import React, { Profiler, useRef, useCallback, useContext } from 'react'
import type { ScopeProps, RenderEvent } from '../../types'
import { useScopeContextSafe } from '../context'
import { uid } from '../../utils/uid'
import { ParentScopeContext, useMountTracking } from '../internal'
import { callReported } from '../../utils/report'

/**
 * Scope component.
 * Wraps children in a React `<Profiler>` and reports their render timings.
 *
 * Note: React only calls `<Profiler>` callbacks in development and profiling
 * builds, so in a production build `<Scope>` reports mounts/unmounts but no renders.
 */
export function Scope({ children, name, onRender }: ScopeProps): React.ReactElement {
  const kernel = useScopeContextSafe()
  const parentId = useContext(ParentScopeContext)
  const componentIdRef = useRef<string | null>(null)
  const onRenderRef = useRef(onRender)
  onRenderRef.current = onRender

  if (componentIdRef.current === null) {
    componentIdRef.current = uid()
  }

  const componentId = componentIdRef.current
  const componentName = name ?? 'Scope'

  useMountTracking(kernel, componentId, componentName, parentId)

  const handleRender = useCallback(
    (_id: string, phase: string, actualDuration: number) => {
      if (!kernel || !kernel.isEnabled()) return

      const renderEvent: RenderEvent = {
        type: 'render',
        timestamp: Date.now(),
        componentId,
        componentName,
        duration: actualDuration,
        phase: phase === 'mount' ? 'mount' : 'update',
      }
      kernel.emit(renderEvent)

      const callback = onRenderRef.current
      if (callback) {
        const metrics = kernel.getMetrics().get(componentId)
        if (metrics) {
          // Runs in React's Profiler callback: report an error instead of
          // unmounting the app
          callReported('[ReactScope] Error in onRender:', () => callback(metrics))
        }
      }
    },
    [kernel, componentId, componentName]
  )

  return React.createElement(
    ParentScopeContext.Provider,
    { value: componentId },
    React.createElement(Profiler, { id: componentId, onRender: handleRender }, children)
  )
}

Scope.displayName = 'Scope'
