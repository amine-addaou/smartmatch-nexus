// ==============================================================================
// SmartMatch Nexus — 5-Minute AI Job Radar & Scheduled Briefing Engine
// Refreshes real jobs every 5 min, matches active candidate profiles,
// pushes real-time notifications (in-app + WebSocket) & professional emails.
// Compatible with persistent Node workers AND Vercel/Railway HTTP Cron triggers.
// ==============================================================================

import { createHash } from 'crypto'
import {
  getDatabase,
  candidateProfiles,
  candidateSkills,
  users,
  notifications,
} from '@smartmatch/database'
import { eq } from 'drizzle-orm'
import { logger } from '../lib/logger.js'
import { jobAggregator } from './job-search/job-aggregator.js'
import { sendAutomationNotificationEmail } from './email.js'
import { publishRealtimeEvent } from '../lib/ws-hub.js'
import type { UnifiedJobOffer } from './job-search/types.js'

const radarLogger = logger.child({ module: 'job-radar-scheduler' })

const RADAR_INTERVAL_MS = 5 * 60 * 1000 // 5 minutes
let radarTimer: NodeJS.Timeout | null = null
let isCycleRunning = false

// In-memory idempotency set (prevents re-notifying same candidate for same job)
const alertedKeys = new Set<string>()
const MAX_ALERTED_KEYS = 5000

export interface JobRadarStatus {
  running: boolean
  intervalMinutes: number
  lastRunAt: string | null
  lastJobsScanned: number
  lastAlertsSent: number
  lastError: string | null
}

const status: JobRadarStatus = {
  running: false,
  intervalMinutes: 5,
  lastRunAt: null,
  lastJobsScanned: 0,
  lastAlertsSent: 0,
  lastError: null,
}

export function getJobRadarStatus(): JobRadarStatus {
  return { ...status }
}

const NEARBY_CITIES_MAP: Record<string, string[]> = {
  fes: ['meknes', 'rabat', 'tanger', 'casablanca', 'ifrane', 'taza'],
  meknes: ['fes', 'rabat', 'kenitra', 'casablanca', 'ifrane'],
  casablanca: ['rabat', 'mohammedia', 'el jadida', 'settat', 'kenitra', 'sale', 'temara'],
  rabat: ['sale', 'temara', 'kenitra', 'casablanca', 'mohammedia', 'meknes', 'fes'],
  tanger: ['tetouan', 'kenitra', 'rabat', 'larache', 'fes'],
  marrakech: ['agadir', 'casablanca', 'essaouira', 'beni mellal', 'safi'],
  agadir: ['marrakech', 'essaouira', 'casablanca'],
  oujda: ['nador', 'berkane', 'fes', 'taza'],
  paris: ['ile-de-france', 'lyon', 'lille', 'nantes', 'bordeaux'],
}

function normalizeGeo(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

export function getNearbyCities(city?: string | null): string[] {
  if (!city) return []
  const norm = normalizeGeo(city)
  for (const [key, list] of Object.entries(NEARBY_CITIES_MAP)) {
    if (norm.includes(key)) return list
  }
  return []
}

export function scoreCandidateJobMatch(
  job: UnifiedJobOffer,
  profile: { headline?: string | null; currentCity?: string | null; currentCountry?: string | null; skills: string[] }
): { score: number; matchedSkills: string[]; proximityLabel: string | null } {
  const hay = normalizeGeo(`${job.title} ${job.description} ${job.location} ${job.country || ''} ${(job.skills || []).join(' ')}`)
  const locNorm = normalizeGeo(`${job.location} ${job.country || ''}`)
  let score = 0
  const matchedSkills: string[] = []
  let proximityLabel: string | null = null

  // Intelligent Geographic Proximity: Exact city > Nearby cities > Same country > Remote
  const city = normalizeGeo(profile.currentCity || '')
  const country = normalizeGeo(profile.currentCountry || '')
  const nearby = getNearbyCities(profile.currentCity)

  if (city && locNorm.includes(city)) {
    score += 34
    proximityLabel = `À ${profile.currentCity}`
  } else if (nearby.length > 0 && nearby.some((nc) => locNorm.includes(nc))) {
    score += 24
    proximityLabel = `Près de ${profile.currentCity}`
  } else if (country && locNorm.includes(country)) {
    score += 18
    proximityLabel = profile.currentCountry || 'Même pays'
  } else if (job.isRemote || job.workMode === 'remote') {
    score += 16
    proximityLabel = 'Télétravail'
  }

  // Headline keyword alignment
  if (profile.headline) {
    const stopWords = new Set(['eleve', 'etudiant', 'ingenieur', 'developpeur', 'senior', 'junior', 'dans', 'pour', 'avec'])
    const words = normalizeGeo(profile.headline)
      .split(/[\s,/\-|]+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w))
    for (const w of words.slice(0, 6)) {
      if (normalizeGeo(job.title).includes(w)) score += 24
      else if (hay.includes(w)) score += 10
    }
  }

  // Skills alignment
  for (const sk of profile.skills.slice(0, 15)) {
    const norm = normalizeGeo(sk)
    if (norm.length >= 2 && hay.includes(norm)) {
      matchedSkills.push(sk)
      score += 13
    }
  }

  return { score: Math.min(99, score), matchedSkills, proximityLabel }
}

/**
 * Exécute un cycle complet du Radar Emploi IA :
 * 1. Actualise les offres réelles (Maroc + Remote + Base locale)
 * 2. Compare avec les profils candidats actifs en base
 * 3. Envoie notification in-app + événement temps réel + email professionnel (idempotent)
 */
export async function runJobRadarCycle(): Promise<JobRadarStatus> {
  if (isCycleRunning) return getJobRadarStatus()
  isCycleRunning = true
  const t0 = Date.now()
  let alertsSent = 0

  try {
    const liveResult = await jobAggregator.searchJobs({ limit: 30 })
    status.lastJobsScanned = liveResult.jobs.length
    status.lastRunAt = new Date().toISOString()
    status.lastError = null

    if (liveResult.jobs.length > 0) {
      try {
        const db = getDatabase()
        const activeCandidates = await db
          .select({
            profileId: candidateProfiles.id,
            userId: users.id,
            email: users.email,
            firstName: users.firstName,
            headline: candidateProfiles.headline,
            currentCity: candidateProfiles.currentCity,
          })
          .from(candidateProfiles)
          .innerJoin(users, eq(candidateProfiles.userId, users.id))
          .where(eq(users.status, 'active'))
          .limit(50)

        for (const cand of activeCandidates) {
          const skillsRows = await db
            .select({ name: candidateSkills.name })
            .from(candidateSkills)
            .where(eq(candidateSkills.candidateProfileId, cand.profileId))
            .limit(15)

          const skills = skillsRows.map((s) => s.name)
          if (!cand.headline && skills.length === 0) continue

          // Find best un-alerted matching job for this candidate
          let bestMatch: { job: UnifiedJobOffer; score: number; matchedSkills: string[] } | null = null
          for (const job of liveResult.jobs) {
            const dedupeKey = createHash('sha256')
              .update(`radar:${cand.userId}:${job.id}`)
              .digest('hex')
              .slice(0, 24)

            if (alertedKeys.has(dedupeKey)) continue

            const evaluated = scoreCandidateJobMatch(job, {
              headline: cand.headline,
              currentCity: cand.currentCity,
              skills,
            })

            if (evaluated.score >= 52 && (!bestMatch || evaluated.score > bestMatch.score)) {
              bestMatch = { job, score: evaluated.score, matchedSkills: evaluated.matchedSkills }
            }
          }

          if (bestMatch) {
            const dedupeKey = createHash('sha256')
              .update(`radar:${cand.userId}:${bestMatch.job.id}`)
              .digest('hex')
              .slice(0, 24)

            alertedKeys.add(dedupeKey)
            if (alertedKeys.size > MAX_ALERTED_KEYS) {
              const first = alertedKeys.values().next().value
              if (first) alertedKeys.delete(first)
            }

            const title = `Nouvelle offre compatible (${bestMatch.score}%) : ${bestMatch.job.title}`
            const body = `${bestMatch.job.company} · ${bestMatch.job.location}${
              bestMatch.matchedSkills.length > 0
                ? ` — Compétences alignées : ${bestMatch.matchedSkills.slice(0, 4).join(', ')}`
                : ''
            }`

            // 1. Notification persistante PostgreSQL
            await db.insert(notifications).values({
              userId: cand.userId,
              type: 'new_match',
              title: title.slice(0, 200),
              body,
              channel: 'in_app',
              data: {
                jobId: bestMatch.job.id,
                jobTitle: bestMatch.job.title,
                company: bestMatch.job.company,
                location: bestMatch.job.location,
                matchScore: bestMatch.score,
                url: bestMatch.job.url,
              },
            })

            // 2. Notification temps réel vers le navigateur connecté (WebSocket / SSE)
            publishRealtimeEvent(cand.userId, 'notification.new', {
              category: 'new_match',
              title,
              body,
              actionUrl: `/jobs?q=${encodeURIComponent(bestMatch.job.title)}`,
            })

            // 3. Email professionnel automatique (idempotent)
            await sendAutomationNotificationEmail({
              to: cand.email,
              firstName: cand.firstName,
              automationName: 'Radar Emploi Intelligent (Veille 5 min)',
              title,
              summary: body,
              actionPath: `/jobs?q=${encodeURIComponent(bestMatch.job.title)}`,
              idempotencyKey: `radar-email:${dedupeKey}`,
            })

            alertsSent++
          }
        }
      } catch (dbErr) {
        radarLogger.debug(
          { err: (dbErr as Error).message },
          'Radar Emploi : base PostgreSQL hors ligne, actualisation du flux public uniquement'
        )
      }
    }

    status.lastAlertsSent = alertsSent
    radarLogger.info(
      { jobsScanned: status.lastJobsScanned, alertsSent, durationMs: Date.now() - t0 },
      'Cycle Radar Emploi 5 min terminé'
    )
  } catch (err) {
    status.lastError = (err as Error).message
    radarLogger.warn({ err: status.lastError }, 'Erreur lors du cycle Radar Emploi')
  } finally {
    isCycleRunning = false
  }

  return getJobRadarStatus()
}

/**
 * Résumé périodique Daily / Weekly Briefing (compatible Vercel Cron & worker persistant)
 */
export async function runScheduledBriefing(cadence: 'daily' | 'weekly'): Promise<{
  cadence: 'daily' | 'weekly'
  sentCount: number
  jobsCount: number
}> {
  const live = await jobAggregator.searchJobs({ limit: 10 })
  let sentCount = 0

  try {
    const db = getDatabase()
    const activeUsers = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
      })
      .from(users)
      .where(eq(users.status, 'active'))
      .limit(100)

    const dateKey = new Date().toISOString().slice(0, 10)
    const topJobsPreview = live.jobs
      .slice(0, 3)
      .map((j) => `• ${j.title} — ${j.company} (${j.location})`)
      .join('\n')

    for (const u of activeUsers) {
      const ok = await sendAutomationNotificationEmail({
        to: u.email,
        firstName: u.firstName,
        automationName: cadence === 'daily' ? 'Briefing Carrière Quotidien' : 'Briefing Carrière Hebdomadaire',
        title:
          cadence === 'daily'
            ? `${live.total} opportunités ouvertes à découvrir aujourd’hui`
            : `Votre synthèse carrière de la semaine (${live.total} offres actives)`,
        summary: topJobsPreview || 'Consultez les nouvelles opportunités alignées avec votre profil sur SmartMatch Nexus.',
        actionPath: '/jobs',
        idempotencyKey: `briefing:${cadence}:${dateKey}:${u.id}`,
      })
      if (ok) sentCount++
    }
  } catch (err) {
    radarLogger.warn({ err: (err as Error).message, cadence }, 'Briefing planifié ignoré (DB non disponible)')
  }

  return { cadence, sentCount, jobsCount: live.jobs.length }
}

/**
 * Démarre le planificateur automatique toutes les 5 minutes dans le serveur Fastify persistant
 */
export function startJobRadarScheduler(): void {
  if (radarTimer) return
  status.running = true

  // Premier cycle différé de 20s après le démarrage du serveur
  setTimeout(() => {
    runJobRadarCycle().catch(() => {})
  }, 20_000)

  radarTimer = setInterval(() => {
    runJobRadarCycle().catch(() => {})
  }, RADAR_INTERVAL_MS)

  radarLogger.info({ intervalMinutes: 5 }, 'Planificateur Radar Emploi IA (5 min) activé')
}

export function stopJobRadarScheduler(): void {
  if (radarTimer) {
    clearInterval(radarTimer)
    radarTimer = null
  }
  status.running = false
}
