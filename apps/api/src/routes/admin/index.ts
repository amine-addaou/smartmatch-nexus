// ==============================================================================
// SmartMatch Nexus — Routes Administration Plateforme
// GET   /api/v1/admin/stats
// GET   /api/v1/admin/users
// PATCH /api/v1/admin/users/:id/status
// GET   /api/v1/admin/audit-logs
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  users,
  candidateProfiles,
  recruiterProfiles,
  jobs,
  applications,
  jobMatches,
  auditLogs,
} from '@smartmatch/database'
import { ErrorCodes } from '@smartmatch/shared'
import { eq, and, sql, desc } from 'drizzle-orm'
import { requireAuth, requireRole } from '../../lib/auth.js'
import { logger } from '../../lib/logger.js'
import { getEmailServiceHealth, verifySmtpConnection } from '../../services/email.js'

const adminLogger = logger.child({ module: 'admin-routes' })

export const adminRoutes: FastifyPluginAsync = async (app) => {
  // Espace strictement réservé aux administrateurs de la plateforme
  app.addHook('preHandler', requireAuth)
  app.addHook('preHandler', requireRole('platform_admin'))

  // ===========================================================================
  // GET /api/v1/admin/stats
  // ===========================================================================
  app.get('/stats', {
    schema: {
      tags: ['admin'],
      summary: 'Statistiques globales de la plateforme (métriques réelles calculées)',
    },
  }, async (_request, reply) => {
    const db = getDatabase()

    const [usersRes, jobsRes, appsRes, matchesRes] =
      await Promise.all([
        db.select({ totalUsers: sql<number>`count(*)::int` }).from(users),
        db.select({ totalJobs: sql<number>`count(*)::int` }).from(jobs),
        db.select({ totalApps: sql<number>`count(*)::int` }).from(applications),
        db.select({ totalMatches: sql<number>`count(*)::int` }).from(jobMatches),
      ])

    return reply.send({
      success: true,
      data: {
        totalUsers: usersRes[0]?.totalUsers ?? 0,
        totalJobs: jobsRes[0]?.totalJobs ?? 0,
        totalApplications: appsRes[0]?.totalApps ?? 0,
        totalMatches: matchesRes[0]?.totalMatches ?? 0,
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/admin/users
  // ===========================================================================
  app.get('/users', {
    schema: {
      tags: ['admin'],
      summary: 'Lister les utilisateurs avec filtres et pagination',
      querystring: z.object({
        role: z.string().optional(),
        status: z.string().optional(),
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(20),
      }),
    },
  }, async (request, reply) => {
    const { role, status, page, limit } = request.query as {
      role?: string
      status?: string
      page: number
      limit: number
    }
    const db = getDatabase()
    const offset = (page - 1) * limit

    const conditions = []
    if (role) conditions.push(eq(users.role, role as any))
    if (status) conditions.push(eq(users.status, status as any))

    const userList = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        status: users.status,
        subscriptionPlan: users.subscriptionPlan,
        createdAt: users.createdAt,
        lastLoginAt: users.lastLoginAt,
      })
      .from(users)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(users.createdAt))
      .limit(limit)
      .offset(offset)

    const totalCountRows = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(users)
      .where(conditions.length ? and(...conditions) : undefined)
    const total = totalCountRows[0]?.total ?? 0

    return reply.send({
      success: true,
      data: userList,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  })

  // ===========================================================================
  // PATCH /api/v1/admin/users/:id/status
  // ===========================================================================
  app.patch('/users/:id/status', {
    schema: {
      tags: ['admin'],
      summary: 'Modifier le statut d\'un compte utilisateur (suspendre, réactiver)',
      params: z.object({ id: z.string().uuid() }),
      body: z.object({
        status: z.enum(['pending_verification', 'active', 'suspended', 'deleted']),
      }),
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const { status } = request.body as { status: any }
    const db = getDatabase()

    const [updated] = await db
      .update(users)
      .set({ status, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({ id: users.id, email: users.email, status: users.status })

    if (!updated) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Utilisateur introuvable' },
      })
    }

    adminLogger.info({ targetUserId: id, newStatus: status }, 'Statut utilisateur modifié par admin')

    return reply.send({
      success: true,
      data: updated,
    })
  })

  // ===========================================================================
  // GET /api/v1/admin/audit-logs
  // ===========================================================================
  app.get('/audit-logs', {
    schema: {
      tags: ['admin'],
      summary: 'Consulter les journaux d\'audit de sécurité de la plateforme',
      querystring: z.object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(30),
      }),
    },
  }, async (request, reply) => {
    const { page, limit } = request.query as { page: number; limit: number }
    const db = getDatabase()
    const offset = (page - 1) * limit

    const logs = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
      .offset(offset)

    const totalCountRows = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(auditLogs)
    const total = totalCountRows[0]?.total ?? 0

    return reply.send({
      success: true,
      data: logs,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/admin/email-health — Suivi sécurisé du service email
  // ===========================================================================
  app.get('/email-health', {
    schema: {
      tags: ['admin'],
      summary: 'État du fournisseur SMTP, compteurs de livraison et derniers événements anonymisés',
      querystring: z.object({
        probe: z.enum(['true', 'false']).optional(),
      }),
    },
  }, async (request, reply) => {
    const { probe } = request.query as { probe?: 'true' | 'false' }
    const health = getEmailServiceHealth()
    const smtpProbe = probe === 'true' ? await verifySmtpConnection() : null

    return reply.send({
      success: true,
      data: {
        ...health,
        smtpProbe,
      },
    })
  })
}
