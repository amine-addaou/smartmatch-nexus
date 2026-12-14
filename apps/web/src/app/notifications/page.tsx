'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { SectionHeader, SurfaceCard, StatusBadge, EmptyState } from '@/components/ui'

interface NotificationRow {
  id: string
  type: string
  title: string
  body: string
  readAt?: string | null
  createdAt: string
}

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [unauth, setUnauth] = useState(false)

  const loadNotifications = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/v1/notifications', { credentials: 'include' })
      if (res.status === 401) {
        setUnauth(true)
        return
      }
      if (res.ok) {
        const data = await res.json()
        setItems(Array.isArray(data.data?.notifications) ? data.data.notifications : Array.isArray(data.data) ? data.data : [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadNotifications()
  }, [])

  const markRead = async (id: string) => {
    const res = await fetch(`/api/v1/notifications/${id}/read`, {
      method: 'PATCH',
      credentials: 'include',
    })
    if (res.ok) {
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)))
    }
  }

  const markAllRead = async () => {
    const res = await fetch('/api/v1/notifications/mark-all-read', {
      method: 'POST',
      credentials: 'include',
    })
    if (res.ok) {
      setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })))
    }
  }

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '44px 24px 80px' }}>
      <SectionHeader
        badge="CENTRE D'ALERTES"
        badgeTone="cyan"
        title="Notifications"
        subtitle="Suivez en temps réel vos candidatures, réponses recruteurs, invitations réseau et exécutions d’automatisations."
        rightAction={
          !unauth && items.some((i) => !i.readAt) ? (
            <button type="button" onClick={markAllRead} className="btn btn-secondary">
              Tout marquer comme lu
            </button>
          ) : undefined
        }
      />

      {loading ? (
        <SurfaceCard>
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>Chargement des notifications...</p>
        </SurfaceCard>
      ) : unauth ? (
        <EmptyState
          title="Connexion requise"
          description="Connectez-vous pour consulter vos notifications en temps réel."
          actionHref="/login"
          actionLabel="Se connecter"
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Aucune notification pour le moment"
          description="Les réponses à vos candidatures, demandes de contact et alertes Smart Radar apparaîtront ici."
          actionHref="/jobs"
          actionLabel="Explorer les offres"
        />
      ) : (
        <div style={{ display: 'grid', gap: '12px' }}>
          {items.map((n) => {
            const unread = !n.readAt
            return (
              <SurfaceCard key={n.id} padding="20px" accent={unread ? 'cyan' : 'none'}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '14px', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <StatusBadge tone={unread ? 'cyan' : 'neutral'}>{unread ? 'Nouveau' : 'Lu'}</StatusBadge>
                      <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {new Date(n.createdAt).toLocaleString('fr-FR')}
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 4px', fontSize: '1rem', fontWeight: 800 }}>{n.title}</h3>
                    <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                      {n.body}
                    </p>
                  </div>
                  {unread && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      className="btn btn-secondary"
                      style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                    >
                      Marquer lu
                    </button>
                  )}
                </div>
              </SurfaceCard>
            )
          })}
        </div>
      )}

      <div style={{ marginTop: '24px' }}>
        <Link href="/automations" style={{ color: 'var(--cyan)', fontSize: '0.88rem', fontWeight: 700, textDecoration: 'none' }}>
          Configurer vos alertes automatiques dans Automation Hub &rarr;
        </Link>
      </div>
    </div>
  )
}
