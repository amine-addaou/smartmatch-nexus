// ==============================================================================
// SmartMatch Nexus — Schéma des utilisateurs et authentification
// ==============================================================================

import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  integer,
  pgEnum,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

// ==============================================================================
// Enums
// ==============================================================================

export const userRoleEnum = pgEnum('user_role', [
  'candidate',
  'recruiter',
  'company_admin',
  'platform_admin',
])

export const userStatusEnum = pgEnum('user_status', [
  'pending_verification',
  'active',
  'suspended',
  'deleted',
])

export const subscriptionPlanEnum = pgEnum('subscription_plan', [
  'free',
  'gold',
])

export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'inactive',
  'pending_payment',
  'active',
  'cancelled',
  'expired',
  'payment_failed',
])

// ==============================================================================
// Table users — Identité et authentification
// ==============================================================================

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 254 }).notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    passwordHash: text('password_hash'), // null pour les comptes OAuth uniquement
    role: userRoleEnum('role').notNull().default('candidate'),
    status: userStatusEnum('status').notNull().default('pending_verification'),

    // Profil de base
    firstName: varchar('first_name', { length: 100 }),
    lastName: varchar('last_name', { length: 100 }),
    avatarUrl: text('avatar_url'),

    // Plan et abonnement
    subscriptionPlan: subscriptionPlanEnum('subscription_plan')
      .notNull()
      .default('free'),
    subscriptionStatus: subscriptionStatusEnum('subscription_status')
      .notNull()
      .default('inactive'),
    subscriptionExpiresAt: timestamp('subscription_expires_at', {
      withTimezone: true,
    }),

    // OAuth
    googleId: varchar('google_id', { length: 255 }),
    githubId: varchar('github_id', { length: 255 }),

    // Sécurité
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    lastLoginIp: varchar('last_login_ip', { length: 45 }),

    // Tokens de vérification et de réinitialisation (hachés)
    emailVerificationToken: text('email_verification_token'),
    emailVerificationExpiresAt: timestamp('email_verification_expires_at', {
      withTimezone: true,
    }),
    passwordResetToken: text('password_reset_token'),
    passwordResetExpiresAt: timestamp('password_reset_expires_at', {
      withTimezone: true,
    }),

    // Telegram
    telegramId: varchar('telegram_id', { length: 50 }),
    telegramUsername: varchar('telegram_username', { length: 100 }),
    telegramLinkToken: text('telegram_link_token'),
    telegramLinkTokenExpiresAt: timestamp('telegram_link_token_expires_at', {
      withTimezone: true,
    }),

    // Métadonnées
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => ({
    emailIdx: uniqueIndex('users_email_unique_idx').on(table.email),
    googleIdIdx: uniqueIndex('users_google_id_unique_idx')
      .on(table.googleId)
      .where(sql`${table.googleId} IS NOT NULL`),
    githubIdIdx: uniqueIndex('users_github_id_unique_idx')
      .on(table.githubId)
      .where(sql`${table.githubId} IS NOT NULL`),
    telegramIdIdx: uniqueIndex('users_telegram_id_unique_idx')
      .on(table.telegramId)
      .where(sql`${table.telegramId} IS NOT NULL`),
    statusIdx: index('users_status_idx').on(table.status),
    roleIdx: index('users_role_idx').on(table.role),
    deletedAtIdx: index('users_deleted_at_idx').on(table.deletedAt),
  })
)

// ==============================================================================
// Table sessions — Sessions sécurisées côté serveur
// ==============================================================================

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token: text('token').notNull(), // Token haché
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    tokenIdx: uniqueIndex('sessions_token_unique_idx').on(table.token),
    userIdIdx: index('sessions_user_id_idx').on(table.userId),
    expiresAtIdx: index('sessions_expires_at_idx').on(table.expiresAt),
  })
)
