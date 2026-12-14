'use client'

// ==============================================================================
// SmartMatch Nexus — Forgot Password & Recovery Flow (/forgot-password)
// High-Level 2-Step Flow:
// 1. Enter email -> 2. Enter 6-digit OTP code & new password directly
// Zero dependency on clicking fragile external or localhost URLs!
// ==============================================================================

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BrandLogo } from '@/components/BrandLogo'
import { PasswordInput, evaluatePassword } from '@/components/PasswordInput'

export default function ForgotPasswordPage() {
  const router = useRouter()
  const [step, setStep] = useState<'request' | 'reset' | 'success'>('request')
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Reset form states
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const otpRefs = useRef<(HTMLInputElement | null)[]>([])
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [resetLoading, setResetLoading] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [resendLoading, setResendLoading] = useState(false)
  const [resendNotice, setResendNotice] = useState<string | null>(null)
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null)

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => setResendCooldown((prev) => prev - 1), 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  // Step 1: Request reset code
  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setDevOtpHint(null)

    try {
      const res = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })

      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        throw new Error(data?.error?.message || `Impossible de contacter le service d'authentification (HTTP ${res.status}).`)
      }

      if (data.data?.devOtp) {
        setDevOtpHint(String(data.data.devOtp))
      }
      setStep('reset')
      setResendCooldown(60)
    } catch (err: any) {
      setError(err.message || 'Erreur réseau. Veuillez réessayer.')
    } finally {
      setLoading(false)
    }
  }

  // OTP handlers
  const handleOtpChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...otp]
    next[index] = digit
    setOtp(next)
    setError(null)
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus()
    }
  }

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
  }

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (pasted.length === 6) {
      setOtp(pasted.split(''))
      otpRefs.current[5]?.focus()
    }
  }

  // Step 2: Submit OTP + New Password
  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const code = otp.join('')
    setError(null)

    if (code.length !== 6) {
      setError('Veuillez saisir les 6 chiffres du code reçu par email.')
      return
    }

    const strength = evaluatePassword(newPassword)
    if (!strength.isValid) {
      setError('Le mot de passe doit contenir au moins 12 caractères, 1 majuscule, 1 minuscule, 1 chiffre et 1 symbole.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('Les mots de passe ne correspondent pas.')
      return
    }

    setResetLoading(true)

    try {
      const res = await fetch('/api/v1/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          otp: code,
          password: newPassword,
          confirmPassword,
        }),
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Code invalide ou expiré. Veuillez vérifier.')
      }

      setStep('success')
    } catch (err: any) {
      setError(err.message || 'Impossible de réinitialiser le mot de passe.')
      setOtp(['', '', '', '', '', ''])
      otpRefs.current[0]?.focus()
    } finally {
      setResetLoading(false)
    }
  }

  // Resend code handler
  const handleResend = async () => {
    if (resendCooldown > 0 || resendLoading) return
    setResendLoading(true)
    setResendNotice(null)
    setError(null)

    try {
      const res = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = await res.json().catch(() => null)
      if (data?.data?.devOtp) {
        setDevOtpHint(String(data.data.devOtp))
      }
      setResendNotice('Un nouveau code à 6 chiffres vient de vous être envoyé.')
      setResendCooldown(60)
      setOtp(['', '', '', '', '', ''])
      otpRefs.current[0]?.focus()
    } catch {
      setResendNotice('Impossible de renvoyer le code actuellement.')
    } finally {
      setResendLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '85vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 16px' }}>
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
        <div style={{ marginBottom: '20px' }}>
          <BrandLogo size={46} showText={false} />
        </div>

        {/* ─── STEP 1: DEMANDE EMAIL ─── */}
        {step === 'request' && (
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Mot de passe oublié ?
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.5, marginBottom: '28px' }}>
              Saisissez votre adresse email. Nous vous enverrons immédiatement un <strong>code sécurisé à 6 chiffres</strong> pour définir un nouveau mot de passe.
            </p>

            <form onSubmit={handleRequest} style={{ display: 'flex', flexDirection: 'column', gap: '18px', textAlign: 'left' }}>
              {error && (
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#EF4444', fontSize: '0.85rem' }}>
                  ⚠️ {error}
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Adresse email du compte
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

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
                style={{ width: '100%', padding: '14px', fontSize: '0.98rem', fontWeight: 800, borderRadius: '12px', marginTop: '6px' }}
              >
                {loading ? 'Génération du code...' : 'Recevoir mon code à 6 chiffres →'}
              </button>

              <div style={{ textAlign: 'center', marginTop: '12px' }}>
                <Link href="/login" style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', textDecoration: 'none' }}>
                  ← Retour à la connexion
                </Link>
              </div>
            </form>
          </div>
        )}

        {/* ─── STEP 2: CODE OTP + NOUVEAU MOT DE PASSE DIRECT ─── */}
        {step === 'reset' && (
          <div>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(180, 83, 9, 0.1)', color: 'var(--accent-warm)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem', margin: '0 auto 16px' }}>
              🔑
            </div>

            <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Nouveau mot de passe
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.5, marginBottom: '24px' }}>
              Saisissez le code à 6 chiffres envoyé à <strong style={{ color: 'var(--text-primary)' }}>{email}</strong> ainsi que votre nouveau mot de passe.
            </p>

            <form onSubmit={handleResetSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'left' }}>
              {error && (
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#EF4444', fontSize: '0.85rem' }}>
                  ⚠️ {error}
                </div>
              )}

              {resendNotice && (
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', color: '#10B981', fontSize: '0.85rem' }}>
                  ✓ {resendNotice}
                </div>
              )}

              {devOtpHint && (
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(180, 83, 9, 0.08)', border: '1px solid rgba(180, 83, 9, 0.3)', color: '#22D3EE', fontSize: '0.85rem' }}>
                  Mode développement (SMTP indisponible) — Code local : <strong style={{ letterSpacing: '2px' }}>{devOtpHint}</strong>
                </div>
              )}

              {/* 6-Digit Boxes */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '8px', textAlign: 'center' }}>
                  Code de confirmation (6 chiffres)
                </label>
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginBottom: '8px' }} onPaste={handleOtpPaste}>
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
                      autoFocus={i === 0}
                      style={{
                        width: '54px',
                        height: '64px',
                        textAlign: 'center',
                        fontSize: '1.7rem',
                        fontWeight: 800,
                        fontFamily: "'Courier New', monospace",
                        borderRadius: '12px',
                        border: `2px solid ${digit ? 'var(--accent-warm)' : 'var(--border-default)'}`,
                        background: digit ? 'rgba(180, 83, 9, 0.08)' : 'var(--bg-input)',
                        color: 'var(--accent-warm)',
                        outline: 'none',
                        caretColor: 'var(--accent-warm)',
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* New Passwords */}
              <PasswordInput
                label="Nouveau mot de passe"
                value={newPassword}
                onChange={setNewPassword}
                required
                showStrength
                autoComplete="new-password"
              />

              <PasswordInput
                label="Confirmer le nouveau mot de passe"
                value={confirmPassword}
                onChange={setConfirmPassword}
                required
                showMatchIndicator
                matchValue={newPassword}
                autoComplete="new-password"
              />

              <button
                type="submit"
                disabled={resetLoading || otp.join('').length !== 6}
                className="btn btn-primary"
                style={{
                  width: '100%',
                  padding: '14px',
                  fontSize: '1rem',
                  fontWeight: 800,
                  borderRadius: '12px',
                  marginTop: '6px',
                  opacity: otp.join('').length !== 6 ? 0.5 : 1,
                }}
              >
                {resetLoading ? 'Réinitialisation en cours...' : 'Enregistrer mon nouveau mot de passe →'}
              </button>

              <div style={{ textAlign: 'center', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendCooldown > 0 || resendLoading}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: resendCooldown > 0 ? 'default' : 'pointer',
                    fontSize: '0.85rem',
                    color: resendCooldown > 0 ? 'var(--text-secondary)' : 'var(--accent-warm)',
                    fontWeight: 600,
                    padding: '4px',
                  }}
                >
                  {resendLoading ? 'Envoi...' : resendCooldown > 0 ? `Renvoyer le code (${resendCooldown}s)` : "Je n'ai pas reçu le code — Renvoyer"}
                </button>
              </div>

              <div style={{ textAlign: 'center', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={() => setStep('request')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text-secondary)' }}
                >
                  ← Modifier l'adresse email
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ─── STEP 3: SUCCÈS ─── */}
        {step === 'success' && (
          <div>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(52, 211, 153, 0.15)', color: '#34D399', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', margin: '0 auto 18px', border: '2px solid #34D399', boxShadow: '0 0 25px rgba(52, 211, 153, 0.3)' }}>
              ✓
            </div>

            <h2 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Mot de passe mis à jour !
            </h2>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', lineHeight: 1.6, marginBottom: '28px' }}>
              Votre mot de passe a été réinitialisé avec succès. Vous pouvez maintenant vous connecter à votre espace en toute sécurité.
            </p>

            <Link
              href="/login"
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '14px',
                display: 'block',
                fontWeight: 800,
                fontSize: '1rem',
                borderRadius: '12px',
                boxShadow: '0 6px 20px rgba(180, 83, 9, 0.25)',
              }}
            >
              Se connecter maintenant →
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
