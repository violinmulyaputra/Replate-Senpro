import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { createDatabase } from './database.js'
import { selectPasswordResetSender } from './mailer.js'
import { createRecommendationStore } from './ai-recommendation-store.js'
import path from 'node:path'

const config = loadConfig()
const sendPasswordReset = selectPasswordResetSender(config)
const { prisma, users, accounts, passwordResets, restaurants, menus, listings, marketplace, aiTraining } = createDatabase(config.databaseUrl)
const recommendationStore = createRecommendationStore(prisma)
const app = createApp({
  users,
  accounts,
  passwordResets,
  restaurants,
  uploadDir: config.uploadDir,
  menus,
  menuUploadDir: path.resolve(config.menuUploadDir),
  listings,
  marketplace,
  ownerRecommendations: recommendationStore,
  ...(config.aiTrainingApiKey ? {
    aiTraining: { store: aiTraining, apiKey: config.aiTrainingApiKey },
    aiRecommendations: {
      store: recommendationStore,
      apiKey: config.aiTrainingApiKey,
      allowSynthetic: /^sqlserver:\/\/(localhost|127\.0\.0\.1):14339;database=ReplateLocal;/i.test(config.databaseUrl),
    },
  } : {}),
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
