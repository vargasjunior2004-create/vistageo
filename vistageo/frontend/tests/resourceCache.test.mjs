import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transformWithOxc } from 'vite'

const source = await readFile(new URL('../src/services/resourceCache.ts', import.meta.url), 'utf8')
const { code } = await transformWithOxc(source, 'resourceCache.ts')
const { createResourceCache } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

function deferredPhotoLoader() {
  const requests = []
  return {
    requests,
    load: (locationId, signal) => new Promise((resolve, reject) => {
      const request = { locationId, resolve, reject }
      requests.push(request)
      signal.addEventListener('abort', () => {
        const error = new Error('aborted')
        error.name = 'AbortError'
        reject(error)
      }, { once: true })
    }),
  }
}

test('coalesces concurrent fetches and reuses a successfully loaded photo', async () => {
  const loader = deferredPhotoLoader()
  const cache = createResourceCache(loader.load)
  const firstSignal = new AbortController().signal
  const secondSignal = new AbortController().signal
  const first = cache.get(3802, firstSignal)
  const second = cache.get(3802, secondSignal)
  await Promise.resolve()

  assert.equal(loader.requests.length, 1)
  const photo = { blob: new Blob(['webp'], { type: 'image/webp' }), version: 'v1' }
  loader.requests[0].resolve(photo)
  assert.equal(await first, photo)
  assert.equal(await second, photo)
  assert.equal(await cache.get(3802, new AbortController().signal), photo)
  assert.equal(loader.requests.length, 1)
})

test('unmounting one consumer does not cancel the shared photo request', async () => {
  const loader = deferredPhotoLoader()
  const cache = createResourceCache(loader.load)
  const abandoned = new AbortController()
  const active = new AbortController()
  const first = cache.get(3802, abandoned.signal)
  const second = cache.get(3802, active.signal)
  await Promise.resolve()
  abandoned.abort()

  await assert.rejects(first, { name: 'AbortError' })
  const photo = { blob: new Blob(['webp'], { type: 'image/webp' }), version: 'v1' }
  loader.requests[0].resolve(photo)
  assert.equal(await second, photo)
  assert.equal(loader.requests.length, 1)
})

test('invalidating after a photo update discards cached and pending data', async () => {
  const loader = deferredPhotoLoader()
  const cache = createResourceCache(loader.load)
  const stale = cache.get(3802, new AbortController().signal)
  await Promise.resolve()
  cache.invalidate(3802)
  await assert.rejects(stale, { name: 'AbortError' })

  const fresh = cache.get(3802, new AbortController().signal)
  await Promise.resolve()
  const photo = { blob: new Blob(['new-webp'], { type: 'image/webp' }), version: 'v2' }
  loader.requests[1].resolve(photo)
  assert.equal(await fresh, photo)
  assert.equal(loader.requests.length, 2)
})

test('does not cache failed requests', async () => {
  let calls = 0
  const cache = createResourceCache(async () => {
    calls += 1
    throw new Error('server error')
  })

  await assert.rejects(cache.get(3802, new AbortController().signal), /server error/)
  await assert.rejects(cache.get(3802, new AbortController().signal), /server error/)
  assert.equal(calls, 2)
})
