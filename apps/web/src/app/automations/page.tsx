'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { NexusAIChat } from '@/components/NexusAIChat'

interface AutomationItem {
  id: string
  name: string
  description?: string | null
  enabled: boolean
  triggerType: string
  runCount: number
  lastRunAt?: string | null
}

interface RadarStatus {
  enabled: boolean
  intervalMinutes: number
  lastRunAt?: string | null
  totalRuns?: number
  totalAlertsSent?: number
}

interface MatchedJobPreview {
  id: string
  title: string
  companyName: string
  location: string
  contractType?: string
  workMode?: string
  url?: string
}

interface RoutineTemplate {
  key: string
  tag: string
  name: string
  description: string
  triggerType: string
  conditions: { operator: 'AND' | 'OR'; rules: Array<{ field: string; op: string; value: string | number | boolean }> }
  actions: Array<{ id: string; type: string; label: string; config: Record<string, unknown> }>
}

const CANDIDATE_ROUTINES: RoutineTemplate[] = [
  {
    key: 'high_match_alert',
    tag: 'Veille continue · 5 min',
    name: 'Alerte opportunités hautement compatibles',
    description: 'Surveille les nouvelles offres correspondant à votre spécialité et vous alerte par notification et e-mail dès qu’un poste dépasse 75% d’adéquation.',
    triggerType: 'match_created',
    conditions: { operator: 'AND' as const, rules: [{ field: 'overallScore', op: 'gte' as const, value: 75 }] },
    actions: [{ id: 's1', type: 'notify_in_app' as const, label: 'Notification directe', config: {} }],
  },
  {
    key: 'followup_j5',
    tag: 'Suivi candidatures',
    name: 'Rappel intelligent de relance (J+5)',
    description: 'Planifie automatiquement un rappel structuré 5 jours après l’envoi d’une candidature restée sans réponse.',
    triggerType: 'application_submitted',
    conditions: { operator: 'AND' as const, rules: [] },
    actions: [{ id: 's1', type: 'create_task_reminder' as const, label: 'Rappel J+5', config: {} }],
  },
  {
    key: 'cv_refresh_match',
    tag: 'Actualisation profil',
    name: 'Recalcul automatique après mise à jour du CV',
    description: 'Dès que vous ajoutez une compétence ou un nouveau CV, actualise vos correspondances et met en avant les nouveaux postes pertinents.',
    triggerType: 'cv_validated',
    conditions: { operator: 'AND' as const, rules: [] },
    actions: [{ id: 's1', type: 'notify_in_app' as const, label: 'Notification profil', config: {} }],
  },
]

const RECRUITER_ROUTINES: RoutineTemplate[] = [
  {
    key: 'shortlist_kit',
    tag: 'Entretiens',
    name: 'Préparation automatique de grille d’entretien',
    description: 'Génère une trame d’évaluation structurée et avertit l’équipe dès qu’un candidat passe en présélection.',
    triggerType: 'application_status_changed',
    conditions: { operator: 'AND' as const, rules: [{ field: 'status', op: 'eq' as const, value: 'shortlisted' }] },
    actions: [{ id: 's1', type: 'notify_in_app' as const, label: 'Notification équipe', config: {} }],
  },
  {
    key: 'job_publish_check',
    tag: 'Publication vérifiée',
    name: 'Suivi de mise en ligne d’une offre',
    description: 'Confirme la publication de votre annonce vérifiée et crée un point de suivi des premières candidatures.',
    triggerType: 'job_published',
    conditions: { operator: 'AND' as const, rules: [] },
    actions: [{ id: 's1', type: 'create_task_reminder' as const, label: 'Point de contrôle', config: {} }],
  },
]

export default function CareerRadarPage() {
  const [user, setUser] = useState<any>(null)
  const [profileHeadline, setProfileHeadline] = useState<string>('')
  const [profileCity, setProfileCity] = useState<string>('')
  const [automations, setAutomations] = useState<AutomationItem[]>([])
  const [radarStatus, setRadarStatus] = useState<RadarStatus | null>(null)
  const [liveJobs, setLiveJobs] = useState<MatchedJobPreview[]>([])
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const runLiveProfileScan = useCallback(async (headline: string, city: string) => {
    setScanning(true)
    try {
      const params = new URLSearchParams({ limit: '4' })
      if (headline) params.set('q', headline)
      if (city) params.set('city', city)
      const res = await fetch(`/api/v1/jobs?${params.toString()}`, { credentials: 'include' })
      if (res.ok) {
        const json = await res.json()
        const rows = json.data?.jobs || []
        setLiveJobs(
          rows.slice(0, 4).map((j: any) => ({
            id: j.id,
            title: j.title,
            companyName: j.companyName || j.company?.name || 'Entreprise vérifiée',
            location: [j.city, j.country].filter(Boolean).join(', ') || j.location || 'Maroc / Remote',
            contractType: j.contractType,
            workMode: j.workMode,
            url: j.applicationUrl || j.externalUrl || `/jobs`,
          }))
        )
      }
    } finally {
      setScanning(false)
    }
  }, [])

  useEffect(() => {
    async function load() {
      try {
        const [meRes, autoRes, radarRes] = await Promise.all([
          fetch('/api/v1/auth/me', { credentials: 'include' }).catch(() => null),
          fetch('/api/v1/automations', { credentials: 'include' }).catch(() => null),
          fetch('/api/v1/system/radar-status', { credentials: 'include' }).catch(() => null),
        ])

        if (meRes?.ok) {
          const meJson = await meRes.json()
          const u = meJson.data?.user || meJson.user
          setUser(u)

          if (u?.role === 'candidate') {
            const pRes = await fetch('/api/v1/candidates/me/profile', { credentials: 'include' }).catch(() => null)
            if (pRes?.ok) {
              const pj = await pRes.json()
              const h = pj.data?.profile?.headline || ''
              const c = pj.data?.profile?.currentCity || ''
              setProfileHeadline(h)
              setProfileCity(c)
              runLiveProfileScan(h, c)
            }
          }
        }

        if (autoRes?.ok) {
          const aj = await autoRes.json()
          setAutomations(Array.isArray(aj.data) ? aj.data : [])
        }

        if (radarRes?.ok) {
          const rj = await radarRes.json()
          setRadarStatus(rj.data || null)
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [runLiveProfileScan])

  const isRecruiter = user?.role === 'recruiter' || user?.role === 'company_admin'
  const availableRoutines = isRecruiter ? RECRUITER_ROUTINES : CANDIDATE_ROUTINES

  const handleActivateRoutine = async (routine: RoutineTemplate) => {
    setSavingKey(routine.key)
    setFeedback(null)
    try {
      const res = await fetch('/api/v1/automations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: routine.name,
          description: routine.description,
          triggerType: routine.triggerType,
          conditions: routine.conditions,
          actions: routine.actions,
        }),
      })
      const d = await res.json().catch(() => null)
      if (res.ok && d?.success && d.data) {
        setAutomations((prev) => [d.data, ...prev])
        setFeedback(`Routine « ${routine.name} » activée sur votre compte.`)
      }
    } finally {
      setSavingKey(null)
    }
  }

  const handleToggleAutomation = async (item: AutomationItem) => {
    const res = await fetch(`/api/v1/automations/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ enabled: !item.enabled }),
    })
    if (res.ok) {
      setAutomations((prev) => prev.map((a) => (a.id === item.id ? { ...a, enabled: !item.enabled } : a)))
      setFeedback(!item.enabled ? `Routine « ${item.name} » réactivée.` : `Routine « ${item.name} » mise en pause.`)
    }
  }

  const handleDeleteAutomation = async (id: string) => {
    const res = await fetch(`/api/v1/automations/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    })
    if (res.ok) {
      setAutomations((prev) => prev.filter((a) => a.id !== id))
      setFeedback('Routine retirée.')
    }
  }

  if (loading) {
    return (
      <div style={{ maxWidth: '1120px', margin: '0 auto', padding: '72px 24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
        Chargement de votre espace de veille...
      </div>
    )
  }

  if (!user) {
    return (
      <div style={{ maxWidth: '720px', margin: '0 auto', padding: '80px 24px', textAlign: 'center' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
          Veille &amp; Alertes Carrière
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
          Connectez-vous pour activer le suivi automatique des opportunités adaptées à votre profil.
        </p>
        <Link href="/login" className="btn btn-primary" style={{ textDecoration: 'none' }}>
          Se connecter
        </Link>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: '1120px', margin: '0 auto', padding: '44px 24px 96px' }}>
      {/* Editorial Header */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '20px', flexWrap: 'wrap', marginBottom: '34px' }}>
        <div style={{ maxWidth: '640px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--accent-warm)', marginBottom: '10px' }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10B981' }} />
            <span>Veille active &middot; Synchronisation toutes les {radarStatus?.intervalMinutes || 5} min</span>
          </div>
          <h1 style={{ margin: '0 0 10px', fontSize: 'clamp(1.9rem, 3.6vw, 2.8rem)', fontWeight: 800, lineHeight: 1.06, letterSpacing: '-0.03em', color: 'var(--text-primary)' }}>
            Votre radar d&apos;opportunités,{' '}
            <span style={{ fontFamily: "'Instrument Serif', Georgia, serif", fontStyle: 'italic', fontWeight: 400, color: 'var(--accent-warm)' }}>
              en pilote automatique.
            </span>
          </h1>
          <p style={{ margin: 0, fontSize: '0.96rem', lineHeight: 1.65, color: 'var(--text-secondary)' }}>
            Activez vos alertes intelligentes en un clic : la plateforme analyse le marché en continu selon votre profil {profileHeadline ? `(${profileHeadline})` : ''} et vous prévient au bon moment.
          </p>
        </div>

        {!isRecruiter && (
          <button
            type="button"
            disabled={scanning}
            onClick={() => runLiveProfileScan(profileHeadline, profileCity)}
            style={{
              padding: '12px 22px',
              borderRadius: '12px',
              background: 'var(--text-primary)',
              color: 'var(--bg-primary)',
              border: 'none',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: scanning ? 'wait' : 'pointer',
            }}
          >
            {scanning ? 'Analyse en cours...' : 'Actualiser mon radar'}
          </button>
        )}
      </header>

      {feedback && (
        <div
          style={{
            marginBottom: '24px',
            padding: '14px 18px',
            borderRadius: '14px',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            color: '#047857',
            fontSize: '0.9rem',
            fontWeight: 700,
          }}
        >
          {feedback}
        </div>
      )}

      {/* Live Radar Matched Opportunities for Candidate */}
      {!isRecruiter && (
        <section style={{ marginBottom: '44px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Détecté pour votre profil {profileCity ? `· ${profileCity}` : ''}
              </h2>
            </div>
            <Link href={profileHeadline ? `/jobs?q=${encodeURIComponent(profileHeadline)}` : '/jobs'} style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--accent-warm)', textDecoration: 'none' }}>
              Voir toutes les offres compatibles →
            </Link>
          </div>

          {liveJobs.length === 0 ? (
            <div style={{ padding: '24px', borderRadius: '20px', background: 'var(--bg-secondary)', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Complétez votre titre professionnel dans <Link href="/settings" style={{ color: 'var(--accent-warm)', fontWeight: 700 }}>Paramètres</Link> pour affiner la détection automatique.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
              {liveJobs.map((job) => (
                <a
                  key={job.id}
                  href={job.url || '/jobs'}
                  target={job.url?.startsWith('http') ? '_blank' : undefined}
                  rel={job.url?.startsWith('http') ? 'noreferrer' : undefined}
                  style={{
                    padding: '20px',
                    borderRadius: '20px',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-default)',
                    textDecoration: 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '12px',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--accent-warm)', marginBottom: '6px' }}>
                      {job.companyName}
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)', lineHeight: 1.32, marginBottom: '6px' }}>
                      {job.title}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{job.location}</div>
                  </div>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-warm)' }}>Consulter l&apos;offre →</span>
                </a>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 1-Click Smart Routines (Filtered by User Role!) */}
      <section style={{ marginBottom: '44px' }}>
        <h2 style={{ margin: '0 0 16px', fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)' }}>
          Routines intelligentes prêtes à activer
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '18px' }}>
          {availableRoutines.map((routine) => {
            const alreadyActive = automations.some((a) => a.name === routine.name)
            return (
              <div
                key={routine.key}
                style={{
                  padding: '24px',
                  borderRadius: '22px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-default)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '18px',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <div>
                  <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: '999px', background: 'var(--accent-soft)', color: 'var(--accent-warm)', fontSize: '0.72rem', fontWeight: 700, marginBottom: '12px' }}>
                    {routine.tag}
                  </span>
                  <h3 style={{ margin: '0 0 8px', fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.28 }}>
                    {routine.name}
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                    {routine.description}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={alreadyActive || savingKey === routine.key}
                  onClick={() => handleActivateRoutine(routine)}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '11px',
                    border: alreadyActive ? '1px solid rgba(16, 185, 129, 0.35)' : 'none',
                    background: alreadyActive ? 'rgba(16, 185, 129, 0.1)' : 'var(--text-primary)',
                    color: alreadyActive ? '#047857' : 'var(--bg-primary)',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    cursor: alreadyActive ? 'default' : 'pointer',
                    alignSelf: 'flex-start',
                  }}
                >
                  {alreadyActive ? 'Activée ✓' : savingKey === routine.key ? 'Activation...' : 'Activer cette routine'}
                </button>
              </div>
            )
          })}
        </div>
      </section>

      {/* Active User Routines */}
      <section>
        <h2 style={{ margin: '0 0 16px', fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)' }}>
          Mes routines actives ({automations.length})
        </h2>

        {automations.length === 0 ? (
          <div style={{ padding: '28px', borderRadius: '22px', background: 'var(--bg-secondary)', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Aucune routine active pour le moment. Cliquez sur l&apos;une des cartes ci-dessus pour démarrer votre veille automatique.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {automations.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: '20px 24px',
                  borderRadius: '18px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-default)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '16px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.98rem', color: 'var(--text-primary)' }}>{item.name}</span>
                    <span
                      style={{
                        padding: '3px 9px',
                        borderRadius: '999px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        background: item.enabled ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-tertiary)',
                        color: item.enabled ? '#047857' : 'var(--text-muted)',
                      }}
                    >
                      {item.enabled ? 'Actif' : 'En pause'}
                    </span>
                  </div>
                  {item.description && (
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{item.description}</div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => handleToggleAutomation(item)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-primary)',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                  >
                    {item.enabled ? 'Mettre en pause' : 'Réactiver'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAutomation(item.id)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '10px',
                      border: '1px solid rgba(220, 38, 38, 0.25)',
                      background: 'transparent',
                      color: '#DC2626',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                  >
                    Retirer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <NexusAIChat mode="candidate_coach" candidateName={user?.firstName} />
    </div>
  )
}
