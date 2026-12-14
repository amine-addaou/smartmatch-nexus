// ==============================================================================
// SmartMatch Nexus — Context Manager & Protection Anti-Fuite IA
// Garantit qu'aucune donnée sensible, autre entreprise ou PII Ghost Mode
// n'est injectée dans un prompt envoyé à un fournisseur IA externe.
// ==============================================================================

export type AIAccessRole = 'candidate' | 'recruiter' | 'company_admin' | 'platform_admin' | 'anonymous'

export interface AIScopedContext {
  userId?: string | undefined
  role: AIAccessRole
  companyId?: string | undefined
  ghostMode?: boolean | undefined
  allowedEntityIds?: string[] | undefined
}

const SENSITIVE_KEY_PATTERN = /(password|secret|token|api[_-]?key|authorization|cookie|hash|salt|session)/i
const INLINE_SECRET_PATTERNS = [
  /gsk_[A-Za-z0-9]{16,}/g,
  /AIza[0-9A-Za-z_-]{20,}/g,
  /sk-[A-Za-z0-9]{16,}/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
]

/**
 * Masque tout secret potentiel dans une chaîne avant log ou prompt
 */
export function redactPotentialSecrets(input: string): string {
  let clean = input
  for (const pattern of INLINE_SECRET_PATTERNS) {
    clean = clean.replace(pattern, '[REDACTED_CREDENTIAL]')
  }
  return clean
}

/**
 * Nettoie un objet arbitraire avant sérialisation vers un LLM :
 * - Supprime les clés sensibles (tokens, clés API, mots de passe)
 * - Masque les coordonnées si ghostMode est activé
 */
export function sanitizeAIContext<T>(data: T, scope: AIScopedContext): T {
  if (data === null || data === undefined) return data
  if (typeof data === 'string') {
    return redactPotentialSecrets(data) as unknown as T
  }
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeAIContext(item, scope)) as unknown as T
  }
  if (typeof data === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        continue
      }
      if (
        scope.ghostMode &&
        ['email', 'phone', 'phoneNumber', 'firstName', 'lastName', 'fullName', 'address'].includes(key)
      ) {
        out[key] = '[CONFIDENTIEL_GHOST_MODE]'
        continue
      }
      out[key] = sanitizeAIContext(value, scope)
    }
    return out as T
  }
  return data
}

/**
 * Gestionnaire de contexte IA garantissant l'isolation par rôle et par locataire (entreprise/utilisateur)
 */
export class AIContextManager {
  buildSystemDirective(scope: AIScopedContext, modulePurpose: string): string {
    const roleLabel =
      scope.role === 'candidate'
        ? 'Candidat (espace carrière personnel)'
        : scope.role === 'recruiter' || scope.role === 'company_admin'
        ? 'Recruteur (espace entreprise isolé)'
        : scope.role === 'platform_admin'
        ? 'Administrateur plateforme'
        : 'Visiteur public'

    const rules = [
      `Tu es Nexus AI, l'assistant intelligent de SmartMatch Nexus (${modulePurpose}).`,
      `Rôle actif : ${roleLabel}.`,
      scope.ghostMode
        ? 'CONFIDENTIALITÉ GHOST MODE ACTIVE : Ne révèle, n’invente et ne demande aucune coordonnée personnelle (nom complet, email, téléphone).'
        : '',
      scope.companyId
        ? `Isolation locataire stricte : limite tes analyses au périmètre autorisé de l'entreprise.`
        : '',
      'Règle de véracité : ne fabrique jamais de statistiques, de salaires inventés ou d’expériences inexistantes. Base tes réponses uniquement sur le contexte fourni.',
      'Réponds en français clair, structuré et actionnable (sauf demande explicite en anglais).',
    ]

    return rules.filter(Boolean).join('\n')
  }

  validateEntityAccess(scope: AIScopedContext, entityOwnerUserId?: string | null, entityCompanyId?: string | null): boolean {
    if (scope.role === 'platform_admin') return true
    if (entityCompanyId && scope.companyId) {
      return entityCompanyId === scope.companyId
    }
    if (entityOwnerUserId && scope.userId) {
      return entityOwnerUserId === scope.userId
    }
    return false
  }
}
