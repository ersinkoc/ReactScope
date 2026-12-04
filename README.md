# ReactScope

**Zero-dependency React performance profiler with micro-kernel plugin architecture.**

[![npm version](https://img.shields.io/npm/v/@oxog/reactscope.svg)](https://www.npmjs.com/package/@oxog/reactscope)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue.svg)](https://www.typescriptlang.org/)

Track renders, detect wasted updates, monitor memory, and optimize your React applications with a powerful micro-kernel plugin architecture.

## Features

- **Zero Dependencies** - No runtime dependencies, everything implemented from scratch
- **Render Tracking** - Track every render with precise timing and phase detection
- **Wasted Render Detection** - `withScope` components that re-render with identical props are flagged automatically
- **Props Diffing** - Deep comparison of props between renders
- **Memory Monitoring** - Track heap usage and detect potential memory leaks
- **Network Correlation** - Correlate network requests with component renders
- **Visual Dashboard** - Real-time component tree with Shadow DOM isolation, dark/light/auto themes
- **SSR & StrictMode safe** - Renders on the server without touching the DOM; StrictMode's double effects are not counted twice
- **Plugin Architecture** - Extensible micro-kernel design
- **TypeScript First** - Full type safety with strict mode
- **Tree Shakeable** - Only include what you use

## Installation

```bash
npm install @oxog/reactscope
```

```bash
yarn add @oxog/reactscope
```

```bash
pnpm add @oxog/reactscope
```

## Quick Start

### 1. Wrap your app with the Provider

```tsx
import { ReactScopeProvider } from '@oxog/reactscope'

function App() {
  return (
    <ReactScopeProvider>
      <YourApp />
    </ReactScopeProvider>
  )
}
```

### 2. Use the useScope hook to track components

```tsx
import { useScope } from '@oxog/reactscope'

function MyComponent({ data }: { data: string }) {
  const scope = useScope('MyComponent')

  // Access metrics (read live; includes all previously committed renders)
  console.log('Renders:', scope.renderCount)
  console.log('Avg time:', scope.averageRenderTime)

  return <div>{data}</div>
}
```

### 3. Or wrap components with the Scope component

```tsx
import { Scope } from '@oxog/reactscope'

function App() {
  return (
    <Scope name="ExpensiveList">
      <ExpensiveList items={items} />
    </Scope>
  )
}
```

### 4. Enable the Dashboard

```tsx
import { ReactScopeProvider, createDashboardUIPlugin, type DashboardUIPlugin } from '@oxog/reactscope'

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
```

## API Reference

### Provider

```tsx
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
```

The provider registers the core plugins (`render-tracker`, `props-differ`,
`wasted-render-detector`, `lifecycle-tracker`) plus `plugins`, which is read once on
mount. Plugins are uninstalled when the provider unmounts (the dashboard overlay is
removed, timers and observers stop). While mounted, its kernel is the global kernel
returned by `getKernel()`. With several providers mounted (e.g. in separate React
roots), the most recently mounted one is global; when it unmounts, the newest
provider still mounted takes over.

### Hooks

```tsx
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
```

`useScope` reports every committed render once; the duration is the time from the
hook call to the commit of the component's subtree. The handle reads metrics live and
never re-renders the component by itself.

### HOC

```tsx
import { withScope } from '@oxog/reactscope'

const ProfiledComponent = withScope(MyComponent, {
  name: 'MyComponent',
  trackProps: true,
  onRender: (metrics) => console.log(metrics),
})
```

A `withScope` component that re-renders with props identical (`Object.is`) to the
previous render is recorded as a wasted render: `React.memo` would have skipped it.
`<Scope>` and `withScope` nest: components inside them appear as children in the
dashboard tree and in `exportMetrics()`.

## Plugins

ReactScope comes with 10 built-in plugins:

| Plugin | Description |
|--------|-------------|
| `render-tracker` | Tracks render count and duration |
| `props-differ` | Analyzes props changes between renders |
| `wasted-render-detector` | Detects unnecessary re-renders |
| `lifecycle-tracker` | Tracks mount/unmount events |
| `console-reporter` | Logs profiling data to console |
| `json-exporter` | Exports metrics as JSON |
| `timeline-recorder` | Records events for playback |
| `memory-tracker` | Monitors memory usage |
| `network-correlator` | Correlates renders with network requests (Resource Timing: URL, timing, size; status where the browser exposes it, otherwise 0) |
| `dashboard-ui` | Visual overlay panel |

### Creating Custom Plugins

```tsx
import { createPlugin } from '@oxog/reactscope'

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
```

Errors thrown by plugin hooks, `kernel.on()` handlers, `onReady` and `onRender`
callbacks (or a promise they return that rejects) are logged with `console.error`
and a `[ReactScope]` prefix; they don't unmount your app or stop the other plugins.
`trackRender()` from `useScope` is the exception: it rethrows the `onRender` error to
its caller.

## Programmatic API

```tsx
import { getKernel, getMetrics, exportMetrics, clearMetrics } from '@oxog/reactscope'

// Access global kernel
const kernel = getKernel()

// Get metrics store
const metrics = getMetrics()

// Export as JSON
const json = exportMetrics()

// Clear all data
clearMetrics()
```

## SSR, StrictMode and production builds

- Importing the package and rendering on the server (`renderToString`, streaming) does
  not touch `window` or `document`, even with the dashboard plugin configured.
- StrictMode's simulated unmount/remount in development is not reported as a real
  unmount, and mounts are not counted twice.
- React only calls `<Profiler>` callbacks in development and profiling builds, so in a
  production build `<Scope>` reports mounts/unmounts but no renders. `useScope` and
  `withScope` keep working. ReactScope does not strip itself from production builds:
  render it conditionally (e.g. `enabled={process.env.NODE_ENV !== 'production'}`)
  if you do not want it there.

## Browser Support

- Chrome 80+
- Firefox 75+
- Safari 14+
- Edge 80+

## Performance

ReactScope is designed to have minimal impact on your application:

- Profiled components are never re-rendered to deliver their own metrics
- Metrics hooks and the dashboard refresh at most every 100 ms
- Every history buffer is bounded by `maxHistorySize`, including the number of
  unmounted components kept
- Supports sampling rate for high-frequency renders

## License

MIT

## Links

- [Documentation](https://reactscope.oxog.dev)
- [GitHub Repository](https://github.com/ersinkoc/ReactScope)
