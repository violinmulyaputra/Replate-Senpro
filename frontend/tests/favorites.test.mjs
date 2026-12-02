import test from 'node:test'
import assert from 'node:assert/strict'
import { readFavorites, setFavorite } from '../lib/favorites.mjs'

test('favorites persist by listing id and can be removed', () => {
  const data = new Map()
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  assert.deepEqual(readFavorites(storage), [])
  assert.equal(setFavorite(storage, 12, true), true)
  assert.equal(setFavorite(storage, 34, true), true)
  assert.equal(setFavorite(storage, 12, true), true)
  assert.deepEqual(readFavorites(storage), [34, 12])
  assert.equal(setFavorite(storage, 12, false), true)
  assert.deepEqual(readFavorites(storage), [34])
  assert.equal(data.has('replate-favorites-v1'), true)
})
test('unavailable or malformed storage is safe', () => {
  assert.deepEqual(readFavorites(), [])
  assert.deepEqual(readFavorites({ getItem: () => '{' }), [])
  assert.deepEqual(readFavorites({ getItem: () => '[1,1,-1,"2",3]' }), [1, 3])
  const blocked = { getItem() { throw Error('blocked') }, setItem() { throw Error('blocked') } }
  assert.deepEqual(readFavorites(blocked), [])
  assert.equal(setFavorite(blocked, 1, true), false)
})
