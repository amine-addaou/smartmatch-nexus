// ==============================================================================
// SmartMatch Nexus — Routes Consentements et Droits RGPD
// GET   /api/v1/consents
// POST  /api/v1/consents
// GET   /api/v1/consents/export-data
// POST  /api/v1/consents/request-deletion
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  users,
  consentRecords,
  candidateProfiles,
  candidateSkills,
  candidateExperiences,
  candidateEducations,
  candidateDocuments,
  applications,
  auditLogs,
} from '@smartmatch/database'
import {
  upsertConsentSchema,
  ErrorCodes,
} from '@smartmatch/shared'
import { eq, and, sql } from 'drizzle-orm'
import { requireAuth } from '../../lib/auth.js'
import { logger } from '../../lib/logger.js'

const consentLogger = logger.child({ module: 'consent-routes' })

export const consentRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth)

  // ===========================================================================
  // GET /api/v1/consents
  // ===========================================================================
  app.get('/', {
    schema: {
      tags: ['consents'],
      summary: 'Lister les consentements actuels de l\'utilisateur',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    const records = await db
      .select()
      .from(consentRecords)
      .where(eq(consentRecords.userId, userId))

    return reply.send({
      success: true,
      data: records,
    })
  })

  // ===========================================================================
  // POST /api/v1/consents (Accorder ou révoquer un consentement spécifique)
  // ===========================================================================
  app.post('/', {
    schema: {
      tags: ['consents'],
      summary: 'Accorder ou révoquer un consentement RGPD spécifique',
      body: upsertConsentSchema,
    },
  }, async (request, reply) => {
    const input = upsertConsentSchema.parse(request.body)
    const db = getDatabase()
    const userId = request.currentUser!.id
    const ip = request.ip
    const userAgent = request.headers['user-agent'] ?? null

    const now = new Date()

    const [record] = await db
      .insert(consentRecords)
      .values({
        userId,
        consentType: input.consentType,
        granted: input.granted,
        grantedAt: input.granted ? now : null,
        revokedAt: !input.granted ? now : null,
        ipAddress: ip,
        userAgent,
        legalTextVersion: '1.0',
      })
      .onConflictDoUpdate({
        target: [consentRecords.userId, consentRecords.consentType],
        set: {
          granted: input.granted,
          grantedAt: input.granted ? now : sql`${consentRecords.grantedAt}`,
          revokedAt: !input.granted ? now : null,
          ipAddress: ip,
          userAgent,
          updatedAt: now,
        },
      })
      .returning()

    // Journal d'audit obligatoire pour la traçabilité RGPD
    await db.insert(auditLogs).values({
      userId,
      action: input.granted ? 'consent_granted' : 'consent_revoked',
      correlationId: request.id,
      ipAddress: ip,
      userAgent,
      context: { consentType: input.consentType, granted: input.granted },
      targetEntityType: 'consent',
      targetEntityId: record?.id ?? null,
    })

    consentLogger.info(
      { userId, consentType: input.consentType, granted: input.granted },
      'Consentement RGPD mis à jour et consigné en audit'
    )

    return reply.send({
      success: true,
      data: record,
    })
  })

  // ===========================================================================
  // GET /api/v1/consents/export-data (Droit à la portabilité des données — RGPD Art. 20)
  // ===========================================================================
  app.get('/export-data', {
    schema: {
      tags: ['consents'],
      summary: 'Exporter l\'intégralité des données personnelles de l\'utilisateur au format JSON',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1)

    let skills: any[] = []
    let experiences: any[] = []
    let educations: any[] = []

    if (profile) {
      skills = await db
        .select()
        .from(candidateSkills)
        .where(eq(candidateSkills.candidateProfileId, profile.id))
      experiences = await db
        .select()
        .from(candidateExperiences)
        .where(eq(candidateExperiences.candidateProfileId, profile.id))
      educations = await db
        .select()
        .from(candidateEducations)
        .where(eq(candidateEducations.candidateProfileId, profile.id))
    }

    const consents = await db
      .select()
      .from(consentRecords)
      .where(eq(consentRecords.userId, userId))

    const userApps = await db
      .select()
      .from(applications)
      .where(eq(applications.userId, userId))

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      user,
      profile,
      skills,
      experiences,
      educations,
      consents,
      applications: userApps,
    }

    // Trace dans le registre d'audit
    await db.insert(auditLogs).values({
      userId,
      action: 'data_exported',
      correlationId: request.id,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] ?? null,
      targetEntityType: 'user',
      targetEntityId: userId,
    })

    return reply
      .header('Content-Disposition', `attachment; filename="smartmatch-nexus-data-${userId}.json"`)
      .type('application/json')
      .send(exportPayload)
  })

  // ===========================================================================
  // POST /api/v1/consents/request-deletion (Droit à l'effacement — RGPD Art. 17)
  // ===========================================================================
  app.post('/request-deletion', {
    schema: {
      tags: ['consents'],
      summary: 'Demander la suppression définitive de son compte et de ses données',
      body: z.object({
        confirmEmail: z.string().email(),
      }),
    },
  }, async (request, reply) => {
    const { confirmEmail } = request.body as { confirmEmail: string }
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [user] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    if (!user || user.email.toLowerCase() !== confirmEmail.toLowerCase()) {
      return reply.status(400).send({
        success: false,
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'L\'adresse email de confirmation ne correspond pas au compte connecté',
        },
      })
    }

    // Marquage comme supprimé et anonymisation des données personnelles
    await db
      .update(users)
      .set({
        status: 'deleted',
        email: `deleted_${userId}@anonymized.smartmatch`,
        firstName: 'Anonymisé',
        lastName: 'Anonymisé',
        passwordHash: null,
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))

    // Révocation de toutes les sessions en base
    request.session.destroy()

    // Enregistrement d'audit (sans données personnelles)
    await db.insert(auditLogs).values({
      userId,
      action: 'user_deleted',
      correlationId: request.id,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] ?? null,
      targetEntityType: 'user',
      targetEntityId: userId,
    })

    return reply.send({
      success: true,
      data: {
        message: 'Votre compte et vos données ont été définitivement supprimés et anonymisés.',
      },
    })
  })
}
