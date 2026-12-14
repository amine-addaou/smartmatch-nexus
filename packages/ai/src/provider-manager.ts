// ==============================================================================
// SmartMatch Nexus — Nexus AI Core ProviderManager
// Orchestration centralisée : routage multi-fournisseurs, fallback automatique,
// retries, timeouts, cache TTL et suivi des quotas gratuits sans exposition de clés.
// ==============================================================================

import { createHash } from 'crypto'
import pino from 'pino'
import type {
  AIProvider,
  AICompletionOptions,
  AICompletionResult,
  AIQuotaStatus,
} from './types.js'
import { AIProviderError, AIQuotaExceededError } from './types.js'
import { GroqProvider } from './providers/groq.js'
import { GeminiProvider } from './providers/gemini.js'
import { OllamaProvider } from './providers/ollama.js'
import { PollinationsProvider } from './providers/pollinations.js'
import { redactPotentialSecrets } from './context-manager.js'

const logger = pino({ name: 'nexus-ai-manager' })

export type AITaskType =
  | 'chat'
  | 'cv_intelligence'
  | 'job_intelligence'
  | 'matching_explanation'
  | 'interview_prep'
  | 'career_roadmap'
  | 'recruiter_copilot'
  | 'nl_search'
  | 'automation_summary'

export interface RoutedCompletionOptions extends AICompletionOptions {
  taskType?: AITaskType | undefined
  useCache?: boolean | undefined
  cacheTtlMs?: number | undefined
  preferredProvider?: string | undefined
  maxRetriesPerProvider?: number | undefined
}

export interface RoutedCompletionResult extends AICompletionResult {
  cached: boolean
  fallbackChainUsed: string[]
}

interface CacheEntry {
  result: AICompletionResult
  expiresAt: number
}

export class ProviderManager {
  private readonly providers: Map<string, AIProvider> = new Map()
  private readonly cache: Map<string, CacheEntry> = new Map()
  private readonly maxCacheEntries: number
  private readonly metrics = {
    totalRequests: 0,
    cacheHits: 0,
    fallbacksTriggered: 0,
    failures: 0,
  }

  constructor(providers?: AIProvider[], maxCacheEntries = 200) {
    this.maxCacheEntries = maxCacheEntries
    const list = providers ?? [
      new GroqProvider(),
      new GeminiProvider(),
      new OllamaProvider(),
      new PollinationsProvider(),
    ]
    for (const p of list) {
      this.providers.set(p.name, p)
    }
  }

  /**
   * Ordre optimal selon la variable AI_PROVIDER, la préférence et le type de tâche
   */
  private resolveOrder(taskType?: AITaskType, preferred?: string): string[] {
    const envPreferred = preferred || process.env['AI_PROVIDER']
    // Pour l'analyse structurée longue (CV, roadmap), Gemini Flash & Groq ont des contextes généreux
    const baseOrder =
      taskType === 'cv_intelligence' || taskType === 'job_intelligence' || taskType === 'career_roadmap'
        ? ['gemini', 'groq', 'ollama', 'pollinations']
        : ['groq', 'gemini', 'ollama', 'pollinations']

    const ordered: string[] = []
    if (envPreferred && this.providers.has(envPreferred)) {
      ordered.push(envPreferred)
    }
    for (const name of baseOrder) {
      if (this.providers.has(name) && !ordered.includes(name)) {
        ordered.push(name)
      }
    }
    return ordered
  }

  private computeCacheKey(options: RoutedCompletionOptions): string {
    const payload = JSON.stringify({
      taskType: options.taskType || 'chat',
      messages: options.messages,
      temperature: options.temperature ?? 0.3,
      responseFormat: options.responseFormat ?? 'text',
    })
    return createHash('sha256').update(payload).digest('hex')
  }

  private getFromCache(key: string): AICompletionResult | null {
    const entry = this.cache.get(key)
    if (!entry) return null
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return null
    }
    return entry.result
  }

  private setCache(key: string, result: AICompletionResult, ttlMs: number): void {
    if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value
      if (oldestKey) this.cache.delete(oldestKey)
    }
    this.cache.set(key, {
      result,
      expiresAt: Date.now() + ttlMs,
    })
  }

  async complete(options: RoutedCompletionOptions): Promise<RoutedCompletionResult> {
    this.metrics.totalRequests++

    const useCache = options.useCache ?? (options.responseFormat === 'json' || options.taskType !== 'chat')
    const cacheKey = useCache ? this.computeCacheKey(options) : ''

    if (useCache && cacheKey) {
      const cached = this.getFromCache(cacheKey)
      if (cached) {
        this.metrics.cacheHits++
        return {
          ...cached,
          cached: true,
          fallbackChainUsed: [cached.provider],
        }
      }
    }

    const order = this.resolveOrder(options.taskType, options.preferredProvider)
    const tried: string[] = []
    const errors: string[] = []
    const maxRetries = options.maxRetriesPerProvider ?? 1

    for (let i = 0; i < order.length; i++) {
      const name = order[i]!
      const provider = this.providers.get(name)
      if (!provider) continue

      const available = await provider.isAvailable().catch(() => false)
      if (!available) {
        errors.push(`${name}: non configuré ou hors ligne`)
        continue
      }

      if (i > 0) this.metrics.fallbacksTriggered++
      tried.push(name)

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const callOpts: AICompletionOptions = {
            messages: options.messages,
            ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
            ...(options.maxTokens !== undefined ? { maxTokens: options.maxTokens } : {}),
            ...(options.responseFormat !== undefined ? { responseFormat: options.responseFormat } : {}),
          }
          const result = await provider.complete(callOpts)

          if (useCache && cacheKey) {
            this.setCache(cacheKey, result, options.cacheTtlMs ?? 10 * 60 * 1000)
          }

          return {
            ...result,
            cached: false,
            fallbackChainUsed: tried,
          }
        } catch (err: any) {
          const safeMsg = redactPotentialSecrets(err?.message || 'Erreur inconnue')
          errors.push(`${name}#${attempt + 1}: ${safeMsg}`)

          if (err instanceof AIQuotaExceededError) {
            // Passer immédiatement au fournisseur suivant sans retry inutile
            break
          }
          if (attempt < maxRetries) {
            await new Promise((r) => setTimeout(r, 250 * (attempt + 1)))
          }
        }
      }
    }

    this.metrics.failures++
    logger.warn({ tried, errors }, 'Tous les fournisseurs IA ont échoué')
    throw new AIProviderError(
      `Aucun fournisseur IA n'a pu répondre (${errors.join(' | ')})`,
      tried[tried.length - 1] || 'none'
    )
  }

  async getProvidersHealth(): Promise<{
    providers: Array<{
      name: string
      model: string
      configured: boolean
      quota: AIQuotaStatus
    }>
    metrics: {
      totalRequests: number
      cacheHits: number
      fallbacksTriggered: number
      failures: number
      cacheSize: number
    }
  }> {
    const statuses = await Promise.all(
      Array.from(this.providers.values()).map(async (p) => ({
        name: p.name,
        model: p.model,
        configured: await p.isAvailable().catch(() => false),
        quota: p.getQuotaStatus(),
      }))
    )

    return {
      providers: statuses,
      metrics: {
        ...this.metrics,
        cacheSize: this.cache.size,
      },
    }
  }

  /**
   * Expose un adaptateur compatible AIProvider utilisant tout le routage/fallback du manager
   */
  asAIProvider(taskType: AITaskType = 'chat'): AIProvider {
    const manager = this
    return {
      name: 'nexus-manager',
      model: process.env['AI_MODEL'] || 'multi-provider-free',
      complete: (opts: AICompletionOptions) => manager.complete({ ...opts, taskType }),
      isAvailable: async () => {
        const health = await manager.getProvidersHealth()
        return health.providers.some((p) => p.configured)
      },
      getQuotaStatus: () => ({
        provider: 'nexus-manager',
        model: process.env['AI_MODEL'] || 'multi-provider-free',
        dailyRequestsUsed: manager.metrics.totalRequests,
        dailyRequestsLimit: 5000,
        hourlyRequestsUsed: manager.metrics.totalRequests,
        hourlyRequestsLimit: 500,
        isAvailable: true,
      }),
    }
  }
}

let sharedManager: ProviderManager | null = null

export function getNexusAIManager(): ProviderManager {
  if (!sharedManager) {
    sharedManager = new ProviderManager()
  }
  return sharedManager
}
