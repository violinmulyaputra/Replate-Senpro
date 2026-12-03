import type { Express, RequestHandler } from 'express'
import { z } from 'zod'

const dayMs = 86_400_000
const querySchema = z.strictObject({
  restaurantId: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(2_147_483_647)),
  from: z.iso.date(),
  to: z.iso.date(),
}).refine(({ from, to }) => {
  const span = Date.parse(to) - Date.parse(from)
  return from >= '0001-01-01' && span >= 0 && span < 112 * dayMs
})

export type TrainingDataFilter = z.infer<typeof querySchema>
export type TrainingDataStore = {
  listRestaurantIds(): Promise<number[]>
  exportHistory(filter: TrainingDataFilter): Promise<{
    menus: { menuId: number; restaurantId: number; name: string; normalPrice: number; isActive: boolean }[]
    productionRecords: { productionRecordId: number; menuId: number; productionDate: string; producedQuantity: number; soldQuantity: number; surplusQuantity: number; recordedAt: string }[]
    surplusListings: { surplusListingId: number; productionRecordId: number; rescuePrice: number; initialQuantity: number; availableQuantity: number; pickupStart: string; pickupEnd: string; status: string }[]
  } | null>
}

export function addTrainingDataRoute(app: Express, store: TrainingDataStore, requireService: RequestHandler) {
  app.get('/api/ai/restaurants', requireService, async (_request, response) => {
    const ids = await store.listRestaurantIds()
    return response.json({ restaurants: ids.map(restaurantId => ({ restaurantId })) })
  })

  app.get('/api/ai/training-data', requireService, async (request, response) => {
    const parsed = querySchema.safeParse(request.query)
    if (!parsed.success) {
      return response.status(400).json({ status: 400, title: 'Provide restaurantId and an inclusive from/to range of up to 112 days (YYYY-MM-DD).' })
    }
    const history = await store.exportHistory(parsed.data)
    if (!history) return response.status(404).json({ status: 404, title: 'Restaurant not found.' })
    return response.json({ schemaVersion: '1', synthetic: false, exportedAt: new Date().toISOString(), ...history })
  })
}
