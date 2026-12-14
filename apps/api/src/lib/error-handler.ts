// ==============================================================================
// SmartMatch Nexus — Gestionnaire d'erreurs Fastify centralisé
// ==============================================================================

import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify'
import { ZodError } from 'zod'
import { logger } from './logger.js'
import { ErrorCodes } from '@smartmatch/shared'

export function errorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply
): void {
  const correlationId = request.id

  // ===========================================================================
  // Erreurs de validation Zod
  // ===========================================================================
  if (error instanceof ZodError) {
    const details: Record<string, string[]> = {}
    for (const issue of error.issues) {
      const path = issue.path.join('.')
      if (!details[path]) details[path] = []
      details[path]!.push(issue.message)
    }

    void reply.status(400).send({
      success: false,
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Données invalides',
        details,
      },
    })
    return
  }

  // ===========================================================================
  // Erreurs Fastify avec code de statut
  // ===========================================================================
  if ('statusCode' in error && typeof error.statusCode === 'number') {
    const statusCode = error.statusCode

    // Ne pas logger les erreurs 4xx comme des erreurs serveur
    if (statusCode >= 500) {
      logger.error(
        { err: error, correlationId, url: request.url, method: request.method },
        'Erreur serveur interne'
      )
    } else {
      logger.warn(
        { err: { message: error.message, code: (error as FastifyError).code }, correlationId },
        `Erreur client ${statusCode}`
      )
    }

    void reply.status(statusCode).send({
      success: false,
      error: {
        code: statusCode === 429
          ? ErrorCodes.RATE_LIMITED
          : statusCode === 401
          ? ErrorCodes.UNAUTHORIZED
          : statusCode === 403
          ? ErrorCodes.FORBIDDEN
          : statusCode === 404
          ? ErrorCodes.NOT_FOUND
          : ErrorCodes.INTERNAL_ERROR,
        // Ne jamais exposer les détails d'erreurs internes en production
        message: statusCode >= 500 && process.env['NODE_ENV'] === 'production'
          ? 'Une erreur interne est survenue. Veuillez réessayer.'
          : error.message,
      },
    })
    return
  }

  // ===========================================================================
  // Erreurs de connexion PostgreSQL (ECONNREFUSED / base non démarrée)
  // ===========================================================================
  const errCode = (error as any)?.code || (error as any)?.cause?.code
  const errMsg = String(error?.message || '')
  if (
    errCode === 'ECONNREFUSED' ||
    errCode === 'ENOTFOUND' ||
    errCode === '57P01' ||
    errMsg.includes('ECONNREFUSED') ||
    errMsg.includes('Connection terminated')
  ) {
    logger.error(
      { err: { code: errCode, message: errMsg }, correlationId, url: request.url },
      'Base de données PostgreSQL indisponible'
    )
    void reply.status(503).send({
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message:
          'La base de données est momentanément indisponible. Vérifiez que PostgreSQL est démarré (Docker Desktop ou base cloud DATABASE_URL).',
      },
    })
    return
  }

  // ===========================================================================
  // Erreurs inattendues
  // ===========================================================================
  logger.error(
    { err: error, correlationId, url: request.url, method: request.method },
    'Erreur non gérée'
  )

  void reply.status(500).send({
    success: false,
    error: {
      code: ErrorCodes.INTERNAL_ERROR,
      message:
        process.env['NODE_ENV'] === 'production'
          ? 'Une erreur interne est survenue. Veuillez réessayer.'
          : error.message,
    },
  })
}
