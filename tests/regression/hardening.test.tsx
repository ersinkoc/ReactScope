import type React from 'react'
import { StrictMode, useState } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, act, fireEvent } from '@testing-library/react'
import {
  ReactScopeProvider,
  Scope,
  useScope,
  withScope,
  useScopeContext,
  useAllScopeMetrics,
  createDashboardUIPlugin,
  createJSONExporterPlugin,
  createNetworkCorrelatorPlugin,
  createKernel,
  exportMetrics,
  getKernel,
  resetGlobalKernel,
} from '../../src'
import type { Kernel } from '../../src'

const tick = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 5))
  })

afterEach(() => {
  resetGlobalKernel()
  document.getElementById('reactscope-dashboard-host')?.remove()
})

function captureKernel(): { ref: { current: Kernel | null }; Grab: () => null } {
  const ref: { current: Kernel | null } = { current: null }
  function Grab() {
    ref.current = useScopeContext()
    return null
  }
  return { ref, Grab }
}

function dashboardRoot(): ShadowRoot {
  const host = document.getElementById('reactscope-dashboard-host')
  if (!host?.shadowRoot) throw new Error('dashboard not shown')
  return host.shadowRoot
}

describe('regression: provider lifecycle', () => {
  it('uninstalls plugins (dashboard overlay, listeners) when the provider unmounts', async () => {
    const dashboard = createDashboardUIPlugin()
    const uninstall = vi.spyOn(dashboard, 'uninstall')
    const { unmount } = render(
      <ReactScopeProvider
        plugins={[dashboard]}
        onReady={(k) => (k.getPlugin('dashboard-ui')?.api as { show(): void }).show()}
      >
        <div />
      </ReactScopeProvider>
    )
    expect(document.getElementById('reactscope-dashboard-host')).not.toBeNull()
    unmount()
    await tick()
    expect(uninstall).toHaveBeenCalled()
    expect(document.getElementById('reactscope-dashboard-host')).toBeNull()
  })
  it('hands the global kernel back to a provider that is still mounted', async () => {
    const a = captureKernel()
    const b = captureKernel()
    const first = render(
      <StrictMode>
        <ReactScopeProvider>
          <a.Grab />
        </ReactScopeProvider>
      </StrictMode>
    )
    const second = render(
      <StrictMode>
        <ReactScopeProvider>
          <b.Grab />
        </ReactScopeProvider>
      </StrictMode>
    )
    await tick()
    expect(getKernel()).toBe(b.ref.current)

    second.unmount()
    await tick()
    expect(getKernel()).toBe(a.ref.current)

    first.unmount()
    await tick()
    expect(getKernel()).not.toBe(a.ref.current)
    expect(getKernel()).not.toBe(b.ref.current)
  })
})

describe('regression: StrictMode', () => {
  it('keeps the dashboard opened from onReady (README example) visible', async () => {
    const dashboard = createDashboardUIPlugin()
    render(
      <StrictMode>
        <ReactScopeProvider
          plugins={[dashboard]}
          onReady={(k) => (k.getPlugin('dashboard-ui')?.api as { show(): void }).show()}
        >
          <Scope name="App">
            <span />
          </Scope>
        </ReactScopeProvider>
      </StrictMode>
    )
    await tick()
    expect(dashboard.api.isVisible()).toBe(true)
    expect(document.getElementById('reactscope-dashboard-host')).not.toBeNull()
    // the plugin reads the kernel that was actually committed
    act(() => dashboard.api.refresh())
    const names = [...dashboardRoot().querySelectorAll('.tree-node-name')].map((n) => n.textContent)
    expect(names).toContain('App')
  })

  it('keeps Scope and withScope components mounted (no phantom unmount)', async () => {
    const { ref, Grab } = captureKernel()
    const Wrapped = withScope(
      function Inner() {
        return <span>inner</span>
      },
      { name: 'Wrapped' }
    )
    render(
      <StrictMode>
        <ReactScopeProvider>
          <Grab />
          <Scope name="Outer">
            <Wrapped />
          </Scope>
        </ReactScopeProvider>
      </StrictMode>
    )
    await tick()
    const all = [...ref.current!.getMetrics().getAll().values()]
    const outer = all.find((m) => m.componentName === 'Outer')
    const wrapped = all.find((m) => m.componentName === 'Wrapped')
    expect(outer?.isCurrentlyMounted).toBe(true)
    expect(wrapped?.isCurrentlyMounted).toBe(true)
    expect(outer?.mountCount).toBe(1)
    expect(wrapped?.mountCount).toBe(1)
  })

  it('does not double-count useScope mounts', async () => {
    const { ref, Grab } = captureKernel()
    function C() {
      useScope('C')
      return null
    }
    render(
      <StrictMode>
        <ReactScopeProvider>
          <Grab />
          <C />
        </ReactScopeProvider>
      </StrictMode>
    )
    await tick()
    const c = [...ref.current!.getMetrics().getAll().values()].find((m) => m.componentName === 'C')
    expect(c?.mountCount).toBe(1)
    expect(c?.isCurrentlyMounted).toBe(true)
  })
})

describe('regression: useScope', () => {
  it('does not re-render the profiled component to deliver its own metrics', async () => {
    let bodyRuns = 0
    let bump: () => void = () => {}
    function C() {
      bodyRuns++
      const [n, setN] = useState(0)
      bump = () => setN((x) => x + 1)
      useScope('C')
      return <span>{n}</span>
    }
    render(
      <ReactScopeProvider>
        <C />
      </ReactScopeProvider>
    )
    await tick()
    bodyRuns = 0
    for (let i = 0; i < 5; i++) {
      act(() => bump())
      await tick()
    }
    expect(bodyRuns).toBe(5)
  })

  it('counts every committed render in renderCount', async () => {
    let bump: () => void = () => {}
    let last = -1
    function C() {
      const [n, setN] = useState(0)
      bump = () => setN((x) => x + 1)
      const scope = useScope('C')
      last = scope.renderCount
      return <span>{n}</span>
    }
    render(
      <ReactScopeProvider>
        <C />
      </ReactScopeProvider>
    )
    for (let i = 0; i < 3; i++) {
      act(() => bump())
    }
    act(() => bump())
    // 1 mount + 3 updates committed before the 5th render read the count
    expect(last).toBe(4)
  })
})

describe('regression: wasted render detection', () => {
  it('detects re-renders of a withScope component whose props did not change', async () => {
    const { ref, Grab } = captureKernel()
    const Child = withScope(
      function Child({ label }: { label: string }) {
        return <span>{label}</span>
      },
      { name: 'Child' }
    )
    let bump: () => void = () => {}
    function Parent() {
      const [n, setN] = useState(0)
      bump = () => setN((x) => x + 1)
      return (
        <div data-n={n}>
          <Child label="same" />
        </div>
      )
    }
    render(
      <ReactScopeProvider>
        <Grab />
        <Parent />
      </ReactScopeProvider>
    )
    act(() => bump())
    act(() => bump())
    await tick()
    const child = [...ref.current!.getMetrics().getAll().values()].find(
      (m) => m.componentName === 'Child'
    )
    expect(child?.wastedRenderCount).toBe(2)
  })
})

describe('regression: dashboard', () => {
  function showDashboard(children: React.ReactNode, options = {}) {
    const dashboard = createDashboardUIPlugin(options)
    const utils = render(<ReactScopeProvider plugins={[dashboard]}>{children}</ReactScopeProvider>)
    act(() => {
      dashboard.api.show()
    })
    return { dashboard, ...utils }
  }

  it('shows every top-level tracked component in the tree', async () => {
    showDashboard(
      <>
        <Scope name="First">
          <span />
        </Scope>
        <Scope name="Second">
          <span />
        </Scope>
      </>
    )
    await tick()
    const root = dashboardRoot()
    const names = [...root.querySelectorAll('.tree-node-name')].map((n) => n.textContent)
    expect(names).toContain('First')
    expect(names).toContain('Second')
  })

  it('nests Scope children under their parent Scope', async () => {
    showDashboard(
      <Scope name="Parent">
        <Scope name="Kid">
          <span />
        </Scope>
      </Scope>
    )
    await tick()
    const root = dashboardRoot()
    const kid = [...root.querySelectorAll('.tree-node-children .tree-node-name')].map(
      (n) => n.textContent
    )
    expect(kid).toContain('Kid')
  })

  it('does not accumulate document listeners on every refresh', () => {
    const { dashboard } = showDashboard(<span />)
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    for (let i = 0; i < 20; i++) dashboard.api.refresh()
    const added = add.mock.calls.filter(([t]) => t === 'mousemove').length
    const removed = remove.mock.calls.filter(([t]) => t === 'mousemove').length
    expect(added - removed).toBeLessThanOrEqual(0)
  })

  it('keeps resize handles after rendering', () => {
    showDashboard(<span />)
    expect(dashboardRoot().querySelectorAll('.resize-handle').length).toBe(3)
  })

  it('keeps focus in the search box while typing', () => {
    showDashboard(<span />)
    const root = dashboardRoot()
    const input = root.querySelector('.search-input') as HTMLInputElement
    input.focus()
    fireEvent.input(input, { target: { value: 'abc' } })
    const now = root.querySelector('.search-input') as HTMLInputElement
    expect(root.activeElement).toBe(now)
    expect(now.value).toBe('abc')
  })

  it('applies the theme option', () => {
    showDashboard(<span />, { theme: 'light' })
    const host = document.getElementById('reactscope-dashboard-host')!
    expect(host.getAttribute('data-theme')).toBe('light')
  })
})

describe('regression: JSON export', () => {
  it('exports when props contain React elements / circular values', async () => {
    const exporter = createJSONExporterPlugin()
    const Child = withScope(
      function Child(props: { node: React.ReactNode; cyc: unknown }) {
        return <div>{props.node}</div>
      },
      { name: 'Child', trackProps: true }
    )
    let bump: () => void = () => {}
    function Parent() {
      const [n, setN] = useState(0)
      bump = () => setN((x) => x + 1)
      const cyc: Record<string, unknown> = { n }
      cyc.self = cyc
      return <Child node={<b>{n}</b>} cyc={cyc} />
    }
    render(
      <ReactScopeProvider plugins={[exporter]}>
        <Parent />
      </ReactScopeProvider>
    )
    act(() => bump())
    await tick()
    expect(() => exporter.api.exportAll()).not.toThrow()
    expect(JSON.parse(exporter.api.exportAll()).components.length).toBeGreaterThan(0)
  })

  it('keeps the export size linear in the number of renders', () => {
    const kernel = createKernel()
    const exporter = createJSONExporterPlugin()
    kernel.register(exporter)
    const sizeAfter = (renders: number) => {
      kernel.clearMetrics()
      for (let i = 0; i < renders; i++) {
        kernel.updateMetrics('a', {
          componentName: 'A',
          renderCount: i + 1,
          renderHistory: Array.from({ length: i + 1 }, (_, j) => ({
            timestamp: j,
            duration: 1,
            phase: 'update' as const,
            wasWasted: false,
            propsChanged: [],
          })),
        })
      }
      return exporter.api.exportAll().length
    }
    const small = sizeAfter(100)
    const large = sizeAfter(400)
    expect(large / small).toBeLessThan(6)
  })

  it('exportMetrics() returns data with the default provider (README example)', async () => {
    function C() {
      useScope('C')
      return null
    }
    render(
      <ReactScopeProvider>
        <C />
      </ReactScopeProvider>
    )
    await tick()
    const parsed = JSON.parse(exportMetrics())
    expect(parsed.components?.length).toBeGreaterThan(0)
  })
})

describe('regression: network correlator', () => {
  it('correlates renders that arrive after the request entry was observed', () => {
    const observers: Array<(list: { getEntries(): unknown[] }) => void> = []
    class FakeObserver {
      constructor(cb: (list: { getEntries(): unknown[] }) => void) {
        observers.push(cb)
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('PerformanceObserver', FakeObserver)
    try {
      const kernel = createKernel()
      const plugin = createNetworkCorrelatorPlugin()
      kernel.register(plugin)
      plugin.api.startCapturing()
      const end = performance.now()
      observers[0]!({
        getEntries: () => [
          {
            entryType: 'resource',
            name: 'https://api.test/x',
            startTime: end - 50,
            responseEnd: end,
            transferSize: 10,
          },
        ],
      })
      kernel.emit({
        type: 'render',
        timestamp: performance.timeOrigin + end + 20,
        componentId: 'c',
        componentName: 'C',
        duration: 1,
        phase: 'update',
      })
      expect(plugin.api.getCorrelations().length).toBe(1)
      expect(plugin.api.getRequestsForComponent('c').length).toBe(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('regression: self-observing components', () => {
  it('a metrics view inside a Scope does not loop forever', async () => {
    let renders = 0
    function Live() {
      renders++
      const all = useAllScopeMetrics()
      return <span>{all.size}</span>
    }
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <ReactScopeProvider>
        <Scope name="Box">
          <Live />
        </Scope>
      </ReactScopeProvider>
    )
    await tick()
    await tick()
    errors.mockRestore()
    expect(renders).toBeLessThan(10)
  })
})

describe('regression: bounded memory', () => {
  it('does not keep metrics of unmounted components forever', async () => {
    const { ref, Grab } = captureKernel()
    let setCount: (n: number) => void = () => {}
    function Item() {
      useScope('Item')
      return null
    }
    function List() {
      const [key, setKey] = useState(0)
      setCount = setKey
      return <Item key={key} />
    }
    render(
      <ReactScopeProvider options={{ maxHistorySize: 20 }}>
        <Grab />
        <List />
      </ReactScopeProvider>
    )
    for (let i = 1; i <= 100; i++) {
      act(() => setCount(i))
    }
    await tick()
    expect(ref.current!.getMetrics().getAll().size).toBeLessThanOrEqual(21)
  })
})

describe('regression: withScope naming', () => {
  it('falls back to "Component" for anonymous components', () => {
    const Anon = withScope((() => null) as React.FC)
    expect(Anon.displayName).toBe('withScope(Component)')
  })
})

// Errors thrown by user callbacks (oxog-standard "Errors from user callbacks")
describe('a throwing onReady / onRender (F12)', () => {
  it('is reported with console.error and does not unmount the app', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fail = (message: string) => () => {
      throw new Error(message)
    }
    function Hooked() {
      useScope('Hooked', { onRender: fail('useScope') })
      return <span data-testid="hooked" />
    }
    const Wrapped = withScope(() => <span data-testid="wrapped" />, {
      name: 'Wrapped',
      onRender: fail('withScope'),
    })
    const view = render(
      <ReactScopeProvider onReady={fail('onReady')}>
        <Scope name="S" onRender={fail('Scope')}>
          <Hooked />
          <Wrapped />
        </Scope>
      </ReactScopeProvider>
    )
    expect(view.queryByTestId('hooked')).not.toBeNull()
    expect(view.queryByTestId('wrapped')).not.toBeNull()
    const reported = errorSpy.mock.calls.map(([message, error]) => [
      message,
      (error as Error).message,
    ])
    expect(reported).toEqual(
      expect.arrayContaining([
        ['[ReactScope] Error in onReady:', 'onReady'],
        ['[ReactScope] Error in onRender:', 'Scope'],
        ['[ReactScope] Error in onRender:', 'useScope'],
        ['[ReactScope] Error in onRender:', 'withScope'],
      ])
    )
  })
})

describe('promises returned by handlers and plugin hooks that reject (F13)', () => {
  it('are reported with console.error instead of becoming unhandled rejections', async () => {
    vi.useRealTimers()
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => unhandled.push(reason)
    process.on('unhandledRejection', onUnhandled)
    try {
      const kernel = createKernel({ enabled: true })
      // Typed `() => void` like the callbacks: an async function is accepted there
      const fail = (message: string) =>
        (() => Promise.reject(new Error(message))) as unknown as () => void
      kernel.on('mount', fail('handler'))
      kernel.register({
        name: 'hooked',
        version: '1.0.0',
        install: () => {},
        uninstall: () => {},
        hooks: { onMount: fail('hook') },
      })
      kernel.emit({
        type: 'mount',
        timestamp: 1,
        componentId: 'c1',
        componentName: 'C',
        parentId: null,
      })
      await new Promise((resolve) => setTimeout(resolve, 10))

      expect(unhandled).toEqual([])
      const reported = errorSpy.mock.calls.map(([message, error]) => [
        message,
        (error as Error).message,
      ])
      expect(reported).toEqual(
        expect.arrayContaining([
          ['[ReactScope] Error in event handler for "mount":', 'handler'],
          ['[ReactScope] Error in plugin "hooked" hook for "mount":', 'hook'],
        ])
      )
      kernel.destroy()
    } finally {
      process.off('unhandledRejection', onUnhandled)
      errorSpy.mockRestore()
    }
  })
})
