import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createDatabase } from '../src/database.js'
import { hashPassword } from '../src/auth.js'

const databaseUrl = process.env.DATABASE_URL
const apiKey = process.env.AI_TRAINING_API_KEY
const port = process.env.AI_TEST_PORT ?? '5053'
if (!databaseUrl || !/^sqlserver:\/\/(localhost|127\.0\.0\.1):14339;database=ReplateLocal;/i.test(databaseUrl)) {
  throw new Error('This test writes fixtures only to ReplateLocal on port 14339.')
}
if (!apiKey || !/^\d{1,5}$/.test(port)) throw new Error('Set AI_TRAINING_API_KEY and a valid AI_TEST_PORT.')

const base = `http://127.0.0.1:${port}`
const health = await fetch(`${base}/api/health`)
assert.equal(health.status, 200)
const { prisma } = createDatabase(databaseUrl)
const from = '2026-09-01'
const to = '2026-10-26'
const day = (offset: number) => new Date(Date.parse(from) + offset * 86_400_000)
const verifyDashboard = process.argv.includes('--verify-dashboard')
const fixturePassword = verifyDashboard ? `Local!${randomUUID()}` : null
const passwordHash = fixturePassword ? await hashPassword(fixturePassword) : 'fixture-login-disabled'

try {
  const { owner, restaurant, other, active, records, listing } = await prisma.$transaction(async tx => {
    const accounts = await tx.user.findMany({
      where: { email: { startsWith: 'demo', endsWith: '@replate.test' } },
      select: { email: true },
    })
    const used = new Set(accounts.map(account => account.email.toLowerCase()))
    let number = 1
    while (used.has(`demo${number}@replate.test`)) number++
    const owner = await tx.user.create({
      data: { name: `Owner Demo ${number}`, email: `demo${number}@replate.test`, passwordHash, role: 'RestaurantOwner' },
    })
    const restaurantFields = { ownerId: owner.userId, address: 'Fixture pengujian lokal', phone: '080000000000', isOpen: false }
    const restaurant = await tx.restaurant.create({ data: { ...restaurantFields, name: 'Dapur Demo 1' } })
    const other = await tx.restaurant.create({ data: { ...restaurantFields, name: 'Dapur Demo 2' } })
    const menuFields = { name: 'Menu uji AI', description: 'Data buatan untuk verifikasi SQL Server', normalPrice: 25000.50 }
    const active = await tx.menu.create({ data: { ...menuFields, restaurantId: restaurant.restaurantId } })
    const inactive = await tx.menu.create({ data: { ...menuFields, restaurantId: restaurant.restaurantId, isActive: false } })
    const outside = await tx.menu.create({ data: { ...menuFields, restaurantId: other.restaurantId } })
    await tx.productionRecord.createMany({
      data: Array.from({ length: 56 }, (_, index) => {
        const soldQuantity = 20 + index % 7 + Math.floor(index / 14)
        return { menuId: active.menuId, productionDate: day(index), producedQuantity: 35, soldQuantity, surplusQuantity: 35 - soldQuantity }
      }),
    })
    const records = await tx.productionRecord.findMany({ where: { menuId: active.menuId }, orderBy: { productionDate: 'asc' } })
    await tx.productionRecord.createMany({
      data: [
        { menuId: active.menuId, productionDate: day(-1) },
        { menuId: active.menuId, productionDate: day(56) },
        { menuId: inactive.menuId, productionDate: day(0) },
        { menuId: outside.menuId, productionDate: day(0) },
      ].map(record => ({ ...record, producedQuantity: 35, soldQuantity: 22, surplusQuantity: 13 })),
    })
    const first = records.find(record => record.productionDate.getTime() === day(0).getTime())
    assert.ok(first)
    const listing = await tx.surplusListing.create({
      data: {
        productionRecordId: first.productionRecordId, rescuePrice: 12000.25, initialQuantity: 5, availableQuantity: 2,
        pickupStart: new Date(`${from}T09:00:00Z`), pickupEnd: new Date(`${from}T10:00:00Z`), status: 'Closed',
      },
    })
    return { owner, restaurant, other, active, records, listing }
  })

  const endpoint = (restaurantId: number, start = from, end = to) =>
    `${base}/api/ai/training-data?restaurantId=${restaurantId}&from=${start}&to=${end}`
  const url = endpoint(restaurant.restaurantId)
  const headers = { 'x-api-key': apiKey }
  assert.equal((await fetch(url)).status, 401)
  assert.equal((await fetch(url, { headers: { 'x-api-key': 'wrong-key' } })).status, 401)
  assert.equal((await fetch(endpoint(restaurant.restaurantId, to, from), { headers })).status, 400)
  const response = await fetch(url, { headers })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const raw = await response.text()
  const payload = JSON.parse(raw)
  assert.equal(payload.schemaVersion, '1')
  assert.equal(payload.synthetic, false)
  assert.deepEqual(payload.menus, [{
    menuId: active.menuId, restaurantId: restaurant.restaurantId, name: active.name, normalPrice: 25000.50, isActive: true,
  }])
  assert.deepEqual(payload.productionRecords, records.map(record => ({
    ...record, productionDate: record.productionDate.toISOString().slice(0, 10), recordedAt: record.recordedAt.toISOString(),
  })))
  assert.deepEqual(payload.surplusListings, [{
    surplusListingId: listing.surplusListingId, productionRecordId: listing.productionRecordId, rescuePrice: 12000.25,
    initialQuantity: 5, availableQuantity: 2, pickupStart: listing.pickupStart.toISOString(),
    pickupEnd: listing.pickupEnd.toISOString(), status: 'Closed',
  }])
  const otherResponse = await fetch(endpoint(other.restaurantId), { headers })
  assert.equal(otherResponse.status, 200)
  const otherPayload = await otherResponse.json()
  assert.equal(otherPayload.menus.length, 1)
  assert.equal(otherPayload.menus[0].restaurantId, other.restaurantId)
  assert.equal(otherPayload.productionRecords.length, 1)
  assert.equal(otherPayload.surplusListings.length, 0)

  const directory = resolve('../ai-service/output')
  await mkdir(directory, { recursive: true })
  await writeFile(resolve(directory, 'training-data.local.json'), raw, 'utf8')
  await writeFile(resolve(directory, 'training-data.local.synthetic.json'), JSON.stringify({ ...payload, synthetic: true }, null, 2) + '\n', 'utf8')
  console.log(`API and Prisma verified: ${payload.menus.length} menu, ${payload.productionRecords.length} records, ${payload.surplusListings.length} listing.`)
  console.log('Saved the raw API response and a labeled synthetic fixture in ai-service/output. Isolated fixtures were retained in ReplateLocal.')

  if (process.argv.includes('--run-pipeline') || verifyDashboard) {
    const aiDirectory = resolve('../ai-service')
    const targetDate = '2026-10-27'
    const originalAt = '2026-10-26T19:00:00.001Z'
    const newerAt = '2026-10-26T19:00:00.002Z'
    function runPipeline(restaurantId: number, generatedAt: string) {
      const summary = execFileSync(process.env.AI_TEST_PYTHON ?? 'python', [
        '-m', 'replate_ai', 'run-api', '--restaurant-id', String(restaurantId), '--from', from, '--to', to,
        '--target-date', targetDate, '--generated-at', generatedAt, '--synthetic',
      ], {
        cwd: aiDirectory, encoding: 'utf8',
        env: { ...process.env, PYTHONPATH: resolve(aiDirectory, 'src'), AI_API_BASE_URL: base },
      }).trim()
      assert.match(summary, /Sintetis: ya/)
      console.log(summary)
      return summary
    }
    const key = { menuId: active.menuId, targetDate: new Date(targetDate) }
    const read = () => prisma.productionRecommendation.findUniqueOrThrow({ where: { menuId_targetDate: key } })
    assert.match(runPipeline(restaurant.restaurantId, originalAt), /API menerima 1 rekomendasi, 0 menu dilewati/)
    const original = await read()
    assert.equal(original.generatedAt.toISOString(), originalAt)
    assert.ok(original.recommendedQuantity > 0)
    runPipeline(restaurant.restaurantId, originalAt)
    assert.deepEqual(await read(), original)
    runPipeline(restaurant.restaurantId, newerAt)
    const latest = await read()
    assert.equal(latest.productionRecommendationId, original.productionRecommendationId)
    assert.equal(latest.generatedAt.toISOString(), newerAt)
    runPipeline(restaurant.restaurantId, originalAt)
    assert.deepEqual(await read(), latest)
    assert.equal(await prisma.productionRecommendation.count({ where: key }), 1)
    assert.match(runPipeline(other.restaurantId, originalAt), /API menerima 0 rekomendasi, 1 menu dilewati/)
    assert.equal(await prisma.productionRecommendation.count({ where: { menuId: otherPayload.menus[0].menuId } }), 0)

    const evidence = {
      synthetic: true, targetDate, restaurantId: restaurant.restaurantId, menuId: active.menuId,
      recommendationId: latest.productionRecommendationId, recommendedQuantity: latest.recommendedQuantity,
      generatedAt: latest.generatedAt.toISOString(), rowCount: 1,
      identicalReplayPreservedRow: true, staleReplayPreservedLatest: true, insufficientHistoryStoredRows: 0,
    }
    await writeFile(resolve(directory, 'pipeline-api.local.synthetic.json'), JSON.stringify(evidence, null, 2) + '\n', 'utf8')
    console.log(JSON.stringify(evidence, null, 2))

    if (fixturePassword) {
      const outsider = await prisma.user.create({
        data: { name: 'Owner Uji AI', email: `uji${owner.userId}@replate.test`, passwordHash, role: 'RestaurantOwner' },
      })
      async function login(email: string) {
        const response = await fetch(`${base}/api/auth/login`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: fixturePassword }),
        })
        assert.equal(response.status, 200)
        return response.json()
      }
      const ownerSession = await login(owner.email)
      const outsiderSession = await login(outsider.email)
      const ownerPath = (id: number, date: string) =>
        `${base}/api/owner/restaurants/${id}/production-recommendations?date=${date}`
      const ownerHeaders = { Authorization: `Bearer ${ownerSession.token}` }
      assert.equal((await fetch(ownerPath(restaurant.restaurantId, targetDate))).status, 401)
      assert.equal((await fetch(ownerPath(restaurant.restaurantId, targetDate), {
        headers: { Authorization: `Bearer ${outsiderSession.token}` },
      })).status, 404)
      const visible = await fetch(ownerPath(restaurant.restaurantId, targetDate), { headers: ownerHeaders })
      assert.equal(visible.status, 200)
      assert.deepEqual(await visible.json(), {
        targetDate, menus: [{
          menuId: active.menuId, menuName: active.name,
          recommendation: { predictedDemand: latest.predictedDemand.toNumber(), recommendedQuantity: latest.recommendedQuantity,
            insight: latest.insight, modelVersion: latest.modelVersion, generatedAt: latest.generatedAt.toISOString() },
        }],
      })
      const empty = await fetch(ownerPath(other.restaurantId, targetDate), { headers: ownerHeaders })
      assert.equal(empty.status, 200)
      assert.deepEqual(await empty.json(), {
        targetDate, menus: [{ menuId: otherPayload.menus[0].menuId, menuName: otherPayload.menus[0].name, recommendation: null }],
      })
      await writeFile(resolve(directory, 'owner-dashboard.local.synthetic.json'), JSON.stringify({
        ...evidence, menuName: active.name, otherRestaurantId: other.restaurantId,
        unauthenticatedStatus: 401, unrelatedOwnerStatus: 404, insufficientHistoryRecommendation: null,
      }, null, 2) + '\n', 'utf8')
      // Kept separate from evidence and ignored by Git.
      await writeFile(resolve(directory, 'owner-dashboard.session.local.json'), JSON.stringify({
        session: ownerSession, email: owner.email, password: fixturePassword,
      }), 'utf8')
      console.log('Owner dashboard API verified against Prisma. Browser session saved locally.')
    }
  }
} finally {
  await prisma.$disconnect()
}
