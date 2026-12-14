import { describe, it, expect } from 'vitest'
import {
  getPublicAppUrl,
  getEmailServiceHealth,
  sendEmail,
  suppressEmailAddress,
} from '../src/services/email.js'

describe('Email Service — Security, Idempotency & Suppression', () => {
  it('resolves public app URL without trailing slash', () => {
    const url = getPublicAppUrl()
    expect(url.endsWith('/')).toBe(false)
    expect(url.length).toBeGreaterThan(0)
  })

  it('rejects invalid email addresses safely', async () => {
    const ok = await sendEmail({
      to: 'not-an-email',
      subject: 'Test',
      text: 'Test',
      html: '<p>Test</p>',
      template: 'unit_test_invalid',
    })
    expect(ok).toBe(false)
  })

  it('blocks sending to permanently bounced/suppressed addresses', async () => {
    const testAddr = 'bounced-user@example.invalid'
    suppressEmailAddress(testAddr, 'bounced')
    const ok = await sendEmail({
      to: testAddr,
      subject: 'Should be suppressed',
      text: 'Suppressed',
      html: '<p>Suppressed</p>',
      template: 'unit_test_suppressed',
    })
    expect(ok).toBe(false)
    const health = getEmailServiceHealth()
    expect(health.counts.suppressed).toBeGreaterThanOrEqual(1)
  })

  it('exposes sanitized health metrics without secrets', () => {
    const health = getEmailServiceHealth()
    expect(health).toHaveProperty('configured')
    expect(health).toHaveProperty('provider')
    expect(health).toHaveProperty('sendingDomain')
    expect(health).toHaveProperty('counts')
    expect(Array.isArray(health.recentEvents)).toBe(true)
    const serialized = JSON.stringify(health)
    expect(serialized).not.toContain('SMTP_PASS')
  })
})
