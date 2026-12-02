import { describe, it, expect, vi, beforeEach, type MockInstance } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel'
import { createConsoleReporterPlugin } from '../../../src/plugins/console-reporter/console-reporter'
import type { MountEvent, PropsChangeEvent, RenderEvent, UnmountEvent } from '../../../src/types'

const render = (duration: number, id = 'c', name = 'C'): RenderEvent => ({
  type: 'render',
  timestamp: Date.now(),
  componentId: id,
  componentName: name,
  duration,
  phase: 'update',
})
const mount = (id = 'c', name = 'C'): MountEvent => ({
  type: 'mount',
  timestamp: Date.now(),
  componentId: id,
  componentName: name,
  parentId: null,
})
const unmount = (id = 'c', name = 'C'): UnmountEvent => ({
  type: 'unmount',
  timestamp: Date.now(),
  componentId: id,
  componentName: name,
})
const propsChange = (id = 'c', name = 'C'): PropsChangeEvent => ({
  type: 'props-change',
  timestamp: Date.now(),
  componentId: id,
  componentName: name,
  changes: [
    { key: 'a', prev: 1, next: 2, isDeepEqual: false },
    { key: 'b', prev: 1, next: 3, isDeepEqual: false },
  ],
})

describe('ConsoleReporterPlugin (edge cases)', () => {
  let spies: Record<
    'debug' | 'info' | 'warn' | 'error' | 'groupCollapsed' | 'groupEnd',
    MockInstance<(...args: any[]) => void>
  >

  beforeEach(() => {
    spies = {
      debug: vi.spyOn(console, 'debug').mockImplementation(() => {}),
      info: vi.spyOn(console, 'info').mockImplementation(() => {}),
      warn: vi.spyOn(console, 'warn').mockImplementation(() => {}),
      error: vi.spyOn(console, 'error').mockImplementation(() => {}),
      groupCollapsed: vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {}),
      groupEnd: vi.spyOn(console, 'groupEnd').mockImplementation(() => {}),
    }
  })

  it('uses defaults and exposes setters', () => {
    const plugin = createConsoleReporterPlugin()
    expect(plugin.api.getLogLevel()).toBe('info')
    plugin.api.setLogLevel('debug')
    expect(plugin.api.getLogLevel()).toBe('debug')
    plugin.api.pause()
    expect(plugin.api.isPaused()).toBe(true)
    plugin.api.resume()
    expect(plugin.api.isPaused()).toBe(false)
  })

  it('logs messages at every level and honours the minimum level', () => {
    const plugin = createConsoleReporterPlugin({ logLevel: 'debug', includeTimestamp: false })
    plugin.api.log('d', 'debug')
    plugin.api.log('i')
    plugin.api.log('w', 'warn')
    plugin.api.log('e', 'error')
    expect(spies.debug).toHaveBeenCalledWith('[ReactScope] d')
    expect(spies.info).toHaveBeenCalledWith('[ReactScope] i')
    expect(spies.warn).toHaveBeenCalledWith('[ReactScope] w')
    expect(spies.error).toHaveBeenCalledWith('[ReactScope] e')

    plugin.api.setLogLevel('error')
    plugin.api.log('ignored', 'warn')
    expect(spies.warn).toHaveBeenCalledTimes(1)
  })

  it('includes a timestamp prefix by default', () => {
    const plugin = createConsoleReporterPlugin({ logLevel: 'debug' })
    plugin.api.log('hello', 'info')
    const message = spies.info.mock.calls[0]![0] as string
    expect(message.startsWith('[ReactScope] ')).toBe(true)
    expect(message.endsWith(' hello')).toBe(true)
    expect(message).not.toBe('[ReactScope] hello')
  })

  it('reports render, mount, unmount and props events directly', () => {
    const plugin = createConsoleReporterPlugin({ logLevel: 'debug', includeTimestamp: false })
    plugin.install(createKernel())
    plugin.hooks.onRender(render(2))
    plugin.hooks.onRender(render(40))
    plugin.hooks.onMount(mount())
    plugin.hooks.onUnmount(unmount())
    plugin.hooks.onPropsChange(propsChange())
    const debugMessages = spies.debug.mock.calls.map((c) => c[0])
    expect(debugMessages).toContain('[ReactScope] C mounted')
    expect(debugMessages).toContain('[ReactScope] C unmounted')
    expect(debugMessages).toContain('[ReactScope] C props changed: a, b')
    expect(
      debugMessages.some((m) => String(m).startsWith('[ReactScope] C rendered (update) in'))
    ).toBe(true)
    expect(spies.warn).toHaveBeenCalledTimes(1)
  })

  it('uses raw millisecond output when formatOutput is disabled', () => {
    const plugin = createConsoleReporterPlugin({
      logLevel: 'debug',
      includeTimestamp: false,
      formatOutput: false,
    })
    plugin.hooks.onRender(render(3))
    expect(spies.debug).toHaveBeenCalledWith('[ReactScope] C rendered (update) in 3ms')
    plugin.api.setFormatOutput(true)
    plugin.api.setIncludeTimestamp(true)
    plugin.hooks.onRender(render(3))
    expect(spies.debug).toHaveBeenCalledTimes(2)
  })

  it('skips events when paused, filtered out or below the log level', () => {
    const plugin = createConsoleReporterPlugin({ logLevel: 'debug', includeTimestamp: false })
    plugin.api.pause()
    plugin.hooks.onRender(render(1))
    plugin.hooks.onMount(mount())
    plugin.hooks.onUnmount(unmount())
    plugin.hooks.onPropsChange(propsChange())
    plugin.api.resume()

    plugin.api.setFilter((e) => e.type === 'render')
    plugin.hooks.onMount(mount())
    plugin.hooks.onRender(render(1))
    expect(spies.debug).toHaveBeenCalledTimes(1)
    plugin.api.setFilter(null)

    plugin.api.setLogLevel('info')
    plugin.hooks.onRender(render(1))
    plugin.hooks.onMount(mount())
    plugin.hooks.onUnmount(unmount())
    plugin.hooks.onPropsChange(propsChange())
    expect(spies.debug).toHaveBeenCalledTimes(1)
  })

  it('groups events per component and flushes on unmount and uninstall', () => {
    const kernel = createKernel()
    kernel.updateMetrics('c', { componentName: 'Named' })
    const plugin = createConsoleReporterPlugin({
      logLevel: 'debug',
      includeTimestamp: false,
      groupByComponent: true,
    })
    plugin.install(kernel)
    plugin.hooks.onMount(mount())
    plugin.hooks.onRender(render(1))
    plugin.hooks.onPropsChange(propsChange())
    expect(spies.debug).not.toHaveBeenCalled()
    plugin.hooks.onUnmount(unmount())
    expect(spies.groupCollapsed).toHaveBeenCalledWith('[ReactScope] Named')
    expect(spies.debug).toHaveBeenCalledTimes(4)
    expect(spies.groupEnd).toHaveBeenCalledTimes(1)

    // a component without metrics is labelled by its id
    plugin.hooks.onMount(mount('other', 'Other'))
    plugin.uninstall()
    expect(spies.groupCollapsed).toHaveBeenLastCalledWith('[ReactScope] other')
    expect(spies.groupEnd).toHaveBeenCalledTimes(2)
  })

  it('does not print an empty group', () => {
    const plugin = createConsoleReporterPlugin({ logLevel: 'debug', groupByComponent: false })
    plugin.api.setGroupByComponent(true)
    ;(plugin as unknown as { componentGroups: Map<string, unknown[]> }).componentGroups.set(
      'empty',
      []
    )
    plugin.uninstall()
    expect(spies.groupCollapsed).not.toHaveBeenCalled()
  })

  it('reports slow renders at logLevel warn, also when grouped', () => {
    const kernel = createKernel()
    kernel.register(createConsoleReporterPlugin({ logLevel: 'warn', includeTimestamp: false }))
    kernel.emit(render(5))
    kernel.emit(render(16))
    expect(spies.warn).not.toHaveBeenCalled()
    kernel.emit(render(30, 'c', 'Slow'))
    expect(spies.warn).toHaveBeenCalledTimes(1)
    expect(spies.warn.mock.calls[0]![0]).toContain('Slow rendered (update)')

    const grouped = createKernel()
    grouped.register(
      createConsoleReporterPlugin({
        logLevel: 'warn',
        includeTimestamp: false,
        groupByComponent: true,
      })
    )
    grouped.emit(render(5))
    grouped.emit(render(40))
    grouped.emit(unmount())
    expect(spies.groupCollapsed).toHaveBeenCalledTimes(1)
    expect(spies.warn).toHaveBeenCalledTimes(2)
    expect(spies.debug).not.toHaveBeenCalled()
  })

  it('bounds the group buffer of a mounted component by maxHistorySize', () => {
    const kernel = createKernel({ maxHistorySize: 10 })
    const plugin = createConsoleReporterPlugin({
      logLevel: 'debug',
      includeTimestamp: false,
      groupByComponent: true,
    })
    kernel.register(plugin)
    for (let i = 0; i < 500; i++) kernel.emit(render(1))
    const groups = (plugin as unknown as { componentGroups: Map<string, unknown[]> })
      .componentGroups
    expect(groups.get('c')).toHaveLength(10)
    kernel.emit(unmount())
    expect(spies.debug).toHaveBeenCalledTimes(10)
    expect(spies.debug).toHaveBeenLastCalledWith('[ReactScope] C unmounted')
    expect(groups.size).toBe(0)
  })

  it('drops the group of a component that unmounts while paused', () => {
    const kernel = createKernel()
    const plugin = createConsoleReporterPlugin({ logLevel: 'debug', groupByComponent: true })
    kernel.register(plugin)
    kernel.emit(render(1))
    plugin.api.pause()
    kernel.emit(unmount())
    expect(spies.groupCollapsed).not.toHaveBeenCalled()
    expect(
      (plugin as unknown as { componentGroups: Map<string, unknown[]> }).componentGroups.size
    ).toBe(0)
  })
})
