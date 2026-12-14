// ==============================================================================
// SmartMatch Nexus — Routes Notifications
// GET    /api/v1/notifications
// PATCH  /api/v1/notifications/:id/read
// POST   /api/v1/notifications/mark-all-read
// DELETE /api/v1/notifications/:id
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { getDatabase, notifications } from '@smartmatch/database'
import { ErrorCodes } from '@smartmatch/shared'
import { eq, and, desc, isNull, sql } from 'drizzle-orm'
import { requireAuth } from '../../lib/auth.js'

export const notificationRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth)

  // ===========================================================================
  // GET /api/v1/notifications
  // ===========================================================================
  app.get('/', {
    schema: {
      tags: ['notifications'],
      summary: 'Lister les notifications de l\'utilisateur avec compte des non-lues',
      querystring: z.object({
        unreadOnly: z.coerce.boolean().default(false),
        limit: z.coerce.number().min(1).max(100).default(30),
      }),
    },
  }, async (request, reply) => {
    const { unreadOnly, limit } = request.query as { unreadOnly: boolean; limit: number }
    const db = getDatabase()
    const userId = request.currentUser!.id

    const conditions = [eq(notifications.userId, userId)]
    if (unreadOnly) {
      conditions.push(isNull(notifications.readAt))
    }

    const items = await db
      .select()
      .from(notifications)
      .where(and(...conditions))
      .orderBy(desc(notifications.createdAt))
      .limit(limit)

    const unreadRows = await db
      .select({ unreadCount: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
    const unreadCount = unreadRows[0]?.unreadCount ?? 0

    return reply.send({
      success: true,
      data: {
        notifications: items,
        unreadCount,
      },
    })
  })

  // ===========================================================================
  // PATCH /api/v1/notifications/:id/read
  // ===========================================================================
  app.patch('/:id/read', {
    schema: {
      tags: ['notifications'],
      summary: 'Marquer une notification comme lue',
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [updated] = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
      .returning()

    if (!updated) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Notification introuvable' },
      })
    }

    return reply.send({
      success: true,
      data: updated,
    })
  })

  // ===========================================================================
  // POST /api/v1/notifications/mark-all-read
  // ===========================================================================
  app.post('/mark-all-read', {
    schema: {
      tags: ['notifications'],
      summary: 'Marquer toutes les notifications comme lues',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))

    return reply.send({
      success: true,
      data: { message: 'Toutes les notifications ont été marquées comme lues' },
    })
  })

  // ===========================================================================
  // DELETE /api/v1/notifications/:id
  // ===========================================================================
  app.delete('/:id', {
    schema: {
      tags: ['notifications'],
      summary: 'Supprimer une notification',
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()
    const userId = request.currentUser!.id

    await db
      .delete(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))

    return reply.send({
      success: true,
      data: { message: 'Notification supprimée' },
    })
  })
}
