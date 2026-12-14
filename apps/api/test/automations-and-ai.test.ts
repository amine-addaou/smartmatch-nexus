import { describe, it, expect } from 'vitest'
import {
  evaluateRule,
  evaluateConditions,
  buildDefaultWorkflowGraph,
} from '../src/services/automation-engine.js'
import { computeVectorCosineDistance, calculateMatchDetails } from '../src/services/matching.js'
import {
  ProviderManager,
  AIQuotaExceededError,
  type AIProvider,
  type AICompletionOptions,
} from '@smartmatch/ai'

describe('Automation Rule Engine & Graph Builder', () => {
  it('évalue correctement les opérateurs eq, gte, lte, contains, in et champs imbriqués', () => {
    const payload = {
      overallScore: 84,
      status: 'shortlisted',
      job: { city: 'Casablanca', tags: ['TypeScript', 'PostgreSQL', 'Docker'] },
    }

    expect(evaluateRule({ field: 'overallScore', op: 'gte', value: 75 }, payload)).toBe(true)
    expect(evaluateRule({ field: 'overallScore', op: 'lte', value: 80 }, payload)).toBe(false)
    expect(evaluateRule({ field: 'status', op: 'eq', value: 'shortlisted' }, payload)).toBe(true)
    expect(evaluateRule({ field: 'job.city', op: 'contains', value: 'casa' }, payload)).toBe(true)
    expect(evaluateRule({ field: 'job.tags', op: 'in', value: ['postgresql', 'rust'] }, payload)).toBe(true)
  })

  it('respecte la logique AND vs OR dans evaluateConditions', () => {
    const payload = { overallScore: 68, status: 'shortlisted' }
    const rules = [
      { field: 'overallScore', op: 'gte' as const, value: 75 },
      { field: 'status', op: 'eq' as const, value: 'shortlisted' },
    ]

    expect(evaluateConditions({ operator: 'AND', rules }, payload)).toBe(false)
    expect(evaluateConditions({ operator: 'OR', rules }, payload)).toBe(true)
    expect(evaluateConditions({ operator: 'AND', rules: [] }, payload)).toBe(true)
  })

  it('construit un graphe visuel cohérent (trigger -> condition -> actions)', () => {
    const graph = buildDefaultWorkflowGraph(
      'match_created',
      { operator: 'AND', rules: [{ field: 'overallScore', op: 'gte', value: 75 }] },
      [
        { id: 'a1', type: 'notify_in_app', label: 'Alerte In-App', config: {} },
        { id: 'a2', type: 'ai_summary', label: 'Synthèse IA', config: {} },
      ]
    )

    expect(graph.nodes.length).toBe(4)
    expect(graph.edges.length).toBe(3)
    expect(graph.nodes[0]?.kind).toBe('trigger')
    expect(graph.nodes[1]?.kind).toBe('condition')
  })
})

describe('Nexus AI ProviderManager (Routing, Fallback & Cache)', () => {
  it('bascule automatiquement vers le fournisseur suivant lors d’un quota dépassé et met en cache', async () => {
    let secondaryCalls = 0

    const quotaExhaustedGroq: AIProvider = {
      name: 'groq',
      model: 'mock-groq',
      complete: async (_opts: AICompletionOptions) => {
        throw new AIQuotaExceededError('groq')
      },
      isAvailable: async () => true,
      getQuotaStatus: () => ({
        provider: 'groq',
        model: 'mock-groq',
        dailyRequestsUsed: 100,
        dailyRequestsLimit: 100,
        hourlyRequestsUsed: 10,
        hourlyRequestsLimit: 10,
        isAvailable: false,
      }),
    }

    const healthyGemini: AIProvider = {
      name: 'gemini',
      model: 'mock-gemini-flash',
      complete: async (_opts: AICompletionOptions) => {
        secondaryCalls++
        return {
          content: JSON.stringify({ summary: 'Analyse OK' }),
          provider: 'gemini',
          model: 'mock-gemini-flash',
          tokensUsed: 42,
          latencyMs: 12,
        }
      },
      isAvailable: async () => true,
      getQuotaStatus: () => ({
        provider: 'gemini',
        model: 'mock-gemini-flash',
        dailyRequestsUsed: secondaryCalls,
        dailyRequestsLimit: 1400,
        hourlyRequestsUsed: secondaryCalls,
        hourlyRequestsLimit: 600,
        isAvailable: true,
      }),
    }

    const manager = new ProviderManager([quotaExhaustedGroq, healthyGemini])

    const first = await manager.complete({
      taskType: 'job_intelligence',
      preferredProvider: 'groq',
      messages: [{ role: 'user', content: 'Analyse test' }],
      responseFormat: 'json',
      useCache: true,
    })

    expect(first.provider).toBe('gemini')
    expect(first.cached).toBe(false)
    expect(first.fallbackChainUsed).toEqual(['groq', 'gemini'])
    expect(secondaryCalls).toBe(1)

    // Deuxième appel identique -> servi depuis le cache sans rappeler Gemini
    const second = await manager.complete({
      taskType: 'job_intelligence',
      preferredProvider: 'groq',
      messages: [{ role: 'user', content: 'Analyse test' }],
      responseFormat: 'json',
      useCache: true,
    })

    expect(second.cached).toBe(true)
    expect(secondaryCalls).toBe(1)

    const health = await manager.getProvidersHealth()
    expect(health.metrics.cacheHits).toBe(1)
    expect(health.metrics.fallbacksTriggered).toBe(1)
  })
})

describe('Vector Similarity & Hybrid Matching', () => {
  it('calcule correctement la distance cosinus entre vecteurs embeddings', () => {
    expect(computeVectorCosineDistance([1, 0, 0], [1, 0, 0])).toBeCloseTo(0, 6)
    expect(computeVectorCosineDistance([1, 0, 0], [0, 1, 0])).toBeCloseTo(1, 6)
    expect(computeVectorCosineDistance([1, 0], [1, 0, 0])).toBeNull()
    expect(computeVectorCosineDistance(null, [1, 0])).toBeNull()
  })

  it('reflète la distance cosinus dans semanticScore du moteur de matching', () => {
    const job = {
      id: 'j-1',
      title: 'DevSecOps Engineer',
      requiredSkills: [{ name: 'Docker', isMandatory: true }],
      niceToHaveSkills: [],
      contractType: 'cdi',
      workMode: 'remote',
      experienceLevel: 'mid',
      isRemote: true,
    } as any

    const candidate = {
      id: 'c-1',
      experienceLevel: 'mid',
      desiredContracts: ['cdi'],
      desiredWorkModes: ['remote'],
      remoteOnly: true,
    } as any

    const highSim = calculateMatchDetails(job, candidate, [{ name: 'Docker', level: 'advanced' }], 0.05)
    const lowSim = calculateMatchDetails(job, candidate, [{ name: 'Docker', level: 'advanced' }], 0.85)

    expect(highSim.semanticScore).toBeGreaterThan(lowSim.semanticScore)
    expect(highSim.overallScore).toBeGreaterThan(lowSim.overallScore)
  })
})
