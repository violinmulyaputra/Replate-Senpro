import type { Express, RequestHandler } from 'express'
import { z } from 'zod'

const restaurantIdSchema = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(2_147_483_647))
const querySchema = z.strictObject({ date: z.iso.date().refine(date => date >= '0001-01-01') })

export type OwnerRecommendationStore = {
  readForOwner(ownerId: number, restaurantId: number, targetDate: string): Promise<{
    menuId: number
    menuName: string
    category?: string
    photoUrl?: string | null
    recommendation: {
      predictedDemand: number
      recommendedQuantity: number
      insight: string
      modelVersion: string
      generatedAt: string
    } | null
  }[] | null>
}

export function addOwnerRecommendationRoute(app: Express, store: OwnerRecommendationStore, requireOwner: RequestHandler) {
  app.get('/api/owner/restaurants/:restaurantId/production-recommendations', requireOwner, async (request, response) => {
    response.set('Cache-Control', 'no-store')
    const restaurantId = restaurantIdSchema.safeParse(request.params.restaurantId)
    const query = querySchema.safeParse(request.query)
    if (!restaurantId.success || !query.success) {
      return response.status(400).json({ status: 400, title: 'ID restoran atau tanggal target tidak valid.' })
    }
    const date = query.data.date
    const menus = await store.readForOwner(response.locals.ownerId as number, restaurantId.data, date)
    if (!menus) return response.status(404).json({ status: 404, title: 'Restoran tidak ditemukan.' })
    return response.json({ targetDate: date, menus })
  })
}
