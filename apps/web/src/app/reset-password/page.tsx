'use client'

// ==============================================================================
// SmartMatch Nexus — Reset Password Page (/reset-password)
// Supports both token link & 6-digit OTP code recovery
// Zero dependency on clicking fragile localhost URLs!
// ==============================================================================

import { useState, useRef, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { BrandLogo } from '@/components/BrandLogo'
import { PasswordInput, evaluatePassword } from '@/components/PasswordInput'

function ResetPasswordContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const emailParam = searchParams.get('email')

  const [email, setEmail] = useState(emailParam || '')
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const otpRefs = useRef<(HTMLInputElement | null)[]>([])

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const handleOtpChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...otp]
    next[index] = digit
    setOtp(next)
    setError(null)
    if (digit && index < 5) otpRefs.current[index + 1]?.focus()
  }

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) otpRefs.current[index - 1]?.focus()
  }

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (pasted.length === 6) {
      setOtp(pasted.split(''))
      otpRefs.current[5]?.focus()
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const code = otp.join('')

    if (!token && (!email || code.length !== 6)) {
      setError('Veuillez renseigner votre email et les 6 chiffres du code reçu.')
      return
    }

    const strength = evaluatePassword(password)
    if (!strength.isValid) {
      setError('Le mot de passe doit contenir au moins 12 caractères, 1 majuscule, 1 minuscule, 1 chiffre et 1 symbole.')
      return
    }

    if (password !== confirmPassword) {
      setError('Les mots de passe ne correspondent pas.')
      return
    }

    setLoading(true)

    try {
      const payload: Record<string, string> = {
        password,
        confirmPassword,
      }

      if (token) {
        payload['token'] = token
      } else {
        payload['email'] = email
        payload['otp'] = code
      }

      const res = await fetch('/api/v1/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Code ou lien de réinitialisation invalide ou expiré.')
      }

      setSuccess(true)
    } catch (err: any) {
      setError(err.message || 'Erreur réseau. Veuillez réessayer.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 16px' }}>
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '480px',
          padding: '40px 36px',
          borderRadius: '24px',
          border: '1px solid var(--border-default)',
          background: 'var(--bg-secondary)',
          boxShadow: 'var(--shadow-xl)',
          textAlign: 'center',
        }}
      >
        <div style={{ marginBottom: '24px' }}>
          <BrandLogo size={42} showText={false} />
        </div>

        <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
          Nouveau mot de passe
        </h1>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.5, marginBottom: '24px' }}>
          Définissez un mot de passe robuste et sécurisé pour votre compte SmartMatch Nexus.
        </p>

        {success ? (
          <div>
            <div
              style={{
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.15)',
                color: '#10B981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.8rem',
                margin: '0 auto 16px',
              }}
            >
              ✓
            </div>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Mot de passe mis à jour !
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.6, marginBottom: '24px' }}>
              Toutes vos sessions actives ont été révoquées pour votre sécurité. Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.
            </p>
            <Link href="/login" className="btn btn-primary" style={{ width: '100%', padding: '12px', display: 'block', fontWeight: 800 }}>
              Se connecter →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'left' }}>
            {error && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: 'rgba(239, 68, 68, 0.1)',
                  color: '#EF4444',
                  fontSize: '0.85rem',
                }}
              >
                ⚠️ {error}
              </div>
            )}

            {/* If no token is provided, ask for email and 6-digit OTP */}
            {!token && (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Adresse Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="votre.email@example.com"
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-primary)',
                      fontSize: '0.92rem',
                      outline: 'none',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '8px', textAlign: 'center' }}>
                    Code de confirmation (6 chiffres)
                  </label>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }} onPaste={handleOtpPaste}>
                    {otp.map((digit, i) => (
                      <input
                        key={i}
                        ref={(el) => { otpRefs.current[i] = el }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpChange(i, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(i, e)}
                        style={{
                          width: '50px',
                          height: '60px',
                          textAlign: 'center',
                          fontSize: '1.6rem',
                          fontWeight: 800,
                          fontFamily: "'Courier New', monospace",
                          borderRadius: '10px',
                          border: `2px solid ${digit ? 'var(--accent-warm)' : 'var(--border-default)'}`,
                          background: digit ? 'rgba(180, 83, 9, 0.08)' : 'var(--bg-input)',
                          color: 'var(--accent-warm)',
                          outline: 'none',
                        }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            <PasswordInput
              label="Nouveau mot de passe"
              value={password}
              onChange={setPassword}
              required={true}
              showStrength={true}
              autoComplete="new-password"
            />

            <PasswordInput
              label="Confirmer le nouveau mot de passe"
              value={confirmPassword}
              onChange={setConfirmPassword}
              required={true}
              showMatchIndicator={true}
              matchValue={password}
              autoComplete="new-password"
            />

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ width: '100%', padding: '14px', fontSize: '0.98rem', fontWeight: 800, borderRadius: '12px', marginTop: '6px' }}
            >
              {loading ? 'Mise à jour en cours...' : 'Enregistrer le nouveau mot de passe →'}
            </button>

            <div style={{ textAlign: 'center', marginTop: '12px' }}>
              <Link href="/login" style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', textDecoration: 'none' }}>
                ← Retour à la connexion
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div style={{ padding: '80px', textAlign: 'center', color: 'var(--text-secondary)' }}>Chargement...</div>}>
      <ResetPasswordContent />
    </Suspense>
  )
}
