'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

export default function CandidateMatchesPage() {
  const [matches, setMatches] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [applyingMatch, setApplyingMatch] = useState<any | null>(null)
  const [coverLetter, setCoverLetter] = useState('')
  const [confirmSend, setConfirmSend] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [successNotice, setSuccessNotice] = useState<string | null>(null)
  const [errorNotice, setErrorNotice] = useState<string | null>(null)

  const loadMatches = async () => {
    try {
      const res = await fetch('/api/v1/candidates/me/matches', { credentials: 'include' })
      if (res.ok) {
        const data = await res.json()
        if (data.success) {
          setMatches(data.data || [])
        }
      }
    } catch (err) {
      console.error('Erreur chargement matches:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMatches()
  }, [])

  const handleApply = async () => {
    if (!applyingMatch || !confirmSend) return
    setSubmitting(true)
    setErrorNotice(null)

    try {
      const res = await fetch(`/api/v1/candidates/me/matches/${applyingMatch.match.id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          coverLetter,
          confirmTransmission: true,
        }),
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Erreur lors de la transmission')
      }

      setSuccessNotice('Votre candidature a été transmise au recruteur avec succès !')
      setApplyingMatch(null)
      setCoverLetter('')
      setConfirmSend(false)
      await loadMatches()
    } catch (err: any) {
      setErrorNotice(err.message || 'Échec de la candidature')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="container" style={{ padding: '40px 0 80px' }}>
      <div style={{ marginBottom: '28px' }}>
        <Link href="/candidate" style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textDecoration: 'none' }}>
          &larr; Retour au tableau de bord
        </Link>
        <h1 style={{ fontSize: '2.2rem', marginTop: '8px' }}>
          Mes Opportunités <span className="gradient-text">Qualifiées</span>
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>
          Offres d'emploi calculées par notre algorithme hybride v1.2 avec transparence totale sur les critères.
        </p>
      </div>

      {successNotice && (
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
          {successNotice}
        </div>
      )}

      {errorNotice && (
        <div
          style={{
            padding: '14px 20px',
            backgroundColor: 'var(--danger-bg)',
            color: '#f87171',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            marginBottom: '24px',
          }}
        >
          {errorNotice}
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Calcul des correspondances en cours...</p>
      ) : matches.length === 0 ? (
        <div className="glass-card" style={{ padding: '40px', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-muted)', marginBottom: '16px' }}>
            Aucune offre correspondante disponible. Assurez-vous d'avoir validé vos compétences.
          </p>
          <Link href="/candidate/cv" className="btn btn-primary">
            Mettre à jour mon CV
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {matches.map((item) => {
            const m = item.match
            const j = item.job
            const isApplied = m.status === 'application_sent'

            return (
              <div key={m.id} className="glass-panel" style={{ padding: '28px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' }}>
                  <div>
                    <h2 style={{ fontSize: '1.4rem', marginBottom: '4px' }}>{j.title}</h2>
                    <p style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>
                      <strong>{j.companyName}</strong> • {j.city || 'Maroc / International'} • {j.contractType?.toUpperCase()} • {j.workMode}
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '2.2rem', fontWeight: '800', color: '#818cf8', lineHeight: '1' }}>
                        {m.overallScore}%
                      </div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Score Global Pondéré</span>
                    </div>

                    {isApplied ? (
                      <span className="badge badge-success" style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
                        ✓ Candidature Envoyée
                      </span>
                    ) : (
                      <button
                        onClick={() => setApplyingMatch(item)}
                        className="btn btn-primary"
                        style={{ padding: '10px 20px', fontSize: '0.9rem' }}
                      >
                        Postuler
                      </button>
                    )}
                  </div>
                </div>

                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '20px', lineHeight: '1.6' }}>
                  {j.description?.slice(0, 240)}...
                </p>

                {/* Score Breakdown Section */}
                <div
                  style={{
                    background: 'rgba(16, 21, 34, 0.6)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '16px',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: '16px',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {/* Matching Skills */}
                  <div>
                    <span style={{ fontSize: '0.8rem', fontWeight: '700', color: '#34d399', display: 'block', marginBottom: '6px' }}>
                      ✓ Compétences validées ({m.matchingSkills?.length || 0})
                    </span>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {m.matchingSkills?.map((sk: string, i: number) => (
                        <span key={i} className="badge badge-score" style={{ fontSize: '0.75rem' }}>
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Missing Skills */}
                  {m.missingSkills?.length > 0 && (
                    <div>
                      <span style={{ fontSize: '0.8rem', fontWeight: '700', color: '#f87171', display: 'block', marginBottom: '6px' }}>
                        ✕ Compétences requises non détectées
                      </span>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {m.missingSkills?.map((sk: string, i: number) => (
                          <span
                            key={i}
                            className="badge"
                            style={{
                              background: 'rgba(239, 68, 68, 0.12)',
                              color: '#f87171',
                              border: '1px solid rgba(239, 68, 68, 0.3)',
                              fontSize: '0.75rem',
                            }}
                          >
                            {sk}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Criteria details */}
                  <div>
                    <span style={{ fontSize: '0.8rem', fontWeight: '700', color: '#fbbf24', display: 'block', marginBottom: '6px' }}>
                      ⚡ Critères Métiers & Mobilité
                    </span>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                      {m.satisfiedRequirements?.map((sat: string, i: number) => (
                        <div key={i}>✓ {sat}</div>
                      ))}
                      {m.unsatisfiedRequirements?.map((uns: string, i: number) => (
                        <div key={i} style={{ color: '#f87171' }}>• {uns}</div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal d'application explicite */}
      {applyingMatch && (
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
          <div className="glass-panel" style={{ width: '100%', maxWidth: '540px', padding: '32px' }}>
            <h3 style={{ fontSize: '1.4rem', marginBottom: '8px' }}>
              Postuler à : {applyingMatch.job?.title}
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '20px' }}>
              Entreprise : {applyingMatch.job?.companyName}
            </p>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px' }}>
                Lettre ou mot d'accompagnement (optionnel)
              </label>
              <textarea
                className="input-field"
                rows={4}
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                placeholder="Expliquez brièvement en quoi vos réalisations correspondent à cette mission..."
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                background: 'rgba(99, 102, 241, 0.08)',
                padding: '12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid rgba(99, 102, 241, 0.2)',
                marginBottom: '24px',
              }}
            >
              <input
                type="checkbox"
                id="confirmSend"
                checked={confirmSend}
                onChange={(e) => setConfirmSend(e.target.checked)}
                style={{ marginTop: '3px' }}
              />
              <label htmlFor="confirmSend" style={{ fontSize: '0.85rem', color: 'var(--text-main)', cursor: 'pointer' }}>
                <strong>Confirmation explicite de transmission</strong>
                <br />
                Je confirme et autorise la transmission de mon CV validé et de mon profil à l'équipe de recrutement de cette offre.
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setApplyingMatch(null)}
                className="btn btn-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={!confirmSend || submitting}
                className="btn btn-primary"
              >
                {submitting ? 'Transmission...' : 'Confirmer & Envoyer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
