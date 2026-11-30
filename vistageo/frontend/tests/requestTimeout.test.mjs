import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transformWithOxc } from 'vite'

const source = await readFile(new URL('../src/services/requestTimeout.ts', import.meta.url), 'utf8')
const { code } = await transformWithOxc(source, 'requestTimeout.ts')
const { createRequestTimeout } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

test('aborta solicitudes lentas y permite identificar el timeout', async () => {
  const request = createRequestTimeout(new AbortController().signal, 10)
  const neverSettles = new Promise(() => {})
  const result = request.run(neverSettles)
  await assert.rejects(result, (error) => error.name === 'TimeoutError')

  assert.equal(request.signal.aborted, true)
  assert.equal(request.didTimeout(), true)
  request.dispose()
})

test('la navegación cancela la solicitud sin clasificarla como timeout', async () => {
  const parent = new AbortController()
  const request = createRequestTimeout(parent.signal, 1000)
  const result = request.run(new Promise(() => {}))
  parent.abort()
  await assert.rejects(result, (error) => error.name === 'AbortError')

  assert.equal(request.didTimeout(), false)
  request.dispose()
})

test('al completar una petición se limpia su temporizador', async () => {
  const request = createRequestTimeout(new AbortController().signal, 10)
  assert.equal(await request.run(Promise.resolve('ok')), 'ok')
  request.dispose()
  await new Promise((resolve) => setTimeout(resolve, 20))

  assert.equal(request.signal.aborted, false)
  assert.equal(request.didTimeout(), false)
})

test('una respuesta lenta dentro del límite se conserva sin abortarse', async () => {
  const request = createRequestTimeout(new AbortController().signal, 100)
  const response = await request.run(new Promise((resolve) => setTimeout(() => resolve('datos'), 10)))

  assert.equal(response, 'datos')
  assert.equal(request.signal.aborted, false)
  request.dispose()
})

test('un error HTTP se propaga inmediatamente y no se confunde con un timeout', async () => {
  const request = createRequestTimeout(new AbortController().signal, 1000)
  await assert.rejects(request.run(Promise.reject(new Error('Error 500'))), /Error 500/)

  assert.equal(request.didTimeout(), false)
  assert.equal(request.signal.aborted, false)
  request.dispose()
})
