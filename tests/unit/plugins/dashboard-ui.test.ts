import { describe, it, expect, afterEach } from 'vitest'
import { createKernel } from '../../../src/kernel/kernel'
import { createDashboardUIPlugin } from '../../../src/plugins/dashboard-ui/dashboard-ui'
import { createLifecycleTrackerPlugin } from '../../../src/plugins/lifecycle-tracker/lifecycle-tracker'
import { createRenderTrackerPlugin } from '../../../src/plugins/render-tracker/render-tracker'
import { createWastedRenderDetectorPlugin } from '../../../src/plugins/wasted-render-detector/wasted-render-detector'
import type { Kernel } from '../../../src/types'

function setup(options = {}) {
  const kernel = createKernel()
  kernel.register(createRenderTrackerPlugin())
  kernel.register(createLifecycleTrackerPlugin())
  const detector = createWastedRenderDetectorPlugin()
  kernel.register(detector)
  const dashboard = createDashboardUIPlugin(options)
  kernel.register(dashboard)
  return { kernel, dashboard, detector }
}

function mount(
  kernel: Kernel,
  id: string,
  name: string,
  parentId: string | null = null,
  duration = 1
) {
  kernel.emit({
    type: 'render',
    timestamp: Date.now(),
    componentId: id,
    componentName: name,
    duration,
    phase: 'mount',
  })
  kernel.emit({
    type: 'mount',
    timestamp: Date.now(),
    componentId: id,
    componentName: name,
    parentId,
  })
}

function shadow(): ShadowRoot {
  const host = document.getElementById('reactscope-dashboard-host')
  if (!host?.shadowRoot) throw new Error('not shown')
  return host.shadowRoot
}

const press = (init: KeyboardEventInit) =>
  document.dispatchEvent(new KeyboardEvent('keydown', init))

afterEach(() => {
  document.getElementById('reactscope-dashboard-host')?.remove()
})

describe('DashboardUIPlugin', () => {
  it('toggles with the keyboard shortcut and stops listening after uninstall', () => {
    const { kernel, dashboard } = setup()
    press({ key: 'R', ctrlKey: true, shiftKey: true })
    expect(dashboard.api.isVisible()).toBe(true)
    press({ key: 'r', ctrlKey: true, shiftKey: true })
    expect(dashboard.api.isVisible()).toBe(false)
    press({ key: 'r', ctrlKey: true })
    expect(dashboard.api.isVisible()).toBe(false)

    kernel.unregister('dashboard-ui')
    press({ key: 'r', ctrlKey: true, shiftKey: true })
    expect(dashboard.api.isVisible()).toBe(false)
  })

  it('supports a custom shortcut', () => {
    const { dashboard } = setup({ shortcut: 'alt+d' })
    press({ key: 'd', altKey: true })
    expect(dashboard.api.isVisible()).toBe(true)
  })

  it('renders nested components and filters them by search', () => {
    const { kernel, dashboard } = setup()
    mount(kernel, 'child', 'Child', 'parent')
    mount(kernel, 'parent', 'Parent')
    mount(kernel, 'other', 'Other')
    dashboard.api.show()
    const names = () => [...shadow().querySelectorAll('.tree-node-name')].map((n) => n.textContent)
    expect(names()).toEqual(['Parent', 'Child', 'Other'])

    const input = shadow().querySelector('.search-input') as HTMLInputElement
    input.value = 'chi'
    input.dispatchEvent(new Event('input'))
    expect(names()).toEqual(['Parent', 'Child'])

    // collapse the parent
    ;(shadow().querySelector('.tree-node-toggle') as HTMLElement).click()
    expect(names()).toEqual(['Parent'])
  })

  it('shows details, alerts and handles collapse/expand', () => {
    const { kernel, dashboard, detector } = setup({ theme: 'auto' })
    mount(kernel, 'slow', 'SlowList', null, 40)
    kernel.emit({
      type: 'render',
      timestamp: Date.now(),
      componentId: 'slow',
      componentName: 'SlowList',
      duration: 40,
      phase: 'update',
    })
    detector.api.markAsWasted('slow', 'props-unchanged')
    dashboard.api.show()
    expect(document.getElementById('reactscope-dashboard-host')!.getAttribute('data-theme')).toBe(
      'auto'
    )

    ;(shadow().querySelector('.tree-node-content') as HTMLElement).click()
    const details = shadow().querySelector('.details-panel')!.textContent
    expect(details).toContain('SlowList')
    expect(details).toContain('Wasted Renders1')

    const tabs = [...shadow().querySelectorAll('.dashboard-tab')] as HTMLElement[]
    tabs.find((t) => t.textContent === 'Alerts')!.click()
    const alerts = [...shadow().querySelectorAll('.alert-title')].map((a) => a.textContent)
    expect(alerts).toEqual(['SlowList is slow', 'SlowList has wasted renders'])

    dashboard.api.collapse()
    expect(dashboard.api.isCollapsed()).toBe(true)
    ;(shadow().querySelector('.dashboard-btn') as HTMLElement).click()
    expect(dashboard.api.isCollapsed()).toBe(false)

    dashboard.api.setTheme('light')
    expect(document.getElementById('reactscope-dashboard-host')!.getAttribute('data-theme')).toBe(
      'light'
    )
    dashboard.api.setPosition('top-left')
    expect((shadow().querySelector('.dashboard') as HTMLElement).style.left).toBe('16px')

    const close = [...shadow().querySelectorAll('.dashboard-btn')].at(-1) as HTMLElement
    close.click()
    expect(dashboard.api.isVisible()).toBe(false)
    expect(document.getElementById('reactscope-dashboard-host')).toBeNull()
  })

  it('renders component names as text, never as HTML', () => {
    const { kernel, dashboard } = setup()
    const evil = '<img src=x onerror="window.__xss=1">'
    mount(kernel, 'evil', evil, null, 50)
    dashboard.api.show()
    expect(shadow().querySelector('img')).toBeNull()
    expect(shadow().querySelector('.tree-node-name')!.textContent).toBe(evil)
    const tabs = [...shadow().querySelectorAll('.dashboard-tab')] as HTMLElement[]
    tabs.find((t) => t.textContent === 'Alerts')!.click()
    expect(shadow().querySelector('img')).toBeNull()
  })

  it('shows empty states', () => {
    const { dashboard } = setup()
    dashboard.api.show()
    expect(shadow().textContent).toContain('No components tracked yet')
    dashboard.api.selectComponent('missing')
    const tabs = [...shadow().querySelectorAll('.dashboard-tab')] as HTMLElement[]
    tabs.find((t) => t.textContent === 'Details')!.click()
    expect(shadow().textContent).toContain('Component not found')
    tabs.find((t) => t.textContent === 'Alerts')!.click()
    expect(shadow().textContent).toContain('No alerts')
  })

  it('drags by the header and resizes by the handles', () => {
    const { dashboard } = setup()
    dashboard.api.show()
    const panel = shadow().querySelector('.dashboard') as HTMLElement
    const header = shadow().querySelector('.dashboard-header') as HTMLElement

    header.dispatchEvent(
      new MouseEvent('mousedown', { button: 0, clientX: 10, clientY: 10, bubbles: true })
    )
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 60, clientY: 30 }))
    document.dispatchEvent(new MouseEvent('mouseup'))
    expect(panel.style.left).toMatch(/px$/)
    expect(panel.style.right).toBe('auto')

    const left = panel.style.left
    // buttons in the header do not start a drag
    const button = shadow().querySelector('.dashboard-btn') as HTMLElement
    button.dispatchEvent(
      new MouseEvent('mousedown', { button: 0, clientX: 0, clientY: 0, bubbles: true })
    )
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 500, clientY: 500 }))
    expect(panel.style.left).toBe(left)
    document.dispatchEvent(new MouseEvent('mouseup'))

    const handle = shadow().querySelector('.resize-handle-e') as HTMLElement
    handle.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 0, clientY: 0 }))
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 5000, clientY: 0 }))
    document.dispatchEvent(new MouseEvent('mouseup'))
    expect(panel.style.width).toMatch(/px$/)
  })

  it('refreshes while visible when metrics change', async () => {
    const { kernel, dashboard } = setup()
    dashboard.api.show()
    mount(kernel, 'late', 'Late')
    await new Promise((r) => setTimeout(r, 150))
    expect([...shadow().querySelectorAll('.tree-node-name')].map((n) => n.textContent)).toContain(
      'Late'
    )
    dashboard.api.focusSearch()
    expect(shadow().activeElement?.classList.contains('search-input')).toBe(true)
    dashboard.api.toggle()
    expect(dashboard.api.isVisible()).toBe(false)
  })

  it('keeps the defaults for options passed as undefined', () => {
    const { kernel, dashboard } = setup({
      shortcut: undefined,
      position: undefined,
      defaultWidth: undefined,
    })

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, shiftKey: true })
    )

    expect(dashboard.api.isVisible()).toBe(true)
    expect(shadow().querySelector<HTMLElement>('.dashboard')?.style.width).toBe('400px')
    kernel.destroy()
  })
})
