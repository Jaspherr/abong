/**
 * A small value kept on this device only, never sent anywhere. The snapshot stays the same object
 * until the value changes, so `useSyncExternalStore` can read it.
 */
export function deviceStore<T>(key: string, empty: T, isValid: (value: unknown) => value is T) {
  let raw: string | null = null
  let value = empty
  const listeners = new Set<() => void>()

  const get = (): T => {
    let stored: string | null
    try {
      stored = localStorage.getItem(key)
    } catch {
      // Without storage, the value lasts for this page load.
      return value
    }
    if (stored === raw) return value
    raw = stored
    try {
      const parsed: unknown = stored === null ? empty : JSON.parse(stored)
      value = isValid(parsed) ? parsed : empty
    } catch {
      value = empty
    }
    return value
  }

  const set = (next: T) => {
    value = next
    try {
      const text = JSON.stringify(next)
      localStorage.setItem(key, text)
      raw = text
    } catch {
      // Storage is full or blocked. `raw` still says what it holds, so the value above lasts for this page load.
    }
    for (const listener of listeners) listener()
  }

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  return { get, set, subscribe }
}
