'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'

interface PublicCandidate {
  id: string
  userId: string
  isGhostMode: boolean
  displayName: string
  avatarUrl?: string
  headline?: string
  summary?: string
  experienceLevel?: string
  totalYearsExperience?: number
  availability?: string
  desiredContracts?: string[]
  desiredWorkModes?: string[]
  currentCity?: string
  currentCountry?: string
  linkedinUrl?: string
  githubUrl?: string
  portfolioUrl?: string
  languages?: Array<{ name: string; level?: string }>
  skills?: Array<{ id?: string; name: string; level?: string; yearsOfExperience?: number }>
  experiences?: Array<{
    id?: string
    title: string
    company: string
    location?: string
    startDate?: string
    endDate?: string
    isCurrentPosition?: boolean
    description?: string
  }>
  educations?: Array<{
    id?: string
    degree: string
    fieldOfStudy?: string
    institution: string
    startYear?: number
    endYear?: number
  }>
}

export default function CandidatePublicProfilePage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const [candidate, setCandidate] = useState<PublicCandidate | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Social interaction states
  const [connecting, setConnecting] = useState(false)
  const [connectedStatus, setConnectedStatus] = useState<'none' | 'pending' | 'connected'>('none')
  const [showConnectBox, setShowConnectBox] = useState(false)
  const [connectNote, setConnectNote] = useState('')
  const [following, setFollowing] = useState(false)
  const [followBusy, setFollowBusy] = useState(false)
  const [messagingBusy, setMessagingBusy] = useState(false)
  const [actionToast, setActionToast] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      if (!params?.id) return
      setLoading(true)
      try {
        const res = await fetch(`/api/v1/public/candidates/${params.id}`, { credentials: 'include' })
        const json = await res.json().catch(() => null)
        if (!res.ok || !json?.success) {
          setError(json?.error?.message || 'Profil introuvable.')
          return
        }
        setCandidate(json.data)
      } catch {
        setError('Impossible de charger ce profil.')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [params?.id])

  const handleConnect = async () => {
    if (!candidate?.userId) return
    setConnecting(true)
    setActionToast(null)
    try {
      const res = await fetch('/api/v1/network/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          recipientId: candidate.userId,
          message: connectNote.trim() || undefined,
        }),
      })
      if (res.status === 401) {
        router.push('/login')
        return
      }
      if (res.ok) {
        setConnectedStatus('pending')
        setShowConnectBox(false)
        setConnectNote('')
        setActionToast('Invitation de connexion envoyée avec succès.')
      } else {
        const d = await res.json().catch(() => null)
        setActionToast(d?.error?.message || 'Invitation déjà envoyée ou impossible.')
      }
    } finally {
      setConnecting(false)
    }
  }

  const handleToggleFollow = async () => {
    if (!candidate?.userId) return
    setFollowBusy(true)
    setActionToast(null)
    try {
      const url = following ? `/api/v1/network/unfollow` : `/api/v1/network/follow`
      const res = await fetch(url, {
        method: following ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ targetType: 'user', targetId: candidate.userId }),
      })
      if (res.status === 401) {
        router.push('/login')
        return
      }
      if (res.ok) {
        setFollowing(!following)
        setActionToast(!following ? 'Vous suivez désormais ce profil.' : 'Vous ne suivez plus ce profil.')
      }
    } finally {
      setFollowBusy(false)
    }
  }

  const handleStartMessage = async () => {
    if (!candidate?.userId) return
    setMessagingBusy(true)
    try {
      const res = await fetch('/api/v1/messages/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ participantId: candidate.userId }),
      })
      if (res.status === 401) {
        router.push('/login')
        return
      }
      router.push('/messages')
    } finally {
      setMessagingBusy(false)
    }
  }

  if (loading) {
    return (
      <div style={{ maxWidth: '1040px', margin: '0 auto', padding: '72px 24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
        Chargement du profil professionnel...
      </div>
    )
  }

  if (error || !candidate) {
    return (
      <div style={{ maxWidth: '720px', margin: '0 auto', padding: '80px 24px', textAlign: 'center' }}>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
          Profil indisponible
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>{error || 'Ce profil n’est pas accessible.'}</p>
        <Link href="/network" className="btn btn-primary" style={{ textDecoration: 'none' }}>
          Retour au réseau
        </Link>
      </div>
    )
  }

  const initials = candidate.isGhostMode
    ? '#'
    : candidate.displayName
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '40px 24px 96px' }}>
      {actionToast && (
        <div
          style={{
            marginBottom: '18px',
            padding: '13px 18px',
            borderRadius: '14px',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            color: '#047857',
            fontSize: '0.88rem',
            fontWeight: 700,
          }}
        >
          {actionToast}
        </div>
      )}

      {/* Executive Social Profile Header Card */}
      <section
        style={{
          borderRadius: '28px',
          overflow: 'hidden',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-default)',
          boxShadow: 'var(--shadow-lg)',
          marginBottom: '28px',
        }}
      >
        {/* Architectural Cover Banner */}
        <div style={{ height: '180px', position: 'relative', overflow: 'hidden', background: '#18181B' }}>
          <img
            src="/images/home/culture-studio.jpg"
            alt="Couverture de profil"
            style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.62 }}
          />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, transparent 20%, rgba(18,18,20,0.6) 100%)' }} />
        </div>

        {/* Identity + Social Action Bar */}
        <div style={{ padding: '0 32px 30px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '20px', flexWrap: 'wrap', marginTop: '-46px', marginBottom: '20px', position: 'relative', zIndex: 2 }}>
            <div
              style={{
                width: '96px',
                height: '96px',
                borderRadius: '50%',
                background: 'var(--text-primary)',
                color: 'var(--bg-primary)',
                border: '4px solid var(--bg-secondary)',
                boxShadow: 'var(--shadow-md)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.8rem',
                fontWeight: 800,
                overflow: 'hidden',
              }}
            >
              {candidate.avatarUrl && !candidate.isGhostMode ? (
                <img src={candidate.avatarUrl} alt={candidate.displayName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                initials
              )}
            </div>

            {/* Social Action Buttons: Connect, Follow, Message */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', paddingTop: '52px' }}>
              <button
                type="button"
                disabled={connecting || connectedStatus !== 'none'}
                onClick={() => setShowConnectBox((v) => !v)}
                style={{
                  padding: '10px 20px',
                  borderRadius: '11px',
                  background: 'var(--text-primary)',
                  color: 'var(--bg-primary)',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: connectedStatus === 'none' ? 'pointer' : 'default',
                  opacity: connectedStatus === 'none' ? 1 : 0.72,
                }}
              >
                {connectedStatus === 'pending' ? 'Invitation envoyée' : connectedStatus === 'connected' ? 'Connecté ✓' : 'Se connecter'}
              </button>

              <button
                type="button"
                disabled={followBusy}
                onClick={handleToggleFollow}
                style={{
                  padding: '10px 18px',
                  borderRadius: '11px',
                  background: following ? 'var(--accent-soft)' : 'var(--bg-tertiary)',
                  color: following ? 'var(--accent-warm)' : 'var(--text-primary)',
                  border: `1px solid ${following ? 'var(--accent-warm)' : 'var(--border-default)'}`,
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: 'pointer',
                }}
              >
                {following ? 'Suivi ✓' : '+ Suivre'}
              </button>

              <button
                type="button"
                disabled={messagingBusy}
                onClick={handleStartMessage}
                style={{
                  padding: '10px 18px',
                  borderRadius: '11px',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-default)',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: 'pointer',
                }}
              >
                {messagingBusy ? 'Ouverture...' : 'Message'}
              </button>
            </div>
          </div>

          {/* Optional Connection Note Box */}
          {showConnectBox && connectedStatus === 'none' && (
            <div style={{ marginBottom: '20px', padding: '16px', borderRadius: '16px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <input
                value={connectNote}
                onChange={(e) => setConnectNote(e.target.value)}
                placeholder="Ajouter un mot personnalisé à votre invitation (optionnel)..."
                style={{
                  flex: 1,
                  minWidth: '220px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.88rem',
                }}
              />
              <button
                type="button"
                onClick={handleConnect}
                disabled={connecting}
                style={{
                  padding: '10px 18px',
                  borderRadius: '10px',
                  background: 'var(--accent-warm)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: 'pointer',
                }}
              >
                {connecting ? 'Envoi...' : 'Envoyer'}
              </button>
            </div>
          )}

          {/* Name, Badges & Headline */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
            <h1 style={{ margin: 0, fontSize: 'clamp(1.5rem, 3vw, 2.05rem)', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.025em' }}>
              {candidate.displayName}
            </h1>
            {candidate.isGhostMode && (
              <span style={{ padding: '4px 10px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.12)', color: '#047857', fontSize: '0.73rem', fontWeight: 700 }}>
                Mode Discret
              </span>
            )}
          </div>

          <p style={{ margin: '0 0 14px', fontSize: '1.02rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
            {candidate.headline || 'Talent vérifié sur SmartMatch Nexus'}
          </p>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            {(candidate.currentCity || candidate.currentCountry) && (
              <span>{[candidate.currentCity, candidate.currentCountry].filter(Boolean).join(', ')}</span>
            )}
            {candidate.experienceLevel && <span>&middot; Niveau : {candidate.experienceLevel}</span>}
            {candidate.availability && <span>&middot; Disponibilité : {candidate.availability}</span>}
          </div>
        </div>
      </section>

      {/* Main 2-Column Editorial Profile Body */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px', alignItems: 'start' }}>
        {/* Left Main Column */}
        <div style={{ display: 'grid', gap: '22px' }}>
          {candidate.summary && (
            <div style={cardStyle}>
              <h2 style={cardTitleStyle}>À propos</h2>
              <p style={{ margin: 0, fontSize: '0.94rem', lineHeight: 1.72, color: 'var(--text-secondary)' }}>
                {candidate.summary}
              </p>
            </div>
          )}

          {candidate.experiences && candidate.experiences.length > 0 && (
            <div style={cardStyle}>
              <h2 style={cardTitleStyle}>Expériences professionnelles</h2>
              <div style={{ display: 'grid', gap: '18px' }}>
                {candidate.experiences.map((exp, idx) => (
                  <div key={exp.id || idx} style={{ paddingBottom: idx < candidate.experiences!.length - 1 ? '16px' : 0, borderBottom: idx < candidate.experiences!.length - 1 ? '1px solid var(--border-subtle)' : 'none' }}>
                    <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)' }}>{exp.title}</div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--accent-warm)', margin: '2px 0 6px' }}>
                      {exp.company} {exp.startDate ? `· ${exp.startDate} – ${exp.endDate || 'Présent'}` : ''}
                    </div>
                    {exp.description && (
                      <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.62, color: 'var(--text-secondary)' }}>{exp.description}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {candidate.educations && candidate.educations.length > 0 && (
            <div style={cardStyle}>
              <h2 style={cardTitleStyle}>Formations</h2>
              <div style={{ display: 'grid', gap: '14px' }}>
                {candidate.educations.map((ed, idx) => (
                  <div key={ed.id || idx}>
                    <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)' }}>{ed.degree}</div>
                    <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                      {ed.institution} {ed.fieldOfStudy ? `· ${ed.fieldOfStudy}` : ''} {ed.endYear ? `(${ed.endYear})` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Side Column */}
        <div style={{ display: 'grid', gap: '22px' }}>
          {candidate.skills && candidate.skills.length > 0 && (
            <div style={cardStyle}>
              <h2 style={cardTitleStyle}>Compétences vérifiées</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {candidate.skills.map((s, idx) => (
                  <span
                    key={s.id || idx}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '999px',
                      background: 'var(--accent-soft)',
                      color: 'var(--accent-warm)',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                    }}
                  >
                    {s.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {candidate.languages && candidate.languages.length > 0 && (
            <div style={cardStyle}>
              <h2 style={cardTitleStyle}>Langues</h2>
              <div style={{ display: 'grid', gap: '8px' }}>
                {candidate.languages.map((l, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                    <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{l.name}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{l.level || 'Professionnel'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!candidate.isGhostMode && (candidate.linkedinUrl || candidate.githubUrl || candidate.portfolioUrl) && (
            <div style={cardStyle}>
              <h2 style={cardTitleStyle}>Liens professionnels</h2>
              <div style={{ display: 'grid', gap: '8px' }}>
                {candidate.linkedinUrl && (
                  <a href={candidate.linkedinUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-warm)', fontWeight: 700, fontSize: '0.88rem', textDecoration: 'none' }}>
                    LinkedIn ↗
                  </a>
                )}
                {candidate.githubUrl && (
                  <a href={candidate.githubUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-warm)', fontWeight: 700, fontSize: '0.88rem', textDecoration: 'none' }}>
                    GitHub ↗
                  </a>
                )}
                {candidate.portfolioUrl && (
                  <a href={candidate.portfolioUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-warm)', fontWeight: 700, fontSize: '0.88rem', textDecoration: 'none' }}>
                    Portfolio ↗
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const cardStyle: React.CSSProperties = {
  padding: '26px 28px',
  borderRadius: '22px',
  background: 'var(--bg-secondary)',
  border: '1px solid var(--border-default)',
  boxShadow: 'var(--shadow-sm)',
}

const cardTitleStyle: React.CSSProperties = {
  margin: '0 0 14px',
  fontSize: '1.12rem',
  fontWeight: 800,
  color: 'var(--text-primary)',
}
