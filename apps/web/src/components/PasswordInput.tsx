'use client'

// ==============================================================================
// SmartMatch Nexus — PasswordInput Component with Eye Toggle & Strength Meter
// Accessible, Cyber-Minimalism Premium styling, real-time validation
// ==============================================================================

import { useState, useId } from 'react'

export interface PasswordStrength {
  score: number // 0 to 4
  label: 'weak' | 'fair' | 'good' | 'strong'
  hasMinLength: boolean
  hasUpper: boolean
  hasLower: boolean
  hasNumber: boolean
  hasSpecial: boolean
  isValid: boolean
}

export function evaluatePassword(pwd: string): PasswordStrength {
  const hasMinLength = pwd.length >= 12
  const hasUpper = /[A-Z]/.test(pwd)
  const hasLower = /[a-z]/.test(pwd)
  const hasNumber = /\d/.test(pwd)
  const hasSpecial = /[^A-Za-z0-9]/.test(pwd)

  let score = 0
  if (hasMinLength) score++
  if (hasUpper && hasLower) score++
  if (hasNumber) score++
  if (hasSpecial) score++

  let label: 'weak' | 'fair' | 'good' | 'strong' = 'weak'
  if (score >= 4 && pwd.length >= 14) label = 'strong'
  else if (score >= 4) label = 'good'
  else if (score >= 2) label = 'fair'

  const isValid = hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial

  return {
    score,
    label,
    hasMinLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    isValid,
  }
}

interface PasswordInputProps {
  value: string
  onChange: (val: string) => void
  label?: string
  placeholder?: string
  id?: string
  name?: string
  autoComplete?: string
  required?: boolean
  showStrength?: boolean
  showMatchIndicator?: boolean
  matchValue?: string
  helperText?: string
}

export function PasswordInput({
  value,
  onChange,
  label,
  placeholder = '••••••••••••••••',
  id,
  name = 'password',
  autoComplete = 'current-password',
  required = false,
  showStrength = false,
  showMatchIndicator = false,
  matchValue,
  helperText,
}: PasswordInputProps) {
  const [showPassword, setShowPassword] = useState(false)
  const autoId = useId()
  const inputId = id || autoId

  const strength = evaluatePassword(value)
  const isMatch = showMatchIndicator && matchValue !== undefined && value.length > 0 && value === matchValue
  const isMismatch = showMatchIndicator && matchValue !== undefined && value.length > 0 && value !== matchValue

  const strengthColor =
    strength.label === 'strong'
      ? 'var(--accent-warm)'
      : strength.label === 'good'
      ? '#10B981'
      : strength.label === 'fair'
      ? '#F59E0B'
      : '#EF4444'

  const strengthLabelMap = {
    weak: 'Faible',
    fair: 'Moyen',
    good: 'Robuste',
    strong: 'Excellent (Haute sécurité)',
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
      {label && (
        <label
          htmlFor={inputId}
          style={{
            fontSize: '0.85rem',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            letterSpacing: '0.01em',
          }}
        >
          {label} {required && <span style={{ color: '#EF4444' }}>*</span>}
        </label>
      )}

      <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
        <input
          id={inputId}
          name={name}
          type={showPassword ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          autoComplete={autoComplete}
          style={{
            width: '100%',
            padding: '12px 44px 12px 14px',
            borderRadius: '12px',
            border: `1px solid ${
              isMismatch
                ? '#EF4444'
                : isMatch
                ? '#10B981'
                : 'var(--border-default)'
            }`,
            background: 'var(--bg-input)',
            color: 'var(--text-primary)',
            fontSize: '0.95rem',
            fontFamily: showPassword ? 'inherit' : 'monospace',
            outline: 'none',
            transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
          }}
          className="form-input"
        />

        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={showPassword}
          title={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          style={{
            position: 'absolute',
            right: '10px',
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            padding: '6px',
            borderRadius: '8px',
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'color 0.2s ease',
          }}
        >
          {showPassword ? (
            // Eye Open SVG
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          ) : (
            // Eye Slash SVG
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
              <line x1="1" y1="1" x2="23" y2="23" />
            </svg>
          )}
        </button>
      </div>

      {/* Match or mismatch alert */}
      {showMatchIndicator && value.length > 0 && matchValue !== undefined && (
        <div style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
          {isMatch ? (
            <span style={{ color: '#10B981', fontWeight: 600 }}>✓ Les mots de passe correspondent</span>
          ) : (
            <span style={{ color: '#EF4444', fontWeight: 600 }}>⚠ Les mots de passe ne correspondent pas</span>
          )}
        </div>
      )}

      {/* Real-time Strength Meter */}
      {showStrength && value.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Sécurité du mot de passe :</span>
            <span style={{ color: strengthColor, fontWeight: 700 }}>
              {strengthLabelMap[strength.label]}
            </span>
          </div>

          {/* 4 segmented bars */}
          <div style={{ display: 'flex', gap: '4px', height: '4px', width: '100%' }}>
            {[1, 2, 3, 4].map((step) => (
              <div
                key={step}
                style={{
                  flex: 1,
                  height: '100%',
                  borderRadius: '2px',
                  background:
                    step <= strength.score
                      ? strengthColor
                      : 'var(--border-default)',
                  transition: 'background 0.3s ease',
                }}
              />
            ))}
          </div>

          {/* Checklist criteria */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: '4px 10px',
              marginTop: '4px',
              fontSize: '0.72rem',
              color: 'var(--text-secondary)',
            }}
          >
            <span style={{ color: strength.hasMinLength ? '#10B981' : 'var(--text-secondary)' }}>
              {strength.hasMinLength ? '✓' : '○'} 12 caractères min.
            </span>
            <span style={{ color: strength.hasUpper ? '#10B981' : 'var(--text-secondary)' }}>
              {strength.hasUpper ? '✓' : '○'} 1 majuscule
            </span>
            <span style={{ color: strength.hasLower ? '#10B981' : 'var(--text-secondary)' }}>
              {strength.hasLower ? '✓' : '○'} 1 minuscule
            </span>
            <span style={{ color: strength.hasNumber ? '#10B981' : 'var(--text-secondary)' }}>
              {strength.hasNumber ? '✓' : '○'} 1 chiffre
            </span>
            <span style={{ color: strength.hasSpecial ? '#10B981' : 'var(--text-secondary)' }}>
              {strength.hasSpecial ? '✓' : '○'} 1 caractère spécial
            </span>
          </div>
        </div>
      )}

      {helperText && !showStrength && (
        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
          {helperText}
        </span>
      )}
    </div>
  )
}

