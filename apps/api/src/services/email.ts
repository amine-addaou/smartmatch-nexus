// ==============================================================================
// SmartMatch Nexus — Production Transactional Email Service
// Warm Editorial Light-Compatible Templates • Idempotency • Delivery Tracking
// Supports SMTP (Gmail App Password, Brevo, Resend SMTP, MailHog local)
// ==============================================================================

import { createHash, randomUUID } from 'crypto'
import nodemailer from 'nodemailer'
import { logger } from '../lib/logger.js'

const emailLogger = logger.child({ module: 'email-service' })

export type EmailDeliveryStatus =
  | 'queued'
  | 'processing'
  | 'accepted_by_provider'
  | 'delivered'
  | 'bounced'
  | 'complained'
  | 'failed'
  | 'suppressed'

export interface EmailAttachment {
  filename: string
  content: string | Buffer
  contentType?: string
}

export interface EmailOptions {
  to: string
  subject: string
  text: string
  html: string
  template?: string | undefined
  idempotencyKey?: string | undefined
  from?: string | undefined
  replyTo?: string | undefined
  attachments?: EmailAttachment[] | undefined
}

export interface EmailDeliveryRecord {
  id: string
  template: string
  recipientHash: string
  recipientDomain: string
  status: EmailDeliveryStatus
  provider: string
  messageId?: string | undefined
  error?: string | undefined
  createdAt: string
}

let transporter: nodemailer.Transporter | null = null

// Sanitized delivery audit log (no tokens, no OTPs, no plaintext emails or bodies)
const deliveryHistory: EmailDeliveryRecord[] = []
const MAX_HISTORY = 200

// Idempotency cache: key -> expiresAt timestamp
const recentIdempotencyKeys = new Map<string, number>()
const IDEMPOTENCY_TTL_MS = 15 * 60 * 1000

// Suppressed addresses (hashed lowercase emails that permanently bounced or complained)
const suppressedRecipients = new Set<string>()

function hashEmail(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 16)
}

function getEmailDomain(email: string): string {
  const parts = email.trim().toLowerCase().split('@')
  return parts[1] || 'unknown'
}

function recordDelivery(entry: EmailDeliveryRecord): void {
  deliveryHistory.unshift(entry)
  if (deliveryHistory.length > MAX_HISTORY) {
    deliveryHistory.length = MAX_HISTORY
  }
}

export function suppressEmailAddress(email: string, reason: 'bounced' | 'complained'): void {
  const h = hashEmail(email)
  suppressedRecipients.add(h)
  recordDelivery({
    id: randomUUID(),
    template: 'suppression_event',
    recipientHash: h,
    recipientDomain: getEmailDomain(email),
    status: reason,
    provider: process.env['SMTP_HOST'] || 'unconfigured',
    createdAt: new Date().toISOString(),
  })
  emailLogger.warn({ recipientHash: h, reason }, 'Adresse email ajoutée à la liste de suppression')
}

/**
 * Résout l'URL publique de l'application de manière centralisée.
 * En production, avertit si APP_URL est absent ou pointe vers localhost.
 */
export function getPublicAppUrl(): string {
  const raw =
    process.env['APP_URL'] ||
    process.env['NEXT_PUBLIC_APP_URL'] ||
    (process.env['NODE_ENV'] === 'production' ? '' : 'http://localhost:3000')

  const cleaned = raw.trim().replace(/\/+$/, '')

  if (process.env['NODE_ENV'] === 'production') {
    if (!cleaned || /localhost|127\.0\.0\.1/i.test(cleaned)) {
      emailLogger.error(
        { configuredUrl: cleaned || '(empty)' },
        'APP_URL de production manquant ou invalide (localhost interdit en production)'
      )
    }
  }

  return cleaned || 'http://localhost:3000'
}

function getFromHeader(customFrom?: string): string {
  if (customFrom) return customFrom
  const fromName = (process.env['EMAIL_FROM_NAME'] ?? 'SmartMatch Nexus').replace(/"/g, '')
  const host = (process.env['SMTP_HOST'] ?? '').toLowerCase()
  const smtpUser = process.env['SMTP_USER']?.trim()

  // Alignement SPF/DKIM/DMARC obligatoire pour Gmail SMTP :
  // l'adresse d'expéditeur doit correspondre au compte authentifié pour arriver en Boîte de réception (jamais en Spam).
  if (host.includes('gmail.com') && smtpUser) {
    return `"${fromName}" <${smtpUser}>`
  }

  if (process.env['EMAIL_FROM']) return process.env['EMAIL_FROM']
  const fromAddr =
    process.env['EMAIL_FROM_ADDRESS'] ??
    smtpUser ??
    'no-reply@smartmatch-nexus.com'
  return `"${fromName}" <${fromAddr}>`
}

function buildTransporter(): nodemailer.Transporter | null {
  const host = process.env['SMTP_HOST']
  const port = Number(process.env['SMTP_PORT'] ?? 587)
  const user = process.env['SMTP_USER'] || process.env['EMAIL_FROM_ADDRESS']
  const pass = process.env['SMTP_PASS']
  const secure = process.env['SMTP_SECURE'] === 'true' || port === 465

  if (host && user && pass) {
    return nodemailer.createTransport({
      host,
      port,
      secure,
      requireTLS: !secure,
      auth: { user, pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      tls: {
        rejectUnauthorized: process.env['NODE_ENV'] === 'production',
      },
    })
  }

  // MailHog / local SMTP sans authentification uniquement en développement
  if (
    process.env['NODE_ENV'] !== 'production' &&
    host &&
    (host === 'localhost' || host === '127.0.0.1' || host === 'mailhog')
  ) {
    return nodemailer.createTransport({
      host,
      port,
      secure: false,
      ignoreTLS: true,
    })
  }

  return null
}

export function getTransporter(): nodemailer.Transporter | null {
  // En environnement serverless (Vercel), ne pas réutiliser un socket figé entre deux invocations
  if (process.env['VERCEL']) {
    return buildTransporter()
  }
  if (transporter) return transporter
  transporter = buildTransporter()
  return transporter
}

export async function verifySmtpConnection(): Promise<{ ok: boolean; provider: string; error?: string }> {
  const provider = process.env['SMTP_HOST'] || 'unconfigured'
  const transport = getTransporter()
  if (!transport) {
    return { ok: false, provider, error: 'SMTP non configuré (SMTP_HOST/SMTP_USER/SMTP_PASS manquants)' }
  }
  try {
    await transport.verify()
    return { ok: true, provider }
  } catch (err) {
    return { ok: false, provider, error: (err as Error).message }
  }
}

export function getEmailServiceHealth() {
  const host = process.env['SMTP_HOST'] || null
  const port = Number(process.env['SMTP_PORT'] ?? 587)
  const fromAddress =
    process.env['EMAIL_FROM_ADDRESS'] ||
    process.env['SMTP_USER'] ||
    'no-reply@smartmatch-nexus.com'
  const sendingDomain = getEmailDomain(fromAddress)
  const appUrl = getPublicAppUrl()

  const counts = {
    total: deliveryHistory.length,
    accepted: deliveryHistory.filter((d) => d.status === 'accepted_by_provider' || d.status === 'delivered').length,
    failed: deliveryHistory.filter((d) => d.status === 'failed').length,
    suppressed: deliveryHistory.filter((d) => d.status === 'suppressed' || d.status === 'bounced' || d.status === 'complained').length,
  }

  return {
    configured: Boolean(getTransporter()),
    provider: host || 'unconfigured',
    port,
    sendingDomain,
    isPublicAppUrlValid: !/localhost|127\.0\.0\.1/i.test(appUrl),
    counts,
    recentEvents: deliveryHistory.slice(0, 20),
  }
}

export async function sendEmail(options: EmailOptions): Promise<boolean> {
  const recipient = options.to.trim()
  const recipientHash = hashEmail(recipient)
  const recipientDomain = getEmailDomain(recipient)
  const template = options.template || 'transactional'
  const provider = process.env['SMTP_HOST'] || 'unconfigured'

  // Validation basique d'adresse
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    recordDelivery({
      id: randomUUID(),
      template,
      recipientHash,
      recipientDomain,
      status: 'failed',
      provider,
      error: 'Adresse email destinataire invalide',
      createdAt: new Date().toISOString(),
    })
    return false
  }

  // Respect de la liste de suppression (rebonds permanents / plaintes)
  if (suppressedRecipients.has(recipientHash)) {
    recordDelivery({
      id: randomUUID(),
      template,
      recipientHash,
      recipientDomain,
      status: 'suppressed',
      provider,
      error: 'Destinataire présent en liste de suppression',
      createdAt: new Date().toISOString(),
    })
    emailLogger.warn({ recipientHash, template }, 'Envoi ignoré : adresse en liste de suppression')
    return false
  }

  // Protection d'idempotence (évite les doublons lors de retries)
  if (options.idempotencyKey) {
    const now = Date.now()
    const expires = recentIdempotencyKeys.get(options.idempotencyKey)
    if (expires && expires > now) {
      emailLogger.info({ idempotencyKey: options.idempotencyKey, template }, 'Email déjà traité (idempotence)')
      return true
    }
    recentIdempotencyKeys.set(options.idempotencyKey, now + IDEMPOTENCY_TTL_MS)
  }

  const transport = getTransporter()

  if (!transport) {
    const isProd = process.env['NODE_ENV'] === 'production'
    recordDelivery({
      id: randomUUID(),
      template,
      recipientHash,
      recipientDomain,
      status: 'failed',
      provider: 'unconfigured',
      error: 'Aucun serveur SMTP configuré',
      createdAt: new Date().toISOString(),
    })
    emailLogger.warn(
      { recipientDomain, template },
      '[EMAIL] Aucun serveur SMTP configuré — impossible de transmettre l\'email.'
    )
    return !isProd
  }

  try {
    const replyTo = options.replyTo || process.env['SMTP_USER'] || undefined
    const info = await transport.sendMail({
      from: getFromHeader(options.from),
      replyTo,
      to: recipient,
      subject: options.subject,
      text: options.text,
      html: options.html,
      attachments: options.attachments,
      headers: {
        'X-Auto-Response-Suppress': 'OOF, AutoReply',
        'X-Entity-Ref-ID': randomUUID(),
      },
    })

    recordDelivery({
      id: randomUUID(),
      template,
      recipientHash,
      recipientDomain,
      status: 'accepted_by_provider',
      provider,
      messageId: info.messageId,
      createdAt: new Date().toISOString(),
    })

    emailLogger.info(
      { messageId: info.messageId, recipientDomain, template },
      'Email accepté par le fournisseur SMTP'
    )
    return true
  } catch (err) {
    const msg = (err as Error).message || 'Erreur SMTP inconnue'
    recordDelivery({
      id: randomUUID(),
      template,
      recipientHash,
      recipientDomain,
      status: 'failed',
      provider,
      error: msg,
      createdAt: new Date().toISOString(),
    })
    emailLogger.error({ err: msg, recipientDomain, template }, 'Échec d\'envoi SMTP')
    return false
  } finally {
    if (process.env['VERCEL']) {
      transport.close()
    }
  }
}

/**
 * Gabarit HTML éditorial chaleureux (compatible Gmail, Outlook, Apple Mail, Light & Dark)
 */
function renderEditorialTemplate({
  title,
  preheader,
  contentHtml,
  actionButton,
  secondaryLink,
  securityNotice,
}: {
  title: string
  preheader: string
  contentHtml: string
  actionButton?: { label: string; url: string }
  secondaryLink?: { label: string; url: string }
  securityNotice: string
}): string {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF8F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#121214;-webkit-font-smoothing:antialiased;">
  <div style="display:none;font-size:1px;color:#FAF8F4;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">
    ${preheader}
  </div>
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#FAF8F4;padding:36px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:580px;background-color:#FFFFFF;border:1px solid #E7E2D8;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="padding:28px 34px 20px;border-bottom:1px solid #F0ECE3;text-align:left;">
              <div style="font-size:20px;font-weight:800;letter-spacing:-0.4px;color:#121214;">
                SmartMatch <span style="color:#B45309;font-style:italic;font-family:Georgia,serif;font-weight:400;">Nexus</span>
              </div>
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.2px;color:#78716C;margin-top:4px;">
                Carrière, Réseau &amp; Recrutement Intelligent
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 34px;line-height:1.65;font-size:15px;color:#44403C;">
              <h1 style="font-size:22px;font-weight:800;color:#121214;margin:0 0 16px 0;letter-spacing:-0.3px;">
                ${title}
              </h1>
              ${contentHtml}
              ${
                actionButton
                  ? `<div style="text-align:center;margin:28px 0;">
                      <a href="${actionButton.url}" target="_blank" style="display:inline-block;background-color:#121214;color:#FAF8F4;font-weight:700;font-size:15px;text-decoration:none;padding:13px 28px;border-radius:11px;">
                        ${actionButton.label}
                      </a>
                    </div>`
                  : ''
              }
              ${
                secondaryLink
                  ? `<p style="font-size:13px;color:#78716C;margin:22px 0 8px 0;">${secondaryLink.label} :</p>
                    <div style="background-color:#FAF8F4;border:1px solid #E7E2D8;border-radius:10px;padding:12px 14px;word-break:break-all;font-family:monospace;font-size:12px;">
                      <a href="${secondaryLink.url}" target="_blank" style="color:#B45309;text-decoration:underline;word-break:break-all;">${secondaryLink.url}</a>
                    </div>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding:22px 34px;border-top:1px solid #F0ECE3;background-color:#FAF8F4;font-size:12px;color:#78716C;line-height:1.55;">
              <p style="margin:0 0 8px 0;color:#57534E;">${securityNotice}</p>
              <p style="margin:0;font-size:11px;color:#A8A29E;">
                SmartMatch Nexus • Message transactionnel sécurisé
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export async function sendVerificationEmail(
  email: string,
  token: string,
  firstName?: string | null,
  otpCode?: string
): Promise<boolean> {
  const appUrl = getPublicAppUrl()
  const hasToken = Boolean(token && token.trim().length > 0)
  const verifyUrl = hasToken ? `${appUrl}/verify-email?token=${encodeURIComponent(token)}` : ''
  const greeting = firstName ? `Bonjour ${firstName},` : 'Bonjour,'
  const formattedOtp = otpCode ? `${otpCode.slice(0, 3)} ${otpCode.slice(3)}` : '------'

  const subject = `Votre code de confirmation SmartMatch Nexus : ${formattedOtp}`

  const text = [
    greeting,
    '',
    'Bienvenue sur SmartMatch Nexus.',
    '',
    'Voici votre code de confirmation à 6 chiffres :',
    `  ${formattedOtp}`,
    '',
    ...(hasToken
      ? [
          'Vous pouvez saisir ce code sur votre écran d\'inscription ou confirmer directement via ce lien :',
          verifyUrl,
          '',
        ]
      : ['Saisissez ce code sur votre écran d\'inscription pour activer votre espace.', '']),
    'Ce code est valable 24 heures.',
    'Si vous n\'êtes pas à l\'origine de cette inscription, ignorez simplement ce message.',
    '',
    'Cordialement,',
    'L\'équipe SmartMatch Nexus',
  ].join('\n')

  const otpDigits = (otpCode || '------')
    .split('')
    .map(
      (d) =>
        `<td style="width:48px;height:56px;text-align:center;vertical-align:middle;background-color:#FAF8F4;border:1.5px solid #B45309;border-radius:10px;font-size:26px;font-weight:800;color:#121214;font-family:'Courier New',Courier,monospace;">${d}</td>`
    )
    .join('<td style="width:6px;"></td>')

  const contentHtml = `
    <p style="margin-top:0;">${greeting}</p>
    <p>Merci d'avoir créé votre compte sur <strong>SmartMatch Nexus</strong>. Pour activer votre espace, saisissez le code ci-dessous${hasToken ? ' ou cliquez sur le bouton de confirmation' : ''} :</p>

    <div style="background-color:#F7F4EE;border:1px solid #E7E2D8;border-radius:14px;padding:24px 16px;text-align:center;margin:24px 0;">
      <p style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#78716C;margin:0 0 14px 0;">Code de confirmation</p>
      <table style="border-collapse:separate;border-spacing:0;margin:0 auto;">
        <tr>${otpDigits}</tr>
      </table>
      <p style="font-size:12px;color:#78716C;margin:14px 0 0 0;">Valable pendant <strong>24 heures</strong></p>
    </div>
  `

  const html = renderEditorialTemplate({
    title: 'Confirmez votre adresse email',
    preheader: `Votre code SmartMatch Nexus : ${formattedOtp}`,
    contentHtml,
    ...(hasToken
      ? {
          actionButton: {
            label: 'Confirmer mon adresse email',
            url: verifyUrl,
          },
          secondaryLink: {
            label: 'Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur',
            url: verifyUrl,
          },
        }
      : {}),
    securityNotice:
      'SmartMatch Nexus ne vous demandera jamais votre mot de passe par email. Si vous n\'êtes pas à l\'origine de cette inscription, vous pouvez ignorer cet email.',
  })

  return sendEmail({ to: email, subject, text, html, template: 'email_verification' })
}

export async function sendPasswordResetEmail(
  email: string,
  token: string,
  firstName?: string | null,
  otpCode?: string
): Promise<boolean> {
  const appUrl = getPublicAppUrl()
  const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(token)}`
  const greeting = firstName ? `Bonjour ${firstName},` : 'Bonjour,'
  const formattedOtp = otpCode ? `${otpCode.slice(0, 3)} ${otpCode.slice(3)}` : '------'

  const subject = `SmartMatch Nexus — Réinitialisation de votre mot de passe (${formattedOtp})`

  const text = [
    greeting,
    '',
    'Nous avons reçu une demande de réinitialisation de mot de passe pour votre compte SmartMatch Nexus.',
    '',
    'Votre code à 6 chiffres :',
    `  ${formattedOtp}`,
    '',
    'Ou utilisez directement ce lien sécurisé :',
    resetUrl,
    '',
    'Ce code expire dans 1 heure et ne peut être utilisé qu\'une seule fois.',
    'Si vous n\'êtes pas à l\'origine de cette demande, ignorez ce message.',
    '',
    '— L\'équipe SmartMatch Nexus',
  ].join('\n')

  const otpDigits = (otpCode || '------')
    .split('')
    .map(
      (d) =>
        `<td style="width:48px;height:56px;text-align:center;vertical-align:middle;background-color:#FAF8F4;border:1.5px solid #B45309;border-radius:10px;font-size:26px;font-weight:800;color:#121214;font-family:'Courier New',Courier,monospace;">${d}</td>`
    )
    .join('<td style="width:6px;"></td>')

  const contentHtml = `
    <p style="margin-top:0;">${greeting}</p>
    <p>Une demande de réinitialisation de mot de passe a été initiée pour votre compte SmartMatch Nexus.</p>

    <div style="background-color:#F7F4EE;border:1px solid #E7E2D8;border-radius:14px;padding:24px 16px;text-align:center;margin:24px 0;">
      <p style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#78716C;margin:0 0 14px 0;">Code de réinitialisation</p>
      <table style="border-collapse:separate;border-spacing:0;margin:0 auto;">
        <tr>${otpDigits}</tr>
      </table>
      <p style="font-size:12px;color:#78716C;margin:14px 0 0 0;">Expire dans <strong>1 heure</strong> • Usage unique</p>
    </div>
  `

  const html = renderEditorialTemplate({
    title: 'Réinitialisez votre mot de passe',
    preheader: `Code de réinitialisation SmartMatch Nexus : ${formattedOtp}`,
    contentHtml,
    actionButton: {
      label: 'Choisir un nouveau mot de passe',
      url: resetUrl,
    },
    secondaryLink: {
      label: 'Lien direct de réinitialisation',
      url: resetUrl,
    },
    securityNotice:
      'Ce lien expire dans 1 heure. Si vous n\'avez pas demandé cette réinitialisation, votre mot de passe actuel reste inchangé.',
  })

  return sendEmail({ to: email, subject, text, html, template: 'password_reset' })
}

export async function sendInterviewInvitationEmail({
  candidateEmail,
  candidateName,
  companyName,
  jobTitle,
  scheduledAt,
  locationOrLink,
  notes,
}: {
  candidateEmail: string
  candidateName: string
  companyName: string
  jobTitle: string
  scheduledAt: string
  locationOrLink?: string
  notes?: string
}): Promise<boolean> {
  const appUrl = getPublicAppUrl()
  const subject = `SmartMatch Nexus — Invitation entretien : ${jobTitle} chez ${companyName}`

  const text = [
    `Bonjour ${candidateName},`,
    '',
    `${companyName} vous invite à un entretien pour le poste : ${jobTitle}.`,
    `Date / créneau : ${scheduledAt}`,
    locationOrLink ? `Lieu ou lien visio : ${locationOrLink}` : '',
    notes ? `Précisions : ${notes}` : '',
    '',
    `Retrouvez les détails dans votre espace : ${appUrl}/candidate`,
    '',
    '— SmartMatch Nexus',
  ]
    .filter(Boolean)
    .join('\n')

  const contentHtml = `
    <p style="margin-top:0;">Bonjour <strong>${candidateName}</strong>,</p>
    <p><strong>${companyName}</strong> souhaite échanger avec vous pour le poste suivant :</p>
    <div style="background-color:#F7F4EE;border:1px solid #E7E2D8;border-radius:12px;padding:18px;margin:20px 0;">
      <div style="font-size:16px;font-weight:800;color:#121214;margin-bottom:6px;">${jobTitle}</div>
      <div style="font-size:13px;color:#57534E;"><strong>Entreprise :</strong> ${companyName}</div>
      <div style="font-size:13px;color:#57534E;margin-top:4px;"><strong>Date :</strong> ${scheduledAt}</div>
      ${locationOrLink ? `<div style="font-size:13px;color:#B45309;margin-top:4px;"><strong>Accès :</strong> ${locationOrLink}</div>` : ''}
      ${notes ? `<p style="font-size:13px;color:#57534E;margin:10px 0 0 0;">${notes}</p>` : ''}
    </div>
  `

  const html = renderEditorialTemplate({
    title: 'Invitation à un entretien',
    preheader: `${companyName} vous invite à un entretien pour ${jobTitle}.`,
    contentHtml,
    actionButton: {
      label: 'Ouvrir mon espace candidat',
      url: `${appUrl}/candidate`,
    },
    securityNotice: 'Cet email vous a été envoyé suite à votre candidature sur SmartMatch Nexus.',
  })

  return sendEmail({
    to: candidateEmail,
    subject,
    text,
    html,
    template: 'interview_invitation',
  })
}

export async function sendAutomationNotificationEmail({
  to,
  firstName,
  automationName,
  title,
  summary,
  actionPath = '/automations',
  idempotencyKey,
}: {
  to: string
  firstName?: string | null
  automationName: string
  title: string
  summary: string
  actionPath?: string
  idempotencyKey?: string
}): Promise<boolean> {
  const appUrl = getPublicAppUrl()
  const targetUrl = `${appUrl}${actionPath.startsWith('/') ? actionPath : `/${actionPath}`}`
  const greeting = firstName ? `Bonjour ${firstName},` : 'Bonjour,'
  const subject = `SmartMatch Nexus — ${title}`

  const text = [
    greeting,
    '',
    `Votre automatisation "${automationName}" a détecté un événement :`,
    title,
    '',
    summary,
    '',
    `Consulter sur SmartMatch Nexus : ${targetUrl}`,
    '',
    '— SmartMatch Nexus',
  ].join('\n')

  const contentHtml = `
    <p style="margin-top:0;">${greeting}</p>
    <p>Votre automatisation <strong>${automationName}</strong> vient de s'exécuter :</p>
    <div style="background-color:#F7F4EE;border:1px solid #E7E2D8;border-radius:12px;padding:18px;margin:20px 0;">
      <div style="font-size:16px;font-weight:800;color:#121214;margin-bottom:6px;">${title}</div>
      <p style="margin:0;font-size:14px;color:#57534E;line-height:1.6;">${summary}</p>
    </div>
  `

  const html = renderEditorialTemplate({
    title,
    preheader: `${automationName} — ${title}`,
    contentHtml,
    actionButton: {
      label: 'Voir le détail',
      url: targetUrl,
    },
    securityNotice: 'Vous pouvez modifier ou désactiver cette automatisation à tout moment depuis votre espace Automatisations.',
  })

  return sendEmail({
    to,
    subject,
    text,
    html,
    template: 'automation_alert',
    idempotencyKey,
  })
}

/**
 * Envoi d'email de confirmation de candidature professionnelle (Candidat + Recruteur)
 */
export async function sendApplicationEmails({
  candidateEmail,
  candidateName,
  recruiterEmail,
  recruiterName,
  jobTitle,
  companyName,
  applicationMode,
  coverLetter,
  tailoredSkills,
  matchScore,
  tailoredCvText,
  tailoredCvHtml,
}: {
  candidateEmail: string
  candidateName: string
  recruiterEmail?: string | null
  recruiterName?: string | null
  jobTitle: string
  companyName: string
  applicationMode: 'standard' | 'ghost'
  coverLetter?: string
  tailoredSkills?: string[]
  matchScore?: number
  tailoredCvText?: string
  tailoredCvHtml?: string
}): Promise<void> {
  const isGhost = applicationMode === 'ghost'
  const modeLabel = isGhost ? 'Mode Discret (Identité protégée)' : 'Mode Standard (Profil complet)'
  const appUrl = getPublicAppUrl()

  const sanitizedCandidate = candidateName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'Candidat'
  const attachments: EmailAttachment[] = []

  const cvContent =
    tailoredCvHtml ||
    (tailoredCvText
      ? `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>CV Adapté — ${isGhost ? 'Profil Confidentiel Nexus' : candidateName}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #121214; background: #FAF8F4; padding: 36px; margin: 0; }
    .cv-container { max-width: 780px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E7E2D8; border-radius: 14px; padding: 36px 40px; }
    h1 { color: #121214; font-size: 24px; margin: 0 0 6px; border-bottom: 2px solid #B45309; padding-bottom: 8px; }
    .subtitle { color: #B45309; font-weight: 700; font-size: 15px; margin-bottom: 20px; }
    .badge { display: inline-block; background: #F7F4EE; color: #57534E; border: 1px solid #E7E2D8; padding: 4px 10px; border-radius: 999px; font-size: 12px; margin: 2px 4px 2px 0; font-weight: 700; }
    pre { white-space: pre-wrap; font-family: inherit; font-size: 14px; color: #44403C; line-height: 1.7; }
    .footer { margin-top: 30px; padding-top: 16px; border-top: 1px solid #E7E2D8; font-size: 12px; color: #78716C; text-align: center; }
  </style>
</head>
<body>
  <div class="cv-container">
    <h1>${isGhost ? 'Candidat Confidentiel (Mode Discret)' : candidateName}</h1>
    <div class="subtitle">Candidature ciblée pour : ${jobTitle} — ${companyName}</div>
    <div style="margin-bottom: 16px;">
      ${matchScore ? `<span class="badge">Adéquation : ${Math.round(matchScore)}%</span>` : ''}
      <span class="badge">${modeLabel}</span>
      <span class="badge">SmartMatch Nexus</span>
    </div>
    <pre>${tailoredCvText}</pre>
    <div class="footer">Dossier généré via SmartMatch Nexus</div>
  </div>
</body>
</html>`
      : null)

  if (cvContent) {
    attachments.push({
      filename: `CV_Adapte_${sanitizedCandidate}.html`,
      content: cvContent,
      contentType: 'text/html',
    })
  }

  // 1. EMAIL AU CANDIDAT
  const candidateSubject = `SmartMatch Nexus — Candidature transmise : ${jobTitle} chez ${companyName}`
  const candidateText = [
    `Bonjour ${candidateName},`,
    '',
    `Votre candidature pour le poste "${jobTitle}" chez ${companyName} a bien été transmise via SmartMatch Nexus.`,
    `Mode utilisé : ${modeLabel}`,
    matchScore ? `Score d'adéquation : ${Math.round(matchScore)}%` : '',
    tailoredSkills && tailoredSkills.length > 0 ? `Compétences alignées : ${tailoredSkills.join(', ')}` : '',
    '',
    `Suivez l'avancement dans votre espace : ${appUrl}/candidate`,
    '',
    '— L\'équipe SmartMatch Nexus',
  ]
    .filter(Boolean)
    .join('\n')

  const candidateHtml = renderEditorialTemplate({
    title: 'Candidature transmise',
    preheader: `Votre candidature pour ${jobTitle} chez ${companyName} a bien été envoyée.`,
    contentHtml: `
      <p style="margin-top:0;">Bonjour <strong>${candidateName}</strong>,</p>
      <p>Votre candidature pour l'offre suivante a été transmise avec succès :</p>
      <div style="background-color:#F7F4EE;border:1px solid #E7E2D8;border-radius:12px;padding:18px;margin:20px 0;">
        <div style="font-size:17px;font-weight:800;color:#121214;margin-bottom:6px;">${jobTitle}</div>
        <div style="font-size:14px;color:#57534E;"><strong>${companyName}</strong> &middot; ${modeLabel}</div>
        ${matchScore ? `<div style="margin-top:8px;font-size:13px;color:#059669;font-weight:700;">Adéquation estimée : ${Math.round(matchScore)}%</div>` : ''}
      </div>
      ${
        tailoredSkills && tailoredSkills.length > 0
          ? `<p style="font-size:13px;color:#57534E;"><strong>Compétences alignées :</strong> ${tailoredSkills.join(' · ')}</p>`
          : ''
      }
      ${
        coverLetter
          ? `<div style="background-color:#FAF8F4;border:1px solid #E7E2D8;border-radius:10px;padding:14px;margin:18px 0;">
              <strong style="font-size:13px;color:#121214;display:block;margin-bottom:6px;">Message transmis :</strong>
              <p style="font-size:13px;color:#57534E;line-height:1.55;margin:0;white-space:pre-wrap;">${coverLetter}</p>
            </div>`
          : ''
      }
    `,
    actionButton: {
      label: 'Suivre ma candidature',
      url: `${appUrl}/candidate`,
    },
    securityNotice: isGhost
      ? 'Mode Discret actif : votre nom complet et vos coordonnées directes restent protégés jusqu\'à votre accord.'
      : 'Votre dossier a été transmis de manière sécurisée via SmartMatch Nexus.',
  })

  await sendEmail({
    to: candidateEmail,
    subject: candidateSubject,
    text: candidateText,
    html: candidateHtml,
    template: 'application_confirmation_candidate',
    attachments,
  })

  // 2. EMAIL AU RECRUTEUR
  if (recruiterEmail) {
    const recruiterSubject = `SmartMatch Nexus — Nouvelle candidature pour : ${jobTitle}`
    const displayName = isGhost ? `Talent Confidentiel #${candidateName.slice(0, 3)}` : candidateName
    const recruiterText = [
      `Bonjour ${recruiterName || 'Équipe Recrutement'},`,
      '',
      `Une nouvelle candidature a été soumise pour le poste "${jobTitle}".`,
      `Candidat : ${displayName}`,
      `Mode : ${modeLabel}`,
      matchScore ? `Adéquation : ${Math.round(matchScore)}%` : '',
      '',
      `Consulter dans votre espace recruteur : ${appUrl}/recruiter`,
      '',
      '— SmartMatch Nexus',
    ]
      .filter(Boolean)
      .join('\n')

    const recruiterHtml = renderEditorialTemplate({
      title: 'Nouvelle candidature reçue',
      preheader: `Nouveau profil pour ${jobTitle}.`,
      contentHtml: `
        <p style="margin-top:0;">Bonjour <strong>${recruiterName || 'Équipe Recrutement'}</strong>,</p>
        <p>Un candidat vient de postuler à votre offre sur SmartMatch Nexus :</p>
        <div style="background-color:#F7F4EE;border:1px solid #E7E2D8;border-radius:12px;padding:18px;margin:20px 0;">
          <div style="font-size:17px;font-weight:800;color:#121214;margin-bottom:6px;">${jobTitle}</div>
          <div style="font-size:14px;color:#57534E;"><strong>Candidat :</strong> ${displayName}</div>
          <div style="font-size:13px;color:#78716C;margin-top:4px;"><strong>Protocole :</strong> ${modeLabel}</div>
          ${matchScore ? `<div style="margin-top:8px;font-size:13px;color:#059669;font-weight:700;">Adéquation : ${Math.round(matchScore)}%</div>` : ''}
        </div>
        ${
          coverLetter
            ? `<div style="background-color:#FAF8F4;border:1px solid #E7E2D8;border-radius:10px;padding:14px;margin:18px 0;">
                <strong style="font-size:13px;color:#121214;display:block;margin-bottom:6px;">Message du candidat :</strong>
                <p style="font-size:13px;color:#57534E;line-height:1.55;margin:0;white-space:pre-wrap;">${coverLetter}</p>
              </div>`
            : ''
        }
      `,
      actionButton: {
        label: 'Consulter dans l\'Espace Recruteur',
        url: `${appUrl}/recruiter`,
      },
      securityNotice: 'Profil transmis via SmartMatch Nexus dans le respect des préférences de confidentialité du candidat.',
    })

    await sendEmail({
      to: recruiterEmail,
      subject: recruiterSubject,
      text: recruiterText,
      html: recruiterHtml,
      template: 'application_notification_recruiter',
      replyTo: !isGhost ? candidateEmail : undefined,
      attachments,
    })
  }
}
