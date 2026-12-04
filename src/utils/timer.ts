/**
 * The longest delay setTimeout honours. Longer delays (including Infinity) are
 * clamped to 1 ms by Node and browsers, so timers are capped here and re-armed
 * by their callbacks when the wait is not over yet.
 */
export const MAX_TIMER_DELAY_MS = 2147483647

export function timerDelay(ms: number): number {
  return Math.min(ms, MAX_TIMER_DELAY_MS)
}
