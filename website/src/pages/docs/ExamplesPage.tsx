import { Link } from 'react-router-dom'
import { useScrollToSection } from '../../lib/useScrollToSection'

const basicExample = `import { useState } from 'react'
import { ReactScopeProvider, useScope, useScopeSummary } from '@oxog/reactscope'

function Counter() {
  const scope = useScope('Counter')
  const [count, setCount] = useState(0)

  return (
    <button onClick={() => setCount(count + 1)}>
      Clicked {count} times (renders before this one: {scope.renderCount})
    </button>
  )
}

function Summary() {
  // Refreshed at most every 100 ms
  const summary = useScopeSummary()
  return <p>{summary.totalComponents} components, {summary.totalRenders} renders</p>
}

export default function App() {
  return (
    <ReactScopeProvider>
      <Counter />
      <Summary />
    </ReactScopeProvider>
  )
}`

const customPluginExample = `import { ReactScopeProvider, createPlugin } from '@oxog/reactscope'

const slowRenders: string[] = []

// Collect renders slower than one 60 fps frame
const slowRenderPlugin = createPlugin({
  name: 'slow-renders',
  version: '1.0.0',
  hooks: {
    onRender(event) {
      if (event.duration > 16) {
        slowRenders.push(\`\${event.componentName}: \${event.duration.toFixed(1)}ms\`)
      }
    },
    onUnmount(event) {
      console.log(\`\${event.componentName} unmounted\`)
    },
  },
})

export function App({ children }: { children: React.ReactNode }) {
  return (
    <ReactScopeProvider plugins={[slowRenderPlugin]}>
      {children}
    </ReactScopeProvider>
  )
}`

const productionExample = `import { ReactScopeProvider } from '@oxog/reactscope'
import { createDashboardUIPlugin } from '@oxog/reactscope/plugins/dashboard-ui'

const isDev = process.env.NODE_ENV !== 'production'

export function Root({ children }: { children: React.ReactNode }) {
  return (
    <ReactScopeProvider
      enabled={isDev}
      plugins={isDev ? [createDashboardUIPlugin()] : []}
      options={{
        sampleRate: 0.1,     // forward 10% of render events to plugins
        maxHistorySize: 200, // bound every history buffer
      }}
    >
      {children}
    </ReactScopeProvider>
  )
}`

function ExampleCode({ code }: { code: string }) {
  return (
    <div className="gradient-border p-4 bg-black/40">
      <pre className="text-sm overflow-x-auto"><code className="language-tsx">{code}</code></pre>
    </div>
  )
}

export function ExamplesPage() {
  useScrollToSection()

  return (
    <div>
      {/* Breadcrumb */}
      <nav className="text-sm text-zinc-500 mb-8">
        <Link to="/docs" className="hover:text-white transition">Docs</Link>
        <span className="mx-2">/</span>
        <span className="text-zinc-300">Examples</span>
      </nav>

      {/* Hero */}
      <div className="mb-12">
        <h1 className="text-4xl sm:text-5xl font-bold mb-4">
          <span className="gradient-text">Examples</span>
        </h1>
        <p className="text-xl text-zinc-400 max-w-2xl">
          Learn by example. See ReactScope in action with real-world use cases.
        </p>
      </div>

      {/* Example Cards */}
      <div className="grid gap-6">
        <Link to="/docs/examples/basic" className="gradient-border p-6 group hover:border-blue-500/30 transition">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center flex-shrink-0">
              <svg className="w-6 h-6 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold mb-2 group-hover:text-blue-400 transition">Basic Usage</h3>
              <p className="text-zinc-400 text-sm mb-4">
                Get started with ReactScope in a simple React application. Learn the fundamentals of component profiling.
              </p>
              <div className="flex flex-wrap gap-2">
                <span className="px-2 py-1 rounded text-xs bg-zinc-800 text-zinc-400">useScope</span>
                <span className="px-2 py-1 rounded text-xs bg-zinc-800 text-zinc-400">Provider</span>
                <span className="px-2 py-1 rounded text-xs bg-zinc-800 text-zinc-400">Metrics</span>
              </div>
            </div>
            <svg className="w-5 h-5 text-zinc-500 group-hover:text-blue-400 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </div>
        </Link>

        <Link to="/docs/examples/custom-plugin" className="gradient-border p-6 group hover:border-purple-500/30 transition">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center flex-shrink-0">
              <svg className="w-6 h-6 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold mb-2 group-hover:text-purple-400 transition">Custom Plugin</h3>
              <p className="text-zinc-400 text-sm mb-4">
                Create your own plugin to extend ReactScope's functionality. Learn the plugin architecture.
              </p>
              <div className="flex flex-wrap gap-2">
                <span className="px-2 py-1 rounded text-xs bg-zinc-800 text-zinc-400">Plugin API</span>
                <span className="px-2 py-1 rounded text-xs bg-zinc-800 text-zinc-400">Events</span>
                <span className="px-2 py-1 rounded text-xs bg-zinc-800 text-zinc-400">Kernel</span>
              </div>
            </div>
            <svg className="w-5 h-5 text-zinc-500 group-hover:text-purple-400 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </div>
        </Link>

        <Link to="/docs/examples/production" className="gradient-border p-6 group hover:border-green-500/30 transition">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center flex-shrink-0">
              <svg className="w-6 h-6 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold mb-2 group-hover:text-green-400 transition">Production Setup</h3>
              <p className="text-zinc-400 text-sm mb-4">
                Keep ReactScope out of production builds, or sample it. ReactScope does not strip itself.
              </p>
              <div className="flex flex-wrap gap-2">
                <span className="px-2 py-1 rounded text-xs bg-zinc-800 text-zinc-400">enabled</span>
                <span className="px-2 py-1 rounded text-xs bg-zinc-800 text-zinc-400">Sampling</span>
                <span className="px-2 py-1 rounded text-xs bg-zinc-800 text-zinc-400">Subpath imports</span>
              </div>
            </div>
            <svg className="w-5 h-5 text-zinc-500 group-hover:text-green-400 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </div>
        </Link>
      </div>

      {/* Example Sections */}
      <section id="basic" className="mt-16 scroll-mt-24">
        <h2 className="text-2xl font-bold mb-4">Basic Usage</h2>
        <p className="text-zinc-400 mb-6">
          Profile a component with <code>useScope</code> and show totals with <code>useScopeSummary</code>. The handle reads metrics
          live, so a value read during render includes every previously committed render.
        </p>
        <ExampleCode code={basicExample} />
      </section>

      <section id="custom-plugin" className="mt-16 scroll-mt-24">
        <h2 className="text-2xl font-bold mb-4">Custom Plugin</h2>
        <p className="text-zinc-400 mb-6">
          A plugin receives kernel events through its <code>hooks</code> (<code>onRender</code>, <code>onMount</code>,{' '}
          <code>onUnmount</code>, <code>onPropsChange</code>, ...). Pass it to the provider next to the built-in ones.
        </p>
        <ExampleCode code={customPluginExample} />
      </section>

      <section id="production" className="mt-16 scroll-mt-24">
        <h2 className="text-2xl font-bold mb-4">Production Setup</h2>
        <p className="text-zinc-400 mb-6">
          ReactScope does not remove itself from production builds. Disable it with <code>enabled</code>, load the dashboard only in
          development, and lower <code>sampleRate</code> if you keep it on. Note that <code>&lt;Scope&gt;</code> relies on React's{' '}
          <code>&lt;Profiler&gt;</code>, which reports no renders in production builds; <code>useScope</code> and <code>withScope</code> keep working.
        </p>
        <ExampleCode code={productionExample} />
      </section>

      {/* Try Playground */}
      <div className="mt-12 gradient-border p-8 text-center">
        <h2 className="text-xl font-bold mb-4">Want to try it yourself?</h2>
        <p className="text-zinc-400 mb-6">
          Edit the examples and simulate the events ReactScope reports in the playground.
        </p>
        <Link
          to="/playground"
          className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 rounded-xl font-semibold transition"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Open Playground
        </Link>
      </div>
    </div>
  )
}
