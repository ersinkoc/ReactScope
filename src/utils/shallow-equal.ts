/**
 * Shallow equality check between two values.
 * Only compares first level of properties.
 */
export function shallowEqual(a: unknown, b: unknown): boolean {
  // Same reference
  if (Object.is(a, b)) {
    return true
  }

  // Handle null/undefined
  if (a == null || b == null) {
    return a === b
  }

  // Handle primitives
  if (typeof a !== 'object' || typeof b !== 'object') {
    return a === b
  }

  // Handle arrays
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return false
    }
    for (let i = 0; i < a.length; i++) {
      if (!Object.is(a[i], b[i])) {
        return false
      }
    }
    return true
  }

  // Handle array vs non-array mismatch
  if (Array.isArray(a) !== Array.isArray(b)) {
    return false
  }

  // Different kinds of object ({} vs a Map, a Date vs a plain object) are never equal
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) {
    return false
  }

  // Date, RegExp, Map and Set keep their contents outside own keys
  if (a instanceof Date) {
    return Object.is(a.getTime(), (b as Date).getTime())
  }
  if (a instanceof RegExp) {
    return a.source === (b as RegExp).source && a.flags === (b as RegExp).flags
  }
  if (a instanceof Map) {
    const mapB = b as Map<unknown, unknown>
    if (a.size !== mapB.size) {
      return false
    }
    for (const [key, value] of a) {
      if (!mapB.has(key) || !Object.is(value, mapB.get(key))) {
        return false
      }
    }
    return true
  }
  if (a instanceof Set) {
    const setB = b as Set<unknown>
    if (a.size !== setB.size) {
      return false
    }
    for (const value of a) {
      if (!setB.has(value)) {
        return false
      }
    }
    return true
  }

  // Handle objects
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)

  if (keysA.length !== keysB.length) {
    return false
  }

  const objA = a as Record<string, unknown>
  const objB = b as Record<string, unknown>

  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(objB, key) || !Object.is(objA[key], objB[key])) {
      return false
    }
  }

  return true
}
