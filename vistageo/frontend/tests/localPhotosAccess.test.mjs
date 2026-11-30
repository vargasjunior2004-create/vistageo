import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transformWithOxc } from 'vite'

const source = await readFile(new URL('../src/services/localPhotos.ts', import.meta.url), 'utf8')
const { code } = await transformWithOxc(source, 'localPhotos.ts')
const { filterPhotosForUser } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
const accessSource = await readFile(new URL('../src/auth/localJornada.ts', import.meta.url), 'utf8')
const { code: accessCode } = await transformWithOxc(accessSource, 'localJornada.ts')
const { canUseLocalJornada } = await import(`data:text/javascript;base64,${Buffer.from(accessCode).toString('base64')}`)

test('only returns photos owned by the active user and excludes legacy unowned photos', () => {
  const owned = { id: 'mine', userId: 7 }
  const otherUser = { id: 'other', userId: 8 }
  const legacy = { id: 'legacy' }

  assert.deepEqual(filterPhotosForUser([owned, otherUser, legacy], 7), [owned])
})

test('requires an authenticated field-role user who has changed the initial password', () => {
  assert.equal(canUseLocalJornada({ role_name: 'TECNICO', must_change_password: false }), true)
  assert.equal(canUseLocalJornada({ role_name: 'TECNICO', must_change_password: true }), false)
  assert.equal(canUseLocalJornada({ role_name: 'CONSULTA', must_change_password: false }), false)
  assert.equal(canUseLocalJornada(null), false)
})
