/**
 * The dashboard overlay in Chromium: its shadow DOM laid out in the viewport,
 * the keyboard shortcut, trusted mouse drags and resizes, typing into the search
 * box while live metrics re-render the panel, the color scheme of the `auto`
 * theme, and teardown with the provider. Run with `npm run test:browser`.
 */
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
  ReactScopeProvider,
  createDashboardUIPlugin,
  useScope,
  type DashboardOptions,
  type Kernel,
} from '../../src/index'
import { cleanup, click, commands, dashboardShadow, frames, mount, sleep } from './harness'

afterEach(async () => {
  cleanup()
  await commands.colorScheme('light')
})

function Item({ name }: { name: string }) {
  useScope(name)
  return <li>{name}</li>
}

let bump: () => void = () => {}
function App() {
  const [count, setCount] = useState(0)
  bump = () => setCount((n) => n + 1)
  return (
    <ul data-count={count}>
      <Item name="Header" />
      <Item name="ListRow" />
      <Item name="Footer" />
    </ul>
  )
}

function render(options: DashboardOptions = {}) {
  const plugin = createDashboardUIPlugin(options)
  let kernel: Kernel | null = null
  const mounted = mount(
    <ReactScopeProvider plugins={[plugin]} onReady={(k) => (kernel = k)}>
      <App />
    </ReactScopeProvider>
  )
  return { plugin, kernel: () => kernel!, ...mounted }
}

function panel(): HTMLElement {
  const element = dashboardShadow()?.querySelector<HTMLElement>('.dashboard')
  if (!element) throw new Error('The dashboard is not shown')
  return element
}

const query = <T extends Element = HTMLElement>(selector: string): T => {
  const element = dashboardShadow()?.querySelector<T>(selector)
  if (!element) throw new Error(`No ${selector} in the dashboard`)
  return element
}

const treeNames = () =>
  [...(dashboardShadow()?.querySelectorAll('.tree-node-name') ?? [])].map((el) => el.textContent)

describe('dashboard overlay', () => {
  test('Ctrl+Shift+R toggles a panel laid out inside the viewport corner', async () => {
    render()
    expect(dashboardShadow()).toBeNull()

    await userEvent.keyboard('{Control>}{Shift>}R{/Shift}{/Control}')
    const box = panel().getBoundingClientRect()
    expect(box.width).toBe(400)
    expect(box.height).toBe(500)
    expect(box.right).toBe(window.innerWidth - 16)
    expect(box.bottom).toBe(window.innerHeight - 16)
    // The host does not block the page; the panel itself takes pointer input.
    expect(document.elementFromPoint(5, 5)).not.toBe(
      document.getElementById('reactscope-dashboard-host')
    )
    expect(document.elementFromPoint(box.left + 10, box.top + 10)).toBe(
      document.getElementById('reactscope-dashboard-host')
    )
    expect(treeNames()).toEqual(['Header', 'ListRow', 'Footer'])

    await userEvent.keyboard('{Control>}{Shift>}R{/Shift}{/Control}')
    expect(dashboardShadow()).toBeNull()
  })

  test('the header drags the panel and the corner handle resizes it (trusted mouse input)', async () => {
    const { plugin } = render({ position: 'top-left' })
    plugin.api.show()
    const before = panel().getBoundingClientRect()
    expect([before.left, before.top]).toEqual([16, 16])

    const title = query('.dashboard-title')
    const start = { x: before.left + 40, y: title.getBoundingClientRect().top + 5 }
    await commands.mouse([
      { type: 'down', ...start },
      { type: 'move', x: start.x + 120, y: start.y + 60 },
      { type: 'up', x: start.x + 200, y: start.y + 90 },
    ])
    const moved = panel().getBoundingClientRect()
    expect([moved.left, moved.top]).toEqual([before.left + 200, before.top + 90])
    expect([moved.width, moved.height]).toEqual([400, 500])

    const corner = query('.resize-handle-se').getBoundingClientRect()
    const grip = { x: Math.round(corner.left + 4), y: Math.round(corner.top + 4) }
    await commands.mouse([
      { type: 'down', ...grip },
      { type: 'move', x: grip.x + 50, y: grip.y + 40 },
      { type: 'up', x: grip.x + 100, y: grip.y + 60 },
    ])
    const resized = panel().getBoundingClientRect()
    // Resizing does not move the panel; the header drag handler ignored it.
    expect([resized.left, resized.top]).toEqual([moved.left, moved.top])
    expect([resized.width, resized.height]).toEqual([500, 560])

    // A click on a header button does not start a drag.
    const collapse = query('button[title="Collapse"]')
    await click(collapse)
    expect(panel().classList.contains('collapsed')).toBe(true)
    expect(panel().getBoundingClientRect().left).toBe(moved.left)
    await commands.mouse([{ type: 'move', x: 5, y: 5 }])
    expect(panel().getBoundingClientRect().left).toBe(moved.left)
  })

  test('typing in the search box survives live re-renders of the panel', async () => {
    const { plugin } = render()
    plugin.api.show()
    await click(query('.search-input'))
    await userEvent.keyboard('row')

    const input = () => query<HTMLInputElement>('.search-input')
    expect(input().value).toBe('row')
    expect(dashboardShadow()!.activeElement).toBe(input())
    expect(treeNames()).toEqual(['ListRow'])

    // Move the caret into the middle, then let metrics updates re-render the panel.
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    const replaced = input()
    for (let i = 0; i < 5; i++) {
      flushSync(bump)
      await sleep(30)
    }
    await sleep(150)
    expect(input()).not.toBe(replaced)
    expect(dashboardShadow()!.activeElement).toBe(input())
    expect([input().selectionStart, input().selectionEnd]).toEqual([1, 1])

    await userEvent.keyboard('X')
    expect(input().value).toBe('rXow')
    await userEvent.keyboard('{Backspace}')
    expect(input().value).toBe('row')
    expect(
      dashboardShadow()!.querySelector('.tree-node-metrics .renders')?.textContent,
      'live render count of ListRow'
    ).toBe('6')
  })

  test('clicking a component opens its details; the close button removes the overlay', async () => {
    const { plugin } = render()
    plugin.api.show()
    const footer = [...dashboardShadow()!.querySelectorAll('.tree-node-content')].find(
      (el) => el.querySelector('.tree-node-name')?.textContent === 'Footer'
    )!
    await click(footer)
    const details = [...dashboardShadow()!.querySelectorAll('.details-row')].map((row) =>
      [...row.children].map((cell) => cell.textContent)
    )
    expect(details).toContainEqual(['Name', 'Footer'])
    expect(details).toContainEqual(['Count', '1'])

    await click(query('button[title="Close"]'))
    expect(document.getElementById('reactscope-dashboard-host')).toBeNull()
    expect(plugin.api.isVisible()).toBe(false)
  })

  test('the auto theme follows the system color scheme', async () => {
    const { plugin } = render({ theme: 'auto' })
    plugin.api.show()
    const background = () => getComputedStyle(panel()).backgroundColor

    await commands.colorScheme('dark')
    await frames(2)
    const dark = background()
    await commands.colorScheme('light')
    await frames(2)
    const light = background()
    expect(dark).not.toBe(light)

    plugin.api.setTheme('dark')
    expect(background()).toBe(dark)
    plugin.api.setTheme('light')
    await commands.colorScheme('dark')
    await frames(2)
    expect(background()).toBe(light)
  })

  test('unmounting the provider removes the overlay and the shortcut', async () => {
    const { plugin, unmount } = render()
    plugin.api.show()
    expect(dashboardShadow()).not.toBeNull()
    unmount()
    await sleep(0)
    expect(document.getElementById('reactscope-dashboard-host')).toBeNull()

    await userEvent.keyboard('{Control>}{Shift>}R{/Shift}{/Control}')
    expect(document.getElementById('reactscope-dashboard-host')).toBeNull()
  })
})
