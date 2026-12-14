// ==============================================================================
// SmartMatch Nexus — Fournisseur Groq (quota gratuit disponible)
// Documentation: https://console.groq.com
// ==============================================================================

import type {
  AIProvider,
  AICompletionOptions,
  AICompletionResult,
  AIQuotaStatus,
} from '../types.js'
import {
  AIProviderError,
  AINotConfiguredError,
  AIQuotaExceededError,
} from '../types.js'

export class GroqProvider implements AIProvider {
  readonly name = 'groq'
  readonly model: string
  private readonly apiKey: string | undefined
  private requestsThisHour = 0
  private requestsToday = 0
  private lastResetHour = new Date().getHours()
  private lastResetDay = new Date().getDate()

  // Quotas Groq gratuits (vérifiés en octobre 2024)
  // Ces valeurs peuvent changer — vérifiez console.groq.com
  private readonly HOURLY_LIMIT = 30
  private readonly DAILY_LIMIT = 1000

  constructor() {
    this.apiKey = process.env['GROQ_API_KEY']
    this.model = process.env['AI_MODEL'] ?? 'llama-3.1-70b-versatile'
  }

  async isAvailable(): Promise<boolean> {
    if (!this.apiKey) return false
    // Vérification rapide sans appel API
    return this.requestsToday < this.DAILY_LIMIT
  }

  private resetCountersIfNeeded(): void {
    const now = new Date()
    if (now.getHours() !== this.lastResetHour) {
      this.requestsThisHour = 0
      this.lastResetHour = now.getHours()
    }
    if (now.getDate() !== this.lastResetDay) {
      this.requestsToday = 0
      this.lastResetDay = now.getDate()
    }
  }

  getQuotaStatus(): AIQuotaStatus {
    this.resetCountersIfNeeded()
    const nextHour = new Date()
    nextHour.setHours(nextHour.getHours() + 1, 0, 0, 0)

    return {
      provider: this.name,
      model: this.model,
      dailyRequestsUsed: this.requestsToday,
      dailyRequestsLimit: this.DAILY_LIMIT,
      hourlyRequestsUsed: this.requestsThisHour,
      hourlyRequestsLimit: this.HOURLY_LIMIT,
      isAvailable: !!this.apiKey && this.requestsToday < this.DAILY_LIMIT,
      resetAt: nextHour,
    }
  }

  async complete(options: AICompletionOptions): Promise<AICompletionResult> {
    if (!this.apiKey) {
      throw new AINotConfiguredError('groq')
    }

    this.resetCountersIfNeeded()

    if (this.requestsThisHour >= this.HOURLY_LIMIT) {
      const resetAt = new Date()
      resetAt.setHours(resetAt.getHours() + 1, 0, 0, 0)
      throw new AIQuotaExceededError('groq', resetAt)
    }

    const startTime = Date.now()

    const body: Record<string, unknown> = {
      model: this.model,
      messages: options.messages,
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 4096,
    }

    if (options.responseFormat === 'json') {
      body['response_format'] = { type: 'json_object' }
    }

    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60000),
      })

      if (response.status === 429) {
        throw new AIQuotaExceededError('groq')
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({})) as { error?: { message?: string } }
        throw new AIProviderError(
          `Groq API erreur ${response.status}: ${errorData.error?.message ?? 'Erreur inconnue'}`,
          'groq'
        )
      }

      const data = await response.json() as {
        choices: Array<{ message: { content: string } }>
        usage?: { total_tokens: number }
      }

      this.requestsThisHour++
      this.requestsToday++

      const content = data.choices[0]?.message.content
      if (!content) {
        throw new AIProviderError('Réponse vide de Groq', 'groq')
      }

      return {
        content,
        provider: this.name,
        model: this.model,
        tokensUsed: data.usage?.total_tokens ?? null,
        latencyMs: Date.now() - startTime,
      }
    } catch (err) {
      if (err instanceof AIProviderError || err instanceof AIQuotaExceededError) {
        throw err
      }
      throw new AIProviderError(
        `Erreur Groq : ${err instanceof Error ? err.message : 'Erreur inconnue'}`,
        'groq',
        err instanceof Error ? err : undefined
      )
    }
  }
}
