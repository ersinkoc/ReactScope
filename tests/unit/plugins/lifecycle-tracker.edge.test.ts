import { describe, it, expect, vi, afterEach } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel'
import { createLifecycleTrackerPlugin } from '../../../src/plugins/lifecycle-tracker/lifecycle-tracker'
import type { MountEvent, UnmountEvent } from '../../../src/types'

const mount = (id: string, timestamp: number, parentId: string | null = null): MountEvent => ({
  type: 'mount',
  timestamp,
  componentId: id,
  componentName: id.toUpperCase(),
  parentId,
})
const unmount = (id: string, timestamp: number): UnmountEvent => ({
  type: 'unmount',
  timestamp,
  componentId: id,
  componentName: id.toUpperCase(),
})

function setup(options: Parameters<typeof createKernel>[0] = {}) {
  const kernel = createKernel(options)
  const plugin = createLifecycleTrackerPlugin()
  plugin.install(kernel)
  return { kernel, plugin, api: plugin.api }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('LifecycleTrackerPlugin (real kernel)', () => {
  it('returns defaults for unknown components and without a kernel', () => {
    const { api, plugin } = setup()
    expect(api.getMountTime('x')).toBeNull()
    expect(api.getUnmountTime('x')).toBeNull()
    expect(api.getLifetime('x')).toBeNull()
    expect(api.getMountCount('x')).toBe(0)
    expect(api.isCurrentlyMounted('x')).toBe(false)
    expect(api.getLifecycleHistory('x')).toEqual([])
    expect(api.getAverageLifetime('x')).toBe(0)

    plugin.uninstall()
    expect(api.getMountedComponents()).toEqual([])
    expect(api.getAllMountCounts().size).toBe(0)
    plugin.hooks.onMount(mount('a', 1))
    plugin.hooks.onUnmount(unmount('a', 2))
    expect(api.getLifecycleHistory('a')).toEqual([])
    ;(plugin as unknown as { evictUnmounted(id: string): void }).evictUnmounted('a')
  })

  it('tracks mounts, unmounts, lifetimes and counts', () => {
    vi.useFakeTimers({ now: 10_000 })
    const { api, plugin } = setup()
    plugin.hooks.onMount(mount('a', 1000))
    plugin.hooks.onMount(mount('b', 2000, 'a'))
    expect(api.getMountTime('a')).toBe(1000)
    expect(api.getLifetime('a')).toBe(9000)
    expect(api.isCurrentlyMounted('a')).toBe(true)
    expect(api.getMountedComponents().sort()).toEqual(['a', 'b'])

    plugin.hooks.onUnmount(unmount('b', 2500))
    expect(api.getUnmountTime('b')).toBe(2500)
    expect(api.getLifetime('b')).toBe(500)
    expect(api.getAverageLifetime('b')).toBe(500)
    expect(api.getMountedComponents()).toEqual(['a'])

    plugin.hooks.onMount(mount('b', 3000, 'a'))
    plugin.hooks.onUnmount(unmount('b', 4500))
    expect(api.getAverageLifetime('b')).toBe(1000)
    expect(api.getMountCount('b')).toBe(2)
    expect(api.getAllMountCounts().get('b')).toBe(2)
    expect(api.getLifecycleHistory('b').map((e) => e.type)).toEqual([
      'mount',
      'unmount',
      'mount',
      'unmount',
    ])
  })

  it('returns a null lifetime for components that are neither mounted nor unmounted', () => {
    const { kernel, api } = setup()
    kernel.updateMetrics('z', {
      componentName: 'Z',
      mountTime: 5,
      isCurrentlyMounted: false,
      unmountTime: null,
    })
    expect(api.getLifetime('z')).toBeNull()
  })

  it('records unmount lifetimes without an earlier lifecycle entry', () => {
    const { kernel, plugin, api } = setup()
    kernel.updateMetrics('q', { componentName: 'Q', mountTime: 100, isCurrentlyMounted: true })
    plugin.hooks.onUnmount(unmount('q', 400))
    expect(api.getAverageLifetime('q')).toBe(300)
  })

  it('unmounting a component that was never mounted records no lifetime', () => {
    const { plugin, api } = setup()
    plugin.hooks.onUnmount(unmount('n', 400))
    expect(api.getAverageLifetime('n')).toBe(0)
    expect(api.getLifecycleHistory('n')).toHaveLength(1)
  })

  it('caps lifecycle events and lifetimes at maxHistorySize', () => {
    const { plugin, api } = setup({ maxHistorySize: 2 })
    for (let i = 0; i < 3; i++) {
      plugin.hooks.onMount(mount('a', 1000 * (i + 1)))
      plugin.hooks.onUnmount(unmount('a', 1000 * (i + 1) + 10 * (i + 1)))
    }
    expect(api.getLifecycleHistory('a')).toHaveLength(2)
    expect(api.getAverageLifetime('a')).toBe(25)
  })

  it('falls back to a history size of 100 when the kernel has none', () => {
    const plugin = createLifecycleTrackerPlugin()
    const kernel = createKernel()
    plugin.install({ ...kernel, getOptions: () => ({}) })
    expect((plugin as unknown as { maxHistorySize: number }).maxHistorySize).toBe(100)
  })
})
