import { describe, it, expect } from 'vitest'
import {
  hashPassword,
  verifyPassword,
  generateSecureToken,
  generateUrlSafeToken,
  hashToken,
  validateFileContent,
  ALLOWED_DOCUMENT_TYPES,
} from '../src/index.js'

describe('Security Package - Argon2id & Cryptography', () => {
  it('should correctly hash and verify passwords with Argon2id', async () => {
    const password = 'SuperSecretPassword123!@#'
    const hash = await hashPassword(password)

    expect(hash).toBeDefined()
    expect(hash).toContain('$argon2id$')

    const isValid = await verifyPassword(hash, password)
    expect(isValid).toBe(true)

    const isInvalid = await verifyPassword(hash, 'WrongPassword456!')
    expect(isInvalid).toBe(false)
  })

  it('should generate secure tokens with proper length and character set', () => {
    const hexToken = generateSecureToken(32)
    expect(hexToken.length).toBe(64) // 32 bytes = 64 hex chars

    const urlSafeToken = generateUrlSafeToken(32)
    expect(urlSafeToken.length).toBeGreaterThanOrEqual(32)

    const tokenHash = hashToken('my-secret-token')
    expect(tokenHash).toBeDefined()
    expect(tokenHash.length).toBe(64) // SHA-256 hex
  })

  it('should validate PDF magic numbers and reject fake executables', () => {
    // Valid PDF header "%PDF-1.5"
    const validPdfBuffer = Buffer.from('%PDF-1.5 fake content here')
    const pdfResult = validateFileContent(validPdfBuffer, ALLOWED_DOCUMENT_TYPES)
    expect(pdfResult.isValid).toBe(true)
    expect(pdfResult.mimeType).toBe('application/pdf')

    // Executable ELF header "\x7fELF"
    const maliciousBuffer = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x00, 0x01])
    const exeResult = validateFileContent(maliciousBuffer, ALLOWED_DOCUMENT_TYPES)
    expect(exeResult.isValid).toBe(false)
  })
})
