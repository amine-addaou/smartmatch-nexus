'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { SectionHeader, SurfaceCard, StatusBadge, EmptyState } from '@/components/ui'

export default function RecruiterJobDetailPage() {
  const params = useParams()
  const jobId = String(params?.['id'] || '')

  const [job, setJob] = useState<any>(null)
  const [matches, setMatches] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [copilotLoading, setCopilotLoading] = useState(false)
  const [copilotNotes, setCopilotNotes] = useState<any>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      try {
        setLoading(true)
        const [jobRes, matchesRes] = await Promise.all([
          fetch(`/api/v1/jobs/${jobId}`, { credentials: 'include' }),
          fetch(`/api/v1/jobs/${jobId}/matches`, { credentials: 'include' }).catch(() => null),
        ])

        if (!jobRes.ok) {
          setErrorMsg('Offre introuvable ou accès non autorisé.')
          return
        }
        const jobData = await jobRes.json()
        setJob(jobData.data || null)

        if (matchesRes?.ok) {
          const matchData = await matchesRes.json()
          setMatches(Array.isArray(matchData.data) ? matchData.data : [])
        }
      } finally {
        setLoading(false)
      }
    }
    if (jobId) load()
  }, [jobId])

  const generateInterviewKit = async () => {
    if (!job) return
    setCopilotLoading(true)
    try {
      const res = await fetch('/api/v1/intelligence/recruiter-copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'interview_kit',
          jobId: job.id,
          title: job.title,
          description: job.description,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        setCopilotNotes(data.data || null)
      }
    } finally {
      setCopilotLoading(false)
    }
  }

  return (
    <div style={{ maxWidth: '1120px', margin: '0 auto', padding: '44px 24px 80px' }}>
      <div style={{ marginBottom: '18px' }}>
        <Link href="/recruiter" style={{ color: 'var(--cyan)', fontSize: '0.86rem', fontWeight: 700, textDecoration: 'none' }}>
          &larr; Retour à l&apos;espace recruteur
        </Link>
      </div>

      {loading ? (
        <SurfaceCard><p style={{ margin: 0, color: 'var(--text-secondary)' }}>Chargement de l&apos;offre et des profils compatibles...</p></SurfaceCard>
      ) : errorMsg || !job ? (
        <EmptyState
          title="Offre inaccessible"
          description={errorMsg || 'Cette offre n’existe pas ou vous n’avez pas les droits associés.'}
          actionHref="/recruiter"
          actionLabel="Retour"
        />
      ) : (
        <div style={{ display: 'grid', gap: '24px' }}>
          <SectionHeader
            badge={`${job.contractType || 'Poste'} · ${job.workMode || 'Hybride'}`}
            badgeTone="violet"
            title={job.title}
            subtitle={`${job.companyName || 'Votre entreprise'} · ${job.city || 'Non précisé'}`}
            rightAction={
              <button type="button" onClick={generateInterviewKit} disabled={copilotLoading} className="btn btn-primary">
                {copilotLoading ? 'Génération...' : 'Générer grille d’entretien IA'}
              </button>
            }
          />

          <SurfaceCard>
            <h2 style={{ margin: '0 0 10px', fontSize: '1.15rem', fontWeight: 800 }}>Description du poste</h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.7, whiteSpace: 'pre-line' }}>
              {job.description}
            </p>
          </SurfaceCard>

          {copilotNotes && (
            <SurfaceCard accent="cyan">
              <StatusBadge tone="cyan">Recruiter Copilot</StatusBadge>
              <h2 style={{ margin: '10px 0 12px', fontSize: '1.15rem', fontWeight: 800 }}>
                Grille d&apos;entretien structurée sans biais
              </h2>
              {Array.isArray(copilotNotes.questions) && (
                <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                  {copilotNotes.questions.map((q: string, idx: number) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              )}
              {copilotNotes.evaluationRubric && (
                <p style={{ margin: '12px 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                  <strong>Critères d&apos;évaluation :</strong> {copilotNotes.evaluationRubric}
                </p>
              )}
            </SurfaceCard>
          )}

          <SurfaceCard>
            <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem', fontWeight: 800 }}>
              Candidats compatibles ({matches.length})
            </h2>
            {matches.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Aucun match calculé pour l&apos;instant. Publiez l&apos;offre ou explorez le vivier dans /recruiter/candidates.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {matches.map((m: any) => (
                  <div
                    key={m.match?.id || m.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '14px 16px',
                      borderRadius: '14px',
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-subtle)',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 800 }}>
                        {m.candidate?.headline || 'Profil Candidat'}
                        {m.candidate?.ghostModeEnabled && ' (Ghost Mode)'}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {m.candidate?.currentCity || 'Localisation confidentielle'}
                      </div>
                    </div>
                    <StatusBadge tone="emerald">
                      Compatibilité {Math.round(Number(m.match?.overallScore ?? m.overallScore ?? 0))}%
                    </StatusBadge>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}
    </div>
  )
}
