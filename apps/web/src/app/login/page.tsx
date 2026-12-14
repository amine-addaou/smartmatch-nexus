'use client'

// ==============================================================================
// SmartMatch Nexus — Editorial Sign In Page (/login)
// ==============================================================================

import { useState } from 'react'
import Link from 'next/link'
import { useTranslation } from '@/lib/i18n'
import { BrandLogo } from '@/components/BrandLogo'
import { PasswordInput } from '@/components/PasswordInput'

export default function LoginPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isUnverified, setIsUnverified] = useState(false)
  const [resendLoading, setResendLoading] = useState(false)
  const [resendSent, setResendSent] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setIsUnverified(false)

    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      })

      const data = await res.json().catch(() => ({}))

      if (!res.ok || !data.success) {
        if (data.error?.code === 'EMAIL_NOT_VERIFIED') {
          setIsUnverified(true)
          throw new Error("Votre adresse email n'est pas encore vérifiée.")
        }
        if (res.status === 503 || data.error?.code === 'DATABASE_UNAVAILABLE') {
          throw new Error(
            data.error?.message ||
              'Le service de connexion est momentanément indisponible (base de données PostgreSQL non démarrée).'
          )
        }
        if (res.status === 401) {
          throw new Error(data.error?.message || 'Adresse email ou mot de passe incorrect.')
        }
        throw new Error(
          data.error?.message ||
            'Impossible de vous connecter pour le moment. Vérifiez vos identifiants ou réessayez.'
        )
      }

      const role = data.data?.user?.role
      const targetPath =
        role === 'platform_admin'
          ? '/admin'
          : role === 'recruiter' || role === 'company_admin'
          ? '/recruiter'
          : '/candidate'
      window.location.assign(targetPath)
    } catch (err: any) {
      setError(
        err?.message ||
          'Impossible de joindre le serveur de connexion. Vérifiez que le backend et PostgreSQL sont actifs.'
      )
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (!email || resendLoading) return
    setResendLoading(true)
    try {
      await fetch('/api/v1/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      setResendSent(true)
    } finally {
      setResendLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: 'calc(100vh - 64px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '36px 20px',
        background:
          'radial-gradient(60% 50% at 85% 15%, rgba(229, 195, 123, 0.14), transparent 70%), var(--bg-primary)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '980px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          borderRadius: '26px',
          overflow: 'hidden',
          border: '1px solid var(--border-default)',
          background: 'var(--bg-secondary)',
          boxShadow: 'var(--shadow-xl)',
        }}
      >
        {/* Left Editorial Photography Panel */}
        <div
          style={{
            position: 'relative',
            minHeight: '380px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '36px',
            color: '#faf8f4',
            overflow: 'hidden',
          }}
        >
          <img
            src="/images/home/hero-editorial.jpg"
            alt="Espace professionnel SmartMatch Nexus"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(to top, rgba(10,10,12,0.92) 0%, rgba(10,10,12,0.45) 55%, rgba(10,10,12,0.28) 100%)',
            }}
          />

          <div style={{ position: 'relative', zIndex: 2 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 12px',
                borderRadius: '999px',
                background: 'rgba(16, 17, 21, 0.72)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255,255,255,0.16)',
                fontSize: '0.74rem',
                fontWeight: 700,
                color: '#e5c37b',
              }}
            >
              SmartMatch Nexus
            </span>
          </div>

          <div style={{ position: 'relative', zIndex: 2 }}>
            <h2
              style={{
                margin: '0 0 12px',
                fontSize: '2.05rem',
                fontWeight: 800,
                lineHeight: 1.08,
                letterSpacing: '-0.03em',
                color: '#faf8f4',
              }}
            >
              Retrouvez votre espace,{' '}
              <span style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontWeight: 400, color: '#e5c37b' }}>
                en toute sérénité.
              </span>
            </h2>
            <p style={{ margin: '0 0 20px', fontSize: '0.92rem', lineHeight: 1.6, color: 'rgba(250, 248, 244, 0.82)' }}>
              Accédez à vos offres ciblées, votre coaching carrière, vos automatisations et votre messagerie professionnelle directe.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {['Confidentialité active', 'Assistant Carrière', 'Messagerie directe'].map((tag) => (
                <span
                  key={tag}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '999px',
                    background: 'rgba(255, 255, 255, 0.1)',
                    border: '1px solid rgba(255, 255, 255, 0.18)',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    color: '#faf8f4',
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div style={{ padding: '44px 38px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ marginBottom: '26px' }}>
            <div style={{ marginBottom: '16px' }}>
              <BrandLogo size={34} showText={true} />
            </div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px', letterSpacing: '-0.02em' }}>
              {t('auth.login_title')}
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
              {t('auth.login_subtitle')}
            </p>
          </div>

          {error && (
            <div
              style={{
                padding: '13px 15px',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                color: '#DC2626',
                borderRadius: '12px',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                marginBottom: '18px',
                fontSize: '0.86rem',
                lineHeight: 1.45,
              }}
            >
              {error}
              {isUnverified && (
                <div style={{ marginTop: '10px' }}>
                  {resendSent ? (
                    <span style={{ color: '#059669', fontWeight: 700 }}>✓ Nouveau code envoyé à {email}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={resendLoading}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--accent-warm)',
                        textDecoration: 'underline',
                        cursor: 'pointer',
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        padding: 0,
                      }}
                    >
                      {resendLoading ? 'Envoi en cours...' : "Renvoyer l'email de confirmation →"}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                {t('auth.email')}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nom@entreprise.com"
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '11px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.94rem',
                }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  {t('auth.password')}
                </label>
                <Link href="/forgot-password" style={{ fontSize: '0.8rem', color: 'var(--accent-warm)', fontWeight: 600, textDecoration: 'none' }}>
                  {t('auth.forgot_password')}
                </Link>
              </div>
              <PasswordInput
                value={password}
                onChange={setPassword}
                required={true}
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ width: '100%', padding: '13px', fontSize: '0.95rem', fontWeight: 700, borderRadius: '11px', marginTop: '6px' }}
            >
              {loading ? t('auth.logging_in') : t('auth.login_cta')}
            </button>
          </form>

          <div style={{ textAlign: 'center', marginTop: '24px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            {t('auth.no_account')}{' '}
            <Link href="/register" style={{ color: 'var(--accent-warm)', fontWeight: 700, textDecoration: 'none' }}>
              Créer un compte
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
