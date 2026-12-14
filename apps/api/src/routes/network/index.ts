// ==============================================================================
// SmartMatch Nexus — Routes Réseau Professionnel (Nexus Network)
// Connexions mutuelles, abonnements, relations, statut et suggestions
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  users,
  candidateProfiles,
  recruiterProfiles,
  companies,
  connections,
  follows,
  blocks,
  notifications,
} from '@smartmatch/database'
import { eq, and, or, sql, desc } from 'drizzle-orm'
import { requireAuth } from '../../lib/auth.js'
import { logger } from '../../lib/logger.js'

const networkLogger = logger.child({ module: 'network-routes' })

export const networkRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth)

  // ===========================================================================
  // POST /api/v1/network/connect — Envoyer une invitation de connexion
  // ===========================================================================
  app.post(
    '/connect',
    {
      schema: {
        body: z.object({
          recipientId: z.string().uuid(),
          message: z.string().max(500).optional(),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const { recipientId, message } = request.body as {
        recipientId: string
        message?: string
      }

      if (recipientId === currentUserId) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_REQUEST', message: 'Impossible de se connecter avec soi-même' },
        })
      }

      const db = getDatabase()

      // 1. Vérifier si un blocage existe
      const [blocked] = await db
        .select()
        .from(blocks)
        .where(
          or(
            and(eq(blocks.blockerId, currentUserId), eq(blocks.blockedId, recipientId)),
            and(eq(blocks.blockerId, recipientId), eq(blocks.blockedId, currentUserId))
          )
        )
        .limit(1)

      if (blocked) {
        return reply.status(403).send({
          success: false,
          error: { code: 'BLOCKED', message: 'Interaction impossible avec ce profil' },
        })
      }

      // 2. Vérifier si une relation existe déjà dans un sens ou dans l'autre
      const [existing] = await db
        .select()
        .from(connections)
        .where(
          or(
            and(eq(connections.requesterId, currentUserId), eq(connections.recipientId, recipientId)),
            and(eq(connections.requesterId, recipientId), eq(connections.recipientId, currentUserId))
          )
        )
        .limit(1)

      if (existing) {
        if (existing.status === 'accepted') {
          return reply.send({
            success: true,
            data: existing,
            message: 'Vous êtes déjà connecté avec ce profil',
          })
        }
        if (existing.status === 'pending') {
          return reply.send({
            success: true,
            data: existing,
            message: 'Une invitation est déjà en cours avec ce profil',
          })
        }
        // Si removed ou declined, on peut réactiver
        const [updated] = await db
          .update(connections)
          .set({
            requesterId: currentUserId,
            recipientId,
            status: 'pending',
            message: message || null,
            sentAt: new Date(),
            respondedAt: null,
            updatedAt: new Date(),
          })
          .where(eq(connections.id, existing.id))
          .returning()

        return reply.send({ success: true, data: updated })
      }

      // 3. Créer l'invitation
      const [newConn] = await db
        .insert(connections)
        .values({
          requesterId: currentUserId,
          recipientId,
          status: 'pending',
          message: message || null,
        })
        .returning()

      // 4. Notifier le destinataire
      const [senderUser] = await db
        .select({ firstName: users.firstName, lastName: users.lastName })
        .from(users)
        .where(eq(users.id, currentUserId))
        .limit(1)

      const senderName = senderUser ? `${senderUser.firstName || ''} ${senderUser.lastName || ''}`.trim() : 'Un membre'

      await db.insert(notifications).values({
        userId: recipientId,
        type: 'contact_request',
        title: 'Nouvelle demande de connexion',
        body: `${senderName} souhaite se connecter avec vous sur SmartMatch Nexus.`,
        relatedEntityType: 'connection',
        relatedEntityId: newConn?.id ?? null,
      })

      return reply.status(201).send({ success: true, data: newConn })
    }
  )

  // ===========================================================================
  // POST /api/v1/network/accept/:id — Accepter une invitation
  // ===========================================================================
  app.post('/accept/:id', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const { id } = request.params as { id: string }
    const db = getDatabase()

    const [conn] = await db
      .select()
      .from(connections)
      .where(and(eq(connections.id, id), eq(connections.recipientId, currentUserId)))
      .limit(1)

    if (!conn) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Demande de connexion introuvable' },
      })
    }

    const [updated] = await db
      .update(connections)
      .set({
        status: 'accepted',
        respondedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(connections.id, id))
      .returning()

    // Notifier le demandeur
    const [recipientUser] = await db
      .select({ firstName: users.firstName, lastName: users.lastName })
      .from(users)
      .where(eq(users.id, currentUserId))
      .limit(1)

    const recName = recipientUser ? `${recipientUser.firstName || ''} ${recipientUser.lastName || ''}`.trim() : 'Votre contact'

    await db.insert(notifications).values({
      userId: conn.requesterId,
      type: 'contact_accepted',
      title: 'Connexion acceptée',
      body: `${recName} a accepté votre demande de connexion. Vous pouvez désormais échanger librement !`,
      relatedEntityType: 'connection',
      relatedEntityId: conn.id,
    })

    return reply.send({ success: true, data: updated })
  })

  // ===========================================================================
  // POST /api/v1/network/decline/:id — Décliner une invitation
  // ===========================================================================
  app.post('/decline/:id', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const { id } = request.params as { id: string }
    const db = getDatabase()

    const [updated] = await db
      .update(connections)
      .set({
        status: 'declined',
        respondedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(connections.id, id), eq(connections.recipientId, currentUserId)))
      .returning()

    if (!updated) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Demande introuvable' },
      })
    }

    return reply.send({ success: true, data: updated })
  })

  // ===========================================================================
  // DELETE /api/v1/network/connection/:userId — Rompre une connexion
  // ===========================================================================
  app.delete('/connection/:userId', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const { userId: targetUserId } = request.params as { userId: string }
    const db = getDatabase()

    await db
      .update(connections)
      .set({ status: 'removed', updatedAt: new Date() })
      .where(
        or(
          and(eq(connections.requesterId, currentUserId), eq(connections.recipientId, targetUserId)),
          and(eq(connections.requesterId, targetUserId), eq(connections.recipientId, currentUserId))
        )
      )

    return reply.send({ success: true, message: 'Connexion rompue avec succès' })
  })

  // ===========================================================================
  // POST /api/v1/network/follow — Suivre un profil ou une entreprise
  // ===========================================================================
  app.post(
    '/follow',
    {
      schema: {
        body: z.object({
          targetType: z.enum(['user', 'company']).default('user'),
          targetId: z.string().uuid(),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const { targetType, targetId } = request.body as {
        targetType: 'user' | 'company'
        targetId: string
      }

      if (targetType === 'user' && targetId === currentUserId) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID', message: 'Impossible de se suivre soi-même' },
        })
      }

      const db = getDatabase()

      // Insérer ou ignorer si déjà suivi
      const [existing] = await db
        .select()
        .from(follows)
        .where(
          and(
            eq(follows.followerId, currentUserId),
            eq(follows.targetType, targetType),
            eq(follows.targetId, targetId)
          )
        )
        .limit(1)

      if (existing) {
        return reply.send({ success: true, isFollowing: true, data: existing })
      }

      const [newFollow] = await db
        .insert(follows)
        .values({
          followerId: currentUserId,
          targetType,
          targetId,
        })
        .returning()

      return reply.status(201).send({ success: true, isFollowing: true, data: newFollow })
    }
  )

  // ===========================================================================
  // DELETE /api/v1/network/follow — Ne plus suivre
  // ===========================================================================
  app.delete(
    '/follow',
    {
      schema: {
        body: z.object({
          targetType: z.enum(['user', 'company']).default('user'),
          targetId: z.string().uuid(),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const { targetType, targetId } = request.body as {
        targetType: 'user' | 'company'
        targetId: string
      }

      const db = getDatabase()
      await db
        .delete(follows)
        .where(
          and(
            eq(follows.followerId, currentUserId),
            eq(follows.targetType, targetType),
            eq(follows.targetId, targetId)
          )
        )

      return reply.send({ success: true, isFollowing: false })
    }
  )

  // ===========================================================================
  // GET /api/v1/network/status/:userId — Vérifier la relation avec un profil
  // ===========================================================================
  app.get('/status/:userId', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const { userId: targetUserId } = request.params as { userId: string }
    const db = getDatabase()

    if (currentUserId === targetUserId) {
      return reply.send({
        success: true,
        isSelf: true,
        isConnected: false,
        isFollowing: false,
      })
    }

    const [conn] = await db
      .select()
      .from(connections)
      .where(
        or(
          and(eq(connections.requesterId, currentUserId), eq(connections.recipientId, targetUserId)),
          and(eq(connections.requesterId, targetUserId), eq(connections.recipientId, currentUserId))
        )
      )
      .limit(1)

    const [followRecord] = await db
      .select()
      .from(follows)
      .where(
        and(
          eq(follows.followerId, currentUserId),
          eq(follows.targetType, 'user'),
          eq(follows.targetId, targetUserId)
        )
      )
      .limit(1)

    return reply.send({
      success: true,
      isSelf: false,
      isConnected: conn?.status === 'accepted',
      connectionStatus: conn?.status || 'none',
      connectionId: conn?.id || null,
      isRequester: conn?.requesterId === currentUserId,
      isFollowing: Boolean(followRecord),
    })
  })

  // ===========================================================================
  // GET /api/v1/network/connections — Mes connexions acceptées
  // ===========================================================================
  app.get('/connections', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const db = getDatabase()

    // Récupérer les paires de connexion
    const activeConns = await db
      .select()
      .from(connections)
      .where(
        and(
          eq(connections.status, 'accepted'),
          or(eq(connections.requesterId, currentUserId), eq(connections.recipientId, currentUserId))
        )
      )
      .orderBy(desc(connections.updatedAt))

    const partnerIds = activeConns.map((c) =>
      c.requesterId === currentUserId ? c.recipientId : c.requesterId
    )

    if (partnerIds.length === 0) {
      return reply.send({ success: true, count: 0, data: [] })
    }

    // Récupérer les profils des partenaires
    const partnerUsers = await db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        avatarUrl: users.avatarUrl,
        role: users.role,
      })
      .from(users)
      .where(sql`${users.id} IN (${sql.join(partnerIds.map((id) => sql`${id}`), sql`, `)})`)

    // Associer les détails de candidats / recruteurs
    const candDetails = await db
      .select({
        userId: candidateProfiles.userId,
        headline: candidateProfiles.headline,
        currentCity: candidateProfiles.currentCity,
        currentCountry: candidateProfiles.currentCountry,
      })
      .from(candidateProfiles)
      .where(sql`${candidateProfiles.userId} IN (${sql.join(partnerIds.map((id) => sql`${id}`), sql`, `)})`)

    const recDetails = await db
      .select({
        userId: recruiterProfiles.userId,
        jobTitle: recruiterProfiles.jobTitle,
        companyName: companies.name,
      })
      .from(recruiterProfiles)
      .leftJoin(companies, eq(recruiterProfiles.companyId, companies.id))
      .where(sql`${recruiterProfiles.userId} IN (${sql.join(partnerIds.map((id) => sql`${id}`), sql`, `)})`)

    const candMap = new Map(candDetails.map((c) => [c.userId, c]))
    const recMap = new Map(recDetails.map((r) => [r.userId, r]))

    const formatted = partnerUsers.map((u) => {
      const cand = candMap.get(u.id)
      const rec = recMap.get(u.id)
      const headline = cand?.headline || (rec ? `${rec.jobTitle || 'Recruteur'} chez ${rec.companyName || 'SmartMatch'}` : 'Membre Nexus')
      const location = cand?.currentCity ? `${cand.currentCity}, ${cand.currentCountry || ''}` : 'Maroc / International'

      return {
        id: u.id,
        name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Membre Nexus',
        avatarUrl: u.avatarUrl,
        role: u.role,
        headline,
        location,
      }
    })

    return reply.send({ success: true, count: formatted.length, data: formatted })
  })

  // ===========================================================================
  // GET /api/v1/network/pending — Invitations en attente
  // ===========================================================================
  app.get('/pending', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const db = getDatabase()

    const received = await db
      .select({
        id: connections.id,
        requesterId: connections.requesterId,
        message: connections.message,
        sentAt: connections.sentAt,
        firstName: users.firstName,
        lastName: users.lastName,
        avatarUrl: users.avatarUrl,
      })
      .from(connections)
      .innerJoin(users, eq(connections.requesterId, users.id))
      .where(and(eq(connections.recipientId, currentUserId), eq(connections.status, 'pending')))
      .orderBy(desc(connections.sentAt))

    const sent = await db
      .select({
        id: connections.id,
        recipientId: connections.recipientId,
        sentAt: connections.sentAt,
        firstName: users.firstName,
        lastName: users.lastName,
        avatarUrl: users.avatarUrl,
      })
      .from(connections)
      .innerJoin(users, eq(connections.recipientId, users.id))
      .where(and(eq(connections.requesterId, currentUserId), eq(connections.status, 'pending')))
      .orderBy(desc(connections.sentAt))

    return reply.send({ success: true, received, sent })
  })

  // ===========================================================================
  // GET /api/v1/network/suggestions — Suggestions de profils à connecter
  // ===========================================================================
  app.get('/suggestions', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const db = getDatabase()

    // Sélectionner des candidats et recruteurs actifs autres que soi-même
    const suggestedUsers = await db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        avatarUrl: users.avatarUrl,
        role: users.role,
      })
      .from(users)
      .where(and(sql`${users.id} != ${currentUserId}`, eq(users.status, 'active')))
      .limit(10)

    // Récupérer les profils correspondants
    const userIds = suggestedUsers.map((u) => u.id)
    if (userIds.length === 0) {
      return reply.send({ success: true, data: [] })
    }

    const candDetails = await db
      .select({
        userId: candidateProfiles.userId,
        headline: candidateProfiles.headline,
        currentCity: candidateProfiles.currentCity,
      })
      .from(candidateProfiles)
      .where(sql`${candidateProfiles.userId} IN (${sql.join(userIds.map((id) => sql`${id}`), sql`, `)})`)

    const recDetails = await db
      .select({
        userId: recruiterProfiles.userId,
        jobTitle: recruiterProfiles.jobTitle,
        companyName: companies.name,
      })
      .from(recruiterProfiles)
      .leftJoin(companies, eq(recruiterProfiles.companyId, companies.id))
      .where(sql`${recruiterProfiles.userId} IN (${sql.join(userIds.map((id) => sql`${id}`), sql`, `)})`)

    const candMap = new Map(candDetails.map((c) => [c.userId, c]))
    const recMap = new Map(recDetails.map((r) => [r.userId, r]))

    const suggestions = suggestedUsers.map((u) => {
      const cand = candMap.get(u.id)
      const rec = recMap.get(u.id)
      return {
        id: u.id,
        name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'Talent Nexus',
        avatarUrl: u.avatarUrl,
        role: u.role,
        headline: cand?.headline || (rec ? `${rec.jobTitle || 'Recruteur'} chez ${rec.companyName || 'SmartMatch'}` : 'Expert'),
        location: cand?.currentCity || 'Maroc',
      }
    })

    return reply.send({ success: true, data: suggestions })
  })
}

