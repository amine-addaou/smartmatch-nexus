'use client'

// ==============================================================================
// SmartMatch Nexus — Hero Matching Interactive Visualization
// Cyber-Minimalism Abstract Visual: CANDIDATE -> AI MATCH ENGINE -> JOB OFFER
// Lightweight CSS/SVG micro-animations, respects prefers-reduced-motion
// ==============================================================================

import { useState, useEffect } from 'react'
import { useTranslation } from '@/lib/i18n'

export function HeroMatchingVisual() {
  const { t } = useTranslation()
  const [activeStep, setActiveStep] = useState<number>(1)

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveStep((prev) => (prev % 3) + 1)
    }, 3200)
    return () => clearInterval(interval)
  }, [])

  return (
    <div
      className="hero-matching-container glass-panel"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: '860px',
        margin: '40px auto 0',
        padding: '32px 24px',
        borderRadius: '24px',
        border: '1px solid var(--border-default)',
        background: 'linear-gradient(180deg, rgba(15, 15, 20, 0.75) 0%, rgba(10, 10, 15, 0.9) 100%)',
        boxShadow: 'var(--shadow-xl), 0 0 40px rgba(180, 83, 9, 0.06)',
        overflow: 'hidden',
      }}
    >
      {/* Background glow effects */}
      <div
        style={{
          position: 'absolute',
          top: '-20%',
          left: '20%',
          width: '300px',
          height: '200px',
          background: 'radial-gradient(circle, rgba(180, 83, 9, 0.25) 0%, transparent 70%)',
          filter: 'blur(40px)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: '-20%',
          right: '20%',
          width: '300px',
          height: '200px',
          background: 'radial-gradient(circle, rgba(180, 83, 9, 0.2) 0%, transparent 70%)',
          filter: 'blur(40px)',
          pointerEvents: 'none',
        }}
      />

      {/* Main 3-node flow */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          alignItems: 'center',
          gap: '20px',
          position: 'relative',
          zIndex: 2,
        }}
      >
        {/* Node 1: Candidate Talent */}
        <div
          style={{
            padding: '20px',
            borderRadius: '16px',
            background: activeStep === 1 ? 'rgba(180, 83, 9, 0.08)' : 'rgba(255, 255, 255, 0.03)',
            border: activeStep === 1 ? '1px solid rgba(180, 83, 9, 0.4)' : '1px solid var(--border-subtle)',
            boxShadow: activeStep === 1 ? '0 0 24px rgba(180, 83, 9, 0.15)' : 'none',
            transition: 'all 0.4s ease',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--cyan)' }}>
              01 • TALENT
            </span>
            <span
              style={{
                fontSize: '0.7rem',
                padding: '2px 8px',
                borderRadius: '12px',
                background: 'rgba(180, 83, 9, 0.15)',
                color: 'var(--cyan)',
                fontWeight: 600,
              }}
            >
              Ghost Mode ON
            </span>
          </div>

          <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
            Senior Software Architect
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '14px' }}>
            Vector AI • Node.js • Cloud Native
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <span className="badge" style={{ fontSize: '0.72rem', padding: '3px 8px' }}>TypeScript</span>
            <span className="badge" style={{ fontSize: '0.72rem', padding: '3px 8px' }}>Fastify</span>
            <span className="badge" style={{ fontSize: '0.72rem', padding: '3px 8px' }}>pgvector</span>
          </div>
        </div>

        {/* Node 2: AI Match Engine */}
        <div
          style={{
            padding: '24px 16px',
            borderRadius: '20px',
            background: 'linear-gradient(135deg, rgba(180, 83, 9, 0.15) 0%, rgba(180, 83, 9, 0.1) 100%)',
            border: activeStep === 2 ? '1px solid var(--cyan)' : '1px solid rgba(180, 83, 9, 0.3)',
            boxShadow: activeStep === 2 ? '0 0 30px rgba(180, 83, 9, 0.3)' : '0 4px 16px rgba(0,0,0,0.4)',
            textAlign: 'center',
            position: 'relative',
            transition: 'all 0.4s ease',
          }}
        >
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
              margin: '0 auto 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 16px rgba(180, 83, 9, 0.4)',
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.5">
              <path d="M12 2v4m0 12v4M2 12h4m12 0h4" strokeLinecap="round" />
              <circle cx="12" cy="12" r="4" />
            </svg>
          </div>

          <div style={{ fontSize: '0.78rem', fontWeight: 800, letterSpacing: '0.08em', color: 'var(--text-primary)' }}>
            NEXUS HYBRID ENGINE
          </div>

          <div style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--cyan)', marginTop: '4px' }}>
            94.8%
          </div>

          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
            Dense Vectors + Business Rules
          </div>
        </div>

        {/* Node 3: Qualified Job Opportunity */}
        <div
          style={{
            padding: '20px',
            borderRadius: '16px',
            background: activeStep === 3 ? 'rgba(180, 83, 9, 0.12)' : 'rgba(255, 255, 255, 0.03)',
            border: activeStep === 3 ? '1px solid rgba(180, 83, 9, 0.5)' : '1px solid var(--border-subtle)',
            boxShadow: activeStep === 3 ? '0 0 24px rgba(180, 83, 9, 0.2)' : 'none',
            transition: 'all 0.4s ease',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--violet)' }}>
              02 • OPPORTUNITY
            </span>
            <span
              style={{
                fontSize: '0.7rem',
                padding: '2px 8px',
                borderRadius: '12px',
                background: 'rgba(52, 211, 153, 0.15)',
                color: '#34D399',
                fontWeight: 600,
              }}
            >
              Full Remote
            </span>
          </div>

          <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
            Staff AI Platform Engineer
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '14px' }}>
            Nexus Infrastructure Labs • Sovereign Stack
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <span className="badge badge-success" style={{ fontSize: '0.72rem', padding: '3px 8px' }}>85-105k€</span>
            <span className="badge" style={{ fontSize: '0.72rem', padding: '3px 8px' }}>EU Timezone</span>
          </div>
        </div>
      </div>

      {/* Real-time Matching Metric Footer */}
      <div
        style={{
          marginTop: '24px',
          paddingTop: '16px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          fontSize: '0.8rem',
          color: 'var(--text-secondary)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: '#34d399',
              boxShadow: '0 0 8px #34d399',
              display: 'inline-block',
            }}
          />
          <span>Zero-Search Live Daemon • Autonomous Sourcing</span>
        </div>
        <div style={{ fontWeight: 600, color: 'var(--cyan)' }}>
          100% Explainable • Privacy Preserved
        </div>
      </div>
    </div>
  )
}
