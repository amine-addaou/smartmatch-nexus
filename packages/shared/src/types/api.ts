// ==============================================================================
// SmartMatch Nexus — Types API partagés (réponses normalisées)
// ==============================================================================

// ==============================================================================
// Réponse API normalisée
// ==============================================================================

export type ApiSuccess<T> = {
  success: true
  data: T
  meta?: Record<string, unknown>
}

export type ApiError = {
  success: false
  error: {
    code: string
    message: string
    details?: Record<string, string[]>
  }
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError

export type PaginatedResponse<T> = ApiSuccess<{
  items: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
    hasNext: boolean
    hasPrev: boolean
  }
}>

// ==============================================================================
// Types des entités exposées par l'API
// ==============================================================================

export type UserPublic = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  role: string
  subscriptionPlan: string
  subscriptionStatus: string
  emailVerified: boolean
  createdAt: string
}

export type CandidateProfilePublic = {
  id: string
  userId: string
  headline: string | null
  summary: string | null
  ghostModeEnabled: boolean
  availability: string | null
  experienceLevel: string | null
  profileCompleteness: number
  desiredContracts: string[] | null
  desiredWorkModes: string[] | null
  desiredSalaryMin: number | null
  desiredSalaryMax: number | null
  willingToRelocate: boolean
  remoteOnly: boolean
  currentCity: string | null
  currentCountry: string | null
  skills: SkillItem[]
  updatedAt: string
}

// Vue anonymisée pour les recruteurs non autorisés
// Les données d'identité sont EXCLUES de la réponse API, pas seulement masquées
export type CandidateProfileAnonymized = {
  id: string
  headline: string | null
  summary: string | null
  experienceLevel: string | null
  availability: string | null
  desiredContracts: string[] | null
  desiredWorkModes: string[] | null
  skills: SkillItem[]
  matchScore?: MatchScore
}

export type SkillItem = {
  id: string
  name: string
  level: string | null
  yearsOfExperience: number | null
  isHighlighted: boolean
}

export type JobPublic = {
  id: string
  title: string
  companyName: string | null
  city: string | null
  country: string | null
  isRemote: boolean
  contractType: string | null
  workMode: string | null
  experienceLevel: string | null
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string | null
  description: string
  requiredSkills: JobSkillPublic[]
  niceToHaveSkills: JobSkillPublic[]
  source: string
  externalUrl: string | null
  sourceLabel: string | null
  publishedAt: string | null
  lastVerifiedAt: string | null
  status: string
  createdAt: string
}

export type JobSkillPublic = {
  name: string
  level: string | null
  yearsRequired: number | null
  isMandatory: boolean
}

export type MatchScore = {
  overall: number          // 0-100
  matchingSkills: string[]
  missingSkills: string[]
  satisfiedRequirements: string[]
  unsatisfiedRequirements: string[]
  unverifiedRequirements: string[]
  mobilityCompatible: boolean | null
  algorithmVersion: string
  computedAt: string
  // Avertissement explicite : ce score est une aide à la décision
  disclaimer: string
}

export type NotificationItem = {
  id: string
  type: string
  title: string
  body: string
  readAt: string | null
  createdAt: string
  data: Record<string, unknown> | null
}

// ==============================================================================
// Feature flags (synchronisés avec le backend)
// ==============================================================================

export type FeatureFlags = {
  voicePrequalification: boolean
  mapQvt: boolean
  mcp: boolean
  whatsapp: boolean
  payment: boolean
  telegram: boolean
  oauthGoogle: boolean
  oauthGithub: boolean
}

// ==============================================================================
// Codes d'erreur standards
// ==============================================================================

export const ErrorCodes = {
  // Auth
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',

  // Validation
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_TOKEN: 'INVALID_TOKEN',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',

  // Ressources
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  ALREADY_EXISTS: 'ALREADY_EXISTS',

  // Limites
  RATE_LIMITED: 'RATE_LIMITED',
  QUOTA_EXCEEDED: 'QUOTA_EXCEEDED',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  INVALID_FILE_TYPE: 'INVALID_FILE_TYPE',

  // Services externes
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  INTEGRATION_NOT_CONFIGURED: 'INTEGRATION_NOT_CONFIGURED',
  INTEGRATION_ERROR: 'INTEGRATION_ERROR',

  // Paiements
  PAYMENT_NOT_CONFIGURED: 'PAYMENT_NOT_CONFIGURED',

  // Système
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes]
