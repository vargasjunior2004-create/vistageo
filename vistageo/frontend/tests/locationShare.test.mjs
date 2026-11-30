import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transformWithOxc } from 'vite'

const source = await readFile(new URL('../src/services/locationShare.ts', import.meta.url), 'utf8')
const { code: transformed } = await transformWithOxc(source, 'locationShare.ts')
const code = transformed.replace(
  /^import \{ googleMapsLink \} from ['"]\.\/maps['"];?$/m,
  'const googleMapsLink = (latitude, longitude) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`',
)
const { buildLocationShareMessage, isShareCancellation, prepareLocationShareFile } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`,
)

test('el mensaje incluye la operación, técnico y enlace de Maps con las coordenadas registradas', () => {
  const message = buildLocationShareMessage({
    kardex: 'K-123',
    operation: 'registro',
    technician: 'TECNICO1',
    occurredAt: '2026-11-30T12:00:00.000Z',
    latitude: '19.432608',
    longitude: '-99.133209',
  })

  assert.match(message, /Geo Vista/)
  assert.match(message, /Kardex: K-123/)
  assert.match(message, /Operación: Nuevo registro/)
  assert.match(message, /Técnico responsable: TECNICO1/)
  assert.match(message, /https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=19\.432608%2C-99\.133209/)
})

test('identifica las actualizaciones y no inventa coordenadas cuando no están disponibles', () => {
  const message = buildLocationShareMessage({
    kardex: 'K-123',
    operation: 'actualización',
    technician: 'TECNICO1',
    occurredAt: '2026-11-30T12:00:00.000Z',
    latitude: null,
    longitude: null,
  })

  assert.match(message, /Operación: Actualización/)
  assert.match(message, /Coordenadas GPS no disponibles/)
})

test('omite operación y metadatos cuando se comparte una fachada consultada sin esos datos', () => {
  const message = buildLocationShareMessage({
    kardex: 'K-123',
    latitude: '19.432608',
    longitude: '-99.133209',
  })

  assert.match(message, /Geo Vista/)
  assert.match(message, /Kardex: K-123/)
  assert.doesNotMatch(message, /Operación:|Técnico responsable:|Fecha y hora:/)
  assert.match(message, /query=19\.432608%2C-99\.133209/)
})

test('prepara un File image/webp sin alterar los bytes del Blob original', async () => {
  const bytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x57, 0x45, 0x42, 0x50])
  const original = new Blob([bytes], { type: 'image/webp' })
  const file = prepareLocationShareFile(original, 'K 123')

  assert.equal(file.type, 'image/webp')
  assert.equal(file.name, 'geo-vista-K-123.webp')
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes)
})

test('no prepara un archivo vacío', () => {
  assert.throws(() => prepareLocationShareFile(new Blob([], { type: 'image/webp' }), 'K-123'))
})

test('distingue la cancelación del selector de compartir de un error real', () => {
  assert.equal(isShareCancellation(Object.assign(new Error('cancelled'), { name: 'AbortError' })), true)
  assert.equal(isShareCancellation(new Error('share failed')), false)
})
