// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import {
  ReactScopeProvider,
  Scope,
  useScope,
  withScope,
  createDashboardUIPlugin,
  createMemoryTrackerPlugin,
  createNetworkCorrelatorPlugin,
  getKernel,
  resetGlobalKernel,
} from '../../src'

describe('SSR', () => {
  it('has no DOM globals in this environment', () => {
    expect(typeof window).toBe('undefined')
    expect(typeof document).toBe('undefined')
  })

  it('renders the provider, hooks, Scope and withScope with every plugin', () => {
    function C() {
      const scope = useScope('C')
      return <p>renders {scope.renderCount}</p>
    }
    const W = withScope(function W({ x }: { x: number }) {
      return <i>{x}</i>
    })
    const html = renderToString(
      <ReactScopeProvider
        plugins={[
          createDashboardUIPlugin(),
          createMemoryTrackerPlugin(),
          createNetworkCorrelatorPlugin(),
        ]}
      >
        <Scope name="S">
          <C />
          <W x={1} />
        </Scope>
      </ReactScopeProvider>
    )
    expect(html).toContain('renders <!-- -->0')
    expect(html).toContain('<i>1</i>')
  })

  it('does not leak a request-scoped kernel into the global kernel', () => {
    resetGlobalKernel()
    const before = getKernel()
    renderToString(
      <ReactScopeProvider>
        <span />
      </ReactScopeProvider>
    )
    expect(getKernel()).toBe(before)
  })
})
