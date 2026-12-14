// ==============================================================================
// SmartMatch Nexus — Schéma des entreprises, recruteurs et offres
// ==============================================================================

import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  integer,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { vector } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { users } from './users'
import {
  contractTypeEnum,
  workModeEnum,
  experienceLevelEnum,
  candidateProfiles,
} from './candidates'

// ==============================================================================
// Enums entreprises et offres
// ==============================================================================

export const companySizeEnum = pgEnum('company_size', [
  'startup',     // 1-10
  'small',       // 11-50
  'medium',      // 51-200
  'large',       // 201-1000
  'enterprise',  // 1000+
])

export const companyStatusEnum = pgEnum('company_status', [
  'pending_verification',
  'active',
  'suspended',
])

export const memberRoleEnum = pgEnum('member_role', [
  'company_admin',
  'recruiter',
  'viewer',
])

export const jobStatusEnum = pgEnum('job_status', [
  'draft',
  'published',
  'paused',
  'closed',
  'archived',
  'expired',
])

export const jobSourceEnum = pgEnum('job_source', [
  'platform',    // Créée directement sur SmartMatch Nexus
  'rss',         // Importée depuis un flux RSS
  'api',         // Importée depuis une API officielle
])

export const matchStatusEnum = pgEnum('match_status', [
  'new',
  'viewed_by_candidate',
  'accepted_by_candidate',
  'declined_by_candidate',
  'contact_requested',
  'contact_accepted',
  'contact_declined',
  'application_sent',
  'expired',
])

export const applicationStatusEnum = pgEnum('application_status', [
  'draft',
  'sent',
  'viewed',
  'shortlisted',
  'rejected',
  'interview_scheduled',
  'offer_made',
  'hired',
  'withdrawn',
])

// ==============================================================================
// Table companies
// ==============================================================================

export const companies = pgTable(
  'companies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 200 }).notNull(),
    slug: varchar('slug', { length: 200 }).notNull(),
    description: text('description'),
    website: varchar('website', { length: 500 }),
    logoUrl: text('logo_url'),
    size: companySizeEnum('size'),
    sector: varchar('sector', { length: 200 }),
    city: varchar('city', { length: 100 }),
    country: varchar('country', { length: 100 }),
    linkedinUrl: varchar('linkedin_url', { length: 500 }),

    status: companyStatusEnum('status').notNull().default('pending_verification'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verifiedByUserId: uuid('verified_by_user_id').references(() => users.id),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => ({
    slugIdx: uniqueIndex('companies_slug_unique_idx').on(table.slug),
    statusIdx: index('companies_status_idx').on(table.status),
  })
)

// ==============================================================================
// Table recruiter_profiles
// ==============================================================================

export const recruiterProfiles = pgTable(
  'recruiter_profiles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    companyId: uuid('company_id').references(() => companies.id),
    jobTitle: varchar('job_title', { length: 200 }),
    bio: text('bio'),
    phoneNumber: varchar('phone_number', { length: 30 }),
    profileCompleteness: integer('profile_completeness').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userIdIdx: uniqueIndex('recruiter_profiles_user_id_idx').on(table.userId),
    companyIdIdx: index('recruiter_profiles_company_id_idx').on(table.companyId),
  })
)

// ==============================================================================
// Table company_members — Membres d'une entreprise
// ==============================================================================

export const companyMembers = pgTable(
  'company_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: memberRoleEnum('role').notNull().default('recruiter'),
    invitedAt: timestamp('invited_at', { withTimezone: true }),
    joinedAt: timestamp('joined_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    uniqueMemberIdx: uniqueIndex('company_members_unique_idx').on(
      table.companyId,
      table.userId
    ),
    companyIdx: index('company_members_company_idx').on(table.companyId),
    userIdx: index('company_members_user_idx').on(table.userId),
  })
)

// ==============================================================================
// Table jobs — Offres d'emploi
// ==============================================================================

export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    // Source
    source: jobSourceEnum('source').notNull().default('platform'),
    externalId: varchar('external_id', { length: 500 }),   // ID dans la source externe
    externalUrl: text('external_url'),                      // URL d'origine
    sourceLabel: varchar('source_label', { length: 100 }), // Ex: "Indeed", "LinkedIn"
    collectedAt: timestamp('collected_at', { withTimezone: true }),
    lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }),

    // Entreprise (si connue)
    companyId: uuid('company_id').references(() => companies.id),
    companyName: varchar('company_name', { length: 200 }),  // Dénormalisé pour les offres externes

    // Créé par (pour les offres de la plateforme)
    createdByUserId: uuid('created_by_user_id').references(() => users.id),

    // Contenu de l'offre
    title: varchar('title', { length: 300 }).notNull(),
    description: text('description').notNull(),
    requirements: text('requirements'),
    niceToHave: text('nice_to_have'),

    // Compétences requises et souhaitées
    requiredSkills: jsonb('required_skills').$type<JobSkill[]>(),
    niceToHaveSkills: jsonb('nice_to_have_skills').$type<JobSkill[]>(),

    // Conditions
    contractType: contractTypeEnum('contract_type'),
    workMode: workModeEnum('work_mode'),
    experienceLevel: experienceLevelEnum('experience_level'),
    salaryMin: integer('salary_min'),
    salaryMax: integer('salary_max'),
    salaryCurrency: varchar('salary_currency', { length: 10 }).default('MAD'),

    // Localisation
    city: varchar('city', { length: 100 }),
    country: varchar('country', { length: 100 }),
    isRemote: boolean('is_remote').notNull().default(false),

    // Langues requises
    requiredLanguages: jsonb('required_languages').$type<
      Array<{ code: string; name: string; level: string }>
    >(),

    // Statut
    status: jobStatusEnum('status').notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    closingDate: timestamp('closing_date', { withTimezone: true }),

    // Embedding pour la recherche sémantique
    jobEmbedding: vector('job_embedding', { dimensions: 768 }),
    embeddingModel: varchar('embedding_model', { length: 100 }),
    embeddingComputedAt: timestamp('embedding_computed_at', {
      withTimezone: true,
    }),

    // Statistiques (calculées, pas inventées)
    viewCount: integer('view_count').notNull().default(0),
    applicationCount: integer('application_count').notNull().default(0),
    matchCount: integer('match_count').notNull().default(0),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => ({
    // Index pour éviter les doublons d'offres externes
    externalIdx: uniqueIndex('jobs_external_unique_idx')
      .on(table.source, table.externalId)
      .where(sql`${table.externalId} IS NOT NULL`),
    statusIdx: index('jobs_status_idx').on(table.status),
    companyIdIdx: index('jobs_company_id_idx').on(table.companyId),
    publishedAtIdx: index('jobs_published_at_idx').on(table.publishedAt),
    embeddingIdx: index('jobs_embedding_idx').using(
      'hnsw',
      table.jobEmbedding.op('vector_cosine_ops')
    ),
    // Recherche plein texte PostgreSQL
    titleFtsIdx: index('jobs_title_fts_idx').using(
      'gin',
      sql`to_tsvector('french', ${table.title})`
    ),
  })
)

export interface JobSkill {
  name: string
  level?: 'beginner' | 'intermediate' | 'advanced' | 'expert'
  yearsRequired?: number
  isMandatory: boolean
}

// ==============================================================================
// Table job_matches — Résultats de matching
// ==============================================================================

export const jobMatches = pgTable(
  'job_matches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    candidateProfileId: uuid('candidate_profile_id')
      .notNull()
      .references(() => candidateProfiles.id, { onDelete: 'cascade' }),

    // Score et explications
    overallScore: integer('overall_score').notNull(),  // 0-100
    semanticScore: integer('semantic_score'),           // Score pgvector uniquement
    criteriaScore: integer('criteria_score'),           // Score filtres métier

    // Explications structurées et traçables
    matchingSkills: jsonb('matching_skills').$type<string[]>(),
    missingSkills: jsonb('missing_skills').$type<string[]>(),
    satisfiedRequirements: jsonb('satisfied_requirements').$type<string[]>(),
    unsatisfiedRequirements: jsonb('unsatisfied_requirements').$type<string[]>(),
    unverifiedRequirements: jsonb('unverified_requirements').$type<string[]>(),
    mobilityCompatible: boolean('mobility_compatible'),

    // Traçabilité algorithmique
    algorithmVersion: varchar('algorithm_version', { length: 50 }).notNull(),
    computedAt: timestamp('computed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),

    // Cycle de vie du match
    status: matchStatusEnum('status').notNull().default('new'),
    candidateDecidedAt: timestamp('candidate_decided_at', {
      withTimezone: true,
    }),
    contactRequestedAt: timestamp('contact_requested_at', {
      withTimezone: true,
    }),
    contactRespondedAt: timestamp('contact_responded_at', {
      withTimezone: true,
    }),

    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    uniqueMatchIdx: uniqueIndex('job_matches_unique_idx').on(
      table.jobId,
      table.candidateProfileId
    ),
    jobIdx: index('job_matches_job_idx').on(table.jobId),
    candidateIdx: index('job_matches_candidate_idx').on(
      table.candidateProfileId
    ),
    statusIdx: index('job_matches_status_idx').on(table.status),
    scoreIdx: index('job_matches_score_idx').on(table.overallScore),
  })
)

// ==============================================================================
// Table applications — Candidatures
// ==============================================================================

export const applications = pgTable(
  'applications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id),
    candidateProfileId: uuid('candidate_profile_id')
      .notNull()
      .references(() => candidateProfiles.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    matchId: uuid('match_id').references(() => jobMatches.id),

    // Document utilisé pour cette candidature (approuvé par le candidat)
    documentId: uuid('document_id'),
    generatedDocumentId: uuid('generated_document_id'),

    // Lettre de motivation
    coverLetter: text('cover_letter'),

    // Statut — transitions validées côté serveur
    status: applicationStatusEnum('status').notNull().default('draft'),

    // Confirmation explicite du candidat avant envoi
    candidateConfirmedAt: timestamp('candidate_confirmed_at', {
      withTimezone: true,
    }),

    // Transmission réelle (pas simulée)
    sentAt: timestamp('sent_at', { withTimezone: true }),
    sentVia: varchar('sent_via', { length: 100 }),
    transmissionConfirmed: boolean('transmission_confirmed')
      .notNull()
      .default(false),
    transmissionError: text('transmission_error'),

    // Réponse du recruteur
    recruiterNotes: text('recruiter_notes'),
    statusChangedAt: timestamp('status_changed_at', { withTimezone: true }),
    statusChangedByUserId: uuid('status_changed_by_user_id').references(
      () => users.id
    ),

    // Idempotence — empêche les doubles envois
    idempotencyKey: varchar('idempotency_key', { length: 100 }).notNull(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    idempotencyIdx: uniqueIndex('applications_idempotency_idx').on(
      table.idempotencyKey
    ),
    candidateJobIdx: uniqueIndex('applications_candidate_job_idx').on(
      table.candidateProfileId,
      table.jobId
    ),
    jobIdx: index('applications_job_idx').on(table.jobId),
    candidateIdx: index('applications_candidate_idx').on(
      table.candidateProfileId
    ),
    statusIdx: index('applications_status_idx').on(table.status),
  })
)
