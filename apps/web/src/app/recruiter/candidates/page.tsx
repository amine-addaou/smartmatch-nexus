'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

export default function RecruiterCandidatesPage() {
  const [candidates, setCandidates] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [contactingCandidate, setContactingCandidate] = useState<any | null>(null)
  const [contactMessage, setContactMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [statusNotice, setStatusNotice] = useState<string | null>(null)

  const loadCandidates = async () => {
    try {
      const res = await fetch('/api/v1/recruiter/candidates/search', { credentials: 'include' })
      if (res.ok) {
        const data = await res.json()
        if (data.success) {
          setCandidates(data.data || [])
        }
      }
    } catch (err) {
      console.error('Erreur chargement candidats:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadCandidates()
  }, [])

  const handleSendContactRequest = async () => {
    if (!contactingCandidate || contactMessage.length < 10) return
    setSubmitting(true)
    setStatusNotice(null)

    try {
      const res = await fetch(`/api/v1/recruiter/candidates/${contactingCandidate.id}/contact-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ message: contactMessage }),
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Erreur lors de la demande')
      }

      setStatusNotice(data.data?.message || 'Demande de contact transmise au candidat !')
      setContactingCandidate(null)
      setContactMessage('')
    } catch (err: any) {
      alert(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="container" style={{ padding: '40px 0 80px' }}>
      <div style={{ marginBottom: '28px' }}>
        <Link href="/recruiter" style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textDecoration: 'none' }}>
          &larr; Retour à l'espace recruteur
        </Link>
        <h1 style={{ fontSize: '2.2rem', marginTop: '8px' }}>
          Vivier de Talents <span className="gradient-text">Qualifiés</span>
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>
          Explorez les profils. Le Mode Ghost protège l'anonymat des candidats jusqu'à acceptation mutuelle.
        </p>
      </div>

      {statusNotice && (
        <div
          style={{
            padding: '14px 20px',
            backgroundColor: 'var(--success-bg)',
            color: '#34d399',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            marginBottom: '24px',
          }}
        >
          {statusNotice}
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Recherche de talents en cours...</p>
      ) : candidates.length === 0 ? (
        <div className="glass-card" style={{ padding: '40px', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-muted)' }}>Aucun candidat visible pour le moment.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px' }}>
          {candidates.map((cand) => (
            <div key={cand.id} className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: 'var(--radius-full)',
                        background: cand.isGhostMode ? 'rgba(245, 158, 11, 0.2)' : 'var(--accent-gradient)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: '700',
                        fontSize: '1rem',
                        color: cand.isGhostMode ? '#fbbf24' : '#fff',
                      }}
                    >
                      {cand.isGhostMode ? '👻' : cand.firstName?.[0] || 'C'}
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.1rem' }}>
                        {cand.isGhostMode ? 'Candidat Confidentiel' : `${cand.firstName} ${cand.lastName}`}
                      </h3>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {cand.currentCity || 'Maroc'} • {cand.experienceLevel?.toUpperCase() || 'MID'}
                      </span>
                    </div>
                  </div>
                  {cand.isGhostMode && <span className="badge badge-ghost">Mode Ghost</span>}
                </div>

                <p style={{ fontSize: '0.9rem', color: 'var(--text-main)', fontWeight: '600', marginBottom: '8px' }}>
                  {cand.headline || 'Profil technique qualifié'}
                </p>

                {cand.summary && (
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '16px', lineHeight: '1.5' }}>
                    {cand.summary.slice(0, 160)}...
                  </p>
                )}

                <div style={{ marginBottom: '20px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--text-faint)', display: 'block', marginBottom: '6px' }}>
                    Compétences Clés
                  </span>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {cand.skills?.slice(0, 5).map((sk: any, i: number) => (
                      <span key={i} className="badge badge-score" style={{ fontSize: '0.75rem' }}>
                        {sk.name}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <button
                onClick={() => setContactingCandidate(cand)}
                className="btn btn-secondary"
                style={{ width: '100%', fontSize: '0.85rem' }}
              >
                Demander le contact &rarr;
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Modal Demande de contact */}
      {contactingCandidate && (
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
              Demander le contact : {contactingCandidate.isGhostMode ? 'Candidat Confidentiel' : `${contactingCandidate.firstName} ${contactingCandidate.lastName}`}
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '20px' }}>
              Le candidat recevra votre message et pourra choisir de révéler ses coordonnées complètes.
            </p>

            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
                Votre message d'introduction (minimum 10 caractères)
              </label>
              <textarea
                className="input-field"
                rows={4}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="Présentez votre entreprise et la raison de votre intérêt pour son profil..."
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setContactingCandidate(null)}
                className="btn btn-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSendContactRequest}
                disabled={contactMessage.length < 10 || submitting}
                className="btn btn-primary"
              >
                {submitting ? 'Envoi...' : 'Transmettre la demande'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
