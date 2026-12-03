import type express from 'express'
import type { RequestHandler } from 'express'
import { z } from 'zod'
import type { Role } from './auth.js'

export type AccountProfile = {
  userId: number
  name: string
  email: string
  phone: string | null
  role: Role
}

export type ProfileChanges = { name: string; email: string; phone: string | null }

export type AccountStore = {
  find(userId: number): Promise<(AccountProfile & { passwordHash: string }) | null>
  /** Returns the updated profile, 'duplicate-email' when the email belongs to another user, or null if the user is gone. */
  updateProfile(userId: number, changes: ProfileChanges): Promise<AccountProfile | 'duplicate-email' | null>
  updatePassword(userId: number, passwordHash: string): Promise<boolean>
}

type PasswordTools = {
  hash(password: string): Promise<string>
  verify(password: string, hash: string | undefined): Promise<boolean>
}

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email().max(255),
  phone: z.string().trim().max(30).nullable().optional()
    .refine((value) => !value || /^\+?[\d\s-]{6,30}$/.test(value), 'Invalid phone number.'),
})

const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
})

const problem = (status: number, title: string) => ({ status, title })
const publicProfile = ({ userId, name, email, phone, role }: AccountProfile): AccountProfile => ({ userId, name, email, phone, role })

/** Account self-service for any signed-in user: read and edit the profile, change the password. */
export function addAccountRoutes(
  app: express.Express,
  store: AccountStore,
  signedIn: RequestHandler,
  passwords: PasswordTools,
  limiter: RequestHandler,
) {
  app.get('/api/account', signedIn, async (_request, response, next) => {
    try {
      const account = await store.find(response.locals.userId as number)
      return account ? response.json(publicProfile(account)) : response.status(404).json(problem(404, 'Account not found.'))
    } catch (error) {
      next(error)
    }
  })

  app.patch('/api/account', signedIn, async (request, response, next) => {
    try {
      const parsed = profileSchema.safeParse(request.body)
      if (!parsed.success) return response.status(400).json(problem(400, 'Invalid profile data.'))
      const phone = parsed.data.phone?.trim() || null
      const result = await store.updateProfile(response.locals.userId as number, {
        name: parsed.data.name,
        email: parsed.data.email.trim().toLowerCase(),
        phone,
      })
      if (result === 'duplicate-email') return response.status(409).json(problem(409, 'Email is already registered.'))
      return result ? response.json(publicProfile(result)) : response.status(404).json(problem(404, 'Account not found.'))
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/account/password', limiter, signedIn, async (request, response, next) => {
    try {
      const parsed = passwordSchema.safeParse(request.body)
      if (!parsed.success) return response.status(400).json(problem(400, 'Invalid password data.'))
      const userId = response.locals.userId as number
      const account = await store.find(userId)
      if (!account) return response.status(404).json(problem(404, 'Account not found.'))
      if (!(await passwords.verify(parsed.data.currentPassword, account.passwordHash))) {
        return response.status(400).json(problem(400, 'Current password is incorrect.'))
      }
      await store.updatePassword(userId, await passwords.hash(parsed.data.newPassword))
      return response.status(204).end()
    } catch (error) {
      next(error)
    }
  })
}
