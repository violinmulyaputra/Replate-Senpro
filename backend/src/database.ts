import { PrismaMssql } from '@prisma/adapter-mssql'
import { timingSafeEqual } from 'node:crypto'
import { DuplicateEmailError, type NewUser, type PasswordResetStore, type UserStore } from './app.js'
import { Prisma, PrismaClient } from './generated/prisma/client.js'
import type { TrainingDataStore } from './ai-training-data.js'
import type { AccountStore } from './account.js'
import type { Role } from './auth.js'
import type { ProfileChanges, RestaurantRecord, RestaurantStore } from './restaurant.js'
import { createPickupCode, type CustomerOrder, type MarketplaceListing, type MarketplaceStore, type OwnerOrder } from './marketplace.js'

function restaurantData(input: ProfileChanges): Prisma.RestaurantUncheckedUpdateManyInput {
  const { tags, ...fields } = input
  const data = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as Prisma.RestaurantUncheckedUpdateManyInput
  if (tags !== undefined) data.tagsJson = JSON.stringify(tags)
  return data
}

function restaurantRecord(record: Awaited<ReturnType<PrismaClient['restaurant']['findUnique']>>): RestaurantRecord {
  if (!record) throw new Error('Restaurant not found after write.')
  const { tagsJson, latitude, longitude, ...fields } = record
  return {
    ...fields,
    tags: JSON.parse(tagsJson) as string[],
    latitude: latitude?.toNumber() ?? null,
    longitude: longitude?.toNumber() ?? null,
  }
}

import type { MenuChanges, MenuRecord, MenuStore, ProductionRecord } from './menu-production.js'
import type { ListingRecord, ListingStore } from './surplus-listing.js'

function menuData(input: MenuChanges): Prisma.MenuUncheckedUpdateInput {
  const { allergens, dietTags, photos, ...fields } = input
  const data = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as Prisma.MenuUncheckedUpdateInput
  if (allergens !== undefined) data.allergensJson = JSON.stringify(allergens)
  if (dietTags !== undefined) data.dietTagsJson = JSON.stringify(dietTags)
  if (photos !== undefined) data.photos = { deleteMany: {}, create: photos.map((url, sortOrder) => ({ url, sortOrder })) }
  return data
}

type MenuWithPhotos = Awaited<ReturnType<PrismaClient['menu']['findFirst']>> & { photos: { url: string; sortOrder: number }[] }
function menuRecord(menu: MenuWithPhotos): MenuRecord {
  const { allergensJson, dietTagsJson, normalPrice, photos, ...fields } = menu
  return { ...fields, normalPrice: normalPrice.toNumber(), allergens: JSON.parse(allergensJson) as string[],
    dietTags: JSON.parse(dietTagsJson) as string[], photos: photos.map((photo) => photo.url) }
}

function productionRecord(record: { productionRecordId: number; menuId: number; productionDate: Date; producedQuantity: number; soldQuantity: number; surplusQuantity: number; recordedAt: Date }): ProductionRecord {
  return { ...record, productionDate: record.productionDate.toISOString().slice(0, 10) }
}

type ListingWithMenu = Prisma.SurplusListingGetPayload<{ include: { productionRecord: { include: { menu: true } } } }>
function listingRecord(listing: ListingWithMenu): ListingRecord {
  const { productionRecord, rescuePrice, pickupStart, pickupEnd, ...fields } = listing
  return { ...fields, rescuePrice: rescuePrice.toNumber(), pickupStart: pickupStart.toISOString(),
    pickupEnd: pickupEnd.toISOString(), restaurantId: productionRecord.menu.restaurantId,
    menuId: productionRecord.menuId, menuName: productionRecord.menu.name,
    productionDate: productionRecord.productionDate.toISOString().slice(0, 10),
    normalPrice: productionRecord.menu.normalPrice.toNumber(),
    status: listing.status as ListingRecord['status'] }
}

const listingInclude = { productionRecord: { include: { menu: true } } } as const
const marketplaceListingInclude = {
  productionRecord: {
    include: {
      menu: {
        include: {
          photos: { orderBy: { sortOrder: 'asc' as const }, select: { url: true } },
          restaurant: { select: { restaurantId: true, name: true, address: true, latitude: true, longitude: true, logoUrl: true, pickupDirections: true, phone: true } },
        },
      },
    },
  },
}
const orderInclude = {
  items: { include: { surplusListing: { include: marketplaceListingInclude } } },
  pickup: true,
}
const ownerOrderInclude = { ...orderInclude, customer: { select: { name: true } }, restaurant: { select: { name: true } } } as const

function marketplaceListing(record: Prisma.SurplusListingGetPayload<{ include: typeof marketplaceListingInclude }>): MarketplaceListing {
  const { productionRecord, ...listing } = record
  const { menu } = productionRecord
  const { photos, restaurant, allergensJson, dietTagsJson, normalPrice, ...menuFields } = menu
  const normal = normalPrice.toNumber()
  const rescue = listing.rescuePrice.toNumber()
  return {
    surplusListingId: listing.surplusListingId,
    menuId: menu.menuId,
    menuName: menu.name,
    description: menu.description,
    category: menu.category,
    normalPrice: normal,
    rescuePrice: rescue,
    discountPercent: normal > 0 ? Math.round((1 - rescue / normal) * 100) : 0,
    photos: photos.map((photo) => photo.url),
    allergens: JSON.parse(allergensJson) as string[],
    dietTags: JSON.parse(dietTagsJson) as string[],
    allergenNote: menuFields.allergenNote,
    restaurant: {
      restaurantId: restaurant.restaurantId,
      name: restaurant.name,
      address: restaurant.address,
      latitude: restaurant.latitude?.toNumber() ?? null,
      longitude: restaurant.longitude?.toNumber() ?? null,
      logoUrl: restaurant.logoUrl,
    },
    availableQuantity: listing.availableQuantity,
    pickupStart: listing.pickupStart.toISOString(),
    pickupEnd: listing.pickupEnd.toISOString(),
    pickupDirections: restaurant.pickupDirections,
    pickupInstructions: listing.pickupInstructions,
  }
}

function customerOrder(record: Prisma.OrderGetPayload<{ include: typeof orderInclude }>): CustomerOrder {
  return {
    orderId: record.orderId,
    restaurantId: record.restaurantId,
    status: record.status,
    totalAmount: record.totalAmount.toNumber(),
    orderedAt: record.orderedAt.toISOString(),
    restaurantNote: record.restaurantNote,
    // Pickup codes are single-use: only expose them while the pickup is still pending.
    pickupCode: record.pickup?.status === 'Pending' && record.status === 'Pending' ? record.pickup.pickupCode : null,
    estimatedPickupAt: record.pickup?.estimatedPickupAt.toISOString() ?? null,
    verifiedAt: record.pickup?.verifiedAt?.toISOString() ?? null,
    pickupStart: record.items.length ? new Date(Math.max(...record.items.map(item => item.surplusListing.pickupStart.getTime()))).toISOString() : null,
    pickupEnd: record.items.length ? new Date(Math.min(...record.items.map(item => item.surplusListing.pickupEnd.getTime()))).toISOString() : null,
    restaurant: record.items[0] ? (() => {
      const restaurant = record.items[0]!.surplusListing.productionRecord.menu.restaurant
      return { name: restaurant.name, address: restaurant.address, phone: restaurant.phone, latitude: restaurant.latitude?.toNumber() ?? null, longitude: restaurant.longitude?.toNumber() ?? null }
    })() : null,
    restaurantName: record.items[0]?.surplusListing.productionRecord.menu.restaurant.name ?? '',
    items: record.items.map((item) => ({
      photoUrl: item.surplusListing.productionRecord.menu.photos[0]?.url ?? null,
      menuName: item.surplusListing.productionRecord.menu.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice.toNumber(),
      subtotal: item.subtotal.toNumber(),
    })),
  }
}

function ownerOrder(record: Prisma.OrderGetPayload<{ include: typeof ownerOrderInclude }>): OwnerOrder {
  return {
    ...customerOrder(record),
    pickupCode: null,
    customerName: record.customer.name,
    restaurantName: record.restaurant.name,
    pickupStatus: record.pickup?.status ?? null,
    verifiedAt: record.pickup?.verifiedAt?.toISOString() ?? null,
  }
}

class CheckoutUnavailable extends Error {}

export function createDatabase(databaseUrl: string) {
  const prisma = new PrismaClient({ adapter: new PrismaMssql(databaseUrl) })
  const users: UserStore = {
    async findByEmail(email) {
      const user = await prisma.user.findUnique({ where: { email } })
      return user ? { ...user, role: user.role as 'Customer' | 'RestaurantOwner' } : null
    },
    async create(input: NewUser) {
      try {
        const user = await prisma.user.create({ data: input })
        return { ...user, role: user.role as 'Customer' | 'RestaurantOwner' }
      } catch (error) {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
          throw new DuplicateEmailError()
        }
        throw error
      }
    },
  }
  const accounts: AccountStore = {
    async find(userId) {
      const user = await prisma.user.findUnique({ where: { userId } })
      return user ? { userId: user.userId, name: user.name, email: user.email, phone: user.phone, role: user.role as Role, passwordHash: user.passwordHash } : null
    },
    async updateProfile(userId, changes) {
      try {
        const user = await prisma.user.update({ where: { userId }, data: changes })
        return { userId: user.userId, name: user.name, email: user.email, phone: user.phone, role: user.role as Role }
      } catch (error) {
        const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null
        if (code === 'P2002') return 'duplicate-email'
        if (code === 'P2025') return null
        throw error
      }
    },
    async updatePassword(userId, passwordHash) {
      const result = await prisma.user.updateMany({ where: { userId }, data: { passwordHash } })
      return result.count === 1
    },
  }
  const passwordResets: PasswordResetStore = {
    async create(userId, tokenHash, expiresAt) {
      await prisma.passwordResetToken.create({ data: { userId, tokenHash, expiresAt } })
    },
    async consume(tokenHash, passwordHash, now) {
      return prisma.$transaction(async (tx) => {
        const token = await tx.passwordResetToken.findUnique({ where: { tokenHash } })
        if (!token || token.usedAt || token.expiresAt <= now) return false
        const consumed = await tx.passwordResetToken.updateMany({
          where: { passwordResetTokenId: token.passwordResetTokenId, usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        })
        if (consumed.count !== 1) return false
        await tx.user.update({ where: { userId: token.userId }, data: { passwordHash } })
        return true
      })
    },
  }
  const restaurants: RestaurantStore = {
    async list(ownerId) {
      const records = await prisma.restaurant.findMany({ where: { ownerId }, orderBy: { createdAt: 'asc' } })
      return records.map(restaurantRecord)
    },
    async create(ownerId, input) {
      const record = await prisma.restaurant.create({ data: { ...restaurantData(input), ownerId, name: input.name, address: input.address, phone: input.phone } as Prisma.RestaurantUncheckedCreateInput })
      return restaurantRecord(record)
    },
    async update(ownerId, restaurantId, input) {
      const changed = await prisma.restaurant.updateMany({
        where: { ownerId, restaurantId },
        data: restaurantData(input),
      })
      if (changed.count === 0) return null
      return restaurantRecord(await prisma.restaurant.findUnique({ where: { restaurantId } }))
    },
  }
  const menus: MenuStore = {
    async list(ownerId, restaurantId) {
      if (!await prisma.restaurant.findFirst({ where: { restaurantId, ownerId }, select: { restaurantId: true } })) return null
      const records = await prisma.menu.findMany({ where: { restaurantId }, include: { photos: { orderBy: { sortOrder: 'asc' } } }, orderBy: { createdAt: 'desc' } })
      return records.map(menuRecord)
    },
    async create(ownerId, restaurantId, input) {
      if (!await prisma.restaurant.findFirst({ where: { restaurantId, ownerId }, select: { restaurantId: true } })) return null
      const { photos, allergens, dietTags, ...fields } = input
      const record = await prisma.menu.create({ data: { ...fields, restaurantId,
        allergensJson: JSON.stringify(allergens), dietTagsJson: JSON.stringify(dietTags),
        photos: { create: photos.map((url, sortOrder) => ({ url, sortOrder })) } },
      include: { photos: { orderBy: { sortOrder: 'asc' } } } })
      return menuRecord(record)
    },
    async update(ownerId, menuId, input) {
      return prisma.$transaction(async (tx) => {
        const current = await tx.menu.findFirst({ where: { menuId, restaurant: { ownerId } }, select: { menuId: true } })
        if (!current) return null
        const record = await tx.menu.update({ where: { menuId }, data: menuData(input), include: { photos: { orderBy: { sortOrder: 'asc' } } } })
        return menuRecord(record)
      })
    },
    async production(ownerId, restaurantId, date) {
      if (!await prisma.restaurant.findFirst({ where: { restaurantId, ownerId }, select: { restaurantId: true } })) return null
      const records = await prisma.productionRecord.findMany({ where: { menu: { restaurantId }, productionDate: new Date(`${date}T00:00:00.000Z`) } })
      return records.map(productionRecord)
    },
    async productionHistory(ownerId, restaurantId, filters) {
      if (!await prisma.restaurant.findFirst({ where: { restaurantId, ownerId }, select: { restaurantId: true } })) return null
      const records = await prisma.productionRecord.findMany({
        where: { menu: { restaurantId },
          ...(filters.menuId ? { menuId: filters.menuId } : {}),
          productionDate: {
            ...(filters.from ? { gte: new Date(`${filters.from}T00:00:00.000Z`) } : {}),
            ...(filters.to ? { lte: new Date(`${filters.to}T00:00:00.000Z`) } : {}),
          },
        }, orderBy: [{ productionDate: 'desc' }, { productionRecordId: 'desc' }], ...(filters.limit !== undefined ? { take: filters.limit } : {}),
      })
      return records.map(productionRecord)
    },
    async upsertProduction(ownerId, menuId, date, input) {
      return prisma.$transaction(async (tx) => {
        if (!await tx.menu.findFirst({ where: { menuId, restaurant: { ownerId } }, select: { menuId: true } })) return null
        const productionDate = new Date(`${date}T00:00:00.000Z`)
        const existing = await tx.productionRecord.findUnique({ where: { menuId_productionDate: { menuId, productionDate } }, select: { productionRecordId: true } })
        if (existing) {
          const listings = await tx.surplusListing.findMany({ where: { productionRecordId: existing.productionRecordId }, select: { initialQuantity: true, availableQuantity: true, status: true } })
          const reserved = listings.reduce((total, row) => total + (row.status === 'Active' ? row.initialQuantity : row.initialQuantity - row.availableQuantity), 0)
          if (input.surplusQuantity < reserved) return 'invalid'
        }
        const record = await tx.productionRecord.upsert({ where: { menuId_productionDate: { menuId, productionDate } },
          create: { menuId, productionDate, ...input }, update: input })
        return productionRecord(record)
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    },
    async gallery(ownerId) {
      const photos = await prisma.menuPhoto.findMany({ where: { menu: { restaurant: { ownerId } } }, select: { url: true }, distinct: ['url'] })
      return photos.map((photo) => photo.url)
    },
  }
  const listings: ListingStore = {
    async list(ownerId, restaurantId, limit) {
      if (!await prisma.restaurant.findFirst({ where: { restaurantId, ownerId }, select: { restaurantId: true } })) return null
      const rows = await prisma.surplusListing.findMany({ where: { productionRecord: { menu: { restaurantId } } }, include: listingInclude, orderBy: { createdAt: 'desc' }, ...(limit !== undefined ? { take: limit } : {}) })
      return rows.map(listingRecord)
    },
    async get(ownerId, listingId) {
      const row = await prisma.surplusListing.findFirst({ where: { surplusListingId: listingId, productionRecord: { menu: { restaurant: { ownerId } } } }, include: listingInclude })
      return row ? listingRecord(row) : null
    },
    async create(ownerId, restaurantId, input) {
      return prisma.$transaction(async (tx) => {
        const production = await tx.productionRecord.findFirst({
          where: { productionRecordId: input.productionRecordId, menu: { restaurant: { restaurantId, ownerId }, isActive: true } },
          select: { surplusQuantity: true, menu: { select: { normalPrice: true } } },
        })
        if (!production) return null
        if (input.rescuePrice >= production.menu.normalPrice.toNumber()) return 'invalid'
        const existing = await tx.surplusListing.findMany({ where: { productionRecordId: input.productionRecordId }, select: { initialQuantity: true, availableQuantity: true, status: true } })
        const reserved = existing.reduce((total, row) => total + (row.status === 'Active' ? row.initialQuantity : row.initialQuantity - row.availableQuantity), 0)
        if (input.status !== 'Draft' && reserved + input.initialQuantity > production.surplusQuantity) return 'invalid'
        const row = await tx.surplusListing.create({ data: {
          productionRecordId: input.productionRecordId, rescuePrice: input.rescuePrice,
          initialQuantity: input.initialQuantity, availableQuantity: input.initialQuantity,
          pickupStart: new Date(input.pickupStart), pickupEnd: new Date(input.pickupEnd),
          pickupInstructions: input.pickupInstructions ?? null, status: input.status ?? 'Active',
        }, include: listingInclude })
        return listingRecord(row)
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    },
    async update(ownerId, listingId, input) {
      return prisma.$transaction(async (tx) => {
        const current = await tx.surplusListing.findFirst({ where: { surplusListingId: listingId, productionRecord: { menu: { restaurant: { ownerId } } } }, include: listingInclude })
        if (!current) return null
        if (current.status === 'Closed') return 'invalid'
        if ((input.rescuePrice ?? current.rescuePrice.toNumber()) >= current.productionRecord.menu.normalPrice.toNumber()) return 'invalid'
        const sold = current.initialQuantity - current.availableQuantity
        if (sold > 0 && (input.pickupStart !== undefined || input.pickupEnd !== undefined)) return 'invalid'
        const initialQuantity = input.initialQuantity ?? current.initialQuantity
        if (initialQuantity < sold) return 'invalid'
        const start = input.pickupStart ?? current.pickupStart.toISOString()
        const end = input.pickupEnd ?? current.pickupEnd.toISOString()
        if (new Date(start).getTime() <= Date.now() || new Date(end).getTime() <= new Date(start).getTime()) return 'invalid'
        const siblings = await tx.surplusListing.findMany({ where: { productionRecordId: current.productionRecordId, surplusListingId: { not: listingId } }, select: { initialQuantity: true, availableQuantity: true, status: true } })
        const reserved = siblings.reduce((total, row) => total + (row.status === 'Active' ? row.initialQuantity : row.initialQuantity - row.availableQuantity), 0)
        const status = input.status ?? current.status
        if (status === 'Active' && reserved + initialQuantity > current.productionRecord.surplusQuantity) return 'invalid'
        const row = await tx.surplusListing.update({ where: { surplusListingId: listingId }, data: {
          ...(input.rescuePrice === undefined ? {} : { rescuePrice: input.rescuePrice }),
          initialQuantity, availableQuantity: initialQuantity - sold,
          pickupStart: new Date(start), pickupEnd: new Date(end),
          ...(input.pickupInstructions === undefined ? {} : { pickupInstructions: input.pickupInstructions }),
          status,
        }, include: listingInclude })
        return listingRecord(row)
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    },
    async close(ownerId, listingId) {
      const result = await prisma.surplusListing.updateMany({ where: { surplusListingId: listingId, productionRecord: { menu: { restaurant: { ownerId } } } }, data: { status: 'Closed' } })
      if (!result.count) return null
      const row = await prisma.surplusListing.findUniqueOrThrow({ where: { surplusListingId: listingId }, include: listingInclude })
      return listingRecord(row)
    },
  }
  const marketplace: MarketplaceStore = {
    async listListings(filter, now) {
      const menu: Prisma.MenuWhereInput = { isActive: true, restaurant: { isOpen: true } }
      if (filter.category) menu.category = { equals: filter.category }
      if (filter.search) menu.OR = [
        { name: { contains: filter.search } },
        { description: { contains: filter.search } },
        { restaurant: { name: { contains: filter.search } } },
      ]
      const rows = await prisma.surplusListing.findMany({
        where: {
          status: 'Active', availableQuantity: { gt: 0 }, pickupStart: { gt: now }, pickupEnd: { gt: now },
          productionRecord: { menu },
        },
        include: marketplaceListingInclude,
        orderBy: { pickupStart: 'asc' },
        take: filter.limit ?? 100,
      })
      return rows.map(marketplaceListing)
    },
    async getListing(listingId, now) {
      const row = await prisma.surplusListing.findFirst({
        where: {
          surplusListingId: listingId, status: 'Active', availableQuantity: { gt: 0 },
          pickupStart: { gt: now }, pickupEnd: { gt: now },
          productionRecord: { menu: { isActive: true, restaurant: { isOpen: true } } },
        },
        include: marketplaceListingInclude,
      })
      return row ? marketplaceListing(row) : null
    },
    async getRestaurant(restaurantId, now) {
      const restaurant = await prisma.restaurant.findUnique({
        where: { restaurantId },
        select: {
          restaurantId: true, name: true, description: true, address: true, latitude: true, longitude: true,
          logoUrl: true, coverUrl: true, tagsJson: true, pickupDirections: true, isOpen: true,
        },
      })
      if (!restaurant) return null
      const rows = restaurant.isOpen ? await prisma.surplusListing.findMany({
        where: {
          status: 'Active', availableQuantity: { gt: 0 }, pickupStart: { gt: now }, pickupEnd: { gt: now },
          productionRecord: { menu: { isActive: true, restaurantId } },
        },
        include: marketplaceListingInclude,
        orderBy: { pickupStart: 'asc' },
        take: 100,
      }) : []
      const { tagsJson, latitude, longitude, ...profile } = restaurant
      return {
        ...profile,
        latitude: latitude?.toNumber() ?? null,
        longitude: longitude?.toNumber() ?? null,
        tags: JSON.parse(tagsJson) as string[],
        listings: rows.map(marketplaceListing),
      }
    },
    async createOrder(customerId, items, now, restaurantNote) {
      try {
        return await prisma.$transaction(async (tx) => {
          const rows = []
          let restaurantId: number | null = null
          const listings = await tx.surplusListing.findMany({
            where: {
              surplusListingId: { in: items.map((item) => item.surplusListingId) }, status: 'Active',
              pickupStart: { gt: now }, pickupEnd: { gt: now },
              productionRecord: { menu: { isActive: true, restaurant: { isOpen: true } } },
            },
            include: marketplaceListingInclude,
          })
          for (const item of items) {
            const row = listings.find((listing) => listing.surplusListingId === item.surplusListingId)
            if (!row || row.availableQuantity < item.quantity) return null
            const currentRestaurantId = row.productionRecord.menu.restaurantId
            if (restaurantId !== null && restaurantId !== currentRestaurantId) return null
            restaurantId = currentRestaurantId
            rows.push({ row, item })
          }

          const starts = rows.map(({ row }) => row.pickupStart.getTime())
          const ends = rows.map(({ row }) => row.pickupEnd.getTime())
          const pickupStart = new Date(Math.max(...starts))
          const pickupEnd = Math.min(...ends)
          if (pickupStart.getTime() >= pickupEnd) return null

          const orderItems = []
          for (const { row, item } of rows) {
            const allocated = await tx.surplusListing.updateMany({
              where: {
                surplusListingId: item.surplusListingId, status: 'Active', availableQuantity: { gte: item.quantity },
                pickupStart: { gt: now }, pickupEnd: { gt: now },
                productionRecord: { menu: { isActive: true, restaurant: { isOpen: true } } },
              },
              data: { availableQuantity: { decrement: item.quantity } },
            })
            if (allocated.count !== 1) throw new CheckoutUnavailable()
            const unitPrice = row.rescuePrice
            orderItems.push({ surplusListingId: item.surplusListingId, quantity: item.quantity, unitPrice, subtotal: unitPrice.mul(item.quantity) })
          }
          const totalAmount = orderItems.slice(1).reduce((total, item) => total.add(item.subtotal), orderItems[0]!.subtotal)
          const order = await tx.order.create({
            data: {
              customerId,
              restaurantId: restaurantId!,
              status: 'Pending',
              totalAmount,
              restaurantNote: restaurantNote || null,
              items: { create: orderItems },
              pickup: { create: { pickupCode: createPickupCode(), estimatedPickupAt: pickupStart, status: 'Pending' } },
            },
            include: orderInclude,
          })
          return customerOrder(order)
        })
      } catch (error) {
        if (error instanceof CheckoutUnavailable) return null
        throw error
      }
    },
    async listOrders(customerId, limit) {
      const rows = await prisma.order.findMany({ where: { customerId }, include: orderInclude, orderBy: { orderedAt: 'desc' }, ...(limit !== undefined ? { take: limit } : {}) })
      return rows.map(customerOrder)
    },
    async getOrder(customerId, orderId) {
      const row = await prisma.order.findFirst({ where: { orderId, customerId }, include: orderInclude })
      return row ? customerOrder(row) : null
    },
    async listOwnerOrders(ownerId, limit) {
      const rows = await prisma.order.findMany({ where: { restaurant: { ownerId } }, include: ownerOrderInclude, orderBy: { orderedAt: 'desc' }, ...(limit !== undefined ? { take: limit } : {}) })
      return rows.map(ownerOrder)
    },
    async verifyPickup(ownerId, orderId, pickupCode, now) {
      return prisma.$transaction(async (tx) => {
        const order = await tx.order.findFirst({ where: { orderId, restaurant: { ownerId } }, include: ownerOrderInclude })
        if (!order) return 'not-found'
        if (!order.pickup) return 'invalid-status'
        const storedCode = Buffer.from(order.pickup.pickupCode)
        const submittedCode = Buffer.from(pickupCode)
        if (storedCode.length !== submittedCode.length || !timingSafeEqual(storedCode, submittedCode)) return 'invalid-code'
        if (order.status === 'Cancelled') return 'cancelled'
        if (order.pickup.verifiedAt || order.pickup.status !== 'Pending') return 'already-verified'
        if (order.status !== 'Pending') return 'invalid-status'

        const pickup = await tx.pickup.updateMany({
          where: { pickupId: order.pickup.pickupId, pickupCode, verifiedAt: null, status: 'Pending' },
          data: { verifiedAt: now, status: 'Verified' },
        })
        if (pickup.count !== 1) return 'already-verified'
        const changed = await tx.order.updateMany({ where: { orderId, status: 'Pending' }, data: { status: 'Completed' } })
        if (changed.count !== 1) throw new Error('Order status changed while verifying pickup.')
        const updated = await tx.order.findUniqueOrThrow({ where: { orderId }, include: ownerOrderInclude })
        return ownerOrder(updated)
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    },
  }
  const aiTraining: TrainingDataStore = {
    async listRestaurantIds() {
      const restaurants = await prisma.restaurant.findMany({
        where: { menus: { some: { isActive: true } } },
        select: { restaurantId: true },
        orderBy: { restaurantId: 'asc' },
      })
      return restaurants.map(row => row.restaurantId)
    },
    async exportHistory({ restaurantId, from, to }) {
      const restaurant = await prisma.restaurant.findUnique({
        where: { restaurantId },
        select: {
          menus: {
            where: { isActive: true },
            orderBy: { menuId: 'asc' },
            select: {
              menuId: true, restaurantId: true, name: true, normalPrice: true, isActive: true,
              productionRecords: {
                where: { productionDate: { gte: new Date(from), lte: new Date(to) } },
                orderBy: { productionDate: 'asc' },
                select: {
                  productionRecordId: true, menuId: true, productionDate: true, producedQuantity: true,
                  soldQuantity: true, surplusQuantity: true, recordedAt: true,
                  surplusListings: {
                    orderBy: { surplusListingId: 'asc' },
                    select: {
                      surplusListingId: true, productionRecordId: true, rescuePrice: true,
                      initialQuantity: true, availableQuantity: true, pickupStart: true, pickupEnd: true, status: true,
                    },
                  },
                },
              },
            },
          },
        },
      })
      if (!restaurant) return null
      return {
        menus: restaurant.menus.map(({ productionRecords: _records, normalPrice, ...menu }) => ({
          ...menu, normalPrice: normalPrice.toNumber(),
        })),
        productionRecords: restaurant.menus.flatMap(menu => menu.productionRecords.map(
          ({ surplusListings: _listings, productionDate, recordedAt, ...record }) => ({
            ...record, productionDate: productionDate.toISOString().slice(0, 10), recordedAt: recordedAt.toISOString(),
          }),
        )),
        surplusListings: restaurant.menus.flatMap(menu => menu.productionRecords.flatMap(
          record => record.surplusListings.map(({ rescuePrice, pickupStart, pickupEnd, ...listing }) => ({
            ...listing, rescuePrice: rescuePrice.toNumber(), pickupStart: pickupStart.toISOString(), pickupEnd: pickupEnd.toISOString(),
          })),
        )),
      }
    },
  }

  return { prisma, users, accounts, passwordResets, restaurants, menus, listings, marketplace, aiTraining }
}
