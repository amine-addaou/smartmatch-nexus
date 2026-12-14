'use client'

// ==============================================================================
// SmartMatch Nexus — Gestion du Réseau Professionnel (Nexus Network)
// Connexions mutuelles, invitations reçues/envoyées et suggestions de talents
// ==============================================================================

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { SocialProfileHeader } from '@/components/SocialProfileHeader'

interface ConnectionItem {
  id: string
  name: string
  avatarUrl?: string
  role?: string
  headline?: string
  location?: string
}

interface PendingInvitation {
  id: string
  requesterId?: string
  recipientId?: string
  message?: string
  sentAt: string
  firstName?: string
  lastName?: string
  avatarUrl?: string
}

export default function NetworkPage() {
  const [activeTab, setActiveTab] = useState<'connections' | 'received' | 'sent' | 'suggestions'>('connections')
  const [connections, setConnections] = useState<ConnectionItem[]>([])
  const [receivedPending, setReceivedPending] = useState<PendingInvitation[]>([])
  const [sentPending, setSentPending] = useState<PendingInvitation[]>([])
  const [suggestions, setSuggestions] = useState<ConnectionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [connectingUserId, setConnectingUserId] = useState<string | null>(null)
  const [connectMessage, setConnectMessage] = useState('')

  useEffect(() => {
    loadAllNetworkData()
  }, [])

  const loadAllNetworkData = async () => {
    try {
      setLoading(true)
      const [connRes, pendingRes, suggRes] = await Promise.all([
        fetch('/api/v1/network/connections', { credentials: 'include' }).catch(() => null),
        fetch('/api/v1/network/pending', { credentials: 'include' }).catch(() => null),
        fetch('/api/v1/network/suggestions', { credentials: 'include' }).catch(() => null),
      ])

      if (connRes && connRes.ok) {
        const cd = await connRes.json()
        if (cd.success) setConnections(cd.data || [])
      }

      if (pendingRes && pendingRes.ok) {
        const pd = await pendingRes.json()
        if (pd.success) {
          setReceivedPending(pd.received || [])
          setSentPending(pd.sent || [])
        }
      }

      if (suggRes && suggRes.ok) {
        const sd = await suggRes.json()
        if (sd.success) setSuggestions(sd.data || [])
      }
    } finally {
      setLoading(false)
    }
  }

  const handleAccept = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/network/accept/${id}`, {
        method: 'POST',
        credentials: 'include',
      })
      if (res.ok) {
        loadAllNetworkData()
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleDecline = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/network/decline/${id}`, {
        method: 'POST',
        credentials: 'include',
      })
      if (res.ok) {
        loadAllNetworkData()
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleSendConnect = async (recipientId: string) => {
    try {
      const res = await fetch('/api/v1/network/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ recipientId, message: connectMessage.trim() || undefined }),
      })
      if (res.ok) {
        setConnectingUserId(null)
        setConnectMessage('')
        loadAllNetworkData()
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleFollow = async (targetId: string) => {
    try {
      await fetch('/api/v1/network/follow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ targetType: 'user', targetId }),
      })
      loadAllNetworkData()
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg-primary, #090D16)',
        color: 'var(--text-primary, #F3F4F6)',
        padding: '24px 20px 80px',
      }}
    >
      <div style={{ maxWidth: '980px', margin: '0 auto' }}>
        {/* Top Connected Profile Header */}
        <SocialProfileHeader currentSection="network" />

        {/* Page Title */}
        <div style={{ marginBottom: '24px' }}>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 900, margin: '0 0 6px', letterSpacing: '-0.02em' }}>
            Réseau Professionnel Nexus
          </h1>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary, #9CA3AF)', margin: 0 }}>
            Connectez-vous, collaborez et échangez directement avec les talents et recruteurs souverains.
          </p>
        </div>

        {/* Navigation Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '8px',
            borderBottom: '1px solid var(--border-default, rgba(255,255,255,0.08))',
            paddingBottom: '10px',
            marginBottom: '24px',
            overflowX: 'auto',
          }}
        >
          <button
            onClick={() => setActiveTab('connections')}
            style={{
              padding: '8px 16px',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'connections' ? 'rgba(180, 83, 9, 0.12)' : 'transparent',
              color: activeTab === 'connections' ? 'var(--cyan, var(--accent-warm))' : 'var(--text-secondary)',
              fontSize: '0.85rem',
              fontWeight: activeTab === 'connections' ? 800 : 500,
              cursor: 'pointer',
            }}
          >
            🤝 Mes Connexions ({connections.length})
          </button>

          <button
            onClick={() => setActiveTab('received')}
            style={{
              padding: '8px 16px',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'received' ? 'rgba(180, 83, 9, 0.12)' : 'transparent',
              color: activeTab === 'received' ? 'var(--cyan, var(--accent-warm))' : 'var(--text-secondary)',
              fontSize: '0.85rem',
              fontWeight: activeTab === 'received' ? 800 : 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>Invitations reçues</span>
            {receivedPending.length > 0 && (
              <span
                style={{
                  background: '#EF4444',
                  color: '#fff',
                  borderRadius: '9999px',
                  padding: '1px 6px',
                  fontSize: '0.65rem',
                  fontWeight: 900,
                }}
              >
                {receivedPending.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('sent')}
            style={{
              padding: '8px 16px',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'sent' ? 'rgba(180, 83, 9, 0.12)' : 'transparent',
              color: activeTab === 'sent' ? 'var(--cyan, var(--accent-warm))' : 'var(--text-secondary)',
              fontSize: '0.85rem',
              fontWeight: activeTab === 'sent' ? 800 : 500,
              cursor: 'pointer',
            }}
          >
            Invitations envoyées ({sentPending.length})
          </button>

          <button
            onClick={() => setActiveTab('suggestions')}
            style={{
              padding: '8px 16px',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'suggestions' ? 'rgba(180, 83, 9, 0.12)' : 'transparent',
              color: activeTab === 'suggestions' ? 'var(--cyan, var(--accent-warm))' : 'var(--text-secondary)',
              fontSize: '0.85rem',
              fontWeight: activeTab === 'suggestions' ? 800 : 500,
              cursor: 'pointer',
            }}
          >
            ✨ Découvrir des Talents ({suggestions.length})
          </button>
        </div>

        {/* Content Section */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
            Chargement des données du réseau...
          </div>
        ) : activeTab === 'connections' ? (
          connections.length === 0 ? (
            <div
              style={{
                background: 'var(--bg-surface, #111827)',
                borderRadius: '16px',
                border: '1px solid var(--border-default)',
                padding: '40px 20px',
                textAlign: 'center',
              }}
            >
              <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '10px' }}>🤝</span>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0 0 6px' }}>
                Vous n'avez pas encore de connexion mutuelle
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', maxWidth: '400px', margin: '0 auto 16px' }}>
                Développez votre réseau professionnel souverain pour débloquer l'échange direct de messages et la collaboration.
              </p>
              <button
                onClick={() => setActiveTab('suggestions')}
                style={{
                  padding: '8px 18px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                  color: '#030712',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Découvrir des Talents
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
              {connections.map((c) => (
                <div
                  key={c.id}
                  style={{
                    background: 'var(--bg-surface, #111827)',
                    border: '1px solid var(--border-default)',
                    borderRadius: '16px',
                    padding: '18px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div
                      style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                        color: '#030712',
                        fontSize: '1.1rem',
                        fontWeight: 900,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {c.name ? c.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <div>
                      <h4 style={{ fontSize: '0.95rem', fontWeight: 800, margin: '0 0 2px' }}>{c.name}</h4>
                      <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '0 0 2px' }}>
                        {c.headline}
                      </p>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>📍 {c.location}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                    <Link
                      href={`/messages?user=${c.id}`}
                      style={{
                        flex: 1,
                        textAlign: 'center',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        background: 'rgba(180, 83, 9, 0.12)',
                        color: 'var(--cyan, var(--accent-warm))',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        textDecoration: 'none',
                      }}
                    >
                      💬 Message
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : activeTab === 'received' ? (
          receivedPending.length === 0 ? (
            <div
              style={{
                background: 'var(--bg-surface, #111827)',
                borderRadius: '16px',
                border: '1px solid var(--border-default)',
                padding: '40px 20px',
                textAlign: 'center',
                color: 'var(--text-muted)',
              }}
            >
              Aucune invitation en attente.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {receivedPending.map((inv) => (
                <div
                  key={inv.id}
                  style={{
                    background: 'var(--bg-surface, #111827)',
                    border: '1px solid var(--border-default)',
                    borderRadius: '14px',
                    padding: '16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                        color: '#030712',
                        fontSize: '1rem',
                        fontWeight: 900,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {inv.firstName ? inv.firstName.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <div>
                      <h4 style={{ fontSize: '0.92rem', fontWeight: 800, margin: '0 0 2px' }}>
                        {inv.firstName} {inv.lastName}
                      </h4>
                      {inv.message && (
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0 0 4px', fontStyle: 'italic' }}>
                          "{inv.message}"
                        </p>
                      )}
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        Reçue le {new Date(inv.sentAt).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => handleAccept(inv.id)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '8px',
                        background: 'var(--cyan, var(--accent-warm))',
                        color: '#030712',
                        fontSize: '0.8rem',
                        fontWeight: 800,
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      Accepter
                    </button>
                    <button
                      onClick={() => handleDecline(inv.id)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '8px',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-default)',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Ignorer
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : activeTab === 'sent' ? (
          sentPending.length === 0 ? (
            <div
              style={{
                background: 'var(--bg-surface, #111827)',
                borderRadius: '16px',
                border: '1px solid var(--border-default)',
                padding: '40px 20px',
                textAlign: 'center',
                color: 'var(--text-muted)',
              }}
            >
              Aucune invitation envoyée en cours.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {sentPending.map((inv) => (
                <div
                  key={inv.id}
                  style={{
                    background: 'var(--bg-surface, #111827)',
                    border: '1px solid var(--border-default)',
                    borderRadius: '14px',
                    padding: '16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '50%',
                        background: 'rgba(255,255,255,0.1)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                      }}
                    >
                      {inv.firstName ? inv.firstName.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <div>
                      <h4 style={{ fontSize: '0.9rem', fontWeight: 800, margin: '0 0 2px' }}>
                        {inv.firstName} {inv.lastName}
                      </h4>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        Envoyée le {new Date(inv.sentAt).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                  </div>

                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: '8px',
                      background: 'rgba(255, 170, 0, 0.12)',
                      color: '#FBBF24',
                    }}
                  >
                    En attente de réponse
                  </span>
                </div>
              ))}
            </div>
          )
        ) : (
          /* Suggestions de talents */
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {suggestions.map((s) => (
              <div
                key={s.id}
                style={{
                  background: 'var(--bg-surface, #111827)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '16px',
                  padding: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                      color: '#030712',
                      fontSize: '1.1rem',
                      fontWeight: 900,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {s.name ? s.name.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <div>
                    <h4 style={{ fontSize: '0.92rem', fontWeight: 800, margin: '0 0 2px' }}>{s.name}</h4>
                    <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '0 0 2px' }}>
                      {s.headline}
                    </p>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>📍 {s.location}</span>
                  </div>
                </div>

                {connectingUserId === s.id ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="Note d'accompagnement optionnelle..."
                      value={connectMessage}
                      onChange={(e) => setConnectMessage(e.target.value)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-default)',
                        background: 'var(--bg-tertiary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem',
                        outline: 'none',
                      }}
                    />
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        onClick={() => handleSendConnect(s.id)}
                        style={{
                          flex: 1,
                          padding: '6px 10px',
                          borderRadius: '8px',
                          background: 'var(--cyan, var(--accent-warm))',
                          color: '#030712',
                          fontWeight: 800,
                          fontSize: '0.78rem',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        Envoyer
                      </button>
                      <button
                        onClick={() => setConnectingUserId(null)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '8px',
                          background: 'transparent',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-default)',
                          fontSize: '0.78rem',
                          cursor: 'pointer',
                        }}
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                    <button
                      onClick={() => setConnectingUserId(s.id)}
                      style={{
                        flex: 1,
                        padding: '6px 10px',
                        borderRadius: '8px',
                        background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                        color: '#030712',
                        fontWeight: 800,
                        fontSize: '0.78rem',
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      + Se connecter
                    </button>
                    <button
                      onClick={() => handleFollow(s.id)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-default)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      🔔 Suivre
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
