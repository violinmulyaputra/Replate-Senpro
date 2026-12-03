import { z } from 'zod'

const environmentSchema = z.object({
  DATABASE_URL: z.string().min(1),
  AI_TRAINING_API_KEY: z.string().regex(/^[\x21-\x7e]{32,256}$/).optional(),
  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1).default('Replate.Api'),
  JWT_AUDIENCE: z.string().min(1).default('Replate.Client'),
  JWT_EXPIRES_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),
  FRONTEND_URL: z.url().default('http://localhost:3000'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
  DEV_RESET_LINK_LOG: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.email().optional(),
  UPLOAD_DIR: z.string().min(1).default('uploads'),
  MENU_UPLOAD_DIR: z.string().min(1).default('menu-uploads'),
})

export function loadConfig(environment: NodeJS.ProcessEnv = process.env) {
  const value = environmentSchema.parse(environment)
  if (value.SMTP_HOST && (!value.SMTP_USER || !value.SMTP_PASSWORD || !value.SMTP_FROM)) {
    throw new Error('SMTP_USER, SMTP_PASSWORD, and SMTP_FROM are required when SMTP_HOST is set.')
  }
  return {
    databaseUrl: value.DATABASE_URL,
    aiTrainingApiKey: value.AI_TRAINING_API_KEY,
    frontendUrl: value.FRONTEND_URL,
    devResetLinkLog: value.DEV_RESET_LINK_LOG,
    trustProxy: value.TRUST_PROXY,
    port: value.PORT,
    smtp: value.SMTP_HOST ? {
      host: value.SMTP_HOST,
      port: value.SMTP_PORT,
      user: value.SMTP_USER!,
      password: value.SMTP_PASSWORD!,
      from: value.SMTP_FROM!,
    } : null,
    uploadDir: value.UPLOAD_DIR,
    menuUploadDir: value.MENU_UPLOAD_DIR,
    jwt: {
      secret: value.JWT_SECRET,
      issuer: value.JWT_ISSUER,
      audience: value.JWT_AUDIENCE,
      expiresMinutes: value.JWT_EXPIRES_MINUTES,
    },
  }
}
