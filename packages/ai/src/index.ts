// ==============================================================================
// SmartMatch Nexus — Point d'entrée de la couche IA (@smartmatch/ai)
// Multi-fournisseurs gratuits : Groq, Gemini, Ollama (local), Pollinations (fallback)
// ==============================================================================

import type { AIProvider, EmbeddingProvider, AIEmbeddingOptions, AIEmbeddingResult } from './types.js'
import { GroqProvider } from './providers/groq.js'
import { OllamaProvider, OllamaEmbeddingProvider } from './providers/ollama.js'
import { GeminiProvider, GeminiEmbeddingProvider, type GeminiConfig } from './providers/gemini.js'
import { PollinationsProvider } from './providers/pollinations.js'
import {
  ProviderManager,
  getNexusAIManager,
  type AITaskType,
  type RoutedCompletionOptions,
  type RoutedCompletionResult,
} from './provider-manager.js'
import {
  AIContextManager,
  sanitizeAIContext,
  redactPotentialSecrets,
  type AIAccessRole,
  type AIScopedContext,
} from './context-manager.js'

let cachedCompletionProvider: AIProvider | null = null
let cachedEmbeddingProvider: EmbeddingProvider | null = null

/**
 * Fournisseur composite d'embeddings 768-dim :
 * essaie Ollama local (nomic-embed-text) puis bascule automatiquement vers Gemini Embedding
 * si Ollama n'est pas installé ou démarré.
 */
class HybridEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'hybrid-embedding'
  readonly model = 'nomic-embed-text | gemini-embedding-001'
  readonly dimension = 768

  private readonly ollama = new OllamaEmbeddingProvider()
  private readonly gemini = new GeminiEmbeddingProvider()

  async isAvailable(): Promise<boolean> {
    if (await this.ollama.isAvailable().catch(() => false)) return true
    return this.gemini.isAvailable()
  }

  async embed(options: AIEmbeddingOptions): Promise<AIEmbeddingResult> {
    const preferred = process.env['AI_EMBEDDING_PROVIDER']
    if (preferred === 'gemini' && (await this.gemini.isAvailable())) {
      return this.gemini.embed(options)
    }
    if (await this.ollama.isAvailable().catch(() => false)) {
      try {
        return await this.ollama.embed(options)
      } catch {
        if (await this.gemini.isAvailable()) {
          return this.gemini.embed(options)
        }
        throw new Error('Aucun fournisseur d’embeddings disponible')
      }
    }
    return this.gemini.embed(options)
  }
}

export function getCompletionProvider(): AIProvider {
  if (!cachedCompletionProvider) {
    cachedCompletionProvider = getNexusAIManager().asAIProvider('cv_intelligence')
  }
  return cachedCompletionProvider
}

export function getEmbeddingProvider(): EmbeddingProvider {
  if (!cachedEmbeddingProvider) {
    cachedEmbeddingProvider = new HybridEmbeddingProvider()
  }
  return cachedEmbeddingProvider
}

export function resetProviders(): void {
  cachedCompletionProvider = null
  cachedEmbeddingProvider = null
}

export type { AIProvider, EmbeddingProvider }
export { getCompletionProvider as getAIProvider }
export * from './types.js'

export { GroqProvider } from './providers/groq.js'
export { OllamaProvider, OllamaEmbeddingProvider } from './providers/ollama.js'
export { GeminiProvider, GeminiEmbeddingProvider, type GeminiConfig } from './providers/gemini.js'
export { PollinationsProvider } from './providers/pollinations.js'
export {
  ProviderManager,
  getNexusAIManager,
  type AITaskType,
  type RoutedCompletionOptions,
  type RoutedCompletionResult,
} from './provider-manager.js'
export {
  AIContextManager,
  sanitizeAIContext,
  redactPotentialSecrets,
  type AIAccessRole,
  type AIScopedContext,
} from './context-manager.js'
