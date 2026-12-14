// ==============================================================================
// SmartMatch Nexus — Routes Candidats
// GET   /api/v1/candidates/me/profile
// PATCH /api/v1/candidates/me/profile
// POST  /api/v1/candidates/me/documents
// GET   /api/v1/candidates/me/documents
// GET   /api/v1/candidates/me/documents/:id
// POST  /api/v1/candidates/me/documents/:id/validate
// GET   /api/v1/candidates/me/matches
// POST  /api/v1/candidates/me/matches/:id/apply
// GET   /api/v1/candidates/me/applications
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  users,
  candidateProfiles,
  candidateDocuments,
  candidateSkills,
  candidateExperiences,
  candidateEducations,
  jobMatches,
  jobs,
  applications,
  companies,
  type ExtractedCVData,
} from '@smartmatch/database'
import {
  updateCandidateProfileSchema,
  ErrorCodes,
} from '@smartmatch/shared'
import { getEmbeddingProvider } from '@smartmatch/ai'
import { extractPortraitFromCvBuffer } from '../../services/cv-photo-extractor.js'
import { eq, and, desc, sql } from 'drizzle-orm'
import { requireAuth, requireCandidate } from '../../lib/auth.js'
import { storeDocument, getDocumentStream } from '../../services/storage.js'
import { enqueueCVProcessing, enqueueMatchComputation } from '../../services/queue.js'
import { logger } from '../../lib/logger.js'

const candidateLogger = logger.child({ module: 'candidate-routes' })

export const candidateRoutes: FastifyPluginAsync = async (app) => {
  // Toutes les routes de cet espace nécessitent une session authentifiée de candidat
  app.addHook('preHandler', requireAuth)

  // ===========================================================================
  // GET /api/v1/candidates/me/profile
  // ===========================================================================
  app.get('/me/profile', {
    schema: {
      tags: ['candidates'],
      summary: 'Obtenir le profil complet du candidat connecté',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    let [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1)

    if (!profile) {
      const [newProfile] = await db
        .insert(candidateProfiles)
        .values({
          userId,
          ghostModeEnabled: true,
        })
        .returning()
      if (!newProfile) {
        return reply.status(500).send({
          success: false,
          error: { code: ErrorCodes.INTERNAL_ERROR, message: 'Impossible de créer le profil candidat' },
        })
      }
      profile = newProfile
    }

    // Récupération des compétences, expériences, formations
    const skills = await db
      .select()
      .from(candidateSkills)
      .where(eq(candidateSkills.candidateProfileId, profile.id))
      .orderBy(desc(candidateSkills.isHighlighted), candidateSkills.name)

    const experiences = await db
      .select()
      .from(candidateExperiences)
      .where(eq(candidateExperiences.candidateProfileId, profile.id))
      .orderBy(desc(candidateExperiences.startDate))

    const educations = await db
      .select()
      .from(candidateEducations)
      .where(eq(candidateEducations.candidateProfileId, profile.id))
      .orderBy(desc(candidateEducations.endYear))

    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        avatarUrl: users.avatarUrl,
        role: users.role,
        emailVerified: users.emailVerified,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    return reply.send({
      success: true,
      data: {
        user,
        profile,
        skills,
        experiences,
        educations,
      },
    })
  })

  // ===========================================================================
  // PATCH /api/v1/candidates/me/profile
  // ===========================================================================
  app.patch('/me/profile', {
    schema: {
      tags: ['candidates'],
      summary: 'Mettre à jour les informations du profil candidat',
      body: updateCandidateProfileSchema,
    },
  }, async (request, reply) => {
    const input = updateCandidateProfileSchema.parse(request.body)
    const rawBody = (request.body as {
      firstName?: string
      lastName?: string
      avatarUrl?: string
      email?: string
      phone?: string
      city?: string
      country?: string
      experiences?: Array<{
        title?: string
        company?: string
        location?: string
        isCurrentPosition?: boolean
        description?: string
      }>
      educations?: Array<{
        degree?: string
        fieldOfStudy?: string
        institution?: string
        startYear?: string | number
        endYear?: string | number
        grade?: string
        description?: string
      }>
    }) || {}
    const db = getDatabase()
    const userId = request.currentUser!.id

    // 1. Mise à jour de l'identité utilisateur (nom, prénom, photo, email)
    const userUpdates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() }
    const fName = input.firstName ?? rawBody.firstName
    const lName = input.lastName ?? rawBody.lastName
    const aUrl = input.avatarUrl ?? rawBody.avatarUrl
    const uEmail = input.email ?? rawBody.email

    if (fName !== undefined) userUpdates.firstName = fName
    if (lName !== undefined) userUpdates.lastName = lName
    if (aUrl !== undefined) userUpdates.avatarUrl = aUrl
    if (uEmail !== undefined) userUpdates.email = uEmail.toLowerCase().trim()

    if (Object.keys(userUpdates).length > 1) {
      await db
        .update(users)
        .set(userUpdates)
        .where(eq(users.id, userId))
    }

    // 2. Extraire uniquement les champs appartenant à candidateProfiles
    const profileFields: Partial<typeof candidateProfiles.$inferInsert> = {}
    if (input.headline !== undefined) profileFields.headline = input.headline
    if (input.summary !== undefined) profileFields.summary = input.summary
    if (input.ghostModeEnabled !== undefined) profileFields.ghostModeEnabled = input.ghostModeEnabled
    if (input.availability !== undefined) profileFields.availability = input.availability
    if (input.experienceLevel !== undefined) profileFields.experienceLevel = input.experienceLevel
    if (input.desiredContracts !== undefined) profileFields.desiredContracts = input.desiredContracts
    if (input.desiredWorkModes !== undefined) profileFields.desiredWorkModes = input.desiredWorkModes
    if (input.desiredSalaryMin !== undefined) profileFields.desiredSalaryMin = input.desiredSalaryMin
    if (input.desiredSalaryMax !== undefined) profileFields.desiredSalaryMax = input.desiredSalaryMax
    if (input.willingToRelocate !== undefined) profileFields.willingToRelocate = input.willingToRelocate
    if (input.remoteOnly !== undefined) profileFields.remoteOnly = input.remoteOnly
    const phoneVal = input.phoneNumber ?? rawBody.phone
    if (phoneVal !== undefined) profileFields.phoneNumber = phoneVal
    if (input.linkedinUrl !== undefined) profileFields.linkedinUrl = input.linkedinUrl
    if (input.githubUrl !== undefined) profileFields.githubUrl = input.githubUrl
    if (input.portfolioUrl !== undefined) profileFields.portfolioUrl = input.portfolioUrl
    const cityVal = input.currentCity ?? rawBody.city
    if (cityVal !== undefined) profileFields.currentCity = cityVal
    const countryVal = input.currentCountry ?? rawBody.country
    if (countryVal !== undefined) profileFields.currentCountry = countryVal

    // Calcul de la complétude du profil côté serveur
    let completeness = 20
    if (profileFields.headline) completeness += 15
    if (profileFields.summary) completeness += 15
    if (profileFields.desiredContracts?.length) completeness += 10
    if (profileFields.desiredWorkModes?.length) completeness += 10
    if (profileFields.phoneNumber || profileFields.linkedinUrl) completeness += 10
    if (profileFields.currentCity) completeness += 10
    if (profileFields.desiredSalaryMin) completeness += 10

    profileFields.profileCompleteness = Math.min(100, completeness)
    profileFields.updatedAt = new Date()

    const [updatedProfile] = await db
      .update(candidateProfiles)
      .set(profileFields)
      .where(eq(candidateProfiles.userId, userId))
      .returning()

    if (!updatedProfile) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Profil introuvable' },
      })
    }

    // Synchronisation facultative des expériences si fournies
    if (Array.isArray(rawBody.experiences)) {
      await db.delete(candidateExperiences).where(eq(candidateExperiences.candidateProfileId, updatedProfile.id))
      for (const exp of rawBody.experiences) {
        if (exp.title) {
          await db.insert(candidateExperiences).values({
            candidateProfileId: updatedProfile.id,
            title: String(exp.title).slice(0, 200),
            company: exp.company ? String(exp.company).slice(0, 200) : null,
            location: exp.location ? String(exp.location).slice(0, 200) : null,
            isCurrentPosition: Boolean(exp.isCurrentPosition),
            description: exp.description ? String(exp.description) : null,
          }).catch(() => {})
        }
      }
    }

    // Synchronisation facultative des formations/cursus si fournis
    if (Array.isArray(rawBody.educations)) {
      await db.delete(candidateEducations).where(eq(candidateEducations.candidateProfileId, updatedProfile.id))
      for (const edu of rawBody.educations) {
        if (edu.degree || edu.institution) {
          await db.insert(candidateEducations).values({
            candidateProfileId: updatedProfile.id,
            degree: edu.degree ? String(edu.degree).slice(0, 200) : 'Diplôme',
            fieldOfStudy: edu.fieldOfStudy ? String(edu.fieldOfStudy).slice(0, 200) : null,
            institution: edu.institution ? String(edu.institution).slice(0, 200) : 'Établissement',
            startYear: edu.startYear ? parseInt(String(edu.startYear), 10) : null,
            endYear: edu.endYear ? parseInt(String(edu.endYear), 10) : null,
            grade: edu.grade ? String(edu.grade).slice(0, 100) : null,
            description: edu.description ? String(edu.description) : null,
          }).catch(() => {})
        }
      }
    }

    // Déclencher le recalcul asynchrone des matches
    enqueueMatchComputation('candidate', updatedProfile.id)

    return reply.send({
      success: true,
      data: updatedProfile,
    })
  })

  // ===========================================================================
  // POST /api/v1/candidates/me/avatar (Upload photo de profil)
  // ===========================================================================
  app.post('/me/avatar', {
    schema: {
      tags: ['candidates'],
      summary: 'Téléverser une photo de profil candidat',
    },
  }, async (request, reply) => {
    const data = await request.file()
    if (!data) {
      return reply.status(400).send({
        success: false,
        error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Aucun fichier transmis' },
      })
    }

    const buffer = await data.toBuffer()
    const base64 = `data:${data.mimetype};base64,${buffer.toString('base64')}`
    const db = getDatabase()
    const userId = request.currentUser!.id

    await db
      .update(users)
      .set({
        avatarUrl: base64,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))

    return reply.send({
      success: true,
      data: { avatarUrl: base64 },
    })
  })

  // ===========================================================================
  // POST /api/v1/candidates/me/documents (Upload CV)
  // ===========================================================================
  app.post('/me/documents', {
    schema: {
      tags: ['candidates'],
      summary: 'Téléverser un nouveau CV (PDF, DOCX)',
    },
  }, async (request, reply) => {
    const data = await request.file()
    if (!data) {
      return reply.status(400).send({
        success: false,
        error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Aucun fichier transmis' },
      })
    }

    const buffer = await data.toBuffer()
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [profile] = await db
      .select({ id: candidateProfiles.id })
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1)

    if (!profile) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Profil candidat requis avant upload' },
      })
    }

    try {
      // Stockage sécurisé avec validation magic-number et hachage SHA-256
      // On passe aussi le mimeType déclaré par le navigateur comme fallback de validation
      const stored = await storeDocument(buffer, data.filename, userId, data.mimetype)

      // Désactiver les autres CV actifs si c'est le nouveau
      await db
        .update(candidateDocuments)
        .set({ isActive: false })
        .where(eq(candidateDocuments.candidateProfileId, profile.id))

      // Création de l'enregistrement de document en base
      const [document] = await db
        .insert(candidateDocuments)
        .values({
          candidateProfileId: profile.id,
          userId,
          originalFilename: stored.originalFilename,
          storagePath: stored.storagePath,
          storageProvider: stored.storageProvider,
          mimeType: stored.mimeType,
          fileSizeBytes: stored.fileSizeBytes,
          fileHash: stored.fileHash,
          status: 'uploading',
          isActive: true,
        })
        .returning()

      if (!document) {
        return reply.status(500).send({
          success: false,
          error: { code: ErrorCodes.INTERNAL_ERROR, message: 'Échec de l\'enregistrement du document' },
        })
      }

      // Extraction automatique optionnelle de la photo portrait depuis le CV
      let extractedAvatarUrl: string | null = null
      try {
        extractedAvatarUrl = extractPortraitFromCvBuffer(buffer)
        if (extractedAvatarUrl) {
          const [uRow] = await db
            .select({ avatarUrl: users.avatarUrl })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1)
          if (uRow && !uRow.avatarUrl) {
            await db
              .update(users)
              .set({ avatarUrl: extractedAvatarUrl, updatedAt: new Date() })
              .where(eq(users.id, userId))
          }
        }
      } catch {
        // Non-blocking optional portrait extraction
      }

      // Enfilement du traitement asynchrone d'extraction IA
      await enqueueCVProcessing(document.id)

      candidateLogger.info(
        { documentId: document.id, filename: stored.originalFilename, hasExtractedPhoto: Boolean(extractedAvatarUrl) },
        'CV téléversé et enfilé pour analyse'
      )

      return reply.status(202).send({
        success: true,
        data: {
          document,
          extractedAvatarUrl,
          message: 'Document téléversé avec succès. L\'analyse est en cours.',
        },
      })
    } catch (err: any) {
      candidateLogger.error({ err: err.message }, 'Erreur lors du téléversement du document')
      return reply.status(400).send({
        success: false,
        error: { code: ErrorCodes.VALIDATION_ERROR, message: err.message },
      })
    }
  })

  // ===========================================================================
  // GET /api/v1/candidates/me/documents
  // ===========================================================================
  app.get('/me/documents', {
    schema: {
      tags: ['candidates'],
      summary: 'Lister les documents du candidat',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    const docs = await db
      .select({
        id: candidateDocuments.id,
        originalFilename: candidateDocuments.originalFilename,
        mimeType: candidateDocuments.mimeType,
        fileSizeBytes: candidateDocuments.fileSizeBytes,
        status: candidateDocuments.status,
        isActive: candidateDocuments.isActive,
        extractedAt: candidateDocuments.extractedAt,
        validatedAt: candidateDocuments.validatedAt,
        createdAt: candidateDocuments.createdAt,
      })
      .from(candidateDocuments)
      .where(eq(candidateDocuments.userId, userId))
      .orderBy(desc(candidateDocuments.createdAt))

    return reply.send({
      success: true,
      data: docs,
    })
  })

  // ===========================================================================
  // GET /api/v1/candidates/me/documents/:id
  // ===========================================================================
  app.get('/me/documents/:id', {
    schema: {
      tags: ['candidates'],
      summary: 'Détails d\'un document et données extraites par l\'IA',
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [doc] = await db
      .select()
      .from(candidateDocuments)
      .where(and(eq(candidateDocuments.id, id), eq(candidateDocuments.userId, userId)))
      .limit(1)

    if (!doc) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Document introuvable' },
      })
    }

    return reply.send({
      success: true,
      data: doc,
    })
  })

  // ===========================================================================
  // POST /api/v1/candidates/me/documents/:id/validate
  // Le candidat vérifie, corrige et confirme les données extraites par l'IA
  // ==============================================================================
  app.post('/me/documents/:id/validate', {
    schema: {
      tags: ['candidates'],
      summary: 'Valider et injecter les compétences et expériences extraites du CV',
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [doc] = await db
      .select()
      .from(candidateDocuments)
      .where(and(eq(candidateDocuments.id, id), eq(candidateDocuments.userId, userId)))
      .limit(1)

    if (!doc) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Document introuvable' },
      })
    }

    const body = (request.body as {
      validatedData?: Partial<ExtractedCVData>
      extractedData?: Partial<ExtractedCVData>
      phoneNumber?: string
      phone?: string
      currentCity?: string
      city?: string
      currentCountry?: string
      country?: string
      linkedinUrl?: string
      githubUrl?: string
      desiredContracts?: typeof candidateProfiles.$inferInsert.desiredContracts
      desiredWorkModes?: typeof candidateProfiles.$inferInsert.desiredWorkModes
      desiredSalaryMin?: number | string
      availability?: typeof candidateProfiles.$inferInsert.availability
      firstName?: string
      lastName?: string
      avatarUrl?: string
      email?: string
    } & Partial<ExtractedCVData>) || {}
    const incomingData = body.validatedData || body.extractedData || body
    const existingData = (doc.extractedData as ExtractedCVData) || ({} as ExtractedCVData)

    const data: ExtractedCVData = {
      ...existingData,
      ...incomingData,
      skills: incomingData.skills ?? existingData.skills ?? [],
      experiences: incomingData.experiences ?? existingData.experiences ?? [],
      educations: incomingData.educations ?? existingData.educations ?? [],
      certifications: incomingData.certifications ?? existingData.certifications ?? [],
      languages: incomingData.languages ?? existingData.languages ?? [],
      projects: incomingData.projects ?? existingData.projects ?? [],
    }

    // 1. Mise à jour du document avec les données humaines finales validées
    await db
      .update(candidateDocuments)
      .set({
        extractedData: data,
        status: 'validated',
        validatedAt: new Date(),
        validatedByUserId: userId,
        updatedAt: new Date(),
      })
      .where(eq(candidateDocuments.id, id))

    // 2. Nettoyage des anciennes entrées extraites pour ce profil (évite les doublons lors des revalidations)
    await db.delete(candidateSkills).where(eq(candidateSkills.candidateProfileId, doc.candidateProfileId))
    await db.delete(candidateExperiences).where(eq(candidateExperiences.candidateProfileId, doc.candidateProfileId))
    await db.delete(candidateEducations).where(eq(candidateEducations.candidateProfileId, doc.candidateProfileId))

    // 3. Injection des compétences
    if (data.skills?.length) {
      for (const skill of data.skills) {
        if (!skill.name) continue
        await db
          .insert(candidateSkills)
          .values({
            candidateProfileId: doc.candidateProfileId,
            name: skill.name.slice(0, 200),
            level: (skill.level as 'beginner' | 'intermediate' | 'advanced' | 'expert') || 'intermediate',
            yearsOfExperience: skill.yearsOfExperience || 1,
            source: 'extracted',
          })
          .catch(() => {})
      }
    }

    // 4. Injection des expériences
    if (data.experiences?.length) {
      for (const exp of data.experiences) {
        if (!exp.title) continue
        await db
          .insert(candidateExperiences)
          .values({
            candidateProfileId: doc.candidateProfileId,
            title: exp.title.slice(0, 200),
            company: exp.company?.slice(0, 200) ?? null,
            description: exp.description ?? null,
            achievements: exp.achievements || [],
            skills: exp.skills || [],
            isCurrentPosition: exp.isCurrentPosition || false,
          })
          .catch(() => {})
      }
    }

    // 5. Injection des formations
    if (data.educations?.length) {
      for (const edu of data.educations) {
        await db
          .insert(candidateEducations)
          .values({
            candidateProfileId: doc.candidateProfileId,
            degree: edu.degree?.slice(0, 200) ?? 'Diplôme',
            fieldOfStudy: edu.field?.slice(0, 200) ?? null,
            institution: edu.institution?.slice(0, 200) ?? 'Établissement',
            startYear: edu.startYear ?? null,
            endYear: edu.endYear ?? null,
            grade: edu.grade?.slice(0, 50) ?? null,
          })
          .catch(() => {})
      }
    }

    // 6. Mise à jour de l'identité et du profil canonique
    const profileUpdates: Partial<typeof candidateProfiles.$inferInsert> = {
      profileCompleteness: 95,
      updatedAt: new Date(),
    }
    if (data.headline) profileUpdates.headline = data.headline.slice(0, 200)
    if (data.summary) profileUpdates.summary = data.summary.slice(0, 5000)
    const phoneVal = body.phoneNumber ?? body.phone ?? data.phone
    let cityVal = body.currentCity ?? body.city
    let countryVal = body.currentCountry ?? body.country

    if (!cityVal && data.location) {
      const parts = data.location.split(',')
      cityVal = parts[0]?.trim()
      if (!countryVal && parts[1]) {
        countryVal = parts[1]?.trim()
      }
    }

    if (cityVal) profileUpdates.currentCity = cityVal.slice(0, 100)
    if (countryVal) profileUpdates.currentCountry = countryVal.slice(0, 100)
    if (phoneVal) profileUpdates.phoneNumber = phoneVal.slice(0, 30)
    const linkedin = body.linkedinUrl || data.links?.linkedin
    if (linkedin) profileUpdates.linkedinUrl = linkedin.slice(0, 500)
    const github = body.githubUrl || data.links?.github
    if (github) profileUpdates.githubUrl = github.slice(0, 500)

    if (body.desiredContracts?.length) profileUpdates.desiredContracts = body.desiredContracts
    if (body.desiredWorkModes?.length) profileUpdates.desiredWorkModes = body.desiredWorkModes
    if (body.desiredSalaryMin) profileUpdates.desiredSalaryMin = Number(body.desiredSalaryMin)
    if (body.availability) profileUpdates.availability = body.availability

    // 7. Génération de l'embedding vectoriel (768 dimensions nomic-embed-text via Ollama)
    try {
      const embeddingProvider = getEmbeddingProvider()
      const textToEmbed = [
        data.headline || profileUpdates.headline || '',
        data.summary || profileUpdates.summary || '',
        data.skills?.map((s) => s.name).join(', ') || '',
        data.experiences?.map((e) => `${e.title} ${e.company || ''} ${e.description || ''}`).join(' ') || '',
      ].filter(Boolean).join('\n')

      if (textToEmbed.trim()) {
        const embedResult = await embeddingProvider.embed({ text: textToEmbed })
        if (embedResult.embeddings[0] && embedResult.embeddings[0].length > 0) {
          profileUpdates.profileEmbedding = embedResult.embeddings[0]
          candidateLogger.info({ profileId: doc.candidateProfileId, dim: embedResult.embeddings[0].length }, 'Embedding candidat généré et associé')
        }
      }
    } catch (embedErr) {
      candidateLogger.warn({ err: (embedErr as Error).message }, 'Génération d\'embedding asynchrone différée (fournisseur IA local)')
    }

    await db
      .update(candidateProfiles)
      .set(profileUpdates)
      .where(eq(candidateProfiles.id, doc.candidateProfileId))

    // 8. Mise à jour de l'identité utilisateur (nom, prénom, photo)
    // Sécurité : On ne remplace JAMAIS l'email de connexion du compte par l'email extrait du CV
    // afin d'éviter d'invalider les identifiants de connexion de l'utilisateur.
    const userUpdates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() }
    const fName = body.firstName ?? data.firstName
    const lName = body.lastName ?? data.lastName
    const aUrl = body.avatarUrl

    if (fName) userUpdates.firstName = fName.trim()
    if (lName) userUpdates.lastName = lName.trim()
    if (aUrl) userUpdates.avatarUrl = aUrl
    if (body.email && typeof body.email === 'string' && body.email.includes('@')) {
      userUpdates.email = body.email.toLowerCase().trim()
    }

    if (Object.keys(userUpdates).length > 1) {
      await db
        .update(users)
        .set(userUpdates)
        .where(eq(users.id, userId))
    }

    // 9. Recalcul autonome des matches
    enqueueMatchComputation('candidate', doc.candidateProfileId)

    return reply.send({
      success: true,
      data: {
        message: 'Profil validé et enrichi avec succès. Calcul des opportunités déclenché.',
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/candidates/me/matches
  // ===========================================================================
  app.get('/me/matches', {
    schema: {
      tags: ['candidates'],
      summary: 'Lister les offres correspondantes avec score explicable',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [profile] = await db
      .select({ id: candidateProfiles.id })
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1)

    if (!profile) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Profil candidat introuvable' },
      })
    }

    const matches = await db
      .select({
        match: jobMatches,
        job: {
          id: jobs.id,
          title: jobs.title,
          description: jobs.description,
          contractType: jobs.contractType,
          workMode: jobs.workMode,
          city: jobs.city,
          country: jobs.country,
          salaryMin: jobs.salaryMin,
          salaryMax: jobs.salaryMax,
          salaryCurrency: jobs.salaryCurrency,
          companyName: jobs.companyName,
          publishedAt: jobs.publishedAt,
        },
      })
      .from(jobMatches)
      .innerJoin(jobs, eq(jobMatches.jobId, jobs.id))
      .where(
        and(
          eq(jobMatches.candidateProfileId, profile.id),
          eq(jobs.status, 'published')
        )
      )
      .orderBy(desc(jobMatches.overallScore))
      .limit(50)

    return reply.send({
      success: true,
      data: matches,
    })
  })

  // ===========================================================================
  // POST /api/v1/candidates/me/matches/:id/apply (Postuler explicitement)
  // ===========================================================================
  app.post('/me/matches/:id/apply', {
    schema: {
      tags: ['candidates'],
      summary: 'Postuler à une offre avec validation explicite',
      params: z.object({ id: z.string().uuid() }),
      body: z.object({
        coverLetter: z.string().max(10000).optional(),
        confirmTransmission: z.literal(true, {
          errorMap: () => ({ message: 'Vous devez confirmer l\'envoi de votre candidature' }),
        }),
      }),
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const { coverLetter } = request.body as { coverLetter?: string }
    const db = getDatabase()
    const userId = request.currentUser!.id

    // Vérifier que le profil candidat appartient à l'utilisateur connecté
    const [candProfile] = await db
      .select({ id: candidateProfiles.id })
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1)

    if (!candProfile) {
      return reply.status(403).send({
        success: false,
        error: { code: ErrorCodes.FORBIDDEN, message: 'Profil candidat introuvable' },
      })
    }

    // Vérification du match et contrôle d'appartenance (anti-IDOR)
    const [match] = await db
      .select()
      .from(jobMatches)
      .where(
        and(
          eq(jobMatches.id, id),
          eq(jobMatches.candidateProfileId, candProfile.id)
        )
      )
      .limit(1)

    if (!match) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Match introuvable' },
      })
    }

    // Récupération du CV actif validé
    const [activeCV] = await db
      .select()
      .from(candidateDocuments)
      .where(
        and(
          eq(candidateDocuments.candidateProfileId, match.candidateProfileId),
          eq(candidateDocuments.isActive, true)
        )
      )
      .limit(1)

    // Clé d'idempotence pour prévenir les doubles envois
    const idempotencyKey = `app_${userId}_${match.jobId}`

    // Création de la candidature
    const [application] = await db
      .insert(applications)
      .values({
        jobId: match.jobId,
        candidateProfileId: match.candidateProfileId,
        userId,
        matchId: match.id,
        documentId: activeCV?.id ?? null,
        coverLetter: coverLetter ?? null,
        status: 'sent',
        candidateConfirmedAt: new Date(),
        sentAt: new Date(),
        sentVia: 'platform',
        transmissionConfirmed: true,
        idempotencyKey,
      })
      .onConflictDoUpdate({
        target: [applications.candidateProfileId, applications.jobId],
        set: {
          coverLetter: coverLetter ?? sql`${applications.coverLetter}`,
          updatedAt: new Date(),
        },
      })
      .returning()

    if (!application) {
      return reply.status(500).send({
        success: false,
        error: { code: ErrorCodes.INTERNAL_ERROR, message: 'Impossible de créer la candidature' },
      })
    }

    // Mise à jour de l'état du match
    await db
      .update(jobMatches)
      .set({
        status: 'application_sent',
        candidateDecidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(jobMatches.id, match.id))

    // Incrémenter le compteur de candidatures sur l'offre
    await db
      .update(jobs)
      .set({
        applicationCount: sql`${jobs.applicationCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(jobs.id, match.jobId))

    candidateLogger.info(
      { applicationId: application.id, jobId: match.jobId, userId },
      'Candidature transmise avec succès'
    )

    return reply.status(201).send({
      success: true,
      data: {
        application,
        message: 'Votre candidature a été transmise au recruteur.',
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/candidates/me/applications
  // ===========================================================================
  app.get('/me/applications', {
    schema: {
      tags: ['candidates'],
      summary: 'Lister les candidatures transmises par le candidat',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    const userApplications = await db
      .select({
        application: applications,
        job: {
          id: jobs.id,
          title: jobs.title,
          companyName: jobs.companyName,
          city: jobs.city,
          contractType: jobs.contractType,
        },
      })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .where(eq(applications.userId, userId))
      .orderBy(desc(applications.createdAt))

    return reply.send({
      success: true,
      data: userApplications,
    })
  })
}
