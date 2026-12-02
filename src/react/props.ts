import type { PropsDiff } from '../types'
import { shallowEqual } from '../utils/shallow-equal'

/**
 * Compare two props objects key by key (added, removed and changed keys).
 *
 * `isDeepEqual` is true when a changed value is equal one level deep (e.g. a new
 * object or array with the same items) — the typical cause of avoidable renders.
 */
export function diffProps(
  prev: Record<string, unknown>,
  next: Record<string, unknown>
): PropsDiff[] {
  const changes: PropsDiff[] = []
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)])

  for (const key of keys) {
    const prevValue = prev[key]
    const nextValue = next[key]
    if (!Object.is(prevValue, nextValue)) {
      changes.push({
        key,
        prev: prevValue,
        next: nextValue,
        isDeepEqual: shallowEqual(prevValue, nextValue),
      })
    }
  }

  return changes
}
