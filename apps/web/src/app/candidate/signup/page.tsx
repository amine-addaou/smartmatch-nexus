'use client'

// ==============================================================================
// SmartMatch Nexus — Candidate Signup (/candidate/signup)
// OTP 6-digit inline verification — Professional, no localhost URL in emails
// ==============================================================================

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BrandLogo } from '@/components/BrandLogo'
import { PasswordInput, evaluatePassword } from '@/components/PasswordInput'

type Step = 'form' | 'otp'

export default function CandidateSignupPage() {
  const router = useRouter()

  // Form fields
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [ghostMode, setGhostMode] = useState(true)
  const [acceptTerms, setAcceptTerms] = useState(false)

  // Step
  const [step, setStep] = useState<Step>('form')

  // OTP state
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const otpRefs = useRef<(HTMLInputElement | null)[]>([])
  const [otpError, setOtpError] = useState<string | null>(null)
  const [otpLoading, setOtpLoading] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(60)
  const [resendLoading, setResendLoading] = useState(false)
  const [resendMessage, setResendMessage] = useState<string | null>(null)

  // Form error/loading
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Cooldown timer
  useEffect(() => {
    if (step !== 'otp' || resendCooldown <= 0) return
    const t = setInterval(() => setResendCooldown((p) => p - 1), 1000)
    return () => clearInterval(t)
  }, [step, resendCooldown])

  // Submit form → register → move to OTP step
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!acceptTerms) {
      setError("Veuillez accepter les conditions d'utilisation et la politique de confidentialité RGPD.")
      return
    }
    const strength = evaluatePassword(password)
    if (!strength.isValid) {
      setError('Le mot de passe doit respecter tous les critères de sécurité.')
      return
    }
    if (password !== confirmPassword) {
      setError('Les deux mots de passe ne sont pas identiques.')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, email, password, role: 'candidate', ghostModeEnabled: ghostMode, acceptTerms: true }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || "Une erreur est survenue lors de l'inscription.")
      }
      setStep('otp')
      setResendCooldown(60)
    } catch (err: any) {
      setError(err.message || 'Erreur réseau. Veuillez réessayer.')
    } finally {
      setLoading(false)
    }
  }

  // OTP digit input handler
  const handleOtpChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...otp]
    next[index] = digit
    setOtp(next)
    setOtpError(null)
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

  // Verify OTP
  const handleVerifyOtp = async () => {
    const code = otp.join('')
    if (code.length !== 6) {
      setOtpError('Veuillez saisir les 6 chiffres du code.')
      return
    }
    setOtpLoading(true)
    setOtpError(null)
    try {
      const res = await fetch('/api/v1/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, otp: code }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Code invalide. Vérifiez et réessayez.')
      }
      router.push('/candidate/onboarding')
    } catch (err: any) {
      setOtpError(err.message || 'Code incorrect ou expiré.')
      setOtp(['', '', '', '', '', ''])
      otpRefs.current[0]?.focus()
    } finally {
      setOtpLoading(false)
    }
  }

  // Resend OTP
  const handleResend = async () => {
    if (resendCooldown > 0 || resendLoading) return
    setResendLoading(true)
    setResendMessage(null)
    try {
      await fetch('/api/v1/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      setResendMessage('Un nouveau code a été envoyé à votre adresse email.')
      setResendCooldown(60)
      setOtp(['', '', '', '', '', ''])
      otpRefs.current[0]?.focus()
    } catch {
      setResendMessage('Impossible de renvoyer le code. Veuillez réessayer.')
    } finally {
      setResendLoading(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    padding: '12px 14px',
    borderRadius: '12px',
    background: 'var(--bg-input)',
    border: '1px solid var(--border-default)',
    color: 'var(--text-primary)',
    fontSize: '0.92rem',
    width: '100%',
    outline: 'none',
  }

  return (
    <div style={{ minHeight: '90vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 16px' }}>
      <div
        className="glass-panel"
        style={{ width: '100%', maxWidth: '560px', padding: '44px 36px', borderRadius: '24px', border: '1px solid var(--border-default)', background: 'var(--bg-secondary)', boxShadow: 'var(--shadow-xl)' }}
      >
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div style={{ display: 'inline-block', marginBottom: '14px' }}>
            <BrandLogo size={46} showText={true} />
          </div>
          <div style={{ display: 'inline-block', padding: '4px 12px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', background: 'rgba(180, 83, 9,0.1)', color: 'var(--accent-warm)', border: '1px solid rgba(180, 83, 9,0.3)', marginBottom: '12px' }}>
            Espace Candidat • Zero-Search
          </div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
            {step === 'form' ? 'Créer un compte Candidat' : 'Vérifiez votre email'}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', margin: 0, lineHeight: 1.5 }}>
            {step === 'form'
              ? 'Définissez votre profil souverain, activez le Mode Ghost et recevez des offres qualifiées sans chercher.'
              : <>Un code à 6 chiffres a été envoyé à <strong style={{ color: 'var(--text-primary)' }}>{email}</strong></>}
          </p>
        </div>

        {/* ─── OTP STEP ─── */}
        {step === 'otp' ? (
          <div>
            {/* OTP Input boxes */}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginBottom: '24px' }} onPaste={handleOtpPaste}>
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
                    width: '58px',
                    height: '68px',
                    textAlign: 'center',
                    fontSize: '1.75rem',
                    fontWeight: 800,
                    fontFamily: "'Courier New', monospace",
                    borderRadius: '14px',
                    border: `2px solid ${otpError ? '#EF4444' : digit ? 'var(--accent-warm)' : 'var(--border-default)'}`,
                    background: digit ? 'rgba(180, 83, 9,0.06)' : 'var(--bg-input)',
                    color: 'var(--accent-warm)',
                    outline: 'none',
                    transition: 'border-color 0.2s, background 0.2s',
                    caretColor: 'var(--accent-warm)',
                  }}
                />
              ))}
            </div>

            {/* Error */}
            {otpError && (
              <div style={{ padding: '11px 16px', borderRadius: '12px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#EF4444', fontSize: '0.85rem', marginBottom: '16px', textAlign: 'center' }}>
                ⚠️ {otpError}
              </div>
            )}

            {/* Resend success */}
            {resendMessage && (
              <div style={{ padding: '11px 16px', borderRadius: '12px', background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', color: '#10B981', fontSize: '0.85rem', marginBottom: '16px', textAlign: 'center' }}>
                ✓ {resendMessage}
              </div>
            )}

            {/* Verify button */}
            <button
              onClick={handleVerifyOtp}
              disabled={otpLoading || otp.join('').length !== 6}
              className="btn btn-primary"
              style={{ width: '100%', padding: '15px', fontSize: '1rem', fontWeight: 800, borderRadius: '14px', marginBottom: '16px', opacity: otp.join('').length !== 6 ? 0.5 : 1 }}
            >
              {otpLoading ? 'Vérification...' : 'Activer mon compte →'}
            </button>

            {/* Resend */}
            <div style={{ textAlign: 'center' }}>
              <button
                onClick={handleResend}
                disabled={resendCooldown > 0 || resendLoading}
                style={{ background: 'none', border: 'none', cursor: resendCooldown > 0 ? 'default' : 'pointer', fontSize: '0.87rem', color: resendCooldown > 0 ? 'var(--text-secondary)' : 'var(--accent-warm)', fontWeight: 600, padding: '8px' }}
              >
                {resendLoading ? 'Envoi...' : resendCooldown > 0 ? `Renvoyer le code (${resendCooldown}s)` : 'Je n\'ai pas reçu le code — Renvoyer'}
              </button>
            </div>

            <div style={{ textAlign: 'center', marginTop: '12px' }}>
              <button onClick={() => setStep('form')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text-secondary)', padding: '4px' }}>
                ← Modifier mon adresse email
              </button>
            </div>
          </div>
        ) : (
          /* ─── SIGNUP FORM ─── */
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {error && (
              <div style={{ padding: '12px 16px', borderRadius: '12px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#EF4444', fontSize: '0.85rem', lineHeight: 1.4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>⚠️ {error}</span>
                {error.includes('connecter') && (
                  <Link href="/login" style={{ color: 'var(--accent-warm)', fontWeight: 800, textDecoration: 'underline', whiteSpace: 'nowrap', marginLeft: '12px' }}>
                    Connexion →
                  </Link>
                )}
              </div>
            )}

            {/* Names */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Prénom <span style={{ color: '#EF4444' }}>*</span></label>
                <input type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Sarah" autoComplete="given-name" style={inputStyle} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Nom <span style={{ color: '#EF4444' }}>*</span></label>
                <input type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="El Mansouri" autoComplete="family-name" style={inputStyle} />
              </div>
            </div>

            {/* Email */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Adresse email <span style={{ color: '#EF4444' }}>*</span></label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sarah.mansouri@example.com" autoComplete="email" style={inputStyle} />
            </div>

            {/* Passwords */}
            <PasswordInput label="Mot de passe" value={password} onChange={setPassword} required showStrength autoComplete="new-password" />
            <PasswordInput label="Confirmer le mot de passe" value={confirmPassword} onChange={setConfirmPassword} required showMatchIndicator matchValue={password} autoComplete="new-password" />

            {/* Ghost Mode */}
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', padding: '14px', borderRadius: '14px', background: 'rgba(180, 83, 9,0.04)', border: '1px solid rgba(180, 83, 9,0.2)' }}>
              <input type="checkbox" id="ghostMode" checked={ghostMode} onChange={(e) => setGhostMode(e.target.checked)} style={{ marginTop: '3px', cursor: 'pointer', width: '18px', height: '18px' }} />
              <label htmlFor="ghostMode" style={{ cursor: 'pointer', fontSize: '0.84rem', lineHeight: 1.4 }}>
                <span style={{ fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: '2px' }}>👻 Activer le Mode Ghost (Recommandé)</span>
                <span style={{ color: 'var(--text-secondary)' }}>Votre identité reste masquée des recruteurs jusqu'à acceptation mutuelle.</span>
              </label>
            </div>

            {/* Terms */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
              <input type="checkbox" id="terms" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} style={{ marginTop: '3px', cursor: 'pointer', width: '16px', height: '16px' }} />
              <label htmlFor="terms" style={{ cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                J'accepte les conditions d'utilisation et la politique de protection des données (RGPD).
              </label>
            </div>

            {/* Submit */}
            <button type="submit" disabled={loading} className="btn btn-primary" style={{ width: '100%', padding: '14px', fontSize: '0.98rem', fontWeight: 800, borderRadius: '12px', marginTop: '8px' }}>
              {loading ? 'Création de votre profil...' : 'Créer mon compte Candidat →'}
            </button>

            <div style={{ textAlign: 'center', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              Déjà un compte ?{' '}
              <Link href="/login" style={{ color: 'var(--accent-warm)', fontWeight: 700, textDecoration: 'none' }}>Se connecter</Link>
            </div>

            <div style={{ borderTop: '1px solid var(--border-default)', paddingTop: '16px', textAlign: 'center' }}>
              <Link href="/recruiter/signup" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', textDecoration: 'none' }}>
                Vous représentez une entreprise ? <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Créer un compte Recruteur →</span>
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
