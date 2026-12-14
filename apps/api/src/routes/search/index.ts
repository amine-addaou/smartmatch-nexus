// ==============================================================================
// SmartMatch Nexus — Global Categorized Search Route
// GET /api/v1/search?q=...&category=all|jobs|companies|candidates|recruiters
// Strict Privacy: Ghost Mode fully respected, no private emails/phones exposed
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  jobs,
  companies,
  recruiterProfiles,
  candidateProfiles,
  candidateSkills,
  users,
  posts,
} from '@smartmatch/database'
import { eq, and, or, sql, ilike } from 'drizzle-orm'
import { jobAggregator } from '../../services/job-search/job-aggregator.js'
import { logger } from '../../lib/logger.js'

const searchLogger = logger.child({ module: 'global-search' })

function cleanSnippet(text: string): string {
  if (!text) return ''
  return text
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

export interface GlobalSearchResultItem {
  id: string
  userId?: string | undefined
  category: 'jobs' | 'companies' | 'candidates' | 'recruiters' | 'posts'
  title: string
  subtitle: string
  description?: string | undefined
  badge?: string | undefined
  url: string
  avatarUrl?: string | undefined
  tags?: string[] | undefined
}

export const searchRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', {
    schema: {
      tags: ['search'],
      summary: 'Recherche globale multi-catégories avec auto-complétion et respect de la vie privée',
      querystring: z.object({
        q: z.string().min(1),
        category: z.enum(['all', 'jobs', 'companies', 'candidates', 'recruiters', 'posts']).optional().default('all'),
        limit: z.coerce.number().min(1).max(30).default(8),
      }),
    },
  }, async (request, reply) => {
    const { q, category, limit } = request.query as {
      q: string
      category: 'all' | 'jobs' | 'companies' | 'candidates' | 'recruiters' | 'posts'
      limit: number
    }

    const trimmedQuery = q.trim()
    const db = getDatabase()
    const results: {
      jobs: GlobalSearchResultItem[]
      companies: GlobalSearchResultItem[]
      candidates: GlobalSearchResultItem[]
      recruiters: GlobalSearchResultItem[]
      posts: GlobalSearchResultItem[]
    } = {
      jobs: [],
      companies: [],
      candidates: [],
      recruiters: [],
      posts: [],
    }

    try {
      const searchTasks: Promise<void>[] = []

      // 1. SEARCH JOBS
      if (category === 'all' || category === 'jobs') {
        searchTasks.push((async () => {
          const jobRes = await jobAggregator.searchJobs({
            search: trimmedQuery,
            limit: Math.min(limit, 5),
          })

          results.jobs = jobRes.jobs.map((j) => ({
            id: j.id,
            category: 'jobs',
            title: j.title,
            subtitle: `${j.company} • ${j.location}`,
            description: cleanSnippet(j.summary || j.description || '').slice(0, 160),
            badge: j.contractType,
            url: j.url.startsWith('http') ? j.url : `/jobs?highlight=${j.id}`,
            tags: j.skills.slice(0, 4),
          }))
        })())
      }

      // 2. SEARCH COMPANIES
      if (category === 'all' || category === 'companies') {
        searchTasks.push((async () => {
          const compList = await db
            .select({
              id: companies.id,
              name: companies.name,
              slug: companies.slug,
              sector: companies.sector,
              city: companies.city,
              country: companies.country,
              logoUrl: companies.logoUrl,
            })
            .from(companies)
            .where(
              sql`(${companies.name} ILIKE ${`%${trimmedQuery}%`} OR ${companies.sector} ILIKE ${`%${trimmedQuery}%`} OR ${companies.city} ILIKE ${`%${trimmedQuery}%`})`
            )
            .limit(Math.min(limit, 5))

          results.companies = compList.map((c) => ({
            id: c.id,
            category: 'companies',
            title: c.name,
            subtitle: `${c.sector || 'Technologie'} • ${c.city || 'International'}`,
            badge: 'Entreprise',
            url: `/companies/${c.slug}`,
            avatarUrl: c.logoUrl || undefined,
            tags: c.sector ? [c.sector] : [],
          }))
        })())
      }

      // 3. SEARCH RECRUITERS
      if (category === 'all' || category === 'recruiters') {
        searchTasks.push((async () => {
          const words = trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean)
          const wordConditions = words.map(
            (w) => sql`(${users.firstName} ILIKE ${`%${w}%`} OR ${users.lastName} ILIKE ${`%${w}%`} OR (${users.firstName} || ' ' || ${users.lastName}) ILIKE ${`%${w}%`} OR ${users.email} ILIKE ${`%${w}%`} OR ${recruiterProfiles.jobTitle} ILIKE ${`%${w}%`} OR ${companies.name} ILIKE ${`%${w}%`})`
          )

          const recList = await db
            .select({
              id: recruiterProfiles.id,
              jobTitle: recruiterProfiles.jobTitle,
              userId: recruiterProfiles.userId,
              firstName: users.firstName,
              lastName: users.lastName,
              avatarUrl: users.avatarUrl,
              companyName: companies.name,
              companySlug: companies.slug,
            })
            .from(recruiterProfiles)
            .innerJoin(users, eq(recruiterProfiles.userId, users.id))
            .leftJoin(companies, eq(recruiterProfiles.companyId, companies.id))
            .where(wordConditions.length > 0 ? or(...wordConditions) : sql`true`)
            .limit(Math.min(limit, 6))

          results.recruiters = recList.map((r) => ({
            id: r.id,
            category: 'recruiters',
            title: `${r.firstName || 'Recruteur'} ${r.lastName || ''}`.trim(),
            subtitle: `${r.jobTitle || 'Talent Acquisition'} chez ${r.companyName || 'SmartMatch Partenaire'}`,
            badge: 'Recruteur',
            url: r.companySlug ? `/companies/${r.companySlug}` : `/recruiter`,
            avatarUrl: r.avatarUrl || undefined,
          }))
        })())
      }

      // 4. SEARCH CANDIDATES & PROFILES (Respect STRICT du Ghost Mode — aucune fuite PII ni recherche sur nom/email si Ghost actif)
      if (category === 'all' || category === 'candidates') {
        searchTasks.push((async () => {
          const words = trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean)
          const wordConditions = words.map(
            (w) => sql`(${candidateProfiles.headline} ILIKE ${`%${w}%`} OR ${candidateProfiles.currentCity} ILIKE ${`%${w}%`} OR (NOT ${candidateProfiles.ghostModeEnabled} AND (${users.firstName} ILIKE ${`%${w}%`} OR ${users.lastName} ILIKE ${`%${w}%`} OR (${users.firstName} || ' ' || ${users.lastName}) ILIKE ${`%${w}%`})))`
          )

          const candList = await db
            .select({
              id: candidateProfiles.id,
              userId: candidateProfiles.userId,
              headline: candidateProfiles.headline,
              currentCity: candidateProfiles.currentCity,
              currentCountry: candidateProfiles.currentCountry,
              experienceLevel: candidateProfiles.experienceLevel,
              ghostModeEnabled: candidateProfiles.ghostModeEnabled,
              firstName: users.firstName,
              lastName: users.lastName,
              avatarUrl: users.avatarUrl,
            })
            .from(candidateProfiles)
            .innerJoin(users, eq(candidateProfiles.userId, users.id))
            .where(wordConditions.length > 0 ? or(...wordConditions) : sql`true`)
            .limit(Math.min(limit, 6))

          results.candidates = candList.map((c) => {
            const isGhost = Boolean(c.ghostModeEnabled)
            const fullName = `${c.firstName || 'Candidat'} ${c.lastName || ''}`.trim()
            return {
              id: c.id,
              userId: c.userId,
              category: 'candidates',
              title: isGhost ? 'Talent Vérifié (Mode Ghost Actif)' : fullName,
              subtitle: `${c.headline || 'Talent Ingénierie & Tech'} • ${c.currentCity || c.currentCountry || 'Maroc / International'}`,
              badge: isGhost ? 'GHOST TALENT' : (c.experienceLevel ? c.experienceLevel.toUpperCase() : 'Candidat'),
              url: `/candidates/${c.id}`,
              avatarUrl: isGhost ? undefined : (c.avatarUrl || undefined),
              tags: c.headline ? [c.headline] : [],
            }
          })
        })())
      }

      // 5. SEARCH POSTS & PROJECTS (Nexus Feed)
      if (category === 'all' || category === 'posts') {
        searchTasks.push((async () => {
          const postList = await db
            .select({
              id: posts.id,
              content: posts.content,
              title: posts.title,
              postType: posts.postType,
              createdAt: posts.createdAt,
              authorFirstName: users.firstName,
              authorLastName: users.lastName,
            })
            .from(posts)
            .innerJoin(users, eq(posts.authorId, users.id))
            .where(
              and(
                sql`${posts.deletedAt} IS NULL`,
                or(
                  sql`${posts.content} ILIKE ${`%${trimmedQuery}%`}`,
                  sql`${posts.title} ILIKE ${`%${trimmedQuery}%`}`
                )
              )
            )
            .limit(Math.min(limit, 5))

          results.posts = postList.map((p) => ({
            id: p.id,
            category: 'posts',
            title: p.title || `Publication de ${p.authorFirstName || 'Membre'}`,
            subtitle: p.content.slice(0, 110),
            badge: p.postType.toUpperCase(),
            url: `/feed?highlight=${p.id}`,
            tags: [p.postType],
          }))
        })())
      }

      await Promise.all(searchTasks)

      // Total count across categories
      const totalResults =
        results.jobs.length +
        results.companies.length +
        results.recruiters.length +
        results.candidates.length +
        (results.posts?.length || 0)

      return reply.send({
        success: true,
        query: trimmedQuery,
        category,
        total: totalResults,
        results,
      })
    } catch (err: any) {
      searchLogger.error({ err }, 'Erreur lors de la recherche globale')
      return reply.status(500).send({
        success: false,
        error: { code: 'SEARCH_ERROR', message: 'Erreur lors de l\'exécution de la recherche globale' },
      })
    }
  })
}

