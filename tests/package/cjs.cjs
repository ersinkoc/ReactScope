// CommonJS smoke test against the installed package.
const assert = require('node:assert/strict')
const React = require('react')
const { renderToString } = require('react-dom/server')
const root = require('@oxog/reactscope')
const { RenderTrackerPlugin } = require('@oxog/reactscope/plugins/render-tracker')
const { createJSONExporterPlugin } = require('@oxog/reactscope/plugins/json-exporter')

assert.equal(root.RenderTrackerPlugin, RenderTrackerPlugin)

const { ReactScopeProvider, Scope, createKernel, createRenderTrackerPlugin } = root
const html = renderToString(
  React.createElement(
    ReactScopeProvider,
    null,
    React.createElement(Scope, { name: 'S' }, React.createElement('p', null, 'hi'))
  )
)
assert.equal(html, '<p>hi</p>')

const kernel = createKernel()
kernel.register(createRenderTrackerPlugin())
const exporter = createJSONExporterPlugin()
kernel.register(exporter)
kernel.emit({
  type: 'render',
  timestamp: Date.now(),
  componentId: 'c',
  componentName: 'C',
  duration: 3,
  phase: 'mount',
})
const cyclic = {}
cyclic.self = cyclic
kernel.emit({
  type: 'props-change',
  timestamp: Date.now(),
  componentId: 'c',
  componentName: 'C',
  changes: [{ key: 'x', prev: cyclic, next: 1, isDeepEqual: false }],
})
const exported = JSON.parse(exporter.api.exportAll())
assert.equal(exported.components[0].metrics.renderCount, 1)
console.log('CJS smoke ok')
