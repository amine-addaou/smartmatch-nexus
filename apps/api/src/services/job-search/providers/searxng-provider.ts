// ==============================================================================
// SmartMatch Nexus — SearXNG Self-Hosted Meta-Search Provider
// Queries any configured SearXNG instance via JSON API
// ==============================================================================

import type { JobSearchProvider, JobSearchParams, JobSearchProviderResult, UnifiedJobOffer, JobContractType, JobWorkMode } from '../types.js'

export class SearXNGJobProvider implements JobSearchProvider {
  public readonly name = 'SearXNG Open Meta-Search'
  private readonly baseUrl: string | undefined

  constructor() {
    this.baseUrl = process.env['SEARXNG_URL']?.trim() || undefined
  }

  public isAvailable(): boolean {
    return Boolean(this.baseUrl)
  }

  public async search(params: JobSearchParams): Promise<JobSearchProviderResult> {
    const startTime = Date.now()

    if (!this.baseUrl || !params.search) {
      return {
        providerName: this.name,
        jobs: [],
        totalAvailable: 0,
        latencyMs: 0,
      }
    }

    try {
      const cleanUrl = this.baseUrl.replace(/\/+$/, '')
      const query = `jobs ${params.search} ${params.location || ''}`.trim()
      const searchUrl = `${cleanUrl}/search?q=${encodeURIComponent(query)}&format=json&categories=it`

      const res = await fetch(searchUrl, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'SmartMatch-Nexus/2.4',
        },
        signal: AbortSignal.timeout(4000),
      })

      if (!res.ok) {
        throw new Error(`SearXNG error: HTTP ${res.status}`)
      }

      const json = (await res.json()) as { results?: unknown[] }
      const results = Array.isArray(json.results) ? json.results : []

      const jobs: UnifiedJobOffer[] = results.slice(0, 15).map((r: any, idx: number) => {
        let title = r.title || 'Opportunité Professionnelle'
        let company = 'Recruteur Partenaire'

        const parts = (r.title || '').split(/[-–|]/)
        if (parts.length >= 2) {
          title = parts[0]?.trim() || title
          company = parts[1]?.trim() || company
        }

        return {
          id: `searxng-${Date.now()}-${idx}`,
          title,
          company,
          location: params.location || 'Europe / International',
          contractType: 'CDI',
          workMode: 'onsite',
          description: r.content || '',
          summary: (r.content || '').slice(0, 220) + '...',
          skills: [params.search || ''],
          url: r.url || cleanUrl,
          source: 'SearXNG',
          sourceType: 'external_api',
          sourceLabel: 'SearXNG Engine',
          publishedAt: r.publishedDate || new Date().toISOString(),
          isRemote: false,
        }
      })

      return {
        providerName: this.name,
        jobs,
        totalAvailable: jobs.length,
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

