import { describe, it, expect } from 'vitest'
import {
  emailSchema,
  passwordSchema,
  registerSchema,
  createJobSchema,
} from '../src/index.js'

describe('Shared Zod Schemas Validation', () => {
  it('should accept valid emails and reject invalid ones', () => {
    expect(emailSchema.safeParse('candidat@nexus.com').success).toBe(true)
    expect(emailSchema.safeParse('not-an-email').success).toBe(false)
  })

  it('should enforce OWASP-compliant password complexity (12+ chars, uppercase, lowercase, number, symbol)', () => {
    // Valid password
    expect(passwordSchema.safeParse('SecurePass123!@#').success).toBe(true)

    // Too short (< 12)
    expect(passwordSchema.safeParse('Short1!').success).toBe(false)

    // Missing uppercase
    expect(passwordSchema.safeParse('alllowercase123!').success).toBe(false)

    // Missing symbol
    expect(passwordSchema.safeParse('NoSymbolNumber123').success).toBe(false)
  })

  it('should validate full user registration schema with terms acceptance', () => {
    const validData = {
      firstName: 'Fatima',
      lastName: 'Zahra',
      email: 'fatima@example.com',
      password: 'StrongPassword2026!#',
      role: 'candidate',
      acceptTerms: true,
      ghostModeEnabled: true,
    }

    const result = registerSchema.safeParse(validData)
    expect(result.success).toBe(true)

    // Fails without accepting terms
    const invalidData = { ...validData, acceptTerms: false }
    expect(registerSchema.safeParse(invalidData).success).toBe(false)
  })

  it('should enforce job description minimum length of 50 characters', () => {
    const validJob = {
      title: 'DevOps Engineer',
      description: 'Nous recherchons un ingénieur DevOps pour orchestrer nos conteneurs Docker et clusters Kubernetes avec CI/CD.',
      requiredSkills: [{ name: 'Docker', isMandatory: true }],
    }
    expect(createJobSchema.safeParse(validJob).success).toBe(true)

    const tooShortJob = {
      title: 'DevOps',
      description: 'Trop court',
    }
    expect(createJobSchema.safeParse(tooShortJob).success).toBe(false)
  })
})
