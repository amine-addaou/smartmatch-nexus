'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

export default function CandidateApplicationsPage() {
  const [applications, setApplications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadApplications() {
      try {
        const res = await fetch('/api/v1/candidates/me/applications', { credentials: 'include' })
        if (res.ok) {
          const data = await res.json()
          if (data.success) {
            setApplications(data.data || [])
          }
        }
      } catch (err) {
        console.error('Erreur chargement candidatures:', err)
      } finally {
        setLoading(false)
      }
    }

    loadApplications()
  }, [])

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'sent':
        return <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa' }}>Envoyée</span>
      case 'viewed':
        return <span className="badge" style={{ background: 'rgba(139, 92, 246, 0.15)', color: '#c084fc' }}>Consultée</span>
      case 'shortlisted':
        return <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24' }}>Pré-sélectionné</span>
      case 'interview_scheduled':
        return <span className="badge badge-success">Entretien Planifié</span>
      case 'offer_made':
        return <span className="badge badge-success" style={{ background: 'var(--accent-gradient)', color: '#fff' }}>Offre Reçue 🎉</span>
      case 'rejected':
        return <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#f87171' }}>Non Retenu</span>
      default:
        return <span className="badge">{status}</span>
    }
  }

  return (
    <div className="container" style={{ padding: '40px 0 80px' }}>
      <div style={{ marginBottom: '28px' }}>
        <Link href="/candidate" style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textDecoration: 'none' }}>
          &larr; Retour au tableau de bord
        </Link>
        <h1 style={{ fontSize: '2.2rem', marginTop: '8px' }}>
          Suivi de mes <span className="gradient-text">Candidatures</span>
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>
          État d'avancement réel et traçable de vos candidatures auprès des recruteurs.
        </p>
      </div>

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Chargement de vos candidatures...</p>
      ) : applications.length === 0 ? (
        <div className="glass-card" style={{ padding: '40px', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-muted)', marginBottom: '16px' }}>
            Vous n'avez pas encore envoyé de candidature.
          </p>
          <Link href="/candidate/matches" className="btn btn-primary">
            Explorer mes opportunités
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {applications.map((item) => {
            const app = item.application
            const job = item.job

            return (
              <div key={app.id} className="glass-panel" style={{ padding: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
                  <div>
                    <h2 style={{ fontSize: '1.25rem', marginBottom: '4px' }}>{job.title}</h2>
                    <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                      {job.companyName} • {job.city || 'Maroc'} • {job.contractType?.toUpperCase()}
                    </p>
                  </div>
                  <div>{getStatusBadge(app.status)}</div>
                </div>

                <div style={{ fontSize: '0.8rem', color: 'var(--text-faint)', marginBottom: '16px' }}>
                  Transmise le : {new Date(app.sentAt || app.createdAt).toLocaleDateString()} via {app.sentVia}
                </div>

                {app.recruiterNotes && (
                  <div
                    style={{
                      background: 'rgba(16, 21, 34, 0.6)',
                      padding: '12px 16px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.85rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <strong style={{ color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
                      Retour du recruteur :
                    </strong>
                    {app.recruiterNotes}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
