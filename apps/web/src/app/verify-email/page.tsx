'use client'

// ==============================================================================
// SmartMatch Nexus — Email Verification Page (/verify-email)
// States: Verifying, Success, Token Expired, Token Invalid, Resend form
// ==============================================================================

import { useState, useEffect, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { BrandLogo } from '@/components/BrandLogo'
import { useTranslation } from '@/lib/i18n'

function VerifyEmailContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')

  type VerifyStatus = 'idle' | 'verifying' | 'success' | 'expired' | 'invalid'

  const [status, setStatus] = useState<VerifyStatus>(token ? 'verifying' : 'idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [userRole, setUserRole] = useState<'candidate' | 'recruiter' | null>(null)

  // Resend form state
  const [resendEmail, setResendEmail] = useState('')
  const [resendLoading, setResendLoading] = useState(false)
  const [resendSuccess, setResendSuccess] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => setResendCooldown((p) => p - 1), 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  useEffect(() => {
    if (!token) return

    const verify = async () => {
      try {
        const res = await fetch('/api/v1/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        })

        const data = await res.json()

        if (res.ok && data.success) {
          setStatus('success')
          if (data.data?.user?.role) {
            setUserRole(data.data.user.role)
          }
        } else {
          const msg = data.error?.message || ''
          if (msg.toLowerCase().includes('expiré') || msg.toLowerCase().includes('expired')) {
            setStatus('expired')
          } else {
            setStatus('invalid')
          }
          setErrorMessage(msg || 'Le token de vérification est invalide ou expiré.')
        }
      } catch (err: any) {
        setStatus('invalid')
        setErrorMessage('Erreur réseau lors de la vérification.')
      }
    }

    verify()
  }, [token])

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resendEmail || resendCooldown > 0 || resendLoading) return

    setResendLoading(true)
    setResendSuccess(false)

    try {
      const res = await fetch('/api/v1/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resendEmail }),
      })
      const data = await res.json()
      setResendSuccess(true)
      setResendCooldown(60)
    } catch {
      setResendSuccess(true) // Anti-enumeration consistent message
    } finally {
      setResendLoading(false)
    }
  }

  const getContinueUrl = () => {
    if (userRole === 'recruiter') return '/recruiter/onboarding'
    if (userRole === 'candidate') return '/candidate/onboarding'
    return '/login'
  }

  return (
    <div
      style={{
        minHeight: '85vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '40px 16px',
        textAlign: 'center',
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '520px',
          padding: '48px 36px',
          borderRadius: '24px',
          border: '1px solid var(--border-default)',
          background: 'var(--bg-secondary)',
          boxShadow: 'var(--shadow-xl)',
        }}
      >
        <div style={{ marginBottom: '24px' }}>
          <BrandLogo size={46} showText={false} />
        </div>

        {/* 1. STATE: VERIFYING */}
        {status === 'verifying' && (
          <div>
            <div style={{ fontSize: '2.5rem', marginBottom: '16px' }}>⏳</div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Vérification de votre adresse...
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', margin: 0 }}>
              Sécurisation et activation de votre compte SmartMatch Nexus en cours.
            </p>
          </div>
        )}

        {/* 2. STATE: SUCCESS */}
        {status === 'success' && (
          <div>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                color: '#10B981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2rem',
                margin: '0 auto 20px',
              }}
            >
              ✓
            </div>

            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
              Votre adresse email est confirmée
            </h1>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6, marginBottom: '28px' }}>
              Votre compte SmartMatch Nexus est désormais pleinement actif et sécurisé.
            </p>

            <Link
              href={getContinueUrl()}
              className="btn btn-primary"
              style={{ width: '100%', padding: '14px', fontSize: '0.96rem', fontWeight: 800, display: 'block' }}
            >
              {userRole ? "Continuer vers l'onboarding →" : 'Accéder à la plateforme →'}
            </Link>
          </div>
        )}

        {/* 3. STATE: EXPIRED */}
        {status === 'expired' && (
          <div>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'rgba(245, 158, 11, 0.15)',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                color: '#F59E0B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2rem',
                margin: '0 auto 20px',
              }}
            >
              ⌛
            </div>

            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
              Ce lien de vérification a expiré
            </h1>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6, marginBottom: '24px' }}>
              Pour des raisons de sécurité, les liens d'activation sont valables 24 heures. Renseignez votre adresse email ci-dessous pour recevoir un nouveau lien.
            </p>

            <form onSubmit={handleResend} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                type="email"
                required
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="votre.email@example.com"
                className="form-input"
                style={{
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)',
                  fontSize: '0.92rem',
                  textAlign: 'left',
                }}
              />

              <button
                type="submit"
                disabled={resendLoading || resendCooldown > 0}
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px', fontSize: '0.92rem', fontWeight: 700 }}
              >
                {resendLoading
                  ? 'Envoi en cours...'
                  : resendCooldown > 0
                  ? `Patientez ${resendCooldown}s`
                  : 'Renvoyer un nouveau lien'}
              </button>
            </form>

            {resendSuccess && (
              <p style={{ color: '#10B981', fontSize: '0.85rem', fontWeight: 600, marginTop: '14px' }}>
                ✓ Si ce compte existe, un nouveau lien vous a été envoyé.
              </p>
            )}
          </div>
        )}

        {/* 4. STATE: INVALID OR IDLE (NO TOKEN) */}
        {(status === 'invalid' || status === 'idle') && (
          <div>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                color: '#EF4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2rem',
                margin: '0 auto 20px',
              }}
            >
              ⚠️
            </div>

            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
              {status === 'idle' ? 'Vérification de votre compte' : "Ce lien n'est plus valide"}
            </h1>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6, marginBottom: '24px' }}>
              {status === 'idle'
                ? "Veuillez cliquer sur le lien reçu dans votre email d'inscription ou saisir votre email ci-dessous pour recevoir une nouvelle confirmation."
                : 'Ce lien a déjà été utilisé ou ne correspond à aucune demande active.'}
            </p>

            <form onSubmit={handleResend} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                type="email"
                required
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="votre.email@example.com"
                className="form-input"
                style={{
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)',
                  fontSize: '0.92rem',
                  textAlign: 'left',
                }}
              />

              <button
                type="submit"
                disabled={resendLoading || resendCooldown > 0}
                className="btn btn-secondary"
                style={{ width: '100%', padding: '12px', fontSize: '0.92rem', fontWeight: 700 }}
              >
                {resendLoading
                  ? 'Envoi en cours...'
                  : resendCooldown > 0
                  ? `Patientez ${resendCooldown}s`
                  : 'Renvoyer un email de vérification'}
              </button>
            </form>

            {resendSuccess && (
              <p style={{ color: '#10B981', fontSize: '0.85rem', fontWeight: 600, marginTop: '14px' }}>
                ✓ Si ce compte existe, un nouveau lien de confirmation vous a été adressé.
              </p>
            )}

            <div style={{ marginTop: '24px', borderTop: '1px solid var(--border-default)', paddingTop: '16px' }}>
              <Link href="/login" style={{ color: 'var(--accent-warm)', fontSize: '0.86rem', fontWeight: 600, textDecoration: 'none' }}>
                ← Retour à la connexion
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div style={{ padding: '80px', textAlign: 'center', color: 'var(--text-secondary)' }}>Vérification en cours...</div>}>
      <VerifyEmailContent />
    </Suspense>
  )
}

