import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transformWithOxc } from 'vite'

const source = await readFile(new URL('../src/services/photoShare.ts', import.meta.url), 'utf8')
const shareComponent = await readFile(new URL('../src/components/SharePhoto.tsx', import.meta.url), 'utf8')
const { code } = await transformWithOxc(source, 'photoShare.ts')
const { convertPhotoForSharing, isShareCancellation, prepareLocationPhotoFile } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`,
)

test('prepara la foto WebP original sin alterar su MIME ni sus bytes', async () => {
  const bytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x57, 0x45, 0x42, 0x50])
  const original = new Blob([bytes], { type: 'image/webp' })
  const file = prepareLocationPhotoFile(original)

  assert.equal(file.type, 'image/webp')
  assert.equal(file.name, 'fachada.webp')
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes)
})

test('la conversión de compatibilidad afecta solo al archivo temporal para compartir', async () => {
  const originalBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x57, 0x45, 0x42, 0x50])
  const original = prepareLocationPhotoFile(new Blob([originalBytes], { type: 'image/webp' }))
  const originalCreateImageBitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap')
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: async () => ({ width: 2, height: 1, close() {} }),
  })
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ drawImage() {} }),
        toBlob: (callback, type) => callback(new Blob(['jpeg'], { type })),
      }),
    },
  })

  try {
    const compatible = await convertPhotoForSharing(original)
    assert.equal(compatible.type, 'image/jpeg')
    assert.equal(compatible.name, 'fachada.jpg')
    assert.deepEqual(new Uint8Array(await original.arrayBuffer()), originalBytes)
  } finally {
    if (originalCreateImageBitmap) Object.defineProperty(globalThis, 'createImageBitmap', originalCreateImageBitmap)
    else delete globalThis.createImageBitmap
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
    else delete globalThis.document
  }
})

test('rechaza una fotografía vacía', () => {
  assert.throws(() => prepareLocationPhotoFile(new Blob([], { type: 'image/webp' })))
})

test('distingue la cancelación del selector de compartir', () => {
  assert.equal(isShareCancellation(Object.assign(new Error('cancelled'), { name: 'AbortError' })), true)
  assert.equal(isShareCancellation(new Error('share failed')), false)
})

test('el envío nativo incluye solo el archivo, sin GPS ni texto adicional', () => {
  assert.match(shareComponent, /navigator\.share\(\{ files: \[shareFile\] \}\)/)
  assert.doesNotMatch(shareComponent, /\b(text|title)\s*:/)
  assert.doesNotMatch(shareComponent, /\b(latitude|longitude|googleMapsLink|mapsLink|GPS)\b/)
})
