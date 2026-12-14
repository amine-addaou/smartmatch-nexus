// ==============================================================================
// SmartMatch Nexus — Fournisseur Ollama (local, gratuit, prioritaire)
// ==============================================================================

import type {
  AIProvider,
  AICompletionOptions,
  AICompletionResult,
  AIQuotaStatus,
  EmbeddingProvider,
  AIEmbeddingOptions,
  AIEmbeddingResult,
} from '../types.js'
import { AIProviderError, AINotConfiguredError } from '../types.js'

export class OllamaProvider implements AIProvider {
  readonly name = 'ollama'
  readonly model: string
  private readonly baseUrl: string

  constructor(model?: string) {
    this.baseUrl = process.env['OLLAMA_BASE_URL'] ?? 'http://localhost:11434'
    this.model = model ?? process.env['AI_MODEL'] ?? 'llama3.2'
  }

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(3000),
      })
      return res.ok
    } catch {
      return false
    }
  }

  getQuotaStatus(): AIQuotaStatus {
    // Ollama est local — aucune limitation de quota imposée par un tiers
    return {
      provider: this.name,
      model: this.model,
      dailyRequestsUsed: 0,
      dailyRequestsLimit: Infinity,
      hourlyRequestsUsed: 0,
      hourlyRequestsLimit: Infinity,
      isAvailable: true,
    }
  }

  async complete(options: AICompletionOptions): Promise<AICompletionResult> {
    if (!(await this.isAvailable())) {
      throw new AINotConfiguredError('ollama')
    }

    const startTime = Date.now()

    const systemMessage = options.messages.find((m) => m.role === 'system')
    const userMessages = options.messages.filter((m) => m.role !== 'system')

    const body: Record<string, unknown> = {
      model: this.model,
      messages: options.messages,
      stream: false,
      options: {
        temperature: options.temperature ?? 0.3,
        num_predict: options.maxTokens ?? 4096,
      },
    }

    if (options.responseFormat === 'json') {
      body['format'] = 'json'
    }

    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120000),  // 2 minutes max
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new AIProviderError(
          `Ollama a retourné une erreur : ${response.status} ${errorText}`,
          'ollama'
        )
      }

      const data = await response.json() as {
        message: { content: string }
        prompt_eval_count?: number
        eval_count?: number
      }

      return {
        content: data.message.content,
        provider: this.name,
        model: this.model,
        tokensUsed: (data.prompt_eval_count ?? 0) + (data.eval_count ?? 0),
        latencyMs: Date.now() - startTime,
      }
    } catch (err) {
      if (err instanceof AIProviderError) throw err
      throw new AIProviderError(
        `Erreur de communication avec Ollama : ${err instanceof Error ? err.message : 'Erreur inconnue'}`,
        'ollama',
        err instanceof Error ? err : undefined
      )
    }
  }
}

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'ollama'
  readonly model: string
  readonly dimension: number
  private readonly baseUrl: string

  constructor(model?: string, dimension?: number) {
    this.baseUrl = process.env['OLLAMA_BASE_URL'] ?? 'http://localhost:11434'
    this.model = model ?? process.env['AI_EMBEDDING_MODEL'] ?? 'nomic-embed-text'
    this.dimension = dimension ?? Number(process.env['AI_EMBEDDING_DIMENSION'] ?? 768)
  }

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(3000),
      })
      return res.ok
    } catch {
      return false
    }
  }

  async embed(options: AIEmbeddingOptions): Promise<AIEmbeddingResult> {
    if (!(await this.isAvailable())) {
      throw new AINotConfiguredError('ollama-embedding')
    }

    const startTime = Date.now()
    const inputs = Array.isArray(options.text) ? options.text : [options.text]

    try {
      const embeddings: number[][] = []

      for (const text of inputs) {
        const response = await fetch(`${this.baseUrl}/api/embed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: this.model, input: text }),
          signal: AbortSignal.timeout(30000),
        })

        if (!response.ok) {
          throw new AIProviderError(
            `Ollama embed erreur: ${response.status}`,
            'ollama'
          )
        }

        const data = await response.json() as { embeddings: number[][] }
        if (data.embeddings[0]) embeddings.push(data.embeddings[0])
      }

      return {
        embeddings,
        provider: this.name,
        model: this.model,
        dimension: embeddings[0]?.length ?? this.dimension,
        latencyMs: Date.now() - startTime,
      }
    } catch (err) {
      if (err instanceof AIProviderError) throw err
      throw new AIProviderError(
        `Erreur embedding Ollama : ${err instanceof Error ? err.message : 'Erreur inconnue'}`,
        'ollama',
        err instanceof Error ? err : undefined
      )
    }
  }
}
