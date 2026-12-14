import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import cookie from '@fastify/cookie'
import session from '@fastify/session'
import multipart from '@fastify/multipart'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'
import { logger } from './lib/logger.js'
import { generateCorrelationId } from '@smartmatch/security'

// Plugins de routes
import { authRoutes } from './routes/auth/index.js'
import { candidateRoutes } from './routes/candidates/index.js'
import { recruiterRoutes } from './routes/recruiters/index.js'
import { jobRoutes } from './routes/jobs/index.js'
import { notificationRoutes } from './routes/notifications/index.js'
import { consentRoutes } from './routes/consents/index.js'
import { systemRoutes } from './routes/system/index.js'
import { adminRoutes } from './routes/admin/index.js'
import { webhookRoutes } from './routes/webhooks/index.js'
import { aiRoutes } from './routes/ai/index.js'
import { searchRoutes } from './routes/search/index.js'
import { companyRoutes } from './routes/companies/index.js'
import { publicRoutes } from './routes/public/index.js'
import { recommendationRoutes } from './routes/recommendations/index.js'
import { networkRoutes } from './routes/network/index.js'
import { socialRoutes } from './routes/social/index.js'
import { messageRoutes } from './routes/messages/index.js'
import { privacyRoutes } from './routes/privacy/index.js'
import { automationRoutes } from './routes/automations/index.js'
import { intelligenceRoutes } from './routes/intelligence/index.js'
import { registerRealtimeHub } from './lib/ws-hub.js'
import { errorHandler } from './lib/error-handler.js'

function getSessionSecret(): string {
  const secret = process.env['SESSION_SECRET']
  if (secret && secret.length >= 32) return secret
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('SESSION_SECRET doit contenir au moins 32 caractères en production.')
  }
  return 'smartmatch_nexus_dev_session_secret_32_characters_minimum'
}

import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod'

export async function buildApp() {
  const app = Fastify({
    logger: false,  // Nous utilisons Pino directement pour plus de contrôle
    requestIdHeader: 'x-correlation-id',
    requestIdLogLabel: 'correlationId',
    genReqId: () => generateCorrelationId(),
    bodyLimit: 10 * 1024 * 1024,  // 10MB max pour les requêtes standard
    trustProxy: true,
  })

  // Configuration du validateur et sérialiseur Zod pour Fastify
  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)

  // ===========================================================================
  // En-têtes de sécurité HTTP (OWASP)
  // ===========================================================================
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameSrc: ["'none'"],  // Sauf pour Telegram Mini Apps (configuré séparément)
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })

  // ===========================================================================
  // CORS restrictif
  // ===========================================================================
  const allowedOrigins = (process.env['CORS_ORIGINS'] ?? 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())

  await app.register(cors, {
    origin: (origin, callback) => {
      // En développement, autoriser les requêtes sans origine, localhost et réseau local (Wi-Fi/LAN)
      if (process.env['NODE_ENV'] === 'development') {
        if (!origin || origin.includes('localhost') || origin.includes('127.0.0.1') || origin.includes('192.168.') || origin.includes('10.') || origin.includes('172.')) {
          callback(null, true)
          return
        }
      }
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true)
        return
      }
      callback(new Error(`CORS: origine non autorisée (${origin})`), false)
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-ID'],
    exposedHeaders: ['X-Correlation-ID', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  })

  // ===========================================================================
  // Limitation de débit
  // ===========================================================================
  await app.register(rateLimit, {
    global: true,
    max: Number(process.env['RATE_LIMIT_MAX_REQUESTS'] ?? 100),
    timeWindow: Number(process.env['RATE_LIMIT_WINDOW_MS'] ?? 60000),
    keyGenerator: (request) =>
      request.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ??
      request.ip ??
      'unknown',
    errorResponseBuilder: (_request, context) => ({
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: `Trop de requêtes. Réessayez dans ${Math.ceil(context.ttl / 1000)} secondes.`,
      },
    }),
  })

  // ===========================================================================
  // Cookies et sessions côté serveur
  // ===========================================================================
  const sessionSecret = getSessionSecret()

  await app.register(cookie, {
    secret: sessionSecret,
    hook: 'onRequest',
  })

  // IMPORTANT: Le nom du cookie @fastify/session doit être différent de 'sessionId'
  // pour éviter le conflit avec notre cookie d'authentification manuel
  await app.register(session, {
    secret: sessionSecret,
    saveUninitialized: false,
    cookieName: '_nexus_fx_session',
    cookie: {
      httpOnly: true,
      secure: process.env['NODE_ENV'] === 'production',
      sameSite: 'lax',
      maxAge: Number(process.env['SESSION_MAX_AGE'] ?? 86400) * 1000,
    },
    rolling: true,
  })

  // ===========================================================================
  // Upload de fichiers (multipart)
  // ===========================================================================
  await app.register(multipart, {
    limits: {
      fileSize: 10 * 1024 * 1024,  // 10MB
      files: 1,
    },
  })

  // ===========================================================================
  // Documentation OpenAPI
  // ===========================================================================
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'SmartMatch Nexus API',
        description:
          'API de la plateforme intelligente de recrutement SmartMatch Nexus',
        version: '1.0.0',
      },
      servers: [
        {
          url: process.env['API_URL'] ?? 'http://localhost:4000',
          description: 'Serveur local de développement',
        },
      ],
      components: {
        securitySchemes: {
          sessionCookie: {
            type: 'apiKey',
            in: 'cookie',
            name: 'sessionId',
          },
        },
      },
      tags: [
        { name: 'auth', description: 'Authentification et sessions' },
        { name: 'candidates', description: 'Espace candidat' },
        { name: 'recruiters', description: 'Espace recruteur' },
        { name: 'jobs', description: 'Offres d\'emploi' },
        { name: 'notifications', description: 'Notifications' },
        { name: 'consents', description: 'Consentements RGPD' },
        { name: 'admin', description: 'Administration' },
        { name: 'system', description: 'Santé et état du système' },
      ],
    },
  })

  await app.register(swaggerUi, {
    routePrefix: '/api/docs',
    uiConfig: {
      docExpansion: 'none',
      deepLinking: true,
    },
  })

  // ===========================================================================
  // Logging des requêtes avec corrélation
  // ===========================================================================
  app.addHook('onRequest', async (request, _reply) => {
    logger.info(
      {
        correlationId: request.id,
        method: request.method,
        url: request.url,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      'Requête reçue'
    )
  })

  app.addHook('onResponse', async (request, reply) => {
    logger.info(
      {
        correlationId: request.id,
        method: request.method,
        url: request.url,
        statusCode: reply.statusCode,
        responseTime: Math.round(reply.elapsedTime * 100) / 100,
      },
      'Réponse envoyée'
    )
  })

  // ===========================================================================
  // Gestionnaire d'erreurs centralisé
  // ===========================================================================
  app.setErrorHandler(errorHandler)

  // ===========================================================================
  // Routes
  // ===========================================================================
  await app.register(authRoutes, { prefix: '/api/v1/auth' })
  await app.register(candidateRoutes, { prefix: '/api/v1/candidates' })
  await app.register(recruiterRoutes, { prefix: '/api/v1/recruiter' })
  await app.register(jobRoutes, { prefix: '/api/v1/jobs' })
  await app.register(notificationRoutes, { prefix: '/api/v1/notifications' })
  await app.register(consentRoutes, { prefix: '/api/v1/consents' })
  await app.register(adminRoutes, { prefix: '/api/v1/admin' })
  await app.register(webhookRoutes, { prefix: '/api/v1/webhooks' })
  await app.register(systemRoutes, { prefix: '/api/v1/system' })
  await app.register(aiRoutes, { prefix: '/api/v1/ai' })
  await app.register(searchRoutes, { prefix: '/api/v1/search' })
  await app.register(companyRoutes, { prefix: '/api/v1/companies' })
  await app.register(publicRoutes, { prefix: '/api/v1/public' })
  await app.register(recommendationRoutes, { prefix: '/api/v1/recommendations' })
  await app.register(networkRoutes, { prefix: '/api/v1/network' })
  await app.register(socialRoutes, { prefix: '/api/v1/posts' })
  await app.register(messageRoutes, { prefix: '/api/v1/messages' })
  await app.register(privacyRoutes, { prefix: '/api/v1/privacy' })
  await app.register(automationRoutes, { prefix: '/api/v1/automations' })
  await app.register(intelligenceRoutes, { prefix: '/api/v1/intelligence' })
  await registerRealtimeHub(app)

  return app
}
