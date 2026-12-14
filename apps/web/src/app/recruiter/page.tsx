'use client'

// ==============================================================================
// SmartMatch Nexus — Recruiter Portal (/recruiter)
// Unauthenticated: Introduction to Precision Semantic Sourcing & Zero-Bias
// Authenticated: Dashboard with Openings, Anonymized Matches & Pipeline
// ==============================================================================

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useTranslation } from '@/lib/i18n'
import { BrandLogo } from '@/components/BrandLogo'
import { NexusAIChat } from '@/components/NexusAIChat'

export default function RecruiterPage() {
  const { t } = useTranslation()
  const [company, setCompany] = useState<any>(null)
  const [jobs, setJobs] = useState<any[]>([])
  const [analytics, setAnalytics] = useState<{
    activeJobs: number
    totalJobs: number
    totalApplications: number
    shortlistedApplications: number
    interviewsScheduled: number
    highQualityMatches: number
    matchRateAvg: number
  } | null>(null)
  const [recommendations, setRecommendations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false)

  useEffect(() => {
    async function loadCompany() {
      // Timeout de sécurité : si l'API ne répond pas en 8s, on sort du loading
      const safetyTimer = setTimeout(() => setLoading(false), 8000)
      try {
        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), 7000)

        const [meRes, compRes, jobsRes, analyticsRes, recRes] = await Promise.all([
          fetch('/api/v1/auth/me', { signal: controller.signal, credentials: 'include' }).catch(() => null),
          fetch('/api/v1/recruiter/company', { signal: controller.signal, credentials: 'include' }).catch(() => null),
          fetch('/api/v1/recruiter/jobs', { signal: controller.signal, credentials: 'include' }).catch(() => null),
          fetch('/api/v1/recruiter/analytics', { signal: controller.signal, credentials: 'include' }).catch(() => null),
          fetch('/api/v1/recommendations/recruiter', { signal: controller.signal, credentials: 'include' }).catch(() => null),
        ])
        clearTimeout(timeoutId)

        let authed = false
        if (meRes && meRes.ok) {
          const meData = await meRes.json().catch(() => null)
          const u = meData?.data?.user
          if (u && (u.role === 'recruiter' || u.role === 'company_admin' || u.role === 'platform_admin')) {
            authed = true
          }
        }

        if (compRes && compRes.ok) {
          const data = await compRes.json()
          if (data.success && data.data) {
            setCompany(data.data)
            authed = true
          }
        }
        setIsAuthenticated(authed)

        if (jobsRes && jobsRes.ok) {
          const jobsData = await jobsRes.json()
          if (jobsData.success) {
            setJobs(jobsData.data || [])
          }
        }

        if (analyticsRes && analyticsRes.ok) {
          const analyticsData = await analyticsRes.json()
          if (analyticsData.success && analyticsData.data) {
            setAnalytics(analyticsData.data)
          }
        }

        if (recRes && recRes.ok) {
          const recData = await recRes.json()
          if (recData.success && recData.recommendations) {
            setRecommendations(recData.recommendations)
          }
        }
      } catch {
        setIsAuthenticated(false)
      } finally {
        clearTimeout(safetyTimer)
        setLoading(false)
      }
    }

    loadCompany()
  }, [])

  // Loading state
  if (loading) {
    return (
      <div
        style={{
          minHeight: '60vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px',
          padding: '80px 20px',
          background: 'var(--bg-primary)',
        }}
      >
        <BrandLogo size={52} showText={false} />
        <div
          style={{
            width: '36px',
            height: '36px',
            border: '3px solid rgba(180, 83, 9, 0.15)',
            borderTopColor: 'var(--cyan, var(--accent-warm))',
            borderRadius: '50%',
            animation: 'spin 0.9s linear infinite',
          }}
        />
        <p style={{ color: 'var(--text-secondary, #8E8E93)', fontSize: '0.95rem', margin: 0 }}>
          Chargement de l&apos;espace recruteur…
        </p>
      </div>
    )
  }

  // ===========================================================================
  // 1. VISITOR / UNAUTHENTICATED RECRUITER INTRO PAGE
  // ===========================================================================
  if (!isAuthenticated) {
    return (
      <div className="container" style={{ padding: '60px 0 100px', maxWidth: '960px' }}>
        {/* Intro Header */}
        <div style={{ textAlign: 'center', marginBottom: '56px' }}>
          <div
            className="badge badge-score"
            style={{
              marginBottom: '20px',
              padding: '6px 16px',
              fontSize: '0.8rem',
              fontWeight: 700,
              letterSpacing: '0.05em',
            }}
          >
            ESPACE RECRUTEUR
          </div>
          <h1
            style={{
              fontSize: 'clamp(2.2rem, 4vw, 3.4rem)',
              fontWeight: 900,
              letterSpacing: '-1.2px',
              lineHeight: 1.15,
              marginBottom: '18px',
              color: 'var(--text-primary)',
            }}
          >
            {t('recruiter.intro_title')}
          </h1>
          <p
            style={{
              fontSize: '1.15rem',
              color: 'var(--text-secondary)',
              maxWidth: '700px',
              margin: '0 auto 36px',
              lineHeight: 1.6,
            }}
          >
            {t('recruiter.intro_subtitle')}
          </p>

          <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link
              href="/recruiter/signup"
              className="btn btn-primary"
              style={{ padding: '14px 32px', fontSize: '1rem', fontWeight: 700 }}
            >
              {t('recruiter.intro_cta_register')}
            </Link>
            <Link
              href="/login"
              className="btn btn-secondary"
              style={{ padding: '14px 28px', fontSize: '1rem', fontWeight: 600 }}
            >
              {t('recruiter.intro_cta_login')}
            </Link>
          </div>
        </div>

        {/* 5-Step Recruiter Process */}
        <div
          className="glass-panel"
          style={{
            padding: '40px 32px',
            borderRadius: '24px',
            border: '1px solid var(--border-default)',
            background: 'var(--bg-secondary)',
            marginBottom: '40px',
          }}
        >
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '28px', color: 'var(--text-primary)' }}>
            Le sourcing sémantique de nouvelle génération :
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: 'var(--violet-dim)',
                  color: 'var(--violet)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  flexShrink: 0,
                }}
              >
                1
              </div>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1rem', marginBottom: '2px' }}>
                  {t('recruiter.intro_step1')}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  Définissez compétences requises, bonus, niveau d'expérience, salaire et politique de télétravail.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: 'var(--violet-dim)',
                  color: 'var(--violet)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  flexShrink: 0,
                }}
              >
                2
              </div>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1rem', marginBottom: '2px' }}>
                  {t('recruiter.intro_step2')}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  Génération immédiate d'embeddings vectoriels 768-dim sur infrastructure souveraine.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: 'var(--violet-dim)',
                  color: 'var(--violet)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  flexShrink: 0,
                }}
              >
                3
              </div>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1rem', marginBottom: '2px' }}>
                  {t('recruiter.intro_step3')}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  Calcul hybride combinant similarité cosinus (pgvector) et pondérations métier strictes.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: 'var(--violet-dim)',
                  color: 'var(--violet)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  flexShrink: 0,
                }}
              >
                4
              </div>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1rem', marginBottom: '2px' }}>
                  {t('recruiter.intro_step4')}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  Évaluez les compétences sans biais grâce au Mode Ghost qui masque l'identité des candidats.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: 'var(--violet-dim)',
                  color: 'var(--violet)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  flexShrink: 0,
                }}
              >
                5
              </div>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1rem', marginBottom: '2px' }}>
                  {t('recruiter.intro_step5')}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  {t('recruiter.double_consent_info')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ===========================================================================
  // 2. AUTHENTICATED RECRUITER DASHBOARD
  // ===========================================================================
  return (
    <div className="container" style={{ padding: '40px 0 80px' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px',
          marginBottom: '36px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '2.4rem', fontWeight: 900, marginBottom: '6px', color: 'var(--text-primary)' }}>
            {t('recruiter.dashboard_title')}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.02rem' }}>
            {company ? `${company.name} — ${company.industry || 'Tech'}` : t('recruiter.dashboard_subtitle')}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          {company?.slug && (
            <Link
              href={`/companies/${company.slug}`}
              className="btn btn-secondary"
              style={{ padding: '8px 16px', fontSize: '0.85rem' }}
            >
              Vitrine Publique ↗
            </Link>
          )}
          <Link href="/recruiter/jobs/new" className="btn btn-primary">
            {t('recruiter.publish_job')}
          </Link>
          <Link href="/recruiter/candidates" className="btn btn-secondary">
            {t('recruiter.talent_pool')}
          </Link>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '20px',
          marginBottom: '36px',
        }}
      >
        {/* Active Jobs */}
        <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', background: 'var(--bg-secondary)' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
            {t('recruiter.active_jobs')}
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--violet)' }}>
            {analytics ? analytics.activeJobs : jobs.filter((j) => j.status === 'published').length}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '8px' }}>
            Postées sur Nexus ({jobs.length} total)
          </div>
        </div>

        {/* Matching Profiles */}
        <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', background: 'var(--bg-secondary)' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
            {t('recruiter.matching_profiles')}
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--cyan)' }}>
            {analytics ? analytics.highQualityMatches : 0}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '8px' }}>
            Compatibilité &ge; 70%
          </div>
        </div>

        {/* Pipeline Candidates */}
        <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', background: 'var(--bg-secondary)' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
            {t('recruiter.pipeline_candidates')}
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 800, color: '#34D399' }}>
            {analytics ? analytics.totalApplications : 0}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '8px' }}>
            Candidatures reçues
          </div>
        </div>

        {/* Interviews Scheduled */}
        <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', background: 'var(--bg-secondary)' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
            Entretiens &amp; Shortlist
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 800, color: '#FBBF24' }}>
            {analytics ? analytics.shortlistedApplications + analytics.interviewsScheduled : 0}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '8px' }}>
            En attente accord talent
          </div>
        </div>
      </div>

      {/* Recruiter Smart Recommendations */}
      {recommendations.length > 0 && (
        <div
          className="glass-panel"
          style={{
            padding: '28px',
            borderRadius: '20px',
            border: '1px solid var(--border-default)',
            background: 'var(--bg-secondary)',
            marginBottom: '32px',
          }}
        >
          <div style={{ marginBottom: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span style={{ fontSize: '1.2rem' }}>💡</span>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Recommandations de recrutement personnalisées
              </h2>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: 0 }}>
              Suggestions algorithmiques basées sur vos offres publiées et la composition réelle du vivier de talents.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                style={{
                  padding: '20px',
                  borderRadius: '16px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: 'rgba(180, 83, 9, 0.1)',
                        color: 'var(--cyan)',
                        border: '1px solid rgba(180, 83, 9, 0.25)',
                        textTransform: 'uppercase',
                      }}
                    >
                      {rec.badge}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
                    {rec.title}
                  </h3>

                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '14px' }}>
                    {rec.description}
                  </p>

                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      marginBottom: '14px',
                      fontSize: '0.78rem',
                    }}
                  >
                    <div style={{ color: 'var(--cyan)', fontWeight: 700, marginBottom: '2px' }}>
                      Pourquoi cette recommandation ?
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {rec.whyRecommended}
                    </div>
                  </div>
                </div>

                {rec.suggestedAction && (
                  <Link
                    href={rec.suggestedAction.url || '/recruiter'}
                    className="btn btn-secondary"
                    style={{
                      width: '100%',
                      textAlign: 'center',
                      padding: '8px 14px',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                    }}
                  >
                    {rec.suggestedAction.label} →
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Jobs List */}
      <div
        className="glass-panel"
        style={{
          padding: '32px',
          borderRadius: '20px',
          border: '1px solid var(--border-default)',
          background: 'var(--bg-secondary)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <div>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              Vos Offres Actives
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '4px 0 0' }}>
              Chaque offre est automatiquement vectorisée pour le matching continu.
            </p>
          </div>
          <Link href="/recruiter/jobs/new" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
            {t('recruiter.publish_job')}
          </Link>
        </div>

        {jobs.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 20px' }}>
            <div style={{ fontSize: '2.4rem', marginBottom: '12px' }}>📋</div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
              {t('recruiter.no_jobs_title')}
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '20px', maxWidth: '480px', margin: '0 auto 20px' }}>
              {t('recruiter.no_jobs_desc')}
            </p>
            <Link href="/recruiter/jobs/new" className="btn btn-primary" style={{ padding: '10px 24px', fontSize: '0.9rem' }}>
              {t('recruiter.publish_job')}
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {jobs.map((job: any) => (
              <div
                key={job.id}
                style={{
                  padding: '20px',
                  borderRadius: '14px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '16px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
                    {job.title}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    {job.location || 'Paris'} • {job.contractType || 'CDI'} • {job.workMode || 'Hybrid'}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span
                    style={{
                      padding: '4px 10px',
                      borderRadius: '12px',
                      background: 'rgba(52, 211, 153, 0.15)',
                      color: '#34D399',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                    }}
                  >
                    ACTIVE
                  </span>
                  <Link
                    href={`/recruiter/jobs/${job.id}`}
                    className="btn btn-secondary"
                    style={{ padding: '6px 14px', fontSize: '0.82rem' }}
                  >
                    Gérer →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <NexusAIChat mode="recruiter_copilot" />
    </div>
  )
}
