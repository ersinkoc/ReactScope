// Runs the README examples in a browser-like environment (happy-dom) against the
// installed package and the latest React the peer range resolves to.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// happy-dom is a dev dependency of this repo, not of the scratch project the archive
// is installed into: resolve it from the repo root (OXOG_PACKAGE_ROOT, set by
// scripts/check-package.mjs).
if (!process.env.OXOG_PACKAGE_ROOT)
  throw new Error('OXOG_PACKAGE_ROOT is not set (run through scripts/check-package.mjs)')
const fromRoot = createRequire(join(process.env.OXOG_PACKAGE_ROOT, 'package.json'))
const { Window } = await import(pathToFileURL(fromRoot.resolve('happy-dom')).href)

const window = new Window({ url: 'http://localhost/' })
for (const key of Object.getOwnPropertyNames(window)) {
  if (key in globalThis || key.startsWith('_')) continue
  Object.defineProperty(globalThis, key, { value: window[key], configurable: true, writable: true })
}
for (const key of ['window', 'document', 'navigator', 'Event', 'KeyboardEvent', 'MouseEvent']) {
  Object.defineProperty(globalThis, key, {
    value: key === 'window' ? window : window[key],
    configurable: true,
    writable: true,
  })
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

// Load React and the package only after the DOM globals exist.
const React = (await import('react')).default
const { createRoot } = await import('react-dom/client')
const act = React.act ?? (await import('react-dom/test-utils')).act
const {
  ReactScopeProvider,
  useScope,
  Scope,
  withScope,
  createPlugin,
  createDashboardUIPlugin,
  getKernel,
  getMetrics,
  exportMetrics,
  clearMetrics,
} = await import('@oxog/reactscope')

const h = React.createElement
const tick = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)))

// README: custom plugin
const seen = []
const myPlugin = createPlugin({
  name: 'my-plugin',
  version: '1.0.0',
  hooks: {
    onRender: (event) => seen.push(`${event.componentName} rendered in ${event.duration}ms`),
  },
  api: { customMethod: () => 'custom data' },
})

// README: useScope, Scope, withScope, dashboard opened from onReady, in StrictMode
const logged = []
function MyComponent({ data }) {
  const scope = useScope('MyComponent')
  logged.push(scope.renderCount)
  return h('div', null, data)
}
function ExpensiveList({ items }) {
  return h(
    'ul',
    null,
    items.map((i) => h('li', { key: i }, i))
  )
}
function Base({ text }) {
  return h('p', null, text)
}
const onRenderCalls = []
const ProfiledComponent = withScope(Base, {
  name: 'MyComponent2',
  trackProps: true,
  onRender: (metrics) => onRenderCalls.push(metrics.renderCount),
})

let setData
function App() {
  const [data, set] = React.useState('a')
  setData = set
  return h(
    Scope,
    { name: 'ExpensiveList' },
    h(MyComponent, { data }),
    h(ExpensiveList, { items: ['x', 'y'] }),
    h(ProfiledComponent, { text: 'same' })
  )
}

const container = document.createElement('div')
document.body.appendChild(container)
const root = createRoot(container)
await act(async () => {
  root.render(
    h(
      React.StrictMode,
      null,
      h(
        ReactScopeProvider,
        {
          plugins: [createDashboardUIPlugin(), myPlugin],
          onReady: (kernel) => {
            kernel.getPlugin('dashboard-ui')?.api.show()
          },
        },
        h(App)
      )
    )
  )
})
await tick()
await act(async () => setData('b'))
await act(async () => setData('c'))
await tick()

assert.equal(container.querySelector('div').textContent, 'c')

const kernel = getKernel()
assert.equal(getMetrics(), kernel.getMetrics())
const byName = (name) =>
  [...kernel.getMetrics().getAll().values()].find((m) => m.componentName === name)

const my = byName('MyComponent')
assert.equal(my.renderCount, 3, 'MyComponent: 1 mount + 2 updates')
assert.equal(my.mountCount, 1, 'StrictMode does not double-count mounts')
assert.equal(my.isCurrentlyMounted, true)
assert.equal(logged.at(-1), 2, 'renderCount read during render includes previous commits')

const profiled = byName('MyComponent2')
assert.equal(profiled.wastedRenderCount, 2, 'withScope re-rendered twice with identical props')
assert.equal(onRenderCalls.at(-1), 3)
assert.equal(byName('ExpensiveList').isCurrentlyMounted, true)
assert.equal(profiled.parentId, byName('ExpensiveList').componentId)

assert.ok(seen.some((line) => line.startsWith('MyComponent rendered in')))
assert.equal(kernel.getPlugin('my-plugin').api.customMethod(), 'custom data')

// Dashboard: visible, nested tree, escaped names
const host = document.getElementById('reactscope-dashboard-host')
assert.ok(host?.shadowRoot, 'dashboard is shown')
kernel.getPlugin('dashboard-ui').api.refresh()
const names = [...host.shadowRoot.querySelectorAll('.tree-node-name')].map((n) => n.textContent)
assert.deepEqual(names, ['ExpensiveList', 'MyComponent', 'MyComponent2'])

// Programmatic API
const json = JSON.parse(exportMetrics())
assert.equal(json.components.length, 3)
assert.equal(json.tree.roots[0].name, 'ExpensiveList')
clearMetrics()
assert.equal(kernel.getMetrics().getAll().size, 0)

// Unmounting the provider removes the dashboard and uninstalls plugins
await act(async () => root.unmount())
await tick()
assert.equal(document.getElementById('reactscope-dashboard-host'), null)
assert.equal(kernel.getPlugins().length, 0)

console.log(`README examples ok (React ${React.version})`)
await window.happyDOM.close()
