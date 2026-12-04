import type { RecommendationStore } from './ai-recommendations.js'
import type { OwnerRecommendationStore } from './owner-recommendations.js'
import { Prisma, type PrismaClient } from './generated/prisma/client.js'

export function createRecommendationStore(prisma: PrismaClient): RecommendationStore & OwnerRecommendationStore {
  return {
    async readForOwner(ownerId, restaurantId, targetDate) {
      const restaurant = await prisma.restaurant.findFirst({
        where: { restaurantId, ownerId },
        select: {
          menus: {
            where: { isActive: true },
            orderBy: [{ name: 'asc' }, { menuId: 'asc' }],
            select: {
              menuId: true, name: true, category: true,
              photos: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } },
              productionRecommendations: {
                where: { targetDate: new Date(targetDate) },
                select: { predictedDemand: true, recommendedQuantity: true, insight: true, modelVersion: true, generatedAt: true },
              },
            },
          },
        },
      })
      return restaurant?.menus.map(({ menuId, name, category, photos, productionRecommendations: [row] }) => ({
        menuId,
        menuName: name,
        category,
        photoUrl: photos[0]?.url ?? null,
        recommendation: row ? {
          ...row, predictedDemand: row.predictedDemand.toNumber(), generatedAt: row.generatedAt.toISOString(),
        } : null,
      })) ?? null
    },
    async saveRun(run) {
      const ownership = [...run.recommendations, ...run.skipped]
      if (ownership.length === 0) return 'saved'
      const targetDate = new Date(run.targetDate)
      const generatedAt = new Date(run.generatedAt)
      const recommendations = [...run.recommendations].sort((a, b) => a.menuId - b.menuId)

      for (let attempt = 1; ; attempt++) {
        try {
          return await prisma.$transaction(async tx => {
            const menus = await tx.menu.findMany({
              where: { menuId: { in: ownership.map(row => row.menuId) } },
              select: { menuId: true, restaurantId: true },
            })
            const restaurantsByMenu = new Map(menus.map(menu => [menu.menuId, menu.restaurantId]))
            if (ownership.some(row => restaurantsByMenu.get(row.menuId) !== row.restaurantId)) return 'invalid-menu'

            for (const row of recommendations) {
              const data = {
                generatedAt, modelVersion: row.modelVersion, insight: row.insight,
                predictedDemand: new Prisma.Decimal(row.predictedDemand).toDecimalPlaces(2),
                recommendedQuantity: row.recommendedQuantity,
              }
              const key = { menuId: row.menuId, targetDate }
              const updated = await tx.productionRecommendation.updateMany({
                where: { ...key, generatedAt: { lt: generatedAt } },
                data,
              })
              if (updated.count > 0) continue

              // Zero rows updated can also mean an equal or newer row already exists.
              const existing = await tx.productionRecommendation.findUnique({
                where: { menuId_targetDate: key },
                select: { productionRecommendationId: true },
              })
              if (!existing) await tx.productionRecommendation.create({ data: { ...key, ...data } })
            }
            return 'saved'
          }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30_000 })
        } catch (error) {
          if (attempt === 3 || !(error instanceof Prisma.PrismaClientKnownRequestError) ||
              (error.code !== 'P2034' && error.code !== 'P2002')) throw error
        }
      }
    },
  }
}
