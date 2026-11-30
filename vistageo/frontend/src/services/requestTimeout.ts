export const REQUEST_TIMEOUT_MS = 30_000

export function createRequestTimeout(parentSignal: AbortSignal, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController()
  let timedOut = false
  let rejectPending: ((error: Error) => void) | null = null
  const abort = () => {
    controller.abort()
    const error = new Error('La solicitud fue cancelada.')
    error.name = 'AbortError'
    rejectPending?.(error)
  }
  if (parentSignal.aborted) controller.abort()
  else parentSignal.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
    const error = new Error('La solicitud excedió el tiempo de espera.')
    error.name = 'TimeoutError'
    rejectPending?.(error)
  }, timeoutMs)

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    run: <T,>(promise: Promise<T>): Promise<T> => new Promise((resolve, reject) => {
      let settled = false
      const finish = (callback: () => void) => {
        if (settled) return
        settled = true
        rejectPending = null
        callback()
      }
      rejectPending = (error) => finish(() => reject(error))
      promise.then(
        (value) => finish(() => resolve(value)),
        (error: unknown) => finish(() => reject(error)),
      )
      if (timedOut) {
        const error = new Error('La solicitud excedió el tiempo de espera.')
        error.name = 'TimeoutError'
        rejectPending(error)
      } else if (parentSignal.aborted) {
        const error = new Error('La solicitud fue cancelada.')
        error.name = 'AbortError'
        rejectPending(error)
      }
    }),
    dispose: () => {
      clearTimeout(timer)
      parentSignal.removeEventListener('abort', abort)
    },
  }
}
