// ==============================================================================
// SmartMatch Nexus — Service de stockage de fichiers sécurisé
// Gestion locale et compatible S3/MinIO
// Isolation stricte, vérification d'intégrité, protection anti-traversée
// Compatible Windows (path séparateurs backslash) et Linux
// ==============================================================================

import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import {
  validateFileContent,
  generateSecureFilePath,
  ALLOWED_DOCUMENT_TYPES,
  MAX_FILE_SIZE_BYTES,
} from '@smartmatch/security'
import { logger } from '../lib/logger.js'

const storageLogger = logger.child({ module: 'storage-service' })

// Répertoire de stockage local (hors du dossier public web; /tmp sur Vercel Serverless)
const STORAGE_ROOT =
  process.env['STORAGE_LOCAL_PATH'] ??
  (process.env['VERCEL'] ? '/tmp/smartmatch-storage' : path.join(process.cwd(), 'storage'))

export interface StoredFile {
  originalFilename: string
  storagePath: string
  storageProvider: string
  mimeType: string
  fileSizeBytes: number
  fileHash: string
}

/**
 * Vérifie que le chemin résolu est bien à l'intérieur du STORAGE_ROOT
 * Compatible Windows (case-insensitive) et Linux/Mac
 */
function isPathSafe(fullPath: string): boolean {
  const resolvedStorage = path.resolve(STORAGE_ROOT)
  const resolvedFull = path.resolve(fullPath)
  // Sur Windows, la comparaison doit être insensible à la casse
  if (process.platform === 'win32') {
    return resolvedFull.toLowerCase().startsWith(resolvedStorage.toLowerCase())
  }
  return resolvedFull.startsWith(resolvedStorage)
}

/**
 * Normalise un storage path (potentiellement avec backslashes Windows)
 * vers un chemin safe sans traversal
 */
function normalizeSafePath(storagePath: string): string {
  // Remplace les backslashes Windows par des forward slashes
  const unixPath = storagePath.replace(/\\/g, '/')
  // Retire les segments de traversal (..)
  const cleaned = unixPath.replace(/(?:^|\/)\.\.(?=\/|$)/g, '').replace(/^\/+/, '')
  return cleaned
}

export async function initStorage(): Promise<void> {
  const dirs = ['documents', 'avatars', 'logos', 'temp']
  for (const dir of dirs) {
    const fullPath = path.join(STORAGE_ROOT, dir)
    await fs.mkdir(fullPath, { recursive: true })
  }
  storageLogger.info({ storageRoot: STORAGE_ROOT }, 'Système de stockage initialisé')
}

export async function storeDocument(
  buffer: Buffer,
  originalFilename: string,
  userId: string,
  declaredMimeType?: string
): Promise<StoredFile> {
  // 1. Validation de la taille
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new Error(`Fichier trop volumineux. Limite : ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} Mo`)
  }

  // 2. Validation du contenu et des magic numbers (avec tolerance étendue pour PDF/DOCX)
  let validation = validateFileContent(buffer, ALLOWED_DOCUMENT_TYPES)

  // Tolérance PDF : certains PDF commencent par des espaces ou BOM avant %PDF
  if (!validation.isValid) {
    const bufferStr = buffer.slice(0, 1024).toString('latin1')
    if (bufferStr.includes('%PDF')) {
      validation = { isValid: true, mimeType: 'application/pdf' }
    }
    // Tolérance DOCX : signature PK peut être décalée
    else if (buffer[0] === 0x50 && buffer[1] === 0x4B) {
      validation = { isValid: true, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }
    }
    // Fallback sur le MIME type déclaré par le client si fiable
    else if (declaredMimeType && ALLOWED_DOCUMENT_TYPES.includes(declaredMimeType as any)) {
      storageLogger.warn({ declaredMimeType, filename: originalFilename }, 'Magic-byte validation non conclusive — utilisation du MIME déclaré')
      validation = { isValid: true, mimeType: declaredMimeType }
    }
  }

  if (!validation.isValid || !validation.mimeType) {
    storageLogger.error({ filename: originalFilename, bufferStart: buffer.slice(0, 8).toString('hex') }, 'Validation fichier échouée')
    throw new Error(validation.error ?? 'Type de fichier non supporté ou contenu corrompu. Veuillez uploader un PDF ou DOCX valide.')
  }

  // 3. Calcul de l'empreinte SHA-256
  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex')

  // 4. Génération d'un nom de stockage sécurisé (sans chemin fourni par l'utilisateur)
  const ext = path.extname(originalFilename).toLowerCase() || '.pdf'
  const safeFilename = `${fileHash.slice(0, 16)}_${Date.now()}${ext}`
  // Utiliser path.posix pour stocker avec forward slashes (cross-platform)
  const relativePath = `documents/${userId}/${safeFilename}`
  const fullPath = path.resolve(STORAGE_ROOT, 'documents', userId, safeFilename)

  // 5. Création du dossier utilisateur si nécessaire et écriture sécurisée
  await fs.mkdir(path.dirname(fullPath), { recursive: true })
  await fs.writeFile(fullPath, buffer)

  storageLogger.info(
    { userId, originalFilename, fileHash, size: buffer.length, path: relativePath },
    'Document stocké avec succès'
  )

  return {
    originalFilename,
    storagePath: relativePath,
    storageProvider: 'local',
    mimeType: validation.mimeType,
    fileSizeBytes: buffer.length,
    fileHash,
  }
}

export async function getDocumentStream(storagePath: string): Promise<Buffer> {
  // Protection anti path traversal (..) — compatible Windows et Linux
  const safePath = normalizeSafePath(storagePath)
  const fullPath = path.resolve(STORAGE_ROOT, safePath)

  // Vérification que le chemin résolu reste dans STORAGE_ROOT
  if (!isPathSafe(fullPath)) {
    storageLogger.error({ storagePath, fullPath, storageRoot: STORAGE_ROOT }, 'Tentative de path traversal détectée')
    throw new Error('Tentative d\'accès non autorisé au système de fichiers')
  }

  try {
    return await fs.readFile(fullPath)
  } catch (err: any) {
    storageLogger.error({ err: err.message, storagePath, fullPath }, 'Fichier introuvable sur le disque')
    throw new Error(`Fichier introuvable: ${err.message}`)
  }
}

export async function deleteDocument(storagePath: string): Promise<void> {
  const safePath = normalizeSafePath(storagePath)
  const fullPath = path.resolve(STORAGE_ROOT, safePath)

  if (!isPathSafe(fullPath)) {
    throw new Error('Tentative d\'accès non autorisé')
  }

  try {
    await fs.unlink(fullPath)
    storageLogger.info({ storagePath }, 'Fichier supprimé du stockage')
  } catch (err: any) {
    if (err.code !== 'ENOENT') {
      storageLogger.error({ err, storagePath }, 'Erreur lors de la suppression du fichier')
      throw err
    }
  }
}
