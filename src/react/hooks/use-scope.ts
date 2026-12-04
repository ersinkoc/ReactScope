import { useRef, useCallback, useContext } from 'react'
import type {
  UseScopeOptions,
  ScopeHandle,
  PropsDiff,
  RenderEvent,
  ComponentMetrics,
} from '../../types'
import { useScopeContextSafe } from '../context'
import { uid } from '../../utils/uid'
import { ParentScopeContext, useIsomorphicLayoutEffect, useMountTracking, now } from '../internal'
import { diffProps } from '../props'
import { callReported } from '../../utils/report'

/**
 * Hook for profiling a component.
 *
 * Every committed render is reported once (StrictMode double rendering and
 * discarded concurrent renders are not counted). The duration is the time from
 * the hook call to the commit of the component's subtree.
 *
 * The returned handle reads metrics live from the kernel and never re-renders the
 * component by itself: values read during render include all previously
 * committed renders.
 */
export function useScope(name: string, options: UseScopeOptions = {}): ScopeHandle {
  const kernel = useScopeContextSafe()
  const parentId = useContext(ParentScopeContext)
  const componentIdRef = useRef<string | null>(null)
  const renderCountRef = useRef(0)
  const committedRenderRef = useRef<object | null>(null)
  const prevPropsRef = useRef<Record<string, unknown> | null>(null)
  const optionsRef = useRef(options)

  if (componentIdRef.current === null) {
    componentIdRef.current = uid()
  }
  const componentId = componentIdRef.current

  // Identifies this render; a commit re-running effects for the same render
  // (StrictMode) is ignored.
  const renderToken = {}
  const renderStart = now()

  useMountTracking(kernel, componentId, name, parentId)

  const readMetrics = (): ComponentMetrics | undefined => kernel?.getMetrics().get(componentId)

  useIsomorphicLayoutEffect(() => {
    optionsRef.current = options
    if (!kernel || committedRenderRef.current === renderToken) return
    committedRenderRef.current = renderToken

    const phase = renderCountRef.current === 0 ? 'mount' : 'update'
    renderCountRef.current++

    const renderEvent: RenderEvent = {
      type: 'render',
      timestamp: Date.now(),
      componentId,
      componentName: name,
      duration: now() - renderStart,
      phase,
    }
    kernel.emit(renderEvent)

    if (options.trackProps && options.props) {
      const prevProps = prevPropsRef.current
      prevPropsRef.current = { ...options.props }
      if (prevProps) {
        const changes = diffProps(prevProps, options.props)
        if (changes.length > 0) {
          kernel.emit({
            type: 'props-change',
            timestamp: Date.now(),
            componentId,
            componentName: name,
            changes,
          })
        }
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

  // Manual tracking (e.g. for work measured outside of React's render).
  const trackRender = useCallback(
    (duration: number, phase: 'mount' | 'update') => {
      if (!kernel) return

      kernel.emit({
        type: 'render',
        timestamp: Date.now(),
        componentId,
        componentName: name,
        duration,
        phase,
      })

      const onRender = optionsRef.current.onRender
      if (onRender) {
        const currentMetrics = kernel.getMetrics().get(componentId)
        if (currentMetrics) {
          onRender(currentMetrics)
        }
      }
    },
    [kernel, componentId, name]
  )

  const trackPropsChange = useCallback(
    (changes: PropsDiff[]) => {
      if (!kernel || changes.length === 0) return

      kernel.emit({
        type: 'props-change',
        timestamp: Date.now(),
        componentId,
        componentName: name,
        changes,
      })
    },
    [kernel, componentId, name]
  )

  return {
    get componentId() {
      return componentId
    },
    get renderCount() {
      return readMetrics()?.renderCount ?? 0
    },
    get lastRenderTime() {
      return readMetrics()?.lastRenderTime ?? 0
    },
    get averageRenderTime() {
      return readMetrics()?.averageRenderTime ?? 0
    },
    get wastedRenders() {
      return readMetrics()?.wastedRenderCount ?? 0
    },
    get isTracking() {
      return kernel !== null && kernel.isEnabled()
    },
    trackRender,
    trackPropsChange,
  }
}
