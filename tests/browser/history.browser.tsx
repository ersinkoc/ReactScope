/**
 * `maxHistorySize` under a real render storm in Chromium: thousands of commits
 * and hundreds of mounted/unmounted instances keep every buffer bounded, and
 * metrics subscribers keep re-rendering at most every 100 ms.
 * Run with `npm run test:browser`.
 */
import { useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, test } from 'vitest'
import {
  ReactScopeProvider,
  createNetworkCorrelatorPlugin,
  createTimelineRecorderPlugin,
  useAllScopeMetrics,
  useScope,
  type Kernel,
  type LifecycleTrackerAPI,
  type Plugin,
} from '../../src/index'
import { cleanup, mount, sleep } from './harness'

afterEach(cleanup)

let setTick: (n: number) => void = () => {}

function Hot() {
  useScope('Hot')
  return null
}

function Item({ id }: { id: number }) {
  useScope(`Item ${id}`)
  return <li>{id}</li>
}

function Storm() {
  const [tick, set] = useState(0)
  setTick = set
  // A window of 10 keyed items that slides by one each tick: one mount and one
  // unmount per commit.
  const items = Array.from({ length: 10 }, (_, i) => tick + i)
  return (
    <ul>
      <Hot />
      {items.map((id) => (
        <Item key={id} id={id} />
      ))}
    </ul>
  )
}

let monitorCommits = 0
function Monitor() {
  const all = useAllScopeMetrics()
  useLayoutEffect(() => {
    monitorCommits++
  })
  return <output>{all.size}</output>
}

describe('maxHistorySize under a render storm', () => {
  test('buffers and retained components stay within the limit', async () => {
    const limit = 50
    const timeline = createTimelineRecorderPlugin()
    const network = createNetworkCorrelatorPlugin()
    let kernel: Kernel | null = null
    mount(
      <ReactScopeProvider
        options={{ maxHistorySize: limit }}
        plugins={[timeline, network]}
        onReady={(k) => (kernel = k)}
      >
        <Storm />
      </ReactScopeProvider>
    )
    timeline.api.startRecording()
    network.api.startCapturing()

    const commits = 1500
    for (let tick = 1; tick <= commits; tick++) flushSync(() => setTick(tick))
    await sleep(0)

    const store = kernel!.getMetrics()
    const all = [...store.getAll().values()]
    const hot = all.find((metrics) => metrics.componentName === 'Hot')!
    expect(hot.renderCount).toBe(commits + 1)
    expect(hot.renderHistory).toHaveLength(limit)
    expect(store.getTimeline().length).toBeLessThanOrEqual(limit)
    expect(timeline.api.getEventCount()).toBeLessThanOrEqual(limit)

    // 1510 Item instances were mounted; the 10 mounted ones are kept, plus at
    // most `limit` unmounted ones.
    const mounted = all.filter((metrics) => metrics.isCurrentlyMounted)
    expect(mounted).toHaveLength(11)
    expect(all.length - mounted.length).toBeLessThanOrEqual(limit)
    expect(store.getTree().nodeMap.size).toBeLessThanOrEqual(11 + limit)
    const lifecycle = kernel!.getPlugin<Plugin & { api: LifecycleTrackerAPI }>('lifecycle-tracker')!
    expect(lifecycle.api.getAllMountCounts().size).toBeLessThanOrEqual(11 + limit)
  })

  test('lowering maxHistorySize at runtime trims what was already recorded', async () => {
    let kernel: Kernel | null = null
    let setLimit: (n: number) => void = () => {}
    function Root() {
      const [limit, set] = useState(1000)
      setLimit = set
      return (
        <ReactScopeProvider options={{ maxHistorySize: limit }} onReady={(k) => (kernel = k)}>
          <Storm />
        </ReactScopeProvider>
      )
    }
    mount(<Root />)
    for (let tick = 1; tick <= 300; tick++) flushSync(() => setTick(tick))
    const hot = () =>
      [...kernel!.getMetrics().getAll().values()].find(
        (metrics) => metrics.componentName === 'Hot'
      )!
    expect(hot().renderHistory).toHaveLength(301)

    flushSync(() => setLimit(20))
    expect(hot().renderHistory).toHaveLength(20)
    expect(kernel!.getMetrics().getTimeline().length).toBeLessThanOrEqual(20)
    flushSync(() => setTick(301))
    expect(hot().renderHistory).toHaveLength(20)
  })

  test('metrics subscribers re-render at most every 100 ms during a storm', async () => {
    monitorCommits = 0
    mount(
      <ReactScopeProvider>
        <Storm />
        <Monitor />
      </ReactScopeProvider>
    )
    const start = performance.now()
    let tick = 0
    // Updates as fast as the event loop allows for ~600 ms.
    while (performance.now() - start < 600) {
      flushSync(() => setTick(++tick))
      await new Promise<void>((resolve) => {
        const channel = new MessageChannel()
        channel.port1.onmessage = () => resolve()
        channel.port2.postMessage(null)
      })
    }
    const elapsed = performance.now() - start
    await sleep(150)
    expect(tick).toBeGreaterThan(100)
    // One commit on mount (plus StrictMode's effect re-run), then one per 100 ms.
    expect(monitorCommits).toBeGreaterThanOrEqual(4)
    expect(monitorCommits).toBeLessThanOrEqual(2 + Math.ceil((elapsed + 150) / 100) + 1)
  })
})
