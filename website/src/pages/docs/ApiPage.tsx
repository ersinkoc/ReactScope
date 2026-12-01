import { Link } from 'react-router-dom'
import { useScrollToSection } from '../../lib/useScrollToSection'

const builtInPlugins = [
  { name: 'render-tracker', factory: 'createRenderTrackerPlugin()', description: 'Render count and duration per component', core: true },
  { name: 'props-differ', factory: 'createPropsDifferPlugin()', description: 'Props changes between renders', core: true },
  { name: 'wasted-render-detector', factory: 'createWastedRenderDetectorPlugin()', description: 'Re-renders with identical props (reported by withScope)', core: true },
  { name: 'lifecycle-tracker', factory: 'createLifecycleTrackerPlugin()', description: 'Mount/unmount events and lifetimes', core: true },
  { name: 'console-reporter', factory: 'createConsoleReporterPlugin(options?)', description: 'Logs profiling events to the console', core: false },
  { name: 'json-exporter', factory: 'createJSONExporterPlugin()', description: 'Exports metrics as JSON', core: false },
  { name: 'timeline-recorder', factory: 'createTimelineRecorderPlugin()', description: 'Records events for later analysis', core: false },
  { name: 'memory-tracker', factory: 'createMemoryTrackerPlugin()', description: 'Heap snapshots via performance.memory (Chromium only)', core: false },
  { name: 'network-correlator', factory: 'createNetworkCorrelatorPlugin()', description: 'Correlates renders with Resource Timing entries', core: false },
  { name: 'dashboard-ui', factory: 'createDashboardUIPlugin(options?)', description: 'Overlay panel with component tree and metrics', core: false },
]

export function ApiPage() {
  useScrollToSection()

  return (
    <div>
      {/* Breadcrumb */}
      <nav className="text-sm text-zinc-500 mb-8">
        <Link to="/docs" className="hover:text-white transition">Docs</Link>
        <span className="mx-2">/</span>
        <span className="text-zinc-300">API Reference</span>
      </nav>

      {/* Hero */}
      <div className="mb-12">
        <h1 className="text-4xl sm:text-5xl font-bold mb-4">
          <span className="gradient-text">API Reference</span>
        </h1>
        <p className="text-xl text-zinc-400 max-w-2xl">
          Complete reference for all ReactScope exports - hooks, components, plugins, and utilities.
        </p>
      </div>

      {/* Quick Navigation Cards */}
      <div className="grid sm:grid-cols-2 gap-4 mb-16">
        <Link to="/docs/api/hooks" className="gradient-border p-5 group hover:border-blue-500/30 transition">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
              <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
            </div>
            <span className="font-semibold group-hover:text-blue-400 transition">Hooks</span>
          </div>
          <p className="text-sm text-zinc-400">useScope, useScopeMetrics, useScopeContext, and more</p>
        </Link>

        <Link to="/docs/api/components" className="gradient-border p-5 group hover:border-purple-500/30 transition">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
              <svg className="w-5 h-5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6z" />
              </svg>
            </div>
            <span className="font-semibold group-hover:text-purple-400 transition">Components</span>
          </div>
          <p className="text-sm text-zinc-400">Scope, withScope HOC, and declarative tracking</p>
        </Link>

        <Link to="/docs/api/plugins" className="gradient-border p-5 group hover:border-green-500/30 transition">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
              <svg className="w-5 h-5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" />
              </svg>
            </div>
            <span className="font-semibold group-hover:text-green-400 transition">Plugins</span>
          </div>
          <p className="text-sm text-zinc-400">10 built-in plugins and custom plugin API</p>
        </Link>

        <Link to="/docs/api/provider" className="gradient-border p-5 group hover:border-amber-500/30 transition">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
              <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
            </div>
            <span className="font-semibold group-hover:text-amber-400 transition">Provider</span>
          </div>
          <p className="text-sm text-zinc-400">ReactScopeProvider configuration and options</p>
        </Link>
      </div>

      {/* Provider Section */}
      <section id="provider" className="mb-16 scroll-mt-24">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
            <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold">ReactScopeProvider</h2>
        </div>
        <p className="text-zinc-400 mb-6">
          The root provider component. It creates a kernel with the four core plugins plus <code>plugins</code>, provides it to the
          component tree and makes it the global kernel (<code>getKernel()</code>) while mounted. Plugins are uninstalled when the
          provider unmounts. Rendering on the server has no side effects.
        </p>
        <div className="gradient-border p-4 bg-black/40">
          <pre className="text-sm overflow-x-auto"><code>{`interface ReactScopeProviderProps {
  children: React.ReactNode
  enabled?: boolean              // Default: true
  plugins?: Plugin[]             // Added to the core plugins; read once, on mount
  onReady?: (kernel: Kernel) => void
  options?: {
    sampleRate?: number          // Default: 1 (0-1), share of render events forwarded to plugins
    maxHistorySize?: number      // Default: 1000, bound for every history buffer
    trackAllComponents?: boolean // Deprecated: has no effect
  }
}`}</code></pre>
        </div>
      </section>

      {/* Hooks Section */}
      <section id="hooks" className="mb-16 scroll-mt-24">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
            <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold">Hooks</h2>
        </div>

        <div className="space-y-4">
          <div className="gradient-border p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-blue-400">useScope</h3>
              <span className="px-2 py-0.5 rounded-full text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20">Primary</span>
            </div>
            <p className="text-zinc-400 text-sm mb-4">
              Main profiling hook. Reports every committed render once; the handle reads metrics live and never re-renders the component by itself.
            </p>
            <code className="text-sm text-green-400">function useScope(name: string, options?: UseScopeOptions): ScopeHandle</code>
            <pre className="text-sm overflow-x-auto mt-4"><code>{`interface UseScopeOptions {
  props?: Record<string, unknown> // The component's props (for trackProps)
  trackProps?: boolean            // Report changed props; requires props
  onRender?: (metrics: ComponentMetrics) => void
}

interface ScopeHandle {
  readonly componentId: string
  readonly renderCount: number
  readonly lastRenderTime: number
  readonly averageRenderTime: number
  readonly wastedRenders: number
  readonly isTracking: boolean
}`}</code></pre>
          </div>

          <div className="gradient-border p-6">
            <h3 className="text-lg font-semibold text-blue-400 mb-3">useScopeMetrics</h3>
            <p className="text-zinc-400 text-sm mb-4">Read-only hook for one component's metrics. Re-renders at most every 100 ms.</p>
            <code className="text-sm text-green-400">function useScopeMetrics(componentId: string): ComponentMetrics | undefined</code>
          </div>

          <div className="gradient-border p-6">
            <h3 className="text-lg font-semibold text-blue-400 mb-3">useAllScopeMetrics / useScopeSummary</h3>
            <p className="text-zinc-400 text-sm mb-4">Read-only hooks for all components, refreshed at most every 100 ms.</p>
            <pre className="text-sm overflow-x-auto"><code className="text-green-400">{`function useAllScopeMetrics(): Map<string, ComponentMetrics>
function useScopeSummary(): {
  totalComponents: number
  totalRenders: number
  totalWastedRenders: number
  averageRenderTime: number
}`}</code></pre>
          </div>

          <div className="gradient-border p-6">
            <h3 className="text-lg font-semibold text-blue-400 mb-3">useScopeContext</h3>
            <p className="text-zinc-400 text-sm mb-4">
              Access the kernel instance directly. Throws outside <code>ReactScopeProvider</code>; <code>useScopeContextSafe()</code> returns <code>null</code> instead.
            </p>
            <code className="text-sm text-green-400">function useScopeContext(): Kernel</code>
          </div>
        </div>
      </section>

      {/* Components Section */}
      <section id="components" className="mb-16 scroll-mt-24">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center">
            <svg className="w-5 h-5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold">Components</h2>
        </div>

        <div className="space-y-4">
          <div className="gradient-border p-6">
            <h3 className="text-lg font-semibold text-purple-400 mb-3">withScope</h3>
            <p className="text-zinc-400 text-sm mb-4">
              Higher-order component. Reports each committed render, changed props (with <code>trackProps</code>) and wasted renders:
              a re-render whose props are all identical (<code>Object.is</code>) to the previous render's, which <code>React.memo</code> would have skipped.
            </p>
            <code className="text-sm text-green-400">{'function withScope<P extends object>(Component: React.ComponentType<P>, options?: WithScopeOptions): React.ComponentType<P>'}</code>
          </div>

          <div className="gradient-border p-6">
            <h3 className="text-lg font-semibold text-purple-400 mb-3">Scope</h3>
            <p className="text-zinc-400 text-sm mb-4">
              Wraps children in a React <code>&lt;Profiler&gt;</code> and reports their render timings. React only calls Profiler callbacks in
              development and profiling builds, so in a production build <code>&lt;Scope&gt;</code> reports mounts and unmounts but no renders.
            </p>
            <pre className="text-sm overflow-x-auto"><code className="text-green-400">{`interface ScopeProps {
  children: React.ReactNode
  name?: string
  onRender?: (metrics: ComponentMetrics) => void
}`}</code></pre>
          </div>
        </div>

        <div className="gradient-border p-4 bg-black/40 mt-6">
          <pre className="text-sm overflow-x-auto"><code className="language-tsx">{`import { Scope, withScope } from '@oxog/reactscope'

function UserCard({ name }: { name: string }) {
  return <div>{name}</div>
}

export const ProfiledUserCard = withScope(UserCard, {
  name: 'UserCard',
  trackProps: true,
})

export function Sidebar() {
  return (
    <Scope name="Sidebar" onRender={(metrics) => console.log(metrics.renderCount)}>
      <ProfiledUserCard name="Ada" />
    </Scope>
  )
}`}</code></pre>
        </div>
      </section>

      {/* Plugins Section */}
      <section id="plugins" className="mb-16 scroll-mt-24">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
            <svg className="w-5 h-5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold">Plugins</h2>
        </div>
        <p className="text-zinc-400 mb-6">
          The provider always registers the four core plugins. Add the others through the <code>plugins</code> prop. Every plugin is exported
          from <code>@oxog/reactscope</code> and from its own subpath, e.g. <code>@oxog/reactscope/plugins/dashboard-ui</code>.
        </p>
        <div className="gradient-border overflow-hidden mb-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="p-3 text-zinc-400 font-medium">Name</th>
                  <th className="p-3 text-zinc-400 font-medium">Factory</th>
                  <th className="p-3 text-zinc-400 font-medium">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {builtInPlugins.map((plugin) => (
                  <tr key={plugin.name}>
                    <td className="p-3 font-mono text-blue-400 whitespace-nowrap">
                      {plugin.name}
                      {plugin.core && <span className="ml-2 px-1.5 py-0.5 rounded text-xs bg-blue-500/10 text-blue-300">core</span>}
                    </td>
                    <td className="p-3 font-mono text-green-400 whitespace-nowrap">{plugin.factory}</td>
                    <td className="p-3 text-zinc-400">{plugin.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="text-zinc-400 mb-4">Custom plugins implement the same interface; <code>createPlugin</code> fills in the defaults:</p>
        <div className="gradient-border p-4 bg-black/40">
          <pre className="text-sm overflow-x-auto"><code className="language-tsx">{`import { createPlugin } from '@oxog/reactscope'

const myPlugin = createPlugin({
  name: 'my-plugin',
  version: '1.0.0',
  hooks: {
    onRender: (event) => {
      console.log(\`\${event.componentName} rendered in \${event.duration}ms\`)
    },
  },
})

// <ReactScopeProvider plugins={[myPlugin]}>`}</code></pre>
        </div>
      </section>

      {/* Kernel Section */}
      <section id="kernel" className="mb-16 scroll-mt-24">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center">
            <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold">Kernel</h2>
        </div>
        <p className="text-zinc-400 mb-6">The central micro-kernel that manages plugins, events, and metrics.</p>
        <div className="gradient-border p-4 bg-black/40">
          <pre className="text-sm overflow-x-auto"><code>{`interface Kernel {
  // Plugin management
  register(plugin: Plugin): void
  unregister(pluginName: string): void
  getPlugin<T extends Plugin>(name: string): T | undefined
  getPlugins(): Plugin[]

  // Event system
  emit(event: KernelEvent): void
  on<T extends KernelEvent['type']>(
    eventType: T,
    handler: (event: Extract<KernelEvent, { type: T }>) => void
  ): () => void

  // Metrics
  getMetrics(): MetricsStore
  updateMetrics(componentId: string, partial: Partial<ComponentMetrics>): void
  getComponentMetrics(componentId: string): ComponentMetrics | undefined
  clearMetrics(): void

  // Configuration
  configure(options: KernelOptions): void
  getOptions(): KernelOptions
  isEnabled(): boolean
  enable(): void
  disable(): void

  // Lifecycle
  destroy(): void
}`}</code></pre>
        </div>
      </section>
    </div>
  )
}
