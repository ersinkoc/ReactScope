/**
 * README examples, verbatim. Every ```tsx block of README.md is reproduced below
 * between `README` markers (imports omitted: they are hoisted to the top of this
 * file and point at the package source) and rendered with Testing Library in
 * happy-dom. Names the examples take for granted (`YourApp`, `ExpensiveList`,
 * `items`, `customPlugin`, `children`, `options`, `props`, ...) are declared just
 * before each block. The drift guard at the bottom fails when the README changes
 * without this file, and checks that every name a README block imports is
 * exported by the package entry.
 */
/* eslint-disable @typescript-eslint/no-unused-expressions -- the README's Hooks example lists handle properties with their types */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, render } from '@testing-library/react'
import type { ReactNode } from 'react'
import {
  ReactScopeProvider,
  useScope,
  Scope,
  createDashboardUIPlugin,
  type DashboardUIPlugin,
  useScopeMetrics,
  useAllScopeMetrics,
  useScopeSummary,
  useScopeContext,
  withScope,
  createPlugin,
  getKernel,
  getMetrics,
  exportMetrics,
  clearMetrics,
  resetGlobalKernel,
  type ComponentMetrics,
  type UseScopeOptions,
} from '../../src'

afterEach(() => {
  resetGlobalKernel()
  vi.restoreAllMocks()
})

function captureLogs(): unknown[][] {
  const logs: unknown[][] = []
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
    logs.push(args)
  })
  return logs
}

function YourApp() {
  return <p>your app</p>
}

function ExpensiveList({ items }: { items: string[] }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

describe('README examples', () => {
  it('Quick Start 1: wrap your app with the Provider', () => {
    // README:begin
    function App() {
      return (
        <ReactScopeProvider>
          <YourApp />
        </ReactScopeProvider>
      )
    }
    // README:end
    const { getByText } = render(<App />)
    expect(getByText('your app')).toBeDefined()
    // The core plugins are registered
    expect(
      ['render-tracker', 'props-differ', 'wasted-render-detector', 'lifecycle-tracker'].map(
        (name) => getKernel().getPlugin(name) !== undefined
      )
    ).toEqual([true, true, true, true])
  })

  it('Quick Start 2: the useScope hook', () => {
    const logs = captureLogs()
    // README:begin
    function MyComponent({ data }: { data: string }) {
      const scope = useScope('MyComponent')

      // Access metrics (read live; includes all previously committed renders)
      console.log('Renders:', scope.renderCount)
      console.log('Avg time:', scope.averageRenderTime)

      return <div>{data}</div>
    }
    // README:end
    const { getByText, rerender } = render(
      <ReactScopeProvider>
        <MyComponent data="first" />
      </ReactScopeProvider>
    )
    expect(getByText('first')).toBeDefined()
    rerender(
      <ReactScopeProvider>
        <MyComponent data="second" />
      </ReactScopeProvider>
    )
    expect(getByText('second')).toBeDefined()
    // The first render sees no committed render yet, the second sees the first one
    expect(logs.filter(([label]) => label === 'Renders:')).toEqual([
      ['Renders:', 0],
      ['Renders:', 1],
    ])
    expect(logs.filter(([label]) => label === 'Avg time:')).toHaveLength(2)
    expect(getMetrics()?.getAll().size).toBe(1)
    const [metrics] = [...getMetrics()!.getAll().values()]
    expect(metrics?.componentName).toBe('MyComponent')
    expect(metrics?.renderCount).toBe(2)
  })

  it('Quick Start 3: the Scope component', () => {
    const items = ['a', 'b']
    // README:begin
    function App() {
      return (
        <Scope name="ExpensiveList">
          <ExpensiveList items={items} />
        </Scope>
      )
    }
    // README:end
    const { getAllByRole } = render(
      <ReactScopeProvider>
        <App />
      </ReactScopeProvider>
    )
    expect(getAllByRole('listitem').map((li) => li.textContent)).toEqual(['a', 'b'])
    const names = [...getMetrics()!.getAll().values()].map((m) => m.componentName)
    expect(names).toEqual(['ExpensiveList'])
  })

  it('Quick Start 4: enable the Dashboard', async () => {
    // README:begin
    function App() {
      return (
        <ReactScopeProvider
          plugins={[createDashboardUIPlugin()]}
          onReady={(kernel) => {
            // Open with Ctrl+Shift+R or programmatically
            kernel.getPlugin<DashboardUIPlugin>('dashboard-ui')?.api.show()
          }}
        >
          <YourApp />
        </ReactScopeProvider>
      )
    }
    // README:end
    const { unmount } = render(<App />)
    const dashboard = getKernel().getPlugin<DashboardUIPlugin>('dashboard-ui')!
    expect(dashboard.api.isVisible()).toBe(true)
    expect(document.body.querySelector('[data-theme]')?.shadowRoot).toBeTruthy()
    // Ctrl+Shift+R toggles it
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'R', ctrlKey: true, shiftKey: true, bubbles: true })
      )
    })
    expect(dashboard.api.isVisible()).toBe(false)
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'R', ctrlKey: true, shiftKey: true, bubbles: true })
      )
    })
    expect(dashboard.api.isVisible()).toBe(true)
    // The overlay is removed when the provider unmounts (at the end of the commit)
    unmount()
    await act(async () => {})
    expect(document.body.querySelector('[data-theme]')).toBeNull()
  })

  it('API Reference: Provider', () => {
    const customPlugin = createPlugin({ name: 'custom', version: '1.0.0' })
    function Root({ children }: { children: ReactNode }) {
      return (
        // README:begin
        <ReactScopeProvider
          enabled={true}                    // Enable/disable profiling
          plugins={[customPlugin]}          // Additional plugins
          onReady={() => {}}                // Callback when ready (receives the kernel)
          options={{
            sampleRate: 1,                  // 0-1, for performance
            maxHistorySize: 1000,           // Limit stored events and unmounted components kept
          }}
        >
          {children}
        </ReactScopeProvider>
        // README:end
      )
    }
    const { getByText } = render(
      <Root>
        <span>child</span>
      </Root>
    )
    expect(getByText('child')).toBeDefined()
    expect(getKernel().getPlugin('custom')).toBe(customPlugin)
    expect(getKernel().isEnabled()).toBe(true)
  })

  it('API Reference: Hooks', () => {
    const seen: Record<string, unknown> = {}
    function Profiled(props: { label: string }) {
      const options: UseScopeOptions = {}
      // README:begin
      // Main profiling hook
      const scope = useScope('ComponentName', options)
      scope.renderCount       // number
      scope.lastRenderTime    // number (ms)
      scope.averageRenderTime // number (ms)
      scope.wastedRenders     // number

      // Report changed props as well
      useScope('ComponentName', { trackProps: true, props })

      // Read-only metrics hooks (re-render at most every 100 ms)
      const metrics = useScopeMetrics(scope.componentId)
      const all = useAllScopeMetrics()
      const summary = useScopeSummary()

      // Access kernel directly
      const kernel = useScopeContext()
      // README:end
      const numbers: number[] = [
        scope.renderCount,
        scope.lastRenderTime,
        scope.averageRenderTime,
        scope.wastedRenders,
      ]
      Object.assign(seen, { numbers, metrics, all, summary, kernel })
      return <span>{props.label}</span>
    }
    const changes: unknown[] = []
    const { rerender } = render(
      <ReactScopeProvider
        onReady={(kernel) => {
          kernel.on('props-change', (event) => changes.push(event))
        }}
      >
        <Profiled label="one" />
      </ReactScopeProvider>
    )
    rerender(
      <ReactScopeProvider>
        <Profiled label="two" />
      </ReactScopeProvider>
    )
    expect(seen.numbers).toHaveLength(4)
    expect((seen.numbers as number[]).every((n) => typeof n === 'number')).toBe(true)
    expect(seen.kernel).toBe(getKernel())
    expect(seen.all).toBeInstanceOf(Map)
    expect(seen.summary).toMatchObject({ totalComponents: expect.any(Number) })
    // Both `useScope` calls report renders under the same name
    const names = [...getMetrics()!.getAll().values()].map((m) => m.componentName)
    expect(names).toEqual(['ComponentName', 'ComponentName'])
    // `trackProps` reports the changed `label`
    expect(JSON.stringify(changes)).toContain('label')
  })

  it('HOC: withScope', () => {
    const logs = captureLogs()
    function MyComponent({ data }: { data: string }) {
      return <div>{data}</div>
    }
    // README:begin
    const ProfiledComponent = withScope(MyComponent, {
      name: 'MyComponent',
      trackProps: true,
      onRender: (metrics) => console.log(metrics),
    })
    // README:end
    const { rerender } = render(
      <ReactScopeProvider>
        <ProfiledComponent data="a" />
      </ReactScopeProvider>
    )
    rerender(
      <ReactScopeProvider>
        <ProfiledComponent data="a" />
      </ReactScopeProvider>
    )
    const metrics = logs.map(([m]) => m as ComponentMetrics)
    expect(metrics.map((m) => [m.componentName, m.renderCount])).toEqual([
      ['MyComponent', 1],
      ['MyComponent', 2],
    ])
    // Re-rendered with identical props: recorded as a wasted render
    expect(metrics[1]?.wastedRenderCount).toBe(1)
  })

  it('Creating Custom Plugins', () => {
    const logs = captureLogs()
    // README:begin
    const myPlugin = createPlugin({
      name: 'my-plugin',
      version: '1.0.0',
      hooks: {
        onRender: (event) => {
          console.log(`${event.componentName} rendered in ${event.duration}ms`)
        },
      },
      api: {
        customMethod: () => 'custom data',
      },
    })
    // README:end
    function Child() {
      useScope('Child')
      return null
    }
    render(
      <ReactScopeProvider plugins={[myPlugin]}>
        <Child />
      </ReactScopeProvider>
    )
    expect(getKernel().getPlugin('my-plugin')).toBe(myPlugin)
    expect(logs).toHaveLength(1)
    expect(logs[0]![0]).toMatch(/^Child rendered in \d+(\.\d+)?ms$/)
    expect((myPlugin.api as { customMethod: () => string }).customMethod()).toBe('custom data')
  })

  it('Programmatic API', () => {
    function Child() {
      useScope('Child')
      return null
    }
    render(
      <ReactScopeProvider>
        <Child />
      </ReactScopeProvider>
    )
    // README:begin
    // Access global kernel
    const kernel = getKernel()

    // Get metrics store
    const metrics = getMetrics()

    // Export as JSON
    const json = exportMetrics()

    // Clear all data
    clearMetrics()
    // README:end
    expect(kernel.isEnabled()).toBe(true)
    expect(metrics).toBe(kernel.getMetrics())
    const exported = JSON.parse(json) as { components: { name: string }[] }
    expect(exported.components.map((c) => c.name)).toEqual(['Child'])
    expect(metrics!.getAll().size).toBe(0)
  })
})

describe('README drift guard', () => {
  const readme = readFileSync(resolve(process.cwd(), 'README.md'), 'utf8')
  const blocks = [...readme.matchAll(/```(?:typescript|ts|tsx|js|javascript)\n([\s\S]*?)```/g)].map(
    (m) => m[1]!
  )
  const normalize = (text: string) =>
    text
      .split('\n')
      .filter((line) => !line.startsWith('import '))
      .join('\n')
      .replace(/\s+/g, ' ')
      .trim()

  it('every README example is reproduced verbatim in this file', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'tests/readme/readme-examples.test.tsx'),
      'utf8'
    )
    const reproduced = [...source.matchAll(/\/\/ README:begin\n([\s\S]*?)\/\/ README:end/g)].map(
      (m) => normalize(m[1]!)
    )
    for (const code of blocks.map(normalize)) {
      expect(reproduced, code.slice(0, 60)).toContain(code)
    }
    expect(blocks).toHaveLength(9)
    expect(reproduced).toHaveLength(9)
  })

  it('every name a README block imports is exported by the package entry', async () => {
    const entry = (await import('../../src')) as Record<string, unknown>
    const imports = blocks.flatMap((block) => [
      ...block.matchAll(/^import \{([^}]*)\} from '([^']+)'$/gm),
    ])
    expect(imports).toHaveLength(7)
    for (const [, names, from] of imports) {
      expect(from).toBe('@oxog/reactscope')
      for (const name of names!.split(',').map((n) => n.trim())) {
        if (name === '' || name.startsWith('type ')) continue
        expect(entry, name).toHaveProperty(name)
      }
    }
  })
})
