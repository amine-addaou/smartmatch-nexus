// ==============================================================================
// SmartMatch Nexus — Routes Webhooks
// POST /api/v1/webhooks/telegram
// GET  /api/v1/webhooks/whatsapp (Vérification Cloud API challenge)
// POST /api/v1/webhooks/whatsapp (Réception messages)
// POST /api/v1/webhooks/stripe
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import {
  getDatabase,
  users,
  auditLogs,
  notifications,
} from '@smartmatch/database'
import { eq } from 'drizzle-orm'
import { logger } from '../../lib/logger.js'

const webhookLogger = logger.child({ module: 'webhooks' })

export const webhookRoutes: FastifyPluginAsync = async (app) => {
  // ===========================================================================
  // POST /api/v1/webhooks/telegram (Bot Telegram & Mini App)
  // ===========================================================================
  app.post('/telegram', {
    schema: {
      tags: ['webhooks'],
      summary: 'Webhook pour les interactions du bot Telegram',
    },
  }, async (request, reply) => {
    const update = request.body as any
    const db = getDatabase()

    if (!update || !update.message) {
      return reply.send({ ok: true })
    }

    const { from, text } = update.message
    const telegramId = from?.id ? String(from.id) : null
    const username = from?.username ?? null

    webhookLogger.info({ telegramId, username, text }, 'Message Telegram reçu')

    // Traitement commande /link <token>
    if (text?.startsWith('/link ') && telegramId) {
      const token = text.replace('/link ', '').trim()

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.telegramLinkToken, token))
        .limit(1)

      if (user) {
        await db
          .update(users)
          .set({
            telegramId,
            telegramUsername: username,
            telegramLinkToken: null,
            telegramLinkTokenExpiresAt: null,
            updatedAt: new Date(),
          })
          .where(eq(users.id, user.id))

        await db.insert(auditLogs).values({
          userId: user.id,
          action: 'webhook_received',
          correlationId: request.id,
          ipAddress: request.ip,
          context: { integration: 'telegram', telegramId },
        })

        webhookLogger.info({ userId: user.id, telegramId }, 'Compte lié à Telegram avec succès')
      }
    }

    return reply.send({ ok: true })
  })

  // ===========================================================================
  // GET /api/v1/webhooks/whatsapp (Challenge Meta / WhatsApp Cloud API)
  // ===========================================================================
  app.get('/whatsapp', {
    schema: {
      tags: ['webhooks'],
      summary: 'Vérification du challenge WhatsApp Cloud API',
    },
  }, async (request, reply) => {
    const query = request.query as any
    const mode = query['hub.mode']
    const token = query['hub.verify_token']
    const challenge = query['hub.challenge']

    const verifyToken = process.env['WHATSAPP_VERIFY_TOKEN'] ?? 'smartmatch-nexus-verify-token'

    if (mode === 'subscribe' && token === verifyToken) {
      webhookLogger.info('WhatsApp webhook vérifié avec succès')
      return reply.send(challenge)
    }

    return reply.status(403).send('Forbidden')
  })

  // ===========================================================================
  // POST /api/v1/webhooks/whatsapp (Événements WhatsApp Cloud API)
  // ===========================================================================
  app.post('/whatsapp', {
    schema: {
      tags: ['webhooks'],
      summary: 'Réception des événements et notifications WhatsApp',
    },
  }, async (request, reply) => {
    webhookLogger.info({ body: request.body }, 'Notification WhatsApp reçue')
    return reply.send({ status: 'received' })
  })

  // ===========================================================================
  // POST /api/v1/webhooks/stripe (Désactivé — Plateforme 100% gratuite)
  // ===========================================================================
  app.post('/stripe', {
    schema: {
      tags: ['webhooks'],
      summary: 'Endpoint désactivé : la plateforme fonctionne intégralement en mode gratuit',
    },
  }, async (_request, reply) => {
    return reply.status(410).send({
      success: false,
      error: {
        code: 'PAYMENT_DISABLED',
        message: 'SmartMatch Nexus est 100% gratuit. Aucun système de paiement ou abonnement payant n\'est actif.',
      },
    })
  })
}
