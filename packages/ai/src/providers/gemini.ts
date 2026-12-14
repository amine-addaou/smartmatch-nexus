// ==============================================================================
// SmartMatch Nexus — Fournisseur IA Google Gemini (Offre gratuite & Fallback)
// ==============================================================================

import { GoogleGenerativeAI } from '@google/generative-ai'
import pino from 'pino'
import type {
  AIProvider,
  AICompletionOptions,
  AICompletionResult,
  AIQuotaStatus,
  EmbeddingProvider,
  AIEmbeddingOptions,
  AIEmbeddingResult,
} from '../types.js'
import {
  AIProviderError,
  AIQuotaExceededError,
  AINotConfiguredError,
} from '../types.js'

const logger = pino({ name: 'gemini-provider' })

export interface GeminiConfig {
  apiKey?: string | undefined
  model?: string | undefined
  dailyLimit?: number | undefined
  hourlyLimit?: number | undefined
  timeoutMs?: number | undefined
}

/**
 * Fournisseur IA basé sur Google Gemini (@google/generative-ai)
 * Utilise le tier gratuit (gemini-2.0-flash / gemini-1.5-flash) sans jamais logger de clé API.
 */
export class GeminiProvider implements AIProvider {
  readonly name = 'gemini'
  readonly model: string

  private readonly apiKey: string | undefined
  private readonly dailyLimit: number
  private readonly hourlyLimit: number
  private readonly timeoutMs: number
  private client: GoogleGenerativeAI | null = null

  private dailyRequests = 0
  private hourlyRequests = 0
  private lastDayReset = new Date()
  private lastHourReset = new Date()

  constructor(config?: GeminiConfig) {
    this.apiKey = config?.apiKey || process.env['GEMINI_API_KEY']
    this.model = config?.model || process.env['GEMINI_MODEL'] || 'gemini-3.5-flash-lite'
    // Marges de sécurité conservatrices pour le tier gratuit Gemini
    this.dailyLimit = config?.dailyLimit ?? 1400
    this.hourlyLimit = config?.hourlyLimit ?? 600
    this.timeoutMs = config?.timeoutMs ?? 25000
  }

  private getClient(): GoogleGenerativeAI {
    if (!this.apiKey) {
      throw new AINotConfiguredError('gemini')
    }
    if (!this.client) {
      this.client = new GoogleGenerativeAI(this.apiKey)
    }
    return this.client
  }

  private checkAndResetQuotas(): void {
    const now = new Date()
    if (now.getTime() - this.lastDayReset.getTime() > 24 * 60 * 60 * 1000) {
      this.dailyRequests = 0
      this.lastDayReset = now
    }
    if (now.getTime() - this.lastHourReset.getTime() > 60 * 60 * 1000) {
      this.hourlyRequests = 0
      this.lastHourReset = now
    }
    if (this.dailyRequests >= this.dailyLimit) {
      throw new AIQuotaExceededError('gemini', new Date(this.lastDayReset.getTime() + 86400000))
    }
    if (this.hourlyRequests >= this.hourlyLimit) {
      throw new AIQuotaExceededError('gemini', new Date(this.lastHourReset.getTime() + 3600000))
    }
  }

  async complete(options: AICompletionOptions): Promise<AICompletionResult> {
    this.checkAndResetQuotas()
    const startTime = Date.now()

    const client = this.getClient()
    const systemParts = options.messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n')

    const conversation = options.messages
      .filter((m) => m.role !== 'system')
      .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'Utilisateur'}: ${m.content}`)
      .join('\n\n')

    const genModel = client.getGenerativeModel({
      model: this.model,
      ...(systemParts ? { systemInstruction: systemParts } : {}),
      generationConfig: {
        temperature: options.temperature ?? 0.3,
        maxOutputTokens: options.maxTokens ?? 2048,
        ...(options.responseFormat === 'json' ? { responseMimeType: 'application/json' } : {}),
      },
    })

    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new AIProviderError(`Timeout Gemini après ${this.timeoutMs}ms`, 'gemini'))
        }, this.timeoutMs)
      })

      const result = await Promise.race([
        genModel.generateContent(conversation || 'Réponds brièvement.'),
        timeoutPromise,
      ])

      const text = result.response.text()
      const latencyMs = Date.now() - startTime
      this.dailyRequests++
      this.hourlyRequests++

      logger.debug({ model: this.model, latencyMs }, 'Complétion Gemini réussie')

      return {
        content: text,
        provider: 'gemini',
        model: this.model,
        tokensUsed: result.response.usageMetadata?.totalTokenCount ?? null,
        latencyMs,
      }
    } catch (err: any) {
      if (err?.status === 429 || String(err?.message || '').includes('429')) {
        throw new AIQuotaExceededError('gemini', new Date(Date.now() + 60000))
      }
      if (err instanceof AIProviderError || err instanceof AINotConfiguredError || err instanceof AIQuotaExceededError) {
        throw err
      }
      throw new AIProviderError(`Erreur Gemini : ${err?.message || 'inconnue'}`, 'gemini', err)
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  async isAvailable(): Promise<boolean> {
    return Boolean(this.apiKey && this.apiKey.length > 10)
  }

  getQuotaStatus(): AIQuotaStatus {
    return {
      provider: 'gemini',
      model: this.model,
      dailyRequestsUsed: this.dailyRequests,
      dailyRequestsLimit: this.dailyLimit,
      hourlyRequestsUsed: this.hourlyRequests,
      hourlyRequestsLimit: this.hourlyLimit,
      isAvailable: Boolean(this.apiKey) && this.dailyRequests < this.dailyLimit && this.hourlyRequests < this.hourlyLimit,
      resetAt: new Date(this.lastDayReset.getTime() + 86400000),
    }
  }
}

/**
 * Fournisseur d'embeddings basé sur Google Gemini (gemini-embedding-001, 768 dimensions)
 * Permet des embeddings vectoriels pgvector sans installation locale d'Ollama.
 */
export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'gemini-embedding'
  readonly model = 'gemini-embedding-001'
  readonly dimension = 768

  private readonly apiKey: string | undefined

  constructor(apiKey?: string) {
    this.apiKey = apiKey || process.env['GEMINI_API_KEY']
  }

  async isAvailable(): Promise<boolean> {
    return Boolean(this.apiKey && this.apiKey.length > 10)
  }

  async embed(options: AIEmbeddingOptions): Promise<AIEmbeddingResult> {
    if (!this.apiKey) {
      throw new AINotConfiguredError('gemini-embedding')
    }
    const startTime = Date.now()
    const texts = Array.isArray(options.text) ? options.text : [options.text]
    const embeddings: number[][] = []

    for (const content of texts) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:embedContent?key=${encodeURIComponent(this.apiKey)}`
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: `models/${this.model}`,
          content: { parts: [{ text: content.slice(0, 8000) }] },
          outputDimensionality: this.dimension,
        }),
        signal: AbortSignal.timeout(15000),
      })

      if (!res.ok) {
        const errBody = await res.text().catch(() => '')
        throw new AIProviderError(`Erreur Gemini Embedding HTTP ${res.status}: ${errBody.slice(0, 120)}`, 'gemini-embedding')
      }

      const json = (await res.json()) as { embedding?: { values?: number[] } }
      const values = json.embedding?.values
      if (!Array.isArray(values) || values.length === 0) {
        throw new AIProviderError('Réponse Gemini Embedding vide', 'gemini-embedding')
      }
      embeddings.push(values)
    }

    return {
      embeddings,
      provider: this.name,
      model: this.model,
      dimension: embeddings[0]?.length ?? this.dimension,
      latencyMs: Date.now() - startTime,
    }
  }
}
