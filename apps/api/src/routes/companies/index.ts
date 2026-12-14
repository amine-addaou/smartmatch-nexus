// ==============================================================================
// SmartMatch Nexus — Public Company Routes
// GET  /api/v1/companies/public/:slug
// POST /api/v1/companies/public/:slug/contact
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  companies,
  jobs,
  companyMembers,
  notifications,
  users,
} from '@smartmatch/database'
import { eq, and, desc } from 'drizzle-orm'
import { logger } from '../../lib/logger.js'

const companyLogger = logger.child({ module: 'company-routes' })

export const companyRoutes: FastifyPluginAsync = async (app) => {
  // ===========================================================================
  // GET /api/v1/companies/public — Annuaire public des entreprises actives
  // ===========================================================================
  app.get('/public', {
    schema: {
      tags: ['companies'],
      summary: 'Lister les entreprises publiques actives sur la plateforme',
    },
  }, async (request, reply) => {
    const db = getDatabase()
    const list = await db
      .select({
        id: companies.id,
        name: companies.name,
        slug: companies.slug,
        description: companies.description,
        website: companies.website,
        logoUrl: companies.logoUrl,
        size: companies.size,
        sector: companies.sector,
        city: companies.city,
        country: companies.country,
        createdAt: companies.createdAt,
      })
      .from(companies)
      .where(eq(companies.status, 'active'))
      .orderBy(desc(companies.createdAt))
      .limit(50)

    return reply.send({
      success: true,
      data: list,
    })
  })

  // ===========================================================================
  // GET /api/v1/companies/public/:slug — Profil public d'une entreprise
  // ===========================================================================
  app.get('/public/:slug', {
    schema: {
      tags: ['companies'],
      summary: 'Consulter la vitrine publique d\'une entreprise et ses offres',
      params: z.object({ slug: z.string().min(1) }),
    },
  }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const db = getDatabase()

    const [company] = await db
      .select({
        id: companies.id,
        name: companies.name,
        slug: companies.slug,
        description: companies.description,
        website: companies.website,
        logoUrl: companies.logoUrl,
        size: companies.size,
        sector: companies.sector,
        city: companies.city,
        country: companies.country,
        linkedinUrl: companies.linkedinUrl,
        status: companies.status,
        createdAt: companies.createdAt,
      })
      .from(companies)
      .where(eq(companies.slug, slug))
      .limit(1)

    if (!company) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Entreprise introuvable' },
      })
    }

    // Récupération des offres actives de cette entreprise
    const publishedJobs = await db
      .select({
        id: jobs.id,
        title: jobs.title,
        description: jobs.description,
        contractType: jobs.contractType,
        workMode: jobs.workMode,
        city: jobs.city,
        country: jobs.country,
        isRemote: jobs.isRemote,
        salaryMin: jobs.salaryMin,
        salaryMax: jobs.salaryMax,
        salaryCurrency: jobs.salaryCurrency,
        requiredSkills: jobs.requiredSkills,
        publishedAt: jobs.publishedAt,
      })
      .from(jobs)
      .where(and(eq(jobs.companyId, company.id), eq(jobs.status, 'published')))
      .orderBy(desc(jobs.publishedAt))

    return reply.send({
      success: true,
      data: {
        ...company,
        jobs: publishedJobs,
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/companies/public/:slug/contact — Contacter l'entreprise
  // ===========================================================================
  app.post('/public/:slug/contact', {
    schema: {
      tags: ['companies'],
      summary: 'Envoyer une prise de contact professionnelle à une entreprise',
      params: z.object({ slug: z.string().min(1) }),
      body: z.object({
        senderName: z.string().min(2),
        senderEmail: z.string().email(),
        subject: z.string().min(3),
        message: z.string().min(10).max(3000),
      }),
    },
  }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const { senderName, senderEmail, subject, message } = request.body as {
      senderName: string
      senderEmail: string
      subject: string
      message: string
    }
    const db = getDatabase()

    const [company] = await db
      .select({ id: companies.id, name: companies.name })
      .from(companies)
      .where(eq(companies.slug, slug))
      .limit(1)

    if (!company) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Entreprise introuvable' },
      })
    }

    // Trouver les administrateurs et recruteurs de l'entreprise
    const members = await db
      .select({ userId: companyMembers.userId })
      .from(companyMembers)
      .where(eq(companyMembers.companyId, company.id))

    // Notifier chaque membre
    for (const member of members) {
      await db.insert(notifications).values({
        userId: member.userId,
        type: 'contact_request',
        title: `Nouveau message pour ${company.name} : ${subject}`,
        body: `De: ${senderName} (${senderEmail})\n\n${message}`,
        channel: 'in_app',
        data: { senderName, senderEmail, subject, message, companyId: company.id },
      })
    }

    companyLogger.info(
      { slug, senderEmail, membersNotified: members.length },
      'Prise de contact entreprise enregistrée'
    )

    return reply.send({
      success: true,
      message: 'Votre message a été transmis avec succès aux responsables de recrutement de l\'entreprise.',
    })
  })
}

