import React from 'react'
import ReactDOM from 'react-dom/client'
import {
  ReactScopeProvider,
  createDashboardUIPlugin,
  createConsoleReporterPlugin,
  createJSONExporterPlugin,
  type JSONExporterPlugin,
} from '@oxog/reactscope'
import App from './App'
import './index.css'

// Create plugins
// The dashboard starts hidden; the shortcut toggles it.
const dashboardPlugin = createDashboardUIPlugin({
  position: 'bottom-right',
  shortcut: 'ctrl+shift+r',
  theme: 'auto',
})

// Only log significant events: at 'warn' level, renders slower than 16ms are
// reported and routine renders, mounts and unmounts are not.
const consolePlugin = createConsoleReporterPlugin({
  logLevel: 'warn',
  includeTimestamp: true,
})

// Exports metrics, the component tree and the timeline as JSON.
const jsonExporter = createJSONExporterPlugin()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ReactScopeProvider
      plugins={[dashboardPlugin, consolePlugin, jsonExporter]}
      options={{
        sampleRate: 1,
        maxHistorySize: 500,
      }}
      onReady={(kernel) => {
        console.log('ReactScope ready with plugins:', kernel.getPlugins().map(p => p.name))

        // Expose export function globally for debugging
        ;(window as unknown as Record<string, unknown>).__exportMetrics = () => {
          const exporter = kernel.getPlugin<JSONExporterPlugin>('json-exporter')
          return exporter ? exporter.api.exportAll() : null
        }
      }}
    >
      <App />
    </ReactScopeProvider>
  </React.StrictMode>
)
