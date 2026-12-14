// ==============================================================================
// SmartMatch Nexus — Routes Messagerie Professionnelle
// Conversations, messages, pièces jointes, accusés de lecture et notifications
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  users,
  conversations,
  conversationParticipants,
  messages,
  notifications,
  blocks,
  privacySettings,
  connections,
} from '@smartmatch/database'
import { eq, and, or, sql, desc, inArray } from 'drizzle-orm'
import { requireAuth } from '../../lib/auth.js'
import { logger } from '../../lib/logger.js'
import { publishRealtimeEvent } from '../../lib/ws-hub.js'

const messageLogger = logger.child({ module: 'message-routes' })

export const messageRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth)

  // ===========================================================================
  // GET /api/v1/messages/unread-count — Compteur de messages non lus pour la Navbar
  // ===========================================================================
  app.get('/unread-count', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const db = getDatabase()

    // Compter les messages non lus dans les conversations où l'utilisateur participe
    const unread = await db.execute(sql`
      SELECT COUNT(*)::int AS count
      FROM messages m
      INNER JOIN conversation_participants cp 
        ON m.conversation_id = cp.conversation_id AND cp.user_id = ${currentUserId}
      WHERE m.sender_id != ${currentUserId}
        AND (cp.last_read_at IS NULL OR m.created_at > cp.last_read_at)
        AND m.is_deleted = false
    `)

    const count = (unread as any)[0]?.count || 0
    return reply.send({ success: true, count })
  })

  // ===========================================================================
  // GET /api/v1/messages/conversations — Lister mes conversations
  // ===========================================================================
  app.get('/conversations', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const db = getDatabase()

    // 1. Récupérer les IDs de conversation où participe l'utilisateur
    const myConvs = await db
      .select({
        conversationId: conversationParticipants.conversationId,
        lastReadAt: conversationParticipants.lastReadAt,
        isArchived: conversationParticipants.isArchived,
      })
      .from(conversationParticipants)
      .where(and(eq(conversationParticipants.userId, currentUserId), eq(conversationParticipants.isArchived, false)))

    if (myConvs.length === 0) {
      return reply.send({ success: true, count: 0, data: [] })
    }

    const convIds = myConvs.map((c) => c.conversationId)

    // 2. Récupérer les détails des conversations
    const convDetails = await db
      .select({
        id: conversations.id,
        type: conversations.type,
        title: conversations.title,
        lastMessageText: conversations.lastMessageText,
        lastMessageAt: conversations.lastMessageAt,
      })
      .from(conversations)
      .where(inArray(conversations.id, convIds))
      .orderBy(desc(conversations.lastMessageAt))

    // 3. Récupérer les autres participants de chaque conversation
    const allParticipants = await db
      .select({
        conversationId: conversationParticipants.conversationId,
        userId: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        avatarUrl: users.avatarUrl,
        role: users.role,
      })
      .from(conversationParticipants)
      .innerJoin(users, eq(conversationParticipants.userId, users.id))
      .where(and(inArray(conversationParticipants.conversationId, convIds), sql`${users.id} != ${currentUserId}`))

    const participantMap = new Map<string, any[]>()
    for (const p of allParticipants) {
      const arr = participantMap.get(p.conversationId) || []
      arr.push({
        id: p.userId,
        name: `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Membre Nexus',
        avatarUrl: p.avatarUrl,
        role: p.role,
      })
      participantMap.set(p.conversationId, arr)
    }

    const formatted = convDetails.map((c) => {
      const others = participantMap.get(c.id) || []
      const displayTitle = c.title || (others.length > 0 ? others[0].name : 'Discussion')
      const displayAvatar = others.length > 0 ? others[0].avatarUrl : null

      return {
        id: c.id,
        type: c.type,
        title: displayTitle,
        avatarUrl: displayAvatar,
        lastMessageText: c.lastMessageText,
        lastMessageAt: c.lastMessageAt,
        participants: others,
      }
    })

    return reply.send({ success: true, count: formatted.length, data: formatted })
  })

  // ===========================================================================
  // POST /api/v1/messages/conversations — Démarrer ou retrouver une conversation directe
  // ===========================================================================
  app.post(
    '/conversations',
    {
      schema: {
        body: z.object({
          recipientId: z.string().uuid(),
          initialMessage: z.string().max(2000).optional(),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const { recipientId, initialMessage } = request.body as {
        recipientId: string
        initialMessage?: string
      }

      if (recipientId === currentUserId) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID', message: 'Impossible de créer une conversation avec soi-même' },
        })
      }

      const db = getDatabase()

      // 1. Vérifier les blocages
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
          error: { code: 'BLOCKED', message: 'Communication impossible avec ce profil' },
        })
      }

      // 1b. Vérifier les paramètres de confidentialité du destinataire (whoCanMessage)
      const [recPrivacy] = await db
        .select({ whoCanMessage: privacySettings.whoCanMessage })
        .from(privacySettings)
        .where(eq(privacySettings.userId, recipientId))
        .limit(1)

      if (recPrivacy?.whoCanMessage === 'connections_only') {
        const [isConnected] = await db
          .select({ id: connections.id })
          .from(connections)
          .where(
            and(
              eq(connections.status, 'accepted'),
              or(
                and(eq(connections.requesterId, currentUserId), eq(connections.recipientId, recipientId)),
                and(eq(connections.requesterId, recipientId), eq(connections.recipientId, currentUserId))
              )
            )
          )
          .limit(1)

        if (!isConnected) {
          return reply.status(403).send({
            success: false,
            error: {
              code: 'PRIVACY_RESTRICTED',
              message: 'Ce membre n\'accepte les messages directs que de ses connexions mutuelles.',
            },
          })
        }
      }

      // 2. Chercher si une conversation directe 1-à-1 existe déjà
      const existingConv = await db.execute(sql`
        SELECT c.id 
        FROM conversations c
        INNER JOIN conversation_participants cp1 ON c.id = cp1.conversation_id AND cp1.user_id = ${currentUserId}
        INNER JOIN conversation_participants cp2 ON c.id = cp2.conversation_id AND cp2.user_id = ${recipientId}
        WHERE c.type = 'direct'
        LIMIT 1
      `)

      let conversationId = (existingConv as any)[0]?.id

      if (!conversationId) {
        // 3. Créer la conversation
        const [newConv] = await db
          .insert(conversations)
          .values({
            type: 'direct',
            createdByUserId: currentUserId,
            lastMessageText: initialMessage || 'Conversation créée',
            lastMessageAt: new Date(),
          })
          .returning()

        if (!newConv) {
          throw new Error('Impossible de créer la conversation')
        }
        conversationId = newConv.id

        // 4. Ajouter les 2 participants
        await db.insert(conversationParticipants).values([
          { conversationId, userId: currentUserId, lastReadAt: new Date() },
          { conversationId, userId: recipientId },
        ])
      }

      // 5. Envoyer le message initial si spécifié
      if (initialMessage && initialMessage.trim()) {
        await db.insert(messages).values({
          conversationId,
          senderId: currentUserId,
          content: initialMessage.trim(),
          status: 'sent',
        })

        await db
          .update(conversations)
          .set({
            lastMessageText: initialMessage.trim(),
            lastMessageAt: new Date(),
          })
          .where(eq(conversations.id, conversationId))

        // Notifier le destinataire
        const [senderUser] = await db
          .select({ firstName: users.firstName, lastName: users.lastName })
          .from(users)
          .where(eq(users.id, currentUserId))
          .limit(1)

        const senderName = senderUser ? `${senderUser.firstName || ''} ${senderUser.lastName || ''}`.trim() : 'Un membre'

        await db.insert(notifications).values({
          userId: recipientId,
          type: 'contact_request',
          title: `Nouveau message de ${senderName}`,
          body: initialMessage.slice(0, 100),
          relatedEntityType: 'conversation',
          relatedEntityId: conversationId,
        })
      }

      return reply.send({ success: true, conversationId })
    }
  )

  // ===========================================================================
  // GET /api/v1/messages/conversations/:id — Récupérer l'historique des messages
  // ===========================================================================
  app.get('/conversations/:id', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const { id: conversationId } = request.params as { id: string }
    const db = getDatabase()

    // Vérifier l'appartenance
    const [participant] = await db
      .select()
      .from(conversationParticipants)
      .where(
        and(
          eq(conversationParticipants.conversationId, conversationId),
          eq(conversationParticipants.userId, currentUserId)
        )
      )
      .limit(1)

    if (!participant) {
      return reply.status(403).send({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Accès non autorisé à cette conversation' },
      })
    }

    // Mettre à jour last_read_at
    await db
      .update(conversationParticipants)
      .set({ lastReadAt: new Date() })
      .where(
        and(
          eq(conversationParticipants.conversationId, conversationId),
          eq(conversationParticipants.userId, currentUserId)
        )
      )

    // Récupérer les messages
    const messageList = await db
      .select({
        id: messages.id,
        senderId: messages.senderId,
        content: messages.content,
        messageType: messages.messageType,
        attachmentUrl: messages.attachmentUrl,
        attachmentName: messages.attachmentName,
        sharedEntityId: messages.sharedEntityId,
        status: messages.status,
        createdAt: messages.createdAt,
        senderFirstName: users.firstName,
        senderLastName: users.lastName,
        senderAvatar: users.avatarUrl,
      })
      .from(messages)
      .innerJoin(users, eq(messages.senderId, users.id))
      .where(and(eq(messages.conversationId, conversationId), eq(messages.isDeleted, false)))
      .orderBy(messages.createdAt)

    return reply.send({
      success: true,
      count: messageList.length,
      data: messageList.map((m) => ({
        id: m.id,
        senderId: m.senderId,
        senderName: `${m.senderFirstName || ''} ${m.senderLastName || ''}`.trim() || 'Membre',
        senderAvatar: m.senderAvatar,
        isSelf: m.senderId === currentUserId,
        content: m.content,
        messageType: m.messageType,
        attachmentUrl: m.attachmentUrl,
        attachmentName: m.attachmentName,
        createdAt: m.createdAt,
        status: m.status,
      })),
    })
  })

  // ===========================================================================
  // POST /api/v1/messages/conversations/:id — Envoyer un message
  // ===========================================================================
  app.post(
    '/conversations/:id',
    {
      schema: {
        body: z.object({
          content: z.string().min(1).max(5000),
          messageType: z.enum(['text', 'file', 'image', 'profile_share', 'job_share', 'post_share']).default('text'),
          attachmentUrl: z.string().url().optional(),
          attachmentName: z.string().max(255).optional(),
          sharedEntityId: z.string().uuid().optional(),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const { id: conversationId } = request.params as { id: string }
      const body = request.body as any
      const db = getDatabase()

      // Vérifier appartenance
      const [participant] = await db
        .select()
        .from(conversationParticipants)
        .where(
          and(
            eq(conversationParticipants.conversationId, conversationId),
            eq(conversationParticipants.userId, currentUserId)
          )
        )
        .limit(1)

      if (!participant) {
        return reply.status(403).send({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Action non autorisée' },
        })
      }

      // Insérer message
      const [newMsg] = await db
        .insert(messages)
        .values({
          conversationId,
          senderId: currentUserId,
          content: body.content,
          messageType: body.messageType,
          attachmentUrl: body.attachmentUrl || null,
          attachmentName: body.attachmentName || null,
          sharedEntityId: body.sharedEntityId || null,
          status: 'sent',
        })
        .returning()

      if (!newMsg) {
        throw new Error('Impossible d\'enregistrer le message')
      }

      // Mettre à jour conversation
      await db
        .update(conversations)
        .set({
          lastMessageText: body.content.slice(0, 100),
          lastMessageAt: new Date(),
        })
        .where(eq(conversations.id, conversationId))

      // Mettre à jour la lecture de l'émetteur
      await db
        .update(conversationParticipants)
        .set({ lastReadAt: new Date() })
        .where(
          and(
            eq(conversationParticipants.conversationId, conversationId),
            eq(conversationParticipants.userId, currentUserId)
          )
        )

      // Trouver les destinataires pour notification
      const otherParts = await db
        .select({ userId: conversationParticipants.userId })
        .from(conversationParticipants)
        .where(
          and(
            eq(conversationParticipants.conversationId, conversationId),
            sql`${conversationParticipants.userId} != ${currentUserId}`
          )
        )

      const [senderUser] = await db
        .select({ firstName: users.firstName, lastName: users.lastName })
        .from(users)
        .where(eq(users.id, currentUserId))
        .limit(1)

      const senderName = senderUser ? `${senderUser.firstName || ''} ${senderUser.lastName || ''}`.trim() : 'Un membre'

      for (const op of otherParts) {
        await db.insert(notifications).values({
          userId: op.userId,
          type: 'contact_request',
          title: `Nouveau message de ${senderName}`,
          body: body.content.slice(0, 120),
          relatedEntityType: 'conversation',
          relatedEntityId: conversationId,
        })
        publishRealtimeEvent(op.userId, 'message.new', {
          id: newMsg.id,
          conversationId: newMsg.conversationId,
          senderId: currentUserId,
          senderName,
          content: newMsg.content,
          messageType: newMsg.messageType,
          createdAt: newMsg.createdAt,
        })
      }

      return reply.status(201).send({
        success: true,
        data: {
          id: newMsg.id,
          conversationId: newMsg.conversationId,
          content: newMsg.content,
          messageType: newMsg.messageType,
          createdAt: newMsg.createdAt,
          status: newMsg.status,
          isSelf: true,
        },
      })
    }
  )
}

