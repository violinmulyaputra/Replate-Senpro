import express, { type Express, type RequestHandler } from 'express'
import { z } from 'zod'

const intMax = 2_147_483_647
const id = z.number().int().min(1).max(intMax)
const date = z.iso.date().refine(value => value >= '0001-01-01')
const instant = z.iso.datetime({ offset: true }).refine(value => {
  const time = Date.parse(value)
  return !/\.\d{4}/.test(value) &&
    time >= Date.parse('0001-01-01') && time <= Date.parse('9999-12-31T23:59:59.999Z')
})
const version = z.string().min(1).max(50)
const ownership = { menuId: id, restaurantId: id }
const schema = z.strictObject({
  schemaVersion: z.literal('1'),
  synthetic: z.boolean(),
  targetDate: date,
  generatedAt: instant,
  modelVersion: version,
  recommendations: z.array(z.strictObject({
    ...ownership,
    targetDate: date,
    generatedAt: instant,
    modelVersion: version,
    predictedDemand: z.number().min(0).lt(1e16),
    recommendedQuantity: z.number().int().min(0).max(intMax),
    insight: z.string().min(1).max(1000),
  })).max(1000),
  skipped: z.array(z.strictObject({
    ...ownership,
    code: z.literal('INSUFFICIENT_DATA'),
    reason: z.string().min(1),
  })).max(1000),
  validationIssues: z.array(z.record(z.string(), z.unknown())),
  config: z.record(z.string(), z.unknown()),
}).refine(run =>
  new Set([...run.recommendations, ...run.skipped].map(row => row.menuId)).size ===
    run.recommendations.length + run.skipped.length &&
  run.recommendations.every(row => row.targetDate === run.targetDate &&
    Date.parse(row.generatedAt) === Date.parse(run.generatedAt)) &&
  (run.recommendations.every(row => row.modelVersion === run.modelVersion) ||
    (run.config.predictor === 'ridge' && run.modelVersion.startsWith('mixed-experiment-v') &&
      run.recommendations.some(row => row.modelVersion.startsWith('ridge-experiment-v')) &&
      run.recommendations.some(row => !row.modelVersion.startsWith('ridge-experiment-v')))),
)

export type RecommendationRun = z.infer<typeof schema>
export type RecommendationStore = {
  saveRun(run: RecommendationRun): Promise<'saved' | 'invalid-menu'>
}

export function addRecommendationRoute(app: Express, store: RecommendationStore, requireService: RequestHandler, allowSynthetic: boolean) {
  app.post('/api/ai/recommendations', requireService, express.json({ limit: '256kb' }), async (request, response) => {
    const parsed = schema.safeParse(request.body)
    if (!parsed.success) return response.status(400).json({ status: 400, title: 'Invalid recommendation run.' })
    const run = parsed.data
    if (run.synthetic && !allowSynthetic) {
      return response.status(400).json({ status: 400, title: 'Synthetic recommendations require ReplateLocal.' })
    }
    if ((run.config.predictor === 'ridge' || /^(ridge|mixed)-experiment-v/.test(run.modelVersion)) &&
        (!allowSynthetic || !run.synthetic)) {
      return response.status(400).json({ status: 400, title: 'Ridge experiments require synthetic data in ReplateLocal.' })
    }
    if (await store.saveRun(run) === 'invalid-menu') {
      return response.status(400).json({ status: 400, title: 'A menu does not belong to the supplied restaurant.' })
    }
    return response.json({ saved: run.recommendations.length, skipped: run.skipped.length })
  })
}
