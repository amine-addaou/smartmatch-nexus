// ==============================================================================
// SmartMatch Nexus — Schéma Messagerie Professionnelle
// Conversations individuelles, groupes, messages synchronisés, pièces jointes
// ==============================================================================

import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  pgEnum,
  uniqueIndex,
  index,
  jsonb,
} from 'drizzle-orm/pg-core'
import { users } from './users'

// ==============================================================================
// Enums Messagerie
// ==============================================================================

export const conversationTypeEnum = pgEnum('conversation_type', [
  'direct',  // 1-à-1
  'group',   // Groupe professionnel
])

export const messageTypeEnum = pgEnum('message_type', [
  'text',
  'file',
  'image',
  'profile_share', // Partage d'un profil talent/recruteur
  'job_share',     // Partage d'une offre d'emploi
  'post_share',    // Partage d'une publication
])

export const messageDeliveryStatusEnum = pgEnum('message_delivery_status', [
  'sent',
  'delivered',
  'read',
])

export const messageRequestStatusEnum = pgEnum('message_request_status', [
  'pending',
  'accepted',
  'declined',
])

// ==============================================================================
// Table conversations — Fils de discussion
// ==============================================================================

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    type: conversationTypeEnum('type').notNull().default('direct'),
    title: varchar('title', { length: 200 }), // Pour les groupes
    avatarUrl: text('avatar_url'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    lastMessageText: text('last_message_text'),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    lastMessageIdx: index('conversations_last_message_idx').on(table.lastMessageAt),
  })
)

// ==============================================================================
// Table conversation_participants — Participants avec état de lecture et statut
// ==============================================================================

export const conversationParticipants = pgTable(
  'conversation_participants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    isAdmin: boolean('is_admin').notNull().default(false),
    isArchived: boolean('is_archived').notNull().default(false),
    isMuted: boolean('is_muted').notNull().default(false),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    uniqueParticipantIdx: uniqueIndex('conv_participants_unique_idx').on(
      table.conversationId,
      table.userId
    ),
    userIdx: index('conv_participants_user_idx').on(table.userId),
    convIdx: index('conv_participants_conv_idx').on(table.conversationId),
  })
)

// ==============================================================================
// Table messages — Messages stockés de manière fiable et persistante
// ==============================================================================

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    messageType: messageTypeEnum('message_type').notNull().default('text'),
    content: text('content').notNull(),

    // Pièce jointe sécurisée (si messageType !== 'text')
    attachmentUrl: text('attachment_url'),
    attachmentMimeType: varchar('attachment_mime_type', { length: 100 }),
    attachmentName: varchar('attachment_name', { length: 255 }),
    attachmentSizeBytes: text('attachment_size_bytes'),

    // Référence à un élément partagé
    sharedEntityId: uuid('shared_entity_id'),
    sharedEntityData: jsonb('shared_entity_data'),

    // Réponse hiérarchique
    replyToMessageId: uuid('reply_to_message_id'),

    // Réactions emojis / professionnelles sur le message (ex: {"like": ["userId1"]})
    reactions: jsonb('reactions').$type<Record<string, string[]>>().default({}),

    status: messageDeliveryStatusEnum('status').notNull().default('sent'),

    isDeleted: boolean('is_deleted').notNull().default(false),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    convIdx: index('messages_conversation_idx').on(table.conversationId),
    senderIdx: index('messages_sender_idx').on(table.senderId),
    createdAtIdx: index('messages_created_at_idx').on(table.createdAt),
  })
)

// ==============================================================================
// Table message_requests — Demandes de messagerie entre inconnus
// ==============================================================================

export const messageRequests = pgTable(
  'message_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientId: uuid('recipient_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    status: messageRequestStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
  },
  (table) => ({
    uniqueRequestIdx: uniqueIndex('message_requests_unique_idx').on(
      table.senderId,
      table.recipientId
    ),
    recipientIdx: index('message_requests_recipient_idx').on(table.recipientId),
  })
)
