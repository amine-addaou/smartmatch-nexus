// ==============================================================================
// SmartMatch Nexus — Sécurité : validation des fichiers uploadés
// ==============================================================================

import { createHash } from 'crypto'

// Types MIME autorisés pour les CV
export const ALLOWED_CV_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

// Extensions autorisées — vérifiées en plus du MIME type réel
export const ALLOWED_CV_EXTENSIONS = ['.pdf', '.docx', '.txt', '.jpg', '.jpeg', '.png', '.webp']

// Taille maximale : 10MB
export const MAX_CV_SIZE_BYTES = 10 * 1024 * 1024

// Signatures magiques des fichiers (magic bytes)
// Pour vérifier le type réel du fichier, indépendamment de l'extension
const FILE_SIGNATURES: Record<string, Uint8Array[]> = {
  'application/pdf': [new Uint8Array([0x25, 0x50, 0x44, 0x46])],  // %PDF
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [
    new Uint8Array([0x50, 0x4B, 0x03, 0x04]),  // PK (ZIP)
  ],
  // text/plain n'a pas de signature magique binaire — validation par heuristique UTF-8
  'text/plain': [],
  'image/jpeg': [
    new Uint8Array([0xFF, 0xD8, 0xFF]),  // JPEG
  ],
  'image/png': [
    new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),  // PNG
  ],
  'image/webp': [
    new Uint8Array([0x52, 0x49, 0x46, 0x46]),  // RIFF (WebP)
  ],
}

export type FileValidationResult =
  | { valid: true; mimeType: string; hash: string }
  | { valid: false; error: string; code: string }

/**
 * Valide un fichier uploadé :
 * 1. Vérification de la taille
 * 2. Vérification de l'extension
 * 3. Vérification de la signature magique (type réel du fichier)
 * 4. Calcul du hash SHA-256 pour la déduplication
 *
 * Un fichier malveillant avec une extension .pdf ne passera pas la vérification
 * de signature magique.
 */
export function validateUploadedFile(
  buffer: Buffer,
  originalFilename: string,
  declaredMimeType: string
): FileValidationResult {
  // 1. Vérification de la taille
  if (buffer.length === 0) {
    return { valid: false, error: 'Le fichier est vide', code: 'FILE_EMPTY' }
  }
  if (buffer.length > MAX_CV_SIZE_BYTES) {
    return {
      valid: false,
      error: `Le fichier dépasse la taille maximale autorisée (${MAX_CV_SIZE_BYTES / 1024 / 1024}MB)`,
      code: 'FILE_TOO_LARGE',
    }
  }

  // 2. Vérification de l'extension
  const ext = originalFilename.toLowerCase().match(/\.[^.]+$/)?.[0]
  if (!ext || !ALLOWED_CV_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      error: `Extension non autorisée. Extensions acceptées : ${ALLOWED_CV_EXTENSIONS.join(', ')}`,
      code: 'INVALID_FILE_EXTENSION',
    }
  }

  // 3. Vérification du type MIME déclaré
  if (!ALLOWED_CV_MIME_TYPES.includes(declaredMimeType as typeof ALLOWED_CV_MIME_TYPES[number])) {
    return {
      valid: false,
      error: 'Type de fichier non autorisé',
      code: 'INVALID_MIME_TYPE',
    }
  }

  // 4. Vérification de la signature magique (type réel du fichier)
  const signatures = FILE_SIGNATURES[declaredMimeType]
  if (signatures) {
    const matchesSignature = signatures.some((sig) => {
      if (buffer.length < sig.length) return false
      for (let i = 0; i < sig.length; i++) {
        if (buffer[i] !== sig[i]) return false
      }
      return true
    })

    if (!matchesSignature) {
      return {
        valid: false,
        error: 'Le contenu du fichier ne correspond pas à son type déclaré',
        code: 'FILE_SIGNATURE_MISMATCH',
      }
    }
  }

  // 5. Calcul du hash SHA-256
  const hash = createHash('sha256').update(buffer).digest('hex')

  return {
    valid: true,
    mimeType: declaredMimeType,
    hash,
  }
}

/**
 * Génère un chemin de stockage sécurisé
 * Le fichier ne doit jamais être dans un répertoire public
 */
export function generateStoragePath(
  userId: string,
  documentId: string,
  extension: string
): string {
  // Chemin hiérarchique pour éviter trop de fichiers dans un seul répertoire
  const prefix = userId.substring(0, 2)
  return `private/cv/${prefix}/${userId}/${documentId}${extension}`
}

export const MAX_FILE_SIZE_BYTES = MAX_CV_SIZE_BYTES
export const ALLOWED_DOCUMENT_TYPES = ALLOWED_CV_MIME_TYPES

export function generateSecureFilePath(filename: string, userId: string): string {
  const ext = filename.match(/\.[^.]+$/)?.[0] || '.pdf'
  return generateStoragePath(userId, Date.now().toString(36), ext)
}

export function validateFileContent(
  buffer: Buffer,
  allowedMimeTypes: readonly string[] = ALLOWED_DOCUMENT_TYPES
): { isValid: boolean; mimeType?: string; error?: string } {
  if (buffer.length === 0) {
    return { isValid: false, error: 'Fichier vide' }
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    return { isValid: false, error: 'Taille maximale dépassée' }
  }

  // 1. Détection du type selon signature magique binaire prioritaire
  for (const [mime, sigs] of Object.entries(FILE_SIGNATURES)) {
    if (!allowedMimeTypes.includes(mime) || mime === 'text/plain') continue
    if (sigs.length === 0) continue
    const match = sigs.some((sig) => {
      if (buffer.length < sig.length) return false
      for (let i = 0; i < sig.length; i++) {
        if (buffer[i] !== sig[i]) return false
      }
      return true
    })
    if (match) {
      return { isValid: true, mimeType: mime }
    }
  }

  // 2. Fallback : text/plain — validation heuristique (uniquement si aucune signature binaire n'a matché)
  if (allowedMimeTypes.includes('text/plain')) {
    // Vérifie que le contenu est principalement du texte UTF-8 lisible
    // Heuristique : moins de 30% d'octets de contrôle non-texte
    let controlByteCount = 0
    const sampleSize = Math.min(buffer.length, 1024)
    for (let i = 0; i < sampleSize; i++) {
      const b = buffer[i]!
      if (b < 0x09 || (b > 0x0D && b < 0x20 && b !== 0x1B)) {
        controlByteCount++
      }
    }
    if (controlByteCount / sampleSize < 0.30) {
      return { isValid: true, mimeType: 'text/plain' }
    }
  }

  return { isValid: false, error: 'Type de fichier non autorisé ou signature corrompue' }
}

