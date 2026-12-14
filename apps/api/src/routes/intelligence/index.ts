// ==============================================================================
// SmartMatch Nexus — Routes Career Intelligence, Smart Radar & Recruiter Copilot
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  candidateProfiles,
  candidateDocuments,
  candidateSkills,
  candidateExperiences,
  jobs,
  recruiterProfiles,
  type ExtractedCVData,
} from '@smartmatch/database'
import { ErrorCodes } from '@smartmatch/shared'
import { eq, desc } from 'drizzle-orm'
import { requireAuth, requireRecruiter } from '../../lib/auth.js'
import { runStructuredIntelligence } from '../../services/nexus-ai.js'
import { jobAggregator } from '../../services/job-search/job-aggregator.js'

const jobIntelSchema = z.object({
  title: z.string().min(2).max(250),
  companyName: z.string().max(200).optional(),
  description: z.string().min(20).max(12000),
  requiredSkills: z.array(z.string()).default([]),
})

const interviewPrepSchema = z.object({
  jobTitle: z.string().min(2).max(200),
  companyName: z.string().max(200).optional(),
  jobDescription: z.string().max(8000).optional(),
  candidateAnswer: z.string().max(4000).optional(),
  questionAsked: z.string().max(1000).optional(),
})

const roadmapSchema = z.object({
  targetRole: z.string().min(2).max(200),
  targetSkills: z.array(z.string()).default([]),
  timeframeWeeks: z.number().int().min(2).max(52).default(12),
})

const nlSearchSchema = z.object({
  query: z.string().min(2).max(500),
  target: z.enum(['jobs', 'candidates']).default('jobs'),
})

const copilotSchema = z.object({
  action: z.enum(['interview_kit', 'job_brief', 'candidate_summary']),
  jobId: z.string().uuid().optional(),
  title: z.string().max(250).optional(),
  description: z.string().max(10000).optional(),
  candidateProfileId: z.string().uuid().optional(),
})

export const intelligenceRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth)

  // ===========================================================================
  // GET /api/v1/intelligence/radar
  // Smart Job Radar : agrégation + déduplication + fraîcheur + adéquation profil
  // ===========================================================================
  app.get('/radar', {
    schema: {
      tags: ['intelligence'],
      summary: 'Smart Job Radar dédupliqué avec score de fraîcheur et adéquation profil',
      querystring: z.object({
        q: z.string().optional(),
        city: z.string().optional(),
        limit: z.coerce.number().min(1).max(30).default(15),
      }),
    },
  }, async (request, reply) => {
    const query = request.query as { q?: string; city?: string; limit: number }
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1)

    let candSkills: string[] = []
    if (profile) {
      const sk = await db
        .select({ name: candidateSkills.name })
        .from(candidateSkills)
        .where(eq(candidateSkills.candidateProfileId, profile.id))
      candSkills = sk.map((s) => s.name.toLowerCase())
    }

    const searchTerms = query.q || profile?.headline || candSkills.slice(0, 3).join(' ') || 'developer'

    const dbJobs = await db
      .select()
      .from(jobs)
      .where(eq(jobs.status, 'published'))
      .orderBy(desc(jobs.publishedAt))
      .limit(20)

    const skillsByJob = new Map<string, string[]>()
    for (const j of dbJobs) {
      const reqList = Array.isArray(j.requiredSkills) ? j.requiredSkills.map((s) => s.name) : []
      const niceList = Array.isArray(j.niceToHaveSkills) ? j.niceToHaveSkills.map((s) => s.name) : []
      skillsByJob.set(j.id, [...reqList, ...niceList])
    }

    let externalOffers: Array<Record<string, any>> = []
    try {
      const extResult = await jobAggregator.searchJobs({
        search: searchTerms,
        ...(query.city ? { location: query.city } : {}),
        limit: 12,
      })
      externalOffers = extResult.jobs as unknown as Array<Record<string, any>>
    } catch {
      externalOffers = []
    }

    // Déduplication par clé normalisée (titre + entreprise)
    const seenKeys = new Set<string>()
    const radarItems: Array<Record<string, unknown>> = []

    const computeFitAndFreshness = (title: string, descText: string, tags: string[], dateVal?: Date | string | null) => {
      const combined = `${title} ${descText} ${tags.join(' ')}`.toLowerCase()
      const matched = candSkills.filter((s) => combined.includes(s))
      const fitScore =
        candSkills.length > 0
          ? Math.min(98, Math.max(25, Math.round((matched.length / Math.min(candSkills.length, 6)) * 100)))
          : null

      const ts = dateVal ? new Date(dateVal).getTime() : Date.now()
      const ageDays = Math.max(0, Math.floor((Date.now() - ts) / 86400000))
      const freshnessLabel = ageDays <= 2 ? 'Très récente (< 48h)' : ageDays <= 7 ? 'Cette semaine' : `Il y a ${ageDays}j`
      return { fitScore, matched, ageDays, freshnessLabel }
    }

    for (const j of dbJobs) {
      const key = `${j.title.toLowerCase().trim()}::${(j.companyName || '').toLowerCase().trim()}`
      if (seenKeys.has(key)) continue
      seenKeys.add(key)

      const tags = skillsByJob.get(j.id) || []
      const metrics = computeFitAndFreshness(j.title, j.description, tags, j.publishedAt || j.createdAt)
      radarItems.push({
        id: j.id,
        source: 'platform',
        title: j.title,
        companyName: j.companyName || 'Entreprise Nexus',
        city: j.city || 'Non précisé',
        workMode: j.workMode || 'hybrid',
        contractType: j.contractType || 'cdi',
        skills: tags,
        fitScore: metrics.fitScore,
        matchedSkills: metrics.matched,
        freshnessLabel: metrics.freshnessLabel,
        ageDays: metrics.ageDays,
        applyUrl: `/jobs?q=${encodeURIComponent(j.title)}`,
      })
    }

    for (const ext of externalOffers) {
      const title = String(ext['title'] || '')
      const companyName = String(ext['companyName'] || ext['company'] || 'Source Externe')
      const key = `${title.toLowerCase().trim()}::${companyName.toLowerCase().trim()}`
      if (!title || seenKeys.has(key)) continue
      seenKeys.add(key)

      const tags = Array.isArray(ext['tags']) ? ext['tags'].map(String) : []
      const metrics = computeFitAndFreshness(title, String(ext['description'] || ''), tags, ext['publishedAt'] as string | undefined)
      radarItems.push({
        id: String(ext['id'] || key),
        source: String(ext['source'] || 'external'),
        title,
        companyName,
        city: String(ext['location'] || 'Remote / International'),
        workMode: ext['remote'] ? 'remote' : 'on_site',
        contractType: String(ext['contractType'] || 'cdi'),
        skills: tags.slice(0, 6),
        fitScore: metrics.fitScore,
        matchedSkills: metrics.matched,
        freshnessLabel: metrics.freshnessLabel,
        ageDays: metrics.ageDays,
        applyUrl: String(ext['url'] || '/jobs'),
      })
    }

    radarItems.sort((a, b) => (Number(b['fitScore'] ?? 0) - Number(a['fitScore'] ?? 0)) || (Number(a['ageDays'] ?? 99) - Number(b['ageDays'] ?? 99)))

    return reply.send({
      success: true,
      data: {
        items: radarItems.slice(0, query.limit),
        totalDeduplicated: radarItems.length,
        candidateSkillsUsed: candSkills.slice(0, 10),
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/intelligence/job-intelligence
  // Analyse structurée A-H d'une offre par rapport au profil réel du candidat
  // ===========================================================================
  app.post('/job-intelligence', {
    schema: { tags: ['intelligence'], summary: 'Analyser une offre selon les 8 axes A-H' },
  }, async (request, reply) => {
    const input = jobIntelSchema.parse(request.body)
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1)

    const candSkills = profile
      ? (await db.select({ name: candidateSkills.name }).from(candidateSkills).where(eq(candidateSkills.candidateProfileId, profile.id))).map((s) => s.name)
      : []

    const lowerDesc = `${input.title} ${input.description} ${input.requiredSkills.join(' ')}`.toLowerCase()
    const matchedSkills = candSkills.filter((s) => lowerDesc.includes(s.toLowerCase()))
    const missingFromRequired = input.requiredSkills.filter(
      (req) => !candSkills.some((c) => c.toLowerCase() === req.toLowerCase())
    )

    const aiAnalysis = await runStructuredIntelligence<{
      axes: Array<{ code: string; title: string; summary: string }>
      keyRisks: string[]
      actionPlan: string[]
    }>({
      taskType: 'job_intelligence',
      purpose: 'Analyse multi-critères A-H d’offre d’emploi',
      scope: { userId, role: 'candidate', ghostMode: profile?.ghostModeEnabled ?? false },
      prompt: `Analyse cette offre selon 8 axes A à H (A: Mission & Périmètre, B: Compétences critiques, C: Adéquation profil réel, D: Écarts & points de vigilance, E: Séniorité attendue, F: Environnement & autonomie, G: Préparation entretien ciblée, H: Prochaine action concrète). Retourne un JSON { "axes": [{ "code": "A", "title": "...", "summary": "..." }], "keyRisks": ["..."], "actionPlan": ["..."] }.`,
      contextData: {
        job: input,
        candidateSkills: candSkills,
        matchedSkills,
        missingFromRequired,
      },
    })

    const deterministicAxes = [
      { code: 'A', title: 'Mission & Périmètre', summary: `Poste visé : ${input.title}${input.companyName ? ` chez ${input.companyName}` : ''}.` },
      { code: 'B', title: 'Compétences demandées', summary: input.requiredSkills.length > 0 ? input.requiredSkills.join(', ') : 'Extraites directement depuis la description fournie.' },
      { code: 'C', title: 'Recoupement avec votre profil', summary: matchedSkills.length > 0 ? `${matchedSkills.length} compétence(s) correspondante(s) : ${matchedSkills.join(', ')}.` : 'Importez ou complétez vos compétences CV pour mesurer l’écart exact.' },
      { code: 'D', title: 'Lacunes détectées', summary: missingFromRequired.length > 0 ? `À renforcer ou contextualiser : ${missingFromRequired.join(', ')}.` : 'Aucune lacune critique identifiée sur la liste explicite.' },
      { code: 'E', title: 'Positionnement & Séniorité', summary: `Niveau candidat actuel : ${profile?.experienceLevel || 'non renseigné'}.` },
      { code: 'F', title: 'Signaux d’environnement', summary: 'Vérifiez en entretien l’organisation d’équipe, le périmètre technique et les critères de réussite à 90 jours.' },
      { code: 'G', title: 'Préparation entretien', summary: 'Préparez 2 réalisations chiffrées alignées sur les compétences clés du poste (méthode STAR).' },
      { code: 'H', title: 'Prochaine action', summary: 'Adaptez le résumé de votre candidature aux mots-clés vérifiés avant envoi.' },
    ]

    return reply.send({
      success: true,
      data: {
        axes: aiAnalysis?.data?.axes?.length ? aiAnalysis.data.axes : deterministicAxes,
        matchedSkills,
        missingSkills: missingFromRequired,
        keyRisks: aiAnalysis?.data?.keyRisks || ['Vérifier l’adéquation exacte entre périmètre annoncé et outils quotidiens.'],
        actionPlan: aiAnalysis?.data?.actionPlan || [
          'Mettre en avant vos réalisations vérifiables liées aux compétences clés.',
          'Préparer 3 questions précises sur l’équipe et les objectifs du poste.',
        ],
        provider: aiAnalysis?.provider || 'deterministic',
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/intelligence/cv-intelligence
  // Enrichissement intelligent autour des sorties préservées du CV Parser
  // ===========================================================================
  app.post('/cv-intelligence', {
    schema: {
      tags: ['intelligence'],
      summary: 'Analyser la qualité, les écarts et les recommandations autour du CV parsé existant',
    },
  }, async (request, reply) => {
    const body = (request.body as { targetJobDescription?: string } | undefined) || {}
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1)

    if (!profile) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Profil candidat requis' },
      })
    }

    const [activeDoc] = await db
      .select()
      .from(candidateDocuments)
      .where(eq(candidateDocuments.userId, userId))
      .orderBy(desc(candidateDocuments.createdAt))
      .limit(1)

    const skills = await db.select().from(candidateSkills).where(eq(candidateSkills.candidateProfileId, profile.id))
    const experiences = await db.select().from(candidateExperiences).where(eq(candidateExperiences.candidateProfileId, profile.id))

    const parsedData = (activeDoc?.extractedData as ExtractedCVData | null) ?? null

    // Scoring déterministe transparent basé sur données réelles
    let atsScore = 25
    if (profile.headline) atsScore += 15
    if (profile.summary && profile.summary.length >= 80) atsScore += 15
    if (skills.length >= 5) atsScore += 20
    else atsScore += skills.length * 4
    if (experiences.length >= 1) atsScore += 15
    if (activeDoc?.status === 'validated') atsScore += 10
    atsScore = Math.min(100, atsScore)

    const aiReview = await runStructuredIntelligence<{
      strengths: string[]
      gaps: string[]
      bulletImprovements: string[]
    }>({
      taskType: 'cv_intelligence',
      purpose: 'Diagnostic et recommandations CV sans modifier les faits réels',
      scope: { userId, role: 'candidate', ghostMode: profile.ghostModeEnabled },
      prompt: `Analyse les données extraites de ce CV réel. Sans inventer aucune expérience, retourne un JSON { "strengths": ["..."], "gaps": ["..."], "bulletImprovements": ["..."] }.`,
      contextData: {
        headline: profile.headline,
        summary: profile.summary,
        skills: skills.map((s) => s.name),
        experiences: experiences.map((e) => ({ title: e.title, company: e.company, description: e.description })),
        parsedLanguages: parsedData?.languages || [],
        targetJobDescription: body.targetJobDescription,
      },
    })

    const strengths: string[] = aiReview?.data?.strengths || [
      skills.length > 0 ? `${skills.length} compétence(s) structurée(s) vérifiée(s) dans votre profil.` : 'Profil initialisé.',
      experiences.length > 0 ? `${experiences.length} expérience(s) professionnelle(s) enregistrée(s).` : 'Prêt pour l’import ou la saisie d’expériences.',
    ]

    const gaps: string[] = aiReview?.data?.gaps || []
    if (!aiReview?.data?.gaps) {
      if (!profile.summary || profile.summary.length < 80) gaps.push('Ajoutez un résumé professionnel synthétisant votre valeur en 3-4 lignes.')
      if (skills.length < 5) gaps.push('Enrichissez votre liste de compétences techniques et transversales (au moins 5 recommandées).')
      if (experiences.length === 0) gaps.push('Importez ou validez un CV contenant vos expériences avec résultats mesurables.')
    }

    return reply.send({
      success: true,
      data: {
        atsReadinessScore: atsScore,
        hasParsedCV: Boolean(activeDoc),
        cvStatus: activeDoc?.status || 'none',
        strengths,
        gaps,
        bulletImprovements: aiReview?.data?.bulletImprovements || [
          'Formulez chaque réalisation selon : Verbe d’action + Contexte technique + Résultat vérifiable.',
        ],
        provider: aiReview?.provider || 'deterministic',
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/intelligence/interview-prep
  // Simulateur STAR & évaluation structurée
  // ===========================================================================
  app.post('/interview-prep', {
    schema: { tags: ['intelligence'], summary: 'Générer des questions STAR ou évaluer une réponse candidat' },
  }, async (request, reply) => {
    const input = interviewPrepSchema.parse(request.body)
    const userId = request.currentUser!.id

    const aiRes = await runStructuredIntelligence<{
      questions: Array<{ category: string; question: string; whatRecruitersLookFor: string }>
      answerFeedback?: { scoreOutOf10: number; strengths: string[]; improvements: string[] }
    }>({
      taskType: 'interview_prep',
      purpose: 'Préparation entretien STAR & Story Bank',
      scope: { userId, role: 'candidate' },
      prompt: input.candidateAnswer
        ? `Évalue cette réponse d'entretien pour le poste "${input.jobTitle}" selon la méthode STAR. Retourne JSON { "questions": [], "answerFeedback": { "scoreOutOf10": 1..10, "strengths": ["..."], "improvements": ["..."] } }.`
        : `Génère 5 questions d'entretien réalistes (techniques et comportementales STAR) pour le poste "${input.jobTitle}". Retourne JSON { "questions": [{ "category": "...", "question": "...", "whatRecruitersLookFor": "..." }] }.`,
      contextData: input,
    })

    const fallbackQuestions = [
      {
        category: 'STAR · Résolution complexe',
        question: `Décrivez un défi technique ou organisationnel majeur rencontré sur un projet proche du poste "${input.jobTitle}" et comment vous l’avez résolu.`,
        whatRecruitersLookFor: 'Clarté du contexte (S/T), décision prise personnellement (A) et impact mesuré (R).',
      },
      {
        category: 'Architecture & Qualité',
        question: 'Comment arbitrez-vous entre rapidité de livraison, maintenabilité et sécurité ?',
        whatRecruitersLookFor: 'Pragmatisme d’ingénierie et gestion des risques.',
      },
      {
        category: 'Collaboration',
        question: 'Parlez d’une situation où vous avez dû convaincre une équipe d’adopter une amélioration.',
        whatRecruitersLookFor: 'Communication factuelle et écoute.',
      },
    ]

    return reply.send({
      success: true,
      data: {
        questions: aiRes?.data?.questions?.length ? aiRes.data.questions : fallbackQuestions,
        answerFeedback: aiRes?.data?.answerFeedback ?? (input.candidateAnswer
          ? {
              scoreOutOf10: input.candidateAnswer.length > 180 ? 7 : 5,
              strengths: ['Réponse structurée et pertinente pour le rôle ciblé.'],
              improvements: ['Précisez davantage votre action personnelle (A) et un résultat chiffré ou concret (R).'],
            }
          : null),
        provider: aiRes?.provider || 'deterministic',
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/intelligence/career-roadmap
  // Feuille de route carrière à partir des compétences réelles du candidat
  // ===========================================================================
  app.post('/career-roadmap', {
    schema: { tags: ['intelligence'], summary: 'Générer une feuille de route compétences personnalisée' },
  }, async (request, reply) => {
    const input = roadmapSchema.parse(request.body)
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1)

    const currentSkills = profile
      ? (await db.select({ name: candidateSkills.name }).from(candidateSkills).where(eq(candidateSkills.candidateProfileId, profile.id))).map((s) => s.name)
      : []

    const missingSkills = input.targetSkills.filter(
      (t) => !currentSkills.some((c) => c.toLowerCase() === t.toLowerCase())
    )

    const aiRes = await runStructuredIntelligence<{
      phases: Array<{ phase: string; focus: string; deliverables: string[] }>
    }>({
      taskType: 'career_roadmap',
      purpose: 'Plan de progression carrière concret',
      scope: { userId, role: 'candidate' },
      prompt: `Construis un plan de progression réaliste en 3 phases sur ${input.timeframeWeeks} semaines pour atteindre "${input.targetRole}". Retourne JSON { "phases": [{ "phase": "Semaines 1-4", "focus": "...", "deliverables": ["..."] }] }.`,
      contextData: { ...input, currentSkills, missingSkills },
    })

    const fallbackPhases = [
      {
        phase: `Semaines 1-${Math.max(2, Math.floor(input.timeframeWeeks / 3))}`,
        focus: `Consolidation des bases (${missingSkills.slice(0, 2).join(', ') || input.targetRole})`,
        deliverables: ['Réaliser un diagnostic complet de vos projets existants', 'Compléter 1 module pratique ciblé'],
      },
      {
        phase: `Semaines ${Math.floor(input.timeframeWeeks / 3) + 1}-${Math.floor((input.timeframeWeeks * 2) / 3)}`,
        focus: 'Mise en pratique via un projet portfolio concret',
        deliverables: ['Déployer une démonstration documentée', 'Mettre à jour votre CV et profil SmartMatch'],
      },
      {
        phase: `Dernières semaines`,
        focus: 'Simulation d’entretiens & candidatures ciblées',
        deliverables: ['Préparer 4 histoires STAR', 'Activer votre Smart Job Radar et automatisations'],
      },
    ]

    return reply.send({
      success: true,
      data: {
        targetRole: input.targetRole,
        currentSkills,
        missingSkills,
        phases: aiRes?.data?.phases?.length ? aiRes.data.phases : fallbackPhases,
        provider: aiRes?.provider || 'deterministic',
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/intelligence/nl-search
  // Interprétation langage naturel -> filtres structurés + résultats réels DB
  // ===========================================================================
  app.post('/nl-search', {
    schema: { tags: ['intelligence'], summary: 'Recherche en langage naturel sur offres ou talents' },
  }, async (request, reply) => {
    const input = nlSearchSchema.parse(request.body)
    const db = getDatabase()
    const role = request.currentUser!.role

    if (input.target === 'candidates' && !['recruiter', 'company_admin', 'platform_admin'].includes(role)) {
      return reply.status(403).send({
        success: false,
        error: { code: ErrorCodes.FORBIDDEN, message: 'Réservé aux recruteurs autorisés' },
      })
    }

    const aiParsed = await runStructuredIntelligence<{
      keywords: string[]
      city?: string | null
      workMode?: 'remote' | 'hybrid' | 'on_site' | null
      experienceLevel?: string | null
    }>({
      taskType: 'nl_search',
      purpose: 'Extraction de filtres structurés depuis une requête humaine',
      scope: { userId: request.currentUser!.id, role: role as 'candidate' | 'recruiter' },
      prompt: `Extrait les filtres de cette requête "${input.query}". Retourne JSON { "keywords": ["..."], "city": null|"...", "workMode": null|"remote"|"hybrid"|"on_site", "experienceLevel": null|"junior"|"mid"|"senior"|"expert" }.`,
    })

    const tokens = input.query
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3)

    const filters = {
      keywords: aiParsed?.data?.keywords?.length ? aiParsed.data.keywords : tokens,
      city: aiParsed?.data?.city || null,
      workMode: aiParsed?.data?.workMode || (input.query.toLowerCase().includes('remote') || input.query.toLowerCase().includes('télétravail') ? 'remote' : null),
      experienceLevel: aiParsed?.data?.experienceLevel || null,
    }

    if (input.target === 'jobs') {
      const allPublished = await db.select().from(jobs).where(eq(jobs.status, 'published')).limit(50)
      const matchedJobs = allPublished.filter((j) => {
        const hay = `${j.title} ${j.description} ${j.city || ''} ${j.workMode || ''}`.toLowerCase()
        const kwOk = filters.keywords.length === 0 || filters.keywords.some((k) => hay.includes(k.toLowerCase()))
        const modeOk = !filters.workMode || j.workMode === filters.workMode
        return kwOk && modeOk
      })
      return reply.send({ success: true, data: { filters, results: matchedJobs } })
    }

    // Recherche candidats anonymisée par défaut (Ghost Mode respecté)
    const profiles = await db.select().from(candidateProfiles).limit(50)
    const matchedProfiles = profiles
      .filter((p) => {
        const hay = `${p.headline || ''} ${p.summary || ''} ${p.currentCity || ''}`.toLowerCase()
        return filters.keywords.some((k) => hay.includes(k.toLowerCase()))
      })
      .map((p) => ({
        id: p.id,
        headline: p.headline,
        experienceLevel: p.experienceLevel,
        currentCity: p.currentCity,
        ghostModeEnabled: p.ghostModeEnabled,
      }))

    return reply.send({ success: true, data: { filters, results: matchedProfiles } })
  })

  // ===========================================================================
  // POST /api/v1/intelligence/recruiter-copilot
  // ===========================================================================
  app.post('/recruiter-copilot', {
    preHandler: [requireRecruiter],
    schema: { tags: ['intelligence'], summary: 'Copilote IA Recruteur (kit entretien, brief poste, synthèse talent)' },
  }, async (request, reply) => {
    const input = copilotSchema.parse(request.body)
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [rec] = await db
      .select({ companyId: recruiterProfiles.companyId })
      .from(recruiterProfiles)
      .where(eq(recruiterProfiles.userId, userId))
      .limit(1)

    const aiRes = await runStructuredIntelligence<{
      questions?: string[]
      evaluationRubric?: string
      summary?: string
    }>({
      taskType: 'recruiter_copilot',
      purpose: 'Copilote Recruteur équitable et structuré',
      scope: { userId, role: 'recruiter', companyId: rec?.companyId ?? undefined },
      prompt:
        input.action === 'interview_kit'
          ? `Génère un kit d'entretien sans biais pour "${input.title}". Retourne JSON { "questions": ["..."], "evaluationRubric": "..." }.`
          : `Synthétise des recommandations concrètes pour l'action "${input.action}". Retourne JSON { "summary": "...", "questions": ["..."] }.`,
      contextData: { title: input.title, description: input.description },
    })

    return reply.send({
      success: true,
      data: {
        questions: aiRes?.data?.questions || [
          `Quels résultats concrets avez-vous obtenus sur les technologies clés de "${input.title || 'ce poste'}" ?`,
          'Décrivez un incident ou blocage technique complexe et votre démarche de résolution.',
          'Comment assurez-vous la qualité, les tests et la sécurité dans vos livrables ?',
        ],
        evaluationRubric:
          aiRes?.data?.evaluationRubric ||
          'Évaluer sur preuves techniques vérifiables (50%), résolution de problème (30%) et clarté collaborative (20%).',
        summary: aiRes?.data?.summary ?? null,
        provider: aiRes?.provider || 'deterministic',
      },
    })
  })

  // ===========================================================================
  // GET /api/v1/intelligence/market-insights
  // Statistiques marché calculées uniquement sur les données réelles en base
  // ===========================================================================
  app.get('/market-insights', {
    schema: { tags: ['intelligence'], summary: 'Tendances réelles du marché basées sur les données actives' },
  }, async (_request, reply) => {
    const db = getDatabase()
    const publishedJobs = await db.select().from(jobs).where(eq(jobs.status, 'published'))

    const skillCounts = new Map<string, number>()
    for (const j of publishedJobs) {
      const combined = [
        ...(Array.isArray(j.requiredSkills) ? j.requiredSkills : []),
        ...(Array.isArray(j.niceToHaveSkills) ? j.niceToHaveSkills : []),
      ]
      for (const s of combined) {
        if (s?.name) {
          skillCounts.set(s.name, (skillCounts.get(s.name) || 0) + 1)
        }
      }
    }
    const topSkills = Array.from(skillCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([skill, count]) => ({ skill, count }))

    const workModes = publishedJobs.reduce<Record<string, number>>((acc, j) => {
      const m = j.workMode || 'non_precisé'
      acc[m] = (acc[m] || 0) + 1
      return acc
    }, {})

    return reply.send({
      success: true,
      data: {
        sampleSize: publishedJobs.length,
        topSkills,
        workModeDistribution: workModes,
        limitationNote:
          publishedJobs.length < 20
            ? 'Échantillon interne restreint : tendances calculées exclusivement sur les offres actives actuelles de la base sans extrapolation artificielle.'
            : 'Tendances calculées en direct sur les offres publiées.',
      },
    })
  })
}
