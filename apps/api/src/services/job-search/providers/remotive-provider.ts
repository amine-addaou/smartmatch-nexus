// ==============================================================================
// SmartMatch Nexus — Remotive Job Search Provider (100% Free Open API)
// Provides verified real-time remote tech, cybersecurity & engineering jobs
// ==============================================================================

import type { JobSearchProvider, JobSearchParams, JobSearchProviderResult, UnifiedJobOffer, JobContractType } from '../types.js'
import { getSpecialtyTerms, stripAccents } from './duckduckgo-jobs-provider.js'

function toRemotiveQuery(raw?: string): string {
  if (!raw) return ''
  const norm = stripAccents(raw).toLowerCase().trim()
  if (!norm || norm === 'teletravail' || norm === 'remote') return ''
  if (norm.includes('cyber') || norm.includes('securit') || norm.includes('soc') || norm.includes('pentest')) return 'security'
  if (norm.includes('devops') || norm.includes('ci/cd') || norm.includes('sre')) return 'devops'
  if (norm.includes('cloud') || norm.includes('aws') || norm.includes('azure')) return 'cloud'
  if (norm.includes('full-stack') || norm.includes('fullstack') || norm.includes('full stack')) return 'full stack'
  if (norm.includes('python') || norm.includes('data') || norm.includes('machine learning') || norm.includes('ia')) return 'python'
  if (norm.includes('frontend') || norm.includes('react')) return 'react'
  if (norm.includes('backend') || norm.includes('node')) return 'backend'
  // Strip French noise & symbols (& / -) that break Remotive's literal query parser
  return norm
    .replace(/[&/|]+/g, ' ')
    .replace(/\b(ingenieur|developpeur|eleve|etudiant|senior|junior|en|de|du|la|le|et)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 2)
    .join(' ')
}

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

export class RemotiveJobProvider implements JobSearchProvider {
  public readonly name = 'Remotive Global Remote API'

  public isAvailable(): boolean {
    return true
  }

  public async search(params: JobSearchParams): Promise<JobSearchProviderResult> {
    const startTime = Date.now()

    try {
      const url = new URL('https://remotive.com/api/remote-jobs')
      const cleanQuery = toRemotiveQuery(params.search)
      if (cleanQuery) {
        url.searchParams.set('search', cleanQuery)
      }
      url.searchParams.set('limit', String(Math.max(40, params.limit || 40)))

      const res = await fetch(url.toString(), {
        headers: {
          'User-Agent': 'SmartMatch-Nexus-Bot/2.4 (Job Aggregator; contact@smartmatch-nexus.local)',
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      })

      if (!res.ok) {
        throw new Error(`Remotive API responded with status ${res.status}`)
      }

      const json = (await res.json()) as { jobs?: unknown[] }
      const rawJobs = Array.isArray(json.jobs) ? json.jobs : []

      const jobs: UnifiedJobOffer[] = rawJobs.map((item: any) => {
        const cleanDesc = stripHtml(item.description || '')
        const tags = Array.isArray(item.tags) ? item.tags : []

        let contract: JobContractType = 'CDI'
        const jobType = (item.job_type || '').toLowerCase()
        if (jobType.includes('contract') || jobType.includes('freelance')) contract = 'Freelance'
        else if (jobType.includes('part_time')) contract = 'CDD'
        else if (jobType.includes('internship')) contract = 'Stage'

        // Parse salary range if present (e.g. "$120,000 - $150,000" or "€65k - €80k")
        let salaryMin: number | undefined
        let salaryMax: number | undefined
        let salaryCurrency = 'USD'

        if (item.salary) {
          if (item.salary.includes('€') || item.salary.toLowerCase().includes('eur')) salaryCurrency = 'EUR'
          const numbers = item.salary.match(/\d+[\d,]*/g)
          if (numbers && numbers.length >= 2) {
            salaryMin = parseInt(numbers[0].replace(/,/g, ''), 10)
            salaryMax = parseInt(numbers[1].replace(/,/g, ''), 10)
          } else if (numbers && numbers.length === 1) {
            salaryMin = parseInt(numbers[0].replace(/,/g, ''), 10)
          }
        }

        return {
          id: `remotive-${item.id || Math.random().toString(36).slice(2, 9)}`,
          title: item.title || 'Développeur / Ingénieur Remote',
          company: item.company_name || 'Entreprise Internationale',
          companyLogo: item.company_logo || undefined,
          location: item.candidate_required_location || 'Remote Worldwide',
          country: item.candidate_required_location || 'Worldwide',
          contractType: contract,
          workMode: 'remote',
          description: cleanDesc,
          summary: cleanDesc.slice(0, 240) + '...',
          salaryMin,
          salaryMax,
          salaryCurrency,
          skills: tags.slice(0, 8),
          url: item.url || 'https://remotive.com',
          source: 'Remotive',
          sourceType: 'external_api',
          sourceLabel: 'Remotive Global API',
          publishedAt: item.publication_date ? new Date(item.publication_date).toISOString() : new Date().toISOString(),
          isRemote: true,
          tags,
        }
      })

      // Filtrage par spécialité (synonymes inclus) — on conserve toutes les offres Remote/EMEA/Worldwide
      // pour que le classement par anneaux géographiques les place proprement après les offres locales Maroc.
      let filtered = jobs
      if (params.search) {
        const terms = getSpecialtyTerms(params.search)
        if (terms.length > 0) {
          const matched = filtered.filter((j) => {
            const haystack = stripAccents(`${j.title} ${j.company} ${j.description} ${j.skills.join(' ')} ${j.tags?.join(' ') || ''}`).toLowerCase()
            return terms.some((t) => haystack.includes(t))
          })
          if (matched.length > 0) filtered = matched
        }
      }

      return {
        providerName: this.name,
        jobs: filtered,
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

