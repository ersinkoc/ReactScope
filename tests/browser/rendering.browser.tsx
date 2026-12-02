/**
 * Real React 18 (development build) rendering in Chromium: render reporting
 * under StrictMode's double rendering, <Profiler> durations against real
 * render work, Suspense, the component tree and several roots.
 * Run with `npm run test:browser`.
 */
import { Suspense, useLayoutEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, test } from 'vitest'
import {
  ReactScopeProvider,
  Scope,
  getKernel,
  useScope,
  withScope,
  type Kernel,
  type ScopeHandle,
} from '../../src/index'
import { busy, cleanup, mount, sleep } from './harness'

afterEach(cleanup)

/** Renders `children` in a provider and hands out its kernel. */
function withKernel(children: ReactNode, options = {}): { kernel: () => Kernel; node: ReactNode } {
  let kernel: Kernel | null = null
  const node = (
    <ReactScopeProvider options={options} onReady={(k) => (kernel = k)}>
      {children}
    </ReactScopeProvider>
  )
  return {
    node,
    kernel: () => {
      expect(kernel, 'provider is ready').not.toBeNull()
      return kernel!
    },
  }
}

describe('useScope in StrictMode', () => {
  test('each committed render is reported once, with its real duration', async () => {
    let handle: ScopeHandle | null = null
    let commits = 0
    let setWork: (ms: number) => void = () => {}
    function Slow() {
      const [work, set] = useState(0)
      setWork = set
      const scope = useScope('Slow')
      handle = scope
      busy(work)
      useLayoutEffect(() => {
        commits++
      })
      return <span>{work}</span>
    }
    const { node, kernel } = withKernel(<Slow />)
    mount(node)

    for (const ms of [25, 2, 40]) flushSync(() => setWork(ms))

    const metrics = kernel().getMetrics().get(handle!.componentId)!
    // React rendered every update twice (StrictMode) and committed it once; the
    // layout effects ran once per commit plus once more for StrictMode's
    // simulated re-mount, which is not a render.
    expect(commits).toBe(5)
    expect(metrics.renderCount).toBe(4)
    expect(metrics.mountCount).toBe(1)
    expect(metrics.renderHistory.map((record) => record.phase)).toEqual([
      'mount',
      'update',
      'update',
      'update',
    ])
    const [mountTime, slow, fast, slower] = metrics.renderHistory.map((record) => record.duration)
    // The busy work is inside the measured span; nothing else is close to a frame.
    expect(mountTime).toBeLessThan(16)
    expect(slow).toBeGreaterThanOrEqual(25)
    expect(slow).toBeLessThan(25 + 50)
    expect(fast).toBeGreaterThanOrEqual(2)
    expect(fast).toBeLessThan(2 + 50)
    expect(slower).toBeGreaterThanOrEqual(40)
    expect(slower).toBeLessThan(40 + 50)
    expect(metrics.lastRenderTime).toBe(slower)
    expect(metrics.totalRenderTime).toBeCloseTo(mountTime! + slow! + fast! + slower!, 6)
    expect(handle!.averageRenderTime).toBeCloseTo(metrics.totalRenderTime / 4, 6)
  })

  test('StrictMode effect double-invocation is not a remount; a real unmount is reported once', async () => {
    let id = ''
    function Tracked() {
      id = useScope('Tracked').componentId
      return null
    }
    let show: (value: boolean) => void = () => {}
    function Toggle() {
      const [visible, set] = useState(true)
      show = set
      return visible ? <Tracked /> : null
    }
    const { node, kernel } = withKernel(<Toggle />)
    mount(node)
    await sleep(0)

    const mounts = kernel()
      .getMetrics()
      .getTimeline()
      .filter((event) => event.type === 'mount' || event.type === 'unmount')
    expect(mounts.map((event) => event.type)).toEqual(['mount'])
    expect(kernel().getMetrics().get(id)?.isCurrentlyMounted).toBe(true)

    flushSync(() => show(false))
    await sleep(0)
    const metrics = kernel().getMetrics().get(id)!
    expect(metrics.isCurrentlyMounted).toBe(false)
    expect(metrics.mountCount).toBe(1)
    expect(
      kernel()
        .getMetrics()
        .getTimeline()
        .filter((event) => event.type === 'unmount')
    ).toHaveLength(1)
  })
})

describe('<Scope> (React <Profiler>) in StrictMode', () => {
  test('durations come from React and cover the real render work of the subtree', () => {
    let setWork: (ms: number) => void = () => {}
    function Work() {
      const [ms, set] = useState(20)
      setWork = set
      busy(ms)
      return <b>{ms}</b>
    }
    let scopeId = ''
    const { node, kernel } = withKernel(
      <Scope name="Work">
        <Work />
      </Scope>
    )
    mount(node)
    for (const [id, metrics] of kernel().getMetrics().getAll()) {
      if (metrics.componentName === 'Work') scopeId = id
    }
    flushSync(() => setWork(1))
    flushSync(() => setWork(30))

    const history = kernel().getMetrics().get(scopeId)!.renderHistory
    expect(history.map((record) => record.phase)).toEqual(['mount', 'update', 'update'])
    const [first, fast, slow] = history.map((record) => record.duration)
    // React's actualDuration: at least the work of the committed render. (In
    // StrictMode React may time the discarded second render too: at most twice.)
    expect(first).toBeGreaterThanOrEqual(20)
    expect(first).toBeLessThan(2 * 20 + 50)
    expect(fast).toBeLessThan(2 * 1 + 50)
    expect(slow).toBeGreaterThanOrEqual(30)
    expect(slow).toBeLessThan(2 * 30 + 50)
  })

  test('a subtree that bails out is not reported as rendered', () => {
    let rerender: () => void = () => {}
    function Parent({ children }: { children: ReactNode }) {
      const [, set] = useState(0)
      rerender = () => set((n) => n + 1)
      return <div>{children}</div>
    }
    const { node, kernel } = withKernel(
      <Parent>
        <Scope name="Stable">
          <i>stable</i>
        </Scope>
      </Parent>
    )
    mount(node)
    // `children` keeps its identity: React bails out of the Scope subtree.
    flushSync(rerender)
    flushSync(rerender)
    const stable = [...kernel().getMetrics().getAll().values()].find(
      (metrics) => metrics.componentName === 'Stable'
    )!
    expect(stable.renderCount).toBe(1)
  })
})

describe('withScope in StrictMode', () => {
  test('re-renders with identical props are counted once each as wasted', () => {
    const Label = withScope(({ text }: { text: string }) => <span>{text}</span>, { name: 'Label' })
    let setCount: (n: number) => void = () => {}
    let setText: (text: string) => void = () => {}
    function Parent() {
      const [count, set] = useState(0)
      const [text, change] = useState('a')
      setCount = set
      setText = change
      return (
        <div data-count={count}>
          <Label text={text} />
        </div>
      )
    }
    const { node, kernel } = withKernel(<Parent />)
    const { container } = mount(node)
    flushSync(() => setCount(1))
    flushSync(() => setCount(2))
    flushSync(() => setText('b'))
    flushSync(() => setCount(3))

    expect(container.textContent).toBe('b')
    const label = [...kernel().getMetrics().getAll().values()].find(
      (metrics) => metrics.componentName === 'Label'
    )!
    expect(label.renderCount).toBe(5)
    expect(label.wastedRenderCount).toBe(3)
    expect(label.renderHistory.map((record) => record.wasWasted)).toEqual([
      false,
      true,
      true,
      false,
      true,
    ])
  })
})

describe('component tree', () => {
  test('nested scopes form one tree although React commits children first', () => {
    function Leaf() {
      useScope('Leaf')
      return null
    }
    const Middle = withScope(() => <Leaf />, { name: 'Middle' })
    const { node, kernel } = withKernel(
      <Scope name="Outer">
        <Middle />
        <Leaf />
      </Scope>
    )
    mount(node)
    const tree = kernel().getMetrics().getTree()
    const describeNode = (id: string): unknown => {
      const treeNode = tree.nodeMap.get(id)!
      return {
        name: treeNode.name,
        children: treeNode.children.map((child) => describeNode(child.id)),
      }
    }
    expect(tree.root).not.toBeNull()
    expect(describeNode(tree.root!.id)).toEqual({
      name: 'Outer',
      children: [
        { name: 'Middle', children: [{ name: 'Leaf', children: [] }] },
        { name: 'Leaf', children: [] },
      ],
    })
  })
})

describe('Suspense', () => {
  test('renders that never commit are not reported', async () => {
    let resolve: () => void = () => {}
    let ready = false
    const promise = new Promise<void>((done) => {
      resolve = () => {
        ready = true
        done()
      }
    })
    function Lazy() {
      useScope('Lazy')
      // Suspending: React catches the thrown promise.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      if (!ready) throw promise
      return <span>loaded</span>
    }
    const { node, kernel } = withKernel(
      <Suspense fallback={<span>loading</span>}>
        <Lazy />
      </Suspense>
    )
    const { container } = mount(node)
    expect(container.textContent).toBe('loading')
    expect(kernel().getMetrics().getAll().size).toBe(0)

    resolve()
    await expect.poll(() => container.textContent).toBe('loaded')
    const lazy = [...kernel().getMetrics().getAll().values()]
    expect(
      lazy.map((metrics) => [metrics.componentName, metrics.renderCount, metrics.mountCount])
    ).toEqual([['Lazy', 1, 1]])
  })
})

describe('several roots', () => {
  test('each root profiles into its own provider; the global kernel follows the mounted ones', async () => {
    function Named({ name }: { name: string }) {
      useScope(name)
      return <span>{name}</span>
    }
    const a = withKernel(<Named name="InA" />)
    const b = withKernel(<Named name="InB" />)
    const rootA = mount(a.node)
    const rootB = mount(b.node)

    const names = (kernel: Kernel) =>
      [...kernel.getMetrics().getAll().values()].map((metrics) => metrics.componentName)
    expect(names(a.kernel())).toEqual(['InA'])
    expect(names(b.kernel())).toEqual(['InB'])
    expect(getKernel()).toBe(b.kernel())

    // Unmounting the newest provider hands the global kernel back to the other
    // provider, which is still mounted and profiling.
    rootB.unmount()
    await sleep(0)
    expect(getKernel()).toBe(a.kernel())
    expect(a.kernel().getPlugins().length).toBeGreaterThan(0)

    rootA.unmount()
    await sleep(0)
    expect(getKernel()).not.toBe(a.kernel())
  })
})
