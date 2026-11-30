type ResourceLoader<Key, Value> = (key: Key, signal: AbortSignal) => Promise<Value>

type CacheEntry<Value> = {
  value: Value
  expiresAt: number
}

type PendingEntry<Value> = {
  generation: number
  controller: AbortController
  promise: Promise<Value>
}

function abortError(): Error {
  const error = new Error('La solicitud fue cancelada.')
  error.name = 'AbortError'
  return error
}

function withSignal<Value>(promise: Promise<Value>, signal: AbortSignal): Promise<Value> {
  if (signal.aborted) return Promise.reject(abortError())
  return new Promise((resolve, reject) => {
    const cleanup = () => signal.removeEventListener('abort', onAbort)
    const onAbort = () => {
      cleanup()
      reject(abortError())
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => { cleanup(); resolve(value) },
      (error: unknown) => { cleanup(); reject(error) },
    )
  })
}

export function createResourceCache<Key, Value>(
  load: ResourceLoader<Key, Value>,
  { ttlMs = 60_000, maxEntries = 3 }: { ttlMs?: number; maxEntries?: number } = {},
) {
  const cached = new Map<Key, CacheEntry<Value>>()
  const pending = new Map<Key, PendingEntry<Value>>()
  const generations = new Map<Key, number>()

  const remember = (key: Key, value: Value, generation: number) => {
    if (generation !== (generations.get(key) ?? 0) || maxEntries <= 0) return
    cached.delete(key)
    cached.set(key, { value, expiresAt: Date.now() + ttlMs })
    while (cached.size > maxEntries) {
      const oldest = cached.keys().next().value
      if (oldest === undefined) break
      cached.delete(oldest)
    }
  }

  const invalidate = (key: Key) => {
    cached.delete(key)
    generations.set(key, (generations.get(key) ?? 0) + 1)
    pending.get(key)?.controller.abort()
    pending.delete(key)
  }

  return {
    get(key: Key, signal: AbortSignal): Promise<Value> {
      const entry = cached.get(key)
      if (entry && entry.expiresAt > Date.now()) {
        cached.delete(key)
        cached.set(key, entry)
        return withSignal(Promise.resolve(entry.value), signal)
      }
      if (entry) cached.delete(key)

      const generation = generations.get(key) ?? 0
      let request = pending.get(key)
      if (!request || request.generation !== generation) {
        const controller = new AbortController()
        let nextRequest: PendingEntry<Value>
        const promise = Promise.resolve()
          .then(() => load(key, controller.signal))
          .then((value) => {
            remember(key, value, generation)
            return value
          })
          .finally(() => {
            if (pending.get(key) === nextRequest) pending.delete(key)
          })
        nextRequest = { generation, controller, promise }
        pending.set(key, nextRequest)
        request = nextRequest
      }
      return withSignal(request.promise, signal)
    },
    invalidate,
    invalidateWhere(predicate: (key: Key) => boolean): void {
      const keys = new Set([...cached.keys(), ...pending.keys()])
      for (const key of keys) {
        if (predicate(key)) invalidate(key)
      }
    },
  }
}
