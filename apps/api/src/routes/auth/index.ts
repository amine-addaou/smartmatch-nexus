// ==============================================================================
// SmartMatch Nexus — Routes d'authentification
// POST /api/v1/auth/register
// POST /api/v1/auth/login
// POST /api/v1/auth/logout
// POST /api/v1/auth/verify-email
// POST /api/v1/auth/forgot-password
// POST /api/v1/auth/reset-password
// GET  /api/v1/auth/me
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  users,
  sessions,
  auditLogs,
  candidateProfiles,
  recruiterProfiles,
  companies,
} from '@smartmatch/database'
import {
  hashPassword,
  verifyPassword,
  needsRehash,
  generateSecureToken,
  generateUrlSafeToken,
  hashToken,
  generateOtpCode,
} from '@smartmatch/security'
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  resendVerificationSchema,
  verifyOtpSchema,
  ErrorCodes,
} from '@smartmatch/shared'
import { eq, and, gt, lt, isNull, sql } from 'drizzle-orm'
import { requireAuth } from '../../lib/auth.js'
import { logger } from '../../lib/logger.js'
import { sendVerificationEmail, sendPasswordResetEmail } from '../../services/email.js'

const routeLogger = logger.child({ module: 'auth' })

// Limites de sécurité
const MAX_LOGIN_ATTEMPTS = 10
const LOCK_DURATION_MS = 15 * 60 * 1000  // 15 minutes
const EMAIL_VERIFICATION_EXPIRES_MS = 24 * 60 * 60 * 1000  // 24h
const PASSWORD_RESET_EXPIRES_MS = 60 * 60 * 1000  // 1h

/**
 * Recherche d'utilisateur par email avec normalisation et tolérance intelligente
 * (ignore les points dans le préfixe pour les adresses Gmail, insensible à la casse)
 */
async function findUserByEmail(db: any, rawEmail: string) {
  const normalized = rawEmail.toLowerCase().trim()
  let [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.email, normalized), isNull(users.deletedAt)))
    .limit(1)

  if (!user && normalized.includes('@gmail.com')) {
    const localPart = (normalized.split('@')[0] ?? '').replace(/\./g, '')
    const allGmail = await db
      .select()
      .from(users)
      .where(and(sql`${users.email} LIKE '%@gmail.com'`, isNull(users.deletedAt)))
    const matched = allGmail.find(
      (u: any) => (u.email.toLowerCase().split('@')[0] ?? '').replace(/\./g, '') === localPart
    )
    if (matched) user = matched
  }
  return user
}

export const authRoutes: FastifyPluginAsync = async (app) => {
  // Rate limit spécifique pour les routes d'authentification
  app.addHook('onRequest', async (request, reply) => {
    // Limite plus stricte pour les routes auth
    const authPaths = ['/api/v1/auth/login', '/api/v1/auth/register', '/api/v1/auth/forgot-password']
    if (authPaths.some((p) => request.url.startsWith(p))) {
      // La limite globale s'applique — on peut ajouter une limite plus stricte ici si nécessaire
    }
  })

  // ===========================================================================
  // POST /api/v1/auth/register
  // ===========================================================================
  app.post('/register', {
    schema: {
      tags: ['auth'],
      summary: 'Créer un nouveau compte',
      body: registerSchema,
    },
    preHandler: [
      app.rateLimit({ max: 5, timeWindow: '15 minutes' }),
    ],
  }, async (request, reply) => {
    const input = registerSchema.parse(request.body)
    const db = getDatabase()
    const ip = request.ip

    // Vérification d'existence (normalisation stricte)
    const normalizedEmail = input.email.toLowerCase().trim()
    const [existingUser] = await db
      .select({ id: users.id, emailVerified: users.emailVerified, status: users.status, role: users.role })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1)

    if (existingUser) {
      if (existingUser.emailVerified || existingUser.status === 'active') {
        return reply.status(409).send({
          success: false,
          error: {
            code: ErrorCodes.CONFLICT,
            message: 'Un compte actif existe déjà avec cette adresse email. Veuillez vous connecter.',
          },
        })
      }

      // Le compte existe mais est en attente de vérification :
      // On met à jour le mot de passe, génère un nouvel OTP et renvoie l'email
      const passwordHash = await hashPassword(input.password)
      const verificationExpiresAt = new Date(Date.now() + EMAIL_VERIFICATION_EXPIRES_MS)
      const otpCode = generateOtpCode()
      const otpHash = hashToken(`otp:${otpCode}`)

      const verificationToken = generateUrlSafeToken(48)
      const verificationTokenHash = hashToken(verificationToken)
      await db
        .update(users)
        .set({
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          emailVerificationToken: verificationTokenHash,
          emailVerificationExpiresAt: verificationExpiresAt,
          passwordResetToken: otpHash,
          passwordResetExpiresAt: verificationExpiresAt,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingUser.id))

      const emailDelivered = await Promise.race<boolean>([
        sendVerificationEmail(input.email, verificationToken, input.firstName, otpCode).catch((err) => {
          routeLogger.error({ err, userId: existingUser.id }, 'Échec envoi email de vérification')
          return false
        }),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 12000)),
      ])

      return reply.status(200).send({
        success: true,
        data: {
          message: 'Un nouveau code de confirmation a été envoyé à votre adresse email.',
          userId: existingUser.id,
          email: input.email,
          role: existingUser.role,
          emailDelivered,
        },
      })
    }

    // Hachage du mot de passe
    const passwordHash = await hashPassword(input.password)

    // Génération du token de vérification email
    const verificationToken = generateUrlSafeToken(48)
    const verificationTokenHash = hashToken(verificationToken)
    const verificationExpiresAt = new Date(Date.now() + EMAIL_VERIFICATION_EXPIRES_MS)

    // Génération de l'OTP à 6 chiffres (stocké haché avec préfixe pour distinguer du token URL)
    const otpCode = generateOtpCode()
    const otpHash = hashToken(`otp:${otpCode}`)

    // Création de l'utilisateur
    const [newUser] = await db
      .insert(users)
      .values({
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        role: input.role,
        status: 'pending_verification',
        emailVerificationToken: verificationTokenHash,
        emailVerificationExpiresAt: verificationExpiresAt,
      })
      .returning({ id: users.id, email: users.email, role: users.role })

    if (!newUser) {
      throw new Error('Échec de la création du compte')
    }

    // Création du profil selon le rôle
    if (input.role === 'candidate') {
      await db.insert(candidateProfiles).values({
        userId: newUser.id,
        ghostModeEnabled: input.ghostModeEnabled ?? false,
      })
    } else if (input.role === 'recruiter') {
      let companyId: string | undefined = undefined
      if (input.companyName) {
        const slug = input.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `company-${Date.now().toString(36)}`
        const [comp] = await db
          .insert(companies)
          .values({
            name: input.companyName,
            slug,
            status: 'active',
          })
          .onConflictDoNothing()
          .returning({ id: companies.id })
        companyId = comp?.id
      }

      await db.insert(recruiterProfiles).values({
        userId: newUser.id,
        ...(companyId ? { companyId } : {}),
      })
    }

    // Stockage du hash OTP dans la base de données (champ password_reset_token réutilisé pour OTP)
    await db.update(users).set({
      passwordResetToken: otpHash,
      passwordResetExpiresAt: verificationExpiresAt,
    }).where(eq(users.id, newUser.id))

    // Envoi de l'email de vérification avec OTP (attendu avant réponse pour éviter le gel serverless)
    await Promise.race<boolean>([
      sendVerificationEmail(newUser.email, verificationToken, input.firstName, otpCode).catch((err) => {
        routeLogger.error({ err, userId: newUser.id }, 'Échec envoi email de vérification')
        return false
      }),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 12000)),
    ])

    // Journal d'audit
    await db.insert(auditLogs).values({
      userId: newUser.id,
      action: 'user_register',
      ipAddress: ip,
      userAgent: request.headers['user-agent'] ?? null,
      context: { role: input.role },
      success: true,
    })

    routeLogger.info({ userId: newUser.id, role: newUser.role }, 'Nouveau compte créé')

    return reply.status(201).send({
      success: true,
      data: {
        message: 'Compte créé. Vérifiez votre adresse email pour activer votre compte.',
        userId: newUser.id,
        email: newUser.email,
        role: newUser.role,
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/auth/login
  // ===========================================================================
  app.post('/login', {
    schema: {
      tags: ['auth'],
      summary: 'Se connecter',
    },
    preHandler: [
      app.rateLimit({ max: Number(process.env['RATE_LIMIT_AUTH_MAX'] ?? 10), timeWindow: '15 minutes' }),
    ],
  }, async (request, reply) => {
    const input = loginSchema.parse(request.body)
    const db = getDatabase()
    const ip = request.ip
    const now = new Date()

    // Récupération de l'utilisateur avec tolérance email intelligente
    const user = await findUserByEmail(db, input.email)

    // Réponse identique si l'utilisateur n'existe pas (anti-énumération)
    if (!user) {
      await new Promise((r) => setTimeout(r, 200 + Math.random() * 100))
      void db.insert(auditLogs).values({
        action: 'user_login_failed',
        ipAddress: ip,
        context: { reason: 'user_not_found' },
        success: false,
      }).catch(() => {})

      return reply.status(401).send({
        success: false,
        error: { code: ErrorCodes.INVALID_CREDENTIALS, message: 'Email ou mot de passe incorrect' },
      })
    }

    // Vérification du verrouillage de compte
    if (user.lockedUntil && user.lockedUntil > now) {
      const remainingSeconds = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000)
      return reply.status(401).send({
        success: false,
        error: {
          code: ErrorCodes.ACCOUNT_LOCKED,
          message: `Compte temporairement verrouillé. Réessayez dans ${remainingSeconds} secondes.`,
        },
      })
    }

    // Le compte sans mot de passe est un compte OAuth uniquement
    if (!user.passwordHash) {
      return reply.status(401).send({
        success: false,
        error: {
          code: ErrorCodes.INVALID_CREDENTIALS,
          message: 'Ce compte utilise une connexion externe (Google/GitHub). Utilisez ce moyen de connexion.',
        },
      })
    }

    // Vérification du mot de passe Argon2id
    const isValid = await verifyPassword(user.passwordHash, input.password)

    if (!isValid) {
      const newAttempts = (user.failedLoginAttempts ?? 0) + 1
      const shouldLock = newAttempts >= MAX_LOGIN_ATTEMPTS

      await db
        .update(users)
        .set({
          failedLoginAttempts: newAttempts,
          lockedUntil: shouldLock ? new Date(Date.now() + LOCK_DURATION_MS) : null,
          updatedAt: now,
        })
        .where(eq(users.id, user.id))

      void db.insert(auditLogs).values({
        userId: user.id,
        action: 'user_login_failed',
        ipAddress: ip,
        context: { attempts: newAttempts, locked: shouldLock },
        success: false,
      }).catch(() => {})

      return reply.status(401).send({
        success: false,
        error: {
          code: ErrorCodes.INVALID_CREDENTIALS,
          message: shouldLock
            ? `Trop de tentatives échouées. Compte verrouillé pour ${LOCK_DURATION_MS / 60000} minutes.`
            : 'Email ou mot de passe incorrect',
        },
      })
    }

    // Email vérifié requis
    if (!user.emailVerified) {
      return reply.status(401).send({
        success: false,
        error: {
          code: ErrorCodes.EMAIL_NOT_VERIFIED,
          message: 'Veuillez vérifier votre adresse email avant de vous connecter.',
          details: { email: user.email },
        },
      })
    }

    // Compte actif requis
    if (user.status !== 'active') {
      return reply.status(401).send({
        success: false,
        error: {
          code: ErrorCodes.ACCOUNT_LOCKED,
          message: 'Votre compte a été suspendu. Contactez le support.',
        },
      })
    }

    // Création de la session
    const sessionToken = generateSecureToken(32)
    const sessionTokenHash = hashToken(sessionToken)
    const sessionExpiresAt = new Date(
      Date.now() + Number(process.env['SESSION_MAX_AGE'] ?? 86400) * 1000
    )

    await db.insert(sessions).values({
      userId: user.id,
      token: sessionTokenHash,
      ipAddress: ip,
      userAgent: request.headers['user-agent'] ?? null,
      expiresAt: sessionExpiresAt,
    })

    // Mise à jour du profil de connexion et réinitialisation des tentatives
    await db
      .update(users)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        lastLoginIp: ip,
        updatedAt: now,
      })
      .where(eq(users.id, user.id))

    // Rehash si les paramètres ont changé
    if (await needsRehash(user.passwordHash)) {
      const newHash = await hashPassword(input.password)
      await db.update(users).set({ passwordHash: newHash }).where(eq(users.id, user.id))
    }

    void db.insert(auditLogs).values({
      userId: user.id,
      action: 'user_login',
      ipAddress: ip,
      userAgent: request.headers['user-agent'] ?? null,
      success: true,
    }).catch(() => {})

    routeLogger.info({ userId: user.id }, 'Connexion réussie')

    // Cookie de session sécurisé (respecte SESSION_SECURE et HTTP local)
    const isSecureCookie =
      process.env['SESSION_SECURE'] === 'true' ||
      (process.env['NODE_ENV'] === 'production' && request.protocol === 'https')

    reply.setCookie('sessionId', sessionToken, {
      httpOnly: true,
      secure: isSecureCookie,
      sameSite: 'lax',
      maxAge: Number(process.env['SESSION_MAX_AGE'] ?? 86400),
      path: '/',
    })

    return reply.send({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          subscriptionPlan: user.subscriptionPlan,
          subscriptionStatus: user.subscriptionStatus,
        },
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/auth/logout
  // ===========================================================================
  app.post('/logout', {
    schema: { tags: ['auth'], summary: 'Se déconnecter' },
    preHandler: [requireAuth],
  }, async (request, reply) => {
    if (!request.sessionId) {
      return reply.status(400).send({
        success: false,
        error: { code: ErrorCodes.UNAUTHORIZED, message: 'Aucune session active' },
      })
    }

    const db = getDatabase()

    // Révocation de la session côté serveur
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.id, request.sessionId))

    void db.insert(auditLogs).values({
      userId: request.currentUser!.id,
      action: 'user_logout',
      ipAddress: request.ip,
      success: true,
    }).catch(() => {})

    // Suppression du cookie
    reply.clearCookie('sessionId', { path: '/' })

    return reply.send({ success: true, data: { message: 'Déconnexion réussie' } })
  })

  // ===========================================================================
  // GET /api/v1/auth/me — Profil de l'utilisateur connecté
  // ===========================================================================
  app.get('/me', {
    schema: { tags: ['auth'], summary: 'Profil de l\'utilisateur connecté' },
    preHandler: [requireAuth],
  }, async (request, reply) => {
    const db = getDatabase()
    // Fetch candidateProfileId if the user is a candidate
    let candidateProfileId: string | null = null
    if (request.currentUser?.role === 'candidate') {
      const [cp] = await db
        .select({ id: candidateProfiles.id })
        .from(candidateProfiles)
        .where(eq(candidateProfiles.userId, request.currentUser.id))
        .limit(1)
      if (cp) candidateProfileId = cp.id
    }

    return reply.send({
      success: true,
      data: {
        user: {
          ...request.currentUser,
          candidateProfileId,
        },
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/auth/verify-email
  // ===========================================================================
  app.post('/verify-email', {
    schema: {
      tags: ['auth'],
      summary: 'Vérifier l\'adresse email',
      body: z.object({ token: z.string().min(1) }),
    },
  }, async (request, reply) => {
    const { token } = z.object({ token: z.string().min(1) }).parse(request.body)
    const db = getDatabase()
    const tokenHash = hashToken(token)
    const now = new Date()

    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        emailVerified: users.emailVerified,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        subscriptionPlan: users.subscriptionPlan,
        subscriptionStatus: users.subscriptionStatus,
      })
      .from(users)
      .where(
        and(
          eq(users.emailVerificationToken, tokenHash),
          gt(users.emailVerificationExpiresAt, now),
          isNull(users.deletedAt)
        )
      )
      .limit(1)

    if (!user) {
      return reply.status(400).send({
        success: false,
        error: {
          code: ErrorCodes.INVALID_TOKEN,
          message: 'Token de vérification invalide ou expiré',
        },
      })
    }

    if (!user.emailVerified) {
      await db
        .update(users)
        .set({
          emailVerified: true,
          status: 'active',
          emailVerificationToken: null,
          emailVerificationExpiresAt: null,
          updatedAt: now,
        })
        .where(eq(users.id, user.id))
    }

    void db.insert(auditLogs).values({
      userId: user.id,
      action: 'user_email_verified',
      ipAddress: request.ip,
      success: true,
    }).catch(() => {})

    routeLogger.info({ userId: user.id }, 'Email vérifié avec succès')

    // Création automatique de la session pour un onboarding immédiat
    const sessionToken = generateSecureToken(32)
    const sessionTokenHash = hashToken(sessionToken)
    const sessionExpiresAt = new Date(
      Date.now() + Number(process.env['SESSION_MAX_AGE'] ?? 86400) * 1000
    )

    await db.insert(sessions).values({
      userId: user.id,
      token: sessionTokenHash,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] ?? null,
      expiresAt: sessionExpiresAt,
    })

    const isSecureCookie =
      process.env['SESSION_SECURE'] === 'true' ||
      (process.env['NODE_ENV'] === 'production' && request.protocol === 'https')

    reply.setCookie('sessionId', sessionToken, {
      httpOnly: true,
      secure: isSecureCookie,
      sameSite: 'lax',
      maxAge: Number(process.env['SESSION_MAX_AGE'] ?? 86400),
      path: '/',
    })

    return reply.send({
      success: true,
      data: {
        message: 'Email vérifié avec succès. Votre compte est activé.',
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          subscriptionPlan: user.subscriptionPlan,
          subscriptionStatus: user.subscriptionStatus,
        },
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/auth/verify-otp — Vérification par code OTP 6 chiffres
  // ===========================================================================
  app.post('/verify-otp', {
    schema: {
      tags: ['auth'],
      summary: 'Vérifier le compte avec un code OTP à 6 chiffres',
      body: verifyOtpSchema,
    },
  }, async (request, reply) => {
    const { email, otp } = verifyOtpSchema.parse(request.body)
    const db = getDatabase()
    const otpHash = hashToken(`otp:${otp}`)
    const now = new Date()

    const user = await findUserByEmail(db, email)

    if (!user) {
      return reply.status(400).send({
        success: false,
        error: { code: 'INVALID_OTP', message: 'Code de confirmation incorrect ou expiré. Vérifiez votre boîte mail.' },
      })
    }

    // Vérification stricte de l'OTP : le code doit correspondre au hash enregistré et être non expiré
    const otpValid = user.passwordResetToken === otpHash
    const otpNotExpired = user.passwordResetExpiresAt && user.passwordResetExpiresAt > now

    if (!otpValid || !otpNotExpired) {
      return reply.status(400).send({
        success: false,
        error: { code: 'INVALID_OTP', message: 'Code de confirmation incorrect ou expiré. Veuillez vérifier et réessayer.' },
      })
    }

    // Activation du compte
    await db
      .update(users)
      .set({
        emailVerified: true,
        status: 'active',
        emailVerificationToken: null,
        emailVerificationExpiresAt: null,
        passwordResetToken: null,
        passwordResetExpiresAt: null,
        updatedAt: now,
      })
      .where(eq(users.id, user.id))

    // Création de session
    const sessionToken = generateUrlSafeToken(64)
    const sessionTokenHash = hashToken(sessionToken)
    const sessionExpiresAt = new Date(
      Date.now() + Number(process.env['SESSION_MAX_AGE'] ?? 86400) * 1000
    )

    await db.insert(sessions).values({
      userId: user.id,
      token: sessionTokenHash,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] ?? null,
      expiresAt: sessionExpiresAt,
    })

    const isSecureCookie =
      process.env['SESSION_SECURE'] === 'true' ||
      (process.env['NODE_ENV'] === 'production' && request.protocol === 'https')

    reply.setCookie('sessionId', sessionToken, {
      httpOnly: true,
      secure: isSecureCookie,
      sameSite: 'lax',
      maxAge: Number(process.env['SESSION_MAX_AGE'] ?? 86400),
      path: '/',
    })

    void db.insert(auditLogs).values({
      userId: user.id,
      action: 'user_email_verified',
      ipAddress: request.ip,
      context: { method: 'otp' },
      success: true,
    }).catch(() => {})

    routeLogger.info({ userId: user.id, method: 'otp' }, 'Compte activé par OTP')

    return reply.send({
      success: true,
      data: {
        message: 'Votre compte est activé avec succès.',
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          subscriptionPlan: user.subscriptionPlan,
          subscriptionStatus: user.subscriptionStatus,
        },
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/auth/resend-verification
  // ===========================================================================
  app.post('/resend-verification', {
    schema: {
      tags: ['auth'],
      summary: 'Renvoyer l\'email de vérification',
      body: resendVerificationSchema,
    },
    preHandler: [
      app.rateLimit({ max: 3, timeWindow: '15 minutes' }),
    ],
  }, async (request, reply) => {
    const { email } = resendVerificationSchema.parse(request.body)
    const db = getDatabase()

    // Délai constant anti-timing / anti-énumération
    await new Promise((r) => setTimeout(r, 150 + Math.random() * 100))

    const user = await findUserByEmail(db, email)

    const successResponse = {
      success: true,
      data: {
        message: 'Si un compte non vérifié existe avec cette adresse, un nouvel email de confirmation a été envoyé.',
      },
    }

    if (!user || user.emailVerified) {
      return reply.send(successResponse)
    }

    const verificationToken = generateUrlSafeToken(48)
    const verificationTokenHash = hashToken(verificationToken)
    const verificationExpiresAt = new Date(Date.now() + EMAIL_VERIFICATION_EXPIRES_MS)
    const otpCode = generateOtpCode()
    const otpHash = hashToken(`otp:${otpCode}`)

    await db
      .update(users)
      .set({
        emailVerificationToken: verificationTokenHash,
        emailVerificationExpiresAt: verificationExpiresAt,
        passwordResetToken: otpHash,
        passwordResetExpiresAt: verificationExpiresAt,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))

    await Promise.race<boolean>([
      sendVerificationEmail(user.email, verificationToken, user.firstName, otpCode).catch((err) => {
        routeLogger.error({ err, userId: user.id }, 'Échec renvoi email de vérification')
        return false
      }),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 12000)),
    ])

    return reply.send(successResponse)
  })

  // ===========================================================================
  // POST /api/v1/auth/forgot-password
  // ===========================================================================
  app.post('/forgot-password', {
    schema: {
      tags: ['auth'],
      summary: 'Demander la réinitialisation du mot de passe',
      body: forgotPasswordSchema,
    },
    preHandler: [
      app.rateLimit({ max: Number(process.env['RATE_LIMIT_AUTH_MAX'] ?? 10), timeWindow: '15 minutes' }),
    ],
  }, async (request, reply) => {
    const { email } = forgotPasswordSchema.parse(request.body)
    const db = getDatabase()

    // Délai constant pour éviter l'énumération d'emails
    await new Promise((r) => setTimeout(r, 150 + Math.random() * 80))

    const user = await findUserByEmail(db, email)

    // Réponse identique qu'il existe ou non en production
    const successResponse = {
      success: true,
      data: {
        message: 'Si un compte existe avec cet email, un code de réinitialisation à 6 chiffres a été envoyé.',
      },
    }

    if (!user) {
      return reply.send(successResponse)
    }

    const resetToken = generateUrlSafeToken(48)
    const resetTokenHash = hashToken(resetToken)
    const resetExpiresAt = new Date(Date.now() + PASSWORD_RESET_EXPIRES_MS)
    const otpCode = generateOtpCode()
    const otpHash = hashToken(`reset-otp:${otpCode}`)

    await db
      .update(users)
      .set({
        passwordResetToken: `${resetTokenHash}:${otpHash}`,
        passwordResetExpiresAt: resetExpiresAt,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))

    const delivered = await Promise.race<boolean>([
      sendPasswordResetEmail(user.email, resetToken, user.firstName ?? '', otpCode).catch(() => false),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 12000)),
    ])

    if (!delivered && process.env['NODE_ENV'] !== 'production') {
      routeLogger.warn(
        { userId: user.id, email: user.email },
        'SMTP indisponible en développement : code OTP de réinitialisation généré localement'
      )
      return reply.send({
        success: true,
        data: {
          message: 'Serveur SMTP injoignable en mode développement : utilisez le code local affiché ci-dessous.',
          emailDelivered: false,
          devOtp: otpCode,
        },
      })
    }

    return reply.send({
      success: true,
      data: {
        ...successResponse.data,
        emailDelivered: delivered,
      },
    })
  })

  // ===========================================================================
  // POST /api/v1/auth/reset-password
  // ===========================================================================
  app.post('/reset-password', {
    schema: {
      tags: ['auth'],
      summary: 'Réinitialiser le mot de passe',
      body: resetPasswordSchema,
    },
  }, async (request, reply) => {
    const input = resetPasswordSchema.parse(request.body)
    const db = getDatabase()
    const now = new Date()

    let user: { id: string } | undefined

    if (input.token) {
      const tokenHash = hashToken(input.token)
      const usersFound = await db
        .select({ id: users.id, passwordResetToken: users.passwordResetToken, passwordResetExpiresAt: users.passwordResetExpiresAt })
        .from(users)
        .where(
          and(
            gt(users.passwordResetExpiresAt, now),
            isNull(users.deletedAt)
          )
        )
      user = usersFound.find((u) => u.passwordResetToken === tokenHash || u.passwordResetToken?.startsWith(tokenHash + ':'))
    } else if (input.otp && input.email) {
      const otpHash = hashToken(`reset-otp:${input.otp}`)
      const candidateUser = await findUserByEmail(db, input.email)

      if (
        candidateUser &&
        candidateUser.passwordResetToken &&
        candidateUser.passwordResetExpiresAt &&
        candidateUser.passwordResetExpiresAt > now
      ) {
        if (
          candidateUser.passwordResetToken === otpHash ||
          candidateUser.passwordResetToken?.endsWith(':' + otpHash)
        ) {
          user = candidateUser
        }
      }
    }

    if (!user) {
      return reply.status(400).send({
        success: false,
        error: {
          code: ErrorCodes.INVALID_TOKEN,
          message: 'Code ou lien de réinitialisation invalide ou expiré',
        },
      })
    }

    const passwordHash = await hashPassword(input.password)

    await db
      .update(users)
      .set({
        passwordHash,
        passwordResetToken: null,
        passwordResetExpiresAt: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: now,
      })
      .where(eq(users.id, user.id))

    // Révoquer toutes les sessions existantes
    await db
      .update(sessions)
      .set({ revokedAt: now })
      .where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)))

    void db.insert(auditLogs).values({
      userId: user.id,
      action: 'user_password_reset',
      ipAddress: request.ip,
      success: true,
    }).catch(() => {})

    routeLogger.info({ userId: user.id }, 'Mot de passe réinitialisé')

    return reply.send({
      success: true,
      data: {
        message: 'Mot de passe réinitialisé. Toutes vos sessions ont été révoquées. Reconnectez-vous.',
      },
    })
  })
}
