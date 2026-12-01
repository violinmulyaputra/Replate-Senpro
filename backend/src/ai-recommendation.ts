import { timingSafeEqual } from 'node:crypto'
import express, { type RequestHandler } from 'express'
import { z } from 'zod'

const day = z.iso.date()
const recommendation = z.object({ menuId: z.number().int().positive(), restaurantId: z.number().int().positive(), targetDate: day, predictedDemand: z.number().min(0), recommendedQuantity: z.number().int().min(0), insight: z.string().min(1).max(1000), modelVersion: z.string().min(1).max(50), generatedAt: z.iso.datetime({ offset: true }) })
const payload = z.object({ schemaVersion: z.literal('1'), synthetic: z.boolean().optional(), recommendations: z.array(recommendation) })
export type RecommendationInput = z.infer<typeof recommendation>
export type AiStore = {
  trainingData(since: string): Promise<{ menus: unknown[]; productionRecords: unknown[]; surplusListings: unknown[] }>
  saveRecommendation(item: RecommendationInput): Promise<boolean>
  ownerRecommendations(ownerId: number, restaurantId: number, date: string): Promise<unknown[] | null>
}

export function jakartaDate(offset = 0) {
  return new Date(Date.now() + (7 * 60 * 60_000) + offset * 86_400_000).toISOString().slice(0, 10)
}

export function addAiRoutes(app: express.Express, store: AiStore, ownerOnly: RequestHandler, options: { apiKey?: string; limiter: RequestHandler }) {
  const authenticate: RequestHandler = (request, response, next) => {
    if (!options.apiKey) return response.status(503).json({ status: 503, title: 'AI integration is not configured.' })
    const actual = Buffer.from(request.header('x-api-key') ?? '')
    const expected = Buffer.from(options.apiKey)
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return response.status(401).json({ status: 401, title: 'Unauthorized.' })
    next()
  }
  app.get('/api/ai/training-data', options.limiter, authenticate, async (_request, response, next) => {
    try { response.json({ schemaVersion: '1', exportedAt: new Date().toISOString(), ...await store.trainingData(jakartaDate(-112)) }) } catch (error) { next(error) }
  })
  app.post('/api/ai/recommendations', options.limiter, authenticate, async (request, response, next) => {
    try {
      const parsed = payload.safeParse(request.body)
      if (!parsed.success) return response.status(400).json({ status: 400, title: 'Invalid recommendation data.' })
      if (parsed.data.synthetic) return response.status(422).json({ status: 422, title: 'Synthetic recommendations cannot be stored.' })
      let saved = 0
      const rejected: { menuId: number; reason: string }[] = []
      for (const item of parsed.data.recommendations) {
        if (await store.saveRecommendation(item)) saved++
        else rejected.push({ menuId: item.menuId, reason: 'Menu not found in restaurant.' })
      }
      return response.json({ saved, rejected })
    } catch (error) { next(error) }
  })
  app.get('/api/owner/restaurants/:restaurantId/production-recommendations', ownerOnly, async (request, response, next) => {
    try {
      const restaurantId = Number(request.params.restaurantId)
      const targetDate = request.query.date === undefined ? jakartaDate(1) : request.query.date
      if (!Number.isSafeInteger(restaurantId) || restaurantId < 1 || !day.safeParse(targetDate).success || typeof targetDate !== 'string') return response.status(400).json({ title: 'Invalid date or restaurant ID.' })
      const items = await store.ownerRecommendations(response.locals.ownerId as number, restaurantId, targetDate)
      return items ? response.json({ targetDate, items }) : response.status(404).json({ title: 'Restaurant not found.' })
    } catch (error) { next(error) }
  })
}
