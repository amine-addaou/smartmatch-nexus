// ==============================================================================
// SmartMatch Nexus — Routes Confidentialité & Sécurité (Privacy & Trust)
// Paramètres de visibilité, blocage, signalements
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  users,
  privacySettings,
  blocks,
  reports,
} from '@smartmatch/database'
import { eq, and } from 'drizzle-orm'
import { requireAuth } from '../../lib/auth.js'
import { logger } from '../../lib/logger.js'

const privacyLogger = logger.child({ module: 'privacy-routes' })

export const privacyRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth)

  // ===========================================================================
  // GET /api/v1/privacy/settings — Lire mes paramètres de confidentialité
  // ===========================================================================
  app.get('/settings', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const db = getDatabase()

    let [settings] = await db
      .select()
      .from(privacySettings)
      .where(eq(privacySettings.userId, currentUserId))
      .limit(1)

    if (!settings) {
      // Créer les paramètres par défaut
      ;[settings] = await db
        .insert(privacySettings)
        .values({
          userId: currentUserId,
        })
        .returning()
    }

    return reply.send({ success: true, data: settings })
  })

  // ===========================================================================
  // PATCH /api/v1/privacy/settings — Mettre à jour mes paramètres
  // ===========================================================================
  app.patch(
    '/settings',
    {
      schema: {
        body: z.object({
          photoVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          headlineVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          locationVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          experiencesVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          educationsVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          skillsVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          certificationsVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          portfolioVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          cvVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          connectionsVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          activityVisibility: z.enum(['public', 'members_only', 'connections_only', 'private', 'ghost_mode']).optional(),
          whoCanConnect: z.string().optional(),
          whoCanFollow: z.string().optional(),
          whoCanMessage: z.string().optional(),
          whoCanComment: z.string().optional(),
          searchVisibility: z.boolean().optional(),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const body = request.body as any
      const db = getDatabase()

      const [updated] = await db
        .insert(privacySettings)
        .values({
          userId: currentUserId,
          ...body,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: privacySettings.userId,
          set: {
            ...body,
            updatedAt: new Date(),
          },
        })
        .returning()

      return reply.send({ success: true, data: updated })
    }
  )

  // ===========================================================================
  // POST /api/v1/privacy/block/:userId — Bloquer un utilisateur
  // ===========================================================================
  app.post(
    '/block/:userId',
    {
      schema: {
        body: z.object({
          reason: z.string().max(500).optional(),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const { userId: blockedId } = request.params as { userId: string }
      const { reason } = (request.body || {}) as { reason?: string }

      if (blockedId === currentUserId) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID', message: 'Impossible de se bloquer soi-même' },
        })
      }

      const db = getDatabase()

      const [newBlock] = await db
        .insert(blocks)
        .values({
          blockerId: currentUserId,
          blockedId,
          reason: reason || null,
        })
        .onConflictDoNothing()
        .returning()

      return reply.send({ success: true, message: 'Utilisateur bloqué avec succès' })
    }
  )

  // ===========================================================================
  // DELETE /api/v1/privacy/block/:userId — Débloquer un utilisateur
  // ===========================================================================
  app.delete('/block/:userId', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const { userId: blockedId } = request.params as { userId: string }
    const db = getDatabase()

    await db
      .delete(blocks)
      .where(and(eq(blocks.blockerId, currentUserId), eq(blocks.blockedId, blockedId)))

    return reply.send({ success: true, message: 'Utilisateur débloqué' })
  })

  // ===========================================================================
  // POST /api/v1/privacy/report — Signaler un contenu ou profil
  // ===========================================================================
  app.post(
    '/report',
    {
      schema: {
        body: z.object({
          reportedUserId: z.string().uuid().optional(),
          reportedPostId: z.string().uuid().optional(),
          reportedMessageId: z.string().uuid().optional(),
          reason: z.enum(['spam', 'harassment', 'inappropriate_content', 'fake_profile', 'scam', 'copyright_violation', 'other']),
          details: z.string().max(1000).optional(),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const body = request.body as any
      const db = getDatabase()

      const [newReport] = await db
        .insert(reports)
        .values({
          reporterId: currentUserId,
          reportedUserId: body.reportedUserId || null,
          reportedPostId: body.reportedPostId || null,
          reportedMessageId: body.reportedMessageId || null,
          reason: body.reason,
          details: body.details || null,
        })
        .returning()

      return reply.status(201).send({
        success: true,
        message: 'Signalement enregistré pour révision par notre équipe de modération',
        data: newReport,
      })
    }
  )
}

