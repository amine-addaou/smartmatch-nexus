// ==============================================================================
// SmartMatch Nexus — Schéma du Réseau Professionnel (Nexus Network)
// Connexions, abonnements, relations mutuelles, blocages, signalements et confidentialité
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
} from 'drizzle-orm/pg-core'
import { users } from './users'

// ==============================================================================
// Enums Réseau
// ==============================================================================

export const connectionStatusEnum = pgEnum('connection_status', [
  'pending',     // Invitation envoyée, en attente
  'accepted',    // Connexion mutuelle active
  'declined',    // Refusée par le destinataire
  'cancelled',   // Annulée par l'émetteur
  'removed',     // Connexion rompue
])

export const followTargetTypeEnum = pgEnum('follow_target_type', [
  'user',
  'company',
])

export const reportReasonEnum = pgEnum('report_reason', [
  'spam',
  'harassment',
  'inappropriate_content',
  'fake_profile',
  'scam',
  'copyright_violation',
  'other',
])

export const reportStatusEnum = pgEnum('report_status', [
  'pending',
  'reviewed',
  'action_taken',
  'dismissed',
])

export const privacyVisibilityLevelEnum = pgEnum('privacy_visibility_level', [
  'public',           // Visible par tout le web
  'members_only',     // Utilisateurs connectés
  'connections_only', // Uniquement les connexions mutuelles
  'private',          // Uniquement moi
  'ghost_mode',       // Anonymisé avec révocation stricte
])

// ==============================================================================
// Table connections — Relations mutuelles professionnelles (LinkedIn style)
// ==============================================================================

export const connections = pgTable(
  'connections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requesterId: uuid('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientId: uuid('recipient_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: connectionStatusEnum('status').notNull().default('pending'),
    message: text('message'), // Note d'invitation personnalisée
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    uniquePairIdx: uniqueIndex('connections_unique_pair_idx').on(
      table.requesterId,
      table.recipientId
    ),
    requesterIdx: index('connections_requester_idx').on(table.requesterId),
    recipientIdx: index('connections_recipient_idx').on(table.recipientId),
    statusIdx: index('connections_status_idx').on(table.status),
  })
)

// ==============================================================================
// Table follows — Abonnements unidirectionnels (Utilisateurs et Entreprises)
// ==============================================================================

export const follows = pgTable(
  'follows',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    followerId: uuid('follower_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetType: followTargetTypeEnum('target_type').notNull().default('user'),
    targetId: uuid('target_id').notNull(), // userId ou companyId
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    uniqueFollowIdx: uniqueIndex('follows_unique_follow_idx').on(
      table.followerId,
      table.targetType,
      table.targetId
    ),
    followerIdx: index('follows_follower_idx').on(table.followerId),
    targetIdx: index('follows_target_idx').on(table.targetType, table.targetId),
  })
)

// ==============================================================================
// Table blocks — Blocages stricts entre comptes
// ==============================================================================

export const blocks = pgTable(
  'blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    blockerId: uuid('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    uniqueBlockIdx: uniqueIndex('blocks_unique_pair_idx').on(
      table.blockerId,
      table.blockedId
    ),
    blockerIdx: index('blocks_blocker_idx').on(table.blockerId),
    blockedIdx: index('blocks_blocked_idx').on(table.blockedId),
  })
)

// ==============================================================================
// Table reports — Signalements modération
// ==============================================================================

export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reportedUserId: uuid('reported_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reportedPostId: uuid('reported_post_id'),
    reportedMessageId: uuid('reported_message_id'),
    reason: reportReasonEnum('reason').notNull(),
    details: text('details'),
    status: reportStatusEnum('status').notNull().default('pending'),
    moderatorNotes: text('moderator_notes'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    reporterIdx: index('reports_reporter_idx').on(table.reporterId),
    reportedUserIdx: index('reports_reported_user_idx').on(table.reportedUserId),
    statusIdx: index('reports_status_idx').on(table.status),
  })
)

// ==============================================================================
// Table privacy_settings — Contrôle de visibilité granulaire par utilisateur
// ==============================================================================

export const privacySettings = pgTable(
  'privacy_settings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Visibilité des sections du profil
    photoVisibility: privacyVisibilityLevelEnum('photo_visibility')
      .notNull()
      .default('public'),
    headlineVisibility: privacyVisibilityLevelEnum('headline_visibility')
      .notNull()
      .default('public'),
    locationVisibility: privacyVisibilityLevelEnum('location_visibility')
      .notNull()
      .default('public'),
    experiencesVisibility: privacyVisibilityLevelEnum('experiences_visibility')
      .notNull()
      .default('public'),
    educationsVisibility: privacyVisibilityLevelEnum('educations_visibility')
      .notNull()
      .default('public'),
    skillsVisibility: privacyVisibilityLevelEnum('skills_visibility')
      .notNull()
      .default('public'),
    certificationsVisibility: privacyVisibilityLevelEnum('certifications_visibility')
      .notNull()
      .default('public'),
    portfolioVisibility: privacyVisibilityLevelEnum('portfolio_visibility')
      .notNull()
      .default('public'),
    cvVisibility: privacyVisibilityLevelEnum('cv_visibility')
      .notNull()
      .default('connections_only'),
    connectionsVisibility: privacyVisibilityLevelEnum('connections_visibility')
      .notNull()
      .default('connections_only'),
    activityVisibility: privacyVisibilityLevelEnum('activity_visibility')
      .notNull()
      .default('public'),

    // Autorisations d'interaction
    whoCanConnect: varchar('who_can_connect', { length: 50 })
      .notNull()
      .default('everyone'), // 'everyone' | 'connections_of_connections'
    whoCanFollow: varchar('who_can_follow', { length: 50 })
      .notNull()
      .default('everyone'),
    whoCanMessage: varchar('who_can_message', { length: 50 })
      .notNull()
      .default('everyone'), // 'everyone' | 'connections_only'
    whoCanComment: varchar('who_can_comment', { length: 50 })
      .notNull()
      .default('everyone'), // 'everyone' | 'connections_only'

    // Recherche et indexation
    searchVisibility: boolean('search_visibility').notNull().default(true),
    externalSearchEngineIndex: boolean('external_search_engine_index')
      .notNull()
      .default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    userIdIdx: uniqueIndex('privacy_settings_user_id_idx').on(table.userId),
  })
)
