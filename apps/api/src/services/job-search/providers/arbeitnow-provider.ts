// ==============================================================================
// SmartMatch Nexus — Arbeitnow Job Search Provider (100% Free Open API)
// Returns real European and global tech/cyber/engineering job opportunities
// ==============================================================================

import type { JobSearchProvider, JobSearchParams, JobSearchProviderResult, UnifiedJobOffer, JobContractType, JobWorkMode } from '../types.js'
import { getSpecialtyTerms, stripAccents } from './duckduckgo-jobs-provider.js'

let cachedArbeitnowJobs: UnifiedJobOffer[] = []
let lastArbeitnowFetchTime = 0
const CACHE_TTL_MS = 10 * 60 * 1000 // 10 minutes

function stripHtml(input: string): string {
  if (!input) return ''
  // 1. Remove raw HTML tags
  let text = input.replace(/<[^>]*>/g, ' ')
  // 2. Decode HTML entities
  text = text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
  // 3. Remove any tags that were revealed by decoding &lt;...&gt;
  text = text.replace(/<[^>]*>/g, ' ')
  // 4. Normalize whitespace
  return text.replace(/\s+/g, ' ').trim()
}

export class ArbeitnowJobProvider implements JobSearchProvider {
  public readonly name = 'Arbeitnow Open Jobs API'

  public isAvailable(): boolean {
    return true
  }

  public async search(params: JobSearchParams): Promise<JobSearchProviderResult> {
    const startTime = Date.now()

    try {
      // Refresh cache if expired
      const now = Date.now()
      if (cachedArbeitnowJobs.length === 0 || now - lastArbeitnowFetchTime > CACHE_TTL_MS) {
        const res = await fetch('https://www.arbeitnow.com/api/job-board-api', {
          headers: {
            'User-Agent': 'SmartMatch-Nexus-Bot/2.4 (OpenSource Job Aggregator; contact@smartmatch-nexus.local)',
            'Accept': 'application/json',
          },
          signal: AbortSignal.timeout(6000),
        })

        if (res.ok) {
          const json = (await res.json()) as { data?: unknown[] }
          const items = Array.isArray(json.data) ? json.data : []

          cachedArbeitnowJobs = items.map((item: any) => {
            const cleanDesc = stripHtml(item.description || '')
            const tags = Array.isArray(item.tags) ? item.tags : []
            const jobTypes = Array.isArray(item.job_types) ? item.job_types.join(' ').toLowerCase() : ''

            let contract: JobContractType = 'CDI'
            if (jobTypes.includes('part-time') || jobTypes.includes('part time')) contract = 'CDD'
            else if (jobTypes.includes('freelance') || jobTypes.includes('contract')) contract = 'Freelance'
            else if (jobTypes.includes('internship') || jobTypes.includes('stage')) contract = 'Stage'

            let workMode: JobWorkMode = item.remote ? 'remote' : 'onsite'
            if (cleanDesc.toLowerCase().includes('hybrid') || (item.location || '').toLowerCase().includes('hybrid')) {
              workMode = 'hybrid'
            }

            return {
              id: `arbeitnow-${item.slug || Math.random().toString(36).slice(2, 9)}`,
              title: item.title || 'Poste Tech / Ingénierie',
              company: item.company_name || 'Entreprise Partenaire',
              location: item.location || (item.remote ? 'Remote (Europe / International)' : 'Europe'),
              country: item.remote ? 'International' : 'Europe',
              contractType: contract,
              workMode,
              description: cleanDesc,
              summary: cleanDesc.slice(0, 240) + '...',
              skills: tags.slice(0, 8),
              url: item.url || 'https://www.arbeitnow.com',
              source: 'Arbeitnow',
              sourceType: 'external_api',
              sourceLabel: 'Arbeitnow Live API',
              publishedAt: item.created_at ? new Date(item.created_at * 1000).toISOString() : new Date().toISOString(),
              isRemote: Boolean(item.remote),
              tags,
            }
          })

          lastArbeitnowFetchTime = now
        }
      }

      // Filter in-memory cached results using specialty synonyms
      let filtered = cachedArbeitnowJobs

      if (params.search) {
        const terms = getSpecialtyTerms(params.search)
        if (terms.length > 0) {
          filtered = filtered.filter((job) => {
            const haystack = stripAccents(`${job.title} ${job.company} ${job.description} ${job.skills.join(' ')}`).toLowerCase()
            return terms.some((term) => haystack.includes(term))
          })
        }
      }

      // Only hard-filter by location if user explicitly requested a European city present in Arbeitnow
      if (params.location) {
        const loc = stripAccents(params.location).toLowerCase()
        const isMoroccoOrGlobal = /maroc|morocco|fes|rabat|casa|tanger|marrakech|agadir|meknes|oujda|kenitra|remote|teletravail/.test(loc)
        if (!isMoroccoOrGlobal) {
          const locMatched = filtered.filter((job) => stripAccents(job.location).toLowerCase().includes(loc))
          if (locMatched.length > 0) filtered = locMatched
        }
      }

      if (params.workMode && params.workMode !== 'all') {
        filtered = filtered.filter((job) => job.workMode === params.workMode || (params.workMode === 'remote' && job.isRemote))
      }

      if (params.contractType && params.contractType !== 'all') {
        filtered = filtered.filter((job) => job.contractType.toLowerCase() === params.contractType?.toLowerCase())
      }

      return {
        providerName: this.name,
        jobs: filtered.slice(0, params.limit || 30),
        totalAvailable: filtered.length,
        latencyMs: Date.now() - startTime,
      }
    } catch (err: any) {
      return {
        providerName: this.name,
        jobs: [],
        totalAvailable: 0,
        latencyMs: Date.now() - startTime,
        error: err.message,
      }
    }
  }
}

