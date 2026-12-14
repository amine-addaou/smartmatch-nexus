// ==============================================================================
// SmartMatch Nexus — Interface de la couche d'abstraction IA
// ==============================================================================

export interface AIMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface AICompletionOptions {
  messages: AIMessage[]
  temperature?: number
  maxTokens?: number
  responseFormat?: 'text' | 'json'
}

export interface AICompletionResult {
  content: string
  provider: string
  model: string
  tokensUsed: number | null
  latencyMs: number
}

export interface AIEmbeddingOptions {
  text: string | string[]
}

export interface AIEmbeddingResult {
  embeddings: number[][]
  provider: string
  model: string
  dimension: number
  latencyMs: number
}

export interface AIQuotaStatus {
  provider: string
  model: string
  dailyRequestsUsed: number
  dailyRequestsLimit: number
  hourlyRequestsUsed: number
  hourlyRequestsLimit: number
  isAvailable: boolean
  resetAt?: Date
}

/**
 * Interface que tous les fournisseurs IA doivent implémenter
 */
export interface AIProvider {
  readonly name: string
  readonly model: string

  /**
   * Génère une complétion de texte
   * @throws {AIQuotaExceededError} si le quota est dépassé
   * @throws {AIProviderError} si le fournisseur est indisponible
   */
  complete(options: AICompletionOptions): Promise<AICompletionResult>

  /**
   * Vérifie si le fournisseur est disponible et configuré
   */
  isAvailable(): Promise<boolean>

  /**
   * Retourne le statut du quota actuel
   */
  getQuotaStatus(): AIQuotaStatus
}

/**
 * Interface pour les fournisseurs d'embeddings
 */
export interface EmbeddingProvider {
  readonly name: string
  readonly model: string
  readonly dimension: number

  /**
   * Calcule les embeddings pour un ou plusieurs textes
   * @throws {AIQuotaExceededError} si le quota est dépassé
   */
  embed(options: AIEmbeddingOptions): Promise<AIEmbeddingResult>

  /**
   * Vérifie si le fournisseur est disponible
   */
  isAvailable(): Promise<boolean>
}

// ==============================================================================
// Erreurs spécifiques IA
// ==============================================================================

export class AIProviderError extends Error {
  constructor(
    message: string,
    public readonly provider: string,
    public override readonly cause?: Error
  ) {
    super(message)
    this.name = 'AIProviderError'
  }
}

export class AIQuotaExceededError extends Error {
  constructor(
    public readonly provider: string,
    public readonly resetAt?: Date
  ) {
    super(`Quota IA dépassé pour le fournisseur ${provider}`)
    this.name = 'AIQuotaExceededError'
  }
}

export class AINotConfiguredError extends Error {
  constructor(public readonly provider: string) {
    super(
      `Le fournisseur IA "${provider}" n'est pas configuré. ` +
        `Vérifiez votre fichier .env et les variables AI_PROVIDER, AI_MODEL.`
    )
    this.name = 'AINotConfiguredError'
  }
}
