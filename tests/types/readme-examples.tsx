// README examples must type-check (run by `npm run typecheck`).
import {
  ReactScopeProvider,
  createDashboardUIPlugin,
  type DashboardUIPlugin,
  useScope,
  useScopeMetrics,
  useScopeContext,
  withScope,
  createPlugin,
  getKernel,
  getMetrics,
  exportMetrics,
  clearMetrics,
} from '../../src'

export function DashboardApp({ children }: { children: React.ReactNode }) {
  return (
    <ReactScopeProvider
      plugins={[createDashboardUIPlugin()]}
      onReady={(kernel) => {
        kernel.getPlugin<DashboardUIPlugin>('dashboard-ui')?.api.show()
      }}
      options={{ sampleRate: 1, maxHistorySize: 1000 }}
    >
      {children}
    </ReactScopeProvider>
  )
}

export function MyComponent({ data }: { data: string }) {
  const scope = useScope('MyComponent', { trackProps: true, props: { data } })
  const metrics = useScopeMetrics(scope.componentId)
  const kernel = useScopeContext()
  const total: number =
    scope.renderCount + scope.lastRenderTime + scope.averageRenderTime + scope.wastedRenders
  return (
    <div data-total={total} data-mounted={metrics?.isCurrentlyMounted} data-on={kernel.isEnabled()}>
      {data}
    </div>
  )
}

export const ProfiledComponent = withScope(MyComponent, {
  name: 'MyComponent',
  trackProps: true,
  onRender: (metrics) => console.log(metrics.renderCount),
})

export const myPlugin = createPlugin({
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

export function programmatic(): string {
  const kernel = getKernel()
  const metrics = getMetrics()
  clearMetrics()
  return `${kernel.isEnabled()} ${metrics?.getAll().size} ${exportMetrics()}`
}
