'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

export default function RecruiterPipelinePage() {
  const [applications, setApplications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [notesModal, setNotesModal] = useState<any | null>(null)
  const [recruiterNotes, setRecruiterNotes] = useState('')

  const loadPipeline = async () => {
    try {
      const res = await fetch('/api/v1/recruiter/applications', { credentials: 'include' })
      if (res.ok) {
        const data = await res.json()
        if (data.success) {
          setApplications(data.data || [])
        }
      }
    } catch (err) {
      console.error('Erreur chargement pipeline:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPipeline()
  }, [])

  const updateStatus = async (id: string, newStatus: string, notes?: string) => {
    setUpdatingId(id)
    try {
      const res = await fetch(`/api/v1/recruiter/applications/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status: newStatus, recruiterNotes: notes }),
      })

      if (res.ok) {
        await loadPipeline()
        setNotesModal(null)
      }
    } catch (err) {
      console.error('Erreur mise à jour statut:', err)
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="container" style={{ padding: '40px 0 80px' }}>
      <div style={{ marginBottom: '28px' }}>
        <Link href="/recruiter" style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textDecoration: 'none' }}>
          &larr; Retour à l'espace recruteur
        </Link>
        <h1 style={{ fontSize: '2.2rem', marginTop: '8px' }}>
          Pipeline de <span className="gradient-text">Candidatures</span>
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>
          Gérez l'avancement des candidats reçus pour vos offres d'emploi.
        </p>
      </div>

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Chargement du pipeline...</p>
      ) : applications.length === 0 ? (
        <div className="glass-card" style={{ padding: '40px', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-muted)', marginBottom: '16px' }}>
            Aucune candidature reçue pour le moment.
          </p>
          <Link href="/recruiter/jobs/new" className="btn btn-primary">
            Publier une offre d'emploi
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {applications.map((item) => {
            const app = item.application
            const job = item.job
            const cand = item.candidate
            const user = item.user
            const isUpdating = updatingId === app.id

            return (
              <div key={app.id} className="glass-panel" style={{ padding: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '16px' }}>
                  <div>
                    <h2 style={{ fontSize: '1.25rem', marginBottom: '4px' }}>
                      {cand.ghostModeEnabled ? 'Candidat Confidentiel' : `${user.firstName} ${user.lastName}`}
                    </h2>
                    <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                      Postule pour : <strong>{job.title}</strong>
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <select
                      className="input-field"
                      style={{ padding: '8px 12px', fontSize: '0.85rem', width: 'auto' }}
                      value={app.status}
                      disabled={isUpdating}
                      onChange={(e) => updateStatus(app.id, e.target.value)}
                    >
                      <option value="sent">Reçue (non consultée)</option>
                      <option value="viewed">Consultée</option>
                      <option value="shortlisted">Pré-sélectionné</option>
                      <option value="interview_scheduled">Entretien Planifié</option>
                      <option value="offer_made">Offre Envoyée</option>
                      <option value="hired">Recruté</option>
                      <option value="rejected">Non Retenu</option>
                    </select>

                    <button
                      onClick={() => {
                        setNotesModal(item)
                        setRecruiterNotes(app.recruiterNotes || '')
                      }}
                      className="btn btn-secondary"
                      style={{ padding: '8px 12px', fontSize: '0.85rem' }}
                    >
                      Notes & Évaluation
                    </button>
                  </div>
                </div>

                {app.coverLetter && (
                  <div
                    style={{
                      background: 'rgba(16, 21, 34, 0.6)',
                      padding: '14px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                      marginBottom: '12px',
                    }}
                  >
                    <span style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-faint)', display: 'block', marginBottom: '4px' }}>
                      Mot d'accompagnement du candidat :
                    </span>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-main)', lineHeight: '1.5' }}>
                      {app.coverLetter}
                    </p>
                  </div>
                )}

                {app.recruiterNotes && (
                  <div style={{ fontSize: '0.8rem', color: '#fbbf24' }}>
                    <strong>Note interne :</strong> {app.recruiterNotes}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Notes Modal */}
      {notesModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div className="glass-panel" style={{ width: '100%', maxWidth: '500px', padding: '32px' }}>
            <h3 style={{ fontSize: '1.3rem', marginBottom: '8px' }}>
              Notes d'évaluation pour la candidature
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '20px' }}>
              Offre : {notesModal.job?.title}
            </p>

            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
                Commentaires de sélection ou de retour
              </label>
              <textarea
                className="input-field"
                rows={4}
                value={recruiterNotes}
                onChange={(e) => setRecruiterNotes(e.target.value)}
                placeholder="ex: Profil très pertinent sur TypeScript, entretien technique prévu le 28/10."
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setNotesModal(null)}
                className="btn btn-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => updateStatus(notesModal.application.id, notesModal.application.status, recruiterNotes)}
                className="btn btn-primary"
              >
                Enregistrer les notes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
