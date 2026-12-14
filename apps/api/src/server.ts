// ==============================================================================
// SmartMatch Nexus — Point d'entrée du serveur Fastify
// ==============================================================================

import dotenv from 'dotenv'
import path from 'path'

// Chargement prioritaire du .env racine du monorepo, puis fallback local
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') })
dotenv.config({ path: path.resolve(process.cwd(), '../.env') })
dotenv.config({ path: path.resolve(process.cwd(), '.env') })

import { buildApp } from './app.js'
import { logger } from './lib/logger.js'
import { initStorage } from './services/storage.js'
import { initQueues } from './services/queue.js'
import { startJobRadarScheduler, stopJobRadarScheduler } from './services/job-radar-scheduler.js'

const PORT = Number(process.env['API_PORT'] ?? 4000)
const HOST = process.env['API_HOST'] ?? '0.0.0.0'

async function start(): Promise<void> {
  // Initialisation des services de fond
  await initStorage()
  await initQueues()
  startJobRadarScheduler()

  const app = await buildApp()

  try {
    await app.listen({ port: PORT, host: HOST })
    logger.info(
      { port: PORT, host: HOST, env: process.env['NODE_ENV'] },
      'SmartMatch Nexus API démarré'
    )
  } catch (err) {
    logger.error({ err }, 'Impossible de démarrer le serveur')
    process.exit(1)
  }
}

// Arrêt propre
async function shutdown(signal: string): Promise<void> {
  stopJobRadarScheduler()
  logger.info({ signal }, 'Signal reçu, arrêt du serveur...')
  process.exit(0)
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Exception non capturée')
  process.exit(1)
})
process.on('unhandledRejection', (reason) => {
  logger.fatal({ reason }, 'Promesse rejetée non gérée')
  process.exit(1)
})

start()
