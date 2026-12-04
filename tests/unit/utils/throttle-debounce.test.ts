import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { throttle } from '../../../src/utils/throttle'
import { debounce } from '../../../src/utils/debounce'

describe('throttle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('replaces a late timer instead of orphaning it, so cancel() leaves nothing pending', () => {
    vi.setSystemTime(0)
    const fn = vi.fn()
    const throttled = throttle(fn, 100)

    throttled() // leading call; trailing timer due at 100
    vi.setSystemTime(150) // a busy main thread: the clock moved on, the timer has not fired
    throttled() // invokes again and reschedules
    expect(fn).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(1)

    throttled.cancel()
    expect(vi.getTimerCount()).toBe(0)
    vi.runAllTimers()
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('should call function immediately on first invocation', () => {
    const fn = vi.fn()
    const throttled = throttle(fn, 100)

    throttled()
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('should throttle subsequent calls', () => {
    const fn = vi.fn()
    // Disable trailing to get simpler throttle behavior for this test
    const throttled = throttle(fn, 100, { trailing: false })

    throttled()
    throttled()
    throttled()

    expect(fn).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(100)
    throttled()
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('should pass arguments to the function', () => {
    const fn = vi.fn()
    const throttled = throttle(fn, 100)

    throttled('arg1', 'arg2')
    expect(fn).toHaveBeenCalledWith('arg1', 'arg2')
  })

  it('should respect trailing option', () => {
    const fn = vi.fn()
    const throttled = throttle(fn, 100, { trailing: true })

    throttled(1)
    throttled(2)
    throttled(3)

    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith(1)

    vi.advanceTimersByTime(100)
    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith(3)
  })

  it('should respect leading: false option', () => {
    const fn = vi.fn()
    const throttled = throttle(fn, 100, { leading: false })

    throttled(1)
    expect(fn).not.toHaveBeenCalled()

    vi.advanceTimersByTime(100)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith(1)
  })
})

describe('debounce', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should delay function execution', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 100)

    debounced()
    expect(fn).not.toHaveBeenCalled()

    vi.advanceTimersByTime(100)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('should reset delay on subsequent calls', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 100)

    debounced()
    vi.advanceTimersByTime(50)
    debounced()
    vi.advanceTimersByTime(50)
    debounced()
    vi.advanceTimersByTime(50)

    expect(fn).not.toHaveBeenCalled()

    vi.advanceTimersByTime(50)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('should pass latest arguments', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 100)

    debounced('first')
    debounced('second')
    debounced('third')

    vi.advanceTimersByTime(100)
    expect(fn).toHaveBeenCalledWith('third')
  })

  it('should respect leading option', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 100, { leading: true })

    debounced(1)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith(1)

    debounced(2)
    debounced(3)
    expect(fn).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(100)
    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith(3)
  })

  it('should have cancel method', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 100)

    debounced()
    debounced.cancel()
    vi.advanceTimersByTime(100)

    expect(fn).not.toHaveBeenCalled()
  })

  it('should have flush method', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 100)

    debounced('test')
    debounced.flush()

    expect(fn).toHaveBeenCalledWith('test')
  })
})

describe('throttle/debounce with waits setTimeout cannot hold', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('debounce with maxWait: Infinity waits for the debounce wait', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 1000, { maxWait: Infinity })

    debounced()
    vi.advanceTimersByTime(999)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('never passes setTimeout a delay above 2^31-1 and honours longer waits', () => {
    const spy = vi.spyOn(globalThis, 'setTimeout')
    const fn = vi.fn()
    const debounced = debounce(fn, 2 ** 31 + 5)

    debounced()
    vi.advanceTimersByTime(2 ** 31 - 1)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(6)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls.every(([, delay]) => (delay as number) <= 2147483647)).toBe(true)
    spy.mockRestore()
  })

  it('throttle(fn, Infinity) does not re-arm its timer every millisecond', () => {
    const fn = vi.fn()
    const throttled = throttle(fn, Infinity)

    throttled()
    throttled()
    const spy = vi.spyOn(globalThis, 'setTimeout')
    vi.advanceTimersByTime(1000)

    expect(spy).not.toHaveBeenCalled()
    expect(fn).toHaveBeenCalledTimes(1)
    spy.mockRestore()
    throttled.cancel()
  })
})
