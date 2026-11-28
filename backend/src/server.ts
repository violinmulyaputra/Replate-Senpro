import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { createDatabase } from './database.js'
import { createConsoleMailer, createMailer } from './mailer.js'
import path from 'node:path'

const config = loadConfig()
const isProduction = process.env.NODE_ENV === 'production'
const sendPasswordReset = config.smtp
  ? createMailer(config.smtp)
  : isProduction ? undefined : createConsoleMailer()
const { prisma, users, passwordResets, restaurants, menus, listings, marketplace } = createDatabase(config.databaseUrl)
const app = createApp({
  users,
  passwordResets,
  restaurants,
  uploadDir: config.uploadDir,
  menus,
  menuUploadDir: path.resolve(config.menuUploadDir),
  listings,
  marketplace,
  ...(sendPasswordReset ? { sendPasswordReset } : {}),
  jwt: config.jwt,
  frontendUrl: config.frontendUrl,
})
const server = app.listen(config.port, () => {
  console.log(`Replate API listening on port ${config.port}`)
})

async function shutdown() {
  server.close()
  await prisma.$disconnect()
}

process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
