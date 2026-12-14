// ==============================================================================
// SmartMatch Nexus — Fournisseur IA de secours sans clé (Pollinations Open API)
// Utilisé uniquement en dernier recours gratuit lorsque Groq/Gemini/Ollama échouent
// ==============================================================================

import type {
  AIProvider,
  AICompletionOptions,
  AICompletionResult,
  AIQuotaStatus,
} from '../types.js'
import { AIProviderError } from '../types.js'

export class PollinationsProvider implements AIProvider {
  readonly name = 'pollinations'
  readonly model = 'openai-fast'

  private requests = 0
  private readonly timeoutMs: number

  constructor(timeoutMs = 15000) {
    this.timeoutMs = timeoutMs
  }

  async complete(options: AICompletionOptions): Promise<AICompletionResult> {
    const startTime = Date.now()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)

    try {
      const response = await fetch('https://text.pollinations.ai/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: options.messages,
          model: 'openai',
          seed: 42,
          jsonMode: options.responseFormat === 'json',
        }),
        signal: controller.signal,
      })

      if (!response.ok) {
        throw new AIProviderError(`Pollinations HTTP ${response.status}`, 'pollinations')
      }

      const content = await response.text()
      if (!content || content.trim().length < 2) {
        throw new AIProviderError('Réponse Pollinations vide', 'pollinations')
      }

      this.requests++
      return {
        content,
        provider: 'pollinations',
        model: this.model,
        tokensUsed: null,
        latencyMs: Date.now() - startTime,
      }
    } catch (err: any) {
      if (err instanceof AIProviderError) throw err
      throw new AIProviderError(`Pollinations indisponible : ${err?.message || 'timeout'}`, 'pollinations', err)
    } finally {
      clearTimeout(timer)
    }
  }

  async isAvailable(): Promise<boolean> {
    return true
  }

  getQuotaStatus(): AIQuotaStatus {
    return {
      provider: 'pollinations',
      model: this.model,
      dailyRequestsUsed: this.requests,
      dailyRequestsLimit: 1000,
      hourlyRequestsUsed: this.requests,
      hourlyRequestsLimit: 200,
      isAvailable: true,
    }
  }
}
