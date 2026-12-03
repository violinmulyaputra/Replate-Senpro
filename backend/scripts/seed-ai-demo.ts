import { readFile } from 'node:fs/promises'
import { createDatabase } from '../src/database.js'
import { jakartaDate } from '../src/ai-recommendation.js'

const url = process.env.DATABASE_URL ?? ''
const host = /^sqlserver:\/\/([^:;/]+)(?::\d+)?(?:;|$)/i.exec(url)?.[1]?.toLowerCase()
if (host !== 'localhost' && host !== '127.0.0.1') {
  console.error('Demo seed requires a local DATABASE_URL host (localhost or 127.0.0.1).')
  process.exit(1)
}
const accounts = await readFile(new URL('../.env.demo-accounts', import.meta.url), 'utf8')
const email = /^\s*(?:export\s+)?OWNER_EMAIL\s*=\s*["']?([^"'\s#]+)["']?\s*$/m.exec(accounts)?.[1]
if (!email) throw new Error('OWNER_EMAIL is missing from .env.demo-accounts.')
const { prisma } = createDatabase(url)
try {
  const owner = await prisma.user.findUnique({ where: { email } })
  const restaurant = owner && await prisma.restaurant.findFirst({ where: { ownerId: owner.userId }, orderBy: { restaurantId: 'asc' }, include: { menus: { where: { isActive: true }, orderBy: { menuId: 'asc' } } } })
  if (!restaurant) throw new Error('Demo owner or restaurant not found.')
  for (const menu of restaurant.menus) {
    let inserted = 0
    let skipped = 0
    for (let n = 56; n >= 1; n--) {
      const date = new Date(`${jakartaDate(-n)}T00:00:00.000Z`)
      if (await prisma.productionRecord.findUnique({ where: { menuId_productionDate: { menuId: menu.menuId, productionDate: date } } })) { skipped++; continue }
      const seed = (menu.menuId * 1103515245 + Math.floor(date.getTime() / 86400000) * 12345) >>> 0
      const sold = 8 + menu.menuId % 23 + (date.getUTCDay() % 6 === 0 ? 5 : 0) + seed % 5
      const surplus = (seed >>> 4) % 7
      await prisma.productionRecord.create({ data: { menuId: menu.menuId, productionDate: date, soldQuantity: sold, surplusQuantity: surplus, producedQuantity: sold + surplus } })
      inserted++
    }
    console.log(`${menu.name}: ${inserted} inserted, ${skipped} skipped`)
  }
} finally { await prisma.$disconnect() }
