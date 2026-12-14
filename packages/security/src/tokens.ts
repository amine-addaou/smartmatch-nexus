// ==============================================================================
// SmartMatch Nexus — Génération de tokens sécurisés
// ==============================================================================

import { createHash, randomBytes, timingSafeEqual } from 'crypto'
import { nanoid } from 'nanoid'

/**
 * Génère un token aléatoire cryptographiquement sûr
 * @param bytes Nombre d'octets aléatoires (défaut: 32)
 * @returns Token hex encodé
 */
export function generateSecureToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex')
}

/**
 * Génère un token URL-safe (pour les liens email, etc.)
 */
export function generateUrlSafeToken(size = 48): string {
  return nanoid(size)
}

/**
 * Génère un code OTP numérique à 6 chiffres cryptographiquement sûr
 * Utilise randomBytes pour éviter les biais statistiques (modulo bias)
 * @returns string à 6 chiffres ex: "492081"
 */
export function generateOtpCode(): string {
  // Tire un entier non biaisé entre 0 et 999999
  let code: number
  do {
    const buf = randomBytes(4)
    // Lecture big-endian 32 bits non signé
    const n = buf.readUInt32BE(0)
    // Rejette les valeurs au-delà du dernier multiple de 1_000_000 pour éviter le modulo bias
    if (n >= 4_294_000_000) continue
    code = n % 1_000_000
    break
  // eslint-disable-next-line no-constant-condition
  } while (true)

  return String(code).padStart(6, '0')
}

/**
 * Hache un token pour le stockage en base de données
 * Les tokens bruts ne sont jamais stockés directement
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/**
 * Comparaison sécurisée résistante aux attaques de timing
 */
export function safeCompare(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, 'utf8')
    const bufB = Buffer.from(b, 'utf8')
    if (bufA.length !== bufB.length) return false
    return timingSafeEqual(bufA, bufB)
  } catch {
    return false
  }
}

/**
 * Génère un token de liaison Telegram à usage unique
 * Expire dans 10 minutes par conception
 */
export function generateTelegramLinkToken(): {
  token: string
  tokenHash: string
  expiresAt: Date
} {
  const token = generateUrlSafeToken(32)
  const tokenHash = hashToken(token)
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000)  // 10 minutes
  return { token, tokenHash, expiresAt }
}

/**
 * Génère un ID de corrélation pour le traçage des requêtes
 */
export function generateCorrelationId(): string {
  return nanoid(16)
}

/**
 * Génère une clé d'idempotence pour les opérations sensibles
 */
export function generateIdempotencyKey(prefix?: string): string {
  const base = nanoid(24)
  return prefix ? `${prefix}_${base}` : base
}

