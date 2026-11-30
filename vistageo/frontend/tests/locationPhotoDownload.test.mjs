import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transformWithOxc } from 'vite'

const source = await readFile(new URL('../src/services/locationPhotoDownload.ts', import.meta.url), 'utf8')
const { code } = await transformWithOxc(source, 'locationPhotoDownload.ts')
const { prepareLocationPhotoDownload } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`,
)

test('prepara la descarga con el kardex y conserva el Blob WEBP original', () => {
  const original = new Blob(['original-webp'], { type: 'image/webp' })
  const download = prepareLocationPhotoDownload(original, 'K 123/ABC')

  assert.equal(download.blob, original)
  assert.equal(download.fileName, 'fachada_K_123_ABC.webp')
  assert.equal(download.blob.type, 'image/webp')
})

test('rechaza archivos vacíos o que no sean WebP', () => {
  assert.throws(() => prepareLocationPhotoDownload(new Blob([], { type: 'image/webp' }), 'K-1'))
  assert.throws(() => prepareLocationPhotoDownload(new Blob(['image'], { type: 'image/jpeg' }), 'K-1'))
})
