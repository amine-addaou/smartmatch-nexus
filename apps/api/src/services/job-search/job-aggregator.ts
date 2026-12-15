// ==============================================================================
// SmartMatch Nexus — Unified Job Aggregator & Multi-Provider Engine
// Real, Proximity-First (Maroc & Remote) & Profile-Aware Job Ranking
// ==============================================================================

import { InternalDbJobProvider } from './providers/internal-db-provider.js'
import { ArbeitnowJobProvider } from './providers/arbeitnow-provider.js'
import { RemotiveJobProvider } from './providers/remotive-provider.js'
import { HimalayasJobProvider } from './providers/himalayas-provider.js'
import { DuckDuckGoJobsProvider } from './providers/duckduckgo-jobs-provider.js'
import { SearXNGJobProvider } from './providers/searxng-provider.js'
import type {
  JobSearchProvider,
  JobSearchParams,
  UnifiedJobOffer,
  JobSearchAggregatedResult,
} from './types.js'

const MOROCCO_TOKENS = [
  'maroc',
  'morocco',
  'casablanca',
  'rabat',
  'tanger',
  'tangier',
  'marrakech',
  'fès',
  'fes',
  'agadir',
  'kénitra',
  'kenitra',
  'oujda',
  'rekrute',
  'emploi.ma',
  'dreamjob.ma',
]

const GERMAN_ONLY_MARKERS = [
  '(m/w/d)',
  '(m/f/d)',
  '(w/m/d)',
  'deine aufgaben',
  'wir suchen',
  'mitarbeiter',
  'praktikum',
  'werkstudent',
  'vollzeit',
  'teilzeit',
  'ausbildung',
  'stellenanzeige',
  'unbefristet',
]

function isGermanOnlyListing(job: UnifiedJobOffer): boolean {
  const hay = `${job.title} ${job.description}`.toLowerCase()
  return GERMAN_ONLY_MARKERS.some((marker) => hay.includes(marker))
}

function isMoroccoJob(job: UnifiedJobOffer): boolean {
  const text = `${job.location} ${job.country} ${job.title} ${job.description} ${job.source} ${job.sourceLabel}`.toLowerCase()
  return MOROCCO_TOKENS.some((t) => text.includes(t))
}

function computeRelevanceScore(job: UnifiedJobOffer, params: JobSearchParams): number {
  let score = 0
  const hay = `${job.title} ${job.company} ${job.location} ${job.country} ${job.description} ${(job.skills || []).join(' ')}`.toLowerCase()
  const locText = `${job.location} ${job.country}`.toLowerCase()
  const searchLower = (params.search || '').toLowerCase()
  const cityLower = (params.location || params.profileContext?.city || '').toLowerCase().trim()

  const userExplicitlyWantsGermany =
    searchLower.includes('german') ||
    searchLower.includes('deutsch') ||
    searchLower.includes('berlin') ||
    searchLower.includes('munich') ||
    cityLower.includes('berlin') ||
    cityLower.includes('munich') ||
    cityLower.includes('germany')

  // 1. Proximity priority: Morocco & user's own city
  if (isMoroccoJob(job)) score += 110
  if (cityLower && locText.includes(cityLower)) score += 85

  // 2. Verified SmartMatch Nexus internal DB jobs
  if (job.source === 'SmartMatch Nexus' || job.sourceType === 'internal') score += 60

  // 3. International Remote & Francophone/English Tech/Business roles
  if (job.workMode === 'remote' || locText.includes('remote') || locText.includes('worldwide') || locText.includes('emea')) {
    score += 45
  }
  if (job.source.toLowerCase().includes('remotive')) score += 25
  if (locText.includes('france') || locText.includes('paris') || locText.includes('europe')) score += 20

  // 4. Profile-aware personalization (headline + skills)
  const profileSkills = params.profileContext?.skills || []
  for (const skill of profileSkills.slice(0, 12)) {
    const s = skill.trim().toLowerCase()
    if (s.length >= 2 && hay.includes(s)) score += 18
  }
  if (params.profileContext?.headline) {
    const words = params.profileContext.headline
      .toLowerCase()
      .split(/[\s,/\-|]+/)
      .filter((w) => w.length >= 3)
    for (const w of words.slice(0, 6)) {
      if (job.title.toLowerCase().includes(w)) score += 22
      else if (hay.includes(w)) score += 8
    }
  }

  // 5. Explicit search query boost
  if (searchLower) {
    const terms = searchLower.split(/\s+/).filter((w) => w.length >= 2)
    for (const t of terms) {
      if (job.title.toLowerCase().includes(t)) score += 30
      else if (hay.includes(t)) score += 10
    }
  }

  // 6. Strongly demote German-only listings unless explicitly requested
  if (!userExplicitlyWantsGermany && isGermanOnlyListing(job)) {
    score -= 180
  }

  return score
}

export class JobAggregator {
  private providers: JobSearchProvider[]

  constructor() {
    this.providers = [
      new InternalDbJobProvider(),
      new RemotiveJobProvider(),
      new HimalayasJobProvider(),
      new DuckDuckGoJobsProvider(),
      new ArbeitnowJobProvider(),
      new SearXNGJobProvider(),
    ]
  }

  /**
   * Search across all available or requested providers in parallel
   */
  public async searchJobs(params: JobSearchParams): Promise<JobSearchAggregatedResult> {
    const startTime = Date.now()
    const page = Math.max(1, params.page || 1)
    const limit = Math.max(1, Math.min(50, params.limit || 20))

    // Enrich empty queries with logged-in profile headline/city for targeted real discovery
    const effectiveParams: JobSearchParams = {
      ...params,
      search: params.search || params.profileContext?.headline || undefined,
      location: params.location || params.profileContext?.city || undefined,
    }

    let selectedProviders: JobSearchProvider[] = []

    if (params.source === 'internal') {
      selectedProviders = this.providers.filter((p) => p instanceof InternalDbJobProvider)
    } else if (params.source === 'external') {
      selectedProviders = this.providers.filter(
        (p) =>
          p instanceof RemotiveJobProvider ||
          p instanceof HimalayasJobProvider ||
          p instanceof ArbeitnowJobProvider ||
          p instanceof SearXNGJobProvider
      )
    } else if (params.source === 'web') {
      selectedProviders = this.providers.filter((p) => p instanceof DuckDuckGoJobsProvider)
    } else {
      selectedProviders = this.providers.filter((p) => p.isAvailable())
    }

    const queriedNames = selectedProviders.map((p) => p.name)
    const succeededNames: string[] = []

    const promises = selectedProviders.map((provider) =>
      provider
        .search(effectiveParams)
        .then((result) => {
          if (!result.error) succeededNames.push(result.providerName)
          return result.jobs
        })
        .catch(() => [] as UnifiedJobOffer[])
    )

    const nestedResults = await Promise.all(promises)
    const allJobs = nestedResults.flat()

    // Deduplication via normalized title + company key
    const seen = new Set<string>()
    const deduplicated: UnifiedJobOffer[] = []

    for (const job of allJobs) {
      const key = `${job.title.toLowerCase().replace(/[^a-z0-9]/g, '')}_${job.company.toLowerCase().replace(/[^a-z0-9]/g, '')}`
      if (!seen.has(key)) {
        seen.add(key)
        deduplicated.push(job)
      }
    }

    // Filter out German-only listings if we have enough relevant Maroc/International/Remote jobs
    const searchLower = (params.search || '').toLowerCase()
    const cityLower = (params.location || '').toLowerCase()
    const wantsGerman = /german|deutsch|berlin|munich|germany/.test(`${searchLower} ${cityLower}`)

    const nonGerman = wantsGerman ? deduplicated : deduplicated.filter((j) => !isGermanOnlyListing(j))
    const pool = nonGerman.length >= Math.min(limit, 6) ? nonGerman : deduplicated

    // Score & rank by proximity (Maroc / user city) + profile skills + remote/international relevance + recency
    const scored = pool.map((job) => ({
      job,
      score: computeRelevanceScore(job, params),
      ts: new Date(job.publishedAt).getTime() || 0,
    }))

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      return b.ts - a.ts
    })

    const ranked = scored.map((s) => s.job)

    const total = ranked.length
    const totalPages = Math.ceil(total / limit) || 1
    const offset = (page - 1) * limit
    const paginated = ranked.slice(offset, offset + limit)

    return {
      jobs: paginated,
      total,
      page,
      limit,
      totalPages,
      providersQueried: queriedNames,
      providersSucceeded: succeededNames,
      executionTimeMs: Date.now() - startTime,
    }
  }
}

export const jobAggregator = new JobAggregator()
