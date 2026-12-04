/**
 * A copy of `options` without its `undefined`-valued keys, so spreading it over
 * defaults keeps the default for an option passed explicitly as `undefined`
 * (e.g. a wrapper forwarding its own optional prop).
 */
export function definedOptions<T extends object>(options: T): Partial<T> {
  const result: Partial<T> = {}
  for (const key of Object.keys(options) as Array<keyof T>) {
    if (options[key] !== undefined) {
      result[key] = options[key]
    }
  }
  return result
}
