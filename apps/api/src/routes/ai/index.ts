// ==============================================================================
// SmartMatch Nexus — Routes IA unifiées (Chat, Santé & Web Search RAG)
// Orchestrées via @smartmatch/ai ProviderManager (Groq -> Gemini -> Ollama -> Pollinations)
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { ErrorCodes } from '@smartmatch/shared'
import { type AIScopedContext } from '@smartmatch/ai'
import { logger } from '../../lib/logger.js'
import { requireAuth } from '../../lib/auth.js'
import { searchTheWeb, shouldPerformWebSearch, type WebSearchResult } from '../../services/web-search.js'
import { runScopedChatCompletion, getAIHealthSnapshot } from '../../services/nexus-ai.js'

const aiLogger = logger.child({ module: 'ai-chat' })

const chatMessageSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string().min(1).max(8000),
})

const chatRequestSchema = z.object({
  messages: z.array(chatMessageSchema).min(1).max(30),
  mode: z.enum(['candidate_coach', 'recruiter_copilot', 'general']).default('general'),
  metadata: z.record(z.unknown()).optional(),
})

function buildDeterministicFallback(mode: string, webResults: WebSearchResult[]): string {
  const sourcesNote =
    webResults.length > 0
      ? `\n\nSources web collectées en direct :\n${webResults
          .slice(0, 3)
          .map((r) => `- **${r.title}** (${r.url || 'web'}) : ${r.snippet}`)
          .join('\n')}`
      : ''

  if (mode === 'recruiter_copilot') {
    return (
      `Les fournisseurs IA distants sont momentanément indisponibles ou limités. ` +
      `En attendant leur rétablissement, vous pouvez utiliser les filtres de compétences, le matching sémantique pgvector et le pipeline de candidatures dans **/recruiter**.` +
      sourcesNote
    )
  }

  return (
    `Les fournisseurs IA sont momentanément saturés. ` +
    `Vous pouvez déjà importer votre CV dans **/candidate/cv**, consulter vos correspondances dans **/candidate/matches** et explorer les offres en direct sur **/jobs**.` +
    sourcesNote
  )
}

export const aiRoutes: FastifyPluginAsync = async (app) => {
  // ===========================================================================
  // GET /api/v1/ai/health
  // Statut des fournisseurs et quotas gratuits (aucun secret exposé)
  // ===========================================================================
  app.get('/health', {
    preHandler: [requireAuth],
    schema: {
      tags: ['ai'],
      summary: 'Statut en temps réel des fournisseurs IA et des quotas gratuits',
    },
  }, async (_request, reply) => {
    const snapshot = await getAIHealthSnapshot()
    return reply.send({
      success: true,
      data: snapshot,
    })
  })

  // ===========================================================================
  // POST /api/v1/ai/chat
  // ===========================================================================
  app.post('/chat', {
    schema: {
      tags: ['ai'],
      summary: 'Discuter avec Nexus AI (routage multi-fournisseurs gratuits + RAG DuckDuckGo)',
    },
  }, async (request, reply) => {
    const parseResult = chatRequestSchema.safeParse(request.body)
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Format de requête chat invalide',
          details: parseResult.error.flatten(),
        },
      })
    }

    const { messages, mode, metadata } = parseResult.data
    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''

    // 1. Recherche Web DuckDuckGo si la question porte sur le marché ou l'actualité
    let webResults: WebSearchResult[] = []
    if (shouldPerformWebSearch(lastUserMessage)) {
      try {
        webResults = await searchTheWeb(lastUserMessage)
        aiLogger.info({ query: lastUserMessage.slice(0, 80), count: webResults.length }, 'Recherche Web contextuelle exécutée')
      } catch (err) {
        aiLogger.warn({ err: (err as Error).message }, 'Recherche Web échouée (continuation sans sources web)')
      }
    }

    // 2. Contexte sécurisé et scoping strict
    const scope: AIScopedContext = {
      role:
        mode === 'recruiter_copilot'
          ? 'recruiter'
          : mode === 'candidate_coach'
          ? 'candidate'
          : 'anonymous',
      userId: request.currentUser?.id,
      ghostMode: metadata?.['ghostMode'] === true,
    }

    const purpose =
      mode === 'recruiter_copilot'
        ? 'Copilote Recruteur : rédaction de fiches de poste, critères d’évaluation, questions d’entretien sans biais'
        : mode === 'candidate_coach'
        ? 'Coach Carrière : optimisation CV, préparation aux entretiens STAR, stratégie de carrière et recherche d’emploi'
        : 'Assistant carrière & recrutement SmartMatch Nexus'

    const webBlock =
      webResults.length > 0
        ? `[RÉSULTATS WEB EN DIRECT — À CITER SI PERTINENT]\n${webResults
            .map((r, i) => `${i + 1}. **${r.title}** (${r.url || 'N/A'})\n   ${r.snippet}`)
            .join('\n')}`
        : undefined

    try {
      const result = await runScopedChatCompletion({
        messages: messages.filter((m) => m.role !== 'system'),
        scope,
        purpose,
        additionalSystemContext: webBlock,
        temperature: 0.6,
        maxTokens: 1600,
      })

      aiLogger.info(
        {
          provider: result.provider,
          model: result.model,
          latencyMs: result.latencyMs,
          cached: result.cached,
          fallbackChain: result.fallbackChainUsed,
        },
        'Réponse Nexus AI générée'
      )

      return reply.send({
        success: true,
        data: {
          message: result.content,
          provider: result.provider,
          model: result.model,
          cached: result.cached,
          webSearchPerformed: webResults.length > 0,
          sources: webResults,
        },
      })
    } catch (err) {
      aiLogger.warn({ err: (err as Error).message }, 'Fallback déterministe suite à indisponibilité des fournisseurs IA')
      return reply.send({
        success: true,
        data: {
          message: buildDeterministicFallback(mode, webResults),
          provider: 'deterministic-fallback',
          model: 'nexus-rules-v1',
          cached: false,
          webSearchPerformed: webResults.length > 0,
          sources: webResults,
        },
      })
    }
  })
}
