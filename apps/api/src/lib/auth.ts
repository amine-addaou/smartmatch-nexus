// ==============================================================================
// SmartMatch Nexus — Middleware d'authentification
// Les vérifications de permissions sont TOUJOURS côté serveur
// ==============================================================================

import type { FastifyRequest, FastifyReply } from 'fastify'
import { getDatabase } from '@smartmatch/database'
import { hashToken } from '@smartmatch/security'
import { eq, and, gt, isNull } from 'drizzle-orm'
import { sessions, users } from '@smartmatch/database'
import { logger } from './logger.js'
import { ErrorCodes } from '@smartmatch/shared'

declare module 'fastify' {
  interface Session {
    userId?: string
  }

  interface FastifyRequest {
    currentUser?: {
      id: string
      email: string
      role: string
      firstName?: string | null
      lastName?: string | null
      avatarUrl?: string | null
      subscriptionPlan: string
      subscriptionStatus: string
    }
    sessionId?: string
  }
}

/**
 * Hook d'authentification optionnelle — charge request.currentUser si une session valide existe,
 * sans jamais bloquer les visiteurs anonymes (ex: personnalisation IA de GET /api/v1/jobs).
 */
export async function optionalAuth(request: FastifyRequest): Promise<void> {
  try {
    const sessionToken =
      request.cookies?.['sessionId'] ??
      request.headers.authorization?.replace('Bearer ', '')
    if (!sessionToken) return

    const tokenHash = hashToken(sessionToken)
    const db = getDatabase()
    const now = new Date()

    const result = await db
      .select({
        sessionId: sessions.id,
        user: {
          id: users.id,
          email: users.email,
          role: users.role,
          firstName: users.firstName,
          lastName: users.lastName,
          avatarUrl: users.avatarUrl,
          status: users.status,
          subscriptionPlan: users.subscriptionPlan,
          subscriptionStatus: users.subscriptionStatus,
        },
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.token, tokenHash),
          gt(sessions.expiresAt, now),
          isNull(sessions.revokedAt),
          isNull(users.deletedAt)
        )
      )
      .limit(1)

    const row = result[0]
    if (!row || row.user.status === 'suspended' || row.user.status === 'deleted') return

    request.currentUser = {
      id: row.user.id,
      email: row.user.email,
      role: row.user.role,
      firstName: row.user.firstName,
      lastName: row.user.lastName,
      avatarUrl: row.user.avatarUrl,
      subscriptionPlan: row.user.subscriptionPlan,
      subscriptionStatus: row.user.subscriptionStatus,
    }
  } catch {
    // Graceful silent fallback for public routes
  }
}

/**
 * Hook d'authentification — vérifie la session et charge l'utilisateur
 * Doit être utilisé comme preHandler sur les routes protégées
 */
export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    // Le token de session peut venir du cookie (web) ou du header Authorization (API)
    const sessionToken =
      request.cookies?.['sessionId'] ??
      request.headers.authorization?.replace('Bearer ', '')

    if (!sessionToken) {
      void reply.status(401).send({
        success: false,
        error: { code: ErrorCodes.UNAUTHORIZED, message: 'Authentification requise' },
      })
      return
    }

    const tokenHash = hashToken(sessionToken)
    const db = getDatabase()
    const now = new Date()

    // Récupère la session et l'utilisateur en une seule requête
    const result = await db
      .select({
        session: sessions,
        user: {
          id: users.id,
          email: users.email,
          role: users.role,
          firstName: users.firstName,
          lastName: users.lastName,
          avatarUrl: users.avatarUrl,
          status: users.status,
          subscriptionPlan: users.subscriptionPlan,
          subscriptionStatus: users.subscriptionStatus,
        },
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.token, tokenHash),
          gt(sessions.expiresAt, now),
          isNull(sessions.revokedAt),
          isNull(users.deletedAt)
        )
      )
      .limit(1)

    const row = result[0]
    if (!row) {
      void reply.status(401).send({
        success: false,
        error: { code: ErrorCodes.SESSION_EXPIRED, message: 'Session expirée ou invalide' },
      })
      return
    }

    // Vérifier que le compte est actif
    if (row.user.status !== 'active') {
      void reply.status(401).send({
        success: false,
        error: {
          code: row.user.status === 'pending_verification'
            ? ErrorCodes.EMAIL_NOT_VERIFIED
            : ErrorCodes.ACCOUNT_LOCKED,
          message: row.user.status === 'pending_verification'
            ? 'Veuillez vérifier votre adresse email'
            : 'Compte suspendu. Contactez le support.',
        },
      })
      return
    }

    request.currentUser = {
      id: row.user.id,
      email: row.user.email,
      firstName: row.user.firstName,
      lastName: row.user.lastName,
      avatarUrl: row.user.avatarUrl,
      role: row.user.role,
      subscriptionPlan: row.user.subscriptionPlan,
      subscriptionStatus: row.user.subscriptionStatus,
    }
    request.sessionId = row.session.id
    if (!request.session) {
      (request as any).session = {}
    }
    (request as any).session.userId = row.user.id

  } catch (err) {
    logger.error({ err }, 'Erreur lors de la vérification de la session')
    void reply.status(500).send({
      success: false,
      error: { code: ErrorCodes.INTERNAL_ERROR, message: 'Erreur d\'authentification' },
    })
  }
}

/**
 * Vérifie que l'utilisateur connecté a un des rôles requis
 */
export function requireRole(
  ...roles: string[]
): (request: FastifyRequest, reply: FastifyReply) => Promise<void> {
  return async (request, reply) => {
    if (!request.currentUser) {
      void reply.status(401).send({
        success: false,
        error: { code: ErrorCodes.UNAUTHORIZED, message: 'Authentification requise' },
      })
      return
    }

    if (!roles.includes(request.currentUser.role)) {
      logger.warn(
        {
          userId: request.currentUser.id,
          userRole: request.currentUser.role,
          requiredRoles: roles,
          url: request.url,
        },
        'Accès refusé : rôle insuffisant'
      )
      void reply.status(403).send({
        success: false,
        error: {
          code: ErrorCodes.FORBIDDEN,
          message: 'Vous n\'avez pas les permissions nécessaires pour cette action',
        },
      })
      return
    }
  }
}

/**
 * Plateforme 100% gratuite : aucune restriction d'abonnement payant.
 * Conservé uniquement en no-op pour compatibilité des imports existants.
 */
export async function requireGold(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  if (!request.currentUser) {
    void reply.status(401).send({
      success: false,
      error: { code: ErrorCodes.UNAUTHORIZED, message: 'Authentification requise' },
    })
  }
}

export const requireCandidate = requireRole('candidate')
export const requireRecruiter = requireRole('recruiter', 'company_admin', 'platform_admin')
export const requirePlatformAdmin = requireRole('platform_admin')
export const requireGoldSubscription = requireGold

