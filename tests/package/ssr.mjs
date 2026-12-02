// Smoke test against the installed package (ESM), run by scripts/check-package.mjs.
// Proves the package is SSR-safe: importing every entry and rendering on the
// server in plain Node (no window/document) works and touches no DOM.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import React from 'react'
import { renderToString } from 'react-dom/server'
import * as root from '@oxog/reactscope'
import { RenderTrackerPlugin } from '@oxog/reactscope/plugins/render-tracker'
import { DashboardUIPlugin, createDashboardUIPlugin } from '@oxog/reactscope/plugins/dashboard-ui'
import { createMemoryTrackerPlugin } from '@oxog/reactscope/plugins/memory-tracker'
import { createNetworkCorrelatorPlugin } from '@oxog/reactscope/plugins/network-correlator'

assert.equal(typeof globalThis.window, 'undefined')
assert.equal(typeof globalThis.document, 'undefined')

// Subpath entries share one copy of the code (tsup splitting)
assert.equal(root.RenderTrackerPlugin, RenderTrackerPlugin)
assert.equal(root.DashboardUIPlugin, DashboardUIPlugin)

const { ReactScopeProvider, Scope, useScope, withScope, getKernel, resetGlobalKernel } = root

function Counter({ start }) {
  const scope = useScope('Counter', { trackProps: true, props: { start } })
  return React.createElement('span', null, `${start}:${scope.renderCount}`)
}
const Wrapped = withScope(({ label }) => React.createElement('i', null, label), { name: 'Wrapped' })

resetGlobalKernel()
const globalBefore = getKernel()
const html = renderToString(
  React.createElement(
    ReactScopeProvider,
    {
      plugins: [
        createDashboardUIPlugin(),
        createMemoryTrackerPlugin(),
        createNetworkCorrelatorPlugin(),
      ],
    },
    React.createElement(
      Scope,
      { name: 'Page' },
      React.createElement(Counter, { start: 1 }),
      React.createElement(Wrapped, { label: 'x' })
    )
  )
)
assert.equal(html, '<span>1:0</span><i>x</i>')
// A server render does not replace the global kernel
assert.equal(getKernel(), globalBefore)

// The build must not import `react/jsx-runtime` (unresolvable from ESM with React 17)
const require = createRequire(import.meta.url)
const dist = dirname(require.resolve('@oxog/reactscope'))
const files = readdirSync(dist, { recursive: true }).filter((f) => /\.(c?js)$/.test(f))
for (const file of files) {
  assert.ok(
    !readFileSync(join(dist, file), 'utf8').includes('jsx-runtime'),
    `${file} imports jsx-runtime`
  )
}

console.log('ESM SSR smoke ok')
