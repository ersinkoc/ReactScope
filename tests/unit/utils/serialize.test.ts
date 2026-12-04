import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { safeStringify, toSerializable } from '../../../src/utils/serialize'

describe('toSerializable / safeStringify', () => {
  it('keeps plain JSON data', () => {
    const data = { a: 1, b: 'x', c: [true, null], d: { e: 2 } }
    expect(JSON.parse(safeStringify(data))).toEqual(data)
  })

  it('replaces circular references', () => {
    const a: Record<string, unknown> = { name: 'a' }
    a.self = a
    a.list = [a]
    expect(toSerializable(a)).toEqual({ name: 'a', self: '[Circular]', list: ['[Circular]'] })
  })

  it('keeps shared (non-circular) references', () => {
    const shared = { v: 1 }
    expect(toSerializable({ x: shared, y: shared })).toEqual({ x: { v: 1 }, y: { v: 1 } })
  })

  it('describes exotic values', () => {
    function Named() {
      return null
    }
    const value = {
      fn: function handler() {},
      anon: (() => () => {})(),
      sym: Symbol('s'),
      big: BigInt(10),
      nan: Number.NaN,
      inf: Infinity,
      undef: undefined,
      date: new Date(0),
      bad: new Date(Number.NaN),
      re: /a+/g,
      err: new TypeError('boom'),
      map: new Map([['k', 1]]),
      set: new Set([1, 2]),
      el: createElement('div'),
      comp: createElement(Named),
      node: document.createElement('span'),
    }
    expect(toSerializable(value)).toEqual({
      fn: '[Function handler]',
      anon: '[Function]',
      sym: 'Symbol(s)',
      big: '10n',
      nan: 'NaN',
      inf: 'Infinity',
      date: '1970-01-01T00:00:00.000Z',
      bad: 'Invalid Date',
      re: '/a+/g',
      err: { name: 'TypeError', message: 'boom' },
      map: [['k', 1]],
      set: [1, 2],
      el: '[ReactElement <div>]',
      comp: '[ReactElement <Named>]',
      node: '[Node SPAN]',
    })
    expect(toSerializable([undefined])).toEqual([null])
  })

  it('limits depth and survives throwing getters', () => {
    let deep: Record<string, unknown> = {}
    const root = deep
    for (let i = 0; i < 30; i++) {
      deep.next = {}
      deep = deep.next as Record<string, unknown>
    }
    expect(safeStringify(root)).toContain('[Max depth]')

    const tricky = Object.defineProperty({}, 'boom', {
      enumerable: true,
      get() {
        throw new Error('nope')
      },
    })
    expect(toSerializable(tricky)).toEqual({ boom: '[Unreadable]' })
    expect(safeStringify(undefined)).toBe('null')
  })

  // F11: an own "__proto__" key (from JSON.parse) disappeared from exports
  it('keeps an own "__proto__" key as an ordinary key', () => {
    const value = JSON.parse('{"__proto__":{"role":"admin"},"name":"x"}') as unknown

    expect(safeStringify(value)).toBe('{"__proto__":{"role":"admin"},"name":"x"}')
    expect(safeStringify({ nested: [value] })).toBe(
      '{"nested":[{"__proto__":{"role":"admin"},"name":"x"}]}'
    )
    const copy = toSerializable(value) as Record<string, unknown>
    expect(Object.getPrototypeOf(copy)).toBe(Object.prototype)
    expect(Object.keys(copy)).toEqual(['__proto__', 'name'])
  })
})
