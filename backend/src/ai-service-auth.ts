import { createHash, timingSafeEqual } from 'node:crypto'
import type { RequestHandler } from 'express'

const digest = (value: string) => createHash('sha256').update(value).digest()

export function requireAiService(apiKey: string): RequestHandler {
  const expected = digest(apiKey)
  return (request, response, next) => {
    response.set('Cache-Control', 'no-store')
    const supplied = request.get('x-api-key')
    if (!supplied || !timingSafeEqual(digest(supplied), expected)) {
      return response.status(401).json({ status: 401, title: 'Unauthorized.' })
    }
    next()
  }
}
