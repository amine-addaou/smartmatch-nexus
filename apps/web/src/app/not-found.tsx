'use client'

// ==============================================================================
// SmartMatch Nexus — 404 Not Found Page
// Premium cyber-minimalist design with official branding and i18n
// ==============================================================================

import Link from 'next/link'
import { useTranslation } from '@/lib/i18n'
import { BrandLogo } from '@/components/BrandLogo'

export default function NotFound() {
  const { t } = useTranslation()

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

        <div
          style={{
            fontSize: '5rem',
            fontWeight: 900,
            lineHeight: 1,
            marginBottom: '16px',
            background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            letterSpacing: '-2px',
          }}
        >
          404
        </div>

        <h1 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
          {t('errors.page_not_found_title')}
        </h1>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '32px' }}>
          {t('errors.page_not_found_desc')}
        </p>

        <div style={{ display: 'flex', gap: '14px', justifyContent: 'center' }}>
          <Link
            href="/"
            className="btn btn-primary"
            style={{ padding: '12px 28px', fontSize: '0.95rem', fontWeight: 700 }}
          >
            {t('errors.page_not_found_cta')}
          </Link>
          <Link
            href="/jobs"
            className="btn btn-secondary"
            style={{ padding: '12px 24px', fontSize: '0.95rem', fontWeight: 600 }}
          >
            {t('nav.jobs')}
          </Link>
        </div>
      </div>
    </div>
  )
}
