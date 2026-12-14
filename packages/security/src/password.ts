// ==============================================================================
// SmartMatch Nexus — Sécurité : hachage de mots de passe Argon2id
// OWASP recommande Argon2id pour le hachage des mots de passe
// ==============================================================================

import argon2 from 'argon2'

// Paramètres Argon2id selon les recommandations OWASP 2024
const ARGON2_CONFIG: argon2.Options & { raw: false } = {
  type: argon2.argon2id,
  memoryCost: Number(process.env['ARGON2_MEMORY_COST'] ?? 65536),  // 64MB
  timeCost: Number(process.env['ARGON2_TIME_COST'] ?? 3),
  parallelism: Number(process.env['ARGON2_PARALLELISM'] ?? 4),
  raw: false,
}

/**
 * Hache un mot de passe avec Argon2id
 * @throws {Error} si le hachage échoue
 */
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_CONFIG)
}

/**
 * Vérifie un mot de passe contre son hash Argon2id
 * @throws {Error} si la vérification échoue
 */
export async function verifyPassword(
  hash: string,
  password: string
): Promise<boolean> {
  try {
    return await argon2.verify(hash, password)
  } catch {
    // Ne jamais révéler la raison d'un échec de vérification
    return false
  }
}

/**
 * Vérifie si un hash doit être mis à jour (paramètres outdatés)
 */
export async function needsRehash(hash: string): Promise<boolean> {
  try {
    return argon2.needsRehash(hash, ARGON2_CONFIG)
  } catch {
    return true
  }
}
