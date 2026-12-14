// ==============================================================================
// SmartMatch Nexus — Schéma : Consentements, notifications, audits, système
// ==============================================================================

import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  integer,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { users } from './users'
import { candidateProfiles } from './candidates'
import { jobs, companies } from './recruiter'

// ==============================================================================
// Enums
// ==============================================================================

export const consentTypeEnum = pgEnum('consent_type', [
  'profile_visible_to_recruiters',
  'ai_processing_cv',
  'ai_processing_external',
  'email_notifications',
  'telegram_notifications',
  'job_alerts',
  'partner_sharing',
  'analytics',
  'marketing',
])

export const notificationTypeEnum = pgEnum('notification_type', [
  'new_match',
  'contact_request',
  'contact_accepted',
  'contact_declined',
  'application_update',
  'interview_scheduled',
  'job_alert',
  'system',
  'security',
])

export const notificationChannelEnum = pgEnum('notification_channel', [
  'in_app',
  'email',
  'telegram',
  'push',
])

export const auditActionEnum = pgEnum('audit_action', [
  'user_register',
  'user_login',
  'user_logout',
  'user_login_failed',
  'user_password_reset',
  'user_email_verified',
  'user_deleted',
  'user_suspended',
  'profile_updated',
  'cv_uploaded',
  'cv_deleted',
  'cv_accessed',
  'consent_granted',
  'consent_revoked',
  'match_computed',
  'contact_requested',
  'contact_responded',
  'application_sent',
  'data_exported',
  'admin_action',
  'webhook_received',
  'security_event',
])

export const integrationTypeEnum = pgEnum('integration_type', [
  'telegram',
  'google',
  'github',
  'linkedin',
  'stripe',
  'whatsapp',
  'smtp',
  'custom',
])

export const integrationStatusEnum = pgEnum('integration_status', [
  'active',
  'inactive',
  'error',
  'pending_configuration',
  'disabled_cost',
])

export const taskStatusEnum = pgEnum('task_status', [
  'pending',
  'processing',
  'completed',
  'failed',
  'dead_letter',
])

// ==============================================================================
// Table consent_records — Registre de consentements RGPD
// ==============================================================================

export const consentRecords = pgTable(
  'consent_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    consentType: consentTypeEnum('consent_type').notNull(),
    granted: boolean('granted').notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    // Version du texte de consentement accepté
    legalTextVersion: varchar('legal_text_version', { length: 50 })
      .notNull()
      .default('1.0'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userConsentIdx: uniqueIndex('consent_records_user_type_idx').on(
      table.userId,
      table.consentType
    ),
    userIdIdx: index('consent_records_user_id_idx').on(table.userId),
  })
)

// ==============================================================================
// Table notifications
// ==============================================================================

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: notificationTypeEnum('type').notNull(),
    channel: notificationChannelEnum('channel').notNull().default('in_app'),
    title: varchar('title', { length: 200 }).notNull(),
    body: text('body').notNull(),
    data: jsonb('data'),  // Données structurées selon le type
    readAt: timestamp('read_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    sentError: text('sent_error'),
    // Référence à l'entité source
    relatedEntityType: varchar('related_entity_type', { length: 50 }),
    relatedEntityId: uuid('related_entity_id'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
  },
  (table) => ({
    userIdIdx: index('notifications_user_id_idx').on(table.userId),
    readAtIdx: index('notifications_read_at_idx').on(table.readAt),
    typeIdx: index('notifications_type_idx').on(table.type),
    createdAtIdx: index('notifications_created_at_idx').on(table.createdAt),
  })
)

// ==============================================================================
// Table audit_logs — Journalisation de sécurité
// IMPORTANT : Ne contient PAS les contenus de CV ni les données personnelles
// sensibles. Uniquement les métadonnées d'événements.
// ==============================================================================

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id),
    action: auditActionEnum('action').notNull(),
    // Identifiant de corrélation pour tracer une requête à travers les services
    correlationId: varchar('correlation_id', { length: 100 }),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    // Contexte de l'action — SANS données sensibles
    context: jsonb('context').$type<Record<string, string | number | boolean | null>>(),
    // Résultat : success | failure
    success: boolean('success').notNull().default(true),
    errorCode: varchar('error_code', { length: 100 }),
    // Entité concernée
    targetEntityType: varchar('target_entity_type', { length: 50 }),
    targetEntityId: varchar('target_entity_id', { length: 100 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Les logs d'audit sont conservés selon la politique légale applicable
    // Ne pas les supprimer lors de la suppression d'un compte utilisateur
    retentionExpiresAt: timestamp('retention_expires_at', {
      withTimezone: true,
    }),
  },
  (table) => ({
    userIdIdx: index('audit_logs_user_id_idx').on(table.userId),
    actionIdx: index('audit_logs_action_idx').on(table.action),
    createdAtIdx: index('audit_logs_created_at_idx').on(table.createdAt),
    correlationIdx: index('audit_logs_correlation_idx').on(
      table.correlationId
    ),
  })
)

// ==============================================================================
// Table generated_documents — CV et lettres générés par IA
// ==============================================================================

export const generatedDocuments = pgTable(
  'generated_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    candidateProfileId: uuid('candidate_profile_id')
      .notNull()
      .references(() => candidateProfiles.id, { onDelete: 'cascade' }),
    sourceDocumentId: uuid('source_document_id'),  // CV source
    jobId: uuid('job_id').references(() => jobs.id),  // Offre ciblée
    documentType: varchar('document_type', { length: 50 }).notNull(),
    // 'cv_customized' | 'cover_letter' | 'cv_original_formatted'

    // Stockage privé
    storagePath: text('storage_path'),
    storageProvider: varchar('storage_provider', { length: 50 }),
    mimeType: varchar('mime_type', { length: 100 }).notNull().default('application/pdf'),
    fileSizeBytes: integer('file_size_bytes'),

    // Contenu intermédiaire pour vérification
    contentJson: jsonb('content_json'),  // Structure du document avant PDF

    // Validation par le candidat OBLIGATOIRE avant transmission
    approvedByCandidate: boolean('approved_by_candidate').notNull().default(false),
    approvedAt: timestamp('approved_at', { withTimezone: true }),

    // Traçabilité IA — l'IA n'invente pas, elle reformule à partir du profil
    aiProviderUsed: varchar('ai_provider_used', { length: 100 }),
    aiModelUsed: varchar('ai_model_used', { length: 100 }),
    generationPromptVersion: varchar('generation_prompt_version', { length: 50 }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => ({
    userIdIdx: index('generated_documents_user_id_idx').on(table.userId),
    candidateIdx: index('generated_documents_candidate_idx').on(
      table.candidateProfileId
    ),
    jobIdx: index('generated_documents_job_idx').on(table.jobId),
  })
)

// ==============================================================================
// Table subscriptions — Abonnements (désactivé en production jusqu'à config)
// ==============================================================================

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    plan: varchar('plan', { length: 50 }).notNull(),   // 'free' | 'gold'
    status: varchar('status', { length: 50 }).notNull(), // subscription_status enum
    billingInterval: varchar('billing_interval', { length: 20 }),
    // 'monthly' | 'yearly'
    amountDh: integer('amount_dh'),
    // Références du prestataire de paiement (jamais de vraies données de carte)
    paymentProvider: varchar('payment_provider', { length: 50 }),
    providerSubscriptionId: varchar('provider_subscription_id', { length: 255 }),
    providerCustomerId: varchar('provider_customer_id', { length: 255 }),
    // Dates
    currentPeriodStart: timestamp('current_period_start', {
      withTimezone: true,
    }),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userIdIdx: index('subscriptions_user_id_idx').on(table.userId),
    statusIdx: index('subscriptions_status_idx').on(table.status),
  })
)

// ==============================================================================
// Table payment_events — Événements de paiement (webhooks idempotents)
// Conservés selon les obligations légales comptables
// ==============================================================================

export const paymentEvents = pgTable(
  'payment_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subscriptionId: uuid('subscription_id').references(() => subscriptions.id),
    userId: uuid('user_id').references(() => users.id),
    provider: varchar('provider', { length: 50 }).notNull(),
    providerEventId: varchar('provider_event_id', { length: 255 }).notNull(),
    eventType: varchar('event_type', { length: 100 }).notNull(),
    // Données brutes du webhook (signées et vérifiées)
    rawPayload: jsonb('raw_payload').notNull(),
    processed: boolean('processed').notNull().default(false),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    processingError: text('processing_error'),
    // Les événements de paiement doivent être conservés selon les règles légales
    // Ne pas supprimer lors de la suppression d'un compte
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    // Idempotence — un même événement ne peut être traité qu'une fois
    providerEventIdx: uniqueIndex('payment_events_provider_event_unique_idx').on(
      table.provider,
      table.providerEventId
    ),
    subscriptionIdx: index('payment_events_subscription_idx').on(
      table.subscriptionId
    ),
  })
)

// ==============================================================================
// Table background_task_records — Traçabilité des tâches BullMQ
// ==============================================================================

export const backgroundTaskRecords = pgTable(
  'background_task_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bullmqJobId: varchar('bullmq_job_id', { length: 255 }),
    queueName: varchar('queue_name', { length: 100 }).notNull(),
    taskType: varchar('task_type', { length: 100 }).notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>(),
    status: taskStatusEnum('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    progress: integer('progress').notNull().default(0),
    result: jsonb('result'),
    error: text('error'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    userId: uuid('user_id').references(() => users.id),
    correlationId: varchar('correlation_id', { length: 100 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    statusIdx: index('background_tasks_status_idx').on(table.status),
    queueIdx: index('background_tasks_queue_idx').on(table.queueName),
    userIdx: index('background_tasks_user_idx').on(table.userId),
    bullmqIdx: index('background_tasks_bullmq_idx').on(table.bullmqJobId),
  })
)

// ==============================================================================
// Table deletion_requests — Demandes de suppression de compte
// ==============================================================================

export const deletionRequests = pgTable(
  'deletion_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    requestedAt: timestamp('requested_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    scheduledDeletionAt: timestamp('scheduled_deletion_at', {
      withTimezone: true,
    }).notNull(),
    confirmedByUserAt: timestamp('confirmed_by_user_at', {
      withTimezone: true,
    }),
    executedAt: timestamp('executed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    reason: text('reason'),
    // Journal de ce qui a été supprimé ou anonymisé
    deletionLog: jsonb('deletion_log'),
  },
  (table) => ({
    userIdIdx: index('deletion_requests_user_id_idx').on(table.userId),
    scheduledIdx: index('deletion_requests_scheduled_idx').on(
      table.scheduledDeletionAt
    ),
  })
)

// ==============================================================================
// Table integration_connections — Connexions aux services externes
// ==============================================================================

export const integrationConnections = pgTable(
  'integration_connections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    integrationType: integrationTypeEnum('integration_type').notNull(),
    status: integrationStatusEnum('status').notNull().default('inactive'),
    // Tokens chiffrés côté serveur, JAMAIS exposés dans les réponses API
    encryptedAccessToken: text('encrypted_access_token'),
    encryptedRefreshToken: text('encrypted_refresh_token'),
    tokenExpiresAt: timestamp('token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    externalUserId: varchar('external_user_id', { length: 255 }),
    externalUsername: varchar('external_username', { length: 255 }),
    metadata: jsonb('metadata'),
    lastSyncAt: timestamp('last_sync_at', { withTimezone: true }),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userTypeIdx: uniqueIndex('integration_connections_user_type_idx').on(
      table.userId,
      table.integrationType
    ),
  })
)
