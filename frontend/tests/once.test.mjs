import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createOnce } from '../lib/once.mjs'

test('shares pending work and allows a new call after success or failure', async () => {
  let calls = 0
  const once = createOnce(async () => { calls++; if (calls === 2) throw new Error('failed'); return calls })
  const a = once()
  assert.equal(a, once())
  assert.equal(await a, 1)
  await assert.rejects(once(), /failed/)
  assert.equal(await once(), 3)
})
