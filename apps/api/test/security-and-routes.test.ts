import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { buildApp } from '../src/app.js'
import {
  AIContextManager,
  sanitizeAIContext,
  redactPotentialSecrets,
} from '@smartmatch/ai'
import type { FastifyInstance } from 'fastify'

describe('Security, Ghost Mode, Anti-Leak & Route Protection', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    process.env['SESSION_SECRET'] = 'test_session_secret_minimum_32_characters_long_123'
    app = await buildApp()
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  it('retourne 410 PAYMENT_DISABLED sur /api/v1/webhooks/stripe (mode 100% gratuit)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/stripe',
      payload: { type: 'checkout.session.completed' },
    })
    expect(res.statusCode).toBe(410)
    const body = res.json()
    expect(body.success).toBe(false)
    expect(body.error?.code).toBe('PAYMENT_DISABLED')
  })

  it('refuse sans authentification les routes privées (Automations, Privacy, Admin, AI Health, Career Intelligence)', async () => {
    const protectedEndpoints = [
      { method: 'GET' as const, url: '/api/v1/automations' },
      { method: 'GET' as const, url: '/api/v1/privacy/settings' },
      { method: 'GET' as const, url: '/api/v1/admin/stats' },
      { method: 'GET' as const, url: '/api/v1/ai/health' },
      { method: 'GET' as const, url: '/api/v1/intelligence/radar' },
      { method: 'GET' as const, url: '/api/v1/recruiter/analytics' },
    ]

    for (const ep of protectedEndpoints) {
      const res = await app.inject({ method: ep.method, url: ep.url })
      expect(res.statusCode).toBe(401)
    }
  })

  it('expose les indicateurs freeMode dans /api/v1/system/features', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/system/features',
    })
    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.data.features.freeMode).toBe(true)
    expect(body.data.features.stripePayments).toBe(false)
  })

  it('masque les PII en Ghost Mode et supprime les clés secrètes dans sanitizeAIContext', () => {
    const rawContext = {
      firstName: 'Salma',
      lastName: 'El Mansouri',
      email: 'salma@example.com',
      phoneNumber: '+212600000000',
      passwordHash: '$argon2id$secret',
      apiKey: 'gsk_1234567890abcdef1234567890',
      headline: 'Ingénieure Cybersécurité',
      notes: 'Clé fuite gsk_supersecretkeyvalue123456789 et AIzaSyDummySecretValue1234567890',
    }

    const sanitized = sanitizeAIContext(rawContext, {
      userId: 'u-1',
      role: 'candidate',
      ghostMode: true,
    }) as Record<string, unknown>

    expect(sanitized['firstName']).toBe('[CONFIDENTIEL_GHOST_MODE]')
    expect(sanitized['lastName']).toBe('[CONFIDENTIEL_GHOST_MODE]')
    expect(sanitized['email']).toBe('[CONFIDENTIEL_GHOST_MODE]')
    expect(sanitized['phoneNumber']).toBe('[CONFIDENTIEL_GHOST_MODE]')
    expect(sanitized['passwordHash']).toBeUndefined()
    expect(sanitized['apiKey']).toBeUndefined()
    expect(sanitized['headline']).toBe('Ingénieure Cybersécurité')
    expect(String(sanitized['notes'])).not.toContain('gsk_')
    expect(String(sanitized['notes'])).not.toContain('AIza')
    expect(String(sanitized['notes'])).toContain('[REDACTED_CREDENTIAL]')
  })

  it('isole strictement les entités par entreprise et utilisateur dans AIContextManager', () => {
    const ctx = new AIContextManager()
    expect(
      ctx.validateEntityAccess({ userId: 'u-1', role: 'recruiter', companyId: 'comp-A' }, null, 'comp-A')
    ).toBe(true)
    expect(
      ctx.validateEntityAccess({ userId: 'u-1', role: 'recruiter', companyId: 'comp-A' }, null, 'comp-B')
    ).toBe(false)
    expect(
      ctx.validateEntityAccess({ userId: 'u-1', role: 'candidate' }, 'u-2', null)
    ).toBe(false)
    expect(
      ctx.validateEntityAccess({ userId: 'admin-1', role: 'platform_admin' }, 'u-2', 'comp-B')
    ).toBe(true)
  })

  it('masque les tokens Bearer dans redactPotentialSecrets', () => {
    const cleaned = redactPotentialSecrets('Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig')
    expect(cleaned).not.toContain('eyJhbGciOiJIUzI1NiJ9')
    expect(cleaned).toContain('[REDACTED_CREDENTIAL]')
  })
})
