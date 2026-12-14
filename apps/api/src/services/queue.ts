// ==============================================================================
// SmartMatch Nexus — Gestionnaire de files d'attente asynchrones (BullMQ + Redis)
// Dégradation gracieuse en mémoire/in-process si Redis n'est pas accessible
// ==============================================================================

import { Queue, Worker, type Job } from 'bullmq'
import Redis from 'ioredis'
import { logger } from '../lib/logger.js'
import { extractRawTextFromBuffer, parseCVWithAI } from './cv-parser.js'
import { getDocumentStream } from './storage.js'
import { computeMatchesForCandidate, computeMatchesForJob } from './matching.js'
import {
  getDatabase,
  candidateDocuments,
  candidateProfiles,
  candidateSkills,
  candidateExperiences,
  candidateEducations,
  type ExtractedCVData,
} from '@smartmatch/database'
import { eq } from 'drizzle-orm'

const queueLogger = logger.child({ module: 'queue-service' })

let redisConnection: Redis | null = null
let cvQueue: Queue | null = null
let matchQueue: Queue | null = null
let cvWorker: Worker | null = null
let matchWorker: Worker | null = null

function getRedisConnection(): Redis | null {
  if (redisConnection) return redisConnection

  const redisUrl = process.env['REDIS_URL'] ?? 'redis://localhost:6379'
  try {
    redisConnection = new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
      retryStrategy: (times) => {
        if (times > 3) {
          queueLogger.warn('Redis non disponible, bascule en mode in-process')
          return null
        }
        return Math.min(times * 200, 2000)
      },
    })

    redisConnection.on('error', (err) => {
      queueLogger.warn({ err: err.message }, 'Connexion Redis non établie — mode dégradé actif')
    })

    return redisConnection
  } catch (err: any) {
    queueLogger.warn({ err: err.message }, 'Erreur initialisation Redis')
    return null
  }
}

/**
 * Traitement effectif de l'analyse d'un CV
 */
export async function processCVDocument(documentId: string): Promise<void> {
  const db = getDatabase()
  queueLogger.info({ documentId }, 'Début du traitement asynchrone du document CV')

  const [doc] = await db
    .select()
    .from(candidateDocuments)
    .where(eq(candidateDocuments.id, documentId))
    .limit(1)

  if (!doc) {
    queueLogger.error({ documentId }, 'Document introuvable pour traitement')
    return
  }

  try {
    // 1. Passage du document en statut 'processing'
    await db
      .update(candidateDocuments)
      .set({ status: 'processing', updatedAt: new Date() })
      .where(eq(candidateDocuments.id, documentId))

    // 2. Lecture du fichier depuis le stockage sécurisé
    const buffer = await getDocumentStream(doc.storagePath)

    // 3. Extraction de texte
    const rawText = await extractRawTextFromBuffer(buffer, doc.mimeType)

    // 4. Analyse LLM / IA
    const result = await parseCVWithAI(rawText)

    // 5. Enregistrement des données extraites en statut 'pending_review'
    // Le candidat DOIT valider les données extraites avant injection définitive
    await db
      .update(candidateDocuments)
      .set({
        status: 'pending_review',
        extractedText: result.rawText,
        extractedData: result.extractedData,
        aiProviderUsed: result.providerUsed,
        aiModelUsed: result.modelUsed,
        extractedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(candidateDocuments.id, documentId))

    queueLogger.info(
      { documentId, status: 'pending_review' },
      'Extraction CV terminée avec succès, en attente de confirmation candidat'
    )
  } catch (err: any) {
    queueLogger.error({ documentId, err: err.message }, 'Échec du traitement du CV')
    await db
      .update(candidateDocuments)
      .set({
        status: 'extraction_failed',
        extractionErrors: [
          {
            field: 'document',
            errorType: 'format_error',
            message: err.message || 'Échec de l\'extraction',
          },
        ],
        updatedAt: new Date(),
      })
      .where(eq(candidateDocuments.id, documentId))
  }
}

/**
 * Initialisation des workers et files
 */
export async function initQueues(): Promise<void> {
  const redis = getRedisConnection()

  if (redis) {
    try {
      await Promise.race([
        redis.connect(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Redis timeout')), 1500)),
      ])
      cvQueue = new Queue('cv-processing', { connection: redis })
      matchQueue = new Queue('match-computation', { connection: redis })

      cvWorker = new Worker(
        'cv-processing',
        async (job: Job) => {
          if (job.name === 'parse-cv') {
            await processCVDocument(job.data.documentId)
          }
        },
        { connection: redis }
      )

      matchWorker = new Worker(
        'match-computation',
        async (job: Job) => {
          const { type, targetId } = job.data as { type: 'candidate' | 'job'; targetId: string }
          if (type === 'candidate') {
            await computeMatchesForCandidate(targetId)
          } else if (type === 'job') {
            await computeMatchesForJob(targetId)
          }
        },
        { connection: redis }
      )

      queueLogger.info('Files BullMQ initialisées avec succès')
      return
    } catch (err) {
      queueLogger.warn('Redis non disponible, traitement synchrone/in-process utilisé')
    }
  }
}

/**
 * Enfilement d'un document pour analyse de CV
 */
export async function enqueueCVProcessing(documentId: string): Promise<void> {
  if (cvQueue) {
    try {
      await cvQueue.add('parse-cv', { documentId })
      return
    } catch {
      // Fallback in-process si BullMQ échoue
    }
  }

  // Fallback in-process asynchrone (ne bloque pas la réponse HTTP)
  setImmediate(() => {
    processCVDocument(documentId).catch((err) => {
      queueLogger.error({ err, documentId }, 'Erreur lors du traitement in-process du CV')
    })
  })
}

/**
 * Enfilement du calcul des matches
 */
export async function enqueueMatchComputation(
  type: 'candidate' | 'job',
  targetId: string
): Promise<void> {
  if (matchQueue) {
    try {
      await matchQueue.add(`match-${type}`, { type, targetId })
      return
    } catch {
      // Fallback
    }
  }

  setImmediate(async () => {
    try {
      if (type === 'candidate') {
        await computeMatchesForCandidate(targetId)
      } else {
        await computeMatchesForJob(targetId)
      }
    } catch (err) {
      queueLogger.error({ err, type, targetId }, 'Erreur calcul matches in-process')
    }
  })
}
