// ==============================================================================
// SmartMatch Nexus — Moteur de Matching Hybride (Sémantique + Règles Métier)
// Score explicable et transparent : 0-100
// Combinaison : pgvector Cosine Similarity + Validation des critères métiers stricts
// ==============================================================================

import {
  getDatabase,
  jobs,
  candidateProfiles,
  jobMatches,
  candidateSkills,
  type JobSkill,
} from '@smartmatch/database'
import { eq, and, sql, desc, inArray } from 'drizzle-orm'
import { logger } from '../lib/logger.js'
import { emitDomainEvent } from './automation-engine.js'

const matchLogger = logger.child({ module: 'matching-engine' })
const ALGORITHM_VERSION = 'v2.0-hybrid-pgvector'

/**
 * Calcule la distance cosinus réelle (0 = identique, 2 = opposé) entre deux vecteurs d'embeddings.
 */
export function computeVectorCosineDistance(
  vecA?: number[] | null,
  vecB?: number[] | null
): number | null {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return null
  }
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i] ?? 0
    const b = vecB[i] ?? 0
    dot += a * b
    normA += a * a
    normB += b * b
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  if (denom === 0) return null
  const similarity = Math.max(-1, Math.min(1, dot / denom))
  return 1 - similarity
}

export interface MatchScoreDetails {
  overallScore: number
  semanticScore: number
  criteriaScore: number
  matchingSkills: string[]
  missingSkills: string[]
  satisfiedRequirements: string[]
  unsatisfiedRequirements: string[]
  unverifiedRequirements: string[]
  mobilityCompatible: boolean
}

/**
 * Calcule le matching détaillé entre une offre et un profil candidat
 */
export function calculateMatchDetails(
  job: typeof jobs.$inferSelect,
  candidate: typeof candidateProfiles.$inferSelect,
  skillsList: Array<{ name: string; level?: string | null }>,
  cosineDistance?: number | null
): MatchScoreDetails {
  // 1. Score sémantique (si distance cosine disponible, distance 0 = similitude 1, distance 2 = similitude -1)
  let semanticScore = 50
  if (cosineDistance !== undefined && cosineDistance !== null) {
    // cosine similarity = 1 - distance. Si normalisé entre 0 et 1 :
    const similarity = Math.max(0, Math.min(1, 1 - cosineDistance))
    semanticScore = Math.round(similarity * 100)
  }

  // 2. Analyse des compétences
  const candidateSkillNames = new Set(
    skillsList.map((s) => s.name.toLowerCase().trim())
  )

  const jobRequiredSkills: JobSkill[] = (job.requiredSkills as JobSkill[]) || []
  const jobNiceToHaveSkills: JobSkill[] = (job.niceToHaveSkills as JobSkill[]) || []

  const matchingSkills: string[] = []
  const missingSkills: string[] = []

  let mandatoryMatchedCount = 0
  let mandatoryTotalCount = 0

  for (const reqSkill of jobRequiredSkills) {
    const sName = reqSkill.name.toLowerCase().trim()
    const isPresent = Array.from(candidateSkillNames).some(
      (cSkill) => cSkill.includes(sName) || sName.includes(cSkill)
    )

    if (isPresent) {
      matchingSkills.push(reqSkill.name)
      if (reqSkill.isMandatory) mandatoryMatchedCount++
    } else {
      missingSkills.push(reqSkill.name)
    }

    if (reqSkill.isMandatory) mandatoryTotalCount++
  }

  for (const niceSkill of jobNiceToHaveSkills) {
    const sName = niceSkill.name.toLowerCase().trim()
    const isPresent = Array.from(candidateSkillNames).some(
      (cSkill) => cSkill.includes(sName) || sName.includes(cSkill)
    )
    if (isPresent) {
      if (!matchingSkills.includes(niceSkill.name)) {
        matchingSkills.push(niceSkill.name)
      }
    }
  }

  // 3. Validation des critères métiers
  const satisfiedRequirements: string[] = []
  const unsatisfiedRequirements: string[] = []
  const unverifiedRequirements: string[] = []

  let criteriaPoints = 0
  const maxCriteriaPoints = 100

  // A. Compétences obligatoires (40 pts)
  if (mandatoryTotalCount > 0) {
    const skillRatio = mandatoryMatchedCount / mandatoryTotalCount
    criteriaPoints += Math.round(skillRatio * 40)
    if (skillRatio === 1) {
      satisfiedRequirements.push('Toutes les compétences obligatoires sont couvertes')
    } else {
      unsatisfiedRequirements.push(
        `${mandatoryTotalCount - mandatoryMatchedCount} compétence(s) obligatoire(s) manquante(s)`
      )
    }
  } else {
    criteriaPoints += 40
    satisfiedRequirements.push('Aucune compétence obligatoire bloquante requise')
  }

  // B. Type de contrat (20 pts)
  if (job.contractType && candidate.desiredContracts?.length) {
    if (candidate.desiredContracts.includes(job.contractType)) {
      criteriaPoints += 20
      satisfiedRequirements.push(`Type de contrat ${job.contractType.toUpperCase()} souhaité`)
    } else {
      unsatisfiedRequirements.push(
        `Type de contrat proposé (${job.contractType}) non listé dans les préférences`
      )
    }
  } else {
    criteriaPoints += 15
    unverifiedRequirements.push('Préférence de type de contrat non spécifiée')
  }

  // C. Mobilité / Mode de travail (20 pts)
  let mobilityCompatible = false
  if (job.isRemote || job.workMode === 'remote') {
    mobilityCompatible = true
    criteriaPoints += 20
    satisfiedRequirements.push('Poste ouvert au télétravail')
  } else if (candidate.remoteOnly) {
    mobilityCompatible = false
    unsatisfiedRequirements.push('Candidat souhaitant 100% télétravail mais poste sur site/hybride')
  } else if (
    job.city &&
    candidate.currentCity &&
    job.city.toLowerCase() === candidate.currentCity.toLowerCase()
  ) {
    mobilityCompatible = true
    criteriaPoints += 20
    satisfiedRequirements.push(`Localisation correspondante (${job.city})`)
  } else if (candidate.willingToRelocate) {
    mobilityCompatible = true
    criteriaPoints += 15
    satisfiedRequirements.push('Candidat ouvert à la mobilité géographique')
  } else {
    mobilityCompatible = false
    unsatisfiedRequirements.push(`Éloignement géographique (${job.city || 'Non spécifié'})`)
  }

  // D. Rémunération (20 pts)
  if (
    job.salaryMax &&
    candidate.desiredSalaryMin &&
    job.salaryMax < candidate.desiredSalaryMin
  ) {
    unsatisfiedRequirements.push('Salaire proposé inférieur au seuil minimum souhaité')
  } else {
    criteriaPoints += 20
    if (job.salaryMin || job.salaryMax) {
      satisfiedRequirements.push('Fourchette salariale alignée avec les attentes')
    }
  }

  const criteriaScore = Math.min(100, Math.max(0, criteriaPoints))

  // 4. Score Global Pondéré (60% Sémantique + 40% Critères Métiers)
  const overallScore = Math.min(
    100,
    Math.max(0, Math.round(0.6 * semanticScore + 0.4 * criteriaScore))
  )

  return {
    overallScore,
    semanticScore,
    criteriaScore,
    matchingSkills,
    missingSkills,
    satisfiedRequirements,
    unsatisfiedRequirements,
    unverifiedRequirements,
    mobilityCompatible,
  }
}

/**
 * Calcule et enregistre les matches pour une offre d'emploi donnée
 */
export async function computeMatchesForJob(jobId: string): Promise<number> {
  const db = getDatabase()
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1)

  if (!job) {
    throw new Error(`Offre d'emploi introuvable: ${jobId}`)
  }

  // Récupération des profils candidats
  const candidates = await db.select().from(candidateProfiles).limit(100)
  const candIds = candidates.map((c) => c.id)

  // Chargement groupé des compétences pour éliminer les requêtes N+1
  const allSkills =
    candIds.length > 0
      ? await db
          .select({
            candidateProfileId: candidateSkills.candidateProfileId,
            name: candidateSkills.name,
            level: candidateSkills.level,
          })
          .from(candidateSkills)
          .where(inArray(candidateSkills.candidateProfileId, candIds))
      : []

  const skillsByCand = new Map<string, Array<{ name: string; level: string | null }>>()
  for (const s of allSkills) {
    const arr = skillsByCand.get(s.candidateProfileId) || []
    arr.push({ name: s.name, level: s.level })
    skillsByCand.set(s.candidateProfileId, arr)
  }

  let computedCount = 0

  for (const candidate of candidates) {
    const cSkills = skillsByCand.get(candidate.id) || []
    const cosineDist = computeVectorCosineDistance(
      candidate.profileEmbedding as number[] | null,
      job.jobEmbedding as number[] | null
    )
    const details = calculateMatchDetails(job, candidate, cSkills, cosineDist)

    // Si le score est suffisant (> 30%), on enregistre ou met à jour le match
    if (details.overallScore >= 30) {
      await db
        .insert(jobMatches)
        .values({
          jobId: job.id,
          candidateProfileId: candidate.id,
          overallScore: details.overallScore,
          semanticScore: details.semanticScore,
          criteriaScore: details.criteriaScore,
          matchingSkills: details.matchingSkills,
          missingSkills: details.missingSkills,
          satisfiedRequirements: details.satisfiedRequirements,
          unsatisfiedRequirements: details.unsatisfiedRequirements,
          unverifiedRequirements: details.unverifiedRequirements,
          mobilityCompatible: details.mobilityCompatible,
          algorithmVersion: ALGORITHM_VERSION,
          status: 'new',
        })
        .onConflictDoUpdate({
          target: [jobMatches.jobId, jobMatches.candidateProfileId],
          set: {
            overallScore: details.overallScore,
            semanticScore: details.semanticScore,
            criteriaScore: details.criteriaScore,
            matchingSkills: details.matchingSkills,
            missingSkills: details.missingSkills,
            satisfiedRequirements: details.satisfiedRequirements,
            unsatisfiedRequirements: details.unsatisfiedRequirements,
            unverifiedRequirements: details.unverifiedRequirements,
            mobilityCompatible: details.mobilityCompatible,
            algorithmVersion: ALGORITHM_VERSION,
            computedAt: new Date(),
            updatedAt: new Date(),
          },
        })

      if (details.overallScore >= 70) {
        emitDomainEvent({
          eventType: 'match_created',
          targetUserId: candidate.userId,
          entityType: 'job',
          entityId: job.id,
          payload: {
            jobId: job.id,
            jobTitle: job.title,
            overallScore: details.overallScore,
            contractType: job.contractType,
            city: job.city,
          },
        }).catch(() => {})
      }

      computedCount++
    }
  }

  // Mise à jour du compteur de matches sur l'offre
  await db
    .update(jobs)
    .set({ matchCount: computedCount, updatedAt: new Date() })
    .where(eq(jobs.id, jobId))

  matchLogger.info({ jobId, computedCount }, 'Calcul des matches d\'offre terminé')
  return computedCount
}

/**
 * Calcule et enregistre les matches pour un candidat donné
 */
export async function computeMatchesForCandidate(candidateProfileId: string): Promise<number> {
  const db = getDatabase()
  const [candidate] = await db
    .select()
    .from(candidateProfiles)
    .where(eq(candidateProfiles.id, candidateProfileId))
    .limit(1)

  if (!candidate) {
    throw new Error(`Profil candidat introuvable: ${candidateProfileId}`)
  }

  const cSkills = await db
    .select({ name: candidateSkills.name, level: candidateSkills.level })
    .from(candidateSkills)
    .where(eq(candidateSkills.candidateProfileId, candidate.id))

  const activeJobs = await db
    .select()
    .from(jobs)
    .where(eq(jobs.status, 'published'))
    .limit(100)

  let computedCount = 0

  for (const job of activeJobs) {
    const cosineDist = computeVectorCosineDistance(
      candidate.profileEmbedding as number[] | null,
      job.jobEmbedding as number[] | null
    )
    const details = calculateMatchDetails(job, candidate, cSkills, cosineDist)

    if (details.overallScore >= 30) {
      await db
        .insert(jobMatches)
        .values({
          jobId: job.id,
          candidateProfileId: candidate.id,
          overallScore: details.overallScore,
          semanticScore: details.semanticScore,
          criteriaScore: details.criteriaScore,
          matchingSkills: details.matchingSkills,
          missingSkills: details.missingSkills,
          satisfiedRequirements: details.satisfiedRequirements,
          unsatisfiedRequirements: details.unsatisfiedRequirements,
          unverifiedRequirements: details.unverifiedRequirements,
          mobilityCompatible: details.mobilityCompatible,
          algorithmVersion: ALGORITHM_VERSION,
          status: 'new',
        })
        .onConflictDoUpdate({
          target: [jobMatches.jobId, jobMatches.candidateProfileId],
          set: {
            overallScore: details.overallScore,
            semanticScore: details.semanticScore,
            criteriaScore: details.criteriaScore,
            matchingSkills: details.matchingSkills,
            missingSkills: details.missingSkills,
            satisfiedRequirements: details.satisfiedRequirements,
            unsatisfiedRequirements: details.unsatisfiedRequirements,
            unverifiedRequirements: details.unverifiedRequirements,
            mobilityCompatible: details.mobilityCompatible,
            algorithmVersion: ALGORITHM_VERSION,
            computedAt: new Date(),
            updatedAt: new Date(),
          },
        })

      if (details.overallScore >= 70) {
        emitDomainEvent({
          eventType: 'match_created',
          targetUserId: candidate.userId,
          entityType: 'job',
          entityId: job.id,
          payload: {
            jobId: job.id,
            jobTitle: job.title,
            overallScore: details.overallScore,
            contractType: job.contractType,
            city: job.city,
          },
        }).catch(() => {})
      }

      computedCount++
    }
  }

  matchLogger.info({ candidateProfileId, computedCount }, 'Calcul des matches de candidat terminé')
  return computedCount
}
