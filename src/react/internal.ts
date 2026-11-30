import { createContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Kernel, MountEvent, UnmountEvent } from '../types'

/**
 * Id of the closest enclosing `<Scope>` / `withScope` component, used to build
 * the component tree.
 */
export const ParentScopeContext = createContext<string | null>(null)
ParentScopeContext.displayName = 'ReactScopeParent'

const canUseDOM = typeof window !== 'undefined' && typeof window.document !== 'undefined'

/**
 * `useLayoutEffect` in the browser, `useEffect` on the server (where neither runs,
 * but React 18 warns about layout effects).
 */
export const useIsomorphicLayoutEffect = canUseDOM ? useLayoutEffect : useEffect

export const now: () => number =
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? () => performance.now()
    : () => Date.now()

export const scheduleMicrotask: (fn: () => void) => void =
  typeof queueMicrotask === 'function' ? queueMicrotask : (fn) => void Promise.resolve().then(fn)

interface PendingUnmount {
  kernel: Kernel
  emit: () => void
}

/**
 * Unmount events waiting for the end of the current commit. StrictMode unmounts and
 * immediately re-mounts every effect in development; the re-mount cancels the
 * pending unmount so the simulated cycle is not reported as a real one.
 */
const pendingUnmounts = new Map<string, PendingUnmount>()

/**
 * Emit `mount` / `unmount` events for a tracked component, once per real mount.
 */
export function useMountTracking(
  kernel: Kernel | null,
  componentId: string,
  componentName: string,
  parentId: string | null
): void {
  useIsomorphicLayoutEffect(() => {
    if (!kernel) return

    const pending = pendingUnmounts.get(componentId)
    if (pending && pending.kernel === kernel) {
      pendingUnmounts.delete(componentId)
    } else {
      const mountEvent: MountEvent = {
        type: 'mount',
        timestamp: Date.now(),
        componentId,
        componentName,
        parentId,
      }
      kernel.emit(mountEvent)
    }

    return () => {
      const entry: PendingUnmount = {
        kernel,
        emit: () => {
          if (pendingUnmounts.get(componentId) !== entry) return
          pendingUnmounts.delete(componentId)
          const unmountEvent: UnmountEvent = {
            type: 'unmount',
            timestamp: Date.now(),
            componentId,
            componentName,
          }
          kernel.emit(unmountEvent)
        },
      }
      // A different kernel's pending unmount must still be delivered.
      pendingUnmounts.get(componentId)?.emit()
      pendingUnmounts.set(componentId, entry)
      scheduleMicrotask(entry.emit)
    }
  }, [kernel, componentId, componentName, parentId])
}

/**
 * Minimum time between two re-renders caused by metrics subscriptions. Metrics
 * change on every tracked render, so a component that displays metrics of a
 * scope it lives in would otherwise re-render itself in a tight loop.
 */
export const SUBSCRIPTION_INTERVAL_MS = 100

function sameSnapshot(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!(a instanceof Map) || !(b instanceof Map) || a.size !== b.size) return false
  for (const [key, value] of a) {
    if (b.get(key) !== value) return false
  }
  return true
}

/**
 * Subscribe to kernel metrics updates and re-render with fresh data at most once
 * per `SUBSCRIPTION_INTERVAL_MS`. Updates are always delivered asynchronously and
 * never after unmount.
 */
export function useThrottledMetrics<T>(
  kernel: Kernel | null,
  read: () => T,
  matches: (componentId: string) => boolean,
  deps: readonly unknown[]
): T {
  const [value, setValue] = useState<T>(read)
  const readRef = useRef(read)
  const matchesRef = useRef(matches)
  readRef.current = read
  matchesRef.current = matches

  useEffect(() => {
    if (!kernel) return

    let timer: ReturnType<typeof setTimeout> | null = null
    let lastFlush = 0
    let active = true

    const flush = () => {
      timer = null
      if (!active) return
      lastFlush = Date.now()
      setValue(readRef.current())
    }

    // Pick up anything that changed between render and subscription.
    const latest = readRef.current()
    setValue((previous) => (sameSnapshot(previous, latest) ? previous : latest))

    const unsubscribe = kernel.on('metrics-update', (event) => {
      if (timer !== null || !matchesRef.current(event.componentId)) return
      const wait = Math.max(0, lastFlush + SUBSCRIPTION_INTERVAL_MS - Date.now())
      timer = setTimeout(flush, wait)
    })

    return () => {
      active = false
      unsubscribe()
      if (timer !== null) clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kernel, ...deps])

  return value
}
