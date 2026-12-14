// ==============================================================================
// SmartMatch Nexus — Internal DB Job Search Provider
// Searches the PostgreSQL jobs table via Drizzle ORM
// ==============================================================================

import { getDatabase, jobs, companies } from '@smartmatch/database'
import { eq, and, or, sql, desc, ilike } from 'drizzle-orm'
import type { JobSearchProvider, JobSearchParams, JobSearchProviderResult, UnifiedJobOffer, JobContractType, JobWorkMode } from '../types.js'

export class InternalDbJobProvider implements JobSearchProvider {
  public readonly name = 'SmartMatch Nexus (Base Locale)'

  public isAvailable(): boolean {
    return true
  }

  public async search(params: JobSearchParams): Promise<JobSearchProviderResult> {
    const startTime = Date.now()
    try {
      const db = getDatabase()
      const conditions = [eq(jobs.status, 'published')]

      if (params.contractType && params.contractType !== 'all') {
        conditions.push(eq(jobs.contractType, params.contractType.toLowerCase() as any))
      }

      if (params.workMode && params.workMode !== 'all') {
        const mappedWorkMode = params.workMode === 'remote' ? 'remote' : params.workMode === 'hybrid' ? 'hybrid' : 'on_site'
        conditions.push(eq(jobs.workMode, mappedWorkMode as any))
      }

      if (params.location) {
        conditions.push(ilike(jobs.city, `%${params.location}%`))
      }

      if (params.search) {
        // Split query into individual terms so "ingenieur cybersecurity" matches jobs
        // containing either "ingenieur" OR "cybersecurity" in title/description
        const terms = params.search.trim().split(/\s+/).filter(Boolean)
        if (terms.length > 1) {
          // Multi-term: match ANY term in title OR description
          const termConditions = terms.map((term) =>
            sql`(${jobs.title} ILIKE ${`%${term}%`} OR ${jobs.description} ILIKE ${`%${term}%`})`
          )
          conditions.push(sql`(${sql.join(termConditions, sql` OR `)})`)
        } else {
          conditions.push(
            sql`(${jobs.title} ILIKE ${`%${params.search}%`} OR ${jobs.description} ILIKE ${`%${params.search}%`})`
          )
        }
      }

      const rows = await db
        .select({
          id: jobs.id,
          title: jobs.title,
          description: jobs.description,
          contractType: jobs.contractType,
          workMode: jobs.workMode,
          experienceLevel: jobs.experienceLevel,
          salaryMin: jobs.salaryMin,
          salaryMax: jobs.salaryMax,
          salaryCurrency: jobs.salaryCurrency,
          city: jobs.city,
          country: jobs.country,
          isRemote: jobs.isRemote,
          companyName: jobs.companyName,
          requiredSkills: jobs.requiredSkills,
          publishedAt: jobs.publishedAt,
          createdAt: jobs.createdAt,
          externalUrl: jobs.externalUrl,
          sourceLabel: jobs.sourceLabel,
        })
        .from(jobs)
        .where(and(...conditions))
        .orderBy(desc(jobs.publishedAt), desc(jobs.createdAt))
        .limit(params.limit || 50)

      const normalized: UnifiedJobOffer[] = rows.map((j) => {
        const contractMap: Record<string, JobContractType> = {
          cdi: 'CDI',
          cdd: 'CDD',
          freelance: 'Freelance',
          stage: 'Stage',
          alternance: 'Alternance',
        }
        const workMap: Record<string, JobWorkMode> = {
          remote: 'remote',
          hybrid: 'hybrid',
          on_site: 'onsite',
        }

        const skills = Array.isArray(j.requiredSkills)
          ? (j.requiredSkills as any[]).map((s) => (typeof s === 'string' ? s : s?.name || '')).filter(Boolean)
          : []

        return {
          id: `nexus-${j.id}`,
          title: j.title,
          company: j.companyName || 'Entreprise Confidentielle',
          location: j.city ? `${j.city}${j.country ? ', ' + j.country : ''}` : 'France / International',
          country: j.country || 'France',
          contractType: contractMap[j.contractType || ''] || 'CDI',
          workMode: workMap[j.workMode || ''] || (j.isRemote ? 'remote' : 'onsite'),
          description: j.description || '',
          summary: j.description ? j.description.slice(0, 220) + '...' : '',
          salaryMin: j.salaryMin || undefined,
          salaryMax: j.salaryMax || undefined,
          salaryCurrency: j.salaryCurrency || 'EUR',
          skills,
          url: j.externalUrl || `/jobs/${j.id}`,
          source: 'SmartMatch Nexus',
          sourceType: 'internal',
          sourceLabel: j.sourceLabel || 'Vérifié Nexus',
          publishedAt: j.publishedAt ? new Date(j.publishedAt).toISOString() : new Date(j.createdAt).toISOString(),
          isRemote: j.isRemote || j.workMode === 'remote',
        }
      })

      return {
        providerName: this.name,
        jobs: normalized,
        totalAvailable: normalized.length,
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

