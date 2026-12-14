'use client'

// ==============================================================================
// SmartMatch Nexus — Interactive Match Demonstration (UX Presentation)
// Allows visitors to explore score explainability, required vs bonus skills,
// and salary/remote compatibility drilldowns with full transparency.
// ==============================================================================

import { useState } from 'react'
import { useTranslation } from '@/lib/i18n'

export function InteractiveMatchDemo() {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState<boolean>(false)

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '780px',
        margin: '0 auto',
      }}
    >
      {/* Interactive Card */}
      <div
        className="glass-panel"
        style={{
          borderRadius: '20px',
          border: '1px solid var(--border-default)',
          background: 'var(--bg-secondary)',
          boxShadow: 'var(--shadow-lg)',
          overflow: 'hidden',
          transition: 'all 0.3s ease',
          cursor: 'pointer',
        }}
        onClick={() => setExpanded(!expanded)}
      >
        {/* Card Header */}
        <div
          style={{
            padding: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '16px',
            borderBottom: expanded ? '1px solid var(--border-subtle)' : 'none',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '10px',
                  background: 'rgba(180, 83, 9, 0.12)',
                  color: 'var(--cyan)',
                  letterSpacing: '0.04em',
                }}
              >
                UX DEMO
              </span>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                {t('landing.demo_company')}
              </span>
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              {t('landing.demo_role')}
            </h3>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div
              style={{
                fontSize: '1.6rem',
                fontWeight: 900,
                color: 'var(--cyan)',
                lineHeight: 1,
              }}
            >
              94%
            </div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#34D399', marginTop: '4px' }}>
              MATCH SCORE
            </div>
          </div>
        </div>

        {/* Quick Criteria Pills */}
        <div
          style={{
            padding: '0 24px 20px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', color: 'var(--text-primary)' }}>
            <span style={{ color: '#34D399', fontWeight: 800 }}>✓</span> Node.js / TS
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', color: 'var(--text-primary)' }}>
            <span style={{ color: '#34D399', fontWeight: 800 }}>✓</span> PostgreSQL / pgvector
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', color: 'var(--text-primary)' }}>
            <span style={{ color: '#34D399', fontWeight: 800 }}>✓</span> Redis / BullMQ
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', color: 'var(--text-primary)' }}>
            <span style={{ color: '#34D399', fontWeight: 800 }}>✓</span> {t('landing.demo_criteria_remote')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', color: 'var(--text-primary)' }}>
            <span style={{ color: '#34D399', fontWeight: 800 }}>✓</span> 80k - 100k€
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', color: 'var(--text-primary)' }}>
            <span style={{ color: '#34D399', fontWeight: 800 }}>✓</span> {t('landing.demo_criteria_exp')} (5+ ans)
          </div>
        </div>

        {/* Click hint footer banner */}
        <div
          style={{
            padding: '10px 24px',
            background: 'rgba(180, 83, 9, 0.04)',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.8rem',
            color: 'var(--cyan)',
            fontWeight: 600,
          }}
        >
          <span>{expanded ? '▲ Masquer l\'explication détaillée' : `▼ ${t('landing.demo_click_hint')}`}</span>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 400 }}>
            * Aperçu interactif explicatif
          </span>
        </div>

        {/* Detailed Explainability Breakdown (Revealed on click) */}
        {expanded && (
          <div
            style={{
              padding: '24px',
              background: 'var(--bg-tertiary)',
              borderTop: '1px solid var(--border-default)',
            }}
          >
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '14px' }}>
              {t('matching.why_title')}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Factor 1: Required Skills */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{t('landing.demo_criteria_skills')}</span>
                  <span style={{ color: '#34D399', fontWeight: 700 }}>4 / 4 validées (100%)</span>
                </div>
                <div style={{ height: '6px', borderRadius: '3px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: '100%', height: '100%', background: '#34D399', borderRadius: '3px' }} />
                </div>
              </div>

              {/* Factor 2: Experience */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{t('landing.demo_criteria_exp')}</span>
                  <span style={{ color: 'var(--cyan)', fontWeight: 700 }}>Senior (6.5 ans vs 5 ans requis)</span>
                </div>
                <div style={{ height: '6px', borderRadius: '3px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: '95%', height: '100%', background: 'var(--cyan)', borderRadius: '3px' }} />
                </div>
              </div>

              {/* Factor 3: Bonus Skills */}
              <div
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  background: 'rgba(180, 83, 9, 0.1)',
                  border: '1px solid rgba(180, 83, 9, 0.25)',
                  fontSize: '0.82rem',
                }}
              >
                <div style={{ fontWeight: 700, color: 'var(--violet)', marginBottom: '2px' }}>
                  {t('landing.demo_bonus_skills')}
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  {t('landing.demo_bonus_skills_val')}
                </div>
              </div>

              {/* Factor 4: Missing Skills with Upskilling */}
              <div
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  background: 'rgba(251, 191, 36, 0.08)',
                  border: '1px solid rgba(251, 191, 36, 0.25)',
                  fontSize: '0.82rem',
                }}
              >
                <div style={{ fontWeight: 700, color: '#FBBF24', marginBottom: '2px' }}>
                  {t('landing.demo_missing_skills')}
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  {t('landing.demo_missing_skills_val')}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
