import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { createDatabase } from './database.js'
import { selectPasswordResetSender } from './mailer.js'
import path from 'node:path'

const config = loadConfig()
const sendPasswordReset = selectPasswordResetSender(config)
const { prisma, users, passwordResets, restaurants, menus, listings, marketplace, ai } = createDatabase(config.databaseUrl)
const app = createApp({
  users,
  passwordResets,
  restaurants,
  uploadDir: config.uploadDir,
  menus,
  menuUploadDir: path.resolve(config.menuUploadDir),
  listings,
  marketplace,
  ai,
  aiApiKey: config.aiApiKey,
  ...(sendPasswordReset ? { sendPasswordReset } : {}),
  jwt: config.jwt,
  frontendUrl: config.frontendUrl,
  trustProxy: config.trustProxy,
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
