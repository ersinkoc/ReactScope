/**
 * Shared helpers of the real-browser suite (see vitest.config.browser.mts for
 * the download commands).
 */
import { StrictMode, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { commands } from 'vitest/browser'
import { resetGlobalKernel } from '../../src/index'

export interface MouseStep {
  type: 'move' | 'down' | 'up'
  x: number
  y: number
}

declare module 'vitest/browser' {
  interface BrowserCommands {
    mouse(steps: MouseStep[]): Promise<void>
    colorScheme(scheme: 'light' | 'dark'): Promise<void>
    expectDownload(): Promise<void>
    takeDownload(): Promise<{ filename: string; text: string }>
  }
}

export { commands }

export interface Mounted {
  container: HTMLElement
  root: Root
  render(node: ReactNode): void
  unmount(): void
}

const mounted = new Set<Mounted>()

/** A React root in a fresh container; StrictMode unless `strict` is false. */
export function mount(node: ReactNode, { strict = true } = {}): Mounted {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const wrap = (child: ReactNode) => (strict ? <StrictMode>{child}</StrictMode> : child)
  const handle: Mounted = {
    container,
    root,
    render(next) {
      flushSync(() => root.render(wrap(next)))
    },
    unmount() {
      if (!mounted.delete(handle)) return
      root.unmount()
      container.remove()
    },
  }
  mounted.add(handle)
  handle.render(node)
  return handle
}

/** Unmounts every root `mount()` created and resets the global kernel. */
export function cleanup(): void {
  for (const handle of [...mounted]) handle.unmount()
  resetGlobalKernel()
  document.body.replaceChildren()
}

/** Keeps the main thread busy for `ms` milliseconds (a slow render). */
export function busy(ms: number): void {
  const end = performance.now() + ms
  while (performance.now() < end) {
    // spin
  }
}

export const frame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve))

export async function frames(count: number): Promise<void> {
  for (let i = 0; i < count; i++) await frame()
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

/** Center of an element in test-frame client coordinates. */
export function center(element: Element): { x: number; y: number } {
  const box = element.getBoundingClientRect()
  return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + box.height / 2) }
}

/** A trusted left click in the middle of `element`. */
export async function click(element: Element): Promise<void> {
  const { x, y } = center(element)
  await commands.mouse([
    { type: 'down', x, y },
    { type: 'up', x, y },
  ])
}

/** The dashboard's shadow root, or null while it is hidden. */
export function dashboardShadow(): ShadowRoot | null {
  return document.getElementById('reactscope-dashboard-host')?.shadowRoot ?? null
}
