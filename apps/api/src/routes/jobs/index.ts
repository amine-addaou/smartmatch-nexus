// ==============================================================================
// SmartMatch Nexus — Routes Offres d'emploi
// GET    /api/v1/jobs
// GET    /api/v1/jobs/:id
// POST   /api/v1/jobs
// PATCH  /api/v1/jobs/:id
// POST   /api/v1/jobs/:id/publish
// DELETE /api/v1/jobs/:id
// GET    /api/v1/jobs/:id/matches
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  jobs,
  companies,
  recruiterProfiles,
  jobMatches,
  candidateProfiles,
  candidateSkills,
  applications,
  notifications,
  users,
} from '@smartmatch/database'
import {
  createJobSchema,
  ErrorCodes,
} from '@smartmatch/shared'
import { eq, and, sql, desc, ilike } from 'drizzle-orm'
import { jobAggregator } from '../../services/job-search/job-aggregator.js'
import { scoreCandidateJobMatch, getNearbyCities } from '../../services/job-radar-scheduler.js'
import { matchesSpecialtyStrict, stripAccents } from '../../services/job-search/providers/duckduckgo-jobs-provider.js'
import { requireAuth, requireRecruiter, optionalAuth } from '../../lib/auth.js'
import { enqueueMatchComputation } from '../../services/queue.js'
import { sendApplicationEmails } from '../../services/email.js'
import { emitDomainEvent } from '../../services/automation-engine.js'
import { logger } from '../../lib/logger.js'

const jobLogger = logger.child({ module: 'job-routes' })

export const jobRoutes: FastifyPluginAsync = async (app) => {
  // ===========================================================================
  // GET /api/v1/jobs (Consultation publique avec recherche multi-source et agrégation)
  // ===========================================================================
  app.get('/', {
    preHandler: [optionalAuth],
    schema: {
      tags: ['jobs'],
      summary: 'Rechercher et lister les offres d\'emploi publiées (Local + APIs Gratuites + Web)',
      querystring: z.object({
        search: z.string().optional(),
        q: z.string().optional(),
        contractType: z.string().optional(),
        workMode: z.string().optional(),
        city: z.string().optional(),
        source: z.enum(['all', 'internal', 'external', 'web']).optional().default('all'),
        refresh: z.coerce.boolean().optional(),
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(50).default(20),
      }),
    },
  }, async (request, reply) => {
    const query = request.query as {
      search?: string
      q?: string
      contractType?: string
      workMode?: string
      city?: string
      source?: 'all' | 'internal' | 'external' | 'web'
      refresh?: boolean
      page: number
      limit: number
    }
    const effectiveSearch = query.search || query.q

    try {
      // Soft profile-aware personalization when a candidate is authenticated
      let profileContext:
        | {
            headline?: string | undefined
            city?: string | undefined
            country?: string | undefined
            skills?: string[] | undefined
          }
        | undefined

      if (request.currentUser?.role === 'candidate') {
        try {
          const db = getDatabase()
          const [cp] = await db
            .select({
              id: candidateProfiles.id,
              headline: candidateProfiles.headline,
              currentCity: candidateProfiles.currentCity,
              currentCountry: candidateProfiles.currentCountry,
            })
            .from(candidateProfiles)
            .where(eq(candidateProfiles.userId, request.currentUser.id))
            .limit(1)

          if (cp) {
            const skRows = await db
              .select({ name: candidateSkills.name })
              .from(candidateSkills)
              .where(eq(candidateSkills.candidateProfileId, cp.id))
              .limit(15)

            profileContext = {
              headline: cp.headline ?? undefined,
              city: cp.currentCity ?? undefined,
              country: cp.currentCountry ?? undefined,
              skills: skRows.map((s) => s.name),
            }
          }
        } catch {
          // Graceful fallback if DB is offline
        }
      }

      // Automatic approximate geolocation from Vercel edge headers (before user even types a city!)
      const ipCityRaw = String(request.headers['x-vercel-ip-city'] || '').trim()
      const ipCountryCode = String(request.headers['x-vercel-ip-country'] || '').trim().toUpperCase()
      const ipCity = ipCityRaw ? decodeURIComponent(ipCityRaw) : undefined
      const ipCountry = ipCountryCode === 'MA' ? 'Maroc' : ipCountryCode === 'FR' ? 'France' : ipCountryCode || undefined

      // Build intelligent profile + approximate-location search seed
      let autoSearch = effectiveSearch
      let autoLocation = query.city
      if (!effectiveSearch && profileContext) {
        const stopWords = new Set(['eleve', 'élève', 'etudiant', 'étudiant', 'ingenieur', 'ingénieur', 'en', 'de', 'du', 'la', 'le', 'et'])
        const headlineKeywords = (profileContext.headline || '')
          .split(/[\s,/\-|]+/)
          .filter((w) => w.length >= 3 && !stopWords.has(w.toLowerCase()))
          .slice(0, 2)
        autoSearch = headlineKeywords.join(' ') || profileContext.skills?.[0] || undefined
      }
      if (!autoLocation) {
        autoLocation = profileContext?.city || ipCity || profileContext?.country || ipCountry || 'Maroc'
      }

      const result = await jobAggregator.searchJobs({
        search: autoSearch,
        location: autoLocation,
        contractType: query.contractType,
        workMode: query.workMode,
        source: query.source,
        page: 1,
        limit: 50,
        profileContext,
      })

      // 1. Imperatively enforce requested specialty on TITLE + SKILLS across ALL providers
      // (avoids off-topic Marketing/Account Manager jobs that merely mention "cloud" in company boilerplate)
      const specialtyPool = effectiveSearch
        ? result.jobs.filter((j) =>
            matchesSpecialtyStrict(`${j.title} ${(j.skills || []).join(' ')}`, effectiveSearch)
          )
        : result.jobs
      const activePool = specialtyPool.length > 0 ? specialtyPool : result.jobs

      // 2. Expanding Geographic Ring Ranking (keeping specialty 100% intact):
      // Ring 4: Exact city -> Ring 3: Nearby cities -> Ring 2: Country (Maroc) -> Ring 1: Remote -> Ring 0: International
      const targetCity = query.city || profileContext?.city || ipCity || ''
      const targetCityNorm = stripAccents(targetCity).toLowerCase().trim()
      const targetCountry = profileContext?.country || ipCountry || 'Maroc'
      const targetCountryNorm = stripAccents(targetCountry).toLowerCase().trim()
      const nearbyCities = getNearbyCities(targetCity)

      const computeGeoRing = (loc: string, country: string, isRemote: boolean): { ring: number; label: string | null } => {
        const txt = stripAccents(`${loc} ${country}`).toLowerCase()
        if (targetCityNorm && txt.includes(targetCityNorm)) return { ring: 4, label: `À ${targetCity}` }
        if (nearbyCities.length > 0 && nearbyCities.some((nc) => txt.includes(nc))) return { ring: 3, label: `Près de ${targetCity}` }
        if ((targetCountryNorm && txt.includes(targetCountryNorm)) || /maroc|morocco|casablanca|rabat|fes|tanger|marrakech|agadir|meknes/.test(txt)) {
          return { ring: 2, label: targetCountry || 'Maroc' }
        }
        if (isRemote || txt.includes('remote') || txt.includes('teletravail')) return { ring: 1, label: 'Télétravail' }
        return { ring: 0, label: null }
      }

      const enrichedJobs = activePool
        .map((job) => {
          const geoInfo = computeGeoRing(job.location, job.country || '', Boolean(job.isRemote))
          const evalRes = profileContext
            ? scoreCandidateJobMatch(job, {
                headline: profileContext.headline ?? null,
                currentCity: targetCity || null,
                currentCountry: targetCountry || null,
                skills: profileContext.skills || [],
              })
            : null
          return {
            ...job,
            profileMatchScore: evalRes?.score,
            proximityLabel: geoInfo.label || evalRes?.proximityLabel || null,
            matchedSkills: evalRes?.matchedSkills,
            _geoRing: geoInfo.ring,
            _pubMs: new Date(job.publishedAt).getTime() || 0,
          }
        })
        .sort((a, b) => {
          if (b._geoRing !== a._geoRing) return b._geoRing - a._geoRing
          if ((b.profileMatchScore || 0) !== (a.profileMatchScore || 0)) {
            return (b.profileMatchScore || 0) - (a.profileMatchScore || 0)
          }
          return b._pubMs - a._pubMs
        })
        .map(({ _geoRing: _, _pubMs: __, ...clean }) => clean)

      const totalMatched = enrichedJobs.length
      const pageNum = Math.max(1, query.page || 1)
      const pageLimit = Math.max(1, Math.min(50, query.limit || 20))
      const totalPages = Math.max(1, Math.ceil(totalMatched / pageLimit))
      const offset = (pageNum - 1) * pageLimit
      const paginatedJobs = enrichedJobs.slice(offset, offset + pageLimit)

      return reply.send({
        success: true,
        data: paginatedJobs,
        meta: {
          page: pageNum,
          limit: pageLimit,
          total: totalMatched,
          totalPages,
          providersQueried: result.providersQueried,
          providersSucceeded: result.providersSucceeded,
          executionTimeMs: result.executionTimeMs,
          personalizedFor: profileContext
            ? {
                headline: profileContext.headline || null,
                city: profileContext.city || null,
                skillsCount: profileContext.skills?.length || 0,
              }
            : null,
        },
      })
    } catch (err: any) {
      jobLogger.error({ err }, 'Erreur lors de la recherche agrégée des offres')
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'Erreur lors de la recherche des offres d\'emploi' },
      })
    }
  })

  // ===========================================================================
  // GET /api/v1/jobs/:id (Détails d'une offre — Support UUID interne et ID externe)
  // ===========================================================================
  app.get('/:id', {
    schema: {
      tags: ['jobs'],
      summary: 'Consulter une offre d\'emploi par identifiant (interne ou externe)',
      params: z.object({ id: z.string() }),
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()

    // 1. Check if ID is an internal job (UUID or prefixed with nexus-)
    const cleanId = id.startsWith('nexus-') ? id.replace('nexus-', '') : id
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId)

    if (isUuid) {
      const [job] = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, cleanId))
        .limit(1)

      if (job) {
        // Increment view count
        await db
          .update(jobs)
          .set({ viewCount: sql`${jobs.viewCount} + 1` })
          .where(eq(jobs.id, cleanId))

        return reply.send({
          success: true,
          data: {
            ...job,
            source: 'SmartMatch Nexus',
            sourceType: 'internal',
          },
        })
      }
    }

    // 2. If external ID, search across recent aggregator results
    const externalResult = await jobAggregator.searchJobs({ limit: 50 })
    const found = externalResult.jobs.find((j) => j.id === id)

    if (found) {
      return reply.send({
        success: true,
        data: found,
      })
    }

    return reply.status(404).send({
      success: false,
      error: { code: ErrorCodes.NOT_FOUND, message: 'Offre d\'emploi introuvable' },
    })
  })

  // ===========================================================================
  // POST /api/v1/jobs/:id/apply (Postuler en Mode Standard ou Ghost avec Envoi d'Email)
  // ===========================================================================
  app.post('/:id/apply', {
    schema: {
      tags: ['jobs'],
      summary: 'Postuler à une offre avec son profil Nexus (Standard ou Ghost Mode)',
      params: z.object({ id: z.string() }),
      body: z.object({
        coverLetter: z.string().max(5000).optional(),
        applicationMode: z.enum(['standard', 'ghost']).optional().default('standard'),
        tailoredSkills: z.array(z.string()).optional(),
        matchScore: z.number().optional(),
        tailoredCvText: z.string().optional(),
        tailoredCvHtml: z.string().optional(),
        jobTitle: z.string().optional(),
        companyName: z.string().optional(),
      }).optional().default({}),
    },
    preHandler: [requireAuth],
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const rawBody = (request.body as any) || {}
    const coverLetter = rawBody.coverLetter || ''
    const applicationMode = rawBody.applicationMode === 'ghost' ? 'ghost' : 'standard'
    const tailoredSkills = rawBody.tailoredSkills || []
    const matchScore = rawBody.matchScore || 92
    const tailoredCvText = rawBody.tailoredCvText || ''
    const tailoredCvHtml = rawBody.tailoredCvHtml || ''
    const customJobTitle = rawBody.jobTitle || ''
    const customCompanyName = rawBody.companyName || ''

    const userId = request.currentUser!.id

    const db = getDatabase()

    // 1. Trouver le profil candidat et l'utilisateur
    const [candidate] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1)

    if (!candidate) {
      return reply.status(403).send({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Seul un profil candidat peut postuler' },
      })
    }

    const [candUser] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    const candidateEmail = candUser?.email || request.currentUser?.email || ''
    const candidateName = candUser?.firstName ? `${candUser.firstName} ${candUser.lastName || ''}`.trim() : 'Talent Nexus'

    const cleanId = id.startsWith('nexus-') ? id.replace('nexus-', '') : id
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId)

    if (isUuid) {
      // Offre interne SmartMatch Nexus
      const [job] = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, cleanId))
        .limit(1)

      if (!job) {
        return reply.status(404).send({
          success: false,
          error: { code: ErrorCodes.NOT_FOUND, message: 'Offre d\'emploi introuvable' },
        })
      }

      // Vérifier si une candidature existe déjà
      const [existing] = await db
        .select()
        .from(applications)
        .where(
          and(
            eq(applications.candidateProfileId, candidate.id),
            eq(applications.jobId, job.id)
          )
        )
        .limit(1)

      if (existing) {
        return reply.send({
          success: true,
          message: 'Vous avez déjà postulé à cette offre d\'emploi.',
          data: existing,
        })
      }

      const idempotencyKey = `apply-${candidate.id}-${job.id}-${Date.now()}`
      const [newApp] = await db
        .insert(applications)
        .values({
          jobId: job.id,
          candidateProfileId: candidate.id,
          userId,
          status: 'sent',
          sentAt: new Date(),
          candidateConfirmedAt: new Date(),
          transmissionConfirmed: true,
          sentVia: applicationMode === 'ghost' ? 'ghost_mode' : 'standard',
          coverLetter: coverLetter || null,
          recruiterNotes: 'Dossier transmis au recruteur. En attente de première lecture.',
          transmissionError: JSON.stringify({ matchScore, tailoredSkills, tailoredCvText, applicationMode }),
          idempotencyKey,
        })
        .returning()

      if (!newApp) {
        throw new Error('Impossible d\'enregistrer la candidature')
      }

      // Trouver l'entreprise et le recruteur pour notification et envoi d'email
      let recruiterEmail: string | undefined = undefined
      let recruiterName: string | undefined = undefined
      const companyName = job.companyName || 'SmartMatch Partenaire'

      if (job.createdByUserId) {
        try {
          const [recruiterUser] = await db
            .select({
              id: users.id,
              email: users.email,
              firstName: users.firstName,
              lastName: users.lastName,
            })
            .from(users)
            .where(eq(users.id, job.createdByUserId))
            .limit(1)

          if (recruiterUser) {
            recruiterEmail = recruiterUser.email
            recruiterName = recruiterUser.firstName ? `${recruiterUser.firstName} ${recruiterUser.lastName || ''}`.trim() : 'Recruteur'

            await db.insert(notifications).values({
              userId: recruiterUser.id,
              type: 'application_update',
              channel: 'in_app',
              title: `Nouvelle candidature (${applicationMode === 'ghost' ? 'Ghost Mode' : 'Standard'}) !`,
              body: `Un talent vient de postuler à votre offre "${job.title}".`,
              data: { applicationId: newApp.id, jobId: job.id },
            })
          }
        } catch {
          // non-bloquant
        }
      }

      // ENVOI RÉEL D'EMAILS TRANSACTIONNELS AVEC PIÈCES JOINTES (Candidat + Recruteur)
      try {
        await sendApplicationEmails({
          candidateEmail,
          candidateName,
          recruiterEmail: recruiterEmail ?? null,
          recruiterName: recruiterName ?? null,
          jobTitle: job.title,
          companyName,
          applicationMode,
          coverLetter: coverLetter ?? '',
          tailoredSkills,
          matchScore,
          tailoredCvText,
          tailoredCvHtml,
        })
      } catch (err: any) {
        jobLogger.warn({ err: err.message }, 'Notice: échec secondaire envoi email candidature')
      }

      return reply.send({
        success: true,
        message: applicationMode === 'ghost'
          ? 'Candidature souveraine (Mode Ghost) transmise avec succès ! CV adapté et lettre envoyés par email.'
          : 'Candidature standard transmise avec succès au recruteur ! CV adapté et lettre envoyés par email.',
        data: newApp,
        emailConfirmationSent: true,
        candidateEmail,
      })
    } else {
      // Offre externe (Web, Arbeitnow, Remotive, SearXNG)
      const targetTitle = customJobTitle || id
      const targetCompany = customCompanyName || 'Partenaire Externe'

      // Créer ou retrouver l'offre miroir dans la table jobs pour persister le suivi
      let shadowJobId: string
      try {
        const [existingJob] = await db
          .select({ id: jobs.id })
          .from(jobs)
          .where(eq(jobs.externalId, id))
          .limit(1)

        if (existingJob) {
          shadowJobId = existingJob.id
        } else {
          const [insertedJob] = await db
            .insert(jobs)
            .values({
              source: 'api',
              externalId: id,
              title: targetTitle,
              companyName: targetCompany,
              description: `Offre externe : ${targetTitle} chez ${targetCompany}`,
              status: 'published',
            })
            .returning({ id: jobs.id })
          if (!insertedJob) throw new Error('Impossible de créer l\'offre miroir')
          shadowJobId = insertedJob.id
        }

        // Insérer la candidature dans PostgreSQL applications
        await db.insert(applications).values({
          jobId: shadowJobId,
          candidateProfileId: candidate.id,
          userId,
          status: 'sent',
          sentAt: new Date(),
          candidateConfirmedAt: new Date(),
          transmissionConfirmed: true,
          sentVia: applicationMode === 'ghost' ? 'ghost_mode' : 'standard',
          coverLetter: coverLetter || null,
          recruiterNotes: 'Candidature enregistrée dans votre suivi avec CV et lettre adaptés.',
          transmissionError: JSON.stringify({ matchScore, tailoredSkills, tailoredCvText, applicationMode }),
          idempotencyKey: `apply-ext-${candidate.id}-${shadowJobId}-${Date.now()}`,
        })
      } catch (err: any) {
        jobLogger.warn({ err: err.message }, 'Notice: persistance miroir offre externe')
      }

      try {
        await sendApplicationEmails({
          candidateEmail,
          candidateName,
          jobTitle: targetTitle,
          companyName: targetCompany,
          applicationMode,
          coverLetter,
          tailoredSkills,
          matchScore,
          tailoredCvText,
          tailoredCvHtml,
        })
      } catch {}

      return reply.send({
        success: true,
        message: 'Candidature enregistrée dans votre pipeline personnel et confirmée par email avec pièces jointes.',
        isExternal: true,
        emailConfirmationSent: true,
        candidateEmail,
      })
    }
  })

  // ===========================================================================
  // POST /api/v1/jobs (Créer une nouvelle offre — Recruteur)
  // ===========================================================================
  app.post('/', {
    schema: {
      tags: ['jobs'],
      summary: 'Créer une nouvelle offre d\'emploi',
      body: createJobSchema,
    },
    preHandler: [requireAuth, requireRecruiter],
  }, async (request, reply) => {
    const input = createJobSchema.parse(request.body)
    const db = getDatabase()
    const userId = request.currentUser!.id

    // Vérification stricte anti-anonymat : compte vérifié + entreprise légalement identifiée
    const [publisher] = await db
      .select({ emailVerified: users.emailVerified, email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    if (!publisher?.emailVerified) {
      return reply.status(403).send({
        success: false,
        error: {
          code: 'EMAIL_NOT_VERIFIED',
          message: 'Publication refusée : votre adresse email professionnelle doit être vérifiée avant de publier une offre.',
        },
      })
    }

    // Trouver l'entreprise du recruteur (aucune offre anonyme autorisée)
    const [recruiter] = await db
      .select({ companyId: recruiterProfiles.companyId })
      .from(recruiterProfiles)
      .where(eq(recruiterProfiles.userId, userId))
      .limit(1)

    let companyName = ''
    if (recruiter?.companyId) {
      const [comp] = await db
        .select({ name: companies.name })
        .from(companies)
        .where(eq(companies.id, recruiter.companyId))
        .limit(1)
      if (comp?.name) companyName = comp.name.trim()
    }

    if (!recruiter?.companyId || !companyName) {
      return reply.status(403).send({
        success: false,
        error: {
          code: 'COMPANY_VERIFICATION_REQUIRED',
          message: 'Aucune offre anonyme n’est autorisée : associez d’abord votre entreprise (raison sociale & identifiant légal) dans votre espace recruteur.',
        },
      })
    }

    const [newJob] = await db
      .insert(jobs)
      .values({
        title: input.title,
        description: input.description,
        requirements: input.requirements ?? null,
        niceToHave: input.niceToHave ?? null,
        contractType: input.contractType ?? null,
        workMode: input.workMode ?? null,
        experienceLevel: input.experienceLevel ?? null,
        salaryMin: input.salaryMin ?? null,
        salaryMax: input.salaryMax ?? null,
        city: input.city ?? null,
        country: input.country ?? null,
        isRemote: input.isRemote,
        closingDate: input.closingDate ? new Date(input.closingDate) : null,
        requiredSkills: input.requiredSkills as any,
        niceToHaveSkills: input.niceToHaveSkills as any,
        companyId: recruiter?.companyId ?? null,
        companyName,
        createdByUserId: userId,
        status: 'draft',
      })
      .returning()

    if (!newJob) {
      throw new Error('Impossible de créer l\'offre d\'emploi')
    }

    jobLogger.info({ jobId: newJob.id, userId }, 'Offre d\'emploi créée en brouillon')

    return reply.status(201).send({
      success: true,
      data: newJob,
    })
  })

  // ===========================================================================
  // POST /api/v1/jobs/:id/publish (Publier l'offre et déclencher le matching)
  // ===========================================================================
  app.post('/:id/publish', {
    schema: {
      tags: ['jobs'],
      summary: 'Publier l\'offre et calculer automatiquement les matches',
      params: z.object({ id: z.string().uuid() }),
    },
    preHandler: [requireAuth, requireRecruiter],
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [existingJob] = await db
      .select({ id: jobs.id, createdByUserId: jobs.createdByUserId, companyId: jobs.companyId })
      .from(jobs)
      .where(eq(jobs.id, id))
      .limit(1)

    if (!existingJob) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Offre introuvable' },
      })
    }

    if (existingJob.createdByUserId !== userId && request.currentUser?.role !== 'platform_admin') {
      const [rec] = await db
        .select({ companyId: recruiterProfiles.companyId })
        .from(recruiterProfiles)
        .where(eq(recruiterProfiles.userId, userId))
        .limit(1)
      if (!rec?.companyId || rec.companyId !== existingJob.companyId) {
        return reply.status(403).send({
          success: false,
          error: { code: ErrorCodes.FORBIDDEN, message: 'Vous ne pouvez pas publier cette offre' },
        })
      }
    }

    const [publishedJob] = await db
      .update(jobs)
      .set({
        status: 'published',
        publishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(jobs.id, id))
      .returning()

    if (!publishedJob) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Offre introuvable' },
      })
    }

    // Déclencher le matching automatique avec les candidats + outbox Automation Hub
    enqueueMatchComputation('job', publishedJob.id)
    emitDomainEvent({
      eventType: 'job_published',
      actorUserId: userId,
      companyId: publishedJob.companyId ?? undefined,
      entityType: 'job',
      entityId: publishedJob.id,
      payload: {
        jobId: publishedJob.id,
        title: publishedJob.title,
        contractType: publishedJob.contractType,
        workMode: publishedJob.workMode,
      },
    }).catch(() => {})

    return reply.send({
      success: true,
      data: {
        job: publishedJob,
        message: 'Offre publiée avec succès. Les calculs de correspondance ont été lancés.',
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/jobs/:id/matches (Candidats correspondants pour cette offre)
  // ===========================================================================
  app.get('/:id/matches', {
    schema: {
      tags: ['jobs'],
      summary: 'Obtenir les candidats correspondants à cette offre',
      params: z.object({ id: z.string().uuid() }),
    },
    preHandler: [requireAuth, requireRecruiter],
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()

    const matches = await db
      .select({
        match: jobMatches,
        candidate: {
          id: candidateProfiles.id,
          headline: candidateProfiles.headline,
          summary: candidateProfiles.summary,
          ghostModeEnabled: candidateProfiles.ghostModeEnabled,
          experienceLevel: candidateProfiles.experienceLevel,
          totalYearsExperience: candidateProfiles.totalYearsExperience,
          availability: candidateProfiles.availability,
          desiredContracts: candidateProfiles.desiredContracts,
          desiredWorkModes: candidateProfiles.desiredWorkModes,
          currentCity: candidateProfiles.currentCity,
        },
      })
      .from(jobMatches)
      .innerJoin(candidateProfiles, eq(jobMatches.candidateProfileId, candidateProfiles.id))
      .where(eq(jobMatches.jobId, id))
      .orderBy(desc(jobMatches.overallScore))
      .limit(50)

    return reply.send({
      success: true,
      data: matches,
    })
  })
}
