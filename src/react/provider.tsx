import React, { useEffect, useRef, useState } from 'react'
import type { ReactScopeProviderProps, Kernel, Plugin } from '../types'
import { ScopeContext } from './context'
import { scheduleMicrotask } from './internal'
import { createKernel, getGlobalKernelIfSet, setGlobalKernel } from '../kernel'
import {
  createRenderTrackerPlugin,
  createPropsDifferPlugin,
  createWastedRenderDetectorPlugin,
  createLifecycleTrackerPlugin,
} from '../plugins'
import { callReported } from '../utils/report'

interface ProviderState {
  kernel: Kernel
  plugins: Plugin[]
}

/**
 * Kernels of the mounted providers, oldest first. When the provider whose kernel
 * is global unmounts, the newest provider still mounted becomes global again.
 */
const mountedKernels: Kernel[] = []

function removeMounted(kernel: Kernel): void {
  const index = mountedKernels.lastIndexOf(kernel)
  if (index !== -1) mountedKernels.splice(index, 1)
}

/** The newest mounted provider's kernel that was not destroyed (`resetGlobalKernel()`). */
function newestMounted(): Kernel | null {
  for (let i = mountedKernels.length - 1; i >= 0; i--) {
    const kernel = mountedKernels[i]! as Kernel & { isDestroyed?: () => boolean }
    if (!kernel.isDestroyed?.()) return kernel
  }
  return null
}

function registerAll(kernel: Kernel, plugins: Plugin[]): void {
  for (const plugin of plugins) {
    if (kernel.getPlugin(plugin.name) !== plugin) {
      kernel.register(plugin)
    }
  }
}

/**
 * ReactScopeProvider component.
 * Creates a kernel with the core plugins plus `plugins`, provides it to the tree
 * and makes it the global kernel (`getKernel()`) while mounted. When it unmounts,
 * the most recently mounted provider that is still mounted becomes global again.
 *
 * Plugins are installed before the children commit, so no event is missed, and
 * uninstalled when the provider unmounts (removing the dashboard overlay, stopping
 * timers and observers). The `plugins` list is read once, on mount.
 *
 * Rendering on the server has no side effects: the global kernel is only set in
 * the browser, after mount.
 */
export function ReactScopeProvider({
  children,
  enabled = true,
  plugins = [],
  onReady,
  options = {},
}: ReactScopeProviderProps): React.ReactElement {
  // Kernel and core plugins: fresh objects, safe to create in a discarded render.
  const [state] = useState<ProviderState>(() => {
    const kernel = createKernel({ enabled, ...options })
    const core: Plugin[] = [
      createRenderTrackerPlugin(),
      createPropsDifferPlugin(),
      createWastedRenderDetectorPlugin(),
      createLifecycleTrackerPlugin(),
    ]
    registerAll(kernel, core)
    return { kernel, plugins: core }
  })
  const { kernel } = state

  // User plugins are installed during the first render (so they see the children's
  // first commit) and only once per kernel, even when StrictMode renders twice.
  const userPluginsRef = useRef<Plugin[] | null>(null)
  if (userPluginsRef.current === null) {
    userPluginsRef.current = [...plugins]
    registerAll(kernel, userPluginsRef.current)
  }

  const readyRef = useRef(false)
  const teardownRef = useRef<(() => void) | null>(null)

  // Uninstall plugins (dashboard overlay, timers, observers) when the provider
  // unmounts. The teardown waits for the end of the commit: StrictMode's simulated
  // unmount is followed by an immediate re-mount, which cancels it.
  useEffect(() => {
    teardownRef.current = null
    const all = [...state.plugins, ...(userPluginsRef.current ?? [])]
    registerAll(kernel, all)
    removeMounted(kernel)
    mountedKernels.push(kernel)
    setGlobalKernel(kernel)

    return () => {
      const teardown = () => {
        if (teardownRef.current !== teardown) return
        teardownRef.current = null
        for (const plugin of [...all].reverse()) {
          if (kernel.getPlugin(plugin.name) === plugin) {
            kernel.unregister(plugin.name)
          }
        }
        removeMounted(kernel)
        if (getGlobalKernelIfSet() === kernel) {
          setGlobalKernel(newestMounted())
        }
      }
      teardownRef.current = teardown
      scheduleMicrotask(teardown)
    }
  }, [kernel, state])

  // Handle enabled changes
  useEffect(() => {
    if (enabled) {
      kernel.enable()
    } else {
      kernel.disable()
    }
  }, [enabled, kernel])

  // Handle options changes
  const { sampleRate, maxHistorySize, trackAllComponents } = options
  useEffect(() => {
    const next: Parameters<Kernel['configure']>[0] = {}
    if (sampleRate !== undefined) next.sampleRate = sampleRate
    if (maxHistorySize !== undefined) next.maxHistorySize = maxHistorySize
    if (trackAllComponents !== undefined) next.trackAllComponents = trackAllComponents
    kernel.configure(next)
  }, [kernel, sampleRate, maxHistorySize, trackAllComponents])

  // Call onReady callback (only once)
  useEffect(() => {
    if (!readyRef.current && onReady) {
      readyRef.current = true
      // Nobody can catch an error thrown from this effect: report it instead
      // of unmounting the app
      callReported('[ReactScope] Error in onReady:', () => onReady(kernel))
    }
  }, [kernel, onReady])

  return React.createElement(ScopeContext.Provider, { value: kernel }, children)
}

ReactScopeProvider.displayName = 'ReactScopeProvider'
