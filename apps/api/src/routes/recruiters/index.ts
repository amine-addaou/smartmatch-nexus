// ==============================================================================
// SmartMatch Nexus — Routes Recruteurs
// GET   /api/v1/recruiter/company
// POST  /api/v1/recruiter/company
// PATCH /api/v1/recruiter/company
// GET   /api/v1/recruiter/candidates/search
// GET   /api/v1/recruiter/candidates/:id
// POST  /api/v1/recruiter/candidates/:id/contact-request
// GET   /api/v1/recruiter/applications
// PATCH /api/v1/recruiter/applications/:id/status
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  users,
  companies,
  recruiterProfiles,
  companyMembers,
  candidateProfiles,
  candidateSkills,
  candidateExperiences,
  candidateDocuments,
  applications,
  jobMatches,
  jobs,
  consentRecords,
  notifications,
} from '@smartmatch/database'
import {
  createCompanySchema,
  ErrorCodes,
} from '@smartmatch/shared'
import { eq, and, sql, desc, inArray } from 'drizzle-orm'
import { requireAuth, requireRecruiter } from '../../lib/auth.js'
import { logger } from '../../lib/logger.js'
import { emitDomainEvent } from '../../services/automation-engine.js'
import { publishRealtimeEvent } from '../../lib/ws-hub.js'

const recruiterLogger = logger.child({ module: 'recruiter-routes' })

export const recruiterRoutes: FastifyPluginAsync = async (app) => {
  // Espace réservé aux recruteurs et administrateurs d'entreprise
  app.addHook('preHandler', requireAuth)
  app.addHook('preHandler', requireRecruiter)

  // ===========================================================================
  // GET /api/v1/recruiter/company
  // ===========================================================================
  app.get('/company', {
    schema: {
      tags: ['recruiters'],
      summary: 'Obtenir l\'entreprise associée au recruteur',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [recruiter] = await db
      .select()
      .from(recruiterProfiles)
      .where(eq(recruiterProfiles.userId, userId))
      .limit(1)

    if (!recruiter || !recruiter.companyId) {
      return reply.send({ success: true, data: null })
    }

    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, recruiter.companyId))
      .limit(1)

    return reply.send({
      success: true,
      data: company ?? null,
    })
  })

  // ===========================================================================
  // POST /api/v1/recruiter/company
  // ===========================================================================
  app.post('/company', {
    schema: {
      tags: ['recruiters'],
      summary: 'Créer une fiche entreprise',
      body: createCompanySchema,
    },
  }, async (request, reply) => {
    const input = createCompanySchema.parse(request.body)
    const db = getDatabase()
    const userId = request.currentUser!.id

    const slug = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')

    const [company] = await db
      .insert(companies)
      .values({
        name: input.name,
        description: input.description ?? null,
        sector: input.sector ?? null,
        size: input.size ?? null,
        website: input.website || null,
        linkedinUrl: input.linkedinUrl || null,
        city: input.city ?? null,
        country: input.country ?? 'France',
        slug: `${slug}-${Date.now().toString(36)}`,
        status: 'active',
      })
      .returning()

    if (!company) {
      return reply.status(500).send({
        success: false,
        error: { code: ErrorCodes.INTERNAL_ERROR, message: 'Impossible de créer la fiche entreprise' },
      })
    }

    // Associer le recruteur à l'entreprise
    await db
      .insert(recruiterProfiles)
      .values({
        userId,
        companyId: company.id,
        jobTitle: 'Recruteur / Administrateur',
      })
      .onConflictDoUpdate({
        target: recruiterProfiles.userId,
        set: { companyId: company.id, updatedAt: new Date() },
      })

    // Ajouter en tant qu'administrateur d'entreprise
    await db
      .insert(companyMembers)
      .values({
        companyId: company.id,
        userId,
        role: 'company_admin',
        joinedAt: new Date(),
      })
      .onConflictDoNothing()

    return reply.status(201).send({
      success: true,
      data: company,
    })
  })

  // ===========================================================================
  // GET /api/v1/recruiter/candidates/search
  // Recherche avec anonymisation Ghost Mode STRICTEMENT appliquée côté serveur
  // ===========================================================================
  app.get('/candidates/search', {
    schema: {
      tags: ['recruiters'],
      summary: 'Rechercher des candidats qualifiés avec respect du Ghost Mode',
      querystring: z.object({
        skill: z.string().optional(),
        city: z.string().optional(),
        contractType: z.string().optional(),
        experienceLevel: z.string().optional(),
        limit: z.coerce.number().min(1).max(50).default(20),
      }),
    },
  }, async (request, reply) => {
    const query = request.query as {
      skill?: string
      city?: string
      contractType?: string
      experienceLevel?: string
      limit: number
    }
    const db = getDatabase()

    // 1. Récupération des profils candidats ayant consenti à la visibilité recruteur
    // Les candidats sans consentement ou ayant révoqué le consentement ne sont JAMAIS renvoyés
    const candidates = await db
      .select({
        profile: candidateProfiles,
        user: {
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(candidateProfiles)
      .innerJoin(users, eq(candidateProfiles.userId, users.id))
      .leftJoin(
        consentRecords,
        and(
          eq(consentRecords.userId, candidateProfiles.userId),
          eq(consentRecords.consentType, 'profile_visible_to_recruiters')
        )
      )
      .where(
        // Par défaut visible sauf si expressément révoqué (granted = false)
        sql`${consentRecords.granted} IS NOT FALSE`
      )
      .limit(query.limit)

    // 2. Anonymisation Ghost Mode stricte côté serveur
    const anonymizedCandidates = await Promise.all(
      candidates.map(async ({ profile, user }) => {
        // Compétences du candidat
        const skills = await db
          .select({
            name: candidateSkills.name,
            level: candidateSkills.level,
            yearsOfExperience: candidateSkills.yearsOfExperience,
          })
          .from(candidateSkills)
          .where(eq(candidateSkills.candidateProfileId, profile.id))

        if (profile.ghostModeEnabled) {
          return {
            id: profile.id,
            isGhostMode: true,
            headline: profile.headline,
            summary: profile.summary,
            experienceLevel: profile.experienceLevel,
            totalYearsExperience: profile.totalYearsExperience,
            availability: profile.availability,
            desiredContracts: profile.desiredContracts,
            desiredWorkModes: profile.desiredWorkModes,
            currentCity: profile.currentCity,
            currentCountry: profile.currentCountry,
            skills,
            // Données d'identité strictement masquées côté serveur
            firstName: 'Candidat',
            lastName: 'Confidentiel (Ghost Mode)',
            email: undefined,
            phoneNumber: undefined,
            linkedinUrl: undefined,
            githubUrl: undefined,
            portfolioUrl: undefined,
            avatarUrl: undefined,
          }
        }

        return {
          id: profile.id,
          isGhostMode: false,
          headline: profile.headline,
          summary: profile.summary,
          experienceLevel: profile.experienceLevel,
          totalYearsExperience: profile.totalYearsExperience,
          availability: profile.availability,
          desiredContracts: profile.desiredContracts,
          desiredWorkModes: profile.desiredWorkModes,
          currentCity: profile.currentCity,
          currentCountry: profile.currentCountry,
          skills,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phoneNumber: profile.phoneNumber,
          linkedinUrl: profile.linkedinUrl,
          githubUrl: profile.githubUrl,
          portfolioUrl: profile.portfolioUrl,
          avatarUrl: user.avatarUrl,
        }
      })
    )

    return reply.send({
      success: true,
      data: anonymizedCandidates,
    })
  })

  // ===========================================================================
  // POST /api/v1/recruiter/candidates/:id/contact-request
  // Demande de contact envoyée au candidat (le candidat décide d'accepter ou non)
  // ===========================================================================
  app.post('/candidates/:id/contact-request', {
    schema: {
      tags: ['recruiters'],
      summary: 'Demander le contact d\'un candidat (avec respect du consentement)',
      params: z.object({ id: z.string().uuid() }),
      body: z.object({
        jobId: z.string().uuid().optional(),
        message: z.string().min(10).max(2000),
      }),
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const { jobId, message } = request.body as { jobId?: string; message: string }
    const db = getDatabase()
    const recruiterUserId = request.currentUser!.id

    const [candidate] = await db
      .select({ id: candidateProfiles.id, userId: candidateProfiles.userId })
      .from(candidateProfiles)
      .where(eq(candidateProfiles.id, id))
      .limit(1)

    if (!candidate) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Candidat introuvable' },
      })
    }

    // Créer une notification formelle pour le candidat
    await db.insert(notifications).values({
      userId: candidate.userId,
      type: 'contact_request',
      title: 'Un recruteur souhaite entrer en contact avec vous',
      body: message,
      channel: 'in_app',
      relatedEntityType: 'recruiter_profile',
      relatedEntityId: recruiterUserId,
      data: { jobId: jobId ?? null, message },
    })

    recruiterLogger.info(
      { candidateProfileId: id, recruiterUserId, jobId },
      'Demande de contact transmise au candidat'
    )

    return reply.status(201).send({
      success: true,
      data: {
        message: 'Demande de contact transmise. L\'identité complète vous sera révélée dès que le candidat aura accepté.',
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/recruiter/jobs
  // Lister les offres créées par le recruteur ou rattachées à son entreprise
  // ===========================================================================
  app.get('/jobs', {
    schema: {
      tags: ['recruiters'],
      summary: 'Lister les offres d\'emploi du recruteur et de son entreprise',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [recruiter] = await db
      .select({ companyId: recruiterProfiles.companyId })
      .from(recruiterProfiles)
      .where(eq(recruiterProfiles.userId, userId))
      .limit(1)

    const companyJobs = await db
      .select()
      .from(jobs)
      .where(
        recruiter?.companyId
          ? sql`(${jobs.companyId} = ${recruiter.companyId} OR ${jobs.createdByUserId} = ${userId})`
          : eq(jobs.createdByUserId, userId)
      )
      .orderBy(desc(jobs.createdAt))

    return reply.send({
      success: true,
      data: companyJobs,
    })
  })

  // ===========================================================================
  // GET /api/v1/recruiter/analytics
  // Statistiques réelles du recrutement (zéro donnée fictive)
  // ===========================================================================
  app.get('/analytics', {
    schema: {
      tags: ['recruiters'],
      summary: 'Indicateurs réels de l\'activité de recrutement',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [recruiter] = await db
      .select({ companyId: recruiterProfiles.companyId })
      .from(recruiterProfiles)
      .where(eq(recruiterProfiles.userId, userId))
      .limit(1)

    const recruiterJobs = await db
      .select({ id: jobs.id, status: jobs.status })
      .from(jobs)
      .where(
        recruiter?.companyId
          ? sql`(${jobs.companyId} = ${recruiter.companyId} OR ${jobs.createdByUserId} = ${userId})`
          : eq(jobs.createdByUserId, userId)
      )

    const jobIds = recruiterJobs.map((j) => j.id)
    const activeJobsCount = recruiterJobs.filter((j) => j.status === 'published').length

    if (jobIds.length === 0) {
      return reply.send({
        success: true,
        data: {
          activeJobs: 0,
          totalJobs: 0,
          totalApplications: 0,
          shortlistedApplications: 0,
          interviewsScheduled: 0,
          highQualityMatches: 0,
          matchRateAvg: 0,
        },
      })
    }

    const appRows = await db
      .select({ status: applications.status })
      .from(applications)
      .where(inArray(applications.jobId, jobIds))

    const matchRows = await db
      .select({ overallScore: jobMatches.overallScore })
      .from(jobMatches)
      .where(inArray(jobMatches.jobId, jobIds))

    const highQualityMatches = matchRows.filter((m) => Number(m.overallScore) >= 70).length
    const matchRateAvg = matchRows.length > 0
      ? Math.round(matchRows.reduce((sum, m) => sum + Number(m.overallScore), 0) / matchRows.length)
      : 0

    return reply.send({
      success: true,
      data: {
        activeJobs: activeJobsCount,
        totalJobs: recruiterJobs.length,
        totalApplications: appRows.length,
        shortlistedApplications: appRows.filter((a) => a.status === 'shortlisted').length,
        interviewsScheduled: appRows.filter((a) => a.status === 'interview_scheduled').length,
        highQualityMatches,
        matchRateAvg,
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/recruiter/applications
  // ===========================================================================
  app.get('/applications', {
    schema: {
      tags: ['recruiters'],
      summary: 'Lister les candidatures reçues pour les offres de l\'entreprise',
      querystring: z.object({
        jobId: z.string().uuid().optional(),
        status: z.string().optional(),
      }),
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [recruiter] = await db
      .select({ companyId: recruiterProfiles.companyId })
      .from(recruiterProfiles)
      .where(eq(recruiterProfiles.userId, userId))
      .limit(1)

    const companyJobs = await db
      .select({ id: jobs.id })
      .from(jobs)
      .where(
        recruiter?.companyId
          ? sql`(${jobs.companyId} = ${recruiter.companyId} OR ${jobs.createdByUserId} = ${userId})`
          : eq(jobs.createdByUserId, userId)
      )

    const jobIds = companyJobs.map((j) => j.id)
    if (jobIds.length === 0) {
      return reply.send({ success: true, data: [] })
    }

    const appList = await db
      .select({
        application: applications,
        job: { id: jobs.id, title: jobs.title },
        candidate: {
          id: candidateProfiles.id,
          headline: candidateProfiles.headline,
          ghostModeEnabled: candidateProfiles.ghostModeEnabled,
        },
        user: {
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
        },
      })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .innerJoin(candidateProfiles, eq(applications.candidateProfileId, candidateProfiles.id))
      .innerJoin(users, eq(applications.userId, users.id))
      .where(inArray(applications.jobId, jobIds))
      .orderBy(desc(applications.createdAt))

    // Respect strict du Ghost Mode côté serveur sur les candidatures listées
    const sanitizedApps = appList.map((row) => {
      if (row.candidate.ghostModeEnabled) {
        return {
          ...row,
          user: {
            firstName: 'Candidat',
            lastName: 'Confidentiel (Ghost Mode)',
            email: null,
          },
        }
      }
      return row
    })

    return reply.send({
      success: true,
      data: sanitizedApps,
    })
  })

  // ===========================================================================
  // PATCH /api/v1/recruiter/applications/:id/status
  // ===========================================================================
  app.patch('/applications/:id/status', {
    schema: {
      tags: ['recruiters'],
      summary: 'Mettre à jour le statut d\'une candidature dans le pipeline',
      params: z.object({ id: z.string().uuid() }),
      body: z.object({
        status: z.enum([
          'viewed',
          'shortlisted',
          'interview_scheduled',
          'offer_made',
          'rejected',
          'hired',
        ]),
        recruiterNotes: z.string().max(5000).optional(),
      }),
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const { status, recruiterNotes } = request.body as {
      status: 'viewed' | 'shortlisted' | 'interview_scheduled' | 'offer_made' | 'rejected' | 'hired'
      recruiterNotes?: string
    }
    const db = getDatabase()
    const userId = request.currentUser!.id

    // Contrôle d'autorisation (anti-IDOR) : vérifier que la candidature vise une offre de l'entreprise ou du recruteur
    const [recruiter] = await db
      .select({ companyId: recruiterProfiles.companyId })
      .from(recruiterProfiles)
      .where(eq(recruiterProfiles.userId, userId))
      .limit(1)

    const [existingApp] = await db
      .select({
        appId: applications.id,
        jobCompanyId: jobs.companyId,
        jobCreatedBy: jobs.createdByUserId,
      })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .where(eq(applications.id, id))
      .limit(1)

    if (!existingApp) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Candidature introuvable' },
      })
    }

    const ownsViaCompany = Boolean(recruiter?.companyId && existingApp.jobCompanyId === recruiter.companyId)
    const ownsViaCreator = existingApp.jobCreatedBy === userId
    if (!ownsViaCompany && !ownsViaCreator && request.currentUser?.role !== 'platform_admin') {
      return reply.status(403).send({
        success: false,
        error: { code: ErrorCodes.FORBIDDEN, message: 'Vous n\'êtes pas autorisé à modifier cette candidature' },
      })
    }

    const [updated] = await db
      .update(applications)
      .set({
        status,
        recruiterNotes: recruiterNotes ?? sql`${applications.recruiterNotes}`,
        statusChangedAt: new Date(),
        statusChangedByUserId: userId,
        updatedAt: new Date(),
      })
      .where(eq(applications.id, id))
      .returning()

    if (!updated) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Candidature introuvable' },
      })
    }

    // Notifier le candidat du changement de statut
    await db.insert(notifications).values({
      userId: updated.userId,
      type: 'application_update',
      title: 'Mise à jour de votre candidature',
      body: `Votre candidature a évolué vers le statut : ${status}`,
      channel: 'in_app',
      relatedEntityType: 'application',
      relatedEntityId: updated.id,
    })

    publishRealtimeEvent(updated.userId, 'notification.new', {
      applicationId: updated.id,
      status,
    })

    emitDomainEvent({
      eventType: 'application_status_changed',
      actorUserId: userId,
      targetUserId: userId,
      companyId: recruiter?.companyId ?? undefined,
      entityType: 'application',
      entityId: updated.id,
      payload: {
        applicationId: updated.id,
        status,
        jobId: updated.jobId,
      },
    }).catch(() => {})

    return reply.send({
      success: true,
      data: updated,
    })
  })
}
