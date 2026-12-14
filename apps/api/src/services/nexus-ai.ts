// ==============================================================================
// SmartMatch Nexus — Service applicatif Nexus AI Core
// Point d'accès unique pour l'IA dans l'API Fastify (chat, carrière, recrutement)
// ==============================================================================

import {
  getNexusAIManager,
  AIContextManager,
  sanitizeAIContext,
  type AITaskType,
  type AIScopedContext,
  type AIMessage,
} from '@smartmatch/ai'
import { logger } from '../lib/logger.js'

const aiServiceLogger = logger.child({ module: 'nexus-ai-service' })
const contextManager = new AIContextManager()

export interface StructuredAIRequest<TContext = Record<string, unknown>> {
  taskType: AITaskType
  purpose: string
  scope: AIScopedContext
  prompt: string
  contextData?: TContext | undefined
  temperature?: number | undefined
  maxTokens?: number | undefined
  preferredProvider?: string | undefined
}

export interface StructuredAIResponse<T = Record<string, unknown>> {
  data: T | null
  rawText: string
  provider: string
  model: string
  cached: boolean
  fallbackUsed: boolean
}

function tryParseJson<T>(raw: string): T | null {
  try {
    const trimmed = raw.trim()
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
    const candidate = fenceMatch?.[1] ? fenceMatch[1].trim() : trimmed
    return JSON.parse(candidate) as T
  } catch {
    const start = raw.indexOf('{')
    const end = raw.lastIndexOf('}')
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1)) as T
      } catch {
        return null
      }
    }
    return null
  }
}

/**
 * Exécute une complétion texte contextualisée et sécurisée via ProviderManager.
 */
export async function runScopedChatCompletion(params: {
  messages: AIMessage[]
  scope: AIScopedContext
  purpose: string
  additionalSystemContext?: string | undefined
  temperature?: number | undefined
  maxTokens?: number | undefined
  preferredProvider?: string | undefined
}) {
  const manager = getNexusAIManager()
  const systemDirective = contextManager.buildSystemDirective(params.scope, params.purpose)
  const fullSystem = params.additionalSystemContext
    ? `${systemDirective}\n\n${params.additionalSystemContext}`
    : systemDirective

  const cleanMessages = params.messages.map((m) => ({
    role: m.role,
    content: sanitizeAIContext(m.content, params.scope),
  }))

  return manager.complete({
    taskType: 'chat',
    messages: [{ role: 'system', content: fullSystem }, ...cleanMessages],
    temperature: params.temperature ?? 0.55,
    maxTokens: params.maxTokens ?? 1600,
    ...(params.preferredProvider ? { preferredProvider: params.preferredProvider } : {}),
  })
}

/**
 * Exécute une analyse structurée JSON avec fallback multi-fournisseurs et isolation stricte.
 */
export async function runStructuredIntelligence<T = Record<string, unknown>>(
  req: StructuredAIRequest
): Promise<StructuredAIResponse<T> | null> {
  const manager = getNexusAIManager()
  const systemDirective = contextManager.buildSystemDirective(req.scope, req.purpose)
  const safeContext = req.contextData ? sanitizeAIContext(req.contextData, req.scope) : undefined

  const userPrompt = safeContext
    ? `${req.prompt}\n\n[CONTEXTE VÉRIFIÉ]\n${JSON.stringify(safeContext, null, 2)}`
    : req.prompt

  try {
    const result = await manager.complete({
      taskType: req.taskType,
      messages: [
        { role: 'system', content: systemDirective },
        { role: 'user', content: userPrompt },
      ],
      temperature: req.temperature ?? 0.25,
      maxTokens: req.maxTokens ?? 2000,
      responseFormat: 'json',
      useCache: true,
      ...(req.preferredProvider ? { preferredProvider: req.preferredProvider } : {}),
    })

    const parsed = tryParseJson<T>(result.content)
    return {
      data: parsed,
      rawText: result.content,
      provider: result.provider,
      model: result.model,
      cached: result.cached,
      fallbackUsed: result.fallbackChainUsed.length > 1,
    }
  } catch (err) {
    aiServiceLogger.warn(
      { taskType: req.taskType, err: (err as Error).message },
      'Complétion structurée IA indisponible — bascule vers analyse déterministe'
    )
    return null
  }
}

export async function getAIHealthSnapshot() {
  return getNexusAIManager().getProvidersHealth()
}
