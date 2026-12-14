// ==============================================================================
// SmartMatch Nexus — Public Unauthenticated Routes
// Public Profiles, Companies, and Professional Contact
// Strict Privacy: Ghost Mode Candidate Data is strictly redacted
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  companies,
  jobs,
  companyMembers,
  candidateProfiles,
  candidateSkills,
  candidateExperiences,
  candidateEducations,
  users,
  notifications,
} from '@smartmatch/database'
import { eq, and, desc, sql } from 'drizzle-orm'
import { logger } from '../../lib/logger.js'
import { extractRawTextFromBuffer, parseCVWithAI } from '../../services/cv-parser.js'
import { runStructuredIntelligence } from '../../services/nexus-ai.js'
import { jobAggregator } from '../../services/job-search/job-aggregator.js'
import { searchTheWeb } from '../../services/web-search.js'

const publicLogger = logger.child({ module: 'public-routes' })

export const publicRoutes: FastifyPluginAsync = async (app) => {
  // ===========================================================================
  // GET /api/v1/public/candidates/:id — Profil public d'un candidat
  // ===========================================================================
  app.get('/candidates/:id', {
    schema: {
      tags: ['public'],
      summary: 'Consulter le profil public d\'un candidat (avec respect strict du Ghost Mode)',
      params: z.object({ id: z.string().uuid() }),
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()

    const [candidate] = await db
      .select({
        profile: candidateProfiles,
        user: {
          firstName: users.firstName,
          lastName: users.lastName,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(candidateProfiles)
      .innerJoin(users, eq(candidateProfiles.userId, users.id))
      .where(eq(candidateProfiles.id, id))
      .limit(1)

    if (!candidate) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Profil candidat introuvable' },
      })
    }

    const { profile, user } = candidate

    // Récupération des compétences publiques
    const skills = await db
      .select({
        id: candidateSkills.id,
        name: candidateSkills.name,
        level: candidateSkills.level,
        yearsOfExperience: candidateSkills.yearsOfExperience,
        isHighlighted: candidateSkills.isHighlighted,
      })
      .from(candidateSkills)
      .where(eq(candidateSkills.candidateProfileId, profile.id))

    // Récupération des expériences
    const experiences = await db
      .select({
        id: candidateExperiences.id,
        title: candidateExperiences.title,
        company: candidateExperiences.company,
        location: candidateExperiences.location,
        startDate: candidateExperiences.startDate,
        endDate: candidateExperiences.endDate,
        isCurrentPosition: candidateExperiences.isCurrentPosition,
        description: candidateExperiences.description,
        achievements: candidateExperiences.achievements,
        skills: candidateExperiences.skills,
      })
      .from(candidateExperiences)
      .where(eq(candidateExperiences.candidateProfileId, profile.id))
      .orderBy(desc(candidateExperiences.startDate))

    // Récupération des formations
    const educations = await db
      .select({
        id: candidateEducations.id,
        degree: candidateEducations.degree,
        fieldOfStudy: candidateEducations.fieldOfStudy,
        institution: candidateEducations.institution,
        startYear: candidateEducations.startYear,
        endYear: candidateEducations.endYear,
        description: candidateEducations.description,
      })
      .from(candidateEducations)
      .where(eq(candidateEducations.candidateProfileId, profile.id))
      .orderBy(desc(candidateEducations.startYear))

    // APPLICATION DU GHOST MODE STRICT
    if (profile.ghostModeEnabled) {
      return reply.send({
        success: true,
        data: {
          id: profile.id,
          userId: profile.userId,
          isGhostMode: true,
          displayName: 'Candidat Vérifié (Mode Ghost Actif)',
          headline: profile.headline || 'Talent Ingénierie & Cybersécurité',
          summary: profile.summary,
          experienceLevel: profile.experienceLevel,
          totalYearsExperience: profile.totalYearsExperience,
          availability: profile.availability,
          desiredContracts: profile.desiredContracts,
          desiredWorkModes: profile.desiredWorkModes,
          currentCity: profile.currentCity,
          currentCountry: profile.currentCountry,
          languages: profile.languages,
          skills,
          // Masquer le nom de l'entreprise actuelle pour protéger l'anonymat
          experiences: experiences.map((exp) => ({
            ...exp,
            company: exp.isCurrentPosition ? 'Entreprise Confidentielle (Ghost Mode)' : exp.company,
          })),
          educations,
          // STRICTEMENT MASQUÉ
          email: undefined,
          phoneNumber: undefined,
          avatarUrl: undefined,
          linkedinUrl: undefined,
          githubUrl: undefined,
          portfolioUrl: undefined,
        },
      })
    }

    // Profil public standard (Ghost mode désactivé)
    return reply.send({
      success: true,
      data: {
        id: profile.id,
        userId: profile.userId,
        isGhostMode: false,
        displayName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Candidat Nexus',
        avatarUrl: user.avatarUrl,
        headline: profile.headline,
        summary: profile.summary,
        experienceLevel: profile.experienceLevel,
        totalYearsExperience: profile.totalYearsExperience,
        availability: profile.availability,
        desiredContracts: profile.desiredContracts,
        desiredWorkModes: profile.desiredWorkModes,
        currentCity: profile.currentCity,
        currentCountry: profile.currentCountry,
        linkedinUrl: profile.linkedinUrl,
        githubUrl: profile.githubUrl,
        portfolioUrl: profile.portfolioUrl,
        languages: profile.languages,
        skills,
        experiences,
        educations,
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/public/companies/:slug — Profil public d'une entreprise
  // ===========================================================================
  app.get('/companies/:slug', {
    schema: {
      tags: ['public'],
      summary: 'Consulter la vitrine publique d\'une entreprise et ses offres publiées',
      params: z.object({ slug: z.string().min(1) }),
    },
  }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const db = getDatabase()

    const [company] = await db
      .select({
        id: companies.id,
        name: companies.name,
        slug: companies.slug,
        description: companies.description,
        website: companies.website,
        logoUrl: companies.logoUrl,
        size: companies.size,
        sector: companies.sector,
        city: companies.city,
        country: companies.country,
        linkedinUrl: companies.linkedinUrl,
        status: companies.status,
        createdAt: companies.createdAt,
      })
      .from(companies)
      .where(eq(companies.slug, slug))
      .limit(1)

    if (!company) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Entreprise introuvable' },
      })
    }

    const publishedJobs = await db
      .select({
        id: jobs.id,
        title: jobs.title,
        description: jobs.description,
        contractType: jobs.contractType,
        workMode: jobs.workMode,
        city: jobs.city,
        country: jobs.country,
        isRemote: jobs.isRemote,
        salaryMin: jobs.salaryMin,
        salaryMax: jobs.salaryMax,
        salaryCurrency: jobs.salaryCurrency,
        requiredSkills: jobs.requiredSkills,
        publishedAt: jobs.publishedAt,
      })
      .from(jobs)
      .where(and(eq(jobs.companyId, company.id), eq(jobs.status, 'published')))
      .orderBy(desc(jobs.publishedAt))

    return reply.send({
      success: true,
      data: {
        ...company,
        jobs: publishedJobs,
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/public/contact — Envoi de message de contact professionnel
  // ===========================================================================
  app.post('/contact', {
    schema: {
      tags: ['public'],
      summary: 'Envoyer une demande de contact professionnelle ou un message',
      body: z.object({
        targetType: z.enum(['company', 'candidate', 'recruiter']),
        targetId: z.string().min(1),
        senderName: z.string().min(2),
        senderEmail: z.string().email(),
        subject: z.string().min(3),
        message: z.string().min(10).max(3000),
      }),
    },
  }, async (request, reply) => {
    const { targetType, targetId, senderName, senderEmail, subject, message } = request.body as {
      targetType: 'company' | 'candidate' | 'recruiter'
      targetId: string
      senderName: string
      senderEmail: string
      subject: string
      message: string
    }
    const db = getDatabase()

    if (targetType === 'company') {
      const [company] = await db
        .select()
        .from(companies)
        .where(eq(companies.id, targetId))
        .limit(1)

      if (!company) {
        return reply.status(404).send({ success: false, error: { message: 'Entreprise introuvable' } })
      }

      const members = await db
        .select({ userId: companyMembers.userId })
        .from(companyMembers)
        .where(eq(companyMembers.companyId, company.id))

      for (const m of members) {
        await db.insert(notifications).values({
          userId: m.userId,
          type: 'contact_request',
          title: `Message pour ${company.name} : ${subject}`,
          body: `De: ${senderName} (${senderEmail})\n\n${message}`,
          channel: 'in_app',
          data: { senderName, senderEmail, subject, message, companyId: company.id },
        })
      }
    } else if (targetType === 'candidate') {
      const [candidate] = await db
        .select({ id: candidateProfiles.id, userId: candidateProfiles.userId })
        .from(candidateProfiles)
        .where(eq(candidateProfiles.id, targetId))
        .limit(1)

      if (!candidate) {
        return reply.status(404).send({ success: false, error: { message: 'Candidat introuvable' } })
      }

      await db.insert(notifications).values({
        userId: candidate.userId,
        type: 'contact_request',
        title: `Prise de contact professionnelle : ${subject}`,
        body: `De: ${senderName} (${senderEmail})\n\n${message}`,
        channel: 'in_app',
        data: { senderName, senderEmail, subject, message },
      })
    }

    publicLogger.info({ targetType, targetId, senderEmail }, 'Prise de contact enregistrée')

    return reply.send({
      success: true,
      message: 'Demande de contact transmise avec succès.',
    })
  })

  // ===========================================================================
  // POST /api/v1/public/analyze-cv — Analyse IA instantanée & éphémère sans compte
  // ===========================================================================
  app.post('/analyze-cv', {
    schema: {
      tags: ['public'],
      summary: 'Analyser un CV (PDF/DOCX/texte) par IA sans connexion et recommander des offres réelles',
    },
    preHandler: [
      app.rateLimit({ max: 8, timeWindow: '15 minutes' }),
    ],
  }, async (request, reply) => {
    const t0 = Date.now()
    let rawText = ''
    let targetRole = ''
    let targetCity = ''
    let fileName = 'CV_texte'

    try {
      if (request.isMultipart()) {
        const parts = request.parts()
        for await (const part of parts) {
          if (part.type === 'file') {
            const allowedMimes = [
              'application/pdf',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'text/plain',
            ]
            if (!allowedMimes.includes(part.mimetype)) {
              return reply.status(400).send({
                success: false,
                error: { code: 'INVALID_FILE_TYPE', message: 'Format accepté : PDF, DOCX ou TXT.' },
              })
            }
            const buf = await part.toBuffer()
            if (buf.length > 5 * 1024 * 1024) {
              return reply.status(400).send({
                success: false,
                error: { code: 'FILE_TOO_LARGE', message: 'Le fichier ne doit pas dépasser 5 Mo.' },
              })
            }
            fileName = part.filename || 'CV'
            rawText = await extractRawTextFromBuffer(buf, part.mimetype)
          } else if (part.fieldname === 'targetRole' && typeof part.value === 'string') {
            targetRole = part.value.trim().slice(0, 120)
          } else if (part.fieldname === 'city' && typeof part.value === 'string') {
            targetCity = part.value.trim().slice(0, 80)
          } else if (part.fieldname === 'cvText' && typeof part.value === 'string' && !rawText) {
            rawText = part.value.trim()
          }
        }
      } else {
        const bodySchema = z.object({
          cvText: z.string().min(40, 'Collez au moins 40 caractères de votre CV').max(25000),
          targetRole: z.string().max(120).optional(),
          city: z.string().max(80).optional(),
        })
        const parsed = bodySchema.safeParse(request.body)
        if (!parsed.success) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message || 'Contenu du CV invalide',
            },
          })
        }
        rawText = parsed.data.cvText
        targetRole = parsed.data.targetRole?.trim() || ''
        targetCity = parsed.data.city?.trim() || ''
      }

      if (!rawText || rawText.trim().length < 40) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'EMPTY_CV',
            message: 'Impossible d’extraire suffisamment de texte de ce CV. Vérifiez le fichier ou collez le texte directement.',
          },
        })
      }

      // 1. Extraction structurée via le parseur CV existant (sans enregistrement en base)
      const cvResult = await parseCVWithAI(rawText.slice(0, 14000))
      const extracted = cvResult.extractedData
      const extractedSkills = (extracted.skills || [])
        .map((s) => (typeof s === 'string' ? s : s.name))
        .filter(Boolean)
        .slice(0, 14)

      const detectedRole =
        targetRole ||
        extracted.headline ||
        extracted.experiences?.[0]?.title ||
        'Profil Professionnel'

      // 2. Audit exécutif IA (Groq -> Gemini)
      interface PublicCVAudit {
        atsScore: number
        detectedRole: string
        executiveSummary: string
        strengths: string[]
        improvements: string[]
        missingKeywords: string[]
      }

      const aiAudit = await runStructuredIntelligence<PublicCVAudit>({
        taskType: 'chat',
        purpose: 'Audit rapide et bienveillant d’un CV visiteur (sans stockage)',
        scope: { role: 'anonymous' },
        prompt: `Tu es un expert recrutement senior. Analyse ce CV et retourne STRICTEMENT un objet JSON valide :
{
  "atsScore": number (entre 45 et 96, réaliste selon clarté, impact chiffré, structure et compétences),
  "detectedRole": "Intitulé précis du métier principal",
  "executiveSummary": "Synthèse claire en 2 phrases en français",
  "strengths": ["Point fort concret 1", "Point fort concret 2", "Point fort concret 3"],
  "improvements": ["Amélioration actionnable 1", "Amélioration actionnable 2", "Amélioration actionnable 3"],
  "missingKeywords": ["Compétence utile 1", "Compétence utile 2", "Compétence utile 3"]
}`,
        contextData: {
          targetRole: targetRole || undefined,
          targetCity: targetCity || undefined,
          extractedSkills,
          experiencesCount: extracted.experiences?.length || 0,
          educationsCount: extracted.educations?.length || 0,
          cvExcerpt: rawText.slice(0, 4500),
        },
        maxTokens: 700,
      })

      const auditData: PublicCVAudit = aiAudit?.data && typeof aiAudit.data.atsScore === 'number'
        ? {
            atsScore: Math.min(98, Math.max(40, Math.round(aiAudit.data.atsScore))),
            detectedRole: aiAudit.data.detectedRole || detectedRole,
            executiveSummary:
              aiAudit.data.executiveSummary ||
              `Profil identifié sur le métier "${detectedRole}" avec ${extractedSkills.length} compétence(s) repérée(s).`,
            strengths: Array.isArray(aiAudit.data.strengths) && aiAudit.data.strengths.length > 0
              ? aiAudit.data.strengths.slice(0, 3)
              : [
                  `${extractedSkills.length || 'Plusieurs'} compétences clés clairement identifiables.`,
                  'Parcours structuré et exploitable par les moteurs de recherche recruteurs.',
                  'Expériences professionnelles lisibles pour une première qualification.',
                ],
            improvements: Array.isArray(aiAudit.data.improvements) && aiAudit.data.improvements.length > 0
              ? aiAudit.data.improvements.slice(0, 3)
              : [
                  'Ajoutez des résultats chiffrés (%, budgets, volumes) sur vos 2 dernières expériences.',
                  'Précisez un titre de poste clair et la ville / disponibilité en haut du CV.',
                  'Alignez vos mots-clés techniques avec les offres visées.',
                ],
            missingKeywords: Array.isArray(aiAudit.data.missingKeywords)
              ? aiAudit.data.missingKeywords.slice(0, 5)
              : [],
          }
        : {
            atsScore: Math.min(92, 58 + Math.min(28, extractedSkills.length * 3)),
            detectedRole,
            executiveSummary: `Profil détecté : ${detectedRole}. ${extractedSkills.length} compétences extraites automatiquement.`,
            strengths: [
              'Structure lisible par les outils de sélection automatique.',
              `${extractedSkills.length} compétence(s) technique(s) ou métier détectée(s).`,
              'Base solide pour cibler des offres qualifiées.',
            ],
            improvements: [
              'Quantifiez vos réalisations clés avec des indicateurs mesurables.',
              'Ajoutez un résumé de 3 lignes orienté impact en tête de CV.',
              'Mettez en avant vos compétences prioritaires dans la moitié supérieure.',
            ],
            missingKeywords: [],
          }

      // 3. Recommandation automatique de 3 offres réelles adaptées au CV et à la ville
      let recommendedJobs: any[] = []
      try {
        const jobRes = await jobAggregator.searchJobs({
          search: targetRole || extractedSkills.slice(0, 2).join(' ') || undefined,
          location: targetCity || undefined,
          limit: 3,
          profileContext: {
            headline: auditData.detectedRole,
            city: targetCity || undefined,
            skills: extractedSkills,
          },
        })
        recommendedJobs = jobRes.jobs.slice(0, 3)
      } catch {
        recommendedJobs = []
      }

      publicLogger.info(
        { fileName, skillsCount: extractedSkills.length, provider: aiAudit?.provider || cvResult.providerUsed, ms: Date.now() - t0 },
        'Analyse CV publique éphémère terminée'
      )

      return reply.send({
        success: true,
        data: {
          fileName,
          atsScore: auditData.atsScore,
          detectedRole: auditData.detectedRole,
          executiveSummary: auditData.executiveSummary,
          skills: extractedSkills,
          strengths: auditData.strengths,
          improvements: auditData.improvements,
          missingKeywords: auditData.missingKeywords,
          recommendedJobs,
          provider: aiAudit?.provider || cvResult.providerUsed,
          model: aiAudit?.model || cvResult.modelUsed,
          durationMs: Date.now() - t0,
        },
      })
    } catch (err) {
      publicLogger.error({ err: (err as Error).message }, 'Erreur analyse CV publique')
      return reply.status(500).send({
        success: false,
        error: { code: 'ANALYSIS_FAILED', message: 'Impossible d’analyser ce CV pour le moment. Réessayez.' },
      })
    }
  })

  // ===========================================================================
  // GET /api/v1/public/hiring-companies — Annuaire intelligent & auto-actualisé (5 min)
  // Filtre strictement les blogs/médias et extrait les vrais employeurs actifs
  // ===========================================================================
  interface LiveHiringCompany {
    id: string
    name: string
    slug?: string | undefined
    sector: string
    city: string
    summary: string
    isMorocco: boolean
    isRemote: boolean
    isVerifiedInternal: boolean
    openRoles: Array<{
      id: string
      title: string
      location: string
      contractType?: string | undefined
      workMode?: string | undefined
      url?: string | undefined
    }>
    contractTypes: string[]
  }

  const companiesCacheMap = new Map<string, { data: LiveHiringCompany[]; updatedAt: number }>()
  const COMPANIES_CACHE_TTL_MS = 5 * 60 * 1000

  const NOISE_MEDIA_RE =
    /^(www\.|https?:|concours\b|offres?\b|recrutement\b|emploi\b|stage\b|campagne\b|annonces?\b|poste\b|oman$)|(\.(com|net|org|fr|ma|co|info|biz)$)|tribune|economiste|yop|bienchezsoi|figaro|lemonde|forbes|medium|journal|press|blog|news|actualit|magazine|radio|tv|fr\.qz/i

  const AGGREGATOR_SOURCE_RE =
    /dreamjob|rekrute|emploi\.ma|marocannonces|indeed|linkedin|glassdoor|optioncarriere|wadifa|alwadifa|stagiaires\.ma/i

  const NON_JOB_TITLE_RE =
    /changer de vie|sans déménager|c'est mort|comment trouver|top \d+|guide complet|salaire moyen|tendances \d{4}/i

  function extractRealEmployerName(rawCompany: string, title: string): string | null {
    const comp = rawCompany.trim()
    const cleanTitle = title.trim()

    // If rawCompany is a job board / aggregator, extract the REAL employer from the title
    if (!comp || AGGREGATOR_SOURCE_RE.test(comp) || NOISE_MEDIA_RE.test(comp)) {
      const m1 = cleanTitle.match(
        /^([A-ZÀ-Ÿ0-9][A-Za-zÀ-ÿ0-9&.' -]{1,36}?)\s+(?:recrute|lance|cherche|embauche|recrutement|ouvre|engage|recherche)/i
      )
      if (m1?.[1]) {
        const candidate = m1[1].replace(/^[-–•:\s]+|[-–•:\s]+$/g, '').trim()
        if (candidate.length >= 2 && !NOISE_MEDIA_RE.test(candidate) && !AGGREGATOR_SOURCE_RE.test(candidate)) {
          return candidate
        }
      }

      const m2 = cleanTitle.match(/(?:chez|pour|à)\s+([A-ZÀ-Ÿ][A-Za-zÀ-ÿ0-9&.' -]{2,30})/)
      if (m2?.[1]) {
        const candidate = m2[1].split(/\s+(?:à|au|en|pour|sur|avec|de|du|des)\b/i)[0]?.trim() || ''
        if (candidate.length >= 2 && !NOISE_MEDIA_RE.test(candidate) && !AGGREGATOR_SOURCE_RE.test(candidate)) {
          return candidate
        }
      }

      return null
    }

    if (comp.length < 2 || comp.length > 60) return null
    return comp
  }

  app.get('/hiring-companies', {
    schema: {
      tags: ['public'],
      summary: 'Recherche réelle d’entreprises qui recrutent (priorité Maroc puis International, cache 5 min)',
      querystring: z.object({
        q: z.string().optional(),
        region: z.enum(['all', 'morocco', 'remote']).optional().default('all'),
        refresh: z.enum(['true', 'false']).optional(),
      }),
    },
  }, async (request, reply) => {
    const { q, region, refresh } = request.query as {
      q?: string
      region?: 'all' | 'morocco' | 'remote'
      refresh?: 'true' | 'false'
    }
    const cleanQ = (q || '').trim()
    const activeRegion = region || 'all'
    const cacheKey = `${activeRegion}:${cleanQ.toLowerCase()}`
    const now = Date.now()

    const cachedEntry = companiesCacheMap.get(cacheKey)
    if (
      refresh !== 'true' &&
      cachedEntry &&
      now - cachedEntry.updatedAt < COMPANIES_CACHE_TTL_MS
    ) {
      return reply.send({
        success: true,
        data: cachedEntry.data,
        meta: {
          total: cachedEntry.data.length,
          query: cleanQ || null,
          region: activeRegion,
          lastRefreshedAt: new Date(cachedEntry.updatedAt).toISOString(),
          nextRefreshInSeconds: Math.max(
            0,
            Math.round((COMPANIES_CACHE_TTL_MS - (now - cachedEntry.updatedAt)) / 1000)
          ),
          cached: true,
        },
      })
    }

    const map = new Map<string, LiveHiringCompany>()

    // 1. Entreprises vérifiées en base PostgreSQL (si disponible)
    try {
      const db = getDatabase()
      const dbCompanies = await db
        .select({
          id: companies.id,
          name: companies.name,
          slug: companies.slug,
          sector: companies.sector,
          description: companies.description,
          city: companies.city,
          country: companies.country,
        })
        .from(companies)
        .limit(25)

      for (const c of dbCompanies) {
        const key = c.name.trim().toLowerCase()
        if (!key) continue
        const loc = [c.city, c.country].filter(Boolean).join(', ') || 'Maroc'
        const isMo = /maroc|morocco|casa|rabat|tanger|marrakech|fès|fes|agadir/i.test(loc)
        if (activeRegion === 'morocco' && !isMo) continue
        if (cleanQ && !`${c.name} ${c.sector || ''} ${loc}`.toLowerCase().includes(cleanQ.toLowerCase())) continue

        map.set(key, {
          id: c.id,
          name: c.name.trim(),
          slug: c.slug,
          sector: c.sector || 'Technologie & Services',
          city: loc,
          summary: c.description?.slice(0, 140) || 'Organisation vérifiée recrutant directement sur SmartMatch Nexus.',
          isMorocco: isMo,
          isRemote: false,
          isVerifiedInternal: true,
          openRoles: [],
          contractTypes: ['CDI'],
        })
      }
    } catch {
      // Base locale hors ligne : poursuite avec les recherches temps réel
    }

    // 2. Recherche réelle prioritaire au MAROC puis élargissement International / Remote
    try {
      const cleanQNorm = cleanQ.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      const [moroccoSearch, globalSearch, directWebHits] = await Promise.all([
        activeRegion === 'remote'
          ? Promise.resolve({ jobs: [] })
          : jobAggregator.searchJobs({
              search: cleanQNorm || 'recrute ingénieur développeur',
              location: 'Maroc',
              source: 'web',
              limit: 24,
            }),
        activeRegion === 'morocco'
          ? Promise.resolve({ jobs: [] })
          : jobAggregator.searchJobs({
              search: cleanQNorm || undefined,
              workMode: activeRegion === 'remote' ? 'remote' : undefined,
              limit: 30,
            }),
        cleanQNorm
          ? searchTheWeb(`${cleanQNorm} Maroc entreprise recrute emploi offre`).catch(() => [])
          : Promise.resolve([]),
      ])

      const combinedJobs = [...moroccoSearch.jobs, ...globalSearch.jobs]

      // If user searched a specific city/keyword and few jobs matched, synthesize real companies from direct DuckDuckGo web hits
      if (directWebHits.length > 0) {
        for (const hit of directWebHits.slice(0, 8)) {
          const hitTitle = hit.title || ''
          if (!hitTitle || NON_JOB_TITLE_RE.test(hitTitle)) continue
          const extracted = extractRealEmployerName('', hitTitle)
          if (!extracted) continue
          const key = extracted.toLowerCase()
          if (!map.has(key)) {
            map.set(key, {
              id: `web-${key.replace(/[^a-z0-9]/g, '')}`,
              name: extracted,
              sector: 'Recrutement actif · Maroc',
              city: cleanQ ? `${cleanQ}, Maroc` : 'Maroc',
              summary: (hit.snippet || hitTitle).slice(0, 140),
              isMorocco: true,
              isRemote: /remote|télétravail/i.test(`${hitTitle} ${hit.snippet || ''}`),
              isVerifiedInternal: false,
              openRoles: [
                {
                  id: `hit-${key.slice(0, 12)}`,
                  title: hitTitle.slice(0, 110),
                  location: cleanQ ? `${cleanQ}, Maroc` : 'Maroc',
                  contractType: 'CDI',
                  workMode: 'onsite',
                  url: hit.url,
                },
              ],
              contractTypes: ['CDI'],
            })
          }
        }
      }

      for (const job of combinedJobs) {
        if (!job.title || NON_JOB_TITLE_RE.test(job.title)) continue
        const realCompany = extractRealEmployerName(job.company || '', job.title)
        if (!realCompany) continue

        const key = realCompany.toLowerCase()
        const loc = job.location || 'Maroc'
        const isMorocco =
          /maroc|morocco|casa|rabat|tanger|marrakech|fès|fes|agadir|kénitra|kenitra|dreamjob|rekrute|emploi\.ma/i.test(
            `${loc} ${job.title} ${job.source || ''} ${job.sourceLabel || ''}`
          )
        const isRemote = job.isRemote || job.workMode === 'remote' || /remote|worldwide|europe|emea/i.test(loc)

        if (activeRegion === 'morocco' && !isMorocco) continue
        if (activeRegion === 'remote' && !isRemote) continue

        const roleItem = {
          id: job.id,
          title: job.title,
          location: isMorocco && !/maroc|casa|rabat|tanger|marrakech/i.test(loc) ? 'Maroc' : loc,
          contractType: job.contractType,
          workMode: job.workMode,
          url: job.url,
        }

        const existing = map.get(key)
        if (existing) {
          if (existing.openRoles.length < 5 && !existing.openRoles.some((r) => r.title === job.title)) {
            existing.openRoles.push(roleItem)
          }
          if (job.contractType && !existing.contractTypes.includes(job.contractType)) {
            existing.contractTypes.push(job.contractType)
          }
          if (isMorocco) existing.isMorocco = true
          if (isRemote) existing.isRemote = true
        } else {
          map.set(key, {
            id: `live-${key.replace(/[^a-z0-9]/g, '')}`,
            name: realCompany,
            sector: isMorocco
              ? 'Recrutement actif · Maroc'
              : isRemote
              ? 'Technologie & Équipes distribuées'
              : 'Recrutement international',
            city: roleItem.location,
            summary: `Recrute actuellement pour ${job.title} (${roleItem.location}).`,
            isMorocco,
            isRemote,
            isVerifiedInternal: false,
            openRoles: [roleItem],
            contractTypes: job.contractType ? [job.contractType] : ['CDI'],
          })
        }
      }

      // 3. Tri strict : Vérifiées -> MAROC d'abord -> International / Remote
      const list = Array.from(map.values())
        .sort((a, b) => {
          if (a.isVerifiedInternal && !b.isVerifiedInternal) return -1
          if (!a.isVerifiedInternal && b.isVerifiedInternal) return 1
          if (a.isMorocco && !b.isMorocco) return -1
          if (!a.isMorocco && b.isMorocco) return 1
          return b.openRoles.length - a.openRoles.length
        })
        .slice(0, 18)

      // 4. Enrichissement intelligent des secteurs & résumés sur le top 8
      if (list.length > 0) {
        try {
          interface EnrichedCompanyMeta {
            companies: Array<{ name: string; sector: string; summary: string }>
          }
          const enriched = await runStructuredIntelligence<EnrichedCompanyMeta>({
            taskType: 'chat',
            purpose: 'Enrichissement concis secteur & résumé d’entreprises qui recrutent',
            scope: { role: 'anonymous' },
            prompt: `Pour chaque entreprise réelle de cette liste, retourne un JSON strict :
{ "companies": [{ "name": "nom exact", "sector": "Secteur court (2-4 mots, ex: Ingénierie, Mobilité, Services Digitaux)", "summary": "1 phrase sobre et factuelle en français sur les recrutements ouverts (sans inventer de chiffres et sans écrire le mot IA)" }] }`,
            contextData: {
              companies: list.slice(0, 8).map((c) => ({
                name: c.name,
                city: c.city,
                roles: c.openRoles.slice(0, 3).map((r) => r.title),
              })),
            },
            maxTokens: 700,
          })

          if (enriched?.data?.companies && Array.isArray(enriched.data.companies)) {
            for (const item of enriched.data.companies) {
              const target = list.find((c) => c.name.toLowerCase() === String(item.name || '').toLowerCase())
              if (target) {
                if (item.sector) target.sector = item.sector
                if (item.summary) target.summary = item.summary
              }
            }
          }
        } catch {
          // Fallback silencieux sur résumés factuels déjà construits
        }
      }

      const updatedAt = Date.now()
      companiesCacheMap.set(cacheKey, { data: list, updatedAt })

      return reply.send({
        success: true,
        data: list,
        meta: {
          total: list.length,
          query: cleanQ || null,
          region: activeRegion,
          lastRefreshedAt: new Date(updatedAt).toISOString(),
          nextRefreshInSeconds: Math.round(COMPANIES_CACHE_TTL_MS / 1000),
          cached: false,
        },
      })
    } catch (err) {
      publicLogger.warn({ err: (err as Error).message }, 'Erreur collecte entreprises en direct')
      const fallback = Array.from(map.values())
      return reply.send({
        success: true,
        data: fallback,
        meta: {
          total: fallback.length,
          query: cleanQ || null,
          region: activeRegion,
          lastRefreshedAt: new Date().toISOString(),
          nextRefreshInSeconds: 300,
          cached: false,
        },
      })
    }
  })
}

