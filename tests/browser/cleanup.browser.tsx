/**
 * Unmounting the provider releases everything ReactScope scheduled or
 * subscribed to in the browser: timers and intervals, animation frames,
 * listeners and performance observers, even when it is unmounted in the middle
 * of a dashboard drag, with throttled updates pending, memory monitoring running
 * and the network correlator observing. Calls are attributed to the library by
 * their stack (its sources are served from /src/). Run with `npm run test:browser`.
 */
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import {
  ReactScopeProvider,
  Scope,
  createDashboardUIPlugin,
  createMemoryTrackerPlugin,
  createNetworkCorrelatorPlugin,
  createTimelineRecorderPlugin,
  useAllScopeMetrics,
  useScope,
  useScopeMetrics,
  withScope,
  type Kernel,
} from '../../src/index'
import { cleanup, commands, dashboardShadow, frames, mount, sleep } from './harness'

const LIBRARY = /\/src\/(kernel|plugins|react|utils)\//
const fromLibrary = (): boolean => LIBRARY.test(new Error().stack ?? '')

interface Tracker {
  timers: Set<number>
  intervals: Set<number>
  frames: Set<number>
  listeners: Set<{ target: EventTarget; type: string; listener: unknown; capture: boolean }>
  observers: Set<PerformanceObserver>
  ranAfterUnmount: string[]
  unmounted: boolean
  restore(): void
}

function capture(options?: boolean | EventListenerOptions): boolean {
  return typeof options === 'boolean' ? options : Boolean(options?.capture)
}

// (typed by hand: the Node types the test project also loads make setTimeout return a Timeout)
type SetTimer = (handler: unknown, timeout?: number, ...rest: unknown[]) => number

function track(): Tracker {
  const native = {
    setTimeout: window.setTimeout as unknown as SetTimer,
    clearTimeout: window.clearTimeout,
    setInterval: window.setInterval as unknown as SetTimer,
    clearInterval: window.clearInterval,
    requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame: window.cancelAnimationFrame,
    addEventListener: EventTarget.prototype.addEventListener,
    removeEventListener: EventTarget.prototype.removeEventListener,
    PerformanceObserver: window.PerformanceObserver,
  }
  const tracker: Tracker = {
    timers: new Set(),
    intervals: new Set(),
    frames: new Set(),
    listeners: new Set(),
    observers: new Set(),
    ranAfterUnmount: [],
    unmounted: false,
    restore() {
      Object.assign(window, {
        setTimeout: native.setTimeout,
        clearTimeout: native.clearTimeout,
        setInterval: native.setInterval,
        clearInterval: native.clearInterval,
        requestAnimationFrame: native.requestAnimationFrame,
        cancelAnimationFrame: native.cancelAnimationFrame,
        PerformanceObserver: native.PerformanceObserver,
      })
      EventTarget.prototype.addEventListener = native.addEventListener
      EventTarget.prototype.removeEventListener = native.removeEventListener
    },
  }

  const setTimeoutTracked: SetTimer = (handler, timeout, ...rest) => {
    if (!fromLibrary() || typeof handler !== 'function')
      return native.setTimeout.call(window, handler, timeout, ...rest)
    const run = handler as (...args: unknown[]) => void
    const id = native.setTimeout.call(
      window,
      () => {
        tracker.timers.delete(id)
        if (tracker.unmounted) tracker.ranAfterUnmount.push(`timer ${run.name}`)
        run(...rest)
      },
      timeout
    )
    tracker.timers.add(id)
    return id
  }
  window.setTimeout = setTimeoutTracked as unknown as typeof window.setTimeout
  window.clearTimeout = ((id?: number) => {
    if (id !== undefined) tracker.timers.delete(id)
    native.clearTimeout.call(window, id)
  }) as typeof window.clearTimeout

  const setIntervalTracked: SetTimer = (handler, timeout, ...rest) => {
    if (!fromLibrary() || typeof handler !== 'function')
      return native.setInterval.call(window, handler, timeout, ...rest)
    const run = handler as (...args: unknown[]) => void
    const id = native.setInterval.call(
      window,
      () => {
        if (tracker.unmounted) tracker.ranAfterUnmount.push(`interval ${run.name}`)
        run(...rest)
      },
      timeout
    )
    tracker.intervals.add(id)
    return id
  }
  window.setInterval = setIntervalTracked as unknown as typeof window.setInterval
  window.clearInterval = ((id?: number) => {
    if (id !== undefined) tracker.intervals.delete(id)
    native.clearInterval.call(window, id)
  }) as typeof window.clearInterval

  window.requestAnimationFrame = (callback) => {
    if (!fromLibrary()) return native.requestAnimationFrame.call(window, callback)
    const id = native.requestAnimationFrame.call(window, (time) => {
      tracker.frames.delete(id)
      if (tracker.unmounted) tracker.ranAfterUnmount.push(`frame ${callback.name}`)
      callback(time)
    })
    tracker.frames.add(id)
    return id
  }
  window.cancelAnimationFrame = (id) => {
    tracker.frames.delete(id)
    native.cancelAnimationFrame.call(window, id)
  }

  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (fromLibrary())
      tracker.listeners.add({ target: this, type, listener, capture: capture(options) })
    native.addEventListener.call(this, type, listener, options)
  }
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    for (const entry of tracker.listeners) {
      if (
        entry.target === this &&
        entry.type === type &&
        entry.listener === listener &&
        entry.capture === capture(options)
      )
        tracker.listeners.delete(entry)
    }
    native.removeEventListener.call(this, type, listener, options)
  }

  window.PerformanceObserver = class extends native.PerformanceObserver {
    private readonly library = fromLibrary()
    override observe(options?: PerformanceObserverInit): void {
      if (this.library) tracker.observers.add(this)
      super.observe(options)
    }
    override disconnect(): void {
      tracker.observers.delete(this)
      super.disconnect()
    }
  }
  return tracker
}

let tracker: Tracker
beforeEach(() => {
  tracker = track()
})
afterEach(() => {
  tracker.restore()
  cleanup()
})

let bump: () => void = () => {}

function Row({ index }: { index: number }) {
  useScope(`Row ${index}`)
  return <li>{index}</li>
}
const Wrapped = withScope(({ label }: { label: string }) => <p>{label}</p>, { name: 'Wrapped' })

function Watcher({ id }: { id: string }) {
  const metrics = useScopeMetrics(id)
  const all = useAllScopeMetrics()
  return (
    <output>
      {metrics?.renderCount ?? 0}/{all.size}
    </output>
  )
}

function App() {
  const [count, setCount] = useState(0)
  bump = () => setCount((n) => n + 1)
  const scope = useScope('App')
  return (
    <Scope name="List">
      <ul data-count={count}>
        {Array.from({ length: 5 }, (_, index) => (
          <Row key={index} index={index} />
        ))}
      </ul>
      <Wrapped label="same" />
      <Watcher id={scope.componentId} />
    </Scope>
  )
}

async function expectReleasedAfterUnmount(unmount: () => void): Promise<void> {
  // The scenario left work behind (otherwise the test would prove nothing)
  expect(tracker.timers.size, 'pending timers before unmount').toBeGreaterThan(0)
  expect(tracker.intervals.size, 'intervals before unmount').toBeGreaterThan(0)
  expect(tracker.listeners.size, 'listeners before unmount').toBeGreaterThan(0)
  expect(tracker.observers.size, 'performance observers before unmount').toBeGreaterThan(0)

  unmount()
  // Plugins are uninstalled at the end of the commit (a microtask).
  await Promise.resolve()
  await Promise.resolve()
  tracker.unmounted = true

  expect([...tracker.timers], 'timers still pending').toEqual([])
  expect([...tracker.intervals], 'intervals still running').toEqual([])
  expect([...tracker.frames], 'animation frames still requested').toEqual([])
  expect(
    [...tracker.listeners].map((entry) => entry.type),
    'listeners still attached'
  ).toEqual([])
  expect(tracker.observers.size, 'performance observers still observing').toBe(0)
  expect(document.getElementById('reactscope-dashboard-host')).toBeNull()

  // Nothing comes back either
  await frames(3)
  await sleep(350)
  expect(tracker.ranAfterUnmount).toEqual([])
  expect(tracker.timers.size + tracker.intervals.size + tracker.frames.size).toBe(0)
}

describe('unmount releases everything (real browser)', () => {
  test('in StrictMode, mid-drag, with throttled updates and monitors running', async () => {
    const dashboard = createDashboardUIPlugin({ position: 'top-left' })
    const memory = createMemoryTrackerPlugin()
    const network = createNetworkCorrelatorPlugin()
    const timeline = createTimelineRecorderPlugin()
    let kernel: Kernel | null = null
    const { unmount } = mount(
      <ReactScopeProvider
        plugins={[dashboard, memory, network, timeline]}
        onReady={(k) => (kernel = k)}
      >
        <App />
      </ReactScopeProvider>
    )
    expect(kernel).not.toBeNull()
    dashboard.api.show()
    // Chrome has performance.memory: monitoring really starts an interval.
    memory.api.startMonitoring(200)
    expect(memory.api.isMonitoring()).toBe(true)
    network.api.startCapturing()
    timeline.api.startRecording()

    // A drag in progress (mouse still down) ...
    const title = dashboardShadow()!.querySelector('.dashboard-title')!.getBoundingClientRect()
    await commands.mouse([
      { type: 'down', x: title.left + 30, y: title.top + 5 },
      { type: 'move', x: title.left + 60, y: title.top + 25 },
    ])
    // ... and metrics updates whose throttled re-renders are still pending.
    flushSync(bump)
    await sleep(0)
    flushSync(bump)

    await expectReleasedAfterUnmount(unmount)
    expect(memory.api.isMonitoring()).toBe(false)
    await commands.mouse([{ type: 'up', x: title.left + 90, y: title.top + 40 }])
  })

  test('a StrictMode remount keeps the plugins installed and the overlay shown', async () => {
    const dashboard = createDashboardUIPlugin()
    let kernel: Kernel | null = null
    mount(
      <ReactScopeProvider
        plugins={[dashboard]}
        onReady={(k) => {
          kernel = k
          dashboard.api.show()
        }}
      >
        <App />
      </ReactScopeProvider>
    )
    // StrictMode unmounted and re-mounted the provider's effects during mount.
    await sleep(0)
    expect(kernel!.getPlugin('dashboard-ui')).toBe(dashboard)
    expect(dashboard.api.isVisible()).toBe(true)
    expect(document.querySelectorAll('#reactscope-dashboard-host')).toHaveLength(1)
    expect(
      [...tracker.listeners].filter((entry) => entry.type === 'keydown'),
      'one shortcut listener'
    ).toHaveLength(1)
  })
})
