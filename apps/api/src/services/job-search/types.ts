// ==============================================================================
// SmartMatch Nexus — Unified Job Search Architecture
// Provider Pattern Types & Contracts
// ==============================================================================

export type JobContractType = 'CDI' | 'CDD' | 'Freelance' | 'Stage' | 'Alternance' | 'Autre'
export type JobWorkMode = 'remote' | 'hybrid' | 'onsite'
export type JobExperienceLevel = 'junior' | 'mid' | 'senior' | 'expert' | 'all'
export type JobSourceType = 'internal' | 'external_api' | 'web_search'

export interface UnifiedJobOffer {
  id: string
  title: string
  company: string
  companyLogo?: string | undefined
  location: string
  country?: string | undefined
  contractType: JobContractType
  workMode: JobWorkMode
  experienceLevel?: JobExperienceLevel | undefined
  description: string
  summary?: string | undefined
  salaryMin?: number | undefined
  salaryMax?: number | undefined
  salaryCurrency?: string | undefined
  skills: string[]
  url: string
  source: string
  sourceType: JobSourceType
  sourceLabel?: string | undefined
  publishedAt: string
  isRemote: boolean
  tags?: string[] | undefined
}

export interface JobSearchParams {
  search?: string | undefined
  location?: string | undefined
  contractType?: string | undefined
  workMode?: string | undefined
  experienceLevel?: string | undefined
  source?: 'all' | 'internal' | 'external' | 'web' | undefined
  page?: number | undefined
  limit?: number | undefined
  profileContext?: {
    headline?: string | undefined
    city?: string | undefined
    country?: string | undefined
    skills?: string[] | undefined
  } | undefined
}

export interface JobSearchProviderResult {
  providerName: string
  jobs: UnifiedJobOffer[]
  totalAvailable?: number
  latencyMs: number
  error?: string
}

export interface JobSearchAggregatedResult {
  jobs: UnifiedJobOffer[]
  total: number
  page: number
  limit: number
  totalPages: number
  providersQueried: string[]
  providersSucceeded: string[]
  executionTimeMs: number
}

export interface JobSearchProvider {
  name: string
  isAvailable(): boolean
  search(params: JobSearchParams): Promise<JobSearchProviderResult>
}

