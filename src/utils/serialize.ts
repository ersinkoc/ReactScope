const MAX_DEPTH = 12

function describeFunction(fn: unknown): string {
  const name = (fn as { name?: string }).name
  return name ? `[Function ${name}]` : '[Function]'
}

function isReactElement(value: object): boolean {
  const tag = (value as { $$typeof?: unknown }).$$typeof
  return typeof tag === 'symbol' && String(tag.description).startsWith('react.')
}

function describeElementType(type: unknown): string {
  if (typeof type === 'string') return type
  if (typeof type === 'function') {
    const fn = type as { displayName?: string; name?: string }
    return fn.displayName || fn.name || 'Anonymous'
  }
  if (type && typeof type === 'object') {
    const obj = type as { displayName?: string }
    return obj.displayName || 'Component'
  }
  return 'Unknown'
}

function isDomNode(value: object): value is { nodeType: number; nodeName: string } {
  const node = value as { nodeType?: unknown; nodeName?: unknown }
  return typeof node.nodeType === 'number' && typeof node.nodeName === 'string'
}

/**
 * Convert any value (props, state, event payloads) into plain JSON-safe data.
 *
 * Handles circular references, React elements (whose `_owner` points into the
 * fiber tree), DOM nodes, functions, symbols, BigInt, Map/Set/Date/Error and very
 * deep structures, so exporting never throws.
 */
export function toSerializable(value: unknown, depth = 0, ancestors: object[] = []): unknown {
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return value
    case 'number':
      return Number.isFinite(value) ? value : String(value)
    case 'bigint':
      return `${value.toString()}n`
    case 'undefined':
      return undefined
    case 'symbol':
      return value.toString()
    case 'function':
      return describeFunction(value)
  }

  if (value === null) return null
  const obj = value as object

  if (ancestors.includes(obj)) return '[Circular]'
  if (isReactElement(obj)) {
    return `[ReactElement <${describeElementType((obj as { type?: unknown }).type)}>]`
  }
  if (isDomNode(obj)) return `[Node ${obj.nodeName}]`
  if (obj instanceof Date) return Number.isNaN(obj.getTime()) ? 'Invalid Date' : obj.toISOString()
  if (obj instanceof RegExp) return obj.toString()
  if (obj instanceof Error) return { name: obj.name, message: obj.message }
  if (depth >= MAX_DEPTH) return '[Max depth]'

  const nextAncestors = [...ancestors, obj]
  const next = (v: unknown) => toSerializable(v, depth + 1, nextAncestors)

  if (Array.isArray(obj)) return obj.map((item) => next(item) ?? null)
  if (obj instanceof Map) return Array.from(obj.entries()).map(([k, v]) => [next(k), next(v)])
  if (obj instanceof Set) return Array.from(obj.values()).map(next)

  const result: Record<string, unknown> = {}
  for (const key of Object.keys(obj)) {
    let item: unknown
    try {
      item = (obj as Record<string, unknown>)[key]
    } catch {
      item = '[Unreadable]'
    }
    const converted = next(item)
    if (converted !== undefined) {
      // Define, not assign: an own "__proto__" key (e.g. from JSON.parse) must
      // stay a key instead of replacing the copy's prototype and disappearing
      Object.defineProperty(result, key, {
        value: converted,
        enumerable: true,
        writable: true,
        configurable: true,
      })
    }
  }
  return result
}

/**
 * `JSON.stringify` that never throws on circular or exotic values.
 */
export function safeStringify(value: unknown, space?: number): string {
  return JSON.stringify(toSerializable(value), null, space) ?? 'null'
}
