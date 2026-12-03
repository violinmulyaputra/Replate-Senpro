import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { RecommendationRun } from '../src/ai-recommendations.js'
import { createDatabase } from '../src/database.js'

const databaseUrl = process.env.DATABASE_URL
const apiKey = process.env.AI_TRAINING_API_KEY
const port = process.env.AI_TEST_PORT ?? '5053'
if (!databaseUrl || !/^sqlserver:\/\/(localhost|127\.0\.0\.1):14339;database=ReplateLocal;/i.test(databaseUrl)) {
  throw new Error('This runner writes fixtures only to ReplateLocal on port 14339.')
}
if (!apiKey || !/^\d{1,5}$/.test(port)) throw new Error('Set AI_TRAINING_API_KEY and a valid AI_TEST_PORT.')

const base = `http://127.0.0.1:${port}`
assert.equal((await fetch(`${base}/api/health`)).status, 200)
const aiDirectory = resolve('../ai-service')
const directory = resolve(aiDirectory, 'output')
const fixture = JSON.parse(await readFile(resolve(aiDirectory, 'fixtures/synthetic/training-data.synthetic.json'), 'utf8'))
assert.equal(fixture.synthetic, true)
const sourceMenu = fixture.menus.find((menu: { isActive: boolean }) => menu.isActive)
assert.ok(sourceMenu)
const { prisma } = createDatabase(databaseUrl)
const runId = randomUUID()

try {
  const { first, second, active, sparse } = await prisma.$transaction(async tx => {
    const owner = await tx.user.create({
      data: { name: 'AI Recommendation Fixture', email: `ai-recommendation-${runId}@replate.test`, passwordHash: 'fixture-login-disabled', role: 'RestaurantOwner' },
    })
    const restaurant = { ownerId: owner.userId, address: 'Fixture lokal', phone: '080000000000', isOpen: false }
    const first = await tx.restaurant.create({ data: { ...restaurant, name: `AI recommendation fixture ${runId}` } })
    const second = await tx.restaurant.create({ data: { ...restaurant, name: `AI recommendation isolation ${runId}` } })
    const menu = { restaurantId: first.restaurantId, description: 'Fixture sintetis lokal', normalPrice: 25000 }
    const active = await tx.menu.create({ data: { ...menu, name: 'Menu fixture AI' } })
    const sparse = await tx.menu.create({ data: { ...menu, name: 'Menu fixture tanpa histori' } })
    return { first, second, active, sparse }
  })

  const sourceRecords = fixture.productionRecords.filter((row: { menuId: number }) => row.menuId === sourceMenu.menuId)
  const input = {
    ...fixture,
    menus: [active, sparse].map(menu => ({
      menuId: menu.menuId, restaurantId: menu.restaurantId, name: menu.name, normalPrice: menu.normalPrice.toNumber(), isActive: menu.isActive,
    })),
    productionRecords: sourceRecords.map((row: object) => ({ ...row, menuId: active.menuId })),
    surplusListings: [],
  }
  const inputPath = resolve(directory, 'recommendation-input.local.synthetic.json')
  const outputPath = resolve(directory, 'recommendations.local.synthetic.json')
  await mkdir(directory, { recursive: true })
  await writeFile(inputPath, JSON.stringify(input), 'utf8')
  execFileSync(process.env.AI_TEST_PYTHON ?? 'python', [
    '-m', 'replate_ai', 'recommend', '--input', inputPath, '--output', outputPath,
    '--target-date', '2026-11-23', '--generated-at', '2026-11-22T19:00:00Z',
  ], { cwd: aiDirectory, env: { ...process.env, PYTHONPATH: resolve(aiDirectory, 'src') }, stdio: 'inherit' })

  const raw = await readFile(outputPath, 'utf8')
  const run: RecommendationRun = JSON.parse(raw)
  const recommendation = run.recommendations[0]
  const skipped = run.skipped[0]
  assert.equal(run.synthetic, true)
  assert.ok(recommendation && run.recommendations.length === 1 && recommendation.menuId === active.menuId)
  assert.ok(skipped && run.skipped.length === 1 && skipped.menuId === sparse.menuId)
  const post = (body: string, key?: string) => fetch(`${base}/api/ai/recommendations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key ? { 'x-api-key': key } : {}) },
    body,
  })
  assert.equal((await post(raw)).status, 401)
  assert.equal((await post(raw, 'incorrect-key')).status, 401)
  const invalid = { ...run, recommendations: [{ ...recommendation, recommendedQuantity: -1 }] }
  assert.equal((await post(JSON.stringify(invalid), apiKey)).status, 400)
  for (const fraction of ['.000100Z', '.000900Z']) {
    const generatedAt = `2026-11-22T19:00:00${fraction}`
    const subMillisecond = { ...run, generatedAt, recommendations: [{ ...recommendation, generatedAt }] }
    assert.equal((await post(JSON.stringify(subMillisecond), apiKey)).status, 400)
  }

  const where = { menuId: active.menuId, targetDate: new Date(run.targetDate) }
  const read = () => prisma.productionRecommendation.findUniqueOrThrow({ where: { menuId_targetDate: where } })
  const responses = await Promise.all([post(raw, apiKey), post(raw, apiKey)])
  for (const response of responses) {
    const body = await response.json()
    assert.equal(response.status, 200, JSON.stringify(body))
    assert.deepEqual(body, { saved: 1, skipped: 1 })
  }
  const stored = await read()
  assert.equal(stored.predictedDemand.toNumber(), recommendation.predictedDemand)
  assert.equal(stored.recommendedQuantity, recommendation.recommendedQuantity)
  assert.equal(stored.insight, recommendation.insight)
  assert.equal(stored.modelVersion, recommendation.modelVersion)
  assert.equal(stored.generatedAt.toISOString(), new Date(run.generatedAt).toISOString())
  assert.equal(await prisma.productionRecommendation.count({ where }), 1)
  assert.equal(await prisma.productionRecommendation.count({ where: { menuId: sparse.menuId } }), 0)

  const revision = (milliseconds: number, recommendedQuantity: number, targetDate = run.targetDate) => {
    const generatedAt = new Date(Date.parse(run.generatedAt) + milliseconds).toISOString()
    return { ...run, targetDate, generatedAt, recommendations: [{ ...recommendation, targetDate, generatedAt, recommendedQuantity }] }
  }
  const newer = revision(1, recommendation.recommendedQuantity + 1)
  const revised = newer.recommendations[0]!
  const crossRestaurant = { ...newer, skipped: [{ ...skipped, restaurantId: second.restaurantId }] }
  assert.equal((await post(JSON.stringify(crossRestaurant), apiKey)).status, 400)
  assert.equal((await read()).recommendedQuantity, stored.recommendedQuantity)
  const wrongOwner = { ...newer, recommendations: [{ ...revised, restaurantId: second.restaurantId }] }
  assert.equal((await post(JSON.stringify(wrongOwner), apiKey)).status, 400)
  assert.equal((await read()).recommendedQuantity, stored.recommendedQuantity)
  const updated = await post(JSON.stringify(newer), apiKey)
  assert.equal(updated.status, 200)
  const after = await read()
  assert.equal(after.productionRecommendationId, stored.productionRecommendationId)
  assert.equal(after.recommendedQuantity, revised.recommendedQuantity)
  assert.equal(after.generatedAt.toISOString(), newer.generatedAt)
  assert.equal((await post(raw, apiKey)).status, 200)
  assert.deepEqual(await read(), after)
  const sameTimestamp = revision(1, revised.recommendedQuantity + 10)
  const sameTimestampResponse = await post(JSON.stringify(sameTimestamp), apiKey)
  assert.equal(sameTimestampResponse.status, 200)
  assert.deepEqual(await sameTimestampResponse.json(), { saved: 1, skipped: 1 })
  assert.deepEqual(await read(), after)
  assert.equal(await prisma.productionRecommendation.count({ where }), 1)

  const concurrentDate = '2026-11-24'
  const olderConcurrent = revision(2, 30, concurrentDate)
  const newerConcurrent = revision(3, 31, concurrentDate)
  const concurrent = await Promise.all([
    post(JSON.stringify(newerConcurrent), apiKey),
    post(JSON.stringify(olderConcurrent), apiKey),
  ])
  for (const response of concurrent) assert.equal(response.status, 200, await response.text())
  const concurrentKey = { menuId: active.menuId, targetDate: new Date(concurrentDate) }
  const winner = await prisma.productionRecommendation.findUniqueOrThrow({ where: { menuId_targetDate: concurrentKey } })
  assert.equal(winner.generatedAt.toISOString(), newerConcurrent.generatedAt)
  assert.equal(winner.recommendedQuantity, newerConcurrent.recommendations[0]?.recommendedQuantity)
  assert.equal(await prisma.productionRecommendation.count({ where: concurrentKey }), 1)

  const summary = { synthetic: true, targetDate: run.targetDate, menuId: active.menuId, skippedMenuId: sparse.menuId,
    recommendationId: after.productionRecommendationId, rowCount: 1, originalQuantity: stored.recommendedQuantity,
    updatedQuantity: after.recommendedQuantity, concurrentResponses: responses.map(response => response.status),
    staleRetryPreservedNewer: true, equalTimestampPreservedExisting: true, subMillisecondPayloadsRejected: true,
    differentTimestampConcurrentResponses: concurrent.map(response => response.status),
    differentTimestampWinner: { generatedAt: winner.generatedAt.toISOString(), quantity: winner.recommendedQuantity, rowCount: 1 },
    unauthorizedRejected: true, invalidPayloadRejected: true, crossRestaurantRejected: true, skippedRowsStored: 0 }
  await writeFile(resolve(directory, 'recommendation-storage.local.synthetic.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8')
  console.log(JSON.stringify(summary, null, 2))
} finally {
  await prisma.$disconnect()
}
