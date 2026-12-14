'use client'

// ==============================================================================
// SmartMatch Nexus — Global Error Boundary Page
// Secure, localized error handling without raw server stack traces
// ==============================================================================

import { useEffect } from 'react'
import Link from 'next/link'
import { useTranslation } from '@/lib/i18n'
import { BrandLogo } from '@/components/BrandLogo'

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const { t } = useTranslation()

  useEffect(() => {
    // Log error internally without exposing sensitive details to the DOM
    console.error('Captured client error:', error.message)
  }, [error])

  return (
    <div
      style={{
        minHeight: '75vh',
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
          padding: '48px 32px',
          borderRadius: '24px',
          border: '1px solid var(--border-default)',
          background: 'var(--bg-secondary)',
          boxShadow: 'var(--shadow-xl)',
        }}
      >
        <div style={{ marginBottom: '24px' }}>
          <BrandLogo size={44} showText={false} />
        </div>

        <div style={{ fontSize: '3rem', marginBottom: '16px' }}>⚠️</div>

        <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
          {t('errors.server_error_title')}
        </h1>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '32px' }}>
          {t('errors.server_error_desc')}
        </p>

        <div style={{ display: 'flex', gap: '14px', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={() => reset()}
            className="btn btn-primary"
            style={{ padding: '12px 28px', fontSize: '0.95rem', fontWeight: 700 }}
          >
            {t('errors.retry_cta')}
          </button>
          <Link
            href="/"
            className="btn btn-secondary"
            style={{ padding: '12px 24px', fontSize: '0.95rem', fontWeight: 600 }}
          >
            {t('errors.page_not_found_cta')}
          </Link>
        </div>
      </div>
    </div>
  )
}
