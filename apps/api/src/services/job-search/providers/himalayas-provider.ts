// ==============================================================================
// SmartMatch Nexus — Himalayas Remote Jobs Provider (100% Free Open API)
// Provides fresh, structured international & EMEA remote engineering/tech jobs
// ==============================================================================

import type {
  JobSearchProvider,
  JobSearchParams,
  JobSearchProviderResult,
  UnifiedJobOffer,
  JobContractType,
} from '../types.js'
import { getSpecialtyTerms, stripAccents } from './duckduckgo-jobs-provider.js'

let cachedHimalayasJobs: UnifiedJobOffer[] = []
let lastHimalayasFetch = 0
const CACHE_TTL_MS = 10 * 60 * 1000 // 10 minutes

function stripHtml(input: string): string {
  if (!input) return ''
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export class HimalayasJobProvider implements JobSearchProvider {
  public readonly name = 'Himalayas Remote Jobs API'

  public isAvailable(): boolean {
    return true
  }

  public async search(params: JobSearchParams): Promise<JobSearchProviderResult> {
    const startTime = Date.now()
    try {
      const now = Date.now()
      if (cachedHimalayasJobs.length === 0 || now - lastHimalayasFetch > CACHE_TTL_MS) {
        const res = await fetch('https://himalayas.app/jobs/api?limit=100', {
          headers: {
            'User-Agent': 'SmartMatch-Nexus/2.4 (Job Aggregator)',
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(6000),
        })

        if (res.ok) {
          const json = (await res.json()) as { jobs?: any[] }
          const items = Array.isArray(json.jobs) ? json.jobs : []
          cachedHimalayasJobs = items.map((item: any, idx: number) => {
            const cleanDesc = stripHtml(item.description || item.excerpt || '')
            const empType = String(item.employmentType || '').toLowerCase()
            let contract: JobContractType = 'CDI'
            if (empType.includes('contract') || empType.includes('freelance')) contract = 'Freelance'
            else if (empType.includes('part')) contract = 'CDD'
            else if (empType.includes('intern')) contract = 'Stage'

            const locs = Array.isArray(item.locationRestrictions) && item.locationRestrictions.length > 0
              ? item.locationRestrictions.slice(0, 3).join(', ')
              : 'Remote Worldwide'
            const categories = Array.isArray(item.categories)
              ? item.categories.map((c: string) => c.replace(/-/g, ' ')).slice(0, 6)
              : []

            return {
              id: `himalayas-${item.guid ? Buffer.from(String(item.guid)).toString('base64url').slice(0, 14) : idx}`,
              title: item.title || 'Remote Tech Specialist',
              company: item.companyName || 'Entreprise Internationale',
              companyLogo: item.companyLogo || undefined,
              location: locs,
              country: locs.toLowerCase().includes('worldwide') ? 'Worldwide' : locs,
              contractType: contract,
              workMode: 'remote',
              description: cleanDesc || `${item.title} chez ${item.companyName} (${locs}).`,
              summary: (cleanDesc || `${item.companyName} — ${item.title}`).slice(0, 240),
              salaryMin: typeof item.minSalary === 'number' && item.minSalary > 0 ? item.minSalary : undefined,
              salaryMax: typeof item.maxSalary === 'number' && item.maxSalary > 0 ? item.maxSalary : undefined,
              salaryCurrency: item.currency || 'USD',
              skills: categories,
              url: item.applicationLink || 'https://himalayas.app/jobs',
              source: 'Himalayas',
              sourceType: 'external_api',
              sourceLabel: 'Himalayas Remote API',
              publishedAt:
                typeof item.pubDate === 'number' && item.pubDate > 0
                  ? new Date(item.pubDate * 1000).toISOString()
                  : new Date().toISOString(),
              isRemote: true,
              tags: categories,
            }
          })
          lastHimalayasFetch = now
        }
      }

      let filtered = cachedHimalayasJobs
      if (params.search) {
        const terms = getSpecialtyTerms(params.search)
        if (terms.length > 0) {
          filtered = filtered.filter((j) => {
            const hay = stripAccents(`${j.title} ${j.company} ${j.description} ${j.skills.join(' ')}`).toLowerCase()
            return terms.some((t) => hay.includes(t))
          })
        }
      }

      if (params.contractType && params.contractType !== 'all') {
        filtered = filtered.filter((j) => j.contractType.toLowerCase() === params.contractType?.toLowerCase())
      }

      return {
        providerName: this.name,
        jobs: filtered.slice(0, Math.max(30, params.limit || 30)),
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
