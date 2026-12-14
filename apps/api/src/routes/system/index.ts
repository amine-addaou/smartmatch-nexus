// ==============================================================================
// SmartMatch Nexus — Routes Système (Santé, État, Readiness & Liveness)
// GET /api/v1/system/health
// GET /api/v1/system/ready
// GET /api/v1/system/live
// GET /api/v1/system/features
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { getDatabase } from '@smartmatch/database'
import { sql } from 'drizzle-orm'
import { getAIProvider } from '@smartmatch/ai'
import { logger } from '../../lib/logger.js'
import {
  getJobRadarStatus,
  runJobRadarCycle,
  runScheduledBriefing,
} from '../../services/job-radar-scheduler.js'

const systemLogger = logger.child({ module: 'system-routes' })

export const systemRoutes: FastifyPluginAsync = async (app) => {
  // ===========================================================================
  // GET /api/v1/system/health (Bilan de santé complet)
  // ===========================================================================
  app.get('/health', {
    schema: {
      tags: ['system'],
      summary: 'Bilan de santé complet des dépendances (DB, IA, Mémoire)',
    },
  }, async (_request, reply) => {
    const startTime = Date.now()
    const db = getDatabase()

    let dbOk = false
    let dbLatencyMs = 0
    try {
      const dbStart = Date.now()
      await db.execute(sql`SELECT 1`)
      dbLatencyMs = Date.now() - dbStart
      dbOk = true
    } catch (err: any) {
      systemLogger.error({ err: err.message }, 'Erreur lors du healthcheck DB')
    }

    let aiStatus = 'unknown'
    try {
      const provider = getAIProvider()
      aiStatus = `${provider.name} (actif)`
    } catch {
      aiStatus = 'fallback-disabled'
    }

    const memoryUsage = process.memoryUsage()
    const uptimeSec = Math.floor(process.uptime())

    const isHealthy = dbOk

    return reply.status(isHealthy ? 200 : 503).send({
      success: isHealthy,
      data: {
        status: isHealthy ? 'healthy' : 'unhealthy',
        timestamp: new Date().toISOString(),
        uptimeSeconds: uptimeSec,
        totalDurationMs: Date.now() - startTime,
        checks: {
          database: {
            status: dbOk ? 'up' : 'down',
            latencyMs: dbLatencyMs,
          },
          ai: {
            status: aiStatus,
          },
          memory: {
            heapUsedMb: Math.round(memoryUsage.heapUsed / 1024 / 1024),
            heapTotalMb: Math.round(memoryUsage.heapTotal / 1024 / 1024),
            rssMb: Math.round(memoryUsage.rss / 1024 / 1024),
          },
        },
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/system/ready (Sonde de préparation Kubernetes / Docker)
  // ===========================================================================
  app.get('/ready', {
    schema: {
      tags: ['system'],
      summary: 'Sonde de readiness pour orchestration de conteneurs',
    },
  }, async (_request, reply) => {
    try {
      const db = getDatabase()
      await db.execute(sql`SELECT 1`)
      return reply.send({ status: 'ready' })
    } catch {
      return reply.status(503).send({ status: 'not_ready' })
    }
  })

  // ===========================================================================
  // GET /api/v1/system/live (Sonde de vie Kubernetes / Docker)
  // ===========================================================================
  app.get('/live', {
    schema: {
      tags: ['system'],
      summary: 'Sonde de liveness pour orchestration',
    },
  }, async (_request, reply) => {
    return reply.send({ status: 'alive' })
  })

  // ===========================================================================
  // GET /api/v1/system/features (Feature flags et informations publiques)
  // ===========================================================================
  app.get('/features', {
    schema: {
      tags: ['system'],
      summary: 'Obtenir la configuration des fonctionnalités actives',
    },
  }, async (_request, reply) => {
    return reply.send({
      success: true,
      data: {
        version: '1.0.0',
        environment: process.env['NODE_ENV'] ?? 'development',
        features: {
          aiCVExtraction: true,
          hybridMatching: true,
          ghostMode: true,
          freeMode: true,
          telegramBot: Boolean(process.env['TELEGRAM_BOT_TOKEN']),
          whatsappApi: Boolean(process.env['WHATSAPP_TOKEN']),
          stripePayments: false,
        },
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/system/radar-status — État du Radar Emploi IA (5 min)
  // ===========================================================================
  app.get('/radar-status', {
    schema: {
      tags: ['system'],
      summary: 'Statut du planificateur Radar Emploi IA (cycle 5 minutes)',
    },
  }, async (_request, reply) => {
    return reply.send({
      success: true,
      data: getJobRadarStatus(),
    })
  })

  // ===========================================================================
  // POST /api/v1/system/cron/job-radar — Déclencheur Cron (Vercel / Railway)
  // ===========================================================================
  app.post('/cron/job-radar', {
    schema: {
      tags: ['system'],
      summary: 'Déclenche un cycle du Radar Emploi IA (sécurisé par CRON_SECRET)',
    },
  }, async (request, reply) => {
    const cronSecret = process.env['CRON_SECRET']
    if (cronSecret) {
      const auth = String(request.headers['authorization'] || '')
      const headerSecret = String(request.headers['x-cron-secret'] || '')
      if (auth !== `Bearer ${cronSecret}` && headerSecret !== cronSecret) {
        return reply.status(401).send({ success: false, error: { code: 'UNAUTHORIZED', message: 'CRON_SECRET invalide' } })
      }
    }
    const result = await runJobRadarCycle()
    return reply.send({ success: true, data: result })
  })

  // ===========================================================================
  // POST /api/v1/system/cron/briefing — Daily / Weekly Briefing Cron
  // ===========================================================================
  app.post('/cron/briefing', {
    schema: {
      tags: ['system'],
      summary: 'Déclenche le briefing carrière quotidien ou hebdomadaire (sécurisé par CRON_SECRET)',
    },
  }, async (request, reply) => {
    const cronSecret = process.env['CRON_SECRET']
    if (cronSecret) {
      const auth = String(request.headers['authorization'] || '')
      const headerSecret = String(request.headers['x-cron-secret'] || '')
      if (auth !== `Bearer ${cronSecret}` && headerSecret !== cronSecret) {
        return reply.status(401).send({ success: false, error: { code: 'UNAUTHORIZED', message: 'CRON_SECRET invalide' } })
      }
    }
    const body = (request.body as { cadence?: 'daily' | 'weekly' } | undefined) || {}
    const cadence = body.cadence === 'weekly' ? 'weekly' : 'daily'
    const result = await runScheduledBriefing(cadence)
    return reply.send({ success: true, data: result })
  })
}
