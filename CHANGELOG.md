# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- An error thrown by `ReactScopeProvider` `onReady` or by an `onRender` callback of
  `<Scope>`, `useScope()` or `withScope()` is logged with `console.error`. Before, it
  escaped from a React effect or Profiler callback and unmounted the app (or showed the
  nearest error boundary). `trackRender()` still throws the error to its caller.
- A promise returned by a `kernel.on()` handler, a plugin hook, `onReady` or `onRender`
  that rejects is logged with `console.error`, like a thrown error. Before, it was an
  unhandled promise rejection, which stops a Node process (tests, SSR) by default.

## [1.3.5] - 2026-12-04

### Fixed

- JSON exports (`jsonExporter` `exportAll()` and its timeline, `timelineRecorder`
  `exportRecording()`) keep an own `__proto__` key in recorded props or state, such as
  one in data from `JSON.parse`. Before, the serializer assigned the key, which replaced
  the copy's prototype, so the field was missing from the export.

## [1.3.4] - 2026-12-04

### Fixed

- `shallowEqual` treated every `Date`, `Map`, `Set` and `RegExp` as equal to any other one
  (and `{}` as equal to a `Map`), because it compared only own keys. A changed `Date` prop
  was therefore reported with `isDeepEqual: true` in props-change events (an "avoidable"
  change), and `checkAndMarkWasted` marked a render as wasted when a `Date` state had
  changed. Their contents are now compared, and objects of different kinds are not equal.
- `formatDuration` printed impossible values just below a unit boundary, such as
  `"1m 60s"` for 119.6 s (the dashboard's total render time), `"60.00s"`, `"1000.00ms"` and
  `"1000μs"`; it now moves to the next unit (`"2m"`, `"1m"`, `"1.00s"`, `"1.00ms"`). A whole
  minute is now written as `"1m"` even when less than half a second remains. `formatBytes`
  printed `"512.00 undefined"` for 0.5 bytes; values below 1 byte stay in bytes (`"0.50 B"`).
- Options passed explicitly as `undefined` (for example a wrapper forwarding its own optional
  prop) replaced the defaults: `createKernel({ enabled: undefined })` and
  `kernel.configure({ enabled: undefined })` disabled the kernel, so every event was dropped,
  and `createDashboardUIPlugin({ shortcut: undefined })` threw on every key press, while an
  undefined `position` made the dashboard throw when opened. Such keys now keep the default
  (or, for `configure()`, the current value).
- `throttle()` and `debounce()` with a wait (or `maxWait`) above 2^31-1 ms, such as `Infinity`,
  handed that delay to `setTimeout`, which runs it after 1 ms: `throttle(fn, Infinity)`
  re-armed its timer every millisecond and `debounce(fn, 1000, { maxWait: Infinity })` called
  `fn` after 1 ms. Long waits are now honoured (an `Infinity` wait never elapses).

## [1.3.3] - 2026-12-03

### Fixed

- `throttle()` no longer orphans its pending timer when that timer fires late (a busy main
  thread): the next call replaced the timer id without clearing it, so `cancel()` left a
  timer running. This also left a dashboard timer behind after the provider unmounted.

## [1.3.2] - 2026-12-02

### Documentation

- README examples are now tested verbatim (`tests/readme/readme-examples.test.tsx`,
  with a drift guard). The `useScope` Quick Start types its `data` prop (it did not
  compile under `strict`), and the Provider reference's `onReady={() => {}}` no
  longer declares an unused `kernel` parameter.

## [1.3.1] - 2026-12-02

### Fixed

- **Several providers**: when the provider whose kernel was global
  (`getKernel()`, `exportMetrics()`, `getMetrics()`) unmounted while another
  `ReactScopeProvider` (e.g. in a second React root) was still mounted, the
  global kernel was cleared, so `getKernel()` created a new, empty kernel. The
  most recently mounted provider that is still mounted now becomes global again.

### Added

- Real-browser test suite (`npm run test:browser`, `vitest.config.browser.mts`,
  `tests/browser`; Vitest browser mode with Playwright's Chromium): React 18's
  development build in real roots (each commit reported once under StrictMode's
  double rendering, `useScope` and `<Scope>`/`<Profiler>` durations checked
  against real render work, wasted renders, Suspense, the component tree,
  several roots), the dashboard's shadow DOM laid out in the viewport with the
  keyboard shortcut, trusted drags and resizes, typing in the search box during
  live re-renders and the `auto` theme, `maxHistorySize` under a storm of 1500
  commits, metrics subscribers throttled to 100 ms, timers, intervals,
  listeners and performance observers released on unmount, the JSON export as a
  real download and the network correlator on real Resource Timing entries. It
  runs in the `Browser tests` workflow, not in `npm run check`; locally
  `PW_CHANNEL=chrome npm run test:browser` uses an installed Chrome.

## [1.3.0] - 2026-12-02

### Added

- `PluginHooks.onConfigure(options)`: called after `kernel.configure()` with the
  kernel's new options. The built-in plugins use it to follow `maxHistorySize`
  changes.

### Fixed

- **Console reporter log level**: with `logLevel: 'warn'` (or `'info'`), slow
  renders (over 16 ms) were never logged, because render events were dropped
  whenever debug output was off. Slow renders are now reported as warnings at
  those levels, and with `groupByComponent` a component's group is printed on
  unmount even when the unmount line itself is below the log level.
- **Console reporter memory**: with `groupByComponent`, a component that stays
  mounted buffered every event until it unmounted. Each group now keeps at most
  the newest `maxHistorySize` entries; a group whose component unmounts while
  the reporter is paused is discarded.
- **`maxHistorySize`**: `0`, negative values, `NaN` and `Infinity` disabled the
  timeline and render-history limits (`0` and `NaN` let them grow without
  bound). Such values now fall back to the default of 1000, as the
  unmounted-component limit already did.
- **`maxHistorySize` changes after install**: plugins kept the limit they saw
  when installed, so `kernel.configure({ maxHistorySize })` and changing the
  provider's `options.maxHistorySize` had no effect on the timeline recorder,
  memory tracker, network correlator, props differ, wasted-render detector,
  lifecycle tracker or console-reporter groups. They now adopt the new limit
  and trim their existing buffers (and unmounted components) when it is lowered.
- **`memoryTracker.startMonitoring(intervalMs)`**: `0`, negative, `NaN` or
  `Infinity` intervals made the browser poll in a tight loop. Such values now
  use the 1000 ms default, intervals below 100 ms are raised to 100 ms (both
  with a console warning), and intervals beyond the timer limit are capped.
- **`jsonExporter.downloadJSON()`**: the link was clicked without being in the
  document and its object URL was revoked synchronously, which can drop the
  download in some browsers (Firefox). The link is now attached for the click
  and removed afterwards, and the URL is revoked after a tick.

## [1.2.0] - 2026-12-02

### Added

- `typesVersions` for TypeScript projects with `moduleResolution: "node"`
  (node10), which ignores `exports`: the ten `@oxog/reactscope/plugins/*`
  subpaths now resolve to their type declarations there.

### Changed

- `@types/react` (`>=17.0.0`) is declared as an optional peer dependency: the
  type declarations import `react`, so TypeScript users need it. npm does not
  install optional peers; the runtime is unchanged.
- Tooling: adopted oxog-standard (ESLint 10 with typescript-eslint type-checked
  rules, TypeScript 5.9, tsup 8.5, publint and Are The Types Wrong in
  `test:package`, managed CI and tag-triggered npm Trusted Publishing). Lint
  fixes in the sources only remove redundant type assertions and turn type-only
  imports into `import type`; the built JavaScript and declarations are
  unchanged.

## [1.1.0] - 2026-11-30

### Fixed

- **SSR**: `renderToString` with `createDashboardUIPlugin()` in the provider threw
  `document is not defined`. The dashboard (and every plugin) is now inert on the
  server, and a server render no longer replaces the global kernel.
- **React 17 + native ESM**: the ESM build imported `react/jsx-runtime`, which Node
  cannot resolve for React 17 (`ERR_MODULE_NOT_FOUND`). The build no longer uses the
  JSX runtime.
- **Provider unmount**: plugins were never uninstalled, so the dashboard overlay, its
  keyboard listener, memory-tracker intervals and network observers outlived the
  provider. They are now torn down on unmount.
- **StrictMode**: the simulated unmount/remount marked `<Scope>` and `withScope`
  components as unmounted (and removed them from the dashboard tree) while they were
  mounted, and counted `useScope` mounts twice. Opening the dashboard from `onReady`
  now also survives StrictMode.
- **useScope** re-rendered every profiled component a second time to deliver its own
  metrics (doubling render work) and measured idle-callback delay instead of render
  time. Renders are now reported once per commit, timed from render to commit, and
  the handle reads metrics live without extra renders. Pending work is not run after
  unmount.
- **Wasted render detection** was a stub that never detected anything. `withScope`
  components re-rendered with identical props are now recorded as wasted renders.
- **Dashboard**: only the first tracked component appeared in the tree; nested
  components were never nested; every refresh added document `mousemove`/`mouseup`
  listeners; the first render removed the resize handles; typing in the search box
  lost focus after each key; the `theme` option was ignored. All fixed (light and
  `auto` themes added).
- **JSON export** threw `Converting circular structure to JSON` when tracked props
  contained React elements or circular objects, and grew quadratically with the
  number of renders (every timeline entry copied the full render history).
  `exportMetrics()` returned `'{}'` with the default provider (README example); it
  now exports without a registered `json-exporter` plugin.
- **Network correlator** missed renders that happened after the request entry was
  observed (the common order). It no longer reports a made-up HTTP 200 status: the
  status comes from `responseStatus` where available, otherwise 0.
- **Metrics hooks**: a component using `useAllScopeMetrics`/`useScopeSummary`/
  `useScopeMetrics` inside the `<Scope>` it observes looped until React's update depth
  limit. Updates are now delivered asynchronously, at most every 100 ms.
- **Memory**: metrics of unmounted components were kept forever. At most
  `maxHistorySize` unmounted components (and their plugin data) are kept.
- `withScope` on an anonymous component produced the display name `withScope()`.
- README dashboard example did not type-check (`api` is `unknown`); it now uses
  `getPlugin<DashboardUIPlugin>()`.

### Added

- Component tree: `<Scope>` and `withScope` children are nested under their parent;
  `useScope` components are attached to the enclosing scope.
- `useScope(name, { trackProps: true, props })` reports changed props.
- `SerializableTree.roots` in exports lists every top-level component.
- `./package.json` export, `engines` (`node >= 18`).

### Changed

- `mount`/`unmount` events of `useScope`, `<Scope>` and `withScope` are emitted from
  layout effects; `unmount` is delivered right after the commit (a microtask later)
  so StrictMode's simulated unmount can be told apart from a real one.
- `useScopeMetrics`, `useAllScopeMetrics` and `useScopeSummary` refresh at most every
  100 ms instead of synchronously on every metrics update.
- `react-dom` is now an optional peer dependency (the package does not import it).
- Timeline entries of `metrics-update` events no longer include `renderHistory`.
- The `wasted-render-detector` plugin no longer has (no-op) `hooks`.

### Deprecated

- `options.trackAllComponents`, `trackState` (everywhere) and `<Scope trackProps>`
  have never had an effect and are now documented as such.

## [1.0.0] - 2024-01-15

### Added

#### Core
- Micro-kernel architecture with event-driven plugin system
- Centralized metrics store with component tree management
- Type-safe event bus with pub/sub pattern
- Plugin registry with lifecycle management

#### Plugins
- **render-tracker**: Track render count, duration, and history
- **props-differ**: Deep props comparison and change tracking
- **wasted-render-detector**: Detect unnecessary re-renders
- **lifecycle-tracker**: Track mount/unmount events and component lifetime
- **console-reporter**: Configurable console logging
- **json-exporter**: Export metrics as JSON for CI/CD
- **timeline-recorder**: Record events for playback and analysis
- **memory-tracker**: Monitor memory usage (Chrome)
- **network-correlator**: Correlate renders with network requests
- **dashboard-ui**: Visual overlay panel with Shadow DOM isolation

#### React Integration
- `ReactScopeProvider` - Context provider with plugin initialization
- `useScope` - Hook for component profiling
- `useScopeMetrics` - Read-only metrics hook
- `useScopeContext` - Direct kernel access
- `Scope` - Wrapper component using React Profiler API
- `withScope` - Higher-order component for profiling

#### Dashboard Features
- Component tree visualization
- Real-time metrics display
- Wasted render warnings
- Slow render alerts
- Search and filter components
- Draggable and resizable panel
- Keyboard shortcut (Ctrl+Shift+R)
- Shadow DOM style isolation

#### Utilities
- `deepEqual` - Deep equality comparison
- `shallowEqual` - Shallow equality comparison
- `uid` - Unique ID generation
- `throttle` - Throttle function execution
- `debounce` - Debounce function execution
- Format utilities for duration, bytes, numbers, percentages

### Technical Details
- Zero runtime dependencies
- TypeScript strict mode
- ESM and CommonJS builds
- Tree-shakeable exports
- React 17+ support
- Concurrent Mode compatible

[1.3.5]: https://github.com/ersinkoc/ReactScope/releases/tag/v1.3.5
[1.3.4]: https://github.com/ersinkoc/ReactScope/releases/tag/v1.3.4
[1.3.3]: https://github.com/ersinkoc/ReactScope/releases/tag/v1.3.3
[1.3.2]: https://github.com/ersinkoc/ReactScope/releases/tag/v1.3.2
[1.3.1]: https://github.com/ersinkoc/ReactScope/releases/tag/v1.3.1
[1.3.0]: https://github.com/ersinkoc/ReactScope/releases/tag/v1.3.0
[1.2.0]: https://github.com/ersinkoc/ReactScope/releases/tag/v1.2.0
[1.1.0]: https://github.com/ersinkoc/ReactScope/releases/tag/v1.1.0
[1.0.0]: https://github.com/ersinkoc/ReactScope/releases/tag/v1.0.0
