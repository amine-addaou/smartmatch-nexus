// ==============================================================================
// SmartMatch Nexus — Schéma des profils candidats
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
import { users } from './users'

// ==============================================================================
// Enums candidats
// ==============================================================================

export const contractTypeEnum = pgEnum('contract_type', [
  'cdi',
  'cdd',
  'freelance',
  'stage',
  'alternance',
  'interim',
  'consultant',
  'other',
])

export const workModeEnum = pgEnum('work_mode', [
  'on_site',
  'remote',
  'hybrid',
])

export const availabilityEnum = pgEnum('availability', [
  'immediately',
  'one_month',
  'three_months',
  'not_available',
])

export const experienceLevelEnum = pgEnum('experience_level', [
  'junior',      // 0-2 ans
  'mid',         // 2-5 ans
  'senior',      // 5-10 ans
  'expert',      // 10+ ans
  'executive',   // Dirigeant / C-level
])

export const skillLevelEnum = pgEnum('skill_level', [
  'beginner',
  'intermediate',
  'advanced',
  'expert',
])

export const documentStatusEnum = pgEnum('document_status', [
  'uploading',
  'processing',
  'extraction_failed',
  'pending_review',   // En attente de validation par le candidat
  'validated',        // Validé par le candidat
  'archived',
])

// ==============================================================================
// Table candidate_profiles
// ==============================================================================

export const candidateProfiles = pgTable(
  'candidate_profiles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Identité professionnelle
    headline: varchar('headline', { length: 200 }),
    summary: text('summary'),

    // Mode Ghost — masque l'identité aux recruteurs non autorisés
    // Les données ne sont PAS simplement masquées côté client, elles sont
    // exclues de la réponse API pour les recruteurs non autorisés
    ghostModeEnabled: boolean('ghost_mode_enabled').notNull().default(false),

    // Disponibilité
    availability: availabilityEnum('availability'),
    availableFrom: timestamp('available_from', { withTimezone: true }),

    // Expérience globale
    experienceLevel: experienceLevelEnum('experience_level'),
    totalYearsExperience: integer('total_years_experience'),

    // Préférences professionnelles
    desiredContracts: contractTypeEnum('desired_contracts').array(),
    desiredWorkModes: workModeEnum('desired_work_modes').array(),
    desiredSalaryMin: integer('desired_salary_min'),   // en DH/mois
    desiredSalaryMax: integer('desired_salary_max'),
    desiredLocations: jsonb('desired_locations').$type<
      Array<{
        city: string
        country: string
        coordinates?: { lat: number; lng: number }
        radius_km?: number
      }>
    >(),
    willingToRelocate: boolean('willing_to_relocate').notNull().default(false),
    remoteOnly: boolean('remote_only').notNull().default(false),

    // Langues — niveau CECRL
    languages: jsonb('languages').$type<
      Array<{
        code: string     // ISO 639-1 ex: 'fr', 'en', 'ar'
        name: string
        level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'native'
      }>
    >(),

    // Secteurs d'activité souhaités
    desiredSectors: text('desired_sectors').array(),

    // Complétude du profil (calculée côté serveur, pas côté client)
    profileCompleteness: integer('profile_completeness').notNull().default(0),

    // Embedding vectoriel (dimension = modèle configuré, ex: 768 pour nomic-embed-text)
    // Null jusqu'à ce que le premier embedding soit calculé
    profileEmbedding: vector('profile_embedding', { dimensions: 768 }),
    embeddingModel: varchar('embedding_model', { length: 100 }),
    embeddingComputedAt: timestamp('embedding_computed_at', {
      withTimezone: true,
    }),

    // Contact (uniquement visible selon consentement)
    phoneNumber: varchar('phone_number', { length: 30 }),
    linkedinUrl: varchar('linkedin_url', { length: 500 }),
    githubUrl: varchar('github_url', { length: 500 }),
    portfolioUrl: varchar('portfolio_url', { length: 500 }),

    // Localisation actuelle
    currentCity: varchar('current_city', { length: 100 }),
    currentCountry: varchar('current_country', { length: 100 }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userIdIdx: uniqueIndex('candidate_profiles_user_id_idx').on(table.userId),
    ghostModeIdx: index('candidate_profiles_ghost_mode_idx').on(
      table.ghostModeEnabled
    ),
    availabilityIdx: index('candidate_profiles_availability_idx').on(
      table.availability
    ),
    embeddingIdx: index('candidate_profiles_embedding_idx').using(
      'hnsw',
      table.profileEmbedding.op('vector_cosine_ops')
    ),
  })
)

// ==============================================================================
// Table candidate_documents — CV et pièces jointes
// ==============================================================================

export const candidateDocuments = pgTable(
  'candidate_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    candidateProfileId: uuid('candidate_profile_id')
      .notNull()
      .references(() => candidateProfiles.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Fichier
    originalFilename: varchar('original_filename', { length: 255 }).notNull(),
    storagePath: text('storage_path').notNull(),  // Chemin privé dans le stockage
    storageProvider: varchar('storage_provider', { length: 50 }).notNull(),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    fileHash: varchar('file_hash', { length: 64 }),  // SHA-256 pour la déduplication

    // Statut et traitement
    status: documentStatusEnum('status').notNull().default('uploading'),
    isActive: boolean('is_active').notNull().default(false),  // CV principal actif

    // Extraction
    extractedText: text('extracted_text'),  // Texte brut extrait
    extractedData: jsonb('extracted_data').$type<ExtractedCVData>(),  // Données structurées
    extractionErrors: jsonb('extraction_errors').$type<ExtractionError[]>(),
    extractedAt: timestamp('extracted_at', { withTimezone: true }),

    // Validation par le candidat
    validatedAt: timestamp('validated_at', { withTimezone: true }),
    validatedByUserId: uuid('validated_by_user_id')
      .references(() => users.id),  // Toujours le candidat lui-même

    // Traçabilité IA
    aiProviderUsed: varchar('ai_provider_used', { length: 100 }),
    aiModelUsed: varchar('ai_model_used', { length: 100 }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => ({
    candidateProfileIdx: index('candidate_documents_profile_idx').on(
      table.candidateProfileId
    ),
    userIdIdx: index('candidate_documents_user_id_idx').on(table.userId),
    statusIdx: index('candidate_documents_status_idx').on(table.status),
    isActiveIdx: index('candidate_documents_is_active_idx').on(table.isActive),
  })
)

// ==============================================================================
// Types TypeScript pour les données JSON
// ==============================================================================

export interface ExtractedCVData {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  location?: string
  headline?: string
  summary?: string
  skills: ExtractedSkill[]
  hardSkills?: ExtractedSkill[]
  softSkills?: ExtractedSkill[]
  experiences: ExtractedExperience[]
  educations: ExtractedEducation[]
  certifications: ExtractedCertification[]
  languages: ExtractedLanguage[]
  projects: ExtractedProject[]
  links?: {
    github?: string
    linkedin?: string
    portfolio?: string
    personalWebsite?: string
    other?: string[]
  }
  additionalInfo?: {
    drivingLicense?: string
    mobility?: string
    availability?: string
    volunteering?: string[]
    publications?: string[]
    awards?: string[]
  }
  // Chaque champ inclut un indicateur de confiance
  confidence: Record<string, number>  // 0-1
  ambiguousFields: string[]           // Champs nécessitant clarification
}

export interface ExtractedSkill {
  name: string
  category?: 'hard' | 'soft' | 'tool' | 'language'
  level?: string
  yearsOfExperience?: number
  confidence: number
}

export interface ExtractedExperience {
  title: string
  company?: string
  location?: string
  contractType?: string
  startDate?: string   // Format YYYY-MM ou YYYY
  endDate?: string     // Format YYYY-MM, YYYY, ou 'present'
  description?: string
  responsibilities?: string[]
  achievements: string[]
  skills: string[]
  isCurrentPosition: boolean
  dateAmbiguous: boolean
  confidence: number
}

export interface ExtractedEducation {
  degree?: string
  field?: string
  institution?: string
  location?: string
  level?: string
  startYear?: number
  endYear?: number
  grade?: string
  confidence: number
}

export interface ExtractedCertification {
  name: string
  issuer?: string
  issueDate?: string
  expiryDate?: string
  credentialId?: string
  url?: string
  confidence: number
}

export interface ExtractedLanguage {
  name: string
  code?: string
  level?: string
  certification?: string
  confidence: number
}

export interface ExtractedProject {
  name: string
  description?: string
  technologies: string[]
  role?: string
  results?: string
  githubUrl?: string
  demoUrl?: string
  skills?: string[]
  confidence: number
}

export interface ExtractionError {
  field: string
  errorType: 'unreadable' | 'ambiguous' | 'missing' | 'format_error'
  message: string
}

// ==============================================================================
// Table candidate_skills — Compétences validées
// ==============================================================================

export const candidateSkills = pgTable(
  'candidate_skills',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    candidateProfileId: uuid('candidate_profile_id')
      .notNull()
      .references(() => candidateProfiles.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 200 }).notNull(),
    level: skillLevelEnum('level'),
    yearsOfExperience: integer('years_of_experience'),
    isHighlighted: boolean('is_highlighted').notNull().default(false),
    source: varchar('source', { length: 50 }).notNull().default('manual'),
    // 'extracted' | 'manual' | 'validated_by_test'
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    profileSkillIdx: index('candidate_skills_profile_idx').on(
      table.candidateProfileId
    ),
  })
)

// ==============================================================================
// Table candidate_experiences — Expériences professionnelles
// ==============================================================================

export const candidateExperiences = pgTable(
  'candidate_experiences',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    candidateProfileId: uuid('candidate_profile_id')
      .notNull()
      .references(() => candidateProfiles.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 200 }).notNull(),
    company: varchar('company', { length: 200 }),
    location: varchar('location', { length: 200 }),
    startDate: timestamp('start_date', { withTimezone: true }),
    endDate: timestamp('end_date', { withTimezone: true }),
    isCurrentPosition: boolean('is_current_position').notNull().default(false),
    description: text('description'),
    achievements: text('achievements').array(),
    skills: text('skills').array(),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    profileIdx: index('candidate_experiences_profile_idx').on(
      table.candidateProfileId
    ),
  })
)

// ==============================================================================
// Table candidate_educations — Formations
// ==============================================================================

export const candidateEducations = pgTable(
  'candidate_educations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    candidateProfileId: uuid('candidate_profile_id')
      .notNull()
      .references(() => candidateProfiles.id, { onDelete: 'cascade' }),
    degree: varchar('degree', { length: 200 }),
    fieldOfStudy: varchar('field_of_study', { length: 200 }),
    institution: varchar('institution', { length: 200 }),
    startYear: integer('start_year'),
    endYear: integer('end_year'),
    grade: varchar('grade', { length: 100 }),
    description: text('description'),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    profileIdx: index('candidate_educations_profile_idx').on(
      table.candidateProfileId
    ),
  })
)
